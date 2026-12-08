import { useApp } from '../../context/AppContext';
import { DIFFICULTY_LEVELS, getDifficultyMeta } from '../../utils/difficulty';

const TIER_RING_STYLES: Record<string, { ring: string; glow: string; bar: string }> = {
  easy: {
    ring: 'border-emerald-400/70 bg-emerald-500/15',
    glow: 'shadow-lg shadow-emerald-500/20',
    bar: 'bg-emerald-500',
  },
  medium: {
    ring: 'border-blue-400/70 bg-blue-500/15',
    glow: 'shadow-lg shadow-blue-500/20',
    bar: 'bg-blue-500',
  },
  difficult: {
    ring: 'border-orange-400/70 bg-orange-500/15',
    glow: 'shadow-lg shadow-orange-500/20',
    bar: 'bg-orange-500',
  },
  terrible: {
    ring: 'border-rose-400/70 bg-rose-500/15',
    glow: 'shadow-lg shadow-rose-500/25',
    bar: 'bg-rose-500',
  },
};

export function DifficultySlider({ compact = false }: { compact?: boolean }) {
  const { settings, setDifficulty } = useApp();
  const currentMeta = getDifficultyMeta(settings.difficulty);
  const style = TIER_RING_STYLES[currentMeta.id] ?? TIER_RING_STYLES.medium;

  return (
    <div
      className={
        compact
          ? 'space-y-3'
          : 'rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800/90 p-4 space-y-3.5'
      }
    >
      {/* Header + Big Impact Emoji Stage */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            AI &amp; Difficulty
          </span>
          <div className="mt-1 flex items-center gap-2">
            <span
              className={`px-2.5 py-0.5 rounded-lg border text-xs font-bold transition-colors duration-300 ${currentMeta.badgeClass}`}
            >
              {currentMeta.label}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {currentMeta.shortDesc}
          </p>
        </div>

        {/* Big Expressive Animated Emoji Orb */}
        <div
          className={`w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl border-2 flex items-center justify-center shrink-0 transition-all duration-300 ${style.ring} ${style.glow}`}
          aria-hidden="true"
        >
          <span
            key={currentMeta.id}
            className="text-4xl sm:text-5xl leading-none select-none animate-emoji-impact"
          >
            {currentMeta.emoji}
          </span>
        </div>
      </div>

      {/* Smooth Sliding Track */}
      <div className="relative pt-1">
        <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ease-out ${style.bar}`}
            style={{ width: `${((currentMeta.index + 0.5) / DIFFICULTY_LEVELS.length) * 100}%` }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={DIFFICULTY_LEVELS.length - 1}
          step={1}
          value={currentMeta.index}
          onChange={(e) => {
            const idx = Number(e.target.value);
            const next = DIFFICULTY_LEVELS[idx];
            if (next && next.id !== settings.difficulty) {
              setDifficulty(next.id);
            }
          }}
          aria-label="AI Difficulty Slider"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>

      {/* Large Interactive Emoji Buttons */}
      <div className="relative grid grid-cols-4 gap-1.5">
        {DIFFICULTY_LEVELS.map((tier) => {
          const active = tier.id === settings.difficulty;
          const tierStyle = TIER_RING_STYLES[tier.id];
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => setDifficulty(tier.id)}
              className={`min-h-[56px] px-1 py-1.5 rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-all duration-200 cursor-pointer ${
                active
                  ? `${tierStyle.ring} ${tierStyle.glow} scale-[1.03]`
                  : 'bg-white/70 dark:bg-[#0D1426] border-slate-200 dark:border-slate-800/80 opacity-75 hover:opacity-100'
              }`}
              aria-pressed={active}
            >
              <span
                className={`leading-none transition-transform duration-300 ${
                  active ? 'text-2xl sm:text-3xl scale-110' : 'text-xl sm:text-2xl'
                }`}
              >
                {tier.emoji}
              </span>
              <span
                className={`text-[10px] font-bold tracking-tight truncate max-w-full ${
                  active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {tier.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
