import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Shuffle, SkipForward } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

const ROUND_SECONDS = 60;

const WORD_LIST = [
  'ARCADE',
  'STRIKER',
  'GALAXY',
  'PIXEL',
  'TROPHY',
  'ROCKET',
  'TURBO',
  'SHIELD',
  'PUZZLE',
  'PLAYER',
  'LASER',
  'GOALIE',
  'TENNIS',
  'BOWLING',
  'COMBO',
  'QUEST',
  'VICTORY',
  'NEON',
  'ARENA',
  'MATRIX',
  'SPRINTER',
  'CHAMPION',
  'BOXING',
  'FLIP',
  'DRIFT',
  'SCORE',
  'BONUS',
  'ORBIT',
  'SPARK',
  'BLITZ',
];

function scrambleWord(word: string): string[] {
  const letters = word.split('');
  for (let attempt = 0; attempt < 8; attempt++) {
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    if (letters.join('') !== word) break;
  }
  return letters;
}

export function WordScrambleGame() {
  const { recordGameSession, settings, tournamentMatch } = useApp();
  const diff = getDifficultyConfig(tournamentMatch?.difficulty ?? settings.difficulty);
  const startClock = Math.round(ROUND_SECONDS * diff.timerScale);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiLetters, setAiLetters] = useState<string[]>([]);
  const [aiFlash, setAiFlash] = useState<string | null>(null);
  const [solved, setSolved] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(startClock);
  const [targetWord, setTargetWord] = useState('ARCADE');
  const [tiles, setTiles] = useState<{ char: string; used: boolean }[]>([]);
  const [pickedIndices, setPickedIndices] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<'none' | 'correct' | 'wrong'>('none');
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const aiStreakRef = useRef(0);
  const solvedRef = useRef(0);
  const streakRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const usedWordsRef = useRef<Set<string>>(new Set());
  const wordTimerRef = useRef<number | null>(null);

  stateRef.current = gameState;

  useEffect(() => {
    return () => {
      if (wordTimerRef.current) window.clearTimeout(wordTimerRef.current);
    };
  }, []);

  const loadNextWord = useCallback(() => {
    const sizedWords =
      diff.level === 'easy'
        ? WORD_LIST.filter((w) => w.length <= 6)
        : diff.level === 'terrible' || diff.level === 'difficult'
          ? WORD_LIST.filter((w) => w.length >= 6)
          : WORD_LIST;
    const baseList = sizedWords.length > 0 ? sizedWords : WORD_LIST;
    const remaining = baseList.filter((w) => !usedWordsRef.current.has(w));
    const pool = remaining.length > 0 ? remaining : baseList;
    if (remaining.length === 0) usedWordsRef.current.clear();
    const word = pool[Math.floor(Math.random() * pool.length)];
    usedWordsRef.current.add(word);

    setTargetWord(word);
    setTiles(scrambleWord(word).map((ch) => ({ char: ch, used: false })));
    setPickedIndices([]);
    setFeedback('none');
  }, [diff.level]);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = solvedRef.current >= 5;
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
      gameId: 'worddash',
      score: scoreRef.current,
      won,
      durationSeconds: startClock,
    });
    setRewardSummary(summary);
  }, [recordGameSession, startClock]);

  const startGame = useCallback(() => {
    if (wordTimerRef.current) {
      window.clearTimeout(wordTimerRef.current);
      wordTimerRef.current = null;
    }
    usedWordsRef.current.clear();
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    aiStreakRef.current = 0;
    solvedRef.current = 0;
    streakRef.current = 0;
    timeLeftRef.current = startClock;
    setScore(0);
    setAiScore(0);
    setAiLetters([]);
    setAiFlash(null);
    setSolved(0);
    setStreak(0);
    setTimeLeft(startClock);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    loadNextWord();
    sound.playTap();
    setGameState('PLAYING');
  }, [loadNextWord, startClock]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  const pickTile = useCallback(
    (idx: number) => {
      if (stateRef.current !== 'PLAYING') return;
      if (tiles[idx]?.used) return;
      haptics.tap();
      sound.playTap();

      const nextPicked = [...pickedIndices, idx];
      const nextTiles = tiles.map((t, i) => (i === idx ? { ...t, used: true } : t));
      setTiles(nextTiles);
      setPickedIndices(nextPicked);

      if (nextPicked.length === targetWord.length) {
        const guess = nextPicked.map((i) => nextTiles[i].char).join('');
        if (guess === targetWord) {
          streakRef.current += 1;
          solvedRef.current += 1;
          const pts = targetWord.length * 10 + streakRef.current * 15;
          scoreRef.current += pts;
          timeLeftRef.current = Math.min(startClock, timeLeftRef.current + 3);
          setScore(scoreRef.current);
          setSolved(solvedRef.current);
          setStreak(streakRef.current);
          setTimeLeft(timeLeftRef.current);
          setFeedback('correct');
          haptics.score();
          sound.playMatch();
          if (wordTimerRef.current) window.clearTimeout(wordTimerRef.current);
          wordTimerRef.current = window.setTimeout(() => {
            if (stateRef.current === 'PLAYING') loadNextWord();
          }, 360);
        } else {
          streakRef.current = 0;
          setStreak(0);
          setFeedback('wrong');
          haptics.error();
          sound.playError();
          if (wordTimerRef.current) window.clearTimeout(wordTimerRef.current);
          wordTimerRef.current = window.setTimeout(() => {
            setTiles((prev) => prev.map((t) => ({ ...t, used: false })));
            setPickedIndices([]);
            setFeedback('none');
          }, 360);
        }
      }
    },
    [loadNextWord, pickedIndices, startClock, targetWord, tiles]
  );

  const removeLast = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || pickedIndices.length === 0) return;
    const lastIdx = pickedIndices[pickedIndices.length - 1];
    setPickedIndices((prev) => prev.slice(0, -1));
    setTiles((prev) => prev.map((t, i) => (i === lastIdx ? { ...t, used: false } : t)));
    haptics.move();
    sound.playMove();
  }, [pickedIndices]);

  const clearGuess = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    setPickedIndices([]);
    setTiles((prev) => prev.map((t) => ({ ...t, used: false })));
    haptics.move();
    sound.playMove();
  }, []);

  const shuffleAvailable = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    setPickedIndices([]);
    setTiles(scrambleWord(targetWord).map((ch) => ({ char: ch, used: false })));
    haptics.move();
    sound.playRotate();
  }, [targetWord]);

  const skipWord = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    streakRef.current = 0;
    setStreak(0);
    haptics.error();
    sound.playError();
    loadNextWord();
  }, [loadNextWord]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const t = window.setInterval(() => {
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) finishGame();
    }, 1000);
    return () => window.clearInterval(t);
  }, [finishGame, gameState]);

  // Visible AI rival assembling the exact same scrambled word letter-by-letter
  useEffect(() => {
    if (!tournamentMatch || gameState !== 'PLAYING') {
      setAiLetters([]);
      return;
    }
    const stepMs = Math.max(300, Math.round(860 - diff.aiSmartness * 510));
    let letters: string[] = [];
    let pauseUntil = 0;
    let flashTimer: number | null = null;
    setAiLetters([]);

    const timer = window.setInterval(() => {
      if (stateRef.current !== 'PLAYING') return;
      if (Date.now() < pauseUntil) return;

      if (letters.length < targetWord.length) {
        // Occasionally pick a wrong letter on lower difficulties and backtrack
        if (letters.length > 0 && Math.random() > 0.72 + diff.aiSmartness * 0.25) {
          letters = letters.slice(0, -1);
        } else {
          letters = [...letters, targetWord[letters.length]];
        }
        setAiLetters(letters);

        if (letters.length === targetWord.length && letters.join('') === targetWord) {
          aiStreakRef.current += 1;
          const pts = targetWord.length * 10 + aiStreakRef.current * 15;
          aiScoreRef.current += pts;
          setAiScore(aiScoreRef.current);
          setAiFlash(`AI +${pts}`);
          pauseUntil = Date.now() + 900;
          if (flashTimer) window.clearTimeout(flashTimer);
          flashTimer = window.setTimeout(() => {
            setAiFlash(null);
            letters = [];
            setAiLetters([]);
          }, 820);
        }
      }
    }, stepMs);

    return () => {
      window.clearInterval(timer);
      if (flashTimer) window.clearTimeout(flashTimer);
    };
  }, [diff.aiSmartness, gameState, targetWord, tournamentMatch]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        removeLast();
        return;
      }
      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        clearGuess();
        return;
      }
      if (e.key === 's' || e.key === 'S') {
        e.preventDefault();
        shuffleAvailable();
        return;
      }
      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        skipWord();
        return;
      }
      if (/^[0-9]$/.test(e.key)) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        if (tiles[idx] && !tiles[idx].used) {
          e.preventDefault();
          pickTile(idx);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearGuess, pickTile, removeLast, shuffleAvailable, skipWord, tiles, togglePause]);

  return (
    <GameLayout
      gameId="worddash"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={solved >= 5}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Solved</p>
            <p className="font-mono text-base font-bold tabular-nums text-sky-500">{solved}</p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p className="font-mono text-base font-bold tabular-nums">{timeLeft}s</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-4 pt-1">
        {tournamentMatch && (
          <div className="w-full rounded-2xl bg-[#0D0A22] border border-purple-500/40 px-3.5 py-2.5 flex flex-col items-center gap-2 shadow-lg">
            <div className="w-full flex items-center justify-between text-xs font-bold">
              <span className="text-purple-300">🤖 {tournamentMatch.aiName}</span>
              {aiFlash ? (
                <span className="text-emerald-400 font-extrabold">{aiFlash}</span>
              ) : (
                <span className="text-slate-400 font-normal">Assembling word...</span>
              )}
            </div>
            <div className="flex flex-wrap justify-center gap-1.5">
              {targetWord.split('').map((_, idx) => {
                const ch = aiLetters[idx] ?? '';
                return (
                  <div
                    key={`ai-slot-${idx}`}
                    className={`w-7 h-8 rounded-lg flex items-center justify-center font-mono text-sm font-extrabold border ${
                      ch
                        ? 'bg-purple-600/80 border-purple-400 text-white'
                        : 'bg-slate-900/80 border-dashed border-purple-500/30 text-transparent'
                    }`}
                  >
                    {ch || '_'}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="text-center">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Streak {streak}× · Tap letters or type
          </p>
        </div>

        {/* Answer Slots */}
        <div
          className={`flex flex-wrap justify-center gap-2 p-4 rounded-3xl border transition-colors duration-200 w-full ${
            feedback === 'correct'
              ? 'bg-emerald-500/15 border-emerald-500 animate-tile-merge'
              : feedback === 'wrong'
                ? 'bg-rose-500/15 border-rose-500 animate-gem-shake'
                : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800'
          }`}
        >
          {targetWord.split('').map((_, idx) => {
            const tileIdx = pickedIndices[idx];
            const letter = tileIdx !== undefined ? tiles[tileIdx]?.char : '';
            return (
              <div
                key={idx}
                className={`w-10 h-12 sm:w-11 sm:h-13 rounded-xl flex items-center justify-center font-display text-xl font-extrabold border-2 transition-colors duration-150 ${
                  letter
                    ? 'bg-sky-600 border-sky-400 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-[#080D1B] border-dashed border-slate-300 dark:border-slate-700 text-slate-400'
                }`}
              >
                {letter ? (
                  <span key={`slot-${idx}-${tileIdx}`} className="animate-tile-spawn">
                    {letter}
                  </span>
                ) : (
                  ''
                )}
              </div>
            );
          })}
        </div>

        {/* Scrambled Letter Tiles */}
        <div className="flex flex-wrap justify-center gap-2.5">
          {tiles.map((tile, idx) => (
            <button
              key={idx}
              type="button"
              disabled={tile.used}
              onClick={() => pickTile(idx)}
              className={`relative min-w-[48px] min-h-[52px] px-3 rounded-2xl font-display text-xl font-extrabold transition-all duration-200 ease-out cursor-pointer touch-manipulation ${
                tile.used
                  ? 'bg-slate-200 dark:bg-slate-800/40 text-transparent border border-transparent scale-90 opacity-25 cursor-default'
                  : 'bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-700 hover:border-sky-500 hover:scale-105 active:scale-95 text-slate-900 dark:text-white shadow-md'
              }`}
            >
              {tile.char}
              {!tile.used && idx < 10 && (
                <span className="hidden sm:block absolute bottom-0.5 right-1.5 font-mono text-[9px] font-bold text-slate-400">
                  {idx === 9 ? 0 : idx + 1}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Action Row */}
        <div className="w-full grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={clearGuess}
            className="min-h-[46px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
          >
            <RotateCcw className="w-4 h-4" />
            Clear (A)
          </button>
          <button
            type="button"
            onClick={shuffleAvailable}
            className="min-h-[46px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
          >
            <Shuffle className="w-4 h-4" />
            Shuffle (S)
          </button>
          <button
            type="button"
            onClick={skipWord}
            className="min-h-[46px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
          >
            <SkipForward className="w-4 h-4" />
            Skip (W)
          </button>
        </div>
        <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
          Press 1–9 to pick tiles · X undo letter · Q pause
        </p>
      </div>
    </GameLayout>
  );
}
