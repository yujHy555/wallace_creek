import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Camera,
  Check,
  Clock,
  Copy,
  Crosshair,
  Download,
  Eye,
  GripHorizontal,
  Leaf,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  User,
  Wind,
  X,
} from 'lucide-react';
import {
  CAP_SKINS,
  DEFAULT_PLAYER_APPEARANCE,
  type PlayerAppearanceSettings,
} from '../golf/playerCustomizer';
import type { EditableMaterialParams, SceneMaterialItem } from '../golf/sceneMaterialInspector';
import {
  BANK_MATERIAL_PRESETS,
  BUNKER_FRINGE_PRESETS,
  BUNKER_SAND_PRESETS,
  DEFAULT_BANK_MATERIAL,
  DEFAULT_BUNKER_FRINGE,
  DEFAULT_BUNKER_SAND,
  DEFAULT_FRINGE_TURF,
  DEFAULT_GREEN_TURF,
  DEFAULT_ROUGH_GRASS,
  DEFAULT_TEE_INNER_TURF,
  DEFAULT_TEE_OUTER_TURF,
  GREEN_TURF_PRESETS,
  ROUGH_GRASS_PRESETS,
  type BankMaterialSettings,
  type BunkerFringeSettings,
  type BunkerSandSettings,
  type FringeTurfSettings,
  type GreenMowPattern,
  type GreenTurfSettings,
  type RoughGrassSettings,
} from '../golf/turfMaterials';
import { golfAudio } from '../golf/golfAudio';
import {
  DEFAULT_CAMERA_SETTINGS,
  DEFAULT_POST_PROCESS,
  TIME_OF_DAY_PRESETS,
  type CameraMode,
  type CameraSettings,
  type HdriPresetId,
  type LightingSettings,
  type PostProcessSettings,
} from '../golf/WallaceCreekEngine';

interface DevZonePanelProps {
  lighting: LightingSettings;
  cameraSettings: CameraSettings;
  postProcess: PostProcessSettings;
  greenTurf: GreenTurfSettings;
  teeInnerTurf: GreenTurfSettings;
  teeOuterTurf: GreenTurfSettings;
  fringeTurf: FringeTurfSettings;
  roughGrass: RoughGrassSettings;
  bankMaterial: BankMaterialSettings;
  bunkerSand: BunkerSandSettings;
  bunkerFringe: BunkerFringeSettings;
  playerAppearance: PlayerAppearanceSettings;
  sceneMaterials: SceneMaterialItem[];
  selectedMaterialId: string | null;
  objectPickMode: boolean;
  cameraMode: CameraMode;
  windSpeedMs: number;
  windDirDeg: number;
  fps: number;
  hideTopPill?: boolean;
  externalOpen?: boolean;
  onExternalOpenChange?: (open: boolean) => void;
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
}

function formatClock(hourDec: number): string {
  const h = Math.floor(hourDec);
  const m = Math.round((hourDec - h) * 60);
  const hh = String(m === 60 ? h + 1 : h).padStart(2, '0');
  const mm = String(m === 60 ? 0 : m).padStart(2, '0');
  return `${hh}:${mm}`;
}

const MOW_PATTERNS: Array<{ id: GreenMowPattern; label: string }> = [
  { id: 'stripes', label: 'Stripes' },
  { id: 'checkerboard', label: 'Checker' },
  { id: 'diamond', label: 'Diamond' },
  { id: 'contour', label: 'Contour' },
];

const OBJ_CATEGORIES: Array<'All' | SceneMaterialItem['category']> = [
  'All',
  'Trees',
  'Props',
  'Environment',
  'Course',
  'Player',
];

export const DevZonePanel: React.FC<DevZonePanelProps> = ({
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
  cameraMode,
  windSpeedMs,
  windDirDeg,
  fps,
  hideTopPill = false,
  externalOpen,
  onExternalOpenChange,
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
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = (next: boolean) => {
    setInternalOpen(next);
    onExternalOpenChange?.(next);
  };
  const [copiedMobileCam, setCopiedMobileCam] = useState(false);
  const [tab, setTab] = useState<'sky' | 'post' | 'turf' | 'obj' | 'player' | 'cam'>('sky');
  const [turfZone, setTurfZone] = useState<'green' | 'tee_outer' | 'fringe' | 'rough' | 'bank' | 'bunker' | 'bunker_fringe'>('green');
  const [objCat, setObjCat] = useState<'All' | SceneMaterialItem['category']>('All');
  const [copiedJson, setCopiedJson] = useState(false);
  const [savedJson, setSavedJson] = useState(false);

  // Draggable Dev Zone floating studio window state (clamped safely inside viewport!)
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [panelPos, setPanelPos] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragOffsetRef = useRef<{ dx: number; dy: number } | null>(null);

  const clampPanelPos = (x: number, y: number) => {
    const rect = panelRef.current?.getBoundingClientRect();
    const w = rect ? rect.width : Math.min(window.innerWidth * 0.95, 530);
    const maxX = Math.max(8, window.innerWidth - Math.min(w, 140));
    const maxY = Math.max(8, window.innerHeight - 72);
    const minX = -Math.max(0, w - 140);
    return {
      x: Math.min(maxX, Math.max(minX, Math.round(x))),
      y: Math.min(maxY, Math.max(8, Math.round(y))),
    };
  };

  useEffect(() => {
    if (!isDragging) return;
    const onMove = (ev: PointerEvent) => {
      const off = dragOffsetRef.current;
      if (!off) return;
      setPanelPos(clampPanelPos(ev.clientX - off.dx, ev.clientY - off.dy));
    };
    const onUp = () => {
      dragOffsetRef.current = null;
      setIsDragging(false);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [isDragging]);

  useEffect(() => {
    if (!panelPos) return;
    const onResize = () => setPanelPos((prev) => (prev ? clampPanelPos(prev.x, prev.y) : null));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [panelPos]);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const rect = panelRef.current?.getBoundingClientRect();
    if (!rect) return;
    e.stopPropagation();
    dragOffsetRef.current = {
      dx: e.clientX - rect.left,
      dy: e.clientY - rect.top,
    };
    setPanelPos({ x: Math.round(rect.left), y: Math.round(rect.top) });
    setIsDragging(true);
  };

  // Enforce strict rule: 3D scene items are ONLY selectable & outlined while Dev Mode is open on the OBJ tab!
  useEffect(() => {
    if (!open || tab !== 'obj') {
      if (objectPickMode) onSetObjectPickMode(false);
      if (selectedMaterialId !== null) onSelectSceneMaterial(null);
    }
  }, [open, tab, objectPickMode, selectedMaterialId, onSetObjectPickMode, onSelectSceneMaterial]);

  const handleClose = () => {
    if (objectPickMode) onSetObjectPickMode(false);
    if (selectedMaterialId !== null) onSelectSceneMaterial(null);
    setOpen(false);
  };

  const handleCopyJson = async () => {
    const json = onExportDevJson();
    try {
      await navigator.clipboard.writeText(json);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = json;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 2200);
  };

  const handleSaveJsonFile = () => {
    const json = onExportDevJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'wallace_creek_defaults.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setSavedJson(true);
    window.setTimeout(() => setSavedJson(false), 2400);
  };

  void teeInnerTurf;
  void onUpdateTeeInnerTurf;
  void DEFAULT_TEE_INNER_TURF;
  const activeMown = turfZone === 'green' ? greenTurf : teeOuterTurf;
  const activeMownDefault = turfZone === 'green' ? DEFAULT_GREEN_TURF : DEFAULT_TEE_OUTER_TURF;
  const updateActiveMown = turfZone === 'green' ? onUpdateGreenTurf : onUpdateTeeOuterTurf;
  const activeZoneLabel = turfZone === 'green' ? 'PUTTING GREEN' : 'TEE BOX';

  // Fast-path: when Dev Zone is closed AND top pill is hidden (active mobile landscape play!),
  // bail out immediately with ZERO work so 60Hz swing updates never pay DevZone reconciliation overhead!
  if (!open && hideTopPill) {
    return null;
  }

  const filteredMaterials = open
    ? objCat === 'All'
      ? sceneMaterials
      : sceneMaterials.filter((m) => m.category === objCat)
    : [];
  const selectedMat =
    open && selectedMaterialId ? (sceneMaterials.find((m) => m.id === selectedMaterialId) ?? null) : null;

  const anyPostOn =
    postProcess.fogEnabled ||
    postProcess.bloomEnabled ||
    postProcess.lensFlareEnabled ||
    postProcess.vignetteEnabled ||
    postProcess.chromaticEnabled ||
    postProcess.grainEnabled ||
    postProcess.sharpenEnabled ||
    postProcess.pixelArtEnabled;

  return (
    <>
      {/* Always-accessible top-center FPS + DEV ZONE Pill (hidden during live mobile landscape play for zero clutter!) */}
      {!hideTopPill && (
        <div className="fixed top-1.5 sm:top-2 left-1/2 -translate-x-1/2 z-50 pointer-events-auto select-none flex items-center gap-1.5 sm:gap-2 whitespace-nowrap">
          <div
            className="arcade-pill w-[72px] sm:w-[92px] justify-center py-0.5 sm:py-1 rounded-full flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-black tracking-wider arcade-text-shadow tabular-nums whitespace-nowrap"
            title="Live Real-Time Frame Rate"
          >
            <span
              className={`w-2 h-2 sm:w-2.5 sm:h-2.5 rounded-full shrink-0 ${
                fps >= 90 ? 'bg-lime-400' : fps >= 55 ? 'bg-yellow-300' : 'bg-rose-400'
              }`}
            />
            <span className={fps >= 90 ? 'text-lime-300' : fps >= 55 ? 'text-yellow-300' : 'text-rose-300'}>
              {fps} FPS
            </span>
          </div>

          <button
            onClick={() => {
              golfAudio.playUiClick(open ? 480 : 660);
              if (open) handleClose();
              else setOpen(true);
            }}
            className={`px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-full flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-black tracking-wider text-white arcade-text-shadow cursor-pointer transition whitespace-nowrap ${
              open ? 'arcade-btn-gold' : 'arcade-pill hover:brightness-110'
            }`}
            title="Open Dev Zone Studio — Sky, Post-FX, Turf/Rough/Banks, Objects & Camera"
          >
            <Sliders className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
            <span className="sm:hidden">DEV</span>
            <span className="hidden sm:inline">DEV ZONE</span>
          </button>
        </div>
      )}

      {/* Active 3D Pick Mode Banner when Dev Mode Object Selection is armed */}
      {open && objectPickMode && (
        <div className="fixed top-11 left-1/2 -translate-x-1/2 z-40 pointer-events-none px-3.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-black tracking-wide shadow-lg border-2 border-slate-900">
          CLICK ANY 3D TREE, ROCK OR OBJECT TO EDIT ITS MATERIAL
        </div>
      )}

      {/* Collapsible Draggable Floating Live Dev Zone Panel (Enlarged High-Readability Studio) */}
      {open && (
        <div
          ref={panelRef}
          onPointerDown={(e) => e.stopPropagation()}
          className={`pixel-panel-shell dev-zone-readable fixed z-50 pointer-events-auto w-[min(95vw,530px)] max-h-[86dvh] overflow-y-auto rounded-3xl p-4 sm:p-5 text-white shadow-2xl ${
            panelPos ? '' : 'top-12 sm:top-14 left-2 sm:left-4'
          }`}
          style={{
            ...(panelPos ? { left: `${panelPos.x}px`, top: `${panelPos.y}px` } : {}),
            background: 'linear-gradient(180deg, rgba(24,48,104,0.95) 0%, rgba(13,26,62,0.98) 100%)',
            border: '2.5px solid #9cc8ff',
            boxShadow: '0 0 0 2.5px #0f1f47, 0 18px 40px rgba(0,0,0,0.65)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div
            onPointerDown={handleHeaderPointerDown}
            onDoubleClick={() => setPanelPos(null)}
            className={`flex items-center justify-between gap-2 mb-3 pb-2 -mx-1 px-2 rounded-xl select-none touch-none ${
              isDragging ? 'cursor-grabbing bg-sky-400/15' : 'cursor-grab hover:bg-white/5'
            }`}
            title="Drag to move Dev Zone Studio (double-click to reset position)"
          >
            <div className="flex items-center gap-2 min-w-0">
              <GripHorizontal className="w-5 h-5 text-sky-300/85 shrink-0" />
              <Sun className="w-5 h-5 text-yellow-300 shrink-0" />
              <span className="text-base sm:text-lg font-black tracking-wider text-yellow-300 arcade-text-shadow truncate">
                DEV ZONE STUDIO
              </span>
            </div>
            <div
              className="flex items-center gap-1.5 shrink-0"
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <button
                onClick={handleSaveJsonFile}
                className={`px-3 py-1.5 rounded-full text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                  savedJson ? 'bg-emerald-400 text-slate-950' : 'bg-lime-500 hover:bg-lime-400 text-slate-950'
                }`}
                title="Download all Dev Zone tweaks as wallace_creek_defaults.json to save as permanent defaults"
              >
                {savedJson ? <Check className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
                {savedJson ? 'SAVED!' : 'SAVE .JSON'}
              </button>
              <button
                onClick={() => void handleCopyJson()}
                className={`px-3 py-1.5 rounded-full text-xs font-black flex items-center gap-1.5 cursor-pointer transition ${
                  copiedJson ? 'bg-emerald-400 text-slate-950' : 'bg-sky-600 hover:bg-sky-500 text-white'
                }`}
                title="Copy all Dev Zone settings as JSON to clipboard"
              >
                {copiedJson ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedJson ? 'COPIED!' : 'COPY'}
              </button>
              <button
                onClick={handleClose}
                className="p-1.5 rounded-full bg-slate-900/75 hover:bg-slate-800 text-white cursor-pointer"
                title="Close Dev Zone"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* 6-Tab Switcher: SKY | FX | TURF | OBJ | PLYR | CAM */}
          <div className="grid grid-cols-6 gap-1.5 mb-3.5">
            <button
              onClick={() => setTab('sky')}
              className={`py-2 px-1 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'sky' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <Sun className="w-3.5 h-3.5 shrink-0" />
              SKY
            </button>
            <button
              onClick={() => setTab('post')}
              className={`py-2 px-1 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'post' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              FX{anyPostOn ? '●' : ''}
            </button>
            <button
              onClick={() => setTab('turf')}
              className={`py-2 px-1 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'turf' ? 'arcade-btn-green' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <Leaf className="w-3.5 h-3.5 shrink-0" />
              TURF
            </button>
            <button
              onClick={() => setTab('obj')}
              className={`py-2 px-1 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'obj' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <Box className="w-3.5 h-3.5 shrink-0" />
              OBJ
            </button>
            <button
              onClick={() => setTab('player')}
              className={`py-2 px-1 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'player' ? 'arcade-btn-red' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              PLYR
            </button>
            <button
              onClick={() => setTab('cam')}
              className={`py-2 px-1 rounded-xl text-xs font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'cam' ? 'arcade-btn-blue' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <Camera className="w-3.5 h-3.5 shrink-0" />
              CAM
            </button>
          </div>

          {/* ==================== SKY & SUN TAB ==================== */}
          {tab === 'sky' && (
            <>
              <div className="mb-3">
                <div className="text-[10px] font-black tracking-widest text-sky-200 uppercase mb-1.5">
                  2K TIME-OF-DAY HDRI PRESETS (AUTO-DRIFT LOOP)
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {TIME_OF_DAY_PRESETS.map((preset) => {
                    const active = lighting.hdriPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        onClick={() => onApplyPreset(preset.id)}
                        className={`px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                          active
                            ? 'arcade-btn-gold text-white'
                            : 'arcade-pill text-sky-100 opacity-90 hover:opacity-100'
                        }`}
                      >
                        <div className="text-[11px] font-black leading-tight arcade-text-shadow">
                          {preset.label.replace(' (2K)', '').replace(' (4K)', '')}
                        </div>
                        <div className="text-[9px] font-bold text-yellow-100/90 mt-0.5 flex justify-between">
                          <span>{preset.clockLabel}</span>
                          <span>{preset.id === 'anime_sky' ? '4K' : '2K HDRI'}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 text-[11px] font-bold">
                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span className="flex items-center gap-1 text-yellow-300">
                      <Clock className="w-3.5 h-3.5" />
                      Time of Day (Solar Arc)
                    </span>
                    <span className="text-white font-black">{formatClock(lighting.timeOfDayHour)}</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={19}
                    step={0.1}
                    value={lighting.timeOfDayHour}
                    onChange={(e) => onUpdateLighting({ timeOfDayHour: Number(e.target.value) })}
                    className="w-full accent-yellow-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span className="text-cyan-200">Linked Sun + HDRI Rotation</span>
                    <span className="text-white font-black">{Math.round(lighting.sunAzimuthDeg)}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={359}
                    step={1}
                    value={lighting.sunAzimuthDeg}
                    onChange={(e) => onUpdateLighting({ sunAzimuthDeg: Number(e.target.value) })}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Sun Elevation Override</span>
                    <span>{Math.round(lighting.sunElevationDeg)}°</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={78}
                    step={1}
                    value={lighting.sunElevationDeg}
                    onChange={(e) => onUpdateLighting({ sunElevationDeg: Number(e.target.value) })}
                    className="w-full accent-yellow-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Sun Key Intensity</span>
                    <span>{lighting.sunIntensity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.8}
                    max={5.5}
                    step={0.05}
                    value={lighting.sunIntensity}
                    onChange={(e) => onUpdateLighting({ sunIntensity: Number(e.target.value) })}
                    className="w-full accent-yellow-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>HDRI Environment IBL</span>
                    <span>{lighting.hdriIntensity.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1.8}
                    step={0.05}
                    value={lighting.hdriIntensity}
                    onChange={(e) => onUpdateLighting({ hdriIntensity: Number(e.target.value) })}
                    className="w-full accent-yellow-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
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
                    className="w-full accent-yellow-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span className="text-sky-200">HDRI Cloud Scale (UV Zoom)</span>
                    <span>{Math.round((1 / Math.max(0.4, lighting.skyCloudScale)) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.45}
                    max={1.0}
                    step={0.02}
                    value={lighting.skyCloudScale}
                    onChange={(e) => onUpdateLighting({ skyCloudScale: Number(e.target.value) })}
                    className="w-full accent-sky-300 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span className="text-sky-200">HDRI Sky Vertical Shift</span>
                    <span>{lighting.skyVerticalOffset >= 0 ? `+${Math.round(lighting.skyVerticalOffset * 100)}%` : `${Math.round(lighting.skyVerticalOffset * 100)}%`}</span>
                  </div>
                  <input
                    type="range"
                    min={-0.2}
                    max={0.32}
                    step={0.01}
                    value={lighting.skyVerticalOffset}
                    onChange={(e) => onUpdateLighting({ skyVerticalOffset: Number(e.target.value) })}
                    className="w-full accent-sky-300 cursor-pointer"
                  />
                </label>
              </div>

              <div className="mt-3 bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 text-[11px] font-bold space-y-2">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-cyan-300 font-black">
                    <Wind className="w-3.5 h-3.5" />
                    LIVE WIND
                  </span>
                  <button
                    onClick={() => onUpdateWind(0, windDirDeg)}
                    className="px-2 py-0.5 rounded-full bg-sky-700 hover:bg-sky-600 text-[10px] font-black cursor-pointer"
                  >
                    CALM
                  </button>
                </div>
                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Speed</span>
                    <span>{windSpeedMs.toFixed(1)} m/s</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={0.2}
                    value={windSpeedMs}
                    onChange={(e) => onUpdateWind(Number(e.target.value), windDirDeg)}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </label>
                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Direction</span>
                    <span>{Math.round(windDirDeg)}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={359}
                    value={windDirDeg}
                    onChange={(e) => onUpdateWind(windSpeedMs, Number(e.target.value))}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </label>
              </div>
            </>
          )}

          {/* ==================== POST FX TAB ==================== */}
          {tab === 'post' && (
            <div className="space-y-2.5 text-[11px] font-bold">
              <div className="flex items-center justify-between px-1 gap-1.5">
                <span className="text-[10px] font-black tracking-widest text-sky-200 uppercase">
                  POST-PROCESSING
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() =>
                      onUpdatePostProcess({
                        fogEnabled: true,
                        fogDensity: 0.0046,
                        bloomEnabled: true,
                        bloomWeight: 0.58,
                        bloomThreshold: 0.46,
                        bloomKernel: 76,
                        lensFlareEnabled: true,
                        lensFlareIntensity: 1.15,
                        vignetteEnabled: true,
                        vignetteWeight: 3.4,
                      })
                    }
                    className="px-2 py-0.5 rounded-full bg-amber-600/90 hover:bg-amber-500 text-[10px] font-black cursor-pointer"
                  >
                    CINEMATIC
                  </button>
                  <button
                    onClick={() => onUpdatePostProcess({ ...DEFAULT_POST_PROCESS })}
                    className="px-2 py-0.5 rounded-full bg-rose-700/85 hover:bg-rose-600 text-[10px] font-black cursor-pointer"
                  >
                    ALL OFF
                  </button>
                </div>
              </div>

              {/* Fog */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-sky-200">Atmospheric Alpine Fog</span>
                  <button
                    onClick={() => onUpdatePostProcess({ fogEnabled: !postProcess.fogEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.fogEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.fogEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.fogEnabled && (
                  <>
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Fog Density</span>
                        <span>{(postProcess.fogDensity * 1000).toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.0005}
                        max={0.016}
                        step={0.0002}
                        value={postProcess.fogDensity}
                        onChange={(e) => onUpdatePostProcess({ fogDensity: Number(e.target.value) })}
                        className="w-full accent-sky-400 cursor-pointer"
                      />
                    </label>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[10px] text-sky-100/90">Sky-Synced Mist Color</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => onUpdatePostProcess({ fogUseAutoColor: !postProcess.fogUseAutoColor })}
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-black cursor-pointer ${
                            postProcess.fogUseAutoColor ? 'bg-sky-600 text-white' : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {postProcess.fogUseAutoColor ? 'AUTO' : 'CUSTOM'}
                        </button>
                        {!postProcess.fogUseAutoColor && (
                          <label
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-lg bg-slate-800 border border-white/30 cursor-pointer"
                          >
                            <input
                              type="color"
                              value={postProcess.fogTintHex}
                              onInput={(e) => onUpdatePostProcess({ fogTintHex: (e.target as HTMLInputElement).value })}
                              onChange={(e) => onUpdatePostProcess({ fogTintHex: e.target.value })}
                              onPointerDown={(e) => e.stopPropagation()}
                              className="w-6 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                            />
                            <span className="text-[9px] font-mono uppercase">{postProcess.fogTintHex}</span>
                          </label>
                        )}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Bloom */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-yellow-300">HDR Glow Bloom</span>
                  <button
                    onClick={() => onUpdatePostProcess({ bloomEnabled: !postProcess.bloomEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.bloomEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.bloomEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.bloomEnabled && (
                  <>
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Bloom Weight</span>
                        <span>{postProcess.bloomWeight.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1.6}
                        step={0.05}
                        value={postProcess.bloomWeight}
                        onChange={(e) => onUpdatePostProcess({ bloomWeight: Number(e.target.value) })}
                        className="w-full accent-yellow-400 cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Bloom Threshold</span>
                        <span>{postProcess.bloomThreshold.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={0.9}
                        step={0.02}
                        value={postProcess.bloomThreshold}
                        onChange={(e) => onUpdatePostProcess({ bloomThreshold: Number(e.target.value) })}
                        className="w-full accent-yellow-400 cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Bloom Kernel</span>
                        <span>{Math.round(postProcess.bloomKernel)}px</span>
                      </div>
                      <input
                        type="range"
                        min={24}
                        max={128}
                        step={4}
                        value={postProcess.bloomKernel}
                        onChange={(e) => onUpdatePostProcess({ bloomKernel: Number(e.target.value) })}
                        className="w-full accent-yellow-400 cursor-pointer"
                      />
                    </label>
                  </>
                )}
              </div>

              {/* Sun Lens Flare */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-amber-300">Sun Lens Flare & Corona</span>
                  <button
                    onClick={() => onUpdatePostProcess({ lensFlareEnabled: !postProcess.lensFlareEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.lensFlareEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.lensFlareEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.lensFlareEnabled && (
                  <>
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Flare & Corona Scale</span>
                        <span>{postProcess.lensFlareIntensity.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={2.2}
                        step={0.05}
                        value={postProcess.lensFlareIntensity}
                        onChange={(e) => onUpdatePostProcess({ lensFlareIntensity: Number(e.target.value) })}
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </label>
                    <div className="flex items-center justify-between gap-2 text-[9.5px] text-amber-100/85">
                      <span>Synced to Sun ({Math.round(lighting.sunAzimuthDeg)}° / {Math.round(lighting.sunElevationDeg)}°)</span>
                      <button
                        onClick={() => onUpdateLighting({ sunAzimuthDeg: 196, sunElevationDeg: 21 })}
                        className="px-2 py-0.5 rounded-full bg-amber-700/80 hover:bg-amber-600 text-white font-black cursor-pointer shrink-0"
                      >
                        FRAME SUN
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Vignette, Chromatic, Grain, Sharpen */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-slate-950/45 rounded-2xl p-2.5 border border-sky-300/30 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-purple-200 text-[10px]">Vignette</span>
                    <button
                      onClick={() => onUpdatePostProcess({ vignetteEnabled: !postProcess.vignetteEnabled })}
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black cursor-pointer ${
                        postProcess.vignetteEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {postProcess.vignetteEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  {postProcess.vignetteEnabled && (
                    <input
                      type="range"
                      min={0.5}
                      max={12.0}
                      step={0.2}
                      value={postProcess.vignetteWeight}
                      onChange={(e) => onUpdatePostProcess({ vignetteWeight: Number(e.target.value) })}
                      className="w-full accent-purple-400 cursor-pointer"
                    />
                  )}
                </div>

                <div className="bg-slate-950/45 rounded-2xl p-2.5 border border-sky-300/30 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-cyan-200 text-[10px]">Chromatic</span>
                    <button
                      onClick={() => onUpdatePostProcess({ chromaticEnabled: !postProcess.chromaticEnabled })}
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black cursor-pointer ${
                        postProcess.chromaticEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {postProcess.chromaticEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  {postProcess.chromaticEnabled && (
                    <input
                      type="range"
                      min={10}
                      max={250}
                      step={5}
                      value={postProcess.chromaticAmount}
                      onChange={(e) => onUpdatePostProcess({ chromaticAmount: Number(e.target.value) })}
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  )}
                </div>

                <div className="bg-slate-950/45 rounded-2xl p-2.5 border border-sky-300/30 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-200 text-[10px]">Film Grain</span>
                    <button
                      onClick={() => onUpdatePostProcess({ grainEnabled: !postProcess.grainEnabled })}
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black cursor-pointer ${
                        postProcess.grainEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {postProcess.grainEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  {postProcess.grainEnabled && (
                    <input
                      type="range"
                      min={4}
                      max={65}
                      step={1}
                      value={postProcess.grainIntensity}
                      onChange={(e) => onUpdatePostProcess({ grainIntensity: Number(e.target.value) })}
                      className="w-full accent-slate-300 cursor-pointer"
                    />
                  )}
                </div>

                <div className="bg-slate-950/45 rounded-2xl p-2.5 border border-sky-300/30 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-emerald-300 text-[10px]">Sharpen</span>
                    <button
                      onClick={() => onUpdatePostProcess({ sharpenEnabled: !postProcess.sharpenEnabled })}
                      className={`px-2 py-0.5 rounded-full text-[9px] font-black cursor-pointer ${
                        postProcess.sharpenEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {postProcess.sharpenEnabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  {postProcess.sharpenEnabled && (
                    <input
                      type="range"
                      min={0.1}
                      max={2.0}
                      step={0.05}
                      value={postProcess.sharpenAmount}
                      onChange={(e) => onUpdatePostProcess({ sharpenAmount: Number(e.target.value) })}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  )}
                </div>
              </div>

              {/* Real-Time SSAO Ambient Occlusion (Optional Desktop Boost — Contact Shadows Always Active!) */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-amber-200">SSAO Ambient Occlusion (Desktop)</span>
                  <button
                    onClick={() => onUpdatePostProcess({ ssaoEnabled: !postProcess.ssaoEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.ssaoEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.ssaoEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.ssaoEnabled && (
                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>AO Crevice Strength</span>
                      <span>{postProcess.ssaoStrength.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={2.2}
                      step={0.05}
                      value={postProcess.ssaoStrength}
                      onChange={(e) => onUpdatePostProcess({ ssaoStrength: Number(e.target.value) })}
                      className="w-full accent-amber-300 cursor-pointer"
                    />
                  </label>
                )}
              </div>

              {/* Pixel Art Mode */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-fuchsia-300/40 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-fuchsia-300">Pixel Art Mode (World + UI)</span>
                  <button
                    onClick={() => onUpdatePostProcess({ pixelArtEnabled: !postProcess.pixelArtEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.pixelArtEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.pixelArtEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.pixelArtEnabled && (
                  <>
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Pixel Block Size</span>
                        <span>{postProcess.pixelArtSize} px</span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={6}
                        step={0.5}
                        value={postProcess.pixelArtSize}
                        onChange={(e) => onUpdatePostProcess({ pixelArtSize: Number(e.target.value) })}
                        className="w-full accent-fuchsia-400 cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Color Palette Steps</span>
                        <span>{Math.round(postProcess.pixelArtPaletteSteps)}</span>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={32}
                        step={1}
                        value={postProcess.pixelArtPaletteSteps}
                        onChange={(e) => onUpdatePostProcess({ pixelArtPaletteSteps: Number(e.target.value) })}
                        className="w-full accent-fuchsia-400 cursor-pointer"
                      />
                    </label>
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Detail Ink Outline</span>
                        <span>{Math.round(postProcess.pixelArtOutline * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.04}
                        value={postProcess.pixelArtOutline}
                        onChange={(e) => onUpdatePostProcess({ pixelArtOutline: Number(e.target.value) })}
                        className="w-full accent-fuchsia-400 cursor-pointer"
                      />
                    </label>
                  </>
                )}
              </div>
            </div>
          )}

          {/* ==================== TURF, ROUGH & CREEK BANK STUDIO TAB ==================== */}
          {tab === 'turf' && (
            <div className="space-y-3 text-[11px] font-bold">
              <button
                onClick={onToggleGreenInspect}
                className={`w-full py-2 px-3 rounded-xl text-[11px] font-black flex items-center justify-center gap-2 cursor-pointer text-white arcade-text-shadow ${
                  cameraMode === 'green_inspect' ? 'arcade-btn-gold' : 'arcade-btn-green'
                }`}
              >
                <Eye className="w-4 h-4" />
                {cameraMode === 'green_inspect' ? 'BACK TO SHOT VIEW' : 'INSPECT GREEN, BANK & WATER'}
              </button>

              {/* 7-Zone Parametric Surface Selector (Unified Tee Box — no separate Inner Tee!) */}
              <div className="grid grid-cols-4 gap-1">
                {(
                  [
                    { id: 'green', label: 'GREEN' },
                    { id: 'tee_outer', label: 'TEE BOX' },
                    { id: 'fringe', label: 'FRINGE' },
                    { id: 'rough', label: 'ROUGH' },
                    { id: 'bank', label: 'BANK' },
                    { id: 'bunker', label: 'BUNKER' },
                    { id: 'bunker_fringe', label: 'BNK LIP' },
                  ] as const
                ).map((z) => (
                  <button
                    key={z.id}
                    onClick={() => setTurfZone(z.id)}
                    className={`py-1.5 rounded-xl text-[9.5px] font-black cursor-pointer transition ${
                      turfZone === z.id
                        ? 'bg-lime-400 text-slate-950 shadow'
                        : 'bg-slate-800/85 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              {(turfZone === 'green' || turfZone === 'tee_outer') && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[10px] font-black tracking-widest text-lime-300 uppercase">
                        PARAMETRIC MOWN · {activeZoneLabel}
                      </span>
                      <button
                        onClick={() => updateActiveMown({ ...activeMownDefault })}
                        className="px-2 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                      >
                        RESET
                      </button>
                    </div>
                    {turfZone === 'green' && (
                      <div className="grid grid-cols-2 gap-1.5">
                        {GREEN_TURF_PRESETS.map((p) => (
                          <button
                            key={p.id}
                            onClick={() => onUpdateGreenTurf({ ...p.settings })}
                            className="arcade-pill px-2.5 py-1.5 rounded-xl text-[10.5px] font-black text-lime-100 hover:brightness-115 cursor-pointer text-left arcade-text-shadow"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-950/45 rounded-2xl p-3 border border-lime-300/30 space-y-2.5">
                    <div className="grid grid-cols-4 gap-1">
                      {MOW_PATTERNS.map((pat) => (
                        <button
                          key={pat.id}
                          onClick={() => updateActiveMown({ pattern: pat.id })}
                          className={`py-1 rounded-lg text-[10px] font-black cursor-pointer transition ${
                            activeMown.pattern === pat.id
                              ? 'bg-lime-500 text-slate-950'
                              : 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                          }`}
                        >
                          {pat.label}
                        </button>
                      ))}
                    </div>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Stripe Width</span>
                        <span>{activeMown.stripeWidthM.toFixed(2)} m</span>
                      </div>
                      <input
                        type="range"
                        min={0.6}
                        max={4.0}
                        step={0.05}
                        value={activeMown.stripeWidthM}
                        onChange={(e) => updateActiveMown({ stripeWidthM: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Mow Angle</span>
                        <span>{Math.round(activeMown.mowAngleDeg)}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={180}
                        step={1}
                        value={activeMown.mowAngleDeg}
                        onChange={(e) => updateActiveMown({ mowAngleDeg: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Stripe Contrast</span>
                        <span>{Math.round(activeMown.stripeContrast * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={activeMown.stripeContrast}
                        onChange={(e) => updateActiveMown({ stripeContrast: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Cross-Cut Blend</span>
                        <span>{Math.round(activeMown.crossCutBlend * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={activeMown.crossCutBlend}
                        onChange={(e) => updateActiveMown({ crossCutBlend: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Edge Feather Softness</span>
                        <span>{activeMown.edgeSoftness.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.02}
                        max={0.28}
                        step={0.01}
                        value={activeMown.edgeSoftness}
                        onChange={(e) => updateActiveMown({ edgeSoftness: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Fine Blade Micro-Grain</span>
                        <span>{Math.round(activeMown.bladeGrain * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={activeMown.bladeGrain}
                        onChange={(e) => updateActiveMown({ bladeGrain: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Mower-Lay Sheen (Normal)</span>
                        <span>{Math.round(activeMown.sheenNormalStrength * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={activeMown.sheenNormalStrength}
                        onChange={(e) => updateActiveMown({ sheenNormalStrength: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Surface Roughness (Matte)</span>
                        <span>{activeMown.roughness.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.75}
                        max={1.0}
                        step={0.01}
                        value={activeMown.roughness}
                        onChange={(e) => updateActiveMown({ roughness: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <label
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-800/90 border border-white/30 cursor-pointer flex-1 justify-between"
                      >
                        <span className="text-[10px] font-black">Light</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-mono uppercase text-lime-200">{activeMown.lightHex}</span>
                          <input
                            type="color"
                            value={activeMown.lightHex}
                            onInput={(e) => updateActiveMown({ lightHex: (e.target as HTMLInputElement).value })}
                            onChange={(e) => updateActiveMown({ lightHex: e.target.value })}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                        </div>
                      </label>
                      <label
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-800/90 border border-white/30 cursor-pointer flex-1 justify-between"
                      >
                        <span className="text-[10px] font-black">Dark</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[9px] font-mono uppercase text-emerald-200">{activeMown.darkHex}</span>
                          <input
                            type="color"
                            value={activeMown.darkHex}
                            onInput={(e) => updateActiveMown({ darkHex: (e.target as HTMLInputElement).value })}
                            onChange={(e) => updateActiveMown({ darkHex: e.target.value })}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                        </div>
                      </label>
                    </div>
                  </div>
                </>
              )}

              {turfZone === 'fringe' && (
                <div className="bg-slate-950/45 rounded-2xl p-3 border border-emerald-300/35 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black tracking-widest text-emerald-300 uppercase">
                      FRINGE SHORT GRASS PBR (1K)
                    </span>
                    <button
                      onClick={() => onUpdateFringeTurf({ ...DEFAULT_FRINGE_TURF })}
                      className="px-2 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                    >
                      RESET
                    </button>
                  </div>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Grass Blade Scale</span>
                      <span>{fringeTurf.tileMeters.toFixed(2)} m</span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={3.5}
                      step={0.05}
                      value={fringeTurf.tileMeters}
                      onChange={(e) => onUpdateFringeTurf({ tileMeters: Number(e.target.value) })}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Normal Depth</span>
                      <span>{fringeTurf.normalStrength.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.0}
                      step={0.05}
                      value={fringeTurf.normalStrength}
                      onChange={(e) => onUpdateFringeTurf({ normalStrength: Number(e.target.value) })}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Fringe Roughness (Matte)</span>
                      <span>{fringeTurf.roughness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.75}
                      max={1.0}
                      step={0.01}
                      value={fringeTurf.roughness}
                      onChange={(e) => onUpdateFringeTurf({ roughness: Number(e.target.value) })}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Blade Crevice AO</span>
                      <span>{Math.round(fringeTurf.aoStrength * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.0}
                      step={0.02}
                      value={fringeTurf.aoStrength}
                      onChange={(e) => onUpdateFringeTurf({ aoStrength: Number(e.target.value) })}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </label>

                  <div className="flex items-center justify-between pt-0.5">
                    <span className="text-[10px] font-black">Collar Tint</span>
                    <label
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-800/90 border border-white/30 cursor-pointer"
                    >
                      <span className="text-[9px] font-mono uppercase text-emerald-200">{fringeTurf.tintHex}</span>
                      <input
                        type="color"
                        value={fringeTurf.tintHex}
                        onInput={(e) => onUpdateFringeTurf({ tintHex: (e.target as HTMLInputElement).value })}
                        onChange={(e) => onUpdateFringeTurf({ tintHex: e.target.value })}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="w-7 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* STYLIZED THICK ROUGH GRASS PBR + PRESETS */}
              {turfZone === 'rough' && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black tracking-widest text-lime-300 uppercase">
                      STYLIZED THICK ROUGH GRASS PRESETS
                    </span>
                    <button
                      onClick={() => onUpdateRoughGrass({ ...DEFAULT_ROUGH_GRASS })}
                      className="px-2 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                    >
                      RESET
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {ROUGH_GRASS_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => onUpdateRoughGrass({ ...p.settings })}
                        className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-black cursor-pointer text-left arcade-text-shadow ${
                          roughGrass.style === p.id ? 'arcade-btn-green text-white' : 'arcade-pill text-lime-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="bg-slate-950/45 rounded-2xl p-3 border border-lime-300/35 space-y-2.5">
                    {/* Optional Manicured Mown Rough Pattern Toggle + Controls */}
                    <div className="bg-slate-900/60 rounded-xl p-2.5 border border-lime-300/25 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-lime-200 text-[10.5px]">Mown Rough Stripes</span>
                        <button
                          onClick={() => onUpdateRoughGrass({ mownEnabled: !roughGrass.mownEnabled })}
                          className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                            roughGrass.mownEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {roughGrass.mownEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>
                      {roughGrass.mownEnabled && (
                        <>
                          <div className="grid grid-cols-4 gap-1">
                            {MOW_PATTERNS.map((pat) => (
                              <button
                                key={pat.id}
                                onClick={() => onUpdateRoughGrass({ mownPattern: pat.id })}
                                className={`py-1 rounded-lg text-[9.5px] font-black cursor-pointer transition ${
                                  roughGrass.mownPattern === pat.id
                                    ? 'bg-lime-500 text-slate-950'
                                    : 'bg-slate-800/80 text-slate-200 hover:bg-slate-700'
                                }`}
                              >
                                {pat.label}
                              </button>
                            ))}
                          </div>
                          <label className="block">
                            <div className="flex justify-between mb-0.5">
                              <span>Mow Stripe Width</span>
                              <span>{roughGrass.mownStripeWidthM.toFixed(2)} m</span>
                            </div>
                            <input
                              type="range"
                              min={1.0}
                              max={6.0}
                              step={0.1}
                              value={roughGrass.mownStripeWidthM}
                              onChange={(e) => onUpdateRoughGrass({ mownStripeWidthM: Number(e.target.value) })}
                              className="w-full accent-lime-400 cursor-pointer"
                            />
                          </label>
                          <label className="block">
                            <div className="flex justify-between mb-0.5">
                              <span>Mow Angle</span>
                              <span>{Math.round(roughGrass.mownAngleDeg)}°</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={180}
                              step={1}
                              value={roughGrass.mownAngleDeg}
                              onChange={(e) => onUpdateRoughGrass({ mownAngleDeg: Number(e.target.value) })}
                              className="w-full accent-lime-400 cursor-pointer"
                            />
                          </label>
                          <label className="block">
                            <div className="flex justify-between mb-0.5">
                              <span>Mow Contrast</span>
                              <span>{Math.round(roughGrass.mownContrast * 100)}%</span>
                            </div>
                            <input
                              type="range"
                              min={0.1}
                              max={1.0}
                              step={0.02}
                              value={roughGrass.mownContrast}
                              onChange={(e) => onUpdateRoughGrass({ mownContrast: Number(e.target.value) })}
                              className="w-full accent-lime-400 cursor-pointer"
                            />
                          </label>
                        </>
                      )}
                    </div>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Grass Tuft Scale</span>
                        <span>{roughGrass.tuftScaleM.toFixed(2)} m</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={2.2}
                        step={0.05}
                        value={roughGrass.tuftScaleM}
                        onChange={(e) => onUpdateRoughGrass({ tuftScaleM: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Blade Density</span>
                        <span>{Math.round(roughGrass.bladeDensity * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={roughGrass.bladeDensity}
                        onChange={(e) => onUpdateRoughGrass({ bladeDensity: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Thickness / Grass Depth</span>
                        <span>{Math.round(roughGrass.thicknessDepth * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={roughGrass.thicknessDepth}
                        onChange={(e) => onUpdateRoughGrass({ thicknessDepth: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Meadow Patch Variation</span>
                        <span>{Math.round(roughGrass.patchVariation * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={roughGrass.patchVariation}
                        onChange={(e) => onUpdateRoughGrass({ patchVariation: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Roughness (Matte)</span>
                        <span>{roughGrass.roughness.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.8}
                        max={1.0}
                        step={0.01}
                        value={roughGrass.roughness}
                        onChange={(e) => onUpdateRoughGrass({ roughness: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(
                        [
                          { key: 'tipHex', label: 'Tips' },
                          { key: 'baseHex', label: 'Base' },
                          { key: 'accentHex', label: 'Wild' },
                        ] as const
                      ).map((c) => (
                        <label
                          key={c.key}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="flex flex-col items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                        >
                          <span className="text-[9.5px] font-black">{c.label}</span>
                          <input
                            type="color"
                            value={roughGrass[c.key]}
                            onInput={(e) => onUpdateRoughGrass({ [c.key]: (e.target as HTMLInputElement).value })}
                            onChange={(e) => onUpdateRoughGrass({ [c.key]: e.target.value })}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="w-full h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* PARAMETRIC STYLIZED CREEK BANK PBR + PRESETS */}
              {turfZone === 'bank' && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black tracking-widest text-amber-300 uppercase">
                      PARAMETRIC CREEK BANK PBR PRESETS
                    </span>
                    <button
                      onClick={() => onUpdateBankMaterial({ ...DEFAULT_BANK_MATERIAL })}
                      className="px-2 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                    >
                      RESET
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {BANK_MATERIAL_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => onUpdateBankMaterial({ ...p.settings })}
                        className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-black cursor-pointer text-left arcade-text-shadow ${
                          bankMaterial.style === p.id ? 'arcade-btn-gold text-white' : 'arcade-pill text-amber-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="bg-slate-950/45 rounded-2xl p-3 border border-amber-300/35 space-y-2.5">
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Strata / Pebble Scale</span>
                        <span>{bankMaterial.strataScale.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={4.0}
                        step={0.05}
                        value={bankMaterial.strataScale}
                        onChange={(e) => onUpdateBankMaterial({ strataScale: Number(e.target.value) })}
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Soil & Pebble Grain</span>
                        <span>{Math.round(bankMaterial.grainDetail * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bankMaterial.grainDetail}
                        onChange={(e) => onUpdateBankMaterial({ grainDetail: Number(e.target.value) })}
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Wet Shoreline Height</span>
                        <span>{bankMaterial.wetlineHeightM.toFixed(2)} m</span>
                      </div>
                      <input
                        type="range"
                        min={0.15}
                        max={1.8}
                        step={0.05}
                        value={bankMaterial.wetlineHeightM}
                        onChange={(e) => onUpdateBankMaterial({ wetlineHeightM: Number(e.target.value) })}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Wet Waterline Darken</span>
                        <span>{Math.round(bankMaterial.wetnessDarken * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bankMaterial.wetnessDarken}
                        onChange={(e) => onUpdateBankMaterial({ wetnessDarken: Number(e.target.value) })}
                        className="w-full accent-cyan-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Top Moss / Grass Lip</span>
                        <span>{Math.round(bankMaterial.mossBlend * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bankMaterial.mossBlend}
                        onChange={(e) => onUpdateBankMaterial({ mossBlend: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Earth Roughness</span>
                        <span>{bankMaterial.roughness.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.7}
                        max={1.0}
                        step={0.01}
                        value={bankMaterial.roughness}
                        onChange={(e) => onUpdateBankMaterial({ roughness: Number(e.target.value) })}
                        className="w-full accent-amber-400 cursor-pointer"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(
                        [
                          { key: 'topHex', label: 'Upper Clay' },
                          { key: 'deepHex', label: 'Deep Soil' },
                          { key: 'mossHex', label: 'Moss Lip' },
                        ] as const
                      ).map((c) => (
                        <label
                          key={c.key}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="flex flex-col items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                        >
                          <span className="text-[9.5px] font-black">{c.label}</span>
                          <input
                            type="color"
                            value={bankMaterial[c.key]}
                            onInput={(e) => onUpdateBankMaterial({ [c.key]: (e.target as HTMLInputElement).value })}
                            onChange={(e) => onUpdateBankMaterial({ [c.key]: e.target.value })}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="w-full h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* PARAMETRIC STYLIZED BUNKER SAND PBR + PRESETS */}
              {turfZone === 'bunker' && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black tracking-widest text-yellow-200 uppercase">
                      STYLIZED BUNKER SAND PBR PRESETS
                    </span>
                    <button
                      onClick={() => onUpdateBunkerSand({ ...DEFAULT_BUNKER_SAND })}
                      className="px-2 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                    >
                      RESET
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {BUNKER_SAND_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => onUpdateBunkerSand({ ...p.settings })}
                        className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-black cursor-pointer text-left arcade-text-shadow ${
                          bunkerSand.style === p.id ? 'arcade-btn-gold text-white' : 'arcade-pill text-yellow-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="bg-slate-950/45 rounded-2xl p-3 border border-yellow-200/35 space-y-2.5">
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Rake Line Width</span>
                        <span>{bunkerSand.rakeWidthM.toFixed(2)} m</span>
                      </div>
                      <input
                        type="range"
                        min={0.18}
                        max={1.6}
                        step={0.02}
                        value={bunkerSand.rakeWidthM}
                        onChange={(e) => onUpdateBunkerSand({ rakeWidthM: Number(e.target.value) })}
                        className="w-full accent-yellow-300 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Rake Direction Angle</span>
                        <span>{Math.round(bunkerSand.rakeAngleDeg)}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={180}
                        step={1}
                        value={bunkerSand.rakeAngleDeg}
                        onChange={(e) => onUpdateBunkerSand({ rakeAngleDeg: Number(e.target.value) })}
                        className="w-full accent-yellow-300 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Rake Groove Depth</span>
                        <span>{Math.round(bunkerSand.rakeDepth * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bunkerSand.rakeDepth}
                        onChange={(e) => onUpdateBunkerSand({ rakeDepth: Number(e.target.value) })}
                        className="w-full accent-yellow-300 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Sand Grain & Sparkle</span>
                        <span>{Math.round(bunkerSand.sandGrain * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bunkerSand.sandGrain}
                        onChange={(e) => onUpdateBunkerSand({ sandGrain: Number(e.target.value) })}
                        className="w-full accent-yellow-300 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Sculpted Dune Ripples</span>
                        <span>{Math.round(bunkerSand.duneWaves * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bunkerSand.duneWaves}
                        onChange={(e) => onUpdateBunkerSand({ duneWaves: Number(e.target.value) })}
                        className="w-full accent-yellow-300 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Sand Roughness (Matte)</span>
                        <span>{bunkerSand.roughness.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.78}
                        max={1.0}
                        step={0.01}
                        value={bunkerSand.roughness}
                        onChange={(e) => onUpdateBunkerSand({ roughness: Number(e.target.value) })}
                        className="w-full accent-yellow-300 cursor-pointer"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(
                        [
                          { key: 'lightHex', label: 'Sun Sand' },
                          { key: 'shadowHex', label: 'Groove' },
                          { key: 'accentHex', label: 'Dune' },
                        ] as const
                      ).map((c) => (
                        <label
                          key={c.key}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="flex flex-col items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                        >
                          <span className="text-[9.5px] font-black">{c.label}</span>
                          <input
                            type="color"
                            value={bunkerSand[c.key]}
                            onInput={(e) => onUpdateBunkerSand({ [c.key]: (e.target as HTMLInputElement).value })}
                            onChange={(e) => onUpdateBunkerSand({ [c.key]: e.target.value })}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="w-full h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* PARAMETRIC STYLIZED BUNKER FRINGE / LIP GRASS PBR + PRESETS */}
              {turfZone === 'bunker_fringe' && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black tracking-widest text-lime-300 uppercase">
                      PARAMETRIC BUNKER LIP GRASS PRESETS
                    </span>
                    <button
                      onClick={() => onUpdateBunkerFringe({ ...DEFAULT_BUNKER_FRINGE })}
                      className="px-2 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                    >
                      RESET
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {BUNKER_FRINGE_PRESETS.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => onUpdateBunkerFringe({ ...p.settings })}
                        className={`px-2.5 py-1.5 rounded-xl text-[10.5px] font-black cursor-pointer text-left arcade-text-shadow ${
                          bunkerFringe.style === p.id ? 'arcade-btn-green text-white' : 'arcade-pill text-lime-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="bg-slate-950/45 rounded-2xl p-3 border border-lime-300/35 space-y-2.5">
                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Collar Tuft Scale</span>
                        <span>{bunkerFringe.tuftScaleM.toFixed(2)} m</span>
                      </div>
                      <input
                        type="range"
                        min={0.25}
                        max={1.6}
                        step={0.02}
                        value={bunkerFringe.tuftScaleM}
                        onChange={(e) => onUpdateBunkerFringe({ tuftScaleM: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Overhang Blade Detail</span>
                        <span>{Math.round(bunkerFringe.bladeDetail * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bunkerFringe.bladeDetail}
                        onChange={(e) => onUpdateBunkerFringe({ bladeDetail: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Sandy Edge Dust Blend</span>
                        <span>{Math.round(bunkerFringe.sandDustBlend * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bunkerFringe.sandDustBlend}
                        onChange={(e) => onUpdateBunkerFringe({ sandDustBlend: Number(e.target.value) })}
                        className="w-full accent-yellow-300 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Lip Overhang Shadow</span>
                        <span>{Math.round(bunkerFringe.lipShadowDepth * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={bunkerFringe.lipShadowDepth}
                        onChange={(e) => onUpdateBunkerFringe({ lipShadowDepth: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Roughness (Matte)</span>
                        <span>{bunkerFringe.roughness.toFixed(2)}</span>
                      </div>
                      <input
                        type="range"
                        min={0.82}
                        max={1.0}
                        step={0.01}
                        value={bunkerFringe.roughness}
                        onChange={(e) => onUpdateBunkerFringe({ roughness: Number(e.target.value) })}
                        className="w-full accent-lime-400 cursor-pointer"
                      />
                    </label>

                    <div className="grid grid-cols-3 gap-1.5 pt-1">
                      {(
                        [
                          { key: 'tipHex', label: 'Grass Tips' },
                          { key: 'baseHex', label: 'Deep Turf' },
                          { key: 'sandEdgeHex', label: 'Sand Edge' },
                        ] as const
                      ).map((c) => (
                        <label
                          key={c.key}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          className="flex flex-col items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                        >
                          <span className="text-[9.5px] font-black">{c.label}</span>
                          <input
                            type="color"
                            value={bunkerFringe[c.key]}
                            onInput={(e) => onUpdateBunkerFringe({ [c.key]: (e.target as HTMLInputElement).value })}
                            onChange={(e) => onUpdateBunkerFringe({ [c.key]: e.target.value })}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="w-full h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ==================== 3D OBJECTS & TREES MATERIAL INSPECTOR TAB (DEV MODE ONLY!) ==================== */}
          {tab === 'obj' && (
            <div className="space-y-2.5 text-[11px] font-bold">
              <button
                onClick={() => onSetObjectPickMode(!objectPickMode)}
                className={`w-full py-2 px-3 rounded-xl text-[11px] font-black flex items-center justify-center gap-2 cursor-pointer transition ${
                  objectPickMode
                    ? 'bg-amber-400 text-slate-950 ring-2 ring-white shadow-lg'
                    : 'arcade-pill text-white hover:brightness-110'
                }`}
              >
                <Crosshair className="w-4 h-4" />
                {objectPickMode ? '3D CLICK PICKER: ON (CLICK ANY TREE/OBJECT)' : 'ENABLE 3D CLICK-TO-SELECT'}
              </button>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap gap-1">
                {OBJ_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setObjCat(cat)}
                    className={`px-2 py-1 rounded-lg text-[9.5px] font-black cursor-pointer ${
                      objCat === cat ? 'bg-yellow-400 text-slate-950' : 'bg-slate-800/85 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Scrollable Object/Material Catalog */}
              <div className="max-h-36 overflow-y-auto bg-slate-950/55 rounded-2xl p-1.5 border border-sky-300/25 space-y-1">
                {filteredMaterials.map((item) => {
                  const isSel = selectedMat?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => onSelectSceneMaterial(item.id)}
                      className={`w-full px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left cursor-pointer transition ${
                        isSel
                          ? 'bg-sky-500/45 border border-sky-300 text-white'
                          : 'hover:bg-white/10 text-sky-100'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/60 shrink-0"
                          style={{ backgroundColor: item.params.albedoHex }}
                        />
                        <span className="truncate font-black text-[10.5px]">{item.label}</span>
                      </div>
                      <span className="text-[9px] font-bold text-sky-200/80 shrink-0 ml-1">
                        {item.modified ? '● ' : ''}
                        {item.meshCount}x
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Live PBR Editor for Selected Object Material */}
              {selectedMat && (
                <div className="bg-slate-950/45 rounded-2xl p-3 border border-yellow-300/35 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10.5px] font-black text-yellow-300 truncate">
                      {selectedMat.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => onSelectSceneMaterial(null)}
                        className="px-2 py-0.5 rounded-full bg-slate-800 hover:bg-slate-700 text-[9.5px] font-black cursor-pointer"
                      >
                        DESELECT
                      </button>
                      <button
                        onClick={() => onResetSceneMaterial(selectedMat.id)}
                        className="px-2 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                      >
                        RESET
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                    >
                      <span className="text-[10px] font-black">Color</span>
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] font-mono uppercase">{selectedMat.params.albedoHex}</span>
                        <input
                          type="color"
                          value={selectedMat.params.albedoHex}
                          onInput={(e) =>
                            onUpdateSceneMaterial(selectedMat.id, { albedoHex: (e.target as HTMLInputElement).value })
                          }
                          onChange={(e) =>
                            onUpdateSceneMaterial(selectedMat.id, { albedoHex: e.target.value })
                          }
                          onPointerDown={(e) => e.stopPropagation()}
                          className="w-6 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                      </div>
                    </label>

                    <label
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                    >
                      <span className="text-[10px] font-black">Emissive</span>
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] font-mono uppercase">{selectedMat.params.emissiveHex}</span>
                        <input
                          type="color"
                          value={selectedMat.params.emissiveHex}
                          onInput={(e) =>
                            onUpdateSceneMaterial(selectedMat.id, { emissiveHex: (e.target as HTMLInputElement).value })
                          }
                          onChange={(e) =>
                            onUpdateSceneMaterial(selectedMat.id, { emissiveHex: e.target.value })
                          }
                          onPointerDown={(e) => e.stopPropagation()}
                          className="w-6 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                      </div>
                    </label>
                  </div>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Roughness</span>
                      <span>{selectedMat.params.roughness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.02}
                      max={1.0}
                      step={0.02}
                      value={selectedMat.params.roughness}
                      onChange={(e) =>
                        onUpdateSceneMaterial(selectedMat.id, { roughness: Number(e.target.value) })
                      }
                      className="w-full accent-yellow-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Metallic</span>
                      <span>{selectedMat.params.metallic.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.0}
                      step={0.02}
                      value={selectedMat.params.metallic}
                      onChange={(e) =>
                        onUpdateSceneMaterial(selectedMat.id, { metallic: Number(e.target.value) })
                      }
                      className="w-full accent-yellow-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Specular Intensity</span>
                      <span>{selectedMat.params.specularIntensity.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={selectedMat.params.specularIntensity}
                      onChange={(e) =>
                        onUpdateSceneMaterial(selectedMat.id, { specularIntensity: Number(e.target.value) })
                      }
                      className="w-full accent-yellow-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>HDRI Reflection Intensity</span>
                      <span>{selectedMat.params.environmentIntensity.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.2}
                      step={0.05}
                      value={selectedMat.params.environmentIntensity}
                      onChange={(e) =>
                        onUpdateSceneMaterial(selectedMat.id, { environmentIntensity: Number(e.target.value) })
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Clearcoat Gloss</span>
                      <span>{selectedMat.params.clearCoatIntensity.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.0}
                      step={0.05}
                      value={selectedMat.params.clearCoatIntensity}
                      onChange={(e) =>
                        onUpdateSceneMaterial(selectedMat.id, { clearCoatIntensity: Number(e.target.value) })
                      }
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Emissive Strength</span>
                      <span>{selectedMat.params.emissiveIntensity.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2.5}
                      step={0.05}
                      value={selectedMat.params.emissiveIntensity}
                      onChange={(e) =>
                        onUpdateSceneMaterial(selectedMat.id, { emissiveIntensity: Number(e.target.value) })
                      }
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {/* ==================== PLAYER OUTFIT & HEAD-PARENTED GOLF CAP TAB ==================== */}
          {tab === 'player' && (
            <div className="space-y-3 text-[11px] font-bold">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black tracking-widest text-rose-300 uppercase">
                  PLAYER OUTFIT & GOLF CAP
                </span>
                <button
                  onClick={() => onUpdatePlayerAppearance({ ...DEFAULT_PLAYER_APPEARANCE })}
                  className="px-2.5 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                >
                  RESET
                </button>
              </div>

              {/* Hat Toggle + Cap Fit & Colors */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-rose-300/35 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-black text-rose-200">Sporty Golf Cap (Head Bone)</span>
                  <button
                    onClick={() => onUpdatePlayerAppearance({ hatEnabled: !playerAppearance.hatEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      playerAppearance.hatEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {playerAppearance.hatEnabled ? 'HAT: ON' : 'HAT: OFF'}
                  </button>
                </div>

                {playerAppearance.hatEnabled && (
                  <>
                    {/* Quick Parametric Cap Skin Presets (Wallace Blue, Forest & Khaki, etc.) */}
                    <div className="grid grid-cols-2 gap-1.5">
                      {CAP_SKINS.map((skin) => {
                        const active = playerAppearance.hatSkinId === skin.id;
                        return (
                          <button
                            key={skin.id}
                            type="button"
                            onClick={() =>
                              onUpdatePlayerAppearance({
                                hatEnabled: true,
                                hatSkinId: skin.id,
                                hatColorHex: skin.crownHex,
                                hatBrimHex: skin.brimHex,
                                hatRoughness: skin.roughness,
                              })
                            }
                            className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl border text-left cursor-pointer transition ${
                              active
                                ? 'bg-sky-600/45 border-yellow-300 text-yellow-200'
                                : 'bg-slate-800/90 border-white/20 text-white hover:bg-slate-700/90'
                            }`}
                          >
                            <span className="flex shrink-0">
                              <span
                                className="w-3.5 h-3.5 rounded-l-full border border-white/70"
                                style={{ backgroundColor: skin.crownHex }}
                              />
                              <span
                                className="w-3.5 h-3.5 rounded-r-full border border-white/70 -ml-px"
                                style={{ backgroundColor: skin.brimHex }}
                              />
                            </span>
                            <span className="text-[9.5px] font-black leading-tight truncate">{skin.name}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <label
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                      >
                        <span className="text-[10px] font-black">Cap Crown</span>
                        <input
                          type="color"
                          value={playerAppearance.hatColorHex}
                          onInput={(e) =>
                            onUpdatePlayerAppearance({ hatColorHex: (e.target as HTMLInputElement).value })
                          }
                          onChange={(e) => onUpdatePlayerAppearance({ hatColorHex: e.target.value })}
                          onPointerDown={(e) => e.stopPropagation()}
                          className="w-7 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                      </label>

                      <label
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                      >
                        <span className="text-[10px] font-black">Cap Brim</span>
                        <input
                          type="color"
                          value={playerAppearance.hatBrimHex}
                          onInput={(e) =>
                            onUpdatePlayerAppearance({ hatBrimHex: (e.target as HTMLInputElement).value })
                          }
                          onChange={(e) => onUpdatePlayerAppearance({ hatBrimHex: e.target.value })}
                          onPointerDown={(e) => e.stopPropagation()}
                          className="w-7 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                        />
                      </label>
                    </div>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Cap Height (Y)</span>
                        <span>{playerAppearance.hatOffsetY.toFixed(3)} m</span>
                      </div>
                      <input
                        type="range"
                        min={0.08}
                        max={0.22}
                        step={0.002}
                        value={playerAppearance.hatOffsetY}
                        onChange={(e) => onUpdatePlayerAppearance({ hatOffsetY: Number(e.target.value) })}
                        className="w-full accent-rose-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Cap Forward / Back (Z)</span>
                        <span>{playerAppearance.hatOffsetZ.toFixed(3)} m</span>
                      </div>
                      <input
                        type="range"
                        min={-0.06}
                        max={0.08}
                        step={0.002}
                        value={playerAppearance.hatOffsetZ}
                        onChange={(e) => onUpdatePlayerAppearance({ hatOffsetZ: Number(e.target.value) })}
                        className="w-full accent-rose-400 cursor-pointer"
                      />
                    </label>

                    <label className="block">
                      <div className="flex justify-between mb-0.5">
                        <span>Cap Scale</span>
                        <span>{playerAppearance.hatScale.toFixed(2)}x</span>
                      </div>
                      <input
                        type="range"
                        min={0.75}
                        max={1.35}
                        step={0.02}
                        value={playerAppearance.hatScale}
                        onChange={(e) => onUpdatePlayerAppearance({ hatScale: Number(e.target.value) })}
                        className="w-full accent-rose-400 cursor-pointer"
                      />
                    </label>
                  </>
                )}
              </div>

              {/* Player Garment Color Pickers */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/35 space-y-2.5">
                <div className="text-[10px] font-black text-sky-200 uppercase">
                  GOLFER OUTFIT COLORS
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { key: 'shirtHex', label: 'Sweater / Shirt' },
                      { key: 'pantsHex', label: 'Trousers / Pants' },
                      { key: 'shoesHex', label: 'Golf Shoes' },
                      { key: 'hairHex', label: 'Hair' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-xl bg-slate-800/90 border border-white/25 cursor-pointer"
                    >
                      <span className="text-[10px] font-black">{item.label}</span>
                      <input
                        type="color"
                        value={playerAppearance[item.key]}
                        onInput={(e) =>
                          onUpdatePlayerAppearance({ [item.key]: (e.target as HTMLInputElement).value })
                        }
                        onChange={(e) => onUpdatePlayerAppearance({ [item.key]: e.target.value })}
                        onPointerDown={(e) => e.stopPropagation()}
                        className="w-7 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                    </label>
                  ))}
                </div>

                <label className="block pt-1">
                  <div className="flex justify-between mb-0.5">
                    <span>Player Material Brightness</span>
                    <span>{Math.round((playerAppearance.brightness ?? 1.28) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.75}
                    max={1.65}
                    step={0.02}
                    value={playerAppearance.brightness ?? 1.28}
                    onChange={(e) => onUpdatePlayerAppearance({ brightness: Number(e.target.value) })}
                    className="w-full accent-sky-300 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {/* ==================== SHOT & PUTTING CAMERA SETTINGS TAB ==================== */}
          {tab === 'cam' && (
            <div className="space-y-3 text-[11px] font-bold">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black tracking-widest text-cyan-300 uppercase">
                  SHOT & PUTTING CAMERAS
                </span>
                <button
                  onClick={() => onUpdateCameraSettings({ ...DEFAULT_CAMERA_SETTINGS })}
                  className="px-2.5 py-0.5 rounded-full bg-slate-700 hover:bg-slate-600 text-[9.5px] font-black cursor-pointer"
                >
                  RESET DEFAULT
                </button>
              </div>

              <div className="bg-slate-950/45 rounded-2xl p-3 border border-cyan-300/35 space-y-2.5">
                <div className="text-[10px] font-black text-yellow-300 uppercase">
                  TEE / FAIRWAY / APPROACH SHOT CAM
                </div>
                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Distance Behind Ball</span>
                    <span>{cameraSettings.shotBackDist.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    min={5.0}
                    max={16.0}
                    step={0.2}
                    value={cameraSettings.shotBackDist}
                    onChange={(e) => onUpdateCameraSettings({ shotBackDist: Number(e.target.value) })}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Camera Height</span>
                    <span>{cameraSettings.shotHeightM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={1.2}
                    max={7.0}
                    step={0.1}
                    value={cameraSettings.shotHeightM}
                    onChange={(e) => onUpdateCameraSettings({ shotHeightM: Number(e.target.value) })}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Side Offset</span>
                    <span>{cameraSettings.shotSideOffsetM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-3.0}
                    max={3.0}
                    step={0.05}
                    value={cameraSettings.shotSideOffsetM}
                    onChange={(e) => onUpdateCameraSettings({ shotSideOffsetM: Number(e.target.value) })}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Look Pitch (Lower = Player Higher)</span>
                    <span>{cameraSettings.shotTargetY.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-6.0}
                    max={4.0}
                    step={0.1}
                    value={cameraSettings.shotTargetY}
                    onChange={(e) => onUpdateCameraSettings({ shotTargetY: Number(e.target.value) })}
                    className="w-full accent-yellow-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Field of View (FOV)</span>
                    <span>{Math.round(cameraSettings.fovDeg)}°</span>
                  </div>
                  <input
                    type="range"
                    min={34}
                    max={68}
                    step={1}
                    value={cameraSettings.fovDeg}
                    onChange={(e) => onUpdateCameraSettings({ fovDeg: Number(e.target.value) })}
                    className="w-full accent-cyan-400 cursor-pointer"
                  />
                </label>
              </div>

              <div className="bg-slate-950/45 rounded-2xl p-3 border border-lime-300/35 space-y-2.5">
                <div className="text-[10px] font-black text-lime-300 uppercase">
                  GREEN PUTTING CAMERA
                </div>
                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Putt Distance Behind</span>
                    <span>{cameraSettings.puttBackDist.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={8.0}
                    step={0.1}
                    value={cameraSettings.puttBackDist}
                    onChange={(e) => onUpdateCameraSettings({ puttBackDist: Number(e.target.value) })}
                    className="w-full accent-lime-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Putt Camera Height</span>
                    <span>{cameraSettings.puttHeightM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={4.0}
                    step={0.05}
                    value={cameraSettings.puttHeightM}
                    onChange={(e) => onUpdateCameraSettings({ puttHeightM: Number(e.target.value) })}
                    className="w-full accent-lime-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Putt Look Pitch</span>
                    <span>{cameraSettings.puttTargetY.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-3.0}
                    max={2.0}
                    step={0.05}
                    value={cameraSettings.puttTargetY}
                    onChange={(e) => onUpdateCameraSettings({ puttTargetY: Number(e.target.value) })}
                    className="w-full accent-lime-400 cursor-pointer"
                  />
                </label>
              </div>

              {/* Camera Pullback Toggle Settings (-5m back, +2m up, stays pulled back until clicked again!) */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-amber-300/35 space-y-2.5">
                <div className="text-[10px] font-black text-amber-300 uppercase">
                  PULLBACK CAMERA BUTTON (TOGGLE ON/OFF)
                </div>
                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Pullback Distance Back</span>
                    <span>{cameraSettings.pullbackBackM.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={16.0}
                    step={0.5}
                    value={cameraSettings.pullbackBackM}
                    onChange={(e) => onUpdateCameraSettings({ pullbackBackM: Number(e.target.value) })}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Pullback Height Up</span>
                    <span>{cameraSettings.pullbackUpM.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    min={0.0}
                    max={10.0}
                    step={0.2}
                    value={cameraSettings.pullbackUpM}
                    onChange={(e) => onUpdateCameraSettings({ pullbackUpM: Number(e.target.value) })}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                </label>
              </div>

              {/* ==================== DEDICATED MOBILE CAMERA CONTROLS ==================== */}
              <div className="bg-slate-950/60 rounded-2xl p-3 border-2 border-fuchsia-400/50 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-1.5 text-[10px] font-black text-fuchsia-300 uppercase">
                    <Smartphone className="w-3.5 h-3.5" />
                    MOBILE CAMERA CONTROLS
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateCameraSettings({
                          previewMobileCamOnDesktop: !cameraSettings.previewMobileCamOnDesktop,
                        })
                      }
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-black cursor-pointer transition ${
                        cameraSettings.previewMobileCamOnDesktop
                          ? 'bg-fuchsia-400 text-slate-950'
                          : 'bg-slate-700 hover:bg-slate-600 text-white'
                      }`}
                      title="Preview the Mobile Camera framing live right now even on Desktop"
                    >
                      {cameraSettings.previewMobileCamOnDesktop ? 'PREVIEWING MOBILE' : 'PREVIEW ON DESKTOP'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const mobileCamJson = JSON.stringify(
                          {
                            mobileShotBackDist: cameraSettings.mobileShotBackDist,
                            mobileShotHeightM: cameraSettings.mobileShotHeightM,
                            mobileShotSideOffsetM: cameraSettings.mobileShotSideOffsetM,
                            mobileShotTargetY: cameraSettings.mobileShotTargetY,
                            mobileFovDeg: cameraSettings.mobileFovDeg,
                            mobilePuttBackDist: cameraSettings.mobilePuttBackDist,
                            mobilePuttHeightM: cameraSettings.mobilePuttHeightM,
                            mobilePuttTargetY: cameraSettings.mobilePuttTargetY,
                          },
                          null,
                          2,
                        );
                        try {
                          await navigator.clipboard.writeText(mobileCamJson);
                        } catch {
                          const ta = document.createElement('textarea');
                          ta.value = mobileCamJson;
                          document.body.appendChild(ta);
                          ta.select();
                          document.execCommand('copy');
                          document.body.removeChild(ta);
                        }
                        setCopiedMobileCam(true);
                        window.setTimeout(() => setCopiedMobileCam(false), 2200);
                      }}
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-black cursor-pointer transition ${
                        copiedMobileCam ? 'bg-emerald-400 text-slate-950' : 'bg-sky-600 hover:bg-sky-500 text-white'
                      }`}
                      title="Copy Mobile Camera JSON values to paste & save as permanent defaults"
                    >
                      {copiedMobileCam ? 'COPIED!' : 'COPY MOBILE CAM'}
                    </button>
                  </div>
                </div>

                <div className="text-[9.5px] text-fuchsia-200/80 font-bold">
                  Mobile Shot / Tee / Fairway Camera
                </div>
                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Mobile Shot Distance Behind</span>
                    <span>{cameraSettings.mobileShotBackDist.toFixed(1)} m</span>
                  </div>
                  <input
                    type="range"
                    min={5.0}
                    max={18.0}
                    step={0.1}
                    value={cameraSettings.mobileShotBackDist}
                    onChange={(e) => onUpdateCameraSettings({ mobileShotBackDist: Number(e.target.value) })}
                    className="w-full accent-fuchsia-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Mobile Shot Camera Height</span>
                    <span>{cameraSettings.mobileShotHeightM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={8.0}
                    step={0.05}
                    value={cameraSettings.mobileShotHeightM}
                    onChange={(e) => onUpdateCameraSettings({ mobileShotHeightM: Number(e.target.value) })}
                    className="w-full accent-fuchsia-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Mobile Shot Side Offset</span>
                    <span>{cameraSettings.mobileShotSideOffsetM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-3.5}
                    max={3.5}
                    step={0.05}
                    value={cameraSettings.mobileShotSideOffsetM}
                    onChange={(e) => onUpdateCameraSettings({ mobileShotSideOffsetM: Number(e.target.value) })}
                    className="w-full accent-fuchsia-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Mobile Shot Look Pitch</span>
                    <span>{cameraSettings.mobileShotTargetY.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-8.0}
                    max={4.0}
                    step={0.05}
                    value={cameraSettings.mobileShotTargetY}
                    onChange={(e) => onUpdateCameraSettings({ mobileShotTargetY: Number(e.target.value) })}
                    className="w-full accent-fuchsia-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Mobile Field of View (FOV)</span>
                    <span>{Math.round(cameraSettings.mobileFovDeg)}°</span>
                  </div>
                  <input
                    type="range"
                    min={34}
                    max={72}
                    step={1}
                    value={cameraSettings.mobileFovDeg}
                    onChange={(e) => onUpdateCameraSettings({ mobileFovDeg: Number(e.target.value) })}
                    className="w-full accent-fuchsia-400 cursor-pointer"
                  />
                </label>

                <div className="text-[9.5px] text-lime-200/85 font-bold pt-1 border-t border-fuchsia-300/20">
                  Mobile Green Putting Camera
                </div>
                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Mobile Putt Distance Behind</span>
                    <span>{cameraSettings.mobilePuttBackDist.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={1.5}
                    max={9.0}
                    step={0.1}
                    value={cameraSettings.mobilePuttBackDist}
                    onChange={(e) => onUpdateCameraSettings({ mobilePuttBackDist: Number(e.target.value) })}
                    className="w-full accent-lime-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Mobile Putt Camera Height</span>
                    <span>{cameraSettings.mobilePuttHeightM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={4.5}
                    step={0.05}
                    value={cameraSettings.mobilePuttHeightM}
                    onChange={(e) => onUpdateCameraSettings({ mobilePuttHeightM: Number(e.target.value) })}
                    className="w-full accent-lime-400 cursor-pointer"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-0.5">
                    <span>Mobile Putt Look Pitch</span>
                    <span>{cameraSettings.mobilePuttTargetY.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={-4.0}
                    max={2.0}
                    step={0.05}
                    value={cameraSettings.mobilePuttTargetY}
                    onChange={(e) => onUpdateCameraSettings({ mobilePuttTargetY: Number(e.target.value) })}
                    className="w-full accent-lime-400 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
};
