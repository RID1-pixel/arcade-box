import { useState } from 'react';
import { ArrowLeft, Check, ChevronRight, Coins, Flame, Heart, Lock, Medal, Pencil, Play, Settings, Shield, ShoppingBag, Sparkles, Trash2, Trophy } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ACHIEVEMENTS } from '../../data/achievements';
import { GAME_MAP, GAMES } from '../../data/games';
import { getMostFavoriteGame } from '../../services/leaderboard';
import { getLevelFromXp, getRankFromLevel, RANK_TIERS } from '../../utils/progression';
import { TOURNAMENT_MVP_BADGES } from '../../utils/tournamentAI';
import { AVATAR_OPTIONS, PlayerAvatar } from '../ui/Avatars';
import { GameArtwork } from '../ui/GameArtwork';

function formatPlayTime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}

export function ProfileScreen() {
  const {
    profile,
    updatePlayerName,
    setAvatar,
    stats,
    streak,
    unlockedAchievements,
    tournamentHistory,
    tournamentMvpCounts,
    openGame,
    setActiveTab,
    requestConfirm,
    resetAllProgress,
    authUser,
  } = useApp();

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.name);
  const [subView, setSubView] = useState<'overview' | 'ranks' | 'mvp' | 'avatars'>('overview');

  const levelInfo = getLevelFromXp(profile.xp);
  const rankInfo = getRankFromLevel(levelInfo.level);
  const favoriteSummary = getMostFavoriteGame(stats);
  const favoriteMeta = favoriteSummary ? GAME_MAP[favoriteSummary.gameId] : null;
  const tourneyWins = tournamentHistory.filter((h) => h.outcome === 'player').length;
  const totalMvps = Object.values(tournamentMvpCounts).reduce((a, b) => a + b, 0);
  const unlockedRankCount = RANK_TIERS.filter((t) => levelInfo.level >= t.minLevel).length;
  const earnedMvpTypes = TOURNAMENT_MVP_BADGES.filter((b) => (tournamentMvpCounts[b.id] ?? 0) > 0).length;

  const handleSaveName = () => {
    updatePlayerName(nameDraft);
    setEditingName(false);
  };

  if (subView === 'ranks') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-5 animate-screen-reveal">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSubView('overview')}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 hover:border-blue-500/50 text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Profile
          </button>
          <span className="text-xs font-mono font-bold text-blue-600 dark:text-sky-400">
            Lv. {levelInfo.level} · {rankInfo.fullTitle}
          </span>
        </div>

        <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Shield className="w-5 h-5 text-blue-500" />
              <div>
                <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Rank Ladder
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {unlockedRankCount}/{RANK_TIERS.length} ranks unlocked · Higher ranks boost Match XP
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {RANK_TIERS.map((tier, idx) => {
              const isCurrent = idx === rankInfo.tierIndex;
              const isUnlocked = levelInfo.level >= tier.minLevel;
              const rangeLabel =
                tier.maxLevel !== null ? `Lv. ${tier.minLevel}–${tier.maxLevel}` : `Lv. ${tier.minLevel}+`;
              return (
                <div
                  key={tier.id}
                  className={`p-3.5 rounded-2xl border transition-colors ${
                    isCurrent
                      ? 'bg-blue-600/12 border-blue-500 ring-1 ring-blue-500/40'
                      : isUnlocked
                        ? 'bg-slate-50 dark:bg-[#080D1B] border-blue-500/30'
                        : 'bg-slate-50/70 dark:bg-[#080D1B]/60 border-slate-200 dark:border-slate-800/80 opacity-65'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-lg bg-slate-200/60 dark:bg-slate-800/80 tracking-wide"
                      style={{ color: tier.accentHex }}
                    >
                      {rangeLabel}
                    </span>
                    {isCurrent ? (
                      <span className="text-[10px] font-bold uppercase tracking-wider text-blue-500 dark:text-sky-400">
                        Current
                      </span>
                    ) : !isUnlocked ? (
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                  </div>
                  <p className="mt-1.5 font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    {tier.name}
                  </p>
                  <p className="mt-0.5 text-[11px] font-mono font-semibold text-blue-600 dark:text-sky-400">
                    {tier.perkLabel}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  if (subView === 'mvp') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-5 animate-screen-reveal">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSubView('overview')}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 hover:border-blue-500/50 text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Profile
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tournament')}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5" />
            Play Tournament
          </button>
        </div>

        <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Medal className="w-5 h-5 text-sky-400" />
              <div>
                <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                  Tournament MVP Badges
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tourneyWins} Tournament Wins · {totalMvps} Total MVPs Collected
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {TOURNAMENT_MVP_BADGES.map((b) => {
              const count = tournamentMvpCounts[b.id] ?? 0;
              return (
                <div
                  key={b.id}
                  className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                    count > 0
                      ? 'bg-blue-600/10 border-blue-500/40'
                      : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 opacity-65'
                  }`}
                >
                  <div>
                    <p className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {b.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {b.subtitle}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-slate-900/10 dark:bg-slate-900 font-mono text-sm font-extrabold text-blue-600 dark:text-sky-400">
                    ×{count}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  if (subView === 'avatars') {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-5 animate-screen-reveal">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSubView('overview')}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 hover:border-blue-500/50 text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Profile
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('store')}
            className="min-h-[42px] px-4 py-2 rounded-2xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Open Store
          </button>
        </div>

        <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                Avatars &amp; Colors
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                <Coins className="w-3.5 h-3.5 text-amber-500" />
                <span className="font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                  {profile.coins.toLocaleString()} Coins
                </span>
                · {profile.unlockedAvatars.length}/{AVATAR_OPTIONS.length} Unlocked
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-2.5">
            {AVATAR_OPTIONS.map((opt) => {
              const active = profile.avatarId === opt.id;
              const unlocked = profile.unlockedAvatars.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    if (unlocked) {
                      setAvatar(opt.id);
                    } else {
                      setActiveTab('store');
                    }
                  }}
                  className={`relative flex flex-col items-center gap-1.5 p-2.5 rounded-2xl border transition-all cursor-pointer ${
                    active
                      ? 'bg-blue-600/10 border-blue-500 ring-2 ring-blue-500/30'
                      : unlocked
                        ? 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 hover:border-blue-500/40'
                        : 'bg-slate-50/70 dark:bg-[#080D1B]/60 border-slate-200 dark:border-slate-800/70 opacity-75 hover:opacity-100'
                  }`}
                  aria-label={unlocked ? `Select ${opt.label} avatar` : `Unlock ${opt.label} in Store`}
                  aria-pressed={active}
                >
                  <PlayerAvatar avatarId={opt.id} size={50} />
                  {!unlocked && (
                    <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-slate-950/85 text-amber-400 text-[9px] font-mono font-bold flex items-center gap-0.5">
                      <Lock className="w-2.5 h-2.5" />
                      {opt.price}
                    </span>
                  )}
                  {opt.animated && unlocked && (
                    <Sparkles className="w-3 h-3 text-amber-400 absolute top-1.5 right-1.5" />
                  )}
                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate max-w-full">
                    {opt.label}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          Profile
        </h1>

        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="min-h-[44px] px-4 py-2 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 hover:border-blue-500/50 text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4" />
          Settings
        </button>
      </div>

      {/* Player Card & Level */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <PlayerAvatar avatarId={profile.avatarId} size={68} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-semibold text-blue-600 dark:text-sky-400">
                  Level {levelInfo.level} · {rankInfo.fullTitle}
                </p>
                {rankInfo.xpBonusPercent > 0 && (
                  <span className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    +{rankInfo.xpBonusPercent}% Match XP
                  </span>
                )}
              </div>

              {editingName ? (
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    maxLength={20}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveName();
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500 w-44"
                    aria-label="Player name"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                    aria-label="Save name"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="mt-0.5 flex items-center gap-2">
                  <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white truncate">
                    {profile.name}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(profile.name);
                      setEditingName(true);
                    }}
                    className="min-h-[36px] min-w-[36px] rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center cursor-pointer"
                    aria-label="Edit player name"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              )}
              {authUser && (
                <p className="mt-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400 truncate">
                  Google Sync Active · {authUser.email || authUser.displayName}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-5 gap-2 sm:gap-4 text-center pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">XP</p>
              <p className="font-mono text-base font-bold tabular-nums">{profile.xp.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Games</p>
              <p className="font-mono text-base font-bold tabular-nums">{profile.totalGamesPlayed}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Streak</p>
              <p className="font-mono text-base font-bold tabular-nums text-orange-500 flex items-center justify-center gap-0.5">
                <Flame className="w-3.5 h-3.5 shrink-0" />
                {streak.currentStreak}d
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Awards</p>
              <p className="font-mono text-base font-bold tabular-nums">
                {unlockedAchievements.length}/{ACHIEVEMENTS.length}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Time</p>
              <p className="font-mono text-base font-bold tabular-nums">
                {formatPlayTime(profile.totalPlayTimeSeconds)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs mb-2">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Level {levelInfo.level + 1}
            </span>
            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-300"
              style={{ width: `${Math.max(4, levelInfo.progressPercent)}%` }}
            />
          </div>
          {rankInfo.nextRank && (
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              {rankInfo.levelsToNextRank} {rankInfo.levelsToNextRank === 1 ? 'level' : 'levels'} until{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {rankInfo.nextRank.name}
              </span>{' '}
              ({rankInfo.nextRank.perkLabel})
            </p>
          )}
        </div>
      </section>

      {/* Compact Rank Ladder & MVP Badges Buttons (Open Dedicated Sub-Pages) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <button
          type="button"
          onClick={() => setSubView('ranks')}
          className="w-full text-left rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/60 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-blue-600/15 border border-blue-500/30 text-blue-500 flex items-center justify-center shrink-0">
              <Shield className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Rank Ladder
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {rankInfo.fullTitle} · {unlockedRankCount}/{RANK_TIERS.length} Unlocked
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-sky-400 shrink-0 group-hover:translate-x-0.5 transition-transform">
            View
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('mvp')}
          className="w-full text-left rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/60 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-sky-500/15 border border-sky-400/30 text-sky-400 flex items-center justify-center shrink-0">
              <Medal className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Tournament MVP Badges
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {tourneyWins} Wins · {totalMvps} MVPs ({earnedMvpTypes}/{TOURNAMENT_MVP_BADGES.length} Types)
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-sky-400 shrink-0 group-hover:translate-x-0.5 transition-transform">
            View
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>
      </section>

      {/* Most Favorite Game */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 sm:p-6 shadow-sm">
        <div className="flex items-center gap-2 mb-3">
          <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Top Game
          </h2>
        </div>

        {favoriteSummary && favoriteMeta ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3.5 min-w-0">
              <GameArtwork gameId={favoriteMeta.id} className="w-20 h-16 rounded-xl shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-500">
                  {favoriteSummary.sharePercent}% of Plays
                </p>
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white truncate">
                  {favoriteMeta.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                  {favoriteSummary.gamesPlayed} plays · Best {favoriteSummary.highScore.toLocaleString()}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => openGame(favoriteMeta.id)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center justify-center gap-2 shrink-0 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              Play
            </button>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            Play any game to set your Top Game.
          </div>
        )}
      </section>

      {/* Compact Avatars & Colors Button (Opens Dedicated Sub-Page) */}
      <section>
        <button
          type="button"
          onClick={() => setSubView('avatars')}
          className="w-full text-left rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/60 p-4 sm:p-5 shadow-sm flex items-center justify-between gap-3 transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <PlayerAvatar avatarId={profile.avatarId} size={46} />
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                Avatars &amp; Colors
                <span className="text-[11px] font-mono font-bold text-amber-500 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5" />
                  {profile.coins.toLocaleString()}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {profile.unlockedAvatars.length}/{AVATAR_OPTIONS.length} Avatars Unlocked · Tap to equip or browse Store
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-sky-400 shrink-0 group-hover:translate-x-0.5 transition-transform">
            Open
            <ChevronRight className="w-4 h-4" />
          </span>
        </button>
      </section>

      {/* High Scores Table */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 overflow-hidden shadow-sm">
        <div className="p-5 sm:p-6 pb-3 flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            High Scores
          </h2>
          <button
            type="button"
            onClick={() =>
              requestConfirm({
                title: 'Are you sure?',
                message:
                  'Deleting your scores and data will wipe all high scores, XP, streaks, and awards from this device.',
                confirmLabel: 'Yes, Delete Scores',
                destructive: true,
                secondaryToggleLabel: authUser
                  ? 'Also delete my synced Global Leaderboard scores'
                  : undefined,
                onConfirm: (alsoDeleteCloud) => resetAllProgress(Boolean(alsoDeleteCloud)),
              })
            }
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-600/10 hover:bg-rose-600 text-rose-600 dark:text-rose-400 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Scores
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {GAMES.map((game) => {
            const s = stats[game.id];
            return (
              <div
                key={game.id}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <GameArtwork gameId={game.id} className="w-12 h-10 rounded-xl shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                      {game.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {s.gamesPlayed} {s.gamesPlayed === 1 ? 'session' : 'sessions'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.nativeBestLabel ? 'High / Pts' : 'Best'}
                    </p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {s.nativeBestLabel
                        ? `${s.nativeBestLabel} · ${s.highScore.toLocaleString()}`
                        : s.highScore > 0
                          ? s.highScore.toLocaleString()
                          : '—'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openGame(game.id)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-blue-600/10 hover:bg-blue-600 text-blue-600 dark:text-blue-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                    aria-label={`Play ${game.title}`}
                  >
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
