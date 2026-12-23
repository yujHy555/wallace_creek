import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  GripHorizontal,
  Palette,
  RotateCcw,
  Shirt,
  Shuffle,
  Sparkles,
  Tag,
  User,
  X,
} from 'lucide-react';
import {
  CAP_SKINS,
  DEFAULT_PLAYER_APPEARANCE,
  getCapSkinPreset,
  type CapSkinPreset,
  type PlayerAppearanceSettings,
} from '../golf/playerCustomizer';
import { golfAudio } from '../golf/golfAudio';

export type CustomizePieSliceId = 'hat' | 'shirt' | 'pants' | 'shoes' | 'cap_tint' | 'hair';

interface CustomizePieMenuProps {
  open: boolean;
  playerAppearance: PlayerAppearanceSettings;
  compact?: boolean;
  onUpdatePlayerAppearance: (partial: Partial<PlayerAppearanceSettings>) => void;
  onClose: () => void;
}

interface ColorSwatch {
  name: string;
  hex: string;
}

const SHIRT_SWATCHES: readonly ColorSwatch[] = [
  { name: 'Tour Navy', hex: '#3c68b2' },
  { name: 'Forest Pine', hex: '#266041' },
  { name: 'Wallace Orange', hex: '#e87822' },
  { name: 'Tour Crimson', hex: '#cf3438' },
  { name: 'Sky Azure', hex: '#2890e0' },
  { name: 'Crisp White', hex: '#eceff3' },
  { name: 'Sunburst Gold', hex: '#e8b62c' },
  { name: 'Slate Charcoal', hex: '#343e4e' },
];

const PANTS_SWATCHES: readonly ColorSwatch[] = [
  { name: 'Stone Grey', hex: '#e6eaec' },
  { name: 'Warm Khaki', hex: '#d4b88e' },
  { name: 'Tour Navy', hex: '#283d66' },
  { name: 'Crisp White', hex: '#f4f6f8' },
  { name: 'Pine Olive', hex: '#465e4c' },
  { name: 'Sandstone', hex: '#c8b398' },
  { name: 'Charcoal', hex: '#38414e' },
  { name: 'Espresso', hex: '#5b4636' },
];

const SHOE_SWATCHES: readonly ColorSwatch[] = [
  { name: 'Slate Navy', hex: '#4b6594' },
  { name: 'Crisp White', hex: '#eef2f5' },
  { name: 'Saddle Tan', hex: '#9e6b3f' },
  { name: 'Tour Black', hex: '#232830' },
  { name: 'Forest Pine', hex: '#2a5a40' },
  { name: 'Crimson', hex: '#b83236' },
];

const CAP_TINT_SWATCHES: readonly ColorSwatch[] = [
  { name: 'Wallace Blue', hex: '#2278d4' },
  { name: 'Forest Green', hex: '#2b5b41' },
  { name: 'Bright Orange', hex: '#f28224' },
  { name: 'Khaki Tan', hex: '#d4b17b' },
  { name: 'Tour Crimson', hex: '#d63b38' },
  { name: 'Clubhouse Ivory', hex: '#edf1f5' },
  { name: 'Deep Navy', hex: '#1f3666' },
  { name: 'Charcoal', hex: '#303744' },
];

const HAIR_SWATCHES: readonly ColorSwatch[] = [
  { name: 'Auburn', hex: '#8f5233' },
  { name: 'Chestnut', hex: '#523421' },
  { name: 'Golden Blonde', hex: '#caa052' },
  { name: 'Jet Black', hex: '#232428' },
  { name: 'Silver Grey', hex: '#a9b3be' },
  { name: 'Copper Red', hex: '#b44d2a' },
];

interface PieSliceDef {
  id: CustomizePieSliceId;
  label: string;
  keyNum: string;
  startDeg: number;
  endDeg: number;
}

// 6 symmetric 60-degree wedges starting centered at Top (-90 deg)
const PIE_SLICES: readonly PieSliceDef[] = [
  { id: 'hat', label: 'HATS', keyNum: '1', startDeg: -120, endDeg: -60 },
  { id: 'shirt', label: 'SHIRT', keyNum: '2', startDeg: -60, endDeg: 0 },
  { id: 'pants', label: 'PANTS', keyNum: '3', startDeg: 0, endDeg: 60 },
  { id: 'shoes', label: 'SHOES', keyNum: '4', startDeg: 60, endDeg: 120 },
  { id: 'cap_tint', label: 'CAP TINT', keyNum: '5', startDeg: 120, endDeg: 180 },
  { id: 'hair', label: 'HAIR', keyNum: '6', startDeg: 180, endDeg: 240 },
];

function polarToCartesian(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function describeAnnularWedge(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  startDeg: number,
  endDeg: number,
): string {
  const padDeg = 1.6;
  const a0 = startDeg + padDeg;
  const a1 = endDeg - padDeg;
  const pOut0 = polarToCartesian(cx, cy, rOuter, a0);
  const pOut1 = polarToCartesian(cx, cy, rOuter, a1);
  const pIn1 = polarToCartesian(cx, cy, rInner, a1);
  const pIn0 = polarToCartesian(cx, cy, rInner, a0);
  const largeArc = a1 - a0 > 180 ? 1 : 0;
  return [
    `M ${pOut0.x.toFixed(2)} ${pOut0.y.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${pOut1.x.toFixed(2)} ${pOut1.y.toFixed(2)}`,
    `L ${pIn1.x.toFixed(2)} ${pIn1.y.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${largeArc} 0 ${pIn0.x.toFixed(2)} ${pIn0.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length !== 6) return [120, 140, 180];
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return [120, 140, 180];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(hexA: string, hexB: string, t: number): string {
  const [r1, g1, b1] = parseHexRgb(hexA);
  const [r2, g2, b2] = parseHexRgb(hexB);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(r1 + (r2 - r1) * t);
  const g = clamp(g1 + (g2 - g1) * t);
  const b = clamp(b1 + (b2 - b1) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * High-craft 3/4 studio product-shot illustration of a Wallace Creek 6-panel athletic golf cap.
 * Designed to look like a collectible Pro-Shop merchandise photo with key/rim lighting,
 * fabric twill micro-texture, embroidered eyelets, snapback peek, curved stitched visor,
 * under-brim depth, studio contact shadow, and the official Wallace Creek crest badge.
 */
function CapProductShot({
  crownHex,
  brimHex,
  underBrimHex,
  seamHex,
  width = 148,
  hero = false,
}: {
  crownHex: string;
  brimHex: string;
  underBrimHex?: string;
  seamHex?: string;
  width?: number;
  hero?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const height = Math.round(width * 0.74);

  const crownLight = mixHex(crownHex, '#ffffff', 0.30);
  const crownMid = crownHex;
  const crownDark = mixHex(crownHex, '#08101d', 0.38);
  const crownDeep = mixHex(crownHex, '#050a14', 0.56);
  const seamCol = seamHex ?? mixHex(crownHex, '#070e1a', 0.44);

  const brimLight = mixHex(brimHex, '#ffffff', 0.28);
  const brimMid = brimHex;
  const brimDark = mixHex(brimHex, '#120a04', 0.32);
  const underCol = underBrimHex ?? mixHex(brimHex, '#140c06', 0.38);
  const underDeep = mixHex(underCol, '#05080f', 0.45);
  const btnLight = mixHex(brimHex, '#ffffff', 0.38);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 220 162"
      fill="none"
      className="overflow-visible select-none"
      aria-hidden="true"
    >
      <defs>
        {/* Studio pedestal floor contact shadow */}
        <radialGradient id={`capShadow_${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#020617" stopOpacity="0.68" />
          <stop offset="55%" stopColor="#020617" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#020617" stopOpacity="0" />
        </radialGradient>

        {/* Soft studio halo behind the cap */}
        <radialGradient id={`capHalo_${uid}`} cx="48%" cy="46%" r="52%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity={hero ? '0.26' : '0.16'} />
          <stop offset="55%" stopColor={crownLight} stopOpacity={hero ? '0.18' : '0.10'} />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>

        {/* 3D studio key-lit crown gradient (upper-left key light -> deep right/lower roll-off) */}
        <radialGradient id={`crownGrad_${uid}`} cx="34%" cy="28%" r="74%" fx="28%" fy="22%">
          <stop offset="0%" stopColor={crownLight} />
          <stop offset="42%" stopColor={crownMid} />
          <stop offset="82%" stopColor={crownDark} />
          <stop offset="100%" stopColor={crownDeep} />
        </radialGradient>

        {/* Subtle front panel structural sheen */}
        <linearGradient id={`frontSheen_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="45%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.18" />
        </linearGradient>

        {/* Pre-curved visor top surface directional sheen */}
        <linearGradient id={`visorGrad_${uid}`} x1="12%" y1="10%" x2="94%" y2="88%">
          <stop offset="0%" stopColor={brimLight} />
          <stop offset="38%" stopColor={brimMid} />
          <stop offset="85%" stopColor={brimDark} />
          <stop offset="100%" stopColor={mixHex(brimDark, '#000000', 0.18)} />
        </linearGradient>

        {/* Shaded under-brim curve gradient */}
        <linearGradient id={`underBrimGrad_${uid}`} x1="0%" y1="0%" x2="100%" y2="85%">
          <stop offset="0%" stopColor={underDeep} />
          <stop offset="52%" stopColor={underCol} />
          <stop offset="100%" stopColor={mixHex(underCol, '#ffffff', 0.10)} />
        </linearGradient>

        {/* Top squatchee button glossy gradient */}
        <radialGradient id={`btnGrad_${uid}`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor={btnLight} />
          <stop offset="55%" stopColor={brimMid} />
          <stop offset="100%" stopColor={brimDark} />
        </radialGradient>

        {/* Fine woven athletic cotton-twill texture pattern */}
        <pattern
          id={`twill_${uid}`}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(35)"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1.2" />
          <line x1="3" y1="0" x2="3" y2="6" stroke="#000000" strokeOpacity="0.07" strokeWidth="1.2" />
        </pattern>

        <clipPath id={`crownClip_${uid}`}>
          <path d="M 34 103 C 32 54, 62 24, 108 24 C 154 24, 178 52, 176 96 C 148 110, 76 113, 34 103 Z" />
        </clipPath>

        <filter id={`logoShadow_${uid}`} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="1.2" floodColor="#040814" floodOpacity="0.55" />
        </filter>
      </defs>

      {/* Studio backdrop spotlight & soft floor shadow */}
      <ellipse cx="110" cy="82" rx="96" ry="66" fill={`url(#capHalo_${uid})`} />
      <ellipse cx="114" cy="142" rx="88" ry="16" fill={`url(#capShadow_${uid})`} />
      <ellipse cx="118" cy="138" rx="64" ry="8.5" fill="#020617" fillOpacity="0.34" />

      {/* Rear snapback strap peeking subtly on far-left rear curve */}
      <path
        d="M 38 92 C 27 95, 25 104, 34 109 L 47 107 L 45 92 Z"
        fill={brimDark}
        stroke="#0a101e"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="32.5" cy="100.5" r="1.4" fill={brimLight} fillOpacity="0.85" />
      <circle cx="36.5" cy="101.8" r="1.4" fill={brimLight} fillOpacity="0.85" />

      {/* Interior dark cap opening shadow visible under rear hem */}
      <path
        d="M 37 103 C 62 117, 114 119, 152 108 C 122 102, 70 100, 37 103 Z"
        fill="#081020"
        fillOpacity="0.92"
      />

      {/* === 3/4 STRUCTURED 6-PANEL CROWN === */}
      <g clipPath={`url(#crownClip_${uid})`}>
        {/* Base 3D shaded crown */}
        <path
          d="M 34 103 C 32 54, 62 24, 108 24 C 154 24, 178 52, 176 96 C 148 110, 76 113, 34 103 Z"
          fill={`url(#crownGrad_${uid})`}
        />
        {/* Woven cotton twill fabric micro-grain */}
        <rect x="28" y="20" width="156" height="98" fill={`url(#twill_${uid})`} />

        {/* Faceted structural front-panel studio light catch */}
        <path
          d="M 108 24 C 138 25, 165 48, 173 92 C 148 97, 118 98, 94 96 C 95 58, 99 35, 108 24 Z"
          fill={`url(#frontSheen_${uid})`}
        />

        {/* Soft lower sweatband / brow ambient occlusion shadow above visor */}
        <path
          d="M 34 95 C 74 105, 138 103, 176 90 L 178 108 L 32 112 Z"
          fill="#050b18"
          fillOpacity="0.28"
        />

        {/* Crisp studio rim highlight tracing upper-left crown curve */}
        <path
          d="M 42 84 C 44 48, 69 29, 106 28"
          stroke="#ffffff"
          strokeOpacity="0.34"
          strokeWidth="3.2"
          strokeLinecap="round"
        />

        {/* 6-Panel Meridian Seam Lines (double-pass groove + soft topstitch highlight) */}
        <g strokeLinecap="round" fill="none">
          {/* Far-left rear panel seam */}
          <path d="M 106 26 C 72 34, 52 62, 48 104" stroke={seamCol} strokeOpacity="0.65" strokeWidth="1.9" />
          <path
            d="M 105 27 C 71 35, 51 63, 47 104"
            stroke="#ffffff"
            strokeOpacity="0.18"
            strokeWidth="0.9"
            strokeDasharray="3 2.5"
          />

          {/* Side-front panel seam */}
          <path d="M 108 26 C 92 44, 86 70, 88 104" stroke={seamCol} strokeOpacity="0.72" strokeWidth="2.0" />
          <path
            d="M 109.5 26 C 93.5 44, 87.5 70, 89.5 104"
            stroke="#ffffff"
            strokeOpacity="0.22"
            strokeWidth="0.9"
            strokeDasharray="3 2.5"
          />

          {/* Center forehead seam (between the 2 structured front panels!) */}
          <path d="M 109 26 C 127 40, 139 66, 141 96" stroke={seamCol} strokeOpacity="0.68" strokeWidth="2.0" />
          <path
            d="M 107.5 26 C 125.5 40, 137.5 66, 139.5 96"
            stroke="#ffffff"
            strokeOpacity="0.22"
            strokeWidth="0.9"
            strokeDasharray="3 2.5"
          />

          {/* Far-right side seam */}
          <path d="M 111 26 C 145 35, 166 58, 171 94" stroke={seamCol} strokeOpacity="0.58" strokeWidth="1.8" />
        </g>

        {/* Embroidered Ventilation Eyelets (stitched ring + dark core) */}
        {[
          { cx: 70, cy: 56, rx: 3.1, ry: 3.6, rot: -18 },
          { cx: 109, cy: 49, rx: 3.3, ry: 3.6, rot: -4 },
          { cx: 147, cy: 52, rx: 3.0, ry: 3.4, rot: 14 },
        ].map((e, idx) => (
          <g key={idx} transform={`rotate(${e.rot} ${e.cx} ${e.cy})`}>
            <ellipse
              cx={e.cx}
              cy={e.cy}
              rx={e.rx + 1.3}
              ry={e.ry + 1.3}
              fill="none"
              stroke={seamCol}
              strokeOpacity="0.75"
              strokeWidth="1.6"
            />
            <ellipse cx={e.cx} cy={e.cy} rx={e.rx} ry={e.ry} fill="#08101f" fillOpacity="0.78" />
            <ellipse
              cx={e.cx - 0.5}
              cy={e.cy - 0.5}
              rx={e.rx + 1.1}
              ry={e.ry + 1.1}
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.24"
              strokeWidth="0.8"
            />
          </g>
        ))}

        {/* Official Wallace Creek Forehead Crest Badge (conforms along 3/4 front panel!) */}
        <g transform="translate(131, 73) rotate(-5) skewX(-6)" filter={`url(#logoShadow_${uid})`}>
          <image
            href="/assets/ui/wallace-logo.png"
            x="-31"
            y="-18"
            width="62"
            height="36"
            preserveAspectRatio="xMidYMid meet"
          />
        </g>
      </g>

      {/* Clean outer crown silhouette edge stroke */}
      <path
        d="M 34 103 C 32 54, 62 24, 108 24 C 154 24, 178 52, 176 96 C 148 110, 76 113, 34 103 Z"
        fill="none"
        stroke="#091122"
        strokeOpacity="0.82"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* Domed Top Squatchee Button */}
      <ellipse cx="108" cy="27.5" rx="11.5" ry="4.5" fill="#060c18" fillOpacity="0.42" />
      <ellipse
        cx="108"
        cy="24.5"
        rx="10.5"
        ry="5.4"
        fill={`url(#btnGrad_${uid})`}
        stroke="#091122"
        strokeWidth="1.7"
      />
      <ellipse cx="105" cy="22.8" rx="4.2" ry="1.8" fill="#ffffff" fillOpacity="0.45" />

      {/* === 3/4 PRE-CURVED HORSESHOE ATHLETIC VISOR === */}
      {/* Shaded under-brim visible beneath the arched bill */}
      <path
        d="M 76 105 C 110 116, 166 127, 200 124 C 204 123, 206 120, 205 117 C 174 109, 120 100, 76 105 Z"
        fill={`url(#underBrimGrad_${uid})`}
        stroke="#091122"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />

      {/* Main Curved Top Visor Surface */}
      <path
        d="M 65 98 C 96 84, 144 82, 176 93 C 194 99, 208 110, 206 119 C 203 127, 166 125, 126 118 C 94 112, 72 106, 65 98 Z"
        fill={`url(#visorGrad_${uid})`}
        stroke="#091122"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* Soft specular sheen riding along the upper arch of the visor */}
      <path
        d="M 80 96 C 112 87, 152 88, 184 101 C 194 105, 199 111, 198 114 C 174 106, 126 101, 80 96 Z"
        fill="#ffffff"
        fillOpacity="0.22"
      />

      {/* 4 Concentric Visor Topstitching Arcs */}
      <g fill="none" strokeLinecap="round" strokeDasharray="3.8 3.2">
        <path
          d="M 79 101 C 112 91, 154 92, 189 107"
          stroke="#120b05"
          strokeOpacity="0.30"
          strokeWidth="1.2"
        />
        <path
          d="M 86 105 C 120 96, 162 98, 196 112"
          stroke="#120b05"
          strokeOpacity="0.30"
          strokeWidth="1.2"
        />
        <path
          d="M 94 109 C 128 102, 168 105, 200 116"
          stroke="#120b05"
          strokeOpacity="0.28"
          strokeWidth="1.2"
        />
        <path
          d="M 104 113 C 138 108, 174 111, 202 120"
          stroke="#ffffff"
          strokeOpacity="0.24"
          strokeWidth="1.0"
        />
      </g>

      {/* Crisp leading visor lip bevel highlight */}
      <path
        d="M 68 100 C 98 112, 164 124, 202 121"
        stroke="#ffffff"
        strokeOpacity="0.32"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/** Studio-shaded Golf Polo / Sweater product preview */
function ShirtProductShot({ hex, size = 62 }: { hex: string; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const hi = mixHex(hex, '#ffffff', 0.28);
  const lo = mixHex(hex, '#070e1c', 0.36);
  const collar = mixHex(hex, '#0a1428', 0.24);
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`shGrad_${uid}`} x1="18%" y1="10%" x2="88%" y2="92%">
          <stop offset="0%" stopColor={hi} />
          <stop offset="48%" stopColor={hex} />
          <stop offset="100%" stopColor={lo} />
        </linearGradient>
      </defs>
      <ellipse cx="44" cy="79" rx="28" ry="5.5" fill="#020617" fillOpacity="0.42" />
      {/* Sleeves & torso silhouette */}
      <path
        d="M 28 16 L 10 30 L 18 45 L 26 39 L 25 75 C 36 78, 52 78, 63 75 L 62 39 L 70 45 L 78 30 L 60 16 L 52 13 C 48 21, 40 21, 36 13 Z"
        fill={`url(#shGrad_${uid})`}
        stroke="#0b1324"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Subtle studio chest highlight */}
      <path
        d="M 29 22 C 36 27, 48 27, 56 22 L 54 44 C 46 47, 36 47, 29 43 Z"
        fill="#ffffff"
        fillOpacity="0.14"
      />
      {/* Folded polo collar */}
      <path
        d="M 35 13 L 44 25 L 30 23 Z M 53 13 L 44 25 L 58 23 Z"
        fill={collar}
        stroke="#0b1324"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Button placket & 3 crisp white buttons */}
      <rect x="41.8" y="23" width="4.4" height="19" rx="2" fill={lo} fillOpacity="0.65" />
      <circle cx="44" cy="28" r="1.4" fill="#f8fafc" />
      <circle cx="44" cy="33.5" r="1.4" fill="#f8fafc" />
      <circle cx="44" cy="39" r="1.4" fill="#f8fafc" />
    </svg>
  );
}

/** Studio-shaded Tailored Golf Trousers product preview */
function PantsProductShot({ hex, size = 62 }: { hex: string; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const hi = mixHex(hex, '#ffffff', 0.25);
  const lo = mixHex(hex, '#09101e', 0.34);
  const belt = mixHex(hex, '#0d1524', 0.45);
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`ptGrad_${uid}`} x1="15%" y1="5%" x2="85%" y2="95%">
          <stop offset="0%" stopColor={hi} />
          <stop offset="48%" stopColor={hex} />
          <stop offset="100%" stopColor={lo} />
        </linearGradient>
      </defs>
      <ellipse cx="44" cy="80" rx="24" ry="5" fill="#020617" fillOpacity="0.42" />
      {/* Tailored trousers silhouette */}
      <path
        d="M 25 12 L 63 12 L 66 76 L 49 76 L 44 37 L 39 76 L 22 76 Z"
        fill={`url(#ptGrad_${uid})`}
        stroke="#0b1324"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Waistband & belt detail */}
      <rect x="25" y="12" width="38" height="7" rx="1.5" fill={belt} fillOpacity="0.55" />
      <rect x="41" y="12.5" width="6" height="6" rx="1" fill="#e2e8f0" stroke="#0b1324" strokeWidth="1" />
      {/* Crisp pressed front crease highlights */}
      <path d="M 33 24 L 30 72 M 55 24 L 58 72" stroke="#ffffff" strokeOpacity="0.30" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M 44 20 L 44 36" stroke="#09101e" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** Sleek 3/4 Side-Profile Athletic Golf Shoe product preview */
function ShoeProductShot({ hex, size = 66 }: { hex: string; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const hi = mixHex(hex, '#ffffff', 0.30);
  const lo = mixHex(hex, '#070d18', 0.40);
  return (
    <svg width={size} height={Math.round(size * 0.72)} viewBox="0 0 96 68" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={`shoeGrad_${uid}`} x1="15%" y1="10%" x2="88%" y2="85%">
          <stop offset="0%" stopColor={hi} />
          <stop offset="50%" stopColor={hex} />
          <stop offset="100%" stopColor={lo} />
        </linearGradient>
      </defs>
      <ellipse cx="49" cy="60" rx="38" ry="6.5" fill="#020617" fillOpacity="0.46" />
      {/* Sculpted golf shoe upper */}
      <path
        d="M 14 44 C 13 30, 18 18, 28 16 C 34 24, 42 25, 49 20 C 57 28, 69 33, 81 36 C 87 38, 89 44, 86 48 L 15 48 Z"
        fill={`url(#shoeGrad_${uid})`}
        stroke="#0b1324"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Upper studio highlight */}
      <path
        d="M 22 28 C 36 33, 56 36, 78 40"
        stroke="#ffffff"
        strokeOpacity="0.28"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      {/* Crisp white laces */}
      <path
        d="M 50 25 L 55 29 M 55 29 L 60 32.5 M 60 33 L 65 36"
        stroke="#f8fafc"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Clean athletic white midsole */}
      <path
        d="M 13 46 L 86 46 C 88 49, 87 54, 82 55 L 18 55 C 13 54, 12 50, 13 46 Z"
        fill="#f1f5f9"
        stroke="#0b1324"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Subtle outsole traction cleats */}
      <path
        d="M 22 55 L 25 58 L 28 55 M 36 55 L 39 58 L 42 55 M 58 55 L 61 58 L 64 55 M 72 55 L 75 58 L 78 55"
        fill="#64748b"
      />
    </svg>
  );
}

/** Stylized Sculpted Hair Crest product preview */
function HairProductShot({ hex, size = 56 }: { hex: string; size?: number }) {
  const uid = useId().replace(/:/g, '');
  const hi = mixHex(hex, '#ffffff', 0.34);
  const lo = mixHex(hex, '#090605', 0.42);
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id={`hairGrad_${uid}`} cx="35%" cy="28%" r="70%">
          <stop offset="0%" stopColor={hi} />
          <stop offset="48%" stopColor={hex} />
          <stop offset="100%" stopColor={lo} />
        </radialGradient>
      </defs>
      <ellipse cx="40" cy="68" rx="26" ry="6" fill="#020617" fillOpacity="0.4" />
      <path
        d="M 14 54 C 11 32, 22 14, 42 13 C 58 12, 68 24, 67 44 C 66 56, 56 62, 46 58 C 40 50, 31 52, 22 60 C 17 61, 15 58, 14 54 Z"
        fill={`url(#hairGrad_${uid})`}
        stroke="#0b1324"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {/* Glossy sculpted wave highlight */}
      <path
        d="M 22 36 C 28 22, 44 19, 57 26"
        stroke="#ffffff"
        strokeOpacity="0.36"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M 26 46 C 34 36, 48 34, 59 40"
        stroke="#ffffff"
        strokeOpacity="0.18"
        strokeWidth="2.0"
        strokeLinecap="round"
      />
    </svg>
  );
}

export const CustomizePieMenu: React.FC<CustomizePieMenuProps> = ({
  open,
  playerAppearance,
  compact = false,
  onUpdatePlayerAppearance,
  onClose,
}) => {
  const [activeSlice, setActiveSlice] = useState<CustomizePieSliceId>('hat');
  const [hoveredSlice, setHoveredSlice] = useState<CustomizePieSliceId | null>(null);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    baseRect: DOMRect;
  } | null>(null);

  // Clamp dragged position so the Customize Pie Menu always stays reachable inside the viewport
  const clampOffset = useCallback((nx: number, ny: number, baseRect: DOMRect): { x: number; y: number } => {
    const margin = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const minDx = margin - baseRect.left;
    const maxDx = vw - margin - baseRect.right;
    const minDy = margin - baseRect.top;
    const maxDy = vh - margin - baseRect.bottom;
    const clampedX = minDx <= maxDx ? Math.max(minDx, Math.min(maxDx, nx)) : 0;
    const clampedY = minDy <= maxDy ? Math.max(minDy, Math.min(maxDy, ny)) : 0;
    return { x: clampedX, y: clampedY };
  }, []);

  // Re-clamp on window resize so the menu never gets stuck off-screen
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      const el = menuContainerRef.current;
      if (!el) return;
      const cur = el.getBoundingClientRect();
      setDragOffset((prev) => {
        const baseRect = new DOMRect(cur.left - prev.x, cur.top - prev.y, cur.width, cur.height);
        return clampOffset(prev.x, prev.y, baseRect);
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open, clampOffset]);

  const onDragStart = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      // Never hijack clicks on interactive buttons/inputs inside the header
      if ((e.target as HTMLElement).closest('button, input, label')) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const el = menuContainerRef.current;
      if (!el) return;
      e.preventDefault();
      e.stopPropagation();
      const cur = el.getBoundingClientRect();
      const baseRect = new DOMRect(cur.left - dragOffset.x, cur.top - dragOffset.y, cur.width, cur.height);
      dragStateRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        originX: dragOffset.x,
        originY: dragOffset.y,
        baseRect,
      };
      setIsDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported
      }
    },
    [dragOffset],
  );

  const onDragMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const st = dragStateRef.current;
      if (!st || st.pointerId !== e.pointerId) return;
      e.preventDefault();
      e.stopPropagation();
      const nx = st.originX + (e.clientX - st.startClientX);
      const ny = st.originY + (e.clientY - st.startClientY);
      setDragOffset(clampOffset(nx, ny, st.baseRect));
    },
    [clampOffset],
  );

  const onDragEnd = useCallback((e: React.PointerEvent<HTMLElement>) => {
    const st = dragStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    dragStateRef.current = null;
    setIsDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }
  }, []);

  // Number keys 1-6 jump straight to pie slices; Escape closes cleanly
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        golfAudio.playUiClick(460);
        onClose();
        return;
      }
      const match = PIE_SLICES.find((s) => e.key === s.keyNum);
      if (match) {
        e.preventDefault();
        e.stopPropagation();
        golfAudio.playUiClick(640);
        setActiveSlice(match.id);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  const activeSkin = getCapSkinPreset(playerAppearance.hatSkinId);

  const selectSlice = (id: CustomizePieSliceId) => {
    golfAudio.playUiClick(640);
    setActiveSlice(id);
  };

  const applyHatSkin = (skin: CapSkinPreset) => {
    golfAudio.playUiClick(740);
    onUpdatePlayerAppearance({
      hatEnabled: true,
      hatSkinId: skin.id,
      hatColorHex: skin.crownHex,
      hatBrimHex: skin.brimHex,
      hatRoughness: skin.roughness,
    });
  };

  const applyRandomOutfit = () => {
    golfAudio.playUiClick(780);
    const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];
    const skin = pick(CAP_SKINS);
    onUpdatePlayerAppearance({
      hatEnabled: true,
      hatSkinId: skin.id,
      hatColorHex: skin.crownHex,
      hatBrimHex: skin.brimHex,
      hatRoughness: skin.roughness,
      shirtHex: pick(SHIRT_SWATCHES).hex,
      pantsHex: pick(PANTS_SWATCHES).hex,
      shoesHex: pick(SHOE_SWATCHES).hex,
    });
  };

  const resetOutfit = () => {
    golfAudio.playUiClick(520);
    onUpdatePlayerAppearance({ ...DEFAULT_PLAYER_APPEARANCE });
  };

  const getSlicePreviewColor = (id: CustomizePieSliceId): string => {
    switch (id) {
      case 'hat':
        return playerAppearance.hatEnabled ? playerAppearance.hatColorHex : '#64748b';
      case 'shirt':
        return playerAppearance.shirtHex;
      case 'pants':
        return playerAppearance.pantsHex;
      case 'shoes':
        return playerAppearance.shoesHex;
      case 'cap_tint':
        return playerAppearance.hatBrimHex;
      case 'hair':
        return playerAppearance.hairHex;
    }
  };

  const renderProductSwatchGrid = (
    title: string,
    currentHex: string,
    swatches: readonly ColorSwatch[],
    onPick: (hex: string) => void,
    kind: 'shirt' | 'pants' | 'shoes' | 'hair' | 'fabric',
  ) => {
    const cols = kind === 'shoes' || kind === 'hair' ? 'grid-cols-3' : 'grid-cols-4';
    return (
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black tracking-wider text-sky-200 uppercase">{title}</span>
          <label
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800/95 border border-white/25 text-[10.5px] font-black text-white cursor-pointer hover:brightness-110"
            title="Pick any custom color"
          >
            <span>CUSTOM</span>
            <input
              type="color"
              value={currentHex}
              onInput={(e) => onPick((e.target as HTMLInputElement).value)}
              onChange={(e) => onPick(e.target.value)}
              className="w-6 h-4 rounded cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
        </div>

        <div className={`grid ${cols} gap-2.5`}>
          {swatches.map((sw) => {
            const isSelected = currentHex.toLowerCase() === sw.hex.toLowerCase();
            return (
              <button
                key={sw.name}
                type="button"
                onClick={() => {
                  golfAudio.playUiClick(700);
                  onPick(sw.hex);
                }}
                className={`group flex flex-col items-center justify-between gap-1.5 p-2 rounded-2xl border transition-all duration-150 cursor-pointer active:scale-95 ${
                  isSelected
                    ? 'bg-gradient-to-b from-sky-500/35 to-blue-900/55 border-yellow-300 ring-2 ring-yellow-300/80 shadow-[0_8px_22px_rgba(56,189,248,0.35)]'
                    : 'bg-gradient-to-b from-slate-800/80 to-slate-950/90 border-white/15 hover:border-sky-300/65 hover:from-slate-700/85 hover:to-slate-900/95'
                }`}
                title={sw.name}
              >
                <div className="flex items-center justify-center transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:scale-105">
                  {kind === 'shirt' && <ShirtProductShot hex={sw.hex} size={compact ? 50 : 62} />}
                  {kind === 'pants' && <PantsProductShot hex={sw.hex} size={compact ? 50 : 62} />}
                  {kind === 'shoes' && <ShoeProductShot hex={sw.hex} size={compact ? 64 : 78} />}
                  {kind === 'hair' && <HairProductShot hex={sw.hex} size={compact ? 50 : 62} />}
                  {kind === 'fabric' && (
                    <span
                      className="w-11 h-11 rounded-2xl border-2 border-white/85 shadow-[inset_0_4px_10px_rgba(255,255,255,0.38),inset_0_-4px_10px_rgba(0,0,0,0.45),0_4px_12px_rgba(0,0,0,0.45)] block"
                      style={{ backgroundColor: sw.hex }}
                    />
                  )}
                </div>
                <span className="text-[10px] font-black text-white/95 leading-tight text-center truncate w-full">
                  {sw.name}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const wheelSize = compact ? 236 : 316;
  const cx = 170;
  const cy = 170;
  const rInner = 56;
  const rOuter = 152;

  return (
    <div
      className={`fixed z-50 pointer-events-none flex ${
        compact
          ? 'inset-0 items-center justify-center p-2 bg-slate-950/35'
          : 'inset-y-0 right-4 lg:right-8 items-center justify-end'
      }`}
      aria-label="Player Customize Pie Menu"
    >
      <div
        ref={menuContainerRef}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        style={{
          transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
          willChange: isDragging ? 'transform' : undefined,
        }}
        className={`pointer-events-auto flex ${
          compact ? 'flex-row items-center gap-2.5 max-w-[97vw]' : 'flex-col xl:flex-row items-center gap-4'
        }`}
      >
        {/* === RADIAL 6-SLICE PIE WHEEL === */}
        <div className="relative flex flex-col items-center select-none shrink-0">
          <div
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            onDoubleClick={() => setDragOffset({ x: 0, y: 0 })}
            title="Drag to move Customize Menu (double-click to reset position)"
            className={`mb-1.5 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-950/90 border-2 shadow-xl text-white touch-none select-none transition-colors ${
              isDragging
                ? 'cursor-grabbing border-yellow-300 ring-2 ring-yellow-300/60'
                : 'cursor-grab border-sky-300/65 hover:border-yellow-300/80'
            }`}
          >
            <GripHorizontal className="w-4 h-4 text-sky-300 shrink-0" />
            <Sparkles className="w-3.5 h-3.5 text-yellow-300 shrink-0" />
            <span className="text-xs font-black tracking-wider uppercase arcade-text-shadow">
              CUSTOMIZE PLAYER
            </span>
            <span className="px-1.5 py-0.5 rounded bg-yellow-300/20 border border-yellow-300/60 text-[10px] font-black text-yellow-200">
              P
            </span>
          </div>

          <div
            className="relative drop-shadow-[0_18px_36px_rgba(0,0,0,0.68)]"
            style={{ width: wheelSize, height: wheelSize }}
          >
            <svg viewBox="0 0 340 340" className="w-full h-full overflow-visible">
              <defs>
                <radialGradient id="pieWedgeIdle" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#1e3a78" stopOpacity="0.94" />
                  <stop offset="100%" stopColor="#0f214a" stopOpacity="0.96" />
                </radialGradient>
                <radialGradient id="pieWedgeActive" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#2b7be4" stopOpacity="0.98" />
                  <stop offset="100%" stopColor="#14438e" stopOpacity="0.98" />
                </radialGradient>
              </defs>

              {/* Outer glossy arcade rim */}
              <circle
                cx={cx}
                cy={cy}
                r={rOuter + 6}
                fill="rgba(8, 19, 44, 0.72)"
                stroke="rgba(147, 213, 255, 0.65)"
                strokeWidth="3"
              />

              {PIE_SLICES.map((slice) => {
                const isActive = activeSlice === slice.id;
                const isHover = hoveredSlice === slice.id;
                const midDeg = (slice.startDeg + slice.endDeg) * 0.5;
                const labelPos = polarToCartesian(cx, cy, 104, midDeg);
                const dotPos = polarToCartesian(cx, cy, 136, midDeg);
                const previewHex = getSlicePreviewColor(slice.id);

                return (
                  <g
                    key={slice.id}
                    className="cursor-pointer transition-transform duration-150"
                    onMouseEnter={() => setHoveredSlice(slice.id)}
                    onMouseLeave={() => setHoveredSlice(null)}
                    onClick={() => selectSlice(slice.id)}
                  >
                    <path
                      d={describeAnnularWedge(cx, cy, rInner, isActive ? rOuter + 5 : rOuter, slice.startDeg, slice.endDeg)}
                      fill={isActive ? 'url(#pieWedgeActive)' : 'url(#pieWedgeIdle)'}
                      stroke={isActive ? '#fde047' : isHover ? '#7dd3fc' : 'rgba(148, 197, 255, 0.45)'}
                      strokeWidth={isActive ? 3.5 : 2}
                    />
                    {/* Larger live garment/cap color gem */}
                    <circle
                      cx={dotPos.x}
                      cy={dotPos.y}
                      r={10}
                      fill={previewHex}
                      stroke="#ffffff"
                      strokeWidth="2.4"
                    />
                    {/* Slice title */}
                    <text
                      x={labelPos.x}
                      y={labelPos.y - 4}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill={isActive ? '#fef08a' : '#ffffff'}
                      fontSize="13"
                      fontWeight="900"
                      letterSpacing="0.6"
                      style={{ pointerEvents: 'none', textShadow: '0 2px 4px rgba(0,0,0,0.85)' }}
                    >
                      {slice.label}
                    </text>
                    {/* Quick number hotkey hint */}
                    <text
                      x={labelPos.x}
                      y={labelPos.y + 13}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="rgba(186, 230, 253, 0.88)"
                      fontSize="10.5"
                      fontWeight="800"
                      style={{ pointerEvents: 'none' }}
                    >
                      [{slice.keyNum}]
                    </text>
                  </g>
                );
              })}
            </svg>

            {/* Center Hub Close Button */}
            <button
              type="button"
              onClick={() => {
                golfAudio.playUiClick(460);
                onClose();
              }}
              className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[31%] h-[31%] rounded-full bg-gradient-to-b from-slate-800 to-slate-950 border-[3px] border-yellow-300/90 hover:brightness-115 active:scale-95 text-white flex flex-col items-center justify-center gap-0.5 shadow-2xl cursor-pointer"
              title="Close Customize Menu (P or Esc)"
            >
              <X className="w-5 h-5 text-yellow-300" strokeWidth={3} />
              <span className="text-[10px] font-black tracking-wider uppercase leading-none">DONE</span>
            </button>
          </div>
        </div>

        {/* === ACTIVE PIE SLICE PRO-SHOP SHOWCASE PANEL === */}
        <div
          className={`arcade-card rounded-3xl p-4 text-white shadow-2xl border-2 border-sky-300/70 ${
            compact
              ? 'w-[340px] max-h-[88dvh] overflow-y-auto'
              : 'w-[410px] sm:w-[460px] max-h-[88dvh] overflow-y-auto'
          }`}
          style={{ background: 'rgba(9, 21, 52, 0.95)' }}
        >
          {/* Draggable Panel Header */}
          <div
            onPointerDown={onDragStart}
            onPointerMove={onDragMove}
            onPointerUp={onDragEnd}
            onPointerCancel={onDragEnd}
            onDoubleClick={() => setDragOffset({ x: 0, y: 0 })}
            title="Drag header to move menu (double-click to reset position)"
            className={`flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-sky-300/25 touch-none select-none ${
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <GripHorizontal className="w-4 h-4 text-sky-300/80 shrink-0" />
              {activeSlice === 'hat' && <Sparkles className="w-4 h-4 text-yellow-300 shrink-0" />}
              {activeSlice === 'shirt' && <Shirt className="w-4 h-4 text-sky-300 shrink-0" />}
              {activeSlice === 'pants' && <Shirt className="w-4 h-4 text-emerald-300 shrink-0" />}
              {activeSlice === 'shoes' && <Palette className="w-4 h-4 text-amber-300 shrink-0" />}
              {activeSlice === 'cap_tint' && <Palette className="w-4 h-4 text-orange-300 shrink-0" />}
              {activeSlice === 'hair' && <User className="w-4 h-4 text-rose-300 shrink-0" />}
              <span className="text-[15px] font-black tracking-wider text-yellow-300 uppercase arcade-text-shadow truncate">
                {activeSlice === 'hat' && 'PRO SHOP · GOLF CAPS'}
                {activeSlice === 'shirt' && 'SWEATER & POLO'}
                {activeSlice === 'pants' && 'GOLF TROUSERS'}
                {activeSlice === 'shoes' && 'GOLF SHOES'}
                {activeSlice === 'cap_tint' && 'CUSTOM CAP STUDIO'}
                {activeSlice === 'hair' && 'HAIR & QUICK STYLE'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={applyRandomOutfit}
                className="p-1.5 rounded-xl bg-sky-500/25 hover:bg-sky-500/45 border border-sky-300/40 text-sky-100 cursor-pointer active:scale-95"
                title="Randomize Style"
              >
                <Shuffle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={resetOutfit}
                className="p-1.5 rounded-xl bg-slate-700/75 hover:bg-slate-600/85 border border-white/20 text-slate-100 cursor-pointer active:scale-95"
                title="Reset to Wallace Default"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  golfAudio.playUiClick(460);
                  onClose();
                }}
                className="p-1.5 rounded-xl bg-rose-500/30 hover:bg-rose-500/50 border border-rose-300/45 text-white cursor-pointer active:scale-95"
                title="Close (P / Esc)"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Slice 1: Pro-Shop Golf Cap Showcase (Hero Studio Pedestal + Large Product-Shot Cards) */}
          {activeSlice === 'hat' && (
            <div className="space-y-3">
              {/* Hero Featured Product Stage */}
              <div className="relative overflow-hidden rounded-2xl border border-sky-300/40 bg-[radial-gradient(ellipse_at_50%_20%,rgba(56,189,248,0.28),rgba(15,23,42,0.92)_72%)] px-3.5 py-2.5 shadow-inner">
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-yellow-300/20 border border-yellow-300/60 text-[9.5px] font-black tracking-wider text-yellow-200 uppercase">
                    <Tag className="w-2.5 h-2.5" />
                    {playerAppearance.hatEnabled ? 'EQUIPPED · TOUR EDITION' : 'NO CAP EQUIPPED'}
                  </span>
                  <span className="text-[10px] font-extrabold text-sky-200/85 uppercase tracking-wide">
                    6-PANEL STRUCTURED
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex-1 flex items-center justify-center py-0.5">
                    <CapProductShot
                      crownHex={playerAppearance.hatColorHex}
                      brimHex={playerAppearance.hatBrimHex}
                      underBrimHex={
                        playerAppearance.hatBrimHex.toLowerCase() === activeSkin.brimHex.toLowerCase()
                          ? activeSkin.underBrimHex
                          : undefined
                      }
                      seamHex={
                        playerAppearance.hatColorHex.toLowerCase() === activeSkin.crownHex.toLowerCase()
                          ? activeSkin.seamHex
                          : undefined
                      }
                      width={compact ? 148 : 196}
                      hero
                    />
                  </div>
                  <div className="w-[126px] sm:w-[144px] shrink-0 space-y-1.5 text-left">
                    <div className="text-sm sm:text-base font-black text-white leading-tight arcade-text-shadow">
                      {playerAppearance.hatEnabled ? activeSkin.name : 'Cap Removed'}
                    </div>
                    <div className="text-[10.5px] font-bold text-sky-200/90 leading-snug">
                      {playerAppearance.hatEnabled
                        ? activeSkin.subtitle
                        : 'Select any Pro Shop cap below to equip.'}
                    </div>
                    <div className="flex items-center gap-1.5 pt-1">
                      <span
                        className="w-4 h-4 rounded-full border border-white/80 shadow"
                        style={{ backgroundColor: playerAppearance.hatColorHex }}
                        title="Crown color"
                      />
                      <span
                        className="w-4 h-4 rounded-full border border-white/80 shadow"
                        style={{ backgroundColor: playerAppearance.hatBrimHex }}
                        title="Visor & strap color"
                      />
                      <span className="text-[9.5px] font-black text-emerald-300 tracking-wide uppercase ml-0.5">
                        IN BAG
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Large 2-Column Pro-Shop Product Cards */}
              <div className="grid grid-cols-2 gap-2.5">
                {CAP_SKINS.map((skin) => {
                  const selected =
                    playerAppearance.hatEnabled && playerAppearance.hatSkinId === skin.id;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => applyHatSkin(skin)}
                      className={`group relative overflow-hidden flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border text-center transition-all duration-150 cursor-pointer active:scale-[0.98] ${
                        selected
                          ? 'bg-[radial-gradient(ellipse_at_50%_18%,rgba(56,189,248,0.34),rgba(15,32,74,0.96)_76%)] border-yellow-300 ring-2 ring-yellow-300/80 shadow-[0_10px_24px_rgba(56,189,248,0.3)]'
                          : 'bg-[radial-gradient(ellipse_at_50%_20%,rgba(148,163,184,0.16),rgba(11,19,40,0.94)_76%)] border-white/15 hover:border-sky-300/70 hover:shadow-[0_10px_22px_rgba(0,0,0,0.45)]'
                      }`}
                    >
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-yellow-300 text-slate-950 text-[8.5px] font-black tracking-wider uppercase shadow">
                          WORN
                        </span>
                      )}
                      <div className="pt-1 transition-transform duration-200 group-hover:-translate-y-1 group-hover:scale-105">
                        <CapProductShot
                          crownHex={skin.crownHex}
                          brimHex={skin.brimHex}
                          underBrimHex={skin.underBrimHex}
                          seamHex={skin.seamHex}
                          width={compact ? 116 : 146}
                        />
                      </div>
                      <div className="w-full pt-0.5 border-t border-white/10">
                        <div className="text-xs font-black text-white leading-tight">{skin.name}</div>
                        <div className="text-[9.5px] font-bold text-sky-200/85 leading-tight mt-0.5">
                          {skin.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  golfAudio.playUiClick(520);
                  onUpdatePlayerAppearance({ hatEnabled: !playerAppearance.hatEnabled });
                }}
                className={`w-full py-2 px-3 rounded-xl text-xs font-black tracking-wide uppercase border transition cursor-pointer ${
                  !playerAppearance.hatEnabled
                    ? 'bg-amber-400/30 border-yellow-300 text-yellow-200'
                    : 'bg-slate-900/75 border-white/15 text-slate-200 hover:bg-slate-800/90'
                }`}
              >
                {playerAppearance.hatEnabled ? 'REMOVE CAP (PLAY NO HAT)' : 'NO HAT ACTIVE — TAP TO WEAR CAP'}
              </button>
            </div>
          )}

          {/* Slice 2: Shirt */}
          {activeSlice === 'shirt' &&
            renderProductSwatchGrid(
              'Sweater / Polo Collection',
              playerAppearance.shirtHex,
              SHIRT_SWATCHES,
              (hex) => onUpdatePlayerAppearance({ shirtHex: hex }),
              'shirt',
            )}

          {/* Slice 3: Pants */}
          {activeSlice === 'pants' &&
            renderProductSwatchGrid(
              'Tailored Golf Trousers',
              playerAppearance.pantsHex,
              PANTS_SWATCHES,
              (hex) => onUpdatePlayerAppearance({ pantsHex: hex }),
              'pants',
            )}

          {/* Slice 4: Shoes */}
          {activeSlice === 'shoes' &&
            renderProductSwatchGrid(
              'Tour Golf Shoes',
              playerAppearance.shoesHex,
              SHOE_SWATCHES,
              (hex) => onUpdatePlayerAppearance({ shoesHex: hex }),
              'shoes',
            )}

          {/* Slice 5: Custom Cap Crown & Visor Mix-and-Match with Live Studio Product Shot */}
          {activeSlice === 'cap_tint' && (
            <div className="space-y-3.5">
              <div className="flex items-center justify-center rounded-2xl border border-sky-300/35 bg-[radial-gradient(ellipse_at_50%_22%,rgba(56,189,248,0.24),rgba(15,23,42,0.92)_74%)] py-2 px-3">
                <CapProductShot
                  crownHex={playerAppearance.hatColorHex}
                  brimHex={playerAppearance.hatBrimHex}
                  width={compact ? 144 : 186}
                  hero
                />
              </div>
              {renderProductSwatchGrid(
                'Cap Crown Fabric',
                playerAppearance.hatColorHex,
                CAP_TINT_SWATCHES,
                (hex) => onUpdatePlayerAppearance({ hatEnabled: true, hatColorHex: hex }),
                'fabric',
              )}
              {renderProductSwatchGrid(
                'Visor, Button & Strap',
                playerAppearance.hatBrimHex,
                CAP_TINT_SWATCHES,
                (hex) => onUpdatePlayerAppearance({ hatEnabled: true, hatBrimHex: hex }),
                'fabric',
              )}
            </div>
          )}

          {/* Slice 6: Hair & Quick Presets */}
          {activeSlice === 'hair' && (
            <div className="space-y-3.5">
              {renderProductSwatchGrid(
                'Golfer Hair Color',
                playerAppearance.hairHex,
                HAIR_SWATCHES,
                (hex) => onUpdatePlayerAppearance({ hairHex: hex }),
                'hair',
              )}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={applyRandomOutfit}
                  className="arcade-btn-blue py-2.5 px-3 rounded-xl text-xs font-black text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Shuffle className="w-4 h-4" />
                  RANDOMIZE
                </button>
                <button
                  type="button"
                  onClick={resetOutfit}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/25 text-xs font-black text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  RESET
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
