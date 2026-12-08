import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Heart,
  Sparkles,
  Zap,
} from 'lucide-react';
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
const PLAYER_R = 9;
const GRAZE_R = 28;

interface PlayerBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dmg: number;
  color: string;
}

interface EnemyBullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  grazed: boolean;
}

interface CruiserTurret {
  id: number;
  offsetX: number;
  offsetY: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  color: string;
}

interface Dreadnought {
  x: number;
  y: number;
  targetX: number;
  hp: number;
  maxHp: number;
  phase: number;
  fireCd: number;
  name: string;
  color: string;
  accent: string;
  turrets: CruiserTurret[];
}

interface Escort {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  fireCd: number;
  phase: number;
  kind: 'weaver' | 'pulsar' | 'bomber';
}

interface AsteroidCover {
  x: number;
  y: number;
  vx: number;
  r: number;
  rot: number;
  hp: number;
  maxHp: number;
  pts: number[];
}

interface DropPod {
  x: number;
  y: number;
  kind: 'overdrive' | 'repair' | 'nova';
  ttl: number;
}

const CRUISER_NAMES = [
  { name: 'VOID BASTION', color: '#A855F7', accent: '#E9D5FF' },
  { name: 'NEBULA CITADEL', color: '#EC4899', accent: '#FBCFE8' },
  { name: 'ECLIPSE SOVEREIGN', color: '#6366F1', accent: '#C7D2FE' },
  { name: 'SINGULARITY ARK', color: '#F59E0B', accent: '#FDE68A' },
];

export function CosmicRaidGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(
    tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty
  );
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const startSector = tournamentMatch?.level ?? 1;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [sector, setSector] = useState(startSector);
  const [hearts, setHearts] = useState(3);
  const [novaCharge, setNovaCharge] = useState(0);
  const [grazeMult, setGrazeMult] = useState(1);
  const [overdriveActive, setOverdriveActive] = useState(false);
  const [autoFire, setAutoFire] = useState(true);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;

  const playerRef = useRef({ x: W / 2, y: H - 64, tilt: 0 });
  const keysRef = useRef({ up: false, down: false, left: false, right: false, fire: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const autoFireRef = useRef(true);
  autoFireRef.current = autoFire;

  const cruiserRef = useRef<Dreadnought | null>(null);
  const escortsRef = useRef<Escort[]>([]);
  const asteroidsRef = useRef<AsteroidCover[]>([]);
  const beamSweepRef = useRef<{ active: number; warn: number; angle: number; dir: number }>({
    active: 0,
    warn: 0,
    angle: Math.PI / 2,
    dir: 1,
  });
  const pBulletsRef = useRef<PlayerBullet[]>([]);
  const eBulletsRef = useRef<EnemyBullet[]>([]);
  const dropsRef = useRef<DropPod[]>([]);
  const shockwavesRef = useRef<{ x: number; y: number; r: number; maxR: number }[]>([]);
  const particlesRef = useRef(new ParticleSystem());

  const scoreRef = useRef(0);
  const sectorRef = useRef(startSector);
  const heartsRef = useRef(3);
  const novaRef = useRef(0);
  const multRef = useRef(1);
  const multDecayRef = useRef(0);
  const overdriveRef = useRef(0);
  const invulnRef = useRef(0);
  const fireCdRef = useRef(0);
  const escortCdRef = useRef(1.2);
  const elapsedRef = useRef(0);
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);
  const nextIdRef = useRef(1);

  const spawnSector = useCallback((secNum: number) => {
    sectorRef.current = secNum;
    setSector(secNum);

    const spec = CRUISER_NAMES[(secNum - 1) % CRUISER_NAMES.length];
    const turretCount = Math.min(4, 2 + Math.floor((secNum - 1) / 2));
    const turrets: CruiserTurret[] = [];
    const span = turretCount === 2 ? [-68, 68] : turretCount === 3 ? [-78, 0, 78] : [-88, -36, 36, 88];
    for (let i = 0; i < turretCount; i++) {
      const tHp = 6 + secNum * 2;
      turrets.push({
        id: nextIdRef.current++,
        offsetX: span[i],
        offsetY: Math.abs(span[i]) > 50 ? 18 : 28,
        hp: tHp,
        maxHp: tHp,
        fireCd: 0.7 + i * 0.35,
        color: spec.accent,
      });
    }

    const coreHp = 18 + secNum * 6;
    cruiserRef.current = {
      x: W / 2,
      y: 78,
      targetX: W / 2,
      hp: coreHp,
      maxHp: coreHp,
      phase: 0,
      fireCd: 1.4,
      name: spec.name,
      color: spec.color,
      accent: spec.accent,
      turrets,
    };

    beamSweepRef.current = { active: 0, warn: 0, angle: Math.PI / 2 - 0.5, dir: secNum % 2 === 0 ? -1 : 1 };

    // Spawn 2 drifting asteroid cover rocks in midfield
    asteroidsRef.current = [0, 1].map((idx) => ({
      x: idx === 0 ? 86 : W - 86,
      y: 235 + idx * 24,
      vx: idx === 0 ? 16 : -16,
      r: 16,
      rot: idx * 1.1,
      hp: 8,
      maxHp: 8,
      pts: Array.from({ length: 7 }, (_, k) => 0.76 + ((k * 37 + idx * 13) % 5) * 0.08),
    }));

    escortsRef.current = [
      {
        x: 56,
        y: 138,
        vx: 45,
        vy: 0,
        hp: 3 + Math.floor(secNum / 2),
        maxHp: 3 + Math.floor(secNum / 2),
        fireCd: 1.0,
        phase: 0,
        kind: 'weaver',
      },
      {
        x: W - 56,
        y: 138,
        vx: -45,
        vy: 0,
        hp: 3 + Math.floor(secNum / 2),
        maxHp: 3 + Math.floor(secNum / 2),
        fireCd: 1.4,
        phase: Math.PI,
        kind: secNum >= 2 ? 'bomber' : 'pulsar',
      },
    ];
    particlesRef.current.popup(W / 2, 130, `SECTOR ${secNum}: ${spec.name}`, spec.accent);
  }, []);

  const triggerSupernova = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || novaRef.current < 100) return;
    novaRef.current = 0;
    setNovaCharge(0);
    const px = playerRef.current.x;
    const py = playerRef.current.y;
    shockwavesRef.current.push({ x: px, y: py, r: 16, maxR: 460 });
    particlesRef.current.burst(px, py, '#E879F9', 30, 220, 0);
    particlesRef.current.confetti(px, py, 20);
    sound.playExplosion();
    haptics.win();

    // Vaporize enemy bullets into bonus score sparks
    let cleared = 0;
    for (const eb of eBulletsRef.current) {
      cleared += 1;
      particlesRef.current.burst(eb.x, eb.y, '#C084FC', 3, 70, 0);
    }
    eBulletsRef.current = [];
    const bonus = cleared * 12 + 80;
    scoreRef.current += bonus;
    setScore(scoreRef.current);
    particlesRef.current.popup(px, py - 24, `SUPERNOVA +${bonus}!`, '#FDE047');

    // Heavy siege blast to active turrets/core & escorts
    const cr = cruiserRef.current;
    if (cr) {
      if (cr.turrets.length > 0) {
        for (const t of cr.turrets) t.hp -= 5;
        cr.turrets = cr.turrets.filter((t) => t.hp > 0);
      } else {
        cr.hp = Math.max(0, cr.hp - 8);
      }
    }
    for (const es of escortsRef.current) {
      es.hp -= 4;
    }
    escortsRef.current = escortsRef.current.filter((e) => e.hp > 0);
  }, []);

  const firePlayerVolley = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || fireCdRef.current > 0) return;
    const p = playerRef.current;
    const od = overdriveRef.current > 0;
    fireCdRef.current = od ? 0.11 : 0.17;

    // Slight smart lead toward nearest active cruiser turret/core or escort
    let aimVx = 0;
    let aimVy = -430;
    let bestD = Infinity;
    let tx = p.x;
    let ty = 40;
    const cr = cruiserRef.current;
    if (cr) {
      if (cr.turrets.length > 0) {
        for (const t of cr.turrets) {
          const x = cr.x + t.offsetX;
          const y = cr.y + t.offsetY;
          const d = Math.hypot(x - p.x, y - p.y);
          if (d < bestD) {
            bestD = d;
            tx = x;
            ty = y;
          }
        }
      } else {
        bestD = Math.hypot(cr.x - p.x, cr.y - p.y);
        tx = cr.x;
        ty = cr.y;
      }
    }
    for (const es of escortsRef.current) {
      const d = Math.hypot(es.x - p.x, es.y - p.y);
      if (d < bestD) {
        bestD = d;
        tx = es.x;
        ty = es.y;
      }
    }
    if (bestD < Infinity && ty < p.y - 16) {
      const dx = tx - p.x;
      const dy = ty - p.y;
      const len = Math.hypot(dx, dy) || 1;
      // Blend forward direction + subtle lock-on so player still positions intentionally
      const bx = (dx / len) * 0.45;
      const by = (dy / len) * 0.45 - 0.55;
      const bLen = Math.hypot(bx, by) || 1;
      aimVx = (bx / bLen) * 440;
      aimVy = (by / bLen) * 440;
    }

    pBulletsRef.current.push({
      x: p.x - 6,
      y: p.y - 10,
      vx: aimVx,
      vy: aimVy,
      dmg: 1,
      color: od ? '#FDE047' : '#38BDF8',
    });
    pBulletsRef.current.push({
      x: p.x + 6,
      y: p.y - 10,
      vx: aimVx,
      vy: aimVy,
      dmg: 1,
      color: od ? '#FDE047' : '#38BDF8',
    });
    if (od) {
      pBulletsRef.current.push({
        x: p.x,
        y: p.y - 14,
        vx: aimVx - 55,
        vy: aimVy,
        dmg: 1,
        color: '#E879F9',
      });
      pBulletsRef.current.push({
        x: p.x,
        y: p.y - 14,
        vx: aimVx + 55,
        vy: aimVy,
        dmg: 1,
        color: '#E879F9',
      });
    }
    sound.playLaser();
  }, []);

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      if (won) {
        sound.playCrowdCheer('win');
        haptics.win();
      } else {
        sound.playGameOver();
        haptics.error();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'cosmicraid',
        score: scoreRef.current,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const startGame = useCallback(() => {
    playerRef.current = { x: W / 2, y: H - 64, tilt: 0 };
    pBulletsRef.current = [];
    eBulletsRef.current = [];
    dropsRef.current = [];
    shockwavesRef.current = [];
    particlesRef.current.clear();

    scoreRef.current = 0;
    heartsRef.current = 3;
    novaRef.current = 35;
    multRef.current = 1;
    multDecayRef.current = 0;
    overdriveRef.current = 0;
    invulnRef.current = 0.8;
    fireCdRef.current = 0;
    escortCdRef.current = 1.6;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();

    setScore(0);
    setHearts(3);
    setNovaCharge(35);
    setGrazeMult(1);
    setOverdriveActive(false);
    setRewardSummary(null);
    spawnSector(tournamentMatch?.level ?? 1);
    sound.playTap();
    haptics.tap();
    setGameState('PLAYING');
  }, [spawnSector, tournamentMatch?.level]);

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

    // Swirling cosmic nebula backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#090314');
    bg.addColorStop(0.55, '#130728');
    bg.addColorStop(1, '#070411');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const neb = ctx.createRadialGradient(
      W / 2 + Math.sin(elapsedRef.current * 0.4) * 35,
      H * 0.35,
      14,
      W / 2,
      H * 0.35,
      200
    );
    neb.addColorStop(0, 'rgba(168, 85, 247, 0.24)');
    neb.addColorStop(0.55, 'rgba(236, 72, 153, 0.08)');
    neb.addColorStop(1, 'rgba(9, 3, 20, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);

    // Parallax warp stars
    for (let i = 0; i < 38; i++) {
      const sx = (i * 73 + 19) % W;
      const sy = ((i * 97 + elapsedRef.current * (24 + (i % 4) * 18)) % (H + 10)) - 5;
      ctx.fillStyle = i % 5 === 0 ? '#E9D5FF' : i % 3 === 0 ? '#A855F7' : 'rgba(255,255,255,0.45)';
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1.3, i % 4 === 0 ? 4 : 1.5);
    }

    // Shockwaves
    for (const sw of shockwavesRef.current) {
      const alpha = Math.max(0, 1 - sw.r / sw.maxR);
      ctx.strokeStyle = `rgba(232, 121, 249, ${alpha})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dreadnought Cruiser
    const cr = cruiserRef.current;
    if (cr) {
      const shielded = cr.turrets.length > 0;
      const p = playerRef.current;

      // Sweeping Ion Beam Telegraph / Active Beam when Core is exposed
      const bs = beamSweepRef.current;
      if (!shielded && (bs.warn > 0 || bs.active > 0)) {
        const bx = cr.x + Math.cos(bs.angle) * 440;
        const by = cr.y + Math.sin(bs.angle) * 440;
        ctx.save();
        if (bs.warn > 0) {
          ctx.strokeStyle = `rgba(251, 191, 36, ${0.45 + 0.35 * Math.sin(elapsedRef.current * 24)})`;
          ctx.lineWidth = 3;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(cr.x, cr.y);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.setLineDash([]);
        } else {
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
          ctx.lineWidth = 22;
          ctx.beginPath();
          ctx.moveTo(cr.x, cr.y);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.strokeStyle = '#FDA4AF';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.moveTo(cr.x, cr.y);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(cr.x, cr.y);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cr.x, cr.y);

      // Engine thruster plumes on Dreadnought rear
      for (const ox of [-52, 52]) {
        const tg = ctx.createRadialGradient(ox, -20, 1, ox, -20, 14);
        tg.addColorStop(0, '#FFFFFF');
        tg.addColorStop(0.5, cr.color);
        tg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = tg;
        ctx.beginPath();
        ctx.arc(ox, -20, 12 + Math.sin(elapsedRef.current * 20) * 2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer Armored Dreadnought Hull + Wings
      const hullGrad = ctx.createLinearGradient(0, -32, 0, 30);
      hullGrad.addColorStop(0, '#312E81');
      hullGrad.addColorStop(0.6, '#1E1B4B');
      hullGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = hullGrad;
      ctx.strokeStyle = cr.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -32);
      ctx.lineTo(36, -24);
      ctx.lineTo(112, -6);
      ctx.lineTo(96, 22);
      ctx.lineTo(42, 30);
      ctx.lineTo(-42, 30);
      ctx.lineTo(-96, 22);
      ctx.lineTo(-112, -6);
      ctx.lineTo(-36, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Armor Panel Seams & Heat Vents
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-88, 6);
      ctx.lineTo(-32, 16);
      ctx.moveTo(88, 6);
      ctx.lineTo(32, 16);
      ctx.stroke();

      // Glowing damage cracks below 50% core HP
      if (cr.hp < cr.maxHp * 0.55) {
        ctx.strokeStyle = '#FB7185';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-26, -8);
        ctx.lineTo(-10, 4);
        ctx.lineTo(14, -4);
        ctx.moveTo(18, 10);
        ctx.lineTo(32, 2);
        ctx.stroke();
      }

      // Core Reactor with Pulsing Halo
      const coreGlow = ctx.createRadialGradient(0, 0, 3, 0, 0, 26);
      coreGlow.addColorStop(0, '#FFFFFF');
      coreGlow.addColorStop(0.45, shielded ? '#38BDF8' : cr.color);
      coreGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = coreGlow;
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = shielded ? '#334155' : cr.color;
      ctx.beginPath();
      ctx.arc(0, 0, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = shielded ? '#7DD3FC' : '#FDE047';
      ctx.lineWidth = shielded ? 2.5 : 2;
      ctx.stroke();

      if (shielded) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, 26, elapsedRef.current * 2.4, elapsedRef.current * 2.4 + Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Flanking Aim-Tracked Turrets
      for (const t of cr.turrets) {
        const aim = Math.atan2(p.y - (cr.y + t.offsetY), p.x - (cr.x + t.offsetX));
        ctx.save();
        ctx.translate(t.offsetX, t.offsetY);
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = t.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Aiming Twin Barrel
        ctx.save();
        ctx.rotate(aim);
        ctx.fillStyle = '#E2E8F0';
        ctx.fillRect(4, -4, 10, 2.6);
        ctx.fillRect(4, 1.4, 10, 2.6);
        ctx.restore();

        ctx.fillStyle = '#F43F5E';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Turret mini HP bar
        ctx.fillStyle = 'rgba(0,0,0,0.7)';
        ctx.fillRect(-12, -19, 24, 3);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-12, -19, 24 * (t.hp / t.maxHp), 3);
        ctx.restore();
      }

      ctx.restore();
      // Cruiser HP bar at top
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(42, 10, W - 84, 7);
      ctx.fillStyle = shielded ? '#38BDF8' : '#EC4899';
      ctx.fillRect(42, 10, (W - 84) * Math.max(0, cr.hp / cr.maxHp), 7);
      ctx.fillStyle = '#E9D5FF';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        shielded ? `${cr.name} · DESTROY TURRETS TO EXPOSE CORE` : `${cr.name} · CORE EXPOSED! DODGE ION BEAM`,
        W / 2,
        29
      );
    }

    // Tactical Asteroid Cover Rocks
    for (const ast of asteroidsRef.current) {
      ctx.save();
      ctx.translate(ast.x, ast.y);
      ctx.rotate(ast.rot);
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < ast.pts.length; i++) {
        const a = (i / ast.pts.length) * Math.PI * 2;
        const rr = ast.r * ast.pts[i];
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.beginPath();
      ctx.arc(-4, -3, 3.5, 0, Math.PI * 2);
      ctx.arc(5, 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Escorts (Weaver / Pulsar / Bomber)
    for (const es of escortsRef.current) {
      ctx.save();
      ctx.translate(es.x, es.y);
      ctx.fillStyle = es.kind === 'pulsar' ? '#F59E0B' : es.kind === 'bomber' ? '#8B5CF6' : '#EC4899';
      if (es.kind === 'bomber') {
        ctx.beginPath();
        ctx.moveTo(0, 15);
        ctx.lineTo(16, -2);
        ctx.lineTo(8, -11);
        ctx.lineTo(-8, -11);
        ctx.lineTo(-16, -2);
        ctx.closePath();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, 14);
        ctx.lineTo(13, -8);
        ctx.lineTo(0, -3);
        ctx.lineTo(-13, -8);
        ctx.closePath();
      }
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.arc(0, 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Drops
    const nowMs = performance.now();
    for (const d of dropsRef.current) {
      const blink = d.ttl > 2.5 || Math.sin(nowMs * 0.024) > 0;
      if (!blink) continue;
      ctx.fillStyle = d.kind === 'repair' ? '#10B981' : d.kind === 'nova' ? '#E879F9' : '#FACC15';
      ctx.beginPath();
      ctx.arc(d.x, d.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090314';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.kind === 'repair' ? '+' : d.kind === 'nova' ? 'N' : '⚡', d.x, d.y + 0.5);
    }

    // Player Bullets
    for (const pb of pBulletsRef.current) {
      ctx.fillStyle = pb.color;
      ctx.beginPath();
      ctx.ellipse(pb.x, pb.y, 2.5, 5.5, Math.atan2(pb.vy, pb.vx) + Math.PI / 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemy Bullets
    for (const eb of eBulletsRef.current) {
      ctx.fillStyle = eb.grazed ? '#FDE047' : eb.color;
      ctx.beginPath();
      ctx.arc(eb.x, eb.y, eb.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Player Void Raider + Graze Halo
    const p = playerRef.current;
    const blinkPlayer = invulnRef.current > 0 && Math.floor(elapsedRef.current * 15) % 2 === 0;
    if (!blinkPlayer) {
      ctx.save();
      ctx.translate(p.x, p.y);
      // Graze Halo
      ctx.strokeStyle = novaRef.current >= 100
        ? 'rgba(250, 204, 21, 0.88)'
        : 'rgba(192, 132, 252, 0.45)';
      ctx.lineWidth = novaRef.current >= 100 ? 2.4 : 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, GRAZE_R, elapsedRef.current * 2.5, elapsedRef.current * 2.5 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.rotate(p.tilt);
      // Twin Afterburner Flames
      const flameLen = 8 + Math.sin(elapsedRef.current * 36) * 3;
      ctx.fillStyle = overdriveRef.current > 0 ? '#FDE047' : '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(-7, 10);
      ctx.lineTo(-4.5, 10 + flameLen);
      ctx.lineTo(-2, 10);
      ctx.moveTo(2, 10);
      ctx.lineTo(4.5, 10 + flameLen);
      ctx.lineTo(7, 10);
      ctx.fill();

      // Swept-Wing Void Raider Silhouette
      ctx.fillStyle = '#A855F7';
      ctx.beginPath();
      ctx.moveTo(0, -17);
      ctx.lineTo(6, -4);
      ctx.lineTo(16, 11);
      ctx.lineTo(7, 9);
      ctx.lineTo(0, 12);
      ctx.lineTo(-7, 9);
      ctx.lineTo(-16, 11);
      ctx.lineTo(-6, -4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Cockpit Canopy + Tight Hitbox Core
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.ellipse(0, -2, 3.2, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 1, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    particlesRef.current.draw(ctx);
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;

      elapsedRef.current += dt;
      const cfg = diffRef.current;
      particlesRef.current.update(dt);
      if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
      if (fireCdRef.current > 0) fireCdRef.current = Math.max(0, fireCdRef.current - dt);
      if (overdriveRef.current > 0) {
        overdriveRef.current = Math.max(0, overdriveRef.current - dt);
        setOverdriveActive(overdriveRef.current > 0);
      }
      if (multDecayRef.current > 0) {
        multDecayRef.current -= dt;
        if (multDecayRef.current <= 0 && multRef.current > 1) {
          multRef.current = 1;
          setGrazeMult(1);
        }
      }

      // 360 free-roam player movement
      const p = playerRef.current;
      let dx = joyVecRef.current.x;
      let dy = joyVecRef.current.y;
      if (keysRef.current.left) dx -= 1;
      if (keysRef.current.right) dx += 1;
      if (keysRef.current.up) dy -= 1;
      if (keysRef.current.down) dy += 1;
      const mag = Math.hypot(dx, dy);
      if (mag > 0.08) {
        const clamped = Math.min(1, mag);
        const speed = 205 * clamped;
        p.x = Math.max(18, Math.min(W - 18, p.x + (dx / mag) * speed * dt));
        p.y = Math.max(125, Math.min(H - 22, p.y + (dy / mag) * speed * dt));
        p.tilt += (Math.max(-0.28, Math.min(0.28, (dx / mag) * 0.25)) - p.tilt) * dt * 12;
      } else {
        p.tilt *= Math.max(0, 1 - dt * 10);
      }

      if (autoFireRef.current || keysRef.current.fire) {
        firePlayerVolley();
      }

      // Shockwaves expand
      shockwavesRef.current = shockwavesRef.current
        .map((sw) => ({ ...sw, r: sw.r + 540 * dt }))
        .filter((sw) => sw.r < sw.maxR);

      // Update Cruiser + Turrets
      const cr = cruiserRef.current;
      if (cr) {
        cr.phase += dt * (1.2 + sectorRef.current * 0.12);
        cr.x = W / 2 + Math.sin(cr.phase) * 48;
        cr.y = 78 + Math.cos(cr.phase * 1.4) * 10;

        for (const t of cr.turrets) {
          t.fireCd -= dt;
          if (t.fireCd <= 0) {
            t.fireCd = Math.max(0.75, (1.65 - sectorRef.current * 0.09) / cfg.spawnScale);
            const tx = cr.x + t.offsetX;
            const ty = cr.y + t.offsetY;
            const baseAng = Math.atan2(p.y - ty, p.x - tx);
            const count = 3;
            for (let k = -1; k <= 1; k++) {
              const ang = baseAng + k * 0.28;
              const spd = (128 + sectorRef.current * 10) * cfg.speedScale;
              eBulletsRef.current.push({
                x: tx,
                y: ty,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 4.8,
                color: '#FB7185',
                grazed: false,
              });
            }
          }
        }

        // Exposed core shoots radial spiral pulsar rings + periodic sweeping ion beam
        if (cr.turrets.length === 0) {
          cr.fireCd -= dt;
          const bs = beamSweepRef.current;
          if (bs.warn > 0) {
            bs.warn -= dt;
            if (bs.warn <= 0) {
              bs.active = 1.25;
              sound.playLaser();
            }
          } else if (bs.active > 0) {
            bs.active -= dt;
            bs.angle += bs.dir * 0.65 * dt;
            // Line-circle collision vs player
            const dx = Math.cos(bs.angle);
            const dy = Math.sin(bs.angle);
            const tProj = Math.max(0, (p.x - cr.x) * dx + (p.y - cr.y) * dy);
            const distBeam = Math.hypot(p.x - (cr.x + dx * tProj), p.y - (cr.y + dy * tProj));
            if (distBeam < 11 + PLAYER_R && invulnRef.current <= 0) {
              heartsRef.current -= 1;
              setHearts(heartsRef.current);
              invulnRef.current = 1.25;
              sound.playError();
              haptics.error();
              particlesRef.current.burst(p.x, p.y, '#F43F5E', 18, 150, 0);
              if (heartsRef.current <= 0) {
                finishGame(false);
                return;
              }
            }
          } else if (cr.fireCd <= 0) {
            cr.fireCd = Math.max(0.65, 1.3 / cfg.spawnScale);
            if (Math.random() < 0.28) {
              bs.warn = 0.95;
              bs.angle = Math.atan2(p.y - cr.y, p.x - cr.x) - bs.dir * 0.42;
            }
            const ringCount = 8 + Math.min(6, sectorRef.current);
            const offset = elapsedRef.current * 1.8;
            for (let i = 0; i < ringCount; i++) {
              const ang = offset + (i / ringCount) * Math.PI * 2;
              const spd = (122 + sectorRef.current * 8) * cfg.speedScale;
              eBulletsRef.current.push({
                x: cr.x,
                y: cr.y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 5,
                color: '#F59E0B',
                grazed: false,
              });
            }
          }
        }
      }

      // Update Asteroid Cover Rocks
      for (const ast of asteroidsRef.current) {
        ast.x += ast.vx * dt;
        ast.rot += dt * 0.45;
        if (ast.x < 34 || ast.x > W - 34) ast.vx *= -1;
      }
      asteroidsRef.current = asteroidsRef.current.filter((a) => a.hp > 0);
      if (asteroidsRef.current.length < 2 && Math.random() < dt * 0.14) {
        const fromL = Math.random() < 0.5;
        asteroidsRef.current.push({
          x: fromL ? 36 : W - 36,
          y: 225 + Math.random() * 45,
          vx: fromL ? 18 : -18,
          r: 15,
          rot: 0,
          hp: 8,
          maxHp: 8,
          pts: Array.from({ length: 7 }, (_, k) => 0.78 + ((k * 41) % 5) * 0.07),
        });
      }

      // Escorts
      escortCdRef.current -= dt;
      if (escortCdRef.current <= 0 && escortsRef.current.length < 3) {
        escortCdRef.current = Math.max(2.6, 5.2 / cfg.spawnScale);
        const fromLeft = Math.random() < 0.5;
        const rKind = Math.random();
        escortsRef.current.push({
          x: fromLeft ? 28 : W - 28,
          y: 120 + Math.random() * 55,
          vx: fromLeft ? 60 : -60,
          vy: 0,
          hp: 2 + Math.floor(sectorRef.current / 2),
          maxHp: 2 + Math.floor(sectorRef.current / 2),
          fireCd: 1.1,
          phase: Math.random() * Math.PI * 2,
          kind: rKind < 0.34 ? 'weaver' : rKind < 0.68 ? 'pulsar' : 'bomber',
        });
      }

      for (const es of escortsRef.current) {
        es.phase += dt * 2.2;
        es.x += es.vx * dt;
        if (es.x < 24 || es.x > W - 24) es.vx *= -1;
        es.y = 134 + Math.sin(es.phase) * 18;
        es.fireCd -= dt;
        if (es.fireCd <= 0) {
          es.fireCd = Math.max(0.95, 1.85 / cfg.spawnScale);
          if (es.kind === 'pulsar') {
            for (let i = 0; i < 6; i++) {
              const ang = es.phase + (i / 6) * Math.PI * 2;
              eBulletsRef.current.push({
                x: es.x,
                y: es.y,
                vx: Math.cos(ang) * 118 * cfg.speedScale,
                vy: Math.sin(ang) * 118 * cfg.speedScale,
                r: 4.5,
                color: '#22D3EE',
                grazed: false,
              });
            }
          } else if (es.kind === 'bomber') {
            const base = Math.atan2(p.y - es.y, p.x - es.x);
            for (const spread of [-0.2, 0, 0.2]) {
              eBulletsRef.current.push({
                x: es.x,
                y: es.y + 6,
                vx: Math.cos(base + spread) * 138 * cfg.speedScale,
                vy: Math.sin(base + spread) * 138 * cfg.speedScale,
                r: 5.5,
                color: '#A78BFA',
                grazed: false,
              });
            }
          } else {
            const ang = Math.atan2(p.y - es.y, p.x - es.x);
            eBulletsRef.current.push({
              x: es.x,
              y: es.y,
              vx: Math.cos(ang) * 155 * cfg.speedScale,
              vy: Math.sin(ang) * 155 * cfg.speedScale,
              r: 4.5,
              color: '#EC4899',
              grazed: false,
            });
          }
        }
      }

      // Player Bullets vs Cruiser & Escorts
      const livePB: PlayerBullet[] = [];
      for (const pb of pBulletsRef.current) {
        pb.x += pb.vx * dt;
        pb.y += pb.vy * dt;
        if (pb.x < -12 || pb.x > W + 12 || pb.y < -12 || pb.y > H + 12) continue;
        let hit = false;

        if (cr) {
          if (cr.turrets.length > 0) {
            for (const t of cr.turrets) {
              const tx = cr.x + t.offsetX;
              const ty = cr.y + t.offsetY;
              if (Math.hypot(pb.x - tx, pb.y - ty) < 15) {
                t.hp -= pb.dmg;
                hit = true;
                particlesRef.current.burst(pb.x, pb.y, '#38BDF8', 4, 70, 0);
                if (t.hp <= 0) {
                  const pts = 60 * multRef.current;
                  scoreRef.current += pts;
                  setScore(scoreRef.current);
                  sound.playExplosion();
                  haptics.impact();
                  particlesRef.current.burst(tx, ty, t.color, 18, 160, 0);
                  particlesRef.current.popup(tx, ty, `TURRET +${pts}`, '#38BDF8');
                  if (Math.random() < 0.65) {
                    dropsRef.current.push({
                      x: tx,
                      y: ty,
                      kind: Math.random() < 0.5 ? 'overdrive' : 'nova',
                      ttl: 7.5,
                    });
                  }
                } else {
                  sound.playHit();
                }
                break;
              }
            }
            cr.turrets = cr.turrets.filter((t) => t.hp > 0);
          } else if (Math.hypot(pb.x - cr.x, pb.y - cr.y) < 24) {
            cr.hp -= pb.dmg;
            hit = true;
            particlesRef.current.burst(pb.x, pb.y, '#EC4899', 4, 75, 0);
            sound.playHit();
          }
        }

        if (!hit) {
          for (const es of escortsRef.current) {
            if (Math.hypot(pb.x - es.x, pb.y - es.y) < 15) {
              es.hp -= pb.dmg;
              hit = true;
              if (es.hp <= 0) {
                const pts = 35 * multRef.current;
                scoreRef.current += pts;
                setScore(scoreRef.current);
                sound.playBreak();
                haptics.tick();
                particlesRef.current.burst(es.x, es.y, '#FDE047', 12, 120, 0);
                if (Math.random() < 0.25) {
                  dropsRef.current.push({
                    x: es.x,
                    y: es.y,
                    kind: Math.random() < 0.45 ? 'repair' : 'overdrive',
                    ttl: 7.5,
                  });
                }
              }
              break;
            }
          }
          escortsRef.current = escortsRef.current.filter((e) => e.hp > 0);
        }

        if (!hit) livePB.push(pb);
      }
      pBulletsRef.current = livePB;

      // Enemy Bullets + Asteroid Cover + Hyper-Graze Supernova detection
      const liveEB: EnemyBullet[] = [];
      for (const eb of eBulletsRef.current) {
        eb.x += eb.vx * dt;
        eb.y += eb.vy * dt;
        if (eb.x < -16 || eb.x > W + 16 || eb.y < -16 || eb.y > H + 16) continue;

        let blockedByRock = false;
        for (const ast of asteroidsRef.current) {
          if (Math.hypot(eb.x - ast.x, eb.y - ast.y) < ast.r + eb.r) {
            ast.hp -= 1;
            blockedByRock = true;
            particlesRef.current.burst(eb.x, eb.y, '#94A3B8', 3, 55, 0);
            break;
          }
        }
        if (blockedByRock) continue;

        const dist = Math.hypot(eb.x - p.x, eb.y - p.y);
        if (dist < PLAYER_R + eb.r - 2) {
          if (invulnRef.current <= 0) {
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            invulnRef.current = 1.25;
            multRef.current = 1;
            setGrazeMult(1);
            sound.playError();
            haptics.error();
            particlesRef.current.burst(p.x, p.y, '#F43F5E', 16, 150, 0);
            if (heartsRef.current <= 0) {
              finishGame(false);
              return;
            }
          }
          continue;
        }

        if (!eb.grazed && dist < GRAZE_R) {
          eb.grazed = true;
          const gPts = 8 * multRef.current;
          scoreRef.current += gPts;
          setScore(scoreRef.current);
          novaRef.current = Math.min(100, novaRef.current + 9);
          setNovaCharge(novaRef.current);
          multDecayRef.current = 3.2;
          if (multRef.current < 4 && Math.random() < 0.28) {
            multRef.current += 1;
            setGrazeMult(multRef.current);
          }
          particlesRef.current.burst(
            (p.x + eb.x) * 0.5,
            (p.y + eb.y) * 0.5,
            '#E879F9',
            4,
            75,
            0
          );
          sound.playTap();
        }
        liveEB.push(eb);
      }
      eBulletsRef.current = liveEB;

      // Drops
      const liveDrops: DropPod[] = [];
      for (const d of dropsRef.current) {
        d.y += 65 * dt;
        d.ttl -= dt;
        if (d.ttl <= 0 || d.y > H + 20) continue;
        if (Math.hypot(d.x - p.x, d.y - p.y) < GRAZE_R) {
          sound.playPowerUp();
          haptics.powerUp();
          if (d.kind === 'repair') {
            heartsRef.current = Math.min(3, heartsRef.current + 1);
            setHearts(heartsRef.current);
            particlesRef.current.popup(d.x, d.y, '+1 HULL', '#10B981');
          } else if (d.kind === 'nova') {
            novaRef.current = Math.min(100, novaRef.current + 40);
            setNovaCharge(novaRef.current);
            particlesRef.current.popup(d.x, d.y, '+40% NOVA', '#E879F9');
          } else {
            overdriveRef.current = 6.5 * cfg.powerUpDurationScale;
            setOverdriveActive(true);
            particlesRef.current.popup(d.x, d.y, 'OVERDRIVE!', '#FDE047');
          }
          continue;
        }
        liveDrops.push(d);
      }
      dropsRef.current = liveDrops;

      // Cruiser defeated -> advance sector
      if (cr && cr.hp <= 0) {
        const clearPts = 220 * sectorRef.current;
        scoreRef.current += clearPts;
        setScore(scoreRef.current);
        particlesRef.current.confetti(cr.x, cr.y, 26);
        particlesRef.current.popup(cr.x, cr.y, `CRUISER DOWN +${clearPts}!`, '#FDE047');
        eBulletsRef.current = [];
        sound.playWin();
        haptics.win();
        spawnSector(sectorRef.current + 1);
      }

      draw();
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [draw, finishGame, firePlayerVolley, gameState, spawnSector]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        keysRef.current.up = true;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        keysRef.current.down = true;
      }
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        keysRef.current.fire = true;
        firePlayerVolley();
      }
      if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        triggerSupernova();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = false;
      if (e.key === 'ArrowDown') keysRef.current.down = false;
      if (e.key === 'z' || e.key === 'Z') keysRef.current.fire = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [firePlayerVolley, triggerSupernova]);

  const handleDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * W;
    const ty = ((e.clientY - rect.top) / rect.height) * H;
    playerRef.current.x = Math.max(18, Math.min(W - 18, tx));
    playerRef.current.y = Math.max(125, Math.min(H - 22, ty));
  };

  return (
    <GameLayout
      gameId="cosmicraid"
      gameState={gameState}
      score={score}
      gameScoreLabel={`Sector ${sector} · ${score.toLocaleString()} pts`}
      won={sector >= 3 || score >= 650}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 font-bold">
            SEC {sector}
          </span>
          <span className="text-fuchsia-300 font-bold">{grazeMult}x</span>
          <span className="flex items-center gap-0.5">
            {[0, 1, 2].map((i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${
                  i < hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                }`}
              />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900 border border-purple-500/30 text-[11px] font-mono">
          <span className="flex items-center gap-1.5 text-fuchsia-300 font-bold">
            <Sparkles className="w-3.5 h-3.5" />
            NOVA: {Math.round(novaCharge)}%
          </span>
          <div className="w-28 h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all ${
                novaCharge >= 100 ? 'bg-amber-400 animate-pulse' : 'bg-fuchsia-500'
              }`}
              style={{ width: `${Math.min(100, novaCharge)}%` }}
            />
          </div>
          {overdriveActive && (
            <span className="text-amber-300 font-bold flex items-center gap-0.5">
              <Zap className="w-3 h-3" />
              OD
            </span>
          )}
        </div>

        <canvas
          ref={canvasRef}
          onPointerDown={handleDrag}
          onPointerMove={handleDrag}
          className="w-full max-w-[340px] aspect-[340/410] rounded-2xl border border-purple-500/40 shadow-xl touch-none"
        />

        <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
          {settings.controlMode === 'joystick' ? (
            <VirtualJoystick
              size={108}
              label="Raider"
              onChange={(vec) => {
                joyVecRef.current = vec;
              }}
            />
          ) : (
            <div className="grid grid-cols-3 gap-1.5 w-[164px]">
              <div />
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.up = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  keysRef.current.up = false;
                }}
                className="h-11 rounded-xl bg-slate-800 active:bg-purple-600 text-white flex items-center justify-center"
                aria-label="Move Up"
              >
                <ArrowUp className="w-4 h-4" />
              </HoldButton>
              <div />
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.left = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  keysRef.current.left = false;
                }}
                className="h-11 rounded-xl bg-slate-800 active:bg-purple-600 text-white flex items-center justify-center"
                aria-label="Move Left"
              >
                <ArrowLeft className="w-4 h-4" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.down = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  keysRef.current.down = false;
                }}
                className="h-11 rounded-xl bg-slate-800 active:bg-purple-600 text-white flex items-center justify-center"
                aria-label="Move Down"
              >
                <ArrowDown className="w-4 h-4" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.right = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  keysRef.current.right = false;
                }}
                className="h-11 rounded-xl bg-slate-800 active:bg-purple-600 text-white flex items-center justify-center"
                aria-label="Move Right"
              >
                <ArrowRight className="w-4 h-4" />
              </HoldButton>
            </div>
          )}

          <div className="flex-1 flex flex-col gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerSupernova();
              }}
              disabled={novaCharge < 100}
              className={`min-h-[42px] rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer touch-none transition-all ${
                novaCharge >= 100
                  ? 'bg-gradient-to-r from-fuchsia-600 to-amber-500 text-white shadow-lg shadow-fuchsia-600/30 active:scale-95'
                  : 'bg-slate-800 text-slate-500 border border-slate-700'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              {novaCharge >= 100 ? 'NOVA BURST (X)' : `Graze ${Math.round(novaCharge)}%`}
            </button>
            <div className="flex items-center gap-1.5">
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.fire = true;
                  firePlayerVolley();
                }}
                onHoldEnd={() => {
                  keysRef.current.fire = false;
                }}
                className="flex-1 min-h-[38px] rounded-xl bg-purple-600 active:bg-purple-500 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Fire (Z)
              </HoldButton>
              <button
                type="button"
                onClick={() => setAutoFire((v) => !v)}
                className={`px-2 min-h-[38px] rounded-xl border text-[11px] font-semibold cursor-pointer ${
                  autoFire
                    ? 'bg-purple-500/20 border-purple-500/50 text-purple-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {autoFire ? 'Auto' : 'Man'}
              </button>
              <ControlModeToggle compact />
            </div>
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
