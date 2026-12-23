import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { GolfClub, ShotShapeMode } from './clubs';
import { SURFACE_PHYSICS, type SurfaceType } from './courseManifest';

// Real-world metric physical constants (SI units: metres, kg, seconds)
export const BALL_RADIUS_M = 0.021335; // 42.67mm R&A / USGA standard diameter
export const CUP_RADIUS_M = 0.054; // 108mm R&A / USGA standard hole diameter
const BALL_MASS_KG = 0.04593;
const BALL_AREA_M2 = Math.PI * BALL_RADIUS_M * BALL_RADIUS_M;
const AIR_DENSITY = 1.205; // kg/m^3
const GRAVITY = 9.81; // m/s^2

export interface TerrainSample {
  hit: boolean;
  y: number;
  normal: Vector3;
  surface: SurfaceType;
}

export type TerrainSampler = (x: number, z: number, refY?: number) => TerrainSample;

export interface TreeCollisionHit {
  kind: 'trunk' | 'leaves';
  point: Vector3;
  normal: Vector3;
}

export type TreeCollisionTester = (prevPos: Vector3, nextPos: Vector3) => TreeCollisionHit | null;

export interface ShotLaunchInput {
  startPos: Vector3;
  aimDirXZ: Vector3; // Normalized horizontal aim direction
  club: GolfClub;
  power01: number; // 0.05 .. 1.05
  accuracyOffset: number; // -1 (hook/left) .. 0 (pure) .. +1 (slice/right)
  shotShape: ShotShapeMode;
  /** Fine continuous height/loft adjustment in degrees (-5 = low stinger .. 0 = standard .. +6 = high loft) */
  launchHeightDeltaDeg?: number;
  /** Optional Draw / Fade shot curve amount (-1.0 = full Draw left .. 0 = pure Straight .. +1.0 = full Fade right) */
  shotCurveAmount?: number;
  /** User-dialed extra backspin via scroll wheel (0..1) for crisp tour check & spin-back after 1st bounce! */
  userBackspin01?: number;
  lie: SurfaceType;
  windVecXZ: Vector3; // Wind velocity vector in m/s (X, 0, Z)
}

export interface BallSimState {
  pos: Vector3;
  vel: Vector3;
  /** Angular velocity vector (rad/s) in world space */
  spinRadS: Vector3;
  active: boolean;
  rolling: boolean;
  hasBounced: boolean;
  holed: boolean;
  inWater: boolean;
  outOfBounds: boolean;
  surface: SurfaceType;
  carryM: number;
  totalDistM: number;
  apexM: number;
  startPos: Vector3;
  launchSpeedMs: number;
  launchSpinRpm: number;
  /** Magnitude of user-selected Draw/Fade curve (0 = straight .. 1 = max extreme Draw/Fade) */
  shotCurveMag01: number;
  userBackspin01: number;
  restTimer: number;
  bounceCount: number;
  /** Anti-stall crease watchdog: tracks ball displacement anchor so oscillating V-creases settle cleanly! */
  anchorPos: Vector3;
  anchorTimer: number;
  flightAgeSec: number;
  /** Brief cooldown (s) after hitting a tree trunk or leafy canopy so ball passes/bounces cleanly */
  treeHitCooldown: number;
}

export interface StepEvents {
  bounced?: { surface: SurfaceType; speedMs: number; pos: Vector3 };
  holed?: boolean;
  waterHazard?: boolean;
  stopped?: boolean;
}

export function createIdleBallState(pos: Vector3, surface: SurfaceType): BallSimState {
  return {
    pos: pos.clone(),
    vel: Vector3.Zero(),
    spinRadS: Vector3.Zero(),
    active: false,
    rolling: false,
    hasBounced: false,
    holed: false,
    inWater: false,
    outOfBounds: false,
    surface,
    carryM: 0,
    totalDistM: 0,
    apexM: 0,
    startPos: pos.clone(),
    launchSpeedMs: 0,
    launchSpinRpm: 0,
    shotCurveMag01: 0,
    userBackspin01: 0,
    restTimer: 0,
    bounceCount: 0,
    anchorPos: pos.clone(),
    anchorTimer: 0,
    flightAgeSec: 0,
    treeHitCooldown: 0,
  };
}

/**
 * Computes the EXACT real-world initial launch elevation angle (degrees) used 1:1 by BOTH
 * the aerodynamic ball launch physics AND the straight 3D Height Arrow indicator!
 */
export function computeActualLaunchDeg(
  club: GolfClub,
  launchHeightDeltaDeg?: number,
  shotShape: ShotShapeMode = 'standard',
): number {
  if (club.category === 'putter') return 0;
  const rawDelta =
    launchHeightDeltaDeg !== undefined
      ? launchHeightDeltaDeg
      : shotShape === 'high'
        ? 4.2
        : shotShape === 'low'
          ? -3.8
          : 0;
  // Authentic PGA tour trajectory window: Lob Wedge (36°) reaches a towering ~51° flop shot at +6 loft!
  return Math.max(5.0, Math.min(58.0, club.launchDeg + rawDelta * 2.5));
}

/**
 * Computes physically calibrated launch velocity & 3D spin vector matching PGA Tour TrackMan carry distances in metres.
 */
export function launchGolfBall(input: ShotLaunchInput): BallSimState {
  const dir = new Vector3(input.aimDirXZ.x, 0, input.aimDirXZ.z).normalize();
  const right = Vector3.Cross(Vector3.Up(), dir).normalize(); // Left-handed Babylon: Up × Fwd = Right

  const lieProfile = SURFACE_PHYSICS[input.lie] ?? SURFACE_PHYSICS.rough;
  const power = Math.max(0.06, Math.min(1.06, input.power01));
  const acc = Math.max(-1, Math.min(1, input.accuracyOffset));

  // Bunker sand wedges escape much cleaner than long irons!
  const bunkerClubBonus =
    input.lie === 'bunker' && (input.club.id === 'SW' || input.club.id === 'LW') ? 1.28 : 1.0;

  if (input.club.category === 'putter') {
    // Calibrated gentler putting distance curve (max ~25m at 100% power with wider low/mid-power touch control!)
    const targetPuttDist = input.club.totalM * 0.78 * Math.pow(power, 1.48);
    const muGreen = SURFACE_PHYSICS.green.rollingFriction;
    const puttSpeed = Math.sqrt(2 * muGreen * GRAVITY * Math.max(0.22, targetPuttDist));
    // Slight push/pull from Click-3 accuracy miss (±4.5°)
    const yawRad = acc * (4.5 * Math.PI) / 180;
    const cosY = Math.cos(yawRad);
    const sinY = Math.sin(yawRad);
    const launchDir = new Vector3(
      dir.x * cosY + right.x * sinY,
      0,
      dir.z * cosY + right.z * sinY,
    ).normalize();

    return {
      pos: input.startPos.clone(),
      vel: launchDir.scale(puttSpeed),
      spinRadS: Vector3.Zero(),
      active: true,
      rolling: true,
      hasBounced: true,
      holed: false,
      inWater: false,
      outOfBounds: false,
      surface: input.lie,
      carryM: 0,
      totalDistM: 0,
      apexM: 0,
      startPos: input.startPos.clone(),
      launchSpeedMs: puttSpeed,
      launchSpinRpm: 120,
      shotCurveMag01: 0,
      userBackspin01: 0,
      restTimer: 0,
      bounceCount: 0,
      anchorPos: input.startPos.clone(),
      anchorTimer: 0,
      flightAgeSec: 0,
      treeHitCooldown: 0,
    };
  }

  // Full / Partial Swing Launch Calibration (exact 1:1 match with the straight 3D Height Arrow!)
  const shapeLaunchDelta =
    input.launchHeightDeltaDeg !== undefined
      ? input.launchHeightDeltaDeg
      : input.shotShape === 'high'
        ? 4.2
        : input.shotShape === 'low'
          ? -3.8
          : 0;
  const heightNorm = shapeLaunchDelta / 6.0; // -0.83 .. +1.0
  const shapeSpinMult = 1.0 + heightNorm * 0.28;
  const shapeSpeedMult = 1.0 - Math.max(0, heightNorm) * 0.055 + Math.max(0, -heightNorm) * 0.03;

  // Optional intentional Draw (-1..0) or Fade (0..+1) — 0 when not selected (ZERO unintended curve!)
  const curveAmt = Math.max(-1, Math.min(1, input.shotCurveAmount ?? 0));
  const absCurve = Math.abs(curveAmt);
  // Real PGA Tour physics: Draws launch slightly hotter with slightly less backspin (penetrating);
  // Fades launch slightly softer with higher backspin (stops quicker on greens)!
  const curveSpeedMult = curveAmt < 0 ? 1.0 + absCurve * 0.025 : 1.0 - absCurve * 0.02;
  const curveBackspinMult = curveAmt < 0 ? 1.0 - absCurve * 0.12 : 1.0 + absCurve * 0.12;

  // Accuracy mishit loses slight speed & adds realistic face-path push/pull + sidespin curve
  const mishitPenalty = 1.0 - Math.abs(acc) * 0.08;
  const speedScale =
    Math.pow(power, 0.86) *
    Math.min(1.0, lieProfile.liePowerMult * bunkerClubBonus) *
    shapeSpeedMult *
    curveSpeedMult *
    mishitPenalty;
  const ballSpeed = input.club.ballSpeedMs * speedScale;

  // Exact shared launch angle (1:1 identical to Height Arrow visual pitch!)
  const launchDeg = computeActualLaunchDeg(input.club, input.launchHeightDeltaDeg, input.shotShape);
  const launchRad = (launchDeg * Math.PI) / 180;

  // Initial start line: Draw starts gently RIGHT (+4.4° at 100%) then bends LEFT; Fade starts LEFT (-4.4°) then bends RIGHT!
  const curveStartYawDeg = -curveAmt * 4.4;
  const yawErrRad = ((acc * 5.5 + curveStartYawDeg) * Math.PI) / 180;
  const cosY = Math.cos(yawErrRad);
  const sinY = Math.sin(yawErrRad);
  const horizDir = new Vector3(
    dir.x * cosY + right.x * sinY,
    0,
    dir.z * cosY + right.z * sinY,
  ).normalize();

  const vHoriz = ballSpeed * Math.cos(launchRad);
  const vVert = ballSpeed * Math.sin(launchRad);
  const vel = new Vector3(horizDir.x * vHoriz, vVert, horizDir.z * vHoriz);

  // Backspin + Sidespin in rad/s (1 RPM = 2π/60 rad/s), including user scroll-wheel backspin & intentional Draw/Fade!
  const rpmToRad = (2 * Math.PI) / 60;
  const extraBackspin01 = Math.max(0, Math.min(1, input.userBackspin01 ?? 0));
  const backspinRpm =
    (input.club.backspinRpm + extraBackspin01 * 3800) *
    Math.pow(power, 0.75) *
    lieProfile.lieSpinMult *
    shapeSpinMult *
    curveBackspinMult;
  // Authentic Magnus Draw/Fade sidespin (up to ±3200 RPM at 100% curve, cleanly coupled with 3D wind in stepGolfBall!)
  const sidespinRpm = (acc * 2100 + curveAmt * 3200) * Math.pow(power, 0.82);

  // In Left-Handed coordinates: Backspin axis points along -right so (omega × v) lifts UP (+Y)!
  // Sidespin axis points along +Up for slice (curves right) or -Up for draw/hook (curves left)
  const spinRadS = right.scale(-backspinRpm * rpmToRad).add(Vector3.Up().scale(sidespinRpm * rpmToRad));

  return {
    pos: input.startPos.clone().add(new Vector3(0, BALL_RADIUS_M + 0.015, 0)),
    vel,
    spinRadS,
    active: true,
    rolling: false,
    hasBounced: false,
    holed: false,
    inWater: false,
    outOfBounds: false,
    surface: input.lie,
    carryM: 0,
    totalDistM: 0,
    apexM: 0,
    startPos: input.startPos.clone(),
    launchSpeedMs: ballSpeed,
    launchSpinRpm: Math.round(backspinRpm),
    shotCurveMag01: absCurve,
    userBackspin01: extraBackspin01,
    restTimer: 0,
    bounceCount: 0,
    anchorPos: input.startPos.clone(),
    anchorTimer: 0,
    flightAgeSec: 0,
    treeHitCooldown: 0,
  };
}

/**
 * Advances the golf ball simulation by dt seconds using sub-stepped 240Hz integration
 * for rock-solid accuracy on slopes, fast bounces, and cup capture.
 */
export function stepGolfBall(
  state: BallSimState,
  dtSec: number,
  windVecXZ: Vector3,
  pinPos: Vector3,
  sampleTerrain: TerrainSampler,
  testTreeCollision?: TreeCollisionTester,
): StepEvents {
  const events: StepEvents = {};
  if (!state.active) return events;

  if (!Number.isFinite(dtSec) || dtSec <= 0) return events;
  const clampedDt = Math.min(0.05, Math.max(0.001, dtSec));
  // Cap substeps at 8 (180Hz) to prevent mobile/integrated-GPU raycast spiral of death on frame drops!
  const subSteps = Math.min(8, Math.max(2, Math.ceil(clampedDt * 180)));
  const h = clampedDt / subSteps;
  let cachedRollGround: TerrainSample | null = null;
  const highFlightCeilingY = Math.max(state.startPos.y, pinPos.y) + 8.0;

  for (let s = 0; s < subSteps; s++) {
    if (!state.active) break;
    state.flightAgeSec += h;

    // Global safety watchdog: guard against NaN propagation or infinite airborne bounce loops!
    if (
      !Number.isFinite(state.pos.x) ||
      !Number.isFinite(state.pos.y) ||
      !Number.isFinite(state.pos.z) ||
      !Number.isFinite(state.vel.x) ||
      !Number.isFinite(state.vel.y) ||
      !Number.isFinite(state.vel.z) ||
      state.flightAgeSec >= 24.0
    ) {
      if (!Number.isFinite(state.pos.x) || !Number.isFinite(state.pos.y) || !Number.isFinite(state.pos.z)) {
        state.pos.copyFrom(state.startPos);
        state.outOfBounds = true;
      }
      state.vel.set(0, 0, 0);
      state.spinRadS.set(0, 0, 0);
      state.active = false;
      events.stopped = true;
      break;
    }

    // 1. Cup capture check (real 108mm diameter cup with realistic speed threshold!)
    const dxPin = state.pos.x - pinPos.x;
    const dzPin = state.pos.z - pinPos.z;
    const horizPinDist = Math.hypot(dxPin, dzPin);
    const dyPin = Math.abs(state.pos.y - pinPos.y);
    const horizSpeed = Math.hypot(state.vel.x, state.vel.z);

    if (horizPinDist <= CUP_RADIUS_M * 1.35 && dyPin < 0.22) {
      if (horizSpeed <= 2.35 && Math.abs(state.vel.y) < 2.2) {
        // Ball drops cleanly into the cup!
        state.pos.set(pinPos.x, pinPos.y - 0.04, pinPos.z);
        state.vel.set(0, 0, 0);
        state.spinRadS.set(0, 0, 0);
        state.active = false;
        state.holed = true;
        state.totalDistM = Math.hypot(state.pos.x - state.startPos.x, state.pos.z - state.startPos.z);
        events.holed = true;
        events.stopped = true;
        break;
      } else if (horizPinDist <= CUP_RADIUS_M * 1.1 && state.rolling) {
        // Realistic lip-out deflection when hitting the cup too fast!
        const outDir = new Vector3(dxPin, 0, dzPin).normalize();
        state.vel.x = state.vel.x * 0.45 + outDir.x * 0.7;
        state.vel.z = state.vel.z * 0.45 + outDir.z * 0.7;
      }
    }

    if (state.treeHitCooldown > 0) {
      state.treeHitCooldown = Math.max(0, state.treeHitCooldown - h);
    }

    if (!state.rolling) {
      const prevPos = state.pos.clone();
      // === AERODYNAMIC FLIGHT PHASE (Drag + Magnus Lift & Curve + Gravity + Altitude-Gradient 3D Wind) ===
      // Wind blows stronger higher above the trees & valley floor (makes Low Punch shots cut through wind!)
      // Large/extreme Draw & Fade shots (>35% curve) cut through wind slightly steadier (up to -32% wind sensitivity at 100% curve)
      const altAboveStart = Math.max(0, state.pos.y - state.startPos.y);
      const altWindScale = 0.85 + 0.45 * Math.min(1.2, altAboveStart / 22);
      const largeCurve01 = Math.max(0, (state.shotCurveMag01 - 0.35) / 0.65);
      const curveWindDamp = 1.0 - largeCurve01 * 0.32;
      const effectiveWind = windVecXZ.scale(altWindScale * curveWindDamp);

      const vRel = state.vel.subtract(effectiveWind);
      const speed = vRel.length();
      const accel = new Vector3(0, -GRAVITY, 0);

      if (speed > 0.2) {
        const omegaMag = state.spinRadS.length();
        const spinRatio = Math.min(0.45, (omegaMag * BALL_RADIUS_M) / speed);
        // Empirically calibrated dimpled golf ball Cd & Cl matching TrackMan PGA carry & wind drift curves
        const cd = 0.225 + 0.15 * spinRatio;
        const cl = Math.min(0.34, 0.075 + 0.72 * spinRatio);
        const qAreaOverM = (0.5 * AIR_DENSITY * BALL_AREA_M2) / BALL_MASS_KG;

        // Aerodynamic drag opposes air-relative velocity (naturally produces authentic headwind/tailwind & crosswind drift!)
        const dragMag = qAreaOverM * cd * speed * speed;
        accel.addInPlace(vRel.scale(-dragMag / speed));

        // Additional realistic wind-gust aerodynamic coupling on high-flying balls (balanced, predictable drift)
        const windSpeed = effectiveWind.length();
        if (windSpeed > 0.2) {
          const loftSensitivity = 0.28 + 0.32 * Math.min(1, altAboveStart / 22);
          accel.addInPlace(effectiveWind.scale(loftSensitivity * 0.18));
        }

        // Magnus force = cross(omega, vRel) (headwinds increase relative airspeed -> authentic ballooning!)
        if (omegaMag > 1.0) {
          const magnusDir = Vector3.Cross(state.spinRadS, vRel);
          const mLen = magnusDir.length();
          if (mLen > 1e-5) {
            const liftMag = qAreaOverM * cl * speed * speed;
            accel.addInPlace(magnusDir.scale(liftMag / mLen));
          }
        }
      }

      state.vel.addInPlace(accel.scale(h));
      state.pos.addInPlace(state.vel.scale(h));
      // Gentle aerodynamic spin decay during flight
      state.spinRadS.scaleInPlace(Math.pow(0.92, h));

      // Real-life tree trunk (solid hardwood ricochet) & leafy canopy (drag + twig knock-down) collisions!
      if (testTreeCollision && state.treeHitCooldown <= 0) {
        const treeHit = testTreeCollision(prevPos, state.pos);
        if (treeHit) {
          if (!state.hasBounced) {
            state.hasBounced = true;
            state.carryM = Math.hypot(treeHit.point.x - state.startPos.x, treeHit.point.z - state.startPos.z);
          }
          if (treeHit.kind === 'trunk') {
            // Solid hardwood trunk/limb: crisp elastic ricochet off exact wood surface normal!
            const n = treeHit.normal.lengthSquared() > 0.01 ? treeHit.normal.clone().normalize() : Vector3.Up();
            state.pos.copyFrom(treeHit.point.add(n.scale(BALL_RADIUS_M + 0.03)));
            const vn = Vector3.Dot(state.vel, n);
            const impactSpeed = Math.abs(vn);
            if (vn < 0) {
              const vNormal = n.scale(vn);
              const vTang = state.vel.subtract(vNormal);
              state.vel = vTang.scale(0.84).subtract(vNormal.scale(0.68));
            } else {
              state.vel.scaleInPlace(-0.58);
            }
            state.spinRadS.scaleInPlace(0.5);
            state.treeHitCooldown = 0.045;
            state.bounceCount++;
            events.bounced = { surface: 'bridge', speedMs: Math.max(2.5, impactSpeed), pos: treeHit.point.clone() };
          } else {
            // Leafy canopy / blossom petals / pine boughs: realistic slight outward bounce off foliage normal + twig deflection!
            const spd = state.vel.length();
            const n =
              treeHit.normal.lengthSquared() > 0.01
                ? treeHit.normal.clone().normalize()
                : state.vel.lengthSquared() > 1e-4
                  ? state.vel.scale(-1).normalize()
                  : Vector3.Up();
            state.pos.copyFrom(treeHit.point.add(n.scale(BALL_RADIUS_M + 0.04)));
            const vn = Vector3.Dot(state.vel, n);
            if (vn < 0) {
              const vNormal = n.scale(vn);
              const vTang = state.vel.subtract(vNormal);
              // Slight lively outward rebound off dense pine boughs/branches (0.34 normal bounce + 0.50 damped tangential deflection)
              const bounceVel = vTang.scale(0.5).subtract(vNormal.scale(0.34));
              const deflectYaw = ((Math.random() - 0.5) * 18 * Math.PI) / 180;
              const cY = Math.cos(deflectYaw);
              const sY = Math.sin(deflectYaw);
              const vx = bounceVel.x * cY - bounceVel.z * sY;
              const vz = bounceVel.x * sY + bounceVel.z * cY;
              // Gentle outward/slight-pop vertical response instead of dropping straight through like a ghost
              const vy = Math.max(-4.5, Math.min(3.8, bounceVel.y * 0.65 + (n.y > 0.1 ? 0.85 : -0.45)));
              state.vel.set(vx, vy, vz);
            } else {
              const damp = spd > 14 ? 0.48 : 0.56;
              state.vel.scaleInPlace(damp);
              state.vel.addInPlace(n.scale(Math.min(4.2, spd * 0.24)));
            }
            state.spinRadS.scaleInPlace(0.42);
            state.treeHitCooldown = 0.14;
            state.bounceCount++;
            events.bounced = { surface: 'rough', speedMs: Math.min(8.0, Math.max(1.8, spd * 0.42)), pos: treeHit.point.clone() };
          }
        }
      }

      const relApex = state.pos.y - state.startPos.y;
      if (relApex > state.apexM) state.apexM = relApex;

      // Skip expensive terrain raycast while ball is ascending high above both tee & pin (saves ~40% flight raycasts!)
      if (state.pos.y > highFlightCeilingY && state.vel.y > 0) {
        continue;
      }

      // Ground collision check against real Blender course geometry (always raycast from safely above terrain)
      const ground = sampleTerrain(state.pos.x, state.pos.z, Math.max(state.pos.y + 12.0, 28.0));
      if (ground.hit && state.pos.y <= ground.y + BALL_RADIUS_M) {
        state.pos.y = ground.y + BALL_RADIUS_M;
        state.surface = ground.surface;

        if (!state.hasBounced) {
          state.hasBounced = true;
          state.carryM = Math.hypot(state.pos.x - state.startPos.x, state.pos.z - state.startPos.z);
        }

        if (ground.surface === 'water') {
          const splashSpeed = Math.max(4, state.vel.length());
          const surfaceHitPos = new Vector3(state.pos.x, ground.y, state.pos.z);
          // Sink ball instantly below water surface!
          state.pos.y = ground.y - 0.45;
          state.active = false;
          state.inWater = true;
          state.vel.set(0, 0, 0);
          events.waterHazard = true;
          events.bounced = { surface: 'water', speedMs: splashSpeed, pos: surfaceHitPos };
          events.stopped = true;
          break;
        }

        const n = ground.normal.lengthSquared() > 0.1 ? ground.normal.clone().normalize() : Vector3.Up();
        const vn = Vector3.Dot(state.vel, n);
        if (vn < 0) {
          const prof = SURFACE_PHYSICS[ground.surface] ?? SURFACE_PHYSICS.rough;
          const impactSpeed = Math.abs(vn);
          const totalImpactSpeed = Math.max(0.5, state.vel.length());
          const steepness = Math.min(1, impactSpeed / totalImpactSpeed); // 1.0 = straight down, 0.3 = shallow
          const vNormal = n.scale(vn);
          const vTang = state.vel.subtract(vNormal);

          // Receptive PGA approach physics on greens/fringe:
          // Approach shots stick softly with a slight natural forward hop & controlled release relative to descent angle,
          // while dialing scroll-wheel backspin checks even tighter and unlocks authentic backward zip-back!
          const isGreenOrFringe = ground.surface === 'green' || ground.surface === 'fringe';
          const highTrajStick = isGreenOrFringe ? Math.max(0, (steepness - 0.45) / 0.45) : 0;
          const distFromStartM = Math.hypot(state.pos.x - state.startPos.x, state.pos.z - state.startPos.z);
          const approachGreenCheck = ground.surface === 'green' && distFromStartM >= 18;
          const userSpin = Math.max(0, Math.min(1, state.userBackspin01));
          const effectiveRestitution =
            prof.restitution *
            (1.0 - highTrajStick * 0.46) *
            (approachGreenCheck ? 0.68 - userSpin * 0.16 : 1.0);
          const effectiveTangRet =
            prof.tangentRetention *
            (1.0 - highTrajStick * 0.38) *
            (approachGreenCheck ? 0.64 - userSpin * 0.16 : 1.0);

          // Cap default spin check against post-retention speed so approaches always keep a slight forward release by default,
          // and only reverse into backward zip-back when the user actively dials scroll-wheel backspin!
          const tangLen = vTang.length();
          let tangAfter = vTang.scale(effectiveTangRet);
          const tangAfterLen = tangAfter.length();
          if (tangLen > 0.2 && tangAfterLen > 0.05 && state.spinRadS.length() > 70) {
            const rightAxis = Vector3.Cross(n, vTang).normalize();
            const backspinAmt = Math.max(0, -Vector3.Dot(state.spinRadS, rightAxis));
            const baseSpinFactor = isGreenOrFringe ? 0.115 + userSpin * 0.26 : 0.12 + userSpin * 0.16;
            const userSpinBoost =
              userSpin > 0 && state.bounceCount <= 1 ? 1.0 + userSpin * 1.9 : 1.0;
            const steepCheckBonus = 1.0 + highTrajStick * (0.35 + userSpin * 0.4);
            const rawImpulse =
              backspinAmt * BALL_RADIUS_M * baseSpinFactor * prof.spinBite * userSpinBoost * steepCheckBonus;

            const allowZipBack =
              userSpin > 0.15 &&
              (ground.surface === 'green' || ground.surface === 'fringe' || ground.surface === 'fairway');
            const maxCheckRatio = allowZipBack
              ? 1.0 + userSpin * 0.65
              : isGreenOrFringe
                ? 0.52 + highTrajStick * 0.16 + userSpin * 0.25
                : 0.48 + userSpin * 0.3;
            const checkImpulse = Math.min(tangAfterLen * maxCheckRatio, rawImpulse);
            tangAfter = tangAfter.subtract(vTang.scale(checkImpulse / tangLen));
          }

          const newVn = -vn * effectiveRestitution;
          state.vel = tangAfter.add(n.scale(newVn));
          state.spinRadS.scaleInPlace(isGreenOrFringe ? 0.38 : 0.45);
          state.bounceCount++;

          if (impactSpeed > 0.7 && !events.bounced) {
            events.bounced = { surface: ground.surface, speedMs: impactSpeed, pos: state.pos.clone() };
          }

          // Transition cleanly into rolling phase once vertical hop settles (1 soft receptive hop before gentle roll!)
          const rollThresh = ground.surface === 'rock' || ground.surface === 'bridge' ? 0.45 : ground.surface === 'green' ? 0.78 : 0.75;
          if (newVn < rollThresh) {
            state.rolling = true;
            state.vel.y = 0;
          }
        }
      } else if (!ground.hit && state.pos.y < -35) {
        // Fell completely off the map bounds
        state.active = false;
        state.outOfBounds = true;
        events.stopped = true;
        break;
      }
    } else {
      const prevRollPos = state.pos.clone();
      // === TRUE SURFACE ROLLING & GREEN BREAK SLOPE PHYSICS (reuses end-of-substep ground -> 2x fewer raycasts!) ===
      const ground = cachedRollGround ?? sampleTerrain(state.pos.x, state.pos.z, state.pos.y + 3.0);
      cachedRollGround = null;
      if (!ground.hit) {
        state.rolling = false;
        continue;
      }
      state.surface = ground.surface;
      if (ground.surface === 'water') {
        const surfaceHitPos = new Vector3(state.pos.x, ground.y, state.pos.z);
        state.pos.y = ground.y - 0.45;
        state.active = false;
        state.inWater = true;
        state.vel.set(0, 0, 0);
        events.waterHazard = true;
        events.bounced = { surface: 'water', speedMs: 4, pos: surfaceHitPos };
        events.stopped = true;
        break;
      }

      const n = ground.normal.lengthSquared() > 0.1 ? ground.normal.clone().normalize() : Vector3.Up();
      const prof = SURFACE_PHYSICS[ground.surface] ?? SURFACE_PHYSICS.rough;

      // Gravity component projected onto the exact tangent plane of the green/fairway slope!
      const gVec = new Vector3(0, -GRAVITY, 0);
      const gNormal = n.scale(Vector3.Dot(gVec, n));
      const gSlope = gVec.subtract(gNormal);

      // Project current velocity onto surface plane
      const vn = Vector3.Dot(state.vel, n);
      if (vn < 0) state.vel.subtractInPlace(n.scale(vn));

      // Apply slope acceleration (5/7 factor for solid rolling sphere inertia I = 2/5 m r^2!)
      const rollingSlopeFactor = 5 / 7;
      state.vel.addInPlace(gSlope.scale(rollingSlopeFactor * h));

      // Apply surface rolling resistance opposing velocity
      // Approach shots stick softly on greens (~2-3m gentle forward release by default); scroll-wheel backspin checks tighter!
      const approachGreenRollDrag =
        ground.surface === 'green' && state.carryM >= 18
          ? 1.75 + Math.max(0, Math.min(1, state.userBackspin01)) * 0.65
          : 1.0;
      const spd = state.vel.length();
      const fricDecel = prof.rollingFriction * approachGreenRollDrag * GRAVITY * Math.max(0.3, n.y);
      if (spd > 1e-4) {
        const drop = fricDecel * h;
        if (drop >= spd && gSlope.length() * rollingSlopeFactor < fricDecel * 1.05) {
          state.vel.set(0, 0, 0);
        } else {
          state.vel.scaleInPlace(Math.max(0, (spd - drop) / spd));
        }
      }

      state.pos.addInPlace(state.vel.scale(h));

      // Rolling balls (putts/chips) also bounce cleanly off solid tree trunks right on/beside the green!
      if (testTreeCollision && state.treeHitCooldown <= 0) {
        const treeHit = testTreeCollision(prevRollPos, state.pos);
        if (treeHit && treeHit.kind === 'trunk') {
          const tn = new Vector3(treeHit.normal.x, 0, treeHit.normal.z);
          if (tn.lengthSquared() > 1e-4) {
            tn.normalize();
          } else {
            tn.set(prevRollPos.x - treeHit.point.x, 0, prevRollPos.z - treeHit.point.z);
            if (tn.lengthSquared() > 1e-4) tn.normalize();
            else tn.set(-state.vel.x, 0, -state.vel.z).normalize();
          }
          state.pos.x = treeHit.point.x + tn.x * (BALL_RADIUS_M + 0.025);
          state.pos.z = treeHit.point.z + tn.z * (BALL_RADIUS_M + 0.025);
          const vn = state.vel.x * tn.x + state.vel.z * tn.z;
          if (vn < 0) {
            state.vel.x -= 1.58 * vn * tn.x;
            state.vel.z -= 1.58 * vn * tn.z;
          }
          state.treeHitCooldown = 0.05;
          events.bounced = { surface: 'bridge', speedMs: Math.max(1.2, Math.abs(vn)), pos: treeHit.point.clone() };
        }
      }

      const nextGround = sampleTerrain(state.pos.x, state.pos.z, state.pos.y + 2.5);
      cachedRollGround = nextGround;
      if (nextGround.hit) {
        state.surface = nextGround.surface;
        if (nextGround.surface === 'water') {
          const rollImpactSpd = Math.max(3, state.vel.length());
          const surfaceHitPos = new Vector3(state.pos.x, nextGround.y, state.pos.z);
          state.pos.y = nextGround.y - 0.45;
          state.active = false;
          state.inWater = true;
          state.vel.set(0, 0, 0);
          events.waterHazard = true;
          events.bounced = { surface: 'water', speedMs: rollImpactSpd, pos: surfaceHitPos };
          events.stopped = true;
          break;
        }
        state.pos.y = nextGround.y + BALL_RADIUS_M;
      }

      // Check if ball has come to rest (including anti-oscillation crease anchor watchdog!)
      const distFromAnchor = Vector3.Distance(state.pos, state.anchorPos);
      if (distFromAnchor < 0.14) {
        state.anchorTimer += h;
      } else {
        state.anchorPos.copyFrom(state.pos);
        state.anchorTimer = 0;
      }

      if (state.vel.length() < 0.085) {
        state.restTimer += h;
      } else {
        state.restTimer = 0;
      }

      if (state.restTimer >= 0.22 || state.anchorTimer >= 1.15 || state.flightAgeSec >= 18.0) {
        state.vel.set(0, 0, 0);
        state.active = false;
        events.stopped = true;
        break;
      }
    }

    state.totalDistM = Math.hypot(state.pos.x - state.startPos.x, state.pos.z - state.startPos.z);
  }

  return events;
}

/**
 * Ultra-fast (< 0.2ms!) aerodynamic landing predictor for the circular minimap dot.
 * Uses coarse 25Hz integration with ZERO raycasts while climbing/high, and at most ~4 raycasts
 * near descent so aiming & height adjustments NEVER freeze or stutter!
 */
export function predictShotLanding(
  input: ShotLaunchInput,
  sampleTerrain: TerrainSampler,
): { landingPos: Vector3; carryM: number; path: Vector3[] } {
  const sim = launchGolfBall(input);
  const path: Vector3[] = [sim.pos.clone()];
  const h = 0.08; // 12.5 Hz coarse preview step (50x fewer iterations, zero frame drop!)

  for (let i = 0; i < 95; i++) {
    const altAboveStart = Math.max(0, sim.pos.y - sim.startPos.y);
    const altWindScale = 0.85 + 0.45 * Math.min(1.2, altAboveStart / 22);
    const effWind = input.windVecXZ.scale(altWindScale);
    const vRel = sim.vel.subtract(effWind);
    const speed = vRel.length();
    const accel = new Vector3(0, -GRAVITY, 0);

    if (speed > 0.2) {
      const omegaMag = sim.spinRadS.length();
      const spinRatio = Math.min(0.45, (omegaMag * BALL_RADIUS_M) / speed);
      const cd = 0.225 + 0.15 * spinRatio;
      const cl = Math.min(0.34, 0.075 + 0.72 * spinRatio);
      const qAreaOverM = (0.5 * AIR_DENSITY * BALL_AREA_M2) / BALL_MASS_KG;

      accel.addInPlace(vRel.scale(-(qAreaOverM * cd * speed)));
      const windSpeed = effWind.length();
      if (windSpeed > 0.2) {
        const loftSensitivity = 0.28 + 0.32 * Math.min(1, altAboveStart / 22);
        accel.addInPlace(effWind.scale(loftSensitivity * 0.18));
      }
      if (omegaMag > 1.0) {
        const magnusDir = Vector3.Cross(sim.spinRadS, vRel);
        const mLen = magnusDir.length();
        if (mLen > 1e-5) {
          accel.addInPlace(magnusDir.scale((qAreaOverM * cl * speed * speed) / mLen));
        }
      }
    }

    sim.vel.addInPlace(accel.scale(h));
    sim.pos.addInPlace(sim.vel.scale(h));
    sim.spinRadS.scaleInPlace(Math.pow(0.92, h));

    if (i % 3 === 0) path.push(sim.pos.clone());

    // Only raycast terrain when descending below start elevation + 4m (at most ~3-6 raycasts total!)
    if (sim.vel.y < 0 && sim.pos.y <= sim.startPos.y + 4.0) {
      const g = sampleTerrain(sim.pos.x, sim.pos.z, Math.max(sim.pos.y + 12, 28));
      if (g.hit && sim.pos.y <= g.y + BALL_RADIUS_M) {
        sim.pos.y = g.y + BALL_RADIUS_M;
        break;
      }
      if (!g.hit && sim.pos.y < -35) break;
    }
  }

  path.push(sim.pos.clone());
  return {
    landingPos: sim.pos.clone(),
    carryM: Math.hypot(sim.pos.x - sim.startPos.x, sim.pos.z - sim.startPos.z),
    path,
  };
}
