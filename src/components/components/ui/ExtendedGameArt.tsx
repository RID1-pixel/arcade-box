import { GameId } from '../../types';

export function ExtendedGameArt({ gameId }: { gameId: GameId }) {
  switch (gameId) {
    // ==================== ADVENTURE (12) ====================
    case 'relicraider':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-rr-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#140C06" />
              <stop offset="100%" stopColor="#2A170A" />
            </linearGradient>
            <radialGradient id="ext-rr-torch" cx="0.16" cy="0.22" r="0.4">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#140C06" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="ext-rr-portal" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor="#A5F3FC" />
              <stop offset="65%" stopColor="#06B6D4" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#06B6D4" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-rr-bg)" />
          <rect width="160" height="110" fill="url(#ext-rr-torch)" />
          {/* Sandstone Temple Tile Seams */}
          <g stroke="#451A03" strokeWidth="1" opacity="0.65">
            <path d="M0 28H160M0 56H160M0 84H160M40 0V110M80 0V110M120 0V110" />
          </g>
          {/* Torch Sconce */}
          <rect x="16" y="24" width="4" height="10" rx="1" fill="#78350F" />
          <path d="M18 14C21 19 21 24 18 25C15 24 15 19 18 14Z" fill="#FBBF24" />
          {/* 3D Beveled Rune Pillars */}
          <rect x="26" y="46" width="22" height="22" rx="4" fill="#57534E" stroke="#F59E0B" strokeWidth="1.6" />
          <path d="M37 51V63M31 57H43" stroke="#FBBF24" strokeOpacity="0.6" strokeWidth="1.4" />
          <rect x="106" y="64" width="22" height="22" rx="4" fill="#57534E" stroke="#F59E0B" strokeWidth="1.6" />
          {/* Armed Spike Pressure Plate */}
          <rect x="64" y="80" width="24" height="12" rx="2" fill="#292524" stroke="#78716C" />
          <polygon points="70,86 73,78 76,86" fill="#EF4444" />
          <polygon points="78,86 81,78 84,86" fill="#EF4444" />
          {/* Cyan Exit Portal */}
          <circle cx="132" cy="28" r="18" fill="url(#ext-rr-portal)" />
          <circle cx="132" cy="28" r="11" stroke="#67E8F9" strokeWidth="2.5" strokeDasharray="5 3" />
          {/* Golden Mayan Idol & Brass Key */}
          <polygon points="82,22 93,38 82,54 71,38" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" />
          <circle cx="82" cy="38" r="3" fill="#10B981" />
          <circle cx="48" cy="84" r="6" stroke="#FACC15" strokeWidth="2.4" />
          <path d="M54 84H64M61 84V88" stroke="#FACC15" strokeWidth="2.2" />
          {/* Explorer Hero with Hat */}
          <g transform="translate(52, 52)">
            <circle cx="0" cy="0" r="8" fill="#0284C7" stroke="#E0F2FE" strokeWidth="1.4" />
            <ellipse cx="0" cy="-3" rx="9" ry="3" fill="#D97706" />
            <rect x="-4" y="-7" width="8" height="4" rx="1.5" fill="#B45309" />
          </g>
        </svg>
      );

    case 'shadowcrypt':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-sc-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#080614" />
              <stop offset="100%" stopColor="#16102B" />
            </linearGradient>
            <radialGradient id="ext-sc-torchL" cx="0.14" cy="0.32" r="0.32">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#080614" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="ext-sc-cone" x1="1" y1="0.2" x2="0" y2="0.8">
              <stop offset="0%" stopColor="#F43F5E" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#F43F5E" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-sc-bg)" />
          <rect width="160" height="110" fill="url(#ext-sc-torchL)" />
          {/* Dungeon flagstone floor */}
          <g stroke="#2B224D" strokeWidth="1" opacity="0.6">
            <path d="M0 24H160M0 48H160M0 72H160M0 96H160M32 0V110M64 0V110M96 0V110M128 0V110" />
          </g>
          {/* Vault Exit Archway at top center */}
          <path d="M62 20C62 8 98 8 98 20V26H62Z" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.8" />
          <circle cx="80" cy="18" r="5" fill="#0EA5E9" fillOpacity="0.55" />
          {/* Warm wall torch */}
          <rect x="14" y="34" width="4" height="10" rx="1" fill="#78350F" />
          <path d="M16 24C19 29 19 34 16 35C13 34 13 29 16 24Z" fill="#FBBF24" />
          {/* Guard sweeping red searchlight vision cone */}
          <path d="M126 36L54 64L88 102Z" fill="url(#ext-sc-cone)" stroke="#FB7185" strokeOpacity="0.45" strokeWidth="1" />
          {/* Shadow-blocking Crypt Pillar */}
          <rect x="64" y="48" width="26" height="26" rx="4" fill="#1E183B" stroke="#8B5CF6" strokeWidth="1.8" />
          <rect x="69" y="53" width="16" height="16" rx="2" fill="#2E225C" />
          <path d="M77 56V66M72 61H82" stroke="#A78BFA" strokeOpacity="0.55" strokeWidth="1.4" />
          {/* Sentinel Guard holding lantern */}
          <g transform="translate(128, 34)">
            <circle cx="0" cy="0" r="10" fill="#881337" stroke="#FDA4AF" strokeWidth="1.6" />
            <rect x="-6" y="-4" width="12" height="5" rx="2" fill="#E2E8F0" />
            <rect x="-4" y="-2" width="8" height="2" rx="1" fill="#F43F5E" />
            <circle cx="-11" cy="3" r="4" fill="#FBBF24" stroke="#F43F5E" strokeWidth="1.2" />
          </g>
          {/* Hooded Shadow Rogue stealthing safely behind pillar */}
          <g transform="translate(42, 74)">
            <circle cx="0" cy="0" r="12" fill="#38BDF8" fillOpacity="0.14" />
            <path d="M-9 10L0 -11L9 10Z" fill="#312E81" stroke="#A78BFA" strokeWidth="1.6" />
            <circle cx="0" cy="-2" r="5" fill="#1E1B4B" />
            <circle cx="-2" cy="-2" r="1.4" fill="#38BDF8" />
            <circle cx="2" cy="-2" r="1.4" fill="#38BDF8" />
          </g>
          {/* Glowing Soul Crystal & Gold Crypt Coin */}
          <polygon points="34,24 41,34 34,44 27,34" fill="#C4B5FD" stroke="#FFFFFF" strokeWidth="1.4" />
          <circle cx="118" cy="82" r="7.5" fill="#FACC15" stroke="#CA8A04" strokeWidth="1.6" />
          <circle cx="118" cy="82" r="3.5" fill="#FEF08A" />
        </svg>
      );

    case 'skyislands':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-si-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#082F49" />
              <stop offset="100%" stopColor="#071932" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-si-sky)" />
          <ellipse cx="106" cy="28" rx="28" ry="11" fill="#1E3A8A" stroke="#7DD3FC" strokeWidth="2" />
          <circle cx="106" cy="28" r="6" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1" />
          <line x1="56" y1="68" x2="106" y2="28" stroke="#BAE6FD" strokeWidth="2.5" strokeDasharray="4 2" />
          <circle cx="56" cy="68" r="9" fill="#FACC15" stroke="#FFFFFF" strokeWidth="2" />
          <path d="M0 94Q32 82 68 94Q110 80 160 94V110H0Z" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
        </svg>
      );

    case 'lavatemple':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-lt-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#120504" />
              <stop offset="100%" stopColor="#2E0B07" />
            </linearGradient>
            <linearGradient id="ext-lt-lava" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FACC15" />
              <stop offset="30%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-lt-bg)" />
          {/* Cracked Basalt Cavern Walls */}
          <rect x="0" y="0" width="14" height="110" fill="#29120C" />
          <rect x="146" y="0" width="14" height="110" fill="#29120C" />
          <path d="M4 18L11 30L6 44M156 26L148 38L154 54" stroke="#F97316" strokeOpacity="0.55" strokeWidth="1.4" />
          {/* Obsidian Magma Spring Pad */}
          <rect x="20" y="68" width="44" height="10" rx="3" fill="#0E7490" stroke="#22D3EE" strokeWidth="1.4" />
          <rect x="33" y="64" width="18" height="4" rx="1.5" fill="#22D3EE" />
          {/* Cracked Crumbling Ledge */}
          <rect x="88" y="48" width="48" height="10" rx="3" fill="#9A3412" stroke="#FACC15" strokeWidth="1.4" />
          <path d="M104 49L112 54L118 58" stroke="#FEF08A" strokeWidth="1.3" />
          {/* Upper Stone Ledge + Golden Gem */}
          <rect x="32" y="24" width="44" height="9" rx="3" fill="#57534E" stroke="#FB923C" strokeWidth="1.3" />
          <polygon points="54,10 60,16 54,22 48,16" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.1" />
          {/* Leaping Climber with Jet-Boot Glow */}
          <path d="M42 63Q72 24 106 44" stroke="#38BDF8" strokeDasharray="3 3" strokeOpacity="0.6" strokeWidth="1.6" />
          <g transform="translate(82, 34)">
            <polygon points="-4,10 0,18 4,10" fill="#FB923C" />
            <rect x="-6" y="-4" width="12" height="14" rx="4" fill="#0284C7" stroke="#E0F2FE" strokeWidth="1.2" />
            <circle cx="0" cy="-7" r="4.5" fill="#FACC15" />
            <rect x="-3" y="-8.5" width="7" height="2.6" rx="1" fill="#22D3EE" />
          </g>
          {/* Surging Magma Tide */}
          <path d="M0 86Q28 80 56 86T112 86T160 86V110H0Z" fill="url(#ext-lt-lava)" />
          <circle cx="30" cy="78" r="2" fill="#FDE047" />
          <circle cx="128" cy="76" r="2.2" fill="#FB923C" />
        </svg>
      );

    case 'piratecove':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-pc-sea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#052540" />
              <stop offset="100%" stopColor="#031424" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-pc-sea)" />
          {/* Caustic Ocean Swells & Whirlpool Maelstrom */}
          <path d="M0 24Q24 19 48 24T96 24T160 24" stroke="#38BDF8" strokeOpacity="0.22" strokeWidth="1.5" />
          <circle cx="84" cy="84" r="18" stroke="#38BDF8" strokeOpacity="0.35" strokeDasharray="6 4" strokeWidth="2" />
          <circle cx="84" cy="84" r="10" stroke="#7DD3FC" strokeOpacity="0.45" strokeDasharray="4 3" strokeWidth="1.5" />
          <circle cx="84" cy="84" r="4.5" fill="#020617" />
          {/* Tropical Palm Reef */}
          <circle cx="23" cy="25" r="15" stroke="#BAE6FD" strokeOpacity="0.45" strokeWidth="1.6" />
          <circle cx="23" cy="25" r="12" fill="#D97706" />
          <circle cx="23" cy="25" r="7.5" fill="#15803D" />
          <path d="M23 25L14 16M23 25L32 16M23 25L23 13" stroke="#4ADE80" strokeWidth="2.4" strokeLinecap="round" />
          {/* TNT Powder Keg */}
          <rect x="108" y="69" width="14" height="16" rx="3" fill="#991B1B" stroke="#FACC15" strokeWidth="1.5" />
          <text x="115" y="79" textAnchor="middle" fill="#FEF08A" fontSize="6" fontWeight="800" fontFamily="monospace">TNT</text>
          {/* Broadside & Bow Chaser Cannonballs */}
          <path d="M58 55H106" stroke="#FDE047" strokeDasharray="3 3" strokeOpacity="0.7" strokeWidth="1.8" />
          <circle cx="88" cy="55" r="4" fill="#FACC15" stroke="#FFFFFF" strokeWidth="1" />
          <circle cx="58" cy="36" r="4.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
          {/* Man-o'-War Boss Ship */}
          <g transform="translate(126, 36) rotate(-25)">
            <path d="M-17 -9H12L20 0L12 9H-17Z" fill="#450A0A" stroke="#FACC15" strokeWidth="1.5" />
            <rect x="-5" y="-13" width="6" height="26" rx="2" fill="#0F172A" />
            <rect x="5" y="-9" width="4" height="18" rx="1" fill="#FACC15" />
          </g>
          {/* Player Twin-Sail Wooden Galleon */}
          <g transform="translate(46, 62)">
            <path d="M-24 14Q-32 4 -24 -6" stroke="#38BDF8" strokeOpacity="0.55" strokeWidth="2" />
            <path d="M-16 -9H12L21 0L12 9H-16Z" fill="#78350F" stroke="#FDE68A" strokeWidth="1.6" />
            <rect x="-5" y="-14" width="6" height="28" rx="2" fill="#F8FAFC" />
            <rect x="5" y="-10" width="4" height="20" rx="1.5" fill="#FEF08A" />
          </g>
          {/* 3X Broadside Crate */}
          <rect x="128" y="82" width="18" height="14" rx="3" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1.5" />
          <text x="137" y="92" textAnchor="middle" fill="#FFFFFF" fontSize="7" fontWeight="900" fontFamily="monospace">3X</text>
        </svg>
      );

    case 'frostcavern':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#061929" />
          <rect x="24" y="14" width="112" height="82" rx="6" fill="#0B2942" stroke="#38BDF8" strokeWidth="1.8" />
          <rect x="64" y="24" width="20" height="20" rx="4" fill="#155E75" stroke="#67E8F9" strokeWidth="1.5" />
          <rect x="98" y="60" width="20" height="20" rx="4" fill="#155E75" stroke="#67E8F9" strokeWidth="1.5" />
          <path d="M38 74H90V34H116" stroke="#38BDF8" strokeWidth="3" strokeDasharray="5 3" strokeLinecap="round" />
          <circle cx="38" cy="74" r="8" fill="#FACC15" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="116" cy="34" r="9" fill="#22D3EE" stroke="#ECFEFF" strokeWidth="1.5" />
        </svg>
      );

    case 'junglerun':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-jr-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#042416" />
              <stop offset="100%" stopColor="#0A3A24" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-jr-bg)" />
          {/* Sunbeams & distant Mayan temple pyramid */}
          <polygon points="28,0 52,0 84,110 48,110" fill="#FDE047" fillOpacity="0.08" />
          <path d="M98 84V56H106V45H114V36H130V45H138V56H146V84Z" fill="#0D4A2E" />
          {/* Stone temple ledges with moss */}
          <rect x="-4" y="80" width="56" height="18" rx="3" fill="#57534E" />
          <path d="M-4 80H52V85C42 87 32 83 22 86C12 88 4 84 -4 86Z" fill="#22C55E" />
          <rect x="110" y="74" width="54" height="18" rx="3" fill="#57534E" />
          <path d="M110 74H164V79C152 81 142 77 132 80C122 82 114 78 110 80Z" fill="#22C55E" />
          {/* Hanging leafy liana vine */}
          <path d="M74 0Q80 34 94 56" stroke="#4ADE80" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M77 20L84 17L80 25Z" fill="#22C55E" />
          <path d="M84 37L77 35L82 43Z" fill="#22C55E" />
          {/* Articulated Explorer Hero swinging on vine */}
          <path d="M88 57L94 52" stroke="#FDE68A" strokeWidth="2.4" strokeLinecap="round" />
          <rect x="82" y="57" width="11" height="13" rx="3" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1" />
          <path d="M85 70L81 80M91 70L96 79" stroke="#78350F" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="88" cy="52" r="4.5" fill="#FDE68A" />
          <path d="M80 49H96L93 44H83Z" fill="#D97706" />
          {/* Golden Mayan Sun Idol */}
          <polygon points="126,34 134,42 130,52 122,52 118,42" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />
          <circle cx="126" cy="43" r="2.5" fill="#10B981" />
        </svg>
      );

    case 'cybervault':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-cv-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#050A1C" />
              <stop offset="100%" stopColor="#0C1738" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-cv-bg)" />
          {/* Encrypted Circuit Grid */}
          <g stroke="#1E3A8A" strokeOpacity="0.45" strokeWidth="1">
            <path d="M20 14H140M20 38H140M20 62H140M20 86H140M44 14V96M80 14V96M116 14V96" />
          </g>
          {/* Multi-branch Split Laser Paths */}
          <path d="M16 38H62V80H132" stroke="#22D3EE" strokeWidth="5" strokeOpacity="0.28" strokeLinecap="round" />
          <path d="M16 38H62V80H132" stroke="#67E8F9" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M62 38H128" stroke="#A855F7" strokeWidth="4" strokeOpacity="0.32" strokeLinecap="round" />
          <path d="M62 38H128" stroke="#E9D5FF" strokeWidth="2" strokeLinecap="round" />
          {/* Laser Emitter */}
          <polygon points="10,30 22,38 10,46" fill="#0284C7" stroke="#67E8F9" strokeWidth="1.5" />
          {/* Beam Splitter Diamond */}
          <polygon points="62,28 72,38 62,48 52,38" fill="#6D28D9" stroke="#FDE047" strokeWidth="1.8" />
          {/* Quantum Portal Ring & Mirror */}
          <line x1="54" y1="72" x2="70" y2="88" stroke="#FACC15" strokeWidth="4" strokeLinecap="round" />
          <circle cx="96" cy="80" r="8" stroke="#EC4899" strokeWidth="2.5" fill="#EC4899" fillOpacity="0.2" />
          {/* Encrypted Data Cores */}
          <rect x="120" y="28" width="20" height="20" rx="5" fill="#10B981" fillOpacity="0.32" stroke="#34D399" strokeWidth="2" />
          <circle cx="130" cy="38" r="4" fill="#A7F3D0" />
          <rect x="120" y="70" width="20" height="20" rx="5" fill="#10B981" fillOpacity="0.32" stroke="#34D399" strokeWidth="2" />
          <circle cx="130" cy="80" r="4" fill="#A7F3D0" />
        </svg>
      );

    case 'desertruins':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-dr-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#170C04" />
              <stop offset="100%" stopColor="#3B1E09" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-dr-bg)" />
          {/* Pyramid Masonry Courses */}
          <g stroke="#92400E" strokeOpacity="0.35" strokeWidth="1">
            <path d="M0 24H160M0 48H160M0 72H160M40 0V24M96 0V24M68 24V48M124 24V48" />
          </g>
          {/* Temple Floor */}
          <rect y="84" width="160" height="26" fill="#451A03" />
          <rect y="84" width="160" height="3.5" fill="#D97706" />
          {/* Sun-Carved Rolling Temple Boulder */}
          <circle cx="34" cy="54" r="30" fill="#78716C" stroke="#E7E5E4" strokeWidth="2.2" />
          <path d="M16 42L50 66M26 28L42 78" stroke="#44403C" strokeWidth="2.5" />
          <circle cx="34" cy="54" r="11" stroke="#44403C" strokeWidth="2.2" />
          {/* Overhead Hanging Stone Crusher */}
          <rect x="108" y="0" width="22" height="38" rx="2" fill="#78350F" stroke="#D97706" strokeWidth="1.6" />
          <rect x="108" y="34" width="22" height="5" fill="#FACC15" />
          {/* Dashing Fedora Explorer with Ankh Shield */}
          <circle cx="82" cy="68" r="15" stroke="#22D3EE" strokeWidth="2" strokeOpacity="0.8" />
          <rect x="76" y="61" width="12" height="15" rx="3" fill="#0284C7" />
          <circle cx="82" cy="56" r="4.5" fill="#FDE68A" />
          <rect x="74" y="51" width="16" height="2.4" fill="#D97706" />
          {/* Twin Floor Spikes & Winged Scarab */}
          <polygon points="122,84 128,64 134,84" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1" />
          <polygon points="133,84 139,62 145,84" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1" />
          <ellipse cx="144" cy="24" rx="5" ry="7" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
          <ellipse cx="137" cy="23" rx="5" ry="2.5" fill="#FEF08A" fillOpacity="0.8" />
        </svg>
      );

    case 'deepabyss':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-da-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#042442" />
              <stop offset="55%" stopColor="#031227" />
              <stop offset="100%" stopColor="#01050D" />
            </linearGradient>
            <linearGradient id="ext-da-beam" x1="0" y1="0.5" x2="1" y2="0.5">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-da-bg)" />
          <path d="M0 94Q40 84 82 92T160 88V110H0Z" fill="#081326" />
          <polygon points="56,58 160,12 160,96" fill="url(#ext-da-beam)" />
          {/* Striped Reef Tiger Shark Boss */}
          <g transform="translate(122, 48)">
            <ellipse cx="0" cy="0" rx="28" ry="12" fill="#B45309" stroke="#FDE68A" strokeWidth="1.2" />
            <path d="M-10 -9L-12 4M-1 -10L-3 5M8 -9L6 4" stroke="#1C1917" strokeWidth="2.5" />
            <path d="M-4 -11Q4 -28 11 -24L10 -10Z" fill="#92400E" />
            <circle cx="-17" cy="-3" r="2.5" fill="#FACC15" />
          </g>
          {/* Power-Up 2X Fish */}
          <circle cx="102" cy="84" r="12" fill="#FACC15" fillOpacity="0.22" stroke="#FACC15" strokeWidth="1.3" />
          <ellipse cx="101" cy="84" rx="7.5" ry="5" fill="#FACC15" />
          <polygon points="108,84 114,79 114,89" fill="#FACC15" />
          <text x="100" y="86.5" textAnchor="middle" fill="#0F172A" fontSize="6" fontWeight="900" fontFamily="monospace">2X</text>
          {/* Twin 2X Torpedoes */}
          <rect x="64" y="48" width="14" height="4" rx="2" fill="#FACC15" />
          <rect x="68" y="60" width="14" height="4" rx="2" fill="#FACC15" />
          {/* Shielded Explorer Submarine */}
          <circle cx="38" cy="58" r="23" fill="#22D3EE" fillOpacity="0.14" stroke="#67E8F9" strokeWidth="1.6" />
          <rect x="14" y="54" width="6" height="8" rx="1.5" fill="#94A3B8" />
          <rect x="30" y="40" width="10" height="7" rx="2" fill="#EAB308" />
          <ellipse cx="38" cy="58" rx="18" ry="10.5" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.4" />
          <circle cx="46" cy="57" r="4.5" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
        </svg>
      );

    case 'starodyssey':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-so-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#040212" />
              <stop offset="100%" stopColor="#140834" />
            </linearGradient>
            <radialGradient id="ext-so-sun" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
              <stop offset="45%" stopColor="#EA580C" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#040212" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="ext-so-bh" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor="#A855F7" stopOpacity="0.6" />
              <stop offset="55%" stopColor="#EC4899" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#040212" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-so-bg)" />
          <circle cx="18" cy="22" r="1.3" fill="#E0F2FE" />
          <circle cx="88" cy="14" r="1" fill="#FFFFFF" />
          <circle cx="144" cy="78" r="1.4" fill="#C084FC" />
          {/* Blazing System Sun & Burn Field */}
          <circle cx="34" cy="30" r="28" fill="url(#ext-so-sun)" />
          <circle cx="34" cy="30" r="24" stroke="#FB923C" strokeOpacity="0.7" strokeDasharray="3 3" strokeWidth="1.3" />
          <circle cx="34" cy="30" r="11" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" />
          {/* Black Hole Gravity Well & Accretion Vortex */}
          <circle cx="124" cy="78" r="24" fill="url(#ext-so-bh)" />
          <circle cx="124" cy="78" r="22" stroke="#E879F9" strokeOpacity="0.5" strokeDasharray="3 3" strokeWidth="1.1" />
          <path d="M113 70 A 14 14 0 0 1 136 72" stroke="#F472B6" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M135 86 A 14 14 0 0 1 112 84" stroke="#A855F7" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="124" cy="78" r="7.5" fill="#020107" stroke="#FB923C" strokeWidth="1.6" />
          {/* Source Ringed Planet */}
          <circle cx="38" cy="80" r="21" stroke="#FFFFFF" strokeOpacity="0.28" strokeDasharray="3 3" strokeWidth="1.4" />
          <circle cx="38" cy="80" r="10.5" fill="#A855F7" stroke="#E9D5FF" strokeWidth="1.4" />
          <ellipse cx="38" cy="80" rx="16" ry="4" transform="rotate(-20 38 80)" stroke="#E2E8F0" strokeOpacity="0.65" strokeWidth="2" />
          {/* Reversing Target Planet */}
          <circle cx="118" cy="28" r="20" stroke="#F472B6" strokeOpacity="0.82" strokeDasharray="3 3" strokeWidth="1.6" />
          <circle cx="118" cy="28" r="10.5" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1.4" />
          <text x="118" y="31.5" textAnchor="middle" fontSize="8.5" fontWeight="bold" fill="#FDF2F8">⇄</text>
          {/* Starfighter Slingshot */}
          <path d="M54 62 Q82 44 100 34" stroke="#38BDF8" strokeWidth="2" strokeDasharray="4 3" />
          <g transform="translate(76, 50) rotate(-25)">
            <polygon points="-12,0 -5,-3 -5,3" fill="#38BDF8" />
            <polygon points="10,0 -5,-7 -2,0 -5,7" fill="#F8FAFC" stroke="#A855F7" strokeWidth="1.3" />
          </g>
        </svg>
      );

    case 'dragonkeep':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <radialGradient id="ext-dk-fire" cx="0.72" cy="0.45" r="0.55">
              <stop offset="0%" stopColor="#EF4444" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#14070D" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="#14070D" />
          <rect width="160" height="110" fill="url(#ext-dk-fire)" />
          <path d="M0 84H160V110H0Z" fill="#292524" />
          <rect x="0" y="76" width="18" height="8" fill="#44403C" />
          <rect x="30" y="76" width="18" height="8" fill="#44403C" />
          <rect x="142" y="76" width="18" height="8" fill="#44403C" />
          <rect x="26" y="54" width="12" height="22" rx="3" fill="#64748B" />
          <rect x="27" y="42" width="10" height="11" rx="3" fill="#CBD5E1" />
          <path d="M29 42C24 35 20 38 18 42" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
          <line x1="36" y1="56" x2="50" y2="40" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />
          <path d="M48 44A14 18 0 0 1 48 76" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="68" cy="54" r="6" fill="#F97316" stroke="#FDE047" strokeWidth="2" />
          <path d="M126 38L148 16L152 44Z" fill="#991B1B" />
          <ellipse cx="126" cy="64" rx="16" ry="18" fill="#DC2626" />
          <ellipse cx="121" cy="66" rx="8" ry="12" fill="#FDBA74" />
          <path d="M118 52Q106 34 94 26" stroke="#DC2626" strokeWidth="6" strokeLinecap="round" />
          <path d="M114 60Q98 52 84 48" stroke="#DC2626" strokeWidth="6" strokeLinecap="round" />
          <path d="M116 68Q104 72 92 70" stroke="#DC2626" strokeWidth="6" strokeLinecap="round" />
          <rect x="82" y="21" width="15" height="8" rx="3" fill="#DC2626" stroke="#FDE047" strokeWidth="1" />
          <rect x="72" y="43" width="15" height="8" rx="3" fill="#DC2626" stroke="#FDE047" strokeWidth="1" />
          <rect x="80" y="65" width="15" height="8" rx="3" fill="#DC2626" stroke="#FDE047" strokeWidth="1" />
          <circle cx="87" cy="24" r="1.6" fill="#FDE047" />
          <circle cx="77" cy="46" r="1.6" fill="#FDE047" />
          <circle cx="85" cy="68" r="1.6" fill="#FDE047" />
        </svg>
      );

    // ==================== ACTION (9) ====================
    case 'laservanguard':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-lv-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#030714" />
              <stop offset="100%" stopColor="#09152E" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-lv-bg)" />
          {/* Cosmic Defense Grid */}
          <g stroke="#1E3A8A" strokeOpacity="0.35" strokeWidth="1">
            <path d="M0 32H160M0 64H160M40 0V110M80 0V110M120 0V110" />
          </g>
          {/* Refracted Multi-Rays hitting Sentinel Ships */}
          <line x1="80" y1="48" x2="36" y2="26" stroke="#22D3EE" strokeWidth="5" strokeOpacity="0.32" />
          <line x1="80" y1="48" x2="36" y2="26" stroke="#E0F2FE" strokeWidth="2" />
          <line x1="80" y1="48" x2="80" y2="14" stroke="#22D3EE" strokeWidth="5" strokeOpacity="0.32" />
          <line x1="80" y1="48" x2="80" y2="14" stroke="#FFFFFF" strokeWidth="2" />
          <line x1="80" y1="48" x2="124" y2="26" stroke="#22D3EE" strokeWidth="5" strokeOpacity="0.32" />
          <line x1="80" y1="48" x2="124" y2="26" stroke="#E0F2FE" strokeWidth="2" />
          {/* Armored Sentinel Drones */}
          <polygon points="36,16 48,26 36,36 24,26" fill="#E11D48" stroke="#FECDD3" strokeWidth="1.4" />
          <polygon points="80,8 93,18 80,28 67,18" fill="#F97316" stroke="#FED7AA" strokeWidth="1.4" />
          <polygon points="124,16 136,26 124,36 112,26" fill="#9333EA" stroke="#E9D5FF" strokeWidth="1.4" />
          {/* Main Prism Laser Beam */}
          <line x1="80" y1="48" x2="80" y2="74" stroke="#06B6D4" strokeWidth="8" strokeOpacity="0.4" />
          <line x1="80" y1="48" x2="80" y2="74" stroke="#FFFFFF" strokeWidth="3" />
          {/* Crystal Prism */}
          <polygon points="80,38 90,48 80,58 70,48" fill="#38BDF8" fillOpacity="0.45" stroke="#BAE6FD" strokeWidth="2" />
          {/* Vanguard Laser Turret */}
          <path d="M80 70L100 94L80 86L60 94Z" fill="#0284C7" stroke="#E0F2FE" strokeWidth="1.8" />
        </svg>
      );

    case 'mecharena':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-ma-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#120917" />
              <stop offset="100%" stopColor="#260C1D" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-ma-bg)" />
          {/* Central Cyber-Foundry Reactor Turbine */}
          <circle cx="80" cy="55" r="24" stroke="#334155" strokeWidth="1.5" strokeDasharray="6 4" />
          <circle cx="80" cy="55" r="9" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
          <rect x="10" y="10" width="140" height="90" rx="10" stroke="#9F1239" strokeWidth="2" />
          {/* Reinforced Steel Cover Barricade */}
          <rect x="88" y="54" width="10" height="32" rx="3" fill="#475569" stroke="#38BDF8" strokeWidth="1.5" />
          {/* Shoulder Micro-Missiles + Plasma Fire */}
          <path d="M62 42Q86 24 114 28" stroke="#FACC15" strokeWidth="2.2" strokeDasharray="4 2" />
          <line x1="66" y1="54" x2="110" y2="62" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" />
          {/* Siege Titan Boss */}
          <rect x="112" y="20" width="26" height="24" rx="5" fill="#7F1D1D" stroke="#FACC15" strokeWidth="1.6" />
          <circle cx="125" cy="32" r="5" fill="#FB7185" />
          {/* Shield Sentinel */}
          <path d="M114 66A14 14 0 0 0 114 86" stroke="#22D3EE" strokeWidth="2.4" />
          <rect x="118" y="66" width="18" height="18" rx="4" fill="#6366F1" stroke="#E0E7FF" strokeWidth="1.4" />
          {/* Battle Mech with Dash Trail */}
          <circle cx="30" cy="56" r="12" fill="#38BDF8" fillOpacity="0.16" />
          <g transform="translate(46, 56)">
            <circle cx="0" cy="0" r="20" stroke="#22D3EE" strokeOpacity="0.45" strokeWidth="1.8" strokeDasharray="4 3" />
            <rect x="-12" y="-14" width="24" height="5" rx="2" fill="#475569" />
            <rect x="-12" y="9" width="24" height="5" rx="2" fill="#475569" />
            <rect x="-10" y="-10" width="20" height="20" rx="5" fill="#E11D48" stroke="#FDE047" strokeWidth="1.8" />
            <rect x="6" y="-6" width="12" height="4" rx="1" fill="#E2E8F0" />
            <rect x="6" y="2" width="12" height="4" rx="1" fill="#E2E8F0" />
            <circle cx="2" cy="0" r="4" fill="#38BDF8" />
          </g>
        </svg>
      );

    case 'botswarm':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <radialGradient id="ext-bs-emp" cx="0.5" cy="0.5" r="0.5">
              <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="#06091B" />
          {/* Hex Cyber-Hive Grid */}
          <g stroke="#312E81" strokeOpacity="0.5" strokeWidth="1">
            <polygon points="30,18 42,10 54,18 54,32 42,40 30,32" />
            <polygon points="106,18 118,10 130,18 130,32 118,40 106,32" />
            <polygon points="68,42 80,34 92,42 92,56 80,64 68,56" />
          </g>
          {/* EMP Shockwave Ring & Lightning Arcs */}
          <circle cx="80" cy="54" r="38" fill="url(#ext-bs-emp)" stroke="#22D3EE" strokeWidth="1.6" strokeDasharray="5 3" />
          <path d="M80 74L48 34L84 24L116 38L98 58" stroke="#67E8F9" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          {/* Winged Cyber-Bots */}
          <g transform="translate(48, 34)">
            <polygon points="-13,-4 -7,0 -13,4" fill="#34D399" />
            <polygon points="13,-4 7,0 13,4" fill="#34D399" />
            <circle cx="0" cy="0" r="7" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.3" />
          </g>
          <g transform="translate(84, 24)">
            <circle cx="0" cy="0" r="8" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.4" />
            <circle cx="0" cy="0" r="3" fill="#78350F" />
          </g>
          <g transform="translate(116, 38)">
            <polygon points="-13,-4 -7,0 -13,4" fill="#F472B6" />
            <polygon points="13,-4 7,0 13,4" fill="#F472B6" />
            <circle cx="0" cy="0" r="7" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1.3" />
          </g>
          <circle cx="98" cy="58" r="6.5" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.2" />
          {/* Sleek EMP Interceptor Craft */}
          <path d="M80 68L96 94L80 88L64 94Z" fill="#6366F1" stroke="#E0E7FF" strokeWidth="1.6" />
        </svg>
      );

    case 'turboblaster':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-tb-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1B0905" />
              <stop offset="50%" stopColor="#2B0E06" />
              <stop offset="100%" stopColor="#1B0905" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-tb-bg)" />
          {/* Volcanic Magma Canyon Walls */}
          <path d="M0 0H160V16L134 22L102 15L66 24L32 14L0 20Z" fill="#451A03" stroke="#F97316" strokeWidth="1.4" />
          <path d="M0 92L34 86L68 95L104 85L138 92L160 88V110H0Z" fill="#451A03" stroke="#F97316" strokeWidth="1.4" />
          {/* Erupting Lava Geyser */}
          <rect x="92" y="54" width="12" height="36" rx="4" fill="#F97316" fillOpacity="0.65" stroke="#FDE047" strokeWidth="1.2" />
          {/* Heat Nova Missiles */}
          <rect x="54" y="52" width="18" height="4" rx="2" fill="#FACC15" />
          <rect x="76" y="42" width="14" height="3.5" rx="1.7" fill="#FB923C" />
          <rect x="74" y="64" width="14" height="3.5" rx="1.7" fill="#FB923C" />
          {/* Player Canyon Jet */}
          <path d="M18 44L48 54L18 64L24 54Z" fill="#F97316" stroke="#FEF08A" strokeWidth="1.6" />
          <polygon points="10,51 18,54 10,57" fill="#38BDF8" />
          {/* Enemy Gunships */}
          <polygon points="122,32 142,42 122,52" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1.3" />
          <polygon points="118,64 140,74 118,84" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1.3" />
        </svg>
      );

    case 'neonsniper':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#04140F" />
          {/* Cyber skyline silhouette */}
          <path d="M0 110V68H22V52H40V76H58V44H76V72H106V48H128V66H146V56H160V110Z" fill="#06281E" />
          <rect x="63" y="52" width="4" height="6" fill="#10B981" fillOpacity="0.45" />
          <rect x="114" y="56" width="5" height="6" fill="#34D399" fillOpacity="0.4" />
          {/* Tactical sniper reticle */}
          <circle cx="80" cy="54" r="34" fill="#064E3B" fillOpacity="0.22" stroke="#10B981" strokeWidth="2.4" />
          <circle cx="80" cy="54" r="24" stroke="#34D399" strokeDasharray="4 4" strokeWidth="1" />
          <line x1="80" y1="12" x2="80" y2="96" stroke="#34D399" strokeWidth="1.4" />
          <line x1="38" y1="54" x2="122" y2="54" stroke="#34D399" strokeWidth="1.4" />
          {/* Targeted Cyber Drone inside scope */}
          <polygon points="80,43 92,54 80,65 68,54" fill="#E11D48" stroke="#FDA4AF" strokeWidth="1.4" />
          <circle cx="80" cy="54" r="3.5" fill="#FACC15" />
        </svg>
      );

    case 'orbitdefense':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#061326" />
          <circle cx="80" cy="55" r="24" stroke="#0EA5E9" strokeWidth="2.5" />
          <circle cx="80" cy="55" r="10.5" fill="#0284C7" stroke="#BAE6FD" strokeWidth="1.5" />
          <circle cx="97" cy="38" r="6" fill="#BAE6FD" />
          <line x1="102" y1="33" x2="124" y2="18" stroke="#7DD3FC" strokeWidth="3" />
          <circle cx="128" cy="16" r="6.5" fill="#F59E0B" />
          <circle cx="32" cy="78" r="7" fill="#EC4899" />
        </svg>
      );

    case 'dronestrike':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#060D1E" />
          <path d="M46 76L98 16L142 52Z" fill="#38BDF8" fillOpacity="0.18" stroke="#38BDF8" strokeOpacity="0.45" strokeWidth="1" />
          <circle cx="46" cy="76" r="24" stroke="#22D3EE" strokeOpacity="0.45" strokeDasharray="3 3" strokeWidth="1.5" />
          <path d="M46 76Q66 36 102 26" stroke="#60A5FA" strokeWidth="2" strokeDasharray="4 2" />
          <path d="M46 76Q96 76 128 46" stroke="#FACC15" strokeWidth="2" strokeDasharray="4 2" />
          <line x1="34" y1="68" x2="58" y2="84" stroke="#93C5FD" strokeWidth="2.5" />
          <circle cx="34" cy="68" r="5" stroke="#60A5FA" strokeWidth="1.5" />
          <circle cx="58" cy="84" r="5" stroke="#60A5FA" strokeWidth="1.5" />
          <polygon points="56,64 48,86 38,76" fill="#2563EB" stroke="#FFFFFF" strokeWidth="1.5" />
          <rect x="94" y="18" width="16" height="16" stroke="#FACC15" strokeWidth="1.8" />
          <circle cx="102" cy="26" r="5" fill="#EF4444" />
          <rect x="120" y="38" width="16" height="16" stroke="#FACC15" strokeWidth="1.8" />
          <polygon points="128,40 134,46 128,52 122,46" fill="#14B8A6" />
        </svg>
      );

    case 'plasmasiege':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-ps-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#120420" />
              <stop offset="100%" stopColor="#260830" />
            </linearGradient>
            <radialGradient id="ext-ps-neb" cx="0.5" cy="0.35" r="0.6">
              <stop offset="0%" stopColor="#EC4899" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#120420" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-ps-bg)" />
          <rect width="160" height="110" fill="url(#ext-ps-neb)" />
          {/* Citadel Side Conduits & Orbital Reactor Ring */}
          <rect x="0" y="0" width="10" height="110" fill="#1E1B4B" />
          <rect x="150" y="0" width="10" height="110" fill="#1E1B4B" />
          <circle cx="80" cy="48" r="42" stroke="#6366F1" strokeOpacity="0.28" strokeDasharray="5 4" strokeWidth="1.4" />
          {/* Overcharge Nova Railbeam */}
          <rect x="66" y="6" width="28" height="72" rx="6" fill="#EC4899" fillOpacity="0.32" />
          <rect x="74" y="6" width="12" height="72" fill="#F472B6" fillOpacity="0.65" />
          <rect x="78" y="6" width="4" height="72" fill="#FFFFFF" />
          {/* Plasma Dreadnought Boss */}
          <polygon points="80,8 112,20 104,34 56,34 48,20" fill="#701A75" stroke="#FACC15" strokeWidth="1.5" />
          <circle cx="54" cy="24" r="4" fill="#38BDF8" />
          <circle cx="106" cy="24" r="4" fill="#38BDF8" />
          {/* Plasma Prisms & Cruiser */}
          <polygon points="36,48 44,56 36,64 28,56" fill="#22D3EE" stroke="#E0F2FE" strokeWidth="1.2" />
          <polygon points="124,48 132,56 124,64 116,56" fill="#22D3EE" stroke="#E0F2FE" strokeWidth="1.2" />
          <circle cx="80" cy="72" r="6" fill="#22D3EE" stroke="#FFFFFF" strokeWidth="1.2" />
          <path d="M80 74L100 96L80 90L60 96Z" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1.8" />
        </svg>
      );

    case 'cosmicraid':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <radialGradient id="ext-cr-neb" cx="0.5" cy="0.35" r="0.6">
              <stop offset="0%" stopColor="#9333EA" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#090416" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="#090416" />
          <rect width="160" height="110" fill="url(#ext-cr-neb)" />
          {/* Drifting Asteroid Cover */}
          <circle cx="32" cy="64" r="10" fill="#475569" stroke="#94A3B8" strokeWidth="1.3" />
          <circle cx="128" cy="66" r="9" fill="#475569" stroke="#94A3B8" strokeWidth="1.3" />
          {/* Dreadnought Cruiser Boss + Sweeping Ion Beam */}
          <path d="M80 28L98 92H62Z" fill="#EF4444" fillOpacity="0.22" />
          <line x1="80" y1="28" x2="80" y2="92" stroke="#FCA5A5" strokeOpacity="0.55" strokeWidth="2.4" />
          <polygon points="80,10 112,24 102,38 58,38 48,24" fill="#7F1D1D" stroke="#FB7185" strokeWidth="1.6" />
          <circle cx="80" cy="24" r="6" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />
          {/* Bullet Ring */}
          {[25, 65, 115, 155, 205, 245, 295, 335].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={80 + Math.cos(rad) * 34}
                cy={48 + Math.sin(rad) * 20}
                r="3.2"
                fill="#FB7185"
              />
            );
          })}
          {/* Graze Halo & Nova Raider */}
          <circle cx="48" cy="84" r="14" stroke="#22D3EE" strokeDasharray="3 2" strokeWidth="1.6" />
          <path d="M48 74L57 92L48 88L39 92Z" fill="#A855F7" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      );

    // ==================== ARCADE (8) ====================
    case 'hypertrack':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-ht-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#04081A" />
              <stop offset="55%" stopColor="#0B1942" />
              <stop offset="100%" stopColor="#070D24" />
            </linearGradient>
            <linearGradient id="ext-ht-deck" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1E3A8A" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#0F172A" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-ht-sky)" />
          {/* Horizon Synthwave Ringed Sun & City Skyline */}
          <circle cx="80" cy="36" r="18" fill="#38BDF8" fillOpacity="0.22" stroke="#38BDF8" strokeOpacity="0.55" strokeWidth="1.2" />
          <path d="M0 44H16V26H28V44H42V32H54V44H106V30H120V44H134V22H148V44H160V48H0Z" fill="#0F1D45" />
          {/* 3D Perspective Mag-Track Deck & Lanes */}
          <polygon points="56,44 104,44 146,110 14,110" fill="url(#ext-ht-deck)" />
          <line x1="56" y1="44" x2="14" y2="110" stroke="#38BDF8" strokeWidth="2.2" />
          <line x1="104" y1="44" x2="146" y2="110" stroke="#38BDF8" strokeWidth="2.2" />
          <line x1="72" y1="44" x2="58" y2="110" stroke="#60A5FA" strokeDasharray="6 5" strokeOpacity="0.7" strokeWidth="1.4" />
          <line x1="88" y1="44" x2="102" y2="110" stroke="#60A5FA" strokeDasharray="6 5" strokeOpacity="0.7" strokeWidth="1.4" />
          {/* Overhead Glowing Neon Track Arches */}
          <path d="M46 58A34 26 0 0 1 114 58" stroke="#38BDF8" strokeOpacity="0.55" strokeWidth="1.8" />
          <path d="M26 86A54 38 0 0 1 134 86" stroke="#22D3EE" strokeOpacity="0.85" strokeWidth="2.2" />
          {/* Track Boost Pad & Laser Gate */}
          <polygon points="46,72 56,72 51,64" fill="#34D399" />
          <rect x="98" y="54" width="18" height="10" rx="2" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1" />
          <polygon points="80,48 85,54 80,60 75,54" fill="#FACC15" />
          {/* Twin Plasma Thruster Trails + Detailed Hovercraft */}
          <polygon points="73,92 67,110 76,110" fill="#22D3EE" fillOpacity="0.75" />
          <polygon points="87,92 84,110 93,110" fill="#22D3EE" fillOpacity="0.75" />
          <polygon points="80,65 98,92 88,96 80,91 72,96 62,92" fill="#2563EB" stroke="#BAE6FD" strokeWidth="1.5" />
          <polygon points="80,71 84,82 76,82" fill="#7DD3FC" />
        </svg>
      );

    case 'lavaleap':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-ll-lava" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FACC15" />
              <stop offset="35%" stopColor="#F97316" />
              <stop offset="100%" stopColor="#B91C1C" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="#170806" />
          <rect x="0" y="0" width="12" height="110" fill="#29120C" />
          <rect x="148" y="0" width="12" height="110" fill="#29120C" />
          <path d="M0 88Q30 82 60 88T120 88T160 88V110H0Z" fill="url(#ext-ll-lava)" />
          {/* Obsidian Bounce Spring Platform */}
          <rect x="18" y="66" width="42" height="9" rx="3" fill="#0E7490" stroke="#22D3EE" strokeWidth="1.4" />
          <rect x="31" y="62" width="16" height="4" fill="#22D3EE" />
          {/* Cracked Basalt Ledge & Coin */}
          <rect x="94" y="48" width="44" height="9" rx="3" fill="#9A3412" stroke="#FACC15" strokeWidth="1.4" />
          <path d="M110 49L116 53L122 57" stroke="#FEF08A" strokeWidth="1.2" />
          <circle cx="116" cy="34" r="6" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />
          {/* Erupting Magma Fireball */}
          <circle cx="80" cy="74" r="6" fill="#F97316" />
          <circle cx="80" cy="74" r="3" fill="#FEF08A" />
          {/* Articulated Magma-Jumper */}
          <path d="M39 61Q68 20 104 43" stroke="#FACC15" strokeDasharray="3 3" strokeWidth="1.8" />
          <g transform="translate(72, 34)">
            <polygon points="-4,9 0,16 4,9" fill="#FB923C" />
            <rect x="-5" y="-4" width="10" height="12" rx="3" fill="#0284C7" stroke="#E0F2FE" strokeWidth="1.2" />
            <circle cx="0" cy="-6" r="4.5" fill="#FACC15" />
            <rect x="-2" y="-7.5" width="6" height="2.4" fill="#22D3EE" />
          </g>
        </svg>
      );

    case 'pulseglider':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#05111D" />
          {/* Synth Equalizer Skyline */}
          <rect x="16" y="72" width="12" height="38" fill="#06B6D4" fillOpacity="0.16" />
          <rect x="34" y="60" width="12" height="50" fill="#06B6D4" fillOpacity="0.16" />
          <rect x="114" y="64" width="12" height="46" fill="#06B6D4" fillOpacity="0.16" />
          <rect x="132" y="54" width="12" height="56" fill="#06B6D4" fillOpacity="0.16" />
          {/* Beveled Laser Crystal Barriers */}
          <rect x="74" y="6" width="12" height="34" rx="3" fill="#E11D48" stroke="#FECDD3" strokeWidth="1.3" />
          <rect x="78" y="10" width="4" height="26" fill="#FFFFFF" fillOpacity="0.4" />
          <rect x="74" y="76" width="12" height="30" rx="3" fill="#E11D48" stroke="#FECDD3" strokeWidth="1.3" />
          <rect x="78" y="80" width="4" height="22" fill="#FFFFFF" fillOpacity="0.4" />
          {/* Gold Ring & Glow Pulse Wave */}
          <ellipse cx="98" cy="58" rx="6" ry="15" stroke="#FACC15" strokeWidth="2.8" />
          <polyline points="12,78 52,38 88,74 124,38" stroke="#22D3EE" strokeOpacity="0.38" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
          <polyline points="12,78 52,38 88,74 124,38" stroke="#E0F2FE" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          {/* Angled Delta Craft */}
          <g transform="translate(124, 38) rotate(-45)">
            <polygon points="10,0 -8,-7 -4,0 -8,7" fill="#06B6D4" stroke="#FFFFFF" strokeWidth="1.4" />
          </g>
        </svg>
      );

    case 'railgrinder':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#060F22" />
          {/* Cyber Skyline */}
          <rect x="14" y="56" width="24" height="54" fill="#0F172A" />
          <rect x="64" y="42" width="28" height="68" fill="#0F172A" />
          <rect x="118" y="50" width="26" height="60" fill="#0F172A" />
          {/* 3 Glowing Neon Sky-Rails + Gap + Boost Pad */}
          <line x1="10" y1="30" x2="150" y2="30" stroke="#38BDF8" strokeWidth="3.5" />
          <line x1="10" y1="60" x2="80" y2="60" stroke="#7DD3FC" strokeWidth="4" />
          <line x1="112" y1="60" x2="150" y2="60" stroke="#38BDF8" strokeWidth="3.5" />
          <line x1="10" y1="90" x2="150" y2="90" stroke="#38BDF8" strokeWidth="3.5" />
          <rect x="26" y="85" width="22" height="6" rx="2" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          {/* Trick Ring & Hoverboard Flip Skater */}
          <ellipse cx="96" cy="40" rx="6.5" ry="14" stroke="#FACC15" strokeWidth="2.8" />
          <g transform="translate(56, 44) rotate(-18)">
            <rect x="-11" y="6" width="22" height="4.5" rx="2" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1" />
            <rect x="-4" y="-5" width="8" height="11" rx="2.5" fill="#1E293B" />
            <circle cx="1" cy="-9" r="4" fill="#FACC15" />
            <rect x="1" y="-10.5" width="4" height="2.4" fill="#22D3EE" />
          </g>
          {/* Spinning Electrified Rail Drone */}
          <polygon points="130,19 134,25 140,29 134,33 130,39 126,33 120,29 126,25" fill="#F43F5E" stroke="#FDE047" strokeWidth="1.2" />
        </svg>
      );

    case 'neonsurfer':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-ns-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#080B26" />
              <stop offset="55%" stopColor="#1D1147" />
              <stop offset="100%" stopColor="#06283D" />
            </linearGradient>
            <linearGradient id="ext-ns-sun" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="55%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#A855F7" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-ns-sky)" />
          {/* Synthwave Sun + Horizon */}
          <circle cx="80" cy="36" r="22" fill="url(#ext-ns-sun)" opacity="0.9" />
          <rect x="54" y="34" width="52" height="2.5" fill="#1D1147" />
          <rect x="56" y="40" width="48" height="2.5" fill="#1D1147" />
          <rect x="60" y="46" width="40" height="2.5" fill="#1D1147" />
          <rect x="0" y="48" width="160" height="62" fill="#041F2E" />
          {/* Perspective Ocean Grid */}
          <line x1="80" y1="48" x2="8" y2="110" stroke="#14B8A6" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1="80" y1="48" x2="46" y2="110" stroke="#14B8A6" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1="80" y1="48" x2="114" y2="110" stroke="#14B8A6" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1="80" y1="48" x2="152" y2="110" stroke="#14B8A6" strokeOpacity="0.4" strokeWidth="1.2" />
          <line x1="0" y1="64" x2="160" y2="64" stroke="#2DD4BF" strokeOpacity="0.3" strokeWidth="1" />
          <line x1="0" y1="84" x2="160" y2="84" stroke="#2DD4BF" strokeOpacity="0.3" strokeWidth="1" />
          {/* Gold Turbo Slalom Gate */}
          <rect x="40" y="54" width="80" height="6" rx="3" fill="#FACC15" fillOpacity="0.28" stroke="#FDE047" strokeWidth="1.2" />
          <circle cx="42" cy="57" r="5" fill="#FACC15" stroke="#FFFBEB" strokeWidth="1.2" />
          <circle cx="118" cy="57" r="5" fill="#FACC15" stroke="#FFFBEB" strokeWidth="1.2" />
          {/* Diamond Wave Orb & Spiked Sea Mine */}
          <polygon points="80,62 86,69 80,76 74,69" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.2" />
          <g transform="translate(26, 86)">
            <circle r="7" fill="#334155" stroke="#FB7185" strokeWidth="1.5" />
            <circle r="2.5" fill="#F43F5E" />
          </g>
          {/* Hydro-Wake & Leaning Cyber-Surfer */}
          <path d="M58 106Q72 90 78 86Q94 94 102 106" stroke="#5EEAD4" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <g transform="translate(80, 82) rotate(-14)">
            <ellipse cx="0" cy="8" rx="14" ry="5" fill="#0F766E" stroke="#5EEAD4" strokeWidth="1.6" />
            <rect x="-4" y="-7" width="8" height="14" rx="3" fill="#14B8A6" stroke="#FFFFFF" strokeWidth="1.2" />
            <circle cx="0" cy="-11" r="4.5" fill="#FDE047" />
          </g>
        </svg>
      );

    case 'windwalker':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-ww-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#071936" />
              <stop offset="60%" stopColor="#0C4A6E" />
              <stop offset="100%" stopColor="#0F766E" />
            </linearGradient>
            <linearGradient id="ext-ww-up" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor="#34D399" stopOpacity="0.06" />
              <stop offset="50%" stopColor="#6EE7B7" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#34D399" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id="ext-ww-down" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FB7185" stopOpacity="0.08" />
              <stop offset="50%" stopColor="#F97316" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#FB7185" stopOpacity="0.08" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-ww-sky)" />
          {/* Sun & Misty Sky Peaks */}
          <circle cx="134" cy="24" r="14" fill="#FEF08A" fillOpacity="0.85" />
          <path d="M0 92L28 70L54 86L88 64L124 85L160 68V110H0Z" fill="#0F172A" fillOpacity="0.55" />
          {/* Emerald Updraft Column */}
          <rect x="26" y="4" width="28" height="102" rx="10" fill="url(#ext-ww-up)" />
          <path d="M34 76L40 68L46 76M34 52L40 44L46 52M34 28L40 20L46 28" stroke="#A7F3D0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Amber-Crimson Down Wind Column */}
          <rect x="114" y="4" width="26" height="102" rx="10" fill="url(#ext-ww-down)" />
          <path d="M121 24L127 32L133 24M121 50L127 58L133 50M121 76L127 84L133 76" stroke="#FDBA74" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Golden Sky Ring */}
          <ellipse cx="94" cy="50" rx="8" ry="20" stroke="#FACC15" strokeWidth="3.5" />
          <ellipse cx="94" cy="50" rx="5" ry="15" stroke="#FEF9C3" strokeOpacity="0.7" strokeWidth="1" />
          {/* Flowing Scarlet Scarf + Winged Sky-Glider */}
          <path d="M58 55Q45 50 34 57Q24 62 16 56" stroke="#F43F5E" strokeWidth="3" strokeLinecap="round" />
          <g transform="translate(68, 52) rotate(-14)">
            <path d="M16 -2Q-2 -18 -18 -5L-9 3Z" fill="#E0F2FE" stroke="#FACC15" strokeWidth="1.5" />
            <path d="M12 0L-14 9L-8 1Z" fill="#0284C7" />
            <rect x="-5" y="0" width="10" height="5" rx="2.5" fill="#1E293B" />
            <circle cx="7" cy="2" r="3.5" fill="#FEF3C7" />
          </g>
        </svg>
      );

    case 'gravityflip':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-gf-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0D0724" />
              <stop offset="100%" stopColor="#1D0B3B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-gf-bg)" />
          {/* Hex Corridor Accent */}
          <polygon points="80,26 112,42 112,68 80,84 48,68 48,42" stroke="#7E22CE" strokeOpacity="0.45" strokeWidth="1.5" fill="none" />
          {/* Segmented Top & Bottom Anti-Grav Conduits */}
          <rect x="8" y="10" width="144" height="9" rx="3" fill="#6D28D9" stroke="#C084FC" strokeWidth="1.2" />
          <rect x="8" y="91" width="144" height="9" rx="3" fill="#6D28D9" stroke="#C084FC" strokeWidth="1.2" />
          {/* Mid-air Deck & Laser Pylon */}
          <rect x="62" y="53" width="40" height="7" rx="3" fill="#0E7490" stroke="#22D3EE" strokeWidth="1.2" />
          <rect x="122" y="19" width="8" height="32" rx="2" fill="#E11D48" stroke="#FECDD3" strokeWidth="1" />
          {/* Spinning Sawblade */}
          <g transform="translate(34, 83)">
            <circle r="10" fill="#334155" stroke="#FB7185" strokeWidth="2" />
            <circle r="3.5" fill="#F43F5E" />
          </g>
          {/* Flip Trajectory & Articulated Gravity Runner */}
          <path d="M44 82Q68 54 104 28" stroke="#E9D5FF" strokeDasharray="4 3" strokeWidth="2" />
          <polygon points="80,32 85,38 80,44 75,38" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
          <g transform="translate(104, 29) scale(1, -1)">
            <rect x="-5" y="-4" width="10" height="12" rx="3" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.2" />
            <circle cx="1" cy="-8" r="4" fill="#E0F2FE" />
            <rect x="1" y="-9.5" width="4" height="2.4" fill="#0284C7" />
          </g>
        </svg>
      );

    case 'rocketdrift':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <radialGradient id="ext-rd-core" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FEF08A" />
              <stop offset="55%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="160" height="110" fill="#040818" />
          <circle cx="80" cy="55" r="44" fill="url(#ext-rd-core)" opacity="0.22" />
          {/* Orbit Rings */}
          <circle cx="80" cy="55" r="41" stroke="#3B82F6" strokeOpacity="0.65" strokeWidth="2" strokeDasharray="5 3" />
          <circle cx="80" cy="55" r="24" stroke="#22D3EE" strokeOpacity="0.85" strokeWidth="2" />
          {/* Core Star */}
          <circle cx="80" cy="55" r="10.5" fill="#FACC15" stroke="#FEF9C3" strokeWidth="1.8" />
          {/* Spinning Purple Warp Multiplier Ring */}
          <ellipse cx="44" cy="36" rx="5" ry="12" transform="rotate(-35 44 36)" stroke="#C084FC" strokeWidth="2.8" />
          {/* Spiked Plasma Mine */}
          <g transform="translate(52, 86)">
            <circle r="6" fill="#334155" stroke="#F43F5E" strokeWidth="1.8" />
            <circle r="2" fill="#F97316" />
          </g>
          {/* Exhaust Ribbon & Twin-Wing Interceptor */}
          <path d="M104 88Q126 72 120 48" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" strokeOpacity="0.7" />
          <g transform="translate(120, 48) rotate(-18)">
            <polygon points="0,-11 -9,8 0,4 9,8" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.4" />
            <circle cx="0" cy="-1" r="2.2" fill="#FACC15" />
          </g>
        </svg>
      );

    // ==================== PUZZLE (8) ====================
    case 'gemcascade':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#17091D" />
          <polygon points="44,24 58,38 44,52 30,38" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1" />
          <polygon points="80,24 94,38 80,52 66,38" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1" />
          <polygon points="80,56 94,70 80,84 66,70" fill="#EC4899" stroke="#FBCFE8" strokeWidth="1" />
          <polygon points="116,56 130,70 116,84 102,70" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1" />
          <polygon points="44,56 58,70 44,84 30,70" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
        </svg>
      );

    case 'tileslider':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#091326" />
          <rect x="34" y="16" width="28" height="24" rx="5" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1" />
          <text x="48" y="33" textAnchor="middle" fill="#FFF" fontSize="13" fontWeight="700" fontFamily="monospace">1</text>
          <rect x="66" y="16" width="28" height="24" rx="5" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1" />
          <text x="80" y="33" textAnchor="middle" fill="#FFF" fontSize="13" fontWeight="700" fontFamily="monospace">2</text>
          <rect x="98" y="16" width="28" height="24" rx="5" fill="#2563EB" stroke="#93C5FD" strokeWidth="1" />
          <text x="112" y="33" textAnchor="middle" fill="#FFF" fontSize="13" fontWeight="700" fontFamily="monospace">3</text>
          <rect x="34" y="44" width="28" height="24" rx="5" fill="#1E293B" />
          <rect x="66" y="44" width="28" height="24" rx="5" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1" />
          <text x="80" y="61" textAnchor="middle" fill="#082F49" fontSize="13" fontWeight="800" fontFamily="monospace">5</text>
          <rect x="98" y="44" width="28" height="24" rx="5" fill="#3B82F6" stroke="#93C5FD" strokeWidth="1" />
          <text x="112" y="61" textAnchor="middle" fill="#FFF" fontSize="13" fontWeight="700" fontFamily="monospace">6</text>
          <rect x="66" y="72" width="28" height="24" rx="5" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <text x="80" y="89" textAnchor="middle" fill="#FFF" fontSize="13" fontWeight="700" fontFamily="monospace">8</text>
        </svg>
      );

    case 'hexconnect':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#061722" />
          <path d="M40 34H80V76H120" stroke="#06B6D4" strokeWidth="4" strokeLinecap="round" />
          <circle cx="40" cy="34" r="10" fill="#06B6D4" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="120" cy="76" r="10" fill="#06B6D4" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="120" cy="34" r="10" fill="#F43F5E" />
          <circle cx="40" cy="76" r="10" fill="#FACC15" />
        </svg>
      );

    case 'codebreaker':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#061812" />
          <rect x="26" y="24" width="24" height="32" rx="6" fill="#10B981" />
          <text x="38" y="46" textAnchor="middle" fill="#022C22" fontSize="16" fontWeight="800" fontFamily="monospace">4</text>
          <rect x="54" y="24" width="24" height="32" rx="6" fill="#F59E0B" />
          <text x="66" y="46" textAnchor="middle" fill="#451A03" fontSize="16" fontWeight="800" fontFamily="monospace">2</text>
          <rect x="82" y="24" width="24" height="32" rx="6" fill="#10B981" />
          <text x="94" y="46" textAnchor="middle" fill="#022C22" fontSize="16" fontWeight="800" fontFamily="monospace">6</text>
          <rect x="110" y="24" width="24" height="32" rx="6" fill="#334155" />
          <text x="122" y="46" textAnchor="middle" fill="#CBD5E1" fontSize="16" fontWeight="800" fontFamily="monospace">?</text>
          <circle cx="52" cy="78" r="7" fill="#10B981" />
          <circle cx="72" cy="78" r="7" fill="#F59E0B" />
          <circle cx="92" cy="78" r="7" fill="#10B981" />
        </svg>
      );

    case 'pipeflow':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#071324" />
          <path d="M26 32H80V78H134" stroke="#38BDF8" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="26" cy="32" r="9" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
          <circle cx="134" cy="78" r="9" fill="#FACC15" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );

    case 'memorymatrix':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#0D0E26" />
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => {
              const lit = (r === 0 && c === 1) || (r === 1 && c === 2) || (r === 2 && c === 0);
              return (
                <rect
                  key={`${r}-${c}`}
                  x={42 + c * 26}
                  y={18 + r * 26}
                  width="22"
                  height="22"
                  rx="5"
                  fill={lit ? '#6366F1' : '#1E293B'}
                  stroke={lit ? '#A5B4FC' : '#334155'}
                  strokeWidth="1.5"
                />
              );
            })
          )}
        </svg>
      );

    case 'sudokusprint':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#120E24" />
          <rect x="44" y="19" width="72" height="72" rx="8" stroke="#8B5CF6" strokeWidth="2.5" fill="#1E1B4B" />
          <line x1="80" y1="19" x2="80" y2="91" stroke="#A78BFA" strokeWidth="2" />
          <line x1="44" y1="55" x2="116" y2="55" stroke="#A78BFA" strokeWidth="2" />
          <text x="62" y="42" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="700" fontFamily="monospace">1</text>
          <text x="98" y="42" textAnchor="middle" fill="#38BDF8" fontSize="14" fontWeight="700" fontFamily="monospace">4</text>
          <text x="62" y="78" textAnchor="middle" fill="#FACC15" fontSize="14" fontWeight="700" fontFamily="monospace">3</text>
          <text x="98" y="78" textAnchor="middle" fill="#FFFFFF" fontSize="14" fontWeight="700" fontFamily="monospace">2</text>
        </svg>
      );

    case 'runematch':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-rm-bg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1A1008" />
              <stop offset="100%" stopColor="#0E1726" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-rm-bg)" />
          {/* 3x3 Swap-3 Rune Board Preview */}
          <rect x="36" y="14" width="26" height="24" rx="5" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.3" />
          <polygon points="49,19 56,31 42,31" fill="#38BDF8" />
          <rect x="67" y="14" width="26" height="24" rx="5" fill="#451A03" stroke="#FACC15" strokeWidth="1.8" />
          <polygon points="80,19 86,26 80,33 74,26" fill="#FACC15" />
          <rect x="98" y="14" width="26" height="24" rx="5" fill="#1E293B" stroke="#EC4899" strokeWidth="1.3" />
          <circle cx="111" cy="26" r="6" fill="#EC4899" />

          {/* Glowing Matched Row of 3 Amber Runes */}
          <rect x="36" y="43" width="26" height="24" rx="5" fill="#78350F" stroke="#FDE047" strokeWidth="2" />
          <polygon points="49,48 55,55 49,62 43,55" fill="#FDE047" />
          <rect x="67" y="43" width="26" height="24" rx="5" fill="#78350F" stroke="#FDE047" strokeWidth="2" />
          <polygon points="80,48 86,55 80,62 74,55" fill="#FDE047" />
          <rect x="98" y="43" width="26" height="24" rx="5" fill="#78350F" stroke="#FDE047" strokeWidth="2" />
          <polygon points="111,48 117,55 111,62 105,55" fill="#FDE047" />

          <rect x="36" y="72" width="26" height="24" rx="5" fill="#1E293B" stroke="#10B981" strokeWidth="1.3" />
          <circle cx="49" cy="84" r="5.5" fill="#10B981" />
          <rect x="67" y="72" width="26" height="24" rx="5" fill="#1E293B" stroke="#A855F7" strokeWidth="1.3" />
          <polygon points="80,77 83,82 88,83 84,87 85,92 80,89 75,92 76,87 72,83 77,82" fill="#C084FC" />
          <rect x="98" y="72" width="26" height="24" rx="5" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.3" />
          <polygon points="111,78 118,90 104,90" fill="#38BDF8" />

          {/* Swap Indicator Arrows */}
          <path d="M80 35V45" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="134" cy="55" r="7" fill="#F59E0B" />
          <text x="134" y="58.5" textAnchor="middle" fill="#0F172A" fontSize="8" fontWeight="900" fontFamily="monospace">3+</text>
        </svg>
      );

    // ==================== SPORTS (7) ====================
    case 'speedsprint':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-ss-track" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#450A0A" />
              <stop offset="40%" stopColor="#991B1B" />
              <stop offset="100%" stopColor="#7F1D1D" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-ss-track)" />
          {/* Stadium Crowd Header & Stamina/Turbo HUD */}
          <rect width="160" height="26" fill="#0F172A" />
          <rect x="10" y="9" width="46" height="5" rx="2" fill="#38BDF8" />
          <rect x="64" y="9" width="38" height="5" rx="2" fill="#22C55E" />
          <polygon points="24,0 58,26 10,26" fill="#FEF9C3" fillOpacity="0.14" />
          <polygon points="136,0 150,26 102,26" fill="#FEF9C3" fillOpacity="0.14" />
          {/* Track Lanes & Checkered Tape */}
          <line x1="0" y1="54" x2="160" y2="54" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2" />
          <line x1="0" y1="84" x2="160" y2="84" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2" />
          <rect x="134" y="26" width="6" height="84" fill="#FFFFFF" strokeDasharray="6 6" />
          {/* Speed Lines + Turbo Sprinter with Sweat Droplets */}
          <path d="M22 68H68M30 74H62" stroke="#38BDF8" strokeWidth="2.5" strokeLinecap="round" />
          <g transform="translate(86, 68)">
            <circle cx="2" cy="-9" r="5" fill="#FDE68A" />
            <circle cx="-6" cy="-12" r="1.4" fill="#67E8F9" />
            <circle cx="-8" cy="-8" r="1.2" fill="#67E8F9" />
            <path d="M0 -4L6 6L-4 8Z" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="1.2" />
            <path d="M-2 7L-10 14M4 7L12 12" stroke="#93C5FD" strokeWidth="2.6" strokeLinecap="round" />
          </g>
          {/* Rival Sprinter */}
          <g transform="translate(64, 40)">
            <circle cx="2" cy="-7" r="4.5" fill="#FCA5A5" />
            <path d="M0 -3L5 5L-4 6Z" fill="#F43F5E" stroke="#FFE4E6" strokeWidth="1" />
            <path d="M-1 6L-8 11M3 6L10 10" stroke="#FB7185" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        </svg>
      );

    case 'homerunderby':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#072214" />
          <polygon points="80,96 20,36 140,36" fill="#166534" stroke="#FFFFFF" strokeOpacity="0.35" strokeWidth="2" />
          <polygon points="80,86 88,92 80,98 72,92" fill="#FFFFFF" />
          <line x1="56" y1="88" x2="86" y2="66" stroke="#D97706" strokeWidth="6" strokeLinecap="round" />
          <circle cx="108" cy="34" r="8" fill="#FFFFFF" stroke="#EF4444" strokeWidth="2" />
          <path d="M88 62Q98 46 108 34" stroke="#FACC15" strokeDasharray="4 3" strokeWidth="2" />
        </svg>
      );

    case 'volleysmash':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-vs-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0C1936" />
              <stop offset="65%" stopColor="#7C2D12" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-vs-sky)" />
          {/* Ocean Waves & Beach Sand */}
          <rect y="74" width="160" height="12" fill="#0284C7" fillOpacity="0.7" />
          <path d="M0 78Q20 74 40 78T80 78T120 78T160 78" stroke="#7DD3FC" strokeWidth="1.5" />
          <rect y="84" width="160" height="26" fill="#D97706" />
          {/* Diamond-Mesh Net */}
          <line x1="80" y1="36" x2="80" y2="90" stroke="#F8FAFC" strokeWidth="3.5" />
          <path d="M77 42L83 48M83 42L77 48M77 52L83 58M83 52L77 58" stroke="#CBD5E1" strokeWidth="1" />
          {/* Leaping Players & Motion Arc */}
          <g transform="translate(46, 56)">
            <circle cx="0" cy="-8" r="5" fill="#FEF3C7" />
            <rect x="-5" y="-3" width="10" height="15" rx="3" fill="#0284C7" stroke="#E0F2FE" strokeWidth="1.2" />
            <line x1="3" y1="-2" x2="9" y2="-12" stroke="#FEF3C7" strokeWidth="2.8" strokeLinecap="round" />
          </g>
          <g transform="translate(116, 68)">
            <circle cx="0" cy="-7" r="5" fill="#FDE68A" />
            <rect x="-5" y="-2" width="10" height="14" rx="3" fill="#E11D48" stroke="#FFE4E6" strokeWidth="1.2" />
          </g>
          <path d="M56 38Q76 14 96 28" stroke="#FDE047" strokeWidth="2.5" strokeDasharray="3 3" />
          {/* Panelled Volleyball */}
          <circle cx="96" cy="28" r="9" fill="#FACC15" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M89 24Q96 29 103 24M96 19V37" stroke="#1E3A8A" strokeWidth="1.3" />
        </svg>
      );

    case 'pingpongpro':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#061224" />
          {/* Perspective Table */}
          <polygon points="34,18 126,18 144,94 16,94" fill="#1D4ED8" stroke="#FFFFFF" strokeWidth="2.2" />
          <line x1="80" y1="18" x2="80" y2="94" stroke="#93C5FD" strokeOpacity="0.6" strokeWidth="1.5" />
          <line x1="25" y1="52" x2="135" y2="52" stroke="#FFFFFF" strokeWidth="3" />
          {/* Bounce Ripple Ring */}
          <ellipse cx="96" cy="40" rx="10" ry="4" stroke="#7DD3FC" strokeOpacity="0.7" strokeWidth="1.5" />
          {/* Paddles */}
          <g transform="translate(64, 80)">
            <rect x="-14" y="-5" width="28" height="10" rx="5" fill="#38BDF8" stroke="#E0F2FE" strokeWidth="1.5" />
            <rect x="-2" y="5" width="4" height="8" rx="1.5" fill="#B45309" />
          </g>
          <g transform="translate(94, 24)">
            <rect x="-12" y="-4" width="24" height="8" rx="4" fill="#F43F5E" stroke="#FFE4E6" strokeWidth="1.2" />
          </g>
          {/* Speed-Reactive Ball Trail */}
          <path d="M68 74Q84 56 96 40" stroke="#FDE047" strokeWidth="2.5" strokeDasharray="4 3" />
          <circle cx="96" cy="36" r="6" fill="#FACC15" stroke="#FFFBEB" strokeWidth="1.5" />
        </svg>
      );

    case 'slamdunkpro':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#1A0E08" />
          <rect x="132" y="22" width="7" height="34" fill="#FFFFFF" />
          <line x1="106" y1="44" x2="132" y2="44" stroke="#F97316" strokeWidth="4" />
          <path d="M108 44L114 62H126L130 44" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="2" />
          <path d="M36 82Q74 26 108 38" stroke="#FB923C" strokeDasharray="4 3" strokeWidth="2.5" />
          <circle cx="102" cy="36" r="10" fill="#F97316" stroke="#1C1917" strokeWidth="1.5" />
          <circle cx="86" cy="44" r="9" fill="#38BDF8" />
        </svg>
      );

    case 'curvemaster':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-cm-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#052E16" />
              <stop offset="100%" stopColor="#064E3B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-cm-bg)" />
          {/* Woodland Trees */}
          <circle cx="34" cy="54" r="16" fill="#166534" stroke="#4ADE80" strokeWidth="1.6" />
          <rect x="31" y="68" width="6" height="20" fill="#78350F" />
          <circle cx="126" cy="58" r="15" fill="#166534" stroke="#4ADE80" strokeWidth="1.6" />
          <rect x="123" y="71" width="6" height="18" fill="#78350F" />
          {/* Chain Basket */}
          <rect x="78" y="20" width="4" height="34" fill="#E2E8F0" />
          <rect x="67" y="24" width="26" height="9" rx="2" fill="#FACC15" />
          <line x1="71" y1="24" x2="73" y2="35" stroke="#94A3B8" strokeWidth="1.4" />
          <line x1="80" y1="24" x2="80" y2="35" stroke="#94A3B8" strokeWidth="1.4" />
          <line x1="89" y1="24" x2="87" y2="35" stroke="#94A3B8" strokeWidth="1.4" />
          <rect x="65" y="34" width="30" height="6" rx="2" fill="#F59E0B" />
          {/* Animated Hyzer Curved Flight Path + Disc */}
          <path d="M58 92Q114 68 80 30" stroke="#38BDF8" strokeDasharray="4 3" strokeWidth="2.8" />
          <g transform="translate(96, 62) rotate(-20)">
            <ellipse cx="0" cy="0" rx="14" ry="5.5" fill="#22C55E" stroke="#FFFFFF" strokeWidth="1.8" />
            <ellipse cx="0" cy="-1" rx="7" ry="2.2" stroke="#BBF7D0" strokeWidth="1" />
          </g>
        </svg>
      );

    case 'badmintonblitz':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-bb-court" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#041E17" />
              <stop offset="100%" stopColor="#064E3B" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-bb-court)" />
          <rect x="14" y="16" width="132" height="80" rx="4" stroke="#34D399" strokeOpacity="0.45" strokeWidth="2" />
          {/* High Net & Cross Mesh */}
          <line x1="80" y1="36" x2="80" y2="96" stroke="#FFFFFF" strokeWidth="2.8" />
          <line x1="76" y1="42" x2="84" y2="42" stroke="#A7F3D0" strokeWidth="1" />
          <line x1="76" y1="52" x2="84" y2="52" stroke="#A7F3D0" strokeWidth="1" />
          {/* Blue Swinging Player + Racket */}
          <g transform="translate(46, 66)">
            <circle cx="0" cy="-9" r="5" fill="#E0F2FE" />
            <rect x="-5" y="-4" width="10" height="15" rx="3" fill="#38BDF8" />
            <line x1="4" y1="-2" x2="14" y2="-16" stroke="#CBD5E1" strokeWidth="2.2" />
            <ellipse cx="18" cy="-21" rx="8" ry="11" stroke="#38BDF8" strokeWidth="2.2" transform="rotate(-28 18 -21)" />
          </g>
          {/* Fast Shuttlecock Arc */}
          <path d="M64 42Q86 16 106 30" stroke="#FDE047" strokeDasharray="3 3" strokeWidth="2" />
          <g transform="translate(106, 30) rotate(25)">
            <polygon points="0,0 12,-7 10,7" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="1" />
            <circle cx="-1" cy="0" r="4" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.2" />
          </g>
        </svg>
      );

    // ==================== REFLEX (6) ====================
    case 'laserdodger':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#160710" />
          {/* 4x4 Reactor Grid Hint */}
          <rect x="34" y="15" width="92" height="80" rx="6" fill="#0F172A" stroke="#334155" strokeWidth="1.5" />
          <line x1="57" y1="15" x2="57" y2="95" stroke="#1E293B" strokeWidth="1.5" />
          <line x1="80" y1="15" x2="80" y2="95" stroke="#1E293B" strokeWidth="1.5" />
          <line x1="103" y1="15" x2="103" y2="95" stroke="#1E293B" strokeWidth="1.5" />
          <line x1="34" y1="35" x2="126" y2="35" stroke="#1E293B" strokeWidth="1.5" />
          <line x1="34" y1="55" x2="126" y2="55" stroke="#1E293B" strokeWidth="1.5" />
          <line x1="34" y1="75" x2="126" y2="75" stroke="#1E293B" strokeWidth="1.5" />
          {/* Core Laser Beams */}
          <line x1="6" y1="45" x2="154" y2="45" stroke="#F43F5E" strokeOpacity="0.45" strokeWidth="8" />
          <line x1="6" y1="45" x2="154" y2="45" stroke="#FFE4E6" strokeWidth="2.5" />
          <line x1="114" y1="4" x2="114" y2="106" stroke="#F43F5E" strokeOpacity="0.45" strokeWidth="8" />
          <line x1="114" y1="4" x2="114" y2="106" stroke="#FFE4E6" strokeWidth="2.5" />
          {/* Helmeted Runner & Star Pickup */}
          <rect x="39" y="59" width="14" height="14" rx="4" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.8" />
          <rect x="43" y="63" width="8" height="3.5" rx="1" fill="#022C43" />
          <polygon points="91,58 94,64 100,65 95,69 96,75 91,72 86,75 87,69 82,65 88,64" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
        </svg>
      );

    case 'flashcatch':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#0B0F1F" />
          {/* Magnet Pulse Ring */}
          <circle cx="80" cy="80" r="26" stroke="#22D3EE" strokeDasharray="4 3" strokeWidth="2" />
          {/* Winged Scoop Cruiser */}
          <polygon points="62,84 80,68 98,84 90,88 80,82 70,88" fill="#38BDF8" stroke="#FFFFFF" strokeWidth="1.5" />
          {/* Fast Diagonal Comet & Trail */}
          <path d="M128 16L106 34" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="106" cy="34" r="6" fill="#FACC15" stroke="#E0F2FE" strokeWidth="1.5" />
          {/* Spinning Star, Shield Pod & Spiked Bomb */}
          <polygon points="54,24 57,31 65,32 59,37 61,44 54,40 47,44 49,37 43,32 51,31" fill="#FACC15" stroke="#FEF9C3" strokeWidth="1" />
          <circle cx="130" cy="58" r="7" fill="#0EA5E9" stroke="#E0F2FE" strokeWidth="1.4" />
          <text x="130" y="61" textAnchor="middle" fill="#FFFFFF" fontSize="8" fontWeight="900" fontFamily="monospace">S</text>
          <g transform="translate(28, 56)">
            <circle r="7.5" fill="#1E293B" stroke="#EF4444" strokeWidth="2" />
            <circle r="3" fill="#EF4444" />
          </g>
        </svg>
      );

    case 'rhythmpulse':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#06141C" />
          <circle cx="80" cy="55" r="38" stroke="#06B6D4" strokeWidth="2.5" strokeOpacity="0.5" />
          <circle cx="80" cy="55" r="26" stroke="#FACC15" strokeWidth="3.5" />
          <circle cx="80" cy="55" r="14" stroke="#22D3EE" strokeWidth="3" />
          <circle cx="80" cy="55" r="6" fill="#FFFFFF" />
        </svg>
      );

    case 'targetblitz':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#071124" />
          <circle cx="58" cy="48" r="22" stroke="#3B82F6" strokeWidth="3" />
          <circle cx="58" cy="48" r="11" stroke="#FFFFFF" strokeWidth="2.5" />
          <circle cx="58" cy="48" r="4" fill="#FACC15" />
          <circle cx="114" cy="70" r="15" stroke="#FACC15" strokeWidth="2.5" />
          <circle cx="114" cy="70" r="5" fill="#FACC15" />
          <circle cx="118" cy="28" r="10" fill="#EF4444" />
          <path d="M114 24L122 32M122 24L114 32" stroke="#FFFFFF" strokeWidth="2" />
        </svg>
      );

    case 'colorsprint':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#130921" />
          <text x="80" y="42" textAnchor="middle" fill="#38BDF8" fontSize="22" fontWeight="900" fontFamily="sans-serif">
            RED
          </text>
          <rect x="24" y="64" width="24" height="24" rx="6" fill="#EF4444" stroke="#FCA5A5" strokeWidth="1" />
          <rect x="54" y="64" width="24" height="24" rx="6" fill="#38BDF8" stroke="#BAE6FD" strokeWidth="1" />
          <rect x="84" y="64" width="24" height="24" rx="6" fill="#10B981" stroke="#A7F3D0" strokeWidth="1" />
          <rect x="114" y="64" width="24" height="24" rx="6" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />
        </svg>
      );

    case 'reactionduel':
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <defs>
            <linearGradient id="ext-rdu-bg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#070B1E" />
              <stop offset="100%" stopColor="#051D17" />
            </linearGradient>
          </defs>
          <rect width="160" height="110" fill="url(#ext-rdu-bg)" />
          {/* Sweeping Spotlights */}
          <polygon points="28,0 58,95 16,95" fill="#38BDF8" fillOpacity="0.12" />
          <polygon points="132,0 144,95 102,95" fill="#F43F5E" fillOpacity="0.12" />
          <rect y="88" width="160" height="22" fill="#0F172A" />
          {/* Gunslinger Silhouettes */}
          <g transform="translate(24, 72)">
            <circle cx="0" cy="-14" r="5" fill="#38BDF8" />
            <rect x="-5" y="-9" width="10" height="18" rx="3" fill="#0284C7" />
            <line x1="4" y1="-5" x2="18" y2="-8" stroke="#E0F2FE" strokeWidth="3" strokeLinecap="round" />
          </g>
          <g transform="translate(136, 72)">
            <circle cx="0" cy="-14" r="5" fill="#F43F5E" />
            <rect x="-5" y="-9" width="10" height="18" rx="3" fill="#E11D48" />
            <line x1="-4" y1="-5" x2="-18" y2="-8" stroke="#FFE4E6" strokeWidth="3" strokeLinecap="round" />
          </g>
          {/* Laser Bolt & Reticle */}
          <line x1="44" y1="64" x2="112" y2="64" stroke="#38BDF8" strokeWidth="2.5" strokeDasharray="5 3" />
          <circle cx="80" cy="40" r="21" fill="#10B981" fillOpacity="0.22" stroke="#34D399" strokeWidth="2.5" />
          <circle cx="80" cy="40" r="15" fill="#10B981" stroke="#A7F3D0" strokeWidth="1.5" />
          <text x="80" y="43.5" textAnchor="middle" fill="#022C22" fontSize="9.5" fontWeight="900" fontFamily="monospace">
            DRAW!
          </text>
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 160 110" className="w-full h-full" fill="none">
          <rect width="160" height="110" fill="#070C1B" />
          <circle cx="80" cy="55" r="26" stroke="#38BDF8" strokeWidth="3" />
        </svg>
      );
  }
}
