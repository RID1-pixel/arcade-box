import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const SIZE = 7;
const TOTAL_MOVES = 20;
const GEM_STYLES = [
  { color: '#38BDF8', glow: 'rgba(56, 189, 248, 0.45)', shape: 'diamond' },
  { color: '#2563EB', glow: 'rgba(37, 99, 235, 0.45)', shape: 'square' },
  { color: '#F43F5E', glow: 'rgba(244, 63, 94, 0.45)', shape: 'circle' },
  { color: '#10B981', glow: 'rgba(16, 185, 129, 0.45)', shape: 'hex' },
  { color: '#FACC15', glow: 'rgba(250, 204, 21, 0.45)', shape: 'diamond' },
  { color: '#A855F7', glow: 'rgba(168, 85, 247, 0.45)', shape: 'circle' },
] as const;

interface GemEntity {
  id: number;
  kind: number;
  row: number;
  col: number;
  popping?: boolean;
}

interface ScorePopup {
  id: number;
  row: number;
  col: number;
  text: string;
}

function buildGridFromGems(gems: GemEntity[]): (GemEntity | null)[][] {
  const grid: (GemEntity | null)[][] = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => null)
  );
  for (const g of gems) {
    if (g.row >= 0 && g.row < SIZE && g.col >= 0 && g.col < SIZE) {
      grid[g.row][g.col] = g;
    }
  }
  return grid;
}

function findMatchedIds(gems: GemEntity[]): Set<number> {
  const grid = buildGridFromGems(gems);
  const matched = new Set<number>();

  // Horizontal runs of 3+
  for (let r = 0; r < SIZE; r++) {
    let c = 0;
    while (c < SIZE) {
      const start = grid[r][c];
      if (!start) {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < SIZE && grid[r][end]?.kind === start.kind) end++;
      if (end - c >= 3) {
        for (let k = c; k < end; k++) {
          const item = grid[r][k];
          if (item) matched.add(item.id);
        }
      }
      c = end;
    }
  }

  // Vertical runs of 3+
  for (let c = 0; c < SIZE; c++) {
    let r = 0;
    while (r < SIZE) {
      const start = grid[r][c];
      if (!start) {
        r++;
        continue;
      }
      let end = r + 1;
      while (end < SIZE && grid[end][c]?.kind === start.kind) end++;
      if (end - r >= 3) {
        for (let k = r; k < end; k++) {
          const item = grid[k][c];
          if (item) matched.add(item.id);
        }
      }
      r = end;
    }
  }

  return matched;
}

function createCleanGems(nextIdFn: () => number): GemEntity[] {
  const kinds: number[][] = Array.from({ length: SIZE }, () =>
    Array.from({ length: SIZE }, () => Math.floor(Math.random() * GEM_STYLES.length))
  );

  // Eliminate starting matches
  let changed = true;
  let guard = 0;
  while (changed && guard < 40) {
    changed = false;
    guard++;
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const k = kinds[r][c];
        const horiz = c >= 2 && kinds[r][c - 1] === k && kinds[r][c - 2] === k;
        const vert = r >= 2 && kinds[r - 1][c] === k && kinds[r - 2][c] === k;
        if (horiz || vert) {
          kinds[r][c] = (k + 1 + Math.floor(Math.random() * (GEM_STYLES.length - 1))) % GEM_STYLES.length;
          changed = true;
        }
      }
    }
  }

  const gems: GemEntity[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      gems.push({ id: nextIdFn(), kind: kinds[r][c], row: r, col: c });
    }
  }
  return gems;
}

export function GemSwapGame() {
  const { recordGameSession } = useApp();
  const nextIdRef = useRef(1);
  const getNextId = useCallback(() => nextIdRef.current++, []);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [gems, setGems] = useState<GemEntity[]>(() => {
    const list: GemEntity[] = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        list.push({ id: nextIdRef.current++, kind: (r * 3 + c) % GEM_STYLES.length, row: r, col: c });
      }
    }
    return list;
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [shakeBoard, setShakeBoard] = useState(false);
  const [popups, setPopups] = useState<ScorePopup[]>([]);
  const [score, setScore] = useState(0);
  const [movesLeft, setMovesLeft] = useState(TOTAL_MOVES);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const gemsRef = useRef<GemEntity[]>(gems);
  gemsRef.current = gems;
  const busyRef = useRef(false);
  const scoreRef = useRef(0);
  const movesRef = useRef(TOTAL_MOVES);
  const startTimeRef = useRef(0);
  const sessionRecordedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const rafsRef = useRef<number[]>([]);
  const swipeRef = useRef<{ gemId: number; x: number; y: number } | null>(null);

  const clearAsyncHandles = useCallback(() => {
    for (const t of timersRef.current) window.clearTimeout(t);
    for (const r of rafsRef.current) cancelAnimationFrame(r);
    timersRef.current = [];
    rafsRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((x) => x !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  useEffect(() => {
    return () => clearAsyncHandles();
  }, [clearAsyncHandles]);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = scoreRef.current >= 500;
    if (won) {
      sound.playWin();
      sound.playCrowdCheer('win');
    } else {
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'gemswap',
      score: scoreRef.current,
      won,
      durationSeconds: Math.round((Date.now() - startTimeRef.current) / 1000),
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const startGame = useCallback(() => {
    clearAsyncHandles();
    busyRef.current = false;
    const fresh = createCleanGems(getNextId);
    gemsRef.current = fresh;
    setGems(fresh);
    setSelectedId(null);
    setShakeBoard(false);
    setPopups([]);
    scoreRef.current = 0;
    movesRef.current = TOTAL_MOVES;
    setScore(0);
    setMovesLeft(TOTAL_MOVES);
    setRewardSummary(null);
    startTimeRef.current = Date.now();
    sessionRecordedRef.current = false;
    sound.playTap();
    setGameState('PLAYING');
  }, [clearAsyncHandles, getNextId]);

  const togglePause = useCallback(() => {
    setGameState((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'q' || e.key === 'Q') {
        if (gameState === 'PLAYING' || gameState === 'PAUSED') togglePause();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, togglePause]);

  const addFloatingPopup = useCallback(
    (row: number, col: number, text: string) => {
      const id = getNextId();
      setPopups((prev) => [...prev, { id, row, col, text }]);
      scheduleTimeout(() => {
        setPopups((prev) => prev.filter((p) => p.id !== id));
      }, 800);
    },
    [getNextId, scheduleTimeout]
  );

  const resolveCascadeStep = useCallback(
    (currentGems: GemEntity[], cascade: number) => {
      const matched = findMatchedIds(currentGems);
      if (matched.size === 0) {
        busyRef.current = false;
        if (movesRef.current <= 0) {
          scheduleTimeout(finishGame, 160);
        }
        return;
      }

      const gained = matched.size * 15 * cascade;
      scoreRef.current += gained;
      setScore(scoreRef.current);
      if (cascade > 1) {
        sound.playWin();
        haptics.powerUp();
        if (cascade >= 3) sound.playCrowdCheer('goal');
      } else {
        sound.playScore();
        haptics.score();
      }

      // Calculate popup centroid
      let sumR = 0;
      let sumC = 0;
      let count = 0;
      const marked = currentGems.map((g) => {
        if (matched.has(g.id)) {
          sumR += g.row;
          sumC += g.col;
          count++;
          return { ...g, popping: true };
        }
        return g;
      });
      if (count > 0) {
        const label = cascade > 1 ? `+${gained} · ${cascade}X!` : `+${gained}`;
        addFloatingPopup(sumR / count, sumC / count, label);
      }

      gemsRef.current = marked;
      setGems(marked);

      // Step 2: remove popped gems and drop existing + spawn new gems from above
      scheduleTimeout(() => {
        const surviving = marked.filter((g) => !matched.has(g.id));
        const droppedInitial: GemEntity[] = [];
        const finalTargetRows = new Map<number, number>();

        for (let col = 0; col < SIZE; col++) {
          const colGems = surviving
            .filter((g) => g.col === col)
            .sort((a, b) => b.row - a.row); // bottom-most first

          colGems.forEach((g, idx) => {
            const targetRow = SIZE - 1 - idx;
            droppedInitial.push(g);
            finalTargetRows.set(g.id, targetRow);
          });

          const missing = SIZE - colGems.length;
          for (let m = 0; m < missing; m++) {
            const targetRow = missing - 1 - m;
            const spawnId = getNextId();
            const spawnGem: GemEntity = {
              id: spawnId,
              kind: Math.floor(Math.random() * GEM_STYLES.length),
              row: -1 - m, // start above the board edge
              col,
            };
            droppedInitial.push(spawnGem);
            finalTargetRows.set(spawnId, targetRow);
          }
        }

        gemsRef.current = droppedInitial;
        setGems(droppedInitial);

        // Next animation frames: move every gem to its target row so CSS transform glides smoothly!
        const r1 = requestAnimationFrame(() => {
          const r2 = requestAnimationFrame(() => {
            const settled = droppedInitial.map((g) => ({
              ...g,
              row: finalTargetRows.get(g.id) ?? g.row,
            }));
            gemsRef.current = settled;
            setGems(settled);

            // Wait for gravity slide, then check for cascade matches
            scheduleTimeout(() => {
              resolveCascadeStep(settled, cascade + 1);
            }, 240);
          });
          rafsRef.current.push(r2);
        });
        rafsRef.current.push(r1);
      }, 190);
    },
    [addFloatingPopup, finishGame, getNextId, scheduleTimeout]
  );

  const attemptSwap = useCallback(
    (gemA: GemEntity, gemB: GemEntity) => {
      if (busyRef.current || gameState !== 'PLAYING') return;
      const isAdjacent = Math.abs(gemA.row - gemB.row) + Math.abs(gemA.col - gemB.col) === 1;
      if (!isAdjacent) return;

      busyRef.current = true;
      setSelectedId(null);

      // Glide both gems into each other's position
      const swapped = gemsRef.current.map((g) => {
        if (g.id === gemA.id) return { ...g, row: gemB.row, col: gemB.col };
        if (g.id === gemB.id) return { ...g, row: gemA.row, col: gemA.col };
        return g;
      });
      gemsRef.current = swapped;
      setGems(swapped);
      sound.playTap();
      haptics.move();

      scheduleTimeout(() => {
        const matches = findMatchedIds(swapped);
        if (matches.size === 0) {
          // Spring back smoothly + shake
          sound.playError();
          haptics.error();
          setShakeBoard(true);
          const reverted = swapped.map((g) => {
            if (g.id === gemA.id) return { ...g, row: gemA.row, col: gemA.col };
            if (g.id === gemB.id) return { ...g, row: gemB.row, col: gemB.col };
            return g;
          });
          gemsRef.current = reverted;
          setGems(reverted);
          scheduleTimeout(() => {
            setShakeBoard(false);
            busyRef.current = false;
          }, 220);
          return;
        }

        const nextMoves = movesRef.current - 1;
        movesRef.current = nextMoves;
        setMovesLeft(nextMoves);
        resolveCascadeStep(swapped, 1);
      }, 210);
    },
    [gameState, resolveCascadeStep, scheduleTimeout]
  );

  const handleGemTap = useCallback(
    (gem: GemEntity) => {
      if (gameState !== 'PLAYING' || busyRef.current) return;
      if (selectedId === null) {
        sound.playTap();
        haptics.tap();
        setSelectedId(gem.id);
        return;
      }
      if (selectedId === gem.id) {
        setSelectedId(null);
        return;
      }
      const prev = gemsRef.current.find((g) => g.id === selectedId);
      if (!prev) {
        setSelectedId(gem.id);
        return;
      }
      const isAdj = Math.abs(prev.row - gem.row) + Math.abs(prev.col - gem.col) === 1;
      if (!isAdj) {
        sound.playTap();
        haptics.tap();
        setSelectedId(gem.id);
        return;
      }
      attemptSwap(prev, gem);
    },
    [attemptSwap, gameState, selectedId]
  );

  const handlePointerDown = (gem: GemEntity, e: React.PointerEvent) => {
    if (gameState !== 'PLAYING' || busyRef.current) return;
    swipeRef.current = { gemId: gem.id, x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (gem: GemEntity, e: React.PointerEvent) => {
    const start = swipeRef.current;
    swipeRef.current = null;
    if (!start || gameState !== 'PLAYING' || busyRef.current) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) >= 18) {
      const origin = gemsRef.current.find((g) => g.id === start.gemId);
      if (!origin) return;
      const dr = Math.abs(dy) > Math.abs(dx) ? (dy > 0 ? 1 : -1) : 0;
      const dc = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : -1) : 0;
      const neighbor = gemsRef.current.find(
        (g) => g.row === origin.row + dr && g.col === origin.col + dc
      );
      if (neighbor) attemptSwap(origin, neighbor);
      return;
    }
    handleGemTap(gem);
  };

  return (
    <GameLayout
      gameId="gemswap"
      gameState={gameState}
      score={score}
      won={score >= 500}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={<span className="font-mono text-xs font-bold text-sky-400">Moves {movesLeft}</span>}
    >
      <div
        className={`w-full max-w-sm rounded-3xl bg-[#0D1426] border border-slate-800 p-3 shadow-xl ${
          shakeBoard ? 'animate-gem-shake' : ''
        }`}
      >
        <div className="relative w-full aspect-square overflow-hidden rounded-2xl touch-none select-none">
          {/* Static background cells */}
          {Array.from({ length: SIZE * SIZE }).map((_, idx) => {
            const r = Math.floor(idx / SIZE);
            const c = idx % SIZE;
            return (
              <div
                key={`slot-${r}-${c}`}
                style={{
                  width: `${100 / SIZE}%`,
                  height: `${100 / SIZE}%`,
                  transform: `translate3d(${c * 100}%, ${r * 100}%, 0)`,
                }}
                className="absolute top-0 left-0 p-[3px] pointer-events-none"
              >
                <div className="w-full h-full rounded-xl bg-[#070B17]" />
              </div>
            );
          })}

          {/* Fluidly animated Gem entities */}
          {gems.map((gem) => {
            const style = GEM_STYLES[gem.kind] ?? GEM_STYLES[0];
            const isSel = selectedId === gem.id;
            return (
              <button
                key={gem.id}
                type="button"
                onPointerDown={(e) => handlePointerDown(gem, e)}
                onPointerUp={(e) => handlePointerUp(gem, e)}
                onPointerCancel={() => {
                  swipeRef.current = null;
                }}
                style={{
                  width: `${100 / SIZE}%`,
                  height: `${100 / SIZE}%`,
                  transform: `translate3d(${gem.col * 100}%, ${gem.row * 100}%, 0)`,
                  transition: 'transform 210ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="absolute top-0 left-0 p-[3px] cursor-pointer touch-none focus-visible:outline-none"
                aria-label={`Gem row ${gem.row + 1} col ${gem.col + 1}`}
              >
                <div
                  className={`w-full h-full rounded-xl flex items-center justify-center transition-all duration-200 ${
                    gem.popping
                      ? 'scale-0 opacity-0'
                      : isSel
                        ? 'ring-2 ring-white scale-105 bg-slate-800/90'
                        : 'hover:bg-slate-900/50 scale-100 opacity-100'
                  }`}
                >
                  <span
                    className={`w-[64%] h-[64%] shadow-md transition-transform duration-150 ${
                      style.shape === 'circle'
                        ? 'rounded-full'
                        : style.shape === 'hex'
                          ? 'rounded-xl'
                          : 'rounded-lg'
                    }`}
                    style={{
                      backgroundColor: style.color,
                      boxShadow: `0 0 10px ${style.glow}`,
                      transform: style.shape === 'diamond' ? 'rotate(45deg) scale(0.84)' : 'none',
                    }}
                  />
                </div>
              </button>
            );
          })}

          {/* Floating score & cascade popups */}
          {popups.map((pop) => (
            <div
              key={pop.id}
              style={{
                left: `${((pop.col + 0.5) / SIZE) * 100}%`,
                top: `${((pop.row + 0.3) / SIZE) * 100}%`,
              }}
              className="absolute z-20 pointer-events-none font-display font-extrabold text-xs sm:text-sm text-white drop-shadow-[0_2px_6px_rgba(56,189,248,0.85)] animate-float-score whitespace-nowrap"
            >
              {pop.text}
            </div>
          ))}
        </div>
      </div>
    </GameLayout>
  );
}
