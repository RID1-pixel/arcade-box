import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const PADS = [
  {
    id: 0,
    label: 'Blue',
    idle: 'bg-blue-600/35 border-blue-500/40',
    lit: 'bg-blue-400 border-white scale-95 shadow-xl shadow-blue-500/50',
  },
  {
    id: 1,
    label: 'Emerald',
    idle: 'bg-emerald-600/35 border-emerald-500/40',
    lit: 'bg-emerald-400 border-white scale-95 shadow-xl shadow-emerald-500/50',
  },
  {
    id: 2,
    label: 'Amber',
    idle: 'bg-amber-500/35 border-amber-400/40',
    lit: 'bg-amber-300 border-white scale-95 shadow-xl shadow-amber-400/50',
  },
  {
    id: 3,
    label: 'Rose',
    idle: 'bg-rose-600/35 border-rose-500/40',
    lit: 'bg-rose-400 border-white scale-95 shadow-xl shadow-rose-500/50',
  },
];

export function PatternPulseGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const diffLevel = tournamentMatch?.difficulty ?? settings.difficulty;
  const diff = getDifficultyConfig(diffLevel);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [round, setRound] = useState(1);
  const [phase, setPhase] = useState<'WATCH' | 'REPEAT'>('WATCH');
  const [litPad, setLitPad] = useState<number | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const sequenceRef = useRef<number[]>([]);
  const inputIdxRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const aiTargetMaxRoundRef = useRef(6);
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  const clearAllTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  useEffect(() => {
    sound.stopMusic(true);
    return () => {
      clearAllTimers();
    };
  }, [clearAllTimers]);

  // Roll a fair, equal-odds target round for the unseen AI rival on its separate screen
  const rollFairAiCeiling = useCallback(() => {
    const baseMean =
      diffLevel === 'easy'
        ? 4.2
        : diffLevel === 'medium'
          ? 5.5
          : diffLevel === 'difficult'
            ? 6.4
            : 7.2;
    const jitter = (Math.random() - 0.5) * 4.2;
    return Math.max(2, Math.round(baseMean + jitter));
  }, [diffLevel]);

  const playSequence = useCallback(
    (seq: number[]) => {
      clearAllTimers();
      setPhase('WATCH');
      inputIdxRef.current = 0;

      const stepMs = Math.max(240, Math.round((620 - seq.length * 22) / diff.speedScale));
      seq.forEach((padId, idx) => {
        const onT = window.setTimeout(() => {
          setLitPad(padId);
          sound.playPatternCue(padId);
        }, 350 + idx * stepMs);

        const offT = window.setTimeout(() => {
          setLitPad(null);
        }, 350 + idx * stepMs + Math.round(stepMs * 0.6));

        timersRef.current.push(onT, offT);
      });

      const readyT = window.setTimeout(() => {
        setPhase('REPEAT');
      }, 350 + seq.length * stepMs + 60);
      timersRef.current.push(readyT);
    },
    [clearAllTimers, diff.speedScale]
  );

  // Silent off-screen AI simulation (completely invisible during play — separate screen)
  useEffect(() => {
    if (!tournamentMatch || gameState !== 'PLAYING') return;
    let aiRound = 1;
    let alive = true;
    const intervalMs = Math.max(2600, Math.round(4200 - diff.aiSmartness * 1400));

    const timer = window.setInterval(() => {
      if (!alive) return;
      if (aiRound <= aiTargetMaxRoundRef.current) {
        const pts = aiRound * 25;
        aiScoreRef.current += pts;
        setAiScore(aiScoreRef.current);
        aiRound += 1;
      } else {
        alive = false;
      }
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [diff.aiSmartness, gameState, tournamentMatch]);

  const startGame = useCallback(() => {
    clearAllTimers();
    sound.stopMusic(true);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    const first = Math.floor(Math.random() * 4);
    sequenceRef.current = [first];
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    aiTargetMaxRoundRef.current = rollFairAiCeiling();
    setScore(0);
    setAiScore(0);
    setRound(1);
    setLitPad(null);
    setRewardSummary(null);
    sound.playTap();
    setGameState('PLAYING');
    playSequence([first]);
  }, [clearAllTimers, playSequence, rollFairAiCeiling]);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    clearAllTimers();
    const won = round >= 6;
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
      gameId: 'patternpulse',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
    });
    setRewardSummary(summary);
  }, [clearAllTimers, recordGameSession, round]);

  const handlePadTap = useCallback(
    (padId: number) => {
      if (gameState !== 'PLAYING' || phase !== 'REPEAT') return;

      setLitPad(padId);
      sound.playPatternCue(padId);

      const offT = window.setTimeout(() => setLitPad(null), 180);
      timersRef.current.push(offT);

      const expected = sequenceRef.current[inputIdxRef.current];
      if (padId !== expected) {
        haptics.error();
        sound.playError();
        finishGame();
        return;
      }

      inputIdxRef.current += 1;
      if (inputIdxRef.current >= sequenceRef.current.length) {
        const nextRound = sequenceRef.current.length + 1;
        scoreRef.current += sequenceRef.current.length * 25;
        setScore(scoreRef.current);
        setRound(nextRound);
        setPhase('WATCH');
        haptics.score();

        const nextSeq = [...sequenceRef.current, Math.floor(Math.random() * 4)];
        sequenceRef.current = nextSeq;
        const nextT = window.setTimeout(() => {
          playSequence(nextSeq);
        }, 460);
        timersRef.current.push(nextT);
      } else {
        haptics.tap();
      }
    },
    [finishGame, gameState, phase, playSequence]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING') return;
      if (e.key >= '1' && e.key <= '4') {
        e.preventDefault();
        handlePadTap(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, handlePadTap]);

  return (
    <GameLayout
      gameId="patternpulse"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={round >= 6}
      supportsPause={false}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onRestart={startGame}
      extraHud={
        <div className="text-center">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Sequence</p>
          <p className="font-mono text-base font-bold tabular-nums">{round}</p>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-4">
        <div className="min-h-[28px] flex flex-wrap items-center justify-center gap-2">
          <span
            key={phase}
            className={`px-3.5 py-1 rounded-xl text-xs font-bold animate-screen-reveal ${
              phase === 'WATCH'
                ? 'bg-slate-800 text-sky-300'
                : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
            }`}
          >
            {phase === 'WATCH' ? 'Watch Sequence...' : 'Your Turn! Repeat'}
          </span>
        </div>

        <div className="w-full max-w-[320px] aspect-square p-3.5 rounded-3xl bg-slate-900 border border-slate-800 shadow-xl grid grid-cols-2 gap-3.5 touch-none">
          {PADS.map((pad) => {
            const isLit = litPad === pad.id;
            return (
              <button
                key={pad.id}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handlePadTap(pad.id);
                }}
                className={`relative rounded-2xl border-2 transition-all duration-150 ease-out cursor-pointer touch-none select-none ${
                  isLit ? pad.lit : pad.idle
                }`}
                aria-label={`${pad.label} pad`}
              />
            );
          })}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
          Watch the pattern, then tap a block (or press 1–4) to repeat
        </p>
      </div>
    </GameLayout>
  );
}
