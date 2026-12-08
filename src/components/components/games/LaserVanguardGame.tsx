import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Crosshair,
  Flame,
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
const TURRET_X = W / 2;
const TURRET_Y = H - 52;
const BASTION_R = 44;
const MIN_ANGLE = -Math.PI + 0.22;
const MAX_ANGLE = -0.22;

type EnemyKind = 'scout' | 'sentinel' | 'orbiter' | 'boss';

interface EnemyUnit {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  shieldAngle: number;
  fireCd: number;
  phase: number;
  hitFlash: number;
}

interface CrystalPrism {
  id: number;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  ampX: number;
  speed: number;
  phase: number;
  r: number;
  litTimer: number;
  rot: number;
}

interface PlasmaMine {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
}

interface BeamSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  width: number;
  isRefracted: boolean;
}

function rayCircleHit(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  cx: number,
  cy: number,
  r: number,
  maxDist: number
): number | null {
  const fx = ox - cx;
  const fy = oy - cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - r * r;
  const disc = b * b - 4 * c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const t1 = (-b - sq) * 0.5;
  const t2 = (-b + sq) * 0.5;
  if (t1 >= 4 && t1 <= maxDist) return t1;
  if (t2 >= 4 && t2 <= maxDist && t1 < 4) return t2;
  return null;
}

function clampAngle(a: number): number {
  return Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, a));
}

export function LaserVanguardGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(
    tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty
  );
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const startWave = tournamentMatch?.level ?? 1;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [wave, setWave] = useState(startWave);
  const [hearts, setHearts] = useState(4);
  const [charge, setCharge] = useState(0);
  const [overdriveLeft, setOverdriveLeft] = useState(0);
  const [autoBeam, setAutoBeam] = useState(true);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;

  const angleRef = useRef(-Math.PI / 2);
  const keysRef = useRef({ left: false, right: false, fire: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const autoBeamRef = useRef(true);
  autoBeamRef.current = autoBeam;

  const scoreRef = useRef(0);
  const waveRef = useRef(startWave);
  const heartsRef = useRef(4);
  const chargeRef = useRef(0);
  const overdriveRef = useRef(0);
  const waveKillsLeftRef = useRef(0);
  const spawnTimerRef = useRef(0);
  const elapsedRef = useRef(0);
  const invulnRef = useRef(0);
  const sfxTickRef = useRef(0);
  const sessionRecordedRef = useRef(false);
  const nextIdRef = useRef(1);

  const enemiesRef = useRef<EnemyUnit[]>([]);
  const prismsRef = useRef<CrystalPrism[]>([]);
  const minesRef = useRef<PlasmaMine[]>([]);
  const beamsRef = useRef<BeamSegment[]>([]);
  const shockwaveRef = useRef(0);
  const bannerRef = useRef('');
  const bannerTimerRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());

  const showBanner = useCallback((txt: string) => {
    bannerRef.current = txt;
    bannerTimerRef.current = 1.25;
  }, []);

  const setupPrisms = useCallback((wNum: number) => {
    const count = wNum >= 4 ? 3 : 2;
    const prisms: CrystalPrism[] = [];
    for (let i = 0; i < count; i++) {
      const baseY = count === 2 ? 175 + i * 58 : 145 + i * 52;
      const baseX = count === 2 ? (i === 0 ? 108 : 232) : i === 1 ? 170 : i === 0 ? 94 : 246;
      prisms.push({
        id: nextIdRef.current++,
        x: baseX,
        y: baseY,
        baseX,
        baseY,
        ampX: count === 3 && i === 1 ? 75 : 46,
        speed: 0.9 + i * 0.25 + wNum * 0.04,
        phase: i * 2.1,
        r: 15,
        litTimer: 0,
        rot: 0,
      });
    }
    prismsRef.current = prisms;
  }, []);

  const setupWave = useCallback(
    (wNum: number) => {
      waveRef.current = wNum;
      setWave(wNum);
      setupPrisms(wNum);
      const isBossWave = wNum % 3 === 0;
      waveKillsLeftRef.current = isBossWave ? 1 : 6 + wNum * 2;
      spawnTimerRef.current = 0.25;

      if (isBossWave) {
        const cfg = diffRef.current;
        const maxHp = Math.round((240 + wNum * 42) * (0.85 + cfg.spawnScale * 0.15));
        enemiesRef.current.push({
          id: nextIdRef.current++,
          kind: 'boss',
          x: W / 2,
          y: 78,
          vx: 52 + wNum * 4,
          vy: 0,
          r: 26,
          hp: maxHp,
          maxHp,
          shieldAngle: 0,
          fireCd: 1.5,
          phase: 0,
          hitFlash: 0,
        });
        showBanner(`WAVE ${wNum} · PRISM CITADEL BOSS`);
      } else {
        showBanner(`WAVE ${wNum} · SWEEP & REFRACT`);
      }
    },
    [setupPrisms, showBanner]
  );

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
        gameId: 'laservanguard',
        score: scoreRef.current,
        won,
        durationSeconds: Math.max(5, elapsedRef.current),
        metrics: {
          nativeScoreLabel: `Wave ${waveRef.current}`,
          nativeScoreValue: waveRef.current,
        },
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const startGame = useCallback(() => {
    const firstWave = tournamentMatch?.level ?? 1;
    scoreRef.current = 0;
    heartsRef.current = 4;
    chargeRef.current = 25;
    overdriveRef.current = 0;
    elapsedRef.current = 0;
    invulnRef.current = 0;
    sfxTickRef.current = 0;
    shockwaveRef.current = 0;
    angleRef.current = -Math.PI / 2;
    sessionRecordedRef.current = false;
    enemiesRef.current = [];
    minesRef.current = [];
    beamsRef.current = [];
    particlesRef.current.clear();

    setScore(0);
    setHearts(4);
    setCharge(25);
    setOverdriveLeft(0);
    setRewardSummary(null);
    setupWave(firstWave);
    sound.playPowerUp();
    haptics.tap();
    setGameState('PLAYING');
  }, [setupWave, tournamentMatch?.level]);

  const triggerOverdrive = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (chargeRef.current < 100 || overdriveRef.current > 0) return;

    chargeRef.current = 0;
    setCharge(0);
    overdriveRef.current = 4.6;
    setOverdriveLeft(4.6);
    shockwaveRef.current = 0.55;

    // Reflector shockwave vaporizes all mines immediately & awards bonus points
    let clearedMines = 0;
    for (const m of minesRef.current) {
      particlesRef.current.burst(m.x, m.y, '#22D3EE', 10, 110);
      clearedMines += 1;
    }
    minesRef.current = [];
    if (clearedMines > 0) {
      scoreRef.current += clearedMines * 25;
      setScore(scoreRef.current);
    }

    showBanner('HYPER-BEAM OVERDRIVE!');
    sound.playLevelUp();
    haptics.win();
    particlesRef.current.confetti(TURRET_X, TURRET_Y - 12, 24);
  }, [showBanner]);

  const aimAtPointer = useCallback((clientX: number, clientY: number, el: HTMLCanvasElement) => {
    if (stateRef.current !== 'PLAYING') return;
    const rect = el.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    const dx = x - TURRET_X;
    const dy = Math.min(-18, y - TURRET_Y);
    angleRef.current = clampAngle(Math.atan2(dy, dx));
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

    // Deep Prism Citadel backdrop
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#020814');
    bg.addColorStop(0.65, '#07172E');
    bg.addColorStop(1, '#0B2239');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Concentric Tactical Radar Arcs centered on the Bastion
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.11)';
    ctx.lineWidth = 1;
    for (const rad of [95, 175, 255, 335]) {
      ctx.beginPath();
      ctx.arc(TURRET_X, TURRET_Y, rad, -Math.PI, 0);
      ctx.stroke();
    }

    // Subtle radial sector ticks
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    for (let deg = -160; deg <= -20; deg += 20) {
      const a = (deg * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(TURRET_X + Math.cos(a) * 52, TURRET_Y + Math.sin(a) * 52);
      ctx.lineTo(TURRET_X + Math.cos(a) * 360, TURRET_Y + Math.sin(a) * 360);
      ctx.stroke();
    }

    // Reflector Shockwave Ring
    if (shockwaveRef.current > 0) {
      const prog = 1 - shockwaveRef.current / 0.55;
      ctx.strokeStyle = `rgba(34, 211, 238, ${1 - prog})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(TURRET_X, TURRET_Y, BASTION_R + prog * 310, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    // Bastion Shield Dome
    const isHitFlash = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
    ctx.fillStyle = isHitFlash ? 'rgba(244, 63, 94, 0.18)' : 'rgba(14, 165, 233, 0.12)';
    ctx.beginPath();
    ctx.arc(TURRET_X, TURRET_Y, BASTION_R, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isHitFlash ? '#F43F5E' : overdriveRef.current > 0 ? '#FACC15' : '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(TURRET_X, TURRET_Y, BASTION_R, Math.PI + 0.08, -0.08);
    ctx.stroke();

    // Draw Sweeping Laser Beams & Refracted Prism Sub-Beams
    for (const seg of beamsRef.current) {
      ctx.save();
      ctx.lineCap = 'round';
      // Outer glow
      ctx.strokeStyle = seg.isRefracted
        ? 'rgba(52, 211, 153, 0.32)'
        : overdriveRef.current > 0
          ? 'rgba(250, 204, 21, 0.36)'
          : 'rgba(34, 211, 238, 0.30)';
      ctx.lineWidth = seg.width * 2.7;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Mid beam
      ctx.strokeStyle = seg.color;
      ctx.lineWidth = seg.width;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // White-hot core
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.5, seg.width * 0.42);
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Crystal Prisms (refract single laser into 3 flank sub-beams)
    for (const p of prismsRef.current) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const lit = p.litTimer > 0;
      if (lit) {
        ctx.fillStyle = 'rgba(52, 211, 153, 0.25)';
        ctx.beginPath();
        ctx.arc(0, 0, p.r + 9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = lit ? '#6EE7B7' : '#0EA5E9';
      ctx.strokeStyle = lit ? '#FFFFFF' : '#7DD3FC';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const px = Math.cos(a) * p.r;
        const py = Math.sin(a) * p.r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Inner crystal facet
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Enemy Plasma Mines
    for (const m of minesRef.current) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FB7185';
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFE4E6';
      ctx.beginPath();
      ctx.arc(m.x, m.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemy Units
    for (const e of enemiesRef.current) {
      ctx.save();
      ctx.translate(e.x, e.y);

      if (e.kind === 'boss') {
        // Citadel Reactor Core Boss with twin rotating shield arcs
        ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : '#F97316';
        ctx.beginPath();
        ctx.arc(0, 0, e.r - 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FDBA74';
        ctx.lineWidth = 2.2;
        ctx.stroke();

        // Inner core
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();

        // Dual rotating armor arcs
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 4, e.shieldAngle, e.shieldAngle + Math.PI * 0.68);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 4, e.shieldAngle + Math.PI, e.shieldAngle + Math.PI * 1.68);
        ctx.stroke();
      } else if (e.kind === 'sentinel') {
        // Heavy Armored Unit with Front Aegis Shield facing Bastion
        const toTurret = Math.atan2(TURRET_Y - e.y, TURRET_X - e.x);
        ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : '#A855F7';
        ctx.beginPath();
        ctx.roundRect(-e.r + 2, -e.r + 2, (e.r - 2) * 2, (e.r - 2) * 2, 5);
        ctx.fill();
        ctx.strokeStyle = '#E9D5FF';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Front directional shield arc
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 3, toTurret - 0.9, toTurret + 0.9);
        ctx.stroke();
      } else if (e.kind === 'orbiter') {
        ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : '#10B981';
        ctx.beginPath();
        ctx.moveTo(0, -e.r);
        ctx.lineTo(e.r, 0);
        ctx.lineTo(0, e.r);
        ctx.lineTo(-e.r, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#A7F3D0';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        // Scout Drone pointing downward toward Bastion
        ctx.fillStyle = e.hitFlash > 0 ? '#FFFFFF' : '#F43F5E';
        ctx.beginPath();
        ctx.moveTo(0, e.r + 2);
        ctx.lineTo(-e.r, -e.r + 2);
        ctx.lineTo(0, -e.r + 7);
        ctx.lineTo(e.r, -e.r + 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FECDD3';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // HP Bar when damaged or boss
      if (e.hp < e.maxHp || e.kind === 'boss') {
        const bw = e.kind === 'boss' ? 52 : 24;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.fillRect(-bw / 2, -e.r - 11, bw, 4);
        ctx.fillStyle = e.kind === 'boss' ? '#FACC15' : '#38BDF8';
        ctx.fillRect(-bw / 2, -e.r - 11, bw * Math.max(0, e.hp / e.maxHp), 4);
      }
      ctx.restore();
    }

    // Bastion Platform & Rotating Prism Turret
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, H - 36, W, 36);
    ctx.strokeStyle = '#1E3A8A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, H - 36);
    ctx.lineTo(W, H - 36);
    ctx.stroke();

    ctx.save();
    ctx.translate(TURRET_X, TURRET_Y);
    ctx.rotate(angleRef.current);

    // Subtle aim guide line when not firing
    if (!(autoBeamRef.current || keysRef.current.fire)) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(20, 0);
      ctx.lineTo(150, 0);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Twin laser emitter barrel
    ctx.fillStyle = '#1E293B';
    ctx.strokeStyle = overdriveRef.current > 0 ? '#FACC15' : '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(0, -7, 22, 14, 4);
    ctx.fill();
    ctx.stroke();

    // Emitter lens
    ctx.fillStyle = overdriveRef.current > 0 ? '#FEF08A' : '#22D3EE';
    ctx.beginPath();
    ctx.arc(21, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Turret core dome
    ctx.fillStyle = '#0EA5E9';
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Top Wave HUD Banner
    if (bannerTimerRef.current > 0) {
      ctx.fillStyle = 'rgba(2, 8, 20, 0.72)';
      ctx.beginPath();
      ctx.roundRect(36, 48, W - 72, 26, 8);
      ctx.fill();
      ctx.fillStyle = '#67E8F9';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(bannerRef.current, W / 2, 61);
    }

    particlesRef.current.draw(ctx);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true;
      }
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        keysRef.current.right = true;
      }
      if (e.key === 'z' || e.key === 'Z') {
        keysRef.current.fire = true;
      }
      if (e.key === 'x' || e.key === 'X' || e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        if (stateRef.current === 'PLAYING') e.preventDefault();
        triggerOverdrive();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
      if (e.key === 'z' || e.key === 'Z') keysRef.current.fire = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerOverdrive]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        const cfg = diffRef.current;
        const wNum = waveRef.current;

        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        if (shockwaveRef.current > 0) shockwaveRef.current = Math.max(0, shockwaveRef.current - dt);
        if (bannerTimerRef.current > 0) bannerTimerRef.current = Math.max(0, bannerTimerRef.current - dt);
        if (overdriveRef.current > 0) {
          overdriveRef.current = Math.max(0, overdriveRef.current - dt);
          setOverdriveLeft(Number(overdriveRef.current.toFixed(1)));
        }

        particlesRef.current.update(dt);

        // Rotate turret via keys or joystick
        if (Math.abs(joyVecRef.current.x) > 0.12 || Math.abs(joyVecRef.current.y) > 0.12) {
          const jx = joyVecRef.current.x;
          const jy = Math.min(-0.18, joyVecRef.current.y);
          const targetA = clampAngle(Math.atan2(jy, jx));
          angleRef.current += (targetA - angleRef.current) * Math.min(1, 14 * dt);
        } else {
          const rotDir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
          angleRef.current = clampAngle(angleRef.current + rotDir * 2.55 * dt);
        }

        // Move drifting Crystal Prisms
        for (const p of prismsRef.current) {
          p.phase += p.speed * dt;
          p.rot += 1.4 * dt;
          p.x = Math.max(32, Math.min(W - 32, p.baseX + Math.sin(p.phase) * p.ampX));
          if (p.litTimer > 0) p.litTimer = Math.max(0, p.litTimer - dt);
        }

        // Spawn wave enemies gradually
        if (waveKillsLeftRef.current > enemiesRef.current.length && wNum % 3 !== 0) {
          spawnTimerRef.current -= dt;
          if (spawnTimerRef.current <= 0) {
            spawnTimerRef.current = Math.max(0.55, 1.45 - wNum * 0.08 - cfg.speedScale * 0.15);
            const roll = Math.random();
            const kind: EnemyKind =
              roll < 0.28 + Math.min(0.25, wNum * 0.03)
                ? 'sentinel'
                : roll < 0.62
                  ? 'orbiter'
                  : 'scout';
            const sx = 28 + Math.random() * (W - 56);
            const baseHp = kind === 'sentinel' ? 68 + wNum * 12 : kind === 'orbiter' ? 42 + wNum * 8 : 30 + wNum * 6;
            const hp = Math.round(baseHp * (0.85 + cfg.spawnScale * 0.15));
            enemiesRef.current.push({
              id: nextIdRef.current++,
              kind,
              x: sx,
              y: -18,
              vx: kind === 'orbiter' ? (Math.random() > 0.5 ? 1 : -1) * (54 + wNum * 4) : (Math.random() - 0.5) * 28,
              vy: (kind === 'sentinel' ? 24 : kind === 'orbiter' ? 30 : 40 + wNum * 2.5) * cfg.speedScale,
              r: kind === 'sentinel' ? 14 : 11,
              hp,
              maxHp: hp,
              shieldAngle: 0,
              fireCd: 1.4 + Math.random() * 1.4,
              phase: Math.random() * Math.PI * 2,
              hitFlash: 0,
            });
          }
        }

        // Cast Continuous Sweeping Laser Beam & Refracted Prism Sub-Beams
        beamsRef.current = [];
        const firing = autoBeamRef.current || keysRef.current.fire;
        if (firing) {
          const isOD = overdriveRef.current > 0;
          const beamColor = isOD ? '#FACC15' : '#22D3EE';
          const beamWidth = isOD ? 8.5 : 4.2;
          const mainDx = Math.cos(angleRef.current);
          const mainDy = Math.sin(angleRef.current);
          const startX = TURRET_X + mainDx * 22;
          const startY = TURRET_Y + mainDy * 22;
          const maxLen = 480;

          let hitDist = maxLen;
          let hitPrism: CrystalPrism | null = null;
          let hitEnemy: EnemyUnit | null = null;
          let hitMine: PlasmaMine | null = null;

          // Check prisms first (primary beam splits into 3 refracted beams at crystal!)
          for (const p of prismsRef.current) {
            const t = rayCircleHit(startX, startY, mainDx, mainDy, p.x, p.y, p.r, hitDist);
            if (t !== null && t < hitDist) {
              hitDist = t;
              hitPrism = p;
              hitEnemy = null;
              hitMine = null;
            }
          }

          if (!isOD) {
            for (const m of minesRef.current) {
              const t = rayCircleHit(startX, startY, mainDx, mainDy, m.x, m.y, m.r + 3, hitDist);
              if (t !== null && t < hitDist) {
                hitDist = t;
                hitMine = m;
                hitPrism = null;
                hitEnemy = null;
              }
            }
            for (const e of enemiesRef.current) {
              const t = rayCircleHit(startX, startY, mainDx, mainDy, e.x, e.y, e.r + 2, hitDist);
              if (t !== null && t < hitDist) {
                hitDist = t;
                hitEnemy = e;
                hitPrism = null;
                hitMine = null;
              }
            }
          } else {
            // Hyper-Beam Overdrive pierces EVERY enemy and mine along the full beam (or up to Prism)!
            for (const m of minesRef.current) {
              const t = rayCircleHit(startX, startY, mainDx, mainDy, m.x, m.y, m.r + 6, hitDist);
              if (t !== null) {
                m.hp -= 240 * dt;
              }
            }
            for (const e of enemiesRef.current) {
              const t = rayCircleHit(startX, startY, mainDx, mainDy, e.x, e.y, e.r + 5, hitDist);
              if (t !== null) {
                e.hp -= 195 * dt;
                e.hitFlash = 0.08;
              }
            }
          }

          const endX = startX + mainDx * hitDist;
          const endY = startY + mainDy * hitDist;
          beamsRef.current.push({
            x1: startX,
            y1: startY,
            x2: endX,
            y2: endY,
            color: beamColor,
            width: beamWidth,
            isRefracted: false,
          });

          const applyRayDamage = (
            ox: number,
            oy: number,
            dx: number,
            dy: number,
            isRefracted: boolean
          ) => {
            let bestT = 380;
            let eHit: EnemyUnit | null = null;
            let mHit: PlasmaMine | null = null;

            for (const m of minesRef.current) {
              const t = rayCircleHit(ox, oy, dx, dy, m.x, m.y, m.r + 4, bestT);
              if (t !== null && t < bestT) {
                bestT = t;
                mHit = m;
                eHit = null;
              }
            }
            for (const e of enemiesRef.current) {
              const t = rayCircleHit(ox, oy, dx, dy, e.x, e.y, e.r + 2, bestT);
              if (t !== null && t < bestT) {
                bestT = t;
                eHit = e;
                mHit = null;
              }
            }

            if (mHit) {
              mHit.hp -= (isRefracted ? 150 : 110) * dt;
            } else if (eHit) {
              let dmgMult = isRefracted ? 1.7 : 1.0;
              if (eHit.kind === 'sentinel' && !isRefracted && !isOD) {
                // Direct frontal beam hits Sentinel's Aegis Shield; flank via Prism for 2x damage!
                const toTurretX = TURRET_X - eHit.x;
                const toTurretY = TURRET_Y - eHit.y;
                const len = Math.hypot(toTurretX, toTurretY) || 1;
                const dot = (-dx * toTurretX - dy * toTurretY) / len;
                if (dot > 0.4) dmgMult = 0.32;
              } else if (eHit.kind === 'sentinel' && isRefracted) {
                dmgMult = 2.1;
              } else if (eHit.kind === 'boss' && !isOD) {
                const hitAng = Math.atan2(oy + dy * bestT - eHit.y, ox + dx * bestT - eHit.x);
                const normDiff1 = Math.abs(Math.atan2(Math.sin(hitAng - (eHit.shieldAngle + 0.34 * Math.PI)), Math.cos(hitAng - (eHit.shieldAngle + 0.34 * Math.PI))));
                const normDiff2 = Math.abs(Math.atan2(Math.sin(hitAng - (eHit.shieldAngle + 1.34 * Math.PI)), Math.cos(hitAng - (eHit.shieldAngle + 1.34 * Math.PI))));
                if (normDiff1 < 0.34 * Math.PI || normDiff2 < 0.34 * Math.PI) {
                  dmgMult = 0.38;
                }
              }

              eHit.hp -= 105 * dmgMult * dt;
              eHit.hitFlash = 0.06;
              if (Math.random() < 0.32) {
                particlesRef.current.burst(
                  ox + dx * bestT,
                  oy + dy * bestT,
                  isRefracted ? '#34D399' : dmgMult < 0.5 ? '#FACC15' : '#22D3EE',
                  2,
                  55
                );
              }
            }
            return { bestT, hitSomething: Boolean(eHit || mHit) };
          };

          if (hitPrism) {
            hitPrism.litTimer = 0.1;
            // Refract beam into 3 split beams: left flank, straight/upward lock, right flank!
            const subAngles = [-Math.PI * 0.72, -Math.PI * 0.5, -Math.PI * 0.28];
            const enemiesSorted = [...enemiesRef.current].sort(
              (a, b) => Math.hypot(a.x - hitPrism!.x, a.y - hitPrism!.y) - Math.hypot(b.x - hitPrism!.x, b.y - hitPrism!.y)
            );
            for (let si = 0; si < 3; si++) {
              let subAng = subAngles[si];
              if (enemiesSorted[si]) {
                subAng = Math.atan2(enemiesSorted[si].y - hitPrism.y, enemiesSorted[si].x - hitPrism.x);
              }
              const sdx = Math.cos(subAng);
              const sdy = Math.sin(subAng);
              const res = applyRayDamage(hitPrism.x, hitPrism.y, sdx, sdy, true);
              beamsRef.current.push({
                x1: hitPrism.x,
                y1: hitPrism.y,
                x2: hitPrism.x + sdx * res.bestT,
                y2: hitPrism.y + sdy * res.bestT,
                color: si === 1 ? '#34D399' : '#A7F3D0',
                width: isOD ? 6 : 3.4,
                isRefracted: true,
              });
            }
          } else if (hitMine && !isOD) {
            hitMine.hp -= 140 * dt;
            if (Math.random() < 0.35) particlesRef.current.burst(endX, endY, '#FB7185', 2, 50);
          } else if (hitEnemy && !isOD) {
            applyRayDamage(startX, startY, mainDx, mainDy, false);
          }

          sfxTickRef.current -= dt;
          if (sfxTickRef.current <= 0 && (hitPrism || hitEnemy || hitMine)) {
            sfxTickRef.current = 0.14;
            sound.playLaser();
          }
        }

        // Update Enemies & Check Kills / Bastion Breaches
        const remainingEnemies: EnemyUnit[] = [];
        for (const e of enemiesRef.current) {
          if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
          e.phase += dt;

          if (e.hp <= 0) {
            const pts = e.kind === 'boss' ? 280 : e.kind === 'sentinel' ? 65 : 35;
            scoreRef.current += pts;
            setScore(scoreRef.current);
            if (overdriveRef.current <= 0) {
              chargeRef.current = Math.min(100, chargeRef.current + (e.kind === 'boss' ? 40 : 14));
              setCharge(Math.round(chargeRef.current));
            }
            waveKillsLeftRef.current = Math.max(0, waveKillsLeftRef.current - 1);
            sound.playBreak();
            haptics.impact();
            particlesRef.current.burst(
              e.x,
              e.y,
              e.kind === 'boss' ? '#F97316' : e.kind === 'sentinel' ? '#A855F7' : '#22D3EE',
              e.kind === 'boss' ? 26 : 12,
              125
            );
            continue;
          }

          if (e.kind === 'boss') {
            e.x += e.vx * dt;
            if (e.x < 42 || e.x > W - 42) e.vx *= -1;
            e.shieldAngle += (1.35 + cfg.speedScale * 0.25) * dt;
            e.fireCd -= dt;
            if (e.fireCd <= 0) {
              e.fireCd = Math.max(0.9, 1.9 - cfg.speedScale * 0.35);
              for (const off of [-0.28, 0, 0.28]) {
                const ang = Math.atan2(TURRET_Y - e.y, TURRET_X - e.x) + off;
                const spd = 92 + cfg.speedScale * 22;
                minesRef.current.push({
                  x: e.x,
                  y: e.y + 18,
                  vx: Math.cos(ang) * spd,
                  vy: Math.sin(ang) * spd,
                  r: 5.5,
                  hp: 10,
                });
              }
            }
          } else {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
            if (e.x < 22 || e.x > W - 22) {
              e.vx *= -1;
              e.x = Math.max(22, Math.min(W - 22, e.x));
            }
            e.fireCd -= dt;
            if (e.fireCd <= 0 && e.y > 40 && e.y < TURRET_Y - 110) {
              e.fireCd = Math.max(1.8, 3.3 - wNum * 0.12 - cfg.speedScale * 0.35);
              const ang = Math.atan2(TURRET_Y - e.y, TURRET_X - e.x);
              const spd = 82 + cfg.speedScale * 20;
              minesRef.current.push({
                x: e.x,
                y: e.y + e.r,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: 5,
                hp: 8,
              });
            }
          }

          // Check Bastion Dome breach
          if (Math.hypot(e.x - TURRET_X, e.y - TURRET_Y) < BASTION_R + e.r - 4 || e.y > H - 38) {
            if (invulnRef.current <= 0) {
              heartsRef.current -= 1;
              setHearts(heartsRef.current);
              invulnRef.current = 1.4;
              sound.playError();
              haptics.error();
              particlesRef.current.burst(e.x, e.y, '#F43F5E', 16, 110);
              if (heartsRef.current <= 0) {
                finishGame(waveRef.current >= 4 || scoreRef.current >= 420);
                break;
              }
            }
            waveKillsLeftRef.current = Math.max(0, waveKillsLeftRef.current - 1);
            continue;
          }

          remainingEnemies.push(e);
        }
        enemiesRef.current = remainingEnemies;

        // Update Plasma Mines
        const nextMines: PlasmaMine[] = [];
        for (const m of minesRef.current) {
          if (m.hp <= 0) {
            scoreRef.current += 15;
            setScore(scoreRef.current);
            if (overdriveRef.current <= 0) {
              chargeRef.current = Math.min(100, chargeRef.current + 8);
              setCharge(Math.round(chargeRef.current));
            }
            particlesRef.current.burst(m.x, m.y, '#FB7185', 6, 75);
            continue;
          }
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (Math.hypot(m.x - TURRET_X, m.y - TURRET_Y) < BASTION_R) {
            if (invulnRef.current <= 0) {
              heartsRef.current -= 1;
              setHearts(heartsRef.current);
              invulnRef.current = 1.3;
              sound.playError();
              haptics.error();
              particlesRef.current.burst(m.x, m.y, '#F43F5E', 14, 95);
              if (heartsRef.current <= 0) {
                finishGame(waveRef.current >= 4 || scoreRef.current >= 420);
                break;
              }
            }
            continue;
          }
          if (m.y < H + 12 && m.x > -15 && m.x < W + 15) {
            nextMines.push(m);
          }
        }
        minesRef.current = nextMines;

        // Advance wave when all wave enemies cleared
        if (stateRef.current === 'PLAYING' && waveKillsLeftRef.current <= 0 && enemiesRef.current.length === 0) {
          scoreRef.current += 80;
          setScore(scoreRef.current);
          sound.playScore();
          setupWave(wNum + 1);
        }
      }

      draw();
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [draw, finishGame, setupWave]);

  return (
    <GameLayout
      gameId="laservanguard"
      gameState={gameState}
      score={score}
      gameScoreLabel={`Wave ${wave}`}
      won={wave >= 4 || score >= 420}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5 text-xs font-mono">
          <span className="text-cyan-300 font-bold">W{wave}</span>
          <span className="flex items-center gap-0.5 text-rose-400">
            {Array.from({ length: 4 }).map((_, i) => (
              <Heart
                key={i}
                className={`w-3.5 h-3.5 ${i < hearts ? 'fill-rose-500 text-rose-500' : 'text-slate-700'}`}
              />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2.5 select-none">
        <div className="w-full max-w-[340px] flex items-center justify-between px-1 text-[11px] font-mono">
          <span className="text-slate-300 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            Prism Charge
          </span>
          <div className="w-32 h-2 rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all ${
                overdriveLeft > 0
                  ? 'bg-amber-400 animate-pulse'
                  : charge >= 100
                    ? 'bg-emerald-400 animate-pulse'
                    : 'bg-cyan-400'
              }`}
              style={{ width: `${overdriveLeft > 0 ? Math.min(100, (overdriveLeft / 4.6) * 100) : Math.min(100, charge)}%` }}
            />
          </div>
          {overdriveLeft > 0 ? (
            <span className="text-amber-300 font-bold flex items-center gap-0.5">
              <Flame className="w-3 h-3" />
              {overdriveLeft}s
            </span>
          ) : (
            <span className="text-cyan-300 font-bold tabular-nums">{charge}%</span>
          )}
        </div>

        <canvas
          ref={canvasRef}
          onPointerDown={(e) => aimAtPointer(e.clientX, e.clientY, e.currentTarget)}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'touch') {
              aimAtPointer(e.clientX, e.clientY, e.currentTarget);
            }
          }}
          className="w-full max-w-[340px] aspect-[340/410] rounded-2xl border border-cyan-500/40 shadow-xl touch-none"
        />

        <div className="w-full max-w-[340px] flex items-center justify-between gap-2.5">
          {settings.controlMode === 'joystick' ? (
            <VirtualJoystick
              size={104}
              label="Aim Beam"
              onChange={(vec) => {
                joyVecRef.current = vec;
              }}
            />
          ) : (
            <div className="flex gap-2">
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.left = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  keysRef.current.left = false;
                }}
                className="w-16 h-12 rounded-xl bg-slate-800 active:bg-cyan-600 text-white flex items-center justify-center cursor-pointer"
                aria-label="Sweep Beam Left"
              >
                <ArrowLeft className="w-5 h-5" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.right = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  keysRef.current.right = false;
                }}
                className="w-16 h-12 rounded-xl bg-slate-800 active:bg-cyan-600 text-white flex items-center justify-center cursor-pointer"
                aria-label="Sweep Beam Right"
              >
                <ArrowRight className="w-5 h-5" />
              </HoldButton>
            </div>
          )}

          <div className="flex-1 flex flex-col gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                triggerOverdrive();
              }}
              disabled={charge < 100 || overdriveLeft > 0}
              className={`min-h-[42px] rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer touch-none transition-all ${
                charge >= 100 && overdriveLeft <= 0
                  ? 'bg-gradient-to-r from-cyan-500 to-amber-400 text-slate-950 shadow-lg shadow-cyan-500/30 active:scale-95'
                  : 'bg-slate-800 text-slate-500 border border-slate-700'
              }`}
            >
              <Zap className="w-4 h-4" />
              {overdriveLeft > 0
                ? `HYPER-BEAM ${overdriveLeft}s`
                : charge >= 100
                  ? 'OVERDRIVE (X)'
                  : `Charge ${charge}%`}
            </button>
            <div className="flex items-center gap-1.5">
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.fire = true;
                  haptics.tap();
                }}
                onHoldEnd={() => {
                  keysRef.current.fire = false;
                }}
                className="flex-1 min-h-[38px] rounded-xl bg-cyan-600 active:bg-cyan-500 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Beam (Z)
              </HoldButton>
              <button
                type="button"
                onClick={() => setAutoBeam((v) => !v)}
                className={`px-2 min-h-[38px] rounded-xl border text-[11px] font-semibold cursor-pointer ${
                  autoBeam
                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                    : 'bg-slate-900 border-slate-800 text-slate-400'
                }`}
              >
                {autoBeam ? 'Auto' : 'Man'}
              </button>
              <ControlModeToggle compact />
            </div>
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
