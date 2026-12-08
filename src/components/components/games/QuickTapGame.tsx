import { useCallback, useEffect, useRef, useState } from 'react';
import { Star, Target, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

const ROUND_SECONDS = 30;
const PAD_COUNT = 16;
const KEY_MAP = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'q', 'w', 'a', 's', 'z', 'x'];

type PadKind = 'idle' | 'target' | 'gold' | 'hazard';

interface PadState {
  kind: PadKind;
  expiresAt: number;
}

export function QuickTapGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const diffRef = useRef(getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty));
  diffRef.current = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiTargetIdx, setAiTargetIdx] = useState<number | null>(null);
  const [aiPopup, setAiPopup] = useState<{ idx: number; text: string; bad?: boolean } | null>(null);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [hits, setHits] = useState(0);
  const [attempts, setAttempts] = useState(0);
  const [streak, setStreak] = useState(0);
  const [pads, setPads] = useState<PadState[]>(() =>
    Array.from({ length: PAD_COUNT }, () => ({ kind: 'idle', expiresAt: 0 }))
  );
  const [tapFx, setTapFx] = useState<{ idx: number; text: string; tone: 'good' | 'gold' | 'bad'; id: number } | null>(null);
  const [shakeIdx, setShakeIdx] = useState<number | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const aiStreakRef = useRef(0);
  const hitsRef = useRef(0);
  const attemptsRef = useRef(0);
  const streakRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const tapFxTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);
  const fxIdRef = useRef(1);

  stateRef.current = gameState;

  useEffect(() => {
    return () => {
      if (tapFxTimerRef.current) window.clearTimeout(tapFxTimerRef.current);
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const acc =
      attemptsRef.current > 0 ? Math.round((hitsRef.current / attemptsRef.current) * 100) : 0;
    const won = hitsRef.current >= 15;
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
      gameId: 'quicktap',
      score: scoreRef.current,
      won,
      durationSeconds: ROUND_SECONDS,
      metrics: {
        quickTapHits: hitsRef.current,
        quickTapAccuracy: acc,
      },
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const startGame = useCallback(() => {
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    aiStreakRef.current = 0;
    hitsRef.current = 0;
    attemptsRef.current = 0;
    streakRef.current = 0;
    timeLeftRef.current = ROUND_SECONDS;
    sessionRecordedRef.current = false;

    setScore(0);
    setAiScore(0);
    setAiTargetIdx(null);
    setAiPopup(null);
    setHits(0);
    setAttempts(0);
    setStreak(0);
    setTimeLeft(ROUND_SECONDS);
    setTapFx(null);
    setShakeIdx(null);
    setRewardSummary(null);
    setPads(Array.from({ length: PAD_COUNT }, () => ({ kind: 'idle', expiresAt: 0 })));
    sound.playTap();
    setGameState('PLAYING');
  }, []);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  // Countdown timer
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const timer = window.setInterval(() => {
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) {
        finishGame();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finishGame, gameState]);

  // Target spawner & expiration tick
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const diff = diffRef.current;
    const tickMs = Math.max(115, Math.round(180 / diff.spawnScale));
    const hazardCap = diff.level === 'easy' ? 1 : diff.level === 'terrible' ? 3 : 2;
    const hazardRollCutoff = 0.16 + 0.1 + diff.aiSmartness * 0.16;

    const tick = window.setInterval(() => {
      const now = Date.now();
      setPads((prev) => {
        const next = prev.map((p) =>
          p.kind !== 'idle' && p.expiresAt <= now ? { kind: 'idle' as PadKind, expiresAt: 0 } : p
        );

        const activeTargets = next.filter((p) => p.kind === 'target' || p.kind === 'gold').length;
        const desiredTargets = timeLeftRef.current <= 12 ? 3 : 2;

        if (activeTargets < desiredTargets) {
          const idleIndices = next
            .map((p, idx) => (p.kind === 'idle' ? idx : -1))
            .filter((idx) => idx >= 0);

          if (idleIndices.length > 0) {
            const pick = idleIndices[Math.floor(Math.random() * idleIndices.length)];
            const roll = Math.random();
            let kind: PadKind = 'target';
            let ttl = Math.round(1350 * diff.timerScale);
            if (roll < 0.16) {
              kind = 'gold';
              ttl = Math.round(980 * diff.timerScale);
            } else if (roll < hazardRollCutoff && next.filter((p) => p.kind === 'hazard').length < hazardCap) {
              kind = 'hazard';
              ttl = Math.round(1400 * diff.timerScale);
            }
            next[pick] = { kind, expiresAt: now + ttl };
          }
        }

        return next;
      });
    }, tickMs);

    return () => window.clearInterval(tick);
  }, [gameState]);

  // Visible AI rival tapping active pads on the exact same 4x4 grid
  useEffect(() => {
    if (!tournamentMatch || gameState !== 'PLAYING') return;
    const diff = diffRef.current;
    const intervalMs = Math.max(360, Math.round(920 - diff.aiSmartness * 520));
    let aimTimer: number | null = null;
    let popupTimer: number | null = null;

    const aiLoop = window.setInterval(() => {
      if (stateRef.current !== 'PLAYING') return;
      setPads((current) => {
        const golds = current.map((p, i) => (p.kind === 'gold' ? i : -1)).filter((i) => i >= 0);
        const targets = current.map((p, i) => (p.kind === 'target' ? i : -1)).filter((i) => i >= 0);
        const hazards = current.map((p, i) => (p.kind === 'hazard' ? i : -1)).filter((i) => i >= 0);

        let chosen: number | null = null;
        if (Math.random() > 0.38 + diff.aiSmartness * 0.54 && hazards.length > 0) {
          chosen = hazards[Math.floor(Math.random() * hazards.length)];
        } else if (golds.length > 0 && Math.random() < 0.4 + diff.aiSmartness * 0.55) {
          chosen = golds[Math.floor(Math.random() * golds.length)];
        } else if (targets.length > 0) {
          chosen = targets[Math.floor(Math.random() * targets.length)];
        }
        if (chosen === null) return current;

        const targetIdx = chosen;
        setAiTargetIdx(targetIdx);

        if (aimTimer) window.clearTimeout(aimTimer);
        aimTimer = window.setTimeout(() => {
          if (stateRef.current !== 'PLAYING') return;
          setAiTargetIdx(null);
          setPads((prevPads) => {
            const pad = prevPads[targetIdx];
            if (!pad || pad.kind === 'idle') return prevPads;
            if (pad.kind === 'target' || pad.kind === 'gold') {
              aiStreakRef.current += 1;
              const mult = aiStreakRef.current >= 10 ? 3 : aiStreakRef.current >= 5 ? 2 : 1;
              const pts = (pad.kind === 'gold' ? 30 : 10) * mult;
              aiScoreRef.current += pts;
              setAiScore(aiScoreRef.current);
              setAiPopup({ idx: targetIdx, text: `AI +${pts}` });
            } else if (pad.kind === 'hazard') {
              aiStreakRef.current = 0;
              aiScoreRef.current = Math.max(0, aiScoreRef.current - 15);
              setAiScore(aiScoreRef.current);
              setAiPopup({ idx: targetIdx, text: 'AI -15', bad: true });
            }
            if (popupTimer) window.clearTimeout(popupTimer);
            popupTimer = window.setTimeout(() => setAiPopup(null), 480);

            const next = [...prevPads];
            next[targetIdx] = { kind: 'idle', expiresAt: 0 };
            return next;
          });
        }, 170);

        return current;
      });
    }, intervalMs);

    return () => {
      window.clearInterval(aiLoop);
      if (aimTimer) window.clearTimeout(aimTimer);
      if (popupTimer) window.clearTimeout(popupTimer);
    };
  }, [gameState, tournamentMatch]);

  const showTapPopup = useCallback((idx: number, text: string, tone: 'good' | 'gold' | 'bad') => {
    if (tapFxTimerRef.current) window.clearTimeout(tapFxTimerRef.current);
    const id = fxIdRef.current++;
    setTapFx({ idx, text, tone, id });
    tapFxTimerRef.current = window.setTimeout(() => {
      setTapFx((curr) => (curr?.id === id ? null : curr));
    }, 520);
  }, []);

  const handlePadPress = useCallback((index: number) => {
    if (stateRef.current !== 'PLAYING') return;

    setPads((prev) => {
      const pad = prev[index];
      if (!pad) return prev;

      attemptsRef.current += 1;
      setAttempts(attemptsRef.current);

      if (pad.kind === 'target' || pad.kind === 'gold') {
        hitsRef.current += 1;
        streakRef.current += 1;
        const mult = streakRef.current >= 10 ? 3 : streakRef.current >= 5 ? 2 : 1;
        const pts = (pad.kind === 'gold' ? 30 : 10) * mult;
        scoreRef.current += pts;

        setHits(hitsRef.current);
        setStreak(streakRef.current);
        setScore(scoreRef.current);
        showTapPopup(index, `+${pts}`, pad.kind === 'gold' ? 'gold' : 'good');
        if (pad.kind === 'gold') {
          haptics.powerUp();
          sound.playMatch();
        } else {
          haptics.score();
          sound.playScore();
        }
      } else if (pad.kind === 'hazard') {
        streakRef.current = 0;
        scoreRef.current = Math.max(0, scoreRef.current - 15);
        setStreak(0);
        setScore(scoreRef.current);
        showTapPopup(index, '-15', 'bad');
        setShakeIdx(index);
        if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
        shakeTimerRef.current = window.setTimeout(() => setShakeIdx(null), 240);
        haptics.error();
        sound.playError();
      } else {
        streakRef.current = 0;
        setStreak(0);
        haptics.tick();
        sound.playMove();
      }

      const next = [...prev];
      next[index] = { kind: 'idle', expiresAt: 0 };
      return next;
    });
  }, [showTapPopup]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING') return;
      const idx = KEY_MAP.indexOf(e.key.toLowerCase());
      if (idx !== -1) {
        e.preventDefault();
        handlePadPress(idx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePadPress, togglePause]);

  const multiplier = streak >= 10 ? 3 : streak >= 5 ? 2 : 1;
  const accuracy = attempts > 0 ? Math.round((hits / attempts) * 100) : 100;

  return (
    <GameLayout
      gameId="quicktap"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={hits >= 15}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p
              className={`font-mono text-base font-bold tabular-nums ${
                timeLeft <= 5 ? 'text-rose-500' : ''
              }`}
            >
              {timeLeft}s
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Combo</p>
            <p className="font-mono text-base font-bold tabular-nums text-amber-500">
              {multiplier}x
            </p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-4">
        <div className="w-full max-w-[340px] grid grid-cols-4 gap-2.5 p-3 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 shadow-xl touch-none">
          {pads.map((pad, idx) => {
            const isTarget = pad.kind === 'target';
            const isGold = pad.kind === 'gold';
            const isHazard = pad.kind === 'hazard';
            const isAiLocked = tournamentMatch && aiTargetIdx === idx;
            const hasAiPopup = tournamentMatch && aiPopup?.idx === idx;

            return (
              <button
                key={idx}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handlePadPress(idx);
                }}
                className={`relative aspect-square min-h-[64px] rounded-2xl border flex items-center justify-center transition-all duration-150 active:scale-90 cursor-pointer touch-none select-none ${
                  isTarget
                    ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-600/35'
                    : isGold
                      ? 'bg-amber-500 border-amber-300 text-slate-950 shadow-lg shadow-amber-500/35'
                      : isHazard
                        ? 'bg-rose-600 border-rose-400 text-white shadow-lg shadow-rose-600/30'
                        : 'bg-slate-100 dark:bg-[#080D1C] border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-600'
                } ${isAiLocked ? 'ring-3 ring-purple-400 ring-offset-2 ring-offset-slate-950 scale-95' : ''} ${
                  shakeIdx === idx ? 'animate-gem-shake' : ''
                }`}
                aria-label={
                  isTarget
                    ? `Blue target pad ${idx + 1}`
                    : isGold
                      ? `Gold bonus pad ${idx + 1}`
                      : isHazard
                        ? `Hazard decoy pad ${idx + 1}`
                        : `Empty pad ${idx + 1}`
                }
              >
                {isTarget && <Target className="w-7 h-7 animate-tile-spawn" />}
                {isGold && <Star className="w-7 h-7 fill-current animate-tile-spawn" />}
                {isHazard && <X className="w-7 h-7 animate-tile-spawn" strokeWidth={3} />}
                {tapFx?.idx === idx && (
                  <span
                    key={tapFx.id}
                    className={`pointer-events-none absolute top-1 left-1/2 z-20 font-mono text-xs font-black whitespace-nowrap drop-shadow animate-float-score ${
                      tapFx.tone === 'gold'
                        ? 'text-amber-300'
                        : tapFx.tone === 'bad'
                          ? 'text-rose-400'
                          : 'text-emerald-300'
                    }`}
                  >
                    {tapFx.text}
                  </span>
                )}
                {isAiLocked && (
                  <span className="absolute -top-1.5 -right-1.5 px-1.5 py-0.5 rounded-full bg-purple-600 border border-purple-300 text-[9px] font-black text-white shadow-md animate-tile-spawn">
                    AI
                  </span>
                )}
                {hasAiPopup && aiPopup && (
                  <span
                    className={`pointer-events-none absolute left-1/2 top-1 z-20 whitespace-nowrap font-mono text-[11px] font-black drop-shadow animate-float-score ${
                      aiPopup.bad ? 'text-rose-400' : 'text-purple-300'
                    }`}
                  >
                    {aiPopup.text}
                  </span>
                )}
                <span className="hidden sm:block absolute bottom-1 right-1.5 font-mono text-[10px] opacity-55 uppercase">
                  {KEY_MAP[idx]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>Hits: {hits}</span>
          <span aria-hidden="true">·</span>
          <span>Accuracy: {accuracy}%</span>
          <span aria-hidden="true">·</span>
          <span>Streak: {streak}</span>
        </div>
      </div>
    </GameLayout>
  );
}
