import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { ParticleSystem } from '../../utils/particles';
import { createSeededRng } from '../../utils/seededRng';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 420;
const GROUND_H = 44;
const BIRD_X = 88;
const RIVAL_BIRD_X = 68;
const BIRD_R = 13;
const PIPE_W = 50;

interface Pipe {
  id: number;
  x: number;
  baseGapY: number;
  gapY: number;
  gapH: number;
  moveAmp: number;
  moveSpeed: number;
  movePhase: number;
  passed: boolean;
  aiPassed: boolean;
  color: string;
}

const PIPE_COLORS = ['#16A34A', '#0D9488', '#2563EB', '#7C3AED'];

export function SkyFlapGame() {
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
  const opponentNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  opponentNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [speedMult, setSpeedMult] = useState(1.0);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const birdRef = useRef({ y: H / 2 - 20, vy: 0 });
  const oppBirdRef = useRef({
    y: H / 2 - 12,
    vy: 0,
    alive: true,
    hasData: false,
    crashPopped: false,
  });
  const aiBirdRef = useRef({
    y: H / 2 - 12,
    vy: -165,
    alive: true,
    wobblePhase: 0,
    targetPipeId: -1,
    aimBias: 0,
    reactionTimer: 0,
    flapCooldown: 0,
    delayedTargetY: H / 2 - 20,
  });
  const rngRef = useRef<() => number>(Math.random);
  const pipesRef = useRef<Pipe[]>([]);
  const nextPipeIdRef = useRef(0);
  const prevGapYRef = useRef(H / 2 - 20);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const scrollRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  // Receive real-time opponent altitude & alive flag in lobby mode
  const oppLive = lobbyMatch?.opponentLive ?? null;
  const oppFinished = lobbyMatch?.opponentFinished ?? false;
  const oppScore = lobbyMatch?.opponentScore ?? 0;

  useEffect(() => {
    if (!lobbyMatch) return;
    if (oppFinished) {
      oppBirdRef.current.alive = false;
    }
    if (oppLive) {
      oppBirdRef.current.hasData = true;
      oppBirdRef.current.vy = (oppLive.bx ?? 500) - 500;
      if (oppLive.p === 0) {
        oppBirdRef.current.alive = false;
      }
    }
  }, [lobbyMatch, oppFinished, oppLive]);

  const spawnPipe = useCallback((xPos: number): Pipe => {
    const rng = rngRef.current;
    const diff = diffRef.current;
    const pipeIndex = nextPipeIdRef.current;
    nextPipeIdRef.current += 1;

    const startGap = 136 - diff.aiSmartness * 14;
    const gapH = Math.max(82, Math.round(startGap - pipeIndex * 1.9));

    let moveAmp = 0;
    let moveSpeed = 0;
    if (pipeIndex >= 4) {
      const moveChance = pipeIndex >= 16 ? 0.85 : pipeIndex >= 10 ? 0.62 : 0.38;
      if (rng() < moveChance) {
        moveAmp = Math.min(36, 14 + (pipeIndex - 4) * 1.25);
        moveSpeed = Math.min(3.2, 1.55 + (pipeIndex - 4) * 0.085);
      }
    }

    const margin = 58 + gapH / 2;
    const minY = margin + moveAmp;
    const maxY = H - GROUND_H - margin - moveAmp;
    const safeMin = Math.min(minY, (H - GROUND_H) / 2);
    const safeMax = Math.max(maxY, (H - GROUND_H) / 2);

    const maxStep = 95 + Math.min(75, pipeIndex * 4);
    const low = Math.max(safeMin, prevGapYRef.current - maxStep);
    const high = Math.min(safeMax, prevGapYRef.current + maxStep);
    const baseGapY = low + rng() * Math.max(10, high - low);
    prevGapYRef.current = baseGapY;

    const movePhase = rng() * Math.PI * 2;
    const gapY = baseGapY + Math.sin(elapsedRef.current * moveSpeed + movePhase) * moveAmp;
    const color = PIPE_COLORS[pipeIndex % PIPE_COLORS.length];

    return {
      id: pipeIndex,
      x: xPos,
      baseGapY,
      gapY,
      gapH,
      moveAmp,
      moveSpeed,
      movePhase,
      passed: false,
      aiPassed: false,
      color,
    };
  }, []);

  const flap = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    birdRef.current.vy = -295;
    particlesRef.current.burst(BIRD_X - 8, birdRef.current.y + 4, '#FFFFFF', 5, 70, 90);
    haptics.tap();
    sound.playJump();
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: BIRD_X,
          y: Math.round(birdRef.current.y),
          bx: 205,
          p: 1,
          s: Math.min(100, scoreRef.current),
          t: scoreRef.current,
        },
        true
      );
    }
  }, [reportLobbyLive]);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: BIRD_X,
          y: Math.round(birdRef.current.y),
          bx: 500,
          p: 0,
          s: Math.min(100, scoreRef.current),
          t: scoreRef.current,
        },
        true
      );
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScore : scoreRef.current >= 10;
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
      gameId: 'skyflap',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
    });
    setRewardSummary(summary);
  }, [oppScore, recordGameSession, reportLobbyLive]);

  const drawBird = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    vy: number,
    bodyColor: string,
    strokeColor: string,
    wingColor: string,
    label?: string,
    dimmed = false
  ) => {
    const tilt = Math.max(-0.5, Math.min(0.8, vy / 420));
    ctx.save();
    ctx.translate(x, y);
    if (dimmed) ctx.globalAlpha = 0.42;

    ctx.save();
    ctx.rotate(tilt);

    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(0, 0, BIRD_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    const wingFlap = Math.sin(scrollRef.current * 0.14) * 0.45 - 0.15;
    ctx.fillStyle = wingColor;
    ctx.beginPath();
    ctx.ellipse(-4, 2, 7.5, 4.5, wingFlap, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(5, -4, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(6.5, -4, 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(10, -1);
    ctx.lineTo(19, 3);
    ctx.lineTo(10, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    if (label) {
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, 0, -18);
    }

    ctx.restore();
  };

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

    const curScore = scoreRef.current;
    const sky = ctx.createLinearGradient(0, 0, 0, H - GROUND_H);
    if (curScore >= 16) {
      sky.addColorStop(0, '#0B1026');
      sky.addColorStop(0.6, '#1E1B4B');
      sky.addColorStop(1, '#312E81');
    } else if (curScore >= 8) {
      sky.addColorStop(0, '#5B21B6');
      sky.addColorStop(0.55, '#EA580C');
      sky.addColorStop(1, '#FDE68A');
    } else {
      sky.addColorStop(0, '#0284C7');
      sky.addColorStop(0.65, '#38BDF8');
      sky.addColorStop(1, '#BAE6FD');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H - GROUND_H);

    if (curScore >= 16) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      for (let i = 0; i < 16; i++) {
        const sx = (i * 53 + 17) % W;
        const sy = (i * 37 + 19) % (H - GROUND_H - 40);
        ctx.fillRect(sx, sy, 2, 2);
      }
    }

    ctx.fillStyle = curScore >= 16 ? 'rgba(148, 163, 184, 0.22)' : 'rgba(255, 255, 255, 0.72)';
    const offset = (scrollRef.current * 0.25) % (W + 120);
    for (let i = 0; i < 3; i++) {
      const cx = ((i * 150 - offset + W + 120) % (W + 120)) - 60;
      const cy = 58 + i * 38;
      ctx.beginPath();
      ctx.arc(cx, cy, 16, 0, Math.PI * 2);
      ctx.arc(cx + 16, cy - 4, 20, 0, Math.PI * 2);
      ctx.arc(cx + 34, cy + 2, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const p of pipesRef.current) {
      const topH = p.gapY - p.gapH / 2;
      const botY = p.gapY + p.gapH / 2;
      const botH = H - GROUND_H - botY;

      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, 0, PIPE_W, topH);
      ctx.fillRect(p.x, botY, PIPE_W, botH);

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(p.x + 6, 0, 8, topH);
      ctx.fillRect(p.x + 6, botY, 8, botH);

      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.roundRect(p.x - 4, topH - 14, PIPE_W + 8, 14, 4);
      ctx.roundRect(p.x - 4, botY, PIPE_W + 8, 14, 4);
      ctx.fill();
      ctx.strokeStyle = p.moveAmp > 0 ? '#FDE047' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = p.moveAmp > 0 ? 2 : 1.5;
      ctx.stroke();

      if (p.moveAmp > 0) {
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(p.x + PIPE_W / 2 - 8, topH - 9, 16, 3);
        ctx.fillRect(p.x + PIPE_W / 2 - 8, botY + 6, 16, 3);
      }
    }

    ctx.fillStyle = '#15803D';
    ctx.fillRect(0, H - GROUND_H, W, 10);
    ctx.fillStyle = '#CA8A04';
    ctx.fillRect(0, H - GROUND_H + 10, W, GROUND_H - 10);

    // Real Opponent Bird on Same Shared Screen in Lobby Mode
    if (isLobbyRef.current) {
      const opp = oppBirdRef.current;
      const oppIsHost = lobbyRoleRef.current === 'guest';
      const oppBody = oppIsHost ? '#3B82F6' : '#EF4444';
      const oppStroke = oppIsHost ? '#BFDBFE' : '#FECACA';
      const oppWing = oppIsHost ? '#60A5FA' : '#F87171';
      const oppShort = opponentNameRef.current.slice(0, 8).toUpperCase();
      drawBird(
        ctx,
        RIVAL_BIRD_X,
        opp.y,
        opp.vy,
        oppBody,
        oppStroke,
        oppWing,
        opp.alive ? oppShort : `${oppShort} OUT`,
        !opp.alive
      );
    } else if (isTourneyRef.current) {
      const ai = aiBirdRef.current;
      drawBird(
        ctx,
        RIVAL_BIRD_X,
        ai.y,
        ai.vy,
        '#A855F7',
        '#E9D5FF',
        '#C084FC',
        ai.alive ? 'AI' : 'AI OUT',
        !ai.alive
      );
    }

    // Player Bird (Blue for Host, Red for Challenger in Lobby)
    const myBody = isLobbyRef.current
      ? lobbyRoleRef.current === 'host'
        ? '#3B82F6'
        : '#EF4444'
      : '#FACC15';
    const myStroke = isLobbyRef.current
      ? lobbyRoleRef.current === 'host'
        ? '#DBEAFE'
        : '#FEE2E2'
      : '#FEF08A';
    const myWing = isLobbyRef.current
      ? lobbyRoleRef.current === 'host'
        ? '#60A5FA'
        : '#F87171'
      : '#FDE047';

    drawBird(
      ctx,
      BIRD_X,
      birdRef.current.y,
      birdRef.current.vy,
      myBody,
      myStroke,
      myWing,
      isLobbyRef.current || isTourneyRef.current ? 'YOU' : undefined
    );

    particlesRef.current.draw(ctx);
  }, []);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:skyflap:${lobbyMatch.matchRound}`)
      : Math.random;

    birdRef.current = { y: H / 2 - 20, vy: -180 };
    oppBirdRef.current = {
      y: H / 2 - 12,
      vy: 0,
      alive: true,
      hasData: false,
      crashPopped: false,
    };
    aiBirdRef.current = {
      y: H / 2 - 12,
      vy: -165,
      alive: true,
      wobblePhase: 0,
      targetPipeId: -1,
      aimBias: 0,
      reactionTimer: 0,
      flapCooldown: 0,
      delayedTargetY: H / 2 - 20,
    };
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    scrollRef.current = 0;
    elapsedRef.current = 0;
    nextPipeIdRef.current = 0;
    prevGapYRef.current = H / 2 - 20;
    particlesRef.current.clear();
    pipesRef.current = [spawnPipe(W + 60), spawnPipe(W + 258)];
    setScore(0);
    setAiScore(0);
    setSpeedMult(1.0);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    haptics.tap();
    sound.playTap();
    setGameState('PLAYING');
    if (lobbyMatch) {
      reportLobbyLive({ x: BIRD_X, y: Math.round(H / 2 - 20), bx: 320, p: 1, s: 0, t: 0 }, true);
    }
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive, spawnPipe]);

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
      elapsedRef.current += dt;

      const b = birdRef.current;
      b.vy += 860 * dt;
      b.y += b.vy * dt;

      const dCfg = diffRef.current;
      const progressScore = isLobbyRef.current
        ? Math.floor(elapsedRef.current / 1.35)
        : scoreRef.current;
      const speedTier = 1 + Math.min(0.95, progressScore * 0.03);
      const speed = 140 * speedTier * dCfg.speedScale;
      const roundedMult = Math.round(speedTier * 10) / 10;
      setSpeedMult((prev) => (prev === roundedMult ? prev : roundedMult));
      scrollRef.current += speed * dt;

      if (b.y + BIRD_R >= H - GROUND_H) {
        b.y = H - GROUND_H - BIRD_R;
        finishGame();
        return;
      }
      if (b.y - BIRD_R < 0) {
        b.y = BIRD_R;
        b.vy = 0;
      }

      for (const p of pipesRef.current) {
        p.x -= speed * dt;
        if (p.moveAmp > 0) {
          p.gapY = p.baseGapY + Math.sin(elapsedRef.current * p.moveSpeed + p.movePhase) * p.moveAmp;
        }
      }

      // Smoothly interpolate live opponent bird position in Lobby Mode
      if (isLobbyRef.current) {
        const opp = oppBirdRef.current;
        if (opp.alive) {
          const targetY = oppLive ? oppLive.y : H / 2 - 12 + Math.sin(elapsedRef.current * 4) * 14;
          opp.y += (targetY - opp.y) * Math.min(1, dt * 14);
        } else {
          opp.y = Math.min(H - GROUND_H - BIRD_R, opp.y + 320 * dt);
          if (!opp.crashPopped) {
            opp.crashPopped = true;
            const oppColor = lobbyRoleRef.current === 'guest' ? '#60A5FA' : '#F87171';
            particlesRef.current.burst(RIVAL_BIRD_X, opp.y, oppColor, 12, 110, 70);
          }
        }
        reportLobbyLive({
          x: BIRD_X,
          y: Math.round(b.y),
          bx: Math.round(Math.max(-450, Math.min(450, b.vy)) + 500),
          p: 1,
          s: Math.min(100, scoreRef.current),
          t: scoreRef.current,
        });
      }

      // AI Rival Bird simulation ONLY in solo/AI tournament (never in lobby mode)
      const ai = aiBirdRef.current;
      if (isTourneyRef.current && !isLobbyRef.current) {
        ai.wobblePhase += dt * 3.2;
        ai.flapCooldown = Math.max(0, ai.flapCooldown - dt);
        if (ai.alive) {
          ai.vy += 860 * dt;
          ai.y += ai.vy * dt;

          const nextPipe = pipesRef.current.find((p) => p.x + PIPE_W >= RIVAL_BIRD_X - BIRD_R);
          if (nextPipe && nextPipe.id !== ai.targetPipeId) {
            ai.targetPipeId = nextPipe.id;
            ai.reactionTimer = (1 - dCfg.aiSmartness) * 0.26 + 0.045;
            const baseErr = (1 - dCfg.aiSmartness) * 28 + 6;
            let bias = (Math.random() * 2 - 1) * baseErr;
            const blunderChance = dCfg.aiMistakeChance * (nextPipe.moveAmp > 0 ? 0.85 : 0.6);
            if (Math.random() < blunderChance) {
              bias += (Math.random() < 0.5 ? -1 : 1) * (18 + (1 - dCfg.aiSmartness) * 24);
            }
            ai.aimBias = bias;
          }

          if (ai.reactionTimer > 0) {
            ai.reactionTimer = Math.max(0, ai.reactionTimer - dt);
          } else if (nextPipe) {
            const trackRate = Math.min(1, dt * (5.5 + dCfg.aiSmartness * 8.5));
            ai.delayedTargetY += (nextPipe.gapY + ai.aimBias - ai.delayedTargetY) * trackRate;
          } else {
            ai.delayedTargetY += (H / 2 - 20 - ai.delayedTargetY) * Math.min(1, dt * 6);
          }

          const weave = Math.sin(ai.wobblePhase) * ((1 - dCfg.aiSmartness) * 14 + 3);
          const desiredY = ai.delayedTargetY + weave;

          if (ai.y > desiredY + 11 && ai.vy > -25 && ai.flapCooldown <= 0) {
            ai.vy = -292;
            ai.flapCooldown = 0.14 + (1 - dCfg.aiSmartness) * 0.08;
          }
          if (ai.y - BIRD_R < 0) {
            ai.y = BIRD_R;
            ai.vy = 0;
          }
          if (ai.y + BIRD_R >= H - GROUND_H) {
            ai.y = H - GROUND_H - BIRD_R;
            ai.alive = false;
            particlesRef.current.popup(RIVAL_BIRD_X, ai.y - 16, 'AI OUT!', '#E9D5FF');
          }
        } else {
          ai.y = H - GROUND_H - BIRD_R;
        }
      }

      for (const p of pipesRef.current) {
        if (!p.passed && p.x + PIPE_W < BIRD_X) {
          p.passed = true;
          scoreRef.current += 1;
          setScore(scoreRef.current);
          particlesRef.current.burst(BIRD_X, b.y, '#FDE047', 10, 110, 80);
          particlesRef.current.popup(BIRD_X, b.y - 18, '+1', '#FFFFFF');
          haptics.score();
          sound.playScore();
        }

        const topH = p.gapY - p.gapH / 2;
        const botY = p.gapY + p.gapH / 2;

        if (BIRD_X + BIRD_R - 2 > p.x && BIRD_X - BIRD_R + 2 < p.x + PIPE_W) {
          if (b.y - BIRD_R + 2 < topH || b.y + BIRD_R - 2 > botY) {
            finishGame();
            return;
          }
        }

        if (isTourneyRef.current && !isLobbyRef.current && ai.alive) {
          if (!p.aiPassed && p.x + PIPE_W < RIVAL_BIRD_X) {
            p.aiPassed = true;
            aiScoreRef.current += 1;
            setAiScore(aiScoreRef.current);
            particlesRef.current.burst(RIVAL_BIRD_X, ai.y, '#C084FC', 8, 90, 70);
            particlesRef.current.popup(RIVAL_BIRD_X, ai.y - 18, 'AI +1', '#E9D5FF');
          }
          if (RIVAL_BIRD_X + BIRD_R - 2 > p.x && RIVAL_BIRD_X - BIRD_R + 2 < p.x + PIPE_W) {
            if (ai.y - BIRD_R + 2 < topH || ai.y + BIRD_R - 2 > botY) {
              ai.alive = false;
              particlesRef.current.burst(RIVAL_BIRD_X, ai.y, '#C084FC', 14, 120, 80);
              particlesRef.current.popup(RIVAL_BIRD_X, ai.y - 16, 'AI CRASH!', '#E9D5FF');
            }
          }
        }
      }

      pipesRef.current = pipesRef.current.filter((p) => p.x + PIPE_W > -20);
      const lastPipe = pipesRef.current[pipesRef.current.length - 1];
      const pipeSpacing = Math.max(144, 198 - Math.floor(progressScore * 1.8));
      if (!lastPipe || lastPipe.x < W - pipeSpacing) {
        pipesRef.current.push(spawnPipe(W + 30));
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, oppLive, reportLobbyLive, spawnPipe]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        flap();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flap, togglePause]);

  return (
    <GameLayout
      gameId="skyflap"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= oppScore : score >= 10}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3 text-center">
          <div>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Pipes</p>
            <p className="font-mono text-sm font-bold tabular-nums">{score}</p>
          </div>
          <div>
            <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">Speed</p>
            <p className="font-mono text-sm font-bold tabular-nums text-sky-400">
              {speedMult.toFixed(1)}×
            </p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              flap();
            }}
            className="block w-[306px] h-[378px] sm:w-[340px] sm:h-[420px] rounded-xl touch-none cursor-pointer"
          />
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            flap();
          }}
          className="w-full max-w-[340px] min-h-[54px] rounded-2xl bg-sky-500 hover:bg-sky-400 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base flex items-center justify-center gap-2 shadow-lg shadow-sky-500/25 cursor-pointer touch-none select-none"
        >
          <ArrowUp className="w-5 h-5 stroke-[2.5]" />
          Flap
        </button>
      </div>
    </GameLayout>
  );
}
