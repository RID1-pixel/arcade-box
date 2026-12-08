import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Crosshair, Heart } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { ParticleSystem } from '../../utils/particles';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';
import { HoldButton } from '../../utils/multiTouch';
import { ControlModeToggle, VirtualJoystick } from '../ui/VirtualJoystick';

const W = 340;
const H = 420;
const BASE_PADDLE_W = 76;
const WIDE_PADDLE_W = 114;
const PADDLE_H = 12;
const PADDLE_Y = H - 28;
const BALL_R = 6.5;
const MAX_LEVEL = 10;
const MAX_BALL_SPEED = 660;
const getStageSpeedBoost = (lvl: number) => Math.max(0, lvl - 1) * 34;

type PowerUpType = 'LASER' | 'WIDE' | 'SLOW' | 'FIRE' | 'MULTI';

interface PowerUpMeta {
  label: string;
  short: string;
  color: string;
  duration: number;
}

const POWER_UPS: Record<PowerUpType, PowerUpMeta> = {
  LASER: { label: 'Laser', short: 'L', color: '#F43F5E', duration: 10 },
  WIDE: { label: 'Wide', short: 'W', color: '#3B82F6', duration: 10 },
  SLOW: { label: 'Slow', short: 'S', color: '#10B981', duration: 9 },
  FIRE: { label: 'Fireball', short: 'F', color: '#F97316', duration: 8 },
  MULTI: { label: 'Multi', short: 'M', color: '#A855F7', duration: 0 },
};

const POWER_UP_KEYS: PowerUpType[] = ['LASER', 'WIDE', 'SLOW', 'FIRE', 'MULTI'];

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
}

interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  stuck: boolean;
}

interface FallingCapsule {
  x: number;
  y: number;
  w: number;
  h: number;
  vy: number;
  type: PowerUpType;
}

interface LaserBolt {
  x: number;
  y: number;
  vy: number;
}

const ROW_COLORS = ['#38BDF8', '#3B82F6', '#6366F1', '#8B5CF6', '#10B981', '#EC4899', '#F59E0B'];

// 10 handcrafted brick patterns (7 columns wide)
const LEVEL_PATTERNS: number[][][] = [
  // Level 1: Classic Starter Wall
  [
    [2, 2, 2, 2, 2, 2, 2],
    [1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1],
  ],
  // Level 2: Twin Towers
  [
    [2, 2, 0, 1, 0, 2, 2],
    [1, 1, 0, 2, 0, 1, 1],
    [1, 1, 1, 1, 1, 1, 1],
    [1, 1, 0, 1, 0, 1, 1],
    [2, 1, 0, 0, 0, 1, 2],
  ],
  // Level 3: Checkerboard Fortress
  [
    [2, 1, 2, 1, 2, 1, 2],
    [1, 2, 1, 2, 1, 2, 1],
    [2, 1, 2, 1, 2, 1, 2],
    [1, 1, 1, 1, 1, 1, 1],
    [1, 0, 1, 0, 1, 0, 1],
  ],
  // Level 4: Diamond Core
  [
    [0, 0, 1, 2, 1, 0, 0],
    [0, 1, 2, 3, 2, 1, 0],
    [1, 2, 1, 2, 1, 2, 1],
    [0, 1, 2, 1, 2, 1, 0],
    [0, 0, 1, 2, 1, 0, 0],
  ],
  // Level 5: Arcade Crest
  [
    [0, 2, 0, 0, 0, 2, 0],
    [0, 0, 2, 1, 2, 0, 0],
    [0, 1, 1, 2, 1, 1, 0],
    [1, 1, 2, 1, 2, 1, 1],
    [1, 0, 1, 1, 1, 0, 1],
    [1, 0, 0, 0, 0, 0, 1],
  ],
  // Level 6: Chevron Arrows
  [
    [1, 0, 0, 2, 0, 0, 1],
    [1, 1, 0, 2, 0, 1, 1],
    [2, 1, 1, 3, 1, 1, 2],
    [1, 2, 1, 2, 1, 2, 1],
    [0, 1, 2, 1, 2, 1, 0],
  ],
  // Level 7: Fortress Gate
  [
    [2, 2, 2, 3, 2, 2, 2],
    [2, 1, 1, 1, 1, 1, 2],
    [2, 1, 2, 3, 2, 1, 2],
    [2, 1, 1, 1, 1, 1, 2],
    [2, 0, 2, 0, 2, 0, 2],
  ],
  // Level 8: Zig-Zag Wave
  [
    [3, 1, 1, 2, 1, 1, 3],
    [1, 2, 1, 1, 1, 2, 1],
    [1, 1, 2, 3, 2, 1, 1],
    [2, 1, 1, 2, 1, 1, 2],
    [1, 2, 1, 1, 1, 2, 1],
    [1, 1, 2, 1, 2, 1, 1],
  ],
  // Level 9: Citadel Grid
  [
    [3, 2, 3, 2, 3, 2, 3],
    [2, 1, 2, 1, 2, 1, 2],
    [2, 2, 3, 3, 3, 2, 2],
    [1, 2, 1, 2, 1, 2, 1],
    [2, 1, 2, 1, 2, 1, 2],
    [1, 1, 1, 2, 1, 1, 1],
  ],
  // Level 10: Grand Finale Crown
  [
    [3, 0, 3, 3, 3, 0, 3],
    [3, 2, 3, 2, 3, 2, 3],
    [2, 2, 2, 3, 2, 2, 2],
    [2, 1, 2, 2, 2, 1, 2],
    [1, 2, 1, 2, 1, 2, 1],
    [2, 1, 2, 1, 2, 1, 2],
  ],
];

function createStageBricks(stage: number): Brick[] {
  const idx = Math.max(0, Math.min(LEVEL_PATTERNS.length - 1, stage - 1));
  const pattern = LEVEL_PATTERNS[idx];
  const cols = 7;
  const padX = 12;
  const gap = 6;
  const brickW = (W - padX * 2 - gap * (cols - 1)) / cols;
  const brickH = 15;
  const bricks: Brick[] = [];

  for (let r = 0; r < pattern.length; r++) {
    for (let c = 0; c < cols; c++) {
      const hp = pattern[r][c];
      if (!hp) continue;
      bricks.push({
        x: padX + c * (brickW + gap),
        y: 34 + r * (brickH + gap),
        w: brickW,
        h: brickH,
        hp,
        maxHp: hp,
        color:
          hp === 3
            ? '#F59E0B'
            : hp === 2
              ? '#94A3B8'
              : ROW_COLORS[(r + stage - 1) % ROW_COLORS.length],
      });
    }
  }
  return bricks;
}

export function BrickBreakerGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffRef = useRef(
    getDifficultyConfig(tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty)
  );
  diffRef.current = getDifficultyConfig(
    tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty
  );
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const lobbyMatchRef = useRef(lobbyMatch);
  lobbyMatchRef.current = lobbyMatch;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [startLevel, setStartLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiLives, setAiLives] = useState(3);
  const [aiStage, setAiStage] = useState(1);
  const [aiFlash, setAiFlash] = useState<string | null>(null);
  const [lives, setLives] = useState(3);
  const [stage, setStage] = useState(1);
  const [wonAll, setWonAll] = useState(false);
  const [ballWaiting, setBallWaiting] = useState(true);
  const [activeTimers, setActiveTimers] = useState<Partial<Record<PowerUpType, number>>>({});
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const aiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const paddleXRef = useRef((W - BASE_PADDLE_W) / 2);
  const paddleTiltRef = useRef(0);
  const paddleWRef = useRef(BASE_PADDLE_W);
  const aiPaddleXRef = useRef((W - BASE_PADDLE_W) / 2);
  const aiPaddleWRef = useRef(BASE_PADDLE_W);
  const aiBallsRef = useRef<Ball[]>([
    { x: W / 2, y: PADDLE_Y - BALL_R - 1, vx: -155, vy: -225, stuck: false },
  ]);
  const aiRespawnRef = useRef(0);
  const aiDeadRef = useRef(false);
  const aiLivesRef = useRef(3);
  const aiCapsulesRef = useRef<FallingCapsule[]>([]);
  const aiLasersRef = useRef<LaserBolt[]>([]);
  const aiTimersRef = useRef<Partial<Record<PowerUpType, number>>>({});
  const aiAutoFireRef = useRef(0);
  const aiAimJitterRef = useRef(0);
  const aiBricksRef = useRef<Brick[]>(createStageBricks(1));
  const aiStageRef = useRef(1);
  const aiParticlesRef = useRef(new ParticleSystem());
  const aiFlashTimerRef = useRef<number | null>(null);
  const oppInterpRef = useRef({
    px: (W - BASE_PADDLE_W) / 2,
    bx: W / 2,
    by: PADDLE_Y - BALL_R - 1,
    vx: 0,
    vy: 0,
    lastKey: '',
    lastBx: W / 2,
    lastBy: PADDLE_Y - BALL_R - 1,
    lastRecvMs: 0,
  });
  const ballsRef = useRef<Ball[]>([
    { x: W / 2, y: PADDLE_Y - BALL_R - 1, vx: 160, vy: -225, stuck: true },
  ]);
  const bricksRef = useRef<Brick[]>(createStageBricks(1));
  const capsulesRef = useRef<FallingCapsule[]>([]);
  const lasersRef = useRef<LaserBolt[]>([]);
  const particlesRef = useRef(new ParticleSystem());
  const timersRef = useRef<Partial<Record<PowerUpType, number>>>({});
  const autoFireCooldownRef = useRef(0);
  const manualFireCooldownRef = useRef(0);

  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const livesRef = useRef(3);
  const stageRef = useRef(1);
  const bricksBrokenRef = useRef(0);
  const lastCapBrickRef = useRef(0);
  const aiBricksBrokenRef = useRef(0);
  const aiLastCapBrickRef = useRef(0);
  const stageClearedRef = useRef(false);
  const keysRef = useRef<{ left: boolean; right: boolean }>({ left: false, right: false });
  const joyXRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef<number>(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  useEffect(() => {
    return () => {
      if (aiFlashTimerRef.current !== null) {
        window.clearTimeout(aiFlashTimerRef.current);
      }
    };
  }, []);

  const clearPowerUps = useCallback(() => {
    timersRef.current = {};
    paddleWRef.current = BASE_PADDLE_W;
    capsulesRef.current = [];
    lasersRef.current = [];
    setActiveTimers({});
  }, []);

  const clearAiPowerUps = useCallback(() => {
    aiTimersRef.current = {};
    aiPaddleWRef.current = BASE_PADDLE_W;
    aiCapsulesRef.current = [];
    aiLasersRef.current = [];
    aiAutoFireRef.current = 0;
  }, []);

  const resetBallOnPaddle = useCallback(() => {
    const pw = paddleWRef.current;
    const speedBoost = getStageSpeedBoost(stageRef.current);
    const slowScale = (timersRef.current.SLOW ?? 0) > 0 ? 0.68 : 1;
    const speedScale = slowScale * diffRef.current.speedScale;
    ballsRef.current = [
      {
        x: paddleXRef.current + pw / 2,
        y: PADDLE_Y - BALL_R - 1,
        vx: (Math.random() > 0.5 ? 1 : -1) * (155 + speedBoost * 0.5) * speedScale,
        vy: -(225 + speedBoost) * speedScale,
        stuck: true,
      },
    ];
    setBallWaiting(true);
  }, []);

  const fireTwinLasers = useCallback((manual = false) => {
    if (stateRef.current !== 'PLAYING') return;
    if ((timersRef.current.LASER ?? 0) <= 0) return;
    if (manual && manualFireCooldownRef.current > 0) return;

    const px = paddleXRef.current;
    const pw = paddleWRef.current;
    lasersRef.current.push(
      { x: px + 8, y: PADDLE_Y - 8, vy: -440 },
      { x: px + pw - 8, y: PADDLE_Y - 8, vy: -440 }
    );
    if (manual) {
      manualFireCooldownRef.current = 0.18;
    }
    sound.playLaser();
  }, []);

  const launchOrFire = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    let launched = false;
    for (const b of ballsRef.current) {
      if (b.stuck) {
        b.stuck = false;
        launched = true;
      }
    }
    if (launched) {
      setBallWaiting(false);
      sound.playTap();
      haptics.tap();
      return;
    }
    if ((timersRef.current.LASER ?? 0) > 0) {
      fireTwinLasers(true);
    }
  }, [fireTwinLasers]);

  const applyPowerUp = useCallback((type: PowerUpType) => {
    sound.playPowerUp();
    haptics.powerUp();
    const duration = Math.round(POWER_UPS[type].duration * diffRef.current.powerUpDurationScale * 10) / 10;
    const prevTimers = timersRef.current;

    if (type === 'WIDE') {
      const wasWide = (prevTimers.WIDE ?? 0) > 0;
      paddleWRef.current = WIDE_PADDLE_W;
      if (!wasWide) {
        paddleXRef.current = Math.max(
          6,
          Math.min(W - WIDE_PADDLE_W - 6, paddleXRef.current - (WIDE_PADDLE_W - BASE_PADDLE_W) / 2)
        );
      }
    }

    if (type === 'SLOW') {
      const wasSlow = (prevTimers.SLOW ?? 0) > 0;
      if (!wasSlow) {
        for (const b of ballsRef.current) {
          b.vx *= 0.68;
          b.vy *= 0.68;
        }
      }
    }

    if (type === 'MULTI') {
      const currentBalls = ballsRef.current;
      const source = currentBalls[0];
      if (source && currentBalls.length < 3) {
        if (source.stuck) {
          source.stuck = false;
          setBallWaiting(false);
        }
        const speed = Math.hypot(source.vx, source.vy);
        const angleBase = Math.atan2(source.vy, source.vx);
        const toAdd = 3 - currentBalls.length;
        for (let i = 0; i < toAdd; i++) {
          const offset = i === 0 ? 0.35 : -0.35;
          currentBalls.push({
            x: source.x,
            y: source.y,
            vx: speed * Math.cos(angleBase + offset),
            vy: -Math.abs(speed * Math.sin(angleBase + offset)) || -210,
            stuck: false,
          });
        }
      }
      return;
    }

    if (type === 'LASER') {
      autoFireCooldownRef.current = 0.08;
    }

    timersRef.current = { ...prevTimers, [type]: duration };
    setActiveTimers({ ...timersRef.current });
  }, []);

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      setWonAll(won);
      if (won) {
        sound.playWin();
        sound.playCrowdCheer('win');
      } else {
        sound.playGameOver();
      }

      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'brickbreaker',
        score: scoreRef.current,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
        metrics: {
          bricksBroken: bricksBrokenRef.current,
          stageCleared: stageClearedRef.current,
        },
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
    if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
      canvas.width = W * dpr;
      canvas.height = H * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070E1F');
    bg.addColorStop(1, '#0B1736');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, H * 0.35, 18, W / 2, H * 0.35, W * 0.72);
    glow.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    glow.addColorStop(1, 'rgba(7, 14, 31, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Bricks
    for (const b of bricksRef.current) {
      if (b.hp <= 0) continue;
      if (b.maxHp === 3) {
        ctx.fillStyle = b.hp === 3 ? '#F59E0B' : b.hp === 2 ? '#94A3B8' : '#E2E8F0';
      } else if (b.maxHp === 2) {
        ctx.fillStyle = b.hp === 2 ? '#94A3B8' : '#CBD5E1';
      } else {
        ctx.fillStyle = b.color;
      }
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      ctx.fillRect(b.x + 2, b.y + 1.5, b.w - 4, 2.5);
    }

    // Falling Power-Up Capsules
    for (const cap of capsulesRef.current) {
      const meta = POWER_UPS[cap.type];
      ctx.fillStyle = meta.color;
      ctx.beginPath();
      ctx.roundRect(cap.x, cap.y, cap.w, cap.h, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(meta.short, cap.x + cap.w / 2, cap.y + cap.h / 2 + 0.5);
    }

    // Laser Bolts
    for (const l of lasersRef.current) {
      ctx.fillStyle = '#FDA4AF';
      ctx.beginPath();
      ctx.roundRect(l.x - 1.5, l.y, 3, 11, 1.5);
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(l.x - 1, l.y + 2, 2, 8);
    }

    // Player arena stays clean without overlapping AI sprites

    // Paddle with smooth turning bank tilt & thruster glow
    const px = paddleXRef.current;
    const pw = paddleWRef.current;
    const tilt = paddleTiltRef.current;
    const hasLaser = (timersRef.current.LASER ?? 0) > 0;
    const hasWide = (timersRef.current.WIDE ?? 0) > 0;

    ctx.save();
    ctx.translate(px + pw / 2, PADDLE_Y + PADDLE_H / 2);
    ctx.rotate(tilt);

    if (Math.abs(tilt) > 0.03) {
      const sideX = tilt > 0 ? -pw / 2 : pw / 2;
      const dirSign = tilt > 0 ? -1 : 1;
      ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.beginPath();
      ctx.moveTo(sideX, -3);
      ctx.lineTo(sideX + dirSign * (8 + Math.random() * 6), 0);
      ctx.lineTo(sideX, 3);
      ctx.closePath();
      ctx.fill();
    }

    if (hasLaser) {
      // Twin cannon barrels on paddle
      ctx.fillStyle = '#F43F5E';
      ctx.beginPath();
      ctx.roundRect(-pw / 2 + 5, -PADDLE_H / 2 - 6, 5, 7, 2);
      ctx.roundRect(pw / 2 - 10, -PADDLE_H / 2 - 6, 5, 7, 2);
      ctx.fill();
    }

    const grad = ctx.createLinearGradient(-pw / 2, 0, pw / 2, 0);
    if (hasLaser) {
      grad.addColorStop(0, '#E11D48');
      grad.addColorStop(0.5, '#FB7185');
      grad.addColorStop(1, '#E11D48');
    } else if (hasWide) {
      grad.addColorStop(0, '#1D4ED8');
      grad.addColorStop(0.5, '#60A5FA');
      grad.addColorStop(1, '#1D4ED8');
    } else {
      grad.addColorStop(0, '#2563EB');
      grad.addColorStop(0.5, '#38BDF8');
      grad.addColorStop(1, '#2563EB');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-pw / 2, -PADDLE_H / 2, pw, PADDLE_H, 6);
    ctx.fill();
    ctx.restore();

    // Balls
    const isFire = (timersRef.current.FIRE ?? 0) > 0;
    for (const ball of ballsRef.current) {
      if (isFire) {
        ctx.fillStyle = 'rgba(249, 115, 22, 0.35)';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, BALL_R + 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FDBA74';
      } else {
        ctx.fillStyle = '#FFFFFF';
      }
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, BALL_R, 0, Math.PI * 2);
      ctx.fill();
    }

    particlesRef.current.draw(ctx);

    // Separate AI or Lobby Opponent mini-screen
    const aiCanvas = aiCanvasRef.current;
    const activeLobby = lobbyMatchRef.current;
    if ((isTourneyRef.current || activeLobby) && aiCanvas) {
      const actx = aiCanvas.getContext('2d');
      if (actx) {
        const aw = 136;
        const ah = 168;
        if (aiCanvas.width !== aw * dpr || aiCanvas.height !== ah * dpr) {
          aiCanvas.width = aw * dpr;
          aiCanvas.height = ah * dpr;
        }
        actx.setTransform((aw * dpr) / W, 0, 0, (ah * dpr) / H, 0, 0);

        const isLobbyView = Boolean(activeLobby && !isTourneyRef.current);
        const oppIsHost = activeLobby?.role === 'guest';
        actx.fillStyle = isLobbyView ? (oppIsHost ? '#061024' : '#170712') : '#09071A';
        actx.fillRect(0, 0, W, H);

        if (isLobbyView) {
          const live = activeLobby?.opponentLive;
          const opp = oppInterpRef.current;
          const oppStage = Math.max(1, Math.min(MAX_LEVEL, live?.t ?? 1));
          const previewBricks = createStageBricks(oppStage);
          const remainingCount = live?.s ?? previewBricks.length;
          let drawn = 0;
          for (let bi = previewBricks.length - 1; bi >= 0; bi--) {
            if (drawn >= remainingCount) break;
            drawn++;
            const b = previewBricks[bi];
            actx.fillStyle = b.color;
            actx.beginPath();
            actx.roundRect(b.x, b.y, b.w, b.h, 4);
            actx.fill();
          }

          const ox = Math.max(6, Math.min(W - BASE_PADDLE_W - 6, opp.px));
          const oGrad = actx.createLinearGradient(ox, PADDLE_Y, ox + BASE_PADDLE_W, PADDLE_Y);
          if (oppIsHost) {
            oGrad.addColorStop(0, '#2563EB');
            oGrad.addColorStop(0.5, '#93C5FD');
            oGrad.addColorStop(1, '#2563EB');
          } else {
            oGrad.addColorStop(0, '#E11D48');
            oGrad.addColorStop(0.5, '#FDA4AF');
            oGrad.addColorStop(1, '#E11D48');
          }
          actx.fillStyle = oGrad;
          actx.beginPath();
          actx.roundRect(ox, PADDLE_Y, BASE_PADDLE_W, PADDLE_H, 6);
          actx.fill();

          const obx = Math.max(BALL_R, Math.min(W - BALL_R, opp.bx));
          const oby = Math.max(BALL_R, Math.min(PADDLE_Y - BALL_R, opp.by));
          actx.fillStyle = oppIsHost ? '#DBEAFE' : '#FFE4E6';
          actx.beginPath();
          actx.arc(obx, oby, BALL_R + 1, 0, Math.PI * 2);
          actx.fill();
        } else {
          for (const b of aiBricksRef.current) {
            if (b.hp <= 0) continue;
            if (b.maxHp === 3) {
              actx.fillStyle = b.hp === 3 ? '#F59E0B' : b.hp === 2 ? '#94A3B8' : '#E2E8F0';
            } else if (b.maxHp === 2) {
              actx.fillStyle = b.hp === 2 ? '#94A3B8' : '#CBD5E1';
            } else {
              actx.fillStyle = b.color;
            }
            actx.beginPath();
            actx.roundRect(b.x, b.y, b.w, b.h, 4);
            actx.fill();
          }

          for (const cap of aiCapsulesRef.current) {
            const meta = POWER_UPS[cap.type];
            actx.fillStyle = meta.color;
            actx.beginPath();
            actx.roundRect(cap.x, cap.y, cap.w, cap.h, 7);
            actx.fill();
            actx.fillStyle = '#FFFFFF';
            actx.font = 'bold 10px monospace';
            actx.textAlign = 'center';
            actx.textBaseline = 'middle';
            actx.fillText(meta.short, cap.x + cap.w / 2, cap.y + cap.h / 2 + 0.5);
          }

          for (const l of aiLasersRef.current) {
            actx.fillStyle = '#F43F5E';
            actx.fillRect(l.x - 1.5, l.y, 3, 10);
          }

          const ax = aiPaddleXRef.current;
          const apw = aiPaddleWRef.current;
          const aHasLaser = (aiTimersRef.current.LASER ?? 0) > 0;
          if (aHasLaser) {
            actx.fillStyle = '#F43F5E';
            actx.fillRect(ax + 5, PADDLE_Y - 5, 5, 6);
            actx.fillRect(ax + apw - 10, PADDLE_Y - 5, 5, 6);
          }
          const aGrad = actx.createLinearGradient(ax, PADDLE_Y, ax + apw, PADDLE_Y);
          aGrad.addColorStop(0, aHasLaser ? '#E11D48' : '#7E22CE');
          aGrad.addColorStop(0.5, aHasLaser ? '#FB7185' : '#C084FC');
          aGrad.addColorStop(1, aHasLaser ? '#E11D48' : '#7E22CE');
          actx.fillStyle = aGrad;
          actx.beginPath();
          actx.roundRect(ax, PADDLE_Y, apw, PADDLE_H, 6);
          actx.fill();

          if (!aiDeadRef.current && aiRespawnRef.current <= 0) {
            const aIsFire = (aiTimersRef.current.FIRE ?? 0) > 0;
            for (const ab of aiBallsRef.current) {
              if (aIsFire) {
                actx.fillStyle = 'rgba(249, 115, 22, 0.35)';
                actx.beginPath();
                actx.arc(ab.x, ab.y, BALL_R + 3, 0, Math.PI * 2);
                actx.fill();
                actx.fillStyle = '#FDBA74';
              } else {
                actx.fillStyle = '#E9D5FF';
              }
              actx.beginPath();
              actx.arc(ab.x, ab.y, BALL_R + 0.5, 0, Math.PI * 2);
              actx.fill();
            }
          }

          if (aiDeadRef.current) {
            actx.fillStyle = 'rgba(15, 23, 42, 0.72)';
            actx.fillRect(0, 0, W, H);
            actx.fillStyle = '#FDA4AF';
            actx.font = 'bold 26px sans-serif';
            actx.textAlign = 'center';
            actx.fillText('OUT!', W / 2, H / 2);
          }

          aiParticlesRef.current.draw(actx);
        }
      }
    }
  }, []);

  const startGame = useCallback(() => {
    const effectiveStart = tournamentMatch?.level ?? startLevel;
    paddleWRef.current = BASE_PADDLE_W;
    paddleXRef.current = (W - BASE_PADDLE_W) / 2;
    aiPaddleWRef.current = BASE_PADDLE_W;
    aiPaddleXRef.current = (W - BASE_PADDLE_W) / 2;
    const aiSpdBoost = getStageSpeedBoost(effectiveStart);
    aiBallsRef.current = [
      {
        x: W / 2,
        y: PADDLE_Y - BALL_R - 1,
        vx: (Math.random() < 0.5 ? -1 : 1) * (155 + aiSpdBoost * 0.5) * diffRef.current.speedScale,
        vy: -(225 + aiSpdBoost) * diffRef.current.speedScale,
        stuck: false,
      },
    ];
    aiRespawnRef.current = 0;
    aiDeadRef.current = false;
    aiLivesRef.current = 3;
    aiAimJitterRef.current = 0;
    stageRef.current = effectiveStart;
    aiStageRef.current = effectiveStart;
    livesRef.current = 3;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    bricksBrokenRef.current = 0;
    lastCapBrickRef.current = 0;
    aiBricksBrokenRef.current = 0;
    aiLastCapBrickRef.current = 0;
    stageClearedRef.current = false;
    setWonAll(false);
    setStage(effectiveStart);
    setAiStage(effectiveStart);
    setLives(3);
    setAiLives(3);
    setScore(0);
    setAiScore(0);
    setAiFlash(null);
    if (aiFlashTimerRef.current !== null) {
      window.clearTimeout(aiFlashTimerRef.current);
      aiFlashTimerRef.current = null;
    }
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    particlesRef.current.clear();
    aiParticlesRef.current.clear();
    clearPowerUps();
    clearAiPowerUps();
    bricksRef.current = createStageBricks(effectiveStart);
    aiBricksRef.current = createStageBricks(effectiveStart);
    resetBallOnPaddle();
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [clearAiPowerUps, clearPowerUps, draw, resetBallOnPaddle, startLevel, tournamentMatch?.level]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const damageBrick = (b: Brick, dmg: number) => {
      const prevHp = b.hp;
      b.hp = Math.max(0, b.hp - dmg);
      const ptsMult = ballsRef.current.length > 1 ? 2 : 1;

      if (b.hp <= 0 && prevHp > 0) {
        bricksBrokenRef.current += 1;
        const gained = b.maxHp * 15 * stageRef.current * ptsMult;
        scoreRef.current += gained;
        particlesRef.current.burst(b.x + b.w / 2, b.y + b.h / 2, b.color, 10, 140, 200);
        particlesRef.current.popup(b.x + b.w / 2, b.y, `+${gained}`, '#FFFFFF');
        sound.playBreak();

        // Balanced power-up drop cadence with minimum spacing so capsules feel rewarding
        const dCfg = diffRef.current;
        const maxFalling = dCfg.level === 'easy' ? 2 : 1;
        const sinceLast = bricksBrokenRef.current - lastCapBrickRef.current;
        const dropRate = 0.095 * Math.max(0.7, dCfg.powerUpRateScale);
        if (
          capsulesRef.current.length < maxFalling &&
          sinceLast >= 8 &&
          (sinceLast >= 14 || Math.random() < dropRate)
        ) {
          lastCapBrickRef.current = bricksBrokenRef.current;
          const type = POWER_UP_KEYS[Math.floor(Math.random() * POWER_UP_KEYS.length)];
          capsulesRef.current.push({
            x: b.x + b.w / 2 - 14,
            y: b.y + b.h / 2,
            w: 28,
            h: 15,
            vy: 115,
            type,
          });
        }
      } else if (prevHp > 0) {
        scoreRef.current += 5 * ptsMult;
        particlesRef.current.burst(b.x + b.w / 2, b.y + b.h / 2, '#E2E8F0', 5, 90, 120);
        sound.playHit();
      }
      setScore(scoreRef.current);
    };

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const pw = paddleWRef.current;
      const paddleSpeed = 355;
      const prevPx = paddleXRef.current;
      if (keysRef.current.left) {
        paddleXRef.current = Math.max(6, paddleXRef.current - paddleSpeed * dt);
      } else if (keysRef.current.right) {
        paddleXRef.current = Math.min(W - pw - 6, paddleXRef.current + paddleSpeed * dt);
      } else if (Math.abs(joyXRef.current) > 0.05) {
        paddleXRef.current = Math.max(
          6,
          Math.min(W - pw - 6, paddleXRef.current + joyXRef.current * paddleSpeed * dt)
        );
      }
      const dxPaddle = paddleXRef.current - prevPx;
      const targetTilt = Math.max(-0.14, Math.min(0.14, (dxPaddle / Math.max(dt, 0.008)) * 0.00038));
      paddleTiltRef.current += (targetTilt - paddleTiltRef.current) * Math.min(1, dt * 16);
      if (Math.abs(dxPaddle) > 1.2 && Math.random() < 0.35) {
        particlesRef.current.trail(
          dxPaddle > 0 ? paddleXRef.current : paddleXRef.current + pw,
          PADDLE_Y + PADDLE_H / 2,
          '#38BDF8',
          2.2
        );
      }

      // Tick power-up timers
      let timersChanged = false;
      const nextTimers: Partial<Record<PowerUpType, number>> = { ...timersRef.current };
      for (const key of POWER_UP_KEYS) {
        const rem = nextTimers[key];
        if (rem !== undefined && rem > 0) {
          const updated = rem - dt;
          if (updated <= 0) {
            delete nextTimers[key];
            timersChanged = true;
            if (key === 'WIDE') {
              paddleWRef.current = BASE_PADDLE_W;
              paddleXRef.current = Math.max(
                6,
                Math.min(W - BASE_PADDLE_W - 6, paddleXRef.current + (WIDE_PADDLE_W - BASE_PADDLE_W) / 2)
              );
            }
            if (key === 'SLOW') {
              for (const b of ballsRef.current) {
                b.vx /= 0.68;
                b.vy /= 0.68;
              }
            }
          } else {
            nextTimers[key] = updated;
          }
        }
      }
      timersRef.current = nextTimers;

      hudSyncAccum += dt;
      if (timersChanged || hudSyncAccum >= 0.25) {
        hudSyncAccum = 0;
        setActiveTimers({ ...nextTimers });
      }

      // Laser auto-fire + cooldown
      if (manualFireCooldownRef.current > 0) {
        manualFireCooldownRef.current = Math.max(0, manualFireCooldownRef.current - dt);
      }
      if ((timersRef.current.LASER ?? 0) > 0) {
        autoFireCooldownRef.current -= dt;
        if (autoFireCooldownRef.current <= 0) {
          autoFireCooldownRef.current = 0.4;
          fireTwinLasers(false);
        }
      }

      // Update lasers
      const activeLasers: LaserBolt[] = [];
      for (const l of lasersRef.current) {
        l.y += l.vy * dt;
        if (l.y < -12) continue;

        let hit = false;
        for (const b of bricksRef.current) {
          if (b.hp <= 0) continue;
          if (l.x >= b.x && l.x <= b.x + b.w && l.y <= b.y + b.h && l.y + 10 >= b.y) {
            damageBrick(b, 1);
            hit = true;
            break;
          }
        }
        if (!hit) activeLasers.push(l);
      }
      lasersRef.current = activeLasers;

      // Update falling capsules
      const px = paddleXRef.current;
      const activeCapsules: FallingCapsule[] = [];
      for (const cap of capsulesRef.current) {
        cap.y += cap.vy * dt;
        const caught =
          cap.y + cap.h >= PADDLE_Y &&
          cap.y <= PADDLE_Y + PADDLE_H &&
          cap.x + cap.w >= px &&
          cap.x <= px + pw;
        if (caught) {
          particlesRef.current.burst(cap.x + cap.w / 2, cap.y, POWER_UPS[cap.type].color, 12, 130, 0);
          particlesRef.current.popup(cap.x + cap.w / 2, cap.y - 10, POWER_UPS[cap.type].label.toUpperCase(), POWER_UPS[cap.type].color);
          applyPowerUp(cap.type);
          continue;
        }
        if (cap.y <= H) {
          activeCapsules.push(cap);
        }
      }
      capsulesRef.current = activeCapsules;

      // Sub-stepped balls with closest-point normal push-out (prevents tunneling & brick trapping)
      const isFire = (timersRef.current.FIRE ?? 0) > 0;
      const survivingBalls: Ball[] = [];
      const BALL_SUBSTEPS = 3;
      const ballSubDt = dt / BALL_SUBSTEPS;

      for (const ball of ballsRef.current) {
        if (ball.stuck) {
          ball.x = paddleXRef.current + pw / 2;
          ball.y = PADDLE_Y - BALL_R - 1;
          survivingBalls.push(ball);
          continue;
        }

        let fellOff = false;
        for (let step = 0; step < BALL_SUBSTEPS; step++) {
          ball.x += ball.vx * ballSubDt;
          ball.y += ball.vy * ballSubDt;
          if (step === 0 && isFire && Math.random() < 0.6) {
            particlesRef.current.trail(ball.x, ball.y, '#F97316', 3.5);
          }

          if (ball.x - BALL_R <= 0) {
            ball.x = BALL_R;
            ball.vx = Math.abs(ball.vx);
            sound.playHit();
          } else if (ball.x + BALL_R >= W) {
            ball.x = W - BALL_R;
            ball.vx = -Math.abs(ball.vx);
            sound.playHit();
          }
          if (ball.y - BALL_R <= 0) {
            ball.y = BALL_R;
            ball.vy = Math.abs(ball.vy);
            sound.playHit();
          }

          // Paddle collision
          if (
            ball.vy > 0 &&
            ball.y + BALL_R >= PADDLE_Y &&
            ball.y - BALL_R <= PADDLE_Y + PADDLE_H &&
            ball.x >= px - BALL_R * 0.5 &&
            ball.x <= px + pw + BALL_R * 0.5
          ) {
            const hitPos = (ball.x - (px + pw / 2)) / (pw / 2);
            const clamped = Math.max(-0.92, Math.min(0.92, hitPos));
            const speed = Math.min(MAX_BALL_SPEED, Math.hypot(ball.vx, ball.vy));
            const angle = clamped * (Math.PI / 3);
            ball.vx = speed * Math.sin(angle);
            ball.vy = -Math.abs(speed * Math.cos(angle));
            ball.y = PADDLE_Y - BALL_R - 0.5;
            sound.playHit();
            haptics.impact();
          }

          // Brick collisions with exact circle-AABB separation
          for (const b of bricksRef.current) {
            if (b.hp <= 0) continue;
            const closestX = Math.max(b.x, Math.min(ball.x, b.x + b.w));
            const closestY = Math.max(b.y, Math.min(ball.y, b.y + b.h));
            const dx = ball.x - closestX;
            const dy = ball.y - closestY;
            const distSq = dx * dx + dy * dy;

            if (distSq <= BALL_R * BALL_R) {
              const wasOneHit = b.hp <= (isFire ? 2 : 1);
              damageBrick(b, isFire ? 2 : 1);

              if (!isFire || !wasOneHit) {
                const dist = Math.sqrt(distSq);
                let nx = 0;
                let ny = 0;
                if (dist > 0.001) {
                  nx = dx / dist;
                  ny = dy / dist;
                } else {
                  const leftPen = ball.x - b.x;
                  const rightPen = b.x + b.w - ball.x;
                  const topPen = ball.y - b.y;
                  const bottomPen = b.y + b.h - ball.y;
                  const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
                  if (minPen === leftPen) nx = -1;
                  else if (minPen === rightPen) nx = 1;
                  else if (minPen === topPen) ny = -1;
                  else ny = 1;
                }
                ball.x = closestX + nx * (BALL_R + 0.4);
                ball.y = closestY + ny * (BALL_R + 0.4);
                const dot = ball.vx * nx + ball.vy * ny;
                if (dot < 0) {
                  ball.vx -= 2 * dot * nx;
                  ball.vy -= 2 * dot * ny;
                }
                // Minimum vertical slope & max speed cap
                const spd = Math.min(MAX_BALL_SPEED, Math.hypot(ball.vx, ball.vy));
                if (spd > 0.01) {
                  const minVy = spd * 0.25;
                  if (Math.abs(ball.vy) < minVy) {
                    const signY = ball.vy >= 0 ? 1 : -1;
                    const remX = Math.sqrt(Math.max(0, spd * spd - minVy * minVy));
                    ball.vy = signY * minVy;
                    ball.vx = (ball.vx >= 0 ? 1 : -1) * remX;
                  } else {
                    const curSpd = Math.hypot(ball.vx, ball.vy);
                    if (curSpd > MAX_BALL_SPEED) {
                      ball.vx = (ball.vx / curSpd) * MAX_BALL_SPEED;
                      ball.vy = (ball.vy / curSpd) * MAX_BALL_SPEED;
                    }
                  }
                }
              }
              if (!isFire) break;
            }
          }

          if (ball.y - BALL_R > H) {
            fellOff = true;
            break;
          }
        }

        if (!fellOff) {
          survivingBalls.push(ball);
        }
      }
      ballsRef.current = survivingBalls;

      // Update Independent Fair AI Arena (Tournament Mode — identical 3 lives, physics & power-ups)
      if (isTourneyRef.current) {
        const triggerAiFlash = (msg: string) => {
          setAiFlash(msg);
          if (aiFlashTimerRef.current !== null) window.clearTimeout(aiFlashTimerRef.current);
          aiFlashTimerRef.current = window.setTimeout(() => {
            setAiFlash(null);
            aiFlashTimerRef.current = null;
          }, 700);
        };

        const damageAiBrick = (b: Brick, dmg: number) => {
          const prevHp = b.hp;
          b.hp = Math.max(0, b.hp - dmg);
          const aiMult = aiBallsRef.current.length > 1 ? 2 : 1;
          if (b.hp <= 0 && prevHp > 0) {
            aiBricksBrokenRef.current += 1;
            const pts = b.maxHp * 15 * aiStageRef.current * aiMult;
            aiScoreRef.current += pts;
            setAiScore(aiScoreRef.current);
            aiParticlesRef.current.burst(b.x + b.w / 2, b.y + b.h / 2, '#C084FC', 6, 110, 140);
            triggerAiFlash(`+${pts}`);
            const dCfg = diffRef.current;
            const maxFalling = dCfg.level === 'easy' ? 2 : 1;
            const aiSinceLast = aiBricksBrokenRef.current - aiLastCapBrickRef.current;
            const dropRate = 0.095 * Math.max(0.7, dCfg.powerUpRateScale);
            if (
              aiCapsulesRef.current.length < maxFalling &&
              aiSinceLast >= 8 &&
              (aiSinceLast >= 14 || Math.random() < dropRate)
            ) {
              aiLastCapBrickRef.current = aiBricksBrokenRef.current;
              const type = POWER_UP_KEYS[Math.floor(Math.random() * POWER_UP_KEYS.length)];
              aiCapsulesRef.current.push({
                x: b.x + b.w / 2 - 14,
                y: b.y + b.h / 2,
                w: 28,
                h: 15,
                vy: 115,
                type,
              });
            }
          } else if (prevHp > 0) {
            aiScoreRef.current += 5 * aiMult;
            setAiScore(aiScoreRef.current);
          }
        };

        if (!aiDeadRef.current) {
          if (aiRespawnRef.current > 0) {
            aiRespawnRef.current = Math.max(0, aiRespawnRef.current - dt);
            if (aiRespawnRef.current === 0) {
              const apw = aiPaddleWRef.current;
              const spdBoost = getStageSpeedBoost(aiStageRef.current);
              aiBallsRef.current = [
                {
                  x: aiPaddleXRef.current + apw / 2,
                  y: PADDLE_Y - BALL_R - 1,
                  vx: (Math.random() < 0.5 ? -1 : 1) * (155 + spdBoost * 0.5) * diffRef.current.speedScale,
                  vy: -(225 + spdBoost) * diffRef.current.speedScale,
                  stuck: false,
                },
              ];
            }
          } else {
            // Tick AI power-up timers identically to player
            const nextAiTimers: Partial<Record<PowerUpType, number>> = { ...aiTimersRef.current };
            for (const key of POWER_UP_KEYS) {
              const rem = nextAiTimers[key];
              if (rem !== undefined && rem > 0) {
                const updated = rem - dt;
                if (updated <= 0) {
                  delete nextAiTimers[key];
                  if (key === 'WIDE') {
                    aiPaddleWRef.current = BASE_PADDLE_W;
                    aiPaddleXRef.current = Math.max(
                      6,
                      Math.min(W - BASE_PADDLE_W - 6, aiPaddleXRef.current + (WIDE_PADDLE_W - BASE_PADDLE_W) / 2)
                    );
                  }
                  if (key === 'SLOW') {
                    for (const ab of aiBallsRef.current) {
                      ab.vx /= 0.68;
                      ab.vy /= 0.68;
                    }
                  }
                } else {
                  nextAiTimers[key] = updated;
                }
              }
            }
            aiTimersRef.current = nextAiTimers;

            if ((aiTimersRef.current.LASER ?? 0) > 0) {
              aiAutoFireRef.current -= dt;
              if (aiAutoFireRef.current <= 0) {
                aiAutoFireRef.current = 0.4;
                const ax = aiPaddleXRef.current;
                const apw = aiPaddleWRef.current;
                aiLasersRef.current.push(
                  { x: ax + 8, y: PADDLE_Y - 8, vy: -440 },
                  { x: ax + apw - 8, y: PADDLE_Y - 8, vy: -440 }
                );
              }
            }

            // Update AI lasers
            const nextAiLasers: LaserBolt[] = [];
            for (const l of aiLasersRef.current) {
              l.y += l.vy * dt;
              if (l.y < -12) continue;
              let hit = false;
              for (const b of aiBricksRef.current) {
                if (b.hp <= 0) continue;
                if (l.x >= b.x && l.x <= b.x + b.w && l.y <= b.y + b.h && l.y + 10 >= b.y) {
                  damageAiBrick(b, 1);
                  hit = true;
                  break;
                }
              }
              if (!hit) nextAiLasers.push(l);
            }
            aiLasersRef.current = nextAiLasers;

            // Update falling AI capsules
            const apx = aiPaddleXRef.current;
            const apw = aiPaddleWRef.current;
            const nextAiCaps: FallingCapsule[] = [];
            for (const cap of aiCapsulesRef.current) {
              cap.y += cap.vy * dt;
              const caught =
                cap.y + cap.h >= PADDLE_Y &&
                cap.y <= PADDLE_Y + PADDLE_H &&
                cap.x + cap.w >= apx &&
                cap.x <= apx + apw;
              if (caught) {
                const dur = Math.round(POWER_UPS[cap.type].duration * diffRef.current.powerUpDurationScale * 10) / 10;
                const prevT = aiTimersRef.current;
                if (cap.type === 'WIDE' && (prevT.WIDE ?? 0) <= 0) {
                  aiPaddleWRef.current = WIDE_PADDLE_W;
                  aiPaddleXRef.current = Math.max(
                    6,
                    Math.min(W - WIDE_PADDLE_W - 6, aiPaddleXRef.current - (WIDE_PADDLE_W - BASE_PADDLE_W) / 2)
                  );
                } else if (cap.type === 'SLOW' && (prevT.SLOW ?? 0) <= 0) {
                  for (const ab of aiBallsRef.current) {
                    ab.vx *= 0.68;
                    ab.vy *= 0.68;
                  }
                } else if (cap.type === 'MULTI') {
                  const src = aiBallsRef.current[0];
                  if (src && aiBallsRef.current.length < 3) {
                    const spd = Math.hypot(src.vx, src.vy);
                    const ang = Math.atan2(src.vy, src.vx);
                    const toAdd = 3 - aiBallsRef.current.length;
                    for (let i = 0; i < toAdd; i++) {
                      const off = i === 0 ? 0.35 : -0.35;
                      aiBallsRef.current.push({
                        x: src.x,
                        y: src.y,
                        vx: spd * Math.cos(ang + off),
                        vy: -Math.abs(spd * Math.sin(ang + off)) || -210,
                        stuck: false,
                      });
                    }
                  }
                  triggerAiFlash(POWER_UPS[cap.type].label);
                  continue;
                } else if (cap.type === 'LASER') {
                  aiAutoFireRef.current = 0.08;
                }
                aiTimersRef.current = { ...prevT, [cap.type]: dur };
                triggerAiFlash(POWER_UPS[cap.type].label);
                continue;
              }
              if (cap.y <= H) nextAiCaps.push(cap);
            }
            aiCapsulesRef.current = nextAiCaps;

            // Fair Human-Parity AI Paddle: identical 355 px/s cap, tracks lowest descending ball (or capsule when ball is rising high)
            let trackX = W / 2;
            const descending = aiBallsRef.current.filter((ab) => ab.vy > 0).sort((a, b) => b.y - a.y);
            if (descending.length > 0) {
              trackX = descending[0].x;
            } else if (aiCapsulesRef.current.length > 0 && (aiBallsRef.current[0]?.y ?? 0) < H * 0.55) {
              trackX = aiCapsulesRef.current[0].x + 14;
            } else if (aiBallsRef.current.length > 0) {
              trackX = aiBallsRef.current[0].x;
            }
            // Subtle organic drift so AI plays like a balanced human rival instead of infallible bot
            aiAimJitterRef.current += (Math.sin(now * 0.0037) * 20 + Math.cos(now * 0.0071) * 14 - aiAimJitterRef.current) * Math.min(1, dt * 4);
            const targetAiX = Math.max(6, Math.min(W - aiPaddleWRef.current - 6, trackX + aiAimJitterRef.current - aiPaddleWRef.current / 2));
            const aiTrackSpd = paddleSpeed; // Exact same 355 px/s top speed as Player
            const diffX = targetAiX - aiPaddleXRef.current;
            aiPaddleXRef.current += Math.sign(diffX) * Math.min(Math.abs(diffX), aiTrackSpd * dt);

            const aiFire = (aiTimersRef.current.FIRE ?? 0) > 0;
            const survivingAiBalls: Ball[] = [];
            for (const ab of aiBallsRef.current) {
              let fell = false;
              for (let step = 0; step < BALL_SUBSTEPS; step++) {
                ab.x += ab.vx * ballSubDt;
                ab.y += ab.vy * ballSubDt;
                if (ab.x - BALL_R <= 0) {
                  ab.x = BALL_R;
                  ab.vx = Math.abs(ab.vx);
                } else if (ab.x + BALL_R >= W) {
                  ab.x = W - BALL_R;
                  ab.vx = -Math.abs(ab.vx);
                }
                if (ab.y - BALL_R <= 0) {
                  ab.y = BALL_R;
                  ab.vy = Math.abs(ab.vy);
                }

                const curApw = aiPaddleWRef.current;
                if (
                  ab.vy > 0 &&
                  ab.y + BALL_R >= PADDLE_Y &&
                  ab.y - BALL_R <= PADDLE_Y + PADDLE_H &&
                  ab.x >= aiPaddleXRef.current - BALL_R * 0.5 &&
                  ab.x <= aiPaddleXRef.current + curApw + BALL_R * 0.5
                ) {
                  const hitPos = (ab.x - (aiPaddleXRef.current + curApw / 2)) / (curApw / 2);
                  const clamped = Math.max(-0.92, Math.min(0.92, hitPos));
                  const spd = Math.min(MAX_BALL_SPEED, Math.hypot(ab.vx, ab.vy));
                  const angle = clamped * (Math.PI / 3);
                  ab.vx = spd * Math.sin(angle);
                  ab.vy = -Math.abs(spd * Math.cos(angle));
                  ab.y = PADDLE_Y - BALL_R - 0.5;
                }

                for (const b of aiBricksRef.current) {
                  if (b.hp <= 0) continue;
                  const closestX = Math.max(b.x, Math.min(ab.x, b.x + b.w));
                  const closestY = Math.max(b.y, Math.min(ab.y, b.y + b.h));
                  const dx = ab.x - closestX;
                  const dy = ab.y - closestY;
                  const distSq = dx * dx + dy * dy;
                  if (distSq <= BALL_R * BALL_R) {
                    const wasOneHit = b.hp <= (aiFire ? 2 : 1);
                    damageAiBrick(b, aiFire ? 2 : 1);
                    if (!aiFire || !wasOneHit) {
                      const dist = Math.sqrt(distSq);
                      let nx = 0;
                      let ny = 0;
                      if (dist > 0.001) {
                        nx = dx / dist;
                        ny = dy / dist;
                      } else {
                        const leftPen = ab.x - b.x;
                        const rightPen = b.x + b.w - ab.x;
                        const topPen = ab.y - b.y;
                        const bottomPen = b.y + b.h - ab.y;
                        const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
                        if (minPen === leftPen) nx = -1;
                        else if (minPen === rightPen) nx = 1;
                        else if (minPen === topPen) ny = -1;
                        else ny = 1;
                      }
                      ab.x = closestX + nx * (BALL_R + 0.4);
                      ab.y = closestY + ny * (BALL_R + 0.4);
                      const dot = ab.vx * nx + ab.vy * ny;
                      if (dot < 0) {
                        ab.vx -= 2 * dot * nx;
                        ab.vy -= 2 * dot * ny;
                      }
                      const spd = Math.min(MAX_BALL_SPEED, Math.hypot(ab.vx, ab.vy));
                      if (spd > 0.01) {
                        const minVy = spd * 0.25;
                        if (Math.abs(ab.vy) < minVy) {
                          const signY = ab.vy >= 0 ? 1 : -1;
                          const remX = Math.sqrt(Math.max(0, spd * spd - minVy * minVy));
                          ab.vy = signY * minVy;
                          ab.vx = (ab.vx >= 0 ? 1 : -1) * remX;
                        }
                      }
                    }
                    if (!aiFire) break;
                  }
                }

                if (ab.y - BALL_R > H) {
                  fell = true;
                  break;
                }
              }
              if (!fell) survivingAiBalls.push(ab);
            }
            aiBallsRef.current = survivingAiBalls;

            if (aiBricksRef.current.every((b) => b.hp <= 0)) {
              const bonus = 250 * aiStageRef.current;
              aiScoreRef.current += bonus;
              setAiScore(aiScoreRef.current);
              aiStageRef.current = aiStageRef.current >= MAX_LEVEL ? 1 : aiStageRef.current + 1;
              aiLivesRef.current = Math.min(3, aiLivesRef.current + 1);
              setAiStage(aiStageRef.current);
              setAiLives(aiLivesRef.current);
              aiBricksRef.current = createStageBricks(aiStageRef.current);
              const spdBoost = getStageSpeedBoost(aiStageRef.current);
              const aiSlowScale = (aiTimersRef.current.SLOW ?? 0) > 0 ? 0.68 : 1;
              const aiStageScale = aiSlowScale * diffRef.current.speedScale;
              const aiBaseVy = -(225 + spdBoost) * aiStageScale;
              const aiTargetSpd = Math.min(
                MAX_BALL_SPEED,
                Math.hypot(155 + spdBoost * 0.5, 225 + spdBoost) * aiStageScale
              );
              if (aiBallsRef.current.length === 0) {
                aiBallsRef.current = [
                  {
                    x: aiPaddleXRef.current + aiPaddleWRef.current / 2,
                    y: PADDLE_Y - BALL_R - 4,
                    vx: (Math.random() < 0.5 ? -1 : 1) * (155 + spdBoost * 0.5) * aiStageScale,
                    vy: aiBaseVy,
                    stuck: false,
                  },
                ];
              } else {
                aiBallsRef.current = aiBallsRef.current.map((ab, idx) => {
                  const curSpd = Math.hypot(ab.vx, ab.vy);
                  const nextSpd = Math.min(MAX_BALL_SPEED, Math.max(curSpd + 32 * aiStageScale, aiTargetSpd));
                  const fallbackVx = (idx % 2 === 0 ? 1 : -1) * (155 + spdBoost * 0.5) * aiStageScale;
                  const baseVx = Math.abs(ab.vx) > 25 ? ab.vx : fallbackVx;
                  const baseVy = -Math.max(80, Math.abs(ab.vy));
                  const baseMag = Math.hypot(baseVx, baseVy) || 1;
                  return {
                    x: Math.max(BALL_R + 6, Math.min(W - BALL_R - 6, aiPaddleXRef.current + aiPaddleWRef.current / 2 + (idx - (aiBallsRef.current.length - 1) / 2) * 14)),
                    y: PADDLE_Y - BALL_R - 4,
                    vx: (baseVx / baseMag) * nextSpd,
                    vy: (baseVy / baseMag) * nextSpd,
                    stuck: false,
                  };
                });
              }
              triggerAiFlash(`+${bonus}`);
            } else if (aiBallsRef.current.length === 0) {
              aiLivesRef.current -= 1;
              setAiLives(aiLivesRef.current);
              clearAiPowerUps();
              if (aiLivesRef.current <= 0) {
                aiDeadRef.current = true;
                triggerAiFlash('KO!');
              } else {
                aiRespawnRef.current = 0.75;
                triggerAiFlash('Miss!');
              }
            }
          }
        }
        aiParticlesRef.current.update(dt);
      }

      // Check stage clear — preserve active power-ups & launch seamlessly into next stage
      if (bricksRef.current.every((b) => b.hp <= 0)) {
        stageClearedRef.current = true;
        scoreRef.current += 250 * stageRef.current;
        setScore(scoreRef.current);

        if (stageRef.current >= MAX_LEVEL) {
          finishGame(true);
          return;
        }

        stageRef.current += 1;
        livesRef.current = Math.min(3, livesRef.current + 1);
        setStage(stageRef.current);
        setLives(livesRef.current);
        bricksRef.current = createStageBricks(stageRef.current);

        const speedBoost = getStageSpeedBoost(stageRef.current);
        const slowScale = (timersRef.current.SLOW ?? 0) > 0 ? 0.68 : 1;
        const stageScale = slowScale * diffRef.current.speedScale;
        const minUpVy = (225 + speedBoost) * stageScale;
        const targetStageSpd = Math.min(
          MAX_BALL_SPEED,
          Math.hypot(155 + speedBoost * 0.5, 225 + speedBoost) * stageScale
        );
        const centerPaddleX = paddleXRef.current + paddleWRef.current / 2;

        if (ballsRef.current.length === 0) {
          ballsRef.current = [
            {
              x: centerPaddleX,
              y: PADDLE_Y - BALL_R - 4,
              vx: (Math.random() > 0.5 ? 1 : -1) * (155 + speedBoost * 0.5) * stageScale,
              vy: -minUpVy,
              stuck: false,
            },
          ];
        } else {
          const count = ballsRef.current.length;
          ballsRef.current = ballsRef.current.map((b, idx) => {
            const spread = (idx - (count - 1) / 2) * 14;
            const curSpd = Math.hypot(b.vx, b.vy);
            const nextSpd = Math.min(MAX_BALL_SPEED, Math.max(curSpd + 32 * stageScale, targetStageSpd));
            const fallbackVx = (idx % 2 === 0 ? 1 : -1) * (155 + speedBoost * 0.5) * stageScale;
            const baseVx = Math.abs(b.vx) > 25 ? b.vx : fallbackVx;
            const baseVy = -Math.max(80, Math.abs(b.vy));
            const baseMag = Math.hypot(baseVx, baseVy) || 1;
            return {
              x: Math.max(BALL_R + 6, Math.min(W - BALL_R - 6, centerPaddleX + spread)),
              y: PADDLE_Y - BALL_R - 4,
              vx: (baseVx / baseMag) * nextSpd,
              vy: (baseVy / baseMag) * nextSpd,
              stuck: false,
            };
          });
        }
        setBallWaiting(false);
        particlesRef.current.popup(W / 2, H * 0.55, `LEVEL ${stageRef.current} · FASTER!`, '#38BDF8');
        sound.playWin();
        sound.playCrowdCheer('goal');
      } else if (ballsRef.current.length === 0) {
        livesRef.current -= 1;
        setLives(livesRef.current);
        clearPowerUps();
        if (livesRef.current <= 0) {
          finishGame(false);
          return;
        } else {
          sound.playError();
          haptics.error();
          resetBallOnPaddle();
        }
      }

      if (lobbyMatchRef.current) {
        const oppLive = lobbyMatchRef.current.opponentLive;
        const opp = oppInterpRef.current;
        if (oppLive) {
          const targetPx = Math.max(6, Math.min(W - BASE_PADDLE_W - 6, oppLive.x));
          const targetBx = Math.max(BALL_R, Math.min(W - BALL_R, oppLive.bx ?? W / 2));
          const targetBy = Math.max(BALL_R, Math.min(PADDLE_Y - BALL_R, oppLive.by ?? PADDLE_Y - BALL_R - 1));
          const liveKey = `${oppLive.x}:${oppLive.bx ?? 0}:${oppLive.by ?? 0}:${oppLive.t ?? 1}`;
          if (liveKey !== opp.lastKey) {
            const elapsedSec = opp.lastRecvMs > 0 ? Math.max(0.06, Math.min(0.45, (now - opp.lastRecvMs) / 1000)) : 0.14;
            const jumpDist = Math.hypot(targetBx - opp.lastBx, targetBy - opp.lastBy);
            if (opp.lastRecvMs === 0 || jumpDist > 165) {
              opp.bx = targetBx;
              opp.by = targetBy;
              opp.vx = 0;
              opp.vy = 0;
            } else {
              opp.vx = Math.max(-420, Math.min(420, (targetBx - opp.lastBx) / elapsedSec));
              opp.vy = Math.max(-420, Math.min(420, (targetBy - opp.lastBy) / elapsedSec));
            }
            opp.lastKey = liveKey;
            opp.lastBx = targetBx;
            opp.lastBy = targetBy;
            opp.lastRecvMs = now;
          }
          opp.px += (targetPx - opp.px) * Math.min(1, dt * 16);
          opp.bx += opp.vx * dt;
          opp.by += opp.vy * dt;
          if (opp.bx <= BALL_R || opp.bx >= W - BALL_R) {
            opp.vx *= -0.8;
            opp.bx = Math.max(BALL_R, Math.min(W - BALL_R, opp.bx));
          }
          if (opp.by <= BALL_R || opp.by >= PADDLE_Y - BALL_R) {
            opp.vy *= -0.8;
            opp.by = Math.max(BALL_R, Math.min(PADDLE_Y - BALL_R, opp.by));
          }
          opp.bx += (targetBx - opp.bx) * Math.min(1, dt * 11);
          opp.by += (targetBy - opp.by) * Math.min(1, dt * 11);
        }

        const primaryBall = ballsRef.current[0];
        reportLobbyLive({
          x: Math.round(paddleXRef.current),
          y: PADDLE_Y,
          bx: Math.round(primaryBall?.x ?? W / 2),
          by: Math.round(primaryBall?.y ?? PADDLE_Y - BALL_R),
          s: bricksRef.current.filter((b) => b.hp > 0).length,
          t: stageRef.current,
        });
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [applyPowerUp, clearAiPowerUps, clearPowerUps, draw, finishGame, fireTwinLasers, gameState, reportLobbyLive, resetBallOnPaddle]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        keysRef.current.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        keysRef.current.right = true;
      } else if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        launchOrFire();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [launchOrFire, togglePause]);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const pw = paddleWRef.current;
    const prevX = paddleXRef.current;
    paddleXRef.current = Math.max(6, Math.min(W - pw - 6, relX - pw / 2));
    const delta = paddleXRef.current - prevX;
    paddleTiltRef.current = Math.max(-0.14, Math.min(0.14, delta * 0.012));
    if (Math.abs(delta) > 6) {
      haptics.move();
    }
  };

  const laserActive = (activeTimers.LASER ?? 0) > 0;
  const activeTimerList = POWER_UP_KEYS.filter((k) => (activeTimers[k] ?? 0) > 0);

  return (
    <GameLayout
      gameId="brickbreaker"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      tournamentOutcome={
        tournamentMatch
          ? score > aiScore
            ? 'player'
            : aiScore > score
              ? 'ai'
              : 'draw'
          : undefined
      }
      won={wonAll}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      setupContent={
        tournamentMatch ? undefined : (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Starting Level (1–10)
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((lvl) => {
                const active = startLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      sound.playTap();
                      setStartLevel(lvl);
                    }}
                    className={`min-h-[38px] rounded-xl border font-mono text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                        : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-500/40'
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>
        )
      }
      extraHud={
        <div className="flex items-center gap-3.5">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Level</p>
            <p className="font-mono text-base font-bold tabular-nums">
              {stage}/{MAX_LEVEL}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Speed</p>
            <p className="font-mono text-base font-bold tabular-nums text-sky-400">
              {(1 + (stage - 1) * 0.14).toFixed(1)}x
            </p>
          </div>
          <div className="flex items-center gap-1" aria-label={`${lives} lives remaining`}>
            {[1, 2, 3].map((n) => (
              <Heart
                key={n}
                className={`w-4 h-4 ${
                  n <= lives ? 'text-rose-500 fill-rose-500' : 'text-slate-300 dark:text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
      }
    >
      <div className="w-full max-w-lg flex flex-col items-center gap-2 min-h-0">
        <div className="flex items-start justify-center gap-2 sm:gap-3 min-h-0 shrink">
          <div className="relative rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl shrink min-h-0">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                handlePointerMove(e);
                launchOrFire();
              }}
              onPointerMove={handlePointerMove}
              className={`block rounded-xl touch-none cursor-grab active:cursor-grabbing w-auto h-auto max-h-[calc(100dvh-250px)] aspect-[340/420] ${
                tournamentMatch ? 'max-w-[228px] sm:max-w-[290px]' : 'max-w-[340px]'
              }`}
            />
            {ballWaiting && gameState === 'PLAYING' && (
              <div className="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center px-2">
                <span className="px-2.5 py-1 rounded-lg bg-slate-950/85 text-[11px] sm:text-xs font-semibold text-sky-300 border border-sky-500/30 text-center">
                  Level {stage} · Tap or Launch
                </span>
              </div>
            )}
          </div>

          {tournamentMatch && (
            <div
              className={`w-[100px] sm:w-[132px] rounded-2xl p-1.5 sm:p-2 flex flex-col items-center shadow-lg shrink-0 ${
                tournamentMatch
                  ? 'bg-[#0D0A22] border border-purple-500/40 shadow-purple-900/20'
                  : lobbyMatch?.role === 'guest'
                    ? 'bg-[#081326] border border-blue-500/50 shadow-blue-900/20'
                    : 'bg-[#170914] border border-rose-500/50 shadow-rose-900/20'
              }`}
            >
              <div className="w-full flex items-center justify-between px-1 mb-1">
                <span
                  className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${
                    tournamentMatch
                      ? 'text-purple-300'
                      : lobbyMatch?.role === 'guest'
                        ? 'text-sky-300'
                        : 'text-rose-300'
                  }`}
                >
                  {tournamentMatch ? '🤖 AI' : lobbyMatch?.opponentName ?? 'VS'}
                </span>
                {tournamentMatch && aiFlash ? (
                  <span className="text-[9px] sm:text-[10px] font-extrabold text-emerald-400">
                    {aiFlash}
                  </span>
                ) : (
                  <span
                    className={`font-mono text-[10px] sm:text-xs font-bold tabular-nums ${
                      tournamentMatch
                        ? 'text-purple-200'
                        : lobbyMatch?.role === 'guest'
                          ? 'text-sky-200'
                          : 'text-rose-200'
                    }`}
                  >
                    {tournamentMatch ? aiScore : lobbyMatch?.opponentScore ?? 0}
                  </span>
                )}
              </div>
              <canvas
                ref={aiCanvasRef}
                className={`ai-mini-canvas block w-[88px] h-[109px] sm:w-[116px] sm:h-[143px] rounded-lg border ${
                  tournamentMatch
                    ? 'border-purple-500/20'
                    : lobbyMatch?.role === 'guest'
                      ? 'border-blue-500/25'
                      : 'border-rose-500/25'
                }`}
              />
              {tournamentMatch && (
                <div className="w-full mt-1 px-1 flex items-center justify-center gap-1" aria-label={`AI ${aiLives} lives left`}>
                  {[1, 2, 3].map((n) => (
                    <Heart
                      key={n}
                      className={`w-2.5 h-2.5 ${
                        n <= aiLives ? 'text-purple-400 fill-purple-400' : 'text-slate-700'
                      }`}
                    />
                  ))}
                </div>
              )}
              <div
                className={`w-full mt-1 px-1 flex items-center justify-between text-[9px] sm:text-[10px] font-mono tabular-nums ${
                  tournamentMatch
                    ? 'text-purple-300/80'
                    : lobbyMatch?.role === 'guest'
                      ? 'text-sky-300/80'
                      : 'text-rose-300/80'
                }`}
              >
                <span>
                  Lv.{tournamentMatch ? aiStage : (lobbyMatch?.opponentLive?.t ?? 1)}
                </span>
                <span>
                  {tournamentMatch
                    ? aiBricksRef.current.filter((b) => b.hp > 0).length
                    : (lobbyMatch?.opponentLive?.s ?? '--')}{' '}
                  left
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Active Timed Power-Ups Strip */}
        <div className="w-full max-w-[340px] min-h-[26px] flex flex-wrap items-center justify-center gap-2">
          {activeTimerList.length > 0 ? (
            activeTimerList.map((key) => {
              const meta = POWER_UPS[key];
              const rem = Math.ceil(activeTimers[key] ?? 0);
              const pct = Math.min(100, Math.round(((activeTimers[key] ?? 0) / meta.duration) * 100));
              return (
                <div
                  key={key}
                  className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 flex items-center gap-2 text-[11px] font-semibold tabular-nums"
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span className="text-slate-800 dark:text-slate-100">
                    {meta.label} {rem}s
                  </span>
                  <div className="w-8 h-1 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${pct}%`, backgroundColor: meta.color }}
                    />
                  </div>
                </div>
              );
            })
          ) : (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Catch capsules: L Laser · W Wide · S Slow · F Fireball · M Multi
            </span>
          )}
        </div>

        <div className="w-full max-w-[340px] flex items-center justify-between px-1">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Controls
          </span>
          <ControlModeToggle compact />
        </div>

        {/* Touch Paddle + Launch / Fire Controls */}
        {settings.controlMode === 'joystick' ? (
          <div className="w-full max-w-[340px] flex items-center justify-between gap-4 px-2">
            <VirtualJoystick
              axis="horizontal"
              size={112}
              label="Paddle"
              onChange={(v) => {
                joyXRef.current = v.x;
              }}
            />
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                launchOrFire();
              }}
              disabled={!ballWaiting && !laserActive}
              className={`flex-1 min-h-[54px] rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-none select-none ${
                ballWaiting
                  ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/20'
                  : laserActive
                    ? 'bg-rose-600 hover:bg-rose-500 active:scale-95 text-white shadow-md shadow-rose-600/25'
                    : 'bg-slate-200 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 cursor-default'
              }`}
            >
              {laserActive && !ballWaiting ? (
                <>
                  <Crosshair className="w-4 h-4" />
                  Fire
                </>
              ) : (
                'Launch'
              )}
            </button>
          </div>
        ) : (
          <div className="w-full max-w-[340px] grid grid-cols-3 gap-2">
            <HoldButton
              onHoldStart={() => {
                keysRef.current.left = true;
                haptics.move();
              }}
              onHoldEnd={() => {
                keysRef.current.left = false;
              }}
              className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer"
              aria-label="Move paddle left"
            >
              <ArrowLeft className="w-5 h-5" />
            </HoldButton>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                launchOrFire();
              }}
              disabled={!ballWaiting && !laserActive}
              className={`min-h-[52px] rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-none select-none ${
                ballWaiting
                  ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/20'
                  : laserActive
                    ? 'bg-rose-600 hover:bg-rose-500 active:scale-95 text-white shadow-md shadow-rose-600/25'
                    : 'bg-slate-200 dark:bg-slate-800/60 text-slate-400 dark:text-slate-600 cursor-default'
              }`}
            >
              {laserActive && !ballWaiting ? (
                <>
                  <Crosshair className="w-4 h-4" />
                  Fire
                </>
              ) : (
                'Launch'
              )}
            </button>

            <HoldButton
              onHoldStart={() => {
                keysRef.current.right = true;
                haptics.move();
              }}
              onHoldEnd={() => {
                keysRef.current.right = false;
              }}
              className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center shadow-sm cursor-pointer"
              aria-label="Move paddle right"
            >
              <ArrowRight className="w-5 h-5" />
            </HoldButton>
          </div>
        )}

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Drag arena, use joystick/arrows or A/S · Z fire · Q pause
        </p>
      </div>
    </GameLayout>
  );
}
