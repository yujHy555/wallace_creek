import React, { useState } from 'react';
import { Clock, Eye, Leaf, Sliders, Sparkles, Sun, Wind, X } from 'lucide-react';
import {
  DEFAULT_FRINGE_TURF,
  DEFAULT_GREEN_TURF,
  DEFAULT_TEE_INNER_TURF,
  DEFAULT_TEE_OUTER_TURF,
  GREEN_TURF_PRESETS,
  type FringeTurfSettings,
  type GreenMowPattern,
  type GreenTurfSettings,
} from '../golf/turfMaterials';
import {
  DEFAULT_POST_PROCESS,
  TIME_OF_DAY_PRESETS,
  type CameraMode,
  type HdriPresetId,
  type LightingSettings,
  type PostProcessSettings,
} from '../golf/WallaceCreekEngine';

interface DevZonePanelProps {
  lighting: LightingSettings;
  postProcess: PostProcessSettings;
  greenTurf: GreenTurfSettings;
  teeInnerTurf: GreenTurfSettings;
  teeOuterTurf: GreenTurfSettings;
  fringeTurf: FringeTurfSettings;
  cameraMode: CameraMode;
  windSpeedMs: number;
  windDirDeg: number;
  fps: number;
  onApplyPreset: (id: HdriPresetId) => void;
  onUpdateLighting: (partial: Partial<LightingSettings>) => void;
  onUpdatePostProcess: (partial: Partial<PostProcessSettings>) => void;
  onUpdateGreenTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateTeeInnerTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateTeeOuterTurf: (partial: Partial<GreenTurfSettings>) => void;
  onUpdateFringeTurf: (partial: Partial<FringeTurfSettings>) => void;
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

export const DevZonePanel: React.FC<DevZonePanelProps> = ({
  lighting,
  postProcess,
  greenTurf,
  teeInnerTurf,
  teeOuterTurf,
  fringeTurf,
  cameraMode,
  windSpeedMs,
  windDirDeg,
  fps,
  onApplyPreset,
  onUpdateLighting,
  onUpdatePostProcess,
  onUpdateGreenTurf,
  onUpdateTeeInnerTurf,
  onUpdateTeeOuterTurf,
  onUpdateFringeTurf,
  onToggleGreenInspect,
  onUpdateWind,
}) => {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'sky' | 'post' | 'turf'>('sky');
  const [turfZone, setTurfZone] = useState<'green' | 'tee_inner' | 'tee_outer'>('green');

  const activeMown =
    turfZone === 'green' ? greenTurf : turfZone === 'tee_inner' ? teeInnerTurf : teeOuterTurf;
  const activeMownDefault =
    turfZone === 'green'
      ? DEFAULT_GREEN_TURF
      : turfZone === 'tee_inner'
        ? DEFAULT_TEE_INNER_TURF
        : DEFAULT_TEE_OUTER_TURF;
  const updateActiveMown =
    turfZone === 'green'
      ? onUpdateGreenTurf
      : turfZone === 'tee_inner'
        ? onUpdateTeeInnerTurf
        : onUpdateTeeOuterTurf;
  const activeZoneLabel =
    turfZone === 'green'
      ? 'PUTTING GREEN'
      : turfZone === 'tee_inner'
        ? 'INNER TEE BOX'
        : 'OUTER TEE BOX';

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
      {/* Always-accessible top-center FPS + DEV ZONE Pill (fixed width prevents any jumping!) */}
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
          onClick={() => setOpen((v) => !v)}
          className={`px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-full flex items-center gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-black tracking-wider text-white arcade-text-shadow cursor-pointer transition whitespace-nowrap ${
            open ? 'arcade-btn-gold' : 'arcade-pill hover:brightness-110'
          }`}
          title="Open Dev Zone — Sky/Sun, Post-FX & Parametric Turf Studio"
        >
          <Sliders className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          <span className="sm:hidden">DEV</span>
          <span className="hidden sm:inline">DEV ZONE</span>
        </button>
      </div>

      {/* Collapsible Floating Live Dev Zone Panel */}
      {open && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="pixel-panel-shell fixed top-14 left-1/2 -translate-x-1/2 sm:left-4 sm:translate-x-0 z-50 pointer-events-auto w-[min(92vw,384px)] max-h-[82dvh] overflow-y-auto rounded-3xl p-4 text-white shadow-2xl"
          style={{
            background: 'linear-gradient(180deg, rgba(24,48,104,0.93) 0%, rgba(13,26,62,0.96) 100%)',
            border: '2.5px solid #9cc8ff',
            boxShadow: '0 0 0 2.5px #0f1f47, 0 16px 36px rgba(0,0,0,0.62)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Sun className="w-4 h-4 text-yellow-300" />
              <span className="text-sm font-black tracking-wider text-yellow-300 arcade-text-shadow">
                DEV ZONE STUDIO
              </span>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="p-1 rounded-full bg-slate-900/70 hover:bg-slate-800 text-white cursor-pointer"
              title="Close Dev Zone"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Tab Switcher: Sky & Sun | Post FX | Turf & Green */}
          <div className="grid grid-cols-3 gap-1.5 mb-3">
            <button
              onClick={() => setTab('sky')}
              className={`py-1.5 px-2 rounded-xl text-[10.5px] font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'sky' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              SKY & SUN
            </button>
            <button
              onClick={() => setTab('post')}
              className={`py-1.5 px-2 rounded-xl text-[10.5px] font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'post' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              POST FX {anyPostOn ? '●' : ''}
            </button>
            <button
              onClick={() => setTab('turf')}
              className={`py-1.5 px-2 rounded-xl text-[10.5px] font-black flex items-center justify-center gap-1 cursor-pointer transition text-white arcade-text-shadow ${
                tab === 'turf' ? 'arcade-btn-green' : 'arcade-pill opacity-85 hover:opacity-100'
              }`}
            >
              <Leaf className="w-3.5 h-3.5" />
              TURF
            </button>
          </div>

          {tab === 'sky' && (
            <>
              {/* 2K Sourced HDRI Time-of-Day Presets */}
              <div className="mb-3">
                <div className="text-[10px] font-black tracking-widest text-sky-200 uppercase mb-1.5">
                  2K TIME-OF-DAY HDRI PRESETS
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

              {/* Live Time-of-Day & Linked Sun/HDRI Sliders */}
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
              </div>

              {/* Live Wind Override */}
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

          {tab === 'post' && (
            /* === POST-PROCESSING & ATMOSPHERE CONTROLS (ALL OFF BY DEFAULT, EFFECTIVE RANGES!) === */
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
                    title="Enable synchronized Fog + Bloom + Lens Flare + Vignette"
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

              {/* 1. Atmospheric Alpine Fog (Synced with Sky Horizon, Clouds & Water!) */}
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
                        <span>Fog Density (Mist Depth)</span>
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

              {/* 2. Glow Bloom */}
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
                        <span>Bloom Spread (Kernel)</span>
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

              {/* 3. Sun Lens Flare + Solar Corona */}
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
                        title="Point Sun into clear sky above the valley peaks to preview Lens Flare"
                      >
                        FRAME SUN
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* 4. Vignette */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-purple-200">Cinematic Vignette</span>
                  <button
                    onClick={() => onUpdatePostProcess({ vignetteEnabled: !postProcess.vignetteEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.vignetteEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.vignetteEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.vignetteEnabled && (
                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Vignette Weight</span>
                      <span>{postProcess.vignetteWeight.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={12.0}
                      step={0.2}
                      value={postProcess.vignetteWeight}
                      onChange={(e) => onUpdatePostProcess({ vignetteWeight: Number(e.target.value) })}
                      className="w-full accent-purple-400 cursor-pointer"
                    />
                  </label>
                )}
              </div>

              {/* 5. Chromatic Aberration */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-cyan-200">Chromatic Aberration</span>
                  <button
                    onClick={() => onUpdatePostProcess({ chromaticEnabled: !postProcess.chromaticEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.chromaticEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.chromaticEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.chromaticEnabled && (
                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Aberration Amount</span>
                      <span>{Math.round(postProcess.chromaticAmount)}</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={250}
                      step={5}
                      value={postProcess.chromaticAmount}
                      onChange={(e) => onUpdatePostProcess({ chromaticAmount: Number(e.target.value) })}
                      className="w-full accent-cyan-400 cursor-pointer"
                    />
                  </label>
                )}
              </div>

              {/* 6. Film Grain */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-slate-200">Film Grain</span>
                  <button
                    onClick={() => onUpdatePostProcess({ grainEnabled: !postProcess.grainEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.grainEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.grainEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.grainEnabled && (
                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Grain Intensity</span>
                      <span>{Math.round(postProcess.grainIntensity)}</span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={65}
                      step={1}
                      value={postProcess.grainIntensity}
                      onChange={(e) => onUpdatePostProcess({ grainIntensity: Number(e.target.value) })}
                      className="w-full accent-slate-300 cursor-pointer"
                    />
                  </label>
                )}
              </div>

              {/* 7. Crisp Edge Sharpen */}
              <div className="bg-slate-950/45 rounded-2xl p-3 border border-sky-300/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-emerald-300">Edge Sharpen</span>
                  <button
                    onClick={() => onUpdatePostProcess({ sharpenEnabled: !postProcess.sharpenEnabled })}
                    className={`px-3 py-0.5 rounded-full text-[10px] font-black cursor-pointer ${
                      postProcess.sharpenEnabled ? 'arcade-btn-green' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {postProcess.sharpenEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
                {postProcess.sharpenEnabled && (
                  <label className="block">
                    <div className="flex justify-between mb-0.5">
                      <span>Sharpness</span>
                      <span>{postProcess.sharpenAmount.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={2.0}
                      step={0.05}
                      value={postProcess.sharpenAmount}
                      onChange={(e) => onUpdatePostProcess({ sharpenAmount: Number(e.target.value) })}
                      className="w-full accent-emerald-400 cursor-pointer"
                    />
                  </label>
                )}
              </div>

              {/* 8. Complete Pixel Art Style Shader (3D World + Pixel-Art UI Mode!) */}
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

          {tab === 'turf' && (
            /* === PARAMETRIC MOWN PUTTING GREEN + REALISTIC FINE GRASS FRINGE PBR === */
            <div className="space-y-3 text-[11px] font-bold">
              {/* Quick Close-Up Green & Fringe Inspector Camera */}
              <button
                onClick={onToggleGreenInspect}
                className={`w-full py-2 px-3 rounded-xl text-[11px] font-black flex items-center justify-center gap-2 cursor-pointer text-white arcade-text-shadow ${
                  cameraMode === 'green_inspect' ? 'arcade-btn-gold' : 'arcade-btn-green'
                }`}
              >
                <Eye className="w-4 h-4" />
                {cameraMode === 'green_inspect' ? 'BACK TO SHOT VIEW' : 'INSPECT GREEN & FRINGE CLOSE-UP'}
              </button>

              {/* Surface Zone Selector: Putting Green | Inner Tee | Outer Tee */}
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'green', label: 'GREEN' },
                    { id: 'tee_inner', label: 'INNER TEE' },
                    { id: 'tee_outer', label: 'OUTER TEE' },
                  ] as const
                ).map((z) => (
                  <button
                    key={z.id}
                    onClick={() => setTurfZone(z.id)}
                    className={`py-1.5 rounded-xl text-[10px] font-black cursor-pointer transition ${
                      turfZone === z.id
                        ? 'bg-lime-400 text-slate-950 shadow'
                        : 'bg-slate-800/85 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              {/* Parametric Mown Turf Presets */}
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

              {/* Pattern Selector & Sliders */}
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
                    min={0.8}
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

              {/* Realistic Fine/Short Grass Fringe PBR Textures */}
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
            </div>
          )}
        </div>
      )}
    </>
  );
};
