import React from 'react';
import type { GameHudSnapshot, ShotCurveMode } from '../golf/WallaceCreekEngine';

interface SwingMeterProps {
  snap: GameHudSnapshot;
  compact?: boolean;
  onSwingClick: () => void;
  onSelectCurveMode?: (mode: ShotCurveMode) => void;
  onLockCurve?: (explicit01?: number) => void;
}

/**
 * Downward-curving ("smile") glossy arcade arc matching the clean UI reference!
 * SVG viewBox: 420 x 122. Center above viewport at (210, -205), radius 282.
 * u = 0 is left end (POWER start, green), u = 1 is right end (ACCURACY / MAX red).
 */
function smileArcPoint(u: number): { x: number; y: number; angleDeg: number } {
  const clamped = Math.max(0, Math.min(1, u));
  // Bottom arc spans from 120 deg (left) down through 90 deg (center bottom) to 60 deg (right)
  const startDeg = 120;
  const endDeg = 60;
  const deg = startDeg + clamped * (endDeg - startDeg);
  const rad = (deg * Math.PI) / 180;
  const cx = 210;
  const cy = -205;
  const r = 282;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
    angleDeg: deg - 90,
  };
}

export const SwingMeter: React.FC<SwingMeterProps> = ({
  snap,
  compact = false,
  onSwingClick,
  onSelectCurveMode,
  onLockCurve,
}) => {
  const {
    phase,
    meterPower01,
    meterLockedPower01,
    meterPointerU,
    lastShotQuality,
    club,
    shotCurveMode,
    shotCurveSelecting,
    shotCurveSweep01,
    shotCurveLockedAmount,
    lastCarryM,
    lastTotalM,
    lastApexM,
  } = snap;

  // Sweet-spot impact zone at u = 0.16; Power maps 0..1.04 onto u = 0.16..0.96
  const SWEET_U = 0.16;
  const powerToU = (p: number) => SWEET_U + (Math.max(0, Math.min(1.04, p)) / 1.04) * (0.96 - SWEET_U);

  // Unified continuous pointer coordinate straight from engine -> ZERO jump on Click 1, 2, or 3!
  const pointerU =
    phase === 'backswing' || phase === 'accuracy' || phase === 'downswing' || phase === 'flight' || phase === 'settling'
      ? meterPointerU
      : SWEET_U;

  const pointer = smileArcPoint(pointerU);
  const lockedPowerPt = meterLockedPower01 !== null ? smileArcPoint(powerToU(meterLockedPower01)) : null;

  const activePower = meterLockedPower01 ?? (phase === 'backswing' ? meterPower01 : 1.0);
  const estDistM =
    club.category === 'putter'
      ? (club.totalM * Math.pow(Math.max(0.05, activePower), 1.38)).toFixed(1)
      : Math.round(club.carryM * Math.pow(Math.max(0.05, activePower), 0.92));

  const canShapeCurve =
    club.category !== 'putter' &&
    (phase === 'aiming' || phase === 'setup_club' || phase === 'setup_direction' || phase === 'setup_height');
  const activeCurveMag01 = shotCurveSelecting ? shotCurveSweep01 : Math.abs(shotCurveLockedAmount);
  const curvePct = Math.round(activeCurveMag01 * 100);
  // Needle position on the full Draw (0%) <-> Center (50%) <-> Fade (100%) bar!
  const curveBarPercent =
    shotCurveMode === 'draw'
      ? 50 - activeCurveMag01 * 48
      : shotCurveMode === 'fade'
        ? 50 + activeCurveMag01 * 48
        : 50;

  let ctaLabel =
    club.category === 'putter'
      ? snap.swingStyle === 'flow'
        ? 'FLOW PUTT · TAP OR SPACE!'
        : 'TAP OR SPACE TO PUTT!'
      : shotCurveSelecting
        ? `CLICK OR SPACE TO LOCK ${shotCurveMode.toUpperCase()} (${curvePct}%)!`
        : shotCurveMode !== 'straight' && Math.abs(shotCurveLockedAmount) > 0.01
          ? `${shotCurveMode.toUpperCase()} ${curvePct}% LOCKED · TAP TO SWING!`
          : snap.swingStyle === 'flow'
            ? `FLOW HIT (3-CLICK FIRST) · LOFT ${snap.actualLaunchDeg}°`
            : `TAP OR SPACE TO SWING! · LOFT ${snap.actualLaunchDeg}°`;
  if (phase === 'backswing') ctaLabel = `LOCK POWER! (${Math.round(activePower * 100)}% · ${estDistM} M)`;
  else if (phase === 'accuracy') ctaLabel = 'HIT GREEN SWEET SPOT!';
  else if (phase === 'downswing' && snap.swingStyle === 'flow') {
    ctaLabel = `FLOW SWING · ${Math.round(activePower * 100)}% POWER`;
  } else if (phase === 'flight' || phase === 'downswing') {
    ctaLabel =
      lastCarryM > 0
        ? `CARRY ${lastCarryM.toFixed(1)} M · TOTAL ${lastTotalM.toFixed(1)} M · APEX ${lastApexM.toFixed(1)} M`
        : `IN FLIGHT · ${lastTotalM.toFixed(1)} M · APEX ${lastApexM.toFixed(1)} M`;
  } else if (phase === 'flyover') {
    ctaLabel = 'TAP OR SPACE TO PLAY!';
  }

  const handleCurveBarPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onLockCurve || shotCurveMode === 'straight') return;
    if (shotCurveSelecting) {
      // Instant 0ms 1-Tap lock right at the live sweeping needle position!
      onLockCurve();
      return;
    }
    // If already locked, tapping directly on the active half of the bar adjusts instantly!
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    if (shotCurveMode === 'draw' && normX <= 0.52) {
      onLockCurve(Math.max(0.08, Math.min(1, (0.5 - normX) / 0.48)));
    } else if (shotCurveMode === 'fade' && normX >= 0.48) {
      onLockCurve(Math.max(0.08, Math.min(1, (normX - 0.5) / 0.48)));
    }
  };

  return (
    <div className="flex flex-col items-center select-none pointer-events-auto w-full">
      {/* === OPTIONAL DRAW / FADE SHOT SHAPE PILLS + 1-CLICK CURVE BAR DIRECTLY ABOVE 3-CLICK SWING ARC === */}
      {canShapeCurve && onSelectCurveMode && (
        <div
          className={`flex flex-col items-center w-full ${compact ? 'gap-1 mb-0.5' : 'gap-1.5 mb-1.5'}`}
          style={{ maxWidth: compact ? 290 : 480 }}
        >
          <div className="flex items-center justify-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                onSelectCurveMode('draw');
              }}
              className={`rounded-full font-black tracking-wider uppercase cursor-pointer transition active:scale-95 arcade-text-shadow flex items-center gap-1 touch-none ${
                compact ? 'px-2.5 py-0.5 text-[10px]' : 'px-4 py-1.5 text-xs sm:text-sm'
              } ${
                shotCurveMode === 'draw'
                  ? 'bg-gradient-to-b from-emerald-400 to-teal-600 text-white border-2 border-emerald-100 shadow-[0_0_16px_rgba(52,245,197,0.7)]'
                  : 'arcade-pill text-emerald-200/95 hover:brightness-115 opacity-90'
              }`}
              title="Optional Draw shot shape (curves right-to-left)"
            >
              <span>↶ DRAW</span>
              {shotCurveMode === 'draw' && !shotCurveSelecting && (
                <span className="text-yellow-200">{curvePct}%</span>
              )}
            </button>

            {shotCurveMode !== 'straight' && (
              <button
                type="button"
                onPointerDown={(e) => {
                  if (e.pointerType === 'mouse' && e.button !== 0) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onSelectCurveMode('straight');
                }}
                className={`rounded-full font-black uppercase cursor-pointer transition bg-slate-900/85 hover:bg-slate-800 text-slate-200 border border-sky-300/50 touch-none ${
                  compact ? 'px-2 py-0.5 text-[9.5px]' : 'px-3 py-1 text-[11px]'
                }`}
                title="Cancel Draw/Fade and hit pure Straight shot"
              >
                STRAIGHT
              </button>
            )}

            <button
              type="button"
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.preventDefault();
                e.stopPropagation();
                onSelectCurveMode('fade');
              }}
              className={`rounded-full font-black tracking-wider uppercase cursor-pointer transition active:scale-95 arcade-text-shadow flex items-center gap-1 touch-none ${
                compact ? 'px-2.5 py-0.5 text-[10px]' : 'px-4 py-1.5 text-xs sm:text-sm'
              } ${
                shotCurveMode === 'fade'
                  ? 'bg-gradient-to-b from-amber-400 to-orange-600 text-white border-2 border-amber-100 shadow-[0_0_16px_rgba(255,154,52,0.7)]'
                  : 'arcade-pill text-amber-200/95 hover:brightness-115 opacity-90'
              }`}
              title="Optional Fade shot shape (curves left-to-right)"
            >
              {shotCurveMode === 'fade' && !shotCurveSelecting && (
                <span className="text-yellow-100">{curvePct}%</span>
              )}
              <span>FADE ↷</span>
            </button>
          </div>

          {/* 1-Click Draw (Center -> Left) / Fade (Center -> Right) Curve Strength Bar */}
          {shotCurveMode !== 'straight' && (
            <div
              onPointerDown={handleCurveBarPointerDown}
              className="relative w-full cursor-pointer rounded-full overflow-visible touch-none"
              style={{
                height: compact ? 18 : 28,
                background: 'linear-gradient(180deg, rgba(13,26,60,0.95), rgba(8,16,38,0.98))',
                border: compact ? '2px solid #9cc8ff' : '2.5px solid #9cc8ff',
                boxShadow: '0 0 0 2px #0b1838, 0 8px 20px rgba(0,0,0,0.55)',
              }}
              title={
                shotCurveSelecting
                  ? `Click or press Space to lock ${shotCurveMode.toUpperCase()} curve`
                  : `Click on ${shotCurveMode.toUpperCase()} side to adjust strength`
              }
            >
              {/* Left Half = DRAW active zone (Center -> Left) */}
              <div
                className="absolute inset-y-0.5 left-0.5 right-1/2 rounded-l-full transition-opacity"
                style={{
                  background:
                    shotCurveMode === 'draw'
                      ? 'linear-gradient(90deg, #00e5a8 0%, #2dd4bf 55%, #86efac 100%)'
                      : 'rgba(30, 58, 108, 0.35)',
                  opacity: shotCurveMode === 'draw' ? 0.92 : 0.35,
                }}
              />
              {/* Right Half = FADE active zone (Center -> Right) */}
              <div
                className="absolute inset-y-0.5 left-1/2 right-0.5 rounded-r-full transition-opacity"
                style={{
                  background:
                    shotCurveMode === 'fade'
                      ? 'linear-gradient(90deg, #fde047 0%, #fb923c 55%, #f97316 100%)'
                      : 'rgba(30, 58, 108, 0.35)',
                  opacity: shotCurveMode === 'fade' ? 0.92 : 0.35,
                }}
              />

              {/* Crisp Center (0%) Marker */}
              <div className="absolute top-[-3px] bottom-[-3px] left-1/2 -translate-x-1/2 w-[3.5px] bg-white rounded-full shadow-[0_0_8px_rgba(255,255,255,0.9)] z-10" />

              {/* Left / Center / Right Scale Labels */}
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] sm:text-xs font-black tracking-wider text-slate-950/90 pointer-events-none">
                {shotCurveMode === 'draw' ? 'MAX DRAW' : ''}
              </span>
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] sm:text-xs font-black tracking-wider text-slate-950/90 pointer-events-none">
                {shotCurveMode === 'fade' ? 'MAX FADE' : ''}
              </span>

              {/* Sweeping / Locked Glowing Curve Pointer */}
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center"
                style={{ left: `${curveBarPercent}%` }}
              >
                <div
                  className={`rounded-md border-2 border-slate-950 shadow-[0_0_12px_rgba(255,255,255,0.95)] ${
                    compact ? 'w-3 h-6' : 'w-3.5 h-8'
                  } ${
                    shotCurveSelecting
                      ? 'bg-white'
                      : shotCurveMode === 'draw'
                        ? 'bg-emerald-300'
                        : 'bg-amber-300'
                  }`}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {lastShotQuality && (phase === 'downswing' || phase === 'flight' || phase === 'settling') && (
        <div
          className="mb-1 px-4 py-1 rounded-full text-sm sm:text-base font-black tracking-wider uppercase arcade-text-shadow animate-bounce"
          style={{
            background: 'linear-gradient(180deg, rgba(20,42,96,0.92), rgba(10,22,52,0.92))',
            border: '2px solid #5eead4',
            color: lastShotQuality.includes('PERFECT')
              ? '#5ef2ff'
              : lastShotQuality.includes('NICE')
                ? '#a3ff5c'
                : '#ffd166',
          }}
        >
          {lastShotQuality}
        </div>
      )}

      {/* Extra-Large Prominent Smiling Glowing Arcade 3-Click Swing Arc (0ms instant touch/pointer response!) */}
      <div
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault();
          e.stopPropagation();
          onSwingClick();
        }}
        className="relative cursor-pointer w-full opacity-100 touch-none"
        style={{
          maxWidth: compact ? 450 : 680,
          aspectRatio: '420 / 126',
        }}
        title="Tap or press Space for 3-Click Swing"
      >
        <svg viewBox="0 0 420 128" className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="smileArcGrad" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#1de856" />
              <stop offset="28%" stopColor="#6cf02b" />
              <stop offset="56%" stopColor="#ffd426" />
              <stop offset="78%" stopColor="#ff7b1c" />
              <stop offset="100%" stopColor="#ef1d26" />
            </linearGradient>
            {!compact && (
              <filter id="cyanGlow" x="-15%" y="-30%" width="130%" height="160%">
                <feGaussianBlur stdDeviation="4.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            )}
          </defs>

          {/* Outer luminous cyan arcade aura (lightweight zero-blur stroke on mobile for instant 60 FPS taps!) */}
          <path
            d="M 69 39 A 282 282 0 0 0 351 39"
            fill="none"
            stroke="#56f0ff"
            strokeWidth={compact ? '36' : '33'}
            strokeLinecap="round"
            opacity={compact ? '0.32' : '0.44'}
            filter={compact ? undefined : 'url(#cyanGlow)'}
          />

          {/* Crisp dark navy cartoon rim */}
          <path
            d="M 69 39 A 282 282 0 0 0 351 39"
            fill="none"
            stroke="#102247"
            strokeWidth="30"
            strokeLinecap="round"
          />

          {/* Main vibrant green -> yellow -> orange -> red bar */}
          <path
            d="M 69 39 A 282 282 0 0 0 351 39"
            fill="none"
            stroke="url(#smileArcGrad)"
            strokeWidth="22.5"
            strokeLinecap="round"
          />

          {/* Gloss specular strip along top edge */}
          <path
            d="M 73 35.5 A 282 282 0 0 0 347 35.5"
            fill="none"
            stroke="rgba(255,255,255,0.50)"
            strokeWidth="6.5"
            strokeLinecap="round"
          />

          {/* Crisp zone divider ticks */}
          {[0.38, 0.72].map((u) => {
            const pt = smileArcPoint(u);
            return (
              <g key={u} transform={`translate(${pt.x}, ${pt.y}) rotate(${pt.angleDeg})`}>
                <line x1="0" y1="-10" x2="0" y2="10" stroke="#ffffff" strokeWidth="2.4" opacity="0.9" />
              </g>
            );
          })}

          {/* Glowing Sweet-Spot Impact Band */}
          {(() => {
            const sPt = smileArcPoint(SWEET_U);
            return (
              <g transform={`translate(${sPt.x}, ${sPt.y}) rotate(${sPt.angleDeg})`}>
                <rect
                  x="-10"
                  y="-12"
                  width="20"
                  height="24"
                  rx="4"
                  fill="#00ffb3"
                  stroke="#083024"
                  strokeWidth="2.4"
                  opacity="0.95"
                />
                <line x1="0" y1="-13" x2="0" y2="13" stroke="#ffffff" strokeWidth="2.8" />
              </g>
            );
          })()}

          {/* Power Lock Marker */}
          {lockedPowerPt && (
            <g transform={`translate(${lockedPowerPt.x}, ${lockedPowerPt.y}) rotate(${lockedPowerPt.angleDeg})`}>
              <rect
                x="-3.5"
                y="-15"
                width="7"
                height="30"
                rx="2.5"
                fill="#ffe94d"
                stroke="#102247"
                strokeWidth="2.2"
              />
            </g>
          )}

          {/* Crisp Glossy Green Downward Triangle Pointer (larger & ultra-readable!) */}
          <g transform={`translate(${pointer.x}, ${pointer.y}) rotate(${pointer.angleDeg})`}>
            <polygon
              points="0,10 -13,-19 13,-19"
              fill="#6af035"
              stroke="#102914"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <polygon points="0,4 -7,-14 7,-14" fill="#c7ff78" opacity="0.62" />
          </g>

          {/* Curved Labels: POWER (left) and ACCURACY (right) matching reference */}
          <text
            x="92"
            y="84"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="14"
            fontWeight="900"
            stroke="#102247"
            strokeWidth="4"
            paintOrder="stroke"
            transform="rotate(17, 92, 84)"
          >
            IMPACT
          </text>
          <text
            x="328"
            y="84"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="14"
            fontWeight="900"
            stroke="#102247"
            strokeWidth="4"
            paintOrder="stroke"
            transform="rotate(-17, 328, 84)"
          >
            POWER
          </text>

          {/* Bold Outlined CTA Underneath */}
          <text
            x="210"
            y="112"
            textAnchor="middle"
            fill="#ffffff"
            fontSize={compact ? '16' : '18'}
            fontWeight="900"
            stroke="#102247"
            strokeWidth="4.8"
            paintOrder="stroke"
          >
            {ctaLabel}
          </text>
        </svg>
      </div>
    </div>
  );
};
