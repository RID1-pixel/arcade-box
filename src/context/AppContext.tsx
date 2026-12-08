import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { EMOJI_MAP } from '../data/emojis';
import { GAME_MAP, GAMES, getGameVersion } from '../data/games';
import { createDailyMissionState, diffCalendarDays, getTodayDateKey } from '../data/missions';
import { auth } from '../firebase';
import {
  consumeRedirectSignIn,
  deleteCloudPlayerData,
  formatLeaderboardError,
  signInWithGoogle,
  signOutGoogle,
  syncPlayerToLeaderboard,
  SyncResult,
} from '../services/leaderboard';
import {
  hotspotLobby,
  HotspotSnapshot,
} from '../services/hotspotLobby';
import { OnlineLivePeer } from '../services/onlineLivePeer';
import {
  isDownloadRoute,
  syncDistributionFromUrlParams,
} from '../config/distribution';
import {
  advanceOnlineTourneyRound,
  buildLobbyTourneyQueue,
  leaveOnlineLobbyRoom,
  OnlineLobbyRoom,
  reconcileOnlineLobbyFinish,
  reportOnlineLiveState,
  reportOnlineMatchScore,
  resetOnlineLobbyRoom,
  sendOnlineLobbyReaction,
  startOnlineLobbyMatch,
  subscribeOnlineLobbyRoom,
} from '../services/lobby';
import {
  AVATAR_OPTIONS,
  COLOR_THEME_OPTIONS,
} from '../components/ui/Avatars';
import {
  AccentColorId,
  ActiveTournamentState,
  AppSettings,
  AvatarId,
  ControlMode,
  DailyMissionState,
  DailyStreakState,
  DifficultyLevel,
  EmojiId,
  GameCategory,
  GameId,
  GameSessionPayload,
  GameStats,
  LobbyLiveState,
  LobbyMatchInfo,
  LobbyReaction,
  MainTab,
  PlayerProfile,
  SessionRewardSummary,
  ThemeMode,
  TournamentHistoryEntry,
  TournamentLength,
  TournamentMatchInfo,
  TournamentMvpBadgeId,
  TournamentRoundResult,
  UnlockedAchievement,
} from '../types';
import { haptics } from '../utils/haptics';
import {
  calculateSessionCoins,
  calculateSessionXp,
  evaluateTournamentAchievements,
  evaluateUnlockedAchievements,
  getLevelFromXp,
  getRankFromLevel,
} from '../utils/progression';
import { sound } from '../utils/sound';
import {
  createEmptyMvpCounts,
  createInitialGameStats,
  DEFAULT_PROFILE,
  DEFAULT_STREAK,
  storage,
} from '../utils/storage';
import {
  computeTournamentMvpSummary,
  getTournamentBonusXp,
  pickAiRivalProfile,
  pickRandomTournamentLevel,
} from '../utils/tournamentAI';

const TAB_ORDER: MainTab[] = [
  'home',
  'games',
  'tournament',
  'lobby',
  'leaderboard',
  'achievements',
  'store',
  'profile',
  'settings',
];

interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  destructive?: boolean;
  secondaryToggleLabel?: string;
  onConfirm: (secondaryChecked?: boolean) => void;
}

interface AppContextValue {
  activeTab: MainTab;
  tabDirection: 'forward' | 'backward';
  tabClickNonce: number;
  setActiveTab: (tab: MainTab) => void;
  requestedGamesCategory: GameCategory | null;
  openGamesCategory: (category: GameCategory) => void;
  clearRequestedGamesCategory: () => void;
  activeGameId: GameId | null;
  openGame: (gameId: GameId) => void;
  openRandomGame: (excludeId?: GameId) => void;
  closeGame: () => void;
  isGameFullscreen: boolean;
  toggleGameFullscreen: () => Promise<void>;
  exitGameFullscreen: () => void;

  profile: PlayerProfile;
  updatePlayerName: (name: string) => void;
  setAvatar: (avatarId: AvatarId) => void;
  purchaseAvatar: (avatarId: AvatarId) => boolean;
  purchaseColorTheme: (colorId: AccentColorId) => boolean;
  selectAccentColor: (colorId: AccentColorId) => void;
  purchaseEmoji: (emojiId: EmojiId) => boolean;
  swapEquippedEmojiSlot: (slotIndex: number, emojiId: EmojiId) => void;

  stats: Record<GameId, GameStats>;
  recents: GameId[];
  favorites: GameId[];
  toggleFavorite: (gameId: GameId) => void;
  unlockedAchievements: UnlockedAchievement[];
  dailyMissions: DailyMissionState;
  streak: DailyStreakState;

  recordGameSession: (payload: GameSessionPayload) => SessionRewardSummary;
  markGameTested: (gameId: GameId) => void;
  claimDailyMission: (missionId: string) => void;

  settings: AppSettings;
  toggleSound: () => void;
  toggleHaptics: () => void;
  setTheme: (theme: ThemeMode) => void;
  setDifficulty: (difficulty: DifficultyLevel) => void;
  setControlMode: (controlMode: ControlMode) => void;
  resetAllProgress: (alsoDeleteCloud?: boolean) => void;

  // Online Firebase Auth & Global Leaderboard Sync
  authUser: User | null;
  authLoading: boolean;
  isSyncingLeaderboard: boolean;
  lastSyncedAt: number | null;
  syncError: string | null;
  signInGoogle: () => Promise<void>;
  signOutGoogleAccount: () => Promise<void>;
  syncLeaderboardNow: () => Promise<void>;

  // AI Tournament Mode, History & MVP Badges
  activeTournament: ActiveTournamentState | null;
  tournamentMatch: TournamentMatchInfo | null;
  tournamentHistory: TournamentHistoryEntry[];
  tournamentMvpCounts: Record<TournamentMvpBadgeId, number>;
  clearTournamentHistory: () => void;
  startTournament: (totalRounds: TournamentLength, gameQueue: GameId[]) => void;
  submitTournamentRound: (
    playerScore: number,
    aiScore: number,
    winnerOverride?: 'player' | 'ai' | 'draw'
  ) => void;
  advanceTournamentRound: () => void;
  exitTournament: () => void;

  // Multiplayer Lobby (Online Firestore + Offline Wi-Fi Hotspot)
  activeOnlineRoomId: string | null;
  onlineRoom: OnlineLobbyRoom | null;
  setActiveOnlineRoomId: (roomId: string | null) => void;
  enterOnlineRoom: (room: OnlineLobbyRoom) => void;
  hotspotState: HotspotSnapshot;
  lobbyMatch: LobbyMatchInfo | null;
  reportLobbyScore: (score: number, finished: boolean) => void;
  reportLobbyLive: (live: LobbyLiveState, immediate?: boolean) => void;
  reportLobbyLiveFrame: (frame: string) => void;
  sendLobbyReaction: (emojiId: EmojiId) => void;
  advanceLobbyTourneyRound: () => Promise<void>;
  rematchLobbyMatch: () => Promise<void>;
  returnToLobbyRoom: () => Promise<void>;
  exitLobbyToArcade: () => Promise<void>;

  toastMessage: string | null;
  showToast: (message: string) => void;

  showDownloadPage: boolean;
  openDownloadPage: () => void;
  closeDownloadPage: () => void;

  confirmDialog: ConfirmOptions | null;
  requestConfirm: (options: ConfirmOptions) => void;
  closeConfirm: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [activeTab, setActiveTabState] = useState<MainTab>('home');
  const [tabDirection, setTabDirection] = useState<'forward' | 'backward'>('forward');
  const [tabClickNonce, setTabClickNonce] = useState(0);
  const [requestedGamesCategory, setRequestedGamesCategory] = useState<GameCategory | null>(null);
  const [activeGameId, setActiveGameId] = useState<GameId | null>(null);

  const [profile, setProfile] = useState<PlayerProfile>(() => storage.getProfile());
  const [stats, setStats] = useState<Record<GameId, GameStats>>(() => storage.getStats());
  const [recents, setRecents] = useState<GameId[]>(() => storage.getRecents());
  const [favorites, setFavorites] = useState<GameId[]>(() => storage.getFavorites());
  const [unlockedAchievements, setUnlockedAchievements] = useState<UnlockedAchievement[]>(() =>
    storage.getAchievements()
  );
  const [dailyMissions, setDailyMissions] = useState<DailyMissionState>(() =>
    storage.getDailyMissions()
  );
  const [streak, setStreak] = useState<DailyStreakState>(() => storage.getStreak());
  const [settings, setSettings] = useState<AppSettings>(() => storage.getSettings());

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [isSyncingLeaderboard, setIsSyncingLeaderboard] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [activeTournament, setActiveTournament] = useState<ActiveTournamentState | null>(null);
  const [tournamentHistory, setTournamentHistory] = useState<TournamentHistoryEntry[]>(() =>
    storage.getTournamentHistory()
  );
  const [tournamentMvpCounts, setTournamentMvpCounts] = useState<
    Record<TournamentMvpBadgeId, number>
  >(() => storage.getTournamentMvpCounts());

  const [activeOnlineRoomId, setActiveOnlineRoomIdState] = useState<string | null>(() => {
    try {
      return window.sessionStorage.getItem('arcadebox_active_online_room') || null;
    } catch {
      return null;
    }
  });
  const setActiveOnlineRoomId = useCallback((id: string | null) => {
    setActiveOnlineRoomIdState(id);
    try {
      if (id) window.sessionStorage.setItem('arcadebox_active_online_room', id);
      else window.sessionStorage.removeItem('arcadebox_active_online_room');
    } catch {
      // ignore storage errors
    }
  }, []);
  const [onlineRoom, setOnlineRoom] = useState<OnlineLobbyRoom | null>(null);
  const enterOnlineRoom = useCallback(
    (room: OnlineLobbyRoom) => {
      setOnlineRoom(room);
      setActiveOnlineRoomId(room.roomId);
    },
    [setActiveOnlineRoomId]
  );
  const [hotspotState, setHotspotState] = useState<HotspotSnapshot>(() => hotspotLobby.getSnapshot());

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [showDownloadPage, setShowDownloadPage] = useState<boolean>(() => isDownloadRoute());
  const [confirmDialog, setConfirmDialog] = useState<ConfirmOptions | null>(null);
  const [isGameFullscreen, setIsGameFullscreen] = useState(false);
  const nativeFullscreenRef = useRef(false);

  const latestDataRef = useRef({ profile, stats, streak, unlockedAchievements });
  latestDataRef.current = { profile, stats, streak, unlockedAchievements };
  const authUserRef = useRef<User | null>(null);
  authUserRef.current = authUser;
  const isSyncingRef = useRef(false);
  isSyncingRef.current = isSyncingLeaderboard;
  const activeTournamentRef = useRef<ActiveTournamentState | null>(null);
  activeTournamentRef.current = activeTournament;
  const savedTournamentIdsRef = useRef<Set<string>>(new Set());
  const autoSyncedUidRef = useRef<string | null>(null);
  const autoSyncTimerRef = useRef<number | null>(null);
  const dismissedLobbyRoundRef = useRef<string | null>(null);
  const launchedLobbyRoundRef = useRef<string | null>(null);
  const lastLobbyScoreSyncRef = useRef<number>(0);
  const lastLobbyLiveSyncRef = useRef<number>(0);
  const lastLobbyFrameSyncRef = useRef<number>(0);
  const onlineReactionSeqRef = useRef<number>(0);
  const onlineLivePeerRef = useRef<OnlineLivePeer | null>(null);
  const [onlineOpponentFrame, setOnlineOpponentFrame] = useState<string | null>(null);
  const [localOnlineReaction, setLocalOnlineReaction] = useState<LobbyReaction | null>(null);
  const [remoteOnlineReaction, setRemoteOnlineReaction] = useState<LobbyReaction | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.fullscreen = isGameFullscreen ? 'true' : 'false';
    }
  }, [isGameFullscreen]);

  const exitGameFullscreen = useCallback(() => {
    setIsGameFullscreen(false);
    nativeFullscreenRef.current = false;
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen?.();
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        void doc.webkitExitFullscreen();
      }
    } catch {
      // ignore fullscreen exit errors
    }
  }, []);

  const toggleGameFullscreen = useCallback(async () => {
    const next = !isGameFullscreen;
    if (!next) {
      exitGameFullscreen();
      return;
    }
    setIsGameFullscreen(true);
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (el.requestFullscreen) {
        await el.requestFullscreen();
        nativeFullscreenRef.current = true;
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
        nativeFullscreenRef.current = true;
      }
    } catch {
      // CSS fallback fullscreen stays active via isGameFullscreen = true
    }
  }, [exitGameFullscreen, isGameFullscreen]);

  useEffect(() => {
    const onFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const fsEl = document.fullscreenElement || doc.webkitFullscreenElement;
      if (!fsEl && nativeFullscreenRef.current) {
        nativeFullscreenRef.current = false;
        setIsGameFullscreen(false);
      } else if (fsEl) {
        nativeFullscreenRef.current = true;
        setIsGameFullscreen(true);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  const applySyncResult = useCallback((res: SyncResult, syncedUid?: string) => {
    if (syncedUid) {
      storage.setSyncedUid(syncedUid);
    }

    if (res.restoredExistingCloud) {
      const restoredProfile: PlayerProfile = { ...res.mergedProfile };
      storage.saveProfile(restoredProfile);
      setProfile(restoredProfile);

      const restoredStats: Record<GameId, GameStats> = { ...res.mergedStats };
      storage.saveStats(restoredStats);
      setStats(restoredStats);

      setStreak((prev) => {
        const updated = {
          ...prev,
          bestStreak: res.mergedBestStreak,
        };
        storage.saveStreak(updated);
        return updated;
      });
      return;
    }

    setProfile((prev) => {
      const mergedAvatars = Array.from(
        new Set<AvatarId>([...prev.unlockedAvatars, ...res.mergedProfile.unlockedAvatars])
      );
      const mergedColors = Array.from(
        new Set<AccentColorId>([...prev.unlockedColors, ...res.mergedProfile.unlockedColors])
      );
      const mergedEmojis = Array.from(
        new Set<EmojiId>([...prev.unlockedEmojis, ...res.mergedProfile.unlockedEmojis])
      );
      const nextEquippedBase = (
        prev.equippedEmojis && prev.equippedEmojis.length > 0
          ? prev.equippedEmojis
          : res.mergedProfile.equippedEmojis ?? []
      ).filter((id) => mergedEmojis.includes(id));
      const mergedEquipped = Array.from(new Set<EmojiId>(nextEquippedBase)).slice(0, 5);
      for (const fb of mergedEmojis) {
        if (mergedEquipped.length >= 5) break;
        if (!mergedEquipped.includes(fb)) mergedEquipped.push(fb);
      }
      const isFreshLocal =
        prev.totalGamesPlayed === 0 &&
        prev.coins === 0 &&
        prev.unlockedAvatars.length <= 5 &&
        !prev.coinsUpdatedAt;
      const merged: PlayerProfile = {
        ...prev,
        name: prev.name === 'Player One' ? res.mergedProfile.name : prev.name,
        avatarId:
          prev.totalGamesPlayed === 0 && prev.avatarId === 'fox'
            ? res.mergedProfile.avatarId
            : prev.avatarId,
        xp: Math.max(prev.xp, res.mergedProfile.xp),
        coins:
          (res.mergedProfile.coinsUpdatedAt ?? 0) > (prev.coinsUpdatedAt ?? 0) || isFreshLocal
            ? res.mergedProfile.coins
            : Math.max(prev.coins, res.mergedProfile.coins),
        coinsUpdatedAt: Math.max(
          prev.coinsUpdatedAt ?? 0,
          res.mergedProfile.coinsUpdatedAt ?? 0
        ),
        unlockedAvatars: mergedAvatars,
        unlockedColors: mergedColors,
        unlockedEmojis: mergedEmojis,
        equippedEmojis: mergedEquipped,
        accentColor: isFreshLocal
          ? res.mergedProfile.accentColor
          : mergedColors.includes(prev.accentColor)
            ? prev.accentColor
            : res.mergedProfile.accentColor,
        totalGamesPlayed: Math.max(prev.totalGamesPlayed, res.mergedProfile.totalGamesPlayed),
      };
      storage.saveProfile(merged);
      return merged;
    });

    setStats((prev) => {
      const updated = { ...prev };
      for (const id of Object.keys(res.mergedStats) as GameId[]) {
        const cur = updated[id];
        const inc = res.mergedStats[id];
        if (!cur) {
          updated[id] = inc;
        } else {
          const bestPlayedVer = Math.max(cur.playedVersion ?? 0, inc.playedVersion ?? 0);
          updated[id] = {
            ...cur,
            highScore: Math.max(cur.highScore, inc.highScore),
            gamesPlayed: Math.max(cur.gamesPlayed, inc.gamesPlayed),
            tested: cur.tested || inc.tested,
            ...(bestPlayedVer > 0 ? { playedVersion: bestPlayedVer } : {}),
          };
        }
      }
      storage.saveStats(updated);
      return updated;
    });

    setStreak((prev) => {
      const updated = {
        ...prev,
        bestStreak: Math.max(prev.bestStreak, res.mergedBestStreak),
      };
      storage.saveStreak(updated);
      return updated;
    });
  }, []);

  const scheduleAutoSync = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!authUserRef.current || !navigator.onLine) return;
    if (autoSyncTimerRef.current !== null) {
      window.clearTimeout(autoSyncTimerRef.current);
    }
    autoSyncTimerRef.current = window.setTimeout(() => {
      autoSyncTimerRef.current = null;
      const user = authUserRef.current;
      if (!user || !navigator.onLine || isSyncingRef.current) return;
      const cur = latestDataRef.current;
      const preferCloudIfExists = storage.getSyncedUid() !== user.uid;
      setIsSyncingLeaderboard(true);
      syncPlayerToLeaderboard(user, cur.profile, cur.stats, cur.streak.bestStreak, {
        preferCloudIfExists,
      })
        .then((res) => {
          applySyncResult(res, user.uid);
          setLastSyncedAt(Date.now());
          setSyncError(null);
        })
        .catch((err) => {
          setSyncError(formatLeaderboardError(err));
        })
        .finally(() => {
          setIsSyncingLeaderboard(false);
        });
    }, 1100);
  }, [applySyncResult]);

  useEffect(() => {
    syncDistributionFromUrlParams();
    const handlePopState = () => {
      setShowDownloadPage(isDownloadRoute());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    sound.setEnabled(settings.soundEnabled);
  }, [settings.soundEnabled]);

  useEffect(() => {
    const handleUnlock = () => {
      sound.unlock();
      if (!activeGameId && settings.soundEnabled && !sound.isMusicPlaying('home')) {
        sound.startMusic('home');
      }
    };
    window.addEventListener('pointerdown', handleUnlock, { passive: true });
    window.addEventListener('keydown', handleUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleUnlock);
      window.removeEventListener('keydown', handleUnlock);
    };
  }, [activeGameId, settings.soundEnabled]);

  useEffect(() => {
    if (!activeGameId) {
      if (settings.soundEnabled) {
        if (!sound.isMusicPlaying('home')) {
          sound.startMusic('home');
        }
      } else {
        sound.stopMusic();
      }
    }
  }, [activeGameId, settings.soundEnabled]);

  useEffect(() => {
    haptics.setEnabled(settings.hapticsEnabled);
  }, [settings.hapticsEnabled]);

  useEffect(() => {
    const isDark = settings.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#060913' : '#F8FAFC');
    }
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.dataset.accent = profile.accentColor || 'electric-blue';
  }, [profile.accentColor]);

  useEffect(() => {
    consumeRedirectSignIn().then((redirectUser) => {
      if (redirectUser) setAuthUser(redirectUser);
    });

    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthLoading(false);

      if (
        user &&
        autoSyncedUidRef.current !== user.uid &&
        (typeof navigator === 'undefined' || navigator.onLine)
      ) {
        autoSyncedUidRef.current = user.uid;
        const cur = latestDataRef.current;
        const preferCloudIfExists = storage.getSyncedUid() !== user.uid;
        setIsSyncingLeaderboard(true);
        setSyncError(null);
        syncPlayerToLeaderboard(user, cur.profile, cur.stats, cur.streak.bestStreak, {
          preferCloudIfExists,
        })
          .then((res) => {
            applySyncResult(res, user.uid);
            setLastSyncedAt(Date.now());
          })
          .catch((err) => {
            setSyncError(formatLeaderboardError(err));
          })
          .finally(() => {
            setIsSyncingLeaderboard(false);
          });
      }
      if (!user) {
        autoSyncedUidRef.current = null;
      }
    });
    return () => unsub();
  }, [applySyncResult]);

  // Auto-sync when device comes back online
  useEffect(() => {
    const onOnline = () => {
      scheduleAutoSync();
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      if (autoSyncTimerRef.current !== null) {
        window.clearTimeout(autoSyncTimerRef.current);
      }
    };
  }, [scheduleAutoSync]);

  // Subscribe to Offline Wi-Fi Hotspot P2P Manager across entire app lifecycle
  useEffect(() => {
    return hotspotLobby.subscribe((snap) => setHotspotState(snap));
  }, []);

  // Subscribe to Active Online Lobby Room across gameplay transitions
  useEffect(() => {
    if (authLoading) return;
    if (!activeOnlineRoomId || !authUser) {
      setOnlineRoom(null);
      return;
    }
    return subscribeOnlineLobbyRoom(
      activeOnlineRoomId,
      (room, meta) => {
        if (!room) {
          if (meta?.fromCache) return;
          setOnlineRoom(null);
          setActiveOnlineRoomId(null);
          showToast('Online lobby room was closed.');
          return;
        }
        const isParticipant = room.hostUid === authUser.uid || room.guestUid === authUser.uid;
        if (!isParticipant) {
          if (meta?.fromCache) return;
          setOnlineRoom(null);
          setActiveOnlineRoomId(null);
          return;
        }
        setOnlineRoom(room);
      },
      (errMsg) => {
        setOnlineRoom(null);
        setActiveOnlineRoomId(null);
        showToast(formatLeaderboardError(errMsg));
      }
    );
  }, [activeOnlineRoomId, authLoading, authUser, setActiveOnlineRoomId, showToast]);

  // P2P live video-frame stream helper for Online Lobby rooms (no Firestore blobs)
  const onlineRoomIdForPeer = onlineRoom?.roomId ?? null;
  const onlineRoleForPeer =
    onlineRoom && authUser
      ? onlineRoom.hostUid === authUser.uid
        ? ('host' as const)
        : ('guest' as const)
      : null;
  const onlineHasGuestForPeer = Boolean(onlineRoom?.guestUid);

  useEffect(() => {
    if (!onlineRoomIdForPeer || !onlineRoleForPeer || !onlineHasGuestForPeer) {
      onlineLivePeerRef.current?.close();
      onlineLivePeerRef.current = null;
      setOnlineOpponentFrame(null);
      return;
    }
    const peer = new OnlineLivePeer({
      roomId: onlineRoomIdForPeer,
      role: onlineRoleForPeer,
      onRemoteFrame: (frame) => setOnlineOpponentFrame(frame),
      onReaction: (reaction) => setRemoteOnlineReaction(reaction),
    });
    onlineLivePeerRef.current = peer;
    return () => {
      peer.close();
      if (onlineLivePeerRef.current === peer) {
        onlineLivePeerRef.current = null;
      }
      setOnlineOpponentFrame(null);
    };
  }, [onlineRoomIdForPeer, onlineRoleForPeer, onlineHasGuestForPeer]);

  useEffect(() => {
    if (!onlineRoom || !onlineLivePeerRef.current) return;
    void onlineLivePeerRef.current.syncSignals(onlineRoom.hostRtcSignal, onlineRoom.guestRtcSignal);
  }, [onlineRoom]);

  useEffect(() => {
    if (!onlineRoom || onlineRoom.status === 'waiting') {
      setOnlineOpponentFrame(null);
      setLocalOnlineReaction(null);
      setRemoteOnlineReaction(null);
    }
  }, [onlineRoom?.status, onlineRoom?.matchRound]);

  // Safety reconciliation if both online players finished simultaneously
  useEffect(() => {
    if (
      onlineRoom &&
      onlineRoom.status === 'playing' &&
      onlineRoom.hostFinished &&
      onlineRoom.guestFinished
    ) {
      void reconcileOnlineLobbyFinish(onlineRoom.roomId);
    }
  }, [onlineRoom]);

  // Auto-launch synchronized game when Host starts or advances an Online or Hotspot match
  // Always stay on the 'lobby' tab when returning/resetting inside a lobby (never kick to 'home')
  useEffect(() => {
    const hsRoom = hotspotState.room;
    if (onlineRoom?.status === 'waiting') {
      dismissedLobbyRoundRef.current = null;
      if (launchedLobbyRoundRef.current?.startsWith('online_') && activeGameId !== null) {
        launchedLobbyRoundRef.current = null;
        setActiveGameId(null);
        setActiveTabState('lobby');
        return;
      }
      launchedLobbyRoundRef.current = null;
    }
    if (!onlineRoom && launchedLobbyRoundRef.current?.startsWith('online_') && activeGameId !== null) {
      launchedLobbyRoundRef.current = null;
      setActiveGameId(null);
      setActiveTabState('lobby');
      showToast('Online match ended.');
      return;
    }
    if (onlineRoom && onlineRoom.status === 'playing') {
      const roundKey = `online_${onlineRoom.roomId}_${onlineRoom.matchRound}_${onlineRoom.tourneyIndex}`;
      if (
        dismissedLobbyRoundRef.current !== roundKey &&
        (activeGameId !== onlineRoom.gameId || launchedLobbyRoundRef.current !== roundKey)
      ) {
        launchedLobbyRoundRef.current = roundKey;
        setActiveTournament(null);
        setActiveGameId(onlineRoom.gameId);
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
      return;
    }
    if (hsRoom?.status === 'waiting') {
      dismissedLobbyRoundRef.current = null;
      if (launchedLobbyRoundRef.current?.startsWith('hotspot_') && activeGameId !== null) {
        launchedLobbyRoundRef.current = null;
        setActiveGameId(null);
        setActiveTabState('lobby');
        return;
      }
      launchedLobbyRoundRef.current = null;
    }
    if (
      (!hsRoom || hotspotState.phase === 'idle') &&
      launchedLobbyRoundRef.current?.startsWith('hotspot_') &&
      activeGameId !== null
    ) {
      launchedLobbyRoundRef.current = null;
      setActiveGameId(null);
      setActiveTabState('lobby');
      showToast('Hotspot match ended.');
      return;
    }
    if (hsRoom && hsRoom.status === 'playing' && hotspotState.phase === 'connected') {
      const roundKey = `hotspot_${hsRoom.roomId}_${hsRoom.matchRound}_${hsRoom.tourneyIndex}`;
      if (
        dismissedLobbyRoundRef.current !== roundKey &&
        (activeGameId !== hsRoom.gameId || launchedLobbyRoundRef.current !== roundKey)
      ) {
        launchedLobbyRoundRef.current = roundKey;
        setActiveTournament(null);
        setActiveGameId(hsRoom.gameId);
        window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
      }
    }
  }, [onlineRoom, hotspotState.room, hotspotState.phase, activeGameId, showToast]);

  const setActiveTab = useCallback(
    (tab: MainTab) => {
      sound.playTap();
      haptics.tap();
      const prevIdx = TAB_ORDER.indexOf(activeTab);
      const nextIdx = TAB_ORDER.indexOf(tab);
      setTabDirection(nextIdx < prevIdx ? 'backward' : 'forward');
      setTabClickNonce((n) => n + 1);
      setActiveTabState(tab);
      setActiveGameId(null);
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: 0, behavior: 'auto' as ScrollBehavior });
      });
    },
    [activeTab]
  );

  const openGamesCategory = useCallback(
    (category: GameCategory) => {
      setRequestedGamesCategory(category);
      setActiveTab('games');
    },
    [setActiveTab]
  );

  const clearRequestedGamesCategory = useCallback(() => {
    setRequestedGamesCategory(null);
  }, []);

  const openGame = useCallback((gameId: GameId) => {
    sound.playTap();
    haptics.tap();
    setActiveGameId(gameId);
    setRecents((prev) => {
      const updated = [gameId, ...prev.filter((id) => id !== gameId)].slice(0, 6);
      storage.saveRecents(updated);
      return updated;
    });
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const openRandomGame = useCallback(
    (excludeId?: GameId) => {
      const pool = GAMES.filter((g) => g.id !== excludeId);
      const pick = pool[Math.floor(Math.random() * pool.length)] ?? GAMES[0];
      openGame(pick.id);
      showToast(`Random Pick: ${pick.title}`);
    },
    [openGame, showToast]
  );

  const closeGame = useCallback(() => {
    sound.playTap();
    haptics.tap();
    launchedLobbyRoundRef.current = null;
    setActiveGameId(null);
    exitGameFullscreen();
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [exitGameFullscreen]);

  const updatePlayerName = useCallback(
    (name: string) => {
      const cleaned = name.trim().slice(0, 20) || 'Player One';
      setProfile((prev) => {
        const updated = { ...prev, name: cleaned };
        storage.saveProfile(updated);
        return updated;
      });
      scheduleAutoSync();
      showToast('Player name updated');
    },
    [scheduleAutoSync, showToast]
  );

  const setAvatar = useCallback(
    (avatarId: AvatarId) => {
      const unlocked = profile.unlockedAvatars.includes(avatarId);
      if (!unlocked) {
        showToast('Unlock this avatar in the Store first!');
        return;
      }
      sound.playTap();
      setProfile((prev) => {
        const updated = { ...prev, avatarId };
        storage.saveProfile(updated);
        return updated;
      });
      scheduleAutoSync();
    },
    [profile.unlockedAvatars, scheduleAutoSync, showToast]
  );

  const purchaseAvatar = useCallback(
    (avatarId: AvatarId): boolean => {
      const option = AVATAR_OPTIONS.find((a) => a.id === avatarId);
      if (!option) return false;
      if (profile.unlockedAvatars.includes(avatarId)) {
        setAvatar(avatarId);
        return true;
      }
      if (profile.coins < option.price) {
        sound.playError();
        showToast(`Need ${option.price - profile.coins} more coins for ${option.label}`);
        return false;
      }
      sound.playAchievement();
      haptics.win();
      setProfile((prev) => {
        if (prev.unlockedAvatars.includes(avatarId) || prev.coins < option.price) return prev;
        const updated: PlayerProfile = {
          ...prev,
          coins: prev.coins - option.price,
          coinsUpdatedAt: Date.now(),
          unlockedAvatars: [...prev.unlockedAvatars, avatarId],
          avatarId,
        };
        storage.saveProfile(updated);
        return updated;
      });
      scheduleAutoSync();
      showToast(`Unlocked & equipped ${option.label}!`);
      return true;
    },
    [profile.coins, profile.unlockedAvatars, scheduleAutoSync, setAvatar, showToast]
  );

  const selectAccentColor = useCallback(
    (colorId: AccentColorId) => {
      if (!profile.unlockedColors.includes(colorId)) {
        showToast('Unlock this theme color in the Store first!');
        return;
      }
      sound.playTap();
      haptics.tap();
      setProfile((prev) => {
        const updated = { ...prev, accentColor: colorId };
        storage.saveProfile(updated);
        return updated;
      });
      scheduleAutoSync();
      const label = COLOR_THEME_OPTIONS.find((c) => c.id === colorId)?.label ?? 'Theme';
      showToast(`Applied ${label} theme`);
    },
    [profile.unlockedColors, scheduleAutoSync, showToast]
  );

  const purchaseColorTheme = useCallback(
    (colorId: AccentColorId): boolean => {
      const option = COLOR_THEME_OPTIONS.find((c) => c.id === colorId);
      if (!option) return false;
      if (profile.unlockedColors.includes(colorId)) {
        selectAccentColor(colorId);
        return true;
      }
      if (profile.coins < option.price) {
        sound.playError();
        showToast(`Need ${option.price - profile.coins} more coins for ${option.label}`);
        return false;
      }
      sound.playPowerUp();
      haptics.win();
      setProfile((prev) => {
        if (prev.unlockedColors.includes(colorId) || prev.coins < option.price) return prev;
        const updated: PlayerProfile = {
          ...prev,
          coins: prev.coins - option.price,
          coinsUpdatedAt: Date.now(),
          unlockedColors: [...prev.unlockedColors, colorId],
          accentColor: colorId,
        };
        storage.saveProfile(updated);
        return updated;
      });
      scheduleAutoSync();
      showToast(`Unlocked & applied ${option.label}!`);
      return true;
    },
    [profile.coins, profile.unlockedColors, scheduleAutoSync, selectAccentColor, showToast]
  );

  const purchaseEmoji = useCallback(
    (emojiId: EmojiId): boolean => {
      const option = EMOJI_MAP[emojiId];
      if (!option) return false;
      if (profile.unlockedEmojis.includes(emojiId)) {
        sound.playTap();
        return true;
      }
      if (profile.coins < option.price) {
        sound.playError();
        showToast(`Need ${option.price - profile.coins} more coins for ${option.char} ${option.label}`);
        return false;
      }
      sound.playAchievement();
      haptics.win();
      setProfile((prev) => {
        if (prev.unlockedEmojis.includes(emojiId) || prev.coins < option.price) return prev;
        const updated: PlayerProfile = {
          ...prev,
          coins: prev.coins - option.price,
          coinsUpdatedAt: Date.now(),
          unlockedEmojis: [...prev.unlockedEmojis, emojiId],
        };
        storage.saveProfile(updated);
        return updated;
      });
      scheduleAutoSync();
      showToast(`Unlocked ${option.char} ${option.label} for Lobby!`);
      return true;
    },
    [profile.coins, profile.unlockedEmojis, scheduleAutoSync, showToast]
  );

  const swapEquippedEmojiSlot = useCallback(
    (slotIndex: number, emojiId: EmojiId) => {
      const option = EMOJI_MAP[emojiId];
      if (!option) return;
      if (!profile.unlockedEmojis.includes(emojiId)) {
        showToast('Unlock this emoji in the Store first!');
        return;
      }
      const safeIdx = Math.max(0, Math.min(4, Math.floor(slotIndex)));
      sound.playTap();
      haptics.tap();
      setProfile((prev) => {
        const base = [...(prev.equippedEmojis ?? [])].filter((id) =>
          prev.unlockedEmojis.includes(id)
        );
        for (const fallback of prev.unlockedEmojis) {
          if (base.length >= 5) break;
          if (!base.includes(fallback)) base.push(fallback);
        }
        const next = base.slice(0, 5);
        const existingIdx = next.indexOf(emojiId);
        if (existingIdx === safeIdx) return prev;
        if (existingIdx >= 0) {
          const temp = next[safeIdx];
          next[safeIdx] = emojiId;
          next[existingIdx] = temp;
        } else {
          next[safeIdx] = emojiId;
        }
        const updated: PlayerProfile = {
          ...prev,
          equippedEmojis: next.slice(0, 5),
        };
        storage.saveProfile(updated);
        return updated;
      });
      scheduleAutoSync();
      showToast(`Equipped ${option.char} ${option.label} in Slot ${safeIdx + 1}`);
    },
    [profile.unlockedEmojis, scheduleAutoSync, showToast]
  );

  const recordGameSession = useCallback(
    (payload: GameSessionPayload): SessionRewardSummary => {
      const prevLevel = getLevelFromXp(profile.xp).level;
      const currentGameStats = stats[payload.gameId];
      const previousBest = currentGameStats.highScore;
      const newHighScore = payload.score > previousBest;
      const incomingNativeLabel = payload.metrics?.nativeScoreLabel;
      const incomingNativeVal = payload.metrics?.nativeScoreValue;
      const shouldReplaceNativeBest =
        incomingNativeLabel !== undefined &&
        (incomingNativeVal !== undefined
          ? incomingNativeVal >= (currentGameStats.nativeBestValue ?? -Infinity)
          : newHighScore || !currentGameStats.nativeBestLabel);

      const updatedGameStats: GameStats = {
        highScore: Math.max(previousBest, payload.score),
        gamesPlayed: currentGameStats.gamesPlayed + 1,
        lastScore: payload.score,
        lastPlayedAt: Date.now(),
        tested: true,
        playedVersion: getGameVersion(payload.gameId),
        bestExtra:
          payload.metrics?.maxTile !== undefined
            ? Math.max(currentGameStats.bestExtra ?? 0, payload.metrics.maxTile)
            : payload.metrics?.linesCleared !== undefined
              ? Math.max(currentGameStats.bestExtra ?? 0, payload.metrics.linesCleared)
              : currentGameStats.bestExtra,
        nativeLastLabel: incomingNativeLabel ?? currentGameStats.nativeLastLabel,
        nativeBestLabel: shouldReplaceNativeBest
          ? incomingNativeLabel
          : currentGameStats.nativeBestLabel,
        nativeBestValue:
          incomingNativeVal !== undefined
            ? Math.max(currentGameStats.nativeBestValue ?? -Infinity, incomingNativeVal)
            : currentGameStats.nativeBestValue,
      };

      if (payload.won) {
        haptics.win();
      } else if (newHighScore) {
        haptics.score();
      } else {
        haptics.impact();
      }

      const nextStats: Record<GameId, GameStats> = {
        ...stats,
        [payload.gameId]: updatedGameStats,
      };

      const preProfile: PlayerProfile = {
        ...profile,
        totalGamesPlayed: profile.totalGamesPlayed + 1,
        totalPlayTimeSeconds:
          profile.totalPlayTimeSeconds + Math.max(0, Math.round(payload.durationSeconds ?? 0)),
      };

      const newlyUnlocked = evaluateUnlockedAchievements(
        payload,
        preProfile,
        nextStats,
        unlockedAchievements
      );

      const { baseXp, scoreXp } = calculateSessionXp(payload);
      const achievementXp = newlyUnlocked.reduce((sum, a) => sum + a.xpReward, 0);

      // Update Daily Streak
      const today = getTodayDateKey();
      let nextStreakCount = streak.currentStreak;
      let streakExtendedToday = false;
      if (streak.lastPlayedDate !== today) {
        streakExtendedToday = true;
        if (streak.lastPlayedDate && diffCalendarDays(streak.lastPlayedDate, today) === 1) {
          nextStreakCount = Math.max(1, streak.currentStreak + 1);
        } else {
          nextStreakCount = 1;
        }
      }
      const streakBonusXp = streakExtendedToday && nextStreakCount > 1 ? 25 : 0;
      const nextActiveDates = streak.activeDates.includes(today)
        ? streak.activeDates.slice(-30)
        : [...streak.activeDates, today].slice(-30);
      const nextStreak: DailyStreakState = {
        currentStreak: nextStreakCount,
        bestStreak: Math.max(streak.bestStreak, nextStreakCount),
        lastPlayedDate: today,
        activeDates: nextActiveDates,
      };
      setStreak(nextStreak);
      storage.saveStreak(nextStreak);

      const prevRank = getRankFromLevel(prevLevel);
      const rankBonusXp = Math.round((baseXp + scoreXp) * (prevRank.xpBonusPercent / 100));
      const totalXpGained = baseXp + scoreXp + rankBonusXp + achievementXp + streakBonusXp;
      const effectiveDifficulty =
        activeTournamentRef.current?.difficulty ??
        onlineRoom?.difficulty ??
        hotspotState.room?.difficulty ??
        settings.difficulty;
      const coinsEarned = calculateSessionCoins(payload, effectiveDifficulty);

      const nextProfile: PlayerProfile = {
        ...preProfile,
        xp: preProfile.xp + totalXpGained,
        coins: (preProfile.coins ?? 0) + coinsEarned,
        coinsUpdatedAt: Date.now(),
      };

      const newLevel = getLevelFromXp(nextProfile.xp).level;
      const leveledUp = newLevel > prevLevel;
      const newRank = getRankFromLevel(newLevel);
      const rankedUp = newRank.tierIndex > prevRank.tierIndex;

      setStats(nextStats);
      storage.saveStats(nextStats);

      setProfile(nextProfile);
      storage.saveProfile(nextProfile);

      // Auto-sync online leaderboard quietly when signed in and online
      if (authUser && (typeof navigator === 'undefined' || navigator.onLine)) {
        syncPlayerToLeaderboard(authUser, nextProfile, nextStats, nextStreak.bestStreak)
          .then((res) => {
            applySyncResult(res);
            setLastSyncedAt(Date.now());
            setSyncError(null);
          })
          .catch((err) => {
            setSyncError(formatLeaderboardError(err));
          });
      }

      // Update Daily Missions progress
      const baseDaily =
        dailyMissions.dateKey === today ? dailyMissions : createDailyMissionState(today);
      const nextDistinct = baseDaily.distinctGamesToday.includes(payload.gameId)
        ? baseDaily.distinctGamesToday
        : [...baseDaily.distinctGamesToday, payload.gameId];
      const gameCategory = GAME_MAP[payload.gameId]?.category;

      const updatedMissions = baseDaily.missions.map((m) => {
        if (m.progress >= m.target) return m;
        let nextProg = m.progress;
        if (m.type === 'play_any') {
          nextProg = Math.min(m.target, m.progress + 1);
        } else if (m.type === 'play_game' && payload.gameId === m.gameId) {
          nextProg = Math.min(m.target, m.progress + 1);
        } else if (m.type === 'play_category' && gameCategory === m.category) {
          nextProg = Math.min(m.target, m.progress + 1);
        } else if (m.type === 'win_any' && payload.won) {
          nextProg = Math.min(m.target, m.progress + 1);
        } else if (m.type === 'distinct_games') {
          nextProg = Math.min(m.target, nextDistinct.length);
        } else if (m.type === 'score_threshold' && payload.score >= (m.threshold ?? 0)) {
          nextProg = m.target;
        }
        return { ...m, progress: nextProg };
      });

      const nextDaily: DailyMissionState = {
        dateKey: today,
        distinctGamesToday: nextDistinct,
        missions: updatedMissions,
      };
      setDailyMissions(nextDaily);
      storage.saveDailyMissions(nextDaily);

      if (newlyUnlocked.length > 0) {
        const now = Date.now();
        const nextAchievements: UnlockedAchievement[] = [
          ...unlockedAchievements,
          ...newlyUnlocked.map((a) => ({ id: a.id, unlockedAt: now })),
        ];
        setUnlockedAchievements(nextAchievements);
        storage.saveAchievements(nextAchievements);
        sound.playAchievement();
        showToast(`Achievement Unlocked: ${newlyUnlocked[0].title}`);
      } else if (rankedUp) {
        sound.playLevelUp();
        showToast(
          `Rank Up! ${newRank.name} (+${newRank.xpBonusPercent}% Match XP)`
        );
      } else if (leveledUp) {
        sound.playLevelUp();
        showToast(`Level ${newLevel} Reached!`);
      } else if (streakExtendedToday) {
        showToast(
          nextStreakCount > 1
            ? `🔥 ${nextStreakCount}-Day Streak! +25 bonus XP`
            : '🔥 Daily Streak started! Play daily to grow it'
        );
      }

      return {
        xpEarned: totalXpGained,
        coinsEarned,
        baseXp,
        scoreXp,
        rankBonusXp,
        rankName: newRank.fullTitle,
        rankBonusPercent: prevRank.xpBonusPercent,
        newHighScore,
        previousBest,
        leveledUp,
        newLevel,
        rankedUp,
        newRankName: newRank.name,
        newlyUnlockedAchievements: newlyUnlocked,
      };
    },
    [
      applySyncResult,
      authUser,
      dailyMissions,
      hotspotState.room?.difficulty,
      onlineRoom?.difficulty,
      profile,
      settings.difficulty,
      stats,
      streak,
      unlockedAchievements,
      showToast,
    ]
  );

  const markGameTested = useCallback((gameId: GameId) => {
    setStats((prev) => {
      if (prev[gameId]?.tested) return prev;
      const updated = {
        ...prev,
        [gameId]: {
          ...prev[gameId],
          tested: true,
        },
      };
      storage.saveStats(updated);
      return updated;
    });
  }, []);

  const toggleFavorite = useCallback((gameId: GameId) => {
    setFavorites((prev) => {
      const exists = prev.includes(gameId);
      const updated = exists ? prev.filter((id) => id !== gameId) : [gameId, ...prev];
      storage.saveFavorites(updated);
      if (exists) {
        sound.playTap();
        haptics.tap();
      } else {
        sound.playPowerUp();
        haptics.score();
      }
      return updated;
    });
  }, []);

  const claimDailyMission = useCallback(
    (missionId: string) => {
      const target = dailyMissions.missions.find((m) => m.id === missionId);
      if (!target || target.claimed || target.progress < target.target) return;

      const nextDaily: DailyMissionState = {
        ...dailyMissions,
        missions: dailyMissions.missions.map((m) =>
          m.id === missionId ? { ...m, claimed: true } : m
        ),
      };
      setDailyMissions(nextDaily);
      storage.saveDailyMissions(nextDaily);

      setProfile((prev) => {
        const updated = { ...prev, xp: prev.xp + target.xpReward };
        storage.saveProfile(updated);
        return updated;
      });
      scheduleAutoSync();
      sound.playAchievement();
      haptics.achievement();
      showToast(`Mission Claimed: +${target.xpReward} XP`);
    },
    [dailyMissions, scheduleAutoSync, showToast]
  );

  const toggleSound = useCallback(() => {
    setSettings((prev) => {
      const updated = { ...prev, soundEnabled: !prev.soundEnabled };
      storage.saveSettings(updated);
      sound.setEnabled(updated.soundEnabled);
      if (updated.soundEnabled) sound.playTap();
      else haptics.tap();
      return updated;
    });
  }, []);

  const toggleHaptics = useCallback(() => {
    setSettings((prev) => {
      const next = !prev.hapticsEnabled;
      const updated = { ...prev, hapticsEnabled: next };
      storage.saveSettings(updated);
      haptics.setEnabled(next);
      if (next) haptics.impact();
      return updated;
    });
  }, []);

  const setTheme = useCallback((theme: ThemeMode) => {
    sound.playTap();
    setSettings((prev) => {
      const updated = { ...prev, theme };
      storage.saveSettings(updated);
      return updated;
    });
  }, []);

  const setDifficulty = useCallback((difficulty: DifficultyLevel) => {
    haptics.tick();
    sound.playTap();
    setSettings((prev) => {
      const updated = { ...prev, difficulty };
      storage.saveSettings(updated);
      return updated;
    });
  }, []);

  const setControlMode = useCallback((controlMode: ControlMode) => {
    sound.playTap();
    setSettings((prev) => {
      const updated = { ...prev, controlMode };
      storage.saveSettings(updated);
      return updated;
    });
  }, []);

  const resetAllProgress = useCallback(
    (alsoDeleteCloud = false) => {
      storage.clearAllProgress();
      setProfile({ ...DEFAULT_PROFILE });
      setStats(createInitialGameStats());
      setUnlockedAchievements([]);
      setRecents([]);
      setFavorites([]);
      setDailyMissions(createDailyMissionState(getTodayDateKey()));
      setStreak({ ...DEFAULT_STREAK });
      setTournamentHistory([]);
      setTournamentMvpCounts(createEmptyMvpCounts());

      if (alsoDeleteCloud && authUser) {
        deleteCloudPlayerData(authUser)
          .then(() => {
            setLastSyncedAt(null);
            setSyncError(null);
            showToast('Local & cloud scores deleted');
          })
          .catch((err) => {
            showToast(`Local reset done, cloud delete failed: ${formatLeaderboardError(err)}`);
          });
      } else {
        showToast('All local scores & data deleted');
      }
    },
    [authUser, showToast]
  );

  const clearTournamentHistory = useCallback(() => {
    storage.saveTournamentHistory([]);
    setTournamentHistory([]);
    showToast('Tournament history cleared');
  }, [showToast]);

  const syncLeaderboardNow = useCallback(async () => {
    if (!authUser) return;
    setIsSyncingLeaderboard(true);
    setSyncError(null);
    try {
      const preferCloudIfExists = storage.getSyncedUid() !== authUser.uid;
      const res = await syncPlayerToLeaderboard(
        authUser,
        profile,
        stats,
        streak.bestStreak,
        { preferCloudIfExists }
      );
      applySyncResult(res, authUser.uid);
      setLastSyncedAt(Date.now());
      sound.playScore();
      if (res.restoredExistingCloud) {
        showToast(
          `Restored your cloud account (${res.mergedProfile.coins.toLocaleString()} coins)!`
        );
      } else if (res.pulledScores > 0 && res.syncedScores > 0) {
        showToast(
          `Synced! Pulled ${res.pulledScores} & uploaded ${res.syncedScores} scores`
        );
      } else if (res.pulledScores > 0) {
        showToast(`Restored ${res.pulledScores} cloud high scores to this device!`);
      } else {
        showToast(
          `Synced profile & ${res.totalHighScores} high scores to Global Leaderboard`
        );
      }
    } catch (err) {
      const friendly = formatLeaderboardError(err);
      setSyncError(friendly);
      showToast(friendly);
    } finally {
      setIsSyncingLeaderboard(false);
    }
  }, [applySyncResult, authUser, profile, stats, streak.bestStreak, showToast]);

  const signInGoogle = useCallback(async () => {
    setSyncError(null);
    let user: User | null = null;
    try {
      user = await signInWithGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      if (
        code !== 'auth/popup-closed-by-user' &&
        code !== 'auth/cancelled-popup-request' &&
        !msg.includes('popup-closed-by-user')
      ) {
        const friendly = formatLeaderboardError(err);
        setSyncError(friendly);
        showToast(friendly);
      }
      return;
    }

    if (!user) return; // Redirect flow started
    setAuthUser(user);
    autoSyncedUidRef.current = user.uid;
    setIsSyncingLeaderboard(true);
    try {
      const preferCloudIfExists = storage.getSyncedUid() !== user.uid;
      const res = await syncPlayerToLeaderboard(user, profile, stats, streak.bestStreak, {
        preferCloudIfExists,
      });
      applySyncResult(res, user.uid);
      setLastSyncedAt(Date.now());
      sound.playWin();
      if (res.restoredExistingCloud) {
        showToast(
          `Welcome back! Restored your account (${res.mergedProfile.coins.toLocaleString()} coins, ${res.totalHighScores} scores)`
        );
      } else if (res.pulledScores > 0) {
        showToast(
          `Signed in! Restored ${res.pulledScores} cloud scores & synced ${res.totalHighScores} total`
        );
      } else {
        showToast(`Signed in! Created your cloud profile with ${res.totalHighScores} scores.`);
      }
    } catch (err) {
      const friendly = formatLeaderboardError(err);
      setSyncError(friendly);
      showToast(`Signed in, but sync failed: ${friendly}`);
    } finally {
      setIsSyncingLeaderboard(false);
    }
  }, [applySyncResult, profile, stats, streak.bestStreak, showToast]);

  const signOutGoogleAccount = useCallback(async () => {
    await signOutGoogle();
    autoSyncedUidRef.current = null;
    setAuthUser(null);
    setLastSyncedAt(null);
    setSyncError(null);
    storage.clearAllProgress();
    setProfile({ ...DEFAULT_PROFILE });
    setStats(createInitialGameStats());
    setUnlockedAchievements([]);
    setRecents([]);
    setFavorites([]);
    setDailyMissions(createDailyMissionState(getTodayDateKey()));
    setStreak({ ...DEFAULT_STREAK });
    setTournamentHistory([]);
    setTournamentMvpCounts(createEmptyMvpCounts());
    showToast('Signed out — switched to local guest mode');
  }, [showToast]);

  // Tournament Management
  const startTournament = useCallback(
    (totalRounds: TournamentLength, gameQueue: GameId[]) => {
      const safeQueue = gameQueue.slice(0, totalRounds);
      if (safeQueue.length === 0) return;
      sound.playPowerUp();
      const firstGame = safeQueue[0];
      const gameLevels = safeQueue.map((id) => pickRandomTournamentLevel(id));
      const rival = pickAiRivalProfile();
      setActiveTournament({
        id: `t_${Date.now()}`,
        totalRounds,
        difficulty: settings.difficulty,
        gameQueue: safeQueue,
        gameLevels,
        currentRound: 1,
        playerWins: 0,
        aiWins: 0,
        draws: 0,
        roundResults: [],
        aiName: rival.name,
        aiAvatarId: rival.avatarId,
        phase: 'IN_MATCH',
        lastRound: null,
        bonusXpAwarded: 0,
      });
      setActiveTabState('tournament');
      setActiveGameId(firstGame);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [settings.difficulty]
  );

  const submitTournamentRound = useCallback(
    (playerScore: number, aiScore: number, winnerOverride?: 'player' | 'ai' | 'draw') => {
      setActiveTournament((prev) => {
        if (!prev || prev.phase !== 'IN_MATCH') return prev;
        const gameId = prev.gameQueue[prev.currentRound - 1];
        const level = prev.gameLevels[prev.currentRound - 1];
        const winner: 'player' | 'ai' | 'draw' =
          winnerOverride ??
          (playerScore > aiScore ? 'player' : aiScore > playerScore ? 'ai' : 'draw');

        const result: TournamentRoundResult = {
          round: prev.currentRound,
          gameId,
          level,
          playerScore,
          aiScore,
          winner,
        };

        if (winner === 'player') sound.playWin();
        else if (winner === 'ai') sound.playError();
        else sound.playScore();

        return {
          ...prev,
          playerWins: prev.playerWins + (winner === 'player' ? 1 : 0),
          aiWins: prev.aiWins + (winner === 'ai' ? 1 : 0),
          draws: prev.draws + (winner === 'draw' ? 1 : 0),
          roundResults: [...prev.roundResults, result],
          lastRound: result,
          phase: 'ROUND_RESULT',
        };
      });
      setActiveGameId(null);
      setActiveTabState('tournament');
    },
    []
  );

  const advanceTournamentRound = useCallback(() => {
    const prev = activeTournamentRef.current;
    if (!prev) return;

    if (prev.currentRound >= prev.totalRounds) {
      if (!savedTournamentIdsRef.current.has(prev.id)) {
        savedTournamentIdsRef.current.add(prev.id);
        const bonus = getTournamentBonusXp(prev.totalRounds, prev.playerWins, prev.aiWins);
        const { mvp, earnedBadges } = computeTournamentMvpSummary({
          totalRounds: prev.totalRounds,
          difficulty: prev.difficulty,
          playerWins: prev.playerWins,
          aiWins: prev.aiWins,
          draws: prev.draws,
          roundResults: prev.roundResults,
        });

        const curUnlocked = latestDataRef.current.unlockedAchievements;
        const newlyUnlocked = evaluateTournamentAchievements(earnedBadges, curUnlocked);
        const achievementXp = newlyUnlocked.reduce((sum, a) => sum + a.xpReward, 0);

        if (newlyUnlocked.length > 0) {
          const now = Date.now();
          const nextAch = [
            ...curUnlocked,
            ...newlyUnlocked.map((a) => ({ id: a.id, unlockedAt: now })),
          ];
          setUnlockedAchievements(nextAch);
          storage.saveAchievements(nextAch);
        }

        setProfile((p) => {
          const updated = { ...p, xp: p.xp + bonus + achievementXp };
          storage.saveProfile(updated);
          return updated;
        });

        if (earnedBadges.length > 0) {
          setTournamentMvpCounts((counts) => {
            const nextCounts = { ...counts };
            for (const badge of earnedBadges) {
              nextCounts[badge] = (nextCounts[badge] ?? 0) + 1;
            }
            storage.saveTournamentMvpCounts(nextCounts);
            return nextCounts;
          });
        }

        const outcome: 'player' | 'ai' | 'draw' =
          prev.playerWins > prev.aiWins
            ? 'player'
            : prev.aiWins > prev.playerWins
              ? 'ai'
              : 'draw';

        const historyEntry: TournamentHistoryEntry = {
          id: prev.id,
          completedAt: Date.now(),
          totalRounds: prev.totalRounds,
          difficulty: prev.difficulty,
          playerWins: prev.playerWins,
          aiWins: prev.aiWins,
          draws: prev.draws,
          outcome,
          aiName: prev.aiName,
          aiAvatarId: prev.aiAvatarId,
          bonusXpAwarded: bonus + achievementXp,
          mvp,
          earnedBadges,
          roundResults: prev.roundResults,
        };

        setTournamentHistory((hist) => {
          const updated = [historyEntry, ...hist.filter((h) => h.id !== prev.id)].slice(0, 30);
          storage.saveTournamentHistory(updated);
          return updated;
        });

        scheduleAutoSync();

        if (prev.playerWins > prev.aiWins) {
          sound.playAchievement();
        } else {
          sound.playTap();
        }

        setActiveTournament({
          ...prev,
          phase: 'FINAL_SUMMARY',
          bonusXpAwarded: bonus,
          mvp,
          earnedBadges,
        });
      }
      return;
    }

    const nextRound = prev.currentRound + 1;
    const nextGame = prev.gameQueue[nextRound - 1];
    sound.playTap();
    setActiveGameId(nextGame);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setActiveTournament({
      ...prev,
      currentRound: nextRound,
      phase: 'IN_MATCH',
    });
  }, [scheduleAutoSync]);

  const exitTournament = useCallback(() => {
    sound.playTap();
    setActiveTournament(null);
    setActiveGameId(null);
    exitGameFullscreen();
  }, [exitGameFullscreen]);

  const tournamentMatch = useMemo<TournamentMatchInfo | null>(() => {
    if (!activeTournament || activeTournament.phase !== 'IN_MATCH') return null;
    const gameId = activeTournament.gameQueue[activeTournament.currentRound - 1];
    if (!gameId || activeGameId !== gameId) return null;
    return {
      round: activeTournament.currentRound,
      totalRounds: activeTournament.totalRounds,
      gameId,
      level: activeTournament.gameLevels[activeTournament.currentRound - 1],
      aiName: activeTournament.aiName,
      aiAvatarId: activeTournament.aiAvatarId,
      playerWins: activeTournament.playerWins,
      aiWins: activeTournament.aiWins,
      difficulty: activeTournament.difficulty,
    };
  }, [activeTournament, activeGameId]);

  const lobbyMatch = useMemo<LobbyMatchInfo | null>(() => {
    if (!activeGameId) return null;
    if (
      onlineRoom &&
      (onlineRoom.status === 'playing' || onlineRoom.status === 'finished') &&
      onlineRoom.gameId === activeGameId &&
      authUser
    ) {
      const role: 'host' | 'guest' = onlineRoom.hostUid === authUser.uid ? 'host' : 'guest';
      const opponentName = role === 'host' ? onlineRoom.guestName || 'Opponent' : onlineRoom.hostName;
      const opponentAvatar =
        role === 'host' ? onlineRoom.guestAvatar || 'fox' : onlineRoom.hostAvatar;
      return {
        mode: 'online',
        lobbyType: onlineRoom.lobbyType,
        roomId: onlineRoom.roomId,
        roomName: onlineRoom.roomName,
        role,
        gameId: onlineRoom.gameId,
        difficulty: onlineRoom.difficulty,
        opponentName,
        opponentAvatar,
        opponentScore: role === 'host' ? onlineRoom.guestScore : onlineRoom.hostScore,
        opponentFinished: role === 'host' ? onlineRoom.guestFinished : onlineRoom.hostFinished,
        localScore: role === 'host' ? onlineRoom.hostScore : onlineRoom.guestScore,
        localFinished: role === 'host' ? onlineRoom.hostFinished : onlineRoom.guestFinished,
        matchRound: onlineRoom.matchRound,
        tourneyLength: onlineRoom.tourneyLength,
        tourneyIndex: onlineRoom.tourneyIndex,
        tourneyQueue: onlineRoom.tourneyQueue,
        hostWins: onlineRoom.hostWins,
        guestWins: onlineRoom.guestWins,
        status:
          onlineRoom.status === 'finished' || (onlineRoom.hostFinished && onlineRoom.guestFinished)
            ? 'finished'
            : 'playing',
        opponentLive: role === 'host' ? onlineRoom.guestLive : onlineRoom.hostLive,
        opponentLiveFrame: onlineOpponentFrame,
        opponentReaction: (() => {
          const serverOpp = role === 'host' ? onlineRoom.guestReaction : onlineRoom.hostReaction;
          if (remoteOnlineReaction && (!serverOpp || remoteOnlineReaction.seq >= serverOpp.seq)) {
            return remoteOnlineReaction;
          }
          return serverOpp;
        })(),
        localReaction:
          localOnlineReaction ?? (role === 'host' ? onlineRoom.hostReaction : onlineRoom.guestReaction),
      };
    }

    const hsRoom = hotspotState.room;
    if (
      hsRoom &&
      hotspotState.role &&
      (hsRoom.status === 'playing' || hsRoom.status === 'finished') &&
      hsRoom.gameId === activeGameId
    ) {
      const role = hotspotState.role;
      return {
        mode: 'hotspot',
        lobbyType: hsRoom.lobbyType,
        roomId: hsRoom.roomId,
        roomName: hsRoom.roomName,
        role,
        gameId: hsRoom.gameId,
        difficulty: hsRoom.difficulty,
        opponentName: role === 'host' ? hsRoom.guestName || 'Friend' : hsRoom.hostName,
        opponentAvatar: role === 'host' ? hsRoom.guestAvatar || 'fox' : hsRoom.hostAvatar,
        opponentScore: role === 'host' ? hsRoom.guestScore : hsRoom.hostScore,
        opponentFinished: role === 'host' ? hsRoom.guestFinished : hsRoom.hostFinished,
        localScore: role === 'host' ? hsRoom.hostScore : hsRoom.guestScore,
        localFinished: role === 'host' ? hsRoom.hostFinished : hsRoom.guestFinished,
        matchRound: hsRoom.matchRound,
        tourneyLength: hsRoom.tourneyLength,
        tourneyIndex: hsRoom.tourneyIndex,
        tourneyQueue: hsRoom.tourneyQueue,
        hostWins: hsRoom.hostWins,
        guestWins: hsRoom.guestWins,
        status:
          hsRoom.status === 'finished' || (hsRoom.hostFinished && hsRoom.guestFinished)
            ? 'finished'
            : 'playing',
        opponentLive: role === 'host' ? hsRoom.guestLive : hsRoom.hostLive,
        opponentLiveFrame: hotspotState.opponentLiveFrame,
        opponentReaction: role === 'host' ? hsRoom.guestReaction : hsRoom.hostReaction,
        localReaction: role === 'host' ? hsRoom.hostReaction : hsRoom.guestReaction,
      };
    }

    return null;
  }, [
    activeGameId,
    onlineRoom,
    authUser,
    onlineOpponentFrame,
    localOnlineReaction,
    remoteOnlineReaction,
    hotspotState.room,
    hotspotState.role,
    hotspotState.opponentLiveFrame,
  ]);

  const lobbyMatchRef = useRef<LobbyMatchInfo | null>(null);
  lobbyMatchRef.current = lobbyMatch;
  const lastLivePayloadKeyRef = useRef<string>('');

  const reportLobbyScore = useCallback(
    (score: number, finished: boolean) => {
      const active = lobbyMatchRef.current;
      if (!active) return;
      if (active.mode === 'online' && !finished && active.status !== 'playing') return;
      const now = Date.now();
      if (!finished && now - lastLobbyScoreSyncRef.current < 550) return;
      lastLobbyScoreSyncRef.current = now;

      if (active.mode === 'online') {
        void reportOnlineMatchScore({
          roomId: active.roomId,
          role: active.role,
          score,
          finished,
          opponentFinished: active.opponentFinished,
        }).catch(() => {
          // GameLayout retries finished score sync until localFinished === true
        });
      } else {
        hotspotLobby.reportMatchScore(score, finished);
      }
    },
    []
  );

  const reportLobbyLive = useCallback((live: LobbyLiveState, immediate = false) => {
    const active = lobbyMatchRef.current;
    if (!active) return;
    if (active.status !== 'playing' || active.localFinished) return;
    const now = Date.now();
    const throttleMs = active.mode === 'hotspot' ? 75 : 130;
    if (!immediate && now - lastLobbyLiveSyncRef.current < throttleMs) return;

    const payloadKey = `${active.roomId}:${active.matchRound}:${Math.round(live.x)}:${Math.round(live.y)}:${Math.round(live.x2 ?? -1)}:${Math.round(live.y2 ?? -1)}:${Math.round(live.bx ?? -1)}:${Math.round(live.by ?? -1)}:${Math.round(live.p ?? -1)}:${Math.round(live.s ?? -1)}:${Math.round(live.t ?? -1)}`;
    if (!immediate && payloadKey === lastLivePayloadKeyRef.current && now - lastLobbyLiveSyncRef.current < 600) {
      return;
    }

    lastLivePayloadKeyRef.current = payloadKey;
    lastLobbyLiveSyncRef.current = now;

    if (active.mode === 'online') {
      void reportOnlineLiveState({
        roomId: active.roomId,
        role: active.role,
        live,
      });
    } else {
      hotspotLobby.reportLiveState(live);
    }
  }, []);

  const reportLobbyLiveFrame = useCallback((frame: string) => {
    const active = lobbyMatchRef.current;
    if (!active || active.status !== 'playing' || active.localFinished) return;
    const now = Date.now();
    if (now - lastLobbyFrameSyncRef.current < 145) return;
    lastLobbyFrameSyncRef.current = now;
    if (active.mode === 'online') {
      onlineLivePeerRef.current?.sendFrame(frame);
    } else {
      hotspotLobby.reportLiveFrame(frame);
    }
  }, []);

  const sendLobbyReaction = useCallback(
    (emojiId: EmojiId) => {
      if (!profile.unlockedEmojis.includes(emojiId)) {
        showToast('Unlock this emoji in the Store first!');
        return;
      }
      sound.playTap();
      haptics.tap();
      if (onlineRoom && authUser) {
        const role: 'host' | 'guest' = onlineRoom.hostUid === authUser.uid ? 'host' : 'guest';
        const serverSeq =
          (role === 'host' ? onlineRoom.hostReaction?.seq : onlineRoom.guestReaction?.seq) ?? 0;
        const baseSeq = Math.max(onlineReactionSeqRef.current, serverSeq, 0);
        const seq = Math.min(9999999, Math.max(baseSeq + 1, Date.now() % 1000000));
        onlineReactionSeqRef.current = seq;
        const reaction: LobbyReaction = { id: emojiId, seq };
        setLocalOnlineReaction(reaction);
        onlineLivePeerRef.current?.sendReaction(reaction);
        void sendOnlineLobbyReaction({
          roomId: onlineRoom.roomId,
          role,
          emojiId,
          seq,
        }).catch((err) => {
          showToast(formatLeaderboardError(err));
        });
        return;
      }
      if (hotspotState.room) {
        hotspotLobby.sendReaction(emojiId);
      }
    },
    [profile.unlockedEmojis, onlineRoom, authUser, hotspotState.room, showToast]
  );

  const advanceLobbyTourneyRound = useCallback(async () => {
    if (onlineRoom && authUser && onlineRoom.hostUid === authUser.uid) {
      if (onlineRoom.lobbyType !== 'tournament') return;
      const nextIdx = onlineRoom.tourneyIndex + 1;
      if (nextIdx >= onlineRoom.tourneyQueue.length) return;
      const hostWon = onlineRoom.hostScore > onlineRoom.guestScore ? 1 : 0;
      const guestWon = onlineRoom.guestScore > onlineRoom.hostScore ? 1 : 0;
      const nextGameId = onlineRoom.tourneyQueue[nextIdx] ?? onlineRoom.gameId;
      await advanceOnlineTourneyRound({
        roomId: onlineRoom.roomId,
        nextIndex: nextIdx,
        nextGameId,
        hostWins: onlineRoom.hostWins + hostWon,
        guestWins: onlineRoom.guestWins + guestWon,
        nextMatchRound: onlineRoom.matchRound + 1,
      });
      return;
    }

    const hsRoom = hotspotState.room;
    if (hsRoom && hotspotState.role === 'host' && hsRoom.lobbyType === 'tournament') {
      const nextIdx = hsRoom.tourneyIndex + 1;
      if (nextIdx >= hsRoom.tourneyQueue.length) return;
      const hostWon = hsRoom.hostScore > hsRoom.guestScore ? 1 : 0;
      const guestWon = hsRoom.guestScore > hsRoom.hostScore ? 1 : 0;
      hotspotLobby.advanceTourneyRound(
        hsRoom.hostWins + hostWon,
        hsRoom.guestWins + guestWon
      );
    }
  }, [onlineRoom, authUser, hotspotState.room, hotspotState.role]);

  const rematchLobbyMatch = useCallback(async () => {
    if (onlineRoom && authUser && onlineRoom.hostUid === authUser.uid) {
      const isTourney = onlineRoom.lobbyType === 'tournament';
      const queue =
        isTourney && onlineRoom.tourneyQueue.length > 0
          ? onlineRoom.tourneyQueue
          : isTourney
            ? buildLobbyTourneyQueue(
                onlineRoom.hostPicks,
                onlineRoom.guestPicks,
                onlineRoom.tourneyLength
              )
            : [];
      const firstGame = isTourney && queue[0] ? queue[0] : onlineRoom.gameId;
      await startOnlineLobbyMatch({
        roomId: onlineRoom.roomId,
        gameId: firstGame,
        tourneyQueue: queue,
        tourneyIndex: 0,
        hostWins: 0,
        guestWins: 0,
        matchRound: onlineRoom.matchRound + 1,
      });
      return;
    }

    const hsRoom = hotspotState.room;
    if (hsRoom && hotspotState.role === 'host') {
      hotspotLobby.startMatch({ nextRound: hsRoom.matchRound + 1 });
    }
  }, [onlineRoom, authUser, hotspotState.room, hotspotState.role]);

  const returnToLobbyRoom = useCallback(async () => {
    sound.playTap();
    const active = lobbyMatchRef.current;
    launchedLobbyRoundRef.current = null;
    if (active) {
      dismissedLobbyRoundRef.current = `${active.mode}_${active.roomId}_${active.matchRound}_${active.tourneyIndex}`;
    }
    setActiveGameId(null);
    exitGameFullscreen();
    setActiveTabState('lobby');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    if (active && active.role === 'host') {
      if (active.mode === 'online') {
        try {
          await resetOnlineLobbyRoom({
            roomId: active.roomId,
            nextRound: active.matchRound + 1,
          });
        } catch {
          // Stay on Lobby tab even if reset races with disconnect
        }
      } else {
        hotspotLobby.resetToWaiting();
      }
    }
  }, [exitGameFullscreen]);

  const exitLobbyToArcade = useCallback(async () => {
    sound.playTap();
    const activeOnline = onlineRoom;
    const activeHotspot = hotspotState.room;
    launchedLobbyRoundRef.current = null;
    dismissedLobbyRoundRef.current = null;
    setActiveGameId(null);
    exitGameFullscreen();
    setActiveTabState('lobby');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    if (activeOnline && authUser) {
      const role: 'host' | 'guest' = activeOnline.hostUid === authUser.uid ? 'host' : 'guest';
      setActiveOnlineRoomId(null);
      setOnlineRoom(null);
      try {
        await leaveOnlineLobbyRoom({ roomId: activeOnline.roomId, role });
      } catch {
        // Best-effort cleanup
      }
    } else if (activeHotspot || hotspotState.phase !== 'idle') {
      hotspotLobby.leaveRoom();
    }
  }, [onlineRoom, authUser, hotspotState.room, hotspotState.phase, setActiveOnlineRoomId, exitGameFullscreen]);

  useEffect(() => {
    if (
      isGameFullscreen &&
      !activeGameId &&
      !activeTournament &&
      !activeOnlineRoomId &&
      hotspotState.phase === 'idle'
    ) {
      exitGameFullscreen();
    }
  }, [
    isGameFullscreen,
    activeGameId,
    activeTournament,
    activeOnlineRoomId,
    hotspotState.phase,
    exitGameFullscreen,
  ]);

  const openDownloadPage = useCallback(() => {
    sound.playTap();
    setActiveGameId(null);
    setShowDownloadPage(true);
    try {
      if (window.location.pathname !== '/download') {
        const qs = window.location.search;
        window.history.pushState(null, '', `/download${qs}`);
      }
    } catch {
      // Ignore history API errors in restricted webviews
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const closeDownloadPage = useCallback(() => {
    sound.playTap();
    setShowDownloadPage(false);
    try {
      if (isDownloadRoute()) {
        window.history.pushState(null, '', '/');
      }
    } catch {
      // Ignore history API errors in restricted webviews
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const requestConfirm = useCallback((options: ConfirmOptions) => {
    setConfirmDialog(options);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  return (
    <AppContext.Provider
      value={{
        activeTab,
        tabDirection,
        tabClickNonce,
        setActiveTab,
        requestedGamesCategory,
        openGamesCategory,
        clearRequestedGamesCategory,
        activeGameId,
        openGame,
        openRandomGame,
        closeGame,
        isGameFullscreen,
        toggleGameFullscreen,
        exitGameFullscreen,
        profile,
        updatePlayerName,
        setAvatar,
        purchaseAvatar,
        purchaseColorTheme,
        selectAccentColor,
        purchaseEmoji,
        swapEquippedEmojiSlot,
        stats,
        recents,
        favorites,
        toggleFavorite,
        unlockedAchievements,
        dailyMissions,
        streak,
        recordGameSession,
        markGameTested,
        claimDailyMission,
        settings,
        toggleSound,
        toggleHaptics,
        setTheme,
        setDifficulty,
        setControlMode,
        resetAllProgress,
        authUser,
        authLoading,
        isSyncingLeaderboard,
        lastSyncedAt,
        syncError,
        signInGoogle,
        signOutGoogleAccount,
        syncLeaderboardNow,
        activeTournament,
        tournamentMatch,
        tournamentHistory,
        tournamentMvpCounts,
        clearTournamentHistory,
        startTournament,
        submitTournamentRound,
        advanceTournamentRound,
        exitTournament,
        activeOnlineRoomId,
        onlineRoom,
        setActiveOnlineRoomId,
        enterOnlineRoom,
        hotspotState,
        lobbyMatch,
        reportLobbyScore,
        reportLobbyLive,
        reportLobbyLiveFrame,
        sendLobbyReaction,
        advanceLobbyTourneyRound,
        rematchLobbyMatch,
        returnToLobbyRoom,
        exitLobbyToArcade,
        toastMessage,
        showToast,
        showDownloadPage,
        openDownloadPage,
        closeDownloadPage,
        confirmDialog,
        requestConfirm,
        closeConfirm,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
