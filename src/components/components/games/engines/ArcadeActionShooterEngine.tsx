import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Crosshair, Heart, Shield, Zap } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { GameId, SessionRewardSummary } from '../../../types';
import { getDifficultyConfig } from '../../../utils/difficulty';
import { haptics } from '../../../utils/haptics';
import { HoldButton } from '../../../utils/multiTouch';
import { ParticleSystem } from '../../../utils/particles';
import { sound } from '../../../utils/sound';
import { ControlModeToggle, JoystickVector, VirtualJoystick } from '../../ui/VirtualJoystick';
import { GameLayout, PlayState } from '../GameLayout';

type ActionVariant =
  | 'vertical'
  | 'mech2d'
  | 'emp_swarm'
  | 'sidescroll'
  | 'sniper'
  | 'orbit360'
  | 'homing'
  | 'chargebeam'
  | 'graze';

interface ActionTheme {
  variant: ActionVariant;
  bg: string;
  grid: string;
  ship: string;
  trim: string;
  laser: string;
  enemyA: string;
  enemyB: string;
  boss: string;
  hint: string;
}

const ACTION_THEMES: Record<string, ActionTheme> = {
  mecharena: {
    variant: 'mech2d',
    bg: '#130910',
    grid: '#4C0519',
    ship: '#F43F5E',
    trim: '#FDE047',
    laser: '#38BDF8',
    enemyA: '#FB923C',
    enemyB: '#818CF8',
    boss: '#EF4444',
    hint: '360° Mech Combat • Dash (X) for Boost & Cover',
  },
  botswarm: {
    variant: 'emp_swarm',
    bg: '#090B1C',
    grid: '#312E81',
    ship: '#6366F1',
    trim: '#67E8F9',
    laser: '#A5B4FC',
    enemyA: '#10B981',
    enemyB: '#F59E0B',
    boss: '#EC4899',
    hint: 'Chain-Shock Hive Bots • Trigger EMP Wave (X)',
  },
  turboblaster: {
    variant: 'sidescroll',
    bg: '#1C0904',
    grid: '#9A3412',
    ship: '#F97316',
    trim: '#FEF08A',
    laser: '#FACC15',
    enemyA: '#38BDF8',
    enemyB: '#EF4444',
    boss: '#A855F7',
    hint: 'Lava Canyon Jet • Dodge Geysers & Fire Heat Nova (X)',
  },
  neonsniper: {
    variant: 'sniper',
    bg: '#05140F',
    grid: '#064E3B',
    ship: '#10B981',
    trim: '#A7F3D0',
    laser: '#34D399',
    enemyA: '#F43F5E',
    enemyB: '#38BDF8',
    boss: '#FACC15',
    hint: 'Snipe Targets Before Lock-On • Focus (X) for Slow-Mo',
  },
  orbitdefense: {
    variant: 'orbit360',
    bg: '#061224',
    grid: '#0369A1',
    ship: '#0EA5E9',
    trim: '#BAE6FD',
    laser: '#7DD3FC',
    enemyA: '#F59E0B',
    enemyB: '#EC4899',
    boss: '#EF4444',
    hint: '360° Orbital Turret Ring',
  },
  plasmasiege: {
    variant: 'chargebeam',
    bg: '#180715',
    grid: '#831843',
    ship: '#EC4899',
    trim: '#FBCFE8',
    laser: '#F472B6',
    enemyA: '#38BDF8',
    enemyB: '#FACC15',
    boss: '#F43F5E',
    hint: 'Tap Twin Bolts • Hold FIRE (>45%) to Shatter Shields!',
  },
  cosmicraid: {
    variant: 'graze',
    bg: '#0D061A',
    grid: '#581C87',
    ship: '#A855F7',
    trim: '#E9D5FF',
    laser: '#C084FC',
    enemyA: '#FB7185',
    enemyB: '#22D3EE',
    boss: '#F59E0B',
    hint: 'Graze Enemy Rings to Charge Score',
  },
};

const W = 340;
const H = 410;
const SHIP_Y = H - 44;

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  friendly: boolean;
  color: string;
  homing?: boolean;
  pierce?: boolean;
  grazed?: boolean;
}

interface Enemy {
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  r: number;
  isBoss: boolean;
  shootCd: number;
  color: string;
  grazed?: boolean;
  sniperKind?: 'drone' | 'sniper' | 'heavy' | 'boss' | 'crate';
  bossVariant?: 'gunship' | 'phantom' | 'titan';
  mechKind?: 'saw' | 'rocketeer' | 'shield' | 'titan';
  botKind?: 'swarmer' | 'splitter' | 'suppressor' | 'mini';
  plasmaKind?: 'interceptor' | 'prism' | 'striker' | 'boss';
  shielded?: boolean;
  phaseTimer?: number;
  laserCharge?: number;
  laserX?: number;
  lockPct?: number;
  lockRate?: number;
}

interface Pod {
  x: number;
  y: number;
  vy: number;
  kind: '3x' | 'shield' | 'overdrive' | 'repair';
  rot: number;
}

export function ArcadeActionShooterEngine({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch } = useApp();
  const theme = ACTION_THEMES[gameId] ?? ACTION_THEMES.mecharena;
  const v = theme.variant;
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [wave, setWave] = useState(1);
  const [hearts, setHearts] = useState(3);
  const [autoFire, setAutoFire] = useState(v !== 'sniper' && v !== 'chargebeam');
  const [activePod, setActivePod] = useState<string | null>(null);
  const [sniperAmmo, setSniperAmmo] = useState(6);
  const [sniperCombo, setSniperCombo] = useState(1);
  const [focusPct, setFocusPct] = useState(100);
  const [focusActive, setFocusActive] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [specialCharge, setSpecialCharge] = useState(v === 'mech2d' ? 100 : 40);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const autoFireRef = useRef(autoFire);
  autoFireRef.current = autoFire;

  // Player states covering 2D mech, side-scroll jet, orbit turret, sniper scope, and vertical ship
  const shipXRef = useRef(W / 2);
  const shipYRef = useRef(v === 'mech2d' ? H * 0.72 : v === 'sidescroll' ? H / 2 : SHIP_Y);
  const aimAngleRef = useRef(-Math.PI / 2);
  const scopePosRef = useRef({ x: W / 2, y: H / 2 });
  const sniperAmmoRef = useRef(6);
  const sniperReloadRef = useRef(0);
  const sniperComboRef = useRef(1);
  const focusMeterRef = useRef(1);
  const focusTimerRef = useRef(0);
  const sniperFlashRef = useRef(0);
  const sniperTracerRef = useRef<{ x: number; y: number; ttl: number; crit: boolean } | null>(null);
  const shipVxRef = useRef(0);
  const shipVyRef = useRef(0);
  const shipTiltRef = useRef(0);
  const chargeRef = useRef(0);
  const beamFlashRef = useRef(0);
  const empArcsRef = useRef<{ x1: number; y1: number; x2: number; y2: number; ttl: number }[]>([]);
  const specialChargeRef = useRef(v === 'mech2d' ? 100 : 40);
  const mechDashTimerRef = useRef(0);
  const mechShotCountRef = useRef(0);
  const mechTrailRef = useRef<{ x: number; y: number; ang: number; ttl: number }[]>([]);
  const shockRingRef = useRef<{ x: number; y: number; r: number; maxR: number; color: string }[]>([]);
  const geysersRef = useRef<{ x: number; warn: number; active: number; w: number }[]>([]);
  const geyserCdRef = useRef(2.8);

  const keysRef = useRef({ left: false, right: false, up: false, down: false, fire: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const dragPosRef = useRef<{ x: number; y: number } | null>(null);

  const bulletsRef = useRef<Bullet[]>([]);
  const enemiesRef = useRef<Enemy[]>([]);
  const podsRef = useRef<Pod[]>([]);
  const particlesRef = useRef(new ParticleSystem());

  const scoreRef = useRef(0);
  const waveRef = useRef(1);
  const heartsRef = useRef(3);
  const fireCdRef = useRef(0);
  const spreadTimerRef = useRef(0);
  const shieldTimerRef = useRef(0);
  const overdriveTimerRef = useRef(0);
  const invulnTimerRef = useRef(0);
  const podSpawnCdRef = useRef(3);
  const elapsedRef = useRef(0);
  const sessionRecordedRef = useRef(false);

  const spawnWave = useCallback(
    (wNum: number) => {
      const cfg = diffRef.current;
      const list: Enemy[] = [];

      if (v === 'orbit360') {
        const count = Math.min(12, 5 + wNum * 2);
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
          const dist = 210 + (i % 3) * 38;
          const isBoss = wNum % 3 === 0 && i === 0;
          list.push({
            x: W / 2 + Math.cos(ang) * dist,
            y: H / 2 + Math.sin(ang) * dist,
            vx: -Math.cos(ang) * (36 + wNum * 4) * cfg.speedScale,
            vy: -Math.sin(ang) * (36 + wNum * 4) * cfg.speedScale,
            hp: isBoss ? 6 + wNum : 1 + Math.floor(wNum / 4),
            maxHp: isBoss ? 6 + wNum : 1 + Math.floor(wNum / 4),
            r: isBoss ? 20 : 11,
            isBoss,
            shootCd: 99,
            color: isBoss ? theme.boss : i % 2 === 0 ? theme.enemyA : theme.enemyB,
          });
        }
      } else if (v === 'sidescroll') {
        const count = Math.min(10, 5 + wNum);
        for (let i = 0; i < count; i++) {
          const isBoss = wNum % 3 === 0 && i === count - 1;
          const hp = isBoss ? 10 + wNum * 2 : 1;
          list.push({
            x: W + 30 + i * 52,
            y: 55 + ((i * 73) % (H - 110)),
            vx: -(68 + wNum * 7) * cfg.speedScale,
            vy: (i % 2 === 0 ? 1 : -1) * 34,
            hp,
            maxHp: hp,
            r: isBoss ? 22 : 12,
            isBoss,
            shootCd: 1.4 + Math.random() * 1.4,
            color: isBoss ? theme.boss : i % 2 === 0 ? theme.enemyA : theme.enemyB,
          });
        }
      } else if (v === 'sniper') {
        const isBossWave = wNum >= 2 && wNum % 2 === 0;
        if (isBossWave) {
          const bossCycle: Array<'gunship' | 'phantom' | 'titan'> = ['gunship', 'phantom', 'titan'];
          const variant = bossCycle[(Math.floor(wNum / 2) - 1) % bossCycle.length];
          const isPhantom = variant === 'phantom';
          const isTitan = variant === 'titan';
          const bossHp = (isTitan ? 7 : isPhantom ? 4 : 5) + Math.floor(wNum / 2);
          list.push({
            x: W / 2,
            y: 78,
            vx: (isPhantom ? 98 : isTitan ? 46 : 70) * cfg.speedScale,
            vy: (isPhantom ? 40 : isTitan ? 14 : 18) * cfg.speedScale,
            hp: bossHp,
            maxHp: bossHp,
            r: isTitan ? 26 : isPhantom ? 21 : 23,
            isBoss: true,
            shootCd: isPhantom ? 3.7 : isTitan ? 4.7 : 4.2,
            color: isPhantom ? '#E879F9' : isTitan ? '#F97316' : theme.boss,
            sniperKind: 'boss',
            bossVariant: variant,
            phaseTimer: isPhantom ? 2.2 : undefined,
            lockPct: 0.14,
            lockRate: (1 / (isPhantom ? 3.7 : isTitan ? 4.7 : 4.2)) * cfg.spawnScale,
          });
        }
        const count = isBossWave ? 4 : Math.min(8, 4 + Math.floor(wNum * 0.9));
        for (let i = 0; i < count; i++) {
          const kind: Enemy['sniperKind'] = i % 3 === 0 ? 'drone' : i % 3 === 1 ? 'sniper' : wNum >= 2 ? 'heavy' : 'sniper';
          const isDrone = kind === 'drone';
          const isHeavy = kind === 'heavy';
          const hp = isHeavy ? 2 : 1;
          const lockDur = isDrone ? 5.2 : isHeavy ? 4.4 : 3.9;
          list.push({
            x: 42 + ((i * 67 + wNum * 29) % (W - 84)),
            y: 52 + ((i * 53) % (H - 155)),
            vx: (i % 2 === 0 ? 1 : -1) * (isDrone ? 98 : isHeavy ? 48 : 66) * cfg.speedScale,
            vy: ((i % 3) - 1) * (isDrone ? 52 : 30) * cfg.speedScale,
            hp,
            maxHp: hp,
            r: isDrone ? 12 : isHeavy ? 17 : 15,
            isBoss: false,
            shootCd: lockDur,
            color: isDrone ? '#FACC15' : isHeavy ? '#38BDF8' : theme.enemyA,
            sniperKind: kind,
            lockPct: (i % 3) * 0.12,
            lockRate: (1 / lockDur) * cfg.spawnScale,
          });
        }
        if (wNum >= 2) {
          list.push({
            x: 34,
            y: 66 + (wNum % 3) * 44,
            vx: 58 * cfg.speedScale,
            vy: 0,
            hp: 1,
            maxHp: 1,
            r: 13,
            isBoss: false,
            shootCd: 99,
            color: '#10B981',
            sniperKind: 'crate',
            lockPct: 0,
            lockRate: 0,
          });
        }
      } else if (v === 'mech2d') {
        const isBossWave = wNum % 2 === 0;
        const count = Math.min(11, 5 + wNum);
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          const isBoss = isBossWave && i === 0;
          const mKind: Enemy['mechKind'] = isBoss
            ? 'titan'
            : i % 3 === 0
              ? 'saw'
              : i % 3 === 1
                ? 'rocketeer'
                : 'shield';
          const hp = isBoss ? 14 + wNum * 3 : mKind === 'shield' ? 4 : mKind === 'rocketeer' ? 3 : 2;
          list.push({
            x: W / 2 + Math.cos(ang) * 132,
            y: 60 + Math.abs(Math.sin(ang)) * 112,
            vx: (Math.random() - 0.5) * (mKind === 'saw' ? 98 : mKind === 'shield' ? 46 : 64) * cfg.speedScale,
            vy: (Math.random() - 0.5) * 52 * cfg.speedScale,
            hp,
            maxHp: hp,
            r: isBoss ? 25 : mKind === 'shield' ? 16 : mKind === 'saw' ? 12 : 14,
            isBoss,
            shootCd: mKind === 'saw' ? 99 : isBoss ? 1.05 : 1.45 + Math.random() * 1.1,
            color: isBoss ? '#EF4444' : mKind === 'saw' ? theme.enemyA : mKind === 'shield' ? '#38BDF8' : theme.enemyB,
            mechKind: mKind,
            shielded: mKind === 'shield',
          });
        }
      } else {
        // Vertical modes: vertical, emp_swarm, homing, chargebeam, graze
        const isBossWave = v === 'chargebeam' ? wNum % 2 === 0 : wNum % 3 === 0;
        if (isBossWave) {
          const hp = Math.round((v === 'chargebeam' ? 16 + wNum * 4 : 14 + wNum * 3) * cfg.speedScale);
          list.push({
            x: W / 2,
            y: 66,
            vx: (v === 'chargebeam' ? 84 : 72) * cfg.speedScale,
            vy: 0,
            hp,
            maxHp: hp,
            r: v === 'chargebeam' ? 27 : 24,
            isBoss: true,
            shootCd: 0.9,
            color: theme.boss,
            plasmaKind: v === 'chargebeam' ? 'boss' : undefined,
            phaseTimer: 3.2,
            laserCharge: 0,
            laserX: W / 2,
          });
        }
        const count = isBossWave ? 5 : Math.min(11, 5 + Math.floor(wNum * 1.15));
        const cols = Math.min(5, count);
        for (let i = 0; i < count; i++) {
          const col = i % cols;
          const row = Math.floor(i / cols);
          const isSplitter = v === 'emp_swarm' && i % 3 === 1 && wNum >= 2;
          const isSuppressor = v === 'emp_swarm' && i % 4 === 2;
          const isShielded = v === 'chargebeam' && i % 3 === 1;
          const pKind: Enemy['plasmaKind'] = isShielded ? 'prism' : i % 2 === 0 ? 'interceptor' : 'striker';
          const hp = isShielded ? 3 : isSplitter ? 2 : wNum >= 3 && i % 3 === 0 ? 2 : 1;
          list.push({
            x: 54 + col * ((W - 108) / Math.max(1, cols - 1)),
            y: (isBossWave ? 114 : 44) + row * 34,
            vx: (38 + wNum * 5) * cfg.speedScale * (row % 2 === 0 ? 1 : -1),
            vy: (v === 'graze' ? 12 : v === 'chargebeam' ? 9 : 7) * cfg.speedScale,
            hp,
            maxHp: hp,
            r: hp > 1 ? 14 : 11,
            isBoss: false,
            shootCd: (v === 'graze' ? 0.9 : 1.25) + Math.random() * 1.5,
            color: isSplitter
              ? '#F59E0B'
              : isSuppressor
                ? '#22D3EE'
                : isShielded
                  ? '#38BDF8'
                  : i % 2 === 0
                    ? theme.enemyA
                    : theme.enemyB,
            botKind: isSplitter ? 'splitter' : isSuppressor ? 'suppressor' : 'swarmer',
            plasmaKind: v === 'chargebeam' ? pKind : undefined,
            shielded: isShielded,
          });
        }
      }

      enemiesRef.current = list;
      waveRef.current = wNum;
      setWave(wNum);
    },
    [theme.boss, theme.enemyA, theme.enemyB, v]
  );

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = waveRef.current >= 4 || scoreRef.current >= 450;
    sound.playExplosion();
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId,
      score: scoreRef.current,
      won,
      durationSeconds: elapsedRef.current,
    });
    setRewardSummary(summary);
  }, [gameId, recordGameSession]);

  const activateFocus = useCallback(() => {
    if (v !== 'sniper' || stateRef.current !== 'PLAYING') return;
    if (focusTimerRef.current > 0 || focusMeterRef.current < 0.35) return;
    focusTimerRef.current = 2.8 * focusMeterRef.current;
    focusMeterRef.current = 0;
    setFocusPct(0);
    setFocusActive(true);
    sound.playPowerUp();
    haptics.powerUp();
    particlesRef.current.popup(scopePosRef.current.x, scopePosRef.current.y - 24, 'FOCUS SLOW-MO!', '#6EE7B7');
  }, [v]);

  const fireActionShot = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (v === 'sniper') {
      if (sniperReloadRef.current > 0) return;
      if (sniperAmmoRef.current <= 0) {
        sniperReloadRef.current = 0.75;
        setReloading(true);
        sound.playTap();
        return;
      }
      sniperAmmoRef.current -= 1;
      setSniperAmmo(sniperAmmoRef.current);

      const sx = scopePosRef.current.x;
      const sy = scopePosRef.current.y;
      particlesRef.current.burst(sx, sy, '#34D399', 12, 105);
      sound.playLaser();
      haptics.impact();

      let hitTarget: Enemy | null = null;
      let isCrit = false;
      for (const e of enemiesRef.current) {
        if (e.hp > 0 && Math.hypot(e.x - sx, e.y - sy) <= e.r + 13) {
          hitTarget = e;
          isCrit = Math.hypot(e.x - sx, e.y - sy) <= e.r * 0.68;
          break;
        }
      }

      sniperTracerRef.current = { x: sx, y: sy, ttl: 0.18, crit: isCrit };

      if (hitTarget) {
        if (hitTarget.sniperKind === 'crate') {
          hitTarget.hp = 0;
          sniperAmmoRef.current = 6;
          sniperReloadRef.current = 0;
          setReloading(false);
          setSniperAmmo(6);
          focusMeterRef.current = 1;
          setFocusPct(100);
          if (heartsRef.current < 3) {
            heartsRef.current += 1;
            setHearts(heartsRef.current);
            particlesRef.current.popup(hitTarget.x, hitTarget.y, 'SUPPLY +1 HEART', '#6EE7B7');
          } else {
            scoreRef.current += 75;
            setScore(scoreRef.current);
            particlesRef.current.popup(hitTarget.x, hitTarget.y, 'SUPPLY +75', '#6EE7B7');
          }
          sound.playPowerUp();
          haptics.powerUp();
          particlesRef.current.burst(hitTarget.x, hitTarget.y, '#10B981', 16, 110);
        } else {
          // Interrupt enemy lock-on on any hit
          hitTarget.lockPct = 0;
          const dmg = isCrit ? 2 : 1;
          hitTarget.hp -= dmg;
          if (isCrit) {
            sniperComboRef.current = Math.min(4, sniperComboRef.current + 1);
            sniperAmmoRef.current = Math.min(6, sniperAmmoRef.current + 1);
            setSniperAmmo(sniperAmmoRef.current);
            focusMeterRef.current = Math.min(1, focusMeterRef.current + 0.25);
            setFocusPct(Math.round(focusMeterRef.current * 100));
          } else {
            focusMeterRef.current = Math.min(1, focusMeterRef.current + 0.12);
            setFocusPct(Math.round(focusMeterRef.current * 100));
          }
          setSniperCombo(sniperComboRef.current);

          if (hitTarget.hp <= 0) {
            const base = hitTarget.isBoss ? 140 : isCrit ? 60 : 35;
            const pts = base * sniperComboRef.current;
            scoreRef.current += pts;
            setScore(scoreRef.current);
            particlesRef.current.popup(
              hitTarget.x,
              hitTarget.y - 8,
              isCrit ? `HEADSHOT x${sniperComboRef.current} +${pts}` : `+${pts}`,
              isCrit ? '#FDE047' : '#A7F3D0'
            );
            particlesRef.current.burst(hitTarget.x, hitTarget.y, hitTarget.color, hitTarget.isBoss ? 22 : 14, 115);
            sound.playExplosion();
          } else {
            particlesRef.current.popup(hitTarget.x, hitTarget.y - 8, isCrit ? 'CRIT -2' : 'ARMOR HIT', '#BAE6FD');
            sound.playHit();
          }
        }
      } else {
        sniperComboRef.current = 1;
        setSniperCombo(1);
        sound.playError();
      }

      if (sniperAmmoRef.current <= 0 && sniperReloadRef.current <= 0) {
        sniperReloadRef.current = 0.75;
        setReloading(true);
      }
      return;
    }

    if (v === 'chargebeam') {
      const bx = shipXRef.current;
      const isNova = chargeRef.current >= 0.92;
      const charged = chargeRef.current >= 0.45;
      if (charged) {
        beamFlashRef.current = isNova ? 0.34 : 0.24;
        const laneHalf = isNova ? 30 : 18;
        const dmg = isNova ? 5 : 3;
        sound.playExplosion();
        haptics.impact();
        bulletsRef.current = bulletsRef.current.filter(
          (b) => b.friendly || Math.abs(b.x - bx) > laneHalf + 6
        );
        for (const e of enemiesRef.current) {
          if (e.hp > 0 && Math.abs(e.x - bx) < e.r + laneHalf) {
            if (e.shielded) {
              e.shielded = false;
              particlesRef.current.popup(e.x, e.y - 12, 'SHIELD SHATTER!', '#38BDF8');
            }
            e.hp -= dmg;
            specialChargeRef.current = Math.min(100, specialChargeRef.current + (isNova ? 14 : 10));
            setSpecialCharge(Math.round(specialChargeRef.current));
            particlesRef.current.burst(e.x, e.y, isNova ? '#FACC15' : '#F472B6', 12, 110);
            if (e.hp <= 0) {
              scoreRef.current += e.isBoss ? 190 : 40;
              setScore(scoreRef.current);
            }
          }
        }
        if (isNova) {
          particlesRef.current.popup(bx, shipYRef.current - 32, 'OVERCHARGE NOVA!', '#FDE047');
        }
      } else {
        sound.playLaser();
        bulletsRef.current.push(
          { x: bx - 8, y: shipYRef.current - 16, vx: 0, vy: -460, friendly: true, color: '#FBCFE8' },
          { x: bx + 8, y: shipYRef.current - 16, vx: 0, vy: -460, friendly: true, color: '#FBCFE8' }
        );
      }
      chargeRef.current = 0;
    }
  }, [v]);

  const triggerVariantSpecial = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (v === 'sniper') {
      activateFocus();
      return;
    }
    if (specialChargeRef.current < 100) return;

    if (v === 'mech2d') {
      specialChargeRef.current = 0;
      setSpecialCharge(0);
      mechDashTimerRef.current = 0.26;
      invulnTimerRef.current = Math.max(invulnTimerRef.current, 0.42);
      const startX = shipXRef.current;
      const startY = shipYRef.current;
      const ang = aimAngleRef.current;
      for (let t = 0; t < 3; t++) {
        mechTrailRef.current.push({
          x: startX + Math.cos(ang) * (t * 18),
          y: startY + Math.sin(ang) * (t * 18),
          ang,
          ttl: 0.25 + t * 0.05,
        });
      }
      shipXRef.current = Math.max(24, Math.min(W - 24, startX + Math.cos(ang) * 64));
      shipYRef.current = Math.max(30, Math.min(H - 30, startY + Math.sin(ang) * 64));
      shockRingRef.current.push({ x: shipXRef.current, y: shipYRef.current, r: 10, maxR: 88, color: '#38BDF8' });
      particlesRef.current.burst(shipXRef.current, shipYRef.current, '#38BDF8', 18, 145);
      // Kinetic slam breaks nearby enemy shields and damages foes!
      for (const e of enemiesRef.current) {
        if (e.hp > 0 && Math.hypot(e.x - shipXRef.current, e.y - shipYRef.current) <= 78 + e.r) {
          if (e.shielded) {
            e.shielded = false;
            particlesRef.current.popup(e.x, e.y - 12, 'SHIELD CRUSH!', '#38BDF8');
          }
          e.hp -= 2;
          particlesRef.current.burst(e.x, e.y, '#FACC15', 10, 110);
          if (e.hp <= 0) {
            scoreRef.current += e.isBoss ? 180 : 35;
            setScore(scoreRef.current);
          }
        }
      }
      sound.playPowerUp();
      haptics.impact();
    } else if (v === 'chargebeam') {
      specialChargeRef.current = 0;
      setSpecialCharge(0);
      shockRingRef.current.push({ x: shipXRef.current, y: shipYRef.current, r: 16, maxR: 430, color: '#F472B6' });
      bulletsRef.current = bulletsRef.current.filter((b) => b.friendly);
      for (const e of enemiesRef.current) {
        if (e.hp <= 0) continue;
        if (e.shielded) e.shielded = false;
        e.hp -= 2;
        particlesRef.current.burst(e.x, e.y, '#F472B6', 10, 100);
        if (e.hp <= 0) {
          scoreRef.current += e.isBoss ? 190 : 35;
        }
      }
      setScore(scoreRef.current);
      particlesRef.current.popup(shipXRef.current, shipYRef.current - 22, 'PLASMA PULSE!', '#FBCFE8');
      sound.playExplosion();
      haptics.win();
    } else if (v === 'emp_swarm') {
      specialChargeRef.current = 0;
      setSpecialCharge(0);
      shockRingRef.current.push({ x: shipXRef.current, y: shipYRef.current, r: 14, maxR: 420, color: '#67E8F9' });
      bulletsRef.current = bulletsRef.current.filter((b) => b.friendly);
      for (const e of enemiesRef.current) {
        if (e.hp <= 0) continue;
        e.hp -= 2;
        empArcsRef.current.push({ x1: shipXRef.current, y1: shipYRef.current, x2: e.x, y2: e.y, ttl: 0.28 });
        if (e.hp <= 0) {
          scoreRef.current += e.isBoss ? 150 : 30;
          particlesRef.current.burst(e.x, e.y, '#67E8F9', 12, 110);
        }
      }
      setScore(scoreRef.current);
      particlesRef.current.popup(shipXRef.current, shipYRef.current - 20, 'EMP SHOCKWAVE!', '#67E8F9');
      sound.playExplosion();
      haptics.win();
    } else if (v === 'sidescroll') {
      specialChargeRef.current = 0;
      setSpecialCharge(0);
      for (const vy of [-150, -75, 0, 75, 150]) {
        bulletsRef.current.push({
          x: shipXRef.current + 18,
          y: shipYRef.current,
          vx: 430,
          vy,
          friendly: true,
          color: '#FDE047',
        });
      }
      particlesRef.current.burst(shipXRef.current + 18, shipYRef.current, '#F97316', 18, 140);
      particlesRef.current.popup(shipXRef.current + 16, shipYRef.current - 16, 'HEAT NOVA!', '#FEF08A');
      sound.playExplosion();
      haptics.impact();
    }
  }, [activateFocus, v]);

  const startGame = useCallback(() => {
    shipXRef.current = v === 'sidescroll' ? 54 : W / 2;
    shipYRef.current = v === 'mech2d' ? H * 0.72 : v === 'sidescroll' ? H / 2 : SHIP_Y;
    aimAngleRef.current = -Math.PI / 2;
    scopePosRef.current = { x: W / 2, y: H / 2 };
    sniperAmmoRef.current = 6;
    sniperReloadRef.current = 0;
    sniperComboRef.current = 1;
    focusMeterRef.current = 1;
    focusTimerRef.current = 0;
    sniperFlashRef.current = 0;
    sniperTracerRef.current = null;
    shipVxRef.current = 0;
    shipVyRef.current = 0;
    shipTiltRef.current = 0;
    chargeRef.current = 0;
    beamFlashRef.current = 0;
    empArcsRef.current = [];
    specialChargeRef.current = v === 'mech2d' ? 100 : 40;
    mechDashTimerRef.current = 0;
    mechShotCountRef.current = 0;
    mechTrailRef.current = [];
    shockRingRef.current = [];
    geysersRef.current = [];
    geyserCdRef.current = 2.6;
    bulletsRef.current = [];
    podsRef.current = [];
    particlesRef.current.clear();

    scoreRef.current = 0;
    heartsRef.current = 3;
    spreadTimerRef.current = 0;
    shieldTimerRef.current = 0;
    overdriveTimerRef.current = 0;
    invulnTimerRef.current = 0.8;
    podSpawnCdRef.current = 3.5;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;

    setScore(0);
    setHearts(3);
    setSniperAmmo(6);
    setSniperCombo(1);
    setFocusPct(100);
    setFocusActive(false);
    setReloading(false);
    setSpecialCharge(specialChargeRef.current);
    setActivePod(null);
    setRewardSummary(null);
    spawnWave(1);
    sound.playTap();
    haptics.tap();
    setGameState('PLAYING');
  }, [spawnWave, v]);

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

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    const nebGrad = ctx.createRadialGradient(W * 0.5, H * 0.35, 16, W * 0.5, H * 0.45, 220);
    nebGrad.addColorStop(0, `${theme.grid}66`);
    nebGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = nebGrad;
    ctx.fillRect(0, 0, W, H);

    // Background Grid & Parallax Starfield
    ctx.strokeStyle = `${theme.grid}33`;
    ctx.lineWidth = 1;
    const offset = Math.floor(elapsedRef.current * 45) % 40;
    for (let y = offset; y < H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (let i = 0; i < 14; i++) {
      const sx = (i * 53 + 19) % W;
      const sy = ((i * 67 + elapsedRef.current * (22 + (i % 3) * 18)) % (H + 20)) - 10;
      ctx.fillRect(sx, sy, 2, 2);
    }

    if (v === 'orbit360') {
      // Planet Core at Center
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 42, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#0369A1';
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    if (v === 'sidescroll') {
      // Volcanic Magma Canyon Backdrop + Tectonic Ceiling/Floor + Erupting Geysers
      const lavaGrad = ctx.createLinearGradient(0, 0, 0, H);
      lavaGrad.addColorStop(0, '#2C0B05');
      lavaGrad.addColorStop(0.5, '#190704');
      lavaGrad.addColorStop(1, '#3B0E06');
      ctx.fillStyle = lavaGrad;
      ctx.fillRect(0, 0, W, H);

      const scroll = elapsedRef.current * 95;
      // Glowing magma floor & ceiling rivers
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(0, 0, W, 16);
      ctx.fillRect(0, H - 16, W, 16);
      ctx.fillStyle = '#FACC15';
      for (let i = 0; i < 8; i++) {
        const lx = ((i * 68 - scroll) % (W + 68) + (W + 68)) % (W + 68) - 34;
        ctx.fillRect(lx, 5, 22, 3);
        ctx.fillRect(lx + 14, H - 9, 24, 3);
      }

      // Jagged scrolling basalt walls
      ctx.fillStyle = '#431407';
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= W + 24; x += 24) {
        const yOff = 18 + Math.sin((x + scroll) * 0.04) * 7 + Math.cos((x + scroll) * 0.09) * 4;
        ctx.lineTo(x, yOff);
      }
      ctx.lineTo(W, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 24; x += 24) {
        const yOff = H - 18 - Math.cos((x + scroll) * 0.045) * 7 - Math.sin((x + scroll) * 0.08) * 4;
        ctx.lineTo(x, yOff);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Erupting Magma Geysers
      for (const g of geysersRef.current) {
        if (g.warn > 0) {
          ctx.fillStyle = `rgba(251, 146, 60, ${0.28 + 0.25 * Math.sin(elapsedRef.current * 24)})`;
          ctx.fillRect(g.x - g.w / 2, H - 56, g.w, 40);
          ctx.fillStyle = '#FEF08A';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('▲', g.x, H - 24);
        } else if (g.active > 0) {
          const mg = ctx.createLinearGradient(g.x - g.w / 2, 0, g.x + g.w / 2, 0);
          mg.addColorStop(0, 'rgba(234, 88, 12, 0.2)');
          mg.addColorStop(0.5, 'rgba(250, 204, 21, 0.92)');
          mg.addColorStop(1, 'rgba(234, 88, 12, 0.2)');
          ctx.fillStyle = mg;
          ctx.fillRect(g.x - g.w / 2, 22, g.w, H - 44);
        }
      }
    }

    if (v === 'emp_swarm') {
      // Cyber-Hive Hexagonal Grid Backdrop
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.16)';
      ctx.lineWidth = 1;
      for (let row = 0; row < 8; row++) {
        for (let col = 0; col < 7; col++) {
          const hx = col * 58 + (row % 2) * 29;
          const hy = ((row * 54 + elapsedRef.current * 26) % (H + 54)) - 27;
          ctx.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k * Math.PI) / 3;
            const px = hx + Math.cos(a) * 22;
            const py = hy + Math.sin(a) * 22;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.stroke();
        }
      }
    }

    if (v === 'chargebeam') {
      // Rich Cosmic Citadel & Nebula Space Backdrop for Plasma Siege
      const t = elapsedRef.current;
      const spaceGrad = ctx.createLinearGradient(0, 0, 0, H);
      spaceGrad.addColorStop(0, '#0E0419');
      spaceGrad.addColorStop(0.5, '#1B0726');
      spaceGrad.addColorStop(1, '#2D0A2E');
      ctx.fillStyle = spaceGrad;
      ctx.fillRect(0, 0, W, H);

      // Glowing Nebula Clouds
      for (const nb of [
        { x: W * 0.26, y: 110, r: 105, c: 'rgba(236, 72, 153, 0.14)' },
        { x: W * 0.78, y: 245, r: 115, c: 'rgba(56, 189, 248, 0.11)' },
        { x: W * 0.45, y: 340, r: 95, c: 'rgba(168, 85, 247, 0.12)' },
      ]) {
        const ng = ctx.createRadialGradient(nb.x, nb.y, 10, nb.x, nb.y, nb.r);
        ng.addColorStop(0, nb.c);
        ng.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.arc(nb.x, nb.y, nb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Rotating Orbital Citadel Reactor Ring in background
      ctx.save();
      ctx.translate(W / 2, H * 0.42);
      ctx.rotate(t * 0.25);
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([14, 10]);
      ctx.beginPath();
      ctx.arc(0, 0, 112, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Scrolling Space Citadel Side Conduits + Plasma Nodes
      ctx.fillStyle = '#1E0924';
      ctx.fillRect(0, 0, 14, H);
      ctx.fillRect(W - 14, 0, 14, H);
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.35)';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(14, H);
      ctx.moveTo(W - 14, 0);
      ctx.lineTo(W - 14, H);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const ny = ((i * 78 + t * 54) % (H + 60)) - 30;
        ctx.fillStyle = i % 2 === 0 ? '#F472B6' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(7, ny, 3, 0, Math.PI * 2);
        ctx.arc(W - 7, (ny + 39) % H, 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // High-speed starfield warp streaks
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 22; i++) {
        const sx = (i * 47 + 23) % (W - 36) + 18;
        const sy = ((i * 83 + t * (85 + (i % 3) * 45)) % (H + 24)) - 12;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy + 7 + (i % 3) * 4);
        ctx.stroke();
      }

      // Boss Sweeping Plasma Laser Telegraph / Active Beam
      for (const e of enemiesRef.current) {
        if (e.isBoss && (e.laserCharge ?? 0) > 0) {
          const lx = e.laserX ?? e.x;
          const lc = e.laserCharge ?? 0;
          if (lc < 1) {
            ctx.strokeStyle = `rgba(250, 204, 21, ${0.35 + lc * 0.5})`;
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.moveTo(lx, e.y + e.r);
            ctx.lineTo(lx, H);
            ctx.stroke();
            ctx.setLineDash([]);
          } else {
            ctx.fillStyle = 'rgba(244, 63, 94, 0.72)';
            ctx.fillRect(lx - 13, e.y + e.r, 26, H - e.y);
            ctx.fillStyle = '#FEF08A';
            ctx.fillRect(lx - 4, e.y + e.r, 8, H - e.y);
          }
        }
      }
    }

    if (v === 'mech2d') {
      // Cyber-Foundry Combat Arena: Metal Floor Plates, Central Reactor Core, Hazard Borders & Cover Bunkers
      const t = elapsedRef.current;
      ctx.fillStyle = '#110912';
      ctx.fillRect(0, 0, W, H);

      // Riveted Metal Floor Tiles
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx <= W; gx += 42) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, H);
        ctx.stroke();
      }
      for (let gy = 0; gy <= H; gy += 42) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }

      // Central Spinning Foundry Reactor Grate
      ctx.save();
      ctx.translate(W / 2, H * 0.56);
      const rg = ctx.createRadialGradient(0, 0, 6, 0, 0, 52);
      rg.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
      rg.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.rotate(t * 1.4);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
      ctx.lineWidth = 3;
      for (let f = 0; f < 4; f++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(28, 0);
        ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(W / 2, H * 0.56, 30, 0, Math.PI * 2);
      ctx.stroke();

      // Industrial Hazard Perimeter Frame
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, W - 16, H - 16);

      // Tactical Reinforced Steel Barricades (Cover!)
      for (const bx of [66, W - 118]) {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.roundRect(bx, 178, 52, 20, 4);
        ctx.fill();
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(bx + 3, 179, 46, 3.5);
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(bx + 6, 193, 40, 2.5);
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, 178, 52, 20);
      }

      // Dash afterimages
      for (const mt of mechTrailRef.current) {
        ctx.save();
        ctx.translate(mt.x, mt.y);
        ctx.rotate(mt.ang + Math.PI / 2);
        ctx.fillStyle = `rgba(56, 189, 248, ${Math.min(0.6, mt.ttl * 1.8)})`;
        ctx.beginPath();
        ctx.roundRect(-11, -10, 22, 20, 5);
        ctx.fill();
        ctx.restore();
      }
    }

    // Active Shockwave Rings
    for (const sr of shockRingRef.current) {
      const a = Math.max(0, 1 - sr.r / sr.maxR);
      ctx.strokeStyle = sr.color;
      ctx.globalAlpha = a;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(sr.x, sr.y, sr.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // EMP Chain Arcs (botswarm)
    for (const arc of empArcsRef.current) {
      ctx.strokeStyle = `rgba(165, 180, 252, ${Math.min(1, arc.ttl * 3)})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(arc.x1, arc.y1);
      ctx.lineTo((arc.x1 + arc.x2) / 2 + (Math.random() - 0.5) * 14, (arc.y1 + arc.y2) / 2);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
    }

    // Railbeam flash & On-canvas Charge Bar (plasmasiege)
    if (beamFlashRef.current > 0) {
      ctx.fillStyle = `rgba(244, 114, 182, ${Math.min(1, beamFlashRef.current * 4)})`;
      ctx.fillRect(shipXRef.current - 16, 0, 32, shipYRef.current);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(shipXRef.current - 5, 0, 10, shipYRef.current);
    }
    if (v === 'chargebeam') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(W / 2 - 48, H - 14, 96, 6);
      ctx.fillStyle = chargeRef.current >= 0.45 ? '#FDE047' : '#F472B6';
      ctx.fillRect(W / 2 - 48, H - 14, 96 * chargeRef.current, 6);
    }

    // Power Pods
    for (const pod of podsRef.current) {
      ctx.save();
      ctx.translate(pod.x, pod.y);
      ctx.rotate(Math.sin(pod.rot) * 0.25);
      const color =
        pod.kind === '3x'
          ? '#FACC15'
          : pod.kind === 'shield'
            ? '#22D3EE'
            : pod.kind === 'overdrive'
              ? '#A855F7'
              : '#10B981';
      ctx.strokeStyle = `${color}66`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        if (k === 0) ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
        else ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#061224';
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pod.kind === '3x' ? '3X' : pod.kind === 'shield' ? 'S' : pod.kind === 'overdrive' ? '⚡' : '+', 0, 0.5);
      ctx.restore();
    }

    // Animated Cyberpunk Rooftop Skyline backdrop for NeonSniper
    if (v === 'sniper') {
      const tNow = elapsedRef.current;
      const slowFactor = focusTimerRef.current > 0 ? 0.35 : 1;

      // Sweeping volumetric skyline searchlights
      const beams = [
        { ox: 64, phase: 0.4, speed: 0.75, color: 'rgba(16, 185, 129, 0.08)' },
        { ox: 196, phase: 2.1, speed: -0.62, color: 'rgba(56, 189, 248, 0.07)' },
        { ox: 288, phase: 4.0, speed: 0.55, color: 'rgba(232, 121, 249, 0.06)' },
      ];
      for (const bm of beams) {
        const ang = -Math.PI / 2 + Math.sin(tNow * bm.speed * slowFactor + bm.phase) * 0.48;
        ctx.fillStyle = bm.color;
        ctx.beginPath();
        ctx.moveTo(bm.ox, H - 90);
        ctx.lineTo(bm.ox + Math.cos(ang - 0.14) * 380, H - 90 + Math.sin(ang - 0.14) * 380);
        ctx.lineTo(bm.ox + Math.cos(ang + 0.14) * 380, H - 90 + Math.sin(ang + 0.14) * 380);
        ctx.closePath();
        ctx.fill();
      }

      // Multi-altitude neon hover-traffic speed trails
      for (let i = 0; i < 6; i++) {
        const dir = i % 2 === 0 ? 1 : -1;
        const spd = (55 + i * 24) * slowFactor;
        const laneY = 48 + i * 42;
        const rawX = (i * 97 + tNow * spd * dir) % (W + 80);
        const carX = dir > 0 ? rawX - 40 : W + 40 - ((i * 97 + tNow * spd) % (W + 80));
        const trailCol = i % 3 === 0 ? '#34D399' : i % 3 === 1 ? '#38BDF8' : '#FB7185';
        ctx.strokeStyle = `${trailCol}66`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(carX, laneY);
        ctx.lineTo(carX - dir * 24, laneY);
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(carX - 1, laneY - 1, 3, 2);
      }

      // Parallax cyber digital rain streaks
      ctx.fillStyle = focusTimerRef.current > 0 ? 'rgba(110, 231, 183, 0.25)' : 'rgba(52, 211, 153, 0.15)';
      for (let i = 0; i < 24; i++) {
        const rx = (i * 37 + 11) % W;
        const ry = ((i * 59 + tNow * (95 + (i % 4) * 28) * slowFactor) % (H + 24)) - 12;
        ctx.fillRect(rx, ry, 1.5, 9 + (i % 3) * 4);
      }

      const towers = [
        { x: 6, w: 46, h: 165, holo: false },
        { x: 58, w: 56, h: 215, holo: true },
        { x: 122, w: 44, h: 150, holo: false },
        { x: 174, w: 62, h: 235, holo: true },
        { x: 244, w: 48, h: 185, holo: false },
        { x: 298, w: 38, h: 145, holo: false },
      ];
      for (let ti = 0; ti < towers.length; ti++) {
        const t = towers[ti];
        const ty = H - t.h;
        ctx.fillStyle = '#071E17';
        ctx.fillRect(t.x, ty, t.w, t.h);
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.28)';
        ctx.lineWidth = 1;
        ctx.strokeRect(t.x, ty, t.w, t.h);
        // Blinking aviation beacon on rooftop antenna
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.beginPath();
        ctx.moveTo(t.x + t.w * 0.5, ty);
        ctx.lineTo(t.x + t.w * 0.5, ty - 14);
        ctx.stroke();
        const beaconOn = Math.sin(tNow * 4.5 + ti * 1.7) > 0;
        if (beaconOn) {
          ctx.fillStyle = ti % 2 === 0 ? '#FB7185' : '#34D399';
          ctx.beginPath();
          ctx.arc(t.x + t.w * 0.5, ty - 15, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Animated holographic billboard bar
        if (t.holo) {
          const pulse = 0.22 + 0.14 * Math.sin(tNow * 3.8 + ti);
          ctx.fillStyle = ti === 1 ? `rgba(56, 189, 248, ${pulse})` : `rgba(16, 185, 129, ${pulse})`;
          ctx.fillRect(t.x + 8, ty + 20, t.w - 16, 12);
          ctx.strokeStyle = ti === 1 ? 'rgba(125, 211, 252, 0.45)' : 'rgba(110, 231, 183, 0.45)';
          ctx.strokeRect(t.x + 8, ty + 20, t.w - 16, 12);
        }
        // Glowing tower windows with gentle flicker
        ctx.fillStyle = focusTimerRef.current > 0 ? 'rgba(52, 211, 153, 0.25)' : 'rgba(16, 185, 129, 0.14)';
        for (let wy = ty + 38; wy < H - 30; wy += 18) {
          for (let wx = t.x + 8; wx < t.x + t.w - 10; wx += 14) {
            if ((wx + wy) % 3 !== 0) ctx.fillRect(wx, wy, 7, 8);
          }
        }
      }
      if (focusTimerRef.current > 0) {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.09)';
        ctx.fillRect(0, 0, W, H);
      }
    }

    // Railgun tracer (neonsniper)
    if (v === 'sniper' && sniperTracerRef.current && sniperTracerRef.current.ttl > 0) {
      const tr = sniperTracerRef.current;
      const alpha = Math.min(1, tr.ttl / 0.18);
      ctx.save();
      ctx.strokeStyle = tr.crit ? `rgba(250, 204, 21, ${alpha})` : `rgba(52, 211, 153, ${alpha})`;
      ctx.lineWidth = tr.crit ? 4.5 : 3;
      ctx.beginPath();
      ctx.moveTo(W / 2, H);
      ctx.lineTo(tr.x, tr.y);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // Bullets
    for (const b of bulletsRef.current) {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.homing ? 4.5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies
    for (const e of enemiesRef.current) {
      ctx.save();
      ctx.translate(e.x, e.y);
      if (v === 'sniper') {
        if (e.sniperKind === 'crate') {
          ctx.fillStyle = '#065F46';
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(-12, -12, 24, 24, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#A7F3D0';
          ctx.fillRect(-5, -1.5, 10, 3);
          ctx.fillRect(-1.5, -5, 3, 10);
          ctx.restore();
          continue;
        }
        // Enemy lock-on warning ring charging toward counter-snipe shot
        const lp = e.lockPct ?? 0;
        if (lp > 0.05) {
          ctx.strokeStyle = lp > 0.72 ? '#F43F5E' : '#FACC15';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(0, 0, e.r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lp);
          ctx.stroke();
          if (lp > 0.68) {
            ctx.fillStyle = e.isBoss ? '#FDE047' : '#FDA4AF';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(e.isBoss ? 'BOSS LOCK -2♥!' : 'LOCK!', 0, -e.r - 17);
          }
        }
        ctx.fillStyle = e.color;
        if (e.isBoss) {
          const bv = e.bossVariant ?? 'gunship';
          if (bv === 'phantom') {
            // Wraith Stealth Carrier: swept delta stealth wings + cloaking pulse
            ctx.globalAlpha = 0.78 + 0.22 * Math.sin(elapsedRef.current * 8);
            ctx.beginPath();
            ctx.moveTo(0, -18);
            ctx.lineTo(25, 8);
            ctx.lineTo(8, 5);
            ctx.lineTo(0, 14);
            ctx.lineTo(-8, 5);
            ctx.lineTo(-25, 8);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#F5D0FE';
            ctx.lineWidth = 1.8;
            ctx.stroke();
            ctx.globalAlpha = 1;
          } else if (bv === 'titan') {
            // Obsidian Siege Mech: heavy armor chassis + twin shoulder pods
            ctx.beginPath();
            ctx.roundRect(-27, -15, 54, 30, 6);
            ctx.fill();
            ctx.strokeStyle = '#FED7AA';
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = '#1E293B';
            ctx.fillRect(-31, -11, 7, 16);
            ctx.fillRect(24, -11, 7, 16);
          } else {
            // Valkyrie Twin-Rotor Gunship
            ctx.beginPath();
            ctx.roundRect(-24, -13, 48, 26, 8);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.8;
            ctx.stroke();
            const spin = Math.cos(elapsedRef.current * 24) * 12;
            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(-22 - spin, -16);
            ctx.lineTo(-22 + spin, -16);
            ctx.moveTo(22 - spin, -16);
            ctx.lineTo(22 + spin, -16);
            ctx.stroke();
          }
          // Boss Nameplate + Health Bar
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(-26, -e.r - 11, 52, 6);
          ctx.fillStyle = e.color;
          ctx.fillRect(-26, -e.r - 11, 52 * Math.max(0, e.hp / e.maxHp), 6);
          ctx.fillStyle = '#F8FAFC';
          ctx.font = 'bold 7px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(bv.toUpperCase(), 0, -e.r - 13);
        } else if (e.sniperKind === 'drone') {
          ctx.beginPath();
          ctx.moveTo(0, -e.r);
          ctx.lineTo(e.r, 0);
          ctx.lineTo(0, e.r);
          ctx.lineTo(-e.r, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          // Cyber Sniper / Heavy Enforcer silhouette
          ctx.beginPath();
          ctx.roundRect(-e.r * 0.78, -e.r * 0.85, e.r * 1.56, e.r * 1.7, 5);
          ctx.fill();
          if (e.hp > 1) {
            ctx.strokeStyle = '#BAE6FD';
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
        }
        // Highlighted Headshot Bullseye Core
        ctx.fillStyle = focusTimerRef.current > 0 ? '#FEF08A' : '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, e.isBoss ? 6 : 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        continue;
      }

      ctx.fillStyle = e.color;
      if (e.isBoss && v === 'chargebeam') {
        // Multi-Phase Plasma Dreadnought Boss + Orbiting Shield Nodes
        const t = elapsedRef.current;
        ctx.fillStyle = '#831843';
        ctx.beginPath();
        ctx.moveTo(0, -e.r * 0.85);
        ctx.lineTo(e.r * 1.15, 0);
        ctx.lineTo(e.r * 0.65, e.r * 0.9);
        ctx.lineTo(-e.r * 0.65, e.r * 0.9);
        ctx.lineTo(-e.r * 1.15, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#F472B6';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Glowing Reactor Core
        ctx.fillStyle = (e.laserCharge ?? 0) > 0 ? '#FACC15' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(0, 2, 9, 0, Math.PI * 2);
        ctx.fill();

        // Orbiting Shield Nodes
        for (let k = 0; k < 2; k++) {
          const oa = t * 2.8 + k * Math.PI;
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(Math.cos(oa) * (e.r + 11), Math.sin(oa) * (e.r + 11), 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Boss Nameplate + HP Bar
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-28, -e.r - 12, 56, 6);
        ctx.fillStyle = '#F43F5E';
        ctx.fillRect(-28, -e.r - 12, 56 * Math.max(0, e.hp / e.maxHp), 6);
        ctx.fillStyle = '#FBCFE8';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('PLASMA DREADNOUGHT', 0, -e.r - 15);
      } else if (e.isBoss && v === 'mech2d') {
        // Siege Titan Boss Mech: dual shoulder pods, armored hull & turret barrels
        ctx.fillStyle = '#475569';
        ctx.fillRect(-e.r - 4, -12, 8, 24);
        ctx.fillRect(e.r - 4, -12, 8, 24);
        ctx.fillStyle = '#B91C1C';
        ctx.beginPath();
        ctx.roundRect(-e.r + 2, -e.r + 4, (e.r - 2) * 2, (e.r - 4) * 2, 7);
        ctx.fill();
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-26, -e.r - 11, 52, 6);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-26, -e.r - 11, 52 * Math.max(0, e.hp / e.maxHp), 6);
        ctx.fillStyle = '#FEF08A';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('SIEGE TITAN', 0, -e.r - 14);
      } else if (e.isBoss) {
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(-24, -e.r - 10, 48, 5);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-24, -e.r - 10, 48 * Math.max(0, e.hp / e.maxHp), 5);
      } else if (v === 'mech2d' && e.mechKind === 'saw') {
        // Spinning Saw-Bot Drone
        ctx.save();
        ctx.rotate(elapsedRef.current * 11);
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const rOut = k % 2 === 0 ? e.r + 3.5 : e.r - 3;
          if (k === 0) ctx.moveTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
          else ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(0, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (v === 'mech2d' && e.mechKind === 'shield') {
        // Heavy Shield Sentinel Mech
        ctx.fillStyle = '#1E3A8A';
        ctx.beginPath();
        ctx.roundRect(-e.r, -e.r * 0.85, e.r * 2, e.r * 1.7, 5);
        ctx.fill();
        ctx.strokeStyle = '#7DD3FC';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (v === 'chargebeam' && e.plasmaKind === 'prism') {
        // Rotating Plasma Prism
        ctx.save();
        ctx.rotate(elapsedRef.current * 2.2);
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          if (k === 0) ctx.moveTo(Math.cos(a) * e.r, Math.sin(a) * e.r);
          else ctx.lineTo(Math.cos(a) * e.r, Math.sin(a) * e.r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      } else if (v === 'emp_swarm') {
        // Winged Cyber Hive Bot
        ctx.beginPath();
        ctx.moveTo(0, e.r);
        ctx.lineTo(e.r + 3, -4);
        ctx.lineTo(4, -e.r);
        ctx.lineTo(-4, -e.r);
        ctx.lineTo(-e.r - 3, -4);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = e.botKind === 'splitter' ? '#FEF08A' : '#A5B4FC';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, e.r);
        ctx.lineTo(e.r, -e.r * 0.65);
        ctx.lineTo(0, -e.r * 0.2);
        ctx.lineTo(-e.r, -e.r * 0.65);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (e.shielded) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.arc(0, 2, e.r + 5, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw Player Entity per Variant
    if (v === 'sniper') {
      const sp = scopePosRef.current;
      const onTarget = enemiesRef.current.some((e) => e.hp > 0 && Math.hypot(e.x - sp.x, e.y - sp.y) <= e.r + 13);
      const onHead = enemiesRef.current.some((e) => e.hp > 0 && Math.hypot(e.x - sp.x, e.y - sp.y) <= e.r * 0.68);
      const scopeColor = onHead ? '#FACC15' : onTarget ? '#FB7185' : focusTimerRef.current > 0 ? '#6EE7B7' : '#34D399';

      ctx.save();
      ctx.strokeStyle = scopeColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, focusTimerRef.current > 0 ? 28 : 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(sp.x - 34, sp.y);
      ctx.lineTo(sp.x - 10, sp.y);
      ctx.moveTo(sp.x + 10, sp.y);
      ctx.lineTo(sp.x + 34, sp.y);
      ctx.moveTo(sp.x, sp.y - 34);
      ctx.lineTo(sp.x, sp.y - 10);
      ctx.moveTo(sp.x, sp.y + 10);
      ctx.lineTo(sp.x, sp.y + 34);
      ctx.stroke();
      ctx.fillStyle = onHead ? '#FDE047' : '#F43F5E';
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (sniperFlashRef.current > 0) {
        ctx.fillStyle = `rgba(244, 63, 94, ${sniperFlashRef.current * 0.65})`;
        ctx.fillRect(0, 0, W, H);
      }
    } else if (v === 'orbit360') {
      const tx = W / 2 + Math.cos(aimAngleRef.current) * 42;
      const ty = H / 2 + Math.sin(aimAngleRef.current) * 42;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(aimAngleRef.current + Math.PI / 2);
      ctx.fillStyle = theme.ship;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(10, 10);
      ctx.lineTo(-10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    } else {
      const blink = invulnTimerRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.translate(shipXRef.current, shipYRef.current);
        if (v === 'sidescroll') ctx.rotate(Math.PI / 2 + shipTiltRef.current);
        else if (v === 'mech2d') ctx.rotate(aimAngleRef.current + Math.PI / 2);
        else ctx.rotate(shipTiltRef.current);

        if (v === 'graze') {
          ctx.strokeStyle = 'rgba(232, 121, 249, 0.28)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, 32, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (shieldTimerRef.current > 0) {
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (v === 'chargebeam' && chargeRef.current > 0) {
          ctx.fillStyle = `rgba(244, 114, 182, ${0.45 + chargeRef.current * 0.5})`;
          ctx.beginPath();
          ctx.arc(0, -21, 4 + chargeRef.current * 9, 0, Math.PI * 2);
          ctx.fill();
        }

        if (v === 'mech2d') {
          // Articulated Battle Mech: shoulder pods, treads, armored torso & twin cannon
          ctx.fillStyle = '#334155';
          ctx.fillRect(-15, -6, 6, 16);
          ctx.fillRect(9, -6, 6, 16);
          ctx.fillStyle = theme.ship;
          ctx.beginPath();
          ctx.roundRect(-11, -10, 22, 20, 5);
          ctx.fill();
          ctx.strokeStyle = theme.trim;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          // Twin Cannon Barrel
          ctx.fillStyle = '#E2E8F0';
          ctx.fillRect(-5, -21, 3.5, 13);
          ctx.fillRect(1.5, -21, 3.5, 13);
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(0, -1, 4.5, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Sleek Fighter / Canyon Jet / Rail Corvette / Tesla Striker
          const flame = 7 + Math.sin(elapsedRef.current * 36) * 3;
          ctx.fillStyle = v === 'sidescroll' ? '#FACC15' : '#38BDF8';
          ctx.beginPath();
          ctx.moveTo(-6, 9);
          ctx.lineTo(-3.5, 9 + flame);
          ctx.lineTo(-1, 9);
          ctx.moveTo(1, 9);
          ctx.lineTo(3.5, 9 + flame);
          ctx.lineTo(6, 9);
          ctx.fill();

          ctx.fillStyle = theme.ship;
          ctx.beginPath();
          ctx.moveTo(0, -18);
          ctx.lineTo(6, -4);
          ctx.lineTo(15, 11);
          ctx.lineTo(6, 8);
          ctx.lineTo(0, 12);
          ctx.lineTo(-6, 8);
          ctx.lineTo(-15, 11);
          ctx.lineTo(-6, -4);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = theme.trim;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.ellipse(0, -3, 2.8, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    particlesRef.current.draw(ctx);
  }, [theme, v]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keysRef.current.left = true;
      if (e.key === 'ArrowRight') keysRef.current.right = true;
      if (e.key === 'ArrowUp') keysRef.current.up = true;
      if (e.key === 'ArrowDown') keysRef.current.down = true;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        keysRef.current.fire = true;
        if (v === 'sniper') fireActionShot();
      }
      if ((e.key === 'x' || e.key === 'X' || e.key === ' ') && !e.repeat) {
        if (v === 'sniper' || v === 'mech2d' || v === 'emp_swarm' || v === 'sidescroll') {
          e.preventDefault();
          triggerVariantSpecial();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keysRef.current.left = false;
      if (e.key === 'ArrowRight') keysRef.current.right = false;
      if (e.key === 'ArrowUp') keysRef.current.up = false;
      if (e.key === 'ArrowDown') keysRef.current.down = false;
      if (e.key === 'z' || e.key === 'Z') {
        keysRef.current.fire = false;
        if (v === 'chargebeam') fireActionShot();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [fireActionShot, triggerVariantSpecial, v]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        const cfg = diffRef.current;
        particlesRef.current.update(dt);

        if (spreadTimerRef.current > 0) spreadTimerRef.current = Math.max(0, spreadTimerRef.current - dt);
        if (shieldTimerRef.current > 0) shieldTimerRef.current = Math.max(0, shieldTimerRef.current - dt);
        if (overdriveTimerRef.current > 0) overdriveTimerRef.current = Math.max(0, overdriveTimerRef.current - dt);
        if (invulnTimerRef.current > 0) invulnTimerRef.current = Math.max(0, invulnTimerRef.current - dt);
        if (podSpawnCdRef.current > 0) podSpawnCdRef.current = Math.max(0, podSpawnCdRef.current - dt);
        if (beamFlashRef.current > 0) beamFlashRef.current = Math.max(0, beamFlashRef.current - dt);
        if (mechDashTimerRef.current > 0) mechDashTimerRef.current = Math.max(0, mechDashTimerRef.current - dt);
        mechTrailRef.current = mechTrailRef.current
          .map((m) => ({ ...m, ttl: m.ttl - dt }))
          .filter((m) => m.ttl > 0);
        if (v === 'mech2d' && specialChargeRef.current < 100) {
          specialChargeRef.current = Math.min(100, specialChargeRef.current + dt * 45);
          setSpecialCharge(Math.round(specialChargeRef.current));
        }
        shockRingRef.current = shockRingRef.current
          .map((sr) => ({ ...sr, r: sr.r + 480 * dt }))
          .filter((sr) => sr.r < sr.maxR);
        empArcsRef.current = empArcsRef.current
          .map((a) => ({ ...a, ttl: a.ttl - dt }))
          .filter((a) => a.ttl > 0);

        if (v === 'sidescroll') {
          geyserCdRef.current -= dt;
          if (geyserCdRef.current <= 0 && geysersRef.current.length < 2) {
            geyserCdRef.current = Math.max(1.8, 3.4 / cfg.spawnScale);
            geysersRef.current.push({ x: 46 + Math.random() * 140, warn: 1.0, active: 0, w: 22 });
          }
          const nextGeysers: typeof geysersRef.current = [];
          for (const g of geysersRef.current) {
            if (g.warn > 0) {
              g.warn -= dt;
              if (g.warn <= 0) g.active = 0.85;
              nextGeysers.push(g);
            } else if (g.active > 0) {
              g.active -= dt;
              if (Math.abs(shipXRef.current - g.x) < g.w / 2 + 8 && invulnTimerRef.current <= 0) {
                heartsRef.current -= 1;
                setHearts(heartsRef.current);
                invulnTimerRef.current = 1.1;
                sound.playError();
                haptics.error();
                particlesRef.current.burst(shipXRef.current, shipYRef.current, '#F97316', 14, 120);
                if (heartsRef.current <= 0) finishGame();
              }
              if (g.active > 0) nextGeysers.push(g);
            }
          }
          geysersRef.current = nextGeysers;
        }

        if (overdriveTimerRef.current > 0) setActivePod('Overdrive');
        else if (spreadTimerRef.current > 0) setActivePod('3X Spread');
        else if (shieldTimerRef.current > 0) setActivePod('Shield');
        else setActivePod(null);

        // Input steering per game variant
        const ix = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0) + joyVecRef.current.x;
        const iy = (keysRef.current.down ? 1 : 0) - (keysRef.current.up ? 1 : 0) + joyVecRef.current.y;

        if (v === 'sniper') {
          if (sniperTracerRef.current) {
            sniperTracerRef.current.ttl -= dt;
            if (sniperTracerRef.current.ttl <= 0) sniperTracerRef.current = null;
          }
          if (sniperFlashRef.current > 0) sniperFlashRef.current = Math.max(0, sniperFlashRef.current - dt * 2.5);
          if (sniperReloadRef.current > 0) {
            sniperReloadRef.current = Math.max(0, sniperReloadRef.current - dt);
            if (sniperReloadRef.current === 0) {
              sniperAmmoRef.current = 6;
              setSniperAmmo(6);
              setReloading(false);
            }
          }
          if (focusTimerRef.current > 0) {
            focusTimerRef.current = Math.max(0, focusTimerRef.current - dt);
            if (focusTimerRef.current === 0) setFocusActive(false);
          } else if (focusMeterRef.current < 1) {
            focusMeterRef.current = Math.min(1, focusMeterRef.current + dt * 0.08);
            setFocusPct(Math.round(focusMeterRef.current * 100));
          }
          if (dragPosRef.current) {
            scopePosRef.current.x = dragPosRef.current.x;
            scopePosRef.current.y = dragPosRef.current.y;
          } else {
            scopePosRef.current.x = Math.max(20, Math.min(W - 20, scopePosRef.current.x + ix * 280 * dt));
            scopePosRef.current.y = Math.max(20, Math.min(H - 20, scopePosRef.current.y + iy * 280 * dt));
          }
        } else if (v === 'orbit360') {
          if (dragPosRef.current) {
            aimAngleRef.current = Math.atan2(dragPosRef.current.y - H / 2, dragPosRef.current.x - W / 2);
          } else {
            aimAngleRef.current += ix * 3.6 * dt;
          }
          shipXRef.current = W / 2 + Math.cos(aimAngleRef.current) * 42;
          shipYRef.current = H / 2 + Math.sin(aimAngleRef.current) * 42;
        } else if (v === 'sidescroll') {
          if (dragPosRef.current) {
            shipVyRef.current = Math.max(-280, Math.min(280, (dragPosRef.current.y - shipYRef.current) * 11));
          } else {
            shipVyRef.current = Math.max(-1, Math.min(1, iy)) * 245;
          }
          shipYRef.current = Math.max(26, Math.min(H - 26, shipYRef.current + shipVyRef.current * dt));
          shipTiltRef.current = (shipVyRef.current / 245) * 0.3;
        } else if (v === 'mech2d') {
          const mag = Math.hypot(ix, iy);
          if (dragPosRef.current) {
            const dx = dragPosRef.current.x - shipXRef.current;
            const dy = dragPosRef.current.y - shipYRef.current;
            const d = Math.hypot(dx, dy) || 1;
            if (d > 6) {
              aimAngleRef.current = Math.atan2(dy, dx);
              shipXRef.current = Math.max(20, Math.min(W - 20, shipXRef.current + (dx / d) * 205 * dt));
              shipYRef.current = Math.max(28, Math.min(H - 28, shipYRef.current + (dy / d) * 205 * dt));
            }
          } else if (mag > 0.08) {
            aimAngleRef.current = Math.atan2(iy, ix);
            shipXRef.current = Math.max(20, Math.min(W - 20, shipXRef.current + (ix / mag) * 205 * dt));
            shipYRef.current = Math.max(28, Math.min(H - 28, shipYRef.current + (iy / mag) * 205 * dt));
          } else if (enemiesRef.current.length > 0) {
            // Auto-orient turret toward closest enemy when holding position
            let nearest = enemiesRef.current[0];
            let bestD = Infinity;
            for (const e of enemiesRef.current) {
              const d = Math.hypot(e.x - shipXRef.current, e.y - shipYRef.current);
              if (d < bestD) {
                bestD = d;
                nearest = e;
              }
            }
            aimAngleRef.current = Math.atan2(nearest.y - shipYRef.current, nearest.x - shipXRef.current);
          }
        } else {
          let targetVx = 0;
          if (dragPosRef.current) {
            targetVx = Math.max(-290, Math.min(290, (dragPosRef.current.x - shipXRef.current) * 11));
          } else {
            targetVx = Math.max(-1, Math.min(1, ix)) * 255;
          }
          shipVxRef.current += (targetVx - shipVxRef.current) * Math.min(1, dt * 14);
          shipXRef.current = Math.max(22, Math.min(W - 22, shipXRef.current + shipVxRef.current * dt));
          shipTiltRef.current += ((shipVxRef.current / 255) * 0.34 - shipTiltRef.current) * Math.min(1, dt * 15);
        }

        // Weapons Firing
        fireCdRef.current = Math.max(0, fireCdRef.current - dt);
        if (v === 'chargebeam') {
          if (keysRef.current.fire) {
            chargeRef.current = Math.min(1, chargeRef.current + dt * 1.4);
          }
        } else if (v !== 'sniper' && (autoFireRef.current || keysRef.current.fire) && fireCdRef.current <= 0) {
          fireCdRef.current = overdriveTimerRef.current > 0 ? 0.1 : v === 'homing' ? 0.28 : 0.21;
          if (v === 'orbit360' || v === 'mech2d') {
            bulletsRef.current.push({
              x: shipXRef.current,
              y: shipYRef.current,
              vx: Math.cos(aimAngleRef.current) * 420,
              vy: Math.sin(aimAngleRef.current) * 420,
              friendly: true,
              color: theme.laser,
            });
            if (v === 'mech2d') {
              mechShotCountRef.current += 1;
              if (mechShotCountRef.current % 5 === 0) {
                // Shoulder Micro-Missile Homing Salvo
                for (const offset of [-0.4, 0.4]) {
                  bulletsRef.current.push({
                    x: shipXRef.current + Math.cos(aimAngleRef.current + offset) * 12,
                    y: shipYRef.current + Math.sin(aimAngleRef.current + offset) * 12,
                    vx: Math.cos(aimAngleRef.current + offset) * 280,
                    vy: Math.sin(aimAngleRef.current + offset) * 280,
                    friendly: true,
                    color: '#FACC15',
                    homing: true,
                  });
                }
              }
            }
          } else if (v === 'sidescroll') {
            bulletsRef.current.push({
              x: shipXRef.current + 18,
              y: shipYRef.current,
              vx: 440,
              vy: 0,
              friendly: true,
              color: theme.laser,
            });
          } else {
            bulletsRef.current.push({
              x: shipXRef.current,
              y: shipYRef.current - 18,
              vx: 0,
              vy: -430,
              friendly: true,
              color: theme.laser,
              homing: v === 'homing',
            });
            if (spreadTimerRef.current > 0 || v === 'homing') {
              bulletsRef.current.push(
                {
                  x: shipXRef.current - 8,
                  y: shipYRef.current - 12,
                  vx: -95,
                  vy: -400,
                  friendly: true,
                  color: '#FACC15',
                  homing: v === 'homing',
                },
                {
                  x: shipXRef.current + 8,
                  y: shipYRef.current - 12,
                  vx: 95,
                  vy: -400,
                  friendly: true,
                  color: '#FACC15',
                  homing: v === 'homing',
                }
              );
            }
          }
          sound.playLaser();
        }

        // Bullets movement & hits
        const nextBullets: Bullet[] = [];
        for (const b of bulletsRef.current) {
          if (b.homing && b.friendly && enemiesRef.current.length > 0) {
            let best: Enemy | null = null;
            let bestD = Infinity;
            for (const e of enemiesRef.current) {
              if (e.hp <= 0) continue;
              const d = Math.hypot(e.x - b.x, e.y - b.y);
              if (d < bestD) {
                bestD = d;
                best = e;
              }
            }
            if (best && bestD < 220) {
              const tx = ((best.x - b.x) / bestD) * 410;
              const ty = ((best.y - b.y) / bestD) * 410;
              b.vx += (tx - b.vx) * 8 * dt;
              b.vy += (ty - b.vy) * 8 * dt;
            }
          }
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y < -24 || b.y > H + 24 || b.x < -24 || b.x > W + 24) continue;

          if (b.friendly) {
            let consumed = false;
            for (const e of enemiesRef.current) {
              if (e.hp > 0 && Math.hypot(b.x - e.x, b.y - e.y) < e.r + 5) {
                consumed = true;
                if (e.shielded) {
                  // Uncharged bolts bounce/ting off plasma shield!
                  particlesRef.current.burst(b.x, b.y, '#38BDF8', 5, 70);
                  sound.playTap();
                  break;
                }
                e.hp -= 1;
                particlesRef.current.burst(b.x, b.y, e.color, 5, 70);

                // EMP Chain Blast + Hive Splitter for BotSwarm
                if (v === 'emp_swarm') {
                  specialChargeRef.current = Math.min(100, specialChargeRef.current + 9);
                  setSpecialCharge(Math.round(specialChargeRef.current));
                  for (const other of enemiesRef.current) {
                    if (other !== e && other.hp > 0 && Math.hypot(other.x - e.x, other.y - e.y) < 82) {
                      other.hp -= 1;
                      empArcsRef.current.push({ x1: e.x, y1: e.y, x2: other.x, y2: other.y, ttl: 0.18 });
                      if (other.hp <= 0) {
                        scoreRef.current += 25;
                        setScore(scoreRef.current);
                      }
                    }
                  }
                }

                if (e.hp <= 0) {
                  if (v === 'sidescroll') {
                    specialChargeRef.current = Math.min(100, specialChargeRef.current + 18);
                    setSpecialCharge(Math.round(specialChargeRef.current));
                  }
                  if (v === 'emp_swarm' && e.botKind === 'splitter') {
                    for (const dir of [-1, 1]) {
                      enemiesRef.current.push({
                        x: Math.max(24, Math.min(W - 24, e.x + dir * 16)),
                        y: e.y,
                        vx: dir * 68,
                        vy: 14,
                        hp: 1,
                        maxHp: 1,
                        r: 8,
                        isBoss: false,
                        shootCd: 1.8,
                        color: '#67E8F9',
                        botKind: 'mini',
                      });
                    }
                  }
                  const pts = e.isBoss ? 150 : 25;
                  scoreRef.current += pts;
                  setScore(scoreRef.current);
                  sound.playExplosion();
                  haptics.impact();
                  particlesRef.current.burst(e.x, e.y, e.color, e.isBoss ? 22 : 12, 110);
                  if (
                    podsRef.current.length < 2 &&
                    podSpawnCdRef.current <= 0 &&
                    Math.random() < (e.isBoss ? 0.95 : 0.18 * cfg.powerUpRateScale)
                  ) {
                    const roll = Math.random();
                    const kind: Pod['kind'] =
                      roll < 0.34 ? '3x' : roll < 0.64 ? 'shield' : roll < 0.85 ? 'overdrive' : 'repair';
                    podsRef.current.push({ x: e.x, y: e.y, vy: 105, kind, rot: 0 });
                    podSpawnCdRef.current = 4.2;
                  }
                } else {
                  sound.playHit();
                }
                break;
              }
            }
            if (!consumed) nextBullets.push(b);
          } else {
            // Barricade cover in MechArena blocks enemy bullets
            if (v === 'mech2d') {
              const hitBarricade =
                (b.x >= 66 && b.x <= 118 && b.y >= 178 && b.y <= 198) ||
                (b.x >= W - 118 && b.x <= W - 66 && b.y >= 178 && b.y <= 198);
              if (hitBarricade) {
                particlesRef.current.burst(b.x, b.y, '#F59E0B', 4, 65);
                continue;
              }
            }
            const distPlayer = Math.hypot(b.x - shipXRef.current, b.y - shipYRef.current);
            // Graze bonus in CosmicRaid
            if (v === 'graze' && !b.grazed && distPlayer > 14 && distPlayer < 34) {
              b.grazed = true;
              scoreRef.current += 15;
              setScore(scoreRef.current);
              particlesRef.current.popup(shipXRef.current, shipYRef.current - 16, 'GRAZE +15', '#E879F9');
            }
            if (invulnTimerRef.current <= 0 && distPlayer < (v === 'graze' ? 12 : 16)) {
              if (shieldTimerRef.current > 0) {
                shieldTimerRef.current = 0;
                invulnTimerRef.current = 0.8;
                sound.playBreak();
                haptics.impact();
                particlesRef.current.burst(shipXRef.current, shipYRef.current, '#22D3EE', 12, 95);
              } else {
                heartsRef.current -= 1;
                setHearts(heartsRef.current);
                invulnTimerRef.current = 1.1;
                sound.playError();
                haptics.error();
                particlesRef.current.burst(shipXRef.current, shipYRef.current, '#EF4444', 14, 110);
                if (heartsRef.current <= 0) finishGame();
              }
            } else {
              nextBullets.push(b);
            }
          }
        }
        bulletsRef.current = nextBullets;

        // Enemies update
        enemiesRef.current = enemiesRef.current.filter((e) => e.hp > 0);
        const sniperSlow = v === 'sniper' && focusTimerRef.current > 0 ? 0.35 : 1;
        for (const e of enemiesRef.current) {
          e.x += e.vx * dt * sniperSlow;
          e.y += e.vy * dt * sniperSlow;

          if (v === 'orbit360') {
            // Reached central planet
            if (Math.hypot(e.x - W / 2, e.y - H / 2) < 34) {
              e.hp = 0;
              heartsRef.current -= 1;
              setHearts(heartsRef.current);
              sound.playError();
              haptics.error();
              if (heartsRef.current <= 0) finishGame();
            }
          } else if (v === 'sidescroll') {
            if (e.y < 30 || e.y > H - 30) e.vy *= -1;
            if (e.x < 16) e.x = W + 24;
          } else if (v === 'sniper') {
            if (e.sniperKind === 'crate') {
              if (e.x < 18 || e.x > W - 18) e.vx *= -1;
            } else {
              if (e.x < e.r + 12 || e.x > W - e.r - 12) e.vx *= -1;
              if (e.y < e.r + 18 || e.y > H - 96) e.vy *= -1;
              if (e.isBoss && e.bossVariant === 'phantom' && e.phaseTimer !== undefined) {
                e.phaseTimer -= dt * sniperSlow;
                if (e.phaseTimer <= 0) {
                  e.phaseTimer = 2.4;
                  particlesRef.current.burst(e.x, e.y, '#E879F9', 10, 80);
                  e.x = 44 + Math.random() * (W - 88);
                  e.y = 54 + Math.random() * 145;
                  particlesRef.current.burst(e.x, e.y, '#E879F9', 10, 80);
                }
              }
              e.lockPct = Math.min(1, (e.lockPct ?? 0) + (e.lockRate ?? 0.25) * dt * sniperSlow);
              if (e.lockPct >= 1) {
                e.lockPct = 0;
                if (invulnTimerRef.current <= 0) {
                  const dmgLives = e.isBoss ? 2 : 1;
                  heartsRef.current = Math.max(0, heartsRef.current - dmgLives);
                  setHearts(heartsRef.current);
                  invulnTimerRef.current = e.isBoss ? 1.35 : 1.1;
                  sniperFlashRef.current = e.isBoss ? 0.85 : 0.45;
                  sniperComboRef.current = 1;
                  setSniperCombo(1);
                  sound.playError();
                  haptics.error();
                  particlesRef.current.burst(
                    e.x,
                    e.y,
                    e.isBoss ? '#FACC15' : '#F43F5E',
                    e.isBoss ? 22 : 14,
                    e.isBoss ? 130 : 110
                  );
                  particlesRef.current.popup(
                    e.x,
                    e.y - 14,
                    e.isBoss ? 'BOSS SNIPE -2 ♥!' : 'COUNTER-SNIPE!',
                    e.isBoss ? '#FDE047' : '#FDA4AF'
                  );
                  if (heartsRef.current <= 0) finishGame();
                }
              }
            }
          } else if (v === 'mech2d') {
            if (e.mechKind === 'saw') {
              const ang = Math.atan2(shipYRef.current - e.y, shipXRef.current - e.x);
              e.vx += (Math.cos(ang) * 95 * cfg.speedScale - e.vx) * dt * 2.2;
              e.vy += (Math.sin(ang) * 95 * cfg.speedScale - e.vy) * dt * 2.2;
              if (invulnTimerRef.current <= 0 && Math.hypot(e.x - shipXRef.current, e.y - shipYRef.current) < e.r + 12) {
                heartsRef.current -= 1;
                setHearts(heartsRef.current);
                invulnTimerRef.current = 1.1;
                sound.playError();
                haptics.error();
                if (heartsRef.current <= 0) finishGame();
              }
            }
            if (e.x < e.r + 14 || e.x > W - e.r - 14) e.vx *= -1;
            if (e.y < e.r + 18 || e.y > H - 40) e.vy *= -1;
          } else {
            if (v === 'chargebeam' && e.isBoss) {
              // Multi-Phase Plasma Boss sweeping beam attack!
              e.phaseTimer = (e.phaseTimer ?? 3) - dt;
              if ((e.laserCharge ?? 0) > 0) {
                const prevLc = e.laserCharge ?? 0;
                e.laserCharge = prevLc + dt * 0.85;
                if (e.laserCharge >= 1 && e.laserCharge < 1.55) {
                  if (invulnTimerRef.current <= 0 && Math.abs(shipXRef.current - (e.laserX ?? e.x)) < 18) {
                    if (shieldTimerRef.current > 0) {
                      shieldTimerRef.current = 0;
                      invulnTimerRef.current = 0.8;
                    } else {
                      heartsRef.current -= 1;
                      setHearts(heartsRef.current);
                      invulnTimerRef.current = 1.15;
                      sound.playError();
                      haptics.error();
                      if (heartsRef.current <= 0) finishGame();
                    }
                  }
                } else if (e.laserCharge >= 1.55) {
                  e.laserCharge = 0;
                  e.phaseTimer = 3.2;
                }
              } else if ((e.phaseTimer ?? 0) <= 0) {
                e.laserCharge = 0.05;
                e.laserX = shipXRef.current;
              }
            }
            if (e.x < e.r + 12 || e.x > W - e.r - 12) {
              e.vx *= -1;
              e.x = Math.max(e.r + 12, Math.min(W - e.r - 12, e.x));
              if (!e.isBoss) e.y += 8;
            }
            if (e.y > SHIP_Y - 12) e.y = 48;
          }

          if (v !== 'sniper' && v !== 'orbit360') {
            e.shootCd -= dt;
            if (e.shootCd <= 0) {
              e.shootCd = (e.isBoss ? 0.95 : 2.1 + Math.random() * 1.5) / cfg.spawnScale;
              if (v === 'sidescroll') {
                bulletsRef.current.push({
                  x: e.x - e.r,
                  y: e.y,
                  vx: -210 * cfg.speedScale,
                  vy: 0,
                  friendly: false,
                  color: '#FB7185',
                });
              } else if (v === 'mech2d' && e.isBoss) {
                const ang = Math.atan2(shipYRef.current - e.y, shipXRef.current - e.x);
                const bSpd = (185 + waveRef.current * 10) * cfg.speedScale;
                for (const off of [-0.25, 0, 0.25]) {
                  bulletsRef.current.push({
                    x: e.x,
                    y: e.y + e.r,
                    vx: Math.cos(ang + off) * bSpd,
                    vy: Math.sin(ang + off) * bSpd,
                    friendly: false,
                    color: '#FB7185',
                  });
                }
              } else {
                const ang = Math.atan2(shipYRef.current - e.y, shipXRef.current - e.x);
                const bSpd = (180 + waveRef.current * 10) * cfg.speedScale;
                bulletsRef.current.push({
                  x: e.x,
                  y: e.y + e.r,
                  vx: v === 'mech2d' ? Math.cos(ang) * bSpd : e.isBoss ? (Math.random() - 0.5) * 90 : 0,
                  vy: v === 'mech2d' ? Math.sin(ang) * bSpd : bSpd,
                  friendly: false,
                  color: '#FB7185',
                });
              }
            }
          }
        }

        if (enemiesRef.current.length === 0) {
          scoreRef.current += 80;
          setScore(scoreRef.current);
          sound.playLevelUp();
          haptics.win();
          spawnWave(waveRef.current + 1);
        }

        // Pods update
        const nextPods: Pod[] = [];
        for (const pod of podsRef.current) {
          pod.y += pod.vy * dt;
          pod.rot += dt * 3;
          if (pod.y > H + 20) continue;
          if (Math.hypot(pod.x - shipXRef.current, pod.y - shipYRef.current) < 25) {
            sound.playPowerUp();
            haptics.powerUp();
            if (pod.kind === '3x') spreadTimerRef.current = 8 * cfg.powerUpDurationScale;
            else if (pod.kind === 'shield') shieldTimerRef.current = 8 * cfg.powerUpDurationScale;
            else if (pod.kind === 'overdrive') overdriveTimerRef.current = 6.5 * cfg.powerUpDurationScale;
            else if (pod.kind === 'repair' && heartsRef.current < 3) {
              heartsRef.current += 1;
              setHearts(heartsRef.current);
            }
            scoreRef.current += 30;
            setScore(scoreRef.current);
            particlesRef.current.burst(pod.x, pod.y, '#FFFFFF', 12, 95);
            continue;
          }
          nextPods.push(pod);
        }
        podsRef.current = nextPods;
      }

      draw();
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [draw, finishGame, spawnWave, theme.laser, v]);

  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    dragPosRef.current = { x, y };
    if (v === 'sniper' && e.type === 'pointerdown') {
      scopePosRef.current = { x, y };
      fireActionShot();
    }
  };

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={wave >= 4 || score >= 450}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-md bg-blue-600/20 text-sky-300 font-bold">
            W{wave}
          </span>
          {v === 'sniper' && (
            <>
              <span className={`font-bold ${reloading ? 'text-amber-400' : 'text-emerald-300'}`}>
                {reloading ? 'RELOAD' : `AMMO ${sniperAmmo}/6`}
              </span>
              {sniperCombo > 1 && <span className="text-amber-300 font-bold">x{sniperCombo}</span>}
            </>
          )}
          {activePod && (
            <span className="text-amber-300 font-bold flex items-center gap-1">
              <Zap className="w-3 h-3" />
              {activePod}
            </span>
          )}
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
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <p className="text-[11px] font-semibold text-sky-400">{theme.hint}</p>
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointer}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'touch') handleCanvasPointer(e);
          }}
          onPointerUp={() => {
            dragPosRef.current = null;
          }}
          onPointerLeave={() => {
            dragPosRef.current = null;
          }}
          className="w-full max-w-[340px] aspect-[340/410] rounded-2xl border border-slate-700/80 shadow-xl touch-none"
        />

        {v !== 'sniper' && v !== 'chargebeam' && (
          <div className="w-full max-w-[340px] flex items-center justify-between gap-2">
            <ControlModeToggle />
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                haptics.tap();
                setAutoFire((val) => !val);
              }}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border touch-none ${
                autoFire
                  ? 'bg-blue-600/20 border-blue-500/40 text-sky-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Auto: {autoFire ? 'ON' : 'OFF'}
            </button>
          </div>
        )}

        <div className="w-full max-w-[340px] flex items-center justify-between gap-2">
          {settings.controlMode === 'joystick' || v === 'mech2d' || v === 'sniper' ? (
            <VirtualJoystick
              size={96}
              onChange={(vec) => {
                joyVecRef.current = vec;
              }}
            />
          ) : v === 'sidescroll' ? (
            <div className="flex gap-2">
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.up = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  keysRef.current.up = false;
                }}
                className="w-16 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                aria-label="Fly Up"
              >
                <ArrowUp className="w-5 h-5" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => {
                  keysRef.current.down = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  keysRef.current.down = false;
                }}
                className="w-16 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                aria-label="Fly Down"
              >
                <ArrowDown className="w-5 h-5" />
              </HoldButton>
            </div>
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
                className="w-16 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                aria-label="Steer Left"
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
                className="w-16 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer"
                aria-label="Steer Right"
              >
                <ArrowRight className="w-5 h-5" />
              </HoldButton>
            </div>
          )}

          <div className="flex-1 flex gap-2">
            {v === 'sniper' && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  activateFocus();
                }}
                disabled={focusActive || focusPct < 35}
                className={`h-12 px-3 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg cursor-pointer touch-none ${
                  focusActive
                    ? 'bg-emerald-500 text-slate-950'
                    : focusPct >= 35
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white active:scale-95'
                      : 'bg-slate-800 text-slate-500'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {focusActive ? 'SLOW-MO' : `Focus ${focusPct}%`}
              </button>
            )}
            {(v === 'mech2d' || v === 'emp_swarm' || v === 'sidescroll' || v === 'chargebeam') && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerVariantSpecial();
                }}
                disabled={specialCharge < 100}
                className={`h-12 px-3 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1 shadow-lg cursor-pointer touch-none ${
                  specialCharge >= 100
                    ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 active:scale-95'
                    : 'bg-slate-800 text-slate-500 border border-slate-700'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {v === 'mech2d'
                  ? specialCharge >= 100 ? 'DASH (X)' : `${specialCharge}%`
                  : v === 'emp_swarm'
                    ? specialCharge >= 100 ? 'EMP (X)' : `${specialCharge}%`
                    : v === 'chargebeam'
                      ? specialCharge >= 100 ? 'PULSE (X)' : `${specialCharge}%`
                      : specialCharge >= 100 ? 'NOVA (X)' : `${specialCharge}%`}
              </button>
            )}
            <HoldButton
              onHoldStart={() => {
                keysRef.current.fire = true;
                haptics.tap();
                if (v === 'sniper') fireActionShot();
              }}
              onHoldEnd={() => {
                keysRef.current.fire = false;
                if (v === 'chargebeam') fireActionShot();
              }}
              className="flex-1 h-12 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              <Crosshair className="w-4 h-4" />
              {v === 'chargebeam' ? 'HOLD / RELEASE BEAM' : v === 'sniper' ? 'SNIPE (Z)' : 'FIRE'}
            </HoldButton>
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
