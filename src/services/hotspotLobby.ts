import { VALID_EMOJI_IDS } from '../data/emojis';
import { GAME_MAP, GAMES } from '../data/games';
import {
  AvatarId,
  DifficultyLevel,
  EmojiId,
  GameId,
  LobbyFormat,
  LobbyLiveState,
  LobbyReaction,
  LobbyTourneyLength,
} from '../types';
import {
  buildLobbyTourneyQueue,
  getMajorityPickCounts,
  hashLobbyPassword,
} from './lobby';

export interface HotspotRoomState {
  roomId: string;
  roomName: string;
  hostName: string;
  hostAvatar: AvatarId;
  guestName: string;
  guestAvatar: AvatarId | '';
  passwordProtected: boolean;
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
  status: 'waiting' | 'playing' | 'finished';
  hostScore: number;
  guestScore: number;
  hostFinished: boolean;
  guestFinished: boolean;
  hostReady: boolean;
  guestReady: boolean;
  matchRound: number;
  hostIp: string;
}

export interface DiscoveredLanRoom {
  roomId: string;
  roomName: string;
  hostName: string;
  hostAvatar: AvatarId;
  locked: boolean;
  lobbyType: LobbyFormat;
  tourneyLength: LobbyTourneyLength;
  gameId: GameId;
  difficulty: DifficultyLevel;
  hostIp: string;
  createdAt: number;
}

export type HotspotConnectionPhase =
  | 'idle'
  | 'hosting_waiting'
  | 'joining_awaiting_host'
  | 'connected'
  | 'error';

export interface HotspotSnapshot {
  phase: HotspotConnectionPhase;
  role: 'host' | 'guest' | null;
  room: HotspotRoomState | null;
  primaryIp: string;
  localIps: string[];
  clientIp: string;
  serverPort: number;
  connectedServerHost: string;
  joinUrl: string;
  discoveredRooms: DiscoveredLanRoom[];
  opponentLiveFrame: string | null;
  error: string | null;
  pairingNote: string | null;
  wsState: 'disconnected' | 'connecting' | 'open';
}

export class HotspotPasswordRequiredError extends Error {
  roomId: string;
  roomName: string;
  targetHost: string;

  constructor(roomId: string, roomName: string, targetHost: string) {
    super('Room password required.');
    this.roomId = roomId;
    this.roomName = roomName;
    this.targetHost = targetHost;
  }
}

export function generateHotspotRoomCode(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function normalizeTargetHost(rawInput: string): {
  host: string;
  port: number;
  hostWithPort: string;
  httpBase: string;
  wsUrl: string;
} {
  let clean = rawInput.trim();
  clean = clean.replace(/^https?:\/\//i, '').replace(/^wss?:\/\//i, '');
  clean = clean.split('/')[0].split('?')[0].trim();

  const currentPort =
    typeof window !== 'undefined' && window.location.port
      ? Number(window.location.port)
      : 3000;
  const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';

  if (!clean && typeof window !== 'undefined') {
    clean = window.location.host;
  }

  let host = clean;
  let port = currentPort || 3000;

  if (clean.includes(':')) {
    const parts = clean.split(':');
    host = parts[0].trim();
    const parsedPort = Number(parts[1]);
    if (Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535) {
      port = parsedPort;
    }
  } else if (typeof window !== 'undefined' && host === window.location.hostname) {
    port = window.location.port ? Number(window.location.port) : isHttps ? 443 : 3000;
  } else {
    port = 3000;
  }

  const sameOriginAsPage =
    typeof window !== 'undefined' &&
    host === window.location.hostname &&
    ((isHttps && port === 443) || (!isHttps && port === 80) || String(port) === window.location.port);

  const hostWithPort =
    sameOriginAsPage && typeof window !== 'undefined'
      ? window.location.host
      : port === 80 || port === 443
        ? host
        : `${host}:${port}`;

  const httpProto = sameOriginAsPage && isHttps ? 'https' : 'http';
  const wsProto = sameOriginAsPage && isHttps ? 'wss' : 'ws';

  return {
    host,
    port,
    hostWithPort,
    httpBase: `${httpProto}://${hostWithPort}`,
    wsUrl: `${wsProto}://${hostWithPort}/ws/hotspot`,
  };
}

function sanitizeLiveOut(live: LobbyLiveState): LobbyLiveState {
  const clampCoord = (n: number) => Math.max(-2000, Math.min(100000, Math.round(n * 10) / 10));
  const clampStat = (n: number) => Math.max(-5000, Math.min(100000, Math.round(n)));
  const out: LobbyLiveState = {
    x: clampCoord(live.x),
    y: clampCoord(live.y),
  };
  if (typeof live.x2 === 'number' && Number.isFinite(live.x2)) out.x2 = clampCoord(live.x2);
  if (typeof live.y2 === 'number' && Number.isFinite(live.y2)) out.y2 = clampCoord(live.y2);
  if (typeof live.bx === 'number' && Number.isFinite(live.bx)) out.bx = clampCoord(live.bx);
  if (typeof live.by === 'number' && Number.isFinite(live.by)) out.by = clampCoord(live.by);
  if (typeof live.p === 'number' && Number.isFinite(live.p)) out.p = clampStat(live.p);
  if (typeof live.s === 'number' && Number.isFinite(live.s)) out.s = clampStat(live.s);
  if (typeof live.t === 'number' && Number.isFinite(live.t)) {
    out.t = Math.max(0, Math.min(9999999, Math.round(live.t)));
  }
  return out;
}

function mapServerRoom(raw: Record<string, unknown>): HotspotRoomState {
  const gameIdRaw = String(raw.gameId ?? 'brickbreaker') as GameId;
  return {
    roomId: String(raw.roomId ?? ''),
    roomName: String(raw.roomName ?? 'Hotspot Arena'),
    hostName: String(raw.hostName ?? 'Player'),
    hostAvatar: (String(raw.hostAvatar ?? 'fox') as AvatarId) || 'fox',
    guestName: String(raw.guestName ?? ''),
    guestAvatar: raw.guestAvatar ? (String(raw.guestAvatar) as AvatarId) : '',
    passwordProtected: Boolean(raw.passwordProtected),
    lobbyType: raw.lobbyType === 'tournament' ? 'tournament' : 'single',
    tourneyLength: raw.tourneyLength === 7 ? 7 : raw.tourneyLength === 9 ? 9 : 5,
    gameId: GAME_MAP[gameIdRaw] ? gameIdRaw : 'brickbreaker',
    difficulty:
      raw.difficulty === 'easy' ||
      raw.difficulty === 'difficult' ||
      raw.difficulty === 'terrible'
        ? raw.difficulty
        : 'medium',
    hostPicks: Array.isArray(raw.hostPicks) ? (raw.hostPicks as GameId[]) : [],
    guestPicks: Array.isArray(raw.guestPicks) ? (raw.guestPicks as GameId[]) : [],
    tourneyQueue: Array.isArray(raw.tourneyQueue) ? (raw.tourneyQueue as GameId[]) : [],
    tourneyIndex: Number(raw.tourneyIndex ?? 0),
    hostWins: Number(raw.hostWins ?? 0),
    guestWins: Number(raw.guestWins ?? 0),
    hostLive: (raw.hostLive as LobbyLiveState | null) ?? null,
    guestLive: (raw.guestLive as LobbyLiveState | null) ?? null,
    hostReaction: (raw.hostReaction as LobbyReaction | null) ?? null,
    guestReaction: (raw.guestReaction as LobbyReaction | null) ?? null,
    status:
      raw.status === 'playing' || raw.status === 'finished' ? raw.status : 'waiting',
    hostScore: Number(raw.hostScore ?? 0),
    guestScore: Number(raw.guestScore ?? 0),
    hostFinished: Boolean(raw.hostFinished),
    guestFinished: Boolean(raw.guestFinished),
    hostReady: Boolean(raw.hostReady),
    guestReady: Boolean(raw.guestReady),
    matchRound: Math.max(1, Number(raw.matchRound ?? 1)),
    hostIp: String(raw.hostIp ?? ''),
  };
}

function mapDiscoveredRooms(rawList: unknown): DiscoveredLanRoom[] {
  if (!Array.isArray(rawList)) return [];
  const out: DiscoveredLanRoom[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.roomId !== 'string') continue;
    const gid = String(r.gameId ?? 'brickbreaker') as GameId;
    out.push({
      roomId: r.roomId,
      roomName: String(r.roomName ?? 'Hotspot Arena'),
      hostName: String(r.hostName ?? 'Player'),
      hostAvatar: (String(r.hostAvatar ?? 'fox') as AvatarId) || 'fox',
      locked: Boolean(r.passwordProtected),
      lobbyType: r.lobbyType === 'tournament' ? 'tournament' : 'single',
      tourneyLength: r.tourneyLength === 7 ? 7 : r.tourneyLength === 9 ? 9 : 5,
      gameId: GAME_MAP[gid] ? gid : 'brickbreaker',
      difficulty:
        r.difficulty === 'easy' ||
        r.difficulty === 'difficult' ||
        r.difficulty === 'terrible'
          ? r.difficulty
          : 'medium',
      hostIp: String(r.hostIp ?? ''),
      createdAt: Number(r.createdAt ?? Date.now()),
    });
  }
  return out;
}

class HotspotLobbyManager {
  private listeners = new Set<(snap: HotspotSnapshot) => void>();
  private ws: WebSocket | null = null;
  private browseWs: WebSocket | null = null;
  private reactionSeq = 0;

  private state: HotspotSnapshot = {
    phase: 'idle',
    role: null,
    room: null,
    primaryIp: '',
    localIps: [],
    clientIp: '',
    serverPort: 3000,
    connectedServerHost: '',
    joinUrl: '',
    discoveredRooms: [],
    opponentLiveFrame: null,
    error: null,
    pairingNote: null,
    wsState: 'disconnected',
  };

  private emit() {
    const snap: HotspotSnapshot = {
      ...this.state,
      localIps: [...this.state.localIps],
      discoveredRooms: [...this.state.discoveredRooms],
      room: this.state.room
        ? {
            ...this.state.room,
            hostPicks: [...this.state.room.hostPicks],
            guestPicks: [...this.state.room.guestPicks],
            tourneyQueue: [...this.state.room.tourneyQueue],
          }
        : null,
    };
    this.listeners.forEach((fn) => fn(snap));
  }

  subscribe(fn: (snap: HotspotSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => {
      this.listeners.delete(fn);
    };
  }

  getSnapshot(): HotspotSnapshot {
    return {
      ...this.state,
      localIps: [...this.state.localIps],
      discoveredRooms: [...this.state.discoveredRooms],
    };
  }

  private async fetchNetworkInfo(targetHostOrIp?: string): Promise<{
    primaryIp: string;
    ips: string[];
    clientIp: string;
    port: number;
    rooms: DiscoveredLanRoom[];
    target: ReturnType<typeof normalizeTargetHost>;
  }> {
    const target = normalizeTargetHost(targetHostOrIp ?? '');
    const controller = new AbortController();
    const tid = window.setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(`${target.httpBase}/api/network-info`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        primaryIp?: string;
        ips?: string[];
        clientIp?: string;
        port?: number;
        rooms?: unknown[];
      };
      const ips = Array.isArray(data.ips)
        ? data.ips.filter((v): v is string => typeof v === 'string' && v.length > 0)
        : [];
      const pageHost = typeof window !== 'undefined' ? window.location.hostname : '';
      const isPageIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(pageHost) && pageHost !== '127.0.0.1';
      if (isPageIpv4 && !ips.includes(pageHost)) {
        ips.unshift(pageHost);
      }
      const primaryIp =
        (isPageIpv4 ? pageHost : '') || data.primaryIp || ips[0] || target.host || '127.0.0.1';
      if (primaryIp && !ips.includes(primaryIp)) {
        ips.unshift(primaryIp);
      }
      return {
        primaryIp,
        ips,
        clientIp: typeof data.clientIp === 'string' ? data.clientIp : '',
        port: Number(data.port || target.port || 3000),
        rooms: mapDiscoveredRooms(data.rooms),
        target,
      };
    } finally {
      window.clearTimeout(tid);
    }
  }

  async refreshNetworkDiscovery(targetHostOrIp?: string): Promise<void> {
    try {
      const info = await this.fetchNetworkInfo(targetHostOrIp);
      const joinUrl =
        info.primaryIp && info.primaryIp !== '127.0.0.1'
          ? `http://${info.primaryIp}:${info.port}`
          : typeof window !== 'undefined'
            ? window.location.origin
            : '';
      this.state = {
        ...this.state,
        primaryIp: info.primaryIp,
        localIps: info.ips,
        clientIp: info.clientIp,
        serverPort: info.port,
        joinUrl,
        discoveredRooms: info.rooms,
      };
      this.emit();
      this.ensureBrowseSocket(info.target.wsUrl);
    } catch {
      // Keep fallback local hostname if server /api/network-info is unreachable
      const fallbackHost =
        typeof window !== 'undefined' ? window.location.hostname || '127.0.0.1' : '127.0.0.1';
      const fallbackPort =
        typeof window !== 'undefined' && window.location.port
          ? Number(window.location.port)
          : 3000;
      this.state = {
        ...this.state,
        primaryIp: this.state.primaryIp || fallbackHost,
        localIps: this.state.localIps.length > 0 ? this.state.localIps : [fallbackHost],
        serverPort: fallbackPort,
      };
      this.emit();
    }
  }

  private ensureBrowseSocket(wsUrl: string) {
    if (typeof WebSocket === 'undefined') return;
    if (
      this.browseWs &&
      (this.browseWs.readyState === WebSocket.OPEN ||
        this.browseWs.readyState === WebSocket.CONNECTING) &&
      this.browseWs.url === wsUrl
    ) {
      if (this.browseWs.readyState === WebSocket.OPEN) {
        try {
          this.browseWs.send(JSON.stringify({ type: 'list_rooms' }));
        } catch {
          // ignore
        }
      }
      return;
    }

    if (this.browseWs) {
      try {
        this.browseWs.onopen = null;
        this.browseWs.onmessage = null;
        this.browseWs.onerror = null;
        this.browseWs.onclose = null;
        this.browseWs.close();
      } catch {
        // ignore
      }
      this.browseWs = null;
    }

    try {
      const sock = new WebSocket(wsUrl);
      this.browseWs = sock;
      sock.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as {
            type?: string;
            rooms?: unknown[];
          };
          if (msg.type === 'welcome' || msg.type === 'rooms_list') {
            this.state = {
              ...this.state,
              discoveredRooms: mapDiscoveredRooms(msg.rooms),
            };
            this.emit();
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // ignore browse socket failure
    }
  }

  private closeRoomSocket() {
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onclose = null;
        this.ws.onerror = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private sendWs(payload: unknown) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch {
        // ignore transient errors
      }
    }
  }

  private openSocket(wsUrl: string): Promise<WebSocket> {
    return new Promise((resolve, reject) => {
      if (typeof WebSocket === 'undefined') {
        reject(new Error('WebSocket is not supported in this browser.'));
        return;
      }
      this.closeRoomSocket();
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      this.state = { ...this.state, wsState: 'connecting' };
      this.emit();

      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.closeRoomSocket();
          reject(new Error(`Could not connect to ${wsUrl}. Check both phones are on the same hotspot or Wi-Fi.`));
        }
      }, 5000);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.state = { ...this.state, wsState: 'open' };
        this.attachRoomSocketHandlers(ws);
        this.emit();
        resolve(ws);
      };

      ws.onerror = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        this.closeRoomSocket();
        reject(new Error('Unable to reach that IP address. Verify Host is running Arcade Box and both devices share the same Wi-Fi/Hotspot.'));
      };
    });
  }

  private attachRoomSocketHandlers(ws: WebSocket) {
    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type ?? '');

      if (type === 'host_created' && msg.room && typeof msg.room === 'object') {
        const room = mapServerRoom(msg.room as Record<string, unknown>);
        this.state = {
          ...this.state,
          phase: 'hosting_waiting',
          role: 'host',
          room,
          error: null,
          pairingNote: `Share IP ${this.state.primaryIp}:${this.state.serverPort} with your Challenger.`,
        };
        this.emit();
        return;
      }

      if (type === 'room_state' && msg.room && typeof msg.room === 'object') {
        const room = mapServerRoom(msg.room as Record<string, unknown>);
        const hasGuest = Boolean(room.guestName);
        const nextPhase: HotspotConnectionPhase = hasGuest
          ? 'connected'
          : this.state.role === 'host'
            ? 'hosting_waiting'
            : 'connected';
        this.state = {
          ...this.state,
          phase: nextPhase,
          room,
          error: null,
          pairingNote: hasGuest
            ? null
            : `Waiting for Challenger to connect to ${this.state.primaryIp}:${this.state.serverPort}...`,
        };
        this.emit();
        return;
      }

      if (type === 'auth_error') {
        const message = String(msg.message ?? 'Could not join Hotspot room.');
        this.closeRoomSocket();
        this.state = {
          ...this.state,
          phase: 'error',
          error: message,
          wsState: 'disconnected',
        };
        this.emit();
        return;
      }

      if (type === 'live_state' && this.state.room && msg.live && typeof msg.live === 'object') {
        const role = msg.role === 'host' ? 'host' : 'guest';
        this.state = {
          ...this.state,
          room: {
            ...this.state.room,
            hostLive: role === 'host' ? (msg.live as LobbyLiveState) : this.state.room.hostLive,
            guestLive: role === 'guest' ? (msg.live as LobbyLiveState) : this.state.room.guestLive,
          },
        };
        this.emit();
        return;
      }

      if (type === 'live_frame' && this.state.role && typeof msg.frame === 'string') {
        if (msg.role !== this.state.role && msg.frame.startsWith('data:image/')) {
          this.state = { ...this.state, opponentLiveFrame: msg.frame };
          this.emit();
        }
        return;
      }

      if (type === 'reaction' && this.state.room && msg.reaction && typeof msg.reaction === 'object') {
        const rx = msg.reaction as LobbyReaction;
        if (!VALID_EMOJI_IDS.has(rx.id)) return;
        const senderRole = msg.role === 'host' ? 'host' : 'guest';
        this.state = {
          ...this.state,
          room: {
            ...this.state.room,
            hostReaction: senderRole === 'host' ? rx : this.state.room.hostReaction,
            guestReaction: senderRole === 'guest' ? rx : this.state.room.guestReaction,
          },
        };
        this.emit();
        return;
      }

      if (type === 'peer_left' && this.state.role === 'host') {
        this.state = {
          ...this.state,
          phase: 'hosting_waiting',
          opponentLiveFrame: null,
          pairingNote: String(msg.message ?? 'Friend left the room. Waiting for challenger...'),
        };
        this.emit();
        return;
      }

      if (type === 'room_closed') {
        this.closeRoomSocket();
        this.state = {
          ...this.state,
          phase: 'error',
          role: null,
          room: null,
          opponentLiveFrame: null,
          error: String(msg.message ?? 'Host closed the Hotspot room.'),
          wsState: 'disconnected',
        };
        this.emit();
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.state.phase === 'connected' || this.state.phase === 'hosting_waiting' || this.state.phase === 'joining_awaiting_host') {
        this.state = {
          ...this.state,
          phase: 'error',
          error: 'Hotspot connection dropped. Make sure both devices remain on the same Wi-Fi/Hotspot.',
          wsState: 'disconnected',
        };
        this.emit();
      }
    };
  }

  async createHostRoom(params: {
    roomName: string;
    password: string;
    hostName: string;
    hostAvatar: AvatarId;
    lobbyType: LobbyFormat;
    tourneyLength: LobbyTourneyLength;
    gameId: GameId;
    hostPicks: GameId[];
    difficulty: DifficultyLevel;
  }) {
    this.closeRoomSocket();
    await this.refreshNetworkDiscovery();

    const roomId = generateHotspotRoomCode();
    const cleanRoomName =
      params.roomName.trim().slice(0, 28) || `${params.hostName.trim() || 'Player'}'s Hotspot`;
    const passwordTrim = params.password.trim();
    const passwordProtected = passwordTrim.length > 0;
    const passwordHash = passwordProtected ? await hashLobbyPassword(roomId, passwordTrim) : '';

    const { hostQuota } = getMajorityPickCounts(params.tourneyLength);
    const cleanHostPicks = params.hostPicks
      .filter((id) => Boolean(GAME_MAP[id]))
      .slice(0, hostQuota);
    const primaryGame =
      params.lobbyType === 'tournament' && cleanHostPicks[0] ? cleanHostPicks[0] : params.gameId;

    const target = normalizeTargetHost('');
    const ws = await this.openSocket(target.wsUrl);
    const hostIp = this.state.primaryIp || target.host || '127.0.0.1';

    const room: HotspotRoomState = {
      roomId,
      roomName: cleanRoomName,
      hostName: params.hostName.trim().slice(0, 24) || 'Player',
      hostAvatar: params.hostAvatar,
      guestName: '',
      guestAvatar: '',
      passwordProtected,
      lobbyType: params.lobbyType,
      tourneyLength: params.tourneyLength,
      gameId: primaryGame,
      difficulty: params.difficulty,
      hostPicks: cleanHostPicks,
      guestPicks: [],
      tourneyQueue: [],
      tourneyIndex: 0,
      hostWins: 0,
      guestWins: 0,
      hostLive: null,
      guestLive: null,
      hostReaction: null,
      guestReaction: null,
      status: 'waiting',
      hostScore: 0,
      guestScore: 0,
      hostFinished: false,
      guestFinished: false,
      hostReady: true,
      guestReady: false,
      matchRound: 1,
      hostIp,
    };

    this.state = {
      ...this.state,
      phase: 'hosting_waiting',
      role: 'host',
      room,
      connectedServerHost: target.hostWithPort,
      opponentLiveFrame: null,
      error: null,
      pairingNote: `Waiting for Challenger on ${hostIp}:${this.state.serverPort}...`,
    };
    this.emit();

    ws.send(
      JSON.stringify({
        type: 'host_create',
        room,
        passwordHash,
      })
    );
  }

  async connectToIpAndJoin(params: {
    ipOrHost: string;
    roomId?: string;
    passwordAttempt: string;
    guestName: string;
    guestAvatar: AvatarId;
  }) {
    const rawTarget = params.ipOrHost.trim() || this.state.primaryIp || (typeof window !== 'undefined' ? window.location.host : '127.0.0.1');
    const info = await this.fetchNetworkInfo(rawTarget);

    let chosenRoom = params.roomId
      ? info.rooms.find((r) => r.roomId === params.roomId)
      : info.rooms[0];

    if (!chosenRoom) {
      throw new Error(
        `No active Blue Host room found at ${info.primaryIp}:${info.port}. Ask Host to tap "Create Hotspot Room (Blue)" first.`
      );
    }

    if (chosenRoom.locked && !params.passwordAttempt.trim()) {
      throw new HotspotPasswordRequiredError(
        chosenRoom.roomId,
        chosenRoom.roomName,
        info.target.hostWithPort
      );
    }

    const ws = await this.openSocket(info.target.wsUrl);
    const passwordHash = chosenRoom.locked
      ? await hashLobbyPassword(chosenRoom.roomId, params.passwordAttempt.trim())
      : '';

    this.state = {
      ...this.state,
      phase: 'joining_awaiting_host',
      role: 'guest',
      primaryIp: info.primaryIp,
      localIps: info.ips,
      clientIp: info.clientIp,
      serverPort: info.port,
      connectedServerHost: info.target.hostWithPort,
      discoveredRooms: info.rooms,
      error: null,
      pairingNote: `Connecting to ${info.primaryIp}:${info.port}...`,
    };
    this.emit();

    ws.send(
      JSON.stringify({
        type: 'guest_join',
        roomId: chosenRoom.roomId,
        guestName: params.guestName.trim().slice(0, 24) || 'Friend',
        guestAvatar: params.guestAvatar,
        passwordHash,
      })
    );
  }

  updateRoomConfig(patch: {
    lobbyType?: LobbyFormat;
    tourneyLength?: LobbyTourneyLength;
    gameId: GameId;
    difficulty: DifficultyLevel;
    hostPicks?: GameId[];
    guestPicks?: GameId[];
  }) {
    if (this.state.role !== 'host' || !this.state.room) return;
    const cur = this.state.room;
    const nextRoom: HotspotRoomState = {
      ...cur,
      lobbyType: patch.lobbyType ?? cur.lobbyType,
      tourneyLength: patch.tourneyLength ?? cur.tourneyLength,
      gameId: patch.gameId,
      difficulty: patch.difficulty,
      hostPicks: patch.hostPicks ?? cur.hostPicks,
      guestPicks: patch.guestPicks ?? cur.guestPicks,
    };
    this.state = { ...this.state, room: nextRoom };
    this.sendWs({ type: 'update_config', patch });
    this.emit();
  }

  submitGuestPicks(picks: GameId[], ready?: boolean) {
    if (!this.state.room || this.state.role !== 'guest') return;
    const { guestQuota } = getMajorityPickCounts(this.state.room.tourneyLength);
    const clean = picks.filter((id) => Boolean(GAME_MAP[id])).slice(0, guestQuota);
    this.state = {
      ...this.state,
      room: {
        ...this.state.room,
        guestPicks: clean,
        guestReady: ready !== undefined ? ready : this.state.room.guestReady,
      },
    };
    this.sendWs({ type: 'guest_picks', picks: clean, ready });
    this.emit();
  }

  toggleReady(ready: boolean) {
    if (!this.state.room || !this.state.role) return;
    this.sendWs({ type: 'ready', ready });
  }

  startMatch(options?: { nextRound?: number }) {
    if (this.state.role !== 'host' || !this.state.room) return;
    const cur = this.state.room;
    const isTourney = cur.lobbyType === 'tournament';
    const { hostQuota, guestQuota } = getMajorityPickCounts(cur.tourneyLength);
    const fillPool = GAMES.map((g) => g.id);
    const filledHostPicks =
      cur.hostPicks.length >= hostQuota
        ? cur.hostPicks.slice(0, hostQuota)
        : [
            ...cur.hostPicks,
            ...fillPool.filter((id) => !cur.hostPicks.includes(id)),
          ].slice(0, hostQuota);
    const filledGuestPicks =
      cur.guestPicks.length >= guestQuota
        ? cur.guestPicks.slice(0, guestQuota)
        : [
            ...cur.guestPicks,
            ...fillPool.filter((id) => !cur.guestPicks.includes(id) && !filledHostPicks.includes(id)),
            ...fillPool,
          ].slice(0, guestQuota);
    const queue = isTourney
      ? buildLobbyTourneyQueue(filledHostPicks, filledGuestPicks, cur.tourneyLength)
      : [];
    const firstGame = isTourney && queue[0] ? queue[0] : cur.gameId;
    const nextRound = options?.nextRound ?? cur.matchRound;

    const nextRoom: HotspotRoomState = {
      ...cur,
      status: 'playing',
      gameId: firstGame,
      hostPicks: isTourney ? filledHostPicks : cur.hostPicks,
      guestPicks: isTourney ? filledGuestPicks : cur.guestPicks,
      tourneyQueue: queue,
      tourneyIndex: 0,
      hostWins: 0,
      guestWins: 0,
      hostScore: 0,
      guestScore: 0,
      hostFinished: false,
      guestFinished: false,
      hostLive: null,
      guestLive: null,
      hostReaction: null,
      guestReaction: null,
      matchRound: nextRound,
    };
    this.state = { ...this.state, room: nextRoom, opponentLiveFrame: null };
    this.sendWs({
      type: 'start_match',
      gameId: nextRoom.gameId,
      difficulty: nextRoom.difficulty,
      matchRound: nextRoom.matchRound,
      lobbyType: nextRoom.lobbyType,
      tourneyLength: nextRoom.tourneyLength,
      tourneyQueue: nextRoom.tourneyQueue,
      tourneyIndex: 0,
      hostWins: 0,
      guestWins: 0,
    });
    this.emit();
  }

  advanceTourneyRound(hostWins: number, guestWins: number) {
    if (this.state.role !== 'host' || !this.state.room) return;
    const cur = this.state.room;
    const nextIdx = cur.tourneyIndex + 1;
    if (nextIdx >= cur.tourneyQueue.length) return;
    const nextGameId = cur.tourneyQueue[nextIdx] ?? cur.gameId;
    const nextRound = cur.matchRound + 1;

    const nextRoom: HotspotRoomState = {
      ...cur,
      status: 'playing',
      gameId: nextGameId,
      tourneyIndex: nextIdx,
      hostWins,
      guestWins,
      hostScore: 0,
      guestScore: 0,
      hostFinished: false,
      guestFinished: false,
      hostLive: null,
      guestLive: null,
      hostReaction: null,
      guestReaction: null,
      matchRound: nextRound,
    };
    this.state = { ...this.state, room: nextRoom, opponentLiveFrame: null };
    this.sendWs({
      type: 'start_match',
      gameId: nextRoom.gameId,
      difficulty: nextRoom.difficulty,
      matchRound: nextRoom.matchRound,
      lobbyType: nextRoom.lobbyType,
      tourneyLength: nextRoom.tourneyLength,
      tourneyQueue: nextRoom.tourneyQueue,
      tourneyIndex: nextIdx,
      hostWins,
      guestWins,
    });
    this.emit();
  }

  resetToWaiting() {
    if (this.state.role !== 'host' || !this.state.room) return;
    const nextRound = this.state.room.matchRound + 1;
    const nextRoom: HotspotRoomState = {
      ...this.state.room,
      status: 'waiting',
      hostScore: 0,
      guestScore: 0,
      hostFinished: false,
      guestFinished: false,
      guestReady: false,
      tourneyQueue: [],
      tourneyIndex: 0,
      hostWins: 0,
      guestWins: 0,
      hostLive: null,
      guestLive: null,
      hostReaction: null,
      guestReaction: null,
      matchRound: nextRound,
    };
    this.state = { ...this.state, room: nextRoom, opponentLiveFrame: null };
    this.sendWs({ type: 'reset_room', nextRound });
    this.emit();
  }

  reportMatchScore(score: number, finished: boolean) {
    if (!this.state.room || !this.state.role) return;
    const safeScore = Math.max(0, Math.round(score));
    const role = this.state.role;
    const nextRoom: HotspotRoomState = { ...this.state.room };
    if (role === 'host') {
      nextRoom.hostScore = safeScore;
      nextRoom.hostFinished = finished;
    } else {
      nextRoom.guestScore = safeScore;
      nextRoom.guestFinished = finished;
    }
    if (nextRoom.hostFinished && nextRoom.guestFinished) {
      nextRoom.status = 'finished';
    }
    this.state = { ...this.state, room: nextRoom };
    this.sendWs({ type: 'score_update', score: safeScore, finished });
    this.emit();
  }

  reportLiveState(live: LobbyLiveState) {
    if (!this.state.room || !this.state.role) return;
    if (this.state.room.status !== 'playing') return;
    const clean = sanitizeLiveOut(live);
    const role = this.state.role;
    this.state = {
      ...this.state,
      room: {
        ...this.state.room,
        hostLive: role === 'host' ? clean : this.state.room.hostLive,
        guestLive: role === 'guest' ? clean : this.state.room.guestLive,
      },
    };
    this.sendWs({ type: 'live_state', live: clean });
  }

  reportLiveFrame(frame: string) {
    if (!this.state.room || !this.state.role) return;
    if (this.state.room.status !== 'playing') return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    if (!frame.startsWith('data:image/') || frame.length > 36000) return;
    this.sendWs({ type: 'live_frame', frame });
  }

  sendReaction(emojiId: EmojiId) {
    if (!this.state.room || !this.state.role) return;
    if (!VALID_EMOJI_IDS.has(emojiId)) return;
    const role = this.state.role;
    this.reactionSeq += 1;
    const reaction: LobbyReaction = { id: emojiId, seq: this.reactionSeq };
    this.state = {
      ...this.state,
      room: {
        ...this.state.room,
        hostReaction: role === 'host' ? reaction : this.state.room.hostReaction,
        guestReaction: role === 'guest' ? reaction : this.state.room.guestReaction,
      },
    };
    this.sendWs({ type: 'reaction', reaction });
    this.emit();
  }

  leaveRoom() {
    this.sendWs({ type: 'leave' });
    this.closeRoomSocket();
    this.state = {
      ...this.state,
      phase: 'idle',
      role: null,
      room: null,
      opponentLiveFrame: null,
      error: null,
      pairingNote: null,
      wsState: 'disconnected',
    };
    this.emit();
    void this.refreshNetworkDiscovery();
  }
}

export const hotspotLobby = new HotspotLobbyManager();
