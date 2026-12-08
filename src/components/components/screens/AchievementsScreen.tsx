import { useState } from 'react';
import {
  Crown,
  Flame,
  Grid,
  Layers,
  Lock,
  Shield,
  Star,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ACHIEVEMENTS } from '../../data/achievements';
import { GAME_MAP } from '../../data/games';
import { AchievementDef } from '../../types';

type FilterMode = 'all' | 'unlocked' | 'locked';

function AchievementIcon({ iconKey, unlocked }: { iconKey: AchievementDef['iconKey']; unlocked: boolean }) {
  const cls = `w-5 h-5 ${unlocked ? 'text-amber-500' : 'text-slate-400 dark:text-slate-500'}`;
  switch (iconKey) {
    case 'trophy':
      return <Trophy className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'zap':
      return <Zap className={cls} />;
    case 'star':
      return <Star className={cls} />;
    case 'grid':
      return <Grid className={cls} />;
    case 'crown':
      return <Crown className={cls} />;
    case 'target':
      return <Target className={cls} />;
    case 'shield':
      return <Shield className={cls} />;
    case 'layers':
      return <Layers className={cls} />;
  }
}

export function AchievementsScreen() {
  const { unlockedAchievements } = useApp();
  const [filter, setFilter] = useState<FilterMode>('all');

  const unlockedMap = new Map(unlockedAchievements.map((u) => [u.id, u.unlockedAt]));
  const unlockedCount = unlockedAchievements.length;
  const pct = Math.round((unlockedCount / ACHIEVEMENTS.length) * 100);

  const visible = ACHIEVEMENTS.filter((a) => {
    const isUnlocked = unlockedMap.has(a.id);
    if (filter === 'unlocked') return isUnlocked;
    if (filter === 'locked') return !isUnlocked;
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          Achievements
        </h1>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 self-start">
          {(['all', 'unlocked', 'locked'] as FilterMode[]).map((mode) => {
            const active = filter === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode}
              </button>
            );
          })}
        </div>
      </div>

      {/* Summary Progress Card */}
      <div className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 p-5 shadow-sm">
        <div className="flex items-center justify-between text-sm mb-2.5">
          <span className="font-display font-bold text-slate-900 dark:text-white">
            Collection Progress
          </span>
          <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
            {unlockedCount} / {ACHIEVEMENTS.length} ({pct}%)
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-300"
            style={{ width: `${Math.max(unlockedCount > 0 ? 4 : 0, pct)}%` }}
          />
        </div>
      </div>

      {/* Achievement List */}
      {visible.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visible.map((ach) => {
            const unlockedAt = unlockedMap.get(ach.id);
            const isUnlocked = unlockedAt !== undefined;
            const gameTitle = ach.gameId ? GAME_MAP[ach.gameId]?.title : 'All Games';

            return (
              <div
                key={ach.id}
                className={`p-4 rounded-2xl border flex items-start gap-3.5 transition-colors ${
                  isUnlocked
                    ? 'bg-white dark:bg-[#0D1426] border-amber-500/40 shadow-sm'
                    : 'bg-white/60 dark:bg-[#0D1426]/55 border-slate-200 dark:border-slate-800/75'
                }`}
              >
                <div
                  className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                    isUnlocked
                      ? 'bg-amber-500/15 border border-amber-500/30'
                      : 'bg-slate-100 dark:bg-slate-800/80'
                  }`}
                >
                  <AchievementIcon iconKey={ach.iconKey} unlocked={isUnlocked} />
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
                      {ach.title}
                    </h3>
                    <span
                      className={`font-mono text-xs font-semibold shrink-0 tabular-nums ${
                        isUnlocked ? 'text-amber-500' : 'text-blue-600 dark:text-blue-400'
                      }`}
                    >
                      +{ach.xpReward} XP
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {ach.description}
                  </p>

                  <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{gameTitle}</span>
                    <span aria-hidden="true">·</span>
                    {isUnlocked ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        Unlocked {new Date(unlockedAt).toLocaleDateString()}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        Locked
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 p-10 text-center">
          <p className="font-display text-base font-bold text-slate-900 dark:text-white">
            {filter === 'unlocked'
              ? 'No achievements unlocked yet'
              : 'Every achievement unlocked!'}
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {filter === 'unlocked'
              ? 'Play any game to start unlocking milestones and bonus XP.'
              : 'You have mastered all challenges in ArcadeBox.'}
          </p>
        </div>
      )}
    </div>
  );
}
