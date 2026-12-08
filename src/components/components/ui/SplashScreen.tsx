import { useEffect, useRef, useState } from 'react';
import { GameId } from '../../types';
import { ArcadeLogo } from './ArcadeLogo';
import { GameArtwork } from './GameArtwork';

const SPLASH_THUMBNAILS: {
  id: GameId;
  posClass: string;
  rotate: string;
  opacityClass: string;
  floatAnim: 'animate-splash-float-a' | 'animate-splash-float-b';
  delay: string;
}[] = [
  { id: 'hypertrack', posClass: 'top-[4%] left-[3%] sm:left-[6%] w-24 sm:w-32', rotate: '-7deg', opacityClass: 'opacity-[0.40]', floatAnim: 'animate-splash-float-a', delay: '0s' },
  { id: 'archerypro', posClass: 'top-[3%] left-[34%] sm:left-[28%] w-22 sm:w-28', rotate: '4deg', opacityClass: 'opacity-[0.34]', floatAnim: 'animate-splash-float-b', delay: '0.5s' },
  { id: 'dragonkeep', posClass: 'top-[4%] right-[32%] sm:right-[28%] w-22 sm:w-28', rotate: '-4deg', opacityClass: 'opacity-[0.34]', floatAnim: 'animate-splash-float-a', delay: '0.2s' },
  { id: 'neonsniper', posClass: 'top-[5%] right-[3%] sm:right-[6%] w-24 sm:w-32', rotate: '6deg', opacityClass: 'opacity-[0.40]', floatAnim: 'animate-splash-float-b', delay: '0.4s' },
  { id: 'slamdunkpro', posClass: 'top-[23%] left-[2%] sm:left-[12%] w-22 sm:w-28', rotate: '6deg', opacityClass: 'opacity-[0.36]', floatAnim: 'animate-splash-float-b', delay: '0.7s' },
  { id: 'shadowcrypt', posClass: 'top-[22%] right-[2%] sm:right-[12%] w-22 sm:w-28', rotate: '-6deg', opacityClass: 'opacity-[0.36]', floatAnim: 'animate-splash-float-a', delay: '0.3s' },
  { id: 'freekick', posClass: 'top-[44%] left-[2%] sm:left-[5%] w-24 sm:w-32', rotate: '-5deg', opacityClass: 'opacity-[0.38]', floatAnim: 'animate-splash-float-a', delay: '0.6s' },
  { id: 'penaltypro', posClass: 'top-[43%] right-[2%] sm:right-[5%] w-24 sm:w-32', rotate: '5deg', opacityClass: 'opacity-[0.38]', floatAnim: 'animate-splash-float-b', delay: '0.9s' },
  { id: 'pistolhero', posClass: 'top-[63%] left-[3%] sm:left-[13%] w-22 sm:w-28', rotate: '5deg', opacityClass: 'opacity-[0.36]', floatAnim: 'animate-splash-float-b', delay: '0.15s' },
  { id: 'galaxystrike', posClass: 'top-[62%] right-[3%] sm:right-[13%] w-22 sm:w-28', rotate: '-5deg', opacityClass: 'opacity-[0.36]', floatAnim: 'animate-splash-float-a', delay: '0.8s' },
  { id: 'blockdrop', posClass: 'bottom-[5%] left-[4%] sm:left-[7%] w-24 sm:w-30', rotate: '-4deg', opacityClass: 'opacity-[0.40]', floatAnim: 'animate-splash-float-a', delay: '0.35s' },
  { id: 'snakerush', posClass: 'bottom-[4%] left-[32%] sm:left-[28%] w-22 sm:w-28', rotate: '5deg', opacityClass: 'opacity-[0.34]', floatAnim: 'animate-splash-float-b', delay: '0.55s' },
  { id: 'carrush', posClass: 'bottom-[4%] right-[31%] sm:right-[28%] w-22 sm:w-28', rotate: '-5deg', opacityClass: 'opacity-[0.34]', floatAnim: 'animate-splash-float-a', delay: '0.25s' },
  { id: 'deepabyss', posClass: 'bottom-[5%] right-[4%] sm:right-[7%] w-24 sm:w-30', rotate: '6deg', opacityClass: 'opacity-[0.40]', floatAnim: 'animate-splash-float-b', delay: '0.75s' },
];

const SPARK_NODES = [
  { left: '12%', top: '76%', delay: '0s', color: '#38BDF8', size: 5 },
  { left: '22%', top: '62%', delay: '0.45s', color: '#60A5FA', size: 4 },
  { left: '34%', top: '82%', delay: '0.9s', color: '#FACC15', size: 5 },
  { left: '48%', top: '74%', delay: '0.25s', color: '#34D399', size: 4 },
  { left: '63%', top: '80%', delay: '0.7s', color: '#38BDF8', size: 5 },
  { left: '76%', top: '66%', delay: '0.15s', color: '#F43F5E', size: 4 },
  { left: '86%', top: '78%', delay: '0.6s', color: '#60A5FA', size: 5 },
  { left: '16%', top: '34%', delay: '0.35s', color: '#A78BFA', size: 4 },
  { left: '82%', top: '28%', delay: '0.8s', color: '#34D399', size: 4 },
];

export function SplashScreen({ onComplete }: { onComplete: () => void }) {
  const [exiting, setExiting] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setExiting(true), 3350);
    const doneTimer = window.setTimeout(() => onCompleteRef.current(), 3700);
    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, []);

  return (
    <div
      onClick={() => onCompleteRef.current()}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#060913] text-white px-6 transition-opacity duration-300 cursor-pointer select-none ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-label="ArcadeBox by RID1 Labs"
    >
      {/* Rich Animated Arcade Backdrop */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Deep dual-tone ambient horizon gradients */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 44%, rgba(37, 99, 235, 0.24) 0%, rgba(14, 165, 233, 0.1) 34%, rgba(6, 9, 19, 0) 68%), radial-gradient(circle at 18% 18%, rgba(16, 185, 129, 0.14) 0%, transparent 45%), radial-gradient(circle at 84% 22%, rgba(245, 158, 11, 0.12) 0%, transparent 45%)',
          }}
        />

        {/* Visible yet softly faded floating game artwork thumbnails */}
        <div
          className="absolute inset-0"
          style={{
            maskImage:
              'radial-gradient(circle at 50% 48%, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.82) 38%, black 72%)',
            WebkitMaskImage:
              'radial-gradient(circle at 50% 48%, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0.82) 38%, black 72%)',
          }}
        >
          {SPLASH_THUMBNAILS.map((item) => (
            <div
              key={item.id}
              className={`absolute ${item.posClass} aspect-[16/11] ${item.opacityClass}`}
              style={{ transform: `rotate(${item.rotate})` }}
            >
              <div
                className={`${item.floatAnim} w-full h-full rounded-2xl overflow-hidden border border-sky-400/30 shadow-lg shadow-blue-950/60`}
                style={{ animationDelay: item.delay }}
              >
                <GameArtwork gameId={item.id} className="w-full h-full" />
              </div>
            </div>
          ))}
        </div>

        {/* Sweeping volumetric diagonal arcade light beam */}
        <div
          className="animate-splash-sweep absolute -top-24 left-1/4 w-64 sm:w-96 h-[150%] blur-2xl"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, rgba(56, 189, 248, 0.16) 50%, transparent 100%)',
          }}
        />

        {/* Perspective synth-arcade scrolling horizon grid */}
        <div
          className="absolute inset-x-0 bottom-0 h-[56%] overflow-hidden"
          style={{
            maskImage: 'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.95) 48%, black 100%)',
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.95) 48%, black 100%)',
          }}
        >
          <div
            className="animate-splash-grid absolute -inset-x-24 -top-12 h-[170%]"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(56, 189, 248, 0.24) 1px, transparent 1px), linear-gradient(to bottom, rgba(37, 99, 235, 0.34) 1px, transparent 1px)',
              backgroundSize: '48px 48px',
            }}
          />
        </div>

        {/* Crisp skyline silhouette blocks along the horizon */}
        <div className="absolute inset-x-0 bottom-0 h-28 flex items-end justify-between gap-2 px-4 opacity-30">
          {[36, 62, 44, 78, 50, 92, 40, 68, 54, 84, 46, 70, 38].map((h, idx) => (
            <div
              key={idx}
              className="flex-1 rounded-t-sm border-t border-sky-400/35 bg-gradient-to-b from-blue-950/80 to-[#060913]"
              style={{ height: `${h}px` }}
            />
          ))}
        </div>

        {/* Subtle geometric starfield / micro-pixels */}
        {[
          { left: '9%', top: '14%', op: 0.45 },
          { left: '24%', top: '20%', op: 0.3 },
          { left: '41%', top: '10%', op: 0.4 },
          { left: '59%', top: '12%', op: 0.35 },
          { left: '74%', top: '17%', op: 0.5 },
          { left: '90%', top: '15%', op: 0.3 },
          { left: '6%', top: '52%', op: 0.35 },
          { left: '93%', top: '54%', op: 0.4 },
          { left: '15%', top: '88%', op: 0.3 },
          { left: '84%', top: '86%', op: 0.35 },
        ].map((st, idx) => (
          <span
            key={idx}
            className="absolute w-1 h-1 rounded-xs bg-sky-300"
            style={{ left: st.left, top: st.top, opacity: st.op }}
          />
        ))}

        {/* Floating Arcade Wireframe Shapes around all 4 quadrants */}
        {/* Top-Left: Retro Gamepad Silhouette */}
        <svg
          viewBox="0 0 80 54"
          className="animate-splash-float-a absolute top-[12%] left-[7%] sm:left-[13%] w-16 sm:w-20 text-sky-400/28"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <rect x="6" y="10" width="68" height="34" rx="16" />
          <path d="M24 21v12M18 27h12" strokeLinecap="round" />
          <circle cx="52" cy="23" r="2.8" fill="currentColor" />
          <circle cx="60" cy="30" r="2.8" fill="currentColor" />
        </svg>

        {/* Top-Right: Trophy Crest / Star Emblem */}
        <svg
          viewBox="0 0 64 64"
          className="animate-splash-float-b absolute top-[13%] right-[8%] sm:right-[14%] w-14 sm:w-18 text-amber-400/28"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <path d="M20 14h24v14a12 12 0 0 1-24 0V14Z" />
          <path d="M20 18h-7v6a7 7 0 0 0 7 7M44 18h7v6a7 7 0 0 1-7 7M32 40v10M23 50h18" strokeLinecap="round" />
        </svg>

        {/* Mid-Left: Floating Tetromino Blocks */}
        <svg
          viewBox="0 0 64 64"
          className="animate-splash-float-b absolute top-[46%] left-[5%] sm:left-[10%] w-12 sm:w-16 text-emerald-400/25"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <rect x="10" y="10" width="14" height="14" rx="2" />
          <rect x="24" y="10" width="14" height="14" rx="2" />
          <rect x="24" y="24" width="14" height="14" rx="2" />
          <rect x="38" y="24" width="14" height="14" rx="2" />
        </svg>

        {/* Mid-Right: Target Crosshair & Ring */}
        <svg
          viewBox="0 0 64 64"
          className="animate-splash-float-a absolute top-[44%] right-[6%] sm:right-[11%] w-14 sm:w-16 text-rose-400/25"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="32" cy="32" r="20" />
          <circle cx="32" cy="32" r="10" />
          <path d="M32 6v10M32 48v10M6 32h10M48 32h10" strokeLinecap="round" />
        </svg>

        {/* Bottom-Left: Racing Chevron / Boost Icon */}
        <svg
          viewBox="0 0 64 64"
          className="animate-splash-float-a absolute bottom-[16%] left-[10%] sm:left-[18%] w-12 sm:w-14 text-blue-400/25"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
        >
          <path d="M16 42L32 24l16 18M16 28L32 10l16 18" strokeLinecap="round" strokeLinejoin="round" />
        </svg>

        {/* Bottom-Right: Pixel Rocket / Fighter Silhouette */}
        <svg
          viewBox="0 0 64 64"
          className="animate-splash-float-b absolute bottom-[15%] right-[10%] sm:right-[18%] w-12 sm:w-15 text-violet-400/25"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        >
          <path d="M32 8l12 22v14l-12-6-12 6V30L32 8Z" strokeLinejoin="round" />
          <path d="M26 48l6 8 6-8" strokeLinecap="round" />
        </svg>

        {/* Rising glowing arcade sparks */}
        {SPARK_NODES.map((sp, idx) => (
          <span
            key={idx}
            className="animate-splash-spark absolute rounded-full"
            style={{
              left: sp.left,
              top: sp.top,
              width: `${sp.size}px`,
              height: `${sp.size}px`,
              backgroundColor: sp.color,
              boxShadow: `0 0 10px ${sp.color}`,
              animationDelay: sp.delay,
            }}
          />
        ))}
      </div>

      {/* Central Focal Emblem */}
      <div className="relative z-10 flex flex-col items-center text-center">
        {/* Rotating orbital HUD rings behind logo */}
        <div
          aria-hidden="true"
          className="animate-splash-orbit absolute -top-12 w-52 h-52 rounded-full border border-dashed border-sky-400/20 pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="animate-splash-orbit-rev absolute -top-8 w-44 h-44 rounded-full border border-blue-500/20 pointer-events-none"
        />

        {/* Subtle GPU-composited radial aura */}
        <div
          aria-hidden="true"
          className="absolute -top-6 w-44 h-44 rounded-full animate-splash-glow pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(37,99,235,0.48) 0%, rgba(56,189,248,0.18) 45%, rgba(6,9,19,0) 72%)',
          }}
        />

        {/* Animated Logo */}
        <div className="relative p-4 rounded-3xl bg-blue-600/15 border border-blue-400/30 shadow-2xl shadow-blue-600/25 backdrop-blur-sm animate-splash-logo">
          <ArcadeLogo size={72} />
        </div>

        {/* App Name */}
        <h1 className="mt-5 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white animate-splash-title">
          ArcadeBox
        </h1>

        {/* Developer Branding */}
        <p className="mt-1.5 text-sm font-medium tracking-wide text-slate-300 animate-splash-subtitle">
          by RID1 Labs
        </p>

        {/* Smooth Progress Indicator */}
        <div className="mt-7 w-44 h-1.5 rounded-full bg-slate-800/90 border border-slate-700/60 overflow-hidden">
          <div className="h-full w-full rounded-full bg-gradient-to-r from-blue-500 via-sky-400 to-emerald-400 animate-splash-bar" />
        </div>
      </div>
    </div>
  );
}
