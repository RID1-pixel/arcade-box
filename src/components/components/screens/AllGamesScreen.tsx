import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, Search, Shuffle, Star, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { GAMES, isGameUpdatedUnplayed } from '../../data/games';
import { GameCategory } from '../../types';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { getWeeklyFeaturedGame, getWeeklyFeaturedGames } from '../../utils/weeklyFeatured';
import { GameCard } from '../ui/GameCard';

const CATEGORIES: GameCategory[] = [
  'All',
  'Adventure',
  'Action',
  'Arcade',
  'Puzzle',
  'Sports',
  'Reflex',
];

type FilterMode = 'all' | 'favorites' | 'played' | 'unplayed';
type SortMode = 'featured' | 'az' | 'best' | 'plays';

export function AllGamesScreen() {
  const {
    stats,
    favorites,
    openGame,
    openRandomGame,
    requestedGamesCategory,
    clearRequestedGamesCategory,
  } = useApp();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<GameCategory>('All');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [sortMode, setSortMode] = useState<SortMode>('featured');

  useEffect(() => {
    if (!requestedGamesCategory) return;
    setCategory(requestedGamesCategory);
    setFilterMode('all');
    setQuery('');
    clearRequestedGamesCategory();
  }, [requestedGamesCategory, clearRequestedGamesCategory]);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const orderedGames = useMemo(() => {
    const normalized = query.trim().toLowerCase();

    const matched = GAMES.filter((game) => {
      if (category !== 'All' && game.category !== category) return false;
      const gStats = stats[game.id];
      if (filterMode === 'favorites' && !favSet.has(game.id)) return false;
      if (filterMode === 'played' && (!gStats || gStats.gamesPlayed === 0)) return false;
      if (
        filterMode === 'unplayed' &&
        gStats &&
        gStats.gamesPlayed > 0 &&
        !isGameUpdatedUnplayed(game.id, gStats)
      ) {
        return false;
      }

      if (normalized) {
        const matchesQuery =
          game.title.toLowerCase().includes(normalized) ||
          game.category.toLowerCase().includes(normalized) ||
          game.tagline.toLowerCase().includes(normalized);
        if (!matchesQuery) return false;
      }
      return true;
    });

    const weeklyTopIds = [
      getWeeklyFeaturedGame().id,
      ...getWeeklyFeaturedGames(9).map((g) => g.id),
    ];

    const sorted = [...matched].sort((a, b) => {
      if (sortMode === 'az') return a.title.localeCompare(b.title);
      if (sortMode === 'best') return (stats[b.id]?.highScore ?? 0) - (stats[a.id]?.highScore ?? 0);
      if (sortMode === 'plays') return (stats[b.id]?.gamesPlayed ?? 0) - (stats[a.id]?.gamesPlayed ?? 0);
      const aRank = weeklyTopIds.indexOf(a.id);
      const bRank = weeklyTopIds.indexOf(b.id);
      if (aRank !== -1 || bRank !== -1) {
        if (aRank === -1) return 1;
        if (bRank === -1) return -1;
        return aRank - bRank;
      }
      return 0;
    });

    // Always pin starred favorites at the top of All and of every category tab
    const starred = sorted.filter((g) => favSet.has(g.id));
    const unstarred = sorted.filter((g) => !favSet.has(g.id));
    return [...starred, ...unstarred];
  }, [category, favSet, filterMode, query, sortMode, stats]);

  const favoriteInCatCount = useMemo(() => {
    return GAMES.filter(
      (g) => (category === 'All' || g.category === category) && favSet.has(g.id)
    ).length;
  }, [category, favSet]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-2.5">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
            All Games
          </h1>
          <span className="font-mono text-xs font-bold text-blue-600 dark:text-sky-400 tabular-nums">
            {orderedGames.length}/{GAMES.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => openRandomGame()}
          className="min-h-[42px] px-4 py-2 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-display font-bold text-xs flex items-center gap-2 shadow-lg shadow-blue-600/25 cursor-pointer"
        >
          <Shuffle className="w-4 h-4" />
          Random
        </button>
      </div>

      {/* Search & Category Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 lg:max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${GAMES.length} games...`}
            aria-label="Search games"
            className="w-full min-h-[44px] pl-10 pr-10 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 max-w-full overflow-x-auto no-scrollbar self-start">
          {CATEGORIES.map((cat) => {
            const active = category === cat;
            const count =
              cat === 'All' ? GAMES.length : GAMES.filter((g) => g.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  haptics.tap();
                  sound.playTap();
                  setCategory(cat);
                }}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer flex flex-col items-center justify-center leading-tight ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{cat}</span>
                <span
                  className={`font-mono text-[10px] tabular-nums mt-0.5 ${
                    active ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'favorites', label: `Favorites (${favoriteInCatCount})` },
              { id: 'played', label: 'Played' },
              { id: 'unplayed', label: 'Unplayed' },
            ] as const
          ).map((f) => {
            const active = filterMode === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  haptics.tap();
                  sound.playTap();
                  setFilterMode(f.id);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? f.id === 'favorites'
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-blue-500/50'
                }`}
              >
                {f.id === 'favorites' && (
                  <Star className={`w-3.5 h-3.5 ${active ? 'fill-slate-950' : 'text-amber-400'}`} />
                )}
                <span>{f.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={sortMode}
            onChange={(e) => {
              haptics.tick();
              sound.playTap();
              setSortMode(e.target.value as SortMode);
            }}
            aria-label="Sort games"
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
          >
            <option value="featured">Sort: Featured</option>
            <option value="az">Sort: A–Z</option>
            <option value="best">Sort: Best Score</option>
            <option value="plays">Sort: Most Played</option>
          </select>
        </div>
      </div>

      {/* Results Grid */}
      {orderedGames.length > 0 ? (
        <div
          key={`${category}-${filterMode}-${sortMode}`}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-screen-reveal"
        >
          {orderedGames.map((game) => (
            <GameCard key={game.id} game={game} stats={stats[game.id]} onPlay={openGame} />
          ))}
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 p-8 text-center">
          <p className="font-display text-base font-bold text-slate-900 dark:text-white">
            {filterMode === 'favorites' ? 'No favorite games here yet' : 'No games found'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {filterMode === 'favorites'
              ? 'Tap the star on any game card to pin it to the top.'
              : 'Try clearing your search or changing filters.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('All');
              setFilterMode('all');
              setSortMode('featured');
            }}
            className="mt-4 min-h-[42px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      )}
    </div>
  );
}

