import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { ParticleSystem } from '../../utils/particles';
import { HoldButton } from '../../utils/multiTouch';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { ControlModeToggle, JoystickVector, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 400;
const RACKET_W = 68;
const RACKET_H = 12;
const WIN_POINTS = 7;

export function TennisAceGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [playerPts, setPlayerPts] = useState(0);
  const [aiPts, setAiPts] = useState(0);
  const [rally, setRally] = useState(0);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerXRef = useRef(W / 2 - RACKET_W / 2);
  const aiXRef = useRef(W / 2 - RACKET_W / 2);
  const ballRef = useRef({ x: W / 2, y: H - 65, vx: 145, vy: -245, smash: false });
  const smashCooldownRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const keysRef = useRef({ left: false, right: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const guestTargetBallRef = useRef({ x: W / 2, y: H / 2 });
  const guestTargetOppXRef = useRef(W / 2 - RACKET_W / 2);
  const oppSmashFlagRef = useRef(false);

  const playerPtsRef = useRef(0);
  const aiPtsRef = useRef(0);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const rallyRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const oppLive = lobbyMatch?.opponentLive ?? null;
  const oppFinished = lobbyMatch?.opponentFinished ?? false;

  const serveBall = useCallback((towardAi: boolean) => {
    ballRef.current = {
      x: W / 2,
      y: H / 2,
      vx: (Math.random() > 0.5 ? 1 : -1) * (120 + Math.random() * 50),
      vy: towardAi ? -245 : 235,
      smash: false,
    };
    rallyRef.current = 0;
    setRally(0);
  }, []);

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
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
        gameId: 'tennisace',
        score: scoreRef.current,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const triggerSmash = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || smashCooldownRef.current > 0) return;
    smashCooldownRef.current = 0.45;
    if (isLobbyRef.current && lobbyRoleRef.current === 'guest') {
      reportLobbyLive({ x: Math.round(playerXRef.current), y: 1, t: scoreRef.current }, true);
      haptics.impact();
      sound.playTap();
      return;
    }
    const b = ballRef.current;
    const px = playerXRef.current;
    if (b.vy > 0 && b.y >= H - 85 && b.y <= H - 15 && b.x >= px - 16 && b.x <= px + RACKET_W + 16) {
      const hitOffset = (b.x - (px + RACKET_W / 2)) / (RACKET_W / 2);
      b.vx = hitOffset * 280;
      b.vy = -395;
      b.smash = true;
      rallyRef.current += 1;
      scoreRef.current += 25;
      setRally(rallyRef.current);
      setScore(scoreRef.current);
      particlesRef.current.burst(b.x, b.y, '#BEF264', 14, 170, 0);
      particlesRef.current.popup(b.x, b.y - 16, 'SMASH!', '#FACC15');
      haptics.impact();
      sound.playBreak();
    } else {
      haptics.tap();
      sound.playTap();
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

    // Grand Slam stadium apron & corner floodlight atmosphere
    const apronBg = ctx.createLinearGradient(0, 0, 0, H);
    apronBg.addColorStop(0, '#061529');
    apronBg.addColorStop(0.5, '#0F294A');
    apronBg.addColorStop(1, '#061529');
    ctx.fillStyle = apronBg;
    ctx.fillRect(0, 0, W, H);

    // Subtle Emerald Outer Court Surround
    ctx.fillStyle = '#0D5C4B';
    ctx.beginPath();
    ctx.roundRect(12, 10, W - 24, H - 20, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Stadium floodlight cones from corners
    for (const [lx, ly, tx, ty] of [
      [14, 14, W * 0.45, H * 0.42],
      [W - 14, 14, W * 0.55, H * 0.42],
      [14, H - 14, W * 0.45, H * 0.58],
      [W - 14, H - 14, W * 0.55, H * 0.58],
    ]) {
      const beam = ctx.createRadialGradient(lx, ly, 2, tx, ty, 175);
      beam.addColorStop(0, 'rgba(224, 242, 254, 0.14)');
      beam.addColorStop(1, 'rgba(224, 242, 254, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Blue hard-court surface with subtle texture sheen
    const courtGrad = ctx.createLinearGradient(0, 20, 0, H - 20);
    courtGrad.addColorStop(0, '#1E40AF');
    courtGrad.addColorStop(0.5, '#2563EB');
    courtGrad.addColorStop(1, '#1E40AF');
    ctx.fillStyle = courtGrad;
    ctx.fillRect(26, 20, W - 52, H - 40);

    // Subtle horizontal hard-court light sheen around net & baselines
    const sheen = ctx.createRadialGradient(W / 2, H / 2, 18, W / 2, H / 2, 180);
    sheen.addColorStop(0, 'rgba(147, 197, 253, 0.16)');
    sheen.addColorStop(1, 'rgba(30, 64, 175, 0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(26, 20, W - 52, H - 40);

    // Crisp court lines (Doubles outer, singles tramlines, service boxes, center ticks)
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = 2;
    ctx.strokeRect(26, 20, W - 52, H - 40);
    ctx.strokeRect(48, 20, W - 96, H - 40);
    ctx.beginPath();
    ctx.moveTo(48, 112);
    ctx.lineTo(W - 48, 112);
    ctx.moveTo(48, H - 112);
    ctx.lineTo(W - 48, H - 112);
    ctx.moveTo(W / 2, 112);
    ctx.lineTo(W / 2, H - 112);
    // Baseline center mark ticks
    ctx.moveTo(W / 2, 20);
    ctx.lineTo(W / 2, 28);
    ctx.moveTo(W / 2, H - 20);
    ctx.lineTo(W / 2, H - 28);
    ctx.stroke();

    // Umpire chair accent on right apron
    ctx.fillStyle = '#334155';
    ctx.fillRect(W - 11, H / 2 - 14, 7, 28);
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(W - 10, H / 2 - 9, 5, 10);

    // Net Shadow & Net Assembly with posts + woven mesh
    ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
    ctx.fillRect(18, H / 2 + 2, W - 36, 7);

    // Net Mesh body
    ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
    ctx.fillRect(18, H / 2 - 4, W - 36, 8);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.38)';
    ctx.lineWidth = 1;
    for (let nx = 22; nx < W - 20; nx += 7) {
      ctx.beginPath();
      ctx.moveTo(nx, H / 2 - 4);
      ctx.lineTo(nx, H / 2 + 4);
      ctx.stroke();
    }
    // White net top tape
    ctx.strokeStyle = '#F8FAFC';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(16, H / 2 - 1);
    ctx.lineTo(W - 16, H / 2 - 1);
    ctx.stroke();
    // Net Posts
    for (const px of [14, W - 14]) {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(px, H / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.arc(px, H / 2, 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    const drawRacket = (rx: number, ry: number, color: string, accent: string, isTop: boolean, glowing: boolean) => {
      const cx = rx + RACKET_W / 2;
      const cy = ry + RACKET_H / 2;
      ctx.save();
      if (glowing) {
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 12;
      }
      // Drop shadow on court
      ctx.fillStyle = 'rgba(2, 6, 23, 0.32)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + (isTop ? -2 : 4), RACKET_W * 0.48, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Grip handle & throat pointing away from net
      const dir = isTop ? -1 : 1;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy + dir * 7);
      ctx.lineTo(cx, cy + dir * 18);
      ctx.stroke();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy + dir * 11);
      ctx.lineTo(cx, cy + dir * 17);
      ctx.stroke();

      // Racket String Bed (clipped inside oval frame)
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, RACKET_W * 0.48, 8.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.14)';
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = 'rgba(241, 245, 249, 0.42)';
      ctx.lineWidth = 0.85;
      for (let sx = cx - RACKET_W * 0.42; sx <= cx + RACKET_W * 0.42; sx += 5.5) {
        ctx.beginPath();
        ctx.moveTo(sx, cy - 9);
        ctx.lineTo(sx, cy + 9);
        ctx.stroke();
      }
      for (let sy = cy - 5; sy <= cy + 5; sy += 3.5) {
        ctx.beginPath();
        ctx.moveTo(cx - RACKET_W * 0.48, sy);
        ctx.lineTo(cx + RACKET_W * 0.48, sy);
        ctx.stroke();
      }
      ctx.restore();

      // Outer Frame Rim
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, RACKET_W * 0.48, 8.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    };

    // Top Racket (Opponent in Lobby, AI in Solo/Tourney)
    const amRed = isLobbyRef.current && lobbyRoleRef.current === 'guest';
    drawRacket(
      aiXRef.current,
      24,
      amRed ? '#0284C7' : '#E11D48',
      amRed ? '#BAE6FD' : '#FECDD3',
      true,
      false
    );

    // Bottom Player Racket
    const smashGlow = smashCooldownRef.current > 0.25;
    drawRacket(
      playerXRef.current,
      H - 36,
      smashGlow ? '#EAB308' : amRed ? '#E11D48' : '#0284C7',
      smashGlow ? '#FEF9C3' : amRed ? '#FECDD3' : '#BAE6FD',
      false,
      smashGlow
    );

    particlesRef.current.draw(ctx);

    // Textured Tennis Ball + Ground Shadow + Seam Curves
    const b = ballRef.current;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.34)';
    ctx.beginPath();
    ctx.ellipse(b.x + 2, b.y + 7, 7, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    if (b.smash) {
      ctx.shadowColor = '#FACC15';
      ctx.shadowBlur = 12;
    }
    const ballGrad = ctx.createRadialGradient(b.x - 2.5, b.y - 2.5, 1.5, b.x, b.y, 8.5);
    if (b.smash) {
      ballGrad.addColorStop(0, '#FEF9C3');
      ballGrad.addColorStop(0.55, '#FACC15');
      ballGrad.addColorStop(1, '#CA8A04');
    } else {
      ballGrad.addColorStop(0, '#ECFCCB');
      ballGrad.addColorStop(0.55, '#BEF264');
      ballGrad.addColorStop(1, '#65A30D');
    }
    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
    ctx.fill();

    // Classic curved white seam lines clipped to ball
    ctx.beginPath();
    ctx.arc(b.x, b.y, 7.6, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(b.x - 6.5, b.y, 6, -0.8, 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(b.x + 6.5, b.y, 6, Math.PI - 0.8, Math.PI + 0.8);
    ctx.stroke();
    ctx.restore();
  }, []);

  useEffect(() => {
    draw();
  }, [draw]);

  const startGame = useCallback(() => {
    playerXRef.current = W / 2 - RACKET_W / 2;
    aiXRef.current = W / 2 - RACKET_W / 2;
    playerPtsRef.current = 0;
    aiPtsRef.current = 0;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    rallyRef.current = 0;
    particlesRef.current.clear();
    serveBall(true);
    setPlayerPts(0);
    setAiPts(0);
    setScore(0);
    setAiScore(0);
    setRally(0);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    guestTargetBallRef.current = { x: W / 2, y: H / 2 };
    guestTargetOppXRef.current = W / 2 - RACKET_W / 2;
    oppSmashFlagRef.current = false;
    sound.playWhistle();
    setGameState('PLAYING');
    if (lobbyMatch) {
      reportLobbyLive(
        {
          x: Math.round(W / 2 - RACKET_W / 2),
          y: 0,
          bx: Math.round(W / 2),
          by: Math.round(H / 2),
          x2: 0,
          y2: 0,
          p: 0,
          s: 0,
          t: 0,
        },
        true
      );
    }
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive, serveBall]);

  useEffect(() => {
    if (!lobbyMatch || stateRef.current !== 'PLAYING') return;
    if (lobbyMatch.role === 'host' && oppLive) {
      oppSmashFlagRef.current = (oppLive.y ?? 0) === 1;
      if (oppFinished && playerPtsRef.current < WIN_POINTS && aiPtsRef.current < WIN_POINTS) {
        finishGame(playerPtsRef.current >= aiPtsRef.current);
      }
    } else if (lobbyMatch.role === 'guest' && oppLive) {
      guestTargetOppXRef.current = Math.max(16, Math.min(W - RACKET_W - 16, W - oppLive.x - RACKET_W));
      if (oppLive.bx !== undefined && oppLive.by !== undefined) {
        guestTargetBallRef.current = { x: W - oppLive.bx, y: H - oppLive.by };
      }
      ballRef.current.smash = oppLive.s === 1;
      const myPts = Math.max(0, Math.round(oppLive.y2 ?? 0));
      const hostPts = Math.max(0, Math.round(oppLive.x2 ?? 0));
      if (myPts !== playerPtsRef.current) {
        playerPtsRef.current = myPts;
        setPlayerPts(myPts);
        scoreRef.current = myPts * 60 + (myPts >= WIN_POINTS ? 120 : 0);
        setScore(scoreRef.current);
        particlesRef.current.confetti(W / 2, 30, 18);
        particlesRef.current.popup(W / 2, H / 2, 'POINT! +60', '#BEF264');
        haptics.score();
        sound.playCrowdCheer('goal');
      }
      if (hostPts !== aiPtsRef.current) {
        aiPtsRef.current = hostPts;
        setAiPts(hostPts);
        particlesRef.current.popup(W / 2, H / 2, 'HOST POINT', '#93C5FD');
        haptics.error();
        sound.playError();
      }
      if (oppLive.p === 1 || myPts >= WIN_POINTS || hostPts >= WIN_POINTS) {
        scoreRef.current = myPts * 60 + (myPts >= WIN_POINTS ? 120 : 0);
        setScore(scoreRef.current);
        finishGame(myPts >= hostPts);
      }
    }
  }, [finishGame, lobbyMatch, oppFinished, oppLive]);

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

      if (smashCooldownRef.current > 0) smashCooldownRef.current = Math.max(0, smashCooldownRef.current - dt);

      const dCfg = diffRef.current;
      const moveSpd = 340;
      if (Math.abs(joyVecRef.current.x) > 0.08) {
        playerXRef.current = Math.max(
          16,
          Math.min(W - RACKET_W - 16, playerXRef.current + joyVecRef.current.x * moveSpd * dt)
        );
      }
      if (keysRef.current.left) playerXRef.current = Math.max(16, playerXRef.current - moveSpd * dt);
      if (keysRef.current.right) playerXRef.current = Math.min(W - RACKET_W - 16, playerXRef.current + moveSpd * dt);

      const b = ballRef.current;

      if (isLobbyRef.current && lobbyRoleRef.current === 'guest') {
        // Challenger smoothly tracks Host's mirrored racket & ball
        const lerpF = Math.min(1, dt * 18);
        aiXRef.current += (guestTargetOppXRef.current - aiXRef.current) * lerpF;
        const bt = guestTargetBallRef.current;
        if (Math.hypot(bt.x - b.x, bt.y - b.y) > 120) {
          b.x = bt.x;
          b.y = bt.y;
        } else {
          b.x += (bt.x - b.x) * Math.min(1, dt * 22);
          b.y += (bt.y - b.y) * Math.min(1, dt * 22);
        }
        particlesRef.current.trail(b.x, b.y, b.smash ? '#FACC15' : '#BEF264', b.smash ? 3.2 : 2);
        reportLobbyLive({
          x: Math.round(playerXRef.current),
          y: smashCooldownRef.current > 0.25 ? 1 : 0,
          t: scoreRef.current,
        });
      } else {
        if (isLobbyRef.current && lobbyRoleRef.current === 'host') {
          // Host reads mirrored Challenger Red racket at top (zero AI bot!)
          const targetOppX = oppLive
            ? Math.max(16, Math.min(W - RACKET_W - 16, W - oppLive.x - RACKET_W))
            : aiXRef.current;
          aiXRef.current += (targetOppX - aiXRef.current) * Math.min(1, dt * 18);
        } else {
          // Balanced AI tracking in Solo / AI Tournament only
          const aiCenter = aiXRef.current + RACKET_W / 2;
          let targetAiX = W / 2;
          if (b.vy < 0) {
            const timeToAi = Math.max(0, (b.y - 36) / Math.abs(b.vy));
            const predAccuracy = 0.42 + dCfg.aiSmartness * 0.46;
            let projX = b.x + b.vx * timeToAi * predAccuracy;
            if (projX < 24) projX = 48 - projX;
            if (projX > W - 24) projX = 2 * (W - 24) - projX;
            const driftNoise = Math.sin(now * 0.0024) * (28 - dCfg.aiSmartness * 14);
            targetAiX = projX + driftNoise;
          } else {
            targetAiX = W / 2 + (b.x - W / 2) * 0.22;
          }
          const smashPenalty = b.smash ? 0.62 : 1;
          const aiSpd = (115 + Math.min(35, playerPtsRef.current * 5)) * (0.68 + dCfg.aiSmartness * 0.42) * smashPenalty;
          const diff = targetAiX - aiCenter;
          if (Math.abs(diff) > 5) {
            aiXRef.current += Math.sign(diff) * Math.min(aiSpd * dt, Math.abs(diff));
          }
          aiXRef.current = Math.max(16, Math.min(W - RACKET_W - 16, aiXRef.current));
        }

        // Sub-stepped ball physics (Authoritative on Host / Solo)
        const SUBSTEPS = 4;
        const subDt = dt / SUBSTEPS;
        let pointEnded = false;

        for (let s = 0; s < SUBSTEPS && !pointEnded; s++) {
          b.x += b.vx * subDt;
          b.y += b.vy * subDt;

          if (b.x <= 24) {
            b.x = 24;
            b.vx = Math.abs(b.vx);
            haptics.tick();
            sound.playHit();
          } else if (b.x >= W - 24) {
            b.x = W - 24;
            b.vx = -Math.abs(b.vx);
            haptics.tick();
            sound.playHit();
          }

          // Bottom Player paddle collision
          if (
            b.vy > 0 &&
            b.y + 7.5 >= H - 36 &&
            b.y - 7.5 <= H - 24 &&
            b.x >= playerXRef.current - 6 &&
            b.x <= playerXRef.current + RACKET_W + 6
          ) {
            const hit = (b.x - (playerXRef.current + RACKET_W / 2)) / (RACKET_W / 2);
            const speed = Math.min(410, Math.hypot(b.vx, b.vy) * 1.03);
            const ang = Math.max(-0.9, Math.min(0.9, hit)) * (Math.PI / 3);
            b.vx = speed * Math.sin(ang);
            b.vy = -Math.abs(speed * Math.cos(ang));
            b.y = H - 44;
            b.smash = false;
            rallyRef.current += 1;
            scoreRef.current += 10;
            setRally(rallyRef.current);
            setScore(scoreRef.current);
            particlesRef.current.burst(b.x, b.y, '#38BDF8', 8, 120, 0);
            haptics.impact();
            sound.playHit();
          }

          // Top Paddle collision (Opponent Challenger in Lobby, AI in Solo/Tourney)
          if (
            b.vy < 0 &&
            b.y - 7.5 <= 36 &&
            b.y + 7.5 >= 24 &&
            b.x >= aiXRef.current - 6 &&
            b.x <= aiXRef.current + RACKET_W + 6
          ) {
            const hit = (b.x - (aiXRef.current + RACKET_W / 2)) / (RACKET_W / 2);
            if (isLobbyRef.current && oppSmashFlagRef.current) {
              b.vx = hit * 280;
              b.vy = 395;
              b.smash = true;
              particlesRef.current.popup(b.x, b.y + 18, 'SMASH!', '#F43F5E');
            } else {
              const speed = Math.min(390 * (0.88 + dCfg.speedScale * 0.14), Math.hypot(b.vx, b.vy) * 1.02);
              const ang = Math.max(-0.85, Math.min(0.85, hit)) * (Math.PI / 3.2);
              b.vx = speed * Math.sin(ang);
              b.vy = Math.abs(speed * Math.cos(ang));
              b.smash = false;
            }
            b.y = 44;
            aiScoreRef.current += 10;
            setAiScore(aiScoreRef.current);
            particlesRef.current.burst(b.x, b.y, '#F43F5E', 8, 120, 0);
            sound.playHit();
          }

          // Point scored
          if (b.y < 6) {
            playerPtsRef.current += 1;
            scoreRef.current += 60;
            setPlayerPts(playerPtsRef.current);
            setScore(scoreRef.current);
            particlesRef.current.confetti(b.x, 30, 18);
            particlesRef.current.popup(W / 2, H / 2, 'POINT! +60', '#BEF264');
            haptics.score();
            sound.playCrowdCheer('goal');
            if (playerPtsRef.current >= WIN_POINTS) {
              scoreRef.current += 120;
              setScore(scoreRef.current);
              if (isLobbyRef.current) {
                reportLobbyLive(
                  {
                    x: Math.round(playerXRef.current),
                    y: 0,
                    bx: Math.round(W / 2),
                    by: Math.round(H / 2),
                    x2: playerPtsRef.current,
                    y2: aiPtsRef.current,
                    p: 1,
                    s: 0,
                    t: scoreRef.current,
                  },
                  true
                );
              }
              finishGame(true);
              return;
            }
            serveBall(false);
            pointEnded = true;
          } else if (b.y > H - 6) {
            aiPtsRef.current += 1;
            aiScoreRef.current += 60;
            setAiPts(aiPtsRef.current);
            setAiScore(aiScoreRef.current);
            particlesRef.current.popup(W / 2, H / 2, isLobbyRef.current ? 'RIVAL POINT' : 'AI POINT', '#FDA4AF');
            haptics.error();
            sound.playError();
            if (aiPtsRef.current >= WIN_POINTS) {
              aiScoreRef.current += 120;
              setAiScore(aiScoreRef.current);
              if (isLobbyRef.current) {
                reportLobbyLive(
                  {
                    x: Math.round(playerXRef.current),
                    y: 0,
                    bx: Math.round(W / 2),
                    by: Math.round(H / 2),
                    x2: playerPtsRef.current,
                    y2: aiPtsRef.current,
                    p: 1,
                    s: 0,
                    t: scoreRef.current,
                  },
                  true
                );
              }
              finishGame(false);
              return;
            }
            serveBall(true);
            pointEnded = true;
          }
        }
        if (!pointEnded) {
          particlesRef.current.trail(b.x, b.y, b.smash ? '#FACC15' : '#BEF264', b.smash ? 3.2 : 2);
        }

        if (isLobbyRef.current && lobbyRoleRef.current === 'host') {
          reportLobbyLive({
            x: Math.round(playerXRef.current),
            y: smashCooldownRef.current > 0.25 ? 1 : 0,
            bx: Math.round(b.x),
            by: Math.round(b.y),
            x2: playerPtsRef.current,
            y2: aiPtsRef.current,
            p: 0,
            s: b.smash ? 1 : 0,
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
  }, [draw, finishGame, gameState, oppLive, reportLobbyLive, serveBall]);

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
        triggerSmash();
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
  }, [togglePause, triggerSmash]);

  const handleDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    playerXRef.current = Math.max(16, Math.min(W - RACKET_W - 16, x - RACKET_W / 2));
  };

  return (
    <GameLayout
      gameId="tennisace"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      tournamentOutcome={
        tournamentMatch && !lobbyMatch
          ? playerPts > aiPts
            ? 'player'
            : aiPts > playerPts
              ? 'ai'
              : 'draw'
          : undefined
      }
      won={playerPts >= WIN_POINTS || (Boolean(lobbyMatch) && playerPts >= aiPts)}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Set</p>
            <p className="font-mono text-base font-bold tabular-nums">
              <span className={lobbyMatch?.role === 'guest' ? 'text-rose-500' : 'text-sky-500'}>{playerPts}</span> -{' '}
              <span className={lobbyMatch?.role === 'guest' ? 'text-sky-500' : 'text-rose-500'}>{aiPts}</span>
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rally</p>
            <p className="font-mono text-base font-bold tabular-nums">{rally}</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={handleDrag}
            onPointerMove={handleDrag}
            className="block w-[306px] h-[360px] sm:w-[340px] sm:h-[400px] rounded-xl touch-none"
          />
        </div>

        {settings.controlMode === 'joystick' ? (
          <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
            <VirtualJoystick
              axis="horizontal"
              size={128}
              label="Slide"
              onChange={(vec) => {
                joyVecRef.current = vec;
              }}
            />
            <div className="flex-1 flex flex-col gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerSmash();
                }}
                className="min-h-[52px] rounded-2xl bg-lime-500 hover:bg-lime-400 active:scale-95 text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-md shadow-lime-500/25 cursor-pointer touch-none select-none"
              >
                <Zap className="w-4 h-4" />
                Smash
              </button>
              <div className="flex justify-end">
                <ControlModeToggle compact />
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full max-w-[340px] space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <HoldButton
                onHoldStart={() => {
                  haptics.move();
                  keysRef.current.left = true;
                }}
                onHoldEnd={() => {
                  keysRef.current.left = false;
                }}
                className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move left"
              >
                <ArrowLeft className="w-5 h-5" />
              </HoldButton>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerSmash();
                }}
                className="min-h-[52px] rounded-2xl bg-lime-500 hover:bg-lime-400 active:scale-95 text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-1.5 shadow-md shadow-lime-500/25 cursor-pointer touch-none select-none"
              >
                <Zap className="w-4 h-4" />
                Smash
              </button>

              <HoldButton
                onHoldStart={() => {
                  haptics.move();
                  keysRef.current.right = true;
                }}
                onHoldEnd={() => {
                  keysRef.current.right = false;
                }}
                className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move right"
              >
                <ArrowRight className="w-5 h-5" />
              </HoldButton>
            </div>
            <div className="flex justify-end">
              <ControlModeToggle compact />
            </div>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
