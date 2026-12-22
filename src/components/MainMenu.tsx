import React from 'react';
import { LogOut, Maximize2, Minimize2, Settings } from 'lucide-react';
import { golfAudio } from '../golf/golfAudio';

interface MainMenuProps {
  holeDistanceM: number;
  isFullscreen: boolean;
  fullscreenSupported: boolean;
  onPlayHole1: () => void;
  onToggleFullscreen: () => void;
  onOpenSettings: () => void;
  onQuitGame: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  holeDistanceM,
  isFullscreen,
  fullscreenSupported,
  onPlayHole1,
  onToggleFullscreen,
  onOpenSettings,
  onQuitGame,
}) => {
  const playMenuSfx = (freq: number) => {
    golfAudio.unlockAndPreload();
    golfAudio.playUiClick(freq);
  };

  return (
    <div className="fixed inset-0 z-30 pointer-events-none safe-hud flex flex-col justify-between overflow-hidden">
      {/* Subtle scenic vignette for menu legibility without obscuring the live 3D Hole 1 backdrop */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(12, 32, 68, 0.04) 0%, rgba(8, 22, 48, 0.42) 100%)',
        }}
      />

      {/* TOP ROW: P1: WALLACE badge top-right */}
      <div className="relative z-10 flex items-start justify-end w-full mt-7 sm:mt-0 [@media(max-height:500px)]:mt-0">
        <div className="arcade-pill rounded-2xl px-2.5 sm:px-3 py-1 sm:py-1.5 flex items-center gap-2 text-white pointer-events-auto">
          <div className="text-right leading-tight">
            <div className="text-[11px] sm:text-sm font-black tracking-wide arcade-text-shadow">
              P1: WALLACE
            </div>
            <div className="text-[9px] sm:text-[10px] font-extrabold text-yellow-300 tracking-wider">
              HOLE 1 READY
            </div>
          </div>
          <div
            className="w-8 h-8 sm:w-11 sm:h-11 rounded-xl overflow-hidden bg-sky-200 shrink-0"
            style={{ border: '2.5px solid #13254f' }}
          >
            <img
              src="/assets/ui/player-avatar.png"
              alt="P1 Wallace"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* CENTER + MENU PANEL (Adaptive: Left sidebar on desktop & landscape phones, zero clipping!) */}
      <div className="relative z-10 flex-1 flex flex-col sm:flex-row items-center sm:items-end justify-between sm:justify-start gap-2 sm:gap-6 py-1 sm:py-3">
        {/* Centered Floating Wallace Creek Logo */}
        <div className="sm:fixed sm:top-5 [@media(max-height:500px)]:top-2 sm:left-1/2 sm:-translate-x-1/2 flex flex-col items-center pointer-events-none">
          <img
            src="/assets/ui/wallace-logo.png"
            alt="Wallace Creek Golf"
            className="w-[min(68vw,280px)] sm:w-[min(44vw,410px)] md:w-[min(42vw,470px)] [@media(max-height:500px)]:w-[min(34vw,220px)] drop-shadow-[0_12px_24px_rgba(0,0,0,0.52)] select-none"
          />
        </div>

        {/* Glossy Blue Vertical Arcade Menu Panel matching reference image */}
        <div className="arcade-menu-panel pointer-events-auto rounded-3xl p-2.5 sm:p-4 [@media(max-height:500px)]:p-2 w-full max-w-[260px] sm:max-w-[300px] md:max-w-[330px] [@media(max-height:500px)]:max-w-[235px] sm:ml-2 md:ml-4 sm:mb-2 md:mb-4 flex flex-col gap-2 sm:gap-3 [@media(max-height:500px)]:gap-1.5">
          {/* 1. PLAY HOLE 1 (Giant Green Glossy Button with Golf Ball Icon) */}
          <button
            onClick={() => {
              playMenuSfx(720);
              onPlayHole1();
            }}
            className="arcade-btn-green w-full rounded-2xl px-3 sm:px-4 py-2.5 sm:py-4 [@media(max-height:500px)]:py-2 flex items-center gap-2.5 sm:gap-3.5 text-white cursor-pointer hover:brightness-105 active:scale-95 transition"
          >
            {/* Crisp Cartoon Dimpled Golf Ball Icon */}
            <div className="w-9 h-9 sm:w-12 sm:h-12 [@media(max-height:500px)]:w-8 [@media(max-height:500px)]:h-8 rounded-full bg-gradient-to-br from-white via-slate-100 to-slate-300 border-[3px] border-[#15360b] shadow-inner flex items-center justify-center shrink-0">
              <svg viewBox="0 0 36 36" className="w-6 h-6 sm:w-8 sm:h-8">
                <circle cx="13" cy="12" r="2" fill="#cbd5e1" />
                <circle cx="20" cy="11" r="2" fill="#cbd5e1" />
                <circle cx="25" cy="16" r="2" fill="#cbd5e1" />
                <circle cx="16" cy="18" r="2.1" fill="#cbd5e1" />
                <circle cx="22" cy="23" r="2" fill="#cbd5e1" />
                <circle cx="12" cy="23" r="1.9" fill="#cbd5e1" />
              </svg>
            </div>
            <div className="flex flex-col items-start text-left leading-tight">
              <span className="text-xl sm:text-3xl [@media(max-height:500px)]:text-lg font-black tracking-wide arcade-text-shadow">
                PLAY HOLE 1
              </span>
              <span className="text-[10px] sm:text-[11px] font-black tracking-wider text-lime-100 uppercase">
                ALPINE DROP · PAR 3 · {holeDistanceM} M
              </span>
            </div>
          </button>

          {/* 2. FULLSCREEN MODE (Glossy Blue Arcade Button) */}
          <button
            onClick={() => {
              playMenuSfx(640);
              onToggleFullscreen();
            }}
            className="arcade-btn-blue w-full rounded-2xl px-3 sm:px-4 py-2 sm:py-3 [@media(max-height:500px)]:py-1.5 flex items-center gap-2.5 sm:gap-3.5 text-white cursor-pointer hover:brightness-105 active:scale-95 transition"
            title={
              fullscreenSupported
                ? 'Toggle Fullscreen Mode'
                : 'Fullscreen mode (use Add to Home Screen on iOS Safari for full-bleed)'
            }
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 [@media(max-height:500px)]:w-7 [@media(max-height:500px)]:h-7 rounded-xl bg-sky-950/35 border border-white/35 flex items-center justify-center shrink-0">
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.8]" />
              ) : (
                <Maximize2 className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.8]" />
              )}
            </div>
            <span className="text-base sm:text-xl [@media(max-height:500px)]:text-sm font-black tracking-wide arcade-text-shadow">
              {isFullscreen ? 'EXIT FULLSCREEN' : 'FULLSCREEN'}
            </span>
          </button>

          {/* 3. SETTINGS (Glossy Slate Button — HDRI/Sun Lighting, Wind & Controls) */}
          <button
            onClick={() => {
              playMenuSfx(580);
              onOpenSettings();
            }}
            className="arcade-btn-slate w-full rounded-2xl px-3 sm:px-4 py-2 sm:py-2.5 [@media(max-height:500px)]:py-1.5 flex items-center gap-2.5 sm:gap-3.5 text-white cursor-pointer hover:brightness-105 active:scale-95 transition"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 [@media(max-height:500px)]:w-7 [@media(max-height:500px)]:h-7 rounded-xl bg-slate-950/30 border border-white/30 flex items-center justify-center shrink-0">
              <Settings className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.6]" />
            </div>
            <span className="text-sm sm:text-lg [@media(max-height:500px)]:text-sm font-black tracking-wide arcade-text-shadow">
              SETTINGS
            </span>
          </button>

          {/* 4. QUIT GAME (Glossy Vibrant Red Button) */}
          <button
            onClick={() => {
              playMenuSfx(430);
              onQuitGame();
            }}
            className="arcade-btn-red w-full rounded-2xl px-3 sm:px-4 py-2 sm:py-2.5 [@media(max-height:500px)]:py-1.5 flex items-center gap-2.5 sm:gap-3.5 text-white cursor-pointer hover:brightness-105 active:scale-95 transition"
          >
            <div className="w-8 h-8 sm:w-9 sm:h-9 [@media(max-height:500px)]:w-7 [@media(max-height:500px)]:h-7 rounded-xl bg-rose-950/35 border border-white/30 flex items-center justify-center shrink-0">
              <LogOut className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.6]" />
            </div>
            <span className="text-sm sm:text-lg [@media(max-height:500px)]:text-sm font-black tracking-wide arcade-text-shadow">
              QUIT GAME
            </span>
          </button>
        </div>
      </div>

      {/* BOTTOM VERSION / HINT CAPTION */}
      <div className="relative z-10 flex items-center justify-between text-[11px] font-black tracking-wider text-white/90 arcade-text-shadow px-1">
        <span>v1.0 · WALLACE CREEK GOLF · METRIC PRO PHYSICS</span>
        <span className="hidden sm:inline">TAP PLAY OR PRESS SPACE TO START</span>
      </div>
    </div>
  );
};
