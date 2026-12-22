import React, { useState } from 'react';
import { Gamepad2, Keyboard } from 'lucide-react';
import type { GamepadStatusInfo } from '../golf/gamepadController';

interface ControlsDiagramProps {
  gamepadStatus: GamepadStatusInfo;
}

export const ControlsDiagram: React.FC<ControlsDiagramProps> = ({ gamepadStatus }) => {
  const [view, setView] = useState<'gamepad' | 'keyboard'>('gamepad');

  return (
    <div className="space-y-4">
      {/* Live Controller Connection Pill + View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setView('gamepad')}
            className={`px-4 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition text-white arcade-text-shadow ${
              view === 'gamepad' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
            GAMEPAD / CONTROLLER
          </button>
          <button
            onClick={() => setView('keyboard')}
            className={`px-4 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition text-white arcade-text-shadow ${
              view === 'keyboard' ? 'arcade-btn-gold' : 'arcade-pill opacity-85 hover:opacity-100'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            KEYBOARD & MOUSE
          </button>
        </div>

        <div
          className={`px-3 py-1 rounded-full text-[11px] font-black flex items-center gap-2 border ${
            gamepadStatus.connected
              ? 'bg-emerald-500/25 border-emerald-300 text-emerald-200'
              : 'bg-slate-900/60 border-slate-600 text-slate-300'
          }`}
        >
          <span
            className={`w-2.5 h-2.5 rounded-full ${
              gamepadStatus.connected ? 'bg-lime-400 animate-pulse' : 'bg-slate-500'
            }`}
          />
          <span className="max-w-[220px] truncate">
            {gamepadStatus.connected ? `CONNECTED: ${gamepadStatus.name}` : 'CONNECT ANY XBOX / PS / PRO GAMEPAD'}
          </span>
        </div>
      </div>

      {view === 'gamepad' ? (
        <div className="bg-slate-950/55 rounded-2xl p-4 border border-sky-300/35 space-y-4">
          {/* Crisp Illustrated SVG Gamepad Diagram with Direct Callout Lines */}
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 760 350"
              className="w-full h-auto max-h-[300px] mx-auto select-none"
              role="img"
              aria-label="Gamepad Controls Diagram"
            >
              {/* Shoulder Bumpers & Triggers */}
              <rect x="220" y="54" width="76" height="22" rx="8" fill="#2563eb" stroke="#93c5fd" strokeWidth="2.5" />
              <text x="258" y="69" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="900">LT / L2</text>
              <rect x="225" y="80" width="78" height="20" rx="7" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="2.5" />
              <text x="264" y="94" textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="900">LB / L1</text>

              <rect x="464" y="54" width="76" height="22" rx="8" fill="#d97706" stroke="#fde68a" strokeWidth="2.5" />
              <text x="502" y="69" textAnchor="middle" fill="#fff" fontSize="11" fontWeight="900">RT / R2</text>
              <rect x="457" y="80" width="78" height="20" rx="7" fill="#1e3a8a" stroke="#60a5fa" strokeWidth="2.5" />
              <text x="496" y="94" textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="900">RB / R1</text>

              {/* Controller Shell Body */}
              <path
                d="M 225 102 C 200 102 180 124 166 178 L 152 248 C 146 276 168 296 192 288 C 212 282 228 256 248 232 L 312 228 L 448 228 L 512 232 C 532 256 548 282 568 288 C 592 296 614 276 608 248 L 594 178 C 580 124 560 102 535 102 Z"
                fill="#1e293b"
                stroke="#93c5fd"
                strokeWidth="3.5"
              />

              {/* Left Analog Stick (Aim & Height + L3) */}
              <circle cx="255" cy="154" r="27" fill="#0f172a" stroke="#4ade80" strokeWidth="3" />
              <circle cx="255" cy="154" r="17" fill="#22c55e" stroke="#dcfce7" strokeWidth="2" />
              <text x="255" y="158" textAnchor="middle" fill="#052e16" fontSize="11" fontWeight="900">L3</text>

              {/* D-Pad */}
              <rect x="294" y="186" width="16" height="44" rx="4" fill="#334155" stroke="#94a3b8" strokeWidth="2" />
              <rect x="280" y="200" width="44" height="16" rx="4" fill="#334155" stroke="#94a3b8" strokeWidth="2" />

              {/* Center View & Menu Buttons */}
              <rect x="342" y="148" width="26" height="14" rx="6" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
              <rect x="392" y="148" width="26" height="14" rx="6" fill="#475569" stroke="#cbd5e1" strokeWidth="2" />
              <circle cx="380" cy="130" r="10" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="2" />

              {/* Right Analog Stick (R3) */}
              <circle cx="445" cy="204" r="24" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.5" />
              <circle cx="445" cy="204" r="14" fill="#0284c7" stroke="#bae6fd" strokeWidth="2" />
              <text x="445" y="208" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="900">R3</text>

              {/* Face Buttons A / B / X / Y */}
              <circle cx="505" cy="130" r="13" fill="#eab308" stroke="#fef9c3" strokeWidth="2" />
              <text x="505" y="134" textAnchor="middle" fill="#1e293b" fontSize="12" fontWeight="900">Y</text>

              <circle cx="477" cy="156" r="13" fill="#2563eb" stroke="#bfdbfe" strokeWidth="2" />
              <text x="477" y="160" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="900">X</text>

              <circle cx="533" cy="156" r="13" fill="#dc2626" stroke="#fecaca" strokeWidth="2" />
              <text x="533" y="160" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="900">B</text>

              <circle cx="505" cy="182" r="14" fill="#16a34a" stroke="#bbf7d0" strokeWidth="2.5" />
              <text x="505" y="187" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="900">A</text>

              {/* === LEFT CALLOUTS === */}
              <line x1="220" y1="64" x2="150" y2="34" stroke="#60a5fa" strokeWidth="2" />
              <text x="142" y="32" textAnchor="end" fill="#93c5fd" fontSize="11" fontWeight="900">LT / L2 · HOLD</text>
              <text x="142" y="46" textAnchor="end" fill="#fff" fontSize="11" fontWeight="700">Fine Precision Aim</text>

              <line x1="225" y1="90" x2="150" y2="86" stroke="#fde047" strokeWidth="2" />
              <text x="142" y="84" textAnchor="end" fill="#fde047" fontSize="11" fontWeight="900">LB / L1</text>
              <text x="142" y="98" textAnchor="end" fill="#fff" fontSize="11" fontWeight="700">Longer Club</text>

              <line x1="228" y1="154" x2="150" y2="154" stroke="#4ade80" strokeWidth="2" />
              <text x="142" y="142" textAnchor="end" fill="#86efac" fontSize="11" fontWeight="900">LEFT STICK / D-PAD</text>
              <text x="142" y="156" textAnchor="end" fill="#fff" fontSize="10.5" fontWeight="700">Aim L/R & Loft Up/Down</text>
              <text x="142" y="170" textAnchor="end" fill="#fcd34d" fontSize="10.5" fontWeight="900">Push Down (≤50m): Backspin!</text>
              <text x="142" y="184" textAnchor="end" fill="#a7f3d0" fontSize="10" fontWeight="700">Click L3: Green Grid</text>

              <line x1="355" y1="162" x2="310" y2="305" stroke="#cbd5e1" strokeWidth="1.8" strokeDasharray="4 3" />
              <text x="305" y="318" textAnchor="end" fill="#e2e8f0" fontSize="11" fontWeight="900">VIEW / SELECT: Mulligan</text>

              {/* === RIGHT CALLOUTS === */}
              <line x1="540" y1="64" x2="610" y2="34" stroke="#fbbf24" strokeWidth="2" />
              <text x="618" y="32" textAnchor="start" fill="#fcd34d" fontSize="11" fontWeight="900">RT / R2 · ALT BACKSPIN</text>
              <text x="618" y="46" textAnchor="start" fill="#fff" fontSize="11" fontWeight="700">50m Backspin Boost</text>

              <line x1="535" y1="90" x2="610" y2="86" stroke="#fde047" strokeWidth="2" />
              <text x="618" y="84" textAnchor="start" fill="#fde047" fontSize="11" fontWeight="900">RB / R1</text>
              <text x="618" y="98" textAnchor="start" fill="#fff" fontSize="11" fontWeight="700">Shorter Club</text>

              <line x1="518" y1="130" x2="610" y2="130" stroke="#fde047" strokeWidth="2" />
              <text x="618" y="134" textAnchor="start" fill="#fef08a" fontSize="11" fontWeight="900">Y / ▲ · Scout Green Cam</text>

              <line x1="546" y1="156" x2="610" y2="160" stroke="#f87171" strokeWidth="2" />
              <text x="618" y="164" textAnchor="start" fill="#fca5a5" fontSize="11" fontWeight="900">B / ● · Back Step / Cancel</text>

              <line x1="519" y1="184" x2="610" y2="196" stroke="#4ade80" strokeWidth="2.5" />
              <text x="618" y="196" textAnchor="start" fill="#86efac" fontSize="11.5" fontWeight="900">A / ✕ · Confirm & 3-Click Swing!</text>

              <line x1="477" y1="169" x2="610" y2="226" stroke="#60a5fa" strokeWidth="1.8" strokeDasharray="4 3" />
              <text x="618" y="230" textAnchor="start" fill="#93c5fd" fontSize="11" fontWeight="900">X / ■ · Hole Flythrough</text>

              <line x1="468" y1="212" x2="610" y2="262" stroke="#38bdf8" strokeWidth="1.8" />
              <text x="618" y="266" textAnchor="start" fill="#7dd3fc" fontSize="11" fontWeight="900">R3 Click · Ball Grid Beads</text>

              <line x1="405" y1="162" x2="450" y2="305" stroke="#cbd5e1" strokeWidth="1.8" strokeDasharray="4 3" />
              <text x="456" y="318" textAnchor="start" fill="#e2e8f0" fontSize="11" fontWeight="900">MENU / START: Pause / Menu</text>
            </svg>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-sky-100">
            <div className="bg-slate-900/60 rounded-xl p-2.5 border border-sky-400/25">
              <div className="font-black text-lime-300 mb-1">4-STEP SHOT FLOW</div>
              1. Pick Club (<strong className="text-yellow-300">LB / RB</strong>) → Press <strong className="text-lime-300">A</strong>.<br />
              2. Aim Direction (<strong className="text-yellow-300">Left Stick</strong>) → Press <strong className="text-lime-300">A</strong>.<br />
              3. Set Launch Height (<strong className="text-yellow-300">Stick Up/Dn</strong>) → Press <strong className="text-lime-300">A</strong>.<br />
              4. 3-Click Swing: <strong className="text-lime-300">A</strong> Start → <strong className="text-lime-300">A</strong> Power → <strong className="text-lime-300">A</strong> Impact!
            </div>
            <div className="bg-slate-900/60 rounded-xl p-2.5 border border-sky-400/25">
              <div className="font-black text-amber-300 mb-1">PRO TIPS</div>
              • Hold <strong className="text-cyan-300">LT / L2</strong> while steering for silky precision fine aim.<br />
              • On shots ≥ 100 m, push <strong className="text-amber-300">Left Stick Down</strong> (or pull <strong className="text-amber-300">RT</strong>) inside the 50 m window for backspin bite!<br />
              • Works automatically with Xbox, DualSense/DS4 & Switch Pro pads.
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-950/55 rounded-2xl p-4 border border-sky-300/35 space-y-4">
          {/* Crisp Illustrated SVG Keyboard & Mouse Diagram */}
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 760 280"
              className="w-full h-auto max-h-[250px] mx-auto select-none"
              role="img"
              aria-label="Keyboard and Mouse Controls Diagram"
            >
              {/* Keyboard Frame */}
              <rect x="20" y="20" width="510" height="238" rx="16" fill="#0f172a" stroke="#93c5fd" strokeWidth="3" />

              {/* Row 1: Q W E R */}
              {[
                { x: 40, y: 40, k: 'Q', sub: 'CLUB -', col: '#eab308', tc: '#0f172a' },
                { x: 100, y: 40, k: 'W', sub: 'LOFT +', col: '#ef4444', tc: '#fff' },
                { x: 160, y: 40, k: 'E', sub: 'CLUB +', col: '#eab308', tc: '#0f172a' },
                { x: 220, y: 40, k: 'R', sub: 'MULLIG.', col: '#64748b', tc: '#fff' },
              ].map((key) => (
                <g key={key.k}>
                  <rect x={key.x} y={key.y} width="52" height="50" rx="8" fill={key.col} stroke="#e2e8f0" strokeWidth="2" />
                  <text x={key.x + 26} y={key.y + 23} textAnchor="middle" fill={key.tc} fontSize="16" fontWeight="900">{key.k}</text>
                  <text x={key.x + 26} y={key.y + 40} textAnchor="middle" fill={key.tc} fontSize="8.5" fontWeight="800">{key.sub}</text>
                </g>
              ))}

              {/* Row 2: A S D F G */}
              {[
                { x: 52, y: 98, k: 'A', sub: 'AIM L', col: '#22c55e', tc: '#052e16' },
                { x: 112, y: 98, k: 'S', sub: 'LOFT -', col: '#3b82f6', tc: '#fff' },
                { x: 172, y: 98, k: 'D', sub: 'AIM R', col: '#22c55e', tc: '#052e16' },
                { x: 232, y: 98, k: 'F', sub: 'FULLSCR', col: '#475569', tc: '#fff' },
                { x: 292, y: 98, k: 'G', sub: 'GRID', col: '#0ea5e9', tc: '#fff' },
              ].map((key) => (
                <g key={key.k}>
                  <rect x={key.x} y={key.y} width="52" height="50" rx="8" fill={key.col} stroke="#e2e8f0" strokeWidth="2" />
                  <text x={key.x + 26} y={key.y + 23} textAnchor="middle" fill={key.tc} fontSize="16" fontWeight="900">{key.k}</text>
                  <text x={key.x + 26} y={key.y + 40} textAnchor="middle" fill={key.tc} fontSize="8.5" fontWeight="800">{key.sub}</text>
                </g>
              ))}

              {/* Row 3: SHIFT + C V B */}
              <rect x="40" y="156" width="96" height="44" rx="8" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="2" />
              <text x="88" y="176" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="900">SHIFT</text>
              <text x="88" y="191" textAnchor="middle" fill="#bfdbfe" fontSize="8.5" fontWeight="800">FINE AIM</text>

              {[
                { x: 146, y: 156, k: 'C', sub: 'SCOUT', col: '#475569' },
                { x: 206, y: 156, k: 'V', sub: 'FLYOVER', col: '#d97706' },
                { x: 266, y: 156, k: 'B', sub: 'BEADS', col: '#0ea5e9' },
              ].map((key) => (
                <g key={key.k}>
                  <rect x={key.x} y={key.y} width="52" height="44" rx="8" fill={key.col} stroke="#e2e8f0" strokeWidth="2" />
                  <text x={key.x + 26} y={key.y + 21} textAnchor="middle" fill="#fff" fontSize="15" fontWeight="900">{key.k}</text>
                  <text x={key.x + 26} y={key.y + 35} textAnchor="middle" fill="#e2e8f0" fontSize="8" fontWeight="800">{key.sub}</text>
                </g>
              ))}

              {/* Spacebar */}
              <rect x="96" y="208" width="236" height="38" rx="8" fill="#16a34a" stroke="#bbf7d0" strokeWidth="2.5" />
              <text x="214" y="231" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="900">SPACE / ENTER · 3-CLICK SWING!</text>

              {/* Arrow Keys Cluster */}
              <rect x="424" y="140" width="44" height="40" rx="7" fill="#ef4444" stroke="#fecaca" strokeWidth="2" />
              <text x="446" y="165" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="900">▲</text>

              <rect x="374" y="186" width="44" height="40" rx="7" fill="#22c55e" stroke="#bbf7d0" strokeWidth="2" />
              <text x="396" y="211" textAnchor="middle" fill="#052e16" fontSize="16" fontWeight="900">◀</text>

              <rect x="424" y="186" width="44" height="40" rx="7" fill="#3b82f6" stroke="#bfdbfe" strokeWidth="2" />
              <text x="446" y="211" textAnchor="middle" fill="#fff" fontSize="16" fontWeight="900">▼</text>

              <rect x="474" y="186" width="44" height="40" rx="7" fill="#22c55e" stroke="#bbf7d0" strokeWidth="2" />
              <text x="496" y="211" textAnchor="middle" fill="#052e16" fontSize="16" fontWeight="900">▶</text>

              <text x="446" y="128" textAnchor="middle" fill="#cbd5e1" fontSize="9.5" fontWeight="900">AIM & LOFT ARROWS</text>

              {/* Mouse Illustration */}
              <rect x="572" y="42" width="144" height="196" rx="68" fill="#1e293b" stroke="#93c5fd" strokeWidth="3" />
              <line x1="644" y1="42" x2="644" y2="122" stroke="#93c5fd" strokeWidth="2.5" />
              <line x1="572" y1="122" x2="716" y2="122" stroke="#93c5fd" strokeWidth="2.5" />
              {/* Scroll Wheel */}
              <rect x="633" y="64" width="22" height="42" rx="10" fill="#f59e0b" stroke="#fef3c7" strokeWidth="2.5" />
              <text x="644" y="90" textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="900">⇅</text>

              <text x="606" y="106" textAnchor="middle" fill="#86efac" fontSize="9.5" fontWeight="900">DRAG</text>
              <text x="644" y="156" textAnchor="middle" fill="#fde047" fontSize="10.5" fontWeight="900">SCROLL BACK:</text>
              <text x="644" y="172" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">50m Backspin!</text>
              <text x="644" y="198" textAnchor="middle" fill="#86efac" fontSize="10.5" fontWeight="900">LEFT DRAG:</text>
              <text x="644" y="214" textAnchor="middle" fill="#fff" fontSize="10" fontWeight="700">Aim / Loft Arrow</text>
            </svg>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-sky-100">
            <div className="bg-slate-900/60 rounded-xl p-2.5 border border-sky-400/25">
              <div className="font-black text-yellow-300 mb-1">AIM, LOFT & SWING</div>
              • <strong className="text-lime-300">Left-Drag / A-D / ◀▶:</strong> Smooth Aim Direction.<br />
              • <strong className="text-rose-300">Vertical Drag / W-S / ▲▼:</strong> Launch Height Loft.<br />
              • <strong className="text-cyan-300">Hold Shift:</strong> Ultra-Fine Precision Aim.<br />
              • <strong className="text-lime-300">Space / Enter / Click SWING!:</strong> 3-Click Swing.
            </div>
            <div className="bg-slate-900/60 rounded-xl p-2.5 border border-sky-400/25">
              <div className="font-black text-cyan-300 mb-1">BACKSPIN & COURSE TOOLS</div>
              • <strong className="text-amber-300">Scroll Wheel Down (in flight ≤50m):</strong> Backspin Bite.<br />
              • <strong className="text-yellow-300">Q / E:</strong> Switch PGA Club · <strong className="text-yellow-300">C:</strong> Scout Cam.<br />
              • <strong className="text-yellow-300">V:</strong> Flythrough · <strong className="text-yellow-300">G / B:</strong> Green & Ball Grids.<br />
              • <strong className="text-yellow-300">R:</strong> Mulligan · <strong className="text-yellow-300">F:</strong> Fullscreen.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
