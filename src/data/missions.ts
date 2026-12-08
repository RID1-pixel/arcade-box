import { DailyMissionItem, DailyMissionState } from '../types';

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayDateKey(): string {
  return formatLocalDateKey(new Date());
}

export function getOffsetDateKey(daysDelta: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysDelta);
  return formatLocalDateKey(d);
}

export function diffCalendarDays(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

const DAILY_GENERAL_POOL: Omit<DailyMissionItem, 'progress' | 'claimed'>[] = [
  {
    id: 'daily-play-3',
    title: 'Warm-Up Session',
    description: 'Complete 3 games in any mode today.',
    type: 'play_any',
    target: 3,
    xpReward: 75,
  },
  {
    id: 'daily-distinct-3',
    title: 'Arcade Explorer',
    description: 'Play 3 different games today.',
    type: 'distinct_games',
    target: 3,
    xpReward: 95,
  },
  {
    id: 'daily-win-2',
    title: 'Victory Streak',
    description: 'Win or clear a target in 2 games today.',
    type: 'win_any',
    target: 2,
    xpReward: 100,
  },
  {
    id: 'daily-score-150',
    title: 'High Flyer',
    description: 'Score 150+ points in a single game today.',
    type: 'score_threshold',
    threshold: 150,
    target: 1,
    xpReward: 80,
  },
];

const DAILY_GAME_POOL: Omit<DailyMissionItem, 'progress' | 'claimed'>[] = [
  {
    id: 'daily-game-galaxystrike',
    title: 'Galaxy Ace',
    description: 'Play 1 match of Galaxy Strike today.',
    type: 'play_game',
    gameId: 'galaxystrike',
    target: 1,
    xpReward: 85,
  },
  {
    id: 'daily-game-goalrush',
    title: 'Penalty Showdown',
    description: 'Play 1 match of Goal Rush today.',
    type: 'play_game',
    gameId: 'goalrush',
    target: 1,
    xpReward: 85,
  },
  {
    id: 'daily-game-meteordodge',
    title: 'Meteor Pilot',
    description: 'Play 1 run of Meteor Dodge today.',
    type: 'play_game',
    gameId: 'meteordodge',
    target: 1,
    xpReward: 85,
  },
  {
    id: 'daily-game-brickbreaker',
    title: 'Brick Smasher',
    description: 'Play 1 round of Brick Breaker today.',
    type: 'play_game',
    gameId: 'brickbreaker',
    target: 1,
    xpReward: 85,
  },
  {
    id: 'daily-game-relicraider',
    title: 'Temple Raider',
    description: 'Play 1 run of Relic Raider today.',
    type: 'play_game',
    gameId: 'relicraider',
    target: 1,
    xpReward: 90,
  },
];

const DAILY_CATEGORY_POOL: Omit<DailyMissionItem, 'progress' | 'claimed'>[] = [
  {
    id: 'daily-sports-2',
    title: 'Stadium Star',
    description: 'Play 2 Sports games today.',
    type: 'play_category',
    category: 'Sports',
    target: 2,
    xpReward: 85,
  },
  {
    id: 'daily-puzzle-2',
    title: 'Brainiac Run',
    description: 'Play 2 Puzzle games today.',
    type: 'play_category',
    category: 'Puzzle',
    target: 2,
    xpReward: 80,
  },
  {
    id: 'daily-action-2',
    title: 'Arcade Fever',
    description: 'Play 2 Arcade games today.',
    type: 'play_category',
    category: 'Arcade',
    target: 2,
    xpReward: 80,
  },
  {
    id: 'daily-adventure-2',
    title: 'Quest Seeker',
    description: 'Play 2 Adventure games today.',
    type: 'play_category',
    category: 'Adventure',
    target: 2,
    xpReward: 90,
  },
];

export function createDailyMissionState(dateKey = getTodayDateKey()): DailyMissionState {
  // Deterministic seed from YYYY-MM-DD so missions stay consistent all day
  const seed = dateKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 31, 0);
  const picked: Omit<DailyMissionItem, 'progress' | 'claimed'>[] = [
    DAILY_GENERAL_POOL[seed % DAILY_GENERAL_POOL.length],
    DAILY_GAME_POOL[seed % DAILY_GAME_POOL.length],
    DAILY_CATEGORY_POOL[(seed + 1) % DAILY_CATEGORY_POOL.length],
  ];

  return {
    dateKey,
    distinctGamesToday: [],
    missions: picked.map((m) => ({ ...m, progress: 0, claimed: false })),
  };
}
