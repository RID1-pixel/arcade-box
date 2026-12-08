import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ChevronsDown, RotateCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

const COLS = 10;
const ROWS = 20;

type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';

interface Piece {
  type: PieceType;
  matrix: number[][];
  x: number;
  y: number;
  color: string;
}

const SHAPES: Record<PieceType, { matrix: number[][]; color: string }> = {
  I: {
    matrix: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
    color: '#22D3EE',
  },
  O: {
    matrix: [
      [1, 1],
      [1, 1],
    ],
    color: '#FACC15',
  },
  T: {
    matrix: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    color: '#A855F7',
  },
  S: {
    matrix: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0],
    ],
    color: '#10B981',
  },
  Z: {
    matrix: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0],
    ],
    color: '#F43F5E',
  },
  J: {
    matrix: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0],
    ],
    color: '#3B82F6',
  },
  L: {
    matrix: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
    ],
    color: '#F97316',
  },
};

const PIECE_TYPES: PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

function createEmptyBoard(): (string | null)[][] {
  return Array.from({ length: ROWS }, () => Array<string | null>(COLS).fill(null));
}

function randomPiece(): Piece {
  const type = PIECE_TYPES[Math.floor(Math.random() * PIECE_TYPES.length)];
  const def = SHAPES[type];
  const matrix = def.matrix.map((row) => [...row]);
  return {
    type,
    matrix,
    x: Math.floor((COLS - matrix[0].length) / 2),
    y: 0,
    color: def.color,
  };
}

function rotateMatrix(matrix: number[][]): number[][] {
  const n = matrix.length;
  return matrix.map((row, r) => row.map((_, c) => matrix[n - 1 - c][r]));
}

export function BlockDropGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diff = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiFlash, setAiFlash] = useState<string | null>(null);
  const [lines, setLines] = useState(0);
  const [level, setLevel] = useState(1);
  const [nextPiece, setNextPiece] = useState<Piece>(() => randomPiece());
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const aiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const boardRef = useRef<(string | null)[][]>(createEmptyBoard());
  const aiBoardRef = useRef<(string | null)[][]>(createEmptyBoard());
  const currentRef = useRef<Piece>(randomPiece());
  const aiCurrentRef = useRef<Piece>(randomPiece());
  const nextRef = useRef<Piece>(nextPiece);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const aiLinesRef = useRef(0);
  const aiTargetPlanRef = useRef<{ x: number; rot: number } | null>(null);
  const linesRef = useRef(0);
  const levelRef = useRef(1);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef<number>(Date.now());
  const sessionRecordedRef = useRef(false);
  const aiFlashTimerRef = useRef<number | null>(null);

  stateRef.current = gameState;

  useEffect(() => {
    return () => {
      if (aiFlashTimerRef.current) window.clearTimeout(aiFlashTimerRef.current);
    };
  }, []);

  const collides = useCallback((piece: Piece, board: (string | null)[][], dx = 0, dy = 0): boolean => {
    const m = piece.matrix;
    for (let r = 0; r < m.length; r++) {
      for (let c = 0; c < m[r].length; c++) {
        if (!m[r][c]) continue;
        const nx = piece.x + c + dx;
        const ny = piece.y + r + dy;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
        if (ny >= 0 && board[ny][nx] !== null) return true;
      }
    }
    return false;
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = linesRef.current >= 5 || scoreRef.current >= 600;
    if (won) {
      sound.playWin();
      sound.playCrowdCheer('win');
    } else {
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'blockdrop',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      metrics: { linesCleared: linesRef.current },
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = 240;
    const height = 480;
    if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
      canvas.width = width * dpr;
      canvas.height = height * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cell = width / COLS;

    // Background
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#060A17');
    bg.addColorStop(1, '#0C1631');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width / 2, height * 0.35, 16, width / 2, height * 0.35, width * 0.9);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Subtle Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let c = 1; c < COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cell, 0);
      ctx.lineTo(c * cell, height);
      ctx.stroke();
    }
    for (let r = 1; r < ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * cell);
      ctx.lineTo(width, r * cell);
      ctx.stroke();
    }

    const drawBlock = (x: number, y: number, color: string, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      const px = x * cell + 1.5;
      const py = y * cell + 1.5;
      const s = cell - 3;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(px, py, s, s, 4);
      ctx.fill();
      // Top bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(px + 2, py + 1.5, s - 4, 3);
      ctx.restore();
    };

    // Locked blocks
    const board = boardRef.current;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const color = board[r][c];
        if (color) drawBlock(c, r, color);
      }
    }

    const cur = currentRef.current;
    // Ghost piece
    let ghostY = 0;
    while (!collides(cur, board, 0, ghostY + 1)) {
      ghostY++;
    }
    for (let r = 0; r < cur.matrix.length; r++) {
      for (let c = 0; c < cur.matrix[r].length; c++) {
        if (cur.matrix[r][c] && cur.y + r + ghostY >= 0) {
          ctx.save();
          ctx.strokeStyle = cur.color;
          ctx.globalAlpha = 0.32;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(
            (cur.x + c) * cell + 2,
            (cur.y + r + ghostY) * cell + 2,
            cell - 4,
            cell - 4,
            4
          );
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Active piece
    for (let r = 0; r < cur.matrix.length; r++) {
      for (let c = 0; c < cur.matrix[r].length; c++) {
        if (cur.matrix[r][c] && cur.y + r >= 0) {
          drawBlock(cur.x + c, cur.y + r, cur.color);
        }
      }
    }

    // AI mini-board in tournament mode
    const aiCanvas = aiCanvasRef.current;
    if (aiCanvas) {
      const actx = aiCanvas.getContext('2d');
      if (actx) {
        const aw = 100;
        const ah = 200;
        if (aiCanvas.width !== aw * dpr || aiCanvas.height !== ah * dpr) {
          aiCanvas.width = aw * dpr;
          aiCanvas.height = ah * dpr;
        }
        actx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const acell = aw / COLS;

        actx.fillStyle = '#09071A';
        actx.fillRect(0, 0, aw, ah);
        actx.strokeStyle = 'rgba(168, 85, 247, 0.12)';
        actx.lineWidth = 0.75;
        for (let c = 1; c < COLS; c++) {
          actx.beginPath();
          actx.moveTo(c * acell, 0);
          actx.lineTo(c * acell, ah);
          actx.stroke();
        }
        for (let r = 1; r < ROWS; r++) {
          actx.beginPath();
          actx.moveTo(0, r * acell);
          actx.lineTo(aw, r * acell);
          actx.stroke();
        }

        const ab = aiBoardRef.current;
        for (let r = 0; r < ROWS; r++) {
          for (let c = 0; c < COLS; c++) {
            const col = ab[r][c];
            if (col) {
              actx.fillStyle = col;
              actx.fillRect(c * acell + 0.8, r * acell + 0.8, acell - 1.6, acell - 1.6);
            }
          }
        }
        const acur = aiCurrentRef.current;
        for (let r = 0; r < acur.matrix.length; r++) {
          for (let c = 0; c < acur.matrix[r].length; c++) {
            if (acur.matrix[r][c] && acur.y + r >= 0) {
              actx.fillStyle = acur.color;
              actx.fillRect((acur.x + c) * acell + 0.8, (acur.y + r) * acell + 0.8, acell - 1.6, acell - 1.6);
            }
          }
        }
      }
    }
  }, [collides]);

  const lockPiece = useCallback(() => {
    const board = boardRef.current;
    const cur = currentRef.current;

    for (let r = 0; r < cur.matrix.length; r++) {
      for (let c = 0; c < cur.matrix[r].length; c++) {
        if (!cur.matrix[r][c]) continue;
        const by = cur.y + r;
        const bx = cur.x + c;
        if (by < 0) {
          finishGame();
          return;
        }
        board[by][bx] = cur.color;
      }
    }

    // Check cleared lines
    let cleared = 0;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (board[r].every((cell) => cell !== null)) {
        board.splice(r, 1);
        board.unshift(Array<string | null>(COLS).fill(null));
        cleared++;
        r++;
      }
    }

    if (cleared > 0) {
      const baseLvl = tournamentMatch?.level ?? 1;
      const linePoints = [0, 100, 300, 500, 800][cleared] ?? 800;
      const gained = linePoints * levelRef.current;
      scoreRef.current += gained;
      linesRef.current += cleared;
      levelRef.current = baseLvl + Math.floor(linesRef.current / 10);
      setScore(scoreRef.current);
      setLines(linesRef.current);
      setLevel(levelRef.current);
      sound.playLineClear(cleared);
      if (cleared >= 3) haptics.win();
      else haptics.score();
      if (cleared >= 4) sound.playCrowdCheer('goal');
    } else {
      sound.playMove();
      haptics.tap();
    }

    const spawned = nextRef.current;
    const upcoming = randomPiece();
    nextRef.current = upcoming;
    setNextPiece(upcoming);
    currentRef.current = spawned;

    if (collides(spawned, board)) {
      finishGame();
      return;
    }

    draw();
  }, [collides, draw, finishGame]);

  const moveHorizontal = useCallback(
    (dx: number) => {
      if (stateRef.current !== 'PLAYING') return;
      if (!collides(currentRef.current, boardRef.current, dx, 0)) {
        currentRef.current.x += dx;
        sound.playMove();
        haptics.move();
        draw();
      }
    },
    [collides, draw]
  );

  const rotatePiece = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const cur = currentRef.current;
    if (cur.type === 'O') return;
    const rotated = rotateMatrix(cur.matrix);
    const kicks = [0, -1, 1, -2, 2];
    for (const k of kicks) {
      const candidate: Piece = { ...cur, matrix: rotated, x: cur.x + k };
      if (!collides(candidate, boardRef.current)) {
        currentRef.current = candidate;
        sound.playRotate();
        haptics.tick();
        draw();
        return;
      }
    }
  }, [collides, draw]);

  const stepDown = useCallback(
    (softDrop = false) => {
      if (stateRef.current !== 'PLAYING') return;
      if (!collides(currentRef.current, boardRef.current, 0, 1)) {
        currentRef.current.y += 1;
        if (softDrop) {
          scoreRef.current += 1;
          setScore(scoreRef.current);
          haptics.move();
        }
        draw();
      } else {
        lockPiece();
      }
    },
    [collides, draw, lockPiece]
  );

  const hardDrop = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    let dropped = 0;
    while (!collides(currentRef.current, boardRef.current, 0, 1)) {
      currentRef.current.y += 1;
      dropped++;
    }
    scoreRef.current += dropped * 2;
    setScore(scoreRef.current);
    sound.playTap();
    haptics.impact();
    lockPiece();
  }, [collides, lockPiece]);

  const startGame = useCallback(() => {
    const initLevel = tournamentMatch?.level ?? 1;
    boardRef.current = createEmptyBoard();
    aiBoardRef.current = createEmptyBoard();
    currentRef.current = randomPiece();
    aiCurrentRef.current = randomPiece();
    aiTargetPlanRef.current = null;
    const upcoming = randomPiece();
    nextRef.current = upcoming;
    setNextPiece(upcoming);
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    aiLinesRef.current = 0;
    linesRef.current = 0;
    levelRef.current = initLevel;
    setScore(0);
    setAiScore(0);
    if (aiFlashTimerRef.current) {
      window.clearTimeout(aiFlashTimerRef.current);
      aiFlashTimerRef.current = null;
    }
    setAiFlash(null);
    setLines(0);
    setLevel(initLevel);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, tournamentMatch?.level]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  // Gravity loop
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    draw();
    const speedMs = Math.max(90, Math.round((720 - (level - 1) * 65) / diff.speedScale));
    const timer = window.setInterval(() => {
      stepDown(false);
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [gameState, level, stepDown, draw, diff.speedScale]);

  // Visible AI rival gravity + smart placement loop in tournament mode
  useEffect(() => {
    if (!tournamentMatch || gameState !== 'PLAYING') return;

    const pickBestPlacement = (piece: Piece, board: (string | null)[][]) => {
      let bestScore = -Infinity;
      let bestX = piece.x;
      let bestRot = 0;
      let mat = piece.matrix.map((r) => [...r]);

      for (let rot = 0; rot < 4; rot++) {
        for (let testX = -2; testX < COLS + 1; testX++) {
          const testP: Piece = { ...piece, matrix: mat, x: testX, y: 0 };
          if (collides(testP, board)) continue;
          let dropY = 0;
          while (!collides(testP, board, 0, dropY + 1)) dropY++;
          const sim = board.map((r) => [...r]);
          let valid = true;
          for (let r = 0; r < mat.length; r++) {
            for (let c = 0; c < mat[r].length; c++) {
              if (!mat[r][c]) continue;
              const by = dropY + r;
              const bx = testX + c;
              if (by < 0 || by >= ROWS || bx < 0 || bx >= COLS) valid = false;
              else sim[by][bx] = piece.color;
            }
          }
          if (!valid) continue;

          let cleared = 0;
          for (let r = ROWS - 1; r >= 0; r--) {
            if (sim[r].every((cell) => cell !== null)) {
              sim.splice(r, 1);
              sim.unshift(Array<string | null>(COLS).fill(null));
              cleared++;
              r++;
            }
          }

          let holes = 0;
          let aggHeight = 0;
          let bumpiness = 0;
          let prevColH = 0;
          for (let c = 0; c < COLS; c++) {
            let colTop = ROWS;
            for (let r = 0; r < ROWS; r++) {
              if (sim[r][c] !== null) {
                colTop = r;
                break;
              }
            }
            const colH = ROWS - colTop;
            aggHeight += colH;
            if (c > 0) bumpiness += Math.abs(colH - prevColH);
            prevColH = colH;
            for (let r = colTop + 1; r < ROWS; r++) {
              if (sim[r][c] === null) holes++;
            }
          }

          const noise = (Math.random() - 0.5) * (1 - diff.aiSmartness) * 14;
          const evalVal =
            cleared * 8.5 - aggHeight * 0.52 - holes * (2.5 + diff.aiSmartness * 2.2) - bumpiness * 0.35 + noise;
          if (evalVal > bestScore) {
            bestScore = evalVal;
            bestX = testX;
            bestRot = rot;
          }
        }
        mat = rotateMatrix(mat);
      }
      return { x: bestX, rot: bestRot };
    };

    const aiStepMs = Math.max(115, Math.round(320 - diff.aiSmartness * 175));
    const timer = window.setInterval(() => {
      if (stateRef.current !== 'PLAYING') return;
      const ab = aiBoardRef.current;
      let acur = aiCurrentRef.current;

      if (!aiTargetPlanRef.current) {
        aiTargetPlanRef.current = pickBestPlacement(acur, ab);
      }
      const plan = aiTargetPlanRef.current;

      if (plan.rot > 0) {
        const rotated = rotateMatrix(acur.matrix);
        const testR: Piece = { ...acur, matrix: rotated };
        if (!collides(testR, ab)) {
          acur = testR;
        }
        plan.rot -= 1;
      } else if (acur.x < plan.x && !collides(acur, ab, 1, 0)) {
        acur = { ...acur, x: acur.x + 1 };
      } else if (acur.x > plan.x && !collides(acur, ab, -1, 0)) {
        acur = { ...acur, x: acur.x - 1 };
      }

      if (!collides(acur, ab, 0, 1)) {
        acur = { ...acur, y: acur.y + 1 };
        aiCurrentRef.current = acur;
      } else {
        // Lock AI piece
        let toppedOut = false;
        for (let r = 0; r < acur.matrix.length; r++) {
          for (let c = 0; c < acur.matrix[r].length; c++) {
            if (!acur.matrix[r][c]) continue;
            const by = acur.y + r;
            const bx = acur.x + c;
            if (by < 0) {
              toppedOut = true;
            } else {
              ab[by][bx] = acur.color;
            }
          }
        }
        if (toppedOut) {
          aiBoardRef.current = createEmptyBoard();
          setAiFlash('Reset!');
          if (aiFlashTimerRef.current) window.clearTimeout(aiFlashTimerRef.current);
          aiFlashTimerRef.current = window.setTimeout(() => setAiFlash(null), 650);
        } else {
          let cleared = 0;
          for (let r = ROWS - 1; r >= 0; r--) {
            if (ab[r].every((cell) => cell !== null)) {
              ab.splice(r, 1);
              ab.unshift(Array<string | null>(COLS).fill(null));
              cleared++;
              r++;
            }
          }
          const aiBaseLvl = (tournamentMatch?.level ?? 1) + Math.floor(aiLinesRef.current / 10);
          if (cleared > 0) {
            const linePts = [0, 100, 300, 500, 800][cleared] ?? 800;
            const gained = linePts * aiBaseLvl;
            aiScoreRef.current += gained;
            aiLinesRef.current += cleared;
            setAiScore(aiScoreRef.current);
            setAiFlash(`+${gained}`);
            if (aiFlashTimerRef.current) window.clearTimeout(aiFlashTimerRef.current);
            aiFlashTimerRef.current = window.setTimeout(() => setAiFlash(null), 700);
          } else {
            aiScoreRef.current += 4;
            setAiScore(aiScoreRef.current);
          }
        }
        const nextAi = randomPiece();
        aiCurrentRef.current = collides(nextAi, aiBoardRef.current)
          ? ((aiBoardRef.current = createEmptyBoard()), randomPiece())
          : nextAi;
        aiTargetPlanRef.current = null;
      }

      draw();
    }, aiStepMs);

    return () => window.clearInterval(timer);
  }, [collides, diff.aiSmartness, draw, gameState, tournamentMatch]);

  // Keyboard controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;

      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }

      if (stateRef.current !== 'PLAYING') return;

      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          moveHorizontal(-1);
          break;
        case 'ArrowRight':
          e.preventDefault();
          moveHorizontal(1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          stepDown(true);
          break;
        case 'ArrowUp':
        case 'w':
        case 'W':
          e.preventDefault();
          rotatePiece();
          break;
        case 'z':
        case 'Z':
          e.preventDefault();
          hardDrop();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hardDrop, moveHorizontal, rotatePiece, stepDown, togglePause]);

  return (
    <GameLayout
      gameId="blockdrop"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={lines >= 5 || score >= 600}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Lines</p>
            <p className="font-mono text-base font-bold tabular-nums">{lines}</p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Level</p>
            <p className="font-mono text-base font-bold tabular-nums">{level}</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        {/* Board + Next Piece & AI Live Board Side Strip */}
        <div className="flex items-start justify-center gap-3">
          <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
            <canvas
              ref={canvasRef}
              className="block w-[210px] h-[420px] sm:w-[240px] sm:h-[480px] rounded-xl"
            />
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="w-24 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 p-2.5 flex flex-col items-center">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Next
              </span>
              <div className="mt-2 w-14 h-14 flex items-center justify-center">
                <div
                  className="grid gap-0.5"
                  style={{
                    gridTemplateColumns: `repeat(${nextPiece.matrix[0].length}, minmax(0, 1fr))`,
                  }}
                >
                  {nextPiece.matrix.flatMap((row, r) =>
                    row.map((val, c) => (
                      <div
                        key={`${r}-${c}`}
                        className="w-3 h-3 rounded-[2px]"
                        style={{
                          backgroundColor: val ? nextPiece.color : 'transparent',
                        }}
                      />
                    ))
                  )}
                </div>
              </div>
            </div>

            {tournamentMatch && (
              <div className="w-24 rounded-2xl bg-[#0D0A22] border border-purple-500/40 p-1.5 flex flex-col items-center shadow-lg shadow-purple-900/20">
                <div className="w-full flex items-center justify-between px-1 mb-1">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-purple-300 truncate">
                    🤖 AI
                  </span>
                  {aiFlash ? (
                    <span className="text-[9px] font-extrabold text-emerald-400">{aiFlash}</span>
                  ) : (
                    <span className="font-mono text-[10px] font-bold text-purple-200 tabular-nums">
                      {aiScore}
                    </span>
                  )}
                </div>
                <canvas
                  ref={aiCanvasRef}
                  className="block w-[86px] h-[172px] rounded-lg border border-purple-500/20"
                />
              </div>
            )}
          </div>
        </div>

        {/* Ergonomic Mobile Touch Controls */}
        <div className="w-full max-w-[340px] grid grid-cols-5 gap-2 pt-1 touch-none">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              moveHorizontal(-1);
            }}
            className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
            aria-label="Move left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              stepDown(true);
            }}
            className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
            aria-label="Soft drop"
          >
            <ArrowDown className="w-5 h-5" />
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              moveHorizontal(1);
            }}
            className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
            aria-label="Move right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              rotatePiece();
            }}
            className="min-h-[52px] rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white flex items-center justify-center shadow-md shadow-blue-600/20 cursor-pointer touch-none select-none"
            aria-label="Rotate block"
          >
            <RotateCw className="w-5 h-5" />
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              hardDrop();
            }}
            className="min-h-[52px] rounded-2xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 active:scale-95 text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
            aria-label="Hard drop"
          >
            <ChevronsDown className="w-5 h-5" />
          </button>
        </div>

        <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
          Arrow keys to move & rotate · Z to hard drop · Q to pause
        </p>
      </div>
    </GameLayout>
  );
}
