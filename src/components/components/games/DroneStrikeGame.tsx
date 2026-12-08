import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, Heart, Radar, Shield, Sparkles, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { ParticleSystem } from '../../utils/particles';
import { sound } from '../../utils/sound';
import { ControlModeToggle, JoystickVector, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 410;

type EnemyKind = 'wasp' | 'jammer' | 'carrier';

interface DroneEnemy {
  id: number;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  stunTimer: number;
  fireCd: number;
  spawnCd: number;
  phase: number;
}

interface HomingMissile {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetId: number | null;
  isDart: boolean;
  life: number;
  trail: { x: number; y: number }[];
}

interface EnemyShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
}

interface SupplyCrate {
  x: number;
  y: number;
  vy: number;
  kind: 'wingman' | 'overclock' | 'emp' | 'hull';
  rot: number;
}

interface EmpRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export function DroneStrikeGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const startWave = tournamentMatch?.level ? Math.max(1, tournamentMatch.level) : 1;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [wave, setWave] = useState(startWave);
  const [hearts, setHearts] = useState(4);
  const [lockCount, setLockCount] = useState(0);
  const [empPct, setEmpPct] = useState(40);
  const [wingmanActive, setWingmanActive] = useState(false);
  const [overclockActive, setOverclockActive] = useState(false);
  const [autoSalvo, setAutoSalvo] = useState(true);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const autoSalvoRef = useRef(autoSalvo);
  autoSalvoRef.current = autoSalvo;

  // Player 360° Tactical Strike-Drone State
  const droneRef = useRef({
    x: W / 2,
    y: H * 0.72,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2,
    rotorAngle: 0,
    invuln: 0,
  });

  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const pointerTargetRef = useRef<{ x: number; y: number } | null>(null);

  const enemiesRef = useRef<DroneEnemy[]>([]);
  const lockedIdsRef = useRef<number[]>([]);
  const missilesRef = useRef<HomingMissile[]>([]);
  const enemyShotsRef = useRef<EnemyShot[]>([]);
  const cratesRef = useRef<SupplyCrate[]>([]);
  const empRingsRef = useRef<EmpRing[]>([]);
  const particlesRef = useRef(new ParticleSystem());

  const scoreRef = useRef(0);
  const waveRef = useRef(startWave);
  const heartsRef = useRef(4);
  const empChargeRef = useRef(40);
  const wingmanTimerRef = useRef(0);
  const overclockTimerRef = useRef(0);
  const wingmanFireCdRef = useRef(0);
  const salvoCdRef = useRef(0);
  const lockTickCdRef = useRef(0);
  const elapsedRef = useRef(0);
  const nextIdRef = useRef(1);
  const recordedRef = useRef(false);

  const spawnWave = useCallback((wNum: number) => {
    const list: DroneEnemy[] = [];
    const total = Math.min(12, 4 + wNum);
    const hasCarrier = wNum >= 2 && wNum % 2 === 0;

    if (hasCarrier) {
      const chp = 12 + wNum * 3;
      list.push({
        id: nextIdRef.current++,
        kind: 'carrier',
        x: W / 2,
        y: 66,
        vx: 44 + wNum * 4,
        vy: 0,
        r: 23,
        hp: chp,
        maxHp: chp,
        shieldHp: 0,
        stunTimer: 0,
        fireCd: 1.5,
        spawnCd: 4.5,
        phase: 0,
      });
    }

    const escorts = hasCarrier ? Math.max(3, total - 2) : total;
    for (let i = 0; i < escorts; i++) {
      const isJammer = (wNum >= 2 && i % 3 === 1);
      const hp = isJammer ? 3 + Math.floor(wNum / 3) : 2 + Math.floor(wNum / 4);
      const ang = (i / Math.max(1, escorts)) * Math.PI * 2;
      const sx = Math.max(32, Math.min(W - 32, W / 2 + Math.cos(ang) * 112));
      const sy = Math.max(40, Math.min(190, 96 + Math.sin(ang) * 52));
      list.push({
        id: nextIdRef.current++,
        kind: isJammer ? 'jammer' : 'wasp',
        x: sx,
        y: sy,
        vx: (Math.random() - 0.5) * 65,
        vy: (Math.random() - 0.5) * 35,
        r: isJammer ? 15 : 12,
        hp,
        maxHp: hp,
        shieldHp: isJammer ? 2 : 0,
        stunTimer: 0,
        fireCd: 1.3 + Math.random() * 1.4,
        spawnCd: 99,
        phase: Math.random() * Math.PI * 2,
      });
    }
    enemiesRef.current = list;
    lockedIdsRef.current = [];
    setLockCount(0);
  }, []);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    const won = waveRef.current >= startWave + 2 || scoreRef.current >= 450;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(
      recordGameSession({
        gameId: 'dronestrike',
        score: scoreRef.current,
        won,
        durationSeconds: elapsedRef.current,
      })
    );
  }, [recordGameSession, startWave]);

  const fireSalvo = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || salvoCdRef.current > 0) return;
    const d = droneRef.current;
    const targets = lockedIdsRef.current.filter((id) => enemiesRef.current.some((e) => e.id === id && e.hp > 0));
    if (targets.length > 0) {
      salvoCdRef.current = 0.28;
      targets.forEach((tid, idx) => {
        const spread = (idx - (targets.length - 1) / 2) * 0.36;
        const launchAng = d.angle + spread;
        missilesRef.current.push({
          id: nextIdRef.current++,
          x: d.x + Math.cos(d.angle) * 12,
          y: d.y + Math.sin(d.angle) * 12,
          vx: Math.cos(launchAng) * 210,
          vy: Math.sin(launchAng) * 210,
          targetId: tid,
          isDart: false,
          life: 2.6,
          trail: [],
        });
      });
      if (targets.length >= 3) {
        particlesRef.current.popup(d.x, d.y - 24, `${targets.length}X SALVO!`, '#60A5FA');
      }
      lockedIdsRef.current = [];
      setLockCount(0);
      sound.playLaser();
      haptics.move();
    } else {
      salvoCdRef.current = 0.16;
      const aimAng = d.angle;
      missilesRef.current.push({
        id: nextIdRef.current++,
        x: d.x + Math.cos(aimAng) * 14,
        y: d.y + Math.sin(aimAng) * 14,
        vx: Math.cos(aimAng) * 390,
        vy: Math.sin(aimAng) * 390,
        targetId: null,
        isDart: true,
        life: 1.2,
        trail: [],
      });
      sound.playTap();
    }
  }, []);

  const triggerEmp = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || empChargeRef.current < 100) return;
    empChargeRef.current = 0;
    setEmpPct(0);
    const d = droneRef.current;
    empRingsRef.current.push({ x: d.x, y: d.y, radius: 18, maxRadius: 210, alpha: 1 });
    // Clear enemy shots in blast radius & strip shields/stun nearby foes
    enemyShotsRef.current = enemyShotsRef.current.filter((s) => Math.hypot(s.x - d.x, s.y - d.y) > 190);
    let disrupted = 0;
    for (const e of enemiesRef.current) {
      if (Math.hypot(e.x - d.x, e.y - d.y) <= 210) {
        e.shieldHp = 0;
        e.stunTimer = 2.4;
        e.hp -= 1;
        disrupted += 1;
      }
    }
    scoreRef.current += 45 + disrupted * 15;
    setScore(scoreRef.current);
    particlesRef.current.burst(d.x, d.y, '#22D3EE', 24, 150);
    particlesRef.current.popup(d.x, d.y - 28, 'EMP SHOCKWAVE!', '#22D3EE');
    sound.playExplosion();
    haptics.win();
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    droneRef.current = { x: W / 2, y: H * 0.72, vx: 0, vy: 0, angle: -Math.PI / 2, rotorAngle: 0, invuln: 0 };
    pointerTargetRef.current = null;
    missilesRef.current = [];
    enemyShotsRef.current = [];
    cratesRef.current = [];
    empRingsRef.current = [];
    particlesRef.current.clear();
    scoreRef.current = 0;
    waveRef.current = startWave;
    heartsRef.current = 4;
    empChargeRef.current = 40;
    wingmanTimerRef.current = 0;
    overclockTimerRef.current = 0;
    salvoCdRef.current = 0;
    elapsedRef.current = 0;
    spawnWave(startWave);
    setScore(0);
    setWave(startWave);
    setHearts(4);
    setEmpPct(40);
    setWingmanActive(false);
    setOverclockActive(false);
    setGameState('PLAYING');
    sound.playTap();
  }, [spawnWave, startWave]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = true;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.down = true;
      if (e.key === 'z' || e.key === 'Z' || e.key === ' ') {
        e.preventDefault();
        fireSalvo();
      }
      if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        triggerEmp();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.up = false;
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.down = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [fireSalvo, triggerEmp]);

  const handleCanvasPointer = useCallback((clientX: number, clientY: number, lockScan: boolean) => {
    if (stateRef.current !== 'PLAYING' || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const px = ((clientX - rect.left) / rect.width) * W;
    const py = ((clientY - rect.top) / rect.height) * H;
    // Direct tap/paint lock on any enemy within 28px of finger/cursor
    if (lockScan) {
      const maxLocks = overclockTimerRef.current > 0 ? 8 : 6;
      for (const e of enemiesRef.current) {
        if (e.hp <= 0) continue;
        if (Math.hypot(px - e.x, py - e.y) <= e.r + 22 && !lockedIdsRef.current.includes(e.id)) {
          if (lockedIdsRef.current.length < maxLocks) {
            lockedIdsRef.current = [...lockedIdsRef.current, e.id];
            setLockCount(lockedIdsRef.current.length);
            sound.playRotate();
          }
        }
      }
    }
    pointerTargetRef.current = { x: px, y: py };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        const d = droneRef.current;
        d.rotorAngle += dt * 22;
        if (d.invuln > 0) d.invuln = Math.max(0, d.invuln - dt);
        if (salvoCdRef.current > 0) salvoCdRef.current = Math.max(0, salvoCdRef.current - dt);

        if (wingmanTimerRef.current > 0) {
          wingmanTimerRef.current = Math.max(0, wingmanTimerRef.current - dt);
          if (wingmanTimerRef.current <= 0) setWingmanActive(false);
        }
        if (overclockTimerRef.current > 0) {
          overclockTimerRef.current = Math.max(0, overclockTimerRef.current - dt);
          if (overclockTimerRef.current <= 0) setOverclockActive(false);
        }

        // 360° Flight Control (Joystick / Keyboard / Pointer Steering)
        let ix = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0) + joyVecRef.current.x;
        let iy = (keysRef.current.down ? 1 : 0) - (keysRef.current.up ? 1 : 0) + joyVecRef.current.y;
        const mag = Math.hypot(ix, iy);
        if (mag > 0.08) {
          pointerTargetRef.current = null;
          if (mag > 1) {
            ix /= mag;
            iy /= mag;
          }
          d.vx = ix * 215;
          d.vy = iy * 215;
          d.angle = Math.atan2(iy, ix);
        } else if (pointerTargetRef.current) {
          const dx = pointerTargetRef.current.x - d.x;
          const dy = pointerTargetRef.current.y - d.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 8) {
            const spd = Math.min(220, dist * 4.5);
            d.vx = (dx / dist) * spd;
            d.vy = (dy / dist) * spd;
            d.angle = Math.atan2(dy, dx);
          } else {
            d.vx *= 0.7;
            d.vy *= 0.7;
          }
        } else {
          d.vx *= 0.86;
          d.vy *= 0.86;
          // Gently track nearest enemy with nose radar when hovering
          let nearest: DroneEnemy | null = null;
          let nearDist = Infinity;
          for (const e of enemiesRef.current) {
            const ed = Math.hypot(e.x - d.x, e.y - d.y);
            if (ed < nearDist) {
              nearDist = ed;
              nearest = e;
            }
          }
          if (nearest) {
            const targetAng = Math.atan2(nearest.y - d.y, nearest.x - d.x);
            let diff = targetAng - d.angle;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            d.angle += diff * Math.min(1, dt * 6);
          }
        }

        d.x = Math.max(20, Math.min(W - 20, d.x + d.vx * dt));
        d.y = Math.max(26, Math.min(H - 24, d.y + d.vy * dt));

        // Radar Cone Auto-Lock Scanner
        lockTickCdRef.current -= dt;
        const maxLocks = overclockTimerRef.current > 0 ? 8 : 6;
        if (lockTickCdRef.current <= 0) {
          lockTickCdRef.current = overclockTimerRef.current > 0 ? 0.08 : 0.14;
          for (const e of enemiesRef.current) {
            if (lockedIdsRef.current.length >= maxLocks) break;
            if (lockedIdsRef.current.includes(e.id)) continue;
            const dx = e.x - d.x;
            const dy = e.y - d.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 285) {
              let aDiff = Math.atan2(dy, dx) - d.angle;
              while (aDiff > Math.PI) aDiff -= Math.PI * 2;
              while (aDiff < -Math.PI) aDiff += Math.PI * 2;
              if (Math.abs(aDiff) < 0.72) {
                lockedIdsRef.current = [...lockedIdsRef.current, e.id];
                setLockCount(lockedIdsRef.current.length);
                sound.playRotate();
                break;
              }
            }
          }
        }

        // Auto-Salvo launches when >= 3 locks (or >= 1 if overclocked / wave clean-up)
        if (autoSalvoRef.current && salvoCdRef.current <= 0) {
          const desired = enemiesRef.current.length <= 2 ? 1 : overclockTimerRef.current > 0 ? 3 : 2;
          if (lockedIdsRef.current.length >= desired) {
            fireSalvo();
          }
        }

        // Orbiting Wingman Pod auto-intercept darts
        if (wingmanTimerRef.current > 0) {
          wingmanFireCdRef.current -= dt;
          if (wingmanFireCdRef.current <= 0 && enemiesRef.current.length > 0) {
            wingmanFireCdRef.current = 0.38;
            const wx = d.x + Math.cos(elapsedRef.current * 3.8) * 28;
            const wy = d.y + Math.sin(elapsedRef.current * 3.8) * 28;
            const target = enemiesRef.current[0];
            const ang = Math.atan2(target.y - wy, target.x - wx);
            missilesRef.current.push({
              id: nextIdRef.current++,
              x: wx,
              y: wy,
              vx: Math.cos(ang) * 320,
              vy: Math.sin(ang) * 320,
              targetId: target.id,
              isDart: true,
              life: 1.4,
              trail: [],
            });
          }
        }

        // Update EMP Shockwave Rings
        empRingsRef.current = empRingsRef.current
          .map((r) => ({ ...r, radius: r.radius + 360 * dt, alpha: Math.max(0, 1 - r.radius / r.maxRadius) }))
          .filter((r) => r.radius < r.maxRadius);

        // Enemy AI (Wasps flank, Jammers project shields, Carriers deploy scouts)
        const spawnedMinis: DroneEnemy[] = [];
        for (const e of enemiesRef.current) {
          e.phase += dt * 2.2;
          if (e.stunTimer > 0) {
            e.stunTimer = Math.max(0, e.stunTimer - dt);
            continue;
          }
          if (e.kind === 'carrier') {
            e.x += e.vx * dt;
            if (e.x < 42 || e.x > W - 42) e.vx = -e.vx;
            e.y = 66 + Math.sin(e.phase) * 10;
            e.spawnCd -= dt;
            if (e.spawnCd <= 0 && enemiesRef.current.length + spawnedMinis.length < 10) {
              e.spawnCd = 4.6;
              spawnedMinis.push({
                id: nextIdRef.current++,
                kind: 'wasp',
                x: e.x,
                y: e.y + 18,
                vx: (Math.random() - 0.5) * 90,
                vy: 48,
                r: 10,
                hp: 1,
                maxHp: 1,
                shieldHp: 0,
                stunTimer: 0,
                fireCd: 1.8,
                spawnCd: 99,
                phase: Math.random() * 6,
              });
            }
          } else {
            // Orbit / flank toward comfortable mid-range from player
            const dx = d.x - e.x;
            const dy = d.y - e.y;
            const dist = Math.max(1, Math.hypot(dx, dy));
            const desiredDist = e.kind === 'jammer' ? 145 : 115;
            const radialPush = dist > desiredDist ? 42 : -36;
            const tx = -dy / dist;
            const ty = dx / dist;
            const orbitDir = e.id % 2 === 0 ? 1 : -1;
            e.vx += ((dx / dist) * radialPush + tx * orbitDir * 68 - e.vx) * Math.min(1, dt * 2.5);
            e.vy += ((dy / dist) * radialPush + ty * orbitDir * 68 - e.vy) * Math.min(1, dt * 2.5);
            e.x = Math.max(22, Math.min(W - 22, e.x + e.vx * dt * diffRef.current.speedScale));
            e.y = Math.max(26, Math.min(H - 50, e.y + e.vy * dt * diffRef.current.speedScale));
          }

          e.fireCd -= dt * diffRef.current.speedScale;
          if (e.fireCd <= 0) {
            e.fireCd = e.kind === 'carrier' ? 1.55 : e.kind === 'jammer' ? 2.1 : 2.3;
            const ang = Math.atan2(d.y - e.y, d.x - e.x);
            if (e.kind === 'carrier') {
              for (const off of [-0.28, 0, 0.28]) {
                enemyShotsRef.current.push({
                  x: e.x,
                  y: e.y + 10,
                  vx: Math.cos(ang + off) * 145,
                  vy: Math.sin(ang + off) * 145,
                  color: '#F59E0B',
                });
              }
            } else {
              enemyShotsRef.current.push({
                x: e.x,
                y: e.y,
                vx: Math.cos(ang) * 155,
                vy: Math.sin(ang) * 155,
                color: e.kind === 'jammer' ? '#14B8A6' : '#EF4444',
              });
            }
          }

          // Contact check with player drone
          if (d.invuln <= 0 && Math.hypot(e.x - d.x, e.y - d.y) < e.r + 13) {
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            d.invuln = 1.25;
            particlesRef.current.burst(d.x, d.y, '#EF4444', 16, 120);
            sound.playError();
            haptics.error();
            if (heartsRef.current <= 0) finishGame();
          }
        }
        if (spawnedMinis.length > 0) enemiesRef.current = [...enemiesRef.current, ...spawnedMinis];

        // Update Homing Missiles & Darts
        const nextMissiles: HomingMissile[] = [];
        for (const m of missilesRef.current) {
          m.life -= dt;
          if (m.life <= 0) continue;
          if (!m.isDart && m.targetId !== null) {
            const target = enemiesRef.current.find((e) => e.id === m.targetId) ?? enemiesRef.current[0];
            if (target) {
              const ang = Math.atan2(target.y - m.y, target.x - m.x);
              const spd = 310;
              m.vx += (Math.cos(ang) * spd - m.vx) * Math.min(1, dt * 8.5);
              m.vy += (Math.sin(ang) * spd - m.vy) * Math.min(1, dt * 8.5);
            }
          }
          m.trail.push({ x: m.x, y: m.y });
          if (m.trail.length > 8) m.trail.shift();
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          if (m.x < -20 || m.x > W + 20 || m.y < -20 || m.y > H + 20) continue;

          let hitEnemy: DroneEnemy | null = null;
          for (const e of enemiesRef.current) {
            if (Math.hypot(m.x - e.x, m.y - e.y) < e.r + 7) {
              hitEnemy = e;
              break;
            }
          }
          if (hitEnemy) {
            if (hitEnemy.shieldHp > 0) {
              hitEnemy.shieldHp -= m.isDart ? 1 : 2;
              particlesRef.current.burst(hitEnemy.x, hitEnemy.y, '#22D3EE', 7, 75);
            } else {
              hitEnemy.hp -= m.isDart ? 1 : 2;
              particlesRef.current.burst(hitEnemy.x, hitEnemy.y, '#60A5FA', 9, 85);
            }
            if (hitEnemy.hp <= 0) {
              const pts = hitEnemy.kind === 'carrier' ? 140 : hitEnemy.kind === 'jammer' ? 65 : 35;
              scoreRef.current += pts;
              setScore(scoreRef.current);
              empChargeRef.current = Math.min(100, empChargeRef.current + (hitEnemy.kind === 'carrier' ? 28 : 14));
              setEmpPct(Math.round(empChargeRef.current));
              particlesRef.current.burst(hitEnemy.x, hitEnemy.y, '#F59E0B', 16, 130);
              sound.playExplosion();
              if (Math.random() < (hitEnemy.kind === 'carrier' ? 0.85 : 0.24)) {
                const kinds: SupplyCrate['kind'][] = ['wingman', 'overclock', 'emp', 'hull'];
                cratesRef.current.push({
                  x: hitEnemy.x,
                  y: hitEnemy.y,
                  vy: 52,
                  kind: kinds[Math.floor(Math.random() * kinds.length)],
                  rot: 0,
                });
              }
            } else {
              scoreRef.current += 8;
              setScore(scoreRef.current);
            }
            continue;
          }
          nextMissiles.push(m);
        }
        missilesRef.current = nextMissiles;
        const alive = enemiesRef.current.filter((e) => e.hp > 0);
        if (alive.length !== enemiesRef.current.length) {
          enemiesRef.current = alive;
          const aliveSet = new Set(alive.map((e) => e.id));
          const pruned = lockedIdsRef.current.filter((id) => aliveSet.has(id));
          if (pruned.length !== lockedIdsRef.current.length) {
            lockedIdsRef.current = pruned;
            setLockCount(pruned.length);
          }
        }
        if (enemiesRef.current.length === 0) {
          waveRef.current += 1;
          setWave(waveRef.current);
          scoreRef.current += 100;
          setScore(scoreRef.current);
          particlesRef.current.popup(W / 2, H / 2 - 20, `SECTOR WAVE ${waveRef.current}`, '#38BDF8');
          spawnWave(waveRef.current);
          sound.playLevelUp();
        }

        // Update Enemy Shots
        const nextShots: EnemyShot[] = [];
        for (const s of enemyShotsRef.current) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.x < -12 || s.x > W + 12 || s.y < -12 || s.y > H + 12) continue;
          if (d.invuln <= 0 && Math.hypot(s.x - d.x, s.y - d.y) < 13) {
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            d.invuln = 1.25;
            particlesRef.current.burst(d.x, d.y, '#EF4444', 14, 105);
            sound.playError();
            haptics.error();
            if (heartsRef.current <= 0) finishGame();
            continue;
          }
          nextShots.push(s);
        }
        enemyShotsRef.current = nextShots;

        // Supply Crates
        const nextCrates: SupplyCrate[] = [];
        for (const c of cratesRef.current) {
          c.y += c.vy * dt;
          c.rot += dt * 3;
          if (c.y > H + 20) continue;
          if (Math.hypot(c.x - d.x, c.y - d.y) < 24) {
            sound.playPowerUp();
            haptics.powerUp();
            if (c.kind === 'wingman') {
              wingmanTimerRef.current = 9;
              setWingmanActive(true);
              particlesRef.current.popup(d.x, d.y - 20, 'WINGMAN TURRET!', '#38BDF8');
            } else if (c.kind === 'overclock') {
              overclockTimerRef.current = 8;
              setOverclockActive(true);
              particlesRef.current.popup(d.x, d.y - 20, '8-LOCK OVERCLOCK!', '#FACC15');
            } else if (c.kind === 'emp') {
              empChargeRef.current = Math.min(100, empChargeRef.current + 55);
              setEmpPct(Math.round(empChargeRef.current));
              particlesRef.current.popup(d.x, d.y - 20, '+EMP SURGE!', '#22D3EE');
            } else {
              heartsRef.current = Math.min(4, heartsRef.current + 1);
              setHearts(heartsRef.current);
              particlesRef.current.popup(d.x, d.y - 20, '+1 HULL REPAIR!', '#4ADE80');
            }
            continue;
          }
          nextCrates.push(c);
        }
        cratesRef.current = nextCrates;
      }

      // Render Tactical Radar Airspace
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
          canvas.width = W * dpr;
          canvas.height = H * dpr;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#060D1E';
          ctx.fillRect(0, 0, W, H);

          // Scrolling tactical hex-radar grid
          ctx.strokeStyle = 'rgba(37, 99, 235, 0.16)';
          ctx.lineWidth = 1;
          const offset = (elapsedRef.current * 24) % 34;
          for (let gx = 0; gx <= W; gx += 34) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, H);
            ctx.stroke();
          }
          for (let gy = offset - 34; gy <= H; gy += 34) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(W, gy);
            ctx.stroke();
          }

          const d = droneRef.current;

          // Radar Lock Cone emitted ahead of Strike-Drone
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.rotate(d.angle);
          const coneGrad = ctx.createRadialGradient(0, 0, 10, 0, 0, 260);
          coneGrad.addColorStop(0, overclockTimerRef.current > 0 ? 'rgba(250, 204, 21, 0.22)' : 'rgba(56, 189, 248, 0.18)');
          coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = coneGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, 265, -0.72, 0.72);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = 'rgba(96, 165, 250, 0.25)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();

          // EMP Rings
          for (const r of empRingsRef.current) {
            ctx.save();
            ctx.strokeStyle = `rgba(34, 211, 238, ${r.alpha})`;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // Supply Crates
          for (const c of cratesRef.current) {
            ctx.save();
            ctx.translate(c.x, c.y);
            ctx.rotate(Math.sin(c.rot) * 0.25);
            const col =
              c.kind === 'wingman' ? '#38BDF8' : c.kind === 'overclock' ? '#FACC15' : c.kind === 'emp' ? '#22D3EE' : '#4ADE80';
            ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
            ctx.strokeStyle = col;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(-11, -11, 22, 22, 6);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = col;
            ctx.font = 'bold 8px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(
              c.kind === 'wingman' ? 'WNG' : c.kind === 'overclock' ? '8X' : c.kind === 'emp' ? 'EMP' : '+HP',
              0,
              3
            );
            ctx.restore();
          }

          // Enemies + Numbered Multi-Lock Reticles
          for (const e of enemiesRef.current) {
            ctx.save();
            ctx.translate(e.x, e.y);
            if (e.shieldHp > 0) {
              ctx.strokeStyle = '#22D3EE';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              for (let s = 0; s < 6; s++) {
                const a = (s * Math.PI) / 3 + elapsedRef.current * 2;
                const px = Math.cos(a) * (e.r + 5);
                const py = Math.sin(a) * (e.r + 5);
                if (s === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.stroke();
            }

            if (e.kind === 'carrier') {
              ctx.fillStyle = e.stunTimer > 0 ? '#64748B' : '#B45309';
              ctx.strokeStyle = '#FCD34D';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.roundRect(-22, -14, 44, 28, 7);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#F59E0B';
              ctx.fillRect(-10, -8, 20, 16);
              // Carrier HP bar
              ctx.fillStyle = '#0F172A';
              ctx.fillRect(-20, -22, 40, 4);
              ctx.fillStyle = '#FACC15';
              ctx.fillRect(-20, -22, 40 * (e.hp / e.maxHp), 4);
            } else if (e.kind === 'jammer') {
              ctx.fillStyle = e.stunTimer > 0 ? '#64748B' : '#0F766E';
              ctx.strokeStyle = '#5EEAD4';
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.moveTo(0, -14);
              ctx.lineTo(14, 0);
              ctx.lineTo(0, 14);
              ctx.lineTo(-14, 0);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else {
              ctx.fillStyle = e.stunTimer > 0 ? '#64748B' : '#DC2626';
              ctx.strokeStyle = '#FCA5A5';
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.moveTo(0, -11);
              ctx.lineTo(11, 8);
              ctx.lineTo(0, 4);
              ctx.lineTo(-11, 8);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            }

            const lockIdx = lockedIdsRef.current.indexOf(e.id);
            if (lockIdx !== -1) {
              ctx.rotate(elapsedRef.current * 2.4);
              ctx.strokeStyle = '#FACC15';
              ctx.lineWidth = 2;
              ctx.strokeRect(-e.r - 5, -e.r - 5, (e.r + 5) * 2, (e.r + 5) * 2);
              ctx.rotate(-elapsedRef.current * 2.4);
              ctx.fillStyle = '#FACC15';
              ctx.font = 'bold 10px monospace';
              ctx.textAlign = 'center';
              ctx.fillText(`${lockIdx + 1}`, e.r + 9, -e.r - 2);
            }
            ctx.restore();
          }

          // Missiles & Contrails
          for (const m of missilesRef.current) {
            if (!m.isDart && m.trail.length > 1) {
              ctx.strokeStyle = 'rgba(96, 165, 250, 0.55)';
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              m.trail.forEach((pt, idx) => {
                if (idx === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
              });
              ctx.stroke();
            }
            ctx.fillStyle = m.isDart ? '#38BDF8' : '#FACC15';
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.isDart ? 3 : 4.2, 0, Math.PI * 2);
            ctx.fill();
          }

          // Enemy Shots
          for (const s of enemyShotsRef.current) {
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(s.x, s.y, 1.8, 0, Math.PI * 2);
            ctx.fill();
          }

          // Orbiting Wingman Turret
          if (wingmanTimerRef.current > 0) {
            const wx = d.x + Math.cos(elapsedRef.current * 3.8) * 28;
            const wy = d.y + Math.sin(elapsedRef.current * 3.8) * 28;
            ctx.fillStyle = '#38BDF8';
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(wx, wy, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          // Twin-Rotor Strike-Drone Figure
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.rotate(d.angle + Math.PI / 2);
          ctx.globalAlpha = d.invuln > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0 ? 0.45 : 1;

          // Quad/Twin Rotor Arms & Spinning Blades
          ctx.strokeStyle = '#60A5FA';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(-14, -4);
          ctx.lineTo(14, -4);
          ctx.stroke();
          for (const rx of [-14, 14]) {
            ctx.strokeStyle = 'rgba(147, 197, 253, 0.7)';
            ctx.lineWidth = 2;
            const bx = Math.cos(d.rotorAngle + rx) * 8;
            const by = Math.sin(d.rotorAngle + rx) * 3;
            ctx.beginPath();
            ctx.moveTo(rx - bx, -4 - by);
            ctx.lineTo(rx + bx, -4 + by);
            ctx.stroke();
          }

          // Sleek Strike-Drone Chassis
          ctx.fillStyle = '#2563EB';
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(0, -15);
          ctx.lineTo(10, 6);
          ctx.lineTo(0, 12);
          ctx.lineTo(-10, 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.arc(0, -2, 3.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();

          particlesRef.current.draw(ctx);
        }
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishGame, fireSalvo, spawnWave]);

  return (
    <GameLayout
      gameId="dronestrike"
      gameState={gameState}
      score={score}
      won={wave >= startWave + 2 || score >= 450}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-1.5 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 font-bold">W{wave}</span>
          <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold">
            LOCKS {lockCount}/{overclockActive ? 8 : 6}
          </span>
          {wingmanActive && <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 font-bold">WING</span>}
          <span className="flex items-center gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'}`} />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-blue-300 flex items-center gap-1">
            <Radar className="w-3.5 h-3.5" /> 360° Radar Lock &amp; EMP
          </span>
          <div className="flex items-center gap-1.5">
            <ControlModeToggle compact />
            <button
              type="button"
              onClick={() => setAutoSalvo((v) => !v)}
              className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                autoSalvo
                  ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              Auto-Salvo: {autoSalvo ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          onPointerDown={(e) => handleCanvasPointer(e.clientX, e.clientY, true)}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'touch') {
              handleCanvasPointer(e.clientX, e.clientY, true);
            }
          }}
          onPointerUp={() => {
            pointerTargetRef.current = null;
          }}
          className="w-full max-w-[340px] aspect-[340/410] rounded-2xl border border-blue-500/30 shadow-xl touch-none"
        />

        <div className="w-full max-w-[340px] flex items-center justify-between gap-2">
          <VirtualJoystick
            size={92}
            onChange={(vec) => {
              joyVecRef.current = vec;
            }}
          />
          <div className="flex-1 grid grid-cols-2 gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                fireSalvo();
              }}
              className="h-14 rounded-xl bg-blue-600 active:bg-blue-500 text-white font-display font-bold text-xs flex flex-col items-center justify-center gap-0.5 cursor-pointer touch-none shadow-lg"
            >
              <Crosshair className="w-4 h-4" />
              <span>SALVO ({lockCount})</span>
            </button>
            <button
              type="button"
              disabled={empPct < 100}
              onPointerDown={(e) => {
                e.preventDefault();
                triggerEmp();
              }}
              className={`h-14 rounded-xl font-display font-bold text-xs flex flex-col items-center justify-center gap-0.5 touch-none shadow-lg transition-all ${
                empPct >= 100
                  ? 'bg-cyan-500 active:bg-cyan-400 text-slate-950 cursor-pointer animate-pulse'
                  : 'bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              {empPct >= 100 ? <Sparkles className="w-4 h-4" /> : empPct >= 50 ? <Zap className="w-4 h-4" /> : <Shield className="w-4 h-4" />}
              <span>EMP {empPct}%</span>
            </button>
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
