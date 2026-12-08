import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Anchor,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  EyeOff,
  Flame,
  Heart,
  KeyRound,
  Shield,
  Sword,
  Zap,
} from 'lucide-react';
import { useApp } from '../../../../context/AppContext';
import { GameId, SessionRewardSummary } from '../../../../types';
import { getDifficultyConfig } from '../../../../utils/difficulty';
import { haptics } from '../../../../utils/haptics';
import { HoldButton } from '../../../../utils/multiTouch';
import { ParticleSystem } from '../../../../utils/particles';
import { createSeededRng } from '../../../../utils/seededRng';
import { sound } from '../../../../utils/sound';
import { ControlModeToggle, JoystickVector, VirtualJoystick } from '../../../ui/VirtualJoystick';
import { GameLayout, PlayState } from '../../GameLayout';
import { ADV_H as H, ADV_W as W, drawLobbyRivalMarker, setupAdventureCanvas } from './AdventureShared';

function rayRectIntersect(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  rect: { x: number; y: number; w: number; h: number }
): number {
  let tmin = 0;
  let tmax = maxDist;
  if (Math.abs(dx) < 1e-6) {
    if (ox < rect.x || ox > rect.x + rect.w) return maxDist;
  } else {
    const inv = 1 / dx;
    let t1 = (rect.x - ox) * inv;
    let t2 = (rect.x + rect.w - ox) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return maxDist;
  }
  if (Math.abs(dy) < 1e-6) {
    if (oy < rect.y || oy > rect.y + rect.h) return maxDist;
  } else {
    const inv = 1 / dy;
    let t1 = (rect.y - oy) * inv;
    let t2 = (rect.y + rect.h - oy) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return maxDist;
  }
  return tmin >= 0 ? Math.min(maxDist, tmin) : maxDist;
}

function getBlockedRayDist(
  ox: number,
  oy: number,
  ang: number,
  maxDist: number,
  rects: { x: number; y: number; w: number; h: number }[]
): number {
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  let best = maxDist;
  for (const r of rects) {
    const d = rayRectIntersect(ox, oy, dx, dy, best, r);
    if (d < best) best = d;
  }
  return best;
}

// ============================================================================
// 1. RELIC RAIDER — Classic Top-Down Relic & Key Dungeon Crawler
// ============================================================================
export function RelicRaiderGame({ gameId }: { gameId: GameId }) {
  const { settings, recordGameSession, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [floor, setFloor] = useState(1);
  const [hearts, setHearts] = useState(3);
  const [hasKey, setHasKey] = useState(false);
  const [dashReady, setDashReady] = useState(true);
  const [shieldOn, setShieldOn] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const lobbyRoomSeedRef = useRef(lobbyMatch ? `${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}` : '');
  lobbyRoomSeedRef.current = lobbyMatch ? `${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}` : '';

  const COLS = 11;
  const ROWS = 12;
  const CW = W / COLS;
  const CH = H / ROWS;

  const wallsRef = useRef<{ x: number; y: number; w: number; h: number }[]>([]);
  const itemsRef = useRef<{ x: number; y: number; kind: 'key' | 'relic' | 'shield' | 'boots'; collected: boolean }[]>([]);
  const sentriesRef = useRef<{ x: number; y: number; vx: number; vy: number; r: number; stun: number }[]>([]);
  const spikesRef = useRef<{ x: number; y: number; r: number; phase: number }[]>([]);
  const playerRef = useRef({ x: W / 2, y: H - 34, facing: -Math.PI / 2 });
  const portalRef = useRef({ x: W / 2, y: 28 });
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const particlesRef = useRef(new ParticleSystem());
  const scoreRef = useRef(0);
  const floorRef = useRef(1);
  const heartsRef = useRef(3);
  const hasKeyRef = useRef(false);
  const shieldTimerRef = useRef(0);
  const bootsTimerRef = useRef(0);
  const invulnRef = useRef(0);
  const dashRef = useRef(0);
  const dashCdRef = useRef(0);
  const elapsedRef = useRef(0);
  const recordedRef = useRef(false);

  const loadFloor = useCallback((lvl: number) => {
    const cfg = diffRef.current;
    const rng = lobbyRoomSeedRef.current ? createSeededRng(`${lobbyRoomSeedRef.current}:f${lvl}`) : Math.random;
    const walls: { x: number; y: number; w: number; h: number }[] = [];
    const cells = [
      { c: 2, r: 2 }, { c: 8, r: 2 }, { c: 5, r: 3 },
      { c: 2, r: 5 }, { c: 8, r: 5 }, { c: 5, r: 6 },
      { c: 2, r: 8 }, { c: 8, r: 8 }, { c: 5, r: 9 },
    ];
    const wallCount = Math.min(7, 4 + Math.floor(lvl / 2));
    for (let i = 0; i < wallCount; i++) {
      const cell = cells[(i * 2 + lvl) % cells.length];
      walls.push({ x: cell.c * CW + 2, y: cell.r * CH + 2, w: CW - 4, h: CH - 4 });
    }
    const blocked = (px: number, py: number, pad = 12) =>
      walls.some((w) => px + pad > w.x && px - pad < w.x + w.w && py + pad > w.y && py - pad < w.y + w.h);
    const openPos = () => {
      for (let k = 0; k < 40; k++) {
        const c = 1 + Math.floor(rng() * (COLS - 2));
        const r = 1 + Math.floor(rng() * (ROWS - 3));
        const x = c * CW + CW / 2;
        const y = Math.max(38, Math.min(H - 56, r * CH + CH / 2));
        if (Math.hypot(x - W / 2, y - (H - 34)) > 72 && !blocked(x, y, 13)) return { x, y };
      }
      return { x: W / 2, y: 110 };
    };
    const items: { x: number; y: number; kind: 'key' | 'relic' | 'shield' | 'boots'; collected: boolean }[] = [
      { ...openPos(), kind: 'key', collected: false },
    ];
    for (let i = 0; i < 5; i++) items.push({ ...openPos(), kind: 'relic', collected: false });
    if (rng() < 0.72 * cfg.powerUpRateScale) items.push({ ...openPos(), kind: 'shield', collected: false });
    if (rng() < 0.65 * cfg.powerUpRateScale) items.push({ ...openPos(), kind: 'boots', collected: false });

    const sentries: { x: number; y: number; vx: number; vy: number; r: number; stun: number }[] = [];
    const sc = Math.min(6, 2 + lvl);
    for (let i = 0; i < sc; i++) {
      const pos = openPos();
      const spd = (40 + lvl * 7) * cfg.speedScale;
      const horiz = i % 2 === 0;
      sentries.push({ x: pos.x, y: pos.y, vx: horiz ? spd : 0, vy: horiz ? 0 : spd, r: 10, stun: 0 });
    }
    const spikes: { x: number; y: number; r: number; phase: number }[] = [];
    for (let i = 0; i < Math.min(4, 1 + Math.floor(lvl / 2)); i++) {
      const pos = openPos();
      spikes.push({ x: pos.x, y: pos.y, r: 13, phase: i * 1.1 });
    }

    wallsRef.current = walls;
    itemsRef.current = items;
    sentriesRef.current = sentries;
    spikesRef.current = spikes;
    playerRef.current = { x: W / 2, y: H - 34, facing: -Math.PI / 2 };
    portalRef.current = { x: lvl % 2 === 1 ? W / 2 : 52, y: 28 };
    hasKeyRef.current = false;
    setHasKey(false);
    floorRef.current = lvl;
    setFloor(lvl);
  }, [CH, CW]);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: Math.round(playerRef.current.x), y: Math.round(playerRef.current.y), x2: Number(playerRef.current.facing.toFixed(2)), s: floorRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : floorRef.current >= 3 || scoreRef.current >= 450;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(recordGameSession({ gameId, score: scoreRef.current, won, durationSeconds: elapsedRef.current }));
  }, [gameId, recordGameSession, reportLobbyLive]);

  const hitPlayer = useCallback(
    (x: number, y: number) => {
      if (invulnRef.current > 0) return;
      if (shieldTimerRef.current > 0) {
        shieldTimerRef.current = 0;
        setShieldOn(false);
        invulnRef.current = 1;
        sound.playBreak();
        haptics.impact();
        particlesRef.current.burst(x, y, '#22D3EE', 14, 110);
      } else {
        heartsRef.current -= 1;
        setHearts(heartsRef.current);
        invulnRef.current = 1.15;
        sound.playError();
        haptics.error();
        particlesRef.current.burst(x, y, '#EF4444', 16, 115);
        if (heartsRef.current <= 0) finishGame();
      }
    },
    [finishGame]
  );

  const triggerDash = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || dashCdRef.current > 0) return;
    dashRef.current = 0.24;
    dashCdRef.current = 1.45;
    invulnRef.current = Math.max(invulnRef.current, 0.34);
    setDashReady(false);
    sound.playJump();
    haptics.powerUp();
    const p = playerRef.current;
    particlesRef.current.burst(p.x, p.y, '#38BDF8', 12, 105);
    // Dash shockwave briefly stuns nearby temple golems!
    for (const s of sentriesRef.current) {
      if (Math.hypot(s.x - p.x, s.y - p.y) < 58) {
        s.stun = 1.6;
        particlesRef.current.burst(s.x, s.y, '#FDE047', 8, 80);
      }
    }
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    scoreRef.current = 0;
    heartsRef.current = 3;
    elapsedRef.current = 0;
    shieldTimerRef.current = 0;
    bootsTimerRef.current = 0;
    invulnRef.current = 0;
    dashRef.current = 0;
    dashCdRef.current = 0;
    particlesRef.current.clear();
    setScore(0);
    setHearts(3);
    setShieldOn(false);
    setDashReady(true);
    loadFloor(1);
    if (lobbyMatch) {
      reportLobbyLive({ x: W / 2, y: H - 34, x2: Number((-Math.PI / 2).toFixed(2)), s: 1, p: 1, t: 0 }, true);
    }
    setGameState('PLAYING');
    sound.playTap();
  }, [loadFloor, lobbyMatch, reportLobbyLive]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keysRef.current.left = true;
      if (e.key === 'ArrowRight') keysRef.current.right = true;
      if (e.key === 'ArrowUp') keysRef.current.up = true;
      if (e.key === 'ArrowDown') keysRef.current.down = true;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        triggerDash();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keysRef.current.left = false;
      if (e.key === 'ArrowRight') keysRef.current.right = false;
      if (e.key === 'ArrowUp') keysRef.current.up = false;
      if (e.key === 'ArrowDown') keysRef.current.down = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [triggerDash]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        if (shieldTimerRef.current > 0) {
          shieldTimerRef.current = Math.max(0, shieldTimerRef.current - dt);
          if (shieldTimerRef.current === 0) setShieldOn(false);
        }
        if (bootsTimerRef.current > 0) bootsTimerRef.current = Math.max(0, bootsTimerRef.current - dt);
        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        if (dashRef.current > 0) dashRef.current = Math.max(0, dashRef.current - dt);
        if (dashCdRef.current > 0) {
          dashCdRef.current = Math.max(0, dashCdRef.current - dt);
          if (dashCdRef.current === 0) setDashReady(true);
        }
        let dx = joyVecRef.current.x;
        let dy = joyVecRef.current.y;
        if (keysRef.current.left) dx -= 1;
        if (keysRef.current.right) dx += 1;
        if (keysRef.current.up) dy -= 1;
        if (keysRef.current.down) dy += 1;
        const mag = Math.hypot(dx, dy);
        const p = playerRef.current;
        if (mag > 0.08) {
          const spd = 136 * (bootsTimerRef.current > 0 ? 1.38 : 1) * (dashRef.current > 0 ? 1.85 : 1);
          const nx = dx / Math.max(1, mag);
          const ny = dy / Math.max(1, mag);
          p.facing = Math.atan2(ny, nx);
          const tx = Math.max(14, Math.min(W - 14, p.x + nx * spd * dt));
          if (!wallsRef.current.some((w) => tx + 10 > w.x && tx - 10 < w.x + w.w && p.y + 10 > w.y && p.y - 10 < w.y + w.h)) p.x = tx;
          const ty = Math.max(14, Math.min(H - 14, p.y + ny * spd * dt));
          if (!wallsRef.current.some((w) => p.x + 10 > w.x && p.x - 10 < w.x + w.w && ty + 10 > w.y && ty - 10 < w.y + w.h)) p.y = ty;
        }
        for (const sp of spikesRef.current) {
          if ((elapsedRef.current + sp.phase) % 2.6 > 1.85 && Math.hypot(p.x - sp.x, p.y - sp.y) < sp.r - 3) {
            hitPlayer(p.x, p.y);
          }
        }
        for (const it of itemsRef.current) {
          if (it.collected || Math.hypot(p.x - it.x, p.y - it.y) > 19) continue;
          it.collected = true;
          if (it.kind === 'key') {
            hasKeyRef.current = true;
            setHasKey(true);
            scoreRef.current += 75;
            sound.playPowerUp();
            haptics.powerUp();
            particlesRef.current.burst(it.x, it.y, '#FACC15', 14, 100);
          } else if (it.kind === 'relic') {
            scoreRef.current += 45;
            sound.playScore();
            haptics.score();
            particlesRef.current.burst(it.x, it.y, '#FACC15', 10, 80);
          } else if (it.kind === 'shield') {
            shieldTimerRef.current = 7 * diffRef.current.powerUpDurationScale;
            setShieldOn(true);
            sound.playPowerUp();
          } else {
            bootsTimerRef.current = 6 * diffRef.current.powerUpDurationScale;
            sound.playPowerUp();
          }
          setScore(scoreRef.current);
        }
        if (hasKeyRef.current && Math.hypot(p.x - portalRef.current.x, p.y - portalRef.current.y) < 22) {
          scoreRef.current += 140 + floorRef.current * 45;
          setScore(scoreRef.current);
          if (floorRef.current % 2 === 0 && heartsRef.current < 3) {
            heartsRef.current += 1;
            setHearts(heartsRef.current);
          }
          sound.playLevelUp();
          haptics.win();
          loadFloor(floorRef.current + 1);
        }
        for (const s of sentriesRef.current) {
          if (s.stun > 0) {
            s.stun = Math.max(0, s.stun - dt);
            continue;
          }
          const nx = s.x + s.vx * dt;
          if (nx < 14 || nx > W - 14 || wallsRef.current.some((w) => nx + s.r > w.x && nx - s.r < w.x + w.w && s.y + s.r > w.y && s.y - s.r < w.y + w.h)) s.vx *= -1;
          else s.x = nx;
          const ny = s.y + s.vy * dt;
          if (ny < 14 || ny > H - 14 || wallsRef.current.some((w) => s.x + s.r > w.x && s.x - s.r < w.x + w.w && ny + s.r > w.y && ny - s.r < w.y + w.h)) s.vy *= -1;
          else s.y = ny;
          if (Math.hypot(p.x - s.x, p.y - s.y) < s.r + 10) hitPlayer(p.x, p.y);
        }
        if (isLobbyRef.current) {
          reportLobbyLive({ x: Math.round(p.x), y: Math.round(p.y), x2: Number(p.facing.toFixed(2)), s: floorRef.current, p: 1, t: scoreRef.current });
        }
      }
      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        const t = elapsedRef.current;
        // Rich Torchlit Sandstone Temple Floor
        ctx.fillStyle = '#120C07';
        ctx.fillRect(0, 0, W, H);
        for (let r = 0; r < ROWS; r++) {
          for (let col = 0; col < COLS; col++) {
            const tx = col * CW;
            const ty = r * CH;
            const even = (r + col) % 2 === 0;
            ctx.fillStyle = even ? '#1F1710' : '#281E14';
            ctx.fillRect(tx + 0.5, ty + 0.5, CW - 1, CH - 1);
            // Top-left stone bevel highlight & bottom-right shadow
            ctx.fillStyle = 'rgba(254, 243, 199, 0.04)';
            ctx.fillRect(tx + 1, ty + 1, CW - 2, 2);
            ctx.fillRect(tx + 1, ty + 1, 2, CH - 2);
            ctx.strokeStyle = 'rgba(120, 53, 15, 0.28)';
            ctx.lineWidth = 1;
            ctx.strokeRect(tx + 0.5, ty + 0.5, CW - 1, CH - 1);
            // Subtle stone cracks / carved temple inlay on center-ish tiles
            if ((r * 7 + col * 11) % 9 === 0) {
              ctx.strokeStyle = 'rgba(245, 158, 11, 0.09)';
              ctx.beginPath();
              ctx.moveTo(tx + 6, ty + 6);
              ctx.lineTo(tx + 12, ty + 12);
              ctx.lineTo(tx + 9, ty + 18);
              ctx.stroke();
            }
          }
        }

        // Temple Center Mosaic Medallion
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.strokeStyle = 'rgba(217, 119, 6, 0.16)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.lineTo(24, 0);
        ctx.lineTo(0, 24);
        ctx.lineTo(-24, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();

        // Outer Sandstone Perimeter Masonry Trim
        ctx.strokeStyle = '#451A03';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, W - 8, H - 8);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(8, 8, W - 16, H - 16);

        // Animated Iron Wall Torch Sconces + Warm Radiance
        for (const [tx, ty] of [[14, 18], [W - 14, 18], [14, H - 18], [W - 14, H - 18]]) {
          const flk = 28 + Math.sin(t * 15 + tx * 0.3 + ty * 0.2) * 5;
          const tg = ctx.createRadialGradient(tx, ty, 2, tx, ty, flk * 2.3);
          tg.addColorStop(0, 'rgba(251, 191, 36, 0.48)');
          tg.addColorStop(0.55, 'rgba(249, 115, 22, 0.14)');
          tg.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = tg;
          ctx.beginPath();
          ctx.arc(tx, ty, flk * 2.3, 0, Math.PI * 2);
          ctx.fill();

          // Sconce bracket & flame
          ctx.fillStyle = '#44403C';
          ctx.fillRect(tx - 3, ty + 1, 6, 6);
          ctx.fillStyle = '#F97316';
          ctx.beginPath();
          ctx.ellipse(tx, ty - 2, 4.5, 6.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.ellipse(tx, ty - 1, 2.3, 3.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Mechanical Pressure-Plate Spike Traps (with warning telegraph)
        for (const sp of spikesRef.current) {
          const cycle = (t + sp.phase) % 2.6;
          const telegraph = cycle > 1.38 && cycle <= 1.85;
          const hot = cycle > 1.85;
          ctx.save();
          ctx.translate(sp.x, sp.y);
          ctx.fillStyle = '#1C1917';
          ctx.beginPath();
          ctx.arc(0, 0, sp.r + 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = hot
            ? 'rgba(239, 68, 68, 0.55)'
            : telegraph
              ? 'rgba(251, 191, 36, 0.36)'
              : 'rgba(120, 113, 108, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, sp.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = hot ? '#FCA5A5' : telegraph ? '#FBBF24' : '#78716C';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Pit socket holes
          const holes = [[-5, -4], [5, -4], [-5, 4], [5, 4], [0, 0]];
          for (const [ox, oy] of holes) {
            ctx.fillStyle = '#0C0A09';
            ctx.beginPath();
            ctx.arc(ox, oy, 2.1, 0, Math.PI * 2);
            ctx.fill();
            if (hot) {
              ctx.fillStyle = '#E2E8F0';
              ctx.beginPath();
              ctx.moveTo(ox, oy - 6);
              ctx.lineTo(ox + 3, oy + 2);
              ctx.lineTo(ox - 3, oy + 2);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#94A3B8';
              ctx.beginPath();
              ctx.moveTo(ox, oy - 6);
              ctx.lineTo(ox + 3, oy + 2);
              ctx.lineTo(ox, oy + 2);
              ctx.closePath();
              ctx.fill();
            } else if (telegraph) {
              ctx.fillStyle = '#FACC15';
              ctx.beginPath();
              ctx.arc(ox, oy, 1.4, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }

        // 3D-Beveled Carved Sandstone Pillars
        for (const w of wallsRef.current) {
          // Drop shadow
          ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
          ctx.beginPath();
          ctx.roundRect(w.x + 3, w.y + 5, w.w, w.h, 6);
          ctx.fill();

          const wg = ctx.createLinearGradient(w.x, w.y, w.x, w.y + w.h);
          wg.addColorStop(0, '#78716C');
          wg.addColorStop(0.35, '#57534E');
          wg.addColorStop(1, '#292524');
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.roundRect(w.x, w.y, w.w, w.h, 5);
          ctx.fill();

          // Inner carved plateau + rune glyph
          ctx.fillStyle = '#44403C';
          ctx.beginPath();
          ctx.roundRect(w.x + 4, w.y + 4, w.w - 8, w.h - 10, 3);
          ctx.fill();
          ctx.strokeStyle = '#D97706';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(w.x + 0.5, w.y + 0.5, w.w - 1, w.h - 1, 5);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
          ctx.lineWidth = 1.2;
          const cx = w.x + w.w / 2;
          const cy = w.y + w.h / 2 - 1;
          ctx.beginPath();
          ctx.moveTo(cx, cy - 6);
          ctx.lineTo(cx + 6, cy);
          ctx.lineTo(cx, cy + 6);
          ctx.lineTo(cx - 6, cy);
          ctx.closePath();
          ctx.stroke();
        }

        // Swirling Cyan Ancient Exit Portal Dais
        const pt = portalRef.current;
        ctx.save();
        ctx.translate(pt.x, pt.y);
        if (hasKeyRef.current) {
          const pg = ctx.createRadialGradient(0, 0, 3, 0, 0, 26);
          pg.addColorStop(0, '#ECFEFF');
          pg.addColorStop(0.45, 'rgba(34, 211, 238, 0.72)');
          pg.addColorStop(1, 'rgba(6, 182, 212, 0)');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.rotate(t * 2.4);
          ctx.strokeStyle = '#67E8F9';
          ctx.lineWidth = 2.6;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(30, 41, 59, 0.85)';
          ctx.beginPath();
          ctx.arc(0, 0, 17, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = 2;
          for (let bx = -9; bx <= 9; bx += 6) {
            ctx.beginPath();
            ctx.moveTo(bx, -12);
            ctx.lineTo(bx, 12);
            ctx.stroke();
          }
        }
        ctx.fillStyle = hasKeyRef.current ? '#082F49' : '#E2E8F0';
        ctx.font = '800 8.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(hasKeyRef.current ? 'EXIT' : 'LOCK', 0, 0.5);
        ctx.restore();

        // Faceted Relics, Ornate Brass Key, & Power Orbs
        for (const it of itemsRef.current) {
          if (it.collected) continue;
          const bob = Math.sin(t * 4.2 + it.x * 0.2) * 2.2;
          ctx.save();
          ctx.translate(it.x, it.y + bob);
          // Floor shadow beneath floating item
          ctx.fillStyle = 'rgba(0,0,0,0.38)';
          ctx.beginPath();
          ctx.ellipse(0, 11 - bob, 7, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();

          if (it.kind === 'key') {
            const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
            aura.addColorStop(0, 'rgba(250, 204, 21, 0.45)');
            aura.addColorStop(1, 'rgba(250, 204, 21, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(0, 0, 16, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#FEF08A';
            ctx.fillStyle = '#FACC15';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(-4, 0, 5.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#422006';
            ctx.beginPath();
            ctx.arc(-4, 0, 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(0.5, -1.8, 10, 3.6);
            ctx.fillRect(6, 1.5, 2.4, 3.8);
            ctx.fillRect(9.2, 1.5, 2.2, 3);
          } else if (it.kind === 'relic') {
            const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
            aura.addColorStop(0, 'rgba(245, 158, 11, 0.45)');
            aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(0, 0, 14, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.lineTo(8.5, 0);
            ctx.lineTo(0, 10);
            ctx.lineTo(-8.5, 0);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#FDE047';
            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.lineTo(8.5, 0);
            ctx.lineTo(0, 0);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#FEF9C3';
            ctx.lineWidth = 1.3;
            ctx.stroke();
            ctx.fillStyle = '#10B981';
            ctx.beginPath();
            ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const isShield = it.kind === 'shield';
            ctx.fillStyle = isShield ? 'rgba(34, 211, 238, 0.28)' : 'rgba(52, 211, 153, 0.28)';
            ctx.beginPath();
            ctx.arc(0, 0, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = isShield ? '#0EA5E9' : '#10B981';
            ctx.beginPath();
            ctx.arc(0, 0, 9.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.fillStyle = '#FFFFFF';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(isShield ? 'S' : '⚡', 0, 0.5);
          }
          ctx.restore();
        }

        // Articulated Obsidian Temple Golem Sentries
        for (const s of sentriesRef.current) {
          const hover = Math.sin(t * 6 + s.x * 0.1) * 1.4;
          ctx.save();
          ctx.translate(s.x, s.y + hover);
          // Shadow
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          ctx.ellipse(0, s.r + 3 - hover, s.r, 4, 0, 0, Math.PI * 2);
          ctx.fill();

          // Pauldrons
          ctx.fillStyle = s.stun > 0 ? '#475569' : '#7F1D1D';
          ctx.fillRect(-s.r - 3, -5, 4, 9);
          ctx.fillRect(s.r - 1, -5, 4, 9);

          // Main obsidian-crimson hull
          const gg = ctx.createLinearGradient(-s.r, -s.r, s.r, s.r);
          gg.addColorStop(0, s.stun > 0 ? '#64748B' : '#DC2626');
          gg.addColorStop(1, s.stun > 0 ? '#334155' : '#450A0A');
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.roundRect(-s.r, -s.r, s.r * 2, s.r * 2, 5);
          ctx.fill();
          ctx.strokeStyle = s.stun > 0 ? '#38BDF8' : '#FCA5A5';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Horned helm / chest rune core
          ctx.fillStyle = s.stun > 0 ? '#38BDF8' : '#FACC15';
          ctx.beginPath();
          ctx.moveTo(0, 1);
          ctx.lineTo(3.5, 4.5);
          ctx.lineTo(0, 8);
          ctx.lineTo(-3.5, 4.5);
          ctx.closePath();
          ctx.fill();

          // Glowing visor slit
          ctx.fillStyle = '#0F172A';
          ctx.fillRect(-6, -5, 12, 4);
          ctx.fillStyle = s.stun > 0 ? '#BAE6FD' : '#FEF08A';
          ctx.fillRect(-5, -4, 3.5, 2.5);
          ctx.fillRect(1.5, -4, 3.5, 2.5);

          if (s.stun > 0) {
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.arc(0, 0, s.r + 5, t * 5, t * 5 + Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        }

        // Adventurer Explorer Hero + Torchlight Cone
        const p = playerRef.current;
        if (invulnRef.current <= 0 || Math.floor(t * 14) % 2 === 0) {
          // Warm directional torchlight ahead of explorer
          const lx = p.x + Math.cos(p.facing) * 26;
          const ly = p.y + Math.sin(p.facing) * 26;
          const torchBeam = ctx.createRadialGradient(lx, ly, 4, lx, ly, 58);
          torchBeam.addColorStop(0, 'rgba(253, 224, 71, 0.20)');
          torchBeam.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.fillStyle = torchBeam;
          ctx.beginPath();
          ctx.arc(lx, ly, 58, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.translate(p.x, p.y);
          // Ground shadow
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.beginPath();
          ctx.ellipse(0, 9, 9, 4, 0, 0, Math.PI * 2);
          ctx.fill();

          if (dashRef.current > 0) {
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 16, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (shieldTimerRef.current > 0) {
            ctx.strokeStyle = '#22D3EE';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(0, 0, 17, 0, Math.PI * 2);
            ctx.stroke();
          }

          ctx.rotate(p.facing + Math.PI / 2);
          // Trailing Scarf/Cape & Leather Pack
          ctx.fillStyle = '#B91C1C';
          ctx.beginPath();
          ctx.moveTo(-5, 4);
          ctx.lineTo(5, 4);
          ctx.lineTo(7, 13);
          ctx.lineTo(-7, 13);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#78350F';
          ctx.beginPath();
          ctx.roundRect(-6, 3, 12, 5.5, 2);
          ctx.fill();

          // Cobalt Adventurer Shoulders & Tunic
          ctx.fillStyle = '#0284C7';
          ctx.beginPath();
          ctx.roundRect(-8.5, -7, 17, 13, 5);
          ctx.fill();
          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Handheld Torch extending forward-right
          ctx.fillStyle = '#78350F';
          ctx.fillRect(6, -11, 2.8, 7);
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(7.4, -12, 3.2 + Math.sin(t * 18) * 0.6, 0, Math.PI * 2);
          ctx.fill();

          // Fedora Hat Brim, Band & Crown
          ctx.fillStyle = '#B45309';
          ctx.beginPath();
          ctx.ellipse(0, -1, 10.5, 5.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#78350F';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.arc(0, -2, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF3C7';
          ctx.beginPath();
          ctx.arc(-1.5, -3.5, 1.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        if (isLobbyRef.current && oppLiveRef.current && oppLiveRef.current.p !== 0) {
          const sameFloor = (oppLiveRef.current.s ?? floorRef.current) === floorRef.current;
          drawLobbyRivalMarker(ctx, oppLiveRef.current.x, oppLiveRef.current.y, lobbyRoleRef.current, oppNameRef.current, {
            shape: 'arrow',
            angle: (oppLiveRef.current.x2 ?? -Math.PI / 2) + Math.PI / 2,
            alpha: sameFloor ? 0.82 : 0.36,
          });
        }
        particlesRef.current.draw(ctx);

        // Soft dungeon edge vignette
        const vig = ctx.createRadialGradient(W / 2, H / 2, W * 0.38, W / 2, H / 2, W * 0.82);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(6,4,2,0.38)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [hitPlayer, loadFloor, reportLobbyLive, CH, CW]);

  const setDir = (d: keyof typeof keysRef.current, v: boolean) => {
    keysRef.current[d] = v;
  };

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : floor >= 3 || score >= 450}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold">FL {floor}</span>
          <span className={`flex items-center gap-1 font-bold ${hasKey ? 'text-amber-400' : 'text-slate-500'}`}>
            <KeyRound className="w-3.5 h-3.5" />
            {hasKey ? 'KEY' : '---'}
          </span>
          {shieldOn && <Shield className="w-3.5 h-3.5 text-cyan-400" />}
          <span className="flex items-center gap-0.5">
            {[0, 1, 2].map((i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'}`} />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none min-h-0">
        <canvas ref={canvasRef} className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none" />
        <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
          {settings.controlMode === 'joystick' ? (
            <VirtualJoystick size={108} onChange={(v) => { joyVecRef.current = v; }} />
          ) : (
            <div className="grid grid-cols-3 gap-1.5 w-[168px]">
              <div />
              <HoldButton onHoldChange={(v) => setDir('up', v)} className="h-11 rounded-xl bg-slate-800 active:bg-amber-600 text-white flex items-center justify-center" aria-label="Move Up"><ArrowUp className="w-5 h-5" /></HoldButton>
              <div />
              <HoldButton onHoldChange={(v) => setDir('left', v)} className="h-11 rounded-xl bg-slate-800 active:bg-amber-600 text-white flex items-center justify-center" aria-label="Move Left"><ArrowLeft className="w-5 h-5" /></HoldButton>
              <HoldButton onHoldChange={(v) => setDir('down', v)} className="h-11 rounded-xl bg-slate-800 active:bg-amber-600 text-white flex items-center justify-center" aria-label="Move Down"><ArrowDown className="w-5 h-5" /></HoldButton>
              <HoldButton onHoldChange={(v) => setDir('right', v)} className="h-11 rounded-xl bg-slate-800 active:bg-amber-600 text-white flex items-center justify-center" aria-label="Move Right"><ArrowRight className="w-5 h-5" /></HoldButton>
            </div>
          )}
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); triggerDash(); }}
              disabled={!dashReady}
              className={`min-h-[44px] px-4 rounded-xl font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer touch-none ${
                dashReady ? 'bg-blue-600 text-white active:scale-95' : 'bg-slate-800 text-slate-500'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              {dashReady ? 'Dash (Z)' : 'Cooldown'}
            </button>
            <ControlModeToggle compact />
          </div>
        </div>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 2. SHADOW CRYPT — Top-Down Stealth Vision-Cone Heist + Shadow Cloak & Decoy
// ============================================================================
export function ShadowCryptGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [stage, setStage] = useState(1);
  const [hearts, setHearts] = useState(3);
  const [crystalsLeft, setCrystalsLeft] = useState(3);
  const [cloakReady, setCloakReady] = useState(true);
  const [cloaked, setCloaked] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';

  const playerRef = useRef({ x: 170, y: 344, angle: -Math.PI / 2, stride: 0 });
  const guardsRef = useRef<{ x: number; y: number; ax: number; ay: number; bx: number; by: number; t: number; spd: number; look: number; spin: number; walkPhase: number }[]>([]);
  const crystalsRef = useRef<{ x: number; y: number; collected: boolean }[]>([]);
  const coinsRef = useRef<{ x: number; y: number; collected: boolean }[]>([]);
  const trapsRef = useRef<{ x: number; y: number; phase: number }[]>([]);
  const pillarsRef = useRef<{ x: number; y: number; w: number; h: number }[]>([]);
  const decoyRef = useRef<{ x: number; y: number; timer: number } | null>(null);
  const suspicionRef = useRef(0);
  const joyRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const particlesRef = useRef(new ParticleSystem());
  const scoreRef = useRef(0);
  const stageRef = useRef(1);
  const heartsRef = useRef(3);
  const cloakTimerRef = useRef(0);
  const cloakCdRef = useRef(0);
  const invulnRef = useRef(0);
  const elapsedRef = useRef(0);
  const recordedRef = useRef(false);

  const setupStage = useCallback((lvl: number) => {
    const cfg = diffRef.current;
    pillarsRef.current = [
      { x: 64, y: 92, w: 46, h: 46 },
      { x: 230, y: 92, w: 46, h: 46 },
      { x: 147, y: 174, w: 46, h: 46 },
      { x: 64, y: 256, w: 46, h: 46 },
      { x: 230, y: 256, w: 46, h: 46 },
    ];
    crystalsRef.current = [
      { x: 42, y: 54, collected: false },
      { x: 298, y: 54, collected: false },
      { x: lvl % 2 === 1 ? 170 : 42, y: lvl % 2 === 1 ? 136 : 196, collected: false },
    ];
    coinsRef.current = [
      { x: 170, y: 242, collected: false },
      { x: 44, y: 312, collected: false },
      { x: 296, y: 312, collected: false },
      { x: lvl % 2 === 1 ? 298 : 170, y: lvl % 2 === 1 ? 196 : 136, collected: false },
    ];
    trapsRef.current =
      lvl >= 2
        ? [
            { x: 128, y: 118, phase: 0.4 },
            { x: 212, y: 276, phase: 1.9 },
          ]
        : [];
    const gSpd = (0.36 + lvl * 0.06) * cfg.speedScale;
    const guards = [
      { x: 48, y: 152, ax: 48, ay: 152, bx: 292, by: 152, t: 0.2, spd: gSpd, look: 0, spin: 0.9, walkPhase: 0 },
      { x: 292, y: 232, ax: 292, ay: 232, bx: 48, by: 232, t: 0.6, spd: gSpd * 1.1, look: Math.PI, spin: -1.0, walkPhase: 1.5 },
    ];
    if (lvl >= 2) guards.push({ x: 170, y: 74, ax: 120, ay: 74, bx: 220, by: 74, t: 0.4, spd: gSpd * 1.15, look: Math.PI / 2, spin: 1.3, walkPhase: 0.8 });
    guardsRef.current = guards;
    playerRef.current = { x: 170, y: 344, angle: -Math.PI / 2, stride: 0 };
    decoyRef.current = null;
    suspicionRef.current = 0;
    stageRef.current = lvl;
    setStage(lvl);
    setCrystalsLeft(3);
  }, []);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: Math.round(playerRef.current.x), y: Math.round(playerRef.current.y), x2: Number(playerRef.current.angle.toFixed(2)), s: stageRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : stageRef.current >= 3 || scoreRef.current >= 360;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(recordGameSession({ gameId, score: scoreRef.current, won, durationSeconds: elapsedRef.current }));
  }, [gameId, recordGameSession, reportLobbyLive]);

  const activateCloak = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || cloakCdRef.current > 0) return;
    cloakTimerRef.current = 2.0;
    cloakCdRef.current = 4.2;
    suspicionRef.current = 0;
    decoyRef.current = { x: playerRef.current.x, y: playerRef.current.y, timer: 1.75 };
    setCloaked(true);
    setCloakReady(false);
    sound.playPowerUp();
    haptics.powerUp();
    particlesRef.current.burst(playerRef.current.x, playerRef.current.y, '#A78BFA', 14, 95);
    particlesRef.current.popup(playerRef.current.x, playerRef.current.y - 14, 'DECOY!', '#C4B5FD');
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    scoreRef.current = 0;
    heartsRef.current = 3;
    elapsedRef.current = 0;
    cloakTimerRef.current = 0;
    cloakCdRef.current = 0;
    invulnRef.current = 0;
    suspicionRef.current = 0;
    decoyRef.current = null;
    particlesRef.current.clear();
    setScore(0);
    setHearts(3);
    setCloaked(false);
    setCloakReady(true);
    setupStage(1);
    if (lobbyMatch) {
      reportLobbyLive({ x: 170, y: 344, x2: Number((-Math.PI / 2).toFixed(2)), s: 1, p: 1, t: 0 }, true);
    }
    setGameState('PLAYING');
    sound.playTap();
  }, [lobbyMatch, reportLobbyLive, setupStage]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keysRef.current.left = true;
      if (e.key === 'ArrowRight') keysRef.current.right = true;
      if (e.key === 'ArrowUp') keysRef.current.up = true;
      if (e.key === 'ArrowDown') keysRef.current.down = true;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        activateCloak();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keysRef.current.left = false;
      if (e.key === 'ArrowRight') keysRef.current.right = false;
      if (e.key === 'ArrowUp') keysRef.current.up = false;
      if (e.key === 'ArrowDown') keysRef.current.down = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [activateCloak]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        if (cloakTimerRef.current > 0) {
          cloakTimerRef.current = Math.max(0, cloakTimerRef.current - dt);
          if (cloakTimerRef.current === 0) setCloaked(false);
        }
        if (cloakCdRef.current > 0) {
          cloakCdRef.current = Math.max(0, cloakCdRef.current - dt);
          if (cloakCdRef.current === 0) setCloakReady(true);
        }
        if (decoyRef.current) {
          decoyRef.current.timer -= dt;
          if (decoyRef.current.timer <= 0) decoyRef.current = null;
        }
        let dx = joyRef.current.x;
        let dy = joyRef.current.y;
        if (keysRef.current.left) dx -= 1;
        if (keysRef.current.right) dx += 1;
        if (keysRef.current.up) dy -= 1;
        if (keysRef.current.down) dy += 1;
        const mag = Math.hypot(dx, dy);
        const p = playerRef.current;
        if (mag > 0.08) {
          const spd = cloakTimerRef.current > 0 ? 196 : 160;
          const nx = dx / Math.max(1, mag);
          const ny = dy / Math.max(1, mag);
          p.angle = Math.atan2(ny, nx);
          p.stride += dt * 13;
          const tx = Math.max(16, Math.min(W - 16, p.x + nx * spd * dt));
          if (!pillarsRef.current.some((w) => tx + 9 > w.x && tx - 9 < w.x + w.w && p.y + 9 > w.y && p.y - 9 < w.y + w.h)) p.x = tx;
          const ty = Math.max(16, Math.min(H - 16, p.y + ny * spd * dt));
          if (!pillarsRef.current.some((w) => p.x + 9 > w.x && p.x - 9 < w.x + w.w && ty + 9 > w.y && ty - 9 < w.y + w.h)) p.y = ty;
        }
        let rem = 0;
        for (const cr of crystalsRef.current) {
          if (!cr.collected && Math.hypot(p.x - cr.x, p.y - cr.y) < 19) {
            cr.collected = true;
            scoreRef.current += 60;
            setScore(scoreRef.current);
            sound.playScore();
            haptics.score();
            particlesRef.current.burst(cr.x, cr.y, '#C4B5FD', 16, 100);
            particlesRef.current.popup(cr.x, cr.y - 10, '+60 RELIC', '#DDD6FE');
          }
          if (!cr.collected) rem++;
        }
        setCrystalsLeft(rem);

        for (const cn of coinsRef.current) {
          if (!cn.collected && Math.hypot(p.x - cn.x, p.y - cn.y) < 17) {
            cn.collected = true;
            scoreRef.current += 25;
            setScore(scoreRef.current);
            sound.playScore();
            haptics.tap();
            particlesRef.current.burst(cn.x, cn.y, '#FACC15', 10, 75);
            particlesRef.current.popup(cn.x, cn.y - 8, '+25', '#FEF08A');
          }
        }

        if (rem === 0 && Math.hypot(p.x - W / 2, p.y - 24) < 22) {
          scoreRef.current += 120 + stageRef.current * 40;
          setScore(scoreRef.current);
          sound.playLevelUp();
          haptics.win();
          setupStage(stageRef.current + 1);
        }

        // Cursed rune floor traps (Stage 2+)
        for (const tr of trapsRef.current) {
          tr.phase = (tr.phase + dt) % 3.2;
          const activePulse = tr.phase > 2.55;
          if (activePulse && cloakTimerRef.current <= 0 && invulnRef.current <= 0 && Math.hypot(p.x - tr.x, p.y - tr.y) < 18) {
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            invulnRef.current = 1.4;
            suspicionRef.current = 0;
            sound.playError();
            haptics.error();
            particlesRef.current.burst(p.x, p.y, '#F43F5E', 16, 105);
            particlesRef.current.popup(p.x, p.y - 12, 'RUNE TRAP!', '#FDA4AF');
            p.x = 170;
            p.y = 344;
            if (heartsRef.current <= 0) finishGame();
          }
        }

        const coneLen = 106;
        const coneHalf = 0.45;
        let seenThisFrame = false;
        let bodyTouch = false;
        for (const g of guardsRef.current) {
          g.t += g.spd * dt;
          g.walkPhase += dt * 7;
          const frac = (Math.sin(g.t * Math.PI) + 1) / 2;
          g.x = g.ax + (g.bx - g.ax) * frac;
          g.y = g.ay + (g.by - g.ay) * frac;

          // Decoy draws guard attention when nearby
          if (decoyRef.current && Math.hypot(decoyRef.current.x - g.x, decoyRef.current.y - g.y) < 145) {
            const targetAng = Math.atan2(decoyRef.current.y - g.y, decoyRef.current.x - g.x);
            let ad = targetAng - g.look;
            while (ad > Math.PI) ad -= Math.PI * 2;
            while (ad < -Math.PI) ad += Math.PI * 2;
            g.look += ad * Math.min(1, dt * 6);
          } else {
            g.look += g.spin * dt;
          }

          if (cloakTimerRef.current <= 0 && invulnRef.current <= 0) {
            const d = Math.hypot(p.x - g.x, p.y - g.y);
            if (d < 17) bodyTouch = true;
            if (d < coneLen) {
              const ang = Math.atan2(p.y - g.y, p.x - g.x);
              let diff = ang - g.look;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              const blockedDist = getBlockedRayDist(g.x, g.y, ang, coneLen, pillarsRef.current);
              if (Math.abs(diff) < coneHalf && d <= blockedDist + 2) {
                seenThisFrame = true;
              }
            }
          }
        }

        if (bodyTouch) {
          suspicionRef.current = 1;
        } else if (seenThisFrame) {
          suspicionRef.current = Math.min(1, suspicionRef.current + dt * 3.4);
        } else {
          suspicionRef.current = Math.max(0, suspicionRef.current - dt * 1.6);
        }

        if (suspicionRef.current >= 1 && invulnRef.current <= 0 && cloakTimerRef.current <= 0) {
          suspicionRef.current = 0;
          heartsRef.current -= 1;
          setHearts(heartsRef.current);
          invulnRef.current = 1.45;
          sound.playError();
          haptics.error();
          particlesRef.current.burst(p.x, p.y, '#F43F5E', 18, 115);
          particlesRef.current.popup(p.x, p.y - 12, 'SPOTTED!', '#FDA4AF');
          p.x = 170;
          p.y = 344;
          if (heartsRef.current <= 0) finishGame();
        }
        if (isLobbyRef.current) {
          reportLobbyLive({ x: Math.round(p.x), y: Math.round(p.y), x2: Number(p.angle.toFixed(2)), s: stageRef.current, p: cloakTimerRef.current > 0 ? 2 : 1, t: scoreRef.current });
        }
      }

      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        // Textured dungeon flagstone floor
        ctx.fillStyle = '#0D0B18';
        ctx.fillRect(0, 0, W, H);
        const tileW = 42;
        const tileH = 30;
        for (let row = 0; row * tileH < H; row++) {
          const offset = (row % 2) * (tileW / 2);
          for (let col = -1; col * tileW < W; col++) {
            const tx = col * tileW + offset;
            const ty = row * tileH;
            const shade = ((row * 7 + col * 13) & 3);
            ctx.fillStyle = shade === 0 ? '#151226' : shade === 1 ? '#19152E' : '#120F21';
            ctx.fillRect(tx + 1, ty + 1, tileW - 2, tileH - 2);
            ctx.strokeStyle = 'rgba(139,92,246,0.08)';
            ctx.lineWidth = 1;
            ctx.strokeRect(tx + 1, ty + 1, tileW - 2, tileH - 2);
          }
        }

        // Stone dungeon perimeter border & warm flickering wall torches
        ctx.strokeStyle = '#312E59';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, W - 8, H - 8);
        const torchSpots = [
          { x: 12, y: 95 },
          { x: 12, y: 265 },
          { x: W - 12, y: 95 },
          { x: W - 12, y: 265 },
        ];
        torchSpots.forEach((ts, idx) => {
          const flick = 0.85 + Math.sin(elapsedRef.current * 14 + idx * 2.1) * 0.15;
          const tGlow = ctx.createRadialGradient(ts.x, ts.y, 2, ts.x, ts.y, 64 * flick);
          tGlow.addColorStop(0, 'rgba(251, 146, 60, 0.28)');
          tGlow.addColorStop(1, 'rgba(251, 146, 60, 0)');
          ctx.fillStyle = tGlow;
          ctx.beginPath();
          ctx.arc(ts.x, ts.y, 64 * flick, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#78350F';
          ctx.fillRect(ts.x - 3, ts.y - 3, 6, 6);
          ctx.fillStyle = '#FDBA74';
          ctx.beginPath();
          ctx.arc(ts.x, ts.y - 2, 3.5 * flick, 0, Math.PI * 2);
          ctx.fill();
        });

        // Cursed Rune Floor Traps
        for (const tr of trapsRef.current) {
          const telegraph = tr.phase > 1.8 && tr.phase <= 2.55;
          const active = tr.phase > 2.55;
          ctx.save();
          ctx.translate(tr.x, tr.y);
          ctx.fillStyle = active ? 'rgba(244, 63, 94, 0.35)' : telegraph ? 'rgba(251, 191, 36, 0.22)' : 'rgba(51, 65, 85, 0.35)';
          ctx.strokeStyle = active ? '#FB7185' : telegraph ? '#FBBF24' : '#475569';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(-15, -15, 30, 30, 5);
          ctx.fill();
          ctx.stroke();
          // Carved rune diamond
          ctx.beginPath();
          ctx.moveTo(0, -9); ctx.lineTo(9, 0); ctx.lineTo(0, 9); ctx.lineTo(-9, 0); ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }

        // Stone Archway Vault Exit Gate
        const open = crystalsRef.current.every((cr) => cr.collected);
        ctx.save();
        ctx.translate(W / 2, 24);
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.roundRect(-24, -15, 48, 28, [16, 16, 4, 4]);
        ctx.fill();
        ctx.strokeStyle = open ? '#38BDF8' : '#64748B';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        if (open) {
          const portalGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
          portalGrad.addColorStop(0, '#BAE6FD');
          portalGrad.addColorStop(0.55, '#0EA5E9');
          portalGrad.addColorStop(1, 'rgba(14,165,233,0.1)');
          ctx.fillStyle = portalGrad;
          ctx.beginPath();
          ctx.arc(0, 0, 14, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 2;
          for (let bx = -12; bx <= 12; bx += 6) {
            ctx.beginPath(); ctx.moveTo(bx, -11); ctx.lineTo(bx, 10); ctx.stroke();
          }
        }
        ctx.fillStyle = '#FFF';
        ctx.font = 'bold 7.5px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(open ? 'ESCAPE' : 'SEALED', 0, 1);
        ctx.restore();

        // Carved Stone Crypt Pillars with Drop Shadows & Rune Trim
        for (const w of pillarsRef.current) {
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.beginPath();
          ctx.roundRect(w.x + 4, w.y + 6, w.w, w.h, 7);
          ctx.fill();

          const pGrad = ctx.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
          pGrad.addColorStop(0, '#332E59');
          pGrad.addColorStop(1, '#1A1633');
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.roundRect(w.x, w.y, w.w, w.h, 7);
          ctx.fill();
          ctx.strokeStyle = '#6D28D9';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          // Beveled inner cap & engraved cross-rune
          ctx.fillStyle = '#241F45';
          ctx.beginPath();
          ctx.roundRect(w.x + 6, w.y + 6, w.w - 12, w.h - 12, 4);
          ctx.fill();
          ctx.strokeStyle = 'rgba(167,139,250,0.35)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(w.x + w.w / 2, w.y + 12);
          ctx.lineTo(w.x + w.w / 2, w.y + w.h - 12);
          ctx.moveTo(w.x + 12, w.y + w.h / 2);
          ctx.lineTo(w.x + w.w - 12, w.y + w.h / 2);
          ctx.stroke();
        }

        // Gold Crypt Coins
        for (const cn of coinsRef.current) {
          if (cn.collected) continue;
          const bob = Math.sin(elapsedRef.current * 5 + cn.x) * 1.5;
          ctx.save();
          ctx.translate(cn.x, cn.y + bob);
          ctx.fillStyle = 'rgba(0,0,0,0.35)';
          ctx.beginPath();
          ctx.ellipse(0, 6 - bob * 0.5, 5, 2.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FACC15';
          ctx.strokeStyle = '#CA8A04';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#FEF9C3';
          ctx.fillRect(-1, -2.5, 2, 5);
          ctx.restore();
        }

        // Faceted Amethyst Soul Relics
        for (const cr of crystalsRef.current) {
          if (cr.collected) continue;
          const bob = Math.sin(elapsedRef.current * 4 + cr.x) * 2.2;
          ctx.save();
          ctx.translate(cr.x, cr.y + bob);
          const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
          halo.addColorStop(0, 'rgba(196,181,253,0.45)');
          halo.addColorStop(1, 'rgba(139,92,246,0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#A78BFA';
          ctx.strokeStyle = '#F5F3FF';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(8, -2);
          ctx.lineTo(5, 9);
          ctx.lineTo(-5, 9);
          ctx.lineTo(-8, -2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#EDE9FE';
          ctx.beginPath();
          ctx.moveTo(0, -9);
          ctx.lineTo(4, -2);
          ctx.lineTo(0, 4);
          ctx.lineTo(-4, -2);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Shadow Decoy Ghost (if active)
        if (decoyRef.current) {
          const dc = decoyRef.current;
          ctx.save();
          ctx.translate(dc.x, dc.y);
          ctx.globalAlpha = Math.min(0.85, dc.timer);
          ctx.strokeStyle = '#C4B5FD';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(0, 0, 13 + Math.sin(elapsedRef.current * 14) * 2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#7C3AED';
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(8, 8);
          ctx.lineTo(0, 4);
          ctx.lineTo(-8, 8);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Armored Crypt Sentinel Guards + Occluded Lantern/Vision Cones
        for (const g of guardsRef.current) {
          ctx.save();
          ctx.translate(g.x, g.y);
          const coneGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, 106);
          const alertBoost = suspicionRef.current * 0.25;
          coneGrad.addColorStop(0, `rgba(251, 113, 133, ${0.42 + alertBoost})`);
          coneGrad.addColorStop(0.65, `rgba(244, 63, 94, ${0.22 + alertBoost * 0.6})`);
          coneGrad.addColorStop(1, 'rgba(225, 29, 72, 0.03)');
          ctx.fillStyle = coneGrad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          const steps = 18;
          for (let s = 0; s <= steps; s++) {
            const ra = g.look - 0.45 + (0.9 * s) / steps;
            const rd = getBlockedRayDist(g.x, g.y, ra, 106, pillarsRef.current);
            ctx.lineTo(Math.cos(ra) * rd, Math.sin(ra) * rd);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = suspicionRef.current > 0.15 ? 'rgba(253, 164, 175, 0.85)' : 'rgba(251, 113, 133, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Rotate guard sprite toward g.look
          ctx.rotate(g.look);
          // Shadow
          ctx.fillStyle = 'rgba(0,0,0,0.42)';
          ctx.beginPath();
          ctx.ellipse(0, 3, 11, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          // Halberd shaft & blade (right side)
          const sway = Math.sin(g.walkPhase) * 1.4;
          ctx.strokeStyle = '#92400E';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(-6, 9 + sway * 0.4);
          ctx.lineTo(15, 9 + sway * 0.4);
          ctx.stroke();
          ctx.fillStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.moveTo(15, 6.5 + sway * 0.4);
          ctx.lineTo(22, 9 + sway * 0.4);
          ctx.lineTo(15, 11.5 + sway * 0.4);
          ctx.closePath();
          ctx.fill();
          // Lantern arm (left side)
          ctx.fillStyle = '#FB923C';
          ctx.beginPath();
          ctx.arc(7, -8 - sway * 0.3, 3.2, 0, Math.PI * 2);
          ctx.fill();
          // Armored steel pauldrons + cloak back
          ctx.fillStyle = '#881337';
          ctx.beginPath();
          ctx.roundRect(-9, -9, 10, 18, 4);
          ctx.fill();
          ctx.fillStyle = '#64748B';
          ctx.strokeStyle = '#CBD5E1';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(0, -6.5, 4.5, 4, 0, 0, Math.PI * 2);
          ctx.ellipse(0, 6.5, 4.5, 4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Steel helmet & glowing red visor slit
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.arc(1, 0, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#F43F5E';
          ctx.fillRect(4.5, -3.5, 2.5, 7);
          ctx.restore();
        }

        // Hooded Shadow Rogue Hero
        const p = playerRef.current;
        ctx.save();
        ctx.translate(p.x, p.y);
        if (cloakTimerRef.current > 0) {
          ctx.strokeStyle = 'rgba(167,139,250,0.8)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 15 + Math.sin(elapsedRef.current * 10) * 2, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = cloakTimerRef.current > 0 ? 0.48 : invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0 ? 0.4 : 1;
        ctx.rotate(p.angle);
        // Floor drop shadow
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.ellipse(-1, 2, 10, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Flowing rogue cape
        const capeFlutter = Math.sin(p.stride) * 2;
        ctx.fillStyle = cloakTimerRef.current > 0 ? '#6D28D9' : '#1E3A8A';
        ctx.beginPath();
        ctx.moveTo(2, -7);
        ctx.lineTo(-12, -5 + capeFlutter * 0.4);
        ctx.lineTo(-13, 0);
        ctx.lineTo(-12, 5 - capeFlutter * 0.4);
        ctx.lineTo(2, 7);
        ctx.closePath();
        ctx.fill();
        // Twin silver daggers
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.moveTo(6, -8); ctx.lineTo(14, -6.5); ctx.lineTo(6, -5); ctx.closePath();
        ctx.moveTo(6, 8); ctx.lineTo(14, 6.5); ctx.lineTo(6, 5); ctx.closePath();
        ctx.fill();
        // Leather shoulder armor
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.5, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Pointed shadow hood + glowing eyes
        ctx.fillStyle = cloakTimerRef.current > 0 ? '#A78BFA' : '#1D4ED8';
        ctx.beginPath();
        ctx.moveTo(8, 0);
        ctx.lineTo(1, -6);
        ctx.lineTo(-6, 0);
        ctx.lineTo(1, 6);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#7DD3FC';
        ctx.fillRect(3.5, -3, 2, 2);
        ctx.fillRect(3.5, 1, 2, 2);
        ctx.restore();

        // Suspicion Gauge Ring around player when entering sightline
        if (suspicionRef.current > 0.03) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.strokeStyle = suspicionRef.current > 0.65 ? '#F43F5E' : '#FACC15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, 17, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * suspicionRef.current);
          ctx.stroke();
          ctx.fillStyle = suspicionRef.current > 0.65 ? '#FDA4AF' : '#FEF08A';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('!', 0, -21);
          ctx.restore();
        }

        if (isLobbyRef.current && oppLiveRef.current && oppLiveRef.current.p !== 0) {
          const sameStage = (oppLiveRef.current.s ?? stageRef.current) === stageRef.current;
          drawLobbyRivalMarker(ctx, oppLiveRef.current.x, oppLiveRef.current.y, lobbyRoleRef.current, oppNameRef.current, {
            shape: 'arrow',
            angle: (oppLiveRef.current.x2 ?? -Math.PI / 2) + Math.PI / 2,
            alpha: (oppLiveRef.current.p === 2 ? 0.35 : 0.8) * (sameStage ? 1 : 0.45),
          });
        }

        particlesRef.current.draw(ctx);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishGame, reportLobbyLive, setupStage]);

  const setDir = (d: keyof typeof keysRef.current, v: boolean) => {
    keysRef.current[d] = v;
  };

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : stage >= 3 || score >= 360}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-md bg-violet-500/20 text-violet-300 font-bold">VAULT {stage}</span>
          <span className="text-violet-300 font-bold">{3 - crystalsLeft}/3</span>
          <span className="flex items-center gap-0.5">
            {[0, 1, 2].map((i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'}`} />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-violet-300 text-center">
          Hide behind carved pillars — Cloak (Z) drops a Decoy to distract guards!
        </div>
        <canvas ref={canvasRef} className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none" />
        <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
          {settings.controlMode === 'joystick' ? (
            <VirtualJoystick size={108} onChange={(v) => { joyRef.current = v; }} />
          ) : (
            <div className="grid grid-cols-3 gap-1.5 w-[168px]">
              <div />
              <HoldButton onHoldChange={(v) => setDir('up', v)} className="h-11 rounded-xl bg-slate-800 active:bg-violet-600 text-white flex items-center justify-center" aria-label="Move Up"><ArrowUp className="w-5 h-5" /></HoldButton>
              <div />
              <HoldButton onHoldChange={(v) => setDir('left', v)} className="h-11 rounded-xl bg-slate-800 active:bg-violet-600 text-white flex items-center justify-center" aria-label="Move Left"><ArrowLeft className="w-5 h-5" /></HoldButton>
              <HoldButton onHoldChange={(v) => setDir('down', v)} className="h-11 rounded-xl bg-slate-800 active:bg-violet-600 text-white flex items-center justify-center" aria-label="Move Down"><ArrowDown className="w-5 h-5" /></HoldButton>
              <HoldButton onHoldChange={(v) => setDir('right', v)} className="h-11 rounded-xl bg-slate-800 active:bg-violet-600 text-white flex items-center justify-center" aria-label="Move Right"><ArrowRight className="w-5 h-5" /></HoldButton>
            </div>
          )}
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); activateCloak(); }}
              disabled={!cloakReady}
              className={`min-h-[44px] px-4 rounded-xl font-display font-bold text-xs flex items-center gap-1.5 cursor-pointer touch-none ${
                cloaked ? 'bg-violet-500 text-white' : cloakReady ? 'bg-violet-600 text-white active:scale-95' : 'bg-slate-800 text-slate-500'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              {cloaked ? 'CLOAKED' : cloakReady ? 'Shadow Cloak (Z)' : 'Recharging'}
            </button>
            <ControlModeToggle compact />
          </div>
        </div>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 3. SKY ISLANDS — Grapple-Hook Pendulum Vertical Climb
// ============================================================================
export function SkyIslandsGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [altitude, setAltitude] = useState(0);
  const [lives, setLives] = useState(3);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const rngRef = useRef<() => number>(Math.random);

  const playerRef = useRef({ x: 170, y: 240, vx: 0, vy: -120, invuln: 0 });
  const anchorsRef = useRef<{ x: number; y: number; r: number; fragile?: boolean; timer?: number; gone?: boolean }[]>([]);
  const gemsRef = useRef<{ x: number; y: number; got: boolean }[]>([]);
  const hazardsRef = useRef<{ x: number; y: number; vx: number; r: number; kind: 'drone' | 'mine' }[]>([]);
  const grappleRef = useRef<{ active: boolean; ax: number; ay: number; len: number; anchorIdx: number }>({
    active: false,
    ax: 0,
    ay: 0,
    len: 80,
    anchorIdx: -1,
  });
  const camYRef = useRef(0);
  const stormYRef = useRef(365);
  const maxAltRef = useRef(0);
  const livesRef = useRef(3);
  const scoreRef = useRef(0);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const recordedRef = useRef(false);

  const populateAbove = useCallback((topY: number) => {
    const rng = rngRef.current;
    while (anchorsRef.current.length === 0 || anchorsRef.current[anchorsRef.current.length - 1].y > topY - 400) {
      const prevY = anchorsRef.current.length ? anchorsRef.current[anchorsRef.current.length - 1].y : 220;
      const ny = prevY - (74 + rng() * 28);
      const nx = 48 + rng() * (W - 96);
      const estAlt = Math.max(0, Math.floor((265 - ny) / 10));
      const fragile = estAlt >= 28 && rng() < Math.min(0.45, 0.16 + estAlt * 0.003);
      anchorsRef.current.push({ x: nx, y: ny, r: 12, fragile, timer: 1.05, gone: false });
      gemsRef.current.push({ x: 40 + rng() * (W - 80), y: ny + 32, got: false });
      // Spawn altitude-scaled obstacles (patrolling storm drones & lightning mines)
      if (estAlt >= 12 && rng() < Math.min(0.75, 0.25 + estAlt * 0.005)) {
        const isDrone = estAlt >= 24 && rng() < 0.65;
        hazardsRef.current.push({
          x: 42 + rng() * (W - 84),
          y: ny + 36,
          vx: isDrone ? (rng() < 0.5 ? -1 : 1) * (62 + Math.min(90, estAlt * 0.7)) * diffRef.current.speedScale : 0,
          r: isDrone ? 11 : 9,
          kind: isDrone ? 'drone' : 'mine',
        });
      }
    }
  }, []);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: Math.round(playerRef.current.x), y: Math.round(playerRef.current.y), s: maxAltRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : scoreRef.current >= 260;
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
        gameId,
        score: scoreRef.current,
        won,
        durationSeconds: elapsedRef.current,
        metrics: {
          nativeScoreLabel: `${maxAltRef.current} Alt`,
          nativeScoreValue: maxAltRef.current,
        },
      })
    );
  }, [gameId, recordGameSession, reportLobbyLive]);

  const attachNearest = useCallback((tapX?: number, tapY?: number) => {
    if (stateRef.current !== 'PLAYING') return;
    const p = playerRef.current;
    if (grappleRef.current.active) {
      // Release with upward boost!
      grappleRef.current.active = false;
      grappleRef.current.anchorIdx = -1;
      p.vy = Math.min(p.vy, -245);
      sound.playJump();
      haptics.move();
      return;
    }
    const worldTapY = tapY !== undefined ? tapY + camYRef.current : p.y - 90;
    const tx = tapX !== undefined ? tapX : p.x;
    let bestIdx = -1;
    let bestD = Infinity;
    for (let i = 0; i < anchorsRef.current.length; i++) {
      const a = anchorsRef.current[i];
      if (a.gone) continue;
      if (a.y < p.y + 20 && a.y > p.y - 190) {
        const d = Math.hypot(a.x - tx, a.y - worldTapY);
        if (d < bestD) {
          bestD = d;
          bestIdx = i;
        }
      }
    }
    if (bestIdx >= 0) {
      const best = anchorsRef.current[bestIdx];
      grappleRef.current = {
        active: true,
        ax: best.x,
        ay: best.y,
        len: Math.max(46, Math.min(115, Math.hypot(best.x - p.x, best.y - p.y))),
        anchorIdx: bestIdx,
      };
      sound.playTap();
      haptics.powerUp();
    }
  }, []);

  const releaseGrapple = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || !grappleRef.current.active) return;
    grappleRef.current.active = false;
    grappleRef.current.anchorIdx = -1;
    playerRef.current.vy -= 140;
    sound.playJump();
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    rngRef.current = lobbyMatch ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`) : Math.random;
    anchorsRef.current = [{ x: 170, y: 170, r: 12 }];
    gemsRef.current = [];
    hazardsRef.current = [];
    camYRef.current = 0;
    stormYRef.current = 380;
    maxAltRef.current = 0;
    livesRef.current = 3;
    scoreRef.current = 0;
    elapsedRef.current = 0;
    playerRef.current = { x: 170, y: 265, vx: 38, vy: -260, invuln: 0 };
    grappleRef.current = { active: false, ax: 0, ay: 0, len: 80, anchorIdx: -1 };
    particlesRef.current.clear();
    populateAbove(-300);
    setScore(0);
    setAltitude(0);
    setLives(3);
    if (lobbyMatch) {
      reportLobbyLive({ x: 170, y: 265, s: 0, p: 1, t: 0 }, true);
    }
    setGameState('PLAYING');
    sound.playTap();
  }, [gameId, lobbyMatch, populateAbove, reportLobbyLive]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        if (!e.repeat) attachNearest();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') releaseGrapple();
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [attachNearest, releaseGrapple]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        const p = playerRef.current;
        if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
        p.vy += 420 * dt;
        // High-altitude wind cross-breeze above 45m
        if (maxAltRef.current >= 45) {
          p.vx += Math.sin(elapsedRef.current * 1.3) * 42 * dt;
        }
        if (grappleRef.current.active) {
          const g = grappleRef.current;
          const activeAnchor = g.anchorIdx >= 0 ? anchorsRef.current[g.anchorIdx] : undefined;
          if (activeAnchor?.fragile && !activeAnchor.gone) {
            activeAnchor.timer = (activeAnchor.timer ?? 1.05) - dt;
            if (activeAnchor.timer <= 0) {
              activeAnchor.gone = true;
              grappleRef.current.active = false;
              grappleRef.current.anchorIdx = -1;
              particlesRef.current.burst(activeAnchor.x, activeAnchor.y, '#F59E0B', 10, 80);
            }
          }
          if (grappleRef.current.active) {
            const dx = g.ax - p.x;
            const dy = g.ay - p.y;
            const d = Math.hypot(dx, dy) || 1;
            const ux = dx / d;
            const uy = dy / d;
            // Pull gently upward & swing like a tight tether
            p.vx += ux * 580 * dt;
            p.vy += (uy * 580 - 260) * dt;
            p.vx *= 0.992;
          }
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.x < 16) { p.x = 16; p.vx = Math.abs(p.vx) * 0.85; }
        if (p.x > W - 16) { p.x = W - 16; p.vx = -Math.abs(p.vx) * 0.85; }
        if (p.y - camYRef.current < 165) {
          camYRef.current = p.y - 165;
        }
        populateAbove(camYRef.current - 120);
        const alt = Math.max(0, Math.floor((265 - p.y) / 10));
        if (alt > maxAltRef.current) {
          scoreRef.current += (alt - maxAltRef.current) * 2;
          maxAltRef.current = alt;
          setAltitude(alt);
          setScore(scoreRef.current);
        }
        for (const gm of gemsRef.current) {
          if (!gm.got && Math.hypot(p.x - gm.x, p.y - gm.y) < 20) {
            gm.got = true;
            scoreRef.current += 35;
            setScore(scoreRef.current);
            sound.playScore();
            haptics.score();
            particlesRef.current.burst(gm.x, gm.y, '#38BDF8', 12, 95);
          }
        }
        // Storm Drones & Thunder Mines collision + patrol
        for (const hz of hazardsRef.current) {
          if (hz.vx !== 0) {
            hz.x += hz.vx * dt;
            if (hz.x < 24) { hz.x = 24; hz.vx = Math.abs(hz.vx); }
            if (hz.x > W - 24) { hz.x = W - 24; hz.vx = -Math.abs(hz.vx); }
          }
          if (p.invuln <= 0 && Math.hypot(p.x - hz.x, p.y - hz.y) < hz.r + 10) {
            livesRef.current -= 1;
            setLives(livesRef.current);
            p.invuln = 1.3;
            p.vy = -190;
            grappleRef.current.active = false;
            grappleRef.current.anchorIdx = -1;
            sound.playError();
            haptics.error();
            particlesRef.current.burst(hz.x, hz.y, '#FB7185', 14, 100);
            if (livesRef.current <= 0) {
              finishGame();
              break;
            }
          }
        }
        stormYRef.current = Math.min(stormYRef.current - (30 * diffRef.current.speedScale) * dt, camYRef.current + H + 30);
        if (p.y > stormYRef.current - 8 || p.y > camYRef.current + H + 20) {
          finishGame();
        }
        if (isLobbyRef.current) {
          reportLobbyLive({ x: Math.round(p.x), y: Math.round(p.y), s: maxAltRef.current, p: 1, t: scoreRef.current });
        }
      }
      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        const grad = ctx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#06152B');
        grad.addColorStop(1, '#0F2B52');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
        // Subtle parallax sky wind streaks
        ctx.strokeStyle = 'rgba(186,230,253,0.16)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 6; i++) {
          const sx = (i * 58 + 25) % W;
          const sy = ((elapsedRef.current * 45 + i * 73 - camYRef.current * 0.35) % (H + 40) + (H + 40)) % (H + 40) - 20;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + 18);
          ctx.stroke();
        }
        ctx.save();
        ctx.translate(0, -camYRef.current);
        const p = playerRef.current;
        let targetAnchor: { x: number; y: number } | null = null;
        if (!grappleRef.current.active) {
          let bestD = Infinity;
          for (const a of anchorsRef.current) {
            if (a.gone) continue;
            if (a.y < p.y + 20 && a.y > p.y - 190) {
              const d = Math.hypot(a.x - p.x, a.y - (p.y - 90));
              if (d < bestD) { bestD = d; targetAnchor = a; }
            }
          }
        }
        for (const a of anchorsRef.current) {
          if (a.gone || a.y < camYRef.current - 30 || a.y > camYRef.current + H + 30) continue;
          ctx.fillStyle = a.fragile ? '#78350F' : '#1E3A8A';
          ctx.beginPath();
          ctx.ellipse(a.x, a.y + 4, 24, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          if (targetAnchor === a) {
            ctx.strokeStyle = 'rgba(125,211,252,0.75)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(a.x, a.y, 13 + Math.sin(elapsedRef.current * 8) * 2.5, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = a.fragile ? '#F59E0B' : '#38BDF8';
          ctx.beginPath();
          ctx.arc(a.x, a.y, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = a.fragile ? '#FDE68A' : '#BAE6FD';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        for (const gm of gemsRef.current) {
          if (gm.got || gm.y < camYRef.current - 30 || gm.y > camYRef.current + H + 30) continue;
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.moveTo(gm.x, gm.y - 8);
          ctx.lineTo(gm.x + 7, gm.y);
          ctx.lineTo(gm.x, gm.y + 8);
          ctx.lineTo(gm.x - 7, gm.y);
          ctx.closePath();
          ctx.fill();
        }
        for (const hz of hazardsRef.current) {
          if (hz.y < camYRef.current - 30 || hz.y > camYRef.current + H + 30) continue;
          ctx.fillStyle = hz.kind === 'drone' ? '#E11D48' : '#7C3AED';
          ctx.beginPath();
          ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FDA4AF';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(hz.kind === 'drone' ? '!' : '⚡', hz.x, hz.y + 0.5);
        }
        if (grappleRef.current.active) {
          ctx.strokeStyle = '#7DD3FC';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(grappleRef.current.ax, grappleRef.current.ay);
          ctx.stroke();
        }
        if (p.invuln <= 0 || Math.floor(elapsedRef.current * 14) % 2 === 0) {
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFF';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Storm cloud floor
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(0, stormYRef.current, W, 120);
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, stormYRef.current);
        ctx.lineTo(W, stormYRef.current);
        ctx.stroke();
        if (isLobbyRef.current && oppLiveRef.current && oppLiveRef.current.p !== 0) {
          drawLobbyRivalMarker(ctx, oppLiveRef.current.x, oppLiveRef.current.y, lobbyRoleRef.current, oppNameRef.current, {
            shape: 'orb',
            viewTop: camYRef.current,
            viewHeight: H,
          });
        }
        particlesRef.current.draw(ctx);
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishGame, populateAbove, reportLobbyLive]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      gameScoreLabel={`${altitude} Alt`}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : score >= 260}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-sky-500/20 text-sky-300 text-xs font-mono font-bold">{altitude}m ALT</span>
          <span className="flex items-center gap-0.5">
            {[0, 1, 2].map((i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < lives ? 'text-rose-500 fill-rose-500' : 'text-slate-700'}`} />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2.5 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-sky-300 text-center">
          Hold/Tap an overhead Blue Island (or Z) to Grapple Swing upward!
        </div>
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            attachNearest(((e.clientX - rect.left) / rect.width) * W, ((e.clientY - rect.top) / rect.height) * H);
          }}
          onPointerUp={releaseGrapple}
          className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none cursor-crosshair"
        />
        <button
          type="button"
          onPointerDown={() => attachNearest()}
          onPointerUp={releaseGrapple}
          className="w-full max-w-[340px] min-h-[44px] rounded-xl bg-sky-600 active:bg-sky-500 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <Anchor className="w-4 h-4" />
          Hold to Grapple / Release to Launch (Z)
        </button>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 4. LAVA TEMPLE — Rising Magma Crumbling-Ledge Vertical Jumper
// ============================================================================
export function LavaTempleGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [heightM, setHeightM] = useState(0);
  const [lives, setLives] = useState(3);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const rngRef = useRef<() => number>(Math.random);

  const pRef = useRef({ x: 170, y: 310, vx: 0, vy: 0, jumps: 2, onGround: false, invuln: 0 });
  const ledgesRef = useRef<{ x: number; y: number; w: number; crumble: boolean; spring?: boolean; timer: number; gone: boolean }[]>([]);
  const gemsRef = useRef<{ x: number; y: number; got: boolean; heal?: boolean }[]>([]);
  const fireballsRef = useRef<{ x: number; y: number; vx: number; r: number }[]>([]);
  const camYRef = useRef(0);
  const lavaYRef = useRef(375);
  const maxHRef = useRef(0);
  const livesRef = useRef(3);
  const keysRef = useRef({ left: false, right: false });
  const joyRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const scoreRef = useRef(0);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const recordedRef = useRef(false);

  const genLedges = useCallback((topY: number) => {
    const rng = rngRef.current;
    while (ledgesRef.current.length === 0 || ledgesRef.current[ledgesRef.current.length - 1].y > topY - 400) {
      const prevY = ledgesRef.current.length ? ledgesRef.current[ledgesRef.current.length - 1].y : 335;
      const ny = prevY - (48 + rng() * 18);
      const w = 78 + rng() * 34;
      const nx = 16 + rng() * (W - w - 32);
      const estH = Math.max(0, Math.floor((315 - ny) / 8));
      const spring = rng() < 0.2;
      const crumble = !spring && rng() < (estH > 45 ? 0.3 : 0.2);
      ledgesRef.current.push({ x: nx, y: ny, w, crumble, spring, timer: 1.15, gone: false });
      if (rng() < 0.72) {
        gemsRef.current.push({ x: nx + w / 2, y: ny - 18, got: false, heal: rng() < 0.14 });
      }
      if (estH >= 32 && rng() < Math.min(0.38, 0.14 + estH * 0.0028)) {
        fireballsRef.current.push({
          x: 42 + rng() * (W - 84),
          y: ny - 28,
          vx: (rng() < 0.5 ? -1 : 1) * (42 + Math.min(54, estH * 0.45)) * diffRef.current.speedScale,
          r: 7.5,
        });
      }
    }
  }, []);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: Math.round(pRef.current.x), y: Math.round(pRef.current.y), s: maxHRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : scoreRef.current >= 220;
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
        gameId,
        score: scoreRef.current,
        won,
        durationSeconds: elapsedRef.current,
        metrics: {
          nativeScoreLabel: `${maxHRef.current}m`,
          nativeScoreValue: maxHRef.current,
        },
      })
    );
  }, [gameId, recordGameSession, reportLobbyLive]);

  const doJump = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const p = pRef.current;
    if (p.jumps > 0) {
      p.vy = -345;
      p.jumps -= 1;
      p.onGround = false;
      sound.playJump();
      haptics.move();
      particlesRef.current.burst(p.x, p.y + 8, '#FB923C', 7, 70);
    }
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    rngRef.current = lobbyMatch ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`) : Math.random;
    ledgesRef.current = [{ x: 85, y: 335, w: 170, crumble: false, timer: 1.15, gone: false }];
    gemsRef.current = [];
    fireballsRef.current = [];
    camYRef.current = 0;
    lavaYRef.current = 382;
    maxHRef.current = 0;
    livesRef.current = 3;
    scoreRef.current = 0;
    elapsedRef.current = 0;
    pRef.current = { x: 170, y: 315, vx: 0, vy: 0, jumps: 2, onGround: true, invuln: 0 };
    particlesRef.current.clear();
    genLedges(-320);
    setScore(0);
    setHeightM(0);
    setLives(3);
    if (lobbyMatch) {
      reportLobbyLive({ x: 170, y: 315, s: 0, p: 1, t: 0 }, true);
    }
    setGameState('PLAYING');
    sound.playTap();
  }, [gameId, genLedges, lobbyMatch, reportLobbyLive]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = true;
      if ((e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && !e.repeat) {
        e.preventDefault();
        doJump();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [doJump]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        const p = pRef.current;
        if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
        const move = Math.max(-1, Math.min(1, (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0) + joyRef.current.x));
        p.vx = move * 215;
        p.vy += 670 * dt;
        p.x += p.vx * dt;
        if (p.x < 12) p.x = W - 14;
        if (p.x > W - 12) p.x = 14;
        const prevY = p.y;
        p.y += p.vy * dt;
        if (p.vy > 0) {
          for (const l of ledgesRef.current) {
            if (l.gone) continue;
            if (p.x + 8 > l.x && p.x - 8 < l.x + l.w && prevY + 10 <= l.y + 4 && p.y + 10 >= l.y) {
              p.y = l.y - 10;
              if (l.spring) {
                p.vy = -485;
                p.jumps = 2;
                p.onGround = false;
                sound.playPowerUp();
                haptics.powerUp();
                particlesRef.current.burst(p.x, l.y, '#34D399', 14, 105);
                particlesRef.current.popup(p.x, l.y - 14, 'MAGMA BOOST!', '#6EE7B7');
              } else {
                p.vy = 0;
                p.jumps = 2;
                p.onGround = true;
                if (l.crumble) {
                  l.timer -= dt;
                  if (l.timer <= 0) {
                    l.gone = true;
                    particlesRef.current.burst(l.x + l.w / 2, l.y, '#FB923C', 10, 80);
                  }
                }
              }
            }
          }
        }
        for (const l of ledgesRef.current) {
          if (l.crumble && !l.gone && l.timer < 1.14) {
            l.timer -= dt;
            if (l.timer <= 0) {
              l.gone = true;
              particlesRef.current.burst(l.x + l.w / 2, l.y, '#FB923C', 8, 70);
            }
          }
        }
        if (p.y - camYRef.current < 168) camYRef.current = p.y - 168;
        genLedges(camYRef.current - 120);
        const hM = Math.max(0, Math.floor((315 - p.y) / 8));
        if (hM > maxHRef.current) {
          scoreRef.current += (hM - maxHRef.current) * 3;
          maxHRef.current = hM;
          setHeightM(hM);
          setScore(scoreRef.current);
        }
        for (const g of gemsRef.current) {
          if (!g.got && Math.hypot(p.x - g.x, p.y - g.y) < 19) {
            g.got = true;
            if (g.heal && livesRef.current < 3) {
              livesRef.current += 1;
              setLives(livesRef.current);
              particlesRef.current.popup(g.x, g.y - 10, '+1 HEART!', '#FDA4AF');
              particlesRef.current.burst(g.x, g.y, '#FB7185', 12, 90);
              sound.playPowerUp();
              haptics.powerUp();
            } else {
              scoreRef.current += g.heal ? 50 : 30;
              setScore(scoreRef.current);
              sound.playScore();
              haptics.score();
              particlesRef.current.burst(g.x, g.y, g.heal ? '#FB7185' : '#FDE047', 10, 85);
            }
          }
        }
        for (const fb of fireballsRef.current) {
          fb.x += fb.vx * dt;
          if (fb.x < 28) { fb.x = 28; fb.vx = Math.abs(fb.vx); }
          if (fb.x > W - 28) { fb.x = W - 28; fb.vx = -Math.abs(fb.vx); }
          if (p.invuln <= 0 && Math.hypot(p.x - fb.x, p.y - fb.y) < fb.r + 8) {
            livesRef.current -= 1;
            setLives(livesRef.current);
            p.invuln = 1.4;
            p.vy = -255;
            p.jumps = Math.max(1, p.jumps);
            sound.playError();
            haptics.error();
            particlesRef.current.burst(fb.x, fb.y, '#FB7185', 12, 95);
            if (livesRef.current <= 0) {
              finishGame();
              break;
            }
          }
        }
        const lavaRiseSpd =
          elapsedRef.current > 2.5
            ? (15 + Math.min(13, maxHRef.current * 0.12)) * diffRef.current.speedScale
            : 0;
        lavaYRef.current = Math.min(lavaYRef.current - lavaRiseSpd * dt, camYRef.current + H + 26);
        if (p.y + 8 >= lavaYRef.current) {
          if (livesRef.current > 1 && p.invuln <= 0) {
            livesRef.current -= 1;
            setLives(livesRef.current);
            p.invuln = 1.6;
            p.vy = -445;
            p.jumps = 2;
            p.y = lavaYRef.current - 16;
            lavaYRef.current = Math.max(lavaYRef.current + 56, camYRef.current + H - 10);
            sound.playBreak();
            haptics.impact();
            particlesRef.current.burst(p.x, lavaYRef.current - 12, '#FB923C', 16, 120);
            particlesRef.current.popup(p.x, p.y - 14, 'LAVA SAVE!', '#FDBA74');
          } else if (p.invuln <= 0) {
            livesRef.current = 0;
            setLives(0);
            finishGame();
          }
        }
        if (isLobbyRef.current) {
          reportLobbyLive({ x: Math.round(p.x), y: Math.round(p.y), s: maxHRef.current, p: 1, t: scoreRef.current });
        }
      }
      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, '#140605');
        bgGrad.addColorStop(0.65, '#2A0D07');
        bgGrad.addColorStop(1, '#431407');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);
        // Volcanic basalt columns with glowing magma cracks
        ctx.fillStyle = 'rgba(41, 20, 16, 0.72)';
        ctx.fillRect(0, 0, 24, H);
        ctx.fillRect(W - 24, 0, 24, H);
        ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
        ctx.lineWidth = 1.5;
        for (let cy = 20; cy < H; cy += 48) {
          ctx.beginPath();
          ctx.moveTo(6, cy);
          ctx.lineTo(18, cy + 16);
          ctx.moveTo(W - 6, cy + 10);
          ctx.lineTo(W - 18, cy + 28);
          ctx.stroke();
        }
        // Rising embers parallax
        ctx.fillStyle = 'rgba(251, 146, 60, 0.45)';
        for (let i = 0; i < 14; i++) {
          const ex = (i * 47 + 20) % W;
          const ey = H - ((elapsedRef.current * 42 + i * 51) % H);
          ctx.beginPath();
          ctx.arc(ex, ey, (i % 2) + 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.save();
        ctx.translate(0, -camYRef.current);
        for (const l of ledgesRef.current) {
          if (l.gone || l.y < camYRef.current - 30 || l.y > camYRef.current + H + 30) continue;
          const shake = l.crumble && l.timer < 0.7 ? (Math.random() - 0.5) * 3 : 0;
          ctx.fillStyle = l.spring ? '#065F46' : l.crumble ? '#9A3412' : '#57534E';
          ctx.beginPath();
          ctx.roundRect(l.x + shake, l.y, l.w, 10, 4);
          ctx.fill();
          ctx.strokeStyle = l.spring ? '#34D399' : l.crumble ? '#FDE047' : '#FB923C';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          if (l.spring) {
            ctx.fillStyle = '#6EE7B7';
            ctx.fillRect(l.x + l.w / 2 - 10, l.y - 3, 20, 4);
          } else if (l.crumble) {
            ctx.strokeStyle = '#FEF08A';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(l.x + l.w * 0.3, l.y + 1);
            ctx.lineTo(l.x + l.w * 0.42, l.y + 9);
            ctx.moveTo(l.x + l.w * 0.65, l.y + 1);
            ctx.lineTo(l.x + l.w * 0.58, l.y + 9);
            ctx.stroke();
          }
        }
        for (const g of gemsRef.current) {
          if (g.got || g.y < camYRef.current - 30 || g.y > camYRef.current + H + 30) continue;
          if (g.heal) {
            ctx.fillStyle = '#FB7185';
            ctx.beginPath();
            ctx.arc(g.x - 3, g.y - 2, 4, 0, Math.PI * 2);
            ctx.arc(g.x + 3, g.y - 2, 4, 0, Math.PI * 2);
            ctx.moveTo(g.x - 7, g.y - 1);
            ctx.lineTo(g.x, g.y + 7);
            ctx.lineTo(g.x + 7, g.y - 1);
            ctx.fill();
          } else {
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.moveTo(g.x, g.y - 7);
            ctx.lineTo(g.x + 6, g.y);
            ctx.lineTo(g.x, g.y + 7);
            ctx.lineTo(g.x - 6, g.y);
            ctx.closePath();
            ctx.fill();
          }
        }
        for (const fb of fireballsRef.current) {
          if (fb.y < camYRef.current - 30 || fb.y > camYRef.current + H + 30) continue;
          const fg = ctx.createRadialGradient(fb.x, fb.y, 1, fb.x, fb.y, fb.r + 5);
          fg.addColorStop(0, '#FEF08A');
          fg.addColorStop(0.5, '#EF4444');
          fg.addColorStop(1, 'rgba(239, 68, 68, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(fb.x, fb.y, fb.r + 5, 0, Math.PI * 2);
          ctx.fill();
        }
        // Climber Hero Sprite (visor helmet + thruster pack)
        const p = pRef.current;
        if (p.invuln <= 0 || Math.floor(elapsedRef.current * 14) % 2 === 0) {
          ctx.save();
          ctx.translate(p.x, p.y);
          if (p.vy < -40) {
            ctx.fillStyle = '#FB923C';
            ctx.beginPath();
            ctx.moveTo(-4, 10);
            ctx.lineTo(0, 18 + Math.random() * 4);
            ctx.lineTo(4, 10);
            ctx.fill();
          }
          ctx.fillStyle = '#0284C7';
          ctx.beginPath();
          ctx.roundRect(-8, -9, 16, 18, 5);
          ctx.fill();
          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(-5, -6, 10, 5);
          ctx.restore();
        }

        // Dual-layer Glowing Lava Tide
        ctx.fillStyle = '#EA580C';
        ctx.beginPath();
        ctx.moveTo(0, lavaYRef.current + 140);
        ctx.lineTo(0, lavaYRef.current);
        for (let wx = 0; wx <= W; wx += 17) {
          ctx.lineTo(wx, lavaYRef.current + Math.sin(elapsedRef.current * 6 + wx * 0.06) * 4);
        }
        ctx.lineTo(W, lavaYRef.current + 140);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 3;
        ctx.stroke();
        if (isLobbyRef.current && oppLiveRef.current && oppLiveRef.current.p !== 0) {
          drawLobbyRivalMarker(ctx, oppLiveRef.current.x, oppLiveRef.current.y, lobbyRoleRef.current, oppNameRef.current, {
            shape: 'orb',
            viewTop: camYRef.current,
            viewHeight: H,
          });
        }
        particlesRef.current.draw(ctx);
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [finishGame, genLedges, reportLobbyLive]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      gameScoreLabel={`${heightM}m`}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : score >= 220}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2">
          <span className="px-2 py-0.5 rounded-md bg-orange-500/20 text-orange-300 text-xs font-mono font-bold">{heightM}m CLIMB</span>
          <span className="flex items-center gap-0.5">
            {[0, 1, 2].map((i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < lives ? 'text-rose-500 fill-rose-500' : 'text-slate-700'}`} />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-orange-300 text-center">
          Obsidian Springs launch high · Cracked orange ledges break after 1s!
        </div>
        <canvas ref={canvasRef} className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none" />
        <div className="w-full max-w-[340px] flex items-center justify-between gap-2">
          <ControlModeToggle />
          <span className="text-[10px] font-semibold text-slate-400">2x Air Jump</span>
        </div>
        {settings.controlMode === 'joystick' ? (
          <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
            <VirtualJoystick size={96} axis="horizontal" onChange={(v) => { joyRef.current = v; }} />
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); doJump(); }}
              className="flex-1 h-12 rounded-xl bg-orange-600 active:bg-orange-500 text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer touch-none"
            >
              <Flame className="w-4 h-4" /> Jump
            </button>
          </div>
        ) : (
          <div className="w-full max-w-[340px] grid grid-cols-3 gap-2">
            <HoldButton
              onHoldChange={(v) => { keysRef.current.left = v; }}
              className="h-12 rounded-xl bg-slate-800 active:bg-orange-600 text-white font-bold flex items-center justify-center cursor-pointer"
              aria-label="Move Left"
            >
              <ArrowLeft className="w-5 h-5" />
            </HoldButton>
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); doJump(); }}
              className="h-12 rounded-xl bg-orange-600 active:bg-orange-500 text-white font-display font-bold text-sm flex items-center justify-center gap-1 cursor-pointer touch-none"
            >
              <Flame className="w-4 h-4" /> Jump
            </button>
            <HoldButton
              onHoldChange={(v) => { keysRef.current.right = v; }}
              className="h-12 rounded-xl bg-slate-800 active:bg-orange-600 text-white font-bold flex items-center justify-center cursor-pointer"
              aria-label="Move Right"
            >
              <ArrowRight className="w-5 h-5" />
            </HoldButton>
          </div>
        )}
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 5. PIRATE COVE — 2D Naval Combat, Whirlpool, Boss Galleons & Bow Dash
// ============================================================================
type PirateEnemyKind = 'brig' | 'rammer' | 'galleon';
type PirateCrateKind = 'gold' | 'repair' | 'triple' | 'rapid';

export function PirateCoveGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [hull, setHull] = useState(4);
  const [wave, setWave] = useState(1);
  const [cannonReady, setCannonReady] = useState(true);
  const [dashReady, setDashReady] = useState(true);
  const [activeBuff, setActiveBuff] = useState<'none' | 'triple' | 'rapid'>('none');
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const rngRef = useRef<() => number>(Math.random);

  const shipRef = useRef({ x: 170, y: 315, angle: -Math.PI / 2, spd: 96, dashTimer: 0 });
  const sloopsRef = useRef<{
    x: number;
    y: number;
    angle: number;
    hp: number;
    maxHp: number;
    cd: number;
    kind: PirateEnemyKind;
    hurtFlash: number;
  }[]>([]);
  const ballsRef = useRef<{ x: number; y: number; vx: number; vy: number; friendly: boolean; r: number; heavy?: boolean }[]>([]);
  const chestsRef = useRef<{ x: number; y: number; kind: PirateCrateKind; phase: number }[]>([]);
  const kegsRef = useRef<{ x: number; y: number; r: number; phase: number }[]>([]);
  const reefsRef = useRef([
    { x: 64, y: 86, r: 21 },
    { x: 276, y: 94, r: 20 },
    { x: 66, y: 286, r: 19 },
    { x: 274, y: 288, r: 21 },
  ]);
  const whirlpoolRef = useRef({ x: 170, y: 186, r: 22, pullR: 72 });
  const keysRef = useRef({ left: false, right: false });
  const joyRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const cdRef = useRef(0);
  const dashCdRef = useRef(0);
  const tripleRef = useRef(0);
  const rapidRef = useRef(0);
  const invulnRef = useRef(0);
  const hullRef = useRef(4);
  const waveRef = useRef(1);
  const nextBossScoreRef = useRef(360);
  const scoreRef = useRef(0);
  const shakeRef = useRef(0);
  const elapsedRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const recordedRef = useRef(false);

  const spawnEnemy = useCallback((forceKind?: PirateEnemyKind) => {
    const rng = rngRef.current;
    const edge = Math.floor(rng() * 3);
    const sx = edge === 0 ? 24 : edge === 1 ? W - 24 : 52 + rng() * (W - 104);
    const sy = edge === 2 ? 26 : 36 + rng() * 115;
    const kind: PirateEnemyKind =
      forceKind ?? (scoreRef.current >= 160 && rng() < 0.34 ? 'rammer' : 'brig');
    const hp = kind === 'galleon' ? 6 : kind === 'rammer' ? 2 : 2;
    sloopsRef.current.push({
      x: sx,
      y: sy,
      angle: Math.atan2(shipRef.current.y - sy, shipRef.current.x - sx),
      hp,
      maxHp: hp,
      cd: kind === 'galleon' ? 1.3 : 1.7 + rng() * 0.6,
      kind,
      hurtFlash: 0,
    });
  }, []);

  const finishGame = useCallback(() => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: Math.round(shipRef.current.x), y: Math.round(shipRef.current.y), x2: Number(shipRef.current.angle.toFixed(2)), s: hullRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : scoreRef.current >= 420;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(recordGameSession({ gameId, score: scoreRef.current, won, durationSeconds: elapsedRef.current }));
  }, [gameId, recordGameSession, reportLobbyLive]);

  const fireBroadside = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || cdRef.current > 0) return;
    const s = shipRef.current;
    const isTriple = tripleRef.current > 0;
    const isRapid = rapidRef.current > 0;
    const offsets = isTriple ? [-0.24, 0, 0.24] : [0];
    for (const side of [-Math.PI / 2, Math.PI / 2]) {
      for (const off of offsets) {
        const ang = s.angle + side + off;
        ballsRef.current.push({
          x: s.x + Math.cos(ang) * 8,
          y: s.y + Math.sin(ang) * 8,
          vx: Math.cos(ang) * 265,
          vy: Math.sin(ang) * 265,
          friendly: true,
          r: 4.5,
        });
      }
      particlesRef.current.burst(s.x + Math.cos(s.angle + side) * 10, s.y + Math.sin(s.angle + side) * 10, '#FDE047', 6, 65);
    }
    cdRef.current = isRapid ? 0.3 : 0.56;
    setCannonReady(false);
    sound.playExplosion();
    haptics.impact();
  }, []);

  const triggerBowDash = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || dashCdRef.current > 0) return;
    const s = shipRef.current;
    s.dashTimer = 0.28;
    invulnRef.current = Math.max(invulnRef.current, 0.34);
    dashCdRef.current = 2.1;
    setDashReady(false);
    // Heavy bow chaser shot straight ahead!
    ballsRef.current.push({
      x: s.x + Math.cos(s.angle) * 16,
      y: s.y + Math.sin(s.angle) * 16,
      vx: Math.cos(s.angle) * 330,
      vy: Math.sin(s.angle) * 330,
      friendly: true,
      r: 6,
      heavy: true,
    });
    particlesRef.current.burst(s.x - Math.cos(s.angle) * 14, s.y - Math.sin(s.angle) * 14, '#38BDF8', 12, 95);
    sound.playShoot();
    haptics.powerUp();
  }, []);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setRewardSummary(null);
    rngRef.current = lobbyMatch ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`) : Math.random;
    shipRef.current = { x: 170, y: 328, angle: -Math.PI / 2, spd: 96, dashTimer: 0 };
    sloopsRef.current = [];
    ballsRef.current = [];
    chestsRef.current = [
      { x: 118, y: 72, kind: 'gold', phase: 0 },
      { x: 222, y: 274, kind: 'triple', phase: 1.4 },
    ];
    kegsRef.current = [
      { x: 112, y: 168, r: 12, phase: 0 },
      { x: 228, y: 204, r: 12, phase: 2.1 },
    ];
    hullRef.current = 4;
    waveRef.current = 1;
    nextBossScoreRef.current = 360;
    scoreRef.current = 0;
    elapsedRef.current = 0;
    cdRef.current = 0;
    dashCdRef.current = 0;
    tripleRef.current = 0;
    rapidRef.current = 0;
    invulnRef.current = 0;
    shakeRef.current = 0;
    particlesRef.current.clear();
    setScore(0);
    setHull(4);
    setWave(1);
    setCannonReady(true);
    setDashReady(true);
    setActiveBuff('none');
    spawnEnemy('brig');
    spawnEnemy('brig');
    if (lobbyMatch) {
      reportLobbyLive({ x: 170, y: 328, x2: Number((-Math.PI / 2).toFixed(2)), s: 4, p: 1, t: 0 }, true);
    }
    setGameState('PLAYING');
    sound.playTap();
  }, [gameId, lobbyMatch, reportLobbyLive, spawnEnemy]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S' || e.key === 'd' || e.key === 'D') keysRef.current.right = true;
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        fireBroadside();
      }
      if ((e.key === 'x' || e.key === 'X' || e.key === ' ') && !e.repeat) {
        e.preventDefault();
        triggerBowDash();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [fireBroadside, triggerBowDash]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const hurtPlayer = (msgColor = '#EF4444') => {
      if (invulnRef.current > 0) return;
      hullRef.current -= 1;
      setHull(hullRef.current);
      invulnRef.current = 1.25;
      shakeRef.current = 0.28;
      sound.playError();
      haptics.error();
      particlesRef.current.burst(shipRef.current.x, shipRef.current.y, msgColor, 16, 115);
      if (hullRef.current <= 0) finishGame();
    };

    const spawnCrateAt = (x: number, y: number) => {
      const rng = rngRef.current;
      const roll = rng();
      const kind: PirateCrateKind =
        hullRef.current < 4 && roll < 0.25
          ? 'repair'
          : roll < 0.48
            ? 'triple'
            : roll < 0.68
              ? 'rapid'
              : 'gold';
      chestsRef.current.push({
        x: Math.max(36, Math.min(W - 36, x)),
        y: Math.max(40, Math.min(H - 40, y)),
        kind,
        phase: rng() * Math.PI * 2,
      });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        particlesRef.current.update(dt);
        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt);
        if (cdRef.current > 0) {
          cdRef.current = Math.max(0, cdRef.current - dt);
          if (cdRef.current === 0) setCannonReady(true);
        }
        if (dashCdRef.current > 0) {
          dashCdRef.current = Math.max(0, dashCdRef.current - dt);
          if (dashCdRef.current === 0) setDashReady(true);
        }
        const prevBuff = tripleRef.current > 0 ? 'triple' : rapidRef.current > 0 ? 'rapid' : 'none';
        if (tripleRef.current > 0) tripleRef.current = Math.max(0, tripleRef.current - dt);
        if (rapidRef.current > 0) rapidRef.current = Math.max(0, rapidRef.current - dt);
        const nextBuff = tripleRef.current > 0 ? 'triple' : rapidRef.current > 0 ? 'rapid' : 'none';
        if (prevBuff !== nextBuff) setActiveBuff(nextBuff);

        const s = shipRef.current;
        if (s.dashTimer > 0) s.dashTimer = Math.max(0, s.dashTimer - dt);
        const curSpd = s.dashTimer > 0 ? 225 : s.spd;
        if (Math.random() < (s.dashTimer > 0 ? 0.95 : 0.45)) {
          particlesRef.current.trail(
            s.x - Math.cos(s.angle) * 16,
            s.y - Math.sin(s.angle) * 16,
            s.dashTimer > 0 ? 'rgba(56,189,248,0.85)' : 'rgba(186,230,253,0.65)',
            s.dashTimer > 0 ? 3.6 : 2.4
          );
        }

        const turn = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0) + joyRef.current.x;
        s.angle += turn * 3.15 * dt;
        let nx = s.x + Math.cos(s.angle) * curSpd * dt;
        let ny = s.y + Math.sin(s.angle) * curSpd * dt;

        // Whirlpool gentle vortex drag & center hazard
        const wp = whirlpoolRef.current;
        const wdx = wp.x - nx;
        const wdy = wp.y - ny;
        const wd = Math.hypot(wdx, wdy);
        if (wd < wp.pullR && wd > 2) {
          const pullStrength = (1 - wd / wp.pullR) * 44;
          nx += (wdx / wd) * pullStrength * dt;
          ny += (wdy / wd) * pullStrength * dt;
          if (wd < wp.r - 4 && s.dashTimer <= 0) {
            hurtPlayer('#38BDF8');
            nx = wp.x - (wdx / wd) * (wp.r + 12);
            ny = wp.y - (wdy / wd) * (wp.r + 12);
          }
        }

        nx = Math.max(18, Math.min(W - 18, nx));
        ny = Math.max(18, Math.min(H - 18, ny));
        if (!reefsRef.current.some((rf) => Math.hypot(nx - rf.x, ny - rf.y) < rf.r + 12)) {
          s.x = nx;
          s.y = ny;
        } else {
          s.angle += 0.95;
        }

        // Collectibles & Power Crates
        for (let i = chestsRef.current.length - 1; i >= 0; i--) {
          const ch = chestsRef.current[i];
          ch.phase += dt * 3;
          if (Math.hypot(s.x - ch.x, s.y - ch.y) < 23) {
            chestsRef.current.splice(i, 1);
            if (ch.kind === 'repair') {
              if (hullRef.current < 4) {
                hullRef.current += 1;
                setHull(hullRef.current);
              }
              scoreRef.current += 50;
              particlesRef.current.popup(ch.x, ch.y, '+1 HULL!', '#34D399');
              particlesRef.current.burst(ch.x, ch.y, '#34D399', 14, 95);
              sound.playPowerUp();
              haptics.powerUp();
            } else if (ch.kind === 'triple') {
              tripleRef.current = 9;
              setActiveBuff('triple');
              scoreRef.current += 60;
              particlesRef.current.popup(ch.x, ch.y, '3X BROADSIDE!', '#38BDF8');
              particlesRef.current.burst(ch.x, ch.y, '#38BDF8', 16, 100);
              sound.playPowerUp();
              haptics.powerUp();
            } else if (ch.kind === 'rapid') {
              rapidRef.current = 9;
              setActiveBuff('rapid');
              scoreRef.current += 60;
              particlesRef.current.popup(ch.x, ch.y, 'RAPID RELOAD!', '#A855F7');
              particlesRef.current.burst(ch.x, ch.y, '#A855F7', 16, 100);
              sound.playPowerUp();
              haptics.powerUp();
            } else {
              scoreRef.current += 65;
              particlesRef.current.popup(ch.x, ch.y, '+65 GOLD', '#FDE047');
              particlesRef.current.burst(ch.x, ch.y, '#FACC15', 14, 95);
              sound.playScore();
              haptics.score();
            }
            setScore(scoreRef.current);
            if (chestsRef.current.length < 2) {
              spawnCrateAt(44 + rngRef.current() * (W - 88), 46 + rngRef.current() * (H - 92));
            }
          }
        }

        while (kegsRef.current.length < 2 && rngRef.current() < 0.02) {
          const kx = 48 + rngRef.current() * (W - 96);
          const ky = 52 + rngRef.current() * (H - 104);
          if (Math.hypot(kx - wp.x, ky - wp.y) > 48) {
            kegsRef.current.push({ x: kx, y: ky, r: 12, phase: rngRef.current() * 6 });
          }
        }

        const hasBoss = sloopsRef.current.some((sl) => sl.kind === 'galleon');
        if (!hasBoss && scoreRef.current >= nextBossScoreRef.current) {
          waveRef.current += 1;
          setWave(waveRef.current);
          nextBossScoreRef.current += 420;
          spawnEnemy('galleon');
          particlesRef.current.popup(W / 2, 48, `MAN-O'-WAR BOSS!`, '#FB7185');
          sound.playWhistle();
        }
        const desiredCount = Math.min(4, 2 + Math.floor(scoreRef.current / 220));
        while (sloopsRef.current.length < desiredCount) {
          spawnEnemy();
        }

        // Update Enemy Warships
        for (let i = sloopsRef.current.length - 1; i >= 0; i--) {
          const sl = sloopsRef.current[i];
          if (sl.hurtFlash > 0) sl.hurtFlash = Math.max(0, sl.hurtFlash - dt);
          const toHero = Math.atan2(s.y - sl.y, s.x - sl.x);
          const turnRate = sl.kind === 'rammer' ? 2.8 : sl.kind === 'galleon' ? 1.4 : 2.1;
          sl.angle += Math.sin(toHero - sl.angle) * turnRate * dt;
          const moveSpd =
            (sl.kind === 'rammer' ? 84 : sl.kind === 'galleon' ? 42 : 60) * diffRef.current.speedScale;
          sl.x = Math.max(22, Math.min(W - 22, sl.x + Math.cos(sl.angle) * moveSpd * dt));
          sl.y = Math.max(22, Math.min(H - 22, sl.y + Math.sin(sl.angle) * moveSpd * dt));

          if (sl.kind !== 'rammer') {
            sl.cd -= dt;
            if (sl.cd <= 0) {
              sl.cd = sl.kind === 'galleon' ? 1.75 : Math.max(1.35, 2.4 / diffRef.current.speedScale);
              if (sl.kind === 'galleon') {
                for (const sp of [-0.26, 0, 0.26]) {
                  ballsRef.current.push({
                    x: sl.x,
                    y: sl.y,
                    vx: Math.cos(toHero + sp) * 165,
                    vy: Math.sin(toHero + sp) * 165,
                    friendly: false,
                    r: 4.5,
                  });
                }
              } else {
                ballsRef.current.push({
                  x: sl.x,
                  y: sl.y,
                  vx: Math.cos(toHero) * 162,
                  vy: Math.sin(toHero) * 162,
                  friendly: false,
                  r: 4.2,
                });
              }
            }
          }

          // Ship-to-ship collision (Dash ram deals damage!)
          const hitRad = sl.kind === 'galleon' ? 24 : 17;
          if (Math.hypot(s.x - sl.x, s.y - sl.y) < hitRad + 12) {
            if (s.dashTimer > 0) {
              sl.hp -= 2;
              sl.hurtFlash = 0.16;
              shakeRef.current = 0.2;
              particlesRef.current.burst(sl.x, sl.y, '#38BDF8', 16, 110);
              sound.playBreak();
              if (sl.hp <= 0) {
                const pts = sl.kind === 'galleon' ? 240 : sl.kind === 'rammer' ? 105 : 85;
                scoreRef.current += pts;
                setScore(scoreRef.current);
                spawnCrateAt(sl.x, sl.y);
                sloopsRef.current.splice(i, 1);
              }
            } else {
              hurtPlayer('#F97316');
            }
          }
        }

        // Cannonball physics & collisions
        const nextBalls: typeof ballsRef.current = [];
        for (const b of ballsRef.current) {
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.x < -12 || b.x > W + 12 || b.y < -12 || b.y > H + 12) continue;

          if (b.friendly) {
            let hit = false;
            for (let k = kegsRef.current.length - 1; k >= 0; k--) {
              const kg = kegsRef.current[k];
              if (Math.hypot(b.x - kg.x, b.y - kg.y) < kg.r + b.r + 3) {
                hit = true;
                kegsRef.current.splice(k, 1);
                shakeRef.current = 0.32;
                sound.playExplosion();
                haptics.win();
                particlesRef.current.burst(kg.x, kg.y, '#F97316', 28, 160);
                particlesRef.current.popup(kg.x, kg.y - 12, 'KEG BLAST!', '#FDE047');
                for (let si = sloopsRef.current.length - 1; si >= 0; si--) {
                  const sl = sloopsRef.current[si];
                  if (Math.hypot(sl.x - kg.x, sl.y - kg.y) < 96) {
                    sl.hp -= 3;
                    sl.hurtFlash = 0.16;
                    if (sl.hp <= 0) {
                      scoreRef.current += sl.kind === 'galleon' ? 260 : 120;
                      setScore(scoreRef.current);
                      particlesRef.current.burst(sl.x, sl.y, '#EF4444', 18, 115);
                      spawnCrateAt(sl.x, sl.y);
                      sloopsRef.current.splice(si, 1);
                    }
                  }
                }
                break;
              }
            }
            if (!hit) {
              for (let i = sloopsRef.current.length - 1; i >= 0; i--) {
                const sl = sloopsRef.current[i];
                const rad = sl.kind === 'galleon' ? 23 : 17;
                if (Math.hypot(b.x - sl.x, b.y - sl.y) < rad + b.r) {
                  hit = true;
                  sl.hp -= b.heavy ? 2 : 1;
                  sl.hurtFlash = 0.14;
                  particlesRef.current.burst(b.x, b.y, '#F97316', 11, 95);
                  if (sl.hp <= 0) {
                    const pts = sl.kind === 'galleon' ? 240 : sl.kind === 'rammer' ? 105 : 85;
                    scoreRef.current += pts;
                    setScore(scoreRef.current);
                    sound.playExplosion();
                    haptics.win();
                    particlesRef.current.popup(sl.x, sl.y - 12, `+${pts}`, '#FDE047');
                    spawnCrateAt(sl.x, sl.y);
                    sloopsRef.current.splice(i, 1);
                  } else {
                    sound.playHit();
                  }
                  break;
                }
              }
            }
            if (!hit) nextBalls.push(b);
          } else {
            if (Math.hypot(b.x - s.x, b.y - s.y) < 15) {
              hurtPlayer('#EF4444');
              continue;
            }
            nextBalls.push(b);
          }
        }
        ballsRef.current = nextBalls;

        if (isLobbyRef.current) {
          reportLobbyLive({ x: Math.round(s.x), y: Math.round(s.y), x2: Number(s.angle.toFixed(2)), s: hullRef.current, p: 1, t: scoreRef.current });
        }
      }

      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        ctx.save();
        if (shakeRef.current > 0) {
          ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
        }

        // Deep Caribbean Bathymetry Gradient
        const seaGrad = ctx.createLinearGradient(0, 0, 0, H);
        seaGrad.addColorStop(0, '#073654');
        seaGrad.addColorStop(0.5, '#05243D');
        seaGrad.addColorStop(1, '#031526');
        ctx.fillStyle = seaGrad;
        ctx.fillRect(0, 0, W, H);

        // Animated Sunlit Caustic Ripples
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.lineWidth = 1.3;
        for (let wy = 20; wy < H; wy += 28) {
          ctx.beginPath();
          for (let wx = 0; wx <= W; wx += 18) {
            const oy = wy + Math.sin(elapsedRef.current * 2.5 + wx * 0.05 + wy) * 3.2;
            if (wx === 0) ctx.moveTo(wx, oy);
            else ctx.lineTo(wx, oy);
          }
          ctx.stroke();
        }

        // Central Whirlpool Maelstrom
        const wp = whirlpoolRef.current;
        ctx.save();
        ctx.translate(wp.x, wp.y);
        const wpGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, wp.pullR);
        wpGrad.addColorStop(0, 'rgba(2, 6, 23, 0.85)');
        wpGrad.addColorStop(0.45, 'rgba(14, 116, 144, 0.28)');
        wpGrad.addColorStop(1, 'rgba(14, 116, 144, 0)');
        ctx.fillStyle = wpGrad;
        ctx.beginPath();
        ctx.arc(0, 0, wp.pullR, 0, Math.PI * 2);
        ctx.fill();
        ctx.rotate(-elapsedRef.current * 2.4);
        for (let arm = 0; arm < 3; arm++) {
          const sa = arm * ((Math.PI * 2) / 3);
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, wp.r + arm * 8, sa, sa + 1.5);
          ctx.stroke();
        }
        ctx.fillStyle = '#020617';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Tropical Islands with Foam Surf & Swaying Palm Fronds
        for (let ri = 0; ri < reefsRef.current.length; ri++) {
          const rf = reefsRef.current[ri];
          const surfPulse = Math.sin(elapsedRef.current * 3 + ri) * 1.4;
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(rf.x, rf.y, rf.r + 3 + surfPulse, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#FDE68A';
          ctx.beginPath();
          ctx.arc(rf.x, rf.y, rf.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#15803D';
          ctx.beginPath();
          ctx.arc(rf.x, rf.y, rf.r * 0.68, 0, Math.PI * 2);
          ctx.fill();
          // Palm tree canopy
          const sway = Math.sin(elapsedRef.current * 2 + ri) * 2;
          ctx.strokeStyle = '#4ADE80';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          for (let f = 0; f < 5; f++) {
            const ang = (f / 5) * Math.PI * 2 + ri;
            ctx.beginPath();
            ctx.moveTo(rf.x, rf.y);
            ctx.lineTo(rf.x + Math.cos(ang) * 10 + sway, rf.y + Math.sin(ang) * 10);
            ctx.stroke();
          }
        }

        // Explosive Floating Powder Kegs
        for (const kg of kegsRef.current) {
          const bob = Math.sin(elapsedRef.current * 4 + kg.phase) * 1.8;
          ctx.fillStyle = '#991B1B';
          ctx.beginPath();
          ctx.roundRect(kg.x - 8, kg.y - 9 + bob, 16, 18, 4);
          ctx.fill();
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#FEF08A';
          ctx.font = 'bold 7.5px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('TNT', kg.x, kg.y + bob);
        }

        // Treasure & Buff Crates
        for (const ch of chestsRef.current) {
          const bob = Math.sin(elapsedRef.current * 4.2 + ch.phase) * 2;
          const col =
            ch.kind === 'repair'
              ? '#059669'
              : ch.kind === 'triple'
                ? '#0284C7'
                : ch.kind === 'rapid'
                  ? '#7E22CE'
                  : '#D97706';
          const rim =
            ch.kind === 'repair'
              ? '#A7F3D0'
              : ch.kind === 'triple'
                ? '#BAE6FD'
                : ch.kind === 'rapid'
                  ? '#E9D5FF'
                  : '#FEF08A';
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(ch.x - 9, ch.y - 7 + bob, 18, 14, 3);
          ctx.fill();
          ctx.strokeStyle = rim;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const label = ch.kind === 'repair' ? '+' : ch.kind === 'triple' ? '3X' : ch.kind === 'rapid' ? '⚡' : '$';
          ctx.fillText(label, ch.x, ch.y + bob);
        }

        // Enemy Ships (Brig, Rammer, Man-o'-War Boss)
        for (const sl of sloopsRef.current) {
          ctx.save();
          ctx.translate(sl.x, sl.y);
          ctx.rotate(sl.angle);
          const isBoss = sl.kind === 'galleon';
          const isRammer = sl.kind === 'rammer';
          const scale = isBoss ? 1.38 : 1;
          ctx.scale(scale, scale);

          if (sl.hurtFlash > 0) {
            ctx.fillStyle = '#FFFFFF';
          } else {
            ctx.fillStyle = isBoss ? '#450A0A' : isRammer ? '#9F1239' : '#7F1D1D';
          }
          ctx.beginPath();
          ctx.moveTo(16, 0);
          ctx.lineTo(5, -9);
          ctx.lineTo(-13, -8);
          ctx.lineTo(-13, 8);
          ctx.lineTo(5, 9);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = isBoss ? '#FACC15' : isRammer ? '#FB7185' : '#FCA5A5';
          ctx.lineWidth = 1.3;
          ctx.stroke();

          if (isRammer) {
            // Iron prow spike
            ctx.fillStyle = '#E2E8F0';
            ctx.beginPath();
            ctx.moveTo(22, 0);
            ctx.lineTo(14, -4);
            ctx.lineTo(14, 4);
            ctx.closePath();
            ctx.fill();
          }

          // Enemy sail
          ctx.fillStyle = isBoss ? '#0F172A' : isRammer ? '#881337' : '#1E293B';
          ctx.fillRect(-3, -11, 5, 22);
          if (isBoss) {
            ctx.fillStyle = '#FACC15';
            ctx.fillRect(5, -8, 3, 16);
          }
          ctx.restore();

          if (sl.maxHp > 2) {
            ctx.fillStyle = 'rgba(15,23,42,0.85)';
            ctx.fillRect(sl.x - 18, sl.y - 26, 36, 5);
            ctx.fillStyle = '#EF4444';
            ctx.fillRect(sl.x - 18, sl.y - 26, 36 * Math.max(0, sl.hp / sl.maxHp), 5);
          }
        }

        const s = shipRef.current;
        // Broadside aim guides (±90 deg)
        ctx.save();
        ctx.strokeStyle = cannonReady ? 'rgba(250,204,21,0.48)' : 'rgba(148,163,184,0.22)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
        for (const side of [-Math.PI / 2, Math.PI / 2]) {
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x + Math.cos(s.angle + side) * 70, s.y + Math.sin(s.angle + side) * 70);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();

        // Player Wooden Galleon with Deck Planks, Bowsprit & Twin Billowing Sails
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        if (s.dashTimer > 0) {
          ctx.strokeStyle = 'rgba(56,189,248,0.8)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 22, -1.1, 1.1);
          ctx.stroke();
        }
        ctx.fillStyle = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0 ? '#FDBA74' : '#78350F';
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(7, -10.5);
        ctx.lineTo(-15, -9.5);
        ctx.lineTo(-15, 9.5);
        ctx.lineTo(7, 10.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // Deck planking lines
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-11, -4); ctx.lineTo(10, -4);
        ctx.moveTo(-11, 4); ctx.lineTo(10, 4);
        ctx.stroke();
        // Twin white/gold sails
        ctx.fillStyle = '#F8FAFC';
        ctx.beginPath();
        ctx.roundRect(-4, -13, 6, 26, 3);
        ctx.fill();
        ctx.fillStyle = tripleRef.current > 0 ? '#38BDF8' : rapidRef.current > 0 ? '#C084FC' : '#FEF08A';
        ctx.beginPath();
        ctx.roundRect(6, -9, 4, 18, 2);
        ctx.fill();
        ctx.restore();

        for (const b of ballsRef.current) {
          ctx.fillStyle = b.friendly ? (b.heavy ? '#38BDF8' : '#FACC15') : '#FB7185';
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
          ctx.fill();
          if (b.heavy) {
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
        if (isLobbyRef.current && oppLiveRef.current && oppLiveRef.current.p !== 0) {
          drawLobbyRivalMarker(ctx, oppLiveRef.current.x, oppLiveRef.current.y, lobbyRoleRef.current, oppNameRef.current, {
            shape: 'ship',
            angle: oppLiveRef.current.x2 ?? -Math.PI / 2,
          });
        }
        particlesRef.current.draw(ctx);
        ctx.restore();
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [cannonReady, finishGame, reportLobbyLive, spawnEnemy]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : score >= 420}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2">
          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px] font-mono font-bold text-amber-300">
            W{wave}
          </span>
          {activeBuff !== 'none' && (
            <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${activeBuff === 'triple' ? 'bg-sky-500/25 text-sky-300' : 'bg-purple-500/25 text-purple-300'}`}>
              {activeBuff === 'triple' ? '3X' : '⚡'}
            </span>
          )}
          <span className="flex items-center gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hull ? 'text-rose-500 fill-rose-500' : 'text-slate-700'}`} />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-amber-300 text-center">
          Broadside (Z) · Bow Dash (X) · Avoid the Whirlpool &amp; Sink Bosses!
        </div>
        <canvas ref={canvasRef} className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none" />
        <div className="w-full max-w-[340px] flex items-center justify-between gap-2">
          <ControlModeToggle />
          <span className="text-[10px] font-semibold text-slate-400">Steer + Broadside + Bow Dash</span>
        </div>
        <div className="w-full max-w-[340px] flex items-center justify-between gap-1.5">
          {settings.controlMode === 'joystick' ? (
            <VirtualJoystick size={86} axis="horizontal" onChange={(v) => { joyRef.current = v; }} />
          ) : (
            <div className="flex gap-1.5">
              <HoldButton onHoldChange={(v) => { keysRef.current.left = v; }} className="w-12 h-12 rounded-xl bg-slate-800 active:bg-amber-600 text-white flex items-center justify-center" aria-label="Steer Left"><ArrowLeft className="w-5 h-5" /></HoldButton>
              <HoldButton onHoldChange={(v) => { keysRef.current.right = v; }} className="w-12 h-12 rounded-xl bg-slate-800 active:bg-amber-600 text-white flex items-center justify-center" aria-label="Steer Right"><ArrowRight className="w-5 h-5" /></HoldButton>
            </div>
          )}
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); fireBroadside(); }}
            disabled={!cannonReady}
            className={`flex-1 min-h-[46px] rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none ${
              cannonReady ? 'bg-amber-600 text-white active:scale-95' : 'bg-slate-800 text-slate-500'
            }`}
          >
            <Anchor className="w-3.5 h-3.5" /> Broadside (Z)
          </button>
          <button
            type="button"
            onPointerDown={(e) => { e.preventDefault(); triggerBowDash(); }}
            disabled={!dashReady}
            className={`px-3 min-h-[46px] rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none ${
              dashReady ? 'bg-sky-600 text-white active:scale-95' : 'bg-slate-800 text-slate-500'
            }`}
          >
            <Zap className="w-3.5 h-3.5" /> Dash (X)
          </button>
        </div>
      </div>
    </GameLayout>
  );
}

// ============================================================================
// 6. DRAGON SLAYER KEEP — 10-Level Knight Sword & Parry Campaign vs Hydras & Twin Dragons
// ============================================================================
type DragonArchetype = 'hybrid' | 'water' | 'sky';

interface DragonPalette {
  body: string;
  wing: string;
  belly: string;
  eye: string;
  fire: string;
}

interface DragonSpec {
  label: string;
  kind: DragonArchetype;
  heads: 1 | 3;
  hp: number;
  speedScale: number;
  atkCd: number;
  xBase: number;
  palette: DragonPalette;
}

interface DragonLevelConfig {
  level: number;
  title: string;
  hasMoat: boolean;
  dragons: DragonSpec[];
}

interface DragonEntity {
  id: number;
  label: string;
  kind: DragonArchetype;
  heads: 1 | 3;
  x: number;
  xBase: number;
  y: number;
  hp: number;
  maxHp: number;
  stun: number;
  atkTimer: number;
  atkCd: number;
  phaseTimer: number;
  phaseOffset: number;
  headCycle: number;
  mode: 'land' | 'fly' | 'submerged';
  submerged: boolean;
  speedScale: number;
  palette: DragonPalette;
}

const MAX_DRAGON_LEVEL = 10;

const PALETTE_EMBER: DragonPalette = {
  body: '#DC2626',
  wing: '#991B1B',
  belly: '#FDBA74',
  eye: '#FDE047',
  fire: '#F97316',
};
const PALETTE_SEA: DragonPalette = {
  body: '#0284C7',
  wing: '#0369A1',
  belly: '#67E8F9',
  eye: '#FEF08A',
  fire: '#22D3EE',
};
const PALETTE_SKY: DragonPalette = {
  body: '#7C3AED',
  wing: '#5B21B6',
  belly: '#DDD6FE',
  eye: '#FDE047',
  fire: '#C084FC',
};
const PALETTE_OBSIDIAN_KING: DragonPalette = {
  body: '#312E81',
  wing: '#1E1B4B',
  belly: '#F59E0B',
  eye: '#EF4444',
  fire: '#F43F5E',
};

const DRAGON_LEVELS: DragonLevelConfig[] = [
  {
    level: 1,
    title: 'EMBER WYVERN',
    hasMoat: false,
    dragons: [{ label: 'EMBER WYVERN', kind: 'hybrid', heads: 1, hp: 220, speedScale: 1.0, atkCd: 1.42, xBase: 250, palette: PALETTE_EMBER }],
  },
  {
    level: 2,
    title: 'MOAT SEA-DRAKE',
    hasMoat: true,
    dragons: [{ label: 'SEA-DRAKE', kind: 'water', heads: 1, hp: 265, speedScale: 1.06, atkCd: 1.34, xBase: 256, palette: PALETTE_SEA }],
  },
  {
    level: 3,
    title: 'STORM SKY-WYRM',
    hasMoat: false,
    dragons: [{ label: 'SKY-WYRM', kind: 'sky', heads: 1, hp: 310, speedScale: 1.12, atkCd: 1.26, xBase: 244, palette: PALETTE_SKY }],
  },
  {
    level: 4,
    title: 'TWIN KEEP DRAKES',
    hasMoat: true,
    dragons: [
      { label: 'EMBER DRAKE', kind: 'hybrid', heads: 1, hp: 240, speedScale: 1.14, atkCd: 1.55, xBase: 222, palette: PALETTE_EMBER },
      { label: 'MOAT DRAKE', kind: 'water', heads: 1, hp: 240, speedScale: 1.14, atkCd: 1.75, xBase: 284, palette: PALETTE_SEA },
    ],
  },
  {
    level: 5,
    title: 'CERBERUS HYDRA',
    hasMoat: false,
    dragons: [{ label: 'FLAME HYDRA (3-HEAD)', kind: 'hybrid', heads: 3, hp: 450, speedScale: 1.18, atkCd: 1.06, xBase: 252, palette: PALETTE_EMBER }],
  },
  {
    level: 6,
    title: 'ABYSSAL TWINS',
    hasMoat: true,
    dragons: [
      { label: 'TIDE SERPENT', kind: 'water', heads: 1, hp: 295, speedScale: 1.22, atkCd: 1.44, xBase: 218, palette: PALETTE_SEA },
      { label: 'SURGE SERPENT', kind: 'water', heads: 1, hp: 295, speedScale: 1.26, atkCd: 1.58, xBase: 286, palette: { ...PALETTE_SEA, body: '#0D9488', wing: '#115E59', fire: '#2DD4BF' } },
    ],
  },
  {
    level: 7,
    title: 'TEMPEST TRI-HYDRA',
    hasMoat: false,
    dragons: [{ label: 'STORM HYDRA (3-HEAD)', kind: 'sky', heads: 3, hp: 520, speedScale: 1.28, atkCd: 0.98, xBase: 248, palette: PALETTE_SKY }],
  },
  {
    level: 8,
    title: 'SKY & INFERNO PACT',
    hasMoat: false,
    dragons: [
      { label: 'CRIMSON WYVERN', kind: 'hybrid', heads: 1, hp: 330, speedScale: 1.3, atkCd: 1.35, xBase: 224, palette: PALETTE_EMBER },
      { label: 'GALE WYRM', kind: 'sky', heads: 1, hp: 330, speedScale: 1.34, atkCd: 1.46, xBase: 282, palette: PALETTE_SKY },
    ],
  },
  {
    level: 9,
    title: 'ELDER ABYSSAL HYDRA',
    hasMoat: true,
    dragons: [{ label: 'ABYSSAL HYDRA (3-HEAD)', kind: 'water', heads: 3, hp: 600, speedScale: 1.35, atkCd: 0.92, xBase: 256, palette: PALETTE_SEA }],
  },
  {
    level: 10,
    title: 'SOVEREIGN TWIN FINALE',
    hasMoat: false,
    dragons: [
      { label: 'DRAGON KING (3-HEAD)', kind: 'sky', heads: 3, hp: 560, speedScale: 1.4, atkCd: 1.15, xBase: 266, palette: PALETTE_OBSIDIAN_KING },
      { label: 'ROYAL GUARDIAN', kind: 'hybrid', heads: 1, hp: 360, speedScale: 1.36, atkCd: 1.48, xBase: 208, palette: PALETTE_EMBER },
    ],
  },
];

function getDragonLevelConfig(level: number): DragonLevelConfig {
  const idx = Math.max(0, Math.min(MAX_DRAGON_LEVEL - 1, level - 1));
  return DRAGON_LEVELS[idx];
}

export function DragonKeepGame({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const initialLevel = tournamentMatch?.level ? Math.max(1, Math.min(MAX_DRAGON_LEVEL, tournamentMatch.level)) : 1;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(4);
  const [drakeHp, setDrakeHp] = useState(100);
  const [round, setRound] = useState(initialLevel);
  const [wonFlag, setWonFlag] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const activeDiff = tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffRef = useRef(getDifficultyConfig(activeDiff));
  diffRef.current = getDifficultyConfig(activeDiff);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const rngRef = useRef<() => number>(Math.random);

  const knightRef = useRef({
    x: 78,
    y: 272,
    vy: 0,
    onGround: true,
    shieldTimer: 0,
    slashTimer: 0,
    invuln: 0,
    facing: 1 as 1 | -1,
  });
  const dragonsRef = useRef<DragonEntity[]>([]);
  const fireballsRef = useRef<{ x: number; y: number; vx: number; vy: number; reflected: boolean; color: string }[]>([]);
  const keysRef = useRef({ left: false, right: false });
  const scoreRef = useRef(0);
  const roundRef = useRef(initialLevel);
  const startLevelRef = useRef(initialLevel);
  const heartsRef = useRef(4);
  const elapsedRef = useRef(0);
  const bannerTimerRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const recordedRef = useRef(false);

  const computeTotalHpPct = useCallback((list: DragonEntity[]) => {
    const totalMax = list.reduce((acc, d) => acc + d.maxHp, 0);
    const totalHp = list.reduce((acc, d) => acc + Math.max(0, d.hp), 0);
    return totalMax > 0 ? Math.ceil((totalHp / totalMax) * 100) : 0;
  }, []);

  const finishGame = useCallback((clearedCampaign = false) => {
    if (recordedRef.current) return;
    recordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: Math.round(knightRef.current.x), y: Math.round(knightRef.current.y), x2: knightRef.current.facing, s: roundRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current ? scoreRef.current >= oppScoreRef.current : clearedCampaign || roundRef.current > startLevelRef.current || scoreRef.current >= 420;
    setWonFlag(won);
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    setRewardSummary(recordGameSession({ gameId, score: scoreRef.current, won, durationSeconds: elapsedRef.current }));
  }, [gameId, recordGameSession, reportLobbyLive]);

  const spawnLevelDragons = useCallback((lvl: number) => {
    const cfg = getDragonLevelConfig(lvl);
    const hpScale = 0.92 + diffRef.current.speedScale * 0.14;
    const entities: DragonEntity[] = cfg.dragons.map((spec, idx) => {
      const scaledHp = Math.round(spec.hp * hpScale);
      return {
        id: idx + 1,
        label: spec.label,
        kind: spec.kind,
        heads: spec.heads,
        x: spec.xBase,
        xBase: spec.xBase,
        y: spec.kind === 'sky' ? 156 + idx * 24 : spec.kind === 'water' ? 248 : 262,
        hp: scaledHp,
        maxHp: scaledHp,
        stun: 0,
        atkTimer: 0.9 + idx * 0.55,
        atkCd: spec.atkCd,
        phaseTimer: (spec.kind === 'water' ? 2.6 : 3.0) + idx * 0.9,
        phaseOffset: idx * 1.9,
        headCycle: idx,
        mode: spec.kind === 'sky' ? 'fly' : 'land',
        submerged: false,
        speedScale: spec.speedScale,
        palette: spec.palette,
      };
    });
    dragonsRef.current = entities;
    fireballsRef.current = [];
    bannerTimerRef.current = 2.0;
    setDrakeHp(100);
  }, []);

  const advanceOrWinLevel = useCallback(() => {
    if (roundRef.current >= MAX_DRAGON_LEVEL) {
      scoreRef.current += 500;
      setScore(scoreRef.current);
      particlesRef.current.confetti(W / 2, 160, 40);
      particlesRef.current.popup(W / 2, 120, 'KEEP SAVED! +500', '#FACC15');
      finishGame(true);
      return;
    }
    const nextLvl = roundRef.current + 1;
    roundRef.current = nextLvl;
    setRound(nextLvl);
    scoreRef.current += 180 + nextLvl * 20;
    setScore(scoreRef.current);
    if (nextLvl === 4 || nextLvl === 7 || nextLvl === 9) {
      heartsRef.current = Math.min(4, heartsRef.current + 1);
      setHearts(heartsRef.current);
      particlesRef.current.popup(knightRef.current.x, knightRef.current.y - 44, '+1 HEART', '#4ADE80');
    }
    particlesRef.current.confetti(W * 0.68, 190, 26);
    spawnLevelDragons(nextLvl);
    sound.playLevelUp();
    haptics.win();
  }, [finishGame, spawnLevelDragons]);

  const jumpKnight = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const k = knightRef.current;
    if (k.onGround) {
      k.vy = -385;
      k.onGround = false;
      sound.playJump();
      haptics.move();
    }
  }, []);

  const raiseShield = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || knightRef.current.shieldTimer > 0.1) return;
    knightRef.current.shieldTimer = 0.62;
    sound.playTap();
  }, []);

  const swordSlash = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || knightRef.current.slashTimer > 0) return;
    const k = knightRef.current;
    k.slashTimer = 0.38;
    sound.playStrike();
    haptics.move();
    let hitAny = false;
    for (const d of dragonsRef.current) {
      if (d.hp <= 0 || d.submerged) continue;
      const hitRange = d.heads === 3 ? 114 : 100;
      if (Math.hypot(k.x - d.x, k.y - 12 - d.y) < hitRange) {
        hitAny = true;
        const dmg = d.stun > 0 ? 30 : 14;
        d.hp = Math.max(0, d.hp - dmg);
        scoreRef.current += d.stun > 0 ? 60 : 25;
        particlesRef.current.burst(d.x - 14, d.y, d.stun > 0 ? '#38BDF8' : '#FACC15', 14, 120);
        if (d.stun > 0) particlesRef.current.popup(d.x, d.y - 36, 'CRIT +60!', '#38BDF8');
        if (d.hp <= 0) {
          particlesRef.current.confetti(d.x, d.y - 18, 22);
          particlesRef.current.popup(d.x, d.y - 34, `${d.label} SLAIN!`, '#FACC15');
          sound.playExplosion();
        }
      }
    }
    if (hitAny) {
      setScore(scoreRef.current);
      setDrakeHp(computeTotalHpPct(dragonsRef.current));
      if (dragonsRef.current.every((d) => d.hp <= 0)) {
        advanceOrWinLevel();
      }
    }
  }, [advanceOrWinLevel, computeTotalHpPct]);

  const startGame = useCallback(() => {
    recordedRef.current = false;
    setWonFlag(false);
    setRewardSummary(null);
    rngRef.current = lobbyMatch ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`) : Math.random;
    const lvl = tournamentMatch?.level ? Math.max(1, Math.min(MAX_DRAGON_LEVEL, tournamentMatch.level)) : 1;
    startLevelRef.current = lvl;
    roundRef.current = lvl;
    knightRef.current = { x: 78, y: 272, vy: 0, onGround: true, shieldTimer: 0, slashTimer: 0, invuln: 0, facing: 1 };
    fireballsRef.current = [];
    scoreRef.current = 0;
    heartsRef.current = 4;
    elapsedRef.current = 0;
    particlesRef.current.clear();
    spawnLevelDragons(lvl);
    setScore(0);
    setRound(lvl);
    setHearts(4);
    if (lobbyMatch) {
      reportLobbyLive({ x: 78, y: 272, x2: 1, s: lvl, p: 1, t: 0 }, true);
    }
    setGameState('PLAYING');
    sound.playTap();
  }, [gameId, lobbyMatch, reportLobbyLive, spawnLevelDragons, tournamentMatch?.level]);

  useEffect(() => {
    const kd = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S' || e.key === 'd' || e.key === 'D') keysRef.current.right = true;
      if ((e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') && !e.repeat) {
        e.preventDefault();
        jumpKnight();
      }
      if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        raiseShield();
      }
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        swordSlash();
      }
    };
    const ku = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
    };
    window.addEventListener('keydown', kd);
    window.addEventListener('keyup', ku);
    return () => {
      window.removeEventListener('keydown', kd);
      window.removeEventListener('keyup', ku);
    };
  }, [jumpKnight, raiseShield, swordSlash]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        if (bannerTimerRef.current > 0) bannerTimerRef.current = Math.max(0, bannerTimerRef.current - dt);
        particlesRef.current.update(dt);
        const k = knightRef.current;
        const levelCfg = getDragonLevelConfig(roundRef.current);
        const move = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        if (move !== 0) k.facing = move > 0 ? 1 : -1;
        const maxKnightX = levelCfg.hasMoat ? 200 : W - 44;
        k.x = Math.max(28, Math.min(maxKnightX, k.x + move * 196 * dt));
        if (!k.onGround) {
          k.vy += 940 * dt;
          k.y += k.vy * dt;
          if (k.y >= 272) {
            k.y = 272;
            k.vy = 0;
            k.onGround = true;
          }
        }
        if (k.shieldTimer > 0) k.shieldTimer = Math.max(0, k.shieldTimer - dt);
        if (k.slashTimer > 0) k.slashTimer = Math.max(0, k.slashTimer - dt);
        if (k.invuln > 0) k.invuln = Math.max(0, k.invuln - dt);

        for (const d of dragonsRef.current) {
          if (d.hp <= 0) continue;
          const t = elapsedRef.current + d.phaseOffset;
          if (d.stun > 0) {
            d.stun = Math.max(0, d.stun - dt);
            d.submerged = false;
            const stunTargetY = d.kind === 'sky' ? 236 : 262;
            d.y += (stunTargetY - d.y) * Math.min(1, dt * 6);
          } else {
            d.phaseTimer -= dt;
            if (d.kind === 'hybrid') {
              if (d.phaseTimer <= 0) {
                d.mode = d.mode === 'land' ? 'fly' : 'land';
                d.phaseTimer = d.mode === 'fly' ? 3.2 : 3.5;
                particlesRef.current.burst(d.x, d.y + 18, d.palette.fire, 10, 90);
              }
              const targetY = d.mode === 'fly' ? 148 + Math.sin(t * 4.4) * 14 : 262;
              d.y += (targetY - d.y) * Math.min(1, dt * 4.5);
              d.x = d.xBase + Math.sin(t * (d.mode === 'fly' ? 2.1 : 1.35)) * 34;
              d.submerged = false;
            } else if (d.kind === 'water') {
              if (d.phaseTimer <= 0) {
                if (d.submerged) {
                  d.submerged = false;
                  d.mode = 'land';
                  d.phaseTimer = 3.4;
                  particlesRef.current.burst(d.x, 294, '#38BDF8', 16, 115);
                  sound.playSplash();
                } else {
                  d.submerged = true;
                  d.mode = 'submerged';
                  d.phaseTimer = 1.8;
                  particlesRef.current.burst(d.x, 298, '#0EA5E9', 16, 115);
                  sound.playSplash();
                }
              }
              const targetY = d.submerged ? 332 : 244 + Math.sin(t * 3.8) * 10;
              d.y += (targetY - d.y) * Math.min(1, dt * 5.2);
              d.x = d.xBase + Math.sin(t * (d.submerged ? 2.6 : 1.5)) * 32;
            } else {
              if (d.phaseTimer <= 0) {
                d.mode = d.mode === 'fly' ? 'land' : 'fly';
                d.phaseTimer = d.mode === 'land' ? 2.8 : 3.1;
              }
              const targetY =
                d.mode === 'land'
                  ? 214 + Math.sin(t * 3.5) * 10
                  : 142 + Math.sin(t * 4.4) * 16;
              d.y += (targetY - d.y) * Math.min(1, dt * 4);
              d.x = d.xBase + Math.sin(t * 2.0) * 38;
              d.submerged = false;
            }

            d.atkTimer -= dt;
            if (d.atkTimer <= 0 && !d.submerged) {
              d.atkTimer = Math.max(0.62, d.atkCd / diffRef.current.speedScale);
              const projSpeed = 192 * d.speedScale * diffRef.current.speedScale;
              if (d.heads === 3) {
                // 3-headed Hydra rotates active head and fires dual/tri spreads on higher levels
                d.headCycle = (d.headCycle + 1) % 3;
                const headOffsets = [
                  { dx: -30, dy: -36, aimY: 222 },
                  { dx: -36, dy: -16, aimY: 256 },
                  { dx: -28, dy: 4, aimY: 274 },
                ];
                const burstCount = roundRef.current >= 7 ? 2 : 1;
                for (let b = 0; b < burstCount; b++) {
                  const ho = headOffsets[(d.headCycle + b) % 3];
                  const sx = d.x + ho.dx;
                  const sy = d.y + ho.dy;
                  const ang = Math.atan2(ho.aimY - sy, k.x - sx);
                  fireballsRef.current.push({
                    x: sx,
                    y: sy,
                    vx: Math.cos(ang) * projSpeed,
                    vy: Math.sin(ang) * projSpeed,
                    reflected: false,
                    color: d.palette.fire,
                  });
                }
              } else {
                const aimY = rngRef.current() < 0.42 && roundRef.current >= 2 ? 232 : 272;
                const ang = Math.atan2(aimY - d.y, k.x - (d.x - 24));
                fireballsRef.current.push({
                  x: d.x - 24,
                  y: d.y + 4,
                  vx: Math.cos(ang) * projSpeed,
                  vy: Math.sin(ang) * projSpeed,
                  reflected: false,
                  color: d.palette.fire,
                });
                if (roundRef.current >= 6 && rngRef.current() < 0.35) {
                  const spreadAng = ang - 0.19;
                  fireballsRef.current.push({
                    x: d.x - 24,
                    y: d.y - 4,
                    vx: Math.cos(spreadAng) * projSpeed * 0.92,
                    vy: Math.sin(spreadAng) * projSpeed * 0.92,
                    reflected: false,
                    color: d.palette.fire,
                  });
                }
              }
            }

            // Close-range dragon claw swipe hazard if knight camps right under the dragon
            if (!d.submerged && Math.abs(k.x - d.x) < 34 && Math.abs(k.y - d.y) < 34) {
              k.x = Math.max(28, k.x - 42);
              k.vy = -175;
              k.onGround = false;
              if (k.shieldTimer > 0) {
                sound.playTap();
                particlesRef.current.burst(k.x + 12, k.y, '#38BDF8', 10, 95);
                particlesRef.current.popup(k.x, k.y - 32, 'CLAW BLOCKED!', '#38BDF8');
              } else if (k.invuln <= 0) {
                heartsRef.current -= 1;
                setHearts(heartsRef.current);
                k.invuln = 1.05;
                sound.playError();
                haptics.error();
                particlesRef.current.burst(k.x, k.y, '#EF4444', 14, 110);
                particlesRef.current.popup(k.x, k.y - 32, 'CLAW HIT!', '#EF4444');
                if (heartsRef.current <= 0) finishGame(false);
              }
            }
          }
        }

        const findTargetDragon = (fx: number, fy: number): DragonEntity | null => {
          let best: DragonEntity | null = null;
          let bestDist = Infinity;
          for (const d of dragonsRef.current) {
            if (d.hp <= 0 || d.submerged) continue;
            const dist = Math.hypot(d.x - fx, d.y - fy);
            if (dist < bestDist) {
              bestDist = dist;
              best = d;
            }
          }
          return best;
        };

        const nextF: typeof fireballsRef.current = [];
        for (const f of fireballsRef.current) {
          if (f.reflected) {
            const target = findTargetDragon(f.x, f.y);
            if (target) {
              const ang = Math.atan2(target.y - f.y, target.x - f.x);
              f.vx = Math.cos(ang) * 305;
              f.vy = Math.sin(ang) * 305;
            }
          }
          f.x += f.vx * dt;
          f.y += f.vy * dt;
          if (f.x < -18 || f.x > W + 18 || f.y < -18 || f.y > H + 18) continue;
          if (f.reflected) {
            let hitDragon: DragonEntity | null = null;
            for (const d of dragonsRef.current) {
              if (d.hp <= 0 || d.submerged) continue;
              const rad = d.heads === 3 ? 44 : 36;
              if (Math.hypot(f.x - d.x, f.y - d.y) < rad) {
                hitDragon = d;
                break;
              }
            }
            if (hitDragon) {
              hitDragon.stun = 1.65;
              hitDragon.hp = Math.max(0, hitDragon.hp - 24);
              scoreRef.current += 75;
              setScore(scoreRef.current);
              setDrakeHp(computeTotalHpPct(dragonsRef.current));
              sound.playExplosion();
              haptics.win();
              particlesRef.current.popup(hitDragon.x, hitDragon.y - 36, 'PARRY STUN!', '#38BDF8');
              if (hitDragon.hp <= 0) {
                particlesRef.current.confetti(hitDragon.x, hitDragon.y - 20, 22);
                particlesRef.current.popup(hitDragon.x, hitDragon.y - 20, `${hitDragon.label} SLAIN!`, '#FACC15');
                if (dragonsRef.current.every((d) => d.hp <= 0)) {
                  advanceOrWinLevel();
                }
              }
              continue;
            }
            nextF.push(f);
            continue;
          }
          if (Math.abs(f.x - k.x) < 20 && Math.abs(f.y - k.y) < 26) {
            if (k.shieldTimer > 0) {
              f.reflected = true;
              const target = findTargetDragon(f.x, f.y);
              if (target) {
                const ang = Math.atan2(target.y - f.y, target.x - f.x);
                f.vx = Math.cos(ang) * 305;
                f.vy = Math.sin(ang) * 305;
              } else {
                f.vx = 280;
                f.vy = -40;
              }
              sound.playPowerUp();
              haptics.powerUp();
              particlesRef.current.burst(k.x + 12, k.y - 4, '#38BDF8', 12, 95);
              nextF.push(f);
              continue;
            } else if (k.invuln <= 0) {
              heartsRef.current -= 1;
              setHearts(heartsRef.current);
              k.invuln = 1.0;
              sound.playError();
              haptics.error();
              particlesRef.current.burst(k.x, k.y, '#EF4444', 14, 100);
              if (heartsRef.current <= 0) finishGame(false);
              continue;
            }
          }
          nextF.push(f);
        }
        fireballsRef.current = nextF;
        if (isLobbyRef.current) {
          reportLobbyLive({
            x: Math.round(k.x),
            y: Math.round(k.y),
            x2: k.slashTimer > 0 ? k.facing * 2 : k.facing,
            s: roundRef.current,
            p: k.shieldTimer > 0 ? 2 : 1,
            t: scoreRef.current,
          });
        }
      }

      const c = canvasRef.current;
      const ctx = c ? setupAdventureCanvas(c) : null;
      if (ctx) {
        const levelCfg = getDragonLevelConfig(roundRef.current);
        const primaryKind = dragonsRef.current.find((d) => d.hp > 0)?.kind ?? levelCfg.dragons[0].kind;
        const k = knightRef.current;
        const keepBg = ctx.createLinearGradient(0, 0, 0, 304);
        if (roundRef.current === 10) {
          keepBg.addColorStop(0, '#090418');
          keepBg.addColorStop(1, '#2D0A2E');
        } else if (levelCfg.hasMoat) {
          keepBg.addColorStop(0, '#041423');
          keepBg.addColorStop(1, '#0C324B');
        } else if (primaryKind === 'sky') {
          keepBg.addColorStop(0, '#0B0824');
          keepBg.addColorStop(1, '#22154C');
        } else {
          keepBg.addColorStop(0, '#0F060D');
          keepBg.addColorStop(1, '#260E18');
        }
        ctx.fillStyle = keepBg;
        ctx.fillRect(0, 0, W, H);

        // Gothic stone archways & warm burning wall torches
        ctx.fillStyle = 'rgba(41, 37, 36, 0.52)';
        for (const ax of [52, 170, 288]) {
          ctx.fillRect(ax - 24, 96, 48, 208);
          ctx.beginPath();
          ctx.arc(ax, 96, 24, Math.PI, 0);
          ctx.fill();
        }
        for (const tx of [36, W - 36]) {
          const glow = 0.25 + Math.sin(elapsedRef.current * 10 + tx) * 0.08;
          ctx.fillStyle = levelCfg.hasMoat ? `rgba(34, 211, 238, ${glow})` : `rgba(249, 115, 22, ${glow})`;
          ctx.beginPath();
          ctx.arc(tx, 142, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = levelCfg.hasMoat ? '#67E8F9' : '#FACC15';
          ctx.beginPath();
          ctx.arc(tx, 142, 5, 0, Math.PI * 2);
          ctx.fill();
        }

        // Stone Keep Floor & Animated Castle Moat when level features Sea-Drakes
        if (levelCfg.hasMoat) {
          ctx.fillStyle = '#292524';
          ctx.fillRect(0, 304, 174, 76);
          ctx.fillStyle = '#57534E';
          ctx.fillRect(0, 300, 212, 7);
          ctx.fillStyle = '#0369A1';
          ctx.fillRect(174, 308, W - 174, 72);
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          for (let wx = 174; wx <= W; wx += 8) {
            const wy = 308 + Math.sin(elapsedRef.current * 5 + wx * 0.09) * 3;
            if (wx === 174) ctx.moveTo(wx, wy);
            else ctx.lineTo(wx, wy);
          }
          ctx.stroke();
        } else {
          ctx.fillStyle = '#292524';
          ctx.fillRect(0, 304, W, 76);
          ctx.fillStyle = '#44403C';
          ctx.fillRect(0, 300, W, 6);
        }

        // Articulated Knight Figure
        ctx.save();
        ctx.translate(k.x, k.y);
        ctx.scale(k.facing, 1);
        ctx.globalAlpha = k.invuln > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0 ? 0.45 : 1;

        const stride = k.onGround && (keysRef.current.left || keysRef.current.right) ? Math.sin(elapsedRef.current * 18) * 5 : 0;
        ctx.fillStyle = '#1D4ED8';
        ctx.beginPath();
        ctx.moveTo(-6, -12);
        ctx.lineTo(-18 - Math.sin(elapsedRef.current * 8) * 3, 18);
        ctx.lineTo(-4, 16);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#64748B';
        ctx.fillRect(-7 + stride, 10, 5, 18);
        ctx.fillRect(2 - stride, 10, 5, 18);
        ctx.fillStyle = '#334155';
        ctx.fillRect(-8 + stride, 24, 7, 5);
        ctx.fillRect(1 - stride, 24, 7, 5);

        ctx.fillStyle = '#94A3B8';
        ctx.beginPath();
        ctx.roundRect(-9, -12, 18, 24, 4);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(-9, 3, 18, 4);

        ctx.fillStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.roundRect(-8, -28, 16, 16, 5);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(0, -23, 8, 3.5);
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(-2, -28);
        ctx.quadraticCurveTo(-12, -37, -15, -26);
        ctx.quadraticCurveTo(-8, -28, -2, -28);
        ctx.fill();

        ctx.save();
        ctx.translate(9, 1);
        ctx.fillStyle = k.shieldTimer > 0 ? '#38BDF8' : '#1E40AF';
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, -10);
        ctx.lineTo(6, -10);
        ctx.lineTo(6, 2);
        ctx.lineTo(0.5, 12);
        ctx.lineTo(-5, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.save();
        ctx.translate(4, -6);
        ctx.rotate(k.slashTimer > 0 ? 1.05 - (k.slashTimer / 0.38) * 2.1 : -0.65);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(-2, -2, 4, 6);
        ctx.fillStyle = '#E2E8F0';
        ctx.beginPath();
        ctx.moveTo(-2.5, -2);
        ctx.lineTo(2.5, -2);
        ctx.lineTo(1.5, -26);
        ctx.lineTo(0, -31);
        ctx.lineTo(-1.5, -26);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        if (k.shieldTimer > 0) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(14, -2, 23, -Math.PI / 2, Math.PI / 2);
          ctx.stroke();
        }
        if (k.slashTimer > 0) {
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(14, -8, 40, -0.85, 0.95);
          ctx.stroke();
        }
        ctx.restore();

        // Render All Active Dragons (1-Headed or 3-Headed Hydras; 1 or 2 Simultaneously)
        for (const d of dragonsRef.current) {
          if (d.hp <= 0) continue;
          const palette =
            d.stun > 0
              ? { body: '#64748B', wing: '#475569', belly: '#94A3B8', eye: '#38BDF8', fire: '#94A3B8' }
              : d.palette;

          if (d.submerged) {
            ctx.fillStyle = palette.body;
            for (const fx of [-14, 0, 14]) {
              ctx.beginPath();
              ctx.moveTo(d.x + fx - 5, 310);
              ctx.lineTo(d.x + fx, 294 + Math.sin(elapsedRef.current * 8 + fx + d.id) * 3);
              ctx.lineTo(d.x + fx + 5, 310);
              ctx.closePath();
              ctx.fill();
            }
            ctx.fillStyle = '#BAE6FD';
            ctx.font = 'bold 9px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('DIVING', d.x, 287);
            continue;
          }

          ctx.save();
          ctx.translate(d.x, d.y);
          const wingFlap = Math.sin(elapsedRef.current * (d.mode === 'fly' ? 11 : 6) + d.phaseOffset) * 18;
          const bodyScale = d.heads === 3 ? 1.08 : 0.92;
          ctx.scale(bodyScale, bodyScale);

          // Wing
          ctx.fillStyle = palette.wing;
          ctx.beginPath();
          ctx.moveTo(4, -8);
          ctx.lineTo(44, -46 + wingFlap);
          ctx.lineTo(54, -14 + wingFlap * 0.5);
          ctx.lineTo(24, 6);
          ctx.closePath();
          ctx.fill();

          // Barbed Tail
          ctx.strokeStyle = palette.body;
          ctx.lineWidth = 6.5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(16, 18);
          ctx.quadraticCurveTo(38, 22 + Math.sin(elapsedRef.current * 5 + d.id) * 8, 48, 4);
          ctx.stroke();

          if (d.kind !== 'sky') {
            ctx.fillStyle = palette.wing;
            ctx.fillRect(-10, 22, 8, 16);
            ctx.fillRect(6, 22, 8, 16);
          }

          // Scaled Torso + Belly Plates
          ctx.fillStyle = palette.body;
          ctx.beginPath();
          ctx.ellipse(2, 6, 21, 24, 0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = palette.belly;
          ctx.beginPath();
          ctx.ellipse(-4, 8, 10, 17, 0.15, 0, Math.PI * 2);
          ctx.fill();

          const headTargets =
            d.heads === 3
              ? [
                  { hx: -26, hy: -40 + Math.sin(elapsedRef.current * 5 + 0.5) * 4, nx: -8, ny: -12, idx: 0 },
                  { hx: -34, hy: -18 + Math.sin(elapsedRef.current * 5 + 2.1) * 4, nx: -11, ny: -3, idx: 1 },
                  { hx: -26, hy: 4 + Math.sin(elapsedRef.current * 5 + 3.7) * 4, nx: -9, ny: 7, idx: 2 },
                ]
              : [{ hx: -22, hy: -26, nx: -8, ny: -10, idx: 0 }];

          for (const ht of headTargets) {
            // Undulating serpentine neck
            ctx.strokeStyle = palette.body;
            ctx.lineWidth = d.heads === 3 ? 8 : 10;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(ht.nx, ht.ny);
            ctx.quadraticCurveTo(ht.nx - 14, (ht.ny + ht.hy) * 0.5 - 4, ht.hx + 4, ht.hy);
            ctx.stroke();

            // Horned Head + Jaw + Eye
            const isChargingHead =
              d.stun <= 0 &&
              d.atkTimer < 0.42 &&
              (d.heads === 1 || ht.idx === (d.headCycle + 1) % 3);
            const jawOpen = isChargingHead ? 0.38 : 0.08;

            ctx.save();
            ctx.translate(ht.hx, ht.hy);
            ctx.fillStyle = palette.wing;
            ctx.beginPath();
            ctx.moveTo(4, -5);
            ctx.lineTo(13, -15);
            ctx.lineTo(9, -3);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = palette.body;
            ctx.beginPath();
            ctx.roundRect(-14, -6, 20, 9, 3.5);
            ctx.fill();

            ctx.save();
            ctx.rotate(-jawOpen);
            ctx.fillStyle = palette.body;
            ctx.fillRect(-11, 2.5, 15, 4.5);
            ctx.restore();

            ctx.fillStyle = palette.eye;
            ctx.beginPath();
            ctx.arc(-3, -2.5, 2.3, 0, Math.PI * 2);
            ctx.fill();

            if (isChargingHead) {
              ctx.fillStyle = palette.fire;
              ctx.globalAlpha = 0.65;
              ctx.beginPath();
              ctx.arc(-16, 1, 6 + (0.42 - d.atkTimer) * 14, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalAlpha = 1;
            }
            ctx.restore();
          }

          // Compact per-dragon mini HP bar above each dragon when facing twins
          if (dragonsRef.current.length > 1) {
            const pct = Math.max(0, d.hp / d.maxHp);
            ctx.fillStyle = 'rgba(15,23,42,0.85)';
            ctx.fillRect(-22, -58, 44, 5);
            ctx.fillStyle = d.stun > 0 ? '#38BDF8' : palette.fire;
            ctx.fillRect(-22, -58, 44 * pct, 5);
          }

          ctx.restore();
        }

        for (const f of fireballsRef.current) {
          ctx.fillStyle = f.reflected ? '#38BDF8' : f.color;
          ctx.beginPath();
          ctx.arc(f.x, f.y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(f.x, f.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
        if (isLobbyRef.current && oppLiveRef.current && oppLiveRef.current.p !== 0) {
          const rx = oppLiveRef.current.x;
          const ry = oppLiveRef.current.y;
          const sameLvl = (oppLiveRef.current.s ?? roundRef.current) === roundRef.current;
          drawLobbyRivalMarker(ctx, rx, ry, lobbyRoleRef.current, oppNameRef.current, {
            shape: 'knight',
            alpha: sameLvl ? 0.72 : 0.36,
          });
          if (oppLiveRef.current.p === 2) {
            ctx.save();
            ctx.strokeStyle = '#38BDF8';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(rx + 10, ry - 2, 18, -Math.PI / 2, Math.PI / 2);
            ctx.stroke();
            ctx.restore();
          }
          if (Math.abs(oppLiveRef.current.x2 ?? 1) === 2) {
            ctx.save();
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(rx + 10, ry - 6, 30, -0.85, 0.95);
            ctx.stroke();
            ctx.restore();
          }
        }
        particlesRef.current.draw(ctx);

        // Level Intro Banner
        if (bannerTimerRef.current > 0 && stateRef.current === 'PLAYING') {
          ctx.save();
          ctx.globalAlpha = Math.min(1, bannerTimerRef.current * 1.4);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.beginPath();
          ctx.roundRect(38, 22, W - 76, 42, 10);
          ctx.fill();
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = '#FACC15';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(`LEVEL ${levelCfg.level} / ${MAX_DRAGON_LEVEL}`, W / 2, 39);
          ctx.fillStyle = '#F8FAFC';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(levelCfg.title, W / 2, 55);
          ctx.restore();
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [advanceOrWinLevel, computeTotalHpPct, finishGame, reportLobbyLive]);

  const currentCfg = getDragonLevelConfig(round);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : wonFlag}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-1.5 text-xs font-mono">
          <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 font-bold">
            LV.{round}/{MAX_DRAGON_LEVEL} · {currentCfg.title}
          </span>
          <span className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 font-bold">{drakeHp}%</span>
          <span className="flex items-center gap-0.5">
            {[0, 1, 2, 3].map((i) => (
              <Heart key={i} className={`w-3.5 h-3.5 ${i < hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'}`} />
            ))}
          </span>
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-rose-300 text-center">
          Jump (W), Parry (X) to STUN Dragons & Sword Slash (Z)!
        </div>
        <canvas ref={canvasRef} className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none" />
        <div className="w-full max-w-[340px] grid grid-cols-5 gap-1.5">
          <HoldButton onHoldChange={(v) => { keysRef.current.left = v; }} className="h-12 rounded-xl bg-slate-800 active:bg-sky-600 text-white flex items-center justify-center" aria-label="Move Left"><ArrowLeft className="w-5 h-5" /></HoldButton>
          <HoldButton onHoldChange={(v) => { keysRef.current.right = v; }} className="h-12 rounded-xl bg-slate-800 active:bg-sky-600 text-white flex items-center justify-center" aria-label="Move Right"><ArrowRight className="w-5 h-5" /></HoldButton>
          <button type="button" onPointerDown={(e) => { e.preventDefault(); jumpKnight(); }} className="h-12 rounded-xl bg-emerald-600 active:bg-emerald-500 text-white font-display font-bold text-xs flex items-center justify-center gap-0.5 cursor-pointer touch-none"><ArrowUp className="w-4 h-4" />Jump</button>
          <button type="button" onPointerDown={(e) => { e.preventDefault(); raiseShield(); }} className="h-12 rounded-xl bg-sky-600 active:bg-sky-500 text-white font-display font-bold text-xs flex items-center justify-center gap-0.5 cursor-pointer touch-none"><Shield className="w-4 h-4" />Parry</button>
          <button type="button" onPointerDown={(e) => { e.preventDefault(); swordSlash(); }} className="h-12 rounded-xl bg-rose-600 active:bg-rose-500 text-white font-display font-bold text-xs flex items-center justify-center gap-0.5 cursor-pointer touch-none"><Sword className="w-4 h-4" />Slash</button>
        </div>
      </div>
    </GameLayout>
  );
}
