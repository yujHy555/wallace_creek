import React, { useEffect, useRef } from 'react';
import { SURFACE_PHYSICS, type SurfaceType } from '../golf/courseManifest';
import { golfAudio } from '../golf/golfAudio';
import type { GameHudSnapshot, MinimapData } from '../golf/WallaceCreekEngine';

interface HoleMinimapProps {
  snap: GameHudSnapshot;
  size?: number;
  onRandomizeWind?: () => void;
  onInspectMapArea?: (worldX: number, worldZ: number) => void;
}

const SURFACE_MINIMAP_COLORS: Record<SurfaceType, string> = {
  tee: '#7ec42a',
  fairway: '#68b326',
  fringe: '#72b82c',
  green: '#62bd29',
  bunker: '#ecd084',
  rough: '#4b8f1d',
  banks: '#965a2c',
  bridge: '#a97442',
  rock: '#6c7987',
  water: '#1e9ce0',
  outOfBounds: '#0d60ab',
};

function worldToMap(
  wx: number,
  wz: number,
  data: MinimapData,
  size: number,
): { mx: number; my: number } {
  const tx = data.teePos.x;
  const tz = data.teePos.z;
  const px = data.pinPos.x;
  const pz = data.pinPos.z;

  const dx = px - tx;
  const dz = pz - tz;
  const holeLen = Math.max(10, Math.hypot(dx, dz));
  const ux = dx / holeLen;
  const uz = dz / holeLen;
  const rx = uz;
  const rz = -ux;

  const midX = (tx + px) * 0.5;
  const midZ = (tz + pz) * 0.5;
  const relX = wx - midX;
  const relZ = wz - midZ;

  const alongHole = relX * ux + relZ * uz;
  const acrossHole = relX * rx + relZ * rz;

  const scale = (size * 0.68) / holeLen;
  const mx = size * 0.5 + acrossHole * scale;
  const my = size * 0.5 - alongHole * scale;
  return {
    mx: Number.isFinite(mx) ? mx : size * 0.5,
    my: Number.isFinite(my) ? my : size * 0.5,
  };
}

function mapToWorld(
  mx: number,
  my: number,
  data: MinimapData,
  size: number,
): { wx: number; wz: number } {
  const tx = data.teePos.x;
  const tz = data.teePos.z;
  const px = data.pinPos.x;
  const pz = data.pinPos.z;

  const dx = px - tx;
  const dz = pz - tz;
  const holeLen = Math.max(10, Math.hypot(dx, dz));
  const ux = dx / holeLen;
  const uz = dz / holeLen;
  const rx = uz;
  const rz = -ux;

  const midX = (tx + px) * 0.5;
  const midZ = (tz + pz) * 0.5;
  const scale = (size * 0.68) / holeLen;

  const acrossHole = (mx - size * 0.5) / scale;
  const alongHole = (size * 0.5 - my) / scale;
  const wx = midX + ux * alongHole + rx * acrossHole;
  const wz = midZ + uz * alongHole + rz * acrossHole;
  return {
    wx: Number.isFinite(wx) ? wx : midX,
    wz: Number.isFinite(wz) ? wz : midZ,
  };
}

const HoleMinimapInner: React.FC<HoleMinimapProps> = ({
  snap,
  size = 212,
  onRandomizeWind,
  onInspectMapArea,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { minimap, ballXZ, predictedLandingXZ, windSpeedMs, windRelativeDeg, mapInspectTip } = snap;
  const compact = size < 190;
  const uiScale = Math.max(0.85, Math.min(1.65, size / 220));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !minimap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);

    // 1. Deep vivid alpine-sapphire OCEAN background matching our updated water shader!
    const bgGrad = ctx.createRadialGradient(size * 0.5, size * 0.45, size * 0.08, size * 0.5, size * 0.5, size * 0.55);
    bgGrad.addColorStop(0, '#1888d4');
    bgGrad.addColorStop(0.62, '#0e69b5');
    bgGrad.addColorStop(1, '#094b8c');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    const { gridSize, cells, minX, maxX, minZ, maxZ, trees, coastalRocks } = minimap;
    if (gridSize <= 1) return;
    const stepX = (maxX - minX) / (gridSize - 1);
    const stepZ = (maxZ - minZ) / (gridSize - 1);
    const holeLen = Math.max(10, Math.hypot(minimap.pinPos.x - minimap.teePos.x, minimap.pinPos.z - minimap.teePos.z));
    const pxPerM = (size * 0.68) / holeLen;
    const cellPx = Math.max(1.8, Math.max(stepX, stepZ) * pxPerM * 1.18);

    // Pre-mark shoreline cells (water touching land) for delicate turquoise coastal shallows & white waterline!
    const isLandCell = (idx: number) => {
      const s = cells[idx];
      return s !== 'water' && s !== 'outOfBounds';
    };

    // Pass A: Shallow coastal turquoise shelf + creek water glow around the island & banks
    for (let iz = 0; iz < gridSize; iz++) {
      const wz = minZ + iz * stepZ;
      for (let ix = 0; ix < gridSize; ix++) {
        const idx = iz * gridSize + ix;
        if (cells[idx] !== 'water') continue;
        let nearLand = 0;
        for (let dz = -2; dz <= 2; dz++) {
          const nz = iz + dz;
          if (nz < 0 || nz >= gridSize) continue;
          for (let dx = -2; dx <= 2; dx++) {
            const nx = ix + dx;
            if (nx < 0 || nx >= gridSize) continue;
            if (isLandCell(nz * gridSize + nx)) {
              const dist = Math.hypot(dx, dz);
              if (dist <= 1.15) nearLand = Math.max(nearLand, 2);
              else if (dist <= 2.3) nearLand = Math.max(nearLand, 1);
            }
          }
        }
        if (nearLand > 0) {
          const wx = minX + ix * stepX;
          const pt = worldToMap(wx, wz, minimap, size);
          ctx.fillStyle = nearLand === 2 ? 'rgba(186, 244, 255, 0.72)' : 'rgba(54, 196, 236, 0.52)';
          ctx.beginPath();
          ctx.arc(pt.mx, pt.my, cellPx * (nearLand === 2 ? 0.72 : 1.05), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Pass B: Island terrain surfaces (rough with subtle meadow checker, banks, unified tee, golden bunker, island green, bridge, rocks!)
    for (let iz = 0; iz < gridSize; iz++) {
      const wz = minZ + iz * stepZ;
      for (let ix = 0; ix < gridSize; ix++) {
        const surf = cells[iz * gridSize + ix];
        if (surf === 'water' || surf === 'outOfBounds') continue;
        const wx = minX + ix * stepX;
        const pt = worldToMap(wx, wz, minimap, size);
        let fill = SURFACE_MINIMAP_COLORS[surf] ?? SURFACE_PHYSICS.rough.colorHex;
        if (surf === 'rough') {
          // Subtle checkerboard rough tone matching our Lush Meadow Diamond rough!
          const chk = ((Math.floor(wx * 0.25) + Math.floor(wz * 0.25)) & 1) === 0;
          fill = chk ? '#4f941f' : '#3f7d18';
        } else if (surf === 'green' || surf === 'tee') {
          const stripe = (Math.floor((wx + wz) * 0.45) & 1) === 0;
          fill = surf === 'green' ? (stripe ? '#6bc42b' : '#58ad22') : (stripe ? '#82c92c' : '#70b624');
        }
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(pt.mx, pt.my, cellPx * 0.78, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Pass C: Coastal grey sea rocks (matching our newly placed coastal sea stacks & shoreline boulders!)
    for (let i = 0; i < coastalRocks.length; i++) {
      const rk = coastalRocks[i];
      const pt = worldToMap(rk.x, rk.z, minimap, size);
      const rPx = Math.max(1.8, rk.r * pxPerM * 0.75);
      // Soft seafoam ring around each coastal rock
      ctx.fillStyle = 'rgba(210, 248, 255, 0.55)';
      ctx.beginPath();
      ctx.arc(pt.mx, pt.my, rPx + 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6c7886';
      ctx.beginPath();
      ctx.arc(pt.mx, pt.my, rPx, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pass D: Updated Pine Forests (Left + Right Hillsides), Island Green Canopy Tree & Pink Blossom Tree!
    for (let i = 0; i < trees.length; i++) {
      const tr = trees[i];
      const pt = worldToMap(tr.x, tr.z, minimap, size);
      const rPx = Math.max(1.6, tr.r * pxPerM * 0.85);
      // Subtle grounded shadow
      ctx.fillStyle = 'rgba(10, 28, 12, 0.34)';
      ctx.beginPath();
      ctx.arc(pt.mx + 0.9, pt.my + 1.1, rPx, 0, Math.PI * 2);
      ctx.fill();

      if (tr.kind === 'blossom') {
        ctx.fillStyle = '#e576ad';
      } else if (tr.kind === 'leaf') {
        ctx.fillStyle = '#5c8f29';
      } else {
        ctx.fillStyle = '#3c5918';
      }
      ctx.beginPath();
      ctx.arc(pt.mx, pt.my, rPx, 0, Math.PI * 2);
      ctx.fill();

      // Tiny sunlit crown dot
      ctx.fillStyle =
        tr.kind === 'blossom'
          ? 'rgba(255, 206, 232, 0.72)'
          : tr.kind === 'leaf'
            ? 'rgba(154, 214, 72, 0.65)'
            : 'rgba(116, 152, 48, 0.58)';
      ctx.beginPath();
      ctx.arc(pt.mx - rPx * 0.24, pt.my - rPx * 0.24, rPx * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [minimap, size]);

  const teePt = minimap ? worldToMap(minimap.teePos.x, minimap.teePos.z, minimap, size) : { mx: size / 2, my: size * 0.8 };
  const pinPt = minimap ? worldToMap(minimap.pinPos.x, minimap.pinPos.z, minimap, size) : { mx: size / 2, my: size * 0.2 };
  const ballPt = minimap ? worldToMap(ballXZ.x, ballXZ.z, minimap, size) : teePt;
  const landPt = minimap ? worldToMap(predictedLandingXZ.x, predictedLandingXZ.z, minimap, size) : pinPt;
  const inspectPt =
    minimap && mapInspectTip
      ? worldToMap(mapInspectTip.worldXZ.x, mapInspectTip.worldXZ.z, minimap, size)
      : null;

  const handleMapPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!minimap || !onInspectMapArea) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const mx = ((e.clientX - rect.left) / rect.width) * size;
    const my = ((e.clientY - rect.top) / rect.height) * size;
    // Stay strictly inside circular map rim
    const r = Math.hypot(mx - size * 0.5, my - size * 0.5);
    if (r > size * 0.5) return;
    const { wx, wz } = mapToWorld(mx, my, minimap, size);
    golfAudio.unlockAndPreload();
    golfAudio.playUiClick(700);
    onInspectMapArea(wx, wz);
  };

  return (
    <div className={`flex flex-col items-center ${compact ? 'gap-1' : 'gap-2'} select-none pointer-events-auto`}>
      <div
        onPointerDown={handleMapPointerDown}
        className="relative rounded-full overflow-hidden cursor-crosshair hover:brightness-105 active:scale-[0.985] transition-transform touch-none"
        title="Click any area on the map for direct overhead view & caddie tip"
        style={{
          width: size,
          height: size,
          border: compact ? '3px solid #e6f2ff' : '4.5px solid #e6f2ff',
          boxShadow:
            '0 0 0 2.5px #152a5c, 0 8px 18px rgba(0,0,0,0.55), inset 0 4px 10px rgba(0,0,0,0.35)',
        }}
      >
        <canvas ref={canvasRef} width={size} height={size} className="w-full h-full block" />

        <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 w-full h-full pointer-events-none">
          <line
            x1={ballPt.mx}
            y1={ballPt.my}
            x2={landPt.mx}
            y2={landPt.my}
            stroke="#ffffff"
            strokeWidth={2.2 * uiScale}
            strokeDasharray={`${4 * uiScale} ${4 * uiScale}`}
            opacity="0.92"
          />
          <circle
            cx={landPt.mx}
            cy={landPt.my}
            r={5.8 * uiScale}
            fill="rgba(56, 232, 255, 0.28)"
            stroke="#5ef2ff"
            strokeWidth={2 * uiScale}
          />
          <g transform={`translate(${pinPt.mx}, ${pinPt.my})`}>
            <circle cx="0" cy="0" r={3.2 * uiScale} fill="#ffffff" stroke="#102046" strokeWidth={1.2 * uiScale} />
            <line x1="0" y1="0" x2="0" y2={-14 * uiScale} stroke="#ffffff" strokeWidth={1.8 * uiScale} />
            <polygon
              points={`0,${-14 * uiScale} ${11 * uiScale},${-10 * uiScale} 0,${-6.2 * uiScale}`}
              fill="#ff2e44"
              stroke="#700b18"
              strokeWidth={1.0 * uiScale}
            />
          </g>
          <circle
            cx={ballPt.mx}
            cy={ballPt.my}
            r={4.5 * uiScale}
            fill="#ffffff"
            stroke="#0f2554"
            strokeWidth={2 * uiScale}
          />
          {inspectPt && (
            <g transform={`translate(${inspectPt.mx}, ${inspectPt.my})`}>
              <circle
                cx="0"
                cy="0"
                r={10.5 * uiScale}
                fill="rgba(255, 224, 71, 0.24)"
                stroke="#fde047"
                strokeWidth={2.2 * uiScale}
              />
              <circle cx="0" cy="0" r={3.2 * uiScale} fill="#fde047" stroke="#0f2554" strokeWidth={1.1 * uiScale} />
            </g>
          )}
        </svg>

        <div
          className="absolute inset-0 rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle at 30% 22%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 55%)',
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => {
          golfAudio.playUiClick(620);
          onRandomizeWind?.();
        }}
        className={`arcade-pill flex items-center text-white cursor-pointer hover:brightness-110 active:scale-95 transition ${
          compact ? 'px-2.5 py-1 gap-1.5 rounded-xl' : 'px-5 py-2.5 gap-3.5 rounded-2xl'
        }`}
        title="Click to randomize wind speed & direction"
      >
        <span
          className={`${
            compact ? 'text-[11px]' : 'text-base sm:text-lg lg:text-xl'
          } font-black tracking-wide arcade-text-shadow whitespace-nowrap tabular-nums`}
        >
          {compact ? (
            <>
              <span className="text-sky-200">W </span>
              <span className="text-yellow-300">{windSpeedMs.toFixed(1)}</span>
              <span className="text-white/90"> M/S</span>
            </>
          ) : (
            <>
              <span className="text-sky-200">WIND: </span>
              <span className="text-yellow-300">{windSpeedMs.toFixed(1)}</span>
              <span className="text-white/95"> M/S</span>
            </>
          )}
        </span>
        <div
          className={`${
            compact ? 'w-6 h-6 border-2' : 'w-11 h-11 sm:w-12 sm:h-12 border-[2.5px]'
          } rounded-full flex items-center justify-center bg-sky-950/75 border-yellow-300/80 shadow-inner shrink-0`}
          title={`Wind direction relative to aim (${Math.round(windRelativeDeg)}°)`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`${
              compact ? 'w-4 h-4' : 'w-7 h-7 sm:w-8 sm:h-8'
            } text-yellow-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]`}
            style={{ transform: `rotate(${windRelativeDeg}deg)`, transition: 'transform 160ms ease-out' }}
          >
            <path fill="currentColor" d="M12 1.5L20 13.5H15V22H9V13.5H4L12 1.5Z" />
          </svg>
        </div>
      </button>
    </div>
  );
};

export const HoleMinimap = React.memo(HoleMinimapInner, (prev, next) => {
  const q = (v: number) => (Number.isFinite(v) ? Math.round(v * 4) : 0);
  return (
    prev.size === next.size &&
    prev.snap.minimap === next.snap.minimap &&
    q(prev.snap.ballXZ.x) === q(next.snap.ballXZ.x) &&
    q(prev.snap.ballXZ.z) === q(next.snap.ballXZ.z) &&
    q(prev.snap.predictedLandingXZ.x) === q(next.snap.predictedLandingXZ.x) &&
    q(prev.snap.predictedLandingXZ.z) === q(next.snap.predictedLandingXZ.z) &&
    Math.round((prev.snap.windSpeedMs || 0) * 10) === Math.round((next.snap.windSpeedMs || 0) * 10) &&
    Math.round(prev.snap.windRelativeDeg || 0) === Math.round(next.snap.windRelativeDeg || 0) &&
    prev.snap.mapInspectTip?.badge === next.snap.mapInspectTip?.badge &&
    q(prev.snap.mapInspectTip?.worldXZ.x ?? -9999) === q(next.snap.mapInspectTip?.worldXZ.x ?? -9999) &&
    q(prev.snap.mapInspectTip?.worldXZ.z ?? -9999) === q(next.snap.mapInspectTip?.worldXZ.z ?? -9999)
  );
});
