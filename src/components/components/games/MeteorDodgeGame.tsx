import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Crosshair, Heart, Shield, Sparkles, Timer, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { HoldButton } from '../../utils/multiTouch';
import { ParticleSystem } from '../../utils/particles';
import { sound } from '../../utils/sound';
import { ControlModeToggle, JoystickVector, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 410;
const SHIP_Y = H - 46;

type SpaceKind = 'meteor' | 'star' | 'shield' | 'magnet' | 'double' | 'slow' | 'laser';

interface SpaceObject {
  x: number;
  y: number;
  vy: number;
  r: number;
  kind: SpaceKind;
  color: string;
  rot: number;
  spin: number;
  seed: number;
  nearMissed?: boolean;
}

const METEOR_COLORS = ['#F97316', '#A855F7', '#F43F5E'];

function drawHexCapsule(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke: string,
  label: string,
  pulse: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = fill;
  ctx.shadowBlur = 10 + Math.sin(pulse * 7) * 3;
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 6;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = stroke;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#060B18';
  ctx.font = 'bold 9.5px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0.5);
  ctx.restore();
}

function drawStarfighter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tilt: number,
  time: number,
  primary: string,
  wingTrim: string,
  cockpit: string,
  shielded: boolean,
  shieldColor: string,
  alpha = 1,
  label?: string
) {
  ctx.save();
  ctx.globalAlpha = alpha;

  if (shielded) {
    ctx.strokeStyle = shieldColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, 23, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(x, y);
  ctx.rotate(tilt);

  // Flickering multi-layer rocket thrusters (center + wingtips)
  const flameLen = 13 + Math.sin(time * 42) * 4 + Math.random() * 4;
  ctx.fillStyle = '#F97316';
  ctx.beginPath();
  ctx.moveTo(-6, 10);
  ctx.lineTo(6, 10);
  ctx.lineTo(0, 12 + flameLen);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.moveTo(-3, 10);
  ctx.lineTo(3, 10);
  ctx.lineTo(0, 10 + flameLen * 0.62);
  ctx.closePath();
  ctx.fill();

  // Sharp lateral thruster burst when banking left or right
  if (Math.abs(tilt) > 0.08) {
    const side = tilt > 0 ? -1 : 1;
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(side * 12, 6);
    ctx.lineTo(side * (20 + Math.random() * 5), 9);
    ctx.lineTo(side * 10, 12);
    ctx.closePath();
    ctx.fill();
  }

  // Swept starfighter wings + fuselage
  ctx.fillStyle = primary;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(17, 13);
  ctx.lineTo(7, 9);
  ctx.lineTo(0, 12);
  ctx.lineTo(-7, 9);
  ctx.lineTo(-17, 13);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = wingTrim;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Wingtip fins
  ctx.fillStyle = wingTrim;
  ctx.fillRect(-16, 8, 3, 6);
  ctx.fillRect(13, 8, 3, 6);

  // Canopy
  ctx.fillStyle = cockpit;
  ctx.beginPath();
  ctx.ellipse(0, -3, 3.6, 7.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (label) {
    ctx.save();
    ctx.fillStyle = wingTrim;
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(label, x, y - 24);
    ctx.restore();
  }
}

export function MeteorDodgeGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [shieldActive, setShieldActive] = useState(false);
  const [magnetActive, setMagnetActive] = useState(false);
  const [doubleActive, setDoubleActive] = useState(false);
  const [slowActive, setSlowActive] = useState(false);
  const [blasterActive, setBlasterActive] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const shipXRef = useRef(W / 2);
  const shipTiltRef = useRef(0);
  const pointerMoveCooldownRef = useRef(0);
  const aiShipRef = useRef({
    x: W * 0.68,
    tilt: 0,
    hearts: 3,
    alive: true,
    score: 0,
    shieldTimer: 0,
    invulnTimer: 0,
    scoreTick: 0,
  });
  const objsRef = useRef<SpaceObject[]>([]);
  const bulletsRef = useRef<{ x: number; y: number; vy: number }[]>([]);
  const particlesRef = useRef(new ParticleSystem());
  const keysRef = useRef({ left: false, right: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const shieldTimerRef = useRef(0);
  const magnetTimerRef = useRef(0);
  const doubleTimerRef = useRef(0);
  const slowTimerRef = useRef(0);
  const blasterTimerRef = useRef(0);
  const fireCdRef = useRef(0);
  const invulnTimerRef = useRef(0);
  const powerUpCdRef = useRef(2.2);
  const spawnAccumRef = useRef(0);
  const elapsedRef = useRef(0);

  const scoreRef = useRef(0);
  const heartsRef = useRef(3);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = scoreRef.current >= 400;
    haptics.error();
    sound.playExplosion();
    if (won) sound.playCrowdCheer('win');
    else sound.playGameOver();
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'meteordodge',
      score: scoreRef.current,
      won,
      durationSeconds: elapsedRef.current,
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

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

    ctx.fillStyle = slowTimerRef.current > 0 ? '#09112A' : '#050814';
    ctx.fillRect(0, 0, W, H);
    const neb = ctx.createRadialGradient(W * 0.5, H * 0.35, 16, W * 0.5, H * 0.45, 225);
    neb.addColorStop(0, slowTimerRef.current > 0 ? 'rgba(56, 189, 248, 0.2)' : 'rgba(99, 102, 241, 0.16)');
    neb.addColorStop(1, 'rgba(5, 8, 20, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);

    // Parallax stars (slowed during chrono-slow)
    const starSpeed = slowTimerRef.current > 0 ? 18 : 48;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 22; i++) {
      const sx = (i * 73) % W;
      const sy = (i * 97 + Math.floor(elapsedRef.current * starSpeed)) % H;
      ctx.fillRect(sx, sy, i % 3 === 0 ? 2.5 : 1.5, i % 3 === 0 ? 2.5 : 1.5);
    }

    // Falling space objects (unmistakably distinct silhouettes)
    for (const o of objsRef.current) {
      if (o.kind === 'star') {
        // Spinning 5-point gold star
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.rotate(o.rot);
        ctx.shadowColor = '#FACC15';
        ctx.shadowBlur = 9;
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? o.r + 1.5 : o.r * 0.48;
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
          else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FEF9C3';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      } else if (o.kind === 'shield') {
        drawHexCapsule(ctx, o.x, o.y, 11, '#22D3EE', '#FFFFFF', 'S', elapsedRef.current);
      } else if (o.kind === 'magnet') {
        drawHexCapsule(ctx, o.x, o.y, 11, '#EC4899', '#FBCFE8', 'M', elapsedRef.current);
      } else if (o.kind === 'double') {
        drawHexCapsule(ctx, o.x, o.y, 11, '#A855F7', '#F3E8FF', '2X', elapsedRef.current);
      } else if (o.kind === 'slow') {
        drawHexCapsule(ctx, o.x, o.y, 11, '#F59E0B', '#FEF08A', 'SL', elapsedRef.current);
      } else if (o.kind === 'laser') {
        drawHexCapsule(ctx, o.x, o.y, 11, '#EF4444', '#FECACA', 'BL', elapsedRef.current);
      } else {
        // Jagged rotating cratered asteroid polygon
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.rotate(o.rot);
        ctx.fillStyle = o.color;
        ctx.beginPath();
        const sides = 8;
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * Math.PI * 2;
          const wobble = 0.78 + ((Math.sin(o.seed * 7 + i * 2.3) + 1) * 0.16);
          const px = Math.cos(a) * o.r * wobble;
          const py = Math.sin(a) * o.r * wobble;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Dark craters for asteroid texture
        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.arc(-o.r * 0.28, -o.r * 0.18, o.r * 0.24, 0, Math.PI * 2);
        ctx.arc(o.r * 0.25, o.r * 0.22, o.r * 0.16, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Same-map AI Rival Starfighter (Tournament Mode)
    if (isTourneyRef.current && aiShipRef.current.alive) {
      const ai = aiShipRef.current;
      const aiAlpha =
        ai.invulnTimer > 0 && Math.floor(ai.invulnTimer * 14) % 2 === 0 ? 0.45 : 0.92;
      drawStarfighter(
        ctx,
        ai.x,
        SHIP_Y,
        ai.tilt,
        elapsedRef.current,
        '#A855F7',
        '#F3E8FF',
        '#FFFFFF',
        ai.shieldTimer > 0,
        '#C084FC',
        aiAlpha,
        'AI'
      );
    }

    // Player Starfighter
    const sx = shipXRef.current;
    if (magnetTimerRef.current > 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(236, 72, 153, 0.38)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(sx, SHIP_Y, 44, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Active Twin Blaster Plasma Bolts
    for (const b of bulletsRef.current) {
      ctx.save();
      ctx.shadowColor = '#F87171';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#FECACA';
      ctx.beginPath();
      ctx.roundRect(b.x - 2.2, b.y - 8, 4.4, 15, 2);
      ctx.fill();
      ctx.restore();
    }

    const pAlpha =
      invulnTimerRef.current > 0 && Math.floor(invulnTimerRef.current * 14) % 2 === 0 ? 0.45 : 1;
    drawStarfighter(
      ctx,
      sx,
      SHIP_Y,
      shipTiltRef.current,
      elapsedRef.current,
      blasterTimerRef.current > 0 ? '#DC2626' : doubleTimerRef.current > 0 ? '#6366F1' : '#2563EB',
      blasterTimerRef.current > 0 ? '#FCA5A5' : '#7DD3FC',
      '#FFFFFF',
      shieldTimerRef.current > 0,
      '#22D3EE',
      pAlpha
    );

    if (blasterTimerRef.current > 0) {
      ctx.fillStyle = '#FCA5A5';
      ctx.fillRect(sx - 12, SHIP_Y - 11, 3, 7);
      ctx.fillRect(sx + 9, SHIP_Y - 11, 3, 7);
    }

    particlesRef.current.draw(ctx);
  }, []);

  const startGame = useCallback(() => {
    shipXRef.current = isTourneyRef.current ? W * 0.34 : W / 2;
    shipTiltRef.current = 0;
    aiShipRef.current = {
      x: W * 0.68,
      tilt: 0,
      hearts: 3,
      alive: true,
      score: 0,
      shieldTimer: 0,
      invulnTimer: 0,
      scoreTick: 0,
    };
    objsRef.current = [];
    bulletsRef.current = [];
    particlesRef.current.clear();
    shieldTimerRef.current = 0;
    magnetTimerRef.current = 0;
    doubleTimerRef.current = 0;
    slowTimerRef.current = 0;
    blasterTimerRef.current = 0;
    fireCdRef.current = 0;
    invulnTimerRef.current = 0;
    powerUpCdRef.current = 2.2;
    spawnAccumRef.current = 0;
    elapsedRef.current = 0;
    scoreRef.current = 0;
    heartsRef.current = 3;
    setScore(0);
    setAiScore(0);
    setHearts(3);
    setShieldActive(false);
    setMagnetActive(false);
    setDoubleActive(false);
    setSlowActive(false);
    setBlasterActive(false);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    haptics.tap();
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();
    let scoreTick = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      elapsedRef.current += dt;
      if (pointerMoveCooldownRef.current > 0) pointerMoveCooldownRef.current -= dt;

      if (invulnTimerRef.current > 0) invulnTimerRef.current = Math.max(0, invulnTimerRef.current - dt);
      if (shieldTimerRef.current > 0) {
        shieldTimerRef.current = Math.max(0, shieldTimerRef.current - dt);
        if (shieldTimerRef.current <= 0) setShieldActive(false);
      }
      if (magnetTimerRef.current > 0) {
        magnetTimerRef.current = Math.max(0, magnetTimerRef.current - dt);
        if (magnetTimerRef.current <= 0) setMagnetActive(false);
      }
      if (doubleTimerRef.current > 0) {
        doubleTimerRef.current = Math.max(0, doubleTimerRef.current - dt);
        if (doubleTimerRef.current <= 0) setDoubleActive(false);
      }
      if (slowTimerRef.current > 0) {
        slowTimerRef.current = Math.max(0, slowTimerRef.current - dt);
        if (slowTimerRef.current <= 0) setSlowActive(false);
      }
      if (blasterTimerRef.current > 0) {
        blasterTimerRef.current = Math.max(0, blasterTimerRef.current - dt);
        if (blasterTimerRef.current <= 0) setBlasterActive(false);
        fireCdRef.current = Math.max(0, fireCdRef.current - dt);
        if (fireCdRef.current <= 0) {
          fireCdRef.current = 0.2;
          bulletsRef.current.push(
            { x: shipXRef.current - 10, y: SHIP_Y - 14, vy: -520 },
            { x: shipXRef.current + 10, y: SHIP_Y - 14, vy: -520 }
          );
          sound.playLaser();
        }
      }
      if (powerUpCdRef.current > 0) powerUpCdRef.current = Math.max(0, powerUpCdRef.current - dt);

      const dCfg = diffRef.current;
      const prevX = shipXRef.current;
      if (Math.abs(joyVecRef.current.x) > 0.08) {
        shipXRef.current = Math.max(20, Math.min(W - 20, shipXRef.current + joyVecRef.current.x * 290 * dt));
      }
      if (keysRef.current.left) shipXRef.current = Math.max(20, shipXRef.current - 280 * dt);
      if (keysRef.current.right) shipXRef.current = Math.min(W - 20, shipXRef.current + 280 * dt);

      const vx = (shipXRef.current - prevX) / Math.max(0.008, dt);
      const targetTilt = Math.max(-0.42, Math.min(0.42, vx * 0.00145));
      shipTiltRef.current += (targetTilt - shipTiltRef.current) * Math.min(1, dt * 15);

      // Thruster rocket trail particles
      if (Math.random() < 0.7) {
        const exhaustX = shipXRef.current - Math.sin(shipTiltRef.current) * 16;
        particlesRef.current.trail(
          exhaustX + (Math.random() - 0.5) * 4,
          SHIP_Y + 18,
          Math.abs(shipTiltRef.current) > 0.1 ? '#38BDF8' : '#FB923C',
          2.6
        );
      }

      scoreTick += dt;
      if (scoreTick >= 0.4) {
        scoreTick = 0;
        scoreRef.current += doubleTimerRef.current > 0 ? 10 : 5;
        setScore(scoreRef.current);
      }

      const spawnInterval = Math.max(0.2, (0.56 - elapsedRef.current * 0.008) / dCfg.spawnScale);
      spawnAccumRef.current += dt;
      if (spawnAccumRef.current >= spawnInterval) {
        spawnAccumRef.current = 0;
        const roll = Math.random();
        const speedMult = (1 + Math.min(1.1, elapsedRef.current / 35)) * dCfg.speedScale;
        const activePowerUps = objsRef.current.filter(
          (o) => o.kind !== 'meteor' && o.kind !== 'star'
        ).length;

        if (roll < 0.19) {
          objsRef.current.push({
            x: 20 + Math.random() * (W - 40),
            y: -16,
            vy: 150 * speedMult,
            r: 9,
            kind: 'star',
            color: '#FACC15',
            rot: 0,
            spin: 3.4,
            seed: Math.random() * 10,
          });
        } else if (
          activePowerUps < 2 &&
          powerUpCdRef.current <= 0 &&
          roll < 0.19 + 0.085 * dCfg.powerUpRateScale
        ) {
          const pKinds: SpaceKind[] = ['laser', 'shield', 'magnet', 'double', 'slow'];
          const kind = pKinds[Math.floor(Math.random() * pKinds.length)];
          objsRef.current.push({
            x: 24 + Math.random() * (W - 48),
            y: -18,
            vy: 140 * speedMult,
            r: 11,
            kind,
            color: kind === 'laser' ? '#EF4444' : '#22D3EE',
            rot: 0,
            spin: 0,
            seed: Math.random() * 10,
          });
          powerUpCdRef.current = 3.8 / Math.max(0.65, dCfg.powerUpRateScale);
        } else {
          const r = 11 + Math.random() * 9;
          objsRef.current.push({
            x: 18 + Math.random() * (W - 36),
            y: -r - 4,
            vy: (155 + Math.random() * 65) * speedMult,
            r,
            kind: 'meteor',
            color: METEOR_COLORS[Math.floor(Math.random() * METEOR_COLORS.length)],
            rot: Math.random() * Math.PI * 2,
            spin: (Math.random() > 0.5 ? 1 : -1) * (1.8 + Math.random() * 2.2),
            seed: Math.random() * 100,
          });
        }
      }

      // AI Rival Starfighter steering & survival on same map
      const ai = aiShipRef.current;
      if (isTourneyRef.current && ai.alive) {
        if (ai.invulnTimer > 0) ai.invulnTimer = Math.max(0, ai.invulnTimer - dt);
        if (ai.shieldTimer > 0) ai.shieldTimer = Math.max(0, ai.shieldTimer - dt);
        ai.scoreTick += dt;
        if (ai.scoreTick >= 0.4) {
          ai.scoreTick = 0;
          ai.score += 5;
          setAiScore(ai.score);
        }

        let desiredX = ai.x;
        let highestThreat = 0;
        for (const o of objsRef.current) {
          if (o.kind === 'meteor' && o.y > 60 && o.y < SHIP_Y + 24) {
            const distX = o.x - ai.x;
            const dangerZone = o.r + 30;
            if (Math.abs(distX) < dangerZone) {
              const urgency = (o.y / SHIP_Y) * (1 - Math.abs(distX) / dangerZone);
              if (urgency > highestThreat) {
                highestThreat = urgency;
                const dodgeDir = distX >= 0 ? -1 : 1;
                desiredX = Math.max(24, Math.min(W - 24, ai.x + dodgeDir * 68));
              }
            }
          }
        }
        if (highestThreat < 0.25 && dCfg.aiSmartness > 0.45) {
          for (const o of objsRef.current) {
            if (o.kind !== 'meteor' && o.y > 120 && o.y < SHIP_Y) {
              desiredX = o.x;
              break;
            }
          }
        }
        const prevAiX = ai.x;
        const aiSpd = 180 + dCfg.aiSmartness * 105;
        const moveDx = desiredX - ai.x;
        if (Math.abs(moveDx) > 3) {
          ai.x = Math.max(20, Math.min(W - 20, ai.x + Math.sign(moveDx) * Math.min(aiSpd * dt, Math.abs(moveDx))));
        }
        const aiVx = (ai.x - prevAiX) / Math.max(0.008, dt);
        ai.tilt += (Math.max(-0.38, Math.min(0.38, aiVx * 0.0014)) - ai.tilt) * Math.min(1, dt * 14);
      }

      const meteorSlowFactor = slowTimerRef.current > 0 ? 0.58 : 1;
      const durScale = dCfg.powerUpDurationScale;
      const nextObjs: SpaceObject[] = [];

      for (const o of objsRef.current) {
        const vyScale = o.kind === 'meteor' ? meteorSlowFactor : 1;
        o.y += o.vy * vyScale * dt;
        o.rot += o.spin * dt;

        // Magnet gently pulls stars toward the player ship
        if (o.kind === 'star' && magnetTimerRef.current > 0) {
          const dx = shipXRef.current - o.x;
          const dy = SHIP_Y - o.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 145 && dist > 1) {
            o.x += (dx / dist) * 235 * dt;
            o.y += (dy / dist) * 235 * dt;
          }
        }

        if (o.y - o.r > H) continue;

        const dist = Math.hypot(o.x - shipXRef.current, o.y - SHIP_Y);
        if (o.kind === 'meteor' && !o.nearMissed && dist < o.r + 24 && dist >= o.r + 13 && o.y > SHIP_Y - 12) {
          o.nearMissed = true;
          haptics.tick();
        }

        const hit = dist < o.r + 13;
        if (hit) {
          if (o.kind === 'star') {
            const pts = doubleTimerRef.current > 0 ? 50 : 25;
            scoreRef.current += pts;
            setScore(scoreRef.current);
            haptics.score();
            sound.playScore();
            particlesRef.current.burst(o.x, o.y, '#FACC15', 10, 120, 0);
            particlesRef.current.popup(o.x, o.y - 8, `+${pts}`, '#FEF08A');
            continue;
          }
          if (
            o.kind === 'shield' ||
            o.kind === 'magnet' ||
            o.kind === 'double' ||
            o.kind === 'slow' ||
            o.kind === 'laser'
          ) {
            haptics.powerUp();
            sound.playPowerUp();
            if (o.kind === 'shield') {
              shieldTimerRef.current = 5.2 * durScale;
              setShieldActive(true);
              particlesRef.current.popup(o.x, o.y - 8, 'SHIELD!', '#22D3EE');
            } else if (o.kind === 'magnet') {
              magnetTimerRef.current = 6.5 * durScale;
              setMagnetActive(true);
              particlesRef.current.popup(o.x, o.y - 8, 'MAGNET!', '#F472B6');
            } else if (o.kind === 'double') {
              doubleTimerRef.current = 7 * durScale;
              setDoubleActive(true);
              particlesRef.current.popup(o.x, o.y - 8, '2X SCORE!', '#C084FC');
            } else if (o.kind === 'laser') {
              blasterTimerRef.current = 7.2 * durScale;
              fireCdRef.current = 0;
              setBlasterActive(true);
              particlesRef.current.popup(o.x, o.y - 8, 'BLASTER!', '#F87171');
            } else {
              slowTimerRef.current = 5 * durScale;
              setSlowActive(true);
              particlesRef.current.popup(o.x, o.y - 8, 'SLOW TIME!', '#FBBF24');
            }
            particlesRef.current.burst(o.x, o.y, o.kind === 'laser' ? '#EF4444' : '#38BDF8', 12, 130, 0);
            continue;
          }
          if (shieldTimerRef.current > 0) {
            haptics.impact();
            sound.playBreak();
            particlesRef.current.burst(o.x, o.y, '#22D3EE', 14, 150, 0);
            continue;
          }
          if (invulnTimerRef.current <= 0) {
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            invulnTimerRef.current = 1.1;
            haptics.error();
            sound.playExplosion();
            particlesRef.current.burst(shipXRef.current, SHIP_Y, '#F97316', 18, 170, 0);
            if (heartsRef.current <= 0) {
              finishGame();
              return;
            }
          }
          continue;
        }

        // Same-map AI collision check
        if (isTourneyRef.current && ai.alive) {
          const aiHit = Math.hypot(o.x - ai.x, o.y - SHIP_Y) < o.r + 13;
          if (aiHit) {
            if (o.kind === 'star') {
              ai.score += 25;
              setAiScore(ai.score);
              continue;
            }
            if (o.kind !== 'meteor') {
              if (o.kind === 'shield') ai.shieldTimer = 5 * durScale;
              continue;
            }
            if (ai.shieldTimer > 0) continue;
            if (ai.invulnTimer <= 0) {
              ai.hearts -= 1;
              ai.invulnTimer = 1.25;
              if (ai.hearts <= 0) ai.alive = false;
            }
            continue;
          }
        }

        nextObjs.push(o);
      }

      // Advance Blaster bolts & shoot down meteors
      const survivingBullets: { x: number; y: number; vy: number }[] = [];
      const destroyedMeteors = new Set<SpaceObject>();
      for (const b of bulletsRef.current) {
        b.y += b.vy * dt;
        if (b.y < -16) continue;
        let hitMeteor = false;
        for (const o of nextObjs) {
          if (o.kind !== 'meteor' || destroyedMeteors.has(o)) continue;
          if (Math.hypot(b.x - o.x, b.y - o.y) < o.r + 5) {
            destroyedMeteors.add(o);
            hitMeteor = true;
            const pts = doubleTimerRef.current > 0 ? 30 : 15;
            scoreRef.current += pts;
            setScore(scoreRef.current);
            sound.playBreak();
            haptics.impact();
            particlesRef.current.burst(o.x, o.y, o.color, 12, 140, 0);
            particlesRef.current.popup(o.x, o.y - 6, `+${pts}`, '#FCA5A5');
            break;
          }
        }
        if (!hitMeteor) survivingBullets.push(b);
      }
      bulletsRef.current = survivingBullets;
      objsRef.current =
        destroyedMeteors.size > 0
          ? nextObjs.filter((o) => !destroyedMeteors.has(o))
          : nextObjs;

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState]);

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
        if (!keysRef.current.left) haptics.move();
        keysRef.current.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        if (!keysRef.current.right) haptics.move();
        keysRef.current.right = true;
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
  }, [togglePause]);

  const handleDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientX - rect.left) / rect.width) * W;
    const nextX = Math.max(20, Math.min(W - 20, rx));
    if (Math.abs(nextX - shipXRef.current) > 8 && pointerMoveCooldownRef.current <= 0) {
      haptics.move();
      pointerMoveCooldownRef.current = 0.08;
    }
    shipXRef.current = nextX;
  };

  return (
    <GameLayout
      gameId="meteordodge"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={score >= 400}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5">
          {blasterActive && <Crosshair className="w-4 h-4 text-rose-400" />}
          {shieldActive && <Shield className="w-4 h-4 text-cyan-400" />}
          {magnetActive && <Sparkles className="w-4 h-4 text-pink-400" />}
          {doubleActive && <Zap className="w-4 h-4 text-purple-400" />}
          {slowActive && <Timer className="w-4 h-4 text-amber-400" />}
          <div className="flex items-center gap-1">
            {[1, 2, 3].map((n) => (
              <Heart
                key={n}
                className={`w-4 h-4 ${
                  n <= hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-300 dark:text-slate-700'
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
            onPointerDown={handleDrag}
            onPointerMove={handleDrag}
            className="block w-[306px] h-[369px] sm:w-[340px] sm:h-[410px] rounded-xl touch-none"
          />
        </div>

        <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
          {settings.controlMode === 'joystick' ? (
            <div className="flex-1 flex justify-start">
              <VirtualJoystick
                axis="horizontal"
                size={132}
                label="Pilot"
                onChange={(vec) => {
                  joyVecRef.current = vec;
                }}
              />
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-2 gap-3">
              <HoldButton
                onHoldStart={() => {
                  haptics.move();
                  keysRef.current.left = true;
                }}
                onHoldEnd={() => {
                  keysRef.current.left = false;
                }}
                className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-indigo-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Fly left"
              >
                <ArrowLeft className="w-6 h-6" />
              </HoldButton>

              <HoldButton
                onHoldStart={() => {
                  haptics.move();
                  keysRef.current.right = true;
                }}
                onHoldEnd={() => {
                  keysRef.current.right = false;
                }}
                className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-indigo-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Fly right"
              >
                <ArrowRight className="w-6 h-6" />
              </HoldButton>
            </div>
          )}
          <ControlModeToggle compact />
        </div>
      </div>
    </GameLayout>
  );
}

