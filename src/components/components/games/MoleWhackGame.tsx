import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { createSeededRng } from '../../utils/seededRng';
import { GameLayout, PlayState } from './GameLayout';

const ROUND_SECONDS = 30;
const HOLES = 9;

type PopKind = 'empty' | 'blue' | 'pink' | 'gold' | 'bomb';

interface HoleState {
  kind: PopKind;
  expiresAt: number;
}

interface WhackFeedback {
  idx: number;
  text: string;
  tone: 'good' | 'gold' | 'bad' | 'miss';
  id: number;
}

function MoleCharacter({ kind }: { kind: Exclude<PopKind, 'empty'> }) {
  if (kind === 'bomb') {
    return (
      <svg viewBox="0 0 80 76" className="w-16 h-16 drop-shadow-md" aria-hidden="true">
        {/* Lit fuse spark */}
        <path d="M40 16 Q46 7 53 10" stroke="#F59E0B" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="55" cy="9" r="4.5" fill="#FDE047" />
        <circle cx="55" cy="9" r="2.2" fill="#EF4444" />
        {/* Fuse cap */}
        <rect x="34" y="15" width="12" height="7" rx="2" fill="#475569" />
        {/* Bomb body */}
        <circle cx="40" cy="46" r="24" fill="#1E293B" stroke="#EF4444" strokeWidth="2.5" />
        <ellipse cx="32" cy="36" rx="6" ry="3.5" transform="rotate(-25 32 36)" fill="#475569" />
        {/* Angry eyes + skull mark */}
        <path d="M29 41 L37 45 M51 41 L43 45" stroke="#FCA5A5" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="33" cy="48" r="2.4" fill="#F87171" />
        <circle cx="47" cy="48" r="2.4" fill="#F87171" />
        <path d="M34 57 Q40 53 46 57" stroke="#FCA5A5" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  const isGold = kind === 'gold';
  const fur = isGold ? '#F59E0B' : '#92400E';
  const furLight = isGold ? '#FDE68A' : '#B45309';
  const helmet = isGold ? '#FACC15' : kind === 'blue' ? '#2563EB' : '#EC4899';

  return (
    <svg viewBox="0 0 80 76" className="w-16 h-16 drop-shadow-md" aria-hidden="true">
      {/* Ears */}
      <circle cx="21" cy="31" r="7" fill={fur} />
      <circle cx="21" cy="31" r="3.5" fill="#FCA5A5" />
      <circle cx="59" cy="31" r="7" fill={fur} />
      <circle cx="59" cy="31" r="3.5" fill="#FCA5A5" />

      {/* Mole torso + head */}
      <path
        d="M18 72 L18 42 C18 25 28 19 40 19 C52 19 62 25 62 42 L62 72 Z"
        fill={fur}
      />
      {/* Belly / muzzle */}
      <ellipse cx="40" cy="56" rx="15" ry="12" fill={furLight} />

      {/* Crown (Gold) or Arcade Cap (Blue/Pink) */}
      {isGold ? (
        <path
          d="M25 23 L28 10 L35 17 L40 8 L45 17 L52 10 L55 23 Z"
          fill="#FACC15"
          stroke="#FEF08A"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      ) : (
        <g>
          <path d="M23 26 C24 15 32 13 40 13 C48 13 56 15 57 26 Z" fill={helmet} />
          <rect x="21" y="24" width="38" height="4.5" rx="2.2" fill="#E2E8F0" />
        </g>
      )}

      {/* Eyes */}
      <circle cx="31.5" cy="37" r="3.8" fill="#0F172A" />
      <circle cx="48.5" cy="37" r="3.8" fill="#0F172A" />
      <circle cx="32.6" cy="35.8" r="1.4" fill="#FFFFFF" />
      <circle cx="49.6" cy="35.8" r="1.4" fill="#FFFFFF" />

      {/* Cheeks */}
      <ellipse cx="25" cy="44" rx="3.5" ry="2" fill="#FB7185" opacity="0.65" />
      <ellipse cx="55" cy="44" rx="3.5" ry="2" fill="#FB7185" opacity="0.65" />

      {/* Pink nose + whiskers + buck tooth */}
      <ellipse cx="40" cy="44" rx="5.5" ry="3.8" fill="#FB7185" />
      <ellipse cx="38.5" cy="42.8" rx="1.8" ry="1" fill="#FFE4E6" />
      <path d="M16 44 L28 45 M16 49 L28 48 M64 44 L52 45 M64 49 L52 48" stroke="#451A03" strokeWidth="1.5" strokeLinecap="round" />
      <rect x="37" y="51" width="6" height="5" rx="1.2" fill="#FFFFFF" />
      <path d="M33 50 Q40 53 47 50" stroke="#451A03" strokeWidth="1.6" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function MoleWhackGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const diffRef = useRef(
    getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty)
  );
  diffRef.current = getDifficultyConfig(
    lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty
  );
  const rngRef = useRef<() => number>(Math.random);
  const whackSeqRef = useRef(0);
  const lastOppWhackSeqRef = useRef(0);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiTargetIdx, setAiTargetIdx] = useState<number | null>(null);
  const [aiPopup, setAiPopup] = useState<{ idx: number; text: string; bad?: boolean } | null>(null);
  const [oppWhackIdx, setOppWhackIdx] = useState<number | null>(null);
  const [oppPopup, setOppPopup] = useState<{ idx: number; text: string; bad?: boolean } | null>(null);
  const [whackFx, setWhackFx] = useState<WhackFeedback | null>(null);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [combo, setCombo] = useState(0);
  const [holes, setHoles] = useState<HoleState[]>(() =>
    Array.from({ length: HOLES }, () => ({ kind: 'empty', expiresAt: 0 }))
  );
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const holesRef = useRef<HoleState[]>(holes);
  holesRef.current = holes;
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const aiComboRef = useRef(0);
  const comboRef = useRef(0);
  const timeLeftRef = useRef(ROUND_SECONDS);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const fxTimerRef = useRef<number | null>(null);
  const fxIdRef = useRef(1);

  stateRef.current = gameState;

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (lobbyMatch) {
      reportLobbyLive({ x: 0, y: whackSeqRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = lobbyMatch ? scoreRef.current >= lobbyMatch.opponentScore : scoreRef.current >= 200;
    if (won) {
      sound.playWin();
      sound.playCrowdCheer('win');
    } else {
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'molewhack',
      score: scoreRef.current,
      won,
      durationSeconds: ROUND_SECONDS,
    });
    setRewardSummary(summary);
  }, [lobbyMatch, recordGameSession, reportLobbyLive]);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:molewhack:${lobbyMatch.matchRound}`)
      : Math.random;
    whackSeqRef.current = 0;
    lastOppWhackSeqRef.current = 0;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    aiComboRef.current = 0;
    comboRef.current = 0;
    timeLeftRef.current = ROUND_SECONDS;
    sessionRecordedRef.current = false;
    setScore(0);
    setAiScore(0);
    setAiTargetIdx(null);
    setAiPopup(null);
    setOppWhackIdx(null);
    setOppPopup(null);
    setWhackFx(null);
    setCombo(0);
    setTimeLeft(ROUND_SECONDS);
    setRewardSummary(null);
    const empty = Array.from({ length: HOLES }, () => ({ kind: 'empty' as PopKind, expiresAt: 0 }));
    holesRef.current = empty;
    setHoles(empty);
    if (lobbyMatch) {
      reportLobbyLive({ x: 0, y: 0, p: 1, t: 0 }, true);
    }
    sound.playTap();
    setGameState('PLAYING');
  }, [lobbyMatch, reportLobbyLive]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    return () => {
      if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const t = window.setInterval(() => {
      timeLeftRef.current -= 1;
      setTimeLeft(timeLeftRef.current);
      if (timeLeftRef.current <= 0) finishGame();
    }, 1000);
    return () => window.clearInterval(t);
  }, [finishGame, gameState]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const diff = diffRef.current;
    const tickMs = Math.max(130, Math.round(220 / diff.spawnScale));
    const maxActive = diff.level === 'easy' ? 2 : diff.level === 'terrible' ? 4 : 3;
    const bombChance = 0.08 + diff.aiSmartness * 0.14;

    const spawner = window.setInterval(() => {
      const now = Date.now();
      setHoles((prev) => {
        const next = prev.map((h) =>
          h.kind !== 'empty' && h.expiresAt <= now ? { kind: 'empty' as PopKind, expiresAt: 0 } : h
        );
        const active = next.filter((h) => h.kind !== 'empty').length;
        if (active < maxActive) {
          const emptyIdx = next
            .map((h, i) => (h.kind === 'empty' ? i : -1))
            .filter((i) => i >= 0);
          if (emptyIdx.length > 0) {
            const pick = emptyIdx[Math.floor(rngRef.current() * emptyIdx.length)];
            const roll = rngRef.current();
            let kind: PopKind;
            if (roll < bombChance) kind = 'bomb';
            else if (roll < bombChance + 0.16) kind = 'gold';
            else if (roll < bombChance + 0.52) kind = 'blue';
            else kind = 'pink';
            const ttl = Math.round((kind === 'gold' ? 880 : 1220) * diff.timerScale);
            next[pick] = { kind, expiresAt: now + ttl };
          }
        }
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(spawner);
  }, [gameState]);

  // Live Lobby Rival whack visualization on the same 3x3 arcade lawn
  useEffect(() => {
    const ol = lobbyMatch?.opponentLive;
    if (!lobbyMatch || gameState !== 'PLAYING' || !ol) return;
    if (ol.y <= lastOppWhackSeqRef.current) return;
    lastOppWhackSeqRef.current = ol.y;
    const targetIdx = Math.max(0, Math.min(HOLES - 1, ol.x));
    const delta = ol.s ?? 0;
    const label = delta < 0 ? `${delta}` : delta > 0 ? `+${delta}` : 'MISS';
    setOppWhackIdx(targetIdx);
    setOppPopup({ idx: targetIdx, text: label, bad: delta < 0 });
    setHoles((prev) => {
      if (!prev[targetIdx] || prev[targetIdx].kind === 'empty') return prev;
      const next = [...prev];
      next[targetIdx] = { kind: 'empty', expiresAt: 0 };
      return next;
    });
    const t1 = window.setTimeout(() => setOppWhackIdx((cur) => (cur === targetIdx ? null : cur)), 240);
    const t2 = window.setTimeout(() => setOppPopup((cur) => (cur?.idx === targetIdx ? null : cur)), 460);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [gameState, lobbyMatch]);

  // Visible AI rival whacking moles on the same 3x3 arcade lawn (Tournament only)
  useEffect(() => {
    if (!tournamentMatch || lobbyMatch || gameState !== 'PLAYING') return;
    const diff = diffRef.current;
    const intervalMs = Math.max(380, Math.round(920 - diff.aiSmartness * 500));
    let aimTimer: number | null = null;
    let popupTimer: number | null = null;

    const aiLoop = window.setInterval(() => {
      if (stateRef.current !== 'PLAYING') return;
      setHoles((current) => {
        const golds = current.map((h, i) => (h.kind === 'gold' ? i : -1)).filter((i) => i >= 0);
        const moles = current
          .map((h, i) => (h.kind === 'blue' || h.kind === 'pink' ? i : -1))
          .filter((i) => i >= 0);
        const bombs = current.map((h, i) => (h.kind === 'bomb' ? i : -1)).filter((i) => i >= 0);

        let chosen: number | null = null;
        if (Math.random() > 0.42 + diff.aiSmartness * 0.5 && bombs.length > 0) {
          chosen = bombs[Math.floor(Math.random() * bombs.length)];
        } else if (golds.length > 0 && Math.random() < 0.35 + diff.aiSmartness * 0.6) {
          chosen = golds[Math.floor(Math.random() * golds.length)];
        } else if (moles.length > 0) {
          chosen = moles[Math.floor(Math.random() * moles.length)];
        }
        if (chosen === null) return current;

        const targetIdx = chosen;
        setAiTargetIdx(targetIdx);

        if (aimTimer) window.clearTimeout(aimTimer);
        aimTimer = window.setTimeout(() => {
          if (stateRef.current !== 'PLAYING') return;
          setAiTargetIdx(null);
          setHoles((prevHoles) => {
            const hole = prevHoles[targetIdx];
            if (!hole || hole.kind === 'empty') return prevHoles;
            if (hole.kind === 'bomb') {
              aiComboRef.current = 0;
              aiScoreRef.current = Math.max(0, aiScoreRef.current - 20);
              setAiScore(aiScoreRef.current);
              setAiPopup({ idx: targetIdx, text: 'AI -20', bad: true });
            } else {
              aiComboRef.current += 1;
              const mult = aiComboRef.current >= 8 ? 3 : aiComboRef.current >= 4 ? 2 : 1;
              const base = hole.kind === 'gold' ? 40 : 15;
              const pts = base * mult;
              aiScoreRef.current += pts;
              setAiScore(aiScoreRef.current);
              setAiPopup({ idx: targetIdx, text: `AI +${pts}` });
            }
            if (popupTimer) window.clearTimeout(popupTimer);
            popupTimer = window.setTimeout(() => setAiPopup(null), 480);

            const next = [...prevHoles];
            next[targetIdx] = { kind: 'empty', expiresAt: 0 };
            return next;
          });
        }, 175);

        return current;
      });
    }, intervalMs);

    return () => {
      window.clearInterval(aiLoop);
      if (aimTimer) window.clearTimeout(aimTimer);
      if (popupTimer) window.clearTimeout(popupTimer);
    };
  }, [gameState, lobbyMatch, tournamentMatch]);

  const showWhackFx = useCallback((idx: number, text: string, tone: WhackFeedback['tone']) => {
    if (fxTimerRef.current) window.clearTimeout(fxTimerRef.current);
    const id = fxIdRef.current++;
    setWhackFx({ idx, text, tone, id });
    fxTimerRef.current = window.setTimeout(() => {
      setWhackFx((curr) => (curr?.id === id ? null : curr));
    }, 340);
  }, []);

  const whack = useCallback(
    (idx: number) => {
      if (stateRef.current !== 'PLAYING') return;
      const hole = holesRef.current[idx];
      let ptsDelta = 0;
      if (!hole || hole.kind === 'empty') {
        comboRef.current = 0;
        setCombo(0);
        sound.playTap();
        haptics.move();
        showWhackFx(idx, 'MISS', 'miss');
      } else if (hole.kind === 'bomb') {
        ptsDelta = -20;
        comboRef.current = 0;
        scoreRef.current = Math.max(0, scoreRef.current - 20);
        setCombo(0);
        setScore(scoreRef.current);
        sound.playExplosion();
        haptics.error();
        showWhackFx(idx, 'BOOM -20', 'bad');
        setHoles((prev) => {
          const next = [...prev];
          next[idx] = { kind: 'empty', expiresAt: 0 };
          return next;
        });
      } else {
        comboRef.current += 1;
        const mult = comboRef.current >= 8 ? 3 : comboRef.current >= 4 ? 2 : 1;
        const base = hole.kind === 'gold' ? 40 : 15;
        const pts = base * mult;
        ptsDelta = pts;
        scoreRef.current += pts;
        setCombo(comboRef.current);
        setScore(scoreRef.current);
        if (hole.kind === 'gold') {
          sound.playMatch();
          haptics.score();
          showWhackFx(idx, `+${pts}!`, 'gold');
        } else {
          sound.playStrike();
          haptics.impact();
          showWhackFx(idx, `+${pts}`, 'good');
        }
        setHoles((prev) => {
          const next = [...prev];
          next[idx] = { kind: 'empty', expiresAt: 0 };
          return next;
        });
      }
      if (lobbyMatch) {
        whackSeqRef.current += 1;
        reportLobbyLive(
          {
            x: idx,
            y: whackSeqRef.current,
            s: ptsDelta,
            p: 1,
            t: scoreRef.current,
          },
          true
        );
      }
    },
    [lobbyMatch, reportLobbyLive, showWhackFx]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        whack(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePause, whack]);

  const mult = combo >= 8 ? 3 : combo >= 4 ? 2 : 1;

  return (
    <GameLayout
      gameId="molewhack"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : score >= 200}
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
            <p className="font-mono text-base font-bold tabular-nums text-emerald-500">{mult}x</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        {/* Whack-a-Mole Arcade Cabinet Deck */}
        <div className="w-full max-w-[344px] aspect-square p-3.5 rounded-3xl bg-gradient-to-b from-emerald-800 via-emerald-900 to-emerald-950 border-4 border-amber-700/80 shadow-2xl grid grid-cols-3 gap-3 relative overflow-hidden touch-none">
          {holes.map((hole, idx) => {
            const active = hole.kind !== 'empty';
            const isAiTargeted = tournamentMatch && !lobbyMatch && aiTargetIdx === idx;
            const hasAiPopup = tournamentMatch && !lobbyMatch && aiPopup?.idx === idx;
            const isOppTargeted = Boolean(lobbyMatch && oppWhackIdx === idx);
            const hasOppPopup = Boolean(lobbyMatch && oppPopup?.idx === idx);
            const oppIsBlue = lobbyMatch?.role === 'guest';
            const isWhacked = whackFx?.idx === idx;

            return (
              <button
                key={idx}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  whack(idx);
                }}
                className={`relative rounded-2xl bg-emerald-950/60 border border-emerald-700/40 flex flex-col items-center justify-end pb-1.5 overflow-hidden cursor-pointer touch-none select-none active:scale-95 transition-transform duration-75 ${
                  isAiTargeted
                    ? 'ring-2 ring-purple-400 ring-offset-1 ring-offset-emerald-950'
                    : isOppTargeted
                      ? oppIsBlue
                        ? 'ring-2 ring-sky-400 ring-offset-1 ring-offset-emerald-950'
                        : 'ring-2 ring-rose-500 ring-offset-1 ring-offset-emerald-950'
                      : ''
                }`}
                aria-label={active ? `${hole.kind} mole in hole ${idx + 1}` : `Empty burrow ${idx + 1}`}
              >
                {/* Popping Mole / Bomb Container clipped by burrow rim */}
                <div className="relative w-full h-[74%] flex items-end justify-center overflow-hidden z-10 pointer-events-none">
                  <div
                    className={`transition-transform duration-150 [transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)] ${
                      active ? 'translate-y-1 scale-100' : 'translate-y-16 scale-90'
                    }`}
                  >
                    {hole.kind !== 'empty' && <MoleCharacter kind={hole.kind} />}
                  </div>
                </div>

                {/* Burrow Pit + Dirt Collar Mound */}
                <div className="relative w-[84%] h-5 -mt-2.5 rounded-full bg-slate-950 border-b-4 border-amber-800 shadow-inner z-0" />
                <div className="w-[90%] h-2 rounded-full bg-amber-900/90 border-t border-amber-600/40 -mt-1 z-20" />

                {/* Arcade Mallet Swing Overlay */}
                {isWhacked && whackFx && (
                  <>
                    <svg
                      key={`mallet-${whackFx.id}`}
                      viewBox="0 0 48 48"
                      className="absolute top-0.5 right-0.5 w-11 h-11 z-30 pointer-events-none origin-bottom-right drop-shadow-lg animate-mallet-swing"
                      aria-hidden="true"
                    >
                      <rect x="24" y="20" width="5" height="24" rx="2" fill="#D97706" transform="rotate(-35 26 32)" />
                      <rect
                        x="8"
                        y="6"
                        width="24"
                        height="14"
                        rx="4"
                        fill={lobbyMatch?.role === 'guest' ? '#F43F5E' : '#38BDF8'}
                        stroke="#FDE047"
                        strokeWidth="2"
                        transform="rotate(-15 20 13)"
                      />
                    </svg>
                    <span
                      key={`score-${whackFx.id}`}
                      className={`absolute top-2 left-1/2 whitespace-nowrap font-mono text-xs font-black z-30 pointer-events-none drop-shadow animate-float-score ${
                        whackFx.tone === 'gold'
                          ? 'text-amber-300'
                          : whackFx.tone === 'bad'
                            ? 'text-rose-400'
                            : whackFx.tone === 'miss'
                              ? 'text-slate-400'
                              : 'text-emerald-300'
                      }`}
                    >
                      {whackFx.text}
                    </span>
                  </>
                )}

                {isAiTargeted && (
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-purple-600 border border-purple-300 text-[9px] font-black text-white shadow z-30 animate-tile-spawn">
                    AI
                  </span>
                )}
                {isOppTargeted && (
                  <span
                    className={`absolute top-1 left-1 px-1.5 py-0.5 rounded-full border text-[9px] font-black text-white shadow z-30 animate-tile-spawn ${
                      oppIsBlue ? 'bg-sky-500 border-sky-200' : 'bg-rose-500 border-rose-200'
                    }`}
                  >
                    {lobbyMatch?.opponentName.slice(0, 5)}
                  </span>
                )}
                {hasAiPopup && aiPopup && (
                  <span
                    className={`absolute left-1/2 top-2 whitespace-nowrap font-mono text-[11px] font-black pointer-events-none drop-shadow z-30 animate-float-score ${
                      aiPopup.bad ? 'text-rose-300' : 'text-purple-200'
                    }`}
                  >
                    {aiPopup.text}
                  </span>
                )}
                {hasOppPopup && oppPopup && (
                  <span
                    className={`absolute left-1/2 top-2 whitespace-nowrap font-mono text-[11px] font-black pointer-events-none drop-shadow z-30 animate-float-score ${
                      oppPopup.bad ? 'text-rose-300' : oppIsBlue ? 'text-sky-300' : 'text-rose-300'
                    }`}
                  >
                    {oppPopup.text}
                  </span>
                )}
                <span className="hidden sm:block absolute bottom-0.5 right-1.5 font-mono text-[10px] text-emerald-200/45 z-20">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>

        {/* Quick Legend */}
        <div className="flex items-center justify-center gap-4 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-700 inline-block" /> Mole +15
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> King +40
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Bomb -20
          </span>
        </div>
      </div>
    </GameLayout>
  );
}
