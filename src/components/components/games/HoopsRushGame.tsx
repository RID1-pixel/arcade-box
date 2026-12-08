import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleDot } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { ParticleSystem } from '../../utils/particles';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

const W = 340;
const H = 380;
const ROUND_SECONDS = 45;

export function HoopsRushGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffRef = useRef(
    getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty)
  );
  diffRef.current = getDifficultyConfig(
    lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty
  );
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const lastOppMakesRef = useRef(0);
  const elapsedRef = useRef(0);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [makes, setMakes] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const meterRef = useRef(0.5);
  const meterDirRef = useRef(1);
  const hoopXRef = useRef(W / 2);
  const hoopDirRef = useRef(1);
  const netSwayRef = useRef(0);
  const ballRef = useRef({
    x: W / 2,
    y: H - 52,
    flying: false,
    t: 0,
    targetX: W / 2,
    targetY: 112,
    made: false,
    resolved: false,
    scale: 1,
  });
  const aiBallRef = useRef({
    x: W - 52,
    y: H - 52,
    flying: false,
    t: 0,
    targetX: W / 2,
    targetY: 112,
    made: false,
    resolved: false,
    scale: 0.9,
    streak: 0,
    cooldown: 1.15,
  });
  const particlesRef = useRef(new ParticleSystem());

  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const makesRef = useRef(0);
  const streakRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: Math.round(ballRef.current.x),
          y: Math.round(ballRef.current.y),
          bx: 0,
          s: makesRef.current,
          p: 0,
          t: scoreRef.current,
        },
        true
      );
    }
    const won = makesRef.current >= 8;
    sound.playWhistle();
    if (won) {
      haptics.win();
      sound.playCrowdCheer('win');
    } else {
      haptics.error();
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'basketball',
      score: scoreRef.current,
      won,
      durationSeconds: ROUND_SECONDS,
    });
    setRewardSummary(summary);
  }, [recordGameSession, reportLobbyLive]);

  const shoot = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const b = ballRef.current;
    if (b.flying) return;

    const val = meterRef.current;
    const diff = diffRef.current;
    const sweetHalf = diff.level === 'easy' ? 0.16 : diff.level === 'terrible' ? 0.11 : diff.level === 'difficult' ? 0.125 : 0.14;
    const distFromCenter = Math.abs(val - 0.5);
    const made = distFromCenter <= sweetHalf;
    const swish = distFromCenter <= 0.06;

    b.flying = true;
    b.t = 0;
    b.resolved = false;
    b.made = made;
    b.targetX = hoopXRef.current + (val - 0.5) * 95;
    b.targetY = made ? 114 : val < 0.5 ? 128 : 94;
    if (swish) b.targetX = hoopXRef.current;

    particlesRef.current.burst(b.x, b.y, '#F97316', 8, 90, 0);
    haptics.tap();
    sound.playJump();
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

    // Deep Indoor Arena Backdrop & Overhead Spotlights
    const bg = ctx.createLinearGradient(0, 0, 0, H - 96);
    bg.addColorStop(0, '#070B1E');
    bg.addColorStop(0.55, '#171C44');
    bg.addColorStop(1, '#261D4B');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Arena floodlight cones from ceiling rafters
    for (const lx of [58, W / 2, W - 58]) {
      const cone = ctx.createRadialGradient(lx, 8, 2, lx, 140, 150);
      cone.addColorStop(0, 'rgba(254, 249, 195, 0.16)');
      cone.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(lx - 14, 0);
      ctx.lineTo(lx + 14, 0);
      ctx.lineTo(lx + 92, H - 96);
      ctx.lineTo(lx - 92, H - 96);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(lx - 8, 3, 16, 4);
    }

    // Tiered Stadium Crowd Silhouettes & Baseline Wall Padding
    for (let row = 0; row < 3; row++) {
      const baseY = 178 + row * 20;
      ctx.fillStyle = row % 2 === 0 ? 'rgba(15, 23, 42, 0.65)' : 'rgba(30, 41, 59, 0.65)';
      ctx.fillRect(0, baseY, W, 22);
      for (let sx = 8 + (row % 2) * 7; sx < W; sx += 15) {
        ctx.fillStyle = row === 2 ? 'rgba(99, 102, 241, 0.25)' : 'rgba(148, 163, 184, 0.18)';
        ctx.beginPath();
        ctx.arc(sx, baseY + 8, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(sx - 5.5, baseY + 12, 11, 10, 3);
        ctx.fill();
      }
    }
    // Baseline padded court wall
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, H - 108, W, 14);
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, H - 108, W, 3);

    // Glossy Maple Hardwood Floor with alternating planks & court lines
    const floorTop = H - 94;
    const floorGrad = ctx.createLinearGradient(0, floorTop, 0, H);
    floorGrad.addColorStop(0, '#D97706');
    floorGrad.addColorStop(0.45, '#B45309');
    floorGrad.addColorStop(1, '#78350F');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorTop, W, 94);

    // Subtle maple plank strips
    for (let py = floorTop; py < H; py += 12) {
      ctx.fillStyle = ((py - floorTop) / 12) % 2 === 0 ? 'rgba(254, 243, 199, 0.08)' : 'rgba(69, 26, 3, 0.12)';
      ctx.fillRect(0, py, W, 6);
    }

    // Painted Key Lane & Three-Point Arc
    ctx.fillStyle = 'rgba(30, 58, 138, 0.55)';
    ctx.beginPath();
    ctx.moveTo(W / 2 - 42, floorTop);
    ctx.lineTo(W / 2 + 42, floorTop);
    ctx.lineTo(W / 2 + 62, H);
    ctx.lineTo(W / 2 - 62, H);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(254, 243, 199, 0.78)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, floorTop);
    ctx.lineTo(W, floorTop);
    ctx.moveTo(W / 2 - 42, floorTop);
    ctx.lineTo(W / 2 - 62, H);
    ctx.moveTo(W / 2 + 42, floorTop);
    ctx.lineTo(W / 2 + 62, H);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(W / 2, floorTop + 14, 134, 46, 0, 0, Math.PI);
    ctx.stroke();

    const hx = hoopXRef.current;

    // Stanchion Arm & Shot Clock Mount behind backboard
    ctx.fillStyle = '#334155';
    ctx.fillRect(hx - 6, 18, 12, 42);
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(hx - 20, 28, 40, 18, 4);
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(String(Math.max(0, timeLeftRef.current)).padStart(2, '0'), hx, 41);

    // Tempered Glass Backboard with sheen & shooter's square
    ctx.save();
    ctx.fillStyle = 'rgba(226, 232, 240, 0.26)';
    ctx.beginPath();
    ctx.roundRect(hx - 52, 50, 104, 68, 6);
    ctx.fill();
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Diagonal glass glare lines
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(hx - 50, 52, 100, 64, 5);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(hx - 48, 52);
    ctx.lineTo(hx - 22, 52);
    ctx.lineTo(hx - 52, 106);
    ctx.lineTo(hx - 52, 76);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Shooter's target box & bottom safety pad
    ctx.strokeStyle = '#EF4444';
    ctx.lineWidth = 2.8;
    ctx.strokeRect(hx - 20, 74, 40, 30);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(hx - 52, 113, 104, 6);
    ctx.restore();

    // Back portion of 3D Rim
    ctx.strokeStyle = '#C2410C';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(hx, 110, 24, 5.5, 0, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Crisscross Diamond Net Mesh with dynamic swish sway
    const sway = netSwayRef.current > 0 ? Math.sin(netSwayRef.current * 24) * 6 : 0;
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.lineWidth = 1.6;
    const topPts = [-21, -11, 0, 11, 21];
    const botPts = [-13, -6, 0, 6, 13];
    ctx.beginPath();
    for (let i = 0; i < topPts.length; i++) {
      ctx.moveTo(hx + topPts[i], 112);
      ctx.lineTo(hx + botPts[i] + sway, 147);
    }
    // Cross-weave diamond threads
    for (let r = 0; r < 3; r++) {
      const f = (r + 1) / 3.5;
      const y1 = 112 + f * 35;
      const half1 = 21 - f * 8;
      const sx1 = sway * f;
      ctx.moveTo(hx - half1 + sx1, y1);
      ctx.lineTo(hx + half1 + sx1, y1);
    }
    ctx.stroke();

    // Front 3D Breakaway Rim
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(hx, 110, 24, 5.5, 0, 0, Math.PI);
    ctx.stroke();

    // Timing Meter
    const mx = 40;
    const mw = W - 80;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.beginPath();
    ctx.roundRect(mx, H - 25, mw, 15, 7.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Green & gold sweet zone
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.roundRect(mx + mw * 0.36, H - 24, mw * 0.28, 13, 4);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.roundRect(mx + mw * 0.44, H - 24, mw * 0.12, 13, 3);
    ctx.fill();

    // Moving cursor notch
    const curX = mx + meterRef.current * mw;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(curX - 4, H - 29, 8, 23, 3);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1;
    ctx.stroke();

    particlesRef.current.draw(ctx);

    const drawBasketball = (
      bx: number,
      by: number,
      rad: number,
      palette: 'orange' | 'fire' | 'purple' | 'blue' | 'red',
      label?: string
    ) => {
      // Court shadow under ball
      if (by > H - 105) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
        ctx.beginPath();
        ctx.ellipse(bx, by + rad * 0.88, rad * 0.82, rad * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      if (palette === 'fire') {
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 14;
      } else if (palette === 'blue') {
        ctx.shadowColor = '#38BDF8';
        ctx.shadowBlur = 12;
      } else if (palette === 'red') {
        ctx.shadowColor = '#FB7185';
        ctx.shadowBlur = 12;
      }
      const grad = ctx.createRadialGradient(bx - rad * 0.32, by - rad * 0.32, rad * 0.14, bx, by, rad);
      if (palette === 'fire') {
        grad.addColorStop(0, '#FEF08A');
        grad.addColorStop(0.55, '#FACC15');
        grad.addColorStop(1, '#EA580C');
      } else if (palette === 'purple') {
        grad.addColorStop(0, '#E9D5FF');
        grad.addColorStop(0.55, '#A855F7');
        grad.addColorStop(1, '#581C87');
      } else if (palette === 'blue') {
        grad.addColorStop(0, '#BAE6FD');
        grad.addColorStop(0.55, '#38BDF8');
        grad.addColorStop(1, '#1D4ED8');
      } else if (palette === 'red') {
        grad.addColorStop(0, '#FECDD3');
        grad.addColorStop(0.55, '#FB7185');
        grad.addColorStop(1, '#BE123C');
      } else {
        grad.addColorStop(0, '#FDBA74');
        grad.addColorStop(0.55, '#F97316');
        grad.addColorStop(1, '#9A3412');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();

      // Clipped leather rib seams
      ctx.beginPath();
      ctx.arc(bx, by, rad - 0.5, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = palette === 'purple' ? '#3B0764' : palette === 'blue' ? '#1E3A8A' : palette === 'red' ? '#881337' : '#431407';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - rad, by);
      ctx.lineTo(bx + rad, by);
      ctx.moveTo(bx, by - rad);
      ctx.lineTo(bx, by + rad);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx - rad * 0.72, by, rad * 0.72, -0.95, 0.95);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx + rad * 0.72, by, rad * 0.72, Math.PI - 0.95, Math.PI + 0.95);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle =
        palette === 'purple'
          ? '#F3E8FF'
          : palette === 'fire'
            ? '#FEF08A'
            : palette === 'blue'
              ? '#7DD3FC'
              : palette === 'red'
                ? '#FDA4AF'
                : '#431407';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.stroke();

      if (label) {
        ctx.fillStyle =
          palette === 'blue' ? '#7DD3FC' : palette === 'red' ? '#FDA4AF' : '#E9D5FF';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, bx, by - rad - 5);
      }
    };

    // Same-court Lobby Rival Ball (Blue Host vs Red Guest)
    const oppLive = oppLiveRef.current;
    if (isLobbyRef.current && oppLive) {
      const oppPalette = lobbyRoleRef.current === 'guest' ? 'blue' : 'red';
      const oppX = oppLive.bx === 1 ? oppLive.x : W - 52;
      const oppY = oppLive.bx === 1 ? oppLive.y : H - 52;
      const oppScale = oppLive.bx === 1 ? Math.max(0.65, 0.9 - ((H - 52 - oppY) / 300) * 0.25) : 0.92;
      drawBasketball(
        oppX,
        oppY,
        16 * oppScale,
        oppPalette,
        oppNameRef.current.slice(0, 6).toUpperCase()
      );
    }

    // Same-court AI Shooter Ball (Tournament Mode only)
    if (isTourneyRef.current && !isLobbyRef.current) {
      const ab = aiBallRef.current;
      drawBasketball(ab.x, ab.y, 15 * ab.scale, 'purple', 'AI');
    }

    // Player Basketball
    const b = ballRef.current;
    drawBasketball(
      b.x,
      b.y,
      17 * b.scale,
      streakRef.current >= 3 ? 'fire' : isLobbyRef.current ? (lobbyRoleRef.current === 'guest' ? 'red' : 'blue') : 'orange',
      isLobbyRef.current ? 'YOU' : undefined
    );
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  const startGame = useCallback(() => {
    meterRef.current = 0.25;
    meterDirRef.current = 1;
    hoopXRef.current = W / 2;
    elapsedRef.current = 0;
    lastOppMakesRef.current = 0;
    const isDual = isTourneyRef.current || isLobbyRef.current;
    ballRef.current = {
      x: isDual ? W * 0.42 : W / 2,
      y: H - 52,
      flying: false,
      t: 0,
      targetX: W / 2,
      targetY: 112,
      made: false,
      resolved: false,
      scale: 1,
    };
    aiBallRef.current = {
      x: W - 52,
      y: H - 52,
      flying: false,
      t: 0,
      targetX: W / 2,
      targetY: 112,
      made: false,
      resolved: false,
      scale: 0.9,
      streak: 0,
      cooldown: 1.0,
    };
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    makesRef.current = 0;
    streakRef.current = 0;
    timeLeftRef.current = ROUND_SECONDS;
    particlesRef.current.clear();
    setScore(0);
    setAiScore(0);
    setMakes(0);
    setStreak(0);
    setTimeLeft(ROUND_SECONDS);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    if (lobbyMatch) {
      reportLobbyLive({ x: Math.round(W * 0.42), y: H - 52, bx: 0, s: 0, p: 0, t: 0 }, true);
    }
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const t = window.setInterval(() => {
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) finishGame();
    }, 1000);
    return () => window.clearInterval(t);
  }, [finishGame, gameState]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      if (netSwayRef.current > 0) netSwayRef.current = Math.max(0, netSwayRef.current - dt);
      elapsedRef.current += dt;

      const diff = diffRef.current;
      const moveAtMakes = diff.level === 'easy' ? 6 : diff.level === 'terrible' ? 2 : diff.level === 'difficult' ? 3 : 4;
      // Moving hoop (deterministic clock-synced in lobby mode so both shoot at identical hoop!)
      if (isLobbyRef.current) {
        if (elapsedRef.current >= 10) {
          hoopXRef.current = W / 2 + Math.sin((elapsedRef.current - 10) * 1.15 * diff.speedScale) * (W / 2 - 70);
        }
      } else if (makesRef.current >= moveAtMakes) {
        const hoopSpd = Math.min(135, (45 + makesRef.current * 8) * diff.speedScale);
        hoopXRef.current += hoopDirRef.current * hoopSpd * dt;
        if (hoopXRef.current > W - 66) {
          hoopXRef.current = W - 66;
          hoopDirRef.current = -1;
        } else if (hoopXRef.current < 66) {
          hoopXRef.current = 66;
          hoopDirRef.current = 1;
        }
      }

      const b = ballRef.current;
      const homeBallX = isTourneyRef.current || isLobbyRef.current ? W * 0.42 : W / 2;
      if (!b.flying) {
        const spd = (1.25 + Math.min(1.1, makesRef.current * 0.08)) * diff.speedScale;
        meterRef.current += meterDirRef.current * spd * dt;
        if (meterRef.current >= 1) {
          meterRef.current = 1;
          meterDirRef.current = -1;
        } else if (meterRef.current <= 0) {
          meterRef.current = 0;
          meterDirRef.current = 1;
        }
      } else {
        b.t = Math.min(1, b.t + dt * 1.9);
        const startX = homeBallX;
        const startY = H - 52;
        b.x = startX + (b.targetX - startX) * b.t;
        b.y = startY + (b.targetY - startY) * b.t - Math.sin(b.t * Math.PI) * 125;
        b.scale = 1 - b.t * 0.35;
        particlesRef.current.trail(
          b.x,
          b.y,
          streakRef.current >= 3 ? '#FACC15' : '#FB923C',
          3
        );

        if (b.t >= 1 && !b.resolved) {
          b.resolved = true;
          b.flying = false;
          if (b.made) {
            makesRef.current += 1;
            streakRef.current += 1;
            const mult = streakRef.current >= 4 ? 3 : streakRef.current >= 2 ? 2 : 1;
            const pts = 20 * mult;
            scoreRef.current += pts;
            netSwayRef.current = 0.5;
            setMakes(makesRef.current);
            setStreak(streakRef.current);
            setScore(scoreRef.current);
            particlesRef.current.confetti(hoopXRef.current, 118, 20);
            particlesRef.current.popup(
              hoopXRef.current,
              96,
              mult > 1 ? `${mult}× SWISH! +${pts}` : `+${pts}`,
              '#FDE047'
            );
            sound.playSwish();
            if (mult >= 2) {
              haptics.win();
              sound.playCrowdCheer('goal');
            } else {
              haptics.score();
            }
          } else {
            streakRef.current = 0;
            setStreak(0);
            particlesRef.current.burst(b.x, b.y, '#94A3B8', 8, 90, 120);
            haptics.tick();
            sound.playRim();
          }
          b.x = homeBallX;
          b.y = H - 52;
          b.scale = 1;
          if (isLobbyRef.current) {
            reportLobbyLive(
              {
                x: Math.round(b.x),
                y: Math.round(b.y),
                bx: 0,
                s: makesRef.current,
                p: streakRef.current,
                t: scoreRef.current,
              },
              true
            );
          }
        }
      }

      if (isLobbyRef.current) {
        if (b.flying) {
          reportLobbyLive({
            x: Math.round(W - b.x),
            y: Math.round(b.y),
            bx: 1,
            s: makesRef.current,
            p: streakRef.current,
            t: scoreRef.current,
          });
        }
        const ol = oppLiveRef.current;
        if (ol && (ol.s ?? 0) > lastOppMakesRef.current) {
          lastOppMakesRef.current = ol.s ?? 0;
          netSwayRef.current = 0.45;
          const oppPopCol = lobbyRoleRef.current === 'guest' ? '#7DD3FC' : '#FDA4AF';
          particlesRef.current.burst(hoopXRef.current, 116, oppPopCol, 10, 110, 0);
          particlesRef.current.popup(
            hoopXRef.current,
            82,
            `${oppNameRef.current.slice(0, 6)} SCORE!`,
            oppPopCol
          );
        }
      }

      // Same-court AI Shooter arc & scoring (Tournament Mode only)
      if (isTourneyRef.current && !isLobbyRef.current) {
        const ab = aiBallRef.current;
        const smart = diffRef.current.aiSmartness;
        if (!ab.flying) {
          ab.cooldown -= dt;
          if (ab.cooldown <= 0) {
            const made = Math.random() < 0.44 + smart * 0.42;
            ab.flying = true;
            ab.t = 0;
            ab.resolved = false;
            ab.made = made;
            ab.targetX = made ? hoopXRef.current : hoopXRef.current + (Math.random() < 0.5 ? -34 : 34);
            ab.targetY = made ? 114 : 102;
            particlesRef.current.burst(ab.x, ab.y, '#C084FC', 6, 80, 0);
          }
        } else {
          ab.t = Math.min(1, ab.t + dt * 1.85);
          const startX = W - 52;
          const startY = H - 52;
          ab.x = startX + (ab.targetX - startX) * ab.t;
          ab.y = startY + (ab.targetY - startY) * ab.t - Math.sin(ab.t * Math.PI) * 125;
          ab.scale = 0.9 - ab.t * 0.3;
          particlesRef.current.trail(ab.x, ab.y, '#C084FC', 2.5);

          if (ab.t >= 1 && !ab.resolved) {
            ab.resolved = true;
            ab.flying = false;
            ab.cooldown = 1.65 - smart * 0.65;
            if (ab.made) {
              ab.streak += 1;
              const mult = ab.streak >= 4 ? 3 : ab.streak >= 2 ? 2 : 1;
              const pts = 20 * mult;
              aiScoreRef.current += pts;
              setAiScore(aiScoreRef.current);
              netSwayRef.current = 0.45;
              particlesRef.current.burst(hoopXRef.current, 116, '#C084FC', 12, 130, 0);
              particlesRef.current.popup(hoopXRef.current, 82, `AI +${pts}`, '#E9D5FF');
            } else {
              ab.streak = 0;
              particlesRef.current.burst(ab.x, ab.y, '#94A3B8', 6, 80, 100);
            }
            ab.x = W - 52;
            ab.y = H - 52;
            ab.scale = 0.9;
          }
        }
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, gameState, reportLobbyLive]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current === 'PLAYING' && (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        shoot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shoot, togglePause]);

  return (
    <GameLayout
      gameId="basketball"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : makes >= 8}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Makes</p>
            <p className="font-mono text-base font-bold tabular-nums text-orange-500">
              {makes} {streak >= 2 ? `(${streak}🔥)` : ''}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p className="font-mono text-base font-bold tabular-nums">{timeLeft}s</p>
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
              shoot();
            }}
            className="block w-[306px] h-[342px] sm:w-[340px] sm:h-[380px] rounded-xl touch-none cursor-pointer"
          />
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            shoot();
          }}
          className="w-full max-w-[340px] min-h-[54px] rounded-2xl bg-orange-600 hover:bg-orange-500 active:scale-[0.98] text-white font-display font-extrabold text-base flex items-center justify-center gap-2 shadow-lg shadow-orange-600/25 cursor-pointer touch-none select-none"
        >
          <CircleDot className="w-5 h-5" />
          Shoot
        </button>
      </div>
    </GameLayout>
  );
}
