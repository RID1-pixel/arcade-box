import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

const ROUND_SECONDS = 45;

interface MathQuestion {
  prompt: string;
  answer: number;
  choices: number[];
}

function makeQuestion(level: number): MathQuestion {
  const ops = level >= 3 ? ['+', '-', '×'] : ['+', '-'];
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a = 0;
  let b = 0;
  let answer = 0;

  if (op === '+') {
    a = 4 + Math.floor(Math.random() * (14 + level * 4));
    b = 3 + Math.floor(Math.random() * (14 + level * 4));
    answer = a + b;
  } else if (op === '-') {
    b = 2 + Math.floor(Math.random() * (10 + level * 3));
    a = b + 2 + Math.floor(Math.random() * (14 + level * 3));
    answer = a - b;
  } else {
    a = 2 + Math.floor(Math.random() * Math.min(12, 6 + level));
    b = 2 + Math.floor(Math.random() * 10);
    answer = a * b;
  }

  const choiceSet = new Set<number>([answer]);
  while (choiceSet.size < 4) {
    const delta = (Math.floor(Math.random() * 5) + 1) * (Math.random() < 0.5 ? 1 : -1);
    const cand = answer + delta;
    if (cand >= 0) choiceSet.add(cand);
  }
  const choices = Array.from(choiceSet).sort(() => Math.random() - 0.5);
  return { prompt: `${a} ${op} ${b} = ?`, answer, choices };
}

export function MathBlitzGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const diff = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);
  const startClock = Math.round(ROUND_SECONDS * diff.timerScale);
  const baseTier =
    tournamentMatch?.level ?? (diff.level === 'terrible' ? 3 : diff.level === 'difficult' ? 2 : 1);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiProgress, setAiProgress] = useState(0);
  const [aiPicked, setAiPicked] = useState<{ val: number; correct: boolean; pts?: number } | null>(null);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(startClock);
  const [question, setQuestion] = useState<MathQuestion>(() => makeQuestion(baseTier));
  const [flash, setFlash] = useState<'none' | 'good' | 'bad'>('none');
  const [fxPopup, setFxPopup] = useState<{ id: number; text: string } | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const aiStreakRef = useRef(0);
  const streakRef = useRef(0);
  const solvedRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);
  const fxTimerRef = useRef<number | null>(null);
  const fxIdRef = useRef(1);

  stateRef.current = gameState;

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    };
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = scoreRef.current >= 150;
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
      gameId: 'mathblitz',
      score: scoreRef.current,
      won,
      durationSeconds: startClock,
    });
    setRewardSummary(summary);
  }, [recordGameSession, startClock]);

  const startGame = useCallback(() => {
    if (flashTimerRef.current) {
      window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = null;
    }
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    aiStreakRef.current = 0;
    streakRef.current = 0;
    solvedRef.current = 0;
    timeLeftRef.current = startClock;
    setScore(0);
    setAiScore(0);
    setAiProgress(0);
    setAiPicked(null);
    setStreak(0);
    setTimeLeft(startClock);
    setFlash('none');
    setFxPopup(null);
    setQuestion(makeQuestion(baseTier));
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    sound.playTap();
    setGameState('PLAYING');
  }, [baseTier, startClock]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  const pickAnswer = useCallback(
    (val: number) => {
      if (stateRef.current !== 'PLAYING') return;
      if (val === question.answer) {
        solvedRef.current += 1;
        streakRef.current += 1;
        const pts = 15 + Math.min(25, streakRef.current * 3);
        scoreRef.current += pts;
        timeLeftRef.current = Math.min(startClock, timeLeftRef.current + 1);
        setScore(scoreRef.current);
        setStreak(streakRef.current);
        setTimeLeft(timeLeftRef.current);
        setFlash('good');
        const id = fxIdRef.current++;
        setFxPopup({ id, text: `+${pts}` });
        if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
        fxTimerRef.current = window.setTimeout(() => {
          setFxPopup((curr) => (curr?.id === id ? null : curr));
        }, 720);
        haptics.score();
        sound.playScore();
      } else {
        const penalty =
          diff.level === 'easy' ? 1 : diff.level === 'terrible' ? 4 : diff.level === 'difficult' ? 3 : 2;
        streakRef.current = 0;
        timeLeftRef.current = Math.max(1, timeLeftRef.current - penalty);
        setStreak(0);
        setTimeLeft(timeLeftRef.current);
        setFlash('bad');
        haptics.error();
        sound.playError();
      }

      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setFlash('none'), 240);
      const tier = baseTier + Math.floor(solvedRef.current / 4);
      setQuestion(makeQuestion(tier));
    },
    [baseTier, diff.level, question.answer, startClock]
  );

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const t = window.setInterval(() => {
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) finishGame();
    }, 1000);
    return () => window.clearInterval(t);
  }, [finishGame, gameState]);

  // Visible AI rival solving the exact same question on screen in tournament mode
  useEffect(() => {
    if (!tournamentMatch || gameState !== 'PLAYING') {
      setAiProgress(0);
      setAiPicked(null);
      return;
    }

    const solveMs = Math.max(900, Math.round(2700 - diff.aiSmartness * 1650));
    const startedAt = Date.now();
    let solvedCurrent = false;
    let pickResetTimer: number | null = null;
    let aiCycleStart = startedAt;
    let aiTick = 0;

    setAiProgress(0);
    setAiPicked(null);

    const interval = window.setInterval(() => {
      if (stateRef.current !== 'PLAYING') return;
      const elapsedCycle = Date.now() - aiCycleStart;
      const pct = Math.min(100, (elapsedCycle / solveMs) * 100);
      setAiProgress(pct);

      if (!solvedCurrent && elapsedCycle >= solveMs) {
        solvedCurrent = true;
        const isCorrect = Math.random() < 0.56 + diff.aiSmartness * 0.39;
        let chosenVal = question.answer;
        if (!isCorrect) {
          const wrongChoices = question.choices.filter((c) => c !== question.answer);
          chosenVal = wrongChoices[Math.floor(Math.random() * wrongChoices.length)] ?? question.answer;
        }

        if (isCorrect) {
          aiStreakRef.current += 1;
          const pts = 15 + Math.min(25, aiStreakRef.current * 3);
          aiScoreRef.current += pts;
          setAiScore(aiScoreRef.current);
          setAiPicked({ val: chosenVal, correct: true, pts });
        } else {
          aiStreakRef.current = 0;
          setAiPicked({ val: chosenVal, correct: false });
        }

        pickResetTimer = window.setTimeout(() => {
          setAiPicked(null);
          setAiProgress(0);
          aiCycleStart = Date.now();
          aiTick += 1;
          solvedCurrent = false;
        }, 480);
      }
      void aiTick;
    }, 60);

    return () => {
      window.clearInterval(interval);
      if (pickResetTimer) window.clearTimeout(pickResetTimer);
    };
  }, [diff.aiSmartness, gameState, question, tournamentMatch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (question.choices[idx] !== undefined) {
          e.preventDefault();
          pickAnswer(question.choices[idx]);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pickAnswer, question.choices, togglePause]);

  return (
    <GameLayout
      gameId="mathblitz"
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
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Streak</p>
            <p className="font-mono text-base font-bold tabular-nums text-violet-500">{streak}x</p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p className="font-mono text-base font-bold tabular-nums">{timeLeft}s</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-5 pt-3">
        <div
          className={`relative w-full rounded-3xl border p-8 text-center shadow-lg transition-colors duration-150 ${
            flash === 'good'
              ? 'bg-emerald-500/15 border-emerald-500'
              : flash === 'bad'
                ? 'bg-rose-500/15 border-rose-500 animate-gem-shake'
                : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800'
          }`}
        >
          {fxPopup && (
            <span
              key={fxPopup.id}
              className="pointer-events-none absolute -top-2 left-1/2 z-20 font-mono text-sm font-black text-emerald-400 drop-shadow animate-float-score whitespace-nowrap"
            >
              {fxPopup.text}
            </span>
          )}
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-500">
            Solve Fast
          </p>
          <p
            key={question.prompt}
            className="mt-2 font-mono text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-white tabular-nums animate-tile-spawn"
          >
            {question.prompt}
          </p>
          {tournamentMatch && (
            <div className="mt-4 pt-3 border-t border-slate-800/60">
              <div className="flex items-center justify-between text-[11px] font-semibold mb-1.5">
                <span className="text-purple-300">🤖 {tournamentMatch.aiName} solving...</span>
                {aiPicked && (
                  <span className={aiPicked.correct ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
                    {aiPicked.correct ? `AI +${aiPicked.pts}` : 'AI ✗'}
                  </span>
                )}
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-purple-500 transition-all duration-75"
                  style={{ width: `${aiProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="w-full grid grid-cols-2 gap-3">
          {question.choices.map((choice, idx) => {
            const isAiPick = tournamentMatch && aiPicked?.val === choice;
            return (
              <button
                key={`${choice}-${idx}`}
                type="button"
                onClick={() => pickAnswer(choice)}
                className={`min-h-[68px] rounded-2xl bg-white dark:bg-[#0D1426] border hover:border-violet-500 hover:scale-[1.02] active:scale-95 font-mono text-2xl font-extrabold text-slate-900 dark:text-white shadow-md transition-all duration-150 cursor-pointer touch-manipulation flex items-center justify-center relative ${
                  isAiPick
                    ? aiPicked?.correct
                      ? 'border-purple-400 ring-2 ring-purple-400/80'
                      : 'border-rose-500 ring-2 ring-rose-500/70'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <span className="absolute top-2 left-3 text-[10px] font-sans text-slate-400">
                  {idx + 1}
                </span>
                {isAiPick && (
                  <span className="absolute top-1.5 right-2 px-1.5 py-0.5 rounded-full bg-purple-600 text-[9px] font-sans font-black text-white">
                    🤖 AI
                  </span>
                )}
                {choice}
              </button>
            );
          })}
        </div>
      </div>
    </GameLayout>
  );
}
