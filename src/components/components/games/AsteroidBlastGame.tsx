import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Crosshair, Heart, RotateCcw, RotateCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { HoldButton } from '../../utils/multiTouch';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 370;

interface Rock {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  size: 3 | 2 | 1;
}

interface Laser {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

export function AsteroidBlastGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const shipRef = useRef({ x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 1.5 });
  const rocksRef = useRef<Rock[]>([]);
  const lasersRef = useRef<Laser[]>([]);
  const sparksRef = useRef<Spark[]>([]);
  const keysRef = useRef({ left: false, right: false, thrust: false, fire: false });
  const fireCdRef = useRef(0);
  const scoreRef = useRef(0);
  const heartsRef = useRef(3);
  const elapsedRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const spawnRocks = useCallback((count: number) => {
    const list: Rock[] = [];
    for (let i = 0; i < count; i++) {
      const edge = i % 4;
      const x = edge === 0 ? 22 : edge === 1 ? W - 22 : Math.random() * W;
      const y = edge === 2 ? 22 : edge === 3 ? H - 22 : Math.random() * H;
      const ang = Math.random() * Math.PI * 2;
      const spd = (46 + Math.random() * 40) * diffRef.current.speedScale;
      list.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 24, size: 3 });
    }
    rocksRef.current = list;
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = scoreRef.current >= 450;
    sound.playExplosion();
    if (won) {
      sound.playWin();
      sound.playCrowdCheer('win');
    } else {
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'asteroidblast',
      score: scoreRef.current,
      won,
      durationSeconds: elapsedRef.current,
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const fireLaser = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (fireCdRef.current > 0 || lasersRef.current.length >= 5) return;
    fireCdRef.current = 0.16;
    const s = shipRef.current;
    // Shoot strictly straight along nose angle with zero sideways drift
    lasersRef.current.push({
      x: s.x + Math.cos(s.angle) * 15,
      y: s.y + Math.sin(s.angle) * 15,
      vx: Math.cos(s.angle) * 460,
      vy: Math.sin(s.angle) * 460,
      angle: s.angle,
    });
    sound.playShoot();
    haptics.tap();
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

    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, W, H);
    const neb = ctx.createRadialGradient(W * 0.5, H * 0.4, 14, W * 0.5, H * 0.5, 220);
    neb.addColorStop(0, 'rgba(37, 99, 235, 0.22)');
    neb.addColorStop(1, 'rgba(5, 8, 20, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    for (let i = 0; i < 22; i++) {
      const sx = (i * 61 + 17) % W;
      const sy = (i * 89 + 29) % H;
      ctx.fillRect(sx, sy, i % 4 === 0 ? 2 : 1.4, i % 4 === 0 ? 2 : 1.4);
    }

    // Rocks
    for (const r of rocksRef.current) {
      ctx.strokeStyle = r.size === 3 ? '#60A5FA' : r.size === 2 ? '#38BDF8' : '#93C5FD';
      ctx.fillStyle = 'rgba(30, 58, 138, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const rad = r.r * (i % 2 === 0 ? 1 : 0.78);
        const px = r.x + Math.cos(a) * rad;
        const py = r.y + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Straight plasma bolts
    for (const l of lasersRef.current) {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.angle);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.roundRect(-7, -2, 14, 4, 2);
      ctx.fill();
      ctx.restore();
    }

    // Sparks
    for (const sp of sparksRef.current) {
      ctx.globalAlpha = Math.max(0, sp.life / 0.35);
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(sp.x - 1.5, sp.y - 1.5, 3, 3);
    }
    ctx.globalAlpha = 1;

    // Ship
    const s = shipRef.current;
    ctx.save();
    if (s.invuln > 0 && Math.floor(s.invuln * 12) % 2 === 0) ctx.globalAlpha = 0.4;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = '#2563EB';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(15, 0);
    ctx.lineTo(-11, 10);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (keysRef.current.thrust) {
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.moveTo(-8, 4);
      ctx.lineTo(-18, 0);
      ctx.lineTo(-8, -4);
      ctx.fill();
    }
    ctx.restore();
  }, []);

  const startGame = useCallback(() => {
    shipRef.current = { x: W / 2, y: H / 2, vx: 0, vy: 0, angle: -Math.PI / 2, invuln: 1.5 };
    lasersRef.current = [];
    sparksRef.current = [];
    fireCdRef.current = 0;
    scoreRef.current = 0;
    heartsRef.current = 3;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    setScore(0);
    setHearts(3);
    setRewardSummary(null);
    spawnRocks(4);
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, spawnRocks]);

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

      if (fireCdRef.current > 0) fireCdRef.current = Math.max(0, fireCdRef.current - dt);
      if (keysRef.current.fire) fireLaser();

      const s = shipRef.current;
      if (s.invuln > 0) s.invuln = Math.max(0, s.invuln - dt);
      if (keysRef.current.left) s.angle -= 3.9 * dt;
      if (keysRef.current.right) s.angle += 3.9 * dt;
      if (keysRef.current.thrust) {
        s.vx += Math.cos(s.angle) * 230 * dt;
        s.vy += Math.sin(s.angle) * 230 * dt;
      }
      const shipDrag = Math.pow(0.99, dt * 60);
      s.vx *= shipDrag;
      s.vy *= shipDrag;
      s.x = (s.x + s.vx * dt + W) % W;
      s.y = (s.y + s.vy * dt + H) % H;

      for (const r of rocksRef.current) {
        r.x = (r.x + r.vx * dt + W) % W;
        r.y = (r.y + r.vy * dt + H) % H;
      }

      // Lasers travel straight off-screen and despawn (sub-stepped so small rocks never get skipped)
      const nextLasers: Laser[] = [];
      const LASER_STEPS = 2;
      const laserDt = dt / LASER_STEPS;
      for (const l of lasersRef.current) {
        let hitIndex = -1;
        let outOfBounds = false;
        for (let step = 0; step < LASER_STEPS; step++) {
          l.x += l.vx * laserDt;
          l.y += l.vy * laserDt;
          if (l.x < -10 || l.x > W + 10 || l.y < -10 || l.y > H + 10) {
            outOfBounds = true;
            break;
          }
          for (let i = 0; i < rocksRef.current.length; i++) {
            const r = rocksRef.current[i];
            if (Math.hypot(l.x - r.x, l.y - r.y) < r.r + 5) {
              hitIndex = i;
              break;
            }
          }
          if (hitIndex !== -1) break;
        }
        if (outOfBounds) continue;
        if (hitIndex !== -1) {
          const r = rocksRef.current[hitIndex];
          rocksRef.current.splice(hitIndex, 1);
          scoreRef.current += r.size === 3 ? 25 : r.size === 2 ? 40 : 60;
          setScore(scoreRef.current);
          if (r.size === 3) {
            sound.playExplosion();
            haptics.impact();
          } else {
            sound.playBreak();
            haptics.tick();
          }
          for (let k = 0; k < 7; k++) {
            const a = (k / 7) * Math.PI * 2 + Math.random() * 0.4;
            sparksRef.current.push({
              x: r.x,
              y: r.y,
              vx: Math.cos(a) * 80,
              vy: Math.sin(a) * 80,
              life: 0.35,
            });
          }
          if (r.size > 1) {
            const nextSize = (r.size - 1) as 2 | 1;
            const nextR = nextSize === 2 ? 15 : 9;
            for (const dir of [-1, 1]) {
              const ang = Math.atan2(r.vy, r.vx) + dir * 0.65;
              const spd = Math.hypot(r.vx, r.vy) * 1.25;
              rocksRef.current.push({
                x: r.x,
                y: r.y,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd,
                r: nextR,
                size: nextSize,
              });
            }
          }
          continue;
        }
        nextLasers.push(l);
      }
      lasersRef.current = nextLasers;

      sparksRef.current = sparksRef.current.filter((sp) => {
        sp.life -= dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        return sp.life > 0;
      });

      if (s.invuln <= 0) {
        for (const r of rocksRef.current) {
          if (Math.hypot(s.x - r.x, s.y - r.y) < r.r + 9) {
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            sound.playExplosion();
            haptics.error();
            if (heartsRef.current <= 0) {
              finishGame();
              return;
            }
            s.x = W / 2;
            s.y = H / 2;
            s.vx = 0;
            s.vy = 0;
            s.invuln = 1.8;
            break;
          }
        }
      }

      if (rocksRef.current.length === 0) {
        scoreRef.current += 100;
        setScore(scoreRef.current);
        sound.playLevelUp();
        sound.playCrowdCheer('goal');
        spawnRocks(5);
      }

      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, fireLaser, gameState, spawnRocks]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.thrust = true;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        keysRef.current.fire = true;
        fireLaser();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.thrust = false;
      if (e.key === 'z' || e.key === 'Z') keysRef.current.fire = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [fireLaser, togglePause]);

  return (
    <GameLayout
      gameId="asteroidblast"
      gameState={gameState}
      score={score}
      won={score >= 450}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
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
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            className="block w-[306px] h-[333px] sm:w-[340px] sm:h-[370px] rounded-xl touch-none"
          />
        </div>
        <div className="w-full max-w-[340px] grid grid-cols-4 gap-2">
          <HoldButton
            onHoldStart={() => {
              keysRef.current.left = true;
              haptics.move();
            }}
            onHoldEnd={() => {
              keysRef.current.left = false;
            }}
            className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
            aria-label="Rotate left"
          >
            <RotateCcw className="w-5 h-5" />
          </HoldButton>
          <HoldButton
            onHoldStart={() => {
              keysRef.current.right = true;
              haptics.move();
            }}
            onHoldEnd={() => {
              keysRef.current.right = false;
            }}
            className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
            aria-label="Rotate right"
          >
            <RotateCw className="w-5 h-5" />
          </HoldButton>
          <HoldButton
            onHoldStart={() => {
              keysRef.current.thrust = true;
              haptics.tap();
            }}
            onHoldEnd={() => {
              keysRef.current.thrust = false;
            }}
            className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
            aria-label="Thrust"
          >
            <ArrowUp className="w-5 h-5" />
          </HoldButton>
          <HoldButton
            onHoldStart={() => {
              keysRef.current.fire = true;
              fireLaser();
            }}
            onHoldEnd={() => {
              keysRef.current.fire = false;
            }}
            className="min-h-[54px] rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
          >
            <Crosshair className="w-4 h-4" />
            Fire
          </HoldButton>
        </div>
      </div>
    </GameLayout>
  );
}
