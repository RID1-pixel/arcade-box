import { GameId } from '../../types';
import { ExtendedGameArt } from './ExtendedGameArt';

const CORE_ARTWORK_IDS = new Set<string>([
  'blockdrop',
  'snakerush',
  'brickbreaker',
  'memoryflip',
  'quicktap',
  'numbermerge',
  'pistolhero',
  'skyflap',
  'goalrush',
  'tictactoe',
  'bubblepop',
  'skyhop',
  'molewhack',
  'meteordodge',
  'patternpulse',
  'galaxystrike',
  'neonpinball',
  'mazechomp',
  'cyberdash',
  'tankduel',
  'asteroidblast',
  'archerypro',
  'dartsmaster',
  'gemswap',
  'beatdrop',
  'penaltypro',
  'freekick',
  'tennisace',
  'minigolf',
  'mazerunner',
  'basketball',
  'airhockey',
  'bowling',
  'boxing',
  'fruitdash',
  'carrush',
  'colorring',
  'worddash',
  'mathblitz',
  'stacktower',
]);

export function GameArtwork({
  gameId,
  className = '',
}: {
  gameId: GameId;
  className?: string;
}) {
  return (
    <div
      className={`relative overflow-hidden bg-[#070E1F] flex items-center justify-center ${className}`}
      aria-hidden="true"
    >
      {gameId === 'blockdrop' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="bd-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#09122B" />
              <stop offset="100%" stopColor="#172554" />
            </linearGradient>
            <radialGradient id="bd-glow" cx="0.5" cy="0.35" r="0.6">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#09122B" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="url(#bd-bg)" />
          <rect width="160" height="110" fill="url(#bd-glow)" />
          <g opacity="0.2" stroke="#60A5FA" strokeWidth="1">
            <path d="M20 0V110M40 0V110M60 0V110M80 0V110M100 0V110M120 0V110M140 0V110" />
            <path d="M0 22H160M0 44H160M0 66H160M0 88H160" />
          </g>
          {/* Active Falling T-Tetromino with bevels */}
          <rect x="61" y="14" width="18" height="18" rx="4" fill="#3B82F6" stroke="#BFDBFE" strokeWidth="1.2" />
          <rect x="81" y="14" width="18" height="18" rx="4" fill="#2563EB" stroke="#BFDBFE" strokeWidth="1.2" />
          <rect x="101" y="14" width="18" height="18" rx="4" fill="#3B82F6" stroke="#BFDBFE" strokeWidth="1.2" />
          <rect x="81" y="34" width="18" height="18" rx="4" fill="#60A5FA" stroke="#EFF6FF" strokeWidth="1.2" />
          {/* Drop guide */}
          <rect x="61" y="64" width="18" height="18" rx="4" stroke="#60A5FA" strokeOpacity="0.55" strokeDasharray="3 2" />
          <rect x="81" y="64" width="18" height="18" rx="4" stroke="#60A5FA" strokeOpacity="0.55" strokeDasharray="3 2" />
          {/* Glowing bottom line clear */}
          <rect x="21" y="88" width="18" height="18" rx="4" fill="#06B6D4" stroke="#A5F3FC" strokeWidth="1" />
          <rect x="41" y="88" width="18" height="18" rx="4" fill="#06B6D4" stroke="#A5F3FC" strokeWidth="1" />
          <rect x="61" y="88" width="18" height="18" rx="4" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1" />
          <rect x="81" y="88" width="18" height="18" rx="4" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1" />
          <rect x="101" y="88" width="18" height="18" rx="4" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <rect x="121" y="88" width="18" height="18" rx="4" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <rect x="41" y="68" width="18" height="18" rx="4" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1" />
          <rect x="121" y="68" width="18" height="18" rx="4" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
        </svg>
      )}

      {gameId === 'snakerush' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="sr-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#041E1C" />
              <stop offset="100%" stopColor="#064E3B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#sr-bg)" />
          <g opacity="0.16" stroke="#34D399" strokeWidth="1">
            <path d="M20 0V110M40 0V110M60 0V110M80 0V110M100 0V110M120 0V110M140 0V110" />
            <path d="M0 22H160M0 44H160M0 66H160M0 88H160" />
          </g>
          <circle cx="122" cy="40" r="19" fill="#F59E0B" fillOpacity="0.22" />
          <circle cx="122" cy="40" r="11" fill="#F59E0B" fillOpacity="0.4" />
          <circle cx="122" cy="40" r="6" fill="#FEF08A" stroke="#F59E0B" strokeWidth="1.5" />
          <rect x="24" y="68" width="16" height="16" rx="6" fill="#059669" stroke="#34D399" strokeWidth="1" />
          <rect x="42" y="68" width="16" height="16" rx="5" fill="#10B981" stroke="#6EE7B7" strokeWidth="1" />
          <rect x="60" y="68" width="16" height="16" rx="5" fill="#10B981" stroke="#6EE7B7" strokeWidth="1" />
          <rect x="60" y="50" width="16" height="16" rx="5" fill="#34D399" stroke="#A7F3D0" strokeWidth="1" />
          <rect x="60" y="32" width="16" height="16" rx="5" fill="#34D399" stroke="#A7F3D0" strokeWidth="1" />
          <rect x="78" y="32" width="18" height="16" rx="7" fill="#6EE7B7" stroke="#ECFDF5" strokeWidth="1.5" />
          <circle cx="90" cy="37" r="2.2" fill="#064E3B" />
          <circle cx="90" cy="43" r="2.2" fill="#064E3B" />
          <path d="M96 40H104M104 40L107 37M104 40L107 43" stroke="#F43F5E" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )}

      {gameId === 'brickbreaker' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="bb-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#081226" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
            <linearGradient id="bb-pad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#0EA5E9" />
              <stop offset="50%" stopColor="#7DD3FC" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#bb-bg)" />
          <circle cx="88" cy="60" r="24" fill="#38BDF8" fillOpacity="0.16" />
          <rect x="14" y="13" width="29" height="10" rx="3" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="0.9" />
          <rect x="48" y="13" width="29" height="10" rx="3" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="0.9" />
          <rect x="82" y="13" width="29" height="10" rx="3" fill="#CBD5E1" stroke="#F8FAFC" strokeWidth="0.9" />
          <rect x="116" y="13" width="29" height="10" rx="3" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="0.9" />
          <rect x="14" y="28" width="29" height="10" rx="3" fill="#3B82F6" stroke="#93C5FD" strokeWidth="0.9" />
          <rect x="48" y="28" width="29" height="10" rx="3" fill="#60A5FA" stroke="#DBEAFE" strokeWidth="0.9" />
          <rect x="82" y="28" width="29" height="10" rx="3" fill="#3B82F6" stroke="#93C5FD" strokeWidth="0.9" />
          <rect x="116" y="28" width="29" height="10" rx="3" fill="#60A5FA" stroke="#DBEAFE" strokeWidth="0.9" />
          <rect x="14" y="43" width="29" height="10" rx="3" fill="#A855F7" stroke="#E9D5FF" strokeWidth="0.9" />
          <rect x="82" y="43" width="29" height="10" rx="3" fill="#A855F7" stroke="#E9D5FF" strokeWidth="0.9" />
          <rect x="116" y="43" width="29" height="10" rx="3" fill="#F43F5E" stroke="#FECDD3" strokeWidth="0.9" />
          <path d="M62 85L88 60L100 48" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="4" strokeLinecap="round" />
          <circle cx="88" cy="60" r="6" fill="#FFFFFF" stroke="#38BDF8" strokeWidth="1.5" />
          <rect x="44" y="88" width="60" height="9" rx="4.5" fill="url(#bb-pad)" stroke="#FFFFFF" strokeOpacity="0.6" />
        </svg>
      )}

      {gameId === 'memoryflip' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="mf-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#120F2B" />
              <stop offset="100%" stopColor="#1E1B4B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#mf-bg)" />
          <circle cx="80" cy="55" r="45" fill="#6366F1" fillOpacity="0.16" />
          <rect x="22" y="15" width="32" height="36" rx="7" fill="#1E1B4B" stroke="#818CF8" strokeOpacity="0.5" strokeWidth="1.5" />
          <circle cx="38" cy="33" r="7" stroke="#818CF8" strokeWidth="2.5" />
          <rect x="64" y="15" width="32" height="36" rx="7" fill="#4F46E5" stroke="#C7D2FE" strokeWidth="1.5" />
          <path d="M80 24L86 33L80 42L74 33L80 24Z" fill="#FEF08A" />
          <rect x="106" y="15" width="32" height="36" rx="7" fill="#1E1B4B" stroke="#818CF8" strokeOpacity="0.5" strokeWidth="1.5" />
          <circle cx="122" cy="33" r="7" stroke="#818CF8" strokeWidth="2.5" />
          <rect x="22" y="59" width="32" height="36" rx="7" fill="#4F46E5" stroke="#C7D2FE" strokeWidth="1.5" />
          <path d="M38 68L44 77L38 86L32 77L38 68Z" fill="#FEF08A" />
          <rect x="64" y="59" width="32" height="36" rx="7" fill="#1E1B4B" stroke="#818CF8" strokeOpacity="0.5" strokeWidth="1.5" />
          <circle cx="80" cy="77" r="7" stroke="#818CF8" strokeWidth="2.5" />
          <rect x="106" y="59" width="32" height="36" rx="7" fill="#0EA5E9" stroke="#BAE6FD" strokeWidth="1.5" />
          <path d="M122 69L129 83H115L122 69Z" fill="#FFFFFF" />
        </svg>
      )}

      {gameId === 'quicktap' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="qt-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#141008" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#qt-bg)" />
          <rect x="26" y="16" width="30" height="30" rx="8" fill="#1E293B" stroke="#334155" />
          <rect x="65" y="16" width="30" height="30" rx="8" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1.5" />
          <circle cx="80" cy="31" r="7" stroke="#FFFFFF" strokeWidth="2.5" />
          <rect x="104" y="16" width="30" height="30" rx="8" fill="#1E293B" stroke="#334155" />
          <rect x="26" y="56" width="30" height="30" rx="8" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1.5" />
          <path d="M35 65L47 77M47 65L35 77" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="65" y="56" width="30" height="30" rx="8" fill="#1E293B" stroke="#334155" />
          <rect x="104" y="56" width="30" height="30" rx="8" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
          <path d="M119 63L121.5 68.5L127 69L123 73L124 78.5L119 75.8L114 78.5L115 73L111 69L116.5 68.5L119 63Z" fill="#FFFFFF" />
        </svg>
      )}

      {gameId === 'numbermerge' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="nm-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#140D24" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#nm-bg)" />
          <rect x="28" y="13" width="104" height="84" rx="12" fill="#0B1120" stroke="#475569" strokeWidth="1.5" />
          <rect x="36" y="21" width="40" height="31" rx="6" fill="#2563EB" stroke="#93C5FD" strokeWidth="1" />
          <text x="56" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800" fontFamily="monospace">128</text>
          <rect x="84" y="21" width="40" height="31" rx="6" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1" />
          <text x="104" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="800" fontFamily="monospace">256</text>
          <rect x="36" y="58" width="40" height="31" rx="6" fill="#1E293B" stroke="#334155" />
          <text x="56" y="79" textAnchor="middle" fill="#94A3B8" fontSize="14" fontWeight="700" fontFamily="monospace">16</text>
          <rect x="84" y="58" width="40" height="31" rx="6" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
          <text x="104" y="79" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="900" fontFamily="monospace">512</text>
        </svg>
      )}

      {gameId === 'pistolhero' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ph-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1B0A18" />
              <stop offset="100%" stopColor="#090D1E" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ph-bg)" />
          <circle cx="72" cy="56" r="14" fill="#FACC15" fillOpacity="0.22" />
          <circle cx="40" cy="58" r="14" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.8" />
          <circle cx="40" cy="58" r="7" fill="#E0F2FE" />
          <rect x="52" y="53" width="18" height="7" rx="2" fill="#CBD5E1" />
          <circle cx="73" cy="56" r="4.5" fill="#FEF08A" />
          <rect x="86" y="54" width="12" height="4" rx="2" fill="#FDE047" />
          <rect x="106" y="54" width="12" height="4" rx="2" fill="#FDE047" />
          <circle cx="128" cy="34" r="10" fill="#F43F5E" stroke="#FECDD3" strokeWidth="1.5" />
          <circle cx="122" cy="76" r="11" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1.5" />
          <circle cx="144" cy="56" r="9" fill="#FB923C" stroke="#FED7AA" strokeWidth="1.5" />
        </svg>
      )}

      {gameId === 'skyflap' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="sf-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0284C7" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#sf-sky)" />
          <circle cx="30" cy="24" r="11" fill="#FFFFFF" fillOpacity="0.7" />
          <circle cx="44" cy="26" r="8" fill="#FFFFFF" fillOpacity="0.7" />
          <rect y="88" width="160" height="22" fill="#15803D" />
          <rect y="86" width="160" height="4" fill="#4ADE80" />
          <rect x="98" y="0" width="24" height="36" fill="#16A34A" stroke="#064E3B" strokeWidth="1.5" />
          <rect x="94" y="30" width="32" height="8" rx="3" fill="#4ADE80" stroke="#166534" />
          <rect x="98" y="68" width="24" height="22" fill="#16A34A" stroke="#064E3B" strokeWidth="1.5" />
          <rect x="94" y="64" width="32" height="8" rx="3" fill="#4ADE80" stroke="#166534" />
          <circle cx="56" cy="52" r="11.5" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" />
          <ellipse cx="48" cy="53" rx="5" ry="3.5" fill="#FEF9C3" />
          <circle cx="60" cy="49" r="3" fill="#FFFFFF" />
          <circle cx="61" cy="49" r="1.5" fill="#0F172A" />
          <path d="M67 52L75 55L67 58V52Z" fill="#F97316" />
        </svg>
      )}

      {gameId === 'goalrush' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="gr-pitch" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14532D" />
              <stop offset="100%" stopColor="#166534" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#gr-pitch)" />
          <rect x="24" y="8" width="112" height="94" rx="5" fill="#15803D" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1.8" />
          <line x1="24" y1="55" x2="136" y2="55" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.6" />
          <circle cx="80" cy="55" r="14" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="1.6" />
          <rect x="52" y="4" width="56" height="12" stroke="#FFFFFF" strokeWidth="2.2" fill="#0F172A" fillOpacity="0.45" />
          <rect x="52" y="4" width="14" height="12" fill="#FACC15" fillOpacity="0.65" />
          <rect x="94" y="4" width="14" height="12" fill="#FACC15" fillOpacity="0.65" />
          <rect x="52" y="94" width="56" height="12" stroke="#38BDF8" strokeWidth="2.2" fill="#0F172A" fillOpacity="0.45" />
          <circle cx="72" cy="30" r="7" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="106" cy="44" r="6.5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
          <path d="M54 68L98 46" stroke="#22D3EE" strokeWidth="2.5" strokeDasharray="4 3" strokeLinecap="round" />
          <path d="M98 46Q108 28 100 12" stroke="#FACC15" strokeWidth="2.4" strokeDasharray="3 2" strokeLinecap="round" />
          <circle cx="54" cy="68" r="8.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.8" />
          <text x="54" y="71.5" textAnchor="middle" fill="#0F172A" fontSize="8" fontWeight="800" fontFamily="sans-serif">10</text>
          <circle cx="98" cy="46" r="8.5" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.8" />
          <text x="98" y="49.5" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="800" fontFamily="sans-serif">7</text>
          <circle cx="90" cy="36" r="4.8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
        </svg>
      )}

      {gameId === 'tictactoe' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="tt-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#120C28" />
              <stop offset="100%" stopColor="#1E1B4B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#tt-bg)" />
          <line x1="64" y1="16" x2="64" y2="94" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
          <line x1="96" y1="16" x2="96" y2="94" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
          <line x1="34" y1="42" x2="126" y2="42" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
          <line x1="34" y1="68" x2="126" y2="68" stroke="#64748B" strokeWidth="3" strokeLinecap="round" />
          <line x1="42" y1="22" x2="118" y2="88" stroke="#22D3EE" strokeOpacity="0.32" strokeWidth="7" strokeLinecap="round" />
          <path d="M43 24L55 36M55 24L43 36" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M74 49L86 61M86 49L74 61" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M105 74L117 86M117 74L105 86" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="111" cy="30" r="7" stroke="#F472B6" strokeWidth="3.5" />
          <circle cx="49" cy="80" r="7" stroke="#F472B6" strokeWidth="3.5" />
        </svg>
      )}

      {gameId === 'bubblepop' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="bp-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1B0E2B" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#bp-bg)" />
          <circle cx="34" cy="24" r="11" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1" />
          <circle cx="58" cy="24" r="11" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1" />
          <circle cx="82" cy="24" r="11" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1" />
          <circle cx="106" cy="24" r="11" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
          <circle cx="130" cy="24" r="11" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <circle cx="46" cy="44" r="11" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1" />
          <circle cx="70" cy="44" r="11" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1" />
          <circle cx="94" cy="44" r="11" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <circle cx="118" cy="44" r="11" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
          <circle cx="80" cy="88" r="10.5" fill="#EC4899" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="77" cy="85" r="2.5" fill="#FFFFFF" fillOpacity="0.6" />
          <line x1="80" y1="74" x2="72" y2="57" stroke="#F472B6" strokeDasharray="3 3" strokeWidth="2.5" />
        </svg>
      )}

      {gameId === 'skyhop' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="sh-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#071630" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#sh-bg)" />
          <circle cx="63" cy="24" r="20" fill="#FACC15" fillOpacity="0.16" />
          <rect x="24" y="80" width="38" height="9" rx="4.5" fill="#22C55E" stroke="#86EFAC" strokeWidth="1" />
          <rect x="92" y="60" width="38" height="9" rx="4.5" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1" />
          <rect x="44" y="40" width="38" height="9" rx="4.5" fill="#F59E0B" stroke="#FDE68A" strokeWidth="1" />
          <circle cx="63" cy="24" r="11" fill="#FACC15" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="60" cy="22" r="2" fill="#0F172A" />
          <circle cx="67" cy="22" r="2" fill="#0F172A" />
        </svg>
      )}

      {gameId === 'molewhack' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="mw-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#065F46" />
              <stop offset="55%" stopColor="#047857" />
              <stop offset="100%" stopColor="#064E3B" />
            </linearGradient>
            <linearGradient id="mw-lawn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
            <linearGradient id="mw-gold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#mw-sky)" />
          {/* Sunburst meadow horizon & arcade wooden deck */}
          <ellipse cx="80" cy="76" rx="88" ry="42" fill="url(#mw-lawn)" opacity="0.55" />
          <rect x="6" y="7" width="148" height="96" rx="10" stroke="#34D399" strokeOpacity="0.28" strokeWidth="1.5" />
          <path d="M0 95H160V110H0V95Z" fill="#022C22" />
          <rect x="14" y="96" width="132" height="4" rx="2" fill="#10B981" fillOpacity="0.3" />

          {/* Top-center burrow & Golden Crown King Mole */}
          <ellipse cx="78" cy="46" rx="24" ry="8.5" fill="#451A03" stroke="#92400E" strokeWidth="1.5" />
          <ellipse cx="78" cy="45" rx="19" ry="5.5" fill="#1C0A00" />
          <path d="M62 45C62 24 69 17 78 17C87 17 94 24 94 45H62Z" fill="url(#mw-gold)" stroke="#FEF08A" strokeWidth="1.4" />
          {/* Crown */}
          <path d="M69 19L71 11L75.5 16L78 10L80.5 16L85 11L87 19H69Z" fill="#FDE047" stroke="#B45309" strokeWidth="1" strokeLinejoin="round" />
          {/* King Mole face */}
          <ellipse cx="78" cy="34" rx="8" ry="6" fill="#FEF3C7" />
          <circle cx="73" cy="27" r="2.2" fill="#0F172A" />
          <circle cx="83" cy="27" r="2.2" fill="#0F172A" />
          <circle cx="72.3" cy="26.2" r="0.7" fill="#FFFFFF" />
          <circle cx="82.3" cy="26.2" r="0.7" fill="#FFFFFF" />
          <ellipse cx="78" cy="31.5" rx="3" ry="2" fill="#FB7185" />
          <path d="M74 35.5Q78 38.5 82 35.5" stroke="#78350F" strokeWidth="1.4" strokeLinecap="round" />
          {/* Paws gripping rim */}
          <ellipse cx="64" cy="44" rx="4" ry="2.5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="0.9" />
          <ellipse cx="92" cy="44" rx="4" ry="2.5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="0.9" />

          {/* Bottom-left burrow & Cheeky Blue-Helmet Mole */}
          <ellipse cx="42" cy="84" rx="25" ry="9" fill="#451A03" stroke="#92400E" strokeWidth="1.5" />
          <ellipse cx="42" cy="83" rx="20" ry="6" fill="#1C0A00" />
          <path d="M26 83C26 62 32 54 42 54C52 54 58 62 58 83H26Z" fill="#A16207" stroke="#FDE68A" strokeWidth="1.2" />
          {/* Blue hard hat */}
          <path d="M26 62C26 52 33 47 42 47C51 47 58 52 58 62H26Z" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1.2" />
          <rect x="24" y="60" width="36" height="3.5" rx="1.75" fill="#38BDF8" />
          <ellipse cx="42" cy="73" rx="8.5" ry="5.5" fill="#FDE68A" />
          <circle cx="37" cy="67.5" r="2.2" fill="#0F172A" />
          <circle cx="47" cy="67.5" r="2.2" fill="#0F172A" />
          <circle cx="36.4" cy="66.8" r="0.7" fill="#FFFFFF" />
          <circle cx="46.4" cy="66.8" r="0.7" fill="#FFFFFF" />
          <ellipse cx="42" cy="71" rx="2.8" ry="1.8" fill="#F43F5E" />
          <rect x="40.5" y="73.5" width="3" height="2.4" rx="0.5" fill="#FFFFFF" />

          {/* Bottom-right burrow & Lit Bomb Decoy */}
          <ellipse cx="120" cy="84" rx="24" ry="8.5" fill="#451A03" stroke="#92400E" strokeWidth="1.5" />
          <ellipse cx="120" cy="83" rx="19" ry="5.5" fill="#1C0A00" />
          <circle cx="120" cy="72" r="12" fill="#1E293B" stroke="#FB7185" strokeWidth="1.6" />
          <circle cx="116" cy="68" r="3" fill="#475569" opacity="0.65" />
          <path d="M120 60C120 55 124 52 128 53" stroke="#F59E0B" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="130" cy="53" r="3" fill="#FACC15" />
          <path d="M116 70L124 78M124 70L116 78" stroke="#FB7185" strokeWidth="2.3" strokeLinecap="round" />

          {/* Angled Arcade Whack Mallet mid-swing near King Mole */}
          <g transform="translate(115 26) rotate(28)">
            <rect x="-4" y="8" width="6.5" height="24" rx="3" fill="#D97706" stroke="#FEF3C7" strokeWidth="1" />
            <rect x="-15" y="-8" width="28" height="17" rx="5" fill="#F43F5E" stroke="#FFE4E6" strokeWidth="1.4" />
            <rect x="-13" y="-6" width="5" height="13" rx="2" fill="#FB7185" />
            <rect x="6" y="-6" width="5" height="13" rx="2" fill="#BE123C" />
          </g>
          {/* Impact star sparks */}
          <path d="M97 22L100 16L103 22L109 23L103 26L105 31L99 28L94 31L96 25L91 23L97 22Z" fill="#FEF08A" stroke="#F59E0B" strokeWidth="0.9" />
          <circle cx="54" cy="24" r="2" fill="#6EE7B7" />
          <circle cx="142" cy="40" r="1.8" fill="#38BDF8" />
        </svg>
      )}

      {gameId === 'meteordodge' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#07091C" />
          <circle cx="24" cy="72" r="1.5" fill="#93C5FD" />
          <circle cx="136" cy="82" r="1.5" fill="#FFFFFF" />
          <circle cx="62" cy="18" r="1.5" fill="#E9D5FF" />
          <circle cx="32" cy="26" r="12" fill="#F97316" stroke="#FED7AA" strokeWidth="1.5" />
          <circle cx="126" cy="36" r="14" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1.5" />
          <circle cx="94" cy="22" r="7" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />
          <path d="M80 60L94 92L80 84L66 92L80 60Z" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="80" cy="76" r="3.5" fill="#FFFFFF" />
        </svg>
      )}

      {gameId === 'patternpulse' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#090F20" />
          <circle cx="80" cy="55" r="46" fill="#38BDF8" fillOpacity="0.1" />
          <rect x="38" y="13" width="38" height="38" rx="10" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1.5" />
          <rect x="84" y="13" width="38" height="38" rx="10" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.5" />
          <rect x="38" y="59" width="38" height="38" rx="10" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.5" />
          <rect x="84" y="59" width="38" height="38" rx="10" fill="#F43F5E" stroke="#FECDD3" strokeWidth="1.5" />
          <circle cx="80" cy="55" r="9" fill="#0F172A" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      )}

      {gameId === 'penaltypro' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="pp-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#071913" />
              <stop offset="100%" stopColor="#14532D" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#pp-sky)" />
          <rect y="76" width="160" height="34" fill="#166534" />
          <rect x="26" y="16" width="108" height="60" stroke="#FFFFFF" strokeWidth="3" fill="#0F172A" fillOpacity="0.45" />
          <path d="M26 36H134M26 56H134M53 16V76M80 16V76M107 16V76" stroke="#FFFFFF" strokeOpacity="0.22" />
          {/* Diving goalkeeper */}
          <g transform="translate(106 44) rotate(52)">
            <rect x="-7" y="-10" width="14" height="16" rx="4" fill="#F59E0B" />
            <circle cx="0" cy="-15" r="4.5" fill="#FDE68A" />
            <circle cx="-13" cy="-13" r="4" fill="#FEF08A" />
            <circle cx="13" cy="-13" r="4" fill="#FEF08A" />
          </g>
          <circle cx="48" cy="34" r="9" stroke="#F43F5E" strokeWidth="2.5" strokeDasharray="3 2" />
          <circle cx="80" cy="90" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
          <circle cx="80" cy="90" r="3" fill="#0F172A" />
        </svg>
      )}

      {gameId === 'freekick' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="fk-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#040B1A" />
              <stop offset="55%" stopColor="#064E3B" />
              <stop offset="100%" stopColor="#15803D" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#fk-sky)" />
          {/* Floodlight glow */}
          <circle cx="24" cy="10" r="16" fill="#FEF08A" fillOpacity="0.16" />
          <circle cx="136" cy="10" r="16" fill="#FEF08A" fillOpacity="0.16" />
          {/* Goal frame & net */}
          <rect x="26" y="14" width="108" height="46" stroke="#FFFFFF" strokeWidth="2.8" fill="#022C22" fillOpacity="0.55" />
          <path d="M44 14V60M62 14V60M80 14V60M98 14V60M116 14V60M26 29H134M26 44H134" stroke="#FFFFFF" strokeOpacity="0.18" />
          {/* Airborne Diving Keeper reaching top corner */}
          <g transform="translate(96 34) rotate(62)">
            <rect x="-6" y="-8" width="12" height="14" rx="3.5" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1" />
            <circle cx="0" cy="-12" r="4" fill="#FDE68A" />
            <circle cx="-11" cy="-11" r="3.5" fill="#FEF08A" />
            <circle cx="11" cy="-11" r="3.5" fill="#FEF08A" />
          </g>
          {/* 3-man red wall */}
          <rect x="44" y="54" width="12" height="20" rx="3.5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x="59" y="54" width="12" height="20" rx="3.5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.2" />
          <rect x="74" y="54" width="12" height="20" rx="3.5" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.2" />
          {/* Banana-curve shot */}
          <path d="M80 96C122 82 128 48 112 27" stroke="#FACC15" strokeWidth="2.8" strokeDasharray="4 3" strokeLinecap="round" />
          <circle cx="112" cy="27" r="7" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
          <circle cx="112" cy="27" r="2.8" fill="#0F172A" />
        </svg>
      )}

      {gameId === 'tennisace' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ta-stadium" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#091534" />
              <stop offset="100%" stopColor="#0F275E" />
            </linearGradient>
            <linearGradient id="ta-court" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1D4ED8" />
              <stop offset="100%" stopColor="#2563EB" />
            </linearGradient>
            <linearGradient id="ta-trail" x1="0" y1="1" x2="1" y2="0">
              <stop offset="0%" stopColor="#BEF264" stopOpacity="0.1" />
              <stop offset="100%" stopColor="#BEF264" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ta-stadium)" />
          {/* Stadium floodlight glow */}
          <circle cx="80" cy="10" r="55" fill="#38BDF8" fillOpacity="0.12" />
          {/* Perspective hard-court */}
          <polygon points="26,12 134,12 146,98 14,98" fill="url(#ta-court)" stroke="#FFFFFF" strokeWidth="2" />
          {/* Doubles alleys & service lines */}
          <line x1="39" y1="12" x2="31" y2="98" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.2" />
          <line x1="121" y1="12" x2="129" y2="98" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="1.2" />
          <line x1="35" y1="34" x2="125" y2="34" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.2" />
          <line x1="32" y1="74" x2="128" y2="74" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.2" />
          <line x1="80" y1="34" x2="80" y2="74" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.2" />
          {/* Center Net with tension posts */}
          <rect x="14" y="51" width="132" height="7" fill="#0F172A" fillOpacity="0.45" />
          <line x1="14" y1="51" x2="146" y2="51" stroke="#F8FAFC" strokeWidth="2.2" />
          <line x1="14" y1="58" x2="146" y2="58" stroke="#94A3B8" strokeWidth="1" />
          <path d="M24 51V58M36 51V58M48 51V58M60 51V58M72 51V58M84 51V58M96 51V58M108 51V58M120 51V58M132 51V58" stroke="#E2E8F0" strokeOpacity="0.4" strokeWidth="0.9" />
          <rect x="11" y="48" width="4" height="11" rx="1.5" fill="#E2E8F0" />
          <rect x="145" y="48" width="4" height="11" rx="1.5" fill="#E2E8F0" />
          {/* Top Opponent Crimson Racket */}
          <g transform="translate(56, 23) rotate(-22)">
            <rect x="-2" y="9" width="4" height="12" rx="1.5" fill="#FB7185" />
            <ellipse cx="0" cy="0" rx="8.5" ry="11" fill="#881337" fillOpacity="0.45" stroke="#F43F5E" strokeWidth="2.4" />
            <path d="M-5 -6L5 -6M-7 0L7 0M-5 6L5 6M-3 -9L-3 9M3 -9L3 9" stroke="#FECDD3" strokeOpacity="0.55" strokeWidth="0.8" />
          </g>
          {/* Bottom Player Cyan Racket */}
          <g transform="translate(96, 85) rotate(24)">
            <rect x="-2" y="10" width="4.5" height="13" rx="1.8" fill="#0284C7" />
            <ellipse cx="0" cy="0" rx="9.5" ry="12" fill="#0C4A6E" fillOpacity="0.45" stroke="#38BDF8" strokeWidth="2.6" />
            <path d="M-6 -7L6 -7M-8 0L8 0M-6 7L6 7M-3.5 -10L-3.5 10M3.5 -10L3.5 10" stroke="#BAE6FD" strokeOpacity="0.65" strokeWidth="0.8" />
          </g>
          {/* High-speed cross-court ball trajectory & glowing tennis ball */}
          <path d="M90 77Q68 58 104 37" stroke="url(#ta-trail)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="5 3" />
          <circle cx="106" cy="36" r="8.5" fill="#BEF264" fillOpacity="0.28" />
          <circle cx="106" cy="36" r="5.8" fill="#BEF264" stroke="#FFFFFF" strokeWidth="1.2" />
          <path d="M102 33Q106 36 102 39M110 33Q106 36 110 39" stroke="#4D7C0F" strokeWidth="1" strokeLinecap="round" />
        </svg>
      )}

      {gameId === 'minigolf' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#064E3B" />
          <rect x="18" y="16" width="124" height="78" rx="16" fill="#10B981" stroke="#065F46" strokeWidth="5" />
          <rect x="66" y="34" width="28" height="12" rx="4" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1" />
          <circle cx="118" cy="36" r="7.5" fill="#0F172A" stroke="#34D399" strokeWidth="1.5" />
          <line x1="118" y1="12" x2="118" y2="36" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M118 12L136 18L118 24Z" fill="#EF4444" />
          <circle cx="42" cy="72" r="6" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1" />
          <line x1="42" y1="72" x2="72" y2="58" stroke="#FFFFFF" strokeOpacity="0.7" strokeDasharray="3 3" strokeWidth="2" />
        </svg>
      )}

      {gameId === 'mazerunner' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#061024" />
          <rect x="22" y="13" width="116" height="84" rx="6" fill="#0A1936" stroke="#06B6D4" strokeWidth="3" />
          <path d="M52 14V56M80 34V96M108 14V74M24 38H52M80 38H108M52 74H80M108 56H136" stroke="#22D3EE" strokeWidth="3" strokeLinecap="round" />
          <circle cx="38" cy="26" r="6" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.5" />
          <polygon points="94,22 99,28 94,34 89,28" fill="#FACC15" />
          <circle cx="122" cy="82" r="7.5" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.5" />
        </svg>
      )}

      {gameId === 'basketball' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="bk-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E1B4B" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#bk-bg)" />
          <rect x="50" y="14" width="60" height="36" rx="5" fill="#F8FAFC" stroke="#94A3B8" strokeWidth="2" />
          <rect x="68" y="25" width="24" height="16" stroke="#EF4444" strokeWidth="2.2" />
          <ellipse cx="80" cy="48" rx="16" ry="4" stroke="#F97316" strokeWidth="3" />
          <path d="M66 50L70 68H90L94 50" stroke="#FFFFFF" strokeWidth="1.6" strokeDasharray="3 2" />
          <circle cx="80" cy="84" r="13.5" fill="#F97316" stroke="#7C2D12" strokeWidth="2" />
          <path d="M67 84H93M80 71V97" stroke="#7C2D12" strokeWidth="1.5" />
        </svg>
      )}

      {gameId === 'airhockey' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#070C18" />
          <rect x="18" y="12" width="124" height="86" rx="14" fill="#0C152B" stroke="#38BDF8" strokeWidth="3" />
          <line x1="18" y1="55" x2="142" y2="55" stroke="#EC4899" strokeOpacity="0.65" strokeWidth="2" />
          <circle cx="80" cy="55" r="14" stroke="#EC4899" strokeOpacity="0.65" strokeWidth="2" />
          <circle cx="80" cy="28" r="10.5" fill="#F43F5E" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="80" cy="82" r="10.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="96" cy="52" r="6" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
        </svg>
      )}

      {gameId === 'bowling' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#17143B" />
          <polygon points="48,14 112,14 134,104 26,104" fill="#FDE68A" fillOpacity="0.9" />
          <circle cx="80" cy="24" r="5" fill="#FFFFFF" stroke="#EF4444" strokeWidth="1.5" />
          <circle cx="71" cy="30" r="5" fill="#FFFFFF" stroke="#EF4444" strokeWidth="1.5" />
          <circle cx="89" cy="30" r="5" fill="#FFFFFF" stroke="#EF4444" strokeWidth="1.5" />
          <circle cx="80" cy="36" r="5" fill="#FFFFFF" stroke="#EF4444" strokeWidth="1.5" />
          <circle cx="84" cy="78" r="14.5" fill="#4F46E5" stroke="#C7D2FE" strokeWidth="1.8" />
          <circle cx="81" cy="73" r="2.2" fill="#0F172A" />
          <circle cx="88" cy="73" r="2.2" fill="#0F172A" />
        </svg>
      )}

      {gameId === 'boxing' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ringchamp-spot" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE047" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#1F0B12" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="#160812" />
          {/* Sweeping arena spotlights */}
          <polygon points="34,0 84,84 48,84" fill="url(#ringchamp-spot)" />
          <polygon points="126,0 112,84 76,84" fill="url(#ringchamp-spot)" />
          {/* Ring canvas & turnbuckle posts */}
          <polygon points="10,76 150,76 160,110 0,110" fill="#1E293B" />
          <rect x="10" y="30" width="5" height="52" rx="2" fill="#2563EB" />
          <rect x="145" y="30" width="5" height="52" rx="2" fill="#EF4444" />
          <line x1="15" y1="36" x2="145" y2="36" stroke="#EF4444" strokeWidth="2.4" />
          <line x1="15" y1="50" x2="145" y2="50" stroke="#F8FAFC" strokeWidth="2" />
          <line x1="15" y1="64" x2="145" y2="64" stroke="#3B82F6" strokeWidth="2.4" />
          {/* Rival Boxer (Red Corner) */}
          <rect x="92" y="48" width="22" height="24" rx="6" fill="#B91C1C" stroke="#FCA5A5" strokeWidth="1.2" />
          <circle cx="103" cy="39" r="9" fill="#FCA5A5" />
          <rect x="94" y="34" width="18" height="3.5" rx="1.5" fill="#EF4444" />
          <circle cx="91" cy="54" r="8" fill="#EF4444" stroke="#FFFFFF" strokeWidth="1.5" />
          {/* Player Boxer (Blue Corner) throwing hook */}
          <rect x="44" y="48" width="24" height="26" rx="6" fill="#1D4ED8" stroke="#93C5FD" strokeWidth="1.2" />
          <circle cx="55" cy="38" r="9.5" fill="#FDE68A" />
          <rect x="46" y="33" width="18" height="3.5" rx="1.5" fill="#38BDF8" />
          <circle cx="75" cy="49" r="9" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.8" />
          {/* Impact Starburst */}
          <polygon points="83,35 86,44 95,46 87,51 89,60 83,54 77,60 79,51 71,46 80,44" fill="#FACC15" />
        </svg>
      )}

      {gameId === 'fruitdash' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#1D1026" />
          <circle cx="48" cy="46" r="16" fill="#EF4444" stroke="#22C55E" strokeWidth="3" />
          <circle cx="108" cy="64" r="14" fill="#F97316" stroke="#FED7AA" strokeWidth="1.5" />
          <circle cx="82" cy="28" r="10" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" />
          <path d="M22 86L136 20" stroke="#FFFFFF" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      )}

      {gameId === 'carrush' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="tlSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#090D24" />
              <stop offset="100%" stopColor="#1E1B4B" />
            </linearGradient>
            <linearGradient id="tlRoad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0F172A" />
              <stop offset="100%" stopColor="#1E293B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#tlSky)" />
          <circle cx="80" cy="24" r="16" fill="#F97316" opacity="0.85" />
          <rect x="0" y="26" width="160" height="84" fill="#064E3B" />
          <polygon points="56,26 104,26 144,110 16,110" fill="url(#tlRoad)" />
          <line x1="56" y1="26" x2="16" y2="110" stroke="#FACC15" strokeWidth="2.5" />
          <line x1="104" y1="26" x2="144" y2="110" stroke="#FACC15" strokeWidth="2.5" />
          <line x1="72" y1="28" x2="58" y2="110" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="7 6" />
          <line x1="88" y1="28" x2="102" y2="110" stroke="#CBD5E1" strokeWidth="1.5" strokeDasharray="7 6" />
          <rect x="44" y="42" width="16" height="22" rx="4" fill="#9333EA" stroke="#E9D5FF" strokeWidth="1" />
          <rect x="99" y="54" width="16" height="22" rx="4" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1" />
          <circle cx="80" cy="46" r="7" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" />
          <text x="80" y="49" textAnchor="middle" fill="#713F12" fontSize="8" fontWeight="900" fontFamily="monospace">$</text>
          <polygon points="75,99 77,108 79,99" fill="#38BDF8" />
          <polygon points="81,99 83,108 85,99" fill="#F97316" />
          <rect x="70" y="68" width="20" height="32" rx="5" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
          <rect x="78.5" y="69" width="3" height="30" fill="rgba(255,255,255,0.45)" />
          <rect x="73" y="75" width="14" height="9" rx="2" fill="#0F172A" />
        </svg>
      )}

      {gameId === 'colorring' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#0D081D" />
          <circle cx="80" cy="55" r="42" fill="#38BDF8" fillOpacity="0.1" />
          <path d="M80 20 A30 30 0 0 1 110 50" stroke="#38BDF8" strokeWidth="9" strokeLinecap="round" />
          <path d="M110 50 A30 30 0 0 1 80 80" stroke="#F43F5E" strokeWidth="9" strokeLinecap="round" />
          <path d="M80 80 A30 30 0 0 1 50 50" stroke="#FACC15" strokeWidth="9" strokeLinecap="round" />
          <path d="M50 50 A30 30 0 0 1 80 20" stroke="#A855F7" strokeWidth="9" strokeLinecap="round" />
          <circle cx="80" cy="50" r="8.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      )}

      {gameId === 'worddash' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#0A1429" />
          <rect x="20" y="36" width="26" height="34" rx="6" fill="#0EA5E9" stroke="#BAE6FD" strokeWidth="1" />
          <rect x="51" y="36" width="26" height="34" rx="6" fill="#3B82F6" stroke="#BFDBFE" strokeWidth="1" />
          <rect x="82" y="36" width="26" height="34" rx="6" fill="#8B5CF6" stroke="#DDD6FE" strokeWidth="1" />
          <rect x="113" y="36" width="26" height="34" rx="6" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <text x="33" y="58" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800" fontFamily="sans-serif">P</text>
          <text x="64" y="58" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800" fontFamily="sans-serif">L</text>
          <text x="95" y="58" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800" fontFamily="sans-serif">A</text>
          <text x="126" y="58" textAnchor="middle" fill="#FFFFFF" fontSize="15" fontWeight="800" fontFamily="sans-serif">Y</text>
        </svg>
      )}

      {gameId === 'mathblitz' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#150E2B" />
          <rect x="24" y="18" width="112" height="34" rx="8" fill="#1E1B4B" stroke="#8B5CF6" strokeWidth="2" />
          <text x="80" y="40" textAnchor="middle" fill="#FFFFFF" fontSize="16" fontWeight="800" fontFamily="monospace">7 × 8 = ?</text>
          <rect x="24" y="60" width="52" height="28" rx="7" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1" />
          <rect x="84" y="60" width="52" height="28" rx="7" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <text x="50" y="79" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="700" fontFamily="monospace">54</text>
          <text x="110" y="79" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="700" fontFamily="monospace">56</text>
        </svg>
      )}

      {gameId === 'stacktower' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#091020" />
          <rect x="34" y="82" width="92" height="14" rx="3" fill="#EF4444" stroke="#FCA5A5" strokeWidth="0.9" />
          <rect x="40" y="66" width="80" height="14" rx="3" fill="#F97316" stroke="#FED7AA" strokeWidth="0.9" />
          <rect x="46" y="50" width="68" height="14" rx="3" fill="#FACC15" stroke="#FEF08A" strokeWidth="0.9" />
          <rect x="52" y="34" width="56" height="14" rx="3" fill="#22C55E" stroke="#BBF7D0" strokeWidth="0.9" />
          <rect x="66" y="18" width="48" height="14" rx="3" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="0.9" />
        </svg>
      )}

      {gameId === 'galaxystrike' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <radialGradient id="gx-glow" cx="0.5" cy="0.5" r="0.6">
              <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#050916" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="#050916" />
          <rect width="160" height="110" fill="url(#gx-glow)" />
          <circle cx="24" cy="40" r="1.4" fill="#FFFFFF" />
          <circle cx="138" cy="64" r="1.4" fill="#93C5FD" />
          <rect x="30" y="18" width="24" height="16" rx="4" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1" />
          <rect x="68" y="18" width="24" height="16" rx="4" fill="#F43F5E" stroke="#FECDD3" strokeWidth="1" />
          <rect x="106" y="18" width="24" height="16" rx="4" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1" />
          <rect x="78" y="46" width="4" height="18" rx="2" fill="#38BDF8" />
          <path d="M80 68L98 96L80 89L62 96L80 68Z" fill="#2563EB" stroke="#93C5FD" strokeWidth="1.5" />
          <circle cx="80" cy="83" r="4" fill="#38BDF8" />
        </svg>
      )}

      {gameId === 'neonpinball' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#060B1A" />
          <circle cx="56" cy="34" r="13" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.8" />
          <circle cx="104" cy="34" r="13" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.8" />
          <circle cx="80" cy="54" r="14" fill="#FACC15" stroke="#FEF9C3" strokeWidth="2" />
          <line x1="42" y1="84" x2="72" y2="94" stroke="#38BDF8" strokeWidth="7" strokeLinecap="round" />
          <line x1="118" y1="84" x2="88" y2="94" stroke="#38BDF8" strokeWidth="7" strokeLinecap="round" />
          <circle cx="80" cy="76" r="6" fill="#FFFFFF" />
        </svg>
      )}

      {gameId === 'mazechomp' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#050917" />
          <rect x="16" y="16" width="128" height="78" rx="10" stroke="#2563EB" strokeWidth="4" />
          <path d="M52 55 L34 39 A24 24 0 1 1 34 71 Z" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
          <circle cx="78" cy="55" r="4" fill="#93C5FD" />
          <circle cx="96" cy="55" r="4" fill="#93C5FD" />
          <path d="M114 66 V52 A12 12 0 0 1 138 52 V66 Z" fill="#F43F5E" />
          <circle cx="121" cy="50" r="2.5" fill="#FFFFFF" />
          <circle cx="131" cy="50" r="2.5" fill="#FFFFFF" />
        </svg>
      )}

      {gameId === 'cyberdash' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#050918" />
          <rect x="0" y="84" width="160" height="26" fill="#0D1730" />
          <rect x="0" y="82" width="160" height="3" fill="#38BDF8" />
          <rect x="34" y="42" width="24" height="24" rx="4" transform="rotate(-14 46 54)" fill="#2563EB" stroke="#38BDF8" strokeWidth="2" />
          <polygon points="94,82 106,56 118,82" fill="#F43F5E" stroke="#FDA4AF" strokeWidth="1" />
          <polygon points="118,82 130,56 142,82" fill="#F43F5E" stroke="#FDA4AF" strokeWidth="1" />
        </svg>
      )}

      {gameId === 'tankduel' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#070C1A" />
          <rect x="74" y="28" width="12" height="54" rx="3" fill="#1E293B" stroke="#3B82F6" strokeWidth="1.5" />
          <rect x="24" y="42" width="28" height="22" rx="4" fill="#2563EB" stroke="#93C5FD" strokeWidth="1" />
          <rect x="48" y="50" width="16" height="6" rx="2" fill="#E2E8F0" />
          <rect x="108" y="42" width="28" height="22" rx="4" fill="#F43F5E" stroke="#FECDD3" strokeWidth="1" />
          <rect x="96" y="50" width="16" height="6" rx="2" fill="#E2E8F0" />
          <circle cx="68" cy="24" r="4.5" fill="#38BDF8" />
        </svg>
      )}

      {gameId === 'asteroidblast' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#050916" />
          <polygon points="114,22 134,30 130,52 108,56 98,36" fill="#1E3A8A" stroke="#60A5FA" strokeWidth="2" />
          <polygon points="36,24 52,32 46,48 28,44" fill="#1E3A8A" stroke="#38BDF8" strokeWidth="2" />
          <path d="M56 76L76 62L66 86L56 76Z" fill="#2563EB" stroke="#38BDF8" strokeWidth="2" />
          <circle cx="88" cy="52" r="3.5" fill="#FACC15" />
        </svg>
      )}

      {gameId === 'archerypro' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="archSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#091126" />
              <stop offset="65%" stopColor="#2E1A47" />
              <stop offset="100%" stopColor="#7C2D12" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#archSky)" />
          <circle cx="88" cy="64" r="24" fill="#F97316" fillOpacity="0.28" />
          <polygon points="0,78 28,50 56,74 90,44 128,70 160,52 160,82 0,82" fill="#0F172A" />
          <rect y="78" width="160" height="32" fill="#064E3B" />
          <line x1="68" y1="74" x2="62" y2="92" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
          <line x1="108" y1="74" x2="114" y2="92" stroke="#78350F" strokeWidth="3" strokeLinecap="round" />
          <circle cx="88" cy="52" r="28" fill="#F8FAFC" stroke="#B45309" strokeWidth="3" />
          <circle cx="88" cy="52" r="21" fill="#0F172A" />
          <circle cx="88" cy="52" r="14" fill="#2563EB" />
          <circle cx="88" cy="52" r="8" fill="#EF4444" />
          <circle cx="88" cy="52" r="3.5" fill="#FACC15" />
          <path d="M22 20 Q42 56 22 92" stroke="#92400E" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <line x1="22" y1="22" x2="14" y2="56" stroke="#E2E8F0" strokeWidth="1" />
          <line x1="22" y1="90" x2="14" y2="56" stroke="#E2E8F0" strokeWidth="1" />
          <line x1="88" y1="52" x2="132" y2="26" stroke="#E2E8F0" strokeWidth="2.5" strokeLinecap="round" />
          <polygon points="88,52 94,46 92,53" fill="#CBD5E1" />
          <polygon points="126,30 135,23 131,32" fill="#38BDF8" />
          <polygon points="129,25 137,20 133,28" fill="#38BDF8" />
        </svg>
      )}

      {gameId === 'dartsmaster' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#060B18" />
          <circle cx="80" cy="55" r="40" fill="#0F172A" stroke="#475569" strokeWidth="3" />
          <circle cx="80" cy="55" r="30" stroke="#2563EB" strokeWidth="6" />
          <circle cx="80" cy="55" r="18" stroke="#F43F5E" strokeWidth="5" />
          <circle cx="80" cy="55" r="7" fill="#FACC15" />
          <circle cx="80" cy="55" r="2.5" fill="#FFFFFF" />
        </svg>
      )}

      {gameId === 'gemswap' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#080F24" />
          <rect x="34" y="20" width="24" height="24" rx="6" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1.2" />
          <rect x="68" y="20" width="24" height="24" rx="6" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1.2" />
          <rect x="102" y="20" width="24" height="24" rx="6" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1.2" />
          <rect x="34" y="58" width="24" height="24" rx="6" fill="#F43F5E" stroke="#FECDD3" strokeWidth="1.2" />
          <rect x="68" y="58" width="24" height="24" rx="6" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
          <rect x="102" y="58" width="24" height="24" rx="6" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />
        </svg>
      )}

      {gameId === 'beatdrop' && (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#060A16" />
          <line x1="48" y1="0" x2="48" y2="110" stroke="#1E293B" strokeWidth="2" />
          <line x1="80" y1="0" x2="80" y2="110" stroke="#1E293B" strokeWidth="2" />
          <line x1="112" y1="0" x2="112" y2="110" stroke="#1E293B" strokeWidth="2" />
          <rect x="20" y="22" width="22" height="12" rx="4" fill="#38BDF8" />
          <rect x="53" y="48" width="22" height="12" rx="4" fill="#2563EB" />
          <rect x="85" y="18" width="22" height="12" rx="4" fill="#A855F7" />
          <rect x="117" y="64" width="22" height="12" rx="4" fill="#10B981" />
          <line x1="10" y1="86" x2="150" y2="86" stroke="#38BDF8" strokeWidth="3" />
        </svg>
      )}

      {!CORE_ARTWORK_IDS.has(gameId) && <ExtendedGameArt gameId={gameId} />}
    </div>
  );
}
