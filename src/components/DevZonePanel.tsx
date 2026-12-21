import React, { useState } from 'react';
import { Clock, Sliders, Sun, Wind, X } from 'lucide-react';
import {
  TIME_OF_DAY_PRESETS,
  type HdriPresetId,
  type LightingSettings,
} from '../golf/WallaceCreekEngine';

interface DevZonePanelProps {
  lighting: LightingSettings;
  windSpeedMs: number;
  windDirDeg: number;
  fps: number;
  onApplyPreset: (id: HdriPresetId) => void;
  onUpdateLighting: (partial: Partial<LightingSettings>) => void;
  onUpdateWind: (speedMs: number, dirDeg: number) => void;
}

function formatClock(hourDec: number): string {
  const h = Math.floor(hourDec);
  const m = Math.round((hourDec - h) * 60);
  const hh = String(m === 60 ? h + 1 : h).padStart(2, '0');
  const mm = String(m === 60 ? 0 : m).padStart(2, '0');
  return `${hh}:${mm}`;
}

export const DevZonePanel: React.FC<DevZonePanelProps> = ({
  lighting,
  windSpeedMs,
  windDirDeg,
  fps,
  onApplyPreset,
  onUpdateLighting,
  onUpdateWind,
}) => {
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Always-accessible top-center FPS + DEV ZONE Pill */}
      <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 pointer-events-auto select-none flex items-center gap-1.5">
        <div
          className="arcade-pill px-3 py-0.5 rounded-full flex items-center gap-1.5 text-[11px] font-black tracking-wider arcade-text-shadow"
          title="Live Real-Time Frame Rate"
        >
          <span
            className={`w-2 h-2 rounded-full ${
              fps >= 90 ? 'bg-lime-400' : fps >= 55 ? 'bg-yellow-300' : 'bg-rose-400'
            }`}
          />
          <span className={fps >= 90 ? 'text-lime-300' : fps >= 55 ? 'text-yellow-300' : 'text-rose-300'}>
            {fps} FPS
          </span>
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className={`px-3 py-0.5 rounded-full flex items-center gap-1.5 text-[11px] font-black tracking-wider text-white arcade-text-shadow cursor-pointer transition ${
            open ? 'arcade-btn-gold' : 'arcade-pill hover:brightness-110'
          }`}
          title="Open Dev Zone — Live 2K HDRI Time-of-Day & Linked Sun Controls"
        >
          <Sliders className="w-3 h-3" />
          DEV ZONE
        </button>
      </div>

      {/* Collapsible Floating Live Dev Zone Panel (non-blocking so you see the 3D scene update live!) */}
      {open && (
        <div
          className="fixed top-12 left-1/2 -translate-x-1/2 sm:left-4 sm:translate-x-0 z-50 pointer-events-auto w-[min(92vw,340px)] max-h-[78dvh] overflow-y-auto rounded-3xl p-4 text-white shadow-2xl"
          style={{
            background: 'linear-gradient(180deg, rgba(24,48,104,0.92) 0%, rgba(13,26,62,0.95) 100%)',
            border: '2.5px solid #9cc8ff',
            boxShadow: '0 0 0 2.5px #0f1f47, 0 16px 36px rgba(0,0,0,0.62)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Sun className="w-4 h-4 text-yellow-300" />
              <span className="text-sm font-black tracking-wider text-yellow-300 arcade-text-shadow">
                DEV ZONE · 2K HDRI STUDIO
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

          {/* 2K Sourced HDRI Time-of-Day Presets */}
          <div className="mb-3.5">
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

            <label className="block">
              <div className="flex justify-between mb-0.5">
                <span>Alpine Atmospheric Haze</span>
                <span>{(lighting.fogDensity * 1000).toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.003}
                step={0.0001}
                value={lighting.fogDensity}
                onChange={(e) => onUpdateLighting({ fogDensity: Number(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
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
        </div>
      )}
    </>
  );
};
