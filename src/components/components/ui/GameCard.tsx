import { useState } from 'react';
import { BookOpen, Play, Star } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { isGameUpdatedUnplayed } from '../../data/games';
import { GameMeta, GameStats } from '../../types';
import { haptics } from '../../utils/haptics';
import { GameArtwork } from './GameArtwork';
import { GameDetailsModal } from './GameDetailsModal';

interface GameCardProps {
  game: GameMeta;
  stats: GameStats;
  onPlay: (id: GameMeta['id']) => void;
}

export function GameCard({ game, stats, onPlay }: GameCardProps) {
  const { favorites, toggleFavorite } = useApp();
  const [showDetails, setShowDetails] = useState(false);
  const isNew = !stats.tested && stats.gamesPlayed === 0;
  const isUpdated = isGameUpdatedUnplayed(game.id, stats);
  const isFavorite = favorites.includes(game.id);

  return (
    <>
      <div
        className={`group rounded-3xl bg-white dark:bg-[#0D1426] border overflow-hidden shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all duration-200 flex flex-col ${
          isFavorite
            ? 'border-amber-400/75 dark:border-amber-400/60 ring-1 ring-amber-400/25 hover:border-amber-400 hover:shadow-amber-500/10'
            : 'border-slate-200 dark:border-slate-800/90 hover:border-blue-500/80 dark:hover:border-cyan-400/70 hover:shadow-blue-600/10'
        }`}
      >
        <button
          type="button"
          onClick={() => onPlay(game.id)}
          aria-label={`Play ${game.title}`}
          className="relative h-36 w-full overflow-hidden text-left cursor-pointer active:scale-[0.99] transition-transform focus:outline-none bg-[#060B18]"
        >
          <GameArtwork
            gameId={game.id}
            className="w-full h-full transition-transform duration-300 group-hover:scale-[1.06]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050914]/90 via-[#050914]/15 to-white/[0.06]" />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
          {isUpdated ? (
            <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-mono text-[10px] font-extrabold tracking-wider shadow-md border border-white/25">
              UPDATED
            </span>
          ) : (
            isNew && (
              <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-mono text-[10px] font-extrabold tracking-wider shadow-md border border-white/20">
                NEW
              </span>
            )
          )}
          <span className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 group-hover:from-cyan-400 group-hover:to-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-950/50 group-hover:shadow-cyan-500/40 transition-all border border-white/20">
            <Play className="w-4 h-4 fill-current ml-0.5" />
          </span>
        </button>

        <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between gap-2.5">
          <div className="flex items-start justify-between gap-1.5">
            <button
              type="button"
              onClick={() => onPlay(game.id)}
              className="min-w-0 flex-1 text-left cursor-pointer focus:outline-none"
            >
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white truncate group-hover:text-blue-600 dark:group-hover:text-cyan-300 transition-colors">
                {game.title}
              </h3>
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-sky-400 mt-0.5">
                {game.category}
              </p>
            </button>

            <div className="flex items-center gap-0.5 -mr-1 -mt-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  haptics.tap();
                  setShowDetails(true);
                }}
                aria-label={`Open ${game.title} game page`}
                title="Game Page & Rules"
                className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-blue-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => toggleFavorite(game.id)}
                aria-label={isFavorite ? `Remove ${game.title} from favorites` : `Add ${game.title} to favorites`}
                aria-pressed={isFavorite}
                className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-90 cursor-pointer ${
                  isFavorite
                    ? 'bg-amber-400/15 text-amber-400 hover:bg-amber-400/25'
                    : 'text-slate-400 hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                }`}
              >
                <Star className={`w-4.5 h-4.5 ${isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
              </button>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs tabular-nums">
            <button
              type="button"
              onClick={() => onPlay(game.id)}
              className="text-slate-500 dark:text-slate-400 text-left cursor-pointer focus:outline-none truncate"
            >
              Best{' '}
              <strong className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {stats.nativeBestLabel || (stats.highScore > 0 ? stats.highScore.toLocaleString() : '—')}
              </strong>
            </button>

            <button
              type="button"
              onClick={() => {
                haptics.tap();
                setShowDetails(true);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-blue-600 hover:text-white text-[11px] font-semibold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer shrink-0"
            >
              Game Page
            </button>
          </div>
        </div>
      </div>

      {showDetails && (
        <GameDetailsModal
          game={game}
          stats={stats}
          onClose={() => setShowDetails(false)}
          onPlay={() => onPlay(game.id)}
        />
      )}
    </>
  );
}
