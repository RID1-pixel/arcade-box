import { useCallback, useEffect, useRef, useState } from 'react';
import { Circle, X as XIcon } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DifficultyLevel, SessionRewardSummary } from '../../types';
import { getDifficultyConfig, getDifficultyMeta } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

type Mark = 'X' | 'O' | null;
type GameMode = 'vs-ai' | 'pvp';

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: Mark[]): { winner: 'X' | 'O' | 'DRAW' | null; line: number[] | null } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'DRAW', line: null };
  }
  return { winner: null, line: null };
}

function minimax(board: Mark[], isMax: boolean, depth: number): number {
  const { winner } = checkWinner(board);
  if (winner === 'O') return 10 - depth;
  if (winner === 'X') return depth - 10;
  if (winner === 'DRAW') return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = 'O';
        best = Math.max(best, minimax(board, false, depth + 1));
        board[i] = null;
      }
    }
    return best;
  } else {
    let best = Infinity;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = 'X';
        best = Math.min(best, minimax(board, true, depth + 1));
        board[i] = null;
      }
    }
    return best;
  }
}

function pickAiMove(board: Mark[], difficulty: DifficultyLevel): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
  if (empty.length === 0) return -1;

  const cfg = getDifficultyConfig(difficulty);

  if (difficulty !== 'easy' || Math.random() > 0.35) {
    for (const i of empty) {
      const test = [...board];
      test[i] = 'O';
      if (checkWinner(test).winner === 'O') return i;
    }
  }

  if (Math.random() < cfg.aiSmartness) {
    for (const i of empty) {
      const test = [...board];
      test[i] = 'X';
      if (checkWinner(test).winner === 'X') return i;
    }
  }

  if (Math.random() < cfg.aiMistakeChance) {
    return empty[Math.floor(Math.random() * empty.length)];
  }

  const scored = empty.map((i) => {
    const copy = [...board];
    copy[i] = 'O';
    return { idx: i, sc: minimax(copy, false, 0) };
  });
  scored.sort((a, b) => b.sc - a.sc);
  return scored[0].idx;
}

function buildLobbyBoard(xMask: number, oMask: number): Mark[] {
  const b: Mark[] = Array(9).fill(null);
  for (let i = 0; i < 9; i++) {
    if ((xMask & (1 << i)) !== 0) b[i] = 'X';
    else if ((oMask & (1 << i)) !== 0) b[i] = 'O';
  }
  return b;
}

export function TicTacToeGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const effectiveDiffLevel = lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty;
  const diffMeta = getDifficultyMeta(effectiveDiffLevel);
  const isLobby = Boolean(lobbyMatch);
  const myMark: 'X' | 'O' = lobbyMatch?.role === 'guest' ? 'O' : 'X';

  const [mode, setMode] = useState<GameMode>('vs-ai');
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [board, setBoard] = useState<Mark[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [round, setRound] = useState(1);
  const [xWins, setXWins] = useState(0);
  const [oWins, setOWins] = useState(0);
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [winLine, setWinLine] = useState<number[] | null>(null);
  const [roundBanner, setRoundBanner] = useState<string | null>(null);
  const [cursor, setCursor] = useState(4);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const lockRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const aiScoreRef = useRef(0);
  const sessionRecordedRef = useRef(false);
  const roundStarterRef = useRef<'X' | 'O'>('X');

  // Lobby live sync refs
  const myMaskRef = useRef(0);
  const oppMaskRef = useRef(0);
  const roundResolvedRef = useRef(0);
  const scoreRef = useRef(0);
  const xWinsRef = useRef(0);
  const oWinsRef = useRef(0);
  const roundRef = useRef(1);

  useEffect(() => {
    if (isLobby) {
      setMode('pvp');
    } else if (tournamentMatch) {
      setMode('vs-ai');
    }
  }, [isLobby, tournamentMatch]);

  const clearPending = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => () => clearPending(), []);

  const finishMatch = useCallback(
    (finalScore: number, finalXWins: number, finalOWins: number) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      const won = isLobby
        ? myMark === 'X'
          ? finalXWins >= finalOWins
          : finalOWins >= finalXWins
        : finalXWins >= finalOWins;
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
        gameId: 'tictactoe',
        score: finalScore,
        won,
      });
      setRewardSummary(summary);
    },
    [isLobby, myMark, recordGameSession]
  );

  const scheduleAiMoveRef = useRef<
    (b: Mark[], sc: number, xW: number, oW: number, rnd: number) => void
  >(() => {});

  const resolveBoard = useCallback(
    (nextBoard: Mark[], currentScore: number, curX: number, curO: number, curRound: number) => {
      const { winner, line } = checkWinner(nextBoard);
      if (!winner) return false;
      if (isLobby && roundResolvedRef.current === curRound) return true;
      roundResolvedRef.current = curRound;

      lockRef.current = true;
      setWinLine(line);

      let nextScore = currentScore;
      let nextX = curX;
      let nextO = curO;

      if (winner === 'X') {
        nextX += 1;
        if (isLobby) {
          nextScore += myMark === 'X' ? 120 : 25;
          setRoundBanner(myMark === 'X' ? 'Blue (X) Wins the Round!' : 'Host (X) Wins the Round!');
          if (myMark === 'X') {
            haptics.win();
            sound.playMatch();
          } else {
            haptics.error();
            sound.playError();
          }
        } else {
          const diffBonus =
            effectiveDiffLevel === 'terrible'
              ? 170
              : effectiveDiffLevel === 'difficult'
                ? 145
                : effectiveDiffLevel === 'medium'
                  ? 115
                  : 95;
          nextScore += mode === 'vs-ai' ? diffBonus : 100;
          aiScoreRef.current += 15;
          setRoundBanner('X Wins the Round!');
          haptics.win();
          sound.playMatch();
        }
      } else if (winner === 'O') {
        nextO += 1;
        if (isLobby) {
          nextScore += myMark === 'O' ? 120 : 25;
          setRoundBanner(myMark === 'O' ? 'Red (O) Wins the Round!' : 'Challenger (O) Wins the Round!');
          if (myMark === 'O') {
            haptics.win();
            sound.playMatch();
          } else {
            haptics.error();
            sound.playError();
          }
        } else {
          nextScore += mode === 'pvp' ? 60 : 15;
          aiScoreRef.current += 120;
          setRoundBanner(mode === 'pvp' ? 'O Wins the Round!' : 'AI Wins the Round!');
          haptics.error();
          sound.playError();
        }
      } else {
        nextScore += 50;
        aiScoreRef.current += 40;
        setRoundBanner('Draw Round!');
        haptics.tap();
        sound.playTap();
      }

      xWinsRef.current = nextX;
      oWinsRef.current = nextO;
      scoreRef.current = nextScore;
      setXWins(nextX);
      setOWins(nextO);
      setScore(nextScore);
      setAiScore(aiScoreRef.current);

      if (isLobby) {
        reportLobbyLive(
          {
            x: myMaskRef.current,
            y: curRound,
            x2: myMark === 'X' ? nextX : nextO,
            y2: 1,
            p: Math.min(100, myMark === 'X' ? nextX : nextO),
            t: nextScore,
          },
          true
        );
      }

      timerRef.current = window.setTimeout(() => {
        if (curRound >= 3) {
          finishMatch(nextScore, nextX, nextO);
        } else {
          const nextRoundNum = curRound + 1;
          const nextStarter: 'X' | 'O' = isLobby
            ? nextRoundNum === 2
              ? 'O'
              : 'X'
            : roundStarterRef.current === 'X'
              ? 'O'
              : 'X';
          roundStarterRef.current = nextStarter;
          roundRef.current = nextRoundNum;
          myMaskRef.current = 0;
          oppMaskRef.current = 0;
          const freshBoard: Mark[] = Array(9).fill(null);
          setRound(nextRoundNum);
          setBoard(freshBoard);
          setWinLine(null);
          setRoundBanner(null);
          setTurn(nextStarter);
          if (isLobby) {
            lockRef.current = false;
            reportLobbyLive(
              {
                x: 0,
                y: nextRoundNum,
                x2: myMark === 'X' ? nextX : nextO,
                y2: 0,
                p: Math.min(100, myMark === 'X' ? nextX : nextO),
                t: nextScore,
              },
              true
            );
          } else if (mode === 'vs-ai' && nextStarter === 'O') {
            scheduleAiMoveRef.current(freshBoard, nextScore, nextX, nextO, nextRoundNum);
          } else {
            lockRef.current = false;
          }
        }
      }, 950);

      return true;
    },
    [effectiveDiffLevel, finishMatch, isLobby, mode, myMark, reportLobbyLive]
  );

  const scheduleAiMove = useCallback(
    (boardState: Mark[], curScore: number, curX: number, curO: number, curRound: number) => {
      if (isLobby) return;
      setTurn('O');
      lockRef.current = true;
      timerRef.current = window.setTimeout(() => {
        const aiIdx = pickAiMove(boardState, effectiveDiffLevel);
        if (aiIdx >= 0) {
          const afterAi = [...boardState];
          afterAi[aiIdx] = 'O';
          setBoard(afterAi);
          sound.playMove();
          const aiEnded = resolveBoard(afterAi, curScore, curX, curO, curRound);
          if (!aiEnded) {
            setTurn('X');
            lockRef.current = false;
          }
        } else {
          lockRef.current = false;
        }
      }, 340);
    },
    [effectiveDiffLevel, isLobby, resolveBoard]
  );

  scheduleAiMoveRef.current = scheduleAiMove;

  const startGame = useCallback(() => {
    clearPending();
    lockRef.current = false;
    sessionRecordedRef.current = false;
    aiScoreRef.current = 0;
    myMaskRef.current = 0;
    oppMaskRef.current = 0;
    roundResolvedRef.current = 0;
    scoreRef.current = 0;
    xWinsRef.current = 0;
    oWinsRef.current = 0;
    roundRef.current = 1;

    const firstStarter: 'X' | 'O' = isLobby ? 'X' : Math.random() < 0.5 ? 'X' : 'O';
    roundStarterRef.current = firstStarter;
    const freshBoard: Mark[] = Array(9).fill(null);
    setBoard(freshBoard);
    setTurn(firstStarter);
    setRound(1);
    setXWins(0);
    setOWins(0);
    setScore(0);
    setAiScore(0);
    setWinLine(null);
    setRoundBanner(
      isLobby
        ? myMark === 'X'
          ? 'Your Turn First (Blue X)!'
          : `${lobbyMatch?.opponentName ?? 'Host'} (Blue X) Goes First!`
        : `${firstStarter === 'X' ? 'X' : mode === 'pvp' ? 'O' : 'AI (O)'} Starts First!`
    );
    setRewardSummary(null);
    sound.playTap();
    setGameState('PLAYING');

    if (isLobby) {
      reportLobbyLive({ x: 0, y: 1, x2: 0, y2: 0, p: 0, t: 0 }, true);
      timerRef.current = window.setTimeout(() => setRoundBanner(null), 800);
    } else if (mode === 'vs-ai' && firstStarter === 'O') {
      lockRef.current = true;
      timerRef.current = window.setTimeout(() => {
        setRoundBanner(null);
        scheduleAiMove(freshBoard, 0, 0, 0, 1);
      }, 650);
    } else {
      timerRef.current = window.setTimeout(() => setRoundBanner(null), 700);
    }
  }, [isLobby, lobbyMatch?.opponentName, mode, myMark, reportLobbyLive, scheduleAiMove]);

  // Apply live opponent placements on the shared 3x3 board in Multiplayer Lobby
  const oppLive = lobbyMatch?.opponentLive ?? null;
  useEffect(() => {
    if (!isLobby || gameState !== 'PLAYING' || !oppLive) return;
    const oppRound = Math.round(oppLive.y);
    if (oppRound !== roundRef.current) return;
    if (roundResolvedRef.current === roundRef.current) return;

    const incomingOppMask = Math.max(0, Math.round(oppLive.x)) & 511;
    if (incomingOppMask === oppMaskRef.current) return;
    oppMaskRef.current = incomingOppMask;

    const xMask = myMark === 'X' ? myMaskRef.current : incomingOppMask;
    const oMask = myMark === 'O' ? myMaskRef.current : incomingOppMask;
    const mergedBoard = buildLobbyBoard(xMask, oMask);
    setBoard(mergedBoard);
    sound.playMove();
    haptics.tap();

    const ended = resolveBoard(
      mergedBoard,
      scoreRef.current,
      xWinsRef.current,
      oWinsRef.current,
      roundRef.current
    );
    if (!ended) {
      const starter: 'X' | 'O' = roundRef.current === 2 ? 'O' : 'X';
      const moveCount = mergedBoard.filter((c) => c !== null).length;
      const nextTurn: 'X' | 'O' = moveCount % 2 === 0 ? starter : starter === 'X' ? 'O' : 'X';
      setTurn(nextTurn);
    }
  }, [gameState, isLobby, myMark, oppLive, resolveBoard]);

  // Periodic heartbeat while playing in lobby so dropped snapshots heal cleanly
  useEffect(() => {
    if (!isLobby || gameState !== 'PLAYING') return;
    const id = window.setInterval(() => {
      reportLobbyLive({
        x: myMaskRef.current,
        y: roundRef.current,
        x2: myMark === 'X' ? xWinsRef.current : oWinsRef.current,
        y2: roundResolvedRef.current === roundRef.current ? 1 : 0,
        p: Math.min(100, myMark === 'X' ? xWinsRef.current : oWinsRef.current),
        t: scoreRef.current,
      });
    }, 350);
    return () => window.clearInterval(id);
  }, [gameState, isLobby, myMark, reportLobbyLive]);

  const placeMark = useCallback(
    (idx: number) => {
      if (gameState !== 'PLAYING' || lockRef.current) return;
      if (board[idx] !== null) return;

      if (isLobby) {
        if (turn !== myMark) return;
        const nextMyMask = myMaskRef.current | (1 << idx);
        myMaskRef.current = nextMyMask;
        const xMask = myMark === 'X' ? nextMyMask : oppMaskRef.current;
        const oMask = myMark === 'O' ? nextMyMask : oppMaskRef.current;
        const nextBoard = buildLobbyBoard(xMask, oMask);
        setBoard(nextBoard);
        haptics.tap();
        sound.playTap();

        reportLobbyLive(
          {
            x: nextMyMask,
            y: roundRef.current,
            x2: myMark === 'X' ? xWinsRef.current : oWinsRef.current,
            y2: 0,
            p: Math.min(100, myMark === 'X' ? xWinsRef.current : oWinsRef.current),
            t: scoreRef.current,
          },
          true
        );

        const ended = resolveBoard(
          nextBoard,
          scoreRef.current,
          xWinsRef.current,
          oWinsRef.current,
          roundRef.current
        );
        if (!ended) {
          setTurn(myMark === 'X' ? 'O' : 'X');
        }
        return;
      }

      if (mode !== 'pvp' && turn === 'O') return;

      const nextBoard = [...board];
      nextBoard[idx] = turn;
      setBoard(nextBoard);
      haptics.tap();
      sound.playTap();

      const ended = resolveBoard(nextBoard, score, xWins, oWins, round);
      if (ended) return;

      if (mode === 'pvp') {
        setTurn(turn === 'X' ? 'O' : 'X');
      } else {
        scheduleAiMove(nextBoard, score, xWins, oWins, round);
      }
    },
    [board, gameState, isLobby, mode, myMark, oWins, reportLobbyLive, resolveBoard, round, scheduleAiMove, score, turn, xWins]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameState !== 'PLAYING') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCursor((c) => (c + 1) % 9);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCursor((c) => (c + 8) % 9);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setCursor((c) => (c + 3) % 9);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setCursor((c) => (c + 6) % 9);
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        placeMark(cursor);
      } else if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        placeMark(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cursor, gameState, placeMark]);

  const wonMatch = isLobby
    ? myMark === 'X'
      ? xWins >= oWins
      : oWins >= xWins
    : xWins >= oWins;

  const turnStatusLabel = isLobby
    ? turn === myMark
      ? `Your Turn (${myMark === 'X' ? 'Blue X' : 'Red O'})`
      : `Waiting for ${lobbyMatch?.opponentName ?? 'Opponent'} (${turn === 'X' ? 'Blue X' : 'Red O'})...`
    : turn === 'X'
      ? "Player X's Turn"
      : mode === 'pvp'
        ? "Player O's Turn"
        : 'AI Thinking...';

  return (
    <GameLayout
      gameId="tictactoe"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !isLobby ? aiScore : undefined}
      tournamentOutcome={
        tournamentMatch && !isLobby
          ? xWins > oWins
            ? 'player'
            : oWins > xWins
              ? 'ai'
              : 'draw'
          : undefined
      }
      won={wonMatch}
      supportsPause={false}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onRestart={startGame}
      setupContent={
        !tournamentMatch && !isLobby ? (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Game Mode (3-Round Match)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'vs-ai' as GameMode, label: `VS AI (${diffMeta.display})` },
                { id: 'pvp' as GameMode, label: '2 Players (Pass & Play)' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    haptics.tap();
                    sound.playTap();
                    setMode(m.id);
                  }}
                  className={`min-h-[42px] px-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                    mode === m.id
                      ? 'bg-violet-600 border-violet-500 text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        ) : undefined
      }
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Round</p>
            <p className="font-mono text-base font-bold tabular-nums">{round}/3</p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">X vs O</p>
            <p className="font-mono text-base font-bold tabular-nums">
              <span className="text-blue-400">{xWins}</span> -{' '}
              <span className="text-red-400">{oWins}</span>
            </p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-4">
        <div className="h-7 flex items-center justify-center">
          {roundBanner ? (
            <span className="px-3.5 py-1 rounded-xl bg-blue-600 text-white text-xs font-bold animate-arcade-pop">
              {roundBanner}
            </span>
          ) : (
            <span
              key={`${turn}-${round}`}
              className={`text-sm font-semibold animate-screen-reveal ${
                isLobby
                  ? turn === myMark
                    ? myMark === 'X'
                      ? 'text-blue-400'
                      : 'text-red-400'
                    : 'text-slate-400'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {turnStatusLabel}
            </span>
          )}
        </div>

        <div className="w-full max-w-[324px] aspect-square p-3 rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 shadow-xl grid grid-cols-3 gap-2.5">
          {board.map((cell, idx) => {
            const isWinCell = winLine?.includes(idx);
            const canTap = !cell && !lockRef.current && (!isLobby || turn === myMark);
            return (
              <button
                key={idx}
                type="button"
                onClick={() => placeMark(idx)}
                className={`rounded-2xl border flex items-center justify-center transition-all duration-150 ${
                  canTap ? 'cursor-pointer hover:border-blue-500/50 active:scale-95' : 'cursor-default'
                } touch-manipulation ${
                  isWinCell
                    ? 'bg-emerald-500/20 border-emerald-400 animate-win-cell'
                    : 'bg-slate-100 dark:bg-[#070B17] border-slate-200 dark:border-slate-800'
                } ${cursor === idx ? 'ring-1 ring-blue-500/40' : ''}`}
                aria-label={`Square ${idx + 1}${cell ? ` ${cell}` : ''}`}
              >
                {cell === 'X' && (
                  <XIcon
                    className={`w-12 h-12 stroke-[3] animate-tile-spawn ${
                      isLobby ? 'text-blue-400' : 'text-sky-400'
                    }`}
                  />
                )}
                {cell === 'O' && (
                  <Circle
                    className={`w-11 h-11 stroke-[3] animate-tile-spawn ${
                      isLobby ? 'text-red-400' : 'text-pink-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {isLobby
            ? `You are ${myMark === 'X' ? 'Blue X (Host)' : 'Red O (Challenger)'} • Live Shared Board`
            : 'Tap any square or press 1–9 / Arrows + Z'}
        </p>
      </div>
    </GameLayout>
  );
}
