import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Globe,
  Lock,
  Mail,
  MessageSquareHeart,
  Play,
  Send,
  Shuffle,
  Star,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ACHIEVEMENTS } from '../../data/achievements';
import { GAME_MAP, GAMES } from '../../data/games';
import { getOffsetDateKey, getTodayDateKey } from '../../data/missions';
import {
  buildFeedbackMailtoHref,
  FEEDBACK_TARGET_EMAIL,
  FeedbackCategory,
  submitPlayerFeedback,
} from '../../services/feedback';
import { formatLeaderboardError } from '../../services/leaderboard';
import { getLevelFromXp, getRankFromLevel } from '../../utils/progression';
import { getWeeklyFeaturedGame, getWeeklyFeaturedGames } from '../../utils/weeklyFeatured';
import { ArcadeLogo } from '../ui/ArcadeLogo';
import { PlayerAvatar } from '../ui/Avatars';
import { GameArtwork } from '../ui/GameArtwork';
import { GameCard } from '../ui/GameCard';

function getMidnightCountdown(): string {
  const now = new Date();
  const nextMidnight = new Date(now);
  nextMidnight.setHours(24, 0, 0, 0);
  const totalSec = Math.max(0, Math.floor((nextMidnight.getTime() - now.getTime()) / 1000));
  const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function HomeScreen() {
  const {
    profile,
    stats,
    recents,
    unlockedAchievements,
    dailyMissions,
    streak,
    claimDailyMission,
    openGame,
    openRandomGame,
    openGamesCategory,
    setActiveTab,
    authUser,
    showToast,
  } = useApp();

  const [feedbackCategory, setFeedbackCategory] = useState<FeedbackCategory>('general');
  const [feedbackRating, setFeedbackRating] = useState<number>(5);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackSending, setFeedbackSending] = useState(false);
  const [feedbackStatus, setFeedbackStatus] = useState<'idle' | 'cloud' | 'local'>('idle');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = feedbackMessage.trim();
    if (trimmed.length < 3) {
      setFeedbackError('Please write at least a short sentence of feedback.');
      return;
    }
    setFeedbackError(null);
    setFeedbackSending(true);
    try {
      const res = await submitPlayerFeedback({
        user: authUser,
        authorName: profile.name,
        category: feedbackCategory,
        rating: feedbackRating,
        message: trimmed,
      });
      if (res.savedToCloud) {
        setFeedbackStatus('cloud');
        setFeedbackMessage('');
        showToast('Feedback sent! Thank you for sharing.');
      } else {
        setFeedbackStatus('local');
        showToast(`Tap Email to send directly to ${FEEDBACK_TARGET_EMAIL}.`);
      }
    } catch (err) {
      setFeedbackError(formatLeaderboardError(err));
    } finally {
      setFeedbackSending(false);
    }
  };

  const levelInfo = getLevelFromXp(profile.xp);
  const rankInfo = getRankFromLevel(levelInfo.level);
  const featuredGame = getWeeklyFeaturedGame();
  const featuredStats = stats[featuredGame.id];
  const highlightGames = getWeeklyFeaturedGames(9);

  const unlockedSet = new Set(unlockedAchievements.map((u) => u.id));
  const previewAchievements = [
    ...ACHIEVEMENTS.filter((a) => unlockedSet.has(a.id)).slice(-2),
    ...ACHIEVEMENTS.filter((a) => !unlockedSet.has(a.id)).slice(0, 2),
  ].slice(0, 3);

  const [refreshCountdown, setRefreshCountdown] = useState<string>(() => getMidnightCountdown());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setRefreshCountdown(getMidnightCountdown());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const recentGames = recents.map((id) => GAME_MAP[id]).filter(Boolean);
  const completedToday = dailyMissions.missions.filter((m) => m.progress >= m.target).length;
  const todayKey = getTodayDateKey();
  const playedToday = streak.lastPlayedDate === todayKey;
  const last7Days = Array.from({ length: 7 }, (_, i) => {
    const offset = i - 6;
    const key = getOffsetDateKey(offset);
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const dayLabel = d.toLocaleDateString(undefined, { weekday: 'narrow' });
    return {
      key,
      dayLabel,
      isToday: offset === 0,
      active: streak.activeDates.includes(key),
    };
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-6">
      {/* Brand Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <ArcadeLogo size={38} />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-none">
              ArcadeBox
            </h1>
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              v1.8 · {GAMES.length} Games · RID1 Labs
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openRandomGame()}
          className="min-h-[42px] px-4 py-2 rounded-2xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white flex items-center gap-2 shadow-md shadow-blue-600/20 cursor-pointer whitespace-nowrap shrink-0"
        >
          <Shuffle className="w-4 h-4" />
          Random
        </button>
      </div>

      {/* Hero + Player Level Summary */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden bg-[#060913] border border-blue-500/30 dark:border-cyan-400/25 text-white shadow-2xl shadow-blue-950/30 flex flex-col justify-between min-h-[240px]">
          <div className="absolute inset-0">
            <GameArtwork gameId={featuredGame.id} className="w-full h-full opacity-75 scale-105" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#050814] via-[#060B1E]/85 to-transparent" />
            <div className="absolute -right-10 -top-10 w-56 h-56 rounded-full bg-cyan-500/15 blur-3xl pointer-events-none" />
          </div>

          <div className="relative z-10 p-5 sm:p-7 flex flex-col justify-between h-full gap-5">
            <div className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-400/30 text-[11px] font-extrabold uppercase tracking-wider text-sky-300">
                Featured This Week · {featuredGame.category}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white/10 backdrop-blur-sm text-xs text-slate-200 font-mono tabular-nums">
                Best {featuredStats.highScore.toLocaleString()}
              </span>
            </div>

            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow">
                {featuredGame.title}
              </h2>
              <p className="mt-1.5 text-sm text-slate-200/90 max-w-md">{featuredGame.tagline}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => openGame(featuredGame.id)}
                className="min-h-[44px] px-6 py-2.5 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 active:scale-[0.99] text-white font-display font-black text-sm flex items-center gap-2 shadow-lg shadow-blue-600/35 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Play Now
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('games')}
                className="min-h-[44px] px-4 py-2 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white font-semibold text-sm transition-colors cursor-pointer"
              >
                All {GAMES.length} Games
              </button>
            </div>
          </div>
        </div>

        {/* Player Stats Card */}
        <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <PlayerAvatar avatarId={profile.avatarId} size={48} />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-blue-600 dark:text-sky-400">
                  Lv. {levelInfo.level} · {rankInfo.fullTitle}
                </p>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white truncate">
                  {profile.name}
                </h2>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5">
                  {rankInfo.xpBonusPercent > 0
                    ? `+${rankInfo.xpBonusPercent}% Match XP Boost`
                    : 'Base Match XP'}
                  {rankInfo.nextRank
                    ? ` · ${rankInfo.nextRank.name} at Lv.${rankInfo.nextRank.minLevel}`
                    : ' · Max Rank'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="text-xs font-semibold text-blue-600 dark:text-sky-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              Rank Ladder
            </button>
          </div>

          <div className="mt-4">
            <div className="flex items-baseline justify-between text-xs mb-1.5">
              <span className="font-medium text-slate-500 dark:text-slate-400">
                Next Level (Lv. {levelInfo.level + 1})
              </span>
              <span className="font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-300"
                style={{ width: `${Math.max(4, levelInfo.progressPercent)}%` }}
              />
            </div>
          </div>

          <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-3 gap-3 text-center">
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">XP</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                {profile.xp.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Played</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                {profile.totalGamesPlayed}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Awards</p>
              <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-white">
                {unlockedAchievements.length}/{ACHIEVEMENTS.length}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* AI Tournament, Multiplayer Lobby & Global Quick Launch (Blue & Black Branding) */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveTab('tournament')}
          className="text-left rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-blue-500/30 hover:border-blue-500 p-4 sm:p-5 flex items-center justify-between gap-4 shadow-sm transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-600/25">
              <Swords className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                AI Tournament
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                5, 7, or 9 rounds · MVP badges
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-blue-500 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('lobby')}
          className="text-left rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-sky-500/35 hover:border-sky-400 p-4 sm:p-5 flex items-center justify-between gap-4 shadow-sm transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#060913] border border-sky-500/50 text-sky-400 flex items-center justify-center shrink-0 relative">
              <Users className="w-5 h-5" />
              {levelInfo.level < 5 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center">
                  <Lock className="w-2.5 h-2.5" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                Multiplayer Lobby
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {levelInfo.level >= 5
                  ? 'Online & Wi-Fi Hotspot rooms'
                  : `Unlocks at Lv. 5 (Now Lv. ${levelInfo.level})`}
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-sky-400 shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('leaderboard')}
          className="text-left rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 hover:border-blue-500 p-4 sm:p-5 flex items-center justify-between gap-4 shadow-sm transition-all cursor-pointer"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#060913] border border-blue-500/40 text-sky-400 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Global Rankings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                Sync XP &amp; personal bests
              </p>
            </div>
          </div>
          <ArrowRight className="w-5 h-5 text-blue-500 shrink-0" />
        </button>
      </section>

      {/* Daily Streak */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
              playedToday
                ? 'bg-blue-600/15 text-sky-400 ring-1 ring-blue-500/40'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
            }`}
          >
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                {streak.currentStreak}d Streak
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                · Best {streak.bestStreak}d
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {playedToday ? 'Active today · +25 XP tomorrow' : 'Play 1 game today'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start md:self-auto">
          {last7Days.map((day) => (
            <div key={day.key} className="flex flex-col items-center gap-1">
              <span
                className={`text-[10px] font-semibold ${
                  day.isToday
                    ? 'text-blue-600 dark:text-sky-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {day.dayLabel}
              </span>
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center border text-xs font-bold transition-colors ${
                  day.active
                    ? 'bg-blue-600 border-blue-500 text-white shadow-sm shadow-blue-600/25'
                    : day.isToday
                      ? 'bg-blue-500/10 border-blue-500/50 text-blue-500 border-dashed'
                      : 'bg-slate-100 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-400'
                }`}
                title={day.key}
              >
                {day.active ? <Check className="w-4 h-4 stroke-[2.5]" /> : day.isToday ? '•' : ''}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Daily Missions */}
      <section>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Flame className="w-4 h-4 text-blue-500" />
            Daily Missions
          </h2>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-blue-600 dark:text-sky-400 tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              {refreshCountdown}
            </span>
            <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
              {completedToday}/{dailyMissions.missions.length}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {dailyMissions.missions.map((mission) => {
            const done = mission.progress >= mission.target;
            const pct = Math.min(100, Math.round((mission.progress / mission.target) * 100));
            return (
              <div
                key={mission.id}
                className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-colors ${
                  mission.claimed
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-500/30'
                    : done
                      ? 'bg-white dark:bg-[#0D1426] border-blue-500/60 shadow-sm'
                      : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800/90'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      {mission.title}
                    </h3>
                    <span className="font-mono text-xs font-bold text-blue-600 dark:text-sky-400 whitespace-nowrap tabular-nums">
                      +{mission.xpReward} XP
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {mission.description}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          done ? 'bg-emerald-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${Math.max(4, pct)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {mission.progress}/{mission.target}
                    </span>
                  </div>

                  {mission.claimed ? (
                    <div className="min-h-[36px] px-3 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold text-xs flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Claimed
                    </div>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={() => claimDailyMission(mission.id)}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-display font-bold text-xs shadow-sm shadow-blue-600/25 transition-all cursor-pointer"
                    >
                      Claim +{mission.xpReward} XP
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (mission.gameId) {
                          openGame(mission.gameId);
                        } else if (mission.category) {
                          openGamesCategory(mission.category);
                        } else {
                          openGamesCategory('All');
                        }
                      }}
                      className="w-full min-h-[38px] px-3 rounded-xl bg-slate-100 dark:bg-[#080D1B] hover:bg-blue-600 hover:text-white border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-sky-400 font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] cursor-pointer"
                    >
                      <span>
                        {mission.gameId
                          ? `Go · ${GAME_MAP[mission.gameId]?.title ?? 'Play'}`
                          : mission.category
                            ? `Go · ${mission.category}`
                            : 'Go · Games'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recently Played */}
      {recentGames.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-500" />
              Recent
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentGames.slice(0, 3).map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => openGame(game.id)}
                className="flex items-center gap-3.5 p-3 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 hover:border-blue-500/50 transition-all text-left cursor-pointer"
              >
                <GameArtwork gameId={game.id} className="w-16 h-14 rounded-xl shrink-0" />
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    {game.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    Best {stats[game.id].highScore.toLocaleString()} · Last{' '}
                    {stats[game.id].lastScore.toLocaleString()}
                  </p>
                </div>
                <span className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* New & Highlight Games Grid */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
            Featured Games This Week
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab('games')}
            className="text-xs font-semibold text-blue-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            View All {GAMES.length}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {highlightGames.map((game) => (
            <GameCard key={game.id} game={game} stats={stats[game.id]} onPlay={openGame} />
          ))}
        </div>
      </section>

      {/* Achievements Preview */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Trophy className="w-4 h-4 text-blue-500" />
            Awards
          </h2>
          <button
            type="button"
            onClick={() => setActiveTab('achievements')}
            className="text-xs font-semibold text-blue-600 dark:text-sky-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            {unlockedAchievements.length}/{ACHIEVEMENTS.length}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {previewAchievements.map((ach) => {
            const isUnlocked = unlockedSet.has(ach.id);
            return (
              <div
                key={ach.id}
                className={`p-3.5 rounded-2xl border flex items-center gap-3 ${
                  isUnlocked
                    ? 'bg-white dark:bg-[#0D1426] border-blue-500/40'
                    : 'bg-white/70 dark:bg-[#0D1426]/60 border-slate-200 dark:border-slate-800/80 opacity-85'
                }`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    isUnlocked
                      ? 'bg-blue-600/15 text-sky-400'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400'
                  }`}
                >
                  <Award className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                    {ach.title}
                  </h3>
                  <p className="text-[11px] font-mono font-semibold text-blue-600 dark:text-sky-400">
                    {isUnlocked ? 'Unlocked' : `+${ach.xpReward} XP`}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Player Feedback Card */}
      <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-blue-500/25 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/15 text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <MessageSquareHeart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white leading-tight">
                Send Game Feedback
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Tell us what you think · Direct to{' '}
                <a
                  href={`mailto:${FEEDBACK_TARGET_EMAIL}`}
                  className="text-blue-600 dark:text-sky-400 font-semibold hover:underline"
                >
                  {FEEDBACK_TARGET_EMAIL}
                </a>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 self-start sm:self-auto">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setFeedbackRating(star)}
                aria-label={`Rate ${star} stars`}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Star
                  className={`w-4 h-4 ${
                    star <= feedbackRating
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-slate-300 dark:text-slate-700'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSendFeedback} className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'general', label: 'General' },
                { id: 'gameplay', label: 'Gameplay' },
                { id: 'idea', label: 'Game Idea' },
                { id: 'bug', label: 'Bug Report' },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFeedbackCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  feedbackCategory === cat.id
                    ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-blue-500/50'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <textarea
            value={feedbackMessage}
            onChange={(e) => {
              setFeedbackMessage(e.target.value);
              if (feedbackStatus !== 'idle') setFeedbackStatus('idle');
            }}
            rows={3}
            maxLength={800}
            placeholder="Share what you love, ideas for new games, or anything to improve..."
            className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800 focus:outline-none focus:border-blue-500 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
          />

          {feedbackError && (
            <p className="text-xs font-semibold text-rose-500">{feedbackError}</p>
          )}

          {feedbackStatus === 'cloud' && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Feedback sent! Thank you for helping make ArcadeBox better.</span>
            </div>
          )}

          {feedbackStatus === 'local' && (
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/30 text-xs font-semibold text-sky-700 dark:text-sky-300 flex items-center justify-between gap-2 flex-wrap">
              <span>Ready to send via email directly to {FEEDBACK_TARGET_EMAIL}.</span>
              <a
                href={buildFeedbackMailtoHref({
                  authorName: profile.name,
                  category: feedbackCategory,
                  rating: feedbackRating,
                  message: feedbackMessage,
                })}
                className="underline font-bold"
              >
                Open Email Now
              </a>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={feedbackSending}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white font-display font-bold text-xs flex items-center gap-2 shadow-sm shadow-blue-600/25 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {feedbackSending ? 'Sending...' : 'Send Feedback'}
              </button>

              <a
                href={buildFeedbackMailtoHref({
                  authorName: profile.name,
                  category: feedbackCategory,
                  rating: feedbackRating,
                  message: feedbackMessage || 'Loving ArcadeBox! Here are my thoughts:',
                })}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#080D1B] hover:bg-slate-200 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs flex items-center gap-2"
              >
                <Mail className="w-3.5 h-3.5 text-blue-500" />
                Email {FEEDBACK_TARGET_EMAIL}
              </a>
            </div>

            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {feedbackMessage.length}/800
            </span>
          </div>
        </form>
      </section>
    </div>
  );
}
