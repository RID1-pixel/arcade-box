import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { HoldButton } from '../../utils/multiTouch';
import { ParticleSystem } from '../../utils/particles';
import { createSeededRng } from '../../utils/seededRng';
import { sound } from '../../utils/sound';
import { ControlModeToggle, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 420;
const PLAT_W = 64;
const PLAT_H = 11;

type PlatKind = 'solid' | 'moving' | 'spring' | 'fragile';
type PickupKind = 'shield' | 'jetpack' | 'star';

interface Platform {
  x: number;
  y: number;
  w: number;
  kind: PlatKind;
  vx: number;
  broken?: boolean;
  pickup?: PickupKind;
}

interface Villain {
  x: number;
  y: number;
  vx: number;
  r: number;
  kind: 'drone' | 'storm';
  phase: number;
  dead?: boolean;
}

interface FlyingRock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  rot: number;
  spin: number;
  warnTimer: number;
}

function makePlatformScaled(
  y: number,
  altitude: number,
  speedScale: number,
  aiSmartness: number,
  powerUpRateScale = 1,
  allowPowerUp = true,
  rng: () => number = Math.random
): Platform {
  const roll = rng();
  let kind: PlatKind = 'solid';
  const springCutoff = Math.max(0.08, 0.16 - aiSmartness * 0.06);
  const movingCutoff = springCutoff + 0.14 + aiSmartness * 0.12;
  const fragileCutoff = movingCutoff + 0.08 + aiSmartness * 0.1;

  if (roll < springCutoff) kind = 'spring';
  else if (altitude > 130 && roll < movingCutoff) kind = 'moving';
  else if (altitude > 260 && roll < fragileCutoff) kind = 'fragile';

  let pickup: PickupKind | undefined;
  if (kind === 'solid' && altitude > 70) {
    const pRoll = rng();
    if (allowPowerUp && pRoll < 0.045 * powerUpRateScale) pickup = 'jetpack';
    else if (allowPowerUp && pRoll < 0.1 * powerUpRateScale) pickup = 'shield';
    else if (pRoll < 0.24) pickup = 'star';
  }

  return {
    x: 14 + rng() * (W - PLAT_W - 28),
    y,
    w: PLAT_W,
    kind,
    vx:
      kind === 'moving'
        ? (rng() > 0.5 ? 1 : -1) * (55 + Math.min(85, altitude / 22)) * speedScale
        : 0,
    pickup,
  };
}

export function SkyHopGame() {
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
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppFinishedRef = useRef(Boolean(lobbyMatch?.opponentFinished));
  oppFinishedRef.current = Boolean(lobbyMatch?.opponentFinished);
  const rngRef = useRef<() => number>(Math.random);
  const lastLivePushRef = useRef(0);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [shieldActive, setShieldActive] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerRef = useRef({ x: W / 2 - 20, y: H - 60, vx: 0, vy: -420, tilt: 0, shield: false, jetpack: 0 });
  const aiRef = useRef({ x: W / 2 + 20, y: H - 60, vx: 0, vy: -420, tilt: 0, alive: true });
  const oppJumperRef = useRef({ x: W / 2 + 20, y: H - 50, tilt: 0, alive: true, hasData: false });
  const platsRef = useRef<Platform[]>([]);
  const villainsRef = useRef<Villain[]>([]);
  const rocksRef = useRef<FlyingRock[]>([]);
  const rockCooldownRef = useRef(3.2);
  const particlesRef = useRef(new ParticleSystem());

  const keysRef = useRef({ left: false, right: false });
  const joyXRef = useRef(0);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: Math.round(playerRef.current.x),
          y: Math.round(Math.max(-200, Math.min(600, playerRef.current.y))),
          p: 0,
          t: scoreRef.current,
        },
        true
      );
    }
    const won = scoreRef.current >= 500;
    if (won) {
      sound.playWin();
      sound.playCrowdCheer('win');
    } else {
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'skyhop',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      metrics: {
        nativeScoreLabel: `${scoreRef.current} Alt`,
        nativeScoreValue: scoreRef.current,
      },
    });
    setRewardSummary(summary);
  }, [recordGameSession, reportLobbyLive]);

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

    // Dynamic altitude sky biomes
    const alt = scoreRef.current;
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    if (alt < 320) {
      bg.addColorStop(0, '#0F172A');
      bg.addColorStop(1, '#1E1B4B');
    } else if (alt < 700) {
      bg.addColorStop(0, '#1E1B4B');
      bg.addColorStop(1, '#581C87');
    } else if (alt < 1150) {
      bg.addColorStop(0, '#064E3B');
      bg.addColorStop(1, '#0F172A');
    } else {
      bg.addColorStop(0, '#020617');
      bg.addColorStop(1, '#312E81');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Subtle parallax stars
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 18; i++) {
      const sx = (i * 67 + 23) % W;
      const sy = ((i * 97 + alt * 0.4) % H + H) % H;
      ctx.fillRect(sx, sy, 2, 2);
    }

    // Platforms & Pickups
    for (const p of platsRef.current) {
      if (p.broken) continue;
      ctx.fillStyle =
        p.kind === 'spring'
          ? '#F59E0B'
          : p.kind === 'moving'
            ? '#38BDF8'
            : p.kind === 'fragile'
              ? '#FB7185'
              : '#22C55E';
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.w, PLAT_H, 5);
      ctx.fill();

      if (p.kind === 'spring') {
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(p.x + p.w / 2 - 8, p.y - 4, 16, 4);
      }

      if (p.pickup === 'shield') {
        const px = p.x + p.w / 2;
        const py = p.y - 13;
        ctx.save();
        ctx.translate(px, py);
        ctx.fillStyle = '#22D3EE';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * 9, Math.sin(a) * 9);
          else ctx.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = '#060B18';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('S', 0, 0.5);
        ctx.restore();
      } else if (p.pickup === 'jetpack') {
        const px = p.x + p.w / 2;
        const py = p.y - 14;
        ctx.save();
        ctx.translate(px, py);
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.roundRect(-7, -9, 14, 16, 4);
        ctx.fill();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('J', 0, 0);
        ctx.restore();
      } else if (p.pickup === 'star') {
        const px = p.x + p.w / 2;
        const py = p.y - 13;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate((Date.now() * 0.004) % (Math.PI * 2));
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 8.5 : 4;
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
          else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Villains (Patrol Drones & Storm Zappers)
    for (const v of villainsRef.current) {
      if (v.dead) continue;
      ctx.save();
      ctx.translate(v.x, v.y);
      if (v.kind === 'storm') {
        // Crackling storm zap orb
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(0, 0, v.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#7C2D12';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⚡', 0, 1);
      } else {
        // Winged Villain Drone (can be stomped from above!)
        const flap = Math.sin(v.phase * 10) * 5;
        ctx.fillStyle = '#E11D48';
        ctx.beginPath();
        ctx.moveTo(-v.r, -2);
        ctx.lineTo(-v.r - 10, -8 + flap);
        ctx.lineTo(-v.r - 4, 5);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(v.r, -2);
        ctx.lineTo(v.r + 10, -8 + flap);
        ctx.lineTo(v.r + 4, 5);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#BE123C';
        ctx.beginPath();
        ctx.arc(0, 0, v.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FDA4AF';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Angry visor eyes
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(-7, -4, 5, 4);
        ctx.fillRect(2, -4, 5, 4);
      }
      ctx.restore();
    }

    // Flying Meteor Rocks + Screen-Edge Warnings
    for (const r of rocksRef.current) {
      if (r.warnTimer > 0) {
        const edgeX = r.vx > 0 ? 16 : W - 16;
        const wy = Math.max(24, Math.min(H - 24, r.y));
        ctx.fillStyle = '#EF4444';
        ctx.beginPath();
        ctx.arc(edgeX, wy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', edgeX, wy + 0.5);
        continue;
      }
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.fillStyle = '#78716C';
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2;
        const rad = r.r * (i % 2 === 0 ? 1.05 : 0.78);
        if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Same-map Rival Jumper (Multiplayer Lobby PvP or Tournament AI)
    if (isLobbyRef.current) {
      const opp = oppJumperRef.current;
      if (opp.hasData && opp.alive && opp.y >= -24 && opp.y <= H + 24) {
        const oppIsRed = lobbyRoleRef.current === 'host';
        ctx.save();
        ctx.translate(opp.x, opp.y);
        ctx.rotate(opp.tilt);
        ctx.fillStyle = oppIsRed ? '#F43F5E' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(0, 0, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = oppIsRed ? '#FECDD3' : '#BAE6FD';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(-4, -2, 2.2, 0, Math.PI * 2);
        ctx.arc(4, -2, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = oppIsRed ? '#FECDD3' : '#BAE6FD';
        ctx.fillText(oppIsRed ? 'RIVAL' : 'HOST', opp.x, opp.y - 17);
      }
    } else if (isTourneyRef.current && aiRef.current.alive) {
      const ai = aiRef.current;
      ctx.save();
      ctx.translate(ai.x, ai.y);
      ctx.rotate(ai.tilt);
      ctx.fillStyle = '#A855F7';
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#E9D5FF';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(-4, -2, 2.2, 0, Math.PI * 2);
      ctx.arc(4, -2, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#E9D5FF';
      ctx.fillText('AI', ai.x, ai.y - 17);
    }

    // Player Jumper with Banking Tilt + Rocket Thrusters
    const pl = playerRef.current;
    if (pl.shield) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pl.x, pl.y, 19, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(pl.x, pl.y);
    ctx.rotate(pl.tilt);

    if (pl.jetpack > 0) {
      for (const tx of [-7, 7]) {
        const fl = 13 + Math.random() * 8;
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.moveTo(tx - 4, 10);
        ctx.lineTo(tx + 4, 10);
        ctx.lineTo(tx, 10 + fl);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.moveTo(tx - 2, 10);
        ctx.lineTo(tx + 2, 10);
        ctx.lineTo(tx, 10 + fl * 0.55);
        ctx.closePath();
        ctx.fill();
      }
    } else if (Math.abs(pl.tilt) > 0.08) {
      const side = pl.tilt > 0 ? -1 : 1;
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(side * 10, 2);
      ctx.lineTo(side * (17 + Math.random() * 4), 5);
      ctx.lineTo(side * 9, 8);
      ctx.closePath();
      ctx.fill();
    }

    const myFill = isLobbyRef.current
      ? lobbyRoleRef.current === 'guest'
        ? '#F43F5E'
        : '#38BDF8'
      : '#FACC15';
    const myStroke = isLobbyRef.current
      ? lobbyRoleRef.current === 'guest'
        ? '#FECDD3'
        : '#BAE6FD'
      : '#FEF08A';
    ctx.fillStyle = myFill;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = myStroke;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-4, -2, 2.2, 0, Math.PI * 2);
    ctx.arc(4, -2, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    particlesRef.current.draw(ctx);
  }, []);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:skyhop:${lobbyMatch.matchRound}`)
      : Math.random;
    const rng = rngRef.current;
    const diff = diffRef.current;
    const initialPlats: Platform[] = [{ x: W / 2 - PLAT_W / 2, y: H - 30, w: PLAT_W, kind: 'solid', vx: 0 }];
    for (let y = H - 86; y > -20; y -= 56) {
      initialPlats.push(
        makePlatformScaled(y, 0, diff.speedScale, diff.aiSmartness, diff.powerUpRateScale, true, rng)
      );
    }
    platsRef.current = initialPlats;
    villainsRef.current = [];
    rocksRef.current = [];
    rockCooldownRef.current = 3.2;
    particlesRef.current.clear();

    const sharedMap = isTourneyRef.current || isLobbyRef.current;
    const startOffset = isLobbyRef.current ? (lobbyRoleRef.current === 'guest' ? 18 : -18) : -18;
    playerRef.current = {
      x: sharedMap ? W / 2 + startOffset : W / 2,
      y: H - 50,
      vx: 0,
      vy: -440,
      tilt: 0,
      shield: false,
      jetpack: 0,
    };
    aiRef.current = { x: W / 2 + 18, y: H - 50, vx: 0, vy: -440, tilt: 0, alive: true };
    oppJumperRef.current = {
      x: W / 2 - startOffset,
      y: H - 50,
      tilt: 0,
      alive: true,
      hasData: false,
    };
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    lastLivePushRef.current = 0;
    setScore(0);
    setAiScore(0);
    setShieldActive(false);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    haptics.tap();
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch]);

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

      const dCfg = diffRef.current;
      const pl = playerRef.current;
      const prevPx = pl.x;
      if (keysRef.current.left) pl.vx = -235;
      else if (keysRef.current.right) pl.vx = 235;
      else if (Math.abs(joyXRef.current) > 0.05) pl.vx = joyXRef.current * 245;
      else pl.vx *= Math.pow(0.85, dt * 60);

      pl.x += pl.vx * dt;
      if (pl.x < -12) pl.x = W + 12;
      if (pl.x > W + 12) pl.x = -12;

      const moveRate = Math.abs(pl.x - prevPx) > W * 0.5 ? pl.vx : (pl.x - prevPx) / Math.max(0.008, dt);
      pl.tilt += (Math.max(-0.35, Math.min(0.35, moveRate * 0.0014)) - pl.tilt) * Math.min(1, dt * 15);

      // Move moving platforms + pickup check
      for (const p of platsRef.current) {
        if (p.kind === 'moving') {
          p.x += p.vx * dt;
          if (p.x < 8) {
            p.x = 8;
            p.vx = Math.abs(p.vx);
          } else if (p.x + p.w > W - 8) {
            p.x = W - p.w - 8;
            p.vx = -Math.abs(p.vx);
          }
        }
        if (p.pickup && !p.broken) {
          const px = p.x + p.w / 2;
          const py = p.y - 12;
          if (Math.hypot(pl.x - px, pl.y - py) < 22) {
            if (p.pickup === 'shield') {
              pl.shield = true;
              setShieldActive(true);
              haptics.powerUp();
              sound.playPowerUp();
              particlesRef.current.popup(px, py - 8, 'SHIELD!', '#7DD3FC');
            } else if (p.pickup === 'jetpack') {
              pl.jetpack = 1.9 * dCfg.powerUpDurationScale;
              haptics.powerUp();
              sound.playPowerUp();
              particlesRef.current.popup(px, py - 8, 'JETPACK!', '#FDBA74');
            } else {
              scoreRef.current += 30;
              setScore(scoreRef.current);
              haptics.score();
              sound.playScore();
              particlesRef.current.burst(px, py, '#FACC15', 10, 110, 0);
              particlesRef.current.popup(px, py - 8, '+30', '#FEF08A');
            }
            p.pickup = undefined;
          }
        }
      }

      // Sub-stepped vertical motion & platform landing (prevents high-speed fall tunneling)
      const SUBSTEPS = 2;
      const subDt = dt / SUBSTEPS;
      if (pl.jetpack > 0) {
        pl.jetpack = Math.max(0, pl.jetpack - dt);
        pl.vy = -590;
        if (Math.random() < 0.7) particlesRef.current.trail(pl.x, pl.y + 14, '#F97316', 3.4);
        pl.y += pl.vy * dt;
      } else {
        for (let step = 0; step < SUBSTEPS; step++) {
          pl.vy += 880 * subDt;
          pl.y += pl.vy * subDt;
          if (pl.vy > 0) {
            for (const p of platsRef.current) {
              if (p.broken) continue;
              if (
                pl.y + 13 >= p.y &&
                pl.y + 13 <= p.y + PLAT_H + 8 &&
                pl.x + 8 >= p.x &&
                pl.x - 8 <= p.x + p.w
              ) {
                if (p.kind === 'spring') {
                  pl.vy = -660;
                  haptics.impact();
                  sound.playPowerUp();
                  particlesRef.current.burst(pl.x, p.y, '#FACC15', 8, 120, 120);
                } else {
                  pl.vy = -450;
                  haptics.move();
                  sound.playJump();
                }
                if (p.kind === 'fragile') p.broken = true;
                break;
              }
            }
          }
        }
      }

      // Update Villain Drones & Storm Zappers
      for (const v of villainsRef.current) {
        if (v.dead) continue;
        v.phase += dt;
        v.x += v.vx * dt;
        if (v.x < 22) {
          v.x = 22;
          v.vx = Math.abs(v.vx);
        } else if (v.x > W - 22) {
          v.x = W - 22;
          v.vx = -Math.abs(v.vx);
        }

        const dist = Math.hypot(pl.x - v.x, pl.y - v.y);
        if (dist < v.r + 12) {
          // Stomp drone from above!
          if (v.kind === 'drone' && pl.vy > 0 && pl.y < v.y - 2) {
            v.dead = true;
            pl.vy = -560;
            scoreRef.current += 45;
            setScore(scoreRef.current);
            haptics.impact();
            particlesRef.current.confetti(v.x, v.y, 16);
            particlesRef.current.popup(v.x, v.y - 10, 'STOMP +45', '#FDE047');
            sound.playBreak();
          } else if (pl.jetpack > 0) {
            v.dead = true;
            haptics.impact();
            particlesRef.current.burst(v.x, v.y, '#F97316', 14, 150, 0);
            sound.playBreak();
          } else if (pl.shield) {
            pl.shield = false;
            setShieldActive(false);
            v.dead = true;
            pl.vy = -420;
            haptics.impact();
            particlesRef.current.burst(v.x, v.y, '#38BDF8', 16, 150, 0);
            sound.playBreak();
          } else {
            haptics.error();
            particlesRef.current.burst(pl.x, pl.y, '#EF4444', 18, 160, 0);
            finishGame();
            return;
          }
        }
      }

      // Spawn & Update Flying Meteor Rocks as altitude increases
      const rng = rngRef.current;
      if (scoreRef.current >= 240) {
        rockCooldownRef.current -= dt;
        if (rockCooldownRef.current <= 0) {
          const fromLeft = rng() < 0.5;
          const spd = (115 + Math.min(90, scoreRef.current * 0.08)) * dCfg.speedScale;
          rocksRef.current.push({
            x: fromLeft ? -16 : W + 16,
            y: 45 + rng() * (H * 0.52),
            vx: fromLeft ? spd : -spd,
            vy: 28 + rng() * 48,
            r: 11 + rng() * 4,
            rot: 0,
            spin: (rng() > 0.5 ? 1 : -1) * 4,
            warnTimer: 0.75,
          });
          rockCooldownRef.current = Math.max(1.8, (4.0 - scoreRef.current * 0.0012) / dCfg.spawnScale);
        }
      }

      const nextRocks: FlyingRock[] = [];
      for (const r of rocksRef.current) {
        if (r.warnTimer > 0) {
          r.warnTimer -= dt;
          nextRocks.push(r);
          continue;
        }
        r.x += r.vx * dt;
        r.y += r.vy * dt;
        r.rot += r.spin * dt;
        if (Math.random() < 0.45) particlesRef.current.trail(r.x, r.y, '#F97316', 2.4);

        if (Math.hypot(pl.x - r.x, pl.y - r.y) < r.r + 10) {
          if (pl.jetpack > 0) {
            haptics.impact();
            particlesRef.current.burst(r.x, r.y, '#F97316', 12, 140, 0);
            continue;
          }
          if (pl.shield) {
            pl.shield = false;
            setShieldActive(false);
            pl.vy = -400;
            haptics.impact();
            particlesRef.current.burst(r.x, r.y, '#38BDF8', 14, 140, 0);
            sound.playBreak();
            continue;
          }
          haptics.error();
          particlesRef.current.burst(pl.x, pl.y, '#EF4444', 18, 160, 0);
          finishGame();
          return;
        }
        if (r.x > -30 && r.x < W + 30 && r.y < H + 30) {
          nextRocks.push(r);
        }
      }
      rocksRef.current = nextRocks;

      // Same-map Opponent (Lobby live sync OR Tournament AI)
      const ai = aiRef.current;
      if (isLobbyRef.current) {
        const opp = oppLiveRef.current;
        if (opp) {
          oppJumperRef.current.hasData = true;
          oppJumperRef.current.alive = (opp.p ?? 1) !== 0 && !oppFinishedRef.current;
          const myAlt = scoreRef.current * 2 + (H - 50 - pl.y);
          const oppAlt = (opp.t ?? 0) * 2 + (H - 50 - opp.y);
          const targetScreenY = pl.y + (myAlt - oppAlt);
          oppJumperRef.current.x += (opp.x - oppJumperRef.current.x) * Math.min(1, dt * 16);
          oppJumperRef.current.y += (targetScreenY - oppJumperRef.current.y) * Math.min(1, dt * 16);
          const oppVx = (opp.bx ?? 500) - 500;
          oppJumperRef.current.tilt +=
            (Math.max(-0.32, Math.min(0.32, oppVx * 0.0014)) - oppJumperRef.current.tilt) *
            Math.min(1, dt * 14);
        }
      } else if (isTourneyRef.current && ai.alive) {
        const targetPlat = platsRef.current
          .filter((p) => !p.broken && p.y > ai.y - 25 && p.y < H - 10)
          .sort((a, b) => Math.abs(a.y - (ai.y + 30)) - Math.abs(b.y - (ai.y + 30)))[0];

        let targetX = targetPlat ? targetPlat.x + targetPlat.w / 2 : ai.x;
        const nearVillain = villainsRef.current.find(
          (v) => !v.dead && Math.hypot(v.x - ai.x, v.y - ai.y) < 55
        );
        if (nearVillain && Math.random() < dCfg.aiSmartness) {
          targetX = nearVillain.x < ai.x ? Math.min(W - 24, ai.x + 48) : Math.max(24, ai.x - 48);
        }
        const dx = targetX - ai.x;
        const maxSpeed = 140 + dCfg.aiSmartness * 105;
        ai.vx = Math.max(-maxSpeed, Math.min(maxSpeed, dx * (2.6 + dCfg.aiSmartness * 2)));
        ai.x += ai.vx * dt;
        if (ai.x < -12) ai.x = W + 12;
        if (ai.x > W + 12) ai.x = -12;
        ai.tilt += (Math.max(-0.32, Math.min(0.32, ai.vx * 0.0014)) - ai.tilt) * Math.min(1, dt * 14);

        ai.vy += 880 * dt;
        ai.y += ai.vy * dt;

        if (ai.vy > 0) {
          for (const p of platsRef.current) {
            if (p.broken) continue;
            if (
              ai.y + 13 >= p.y &&
              ai.y + 13 <= p.y + PLAT_H + 10 &&
              ai.x + 8 >= p.x &&
              ai.x - 8 <= p.x + p.w
            ) {
              ai.vy = p.kind === 'spring' ? -660 : -450;
              if (p.kind === 'fragile') p.broken = true;
              break;
            }
          }
        }

        if (ai.vy < 0) {
          aiScoreRef.current += Math.round((-ai.vy * dt) * (0.28 + dCfg.aiSmartness * 0.14));
          setAiScore(aiScoreRef.current);
        }

        if (ai.y - 16 > H) {
          ai.alive = false;
        }
      }

      // Camera scroll up
      if (pl.y < H * 0.42) {
        const shift = H * 0.42 - pl.y;
        pl.y = H * 0.42;
        scoreRef.current += Math.round(shift * 0.5);
        setScore(scoreRef.current);

        for (const p of platsRef.current) p.y += shift;
        for (const v of villainsRef.current) v.y += shift;
        for (const r of rocksRef.current) r.y += shift;
        if (isTourneyRef.current && ai.alive) {
          ai.y += shift;
          if (ai.y < H * 0.2) ai.y = H * 0.2;
        }
      }

      // Replace offscreen bottom platforms & spawn sky villains dynamically
      platsRef.current = platsRef.current.filter((p) => p.y < H + 20);
      villainsRef.current = villainsRef.current.filter((v) => !v.dead && v.y < H + 30);

      while (platsRef.current.length < 9) {
        const highestY = Math.min(...platsRef.current.map((p) => p.y));
        const nextY = highestY - (52 + rng() * 14);
        const activePowerUps = platsRef.current.filter(
          (p) => p.pickup === 'shield' || p.pickup === 'jetpack'
        ).length;
        platsRef.current.push(
          makePlatformScaled(
            nextY,
            scoreRef.current,
            dCfg.speedScale,
            dCfg.aiSmartness,
            dCfg.powerUpRateScale,
            activePowerUps < 2,
            rng
          )
        );

        const maxVillains = scoreRef.current > 650 ? 3 : scoreRef.current > 320 ? 2 : 1;
        const villainChance = scoreRef.current > 140 ? 0.16 + Math.min(0.18, scoreRef.current * 0.00018) : 0;
        if (villainsRef.current.length < maxVillains && rng() < villainChance) {
          const isStorm = scoreRef.current >= 420 && rng() < 0.35;
          villainsRef.current.push({
            x: 34 + rng() * (W - 68),
            y: nextY - 22,
            vx: (rng() > 0.5 ? 1 : -1) * (48 + Math.min(60, scoreRef.current * 0.05)) * dCfg.speedScale,
            r: isStorm ? 12 : 14,
            kind: isStorm ? 'storm' : 'drone',
            phase: rng() * Math.PI * 2,
          });
        }
      }

      if (pl.y - 16 > H) {
        haptics.error();
        finishGame();
        return;
      }

      if (isLobbyRef.current && now - lastLivePushRef.current > 85) {
        lastLivePushRef.current = now;
        reportLobbyLive({
          x: Math.round(pl.x),
          y: Math.round(Math.max(-200, Math.min(600, pl.y))),
          bx: Math.round(Math.max(-450, Math.min(1500, pl.vx + 500))),
          p: 1,
          t: scoreRef.current,
        });
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, reportLobbyLive]);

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
    playerRef.current.x = Math.max(14, Math.min(W - 14, rx));
  };

  return (
    <GameLayout
      gameId="skyhop"
      gameState={gameState}
      score={score}
      gameScoreLabel={`${score} Alt`}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      won={score >= 500}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="text-center">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Shield</p>
          <p className={`font-mono text-xs font-bold ${shieldActive ? 'text-sky-400' : 'text-slate-400'}`}>
            {shieldActive ? 'ON' : 'OFF'}
          </p>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={handleDrag}
            onPointerMove={handleDrag}
            className="block w-[306px] h-[378px] sm:w-[340px] sm:h-[420px] rounded-xl touch-none"
          />
        </div>

        {settings.controlMode === 'joystick' ? (
          <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
            <VirtualJoystick
              axis="horizontal"
              size={120}
              label="Steer Jumper"
              onChange={(v) => {
                joyXRef.current = v.x;
              }}
            />
            <ControlModeToggle compact />
          </div>
        ) : (
          <div className="w-full max-w-[340px] flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Controls
              </span>
              <ControlModeToggle compact />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <HoldButton
                onHoldStart={() => {
                  haptics.move();
                  keysRef.current.left = true;
                }}
                onHoldEnd={() => {
                  keysRef.current.left = false;
                }}
                className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-amber-500 active:text-slate-950 flex items-center justify-center cursor-pointer"
                aria-label="Steer left"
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
                className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-amber-500 active:text-slate-950 flex items-center justify-center cursor-pointer"
                aria-label="Steer right"
              >
                <ArrowRight className="w-6 h-6" />
              </HoldButton>
            </div>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
