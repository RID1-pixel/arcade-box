import { GAMES } from '../data/games';
import { GameMeta } from '../types';

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

const ANCHOR_SUNDAY_WEEK = 2971; // Week starting Sunday, Dec 6, 2026
const INITIAL_FEATURED_GAME_ID = 'windwalker';

/**
 * Deterministic Sunday-anchored week index so featured games rotate cleanly every Sunday
 * at 00:00 local time on the same calendar schedule for every player.
 */
export function getCurrentWeekIndex(now: Date = new Date()): number {
  const utcDayMidnight = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  // Jan 1, 1970 was Thursday (+4 days aligns epoch weeks to Sunday)
  const dayOfEpoch = Math.floor(utcDayMidnight / 86400000);
  return Math.floor((dayOfEpoch + 4) / 7);
}

/**
 * Returns the weekly featured hero game, cycling through every game via a coprime stride
 * every Sunday so consecutive weeks never feature the same title.
 */
export function getWeeklyFeaturedGame(now: Date = new Date()): GameMeta {
  const len = GAMES.length;
  if (len === 0) {
    throw new Error('GAMES catalog cannot be empty');
  }
  const weekIdx = getCurrentWeekIndex(now);
  let stride = 7;
  while (gcd(stride, len) !== 1) {
    stride++;
  }
  const initialIndex = GAMES.findIndex((g) => g.id === INITIAL_FEATURED_GAME_ID);
  const baseIdx = initialIndex >= 0 ? initialIndex : 0;
  const weekOffset = weekIdx - ANCHOR_SUNDAY_WEEK;
  const idx = ((baseIdx + weekOffset * stride) % len + len) % len;
  return GAMES[idx] ?? GAMES[0];
}

/**
 * Returns a weekly rotating slate of featured highlight games (excluding the hero game)
 * so the Featured Games section updates automatically every Sunday.
 */
export function getWeeklyFeaturedGames(count = 9, now: Date = new Date()): GameMeta[] {
  const hero = getWeeklyFeaturedGame(now);
  const pool = GAMES.filter((g) => g.id !== hero.id);
  const len = pool.length;
  if (len === 0) return [];
  const weekIdx = getCurrentWeekIndex(now);
  let stride = 5;
  while (gcd(stride, len) !== 1) {
    stride++;
  }
  const weekOffset = weekIdx - ANCHOR_SUNDAY_WEEK;
  const start = ((weekOffset * Math.min(count, len)) % len + len) % len;
  const picks: GameMeta[] = [];
  for (let i = 0; i < Math.min(count, len); i++) {
    picks.push(pool[(start + i * stride) % len]);
  }
  return picks;
}
