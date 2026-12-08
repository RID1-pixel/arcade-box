import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { ParticleSystem } from '../../utils/particles';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';
import { createSeededRng } from '../../utils/seededRng';

const W = 340;
const H = 410;
const RING_COLORS = ['#38BDF8', '#F43F5E', '#FACC15', '#A855F7'];

interface ColorRing {
  y: number;
  r: number;
  angle: number;
  speed: number;
  scored: boolean;
  starCollected: boolean;
  aiStarCollected?: boolean;
}

export function ColorGateGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffRef = useRef(
    getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty)
  );
  diffRef.current = getDifficultyConfig(
    lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty
  );
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const rngRef = useRef<() => number>(Math.random);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const ballRef = useRef({ y: H - 90, vy: 0, colorIdx: 0 });
  const aiBallRef = useRef({ y: H - 90, vy: -180, colorIdx: 0, alive: true, score: 0, cooldown: 0 });
  const ringsRef = useRef<ColorRing[]>([]);
  const particlesRef = useRef(new ParticleSystem());
  const cameraShiftRef = useRef(0);

  const scoreRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const spawnRing = useCallback((yPos: number, idx: number): ColorRing => {
    return {
      y: yPos,
      r: 56,
      angle: rngRef.current() * Math.PI * 2,
      speed: (idx % 2 === 0 ? 1 : -1) * (1.55 + Math.min(1.4, idx * 0.08)) * diffRef.current.speedScale,
      scored: false,
      starCollected: false,
    };
  }, []);

  const jump = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    ballRef.current.vy = -280;
    particlesRef.current.burst(W / 2, ballRef.current.y + 10, RING_COLORS[ballRef.current.colorIdx], 6, 80, 90);
    haptics.tap();
    sound.playJump();
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: ballRef.current.colorIdx,
          y: Math.round(ballRef.current.y - cameraShiftRef.current),
          p: 0,
          t: scoreRef.current,
        },
        true
      );
    }
    const won = scoreRef.current >= 10;
    if (won) {
      haptics.win();
      sound.playWin();
      sound.playCrowdCheer('win');
    } else {
      haptics.error();
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'colorring',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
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

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070514');
    bg.addColorStop(1, '#120C2E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const nebula = ctx.createRadialGradient(W / 2, H * 0.42, 16, W / 2, H * 0.42, W * 0.72);
    nebula.addColorStop(0, 'rgba(168, 85, 247, 0.16)');
    nebula.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 16; i++) {
      ctx.fillRect((i * 73 + 17) % W, (i * 107 + 29) % H, 1.8, 1.8);
    }

    // Rings & Center Stars
    for (const ring of ringsRef.current) {
      for (let i = 0; i < 4; i++) {
        const start = ring.angle + (i * Math.PI) / 2;
        const end = start + Math.PI / 2;
        ctx.strokeStyle = RING_COLORS[i];
        ctx.lineWidth = 11;
        ctx.beginPath();
        ctx.arc(W / 2, ring.y, ring.r, start + 0.04, end - 0.04);
        ctx.stroke();
      }

      if (!ring.starCollected) {
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(W / 2, ring.y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }

    // Same-map Lobby Rival Orb (Blue Host vs Red Guest)
    const oppLive = oppLiveRef.current;
    if (isLobbyRef.current && oppLive && oppLive.p !== 0) {
      const oppX = W / 2 + 24;
      const oppScreenY = Math.max(16, Math.min(H - 16, oppLive.y + cameraShiftRef.current));
      const oppStroke = lobbyRoleRef.current === 'guest' ? '#38BDF8' : '#FB7185';
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = RING_COLORS[(oppLive.x ?? 0) % 4];
      ctx.beginPath();
      ctx.arc(oppX, oppScreenY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = oppStroke;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.fillStyle = oppStroke;
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(oppNameRef.current.slice(0, 6).toUpperCase(), oppX, oppScreenY - 14);
      ctx.restore();
    }

    // Same-map AI Rival Orb (Tournament only)
    if (isTourneyRef.current && !isLobbyRef.current && aiBallRef.current.alive) {
      const ab = aiBallRef.current;
      const aiX = W / 2 + 26;
      ctx.save();
      ctx.fillStyle = RING_COLORS[ab.colorIdx];
      ctx.beginPath();
      ctx.arc(aiX, ab.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#C084FC';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#E9D5FF';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('AI', aiX, ab.y - 14);
      ctx.restore();
    }

    // Player Orb
    const b = ballRef.current;
    const col = RING_COLORS[b.colorIdx];
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(W / 2, b.y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = isLobbyRef.current
      ? lobbyRoleRef.current === 'guest'
        ? '#FB7185'
        : '#38BDF8'
      : '#FFFFFF';
    ctx.lineWidth = isLobbyRef.current ? 2.6 : 2;
    ctx.stroke();

    particlesRef.current.draw(ctx);
  }, []);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:colorring:${lobbyMatch.matchRound}`)
      : Math.random;
    ballRef.current = { y: H - 90, vy: -180, colorIdx: 0 };
    aiBallRef.current = { y: H - 90, vy: -180, colorIdx: 0, alive: true, score: 0, cooldown: 0 };
    ringsRef.current = [spawnRing(225, 0), spawnRing(35, 1), spawnRing(-155, 2)];
    particlesRef.current.clear();
    cameraShiftRef.current = 0;
    scoreRef.current = 0;
    setScore(0);
    setAiScore(0);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    if (lobbyMatch) {
      reportLobbyLive({ x: 0, y: H - 90, p: 1, t: 0 }, true);
    }
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive, spawnRing]);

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

      const b = ballRef.current;
      const SUBSTEPS = 2;
      const subDt = dt / SUBSTEPS;

      for (let step = 0; step < SUBSTEPS; step++) {
        b.vy += 760 * subDt;
        b.y += b.vy * subDt;

        if (b.y > H - 12) {
          finishGame();
          return;
        }

        // Scroll world downward when ball climbs above center
        if (b.y < H * 0.48) {
          const shift = H * 0.48 - b.y;
          cameraShiftRef.current += shift;
          b.y = H * 0.48;
          aiBallRef.current.y += shift;
          for (const ring of ringsRef.current) {
            ring.y += shift;
          }
        }

        for (const ring of ringsRef.current) {
          ring.angle += ring.speed * subDt;

          // Collect star inside ring
          if (!ring.starCollected && Math.abs(b.y - ring.y) < 16) {
            ring.starCollected = true;
            scoreRef.current += 1;
            setScore(scoreRef.current);
            // Switch to a new colour
            b.colorIdx = (b.colorIdx + 1 + Math.floor(rngRef.current() * 2)) % 4;
            particlesRef.current.burst(W / 2, ring.y, RING_COLORS[b.colorIdx], 12, 130, 0);
            particlesRef.current.popup(W / 2, ring.y - 16, '+1', '#FFFFFF');
            haptics.score();
            sound.playScore();
            if (isLobbyRef.current) {
              reportLobbyLive(
                {
                  x: b.colorIdx,
                  y: Math.round(b.y - cameraShiftRef.current),
                  p: 1,
                  t: scoreRef.current,
                },
                true
              );
            }
          }

          // Check crossing bottom or top arc of the ring
          const distY = b.y - ring.y;
          const absDist = Math.abs(distY);
          if (absDist >= ring.r - 11 && absDist <= ring.r + 11) {
            const contactAngle = distY > 0 ? Math.PI / 2 : -Math.PI / 2;
            const rel = ((contactAngle - ring.angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
            const segIdx = Math.floor(rel / (Math.PI / 2)) % 4;
            if (segIdx !== b.colorIdx) {
              particlesRef.current.burst(W / 2, b.y, '#EF4444', 18, 160, 0);
              finishGame();
              return;
            }
          }
        }
      }

      if (isLobbyRef.current) {
        reportLobbyLive({
          x: b.colorIdx,
          y: Math.round(b.y - cameraShiftRef.current),
          p: 1,
          t: scoreRef.current,
        });
      }

      // Same-map AI Orb physics & ring navigation (Tournament only)
      const ab = aiBallRef.current;
      if (isTourneyRef.current && !isLobbyRef.current && ab.alive) {
        ab.cooldown = Math.max(0, ab.cooldown - dt);
        ab.vy += 760 * dt;
        ab.y += ab.vy * dt;

        if (ab.y > H - 22) {
          ab.y = H - 22;
          ab.vy = -265;
        }

        // Smart jump timing: keep pace with rings and wait if wrong color arc is directly overhead
        let blockingArc = false;
        let nearestAbove: ColorRing | null = null;
        for (const ring of ringsRef.current) {
          if (ring.y < ab.y && (!nearestAbove || ring.y > nearestAbove.y)) {
            nearestAbove = ring;
          }
          if (!ring.aiStarCollected && Math.abs(ab.y - ring.y) < 18) {
            ring.aiStarCollected = true;
            ab.score += 1;
            setAiScore(ab.score);
            ab.colorIdx = (ab.colorIdx + 1) % 4;
          }
          const distY = ab.y - ring.y;
          const absDist = Math.abs(distY);
          if (absDist >= ring.r - 9 && absDist <= ring.r + 9) {
            const contactAngle = distY > 0 ? Math.PI / 2 : -Math.PI / 2;
            const rel = ((contactAngle - ring.angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
            const segIdx = Math.floor(rel / (Math.PI / 2)) % 4;
            if (segIdx !== ab.colorIdx && Math.random() < 0.045 * (1 - diffRef.current.aiSmartness * 0.65)) {
              ab.alive = false;
              particlesRef.current.burst(W / 2 + 26, ab.y, '#A855F7', 12, 120, 0);
            }
          }
        }

        if (nearestAbove) {
          const arcDist = ab.y - (nearestAbove.y + nearestAbove.r);
          if (arcDist > 6 && arcDist < 34) {
            const rel = ((Math.PI / 2 - nearestAbove.angle) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
            const segIdx = Math.floor(rel / (Math.PI / 2)) % 4;
            if (segIdx !== ab.colorIdx && Math.random() < diffRef.current.aiSmartness) {
              blockingArc = true;
            }
          }
        }

        if (ab.cooldown <= 0 && ab.vy > -25 && ((!blockingArc && ab.y > H * 0.44) || ab.y > H - 90)) {
          ab.vy = -275;
          ab.cooldown = 0.24 - diffRef.current.aiSmartness * 0.06;
        }
      }

      ringsRef.current = ringsRef.current.filter((r) => r.y < H + 90);
      const topRing = ringsRef.current.reduce((min, r) => (r.y < min.y ? r : min), ringsRef.current[0]);
      if (!topRing || topRing.y > 40) {
        ringsRef.current.push(spawnRing((topRing ? topRing.y : 40) - 190, scoreRef.current + 3));
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, reportLobbyLive, spawnRing]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current === 'PLAYING' && (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W')) {
        e.preventDefault();
        jump();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [jump, togglePause]);

  return (
    <GameLayout
      gameId="colorring"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : score >= 10}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="text-center">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rings</p>
          <p className="font-mono text-base font-bold tabular-nums">{score}</p>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              jump();
            }}
            className="block w-[306px] h-[369px] sm:w-[340px] sm:h-[410px] rounded-xl touch-none cursor-pointer"
          />
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            jump();
          }}
          className="w-full max-w-[340px] min-h-[54px] rounded-2xl bg-purple-600 hover:bg-purple-500 active:scale-[0.98] text-white font-display font-extrabold text-base flex items-center justify-center gap-2 shadow-lg shadow-purple-600/25 cursor-pointer touch-none select-none"
        >
          <ArrowUp className="w-5 h-5" />
          Bounce
        </button>
      </div>
    </GameLayout>
  );
}
