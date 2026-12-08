import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Flame,
  Gamepad2,
  Globe,
  Heart,
  Lock,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trophy,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GAME_MAP, GAMES } from '../../data/games';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import {
  CategoryPlayerEntry,
  fetchCategoryTopPlayers,
  fetchGameLeaderboard,
  fetchGlobalBestGames,
  fetchGlobalXpLeaderboard,
  formatLeaderboardError,
  GlobalBestGameEntry,
  GlobalGameScore,
  GlobalLeaderboardProfile,
} from '../../services/leaderboard';
import { GameCategory, GameId } from '../../types';
import { getLevelFromXp, getRankFromLevel, RANK_TIERS } from '../../utils/progression';
import { PlayerAvatar } from '../ui/Avatars';
import { GameArtwork } from '../ui/GameArtwork';

type GlobalTabMode = 'xp' | 'bestGames' | 'game' | 'ranks';

const PLAYER_CATEGORIES: GameCategory[] = [
  'All',
  'Action',
  'Sports',
  'Arcade',
  'Adventure',
  'Puzzle',
  'Reflex',
];

export function LeaderboardScreen() {
  const {
    profile,
    authUser,
    authLoading,
    isSyncingLeaderboard,
    lastSyncedAt,
    syncError,
    signInGoogle,
    signOutGoogleAccount,
    syncLeaderboardNow,
    openGame,
  } = useApp();
  const isOnline = useOnlineStatus();

  const [mode, setMode] = useState<GlobalTabMode>('xp');
  const [playerCategory, setPlayerCategory] = useState<GameCategory>('All');
  const [selectedGame, setSelectedGame] = useState<GameId>('galaxystrike');
  const [gameSearch, setGameSearch] = useState('');
  const [selectedRankId, setSelectedRankId] = useState<string>('all');

  const filteredGames = useMemo(() => {
    const q = gameSearch.trim().toLowerCase();
    if (!q) return GAMES;
    return GAMES.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q)
    );
  }, [gameSearch]);

  useEffect(() => {
    if (
      filteredGames.length > 0 &&
      !filteredGames.some((g) => g.id === selectedGame)
    ) {
      setSelectedGame(filteredGames[0].id);
    }
  }, [filteredGames, selectedGame]);

  const [xpRows, setXpRows] = useState<GlobalLeaderboardProfile[]>([]);
  const [categoryRows, setCategoryRows] = useState<CategoryPlayerEntry[]>([]);
  const [bestGames, setBestGames] = useState<GlobalBestGameEntry[]>([]);
  const [gameRows, setGameRows] = useState<GlobalGameScore[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const playerLevel = getLevelFromXp(profile.xp).level;
  const playerRank = getRankFromLevel(playerLevel);

  const loadData = useCallback(async () => {
    if (!isOnline) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      if (mode === 'xp') {
        if (playerCategory === 'All') {
          const rows = await fetchGlobalXpLeaderboard(60);
          setXpRows(rows);
        } else {
          const rows = await fetchCategoryTopPlayers(playerCategory);
          setCategoryRows(rows);
        }
      } else if (mode === 'ranks') {
        const rows = await fetchGlobalXpLeaderboard(60);
        setXpRows(rows);
      } else if (mode === 'bestGames') {
        const entries = await fetchGlobalBestGames();
        setBestGames(entries);
      } else {
        const rows = await fetchGameLeaderboard(selectedGame);
        setGameRows(rows);
      }
    } catch (err) {
      setErrorMsg(formatLeaderboardError(err));
    } finally {
      setLoading(false);
    }
  }, [isOnline, mode, playerCategory, selectedGame]);

  useEffect(() => {
    loadData();
  }, [loadData, lastSyncedAt]);

  const sortedBestGames = useMemo(() => {
    return [...bestGames].sort((a, b) => {
      if (b.totalPlays !== a.totalPlays) return b.totalPlays - a.totalPlays;
      if (b.playersCount !== a.playersCount) return b.playersCount - a.playersCount;
      return b.topScore - a.topScore;
    });
  }, [bestGames]);

  const activeRankTier = useMemo(
    () => RANK_TIERS.find((t) => t.id === selectedRankId) ?? null,
    [selectedRankId]
  );

  const rankTierCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const tier of RANK_TIERS) counts[tier.id] = 0;
    for (const row of xpRows) {
      const tier = getRankFromLevel(row.level);
      counts[tier.id] = (counts[tier.id] ?? 0) + 1;
    }
    return counts;
  }, [xpRows]);

  const filteredRankPlayers = useMemo(() => {
    if (!activeRankTier) return xpRows;
    return xpRows.filter((row) => {
      const tier = getRankFromLevel(row.level);
      return tier.id === activeRankTier.id;
    });
  }, [activeRankTier, xpRows]);

  if (!isOnline) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        <div className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-8 text-center shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
            <WifiOff className="w-7 h-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Offline
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            All {GAMES.length} games &amp; local bests work offline. Connect to view live global boards.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
          <Globe className="w-7 h-7 text-blue-500" />
          Global Hub
        </h1>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
          className="min-h-[42px] px-4 py-2 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 hover:border-blue-500/50 text-xs font-semibold flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Online Account Sync Bar */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {authLoading ? (
          <p className="text-xs text-slate-500">Checking account status...</p>
        ) : authUser ? (
          <>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Connected for Global Rankings
                {lastSyncedAt && !isSyncingLeaderboard
                  ? ` · Synced ${new Date(lastSyncedAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}`
                  : ''}
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white truncate">
                {authUser.displayName || authUser.email}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={syncLeaderboardNow}
                disabled={isSyncingLeaderboard}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingLeaderboard ? 'animate-spin' : ''}`} />
                {isSyncingLeaderboard ? 'Syncing...' : 'Sync My Scores'}
              </button>
              <button
                type="button"
                onClick={signOutGoogleAccount}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </>
        ) : (
          <>
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                Global Score Sync
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Sign in with Google to sync XP &amp; personal bests.
              </p>
            </div>
            <button
              type="button"
              onClick={signInGoogle}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-2 shrink-0 shadow-md shadow-blue-600/20 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Sign In &amp; Sync
            </button>
          </>
        )}
      </section>

      {/* Primary Global Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 max-w-full overflow-x-auto no-scrollbar self-start">
          {(
            [
              { id: 'xp', label: 'Best Players', icon: Trophy },
              { id: 'bestGames', label: 'Best Games', icon: Sparkles },
              { id: 'game', label: 'By Game', icon: Gamepad2 },
              { id: 'ranks', label: 'Ranks', icon: Shield },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setMode(t.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-all duration-200 cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {t.label}
              </button>
            );
          })}
        </div>

        {mode === 'game' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[175px] sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={gameSearch}
                onChange={(e) => setGameSearch(e.target.value)}
                placeholder="Search game or genre..."
                aria-label="Search leaderboard games"
                className="w-full min-h-[42px] pl-8 pr-8 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              {gameSearch && (
                <button
                  type="button"
                  onClick={() => setGameSearch('')}
                  aria-label="Clear game search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <select
              value={selectedGame}
              onChange={(e) => setSelectedGame(e.target.value as GameId)}
              aria-label="Select game leaderboard"
              className="min-h-[42px] px-3.5 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
            >
              {filteredGames.length === 0 ? (
                <option value={selectedGame}>No games match</option>
              ) : (
                filteredGames.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title} ({g.category})
                  </option>
                ))
              )}
            </select>
            <button
              type="button"
              onClick={() => openGame(selectedGame)}
              className="min-h-[42px] px-3.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Play
            </button>
          </div>
        )}

        {mode === 'bestGames' && (
          <span className="text-xs font-semibold text-blue-600 dark:text-sky-400">
            Ranked by Most Played Globally
          </span>
        )}
      </div>

      {(syncError || errorMsg) && (
        <div className="rounded-2xl bg-rose-500/10 border border-rose-500/30 p-4 text-xs text-rose-600 dark:text-rose-400">
          {syncError || errorMsg}
        </div>
      )}

      {/* Animated Tab Body */}
      <div key={mode} className="animate-tab-forward space-y-4">
        {/* Best Players Category Sub-Tabs */}
        {mode === 'xp' && (
          <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
            {PLAYER_CATEGORIES.map((cat) => {
              const active = playerCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPlayerCategory(cat)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    active
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cat === 'All' ? 'Overall XP' : cat}
                </button>
              );
            })}
          </div>
        )}

        {/* Ranks Tier Sub-Tabs & Summary */}
        {mode === 'ranks' && (
          <div className="space-y-4">
            <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 overflow-x-auto no-scrollbar">
              <button
                type="button"
                onClick={() => setSelectedRankId('all')}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                  selectedRankId === 'all'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>All Ranks</span>
                <span className="font-mono text-[10px] opacity-80 tabular-nums">
                  {xpRows.length}
                </span>
              </button>

              {RANK_TIERS.map((tier) => {
                const active = selectedRankId === tier.id;
                const isYours = playerRank.id === tier.id;
                const shortName = tier.name.split(' ')[0];
                const count = rankTierCounts[tier.id] ?? 0;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => setSelectedRankId(tier.id)}
                    className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center gap-2 ${
                      active
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: tier.accentHex }}
                    />
                    <span>{shortName}</span>
                    {isYours && (
                      <span
                        className={`text-[9px] font-bold uppercase px-1 ${
                          active ? 'text-sky-200' : 'text-blue-500'
                        }`}
                      >
                        You
                      </span>
                    )}
                    <span className="font-mono text-[11px] opacity-80 tabular-nums pl-1 border-l border-current/20">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeRankTier ? (
              <div
                key={activeRankTier.id}
                className="rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-4 flex flex-wrap items-center justify-between gap-3 animate-screen-reveal"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center border shrink-0"
                    style={{
                      backgroundColor: `${activeRankTier.accentHex}20`,
                      borderColor: `${activeRankTier.accentHex}50`,
                      color: activeRankTier.accentHex,
                    }}
                  >
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                        {activeRankTier.name}
                      </h2>
                      <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        {activeRankTier.maxLevel !== null
                          ? `Lv. ${activeRankTier.minLevel}–${activeRankTier.maxLevel}`
                          : `Lv. ${activeRankTier.minLevel}+`}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-blue-600 dark:text-sky-400">
                      {activeRankTier.perkLabel}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold">
                  {playerRank.id === activeRankTier.id ? (
                    <span className="inline-flex items-center gap-1 text-blue-600 dark:text-sky-400">
                      <Check className="w-4 h-4" /> Your Current Rank
                    </span>
                  ) : playerLevel >= activeRankTier.minLevel ? (
                    <span className="inline-flex items-center gap-1 text-emerald-500">
                      <Check className="w-4 h-4" /> Unlocked
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <Lock className="w-3.5 h-3.5" /> Unlocks at Lv. {activeRankTier.minLevel}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-4 flex flex-wrap items-center justify-between gap-3 animate-screen-reveal">
                <div>
                  <p className="text-xs font-semibold text-blue-600 dark:text-sky-400">
                    Your Rank · Lv. {playerLevel}
                  </p>
                  <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {playerRank.fullTitle}
                  </h2>
                </div>
                <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400">
                  {playerRank.perkLabel}
                  {playerRank.nextRank
                    ? ` · ${playerRank.nextRank.name} at Lv.${playerRank.nextRank.minLevel}`
                    : ''}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Data Container */}
        <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 overflow-hidden shadow-sm">
          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Loading live global rankings...
            </div>
          ) : mode === 'xp' ? (
            playerCategory === 'All' ? (
              xpRows.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                  No players ranked yet — sign in and sync to claim #1!
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {xpRows.map((row, idx) => {
                    const isSelf = authUser?.uid === row.uid;
                    const favTitle =
                      row.favoriteGameId && row.favoriteGameId !== 'none'
                        ? GAME_MAP[row.favoriteGameId]?.title
                        : null;
                    const rowRank = getRankFromLevel(row.level);
                    return (
                      <div
                        key={row.uid}
                        className={`px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 ${
                          isSelf ? 'bg-blue-600/10' : ''
                        }`}
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <span
                            className={`min-w-[2.5rem] h-9 px-2 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 tracking-wide ${
                              idx === 0
                                ? 'bg-amber-400 text-slate-950'
                                : idx === 1
                                  ? 'bg-slate-300 text-slate-950'
                                  : idx === 2
                                    ? 'bg-orange-400 text-slate-950'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {idx === 0 ? <Crown className="w-4 h-4" /> : `#${idx + 1}`}
                          </span>
                          <PlayerAvatar avatarId={row.avatarId} size={38} />
                          <div className="min-w-0">
                            <p className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                              {row.displayName} {isSelf ? '(You)' : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              <span style={{ color: rowRank.accentHex }} className="font-semibold">
                                {rowRank.name}
                              </span>{' '}
                              · Lv. {row.level} · {row.totalGamesPlayed} plays
                              {favTitle ? ` · Fav: ${favTitle}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
                            {row.xp.toLocaleString()} XP
                          </p>
                          {row.bestStreak > 0 && (
                            <p className="text-[11px] font-mono text-orange-500 flex items-center justify-end gap-0.5 tabular-nums">
                              <Flame className="w-3 h-3" />
                              {row.bestStreak}d
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : categoryRows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No synced {playerCategory} high scores yet — play {playerCategory} games &amp; sync to lead!
              </div>
            ) : (
              <div
                key={`cat-${playerCategory}`}
                className="divide-y divide-slate-100 dark:divide-slate-800/80 animate-screen-reveal"
              >
                {categoryRows.map((row, idx) => {
                  const isSelf = authUser?.uid === row.uid;
                  const bestTitle = GAME_MAP[row.bestGameId]?.title ?? row.bestGameId;
                  return (
                    <div
                      key={row.uid}
                      className={`px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 ${
                        isSelf ? 'bg-blue-600/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span
                          className={`min-w-[2.5rem] h-9 px-2 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 tracking-wide ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-950'
                                : idx === 2
                                  ? 'bg-orange-400 text-slate-950'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {idx === 0 ? <Crown className="w-4 h-4" /> : `#${idx + 1}`}
                        </span>
                        <PlayerAvatar avatarId={row.avatarId} size={38} />
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                            {row.displayName} {isSelf ? '(You)' : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {row.gamesCount} {playerCategory} {row.gamesCount === 1 ? 'game' : 'games'} · Best: {bestTitle} ({row.bestGameScore.toLocaleString()})
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
                          {row.totalScore.toLocaleString()} pts
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {row.totalPlays} plays
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : mode === 'bestGames' ? (
            sortedBestGames.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No global game records synced yet. Play any game and sync scores to lead the board!
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {sortedBestGames.map((entry, idx) => {
                  const meta = GAME_MAP[entry.gameId];
                  if (!meta) return null;
                  const isChampSelf = authUser?.uid && entry.championUid === authUser.uid;
                  return (
                    <div
                      key={entry.gameId}
                      className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span
                          className={`min-w-[2.5rem] h-9 px-2 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 tracking-wide ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-950'
                                : idx === 2
                                  ? 'bg-orange-400 text-slate-950'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {idx === 0 ? <Crown className="w-4 h-4" /> : `#${idx + 1}`}
                        </span>

                        <GameArtwork gameId={entry.gameId} className="w-16 h-12 rounded-xl shrink-0" />

                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {meta.title}
                            </h3>
                            <span className="text-[10px] font-semibold text-blue-600 dark:text-sky-400">
                              {meta.category}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-sky-400 tabular-nums">
                              <Play className="w-3 h-3 fill-current" />
                              {entry.totalPlays.toLocaleString()} global {entry.totalPlays === 1 ? 'play' : 'plays'}
                            </span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Users className="w-3 h-3" />
                              {entry.playersCount} {entry.playersCount === 1 ? 'player' : 'players'}
                            </span>
                            {entry.topScore > 0 && (
                              <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                                <PlayerAvatar avatarId={entry.championAvatar} size={18} />
                                Top: {entry.championName}
                                {isChampSelf ? ' (You)' : ''}
                              </span>
                            )}
                            {entry.favoriteVotes > 0 && (
                              <span className="inline-flex items-center gap-1 text-rose-500 font-semibold tabular-nums">
                                <Heart className="w-3 h-3 fill-rose-500" />
                                {entry.favoriteVotes}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <div className="text-left sm:text-right">
                          <p className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">
                            Top Record
                          </p>
                          <p className="font-mono text-base font-extrabold tabular-nums text-blue-600 dark:text-sky-400">
                            {entry.topScore > 0 ? entry.topScore.toLocaleString() : '—'}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGame(entry.gameId);
                              setMode('game');
                            }}
                            className="min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            Board
                          </button>
                          <button
                            type="button"
                            onClick={() => openGame(entry.gameId)}
                            className="min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                            Play
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : mode === 'ranks' ? (
            filteredRankPlayers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No global players in {activeRankTier?.name ?? 'this rank'} yet — keep leveling up to claim the top spot!
              </div>
            ) : (
              <div
                key={`rank-list-${selectedRankId}`}
                className="divide-y divide-slate-100 dark:divide-slate-800/80 animate-screen-reveal"
              >
                {filteredRankPlayers.map((row, idx) => {
                  const isSelf = authUser?.uid === row.uid;
                  const rowRank = getRankFromLevel(row.level);
                  return (
                    <div
                      key={row.uid}
                      className={`px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 ${
                        isSelf ? 'bg-blue-600/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span
                          className={`min-w-[2.5rem] h-9 px-2 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 tracking-wide ${
                            idx === 0
                              ? 'bg-amber-400 text-slate-950'
                              : idx === 1
                                ? 'bg-slate-300 text-slate-950'
                                : idx === 2
                                  ? 'bg-orange-400 text-slate-950'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {idx === 0 ? <Crown className="w-4 h-4" /> : `#${idx + 1}`}
                        </span>
                        <PlayerAvatar avatarId={row.avatarId} size={38} />
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                            {row.displayName} {isSelf ? '(You)' : ''}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            <span style={{ color: rowRank.accentHex }} className="font-bold">
                              {rowRank.fullTitle}
                            </span>{' '}
                            · Lv. {row.level} · {row.totalGamesPlayed} plays
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono text-sm font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
                          {row.xp.toLocaleString()} XP
                        </p>
                        <p className="text-[11px] font-mono text-emerald-500">
                          {rowRank.xpBonusPercent > 0 ? `+${rowRank.xpBonusPercent}% Boost` : 'Base XP'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : gameRows.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No global scores recorded for {GAME_MAP[selectedGame].title} yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {gameRows.map((row, idx) => {
                const isSelf = authUser?.uid === row.uid;
                return (
                  <div
                    key={`${row.uid}_${row.gameId}`}
                    className={`px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 ${
                      isSelf ? 'bg-blue-600/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span
                        className={`min-w-[2.5rem] h-9 px-2 rounded-xl font-mono text-xs font-extrabold flex items-center justify-center shrink-0 tracking-wide ${
                          idx === 0
                            ? 'bg-amber-400 text-slate-950'
                            : idx === 1
                              ? 'bg-slate-300 text-slate-950'
                              : idx === 2
                                ? 'bg-orange-400 text-slate-950'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {idx === 0 ? <Crown className="w-4 h-4" /> : `#${idx + 1}`}
                      </span>
                      <PlayerAvatar avatarId={row.avatarId} size={38} />
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                          {row.displayName} {isSelf ? '(You)' : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {GAME_MAP[row.gameId]?.title}
                        </p>
                      </div>
                    </div>

                    <p className="font-mono text-base font-extrabold tabular-nums text-slate-900 dark:text-white shrink-0">
                      {row.highScore.toLocaleString()}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
