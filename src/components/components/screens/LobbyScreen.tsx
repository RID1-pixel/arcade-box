import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  ClipboardCopy,
  Crown,
  Gamepad2,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  SmilePlus,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  UserX,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EMOJI_MAP, EMOJI_OPTIONS, FREE_STARTER_EMOJIS } from '../../data/emojis';
import { GAME_MAP, GAMES } from '../../data/games';
import { getLobbyScreenMode, getLobbyScreenModeLabel } from '../../data/lobbyModes';
import { formatLeaderboardError } from '../../services/leaderboard';
import {
  buildLobbyTourneyQueue,
  createOnlineLobbyRoom,
  getMajorityPickCounts,
  joinOnlineLobbyRoom,
  kickOnlineGuest,
  leaveOnlineLobbyRoom,
  lookupOnlineLobbyRoom,
  OnlineLobbyRoom,
  startOnlineLobbyMatch,
  submitOnlineGuestPicks,
  subscribeOnlineLobbyRooms,
  updateOnlineLobbyConfig,
} from '../../services/lobby';
import {
  hotspotLobby,
  HotspotPasswordRequiredError,
  HotspotRoomState,
} from '../../services/hotspotLobby';
import { DifficultyLevel, EmojiId, GameId, LobbyFormat, LobbyMode, LobbyReaction, LobbyTourneyLength } from '../../types';
import { DIFFICULTY_LEVELS, getDifficultyMeta } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { getLevelFromXp } from '../../utils/progression';
import { sound } from '../../utils/sound';
import { PlayerAvatar } from '../ui/Avatars';
import { GameArtwork } from '../ui/GameArtwork';

const MIN_LOBBY_LEVEL = 5;

type UnifiedRoom = OnlineLobbyRoom | HotspotRoomState;

function QrImage({ value, label }: { value: string; label?: string }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    if (!value) {
      setDataUrl('');
      return;
    }
    QRCode.toDataURL(value, {
      errorCorrectionLevel: 'L',
      margin: 2,
      width: 260,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [value]);

  if (!value) return null;
  return (
    <div className="inline-flex flex-col items-center gap-2 rounded-2xl bg-white p-3.5 shadow-md border border-slate-200">
      {dataUrl ? (
        <img
          src={dataUrl}
          alt={label || 'Hotspot QR Code'}
          className="w-52 h-52 sm:w-56 sm:h-56 object-contain rounded-lg select-none"
        />
      ) : (
        <div className="w-52 h-52 flex items-center justify-center text-xs text-slate-500">
          Generating QR...
        </div>
      )}
      {label && (
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
          {label}
        </span>
      )}
    </div>
  );
}



function GameSelectorModal({
  title,
  selected,
  maxCount,
  accentColor = 'blue',
  disabledIds,
  disabledLabel = 'Taken',
  onConfirm,
  onClose,
}: {
  title: string;
  selected: GameId[];
  maxCount: number;
  accentColor?: 'blue' | 'red';
  disabledIds?: GameId[];
  disabledLabel?: string;
  onConfirm: (picks: GameId[]) => void;
  onClose: () => void;
}) {
  const isRed = accentColor === 'red';
  const [queryText, setQueryText] = useState('');
  const disabledSet = useMemo(() => new Set(disabledIds ?? []), [disabledIds]);
  const [picks, setPicks] = useState<GameId[]>(
    selected.filter((id) => !disabledSet.has(id)).slice(0, maxCount)
  );

  const filteredGames = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return GAMES;
    return GAMES.filter(
      (g) =>
        g.title.toLowerCase().includes(q) || g.category.toLowerCase().includes(q)
    );
  }, [queryText]);

  const toggleGame = (id: GameId) => {
    if (disabledSet.has(id)) return;
    sound.playTap();
    if (maxCount === 1) {
      setPicks([id]);
      onConfirm([id]);
      return;
    }
    setPicks((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= maxCount) return prev;
      return [...prev, id];
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[86vh] flex flex-col rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">{title}</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {maxCount === 1
                ? 'Choose a game for this room'
                : `Selected ${picks.length}/${maxCount} games`}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search 90 arcade games..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 gap-2.5 pr-1">
          {filteredGames.map((g) => {
            const isSel = picks.includes(g.id);
            const isDisabled = disabledSet.has(g.id);
            const idx = picks.indexOf(g.id);
            return (
              <button
                key={g.id}
                type="button"
                disabled={isDisabled}
                onClick={() => toggleGame(g.id)}
                className={`group relative text-left rounded-2xl p-2 border transition ${
                  isDisabled
                    ? 'border-blue-500/25 bg-blue-500/5 opacity-50 cursor-not-allowed'
                    : isSel
                      ? isRed
                        ? 'border-rose-500 bg-rose-50/70 dark:bg-rose-500/15 ring-2 ring-rose-500/40'
                        : 'border-blue-500 bg-blue-50/70 dark:bg-blue-500/15 ring-2 ring-blue-500/40'
                      : isRed
                        ? 'border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] hover:border-rose-400'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50/60 dark:bg-white/[0.03] hover:border-blue-400'
                }`}
              >
                <div className="aspect-[16/11] w-full rounded-xl overflow-hidden bg-slate-950 mb-1.5 relative">
                  <GameArtwork gameId={g.id} className="w-full h-full" />
                  {isDisabled && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-extrabold uppercase">
                      {disabledLabel}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {g.title}
                  </span>
                  {isSel && (
                    <span
                      className={`shrink-0 w-5 h-5 rounded-full text-white text-[10px] font-black flex items-center justify-center ${
                        isRed ? 'bg-rose-600' : 'bg-blue-600'
                      }`}
                    >
                      {maxCount === 1 ? <Check className="w-3 h-3" /> : idx + 1}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {g.category}
                  </span>
                  <span
                    className={`text-[9px] font-bold ${
                      getLobbyScreenMode(g.id) === 'same'
                        ? 'text-sky-600 dark:text-sky-400'
                        : getLobbyScreenMode(g.id) === 'mini'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {getLobbyScreenModeLabel(getLobbyScreenMode(g.id))}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {maxCount > 1 && (
          <div className="pt-3 mt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setPicks([])}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              Clear Picks
            </button>
            <button
              type="button"
              onClick={() => onConfirm(picks)}
              disabled={picks.length === 0}
              className={`px-5 py-2 rounded-xl disabled:opacity-40 text-white text-xs font-extrabold shadow-lg ${
                isRed
                  ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-600/25'
                  : 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/25'
              }`}
            >
              Save {picks.length}/{maxCount} Picks
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function LobbyScreen() {
  const {
    profile,
    authUser,
    authLoading,
    signInGoogle,
    activeOnlineRoomId,
    onlineRoom,
    enterOnlineRoom,
    setActiveOnlineRoomId,
    hotspotState,
    openGame,
    sendLobbyReaction,
    swapEquippedEmojiSlot,
    setActiveTab,
    advanceLobbyTourneyRound,
    rematchLobbyMatch,
    returnToLobbyRoom,
    settings,
    showToast,
  } = useApp();

  const [showEmojiLoadout, setShowEmojiLoadout] = useState(false);
  const [selectedEmojiSlot, setSelectedEmojiSlot] = useState(0);

  const unlockedEmojiOptions = useMemo(
    () => EMOJI_OPTIONS.filter((opt) => profile.unlockedEmojis.includes(opt.id)),
    [profile.unlockedEmojis]
  );
  const equippedEmojiIds: EmojiId[] = useMemo(() => {
    const base = (profile.equippedEmojis ?? FREE_STARTER_EMOJIS).filter((id) =>
      profile.unlockedEmojis.includes(id)
    );
    const out = Array.from(new Set<EmojiId>(base)).slice(0, 5);
    for (const fb of profile.unlockedEmojis) {
      if (out.length >= 5) break;
      if (!out.includes(fb)) out.push(fb);
    }
    return out;
  }, [profile.equippedEmojis, profile.unlockedEmojis]);

  const renderEmojiLoadoutBar = (subtitle = 'Pick which 5 emojis you carry into every match:') => (
    <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SmilePlus className="w-4 h-4 text-amber-500 shrink-0" />
          <div>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
              My 5 Game Emojis
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {equippedEmojiIds.map((eid, idx) => {
            const opt = EMOJI_MAP[eid];
            if (!opt) return null;
            return (
              <button
                key={`${eid}-${idx}`}
                type="button"
                onClick={() => {
                  setSelectedEmojiSlot(idx);
                  setShowEmojiLoadout(true);
                }}
                title={`Slot ${idx + 1}: ${opt.label} (Click to swap)`}
                className={`w-8 h-8 rounded-xl border flex items-center justify-center text-base transition cursor-pointer ${
                  showEmojiLoadout && selectedEmojiSlot === idx
                    ? 'bg-blue-600/20 border-blue-500 ring-2 ring-blue-500/40'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-white/15 hover:border-blue-400'
                }`}
              >
                {opt.char}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowEmojiLoadout((v) => !v)}
            className="ml-1 px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold transition cursor-pointer"
          >
            {showEmojiLoadout ? 'Done' : 'Swap'}
          </button>
        </div>
      </div>

      {showEmojiLoadout && (
        <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-blue-600 dark:text-sky-400">
              1. Pick a slot (Slot {selectedEmojiSlot + 1} selected) → 2. Tap any unlocked emoji below:
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('store')}
              className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              Buy More in Store →
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {unlockedEmojiOptions.map((opt) => {
              const slotIdx = equippedEmojiIds.indexOf(opt.id);
              const isInSelected = slotIdx === selectedEmojiSlot;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => swapEquippedEmojiSlot(selectedEmojiSlot, opt.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    isInSelected
                      ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                      : slotIdx >= 0
                        ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-blue-400'
                  }`}
                >
                  <span className="text-base leading-none">{opt.char}</span>
                  <span>{opt.label}</span>
                  {slotIdx >= 0 && (
                    <span className="text-[10px] font-mono opacity-80">#{slotIdx + 1}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  const levelInfo = getLevelFromXp(profile.xp);
  const isUnlocked = levelInfo.level >= MIN_LOBBY_LEVEL;

  const [mode, setMode] = useState<LobbyMode>(() =>
    hotspotState.phase !== 'idle' && !activeOnlineRoomId ? 'hotspot' : 'online'
  );
  const [waitingRooms, setWaitingRooms] = useState<OnlineLobbyRoom[]>([]);
  const [roomsError, setRoomsError] = useState<string | null>(null);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Room Creation Modal / Panel State
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [roomNameInput, setRoomNameInput] = useState(`${profile.name}'s Arena`);
  const [roomPassInput, setRoomPassInput] = useState('');
  const [createFormat, setCreateFormat] = useState<LobbyFormat>('single');
  const [createTourneyLen, setCreateTourneyLen] = useState<LobbyTourneyLength>(5);
  const [createGameId, setCreateGameId] = useState<GameId>('brickbreaker');
  const [createHostPicks, setCreateHostPicks] = useState<GameId[]>(['brickbreaker', 'goalrush', 'cyberdash']);
  const [createDifficulty, setCreateDifficulty] = useState<DifficultyLevel>(settings.difficulty);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Join by Code / IP Prompt / Password Prompt
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [hotspotIpInput, setHotspotIpInput] = useState('');
  const [passwordModalRoom, setPasswordModalRoom] = useState<
    | { kind: 'online'; room: OnlineLobbyRoom }
    | { kind: 'hotspot_ip'; targetHost: string; roomId: string; roomName: string }
    | null
  >(null);
  const [passwordAttempt, setPasswordAttempt] = useState('');

  // Timed emoji popups inside connected lobby room
  const [hostBubbleRx, setHostBubbleRx] = useState<LobbyReaction | null>(null);
  const [guestBubbleRx, setGuestBubbleRx] = useState<LobbyReaction | null>(null);
  const lastHostLobbySeqRef = useRef(0);
  const lastGuestLobbySeqRef = useRef(0);

  // Game Picker Modal
  const [pickerTarget, setPickerTarget] = useState<
    | null
    | 'create_single'
    | 'create_tourney'
    | 'room_single'
    | 'room_host_picks'
    | 'room_guest_picks'
  >(null);

  // Auto-switch view when an active room exists
  useEffect(() => {
    if (onlineRoom || activeOnlineRoomId) {
      setMode('online');
    } else if (hotspotState.phase !== 'idle') {
      setMode('hotspot');
    }
  }, [onlineRoom, activeOnlineRoomId, hotspotState.phase]);

  // Refresh LAN IP & open Wi-Fi Hotspot rooms while viewing Wi-Fi Hotspot tab
  useEffect(() => {
    if (!isUnlocked || mode !== 'hotspot') return;
    void hotspotLobby.refreshNetworkDiscovery();
    if (hotspotState.phase === 'idle') {
      const id = window.setInterval(() => {
        void hotspotLobby.refreshNetworkDiscovery();
      }, 5000);
      return () => window.clearInterval(id);
    }
  }, [isUnlocked, mode, hotspotState.phase]);

  // Pre-fill detected shared IP in challenger input if blank
  useEffect(() => {
    if (
      !hotspotIpInput &&
      hotspotState.primaryIp &&
      hotspotState.primaryIp !== '127.0.0.1' &&
      hotspotState.primaryIp !== 'localhost'
    ) {
      setHotspotIpInput(hotspotState.primaryIp);
    }
  }, [hotspotIpInput, hotspotState.primaryIp]);

  // Subscribe to waiting Online rooms when in Online browse mode
  useEffect(() => {
    if (!isUnlocked || mode !== 'online' || !authUser || onlineRoom || activeOnlineRoomId) {
      return;
    }
    setLoadingRooms(true);
    setRoomsError(null);
    const unsub = subscribeOnlineLobbyRooms(
      (rooms) => {
        setWaitingRooms(rooms);
        setRoomsError(null);
        setLoadingRooms(false);
      },
      (err) => {
        setRoomsError(formatLeaderboardError(err));
        setLoadingRooms(false);
      }
    );
    return () => unsub();
  }, [isUnlocked, mode, authUser, onlineRoom, activeOnlineRoomId]);

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        haptics.tap();
        sound.playTap();
        showToast(`${label} copied.`);
      } catch {
        showToast('Could not copy automatically.');
      }
    },
    [showToast]
  );

  // Create Online or Hotspot room
  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyAction) return;
    setBusyAction('create');
    try {
      const { hostQuota } = getMajorityPickCounts(createTourneyLen);
      const validPicks = createHostPicks.slice(0, hostQuota);
      const safePicks =
        validPicks.length >= hostQuota
          ? validPicks
          : [
              ...validPicks,
              ...GAMES.map((g) => g.id).filter((id) => !validPicks.includes(id)),
            ].slice(0, hostQuota);

      if (mode === 'online') {
        if (!authUser) {
          showToast('Sign in with Google to host an Online room.');
          setBusyAction(null);
          return;
        }
        const room = await createOnlineLobbyRoom({
          user: authUser,
          profile,
          roomName: roomNameInput,
          password: roomPassInput,
          lobbyType: createFormat,
          tourneyLength: createTourneyLen,
          gameId: createGameId,
          hostPicks: safePicks,
          difficulty: createDifficulty,
        });
        enterOnlineRoom(room);
        setShowCreateModal(false);
        haptics.win();
        sound.playPowerUp();
        showToast(`Room #${room.roomId} created!`);
      } else {
        await hotspotLobby.createHostRoom({
          roomName: roomNameInput,
          password: roomPassInput,
          hostName: profile.name,
          hostAvatar: profile.avatarId,
          lobbyType: createFormat,
          tourneyLength: createTourneyLen,
          gameId: createGameId,
          hostPicks: safePicks,
          difficulty: createDifficulty,
        });
        setShowCreateModal(false);
        haptics.win();
        sound.playPowerUp();
        const ip = hotspotLobby.getSnapshot().primaryIp;
        showToast(
          ip && ip !== '127.0.0.1'
            ? `Hotspot room ready at IP ${ip}!`
            : 'Wi-Fi Hotspot room ready!'
        );
      }
    } catch (err) {
      showToast(formatLeaderboardError(err));
    } finally {
      setBusyAction(null);
    }
  };

  // Join Online room
  const attemptOnlineJoin = async (room: OnlineLobbyRoom, pass: string) => {
    if (!authUser) {
      showToast('Sign in with Google first.');
      return;
    }
    setBusyAction(`join-${room.roomId}`);
    try {
      const joined = await joinOnlineLobbyRoom({
        user: authUser,
        profile,
        room,
        passwordAttempt: pass,
        allowHostRejoin: true,
      });
      enterOnlineRoom(joined);
      setPasswordModalRoom(null);
      setPasswordAttempt('');
      haptics.win();
      sound.playPowerUp();
      showToast(`Joined ${joined.roomName}!`);
    } catch (err) {
      showToast(formatLeaderboardError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleLookupOnlineCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !joinCodeInput.trim()) return;
    setBusyAction('lookup');
    try {
      const found = await lookupOnlineLobbyRoom(joinCodeInput);
      if (!found) {
        showToast('No Online room found with that 6-character code.');
        return;
      }
      if (found.passwordProtected && found.hostUid !== authUser.uid && found.guestUid !== authUser.uid) {
        setPasswordModalRoom({ kind: 'online', room: found });
        setPasswordAttempt('');
      } else {
        await attemptOnlineJoin(found, '');
      }
    } catch (err) {
      showToast(formatLeaderboardError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const connectHotspotIpRoom = useCallback(
    async (ipOrHost: string, roomId?: string) => {
      const target = ipOrHost.trim() || hotspotState.primaryIp;
      if (!target) {
        showToast('Enter or select a Host IP address first.');
        return;
      }
      setBusyAction('hotspot-ip');
      try {
        await hotspotLobby.connectToIpAndJoin({
          ipOrHost: target,
          roomId,
          passwordAttempt: '',
          guestName: profile.name,
          guestAvatar: profile.avatarId,
        });
        haptics.win();
        sound.playPowerUp();
        showToast(`Connected to ${target}!`);
      } catch (err) {
        if (err instanceof HotspotPasswordRequiredError) {
          setPasswordModalRoom({
            kind: 'hotspot_ip',
            targetHost: err.targetHost,
            roomId: err.roomId,
            roomName: err.roomName,
          });
          setPasswordAttempt('');
        } else {
          showToast(err instanceof Error ? err.message : 'Unable to connect to that IP address.');
        }
      } finally {
        setBusyAction(null);
      }
    },
    [hotspotState.primaryIp, profile.avatarId, profile.name, showToast]
  );

  const handleJoinHotspotByIp = async (e: React.FormEvent) => {
    e.preventDefault();
    await connectHotspotIpRoom(hotspotIpInput);
  };

  const handlePasteIp = async () => {
    try {
      const raw = await navigator.clipboard.readText();
      if (raw && raw.trim()) {
        setHotspotIpInput(raw.trim());
        haptics.tap();
        sound.playTap();
        void hotspotLobby.refreshNetworkDiscovery(raw.trim());
      } else {
        showToast('Clipboard is empty.');
      }
    } catch {
      showToast('Tap inside the IP field to paste.');
    }
  };

  // Determine Active Connected Room (Online OR Hotspot)
  const activeMode: LobbyMode | null = onlineRoom
    ? 'online'
    : hotspotState.phase === 'connected' && hotspotState.room
      ? 'hotspot'
      : null;

  const activeRoom: UnifiedRoom | null =
    activeMode === 'online'
      ? onlineRoom
      : activeMode === 'hotspot'
        ? hotspotState.room
        : null;

  const isHost = useMemo(() => {
    if (!activeRoom || !activeMode) return false;
    if (activeMode === 'online') {
      return Boolean(authUser && (activeRoom as OnlineLobbyRoom).hostUid === authUser.uid);
    }
    return hotspotState.role === 'host';
  }, [activeMode, activeRoom, authUser, hotspotState.role]);

  // Animate timed emoji bubbles in active lobby room cards
  const activeRoomHostRxId = activeRoom?.hostReaction?.id;
  const activeRoomHostRxSeq = activeRoom?.hostReaction?.seq ?? 0;
  useEffect(() => {
    if (!activeRoomHostRxId || activeRoomHostRxSeq <= 0) {
      if (activeRoomHostRxSeq === 0) {
        lastHostLobbySeqRef.current = 0;
        setHostBubbleRx(null);
      }
      return;
    }
    if (activeRoomHostRxSeq === lastHostLobbySeqRef.current) return;
    lastHostLobbySeqRef.current = activeRoomHostRxSeq;
    setHostBubbleRx({ id: activeRoomHostRxId, seq: activeRoomHostRxSeq });
    const t = window.setTimeout(() => {
      setHostBubbleRx((cur) => (cur?.seq === activeRoomHostRxSeq ? null : cur));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [activeRoomHostRxId, activeRoomHostRxSeq]);

  const activeRoomGuestRxId = activeRoom?.guestReaction?.id;
  const activeRoomGuestRxSeq = activeRoom?.guestReaction?.seq ?? 0;
  useEffect(() => {
    if (!activeRoomGuestRxId || activeRoomGuestRxSeq <= 0) {
      if (activeRoomGuestRxSeq === 0) {
        lastGuestLobbySeqRef.current = 0;
        setGuestBubbleRx(null);
      }
      return;
    }
    if (activeRoomGuestRxSeq === lastGuestLobbySeqRef.current) return;
    lastGuestLobbySeqRef.current = activeRoomGuestRxSeq;
    setGuestBubbleRx({ id: activeRoomGuestRxId, seq: activeRoomGuestRxSeq });
    const t = window.setTimeout(() => {
      setGuestBubbleRx((cur) => (cur?.seq === activeRoomGuestRxSeq ? null : cur));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [activeRoomGuestRxId, activeRoomGuestRxSeq]);

  // Locked below Level 5
  if (!isUnlocked) {
    const pct = Math.min(100, Math.round((levelInfo.level / MIN_LOBBY_LEVEL) * 100));
    return (
      <div className="max-w-3xl mx-auto px-4 pt-5 pb-28">
        <div className="rounded-3xl bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-white/10 p-7 text-center shadow-xl space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/30">
            <Lock className="w-8 h-8" />
          </div>
          <div>
            <span className="inline-block px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider bg-blue-500/10 text-blue-600 dark:text-blue-400">
              Unlock at Level {MIN_LOBBY_LEVEL}
            </span>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white mt-2">
              Multiplayer Arena Locked
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mt-1">
              Play solo games or AI tournaments to reach Level {MIN_LOBBY_LEVEL} and unlock 1v1
              Online Cloud Rooms and Offline Wi-Fi Hotspot Battles.
            </p>
          </div>
          <div className="max-w-xs mx-auto space-y-1.5">
            <div className="flex justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>Current: Level {levelInfo.level}</span>
              <span>Goal: Level {MIN_LOBBY_LEVEL}</span>
            </div>
            <div className="h-3 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-500 to-cyan-400 transition-all"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Render Active Room Screen (Connected Online or Hotspot)
  if (activeRoom && activeMode) {
    const hasGuest =
      activeMode === 'online'
        ? Boolean((activeRoom as OnlineLobbyRoom).guestUid)
        : Boolean(activeRoom.guestName);
    const gameMeta = GAME_MAP[activeRoom.gameId] ?? GAMES[0];
    const diffMeta = getDifficultyMeta(activeRoom.difficulty);
    const { hostQuota, guestQuota } = getMajorityPickCounts(activeRoom.tourneyLength);
    const isTourney = activeRoom.lobbyType === 'tournament';
    const previewQueue = isTourney
      ? activeRoom.tourneyQueue.length > 0
        ? activeRoom.tourneyQueue
        : buildLobbyTourneyQueue(
            activeRoom.hostPicks,
            activeRoom.guestPicks,
            activeRoom.tourneyLength
          )
      : [activeRoom.gameId];

    // Only the Blue Host can control both sides and trigger start
    const canHostStart = isHost && hasGuest && activeRoom.status === 'waiting';

    const handleLeaveActiveRoom = async () => {
      if (activeMode === 'online') {
        try {
          await leaveOnlineLobbyRoom({
            roomId: activeRoom.roomId,
            role: isHost ? 'host' : 'guest',
          });
        } catch {
          // Ensure local exit even if already deleted
        }
        setActiveOnlineRoomId(null);
      } else {
        hotspotLobby.leaveRoom();
      }
      haptics.tap();
      sound.playTap();
    };

    const handleStartMatch = async () => {
      if (!isHost || !hasGuest) return;
      const pool = GAMES.map((g) => g.id);
      const filledHostPicks =
        activeRoom.hostPicks.length >= hostQuota
          ? activeRoom.hostPicks.slice(0, hostQuota)
          : [
              ...activeRoom.hostPicks,
              ...pool.filter((id) => !activeRoom.hostPicks.includes(id)),
            ].slice(0, hostQuota);
      const filledGuestPicks =
        activeRoom.guestPicks.length >= guestQuota
          ? activeRoom.guestPicks.slice(0, guestQuota)
          : [
              ...activeRoom.guestPicks,
              ...pool.filter((id) => !activeRoom.guestPicks.includes(id) && !filledHostPicks.includes(id)),
              ...pool,
            ].slice(0, guestQuota);

      const queue = isTourney
        ? buildLobbyTourneyQueue(filledHostPicks, filledGuestPicks, activeRoom.tourneyLength)
        : [];
      const firstGame = isTourney && queue[0] ? queue[0] : activeRoom.gameId;
      const nextRound = (activeRoom.matchRound ?? 1) + 1;
      if (activeMode === 'online') {
        try {
          await startOnlineLobbyMatch({
            roomId: activeRoom.roomId,
            gameId: firstGame,
            hostPicks: isTourney ? filledHostPicks : activeRoom.hostPicks,
            guestPicks: isTourney ? filledGuestPicks : activeRoom.guestPicks,
            tourneyQueue: queue,
            tourneyIndex: 0,
            hostWins: 0,
            guestWins: 0,
            matchRound: nextRound,
          });
          haptics.win();
          sound.playPowerUp();
        } catch (err) {
          showToast(formatLeaderboardError(err));
        }
      } else {
        hotspotLobby.startMatch({ nextRound });
        haptics.win();
        sound.playPowerUp();
      }
    };

    const handleUpdateHostConfig = async (patch: {
      lobbyType?: LobbyFormat;
      tourneyLength?: LobbyTourneyLength;
      gameId?: GameId;
      difficulty?: DifficultyLevel;
      hostPicks?: GameId[];
      guestPicks?: GameId[];
    }) => {
      if (!isHost) return;
      const nextType = patch.lobbyType ?? activeRoom.lobbyType;
      const nextLen = patch.tourneyLength ?? activeRoom.tourneyLength;
      const nextDiff = patch.difficulty ?? activeRoom.difficulty;
      const { hostQuota: nextHostQuota, guestQuota: nextGuestQuota } = getMajorityPickCounts(nextLen);
      let nextHostPicks = patch.hostPicks ?? activeRoom.hostPicks;
      if (nextType === 'tournament' && nextHostPicks.length < nextHostQuota) {
        const pool = GAMES.map((g) => g.id).filter((id) => !nextHostPicks.includes(id));
        nextHostPicks = [...nextHostPicks, ...pool].slice(0, nextHostQuota);
      } else if (nextHostPicks.length > nextHostQuota) {
        nextHostPicks = nextHostPicks.slice(0, nextHostQuota);
      }
      let nextGuestPicks = patch.guestPicks ?? activeRoom.guestPicks;
      if (nextGuestPicks.length > nextGuestQuota) {
        nextGuestPicks = nextGuestPicks.slice(0, nextGuestQuota);
      }
      const nextGame =
        patch.gameId ?? (nextType === 'tournament' && nextHostPicks[0] ? nextHostPicks[0] : activeRoom.gameId);

      if (activeMode === 'online') {
        try {
          await updateOnlineLobbyConfig({
            roomId: activeRoom.roomId,
            lobbyType: nextType,
            tourneyLength: nextLen,
            gameId: nextGame,
            difficulty: nextDiff,
            hostPicks: nextHostPicks,
            guestPicks: nextGuestPicks,
          });
        } catch (err) {
          showToast(formatLeaderboardError(err));
        }
      } else {
        hotspotLobby.updateRoomConfig({
          lobbyType: nextType,
          tourneyLength: nextLen,
          gameId: nextGame,
          difficulty: nextDiff,
          hostPicks: nextHostPicks,
          guestPicks: nextGuestPicks,
        });
      }
    };

    const handleSaveGuestPicks = async (picks: GameId[]) => {
      if (isHost || activeRoom.status !== 'waiting') return;
      const clean = picks.filter((id) => !activeRoom.hostPicks.includes(id)).slice(0, guestQuota);
      if (activeMode === 'online') {
        try {
          await submitOnlineGuestPicks({
            roomId: activeRoom.roomId,
            guestPicks: clean,
            guestReady: true,
          });
          haptics.tap();
          sound.playTap();
          showToast(`Saved ${clean.length}/${guestQuota} Challenger picks.`);
        } catch (err) {
          showToast(formatLeaderboardError(err));
        }
      } else {
        hotspotLobby.submitGuestPicks(clean, true);
        haptics.tap();
        sound.playTap();
        showToast(`Saved ${clean.length}/${guestQuota} Challenger picks.`);
      }
    };

    return (
      <div className="max-w-4xl mx-auto px-4 pt-5 pb-28 space-y-4">
        {/* Room Header — Blue for Host, Red for Challenger */}
        <div
          className={`rounded-3xl bg-white dark:bg-slate-900 border-2 p-5 shadow-lg ${
            isHost ? 'border-blue-500/45' : 'border-rose-500/45'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-md ${
                  isHost
                    ? 'bg-gradient-to-br from-blue-600 to-indigo-600 shadow-blue-600/30'
                    : 'bg-gradient-to-br from-rose-600 to-red-600 shadow-rose-600/30'
                }`}
              >
                {activeMode === 'online' ? <Globe className="w-5 h-5" /> : <Wifi className="w-5 h-5" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-lg font-black text-slate-900 dark:text-white truncate">
                    {activeRoom.roomName}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider text-white ${
                      isHost ? 'bg-blue-600' : 'bg-rose-600'
                    }`}
                  >
                    {isHost ? 'Blue Host' : 'Red Challenger'}
                  </span>
                  {activeRoom.passwordProtected && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold">
                      <Lock className="w-3 h-3" /> Locked
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <button
                    type="button"
                    onClick={() => handleCopyText(activeRoom.roomId, 'Room code')}
                    className={`inline-flex items-center gap-1 font-mono font-bold hover:underline ${
                      isHost ? 'text-blue-600 dark:text-sky-400' : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    #{activeRoom.roomId}
                    <ClipboardCopy className="w-3 h-3" />
                  </button>
                  <span>•</span>
                  <span>{activeMode === 'online' ? 'Online Cloud Room' : 'Wi-Fi Hotspot P2P'}</span>
                  <span>•</span>
                  <span>Round {activeRoom.matchRound}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLeaveActiveRoom}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-white/10"
            >
              <LogOut className="w-3.5 h-3.5" />
              {isHost ? 'Close Room' : 'Leave Room'}
            </button>
          </div>

          {/* Players Versus Row — Host is ALWAYS Blue, Challenger is ALWAYS Red */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
            {/* Blue Host Card */}
            <div className="relative rounded-2xl bg-blue-500/10 border-2 border-blue-500/50 p-3.5 flex items-center justify-between gap-3">
              {hostBubbleRx && EMOJI_MAP[hostBubbleRx.id] && (
                <div
                  key={`host-rx-${hostBubbleRx.seq}`}
                  className={`absolute -top-4 right-4 z-10 px-2.5 py-1 rounded-2xl bg-slate-950/95 border border-blue-400/70 shadow-lg flex items-center gap-1 ${
                    EMOJI_MAP[hostBubbleRx.id].animClass
                  }`}
                >
                  <span className="text-xl leading-none">{EMOJI_MAP[hostBubbleRx.id].char}</span>
                </div>
              )}
              <div className="flex items-center gap-3 min-w-0">
                <PlayerAvatar avatarId={activeRoom.hostAvatar} size={44} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                    <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {activeRoom.hostName}
                    </span>
                    {isHost && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-blue-600 text-white">
                        You
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold text-blue-600 dark:text-sky-400">
                    Host (Blue) {isTourney ? `• ${activeRoom.hostWins} Wins` : ''}
                  </span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white text-[11px] font-extrabold shrink-0">
                Host Control
              </span>
            </div>

            {/* Red Challenger Card */}
            <div className="relative rounded-2xl bg-rose-500/10 border-2 border-rose-500/50 p-3.5 flex items-center justify-between gap-3">
              {hasGuest && guestBubbleRx && EMOJI_MAP[guestBubbleRx.id] && (
                <div
                  key={`guest-rx-${guestBubbleRx.seq}`}
                  className={`absolute -top-4 right-4 z-10 px-2.5 py-1 rounded-2xl bg-slate-950/95 border border-rose-400/70 shadow-lg flex items-center gap-1 ${
                    EMOJI_MAP[guestBubbleRx.id].animClass
                  }`}
                >
                  <span className="text-xl leading-none">{EMOJI_MAP[guestBubbleRx.id].char}</span>
                </div>
              )}
              {hasGuest ? (
                <>
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar avatarId={activeRoom.guestAvatar || 'fox'} size={44} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Swords className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                        <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          {activeRoom.guestName}
                        </span>
                        {!isHost && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white">
                            You
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                        Challenger (Red) {isTourney ? `• ${activeRoom.guestWins} Wins` : ''}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold">
                      Connected
                    </span>
                    {isHost && activeMode === 'online' && activeRoom.status === 'waiting' && (
                      <button
                        type="button"
                        onClick={() => void kickOnlineGuest(activeRoom.roomId)}
                        title="Remove challenger"
                        className="p-1.5 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500/25"
                      >
                        <UserX className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-3 w-full">
                  <div className="w-10 h-10 rounded-full border-2 border-dashed border-rose-400/60 flex items-center justify-center text-rose-400">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-rose-600 dark:text-rose-300">
                      Waiting for Red Challenger...
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {activeMode === 'hotspot' ? (
                        <>
                          Connect to IP{' '}
                          <span className="font-mono font-bold">
                            {hotspotState.primaryIp || (activeRoom as HotspotRoomState).hostIp}
                          </span>
                        </>
                      ) : (
                        <>
                          Share Room Code{' '}
                          <span className="font-mono font-bold">#{activeRoom.roomId}</span>
                        </>
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Pre-match 5-Emoji Loadout Swapper (available before host starts) */}
          {activeRoom.status === 'waiting' && (
            <div className="mt-4">
              {renderEmojiLoadoutBar('Swap your 5 match emojis before the host starts:')}
            </div>
          )}

          {/* Live Animated Emoji Reaction Bar (uses your 5 equipped emojis) */}
          {hasGuest && (
            <div className="mt-4 pt-3.5 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Send Reaction (5 Equipped)
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {equippedEmojiIds
                  .map((eid) => EMOJI_MAP[eid])
                  .filter(Boolean)
                  .map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => sendLobbyReaction(opt.id)}
                      title={`${opt.label} (${opt.char})`}
                      className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/15 active:scale-90 border border-slate-200 dark:border-white/10 flex items-center justify-center text-lg transition cursor-pointer"
                    >
                      {opt.char}
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>

        {/* Live Playing / Match & Tournament Finished Banner — Stays inside Lobby Room */}
        {activeRoom.status !== 'waiting' && (() => {
          const roundComplete =
            activeRoom.status === 'finished' ||
            (activeRoom.hostFinished && activeRoom.guestFinished);
          const roundHostWon =
            roundComplete && activeRoom.hostScore > activeRoom.guestScore ? 1 : 0;
          const roundGuestWon =
            roundComplete && activeRoom.guestScore > activeRoom.hostScore ? 1 : 0;
          const seriesHostWins = activeRoom.hostWins + roundHostWon;
          const seriesGuestWins = activeRoom.guestWins + roundGuestWon;
          const tourneyHasNext = isTourney && activeRoom.tourneyIndex + 1 < previewQueue.length;
          const tourneyFinished = isTourney && roundComplete && !tourneyHasNext;

          return (
            <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white p-5 border border-white/15 shadow-xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                    {tourneyFinished
                      ? 'Tournament Complete'
                      : activeRoom.status === 'playing' && !roundComplete
                        ? 'Live Match In Progress'
                        : 'Match Complete'}
                  </span>
                  <h2 className="text-xl font-black mt-0.5">{gameMeta.title}</h2>
                  {isTourney && (
                    <p className="text-xs text-slate-300">
                      Tournament Game {activeRoom.tourneyIndex + 1} of {previewQueue.length} • Series{' '}
                      <span className="text-sky-300 font-bold">{seriesHostWins}</span> -{' '}
                      <span className="text-rose-300 font-bold">{seriesGuestWins}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {activeRoom.status === 'playing' && !roundComplete && (
                    <button
                      type="button"
                      onClick={() => openGame(activeRoom.gameId)}
                      className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-white text-xs font-black shadow-lg ${
                        isHost ? 'bg-blue-600 hover:bg-blue-500' : 'bg-rose-600 hover:bg-rose-500'
                      }`}
                    >
                      <Play className="w-4 h-4" />
                      Resume Match
                    </button>
                  )}
                  {isHost && roundComplete && tourneyHasNext && (
                    <button
                      type="button"
                      onClick={() => void advanceLobbyTourneyRound()}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow-lg"
                    >
                      <Play className="w-4 h-4" />
                      Next Round ({activeRoom.tourneyIndex + 2}/{previewQueue.length})
                    </button>
                  )}
                  {isHost && roundComplete && !tourneyHasNext && (
                    <>
                      <button
                        type="button"
                        onClick={() => void rematchLobbyMatch()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow-lg"
                      >
                        <RotateCcw className="w-4 h-4" />
                        {isTourney ? 'New Tournament' : 'Play Rematch'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void returnToLobbyRoom()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15"
                      >
                        Back to Room Setup
                      </button>
                    </>
                  )}
                </div>
              </div>

              {tourneyFinished && (
                <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
                    <div>
                      <p className="text-xs font-black text-amber-300">
                        {seriesHostWins > seriesGuestWins
                          ? `${activeRoom.hostName} Wins the Tournament!`
                          : seriesGuestWins > seriesHostWins
                            ? `${activeRoom.guestName || 'Red Challenger'} Wins the Tournament!`
                            : 'Tournament Ended in a Draw!'}
                      </p>
                      <p className="text-[11px] text-slate-300">
                        Staying in Lobby Room — start a rematch or change games anytime.
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-sm font-black text-white shrink-0">
                    {seriesHostWins} - {seriesGuestWins}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-blue-600/20 border border-blue-500/40 p-3.5">
                  <span className="text-[11px] font-bold text-sky-300 block">
                    {activeRoom.hostName} (Blue Host)
                  </span>
                  <span className="text-2xl font-black text-white">
                    {activeRoom.hostScore.toLocaleString()}
                  </span>
                  <span className="block text-[10px] font-bold text-sky-300 mt-0.5">
                    {activeRoom.hostFinished ? 'Finished' : 'Playing...'}
                  </span>
                </div>
                <div className="rounded-2xl bg-rose-600/20 border border-rose-500/40 p-3.5">
                  <span className="text-[11px] font-bold text-rose-300 block">
                    {activeRoom.guestName || 'Challenger'} (Red Challenger)
                  </span>
                  <span className="text-2xl font-black text-white">
                    {activeRoom.guestScore.toLocaleString()}
                  </span>
                  <span className="block text-[10px] font-bold text-rose-300 mt-0.5">
                    {activeRoom.guestFinished ? 'Finished' : 'Playing...'}
                  </span>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Room Setup & Format / Tournament Majority Voting */}
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 shadow-lg space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                {isTourney ? (
                  <Trophy className="w-4 h-4 text-amber-500" />
                ) : (
                  <Gamepad2 className="w-4 h-4 text-blue-500" />
                )}
                {isTourney
                  ? `${activeRoom.tourneyLength}-Game Majority Tournament`
                  : '1v1 Single Match Setup'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Difficulty: <span className="font-bold text-slate-700 dark:text-slate-200">{diffMeta.label}</span>
              </p>
            </div>

            {isHost && activeRoom.status === 'waiting' && (
              <div className="inline-flex rounded-xl bg-slate-100 dark:bg-white/5 p-1 border border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => void handleUpdateHostConfig({ lobbyType: 'single' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    !isTourney
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Single Game
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateHostConfig({ lobbyType: 'tournament' })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    isTourney
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500'
                  }`}
                >
                  Tournament
                </button>
              </div>
            )}
          </div>

          {!isTourney ? (
            <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10">
              <div className="w-36 aspect-[16/11] rounded-2xl overflow-hidden bg-slate-950 shrink-0 shadow">
                <GameArtwork gameId={activeRoom.gameId} className="w-full h-full" />
              </div>
              <div className="flex-1 text-center sm:text-left">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-cyan-400">
                  Selected Arena · {getLobbyScreenModeLabel(getLobbyScreenMode(activeRoom.gameId))}
                </span>
                <h3 className="text-lg font-black text-slate-900 dark:text-white">{gameMeta.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {gameMeta.tagline}
                </p>
              </div>
              {isHost && activeRoom.status === 'waiting' && (
                <button
                  type="button"
                  onClick={() => setPickerTarget('room_single')}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shrink-0"
                >
                  Change Game
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {isHost && activeRoom.status === 'waiting' && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Series Length:
                  </span>
                  {([5, 7, 9] as LobbyTourneyLength[]).map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => void handleUpdateHostConfig({ tourneyLength: len })}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border ${
                        activeRoom.tourneyLength === len
                          ? 'bg-amber-500 text-slate-950 border-amber-400'
                          : 'bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                      }`}
                    >
                      {len} Games ({Math.ceil(len / 2)} Host / {Math.floor(len / 2)} Guest)
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Blue Host Picks */}
                <div className="rounded-2xl bg-blue-500/5 border border-blue-500/35 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-blue-700 dark:text-sky-300 flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5 text-blue-500" />
                      Host Picks · Blue ({activeRoom.hostPicks.length}/{hostQuota})
                    </span>
                    {isHost && activeRoom.status === 'waiting' && (
                      <button
                        type="button"
                        onClick={() => setPickerTarget('room_host_picks')}
                        className="text-xs font-bold text-blue-600 dark:text-sky-400 hover:underline"
                      >
                        Edit Blue Picks
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeRoom.hostPicks.length === 0 ? (
                      <span className="text-xs text-slate-400">Auto-filled when Host starts</span>
                    ) : (
                      activeRoom.hostPicks.map((gid, i) => (
                        <span
                          key={`${gid}-${i}`}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-blue-500/30 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                        >
                          {i + 1}. {GAME_MAP[gid]?.title ?? gid}
                        </span>
                      ))
                    )}
                  </div>
                </div>

                {/* Red Challenger Picks — ONLY Challenger can edit the slots appointed to them */}
                <div className="rounded-2xl bg-rose-500/5 border border-rose-500/35 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5 text-rose-500" />
                      Challenger Picks · Red ({activeRoom.guestPicks.length}/{guestQuota})
                    </span>
                    {!isHost && activeRoom.status === 'waiting' && (
                      <button
                        type="button"
                        onClick={() => setPickerTarget('room_guest_picks')}
                        className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        {activeRoom.guestPicks.length > 0 ? 'Edit My Red Picks' : `Pick ${guestQuota} Red Games`}
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeRoom.guestPicks.length === 0 ? (
                      <span className="text-xs text-slate-400">
                        {isHost
                          ? `Waiting for Challenger (${guestQuota} appointed slots; auto-fills on start)`
                          : `Tap above to pick the ${guestQuota} Red games appointed to you`}
                      </span>
                    ) : (
                      activeRoom.guestPicks.map((gid, i) => (
                        <span
                          key={`${gid}-${i}`}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-rose-500/30 text-[11px] font-bold text-slate-700 dark:text-slate-200"
                        >
                          {i + 1}. {GAME_MAP[gid]?.title ?? gid}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {previewQueue.length > 0 && (
                <div className="rounded-2xl bg-blue-500/5 border border-blue-500/20 p-3">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 block mb-1.5">
                    Match Order Preview
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {previewQueue.map((gid, idx) => (
                      <span
                        key={`${gid}-${idx}`}
                        className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                      >
                        R{idx + 1}: {GAME_MAP[gid]?.title ?? gid}{' '}
                        <span className="text-[10px] opacity-70">
                          ({getLobbyScreenModeLabel(getLobbyScreenMode(gid))})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Host Difficulty Selector */}
          {isHost && activeRoom.status === 'waiting' && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 space-y-2">
              <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Room Difficulty
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {DIFFICULTY_LEVELS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => void handleUpdateHostConfig({ difficulty: opt.id })}
                    className={`py-2 px-3 rounded-xl text-xs font-extrabold border transition flex items-center justify-center gap-1.5 ${
                      activeRoom.difficulty === opt.id
                        ? 'bg-blue-600 text-white border-blue-500 shadow-sm'
                        : 'bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:border-blue-400'
                    }`}
                  >
                    <span>{opt.emoji}</span>
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Action Bar — Host-only Start Control */}
          {activeRoom.status === 'waiting' && (
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              {!isHost ? (
                <div className="w-full rounded-2xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs font-bold text-rose-600 dark:text-rose-300">
                    Connected as Red Challenger — Waiting for Blue Host to start both sides.
                  </span>
                  <span className="shrink-0 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-black uppercase">
                    Host Starts
                  </span>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                  <span className="text-xs font-semibold text-blue-600 dark:text-sky-300">
                    {!hasGuest
                      ? 'Waiting for a Red Challenger to connect.'
                      : 'You control both sides — tap Start to launch both players immediately!'}
                  </span>
                  <button
                    type="button"
                    disabled={!canHostStart}
                    onClick={handleStartMatch}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:opacity-40 text-white text-sm font-black shadow-lg shadow-blue-600/25"
                  >
                    <Play className="w-4 h-4" />
                    {isTourney ? 'Start Tournament (Both Sides)' : 'Start 1v1 Match (Both Sides)'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Picker Modals inside Active Room */}
        {pickerTarget === 'room_single' && (
          <GameSelectorModal
            title="Select Room Game"
            selected={[activeRoom.gameId]}
            maxCount={1}
            accentColor="blue"
            onConfirm={(picks) => {
              if (picks[0]) void handleUpdateHostConfig({ gameId: picks[0] });
              setPickerTarget(null);
            }}
            onClose={() => setPickerTarget(null)}
          />
        )}
        {pickerTarget === 'room_host_picks' && (
          <GameSelectorModal
            title={`Select Blue Host Picks (${hostQuota} Games)`}
            selected={activeRoom.hostPicks}
            maxCount={hostQuota}
            accentColor="blue"
            onConfirm={(picks) => {
              void handleUpdateHostConfig({ hostPicks: picks });
              setPickerTarget(null);
            }}
            onClose={() => setPickerTarget(null)}
          />
        )}
        {pickerTarget === 'room_guest_picks' && !isHost && (
          <GameSelectorModal
            title={`Pick Your ${guestQuota} Appointed Challenger Games`}
            selected={activeRoom.guestPicks}
            maxCount={guestQuota}
            accentColor="red"
            disabledIds={activeRoom.hostPicks}
            disabledLabel="Blue Host"
            onConfirm={(picks) => {
              void handleSaveGuestPicks(picks);
              setPickerTarget(null);
            }}
            onClose={() => setPickerTarget(null)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 pt-5 pb-28 space-y-5">
      {/* Header & Mode Switcher */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-slate-900/5 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-[11px] font-extrabold uppercase tracking-wider">
              <Swords className="w-3.5 h-3.5 text-blue-500" />
              <span className="text-blue-600 dark:text-sky-400">Host Blue</span>
              <span>vs</span>
              <span className="text-rose-600 dark:text-rose-400">Challenger Red</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white mt-1.5">
              Challenge Friends Live
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Blue Host creates and starts both sides; Red Challenger connects online or over Wi-Fi Hotspot.
            </p>
          </div>

          <div className="inline-flex rounded-2xl bg-slate-100 dark:bg-white/5 p-1 border border-slate-200 dark:border-white/10 self-start sm:self-center">
            <button
              type="button"
              onClick={() => {
                sound.playTap();
                setMode('online');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                mode === 'online'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-md'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Online Cloud
            </button>
            <button
              type="button"
              onClick={() => {
                sound.playTap();
                setMode('hotspot');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-extrabold transition ${
                mode === 'hotspot'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950 shadow-md'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Wifi className="w-3.5 h-3.5" />
              Wi-Fi Hotspot
            </button>
          </div>
        </div>
      </div>

      {/* Pre-Lobby 5-Emoji Loadout Bar */}
      {renderEmojiLoadoutBar('Equip & swap your 5 emojis before joining or starting a lobby:')}

      {/* ONLINE CLOUD LOBBY */}
      {mode === 'online' && (
        <div className="space-y-4">
          {!authUser ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-7 text-center shadow-lg space-y-4">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-blue-600/10 text-blue-600 dark:text-cyan-400 flex items-center justify-center">
                <UserCheck className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  Sign In to Play Online
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1">
                  Connect your Google account to create or join Online Cloud rooms worldwide. Or switch
                  to <span className="font-bold">Wi-Fi Hotspot</span> for offline local play.
                </p>
              </div>
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInGoogle()}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-black shadow-lg shadow-blue-600/25"
              >
                <ShieldCheck className="w-4 h-4" />
                {authLoading ? 'Checking Sign-In...' : 'Sign In With Google'}
              </button>
            </div>
          ) : (
            <>
              {/* Create (Blue Host) + Join (Red Challenger) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-5 shadow-xl shadow-blue-700/20 flex flex-col justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                      Host Match · Blue Side
                    </span>
                    <h2 className="text-xl font-black mt-1">Create Online Room</h2>
                    <p className="text-xs text-blue-100/90 mt-1">
                      Host in Blue: pick a game or tournament, configure both sides, and start the match.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTap();
                      setShowCreateModal(true);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white text-blue-700 hover:bg-blue-50 text-sm font-black shadow-md"
                  >
                    <Plus className="w-4 h-4" />
                    Create Room (Blue Host)
                  </button>
                </div>

                <form
                  onSubmit={handleLookupOnlineCode}
                  className="rounded-3xl bg-gradient-to-br from-rose-600 to-red-700 text-white p-5 shadow-xl shadow-rose-700/20 flex flex-col justify-between gap-4"
                >
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-100">
                      Join Match · Red Challenger
                    </span>
                    <h2 className="text-xl font-black text-white mt-1">
                      Enter Room Code
                    </h2>
                    <p className="text-xs text-rose-100/90 mt-1">
                      Joining as Red Challenger? Enter the 6-character code from your Blue Host.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={12}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="e.g. AM7K9Q"
                      className="flex-1 px-4 py-2.5 rounded-xl bg-white/15 border border-white/25 text-sm font-mono font-bold uppercase tracking-widest text-white placeholder:text-rose-100/70 focus:outline-none focus:ring-2 focus:ring-white/60"
                    />
                    <button
                      type="submit"
                      disabled={busyAction === 'lookup' || joinCodeInput.trim().length < 4}
                      className="px-5 py-2.5 rounded-xl bg-white text-rose-700 hover:bg-rose-50 disabled:opacity-40 text-xs font-black shadow-md"
                    >
                      {busyAction === 'lookup' ? 'Finding...' : 'Join'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Waiting Rooms Browser */}
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 shadow-lg space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-rose-500" />
                    Open Online Rooms (Join as Red)
                  </h2>
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {loadingRooms ? 'Syncing...' : `${waitingRooms.length} open`}
                  </span>
                </div>

                {roomsError && (
                  <div className="rounded-2xl bg-rose-500/10 border border-rose-500/25 p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-rose-600 dark:text-rose-300">
                      {roomsError}
                    </p>
                    <button
                      type="button"
                      onClick={() => void signInGoogle()}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                    >
                      Sign In Again
                    </button>
                  </div>
                )}

                {!loadingRooms && waitingRooms.length === 0 && !roomsError ? (
                  <div className="rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-dashed border-slate-200 dark:border-white/10 p-8 text-center">
                    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      No open rooms right now
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Tap "Create Room (Blue Host)" above to host a 1v1 match!
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {waitingRooms.map((room) => {
                      const g = GAME_MAP[room.gameId];
                      const isOwn = room.hostUid === authUser.uid;
                      return (
                        <div
                          key={room.roomId}
                          className="rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <PlayerAvatar avatarId={room.hostAvatar} size={44} />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                  {room.roomName}
                                </span>
                                {room.passwordProtected && (
                                  <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                <span className="text-blue-600 dark:text-sky-400 font-bold">
                                  {room.hostName}
                                </span>{' '}
                                •{' '}
                                {room.lobbyType === 'tournament'
                                  ? `${room.tourneyLength}G Tourney`
                                  : g?.title ?? room.gameId}
                              </p>
                              <span className="text-[10px] font-mono text-blue-600 dark:text-sky-400">
                                #{room.roomId} • {getDifficultyMeta(room.difficulty).label}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={busyAction === `join-${room.roomId}`}
                            onClick={() => {
                              if (isOwn) {
                                void attemptOnlineJoin(room, '');
                              } else if (room.passwordProtected) {
                                setPasswordModalRoom({ kind: 'online', room });
                                setPasswordAttempt('');
                              } else {
                                void attemptOnlineJoin(room, '');
                              }
                            }}
                            className={`shrink-0 px-4 py-2 rounded-xl disabled:opacity-40 text-white text-xs font-extrabold ${
                              isOwn
                                ? 'bg-blue-600 hover:bg-blue-500'
                                : 'bg-rose-600 hover:bg-rose-500'
                            }`}
                          >
                            {isOwn ? 'Re-open' : 'Join (Red)'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* WI-FI HOTSPOT LOCAL NETWORK LOBBY — Host is Blue, Challenger connects via Shared Local IP */}
      {mode === 'hotspot' && (
        <div className="space-y-4">
          {hotspotState.phase === 'idle' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Phone 1: Host Hotspot Room (BLUE) */}
                <div className="rounded-3xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white p-5 shadow-xl shadow-blue-700/20 flex flex-col justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-100">
                      Phone 1 · Host (Blue)
                    </span>
                    <h2 className="text-xl font-black mt-1">Host Wi-Fi / Hotspot</h2>
                    <p className="text-xs text-blue-50/90 mt-1">
                      Make sure both phones are on the same Wi-Fi or Hotspot. Host creates a room
                      and shares this local IP address.
                    </p>
                    {hotspotState.primaryIp && (
                      <div className="mt-3 rounded-2xl bg-slate-950/30 border border-white/20 px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-sky-200 block">
                            Shared Local IP
                          </span>
                          <span className="font-mono text-sm font-black text-white truncate block">
                            {hotspotState.primaryIp}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(hotspotState.primaryIp, 'Local IP')}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-[11px] font-bold cursor-pointer"
                        >
                          <ClipboardCopy className="w-3.5 h-3.5" />
                          Copy IP
                        </button>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      sound.playTap();
                      setShowCreateModal(true);
                    }}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-white text-blue-700 hover:bg-blue-50 text-sm font-black shadow-md cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Create Hotspot Room (Blue)
                  </button>
                </div>

                {/* Phone 2: Join via Shared IP Address (RED) */}
                <div className="rounded-3xl bg-gradient-to-br from-rose-600 to-red-700 text-white p-5 shadow-xl shadow-rose-700/20 flex flex-col justify-between gap-4">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-rose-100">
                      Phone 2 · Challenger (Red)
                    </span>
                    <h2 className="text-xl font-black text-white mt-1">
                      Connect via Local IP
                    </h2>
                    <p className="text-xs text-rose-50/90 mt-1">
                      Select the IP address shared by both devices, or paste / type the Host&apos;s IP
                      address to connect immediately.
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {hotspotState.localIps.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-rose-100 block">
                          Tap Detected Shared IP:
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {hotspotState.localIps.map((ip) => {
                            const selected = hotspotIpInput.trim() === ip;
                            return (
                              <button
                                key={ip}
                                type="button"
                                onClick={() => {
                                  sound.playTap();
                                  setHotspotIpInput(ip);
                                  void hotspotLobby.refreshNetworkDiscovery(ip);
                                }}
                                className={`px-2.5 py-1 rounded-xl font-mono text-xs font-extrabold border transition cursor-pointer ${
                                  selected
                                    ? 'bg-white text-rose-700 border-white shadow-sm'
                                    : 'bg-white/15 hover:bg-white/25 text-white border-white/25'
                                }`}
                              >
                                {ip}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <form onSubmit={handleJoinHotspotByIp} className="flex gap-1.5">
                      <input
                        type="text"
                        value={hotspotIpInput}
                        onChange={(e) => setHotspotIpInput(e.target.value)}
                        placeholder={hotspotState.primaryIp || 'e.g. 192.168.43.1'}
                        className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-white/15 border border-white/25 text-xs font-mono font-bold text-white placeholder:text-rose-100/75 focus:outline-none focus:ring-2 focus:ring-white/60"
                      />
                      <button
                        type="button"
                        onClick={() => void handlePasteIp()}
                        className="px-3 py-2.5 rounded-xl bg-slate-950/35 hover:bg-slate-950/50 border border-white/25 text-white text-xs font-bold shrink-0 cursor-pointer"
                        title="Paste IP address"
                      >
                        Paste
                      </button>
                      <button
                        type="submit"
                        disabled={
                          busyAction === 'hotspot-ip' ||
                          (!hotspotIpInput.trim() && !hotspotState.primaryIp)
                        }
                        className="px-4 py-2.5 rounded-xl bg-white text-rose-700 hover:bg-rose-50 disabled:opacity-45 text-xs font-black shadow-md shrink-0 cursor-pointer"
                      >
                        {busyAction === 'hotspot-ip' ? 'Connecting...' : 'Connect'}
                      </button>
                    </form>
                  </div>
                </div>
              </div>

              {/* Detected Local Network IPs & Open Hotspot Rooms */}
              <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Wifi className="w-3.5 h-3.5 text-rose-500" />
                      Same-Network IP & Open Rooms
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {hotspotState.primaryIp
                        ? `Connected LAN IP: ${hotspotState.primaryIp}:${hotspotState.serverPort}`
                        : 'Scanning local network for shared IP and open Host rooms...'}
                      {hotspotState.clientIp ? ` • Your IP: ${hotspotState.clientIp}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void hotspotLobby.refreshNetworkDiscovery(hotspotIpInput.trim() || undefined)
                    }
                    className="p-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                    title="Scan network IP & open rooms"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {hotspotState.discoveredRooms.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {hotspotState.discoveredRooms.map((r) => (
                      <div
                        key={r.roomId}
                        className="rounded-2xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 p-3 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PlayerAvatar avatarId={r.hostAvatar} size={36} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {r.roomName}
                              </p>
                              {r.locked && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
                            </div>
                            <p className="text-[10px] text-blue-600 dark:text-sky-400 truncate font-mono">
                              {r.hostName} • IP {r.hostIp || hotspotState.primaryIp}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction === 'hotspot-ip'}
                          onClick={() =>
                            void connectHotspotIpRoom(
                              r.hostIp || hotspotIpInput || hotspotState.primaryIp,
                              r.roomId
                            )
                          }
                          className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-xs font-bold shrink-0 cursor-pointer"
                        >
                          Connect (Red)
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-400">
                    No open rooms detected yet on{' '}
                    <span className="font-mono font-bold">
                      {hotspotIpInput.trim() || hotspotState.primaryIp || 'this network'}
                    </span>
                    . Ask the Blue Host to create a room, or type/select their IP above.
                  </p>
                )}
              </div>
            </>
          )}

          {/* Host Waiting For Challenger on Shared LAN IP — BLUE throughout waiting */}
          {hotspotState.phase === 'hosting_waiting' && hotspotState.room && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-blue-500/60 p-6 shadow-xl shadow-blue-900/15 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-blue-600 text-white text-[11px] font-extrabold uppercase">
                    Blue Host • Waiting on Local Wi-Fi IP
                  </span>
                  <h2 className="text-lg font-black text-slate-900 dark:text-white mt-1">
                    {hotspotState.room.roomName}
                  </h2>
                  {hotspotState.pairingNote && (
                    <p className="text-xs text-amber-600 dark:text-amber-300 font-semibold mt-0.5">
                      {hotspotState.pairingNote}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => hotspotLobby.leaveRoom()}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  Cancel Room
                </button>
              </div>

              {/* Shared Local IP Banner */}
              <div className="rounded-2xl bg-gradient-to-r from-blue-600/15 via-sky-500/10 to-indigo-600/15 border border-blue-500/40 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-600 dark:text-sky-400">
                    Share This Shared IP Address
                  </p>
                  <p className="font-mono text-2xl sm:text-3xl font-black tracking-wide text-slate-900 dark:text-white">
                    {hotspotState.primaryIp}:{hotspotState.serverPort}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyText(hotspotState.primaryIp, 'Local IP')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black shadow-md cursor-pointer"
                  >
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    Copy IP
                  </button>
                  {hotspotState.joinUrl && (
                    <button
                      type="button"
                      onClick={() => void handleCopyText(hotspotState.joinUrl, 'Hotspot Link')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-900/10 dark:bg-white/10 text-slate-800 dark:text-white text-xs font-bold border border-blue-500/30 cursor-pointer"
                    >
                      Copy Link
                    </button>
                  )}
                </div>
              </div>

              {hotspotState.localIps.length > 1 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    Other detected local IPs:
                  </span>
                  {hotspotState.localIps.map((ip) => (
                    <button
                      key={ip}
                      type="button"
                      onClick={() => void handleCopyText(ip, 'IP Address')}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 font-mono text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 cursor-pointer"
                    >
                      {ip}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                {hotspotState.joinUrl && (
                  <div className="flex flex-col items-center gap-2">
                    <QrImage value={hotspotState.joinUrl} label="Scan to Open Same IP on Phone 2" />
                  </div>
                )}

                <div className="rounded-2xl bg-blue-500/10 border border-blue-500/30 p-4 space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
                  <p className="font-extrabold text-blue-700 dark:text-sky-300">
                    How Phone 2 Joins Over Wi-Fi / Hotspot:
                  </p>
                  <p>
                    1. Connect both devices to the <span className="font-bold">same Wi-Fi or Hotspot</span>.
                  </p>
                  <p>
                    2. On Phone 2, open this app (or scan the link QR) and switch to{' '}
                    <span className="font-bold">Lobby → Wi-Fi Hotspot</span>.
                  </p>
                  <p>
                    3. Select or paste{' '}
                    <span className="font-mono font-bold text-blue-600 dark:text-sky-300">
                      {hotspotState.primaryIp}
                    </span>{' '}
                    and tap <span className="font-bold">Connect</span>!
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Guest Connecting to Host IP — RED */}
          {hotspotState.phase === 'joining_awaiting_host' && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border-2 border-rose-500/60 p-6 shadow-xl shadow-rose-900/15 text-center space-y-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold uppercase">
                Red Challenger • Connecting to Host IP
              </span>
              <h2 className="text-lg font-black text-slate-900 dark:text-white">
                {hotspotState.connectedServerHost || hotspotState.primaryIp}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                {hotspotState.pairingNote || 'Joining Host room over your local Wi-Fi network...'}
              </p>
              <button
                type="button"
                onClick={() => hotspotLobby.leaveRoom()}
                className="px-4 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Hotspot Error Recovery */}
          {hotspotState.phase === 'error' && (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-rose-500/30 p-6 text-center shadow-xl space-y-3">
              <p className="text-sm font-extrabold text-rose-600 dark:text-rose-400">
                {hotspotState.error || 'Wi-Fi Hotspot connection failed.'}
              </p>
              <button
                type="button"
                onClick={() => hotspotLobby.leaveRoom()}
                className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white/10 text-white text-xs font-bold cursor-pointer"
              >
                Back to Hotspot Menu
              </button>
            </div>
          )}
        </div>
      )}

      {/* Create Room Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <form
            onSubmit={handleCreateRoom}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-blue-500" />
                {mode === 'online' ? 'Create Online Room' : 'Create Wi-Fi Hotspot Room'}
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                  Room Name
                </label>
                <input
                  type="text"
                  maxLength={28}
                  value={roomNameInput}
                  onChange={(e) => setRoomNameInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1">
                  Password (Optional)
                </label>
                <input
                  type="password"
                  maxLength={24}
                  value={roomPassInput}
                  onChange={(e) => setRoomPassInput(e.target.value)}
                  placeholder="Leave blank for open room"
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Format */}
            <div className="space-y-2">
              <label className="block text-[11px] font-bold uppercase text-slate-500">
                Match Format
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCreateFormat('single')}
                  className={`p-3 rounded-2xl border text-left transition ${
                    createFormat === 'single'
                      ? 'border-blue-500 bg-blue-500/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-white/10 text-slate-500'
                  }`}
                >
                  <p className="text-xs font-extrabold">Single Game</p>
                  <p className="text-[10px] opacity-80">1v1 instant battle</p>
                </button>
                <button
                  type="button"
                  onClick={() => setCreateFormat('tournament')}
                  className={`p-3 rounded-2xl border text-left transition ${
                    createFormat === 'tournament'
                      ? 'border-amber-500 bg-amber-500/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-white/10 text-slate-500'
                  }`}
                >
                  <p className="text-xs font-extrabold">Tournament</p>
                  <p className="text-[10px] opacity-80">5 / 7 / 9 games majority</p>
                </button>
              </div>
            </div>

            {createFormat === 'single' ? (
              <div className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-16 aspect-[16/11] rounded-xl overflow-hidden bg-slate-950 shrink-0">
                    <GameArtwork gameId={createGameId} className="w-full h-full" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase font-bold text-blue-500 block">Game</span>
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate block">
                      {GAME_MAP[createGameId]?.title}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerTarget('create_single')}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 text-white text-xs font-bold shrink-0"
                >
                  Pick Game
                </button>
              </div>
            ) : (
              <div className="space-y-3 p-3 rounded-2xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Rounds:
                  </span>
                  <div className="flex gap-1.5">
                    {([5, 7, 9] as LobbyTourneyLength[]).map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => setCreateTourneyLen(len)}
                        className={`px-3 py-1 rounded-lg text-xs font-extrabold ${
                          createTourneyLen === len
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-white dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {len} Games
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">
                    Your Host Picks ({Math.min(createHostPicks.length, Math.ceil(createTourneyLen / 2))}/
                    {Math.ceil(createTourneyLen / 2)})
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickerTarget('create_tourney')}
                    className="text-xs font-bold text-blue-600 dark:text-cyan-400 hover:underline"
                  >
                    Select Games
                  </button>
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase text-slate-500 mb-1.5">
                Difficulty
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {DIFFICULTY_LEVELS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setCreateDifficulty(opt.id)}
                    className={`py-2 rounded-xl text-[11px] font-extrabold border ${
                      createDifficulty === opt.id
                        ? 'bg-blue-600 text-white border-blue-500'
                        : 'bg-slate-50 dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={busyAction === 'create'}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 disabled:opacity-50 text-white text-sm font-black shadow-lg"
            >
              {busyAction === 'create'
                ? 'Creating Room...'
                : mode === 'online'
                  ? 'Launch Online Room'
                  : 'Create Wi-Fi Hotspot Room'}
            </button>
          </form>
        </div>
      )}

      {/* Create Game Picker */}
      {pickerTarget === 'create_single' && (
        <GameSelectorModal
          title="Pick Room Game"
          selected={[createGameId]}
          maxCount={1}
          onConfirm={(picks) => {
            if (picks[0]) setCreateGameId(picks[0]);
            setPickerTarget(null);
          }}
          onClose={() => setPickerTarget(null)}
        />
      )}
      {pickerTarget === 'create_tourney' && (
        <GameSelectorModal
          title={`Pick Host Games (${Math.ceil(createTourneyLen / 2)} Required)`}
          selected={createHostPicks}
          maxCount={Math.ceil(createTourneyLen / 2)}
          onConfirm={(picks) => {
            setCreateHostPicks(picks);
            setPickerTarget(null);
          }}
          onClose={() => setPickerTarget(null)}
        />
      )}

      {/* Password Prompt Modal */}
      {passwordModalRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (passwordModalRoom.kind === 'online') {
                await attemptOnlineJoin(passwordModalRoom.room, passwordAttempt);
              } else {
                try {
                  await hotspotLobby.connectToIpAndJoin({
                    ipOrHost: passwordModalRoom.targetHost,
                    roomId: passwordModalRoom.roomId,
                    passwordAttempt,
                    guestName: profile.name,
                    guestAvatar: profile.avatarId,
                  });
                  setPasswordModalRoom(null);
                  setPasswordAttempt('');
                  haptics.win();
                  sound.playPowerUp();
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Unable to connect.');
                }
              }
            }}
            className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-amber-500" />
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                Enter Room Password
              </h3>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Room{' '}
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {passwordModalRoom.kind === 'online'
                  ? passwordModalRoom.room.roomName
                  : passwordModalRoom.roomName}
              </span>{' '}
              is password-protected.
            </p>
            <input
              type="password"
              autoFocus
              value={passwordAttempt}
              onChange={(e) => setPasswordAttempt(e.target.value)}
              placeholder="Room password..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-sm text-slate-900 dark:text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasswordModalRoom(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black"
              >
                Unlock & Join (Red)
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
