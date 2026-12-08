import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Crosshair, Heart, Shield, Sparkles, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { HoldButton } from '../../utils/multiTouch';
import { ParticleSystem } from '../../utils/particles';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 410;
const PLAYER_Y = H - 36;

type BossKind = 'dreadnought' | 'prism' | 'carrier' | 'overlord';

const BOSS_CATALOG: { kind: BossKind; name: string; color: string; accent: string }[] = [
  { kind: 'dreadnought', name: 'DREADNOUGHT', color: '#F43F5E', accent: '#FDA4AF' },
  { kind: 'prism', name: 'COBALT PRISM', color: '#06B6D4', accent: '#A5F3FC' },
  { kind: 'carrier', name: 'VOID CARRIER', color: '#A855F7', accent: '#E9D5FF' },
  { kind: 'overlord', name: 'SOLAR OVERLORD', color: '#F59E0B', accent: '#FEF08A' },
];

interface Invader {
  id: number;
  x: number;
  y: number;
  baseY: number;
  hp: number;
  maxHp: number;
  kind: 'grunt' | 'diver' | 'boss';
  bossKind?: BossKind;
  bossName?: string;
  color: string;
  accent?: string;
  phase: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  fromPlayer: boolean;
  color: string;
}

interface DropPod {
  x: number;
  y: number;
  kind: 'triple' | 'penta' | 'beam' | 'shield' | 'heal' | 'overdrive';
}

export function GalaxyStrikeGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const startWave = tournamentMatch?.level ?? 1;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [wave, setWave] = useState(startWave);
  const [hearts, setHearts] = useState(3);
  const [tripleActive, setTripleActive] = useState(false);
  const [pentaActive, setPentaActive] = useState(false);
  const [beamActive, setBeamActive] = useState(false);
  const [shieldActive, setShieldActive] = useState(false);
  const [overdriveActive, setOverdriveActive] = useState(false);
  const [autoFire, setAutoFire] = useState(true);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerXRef = useRef(W / 2);
  const playerTiltRef = useRef(0);
  const pointerMoveCdRef = useRef(0);
  const aiRef = useRef({ x: W * 0.7, tilt: 0, score: 0, fireCd: 0, invuln: 0 });
  const invadersRef = useRef<Invader[]>([]);
  const bulletsRef = useRef<Bullet[]>([]);
  const dropsRef = useRef<DropPod[]>([]);
  const particlesRef = useRef(new ParticleSystem());
  const dirRef = useRef(1);
  const waveRef = useRef(startWave);
  const scoreRef = useRef(0);
  const heartsRef = useRef(3);
  const tripleTimerRef = useRef(0);
  const pentaTimerRef = useRef(0);
  const beamTimerRef = useRef(0);
  const beamTickCdRef = useRef(0);
  const shieldTimerRef = useRef(0);
  const overdriveTimerRef = useRef(0);
  const invulnTimerRef = useRef(0);
  const fireCdRef = useRef(0);
  const dropCooldownRef = useRef(1.8);
  const enemyFireCdRef = useRef(1.0);
  const bossActionCdRef = useRef(2.4);
  const keysRef = useRef({ left: false, right: false, fire: false });
  const autoFireRef = useRef(true);
  const elapsedRef = useRef(0);
  const nextIdRef = useRef(1);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;
  autoFireRef.current = autoFire;

  const spawnWave = useCallback((wNum: number) => {
    const list: Invader[] = [];
    const isBossWave = wNum >= 2 && wNum % 2 === 0;
    if (isBossWave) {
      const bossIndex = Math.floor(wNum / 2 - 1) % BOSS_CATALOG.length;
      const bossSpec = BOSS_CATALOG[bossIndex];
      const bossHp = 16 + wNum * 3;
      list.push({
        id: nextIdRef.current++,
        x: W / 2,
        y: 66,
        baseY: 66,
        hp: bossHp,
        maxHp: bossHp,
        kind: 'boss',
        bossKind: bossSpec.kind,
        bossName: bossSpec.name,
        color: bossSpec.color,
        accent: bossSpec.accent,
        phase: 0,
      });
    }
    const rows = isBossWave ? 2 : 3 + Math.min(1, Math.floor(wNum / 3));
    const cols = 6;
    const palette = ['#38BDF8', '#60A5FA', '#A855F7', '#F59E0B'];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const y = (isBossWave ? 120 : 54) + r * 34;
        list.push({
          id: nextIdRef.current++,
          x: 48 + c * 48,
          y,
          baseY: y,
          hp: r === 0 && wNum >= 3 ? 2 : 1,
          maxHp: r === 0 && wNum >= 3 ? 2 : 1,
          kind: r === 0 ? 'diver' : 'grunt',
          color: palette[(r + wNum) % palette.length],
          phase: c * 0.7,
        });
      }
    }
    invadersRef.current = list;
    dirRef.current = 1;
    bossActionCdRef.current = 2.0;
  }, []);

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      if (won) sound.playCrowdCheer('win');
      else sound.playGameOver();
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'galaxystrike',
        score: scoreRef.current,
        won: won || scoreRef.current >= 500,
        durationSeconds: elapsedRef.current,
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

    // Deep space black-blue backdrop + nebula glow
    ctx.fillStyle = '#050914';
    ctx.fillRect(0, 0, W, H);
    const neb = ctx.createRadialGradient(W * 0.5, H * 0.35, 18, W * 0.5, H * 0.45, 225);
    neb.addColorStop(0, 'rgba(59, 130, 246, 0.18)');
    neb.addColorStop(1, 'rgba(5, 9, 20, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    for (let i = 0; i < 24; i++) {
      const sx = (i * 67 + 19) % W;
      const sy = (i * 113 + Math.floor(elapsedRef.current * 28)) % H;
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Rotating Hexagonal Power-Up Capsules (distinct from round bolts)
    for (const d of dropsRef.current) {
      const fill =
        d.kind === 'triple'
          ? '#FACC15'
          : d.kind === 'penta'
            ? '#EC4899'
            : d.kind === 'beam'
              ? '#38BDF8'
              : d.kind === 'shield'
                ? '#22D3EE'
                : d.kind === 'overdrive'
                  ? '#A855F7'
                  : '#10B981';
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.shadowColor = fill;
      ctx.shadowBlur = 9;
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + elapsedRef.current * 1.4;
        const hx = Math.cos(a) * 11;
        const hy = Math.sin(a) * 11;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#060B18';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        d.kind === 'triple'
          ? '3X'
          : d.kind === 'penta'
            ? '5X'
            : d.kind === 'beam'
              ? 'BM'
              : d.kind === 'shield'
                ? 'S'
                : d.kind === 'overdrive'
                  ? 'OD'
                  : '+',
        0,
        0.5
      );
      ctx.restore();
    }

    // Continuous Piercing Plasma Beam (when Beam power-up is active & firing)
    if (beamTimerRef.current > 0 && (autoFireRef.current || keysRef.current.fire)) {
      const bx = playerXRef.current;
      const pulseW = 14 + Math.sin(elapsedRef.current * 28) * 3;
      ctx.save();
      ctx.shadowColor = '#22D3EE';
      ctx.shadowBlur = 16;
      const beamGrad = ctx.createLinearGradient(bx - pulseW / 2, 0, bx + pulseW / 2, 0);
      beamGrad.addColorStop(0, 'rgba(34, 211, 238, 0.08)');
      beamGrad.addColorStop(0.5, 'rgba(103, 232, 249, 0.88)');
      beamGrad.addColorStop(1, 'rgba(34, 211, 238, 0.08)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(bx - pulseW / 2, 0, pulseW, PLAYER_Y - 14);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx - 2.2, 0, 4.4, PLAYER_Y - 14);
      ctx.restore();
    }

    // Bullets
    for (const b of bulletsRef.current) {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.roundRect(b.x - 2.5, b.y - 7, 5, 14, 2.5);
      ctx.fill();
    }

    // Invaders & Distinct Bosses
    for (const inv of invadersRef.current) {
      if (inv.kind === 'boss') {
        const bKind = inv.bossKind ?? 'dreadnought';
        const bColor = inv.color;
        const bAccent = inv.accent ?? '#FDA4AF';

        ctx.save();
        ctx.translate(inv.x, inv.y);

        if (bKind === 'prism') {
          // Cobalt Prism: Diamond-hex crystal battleship
          ctx.fillStyle = bColor;
          ctx.beginPath();
          ctx.moveTo(0, -20);
          ctx.lineTo(36, 0);
          ctx.lineTo(22, 16);
          ctx.lineTo(-22, 16);
          ctx.lineTo(-36, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = bAccent;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(0, 0, 7 + Math.sin(elapsedRef.current * 8) * 1.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (bKind === 'carrier') {
          // Void Carrier: Wide twin-bay mothership
          ctx.fillStyle = bColor;
          ctx.beginPath();
          ctx.roundRect(-40, -14, 80, 26, 8);
          ctx.fill();
          ctx.fillStyle = '#3B0764';
          ctx.fillRect(-30, 2, 16, 12);
          ctx.fillRect(14, 2, 16, 12);
          ctx.fillStyle = bAccent;
          ctx.beginPath();
          ctx.arc(0, -3, 7, 0, Math.PI * 2);
          ctx.fill();
        } else if (bKind === 'overlord') {
          // Solar Overlord: Crowned dreadnought
          ctx.fillStyle = bColor;
          ctx.beginPath();
          ctx.moveTo(-40, 6);
          ctx.lineTo(-28, -18);
          ctx.lineTo(-10, -8);
          ctx.lineTo(0, -22);
          ctx.lineTo(10, -8);
          ctx.lineTo(28, -18);
          ctx.lineTo(40, 6);
          ctx.lineTo(24, 16);
          ctx.lineTo(-24, 16);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = bAccent;
          ctx.fillRect(-18, 0, 36, 6);
        } else {
          // Dreadnought: Red heavy twin-wing warship
          ctx.fillStyle = bColor;
          ctx.beginPath();
          ctx.roundRect(-36, -16, 72, 28, 12);
          ctx.fill();
          ctx.fillStyle = bAccent;
          ctx.beginPath();
          ctx.arc(-16, -2, 5, 0, Math.PI * 2);
          ctx.arc(0, -2, 5, 0, Math.PI * 2);
          ctx.arc(16, -2, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // Boss Name & HP bar
        ctx.fillStyle = bAccent;
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(inv.bossName ?? 'BOSS', inv.x, inv.y - 29);

        ctx.fillStyle = '#1E293B';
        ctx.fillRect(inv.x - 34, inv.y - 25, 68, 4.5);
        ctx.fillStyle = bColor;
        ctx.fillRect(inv.x - 34, inv.y - 25, 68 * Math.max(0, inv.hp / inv.maxHp), 4.5);
      } else {
        ctx.fillStyle = inv.color;
        ctx.beginPath();
        ctx.roundRect(inv.x - 13, inv.y - 10, 26, 18, 6);
        ctx.fill();
        ctx.fillStyle = '#060B18';
        ctx.fillRect(inv.x - 7, inv.y - 4, 4, 4);
        ctx.fillRect(inv.x + 3, inv.y - 4, 4, 4);
        if (inv.hp > 1) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(inv.x - 13, inv.y - 10, 26, 18);
        }
      }
    }

    // Tournament AI Rival Fighter (with banking tilt & purple thruster)
    if (isTourneyRef.current) {
      const ai = aiRef.current;
      ctx.save();
      ctx.globalAlpha = ai.invuln > 0 ? 0.45 : 0.88;
      ctx.translate(ai.x, PLAYER_Y);
      ctx.rotate(ai.tilt);
      const aiFlame = 9 + Math.sin(elapsedRef.current * 36) * 3;
      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.moveTo(-4, 10);
      ctx.lineTo(4, 10);
      ctx.lineTo(0, 11 + aiFlame);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#A855F7';
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(14, 11);
      ctx.lineTo(-14, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#E9D5FF';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('AI', ai.x, PLAYER_Y + 23);
    }

    // Player Starfighter with Banking Tilt + Twin Rocket Flames
    const px = playerXRef.current;
    const tilt = playerTiltRef.current;
    ctx.save();
    if (invulnTimerRef.current > 0 && Math.floor(invulnTimerRef.current * 14) % 2 === 0) {
      ctx.globalAlpha = 0.4;
    }
    if (shieldTimerRef.current > 0) {
      ctx.strokeStyle = '#22D3EE';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(px, PLAYER_Y, 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.translate(px, PLAYER_Y);
    ctx.rotate(tilt);

    const flame = 11 + Math.sin(elapsedRef.current * 44) * 3.5 + Math.random() * 3;
    for (const tx of [-7, 7]) {
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(tx - 3.5, 9);
      ctx.lineTo(tx + 3.5, 9);
      ctx.lineTo(tx, 10 + flame);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(tx - 1.8, 9);
      ctx.lineTo(tx + 1.8, 9);
      ctx.lineTo(tx, 9 + flame * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    if (Math.abs(tilt) > 0.08) {
      const side = tilt > 0 ? -1 : 1;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(side * 12, 5);
      ctx.lineTo(side * (20 + Math.random() * 4), 8);
      ctx.lineTo(side * 10, 11);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = overdriveTimerRef.current > 0 ? '#7C3AED' : '#2563EB';
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(16, 12);
    ctx.lineTo(0, 7);
    ctx.lineTo(-16, 12);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#93C5FD';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.arc(0, -2, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    particlesRef.current.draw(ctx);
  }, []);

  const startGame = useCallback(() => {
    const initWave = tournamentMatch?.level ?? 1;
    playerXRef.current = isTourneyRef.current ? W * 0.34 : W / 2;
    playerTiltRef.current = 0;
    aiRef.current = { x: W * 0.68, tilt: 0, score: 0, fireCd: 0.4, invuln: 0 };
    bulletsRef.current = [];
    dropsRef.current = [];
    particlesRef.current.clear();
    waveRef.current = initWave;
    scoreRef.current = 0;
    heartsRef.current = 3;
    tripleTimerRef.current = 0;
    pentaTimerRef.current = 0;
    beamTimerRef.current = 0;
    beamTickCdRef.current = 0;
    shieldTimerRef.current = 0;
    overdriveTimerRef.current = 0;
    invulnTimerRef.current = 0;
    fireCdRef.current = 0;
    dropCooldownRef.current = 1.6;
    enemyFireCdRef.current = 0.9;
    bossActionCdRef.current = 2.0;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    setWave(initWave);
    setScore(0);
    setAiScore(0);
    setHearts(3);
    setTripleActive(false);
    setPentaActive(false);
    setBeamActive(false);
    setShieldActive(false);
    setOverdriveActive(false);
    setRewardSummary(null);
    spawnWave(initWave);
    haptics.tap();
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, spawnWave, tournamentMatch?.level]);

  const togglePause = useCallback(() => {
    setGameState((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      elapsedRef.current += dt;
      if (pointerMoveCdRef.current > 0) pointerMoveCdRef.current -= dt;
      const dCfg = diffRef.current;

      if (invulnTimerRef.current > 0) invulnTimerRef.current = Math.max(0, invulnTimerRef.current - dt);
      if (tripleTimerRef.current > 0) {
        tripleTimerRef.current = Math.max(0, tripleTimerRef.current - dt);
        if (tripleTimerRef.current <= 0) setTripleActive(false);
      }
      if (pentaTimerRef.current > 0) {
        pentaTimerRef.current = Math.max(0, pentaTimerRef.current - dt);
        if (pentaTimerRef.current <= 0) setPentaActive(false);
      }
      if (beamTimerRef.current > 0) {
        beamTimerRef.current = Math.max(0, beamTimerRef.current - dt);
        if (beamTimerRef.current <= 0) setBeamActive(false);
      }
      if (shieldTimerRef.current > 0) {
        shieldTimerRef.current = Math.max(0, shieldTimerRef.current - dt);
        if (shieldTimerRef.current <= 0) setShieldActive(false);
      }
      if (overdriveTimerRef.current > 0) {
        overdriveTimerRef.current = Math.max(0, overdriveTimerRef.current - dt);
        if (overdriveTimerRef.current <= 0) setOverdriveActive(false);
      }

      const prevPx = playerXRef.current;
      if (keysRef.current.left) playerXRef.current = Math.max(22, playerXRef.current - 270 * dt);
      if (keysRef.current.right) playerXRef.current = Math.min(W - 22, playerXRef.current + 270 * dt);

      const pVx = (playerXRef.current - prevPx) / Math.max(0.008, dt);
      playerTiltRef.current +=
        (Math.max(-0.4, Math.min(0.4, pVx * 0.0014)) - playerTiltRef.current) * Math.min(1, dt * 15);
      if (Math.random() < 0.5) {
        particlesRef.current.trail(
          playerXRef.current + (Math.random() - 0.5) * 8,
          PLAYER_Y + 14,
          overdriveTimerRef.current > 0 ? '#C084FC' : '#FB923C',
          2.2
        );
      }

      if (dropCooldownRef.current > 0) dropCooldownRef.current = Math.max(0, dropCooldownRef.current - dt);
      fireCdRef.current = Math.max(0, fireCdRef.current - dt);
      const firingNow = autoFireRef.current || keysRef.current.fire;

      // Piercing Continuous Plasma Beam DPS when Beam power-up is active
      if (beamTimerRef.current > 0 && firingNow) {
        beamTickCdRef.current = Math.max(0, beamTickCdRef.current - dt);
        if (beamTickCdRef.current <= 0) {
          beamTickCdRef.current = overdriveTimerRef.current > 0 ? 0.1 : 0.14;
          const bx = playerXRef.current;
          for (const inv of invadersRef.current) {
            const rx = inv.kind === 'boss' ? 42 : 20;
            if (inv.y < PLAYER_Y - 12 && Math.abs(inv.x - bx) < rx) {
              inv.hp -= 1;
              if (inv.hp <= 0) {
                const pts = inv.kind === 'boss' ? 250 : inv.kind === 'diver' ? 30 : 20;
                scoreRef.current += pts;
                setScore(scoreRef.current);
                particlesRef.current.burst(inv.x, inv.y, '#22D3EE', 10, 130, 0);
                sound.playBreak();
              } else {
                particlesRef.current.burst(bx, inv.y + 8, '#67E8F9', 3, 60, 0);
              }
            }
          }
          invadersRef.current = invadersRef.current.filter((i) => i.hp > 0);
        }
      }

      if (firingNow && fireCdRef.current <= 0) {
        const baseCd = pentaTimerRef.current > 0 ? 0.24 : tripleTimerRef.current > 0 ? 0.23 : 0.24;
        fireCdRef.current = overdriveTimerRef.current > 0 ? baseCd * 0.56 : baseCd;
        const px = playerXRef.current;
        if (pentaTimerRef.current > 0) {
          bulletsRef.current.push(
            { x: px, y: PLAYER_Y - 18, vx: 0, vy: -475, fromPlayer: true, color: '#EC4899' },
            { x: px - 6, y: PLAYER_Y - 15, vx: -68, vy: -460, fromPlayer: true, color: '#F472B6' },
            { x: px + 6, y: PLAYER_Y - 15, vx: 68, vy: -460, fromPlayer: true, color: '#F472B6' },
            { x: px - 11, y: PLAYER_Y - 12, vx: -135, vy: -440, fromPlayer: true, color: '#FACC15' },
            { x: px + 11, y: PLAYER_Y - 12, vx: 135, vy: -440, fromPlayer: true, color: '#FACC15' }
          );
          sound.playShoot();
        } else if (tripleTimerRef.current > 0) {
          bulletsRef.current.push(
            { x: px, y: PLAYER_Y - 18, vx: 0, vy: -460, fromPlayer: true, color: '#FACC15' },
            { x: px - 8, y: PLAYER_Y - 14, vx: -70, vy: -440, fromPlayer: true, color: '#38BDF8' },
            { x: px + 8, y: PLAYER_Y - 14, vx: 70, vy: -440, fromPlayer: true, color: '#38BDF8' }
          );
          sound.playShoot();
        } else if (beamTimerRef.current <= 0) {
          bulletsRef.current.push({
            x: px,
            y: PLAYER_Y - 18,
            vx: 0,
            vy: overdriveTimerRef.current > 0 ? -540 : -460,
            fromPlayer: true,
            color: overdriveTimerRef.current > 0 ? '#C084FC' : '#38BDF8',
          });
          sound.playShoot();
        }
      }

      // Tournament AI wingman-rival fighter
      const ai = aiRef.current;
      if (isTourneyRef.current) {
        if (ai.invuln > 0) ai.invuln = Math.max(0, ai.invuln - dt);
        ai.fireCd = Math.max(0, ai.fireCd - dt);
        const targetInv = invadersRef.current[0];
        if (targetInv) {
          const prevAx = ai.x;
          const dx = targetInv.x - ai.x;
          ai.x = Math.max(
            22,
            Math.min(W - 22, ai.x + Math.sign(dx) * Math.min(Math.abs(dx), (130 + dCfg.aiSmartness * 90) * dt))
          );
          const aiVx = (ai.x - prevAx) / Math.max(0.008, dt);
          ai.tilt += (Math.max(-0.36, Math.min(0.36, aiVx * 0.0014)) - ai.tilt) * Math.min(1, dt * 14);
          if (ai.fireCd <= 0 && Math.abs(dx) < 30) {
            ai.fireCd = 0.42 - dCfg.aiSmartness * 0.14;
            bulletsRef.current.push({
              x: ai.x,
              y: PLAYER_Y - 16,
              vx: 0,
              vy: -430,
              fromPlayer: false,
              color: '#C084FC',
            });
          }
        }
      }

      // Move invaders horizontally with safe overshoot clamping (prevents rapid multi-frame wall drops)
      const invSpeed = (34 + Math.min(48, waveRef.current * 7)) * dCfg.speedScale;
      let maxOvershootRight = 0;
      let maxOvershootLeft = 0;

      for (const inv of invadersRef.current) {
        const mult = inv.kind === 'boss' ? 1.25 : 1;
        inv.x += dirRef.current * invSpeed * mult * dt;
        if (inv.kind === 'boss' && inv.bossKind === 'prism') {
          inv.y = inv.baseY + Math.sin(elapsedRef.current * 2.4) * 14;
        }
        const bound = inv.kind === 'boss' ? 46 : 20;
        if (inv.x > W - bound) {
          maxOvershootRight = Math.max(maxOvershootRight, inv.x - (W - bound));
        }
        if (inv.x < bound) {
          maxOvershootLeft = Math.max(maxOvershootLeft, bound - inv.x);
        }
      }

      const bounceRight = dirRef.current > 0 && maxOvershootRight > 0;
      const bounceLeft = dirRef.current < 0 && maxOvershootLeft > 0;
      if (bounceRight || bounceLeft) {
        const shiftX = bounceRight ? -maxOvershootRight - 1 : maxOvershootLeft + 1;
        dirRef.current *= -1;
        let breachedBottom = false;
        for (const inv of invadersRef.current) {
          inv.x += shiftX;
          if (inv.kind !== 'boss') {
            inv.y += 9;
            inv.baseY += 9;
            if (inv.y >= PLAYER_Y - 24) {
              breachedBottom = true;
            }
          }
        }
        if (breachedBottom) {
          // Push fleet back up and charge 1 heart (or shield) instead of instant bug-death
          for (const inv of invadersRef.current) {
            if (inv.kind !== 'boss') {
              inv.y -= 52;
              inv.baseY -= 52;
            }
          }
          if (shieldTimerRef.current > 0) {
            shieldTimerRef.current = 0;
            setShieldActive(false);
            sound.playBreak();
          } else if (invulnTimerRef.current <= 0) {
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            invulnTimerRef.current = 1.2;
            sound.playExplosion();
            if (heartsRef.current <= 0) {
              finishGame(false);
              return;
            }
          }
        }
      }

      // Boss special attacks + regular enemy fire
      const activeBoss = invadersRef.current.find((inv) => inv.kind === 'boss');
      if (activeBoss) {
        bossActionCdRef.current -= dt;
        if (bossActionCdRef.current <= 0) {
          const bSpd = (185 + waveRef.current * 10) * dCfg.speedScale;
          if (activeBoss.bossKind === 'dreadnought') {
            bossActionCdRef.current = Math.max(1.1, 1.9 / dCfg.spawnScale);
            for (const vx of [-75, 0, 75]) {
              bulletsRef.current.push({
                x: activeBoss.x,
                y: activeBoss.y + 14,
                vx,
                vy: bSpd,
                fromPlayer: false,
                color: '#FB7185',
              });
            }
          } else if (activeBoss.bossKind === 'prism') {
            bossActionCdRef.current = Math.max(1.0, 1.75 / dCfg.spawnScale);
            const dx = playerXRef.current - activeBoss.x;
            const dy = PLAYER_Y - activeBoss.y;
            const aimAng = Math.atan2(dy, dx);
            for (const off of [-0.22, 0, 0.22]) {
              bulletsRef.current.push({
                x: activeBoss.x,
                y: activeBoss.y + 14,
                vx: Math.cos(aimAng + off) * bSpd,
                vy: Math.sin(aimAng + off) * bSpd,
                fromPlayer: false,
                color: '#22D3EE',
              });
            }
          } else if (activeBoss.bossKind === 'carrier') {
            bossActionCdRef.current = Math.max(1.5, 2.4 / dCfg.spawnScale);
            // Twin bolts + spawn a fresh diver escort if space
            bulletsRef.current.push(
              { x: activeBoss.x - 22, y: activeBoss.y + 14, vx: -25, vy: bSpd, fromPlayer: false, color: '#C084FC' },
              { x: activeBoss.x + 22, y: activeBoss.y + 14, vx: 25, vy: bSpd, fromPlayer: false, color: '#C084FC' }
            );
            if (invadersRef.current.length < 14) {
              invadersRef.current.push({
                id: nextIdRef.current++,
                x: Math.max(36, Math.min(W - 36, activeBoss.x + (Math.random() > 0.5 ? 28 : -28))),
                y: activeBoss.y + 30,
                baseY: activeBoss.y + 30,
                hp: 1,
                maxHp: 1,
                kind: 'diver',
                color: '#A855F7',
                phase: 0,
              });
            }
          } else {
            // Overlord 5-way solar arc
            bossActionCdRef.current = Math.max(1.2, 2.0 / dCfg.spawnScale);
            for (const vx of [-110, -55, 0, 55, 110]) {
              bulletsRef.current.push({
                x: activeBoss.x,
                y: activeBoss.y + 14,
                vx,
                vy: bSpd,
                fromPlayer: false,
                color: '#FBBF24',
              });
            }
          }
        }
      }

      enemyFireCdRef.current -= dt;
      if (enemyFireCdRef.current <= 0 && invadersRef.current.length > 0) {
        enemyFireCdRef.current = Math.max(0.35, (1.18 - waveRef.current * 0.06) / dCfg.spawnScale);
        const regulars = invadersRef.current.filter((inv) => inv.kind !== 'boss');
        const pool = regulars.length > 0 ? regulars : invadersRef.current;
        const shooter = pool[Math.floor(Math.random() * pool.length)];
        bulletsRef.current.push({
          x: shooter.x,
          y: shooter.y + 12,
          vx: 0,
          vy: (205 + waveRef.current * 12) * dCfg.speedScale,
          fromPlayer: false,
          color: '#FB7185',
        });
      }

      // Sub-stepped bullet updates prevent fast laser tunneling past small enemies
      const B_SUBSTEPS = 2;
      const bSubDt = dt / B_SUBSTEPS;
      const nextBullets: Bullet[] = [];
      for (const b of bulletsRef.current) {
        let bulletAlive = true;
        for (let s = 0; s < B_SUBSTEPS && bulletAlive; s++) {
          b.x += b.vx * bSubDt;
          b.y += b.vy * bSubDt;
          if (b.y < -20 || b.y > H + 20 || b.x < -20 || b.x > W + 20) {
            bulletAlive = false;
            break;
          }

          if (b.fromPlayer || b.color === '#C084FC') {
            for (const inv of invadersRef.current) {
              const rx = inv.kind === 'boss' ? 38 : 15;
              const ry = inv.kind === 'boss' ? 18 : 12;
              if (Math.abs(b.x - inv.x) < rx && Math.abs(b.y - inv.y) < ry) {
                inv.hp -= 1;
                bulletAlive = false;
                if (inv.hp <= 0) {
                  const pts = inv.kind === 'boss' ? 250 : inv.kind === 'diver' ? 30 : 20;
                  if (b.fromPlayer) {
                    scoreRef.current += pts;
                    setScore(scoreRef.current);
                  } else {
                    ai.score += pts;
                    setAiScore(ai.score);
                  }
                  if (inv.kind === 'boss') {
                    haptics.win();
                    sound.playExplosion();
                    sound.playCrowdCheer('goal');
                    particlesRef.current.confetti(inv.x, inv.y, 24);
                  } else {
                    haptics.impact();
                    sound.playBreak();
                    particlesRef.current.burst(inv.x, inv.y, inv.color, 10, 130, 0);
                  }
                  const canDrop = dropsRef.current.length < 2 && (inv.kind === 'boss' || dropCooldownRef.current <= 0);
                  const dropChance =
                    (inv.kind === 'boss' ? 0.52 : 0.08) * Math.max(0.7, dCfg.powerUpRateScale);
                  if (canDrop && Math.random() < dropChance) {
                    const roll = Math.random();
                    dropsRef.current.push({
                      x: inv.x,
                      y: inv.y,
                      kind:
                        roll < 0.22
                          ? 'penta'
                          : roll < 0.42
                            ? 'beam'
                            : roll < 0.62
                              ? 'triple'
                              : roll < 0.78
                                ? 'shield'
                                : roll < 0.91
                                  ? 'overdrive'
                                  : 'heal',
                    });
                    dropCooldownRef.current = 3.8 / Math.max(0.6, dCfg.powerUpRateScale);
                  }
                } else {
                  haptics.tick();
                  sound.playHit();
                }
                break;
              }
            }
            invadersRef.current = invadersRef.current.filter((i) => i.hp > 0);
          } else {
            // Enemy laser hitting player
            if (Math.hypot(b.x - playerXRef.current, b.y - PLAYER_Y) < 15) {
              bulletAlive = false;
              if (shieldTimerRef.current > 0) {
                haptics.impact();
                sound.playBreak();
                particlesRef.current.burst(playerXRef.current, PLAYER_Y, '#22D3EE', 12, 130, 0);
              } else if (invulnTimerRef.current <= 0) {
                heartsRef.current -= 1;
                setHearts(heartsRef.current);
                invulnTimerRef.current = 1.1;
                haptics.error();
                sound.playExplosion();
                particlesRef.current.burst(playerXRef.current, PLAYER_Y, '#F43F5E', 16, 150, 0);
                if (heartsRef.current <= 0) {
                  finishGame(false);
                  return;
                }
              }
            }
          }
        }
        if (bulletAlive) nextBullets.push(b);
      }
      bulletsRef.current = nextBullets;

      // Update drops
      const nextDrops: DropPod[] = [];
      const durScale = dCfg.powerUpDurationScale;
      for (const d of dropsRef.current) {
        d.y += 120 * dt;
        if (d.y > H + 20) continue;
        if (Math.hypot(d.x - playerXRef.current, d.y - PLAYER_Y) < 22) {
          haptics.powerUp();
          sound.playPowerUp();
          if (d.kind === 'triple') {
            tripleTimerRef.current = 5.2 * durScale;
            setTripleActive(true);
            particlesRef.current.popup(d.x, d.y - 8, '3X SPREAD!', '#FACC15');
          } else if (d.kind === 'penta') {
            pentaTimerRef.current = 6.0 * durScale;
            setPentaActive(true);
            particlesRef.current.popup(d.x, d.y - 8, '5X BULLETS!', '#F472B6');
          } else if (d.kind === 'beam') {
            beamTimerRef.current = 5.2 * durScale;
            beamTickCdRef.current = 0;
            setBeamActive(true);
            particlesRef.current.popup(d.x, d.y - 8, 'PLASMA BEAM!', '#22D3EE');
          } else if (d.kind === 'shield') {
            shieldTimerRef.current = 4.5 * durScale;
            setShieldActive(true);
            particlesRef.current.popup(d.x, d.y - 8, 'SHIELD!', '#22D3EE');
          } else if (d.kind === 'overdrive') {
            overdriveTimerRef.current = 5 * durScale;
            setOverdriveActive(true);
            particlesRef.current.popup(d.x, d.y - 8, 'OVERDRIVE!', '#C084FC');
          } else {
            if (heartsRef.current < 3) {
              heartsRef.current += 1;
              setHearts(heartsRef.current);
              particlesRef.current.popup(d.x, d.y - 8, '+1 HEART!', '#34D399');
            } else {
              scoreRef.current += 75;
              setScore(scoreRef.current);
              particlesRef.current.popup(d.x, d.y - 8, '+75!', '#34D399');
            }
          }
          continue;
        }
        nextDrops.push(d);
      }
      dropsRef.current = nextDrops;

      // Next wave
      if (invadersRef.current.length === 0) {
        waveRef.current += 1;
        setWave(waveRef.current);
        scoreRef.current += 100;
        setScore(scoreRef.current);
        haptics.win();
        sound.playLevelUp();
        spawnWave(waveRef.current);
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, spawnWave]);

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
        if (!keysRef.current.left) haptics.move();
        keysRef.current.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        if (!keysRef.current.right) haptics.move();
        keysRef.current.right = true;
      }
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        keysRef.current.fire = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.fire = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [togglePause]);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const rx = ((e.clientX - rect.left) / rect.width) * W;
    const nextX = Math.max(22, Math.min(W - 22, rx));
    if (Math.abs(nextX - playerXRef.current) > 8 && pointerMoveCdRef.current <= 0) {
      haptics.move();
      pointerMoveCdRef.current = 0.08;
    }
    playerXRef.current = nextX;
  };

  return (
    <GameLayout
      gameId="galaxystrike"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={score >= 500}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold text-sky-400">W{wave}</span>
          {pentaActive && (
            <span className="px-1.5 py-0.5 rounded bg-pink-500/20 text-[10px] font-bold text-pink-400">5X</span>
          )}
          {beamActive && (
            <span className="px-1.5 py-0.5 rounded bg-cyan-500/20 text-[10px] font-bold text-cyan-300">BEAM</span>
          )}
          {tripleActive && <Sparkles className="w-4 h-4 text-amber-400" />}
          {shieldActive && <Shield className="w-4 h-4 text-cyan-400" />}
          {overdriveActive && <Zap className="w-4 h-4 text-purple-400" />}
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
            onPointerDown={handlePointer}
            onPointerMove={handlePointer}
            className="block w-[306px] h-[369px] sm:w-[340px] sm:h-[410px] rounded-xl touch-none"
          />
        </div>

        <div className="w-full max-w-[340px] grid grid-cols-4 gap-2">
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
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              haptics.tap();
              setAutoFire((v) => !v);
            }}
            className={`min-h-[52px] rounded-2xl border text-xs font-bold cursor-pointer touch-none ${
              autoFire
                ? 'bg-blue-600/15 border-blue-500 text-blue-500'
                : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800 text-slate-400'
            }`}
          >
            Auto {autoFire ? 'ON' : 'OFF'}
          </button>
          <HoldButton
            onHoldStart={() => {
              haptics.tick();
              keysRef.current.fire = true;
            }}
            onHoldEnd={() => {
              keysRef.current.fire = false;
            }}
            className="min-h-[52px] rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
          >
            <Crosshair className="w-4 h-4" />
            Fire
          </HoldButton>
        </div>
      </div>
    </GameLayout>
  );
}
