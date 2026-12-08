import { FREE_STARTER_EMOJIS, VALID_EMOJI_IDS } from '../data/emojis';
import { createDailyMissionState, diffCalendarDays, getTodayDateKey } from '../data/missions';
import {
  AccentColorId,
  AppSettings,
  AvatarId,
  DailyMissionState,
  DailyStreakState,
  EmojiId,
  GameId,
  GameStats,
  PlayerProfile,
  TournamentHistoryEntry,
  TournamentMvpBadgeId,
  UnlockedAchievement,
} from '../types';

const KEYS = {
  PROFILE: 'arcadebox_profile_v1',
  STATS: 'arcadebox_stats_v1',
  ACHIEVEMENTS: 'arcadebox_achievements_v1',
  RECENTS: 'arcadebox_recents_v1',
  SETTINGS: 'arcadebox_settings_v1',
  DAILY: 'arcadebox_daily_v1',
  STREAK: 'arcadebox_streak_v1',
  TOURNAMENT_HISTORY: 'arcadebox_tournament_history_v1',
  TOURNAMENT_MVPS: 'arcadebox_tournament_mvps_v1',
  FAVORITES: 'arcadebox_favorites_v1',
  SYNCED_UID: 'arcadebox_synced_uid_v1',
};

export const FREE_STARTER_AVATARS: AvatarId[] = ['fox', 'knight', 'bot', 'pilot', 'ghost'];

export const DEFAULT_PROFILE: PlayerProfile = {
  name: 'Player One',
  avatarId: 'fox',
  xp: 0,
  coins: 0,
  unlockedAvatars: [...FREE_STARTER_AVATARS],
  unlockedColors: ['electric-blue'],
  unlockedEmojis: [...FREE_STARTER_EMOJIS],
  equippedEmojis: [...FREE_STARTER_EMOJIS],
  accentColor: 'electric-blue',
  totalGamesPlayed: 0,
  totalPlayTimeSeconds: 0,
};

export const DEFAULT_SETTINGS: AppSettings = {
  soundEnabled: true,
  hapticsEnabled: true,
  theme: 'dark',
  difficulty: 'medium',
  controlMode: 'joystick',
};

export const DEFAULT_STREAK: DailyStreakState = {
  currentStreak: 0,
  bestStreak: 0,
  lastPlayedDate: null,
  activeDates: [],
};

export const createEmptyMvpCounts = (): Record<TournamentMvpBadgeId, number> => ({
  'series-mvp': 0,
  'clean-sweep': 0,
  'clutch-closer': 0,
  'score-titan': 0,
  'giant-slayer': 0,
  'marathon-champ': 0,
});

const emptyStat = (): GameStats => ({
  highScore: 0,
  gamesPlayed: 0,
  lastScore: 0,
  lastPlayedAt: null,
  tested: false,
});

export const ALL_GAME_IDS: GameId[] = [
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
  // Adventure (12)
  'relicraider',
  'shadowcrypt',
  'skyislands',
  'lavatemple',
  'piratecove',
  'frostcavern',
  'junglerun',
  'cybervault',
  'desertruins',
  'deepabyss',
  'starodyssey',
  'dragonkeep',
  // Action (9)
  'laservanguard',
  'mecharena',
  'botswarm',
  'turboblaster',
  'neonsniper',
  'orbitdefense',
  'dronestrike',
  'plasmasiege',
  'cosmicraid',
  // Arcade (8)
  'hypertrack',
  'lavaleap',
  'pulseglider',
  'railgrinder',
  'neonsurfer',
  'windwalker',
  'gravityflip',
  'rocketdrift',
  // Puzzle (8)
  'gemcascade',
  'tileslider',
  'hexconnect',
  'codebreaker',
  'pipeflow',
  'memorymatrix',
  'sudokusprint',
  'runematch',
  // Sports (7)
  'speedsprint',
  'homerunderby',
  'volleysmash',
  'pingpongpro',
  'slamdunkpro',
  'curvemaster',
  'badmintonblitz',
  // Reflex (6)
  'laserdodger',
  'flashcatch',
  'rhythmpulse',
  'targetblitz',
  'colorsprint',
  'reactionduel',
];

export const createInitialGameStats = (): Record<GameId, GameStats> => {
  const rec = {} as Record<GameId, GameStats>;
  for (const id of ALL_GAME_IDS) {
    rec[id] = emptyStat();
  }
  return rec;
};

const memoryFallback = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch {
    // Fallback to in-memory storage in restricted iframe/sandbox contexts
  }
  return memoryFallback.get(key) ?? null;
}

function safeSetItem(key: string, value: string): void {
  memoryFallback.set(key, value);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or SecurityError in restricted contexts
  }
}

function safeRemoveItem(key: string): void {
  memoryFallback.delete(key);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage errors
  }
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const storage = {
  getProfile(): PlayerProfile {
    const parsed = safeParse<Partial<PlayerProfile>>(safeGetItem(KEYS.PROFILE), {});
    const merged: PlayerProfile = { ...DEFAULT_PROFILE, ...parsed };
    const unlockedAvatarSet = new Set<AvatarId>([
      ...FREE_STARTER_AVATARS,
      ...(Array.isArray(parsed.unlockedAvatars) ? parsed.unlockedAvatars : []),
    ]);
    if (merged.avatarId) {
      unlockedAvatarSet.add(merged.avatarId);
    }
    const unlockedColorSet = new Set<AccentColorId>([
      'electric-blue',
      ...(Array.isArray(parsed.unlockedColors) ? parsed.unlockedColors : []),
    ]);
    if (merged.accentColor) {
      unlockedColorSet.add(merged.accentColor);
    }
    const unlockedEmojiSet = new Set<EmojiId>([
      ...FREE_STARTER_EMOJIS,
      ...(Array.isArray(parsed.unlockedEmojis)
        ? parsed.unlockedEmojis.filter((id): id is EmojiId => VALID_EMOJI_IDS.has(id as EmojiId))
        : []),
    ]);
    const equippedEmojiList: EmojiId[] = [];
    if (Array.isArray(parsed.equippedEmojis)) {
      for (const id of parsed.equippedEmojis) {
        if (
          VALID_EMOJI_IDS.has(id as EmojiId) &&
          unlockedEmojiSet.has(id as EmojiId) &&
          !equippedEmojiList.includes(id as EmojiId)
        ) {
          equippedEmojiList.push(id as EmojiId);
        }
        if (equippedEmojiList.length >= 5) break;
      }
    }
    for (const fallback of Array.from(unlockedEmojiSet)) {
      if (equippedEmojiList.length >= 5) break;
      if (!equippedEmojiList.includes(fallback)) {
        equippedEmojiList.push(fallback);
      }
    }
    return {
      ...merged,
      coins: typeof merged.coins === 'number' && Number.isFinite(merged.coins) ? Math.max(0, Math.round(merged.coins)) : 0,
      coinsUpdatedAt:
        typeof parsed.coinsUpdatedAt === 'number' && Number.isFinite(parsed.coinsUpdatedAt)
          ? Math.max(0, Math.round(parsed.coinsUpdatedAt))
          : 0,
      unlockedAvatars: Array.from(unlockedAvatarSet),
      unlockedColors: Array.from(unlockedColorSet),
      unlockedEmojis: Array.from(unlockedEmojiSet),
      equippedEmojis: equippedEmojiList.slice(0, 5),
      accentColor: unlockedColorSet.has(merged.accentColor) ? merged.accentColor : 'electric-blue',
    };
  },
  saveProfile(profile: PlayerProfile) {
    safeSetItem(KEYS.PROFILE, JSON.stringify(profile));
  },

  getStats(): Record<GameId, GameStats> {
    const base = createInitialGameStats();
    const parsed = safeParse<Partial<Record<GameId, GameStats>>>(
      safeGetItem(KEYS.STATS),
      {}
    );
    for (const id of ALL_GAME_IDS) {
      if (parsed[id]) {
        base[id] = {
          ...base[id],
          ...parsed[id],
          tested: parsed[id]?.tested ?? (parsed[id]?.gamesPlayed ?? 0) > 0,
          ...(typeof parsed[id]?.playedVersion === 'number'
            ? { playedVersion: parsed[id]!.playedVersion }
            : {}),
        };
      }
    }
    return base;
  },
  saveStats(stats: Record<GameId, GameStats>) {
    safeSetItem(KEYS.STATS, JSON.stringify(stats));
  },

  getAchievements(): UnlockedAchievement[] {
    return safeParse<UnlockedAchievement[]>(safeGetItem(KEYS.ACHIEVEMENTS), []);
  },
  saveAchievements(items: UnlockedAchievement[]) {
    safeSetItem(KEYS.ACHIEVEMENTS, JSON.stringify(items));
  },

  getRecents(): GameId[] {
    return safeParse<GameId[]>(safeGetItem(KEYS.RECENTS), []);
  },
  saveRecents(recents: GameId[]) {
    safeSetItem(KEYS.RECENTS, JSON.stringify(recents));
  },

  getFavorites(): GameId[] {
    const raw = safeParse<GameId[]>(safeGetItem(KEYS.FAVORITES), []);
    if (!Array.isArray(raw)) return [];
    const valid = new Set<string>(ALL_GAME_IDS);
    return raw.filter((id) => valid.has(id));
  },
  saveFavorites(favorites: GameId[]) {
    safeSetItem(KEYS.FAVORITES, JSON.stringify(favorites));
  },

  getDailyMissions(): DailyMissionState {
    const today = getTodayDateKey();
    const parsed = safeParse<DailyMissionState | null>(safeGetItem(KEYS.DAILY), null);
    if (!parsed || parsed.dateKey !== today || !Array.isArray(parsed.missions)) {
      const fresh = createDailyMissionState(today);
      safeSetItem(KEYS.DAILY, JSON.stringify(fresh));
      return fresh;
    }
    return parsed;
  },
  saveDailyMissions(state: DailyMissionState) {
    safeSetItem(KEYS.DAILY, JSON.stringify(state));
  },

  getStreak(): DailyStreakState {
    const parsed = safeParse<Partial<DailyStreakState>>(safeGetItem(KEYS.STREAK), {});
    const merged: DailyStreakState = {
      currentStreak: parsed.currentStreak ?? 0,
      bestStreak: parsed.bestStreak ?? 0,
      lastPlayedDate: parsed.lastPlayedDate ?? null,
      activeDates: Array.isArray(parsed.activeDates) ? parsed.activeDates : [],
    };
    if (merged.lastPlayedDate) {
      const gap = diffCalendarDays(merged.lastPlayedDate, getTodayDateKey());
      if (gap > 1) {
        merged.currentStreak = 0;
      }
    }
    return merged;
  },
  saveStreak(streak: DailyStreakState) {
    safeSetItem(KEYS.STREAK, JSON.stringify(streak));
  },

  getTournamentHistory(): TournamentHistoryEntry[] {
    const parsed = safeParse<TournamentHistoryEntry[]>(
      safeGetItem(KEYS.TOURNAMENT_HISTORY),
      []
    );
    return Array.isArray(parsed) ? parsed : [];
  },
  saveTournamentHistory(entries: TournamentHistoryEntry[]) {
    safeSetItem(KEYS.TOURNAMENT_HISTORY, JSON.stringify(entries.slice(0, 30)));
  },

  getTournamentMvpCounts(): Record<TournamentMvpBadgeId, number> {
    const parsed = safeParse<Partial<Record<TournamentMvpBadgeId, number>>>(
      safeGetItem(KEYS.TOURNAMENT_MVPS),
      {}
    );
    return { ...createEmptyMvpCounts(), ...parsed };
  },
  saveTournamentMvpCounts(counts: Record<TournamentMvpBadgeId, number>) {
    safeSetItem(KEYS.TOURNAMENT_MVPS, JSON.stringify(counts));
  },

  getSettings(): AppSettings {
    const parsed = safeParse<Partial<AppSettings>>(safeGetItem(KEYS.SETTINGS), {});
    return { ...DEFAULT_SETTINGS, ...parsed };
  },
  saveSettings(settings: AppSettings) {
    safeSetItem(KEYS.SETTINGS, JSON.stringify(settings));
  },

  getSyncedUid(): string | null {
    const raw = safeGetItem(KEYS.SYNCED_UID);
    return raw && raw.trim() ? raw.trim() : null;
  },
  setSyncedUid(uid: string | null) {
    if (uid && uid.trim()) {
      safeSetItem(KEYS.SYNCED_UID, uid.trim());
    } else {
      safeRemoveItem(KEYS.SYNCED_UID);
    }
  },

  clearAllProgress() {
    safeRemoveItem(KEYS.PROFILE);
    safeRemoveItem(KEYS.STATS);
    safeRemoveItem(KEYS.ACHIEVEMENTS);
    safeRemoveItem(KEYS.RECENTS);
    safeRemoveItem(KEYS.DAILY);
    safeRemoveItem(KEYS.STREAK);
    safeRemoveItem(KEYS.TOURNAMENT_HISTORY);
    safeRemoveItem(KEYS.TOURNAMENT_MVPS);
    safeRemoveItem(KEYS.FAVORITES);
    safeRemoveItem(KEYS.SYNCED_UID);
  },
};
