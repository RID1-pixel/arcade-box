import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Heart } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { ParticleSystem } from '../../utils/particles';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 390;
const AI_W = 140;
const AI_H = 260;
const ROUND_SECONDS = 45;

interface FlyingItem {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  kind: 'watermelon' | 'orange' | 'lemon' | 'berry' | 'bomb';
  color: string;
  sliced: boolean;
}

interface SlashLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  color?: string;
}

const FRUITS: { kind: FlyingItem['kind']; color: string; r: number }[] = [
  { kind: 'watermelon', color: '#EF4444', r: 22 },
  { kind: 'orange', color: '#F97316', r: 19 },
  { kind: 'lemon', color: '#FACC15', r: 17 },
  { kind: 'berry', color: '#EC4899', r: 18 },
];

export function FruitSliceGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const aiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffRef = useRef(getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty));
  diffRef.current = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const itemsRef = useRef<FlyingItem[]>([]);
  const slashesRef = useRef<SlashLine[]>([]);
  const particlesRef = useRef(new ParticleSystem());
  const prevPointerRef = useRef<{ x: number; y: number } | null>(null);
  const swishCdRef = useRef(0);

  // Separate AI board state for Tournament Mode so AI never steals player fruits
  const aiItemsRef = useRef<FlyingItem[]>([]);
  const aiSlashesRef = useRef<SlashLine[]>([]);
  const aiParticlesRef = useRef(new ParticleSystem());
  const aiBladeRef = useRef({ x: AI_W * 0.5, y: AI_H * 0.5, cooldown: 0.45 });

  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const heartsRef = useRef(3);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      if (won) {
        sound.playWin();
        sound.playCrowdCheer('win');
      } else {
        sound.playGameOver();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'fruitdash',
        score: scoreRef.current,
        won,
        durationSeconds: ROUND_SECONDS - timeLeftRef.current,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const applySlashSegment = useCallback(
    (x1: number, y1: number, x2: number, y2: number) => {
      slashesRef.current.push({ x1, y1, x2, y2, life: 0.18 });

      let combo = 0;
      for (const item of itemsRef.current) {
        if (item.sliced) continue;
        const dx = x2 - x1;
        const dy = y2 - y1;
        const lenSq = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((item.x - x1) * dx + (item.y - y1) * dy) / lenSq));
        const cx = x1 + t * dx;
        const cy = y1 + t * dy;
        if (Math.hypot(item.x - cx, item.y - cy) <= item.r + 12) {
          item.sliced = true;
          if (item.kind === 'bomb') {
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            particlesRef.current.burst(item.x, item.y, '#EF4444', 20, 180, 140);
            particlesRef.current.popup(item.x, item.y, 'BOOM!', '#FCA5A5');
            sound.playExplosion();
            haptics.error();
            if (heartsRef.current <= 0) {
              finishGame(false);
              return;
            }
          } else {
            combo += 1;
            const pts = 15 + (combo > 1 ? 10 : 0);
            scoreRef.current += pts;
            setScore(scoreRef.current);
            particlesRef.current.burst(item.x, item.y, item.color, 14, 150, 220);
            particlesRef.current.popup(item.x, item.y - 8, `+${pts}`, '#FDE047');
            sound.playBreak();
            if (combo > 1) haptics.score();
            else haptics.tap();
          }
        }
      }
      itemsRef.current = itemsRef.current.filter((it) => !it.sliced);
    },
    [finishGame]
  );

  const slashLane = useCallback(
    (laneIdx: number) => {
      if (stateRef.current !== 'PLAYING') return;
      sound.playSwish();
      haptics.move();
      const lx = 58 + laneIdx * 112;
      applySlashSegment(lx - 42, H - 65, lx + 42, 75);
    },
    [applySlashSegment]
  );

  const drawFruit = (ctx: CanvasRenderingContext2D, item: FlyingItem) => {
    if (item.kind === 'bomb') {
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#FACC15';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('✕', item.x, item.y);
    } else {
      ctx.fillStyle = item.color;
      ctx.beginPath();
      ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.beginPath();
      ctx.arc(item.x - item.r * 0.3, item.y - item.r * 0.3, item.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = window.devicePixelRatio || 1;
        if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
          canvas.width = W * dpr;
          canvas.height = H * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#1D1028');
        bg.addColorStop(1, '#0F172A');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);

        ctx.strokeStyle = 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(W / 3, 0);
        ctx.lineTo(W / 3, H);
        ctx.moveTo((W * 2) / 3, 0);
        ctx.lineTo((W * 2) / 3, H);
        ctx.stroke();

        for (const item of itemsRef.current) {
          drawFruit(ctx, item);
        }

        for (const s of slashesRef.current) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, s.life / 0.18);
          ctx.strokeStyle = s.color ?? '#FFFFFF';
          ctx.lineWidth = 4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(s.x1, s.y1);
          ctx.lineTo(s.x2, s.y2);
          ctx.stroke();
          ctx.restore();
        }

        particlesRef.current.draw(ctx);
      }
    }

    // Separate AI Screen Canvas in Tournament Mode
    if (isTourneyRef.current && aiCanvasRef.current) {
      const aiCanvas = aiCanvasRef.current;
      const actx = aiCanvas.getContext('2d');
      if (actx) {
        const dpr = window.devicePixelRatio || 1;
        if (aiCanvas.width !== AI_W * dpr || aiCanvas.height !== AI_H * dpr) {
          aiCanvas.width = AI_W * dpr;
          aiCanvas.height = AI_H * dpr;
        }
        actx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const abg = actx.createLinearGradient(0, 0, 0, AI_H);
        abg.addColorStop(0, '#1E1035');
        abg.addColorStop(1, '#090D1A');
        actx.fillStyle = abg;
        actx.fillRect(0, 0, AI_W, AI_H);

        for (const item of aiItemsRef.current) {
          drawFruit(actx, item);
        }

        for (const s of aiSlashesRef.current) {
          actx.save();
          actx.globalAlpha = Math.max(0, s.life / 0.18);
          actx.strokeStyle = s.color ?? '#C084FC';
          actx.lineWidth = 3;
          actx.lineCap = 'round';
          actx.beginPath();
          actx.moveTo(s.x1, s.y1);
          actx.lineTo(s.x2, s.y2);
          actx.stroke();
          actx.restore();
        }

        const ab = aiBladeRef.current;
        actx.save();
        actx.fillStyle = '#A855F7';
        actx.beginPath();
        actx.arc(ab.x, ab.y, 5.5, 0, Math.PI * 2);
        actx.fill();
        actx.strokeStyle = '#F3E8FF';
        actx.lineWidth = 1.8;
        actx.stroke();
        actx.restore();

        aiParticlesRef.current.draw(actx);
      }
    }
  }, []);

  const startGame = useCallback(() => {
    itemsRef.current = [];
    slashesRef.current = [];
    aiItemsRef.current = [];
    aiSlashesRef.current = [];
    aiBladeRef.current = { x: AI_W * 0.5, y: AI_H * 0.5, cooldown: 0.45 };
    particlesRef.current.clear();
    aiParticlesRef.current.clear();
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    heartsRef.current = 3;
    timeLeftRef.current = ROUND_SECONDS;
    setScore(0);
    setAiScore(0);
    setHearts(3);
    setTimeLeft(ROUND_SECONDS);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const t = window.setInterval(() => {
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) finishGame(scoreRef.current >= 150);
    }, 1000);
    return () => window.clearInterval(t);
  }, [finishGame, gameState]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();
    let spawnTimer = 0.5;
    let aiSpawnTimer = 0.55;

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const diff = diffRef.current;

      // Player board spawner & physics
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = 0.95 / diff.spawnScale;
        const count = 1 + (Math.random() < 0.35 + diff.aiSmartness * 0.3 ? 1 : 0);
        const bombChance = 0.11 + diff.aiSmartness * 0.14;
        for (let i = 0; i < count; i++) {
          const isBomb = Math.random() < bombChance;
          const f = FRUITS[Math.floor(Math.random() * FRUITS.length)];
          const x = 48 + Math.random() * (W - 96);
          itemsRef.current.push({
            x,
            y: H + 20,
            vx:
              (W / 2 - x) *
              (0.25 + Math.random() * 0.35) *
              Math.max(0.85, Math.min(1.2, diff.speedScale)),
            vy: -(410 + Math.random() * 90),
            r: isBomb ? 19 : f.r,
            kind: isBomb ? 'bomb' : f.kind,
            color: isBomb ? '#1E293B' : f.color,
            sliced: false,
          });
        }
      }

      const nextItems: FlyingItem[] = [];
      for (const it of itemsRef.current) {
        it.vy += 450 * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        if (it.y <= H + 45) nextItems.push(it);
      }
      itemsRef.current = nextItems;

      slashesRef.current = slashesRef.current
        .map((s) => ({ ...s, life: s.life - dt }))
        .filter((s) => s.life > 0);
      particlesRef.current.update(dt);

      // Independent AI Screen Simulation (Tournament Mode — does not touch player fruits)
      if (isTourneyRef.current) {
        aiSpawnTimer -= dt;
        if (aiSpawnTimer <= 0) {
          aiSpawnTimer = 0.92 / diff.spawnScale;
          const count = 1 + (Math.random() < 0.35 + diff.aiSmartness * 0.25 ? 1 : 0);
          const bombChance = 0.12 + diff.aiSmartness * 0.1;
          for (let i = 0; i < count; i++) {
            const isBomb = Math.random() < bombChance;
            const f = FRUITS[Math.floor(Math.random() * FRUITS.length)];
            const x = 22 + Math.random() * (AI_W - 44);
            aiItemsRef.current.push({
              x,
              y: AI_H + 14,
              vx: (AI_W / 2 - x) * (0.25 + Math.random() * 0.35),
              vy: -(305 + Math.random() * 55),
              r: isBomb ? 11 : Math.round(f.r * 0.58),
              kind: isBomb ? 'bomb' : f.kind,
              color: isBomb ? '#1E293B' : f.color,
              sliced: false,
            });
          }
        }

        const nextAiItems: FlyingItem[] = [];
        for (const it of aiItemsRef.current) {
          it.vy += 380 * dt;
          it.x += it.vx * dt;
          it.y += it.vy * dt;
          if (it.y <= AI_H + 28) nextAiItems.push(it);
        }
        aiItemsRef.current = nextAiItems;

        const ab = aiBladeRef.current;
        const smart = diff.aiSmartness;
        const fruits = aiItemsRef.current.filter(
          (it) => !it.sliced && it.kind !== 'bomb' && it.y < AI_H - 18
        );
        if (fruits.length > 0) {
          const target = fruits[0];
          const lerpSpd = 140 + smart * 190;
          const dx = target.x - ab.x;
          const dy = target.y - ab.y;
          const dist = Math.hypot(dx, dy) || 1;
          ab.x += (dx / dist) * Math.min(dist, lerpSpd * dt);
          ab.y += (dy / dist) * Math.min(dist, lerpSpd * dt);
        }

        ab.cooldown -= dt;
        if (ab.cooldown <= 0 && fruits.length > 0) {
          const near = fruits.find((it) => Math.hypot(it.x - ab.x, it.y - ab.y) < 24);
          if (near) {
            near.sliced = true;
            aiSlashesRef.current.push({
              x1: near.x - 16,
              y1: near.y + 12,
              x2: near.x + 16,
              y2: near.y - 12,
              life: 0.18,
              color: '#C084FC',
            });
            aiScoreRef.current += 15;
            setAiScore(aiScoreRef.current);
            aiParticlesRef.current.burst(near.x, near.y, near.color, 8, 90, 140);
            aiParticlesRef.current.popup(near.x, near.y - 6, '+15', '#E9D5FF');
            aiItemsRef.current = aiItemsRef.current.filter((it) => !it.sliced);
            ab.cooldown = 0.72 - smart * 0.34;
          }
        }

        aiSlashesRef.current = aiSlashesRef.current
          .map((s) => ({ ...s, life: s.life - dt }))
          .filter((s) => s.life > 0);
        aiParticlesRef.current.update(dt);
      }

      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, gameState]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === '1' || e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        slashLane(0);
      } else if (e.key === '2' || e.key === 'ArrowUp' || e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        slashLane(1);
      } else if (e.key === '3' || e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        slashLane(2);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slashLane, togglePause]);

  const toCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  return (
    <GameLayout
      gameId="fruitdash"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={score >= 150}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-0.5">
            {[1, 2, 3].map((n) => (
              <Heart
                key={n}
                className={`w-4 h-4 ${
                  n <= hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-300 dark:text-slate-700'
                }`}
              />
            ))}
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p className="font-mono text-base font-bold tabular-nums">{timeLeft}s</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div
          className={`flex items-start justify-center gap-2.5 ${
            tournamentMatch ? 'w-full max-w-[360px]' : ''
          }`}
        >
          {/* Player Board */}
          <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl shrink-0">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                if (stateRef.current !== 'PLAYING') return;
                prevPointerRef.current = toCanvasCoords(e);
              }}
              onPointerMove={(e) => {
                if (stateRef.current !== 'PLAYING') return;
                if (e.pointerType === 'mouse' && e.buttons === 0) return;
                const cur = toCanvasCoords(e);
                if (prevPointerRef.current) {
                  const dist = Math.hypot(
                    cur.x - prevPointerRef.current.x,
                    cur.y - prevPointerRef.current.y
                  );
                  const nowMs = performance.now();
                  if (dist > 16 && nowMs - swishCdRef.current > 110) {
                    sound.playSwish();
                    swishCdRef.current = nowMs;
                  }
                  applySlashSegment(
                    prevPointerRef.current.x,
                    prevPointerRef.current.y,
                    cur.x,
                    cur.y
                  );
                }
                prevPointerRef.current = cur;
              }}
              onPointerUp={() => {
                prevPointerRef.current = null;
              }}
              onPointerCancel={() => {
                prevPointerRef.current = null;
              }}
              className={`block rounded-xl touch-none cursor-crosshair ${
                tournamentMatch
                  ? 'w-[218px] h-[340px] sm:w-[238px] sm:h-[372px]'
                  : 'w-[306px] h-[351px] sm:w-[340px] sm:h-[390px]'
              }`}
            />
          </div>

          {/* Separate AI Mini Screen (Tournament Mode) */}
          {tournamentMatch && (
            <div className="flex flex-col items-center gap-1.5 shrink-0">
              <div className="rounded-2xl p-1 bg-slate-900 border border-purple-500/40 shadow-lg">
                <div className="flex items-center justify-between px-1.5 py-1 text-[10px] font-bold text-purple-300">
                  <span className="flex items-center gap-1 truncate max-w-[60px]">
                    <Bot className="w-3 h-3 text-purple-400 shrink-0" />
                    {tournamentMatch.aiName}
                  </span>
                  <span className="font-mono text-white tabular-nums">{aiScore}</span>
                </div>
                <canvas
                  ref={aiCanvasRef}
                  className="block w-[104px] h-[200px] sm:w-[114px] sm:h-[220px] rounded-xl"
                />
              </div>
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                Rival Screen
              </span>
            </div>
          )}
        </div>

        <div className="w-full max-w-[340px] grid grid-cols-3 gap-2 touch-none">
          {['Left Lane', 'Mid Lane', 'Right Lane'].map((label, idx) => (
            <button
              key={label}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                slashLane(idx);
              }}
              className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-pink-600 active:text-white font-display font-bold text-xs cursor-pointer touch-none select-none"
            >
              Slash {idx + 1}
            </button>
          ))}
        </div>
      </div>
    </GameLayout>
  );
}
