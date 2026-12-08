import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Compass, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { ParticleSystem } from '../../utils/particles';
import { createSeededRng } from '../../utils/seededRng';
import { sound } from '../../utils/sound';
import { ControlModeToggle, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const GRID = 18;

interface Point {
  x: number;
  y: number;
}

type Dir = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
type SnakeMode = 'classic' | 'adventure';
type PowerOrbKind = 'shield' | 'turbo' | 'freeze' | 'star';

interface PortalPair {
  a: Point;
  b: Point;
  color: string;
}

interface Drone {
  x: number;
  y: number;
  dx: number;
  dy: number;
  stepTick: number;
}

interface AdventureWorld {
  name: string;
  bg: string;
  wallColor: string;
  walls: Point[];
  portals: PortalPair[];
  drones: Drone[];
  exit: Point;
  goalOrbs: number;
}

const DIR_VECTORS: Record<Dir, Point> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

const OPPOSITE: Record<Dir, Dir> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

function buildAdventureWorld(stageNum: number): AdventureWorld {
  const idx = (stageNum - 1) % 5;
  const walls: Point[] = [];
  const addRect = (x0: number, y0: number, w: number, h: number) => {
    for (let x = x0; x < x0 + w; x++) {
      for (let y = y0; y < y0 + h; y++) {
        walls.push({ x, y });
      }
    }
  };

  if (idx === 0) {
    // Stage 1: Neon Citadel
    addRect(3, 3, 4, 1);
    addRect(11, 3, 4, 1);
    addRect(3, 14, 4, 1);
    addRect(11, 14, 4, 1);
    return {
      name: 'Neon Citadel',
      bg: '#06111B',
      wallColor: '#38BDF8',
      walls,
      portals: [{ a: { x: 2, y: 8 }, b: { x: 15, y: 8 }, color: '#22D3EE' }],
      drones: [{ x: 9, y: 5, dx: 1, dy: 0, stepTick: 0 }],
      exit: { x: 9, y: 2 },
      goalOrbs: 4 + stageNum,
    };
  }

  if (idx === 1) {
    // Stage 2: Laser Corridor
    addRect(5, 4, 1, 4);
    addRect(12, 4, 1, 4);
    addRect(5, 11, 1, 4);
    addRect(12, 11, 1, 4);
    return {
      name: 'Laser Corridor',
      bg: '#100921',
      wallColor: '#A855F7',
      walls,
      portals: [
        { a: { x: 2, y: 2 }, b: { x: 15, y: 15 }, color: '#EC4899' },
        { a: { x: 15, y: 2 }, b: { x: 2, y: 15 }, color: '#38BDF8' },
      ],
      drones: [
        { x: 9, y: 4, dx: 0, dy: 1, stepTick: 0 },
        { x: 3, y: 13, dx: 1, dy: 0, stepTick: 0 },
      ],
      exit: { x: 9, y: 1 },
      goalOrbs: 4 + stageNum,
    };
  }

  if (idx === 2) {
    // Stage 3: Crossroads Lab
    addRect(8, 2, 2, 4);
    addRect(8, 12, 2, 4);
    addRect(2, 8, 4, 2);
    addRect(12, 8, 4, 2);
    return {
      name: 'Crossroads Lab',
      bg: '#071A15',
      wallColor: '#10B981',
      walls,
      portals: [{ a: { x: 4, y: 4 }, b: { x: 13, y: 13 }, color: '#FACC15' }],
      drones: [
        { x: 4, y: 13, dx: 1, dy: 0, stepTick: 0 },
        { x: 13, y: 4, dx: -1, dy: 0, stepTick: 0 },
      ],
      exit: { x: 9, y: 9 },
      goalOrbs: 5 + stageNum,
    };
  }

  if (idx === 3) {
    // Stage 4: Twin Vortex
    addRect(4, 5, 3, 1);
    addRect(11, 5, 3, 1);
    addRect(4, 12, 3, 1);
    addRect(11, 12, 3, 1);
    addRect(8, 7, 2, 1);
    addRect(8, 11, 2, 1);
    return {
      name: 'Twin Vortex',
      bg: '#1B0D14',
      wallColor: '#F43F5E',
      walls,
      portals: [
        { a: { x: 1, y: 9 }, b: { x: 16, y: 9 }, color: '#FB7185' },
        { a: { x: 9, y: 1 }, b: { x: 9, y: 16 }, color: '#38BDF8' },
      ],
      drones: [
        { x: 3, y: 3, dx: 1, dy: 0, stepTick: 0 },
        { x: 14, y: 14, dx: -1, dy: 0, stepTick: 0 },
      ],
      exit: { x: 9, y: 9 },
      goalOrbs: 5 + stageNum,
    };
  }

  // Stage 5: Cyber Core
  addRect(6, 6, 2, 1);
  addRect(10, 6, 2, 1);
  addRect(6, 12, 2, 1);
  addRect(10, 12, 2, 1);
  addRect(3, 4, 1, 10);
  addRect(14, 4, 1, 10);
  return {
    name: 'Cyber Core',
    bg: '#090D1F',
    wallColor: '#F59E0B',
    walls,
    portals: [{ a: { x: 1, y: 8 }, b: { x: 16, y: 8 }, color: '#A855F7' }],
    drones: [
      { x: 9, y: 3, dx: 1, dy: 0, stepTick: 0 },
      { x: 9, y: 15, dx: -1, dy: 0, stepTick: 0 },
      { x: 9, y: 9, dx: 0, dy: 1, stepTick: 0 },
    ],
    exit: { x: 9, y: 1 },
    goalOrbs: 6 + stageNum,
  };
}

function spawnFood(
  snake: Point[],
  walls: Point[] = [],
  excludeList: (Point | null | undefined)[] = [],
  rng: () => number = Math.random
): Point {
  const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
  for (const w of walls) occupied.add(`${w.x},${w.y}`);
  for (const ex of excludeList) {
    if (ex) occupied.add(`${ex.x},${ex.y}`);
  }
  const free: Point[] = [];
  for (let x = 0; x < GRID; x++) {
    for (let y = 0; y < GRID; y++) {
      if (!occupied.has(`${x},${y}`)) free.push({ x, y });
    }
  }
  return free[Math.floor(rng() * free.length)] ?? { x: 0, y: 0 };
}

const DIR_INDEX: Record<Dir, number> = { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 };
const INDEX_DIR: Dir[] = ['UP', 'DOWN', 'LEFT', 'RIGHT'];

export function SnakeRushGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const isTourneyRef = useRef(Boolean(tournamentMatch) && !lobbyMatch);
  isTourneyRef.current = Boolean(tournamentMatch) && !lobbyMatch;
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const opponentNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  opponentNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';

  const [snakeMode, setSnakeMode] = useState<SnakeMode>('classic');
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [foodCount, setFoodCount] = useState(0);
  const [advStage, setAdvStage] = useState(1);
  const [stageProgress, setStageProgress] = useState(0);
  const [stageTarget, setStageTarget] = useState(5);
  const [activeEffect, setActiveEffect] = useState<string | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const modeRef = useRef<SnakeMode>('classic');
  modeRef.current = snakeMode;

  const snakeRef = useRef<Point[]>([
    { x: 9, y: 9 },
    { x: 8, y: 9 },
    { x: 7, y: 9 },
  ]);
  const oppSnakeRef = useRef<{ body: Point[]; dir: Dir; alive: boolean; score: number }>({
    body: [
      { x: 13, y: 5 },
      { x: 14, y: 5 },
      { x: 15, y: 5 },
    ],
    dir: 'LEFT',
    alive: true,
    score: 0,
  });
  const aiSnakeRef = useRef<{ body: Point[]; dir: Dir; alive: boolean; respawnTicks: number; score: number }>({
    body: [
      { x: 8, y: 3 },
      { x: 9, y: 3 },
      { x: 10, y: 3 },
    ],
    dir: 'LEFT',
    alive: true,
    respawnTicks: 0,
    score: 0,
  });
  const rngRef = useRef<() => number>(Math.random);
  const lastConsumedHostFoodKeyRef = useRef<string>('');
  const dirRef = useRef<Dir>('RIGHT');
  const dirQueueRef = useRef<Dir[]>([]);
  const foodRef = useRef<Point>({ x: 13, y: 9 });
  const bonusFoodRef = useRef<{ pos: Point; ticksLeft: number } | null>(null);
  const powerOrbRef = useRef<{ pos: Point; kind: PowerOrbKind; ticksLeft: number } | null>(null);
  const worldRef = useRef<AdventureWorld | null>(null);
  const advStageRef = useRef(1);
  const stageOrbsRef = useRef(0);
  const effectsRef = useRef({ shield: false, turboTicks: 0, freezeTicks: 0 });
  const portalCooldownRef = useRef(0);

  const particlesRef = useRef(new ParticleSystem());
  const scoreRef = useRef(0);
  const foodCountRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef<number>(Date.now());
  const sessionRecordedRef = useRef(false);
  const lostByCollisionRef = useRef(false);
  const [lostByCollision, setLostByCollision] = useState(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  stateRef.current = gameState;

  useEffect(() => {
    if (lobbyMatch && snakeMode !== 'classic') {
      setSnakeMode('classic');
    }
  }, [lobbyMatch, snakeMode]);

  const oppLive = lobbyMatch?.opponentLive ?? null;
  const oppFinished = lobbyMatch?.opponentFinished ?? false;

  useEffect(() => {
    if (!lobbyMatch) return;
    if (oppFinished) {
      oppSnakeRef.current.alive = false;
    }
    if (!oppLive) return;

    const hx = Math.max(0, Math.min(GRID - 1, Math.round(oppLive.x)));
    const hy = Math.max(0, Math.min(GRID - 1, Math.round(oppLive.y)));
    const targetLen = Math.max(3, Math.round(oppLive.y2 ?? 3));
    const oppDir = INDEX_DIR[Math.max(0, Math.min(3, Math.round(oppLive.x2 ?? 0)))] ?? 'LEFT';
    oppSnakeRef.current.dir = oppDir;
    oppSnakeRef.current.alive = oppLive.p !== 0 && !oppFinished;
    oppSnakeRef.current.score = oppLive.t ?? oppSnakeRef.current.score;

    const curBody = oppSnakeRef.current.body;
    const prevHead = curBody[0];
    if (!prevHead || prevHead.x !== hx || prevHead.y !== hy) {
      const nextBody = [...curBody];
      const dist = prevHead ? Math.abs(hx - prevHead.x) + Math.abs(hy - prevHead.y) : 99;
      if (prevHead && dist > 1 && dist <= 4) {
        let cx = prevHead.x;
        let cy = prevHead.y;
        while (cx !== hx || cy !== hy) {
          if (cx !== hx) cx += Math.sign(hx - cx);
          else if (cy !== hy) cy += Math.sign(hy - cy);
          nextBody.unshift({ x: cx, y: cy });
        }
      } else {
        nextBody.unshift({ x: hx, y: hy });
      }
      oppSnakeRef.current.body = nextBody.slice(0, targetLen);
    } else if (curBody.length !== targetLen) {
      oppSnakeRef.current.body = curBody.slice(0, targetLen);
    }

    // Guest syncs shared food coordinate published by Host
    if (lobbyMatch.role === 'guest' && oppLive.bx !== undefined && oppLive.by !== undefined) {
      const fx = Math.max(0, Math.min(GRID - 1, Math.round(oppLive.bx)));
      const fy = Math.max(0, Math.min(GRID - 1, Math.round(oppLive.by)));
      const coordKey = `${fx},${fy}`;
      if (coordKey !== lastConsumedHostFoodKeyRef.current) {
        foodRef.current = { x: fx, y: fy };
      }
    }
  }, [lobbyMatch, oppFinished, oppLive]);

  const syncEffectLabel = useCallback(() => {
    const ef = effectsRef.current;
    if (ef.shield) setActiveEffect('SHIELD');
    else if (ef.turboTicks > 0) setActiveEffect('2X TURBO');
    else if (ef.freezeTicks > 0) setActiveEffect('FREEZE');
    else setActiveEffect(null);
  }, []);

  const loadAdventureStage = useCallback(
    (stageNum: number, keepScore = true) => {
      const world = buildAdventureWorld(stageNum);
      worldRef.current = world;
      advStageRef.current = stageNum;
      stageOrbsRef.current = 0;
      setAdvStage(stageNum);
      setStageProgress(0);
      setStageTarget(world.goalOrbs);

      const initialSnake = [
        { x: 9, y: 9 },
        { x: 8, y: 9 },
        { x: 7, y: 9 },
      ];
      // Clear center spawn safety if cyber core or crossroads has center wall
      const spawnProtected = world.walls.filter(
        (w) => !(w.y === 9 && w.x >= 6 && w.x <= 12)
      );
      world.walls = spawnProtected;
      if (world.walls.some((w) => w.x === world.exit.x && w.y === world.exit.y)) {
        world.exit = { x: 9, y: 1 };
      }

      snakeRef.current = initialSnake;
      dirRef.current = 'RIGHT';
      dirQueueRef.current = [];
      bonusFoodRef.current = null;
      powerOrbRef.current = null;
      portalCooldownRef.current = 0;

      const blockedPoints = [
        ...world.walls,
        world.exit,
        ...world.portals.flatMap((p) => [p.a, p.b]),
      ];
      foodRef.current = spawnFood(initialSnake, blockedPoints);

      if (!keepScore) {
        scoreRef.current = 0;
        foodCountRef.current = 0;
        setScore(0);
        setFoodCount(0);
      }
      effectsRef.current = { shield: false, turboTicks: 0, freezeTicks: 0 };
      syncEffectLabel();
    },
    [syncEffectLabel]
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = 324;
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cell = size / GRID;
    const world = modeRef.current === 'adventure' ? worldRef.current : null;

    // Clean Arena Background (clear biome tint + crisp grid without distracting dots/squares)
    if (world) {
      ctx.fillStyle = world.bg;
      ctx.fillRect(0, 0, size, size);
      const worldGlow = ctx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size * 0.72);
      worldGlow.addColorStop(0, `${world.wallColor}16`);
      worldGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = worldGlow;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
      ctx.lineWidth = 1;
      for (let i = 1; i < GRID; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * cell);
        ctx.lineTo(size, i * cell);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#06111B';
      ctx.fillRect(0, 0, size, size);
      const arenaGlow = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size * 0.72);
      arenaGlow.addColorStop(0, 'rgba(16, 185, 129, 0.14)');
      arenaGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = arenaGlow;
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 1; i < GRID; i++) {
        ctx.beginPath();
        ctx.moveTo(i * cell, 0);
        ctx.lineTo(i * cell, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * cell);
        ctx.lineTo(size, i * cell);
        ctx.stroke();
      }
    }

    // Adventure Temple Walls, Portals, Exit Gate & Drones
    if (world) {
      for (const w of world.walls) {
        const wx = w.x * cell + 1;
        const wy = w.y * cell + 1;
        const ws = cell - 2;
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.roundRect(wx, wy, ws, ws, 4);
        ctx.fill();
        ctx.fillStyle = `${world.wallColor}38`;
        ctx.beginPath();
        ctx.roundRect(wx + 2, wy + 2, ws - 4, ws - 5, 3);
        ctx.fill();
        ctx.strokeStyle = world.wallColor;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(wx, wy, ws, ws, 4);
        ctx.stroke();
      }

      // Paired Warp Portals
      const pulse = 0.8 + Math.sin(performance.now() * 0.006) * 0.2;
      for (const p of world.portals) {
        for (const end of [p.a, p.b]) {
          const px = (end.x + 0.5) * cell;
          const py = (end.y + 0.5) * cell;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(px, py, cell * 0.42 * pulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = `${p.color}33`;
          ctx.fill();
        }
      }

      // Stage Exit Warp Gate (unlocks when goal orbs eaten)
      const gateOpen = stageOrbsRef.current >= world.goalOrbs;
      const gx = (world.exit.x + 0.5) * cell;
      const gy = (world.exit.y + 0.5) * cell;
      ctx.save();
      ctx.strokeStyle = gateOpen ? '#34D399' : '#475569';
      ctx.fillStyle = gateOpen ? 'rgba(16, 185, 129, 0.35)' : 'rgba(71, 85, 105, 0.25)';
      ctx.lineWidth = gateOpen ? 2.5 : 1.5;
      ctx.beginPath();
      ctx.arc(gx, gy, cell * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = gateOpen ? '#FFFFFF' : '#94A3B8';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(gateOpen ? 'GO' : '🔒', gx, gy + 0.5);
      ctx.restore();

      // Sentinel Drones
      const frozen = effectsRef.current.freezeTicks > 0;
      for (const d of world.drones) {
        const dx = (d.x + 0.5) * cell;
        const dy = (d.y + 0.5) * cell;
        ctx.fillStyle = frozen ? '#38BDF8' : '#F43F5E';
        ctx.beginPath();
        ctx.arc(dx, dy, cell * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = frozen ? '#BAE6FD' : '#FDA4AF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(dx - 3, dy - 1.5, 6, 3);
      }
    }

    // Standard Food
    const f = foodRef.current;
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.beginPath();
    ctx.arc((f.x + 0.5) * cell, (f.y + 0.5) * cell, cell * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc((f.x + 0.5) * cell, (f.y + 0.5) * cell, cell * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bonus Gold Orb
    if (bonusFoodRef.current) {
      const bf = bonusFoodRef.current.pos;
      ctx.save();
      ctx.fillStyle = 'rgba(251, 191, 36, 0.25)';
      ctx.beginPath();
      ctx.arc((bf.x + 0.5) * cell, (bf.y + 0.5) * cell, cell * 0.54, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc((bf.x + 0.5) * cell, (bf.y + 0.5) * cell, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Adventure Power-Up Orb
    if (powerOrbRef.current) {
      const po = powerOrbRef.current;
      const px = (po.pos.x + 0.5) * cell;
      const py = (po.pos.y + 0.5) * cell;
      const pColor =
        po.kind === 'shield'
          ? '#38BDF8'
          : po.kind === 'turbo'
            ? '#F97316'
            : po.kind === 'freeze'
              ? '#A5F3FC'
              : '#FACC15';
      const label =
        po.kind === 'shield' ? 'S' : po.kind === 'turbo' ? '2X' : po.kind === 'freeze' ? '❄' : '★';
      ctx.fillStyle = pColor;
      ctx.beginPath();
      ctx.arc(px, py, cell * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px, py + 0.5);
    }

    // Same-map Opponent Serpent in Lobby Mode (Blue = Host, Red = Challenger) OR AI in Tournament Mode
    if (isLobbyRef.current) {
      const opp = oppSnakeRef.current;
      const oppIsHost = lobbyRoleRef.current === 'guest';
      const headColor = oppIsHost ? '#60A5FA' : '#F87171';
      const bodyA = oppIsHost ? '#3B82F6' : '#EF4444';
      const bodyB = oppIsHost ? '#1D4ED8' : '#B91C1C';
      const oppBody = opp.body;
      ctx.save();
      if (!opp.alive) ctx.globalAlpha = 0.35;
      for (let i = oppBody.length - 1; i >= 0; i--) {
        const seg = oppBody[i];
        const isHead = i === 0;
        const pad = isHead ? 1 : 1.8;
        ctx.fillStyle = isHead ? headColor : i % 2 === 0 ? bodyA : bodyB;
        ctx.beginPath();
        ctx.roundRect(seg.x * cell + pad, seg.y * cell + pad, cell - pad * 2, cell - pad * 2, isHead ? 6 : 5);
        ctx.fill();
        if (isHead) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          const shortTag = opponentNameRef.current.slice(0, 6).toUpperCase();
          ctx.fillText(opp.alive ? shortTag : 'OUT', (seg.x + 0.5) * cell, Math.max(9, seg.y * cell - 3));
        }
      }
      ctx.restore();
    } else if (isTourneyRef.current && aiSnakeRef.current.alive) {
      const aiBody = aiSnakeRef.current.body;
      for (let i = aiBody.length - 1; i >= 0; i--) {
        const seg = aiBody[i];
        const isHead = i === 0;
        const pad = isHead ? 1.2 : 2;
        ctx.fillStyle = isHead ? '#C084FC' : i % 2 === 0 ? '#A855F7' : '#7E22CE';
        ctx.beginPath();
        ctx.roundRect(seg.x * cell + pad, seg.y * cell + pad, cell - pad * 2, cell - pad * 2, isHead ? 6 : 5);
        ctx.fill();
        if (isHead) {
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('AI', (seg.x + 0.5) * cell, seg.y * cell - 3);
        }
      }
    }

    // Local Player Snake Body (Blue = Host, Red = Challenger in Lobby; Emerald in Solo/AI)
    const snake = snakeRef.current;
    const hasShield = effectsRef.current.shield;
    const hasTurbo = effectsRef.current.turboTicks > 0;
    const lobbyHead = lobbyRoleRef.current === 'host' ? '#60A5FA' : '#F87171';
    const lobbyBodyA = lobbyRoleRef.current === 'host' ? '#2563EB' : '#DC2626';
    const lobbyBodyB = lobbyRoleRef.current === 'host' ? '#1E40AF' : '#991B1B';
    for (let i = snake.length - 1; i >= 0; i--) {
      const seg = snake[i];
      const isHead = i === 0;
      const pad = isHead ? 1 : 1.8;
      ctx.fillStyle = isLobbyRef.current
        ? isHead
          ? lobbyHead
          : i % 2 === 0
            ? lobbyBodyA
            : lobbyBodyB
        : isHead
          ? hasShield
            ? '#38BDF8'
            : hasTurbo
              ? '#FB923C'
              : '#34D399'
          : i % 2 === 0
            ? hasShield
              ? '#0EA5E9'
              : '#10B981'
            : hasShield
              ? '#0284C7'
              : '#059669';
      ctx.beginPath();
      ctx.roundRect(seg.x * cell + pad, seg.y * cell + pad, cell - pad * 2, cell - pad * 2, isHead ? 6 : 5);
      ctx.fill();

      if (isHead) {
        ctx.fillStyle = '#022C22';
        const d = dirRef.current;
        const cx = (seg.x + 0.5) * cell;
        const cy = (seg.y + 0.5) * cell;
        const eyeOffset = 3.2;
        if (d === 'RIGHT' || d === 'LEFT') {
          const ex = d === 'RIGHT' ? cx + 3 : cx - 3;
          ctx.beginPath();
          ctx.arc(ex, cy - eyeOffset, 1.8, 0, Math.PI * 2);
          ctx.arc(ex, cy + eyeOffset, 1.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const ey = d === 'DOWN' ? cy + 3 : cy - 3;
          ctx.beginPath();
          ctx.arc(cx - eyeOffset, ey, 1.8, 0, Math.PI * 2);
          ctx.arc(cx + eyeOffset, ey, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        if (Math.floor(performance.now() / 220) % 2 === 0) {
          const vec = DIR_VECTORS[d];
          ctx.strokeStyle = '#FB7185';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx + vec.x * 8, cy + vec.y * 8);
          ctx.lineTo(cx + vec.x * 13, cy + vec.y * 13);
          ctx.stroke();
        }
      }
    }

    particlesRef.current.draw(ctx);
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isLobbyRef.current) {
      const head = snakeRef.current[0] ?? { x: 0, y: 0 };
      reportLobbyLive(
        {
          x: head.x,
          y: head.y,
          x2: DIR_INDEX[dirRef.current],
          y2: snakeRef.current.length,
          bx: foodRef.current.x,
          by: foodRef.current.y,
          p: 0,
          s: Math.min(100, foodCountRef.current),
          t: scoreRef.current,
        },
        true
      );
    }
    const won = isLobbyRef.current
      ? !lostByCollisionRef.current && scoreRef.current >= oppSnakeRef.current.score
      : isTourneyRef.current
        ? !lostByCollisionRef.current && scoreRef.current >= aiSnakeRef.current.score
        : modeRef.current === 'adventure'
          ? advStageRef.current >= 2
          : scoreRef.current >= 120;
    if (won) {
      sound.playWin();
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playExplosion();
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    const nativeLabel =
      modeRef.current === 'adventure'
        ? `W${advStageRef.current} (${foodCountRef.current} Orbs)`
        : `${foodCountRef.current} Orbs`;
    const summary = recordGameSession({
      gameId: 'snakerush',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      metrics: {
        foodEaten: foodCountRef.current,
        nativeScoreLabel: nativeLabel,
        nativeScoreValue:
          modeRef.current === 'adventure'
            ? advStageRef.current * 100 + foodCountRef.current
            : foodCountRef.current,
      },
    });
    setRewardSummary(summary);
  }, [recordGameSession, reportLobbyLive]);

  const queueDirection = useCallback((nextDir: Dir) => {
    if (stateRef.current !== 'PLAYING') return;
    const queue = dirQueueRef.current;
    const lastScheduled = queue.length > 0 ? queue[queue.length - 1] : dirRef.current;
    if (nextDir === lastScheduled || OPPOSITE[nextDir] === lastScheduled) return;
    if (queue.length < 2) {
      queue.push(nextDir);
      haptics.move();
    }
  }, []);

  const step = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;

    if (dirQueueRef.current.length > 0) {
      dirRef.current = dirQueueRef.current.shift()!;
    }

    const ef = effectsRef.current;
    if (ef.turboTicks > 0) ef.turboTicks -= 1;
    if (ef.freezeTicks > 0) ef.freezeTicks -= 1;
    if (ef.turboTicks === 0 && ef.freezeTicks === 0) syncEffectLabel();
    if (portalCooldownRef.current > 0) portalCooldownRef.current -= 1;

    const vec = DIR_VECTORS[dirRef.current];
    const snake = snakeRef.current;
    const world = modeRef.current === 'adventure' ? worldRef.current : null;
    const cell = 324 / GRID;
    let nextHead: Point = { x: snake[0].x + vec.x, y: snake[0].y + vec.y };

    // Arena edge collision (or wrap in Adventure? Keep walls solid, shield protects once!)
    if (nextHead.x < 0 || nextHead.x >= GRID || nextHead.y < 0 || nextHead.y >= GRID) {
      finishGame();
      return;
    }

    // Adventure wall & drone check
    if (world) {
      const hitWallIdx = world.walls.findIndex((w) => w.x === nextHead.x && w.y === nextHead.y);
      if (hitWallIdx !== -1) {
        if (ef.shield) {
          ef.shield = false;
          world.walls.splice(hitWallIdx, 1);
          syncEffectLabel();
          particlesRef.current.burst((nextHead.x + 0.5) * cell, (nextHead.y + 0.5) * cell, '#38BDF8', 14, 130, 0);
          particlesRef.current.popup((nextHead.x + 0.5) * cell, nextHead.y * cell, 'WALL SMASH!', '#7DD3FC');
          sound.playBreak();
          haptics.impact();
        } else {
          finishGame();
          return;
        }
      }

      // Warp Portal teleportation
      if (portalCooldownRef.current === 0) {
        for (const p of world.portals) {
          if (nextHead.x === p.a.x && nextHead.y === p.a.y) {
            nextHead = { x: p.b.x, y: p.b.y };
            portalCooldownRef.current = 3;
            particlesRef.current.burst((p.b.x + 0.5) * cell, (p.b.y + 0.5) * cell, p.color, 12, 110, 0);
            sound.playPowerUp();
            haptics.powerUp();
            break;
          } else if (nextHead.x === p.b.x && nextHead.y === p.b.y) {
            nextHead = { x: p.a.x, y: p.a.y };
            portalCooldownRef.current = 3;
            particlesRef.current.burst((p.a.x + 0.5) * cell, (p.a.y + 0.5) * cell, p.color, 12, 110, 0);
            sound.playPowerUp();
            haptics.powerUp();
            break;
          }
        }
      }
    }

    const ateFood = nextHead.x === foodRef.current.x && nextHead.y === foodRef.current.y;
    const ateBonus =
      bonusFoodRef.current !== null &&
      nextHead.x === bonusFoodRef.current.pos.x &&
      nextHead.y === bonusFoodRef.current.pos.y;
    const atePower =
      powerOrbRef.current !== null &&
      nextHead.x === powerOrbRef.current.pos.x &&
      nextHead.y === powerOrbRef.current.pos.y;

    // Self collision
    const bodyToCheck = ateFood || ateBonus ? snake : snake.slice(0, -1);
    if (bodyToCheck.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)) {
      finishGame();
      return;
    }

    // Rival collision: hitting opponent snake loses the round
    if (
      isLobbyRef.current &&
      oppSnakeRef.current.alive &&
      oppSnakeRef.current.body.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)
    ) {
      lostByCollisionRef.current = true;
      setLostByCollision(true);
      particlesRef.current.burst((nextHead.x + 0.5) * cell, (nextHead.y + 0.5) * cell, '#F43F5E', 16, 130, 0);
      finishGame();
      return;
    }

    if (
      isTourneyRef.current &&
      !isLobbyRef.current &&
      aiSnakeRef.current.alive &&
      aiSnakeRef.current.body.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y)
    ) {
      lostByCollisionRef.current = true;
      setLostByCollision(true);
      particlesRef.current.burst((nextHead.x + 0.5) * cell, (nextHead.y + 0.5) * cell, '#F43F5E', 16, 130, 0);
      finishGame();
      return;
    }

    const nextSnake = [nextHead, ...snake];
    if (!ateFood && !ateBonus) {
      nextSnake.pop();
    }
    snakeRef.current = nextSnake;

    // Move Adventure Drones & check drone hits
    if (world) {
      if (ef.freezeTicks === 0) {
        for (const d of world.drones) {
          d.stepTick += 1;
          if (d.stepTick % 3 === 0) {
            const nx = d.x + d.dx;
            const ny = d.y + d.dy;
            const blocked =
              nx < 1 ||
              nx >= GRID - 1 ||
              ny < 1 ||
              ny >= GRID - 1 ||
              world.walls.some((w) => w.x === nx && w.y === ny);
            if (blocked) {
              d.dx = -d.dx;
              d.dy = -d.dy;
            } else {
              d.x = nx;
              d.y = ny;
            }
          }
        }
      }

      // Check drone impact on snake head
      const hitDroneIdx = world.drones.findIndex((d) => d.x === nextHead.x && d.y === nextHead.y);
      if (hitDroneIdx !== -1) {
        if (ef.shield || ef.freezeTicks > 0) {
          ef.shield = false;
          syncEffectLabel();
          world.drones.splice(hitDroneIdx, 1);
          scoreRef.current += 40;
          setScore(scoreRef.current);
          particlesRef.current.burst((nextHead.x + 0.5) * cell, (nextHead.y + 0.5) * cell, '#38BDF8', 16, 140, 0);
          particlesRef.current.popup((nextHead.x + 0.5) * cell, nextHead.y * cell, '+40 DRONE!', '#7DD3FC');
          sound.playBreak();
        } else {
          finishGame();
          return;
        }
      }

      // Check Stage Exit Warp Gate
      if (stageOrbsRef.current >= world.goalOrbs && nextHead.x === world.exit.x && nextHead.y === world.exit.y) {
        const bonus = 150 * advStageRef.current;
        scoreRef.current += bonus;
        setScore(scoreRef.current);
        particlesRef.current.confetti((nextHead.x + 0.5) * cell, (nextHead.y + 0.5) * cell, 28);
        particlesRef.current.popup(162, 140, `WORLD CLEAR! +${bonus}`, '#34D399');
        sound.playWin();
        sound.playCrowdCheer('goal');
        loadAdventureStage(advStageRef.current + 1, true);
        draw();
        return;
      }
    }

    const mult = ef.turboTicks > 0 ? 2 : 1;
    const wallBlocks = world ? [...world.walls, world.exit, ...world.portals.flatMap((p) => [p.a, p.b])] : [];

    if (ateFood) {
      const gained = 10 * mult;
      scoreRef.current += gained;
      foodCountRef.current += 1;
      setScore(scoreRef.current);
      setFoodCount(foodCountRef.current);
      if (world) {
        stageOrbsRef.current += 1;
        setStageProgress(stageOrbsRef.current);
      }
      particlesRef.current.burst((nextHead.x + 0.5) * cell, (nextHead.y + 0.5) * cell, '#38BDF8', 10, 110, 0);
      particlesRef.current.popup((nextHead.x + 0.5) * cell, nextHead.y * cell, `+${gained}`, '#7DD3FC');
      sound.playScore();
      haptics.score();
      if (isLobbyRef.current && lobbyRoleRef.current === 'guest') {
        lastConsumedHostFoodKeyRef.current = `${foodRef.current.x},${foodRef.current.y}`;
      }
      foodRef.current = spawnFood(
        [...nextSnake, ...(isLobbyRef.current ? oppSnakeRef.current.body : [])],
        wallBlocks,
        [bonusFoodRef.current?.pos, powerOrbRef.current?.pos],
        rngRef.current
      );

      if (!bonusFoodRef.current && foodCountRef.current % 5 === 0) {
        bonusFoodRef.current = {
          pos: spawnFood(nextSnake, wallBlocks, [foodRef.current, powerOrbRef.current?.pos], rngRef.current),
          ticksLeft: 36,
        };
      }
      const orbEvery =
        diffRef.current.level === 'easy'
          ? 3
          : diffRef.current.level === 'medium'
            ? 4
            : diffRef.current.level === 'difficult'
              ? 5
              : 7;
      if (world && !powerOrbRef.current && foodCountRef.current % orbEvery === 0) {
        const kinds: PowerOrbKind[] = ['shield', 'turbo', 'freeze', 'star'];
        powerOrbRef.current = {
          pos: spawnFood(nextSnake, wallBlocks, [foodRef.current, bonusFoodRef.current?.pos]),
          kind: kinds[Math.floor(Math.random() * kinds.length)],
          ticksLeft: Math.round(48 * diffRef.current.powerUpDurationScale),
        };
      }
    }

    if (ateBonus) {
      const gained = 30 * mult;
      scoreRef.current += gained;
      foodCountRef.current += 1;
      setScore(scoreRef.current);
      setFoodCount(foodCountRef.current);
      if (world) {
        stageOrbsRef.current += 1;
        setStageProgress(stageOrbsRef.current);
      }
      particlesRef.current.burst((nextHead.x + 0.5) * cell, (nextHead.y + 0.5) * cell, '#FBBF24', 16, 130, 0);
      particlesRef.current.popup((nextHead.x + 0.5) * cell, nextHead.y * cell, `+${gained}`, '#FDE047');
      bonusFoodRef.current = null;
      sound.playWin();
    } else if (bonusFoodRef.current) {
      bonusFoodRef.current.ticksLeft -= 1;
      if (bonusFoodRef.current.ticksLeft <= 0) bonusFoodRef.current = null;
    }

    if (atePower && powerOrbRef.current) {
      const kind = powerOrbRef.current.kind;
      const buffTicks = Math.round(28 * diffRef.current.powerUpDurationScale);
      powerOrbRef.current = null;
      if (kind === 'shield') {
        ef.shield = true;
        particlesRef.current.popup((nextHead.x + 0.5) * cell, nextHead.y * cell, 'SHIELD!', '#7DD3FC');
      } else if (kind === 'turbo') {
        ef.turboTicks = buffTicks;
        particlesRef.current.popup((nextHead.x + 0.5) * cell, nextHead.y * cell, '2X SCORE!', '#FDBA74');
      } else if (kind === 'freeze') {
        ef.freezeTicks = buffTicks;
        particlesRef.current.popup((nextHead.x + 0.5) * cell, nextHead.y * cell, 'FREEZE!', '#A5F3FC');
      } else {
        scoreRef.current += 50;
        setScore(scoreRef.current);
        particlesRef.current.popup((nextHead.x + 0.5) * cell, nextHead.y * cell, '+50 STAR!', '#FDE047');
      }
      syncEffectLabel();
      sound.playPowerUp();
      haptics.powerUp();
    } else if (powerOrbRef.current) {
      powerOrbRef.current.ticksLeft -= 1;
      if (powerOrbRef.current.ticksLeft <= 0) powerOrbRef.current = null;
    }

    // In Lobby Mode: Host checks if Opponent ate shared food, then broadcasts live state
    if (isLobbyRef.current) {
      if (
        lobbyRoleRef.current === 'host' &&
        oppSnakeRef.current.alive &&
        oppSnakeRef.current.body[0] &&
        oppSnakeRef.current.body[0].x === foodRef.current.x &&
        oppSnakeRef.current.body[0].y === foodRef.current.y
      ) {
        foodRef.current = spawnFood(
          [...nextSnake, ...oppSnakeRef.current.body],
          wallBlocks,
          [bonusFoodRef.current?.pos],
          rngRef.current
        );
      }
      reportLobbyLive(
        {
          x: nextHead.x,
          y: nextHead.y,
          x2: DIR_INDEX[dirRef.current],
          y2: nextSnake.length,
          bx: foodRef.current.x,
          by: foodRef.current.y,
          p: 1,
          s: Math.min(100, foodCountRef.current),
          t: scoreRef.current,
        },
        ateFood || ateBonus
      );
    }

    // Same-map AI Rival Serpent step ONLY in solo/AI tournament (never in lobby mode)
    if (isTourneyRef.current && !isLobbyRef.current) {
      const ai = aiSnakeRef.current;
      if (!ai.alive) {
        ai.respawnTicks -= 1;
        if (ai.respawnTicks <= 0) {
          const spawnY = nextSnake[0].y < GRID / 2 ? GRID - 4 : 3;
          ai.body = [
            { x: 8, y: spawnY },
            { x: 9, y: spawnY },
            { x: 10, y: spawnY },
          ];
          ai.dir = 'LEFT';
          ai.alive = true;
        }
      } else {
        const targetPos = bonusFoodRef.current ? bonusFoodRef.current.pos : foodRef.current;
        const candidateDirs: Dir[] = (['UP', 'DOWN', 'LEFT', 'RIGHT'] as Dir[]).filter(
          (d) => d !== OPPOSITE[ai.dir]
        );
        const occupied = new Set([
          ...ai.body.slice(0, -1).map((p) => `${p.x},${p.y}`),
          ...nextSnake.map((p) => `${p.x},${p.y}`),
          ...(world ? world.walls.map((w) => `${w.x},${w.y}`) : []),
          ...(world ? world.drones.map((d) => `${d.x},${d.y}`) : []),
        ]);
        const safeDirs = candidateDirs.filter((d) => {
          const v = DIR_VECTORS[d];
          const nx = ai.body[0].x + v.x;
          const ny = ai.body[0].y + v.y;
          return nx >= 0 && nx < GRID && ny >= 0 && ny < GRID && !occupied.has(`${nx},${ny}`);
        });

        if (safeDirs.length === 0) {
          ai.alive = false;
          ai.respawnTicks = 8;
          particlesRef.current.burst((ai.body[0].x + 0.5) * cell, (ai.body[0].y + 0.5) * cell, '#A855F7', 12, 110, 0);
        } else {
          if (Math.random() < diffRef.current.aiSmartness) {
            safeDirs.sort((a, b) => {
              const va = DIR_VECTORS[a];
              const vb = DIR_VECTORS[b];
              const da = Math.abs(ai.body[0].x + va.x - targetPos.x) + Math.abs(ai.body[0].y + va.y - targetPos.y);
              const db = Math.abs(ai.body[0].x + vb.x - targetPos.x) + Math.abs(ai.body[0].y + vb.y - targetPos.y);
              return da - db;
            });
            ai.dir = safeDirs[0];
          } else {
            ai.dir = safeDirs[Math.floor(Math.random() * safeDirs.length)];
          }
          const av = DIR_VECTORS[ai.dir];
          const aiHead = { x: ai.body[0].x + av.x, y: ai.body[0].y + av.y };
          const aiAteFood = aiHead.x === foodRef.current.x && aiHead.y === foodRef.current.y;
          const aiAteBonus =
            bonusFoodRef.current !== null &&
            aiHead.x === bonusFoodRef.current.pos.x &&
            aiHead.y === bonusFoodRef.current.pos.y;

          ai.body = [aiHead, ...ai.body];
          if (!aiAteFood && !aiAteBonus) {
            ai.body.pop();
          }
          if (aiAteFood) {
            ai.score += 10;
            setAiScore(ai.score);
            particlesRef.current.burst((aiHead.x + 0.5) * cell, (aiHead.y + 0.5) * cell, '#C084FC', 8, 90, 0);
            foodRef.current = spawnFood([...nextSnake, ...ai.body], wallBlocks, [bonusFoodRef.current?.pos]);
          }
          if (aiAteBonus) {
            ai.score += 30;
            setAiScore(ai.score);
            bonusFoodRef.current = null;
          }
        }
      }
    }

    particlesRef.current.update(0.12);
    draw();
  }, [draw, finishGame, loadAdventureStage, reportLobbyLive, syncEffectLabel]);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:snake:${lobbyMatch.matchRound}`)
      : Math.random;
    lastConsumedHostFoodKeyRef.current = '';

    const isHost = !lobbyMatch || lobbyMatch.role === 'host';
    const initialSnake = lobbyMatch
      ? isHost
        ? [
            { x: 4, y: 12 },
            { x: 3, y: 12 },
            { x: 2, y: 12 },
          ]
        : [
            { x: 13, y: 5 },
            { x: 14, y: 5 },
            { x: 15, y: 5 },
          ]
      : [
          { x: 9, y: 9 },
          { x: 8, y: 9 },
          { x: 7, y: 9 },
        ];
    snakeRef.current = initialSnake;
    oppSnakeRef.current = {
      body: isHost
        ? [
            { x: 13, y: 5 },
            { x: 14, y: 5 },
            { x: 15, y: 5 },
          ]
        : [
            { x: 4, y: 12 },
            { x: 3, y: 12 },
            { x: 2, y: 12 },
          ],
      dir: isHost ? 'LEFT' : 'RIGHT',
      alive: true,
      score: 0,
    };
    aiSnakeRef.current = {
      body: [
        { x: 8, y: 3 },
        { x: 9, y: 3 },
        { x: 10, y: 3 },
      ],
      dir: 'LEFT',
      alive: true,
      respawnTicks: 0,
      score: 0,
    };
    dirRef.current = lobbyMatch ? (isHost ? 'RIGHT' : 'LEFT') : 'RIGHT';
    dirQueueRef.current = [];
    particlesRef.current.clear();
    scoreRef.current = 0;
    foodCountRef.current = 0;
    setScore(0);
    setAiScore(0);
    setFoodCount(0);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    lostByCollisionRef.current = false;
    setLostByCollision(false);
    startTimeRef.current = Date.now();

    if (modeRef.current === 'adventure' && !lobbyMatch) {
      loadAdventureStage(1, false);
    } else {
      worldRef.current = null;
      foodRef.current = spawnFood(
        [...initialSnake, ...(lobbyMatch ? oppSnakeRef.current.body : [])],
        [],
        [],
        rngRef.current
      );
      bonusFoodRef.current = null;
      powerOrbRef.current = null;
      effectsRef.current = { shield: false, turboTicks: 0, freezeTicks: 0 };
      setActiveEffect(null);
    }

    sound.playTap();
    setGameState('PLAYING');
    if (lobbyMatch) {
      reportLobbyLive(
        {
          x: initialSnake[0].x,
          y: initialSnake[0].y,
          x2: DIR_INDEX[dirRef.current],
          y2: initialSnake.length,
          bx: foodRef.current.x,
          by: foodRef.current.y,
          p: 1,
          s: 0,
          t: 0,
        },
        true
      );
    }
    requestAnimationFrame(() => draw());
  }, [draw, loadAdventureStage, lobbyMatch, reportLobbyLive]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    draw();
    const isAdventure = snakeMode === 'adventure';
    const baseMs = isAdventure
      ? Math.max(135, 235 - Math.floor(foodCount / 5) * 5)
      : Math.max(72, 155 - Math.floor(foodCount / 3) * 8);
    const tickMs = isAdventure
      ? Math.max(115, Math.round(baseMs / (0.82 + diffCfg.speedScale * 0.14)))
      : Math.max(58, Math.round(baseMs / diffCfg.speedScale));
    const timer = window.setInterval(step, tickMs);
    return () => window.clearInterval(timer);
  }, [gameState, foodCount, snakeMode, step, draw, diffCfg.speedScale]);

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
        case 'ArrowUp':
          e.preventDefault();
          queueDirection('UP');
          break;
        case 'ArrowDown':
          e.preventDefault();
          queueDirection('DOWN');
          break;
        case 'ArrowLeft':
          e.preventDefault();
          queueDirection('LEFT');
          break;
        case 'ArrowRight':
          e.preventDefault();
          queueDirection('RIGHT');
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [queueDirection, togglePause]);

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

    if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      queueDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  };

  return (
    <GameLayout
      gameId="snakerush"
      gameState={gameState}
      score={score}
      gameScoreLabel={snakeMode === 'adventure' ? `W${advStage} (${foodCount} Orbs)` : `${foodCount} Orbs`}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      tournamentOutcome={tournamentMatch && !lobbyMatch && lostByCollision ? 'ai' : undefined}
      won={
        lobbyMatch
          ? !lostByCollision && score >= (lobbyMatch.opponentScore ?? 0)
          : tournamentMatch
            ? !lostByCollision && score >= aiScore
            : snakeMode === 'adventure'
              ? advStage >= 2
              : score >= 120
      }
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      setupContent={
        lobbyMatch ? undefined : (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Game Mode
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  sound.playTap();
                  setSnakeMode('classic');
                }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  snakeMode === 'classic'
                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-md shadow-emerald-600/20'
                    : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                  <Zap className="w-4 h-4" />
                  Classic
                </div>
                <p className={`text-[11px] mt-0.5 ${snakeMode === 'classic' ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  Endless open arena & gold bonus orbs
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.playTap();
                  setSnakeMode('adventure');
                }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  snakeMode === 'adventure'
                    ? 'bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-600/20'
                    : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-1.5 font-display text-sm font-bold">
                  <Compass className="w-4 h-4" />
                  Adventure
                </div>
                <p className={`text-[11px] mt-0.5 ${snakeMode === 'adventure' ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                  Worlds, warp portals, drones & exit gates
                </p>
              </button>
            </div>
          </div>
        )
      }
      extraHud={
        snakeMode === 'adventure' ? (
          <div className="flex items-center gap-3">
            <div className="text-center">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">World</p>
              <p className="font-mono text-sm font-bold tabular-nums">{advStage}</p>
            </div>
            <div className="text-center">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Gate</p>
              <p className={`font-mono text-sm font-bold tabular-nums ${stageProgress >= stageTarget ? 'text-emerald-400' : ''}`}>
                {Math.min(stageProgress, stageTarget)}/{stageTarget}
              </p>
            </div>
            {activeEffect && (
              <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 text-sky-400 font-mono text-[10px] font-bold">
                {activeEffect}
              </span>
            )}
          </div>
        ) : (
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Orbs</p>
            <p className="font-mono text-base font-bold tabular-nums">{foodCount}</p>
          </div>
        )
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2 min-h-0">
        {snakeMode === 'adventure' && worldRef.current && (
          <p className="text-xs font-semibold text-blue-500 dark:text-blue-400 shrink-0">
            World {advStage}: {worldRef.current.name}
            {stageProgress >= stageTarget ? ' · Exit Gate Unlocked!' : ''}
          </p>
        )}

        <div
          className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl touch-none shrink min-h-0"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <canvas
            ref={canvasRef}
            className="block w-auto h-auto max-h-[calc(100dvh-250px)] max-w-[324px] aspect-square rounded-xl"
          />
        </div>

        {/* Mobile Joystick / D-Pad */}
        <div className="w-full max-w-[324px] flex items-center justify-between gap-4">
          {settings.controlMode === 'joystick' ? (
            <div className="flex-1 flex justify-start">
              <VirtualJoystick
                size={112}
                label="Steer"
                onChange={(vec) => {
                  if (Math.hypot(vec.x, vec.y) < 0.35) return;
                  if (Math.abs(vec.x) > Math.abs(vec.y)) {
                    queueDirection(vec.x > 0 ? 'RIGHT' : 'LEFT');
                  } else {
                    queueDirection(vec.y > 0 ? 'DOWN' : 'UP');
                  }
                }}
              />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2 w-48 mx-auto touch-none" aria-label="Directional controls">
              <div />
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  queueDirection('UP');
                }}
                className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-emerald-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
                aria-label="Move up"
              >
                <ArrowUp className="w-5 h-5" />
              </button>
              <div />

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  queueDirection('LEFT');
                }}
                className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-emerald-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
                aria-label="Move left"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  queueDirection('DOWN');
                }}
                className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-emerald-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
                aria-label="Move down"
              >
                <ArrowDown className="w-5 h-5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  queueDirection('RIGHT');
                }}
                className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-emerald-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer touch-none select-none"
                aria-label="Move right"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          )}
          <ControlModeToggle />
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Swipe arena, steer with Joystick/D-Pad, or use Arrow keys · Q to Pause
        </p>
      </div>
    </GameLayout>
  );
}
