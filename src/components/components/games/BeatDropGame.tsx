import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 320;
const H = 370;
const HIT_Y = H - 48;
const SPAWN_Y = -18;
const LANE_W = W / 4;
const LANE_COLORS = ['#38BDF8', '#2563EB', '#A855F7', '#10B981'];
const LANE_KEYS = ['A', 'S', 'Z', 'X'];
const ROUND_SEC = 45;
const PENTATONIC = [392.0, 440.0, 523.25, 659.25];

interface Note {
  id: number;
  lane: number;
  targetTime: number;
  hit?: boolean;
  missed?: boolean;
}

interface HitPopup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

interface HitRing {
  lane: number;
  color: string;
  life: number;
}

export function BeatDropGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeDiff = tournamentMatch?.difficulty ?? settings.difficulty;
  const diffKeyRef = useRef(activeDiff);
  diffKeyRef.current = activeDiff;
  const diffCfg = getDifficultyConfig(activeDiff);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const soundEnabledRef = useRef(settings.soundEnabled);
  soundEnabledRef.current = settings.soundEnabled;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SEC);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const notesRef = useRef<Note[]>([]);
  const popupsRef = useRef<HitPopup[]>([]);
  const ringsRef = useRef<HitRing[]>([]);
  const laneFlashRef = useRef([0, 0, 0, 0]);
  const songTimeRef = useRef(0);
  const nextBeatIdxRef = useRef(0);
  const nextPulseBeatRef = useRef(0);
  const lastLaneRef = useRef(0);
  const nextNoteIdRef = useRef(1);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const scoreRef = useRef(0);
  const streakRef = useRef(0);
  const timeRef = useRef(ROUND_SEC);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  useEffect(() => {
    return () => {
      audioCtxRef.current?.close().catch(() => {});
      audioCtxRef.current = null;
    };
  }, []);

  const getBeatSec = useCallback(() => {
    const id = diffKeyRef.current;
    const bpm = id === 'easy' ? 100 : id === 'medium' ? 114 : id === 'difficult' ? 128 : 142;
    return 60 / bpm;
  }, []);

  const playDrumOrNote = useCallback((kind: 'kick' | 'hat' | 'hit', lane = 0, excellent = false) => {
    if (!soundEnabledRef.current || typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === 'kick') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);
    } else if (kind === 'hat') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(860, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.045);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
    } else {
      const freq = PENTATONIC[lane % 4];
      osc.type = excellent ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(excellent ? 0.09 : 0.065, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
      if (excellent) {
        const harm = ctx.createOscillator();
        const hGain = ctx.createGain();
        harm.type = 'sine';
        harm.frequency.setValueAtTime(freq * 1.5, now);
        hGain.gain.setValueAtTime(0.045, now);
        hGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        harm.connect(hGain);
        hGain.connect(ctx.destination);
        harm.start(now);
        harm.stop(now + 0.19);
      }
    }
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = scoreRef.current >= 500;
    if (won) sound.playCrowdCheer('win');
    else sound.playGameOver();
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'beatdrop',
      score: scoreRef.current,
      won,
      durationSeconds: ROUND_SEC,
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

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

    const beatSec = getBeatSec();
    const travelSec = beatSec * 2;
    const fallSpeed = (HIT_Y - SPAWN_Y) / travelSec;
    const beatPhase = (songTimeRef.current % beatSec) / beatSec;
    const beatPulse = Math.max(0, 1 - beatPhase * 3.5);

    const stageBg = ctx.createLinearGradient(0, 0, 0, H);
    stageBg.addColorStop(0, '#050814');
    stageBg.addColorStop(0.6, '#0B132B');
    stageBg.addColorStop(1, '#11183A');
    ctx.fillStyle = stageBg;
    ctx.fillRect(0, 0, W, H);
    const stageGlow = ctx.createRadialGradient(W / 2, HIT_Y, 12, W / 2, HIT_Y, W * 0.85);
    stageGlow.addColorStop(0, `rgba(56, 189, 248, ${(0.18 + beatPulse * 0.14).toFixed(2)})`);
    stageGlow.addColorStop(0.55, 'rgba(139, 92, 246, 0.08)');
    stageGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = stageGlow;
    ctx.fillRect(0, 0, W, H);

    // Beat guide lines scrolling to the exact BPM
    ctx.strokeStyle = 'rgba(30, 58, 138, 0.28)';
    ctx.lineWidth = 1;
    const firstGridBeat = Math.floor(songTimeRef.current / beatSec);
    for (let b = firstGridBeat; b <= firstGridBeat + 3; b++) {
      const gy = HIT_Y - (b * beatSec - songTimeRef.current) * fallSpeed;
      if (gy >= 0 && gy <= H) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(W, gy);
        ctx.stroke();
      }
    }

    // Lanes
    for (let i = 0; i < 4; i++) {
      if (laneFlashRef.current[i] > 0) {
        ctx.fillStyle = `rgba(56, 189, 248, ${0.24 * (laneFlashRef.current[i] / 0.16)})`;
        ctx.fillRect(i * LANE_W, 0, LANE_W, H);
      }
      if (i > 0) {
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(i * LANE_W, 0);
        ctx.lineTo(i * LANE_W, H);
        ctx.stroke();
      }
    }

    // Strike bar pulsing softly on every beat
    ctx.fillStyle = `rgba(37, 99, 235, ${0.18 + beatPulse * 0.16})`;
    ctx.fillRect(0, HIT_Y - 18, W, 36);
    ctx.strokeStyle = beatPulse > 0.35 ? '#7DD3FC' : '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, HIT_Y);
    ctx.lineTo(W, HIT_Y);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = LANE_COLORS[i];
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(i * LANE_W + LANE_W / 2, HIT_Y, 17 + beatPulse * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Hit rings
    for (const r of ringsRef.current) {
      const p = 1 - r.life / 0.28;
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.lane * LANE_W + LANE_W / 2, HIT_Y, 18 + p * 18, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Falling notes (exact analytical position against songTime)
    for (const n of notesRef.current) {
      if (n.hit) continue;
      const ny = HIT_Y - (n.targetTime - songTimeRef.current) * fallSpeed;
      if (ny < -24 || ny > H + 20) continue;
      const c = LANE_COLORS[n.lane];
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.roundRect(n.lane * LANE_W + 12, ny - 11, LANE_W - 24, 22, 8);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fillRect(n.lane * LANE_W + 20, ny - 3, LANE_W - 40, 4);
    }

    // Judgment popups (EXCELLENT!, GREAT!, GOOD, MISS)
    for (const pop of popupsRef.current) {
      ctx.globalAlpha = Math.min(1, pop.life / 0.25);
      ctx.fillStyle = pop.color;
      ctx.font = '900 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.globalAlpha = 1;
  }, [getBeatSec]);

  const hitLane = useCallback(
    (lane: number) => {
      if (stateRef.current !== 'PLAYING') return;
      laneFlashRef.current[lane] = 0.16;

      const nowTime = songTimeRef.current;
      let bestIdx = -1;
      let bestErr = 0.21; // 210ms generous hit window
      for (let i = 0; i < notesRef.current.length; i++) {
        const n = notesRef.current[i];
        if (!n.hit && !n.missed && n.lane === lane) {
          const err = Math.abs(n.targetTime - nowTime);
          if (err < bestErr) {
            bestErr = err;
            bestIdx = i;
          }
        }
      }

      const cx = lane * LANE_W + LANE_W / 2;
      if (bestIdx !== -1) {
        notesRef.current[bestIdx].hit = true;
        streakRef.current += 1;
        setStreak(streakRef.current);
        const mult = Math.min(4, 1 + Math.floor(streakRef.current / 6));

        let label = 'GOOD';
        let base = 15;
        let color = '#10B981';
        let isExcellent = false;

        if (bestErr <= 0.085) {
          label = 'EXCELLENT!';
          base = 45;
          color = '#FACC15';
          isExcellent = true;
        } else if (bestErr <= 0.14) {
          label = 'GREAT!';
          base = 28;
          color = '#38BDF8';
        }

        scoreRef.current += base * mult;
        setScore(scoreRef.current);
        playDrumOrNote('hit', lane, isExcellent);
        if (isExcellent) haptics.score();
        else haptics.tap();
        ringsRef.current.push({ lane, color, life: 0.28 });
        popupsRef.current.push({ x: cx, y: HIT_Y - 28, text: label, color, life: 0.6 });
      } else {
        streakRef.current = 0;
        setStreak(0);
        sound.playError();
        haptics.error();
        popupsRef.current.push({ x: cx, y: HIT_Y - 28, text: 'MISS', color: '#F43F5E', life: 0.5 });
      }
    },
    [playDrumOrNote]
  );

  const startGame = useCallback(() => {
    notesRef.current = [];
    popupsRef.current = [];
    ringsRef.current = [];
    laneFlashRef.current = [0, 0, 0, 0];
    songTimeRef.current = 0;
    nextBeatIdxRef.current = 2; // first note lands cleanly on beat 2
    nextPulseBeatRef.current = 0;
    lastLaneRef.current = 0;
    scoreRef.current = 0;
    streakRef.current = 0;
    timeRef.current = ROUND_SEC;
    sessionRecordedRef.current = false;
    setScore(0);
    setStreak(0);
    setTimeLeft(ROUND_SEC);
    setRewardSummary(null);
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw]);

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

      songTimeRef.current += dt;
      timeRef.current = Math.max(0, timeRef.current - dt);
      setTimeLeft(Math.ceil(timeRef.current));
      if (timeRef.current <= 0) {
        finishGame();
        return;
      }

      for (let i = 0; i < 4; i++) {
        if (laneFlashRef.current[i] > 0) laneFlashRef.current[i] = Math.max(0, laneFlashRef.current[i] - dt);
      }

      const beatSec = getBeatSec();

      // Audible beat metronome pulse locked to songTime
      while (songTimeRef.current >= nextPulseBeatRef.current * beatSec) {
        playDrumOrNote(nextPulseBeatRef.current % 2 === 0 ? 'kick' : 'hat');
        nextPulseBeatRef.current += 1;
      }

      // Schedule notes strictly on beats (2 beats ahead)
      while (songTimeRef.current + beatSec * 2 >= nextBeatIdxRef.current * beatSec) {
        const beatIdx = nextBeatIdxRef.current;
        const targetTime = beatIdx * beatSec;
        // Smooth musical lane patterns (adjacent steps more often than wild jumps)
        const step = Math.random() < 0.7 ? (Math.random() < 0.5 ? 1 : -1) : 2;
        const lane = (lastLaneRef.current + step + 4) % 4;
        lastLaneRef.current = lane;
        notesRef.current.push({
          id: nextNoteIdRef.current++,
          lane,
          targetTime,
        });
        // On higher difficulty & every 8th beat, add a crisp harmonic double
        if (diffKeyRef.current !== 'easy' && beatIdx % 8 === 4) {
          notesRef.current.push({
            id: nextNoteIdRef.current++,
            lane: (lane + 2) % 4,
            targetTime,
          });
        }
        nextBeatIdxRef.current += 1;
      }

      // Check missed notes past timing window
      notesRef.current = notesRef.current.filter((n) => {
        if (n.hit) return false;
        if (songTimeRef.current - n.targetTime > 0.22) {
          streakRef.current = 0;
          setStreak(0);
          popupsRef.current.push({
            x: n.lane * LANE_W + LANE_W / 2,
            y: HIT_Y - 22,
            text: 'MISS',
            color: '#F43F5E',
            life: 0.45,
          });
          return false;
        }
        return true;
      });

      popupsRef.current = popupsRef.current.filter((p) => {
        p.life -= dt;
        p.y -= 34 * dt;
        return p.life > 0;
      });
      ringsRef.current = ringsRef.current.filter((r) => {
        r.life -= dt;
        return r.life > 0;
      });

      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, getBeatSec, playDrumOrNote]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.repeat) return;
      const k = e.key.toUpperCase();
      if (k === 'A' || k === '1') hitLane(0);
      else if (k === 'S' || k === '2') hitLane(1);
      else if (k === 'Z' || k === '3') hitLane(2);
      else if (k === 'X' || k === '4') hitLane(3);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hitLane, togglePause]);

  return (
    <GameLayout
      gameId="beatdrop"
      gameState={gameState}
      score={score}
      won={score >= 500}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3 font-mono text-xs font-bold">
          <span className="text-sky-400">{Math.min(4, 1 + Math.floor(streak / 6))}x</span>
          <span className="text-slate-400">{timeLeft}s</span>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              const lane = Math.min(3, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * 4)));
              hitLane(lane);
            }}
            className="block w-[296px] h-[342px] sm:w-[320px] sm:h-[370px] rounded-xl touch-none cursor-pointer"
          />
        </div>

        <div className="w-full max-w-[320px] grid grid-cols-4 gap-2">
          {LANE_KEYS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                hitLane(idx);
              }}
              className="min-h-[56px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white font-mono font-extrabold text-base cursor-pointer touch-none select-none"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </GameLayout>
  );
}
