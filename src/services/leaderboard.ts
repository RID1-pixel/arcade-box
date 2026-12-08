import {
  User,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { FREE_STARTER_EMOJIS, VALID_EMOJI_IDS } from '../data/emojis';
import { GAME_MAP } from '../data/games';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AccentColorId,
  AvatarId,
  EmojiId,
  GameCategory,
  GameId,
  GameStats,
  PlayerProfile,
} from '../types';
import { getLevelFromXp } from '../utils/progression';
import { ALL_GAME_IDS, FREE_STARTER_AVATARS } from '../utils/storage';

const VALID_AVATARS = new Set<AvatarId>([
  'fox',
  'knight',
  'bot',
  'pilot',
  'ghost',
  'owl',
  'wolf',
  'cat',
  'shark',
  'racer',
  'panda',
  'dragon',
  'cyborg',
  'nova',
  'volt',
  'samurai',
  'reaper',
  'phantom',
  'titan',
  'astra',
  'phoenix',
  'valkyrie',
  'inferno',
]);

const VALID_ACCENT_COLORS = new Set<AccentColorId>([
  'electric-blue',
  'cyan-neon',
  'emerald-matrix',
  'violet-pulse',
  'crimson-turbo',
  'gold-championship',
]);

export interface GlobalLeaderboardProfile {
  uid: string;
  displayName: string;
  avatarId: AvatarId;
  xp: number;
  level: number;
  totalGamesPlayed: number;
  bestStreak: number;
  favoriteGameId?: GameId | 'none';
}

export interface GlobalGameScore {
  uid: string;
  displayName: string;
  avatarId: AvatarId;
  gameId: GameId;
  highScore: number;
  gamesPlayed?: number;
}

export interface GlobalBestGameEntry {
  gameId: GameId;
  topScore: number;
  championName: string;
  championAvatar: AvatarId;
  championUid: string;
  playersCount: number;
  totalPlays: number;
  favoriteVotes: number;
}

export interface CategoryPlayerEntry {
  uid: string;
  displayName: string;
  avatarId: AvatarId;
  totalScore: number;
  gamesCount: number;
  totalPlays: number;
  bestGameId: GameId;
  bestGameScore: number;
}

export interface FavoriteGameSummary {
  gameId: GameId;
  gamesPlayed: number;
  highScore: number;
  sharePercent: number;
}

export interface SyncResult {
  syncedScores: number;
  pulledScores: number;
  totalHighScores: number;
  restoredExistingCloud: boolean;
  mergedProfile: PlayerProfile;
  mergedStats: Record<GameId, GameStats>;
  mergedBestStreak: number;
}

interface ParsedCloudError {
  error?: string;
  operationType?: string;
  path?: string | null;
  authInfo?: {
    userId?: string | null;
    emailVerified?: boolean | null;
  };
}

export function formatLeaderboardError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  let detail = raw;
  let parsedInfo: ParsedCloudError | null = null;
  try {
    const parsed = JSON.parse(raw) as ParsedCloudError | null;
    if (parsed && typeof parsed === 'object') {
      parsedInfo = parsed;
      if (parsed.error) detail = parsed.error;
    }
  } catch {
    // Plain error message
  }

  const lower = detail.toLowerCase();
  if (lower.includes('offline') || lower.includes('network')) {
    return 'You appear to be offline or have an unstable connection. Reconnect and try again.';
  }
  if (
    lower.includes('session expired') ||
    lower.includes('user-token-expired') ||
    lower.includes('requires-recent-login') ||
    lower.includes('unauthenticated')
  ) {
    return 'Your Google sign-in session expired. Tap "Sign In Again" to reconnect.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    if (parsedInfo?.authInfo) {
      if (!parsedInfo.authInfo.userId) {
        return 'Your Google sign-in session expired. Please sign in with Google again.';
      }
      if (parsedInfo.authInfo.emailVerified === false) {
        return 'Your Google account email is not marked as verified. Sign in with a verified Google account or use Wi-Fi Hotspot mode.';
      }
    }
    const opLabel = parsedInfo?.operationType ? parsedInfo.operationType.toUpperCase() : '';
    const pathLabel = parsedInfo?.path ? ` ${parsedInfo.path}` : '';
    if (opLabel) {
      return `Cloud permission denied (${opLabel}${pathLabel}). Tap "Sign In Again" or switch to Wi-Fi Hotspot.`;
    }
    return 'Cloud permission check failed. Tap "Sign In Again" with a verified Google account.';
  }
  if (lower.includes('quota')) {
    return 'Daily cloud database quota reached. Your scores are safely saved locally on your device.';
  }
  if (lower.includes('popup-blocked')) {
    return 'Sign-in popup was blocked by your browser. Allow popups or try again.';
  }
  return detail;
}

export function getMostFavoriteGame(
  stats: Record<GameId, GameStats>
): FavoriteGameSummary | null {
  let bestId: GameId | null = null;
  let bestPlays = 0;
  let bestScore = -1;
  let bestLastPlayed = -1;
  let totalPlays = 0;

  for (const [id, entry] of Object.entries(stats) as [GameId, GameStats][]) {
    totalPlays += entry.gamesPlayed;
    if (entry.gamesPlayed <= 0) continue;
    const isBetter =
      entry.gamesPlayed > bestPlays ||
      (entry.gamesPlayed === bestPlays && entry.highScore > bestScore) ||
      (entry.gamesPlayed === bestPlays &&
        entry.highScore === bestScore &&
        (entry.lastPlayedAt ?? 0) > bestLastPlayed);

    if (isBetter && GAME_MAP[id]) {
      bestId = id;
      bestPlays = entry.gamesPlayed;
      bestScore = entry.highScore;
      bestLastPlayed = entry.lastPlayedAt ?? 0;
    }
  }

  if (!bestId || bestPlays === 0) return null;
  return {
    gameId: bestId,
    gamesPlayed: bestPlays,
    highScore: bestScore,
    sharePercent: totalPlays > 0 ? Math.round((bestPlays / totalPlays) * 100) : 100,
  };
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/web-storage-unsupported'
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function consumeRedirectSignIn(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch {
    return null;
  }
}

export async function signOutGoogle(): Promise<void> {
  await signOut(auth);
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export async function syncPlayerToLeaderboard(
  user: User,
  profile: PlayerProfile,
  stats: Record<GameId, GameStats>,
  bestStreak: number,
  options?: { preferCloudIfExists?: boolean }
): Promise<SyncResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Cannot sync leaderboard while offline.');
  }

  const uid = user.uid;
  const userPath = `users/${uid}`;
  const lbPath = `leaderboard_profiles/${uid}`;
  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard_profiles', uid);

  // 1. Pull existing cloud profile + all game scores in parallel (no overwrite of higher cloud data)
  let cloudUserSnap;
  try {
    cloudUserSnap = await getDoc(userRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  let cloudLbSnap;
  try {
    cloudLbSnap = await getDoc(lbRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, lbPath);
  }

  const cloudScoreSnaps = await Promise.all(
    ALL_GAME_IDS.map(async (gameId) => {
      const scoreId = `${uid}_${gameId}`;
      const scorePath = `game_scores/${scoreId}`;
      try {
        const snap = await getDoc(doc(db, 'game_scores', scoreId));
        return { gameId, snap };
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, scorePath);
      }
    })
  );

  // 2. Merge Cloud + Local using Math.max + set union so downloaded/reloaded apps never lose purchases or scores
  const cloudUserData = (cloudUserSnap.exists() ? cloudUserSnap.data() : null) as Partial<{
    coins: number;
    coinsUpdatedAt: number;
    unlockedAvatars: string[];
    unlockedColors: string[];
    unlockedEmojis: string[];
    equippedEmojis: string[];
    accentColor: string;
    createdAt: unknown;
  }> | null;

  const cloudProfile = (cloudUserSnap.exists()
    ? cloudUserSnap.data()
    : cloudLbSnap.exists()
      ? cloudLbSnap.data()
      : null) as Partial<GlobalLeaderboardProfile & { createdAt?: unknown }> | null;

  const cloudExists = cloudUserSnap.exists() || cloudLbSnap.exists();
  const restoreExistingCloud = Boolean(options?.preferCloudIfExists && cloudExists);

  const cloudXp = typeof cloudProfile?.xp === 'number' ? cloudProfile.xp : 0;
  const cloudGamesPlayed =
    typeof cloudProfile?.totalGamesPlayed === 'number' ? cloudProfile.totalGamesPlayed : 0;
  const cloudBestStreak =
    typeof cloudProfile?.bestStreak === 'number' ? cloudProfile.bestStreak : 0;

  const mergedXp = restoreExistingCloud
    ? clampInt(cloudXp, 0, 10_000_000)
    : clampInt(Math.max(profile.xp, cloudXp), 0, 10_000_000);
  const mergedGamesPlayed = restoreExistingCloud
    ? clampInt(cloudGamesPlayed, 0, 1_000_000)
    : clampInt(Math.max(profile.totalGamesPlayed, cloudGamesPlayed), 0, 1_000_000);
  const mergedBestStreak = restoreExistingCloud
    ? clampInt(cloudBestStreak, 0, 10_000)
    : clampInt(Math.max(bestStreak, cloudBestStreak), 0, 10_000);

  const cloudUnlockedAvatars = Array.isArray(cloudUserData?.unlockedAvatars)
    ? cloudUserData.unlockedAvatars.filter((id): id is AvatarId => VALID_AVATARS.has(id as AvatarId))
    : [];
  const cloudUnlockedColors = Array.isArray(cloudUserData?.unlockedColors)
    ? cloudUserData.unlockedColors.filter((id): id is AccentColorId =>
        VALID_ACCENT_COLORS.has(id as AccentColorId)
      )
    : [];
  const cloudUnlockedEmojis = Array.isArray(cloudUserData?.unlockedEmojis)
    ? cloudUserData.unlockedEmojis.filter((id): id is EmojiId =>
        VALID_EMOJI_IDS.has(id as EmojiId)
      )
    : [];

  const mergedUnlockedAvatars = Array.from(
    new Set<AvatarId>(
      restoreExistingCloud
        ? [...FREE_STARTER_AVATARS, ...cloudUnlockedAvatars]
        : [
            ...FREE_STARTER_AVATARS,
            ...profile.unlockedAvatars.filter((id) => VALID_AVATARS.has(id)),
            ...cloudUnlockedAvatars,
          ]
    )
  );
  const mergedUnlockedColors = Array.from(
    new Set<AccentColorId>(
      restoreExistingCloud
        ? ['electric-blue', ...cloudUnlockedColors]
        : [
            'electric-blue',
            ...profile.unlockedColors.filter((id) => VALID_ACCENT_COLORS.has(id)),
            ...cloudUnlockedColors,
          ]
    )
  );
  const mergedUnlockedEmojis = Array.from(
    new Set<EmojiId>(
      restoreExistingCloud
        ? [...FREE_STARTER_EMOJIS, ...cloudUnlockedEmojis]
        : [
            ...FREE_STARTER_EMOJIS,
            ...(Array.isArray(profile.unlockedEmojis)
              ? profile.unlockedEmojis.filter((id) => VALID_EMOJI_IDS.has(id))
              : []),
            ...cloudUnlockedEmojis,
          ]
    )
  );
  const cloudEquippedEmojis = Array.isArray(cloudUserData?.equippedEmojis)
    ? cloudUserData.equippedEmojis.filter(
        (id): id is EmojiId => VALID_EMOJI_IDS.has(id as EmojiId) && mergedUnlockedEmojis.includes(id as EmojiId)
      )
    : [];
  const localEquippedEmojis = Array.isArray(profile.equippedEmojis)
    ? profile.equippedEmojis.filter(
        (id): id is EmojiId => VALID_EMOJI_IDS.has(id) && mergedUnlockedEmojis.includes(id)
      )
    : [];
  const mergedEquippedSource = restoreExistingCloud
    ? cloudEquippedEmojis
    : localEquippedEmojis.length > 0
      ? localEquippedEmojis
      : cloudEquippedEmojis;
  const mergedEquippedEmojis = Array.from(new Set<EmojiId>(mergedEquippedSource)).slice(0, 5);
  for (const fallback of mergedUnlockedEmojis) {
    if (mergedEquippedEmojis.length >= 5) break;
    if (!mergedEquippedEmojis.includes(fallback)) mergedEquippedEmojis.push(fallback);
  }

  const cloudCoins =
    typeof cloudUserData?.coins === 'number' ? clampInt(cloudUserData.coins, 0, 10_000_000) : 0;
  const cloudCoinsUpdatedAt =
    typeof cloudUserData?.coinsUpdatedAt === 'number'
      ? Math.max(0, Math.round(cloudUserData.coinsUpdatedAt))
      : 0;
  const localCoinsUpdatedAt =
    typeof profile.coinsUpdatedAt === 'number' ? Math.max(0, Math.round(profile.coinsUpdatedAt)) : 0;

  const isFreshLocalStore =
    profile.totalGamesPlayed === 0 &&
    profile.coins === 0 &&
    profile.unlockedAvatars.length <= FREE_STARTER_AVATARS.length &&
    localCoinsUpdatedAt === 0;

  let mergedCoins: number;
  if (restoreExistingCloud) {
    mergedCoins = cloudCoins;
  } else if (isFreshLocalStore && cloudCoins > 0) {
    mergedCoins = cloudCoins;
  } else if (localCoinsUpdatedAt > cloudCoinsUpdatedAt) {
    mergedCoins = clampInt(profile.coins, 0, 10_000_000);
  } else if (cloudCoinsUpdatedAt > localCoinsUpdatedAt) {
    mergedCoins = cloudCoins;
  } else {
    mergedCoins = clampInt(Math.max(profile.coins, cloudCoins), 0, 10_000_000);
  }
  const mergedCoinsUpdatedAt = restoreExistingCloud
    ? cloudCoinsUpdatedAt
    : Math.max(localCoinsUpdatedAt, cloudCoinsUpdatedAt);

  const cloudAccent =
    cloudUserData?.accentColor && VALID_ACCENT_COLORS.has(cloudUserData.accentColor as AccentColorId)
      ? (cloudUserData.accentColor as AccentColorId)
      : null;
  const chosenAccent: AccentColorId = restoreExistingCloud
    ? cloudAccent && mergedUnlockedColors.includes(cloudAccent)
      ? cloudAccent
      : 'electric-blue'
    : isFreshLocalStore && cloudAccent && mergedUnlockedColors.includes(cloudAccent)
      ? cloudAccent
      : mergedUnlockedColors.includes(profile.accentColor)
        ? profile.accentColor
        : 'electric-blue';

  const cloudName =
    typeof cloudProfile?.displayName === 'string' && cloudProfile.displayName.trim()
      ? cloudProfile.displayName.trim().slice(0, 24)
      : '';
  const localName = profile.name.trim();
  const displayName = (
    restoreExistingCloud
      ? cloudName || user.displayName || 'Player One'
      : (localName === '' || localName === 'Player One') && cloudName
        ? cloudName
        : localName || user.displayName || cloudName || 'Player One'
  )
    .trim()
    .slice(0, 24) || 'Player One';

  const cloudAvatar = cloudProfile?.avatarId;
  const chosenAvatar = restoreExistingCloud
    ? cloudAvatar && VALID_AVATARS.has(cloudAvatar)
      ? cloudAvatar
      : 'fox'
    : profile.totalGamesPlayed === 0 &&
        profile.avatarId === 'fox' &&
        cloudAvatar &&
        VALID_AVATARS.has(cloudAvatar)
      ? cloudAvatar
      : profile.avatarId;
  const safeAvatar: AvatarId = VALID_AVATARS.has(chosenAvatar) ? chosenAvatar : 'fox';
  if (!mergedUnlockedAvatars.includes(safeAvatar)) {
    mergedUnlockedAvatars.push(safeAvatar);
  }

  const mergedStats: Record<GameId, GameStats> = { ...stats };
  let pulledScores = 0;
  let totalHighScores = 0;

  const cloudScoresMap = new Map<
    GameId,
    { exists: boolean; highScore: number; gamesPlayed: number; displayName?: string; avatarId?: AvatarId }
  >();

  for (const { gameId, snap } of cloudScoreSnaps) {
    const data = snap.exists() ? (snap.data() as Partial<GlobalGameScore>) : null;
    const cloudHigh = typeof data?.highScore === 'number' ? clampInt(data.highScore, 0, 10_000_000) : 0;
    const cloudPlays = typeof data?.gamesPlayed === 'number' ? clampInt(data.gamesPlayed, 0, 1_000_000) : 0;
    cloudScoresMap.set(gameId, {
      exists: snap.exists(),
      highScore: cloudHigh,
      gamesPlayed: cloudPlays,
      displayName: data?.displayName,
      avatarId: data?.avatarId,
    });

    const localEntry = mergedStats[gameId] ?? {
      highScore: 0,
      gamesPlayed: 0,
      lastScore: 0,
      lastPlayedAt: null,
      tested: false,
    };
    const localHigh = clampInt(localEntry.highScore, 0, 10_000_000);
    const mergedHigh = restoreExistingCloud ? cloudHigh : Math.max(localHigh, cloudHigh);

    if (restoreExistingCloud ? cloudHigh > 0 : cloudHigh > localHigh) {
      pulledScores += 1;
    }
    if (mergedHigh > 0) {
      totalHighScores += 1;
    }

    mergedStats[gameId] = restoreExistingCloud
      ? {
          highScore: cloudHigh,
          gamesPlayed: Math.max(cloudHigh > 0 ? 1 : 0, cloudPlays),
          lastScore: 0,
          lastPlayedAt: null,
          tested: cloudHigh > 0 || cloudPlays > 0,
        }
      : {
          ...localEntry,
          highScore: mergedHigh,
          gamesPlayed: Math.max(
            mergedHigh > 0 ? 1 : 0,
            localEntry.gamesPlayed,
            cloudScoresMap.get(gameId)?.gamesPlayed ?? 0
          ),
          tested: localEntry.tested || mergedHigh > 0,
        };
  }

  const mergedProfile: PlayerProfile = {
    ...profile,
    name: displayName.slice(0, 20),
    avatarId: safeAvatar,
    xp: mergedXp,
    coins: mergedCoins,
    coinsUpdatedAt: mergedCoinsUpdatedAt,
    unlockedAvatars: mergedUnlockedAvatars,
    unlockedColors: mergedUnlockedColors,
    unlockedEmojis: mergedUnlockedEmojis,
    equippedEmojis: mergedEquippedEmojis,
    accentColor: chosenAccent,
    totalGamesPlayed: mergedGamesPlayed,
    totalPlayTimeSeconds: restoreExistingCloud ? 0 : profile.totalPlayTimeSeconds,
  };

  const levelInfo = getLevelFromXp(mergedXp);
  const safeLevel = clampInt(levelInfo.level, 1, 500);
  const fav = getMostFavoriteGame(mergedStats);
  const cloudFav = cloudProfile?.favoriteGameId;
  const favoriteGameId =
    fav?.gameId ?? (cloudFav && GAME_MAP[cloudFav] ? cloudFav : 'none');

  // 3. Persist merged user profile (updateDoc avoids overwriting/corrupting createdAt)
  try {
    if (cloudUserSnap.exists() && cloudUserSnap.data()?.createdAt) {
      await updateDoc(userRef, {
        ...(user.email ? { email: user.email.slice(0, 200) } : {}),
        displayName,
        avatarId: safeAvatar,
        xp: mergedXp,
        level: safeLevel,
        coins: mergedCoins,
        coinsUpdatedAt: mergedCoinsUpdatedAt,
        unlockedAvatars: mergedUnlockedAvatars,
        unlockedColors: mergedUnlockedColors,
        unlockedEmojis: mergedUnlockedEmojis,
        equippedEmojis: mergedEquippedEmojis,
        accentColor: chosenAccent,
        totalGamesPlayed: mergedGamesPlayed,
        bestStreak: mergedBestStreak,
        favoriteGameId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid,
        ...(user.email ? { email: user.email.slice(0, 200) } : {}),
        displayName,
        avatarId: safeAvatar,
        xp: mergedXp,
        level: safeLevel,
        coins: mergedCoins,
        coinsUpdatedAt: mergedCoinsUpdatedAt,
        unlockedAvatars: mergedUnlockedAvatars,
        unlockedColors: mergedUnlockedColors,
        unlockedEmojis: mergedUnlockedEmojis,
        equippedEmojis: mergedEquippedEmojis,
        accentColor: chosenAccent,
        totalGamesPlayed: mergedGamesPlayed,
        bestStreak: mergedBestStreak,
        favoriteGameId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  // 4. Persist merged Public Global XP Leaderboard profile (no PII)
  try {
    if (cloudLbSnap.exists()) {
      await updateDoc(lbRef, {
        displayName,
        avatarId: safeAvatar,
        xp: mergedXp,
        level: safeLevel,
        totalGamesPlayed: mergedGamesPlayed,
        bestStreak: mergedBestStreak,
        favoriteGameId,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(lbRef, {
        uid,
        displayName,
        avatarId: safeAvatar,
        xp: mergedXp,
        level: safeLevel,
        totalGamesPlayed: mergedGamesPlayed,
        bestStreak: mergedBestStreak,
        favoriteGameId,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, lbPath);
  }

  // 5. Persist any new or improved Per-Game Personal Best scores in parallel
  let syncedScores = 0;
  const writeTasks: Promise<void>[] = [];

  for (const gameId of ALL_GAME_IDS) {
    if (!GAME_MAP[gameId]) continue;
    const entry = mergedStats[gameId];
    if (!entry || entry.highScore <= 0) continue;

    const mergedHigh = clampInt(entry.highScore, 0, 10_000_000);
    const mergedPlays = clampInt(Math.max(1, entry.gamesPlayed), 0, 1_000_000);
    const cloudInfo = cloudScoresMap.get(gameId);
    const needsCreate = !cloudInfo?.exists;
    const needsUpdate =
      cloudInfo?.exists &&
      (mergedHigh !== cloudInfo.highScore ||
        mergedPlays !== cloudInfo.gamesPlayed ||
        cloudInfo.displayName !== displayName ||
        cloudInfo.avatarId !== safeAvatar);

    if (!needsCreate && !needsUpdate) continue;

    const scoreId = `${uid}_${gameId}`;
    const scorePath = `game_scores/${scoreId}`;
    const scoreRef = doc(db, 'game_scores', scoreId);

    writeTasks.push(
      (async () => {
        try {
          if (needsCreate) {
            await setDoc(scoreRef, {
              uid,
              displayName,
              avatarId: safeAvatar,
              gameId,
              highScore: mergedHigh,
              gamesPlayed: mergedPlays,
              updatedAt: serverTimestamp(),
            });
          } else {
            await updateDoc(scoreRef, {
              displayName,
              avatarId: safeAvatar,
              highScore: mergedHigh,
              gamesPlayed: mergedPlays,
              updatedAt: serverTimestamp(),
            });
          }
          syncedScores += 1;
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, scorePath);
        }
      })()
    );
  }

  await Promise.all(writeTasks);

  return {
    syncedScores,
    pulledScores,
    totalHighScores,
    restoredExistingCloud: restoreExistingCloud,
    mergedProfile,
    mergedStats,
    mergedBestStreak,
  };
}

export async function fetchGlobalXpLeaderboard(
  maxRows = 60
): Promise<GlobalLeaderboardProfile[]> {
  const colPath = 'leaderboard_profiles';
  try {
    const q = query(
      collection(db, colPath),
      where('xp', '>=', 0),
      orderBy('xp', 'desc'),
      limit(maxRows)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as GlobalLeaderboardProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function fetchGameLeaderboard(gameId: GameId): Promise<GlobalGameScore[]> {
  const colPath = 'game_scores';
  try {
    const q = query(collection(db, colPath), where('gameId', '==', gameId), limit(60));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as GlobalGameScore);
    return items.sort((a, b) => b.highScore - a.highScore).slice(0, 25);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colPath);
  }
}

export async function fetchGlobalBestGames(): Promise<GlobalBestGameEntry[]> {
  const scoresPath = 'game_scores';
  const profilesPath = 'leaderboard_profiles';

  let scoreSnap;
  try {
    const scoreQuery = query(
      collection(db, scoresPath),
      where('highScore', '>', 0),
      orderBy('highScore', 'desc'),
      limit(400)
    );
    scoreSnap = await getDocs(scoreQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, scoresPath);
  }

  let profileSnap;
  try {
    const profileQuery = query(
      collection(db, profilesPath),
      where('xp', '>=', 0),
      orderBy('xp', 'desc'),
      limit(60)
    );
    profileSnap = await getDocs(profileQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, profilesPath);
  }

  const favVotes = new Map<GameId, number>();
  for (const docSnap of profileSnap.docs) {
    const data = docSnap.data() as Partial<GlobalLeaderboardProfile>;
    if (data.favoriteGameId && data.favoriteGameId !== 'none' && GAME_MAP[data.favoriteGameId]) {
      favVotes.set(data.favoriteGameId, (favVotes.get(data.favoriteGameId) ?? 0) + 1);
    }
  }

  const byGame = new Map<GameId, GlobalBestGameEntry>();

  for (const docSnap of scoreSnap.docs) {
    const row = docSnap.data() as Partial<GlobalGameScore>;
    if (!row.gameId || !GAME_MAP[row.gameId]) continue;
    const score = typeof row.highScore === 'number' ? row.highScore : 0;
    const plays =
      typeof row.gamesPlayed === 'number' && row.gamesPlayed > 0 ? row.gamesPlayed : 1;
    const existing = byGame.get(row.gameId);
    const safeAvatar: AvatarId =
      row.avatarId && VALID_AVATARS.has(row.avatarId) ? row.avatarId : 'fox';

    if (!existing) {
      byGame.set(row.gameId, {
        gameId: row.gameId,
        topScore: score,
        championName: row.displayName || 'Player One',
        championAvatar: safeAvatar,
        championUid: row.uid || '',
        playersCount: 1,
        totalPlays: plays,
        favoriteVotes: favVotes.get(row.gameId) ?? 0,
      });
    } else {
      existing.playersCount += 1;
      existing.totalPlays += plays;
      if (score > existing.topScore) {
        existing.topScore = score;
        existing.championName = row.displayName || 'Player One';
        existing.championAvatar = safeAvatar;
        existing.championUid = row.uid || '';
      }
    }
  }

  for (const [gid, votes] of favVotes.entries()) {
    if (!byGame.has(gid) && votes > 0) {
      byGame.set(gid, {
        gameId: gid,
        topScore: 0,
        championName: 'Community Pick',
        championAvatar: 'fox',
        championUid: '',
        playersCount: 0,
        totalPlays: 0,
        favoriteVotes: votes,
      });
    }
  }

  return Array.from(byGame.values()).sort((a, b) => {
    if (b.totalPlays !== a.totalPlays) return b.totalPlays - a.totalPlays;
    if (b.playersCount !== a.playersCount) return b.playersCount - a.playersCount;
    return b.topScore - a.topScore;
  });
}

export async function fetchCategoryTopPlayers(
  category: Exclude<GameCategory, 'All'>
): Promise<CategoryPlayerEntry[]> {
  const scoresPath = 'game_scores';
  let scoreSnap;
  try {
    const scoreQuery = query(
      collection(db, scoresPath),
      where('highScore', '>', 0),
      orderBy('highScore', 'desc'),
      limit(400)
    );
    scoreSnap = await getDocs(scoreQuery);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, scoresPath);
  }

  const byUid = new Map<string, CategoryPlayerEntry>();

  for (const docSnap of scoreSnap.docs) {
    const row = docSnap.data() as Partial<GlobalGameScore>;
    if (!row.uid || !row.gameId) continue;
    const meta = GAME_MAP[row.gameId];
    if (!meta || meta.category !== category) continue;

    const score = typeof row.highScore === 'number' ? row.highScore : 0;
    const plays =
      typeof row.gamesPlayed === 'number' && row.gamesPlayed > 0 ? row.gamesPlayed : 1;
    const safeAvatar: AvatarId =
      row.avatarId && VALID_AVATARS.has(row.avatarId) ? row.avatarId : 'fox';

    const existing = byUid.get(row.uid);
    if (!existing) {
      byUid.set(row.uid, {
        uid: row.uid,
        displayName: row.displayName || 'Player One',
        avatarId: safeAvatar,
        totalScore: score,
        gamesCount: 1,
        totalPlays: plays,
        bestGameId: row.gameId,
        bestGameScore: score,
      });
    } else {
      existing.totalScore += score;
      existing.gamesCount += 1;
      existing.totalPlays += plays;
      if (score > existing.bestGameScore) {
        existing.bestGameScore = score;
        existing.bestGameId = row.gameId;
      }
    }
  }

  return Array.from(byUid.values())
    .sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return b.bestGameScore - a.bestGameScore;
    })
    .slice(0, 50);
}

export async function deleteCloudPlayerData(user: User): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('Cannot delete cloud data while offline.');
  }

  const uid = user.uid;
  let deletedCount = 0;

  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard_profiles', uid);

  try {
    const [userSnap, lbSnap, scoresSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(lbRef),
      getDocs(query(collection(db, 'game_scores'), where('uid', '==', uid), limit(200))),
    ]);

    const tasks: Promise<void>[] = [];
    if (userSnap.exists()) {
      tasks.push(
        deleteDoc(userRef).then(() => {
          deletedCount += 1;
        })
      );
    }
    if (lbSnap.exists()) {
      tasks.push(
        deleteDoc(lbRef).then(() => {
          deletedCount += 1;
        })
      );
    }
    for (const scoreDoc of scoresSnap.docs) {
      tasks.push(
        deleteDoc(scoreDoc.ref).then(() => {
          deletedCount += 1;
        })
      );
    }

    await Promise.all(tasks);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }

  return deletedCount;
}
