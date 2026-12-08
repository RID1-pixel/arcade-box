import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { VALID_EMOJI_IDS } from '../data/emojis';
import { GAME_MAP } from '../data/games';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  AvatarId,
  DifficultyLevel,
  EmojiId,
  GameId,
  LobbyFormat,
  LobbyLiveState,
  LobbyReaction,
  LobbyTourneyLength,
  PlayerProfile,
} from '../types';

export interface OnlineLobbyRoom {
  roomId: string;
  roomName: string;
  hostUid: string;
  hostName: string;
  hostAvatar: AvatarId;
  guestUid: string;
  guestName: string;
  guestAvatar: AvatarId | '';
  passwordProtected: boolean;
  passwordHash: string;
  lobbyType: LobbyFormat;
  tourneyLength: LobbyTourneyLength;
  gameId: GameId;
  difficulty: DifficultyLevel;
  hostPicks: GameId[];
  guestPicks: GameId[];
  tourneyQueue: GameId[];
  tourneyIndex: number;
  hostWins: number;
  guestWins: number;
  hostLive: LobbyLiveState | null;
  guestLive: LobbyLiveState | null;
  hostReaction: LobbyReaction | null;
  guestReaction: LobbyReaction | null;
  hostRtcSignal: string;
  guestRtcSignal: string;
  status: 'waiting' | 'playing' | 'finished';
  hostScore: number;
  guestScore: number;
  hostFinished: boolean;
  guestFinished: boolean;
  hostReady: boolean;
  guestReady: boolean;
  matchRound: number;
}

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

const VALID_DIFFICULTIES = new Set<DifficultyLevel>(['easy', 'medium', 'difficult', 'terrible']);

function safeAvatar(id: string): AvatarId {
  return VALID_AVATARS.has(id as AvatarId) ? (id as AvatarId) : 'fox';
}

function safeGameList(raw: unknown, maxLen: number): GameId[] {
  if (!Array.isArray(raw)) return [];
  const out: GameId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && GAME_MAP[item as GameId]) {
      out.push(item as GameId);
      if (out.length >= maxLen) break;
    }
  }
  return out;
}

function safeTourneyLength(val: unknown): LobbyTourneyLength {
  return val === 7 ? 7 : val === 9 ? 9 : 5;
}

function safeLiveMap(raw: unknown): LobbyLiveState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.x !== 'number' || typeof obj.y !== 'number') return null;
  const out: LobbyLiveState = {
    x: Math.round(obj.x * 10) / 10,
    y: Math.round(obj.y * 10) / 10,
  };
  if (typeof obj.x2 === 'number') out.x2 = Math.round(obj.x2 * 10) / 10;
  if (typeof obj.y2 === 'number') out.y2 = Math.round(obj.y2 * 10) / 10;
  if (typeof obj.bx === 'number') out.bx = Math.round(obj.bx * 10) / 10;
  if (typeof obj.by === 'number') out.by = Math.round(obj.by * 10) / 10;
  if (typeof obj.p === 'number') out.p = Math.round(obj.p);
  if (typeof obj.s === 'number') out.s = Math.round(obj.s);
  if (typeof obj.t === 'number') out.t = Math.round(obj.t);
  return out;
}

function safeReaction(raw: unknown): LobbyReaction | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !VALID_EMOJI_IDS.has(obj.id as EmojiId)) return null;
  if (typeof obj.seq !== 'number' || !Number.isFinite(obj.seq)) return null;
  return {
    id: obj.id as EmojiId,
    seq: Math.max(0, Math.round(obj.seq)),
  };
}

export function sanitizeLiveState(live: LobbyLiveState): Record<string, number> {
  const clampCoord = (n: number) => Math.max(-2000, Math.min(100000, Math.round(n * 10) / 10));
  const clampStat = (n: number) => Math.max(-5000, Math.min(100000, Math.round(n)));
  const out: Record<string, number> = {
    x: clampCoord(live.x),
    y: clampCoord(live.y),
  };
  if (typeof live.x2 === 'number' && Number.isFinite(live.x2)) out.x2 = clampCoord(live.x2);
  if (typeof live.y2 === 'number' && Number.isFinite(live.y2)) out.y2 = clampCoord(live.y2);
  if (typeof live.bx === 'number' && Number.isFinite(live.bx)) out.bx = clampCoord(live.bx);
  if (typeof live.by === 'number' && Number.isFinite(live.by)) out.by = clampCoord(live.by);
  if (typeof live.p === 'number' && Number.isFinite(live.p)) {
    out.p = clampStat(live.p);
  }
  if (typeof live.s === 'number' && Number.isFinite(live.s)) {
    out.s = clampStat(live.s);
  }
  if (typeof live.t === 'number' && Number.isFinite(live.t)) {
    out.t = Math.max(0, Math.min(9999999, Math.round(live.t)));
  }
  return out;
}

export function getMajorityPickCounts(total: LobbyTourneyLength): {
  hostQuota: number;
  guestQuota: number;
} {
  return {
    hostQuota: Math.ceil(total / 2),
    guestQuota: Math.floor(total / 2),
  };
}

export function buildLobbyTourneyQueue(
  hostPicks: GameId[],
  guestPicks: GameId[],
  total: LobbyTourneyLength
): GameId[] {
  const { hostQuota, guestQuota } = getMajorityPickCounts(total);
  const h = hostPicks.slice(0, hostQuota);
  const g = guestPicks.slice(0, guestQuota);
  const merged: GameId[] = [];
  const maxPairs = Math.max(h.length, g.length);
  for (let i = 0; i < maxPairs; i++) {
    if (h[i]) merged.push(h[i]);
    if (g[i]) merged.push(g[i]);
  }
  return merged.slice(0, total);
}

export function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export async function hashLobbyPassword(roomId: string, password: string): Promise<string> {
  const input = `${roomId.trim().toUpperCase()}:${password}`;
  const bytes = new TextEncoder().encode(input);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < bytes.length; i++) {
    h1 ^= bytes[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= bytes[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `${part1}${part2}`.repeat(4).slice(0, 64);
}

function mapDocToRoom(data: Record<string, unknown>, docId?: string): OnlineLobbyRoom {
  return {
    roomId: String(data.roomId || docId || ''),
    roomName: String(data.roomName ?? 'Arcade Room'),
    hostUid: String(data.hostUid ?? ''),
    hostName: String(data.hostName ?? 'Player'),
    hostAvatar: safeAvatar(String(data.hostAvatar ?? 'fox')),
    guestUid: String(data.guestUid ?? ''),
    guestName: String(data.guestName ?? ''),
    guestAvatar: data.guestAvatar ? safeAvatar(String(data.guestAvatar)) : '',
    passwordProtected: Boolean(data.passwordProtected),
    passwordHash: String(data.passwordHash ?? ''),
    lobbyType: data.lobbyType === 'tournament' ? 'tournament' : 'single',
    tourneyLength: safeTourneyLength(data.tourneyLength),
    gameId: String(data.gameId ?? 'brickbreaker') as GameId,
    difficulty: String(data.difficulty ?? 'medium') as DifficultyLevel,
    hostPicks: safeGameList(data.hostPicks, 5),
    guestPicks: safeGameList(data.guestPicks, 4),
    tourneyQueue: safeGameList(data.tourneyQueue, 9),
    tourneyIndex: Math.max(0, Math.min(8, Number(data.tourneyIndex ?? 0))),
    hostWins: Math.max(0, Number(data.hostWins ?? 0)),
    guestWins: Math.max(0, Number(data.guestWins ?? 0)),
    hostLive: safeLiveMap(data.hostLive),
    guestLive: safeLiveMap(data.guestLive),
    hostReaction: safeReaction(data.hostReaction),
    guestReaction: safeReaction(data.guestReaction),
    hostRtcSignal: typeof data.hostRtcSignal === 'string' ? data.hostRtcSignal : '',
    guestRtcSignal: typeof data.guestRtcSignal === 'string' ? data.guestRtcSignal : '',
    status: (data.status as OnlineLobbyRoom['status']) ?? 'waiting',
    hostScore: Number(data.hostScore ?? 0),
    guestScore: Number(data.guestScore ?? 0),
    hostFinished: Boolean(data.hostFinished),
    guestFinished: Boolean(data.guestFinished),
    hostReady: Boolean(data.hostReady),
    guestReady: Boolean(data.guestReady),
    matchRound: Number(data.matchRound ?? 1),
  };
}

function getUpdatedAtMs(raw: unknown): number {
  if (raw instanceof Timestamp) return raw.toMillis();
  if (
    raw &&
    typeof raw === 'object' &&
    'toMillis' in raw &&
    typeof (raw as { toMillis: unknown }).toMillis === 'function'
  ) {
    return (raw as { toMillis: () => number }).toMillis();
  }
  return 0;
}

function isFirestorePermissionError(err: unknown): boolean {
  const code = (err as { code?: string })?.code ?? '';
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    code === 'permission-denied' ||
    code === 'unauthenticated' ||
    msg.includes('permission') ||
    msg.includes('insufficient') ||
    msg.includes('unauthenticated')
  );
}

async function ensureOnlineToken(user?: User | null, forceRefresh = false): Promise<User> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error('You are currently offline. Reconnect or use Wi-Fi Hotspot mode.');
  }
  const target = user ?? auth.currentUser;
  if (!target) {
    throw new Error('Sign in with Google first to use Online Lobby.');
  }

  try {
    await target.getIdToken(forceRefresh);
  } catch (err) {
    if (!forceRefresh) {
      try {
        await target.getIdToken(true);
      } catch {
        throw new Error('Your Google sign-in session expired. Tap "Sign In Again" to reconnect.');
      }
    } else {
      throw new Error(
        err instanceof Error && err.message.toLowerCase().includes('network')
          ? 'Unable to verify Google session while offline.'
          : 'Your Google sign-in session expired. Tap "Sign In Again" to reconnect.'
      );
    }
  }

  if (target.emailVerified === false) {
    try {
      await target.reload();
      await target.getIdToken(true);
    } catch {
      // Check final state below
    }
    if (target.emailVerified === false) {
      throw new Error(
        'Your Google account email is not verified. Sign in with a verified Google account or use Wi-Fi Hotspot mode.'
      );
    }
  }

  return target;
}

async function withOnlineAuthRetry<T>(
  operationType: OperationType,
  path: string,
  fn: (user: User) => Promise<T>,
  preferredUser?: User | null,
  passthroughMessages?: Set<string>
): Promise<T> {
  const firstUser = await ensureOnlineToken(preferredUser, false);
  try {
    return await fn(firstUser);
  } catch (err) {
    if (err instanceof Error && passthroughMessages?.has(err.message)) {
      throw err;
    }
    if (isFirestorePermissionError(err)) {
      try {
        const refreshedUser = await ensureOnlineToken(auth.currentUser ?? firstUser, true);
        return await fn(refreshedUser);
      } catch (retryErr) {
        if (retryErr instanceof Error && passthroughMessages?.has(retryErr.message)) {
          throw retryErr;
        }
        handleFirestoreError(retryErr, operationType, path);
      }
    }
    handleFirestoreError(err, operationType, path);
  }
}

export function subscribeOnlineLobbyRooms(
  onRooms: (rooms: OnlineLobbyRoom[]) => void,
  onError: (msg: string) => void
): Unsubscribe {
  let cancelled = false;
  let activeUnsub: Unsubscribe | null = null;
  let retried = false;

  const q = query(
    collection(db, 'lobby_rooms'),
    where('status', '==', 'waiting'),
    limit(100)
  );

  const startListener = async (forceRefresh: boolean) => {
    try {
      await ensureOnlineToken(auth.currentUser, forceRefresh);
    } catch (tokenErr) {
      if (!cancelled) {
        onError(
          tokenErr instanceof Error
            ? tokenErr.message
            : 'Your Google sign-in session expired. Tap "Sign In Again" to reconnect.'
        );
      }
      return;
    }

    if (cancelled) return;
    activeUnsub?.();
    activeUnsub = onSnapshot(
      q,
      (snap) => {
        if (cancelled) return;
        const list = snap.docs
          .map((d) => ({
            room: mapDocToRoom(d.data() as Record<string, unknown>, d.id),
            updatedAtMs: getUpdatedAtMs(d.data()?.updatedAt),
          }))
          .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
          .map((entry) => entry.room);
        onRooms(list);
      },
      (err) => {
        if (cancelled) return;
        if (!retried && isFirestorePermissionError(err) && auth.currentUser) {
          retried = true;
          activeUnsub?.();
          activeUnsub = null;
          void startListener(true);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.LIST, 'lobby_rooms');
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped.message : 'Unable to load lobby rooms.');
        }
      }
    );
  };

  void startListener(false);

  return () => {
    cancelled = true;
    activeUnsub?.();
    activeUnsub = null;
  };
}

export async function lookupOnlineLobbyRoom(roomCodeRaw: string): Promise<OnlineLobbyRoom | null> {
  const code = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4 || code.length > 16) {
    throw new Error('Enter a valid 6-character Room Code.');
  }
  const ref = doc(db, 'lobby_rooms', code);
  return withOnlineAuthRetry(OperationType.GET, `lobby_rooms/${code}`, async () => {
    let snap;
    try {
      snap = await getDocFromServer(ref);
    } catch (serverErr) {
      if (isFirestorePermissionError(serverErr)) throw serverErr;
      snap = await getDoc(ref);
    }
    if (!snap.exists()) return null;
    return mapDocToRoom(snap.data() as Record<string, unknown>, snap.id);
  });
}

export function subscribeOnlineLobbyRoom(
  roomId: string,
  onRoom: (room: OnlineLobbyRoom | null, meta?: { fromCache: boolean }) => void,
  onError: (msg: string) => void
): Unsubscribe {
  let cancelled = false;
  let activeUnsub: Unsubscribe | null = null;
  let retried = false;
  const ref = doc(db, 'lobby_rooms', roomId);

  const startListener = async (forceRefresh: boolean) => {
    try {
      await ensureOnlineToken(auth.currentUser, forceRefresh);
    } catch (tokenErr) {
      if (!cancelled) {
        onError(tokenErr instanceof Error ? tokenErr.message : 'Lost connection to lobby room.');
      }
      return;
    }

    if (cancelled) return;
    activeUnsub?.();
    activeUnsub = onSnapshot(
      ref,
      (snap) => {
        if (cancelled) return;
        if (!snap.exists()) {
          onRoom(null, { fromCache: snap.metadata.fromCache });
          return;
        }
        onRoom(mapDocToRoom(snap.data() as Record<string, unknown>, snap.id), {
          fromCache: snap.metadata.fromCache,
        });
      },
      (err) => {
        if (cancelled) return;
        if (!retried && isFirestorePermissionError(err) && auth.currentUser) {
          retried = true;
          activeUnsub?.();
          activeUnsub = null;
          void startListener(true);
          return;
        }
        try {
          handleFirestoreError(err, OperationType.GET, `lobby_rooms/${roomId}`);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped.message : 'Lost connection to lobby room.');
        }
      }
    );
  };

  void startListener(false);

  return () => {
    cancelled = true;
    activeUnsub?.();
    activeUnsub = null;
  };
}

export async function createOnlineLobbyRoom(params: {
  user: User;
  profile: PlayerProfile;
  roomName: string;
  password: string;
  lobbyType: LobbyFormat;
  tourneyLength: LobbyTourneyLength;
  gameId: GameId;
  hostPicks: GameId[];
  difficulty: DifficultyLevel;
}): Promise<OnlineLobbyRoom> {
  const roomId = generateRoomCode();
  const cleanName =
    params.roomName.trim().slice(0, 28) ||
    `${params.profile.name.trim() || 'Player'}'s Room`.slice(0, 28) ||
    'Arcade Room';
  const passwordProtected = params.password.trim().length > 0;
  const passwordHash = passwordProtected
    ? await hashLobbyPassword(roomId, params.password.trim())
    : '';
  const hostAvatar = safeAvatar(params.profile.avatarId);
  const tourneyLength = safeTourneyLength(params.tourneyLength);
  const { hostQuota } = getMajorityPickCounts(tourneyLength);
  const cleanHostPicks = params.hostPicks.filter((id) => Boolean(GAME_MAP[id])).slice(0, hostQuota);
  const fallbackGame: GameId = GAME_MAP[params.gameId] ? params.gameId : 'brickbreaker';
  const primaryGame: GameId =
    params.lobbyType === 'tournament' && cleanHostPicks[0] ? cleanHostPicks[0] : fallbackGame;
  const safeDifficulty: DifficultyLevel = VALID_DIFFICULTIES.has(params.difficulty)
    ? params.difficulty
    : 'medium';

  return withOnlineAuthRetry(
    OperationType.CREATE,
    `lobby_rooms/${roomId}`,
    async (activeUser) => {
      const hostName =
        (params.profile.name.trim() || activeUser.displayName?.trim() || 'Player').slice(0, 24) ||
        'Player';
      const payload = {
        roomId,
        roomName: cleanName,
        hostUid: activeUser.uid,
        hostName,
        hostAvatar,
        guestUid: '',
        guestName: '',
        guestAvatar: '',
        passwordProtected,
        passwordHash,
        lobbyType: params.lobbyType,
        tourneyLength,
        gameId: primaryGame,
        difficulty: safeDifficulty,
        hostPicks: cleanHostPicks,
        guestPicks: [] as GameId[],
        tourneyQueue: [] as GameId[],
        tourneyIndex: 0,
        hostWins: 0,
        guestWins: 0,
        hostLive: null as LobbyLiveState | null,
        guestLive: null as LobbyLiveState | null,
        hostReaction: null as LobbyReaction | null,
        guestReaction: null as LobbyReaction | null,
        hostRtcSignal: '',
        guestRtcSignal: '',
        status: 'waiting' as const,
        hostScore: 0,
        guestScore: 0,
        hostFinished: false,
        guestFinished: false,
        hostReady: true,
        guestReady: false,
        matchRound: 1,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'lobby_rooms', roomId), payload);

      return {
        ...payload,
        guestAvatar: '',
      };
    },
    params.user
  );
}

const JOIN_PASSTHROUGH_ERRORS = new Set([
  'This room was closed or does not exist.',
  'This room is already full.',
  'Match is already in progress in this room.',
  'Incorrect room password.',
  'You created this room on this Google account. Use a different Google account on the Challenger device, or switch to Wi-Fi Hotspot mode.',
]);

export async function joinOnlineLobbyRoom(params: {
  user: User;
  profile: PlayerProfile;
  room: OnlineLobbyRoom;
  passwordAttempt: string;
  allowHostRejoin?: boolean;
}): Promise<OnlineLobbyRoom> {
  const { profile, room, passwordAttempt, allowHostRejoin = false } = params;
  const roomId = room.roomId.trim().toUpperCase();
  if (!roomId) {
    throw new Error('Invalid room ID.');
  }

  const guestAvatar = safeAvatar(profile.avatarId);
  const attemptHash = await hashLobbyPassword(roomId, passwordAttempt.trim());
  const ref = doc(db, 'lobby_rooms', roomId);

  const SAME_ACCOUNT_ERROR =
    'You created this room on this Google account. Use a different Google account on the Challenger device, or switch to Wi-Fi Hotspot mode.';

  return withOnlineAuthRetry(
    OperationType.UPDATE,
    `lobby_rooms/${roomId}`,
    async (user) => {
      const guestName =
        (profile.name.trim() || user.displayName?.trim() || 'Player').slice(0, 24) || 'Player';
      return runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          throw new Error('This room was closed or does not exist.');
        }
        const fresh = mapDocToRoom(snap.data() as Record<string, unknown>, snap.id);

        if (fresh.hostUid === user.uid) {
          if (allowHostRejoin) return fresh;
          throw new Error(SAME_ACCOUNT_ERROR);
        }
        if (fresh.guestUid === user.uid) {
          return fresh;
        }
        if (fresh.guestUid && fresh.guestUid !== user.uid) {
          throw new Error('This room is already full.');
        }
        if (fresh.status !== 'waiting') {
          throw new Error('Match is already in progress in this room.');
        }
        if (fresh.passwordProtected && attemptHash !== fresh.passwordHash) {
          throw new Error('Incorrect room password.');
        }

        tx.update(ref, {
          guestUid: user.uid,
          guestName,
          guestAvatar,
          guestReady: true,
          guestPicks: [],
          updatedAt: serverTimestamp(),
        });

        return {
          ...fresh,
          guestUid: user.uid,
          guestName,
          guestAvatar,
          guestReady: true,
          guestPicks: [] as GameId[],
        };
      });
    },
    params.user,
    JOIN_PASSTHROUGH_ERRORS
  );
}

export async function updateOnlineLobbyConfig(params: {
  roomId: string;
  lobbyType?: LobbyFormat;
  tourneyLength?: LobbyTourneyLength;
  gameId: GameId;
  difficulty: DifficultyLevel;
  hostPicks?: GameId[];
  guestPicks?: GameId[];
}): Promise<void> {
  const payload: Record<string, unknown> = {
    gameId: params.gameId,
    difficulty: params.difficulty,
    updatedAt: serverTimestamp(),
  };
  if (params.lobbyType !== undefined) payload.lobbyType = params.lobbyType;
  if (params.tourneyLength !== undefined) payload.tourneyLength = params.tourneyLength;
  if (params.hostPicks !== undefined) payload.hostPicks = params.hostPicks;
  if (params.guestPicks !== undefined) payload.guestPicks = params.guestPicks;

  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${params.roomId}`, async () => {
    await updateDoc(doc(db, 'lobby_rooms', params.roomId), payload);
  });
}

export async function submitOnlineGuestPicks(params: {
  roomId: string;
  guestPicks: GameId[];
  guestReady?: boolean;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    guestPicks: params.guestPicks,
    updatedAt: serverTimestamp(),
  };
  if (params.guestReady !== undefined) {
    payload.guestReady = params.guestReady;
  }
  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${params.roomId}`, async () => {
    await updateDoc(doc(db, 'lobby_rooms', params.roomId), payload);
  });
}

export async function setOnlineLobbyReady(params: {
  roomId: string;
  role: 'host' | 'guest';
  ready: boolean;
}): Promise<void> {
  const key = params.role === 'host' ? 'hostReady' : 'guestReady';
  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${params.roomId}`, async () => {
    await updateDoc(doc(db, 'lobby_rooms', params.roomId), {
      [key]: params.ready,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function startOnlineLobbyMatch(params: {
  roomId: string;
  gameId: GameId;
  hostPicks?: GameId[];
  guestPicks?: GameId[];
  tourneyQueue?: GameId[];
  tourneyIndex?: number;
  hostWins?: number;
  guestWins?: number;
  matchRound?: number;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    status: 'playing',
    gameId: params.gameId,
    hostScore: 0,
    guestScore: 0,
    hostFinished: false,
    guestFinished: false,
    hostLive: null,
    guestLive: null,
    hostReaction: null,
    guestReaction: null,
    updatedAt: serverTimestamp(),
  };
  if (params.hostPicks !== undefined) payload.hostPicks = params.hostPicks;
  if (params.guestPicks !== undefined) payload.guestPicks = params.guestPicks;
  if (params.tourneyQueue !== undefined) payload.tourneyQueue = params.tourneyQueue;
  if (params.tourneyIndex !== undefined) payload.tourneyIndex = params.tourneyIndex;
  if (params.hostWins !== undefined) payload.hostWins = params.hostWins;
  if (params.guestWins !== undefined) payload.guestWins = params.guestWins;
  if (params.matchRound !== undefined) payload.matchRound = params.matchRound;

  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${params.roomId}`, async () => {
    await updateDoc(doc(db, 'lobby_rooms', params.roomId), payload);
  });
}

export async function reportOnlineMatchScore(params: {
  roomId: string;
  role: 'host' | 'guest';
  score: number;
  finished: boolean;
  opponentFinished: boolean;
}): Promise<void> {
  const scoreKey = params.role === 'host' ? 'hostScore' : 'guestScore';
  const finKey = params.role === 'host' ? 'hostFinished' : 'guestFinished';
  const oppFinKey = params.role === 'host' ? 'guestFinished' : 'hostFinished';
  const safeScore = Math.max(0, Math.min(10000000, Math.round(params.score)));
  const ref = doc(db, 'lobby_rooms', params.roomId);

  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${params.roomId}`, async () => {
    const payload: Record<string, unknown> = {
      [scoreKey]: safeScore,
      [finKey]: Boolean(params.finished),
      updatedAt: serverTimestamp(),
    };
    if (params.finished && params.opponentFinished) {
      payload.status = 'finished';
    }
    try {
      await updateDoc(ref, payload);
    } catch (err) {
      if (params.finished && payload.status === 'finished') {
        // Fallback: ensure our finished flag & score still land even if status already transitioned
        const retryPayload: Record<string, unknown> = {
          [scoreKey]: safeScore,
          [finKey]: true,
          updatedAt: serverTimestamp(),
        };
        await updateDoc(ref, retryPayload);
        return;
      }
      throw err;
    }
  });
}

export async function reconcileOnlineLobbyFinish(roomId: string): Promise<void> {
  try {
    await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${roomId}`, async () => {
      await updateDoc(doc(db, 'lobby_rooms', roomId), {
        status: 'finished',
        updatedAt: serverTimestamp(),
      });
    });
  } catch {
    // Non-fatal fallback
  }
}

const liveInFlightByRoom = new Map<string, boolean>();
const queuedLiveByRoom = new Map<string, { role: 'host' | 'guest'; live: LobbyLiveState }>();

export async function reportOnlineLiveState(params: {
  roomId: string;
  role: 'host' | 'guest';
  live: LobbyLiveState;
}): Promise<void> {
  const key = `${params.roomId}_${params.role}`;
  if (liveInFlightByRoom.get(key)) {
    queuedLiveByRoom.set(key, { role: params.role, live: params.live });
    return;
  }

  liveInFlightByRoom.set(key, true);
  let nextPayload: { role: 'host' | 'guest'; live: LobbyLiveState } | undefined = {
    role: params.role,
    live: params.live,
  };

  try {
    while (nextPayload) {
      const liveKey = nextPayload.role === 'host' ? 'hostLive' : 'guestLive';
      const sanitized = sanitizeLiveState(nextPayload.live);
      nextPayload = undefined;
      try {
        await updateDoc(doc(db, 'lobby_rooms', params.roomId), {
          [liveKey]: sanitized,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal high-frequency live telemetry sync
      }
      const queued = queuedLiveByRoom.get(key);
      if (queued) {
        queuedLiveByRoom.delete(key);
        nextPayload = queued;
      }
    }
  } finally {
    liveInFlightByRoom.delete(key);
    queuedLiveByRoom.delete(key);
  }
}

export async function advanceOnlineTourneyRound(params: {
  roomId: string;
  nextIndex: number;
  nextGameId: GameId;
  hostWins: number;
  guestWins: number;
  nextMatchRound: number;
}): Promise<void> {
  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${params.roomId}`, async () => {
    await updateDoc(doc(db, 'lobby_rooms', params.roomId), {
      status: 'playing',
      gameId: params.nextGameId,
      tourneyIndex: params.nextIndex,
      hostWins: params.hostWins,
      guestWins: params.guestWins,
      hostScore: 0,
      guestScore: 0,
      hostFinished: false,
      guestFinished: false,
      hostLive: null,
      guestLive: null,
      hostReaction: null,
      guestReaction: null,
      matchRound: params.nextMatchRound,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function resetOnlineLobbyRoom(params: {
  roomId: string;
  nextRound: number;
}): Promise<void> {
  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${params.roomId}`, async () => {
    await updateDoc(doc(db, 'lobby_rooms', params.roomId), {
      status: 'waiting',
      hostScore: 0,
      guestScore: 0,
      hostFinished: false,
      guestFinished: false,
      guestReady: false,
      tourneyIndex: 0,
      hostWins: 0,
      guestWins: 0,
      tourneyQueue: [],
      hostLive: null,
      guestLive: null,
      hostReaction: null,
      guestReaction: null,
      matchRound: params.nextRound,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function kickOnlineGuest(roomId: string): Promise<void> {
  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${roomId}`, async () => {
    await updateDoc(doc(db, 'lobby_rooms', roomId), {
      guestUid: '',
      guestName: '',
      guestAvatar: '',
      guestReady: false,
      guestPicks: [],
      guestLive: null,
      hostLive: null,
      status: 'waiting',
      hostScore: 0,
      guestScore: 0,
      hostFinished: false,
      guestFinished: false,
      tourneyIndex: 0,
      hostWins: 0,
      guestWins: 0,
      tourneyQueue: [],
      updatedAt: serverTimestamp(),
    });
  });
}

export async function leaveOnlineLobbyRoom(params: {
  roomId: string;
  role: 'host' | 'guest';
}): Promise<void> {
  const opType = params.role === 'host' ? OperationType.DELETE : OperationType.UPDATE;
  await withOnlineAuthRetry(opType, `lobby_rooms/${params.roomId}`, async () => {
    if (params.role === 'host') {
      await deleteDoc(doc(db, 'lobby_rooms', params.roomId));
    } else {
      await updateDoc(doc(db, 'lobby_rooms', params.roomId), {
        guestUid: '',
        guestName: '',
        guestAvatar: '',
        guestReady: false,
        guestPicks: [],
        guestLive: null,
        hostLive: null,
        status: 'waiting',
        hostScore: 0,
        guestScore: 0,
        hostFinished: false,
        guestFinished: false,
        tourneyIndex: 0,
        hostWins: 0,
        guestWins: 0,
        tourneyQueue: [],
        updatedAt: serverTimestamp(),
      });
    }
  });
}

export async function sendOnlineLobbyReaction(params: {
  roomId: string;
  role: 'host' | 'guest';
  emojiId: EmojiId;
  seq: number;
}): Promise<void> {
  if (!VALID_EMOJI_IDS.has(params.emojiId)) return;
  const key = params.role === 'host' ? 'hostReaction' : 'guestReaction';
  await withOnlineAuthRetry(OperationType.UPDATE, `lobby_rooms/${params.roomId}`, async () => {
    await updateDoc(doc(db, 'lobby_rooms', params.roomId), {
      [key]: {
        id: params.emojiId,
        seq: Math.max(1, Math.round(params.seq)),
      },
      updatedAt: serverTimestamp(),
    });
  });
}

export async function updateOnlineRtcSignal(params: {
  roomId: string;
  role: 'host' | 'guest';
  signal: string;
}): Promise<void> {
  const key = params.role === 'host' ? 'hostRtcSignal' : 'guestRtcSignal';
  const safeSignal = params.signal.slice(0, 3200);
  try {
    await updateDoc(doc(db, 'lobby_rooms', params.roomId), {
      [key]: safeSignal,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal P2P side-channel enhancement
  }
}

