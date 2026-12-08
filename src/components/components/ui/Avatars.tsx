import { AccentColorId, AvatarId } from '../../types';

export interface AvatarOption {
  id: AvatarId;
  label: string;
  bg: string;
  accent: string;
  price: number;
  animated?: boolean;
  pace?: 'slow' | 'energetic';
  description: string;
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  // 5 Free Starter Avatars
  { id: 'fox', label: 'Cyber Fox', bg: '#1E3A8A', accent: '#38BDF8', price: 0, description: 'Free starter avatar' },
  { id: 'knight', label: 'Pixel Knight', bg: '#312E81', accent: '#60A5FA', price: 0, description: 'Free starter avatar' },
  { id: 'bot', label: 'Volt Bot', bg: '#0F172A', accent: '#22D3EE', price: 0, description: 'Free starter avatar' },
  { id: 'pilot', label: 'Star Pilot', bg: '#064E3B', accent: '#34D399', price: 0, description: 'Free starter avatar' },
  { id: 'ghost', label: 'Arcade Ghost', bg: '#4C1D95', accent: '#A78BFA', price: 0, description: 'Free starter avatar' },

  // Coin-Unlocked Classic Avatars
  { id: 'owl', label: 'Night Owl', bg: '#78350F', accent: '#FBBF24', price: 1200, description: 'Golden eyes & stealth feathers' },
  { id: 'wolf', label: 'Timber Wolf', bg: '#1E293B', accent: '#94A3B8', price: 1500, description: 'Moonlit pack hunter crest' },
  { id: 'cat', label: 'Prism Cat', bg: '#831843', accent: '#F472B6', price: 1850, description: 'Neon whisker pro' },
  { id: 'shark', label: 'Neon Shark', bg: '#0C4A6E', accent: '#22D3EE', price: 2250, description: 'Apex ocean torpedo fin' },
  { id: 'racer', label: 'Nova Racer', bg: '#7F1D1D', accent: '#FB7185', price: 2700, description: 'Turbo visor helmet' },
  { id: 'panda', label: 'Mecha Panda', bg: '#14532D', accent: '#4ADE80', price: 3200, description: 'Armored bamboo brawler' },

  // Coin-Unlocked Animated Legends (Slow Serene vs Energetic)
  { id: 'dragon', label: 'Cyber Dragon', bg: '#1E1B4B', accent: '#F97316', price: 4500, animated: true, pace: 'energetic', description: 'Snapping ember flame aura' },
  { id: 'cyborg', label: 'Laser Droid', bg: '#0F172A', accent: '#22D3EE', price: 5400, animated: true, pace: 'energetic', description: 'Sweeping cyber scanner visor' },
  { id: 'nova', label: 'Super Nova', bg: '#082F49', accent: '#38BDF8', price: 6500, animated: true, pace: 'energetic', description: 'High-speed orbital star rings' },
  { id: 'volt', label: 'Volt Spark', bg: '#1E1B4B', accent: '#FACC15', price: 7800, animated: true, pace: 'energetic', description: 'Crackling lightning bolt surge' },
  { id: 'samurai', label: 'Neon Samurai', bg: '#3B0764', accent: '#E879F9', price: 9200, animated: true, pace: 'slow', description: 'Calm meditative visor & crest' },
  { id: 'reaper', label: 'Shadow Hood', bg: '#18181B', accent: '#C084FC', price: 10800, animated: true, pace: 'slow', description: 'Slow drifting spectral cloak' },
  { id: 'phantom', label: 'Phantom King', bg: '#090D16', accent: '#FACC15', price: 12500, animated: true, pace: 'slow', description: 'Gentle levitating spirit crown' },
  { id: 'titan', label: 'Magma Titan', bg: '#431407', accent: '#FB923C', price: 14500, animated: true, pace: 'energetic', description: 'Erupting molten core armor' },
  { id: 'astra', label: 'Cosmic Astra', bg: '#172554', accent: '#38BDF8', price: 16500, animated: true, pace: 'slow', description: 'Graceful slow orbital comet rings' },
  { id: 'phoenix', label: 'Solar Phoenix', bg: '#450A0A', accent: '#FBBF24', price: 19000, animated: true, pace: 'energetic', description: 'Rapid blazing solar wingbeat' },
  { id: 'valkyrie', label: 'Sky Valkyrie', bg: '#311042', accent: '#F472B6', price: 22000, animated: true, pace: 'energetic', description: 'Flapping winged helm & halo' },
  { id: 'inferno', label: 'Crimson Apex', bg: '#450A0A', accent: '#EF4444', price: 25000, animated: true, pace: 'energetic', description: 'Roaring twin flame horns' },
];

export interface ColorThemeOption {
  id: AccentColorId;
  label: string;
  price: number;
  primaryHex: string;
  secondaryHex: string;
  description: string;
}

export const COLOR_THEME_OPTIONS: ColorThemeOption[] = [
  {
    id: 'electric-blue',
    label: 'Electric Blue',
    price: 0,
    primaryHex: '#2563EB',
    secondaryHex: '#38BDF8',
    description: 'Signature ArcadeBox blue & black theme',
  },
  {
    id: 'cyan-neon',
    label: 'Cyber Cyan',
    price: 1800,
    primaryHex: '#0891B2',
    secondaryHex: '#22D3EE',
    description: 'Crisp glacier-neon arcade glow',
  },
  {
    id: 'emerald-matrix',
    label: 'Emerald Surge',
    price: 2600,
    primaryHex: '#059669',
    secondaryHex: '#34D399',
    description: 'High-voltage emerald highlights',
  },
  {
    id: 'violet-pulse',
    label: 'Violet Pulse',
    price: 3800,
    primaryHex: '#7C3AED',
    secondaryHex: '#A78BFA',
    description: 'Synthwave ultraviolet accent',
  },
  {
    id: 'crimson-turbo',
    label: 'Crimson Turbo',
    price: 5200,
    primaryHex: '#E11D48',
    secondaryHex: '#FB7185',
    description: 'Fierce championship red trim',
  },
  {
    id: 'gold-championship',
    label: 'Trophy Gold',
    price: 7500,
    primaryHex: '#B45309',
    secondaryHex: '#FACC15',
    description: 'Prestigious gold accent finish',
  },
];

export function PlayerAvatar({
  avatarId,
  size = 48,
  className = '',
}: {
  avatarId: AvatarId;
  size?: number;
  className?: string;
}) {
  const meta = AVATAR_OPTIONS.find((a) => a.id === avatarId) ?? AVATAR_OPTIONS[0];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`rounded-2xl shrink-0 ${className}`}
      aria-label={meta.label}
    >
      <rect width="64" height="64" rx="18" fill={meta.bg} />
      <rect
        x="1"
        y="1"
        width="62"
        height="62"
        rx="17"
        stroke={meta.accent}
        strokeOpacity={meta.animated ? '0.72' : '0.35'}
        strokeWidth="2"
      />

      {avatarId === 'fox' && (
        <g>
          <path d="M16 18L26 26L18 36L16 18Z" fill={meta.accent} />
          <path d="M48 18L38 26L46 36L48 18Z" fill={meta.accent} />
          <path d="M18 28C18 24 24 22 32 22C40 22 46 24 46 28L42 44L32 50L22 44L18 28Z" fill="#F8FAFC" />
          <path d="M22 33H27L25 36H22V33Z" fill="#0F172A" />
          <path d="M37 33H42V36H39L37 33Z" fill="#0F172A" />
          <path d="M29 43H35L32 47L29 43Z" fill={meta.accent} />
        </g>
      )}

      {avatarId === 'knight' && (
        <g>
          <rect x="20" y="18" width="24" height="30" rx="6" fill="#E2E8F0" />
          <path d="M27 12H37L39 18H25L27 12Z" fill={meta.accent} />
          <rect x="23" y="28" width="18" height="7" rx="2" fill="#0F172A" />
          <rect x="26" y="30" width="4" height="3" rx="1" fill={meta.accent} />
          <rect x="34" y="30" width="4" height="3" rx="1" fill={meta.accent} />
          <path d="M28 40H36" stroke="#64748B" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}

      {avatarId === 'bot' && (
        <g>
          <line x1="32" y1="11" x2="32" y2="18" stroke={meta.accent} strokeWidth="3" strokeLinecap="round" />
          <circle cx="32" cy="10" r="3" fill={meta.accent} />
          <rect x="17" y="18" width="30" height="28" rx="8" fill="#CBD5E1" />
          <rect x="22" y="24" width="20" height="10" rx="4" fill="#0F172A" />
          <circle cx="27" cy="29" r="2.5" fill={meta.accent} />
          <circle cx="37" cy="29" r="2.5" fill={meta.accent} />
          <rect x="25" y="39" width="14" height="3" rx="1.5" fill="#475569" />
        </g>
      )}

      {avatarId === 'pilot' && (
        <g>
          <circle cx="32" cy="33" r="16" fill="#E2E8F0" />
          <path d="M20 31C20 24 25 20 32 20C39 20 44 24 44 31V34C44 36 42 37 40 37H24C22 37 20 36 20 34V31Z" fill="#0F172A" />
          <path d="M24 25C27 23 33 23 37 25" stroke={meta.accent} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="26" y="42" width="12" height="4" rx="2" fill={meta.accent} />
        </g>
      )}

      {avatarId === 'ghost' && (
        <g>
          <path
            d="M18 32C18 22 24 16 32 16C40 16 46 22 46 32V48L41 44L36.5 48L32 44L27.5 48L23 44L18 48V32Z"
            fill="#F8FAFC"
          />
          <circle cx="26" cy="30" r="4" fill="#0F172A" />
          <circle cx="38" cy="30" r="4" fill="#0F172A" />
          <circle cx="27" cy="29" r="1.5" fill={meta.accent} />
          <circle cx="39" cy="29" r="1.5" fill={meta.accent} />
        </g>
      )}

      {avatarId === 'owl' && (
        <g>
          <circle cx="32" cy="34" r="15" fill="#FDE68A" />
          <path d="M19 20L26 24L21 29L19 20Z" fill={meta.accent} />
          <path d="M45 20L38 24L43 29L45 20Z" fill={meta.accent} />
          <circle cx="26" cy="32" r="5" fill="#0F172A" />
          <circle cx="38" cy="32" r="5" fill="#0F172A" />
          <circle cx="26" cy="32" r="2" fill="#FFFFFF" />
          <circle cx="38" cy="32" r="2" fill="#FFFFFF" />
          <path d="M29 38H35L32 43L29 38Z" fill="#F97316" />
        </g>
      )}

      {avatarId === 'wolf' && (
        <g>
          <path d="M16 16L27 25L18 32L16 16Z" fill="#64748B" />
          <path d="M48 16L37 25L46 32L48 16Z" fill="#64748B" />
          <path d="M18 28L32 21L46 28L42 45L32 51L22 45L18 28Z" fill="#CBD5E1" />
          <path d="M23 30L32 25L41 30L37 39H27L23 30Z" fill="#334155" />
          <path d="M23 33L28 34.5L24 36.5L23 33Z" fill="#38BDF8" />
          <path d="M41 33L36 34.5L40 36.5L41 33Z" fill="#38BDF8" />
          <path d="M29 44H35L32 48L29 44Z" fill="#0F172A" />
        </g>
      )}

      {avatarId === 'cat' && (
        <g>
          <path d="M18 16L27 23H20L18 16Z" fill={meta.accent} />
          <path d="M46 16L37 23H44L46 16Z" fill={meta.accent} />
          <circle cx="32" cy="35" r="14" fill="#F8FAFC" />
          <circle cx="26.5" cy="33" r="2.5" fill="#0F172A" />
          <circle cx="37.5" cy="33" r="2.5" fill="#0F172A" />
          <path d="M30 38H34L32 40.5L30 38Z" fill={meta.accent} />
          <line x1="16" y1="36" x2="22" y2="37" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" />
          <line x1="42" y1="37" x2="48" y2="36" stroke="#94A3B8" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}

      {avatarId === 'shark' && (
        <g>
          <path d="M32 10L39 22H26L32 10Z" fill="#0284C7" />
          <path d="M16 34C16 23 23 18 32 18C41 18 48 23 48 34L44 46H20L16 34Z" fill="#38BDF8" />
          <path d="M21 37H43L40 46H24L21 37Z" fill="#F8FAFC" />
          <circle cx="25" cy="30" r="2.6" fill="#0F172A" />
          <circle cx="39" cy="30" r="2.6" fill="#0F172A" />
          <path d="M25 40L28 43L30 40L32 43L34 40L36 43L39 40" stroke="#0F172A" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {avatarId === 'racer' && (
        <g>
          <path d="M17 34C17 22 24 16 32 16C40 16 47 22 47 34V43C47 46 44 48 41 48H23C20 48 17 46 17 43V34Z" fill="#F1F5F9" />
          <path d="M21 29H43V37C43 39 41 40 39 40H25C23 40 21 39 21 37V29Z" fill="#0F172A" />
          <path d="M25 32L32 34L39 32" stroke={meta.accent} strokeWidth="2.5" strokeLinecap="round" />
          <rect x="29" y="16" width="6" height="8" fill={meta.accent} />
        </g>
      )}

      {avatarId === 'panda' && (
        <g>
          <circle cx="20" cy="21" r="6" fill="#0F172A" />
          <circle cx="44" cy="21" r="6" fill="#0F172A" />
          <circle cx="32" cy="35" r="15" fill="#F8FAFC" />
          <ellipse cx="25.5" cy="33" rx="4.5" ry="5.5" fill="#0F172A" />
          <ellipse cx="38.5" cy="33" rx="4.5" ry="5.5" fill="#0F172A" />
          <circle cx="26" cy="32.5" r="1.8" fill={meta.accent} />
          <circle cx="38" cy="32.5" r="1.8" fill={meta.accent} />
          <path d="M29 40H35L32 43L29 40Z" fill="#0F172A" />
        </g>
      )}

      {avatarId === 'dragon' && (
        <g>
          <circle cx="32" cy="32" r="23" stroke={meta.accent} strokeOpacity="0.55" strokeWidth="2.2" className="avatar-anim-pulse" />
          <path d="M17 16L25 25L18 29L17 16Z" fill={meta.accent} />
          <path d="M47 16L39 25L46 29L47 16Z" fill={meta.accent} />
          <path d="M20 26L32 20L44 26L41 44L32 49L23 44L20 26Z" fill="#312E81" stroke="#38BDF8" strokeWidth="1.8" />
          <path d="M24 31L29 33L25 35L24 31Z" fill="#FACC15" className="avatar-anim-zap" />
          <path d="M40 31L35 33L39 35L40 31Z" fill="#FACC15" className="avatar-anim-zap" />
          <path d="M27 44L32 55L37 44L32 41L27 44Z" fill="#F97316" className="avatar-anim-flame" />
        </g>
      )}

      {avatarId === 'cyborg' && (
        <g>
          <circle cx="32" cy="32" r="23" stroke="#22D3EE" strokeOpacity="0.38" strokeWidth="1.8" className="avatar-anim-pulse" />
          <rect x="19" y="18" width="26" height="30" rx="9" fill="#1E293B" stroke="#22D3EE" strokeWidth="1.8" />
          <rect x="22" y="25" width="20" height="9" rx="3" fill="#020617" />
          <rect x="29" y="27" width="6" height="5" rx="1.5" fill="#22D3EE" className="avatar-anim-scan" />
          <circle cx="32" cy="41" r="3" fill="#0EA5E9" className="avatar-anim-pulse" />
          <line x1="32" y1="11" x2="32" y2="18" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="32" cy="10" r="2.6" fill="#FACC15" className="avatar-anim-zap" />
        </g>
      )}

      {avatarId === 'nova' && (
        <g>
          <g className="avatar-anim-spin">
            <ellipse cx="32" cy="32" rx="22" ry="9" stroke="#38BDF8" strokeWidth="2" strokeDasharray="6 4" />
            <circle cx="53" cy="32" r="3" fill="#FACC15" />
            <circle cx="11" cy="32" r="2.6" fill="#A855F7" />
          </g>
          <circle cx="32" cy="32" r="12" fill="#0EA5E9" className="avatar-anim-pulse" />
          <path
            d="M32 21L34.8 29.2L43 32L34.8 34.8L32 43L29.2 34.8L21 32L29.2 29.2L32 21Z"
            fill="#FFFFFF"
          />
        </g>
      )}

      {avatarId === 'volt' && (
        <g>
          <circle cx="32" cy="32" r="22" stroke="#FACC15" strokeWidth="2" strokeDasharray="5 5" className="avatar-anim-spin" />
          <g className="avatar-anim-zap">
            <path d="M36 12L21 34H31L27 52L43 29H33L36 12Z" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.5" strokeLinejoin="round" />
          </g>
          <circle cx="15" cy="20" r="2.5" fill="#38BDF8" className="avatar-anim-pulse" />
          <circle cx="49" cy="44" r="2.5" fill="#38BDF8" className="avatar-anim-pulse" />
        </g>
      )}

      {avatarId === 'samurai' && (
        <g>
          <path d="M19 20L32 13L45 20L41 25H23L19 20Z" fill="#9333EA" className="avatar-anim-pulse-slow" />
          <path d="M27 12L32 17L37 12L32 8L27 12Z" fill="#FACC15" className="avatar-anim-float-slow" />
          <rect x="20" y="25" width="24" height="22" rx="7" fill="#1E293B" stroke="#E879F9" strokeWidth="1.6" />
          <path d="M23 32H41L38 36H26L23 32Z" fill="#0F172A" />
          <line x1="25" y1="34" x2="39" y2="34" stroke="#22D3EE" strokeWidth="2.5" strokeLinecap="round" className="avatar-anim-pulse-slow" />
          <path d="M26 42L32 40L38 42" stroke="#E879F9" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}

      {avatarId === 'reaper' && (
        <g>
          <g className="avatar-anim-float-slow">
            <path d="M32 12L49 28L45 49H19L15 28L32 12Z" fill="#27272A" stroke="#C084FC" strokeWidth="1.8" />
            <path d="M23 28C23 22 27 19 32 19C37 19 41 22 41 28V39C38 42 35 43 32 43C29 43 26 42 23 39V28Z" fill="#09090B" />
            <path d="M25 29L30 31L26 33L25 29Z" fill="#C084FC" className="avatar-anim-zap-slow" />
            <path d="M39 29L34 31L38 33L39 29Z" fill="#C084FC" className="avatar-anim-zap-slow" />
          </g>
          <circle cx="15" cy="18" r="2.2" fill="#A855F7" className="avatar-anim-pulse-slow" />
          <circle cx="49" cy="18" r="2.2" fill="#A855F7" className="avatar-anim-pulse-slow" />
        </g>
      )}

      {avatarId === 'phantom' && (
        <g>
          <g className="avatar-anim-float-slow">
            <path d="M22 18L26 11L32 15L38 11L42 18H22Z" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />
            <path
              d="M19 34C19 25 25 20 32 20C39 20 45 25 45 34V49L40 45L36 49L32 45L28 49L24 45L19 49V34Z"
              fill="#1E293B"
              stroke="#38BDF8"
              strokeWidth="1.8"
            />
            <circle cx="27" cy="33" r="3" fill="#38BDF8" className="avatar-anim-pulse-slow" />
            <circle cx="37" cy="33" r="3" fill="#38BDF8" className="avatar-anim-pulse-slow" />
          </g>
        </g>
      )}

      {avatarId === 'titan' && (
        <g>
          <path d="M18 22L24 14L32 18L40 14L46 22L43 46L32 51L21 46L18 22Z" fill="#292524" stroke="#FB923C" strokeWidth="2" />
          <path d="M24 27L32 23L40 27" stroke="#FACC15" strokeWidth="2.2" strokeLinecap="round" className="avatar-anim-flame" />
          <rect x="23" y="30" width="7" height="4" rx="1" fill="#FACC15" className="avatar-anim-zap" />
          <rect x="34" y="30" width="7" height="4" rx="1" fill="#FACC15" className="avatar-anim-zap" />
          <path d="M26 42H38L35 47H29L26 42Z" fill="#F97316" className="avatar-anim-flame" />
        </g>
      )}

      {avatarId === 'astra' && (
        <g>
          <g className="avatar-anim-spin-slow">
            <ellipse cx="32" cy="32" rx="22" ry="8" stroke="#38BDF8" strokeWidth="2" strokeDasharray="7 4" />
            <circle cx="54" cy="32" r="2.8" fill="#FACC15" />
          </g>
          <g className="avatar-anim-spin-rev-slow">
            <ellipse cx="32" cy="32" rx="8" ry="22" stroke="#E879F9" strokeWidth="2" strokeDasharray="6 4" />
            <circle cx="32" cy="10" r="2.8" fill="#22D3EE" />
          </g>
          <circle cx="32" cy="32" r="9.5" fill="#1D4ED8" stroke="#BAE6FD" strokeWidth="1.6" className="avatar-anim-pulse-slow" />
          <circle cx="32" cy="32" r="4" fill="#FFFFFF" />
        </g>
      )}

      {avatarId === 'phoenix' && (
        <g>
          <g className="avatar-anim-wings">
            <path d="M9 28C15 21 21 24 25 32L18 41C12 37 9 33 9 28Z" fill="#F97316" />
            <path d="M55 28C49 21 43 24 39 32L46 41C52 37 55 33 55 28Z" fill="#F97316" />
          </g>
          <path d="M32 13L38 24L35 46L32 51L29 46L26 24L32 13Z" fill="#FACC15" className="avatar-anim-flame" />
          <circle cx="32" cy="27" r="7" fill="#FEF08A" />
          <circle cx="29.5" cy="26.5" r="1.4" fill="#0F172A" />
          <circle cx="34.5" cy="26.5" r="1.4" fill="#0F172A" />
          <path d="M30 29H34L32 33L30 29Z" fill="#EF4444" />
        </g>
      )}

      {avatarId === 'valkyrie' && (
        <g>
          <circle cx="32" cy="14" r="9" stroke="#FACC15" strokeWidth="2" strokeDasharray="4 3" className="avatar-anim-pulse" />
          <g className="avatar-anim-wings">
            <path d="M10 24L22 28L18 39L9 32L10 24Z" fill="#F472B6" />
            <path d="M54 24L42 28L46 39L55 32L54 24Z" fill="#F472B6" />
          </g>
          <circle cx="32" cy="35" r="13" fill="#F8FAFC" stroke="#F472B6" strokeWidth="1.8" />
          <path d="M22 30H42L39 36H25L22 30Z" fill="#1E1B4B" />
          <rect x="26" y="32" width="12" height="2.4" rx="1.2" fill="#22D3EE" className="avatar-anim-scan" />
        </g>
      )}

      {avatarId === 'inferno' && (
        <g>
          <path d="M16 14L25 24L17 30L16 14Z" fill="#FACC15" className="avatar-anim-flame" />
          <path d="M48 14L39 24L47 30L48 14Z" fill="#FACC15" className="avatar-anim-flame" />
          <path d="M20 24L32 18L44 24L41 46L32 52L23 46L20 24Z" fill="#7F1D1D" stroke="#EF4444" strokeWidth="2" />
          <path d="M24 31L30 34L25 36L24 31Z" fill="#FEF08A" className="avatar-anim-zap" />
          <path d="M40 31L34 34L39 36L40 31Z" fill="#FEF08A" className="avatar-anim-zap" />
          <path d="M26 42L32 52L38 42H26Z" fill="#FB923C" className="avatar-anim-flame" />
        </g>
      )}
    </svg>
  );
}
