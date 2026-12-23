import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PGA_TOUR_CLUBS } from './golf/clubs';
import { WALLACE_CREEK_COURSE } from './golf/courseManifest';
import { GamepadPollController, type GamepadStatusInfo } from './golf/gamepadController';
import { golfAudio } from './golf/golfAudio';
import { DEFAULT_PLAYER_APPEARANCE, type PlayerAppearanceSettings } from './golf/playerCustomizer';
import type { EditableMaterialParams } from './golf/sceneMaterialInspector';
import {
  DEFAULT_BANK_MATERIAL,
  DEFAULT_BUNKER_FRINGE,
  DEFAULT_BUNKER_SAND,
  DEFAULT_FRINGE_TURF,
  DEFAULT_GREEN_TURF,
  DEFAULT_ROUGH_GRASS,
  DEFAULT_TEE_INNER_TURF,
  DEFAULT_TEE_OUTER_TURF,
  type BankMaterialSettings,
  type BunkerFringeSettings,
  type BunkerSandSettings,
  type FringeTurfSettings,
  type GreenTurfSettings,
  type RoughGrassSettings,
} from './golf/turfMaterials';
import {
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_POST_PROCESS,
  TIME_OF_DAY_PRESETS,
  WallaceCreekEngine,
  type CameraSettings,
  type GameHudSnapshot,
  type GraphicsHealthEvent,
  type HdriPresetId,
  type LightingSettings,
  type PostProcessSettings,
  type ShotCurveMode,
  type SwingStyleMode,
} from './golf/WallaceCreekEngine';

const INITIAL_SNAPSHOT: GameHudSnapshot = {
  phase: 'loading',
  loadProgress: 5,
  loadMessage: 'Booting Wallace Creek 3D Engine...',
  presetLoadingLabel: null,
  holeLoading: null,
  hole: WALLACE_CREEK_COURSE[0],
  holeDistanceM: 128,
  holeDistancesByNumber: { 1: 128, 2: 312 },
  strokeNumber: 1,
  distanceToPinM: 128,
  elevationDeltaM: -11.4,
  playsLikeM: 118,
  lie: 'tee',
  lieLabel: 'TEE BOX',
  clubIndex: 10,
  club: PGA_TOUR_CLUBS[10],
  shotShape: 'standard',
  swingStyle: 'classic',
  launchHeightDeltaDeg: 0,
  actualLaunchDeg: PGA_TOUR_CLUBS[10].launchDeg,
  shotCurveMode: 'straight',
  shotCurveSelecting: false,
  shotCurveSweep01: 0,
  shotCurveLockedAmount: 0,
  userBackspin01: 0,
  backspinEligible: true,
  backspinWindowActive: false,
  windSpeedMs: 3.2,
  windDirDeg: 135,
  windRelativeDeg: 45,
  meterPower01: 0,
  meterLockedPower01: null,
  meterPointerU: 0.16,
  meterAccuracyPos: 0,
  meterLockedAccuracy: null,
  lastShotQuality: null,
  lastCarryM: 0,
  lastTotalM: 0,
  lastApexM: 0,
  cameraMode: 'address',
  mapInspectTip: null,
  pullbackActive: false,
  greenGridVisible: false,
  ballGridVisible: false,
  muted: false,
  lighting: { ...TIME_OF_DAY_PRESETS[1].settings },
  cameraSettings: { ...DEFAULT_CAMERA_SETTINGS },
  postProcess: { ...DEFAULT_POST_PROCESS },
  greenTurf: { ...DEFAULT_GREEN_TURF },
  teeInnerTurf: { ...DEFAULT_TEE_INNER_TURF },
  teeOuterTurf: { ...DEFAULT_TEE_OUTER_TURF },
  fringeTurf: { ...DEFAULT_FRINGE_TURF },
  roughGrass: { ...DEFAULT_ROUGH_GRASS },
  bankMaterial: { ...DEFAULT_BANK_MATERIAL },
  bunkerSand: { ...DEFAULT_BUNKER_SAND },
  bunkerFringe: { ...DEFAULT_BUNKER_FRINGE },
  playerAppearance: { ...DEFAULT_PLAYER_APPEARANCE },
  sceneMaterials: [],
  selectedMaterialId: null,
  objectPickMode: false,
  minimap: null,
  ballXZ: { x: 0, z: 0 },
  aimDirXZ: { x: 0, z: -1 },
  predictedLandingXZ: { x: -50, z: -117 },
  predictedCarryM: 124,
  banner: null,
  scoreLabel: null,
  fps: 60,
};

export function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<WallaceCreekEngine | null>(null);
  const phaseRef = useRef<GameHudSnapshot['phase']>('loading');
  const [snap, setSnap] = useState<GameHudSnapshot>(INITIAL_SNAPSHOT);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [quitScreenOpen, setQuitScreenOpen] = useState(false);
  const [customizePieOpen, setCustomizePieOpen] = useState(false);
  const customizePieOpenRef = useRef(false);
  const [engineSessionKey, setEngineSessionKey] = useState(0);
  const [graphicsAlert, setGraphicsAlert] = useState<GraphicsHealthEvent | null>(null);
  const [gamepadStatus, setGamepadStatus] = useState<GamepadStatusInfo>({
    connected: false,
    name: 'No controller detected',
  });

  const fullscreenSupported =
    typeof document !== 'undefined' &&
    Boolean(
      document.documentElement.requestFullscreen ||
        (document.documentElement as unknown as { webkitRequestFullscreen?: () => Promise<void> })
          .webkitRequestFullscreen,
    );

  const releaseFullscreenAndOrientation = useCallback(() => {
    const unlockOrient = () => {
      try {
        const orient = screen.orientation as ScreenOrientation & { unlock?: () => void };
        if (orient?.unlock) orient.unlock();
      } catch {
        // ignore on browsers without orientation lock API
      }
    };
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element;
        webkitIsFullScreen?: boolean;
        webkitExitFullscreen?: () => Promise<void>;
        mozFullScreenElement?: Element;
        mozCancelFullScreen?: () => Promise<void>;
      };
      const isFs = Boolean(
        doc.fullscreenElement || doc.webkitFullscreenElement || doc.mozFullScreenElement || doc.webkitIsFullScreen,
      );
      if (isFs) {
        if (doc.exitFullscreen) {
          void Promise.resolve(doc.exitFullscreen())
            .catch(() => {})
            .finally(unlockOrient);
        } else if (doc.webkitExitFullscreen) {
          void Promise.resolve(doc.webkitExitFullscreen())
            .catch(() => {})
            .finally(unlockOrient);
        } else if (doc.mozCancelFullScreen) {
          void Promise.resolve(doc.mozCancelFullScreen())
            .catch(() => {})
            .finally(unlockOrient);
        }
      }
    } catch {
      // ignore
    }
    unlockOrient();
    setIsFullscreen(false);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      const doc = document as Document & {
        webkitFullscreenElement?: Element;
        webkitExitFullscreen?: () => Promise<void>;
      };
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      if (doc.fullscreenElement || doc.webkitFullscreenElement) {
        releaseFullscreenAndOrientation();
      } else {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
        // Auto-lock landscape orientation on mobile phones when entering fullscreen!
        try {
          const orient = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          if (orient?.lock) await orient.lock('landscape');
        } catch {
          // Browsers without orientation lock support gracefully rely on the Rotate Phone prompt
        }
      }
    } catch {
      // Gracefully ignore if browser restricts fullscreen
    }
  }, [releaseFullscreenAndOrientation]);

  const handleQuitGame = useCallback(() => {
    // 1. Immediately unlock orientation & exit fullscreen inside user gesture so Chrome address bar/tabs return!
    releaseFullscreenAndOrientation();
    // 2. Immediately silence audio and dispose 3D WebGL engine so Chrome mobile has 0% GPU/CPU lockup!
    golfAudio.suspend();
    if (engineRef.current) {
      try {
        engineRef.current.dispose();
      } catch {
        // ignore dispose errors
      }
      engineRef.current = null;
    }
    setQuitScreenOpen(true);
    // 3. Try native close (works in standalone PWA / popup tabs)
    try {
      window.close();
    } catch {
      // Expected in normal Chrome tabs; clean Quit Screen lets user leave/close tab effortlessly
    }
  }, [releaseFullscreenAndOrientation]);

  useEffect(() => {
    const syncFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      const fs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(fs);
      // Always unlock landscape orientation whenever user exits fullscreen (including Android back/swipe!)
      if (!fs) {
        try {
          const orient = screen.orientation as ScreenOrientation & { unlock?: () => void };
          if (orient?.unlock) orient.unlock();
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener('fullscreenchange', syncFs);
    document.addEventListener('webkitfullscreenchange', syncFs);
    return () => {
      document.removeEventListener('fullscreenchange', syncFs);
      document.removeEventListener('webkitfullscreenchange', syncFs);
    };
  }, []);

  useEffect(() => {
    // When Quit Screen is active, keep 3D engine completely shut down & free WebGL/GPU memory for Chrome!
    if (quitScreenOpen) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;

    let engine: WallaceCreekEngine | null = null;
    try {
      engine = new WallaceCreekEngine(
        canvas,
        (nextSnap) => {
          phaseRef.current = nextSnap.phase;
          setSnap(nextSnap);
        },
        (healthEvt) => {
          if (healthEvt.type === 'context_restored') {
            setGraphicsAlert(null);
          } else {
            setGraphicsAlert(healthEvt);
          }
        },
      );
      engineRef.current = engine;
    } catch (err) {
      console.error('[WallaceCreek] Failed to initialize 3D WebGL engine:', err);
      setGraphicsAlert({
        type: 'fatal',
        message:
          err instanceof Error
            ? `WebGL initialization failed: ${err.message}`
            : 'WebGL graphics context could not be initialized. Click Restore or Full Reload.',
      });
      return;
    }

    const heldKeys = new Set<string>();
    const gamepadCtrl = new GamepadPollController((info) => setGamepadStatus(info));
    let aimRaf = 0;
    let hasGamepadConnected = false;
    let lastGamepadProbeMs = 0;

    const onGamepadConnected = () => {
      hasGamepadConnected = true;
    };
    const onGamepadDisconnected = () => {
      hasGamepadConnected = false;
      lastGamepadProbeMs = 0;
    };
    window.addEventListener('gamepadconnected', onGamepadConnected);
    window.addEventListener('gamepaddisconnected', onGamepadDisconnected);

    const tickAimKeys = () => {
      const eng = engineRef.current;
      if (eng && !document.hidden) {
        try {
          // Poll gamepad at 60Hz ONLY when connected; probe lazily every 500ms while disconnected (saves idle CPU!)
          const nowMs = performance.now();
          if (hasGamepadConnected || nowMs - lastGamepadProbeMs >= 500) {
            lastGamepadProbeMs = nowMs;
            gamepadCtrl.poll(eng, phaseRef.current);
          }
          if (heldKeys.size > 0) {
            const fine = heldKeys.has('ShiftLeft') || heldKeys.has('ShiftRight') ? 0.35 : 1.0;
            if (heldKeys.has('ArrowLeft') || heldKeys.has('KeyA')) {
              eng.adjustAimDeg(-0.2 * fine, true);
            }
            if (heldKeys.has('ArrowRight') || heldKeys.has('KeyD')) {
              eng.adjustAimDeg(0.2 * fine, true);
            }
            if (heldKeys.has('ArrowUp') || heldKeys.has('KeyW')) {
              eng.adjustLaunchHeightDeg(0.09 * fine, true);
            }
            if (heldKeys.has('ArrowDown') || heldKeys.has('KeyS')) {
              eng.adjustLaunchHeightDeg(-0.09 * fine, true);
            }
          }
        } catch (err) {
          console.warn('[WallaceCreek] Input poll error:', err);
        }
      }
      aimRaf = window.requestAnimationFrame(tickAimKeys);
    };
    aimRaf = window.requestAnimationFrame(tickAimKeys);

    const onUnhandledRejection = (ev: PromiseRejectionEvent) => {
      const reason = ev.reason;
      // Ignore benign aborted fetch rejections during fast preset switches or StrictMode teardown
      if (reason && typeof reason === 'object' && 'name' in reason && (reason as { name?: string }).name === 'AbortError') {
        ev.preventDefault();
        return;
      }
      console.error('[WallaceCreek] Unhandled promise rejection:', reason);
    };
    window.addEventListener('unhandledrejection', onUnhandledRejection);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      heldKeys.add(e.code);

      if (e.code === 'KeyP' && !e.repeat) {
        if (phaseRef.current !== 'loading') {
          e.preventDefault();
          golfAudio.unlockAndPreload();
          const next = !customizePieOpenRef.current;
          customizePieOpenRef.current = next;
          setCustomizePieOpen(next);
          golfAudio.playUiClick(next ? 700 : 480);
        }
        return;
      }

      if (customizePieOpenRef.current) {
        // While Customize Pie Menu is open, prevent accidental swing/camera shortcuts
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
        }
        return;
      }

      const eng = engineRef.current;
      if (!eng) return;

      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) {
        e.preventDefault();
        if (phaseRef.current === 'menu') {
          eng.startPlayHole1();
        } else {
          eng.triggerSwingClick();
        }
      } else if (e.code === 'KeyF' && !e.repeat) {
        void handleToggleFullscreen();
      } else if (e.code === 'KeyQ' && !e.repeat) {
        eng.cycleClub(-1);
      } else if (e.code === 'KeyE' && !e.repeat) {
        eng.cycleClub(1);
      } else if ((e.code === 'KeyW' || e.code === 'ArrowUp') && !e.repeat) {
        eng.adjustLaunchHeightDeg(0.5, false);
      } else if ((e.code === 'KeyS' || e.code === 'ArrowDown') && !e.repeat) {
        eng.adjustLaunchHeightDeg(-0.5, false);
      } else if ((e.code === 'KeyC' || e.code === 'Tab') && !e.repeat) {
        e.preventDefault();
        eng.toggleCameraScout();
      } else if (e.code === 'KeyV' && !e.repeat) {
        eng.toggleFlyover();
      } else if (e.code === 'KeyG' && !e.repeat) {
        eng.toggleGreenGrid();
      } else if (e.code === 'KeyB' && !e.repeat) {
        eng.toggleBallGrid();
      } else if (e.code === 'KeyR' && !e.repeat) {
        eng.mulligan();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
    };
    const onBlur = () => {
      heldKeys.clear();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.cancelAnimationFrame(aimRaf);
      window.removeEventListener('gamepadconnected', onGamepadConnected);
      window.removeEventListener('gamepaddisconnected', onGamepadDisconnected);
      window.removeEventListener('unhandledrejection', onUnhandledRejection);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      engine?.dispose();
      engineRef.current = null;
    };
  }, [handleToggleFullscreen, engineSessionKey, quitScreenOpen]);

  return (
    <div
      className={`relative w-screen h-[100dvh] overflow-hidden bg-sky-900 ${
        snap.postProcess.pixelArtEnabled ? 'pixel-art-ui' : ''
      }`}
    >
      {!quitScreenOpen && (
        <canvas
          key={engineSessionKey}
          ref={canvasRef}
          className={`w-full h-full block outline-none touch-none ${
            snap.objectPickMode ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
          }`}
        />
      )}
      {graphicsAlert && (
        <div className="fixed inset-0 z-[120] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-auto">
          <div className="max-w-md w-full rounded-2xl border border-amber-400/40 bg-slate-900/95 text-white p-6 shadow-2xl text-center space-y-4">
            <h2 className="text-lg font-black tracking-wide text-amber-300">
              {graphicsAlert.type === 'tab_paused'
                ? 'GPU Paused (Active in Another Tab)'
                : graphicsAlert.type === 'context_lost'
                  ? 'WebGL Graphics Context Paused'
                  : '3D Engine Safety Pause'}
            </h2>
            <p className="text-sm text-sky-100/85 leading-relaxed">{graphicsAlert.message}</p>
            <div className="flex items-center justify-center gap-3">
              {graphicsAlert.type === 'tab_paused' ? (
                <button
                  type="button"
                  onClick={() => {
                    setGraphicsAlert(null);
                    engineRef.current?.resumeInThisTab();
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer transition"
                >
                  Resume in This Tab
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setGraphicsAlert(null);
                      setSnap(INITIAL_SNAPSHOT);
                      setEngineSessionKey((k) => k + 1);
                    }}
                    className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer transition"
                  >
                    Restore 3D Engine
                  </button>
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="px-4 py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-bold text-sm cursor-pointer transition"
                  >
                    Full Reload
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      <GameHud
        snap={snap}
        gamepadStatus={gamepadStatus}
        isFullscreen={isFullscreen}
        fullscreenSupported={fullscreenSupported}
        quitScreenOpen={quitScreenOpen}
        customizePieOpen={customizePieOpen}
        onToggleCustomizePie={() => {
          const next = !customizePieOpenRef.current;
          customizePieOpenRef.current = next;
          setCustomizePieOpen(next);
        }}
        onCloseCustomizePie={() => {
          customizePieOpenRef.current = false;
          setCustomizePieOpen(false);
        }}
        onSelectHole={(holeNumber: number, startPlaying?: boolean) => {
          setQuitScreenOpen(false);
          customizePieOpenRef.current = false;
          setCustomizePieOpen(false);
          engineRef.current?.selectHole(holeNumber, startPlaying ?? true);
        }}
        onPlayNextHole={() => {
          setQuitScreenOpen(false);
          customizePieOpenRef.current = false;
          setCustomizePieOpen(false);
          engineRef.current?.playNextHole();
        }}
        onReturnToMenu={() => {
          setQuitScreenOpen(false);
          customizePieOpenRef.current = false;
          setCustomizePieOpen(false);
          engineRef.current?.enterMenu();
        }}
        onQuitGame={handleQuitGame}
        onReturnFromQuit={() => {
          setSnap(INITIAL_SNAPSHOT);
          setQuitScreenOpen(false);
          customizePieOpenRef.current = false;
          setCustomizePieOpen(false);
          setEngineSessionKey((k) => k + 1);
          golfAudio.resume();
        }}
        onToggleFullscreen={() => void handleToggleFullscreen()}
        onSwingClick={() => engineRef.current?.triggerSwingClick()}
        onSetSetupStep={(step) => engineRef.current?.setSetupStep(step)}
        onAdjustAimDeg={(d) => engineRef.current?.adjustAimDeg(d)}
        onAdjustLaunchHeightDeg={(d) => engineRef.current?.adjustLaunchHeightDeg(d)}
        onAdjustBackspin={(d) => engineRef.current?.adjustBackspin(d)}
        onCycleClub={(d) => engineRef.current?.cycleClub(d)}
        onSetShotShape={(s) => engineRef.current?.setShotShape(s)}
        onToggleSwingStyle={() => engineRef.current?.toggleSwingStyle()}
        onSetSwingStyle={(style: SwingStyleMode) => engineRef.current?.setSwingStyle(style)}
        onSelectCurveMode={(m: ShotCurveMode) => engineRef.current?.selectShotCurveMode(m)}
        onLockCurve={(v?: number) => engineRef.current?.lockShotCurve(v)}
        onToggleScout={() => engineRef.current?.toggleCameraScout()}
        onToggleGreenOrbit={() => engineRef.current?.toggleGreenOrbit()}
        onTogglePullback={() => engineRef.current?.toggleCameraPullback()}
        onRandomizePin={() => engineRef.current?.randomizePinOnGreen()}
        onToggleFlyover={() => engineRef.current?.toggleFlyover()}
        onToggleGreenGrid={() => engineRef.current?.toggleGreenGrid()}
        onToggleBallGrid={() => engineRef.current?.toggleBallGrid()}
        onMulligan={() => engineRef.current?.mulligan()}
        onResetHole={() => engineRef.current?.resetHole(false)}
        onToggleMute={() => engineRef.current?.toggleMute()}
        onApplyPreset={(id: HdriPresetId) => void engineRef.current?.applyTimeOfDayPreset(id)}
        onUpdateLighting={(p: Partial<LightingSettings>) => engineRef.current?.updateLighting(p)}
        onUpdateCameraSettings={(p: Partial<CameraSettings>) => engineRef.current?.updateCameraSettings(p)}
        onUpdatePostProcess={(p: Partial<PostProcessSettings>) => engineRef.current?.updatePostProcess(p)}
        onUpdateGreenTurf={(p: Partial<GreenTurfSettings>) => engineRef.current?.updateGreenTurf(p)}
        onUpdateTeeInnerTurf={(p: Partial<GreenTurfSettings>) => engineRef.current?.updateTeeInnerTurf(p)}
        onUpdateTeeOuterTurf={(p: Partial<GreenTurfSettings>) => engineRef.current?.updateTeeOuterTurf(p)}
        onUpdateFringeTurf={(p: Partial<FringeTurfSettings>) => engineRef.current?.updateFringeTurf(p)}
        onUpdateRoughGrass={(p: Partial<RoughGrassSettings>) => engineRef.current?.updateRoughGrass(p)}
        onUpdateBankMaterial={(p: Partial<BankMaterialSettings>) => engineRef.current?.updateBankMaterial(p)}
        onUpdateBunkerSand={(p: Partial<BunkerSandSettings>) => engineRef.current?.updateBunkerSand(p)}
        onUpdateBunkerFringe={(p: Partial<BunkerFringeSettings>) => engineRef.current?.updateBunkerFringe(p)}
        onUpdatePlayerAppearance={(p: Partial<PlayerAppearanceSettings>) =>
          engineRef.current?.updatePlayerAppearance(p)
        }
        onSetObjectPickMode={(en: boolean) => engineRef.current?.setObjectPickMode(en)}
        onSelectSceneMaterial={(id: string | null) => engineRef.current?.selectSceneMaterial(id)}
        onUpdateSceneMaterial={(id: string, p: Partial<EditableMaterialParams>) =>
          engineRef.current?.updateSceneMaterial(id, p)
        }
        onResetSceneMaterial={(id: string) => engineRef.current?.resetSceneMaterial(id)}
        onExportDevJson={() => engineRef.current?.exportDevSettingsJson() ?? '{}'}
        onToggleGreenInspect={() => engineRef.current?.toggleGreenInspect()}
        onUpdateWind={(spd, dir) => engineRef.current?.setWind(spd, dir)}
        onRandomizeWind={() => engineRef.current?.randomizeWind(true)}
        onInspectMapArea={(wx, wz) => engineRef.current?.inspectMapArea(wx, wz)}
        onCancelMapInspect={() => engineRef.current?.cancelMapInspect(true)}
      />
    </div>
  );
}

export default App;
