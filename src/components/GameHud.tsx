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
  Pause,
  Plane,
  RefreshCw,
  RotateCcw,
  Settings,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { SURFACE_PHYSICS, WALLACE_CREEK_COURSE } from '../golf/courseManifest';
import type { GamepadStatusInfo } from '../golf/gamepadController';
import type { FringeTurfSettings, GreenTurfSettings } from '../golf/turfMaterials';
import {
  TIME_OF_DAY_PRESETS,
  type GameHudSnapshot,
  type HdriPresetId,
  type LightingSettings,
  type PostProcessSettings,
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
  onToggleScout: () => void;
  onToggleFlyover: () => void;
  onToggleGreenGrid: () => void;
  onToggleBallGrid: () => void;
  onMulligan: () => void;
  onResetHole: () => void;
  onToggleMute: () => void;
  onApplyPreset: (id: HdriPresetId) => void;
  onUpdateLighting: (partial: Partial<LightingSettings>) => void;
  onUpdatePostProcess: (partial: Partial<PostProcessSettings>) => void;
  onUpdateGreenTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateTeeInnerTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateTeeOuterTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateFringeTurf: (partial: Partial<FringeTurfSettings>) => void;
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
  onToggleScout,
  onToggleFlyover,
  onToggleGreenGrid,
  onToggleBallGrid,
  onMulligan,
  onResetHole,
  onToggleMute,
  onApplyPreset,
  onUpdateLighting,
  onUpdatePostProcess,
  onUpdateGreenTurf,
  onUpdateTeeInnerTurf,
  onUpdateTeeOuterTurf,
  onUpdateFringeTurf,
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
    launchHeightDeltaDeg,
    userBackspin01,
    backspinEligible,
    backspinWindowActive,
    cameraMode,
    greenGridVisible,
    ballGridVisible,
    muted,
    lighting,
    postProcess,
    greenTurf,
    teeInnerTurf,
    teeOuterTurf,
    fringeTurf,
    windSpeedMs,
    windDirDeg,
    banner,
    scoreLabel,
    fps,
  } = snap;

  const lieColor = SURFACE_PHYSICS[lie]?.colorHex ?? '#6bd12e';
  const swingBtnLabel =
    phase === 'setup_club'
      ? 'SET CLUB'
      : phase === 'setup_direction'
        ? 'SET AIM'
        : phase === 'setup_height'
          ? 'SET HEIGHT'
          : phase === 'backswing'
            ? 'POWER!'
            : phase === 'accuracy'
              ? 'IMPACT!'
              : phase === 'flyover'
                ? 'PLAY!'
                : 'SWING!';

  const handleHighClick = () => onAdjustLaunchHeightDeg(2.2);
  const handleLowClick = () => onAdjustLaunchHeightDeg(-2.2);
  const handleCycleShotShape = () => {
    if (phase === 'setup_height') {
      onAdjustLaunchHeightDeg(launchHeightDeltaDeg >= 4.5 ? -9.5 : 2.0);
      return;
    }
    const next = shotShape === 'standard' ? 'high' : shotShape === 'high' ? 'low' : 'standard';
    onSetShotShape(next);
  };

  const isSetupBarVisible =
    phase === 'setup_club' || phase === 'setup_direction' || phase === 'setup_height' || phase === 'aiming';
  const isPutter = club.category === 'putter';

  const renderSetupStepper = (compactMode: boolean) => {
    if (!isSetupBarVisible) return null;
    const steps: Array<{ id: 'setup_club' | 'setup_direction' | 'setup_height' | 'aiming'; num: string; label: string }> = isPutter
      ? [
          { id: 'setup_club', num: '1', label: 'CLUB' },
          { id: 'setup_direction', num: '2', label: 'AIM' },
          { id: 'aiming', num: '3', label: 'PUTT' },
        ]
      : [
          { id: 'setup_club', num: '1', label: 'CLUB' },
          { id: 'setup_direction', num: '2', label: 'AIM' },
          { id: 'setup_height', num: '3', label: 'HEIGHT' },
          { id: 'aiming', num: '4', label: 'SWING' },
        ];
    const activeIdx = steps.findIndex((s) => s.id === phase);
    return (
      <div className={`flex items-center justify-center gap-1.5 pointer-events-auto ${compactMode ? 'mb-0.5' : 'mb-1'}`}>
        {steps.map((st, idx) => {
          const isActive = st.id === phase;
          const isDone = idx < activeIdx;
          return (
            <button
              key={st.id}
              onClick={() => onSetSetupStep(st.id)}
              className={`${
                compactMode ? 'px-2.5 py-1 text-[11px]' : 'px-4 py-1.5 text-sm'
              } rounded-xl font-black tracking-wide transition cursor-pointer text-white arcade-text-shadow ${
                isActive
                  ? 'arcade-btn-gold scale-105'
                  : isDone
                    ? 'arcade-btn-green opacity-95'
                    : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              {st.num}. {st.label}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {/* === ALWAYS-ON FPS + COLLAPSIBLE LIVE DEV ZONE PANEL === */}
      <DevZonePanel
        lighting={lighting}
        postProcess={postProcess}
        greenTurf={greenTurf}
        teeInnerTurf={teeInnerTurf}
        teeOuterTurf={teeOuterTurf}
        fringeTurf={fringeTurf}
        cameraMode={cameraMode}
        windSpeedMs={windSpeedMs}
        windDirDeg={windDirDeg}
        fps={fps}
        onApplyPreset={onApplyPreset}
        onUpdateLighting={onUpdateLighting}
        onUpdatePostProcess={onUpdatePostProcess}
        onUpdateGreenTurf={onUpdateGreenTurf}
        onUpdateTeeInnerTurf={onUpdateTeeInnerTurf}
        onUpdateTeeOuterTurf={onUpdateTeeOuterTurf}
        onUpdateFringeTurf={onUpdateFringeTurf}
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
        <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between safe-hud">
          {/* ==================== TOP ROW ==================== */}
          <div className="flex items-start justify-between w-full gap-2">
            {/* TOP-LEFT: Glossy Pause Button + Clean Wallace Creek Logo + Hole 1 Metric Pill */}
            <div className="flex items-start gap-1.5 sm:gap-2.5 pointer-events-auto min-w-0">
              {/* Square Glossy Pause / Menu Button matching clean UI reference */}
              <button
                onClick={onReturnToMenu}
                className="arcade-pill w-12 h-12 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:brightness-110 shrink-0"
                title="Pause / Main Menu"
              >
                <Pause className="w-6 h-6 fill-white stroke-white" />
              </button>

              <div className="flex flex-col items-start gap-1 min-w-0">
                <img
                  src="/assets/ui/wallace-logo.png"
                  alt="Wallace Creek Golf"
                  className={`${
                    vp.isCompact ? 'w-32 sm:w-36 -mt-1' : 'w-52 sm:w-64 lg:w-72 -mt-2'
                  } select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.48)]`}
                />

                {/* Clean Glossy Blue Hole Pill — Real Calculated Hole 1 Metric Data! */}
                <div
                  className={`arcade-pill rounded-xl flex items-center text-white font-black tracking-wide arcade-text-shadow ${
                    vp.isCompact ? 'px-3 py-1 gap-1.5 text-xs' : 'px-5 py-1.5 gap-2.5 text-sm sm:text-lg'
                  }`}
                >
                  <span className="text-yellow-300">{vp.isCompact ? `H${hole.number}` : `HOLE ${hole.number}`}</span>
                  <span className="opacity-50">|</span>
                  <span>PAR {hole.par}</span>
                  <span className="opacity-50">|</span>
                  <span className="text-emerald-300">{holeDistanceM} M</span>
                </div>

                {/* Live Pin Distance Telemetry Row (isolated so tool buttons below NEVER jump!) */}
                <div className="flex flex-col items-start gap-1.5 mt-1">
                  <div
                    className={`${
                      vp.isCompact ? 'px-2.5 py-0.5 text-[11px] gap-1.5' : 'px-3.5 py-1 text-xs sm:text-sm gap-2.5 min-w-[242px]'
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

                  {!vp.isMobilePortrait && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        onClick={onToggleFlyover}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition text-white arcade-text-shadow ${
                          phase === 'flyover' ? 'arcade-btn-gold animate-pulse' : 'arcade-pill hover:brightness-110'
                        }`}
                        title={phase === 'flyover' ? 'Cancel Flythrough & Return to Shot (V)' : 'Watch Hole Flythrough (V)'}
                      >
                        <Plane className="w-4 h-4" />
                        {!vp.isShortLandscape && (phase === 'flyover' ? 'STOP FLY' : 'FLYTHROUGH')}
                      </button>
                      <button
                        onClick={onToggleGreenGrid}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition text-white arcade-text-shadow ${
                          greenGridVisible ? 'arcade-btn-green' : 'arcade-pill hover:brightness-110'
                        }`}
                        title="Show / Hide 3D Green Grid Lines (G)"
                      >
                        <Grid3X3 className="w-4 h-4" />
                        {!vp.isShortLandscape && 'GRID'}
                      </button>
                      <button
                        onClick={onToggleBallGrid}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition text-white arcade-text-shadow ${
                          ballGridVisible ? 'arcade-btn-green' : 'arcade-pill hover:brightness-110'
                        }`}
                        title="Show / Hide Green Break Balls & Ball Ring (B)"
                      >
                        <CircleDot className="w-4 h-4" />
                        {!vp.isShortLandscape && 'BALL GRID'}
                      </button>
                      <button
                        onClick={onMulligan}
                        className="arcade-pill px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer text-white arcade-text-shadow hover:brightness-110"
                        title="Mulligan / Re-hit from previous lie (R)"
                      >
                        <RotateCcw className="w-4 h-4" />
                        {!vp.isShortLandscape && 'MULLIGAN'}
                      </button>
                      <button
                        onClick={onResetHole}
                        className="arcade-pill px-3.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer text-white arcade-text-shadow hover:brightness-110"
                        title="Restart Hole 1 from Tee with fresh wind"
                      >
                        <RefreshCw className="w-4 h-4 text-yellow-300" />
                        {!vp.isShortLandscape && 'RESTART'}
                      </button>
                      <button
                        onClick={onToggleFullscreen}
                        className="arcade-pill p-2 rounded-xl cursor-pointer text-white hover:brightness-110"
                        title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen Mode (F)'}
                      >
                        {isFullscreen ? <Minimize2 className="w-4 h-4 text-yellow-300" /> : <Maximize2 className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={onToggleMute}
                        className="arcade-pill p-2 rounded-xl cursor-pointer text-white hover:brightness-110"
                        title={muted ? 'Unmute Audio' : 'Mute Audio'}
                      >
                        {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-lime-300" />}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* TOP-RIGHT: Large Crisp Circular Hole 1 Minimap + Clean Camera Toggle Button */}
            <div className="flex items-start gap-2 sm:gap-2.5 pointer-events-auto">
              <HoleMinimap
                snap={snap}
                size={vp.isShortLandscape ? 116 : vp.isMobilePortrait ? 136 : vp.width >= 1200 ? 236 : 204}
                onRandomizeWind={onRandomizeWind}
              />
              <button
                onClick={onToggleScout}
                className={`w-11 h-11 sm:w-13 sm:h-13 rounded-2xl flex items-center justify-center cursor-pointer transition shrink-0 ${
                  cameraMode === 'scout'
                    ? 'arcade-btn-green text-white ring-2 ring-yellow-300'
                    : 'arcade-pill text-white hover:brightness-110'
                }`}
                title="Toggle Scout / Green Camera (C)"
              >
                <Camera className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* ==================== MOBILE PORTRAIT FLOATING RIGHT QUICK RAIL ==================== */}
          {vp.isMobilePortrait && (
            <div className="fixed right-2.5 top-[38%] -translate-y-1/2 z-20 flex flex-col gap-2 pointer-events-auto">
              <button
                onClick={onToggleFlyover}
                className={`w-10 h-10 rounded-xl flex items-center justify-center border-2 shadow-lg cursor-pointer ${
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
                className={`w-10 h-10 rounded-xl flex items-center justify-center border-2 shadow-lg cursor-pointer ${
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
                className={`w-10 h-10 rounded-xl flex items-center justify-center border-2 shadow-lg cursor-pointer ${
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
                className="arcade-pill w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-lg cursor-pointer"
                title="Mulligan"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={onResetHole}
                className="arcade-pill w-10 h-10 rounded-xl flex items-center justify-center text-yellow-300 shadow-lg cursor-pointer"
                title="Restart Hole"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                onClick={onToggleFullscreen}
                className="arcade-pill w-10 h-10 rounded-xl flex items-center justify-center text-cyan-200 shadow-lg cursor-pointer"
                title="Fullscreen"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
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
                className="arcade-pill w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-lg cursor-pointer"
                title="Audio Mute"
              >
                {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-300" />}
              </button>
            </div>
          )}

          {/* ==================== IN-FLIGHT 50M BACKSPIN DECISION CALLOUT (ONLY ON >=100M SHOTS!) ==================== */}
          {phase === 'flight' && backspinEligible && (
            <div className="fixed bottom-32 sm:bottom-36 left-1/2 -translate-x-1/2 z-30 pointer-events-auto flex flex-col items-center">
              {backspinWindowActive ? (
                <button
                  onClick={() => onAdjustBackspin(0.5)}
                  className="arcade-btn-gold px-5 py-2.5 rounded-2xl text-white font-black tracking-wide arcade-text-shadow flex items-center gap-2.5 cursor-pointer animate-pulse shadow-2xl"
                >
                  <span className="text-lg">↻</span>
                  <span className="text-xs sm:text-sm">
                    {userBackspin01 > 0
                      ? `BACKSPIN ENGAGED (${Math.round(userBackspin01 * 100)}%) — SCROLL BACK FOR MORE!`
                      : `SCROLL BACK NOW FOR BACKSPIN! (${Math.round(distanceToPinM)} M)`}
                  </span>
                </button>
              ) : (
                <div className="arcade-pill px-4 py-1.5 rounded-full text-[11px] sm:text-xs font-black text-sky-100 arcade-text-shadow opacity-90">
                  {userBackspin01 > 0
                    ? `↻ BACKSPIN APPLIED (${Math.round(userBackspin01 * 100)}%)`
                    : `↻ BACKSPIN WINDOW OPENS AT 50 M (${Math.round(distanceToPinM)} M)`}
                </div>
              )}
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

          {/* ==================== BOTTOM HUD: ADAPTIVE BY DEVICE ==================== */}
          {vp.isMobilePortrait ? (
            /* ---------- MOBILE PORTRAIT ERGONOMIC THUMB DOCK ---------- */
            <div className="flex flex-col items-center gap-1.5 w-full pointer-events-auto">
              {renderSetupStepper(true)}
              <SwingMeter snap={snap} compact onSwingClick={onSwingClick} />

              {/* Fine Aim Nudgers + Shot/Lie Pill + Shot Loft */}
              <div className="flex items-center justify-between w-full max-w-[400px] gap-1.5">
                <button
                  onClick={() => onAdjustAimDeg(-1.5)}
                  className="arcade-pill px-3 py-1.5 rounded-xl text-white text-xs font-black flex items-center gap-0.5 cursor-pointer active:scale-95"
                  title="Aim Left"
                >
                  <ChevronLeft className="w-4 h-4 stroke-[3]" />
                  AIM
                </button>

                <div className="arcade-pill px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-white text-[11px] font-black">
                  <span className="text-yellow-300">SHOT {strokeNumber}</span>
                  <span
                    className="px-1.5 py-0.5 rounded-full text-[9px] font-black text-slate-950 uppercase"
                    style={{ backgroundColor: lieColor }}
                  >
                    {lieLabel}
                  </span>
                </div>

                <button
                  onClick={handleCycleShotShape}
                  className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black text-white cursor-pointer border-2 ${
                    shotShape === 'high'
                      ? 'arcade-btn-red border-yellow-300'
                      : shotShape === 'low'
                        ? 'arcade-btn-blue border-cyan-200'
                        : 'arcade-pill'
                  }`}
                >
                  {shotShape === 'high' ? '▲ HIGH' : shotShape === 'low' ? '▼ LOW' : '● STD'}
                </button>

                <button
                  onClick={() => onAdjustAimDeg(1.5)}
                  className="arcade-pill px-3 py-1.5 rounded-xl text-white text-xs font-black flex items-center gap-0.5 cursor-pointer active:scale-95"
                  title="Aim Right"
                >
                  AIM
                  <ChevronRight className="w-4 h-4 stroke-[3]" />
                </button>
              </div>

              {/* Primary Thumb Row: Larger Club Switcher + Giant SWING! + Settings Gear */}
              <div className="flex items-center justify-between w-full max-w-[420px] gap-2">
                <div className="arcade-pill rounded-2xl px-1.5 py-1.5 flex items-center gap-0.5 text-white flex-1 justify-between min-h-[62px]">
                  <button onClick={() => onCycleClub(-1)} className="p-2 rounded-xl active:bg-white/20 cursor-pointer">
                    <ChevronLeft className="w-6 h-6 stroke-[3.2]" />
                  </button>
                  <div className="text-center leading-tight px-0.5">
                    <div className="text-sm font-black arcade-text-shadow">{club.label}</div>
                    <div className="text-xs font-black text-yellow-300 arcade-text-shadow">
                      {club.category === 'putter' ? `PUTT · ${club.totalM} M` : `${club.carryM} M CARRY`}
                    </div>
                  </div>
                  <button onClick={() => onCycleClub(1)} className="p-2 rounded-xl active:bg-white/20 cursor-pointer">
                    <ChevronRight className="w-6 h-6 stroke-[3.2]" />
                  </button>
                </div>

                <button
                  onClick={onSwingClick}
                  className="arcade-btn-green px-5 h-[62px] rounded-2xl flex flex-col items-center justify-center text-white cursor-pointer min-w-[144px] shrink-0"
                >
                  <span className="text-2xl font-black tracking-wider arcade-text-shadow leading-none whitespace-nowrap">
                    {swingBtnLabel}
                  </span>
                </button>

                <button
                  onClick={() => setSettingsOpen(true)}
                  className="arcade-pill w-13 h-[62px] rounded-2xl flex items-center justify-center text-white cursor-pointer shadow-lg shrink-0"
                  title="Settings"
                >
                  <Settings className="w-6 h-6" />
                </button>
              </div>
            </div>
          ) : vp.isShortLandscape ? (
            /* ---------- MOBILE LANDSCAPE ULTRA-SLEEK BAR ---------- */
            <div className="flex items-end justify-between gap-2 w-full">
              <div className="flex flex-col gap-1 pointer-events-auto">
                <div className="arcade-pill px-2.5 py-1 rounded-xl flex items-center gap-2 text-white text-[11px] font-black">
                  <span>P1 · S{strokeNumber}</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] text-slate-950" style={{ backgroundColor: lieColor }}>
                    {lieLabel}
                  </span>
                </div>
                <div className="arcade-pill rounded-xl px-1.5 py-0.5 flex items-center gap-1 text-white">
                  <button onClick={() => onCycleClub(-1)} className="p-1 cursor-pointer">
                    <ChevronLeft className="w-4 h-4 stroke-[3]" />
                  </button>
                  <div className="text-center leading-tight min-w-[82px]">
                    <div className="text-[11px] font-black">{club.label}</div>
                    <div className="text-[9px] text-yellow-300 font-bold">
                      {club.category === 'putter' ? 'PUTT' : `${club.carryM} M`}
                    </div>
                  </div>
                  <button onClick={() => onCycleClub(1)} className="p-1 cursor-pointer">
                    <ChevronRight className="w-4 h-4 stroke-[3]" />
                  </button>
                </div>
              </div>

              <div className="max-w-[290px] flex-1 flex flex-col items-center">
                {renderSetupStepper(true)}
                <SwingMeter snap={snap} compact onSwingClick={onSwingClick} />
              </div>

              <div className="flex items-center gap-1.5 pointer-events-auto">
                <button
                  onClick={handleCycleShotShape}
                  className={`w-10 h-12 rounded-xl text-[10px] font-black text-white cursor-pointer flex flex-col items-center justify-center ${
                    shotShape === 'high' ? 'arcade-btn-red' : shotShape === 'low' ? 'arcade-btn-blue' : 'arcade-pill'
                  }`}
                >
                  {shotShape === 'high' ? '▲' : shotShape === 'low' ? '▼' : '●'}
                  <span>{shotShape === 'high' ? 'HI' : shotShape === 'low' ? 'LO' : 'STD'}</span>
                </button>
                <button
                  onClick={onSwingClick}
                  className="arcade-btn-green px-5 h-12 rounded-2xl text-xl font-black text-white arcade-text-shadow cursor-pointer min-w-[112px]"
                >
                  {swingBtnLabel}
                </button>
                <button
                  onClick={() => setSettingsOpen(true)}
                  className="arcade-pill w-11 h-12 rounded-2xl flex items-center justify-center text-white cursor-pointer"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
            </div>
          ) : (
            /* ---------- DESKTOP / TABLET CLEAN REFERENCE HUD ---------- */
            <div className="flex items-end justify-between gap-2 w-full">
              {/* BOTTOM-LEFT: Large Bold P1: WALLACE Card with inset Club Pill */}
              <div className="arcade-card rounded-2xl p-3 flex items-center gap-3.5 pointer-events-auto min-w-[274px] lg:min-w-[304px]">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <div
                    className="w-16 h-16 lg:w-20 lg:h-20 rounded-xl overflow-hidden bg-gradient-to-b from-sky-200 to-sky-400"
                    style={{ border: '3px solid #142754' }}
                  >
                    <img
                      src="/assets/ui/player-avatar.png"
                      alt="Player 1 Wallace"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>

                <div className="flex flex-col flex-1 leading-tight text-white">
                  <div className="text-lg lg:text-xl font-black tracking-wide arcade-text-shadow">
                    P1: WALLACE
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm lg:text-base font-black text-yellow-300 arcade-text-shadow">
                      SHOT {strokeNumber}
                    </span>
                    <span
                      className="px-2.5 py-0.5 rounded-full text-xs font-black text-slate-950 uppercase tracking-wider"
                      style={{ backgroundColor: lieColor }}
                    >
                      {lieLabel}
                    </span>
                  </div>
                  {/* Dark-blue inset club pill inside player card matching reference */}
                  <div className="mt-2 px-3 py-1.5 rounded-xl bg-[#1d3670]/90 border border-[#0f204a] text-center shadow-inner">
                    <div className="text-sm font-black tracking-wide text-white arcade-text-shadow">
                      {club.label} · {club.category === 'putter' ? 'PUTT' : `${club.carryM} M`}
                    </div>
                  </div>
                </div>
              </div>

              {/* BOTTOM-CENTER: Larger Guided 4-Step Setup Pills + Clean Smiling Curved 3-Click Swing Meter */}
              <div className="flex-1 flex flex-col items-center max-w-[490px]">
                {renderSetupStepper(false)}
                <SwingMeter snap={snap} onSwingClick={onSwingClick} />
              </div>

              {/* BOTTOM-RIGHT: Large, Bold Reference Action Cluster (Crystal-Clear Club Distance!) */}
              <div className="flex flex-col items-end gap-2.5 pointer-events-auto">
                {/* Glossy Blue Square Settings Gear neatly aligned above SWING! */}
                <button
                  onClick={() => setSettingsOpen(true)}
                  className="arcade-pill w-14 h-14 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:brightness-110 transition"
                  title="HDRI Lighting, Wind & Course Settings"
                >
                  <Settings className="w-7 h-7" />
                </button>

                <div className="flex items-stretch gap-3">
                  {/* Large Stacked Red Up / Blue Down Shot Height Buttons */}
                  <div className="flex flex-col justify-between gap-2.5">
                    <button
                      onClick={handleHighClick}
                      className={`arcade-btn-red w-18 h-[74px] rounded-2xl flex items-center justify-center text-white cursor-pointer transition ${
                        shotShape === 'high' ? 'ring-3 ring-yellow-300 scale-105' : 'opacity-95 hover:brightness-110'
                      }`}
                      title="Raise Launch Height / High Loft (W / Up)"
                    >
                      <ChevronUp className="w-11 h-11 stroke-[3.8]" />
                    </button>
                    <button
                      onClick={handleLowClick}
                      className={`arcade-btn-blue w-18 h-[74px] rounded-2xl flex items-center justify-center text-white cursor-pointer transition ${
                        shotShape === 'low' ? 'ring-3 ring-cyan-200 scale-105' : 'opacity-95 hover:brightness-110'
                      }`}
                      title="Lower Launch Height / Low Punch (S / Down)"
                    >
                      <ChevronDown className="w-11 h-11 stroke-[3.8]" />
                    </button>
                  </div>

                  {/* Right Column: Giant Green Action Button + Large High-Visibility < CLUB & DISTANCE > Bar */}
                  <div className="flex flex-col justify-between gap-2.5">
                    <div className="arcade-pill p-2 rounded-2xl">
                      <button
                        onClick={onSwingClick}
                        className={`arcade-btn-green px-10 lg:px-12 h-[80px] rounded-xl flex flex-col items-center justify-center text-white cursor-pointer select-none min-w-[266px] lg:min-w-[300px] ${
                          phase === 'setup_club' || phase === 'setup_direction' || phase === 'setup_height'
                            ? 'ring-2 ring-yellow-300'
                            : ''
                        }`}
                      >
                        <span className="text-4xl lg:text-[42px] font-black tracking-wider arcade-text-shadow leading-none whitespace-nowrap">
                          {swingBtnLabel}
                        </span>
                      </button>
                    </div>

                    <div
                      className={`arcade-pill rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 text-white min-w-[266px] lg:min-w-[300px] ${
                        phase === 'setup_club' ? 'ring-3 ring-yellow-300' : ''
                      }`}
                    >
                      <button
                        onClick={() => onCycleClub(-1)}
                        className="p-2 rounded-xl hover:bg-white/15 active:scale-95 cursor-pointer"
                        title="Longer Club (Q)"
                      >
                        <ChevronLeft className="w-8 h-8 stroke-[3.6]" />
                      </button>
                      <div className="text-center leading-tight px-1">
                        <div className="text-xl lg:text-2xl font-black tracking-wide arcade-text-shadow">
                          {club.label}
                        </div>
                        <div className="text-base lg:text-lg font-black text-yellow-300 arcade-text-shadow">
                          {club.category === 'putter'
                            ? `MAX PUTT ${club.totalM} M`
                            : `${club.carryM} M CARRY · ${club.totalM} M`}
                        </div>
                      </div>
                      <button
                        onClick={() => onCycleClub(1)}
                        className="p-2 rounded-xl hover:bg-white/15 active:scale-95 cursor-pointer"
                        title="Shorter Club (E)"
                      >
                        <ChevronRight className="w-8 h-8 stroke-[3.6]" />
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
