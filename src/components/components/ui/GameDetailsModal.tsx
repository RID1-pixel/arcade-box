import { createPortal } from 'react-dom';
import { Award, BookOpen, Gamepad2, Keyboard, Play, Star, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GameMeta, GameStats } from '../../types';
import { getDifficultyMeta } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { GameArtwork } from './GameArtwork';

interface GameDetailsModalProps {
  game: GameMeta;
  stats: GameStats;
  onClose: () => void;
  onPlay?: () => void;
  hidePlayButton?: boolean;
}

export function GameDetailsModal({
  game,
  stats,
  onClose,
  onPlay,
  hidePlayButton = false,
}: GameDetailsModalProps) {
  const { favorites, toggleFavorite, settings } = useApp();
  const isFavorite = favorites.includes(game.id);
  const diffMeta = getDifficultyMeta(settings.difficulty);

  const modal = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-sm animate-screen-reveal overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`${game.title} game page`}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          haptics.tap();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-auto animate-arcade-pop">
        {/* Artwork Header */}
        <div className="h-44 sm:h-48 w-full relative">
          <GameArtwork gameId={game.id} className="w-full h-full" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#060913]/90 via-[#060913]/25 to-transparent" />
          <div className="absolute top-3 right-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleFavorite(game.id)}
              aria-label={isFavorite ? 'Remove favorite' : 'Add favorite'}
              className="w-10 h-10 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/15 flex items-center justify-center text-white cursor-pointer"
            >
              <Star
                className={`w-4.5 h-4.5 ${
                  isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                }`}
              />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close game page"
              className="w-10 h-10 rounded-xl bg-slate-950/75 hover:bg-slate-900 border border-white/15 flex items-center justify-center text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="absolute bottom-3.5 left-4 right-4 text-white">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
              {game.category}
            </span>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight">
              {game.title}
            </h2>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {game.tagline}
          </p>

          {/* Player Record Grid */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-slate-50 dark:bg-[#070C19] border border-slate-200 dark:border-slate-800 py-2.5 px-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                High Score
              </p>
              <p className="font-mono text-sm sm:text-base font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums truncate">
                {stats.nativeBestLabel || (stats.highScore > 0 ? stats.highScore.toLocaleString() : '—')}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-[#070C19] border border-slate-200 dark:border-slate-800 py-2.5 px-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Final Best
              </p>
              <p className="font-mono text-sm sm:text-base font-extrabold text-blue-600 dark:text-sky-400 mt-0.5 tabular-nums">
                {stats.highScore > 0 ? `${stats.highScore.toLocaleString()} pts` : '—'}
              </p>
            </div>
            <div className="rounded-2xl bg-slate-50 dark:bg-[#070C19] border border-slate-200 dark:border-slate-800 py-2.5 px-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Last / Plays
              </p>
              <p className="font-mono text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white mt-0.5 tabular-nums truncate">
                {stats.nativeLastLabel || (stats.lastScore > 0 ? `${stats.lastScore}` : '—')} · {stats.gamesPlayed}x
              </p>
            </div>
          </div>

          {/* Controls */}
          <div className="rounded-2xl bg-blue-600/8 dark:bg-blue-950/30 border border-blue-500/25 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-blue-700 dark:text-sky-400 flex items-center gap-1.5">
                <Keyboard className="w-4 h-4" />
                Controls (PC &amp; Touch)
              </span>
              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {diffMeta.display}
              </span>
            </div>
            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
              {game.controlsSummary}
            </p>
          </div>

          {/* How to Play */}
          <div className="space-y-2">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-blue-500" />
              How to Play
            </h3>
            <ul className="space-y-2">
              {game.instructions.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed"
                >
                  <span className="w-5 h-5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold text-blue-600 dark:text-sky-400 flex items-center justify-center shrink-0 mt-0.5">
                    {idx + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Actions */}
          <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
            {!hidePlayButton && onPlay && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPlay();
                }}
                className="flex-1 min-h-[46px] px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Play {game.title}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className={`${
                hidePlayButton || !onPlay ? 'w-full' : 'sm:w-auto'
              } min-h-[46px] px-5 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer`}
            >
              {hidePlayButton ? <Award className="w-4 h-4 text-sky-400" /> : <Gamepad2 className="w-4 h-4" />}
              <span>{hidePlayButton ? 'Back to Game' : 'Close'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modal;
  return createPortal(modal, document.body);
}
