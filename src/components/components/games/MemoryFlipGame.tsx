import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Compass,
  Crown,
  Diamond,
  Flame,
  Heart,
  Hexagon,
  Moon,
  Rocket,
  Shield,
  Star,
  Zap,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';
import { createSeededRng } from '../../utils/seededRng';

type Difficulty = 'easy' | 'medium' | 'hard';

const DIFFICULTIES: Record<
  Difficulty,
  { label: string; pairs: number; cols: number; desc: string }
> = {
  easy: { label: 'Easy', pairs: 6, cols: 3, desc: '3×4 · 6 Pairs' },
  medium: { label: 'Medium', pairs: 8, cols: 4, desc: '4×4 · 8 Pairs' },
  hard: { label: 'Hard', pairs: 12, cols: 4, desc: '4×6 · 12 Pairs' },
};

const SYMBOLS = [
  { id: 'rocket', icon: Rocket, color: '#38BDF8' },
  { id: 'crown', icon: Crown, color: '#FBBF24' },
  { id: 'flame', icon: Flame, color: '#F97316' },
  { id: 'diamond', icon: Diamond, color: '#60A5FA' },
  { id: 'zap', icon: Zap, color: '#A855F7' },
  { id: 'shield', icon: Shield, color: '#10B981' },
  { id: 'star', icon: Star, color: '#FACC15' },
  { id: 'heart', icon: Heart, color: '#F43F5E' },
  { id: 'compass', icon: Compass, color: '#2DD4BF' },
  { id: 'moon', icon: Moon, color: '#818CF8' },
  { id: 'hexagon', icon: Hexagon, color: '#EC4899' },
  { id: 'anchor', icon: Anchor, color: '#34D399' },
];

interface CardItem {
  uid: number;
  symbolId: string;
  matched: boolean;
}

function buildDeck(pairs: number, rng: () => number = Math.random): CardItem[] {
  const chosen = SYMBOLS.slice(0, pairs);
  const deck: CardItem[] = [];
  chosen.forEach((sym, idx) => {
    deck.push({ uid: idx * 2, symbolId: sym.id, matched: false });
    deck.push({ uid: idx * 2 + 1, symbolId: sym.id, matched: false });
  });
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function getMatchedMask(list: CardItem[]): number {
  let mask = 0;
  for (let i = 0; i < list.length && i < 24; i++) {
    if (list[i].matched) mask |= 1 << i;
  }
  return mask;
}

export function MemoryFlipGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const diff = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);

  const [difficulty, setDifficulty] = useState<Difficulty>('medium');
  const effectiveDifficulty: Difficulty = tournamentMatch?.level
    ? tournamentMatch.level === 1
      ? 'easy'
      : tournamentMatch.level === 3
        ? 'hard'
        : 'medium'
    : lobbyMatch
      ? 'medium'
      : difficulty;
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [cards, setCards] = useState<CardItem[]>([]);
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [turn, setTurn] = useState<'player' | 'ai'>('player');
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiBanner, setAiBanner] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [mismatchIndices, setMismatchIndices] = useState<number[]>([]);
  const [cursorIndex, setCursorIndex] = useState<number | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const lockRef = useRef(false);
  const mismatchTimerRef = useRef<number | null>(null);
  const aiTimersRef = useRef<number[]>([]);
  const aiMemoryRef = useRef<Map<number, string>>(new Map());
  const aiStreakRef = useRef(0);
  const aiScoreRef = useRef(0);
  const scoreRef = useRef(0);
  const elapsedRef = useRef(0);
  const movesRef = useRef(0);
  const sessionRecordedRef = useRef(false);

  scoreRef.current = score;
  elapsedRef.current = elapsed;
  movesRef.current = moves;

  const clearTimers = useCallback(() => {
    if (mismatchTimerRef.current) {
      window.clearTimeout(mismatchTimerRef.current);
      mismatchTimerRef.current = null;
    }
    aiTimersRef.current.forEach((id) => window.clearTimeout(id));
    aiTimersRef.current = [];
  }, []);

  const startGame = useCallback(() => {
    clearTimers();
    lockRef.current = false;
    sessionRecordedRef.current = false;
    aiMemoryRef.current.clear();
    aiStreakRef.current = 0;
    aiScoreRef.current = 0;
    const cfg = DIFFICULTIES[effectiveDifficulty];
    const rng = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:memoryflip:${lobbyMatch.matchRound}`)
      : Math.random;
    const deck = buildDeck(cfg.pairs, rng);
    setCards(deck);
    setTurn('player');
    setMoves(0);
    setElapsed(0);
    setScore(0);
    setAiScore(0);
    setAiBanner(null);
    setStreak(0);
    setMismatchIndices([]);
    setCursorIndex(null);
    setRewardSummary(null);
    if (lobbyMatch) {
      reportLobbyLive({ x: -1, y: -1, p: 0, t: 0 }, true);
    }
    sound.playTap();
    setGameState('PLAYING');
    if (diff.level === 'easy') {
      lockRef.current = true;
      setFlippedIndices(deck.map((_, i) => i));
      mismatchTimerRef.current = window.setTimeout(() => {
        setFlippedIndices([]);
        lockRef.current = false;
      }, 1100);
    } else {
      setFlippedIndices([]);
    }
  }, [clearTimers, diff.level, effectiveDifficulty, lobbyMatch, reportLobbyLive]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const timer = window.setInterval(() => {
      setElapsed((t) => t + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [gameState]);

  const completeDeck = useCallback(
    (finalPlayerScore: number, totalMoves: number) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      const timeBonus = Math.max(0, 300 - elapsedRef.current * 4);
      const finalScore = finalPlayerScore + timeBonus;
      setScore(finalScore);
      if (lobbyMatch) {
        reportLobbyLive({ x: -1, y: -1, p: (1 << (cards.length || 16)) - 1, t: finalScore }, true);
      }
      const won = lobbyMatch
        ? finalScore >= lobbyMatch.opponentScore
        : tournamentMatch
          ? finalScore >= aiScoreRef.current
          : true;
      if (won) {
        haptics.win();
        sound.playCrowdCheer('win');
      } else {
        haptics.error();
        sound.playGameOver();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'memoryflip',
        score: finalScore,
        won,
        durationSeconds: elapsedRef.current,
        metrics: {
          memoryDifficulty: effectiveDifficulty,
          memoryMoves: totalMoves,
        },
      });
      setRewardSummary(summary);
    },
    [cards.length, effectiveDifficulty, lobbyMatch, recordGameSession, reportLobbyLive, tournamentMatch]
  );

  // Visible AI rival turn on the shared card grid in tournament mode (disabled in lobby PvP)
  useEffect(() => {
    if (!tournamentMatch || lobbyMatch || gameState !== 'PLAYING' || turn !== 'ai') return;
    const unmatched = cards.map((c, idx) => (!c.matched ? idx : -1)).filter((i) => i >= 0);
    if (unmatched.length < 2) return;

    lockRef.current = true;
    setAiBanner(`🤖 ${tournamentMatch.aiName}'s Turn...`);

    // Check AI memory for a known pair
    const bySymbol = new Map<string, number[]>();
    for (const idx of unmatched) {
      const sym = aiMemoryRef.current.get(idx);
      if (sym) {
        const list = bySymbol.get(sym) ?? [];
        list.push(idx);
        bySymbol.set(sym, list);
      }
    }

    let firstPick: number | null = null;
    let knownSecond: number | null = null;
    for (const [, indices] of bySymbol.entries()) {
      if (indices.length >= 2 && Math.random() < diff.aiSmartness + 0.12) {
        firstPick = indices[0];
        knownSecond = indices[1];
        break;
      }
    }

    if (firstPick === null) {
      firstPick = unmatched[Math.floor(Math.random() * unmatched.length)];
    }

    const chosenFirst = firstPick;
    const t1 = window.setTimeout(() => {
      if (sessionRecordedRef.current) return;
      sound.playTap();
      setFlippedIndices([chosenFirst]);
      const firstSym = cards[chosenFirst].symbolId;
      if (Math.random() < diff.aiSmartness + 0.15) {
        aiMemoryRef.current.set(chosenFirst, firstSym);
      }

      // After seeing first card, see if AI remembers its partner
      let secondPick = knownSecond;
      if (secondPick === null) {
        for (const idx of unmatched) {
          if (idx !== chosenFirst && aiMemoryRef.current.get(idx) === firstSym) {
            if (Math.random() < diff.aiSmartness + 0.1) {
              secondPick = idx;
              break;
            }
          }
        }
      }
      if (secondPick === null) {
        const pool = unmatched.filter((i) => i !== chosenFirst);
        secondPick = pool[Math.floor(Math.random() * pool.length)];
      }
      const chosenSecond = secondPick;

      const t2 = window.setTimeout(() => {
        if (sessionRecordedRef.current) return;
        sound.playTap();
        setFlippedIndices([chosenFirst, chosenSecond]);
        const secondSym = cards[chosenSecond].symbolId;
        if (Math.random() < diff.aiSmartness + 0.15) {
          aiMemoryRef.current.set(chosenSecond, secondSym);
        }

        const t3 = window.setTimeout(() => {
          if (sessionRecordedRef.current) return;
          if (firstSym === secondSym) {
            aiStreakRef.current += 1;
            const pts = 100 + (aiStreakRef.current - 1) * 35;
            aiScoreRef.current += pts;
            setAiScore(aiScoreRef.current);
            setAiBanner(`🤖 Matched! +${pts}`);
            sound.playMatch();

            const updated = cards.map((c, idx) =>
              idx === chosenFirst || idx === chosenSecond ? { ...c, matched: true } : c
            );
            setCards(updated);
            setFlippedIndices([]);

            if (updated.every((c) => c.matched)) {
              lockRef.current = false;
              completeDeck(scoreRef.current, movesRef.current);
            } else {
              // AI stays on turn! Re-trigger via brief state toggle or keep turn='ai' since cards changed
              lockRef.current = false;
            }
          } else {
            aiStreakRef.current = 0;
            setFlippedIndices([]);
            setAiBanner(null);
            setTurn('player');
            lockRef.current = false;
          }
        }, 560);
        aiTimersRef.current.push(t3);
      }, 420);
      aiTimersRef.current.push(t2);
    }, 420);

    aiTimersRef.current.push(t1);
    return () => {
      aiTimersRef.current.forEach((id) => window.clearTimeout(id));
      aiTimersRef.current = [];
    };
  }, [cards, completeDeck, diff.aiSmartness, gameState, lobbyMatch, tournamentMatch, turn]);

  const handleCardFlip = useCallback(
    (index: number) => {
      if (gameState !== 'PLAYING' || lockRef.current || turn !== 'player') return;
      const card = cards[index];
      if (!card || card.matched || flippedIndices.includes(index)) return;

      haptics.tap();
      sound.playTap();
      if (tournamentMatch && !lobbyMatch && Math.random() < diff.aiSmartness + 0.12) {
        aiMemoryRef.current.set(index, card.symbolId);
      }

      const nextFlipped = [...flippedIndices, index];
      setFlippedIndices(nextFlipped);

      if (lobbyMatch && nextFlipped.length === 1) {
        reportLobbyLive(
          {
            x: nextFlipped[0],
            y: -1,
            p: getMatchedMask(cards),
            t: score,
          },
          true
        );
      }

      if (nextFlipped.length === 2) {
        lockRef.current = true;
        const nextMoves = moves + 1;
        setMoves(nextMoves);

        const [firstIdx, secondIdx] = nextFlipped;
        const firstCard = cards[firstIdx];
        const secondCard = cards[secondIdx];

        if (firstCard.symbolId === secondCard.symbolId) {
          const nextStreak = streak + 1;
          const matchPoints = 100 + (nextStreak - 1) * 35;
          const nextScore = score + matchPoints;
          setStreak(nextStreak);
          setScore(nextScore);

          const updatedCards = cards.map((c, idx) =>
            idx === firstIdx || idx === secondIdx ? { ...c, matched: true } : c
          );
          setCards(updatedCards);
          setFlippedIndices([]);
          lockRef.current = false;

          if (lobbyMatch) {
            reportLobbyLive(
              {
                x: -1,
                y: -1,
                p: getMatchedMask(updatedCards),
                t: nextScore,
              },
              true
            );
          }

          const allMatched = updatedCards.every((c) => c.matched);
          if (allMatched) {
            completeDeck(nextScore, nextMoves);
          } else {
            haptics.score();
            sound.playMatch();
          }
        } else {
          if (lobbyMatch) {
            reportLobbyLive(
              {
                x: firstIdx,
                y: secondIdx,
                p: getMatchedMask(cards),
                t: score,
              },
              true
            );
          }
          setStreak(0);
          setMismatchIndices([firstIdx, secondIdx]);
          haptics.tick();
          const holdMs = Math.max(420, Math.round(680 * diff.timerScale));
          mismatchTimerRef.current = window.setTimeout(() => {
            setMismatchIndices([]);
            setFlippedIndices([]);
            if (lobbyMatch) {
              reportLobbyLive(
                {
                  x: -1,
                  y: -1,
                  p: getMatchedMask(cards),
                  t: score,
                },
                true
              );
            }
            if (tournamentMatch && !lobbyMatch) {
              setTurn('ai');
            } else {
              lockRef.current = false;
            }
          }, holdMs);
        }
      }
    },
    [
      cards,
      completeDeck,
      diff.aiSmartness,
      diff.timerScale,
      flippedIndices,
      gameState,
      lobbyMatch,
      moves,
      reportLobbyLive,
      score,
      streak,
      tournamentMatch,
      turn,
    ]
  );

  // Keyboard navigation support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING' && gameState !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (gameState !== 'PLAYING') return;

      const cols = DIFFICULTIES[effectiveDifficulty].cols;
      const total = cards.length;
      if (total === 0) return;

      const cur = cursorIndex ?? 0;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCursorIndex((cur + 1) % total);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCursorIndex((cur - 1 + total) % total);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCursorIndex((cur + cols) % total);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCursorIndex((cur - cols + total) % total);
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        handleCardFlip(cur);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cards.length, cursorIndex, effectiveDifficulty, gameState, handleCardFlip, togglePause]);

  const cols = DIFFICULTIES[effectiveDifficulty].cols;

  return (
    <GameLayout
      gameId="memoryflip"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : tournamentMatch ? score >= aiScore : true}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      setupContent={
        tournamentMatch || lobbyMatch ? undefined : (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Difficulty
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(DIFFICULTIES) as Difficulty[]).map((key) => {
                const item = DIFFICULTIES[key];
                const active = difficulty === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      sound.playTap();
                      setDifficulty(key);
                    }}
                    className={`py-2.5 px-2 rounded-xl border text-center transition-all cursor-pointer ${
                      active
                        ? 'bg-blue-600 border-blue-500 text-white shadow-md shadow-blue-600/20'
                        : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-500/40'
                    }`}
                  >
                    <div className="text-xs font-bold">{item.label}</div>
                    <div
                      className={`text-[10px] mt-0.5 ${
                        active ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.pairs} pairs
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )
      }
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Moves</p>
            <p className="font-mono text-base font-bold tabular-nums">{moves}</p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p className="font-mono text-base font-bold tabular-nums">{elapsed}s</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2 min-h-0">
        {lobbyMatch && (
          <div className="h-6 flex items-center justify-center shrink-0">
            <span
              className={`px-3 py-0.5 rounded-full text-[11px] font-bold border ${
                lobbyMatch.role === 'host'
                  ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                  : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
              }`}
            >
              Race {lobbyMatch.opponentName} Live — Same Shuffled Deck
            </span>
          </div>
        )}

        {tournamentMatch && !lobbyMatch && (
          <div className="h-6 flex items-center justify-center shrink-0">
            <span
              key={`${turn}-${aiBanner ?? ''}`}
              className={`px-3 py-0.5 rounded-full text-xs font-bold border animate-screen-reveal ${
                turn === 'ai'
                  ? 'bg-purple-500/15 border-purple-500/40 text-purple-300'
                  : 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
              }`}
            >
              {turn === 'ai' ? aiBanner ?? `🤖 ${tournamentMatch.aiName}'s Turn...` : 'Your Turn — Pick 2 Cards'}
            </span>
          </div>
        )}

        <div
          className={`w-full grid ${effectiveDifficulty === 'hard' ? 'max-w-[300px] sm:max-w-[332px] gap-1.5 sm:gap-2' : 'max-w-[340px] gap-2.5'}`}
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {cards.map((card, index) => {
            const isFlipped = card.matched || flippedIndices.includes(index);
            const isAiCard = !lobbyMatch && turn === 'ai' && flippedIndices.includes(index);
            const oppLive = lobbyMatch?.opponentLive;
            const isOppPeeking = Boolean(
              lobbyMatch && oppLive && (oppLive.x === index || oppLive.y === index)
            );
            const isOppMatched = Boolean(
              lobbyMatch && oppLive && index < 24 && ((oppLive.p ?? 0) & (1 << index)) !== 0
            );
            const oppIsBlue = lobbyMatch?.role === 'guest';
            const isMismatch = mismatchIndices.includes(index);
            const sym = SYMBOLS.find((s) => s.id === card.symbolId) ?? SYMBOLS[0];
            const Icon = sym.icon;
            const isFocused = cursorIndex === index;

            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleCardFlip(index)}
                className={`relative aspect-square ${effectiveDifficulty === 'hard' ? 'min-h-[46px]' : 'min-h-[56px]'} perspective-1000 cursor-pointer touch-manipulation rounded-2xl focus-visible:outline-none transition-transform duration-150 active:scale-95 ${
                  isFocused ? 'ring-2 ring-blue-400 ring-offset-2 ring-offset-slate-950' : ''
                } ${isAiCard ? 'ring-3 ring-purple-400 ring-offset-2 ring-offset-slate-950' : ''} ${
                  isOppPeeking
                    ? oppIsBlue
                      ? 'ring-3 ring-sky-400 ring-offset-2 ring-offset-slate-950'
                      : 'ring-3 ring-rose-500 ring-offset-2 ring-offset-slate-950'
                    : ''
                } ${
                  isMismatch ? 'animate-gem-shake' : ''
                }`}
                aria-label={isFlipped ? sym.id : `Hidden card ${index + 1}`}
              >
                <div
                  className={`relative w-full h-full transition-transform duration-300 ease-out transform-style-3d ${
                    isFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Card Back */}
                  <div className="absolute inset-0 backface-hidden rounded-2xl bg-white dark:bg-[#0E162B] border border-slate-200 dark:border-slate-700/80 flex items-center justify-center shadow-sm hover:border-blue-500/50 transition-colors">
                    <div
                      className={`w-6 h-6 rounded-lg border-2 ${
                        isOppMatched
                          ? oppIsBlue
                            ? 'border-sky-400 bg-sky-500/25'
                            : 'border-rose-400 bg-rose-500/25'
                          : 'border-blue-500/35 bg-blue-500/10'
                      }`}
                    />
                  </div>

                  {/* Card Front */}
                  <div
                    className={`absolute inset-0 backface-hidden rotate-y-180 rounded-2xl flex items-center justify-center border shadow-md transition-colors ${
                      card.matched
                        ? 'bg-emerald-500/15 border-emerald-500/50 animate-tile-merge'
                        : isAiCard
                          ? 'bg-purple-950/90 border-purple-400'
                          : 'bg-slate-900 border-blue-500/50'
                    }`}
                  >
                    <Icon
                      className="w-7 h-7 sm:w-8 sm:h-8"
                      style={{ color: sym.color }}
                      strokeWidth={2.2}
                    />
                  </div>
                </div>
                {isOppMatched && (
                  <span
                    className={`absolute top-1 right-1 w-2.5 h-2.5 rounded-full border border-white/80 z-20 ${
                      oppIsBlue ? 'bg-sky-400' : 'bg-rose-500'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {streak > 1 ? `Combo streak: ${streak}x` : 'Tap any two cards to match pairs'}
        </p>
      </div>
    </GameLayout>
  );
}
