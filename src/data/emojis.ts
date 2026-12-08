import { EmojiId } from '../types';

export interface EmojiOption {
  id: EmojiId;
  char: string;
  label: string;
  description: string;
  price: number;
  animClass: string;
  glowColor: string;
}

export const FREE_STARTER_EMOJIS: EmojiId[] = ['happy', 'rofl', 'gg', 'angry', 'tear'];

export const EMOJI_OPTIONS: EmojiOption[] = [
  // 5 Default Lobby Emojis (each with a distinct animation)
  {
    id: 'happy',
    char: '😃',
    label: 'Hype Smile',
    description: 'Cheerful double-bounce pop with bright glow.',
    price: 0,
    animClass: 'animate-emoji-happy',
    glowColor: '#FACC15',
  },
  {
    id: 'rofl',
    char: '🤣',
    label: 'ROFL',
    description: 'Hilarious side-to-side rolling tilt shake.',
    price: 0,
    animClass: 'animate-emoji-rofl',
    glowColor: '#FB923C',
  },
  {
    id: 'gg',
    char: '🤝',
    label: 'Respect GG',
    description: 'Crisp handshake slide-in & double pump.',
    price: 0,
    animClass: 'animate-emoji-gg',
    glowColor: '#38BDF8',
  },
  {
    id: 'angry',
    char: '😡',
    label: 'Rage Mode',
    description: 'Furious high-speed tremble with crimson surge.',
    price: 0,
    animClass: 'animate-emoji-angry',
    glowColor: '#F43F5E',
  },
  {
    id: 'tear',
    char: '🥲',
    label: 'Pain Smile',
    description: 'Gentle sigh float with slow bittersweet sway.',
    price: 0,
    animClass: 'animate-emoji-tear',
    glowColor: '#60A5FA',
  },

  // Purchasable Store Emojis
  {
    id: 'fire',
    char: '🔥',
    label: 'On Fire',
    description: 'Blazing flame flicker surge for hot streaks.',
    price: 60,
    animClass: 'animate-emoji-fire',
    glowColor: '#F97316',
  },
  {
    id: 'cool',
    char: '😎',
    label: 'Too Cool',
    description: 'Smooth glide-in with a confident tilt nod.',
    price: 80,
    animClass: 'animate-emoji-cool',
    glowColor: '#0EA5E9',
  },
  {
    id: 'party',
    char: '🥳',
    label: 'Party Time',
    description: 'Celebratory spin pop for big upsets.',
    price: 100,
    animClass: 'animate-emoji-party',
    glowColor: '#EC4899',
  },
  {
    id: 'bolt',
    char: '⚡',
    label: 'Lightning',
    description: 'High-voltage electric snap & flash.',
    price: 120,
    animClass: 'animate-emoji-bolt',
    glowColor: '#EAB308',
  },
  {
    id: 'bullseye',
    char: '🎯',
    label: 'Sniped',
    description: 'Precision lock-on zoom & recoil snap.',
    price: 140,
    animClass: 'animate-emoji-bullseye',
    glowColor: '#EF4444',
  },
  {
    id: 'flex',
    char: '💪',
    label: 'Clutch Flex',
    description: 'Heavy double-pump flex after a clutch round.',
    price: 160,
    animClass: 'animate-emoji-flex',
    glowColor: '#F59E0B',
  },
  {
    id: 'ice',
    char: '🥶',
    label: 'Ice Cold',
    description: 'Sub-zero frost shiver pulse.',
    price: 180,
    animClass: 'animate-emoji-ice',
    glowColor: '#22D3EE',
  },
  {
    id: 'mindblown',
    char: '🤯',
    label: 'Mind Blown',
    description: 'Shockwave expansion blast.',
    price: 220,
    animClass: 'animate-emoji-mindblown',
    glowColor: '#A855F7',
  },
  {
    id: 'skull',
    char: '💀',
    label: 'Wiped Out',
    description: 'Dramatic drop-slam & rattle.',
    price: 250,
    animClass: 'animate-emoji-skull',
    glowColor: '#94A3B8',
  },
  {
    id: 'rocket',
    char: '🚀',
    label: 'Blast Off',
    description: 'Diagonal supersonic launch surge.',
    price: 280,
    animClass: 'animate-emoji-rocket',
    glowColor: '#3B82F6',
  },
  {
    id: 'crown',
    char: '👑',
    label: 'Royalty',
    description: 'Regal levitation with golden crest gleam.',
    price: 320,
    animClass: 'animate-emoji-crown',
    glowColor: '#FACC15',
  },
  {
    id: 'trophy',
    char: '🏆',
    label: 'Champion',
    description: 'Grand podium slam & victory bounce.',
    price: 360,
    animClass: 'animate-emoji-trophy',
    glowColor: '#FBBF24',
  },
];

export const EMOJI_MAP: Record<EmojiId, EmojiOption> = Object.fromEntries(
  EMOJI_OPTIONS.map((item) => [item.id, item])
) as Record<EmojiId, EmojiOption>;

export const VALID_EMOJI_IDS = new Set<EmojiId>(EMOJI_OPTIONS.map((e) => e.id));
