import { DifficultyLevel } from '../types';

export interface DifficultyMeta {
  id: DifficultyLevel;
  index: number;
  label: string;
  emoji: string;
  display: string;
  shortDesc: string;
  badgeClass: string;
}

export const DIFFICULTY_LEVELS: DifficultyMeta[] = [
  {
    id: 'easy',
    index: 0,
    label: 'Easy',
    emoji: '😀',
    display: 'Easy 😀',
    shortDesc: 'Relaxed pace & forgiving AI',
    badgeClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
  },
  {
    id: 'medium',
    index: 1,
    label: 'Medium',
    emoji: '🙂',
    display: 'Medium 🙂',
    shortDesc: 'Balanced challenge & smart plays',
    badgeClass: 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30',
  },
  {
    id: 'difficult',
    index: 2,
    label: 'Difficult',
    emoji: '😡',
    display: 'Difficult 😡',
    shortDesc: 'Sharp AI tactics & faster speed',
    badgeClass: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30',
  },
  {
    id: 'terrible',
    index: 3,
    label: 'Terrible',
    emoji: '🥲',
    display: 'Terrible 🥲',
    shortDesc: 'Relentless AI — tough yet beatable',
    badgeClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30',
  },
];

export interface DifficultyConfig {
  level: DifficultyLevel;
  meta: DifficultyMeta;
  /** Multiplier for ball/obstacle/enemy movement speeds */
  speedScale: number;
  /** Multiplier for spawn rate / wave density */
  spawnScale: number;
  /** AI smartness from 0..1 (capped below 0.94 so always beatable) */
  aiSmartness: number;
  /** Tracking/lerp factor per frame */
  aiReaction: number;
  /** Chance AI intentionally leaves a human-like opening */
  aiMistakeChance: number;
  /** Timer allowance multiplier (>1 gives more time, <1 tightens clock) */
  timerScale: number;
  /** Multiplier for power-up drop/spawn rate */
  powerUpRateScale: number;
  /** Multiplier for active power-up duration */
  powerUpDurationScale: number;
}

const CONFIGS: Record<DifficultyLevel, Omit<DifficultyConfig, 'level' | 'meta'>> = {
  easy: {
    speedScale: 0.82,
    spawnScale: 0.8,
    aiSmartness: 0.35,
    aiReaction: 0.048,
    aiMistakeChance: 0.44,
    timerScale: 1.2,
    powerUpRateScale: 1.6,
    powerUpDurationScale: 1.3,
  },
  medium: {
    speedScale: 1.0,
    spawnScale: 1.0,
    aiSmartness: 0.65,
    aiReaction: 0.085,
    aiMistakeChance: 0.22,
    timerScale: 1.0,
    powerUpRateScale: 1.0,
    powerUpDurationScale: 1.0,
  },
  difficult: {
    speedScale: 1.18,
    spawnScale: 1.2,
    aiSmartness: 0.84,
    aiReaction: 0.132,
    aiMistakeChance: 0.1,
    timerScale: 0.88,
    powerUpRateScale: 0.65,
    powerUpDurationScale: 0.8,
  },
  terrible: {
    speedScale: 1.34,
    spawnScale: 1.38,
    aiSmartness: 0.92,
    aiReaction: 0.17,
    aiMistakeChance: 0.05,
    timerScale: 0.78,
    powerUpRateScale: 0.38,
    powerUpDurationScale: 0.65,
  },
};

export function getDifficultyMeta(level: DifficultyLevel): DifficultyMeta {
  return DIFFICULTY_LEVELS.find((d) => d.id === level) ?? DIFFICULTY_LEVELS[1];
}

export function getDifficultyConfig(level: DifficultyLevel): DifficultyConfig {
  const safeLevel = CONFIGS[level] ? level : 'medium';
  return {
    level: safeLevel,
    meta: getDifficultyMeta(safeLevel),
    ...CONFIGS[safeLevel],
  };
}
