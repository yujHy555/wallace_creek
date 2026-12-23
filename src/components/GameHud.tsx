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
  LayoutGrid,
  Maximize2,
  Minimize2,
  Orbit,
  Palette,
  Plane,
  Power,
  RefreshCw,
  RotateCcw,
  Settings,
  Sliders,
  Smartphone,
  Sun,
  Volume2,
  VolumeX,
  Wind,
  X,
  Zap,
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
  type SwingStyleMode,
} from '../golf/WallaceCreekEngine';
import { ControlsDiagram } from './ControlsDiagram';
import { CustomizePieMenu } from './CustomizePieMenu';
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
  customizePieOpen: boolean;
  onToggleCustomizePie: () => void;
  onCloseCustomizePie: () => void;
  onSelectHole: (holeNumber: number, startPlaying?: boolean) => void;
  onPlayNextHole: () => void;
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
  onToggleSwingStyle: () => void;
  onSetSwingStyle: (style: SwingStyleMode) => void;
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
  onInspectMapArea: (worldX: number, worldZ: number) => void;
  onCancelMapInspect: () => void;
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
    let rafId = 0;
    const onResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const next = read();
        setVp((prev) =>
          prev.width === next.width &&
          prev.height === next.height &&
          prev.isMobilePortrait === next.isMobilePortrait &&
          prev.isShortLandscape === next.isShortLandscape
            ? prev
            : next,
        );
      });
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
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
  customizePieOpen,
  onToggleCustomizePie,
  onCloseCustomizePie,
  onSelectHole,
  onPlayNextHole,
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
  onToggleSwingStyle,
  onSetSwingStyle,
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
  onInspectMapArea,
  onCancelMapInspect,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'controls' | 'course'>('controls');
  const [devZoneOpen, setDevZoneOpen] = useState(false);
  const [openAccordion, setOpenAccordion] = useState<'cameras' | 'course' | 'options' | null>(null);
  const vp = useViewportProfile();

  const toggleAccordion = (key: 'cameras' | 'course' | 'options') => {
    setOpenAccordion((prev) => (prev === key ? null : key));
  };

  const prevPhaseRef = React.useRef(snap.phase);

  // Ensure NO HUD menus/dropdowns are left open on start, hole switch, restart, menu transition, or swing!
  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = snap.phase;
    const enteringPlayFromMenuOrLoad =
      (prevPhase === 'menu' || prevPhase === 'loading') &&
      snap.phase !== 'menu' &&
      snap.phase !== 'loading';

    if (
      enteringPlayFromMenuOrLoad ||
      snap.phase === 'loading' ||
      snap.phase === 'menu' ||
      snap.phase === 'flyover' ||
      snap.phase === 'backswing' ||
      snap.phase === 'accuracy' ||
      snap.phase === 'flight' ||
      snap.phase === 'holed' ||
      snap.holeLoading
    ) {
      setOpenAccordion(null);
    }

    if (enteringPlayFromMenuOrLoad || snap.phase === 'loading' || snap.holeLoading) {
      setSettingsOpen(false);
      setDevZoneOpen(false);
    }
  }, [snap.phase, snap.hole.number, snap.holeLoading]);

  // Clicking or tapping anywhere outside the open top-left accordion folds it back cleanly
  useEffect(() => {
    if (!openAccordion) return;
    const onOutsidePointerDown = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest('[data-accordion-root="true"]')) return;
      setOpenAccordion(null);
    };
    window.addEventListener('pointerdown', onOutsidePointerDown, true);
    return () => window.removeEventListener('pointerdown', onOutsidePointerDown, true);
  }, [openAccordion]);

  const {
    phase,
    loadProgress,
    loadMessage,
    presetLoadingLabel,
    holeLoading,
    hole,
    holeDistanceM,
    holeDistancesByNumber,
    strokeNumber,
    distanceToPinM,
    elevationDeltaM,
    playsLikeM,
    lie,
    lieLabel,
    club,
    shotShape,
    swingStyle,
    userBackspin01,
    backspinEligible,
    backspinWindowActive,
    cameraMode,
    mapInspectTip,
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
  /** Instant 0ms touch/mouse-down handler (eliminates 100-300ms mobile click-release delay!) */
  const onFastTap =
    (action: () => void) =>
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      action();
    };

  type AccordionItem = {
    id: string;
    label: string;
    title: string;
    activeClass?: string;
    useNativeClick?: boolean;
    icon: React.ReactNode;
    onPress: () => void;
  };

  const accIconCls = vp.isCompact ? 'w-5.5 h-5.5' : 'w-7 h-7 sm:w-8 sm:h-8';

  // Unified Accordion Menus (ALL 14 tools organized cleanly across ALL versions: 1920x1080, ultrawide, laptop, tablet & mobile!)
  const cameraAccordionItems: AccordionItem[] = [
    {
      id: 'scout',
      label: 'SCOUT',
      title: 'Toggle Scout / Green Camera (C)',
      activeClass: cameraMode === 'scout' ? 'arcade-btn-green ring-2 ring-yellow-300' : undefined,
      icon: <Camera className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(650);
        onToggleScout();
      },
    },
    {
      id: 'pullback',
      label: pullbackActive ? 'RETURN' : 'PULLBACK',
      title: pullbackActive
        ? 'Return Camera to Shot View'
        : 'Pull Camera Back (stays pulled back until clicked again)',
      activeClass: pullbackActive ? 'arcade-btn-gold animate-pulse' : undefined,
      icon: <ZoomOut className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(640);
        onTogglePullback();
      },
    },
    {
      id: 'flyover',
      label: 'FLYOVER',
      title:
        phase === 'flyover'
          ? 'Cancel Flythrough (V)'
          : 'Hole Flythrough: Tee → Green → 360° Orbit (V)',
      activeClass: phase === 'flyover' ? 'arcade-btn-gold animate-pulse' : undefined,
      icon: <Plane className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(680);
        onToggleFlyover();
      },
    },
    {
      id: 'orbit',
      label: '360° CAM',
      title: '360° Continuous Green Fly-Around',
      activeClass: cameraMode === 'green_orbit' ? 'arcade-btn-gold animate-pulse' : undefined,
      icon: <Orbit className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(690);
        onToggleGreenOrbit();
      },
    },
  ];

  const onGreen = lie === 'green';
  const courseAccordionItems: AccordionItem[] = [
    {
      id: 'grid',
      label: 'GRID',
      title: onGreen ? 'Toggle 3D Green Grid (G)' : 'Green Grid (Available on Putting Green)',
      activeClass: onGreen
        ? greenGridVisible
          ? 'arcade-btn-green'
          : undefined
        : 'arcade-pill opacity-40 cursor-not-allowed',
      icon: <Grid3X3 className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        if (!onGreen) return;
        clickSfx(600);
        onToggleGreenGrid();
      },
    },
    {
      id: 'beads',
      label: 'BEADS',
      title: onGreen ? 'Toggle Green Break Dots (B)' : 'Break Dots (Available on Putting Green)',
      activeClass: onGreen
        ? ballGridVisible
          ? 'arcade-btn-green'
          : undefined
        : 'arcade-pill opacity-40 cursor-not-allowed',
      icon: <CircleDot className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        if (!onGreen) return;
        clickSfx(620);
        onToggleBallGrid();
      },
    },
    {
      id: 'flow',
      label: swingStyle === 'flow' ? 'FLOW ON' : 'FLOW HIT',
      title:
        swingStyle === 'flow'
          ? 'Flow Hit Active — Click for Classic Swing'
          : 'Classic Live Swing — Click for Flow Hit',
      activeClass: swingStyle === 'flow' ? 'arcade-btn-gold' : undefined,
      icon: <Zap className={accIconCls} strokeWidth={2.35} />,
      onPress: () => onToggleSwingStyle(),
    },
    {
      id: 'pin',
      label: 'NEW PIN',
      title: 'Move Pin to Random Position on Green',
      icon: <Flag className={`${accIconCls} text-rose-300`} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(720);
        onRandomizePin();
        setOpenAccordion(null);
      },
    },
    {
      id: 'mulligan',
      label: 'MULLIGAN',
      title: 'Mulligan / Re-hit (R)',
      icon: <RotateCcw className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(520);
        onMulligan();
        setOpenAccordion(null);
      },
    },
    {
      id: 'restart',
      label: 'RESTART',
      title: `Restart Hole ${hole.number}`,
      icon: <RefreshCw className={`${accIconCls} text-yellow-300`} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(480);
        onResetHole();
        setOpenAccordion(null);
      },
    },
    ...(WALLACE_CREEK_COURSE.filter((h) => h.ready).length > 1
      ? [
          {
            id: 'next_hole',
            label: hole.number === 1 ? 'HOLE 2' : 'HOLE 1',
            title: hole.number === 1 ? 'Switch to Hole 2 (Pine Ridge)' : 'Switch to Hole 1 (Alpine Drop)',
            activeClass: 'arcade-btn-green',
            icon: <ChevronRight className={`${accIconCls} text-white`} strokeWidth={2.8} />,
            onPress: () => {
              clickSfx(760);
              onPlayNextHole();
              setOpenAccordion(null);
            },
          },
        ]
      : []),
  ];

  const optionsAccordionItems: AccordionItem[] = [
    {
      id: 'audio',
      label: muted ? 'MUTED' : 'SOUND',
      title: muted ? 'Unmute Audio' : 'Mute Audio',
      icon: muted ? (
        <VolumeX className={`${accIconCls} text-rose-300`} strokeWidth={2.35} />
      ) : (
        <Volume2 className={`${accIconCls} text-lime-300`} strokeWidth={2.35} />
      ),
      onPress: () => {
        clickSfx(muted ? 660 : 440);
        onToggleMute();
      },
    },
    ...(fullscreenSupported || !vp.isCompact
      ? [
          {
            id: 'fullscreen',
            label: isFullscreen ? 'EXIT FS' : 'FULLSCRN',
            title: isFullscreen ? 'Exit Fullscreen (F)' : 'Enter Fullscreen (F)',
            useNativeClick: true,
            icon: isFullscreen ? (
              <Minimize2 className={`${accIconCls} text-yellow-300`} strokeWidth={2.35} />
            ) : (
              <Maximize2 className={`${accIconCls} text-cyan-200`} strokeWidth={2.35} />
            ),
            onPress: () => {
              clickSfx(700);
              onToggleFullscreen();
            },
          },
        ]
      : []),
    {
      id: 'settings',
      label: 'SETTINGS',
      title: 'Controls, Lighting & Course Settings',
      icon: <Settings className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(620);
        setOpenAccordion(null);
        setSettingsOpen(true);
      },
    },
    {
      id: 'dev',
      label: 'DEV ZONE',
      title: 'Open Dev Zone Studio Controls',
      activeClass: devZoneOpen ? 'arcade-btn-gold' : undefined,
      icon: <Sliders className={accIconCls} strokeWidth={2.35} />,
      onPress: () => {
        clickSfx(650);
        setDevZoneOpen((v) => !v);
        setOpenAccordion(null);
      },
    },
  ];

  const anyCameraSpecialActive =
    cameraMode === 'scout' || cameraMode === 'green_orbit' || pullbackActive || phase === 'flyover';
  const anyCourseToolActive = greenGridVisible || ballGridVisible || swingStyle === 'flow';

  const activeAccordionItems =
    openAccordion === 'cameras'
      ? cameraAccordionItems
      : openAccordion === 'course'
        ? courseAccordionItems
        : openAccordion === 'options'
          ? optionsAccordionItems
          : [];

  const renderTopAccordionBar = (compactMode: boolean) => (
    <div data-accordion-root="true" className="flex flex-col items-start">
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onPointerDown={onFastTap(() => {
            clickSfx(openAccordion === 'cameras' ? 480 : 650);
            toggleAccordion('cameras');
          })}
          className={`${
            compactMode ? 'px-2.5 h-10 text-[11px] gap-1.5' : 'px-3.5 h-11 sm:h-12 text-xs sm:text-sm gap-2'
          } rounded-2xl flex items-center font-black tracking-wider uppercase leading-none text-white arcade-text-shadow cursor-pointer active:scale-95 transition shrink-0 touch-none ${
            openAccordion === 'cameras'
              ? 'arcade-btn-gold'
              : anyCameraSpecialActive
                ? 'arcade-btn-green ring-2 ring-yellow-300'
                : 'arcade-pill hover:brightness-110'
          }`}
          title="Camera Views (Scout, Pullback, Flyover, 360° Orbit)"
        >
          <Camera className={compactMode ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5 sm:w-6 sm:h-6'} strokeWidth={2.4} />
          <span>CAM</span>
          <ChevronDown
            className={`w-4 h-4 sm:w-4.5 sm:h-4.5 transition-transform duration-200 ${
              openAccordion === 'cameras' ? 'rotate-180' : ''
            }`}
            strokeWidth={2.8}
          />
        </button>

        <button
          type="button"
          onPointerDown={onFastTap(() => {
            clickSfx(openAccordion === 'course' ? 480 : 680);
            toggleAccordion('course');
          })}
          className={`${
            compactMode ? 'px-2.5 h-10 text-[11px] gap-1.5' : 'px-3.5 h-11 sm:h-12 text-xs sm:text-sm gap-2'
          } rounded-2xl flex items-center font-black tracking-wider uppercase leading-none text-white arcade-text-shadow cursor-pointer active:scale-95 transition shrink-0 touch-none ${
            openAccordion === 'course' ? 'arcade-btn-gold' : 'arcade-pill hover:brightness-110'
          }`}
          title="Course & Shot Tools (Grid, Beads, Flow Hit, New Pin, Mulligan, Restart)"
        >
          <LayoutGrid className={compactMode ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5 sm:w-6 sm:h-6'} strokeWidth={2.4} />
          <span>TOOLS</span>
          {anyCourseToolActive && openAccordion !== 'course' && (
            <span className="w-2 h-2 rounded-full bg-emerald-300 shadow-[0_0_6px_#6ee7b7]" />
          )}
          <ChevronDown
            className={`w-4 h-4 sm:w-4.5 sm:h-4.5 transition-transform duration-200 ${
              openAccordion === 'course' ? 'rotate-180' : ''
            }`}
            strokeWidth={2.8}
          />
        </button>

        <button
          type="button"
          onPointerDown={onFastTap(() => {
            clickSfx(openAccordion === 'options' ? 480 : 620);
            toggleAccordion('options');
          })}
          className={`${
            compactMode ? 'px-2.5 h-10 text-[11px] gap-1.5' : 'px-3.5 h-11 sm:h-12 text-xs sm:text-sm gap-2'
          } rounded-2xl flex items-center font-black tracking-wider uppercase leading-none text-white arcade-text-shadow cursor-pointer active:scale-95 transition shrink-0 touch-none ${
            openAccordion === 'options' ? 'arcade-btn-gold' : 'arcade-pill hover:brightness-110'
          }`}
          title="System Options (Sound, Fullscreen, Settings, Dev Zone)"
        >
          <Settings className={compactMode ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5 sm:w-6 sm:h-6'} strokeWidth={2.4} />
          <span>MENU</span>
          {muted && openAccordion !== 'options' && (
            <span className="w-2 h-2 rounded-full bg-rose-400 shadow-[0_0_6px_#fb7185]" />
          )}
          <ChevronDown
            className={`w-4 h-4 sm:w-4.5 sm:h-4.5 transition-transform duration-200 ${
              openAccordion === 'options' ? 'rotate-180' : ''
            }`}
            strokeWidth={2.8}
          />
        </button>
      </div>

      {/* Smooth Accordion Panel — Generous, Crisp Large Icon Tiles (ALL items always visible!) */}
      {openAccordion && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="mt-2 grid grid-cols-3 gap-2 p-2 rounded-2xl bg-slate-950/88 backdrop-blur-md border-2 border-sky-300/50 shadow-2xl"
        >
          {activeAccordionItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={item.useNativeClick ? item.onPress : undefined}
              onPointerDown={item.useNativeClick ? undefined : onFastTap(item.onPress)}
              className={`${
                compactMode ? 'w-[70px] h-[62px]' : 'w-[90px] h-[76px] sm:w-[98px] sm:h-[82px]'
              } px-1.5 rounded-2xl flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 active:scale-95 text-white transition ${
                item.useNativeClick ? '' : 'touch-none'
              } ${item.activeClass ?? 'arcade-pill'}`}
              title={item.title}
            >
              {item.icon}
              <span
                className={`${
                  compactMode ? 'text-[9px]' : 'text-[10px] sm:text-[11px]'
                } font-black tracking-tight uppercase leading-none whitespace-nowrap arcade-text-shadow`}
              >
                {item.label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
  const showBackspinBar = phase === 'flight' && backspinEligible && backspinWindowActive;
  const setBackspinFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const target01 = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onAdjustBackspin(target01 - userBackspin01);
  };

  const renderBottomBackspinBar = (compact: boolean) =>
    phase === 'flight' && backspinEligible ? (
      <div
        className={`absolute inset-x-0 bottom-0 z-30 flex justify-center transition-all duration-250 ease-out ${
          backspinWindowActive
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-2 pointer-events-none'
        }`}
      >
        <div
          className={`w-full rounded-2xl bg-slate-950/76 backdrop-blur-sm border-2 border-yellow-300/75 shadow-[0_8px_24px_rgba(0,0,0,0.55)] flex flex-col ${
            compact ? 'max-w-[330px] px-2.5 py-1.5 gap-1' : 'max-w-[440px] px-4 py-2 gap-1.5'
          }`}
          title="Scroll mouse wheel backward (+) or forward (−), or slide bar to dial optimal backspin — locks on landing!"
        >
          <div className="flex items-center justify-between gap-2 text-white font-black tracking-wide arcade-text-shadow">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className={`${compact ? 'text-sm' : 'text-lg'} leading-none text-yellow-300 animate-spin shrink-0`}
                style={{ animationDuration: '2.2s' }}
              >
                ↻
              </span>
              <span className={`${compact ? 'text-[10px]' : 'text-xs'} uppercase whitespace-nowrap`}>
                BACKSPIN
              </span>
              <span className={`${compact ? 'text-[8.5px]' : 'text-[10px]'} font-bold text-sky-200/90 uppercase truncate`}>
                {compact ? `· ${Math.round(distanceToPinM)}M · LOCKS ON LAND` : `· SCROLL / SLIDE · ${Math.round(distanceToPinM)}M`}
              </span>
            </div>
            <span className={`${compact ? 'text-xs' : 'text-base'} font-black text-yellow-300 tabular-nums shrink-0`}>
              {Math.round(userBackspin01 * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-1.5 w-full">
            <button
              type="button"
              onPointerDown={onFastTap(() => onAdjustBackspin(-0.1))}
              className={`arcade-pill rounded-full flex items-center justify-center text-white font-black cursor-pointer active:scale-90 shrink-0 touch-none ${
                compact ? 'w-7 h-7 text-sm' : 'w-8 h-8 text-base'
              }`}
              title="Reduce Backspin (−10%)"
            >
              −
            </button>
            <div
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                  /* ignore */
                }
                setBackspinFromPointer(e);
              }}
              onPointerMove={(e) => {
                if ((e.buttons & 1) === 0 && e.pointerType === 'mouse') return;
                if (!e.currentTarget.hasPointerCapture(e.pointerId) && e.pointerType === 'mouse') return;
                e.preventDefault();
                e.stopPropagation();
                setBackspinFromPointer(e);
              }}
              className={`relative flex-1 rounded-full overflow-hidden cursor-pointer touch-none ${
                compact ? 'h-3.5' : 'h-4'
              }`}
              style={{
                background: 'rgba(8, 18, 44, 0.92)',
                border: '2px solid rgba(156, 200, 255, 0.85)',
                boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.65)',
              }}
            >
              <div
                className="h-full rounded-full transition-[width] duration-75 ease-out"
                style={{
                  width: `${Math.max(4, Math.round(userBackspin01 * 100))}%`,
                  background:
                    userBackspin01 >= 0.75
                      ? 'linear-gradient(90deg, #38ef7d 0%, #ffd43b 50%, #ff5722 100%)'
                      : userBackspin01 > 0
                        ? 'linear-gradient(90deg, #22d3ee 0%, #34f5a8 60%, #fde047 100%)'
                        : 'linear-gradient(90deg, rgba(56,189,248,0.45), rgba(253,224,71,0.55))',
                  boxShadow: userBackspin01 > 0 ? '0 0 10px rgba(253, 224, 71, 0.75)' : 'none',
                }}
              />
              <div className="absolute inset-y-0 left-1/4 w-[1.5px] bg-white/35 pointer-events-none" />
              <div className="absolute inset-y-0 left-1/2 w-[2px] bg-white/55 pointer-events-none" />
              <div className="absolute inset-y-0 left-3/4 w-[1.5px] bg-white/35 pointer-events-none" />
            </div>
            <button
              type="button"
              onPointerDown={onFastTap(() => onAdjustBackspin(0.1))}
              className={`arcade-btn-gold rounded-full flex items-center justify-center text-white font-black cursor-pointer active:scale-90 shrink-0 touch-none ${
                compact ? 'w-7 h-7 text-sm' : 'w-8 h-8 text-base'
              }`}
              title="Add Backspin (+10%)"
            >
              +
            </button>
          </div>
        </div>
      </div>
    ) : null;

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
      {/* === MANDATORY MOBILE LANDSCAPE ORIENTATION GATE (NEVER blocks Quit Screen!) === */}
      {vp.isMobilePortrait && phase !== 'loading' && !quitScreenOpen && (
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
          <div className="flex flex-col items-center gap-3 w-full max-w-[260px]">
            {fullscreenSupported && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="arcade-btn-green w-full px-6 py-3 rounded-2xl text-base font-black text-white arcade-text-shadow flex items-center justify-center gap-2 cursor-pointer"
              >
                <Maximize2 className="w-5 h-5" />
                FULLSCREEN LANDSCAPE
              </button>
            )}
            <button
              type="button"
              onClick={onQuitGame}
              className="arcade-btn-red w-full px-6 py-2.5 rounded-2xl text-sm font-black text-white arcade-text-shadow flex items-center justify-center gap-2 cursor-pointer"
            >
              <Power className="w-4 h-4" strokeWidth={2.7} />
              QUIT GAME
            </button>
          </div>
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
        externalOpen={devZoneOpen}
        onExternalOpenChange={setDevZoneOpen}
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

      {/* === RADIAL PLAYER CUSTOMIZE PIE MENU (HOTKEY: P) === */}
      {phase !== 'loading' && !quitScreenOpen && (
        <CustomizePieMenu
          open={customizePieOpen}
          playerAppearance={playerAppearance}
          compact={vp.isShortLandscape || vp.isMobilePortrait}
          onUpdatePlayerAppearance={onUpdatePlayerAppearance}
          onClose={onCloseCustomizePie}
        />
      )}

      {/* === PER-HOLE PRELOADER OVERLAY (ZERO POP-IN, INSTANT WARM REVEAL!) === */}
      {holeLoading && phase !== 'loading' && (
        <div className="fixed inset-0 z-[65] pointer-events-auto flex flex-col items-center justify-center bg-gradient-to-b from-sky-950/94 via-blue-950/94 to-slate-950/96 backdrop-blur-md text-white px-6">
          <div className="arcade-card rounded-3xl px-7 sm:px-9 py-6 flex flex-col items-center gap-3.5 shadow-2xl max-w-md w-full text-center">
            <img
              src="/assets/ui/wallace-logo.png"
              alt="Wallace Creek Golf"
              className="w-[min(46vw,190px)] drop-shadow-[0_8px_18px_rgba(0,0,0,0.55)]"
            />
            <div className="flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-400/20 border border-emerald-300/60 text-xs sm:text-sm font-black tracking-wider text-emerald-200 uppercase">
              <span>HOLE {holeLoading.holeNumber}</span>
              <span className="opacity-50">·</span>
              <span>PAR {holeLoading.par}</span>
              <span className="opacity-50">·</span>
              <span>{holeLoading.distanceM} M</span>
            </div>
            <div className="text-2xl sm:text-3xl font-black tracking-wide text-yellow-300 arcade-text-shadow uppercase leading-none">
              {holeLoading.holeName}
            </div>
            <div className="w-full h-4 rounded-full bg-slate-900/90 border-2 border-sky-300/60 overflow-hidden p-0.5 shadow-inner mt-1">
              <div
                className="h-full rounded-full transition-all duration-150"
                style={{
                  width: `${Math.max(12, holeLoading.progress)}%`,
                  background: 'linear-gradient(90deg, #4be05c, #d9f536, #ff9924)',
                }}
              />
            </div>
            <div className="text-xs sm:text-sm font-bold text-sky-100/95 tracking-wide">
              {holeLoading.message}
            </div>
          </div>
        </div>
      )}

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

      {/* === QUIT SCREEN OVERLAY (z-[95] ABOVE ALL OVERLAYS — 3D Engine & Audio Completely Shut Down!) === */}
      {quitScreenOpen && (
        <div className="fixed inset-0 z-[95] pointer-events-auto flex flex-col items-center justify-center bg-slate-950 text-white p-5 text-center overflow-y-auto">
          <img
            src="/assets/ui/wallace-logo.png"
            alt="Wallace Creek Golf"
            className="w-[min(56vw,260px)] mb-4 drop-shadow-[0_10px_20px_rgba(0,0,0,0.6)]"
          />
          <h2 className="text-2xl sm:text-3xl font-black text-yellow-300 arcade-text-shadow mb-2">
            GAME CLOSED
          </h2>
          <p className="text-xs sm:text-sm text-sky-100 max-w-sm mb-5 leading-relaxed">
            The 3D engine, fullscreen mode, and audio have been completely stopped. You can close this browser tab now, go back, or jump right back in.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                try {
                  window.close();
                } catch {
                  // ignore
                }
                if (window.history.length > 1) {
                  window.history.back();
                } else {
                  window.location.replace('about:blank');
                }
              }}
              className="arcade-btn-red px-6 py-3 rounded-2xl text-base sm:text-lg font-black text-white arcade-text-shadow cursor-pointer flex items-center gap-2"
            >
              <Power className="w-5 h-5" strokeWidth={2.7} />
              LEAVE / CLOSE PAGE
            </button>
            <button
              type="button"
              onClick={onReturnFromQuit}
              className="arcade-btn-green px-6 py-3 rounded-2xl text-base sm:text-lg font-black text-white arcade-text-shadow cursor-pointer"
            >
              RETURN TO GAME
            </button>
          </div>
        </div>
      )}

      {/* === ANIMATED 3D MAIN MENU === */}
      {phase === 'menu' && !quitScreenOpen && (
        <MainMenu
          holeDistanceM={holeDistanceM}
          holeDistancesByNumber={holeDistancesByNumber}
          isFullscreen={isFullscreen}
          fullscreenSupported={fullscreenSupported}
          onSelectHole={onSelectHole}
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
            {/* TOP-LEFT: Compact Pause/Quit + Logo + Hole Telemetry + Collapsible TOOLS Accordion */}
            <div className="flex items-start gap-1.5 sm:gap-2.5 pointer-events-auto min-w-0">
              {/* Top-Left Always-On-Screen Stack: Glossy Blue MAIN MENU + Glossy Red QUIT Button (ALL versions!) */}
              <div className="flex flex-col items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onPointerDown={onFastTap(() => {
                    clickSfx(500);
                    onReturnToMenu();
                  })}
                  className={`arcade-btn-blue flex flex-col items-center justify-center text-white cursor-pointer hover:brightness-110 active:scale-95 shrink-0 touch-none ${
                    vp.isCompact
                      ? 'w-12 h-11 rounded-xl gap-0.5'
                      : 'w-15 h-13 xl:w-16 xl:h-14 rounded-2xl gap-0.5'
                  }`}
                  title="Return to Main Menu"
                >
                  <Home
                    className={vp.isCompact ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5 xl:w-6 xl:h-6'}
                    strokeWidth={2.7}
                  />
                  <span className="font-black tracking-wider uppercase leading-none arcade-text-shadow text-[8px] xl:text-[9px]">
                    MAIN MENU
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onQuitGame();
                  }}
                  className={`arcade-btn-red flex flex-col items-center justify-center text-white cursor-pointer hover:brightness-110 active:scale-95 shrink-0 ${
                    vp.isCompact
                      ? 'w-12 h-11 rounded-xl gap-0.5'
                      : 'w-15 h-12 xl:w-16 xl:h-13 rounded-2xl gap-0.5'
                  }`}
                  title="Quit Game"
                >
                  <Power
                    className={vp.isCompact ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5 xl:w-6 xl:h-6'}
                    strokeWidth={2.7}
                  />
                  <span className="font-black tracking-wider uppercase leading-none arcade-text-shadow text-[8.5px] xl:text-[9.5px]">
                    QUIT
                  </span>
                </button>
                <button
                  type="button"
                  onPointerDown={onFastTap(() => {
                    clickSfx(muted ? 660 : 440);
                    onToggleMute();
                  })}
                  className={`${
                    muted ? 'arcade-btn-slate' : 'arcade-btn-green'
                  } flex flex-col items-center justify-center text-white cursor-pointer hover:brightness-110 active:scale-95 shrink-0 touch-none ${
                    vp.isCompact
                      ? 'w-12 h-11 rounded-xl gap-0.5'
                      : 'w-15 h-12 xl:w-16 xl:h-13 rounded-2xl gap-0.5'
                  }`}
                  title={muted ? 'Unmute Audio' : 'Mute Audio'}
                >
                  {muted ? (
                    <VolumeX
                      className={`${vp.isCompact ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5 xl:w-6 xl:h-6'} text-rose-300`}
                      strokeWidth={2.7}
                    />
                  ) : (
                    <Volume2
                      className={vp.isCompact ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5 xl:w-6 xl:h-6'}
                      strokeWidth={2.7}
                    />
                  )}
                  <span className="font-black tracking-wider uppercase leading-none arcade-text-shadow text-[8px] xl:text-[9px]">
                    {muted ? 'MUTED' : 'AUDIO'}
                  </span>
                </button>
                <button
                  type="button"
                  onPointerDown={onFastTap(() => {
                    clickSfx(customizePieOpen ? 480 : 700);
                    onToggleCustomizePie();
                  })}
                  className={`${
                    customizePieOpen ? 'arcade-btn-gold ring-2 ring-yellow-200' : 'arcade-btn-blue'
                  } flex flex-col items-center justify-center text-white cursor-pointer hover:brightness-110 active:scale-95 shrink-0 touch-none ${
                    vp.isCompact
                      ? 'w-12 h-11 rounded-xl gap-0.5'
                      : 'w-15 h-12 xl:w-16 xl:h-13 rounded-2xl gap-0.5'
                  }`}
                  title="Customize Player Hat & Clothes (Hotkey: P)"
                >
                  <Palette
                    className={vp.isCompact ? 'w-4.5 h-4.5' : 'w-5.5 h-5.5 xl:w-6 xl:h-6'}
                    strokeWidth={2.6}
                  />
                  <span className="font-black tracking-wider uppercase leading-none arcade-text-shadow text-[8px] xl:text-[9px]">
                    STYLE (P)
                  </span>
                </button>
              </div>

              {vp.isShortLandscape ? (
                /* ---------- COMPACT MOBILE LANDSCAPE TOP-LEFT + ACCORDION (LARGE CRISP TELEMETRY!) ---------- */
                <div className="flex flex-col items-start gap-1.5 min-w-0">
                  <div className="arcade-pill px-3.5 py-1.5 rounded-2xl flex items-center gap-2 text-white font-black text-sm sm:text-base tracking-wide arcade-text-shadow whitespace-nowrap tabular-nums">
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

                  {/* Compact 3-Section Accordion Bar (CAM | TOOLS | MENU — ALL tools always accessible!) */}
                  {renderTopAccordionBar(true)}
                </div>
              ) : (
                /* ---------- DESKTOP (1920x1080+) & TABLET TOP-LEFT + LARGE HOLE/DISTANCE TELEMETRY ---------- */
                <div className="flex flex-col items-start gap-2 min-w-0">
                  <img
                    src="/assets/ui/wallace-logo.png"
                    alt="Wallace Creek Golf"
                    className={`${
                      vp.isMobilePortrait
                        ? 'w-28 -mt-0.5'
                        : 'w-40 sm:w-48 xl:w-52 -mt-1.5'
                    } select-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.48)]`}
                  />

                  {/* Large Bold Glossy Blue Hole Pill */}
                  <div
                    className={`arcade-pill rounded-2xl flex items-center text-white font-black tracking-wide arcade-text-shadow whitespace-nowrap tabular-nums ${
                      vp.isCompact
                        ? 'px-3.5 py-1 gap-2 text-sm'
                        : 'px-4 sm:px-5 py-1.5 sm:py-2 gap-2.5 sm:gap-3 text-base sm:text-xl xl:text-2xl'
                    }`}
                  >
                    <span className="text-yellow-300">{vp.isCompact ? `H${hole.number}` : `HOLE ${hole.number}`}</span>
                    <span className="opacity-50">|</span>
                    <span>PAR {hole.par}</span>
                    <span className="opacity-50">|</span>
                    <span className="text-emerald-300">{holeDistanceM} M</span>
                  </div>

                  {/* Large Bold Live Pin Distance Telemetry Pill + 3-Section Accordion Bar */}
                  <div className="flex flex-col items-start gap-2">
                    <div
                      className={`${
                        vp.isCompact
                          ? 'px-3.5 py-1 text-sm gap-2'
                          : 'px-4 sm:px-5 py-1.5 sm:py-2 text-base sm:text-xl xl:text-2xl gap-2.5 sm:gap-3.5'
                      } rounded-2xl font-black text-white arcade-text-shadow flex items-center tabular-nums whitespace-nowrap shadow-xl`}
                      style={{
                        background: 'rgba(15, 33, 74, 0.90)',
                        border: '2.5px solid rgba(135, 192, 255, 0.72)',
                      }}
                    >
                      <span className="text-emerald-300">
                        PIN {distanceToPinM < 20 ? distanceToPinM.toFixed(1) : Math.round(distanceToPinM)}M
                      </span>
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

                    {renderTopAccordionBar(vp.isMobilePortrait)}
                  </div>
                </div>
              )}
            </div>

            {/* TOP-RIGHT: Crisp Adaptive Circular Minimap + Quick 1-Tap Scout Camera Button */}
            <div className="flex items-start gap-1.5 sm:gap-2 pointer-events-auto shrink-0">
              <HoleMinimap
                snap={snap}
                size={
                  vp.isShortLandscape
                    ? Math.min(Math.round(vp.height * 0.44), vp.height < 420 ? 156 : 184)
                    : vp.isMobilePortrait
                      ? Math.min(Math.round(vp.width * 0.46), 196)
                      : vp.width >= 2200
                        ? Math.min(400, Math.round(vp.height * 0.46))
                        : vp.width >= 1440
                          ? Math.min(344, Math.round(vp.height * 0.44))
                          : Math.min(304, Math.round(vp.height * 0.42))
                }
                onRandomizeWind={onRandomizeWind}
                onInspectMapArea={onInspectMapArea}
              />
              <button
                type="button"
                onPointerDown={onFastTap(() => {
                  clickSfx(650);
                  onToggleScout();
                })}
                className={`rounded-2xl flex items-center justify-center cursor-pointer transition active:scale-95 shrink-0 touch-none ${
                  vp.isCompact ? 'w-11 h-11 rounded-xl' : 'w-13 h-13 xl:w-14 xl:h-14'
                } ${
                  cameraMode === 'scout'
                    ? 'arcade-btn-green text-white ring-2 ring-yellow-300'
                    : 'arcade-pill text-white hover:brightness-110'
                }`}
                title="Toggle Scout / Green Camera (C)"
              >
                <Camera className={vp.isCompact ? 'w-5.5 h-5.5' : 'w-6.5 h-6.5 xl:w-7 xl:h-7'} />
              </button>
            </div>
          </div>

          {/* ==================== LARGE CENTER-LEFT OVERHEAD MAP DISTANCE & CADDIE TIP ==================== */}
          {mapInspectTip && cameraMode === 'map_overhead' && phase !== 'holed' && (
            <div className="fixed top-1/2 left-3 sm:left-6 -translate-y-1/2 z-30 pointer-events-auto flex flex-col items-start w-[min(90vw,600px)] [@media(max-height:500px)]:w-[min(70vw,420px)]">
              <div
                className="w-full rounded-3xl px-5 sm:px-7 [@media(max-height:500px)]:px-3.5 py-4 sm:py-5 [@media(max-height:500px)]:py-2.5 shadow-[0_24px_60px_rgba(0,0,0,0.65)] border-[3px] text-white backdrop-blur-md flex flex-col gap-3 [@media(max-height:500px)]:gap-1.5"
                style={{
                  background: 'rgba(8, 20, 48, 0.88)',
                  borderColor:
                    mapInspectTip.accent === 'green'
                      ? 'rgba(110, 231, 183, 0.92)'
                      : mapInspectTip.accent === 'gold'
                        ? 'rgba(253, 224, 71, 0.92)'
                        : mapInspectTip.accent === 'amber'
                          ? 'rgba(251, 191, 36, 0.92)'
                          : 'rgba(103, 232, 249, 0.92)',
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="px-3 py-1 [@media(max-height:500px)]:px-2 [@media(max-height:500px)]:py-0.5 rounded-full text-xs sm:text-sm [@media(max-height:500px)]:text-[10px] font-black tracking-wider uppercase text-slate-950 shrink-0"
                      style={{
                        backgroundColor:
                          mapInspectTip.accent === 'green'
                            ? '#6ee7b7'
                            : mapInspectTip.accent === 'gold'
                              ? '#fde047'
                              : mapInspectTip.accent === 'amber'
                                ? '#fbbf24'
                                : '#67e8f9',
                      }}
                    >
                      {mapInspectTip.badge}
                    </span>
                    <span className="text-lg sm:text-2xl [@media(max-height:500px)]:text-sm font-black tracking-wide text-white arcade-text-shadow truncate">
                      {mapInspectTip.title}
                    </span>
                  </div>
                  <button
                    type="button"
                    onPointerDown={onFastTap(() => {
                      clickSfx(520);
                      onCancelMapInspect();
                    })}
                    className="arcade-btn-blue px-3.5 py-1.5 [@media(max-height:500px)]:px-2.5 [@media(max-height:500px)]:py-1 rounded-xl text-xs sm:text-sm [@media(max-height:500px)]:text-[10px] font-black uppercase tracking-wider text-white arcade-text-shadow cursor-pointer shrink-0 touch-none"
                    title="Return to Shot View immediately"
                  >
                    BACK
                  </button>
                </div>

                {/* HUGE HIGH-CONTRAST DISTANCE READOUTS: FROM TEE & TO PIN */}
                <div className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-950/65 border border-sky-300/35 px-4 py-3 [@media(max-height:500px)]:py-1.5 text-center">
                  <div className="flex flex-col items-center">
                    <span className="text-[11px] sm:text-xs [@media(max-height:500px)]:text-[9px] font-black tracking-widest uppercase text-sky-200/90">
                      DISTANCE FROM TEE
                    </span>
                    <span className="text-3xl sm:text-5xl [@media(max-height:500px)]:text-2xl font-black tracking-tight text-emerald-300 arcade-text-shadow tabular-nums leading-none mt-1">
                      {mapInspectTip.distFromTeeM} M
                    </span>
                  </div>
                  <div className="flex flex-col items-center border-l border-sky-300/25 pl-3">
                    <span className="text-[11px] sm:text-xs [@media(max-height:500px)]:text-[9px] font-black tracking-widest uppercase text-sky-200/90">
                      DISTANCE TO PIN
                    </span>
                    <span className="text-3xl sm:text-5xl [@media(max-height:500px)]:text-2xl font-black tracking-tight text-yellow-300 arcade-text-shadow tabular-nums leading-none mt-1">
                      {mapInspectTip.distToPinM} M
                    </span>
                  </div>
                </div>

                <p className="text-base sm:text-xl [@media(max-height:500px)]:text-xs font-extrabold text-white/95 leading-snug text-center arcade-text-shadow">
                  {mapInspectTip.tip}
                </p>
              </div>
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
                    type="button"
                    onPointerDown={onFastTap(() => {
                      clickSfx(560);
                      onCycleClub(-1);
                    })}
                    className="p-1.5 cursor-pointer active:scale-90 touch-none"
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
                    type="button"
                    onPointerDown={onFastTap(() => {
                      clickSfx(620);
                      onCycleClub(1);
                    })}
                    className="p-1.5 cursor-pointer active:scale-90 touch-none"
                  >
                    <ChevronRight className="w-4.5 h-4.5 stroke-[3.2]" />
                  </button>
                </div>
              </div>

              {/* Clean Zero-Overlap Center Swing Mechanic (swaps cleanly to compact Backspin Bar at bottom during flight!) */}
              <div className="relative flex-1 min-w-0 flex items-end justify-center gap-1 max-w-[360px] mb-0.5 pointer-events-auto">
                <div
                  className={`w-full flex items-end justify-center gap-1 transition-opacity duration-200 ${
                    showBackspinBar ? 'opacity-0 pointer-events-none' : 'opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    onPointerDown={onFastTap(() => {
                      clickSfx(540);
                      onAdjustAimDeg(-0.5);
                    })}
                    className="arcade-pill w-9 h-10 mb-3 rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-90 shrink-0 touch-none"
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
                    type="button"
                    onPointerDown={onFastTap(() => {
                      clickSfx(580);
                      onAdjustAimDeg(0.5);
                    })}
                    className="arcade-pill w-9 h-10 mb-3 rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-90 shrink-0 touch-none"
                    title="Fine Aim Right (+0.5°)"
                  >
                    <ChevronRight className="w-5.5 h-5.5 stroke-[3.5]" />
                  </button>
                </div>
                {renderBottomBackspinBar(true)}
              </div>

              <div className="relative flex items-center gap-1 pointer-events-auto shrink-0">
                <button
                  type="button"
                  onPointerDown={onFastTap(handleCycleShotShape)}
                  className={`w-10 h-12 rounded-xl text-[9.5px] font-black text-white cursor-pointer active:scale-95 flex flex-col items-center justify-center touch-none ${
                    shotShape === 'high' ? 'arcade-btn-red' : shotShape === 'low' ? 'arcade-btn-blue' : 'arcade-pill'
                  }`}
                  title="Cycle Shot Loft"
                >
                  {shotShape === 'high' ? '▲' : shotShape === 'low' ? '▼' : '●'}
                  <span>{snap.actualLaunchDeg}°</span>
                </button>
                <button
                  type="button"
                  onPointerDown={onFastTap(onSwingClick)}
                  className="arcade-btn-green px-3.5 h-12 rounded-2xl text-lg font-black text-white arcade-text-shadow cursor-pointer active:scale-95 min-w-[94px] touch-none"
                >
                  {swingBtnLabel}
                </button>
                <button
                  type="button"
                  onPointerDown={onFastTap(() => {
                    clickSfx(620);
                    setSettingsOpen(true);
                  })}
                  className="arcade-pill w-10 h-12 rounded-xl flex items-center justify-center text-white cursor-pointer active:scale-95 touch-none"
                  title="Settings"
                >
                  <Settings className="w-5 h-5" />
                </button>
              </div>
            </div>
          ) : (
            /* ---------- DESKTOP / TABLET CLEAN DIRECT-SWING HUD (LARGE CENTER SWING MECHANIC!) ---------- */
            <div className="flex items-end justify-between gap-2 w-full">
              {/* BOTTOM-LEFT: Clean P1: WALLACE Card (tap to open Customize Pie Menu [P]!) */}
              <button
                type="button"
                onClick={() => {
                  clickSfx(700);
                  onToggleCustomizePie();
                }}
                className="arcade-card rounded-2xl p-2.5 flex items-center gap-3 pointer-events-auto min-w-[238px] lg:min-w-[266px] shrink-0 text-left cursor-pointer hover:brightness-110 active:scale-[0.98] transition"
                title="Click or press P to customize hat & clothes"
              >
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
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base lg:text-lg font-black tracking-wide arcade-text-shadow">
                      P1: WALLACE
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-yellow-300/20 border border-yellow-300/55 text-[9.5px] font-black text-yellow-200 tracking-wider">
                      STYLE [P]
                    </span>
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
              </button>

              {/* BOTTOM-CENTER: Extra-Large 3-Click Swing Arc (swaps cleanly to slim bottom Backspin Bar during flight so view is NEVER blocked!) */}
              <div className="relative flex-1 flex items-end justify-center gap-3 max-w-[780px] mb-[3.2dvh] pointer-events-auto">
                <div
                  className={`w-full flex items-end justify-center gap-3 transition-opacity duration-200 ${
                    showBackspinBar ? 'opacity-0 pointer-events-none' : 'opacity-100'
                  }`}
                >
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
                {renderBottomBackspinBar(false)}
              </div>

              {/* BOTTOM-RIGHT: Quick Settings Gear + Large Direct SWING! + Club Picker + Red/Blue Loft Arrows */}
              <div className="flex flex-col items-end gap-2 pointer-events-auto shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    clickSfx(620);
                    setSettingsOpen(true);
                  }}
                  className="arcade-pill w-13 h-13 xl:w-14 xl:h-14 rounded-2xl flex items-center justify-center text-white cursor-pointer hover:brightness-110 active:scale-95 transition"
                  title="Controls, Lighting & Course Settings"
                >
                  <Settings className="w-6.5 h-6.5 xl:w-7 xl:h-7" />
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
                        type="button"
                        onPointerDown={onFastTap(onSwingClick)}
                        className="arcade-btn-green px-8 lg:px-10 h-[74px] rounded-xl flex flex-col items-center justify-center text-white cursor-pointer select-none min-w-[238px] lg:min-w-[272px] touch-none"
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
                  {WALLACE_CREEK_COURSE.some((h) => h.ready && h.number === hole.number + 1) ? (
                    <button
                      onClick={onPlayNextHole}
                      className="arcade-btn-green px-6 py-3 rounded-xl text-lg font-black text-white arcade-text-shadow cursor-pointer flex-1"
                    >
                      NEXT: PLAY HOLE {hole.number + 1} →
                    </button>
                  ) : (
                    <button
                      onClick={onPlayNextHole}
                      className="arcade-btn-green px-6 py-3 rounded-xl text-lg font-black text-white arcade-text-shadow cursor-pointer flex-1"
                    >
                      PLAY HOLE 1 →
                    </button>
                  )}
                  <button
                    onClick={onResetHole}
                    className="arcade-btn-gold px-4 py-3 rounded-xl text-sm font-black text-white arcade-text-shadow cursor-pointer"
                  >
                    REPLAY H{hole.number}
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

            {/* Swing Style Quick Selector (accessible right inside Settings on BOTH tabs!) */}
            <div className="bg-slate-950/45 rounded-2xl p-3 mb-4 border border-sky-300/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-yellow-300 shrink-0" />
                <div>
                  <div className="text-xs font-black tracking-wide text-yellow-300 uppercase">
                    SWING HITTING STYLE
                  </div>
                  <div className="text-[10.5px] text-sky-100/80 font-bold">
                    {swingStyle === 'flow'
                      ? 'Flow Hit: Complete all 3 clicks first, then golfer swings smoothly to your exact backswing power!'
                      : 'Classic Live Swing (Default): Golfer draws backswing live in real time as you click the meter.'}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onSetSwingStyle('classic')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition text-white arcade-text-shadow ${
                    swingStyle === 'classic' ? 'arcade-btn-green' : 'arcade-pill opacity-80 hover:opacity-100'
                  }`}
                >
                  CLASSIC (DEFAULT)
                </button>
                <button
                  type="button"
                  onClick={() => onSetSwingStyle('flow')}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black cursor-pointer transition text-white arcade-text-shadow flex items-center gap-1 ${
                    swingStyle === 'flow' ? 'arcade-btn-gold' : 'arcade-pill opacity-80 hover:opacity-100'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  FLOW HIT
                </button>
              </div>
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
                    disabled={lie !== 'green'}
                    onClick={onToggleGreenGrid}
                    title={lie === 'green' ? 'Toggle 3D Green Grid (G)' : 'Available on the Putting Green'}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 ${
                      lie !== 'green'
                        ? 'arcade-pill opacity-40 cursor-not-allowed'
                        : greenGridVisible
                          ? 'arcade-btn-green cursor-pointer'
                          : 'arcade-pill cursor-pointer'
                    }`}
                  >
                    <Grid3X3 className="w-4 h-4" />
                    {lie !== 'green'
                      ? 'GREEN GRID (ON GREEN)'
                      : greenGridVisible
                        ? 'GREEN GRID: ON'
                        : 'GREEN GRID: OFF'}
                  </button>
                  <button
                    disabled={lie !== 'green'}
                    onClick={onToggleBallGrid}
                    title={lie === 'green' ? 'Toggle Green Break Dots (B)' : 'Available on the Putting Green'}
                    className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 ${
                      lie !== 'green'
                        ? 'arcade-pill opacity-40 cursor-not-allowed'
                        : ballGridVisible
                          ? 'arcade-btn-green cursor-pointer'
                          : 'arcade-pill cursor-pointer'
                    }`}
                  >
                    <CircleDot className="w-4 h-4" />
                    {lie !== 'green'
                      ? 'BREAK DOTS (ON GREEN)'
                      : ballGridVisible
                        ? 'BREAK DOTS: ON'
                        : 'BREAK DOTS: OFF'}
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
                          RESTART HOLE {hole.number}
                        </button>
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                        {WALLACE_CREEK_COURSE.map((h) => {
                          const isActive = h.number === hole.number;
                          const dist = holeDistancesByNumber[h.number] ?? h.distanceM;
                          return (
                            <button
                              key={h.number}
                              disabled={!h.ready}
                              onClick={() => {
                                if (h.ready) {
                                  onSelectHole(h.number, true);
                                  setSettingsOpen(false);
                                }
                              }}
                              className={`rounded-xl p-1.5 text-left border text-[10px] transition ${
                                isActive
                                  ? 'bg-amber-400/35 border-yellow-300 text-white cursor-pointer ring-1 ring-yellow-300'
                                  : h.ready
                                    ? 'bg-emerald-500/25 border-emerald-300 text-white cursor-pointer hover:bg-emerald-500/40'
                                    : 'bg-slate-900/50 border-slate-700/60 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              <div className="font-black flex items-center justify-between">
                                <span>H{h.number}</span>
                                <span className="text-[9px]">P{h.par}</span>
                              </div>
                              <div className="truncate font-bold opacity-90">{dist} m</div>
                            </button>
                          );
                        })}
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
