import { useCallback, useEffect, useRef, useState } from 'react';
import { Rocket } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 330;
const H = 430;
const BALL_R = 8.5;
const ARCH_CX = 165;
const ARCH_CY = 148;
const ARCH_R = 153;
const SHOOTER_WALL_X = 286;
const FLIPPER_LEN = 47;
const FLIPPER_R = 5.5;
const LEFT_PIVOT = { x: 84, y: 376 };
const RIGHT_PIVOT = { x: 214, y: 376 };

interface BumperDef {
  baseX: number;
  baseY: number;
  r: number;
  pts: number;
  color: string;
  moveAmpX?: number;
  moveSpeed?: number;
  phase?: number;
  maxHp?: number;
}

interface BumperRuntime extends BumperDef {
  x: number;
  y: number;
  hp: number;
  flash: number;
}

interface TargetDef {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TargetRuntime extends TargetDef {
  hit: boolean;
}

interface GuardBarDef {
  y: number;
  minX: number;
  maxX: number;
  w: number;
  speed: number;
  phase: number;
  color: string;
}

interface GuardBarRuntime extends GuardBarDef {
  x: number;
}

interface RailDef {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

interface PinballLevelConfig {
  level: number;
  title: string;
  gravity: number;
  saveTime: number;
  bumpers: BumperDef[];
  targets: TargetDef[];
  guards?: GuardBarDef[];
  rails?: RailDef[];
}

const PINBALL_LEVELS: PinballLevelConfig[] = [
  {
    level: 1,
    title: 'Novice Launch',
    gravity: 445,
    saveTime: 2.2,
    targets: [
      { x: 102, y: 120, w: 30, h: 12 },
      { x: 150, y: 108, w: 30, h: 12 },
      { x: 198, y: 120, w: 30, h: 12 },
    ],
    bumpers: [
      { baseX: 74, baseY: 168, r: 14, pts: 50, color: '#38BDF8' },
      { baseX: 226, baseY: 168, r: 14, pts: 50, color: '#2563EB' },
    ],
  },
  {
    level: 2,
    title: 'Twin Orbit',
    gravity: 460,
    saveTime: 2.0,
    targets: [
      { x: 94, y: 118, w: 28, h: 11 },
      { x: 150, y: 104, w: 28, h: 11 },
      { x: 206, y: 118, w: 28, h: 11 },
      { x: 150, y: 154, w: 28, h: 11 },
    ],
    bumpers: [
      { baseX: 72, baseY: 168, r: 14, pts: 60, color: '#38BDF8' },
      { baseX: 228, baseY: 168, r: 14, pts: 60, color: '#2563EB' },
      { baseX: 84, baseY: 228, r: 13, pts: 55, color: '#06B6D4' },
      { baseX: 216, baseY: 228, r: 13, pts: 55, color: '#06B6D4' },
    ],
  },
  {
    level: 3,
    title: 'Diamond Vault',
    gravity: 475,
    saveTime: 1.8,
    targets: [
      { x: 96, y: 112, w: 26, h: 11 },
      { x: 150, y: 100, w: 26, h: 11 },
      { x: 204, y: 112, w: 26, h: 11 },
      { x: 116, y: 154, w: 26, h: 11 },
      { x: 184, y: 154, w: 26, h: 11 },
    ],
    bumpers: [
      { baseX: 66, baseY: 150, r: 13, pts: 70, color: '#A855F7' },
      { baseX: 234, baseY: 150, r: 13, pts: 70, color: '#A855F7' },
      { baseX: 84, baseY: 224, r: 14, pts: 80, color: '#38BDF8' },
      { baseX: 216, baseY: 224, r: 14, pts: 80, color: '#38BDF8' },
    ],
    rails: [
      { ax: 28, ay: 186, bx: 54, by: 222 },
      { ax: 272, ay: 186, bx: 246, by: 222 },
    ],
  },
  {
    level: 4,
    title: 'Side Pockets',
    gravity: 490,
    saveTime: 1.6,
    targets: [
      { x: 102, y: 108, w: 26, h: 11 },
      { x: 150, y: 100, w: 26, h: 11 },
      { x: 198, y: 108, w: 26, h: 11 },
      { x: 48, y: 196, w: 24, h: 12 },
      { x: 252, y: 196, w: 24, h: 12 },
    ],
    bumpers: [
      { baseX: 82, baseY: 158, r: 14, pts: 80, color: '#38BDF8' },
      { baseX: 218, baseY: 158, r: 14, pts: 80, color: '#38BDF8' },
      { baseX: 150, baseY: 142, r: 13, pts: 110, color: '#FACC15', moveAmpX: 34, moveSpeed: 1.8, phase: 0 },
    ],
    rails: [
      { ax: 26, ay: 162, bx: 52, by: 196 },
      { ax: 274, ay: 162, bx: 248, by: 196 },
    ],
  },
  {
    level: 5,
    title: 'Crossfire Alley',
    gravity: 505,
    saveTime: 1.4,
    targets: [
      { x: 88, y: 114, w: 25, h: 11 },
      { x: 128, y: 102, w: 25, h: 11 },
      { x: 172, y: 102, w: 25, h: 11 },
      { x: 212, y: 114, w: 25, h: 11 },
      { x: 150, y: 164, w: 28, h: 11 },
    ],
    bumpers: [
      { baseX: 68, baseY: 174, r: 14, pts: 75, color: '#38BDF8' },
      { baseX: 232, baseY: 174, r: 14, pts: 75, color: '#38BDF8' },
      { baseX: 88, baseY: 232, r: 13, pts: 95, color: '#FACC15' },
      { baseX: 212, baseY: 232, r: 13, pts: 95, color: '#FACC15' },
    ],
    rails: [
      { ax: 24, ay: 205, bx: 54, by: 235 },
      { ax: 276, ay: 205, bx: 246, by: 235 },
    ],
  },
  {
    level: 6,
    title: 'Side Banks',
    gravity: 520,
    saveTime: 1.2,
    targets: [
      { x: 96, y: 106, w: 25, h: 11 },
      { x: 150, y: 98, w: 25, h: 11 },
      { x: 204, y: 106, w: 25, h: 11 },
      { x: 46, y: 184, w: 24, h: 13 },
      { x: 254, y: 184, w: 24, h: 13 },
      { x: 150, y: 150, w: 26, h: 11 },
    ],
    bumpers: [
      { baseX: 82, baseY: 148, r: 13, pts: 90, color: '#A855F7' },
      { baseX: 218, baseY: 148, r: 13, pts: 90, color: '#A855F7' },
      { baseX: 90, baseY: 224, r: 14, pts: 85, color: '#38BDF8' },
      { baseX: 210, baseY: 224, r: 14, pts: 85, color: '#38BDF8' },
    ],
  },
  {
    level: 7,
    title: 'Pulse Matrix',
    gravity: 535,
    saveTime: 1.1,
    targets: [
      { x: 84, y: 116, w: 24, h: 11 },
      { x: 126, y: 102, w: 24, h: 11 },
      { x: 174, y: 102, w: 24, h: 11 },
      { x: 216, y: 116, w: 24, h: 11 },
      { x: 110, y: 162, w: 24, h: 11 },
      { x: 190, y: 162, w: 24, h: 11 },
    ],
    bumpers: [
      { baseX: 70, baseY: 192, r: 14, pts: 95, color: '#38BDF8', moveAmpX: 16, moveSpeed: 2.0, phase: 0 },
      { baseX: 230, baseY: 192, r: 14, pts: 95, color: '#38BDF8', moveAmpX: 16, moveSpeed: 2.0, phase: 3.14 },
      { baseX: 150, baseY: 134, r: 12, pts: 120, color: '#FACC15' },
    ],
    rails: [
      { ax: 24, ay: 150, bx: 52, by: 182 },
      { ax: 276, ay: 150, bx: 248, by: 182 },
    ],
  },
  {
    level: 8,
    title: 'Fortress Core',
    gravity: 550,
    saveTime: 1.0,
    targets: [
      { x: 88, y: 108, w: 24, h: 11 },
      { x: 150, y: 98, w: 24, h: 11 },
      { x: 212, y: 108, w: 24, h: 11 },
      { x: 46, y: 174, w: 22, h: 13 },
      { x: 254, y: 174, w: 22, h: 13 },
      { x: 114, y: 148, w: 24, h: 11 },
      { x: 186, y: 148, w: 24, h: 11 },
    ],
    bumpers: [
      { baseX: 150, baseY: 188, r: 14, pts: 150, color: '#FACC15', maxHp: 2 },
      { baseX: 82, baseY: 232, r: 13, pts: 95, color: '#A855F7', moveAmpX: 18, moveSpeed: 2.2, phase: 0.4 },
      { baseX: 218, baseY: 232, r: 13, pts: 95, color: '#A855F7', moveAmpX: 18, moveSpeed: 2.2, phase: 3.5 },
    ],
    rails: [
      { ax: 56, ay: 128, bx: 84, by: 146 },
      { ax: 244, ay: 128, bx: 216, by: 146 },
    ],
  },
  {
    level: 9,
    title: 'Hyper Circuit',
    gravity: 570,
    saveTime: 0.8,
    targets: [
      { x: 80, y: 112, w: 23, h: 11 },
      { x: 124, y: 98, w: 23, h: 11 },
      { x: 176, y: 98, w: 23, h: 11 },
      { x: 220, y: 112, w: 23, h: 11 },
      { x: 46, y: 202, w: 22, h: 13 },
      { x: 254, y: 202, w: 22, h: 13 },
      { x: 150, y: 150, w: 26, h: 11 },
    ],
    bumpers: [
      { baseX: 80, baseY: 162, r: 13, pts: 120, color: '#38BDF8' },
      { baseX: 220, baseY: 162, r: 13, pts: 120, color: '#38BDF8' },
      { baseX: 94, baseY: 228, r: 14, pts: 110, color: '#FACC15', maxHp: 2 },
      { baseX: 206, baseY: 228, r: 14, pts: 110, color: '#FACC15', maxHp: 2 },
    ],
    rails: [
      { ax: 22, ay: 148, bx: 50, by: 176 },
      { ax: 278, ay: 148, bx: 250, by: 176 },
    ],
  },
  {
    level: 10,
    title: 'Grand Master',
    gravity: 590,
    saveTime: 0.6,
    targets: [
      { x: 76, y: 116, w: 22, h: 11 },
      { x: 116, y: 100, w: 22, h: 11 },
      { x: 150, y: 94, w: 24, h: 11 },
      { x: 184, y: 100, w: 22, h: 11 },
      { x: 224, y: 116, w: 22, h: 11 },
      { x: 46, y: 194, w: 22, h: 13 },
      { x: 254, y: 194, w: 22, h: 13 },
      { x: 150, y: 146, w: 26, h: 11 },
    ],
    bumpers: [
      { baseX: 76, baseY: 164, r: 13, pts: 150, color: '#FACC15', maxHp: 2 },
      { baseX: 224, baseY: 164, r: 13, pts: 150, color: '#FACC15', maxHp: 2 },
      { baseX: 94, baseY: 226, r: 13, pts: 130, color: '#38BDF8', moveAmpX: 16, moveSpeed: 2.4, phase: 1.1 },
      { baseX: 206, baseY: 226, r: 13, pts: 130, color: '#38BDF8', moveAmpX: 16, moveSpeed: 2.4, phase: 4.2 },
    ],
    rails: [
      { ax: 22, ay: 142, bx: 52, by: 172 },
      { ax: 278, ay: 142, bx: 248, by: 172 },
      { ax: 62, ay: 248, bx: 90, by: 266 },
      { ax: 238, ay: 248, bx: 210, by: 266 },
    ],
  },
];

function buildLevelRuntime(cfg: PinballLevelConfig) {
  return {
    bumpers: cfg.bumpers.map<BumperRuntime>((b) => ({
      ...b,
      x: b.baseX,
      y: b.baseY,
      hp: b.maxHp ?? 1,
      flash: 0,
    })),
    targets: cfg.targets.map<TargetRuntime>((t) => ({ ...t, hit: false })),
    guards: (cfg.guards ?? []).map<GuardBarRuntime>((g) => ({
      ...g,
      x: (g.minX + g.maxX) / 2,
    })),
    rails: cfg.rails ?? [],
  };
}

export function NeonPinballGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [ballsLeft, setBallsLeft] = useState(3);
  const [mult, setMult] = useState(1);
  const [level, setLevel] = useState(1);
  const [targetsProgress, setTargetsProgress] = useState({ hit: 0, total: PINBALL_LEVELS[0].targets.length });
  const [banner, setBanner] = useState<string | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const ballRef = useRef({ x: 302, y: 365, vx: 0, vy: 0, inPlay: false, enteredArena: false });
  const flippersRef = useRef({ left: false, right: false, lAngle: 0.42, rAngle: Math.PI - 0.42 });
  const leftPointersRef = useRef<Set<number>>(new Set());
  const rightPointersRef = useRef<Set<number>>(new Set());

  const levelRef = useRef(1);
  const clearedAllRef = useRef(false);
  const runtimeRef = useRef(buildLevelRuntime(PINBALL_LEVELS[0]));
  const slingFlashRef = useRef({ left: 0, right: 0 });
  const scoreRef = useRef(0);
  const ballsRef = useRef(3);
  const multRef = useRef(1);
  const elapsedRef = useRef(0);
  const stallTimerRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const bannerTimerRef = useRef<number | null>(null);

  const rimCdRef = useRef(0);
  const ballSaveRef = useRef(0);

  stateRef.current = gameState;

  const showBanner = useCallback((text: string, ms = 1350) => {
    setBanner(text);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), ms);
  }, []);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const loadPinballLevel = useCallback(
    (lvlNum: number, resetBall = true) => {
      const cfg = PINBALL_LEVELS[Math.min(PINBALL_LEVELS.length - 1, Math.max(0, lvlNum - 1))];
      levelRef.current = cfg.level;
      setLevel(cfg.level);
      runtimeRef.current = buildLevelRuntime(cfg);
      setTargetsProgress({ hit: 0, total: cfg.targets.length });
      slingFlashRef.current = { left: 0, right: 0 };
      stallTimerRef.current = 0;
      if (resetBall) {
        ballRef.current = { x: 302, y: 365, vx: 0, vy: 0, inPlay: false, enteredArena: false };
        ballSaveRef.current = 0;
      }
      showBanner(`LVL ${cfg.level}/10 · ${cfg.title.toUpperCase()}`, 1400);
    },
    [showBanner]
  );

  const finishGame = useCallback(
    (didClearAll = false) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      clearedAllRef.current = didClearAll;
      const won = didClearAll || levelRef.current >= 5 || scoreRef.current >= 1400;
      if (won) {
        sound.playWin();
        sound.playCrowdCheer('win');
        haptics.win();
      } else {
        sound.playGameOver();
        haptics.error();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'neonpinball',
        score: scoreRef.current,
        won,
        durationSeconds: elapsedRef.current,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const launchBall = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const b = ballRef.current;
    if (b.inPlay) return;
    const cfg = PINBALL_LEVELS[levelRef.current - 1] ?? PINBALL_LEVELS[0];
    b.inPlay = true;
    b.enteredArena = false;
    b.x = 302;
    b.y = 355;
    b.vx = -22 - Math.random() * 22;
    b.vy = -(790 + Math.random() * 75);
    ballSaveRef.current = cfg.saveTime;
    stallTimerRef.current = 0;
    sound.playPowerUp();
    haptics.powerUp();
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const lvl = levelRef.current;
    const rt = runtimeRef.current;

    // Table surface
    const tableBg = ctx.createLinearGradient(0, 0, 0, H);
    tableBg.addColorStop(0, '#070C1B');
    tableBg.addColorStop(0.55, '#0B132B');
    tableBg.addColorStop(1, '#060A16');
    ctx.fillStyle = tableBg;
    ctx.fillRect(0, 0, W, H);
    const tableGlow = ctx.createRadialGradient(ARCH_CX, ARCH_CY + 20, 14, ARCH_CX, ARCH_CY + 20, W * 0.72);
    tableGlow.addColorStop(0, lvl >= 8 ? 'rgba(168, 85, 247, 0.16)' : 'rgba(56, 189, 248, 0.14)');
    tableGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = tableGlow;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = lvl >= 8 ? '#7C3AED' : lvl >= 5 ? '#0284C7' : '#1E3A8A';
    ctx.lineWidth = 3;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    // Subtle table level watermark
    ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.font = 'bold 42px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`L${lvl}`, 148, 292);

    // Shooter lane divider
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(SHOOTER_WALL_X, 136);
    ctx.lineTo(SHOOTER_WALL_X, H - 10);
    ctx.stroke();

    // One-way shooter gate line
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(SHOOTER_WALL_X, 136);
    ctx.lineTo(314, 96);
    ctx.stroke();
    ctx.setLineDash([]);

    // Top curved arch matching wall edges cleanly
    ctx.strokeStyle = lvl >= 8 ? '#A855F7' : '#2563EB';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(ARCH_CX, ARCH_CY, ARCH_R, Math.PI, 0);
    ctx.stroke();

    // Angled guide rails for higher levels
    if (rt.rails.length > 0) {
      ctx.strokeStyle = '#60A5FA';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (const rl of rt.rails) {
        ctx.beginPath();
        ctx.moveTo(rl.ax, rl.ay);
        ctx.lineTo(rl.bx, rl.by);
        ctx.stroke();
      }
    }

    // Drop targets
    for (const t of rt.targets) {
      ctx.fillStyle = t.hit ? '#1E293B' : '#10B981';
      ctx.beginPath();
      ctx.roundRect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h, 4);
      ctx.fill();
      if (!t.hit) {
        ctx.strokeStyle = '#6EE7B7';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }

    // Moving Shield Guard Bars
    for (const g of rt.guards) {
      ctx.fillStyle = g.color;
      ctx.beginPath();
      ctx.roundRect(g.x - g.w / 2, g.y - 4.5, g.w, 9, 4.5);
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Bumpers
    for (const bmp of rt.bumpers) {
      ctx.fillStyle = bmp.flash > 0 ? '#FFFFFF' : bmp.color;
      ctx.beginPath();
      ctx.arc(bmp.x, bmp.y, bmp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#070C1B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bmp.x, bmp.y, bmp.r * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      if ((bmp.maxHp ?? 1) > 1 && bmp.hp > 1) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bmp.x, bmp.y, bmp.r + 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Slingshots
    ctx.fillStyle = slingFlashRef.current.left > 0 ? '#38BDF8' : '#1D4ED8';
    ctx.beginPath();
    ctx.moveTo(24, 286);
    ctx.lineTo(68, 340);
    ctx.lineTo(24, 346);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#60A5FA';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = slingFlashRef.current.right > 0 ? '#38BDF8' : '#1D4ED8';
    ctx.beginPath();
    ctx.moveTo(274, 286);
    ctx.lineTo(230, 340);
    ctx.lineTo(274, 346);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inlane flipper guide rails
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(14, 346);
    ctx.lineTo(LEFT_PIVOT.x, LEFT_PIVOT.y);
    ctx.moveTo(SHOOTER_WALL_X - 2, 346);
    ctx.lineTo(RIGHT_PIVOT.x, RIGHT_PIVOT.y);
    ctx.stroke();

    // Flippers
    const fl = flippersRef.current;
    const drawFlipper = (px: number, py: number, angle: number) => {
      const ex = px + Math.cos(angle) * FLIPPER_LEN;
      const ey = py + Math.sin(angle) * FLIPPER_LEN;
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = FLIPPER_R * 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.fillStyle = '#E0F2FE';
      ctx.beginPath();
      ctx.arc(px, py, 3, 0, Math.PI * 2);
      ctx.fill();
    };
    drawFlipper(LEFT_PIVOT.x, LEFT_PIVOT.y, fl.lAngle);
    drawFlipper(RIGHT_PIVOT.x, RIGHT_PIVOT.y, fl.rAngle);

    // Launch Ball-Saver Shield Bar across drain gap
    if (ballSaveRef.current > 0) {
      const blink = ballSaveRef.current > 1.5 || Math.floor(elapsedRef.current * 8) % 2 === 0;
      if (blink) {
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(LEFT_PIVOT.x + 28, H - 22);
        ctx.lineTo(RIGHT_PIVOT.x - 28, H - 22);
        ctx.stroke();
        ctx.fillStyle = '#67E8F9';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`SAVE ${Math.ceil(ballSaveRef.current)}s`, (LEFT_PIVOT.x + RIGHT_PIVOT.x) / 2, H - 29);
      }
    }

    // Ball + shooter hint
    const b = ballRef.current;
    if (!b.inPlay) {
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(297, b.y + BALL_R + 3, 10, 14);
    }
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(b.x, b.y, BALL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, []);

  const startGame = useCallback(() => {
    leftPointersRef.current.clear();
    rightPointersRef.current.clear();
    flippersRef.current = { left: false, right: false, lAngle: 0.42, rAngle: Math.PI - 0.42 };
    clearedAllRef.current = false;
    scoreRef.current = 0;
    ballsRef.current = 3;
    multRef.current = 1;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    setScore(0);
    setBallsLeft(3);
    setMult(1);
    setRewardSummary(null);
    loadPinballLevel(1, true);
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, loadPinballLevel]);

  const togglePause = useCallback(() => {
    setGameState((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.025, (now - last) / 1000);
      last = now;
      elapsedRef.current += dt;
      if (rimCdRef.current > 0) rimCdRef.current = Math.max(0, rimCdRef.current - dt);
      if (ballSaveRef.current > 0 && ballRef.current.inPlay) {
        ballSaveRef.current = Math.max(0, ballSaveRef.current - dt);
      }

      const cfg = PINBALL_LEVELS[levelRef.current - 1] ?? PINBALL_LEVELS[0];
      const rt = runtimeRef.current;

      // Animate moving bumpers & guard bars
      for (const bmp of rt.bumpers) {
        if (bmp.flash > 0) bmp.flash = Math.max(0, bmp.flash - dt);
        if (bmp.moveAmpX && bmp.moveSpeed) {
          bmp.x = bmp.baseX + Math.sin(elapsedRef.current * bmp.moveSpeed + (bmp.phase ?? 0)) * bmp.moveAmpX;
        }
      }
      for (const g of rt.guards) {
        const halfSpan = (g.maxX - g.minX - g.w) / 2;
        const mid = (g.minX + g.maxX) / 2;
        g.x = mid + Math.sin(elapsedRef.current * g.speed + g.phase) * Math.max(8, halfSpan);
      }
      if (slingFlashRef.current.left > 0) {
        slingFlashRef.current.left = Math.max(0, slingFlashRef.current.left - dt);
      }
      if (slingFlashRef.current.right > 0) {
        slingFlashRef.current.right = Math.max(0, slingFlashRef.current.right - dt);
      }

      const b = ballRef.current;
      const fl = flippersRef.current;
      const targetL = fl.left ? -0.48 : 0.42;
      const targetR = fl.right ? Math.PI + 0.48 : Math.PI - 0.42;

      const STEPS = 6;
      const subDt = dt / STEPS;

      const collideSegment = (
        ax: number,
        ay: number,
        bx: number,
        by: number,
        segR: number,
        restitution: number,
        kickSpeed = 0
      ): boolean => {
        const abx = bx - ax;
        const aby = by - ay;
        const lenSq = abx * abx + aby * aby;
        if (lenSq < 0.001) return false;
        const t = Math.max(0, Math.min(1, ((b.x - ax) * abx + (b.y - ay) * aby) / lenSq));
        const cx = ax + abx * t;
        const cy = ay + aby * t;
        const dx = b.x - cx;
        const dy = b.y - cy;
        const dist = Math.hypot(dx, dy);
        const minDist = BALL_R + segR;
        if (dist < minDist && dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          b.x = cx + nx * minDist;
          b.y = cy + ny * minDist;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= (1 + restitution) * dot * nx;
            b.vy -= (1 + restitution) * dot * ny;
          }
          if (kickSpeed > 0) {
            b.vx = nx * kickSpeed + (Math.random() - 0.5) * 35;
            b.vy = ny * kickSpeed - 60;
          }
          return true;
        }
        return false;
      };

      const collideRect = (
        cx: number,
        cy: number,
        w: number,
        h: number,
        rest = 0.85
      ): boolean => {
        const rx = cx - w / 2;
        const ry = cy - h / 2;
        const closestX = Math.max(rx, Math.min(b.x, rx + w));
        const closestY = Math.max(ry, Math.min(b.y, ry + h));
        const dx = b.x - closestX;
        const dy = b.y - closestY;
        const dist = Math.hypot(dx, dy);
        if (dist < BALL_R) {
          const nx = dist > 0.01 ? dx / dist : 0;
          const ny = dist > 0.01 ? dy / dist : 1;
          b.x = closestX + nx * BALL_R;
          b.y = closestY + ny * BALL_R;
          const dot = b.vx * nx + b.vy * ny;
          if (dot < 0) {
            b.vx -= (1 + rest) * dot * nx;
            b.vy -= (1 + rest) * dot * ny;
          }
          return true;
        }
        return false;
      };

      // Anti-stall protection if ball lingers nearly motionless inside arena
      if (b.inPlay && b.enteredArena) {
        if (Math.hypot(b.vx, b.vy) < 18) {
          stallTimerRef.current += dt;
          if (stallTimerRef.current > 0.7) {
            b.vx += (Math.random() < 0.5 ? -1 : 1) * 145;
            b.vy -= 180;
            stallTimerRef.current = 0;
          }
        } else {
          stallTimerRef.current = 0;
        }
      }

      let levelClearedThisFrame = false;

      for (let step = 0; step < STEPS && !levelClearedThisFrame; step++) {
        const prevL = fl.lAngle;
        const prevR = fl.rAngle;
        fl.lAngle += (targetL - fl.lAngle) * Math.min(1, subDt * 26);
        fl.rAngle += (targetR - fl.rAngle) * Math.min(1, subDt * 26);
        const lOmega = (fl.lAngle - prevL) / Math.max(0.0001, subDt);
        const rOmega = (fl.rAngle - prevR) / Math.max(0.0001, subDt);

        if (!b.inPlay) continue;

        b.vy += cfg.gravity * diffRef.current.speedScale * subDt;
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > 920) {
          b.vx = (b.vx / spd) * 920;
          b.vy = (b.vy / spd) * 920;
        }
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;

        if (b.x < SHOOTER_WALL_X - BALL_R - 4) {
          b.enteredArena = true;
        }

        // Outer side walls & top curved arch
        const minLeft = 11.5 + BALL_R;
        const maxRight = W - 11.5 - BALL_R;
        if (b.x < minLeft) {
          b.x = minLeft;
          if (b.vx < -95 && rimCdRef.current <= 0) {
            sound.playRim();
            rimCdRef.current = 0.08;
          }
          b.vx = Math.abs(b.vx) * 0.85;
        }
        if (b.x > maxRight) {
          b.x = maxRight;
          if (b.vx > 95 && rimCdRef.current <= 0) {
            sound.playRim();
            rimCdRef.current = 0.08;
          }
          b.vx = -Math.abs(b.vx) * 0.85;
        }

        if (b.y < ARCH_CY) {
          const dx = b.x - ARCH_CX;
          const dy = b.y - ARCH_CY;
          const dist = Math.hypot(dx, dy);
          const maxArch = ARCH_R - BALL_R - 2;
          if (dist > maxArch && dist > 0.01) {
            const nx = dx / dist;
            const ny = dy / dist;
            b.x = ARCH_CX + nx * maxArch;
            b.y = ARCH_CY + ny * maxArch;
            const dot = b.vx * nx + b.vy * ny;
            if (dot > 0) {
              b.vx -= 1.82 * dot * nx;
              b.vy -= 1.82 * dot * ny;
            }
          }
        }

        // Solid shooter divider wall & one-way top gate
        if (collideSegment(SHOOTER_WALL_X, 136, SHOOTER_WALL_X, H - 10, 2.5, 0.82) && b.enteredArena && rimCdRef.current <= 0) {
          sound.playRim();
          rimCdRef.current = 0.08;
        }
        if (b.enteredArena && collideSegment(SHOOTER_WALL_X, 136, 314, 96, 2, 0.82) && rimCdRef.current <= 0) {
          sound.playRim();
          rimCdRef.current = 0.08;
        }

        // Level Angled Guide Rails
        for (const rl of rt.rails) {
          if (collideSegment(rl.ax, rl.ay, rl.bx, rl.by, 2, 0.85) && rimCdRef.current <= 0) {
            sound.playRim();
            rimCdRef.current = 0.08;
          }
        }

        // Moving Shield Guard Bars
        for (const g of rt.guards) {
          if (collideRect(g.x, g.y, g.w, 9, 0.9) && rimCdRef.current <= 0) {
            sound.playRim();
            haptics.impact();
            rimCdRef.current = 0.08;
          }
        }

        // Solid Drop Targets
        for (const t of rt.targets) {
          if (t.hit) continue;
          if (collideRect(t.x, t.y, t.w, t.h, 0.85)) {
            b.vy = Math.max(b.vy, 110);
            t.hit = true;
            scoreRef.current += 100 * multRef.current;
            setScore(scoreRef.current);
            const hitCount = rt.targets.filter((tg) => tg.hit).length;
            setTargetsProgress({ hit: hitCount, total: rt.targets.length });
            sound.playScore();
            haptics.score();

            if (hitCount === rt.targets.length) {
              const lvlBonus = 300 + levelRef.current * 100;
              scoreRef.current += lvlBonus;
              setScore(scoreRef.current);
              multRef.current = Math.min(5, multRef.current + 1);
              setMult(multRef.current);

              if (levelRef.current >= PINBALL_LEVELS.length) {
                scoreRef.current += 1500;
                setScore(scoreRef.current);
                showBanner('ALL 10 LEVELS CLEARED! +1500', 2200);
                finishGame(true);
                return;
              } else {
                const nextLvl = levelRef.current + 1;
                if (nextLvl === 4 || nextLvl === 7 || nextLvl === 10) {
                  ballsRef.current = Math.min(5, ballsRef.current + 1);
                  setBallsLeft(ballsRef.current);
                }
                sound.playLevelUp();
                sound.playCrowdCheer('goal');
                haptics.win();
                loadPinballLevel(nextLvl, true);
                levelClearedThisFrame = true;
                break;
              }
            }
          }
        }
        if (levelClearedThisFrame) break;

        // Bumpers
        for (const bmp of rt.bumpers) {
          const dx = b.x - bmp.x;
          const dy = b.y - bmp.y;
          const dist = Math.hypot(dx, dy);
          const minD = bmp.r + BALL_R;
          if (dist < minD && dist > 0.01) {
            const nx = dx / dist;
            const ny = dy / dist;
            b.x = bmp.x + nx * minD;
            b.y = bmp.y + ny * minD;
            const boost = 365 + levelRef.current * 8;
            b.vx = nx * boost;
            b.vy = ny * boost;
            bmp.flash = 0.14;
            if ((bmp.maxHp ?? 1) > 1 && bmp.hp > 1) {
              bmp.hp -= 1;
              scoreRef.current += Math.round(bmp.pts * 0.5) * multRef.current;
            } else {
              if (bmp.maxHp) bmp.hp = bmp.maxHp;
              scoreRef.current += bmp.pts * multRef.current;
            }
            setScore(scoreRef.current);
            sound.playHit();
            haptics.impact();
          }
        }

        // Solid Slingshots
        if (collideSegment(24, 286, 68, 340, 2, 0.85, 340)) {
          slingFlashRef.current.left = 0.12;
          scoreRef.current += 30 * multRef.current;
          setScore(scoreRef.current);
          sound.playBounce();
          haptics.impact();
        }
        collideSegment(24, 286, 24, 346, 2, 0.75);
        collideSegment(24, 346, 68, 340, 2, 0.75);

        if (collideSegment(274, 286, 230, 340, 2, 0.85, 340)) {
          slingFlashRef.current.right = 0.12;
          scoreRef.current += 30 * multRef.current;
          setScore(scoreRef.current);
          sound.playBounce();
          haptics.impact();
        }
        collideSegment(274, 286, 274, 346, 2, 0.75);
        collideSegment(274, 346, 230, 340, 2, 0.75);

        // Inlane Flipper Feed Rails
        collideSegment(14, 346, LEFT_PIVOT.x, LEFT_PIVOT.y, 2.5, 0.45);
        collideSegment(SHOOTER_WALL_X - 2, 346, RIGHT_PIVOT.x, RIGHT_PIVOT.y, 2.5, 0.45);

        // Swept Flipper Segment Collision
        const resolveFlipper = (px: number, py: number, angle: number, omega: number, isPressed: boolean) => {
          const ex = px + Math.cos(angle) * FLIPPER_LEN;
          const ey = py + Math.sin(angle) * FLIPPER_LEN;
          const abx = ex - px;
          const aby = ey - py;
          const t = Math.max(0, Math.min(1, ((b.x - px) * abx + (b.y - py) * aby) / (FLIPPER_LEN * FLIPPER_LEN)));
          const cx = px + abx * t;
          const cy = py + aby * t;
          const dx = b.x - cx;
          const dy = b.y - cy;
          const dist = Math.hypot(dx, dy);
          const minDist = BALL_R + FLIPPER_R;
          if (dist < minDist && dist > 0.001) {
            const nx = dx / dist;
            const ny = dy / dist;
            b.x = cx + nx * minDist;
            b.y = cy + ny * minDist;

            const lever = t * FLIPPER_LEN;
            const surfVx = -Math.sin(angle) * omega * lever;
            const surfVy = Math.cos(angle) * omega * lever;
            const relVx = b.vx - surfVx;
            const relVy = b.vy - surfVy;
            const relDot = relVx * nx + relVy * ny;

            if (relDot < 0) {
              const restitution = 0.55;
              b.vx = surfVx + (relVx - (1 + restitution) * relDot * nx);
              b.vy = surfVy + (relVy - (1 + restitution) * relDot * ny);
            }

            if (isPressed && Math.abs(omega) > 0.5) {
              const tipPower = 480 + t * 220;
              b.vx += nx * tipPower * 0.45 + (cx - 149) * 0.8;
              b.vy = Math.min(b.vy, -(tipPower * 0.85));
            }
            sound.playBounce();
            haptics.impact();
          }
        };

        resolveFlipper(LEFT_PIVOT.x, LEFT_PIVOT.y, fl.lAngle, lOmega, fl.left);
        resolveFlipper(RIGHT_PIVOT.x, RIGHT_PIVOT.y, fl.rAngle, rOmega, fl.right);

        // Drain check (with level-based launch ball-saver)
        if (b.y > H + 15) {
          if (ballSaveRef.current > 0) {
            ballSaveRef.current = 0;
            b.inPlay = true;
            b.enteredArena = false;
            b.x = 302;
            b.y = 355;
            b.vx = -22 - Math.random() * 20;
            b.vy = -(790 + Math.random() * 60);
            sound.playPowerUp();
            haptics.powerUp();
            break;
          }
          ballsRef.current -= 1;
          setBallsLeft(ballsRef.current);
          multRef.current = 1;
          setMult(1);
          sound.playError();
          haptics.error();
          if (ballsRef.current <= 0) {
            finishGame(false);
            return;
          }
          ballRef.current = { x: 302, y: 365, vx: 0, vy: 0, inPlay: false, enteredArena: false };
          break;
        }
      }

      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, loadPinballLevel, showBanner]);

  useEffect(() => {
    const clearFlippers = () => {
      leftPointersRef.current.clear();
      rightPointersRef.current.clear();
      flippersRef.current.left = false;
      flippersRef.current.right = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if ((e.key === 'q' || e.key === 'Q') && !e.repeat) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') {
        flippersRef.current.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S' || e.key === 'x' || e.key === 'X') {
        flippersRef.current.right = true;
      }
      if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && !e.repeat) {
        e.preventDefault();
        launchBall();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A' || e.key === 'z' || e.key === 'Z') {
        flippersRef.current.left = false;
      }
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S' || e.key === 'x' || e.key === 'X') {
        flippersRef.current.right = false;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearFlippers);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearFlippers);
    };
  }, [launchBall, togglePause]);

  return (
    <GameLayout
      gameId="neonpinball"
      gameState={gameState}
      score={score}
      won={clearedAllRef.current || level >= 5 || score >= 1400}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5 font-mono text-xs font-bold">
          <span className="px-2 py-0.5 rounded-md bg-blue-500/20 text-sky-300">
            L{level}/10
          </span>
          <span className="text-emerald-400">
            {targetsProgress.hit}/{targetsProgress.total}
          </span>
          <span className="text-amber-400">{mult}x</span>
          <span className="text-slate-400">Balls {ballsLeft}</span>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2 min-h-0">
        <div className="relative rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl shrink min-h-0">
          <canvas
            ref={canvasRef}
            className="block w-auto h-auto max-h-[calc(100dvh-215px)] aspect-[330/430] max-w-[330px] rounded-xl touch-none"
          />
          {banner && (
            <div className="pointer-events-none absolute top-3 inset-x-0 flex justify-center">
              <span className="px-3.5 py-1 rounded-xl bg-slate-950/90 border border-sky-400/50 font-display text-xs font-extrabold text-white shadow-xl animate-arcade-pop">
                {banner}
              </span>
            </div>
          )}
        </div>

        <div className="w-full max-w-[330px] grid grid-cols-3 gap-2 touch-none">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              leftPointersRef.current.add(e.pointerId);
              flippersRef.current.left = true;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              haptics.tap();
            }}
            onPointerUp={(e) => {
              leftPointersRef.current.delete(e.pointerId);
              flippersRef.current.left = leftPointersRef.current.size > 0;
            }}
            onPointerCancel={(e) => {
              leftPointersRef.current.delete(e.pointerId);
              flippersRef.current.left = leftPointersRef.current.size > 0;
            }}
            onLostPointerCapture={(e) => {
              leftPointersRef.current.delete(e.pointerId);
              flippersRef.current.left = leftPointersRef.current.size > 0;
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white font-display font-bold text-sm cursor-pointer touch-none"
          >
            Left Flip
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              launchBall();
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="min-h-[54px] rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer touch-none"
          >
            <Rocket className="w-4 h-4" />
            Launch
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              rightPointersRef.current.add(e.pointerId);
              flippersRef.current.right = true;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              haptics.tap();
            }}
            onPointerUp={(e) => {
              rightPointersRef.current.delete(e.pointerId);
              flippersRef.current.right = rightPointersRef.current.size > 0;
            }}
            onPointerCancel={(e) => {
              rightPointersRef.current.delete(e.pointerId);
              flippersRef.current.right = rightPointersRef.current.size > 0;
            }}
            onLostPointerCapture={(e) => {
              rightPointersRef.current.delete(e.pointerId);
              flippersRef.current.right = rightPointersRef.current.size > 0;
            }}
            onContextMenu={(e) => e.preventDefault()}
            className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white font-display font-bold text-sm cursor-pointer touch-none"
          >
            Right Flip
          </button>
        </div>
      </div>
    </GameLayout>
  );
}
