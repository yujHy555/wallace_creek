import React, { useEffect, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleDot,
  Flag,
  Gamepad2,
  Grid3X3,
  Home,
  Maximize2,
  Minimize2,
  Orbit,
  Pause,
  Plane,
  RefreshCw,
  RotateCcw,
  Settings,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  X,
  ZoomOut,
} from 'lucide-react';
import { SURFACE_PHYSICS, WALLACE_CREEK_COURSE } from '../golf/courseManifest';
import { golfAudio } from '../golf/golfAudio';
import type { GamepadStatusInfo } from '../golf/gamepadController';
import type { PlayerAppearanceSettings } from '../golf/playerCustomizer';
import type { EditableMaterialParams } from '../golf/sceneMaterialInspector';
import type {
  BankMaterialSettings,
  BunkerFringeSettings,
  BunkerSandSettings,
  FringeTurfSettings,
  GreenTurfSettings,
  RoughGrassSettings,
} from '../golf/turfMaterials';
import {
  TIME_OF_DAY_PRESETS,
  type CameraSettings,
  type GameHudSnapshot,
  type HdriPresetId,
  type LightingSettings,
  type PostProcessSettings,
  type ShotCurveMode,
} from '../golf/WallaceCreekEngine';
import { ControlsDiagram } from './ControlsDiagram';
import { DevZonePanel } from './DevZonePanel';
import { HoleMinimap } from './HoleMinimap';
import { MainMenu } from './MainMenu';
import { SwingMeter } from './SwingMeter';

interface GameHudProps {
  snap: GameHudSnapshot;
  gamepadStatus: GamepadStatusInfo;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  quitScreenOpen: boolean;
  onPlayHole1: () => void;
  onReturnToMenu: () => void;
  onQuitGame: () => void;
  onReturnFromQuit: () => void;
  onToggleFullscreen: () => void;
  onSwingClick: () => void;
  onSetSetupStep: (step: 'setup_club' | 'setup_direction' | 'setup_height' | 'aiming') => void;
  onAdjustAimDeg: (deltaDeg: number) => void;
  onAdjustLaunchHeightDeg: (deltaDeg: number) => void;
  onAdjustBackspin: (delta01: number) => void;
  onCycleClub: (delta: number) => void;
  onSetShotShape: (shape: 'low' | 'standard' | 'high') => void;
  onSelectCurveMode: (mode: ShotCurveMode) => void;
  onLockCurve: (explicit01?: number) => void;
  onToggleScout: () => void;
  onToggleGreenOrbit: () => void;
  onTogglePullback: () => void;
  onRandomizePin: () => void;
  onToggleFlyover: () => void;
  onToggleGreenGrid: () => void;
  onToggleBallGrid: () => void;
  onMulligan: () => void;
  onResetHole: () => void;
  onToggleMute: () => void;
  onApplyPreset: (id: HdriPresetId) => void;
  onUpdateLighting: (partial: Partial<LightingSettings>) => void;
  onUpdateCameraSettings: (partial: Partial<CameraSettings>) => void;
  onUpdatePostProcess: (partial: Partial<PostProcessSettings>) => void;
  onUpdateGreenTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateTeeInnerTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateTeeOuterTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateFringeTurf: (partial: Partial<FringeTurfSettings>) => void;
  onUpdateRoughGrass: (partial: Partial<RoughGrassSettings>) => void;
  onUpdateBankMaterial: (partial: Partial<BankMaterialSettings>) => void;
  onUpdateBunkerSand: (partial: Partial<BunkerSandSettings>) => void;
  onUpdateBunkerFringe: (partial: Partial<BunkerFringeSettings>) => void;
  onUpdatePlayerAppearance: (partial: Partial<PlayerAppearanceSettings>) => void;
  onSetObjectPickMode: (enabled: boolean) => void;
  onSelectSceneMaterial: (id: string | null) => void;
  onUpdateSceneMaterial: (id: string, partial: Partial<EditableMaterialParams>) => void;
  onResetSceneMaterial: (id: string) => void;
  onExportDevJson: () => string;
  onToggleGreenInspect: () => void;
  onUpdateWind: (speedMs: number, dirDeg: number) => void;
  onRandomizeWind: () => void;
}

interface ViewportProfile {
  width: number;
  height: number;
  isMobilePortrait: boolean;
  isShortLandscape: boolean;
  isCompact: boolean;
}

function useViewportProfile(): ViewportProfile {
  const read = (): ViewportProfile => {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const height = typeof window !== 'undefined' ? window.innerHeight : 720;
    const isMobilePortrait = width < 768 && height >= width;
    const isShortLandscape = height <= 520 && width > height;
    return {
      width,
      height,
      isMobilePortrait,
      isShortLandscape,
      isCompact: isMobilePortrait || isShortLandscape,
    };
  };

  const [vp, setVp] = useState<ViewportProfile>(read);
  useEffect(() => {
    const onResize = () => setVp(read());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);
  return vp;
}

export const GameHud: React.FC<GameHudProps> = ({
  snap,
  gamepadStatus,
  isFullscreen,
  fullscreenSupported,
  quitScreenOpen,
  onPlayHole1,
  onReturnToMenu,
  onQuitGame,
  onReturnFromQuit,
  onToggleFullscreen,
  onSwingClick,
  onSetSetupStep,
  onAdjustAimDeg,
  onAdjustLaunchHeightDeg,
  onAdjustBackspin,
  onCycleClub,
  onSetShotShape,
  onSelectCurveMode,
  onLockCurve,
  onToggleScout,
  onToggleGreenOrbit,
  onTogglePullback,
  onRandomizePin,
  onToggleFlyover,
  onToggleGreenGrid,
  onToggleBallGrid,
  onMulligan,
  onResetHole,
  onToggleMute,
  onApplyPreset,
  onUpdateLighting,
  onUpdateCameraSettings,
  onUpdatePostProcess,
  onUpdateGreenTurf,
  onUpdateTeeInnerTurf,
  onUpdateTeeOuterTurf,
  onUpdateFringeTurf,
  onUpdateRoughGrass,
  onUpdateBankMaterial,
  onUpdateBunkerSand,
  onUpdateBunkerFringe,
  onUpdatePlayerAppearance,
  onSetObjectPickMode,
  onSelectSceneMaterial,
  onUpdateSceneMaterial,
  onResetSceneMaterial,
  onExportDevJson,
  onToggleGreenInspect,
  onUpdateWind,
  onRandomizeWind,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'controls' | 'course'>('controls');
  const vp = useViewportProfile();

  const {
    phase,
    loadProgress,
    loadMessage,
    presetLoadingLabel,
    hole,
    holeDistanceM,
    strokeNumber,
    distanceToPinM,
    elevationDeltaM,
    playsLikeM,
    lie,
    lieLabel,
    club,
    shotShape,
    userBackspin01,
    backspinEligible,
    backspinWindowActive,
    cameraMode,
    pullbackActive,
    greenGridVisible,
    ballGridVisible,
    muted,
    lighting,
    cameraSettings,
    postProcess,
    greenTurf,
    teeInnerTurf,
    teeOuterTurf,
    fringeTurf,
    roughGrass,
    bankMaterial,
    bunkerSand,
    bunkerFringe,
    playerAppearance,
    sceneMaterials,
    selectedMaterialId,
    objectPickMode,
    windSpeedMs,
    windDirDeg,
    banner,
    scoreLabel,
    fps,
  } = snap;
  void onSetSetupStep;

  const lieColor = SURFACE_PHYSICS[lie]?.colorHex ?? '#6bd12e';
  const swingBtnLabel =
    phase === 'backswing'
      ? 'POWER!'
      : phase === 'accuracy'
        ? 'IMPACT!'
        : phase === 'flyover'
          ? 'PLAY!'
          : club.category === 'putter'
            ? 'PUTT!'
            : 'SWING!';

  const clickSfx = (freq = 580) => {
    golfAudio.unlockAndPreload();
    golfAudio.playUiClick(freq);
  };
  const handleHighClick = () => {
    clickSfx(680);
    onAdjustLaunchHeightDeg(0.5);
  };
  const handleLowClick = () => {
    clickSfx(470);
    onAdjustLaunchHeightDeg(-0.5);
  };
  const handleCycleShotShape = () => {
    clickSfx(620);
    const next = shotShape === 'standard' ? 'high' : shotShape === 'high' ? 'low' : 'standard';
    onSetShotShape(next);
  };

  return (
    <>
      {/* === MANDATORY MOBILE LANDSCAPE ORIENTATION GATE === */}
      {vp.isMobilePortrait && phase !== 'loading' && (
        <div className="fixed inset-0 z-[75] pointer-events-auto flex flex-col items-center justify-center bg-gradient-to-b from-sky-950 via-blue-950 to-slate-950 text-white p-6 text-center">
          <img
            src="/assets/ui/wallace-logo.png"
            alt="Wallace Creek Golf"
            className="w-[min(68vw,280px)] mb-6 drop-shadow-[0_10px_22px_rgba(0,0,0,0.65)]"
          />
          <div className="w-20 h-20 rounded-3xl arcade-pill flex items-center justify-center mb-5 shadow-2xl">
            <Smartphone className="w-11 h-11 text-yellow-300 animate-pulse -rotate-90 transition-transform" />
          </div>
          <h2 className="text-2xl font-black tracking-wide text-yellow-300 arcade-text-shadow mb-2">
            ROTATE TO LANDSCAPE
          </h2>
          <p className="text-sm font-bold text-sky-100 max-w-xs mb-6 leading-relaxed">
            Turn your phone sideways to play Wallace Creek Golf in crisp widescreen landscape mode.
          </p>
          {fullscreenSupported && (
            <button
              onClick={onToggleFullscreen}
              className="arcade-btn-green px-6 py-3 rounded-2xl text-base font-black text-white arcade-text-shadow flex items-center gap-2 cursor-pointer"
            >
              <Maximize2 className="w-5 h-5" />
              FULLSCREEN LANDSCAPE
            </button>
          )}
        </div>
      )}

      {/* === ALWAYS-ON FPS + COLLAPSIBLE LIVE DEV ZONE PANEL === */}
      <DevZonePanel
        lighting={lighting}
        cameraSettings={cameraSettings}
        postProcess={postProcess}
        greenTurf={greenTurf}
        teeInnerTurf={teeInnerTurf}
        teeOuterTurf={teeOuterTurf}
        fringeTurf={fringeTurf}
        roughGrass={roughGrass}
        bankMaterial={bankMaterial}
        bunkerSand={bunkerSand}
        bunkerFringe={bunkerFringe}
        playerAppearance={playerAppearance}
        sceneMaterials={sceneMaterials}
        selectedMaterialId={selectedMaterialId}
        objectPickMode={objectPickMode}
        cameraMode={cameraMode}
        windSpeedMs={windSpeedMs}
        windDirDeg={windDirDeg}
        fps={fps}
        hideTopPill={vp.isShortLandscape && phase !== 'menu'}
        onApplyPreset={onApplyPreset}
        onUpdateLighting={onUpdateLighting}
        onUpdateCameraSettings={onUpdateCameraSettings}
        onUpdatePostProcess={onUpdatePostProcess}
        onUpdateGreenTurf={onUpdateGreenTurf}
        onUpdateTeeInnerTurf={onUpdateTeeInnerTurf}
        onUpdateTeeOuterTurf={onUpdateTeeOuterTurf}
        onUpdateFringeTurf={onUpdateFringeTurf}
        onUpdateRoughGrass={onUpdateRoughGrass}
        onUpdateBankMaterial={onUpdateBankMaterial}
        onUpdateBunkerSand={onUpdateBunkerSand}
        onUpdateBunkerFringe={onUpdateBunkerFringe}
        onUpdatePlayerAppearance={onUpdatePlayerAppearance}
        onSetObjectPickMode={onSetObjectPickMode}
        onSelectSceneMaterial={onSelectSceneMaterial}
        onUpdateSceneMaterial={onUpdateSceneMaterial}
        onResetSceneMaterial={onResetSceneMaterial}
        onExportDevJson={onExportDevJson}
        onToggleGreenInspect={onToggleGreenInspect}
        onUpdateWind={onUpdateWind}
      />

      {/* === TIME-OF-DAY 2K HDRI PRESET PRELOADER OVERLAY (ZERO POP-IN!) === */}
      {presetLoadingLabel && phase !== 'loading' && (
        <div className="fixed inset-0 z-[60] pointer-events-auto flex flex-col items-center justify-center bg-slate-950/88 backdrop-blur-md text-white px-6">
          <div className="arcade-card rounded-3xl px-8 py-6 flex flex-col items-center gap-3 shadow-2xl max-w-sm w-full text-center">
            <div className="w-10 h-10 rounded-full border-4 border-sky-200/30 border-t-yellow-300 animate-spin" />
            <div className="text-lg font-black tracking-wide text-yellow-300 arcade-text-shadow">
              {presetLoadingLabel}
            </div>
            <div className="text-xs font-bold text-sky-100">
              Preparing 2K HDRI Sky Dome & Linked Sun Lighting...
            </div>
          </div>
        </div>
      )}

      {/* === LOADING OVERLAY === */}
      {phase === 'loading' && (
        <div className="fixed inset-0 z-50 pointer-events-auto flex flex-col items-center justify-center bg-gradient-to-b from-sky-900 via-blue-950 to-slate-950 text-white px-6">
          <img
            src="/assets/ui/wallace-logo.png"
            alt="Wallace Creek Golf"
            className="w-[min(78vw,360px)] drop-shadow-[0_12px_24px_rgba(0,0,0,0.6)] mb-6"
          />
          <div className="w-[min(80vw,360px)] h-5 rounded-full bg-slate-900/90 border-2 border-sky-300/60 overflow-hidden p-0.5 shadow-xl">
            <div
              className="h-full rounded-full transition-all duration-150"
              style={{
                width: `${Math.max(8, loadProgress)}%`,
                background: 'linear-gradient(90deg, #4be05c, #d9f536, #ff9924)',
              }}
            />
          </div>
          <p className="mt-3 text-xs sm:text-base font-bold tracking-wide text-sky-100 arcade-text-shadow text-center">
            {loadMessage}
          </p>
        </div>
      )}

      {/* === QUIT SCREEN OVERLAY === */}
      {quitScreenOpen && (
        <div className="fixed inset-0 z-50 pointer-events-auto flex flex-col items-center justify-center bg-slate-950/90 backdrop-blur-md text-white p-6 text-center">
          <img
            src="/assets/ui/wallace-logo.png"
            alt="Wallace Creek Golf"
            className="w-[min(72vw,320px)] mb-5 drop-shadow-[0_10px_20px_rgba(0,0,0,0.6)]"
          />
          <h2 className="text-2xl sm:text-3xl font-black text-yellow-300 arcade-text-shadow mb-2">
            THANKS FOR PLAYING!
          </h2>
          <p className="text-sm text-sky-100 max-w-sm mb-6">
            You can safely close this browser tab, or jump right back onto the first tee at Wallace Creek.
          </p>
          <button
            onClick={onReturnFromQuit}
            className="arcade-btn-green px-8 py-3.5 rounded-2xl text-xl font-black text-white arcade-text-shadow cursor-pointer"
          >
            RETURN TO MENU
          </button>
        </div>
      )}

      {/* === ANIMATED 3D MAIN MENU === */}
      {phase === 'menu' && !quitScreenOpen && (
        <MainMenu
          holeDistanceM={holeDistanceM}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          onPlayHole1={onPlayHole1}
          onToggleFullscreen={onToggleFullscreen}
          onOpenSettings={() => setSettingsOpen(true)}
          onQuitGame={onQuitGame}
        />
      )}

      {/* === IN-GAME HUD (CLEAN REFERENCE DESIGN + ADAPTIVE DESKTOP/MOBILE) === */}
      {phase !== 'loading' && phase !== 'menu' && !quitScreenOpen && (
        <div
          className={`fixed inset-0 pointer-events-none z-20 flex flex-col justify-between safe-hud ${
            vp.isMobilePortrait ? '!pt-10' : ''
          }`}
        >
          {/* ==================== TOP ROW ==================== */}
          <div className="flex items-start justify-between w-full gap-1.5 sm:gap-2">
            {/* TOP-LEFT: Glossy Pause Button + Clean Hole Pill + Essential Utility Icons */}
            <div className="flex items-start gap-1.5 sm:gap-3 pointer-events-auto min-w-0">
              {/* Square Glossy Pause / Menu Button matching clean UI reference */}
              <button
                onClick={() => {
                  clickSfx(500);
                  onReturnToMenu();
                }}
                className={`arcade-pill rounded-2xl flex items-center justify-center text-white cursor-pointer hover:brightness-110 active:scale-95 shrink-0 ${
                  vp.isMobilePortrait
                    ? 'w-10 h-10 rounded-xl'
                    : vp.isShortLandscape
                      ? 'w-9 h-9 rounded-xl'
                      : 'w-14 h-14 sm:w-15 sm:h-15 lg:w-16 lg:h-16'
                }`}
                title="Pause / Main Menu"
              >
                <Pause
                  className={`${
                    vp.isMobilePortrait
                      ? 'w-5 h-5'
                      : vp.isShortLandscape
                        ? 'w-4.5 h-4.5'
                        : 'w-7 h-7 lg:w-8 lg:h-8'
                  } fill-white stroke-white`}
                />
              </button>

              {vp.isShortLandscape ? (
                /* ---------- ULTRA-CLEAN ZERO-CLUTTER MOBILE LANDSCAPE TOP-LEFT BAR ---------- */
                <div className="flex flex-col items-start gap-1 min-w-0">
                  <div className="arcade-pill px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-white font-black text-[11px] tracking-wide arcade-text-shadow whitespace-nowrap tabular-nums">
                    <span className="text-yellow-300">H{hole.number}</span>
                    <span className="opacity-45">·</span>
                    <span>PAR {hole.par}</span>
                    <span className="opacity-45">·</span>
                    <span className="text-emerald-300">
                      PIN {distanceToPinM < 20 ? distanceToPinM.toFixed(1) : Math.round(distanceToPinM)}M
                    </span>
                    <span className="opacity-45">·</span>
                    <span className="text-yellow-200">PLAYS {playsLikeM}M</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        clickSfx(640);
                        onTogglePullback();
                      }}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 text-white ${
                        pullbackActive ? 'arcade-btn-gold animate-pulse' : 'arcade-pill'
                      }`}
                      title="Camera Pullback View"
                    >
                      <ZoomOut className="w-4.5 h-4.5" strokeWidth={2.4} />
                    </button>
                    <button
                      onClick={() => {
                        clickSfx(720);
                        onRandomizePin();
                      }}
                      className="arcade-pill w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 text-rose-300"
                      title="Move Pin to Random Position on Green"
                    >
                      <Flag className="w-4.5 h-4.5" strokeWidth={2.4} />
                    </button>
                    <button
                      onClick={() => {
                        clickSfx(690);
                        onToggleGreenOrbit();
                      }}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 text-white ${
                        cameraMode === 'green_orbit' ? 'arcade-btn-gold animate-pulse' : 'arcade-pill'
                      }`}
                      title="360° Continuous Green Fly-Around"
                    >
                      <Orbit className="w-4.5 h-4.5" strokeWidth={2.4} />
                    </button>
                    <button
                      onClick={() => {
                        clickSfx(600);
                        onToggleGreenGrid();
                      }}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 text-white ${
                        greenGridVisible ? 'arcade-btn-green' : 'arcade-pill'
                      }`}
                      title="Toggle 3D Green Grid"
                    >
                      <Grid3X3 className="w-4.5 h-4.5" strokeWidth={2.4} />
                    </button>
                    <button
                      onClick={() => {
                        clickSfx(520);
                        onMulligan();
                      }}
                      className="arcade-pill w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 text-white"
                      title="Mulligan / Re-hit"
                    >
                      <RotateCcw className="w-4.5 h-4.5" strokeWidth={2.4} />
                    </button>
                    <button
                      onClick={() => {
                        clickSfx(muted ? 660 : 440);
                        onToggleMute();
                      }}
                      className="arcade-pill w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer active:scale-95 text-white"
                      title={muted ? 'Unmute Audio' : 'Mute Audio'}
                    >
                      {muted ? (
                        <VolumeX className="w-4.5 h-4.5 text-rose-300" strokeWidth={2.4} />
                      ) : (
                        <Volume2 className="w-4.5 h-4.5 text-lime-300" strokeWidth={2.4} />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-start gap-1.5 min-w-0">
                  <img
                    src="/assets/ui/wallace-logo.png"
                    alt="Wallace Creek Golf"
                    className={`${
                      vp.isMobilePortrait
                        ? 'w-24 -mt-0.5'
                        : 'w-52 sm:w-64 lg:w-72 -mt-2'
                    } select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.48)]`}
                  />

                  {/* Clean Glossy Blue Hole Pill — Real Calculated Hole 1 Metric Data! */}
                  <div
                    className={`arcade-pill rounded-xl flex items-center text-white font-black tracking-wide arcade-text-shadow whitespace-nowrap ${
                      vp.isCompact ? 'px-2.5 py-0.5 gap-1 text-[10.5px]' : 'px-5 py-1.5 gap-2.5 text-sm sm:text-lg'
                    }`}
                  >
                    <span className="text-yellow-300">{vp.isCompact ? `H${hole.number}` : `HOLE ${hole.number}`}</span>
                    <span className="opacity-50">|</span>
                    <span>PAR {hole.par}</span>
                    <span className="opacity-50">|</span>
                    <span className="text-emerald-300">{holeDistanceM} M</span>
                  </div>

                  {/* Live Pin Distance Telemetry Row (isolated so tool buttons below NEVER jump!) */}
                  <div className="flex flex-col items-start gap-2 mt-1">
                    <div
                      className={`${
                        vp.isCompact
                          ? 'px-2.5 py-0.5 text-[11px] gap-1.5'
                          : 'px-4 py-1.5 text-xs sm:text-sm lg:text-[15px] gap-2.5 min-w-[262px]'
                      } rounded-full font-extrabold text-white arcade-text-shadow flex items-center tabular-nums`}
                      style={{
                        background: 'rgba(15, 33, 74, 0.86)',
                        border: '2px solid rgba(135, 192, 255, 0.6)',
                      }}
                    >
                      <span>PIN {distanceToPinM < 20 ? distanceToPinM.toFixed(1) : Math.round(distanceToPinM)}M</span>
                      <span className="opacity-45">·</span>
                      <span className={elevationDeltaM < -0.4 ? 'text-cyan-300' : elevationDeltaM > 0.4 ? 'text-amber-300' : 'text-white'}>
                        {elevationDeltaM >= 0 ? `+${elevationDeltaM.toFixed(1)}` : elevationDeltaM.toFixed(1)}M
                      </span>
                      {!vp.isMobilePortrait && (
                        <>
                          <span className="opacity-45">·</span>
                          <span className="text-yellow-300">PLAYS {playsLikeM}M</span>
                        </>
                      )}
                    </div>

                    {!vp.isMobilePortrait && (() => {
                      const topBtnCls = 'w-12 h-12 sm:w-13 sm:h-13 lg:w-14 lg:h-14 rounded-2xl';
                      const topIconCls = 'w-6 h-6 sm:w-6.5 sm:h-6.5 lg:w-7 lg:h-7';
                      return (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              clickSfx(640);
                              onTogglePullback();
                            }}
                            className={`${topBtnCls} flex items-center justify-center cursor-pointer transition active:scale-95 text-white ${
                              pullbackActive ? 'arcade-btn-gold animate-pulse' : 'arcade-pill hover:brightness-110'
                            }`}
                            title="Camera Pullback View (-5m back, +2m up for 3s)"
                          >
                            <ZoomOut className={topIconCls} strokeWidth={2.35} />
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(720);
                              onRandomizePin();
                            }}
                            className={`arcade-pill ${topBtnCls} flex items-center justify-center cursor-pointer transition active:scale-95 text-rose-300 hover:brightness-110`}
                            title="Move Pin to Random Position on Green"
                          >
                            <Flag className={topIconCls} strokeWidth={2.35} />
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(680);
                              onToggleFlyover();
                            }}
                            className={`${topBtnCls} flex items-center justify-center cursor-pointer transition active:scale-95 text-white ${
                              phase === 'flyover' ? 'arcade-btn-gold animate-pulse' : 'arcade-pill hover:brightness-110'
                            }`}
                            title={phase === 'flyover' ? 'Cancel Flythrough (V)' : 'Hole Flythrough (V)'}
                          >
                            <Plane className={topIconCls} strokeWidth={2.35} />
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(690);
                              onToggleGreenOrbit();
                            }}
                            className={`${topBtnCls} flex items-center justify-center cursor-pointer transition active:scale-95 text-white ${
                              cameraMode === 'green_orbit' ? 'arcade-btn-gold animate-pulse' : 'arcade-pill hover:brightness-110'
                            }`}
                            title="360° Continuous Green Fly-Around"
                          >
                            <Orbit className={topIconCls} strokeWidth={2.35} />
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(600);
                              onToggleGreenGrid();
                            }}
                            className={`${topBtnCls} flex items-center justify-center cursor-pointer transition active:scale-95 text-white ${
                              greenGridVisible ? 'arcade-btn-green' : 'arcade-pill hover:brightness-110'
                            }`}
                            title="Toggle 3D Green Grid (G)"
                          >
                            <Grid3X3 className={topIconCls} strokeWidth={2.35} />
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(620);
                              onToggleBallGrid();
                            }}
                            className={`${topBtnCls} flex items-center justify-center cursor-pointer transition active:scale-95 text-white ${
                              ballGridVisible ? 'arcade-btn-green' : 'arcade-pill hover:brightness-110'
                            }`}
                            title="Toggle Ball Grid / Break Beads (B)"
                          >
                            <CircleDot className={topIconCls} strokeWidth={2.35} />
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(520);
                              onMulligan();
                            }}
                            className={`arcade-pill ${topBtnCls} flex items-center justify-center cursor-pointer active:scale-95 text-white hover:brightness-110`}
                            title="Mulligan / Re-hit (R)"
                          >
                            <RotateCcw className={topIconCls} strokeWidth={2.35} />
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(480);
                              onResetHole();
                            }}
                            className={`arcade-pill ${topBtnCls} flex items-center justify-center cursor-pointer active:scale-95 text-white hover:brightness-110`}
                            title="Restart Hole 1"
                          >
                            <RefreshCw className={`${topIconCls} text-yellow-300`} strokeWidth={2.35} />
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(700);
                              onToggleFullscreen();
                            }}
                            className={`arcade-pill ${topBtnCls} flex items-center justify-center cursor-pointer active:scale-95 text-white hover:brightness-110`}
                            title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen Mode (F)'}
                          >
                            {isFullscreen ? (
                              <Minimize2 className={`${topIconCls} text-yellow-300`} strokeWidth={2.35} />
                            ) : (
                              <Maximize2 className={topIconCls} strokeWidth={2.35} />
                            )}
                          </button>
                          <button
                            onClick={() => {
                              clickSfx(muted ? 660 : 440);
                              onToggleMute();
                            }}
                            className={`arcade-pill ${topBtnCls} flex items-center justify-center cursor-pointer active:scale-95 text-white hover:brightness-110`}
                            title={muted ? 'Unmute Audio' : 'Mute Audio'}
                          >
                            {muted ? (
                              <VolumeX className={`${topIconCls} text-rose-300`} strokeWidth={2.35} />
                            ) : (
                              <Volume2 className={`${topIconCls} text-lime-300`} strokeWidth={2.35} />
                            )}
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>

            {/* TOP-RIGHT: Crisp Circular Hole 1 Minimap + Clean Camera Toggle Button */}
            <div className="flex items-start gap-1.5 sm:gap-2.5 pointer-events-auto shrink-0">
              <HoleMinimap
                snap={snap}
                size={vp.isShortLandscape ? (vp.height < 420 ? 88 : 102) : vp.isMobilePortrait ? 110 : vp.width >= 1200 ? 236 : 204}
                onRandomizeWind={onRandomizeWind}
              />
              <button
                onClick={() => {
                  clickSfx(650);
                  onToggleScout();
                }}
                className={`rounded-2xl flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0 ${
                  vp.isMobilePortrait || vp.isShortLandscape ? 'w-9 h-9 rounded-xl' : 'w-11 h-11 sm:w-13 sm:h-13'
                } ${
                  cameraMode === 'scout'
                    ? 'arcade-btn-green text-white ring-2 ring-yellow-300'
                    : 'arcade-pill text-white hover:brightness-110'
                }`}
                title="Toggle Scout / Green Camera (C)"
              >
                <Camera className={vp.isMobilePortrait || vp.isShortLandscape ? 'w-4.5 h-4.5' : 'w-6 h-6'} />
              </button>
            </div>
          </div>

          {/* ==================== MOBILE PORTRAIT FLOATING RIGHT QUICK RAIL (CLEANLY BELOW MINIMAP & WIND!) ==================== */}
          {vp.isMobilePortrait && (
            <div className="fixed right-2 top-[210px] z-20 flex flex-col gap-1.5 pointer-events-auto">
              <button
                onClick={onToggleFlyover}
                className={`w-9 h-9 rounded-xl flex items-center justify-center border-2 shadow-lg cursor-pointer ${
                  phase === 'flyover'
                    ? 'bg-amber-400 text-slate-950 border-white animate-pulse'
                    : 'arcade-pill text-white'
                }`}
                title={phase === 'flyover' ? 'Stop Flythrough' : 'Hole Flythrough'}
              >
                <Plane className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleGreenGrid}
                className={`w-9 h-9 rounded-xl flex items-center justify-center border-2 shadow-lg cursor-pointer ${
                  greenGridVisible
                    ? 'bg-emerald-400 text-slate-950 border-white'
                    : 'arcade-pill text-white'
                }`}
                title="Green Grid Lines"
              >
                <Grid3X3 className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleBallGrid}
                className={`w-9 h-9 rounded-xl flex items-center justify-center border-2 shadow-lg cursor-pointer ${
                  ballGridVisible
                    ? 'bg-emerald-400 text-slate-950 border-white'
                    : 'arcade-pill text-white'
                }`}
                title="Ball Grid / Break Beads"
              >
                <CircleDot className="w-4 h-4" />
              </button>
              <button
                onClick={onMulligan}
                className="arcade-pill w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-lg cursor-pointer"
                title="Mulligan"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={onResetHole}
                className="arcade-pill w-9 h-9 rounded-xl flex items-center justify-center text-yellow-300 shadow-lg cursor-pointer"
                title="Restart Hole"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleFullscreen}
                className="arcade-pill w-9 h-9 rounded-xl flex items-center justify-center text-cyan-200 shadow-lg cursor-pointer"
                title="Fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
              <button
                onClick={onToggleMute}
                className="arcade-pill w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-lg cursor-pointer"
                title="Audio Mute"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
              </button>
            </div>
          )}

          {/* ==================== IN-FLIGHT 50M BACKSPIN LIVE SCROLL METER BAR (SMOOTH TRANSITION IN & OUT, ZERO OBSTRUCTION!) ==================== */}
          {phase === 'flight' && backspinEligible && (
            <div
              className={`fixed top-[32%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 flex flex-col items-center px-4 transition-all duration-300 ease-out ${
                backspinWindowActive
                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 scale-90 -translate-y-3 pointer-events-none'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  clickSfx(740);
                  onAdjustBackspin(0.25);
                }}
                className="arcade-card rounded-3xl px-5 sm:px-7 py-3 sm:py-3.5 flex flex-col items-center gap-2 cursor-pointer shadow-[0_14px_38px_rgba(0,0,0,0.6)] ring-2 ring-yellow-300/80 active:scale-95 transition-transform"
                style={{ minWidth: vp.isShortLandscape ? 250 : 340 }}
                title="Scroll mouse wheel back, pull left stick down, or tap to dial in backspin!"
              >
                <div className="flex items-center justify-between w-full gap-4">
                  <div className="flex items-center gap-2 text-white font-black tracking-wide arcade-text-shadow">
                    <span className="text-xl sm:text-2xl leading-none text-yellow-300 animate-spin" style={{ animationDuration: '2.2s' }}>
                      ↻
                    </span>
                    <span className="text-xs sm:text-base uppercase whitespace-nowrap">
                      {userBackspin01 > 0 ? 'BACKSPIN METER' : 'SCROLL BACK FOR BACKSPIN!'}
                    </span>
                  </div>
                  <span className="text-sm sm:text-xl font-black text-yellow-300 arcade-text-shadow tabular-nums">
                    {Math.round(userBackspin01 * 100)}%
                  </span>
                </div>

                {/* Live Measured Scroll-to-Backspin Progress Bar (0% .. 100%) */}
                <div
                  className="relative w-full h-4 sm:h-5 rounded-full overflow-hidden"
                  style={{
                    background: 'rgba(8, 18, 44, 0.92)',
                    border: '2px solid rgba(156, 200, 255, 0.85)',
                    boxShadow: 'inset 0 2px 6px rgba(0,0,0,0.65)',
                  }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-150 ease-out"
                    style={{
                      width: `${Math.max(4, Math.round(userBackspin01 * 100))}%`,
                      background:
                        userBackspin01 >= 0.75
                          ? 'linear-gradient(90deg, #38ef7d 0%, #ffd43b 50%, #ff5722 100%)'
                          : userBackspin01 > 0
                            ? 'linear-gradient(90deg, #22d3ee 0%, #34f5a8 60%, #fde047 100%)'
                            : 'linear-gradient(90deg, rgba(56,189,248,0.45), rgba(253,224,71,0.55))',
                      boxShadow: userBackspin01 > 0 ? '0 0 14px rgba(253, 224, 71, 0.8)' : 'none',
                    }}
                  />
                  {/* Crisp 25% / 50% / 75% measurement ticks */}
                  <div className="absolute inset-y-0 left-1/4 w-[1.5px] bg-white/35 pointer-events-none" />
                  <div className="absolute inset-y-0 left-1/2 w-[2px] bg-white/55 pointer-events-none" />
                  <div className="absolute inset-y-0 left-3/4 w-[1.5px] bg-white/35 pointer-events-none" />
                </div>

                <div className="text-[10px] sm:text-xs font-extrabold tracking-wider text-sky-100/95 uppercase">
                  {userBackspin01 >= 1
                    ? 'MAX TOUR BACKSPIN LOCKED!'
                    : `SCROLL BACK / PULL STICK DOWN / TAP · ${Math.round(distanceToPinM)} M TO PIN`}
                </div>
              </button>
            </div>
          )}

          {/* ==================== CENTER SHOT CALLOUT BANNER ==================== */}
          {banner && phase !== 'holed' && (
            <div className="fixed top-24 sm:top-28 left-1/2 -translate-x-1/2 pointer-events-none z-30 flex flex-col items-center">
              <div
                className="px-5 sm:px-7 py-2 rounded-2xl text-center shadow-2xl border-4"
                style={{
                  background:
                    banner.accent === 'red'
                      ? 'linear-gradient(180deg, #ff5768, #b81427)'
                      : banner.accent === 'green'
                        ? 'linear-gradient(180deg, #62e042, #2b8f19)'
                        : 'linear-gradient(180deg, #ffd447, #e07d14)',
                  borderColor: '#132248',
                }}
              >
                <div className="text-xl sm:text-3xl font-black tracking-wider text-white arcade-text-shadow whitespace-nowrap">
                  {banner.title}
                </div>
                <div className="text-[11px] sm:text-sm font-extrabold text-white/95 arcade-text-shadow">
                  {banner.subtitle}
                </div>
              </div>
            </div>
          )}

          {/* ==================== BOTTOM HUD: CLEAN DIRECT SWING MODE (ADAPTIVE LANDSCAPE & DESKTOP) ==================== */}
          {vp.isShortLandscape ? (
            /* ---------- MOBILE LANDSCAPE CLEAN ZERO-OVERLAP BAR (667x375 -> 932x430) ---------- */
            <div className="flex items-end justify-between gap-1.5 w-full">
              <div className="flex flex-col gap-1 pointer-events-auto shrink-0">
                <div className="arcade-pill px-2 py-0.5 rounded-xl flex items-center gap-1.5 text-white text-[10.5px] font-black">
                  <span>S{strokeNumber}</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] text-slate-950" style={{ backgroundColor: lieColor }}>
                    {lieLabel}
                  </span>
                </div>
                <div className="arcade-pill rounded-xl px-1 py-0.5 flex items-center gap-0.5 text-white">
                  <button
                    onClick={() => {
                      clickSfx(560);
                      onCycleClub(-1);
                    }}
                    className="p-1 cursor-pointer active:scale-90"
                  >
                    <ChevronLeft className="w-4.5 h-4.5 stroke-[3.2]" />
                  </button>
                  <div className="text-center leading-tight min-w-[64px]">
                    <div className="text-[11px] font-black whitespace-nowrap">{club.label}</div>
                    <div className="text-[9.5px] text-yellow-300 font-black">
                      {club.category === 'putter' ? 'PUTT' : `${club.carryM} M`}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      clickSfx(620);
                      onCycleClub(1);
                    }}
                    className="p-1 cursor-pointer active:scale-90"
                  >
                    <ChevronRight className="w-4.5 h-4.5 stroke-[3.2]" />
                  </button>
                </div>
              </div>

              {/* Clean Zero-Overlap Center Swing Mechanic with Responsive Scaling */}
              <div className="flex-1 min-w-0 flex items-end justify-center gap-1 max-w-[360px] mb-0.5 pointer-events-auto">
                <button
                  onClick={() => {
                    clickSfx(540);
                    onAdjustAimDeg(-0.5);
                  }}
                  className="arcade-pill w-9 h-10 mb-3 rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-90 shrink-0"
                  title="Fine Aim Left (-0.5°)"
                >
                  <ChevronLeft className="w-5.5 h-5.5 stroke-[3.5]" />
                </button>
                <div className="flex-1 min-w-0 max-w-[285px]">
                  <SwingMeter
                    snap={snap}
                    compact
                    onSwingClick={onSwingClick}
                    onSelectCurveMode={onSelectCurveMode}
                    onLockCurve={onLockCurve}
                  />
                </div>
                <button
                  onClick={() => {
                    clickSfx(580);
                    onAdjustAimDeg(0.5);
                  }}
                  className="arcade-pill w-9 h-10 mb-3 rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-90 shrink-0"
                  title="Fine Aim Right (+0.5°)"
                >
                  <ChevronRight className="w-5.5 h-5.5 stroke-[3.5]" />
                </button>
              </div>

              <div className="flex items-center gap-1 pointer-events-auto shrink-0">
                <button
                  onClick={handleCycleShotShape}
                  className={`w-10 h-12 rounded-xl text-[9.5px] font-black text-white cursor-pointer active:scale-95 flex flex-col items-center justify-center ${
                    shotShape === 'high' ? 'arcade-btn-red' : shotShape === 'low' ? 'arcade-btn-blue' : 'arcade-pill'
                  }`}
                  title="Cycle Shot Loft"
                >
                  {shotShape === 'high' ? '▲' : shotShape === 'low' ? '▼' : '●'}
                  <span>{snap.actualLaunchDeg}°</span>
                </button>
                <button
                  onClick={onSwingClick}
                  className="arcade-btn-green px-3.5 h-12 rounded-2xl text-lg font-black text-white arcade-text-shadow cursor-pointer active:scale-95 min-w-[94px]"
                >
                  {swingBtnLabel}
                </button>
                <button
                  onClick={() => {
                    clickSfx(620);
                    setSettingsOpen(true);
                  }}
                  className="arcade-pill w-10 h-12 rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-95"
                  title="Settings"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
            </div>
          ) : (
            /* ---------- DESKTOP / TABLET CLEAN DIRECT-SWING HUD (LARGE CENTER SWING MECHANIC!) ---------- */
            <div className="flex items-end justify-between gap-2 w-full">
              {/* BOTTOM-LEFT: Clean P1: WALLACE Card */}
              <div className="arcade-card rounded-2xl p-2.5 flex items-center gap-3 pointer-events-auto min-w-[238px] lg:min-w-[266px] shrink-0">
                <div
                  className="w-14 h-14 lg:w-16 lg:h-16 rounded-xl overflow-hidden bg-gradient-to-b from-sky-200 to-sky-400 shrink-0"
                  style={{ border: '3px solid #142754' }}
                >
                  <img
                    src="/assets/ui/player-avatar.png"
                    alt="Player 1 Wallace"
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex flex-col flex-1 leading-tight text-white">
                  <div className="text-base lg:text-lg font-black tracking-wide arcade-text-shadow">
                    P1: WALLACE
                  </div>
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="text-xs lg:text-sm font-black text-yellow-300 arcade-text-shadow">
                      SHOT {strokeNumber}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-full text-[11px] font-black text-slate-950 uppercase tracking-wider"
                      style={{ backgroundColor: lieColor }}
                    >
                      {lieLabel}
                    </span>
                  </div>
                  <div className="mt-1.5 px-2.5 py-1 rounded-xl bg-[#1d3670]/90 border border-[#0f204a] text-center shadow-inner">
                    <div className="text-xs lg:text-sm font-black tracking-wide text-white arcade-text-shadow">
                      {club.label} · {club.category === 'putter' ? 'PUTT' : `${club.carryM} M`}
                    </div>
                  </div>
                </div>
              </div>

              {/* BOTTOM-CENTER: Extra-Large 3-Click Swing Arc lifted slightly with proportional spacing across all screens */}
              <div className="flex-1 flex items-end justify-center gap-3 max-w-[780px] mb-[3.2dvh] pointer-events-auto">
                <button
                  onClick={() => {
                    clickSfx(540);
                    onAdjustAimDeg(-0.5);
                  }}
                  className="arcade-pill w-14 h-14 mb-7 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:brightness-115 active:scale-95 shrink-0"
                  title="Fine Aim Left -0.5° (A / ◀)"
                >
                  <ChevronLeft className="w-9 h-9 stroke-[3.6]" />
                </button>
                <div className="flex-1 max-w-[660px]">
                  <SwingMeter
                    snap={snap}
                    onSwingClick={onSwingClick}
                    onSelectCurveMode={onSelectCurveMode}
                    onLockCurve={onLockCurve}
                  />
                </div>
                <button
                  onClick={() => {
                    clickSfx(580);
                    onAdjustAimDeg(0.5);
                  }}
                  className="arcade-pill w-14 h-14 mb-7 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:brightness-115 active:scale-95 shrink-0"
                  title="Fine Aim Right +0.5° (D / ▶)"
                >
                  <ChevronRight className="w-9 h-9 stroke-[3.6]" />
                </button>
              </div>

              {/* BOTTOM-RIGHT: Large Direct SWING! + Club Picker + Red/Blue Loft Arrows */}
              <div className="flex flex-col items-end gap-2 pointer-events-auto shrink-0">
                <button
                  onClick={() => {
                    clickSfx(620);
                    setSettingsOpen(true);
                  }}
                  className="arcade-pill w-13 h-13 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:brightness-110 active:scale-95 transition"
                  title="Controls, Lighting & Course Settings"
                >
                  <Settings className="w-6 h-6" />
                </button>

                <div className="flex items-stretch gap-2.5">
                  <div className="flex flex-col justify-between gap-2">
                    <button
                      onClick={handleHighClick}
                      className={`arcade-btn-red w-16 h-[68px] rounded-2xl flex items-center justify-center text-white cursor-pointer transition ${
                        shotShape === 'high' ? 'ring-3 ring-yellow-300 scale-105' : 'opacity-95 hover:brightness-110'
                      }`}
                      title="Raise Launch Height / High Loft (W / Up)"
                    >
                      <ChevronUp className="w-10 h-10 stroke-[3.8]" />
                    </button>
                    <button
                      onClick={handleLowClick}
                      className={`arcade-btn-blue w-16 h-[68px] rounded-2xl flex items-center justify-center text-white cursor-pointer transition ${
                        shotShape === 'low' ? 'ring-3 ring-cyan-200 scale-105' : 'opacity-95 hover:brightness-110'
                      }`}
                      title="Lower Launch Height / Low Punch (S / Down)"
                    >
                      <ChevronDown className="w-10 h-10 stroke-[3.8]" />
                    </button>
                  </div>

                  <div className="flex flex-col justify-between gap-2">
                    <div className="arcade-pill p-1.5 rounded-2xl">
                      <button
                        onClick={onSwingClick}
                        className="arcade-btn-green px-8 lg:px-10 h-[74px] rounded-xl flex flex-col items-center justify-center text-white cursor-pointer select-none min-w-[238px] lg:min-w-[272px]"
                      >
                        <span className="text-4xl font-black tracking-wider arcade-text-shadow leading-none whitespace-nowrap">
                          {swingBtnLabel}
                        </span>
                      </button>
                    </div>

                    <div className="arcade-pill rounded-2xl px-2.5 py-2 flex items-center justify-between gap-1.5 text-white min-w-[238px] lg:min-w-[272px]">
                      <button
                        onClick={() => onCycleClub(-1)}
                        className="p-1.5 rounded-xl hover:bg-white/15 active:scale-95 cursor-pointer"
                        title="Longer Club (Q)"
                      >
                        <ChevronLeft className="w-7 h-7 stroke-[3.6]" />
                      </button>
                      <div className="text-center leading-tight px-1">
                        <div className="text-lg lg:text-xl font-black tracking-wide arcade-text-shadow">
                          {club.label}
                        </div>
                        <div className="text-sm lg:text-base font-black text-yellow-300 arcade-text-shadow">
                          {club.category === 'putter'
                            ? `MAX PUTT ${club.totalM} M`
                            : `${club.carryM} M CARRY · ${club.totalM} M`}
                        </div>
                      </div>
                      <button
                        onClick={() => onCycleClub(1)}
                        className="p-1.5 rounded-xl hover:bg-white/15 active:scale-95 cursor-pointer"
                        title="Shorter Club (E)"
                      >
                        <ChevronRight className="w-7 h-7 stroke-[3.6]" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ==================== HOLE COMPLETE SCORECARD MODAL ==================== */}
          {phase === 'holed' && (
            <div className="fixed inset-0 z-40 pointer-events-auto flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4">
              <div className="arcade-card rounded-3xl p-5 sm:p-8 max-w-md w-full text-center text-white">
                <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-yellow-400 text-slate-950 text-xs font-black tracking-widest uppercase mb-3">
                  <Flag className="w-4 h-4" />
                  HOLE {hole.number} COMPLETE
                </div>
                <h2 className="text-4xl sm:text-5xl font-black text-yellow-300 arcade-text-shadow">
                  {scoreLabel ?? 'GREAT HOLE!'}
                </h2>
                <p className="text-sky-100 font-bold mt-1 text-sm">
                  {hole.name} · Par {hole.par} · {holeDistanceM} M
                </p>

                <div className="grid grid-cols-3 gap-2 my-5 bg-slate-950/40 rounded-2xl p-3 border border-sky-300/35">
                  <div>
                    <div className="text-[11px] text-sky-200 font-bold">PAR</div>
                    <div className="text-2xl font-black">{hole.par}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-sky-200 font-bold">STROKES</div>
                    <div className="text-2xl font-black text-yellow-300">{strokeNumber}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-sky-200 font-bold">TO PAR</div>
                    <div className="text-2xl font-black text-emerald-300">
                      {strokeNumber - hole.par === 0
                        ? 'E'
                        : strokeNumber - hole.par > 0
                          ? `+${strokeNumber - hole.par}`
                          : strokeNumber - hole.par}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                  <button
                    onClick={onResetHole}
                    className="arcade-btn-green px-6 py-3 rounded-xl text-lg font-black text-white arcade-text-shadow cursor-pointer flex-1"
                  >
                    PLAY HOLE 1 AGAIN
                  </button>
                  <button
                    onClick={onReturnToMenu}
                    className="arcade-pill px-4 py-3 rounded-xl text-sm font-black text-white cursor-pointer"
                  >
                    MAIN MENU
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== SHARED SETTINGS MODAL (MENU + IN-GAME) ==================== */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 pointer-events-auto flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-3 sm:p-4">
          <div className="arcade-card rounded-3xl p-4 sm:p-6 max-w-3xl w-full max-h-[90dvh] overflow-y-auto text-white">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xl sm:text-2xl font-black tracking-wide arcade-text-shadow">
                WALLACE CREEK SETTINGS
              </h3>
              <button
                onClick={() => setSettingsOpen(false)}
                className="p-2 rounded-full bg-slate-900/60 hover:bg-slate-900 text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Settings Section Tabs: Controls & Diagrams | Course & Lighting */}
            <div className="grid grid-cols-2 gap-2 mb-4">
              <button
                onClick={() => setSettingsTab('controls')}
                className={`py-2 px-4 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer transition text-white arcade-text-shadow ${
                  settingsTab === 'controls' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
                }`}
              >
                <Gamepad2 className="w-4 h-4" />
                CONTROLS & DIAGRAMS
              </button>
              <button
                onClick={() => setSettingsTab('course')}
                className={`py-2 px-4 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 cursor-pointer transition text-white arcade-text-shadow ${
                  settingsTab === 'course' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
                }`}
              >
                <Settings className="w-4 h-4" />
                COURSE, AUDIO & LIGHTING
              </button>
            </div>

            {settingsTab === 'controls' ? (
              <ControlsDiagram gamepadStatus={gamepadStatus} />
            ) : (
              <>
                <div className="flex flex-wrap gap-2 mb-4">
                  <button
                    onClick={onToggleFullscreen}
                    className="arcade-btn-blue px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer"
                  >
                    {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    {isFullscreen ? 'EXIT FULLSCREEN' : 'FULLSCREEN MODE'}
                  </button>
                  <button
                    onClick={onToggleGreenGrid}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer ${
                      greenGridVisible ? 'arcade-btn-green' : 'arcade-pill'
                    }`}
                  >
                    <Grid3X3 className="w-4 h-4" />
                    {greenGridVisible ? 'GREEN GRID: ON' : 'GREEN GRID: OFF'}
                  </button>
                  <button
                    onClick={onToggleBallGrid}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer ${
                      ballGridVisible ? 'arcade-btn-green' : 'arcade-pill'
                    }`}
                  >
                    <CircleDot className="w-4 h-4" />
                    {ballGridVisible ? 'BALL GRID: ON' : 'BALL GRID: OFF'}
                  </button>
                  <button
                    onClick={onToggleMute}
                    className="arcade-pill px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer"
                  >
                    {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
                    {muted ? 'AUDIO MUTED' : 'AUDIO ON'}
                  </button>
                  {phase !== 'menu' && (
                    <button
                      onClick={() => {
                        setSettingsOpen(false);
                        onReturnToMenu();
                      }}
                      className="arcade-btn-red px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 cursor-pointer ml-auto"
                    >
                      <Home className="w-4 h-4" />
                      MAIN MENU
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-slate-950/45 rounded-2xl p-4 border border-sky-300/35">
                    <div className="flex items-center gap-2 font-black text-yellow-300 mb-3 text-sm">
                      <Sun className="w-4 h-4" />
                      2K HDRI DOME + SUN-LINKED LIGHTING
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-3">
                      {TIME_OF_DAY_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          onClick={() => onApplyPreset(p.id)}
                          className={`py-1.5 px-2.5 rounded-xl text-[10px] font-black cursor-pointer transition ${
                            lighting.hdriPreset === p.id
                              ? 'arcade-btn-gold text-white arcade-text-shadow'
                              : 'arcade-pill text-sky-100 opacity-85 hover:opacity-100'
                          }`}
                        >
                          {p.label.replace(' (2K)', '').replace(' (4K)', '')}
                        </button>
                      ))}
                    </div>
                    <div className="space-y-3 text-xs font-bold">
                      <label className="block">
                        <div className="flex justify-between mb-1">
                          <span>Sun & Sky Rotation (Azimuth)</span>
                          <span>{Math.round(lighting.sunAzimuthDeg)}°</span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={359}
                          value={lighting.sunAzimuthDeg}
                          onChange={(e) => onUpdateLighting({ sunAzimuthDeg: Number(e.target.value) })}
                          className="w-full accent-yellow-400"
                        />
                      </label>
                      <label className="block">
                        <div className="flex justify-between mb-1">
                          <span>Sun Elevation (Time of Day)</span>
                          <span>{Math.round(lighting.sunElevationDeg)}°</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={75}
                          value={lighting.sunElevationDeg}
                          onChange={(e) => onUpdateLighting({ sunElevationDeg: Number(e.target.value) })}
                          className="w-full accent-yellow-400"
                        />
                      </label>
                      <label className="block">
                        <div className="flex justify-between mb-1">
                          <span>Sun Key Intensity</span>
                          <span>{lighting.sunIntensity.toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.8}
                          max={5.5}
                          step={0.1}
                          value={lighting.sunIntensity}
                          onChange={(e) => onUpdateLighting({ sunIntensity: Number(e.target.value) })}
                          className="w-full accent-yellow-400"
                        />
                      </label>
                      <label className="block">
                        <div className="flex justify-between mb-1">
                          <span>HDRI Environment Fill</span>
                          <span>{lighting.hdriIntensity.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.2}
                          max={1.8}
                          step={0.05}
                          value={lighting.hdriIntensity}
                          onChange={(e) => onUpdateLighting({ hdriIntensity: Number(e.target.value) })}
                          className="w-full accent-yellow-400"
                        />
                      </label>
                      <label className="block">
                        <div className="flex justify-between mb-1">
                          <span>Exposure</span>
                          <span>{lighting.exposure.toFixed(2)}</span>
                        </div>
                        <input
                          type="range"
                          min={0.65}
                          max={1.55}
                          step={0.02}
                          value={lighting.exposure}
                          onChange={(e) => onUpdateLighting({ exposure: Number(e.target.value) })}
                          className="w-full accent-yellow-400"
                        />
                      </label>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div className="bg-slate-950/45 rounded-2xl p-4 border border-sky-300/35">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2 font-black text-cyan-300 text-sm">
                          <Wind className="w-4 h-4" />
                          METRIC WIND PHYSICS
                        </div>
                        <button
                          onClick={() => onUpdateWind(0, windDirDeg)}
                          className="px-2.5 py-0.5 rounded-full bg-sky-700/80 hover:bg-sky-600 text-[11px] font-bold cursor-pointer"
                        >
                          CALM
                        </button>
                      </div>
                      <div className="space-y-3 text-xs font-bold">
                        <label className="block">
                          <div className="flex justify-between mb-1">
                            <span>Wind Speed</span>
                            <span>{windSpeedMs.toFixed(1)} m/s</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={12}
                            step={0.2}
                            value={windSpeedMs}
                            onChange={(e) => onUpdateWind(Number(e.target.value), windDirDeg)}
                            className="w-full accent-cyan-400"
                          />
                        </label>
                        <label className="block">
                          <div className="flex justify-between mb-1">
                            <span>Wind Direction</span>
                            <span>{Math.round(windDirDeg)}°</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={359}
                            value={windDirDeg}
                            onChange={(e) => onUpdateWind(windSpeedMs, Number(e.target.value))}
                            className="w-full accent-cyan-400"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="bg-slate-950/45 rounded-2xl p-4 border border-sky-300/35">
                      <div className="flex items-center justify-between mb-3 gap-2">
                        <div className="font-black text-yellow-300 text-xs sm:text-sm">WALLACE CREEK — 18-HOLE COURSE</div>
                        <button
                          onClick={() => {
                            onResetHole();
                            setSettingsOpen(false);
                          }}
                          className="px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer shrink-0"
                        >
                          RESTART HOLE 1
                        </button>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        {WALLACE_CREEK_COURSE.map((h) => (
                          <button
                            key={h.number}
                            disabled={!h.ready}
                            onClick={() => {
                              if (h.ready) {
                                onResetHole();
                                setSettingsOpen(false);
                              }
                            }}
                            className={`rounded-xl p-1.5 text-left border text-[10px] transition ${
                              h.ready
                                ? 'bg-emerald-500/25 border-emerald-300 text-white cursor-pointer hover:bg-emerald-500/40'
                                : 'bg-slate-900/50 border-slate-700/60 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <div className="font-black flex items-center justify-between">
                              <span>H{h.number}</span>
                              <span className="text-[9px]">P{h.par}</span>
                            </div>
                            <div className="truncate font-bold opacity-90">{h.ready ? `${holeDistanceM} m` : `${h.distanceM} m`}</div>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
};
