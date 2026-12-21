import React, { useEffect, useRef } from 'react';
import { SURFACE_PHYSICS, type SurfaceType } from '../golf/courseManifest';
import type { GameHudSnapshot, MinimapData } from '../golf/WallaceCreekEngine';

interface HoleMinimapProps {
  snap: GameHudSnapshot;
  size?: number;
  onRandomizeWind?: () => void;
}

const SURFACE_MINIMAP_COLORS: Record<SurfaceType, string> = {
  tee: '#b2b838',
  fairway: '#929e2a',
  fringe: '#9cb442',
  green: '#829426',
  bunker: '#f0d889',
  rough: '#5d7422',
  banks: '#d58b58',
  bridge: '#a87644',
  rock: '#8a95a5',
  water: '#33b1f5',
  outOfBounds: '#2e5920',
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
  return {
    mx: size * 0.5 + acrossHole * scale,
    my: size * 0.5 - alongHole * scale,
  };
}

export const HoleMinimap: React.FC<HoleMinimapProps> = ({ snap, size = 212, onRandomizeWind }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { minimap, ballXZ, predictedLandingXZ, windSpeedMs, windRelativeDeg } = snap;
  const compact = size < 135;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !minimap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, size, size);

    const bgGrad = ctx.createRadialGradient(size / 2, size / 2, 6, size / 2, size / 2, size / 2);
    bgGrad.addColorStop(0, '#468c2a');
    bgGrad.addColorStop(1, '#2b5e1d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    const { gridSize, cells, minX, maxX, minZ, maxZ } = minimap;
    const stepX = (maxX - minX) / (gridSize - 1);
    const stepZ = (maxZ - minZ) / (gridSize - 1);
    const dotScale = (size / 148) * (46 / gridSize);

    for (let iz = 0; iz < gridSize; iz++) {
      const wz = minZ + iz * stepZ;
      for (let ix = 0; ix < gridSize; ix++) {
        const wx = minX + ix * stepX;
        const surf = cells[iz * gridSize + ix];
        if (surf === 'rough') continue;
        const pt = worldToMap(wx, wz, minimap, size);
        ctx.fillStyle = SURFACE_MINIMAP_COLORS[surf] ?? SURFACE_PHYSICS.rough.colorHex;
        const dotR = (surf === 'green' || surf === 'bunker' || surf === 'water' || surf === 'banks' ? 4.4 : 3.8) * dotScale;
        ctx.beginPath();
        ctx.arc(pt.mx, pt.my, Math.max(1.8, dotR), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [minimap, size]);

  const teePt = minimap ? worldToMap(minimap.teePos.x, minimap.teePos.z, minimap, size) : { mx: size / 2, my: size * 0.8 };
  const pinPt = minimap ? worldToMap(minimap.pinPos.x, minimap.pinPos.z, minimap, size) : { mx: size / 2, my: size * 0.2 };
  const ballPt = minimap ? worldToMap(ballXZ.x, ballXZ.z, minimap, size) : teePt;
  const landPt = minimap ? worldToMap(predictedLandingXZ.x, predictedLandingXZ.z, minimap, size) : pinPt;

  return (
    <div className={`flex flex-col items-center ${compact ? 'gap-1' : 'gap-2'} select-none pointer-events-auto`}>
      <div
        className="relative rounded-full overflow-hidden"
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
            strokeWidth={compact ? '1.8' : '2.2'}
            strokeDasharray="3.5 3.5"
            opacity="0.9"
          />
          <circle
            cx={landPt.mx}
            cy={landPt.my}
            r={compact ? '4.2' : '5.5'}
            fill="rgba(56, 232, 255, 0.28)"
            stroke="#5ef2ff"
            strokeWidth="1.8"
          />
          <g transform={`translate(${pinPt.mx}, ${pinPt.my})`}>
            <circle cx="0" cy="0" r={compact ? '2.4' : '3'} fill="#ffffff" stroke="#102046" strokeWidth="1.1" />
            <line x1="0" y1="0" x2="0" y2={compact ? '-10' : '-13'} stroke="#ffffff" strokeWidth="1.6" />
            <polygon
              points={compact ? '0,-10 8,-7.2 0,-4.5' : '0,-13 10,-9.5 0,-6'}
              fill="#ff2e44"
              stroke="#700b18"
              strokeWidth="0.9"
            />
          </g>
          <circle
            cx={ballPt.mx}
            cy={ballPt.my}
            r={compact ? '3.4' : '4.2'}
            fill="#ffffff"
            stroke="#0f2554"
            strokeWidth="1.8"
          />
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
        onClick={onRandomizeWind}
        className={`arcade-pill rounded-full flex items-center text-white cursor-pointer hover:brightness-110 active:scale-95 transition ${
          compact ? 'px-2.5 py-0.5 gap-1.5' : 'px-4 py-1.5 gap-2.5'
        }`}
        title="Click to randomize wind speed & direction"
      >
        <span className={`${compact ? 'text-[10px]' : 'text-xs sm:text-sm'} font-black tracking-wide arcade-text-shadow whitespace-nowrap`}>
          {compact ? `${windSpeedMs.toFixed(1)} M/S` : `WIND: ${windSpeedMs.toFixed(1)} M/S`}
        </span>
        <div
          className={`${compact ? 'w-4 h-4' : 'w-6 h-6'} rounded-full flex items-center justify-center bg-sky-950/60 border border-sky-300/60`}
          title={`Wind direction relative to aim (${Math.round(windRelativeDeg)}°)`}
        >
          <svg
            viewBox="0 0 24 24"
            className={`${compact ? 'w-3 h-3' : 'w-4 h-4'} text-yellow-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]`}
            style={{ transform: `rotate(${windRelativeDeg}deg)`, transition: 'transform 160ms ease-out' }}
          >
            <path fill="currentColor" d="M12 2L19 13H14.5V21H9.5V13H5L12 2Z" />
          </svg>
        </div>
      </button>
    </div>
  );
};
