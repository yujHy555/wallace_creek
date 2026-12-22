import type { GamePhase, WallaceCreekEngine } from './WallaceCreekEngine';

export interface GamepadStatusInfo {
  connected: boolean;
  name: string;
}

/**
 * Full HTML5 Standard Gamepad / Controller support (Xbox, PlayStation, Nintendo Pro, Steam Deck).
 * Polled inside the animation loop with smooth cubic deadzone aim/height response & clean rising-edge buttons.
 */
export class GamepadPollController {
  private prevButtons: boolean[] = [];
  private lastConnectedName = '';
  private onStatusChange: (info: GamepadStatusInfo) => void;
  private backspinAccum = 0;

  constructor(onStatusChange: (info: GamepadStatusInfo) => void) {
    this.onStatusChange = onStatusChange;
  }

  private isPressed(gp: Gamepad, idx: number): boolean {
    const b = gp.buttons[idx];
    return Boolean(b && (b.pressed || b.value > 0.45));
  }

  private justPressed(gp: Gamepad, idx: number): boolean {
    const now = this.isPressed(gp, idx);
    const prev = this.prevButtons[idx] ?? false;
    return now && !prev;
  }

  private applyCubicDeadzone(val: number, deadzone = 0.16): number {
    const abs = Math.abs(val);
    if (abs < deadzone) return 0;
    const norm = (abs - deadzone) / (1 - deadzone);
    return Math.sign(val) * (norm * 0.35 + norm * norm * norm * 0.65);
  }

  public poll(engine: WallaceCreekEngine, phase: GamePhase): void {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let gp: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i]!.connected) {
        gp = pads[i];
        break;
      }
    }

    const nextName = gp ? gp.id : '';
    if (nextName !== this.lastConnectedName) {
      this.lastConnectedName = nextName;
      this.onStatusChange({
        connected: Boolean(gp),
        name: nextName || 'No controller detected',
      });
    }

    if (!gp) {
      this.prevButtons = [];
      return;
    }

    // === 1. ANALOG STICKS & D-PAD: SMOOTH AIM DIRECTION & LAUNCH HEIGHT ===
    // Hold LT (Button 6) for ultra-fine precision aiming mode!
    const ltVal = gp.buttons[6]?.value ?? 0;
    const fineMult = ltVal > 0.25 ? 0.32 : 1.0;

    const lx = this.applyCubicDeadzone(gp.axes[0] ?? 0);
    const ly = this.applyCubicDeadzone(gp.axes[1] ?? 0);

    const dpadLeft = this.isPressed(gp, 14);
    const dpadRight = this.isPressed(gp, 15);
    const dpadUp = this.isPressed(gp, 12);
    const dpadDown = this.isPressed(gp, 13);

    const aimInput = lx + (dpadRight ? 0.65 : 0) - (dpadLeft ? 0.65 : 0);
    const heightInput = -ly + (dpadUp ? 0.65 : 0) - (dpadDown ? 0.65 : 0);

    if (phase !== 'flight') {
      if (Math.abs(aimInput) > 0.01) {
        engine.adjustAimDeg(aimInput * 0.85 * fineMult, true);
      }
      if (Math.abs(heightInput) > 0.01) {
        engine.adjustLaunchHeightDeg(heightInput * 0.36 * fineMult, true);
      }
    }

    // === 2. LEFT STICK DOWN (OR RT / R2): IN-FLIGHT 50M BACKSPIN BOOST ===
    // Pulling Left Stick down (ly > 0.22) or pressing D-Pad Down / RT during the 50m window adds backspin!
    const rtVal = gp.buttons[7]?.value ?? 0;
    const stickDownBackspin = Math.max(0, ly) + (dpadDown ? 0.85 : 0);
    const backspinPull = Math.max(stickDownBackspin, rtVal > 0.35 ? rtVal : 0);
    if (phase === 'flight' && backspinPull > 0.2) {
      this.backspinAccum += backspinPull * 0.042;
      if (this.backspinAccum >= 0.08) {
        engine.adjustBackspin(this.backspinAccum);
        this.backspinAccum = 0;
      }
    } else {
      this.backspinAccum = 0;
    }

    // === 3. RISING-EDGE BUTTON ACTIONS ===
    // A / Cross (Button 0): Play Hole 1 / Confirm Setup Step / 3-Click Swing!
    if (this.justPressed(gp, 0)) {
      if (phase === 'menu') {
        engine.startPlayHole1();
      } else {
        engine.triggerSwingClick();
      }
    }

    // B / Circle (Button 1): Step back in shot setup or cancel flyover
    if (this.justPressed(gp, 1)) {
      if (phase === 'flyover') {
        engine.toggleFlyover();
      } else if (phase === 'aiming') {
        engine.setSetupStep('setup_height');
      } else if (phase === 'setup_height') {
        engine.setSetupStep('setup_direction');
      } else if (phase === 'setup_direction') {
        engine.setSetupStep('setup_club');
      }
    }

    // X / Square (Button 2): Toggle Hole Flythrough
    if (this.justPressed(gp, 2)) {
      engine.toggleFlyover();
    }

    // Y / Triangle (Button 3): Toggle Scout / Green Camera
    if (this.justPressed(gp, 3)) {
      engine.toggleCameraScout();
    }

    // LB / L1 (Button 4) & RB / R1 (Button 5): Cycle Golf Club Longer / Shorter
    if (this.justPressed(gp, 4)) {
      engine.cycleClub(-1);
    }
    if (this.justPressed(gp, 5)) {
      engine.cycleClub(1);
    }

    // View / Share / Select (Button 8): Mulligan
    if (this.justPressed(gp, 8)) {
      engine.mulligan();
    }

    // Menu / Start / Options (Button 9): Return to Menu / Pause
    if (this.justPressed(gp, 9)) {
      if (phase === 'menu') {
        engine.startPlayHole1();
      } else {
        engine.enterMenu();
      }
    }

    // L3 (Button 10): Toggle 3D Green Grid Lines
    if (this.justPressed(gp, 10)) {
      engine.toggleGreenGrid();
    }

    // R3 (Button 11): Toggle Ball Grid / Break Beads
    if (this.justPressed(gp, 11)) {
      engine.toggleBallGrid();
    }

    // Snapshot button states for next frame's rising-edge detection
    const nextPrev: boolean[] = new Array(gp.buttons.length);
    for (let i = 0; i < gp.buttons.length; i++) {
      nextPrev[i] = this.isPressed(gp, i);
    }
    this.prevButtons = nextPrev;
  }
}
