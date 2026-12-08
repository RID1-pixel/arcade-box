import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Undo2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

type Board = number[][];
type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

function createEmptyGrid(): Board {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function cloneBoard(b: Board): Board {
  return b.map((row) => [...row]);
}

function addRandomTile(board: Board, fourRate = 0.1): Board {
  const empty: { r: number; c: number }[] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) empty.push({ r, c });
    }
  }
  if (empty.length === 0) return board;
  const pick = empty[Math.floor(Math.random() * empty.length)];
  const next = cloneBoard(board);
  next[pick.r][pick.c] = Math.random() < 1 - fourRate ? 2 : 4;
  return next;
}

function slideLineLeft(line: number[]): { row: number[]; gained: number; merged: boolean } {
  const nonZero = line.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  let merged = false;

  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      out.push(val);
      gained += val;
      merged = true;
      i++;
    } else {
      out.push(nonZero[i]);
    }
  }
  while (out.length < 4) out.push(0);
  return { row: out, gained, merged };
}

function moveBoard(
  board: Board,
  dir: Direction
): { next: Board; moved: boolean; gained: number; merged: boolean } {
  let next = createEmptyGrid();
  let moved = false;
  let gained = 0;
  let merged = false;

  if (dir === 'LEFT' || dir === 'RIGHT') {
    for (let r = 0; r < 4; r++) {
      const src = dir === 'LEFT' ? board[r] : [...board[r]].reverse();
      const res = slideLineLeft(src);
      const finalRow = dir === 'LEFT' ? res.row : [...res.row].reverse();
      next[r] = finalRow;
      gained += res.gained;
      if (res.merged) merged = true;
      if (finalRow.some((v, idx) => v !== board[r][idx])) moved = true;
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [board[0][c], board[1][c], board[2][c], board[3][c]];
      const src = dir === 'UP' ? col : [...col].reverse();
      const res = slideLineLeft(src);
      const finalCol = dir === 'UP' ? res.row : [...res.row].reverse();
      for (let r = 0; r < 4; r++) {
        next[r][c] = finalCol[r];
        if (finalCol[r] !== board[r][c]) moved = true;
      }
      gained += res.gained;
      if (res.merged) merged = true;
    }
  }

  return { next, moved, gained, merged };
}

function hasAnyMoves(board: Board): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] === 0) return true;
      if (r < 3 && board[r][c] === board[r + 1][c]) return true;
      if (c < 3 && board[r][c] === board[r][c + 1]) return true;
    }
  }
  return false;
}

function getMaxTile(board: Board): number {
  let max = 0;
  for (const row of board) {
    for (const v of row) {
      if (v > max) max = v;
    }
  }
  return max;
}

function getTileClasses(val: number): string {
  switch (val) {
    case 0:
      return 'bg-slate-200/70 dark:bg-[#090F20] text-transparent';
    case 2:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100';
    case 4:
      return 'bg-sky-100 dark:bg-sky-950/90 text-sky-900 dark:text-sky-200';
    case 8:
      return 'bg-blue-500 text-white';
    case 16:
      return 'bg-indigo-600 text-white';
    case 32:
      return 'bg-violet-600 text-white';
    case 64:
      return 'bg-fuchsia-600 text-white';
    case 128:
      return 'bg-amber-500 text-slate-950';
    case 256:
      return 'bg-orange-500 text-white';
    case 512:
      return 'bg-rose-500 text-white';
    case 1024:
      return 'bg-emerald-500 text-white';
    default:
      return 'bg-yellow-400 text-slate-950 ring-2 ring-yellow-200';
  }
}

interface TileEntity {
  id: number;
  val: number;
  row: number;
  col: number;
  isNew?: boolean;
  isMerged?: boolean;
}

function boardToTiles(board: Board, nextIdFn: () => number): TileEntity[] {
  const out: TileEntity[] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r][c] > 0) {
        out.push({ id: nextIdFn(), val: board[r][c], row: r, col: c, isNew: false, isMerged: false });
      }
    }
  }
  return out;
}

function slideTileLine(line: (TileEntity | null)[]): {
  line: (TileEntity | null)[];
  gained: number;
  merged: boolean;
} {
  const nonZero = line.filter((t): t is TileEntity => t !== null);
  const out: (TileEntity | null)[] = [];
  let gained = 0;
  let merged = false;

  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i].val === nonZero[i + 1].val) {
      const val = nonZero[i].val * 2;
      out.push({ ...nonZero[i], val, isNew: false, isMerged: true });
      gained += val;
      merged = true;
      i++;
    } else {
      out.push({ ...nonZero[i], isNew: false, isMerged: false });
    }
  }
  while (out.length < 4) out.push(null);
  return { line: out, gained, merged };
}

function moveTileEntities(
  tiles: TileEntity[],
  dir: Direction,
  nextIdFn: () => number,
  fourRate = 0.1
): { nextTiles: TileEntity[]; nextBoard: Board; moved: boolean; gained: number; merged: boolean } {
  const grid: (TileEntity | null)[][] = Array.from({ length: 4 }, () => [null, null, null, null]);
  for (const t of tiles) {
    if (t.row >= 0 && t.row < 4 && t.col >= 0 && t.col < 4) {
      grid[t.row][t.col] = t;
    }
  }

  const nextGrid: (TileEntity | null)[][] = Array.from({ length: 4 }, () => [null, null, null, null]);
  let moved = false;
  let gained = 0;
  let merged = false;

  if (dir === 'LEFT' || dir === 'RIGHT') {
    for (let r = 0; r < 4; r++) {
      const src = dir === 'LEFT' ? grid[r] : [...grid[r]].reverse();
      const res = slideTileLine(src);
      const finalRow = dir === 'LEFT' ? res.line : [...res.line].reverse();
      for (let c = 0; c < 4; c++) {
        const t = finalRow[c];
        nextGrid[r][c] = t ? { ...t, row: r, col: c } : null;
        if ((grid[r][c]?.val ?? 0) !== (nextGrid[r][c]?.val ?? 0)) moved = true;
      }
      gained += res.gained;
      if (res.merged) merged = true;
    }
  } else {
    for (let c = 0; c < 4; c++) {
      const col = [grid[0][c], grid[1][c], grid[2][c], grid[3][c]];
      const src = dir === 'UP' ? col : [...col].reverse();
      const res = slideTileLine(src);
      const finalCol = dir === 'UP' ? res.line : [...res.line].reverse();
      for (let r = 0; r < 4; r++) {
        const t = finalCol[r];
        nextGrid[r][c] = t ? { ...t, row: r, col: c } : null;
        if ((grid[r][c]?.val ?? 0) !== (nextGrid[r][c]?.val ?? 0)) moved = true;
      }
      gained += res.gained;
      if (res.merged) merged = true;
    }
  }

  const nextTiles: TileEntity[] = [];
  const nextBoard = createEmptyGrid();
  const empty: { r: number; c: number }[] = [];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const t = nextGrid[r][c];
      if (t) {
        nextTiles.push(t);
        nextBoard[r][c] = t.val;
      } else {
        empty.push({ r, c });
      }
    }
  }

  if (moved && empty.length > 0) {
    const pick = empty[Math.floor(Math.random() * empty.length)];
    const val = Math.random() < 1 - fourRate ? 2 : 4;
    nextTiles.push({ id: nextIdFn(), val, row: pick.r, col: pick.c, isNew: true, isMerged: false });
    nextBoard[pick.r][pick.c] = val;
  }

  return { nextTiles, nextBoard, moved, gained, merged };
}

export function NumberMergeGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const diff = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);
  const fourRate =
    diff.level === 'easy' ? 0.05 : diff.level === 'terrible' ? 0.24 : diff.level === 'difficult' ? 0.16 : 0.1;
  const maxUndo =
    diff.level === 'easy' ? 5 : diff.level === 'terrible' ? 1 : diff.level === 'difficult' ? 2 : 4;

  const nextTileIdRef = useRef(1);
  const getNextTileId = useCallback(() => nextTileIdRef.current++, []);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [board, setBoard] = useState<Board>(() => createEmptyGrid());
  const [tiles, setTiles] = useState<TileEntity[]>([]);
  const [aiBoard, setAiBoard] = useState<Board>(() => createEmptyGrid());
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiLastMove, setAiLastMove] = useState<Direction | null>(null);
  const [aiFlash, setAiFlash] = useState<string | null>(null);
  const [undoStack, setUndoStack] = useState<{ board: Board; score: number }[]>([]);
  const [reached2048, setReached2048] = useState(false);
  const [mergePopup, setMergePopup] = useState<{ id: number; text: string } | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const finishTimerRef = useRef<number | null>(null);
  const mergePopupTimerRef = useRef<number | null>(null);
  const mergePopupIdRef = useRef(1);

  useEffect(() => {
    return () => {
      if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
      if (mergePopupTimerRef.current) window.clearTimeout(mergePopupTimerRef.current);
    };
  }, []);

  const finishGame = useCallback(
    (finalBoard: Board, finalScore: number, won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      if (won) {
        haptics.win();
        sound.playWin();
        sound.playCrowdCheer('win');
      } else {
        haptics.error();
        sound.playGameOver();
      }

      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'numbermerge',
        score: finalScore,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
        metrics: { maxTile: getMaxTile(finalBoard) },
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const startGame = useCallback(() => {
    if (finishTimerRef.current) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    let initial = addRandomTile(createEmptyGrid(), fourRate);
    initial = addRandomTile(initial, fourRate);
    let aiInit = addRandomTile(createEmptyGrid(), fourRate);
    aiInit = addRandomTile(aiInit, fourRate);
    setBoard(initial);
    setTiles(boardToTiles(initial, getNextTileId));
    setAiBoard(aiInit);
    setScore(0);
    setAiScore(0);
    setAiLastMove(null);
    setAiFlash(null);
    setUndoStack([]);
    setReached2048(false);
    setMergePopup(null);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    sound.playTap();
    setGameState('PLAYING');
  }, [fourRate, getNextTileId]);

  // Visible AI rival playing its own live 4x4 mini-board on screen in tournament mode
  useEffect(() => {
    if (!tournamentMatch || gameState !== 'PLAYING') return;
    const stepMs = Math.max(540, Math.round(1350 - diff.aiSmartness * 760));
    let flashTimer: number | null = null;

    const dirs: Direction[] = ['LEFT', 'DOWN', 'RIGHT', 'UP'];
    const timer = window.setInterval(() => {
      setAiBoard((curBoard) => {
        const candidates: { dir: Direction; next: Board; gained: number; evalScore: number }[] = [];
        for (const dir of dirs) {
          const res = moveBoard(curBoard, dir);
          if (!res.moved) continue;
          let emptyCount = 0;
          let cornerBonus = 0;
          for (let r = 0; r < 4; r++) {
            for (let c = 0; c < 4; c++) {
              if (res.next[r][c] === 0) emptyCount++;
              else if ((r === 3 || r === 0) && (c === 0 || c === 3)) cornerBonus += res.next[r][c] * 0.25;
            }
          }
          const evalScore =
            res.gained * (1 + diff.aiSmartness) +
            emptyCount * (4 + diff.aiSmartness * 6) +
            cornerBonus * diff.aiSmartness +
            (Math.random() - 0.5) * (1 - diff.aiSmartness) * 28;
          candidates.push({ dir, next: res.next, gained: res.gained, evalScore });
        }

        if (candidates.length === 0) {
          setAiFlash('Locked');
          return curBoard;
        }

        candidates.sort((a, b) => b.evalScore - a.evalScore);
        const pick =
          Math.random() < 0.3 + diff.aiSmartness * 0.48
            ? candidates[0]
            : candidates[Math.floor(Math.random() * candidates.length)];

        setAiLastMove(pick.dir);
        if (pick.gained > 0) {
          setAiScore((s) => s + pick.gained);
          setAiFlash(`+${pick.gained}`);
          if (flashTimer) window.clearTimeout(flashTimer);
          flashTimer = window.setTimeout(() => setAiFlash(null), 550);
        }

        const spawned = addRandomTile(pick.next, fourRate);
        if (!hasAnyMoves(spawned)) {
          setAiFlash('Out!');
        }
        return spawned;
      });
    }, stepMs);

    return () => {
      window.clearInterval(timer);
      if (flashTimer) window.clearTimeout(flashTimer);
    };
  }, [diff.aiSmartness, fourRate, gameState, tournamentMatch]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  const handleMove = useCallback(
    (dir: Direction) => {
      if (gameState !== 'PLAYING') return;

      const { nextTiles, nextBoard, moved, gained, merged } = moveTileEntities(
        tiles,
        dir,
        getNextTileId,
        fourRate
      );
      if (!moved) return;

      setUndoStack((prev) => [...prev.slice(-(maxUndo - 1)), { board: cloneBoard(board), score }]);

      const nextScore = score + gained;
      setBoard(nextBoard);
      setTiles(nextTiles);
      setScore(nextScore);

      if (gained > 0) {
        const id = mergePopupIdRef.current++;
        setMergePopup({ id, text: `+${gained}` });
        if (mergePopupTimerRef.current) window.clearTimeout(mergePopupTimerRef.current);
        mergePopupTimerRef.current = window.setTimeout(() => {
          setMergePopup((curr) => (curr?.id === id ? null : curr));
        }, 760);
      }

      if (gained >= 128) {
        haptics.powerUp();
        sound.playMatch();
      } else if (merged) {
        haptics.score();
        sound.playScore();
      } else {
        haptics.move();
        sound.playMove();
      }

      const maxTile = getMaxTile(nextBoard);
      if (maxTile >= 2048 && !reached2048) {
        setReached2048(true);
        haptics.win();
        sound.playWin();
        sound.playCrowdCheer('goal');
      }

      if (!hasAnyMoves(nextBoard)) {
        if (finishTimerRef.current) window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = window.setTimeout(() => {
          finishTimerRef.current = null;
          finishGame(nextBoard, nextScore, maxTile >= 2048);
        }, 260);
      }
    },
    [board, finishGame, fourRate, gameState, getNextTileId, maxUndo, reached2048, score, tiles]
  );

  const handleUndo = useCallback(() => {
    if (gameState !== 'PLAYING' || undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setBoard(prev.board);
    setTiles(boardToTiles(prev.board, getNextTileId));
    setScore(prev.score);
    setUndoStack((s) => s.slice(0, -1));
    haptics.tap();
    sound.playTap();
  }, [gameState, getNextTileId, undoStack]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING' && gameState !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (gameState !== 'PLAYING') return;

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          handleMove('LEFT');
          break;
        case 'ArrowRight':
          e.preventDefault();
          handleMove('RIGHT');
          break;
        case 'ArrowUp':
          e.preventDefault();
          handleMove('UP');
          break;
        case 'ArrowDown':
          e.preventDefault();
          handleMove('DOWN');
          break;
        case 'z':
        case 'Z':
          e.preventDefault();
          handleUndo();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, handleMove, handleUndo, togglePause]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartRef.current.x;
    const dy = t.clientY - touchStartRef.current.y;
    touchStartRef.current = null;

    if (Math.abs(dx) < 22 && Math.abs(dy) < 22) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      handleMove(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      handleMove(dy > 0 ? 'DOWN' : 'UP');
    }
  };

  const maxTile = getMaxTile(board);

  return (
    <GameLayout
      gameId="numbermerge"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={reached2048}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Peak Tile</p>
            <p className="font-mono text-base font-bold tabular-nums">{maxTile || 2}</p>
          </div>
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
              undoStack.length > 0
                ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700'
                : 'opacity-40 border-slate-200 dark:border-slate-800 cursor-default'
            }`}
            aria-label="Undo last move"
          >
            <Undo2 className="w-3.5 h-3.5" />
            Undo ({undoStack.length})
          </button>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        {tournamentMatch && (
          <div className="w-full max-w-[332px] rounded-2xl bg-[#0D0A22] border border-purple-500/40 px-3 py-2 flex items-center justify-between gap-3 shadow-lg">
            <div className="flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-bold text-purple-300 truncate">
                  🤖 {tournamentMatch.aiName}
                </span>
                {aiLastMove && (
                  <span className="px-1.5 py-0.5 rounded bg-purple-600/30 text-[10px] font-mono font-bold text-purple-200">
                    {aiLastMove === 'UP'
                      ? '↑'
                      : aiLastMove === 'DOWN'
                        ? '↓'
                        : aiLastMove === 'LEFT'
                          ? '←'
                          : '→'}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px] font-mono">
                <span className="text-slate-400">Peak {getMaxTile(aiBoard) || 2}</span>
                {aiFlash && <span className="font-bold text-emerald-400">{aiFlash}</span>}
              </div>
            </div>

            <div className="w-20 h-20 p-1 rounded-xl bg-slate-950/90 border border-purple-500/30 grid grid-cols-4 gap-0.5 shrink-0">
              {aiBoard.flatMap((row, r) =>
                row.map((val, c) => (
                  <div
                    key={`ai-${r}-${c}`}
                    className={`rounded-[3px] flex items-center justify-center font-mono text-[8px] font-bold tabular-nums ${getTileClasses(
                      val
                    )}`}
                  >
                    {val > 0 ? val : ''}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {reached2048 && (
          <div className="px-3.5 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs font-semibold text-amber-400">
            2048 Reached! Keep merging or finish when ready.
          </div>
        )}

        {/* 4x4 Fluid Sliding Tile Grid */}
        <div
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative w-full max-w-[332px] aspect-square p-2.5 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 shadow-xl touch-none"
        >
          {mergePopup && (
            <span
              key={mergePopup.id}
              className="pointer-events-none absolute -top-3 left-1/2 z-30 font-mono text-sm font-black text-amber-400 drop-shadow animate-float-score whitespace-nowrap"
            >
              {mergePopup.text}
            </span>
          )}
          <div className="relative w-full h-full">
            {/* Static grid cell background */}
            {Array.from({ length: 16 }).map((_, idx) => {
              const r = Math.floor(idx / 4);
              const c = idx % 4;
              return (
                <div
                  key={`bg-${r}-${c}`}
                  style={{
                    width: '25%',
                    height: '25%',
                    transform: `translate3d(${c * 100}%, ${r * 100}%, 0)`,
                  }}
                  className="absolute top-0 left-0 p-1"
                >
                  <div className="w-full h-full rounded-2xl bg-slate-200/70 dark:bg-[#090F20]" />
                </div>
              );
            })}

            {/* Sliding & Merging Tiles */}
            {tiles.map((tile) => (
              <div
                key={tile.id}
                style={{
                  width: '25%',
                  height: '25%',
                  transform: `translate3d(${tile.col * 100}%, ${tile.row * 100}%, 0)`,
                  transition: 'transform 135ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
                className="absolute top-0 left-0 p-1"
              >
                <div
                  key={`${tile.id}-${tile.val}`}
                  className={`w-full h-full rounded-2xl flex items-center justify-center font-mono font-bold tabular-nums shadow-sm ${getTileClasses(
                    tile.val
                  )} ${
                    tile.val >= 1024
                      ? 'text-xl'
                      : tile.val >= 128
                        ? 'text-2xl'
                        : 'text-2xl sm:text-3xl'
                  } ${tile.isNew ? 'animate-tile-spawn' : tile.isMerged ? 'animate-tile-merge' : ''}`}
                >
                  {tile.val}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Optional Touch Directional Buttons */}
        <div className="grid grid-cols-3 gap-2 w-48 touch-none">
          <div />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleMove('UP');
            }}
            className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
            aria-label="Slide up"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleMove('LEFT');
            }}
            className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
            aria-label="Slide left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleMove('DOWN');
            }}
            className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
            aria-label="Slide down"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              handleMove('RIGHT');
            }}
            className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
            aria-label="Slide right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Swipe grid, tap arrows, or use Arrow keys · Z to Undo · Q to Pause
        </p>
      </div>
    </GameLayout>
  );
}
