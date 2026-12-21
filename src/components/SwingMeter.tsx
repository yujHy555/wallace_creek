import React from 'react';
import type { GameHudSnapshot } from '../golf/WallaceCreekEngine';

interface SwingMeterProps {
  snap: GameHudSnapshot;
  compact?: boolean;
  onSwingClick: () => void;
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

export const SwingMeter: React.FC<SwingMeterProps> = ({ snap, compact = false, onSwingClick }) => {
  const {
    phase,
    meterPower01,
    meterLockedPower01,
    meterAccuracyPos,
    meterLockedAccuracy,
    lastShotQuality,
    club,
    lastCarryM,
    lastTotalM,
    lastApexM,
  } = snap;

  // Sweet-spot impact zone at u = 0.16 (left green impact zone), Power fills 0..1.05 across u = 0.16..0.96
  const SWEET_U = 0.16;
  const powerToU = (p: number) => SWEET_U + (Math.max(0, Math.min(1.06, p)) * (0.96 - SWEET_U)) / 1.04;
  const accToU = (acc: number) => SWEET_U + acc * 0.145;

  let pointerU = 0.5;
  if (phase === 'aiming' || phase === 'flyover') {
    pointerU = SWEET_U;
  } else if (phase === 'backswing') {
    pointerU = powerToU(meterPower01);
  } else if (phase === 'accuracy') {
    pointerU = accToU(meterAccuracyPos);
  } else if (phase === 'downswing' || phase === 'flight' || phase === 'settling') {
    pointerU = accToU(meterLockedAccuracy ?? 0);
  }

  const pointer = smileArcPoint(pointerU);
  const lockedPowerPt = meterLockedPower01 !== null ? smileArcPoint(powerToU(meterLockedPower01)) : null;

  const activePower = meterLockedPower01 ?? (phase === 'backswing' ? meterPower01 : 1.0);
  const estDistM =
    club.category === 'putter'
      ? (club.totalM * Math.pow(Math.max(0.05, activePower), 1.38)).toFixed(1)
      : Math.round(club.carryM * Math.pow(Math.max(0.05, activePower), 0.92));

  let ctaLabel = 'TAP TO SWING!';
  if (phase === 'setup_club') ctaLabel = `STEP 1: CHOOSE CLUB (${club.label} · ${club.category === 'putter' ? 'PUTT' : `${club.carryM} M`})`;
  else if (phase === 'setup_direction') ctaLabel = 'STEP 2: SET DIRECTION ARROW (DRAG / ◀ ▶)';
  else if (phase === 'setup_height') {
    const hVal = snap.launchHeightDeltaDeg;
    const hLabel = hVal >= 2 ? 'HIGH LOFT' : hVal <= -2 ? 'LOW PUNCH' : 'STANDARD';
    ctaLabel = `STEP 3: SET HEIGHT ARROW (${hLabel} ${hVal >= 0 ? `+${hVal.toFixed(1)}` : hVal.toFixed(1)}°)`;
  } else if (phase === 'backswing') ctaLabel = `LOCK POWER! (${Math.round(activePower * 100)}% · ${estDistM} M)`;
  else if (phase === 'accuracy') ctaLabel = 'HIT GREEN SWEET SPOT!';
  else if (phase === 'flight' || phase === 'downswing') {
    ctaLabel =
      lastCarryM > 0
        ? `CARRY ${lastCarryM.toFixed(1)} M · TOTAL ${lastTotalM.toFixed(1)} M · APEX ${lastApexM.toFixed(1)} M`
        : `IN FLIGHT · ${lastTotalM.toFixed(1)} M · APEX ${lastApexM.toFixed(1)} M`;
  } else if (phase === 'flyover') {
    ctaLabel = 'TAP OR SPACE TO PLAY!';
  }

  const isSetupLocked = phase === 'setup_club' || phase === 'setup_direction' || phase === 'setup_height';

  return (
    <div className="flex flex-col items-center select-none pointer-events-auto w-full">
      {lastShotQuality && (phase === 'downswing' || phase === 'flight' || phase === 'settling') && (
        <div
          className="mb-0.5 px-3.5 py-0.5 rounded-full text-xs sm:text-sm font-black tracking-wider uppercase arcade-text-shadow animate-bounce"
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

      {/* Smiling Glowing Arcade 3-Click Swing Arc */}
      <div
        onClick={onSwingClick}
        className={`relative cursor-pointer w-full transition-opacity duration-200 ${
          isSetupLocked ? 'opacity-70' : 'opacity-100'
        }`}
        style={{
          maxWidth: compact ? 310 : 410,
          aspectRatio: '420 / 118',
        }}
        title={isSetupLocked ? 'Complete Club -> Direction -> Height setup, then 3-Click Swing!' : 'Tap or press Space for 3-Click Swing'}
      >
        <svg viewBox="0 0 420 124" className="w-full h-full overflow-visible">
          <defs>
            <linearGradient id="smileArcGrad" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#1de856" />
              <stop offset="28%" stopColor="#6cf02b" />
              <stop offset="56%" stopColor="#ffd426" />
              <stop offset="78%" stopColor="#ff7b1c" />
              <stop offset="100%" stopColor="#ef1d26" />
            </linearGradient>
            <filter id="cyanGlow" x="-15%" y="-30%" width="130%" height="160%">
              <feGaussianBlur stdDeviation="4.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Outer luminous cyan arcade aura */}
          <path
            d="M 69 39 A 282 282 0 0 0 351 39"
            fill="none"
            stroke="#56f0ff"
            strokeWidth="28"
            strokeLinecap="round"
            opacity="0.42"
            filter="url(#cyanGlow)"
          />

          {/* Crisp dark navy cartoon rim */}
          <path
            d="M 69 39 A 282 282 0 0 0 351 39"
            fill="none"
            stroke="#102247"
            strokeWidth="26"
            strokeLinecap="round"
          />

          {/* Main vibrant green -> yellow -> orange -> red bar */}
          <path
            d="M 69 39 A 282 282 0 0 0 351 39"
            fill="none"
            stroke="url(#smileArcGrad)"
            strokeWidth="19"
            strokeLinecap="round"
          />

          {/* Gloss specular strip along top edge */}
          <path
            d="M 73 36 A 282 282 0 0 0 347 36"
            fill="none"
            stroke="rgba(255,255,255,0.48)"
            strokeWidth="5.5"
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

          {/* Crisp Glossy Green Downward Triangle Pointer (matching clean reference!) */}
          <g transform={`translate(${pointer.x}, ${pointer.y}) rotate(${pointer.angleDeg})`}>
            <polygon
              points="0,8 -11,-17 11,-17"
              fill="#6af035"
              stroke="#102914"
              strokeWidth="2.8"
              strokeLinejoin="round"
            />
            <polygon points="0,3 -6,-13 6,-13" fill="#c7ff78" opacity="0.6" />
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
