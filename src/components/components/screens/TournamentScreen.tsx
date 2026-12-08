import { useMemo, useState } from 'react';
import {
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  History,
  Medal,
  Play,
  Search,
  Shuffle,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GAME_MAP, GAMES } from '../../data/games';
import { GameId, TournamentLength, TournamentMvpBadgeId } from '../../types';
import { getDifficultyMeta } from '../../utils/difficulty';
import { TOURNAMENT_MVP_BADGES } from '../../utils/tournamentAI';
import { PlayerAvatar } from '../ui/Avatars';
import { DifficultySlider } from '../ui/DifficultySlider';
import { GameArtwork } from '../ui/GameArtwork';

function pickRandomLineup(count: number, seed: GameId[] = []): GameId[] {
  const chosen = [...seed];
  const pool = GAMES.map((g) => g.id).filter((id) => !chosen.includes(id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  while (chosen.length < count && pool.length > 0) {
    chosen.push(pool.shift()!);
  }
  return chosen.slice(0, count);
}

function MvpBadgeIcon({
  id,
  active,
}: {
  id: TournamentMvpBadgeId;
  active: boolean;
}) {
  const cls = `w-5 h-5 ${active ? 'text-sky-400' : 'text-slate-400 dark:text-slate-500'}`;
  switch (id) {
    case 'series-mvp':
      return <Trophy className={cls} />;
    case 'clean-sweep':
      return <Crown className={cls} />;
    case 'clutch-closer':
      return <Zap className={cls} />;
    case 'score-titan':
      return <Flame className={cls} />;
    case 'giant-slayer':
      return <Swords className={cls} />;
    case 'marathon-champ':
      return <Award className={cls} />;
  }
}

export function TournamentScreen() {
  const {
    profile,
    activeTournament,
    tournamentHistory,
    tournamentMvpCounts,
    clearTournamentHistory,
    requestConfirm,
    startTournament,
    advanceTournamentRound,
    exitTournament,
    setActiveTab,
    openGame,
  } = useApp();

  const [lobbyTab, setLobbyTab] = useState<'new' | 'history' | 'badges'>('new');
  const [length, setLength] = useState<TournamentLength>(5);
  const [lineupMode, setLineupMode] = useState<'random' | 'custom'>('random');
  const [randomQueue, setRandomQueue] = useState<GameId[]>(() => pickRandomLineup(5));
  const [customQueue, setCustomQueue] = useState<GameId[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);

  const filteredGames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return GAMES;
    return GAMES.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const effectiveRandomQueue = useMemo(() => {
    if (randomQueue.length === length) return randomQueue;
    return pickRandomLineup(length);
  }, [length, randomQueue]);

  const totalMvpBadges = useMemo(
    () => Object.values(tournamentMvpCounts).reduce((acc, n) => acc + n, 0),
    [tournamentMvpCounts]
  );

  const tournamentWinsCount = useMemo(
    () => tournamentHistory.filter((h) => h.outcome === 'player').length,
    [tournamentHistory]
  );

  const handleLengthChange = (nextLen: TournamentLength) => {
    setLength(nextLen);
    setRandomQueue(pickRandomLineup(nextLen));
    setCustomQueue((prev) => prev.slice(0, nextLen));
  };

  const toggleCustomGame = (id: GameId) => {
    setCustomQueue((prev) => {
      if (prev.includes(id)) return prev.filter((g) => g !== id);
      if (prev.length >= length) return [...prev.slice(0, length - 1), id];
      return [...prev, id];
    });
  };

  const activeQueue = lineupMode === 'random' ? effectiveRandomQueue : customQueue;
  const canLaunch = activeQueue.length === length;

  // 1. Active Tournament: Round Winner Animation Screen
  if (activeTournament && activeTournament.phase === 'ROUND_RESULT' && activeTournament.lastRound) {
    const lr = activeTournament.lastRound;
    const gameMeta = GAME_MAP[lr.gameId];
    const isFinalRound = activeTournament.currentRound >= activeTournament.totalRounds;
    const playerWonRound = lr.winner === 'player';
    const isDraw = lr.winner === 'draw';

    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        <div className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-6 sm:p-8 shadow-2xl text-center animate-arcade-pop">
          <div
            key={`round-badge-${lr.round}`}
            className={`w-20 h-20 rounded-3xl mx-auto flex items-center justify-center shadow-xl animate-trophy-pop ${
              playerWonRound
                ? 'bg-gradient-to-br from-blue-600 to-sky-400 text-white shadow-blue-500/30'
                : isDraw
                  ? 'bg-gradient-to-br from-amber-500 to-orange-400 text-slate-950 shadow-amber-500/25'
                  : 'bg-gradient-to-br from-purple-600 to-rose-500 text-white shadow-purple-500/30'
            }`}
          >
            {playerWonRound ? (
              <Crown className="w-10 h-10" />
            ) : isDraw ? (
              <Swords className="w-10 h-10" />
            ) : (
              <PlayerAvatar avatarId={activeTournament.aiAvatarId} size={64} />
            )}
          </div>

          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Round {lr.round}/{activeTournament.totalRounds} · {gameMeta.title}
            {lr.level ? ` · Lvl ${lr.level}` : ''} · {getDifficultyMeta(activeTournament.difficulty).display}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            {playerWonRound
              ? 'Round Won!'
              : isDraw
                ? 'Draw!'
                : `${activeTournament.aiName} Wins Round`}
          </h1>

          {/* VS Score Duel Card */}
          <div className="mt-6 grid grid-cols-3 items-center gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800">
            <div className="flex flex-col items-center gap-1.5">
              <PlayerAvatar avatarId={profile.avatarId} size={44} />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate max-w-full">
                {profile.name}
              </span>
              <span
                className={`font-mono text-2xl font-extrabold tabular-nums ${
                  playerWonRound ? 'text-blue-600 dark:text-blue-400' : 'text-slate-900 dark:text-white'
                }`}
              >
                {lr.playerScore.toLocaleString()}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Series
              </span>
              <span className="mt-1 font-mono text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {activeTournament.playerWins} — {activeTournament.aiWins}
              </span>
              {activeTournament.draws > 0 && (
                <span className="text-[10px] text-slate-400 tabular-nums">
                  {activeTournament.draws} {activeTournament.draws === 1 ? 'draw' : 'draws'}
                </span>
              )}
            </div>

            <div className="flex flex-col items-center gap-1.5">
              <PlayerAvatar avatarId={activeTournament.aiAvatarId} size={44} />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate max-w-full">
                {activeTournament.aiName}
              </span>
              <span
                className={`font-mono text-2xl font-extrabold tabular-nums ${
                  lr.winner === 'ai'
                    ? 'text-purple-600 dark:text-purple-400'
                    : 'text-slate-900 dark:text-white'
                }`}
              >
                {lr.aiScore.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Series Progress Dots */}
          <div className="mt-5 flex items-center justify-center gap-2 flex-wrap">
            {Array.from({ length: activeTournament.totalRounds }, (_, idx) => {
              const res = activeTournament.roundResults[idx];
              return (
                <div
                  key={idx}
                  className={`w-8 h-8 rounded-xl font-mono text-xs font-bold flex items-center justify-center border transition-all ${
                    res
                      ? res.winner === 'player'
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : res.winner === 'ai'
                          ? 'bg-purple-600 border-purple-500 text-white'
                          : 'bg-amber-500 border-amber-400 text-slate-950'
                      : idx === activeTournament.currentRound
                        ? 'border-blue-500 border-dashed text-blue-500'
                        : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                  }`}
                >
                  {idx + 1}
                </div>
              );
            })}
          </div>

          <div className="mt-7 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={advanceTournamentRound}
              className="flex-1 min-h-[48px] px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isFinalRound ? (
                <>
                  <Trophy className="w-5 h-5" />
                  Final Winner
                </>
              ) : (
                <>
                  <Play className="w-5 h-5 fill-current" />
                  Next: {GAME_MAP[activeTournament.gameQueue[activeTournament.currentRound]]?.title}
                  {activeTournament.gameLevels[activeTournament.currentRound]
                    ? ` · Lvl ${activeTournament.gameLevels[activeTournament.currentRound]} (90s)`
                    : ''}
                </>
              )}
            </button>
            <button
              type="button"
              onClick={exitTournament}
              className="min-h-[48px] px-5 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm cursor-pointer"
            >
              Quit
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. Active Tournament: Final Champion Celebration Screen
  if (activeTournament && activeTournament.phase === 'FINAL_SUMMARY') {
    const playerWonTourney = activeTournament.playerWins > activeTournament.aiWins;
    const tiedTourney = activeTournament.playerWins === activeTournament.aiWins;
    const mvp = activeTournament.mvp;
    const earnedBadges = activeTournament.earnedBadges ?? [];
    const mvpGame = mvp ? GAME_MAP[mvp.gameId] : null;

    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-6 pb-24 md:pb-12">
        <div className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-6 sm:p-8 shadow-2xl text-center animate-arcade-pop">
          <div
            className={`w-24 h-24 rounded-3xl mx-auto flex items-center justify-center shadow-2xl animate-trophy-pop ${
              playerWonTourney
                ? 'bg-gradient-to-br from-amber-400 via-yellow-500 to-orange-500 text-slate-950 shadow-amber-500/35'
                : tiedTourney
                  ? 'bg-gradient-to-br from-blue-600 to-sky-400 text-white shadow-blue-500/30'
                  : 'bg-gradient-to-br from-purple-600 to-rose-500 text-white shadow-purple-500/30'
            }`}
          >
            {playerWonTourney ? (
              <Trophy className="w-12 h-12" />
            ) : tiedTourney ? (
              <Swords className="w-12 h-12" />
            ) : (
              <PlayerAvatar avatarId={activeTournament.aiAvatarId} size={76} />
            )}
          </div>

          <p className="mt-4 text-xs font-bold uppercase tracking-wider text-sky-500 flex items-center justify-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            {activeTournament.totalRounds} Rounds · {getDifficultyMeta(activeTournament.difficulty).display}
          </p>
          <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white">
            {playerWonTourney
              ? 'Champion!'
              : tiedTourney
                ? 'Co-Champions!'
                : `${activeTournament.aiName} Wins`}
          </h1>

          <p className="mt-2 font-mono text-lg font-extrabold tabular-nums text-blue-600 dark:text-blue-400">
            {activeTournament.playerWins} — {activeTournament.aiWins}
            {activeTournament.draws > 0 ? ` (${activeTournament.draws} tied)` : ''}
          </p>

          <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-500/30 text-sm font-bold text-blue-700 dark:text-blue-300">
            <Award className="w-4 h-4" />
            +{activeTournament.bonusXpAwarded} XP
          </div>

          {/* MVP Round Highlight */}
          {mvp && mvpGame && (
            <div className="mt-5 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-blue-500/30 flex items-center justify-between gap-3 text-left">
              <div className="flex items-center gap-3 min-w-0">
                <GameArtwork gameId={mvp.gameId} className="w-12 h-10 rounded-xl shrink-0" />
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-sky-500">
                    MVP Round · R{mvp.round}
                  </span>
                  <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {mvpGame.title}
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="font-mono text-sm font-extrabold text-blue-600 dark:text-blue-400 tabular-nums">
                  {mvp.playerScore.toLocaleString()}
                </p>
                <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  vs {mvp.aiScore.toLocaleString()}
                </p>
              </div>
            </div>
          )}

          {/* Earned MVP Badges */}
          {earnedBadges.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {earnedBadges.map((bId) => {
                const def = TOURNAMENT_MVP_BADGES.find((b) => b.id === bId);
                if (!def) return null;
                return (
                  <div
                    key={bId}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600/15 border border-blue-500/35 text-xs font-bold text-blue-700 dark:text-sky-300"
                  >
                    <MvpBadgeIcon id={bId} active />
                    <span>{def.title}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Round-by-Round Breakdown */}
          <div className="mt-5 text-left rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {activeTournament.roundResults.map((res) => {
              const g = GAME_MAP[res.gameId];
              return (
                <div key={res.round} className="px-4 py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      R{res.round} · {g.title}
                      {res.level ? ` · Lvl ${res.level}` : ''}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {res.playerScore.toLocaleString()} vs {res.aiScore.toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold shrink-0 ${
                      res.winner === 'player'
                        ? 'bg-blue-600/15 text-blue-600 dark:text-blue-400'
                        : res.winner === 'ai'
                          ? 'bg-purple-600/15 text-purple-600 dark:text-purple-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {res.winner === 'player' ? 'Win' : res.winner === 'ai' ? 'AI' : 'Draw'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={exitTournament}
              className="flex-1 min-h-[48px] px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-sm shadow-lg shadow-blue-600/25 cursor-pointer"
            >
              New Tournament
            </button>
            <button
              type="button"
              onClick={() => {
                exitTournament();
                setActiveTab('home');
              }}
              className="min-h-[48px] px-5 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm cursor-pointer"
            >
              Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Fallback if somehow phase is IN_MATCH without activeGameId
  if (activeTournament && activeTournament.phase === 'IN_MATCH') {
    const curId = activeTournament.gameQueue[activeTournament.currentRound - 1];
    return (
      <div className="max-w-lg mx-auto px-4 pt-10 pb-24 text-center space-y-4">
        <h2 className="font-display text-2xl font-extrabold">Match Ready</h2>
        <button
          type="button"
          onClick={() => openGame(curId)}
          className="min-h-[48px] px-6 py-3 rounded-2xl bg-blue-600 text-white font-bold cursor-pointer"
        >
          Resume Round {activeTournament.currentRound}
        </button>
      </div>
    );
  }

  // 3. Tournament Hub (New Match · History · MVP Badges)
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Swords className="w-7 h-7 text-blue-500" />
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            Tournament
          </h1>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setLobbyTab('new')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              lobbyTab === 'new'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            New Match
          </button>
          <button
            type="button"
            onClick={() => setLobbyTab('history')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              lobbyTab === 'history'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            History ({tournamentHistory.length})
          </button>
          <button
            type="button"
            onClick={() => setLobbyTab('badges')}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              lobbyTab === 'badges'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Medal className="w-3.5 h-3.5" />
            MVP ({totalMvpBadges})
          </button>
        </div>
      </div>

      {lobbyTab === 'new' && (
        <div key="new" className="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-screen-reveal">
          {/* Left: Format & AI Difficulty */}
          <div className="lg:col-span-5 space-y-5">
            <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 shadow-sm space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Rounds
              </h2>
              <div className="grid grid-cols-3 gap-2.5">
                {([5, 7, 9] as TournamentLength[]).map((n) => {
                  const active = length === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => handleLengthChange(n)}
                      className={`min-h-[58px] rounded-2xl border flex flex-col items-center justify-center transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-600 border-blue-500 text-white shadow-lg shadow-blue-600/25'
                          : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500/40'
                      }`}
                    >
                      <span className="font-mono text-xl font-extrabold leading-none">{n}</span>
                      <span className="text-[11px] font-medium opacity-85 mt-1">Games</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 shadow-sm">
              <DifficultySlider compact />
            </section>

            <button
              type="button"
              disabled={!canLaunch}
              onClick={() => startTournament(length, activeQueue)}
              className={`w-full min-h-[54px] px-6 py-3.5 rounded-2xl font-display font-extrabold text-base flex items-center justify-center gap-2.5 transition-all ${
                canLaunch
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white shadow-xl shadow-blue-600/25 cursor-pointer active:scale-[0.99]'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Swords className="w-5 h-5" />
              {canLaunch
                ? `Start ${length}-Game Series`
                : `Pick ${length - customQueue.length} More`}
            </button>
          </div>

          {/* Right: Game Lineup */}
          <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Lineup ({activeQueue.length}/{length})
              </h2>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setLineupMode('random')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    lineupMode === 'random'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Random
                </button>
                <button
                  type="button"
                  onClick={() => setLineupMode('custom')}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    lineupMode === 'custom'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  Custom
                </button>
              </div>
            </div>

            {lineupMode === 'random' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {length} shuffled games
                  </span>
                  <button
                    type="button"
                    onClick={() => setRandomQueue(pickRandomLineup(length))}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    Shuffle
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {effectiveRandomQueue.map((id, idx) => {
                    const g = GAME_MAP[id];
                    return (
                      <div
                        key={id}
                        className="flex items-center gap-3 p-2.5 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800"
                      >
                        <span className="w-7 h-7 rounded-lg bg-blue-600/15 text-blue-600 dark:text-blue-400 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <GameArtwork gameId={id} className="w-11 h-9 rounded-lg shrink-0" />
                        <div className="min-w-0">
                          <p className="font-display text-xs font-bold text-slate-900 dark:text-white truncate">
                            {g.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {g.category}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {customQueue.length}/{length} selected
                  </span>
                  <div className="flex items-center gap-2">
                    {customQueue.length < length && (
                      <button
                        type="button"
                        onClick={() => setCustomQueue(pickRandomLineup(length, customQueue))}
                        className="min-h-[34px] px-3 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 text-xs font-semibold cursor-pointer"
                      >
                        Auto-Fill
                      </button>
                    )}
                    {customQueue.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setCustomQueue([])}
                        className="min-h-[34px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${GAMES.length} games...`}
                    aria-label="Search tournament games"
                    className="w-full min-h-[42px] pl-10 pr-9 py-2 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-500 transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {filteredGames.length === 0 ? (
                  <div className="py-8 text-center rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-dashed border-slate-200 dark:border-slate-800">
                    <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
                      No matches
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="mt-2 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Reset filter
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[360px] overflow-y-auto pr-1">
                    {filteredGames.map((g) => {
                      const orderIdx = customQueue.indexOf(g.id);
                      const selected = orderIdx !== -1;
                      return (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => toggleCustomGame(g.id)}
                          className={`p-2 rounded-2xl border text-left flex items-center gap-2.5 transition-all cursor-pointer ${
                            selected
                              ? 'bg-blue-600/15 border-blue-500 ring-1 ring-blue-500/40'
                              : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 hover:border-blue-500/40'
                          }`}
                        >
                          <GameArtwork gameId={g.id} className="w-10 h-9 rounded-lg shrink-0" />
                          <div className="min-w-0 flex-1">
                            <p className="font-display text-xs font-bold text-slate-900 dark:text-white truncate">
                              {g.title}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                              {selected ? `R${orderIdx + 1}` : g.category}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {lobbyTab === 'history' && (
        <section key="history" className="space-y-4 animate-screen-reveal">
          {tournamentHistory.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-10 text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-blue-600/15 text-blue-500 flex items-center justify-center mx-auto">
                <History className="w-7 h-7" />
              </div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                No Tournament History
              </h2>
              <button
                type="button"
                onClick={() => setLobbyTab('new')}
                className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer"
              >
                Start First Tournament
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {tournamentWinsCount} {tournamentWinsCount === 1 ? 'Win' : 'Wins'} · {tournamentHistory.length} Played
                </span>
                <button
                  type="button"
                  onClick={() =>
                    requestConfirm({
                      title: 'Are you sure?',
                      message:
                        'This will permanently delete all saved tournament match history from this device.',
                      confirmLabel: 'Yes, Clear History',
                      destructive: true,
                      onConfirm: () => clearTournamentHistory(),
                    })
                  }
                  className="min-h-[34px] px-3 rounded-xl bg-slate-100 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 hover:border-rose-500/40 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-rose-500 flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>
              </div>

              <div className="space-y-3">
                {tournamentHistory.map((entry) => {
                  const isWin = entry.outcome === 'player';
                  const isDraw = entry.outcome === 'draw';
                  const mvpMeta = GAME_MAP[entry.mvp.gameId];
                  const expanded = expandedHistoryId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-4 sm:p-5 shadow-sm space-y-3"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                              isWin
                                ? 'bg-blue-600 text-white'
                                : isDraw
                                  ? 'bg-amber-500/20 text-amber-500'
                                  : 'bg-slate-100 dark:bg-[#080D1B] text-slate-400'
                            }`}
                          >
                            {isWin ? (
                              <Trophy className="w-5 h-5" />
                            ) : isDraw ? (
                              <Swords className="w-5 h-5" />
                            ) : (
                              <PlayerAvatar avatarId={entry.aiAvatarId ?? 'nova'} size={36} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className={`text-[11px] font-bold uppercase tracking-wider ${
                                  isWin
                                    ? 'text-blue-600 dark:text-sky-400'
                                    : isDraw
                                      ? 'text-amber-500'
                                      : 'text-rose-500'
                                }`}
                              >
                                {isWin ? 'Champion' : isDraw ? 'Co-Champ' : 'Defeat'}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {new Date(entry.completedAt).toLocaleDateString()}
                              </span>
                            </div>
                            <p className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                              vs {entry.aiName} · {entry.totalRounds}R · {getDifficultyMeta(entry.difficulty).display}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="font-mono text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                            {entry.playerWins} — {entry.aiWins}
                          </p>
                          <p className="font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
                            +{entry.bonusXpAwarded} XP
                          </p>
                        </div>
                      </div>

                      {/* MVP & Badges Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-2 min-w-0">
                          {mvpMeta && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                              <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                              MVP: {mvpMeta.title} (R{entry.mvp.round} · {entry.mvp.playerScore.toLocaleString()})
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          {entry.earnedBadges.map((bId) => {
                            const def = TOURNAMENT_MVP_BADGES.find((b) => b.id === bId);
                            if (!def) return null;
                            return (
                              <span
                                key={bId}
                                className="px-2 py-0.5 rounded-lg bg-blue-600/15 text-blue-600 dark:text-sky-300 text-[10px] font-bold"
                              >
                                {def.title}
                              </span>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedHistoryId(expanded ? null : entry.id)
                            }
                            className="min-h-[28px] px-2.5 rounded-lg bg-slate-100 dark:bg-[#080D1B] text-[11px] font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1 cursor-pointer"
                          >
                            Rounds
                            {expanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {expanded && (
                        <div className="rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden">
                          {entry.roundResults.map((res) => {
                            const g = GAME_MAP[res.gameId];
                            return (
                              <div
                                key={res.round}
                                className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  R{res.round} · {g?.title ?? res.gameId}
                                  {res.level ? ` Lvl ${res.level}` : ''}
                                </span>
                                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                                  {res.playerScore.toLocaleString()} - {res.aiScore.toLocaleString()}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {lobbyTab === 'badges' && (
        <section key="badges" className="space-y-4 animate-screen-reveal">
          <div className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-600/15 text-blue-500 flex items-center justify-center">
                <Medal className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  Tournament MVP Badges
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tournamentWinsCount} Wins · {totalMvpBadges} Earned
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {TOURNAMENT_MVP_BADGES.map((badge) => {
              const count = tournamentMvpCounts[badge.id] ?? 0;
              const active = count > 0;
              return (
                <div
                  key={badge.id}
                  className={`p-4 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
                    active
                      ? 'bg-white dark:bg-[#0D1426] border-blue-500/45 shadow-sm'
                      : 'bg-white/60 dark:bg-[#0D1426]/55 border-slate-200 dark:border-slate-800/75 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-blue-600/15 border border-blue-500/35'
                          : 'bg-slate-100 dark:bg-slate-800/80'
                      }`}
                    >
                      <MvpBadgeIcon id={badge.id} active={active} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                        {badge.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {badge.subtitle}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-sm font-extrabold px-2.5 py-1 rounded-xl shrink-0 tabular-nums ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                    }`}
                  >
                    ×{count}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
