import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clock, Heart, Lock, LockOpen, RotateCw, ShieldAlert } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { DifficultyLevel, GameId, SessionRewardSummary } from '../../../types';
import { getDifficultyConfig } from '../../../utils/difficulty';
import { haptics } from '../../../utils/haptics';
import { sound } from '../../../utils/sound';
import { GameLayout, PlayState } from '../GameLayout';

const GEM_COLORS = ['#38BDF8', '#EC4899', '#FACC15', '#10B981', '#A855F7'];
const HEX_COLORS = ['#3B82F6', '#F43F5E', '#10B981', '#F59E0B', '#A855F7'];
const RUNES = ['◆', '▲', '●', '★', '❖'];
const RUNE_COLORS = ['#FACC15', '#38BDF8', '#F43F5E', '#10B981', '#C084FC'];
const RUNE_SIZE = 5;

function findRuneMatches(board: number[]): Set<number> {
  const matched = new Set<number>();
  for (let r = 0; r < RUNE_SIZE; r++) {
    for (let c = 0; c <= RUNE_SIZE - 3; c++) {
      const idx = r * RUNE_SIZE + c;
      const val = board[idx];
      if (val < 0) continue;
      if (val === board[idx + 1] && val === board[idx + 2]) {
        let k = c;
        while (k < RUNE_SIZE && board[r * RUNE_SIZE + k] === val) {
          matched.add(r * RUNE_SIZE + k);
          k++;
        }
      }
    }
  }
  for (let c = 0; c < RUNE_SIZE; c++) {
    for (let r = 0; r <= RUNE_SIZE - 3; r++) {
      const idx = r * RUNE_SIZE + c;
      const val = board[idx];
      if (val < 0) continue;
      if (val === board[(r + 1) * RUNE_SIZE + c] && val === board[(r + 2) * RUNE_SIZE + c]) {
        let k = r;
        while (k < RUNE_SIZE && board[k * RUNE_SIZE + c] === val) {
          matched.add(k * RUNE_SIZE + c);
          k++;
        }
      }
    }
  }
  return matched;
}

function hasValidRuneSwap(board: number[]): boolean {
  for (let r = 0; r < RUNE_SIZE; r++) {
    for (let c = 0; c < RUNE_SIZE; c++) {
      const idx = r * RUNE_SIZE + c;
      if (c + 1 < RUNE_SIZE) {
        const next = [...board];
        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
        if (findRuneMatches(next).size > 0) return true;
      }
      if (r + 1 < RUNE_SIZE) {
        const next = [...board];
        [next[idx], next[idx + RUNE_SIZE]] = [next[idx + RUNE_SIZE], next[idx]];
        if (findRuneMatches(next).size > 0) return true;
      }
    }
  }
  return false;
}

function buildSolvableRuneBoard(): number[] {
  for (let attempt = 0; attempt < 40; attempt++) {
    const arr = Array.from({ length: RUNE_SIZE * RUNE_SIZE }, () =>
      Math.floor(Math.random() * RUNES.length)
    );
    for (let r = 0; r < RUNE_SIZE; r++) {
      for (let c = 0; c < RUNE_SIZE; c++) {
        const i = r * RUNE_SIZE + c;
        if (c >= 2 && arr[i] === arr[i - 1] && arr[i] === arr[i - 2]) {
          arr[i] = (arr[i] + 1) % RUNES.length;
        }
        if (
          r >= 2 &&
          arr[i] === arr[(r - 1) * RUNE_SIZE + c] &&
          arr[i] === arr[(r - 2) * RUNE_SIZE + c]
        ) {
          arr[i] = (arr[i] + 2) % RUNES.length;
        }
      }
    }
    if (findRuneMatches(arr).size === 0 && hasValidRuneSwap(arr)) {
      return arr;
    }
  }
  // Fallback guaranteed board with valid move
  return [
    0, 1, 2, 0, 3,
    1, 0, 3, 4, 2,
    2, 3, 1, 0, 4,
    0, 4, 2, 3, 1,
    3, 2, 4, 1, 0,
  ];
}

// ==================== HEX CONNECT NON-CROSSING PATH GENERATOR ====================
interface HexPuzzle {
  endpoints: (number | null)[]; // length 16, color index 0..4 at pair endpoints
  pairCount: number;
}

function generateHexPuzzle(): HexPuzzle {
  // Build a guaranteed solvable 4x4 puzzle by partitioning the 16 cells into 3..5 non-crossing random walks
  for (let attempt = 0; attempt < 40; attempt++) {
    const owner = new Array<number | null>(16).fill(null);
    const paths: number[][] = [];
    const order = Array.from({ length: 16 }, (_, i) => i).sort(() => Math.random() - 0.5);
    let colorIdx = 0;

    for (const start of order) {
      if (owner[start] !== null || colorIdx >= HEX_COLORS.length) continue;
      const targetLen = 2 + Math.floor(Math.random() * 4); // 2..5 cells per link
      const path = [start];
      owner[start] = colorIdx;
      let cur = start;

      for (let step = 1; step < targetLen; step++) {
        const r = Math.floor(cur / 4);
        const c = cur % 4;
        const nbs = [
          r > 0 ? cur - 4 : -1,
          r < 3 ? cur + 4 : -1,
          c > 0 ? cur - 1 : -1,
          c < 3 ? cur + 1 : -1,
        ].filter((n) => n >= 0 && owner[n] === null);

        if (nbs.length === 0) break;
        const nextCell = nbs[Math.floor(Math.random() * nbs.length)];
        owner[nextCell] = colorIdx;
        path.push(nextCell);
        cur = nextCell;
      }

      if (path.length >= 2) {
        paths.push(path);
        colorIdx++;
      } else {
        owner[start] = null;
      }
    }

    if (paths.length >= 3) {
      const endpoints = new Array<number | null>(16).fill(null);
      paths.forEach((p, idx) => {
        endpoints[p[0]] = idx;
        endpoints[p[p.length - 1]] = idx;
      });
      return { endpoints, pairCount: paths.length };
    }
  }

  // Deterministic guaranteed fallback (4 distinct-length pairs)
  const endpoints = new Array<number | null>(16).fill(null);
  endpoints[0] = 0;
  endpoints[2] = 0; // len 3
  endpoints[4] = 1;
  endpoints[12] = 1; // len 3
  endpoints[5] = 2;
  endpoints[14] = 2; // len 4
  endpoints[3] = 3;
  endpoints[15] = 3; // len 4
  return { endpoints, pairCount: 4 };
}

// ==================== PIPE FLOW ====================
// Pipe connections: [top, right, bottom, left]
type PipeType = 'I' | 'L' | 'T' | 'X';
interface PipeCell {
  kind: PipeType;
  rot: number; // 0..3
  visualDeg: number;
}

function getPipeDirs(kind: PipeType, rot: number): [boolean, boolean, boolean, boolean] {
  const base: Record<PipeType, [boolean, boolean, boolean, boolean]> = {
    I: [true, false, true, false],
    L: [true, true, false, false],
    T: [true, true, true, false],
    X: [true, true, true, true],
  };
  const d = base[kind];
  const r = ((rot % 4) + 4) % 4;
  return [d[(4 - r) % 4], d[(5 - r) % 4], d[(6 - r) % 4], d[(7 - r) % 4]];
}

function buildPipeBoard(): PipeCell[] {
  // Cell 0 receives flow from LEFT (dir 3); Cell 15 outputs to RIGHT (dir 1)
  const solution: { kind: PipeType; rot: number }[] = [
    { kind: 'L', rot: 2 }, // bottom + left (entry from left!)
    { kind: 'I', rot: 1 },
    { kind: 'L', rot: 2 },
    { kind: 'L', rot: 2 },
    { kind: 'T', rot: 0 }, // top + right + bottom
    { kind: 'L', rot: 3 },
    { kind: 'I', rot: 0 },
    { kind: 'I', rot: 0 },
    { kind: 'I', rot: 0 },
    { kind: 'L', rot: 1 },
    { kind: 'T', rot: 2 },
    { kind: 'I', rot: 0 },
    { kind: 'L', rot: 0 }, // top + right
    { kind: 'I', rot: 1 },
    { kind: 'I', rot: 1 },
    { kind: 'T', rot: 3 }, // top + left + right (exit to right!)
  ];
  return solution.map((cell, idx) => {
    const scramble =
      idx === 0 || idx === 15 ? 1 + Math.floor(Math.random() * 3) : Math.floor(Math.random() * 4);
    const rot = (cell.rot + scramble) % 4;
    return { kind: cell.kind, rot, visualDeg: rot * 90 };
  });
}

function computeConnectedPipes(board: PipeCell[]): { visited: Set<number>; solved: boolean } {
  const visited = new Set<number>();
  const q: number[] = [];
  const startDirs = getPipeDirs(board[0].kind, board[0].rot);
  // Strict entry from left valve on cell 0
  if (startDirs[3]) {
    visited.add(0);
    q.push(0);
  }
  const dr = [-1, 0, 1, 0];
  const dc = [0, 1, 0, -1];
  const opp = [2, 3, 0, 1];
  while (q.length > 0) {
    const cur = q.shift()!;
    const r = Math.floor(cur / 4);
    const c = cur % 4;
    const dirs = getPipeDirs(board[cur].kind, board[cur].rot);
    for (let d = 0; d < 4; d++) {
      if (!dirs[d]) continue;
      const nr = r + dr[d];
      const nc = c + dc[d];
      if (nr < 0 || nr >= 4 || nc < 0 || nc >= 4) continue;
      const ni = nr * 4 + nc;
      if (visited.has(ni)) continue;
      const ndirs = getPipeDirs(board[ni].kind, board[ni].rot);
      if (ndirs[opp[d]]) {
        visited.add(ni);
        q.push(ni);
      }
    }
  }
  const endDirs = getPipeDirs(board[15].kind, board[15].rot);
  return { visited, solved: visited.has(15) && (endDirs[1] || endDirs[2]) };
}

// ==================== DYNAMIC DIFFICULTY SUDOKU GENERATOR ====================
interface SudokuPuzzle {
  size: number;
  boxRows: number;
  boxCols: number;
  puzzle: (number | null)[];
  fixed: boolean[];
  solution: number[];
}

function getSudokuSizeForDifficulty(diff: DifficultyLevel): {
  size: number;
  boxRows: number;
  boxCols: number;
} {
  if (diff === 'easy') return { size: 4, boxRows: 2, boxCols: 2 };
  if (diff === 'medium') return { size: 5, boxRows: 1, boxCols: 5 };
  if (diff === 'difficult') return { size: 7, boxRows: 1, boxCols: 7 };
  return { size: 9, boxRows: 3, boxCols: 3 };
}

function generateSolvedGrid(size: number, boxRows: number, boxCols: number): number[] {
  const digits = Array.from({ length: size }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
  const grid = new Array<number>(size * size);

  // Build canonical valid grid
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const valIdx =
        boxRows > 1
          ? (Math.floor(r / boxRows) + (r % boxRows) * boxCols + c) % size
          : (r * 2 + c) % size;
      grid[r * size + c] = digits[valIdx];
    }
  }

  // Shuffle rows within bands & columns within stacks (preserves box validity!)
  const rowOrder: number[] = [];
  const bands = Math.floor(size / boxRows);
  const bandIdxs = Array.from({ length: bands }, (_, i) => i).sort(() => Math.random() - 0.5);
  for (const b of bandIdxs) {
    const inner = Array.from({ length: boxRows }, (_, i) => b * boxRows + i).sort(
      () => Math.random() - 0.5
    );
    rowOrder.push(...inner);
  }

  const colOrder: number[] = [];
  const stacks = Math.floor(size / boxCols);
  const stackIdxs = Array.from({ length: stacks }, (_, i) => i).sort(() => Math.random() - 0.5);
  for (const s of stackIdxs) {
    const inner = Array.from({ length: boxCols }, (_, i) => s * boxCols + i).sort(
      () => Math.random() - 0.5
    );
    colOrder.push(...inner);
  }

  const permuted = new Array<number>(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      permuted[r * size + c] = grid[rowOrder[r] * size + colOrder[c]];
    }
  }
  return permuted;
}

function countSudokuSolutions(
  board: (number | null)[],
  size: number,
  boxRows: number,
  boxCols: number,
  limit = 2
): number {
  const rowMask = new Array<number>(size).fill(0);
  const colMask = new Array<number>(size).fill(0);
  const boxMask = new Array<number>(size).fill(0);
  const blanks: number[] = [];
  const hasBoxes = boxRows > 1 && boxCols > 1;
  const fullMask = (1 << size) - 1;

  for (let i = 0; i < size * size; i++) {
    const v = board[i];
    if (v === null) {
      blanks.push(i);
    } else {
      const r = Math.floor(i / size);
      const c = i % size;
      const bit = 1 << (v - 1);
      rowMask[r] |= bit;
      colMask[c] |= bit;
      if (hasBoxes) {
        const b = Math.floor(r / boxRows) * Math.floor(size / boxCols) + Math.floor(c / boxCols);
        boxMask[b] |= bit;
      }
    }
  }

  let found = 0;

  const solve = (step: number) => {
    if (found >= limit) return;
    if (step === blanks.length) {
      found++;
      return;
    }

    // MRV: pick blank with fewest candidates
    let bestPos = step;
    let bestAvail = 0;
    let bestCount = size + 1;

    for (let k = step; k < blanks.length; k++) {
      const idx = blanks[k];
      const r = Math.floor(idx / size);
      const c = idx % size;
      const b = hasBoxes
        ? Math.floor(r / boxRows) * Math.floor(size / boxCols) + Math.floor(c / boxCols)
        : 0;
      const used = rowMask[r] | colMask[c] | (hasBoxes ? boxMask[b] : 0);
      const avail = fullMask & ~used;
      let cnt = 0;
      let tmp = avail;
      while (tmp) {
        tmp &= tmp - 1;
        cnt++;
      }
      if (cnt === 0) return;
      if (cnt < bestCount) {
        bestCount = cnt;
        bestPos = k;
        bestAvail = avail;
        if (cnt === 1) break;
      }
    }

    const tmpIdx = blanks[step];
    blanks[step] = blanks[bestPos];
    blanks[bestPos] = tmpIdx;

    const idx = blanks[step];
    const r = Math.floor(idx / size);
    const c = idx % size;
    const b = hasBoxes
      ? Math.floor(r / boxRows) * Math.floor(size / boxCols) + Math.floor(c / boxCols)
      : 0;

    let avail = bestAvail;
    while (avail && found < limit) {
      const bit = avail & -avail;
      avail ^= bit;
      rowMask[r] |= bit;
      colMask[c] |= bit;
      if (hasBoxes) boxMask[b] |= bit;
      solve(step + 1);
      rowMask[r] ^= bit;
      colMask[c] ^= bit;
      if (hasBoxes) boxMask[b] ^= bit;
    }

    blanks[bestPos] = blanks[step];
    blanks[step] = idx;
  };

  solve(0);
  return found;
}

function makeDynamicSudoku(diff: DifficultyLevel, boardLevel: number): SudokuPuzzle {
  const { size, boxRows, boxCols } = getSudokuSizeForDifficulty(diff);
  const solution = generateSolvedGrid(size, boxRows, boxCols);
  const puzzle: (number | null)[] = [...solution];

  const baseBlanks = size === 4 ? 6 : size === 5 ? 9 : size === 7 ? 17 : 26;
  const maxBlanks = size === 4 ? 10 : size === 5 ? 15 : size === 7 ? 27 : 44;
  const targetBlanks = Math.min(maxBlanks, baseBlanks + boardLevel * (size >= 7 ? 3 : 1));

  const indices = Array.from({ length: size * size }, (_, i) => i).sort(() => Math.random() - 0.5);
  let removed = 0;

  for (const idx of indices) {
    if (removed >= targetBlanks) break;
    const backup = puzzle[idx];
    puzzle[idx] = null;
    if (countSudokuSolutions(puzzle, size, boxRows, boxCols, 2) === 1) {
      removed++;
    } else {
      puzzle[idx] = backup;
    }
  }

  return {
    size,
    boxRows,
    boxCols,
    puzzle,
    fixed: puzzle.map((v) => v !== null),
    solution,
  };
}

function makeTileBoard(): number[] {
  const arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0];
  let empty = 15;
  for (let i = 0; i < 60; i++) {
    const r = Math.floor(empty / 4);
    const c = empty % 4;
    const nbs: number[] = [];
    if (r > 0) nbs.push(empty - 4);
    if (r < 3) nbs.push(empty + 4);
    if (c > 0) nbs.push(empty - 1);
    if (c < 3) nbs.push(empty + 1);
    const pick = nbs[Math.floor(Math.random() * nbs.length)];
    arr[empty] = arr[pick];
    arr[pick] = 0;
    empty = pick;
  }
  return arr;
}

type PegStatus = 'exact' | 'close' | 'miss';
interface CodeHistoryRow {
  guess: number[];
  statuses: PegStatus[];
  exact: number;
  close: number;
}

export function PuzzleLogicEngine({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const activeDiff: DifficultyLevel = tournamentMatch?.difficulty ?? settings.difficulty;
  const diffCfg = getDifficultyConfig(activeDiff);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const activeDiffRef = useRef<DifficultyLevel>(activeDiff);
  activeDiffRef.current = activeDiff;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(60);
  const [streak, setStreak] = useState(0);
  const [lives, setLives] = useState(1);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const scoreRef = useRef(0);
  const startTimeRef = useRef(0);
  const sessionRecordedRef = useRef(false);
  scoreRef.current = score;

  // Gem Cascade
  const [gems, setGems] = useState<number[]>(() =>
    Array.from({ length: 36 }, () => Math.floor(Math.random() * 5))
  );
  const [gemAnimTick, setGemAnimTick] = useState(0);

  // Tile Slider
  const [tiles, setTiles] = useState<number[]>(() => makeTileBoard());

  // Hex Connect (Path-tracing SVG connecting lines, non-crossing, variable length score)
  const [hexPuzzle, setHexPuzzle] = useState<HexPuzzle>(() => generateHexPuzzle());
  const [hexPaths, setHexPaths] = useState<Record<number, number[]>>({});
  const [hexActiveColor, setHexActiveColor] = useState<number | null>(null);
  const [hexActivePath, setHexActivePath] = useState<number[]>([]);
  const hexDraggingRef = useRef(false);

  // Code Breaker (Vault + Per-Peg Feedback + Time-Up Code Reveal)
  const [secretCode, setSecretCode] = useState<number[]>([1, 2, 3, 4]);
  const [codeGuess, setCodeGuess] = useState<number[]>([]);
  const [codeHistory, setCodeHistory] = useState<CodeHistoryRow[]>([]);
  const [vaultOpened, setVaultOpened] = useState(false);
  const [codeRevealBanner, setCodeRevealBanner] = useState(false);
  const [vaultDialDeg, setVaultDialDeg] = useState(0);

  // Pipe Flow
  const [pipes, setPipes] = useState<PipeCell[]>(() => buildPipeBoard());
  const pipeSolvingRef = useRef(false);

  // Memory Matrix (1 Life sudden death)
  const [memLevel, setMemLevel] = useState(3);
  const [memTargets, setMemTargets] = useState<number[]>([]);
  const [memPicked, setMemPicked] = useState<number[]>([]);
  const [memShow, setMemShow] = useState(true);

  // Sudoku Sprint (1-4 Easy, 1-5 Medium, 1-7 Difficult, 1-9 Terrible, progressive & solvable)
  const [sudokuLevel, setSudokuLevel] = useState(0);
  const [sudoku, setSudoku] = useState<SudokuPuzzle>(() => makeDynamicSudoku(activeDiff, 0));
  const [sudokuSel, setSudokuSel] = useState<number | null>(null);
  const [lastPlacedSudoku, setLastPlacedSudoku] = useState<number | null>(null);

  // Rune Match (5x5 Swap-3 Gravity Cascade Puzzle)
  const [runes, setRunes] = useState<number[]>(() => buildSolvableRuneBoard());
  const [runeSel, setRuneSel] = useState<number | null>(null);
  const [runeMatchedSet, setRuneMatchedSet] = useState<Set<number>>(() => new Set());
  const [runeCascadeLocked, setRuneCascadeLocked] = useState(false);

  const [boardShake, setBoardShake] = useState(false);
  const [floatFx, setFloatFx] = useState<{ id: number; text: string } | null>(null);

  const fxIdRef = useRef(1);
  const fxTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const runeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
      if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
      if (runeTimerRef.current) window.clearTimeout(runeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const stopDrag = () => {
      hexDraggingRef.current = false;
    };
    window.addEventListener('pointerup', stopDrag);
    return () => window.removeEventListener('pointerup', stopDrag);
  }, []);

  const triggerFloatFx = useCallback((text: string) => {
    if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    const id = fxIdRef.current++;
    setFloatFx({ id, text });
    fxTimerRef.current = window.setTimeout(() => {
      setFloatFx((curr) => (curr?.id === id ? null : curr));
    }, 820);
  }, []);

  const triggerBoardShake = useCallback(() => {
    setBoardShake(false);
    window.requestAnimationFrame(() => setBoardShake(true));
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => setBoardShake(false), 240);
  }, []);

  const setupHexBoard = useCallback(() => {
    setHexPuzzle(generateHexPuzzle());
    setHexPaths({});
    setHexActiveColor(null);
    setHexActivePath([]);
    hexDraggingRef.current = false;
  }, []);

  const setupMemoryRound = useCallback((count: number) => {
    const idxs = Array.from({ length: 16 }, (_, i) => i)
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.min(9, count));
    setMemTargets(idxs);
    setMemPicked([]);
    setMemShow(true);
    window.setTimeout(() => {
      setMemShow(false);
    }, 1050);
  }, []);

  const setupRuneBoard = useCallback(() => {
    if (runeTimerRef.current) {
      window.clearTimeout(runeTimerRef.current);
      runeTimerRef.current = null;
    }
    setRunes(buildSolvableRuneBoard());
    setRuneSel(null);
    setRuneMatchedSet(new Set());
    setRuneCascadeLocked(false);
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = scoreRef.current >= 160;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId,
      score: scoreRef.current,
      won,
      durationSeconds: Math.max(5, (Date.now() - startTimeRef.current) / 1000),
    });
    setRewardSummary(summary);
  }, [gameId, recordGameSession]);

  const startGame = useCallback(() => {
    if (revealTimerRef.current) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    sessionRecordedRef.current = false;
    pipeSolvingRef.current = false;
    startTimeRef.current = Date.now();
    const sudokuTime =
      activeDiffRef.current === 'easy'
        ? 70
        : activeDiffRef.current === 'medium'
          ? 85
          : activeDiffRef.current === 'difficult'
            ? 100
            : 120;
    const baseTime =
      gameId === 'sudokusprint'
        ? sudokuTime
        : Math.round(60 * diffRef.current.timerScale);
    setScore(0);
    setStreak(0);
    setLives(gameId === 'memorymatrix' ? 1 : 3);
    setTimeLeft(baseTime);
    setRewardSummary(null);
    setBoardShake(false);
    setFloatFx(null);
    setLastPlacedSudoku(null);
    setCodeRevealBanner(false);
    setVaultOpened(false);
    setVaultDialDeg(0);

    if (gameId === 'gemcascade') {
      setGems(Array.from({ length: 36 }, () => Math.floor(Math.random() * 5)));
      setGemAnimTick((t) => t + 1);
    } else if (gameId === 'tileslider') {
      setTiles(makeTileBoard());
    } else if (gameId === 'hexconnect') {
      setupHexBoard();
    } else if (gameId === 'codebreaker') {
      setSecretCode(Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 6)));
      setCodeGuess([]);
      setCodeHistory([]);
    } else if (gameId === 'pipeflow') {
      setPipes(buildPipeBoard());
    } else if (gameId === 'memorymatrix') {
      setMemLevel(3);
      setupMemoryRound(3);
    } else if (gameId === 'sudokusprint') {
      setSudokuLevel(0);
      setSudoku(makeDynamicSudoku(activeDiffRef.current, 0));
      setSudokuSel(null);
    } else if (gameId === 'runematch') {
      setupRuneBoard();
    }

    sound.playTap();
    haptics.tap();
    setGameState('PLAYING');
  }, [gameId, setupHexBoard, setupMemoryRound, setupRuneBoard]);

  useEffect(() => {
    if (gameState !== 'PLAYING' || codeRevealBanner) return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          if (gameId === 'codebreaker') {
            setCodeRevealBanner(true);
            sound.playError();
            haptics.error();
            revealTimerRef.current = window.setTimeout(() => {
              finishGame();
            }, 2400);
          } else {
            finishGame();
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [codeRevealBanner, finishGame, gameId, gameState]);

  const pipeFlowInfo = useMemo(() => computeConnectedPipes(pipes), [pipes]);

  // ==================== GEM CASCADE ====================
  const handleGemTap = (idx: number) => {
    if (gameState !== 'PLAYING') return;
    const col = gems[idx];
    const q = [idx];
    const seen = new Set<number>([idx]);
    while (q.length > 0) {
      const cur = q.shift()!;
      const r = Math.floor(cur / 6);
      const c = cur % 6;
      const nbs = [
        r > 0 ? cur - 6 : -1,
        r < 5 ? cur + 6 : -1,
        c > 0 ? cur - 1 : -1,
        c < 5 ? cur + 1 : -1,
      ];
      for (const n of nbs) {
        if (n >= 0 && !seen.has(n) && gems[n] === col) {
          seen.add(n);
          q.push(n);
        }
      }
    }
    if (seen.size < 2) {
      sound.playError();
      haptics.error();
      setStreak(0);
      triggerBoardShake();
      return;
    }
    const pts = seen.size * seen.size * 6 + streak * 5;
    setScore((s) => s + pts);
    setStreak((st) => st + 1);
    sound.playMatch();
    haptics.score();
    triggerFloatFx(`+${pts}`);

    const next = [...gems];
    for (const sIdx of seen) next[sIdx] = -1;
    for (let c = 0; c < 6; c++) {
      const colVals: number[] = [];
      for (let r = 5; r >= 0; r--) {
        const v = next[r * 6 + c];
        if (v !== -1) colVals.push(v);
      }
      for (let r = 5; r >= 0; r--) {
        const fill = colVals[5 - r];
        next[r * 6 + c] = fill !== undefined ? fill : Math.floor(Math.random() * 5);
      }
    }
    setGems(next);
    setGemAnimTick((t) => t + 1);
  };

  // ==================== TILE SLIDER ====================
  const handleTileTap = (idx: number) => {
    if (gameState !== 'PLAYING') return;
    const empty = tiles.indexOf(0);
    const r1 = Math.floor(idx / 4);
    const c1 = idx % 4;
    const r2 = Math.floor(empty / 4);
    const c2 = empty % 4;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) {
      haptics.error();
      return;
    }
    const next = [...tiles];
    next[empty] = next[idx];
    next[idx] = 0;
    setTiles(next);
    haptics.tap();
    sound.playMove();
    setScore((s) => s + 5);

    const solved = next.slice(0, 15).every((v, i) => v === i + 1);
    if (solved) {
      sound.playLevelUp();
      haptics.win();
      setScore((s) => s + 220 + timeLeft * 3);
      setTimeLeft((t) => t + 18);
      setTiles(makeTileBoard());
    }
  };

  // ==================== HEX CONNECT (SVG LINE PATHS, NO TOUCHING 2+ PATHS, VARIABLE SCORE) ====================
  const hexOccupiedOwner = useMemo(() => {
    const map = new Map<number, number>();
    for (const [colStr, cells] of Object.entries(hexPaths)) {
      const col = Number(colStr);
      for (const cellIdx of cells) map.set(cellIdx, col);
    }
    return map;
  }, [hexPaths]);

  const tryFinishHexPath = (color: number, nextPath: number[]) => {
    const nextPaths = { ...hexPaths, [color]: nextPath };
    setHexPaths(nextPaths);
    setHexActiveColor(null);
    setHexActivePath([]);
    hexDraggingRef.current = false;

    const linkedCount = nextPath.length;
    const nextStreak = streak + 1;
    // Score clearly varies by how many cells are connected!
    const pts = 15 + linkedCount * 14 + Math.min(25, nextStreak * 4);
    setStreak(nextStreak);
    setScore((s) => s + pts);
    sound.playMatch();
    haptics.score();
    triggerFloatFx(`+${pts} (${linkedCount} linked)`);

    if (Object.keys(nextPaths).length >= hexPuzzle.pairCount) {
      sound.playLevelUp();
      haptics.win();
      setScore((s) => s + 95);
      setTimeLeft((t) => t + 10);
      triggerFloatFx('+95 CIRCUIT CLEAR!');
      window.setTimeout(() => {
        setupHexBoard();
      }, 380);
    }
  };

  const handleHexCellStart = (idx: number) => {
    if (gameState !== 'PLAYING') return;
    const epColor = hexPuzzle.endpoints[idx];
    if (epColor !== null) {
      // Starting/restarting path from an endpoint
      const updated = { ...hexPaths };
      delete updated[epColor];
      setHexPaths(updated);
      setHexActiveColor(epColor);
      setHexActivePath([idx]);
      hexDraggingRef.current = true;
      sound.playTap();
      haptics.tap();
      return;
    }

    // Also allow tap-step extending an already active path!
    if (hexActiveColor !== null && hexActivePath.length > 0) {
      handleHexCellStep(idx, true);
    }
  };

  const handleHexCellStep = (idx: number, fromTap = false) => {
    if (gameState !== 'PLAYING') return;
    if (!fromTap && !hexDraggingRef.current) return;
    if (hexActiveColor === null || hexActivePath.length === 0) return;

    const last = hexActivePath[hexActivePath.length - 1];
    if (idx === last) return;

    // Backtrack one cell
    if (hexActivePath.length >= 2 && hexActivePath[hexActivePath.length - 2] === idx) {
      setHexActivePath((p) => p.slice(0, -1));
      sound.playMove();
      return;
    }

    // Must be orthogonal neighbor (4-way)
    const r1 = Math.floor(last / 4);
    const c1 = last % 4;
    const r2 = Math.floor(idx / 4);
    const c2 = idx % 4;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) {
      if (fromTap) {
        sound.playError();
        triggerBoardShake();
      }
      return;
    }

    // Do NOT allow self-looping or touching 2+ cells of existing lines
    if (hexActivePath.includes(idx)) return;

    const epColor = hexPuzzle.endpoints[idx];
    if (epColor !== null && epColor !== hexActiveColor) {
      sound.playError();
      haptics.error();
      triggerFloatFx('BLOCKED NODE!');
      triggerBoardShake();
      return;
    }

    const existingOwner = hexOccupiedOwner.get(idx);
    if (existingOwner !== undefined && existingOwner !== hexActiveColor) {
      sound.playError();
      haptics.error();
      triggerFloatFx('NO CROSSING!');
      triggerBoardShake();
      return;
    }

    // Also prevent touching 2 or more orthogonal neighbors belonging to the SAME active path (prevents wide blobbing)
    let adjacentActiveCount = 0;
    for (const prevCell of hexActivePath) {
      const pr = Math.floor(prevCell / 4);
      const pc = prevCell % 4;
      if (Math.abs(pr - r2) + Math.abs(pc - c2) === 1) adjacentActiveCount++;
    }
    if (adjacentActiveCount >= 2) {
      sound.playError();
      triggerFloatFx('NO LOOP TOUCH!');
      triggerBoardShake();
      return;
    }

    const nextPath = [...hexActivePath, idx];
    if (epColor === hexActiveColor && idx !== hexActivePath[0]) {
      tryFinishHexPath(hexActiveColor, nextPath);
    } else {
      setHexActivePath(nextPath);
      sound.playMove();
      haptics.move();
    }
  };

  // ==================== CODE BREAKER (VAULT + PER-PEG STATUS + REVEAL) ====================
  const handleCodeDigit = (d: number) => {
    if (gameState !== 'PLAYING' || codeRevealBanner || vaultOpened || codeGuess.length >= 4) return;
    haptics.tap();
    sound.playTap();
    setVaultDialDeg((deg) => deg + 45);
    setCodeGuess((g) => [...g, d]);
  };

  const submitCodeGuess = () => {
    if (gameState !== 'PLAYING' || codeRevealBanner || vaultOpened || codeGuess.length !== 4) return;

    const statuses: PegStatus[] = ['miss', 'miss', 'miss', 'miss'];
    const sUsed = [false, false, false, false];
    let exact = 0;
    let close = 0;

    for (let i = 0; i < 4; i++) {
      if (codeGuess[i] === secretCode[i]) {
        statuses[i] = 'exact';
        sUsed[i] = true;
        exact++;
      }
    }
    for (let i = 0; i < 4; i++) {
      if (statuses[i] === 'exact') continue;
      for (let j = 0; j < 4; j++) {
        if (!sUsed[j] && codeGuess[i] === secretCode[j]) {
          statuses[i] = 'close';
          sUsed[j] = true;
          close++;
          break;
        }
      }
    }

    const nextHist = [{ guess: codeGuess, statuses, exact, close }, ...codeHistory].slice(0, 6);
    setCodeHistory(nextHist);
    setCodeGuess([]);

    if (exact === 4) {
      setVaultOpened(true);
      sound.playLevelUp();
      haptics.win();
      setScore((s) => s + 190);
      setTimeLeft((t) => t + 16);
      triggerFloatFx('VAULT UNLOCKED! +190');
      window.setTimeout(() => {
        setVaultOpened(false);
        setSecretCode(Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 6)));
        setCodeHistory([]);
      }, 950);
    } else {
      sound.playHit();
      haptics.tick();
      setScore((s) => s + exact * 12 + close * 5);
    }
  };

  // ==================== PIPE FLOW ====================
  const handlePipeTap = (idx: number) => {
    if (gameState !== 'PLAYING' || pipeSolvingRef.current) return;
    haptics.tap();
    sound.playRotate();
    const next = pipes.map((p, i) =>
      i === idx ? { ...p, rot: (p.rot + 1) % 4, visualDeg: p.visualDeg + 90 } : p
    );
    setPipes(next);
    const info = computeConnectedPipes(next);
    if (info.solved) {
      pipeSolvingRef.current = true;
      sound.playLevelUp();
      haptics.win();
      setScore((s) => s + 160);
      setTimeLeft((t) => t + 14);
      triggerFloatFx('+160 FLOW!');
      window.setTimeout(() => {
        pipeSolvingRef.current = false;
        setPipes(buildPipeBoard());
      }, 420);
    }
  };

  // ==================== MEMORY MATRIX (1 LIFE ONLY) ====================
  const handleMemoryTap = (idx: number) => {
    if (gameState !== 'PLAYING' || memShow || memPicked.includes(idx)) return;
    if (memTargets.includes(idx)) {
      const nextPicked = [...memPicked, idx];
      setMemPicked(nextPicked);
      setScore((s) => s + 25);
      sound.playScore();
      haptics.score();
      if (nextPicked.length === memTargets.length) {
        const nextLvl = memLevel + 1;
        setMemLevel(nextLvl);
        setScore((s) => s + 65);
        setTimeLeft((t) => t + 6);
        sound.playLevelUp();
        haptics.win();
        triggerFloatFx(`+${65} NEXT!`);
        window.setTimeout(() => setupMemoryRound(nextLvl), 420);
      }
    } else {
      setLives(0);
      sound.playError();
      haptics.error();
      finishGame();
    }
  };

  // ==================== SUDOKU SPRINT ====================
  const handleSudokuDigit = (n: number) => {
    if (gameState !== 'PLAYING' || sudokuSel === null) return;
    if (sudoku.fixed[sudokuSel] || sudoku.puzzle[sudokuSel] !== null) return;
    if (sudoku.solution[sudokuSel] === n) {
      const nextPuzzle = [...sudoku.puzzle];
      nextPuzzle[sudokuSel] = n;
      setSudoku({ ...sudoku, puzzle: nextPuzzle });
      setLastPlacedSudoku(sudokuSel);
      setSudokuSel(null);
      const pts = sudoku.size >= 7 ? 38 : 30;
      setScore((s) => s + pts);
      sound.playScore();
      haptics.score();
      triggerFloatFx(`+${pts}`);
      if (nextPuzzle.every((v) => v !== null)) {
        const nextLvl = sudokuLevel + 1;
        setSudokuLevel(nextLvl);
        sound.playLevelUp();
        haptics.win();
        const clearBonus = sudoku.size * 35;
        setScore((s) => s + clearBonus);
        setTimeLeft((t) => t + (sudoku.size >= 7 ? 24 : 15));
        triggerFloatFx(`+${clearBonus} SOLVED!`);
        setSudoku(makeDynamicSudoku(activeDiffRef.current, nextLvl));
        setLastPlacedSudoku(null);
      }
    } else {
      sound.playError();
      haptics.error();
      setStreak(0);
      triggerBoardShake();
    }
  };

  // ==================== RUNE MATCH (SWAP-3 & GRAVITY CASCADE) ====================
  const resolveRuneCascades = useCallback(
    (board: number[], chain: number) => {
      const matched = findRuneMatches(board);
      if (matched.size === 0) {
        if (!hasValidRuneSwap(board)) {
          triggerFloatFx('RESHUFFLED!');
          setRunes(buildSolvableRuneBoard());
        }
        setRuneMatchedSet(new Set());
        setRuneCascadeLocked(false);
        return;
      }

      const bonus = matched.size >= 5 ? 60 : matched.size === 4 ? 25 : 0;
      const pts = matched.size * 22 * chain + bonus;
      setScore((s) => s + pts);
      setStreak(chain);
      sound.playMatch();
      haptics.score();
      triggerFloatFx(
        chain > 1
          ? `CASCADE x${chain}! +${pts}`
          : matched.size >= 4
            ? `SURGE +${pts}!`
            : `+${pts}`
      );
      if (chain >= 2 || matched.size >= 4) {
        setTimeLeft((t) => Math.min(75, t + 2));
      }
      setRuneMatchedSet(matched);

      runeTimerRef.current = window.setTimeout(() => {
        const dropped = [...board];
        for (const idx of matched) dropped[idx] = -1;
        for (let c = 0; c < RUNE_SIZE; c++) {
          const colVals: number[] = [];
          for (let r = RUNE_SIZE - 1; r >= 0; r--) {
            const v = dropped[r * RUNE_SIZE + c];
            if (v >= 0) colVals.push(v);
          }
          while (colVals.length < RUNE_SIZE) {
            colVals.push(Math.floor(Math.random() * RUNES.length));
          }
          for (let r = RUNE_SIZE - 1; r >= 0; r--) {
            dropped[r * RUNE_SIZE + c] = colVals[RUNE_SIZE - 1 - r];
          }
        }
        setRunes(dropped);
        setRuneMatchedSet(new Set());
        resolveRuneCascades(dropped, chain + 1);
      }, 220);
    },
    [triggerFloatFx]
  );

  const handleRuneTileTap = (idx: number) => {
    if (gameState !== 'PLAYING' || runeCascadeLocked) return;
    if (runeSel === null) {
      sound.playTap();
      haptics.tap();
      setRuneSel(idx);
      return;
    }
    if (runeSel === idx) {
      setRuneSel(null);
      return;
    }

    const r1 = Math.floor(runeSel / RUNE_SIZE);
    const c1 = runeSel % RUNE_SIZE;
    const r2 = Math.floor(idx / RUNE_SIZE);
    const c2 = idx % RUNE_SIZE;
    const isAdjacent = Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;

    if (!isAdjacent) {
      sound.playTap();
      setRuneSel(idx);
      return;
    }

    const swapped = [...runes];
    [swapped[runeSel], swapped[idx]] = [swapped[idx], swapped[runeSel]];
    setRuneSel(null);

    if (findRuneMatches(swapped).size === 0) {
      sound.playError();
      haptics.error();
      setStreak(0);
      triggerBoardShake();
      triggerFloatFx('NO MATCH');
      return;
    }

    setRunes(swapped);
    setRuneCascadeLocked(true);
    resolveRuneCascades(swapped, 1);
  };

  // Helper to convert cell index (0..15) to SVG percentage coordinate center on 4x4 grid (viewBox 0..400)
  const cellCenter = (idx: number) => ({
    x: (idx % 4) * 100 + 50,
    y: Math.floor(idx / 4) * 100 + 50,
  });

  const latestVaultMatches = codeHistory[0]?.exact ?? 0;

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={score >= 160}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5 text-xs font-mono">
          <span className="flex items-center gap-1 text-sky-300 font-bold">
            <Clock className="w-3.5 h-3.5" />
            {timeLeft}s
          </span>
          {gameId === 'memorymatrix' && (
            <span className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-400 font-bold text-[10px]">
              <Heart className={`w-3 h-3 ${lives > 0 ? 'fill-rose-500 text-rose-500' : 'text-slate-600'}`} />
              1 Life
            </span>
          )}
          {gameId === 'sudokusprint' && (
            <span className="px-2 py-0.5 rounded-lg bg-violet-500/15 border border-violet-500/35 text-violet-300 font-bold text-[10px]">
              1–{sudoku.size} · Lvl {sudokuLevel + 1}
            </span>
          )}
        </div>
      }
    >
      <div
        className={`relative w-full max-w-[348px] mx-auto select-none ${
          boardShake ? 'animate-gem-shake' : ''
        }`}
      >
        {floatFx && (
          <span
            key={floatFx.id}
            className="pointer-events-none absolute -top-2 left-1/2 z-30 font-mono text-sm font-black text-emerald-300 drop-shadow animate-float-score whitespace-nowrap"
          >
            {floatFx.text}
          </span>
        )}

        {gameId === 'gemcascade' && (
          <div className="grid grid-cols-6 gap-1.5 p-3 rounded-2xl bg-[#0B1224] border border-slate-800">
            {gems.map((g, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleGemTap(i)}
                className="aspect-square rounded-xl flex items-center justify-center transition-all duration-150 hover:scale-105 active:scale-90 cursor-pointer shadow-inner"
                style={{ backgroundColor: GEM_COLORS[g] }}
                aria-label={`Gem ${i + 1}`}
              >
                <span
                  key={`${gemAnimTick}-${i}-${g}`}
                  className="w-3 h-3 rounded-full bg-white/40 animate-tile-spawn"
                />
              </button>
            ))}
          </div>
        )}

        {gameId === 'tileslider' && (
          <div className="grid grid-cols-4 gap-2 p-3 rounded-2xl bg-[#0B1224] border border-slate-800">
            {tiles.map((t, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleTileTap(i)}
                disabled={t === 0}
                className={`aspect-square rounded-xl font-display text-lg font-extrabold flex items-center justify-center transition-all duration-150 ease-out ${
                  t === 0
                    ? 'bg-slate-900/50 border border-dashed border-slate-800'
                    : t === i + 1
                      ? 'bg-emerald-600 text-white shadow cursor-pointer active:scale-95 animate-tile-merge'
                      : 'bg-blue-600 text-white shadow cursor-pointer hover:scale-[1.03] active:scale-95'
                }`}
              >
                {t > 0 ? t : ''}
              </button>
            ))}
          </div>
        )}

        {gameId === 'hexconnect' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono px-1 text-slate-400">
              <span className="text-cyan-300 font-bold">
                Linked {Object.keys(hexPaths).length}/{hexPuzzle.pairCount}
              </span>
              <span>Longer path = Higher score!</span>
            </div>
            <div
              className="relative p-3 rounded-2xl bg-[#0B1224] border border-slate-800 touch-none"
              onPointerMove={(e) => {
                if (hexActiveColor === null) return;
                const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-hex-idx]');
                const rawIdx = el?.getAttribute('data-hex-idx');
                if (rawIdx !== null && rawIdx !== undefined) {
                  const targetIdx = Number(rawIdx);
                  if (!Number.isNaN(targetIdx)) handleHexCellStep(targetIdx, false);
                }
              }}
            >
              <div className="relative grid grid-cols-4 gap-2">
                {/* SVG Connecting Lines Layer */}
                <svg
                  viewBox="0 0 400 400"
                  className="pointer-events-none absolute inset-0 w-full h-full z-10"
                >
                  {Object.entries(hexPaths).map(([colStr, path]) => {
                    const col = Number(colStr);
                    if (path.length < 2) return null;
                    const pts = path
                      .map((cellIdx) => {
                        const pt = cellCenter(cellIdx);
                        return `${pt.x},${pt.y}`;
                      })
                      .join(' ');
                    return (
                      <g key={`done-${col}`}>
                        <polyline
                          points={pts}
                          fill="none"
                          stroke={HEX_COLORS[col % HEX_COLORS.length]}
                          strokeWidth="22"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeOpacity="0.92"
                        />
                        <polyline
                          points={pts}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth="5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeOpacity="0.45"
                        />
                      </g>
                    );
                  })}

                  {hexActiveColor !== null && hexActivePath.length >= 2 && (
                    <polyline
                      points={hexActivePath
                        .map((cellIdx) => {
                          const pt = cellCenter(cellIdx);
                          return `${pt.x},${pt.y}`;
                        })
                        .join(' ')}
                      fill="none"
                      stroke={HEX_COLORS[hexActiveColor % HEX_COLORS.length]}
                      strokeWidth="20"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeDasharray="10 6"
                    />
                  )}
                </svg>

                {Array.from({ length: 16 }, (_, idx) => {
                  const epColor = hexPuzzle.endpoints[idx];
                  const ownerColor = hexOccupiedOwner.get(idx);
                  const isActiveCell = hexActivePath.includes(idx);
                  const cellColor =
                    epColor !== null
                      ? HEX_COLORS[epColor % HEX_COLORS.length]
                      : ownerColor !== undefined
                        ? HEX_COLORS[ownerColor % HEX_COLORS.length]
                        : isActiveCell && hexActiveColor !== null
                          ? HEX_COLORS[hexActiveColor % HEX_COLORS.length]
                          : undefined;

                  return (
                    <button
                      key={idx}
                      type="button"
                      data-hex-idx={idx}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        handleHexCellStart(idx);
                      }}
                      onPointerEnter={() => handleHexCellStep(idx, false)}
                      className={`relative aspect-square rounded-2xl border flex items-center justify-center transition-all duration-150 cursor-pointer ${
                        epColor !== null
                          ? 'border-white/60 shadow-lg scale-[1.02]'
                          : isActiveCell || ownerColor !== undefined
                            ? 'border-white/25 bg-slate-900/70'
                            : 'border-slate-800 bg-slate-900/90 hover:border-slate-600'
                      }`}
                      style={
                        epColor !== null && cellColor
                          ? { backgroundColor: cellColor }
                          : cellColor
                            ? { backgroundColor: `${cellColor}22` }
                            : undefined
                      }
                      aria-label={`Hex cell ${idx + 1}`}
                    >
                      {epColor !== null ? (
                        <span className="relative z-20 w-5 h-5 rounded-full bg-white/90 shadow-md ring-2 ring-slate-950/50" />
                      ) : (
                        <span className="w-2 h-2 rounded-full bg-slate-700/70" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {gameId === 'codebreaker' && (
          <div className="space-y-2.5 p-3 rounded-2xl bg-[#0B1224] border border-slate-800">
            {/* Animated Vault Display */}
            <div
              className={`relative rounded-2xl p-2.5 border overflow-hidden transition-all duration-300 ${
                vaultOpened
                  ? 'bg-emerald-950/50 border-emerald-400/70 shadow-lg shadow-emerald-500/20'
                  : codeRevealBanner
                    ? 'bg-rose-950/60 border-rose-400/70'
                    : 'bg-slate-900/95 border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                {/* Vault Door SVG */}
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-14 h-14 rounded-2xl border-2 flex items-center justify-center transition-transform duration-500 ${
                      vaultOpened
                        ? 'bg-emerald-500/20 border-emerald-400 scale-105 rotate-12'
                        : 'bg-slate-800 border-slate-600'
                    }`}
                  >
                    <svg viewBox="0 0 48 48" className="w-11 h-11">
                      <circle
                        cx="24"
                        cy="24"
                        r="19"
                        fill="#0F172A"
                        stroke={vaultOpened ? '#34D399' : '#64748B'}
                        strokeWidth="2.5"
                      />
                      <g
                        style={{
                          transformOrigin: '24px 24px',
                          transform: `rotate(${vaultDialDeg}deg)`,
                          transition: 'transform 240ms cubic-bezier(0.22,1,0.36,1)',
                        }}
                      >
                        <circle cx="24" cy="24" r="10" fill="#1E293B" stroke="#94A3B8" strokeWidth="2" />
                        <line x1="24" y1="14" x2="24" y2="34" stroke="#38BDF8" strokeWidth="2" />
                        <line x1="14" y1="24" x2="34" y2="24" stroke="#38BDF8" strokeWidth="2" />
                      </g>
                      <circle
                        cx="24"
                        cy="24"
                        r="4"
                        fill={vaultOpened ? '#10B981' : '#38BDF8'}
                      />
                    </svg>
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      {vaultOpened ? (
                        <>
                          <LockOpen className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400 font-bold">VAULT OPEN!</span>
                        </>
                      ) : codeRevealBanner ? (
                        <>
                          <ShieldAlert className="w-3 h-3 text-rose-400" />
                          <span className="text-rose-300 font-bold">TIME UP — CODE REVEALED</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-sky-400" />
                          <span>TITANIUM VAULT</span>
                        </>
                      )}
                    </p>
                    {/* 4 Vault Bolts */}
                    <div className="flex items-center gap-1.5 mt-1.5">
                      {[0, 1, 2, 3].map((bIdx) => {
                        const lit = vaultOpened || bIdx < latestVaultMatches;
                        return (
                          <span
                            key={bIdx}
                            className={`w-5 h-2 rounded-full transition-colors duration-200 ${
                              lit ? 'bg-emerald-400 shadow shadow-emerald-400/50' : 'bg-slate-700'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>

                {(codeRevealBanner || vaultOpened) && (
                  <div className="flex gap-1 animate-arcade-pop">
                    {secretCode.map((d, i) => (
                      <span
                        key={i}
                        className="w-7 h-8 rounded-lg bg-slate-950 border border-amber-400/70 text-amber-300 font-mono text-sm font-extrabold flex items-center justify-center"
                      >
                        {d}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {codeRevealBanner && (
                <button
                  type="button"
                  onClick={finishGame}
                  className="mt-2 w-full py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                >
                  Continue to Results
                </button>
              )}
            </div>

            {/* Active 4-Peg Input Slots */}
            <div className="flex justify-center gap-2">
              {[0, 1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="w-11 h-11 rounded-xl bg-slate-900 border border-blue-500/40 flex items-center justify-center font-mono text-lg font-extrabold text-white"
                >
                  {codeGuess[slot] !== undefined ? (
                    <span key={`cb-${slot}-${codeGuess[slot]}`} className="animate-tile-spawn">
                      {codeGuess[slot]}
                    </span>
                  ) : (
                    '·'
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              {[1, 2, 3, 4, 5, 6].map((d) => (
                <button
                  key={d}
                  type="button"
                  disabled={codeRevealBanner || vaultOpened}
                  onClick={() => handleCodeDigit(d)}
                  className="h-10 rounded-xl bg-slate-800 hover:bg-blue-600 disabled:opacity-50 text-white font-mono font-bold cursor-pointer transition-all duration-150 active:scale-95"
                >
                  {d}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={codeRevealBanner || vaultOpened}
                onClick={() => setCodeGuess([])}
                className="px-4 h-10 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer active:scale-95 transition-transform"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={submitCodeGuess}
                disabled={codeGuess.length !== 4 || codeRevealBanner || vaultOpened}
                className="flex-1 h-10 rounded-xl bg-emerald-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-display font-bold text-sm cursor-pointer active:scale-[0.98] transition-all"
              >
                Crack Vault
              </button>
            </div>

            {/* Per-Peg Status History */}
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {codeHistory.map((h, idx) => (
                <div
                  key={`${idx}-${h.guess.join('')}`}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-900 text-xs font-mono animate-screen-reveal"
                >
                  <div className="flex items-center gap-1.5">
                    {h.guess.map((dig, pIdx) => {
                      const st = h.statuses[pIdx];
                      return (
                        <div
                          key={pIdx}
                          className={`w-7 h-7 rounded-lg border flex flex-col items-center justify-center leading-none ${
                            st === 'exact'
                              ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                              : st === 'close'
                                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                                : 'bg-slate-800 border-slate-700 text-slate-400'
                          }`}
                        >
                          <span className="text-xs font-extrabold">{dig}</span>
                          <span className="text-[8px] font-bold">
                            {st === 'exact' ? '✓' : st === 'close' ? '↔' : '✕'}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <span className="text-[10px] font-bold text-slate-400">
                    <span className="text-emerald-400">{h.exact}✓</span>{' '}
                    <span className="text-amber-400">{h.close}↔</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {gameId === 'pipeflow' && (
          <div className="space-y-2.5">
            <div className="flex justify-between text-[11px] font-mono text-slate-400 px-1">
              <span className="text-cyan-400 font-bold">IN → Top-Left</span>
              <span className="text-emerald-400 font-bold">Bottom-Right → CORE</span>
            </div>
            <div className="grid grid-cols-4 gap-2 p-3 rounded-2xl bg-[#0B1224] border border-slate-800">
              {pipes.map((cell, idx) => {
                const active = pipeFlowInfo.visited.has(idx);
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handlePipeTap(idx)}
                    className={`relative aspect-square rounded-xl border transition-colors duration-200 cursor-pointer flex items-center justify-center active:scale-95 ${
                      idx === 0 || idx === 15
                        ? 'border-amber-400/80 bg-slate-900'
                        : active
                          ? 'border-cyan-400/70 bg-cyan-950/35'
                          : 'border-slate-700 bg-slate-900'
                    }`}
                  >
                    {idx === 0 && (
                      <span className="absolute -left-2 top-1/2 -translate-y-1/2 w-2.5 h-3 rounded-l bg-cyan-400 shadow shadow-cyan-400/60" />
                    )}
                    {idx === 15 && (
                      <span
                        className={`absolute -right-2 top-1/2 -translate-y-1/2 w-2.5 h-3 rounded-r ${
                          pipeFlowInfo.solved ? 'bg-emerald-400 shadow shadow-emerald-400/60' : 'bg-amber-400'
                        }`}
                      />
                    )}
                    <svg
                      viewBox="0 0 40 40"
                      className="w-full h-full transition-transform duration-200 ease-out"
                      style={{ transform: `rotate(${cell.visualDeg}deg)` }}
                    >
                      <g
                        stroke={active ? '#22D3EE' : '#64748B'}
                        strokeWidth="7"
                        strokeLinecap="round"
                      >
                        <circle cx="20" cy="20" r="3" fill={active ? '#22D3EE' : '#64748B'} />
                        {cell.kind === 'I' && <line x1="20" y1="2" x2="20" y2="38" />}
                        {cell.kind === 'L' && (
                          <>
                            <line x1="20" y1="20" x2="20" y2="2" />
                            <line x1="20" y1="20" x2="38" y2="20" />
                          </>
                        )}
                        {cell.kind === 'T' && (
                          <>
                            <line x1="20" y1="2" x2="20" y2="38" />
                            <line x1="20" y1="20" x2="38" y2="20" />
                          </>
                        )}
                        {cell.kind === 'X' && (
                          <>
                            <line x1="20" y1="2" x2="20" y2="38" />
                            <line x1="20" y1="20" x2="38" y2="20" />
                          </>
                        )}
                      </g>
                    </svg>
                    <RotateCw className="w-2.5 h-2.5 text-slate-500 absolute bottom-1 right-1" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {gameId === 'memorymatrix' && (
          <div className="space-y-2.5">
            <p className="text-center text-xs font-bold text-sky-300">
              {memShow
                ? 'Memorize glowing cells...'
                : `Tap ${memTargets.length - memPicked.length} more! (1 Mistake = Out)`}
            </p>
            <div className="grid grid-cols-4 gap-2 p-3.5 rounded-2xl bg-[#0B1224] border border-slate-800">
              {Array.from({ length: 16 }, (_, i) => {
                const isTarget = memTargets.includes(i);
                const isPicked = memPicked.includes(i);
                const lit = (memShow && isTarget) || isPicked;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleMemoryTap(i)}
                    className={`aspect-square rounded-xl border transition-all duration-200 ease-out cursor-pointer ${
                      lit
                        ? 'bg-blue-500 border-sky-300 shadow-lg shadow-blue-500/40 scale-105'
                        : 'bg-slate-900 border-slate-700 hover:border-blue-500/50 active:scale-95'
                    }`}
                    aria-label={`Cell ${i + 1}`}
                  />
                );
              })}
            </div>
          </div>
        )}

        {gameId === 'sudokusprint' && (
          <div className="space-y-2.5 p-2.5 sm:p-3 rounded-2xl bg-[#0B1224] border border-slate-800">
            <div
              className="grid gap-1"
              style={{
                gridTemplateColumns: `repeat(${sudoku.size}, minmax(0, 1fr))`,
              }}
            >
              {sudoku.puzzle.map((val, idx) => {
                const N = sudoku.size;
                const r = Math.floor(idx / N);
                const c = idx % N;
                const hasBoxes = sudoku.boxRows > 1 && sudoku.boxCols > 1;
                const boxTint = hasBoxes
                  ? (Math.floor(r / sudoku.boxRows) + Math.floor(c / sudoku.boxCols)) % 2 === 0
                  : (r + c) % 2 === 0;
                const selected = sudokuSel === idx;
                const isFixed = sudoku.fixed[idx];
                const thickRight =
                  hasBoxes && (c + 1) % sudoku.boxCols === 0 && c < N - 1;
                const thickBottom =
                  hasBoxes && (r + 1) % sudoku.boxRows === 0 && r < N - 1;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={val !== null}
                    onClick={() => {
                      haptics.tap();
                      setSudokuSel(idx);
                    }}
                    className={`aspect-square rounded-lg font-mono font-extrabold flex items-center justify-center transition-all duration-150 ${
                      N >= 9 ? 'text-xs' : N >= 7 ? 'text-sm' : 'text-lg'
                    } ${thickRight ? 'mr-0.5' : ''} ${thickBottom ? 'mb-0.5' : ''} ${
                      val !== null
                        ? isFixed
                          ? `${boxTint ? 'bg-slate-800' : 'bg-slate-800/70'} text-white`
                          : 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
                        : selected
                          ? 'bg-blue-600/35 border-2 border-blue-400 text-sky-300 scale-105 cursor-pointer'
                          : `${boxTint ? 'bg-slate-900' : 'bg-slate-900/70'} border border-slate-700/80 text-sky-400 cursor-pointer hover:border-blue-500`
                    }`}
                  >
                    {val !== null ? (
                      <span
                        key={`sdk-${idx}-${val}`}
                        className={lastPlacedSudoku === idx ? 'animate-tile-spawn' : ''}
                      >
                        {val}
                      </span>
                    ) : (
                      ''
                    )}
                  </button>
                );
              })}
            </div>

            <div
              className="grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${sudoku.size <= 5 ? sudoku.size : Math.ceil(sudoku.size / 2)}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: sudoku.size }, (_, idx) => idx + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => handleSudokuDigit(n)}
                  className="h-10 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 transition-transform text-white font-mono text-base font-bold cursor-pointer flex items-center justify-center gap-1"
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        {gameId === 'runematch' && (
          <div className="space-y-2.5 p-3.5 rounded-2xl bg-[#0B1224] border border-slate-800">
            <div className="flex items-center justify-between text-[11px] font-semibold px-1">
              <span className="text-amber-300">Tap 2 adjacent runes to swap & match 3+</span>
              <span className="text-cyan-300 font-mono">Chains +2s</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {runes.map((rIdx, i) => {
                const isSelected = runeSel === i;
                const isMatched = runeMatchedSet.has(i);
                const color = RUNE_COLORS[rIdx % RUNES.length];
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleRuneTileTap(i)}
                    disabled={runeCascadeLocked}
                    className={`aspect-square rounded-xl border font-display text-2xl font-bold flex items-center justify-center transition-all duration-150 cursor-pointer ${
                      isMatched
                        ? 'scale-75 opacity-35 bg-amber-400/20 border-amber-300'
                        : isSelected
                          ? 'scale-105 bg-slate-800 border-amber-400 ring-2 ring-amber-400/70 shadow-lg'
                          : 'bg-slate-900/95 hover:bg-slate-800/90 border-slate-700/90 active:scale-95'
                    }`}
                    style={{
                      color,
                      boxShadow: isSelected ? `0 0 14px ${color}55` : undefined,
                    }}
                  >
                    <span className="drop-shadow-[0_1px_4px_rgba(0,0,0,0.65)]">
                      {RUNES[rIdx % RUNES.length]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Subtle Check legend for CodeBreaker */}
      {gameId === 'codebreaker' && gameState === 'PLAYING' && (
        <div className="mt-2 flex items-center justify-center gap-3 text-[10px] font-mono text-slate-400">
          <span className="flex items-center gap-1 text-emerald-400">
            <Check className="w-3 h-3" /> Exact Spot
          </span>
          <span className="text-amber-400">↔ Wrong Spot</span>
          <span>✕ Miss</span>
        </div>
      )}
    </GameLayout>
  );
}
