import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Flag, Heart, Minus, Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { ParticleSystem } from '../../utils/particles';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

const W = 340;
const H = 370;
const MAX_LIVES = 3;

interface WallRect {
  x: number;
  y: number;
  w: number;
  h: number;
  kind?: 'wall' | 'water';
}

interface HoleDef {
  par: number;
  ball: { x: number; y: number };
  cup: { x: number; y: number };
  obstacles: WallRect[];
}

const HOLES: HoleDef[] = [
  {
    par: 2,
    ball: { x: 170, y: 315 },
    cup: { x: 170, y: 66 },
    obstacles: [{ x: 120, y: 175, w: 100, h: 16 }],
  },
  {
    par: 2,
    ball: { x: 74, y: 310 },
    cup: { x: 266, y: 70 },
    obstacles: [
      { x: 156, y: 140, w: 18, h: 160 },
      { x: 52, y: 95, w: 80, h: 16, kind: 'water' },
    ],
  },
  {
    par: 3,
    ball: { x: 265, y: 315 },
    cup: { x: 75, y: 68 },
    obstacles: [
      { x: 110, y: 225, w: 180, h: 16 },
      { x: 40, y: 135, w: 175, h: 16 },
    ],
  },
  {
    par: 3,
    ball: { x: 170, y: 318 },
    cup: { x: 170, y: 62 },
    obstacles: [
      { x: 34, y: 180, w: 94, h: 18, kind: 'water' },
      { x: 212, y: 180, w: 94, h: 18, kind: 'water' },
      { x: 140, y: 120, w: 60, h: 14 },
    ],
  },
  {
    par: 3,
    ball: { x: 170, y: 318 },
    cup: { x: 170, y: 58 },
    obstacles: [
      { x: 80, y: 240, w: 180, h: 14 },
      { x: 30, y: 165, w: 96, h: 16, kind: 'water' },
      { x: 214, y: 165, w: 96, h: 16, kind: 'water' },
      { x: 110, y: 105, w: 120, h: 14 },
    ],
  },
];

export function MiniGolfGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffRef = useRef(
    getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty)
  );
  diffRef.current = getDifficultyConfig(
    lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty
  );
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const isTourneyRef = useRef(Boolean(tournamentMatch) && !lobbyMatch);
  isTourneyRef.current = Boolean(tournamentMatch) && !lobbyMatch;
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const lastLivePushRef = useRef(0);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [holeIndex, setHoleIndex] = useState(0);
  const [strokes, setStrokes] = useState(0);
  const [lives, setLives] = useState(MAX_LIVES);
  const [wonGame, setWonGame] = useState(false);
  const [powerPct, setPowerPct] = useState(65);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const ballRef = useRef({ x: 170, y: 315, vx: 0, vy: 0, lastX: 170, lastY: 315 });
  const oppBallVisualRef = useRef({ x: 170, y: 315, holeIndex: 0, hasData: false });
  const aiBallRef = useRef({
    x: 170,
    y: 315,
    vx: 0,
    vy: 0,
    lastX: 170,
    lastY: 315,
    strokes: 0,
    waitTimer: 0.8,
    sunk: false,
    aimAngle: -Math.PI / 2,
  });
  const angleRef = useRef(-Math.PI / 2);
  const powerRef = useRef(65);
  const holeIndexRef = useRef(0);
  const strokesRef = useRef(0);
  const livesRef = useRef(MAX_LIVES);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const loadHole = useCallback(
    (idx: number) => {
      const hole = HOLES[idx];
      const sharedCourse = isTourneyRef.current || isLobbyRef.current;
      const offset = isLobbyRef.current ? (lobbyRoleRef.current === 'guest' ? 14 : -14) : -14;
      const startX = sharedCourse
        ? Math.max(44, Math.min(W - 44, hole.ball.x + offset))
        : hole.ball.x;
      const aiX = Math.min(W - 44, hole.ball.x + 14);
      ballRef.current = {
        x: startX,
        y: hole.ball.y,
        vx: 0,
        vy: 0,
        lastX: startX,
        lastY: hole.ball.y,
      };
      aiBallRef.current = {
        x: aiX,
        y: hole.ball.y,
        vx: 0,
        vy: 0,
        lastX: aiX,
        lastY: hole.ball.y,
        strokes: 0,
        waitTimer: 0.75,
        sunk: false,
        aimAngle: Math.atan2(hole.cup.y - hole.ball.y, hole.cup.x - aiX),
      };
      angleRef.current = Math.atan2(hole.cup.y - hole.ball.y, hole.cup.x - startX);
      strokesRef.current = 0;
      setHoleIndex(idx);
      setStrokes(0);
      if (isLobbyRef.current) {
        reportLobbyLive(
          {
            x: Math.round(startX),
            y: Math.round(hole.ball.y),
            x2: idx,
            y2: 0,
            p: livesRef.current > 0 ? 1 : 0,
            t: scoreRef.current,
          },
          true
        );
      }
    },
    [reportLobbyLive]
  );

  const finishGame = useCallback(
    (won = true) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      if (isLobbyRef.current) {
        reportLobbyLive(
          {
            x: Math.round(ballRef.current.x),
            y: Math.round(ballRef.current.y),
            x2: holeIndexRef.current,
            y2: strokesRef.current,
            p: 0,
            t: scoreRef.current,
          },
          true
        );
      }
      setWonGame(won);
      if (won) {
        haptics.win();
        sound.playCrowdCheer('win');
      } else {
        haptics.error();
        sound.playGameOver();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'minigolf',
        score: scoreRef.current,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRewardSummary(summary);
    },
    [recordGameSession, reportLobbyLive]
  );

  const putt = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const b = ballRef.current;
    if (Math.hypot(b.vx, b.vy) > 4) return;
    b.lastX = b.x;
    b.lastY = b.y;
    const speed = 130 + powerRef.current * 4.2;
    b.vx = Math.cos(angleRef.current) * speed;
    b.vy = Math.sin(angleRef.current) * speed;
    strokesRef.current += 1;
    setStrokes(strokesRef.current);
    particlesRef.current.burst(b.x, b.y, '#FFFFFF', 6, 80, 0);
    haptics.impact();
    sound.playHit();
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: Math.round(b.x),
          y: Math.round(b.y),
          x2: holeIndexRef.current,
          y2: strokesRef.current,
          p: 1,
          t: scoreRef.current,
        },
        true
      );
    }
  }, [reportLobbyLive]);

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

    const nowSec = performance.now() * 0.001;

    // Deep forest rough surround
    const roughGrad = ctx.createLinearGradient(0, 0, 0, H);
    roughGrad.addColorStop(0, '#022C22');
    roughGrad.addColorStop(1, '#064E3B');
    ctx.fillStyle = roughGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle botanical foliage / hedge shrubs around outer perimeter corners
    for (const [fx, fy, fr] of [
      [14, 14, 15],
      [W - 14, 14, 14],
      [14, H - 14, 14],
      [W - 14, H - 14, 15],
      [W * 0.25, 9, 8],
      [W * 0.75, H - 9, 8],
    ]) {
      ctx.fillStyle = '#065F46';
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#047857';
      ctx.beginPath();
      ctx.arc(fx - 2, fy - 2, fr * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Timber border rail shadow & housing
    ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
    ctx.beginPath();
    ctx.roundRect(21, 23, W - 40, H - 40, 20);
    ctx.fill();

    // Fairway Green + Mowed Diagonal Stripes
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(24, 24, W - 48, H - 48, 18);
    ctx.clip();

    const fairwayGrad = ctx.createLinearGradient(0, 24, 0, H - 24);
    fairwayGrad.addColorStop(0, '#10B981');
    fairwayGrad.addColorStop(1, '#059669');
    ctx.fillStyle = fairwayGrad;
    ctx.fillRect(24, 24, W - 48, H - 48);

    // Mowed lawn stripes
    ctx.fillStyle = 'rgba(167, 243, 208, 0.11)';
    for (let sy = 24; sy < H - 24; sy += 28) {
      ctx.fillRect(24, sy, W - 48, 14);
    }

    const hole = HOLES[holeIndexRef.current];

    // Manicured putting green collar around cup
    ctx.fillStyle = 'rgba(110, 231, 183, 0.24)';
    ctx.beginPath();
    ctx.arc(hole.cup.x, hole.cup.y, 34, 0, Math.PI * 2);
    ctx.fill();

    // Rubber Tee-Mat & Tee Markers
    ctx.fillStyle = 'rgba(4, 120, 87, 0.65)';
    ctx.beginPath();
    ctx.roundRect(hole.ball.x - 30, hole.ball.y - 11, 60, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(hole.ball.x - 24, hole.ball.y, 2.5, 0, Math.PI * 2);
    ctx.arc(hole.ball.x + 24, hole.ball.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Rich Cedar/Wood Course Rail Border
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.roundRect(24, 24, W - 48, H - 48, 18);
    ctx.stroke();
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Obstacles & Animated Water hazards
    for (const ob of hole.obstacles) {
      if (ob.kind === 'water') {
        ctx.save();
        // Sandy/shoreline trim
        ctx.fillStyle = 'rgba(253, 230, 138, 0.38)';
        ctx.beginPath();
        ctx.roundRect(ob.x - 2, ob.y - 2, ob.w + 4, ob.h + 4, 8);
        ctx.fill();

        ctx.beginPath();
        ctx.roundRect(ob.x, ob.y, ob.w, ob.h, 6);
        const wGrad = ctx.createLinearGradient(ob.x, ob.y, ob.x, ob.y + ob.h);
        wGrad.addColorStop(0, '#0284C7');
        wGrad.addColorStop(1, '#0369A1');
        ctx.fillStyle = wGrad;
        ctx.fill();
        ctx.clip();

        // Animated water shimmer ripples
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.lineWidth = 1.4;
        const shift = (nowSec * 18) % 24;
        for (let rx = ob.x - 16 + shift; rx < ob.x + ob.w + 10; rx += 24) {
          ctx.beginPath();
          ctx.moveTo(rx, ob.y + ob.h * 0.45);
          ctx.quadraticCurveTo(rx + 6, ob.y + ob.h * 0.28, rx + 12, ob.y + ob.h * 0.45);
          ctx.stroke();
        }
        ctx.restore();

        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(ob.x, ob.y, ob.w, ob.h, 6);
        ctx.stroke();
      } else {
        // Drop shadow on grass
        ctx.fillStyle = 'rgba(2, 44, 34, 0.42)';
        ctx.beginPath();
        ctx.roundRect(ob.x + 2, ob.y + 3, ob.w, ob.h, 5);
        ctx.fill();

        // Bevelled Timber/Stone Bumper
        const bGrad = ctx.createLinearGradient(ob.x, ob.y, ob.x, ob.y + ob.h);
        bGrad.addColorStop(0, '#F59E0B');
        bGrad.addColorStop(1, '#B45309');
        ctx.fillStyle = bGrad;
        ctx.beginPath();
        ctx.roundRect(ob.x, ob.y, ob.w, ob.h, 5);
        ctx.fill();
        ctx.fillStyle = 'rgba(254, 243, 199, 0.32)';
        ctx.fillRect(ob.x + 2, ob.y + 2, Math.max(0, ob.w - 4), 3);
        ctx.strokeStyle = '#FEF3C7';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(ob.x, ob.y, ob.w, ob.h, 5);
        ctx.stroke();
      }
    }

    // Recessed Cup Liner + Hole + Flagpole Shadow + Waving Pennant Flag
    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.arc(hole.cup.x, hole.cup.y, 12.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(hole.cup.x, hole.cup.y, 10.2, 0, Math.PI * 2);
    ctx.fill();

    // Flagpole shadow on green
    ctx.strokeStyle = 'rgba(2, 44, 34, 0.35)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hole.cup.x, hole.cup.y);
    ctx.lineTo(hole.cup.x + 16, hole.cup.y + 8);
    ctx.stroke();

    // Pole & Fluttering Flag
    const wave = Math.sin(nowSec * 5) * 2.2;
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(hole.cup.x, hole.cup.y);
    ctx.lineTo(hole.cup.x, hole.cup.y - 26);
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(hole.cup.x, hole.cup.y - 26);
    ctx.quadraticCurveTo(hole.cup.x + 9, hole.cup.y - 23 + wave, hole.cup.x + 17, hole.cup.y - 19 + wave * 0.6);
    ctx.lineTo(hole.cup.x, hole.cup.y - 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(hole.cup.x, hole.cup.y - 26.5, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Aim Guide with target reticle
    const b = ballRef.current;
    if (Math.hypot(b.vx, b.vy) <= 4) {
      const len = 34 + powerRef.current * 0.55;
      const tipX = b.x + Math.cos(angleRef.current) * len;
      const tipY = b.y + Math.sin(angleRef.current) * len;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.88)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    particlesRef.current.draw(ctx);

    const drawGolfBall = (gx: number, gy: number, theme: 'white' | 'blue' | 'red' | 'purple', tag?: string) => {
      // Soft ground shadow
      ctx.fillStyle = 'rgba(2, 44, 34, 0.36)';
      ctx.beginPath();
      ctx.ellipse(gx + 1.5, gy + 4.5, 7.2, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(gx - 2.4, gy - 2.4, 1.2, gx, gy, 8);
      if (theme === 'blue') {
        grad.addColorStop(0, '#E0F2FE');
        grad.addColorStop(0.55, '#38BDF8');
        grad.addColorStop(1, '#0284C7');
      } else if (theme === 'red') {
        grad.addColorStop(0, '#FFE4E6');
        grad.addColorStop(0.55, '#F43F5E');
        grad.addColorStop(1, '#BE123C');
      } else if (theme === 'purple') {
        grad.addColorStop(0, '#F3E8FF');
        grad.addColorStop(0.55, '#A855F7');
        grad.addColorStop(1, '#6B21A8');
      } else {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.7, '#F1F5F9');
        grad.addColorStop(1, '#94A3B8');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(gx, gy, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = theme === 'white' ? '#CBD5E1' : '#FFFFFF';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Subtle dimples
      ctx.fillStyle = theme === 'white' ? 'rgba(100, 116, 139, 0.32)' : 'rgba(255, 255, 255, 0.36)';
      for (const [dx, dy] of [[-2, -1], [2, -2], [1, 2], [-1, 2.5]]) {
        ctx.beginPath();
        ctx.arc(gx + dx, gy + dy, 0.9, 0, Math.PI * 2);
        ctx.fill();
      }

      if (tag) {
        ctx.fillStyle = theme === 'purple' ? '#F3E8FF' : theme === 'red' ? '#FECDD3' : '#BAE6FD';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(tag, gx, gy - 11);
      }
    };

    // Same-course Opponent Golf Ball (Lobby PvP OR Tournament AI)
    if (isLobbyRef.current) {
      const ob = oppBallVisualRef.current;
      if (ob.hasData && ob.holeIndex === holeIndexRef.current) {
        const oppIsRed = lobbyRoleRef.current === 'host';
        drawGolfBall(ob.x, ob.y, oppIsRed ? 'red' : 'blue', oppIsRed ? 'RIVAL' : 'HOST');
      }
    } else if (isTourneyRef.current) {
      const ab = aiBallRef.current;
      if (!ab.sunk) {
        if (Math.hypot(ab.vx, ab.vy) <= 4) {
          ctx.save();
          ctx.strokeStyle = 'rgba(192, 132, 252, 0.75)';
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(ab.x, ab.y);
          ctx.lineTo(ab.x + Math.cos(ab.aimAngle) * 42, ab.y + Math.sin(ab.aimAngle) * 42);
          ctx.stroke();
          ctx.restore();
        }
        drawGolfBall(ab.x, ab.y, 'purple', 'AI');
      }
    }

    // Player Golf Ball
    const myTheme = isLobbyRef.current
      ? lobbyRoleRef.current === 'guest'
        ? 'red'
        : 'blue'
      : 'white';
    drawGolfBall(b.x, b.y, myTheme);
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  const startGame = useCallback(() => {
    const startIdx = tournamentMatch?.level
      ? Math.max(0, Math.min(HOLES.length - 1, tournamentMatch.level - 1))
      : 0;
    holeIndexRef.current = startIdx;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    lastLivePushRef.current = 0;
    oppBallVisualRef.current = { x: 170, y: 315, holeIndex: startIdx, hasData: false };
    livesRef.current = MAX_LIVES;
    particlesRef.current.clear();
    loadHole(startIdx);
    setScore(0);
    setAiScore(0);
    setLives(MAX_LIVES);
    setWonGame(false);
    setPowerPct(65);
    powerRef.current = 65;
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, loadHole, tournamentMatch?.level]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const b = ballRef.current;
      const hole = HOLES[holeIndexRef.current];
      const spd = Math.hypot(b.vx, b.vy);

      if (spd > 4) {
        const diff = diffRef.current;
        const frictionBase = diff.level === 'easy' ? 0.2 : diff.level === 'terrible' ? 0.32 : diff.level === 'difficult' ? 0.28 : 0.24;
        const SUBSTEPS = 4;
        const subDt = dt / SUBSTEPS;
        const subDrag = Math.pow(frictionBase, subDt);
        const r = 7.5;
        let holeResolved = false;

        if (spd > 60 && Math.random() < 0.45) {
          particlesRef.current.trail(b.x, b.y, '#FFFFFF', 2);
        }

        for (let s = 0; s < SUBSTEPS && !holeResolved; s++) {
          b.x += b.vx * subDt;
          b.y += b.vy * subDt;
          b.vx *= subDrag;
          b.vy *= subDrag;

          // Course bounds
          if (b.x - r < 28) {
            b.x = 28 + r;
            b.vx = Math.abs(b.vx) * 0.82;
            haptics.tick();
            sound.playRim();
          } else if (b.x + r > W - 28) {
            b.x = W - 28 - r;
            b.vx = -Math.abs(b.vx) * 0.82;
            haptics.tick();
            sound.playRim();
          }
          if (b.y - r < 28) {
            b.y = 28 + r;
            b.vy = Math.abs(b.vy) * 0.82;
            haptics.tick();
            sound.playRim();
          } else if (b.y + r > H - 28) {
            b.y = H - 28 - r;
            b.vy = -Math.abs(b.vy) * 0.82;
            haptics.tick();
            sound.playRim();
          }

          // Obstacles with exact closest-point normal separation
          for (const ob of hole.obstacles) {
            const cx = Math.max(ob.x, Math.min(b.x, ob.x + ob.w));
            const cy = Math.max(ob.y, Math.min(b.y, ob.y + ob.h));
            const dx = b.x - cx;
            const dy = b.y - cy;
            const distSq = dx * dx + dy * dy;
            if (distSq <= r * r) {
              if (ob.kind === 'water') {
                particlesRef.current.burst(b.x, b.y, '#38BDF8', 14, 120, 0);
                particlesRef.current.popup(b.x, b.y - 12, 'WATER! -1 LIFE', '#38BDF8');
                haptics.error();
                sound.playSplash();
                livesRef.current = Math.max(0, livesRef.current - 1);
                setLives(livesRef.current);
                b.x = b.lastX;
                b.y = b.lastY;
                b.vx = 0;
                b.vy = 0;
                holeResolved = true;
                if (livesRef.current <= 0) {
                  finishGame(false);
                  return;
                }
                break;
              } else {
                const dist = Math.sqrt(distSq);
                let nx = 0;
                let ny = -1;
                if (dist > 0.0001) {
                  nx = dx / dist;
                  ny = dy / dist;
                } else {
                  const dLeft = Math.abs(b.x - ob.x);
                  const dRight = Math.abs(ob.x + ob.w - b.x);
                  const dTop = Math.abs(b.y - ob.y);
                  const dBot = Math.abs(ob.y + ob.h - b.y);
                  const m = Math.min(dLeft, dRight, dTop, dBot);
                  if (m === dLeft) { nx = -1; ny = 0; }
                  else if (m === dRight) { nx = 1; ny = 0; }
                  else if (m === dTop) { nx = 0; ny = -1; }
                  else { nx = 0; ny = 1; }
                }
                b.x = cx + nx * (r + 0.25);
                b.y = cy + ny * (r + 0.25);
                const dot = b.vx * nx + b.vy * ny;
                if (dot < 0) {
                  b.vx = (b.vx - 2 * dot * nx) * 0.82;
                  b.vy = (b.vy - 2 * dot * ny) * 0.82;
                  haptics.tick();
                  sound.playRim();
                }
              }
            }
          }

          if (holeResolved) break;

          // Cup sink check scaled by difficulty
          const curSpd = Math.hypot(b.vx, b.vy);
          const cupDist = Math.hypot(b.x - hole.cup.x, b.y - hole.cup.y);
          const sinkRadius = diff.level === 'easy' ? 14.5 : diff.level === 'terrible' ? 10 : diff.level === 'difficult' ? 11.2 : 12.5;
          const sinkMaxSpd = diff.level === 'easy' ? 305 : diff.level === 'terrible' ? 225 : diff.level === 'difficult' ? 245 : 270;
          if (cupDist < sinkRadius && curSpd < sinkMaxSpd) {
            const parDiff = Math.max(0, hole.par - strokesRef.current + 1);
            const pts = 75 + parDiff * 45;
            scoreRef.current += pts;
            setScore(scoreRef.current);
            particlesRef.current.confetti(hole.cup.x, hole.cup.y, 24);
            particlesRef.current.popup(hole.cup.x, hole.cup.y - 12, `+${pts}`, '#FDE047');

            if (holeIndexRef.current + 1 >= HOLES.length) {
              finishGame(true);
              return;
            }
            if (strokesRef.current <= Math.max(1, hole.par - 1)) {
              haptics.win();
              sound.playCrowdCheer('goal');
            } else {
              haptics.score();
              sound.playScore();
            }
            holeIndexRef.current += 1;
            loadHole(holeIndexRef.current);
            holeResolved = true;
            break;
          }
        }
      } else {
        b.vx = 0;
        b.vy = 0;
        if (strokesRef.current >= hole.par + 3) {
          livesRef.current = Math.max(0, livesRef.current - 1);
          setLives(livesRef.current);
          haptics.error();
          sound.playError();
          particlesRef.current.popup(b.x, b.y - 14, 'PAR LIMIT! -1 LIFE', '#FCA5A5');
          if (livesRef.current <= 0) {
            finishGame(false);
            return;
          }
          if (holeIndexRef.current + 1 >= HOLES.length) {
            finishGame(true);
            return;
          }
          holeIndexRef.current += 1;
          loadHole(holeIndexRef.current);
        }
      }

      // Same-course AI Ball Simulation (Tournament Mode)
      if (isTourneyRef.current) {
        const ab = aiBallRef.current;
        if (!ab.sunk) {
          const aspd = Math.hypot(ab.vx, ab.vy);
          const smart = diffRef.current.aiSmartness;
          if (aspd <= 4) {
            ab.vx = 0;
            ab.vy = 0;
            ab.waitTimer -= dt;
            const directAng = Math.atan2(hole.cup.y - ab.y, hole.cup.x - ab.x);
            ab.aimAngle = directAng;
            if (ab.waitTimer <= 0) {
              // Pick a smart bank/direct putt around obstacles
              let chosenAng = directAng;
              const blockedDirectly = hole.obstacles.some((ob) => {
                const mx = (ab.x + hole.cup.x) / 2;
                const my = (ab.y + hole.cup.y) / 2;
                return mx >= ob.x - 10 && mx <= ob.x + ob.w + 10 && my >= ob.y - 10 && my <= ob.y + ob.h + 10;
              });
              if (blockedDirectly) {
                chosenAng += (ab.x < W / 2 ? 1 : -1) * (0.45 + (1 - smart) * 0.25);
              }
              const err = (1 - smart) * (Math.random() * 0.34 - 0.17);
              ab.aimAngle = chosenAng + err;
              ab.lastX = ab.x;
              ab.lastY = ab.y;
              const dist = Math.hypot(hole.cup.x - ab.x, hole.cup.y - ab.y);
              const speed = Math.min(390, Math.max(155, dist * 1.45));
              ab.vx = Math.cos(ab.aimAngle) * speed;
              ab.vy = Math.sin(ab.aimAngle) * speed;
              ab.strokes += 1;
              ab.waitTimer = 1.05 - smart * 0.35;
              particlesRef.current.burst(ab.x, ab.y, '#C084FC', 5, 65, 0);
            }
          } else {
            const frictionBase = 0.24;
            const SUBSTEPS = 4;
            const subDt = dt / SUBSTEPS;
            const subDrag = Math.pow(frictionBase, subDt);
            const r = 7.5;
            if (aspd > 65 && Math.random() < 0.35) {
              particlesRef.current.trail(ab.x, ab.y, '#C084FC', 2);
            }
            for (let s = 0; s < SUBSTEPS && !ab.sunk; s++) {
              ab.x += ab.vx * subDt;
              ab.y += ab.vy * subDt;
              ab.vx *= subDrag;
              ab.vy *= subDrag;
              if (ab.x - r < 28) {
                ab.x = 28 + r;
                ab.vx = Math.abs(ab.vx) * 0.82;
              } else if (ab.x + r > W - 28) {
                ab.x = W - 28 - r;
                ab.vx = -Math.abs(ab.vx) * 0.82;
              }
              if (ab.y - r < 28) {
                ab.y = 28 + r;
                ab.vy = Math.abs(ab.vy) * 0.82;
              } else if (ab.y + r > H - 28) {
                ab.y = H - 28 - r;
                ab.vy = -Math.abs(ab.vy) * 0.82;
              }
              let hitWater = false;
              for (const ob of hole.obstacles) {
                const cx = Math.max(ob.x, Math.min(ab.x, ob.x + ob.w));
                const cy = Math.max(ob.y, Math.min(ab.y, ob.y + ob.h));
                const dx = ab.x - cx;
                const dy = ab.y - cy;
                const distSq = dx * dx + dy * dy;
                if (distSq <= r * r) {
                  if (ob.kind === 'water') {
                    ab.x = ab.lastX;
                    ab.y = ab.lastY;
                    ab.vx = 0;
                    ab.vy = 0;
                    hitWater = true;
                    break;
                  } else {
                    const dist = Math.sqrt(distSq);
                    const nx = dist > 0.0001 ? dx / dist : 0;
                    const ny = dist > 0.0001 ? dy / dist : -1;
                    ab.x = cx + nx * (r + 0.25);
                    ab.y = cy + ny * (r + 0.25);
                    const dot = ab.vx * nx + ab.vy * ny;
                    if (dot < 0) {
                      ab.vx = (ab.vx - 2 * dot * nx) * 0.82;
                      ab.vy = (ab.vy - 2 * dot * ny) * 0.82;
                    }
                  }
                }
              }
              if (hitWater) break;
              if (Math.hypot(ab.x - hole.cup.x, ab.y - hole.cup.y) < 13 && Math.hypot(ab.vx, ab.vy) < 275) {
                ab.sunk = true;
                const parDiff = Math.max(0, hole.par - ab.strokes + 1);
                const pts = 60 + parDiff * 40;
                aiScoreRef.current += pts;
                setAiScore(aiScoreRef.current);
                particlesRef.current.burst(hole.cup.x, hole.cup.y, '#C084FC', 14, 120, 0);
                particlesRef.current.popup(hole.cup.x, hole.cup.y - 16, `AI +${pts}`, '#E9D5FF');
                break;
              }
            }
          }
        }
      }

      // Live Opponent Golf Ball Sync in Multiplayer Lobby
      if (isLobbyRef.current) {
        const opp = oppLiveRef.current;
        if (opp) {
          const oppHole = opp.x2 ?? 0;
          if (!oppBallVisualRef.current.hasData || oppBallVisualRef.current.holeIndex !== oppHole) {
            oppBallVisualRef.current = { x: opp.x, y: opp.y, holeIndex: oppHole, hasData: true };
          } else {
            oppBallVisualRef.current.x += (opp.x - oppBallVisualRef.current.x) * Math.min(1, dt * 16);
            oppBallVisualRef.current.y += (opp.y - oppBallVisualRef.current.y) * Math.min(1, dt * 16);
          }
        }
        if (Math.hypot(b.vx, b.vy) > 4 && now - lastLivePushRef.current > 90) {
          lastLivePushRef.current = now;
          reportLobbyLive({
            x: Math.round(b.x),
            y: Math.round(b.y),
            x2: holeIndexRef.current,
            y2: strokesRef.current,
            p: 1,
            t: scoreRef.current,
          });
        }
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, loadHole, reportLobbyLive]);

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
        angleRef.current -= 0.12;
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        angleRef.current += 0.12;
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        powerRef.current = Math.min(100, powerRef.current + 8);
        setPowerPct(powerRef.current);
      } else if (e.key === 'ArrowDown' || e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        powerRef.current = Math.max(15, powerRef.current - 8);
        setPowerPct(powerRef.current);
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        putt();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [putt, togglePause]);

  const aimToPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    if (Math.hypot(ballRef.current.vx, ballRef.current.vy) > 4) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * W;
    const ty = ((e.clientY - rect.top) / rect.height) * H;
    angleRef.current = Math.atan2(ty - ballRef.current.y, tx - ballRef.current.x);
  };

  return (
    <GameLayout
      gameId="minigolf"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      won={wonGame}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Hole</p>
            <p className="font-mono text-sm font-bold tabular-nums">
              {holeIndex + 1}/{HOLES.length}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Strokes</p>
            <p className="font-mono text-sm font-bold tabular-nums">
              {strokes} <span className="text-slate-400 text-[11px]">(Par {HOLES[holeIndex].par})</span>
            </p>
          </div>
          <div className="flex items-center gap-0.5" aria-label={`${lives} lives left`}>
            {Array.from({ length: MAX_LIVES }, (_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${
                  i < lives ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={aimToPointer}
            onPointerMove={(e) => {
              if (e.buttons > 0 || e.pointerType === 'touch') aimToPointer(e);
            }}
            className="block w-[306px] h-[333px] sm:w-[340px] sm:h-[370px] rounded-xl touch-none"
          />
        </div>

        {/* Power Control */}
        <div className="w-full max-w-[340px] flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              const p = Math.max(15, powerRef.current - 10);
              powerRef.current = p;
              setPowerPct(p);
              haptics.tap();
              sound.playTap();
            }}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Decrease putt power"
          >
            <Minus className="w-4 h-4" />
          </button>
          <div className="flex-1 px-2">
            <div className="flex justify-between text-[11px] font-mono mb-1">
              <span className="text-slate-500 dark:text-slate-400">Power</span>
              <span className="font-bold tabular-nums">{powerPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-teal-500 rounded-full" style={{ width: `${powerPct}%` }} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const p = Math.min(100, powerRef.current + 10);
              powerRef.current = p;
              setPowerPct(p);
              haptics.tap();
              sound.playTap();
            }}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
            aria-label="Increase putt power"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        <div className="w-full max-w-[340px] grid grid-cols-4 gap-2 touch-none">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              haptics.move();
              angleRef.current -= 0.16;
            }}
            className="min-h-[50px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-teal-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
            aria-label="Aim counter-clockwise"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              putt();
            }}
            className="col-span-2 min-h-[50px] rounded-2xl bg-teal-600 hover:bg-teal-500 active:scale-95 text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-teal-600/25 cursor-pointer touch-none select-none"
          >
            <Flag className="w-4 h-4" />
            Putt
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              haptics.move();
              angleRef.current += 0.16;
            }}
            className="min-h-[50px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-teal-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
            aria-label="Aim clockwise"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </GameLayout>
  );
}
