import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Gem,
  Heart,
  Lock,
  Rocket,
  RotateCcw,
  RotateCw,
  Shield,
  Undo2,
  Waves,
  Zap,
} from 'lucide-react';
import { useApp } from '../../../../context/AppContext';
import { GameId, SessionRewardSummary } from '../../../../types';
import { getDifficultyConfig } from '../../../../utils/difficulty';
import { haptics } from '../../../../utils/haptics';
import { HoldButton } from '../../../../utils/multiTouch';
import { ParticleSystem } from '../../../../utils/particles';
import { createSeededRng } from '../../../../utils/seededRng';
import { sound } from '../../../../utils/sound';
import { GameLayout, PlayState } from '../../GameLayout';
import { ADV_H as H, ADV_W as W, drawLobbyRivalMarker, getLobbyRivalColors, setupAdventureCanvas } from './AdventureShared';

// ============================================================================
// 7. FROST CAVERN — True 8x8 Frictionless Glacier Ice-Slide Puzzle
// ============================================================================
interface IceBoard {
  grid: string[];
  optimalSlides: number;
}

const ICE_BOARDS: IceBoard[] = [
  {
    optimalSlides: 8,
    grid: [
      '########',
      '#..#E..#',
      '#....#.#',
      '#.G..G.#',
      '#...#..#',
      '#..#...#',
      '#P....G#',
      '########',
    ],
  },
  {
    optimalSlides: 5,
    grid: [
      '########',
      '##E....#',
      '#......#',
      '#...#..#',
      '#....G.#',
      '#....#.#',
      '#P..G#.#',
      '########',
    ],
  },
  {
    optimalSlides: 9,
    grid: [
      '########',
      '#G#.#.G#',
      '#PE...##',
      '##..#..#',
      '#......#',
      '#.....##',
      '##..G..#',
      '########',
    ],
  },
  {
    optimalSlides: 6,
    grid: [
      '########',
      '#.#..E##',
      '#....G##',
      '##G....#',
      '#......#',
      '#...#..#',
      '#P....G#',
      '########',
    ],
  },
  {
    optimalSlides: 7,
    grid: [
      '########',
      '#...E#.#',
      '#.#...##',
      '#P....G#',
      '#..#...#',
      '#.#.G#.#',
      '#.....G#',
      '########',
    ],
  },
  {
    optimalSlides: 9,
    grid: [
      '########',
      '#....#E#',
      '#.#G...#',
      '#...#..#',
      '#.G..#.#',
      '#......#',
      '#P..G#.#',
      '########',
    ],
  },
  {
    optimalSlides: 11,
    grid: [
      '########',
      '#..E#..#',
      '#.G....#',
      '#...##.#',
      '#.#..G.#',
      '#..G...#',
      '#P....##',
      '########',
    ],
  },
  {
    optimalSlides: 10,
    grid: [
      '########',
      '#.E..###',
      '#..#G.P#',
      '#..G...#',
      '##.....#',
      '#....G.#',
      '#..#..##',
      '########',
    ],
  },
];

export function FrostCavernGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [movesLeft, setMovesLeft] = useState(16);
  const [crystalsLeft, setCrystalsLeft] = useState(3);
  const [crystalsTotal, setCrystalsTotal] = useState(3);
  const [canUndo, setCanUndo] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);

  const gridRef = useRef<string[][]>([]);
  const playerRef = useRef({ r: 6, c: 1, x: 0, y: 0, tr: 6, tc: 1, sliding: false });
  const exitRef = useRef({ r: 1, c: 4 });
  const historyRef = useRef<{ grid: string[][]; r: number; c: number; moves: number; score: number }[]>([]);
  const snowRef = useRef<{ x: number; y: number; r: number; spd: number }[]>(
    Array.from({ length: 24 }, (_, i) => ({
      x: (i * 37) % W,
      y: (i * 53) % H,
      r: 1 + (i % 3) * 0.7,
      spd: 14 + (i % 4) * 7,
    }))
  );
  const scoreRef = useRef(0);
  const levelRef = useRef(1);
  const movesRef = useRef(16);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const recordedRef = useRef(false);

  const CELL = 38;
  const OX = (W - CELL * 8) / 2;
  const OY = (H - CELL * 8) / 2 + 12;

  const countGems = (g: string[][]) => {
    let n = 0;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (g[r]?.[c] === 'G') n++;
    return n;
  };

  const loadBoard = useCallback((lvl: number, preserveMoves?: number) => {
    const template = ICE_BOARDS[(lvl - 1) % ICE_BOARDS.length];
    const g = template.grid.map((row) => row.split(''));
    let pr = 6;
    let pc = 1;
    let er = 1;
    let ec = 4;
    let totalG = 0;
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        if (g[r][c] === 'P') { pr = r; pc = c; g[r][c] = '.'; }
        if (g[r][c] === 'E') { er = r; ec = c; }
        if (g[r][c] === 'G') { totalG++; }
      }
    }
    gridRef.current = g;
    exitRef.current = { r: er, c: ec };
    historyRef.current = [];
    setCanUndo(false);
    setCrystalsTotal(totalG);
    setCrystalsLeft(totalG);
    playerRef.current = {
      r: pr,
      c: pc,
      tr: pr,
      tc: pc,
      x: OX + pc * CELL + CELL / 2,
      y: OY + pr * CELL + CELL / 2,
      sliding: false,
    };
    const baseMoves = Math.max(
      template.optimalSlides + 7,
      Math.round((template.optimalSlides + 12) / Math.sqrt(diffRef.current.speedScale))
    );
    const m =
      preserveMoves !== undefined ? Math.max(template.optimalSlides + 3, preserveMoves) : baseMoves;
    movesRef.current = m;
    setMovesLeft(m);
    levelRef.current = lvl;
    setLevel(lvl);
  }, [OX, OY]);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    const won = levelRef.current >= 3 || scoreRef.current >= 280;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(
      recordGameSession({
        gameId,
        score: scoreRef.current,
        won,
        durationSeconds: elapsedRef.current,
        metrics: {
          nativeScoreLabel: `Lvl ${levelRef.current}`,
          nativeScoreValue: levelRef.current,
        },
      })
    );
  }, [gameId, recordGameSession]);

  const slideDir = useCallback((dr: number, dc: number) => {
    if (stateRef.current !== 'PLAYING' || playerRef.current.sliding) return;
    const p = playerRef.current;
    let nr = p.r;
    let nc = p.c;
    const g = gridRef.current;
    let remainingGems = countGems(g);
    while (g[nr + dr]?.[nc + dc] && g[nr + dr][nc + dc] !== '#') {
      nr += dr;
      nc += dc;
      if (g[nr][nc] === 'G') remainingGems = Math.max(0, remainingGems - 1);
      if (g[nr][nc] === 'E' && remainingGems === 0) break;
    }
    if (nr === p.r && nc === p.c) {
      sound.playTap();
      return;
    }
    historyRef.current.push({
      grid: g.map((row) => [...row]),
      r: p.r,
      c: p.c,
      moves: movesRef.current,
      score: scoreRef.current,
    });
    setCanUndo(true);
    p.tr = nr;
    p.tc = nc;
    p.sliding = true;
    movesRef.current -= 1;
    setMovesLeft(movesRef.current);
    sound.playJump();
    haptics.move();
  }, []);

  const undoMove = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || playerRef.current.sliding) return;
    const prev = historyRef.current.pop();
    if (!prev) return;
    gridRef.current = prev.grid;
    playerRef.current = {
      r: prev.r,
      c: prev.c,
      tr: prev.r,
      tc: prev.c,
      x: OX + prev.c * CELL + CELL / 2,
      y: OY + prev.r * CELL + CELL / 2,
      sliding: false,
    };
    movesRef.current = prev.moves;
    scoreRef.current = prev.score;
    setMovesLeft(prev.moves);
    setScore(prev.score);
    setCrystalsLeft(countGems(prev.grid));
    setCanUndo(historyRef.current.length > 0);
    sound.playTap();
    haptics.tick();
  }, [OX, OY]);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    scoreRef.current = 0;
    elapsedRef.current = 0;
    particlesRef.current.clear();
    setScore(0);
    loadBoard(1);
    setGameState('PLAYING');
    sound.playTap();
  }, [loadBoard]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') { e.preventDefault(); slideDir(-1, 0); }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); slideDir(1, 0); }
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); slideDir(0, -1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); slideDir(0, 1); }
      if (e.key === 'z' || e.key === 'Z') { e.preventDefault(); undoMove(); }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, [slideDir, undoMove]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        for (const sn of snowRef.current) {
          sn.y += sn.spd * dt;
          sn.x += Math.sin(elapsedRef.current * 1.4 + sn.y * 0.04) * 12 * dt;
          if (sn.y > H + 4) { sn.y = -4; sn.x = Math.random() * W; }
          if (sn.x < 0) sn.x += W;
          if (sn.x > W) sn.x -= W;
        }
        const p = playerRef.current;
        if (p.sliding) {
          const tx = OX + p.tc * CELL + CELL / 2;
          const ty = OY + p.tr * CELL + CELL / 2;
          const dx = tx - p.x;
          const dy = ty - p.y;
          const dist = Math.hypot(dx, dy);
          const step = 420 * dt;
          const nextX = dist <= step ? tx : p.x + (dx / dist) * step;
          const nextY = dist <= step ? ty : p.y + (dy / dist) * step;
          const targetColNow = Math.max(0, Math.min(7, Math.floor((nextX - OX) / CELL)));
          const targetRowNow = Math.max(0, Math.min(7, Math.floor((nextY - OY) / CELL)));

          // Step cell-by-cell from current (p.r, p.c) toward (targetRowNow, targetColNow) so zero crystals are ever skipped
          const stepR = Math.sign(p.tr - p.r);
          const stepC = Math.sign(p.tc - p.c);
          let safety = 0;
          while ((p.r !== targetRowNow || p.c !== targetColNow) && safety < 9) {
            safety++;
            if (p.r !== targetRowNow) p.r += stepR;
            if (p.c !== targetColNow) p.c += stepC;
            if (gridRef.current[p.r]?.[p.c] === 'G') {
              gridRef.current[p.r][p.c] = '.';
              const rem = countGems(gridRef.current);
              setCrystalsLeft(rem);
              scoreRef.current += 40;
              setScore(scoreRef.current);
              sound.playScore();
              haptics.score();
              const gx = OX + p.c * CELL + CELL / 2;
              const gy = OY + p.r * CELL + CELL / 2;
              particlesRef.current.burst(gx, gy, '#67E8F9', 12, 95);
              if (rem === 0) {
                sound.playPowerUp();
                particlesRef.current.popup(
                  OX + exitRef.current.c * CELL + CELL / 2,
                  OY + exitRef.current.r * CELL - 6,
                  'EXIT OPEN!',
                  '#22D3EE'
                );
              }
            }
          }

          if (dist <= step) {
            p.x = tx;
            p.y = ty;
            p.r = p.tr;
            p.c = p.tc;
            p.sliding = false;
            if (gridRef.current[p.r]?.[p.c] === 'G') {
              gridRef.current[p.r][p.c] = '.';
              const rem = countGems(gridRef.current);
              setCrystalsLeft(rem);
              scoreRef.current += 40;
              setScore(scoreRef.current);
              sound.playScore();
              haptics.score();
            }
            const remNow = countGems(gridRef.current);
            if (p.r === exitRef.current.r && p.c === exitRef.current.c && remNow === 0) {
              scoreRef.current += 110 + movesRef.current * 14;
              setScore(scoreRef.current);
              sound.playLevelUp();
              haptics.win();
              particlesRef.current.confetti(tx, ty, 20);
              loadBoard(levelRef.current + 1);
            } else if (movesRef.current <= 0) {
              finishGame();
            }
          } else {
            p.x = nextX;
            p.y = nextY;
            if (Math.random() < 0.5) particlesRef.current.trail(p.x, p.y, '#BAE6FD', 2.4);
          }
        }
      }
      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        // Aurora Borealis + Deep Glacier Sky
        const sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#041428');
        sky.addColorStop(0.55, '#07223B');
        sky.addColorStop(1, '#041322');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, W, H);

        // Shimmering Aurora Ribbon
        const aurora = ctx.createLinearGradient(0, 0, W, 64);
        aurora.addColorStop(0, 'rgba(34, 211, 238, 0.14)');
        aurora.addColorStop(0.5, 'rgba(52, 211, 153, 0.22)');
        aurora.addColorStop(1, 'rgba(167, 139, 250, 0.14)');
        ctx.fillStyle = aurora;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        for (let ax = 0; ax <= W; ax += 20) {
          ctx.lineTo(ax, 28 + Math.sin(elapsedRef.current * 1.8 + ax * 0.03) * 10);
        }
        ctx.lineTo(W, 0);
        ctx.closePath();
        ctx.fill();

        // Hanging Icicles along cave ceiling
        ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
        for (let ix = 8; ix < W; ix += 24) {
          const hIce = 10 + ((ix * 7) % 14);
          ctx.beginPath();
          ctx.moveTo(ix, 0);
          ctx.lineTo(ix + 10, 0);
          ctx.lineTo(ix + 5, hIce);
          ctx.closePath();
          ctx.fill();
        }

        const g = gridRef.current;
        const exitUnlocked = countGems(g) === 0;
        for (let r = 0; r < 8; r++) {
          for (let col = 0; col < 8; col++) {
            const x = OX + col * CELL;
            const y = OY + r * CELL;
            const ch = g[r]?.[col] ?? '#';
            if (ch === '#') {
              ctx.fillStyle = '#0D3B56';
              ctx.beginPath();
              ctx.roundRect(x + 2, y + 2, CELL - 4, CELL - 4, 6);
              ctx.fill();
              ctx.fillStyle = 'rgba(186, 230, 253, 0.18)';
              ctx.fillRect(x + 5, y + 4, CELL - 10, 5);
              ctx.strokeStyle = '#38BDF8';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            } else {
              ctx.fillStyle = (r + col) % 2 === 0 ? 'rgba(11, 37, 58, 0.92)' : 'rgba(15, 48, 72, 0.92)';
              ctx.fillRect(x + 1, y + 1, CELL - 2, CELL - 2);
              // Subtle ice sheen diagonal
              ctx.strokeStyle = 'rgba(186, 230, 253, 0.08)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(x + 6, y + CELL - 6);
              ctx.lineTo(x + CELL - 6, y + 6);
              ctx.stroke();

              if (r === exitRef.current.r && col === exitRef.current.c) {
                if (exitUnlocked) {
                  ctx.strokeStyle = 'rgba(34, 211, 238, 0.6)';
                  ctx.lineWidth = 2;
                  ctx.beginPath();
                  ctx.arc(x + CELL / 2, y + CELL / 2, 14 + Math.sin(elapsedRef.current * 8) * 2, 0, Math.PI * 2);
                  ctx.stroke();
                  ctx.fillStyle = '#22D3EE';
                } else {
                  ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
                }
                ctx.beginPath();
                ctx.arc(x + CELL / 2, y + CELL / 2, 12, 0, Math.PI * 2);
                ctx.fill();
                ctx.strokeStyle = exitUnlocked ? '#A5F3FC' : '#F59E0B';
                ctx.lineWidth = 1.6;
                ctx.stroke();
                ctx.fillStyle = exitUnlocked ? '#061826' : '#FCD34D';
                ctx.font = 'bold 8.5px monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(exitUnlocked ? 'EXIT' : 'LOCK', x + CELL / 2, y + CELL / 2 + 0.5);
              }
              if (ch === 'G') {
                const bob = Math.sin(elapsedRef.current * 5 + r + col) * 1.5;
                ctx.fillStyle = 'rgba(103, 232, 249, 0.25)';
                ctx.beginPath();
                ctx.arc(x + CELL / 2, y + CELL / 2 + bob, 11, 0, Math.PI * 2);
                ctx.fill();
                ctx.fillStyle = '#67E8F9';
                ctx.beginPath();
                ctx.moveTo(x + CELL / 2, y + 8 + bob);
                ctx.lineTo(x + CELL - 9, y + CELL / 2 + bob);
                ctx.lineTo(x + CELL / 2, y + CELL - 8 + bob);
                ctx.lineTo(x + 9, y + CELL / 2 + bob);
                ctx.closePath();
                ctx.fill();
              }
            }
          }
        }
        const p = playerRef.current;
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFF';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
        for (const sn of snowRef.current) {
          ctx.beginPath();
          ctx.arc(sn.x, sn.y, sn.r, 0, Math.PI * 2);
          ctx.fill();
        }
        particlesRef.current.draw(ctx);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [OX, OY, finishGame, loadBoard]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      gameScoreLabel={`Lvl ${level} · ${crystalsTotal - crystalsLeft}/${crystalsTotal}`}
      won={level >= 3 || score >= 280}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 font-bold">CAVERN {level}</span>
          <span className="flex items-center gap-0.5 text-cyan-200 font-bold">
            <Gem className="w-3 h-3 text-cyan-400" />
            {crystalsTotal - crystalsLeft}/{crystalsTotal}
          </span>
          <span className="text-amber-300 font-bold">{movesLeft}M</span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-cyan-300 text-center">
          Collect all Ice Gems to unlock EXIT, then slide onto Cyan EXIT!
        </div>
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => { swipeStartRef.current = { x: e.clientX, y: e.clientY }; }}
          onPointerUp={(e) => {
            if (!swipeStartRef.current) return;
            const dx = e.clientX - swipeStartRef.current.x;
            const dy = e.clientY - swipeStartRef.current.y;
            swipeStartRef.current = null;
            if (Math.hypot(dx, dy) < 16) return;
            if (Math.abs(dx) > Math.abs(dy)) slideDir(0, dx > 0 ? 1 : -1);
            else slideDir(dy > 0 ? 1 : -1, 0);
          }}
          className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none"
        />
        <div className="flex items-center gap-2">
          <div className="grid grid-cols-3 gap-1.5 w-[166px]">
            <div />
            <button type="button" onPointerDown={(e) => { e.preventDefault(); slideDir(-1, 0); }} className="h-11 rounded-xl bg-slate-800 active:bg-cyan-600 text-white flex items-center justify-center cursor-pointer touch-none" aria-label="Slide Up"><ArrowUp className="w-5 h-5" /></button>
            <div />
            <button type="button" onPointerDown={(e) => { e.preventDefault(); slideDir(0, -1); }} className="h-11 rounded-xl bg-slate-800 active:bg-cyan-600 text-white flex items-center justify-center cursor-pointer touch-none" aria-label="Slide Left"><ArrowLeft className="w-5 h-5" /></button>
            <button type="button" onPointerDown={(e) => { e.preventDefault(); slideDir(1, 0); }} className="h-11 rounded-xl bg-slate-800 active:bg-cyan-600 text-white flex items-center justify-center cursor-pointer touch-none" aria-label="Slide Down"><ArrowDown className="w-5 h-5" /></button>
            <button type="button" onPointerDown={(e) => { e.preventDefault(); slideDir(0, 1); }} className="h-11 rounded-xl bg-slate-800 active:bg-cyan-600 text-white flex items-center justify-center cursor-pointer touch-none" aria-label="Slide Right"><ArrowRight className="w-5 h-5" /></button>
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); undoMove(); }}
              disabled={!canUndo}
              className={`min-h-[42px] px-3.5 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer touch-none ${
                canUndo ? 'bg-slate-800 hover:bg-slate-700 border border-amber-500/35 text-amber-300' : 'bg-slate-900 border border-slate-800 text-slate-600'
              }`}
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo (Z)</span>
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                if (gameState !== 'PLAYING' || playerRef.current.sliding) return;
                sound.playTap();
                loadBoard(levelRef.current, Math.max(4, movesRef.current - 1));
              }}
              className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-cyan-500/30 text-cyan-300 font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer touch-none"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// ============================================================================
// 8. JUNGLE RUN (JungleExpedition) — Canopy Dash & Vine-Swing Side-Scroller
// ============================================================================
export function JungleRunGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [distM, setDistM] = useState(0);
  const [lives, setLives] = useState(3);
  const [dashReady, setDashReady] = useState(true);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);

  const pRef = useRef({
    x: 80,
    y: 253,
    vy: 0,
    onGround: true,
    canAirJump: true,
    vineIdx: -1,
    lastVineIdx: -1,
    vineCd: 0,
    vineAng: 0,
    vineVel: 0,
    swingBoost: 0,
    dashTimer: 0,
    dashCd: 0,
    invuln: 0,
    vineCombo: 0,
    stride: 0,
    trail: [] as { x: number; y: number; alpha: number }[],
  });
  const ledgesRef = useRef<{ x: number; y: number; w: number; brambleX?: number; springX?: number }[]>([]);
  const vinesRef = useRef<{ x: number; topY: number; len: number; chasm: boolean }[]>([]);
  const idolsRef = useRef<{ x: number; y: number; got: boolean }[]>([]);
  const berriesRef = useRef<{ x: number; y: number; got: boolean }[]>([]);
  const waspsRef = useRef<{ x: number; baseY: number; y: number; phase: number; defeated?: boolean }[]>([]);
  const camXRef = useRef(0);
  const distRef = useRef(0);
  const livesRef = useRef(3);
  const scoreRef = useRef(0);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const recordedRef = useRef(false);

  const extendWorld = useCallback((rightEdge: number) => {
    while (ledgesRef.current.length === 0 || ledgesRef.current[ledgesRef.current.length - 1].x < rightEdge + 420) {
      const prev = ledgesRef.current[ledgesRef.current.length - 1];
      const count = ledgesRef.current.length;
      const isVineChasm = Boolean(prev) && count >= 2 && count % 4 === 2;
      const gap = prev
        ? isVineChasm
          ? 138 + Math.random() * 26
          : 74 + Math.random() * 32
        : 0;
      const nx = prev ? prev.x + prev.w + gap : 0;
      const nw = prev ? 136 + Math.random() * 82 : 250;
      const ny = prev ? Math.max(212, Math.min(282, prev.y + (Math.random() * 40 - 20))) : 265;
      const brambleX =
        prev && nw > 146 && Math.random() < 0.54
          ? nx + nw * (0.46 + Math.random() * 0.24)
          : undefined;
      const springX =
        prev && !brambleX && nw > 134 && count % 4 === 3
          ? nx + nw * 0.72
          : undefined;
      ledgesRef.current.push({ x: nx, y: ny, w: nw, brambleX, springX });
      if (prev) {
        const gapMidX = prev.x + prev.w + gap * 0.5;
        if (isVineChasm) {
          const swingTargetY = Math.min(prev.y, ny);
          const vLen = Math.min(182, Math.max(134, swingTargetY - 62));
          vinesRef.current.push({ x: gapMidX, topY: 16, len: vLen, chasm: true });
          idolsRef.current.push({ x: gapMidX + 26, y: Math.max(88, vLen - 18), got: false });
        } else if (count % 2 === 1) {
          idolsRef.current.push({ x: gapMidX, y: Math.min(prev.y, ny) - 42, got: false });
        }
        if (springX) {
          idolsRef.current.push({ x: springX + 26, y: ny - 86, got: false });
        }
        if (count >= 4 && count % 5 === 0) {
          berriesRef.current.push({ x: nx + nw * 0.5, y: ny - 44, got: false });
        }
        if (count >= 2 && Math.random() < 0.58) {
          waspsRef.current.push({
            x: nx + nw * 0.58,
            baseY: ny - 36,
            y: ny - 36,
            phase: Math.random() * Math.PI * 2,
          });
        }
      }
    }
  }, []);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    const won = scoreRef.current >= 260;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(
      recordGameSession({
        gameId,
        score: scoreRef.current,
        won,
        durationSeconds: elapsedRef.current,
        metrics: {
          nativeScoreLabel: `${distRef.current}m`,
          nativeScoreValue: distRef.current,
        },
      })
    );
  }, [gameId, recordGameSession]);

  const jumpOrGrab = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const p = pRef.current;

    // 1. Release cleanly from current vine with strong forward arc + air jump refresh
    if (p.vineIdx >= 0) {
      p.lastVineIdx = p.vineIdx;
      p.vineCd = 0.48;
      p.vineIdx = -1;
      p.vy = -365;
      p.swingBoost = 0.72;
      p.canAirJump = true;
      p.vineCombo += 1;
      if (p.vineCombo >= 2) {
        const bonus = p.vineCombo * 20;
        scoreRef.current += bonus;
        setScore(scoreRef.current);
        particlesRef.current.popup(p.x, p.y - 18, `VINE x${p.vineCombo} +${bonus}`, '#4ADE80');
      }
      sound.playJump();
      haptics.move();
      particlesRef.current.burst(p.x, p.y, '#4ADE80', 10, 82);
      return;
    }

    // 2. Mid-air: check nearby uncooled vine first, otherwise use double-jump!
    if (!p.onGround) {
      for (let i = 0; i < vinesRef.current.length; i++) {
        if (i === p.lastVineIdx && p.vineCd > 0) continue;
        const v = vinesRef.current[i];
        const ang = Math.sin(elapsedRef.current * 2.3 + i) * 0.32;
        const tipX = v.x + Math.sin(ang) * v.len;
        const tipY = v.topY + Math.cos(ang) * v.len;
        const midX = v.x + Math.sin(ang) * (v.len * 0.68);
        const midY = v.topY + Math.cos(ang) * (v.len * 0.68);
        if (Math.hypot(p.x - tipX, p.y - tipY) < 76 || Math.hypot(p.x - midX, p.y - midY) < 62) {
          p.vineIdx = i;
          p.vineAng = Math.max(-0.52, Math.min(0.05, ang - 0.2));
          p.vineVel = 3.0;
          p.dashTimer = 0;
          p.canAirJump = true;
          sound.playTap();
          haptics.powerUp();
          particlesRef.current.burst(tipX, tipY, '#FACC15', 9, 75);
          return;
        }
      }
      if (p.canAirJump) {
        p.canAirJump = false;
        p.vy = -345;
        p.swingBoost = Math.max(p.swingBoost, 0.25);
        sound.playJump();
        haptics.move();
        particlesRef.current.burst(p.x, p.y + 10, '#38BDF8', 8, 65);
      }
      return;
    }

    // 3. Ground jump
    p.vy = -380;
    p.onGround = false;
    p.canAirJump = true;
    p.vineCombo = 0;
    sound.playJump();
    haptics.move();
    particlesRef.current.burst(p.x, p.y + 10, '#22C55E', 7, 60);
  }, []);

  const triggerDash = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const p = pRef.current;
    if (p.dashCd > 0) return;

    if (p.vineIdx >= 0) {
      p.lastVineIdx = p.vineIdx;
      p.vineCd = 0.5;
      p.vineIdx = -1;
      p.vy = -135;
      p.canAirJump = true;
    } else if (!p.onGround) {
      p.vy = Math.min(p.vy, -40);
    }

    p.dashTimer = 0.24;
    p.dashCd = 0.72;
    p.swingBoost = Math.max(p.swingBoost, 0.35);
    setDashReady(false);
    sound.playPowerUp();
    haptics.impact();
    particlesRef.current.burst(p.x - 6, p.y, '#22D3EE', 12, 95);
    particlesRef.current.popup(p.x, p.y - 16, 'DASH!', '#38BDF8');
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    ledgesRef.current = [];
    vinesRef.current = [];
    idolsRef.current = [];
    berriesRef.current = [];
    waspsRef.current = [];
    camXRef.current = 0;
    distRef.current = 0;
    livesRef.current = 3;
    scoreRef.current = 0;
    elapsedRef.current = 0;
    pRef.current = {
      x: 80,
      y: 253,
      vy: 0,
      onGround: true,
      canAirJump: true,
      vineIdx: -1,
      lastVineIdx: -1,
      vineCd: 0,
      vineAng: 0,
      vineVel: 0,
      swingBoost: 0,
      dashTimer: 0,
      dashCd: 0,
      invuln: 0,
      vineCombo: 0,
      stride: 0,
      trail: [],
    };
    particlesRef.current.clear();
    extendWorld(0);
    setScore(0);
    setDistM(0);
    setLives(3);
    setDashReady(true);
    setGameState('PLAYING');
    sound.playTap();
  }, [extendWorld]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && !e.repeat) {
        e.preventDefault();
        jumpOrGrab();
      }
      if ((e.key === 'x' || e.key === 'X' || e.key === 'ArrowRight' || e.key === 'Shift') && !e.repeat) {
        e.preventDefault();
        triggerDash();
      }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, [triggerDash, jumpOrGrab]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        const p = pRef.current;
        if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
        if (p.vineCd > 0) p.vineCd = Math.max(0, p.vineCd - dt);
        if (p.swingBoost > 0) p.swingBoost = Math.max(0, p.swingBoost - dt);
        if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
        if (p.dashCd > 0) {
          p.dashCd = Math.max(0, p.dashCd - dt);
          if (p.dashCd === 0) setDashReady(true);
        }

        // Update cyan dash trail
        if (p.dashTimer > 0) {
          p.trail.push({ x: p.x, y: p.y, alpha: 0.72 });
        }
        for (let i = p.trail.length - 1; i >= 0; i--) {
          p.trail[i].alpha -= dt * 3.8;
          if (p.trail[i].alpha <= 0) p.trail.splice(i, 1);
        }

        const isDashing = p.dashTimer > 0;
        const runSpd =
          (156 + Math.min(84, elapsedRef.current * 2.1)) *
          diffRef.current.speedScale *
          (isDashing ? 2.35 : p.swingBoost > 0 ? 1.38 : 1);

        if (p.vineIdx >= 0) {
          const v = vinesRef.current[p.vineIdx];
          p.vineAng += p.vineVel * dt;
          p.x = v.x + Math.sin(p.vineAng) * v.len;
          p.y = v.topY + Math.cos(p.vineAng) * v.len;
          if (p.vineAng > 0.66) {
            p.lastVineIdx = p.vineIdx;
            p.vineCd = 0.48;
            p.vineIdx = -1;
            p.vy = -345;
            p.swingBoost = 0.72;
            p.canAirJump = true;
            sound.playJump();
            particlesRef.current.burst(p.x, p.y, '#4ADE80', 9, 75);
          }
        } else {
          p.x += runSpd * dt;
          if (p.onGround) p.stride += dt * (isDashing ? 24 : 15);
          const prevY = p.y;
          // Near-zero gravity glide during Dash so gaps are clean & controllable
          p.vy += (isDashing ? 110 : 870) * dt;
          p.y += p.vy * dt;
          p.onGround = false;
          if (p.vy >= 0) {
            for (const l of ledgesRef.current) {
              if (p.x + 9 > l.x && p.x - 9 < l.x + l.w && prevY + 12 <= l.y + 8 && p.y + 12 >= l.y) {
                if (l.springX && Math.abs(p.x - l.springX) < 16) {
                  p.y = l.y - 14;
                  p.vy = -445;
                  p.onGround = false;
                  p.canAirJump = true;
                  sound.playPowerUp();
                  haptics.powerUp();
                  particlesRef.current.burst(l.springX, l.y - 6, '#34D399', 12, 95);
                  particlesRef.current.popup(l.springX, l.y - 20, 'BOUNCE!', '#6EE7B7');
                } else {
                  p.y = l.y - 12;
                  p.vy = 0;
                  p.onGround = true;
                  p.canAirJump = true;
                  p.vineCombo = 0;
                  if (l.brambleX && !isDashing && p.invuln <= 0 && Math.abs(p.x - l.brambleX) < 12) {
                    livesRef.current -= 1;
                    setLives(livesRef.current);
                    p.invuln = 1.25;
                    p.vy = -245;
                    sound.playError();
                    haptics.error();
                    particlesRef.current.burst(p.x, p.y, '#FB7185', 14, 95);
                    if (livesRef.current <= 0) finishGame();
                  }
                }
              }
            }
          }
        }

        // Canopy Wasps: stomp from above OR smash right through them with Dash!
        for (const w of waspsRef.current) {
          if (w.defeated) continue;
          w.phase += dt * 3.1 * diffRef.current.speedScale;
          w.y = w.baseY + Math.sin(w.phase) * 20;
          if (Math.abs(p.x - w.x) < 18 && Math.abs(p.y - w.y) < 17) {
            if (isDashing) {
              w.defeated = true;
              scoreRef.current += 50;
              sound.playBreak();
              haptics.score();
              particlesRef.current.burst(w.x, w.y, '#22D3EE', 16, 115);
              particlesRef.current.popup(w.x, w.y - 12, 'DASH SMASH +50', '#38BDF8');
            } else if (p.vy > 18 && p.y < w.y - 2) {
              w.defeated = true;
              p.vy = -285;
              p.canAirJump = true;
              scoreRef.current += 35;
              sound.playBreak();
              haptics.score();
              particlesRef.current.burst(w.x, w.y, '#FACC15', 14, 105);
              particlesRef.current.popup(w.x, w.y - 12, 'STOMP +35', '#FDE047');
            } else if (p.invuln <= 0) {
              livesRef.current -= 1;
              setLives(livesRef.current);
              p.invuln = 1.2;
              p.vy = -210;
              sound.playError();
              haptics.error();
              particlesRef.current.burst(w.x, w.y, '#FACC15', 12, 95);
              if (livesRef.current <= 0) finishGame();
            }
          }
        }

        camXRef.current = p.x - 90;
        extendWorld(camXRef.current + W);
        const curDist = Math.max(0, Math.floor((p.x - 80) / 10));
        if (curDist > distRef.current) {
          scoreRef.current += curDist - distRef.current;
          distRef.current = curDist;
          setDistM(curDist);
        }
        for (const id of idolsRef.current) {
          if (!id.got && Math.hypot(p.x - id.x, p.y - id.y) < 26) {
            id.got = true;
            scoreRef.current += 45;
            sound.playScore();
            haptics.score();
            particlesRef.current.burst(id.x, id.y, '#FACC15', 14, 100);
            particlesRef.current.popup(id.x, id.y - 10, '+45 IDOL', '#FDE047');
          }
        }
        for (const br of berriesRef.current) {
          if (!br.got && Math.hypot(p.x - br.x, p.y - br.y) < 23) {
            br.got = true;
            if (livesRef.current < 3) {
              livesRef.current += 1;
              setLives(livesRef.current);
              particlesRef.current.popup(br.x, br.y - 10, '+1 HEART!', '#FDA4AF');
            } else {
              scoreRef.current += 60;
              particlesRef.current.popup(br.x, br.y - 10, '+60 BERRY', '#FDA4AF');
            }
            sound.playPowerUp();
            haptics.powerUp();
            particlesRef.current.burst(br.x, br.y, '#FB7185', 12, 85);
          }
        }
        setScore(scoreRef.current);
        if (p.y > H + 15) {
          if (livesRef.current > 1) {
            livesRef.current -= 1;
            setLives(livesRef.current);
            const safeLedge =
              ledgesRef.current.find((l) => l.x + l.w > p.x + 18) ??
              ledgesRef.current[ledgesRef.current.length - 1];
            let safeX = safeLedge ? safeLedge.x + Math.min(safeLedge.w * 0.25, 36) : p.x;
            if (safeLedge?.brambleX && Math.abs(safeX - safeLedge.brambleX) < 28) {
              safeX = Math.max(safeLedge.x + 18, safeLedge.brambleX - 30);
            }
            p.x = safeX;
            p.y = safeLedge ? safeLedge.y - 14 : 210;
            p.vy = 0;
            p.vineIdx = -1;
            p.lastVineIdx = -1;
            p.onGround = Boolean(safeLedge);
            p.canAirJump = true;
            p.dashCd = 0;
            p.invuln = 1.5;
            setDashReady(true);
            sound.playBreak();
            haptics.impact();
            particlesRef.current.popup(p.x, p.y - 16, 'RESCUE!', '#FACC15');
          } else {
            livesRef.current = 0;
            setLives(0);
            finishGame();
          }
        }
      }

      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, '#042416');
        bgGrad.addColorStop(0.55, '#0A3B24');
        bgGrad.addColorStop(1, '#041C11');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Diagonal golden sunbeams filtering through canopy
        ctx.fillStyle = 'rgba(253, 224, 71, 0.07)';
        for (let i = 0; i < 4; i++) {
          const sx = ((i * 115 - camXRef.current * 0.14) % (W + 120)) - 20;
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx + 34, 0);
          ctx.lineTo(sx + 92, H);
          ctx.lineTo(sx + 48, H);
          ctx.closePath();
          ctx.fill();
        }

        // Distant Mayan step pyramids & jungle canopy trunks parallax
        for (let i = 0; i < 3; i++) {
          const mx = ((i * 175 - camXRef.current * 0.18) % (W + 180)) - 50;
          ctx.fillStyle = 'rgba(13, 56, 36, 0.72)';
          ctx.beginPath();
          ctx.moveTo(mx, 285);
          ctx.lineTo(mx + 14, 210);
          ctx.lineTo(mx + 22, 210);
          ctx.lineTo(mx + 28, 178);
          ctx.lineTo(mx + 56, 178);
          ctx.lineTo(mx + 62, 210);
          ctx.lineTo(mx + 70, 210);
          ctx.lineTo(mx + 84, 285);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(2, 44, 34, 0.8)';
          ctx.fillRect(mx + 36, 160, 12, 18);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
          ctx.fillRect(mx + 40, 166, 4, 8);
        }
        ctx.fillStyle = 'rgba(16, 72, 40, 0.45)';
        for (let i = 0; i < 6; i++) {
          const tx = ((i * 86 - camXRef.current * 0.28) % (W + 90)) - 30;
          ctx.fillRect(tx, 0, 18, H);
          ctx.fillStyle = 'rgba(22, 101, 52, 0.35)';
          ctx.fillRect(tx + 14, 0, 5, H);
          ctx.fillStyle = 'rgba(16, 72, 40, 0.45)';
        }

        // Ambient floating fireflies
        for (let i = 0; i < 14; i++) {
          const fx = ((i * 53 - camXRef.current * 0.35 + Math.sin(elapsedRef.current * 1.4 + i) * 14) % (W + 20) + W + 20) % (W + 20) - 10;
          const fy = 48 + ((i * 37) % 240) + Math.cos(elapsedRef.current * 2.1 + i) * 8;
          ctx.fillStyle = `rgba(253, 224, 71, ${0.35 + Math.sin(elapsedRef.current * 5 + i) * 0.25})`;
          ctx.beginPath();
          ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Layered canopy top foliage
        ctx.fillStyle = '#064E3B';
        for (let cx = 0; cx <= W + 24; cx += 26) {
          ctx.beginPath();
          ctx.arc(cx, 10, 22, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#047857';
        for (let cx = 12; cx <= W + 24; cx += 34) {
          ctx.beginPath();
          ctx.arc(cx, 4, 15, 0, Math.PI * 2);
          ctx.fill();
        }

        // Jungle canyon river rapids flowing at bottom between grounded cliffs
        const riverGrad = ctx.createLinearGradient(0, H - 34, 0, H);
        riverGrad.addColorStop(0, '#0E7490');
        riverGrad.addColorStop(0.5, '#0369A1');
        riverGrad.addColorStop(1, '#082F49');
        ctx.fillStyle = riverGrad;
        ctx.fillRect(0, H - 34, W, 34);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) {
          const rx = ((i * 78 - camXRef.current * 0.85 - elapsedRef.current * 28) % (W + 80) + W + 80) % (W + 80) - 30;
          const ry = H - 24 + (i % 3) * 8;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx + 26, ry);
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(-camXRef.current, 0);

        // Solid Grounded Jungle Cliffs & Temple Plateaus extending to canyon floor
        for (const l of ledgesRef.current) {
          if (l.x + l.w < camXRef.current - 20 || l.x > camXRef.current + W + 20) continue;
          const cliffH = H - l.y + 4;
          const cliffGrad = ctx.createLinearGradient(l.x, l.y, l.x, H);
          cliffGrad.addColorStop(0, '#57534E');
          cliffGrad.addColorStop(0.22, '#44403C');
          cliffGrad.addColorStop(0.65, '#292524');
          cliffGrad.addColorStop(1, '#1C1917');
          ctx.fillStyle = cliffGrad;
          ctx.beginPath();
          ctx.roundRect(l.x, l.y, l.w, cliffH, [6, 6, 0, 0]);
          ctx.fill();

          // Rock cliff shading & carved Mayan masonry lines
          ctx.fillStyle = 'rgba(12, 10, 9, 0.35)';
          ctx.fillRect(l.x + l.w - 10, l.y + 8, 10, cliffH - 8);
          ctx.strokeStyle = 'rgba(168, 162, 158, 0.2)';
          ctx.lineWidth = 1;
          for (let ry = l.y + 22; ry < H; ry += 24) {
            ctx.beginPath();
            ctx.moveTo(l.x + 3, ry);
            ctx.lineTo(l.x + l.w - 3, ry);
            ctx.stroke();
          }
          for (let bx = l.x + 26; bx < l.x + l.w - 10; bx += 28) {
            ctx.beginPath();
            ctx.moveTo(bx, l.y + 7);
            ctx.lineTo(bx, Math.min(H, l.y + 52));
            ctx.stroke();
          }

          // Lush mossy grass turf on plateau top
          ctx.fillStyle = '#15803D';
          ctx.beginPath();
          ctx.roundRect(l.x - 1, l.y, l.w + 2, 9, [6, 6, 2, 2]);
          ctx.fill();
          ctx.fillStyle = '#4ADE80';
          ctx.fillRect(l.x + 4, l.y + 1, l.w - 8, 2.5);

          if (l.brambleX) {
            ctx.fillStyle = '#9F1239';
            ctx.strokeStyle = '#FB7185';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(l.brambleX - 11, l.y);
            ctx.lineTo(l.brambleX - 6, l.y - 13);
            ctx.lineTo(l.brambleX - 1, l.y - 3);
            ctx.lineTo(l.brambleX + 4, l.y - 14);
            ctx.lineTo(l.brambleX + 10, l.y - 2);
            ctx.lineTo(l.brambleX + 13, l.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
          if (l.springX) {
            ctx.fillStyle = '#E2E8F0';
            ctx.fillRect(l.springX - 3, l.y - 7, 6, 7);
            ctx.fillStyle = '#10B981';
            ctx.strokeStyle = '#6EE7B7';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.ellipse(l.springX, l.y - 8, 12, 5.5, 0, Math.PI, Math.PI * 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }

        // Leafy Jungle Liana Vines
        const p = pRef.current;
        for (let i = 0; i < vinesRef.current.length; i++) {
          const v = vinesRef.current[i];
          if (v.x < camXRef.current - 50 || v.x > camXRef.current + W + 50) continue;
          const ang = p.vineIdx === i ? p.vineAng : Math.sin(elapsedRef.current * 2.3 + i) * 0.32;
          const tx = v.x + Math.sin(ang) * v.len;
          const ty = v.topY + Math.cos(ang) * v.len;
          const cooled = !(i === p.lastVineIdx && p.vineCd > 0);
          const reachable = cooled && !p.onGround && p.vineIdx < 0 && Math.hypot(p.x - tx, p.y - ty) < 82;

          ctx.strokeStyle = '#166534';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(v.x, v.topY);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.strokeStyle = '#4ADE80';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(v.x, v.topY);
          ctx.lineTo(tx, ty);
          ctx.stroke();

          for (let f = 0.25; f <= 0.82; f += 0.28) {
            const lx = v.x + (tx - v.x) * f;
            const ly = v.topY + (ty - v.topY) * f;
            const side = Math.round(f * 10) % 2 === 0 ? 1 : -1;
            ctx.fillStyle = '#22C55E';
            ctx.beginPath();
            ctx.ellipse(lx + side * 5, ly, 5, 2.5, side * 0.5, 0, Math.PI * 2);
            ctx.fill();
          }

          if (reachable) {
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(tx, ty, 14 + Math.sin(elapsedRef.current * 14) * 3, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#B45309';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(tx, ty, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Golden Mayan Sun Mask Idols
        for (const id of idolsRef.current) {
          if (id.got) continue;
          const bob = Math.sin(elapsedRef.current * 4.5 + id.x * 0.04) * 2.5;
          ctx.save();
          ctx.translate(id.x, id.y + bob);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#F59E0B';
          for (let r = 0; r < 6; r++) {
            const ra = (r / 6) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ra) * 6, Math.sin(ra) * 6);
            ctx.lineTo(Math.cos(ra - 0.25) * 11, Math.sin(ra - 0.25) * 11);
            ctx.lineTo(Math.cos(ra + 0.25) * 11, Math.sin(ra + 0.25) * 11);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#92400E';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(-6.5, -7.5, 13, 15, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#78350F';
          ctx.fillRect(-4, -3, 2.5, 2.5);
          ctx.fillRect(1.5, -3, 2.5, 2.5);
          ctx.fillRect(-3.5, 2.5, 7, 2);
          ctx.restore();
        }

        // Rare Heart Berries
        for (const br of berriesRef.current) {
          if (br.got) continue;
          const bob = Math.sin(elapsedRef.current * 5 + br.x) * 2;
          ctx.save();
          ctx.translate(br.x, br.y + bob);
          ctx.fillStyle = '#FB7185';
          ctx.strokeStyle = '#FFF1F2';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 1, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#4ADE80';
          ctx.beginPath();
          ctx.ellipse(0, -6, 5, 2.2, 0.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Striped Jungle Hornets/Wasps
        for (const w of waspsRef.current) {
          if (w.defeated || w.x < camXRef.current - 30 || w.x > camXRef.current + W + 30) continue;
          ctx.save();
          ctx.translate(w.x, w.y);
          const wingY = Math.sin(elapsedRef.current * 28 + w.phase) * 3.5;
          ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
          ctx.beginPath();
          ctx.ellipse(2, -7 + wingY * 0.5, 7, 3.2, -0.35, 0, Math.PI * 2);
          ctx.ellipse(-2, -6 - wingY * 0.4, 5.5, 2.6, 0.25, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.moveTo(10, 0); ctx.lineTo(16, 2); ctx.lineTo(10, 3.5); ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.ellipse(2, 0, 10, 6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#111827';
          ctx.fillRect(-2, -5.5, 3, 11);
          ctx.fillRect(4, -5, 2.5, 10);
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.arc(-8, -1, 4.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#F43F5E';
          ctx.beginPath();
          ctx.arc(-9.5, -2, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Dash Afterimage Trail
        for (const tr of p.trail) {
          ctx.fillStyle = `rgba(34, 211, 238, ${Math.max(0, tr.alpha * 0.5)})`;
          ctx.beginPath();
          ctx.ellipse(tr.x, tr.y, 12, 10, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Articulated Jungle Explorer Hero
        if (p.invuln <= 0 || p.dashTimer > 0 || Math.floor(elapsedRef.current * 14) % 2 === 0) {
          const isDashing = p.dashTimer > 0;
          ctx.save();
          ctx.translate(p.x, p.y);
          if (isDashing) ctx.rotate(0.22);
          const legSwing = p.onGround ? Math.sin(p.stride) * 5.5 : 3.5;

          if (isDashing) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, -1, 18, -Math.PI * 0.45, Math.PI * 0.45);
            ctx.stroke();
          }

          // Fluttering explorer scarf
          ctx.fillStyle = '#F43F5E';
          ctx.beginPath();
          ctx.moveTo(-2, -3);
          ctx.lineTo(isDashing ? -20 : -14, -5 + Math.sin(elapsedRef.current * 14) * 2.5);
          ctx.lineTo(isDashing ? -17 : -12, 1 + Math.sin(elapsedRef.current * 14) * 2);
          ctx.closePath();
          ctx.fill();
          // Legs & boots
          ctx.strokeStyle = '#1E293B';
          ctx.lineWidth = 3.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-2, 4); ctx.lineTo(-2 - legSwing, 12);
          ctx.moveTo(2, 4); ctx.lineTo(2 + legSwing, 12);
          ctx.stroke();
          // Torso & Khaki Explorer Vest
          ctx.fillStyle = isDashing ? '#06B6D4' : '#0284C7';
          ctx.beginPath();
          ctx.roundRect(-5.5, -5, 11, 11, 3);
          ctx.fill();
          ctx.fillStyle = '#D97706';
          ctx.fillRect(-5.5, -4, 4, 9);
          ctx.fillRect(1.5, -4, 4, 9);
          // Reaching arms when swinging on vine or dashing forward
          ctx.strokeStyle = '#FDBA74';
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          if (p.vineIdx >= 0) {
            ctx.moveTo(0, -3); ctx.lineTo(3, -15);
          } else if (isDashing) {
            ctx.moveTo(2, -1); ctx.lineTo(11, -3);
          } else {
            ctx.moveTo(2, -1); ctx.lineTo(7 - legSwing * 0.4, 4);
          }
          ctx.stroke();
          // Explorer Head & Wide-Brimmed Fedora Hat
          ctx.fillStyle = '#FED7AA';
          ctx.beginPath();
          ctx.arc(0.5, -9, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(2.5, -10, 1.8, 1.8);
          ctx.fillStyle = '#92400E';
          ctx.fillRect(-9, -13.5, 19, 3.2);
          ctx.beginPath();
          ctx.roundRect(-5.5, -19, 12, 6, 2);
          ctx.fill();
          ctx.fillStyle = '#78350F';
          ctx.fillRect(-5.5, -14.8, 12, 1.5);
          ctx.restore();
        }
        particlesRef.current.draw(ctx);
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [extendWorld, finishGame]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      gameScoreLabel={`${distM}m`}
      won={score >= 260}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-mono font-bold text-emerald-300">{distM}m</span>
          <span
            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
              dashReady ? 'bg-cyan-500/20 text-cyan-300' : 'bg-slate-800 text-slate-400'
            }`}
          >
            {dashReady ? 'DASH READY' : 'CHARGING'}
          </span>
          <span className="flex items-center gap-0.5">
            {[0, 1, 2].map((i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < lives ? 'text-rose-500 fill-rose-500' : 'text-slate-700'}`} />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-emerald-300 text-center">
          Double-Jump, Swing Chasm Vines &amp; Dash (X) through wasps &amp; gaps!
        </div>
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => { e.preventDefault(); jumpOrGrab(); }}
          className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none cursor-pointer"
        />
        <div className="w-full max-w-[340px] grid grid-cols-2 gap-2">
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); jumpOrGrab(); }}
            className="min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer touch-none"
          >
            <Zap className="w-4 h-4" />
            Jump / Vine (Z)
          </button>
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); triggerDash(); }}
            className={`min-h-[46px] rounded-xl active:scale-[0.98] text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-md cursor-pointer touch-none transition-colors ${
              dashReady
                ? 'bg-cyan-600 hover:bg-cyan-500'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            <Zap className="w-4 h-4" />
            {dashReady ? 'Dash Burst (X)' : 'Recharging...'}
          </button>
        </div>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 9. CYBER VAULT — Level-Scaled 5x5 & 6x6 Laser Logic Security Puzzle (10 Verified Levels)
// ============================================================================
// Cell codes:
// '.' = empty, '#' = firewall wall, 'C' = vault core
// '/' | '\\' = 2-state rotatable mirror
// '[' | ']' = locked fixed '/' | '\\' mirror (cannot rotate)
// '*' = beam splitter (forks perpendicular left & right)
// 'p' | 'q' | 'o' = 3-state phase prism ('/' -> '\\' -> open pass-through)
// '1' | '2' = paired quantum teleport portals (beam preserves direction)
type VaultCell = '.' | '#' | 'C' | '/' | '\\' | '[' | ']' | '*' | 'p' | 'q' | 'o' | '1' | '2';

interface VaultPuzzle {
  title: string;
  hint: string;
  size: number;
  emitterRow: number;
  par: number;
  rows: string[];
}

const VAULT_PUZZLES: VaultPuzzle[] = [
  {
    title: 'CIRCUIT GATE',
    hint: 'Locked [ ] mirrors cannot rotate — route around the firewall.',
    size: 5,
    emitterRow: 2,
    par: 5,
    rows: ['.[/.#', '../C/', '.\\C.\\', './#..', '#/...'],
  },
  {
    title: 'FIREWALL SNAKE',
    hint: 'Trace backward from the farthest core to unwind locked relays.',
    size: 5,
    emitterRow: 0,
    par: 7,
    rows: ['./.[.', ']C..C', '#C\\.\\', '././.', '#./\\#'],
  },
  {
    title: 'BEAM SPLITTER',
    hint: 'Splitter * forks your beam 90° both ways — feed every branch!',
    size: 5,
    emitterRow: 1,
    par: 4,
    rows: ['.\\/.#', '..\\..', '#C//C', '[*..\\', 'C#...'],
  },
  {
    title: 'PHASE PRISM',
    hint: '3-State Prisms cycle /, \\, and ○ (pass-through) to cross beams!',
    size: 5,
    emitterRow: 3,
    par: 9,
    rows: ['\\./..', 'C.C.#', '/..o.', '.pqC[', './##.'],
  },
  {
    title: 'QUANTUM TUNNEL',
    hint: 'Portals (P1↔P1) warp the laser past walls keeping its direction.',
    size: 5,
    emitterRow: 3,
    par: 7,
    rows: ['#.\\C/', '/\\/.1', '1.CC.', '..[#.', '/q.#.'],
  },
  {
    title: 'NEXUS MATRIX',
    hint: '6×6 Nexus combining Splitter *, Locked Mirrors, and Phase Prisms.',
    size: 6,
    emitterRow: 3,
    par: 10,
    rows: ['#/#..[', '.q*Cp]', '\\q....', '.../#C', '..C..#', 'C./\\..'],
  },
  {
    title: 'DUAL CASCADE',
    hint: 'Chain two Splitters (*) without getting trapped by dead-end walls.',
    size: 6,
    emitterRow: 4,
    par: 9,
    rows: [']C\\/..', '../..o', '#C#C.C', '..[\\.\\', './.*##', './*...'],
  },
  {
    title: 'WARP PRISM',
    hint: 'Align Portal (P1↔P1) exits with 3-state Phase Prisms and locks.',
    size: 6,
    emitterRow: 0,
    par: 8,
    rows: ['.C/#..', '.#p..#', '..C..#', '..C[./', '\\11\\..', '/\\]o.C'],
  },
  {
    title: 'TWIN PORTALS',
    hint: 'Dual Quantum Portals (P1 & P2) plus Splitter * — watch portal polarity!',
    size: 6,
    emitterRow: 5,
    par: 7,
    rows: ['C.#\\.o', '*..1#C', '.1../.', ']q/C.[', '/.22C#', '....\\/'],
  },
  {
    title: 'OMEGA CORE',
    hint: 'Master Vault: 5 Cores, Twin Portals, Splitter *, and Phase Prisms!',
    size: 6,
    emitterRow: 2,
    par: 10,
    rows: ['21C./.', '/q*.\\o', '....2.', '#C//#C', '[]C.#.', '..C1.\\'],
  },
];

type BeamDir = 0 | 1 | 2 | 3; // 0:R, 1:D, 2:L, 3:U
const V_DR = [0, 1, 0, -1];
const V_DC = [1, 0, -1, 0];

interface BeamSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function traceVaultBeam(emitterRow: number, grid: VaultCell[][]) {
  const size = grid.length || 5;
  const cellSpan = 100 / size;
  const center = (r: number, c: number) => ({
    x: c * cellSpan + cellSpan / 2,
    y: r * cellSpan + cellSpan / 2,
  });

  const portals: Record<string, [number, number][]> = {};
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const ch = grid[r]?.[c];
      if (ch === '1' || ch === '2') {
        if (!portals[ch]) portals[ch] = [];
        portals[ch].push([r, c]);
      }
    }
  }

  const litCells = new Set<string>();
  const litCores = new Set<string>();
  const visited = new Set<string>();
  const segments: BeamSegment[] = [];

  // Entry segment from left emitter edge into (emitterRow, 0) center
  const entry = center(emitterRow, 0);
  segments.push({ x1: 0, y1: entry.y, x2: entry.x, y2: entry.y });

  const queue: [number, number, BeamDir][] = [[emitterRow, 0, 0]];
  while (queue.length > 0) {
    let [r, c, d] = queue.shift()!;
    for (let step = 0; step < 84; step++) {
      const key = `${r},${c},${d}`;
      if (visited.has(key)) break;
      visited.add(key);
      litCells.add(`${r},${c}`);

      const cell = grid[r]?.[c];
      if (!cell || cell === '#') break;
      if (cell === 'C') litCores.add(`${r},${c}`);

      const curPt = center(r, c);

      if (cell === '1' || cell === '2') {
        const pair = portals[cell];
        if (pair && pair.length === 2) {
          const dest = pair[0][0] === r && pair[0][1] === c ? pair[1] : pair[0];
          const nr = dest[0] + V_DR[d];
          const nc = dest[1] + V_DC[d];
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            const destPt = center(dest[0], dest[1]);
            const nextPt = center(nr, nc);
            segments.push({ x1: destPt.x, y1: destPt.y, x2: nextPt.x, y2: nextPt.y });
            queue.push([nr, nc, d]);
          }
          break;
        }
      }

      if (cell === '*') {
        const d1 = ((d + 1) % 4) as BeamDir;
        const d2 = ((d + 3) % 4) as BeamDir;
        for (const nd of [d1, d2]) {
          const nr = r + V_DR[nd];
          const nc = c + V_DC[nd];
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            const nextPt = center(nr, nc);
            segments.push({ x1: curPt.x, y1: curPt.y, x2: nextPt.x, y2: nextPt.y });
            queue.push([nr, nc, nd]);
          }
        }
        break;
      }

      if (cell === '/' || cell === '[' || cell === 'p') {
        d = ([3, 2, 1, 0] as BeamDir[])[d];
      } else if (cell === '\\' || cell === ']' || cell === 'q') {
        d = ([1, 0, 3, 2] as BeamDir[])[d];
      }

      const nr = r + V_DR[d];
      const nc = c + V_DC[d];
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) {
        // Exit edge stub
        segments.push({
          x1: curPt.x,
          y1: curPt.y,
          x2: curPt.x + V_DC[d] * (cellSpan * 0.48),
          y2: curPt.y + V_DR[d] * (cellSpan * 0.48),
        });
        break;
      }
      const nextPt = center(nr, nc);
      segments.push({ x1: curPt.x, y1: curPt.y, x2: nextPt.x, y2: nextPt.y });
      r = nr;
      c = nc;
    }
  }

  return { litCells, litCores, segments };
}

function isRotatableVaultCell(cell: VaultCell): boolean {
  return cell === '/' || cell === '\\' || cell === 'p' || cell === 'q' || cell === 'o';
}

function nextVaultCellState(cell: VaultCell): VaultCell {
  if (cell === '/') return '\\';
  if (cell === '\\') return '/';
  if (cell === 'p') return 'q';
  if (cell === 'q') return 'o';
  if (cell === 'o') return 'p';
  return cell;
}

// Base-3 pack up to 10 rotatable cells into x2 (< 59049 <= 100000 Firestore bound)
function encodeVaultMask(grid: VaultCell[][]): number {
  let code = 0;
  let mul = 1;
  let count = 0;
  for (let r = 0; r < grid.length; r++) {
    for (let c = 0; c < grid[r].length; c++) {
      const cell = grid[r][c];
      if (!isRotatableVaultCell(cell)) continue;
      if (count >= 10) break;
      const digit = cell === '\\' || cell === 'q' ? 1 : cell === 'o' ? 2 : 0;
      code += digit * mul;
      mul *= 3;
      count++;
    }
  }
  return code;
}

function decodeVaultGrid(lvl: number, mask: number): { emitterRow: number; size: number; grid: VaultCell[][] } {
  const puz = VAULT_PUZZLES[(Math.max(1, lvl) - 1) % VAULT_PUZZLES.length];
  let rem = Math.max(0, Math.floor(mask));
  const grid = puz.rows.map((row) =>
    row.split('').map((raw) => {
      const cell = raw as VaultCell;
      if (!isRotatableVaultCell(cell)) return cell;
      const digit = rem % 3;
      rem = Math.floor(rem / 3);
      if (cell === '/' || cell === '\\') {
        return digit === 1 ? '\\' : '/';
      }
      return digit === 2 ? 'o' : digit === 1 ? 'q' : 'p';
    })
  );
  return { emitterRow: puz.emitterRow, size: puz.size, grid };
}

export function CyberVaultGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [vaultIdx, setVaultIdx] = useState(1);
  const [moves, setMoves] = useState(0);
  const [parBonusNote, setParBonusNote] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(75);
  const [grid, setGrid] = useState<VaultCell[][]>([]);
  const [emitterRow, setEmitterRow] = useState(VAULT_PUZZLES[0].emitterRow);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const scoreRef = useRef(0);
  const vaultRef = useRef(1);
  const movesRef = useRef(0);
  const elapsedRef = useRef(0);
  const recordedRef = useRef(false);

  const loadVault = useCallback((lvl: number) => {
    const puz = VAULT_PUZZLES[(lvl - 1) % VAULT_PUZZLES.length];
    const cloned = puz.rows.map((row) => row.split('') as VaultCell[]);
    const total = cloned.flat().filter((x) => x === 'C').length;
    const initTrace = traceVaultBeam(puz.emitterRow, cloned);
    setEmitterRow(puz.emitterRow);
    setGrid(cloned);
    vaultRef.current = lvl;
    setVaultIdx(lvl);
    movesRef.current = 0;
    setMoves(0);
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: initTrace.litCores.size,
          y: total,
          s: lvl,
          x2: encodeVaultMask(cloned),
          p: 1,
          t: scoreRef.current,
        },
        true
      );
    }
  }, [reportLobbyLive]);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: 0, y: 0, s: vaultRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : vaultRef.current >= 4 || scoreRef.current >= 420;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(recordGameSession({ gameId, score: scoreRef.current, won, durationSeconds: elapsedRef.current }));
  }, [gameId, recordGameSession, reportLobbyLive]);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    setParBonusNote(null);
    scoreRef.current = 0;
    elapsedRef.current = 0;
    setScore(0);
    setTimeLeft(Math.round(75 / diffRef.current.speedScale));
    loadVault(1);
    setGameState('PLAYING');
    sound.playTap();
  }, [loadVault]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const t = setInterval(() => {
      elapsedRef.current += 1;
      setTimeLeft((prev) => {
        if (prev <= 1) {
          finishGame();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [finishGame, gameState]);

  const curPuzzle = VAULT_PUZZLES[(vaultIdx - 1) % VAULT_PUZZLES.length];
  const activeGrid = grid.length ? grid : (curPuzzle.rows.map((r) => r.split('')) as VaultCell[][]);
  const gridSize = activeGrid.length || curPuzzle.size;
  const { litCells, litCores, segments } = traceVaultBeam(emitterRow, activeGrid);
  const totalCores = activeGrid.flat().filter((x) => x === 'C').length;

  const toggleMirror = (r: number, c: number) => {
    if (gameState !== 'PLAYING') return;
    const cell = grid[r]?.[c];
    if (!cell || !isRotatableVaultCell(cell)) return;
    const next = grid.map((row) => [...row]);
    next[r][c] = nextVaultCellState(cell);
    movesRef.current += 1;
    setMoves(movesRef.current);
    sound.playTap();
    haptics.move();
    const check = traceVaultBeam(emitterRow, next);
    const total = next.flat().filter((x) => x === 'C').length;
    setGrid(next);
    const solved = total > 0 && check.litCores.size >= total;
    if (solved) {
      const cleanPar = movesRef.current <= curPuzzle.par;
      const pts = 160 + vaultRef.current * 45 + (cleanPar ? 65 : 0);
      scoreRef.current += pts;
      setScore(scoreRef.current);
      setTimeLeft((t) => Math.min(95, t + 18));
      setParBonusNote(cleanPar ? `CLEAN PAR! +${pts} PTS (+18s)` : `VAULT CRACKED! +${pts} PTS (+18s)`);
      sound.playLevelUp();
      haptics.win();
      setTimeout(() => {
        setParBonusNote(null);
        if (stateRef.current === 'PLAYING') loadVault(vaultRef.current + 1);
      }, 420);
    }
    if (lobbyMatch) {
      reportLobbyLive(
        {
          x: check.litCores.size,
          y: total,
          s: vaultRef.current,
          x2: encodeVaultMask(next),
          p: 1,
          t: scoreRef.current,
        },
        true
      );
    }
  };

  const oppLive = lobbyMatch?.opponentLive ?? null;
  const rivalColors = lobbyMatch ? getLobbyRivalColors(lobbyMatch.role) : null;
  const rivalVaultLvl = Math.max(1, oppLive?.s ?? 1);
  const rivalDecoded = lobbyMatch ? decodeVaultGrid(rivalVaultLvl, oppLive?.x2 ?? 0) : null;
  const rivalTrace = rivalDecoded ? traceVaultBeam(rivalDecoded.emitterRow, rivalDecoded.grid) : null;

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : vaultIdx >= 4 || score >= 420}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-1.5 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-md bg-blue-500/20 text-sky-300 font-bold">
            V{vaultIdx}/10
          </span>
          <span className="text-emerald-300 font-bold">{litCores.size}/{totalCores}</span>
          <span className="text-slate-300 font-bold">M:{moves}/{curPuzzle.par}</span>
          <span className="text-amber-300 font-bold">{timeLeft}s</span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none">
        {lobbyMatch && rivalColors && rivalDecoded && rivalTrace && (
          <div className="w-full max-w-[330px] px-2.5 py-2 rounded-xl bg-slate-900/95 border border-slate-700/80 flex items-center justify-between gap-2.5">
            <div className="flex flex-col min-w-0 flex-1 gap-1">
              <div className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: rivalColors.fill }} />
                <span className="text-[11px] font-bold text-white truncate">{lobbyMatch.opponentName}</span>
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                  V{rivalVaultLvl}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-slate-300">
                <span>Cores {oppLive?.x ?? rivalTrace.litCores.size}/{oppLive?.y || rivalDecoded.grid.flat().filter((c) => c === 'C').length}</span>
                <span className="text-amber-300 font-bold">{lobbyMatch.opponentScore} pts</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.round(((oppLive?.x ?? rivalTrace.litCores.size) / Math.max(1, oppLive?.y || 2)) * 100))}%`,
                    backgroundColor: rivalColors.fill,
                  }}
                />
              </div>
            </div>
            <svg viewBox="0 0 100 100" className="w-16 h-16 shrink-0 rounded-lg bg-[#070E20] border border-slate-700/80">
              {rivalDecoded.grid.map((row, r) =>
                row.map((cell, c) => {
                  const span = 100 / rivalDecoded.size;
                  const cx = c * span + span / 2;
                  const cy = r * span + span / 2;
                  const isLitCore = rivalTrace.litCores.has(`${r},${c}`);
                  return (
                    <g key={`rv-${r}-${c}`}>
                      <rect
                        x={c * span + 1.2}
                        y={r * span + 1.2}
                        width={span - 2.4}
                        height={span - 2.4}
                        rx={2.5}
                        fill={cell === '#' ? '#1E293B' : isLitCore ? 'rgba(16,185,129,0.28)' : '#0F172A'}
                        stroke="#1E293B"
                        strokeWidth={0.8}
                      />
                      {(cell === '/' || cell === '[' || cell === 'p') && (
                        <line x1={cx - span * 0.26} y1={cy + span * 0.26} x2={cx + span * 0.26} y2={cy - span * 0.26} stroke={cell === '[' ? '#F59E0B' : rivalColors.fill} strokeWidth={2} strokeLinecap="round" />
                      )}
                      {(cell === '\\' || cell === ']' || cell === 'q') && (
                        <line x1={cx - span * 0.26} y1={cy - span * 0.26} x2={cx + span * 0.26} y2={cy + span * 0.26} stroke={cell === ']' ? '#F59E0B' : rivalColors.fill} strokeWidth={2} strokeLinecap="round" />
                      )}
                      {cell === '*' && <circle cx={cx} cy={cy} r={span * 0.22} fill="#E879F9" />}
                      {cell === 'C' && <circle cx={cx} cy={cy} r={span * 0.24} fill={isLitCore ? '#34D399' : '#A855F7'} />}
                    </g>
                  );
                })
              )}
              {rivalTrace.segments.map((seg, i) => (
                <line
                  key={`rs-${i}`}
                  x1={seg.x1}
                  y1={seg.y1}
                  x2={seg.x2}
                  y2={seg.y2}
                  stroke={rivalColors.fill}
                  strokeWidth={1.9}
                  strokeLinecap="round"
                />
              ))}
            </svg>
          </div>
        )}

        <div className="w-full max-w-[340px] px-3 py-1.5 rounded-xl bg-slate-900/95 border border-slate-700/80 flex flex-col items-center text-center">
          <div className="flex items-center gap-2 text-[11px] font-black tracking-wide text-cyan-300">
            <span>VAULT {vaultIdx}: {curPuzzle.title}</span>
            <span className="px-1.5 py-0.5 rounded bg-slate-800 text-[10px] text-amber-300">{gridSize}×{gridSize}</span>
          </div>
          <div className="text-[10px] font-medium text-slate-300 leading-tight mt-0.5">
            {parBonusNote ? <span className="text-emerald-300 font-bold">{parBonusNote}</span> : curPuzzle.hint}
          </div>
        </div>

        <div className="relative w-full max-w-[330px] p-2.5 rounded-2xl bg-[#070E20] border border-blue-500/30 shadow-xl">
          <div className="relative">
            {/* Live Multi-Branch SVG Laser Segments */}
            <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 w-full h-full z-10">
              {segments.map((seg, idx) => (
                <g key={`b-${idx}`}>
                  <line
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                    stroke="#22D3EE"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    opacity="0.32"
                  />
                  <line
                    x1={seg.x1}
                    y1={seg.y1}
                    x2={seg.x2}
                    y2={seg.y2}
                    stroke="#67E8F9"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    opacity="0.95"
                  />
                </g>
              ))}
            </svg>

            <div
              className={`grid gap-1.5 relative z-20 ${gridSize === 6 ? 'grid-cols-6' : 'grid-cols-5'}`}
            >
              {activeGrid.map((row, r) =>
                row.map((cell, c) => {
                  const isLit = litCells.has(`${r},${c}`);
                  const isCoreLit = litCores.has(`${r},${c}`);
                  const isEmitter = r === emitterRow && c === 0;
                  const isRot2 = cell === '/' || cell === '\\';
                  const isPrism = cell === 'p' || cell === 'q' || cell === 'o';
                  const isLocked = cell === '[' || cell === ']';
                  const isSplitter = cell === '*';
                  const isPortal = cell === '1' || cell === '2';
                  const compact = gridSize === 6;

                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => toggleMirror(r, c)}
                      className={`aspect-square rounded-lg border flex flex-col items-center justify-center relative transition-all ${
                        cell === '#'
                          ? 'bg-slate-800/95 border-slate-700 cursor-default'
                          : isRot2
                            ? 'bg-blue-950/75 border-sky-400/70 hover:border-sky-300 cursor-pointer active:scale-95'
                            : isPrism
                              ? 'bg-violet-950/80 border-fuchsia-400/75 hover:border-fuchsia-300 cursor-pointer active:scale-95'
                              : isLocked
                                ? 'bg-amber-950/60 border-amber-500/70 cursor-not-allowed'
                                : isSplitter
                                  ? 'bg-pink-950/70 border-pink-400/75 cursor-default'
                                  : isPortal
                                    ? cell === '1'
                                      ? 'bg-indigo-950/80 border-indigo-400/80 cursor-default'
                                      : 'bg-orange-950/80 border-orange-400/80 cursor-default'
                                    : isCoreLit
                                      ? 'bg-emerald-500/25 border-emerald-400 cursor-default'
                                      : isLit
                                        ? 'bg-cyan-500/15 border-cyan-400/55 cursor-default'
                                        : 'bg-slate-900/75 border-slate-800 cursor-default'
                      }`}
                    >
                      {isEmitter && (
                        <span className="absolute left-0.5 top-0.5 text-[7px] font-mono font-black text-cyan-300 bg-slate-950/80 px-0.5 rounded">
                          ▶
                        </span>
                      )}

                      {isRot2 && (
                        <div className="flex flex-col items-center">
                          <span className={`${compact ? 'text-lg' : 'text-xl'} font-black leading-none ${isLit ? 'text-cyan-200' : 'text-sky-400'}`}>
                            {cell}
                          </span>
                          <RotateCw className="w-2.5 h-2.5 text-slate-400 mt-0.5" />
                        </div>
                      )}

                      {isPrism && (
                        <div className="flex flex-col items-center">
                          <span className={`${compact ? 'text-base' : 'text-lg'} font-black leading-none text-fuchsia-300`}>
                            {cell === 'p' ? '/' : cell === 'q' ? '\\' : '○'}
                          </span>
                          <span className="text-[7px] font-mono font-bold text-fuchsia-400 leading-none mt-0.5">
                            {cell === 'o' ? 'PASS' : '3×'}
                          </span>
                        </div>
                      )}

                      {isLocked && (
                        <div className="flex flex-col items-center">
                          <span className={`${compact ? 'text-base' : 'text-lg'} font-black leading-none text-amber-300`}>
                            {cell === '[' ? '/' : '\\'}
                          </span>
                          <Lock className="w-2.5 h-2.5 text-amber-400/90 mt-0.5" />
                        </div>
                      )}

                      {isSplitter && (
                        <div className="flex flex-col items-center">
                          <span className={`${compact ? 'text-base' : 'text-lg'} font-black leading-none text-pink-300`}>✦</span>
                          <span className="text-[7px] font-mono font-bold text-pink-300 leading-none">SPLIT</span>
                        </div>
                      )}

                      {isPortal && (
                        <div className="flex flex-col items-center">
                          <span className={`text-[10px] font-mono font-black ${cell === '1' ? 'text-indigo-300' : 'text-orange-300'}`}>
                            P{cell}
                          </span>
                          <span className="text-[7px] font-mono text-slate-300 leading-none">WARP</span>
                        </div>
                      )}

                      {cell === 'C' && (
                        <span className={`${compact ? 'text-[9px]' : 'text-[10px]'} font-mono font-black ${isCoreLit ? 'text-emerald-300' : 'text-purple-400'}`}>
                          {isCoreLit ? 'LIT' : 'CORE'}
                        </span>
                      )}

                      {cell === '#' && <span className="text-[9px] font-bold text-slate-500">BLK</span>}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="w-full max-w-[330px] flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5 text-[9px] font-mono text-slate-400">
            <span className="px-1.5 py-0.5 rounded bg-amber-950/70 border border-amber-500/40 text-amber-300">🔒 Locked</span>
            <span className="px-1.5 py-0.5 rounded bg-violet-950/70 border border-fuchsia-500/40 text-fuchsia-300">3× Prism</span>
            <span className="px-1.5 py-0.5 rounded bg-pink-950/70 border border-pink-500/40 text-pink-300">✦ Split</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (gameState !== 'PLAYING') return;
              sound.playTap();
              loadVault(vaultRef.current);
            }}
            className="px-3 min-h-[36px] shrink-0 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
        </div>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 10. DESERT RUINS — Rolling Boulder Temple Chase (Double Jump, Slide & Ankh Shield)
// ============================================================================
export function DesertRuinsGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [hasAnkh, setHasAnkh] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);

  const FLOOR_Y = 304;
  const heroRef = useRef({ y: FLOOR_Y, vy: 0, jumps: 2, duckTimer: 0 });
  const trapsRef = useRef<{ x: number; yOff?: number; kind: 'spike' | 'crusher' | 'scarab' | 'ankh'; got?: boolean; phase: number }[]>([]);
  const spawnTimerRef = useRef(1.1);
  const boulderAngRef = useRef(0);
  const ankhRef = useRef(false);
  const invulnRef = useRef(0);
  const scoreRef = useRef(0);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const recordedRef = useRef(false);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    const won = scoreRef.current >= 260;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(recordGameSession({ gameId, score: scoreRef.current, won, durationSeconds: elapsedRef.current }));
  }, [gameId, recordGameSession]);

  const doJump = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const h = heroRef.current;
    if (h.jumps > 0) {
      h.vy = h.y >= FLOOR_Y - 2 ? -430 : -360;
      h.jumps -= 1;
      h.duckTimer = 0;
      sound.playJump();
      haptics.move();
      particlesRef.current.burst(118, h.y, '#FDE047', 6, 70);
    }
  }, []);

  const doSlide = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const h = heroRef.current;
    h.duckTimer = 0.72;
    if (h.y < FLOOR_Y) h.vy = Math.max(h.vy, 390);
    particlesRef.current.trail(112, FLOOR_Y - 4, '#F59E0B', 4);
    sound.playTap();
    haptics.move();
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    heroRef.current = { y: FLOOR_Y, vy: 0, jumps: 2, duckTimer: 0 };
    trapsRef.current = [];
    spawnTimerRef.current = 1.0;
    ankhRef.current = false;
    invulnRef.current = 0;
    scoreRef.current = 0;
    elapsedRef.current = 0;
    particlesRef.current.clear();
    setScore(0);
    setHasAnkh(false);
    setGameState('PLAYING');
    sound.playTap();
  }, []);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && !e.repeat) {
        e.preventDefault();
        doJump();
      }
      if ((e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') && !e.repeat) {
        e.preventDefault();
        doSlide();
      }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, [doJump, doSlide]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        boulderAngRef.current += 4.8 * dt;
        if (Math.random() < 0.45) particlesRef.current.trail(24, FLOOR_Y - 4, '#D97706', 3.4);
        const h = heroRef.current;
        h.vy += 1180 * dt;
        h.y = Math.min(FLOOR_Y, h.y + h.vy * dt);
        if (h.y >= FLOOR_Y) {
          h.vy = 0;
          h.jumps = 2;
        }
        if (h.duckTimer > 0) {
          h.duckTimer = Math.max(0, h.duckTimer - dt);
          if (h.y >= FLOOR_Y - 2 && Math.random() < 0.35) {
            particlesRef.current.trail(112, FLOOR_Y - 2, '#FBBF24', 2.4);
          }
        }

        const spd = (188 + Math.min(115, elapsedRef.current * 4.2)) * diffRef.current.speedScale;
        spawnTimerRef.current -= dt;
        if (spawnTimerRef.current <= 0) {
          spawnTimerRef.current = Math.max(0.8, 1.42 / diffRef.current.speedScale);
          const r = Math.random();
          if (r < 0.39) trapsRef.current.push({ x: W + 24, kind: 'spike', phase: Math.random() * 4 });
          else if (r < 0.74) trapsRef.current.push({ x: W + 24, kind: 'crusher', phase: elapsedRef.current });
          else if (r < 0.88) trapsRef.current.push({ x: W + 24, yOff: 22 + Math.random() * 34, kind: 'scarab', got: false, phase: Math.random() * 6 });
          else trapsRef.current.push({ x: W + 24, yOff: 46, kind: 'ankh', got: false, phase: Math.random() * 6 });
        }

        const heroTop = h.duckTimer > 0 ? h.y - 14 : h.y - 30;
        const heroBot = h.y;
        const next: typeof trapsRef.current = [];
        for (const t of trapsRef.current) {
          t.x -= spd * dt;
          if (t.x < -34) continue;
          if (t.kind === 'scarab') {
            const sy = FLOOR_Y - (t.yOff ?? 24) + Math.sin(elapsedRef.current * 5 + t.phase) * 5;
            if (!t.got && Math.abs(t.x - 118) < 22 && Math.abs((heroTop + heroBot) * 0.5 - sy) < 24) {
              t.got = true;
              scoreRef.current += 45;
              sound.playScore();
              haptics.score();
              particlesRef.current.burst(118, sy, '#FACC15', 12, 95);
              particlesRef.current.popup(118, sy - 16, '+45', '#FDE047');
              continue;
            }
          } else if (t.kind === 'ankh') {
            const ay = FLOOR_Y - (t.yOff ?? 46) + Math.sin(elapsedRef.current * 4 + t.phase) * 4;
            if (!t.got && Math.abs(t.x - 118) < 22 && Math.abs((heroTop + heroBot) * 0.5 - ay) < 24) {
              t.got = true;
              ankhRef.current = true;
              setHasAnkh(true);
              scoreRef.current += 30;
              sound.playPowerUp();
              haptics.powerUp();
              particlesRef.current.burst(118, ay, '#22D3EE', 14, 110);
              particlesRef.current.popup(118, ay - 16, 'ANKH SHIELD!', '#22D3EE');
              continue;
            }
          } else if (t.kind === 'spike') {
            if (invulnRef.current <= 0 && Math.abs(t.x - 118) < 16 && heroBot > FLOOR_Y - 19) {
              if (ankhRef.current) {
                ankhRef.current = false;
                setHasAnkh(false);
                invulnRef.current = 1.0;
                scoreRef.current += 60;
                sound.playBreak();
                haptics.impact();
                particlesRef.current.burst(118, FLOOR_Y - 16, '#22D3EE', 16, 125);
                particlesRef.current.popup(118, FLOOR_Y - 40, 'SAVED +60', '#22D3EE');
                continue;
              }
              finishGame();
              return;
            }
          } else if (t.kind === 'crusher') {
            const slamOffset = Math.max(0, Math.sin((elapsedRef.current - t.phase) * 3.6)) * 22;
            const crusherBottom = FLOOR_Y - 18 - slamOffset;
            if (invulnRef.current <= 0 && Math.abs(t.x - 118) < 18 && heroTop < crusherBottom) {
              if (ankhRef.current) {
                ankhRef.current = false;
                setHasAnkh(false);
                invulnRef.current = 1.0;
                scoreRef.current += 60;
                sound.playBreak();
                haptics.impact();
                particlesRef.current.burst(118, crusherBottom, '#22D3EE', 16, 125);
                particlesRef.current.popup(118, crusherBottom - 18, 'SAVED +60', '#22D3EE');
                continue;
              }
              finishGame();
              return;
            }
          }
          next.push(t);
        }
        trapsRef.current = next;
        scoreRef.current += Math.round(20 * dt);
        setScore(scoreRef.current);
      }
      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
        bgGrad.addColorStop(0, '#160B04');
        bgGrad.addColorStop(0.55, '#2D1808');
        bgGrad.addColorStop(1, '#3D210B');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        // Sandstone Temple Masonry Courses (parallax)
        const brickShift = (elapsedRef.current * 44) % 48;
        ctx.strokeStyle = 'rgba(180, 83, 9, 0.22)';
        ctx.lineWidth = 1;
        for (let row = 0; row < 6; row++) {
          const y = 32 + row * 44;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(W, y);
          ctx.stroke();
          const offset = (row % 2) * 24;
          for (let x = -brickShift - offset; x < W + 48; x += 48) {
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x, y + 44);
            ctx.stroke();
          }
        }

        // Background Pyramid Silhouettes
        ctx.fillStyle = 'rgba(120, 53, 15, 0.38)';
        for (let i = 0; i < 3; i++) {
          const px = ((i * 150 - elapsedRef.current * 24) % (W + 160)) - 60;
          ctx.beginPath();
          ctx.moveTo(px, FLOOR_Y);
          ctx.lineTo(px + 65, FLOOR_Y - 115);
          ctx.lineTo(px + 130, FLOOR_Y);
          ctx.closePath();
          ctx.fill();
        }

        // Flickering Temple Wall Torches
        for (let i = 0; i < 3; i++) {
          const tx = W - ((elapsedRef.current * 75 + i * 135) % (W + 60)) + 20;
          const tg = ctx.createRadialGradient(tx, 146, 4, tx, 146, 38);
          tg.addColorStop(0, 'rgba(251, 191, 36, 0.26)');
          tg.addColorStop(1, 'rgba(251, 191, 36, 0)');
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.arc(tx, 146, 38, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#78350F';
          ctx.fillRect(tx - 2.5, 152, 5, 14);
          const f = Math.sin(elapsedRef.current * 14 + i) * 2;
          ctx.fillStyle = '#F97316';
          ctx.beginPath();
          ctx.moveTo(tx, 138 + f);
          ctx.lineTo(tx + 5, 152);
          ctx.lineTo(tx - 5, 152);
          ctx.closePath();
          ctx.fill();
        }

        // Temple Floor & Trim
        ctx.fillStyle = '#451A03';
        ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);
        ctx.fillStyle = '#D97706';
        ctx.fillRect(0, FLOOR_Y, W, 5);

        // Rolling Giant Sun-Carved Boulder on Left
        ctx.save();
        ctx.translate(32, FLOOR_Y - 44);
        ctx.rotate(boulderAngRef.current);
        const bGrad = ctx.createRadialGradient(-10, -10, 6, 0, 0, 46);
        bGrad.addColorStop(0, '#A8A29E');
        bGrad.addColorStop(1, '#57534E');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#E7E5E4';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        // Carved sun spiral grooves
        ctx.strokeStyle = '#44403C';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-30, -10); ctx.lineTo(30, 12);
        ctx.moveTo(-12, -32); ctx.lineTo(14, 30);
        ctx.arc(0, 0, 18, 0, Math.PI * 1.4);
        ctx.stroke();
        ctx.restore();

        for (const t of trapsRef.current) {
          if (t.kind === 'spike') {
            // Twin iron temple spikes on stone plinth
            ctx.fillStyle = '#78716C';
            ctx.fillRect(t.x - 13, FLOOR_Y - 4, 26, 4);
            ctx.fillStyle = '#EF4444';
            ctx.beginPath();
            ctx.moveTo(t.x - 12, FLOOR_Y - 4);
            ctx.lineTo(t.x - 5, FLOOR_Y - 24);
            ctx.lineTo(t.x, FLOOR_Y - 4);
            ctx.moveTo(t.x, FLOOR_Y - 4);
            ctx.lineTo(t.x + 6, FLOOR_Y - 26);
            ctx.lineTo(t.x + 12, FLOOR_Y - 4);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#FCA5A5';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          } else if (t.kind === 'crusher') {
            const slamOffset = Math.max(0, Math.sin((elapsedRef.current - t.phase) * 3.6)) * 22;
            const crusherBottom = FLOOR_Y - 18 - slamOffset;
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.fillRect(t.x - 15, FLOOR_Y - 3, 30, 5);
            // Chain & stone column
            ctx.strokeStyle = '#94A3B8';
            ctx.lineWidth = 3;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(t.x, 0);
            ctx.lineTo(t.x, 52);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = '#78350F';
            ctx.fillRect(t.x - 15, 52, 30, crusherBottom - 52);
            ctx.strokeStyle = '#D97706';
            ctx.lineWidth = 1.8;
            ctx.strokeRect(t.x - 15, 52, 30, crusherBottom - 52);
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(t.x - 15, crusherBottom - 7, 30, 7);
          } else if (t.kind === 'scarab') {
            const sy = FLOOR_Y - (t.yOff ?? 24) + Math.sin(elapsedRef.current * 5 + t.phase) * 5;
            const flap = Math.sin(elapsedRef.current * 18 + t.phase) * 4;
            ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
            ctx.beginPath();
            ctx.ellipse(t.x - 8, sy - 2 + flap * 0.4, 7, 3, -0.4, 0, Math.PI * 2);
            ctx.ellipse(t.x + 8, sy - 2 - flap * 0.4, 7, 3, 0.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.ellipse(t.x, sy, 6, 8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 1.2;
            ctx.stroke();
          } else {
            const ay = FLOOR_Y - (t.yOff ?? 46) + Math.sin(elapsedRef.current * 4 + t.phase) * 4;
            ctx.strokeStyle = '#22D3EE';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(t.x, ay - 4, 5, 0, Math.PI * 2);
            ctx.moveTo(t.x, ay + 1);
            ctx.lineTo(t.x, ay + 11);
            ctx.moveTo(t.x - 6, ay + 4);
            ctx.lineTo(t.x + 6, ay + 4);
            ctx.stroke();
          }
        }

        // Articulated Explorer Hero (Standing Run vs Crouched Slide)
        const h = heroRef.current;
        const blink = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
        if (!blink) {
          if (ankhRef.current) {
            ctx.strokeStyle = '#22D3EE';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(118, h.y - (h.duckTimer > 0 ? 8 : 16), 20, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.save();
          ctx.translate(118, h.y);
          if (h.duckTimer > 0) {
            // Sliding explorer pose
            ctx.fillStyle = '#0284C7';
            ctx.beginPath();
            ctx.roundRect(-14, -12, 26, 11, 4);
            ctx.fill();
            ctx.fillStyle = '#FDE68A';
            ctx.beginPath();
            ctx.arc(-8, -11, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#B45309';
            ctx.fillRect(-15, -16, 14, 3);
          } else {
            const stride = h.y >= FLOOR_Y - 2 ? Math.sin(elapsedRef.current * 18) * 5 : 4;
            // Legs
            ctx.strokeStyle = '#78350F';
            ctx.lineWidth = 3.2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(-3, -10); ctx.lineTo(-3 - stride, -1);
            ctx.moveTo(3, -10); ctx.lineTo(3 + stride, -1);
            ctx.stroke();
            // Explorer torso + pack
            ctx.fillStyle = '#92400E';
            ctx.fillRect(-9, -22, 4, 11);
            ctx.fillStyle = '#0284C7';
            ctx.beginPath();
            ctx.roundRect(-6, -23, 12, 14, 3);
            ctx.fill();
            // Head + fedora
            ctx.fillStyle = '#FDE68A';
            ctx.beginPath();
            ctx.arc(0, -27, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#D97706';
            ctx.fillRect(-9, -32, 18, 2.6);
            ctx.fillRect(-5, -36, 10, 4);
          }
          ctx.restore();
        }
        particlesRef.current.draw(ctx);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishGame]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={score >= 260}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        hasAnkh ? (
          <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 text-cyan-300 font-mono text-xs font-bold flex items-center gap-1">
            <Shield className="w-3.5 h-3.5" /> ANKH SHIELD
          </span>
        ) : undefined
      }
    >
      <div className="w-full flex flex-col items-center gap-2.5 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-amber-300 text-center">
          Double-Jump Spikes · Slide (Down) under Crushers · Grab Ankh Shields!
        </div>
        <canvas ref={canvasRef} className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none" />
        <div className="w-full max-w-[340px] grid grid-cols-2 gap-2">
          <button type="button" onPointerDown={(e) => { e.preventDefault(); doSlide(); }} className="h-12 rounded-xl bg-amber-700 active:bg-amber-600 text-white font-display font-bold text-sm cursor-pointer touch-none">
            Slide / Duck (Down)
          </button>
          <button type="button" onPointerDown={(e) => { e.preventDefault(); doJump(); }} className="h-12 rounded-xl bg-sky-600 active:bg-sky-500 text-white font-display font-bold text-sm cursor-pointer touch-none">
            Jump / Double (Z)
          </button>
        </div>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 11. DEEP ABYSS — 10 Levels, Tough Sea Life & Mythical Leviathan Bosses
// ============================================================================
type AbyssBossKind =
  | 'shark'
  | 'greatwhite'
  | 'orca'
  | 'humpback'
  | 'kraken'
  | 'leviathan'
  | 'megalodon'
  | 'hydra'
  | 'naga'
  | 'sovereign';

type AbyssHazardKind =
  | 'mine'
  | 'jelly'
  | 'angler'
  | 'swordfish'
  | 'electricray'
  | 'vampiresquid';

interface AbyssLevelConfig {
  level: number;
  zoneName: string;
  bossKind: AbyssBossKind;
  bossName: string;
  rarity: 'APEX' | 'LEGENDARY' | 'MYTHICAL';
  baseHp: number;
  speedMult: number;
  tierBonus: number;
  topColor: string;
  midColor: string;
  accentColor: string;
}

const ABYSS_LEVELS: AbyssLevelConfig[] = [
  {
    level: 1,
    zoneName: 'SUNLIT REEF',
    bossKind: 'shark',
    bossName: 'REEF TIGER SHARK',
    rarity: 'APEX',
    baseHp: 6,
    speedMult: 1.0,
    tierBonus: 160,
    topColor: '#073154',
    midColor: '#041A33',
    accentColor: '#38BDF8',
  },
  {
    level: 2,
    zoneName: 'EMERALD DROP-OFF',
    bossKind: 'greatwhite',
    bossName: 'ELDER GREAT WHITE',
    rarity: 'APEX',
    baseHp: 8,
    speedMult: 1.08,
    tierBonus: 220,
    topColor: '#063B47',
    midColor: '#041D29',
    accentColor: '#34D399',
  },
  {
    level: 3,
    zoneName: 'TWILIGHT SHELF',
    bossKind: 'orca',
    bossName: 'ALPHA KILLER WHALE',
    rarity: 'APEX',
    baseHp: 10,
    speedMult: 1.16,
    tierBonus: 280,
    topColor: '#0B254D',
    midColor: '#05122B',
    accentColor: '#60A5FA',
  },
  {
    level: 4,
    zoneName: 'COBALT TRENCH',
    bossKind: 'humpback',
    bossName: 'TITAN HUMPBACK',
    rarity: 'APEX',
    baseHp: 12,
    speedMult: 1.24,
    tierBonus: 360,
    topColor: '#131F4A',
    midColor: '#080E29',
    accentColor: '#818CF8',
  },
  {
    level: 5,
    zoneName: 'BIOLUMINESCENT ABYSS',
    bossKind: 'kraken',
    bossName: 'GIANT ABYSSAL KRAKEN',
    rarity: 'LEGENDARY',
    baseHp: 15,
    speedMult: 1.32,
    tierBonus: 460,
    topColor: '#1E1145',
    midColor: '#0C0724',
    accentColor: '#C084FC',
  },
  {
    level: 6,
    zoneName: 'THERMAL VENT ZONE',
    bossKind: 'leviathan',
    bossName: 'VOLT LEVIATHAN SERPENT',
    rarity: 'LEGENDARY',
    baseHp: 17,
    speedMult: 1.4,
    tierBonus: 540,
    topColor: '#2B142C',
    midColor: '#14081A',
    accentColor: '#22D3EE',
  },
  {
    level: 7,
    zoneName: 'FOSSIL GRAVEYARD',
    bossKind: 'megalodon',
    bossName: 'ARMORED MEGALODON',
    rarity: 'LEGENDARY',
    baseHp: 20,
    speedMult: 1.48,
    tierBonus: 650,
    topColor: '#1F2433',
    midColor: '#0C101C',
    accentColor: '#F59E0B',
  },
  {
    level: 8,
    zoneName: 'SUNKEN SANCTUM',
    bossKind: 'hydra',
    bossName: 'MYTHICAL TRENCH HYDRA',
    rarity: 'MYTHICAL',
    baseHp: 23,
    speedMult: 1.56,
    tierBonus: 780,
    topColor: '#0F2933',
    midColor: '#05141B',
    accentColor: '#2DD4BF',
  },
  {
    level: 9,
    zoneName: 'PHANTOM CHASM',
    bossKind: 'naga',
    bossName: 'SPECTRAL SEA NAGA',
    rarity: 'MYTHICAL',
    baseHp: 26,
    speedMult: 1.64,
    tierBonus: 920,
    topColor: '#270F3F',
    midColor: '#10051F',
    accentColor: '#E879F9',
  },
  {
    level: 10,
    zoneName: 'HADAL CROWN FINALE',
    bossKind: 'sovereign',
    bossName: 'ABYSSAL SOVEREIGN',
    rarity: 'MYTHICAL',
    baseHp: 32,
    speedMult: 1.72,
    tierBonus: 1200,
    topColor: '#330A1B',
    midColor: '#14030C',
    accentColor: '#FB7185',
  },
];

interface AbyssBoss {
  kind: AbyssBossKind;
  name: string;
  rarity: 'APEX' | 'LEGENDARY' | 'MYTHICAL';
  x: number;
  y: number;
  vy: number;
  hp: number;
  maxHp: number;
  phase: 'enter' | 'patrol' | 'telegraph' | 'lunge' | 'retreat';
  timer: number;
  attackCd: number;
  hurtFlash: number;
  tierBonus: number;
  levelNum: number;
}

export function DeepAbyssGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [hull, setHull] = useState(3);
  const [depth, setDepth] = useState(0);
  const [abyssLevel, setAbyssLevel] = useState(1);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const rngRef = useRef<() => number>(Math.random);

  const subRef = useRef({ y: 190, vy: 0, rise: false, invuln: 0 });
  const hazardsRef = useRef<
    {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      hp: number;
      maxHp: number;
      hurtFlash: number;
      kind: AbyssHazardKind;
      phase: number;
    }[]
  >([]);
  const pearlsRef = useRef<{ x: number; y: number; kind: 'pearl' | 'nautilus' | 'repair'; phase: number }[]>([]);
  const powerFishRef = useRef<{
    x: number;
    y: number;
    vx: number;
    hp: number;
    maxHp: number;
    hurtFlash: number;
    kind: 'health' | 'shield' | 'double';
    phase: number;
  }[]>([]);
  const torpsRef = useRef<{ x: number; y: number }[]>([]);
  const bossShotsRef = useRef<
    { x: number; y: number; vx: number; vy: number; r: number; kind: 'sonar' | 'wave' | 'ink' | 'bolt' | 'phantom' }[]
  >([]);
  const bubblesRef = useRef<{ x: number; y: number; r: number; spd: number }[]>([]);
  const ambientSeaRef = useRef<
    {
      x: number;
      y: number;
      spd: number;
      scale: number;
      kind: 'school' | 'turtle' | 'manta';
      phase: number;
      hue: string;
    }[]
  >([]);
  const bossRef = useRef<AbyssBoss | null>(null);
  const bossWarnRef = useRef<{ kind: AbyssBossKind; name: string; rarity: string; timer: number } | null>(null);
  const bossStageRef = useRef(0);
  const nextBossDepthRef = useRef(115);
  const levelRef = useRef(1);
  const depthRef = useRef(0);
  const depthBannerRef = useRef<{ text: string; timer: number }>({ text: '', timer: 0 });

  const torpCdRef = useRef(0);
  const fireHeldRef = useRef(false);
  const shieldPowerRef = useRef(0);
  const doubleShotRef = useRef(0);
  const [shieldSecs, setShieldSecs] = useState(0);
  const [doubleSecs, setDoubleSecs] = useState(0);
  const spawnRef = useRef(0.7);
  const powerSpawnRef = useRef(5.5);
  const ambientCdRef = useRef(1.2);
  const hullRef = useRef(3);
  const scoreRef = useRef(0);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const recordedRef = useRef(false);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: 64, y: Math.round(subRef.current.y), s: levelRef.current, x2: Math.round(depthRef.current), p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : scoreRef.current >= 300 || levelRef.current >= 4;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(
      recordGameSession({
        gameId,
        score: scoreRef.current,
        won,
        durationSeconds: elapsedRef.current,
      })
    );
  }, [gameId, recordGameSession, reportLobbyLive]);

  const fireTorpedo = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || torpCdRef.current > 0) return;
    if (doubleShotRef.current > 0) {
      torpsRef.current.push(
        { x: 86, y: subRef.current.y - 7 },
        { x: 86, y: subRef.current.y + 7 }
      );
      torpCdRef.current = 0.095;
    } else {
      torpsRef.current.push({ x: 86, y: subRef.current.y });
      torpCdRef.current = 0.22;
    }
    sound.playShoot();
    haptics.move();
  }, []);

  const seedAmbient = useCallback((initial = false) => {
    const rng = rngRef.current;
    const kinds: ('school' | 'turtle' | 'manta')[] = ['school', 'school', 'turtle', 'manta'];
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const hues = ['#38BDF8', '#34D399', '#FBBF24', '#C084FC'];
    ambientSeaRef.current.push({
      x: initial ? 40 + rng() * (W - 40) : W + 36,
      y: 42 + rng() * (H - 110),
      spd: kind === 'school' ? 42 + rng() * 24 : 28 + rng() * 18,
      scale: 0.78 + rng() * 0.42,
      kind,
      phase: rng() * Math.PI * 2,
      hue: hues[Math.floor(rng() * hues.length)],
    });
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    rngRef.current = lobbyMatch ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`) : Math.random;
    const rng = rngRef.current;
    subRef.current = { y: 190, vy: 0, rise: false, invuln: 0 };
    hazardsRef.current = [];
    pearlsRef.current = [];
    powerFishRef.current = [];
    torpsRef.current = [];
    bossShotsRef.current = [];
    bossRef.current = null;
    bossWarnRef.current = null;
    bossStageRef.current = 0;
    levelRef.current = 1;
    nextBossDepthRef.current = 115;
    depthRef.current = 0;
    depthBannerRef.current = { text: 'LVL 1/10 · SUNLIT REEF', timer: 2.2 };
    ambientSeaRef.current = [];
    for (let i = 0; i < 4; i++) seedAmbient(true);

    bubblesRef.current = Array.from({ length: 18 }, () => ({
      x: rng() * W,
      y: rng() * H,
      r: 1.5 + rng() * 2.5,
      spd: 22 + rng() * 32,
    }));
    torpCdRef.current = 0;
    fireHeldRef.current = false;
    shieldPowerRef.current = 0;
    doubleShotRef.current = 0;
    setShieldSecs(0);
    setDoubleSecs(0);
    spawnRef.current = 0.6;
    powerSpawnRef.current = 4.5;
    ambientCdRef.current = 1.6;
    hullRef.current = 3;
    scoreRef.current = 0;
    elapsedRef.current = 0;
    particlesRef.current.clear();
    setScore(0);
    setHull(3);
    setDepth(0);
    setAbyssLevel(1);
    if (lobbyMatch) {
      reportLobbyLive({ x: 64, y: 190, s: 1, x2: 0, p: 1, t: 0 }, true);
    }
    setGameState('PLAYING');
    sound.playTap();
  }, [gameId, lobbyMatch, reportLobbyLive, seedAmbient]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        subRef.current.rise = true;
      }
      if (e.key === 'x' || e.key === 'X' || e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        fireHeldRef.current = true;
        if (!e.repeat) fireTorpedo();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        subRef.current.rise = false;
      }
      if (e.key === 'x' || e.key === 'X' || e.key === 'ArrowRight' || e.key === ' ') {
        fireHeldRef.current = false;
      }
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [fireTorpedo]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const spawnBossByStage = (stageIdx: number): AbyssBoss => {
      const cfg = ABYSS_LEVELS[Math.min(ABYSS_LEVELS.length - 1, stageIdx)];
      const endlessCycle = Math.max(0, stageIdx - (ABYSS_LEVELS.length - 1));
      const diffHpMod =
        diffRef.current.level === 'easy'
          ? -1
          : diffRef.current.level === 'difficult'
            ? 2
            : diffRef.current.level === 'terrible'
              ? 4
              : 0;
      const hp = Math.max(5, cfg.baseHp + diffHpMod + endlessCycle * 6);
      const displayName =
        endlessCycle > 0 ? `ELDER ${cfg.bossName} +${endlessCycle}` : cfg.bossName;
      return {
        kind: cfg.bossKind,
        name: displayName,
        rarity: cfg.rarity,
        x: W + 86,
        y: H * 0.48,
        vy: 64 * cfg.speedMult,
        hp,
        maxHp: hp,
        phase: 'enter',
        timer: 1.4,
        attackCd: Math.max(1.05, 1.95 - stageIdx * 0.08),
        hurtFlash: 0,
        tierBonus: cfg.tierBonus + endlessCycle * 250,
        levelNum: stageIdx + 1,
      };
    };

    const damageSub = (s: { y: number; invuln: number }, burstColor = '#EF4444') => {
      if (shieldPowerRef.current > 0) {
        if (s.invuln <= 0) {
          s.invuln = 0.35;
          particlesRef.current.burst(64, s.y, '#22D3EE', 12, 95);
          sound.playBounce();
        }
        return;
      }
      if (s.invuln > 0) return;
      hullRef.current -= 1;
      setHull(hullRef.current);
      s.invuln = 1.2;
      sound.playError();
      haptics.error();
      particlesRef.current.burst(64, s.y, burstColor, 15, 105);
      if (hullRef.current <= 0) finishGame();
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);

        const lvlIdx = Math.min(ABYSS_LEVELS.length - 1, levelRef.current - 1);
        const lvlCfg = ABYSS_LEVELS[lvlIdx];

        // Depth progression (slows slightly during active boss battles)
        const prevDepth = Math.floor(depthRef.current);
        const depthRate = (bossRef.current ? 7 : 16) * diffRef.current.speedScale;
        depthRef.current += depthRate * dt;
        const curDepth = Math.floor(depthRef.current);
        if (curDepth !== prevDepth) setDepth(curDepth);

        if (depthBannerRef.current.timer > 0) {
          depthBannerRef.current.timer = Math.max(0, depthBannerRef.current.timer - dt);
        }

        for (const b of bubblesRef.current) {
          b.y -= b.spd * dt;
          b.x -= 28 * dt;
          if (b.y < -6) {
            b.y = H + 6;
            b.x = Math.random() * W;
          }
          if (b.x < -6) b.x = W + 6;
        }

        // Ambient Sea Life
        ambientCdRef.current -= dt;
        if (ambientCdRef.current <= 0 && ambientSeaRef.current.length < 7) {
          ambientCdRef.current = 1.6 + Math.random() * 1.4;
          seedAmbient(false);
        }
        for (let i = ambientSeaRef.current.length - 1; i >= 0; i--) {
          const cr = ambientSeaRef.current[i];
          cr.phase += dt * 3.2;
          cr.x -= cr.spd * dt;
          cr.y += Math.sin(cr.phase) * (cr.kind === 'manta' ? 16 : 9) * dt;
          if (cr.x < -70) ambientSeaRef.current.splice(i, 1);
        }

        const s = subRef.current;
        if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
        if (torpCdRef.current > 0) torpCdRef.current = Math.max(0, torpCdRef.current - dt);
        if (shieldPowerRef.current > 0) {
          const prevSec = Math.ceil(shieldPowerRef.current);
          shieldPowerRef.current = Math.max(0, shieldPowerRef.current - dt);
          const nextSec = Math.ceil(shieldPowerRef.current);
          if (nextSec !== prevSec) setShieldSecs(nextSec);
        }
        if (doubleShotRef.current > 0) {
          const prevSec = Math.ceil(doubleShotRef.current);
          doubleShotRef.current = Math.max(0, doubleShotRef.current - dt);
          const nextSec = Math.ceil(doubleShotRef.current);
          if (nextSec !== prevSec) setDoubleSecs(nextSec);
          if (fireHeldRef.current && torpCdRef.current <= 0) {
            fireTorpedo();
          }
        }
        s.vy += (s.rise ? -505 : 395) * dt;
        s.vy = Math.max(-235, Math.min(235, s.vy));
        s.y = Math.max(28, Math.min(H - 28, s.y + s.vy * dt));

        // Killable Power-Up Fishes (Health, Shield, Unlimited Double Shooting)
        powerSpawnRef.current -= dt;
        if (powerSpawnRef.current <= 0) {
          powerSpawnRef.current = 7.5 + rngRef.current() * 3.5;
          const rng = rngRef.current;
          const pRoll = rng();
          const pKind: 'health' | 'shield' | 'double' =
            hullRef.current < 3 && pRoll < 0.38 ? 'health' : pRoll < 0.68 ? 'shield' : 'double';
          powerFishRef.current.push({
            x: W + 26,
            y: 44 + rng() * (H - 92),
            vx: (96 + Math.min(40, levelRef.current * 4)) * diffRef.current.speedScale,
            hp: pKind === 'health' ? 1 : 2,
            maxHp: pKind === 'health' ? 1 : 2,
            hurtFlash: 0,
            kind: pKind,
            phase: rng() * Math.PI * 2,
          });
        }
        for (let i = powerFishRef.current.length - 1; i >= 0; i--) {
          const pf = powerFishRef.current[i];
          if (pf.hurtFlash > 0) pf.hurtFlash = Math.max(0, pf.hurtFlash - dt);
          pf.phase += dt * 4;
          pf.x -= pf.vx * dt;
          pf.y = Math.max(32, Math.min(H - 34, pf.y + Math.sin(pf.phase) * 32 * dt));
          if (pf.x < -34) powerFishRef.current.splice(i, 1);
        }

        // Trigger Boss Milestones for Levels 1..10+
        if (!bossRef.current && !bossWarnRef.current && depthRef.current >= nextBossDepthRef.current) {
          const preview = spawnBossByStage(bossStageRef.current);
          bossWarnRef.current = {
            kind: preview.kind,
            name: preview.name,
            rarity: preview.rarity,
            timer: 2.0,
          };
          sound.playWhistle();
          haptics.impact();
        }

        if (bossWarnRef.current) {
          bossWarnRef.current.timer -= dt;
          if (bossWarnRef.current.timer <= 0) {
            bossRef.current = spawnBossByStage(bossStageRef.current);
            bossWarnRef.current = null;
          }
        }

        const lvlNum = levelRef.current;
        const spd = 148 * diffRef.current.speedScale * (1 + (lvlNum - 1) * 0.075);
        spawnRef.current -= dt;
        if (spawnRef.current <= 0) {
          const rng = rngRef.current;
          const bossActive = Boolean(bossRef.current);
          const baseCadence = Math.max(0.42, 0.98 - (lvlNum - 1) * 0.048);
          spawnRef.current = bossActive
            ? Math.max(0.95, (baseCadence + 0.65) / diffRef.current.speedScale)
            : Math.max(0.4, baseCadence / diffRef.current.speedScale);

          if (rng() < (bossActive ? 0.48 : 0.78)) {
            const roll = rng();
            const hy = 40 + rng() * (H - 84);
            const armoredHp = lvlNum >= 6 ? 2 : 1;

            if (lvlNum >= 6 && roll < 0.2) {
              hazardsRef.current.push({
                x: W + 28,
                y: hy,
                vx: spd * 1.28,
                vy: 0,
                r: 14,
                hp: 2,
                maxHp: 2,
                hurtFlash: 0,
                kind: 'vampiresquid',
                phase: rng() * Math.PI * 2,
              });
            } else if (lvlNum >= 4 && roll < 0.38) {
              hazardsRef.current.push({
                x: W + 28,
                y: hy,
                vx: spd * 1.16,
                vy: 0,
                r: 15,
                hp: 2,
                maxHp: 2,
                hurtFlash: 0,
                kind: 'electricray',
                phase: rng() * Math.PI * 2,
              });
            } else if (lvlNum >= 3 && roll < 0.54) {
              hazardsRef.current.push({
                x: W + 28,
                y: hy,
                vx: spd * 1.52,
                vy: 0,
                r: 13,
                hp: armoredHp,
                maxHp: armoredHp,
                hurtFlash: 0,
                kind: 'swordfish',
                phase: rng() * Math.PI * 2,
              });
            } else if (lvlNum >= 2 && roll < 0.72) {
              hazardsRef.current.push({
                x: W + 24,
                y: hy,
                vx: spd * 1.12,
                vy: 0,
                r: 13,
                hp: lvlNum >= 5 ? 2 : 1,
                maxHp: lvlNum >= 5 ? 2 : 1,
                hurtFlash: 0,
                kind: 'angler',
                phase: rng() * Math.PI * 2,
              });
            } else if (roll < 0.87) {
              hazardsRef.current.push({
                x: W + 22,
                y: hy,
                vx: spd * 0.92,
                vy: 0,
                r: 12,
                hp: 1,
                maxHp: 1,
                hurtFlash: 0,
                kind: 'jelly',
                phase: rng() * Math.PI * 2,
              });
            } else {
              hazardsRef.current.push({
                x: W + 20,
                y: hy,
                vx: spd * 1.02,
                vy: 0,
                r: 12,
                hp: lvlNum >= 7 ? 2 : 1,
                maxHp: lvlNum >= 7 ? 2 : 1,
                hurtFlash: 0,
                kind: 'mine',
                phase: 0,
              });
            }
          }

          if (rng() < 0.76) {
            const prRoll = rng();
            const pKind: 'pearl' | 'nautilus' | 'repair' =
              hullRef.current < 3 && prRoll < 0.16
                ? 'repair'
                : prRoll < 0.3
                  ? 'nautilus'
                  : 'pearl';
            pearlsRef.current.push({
              x: W + 28,
              y: 36 + rng() * (H - 76),
              kind: pKind,
              phase: rng() * Math.PI * 2,
            });
          }
        }

        // Boss AI & Attack Patterns across 10 Creature Archetypes
        const boss = bossRef.current;
        if (boss) {
          if (boss.hurtFlash > 0) boss.hurtFlash = Math.max(0, boss.hurtFlash - dt);
          const isLargeBoss =
            boss.kind === 'humpback' ||
            boss.kind === 'kraken' ||
            boss.kind === 'megalodon' ||
            boss.kind === 'hydra' ||
            boss.kind === 'sovereign';
          const homeX = isLargeBoss ? W - 68 : W - 62;

          if (boss.phase === 'enter') {
            boss.x += (homeX - boss.x) * Math.min(1, dt * 3.5);
            if (Math.abs(boss.x - homeX) < 3) {
              boss.x = homeX;
              boss.phase = 'patrol';
            }
          } else if (boss.phase === 'patrol') {
            const trackSpd =
              boss.kind === 'naga' || boss.kind === 'leviathan'
                ? 116
                : boss.kind === 'orca' || boss.kind === 'megalodon'
                  ? 102
                  : boss.kind === 'sovereign'
                    ? 94
                    : 80;
            const targetY = Math.max(58, Math.min(H - 62, s.y));
            const dy = targetY - boss.y;
            boss.y += Math.sign(dy) * Math.min(Math.abs(dy), trackSpd * dt);
            boss.y += Math.sin(elapsedRef.current * 3.4) * 30 * dt;
            boss.y = Math.max(54, Math.min(H - 58, boss.y));

            boss.attackCd -= dt;
            if (boss.attackCd <= 0) {
              const pSpd = 185 * diffRef.current.speedScale * Math.min(1.45, lvlCfg.speedMult);
              if (boss.kind === 'shark' || boss.kind === 'greatwhite') {
                if (boss.kind === 'greatwhite' && Math.random() < 0.4) {
                  bossShotsRef.current.push({
                    x: boss.x - 34,
                    y: boss.y,
                    vx: -pSpd,
                    vy: (s.y - boss.y) * 0.4,
                    r: 10,
                    kind: 'sonar',
                  });
                  sound.playBounce();
                  boss.attackCd = 1.45;
                } else {
                  boss.phase = 'telegraph';
                  boss.timer = 0.58;
                }
              } else if (boss.kind === 'orca') {
                bossShotsRef.current.push({
                  x: boss.x - 36,
                  y: boss.y,
                  vx: -pSpd * 1.05,
                  vy: (s.y - boss.y) * 0.48,
                  r: 10,
                  kind: 'sonar',
                });
                sound.playBounce();
                if (Math.random() < 0.55) {
                  boss.phase = 'telegraph';
                  boss.timer = 0.55;
                } else {
                  boss.attackCd = 1.5;
                }
              } else if (boss.kind === 'humpback') {
                bossShotsRef.current.push(
                  { x: boss.x - 42, y: boss.y - 18, vx: -pSpd * 0.9, vy: -30, r: 12, kind: 'wave' },
                  { x: boss.x - 42, y: boss.y + 18, vx: -pSpd * 0.9, vy: 30, r: 12, kind: 'wave' }
                );
                sound.playPowerUp();
                if (Math.random() < 0.5) {
                  boss.phase = 'telegraph';
                  boss.timer = 0.65;
                } else {
                  boss.attackCd = 1.65;
                }
              } else if (boss.kind === 'kraken') {
                // 3-way abyssal ink orbs
                for (const vyOff of [-54, 0, 54]) {
                  bossShotsRef.current.push({
                    x: boss.x - 38,
                    y: boss.y,
                    vx: -pSpd * 0.95,
                    vy: vyOff,
                    r: 9,
                    kind: 'ink',
                  });
                }
                sound.playBounce();
                if (Math.random() < 0.45) {
                  boss.phase = 'telegraph';
                  boss.timer = 0.55;
                } else {
                  boss.attackCd = 1.45;
                }
              } else if (boss.kind === 'leviathan') {
                // Aimed lightning bolts
                bossShotsRef.current.push(
                  { x: boss.x - 36, y: boss.y - 10, vx: -pSpd * 1.15, vy: (s.y - boss.y) * 0.55 - 16, r: 8, kind: 'bolt' },
                  { x: boss.x - 36, y: boss.y + 10, vx: -pSpd * 1.15, vy: (s.y - boss.y) * 0.55 + 16, r: 8, kind: 'bolt' }
                );
                sound.playPowerUp();
                if (Math.random() < 0.5) {
                  boss.phase = 'telegraph';
                  boss.timer = 0.52;
                } else {
                  boss.attackCd = 1.35;
                }
              } else if (boss.kind === 'megalodon') {
                bossShotsRef.current.push({
                  x: boss.x - 40,
                  y: boss.y,
                  vx: -pSpd * 1.1,
                  vy: 0,
                  r: 13,
                  kind: 'wave',
                });
                boss.phase = 'telegraph';
                boss.timer = 0.5;
              } else if (boss.kind === 'hydra') {
                // 3-headed hydra fan of glowing serpent bolts
                for (const dyOff of [-22, 0, 22]) {
                  bossShotsRef.current.push({
                    x: boss.x - 42,
                    y: boss.y + dyOff,
                    vx: -pSpd,
                    vy: dyOff * 1.7,
                    r: 9,
                    kind: 'bolt',
                  });
                }
                sound.playPowerUp();
                if (Math.random() < 0.42) {
                  boss.phase = 'telegraph';
                  boss.timer = 0.52;
                } else {
                  boss.attackCd = 1.32;
                }
              } else if (boss.kind === 'naga') {
                // Spectral 4-orb volley
                for (const vyOff of [-70, -24, 24, 70]) {
                  bossShotsRef.current.push({
                    x: boss.x - 36,
                    y: boss.y,
                    vx: -pSpd * 1.05,
                    vy: vyOff,
                    r: 8,
                    kind: 'phantom',
                  });
                }
                sound.playBounce();
                if (Math.random() < 0.45) {
                  boss.phase = 'telegraph';
                  boss.timer = 0.48;
                } else {
                  boss.attackCd = 1.25;
                }
              } else {
                // Abyssal Sovereign finale: 4-way barrage + alternating lunge
                for (const vyOff of [-68, -22, 22, 68]) {
                  bossShotsRef.current.push({
                    x: boss.x - 44,
                    y: boss.y,
                    vx: -pSpd * 1.08,
                    vy: vyOff,
                    r: 10,
                    kind: Math.abs(vyOff) > 40 ? 'ink' : 'phantom',
                  });
                }
                sound.playPowerUp();
                if (Math.random() < 0.55) {
                  boss.phase = 'telegraph';
                  boss.timer = 0.52;
                } else {
                  boss.attackCd = 1.18;
                }
              }
            }
          } else if (boss.phase === 'telegraph') {
            boss.timer -= dt;
            if (boss.timer <= 0) {
              boss.phase = 'lunge';
              boss.timer = isLargeBoss ? 0.68 : 0.58;
            }
          } else if (boss.phase === 'lunge') {
            const lungeSpd =
              boss.kind === 'megalodon' || boss.kind === 'sovereign'
                ? 315
                : boss.kind === 'leviathan' || boss.kind === 'naga'
                  ? 300
                  : 270;
            boss.x -= lungeSpd * dt;
            boss.timer -= dt;
            if (boss.timer <= 0 || boss.x < 108) {
              boss.phase = 'retreat';
            }
          } else if (boss.phase === 'retreat') {
            boss.x += (homeX - boss.x) * Math.min(1, dt * 4.5);
            if (Math.abs(boss.x - homeX) < 4) {
              boss.x = homeX;
              boss.phase = 'patrol';
              boss.attackCd = Math.max(0.95, 1.75 - boss.levelNum * 0.07);
            }
          }

          const hitRx = isLargeBoss ? 44 : 35;
          const hitRy = isLargeBoss ? 25 : 20;
          if (Math.abs(64 - boss.x) < hitRx + 11 && Math.abs(s.y - boss.y) < hitRy + 8) {
            damageSub(s, '#FB7185');
          }
        }

        // Boss projectiles
        for (let i = bossShotsRef.current.length - 1; i >= 0; i--) {
          const sh = bossShotsRef.current[i];
          sh.x += sh.vx * dt;
          sh.y += sh.vy * dt;
          if (Math.hypot(sh.x - 64, sh.y - s.y) < sh.r + 11) {
            bossShotsRef.current.splice(i, 1);
            damageSub(s, '#38BDF8');
          } else if (sh.x < -24 || sh.y < -20 || sh.y > H + 20) {
            bossShotsRef.current.splice(i, 1);
          }
        }

        // Torpedoes vs Boss & Hazards
        const nextTorps: typeof torpsRef.current = [];
        for (const tp of torpsRef.current) {
          tp.x += 370 * dt;
          if (tp.x > W + 24) continue;
          let hit = false;

          const activeBoss = bossRef.current;
          if (activeBoss) {
            const isLargeBoss =
              activeBoss.kind === 'humpback' ||
              activeBoss.kind === 'kraken' ||
              activeBoss.kind === 'megalodon' ||
              activeBoss.kind === 'hydra' ||
              activeBoss.kind === 'sovereign';
            const bRx = isLargeBoss ? 46 : 36;
            const bRy = isLargeBoss ? 28 : 22;
            if (Math.abs(tp.x - activeBoss.x) < bRx && Math.abs(tp.y - activeBoss.y) < bRy) {
              hit = true;
              activeBoss.hp -= 1;
              activeBoss.hurtFlash = 0.14;
              scoreRef.current += 25;
              setScore(scoreRef.current);
              sound.playHit();
              particlesRef.current.burst(tp.x, tp.y, '#38BDF8', 10, 90);
              if (activeBoss.hp <= 0) {
                scoreRef.current += activeBoss.tierBonus;
                setScore(scoreRef.current);
                if (hullRef.current < 4) {
                  hullRef.current += 1;
                  setHull(hullRef.current);
                }
                particlesRef.current.confetti(activeBoss.x, activeBoss.y, 32);
                particlesRef.current.popup(
                  activeBoss.x - 24,
                  activeBoss.y - 24,
                  `${activeBoss.name} +${activeBoss.tierBonus}`,
                  '#FACC15'
                );
                sound.playCrowdCheer('goal');
                haptics.win();
                bossRef.current = null;
                bossShotsRef.current = [];
                bossStageRef.current += 1;
                const nextLvl = Math.min(10, bossStageRef.current + 1);
                levelRef.current = nextLvl;
                setAbyssLevel(nextLvl);
                nextBossDepthRef.current = depthRef.current + 130;
                const nextCfg = ABYSS_LEVELS[nextLvl - 1];
                depthBannerRef.current = {
                  text:
                    bossStageRef.current >= 10
                      ? `ENDLESS HADAL · WAVE ${bossStageRef.current + 1}`
                      : `LVL ${nextLvl}/10 · ${nextCfg.zoneName}`,
                  timer: 2.6,
                };
              }
            }
          }

          if (!hit) {
            for (let i = powerFishRef.current.length - 1; i >= 0; i--) {
              const pf = powerFishRef.current[i];
              if (Math.hypot(tp.x - pf.x, tp.y - pf.y) < 18) {
                hit = true;
                pf.hp -= 1;
                pf.hurtFlash = 0.14;
                if (pf.hp <= 0) {
                  powerFishRef.current.splice(i, 1);
                  scoreRef.current += 60;
                  setScore(scoreRef.current);
                  sound.playPowerUp();
                  haptics.powerUp();
                  if (pf.kind === 'health') {
                    hullRef.current = Math.min(4, hullRef.current + 1);
                    setHull(hullRef.current);
                    particlesRef.current.burst(pf.x, pf.y, '#FB7185', 16, 105);
                    particlesRef.current.popup(pf.x, pf.y - 12, '+1 HULL!', '#FDA4AF');
                  } else if (pf.kind === 'shield') {
                    shieldPowerRef.current = 10;
                    setShieldSecs(10);
                    particlesRef.current.burst(pf.x, pf.y, '#22D3EE', 16, 105);
                    particlesRef.current.popup(pf.x, pf.y - 12, 'SHIELD 10s!', '#67E8F9');
                  } else {
                    doubleShotRef.current = 9;
                    setDoubleSecs(9);
                    particlesRef.current.burst(pf.x, pf.y, '#FACC15', 18, 115);
                    particlesRef.current.popup(pf.x, pf.y - 12, '2X RAPID 9s!', '#FEF08A');
                  }
                } else {
                  sound.playHit();
                  particlesRef.current.burst(tp.x, tp.y, '#FACC15', 7, 70);
                }
                break;
              }
            }
          }

          if (!hit) {
            for (let i = hazardsRef.current.length - 1; i >= 0; i--) {
              const h = hazardsRef.current[i];
              if (Math.hypot(tp.x - h.x, tp.y - h.y) < h.r + 9) {
                hit = true;
                h.hp -= 1;
                h.hurtFlash = 0.14;
                if (h.hp <= 0) {
                  hazardsRef.current.splice(i, 1);
                  const pts =
                    h.kind === 'mine'
                      ? 35
                      : h.kind === 'jelly'
                        ? 40
                        : h.kind === 'angler'
                          ? 55
                          : h.kind === 'swordfish'
                            ? 65
                            : h.kind === 'electricray'
                              ? 80
                              : 95;
                  scoreRef.current += pts;
                  setScore(scoreRef.current);
                  sound.playExplosion();
                  particlesRef.current.burst(
                    h.x,
                    h.y,
                    h.kind === 'electricray' ? '#22D3EE' : h.kind === 'vampiresquid' ? '#FB7185' : '#38BDF8',
                    12,
                    95
                  );
                  particlesRef.current.popup(h.x, h.y - 10, `+${pts}`, '#7DD3FC');
                } else {
                  sound.playHit();
                  particlesRef.current.burst(tp.x, tp.y, '#FACC15', 6, 70);
                }
                break;
              }
            }
          }

          if (!hit) nextTorps.push(tp);
        }
        torpsRef.current = nextTorps;

        // Collectibles
        for (let i = pearlsRef.current.length - 1; i >= 0; i--) {
          const pr = pearlsRef.current[i];
          pr.phase += dt * 4;
          pr.x -= spd * dt;
          pr.y += Math.sin(pr.phase) * 14 * dt;
          if (Math.hypot(pr.x - 64, pr.y - s.y) < 23) {
            pearlsRef.current.splice(i, 1);
            if (pr.kind === 'repair') {
              if (hullRef.current < 4) {
                hullRef.current += 1;
                setHull(hullRef.current);
                particlesRef.current.popup(64, s.y - 14, '+1 HULL!', '#34D399');
              } else {
                scoreRef.current += 75;
                setScore(scoreRef.current);
                particlesRef.current.popup(64, s.y - 14, '+75', '#34D399');
              }
              sound.playPowerUp();
              haptics.powerUp();
              particlesRef.current.burst(64, s.y, '#34D399', 12, 85);
            } else {
              const pts = pr.kind === 'nautilus' ? 85 : 50;
              scoreRef.current += pts;
              setScore(scoreRef.current);
              sound.playScore();
              haptics.score();
              particlesRef.current.burst(64, s.y, pr.kind === 'nautilus' ? '#34D399' : '#FACC15', 11, 80);
              particlesRef.current.popup(64, s.y - 14, `+${pts}`, pr.kind === 'nautilus' ? '#6EE7B7' : '#FDE047');
            }
          } else if (pr.x < -24) {
            pearlsRef.current.splice(i, 1);
          }
        }

        // Sea Hazards update & collision
        for (let i = hazardsRef.current.length - 1; i >= 0; i--) {
          const h = hazardsRef.current[i];
          if (h.hurtFlash > 0) h.hurtFlash = Math.max(0, h.hurtFlash - dt);
          h.phase += dt * 3.6;
          h.x -= h.vx * dt;
          if (h.kind === 'jelly') {
            h.y += Math.sin(h.phase) * 46 * dt;
          } else if (h.kind === 'angler') {
            h.y += Math.sign(s.y - h.y) * 34 * dt;
          } else if (h.kind === 'electricray') {
            h.y += Math.sin(h.phase * 1.4) * 68 * dt;
          } else if (h.kind === 'vampiresquid') {
            h.y += Math.sign(s.y - h.y) * 54 * dt;
          }
          h.y = Math.max(28, Math.min(H - 32, h.y));

          if (Math.hypot(h.x - 64, h.y - s.y) < h.r + 12) {
            hazardsRef.current.splice(i, 1);
            damageSub(s, h.kind === 'electricray' ? '#22D3EE' : '#EF4444');
          } else if (h.x < -30) {
            hazardsRef.current.splice(i, 1);
          }
        }
        if (isLobbyRef.current) {
          reportLobbyLive({ x: 64, y: Math.round(s.y), s: levelRef.current, x2: Math.round(depthRef.current), p: 1, t: scoreRef.current });
        }
      }

      // Render Abyssal Canvas
      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        const lvlCfg = ABYSS_LEVELS[Math.min(ABYSS_LEVELS.length - 1, levelRef.current - 1)];
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, lvlCfg.topColor);
        bg.addColorStop(0.58, lvlCfg.midColor);
        bg.addColorStop(1, '#01040B');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        // Soft upper rays in early levels or faint bioluminescent haze in deep levels
        const rayAlpha = levelRef.current <= 4 ? 0.065 : 0.035;
        ctx.fillStyle = `${lvlCfg.accentColor}12`;
        for (let ray = 0; ray < 3; ray++) {
          const rx = 55 + ray * 105 + Math.sin(elapsedRef.current * 0.8 + ray) * 14;
          ctx.globalAlpha = rayAlpha * 8;
          ctx.beginPath();
          ctx.moveTo(rx, 0);
          ctx.lineTo(rx - 30, H);
          ctx.lineTo(rx + 26, H);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        // Reef Silhouette, Coral & Kelp
        ctx.fillStyle = 'rgba(10, 15, 32, 0.78)';
        ctx.beginPath();
        ctx.moveTo(0, H);
        for (let rx = 0; rx <= W; rx += 34) {
          const ry = H - 16 - Math.abs(Math.sin(rx * 0.045 + 1)) * 18;
          ctx.lineTo(rx, ry);
        }
        ctx.lineTo(W, H);
        ctx.closePath();
        ctx.fill();

        for (let cx = 32; cx < W; cx += 78) {
          ctx.fillStyle = cx % 156 === 32 ? 'rgba(244, 114, 182, 0.34)' : `${lvlCfg.accentColor}55`;
          ctx.beginPath();
          ctx.arc(cx, H - 14, 9, Math.PI, 0);
          ctx.arc(cx + 9, H - 12, 6, Math.PI, 0);
          ctx.fill();
        }

        ctx.fillStyle = 'rgba(6, 78, 59, 0.42)';
        for (let kx = 18; kx < W; kx += 44) {
          const sway = Math.sin(elapsedRef.current * 2 + kx) * 6;
          ctx.beginPath();
          ctx.moveTo(kx - 4, H);
          ctx.quadraticCurveTo(kx + sway, H - 38, kx + 3, H - 64);
          ctx.quadraticCurveTo(kx + 8 + sway, H - 38, kx + 6, H);
          ctx.closePath();
          ctx.fill();
        }

        // Ambient Marine Life
        for (const cr of ambientSeaRef.current) {
          ctx.save();
          ctx.translate(cr.x, cr.y);
          ctx.scale(cr.scale, cr.scale);
          if (cr.kind === 'school') {
            ctx.fillStyle = cr.hue;
            ctx.globalAlpha = 0.52;
            for (let f = 0; f < 4; f++) {
              const fx = (f % 2) * 13 + (f > 1 ? 6 : 0);
              const fy = (f - 1.5) * 7 + Math.sin(cr.phase + f) * 2;
              ctx.beginPath();
              ctx.ellipse(fx, fy, 6, 3, 0, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (cr.kind === 'turtle') {
            ctx.globalAlpha = 0.55;
            ctx.fillStyle = '#10B981';
            ctx.beginPath();
            ctx.ellipse(0, 0, 14, 8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#34D399';
            ctx.beginPath();
            ctx.arc(-14, -1, 4.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.globalAlpha = 0.48;
            const wing = Math.sin(cr.phase * 1.6) * 7;
            ctx.fillStyle = '#6366F1';
            ctx.beginPath();
            ctx.moveTo(-18, 0);
            ctx.quadraticCurveTo(-2, -16 - wing, 10, 0);
            ctx.quadraticCurveTo(-2, 16 + wing, -18, 0);
            ctx.fill();
          }
          ctx.restore();
        }

        // Bubbles
        ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
        for (const b of bubblesRef.current) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
        }

        const s = subRef.current;
        // Submarine Spotlight Beam
        const grad = ctx.createRadialGradient(84, s.y, 12, 225, s.y, 220);
        grad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
        grad.addColorStop(1, 'rgba(2, 11, 23, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(68, s.y);
        ctx.lineTo(W, s.y - 98);
        ctx.lineTo(W, s.y + 98);
        ctx.closePath();
        ctx.fill();

        // Collectibles
        for (const pr of pearlsRef.current) {
          if (pr.kind === 'repair') {
            ctx.fillStyle = 'rgba(52, 211, 153, 0.28)';
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#34D399';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(pr.x - 1.5, pr.y - 5, 3, 10);
            ctx.fillRect(pr.x - 5, pr.y - 1.5, 10, 3);
          } else if (pr.kind === 'nautilus') {
            ctx.fillStyle = 'rgba(52, 211, 153, 0.24)';
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#34D399';
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, 7.5, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = 'rgba(253, 224, 71, 0.22)';
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, 11, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FDE047';
            ctx.beginPath();
            ctx.arc(pr.x, pr.y, 6.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Hazards: Mines, Jellyfish, Anglerfish, Swordfish, Electric Ray, Vampire Squid
        for (const h of hazardsRef.current) {
          const hf = h.hurtFlash > 0;
          if (h.kind === 'mine') {
            ctx.strokeStyle = h.maxHp > 1 ? '#C084FC' : '#FDA4AF';
            ctx.lineWidth = 2;
            for (let a = 0; a < 8; a++) {
              const ang = (a / 8) * Math.PI * 2 + elapsedRef.current;
              ctx.beginPath();
              ctx.moveTo(h.x + Math.cos(ang) * (h.r - 2), h.y + Math.sin(ang) * (h.r - 2));
              ctx.lineTo(h.x + Math.cos(ang) * (h.r + 4), h.y + Math.sin(ang) * (h.r + 4));
              ctx.stroke();
            }
            ctx.fillStyle = hf ? '#FFFFFF' : h.maxHp > 1 ? '#9333EA' : '#F43F5E';
            ctx.beginPath();
            ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
            ctx.fill();
          } else if (h.kind === 'jelly') {
            const pulse = Math.sin(h.phase * 2) * 2;
            ctx.strokeStyle = 'rgba(244, 114, 182, 0.78)';
            ctx.lineWidth = 1.8;
            for (let t = -1; t <= 1; t++) {
              ctx.beginPath();
              ctx.moveTo(h.x + t * 5, h.y + 4);
              ctx.quadraticCurveTo(h.x + t * 7 + pulse, h.y + 13, h.x + t * 4 - pulse, h.y + 20);
              ctx.stroke();
            }
            ctx.fillStyle = hf ? '#FFFFFF' : '#E879F9';
            ctx.beginPath();
            ctx.arc(h.x, h.y, h.r + pulse * 0.4, Math.PI, 0);
            ctx.closePath();
            ctx.fill();
          } else if (h.kind === 'angler') {
            ctx.fillStyle = hf ? '#FFFFFF' : '#7C3AED';
            ctx.beginPath();
            ctx.ellipse(h.x, h.y, 14, 11, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#DDD6FE';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(h.x - 6, h.y - 9);
            ctx.quadraticCurveTo(h.x - 16, h.y - 18, h.x - 20, h.y - 7);
            ctx.stroke();
            ctx.fillStyle = '#FDE047';
            ctx.beginPath();
            ctx.arc(h.x - 20, h.y - 7, 3.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (h.kind === 'electricray') {
            const wing = Math.sin(h.phase * 2.2) * 6;
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(h.x, h.y, 18, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = hf ? '#FFFFFF' : '#0891B2';
            ctx.beginPath();
            ctx.moveTo(h.x - 18, h.y);
            ctx.quadraticCurveTo(h.x, h.y - 15 - wing, h.x + 12, h.y);
            ctx.quadraticCurveTo(h.x, h.y + 15 + wing, h.x - 18, h.y);
            ctx.fill();
            ctx.fillStyle = '#67E8F9';
            ctx.beginPath();
            ctx.arc(h.x - 7, h.y - 3, 2.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (h.kind === 'vampiresquid') {
            ctx.fillStyle = hf ? '#FFFFFF' : '#BE123C';
            ctx.beginPath();
            ctx.ellipse(h.x + 2, h.y, 15, 10, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FB7185';
            ctx.lineWidth = 2;
            for (let t = -2; t <= 2; t++) {
              ctx.beginPath();
              ctx.moveTo(h.x - 10, h.y + t * 3);
              ctx.lineTo(h.x - 21, h.y + t * 4 + Math.sin(h.phase + t) * 3);
              ctx.stroke();
            }
            ctx.fillStyle = '#38BDF8';
            ctx.beginPath();
            ctx.arc(h.x - 6, h.y - 3, 2.8, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Swordfish
            ctx.fillStyle = hf ? '#FFFFFF' : '#0284C7';
            ctx.beginPath();
            ctx.ellipse(h.x + 4, h.y, 16, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#E0F2FE';
            ctx.beginPath();
            ctx.moveTo(h.x - 10, h.y - 2);
            ctx.lineTo(h.x - 26, h.y);
            ctx.lineTo(h.x - 10, h.y + 2);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Boss Projectiles
        for (const sh of bossShotsRef.current) {
          if (sh.kind === 'ink' || sh.kind === 'phantom' || sh.kind === 'bolt') {
            ctx.fillStyle =
              sh.kind === 'ink' ? '#A855F7' : sh.kind === 'bolt' ? '#22D3EE' : '#F472B6';
            ctx.beginPath();
            ctx.arc(sh.x, sh.y, sh.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(sh.x - 2, sh.y - 2, sh.r * 0.4, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.strokeStyle = sh.kind === 'sonar' ? '#F8FAFC' : '#38BDF8';
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.arc(sh.x, sh.y, sh.r, Math.PI * 0.55, Math.PI * 1.45);
            ctx.stroke();
          }
        }

        // Killable Power-Up Fishes (Health Koi, Shield Shellfish, 2X Lionfish)
        for (const pf of powerFishRef.current) {
          ctx.save();
          ctx.translate(pf.x, pf.y);
          const haloCol =
            pf.kind === 'health'
              ? 'rgba(251, 113, 133, 0.28)'
              : pf.kind === 'shield'
                ? 'rgba(34, 211, 238, 0.28)'
                : 'rgba(250, 204, 21, 0.28)';
          const ringCol =
            pf.kind === 'health' ? '#FB7185' : pf.kind === 'shield' ? '#22D3EE' : '#FACC15';
          ctx.fillStyle = haloCol;
          ctx.beginPath();
          ctx.arc(0, 0, 19 + Math.sin(pf.phase * 2) * 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = ringCol;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.fillStyle = pf.hurtFlash > 0 ? '#FFFFFF' : ringCol;
          ctx.beginPath();
          ctx.ellipse(0, 0, 12, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(10, 0);
          ctx.lineTo(18, -7);
          ctx.lineTo(18, 7);
          ctx.closePath();
          ctx.fill();
          if (pf.kind === 'double') {
            // Spiky lionfish dorsal spines
            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(-4, -8); ctx.lineTo(-1, -15);
            ctx.moveTo(2, -8); ctx.lineTo(5, -14);
            ctx.stroke();
          }
          ctx.fillStyle = '#0F172A';
          ctx.font = '900 8px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(pf.kind === 'health' ? '+HP' : pf.kind === 'shield' ? 'SHD' : '2X', -1, 0.5);
          ctx.restore();
        }

        // Active Boss Rendering (Normal, Legendary & Mythical)
        const boss = bossRef.current;
        if (boss) {
          ctx.save();
          ctx.translate(boss.x, boss.y);
          const flash = boss.hurtFlash > 0;
          const tailSweep = Math.sin(elapsedRef.current * (boss.phase === 'lunge' ? 14 : 6.5)) * 7;

          if (boss.phase === 'telegraph') {
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.8)';
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 5]);
            ctx.beginPath();
            ctx.moveTo(-42, 0);
            ctx.lineTo(-220, 0);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          if (boss.kind === 'shark') {
            // Reef Tiger Shark: Amber-olive sleek body, bold dark tiger stripes, sickle dorsal fin
            ctx.fillStyle = flash ? '#FFFFFF' : '#B45309';
            ctx.beginPath();
            ctx.ellipse(0, 0, 36, 14, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = flash ? '#FFFFFF' : '#FEF3C7';
            ctx.beginPath();
            ctx.ellipse(-2, 6, 28, 6.5, 0, 0, Math.PI);
            ctx.fill();
            // Bold vertical tiger stripes along flank
            if (!flash) {
              ctx.strokeStyle = '#1C1917';
              ctx.lineWidth = 3;
              for (const sx of [-14, -4, 6, 16]) {
                ctx.beginPath();
                ctx.moveTo(sx, -11);
                ctx.quadraticCurveTo(sx - 3, -2, sx + 1, 5);
                ctx.stroke();
              }
            }
            // Swept sickle dorsal fin
            ctx.fillStyle = flash ? '#FFFFFF' : '#92400E';
            ctx.beginPath();
            ctx.moveTo(-6, -12);
            ctx.quadraticCurveTo(6, -34, 15, -31);
            ctx.quadraticCurveTo(10, -20, 14, -12);
            ctx.closePath();
            ctx.fill();
            // Forked Tiger Shark caudal tail
            ctx.beginPath();
            ctx.moveTo(33, 0);
            ctx.lineTo(52, -16 + tailSweep * 0.7);
            ctx.lineTo(41, 0);
            ctx.lineTo(49, 13 + tailSweep * 0.7);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.arc(-22, -3, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            for (let t = 0; t < 4; t++) {
              ctx.beginPath();
              ctx.moveTo(-33 + t * 4.5, 3);
              ctx.lineTo(-31 + t * 4.5, 8);
              ctx.lineTo(-29 + t * 4.5, 3);
              ctx.fill();
            }
          } else if (boss.kind === 'greatwhite' || boss.kind === 'megalodon') {
            // Elder Great White (cold steel blue + bright jagged white counter-shading, 5 gill slits, scars)
            // & Megalodon (armored amber-slate titan)
            const isMega = boss.kind === 'megalodon';
            const bodyCol = flash ? '#FFFFFF' : isMega ? '#78350F' : '#1E3A5F';
            const bellyCol = flash ? '#FFFFFF' : isMega ? '#FDE68A' : '#F8FAFC';
            ctx.fillStyle = bodyCol;
            ctx.beginPath();
            ctx.ellipse(0, 0, isMega ? 48 : 42, isMega ? 22 : 19, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = bellyCol;
            ctx.beginPath();
            ctx.ellipse(-3, 9, isMega ? 38 : 33, isMega ? 9 : 8.5, 0, 0, Math.PI);
            ctx.fill();
            // Broad triangular dorsal fin
            ctx.fillStyle = flash ? '#FFFFFF' : isMega ? '#D97706' : '#0F172A';
            ctx.beginPath();
            ctx.moveTo(-4, -17);
            ctx.lineTo(8, isMega ? -42 : -37);
            ctx.lineTo(18, -16);
            ctx.closePath();
            ctx.fill();
            // Broad crescent tail
            ctx.beginPath();
            ctx.moveTo(38, 0);
            ctx.lineTo(56, -19 + tailSweep * 0.6);
            ctx.lineTo(47, 0);
            ctx.lineTo(56, 19 + tailSweep * 0.6);
            ctx.closePath();
            ctx.fill();
            if (!flash) {
              // 5 distinct Great White gill slits + battle scar
              ctx.strokeStyle = isMega ? '#F59E0B' : '#94A3B8';
              ctx.lineWidth = 1.6;
              for (let g = 0; g < 5; g++) {
                ctx.beginPath();
                ctx.moveTo(-12 + g * 3.5, -5);
                ctx.lineTo(-13 + g * 3.5, 6);
                ctx.stroke();
              }
              if (!isMega) {
                ctx.strokeStyle = '#FDA4AF';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(-26, -10);
                ctx.lineTo(-16, -2);
                ctx.stroke();
              }
            }
            ctx.fillStyle = isMega ? '#FACC15' : '#020617';
            ctx.beginPath();
            ctx.arc(-26, -5, isMega ? 3.8 : 3.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            for (let t = 0; t < (isMega ? 5 : 5); t++) {
              ctx.beginPath();
              ctx.moveTo(-39 + t * 5, 4);
              ctx.lineTo(-36.5 + t * 5, 11);
              ctx.lineTo(-34 + t * 5, 4);
              ctx.fill();
            }
          } else if (boss.kind === 'orca') {
            ctx.fillStyle = flash ? '#FFFFFF' : '#0F172A';
            ctx.beginPath();
            ctx.ellipse(0, 0, 42, 19, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = flash ? '#FFFFFF' : '#F8FAFC';
            ctx.beginPath();
            ctx.ellipse(-4, 9, 31, 8, 0, 0, Math.PI);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(-18, -5, 7, 3.8, -0.15, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = flash ? '#FFFFFF' : '#020617';
            ctx.beginPath();
            ctx.moveTo(-4, -16);
            ctx.quadraticCurveTo(4, -40, 14, -36);
            ctx.lineTo(14, -15);
            ctx.closePath();
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(38, 0);
            ctx.lineTo(54, -16 + tailSweep * 0.7);
            ctx.lineTo(46, 0);
            ctx.lineTo(54, 16 + tailSweep * 0.7);
            ctx.closePath();
            ctx.fill();
          } else if (boss.kind === 'humpback') {
            ctx.fillStyle = flash ? '#FFFFFF' : '#1E3A8A';
            ctx.beginPath();
            ctx.ellipse(0, 0, 50, 24, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = flash ? '#FFFFFF' : '#93C5FD';
            ctx.beginPath();
            ctx.ellipse(-6, 12, 38, 10, 0, 0, Math.PI);
            ctx.fill();
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.arc(-32, -3, 3, 0, Math.PI * 2);
            ctx.fill();
          } else if (boss.kind === 'kraken') {
            // Giant Abyssal Kraken
            ctx.strokeStyle = flash ? '#FFFFFF' : '#A855F7';
            ctx.lineWidth = 5;
            for (let t = -2; t <= 2; t++) {
              const wave = Math.sin(elapsedRef.current * 6 + t * 1.4) * 8;
              ctx.beginPath();
              ctx.moveTo(-14, t * 7);
              ctx.quadraticCurveTo(-36, t * 11 + wave, -56, t * 13 - wave * 0.6);
              ctx.stroke();
            }
            ctx.fillStyle = flash ? '#FFFFFF' : '#7E22CE';
            ctx.beginPath();
            ctx.ellipse(12, 0, 32, 23, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FDE047';
            ctx.beginPath();
            ctx.arc(-10, -7, 4, 0, Math.PI * 2);
            ctx.arc(-10, 7, 4, 0, Math.PI * 2);
            ctx.fill();
          } else if (boss.kind === 'leviathan') {
            // Volt Leviathan Serpent
            ctx.strokeStyle = flash ? '#FFFFFF' : '#0891B2';
            ctx.lineWidth = 14;
            ctx.lineCap = 'round';
            ctx.beginPath();
            for (let seg = 0; seg <= 4; seg++) {
              const sx = -20 + seg * 18;
              const sy = Math.sin(elapsedRef.current * 7 + seg * 0.9) * 10;
              if (seg === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.stroke();
            ctx.fillStyle = '#22D3EE';
            ctx.beginPath();
            ctx.ellipse(-26, 0, 18, 13, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FEF08A';
            ctx.beginPath();
            ctx.arc(-32, -4, 3.2, 0, Math.PI * 2);
            ctx.fill();
          } else if (boss.kind === 'hydra') {
            // Mythical 3-Headed Trench Hydra
            ctx.fillStyle = flash ? '#FFFFFF' : '#0F766E';
            ctx.beginPath();
            ctx.ellipse(16, 4, 28, 20, 0, 0, Math.PI * 2);
            ctx.fill();
            for (const neckY of [-20, 0, 20]) {
              const bob = Math.sin(elapsedRef.current * 5 + neckY) * 5;
              ctx.strokeStyle = flash ? '#FFFFFF' : '#14B8A6';
              ctx.lineWidth = 7;
              ctx.beginPath();
              ctx.moveTo(0, neckY * 0.4);
              ctx.quadraticCurveTo(-22, neckY + bob, -40, neckY);
              ctx.stroke();
              ctx.fillStyle = flash ? '#FFFFFF' : '#2DD4BF';
              ctx.beginPath();
              ctx.arc(-42, neckY, 8, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#FACC15';
              ctx.beginPath();
              ctx.arc(-45, neckY - 2, 2.2, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (boss.kind === 'naga') {
            // Spectral Sea Naga
            ctx.globalAlpha = 0.85;
            ctx.fillStyle = flash ? '#FFFFFF' : '#C026D3';
            ctx.beginPath();
            ctx.ellipse(0, 0, 42, 18, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#F0ABFC';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-12, -16);
            ctx.lineTo(-4, -36);
            ctx.lineTo(8, -16);
            ctx.closePath();
            ctx.stroke();
            ctx.fillStyle = '#67E8F9';
            ctx.beginPath();
            ctx.arc(-22, -4, 3.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = 1;
          } else {
            // Abyssal Sovereign (Final Mythical Deity)
            ctx.fillStyle = 'rgba(251, 113, 133, 0.2)';
            ctx.beginPath();
            ctx.arc(0, 0, 52 + Math.sin(elapsedRef.current * 4) * 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = flash ? '#FFFFFF' : '#FB7185';
            ctx.lineWidth = 5;
            for (let t = -2; t <= 2; t++) {
              const w = Math.cos(elapsedRef.current * 6 + t) * 7;
              ctx.beginPath();
              ctx.moveTo(-18, t * 8);
              ctx.quadraticCurveTo(-40, t * 12 + w, -58, t * 14);
              ctx.stroke();
            }
            ctx.fillStyle = flash ? '#FFFFFF' : '#9F1239';
            ctx.beginPath();
            ctx.ellipse(8, 0, 36, 25, 0, 0, Math.PI * 2);
            ctx.fill();
            // Golden abyssal crown crest
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.moveTo(-10, -22);
            ctx.lineTo(-4, -36);
            ctx.lineTo(4, -24);
            ctx.lineTo(12, -36);
            ctx.lineTo(18, -22);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#FEF08A';
            ctx.beginPath();
            ctx.arc(-14, -6, 4, 0, Math.PI * 2);
            ctx.arc(-14, 6, 4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          // Top Boss HP Bar
          ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
          ctx.beginPath();
          ctx.roundRect(18, 10, W - 36, 24, 8);
          ctx.fill();
          ctx.fillStyle =
            boss.rarity === 'MYTHICAL'
              ? '#F472B6'
              : boss.rarity === 'LEGENDARY'
                ? '#FACC15'
                : '#F8FAFC';
          ctx.font = '800 9px monospace';
          ctx.textAlign = 'left';
          ctx.fillText(`LVL ${boss.levelNum} · ${boss.name}`, 26, 25);
          const barW = 82;
          const bx = W - 26 - barW;
          ctx.fillStyle = '#1E293B';
          ctx.fillRect(bx, 17, barW, 8);
          ctx.fillStyle =
            boss.rarity === 'MYTHICAL'
              ? '#EC4899'
              : boss.rarity === 'LEGENDARY'
                ? '#F59E0B'
                : '#38BDF8';
          ctx.fillRect(bx, 17, barW * Math.max(0, boss.hp / boss.maxHp), 8);
        } else if (bossWarnRef.current) {
          if (Math.floor(elapsedRef.current * 8) % 2 === 0) {
            ctx.fillStyle =
              bossWarnRef.current.rarity === 'MYTHICAL'
                ? 'rgba(190, 24, 93, 0.88)'
                : 'rgba(225, 29, 72, 0.85)';
            ctx.beginPath();
            ctx.roundRect(22, 12, W - 44, 26, 8);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = '800 9.5px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(
              `${bossWarnRef.current.rarity}: ${bossWarnRef.current.name}`,
              W / 2,
              29
            );
          }
        } else if (depthBannerRef.current.timer > 0) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
          ctx.beginPath();
          ctx.roundRect(42, 12, W - 84, 22, 8);
          ctx.fill();
          ctx.fillStyle = lvlCfg.accentColor;
          ctx.font = '800 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(depthBannerRef.current.text, W / 2, 26);
        }

        // Torpedoes
        for (const tp of torpsRef.current) {
          ctx.fillStyle = doubleShotRef.current > 0 ? '#FACC15' : '#22D3EE';
          ctx.fillRect(tp.x - 8, tp.y - 2.5, 14, 5);
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(tp.x + 2, tp.y - 1.5, 5, 3);
        }

        // Submarine (+ Active Abyssal Energy Shield bubble)
        if (shieldPowerRef.current > 0) {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.2)';
          ctx.beginPath();
          ctx.arc(64, s.y, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#67E8F9';
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        if (s.invuln <= 0 || Math.floor(elapsedRef.current * 14) % 2 === 0) {
          ctx.fillStyle = '#94A3B8';
          ctx.fillRect(42, s.y - 4, 6, 8);
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.ellipse(64, s.y, 19, 11, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#EAB308';
          ctx.fillRect(58, s.y - 15, 10, 6);
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(72, s.y - 1, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        // Rival Lobby Submarine (Host Blue / Guest Red)
        if (isLobbyRef.current && oppLiveRef.current && oppLiveRef.current.p !== 0) {
          const ry = Math.max(26, Math.min(H - 26, oppLiveRef.current.y));
          drawLobbyRivalMarker(ctx, 98, ry, lobbyRoleRef.current, oppNameRef.current, {
            shape: 'sub',
            alpha: 0.72,
          });
        }
        particlesRef.current.draw(ctx);
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishGame, fireTorpedo, reportLobbyLive, seedAmbient]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : score >= 300 || abyssLevel >= 4}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/30 text-[10px] font-mono font-extrabold text-cyan-200 tabular-nums">
            LVL {abyssLevel}/10
          </span>
          {shieldSecs > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-cyan-400/25 text-[10px] font-mono font-bold text-cyan-200 tabular-nums">
              SHD {shieldSecs}s
            </span>
          )}
          {doubleSecs > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-amber-400/25 text-[10px] font-mono font-bold text-amber-200 tabular-nums">
              2X {doubleSecs}s
            </span>
          )}
          <span className="text-xs font-mono font-bold text-cyan-300 tabular-nums">{depth}m</span>
          <span className="flex items-center gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${
                  i < hull ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                }`}
              />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2.5 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-sky-300 text-center">
          Shoot glowing Power-Up Fish (+HP, Shield, 2X Rapid) &amp; conquer 10 bosses!
        </div>
        <canvas
          ref={canvasRef}
          className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none"
        />
        <div className="w-full max-w-[340px] grid grid-cols-2 gap-2">
          <HoldButton
            onHoldChange={(pressed) => {
              subRef.current.rise = pressed;
            }}
            className="h-12 rounded-xl bg-sky-600 active:bg-sky-500 text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Waves className="w-4 h-4" /> Hold to Surface
          </HoldButton>
          <HoldButton
            onHoldChange={(pressed) => {
              fireHeldRef.current = pressed;
              if (pressed) fireTorpedo();
            }}
            className={`h-12 rounded-xl font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer touch-none ${
              doubleSecs > 0 ? 'bg-amber-500 active:bg-amber-400 text-slate-950' : 'bg-cyan-600 active:bg-cyan-500 text-white'
            }`}
          >
            <Crosshair className="w-4 h-4" /> {doubleSecs > 0 ? '2X Rapid (X)' : 'Torpedo (X)'}
          </HoldButton>
        </div>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 12. STAR ODYSSEY — Star Systems, Sun Burn Hazard & Strong Black Hole Gravity
// ============================================================================
const STAR_SYSTEMS = [
  { name: 'SOLAR SYSTEM', starName: 'THE SUN', starCol: '#FACC15', glowCol: '#EA580C' },
  { name: 'ALPHA CENTAURI', starName: 'CENTAURI A', starCol: '#FDBA74', glowCol: '#DC2626' },
  { name: 'SIRIUS SECTOR', starName: 'BLUE GIANT', starCol: '#7DD3FC', glowCol: '#2563EB' },
  { name: 'VEGA NEBULA', starName: 'VEGA STAR', starCol: '#E9D5FF', glowCol: '#9333EA' },
  { name: 'ORION CORE', starName: 'HYPERION STAR', starCol: '#FDA4AF', glowCol: '#E11D48' },
];

export function StarOdysseyGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [sector, setSector] = useState(1);
  const [systemName, setSystemName] = useState(STAR_SYSTEMS[0].name);
  const [shields, setShields] = useState(2);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const rngRef = useRef<() => number>(Math.random);

  const planetsRef = useRef<{
    x: number;
    baseX: number;
    y: number;
    r: number;
    orbitR: number;
    color: string;
    ringed: boolean;
    dir: 1 | -1;
    reverses: boolean;
    flipPeriod: number;
    flipTimer: number;
    pulsar: boolean;
    driftAmp: number;
    driftSpd: number;
    driftPhase: number;
    systemIdx: number;
  }[]>([]);
  const curIdxRef = useRef(0);
  const shipRef = useRef({ x: 170, y: 290, vx: 0, vy: 0, angle: 0, flying: false });
  const crystalsRef = useRef<{ x: number; y: number; kind: 'crystal' | 'warp' | 'wormhole'; got: boolean }[]>([]);
  const asteroidsRef = useRef<{ cx: number; cy: number; orbR: number; ang: number; spd: number; r: number }[]>([]);
  const blackholesRef = useRef<{ x: number; y: number; coreR: number; pullR: number; spin: number; grazed: boolean }[]>([]);
  const starsRef = useRef<{
    x: number;
    y: number;
    coreR: number;
    burnR: number;
    starName: string;
    starCol: string;
    glowCol: string;
  }[]>([]);
  const shieldsRef = useRef(2);
  const camYRef = useRef(0);
  const scoreRef = useRef(0);
  const sectorRef = useRef(1);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const recordedRef = useRef(false);

  const addPlanets = useCallback((topY: number) => {
    const rng = rngRef.current;
    while (planetsRef.current.length === 0 || planetsRef.current[planetsRef.current.length - 1].y > topY - 400) {
      const idx = planetsRef.current.length;
      const prev = planetsRef.current[idx - 1];
      const ny = prev ? prev.y - (122 + rng() * 26) : 296;
      const nx = prev ? 68 + rng() * (W - 136) : 170;
      const sysIdx = Math.floor(idx / 5);
      const colors = ['#A855F7', '#38BDF8', '#EC4899', '#10B981', '#F59E0B'];
      const reverses = idx >= 2 && rng() < (idx >= 7 ? 0.58 : 0.38);
      const pulsar = idx >= 4 && !reverses && rng() < 0.32;
      const driftAmp = idx >= 6 ? 12 + Math.min(18, (idx - 5) * 2.5) : 0;
      const planet = {
        x: nx,
        baseX: nx,
        y: ny,
        r: pulsar ? 18 : 20,
        orbitR: pulsar ? 38 : 40,
        color: pulsar ? '#F59E0B' : colors[idx % colors.length],
        ringed: idx % 3 === 1 && !pulsar,
        dir: (idx % 2 === 0 ? 1 : -1) as 1 | -1,
        reverses,
        flipPeriod: reverses ? Math.max(2.1, 3.2 - Math.min(0.8, idx * 0.05) + rng() * 0.5) : 999,
        flipTimer: reverses ? 2.2 + rng() * 0.8 : 999,
        pulsar,
        driftAmp,
        driftSpd: driftAmp > 0 ? 1.1 + rng() * 0.5 : 0,
        driftPhase: rng() * Math.PI * 2,
        systemIdx: sysIdx,
      };
      planetsRef.current.push(planet);
      if (prev) {
        const isWormhole = idx >= 5 && idx % 5 === 0;
        const isWarp = !isWormhole && idx % 4 === 0;
        crystalsRef.current.push({
          x: (prev.baseX + nx) / 2,
          y: (prev.y + ny) / 2,
          kind: isWormhole ? 'wormhole' : isWarp ? 'warp' : 'crystal',
          got: false,
        });
        if (idx >= 2) {
          asteroidsRef.current.push({
            cx: nx,
            cy: ny,
            orbR: 60 + (idx % 2) * 10,
            ang: rng() * Math.PI * 2,
            spd: (1.15 + Math.min(1.05, idx * 0.07)) * (idx % 2 === 0 ? 1 : -1),
            r: 8,
          });
        }
        // System Sun / Star right before completing every 5-planet Star System (starting Level 1 Solar System!)
        if (idx % 5 === 4) {
          const sys = STAR_SYSTEMS[Math.min(STAR_SYSTEMS.length - 1, sysIdx)];
          const midX = (prev.baseX + nx) / 2;
          const midY = (prev.y + ny) / 2;
          const side = midX > W / 2 ? -1 : 1;
          const sx = Math.max(54, Math.min(W - 54, midX + side * 66));
          starsRef.current.push({
            x: sx,
            y: midY,
            coreR: 21,
            burnR: 52,
            starName: sys.starName,
            starCol: sys.starCol,
            glowCol: sys.glowCol,
          });
        } else if (idx >= 2 && (idx % 2 === 0 || idx >= 7)) {
          // Black Holes with large gravity pull field
          const midX = (prev.baseX + nx) / 2;
          const midY = (prev.y + ny) / 2;
          const side = midX > W / 2 ? -1 : 1;
          const bx = Math.max(44, Math.min(W - 44, midX + side * (58 + rng() * 24)));
          const by = midY + (rng() - 0.5) * 24;
          if (Math.hypot(bx - prev.baseX, by - prev.y) > 64 && Math.hypot(bx - nx, by - ny) > 64) {
            blackholesRef.current.push({
              x: bx,
              y: by,
              coreR: 13,
              pullR: 88 + Math.min(18, idx * 1.4),
              spin: rng() * Math.PI * 2,
              grazed: false,
            });
          }
        }
      }
    }
  }, []);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: Math.round(shipRef.current.x), y: Math.round(shipRef.current.y), s: sectorRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : scoreRef.current >= 260;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(recordGameSession({ gameId, score: scoreRef.current, won, durationSeconds: elapsedRef.current }));
  }, [gameId, recordGameSession, reportLobbyLive]);

  const launch = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const s = shipRef.current;
    if (s.flying) {
      // Mid-flight Thruster Boost nudges toward the next ahead planet
      const target = planetsRef.current[curIdxRef.current + 1];
      if (target && shieldsRef.current > 0) {
        shieldsRef.current -= 1;
        setShields(shieldsRef.current);
        const ang = Math.atan2(target.y - s.y, target.x - s.x);
        s.vx = Math.cos(ang) * 265;
        s.vy = Math.sin(ang) * 265;
        sound.playPowerUp();
        haptics.powerUp();
        particlesRef.current.burst(s.x, s.y, '#38BDF8', 12, 85);
      }
      return;
    }
    const curPl = planetsRef.current[curIdxRef.current];
    const tangent = s.angle + (curPl?.dir ?? 1) * (Math.PI / 2);
    s.vx = Math.cos(tangent) * 272;
    s.vy = Math.sin(tangent) * 272;
    s.flying = true;
    sound.playJump();
    haptics.powerUp();
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    rngRef.current = lobbyMatch ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`) : Math.random;
    planetsRef.current = [];
    crystalsRef.current = [];
    asteroidsRef.current = [];
    blackholesRef.current = [];
    starsRef.current = [];
    curIdxRef.current = 0;
    shieldsRef.current = 2;
    camYRef.current = 0;
    scoreRef.current = 0;
    sectorRef.current = 1;
    elapsedRef.current = 0;
    particlesRef.current.clear();
    addPlanets(-320);
    const p0 = planetsRef.current[0];
    shipRef.current = { x: p0.x, y: p0.y - p0.orbitR, vx: 0, vy: 0, angle: -Math.PI / 2, flying: false };
    setScore(0);
    setSector(1);
    setSystemName(STAR_SYSTEMS[0].name);
    setShields(2);
    if (lobbyMatch) {
      reportLobbyLive({ x: Math.round(p0.x), y: Math.round(p0.y - p0.orbitR), s: 1, p: 1, t: 0 }, true);
    }
    setGameState('PLAYING');
    sound.playTap();
  }, [addPlanets, gameId, lobbyMatch, reportLobbyLive]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if ((e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && !e.repeat) {
        e.preventDefault();
        launch();
      }
    };
    window.addEventListener('keydown', kd);
    return () => window.removeEventListener('keydown', kd);
  }, [launch]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);

        // Update planets (reversing polarity timers & lateral orbital drift)
        for (let i = 0; i < planetsRef.current.length; i++) {
          const pl = planetsRef.current[i];
          if (pl.driftAmp > 0) {
            pl.x = Math.max(46, Math.min(W - 46, pl.baseX + Math.sin(elapsedRef.current * pl.driftSpd + pl.driftPhase) * pl.driftAmp));
          }
          if (pl.reverses) {
            pl.flipTimer -= dt;
            if (pl.flipTimer <= 0) {
              pl.flipTimer = pl.flipPeriod;
              pl.dir = (pl.dir === 1 ? -1 : 1) as 1 | -1;
              if (Math.abs(pl.y - (camYRef.current + H / 2)) < H * 0.75) {
                particlesRef.current.burst(pl.x, pl.y, '#F472B6', 8, 58);
                if (i === curIdxRef.current && !shipRef.current.flying) {
                  particlesRef.current.popup(pl.x, pl.y - 34, 'ORBIT FLIP ⇄', '#F472B6');
                  sound.playTap();
                }
              }
            }
          }
        }

        for (const ast of asteroidsRef.current) {
          ast.ang += ast.spd * diffRef.current.speedScale * dt;
        }
        for (const bh of blackholesRef.current) {
          bh.spin += dt * 3.6;
        }

        const s = shipRef.current;
        if (!s.flying) {
          const pl = planetsRef.current[curIdxRef.current];
          const spinRate = pl.pulsar ? 3.35 : 2.65;
          s.angle += pl.dir * spinRate * diffRef.current.speedScale * dt;
          s.x = pl.x + Math.cos(s.angle) * pl.orbitR;
          s.y = pl.y + Math.sin(s.angle) * pl.orbitR;
          const targetCam = pl.y - 285;
          camYRef.current += (targetCam - camYRef.current) * Math.min(1, dt * 6);
        } else {
          // Gentle gravity assist near ahead planets
          const nextPl = planetsRef.current[curIdxRef.current + 1];
          if (nextPl) {
            const dx = nextPl.x - s.x;
            const dy = nextPl.y - s.y;
            const d = Math.hypot(dx, dy);
            if (d < nextPl.orbitR + 34 && d > 1) {
              s.vx += (dx / d) * 320 * dt;
              s.vy += (dy / d) * 320 * dt;
            }
          }

          // Strong Black Hole gravitational drag + event horizon capture
          let trappedByHazard = false;
          for (const bh of blackholesRef.current) {
            const dx = bh.x - s.x;
            const dy = bh.y - s.y;
            const d = Math.hypot(dx, dy);
            if (d < bh.pullR && d > 1) {
              const pullFactor = 1 - d / bh.pullR;
              // Strong inward pull drags the ship noticeably closer to the black hole
              const pullAccel = (260 + pullFactor * 520) * diffRef.current.speedScale;
              s.vx += (dx / d) * pullAccel * dt;
              s.vy += (dy / d) * pullAccel * dt;
              // Slight vortex swirl drag
              s.vx += (-dy / d) * pullAccel * 0.16 * dt;
              s.vy += (dx / d) * pullAccel * 0.16 * dt;
              if (!bh.grazed && d < bh.pullR * 0.78 && d > bh.coreR + 10) {
                bh.grazed = true;
                scoreRef.current += 55;
                setScore(scoreRef.current);
                sound.playScore();
                particlesRef.current.burst(s.x, s.y, '#C084FC', 12, 95);
                particlesRef.current.popup(bh.x, bh.y - 28, 'GRAVITY WELL +55', '#E879F9');
              }
              if (d < bh.coreR + 7) {
                trappedByHazard = true;
                if (shieldsRef.current > 0) {
                  shieldsRef.current -= 1;
                  setShields(shieldsRef.current);
                  const pl = planetsRef.current[curIdxRef.current];
                  s.flying = false;
                  s.angle = -Math.PI / 2;
                  s.x = pl.x;
                  s.y = pl.y - pl.orbitR;
                  sound.playBreak();
                  haptics.impact();
                  particlesRef.current.burst(bh.x, bh.y, '#A855F7', 16, 120);
                  particlesRef.current.popup(pl.x, pl.y - 45, 'VOID RESCUE!', '#C084FC');
                } else {
                  finishGame();
                }
                break;
              }
            }
          }

          // System Sun / Star Burn Field Hazard (must NOT enter the Sun's scorching corona!)
          if (!trappedByHazard) {
            for (const st of starsRef.current) {
              const d = Math.hypot(st.x - s.x, st.y - s.y);
              if (d < st.burnR) {
                trappedByHazard = true;
                if (shieldsRef.current > 0) {
                  shieldsRef.current -= 1;
                  setShields(shieldsRef.current);
                  const pl = planetsRef.current[curIdxRef.current];
                  s.flying = false;
                  s.angle = -Math.PI / 2;
                  s.x = pl.x;
                  s.y = pl.y - pl.orbitR;
                  sound.playExplosion();
                  haptics.error();
                  particlesRef.current.burst(s.x, s.y, '#F97316', 18, 130);
                  particlesRef.current.popup(pl.x, pl.y - 45, 'SOLAR BURN!', '#FB923C');
                } else {
                  particlesRef.current.burst(s.x, s.y, '#F97316', 24, 150);
                  particlesRef.current.popup(st.x, st.y - 30, 'BURNT BY THE SUN!', '#EF4444');
                  finishGame();
                }
                break;
              }
            }
          }

          if (trappedByHazard) {
            if (isLobbyRef.current) {
              reportLobbyLive({ x: Math.round(s.x), y: Math.round(s.y), s: sectorRef.current, p: s.flying ? 2 : 1, t: scoreRef.current });
            }
          } else {
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            if (Math.random() < 0.65) particlesRef.current.trail(s.x, s.y, '#38BDF8', 2.4);
            for (const cr of crystalsRef.current) {
              if (!cr.got && Math.hypot(s.x - cr.x, s.y - cr.y) < 24) {
                cr.got = true;
                if (cr.kind === 'wormhole') {
                  scoreRef.current += 110;
                  shieldsRef.current = Math.min(3, shieldsRef.current + 1);
                  setShields(shieldsRef.current);
                  s.vx *= 1.12;
                  s.vy *= 1.12;
                  sound.playPowerUp();
                  haptics.win();
                  particlesRef.current.burst(cr.x, cr.y, '#E879F9', 18, 125);
                  particlesRef.current.popup(cr.x, cr.y - 14, 'SYSTEM WARP +110', '#F0ABFC');
                } else if (cr.kind === 'warp') {
                  scoreRef.current += 80;
                  shieldsRef.current = Math.min(3, shieldsRef.current + 1);
                  setShields(shieldsRef.current);
                  sound.playPowerUp();
                  haptics.powerUp();
                  particlesRef.current.burst(cr.x, cr.y, '#22D3EE', 16, 115);
                  particlesRef.current.popup(cr.x, cr.y - 14, 'WARP +80', '#22D3EE');
                } else {
                  scoreRef.current += 45;
                  sound.playScore();
                  particlesRef.current.burst(cr.x, cr.y, '#FACC15', 12, 90);
                  particlesRef.current.popup(cr.x, cr.y - 12, '+45', '#FDE047');
                }
                setScore(scoreRef.current);
              }
            }
            // Asteroid hazard collision during flight
            for (const ast of asteroidsRef.current) {
              const ax = ast.cx + Math.cos(ast.ang) * ast.orbR;
              const ay = ast.cy + Math.sin(ast.ang) * ast.orbR;
              if (Math.hypot(s.x - ax, s.y - ay) < ast.r + 7) {
                if (shieldsRef.current > 0) {
                  shieldsRef.current -= 1;
                  setShields(shieldsRef.current);
                  const pl = planetsRef.current[curIdxRef.current];
                  s.flying = false;
                  s.angle = -Math.PI / 2;
                  s.x = pl.x;
                  s.y = pl.y - pl.orbitR;
                  sound.playBreak();
                  haptics.impact();
                  particlesRef.current.burst(ax, ay, '#F97316', 14, 110);
                  particlesRef.current.popup(pl.x, pl.y - 45, 'IMPACT RESCUE!', '#FB923C');
                } else {
                  finishGame();
                }
                break;
              }
            }
            for (let i = curIdxRef.current + 1; i < planetsRef.current.length; i++) {
              const pl = planetsRef.current[i];
              if (Math.hypot(s.x - pl.x, s.y - pl.y) <= pl.orbitR + 12) {
                const prevSys = planetsRef.current[curIdxRef.current]?.systemIdx ?? 0;
                curIdxRef.current = i;
                s.flying = false;
                s.angle = Math.atan2(s.y - pl.y, s.x - pl.x);
                const pts = pl.pulsar ? 90 : pl.reverses ? 75 : 65;
                scoreRef.current += pts;
                sectorRef.current = i + 1;
                const sysInfo = STAR_SYSTEMS[Math.min(STAR_SYSTEMS.length - 1, pl.systemIdx)];
                setSystemName(sysInfo.name);
                if (i % 3 === 0) {
                  shieldsRef.current = Math.min(3, shieldsRef.current + 1);
                  setShields(shieldsRef.current);
                }
                setScore(scoreRef.current);
                setSector(sectorRef.current);
                sound.playPowerUp();
                haptics.win();
                particlesRef.current.burst(pl.x, pl.y, pl.color, 14, 100);
                if (pl.systemIdx > prevSys) {
                  particlesRef.current.popup(pl.x, pl.y - 42, `ENTERED ${sysInfo.name}!`, '#FDE047');
                } else if (pl.pulsar) {
                  particlesRef.current.popup(pl.x, pl.y - 36, 'PULSAR +90', '#FCD34D');
                } else if (pl.reverses) {
                  particlesRef.current.popup(pl.x, pl.y - 36, 'REVERSING ⇄', '#F472B6');
                }
                addPlanets(pl.y - 380);
                break;
              }
            }
            if (s.x < -30 || s.x > W + 30 || s.y < camYRef.current - 50 || s.y > camYRef.current + H + 50) {
              if (shieldsRef.current > 0) {
                shieldsRef.current -= 1;
                setShields(shieldsRef.current);
                const pl = planetsRef.current[curIdxRef.current];
                s.flying = false;
                s.angle = -Math.PI / 2;
                s.x = pl.x;
                s.y = pl.y - pl.orbitR;
                sound.playBreak();
                haptics.impact();
                particlesRef.current.popup(pl.x, pl.y - 45, 'RESCUE!', '#38BDF8');
              } else {
                finishGame();
              }
            }
          }
        }
        if (isLobbyRef.current) {
          reportLobbyLive({ x: Math.round(s.x), y: Math.round(s.y), s: sectorRef.current, p: s.flying ? 2 : 1, t: scoreRef.current });
        }
      }
      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        const space = ctx.createLinearGradient(0, 0, 0, H);
        space.addColorStop(0, '#040211');
        space.addColorStop(0.5, '#130730');
        space.addColorStop(1, '#060314');
        ctx.fillStyle = space;
        ctx.fillRect(0, 0, W, H);
        const neb = ctx.createRadialGradient(W * 0.72, H * 0.3, 12, W * 0.72, H * 0.3, 170);
        neb.addColorStop(0, 'rgba(168, 85, 247, 0.28)');
        neb.addColorStop(0.55, 'rgba(56, 189, 248, 0.10)');
        neb.addColorStop(1, 'rgba(7, 4, 21, 0)');
        ctx.fillStyle = neb;
        ctx.fillRect(0, 0, W, H);

        // Multi-layer Starfield parallax
        for (let i = 0; i < 36; i++) {
          const sx = (i * 67 + 19) % W;
          const sy = ((i * 89 - camYRef.current * (i % 2 === 0 ? 0.22 : 0.38)) % H + H) % H;
          ctx.fillStyle = i % 5 === 0 ? 'rgba(186, 230, 253, 0.85)' : 'rgba(255,255,255,0.48)';
          ctx.fillRect(sx, sy, (i % 2) + 1, (i % 2) + 1);
        }

        ctx.save();
        ctx.translate(0, -camYRef.current);

        // Blazing System Sun / Star Hazard with Corona & Burn Field Warning Ring
        for (const st of starsRef.current) {
          if (st.y < camYRef.current - 95 || st.y > camYRef.current + H + 95) continue;
          const sunGlow = ctx.createRadialGradient(st.x, st.y, st.coreR * 0.5, st.x, st.y, st.burnR + 14);
          sunGlow.addColorStop(0, `${st.starCol}FF`);
          sunGlow.addColorStop(0.45, `${st.glowCol}66`);
          sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = sunGlow;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.burnR + 14, 0, Math.PI * 2);
          ctx.fill();

          // Burn danger ring
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.85)';
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.burnR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // Pulsing jagged solar flares
          ctx.save();
          ctx.translate(st.x, st.y);
          ctx.rotate(elapsedRef.current * 0.8);
          ctx.fillStyle = st.glowCol;
          for (let f = 0; f < 10; f++) {
            const ang = (f / 10) * Math.PI * 2;
            const flareLen = st.coreR + 7 + Math.sin(elapsedRef.current * 6 + f) * 3;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ang - 0.16) * st.coreR, Math.sin(ang - 0.16) * st.coreR);
            ctx.lineTo(Math.cos(ang) * flareLen, Math.sin(ang) * flareLen);
            ctx.lineTo(Math.cos(ang + 0.16) * st.coreR, Math.sin(ang + 0.16) * st.coreR);
            ctx.closePath();
            ctx.fill();
          }
          ctx.restore();

          ctx.fillStyle = st.starCol;
          ctx.beginPath();
          ctx.arc(st.x, st.y, st.coreR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(st.x - 4, st.y - 4, st.coreR * 0.42, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FED7AA';
          ctx.font = '800 8px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`🔥 ${st.starName}`, st.x, st.y + st.burnR + 11);
        }

        // Black Holes (Event Horizon + Accretion Spiral + Strong Gravity Pull Field)
        for (const bh of blackholesRef.current) {
          if (bh.y < camYRef.current - 110 || bh.y > camYRef.current + H + 110) continue;
          const well = ctx.createRadialGradient(bh.x, bh.y, bh.coreR, bh.x, bh.y, bh.pullR);
          well.addColorStop(0, 'rgba(168, 85, 247, 0.48)');
          well.addColorStop(0.5, 'rgba(236, 72, 153, 0.16)');
          well.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = well;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.pullR, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = bh.grazed ? 'rgba(192, 132, 252, 0.28)' : 'rgba(232, 121, 249, 0.52)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.pullR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.save();
          ctx.translate(bh.x, bh.y);
          ctx.rotate(bh.spin);
          for (let arm = 0; arm < 3; arm++) {
            const startA = arm * ((Math.PI * 2) / 3);
            ctx.strokeStyle = arm % 2 === 0 ? 'rgba(244, 114, 182, 0.85)' : 'rgba(168, 85, 247, 0.85)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, bh.coreR + 8 + arm * 3.5, startA, startA + 1.55);
            ctx.stroke();
          }
          ctx.restore();

          ctx.strokeStyle = '#FB923C';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.coreR + 1.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#020107';
          ctx.beginPath();
          ctx.arc(bh.x, bh.y, bh.coreR, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let i = 0; i < planetsRef.current.length; i++) {
          const pl = planetsRef.current[i];
          if (pl.y < camYRef.current - 75 || pl.y > camYRef.current + H + 75) continue;
          const isNext = i === curIdxRef.current + 1;
          const flipWarn = pl.reverses && pl.flipTimer < 0.85;

          if (pl.driftAmp > 0) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(pl.baseX - pl.driftAmp, pl.y);
            ctx.lineTo(pl.baseX + pl.driftAmp, pl.y);
            ctx.stroke();
          }

          ctx.strokeStyle = flipWarn
            ? '#F43F5E'
            : pl.reverses
              ? 'rgba(244, 114, 182, 0.68)'
              : isNext
                ? 'rgba(56,189,248,0.82)'
                : 'rgba(255,255,255,0.20)';
          ctx.lineWidth = isNext || flipWarn ? 2.2 : 1.5;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(pl.x, pl.y, pl.orbitR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          for (let a = 0; a < 2; a++) {
            const ang = a * Math.PI + elapsedRef.current * pl.dir * 0.5;
            const ox = pl.x + Math.cos(ang) * pl.orbitR;
            const oy = pl.y + Math.sin(ang) * pl.orbitR;
            const tang = ang + pl.dir * (Math.PI / 2);
            ctx.save();
            ctx.translate(ox, oy);
            ctx.rotate(tang);
            ctx.fillStyle = flipWarn ? '#FB7185' : pl.reverses ? '#F472B6' : '#7DD3FC';
            ctx.beginPath();
            ctx.moveTo(4.5, 0);
            ctx.lineTo(-3, -3.2);
            ctx.lineTo(-3, 3.2);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          if (pl.reverses) {
            const frac = Math.max(0, Math.min(1, pl.flipTimer / pl.flipPeriod));
            ctx.strokeStyle = flipWarn ? '#FB7185' : 'rgba(244, 114, 182, 0.55)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pl.x, pl.y, pl.r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
            ctx.stroke();
          }

          const halo = ctx.createRadialGradient(pl.x, pl.y, pl.r * 0.8, pl.x, pl.y, pl.r + (pl.pulsar ? 15 : 10));
          halo.addColorStop(0, `${pl.color}66`);
          halo.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(pl.x, pl.y, pl.r + (pl.pulsar ? 15 : 10), 0, Math.PI * 2);
          ctx.fill();

          const pg = ctx.createRadialGradient(pl.x - 6, pl.y - 6, 3, pl.x, pl.y, pl.r);
          pg.addColorStop(0, '#FFFFFF');
          pg.addColorStop(0.35, pl.color);
          pg.addColorStop(1, '#0F172A');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2);
          ctx.fill();

          if (pl.ringed) {
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.55)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(pl.x, pl.y, pl.r + 11, 6, -0.35, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
            ctx.beginPath();
            ctx.arc(pl.x + 5, pl.y + 4, 4, 0, Math.PI * 2);
            ctx.arc(pl.x - 6, pl.y + 5, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }

          if (pl.reverses) {
            ctx.fillStyle = flipWarn ? '#FFE4E6' : '#FDF2F8';
            ctx.font = 'bold 11px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(flipWarn ? '!' : '⇄', pl.x, pl.y);
          } else if (pl.pulsar) {
            ctx.fillStyle = '#FEF08A';
            ctx.font = 'bold 11px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('✦', pl.x, pl.y);
          }
        }

        for (const ast of asteroidsRef.current) {
          const ax = ast.cx + Math.cos(ast.ang) * ast.orbR;
          const ay = ast.cy + Math.sin(ast.ang) * ast.orbR;
          if (ay < camYRef.current - 40 || ay > camYRef.current + H + 40) continue;
          ctx.fillStyle = '#78716C';
          ctx.strokeStyle = '#FCA5A5';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(ax, ay, ast.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#44403C';
          ctx.beginPath();
          ctx.arc(ax - 2, ay - 2, 2.4, 0, Math.PI * 2);
          ctx.fill();
        }

        for (const cr of crystalsRef.current) {
          if (cr.got) continue;
          if (cr.kind === 'wormhole') {
            ctx.save();
            ctx.translate(cr.x, cr.y);
            ctx.rotate(elapsedRef.current * 4);
            ctx.strokeStyle = '#E879F9';
            ctx.lineWidth = 3;
            ctx.setLineDash([7, 4]);
            ctx.beginPath();
            ctx.arc(0, 0, 13, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.strokeStyle = '#22D3EE';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, 7, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (cr.kind === 'warp') {
            ctx.strokeStyle = '#22D3EE';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(cr.x, cr.y, 11, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = '#A5F3FC';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cr.x, cr.y, 6, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = '#FACC15';
            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.moveTo(cr.x, cr.y - 8);
            ctx.lineTo(cr.x + 7, cr.y);
            ctx.lineTo(cr.x, cr.y + 8);
            ctx.lineTo(cr.x - 7, cr.y);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          }
        }

        const s = shipRef.current;
        const curPl = planetsRef.current[curIdxRef.current];
        const heading = s.flying
          ? Math.atan2(s.vy, s.vx)
          : s.angle + (curPl?.dir ?? 1) * (Math.PI / 2);

        if (!s.flying) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x + Math.cos(heading) * 68, s.y + Math.sin(heading) * 68);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(heading);
        ctx.fillStyle = s.flying ? '#38BDF8' : '#A855F7';
        ctx.beginPath();
        ctx.moveTo(-7, -3);
        ctx.lineTo(-15 - Math.sin(elapsedRef.current * 30) * 3, 0);
        ctx.lineTo(-7, 3);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#A855F7';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(11, 0);
        ctx.lineTo(-6, -8);
        ctx.lineTo(-3, 0);
        ctx.lineTo(-6, 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(2, 0, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (isLobbyRef.current && oppLiveRef.current && oppLiveRef.current.p !== 0) {
          drawLobbyRivalMarker(ctx, oppLiveRef.current.x, oppLiveRef.current.y, lobbyRoleRef.current, oppNameRef.current, {
            shape: 'orb',
            viewTop: camYRef.current,
            viewHeight: H,
          });
        }
        particlesRef.current.draw(ctx);
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [addPlanets, finishGame, reportLobbyLive]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : score >= 260}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-1.5 text-xs font-mono">
          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10px]">{systemName}</span>
          <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold text-[10px]">P{sector}</span>
          <span className="text-sky-300 font-bold">×{shields}</span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2.5 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-purple-300 text-center">
          Escape Black Hole Drag · Avoid System Suns 🔥 · Cross Star Systems!
        </div>
        <canvas
          ref={canvasRef}
          onPointerDown={launch}
          className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none cursor-pointer"
        />
        <button
          type="button"
          onPointerDown={(e) => { e.preventDefault(); launch(); }}
          className="w-full max-w-[340px] min-h-[46px] rounded-xl bg-purple-600 active:bg-purple-500 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Rocket className="w-4 h-4" /> Launch / Course Boost (Z)
        </button>
      </div>
    </GameLayout>
  );
}
