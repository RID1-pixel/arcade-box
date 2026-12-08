import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, KeyRound } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { HoldButton } from '../../utils/multiTouch';
import { ParticleSystem } from '../../utils/particles';
import { createSeededRng } from '../../utils/seededRng';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { ControlModeToggle, JoystickVector, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const CANVAS_SIZE = 324;
const MAX_LEVEL = 10;

interface Cell {
  top: boolean;
  right: boolean;
  bottom: boolean;
  left: boolean;
}

function generateMaze(
  cols: number,
  rows: number,
  lvl: number,
  rng: () => number = Math.random
): Cell[][] {
  const grid: Cell[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({ top: true, right: true, bottom: true, left: true }))
  );
  const visited: boolean[][] = Array.from({ length: rows }, () => Array(cols).fill(false));
  const stack: { x: number; y: number }[] = [{ x: 0, y: 0 }];
  visited[0][0] = true;

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const neighbors: { x: number; y: number; dir: 'top' | 'right' | 'bottom' | 'left' }[] = [];
    if (cur.y > 0 && !visited[cur.y - 1][cur.x]) neighbors.push({ x: cur.x, y: cur.y - 1, dir: 'top' });
    if (cur.x < cols - 1 && !visited[cur.y][cur.x + 1]) neighbors.push({ x: cur.x + 1, y: cur.y, dir: 'right' });
    if (cur.y < rows - 1 && !visited[cur.y + 1][cur.x]) neighbors.push({ x: cur.x, y: cur.y + 1, dir: 'bottom' });
    if (cur.x > 0 && !visited[cur.y][cur.x - 1]) neighbors.push({ x: cur.x - 1, y: cur.y, dir: 'left' });

    if (neighbors.length === 0) {
      stack.pop();
    } else {
      const pick = neighbors[Math.floor(rng() * neighbors.length)];
      if (pick.dir === 'top') {
        grid[cur.y][cur.x].top = false;
        grid[pick.y][pick.x].bottom = false;
      } else if (pick.dir === 'right') {
        grid[cur.y][cur.x].right = false;
        grid[pick.y][pick.x].left = false;
      } else if (pick.dir === 'bottom') {
        grid[cur.y][cur.x].bottom = false;
        grid[pick.y][pick.x].top = false;
      } else {
        grid[cur.y][cur.x].left = false;
        grid[pick.y][pick.x].right = false;
      }
      visited[pick.y][pick.x] = true;
      stack.push({ x: pick.x, y: pick.y });
    }
  }

  // Progressively braid dead-ends into misleading multi-route loops from Level 2+
  if (lvl >= 2) {
    const braidChance = Math.min(0.45, 0.12 + lvl * 0.035);
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const c = grid[y][x];
        const walls = [c.top, c.right, c.bottom, c.left].filter(Boolean).length;
        if (walls >= 3 && rng() < braidChance) {
          const candidates: ('top' | 'right' | 'bottom' | 'left')[] = [];
          if (c.top) candidates.push('top');
          if (c.right) candidates.push('right');
          if (c.bottom) candidates.push('bottom');
          if (c.left) candidates.push('left');
          const dir = candidates[Math.floor(rng() * candidates.length)];
          if (dir === 'top') {
            grid[y][x].top = false;
            grid[y - 1][x].bottom = false;
          } else if (dir === 'right') {
            grid[y][x].right = false;
            grid[y][x + 1].left = false;
          } else if (dir === 'bottom') {
            grid[y][x].bottom = false;
            grid[y + 1][x].top = false;
          } else {
            grid[y][x].left = false;
            grid[y][x - 1].right = false;
          }
        }
      }
    }
  }
  return grid;
}

function nextMazeStep(
  grid: Cell[][],
  n: number,
  from: { x: number; y: number },
  to: { x: number; y: number }
): { x: number; y: number } {
  if (from.x === to.x && from.y === to.y) return from;
  const key = (x: number, y: number) => y * n + x;
  const visited = new Uint8Array(n * n);
  const parent = new Int32Array(n * n).fill(-1);
  const queue: number[] = [key(from.x, from.y)];
  visited[key(from.x, from.y)] = 1;
  const targetKey = key(to.x, to.y);
  let head = 0;

  while (head < queue.length) {
    const curK = queue[head++];
    if (curK === targetKey) break;
    const cx = curK % n;
    const cy = Math.floor(curK / n);
    const c = grid[cy][cx];
    const nexts: { nx: number; ny: number; open: boolean }[] = [
      { nx: cx, ny: cy - 1, open: !c.top && cy > 0 },
      { nx: cx + 1, ny: cy, open: !c.right && cx < n - 1 },
      { nx: cx, ny: cy + 1, open: !c.bottom && cy < n - 1 },
      { nx: cx - 1, ny: cy, open: !c.left && cx > 0 },
    ];
    for (const step of nexts) {
      if (!step.open) continue;
      const nk = key(step.nx, step.ny);
      if (!visited[nk]) {
        visited[nk] = 1;
        parent[nk] = curK;
        queue.push(nk);
      }
    }
  }

  let cur = targetKey;
  if (parent[cur] === -1) return from;
  const startK = key(from.x, from.y);
  while (parent[cur] !== -1 && parent[cur] !== startK) {
    cur = parent[cur];
  }
  return { x: cur % n, y: Math.floor(cur / n) };
}

interface MazeSentinel {
  x: number;
  y: number;
  dir: 1 | -1;
  axis: 'x' | 'y';
  stepAccum: number;
}

export function MazeRunnerGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(
    lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty
  );
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const isTourneyRef = useRef(Boolean(tournamentMatch) && !lobbyMatch);
  isTourneyRef.current = Boolean(tournamentMatch) && !lobbyMatch;
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [level, setLevel] = useState(1);
  const [gemsCollected, setGemsCollected] = useState(0);
  const [hasKey, setHasKey] = useState(true);
  const [timeLeft, setTimeLeft] = useState(60);
  const [wonAll, setWonAll] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const mazeRef = useRef<Cell[][]>([]);
  const gridSizeRef = useRef(8);
  const playerRef = useRef({ x: 0, y: 0 });
  const visualPlayerRef = useRef({ x: 0, y: 0 });
  const aiRef = useRef({ x: 0, y: 0, score: 0, stepAccum: 0, finishedLevel: false });
  const visualAiRef = useRef({ x: 0, y: 0 });
  const oppRunnerRef = useRef({ x: 0, y: 0, level: 1, hasData: false });
  const visualOppRef = useRef({ x: 0, y: 0 });
  const gemsRef = useRef<{ x: number; y: number; collected: boolean }[]>([]);
  const gateKeyRef = useRef<{ x: number; y: number; collected: boolean } | null>(null);
  const portalsRef = useRef<{ ax: number; ay: number; bx: number; by: number; cooldown: number } | null>(null);
  const sentinelsRef = useRef<MazeSentinel[]>([]);
  const shockCdRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const holdDirRef = useRef<'UP' | 'DOWN' | 'LEFT' | 'RIGHT' | null>(null);
  const joyCooldownRef = useRef(0);

  const levelRef = useRef(1);
  const scoreRef = useRef(0);
  const timeLeftRef = useRef(60);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  stateRef.current = gameState;

  const setupLevel = useCallback(
    (lvl: number, resetClock = false) => {
      const rng = lobbyMatch
        ? createSeededRng(`${lobbyMatch.roomId}:maze:${lobbyMatch.matchRound}:lvl:${lvl}`)
        : Math.random;
      const size = Math.min(19, 7 + lvl);
      gridSizeRef.current = size;
      const grid = generateMaze(size, size, lvl, rng);
      mazeRef.current = grid;
      playerRef.current = { x: 0, y: 0 };
      visualPlayerRef.current = { x: 0, y: 0 };
      aiRef.current = { ...aiRef.current, x: 0, y: 0, stepAccum: 0, finishedLevel: false };
      visualAiRef.current = { x: 0, y: 0 };
      shockCdRef.current = 0;

      // Always place 3 distinct reachable gems spread across different quadrants
      const gems: { x: number; y: number; collected: boolean }[] = [];
      const mid = Math.floor(size / 2);
      const regions = [
        { minX: 1, maxX: Math.max(1, mid), minY: 0, maxY: Math.max(1, mid) },
        { minX: Math.max(1, mid), maxX: size - 2, minY: 0, maxY: Math.max(1, mid) },
        { minX: 0, maxX: Math.max(1, mid), minY: Math.max(1, mid), maxY: size - 1 },
      ];
      for (const reg of regions) {
        for (let attempt = 0; attempt < 25; attempt++) {
          const gx = reg.minX + Math.floor(rng() * (reg.maxX - reg.minX + 1));
          const gy = reg.minY + Math.floor(rng() * (reg.maxY - reg.minY + 1));
          if ((gx === 0 && gy === 0) || (gx === size - 1 && gy === size - 1)) continue;
          if (!gems.some((g) => g.x === gx && g.y === gy)) {
            gems.push({ x: gx, y: gy, collected: false });
            break;
          }
        }
      }
      while (gems.length < 3) {
        const gx = 1 + Math.floor(rng() * (size - 2));
        const gy = 1 + Math.floor(rng() * (size - 2));
        if (!gems.some((g) => g.x === gx && g.y === gy)) {
          gems.push({ x: gx, y: gy, collected: false });
        }
      }
      gemsRef.current = gems;
      setGemsCollected(0);

      // Level 4+: Locked Exit Gate requiring a Security Key in an off-diagonal wing
      if (lvl >= 4) {
        const kx = lvl % 2 === 0 ? size - 2 : 1;
        const ky = lvl % 2 === 0 ? 1 : size - 2;
        gateKeyRef.current = { x: kx, y: ky, collected: false };
        setHasKey(false);
      } else {
        gateKeyRef.current = null;
        setHasKey(true);
      }

      // Level 6+: Paired Warp Portals across opposing corners
      if (lvl >= 6) {
        portalsRef.current = {
          ax: 1,
          ay: size - 2,
          bx: size - 2,
          by: 1,
          cooldown: 0,
        };
      } else {
        portalsRef.current = null;
      }

      // Level 3+: Patrolling Sentinel Drones
      const sCount = lvl >= 8 ? 3 : lvl >= 5 ? 2 : lvl >= 3 ? 1 : 0;
      const sentinels: MazeSentinel[] = [];
      for (let s = 0; s < sCount; s++) {
        const sx = Math.max(2, Math.min(size - 2, Math.floor(size * (0.35 + s * 0.25))));
        const sy = Math.max(2, Math.min(size - 2, Math.floor(size * (0.65 - s * 0.18))));
        sentinels.push({
          x: sx,
          y: sy,
          dir: s % 2 === 0 ? 1 : -1,
          axis: s % 2 === 0 ? 'x' : 'y',
          stepAccum: 0,
        });
      }
      sentinelsRef.current = sentinels;

      levelRef.current = lvl;
      if (resetClock) {
        timeLeftRef.current = 60;
      } else {
        timeLeftRef.current += 10;
      }
      setLevel(lvl);
      setTimeLeft(timeLeftRef.current);
    },
    [lobbyMatch]
  );

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      setWonAll(won);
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
        gameId: 'mazerunner',
        score: scoreRef.current,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== CANVAS_SIZE * dpr || canvas.height !== CANVAS_SIZE * dpr) {
      canvas.width = CANVAS_SIZE * dpr;
      canvas.height = CANVAS_SIZE * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = ctx.createLinearGradient(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    bg.addColorStop(0, levelRef.current >= 7 ? '#09071C' : '#050C1B');
    bg.addColorStop(1, levelRef.current >= 7 ? '#160B2E' : '#091832');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    const glow = ctx.createRadialGradient(CANVAS_SIZE / 2, CANVAS_SIZE / 2, 16, CANVAS_SIZE / 2, CANVAS_SIZE / 2, CANVAS_SIZE * 0.7);
    glow.addColorStop(0, levelRef.current >= 7 ? 'rgba(168, 85, 247, 0.14)' : 'rgba(6, 182, 212, 0.12)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    const n = gridSizeRef.current;
    const cell = CANVAS_SIZE / n;
    const grid = mazeRef.current;
    if (!grid.length) return;

    // Exit portal at bottom-right (locked amber-red until key collected on Level 4+)
    const gateUnlocked = !gateKeyRef.current || gateKeyRef.current.collected;
    ctx.fillStyle = gateUnlocked ? 'rgba(16, 185, 129, 0.28)' : 'rgba(245, 158, 11, 0.24)';
    ctx.fillRect((n - 1) * cell + 2, (n - 1) * cell + 2, cell - 4, cell - 4);
    ctx.fillStyle = gateUnlocked ? '#10B981' : '#F59E0B';
    ctx.beginPath();
    ctx.arc((n - 0.5) * cell, (n - 0.5) * cell, cell * 0.28, 0, Math.PI * 2);
    ctx.fill();
    if (!gateUnlocked) {
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Paired Teleport Pads (Level 6+)
    const prt = portalsRef.current;
    if (prt) {
      for (const [px, py] of [
        [prt.ax, prt.ay],
        [prt.bx, prt.by],
      ]) {
        const cx = (px + 0.5) * cell;
        const cy = (py + 0.5) * cell;
        ctx.strokeStyle = '#E879F9';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(232, 121, 249, 0.25)';
        ctx.fill();
      }
    }

    // Security Key (Level 4+)
    const gKey = gateKeyRef.current;
    if (gKey && !gKey.collected) {
      const kx = (gKey.x + 0.5) * cell;
      const ky = (gKey.y + 0.5) * cell;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(kx - cell * 0.1, ky, cell * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(kx + cell * 0.24, ky);
      ctx.lineTo(kx + cell * 0.24, ky + cell * 0.12);
      ctx.stroke();
    }

    // Gems
    for (const g of gemsRef.current) {
      if (g.collected) continue;
      const cx = (g.x + 0.5) * cell;
      const cy = (g.y + 0.5) * cell;
      const r = cell * 0.26;
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy);
      ctx.lineTo(cx, cy + r);
      ctx.lineTo(cx - r, cy);
      ctx.closePath();
      ctx.fill();
    }

    // Maze walls
    ctx.strokeStyle = levelRef.current >= 7 ? '#C084FC' : '#06B6D4';
    ctx.lineWidth = Math.max(1.6, 3.2 - n * 0.08);
    ctx.lineCap = 'round';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const c = grid[y][x];
        const px = x * cell;
        const py = y * cell;
        if (c.top) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px + cell, py);
          ctx.stroke();
        }
        if (c.right) {
          ctx.beginPath();
          ctx.moveTo(px + cell, py);
          ctx.lineTo(px + cell, py + cell);
          ctx.stroke();
        }
        if (c.bottom) {
          ctx.beginPath();
          ctx.moveTo(px, py + cell);
          ctx.lineTo(px + cell, py + cell);
          ctx.stroke();
        }
        if (c.left) {
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px, py + cell);
          ctx.stroke();
        }
      }
    }

    // Patrolling Laser Sentinel Drones (Level 3+)
    for (const st of sentinelsRef.current) {
      const sx = (st.x + 0.5) * cell;
      const sy = (st.y + 0.5) * cell;
      const r = cell * 0.28;
      ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
      ctx.beginPath();
      ctx.arc(sx, sy, r * 1.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r, sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FECDD3';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Same-map Opponent Orb (Lobby live PvP OR Tournament AI)
    if (isLobbyRef.current) {
      const opp = oppRunnerRef.current;
      if (opp.hasData && opp.level === levelRef.current) {
        const vo = visualOppRef.current;
        const ox = (vo.x + 0.5) * cell;
        const oy = (vo.y + 0.5) * cell;
        const oppIsRed = lobbyRoleRef.current === 'host';
        ctx.fillStyle = oppIsRed ? '#F43F5E' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(ox, oy, cell * 0.27, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = oppIsRed ? '#FECDD3' : '#BAE6FD';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = oppIsRed ? '#FECDD3' : '#BAE6FD';
        ctx.font = `bold ${Math.max(8, Math.round(cell * 0.28))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(oppIsRed ? 'RIVAL' : 'HOST', ox, oy - cell * 0.34);
      }
    } else if (isTourneyRef.current) {
      const vai = visualAiRef.current;
      const ax = (vai.x + 0.5) * cell;
      const ay = (vai.y + 0.5) * cell;
      ctx.fillStyle = '#A855F7';
      ctx.beginPath();
      ctx.arc(ax, ay, cell * 0.27, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#F3E8FF';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#E9D5FF';
      ctx.font = `bold ${Math.max(8, Math.round(cell * 0.28))}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('AI', ax, ay - cell * 0.34);
    }

    // Player orb
    const vp = visualPlayerRef.current;
    ctx.fillStyle = shockCdRef.current > 0
      ? '#FCA5A5'
      : isLobbyRef.current
        ? lobbyRoleRef.current === 'guest'
          ? '#F43F5E'
          : '#38BDF8'
        : '#38BDF8';
    ctx.beginPath();
    ctx.arc((vp.x + 0.5) * cell, (vp.y + 0.5) * cell, cell * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    particlesRef.current.draw(ctx);
  }, []);

  const movePlayer = useCallback(
    (dir: 'UP' | 'DOWN' | 'LEFT' | 'RIGHT') => {
      if (stateRef.current !== 'PLAYING') return;
      const p = playerRef.current;
      const grid = mazeRef.current;
      const n = gridSizeRef.current;
      const c = grid[p.y][p.x];
      let moved = false;

      if (dir === 'UP' && !c.top && p.y > 0) {
        p.y -= 1;
        moved = true;
      } else if (dir === 'DOWN' && !c.bottom && p.y < n - 1) {
        p.y += 1;
        moved = true;
      } else if (dir === 'LEFT' && !c.left && p.x > 0) {
        p.x -= 1;
        moved = true;
      } else if (dir === 'RIGHT' && !c.right && p.x < n - 1) {
        p.x += 1;
        moved = true;
      }

      if (!moved) return;
      haptics.move();
      sound.playMove();
      const cell = CANVAS_SIZE / n;

      // Key check (Level 4+)
      const gKey = gateKeyRef.current;
      if (gKey && !gKey.collected && gKey.x === p.x && gKey.y === p.y) {
        gKey.collected = true;
        setHasKey(true);
        scoreRef.current += 45;
        setScore(scoreRef.current);
        particlesRef.current.burst((p.x + 0.5) * cell, (p.y + 0.5) * cell, '#38BDF8', 14, 120, 0);
        particlesRef.current.popup((p.x + 0.5) * cell, p.y * cell, 'EXIT UNLOCKED!', '#7DD3FC');
        sound.playPowerUp();
        haptics.powerUp();
      }

      // Teleport Pad check (Level 6+)
      const prt = portalsRef.current;
      if (prt && prt.cooldown <= 0) {
        if (p.x === prt.ax && p.y === prt.ay) {
          p.x = prt.bx;
          p.y = prt.by;
          visualPlayerRef.current = { x: p.x, y: p.y };
          prt.cooldown = 1.0;
          particlesRef.current.burst((p.x + 0.5) * cell, (p.y + 0.5) * cell, '#E879F9', 14, 110, 0);
          particlesRef.current.popup((p.x + 0.5) * cell, p.y * cell, 'WARP!', '#F0ABFC');
          sound.playPowerUp();
        } else if (p.x === prt.bx && p.y === prt.by) {
          p.x = prt.ax;
          p.y = prt.ay;
          visualPlayerRef.current = { x: p.x, y: p.y };
          prt.cooldown = 1.0;
          particlesRef.current.burst((p.x + 0.5) * cell, (p.y + 0.5) * cell, '#E879F9', 14, 110, 0);
          particlesRef.current.popup((p.x + 0.5) * cell, p.y * cell, 'WARP!', '#F0ABFC');
          sound.playPowerUp();
        }
      }

      // Gem check
      for (const g of gemsRef.current) {
        if (!g.collected && g.x === p.x && g.y === p.y) {
          g.collected = true;
          scoreRef.current += 30;
          timeLeftRef.current += 4;
          setScore(scoreRef.current);
          setTimeLeft(timeLeftRef.current);
          setGemsCollected(gemsRef.current.filter((item) => item.collected).length);
          particlesRef.current.burst((p.x + 0.5) * cell, (p.y + 0.5) * cell, '#FACC15', 10, 110, 0);
          particlesRef.current.popup((p.x + 0.5) * cell, p.y * cell, '+30 +4s', '#FDE047');
          haptics.score();
          sound.playScore();
        }
      }

      // Exit check
      if (p.x === n - 1 && p.y === n - 1) {
        if (gateKeyRef.current && !gateKeyRef.current.collected) {
          particlesRef.current.popup((p.x + 0.5) * cell, p.y * cell, 'GRAB BLUE KEY!', '#FBBF24');
          sound.playError();
          haptics.tick();
        } else {
          const bonus = 80 + levelRef.current * 30;
          scoreRef.current += bonus;
          setScore(scoreRef.current);
          particlesRef.current.confetti((p.x + 0.5) * cell, (p.y + 0.5) * cell, 22);
          if (levelRef.current >= MAX_LEVEL) {
            if (isLobbyRef.current) {
              reportLobbyLive(
                { x: playerRef.current.x, y: playerRef.current.y, x2: levelRef.current, p: 0, t: scoreRef.current },
                true
              );
            }
            finishGame(true);
            return;
          }
          haptics.win();
          sound.playLevelUp();
          sound.playCrowdCheer('goal');
          particlesRef.current.popup(CANVAS_SIZE / 2, CANVAS_SIZE * 0.4, `MAZE ${levelRef.current + 1} · +10s!`, '#4ADE80');
          setupLevel(levelRef.current + 1, false);
        }
      }

      if (isLobbyRef.current) {
        reportLobbyLive(
          {
            x: playerRef.current.x,
            y: playerRef.current.y,
            x2: levelRef.current,
            p: 1,
            t: scoreRef.current,
          },
          true
        );
      }

      draw();
    },
    [draw, finishGame, reportLobbyLive, setupLevel]
  );

  const startGame = useCallback(() => {
    scoreRef.current = 0;
    aiRef.current = { x: 0, y: 0, score: 0, stepAccum: 0, finishedLevel: false };
    oppRunnerRef.current = { x: 0, y: 0, level: tournamentMatch?.level ?? 1, hasData: false };
    visualOppRef.current = { x: 0, y: 0 };
    setScore(0);
    setAiScore(0);
    setWonAll(false);
    particlesRef.current.clear();
    setupLevel(tournamentMatch?.level ?? 1, true);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    haptics.tap();
    sound.playTap();
    setGameState('PLAYING');
    if (isLobbyRef.current) {
      reportLobbyLive({ x: 0, y: 0, x2: tournamentMatch?.level ?? 1, p: 1, t: 0 }, true);
    }
    requestAnimationFrame(() => draw());
  }, [draw, reportLobbyLive, setupLevel, tournamentMatch?.level]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const t = window.setInterval(() => {
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) finishGame(false);
    }, 1000);
    return () => window.clearInterval(t);
  }, [finishGame, gameState]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      let needsDraw = false;

      if (portalsRef.current && portalsRef.current.cooldown > 0) {
        portalsRef.current.cooldown = Math.max(0, portalsRef.current.cooldown - dt);
      }
      if (shockCdRef.current > 0) {
        shockCdRef.current = Math.max(0, shockCdRef.current - dt);
        needsDraw = true;
      }

      // Smooth joystick & held-direction corridor movement
      joyCooldownRef.current = Math.max(0, joyCooldownRef.current - dt);
      const jx = joyVecRef.current.x;
      const jy = joyVecRef.current.y;
      if (holdDirRef.current && joyCooldownRef.current <= 0) {
        joyCooldownRef.current = 0.11;
        movePlayer(holdDirRef.current);
      } else if ((Math.abs(jx) > 0.35 || Math.abs(jy) > 0.35) && joyCooldownRef.current <= 0) {
        joyCooldownRef.current = 0.12;
        if (Math.abs(jx) > Math.abs(jy)) {
          movePlayer(jx > 0 ? 'RIGHT' : 'LEFT');
        } else {
          movePlayer(jy > 0 ? 'DOWN' : 'UP');
        }
      }

      // Patrol Sentinel Drones update
      const n = gridSizeRef.current;
      const cell = CANVAS_SIZE / n;
      for (const st of sentinelsRef.current) {
        st.stepAccum += dt;
        const stepRate = Math.max(0.28, 0.58 - levelRef.current * 0.025);
        if (st.stepAccum >= stepRate) {
          st.stepAccum = 0;
          const c = mazeRef.current[st.y]?.[st.x];
          if (c) {
            if (st.axis === 'x') {
              if (st.dir > 0 && !c.right && st.x < n - 1) st.x += 1;
              else if (st.dir < 0 && !c.left && st.x > 0) st.x -= 1;
              else {
                st.dir = (st.dir * -1) as 1 | -1;
                if (!c.bottom && st.y < n - 1) st.axis = 'y';
              }
            } else {
              if (st.dir > 0 && !c.bottom && st.y < n - 1) st.y += 1;
              else if (st.dir < 0 && !c.top && st.y > 0) st.y -= 1;
              else {
                st.dir = (st.dir * -1) as 1 | -1;
                if (!c.right && st.x < n - 1) st.axis = 'x';
              }
            }
          }
          needsDraw = true;
        }
        if (
          shockCdRef.current <= 0 &&
          playerRef.current.x === st.x &&
          playerRef.current.y === st.y
        ) {
          shockCdRef.current = 1.2;
          timeLeftRef.current = Math.max(1, timeLeftRef.current - 4);
          setTimeLeft(timeLeftRef.current);
          particlesRef.current.burst((st.x + 0.5) * cell, (st.y + 0.5) * cell, '#F43F5E', 12, 110, 0);
          particlesRef.current.popup((st.x + 0.5) * cell, st.y * cell, '-4s ZAP!', '#FB7185');
          sound.playError();
          haptics.error();
          needsDraw = true;
        }
      }

      // Same-map AI explorer step
      const ai = aiRef.current;
      if (isTourneyRef.current && !ai.finishedLevel && mazeRef.current.length > 0) {
        ai.stepAccum += dt;
        const stepInterval = Math.max(0.18, 0.44 - diffRef.current.aiSmartness * 0.24);
        if (ai.stepAccum >= stepInterval) {
          ai.stepAccum = 0;
          let target = { x: n - 1, y: n - 1 };
          if (diffRef.current.aiSmartness > 0.5) {
            const uncollected = gemsRef.current.filter((g) => !g.collected);
            if (uncollected.length > 0) {
              uncollected.sort(
                (a, b) =>
                  Math.abs(a.x - ai.x) + Math.abs(a.y - ai.y) - (Math.abs(b.x - ai.x) + Math.abs(b.y - ai.y))
              );
              const g = uncollected[0];
              if (Math.abs(g.x - ai.x) + Math.abs(g.y - ai.y) <= 5) {
                target = { x: g.x, y: g.y };
              }
            }
          }

          const c = mazeRef.current[ai.y][ai.x];
          if (Math.random() < diffRef.current.aiMistakeChance) {
            const options: { x: number; y: number }[] = [];
            if (!c.top && ai.y > 0) options.push({ x: ai.x, y: ai.y - 1 });
            if (!c.right && ai.x < n - 1) options.push({ x: ai.x + 1, y: ai.y });
            if (!c.bottom && ai.y < n - 1) options.push({ x: ai.x, y: ai.y + 1 });
            if (!c.left && ai.x > 0) options.push({ x: ai.x - 1, y: ai.y });
            if (options.length > 0) {
              const pick = options[Math.floor(Math.random() * options.length)];
              ai.x = pick.x;
              ai.y = pick.y;
            }
          } else {
            const next = nextMazeStep(mazeRef.current, n, ai, target);
            ai.x = next.x;
            ai.y = next.y;
          }

          for (const g of gemsRef.current) {
            if (!g.collected && g.x === ai.x && g.y === ai.y) {
              g.collected = true;
              ai.score += 30;
              setAiScore(ai.score);
              particlesRef.current.burst((ai.x + 0.5) * cell, (ai.y + 0.5) * cell, '#A855F7', 8, 90, 0);
            }
          }

          if (ai.x === n - 1 && ai.y === n - 1) {
            ai.finishedLevel = true;
            const bonus = 70 + levelRef.current * 22;
            ai.score += bonus;
            setAiScore(ai.score);
            particlesRef.current.popup((ai.x + 0.5) * cell, ai.y * cell, `AI +${bonus}`, '#E9D5FF');
          }
          needsDraw = true;
        }
      }

      const lerp = Math.min(1, dt * 24);
      const vp = visualPlayerRef.current;
      const tp = playerRef.current;
      if (Math.hypot(tp.x - vp.x, tp.y - vp.y) > 0.004) {
        vp.x += (tp.x - vp.x) * lerp;
        vp.y += (tp.y - vp.y) * lerp;
        needsDraw = true;
      } else {
        vp.x = tp.x;
        vp.y = tp.y;
      }

      if (isLobbyRef.current) {
        const oppLive = oppLiveRef.current;
        if (oppLive) {
          const prevLvl = oppRunnerRef.current.level;
          const nextLvl = oppLive.x2 ?? 1;
          oppRunnerRef.current = { x: oppLive.x, y: oppLive.y, level: nextLvl, hasData: true };
          if (nextLvl !== prevLvl) {
            visualOppRef.current = { x: oppLive.x, y: oppLive.y };
            needsDraw = true;
          }
          const vo = visualOppRef.current;
          if (Math.hypot(oppLive.x - vo.x, oppLive.y - vo.y) > 0.004) {
            vo.x += (oppLive.x - vo.x) * lerp;
            vo.y += (oppLive.y - vo.y) * lerp;
            needsDraw = true;
          } else {
            vo.x = oppLive.x;
            vo.y = oppLive.y;
          }
        }
      } else if (isTourneyRef.current) {
        const vai = visualAiRef.current;
        if (Math.hypot(ai.x - vai.x, ai.y - vai.y) > 0.004) {
          vai.x += (ai.x - vai.x) * lerp;
          vai.y += (ai.y - vai.y) * lerp;
          needsDraw = true;
        } else {
          vai.x = ai.x;
          vai.y = ai.y;
        }
      }

      if (particlesRef.current.particles.length > 0 || particlesRef.current.texts.length > 0) {
        particlesRef.current.update(dt);
        needsDraw = true;
      }
      if (needsDraw) draw();
      animId = requestAnimationFrame(tick);
    };
    animId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animId);
  }, [draw, gameState, movePlayer]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        movePlayer('UP');
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        movePlayer('DOWN');
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        movePlayer('LEFT');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        movePlayer('RIGHT');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [movePlayer, togglePause]);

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
    if (Math.abs(dx) < 16 && Math.abs(dy) < 16) return;
    if (Math.abs(dx) > Math.abs(dy)) movePlayer(dx > 0 ? 'RIGHT' : 'LEFT');
    else movePlayer(dy > 0 ? 'DOWN' : 'UP');
  };

  return (
    <GameLayout
      gameId="mazerunner"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      won={wonAll}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3.5">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Maze</p>
            <p className="font-mono text-base font-bold tabular-nums">
              {level}/{MAX_LEVEL}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Stars</p>
            <p className="font-mono text-base font-bold tabular-nums text-amber-400">
              {gemsCollected}/3
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p className="font-mono text-base font-bold tabular-nums">{timeLeft}s</p>
          </div>
          {level >= 4 && (
            <div className="text-center" title={hasKey ? 'Exit Gate Unlocked' : 'Find Golden Key'}>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Gate</p>
              <p className={`font-mono text-base font-bold flex items-center justify-center ${hasKey ? 'text-emerald-400' : 'text-amber-400 animate-pulse'}`}>
                <KeyRound className="w-4 h-4" />
              </p>
            </div>
          )}
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3.5">
        <div
          className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl touch-none"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <canvas
            ref={canvasRef}
            className="block w-[300px] h-[300px] sm:w-[324px] sm:h-[324px] rounded-xl"
          />
        </div>

        <div className="w-full max-w-[324px] flex items-center justify-between gap-4">
          {settings.controlMode === 'joystick' ? (
            <div className="flex-1 flex justify-start">
              <VirtualJoystick
                size={112}
                label="Navigate"
                onChange={(vec) => {
                  joyVecRef.current = vec;
                  if (Math.hypot(vec.x, vec.y) < 0.25) joyCooldownRef.current = 0;
                }}
              />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 w-48 mx-auto touch-none">
              <div />
              <HoldButton
                onHoldStart={() => {
                  movePlayer('UP');
                  holdDirRef.current = 'UP';
                  joyCooldownRef.current = 0.16;
                }}
                onHoldEnd={() => {
                  if (holdDirRef.current === 'UP') holdDirRef.current = null;
                }}
                className="min-h-[50px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-cyan-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move up"
              >
                <ArrowUp className="w-5 h-5" />
              </HoldButton>
              <div />
              <HoldButton
                onHoldStart={() => {
                  movePlayer('LEFT');
                  holdDirRef.current = 'LEFT';
                  joyCooldownRef.current = 0.16;
                }}
                onHoldEnd={() => {
                  if (holdDirRef.current === 'LEFT') holdDirRef.current = null;
                }}
                className="min-h-[50px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-cyan-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move left"
              >
                <ArrowLeft className="w-5 h-5" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => {
                  movePlayer('DOWN');
                  holdDirRef.current = 'DOWN';
                  joyCooldownRef.current = 0.16;
                }}
                onHoldEnd={() => {
                  if (holdDirRef.current === 'DOWN') holdDirRef.current = null;
                }}
                className="min-h-[50px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-cyan-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move down"
              >
                <ArrowDown className="w-5 h-5" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => {
                  movePlayer('RIGHT');
                  holdDirRef.current = 'RIGHT';
                  joyCooldownRef.current = 0.16;
                }}
                onHoldEnd={() => {
                  if (holdDirRef.current === 'RIGHT') holdDirRef.current = null;
                }}
                className="min-h-[50px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-cyan-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move right"
              >
                <ArrowRight className="w-5 h-5" />
              </HoldButton>
            </div>
          )}
          <ControlModeToggle />
        </div>
      </div>
    </GameLayout>
  );
}
