import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Clock,
  Heart,
  Magnet,
  Shield,
  Zap,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { GameId, SessionRewardSummary } from '../../../types';
import { getDifficultyConfig } from '../../../utils/difficulty';
import { haptics } from '../../../utils/haptics';
import { HoldButton } from '../../../utils/multiTouch';
import { ParticleSystem } from '../../../utils/particles';
import { createSeededRng } from '../../../utils/seededRng';
import { sound } from '../../../utils/sound';
import { GameLayout, PlayState } from '../GameLayout';

const W = 340;
const H = 380;

const COLOR_OPTIONS = [
  { name: 'BLUE', hex: '#3B82F6' },
  { name: 'RED', hex: '#EF4444' },
  { name: 'GREEN', hex: '#10B981' },
  { name: 'GOLD', hex: '#FACC15' },
];

interface BlitzTarget {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  maxR: number;
  kind: 'good' | 'gold' | 'trap';
  ttl: number;
  maxTtl: number;
}

export function ReflexChallengeEngine({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const diffCfg = getDifficultyConfig(
    lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty
  );
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const rngRef = useRef<() => number>(Math.random);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const duelCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(40);
  const [hearts, setHearts] = useState(3);
  const [streak, setStreak] = useState(0);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const scoreRef = useRef(0);
  scoreRef.current = score;
  const streakRef = useRef(0);
  streakRef.current = streak;
  const startMsRef = useRef(0);
  const sessionRecordedRef = useRef(false);

  // LaserDodger 4x4 state + Diagonal sweep + Bonus Cell + Phase Shield
  const [laserPos, setLaserPos] = useState({ r: 1, c: 1 });
  const [warnCells, setWarnCells] = useState<number[]>([]);
  const [bonusCell, setBonusCell] = useState<number | null>(null);
  const [firing, setFiring] = useState(false);
  const [phaseShieldUp, setPhaseShieldUp] = useState(false);
  const [phaseReady, setPhaseReady] = useState(true);
  const phaseShieldRef = useRef(false);

  // TargetBlitz moving/shrinking canvas refs
  const blitzTargetsRef = useRef<BlitzTarget[]>([]);
  const blitzIdRef = useRef(1);
  const blitzSpawnRef = useRef(0.2);
  const blitzParticlesRef = useRef(new ParticleSystem());

  // ColorSprint Dual-Rule + Prompt Timer Bar
  const [wordIdx, setWordIdx] = useState(0);
  const [inkIdx, setInkIdx] = useState(1);
  const [colorRule, setColorRule] = useState<'ink' | 'word'>('ink');
  const [promptPct, setPromptPct] = useState(100);
  const promptTimerRef = useRef(2.4);
  const promptMaxRef = useRef(2.4);

  // ReactionDuel state (Animated Showdown + Amber Decoy Feint)
  const [duelPhase, setDuelPhase] = useState<'WAIT' | 'FEINT' | 'GO' | 'RESULT'>('WAIT');
  const [duelRound, setDuelRound] = useState(1);
  const [duelWins, setDuelWins] = useState(0);
  const [duelMsg, setDuelMsg] = useState('Wait for GREEN...');
  const [duelFlashColor, setDuelFlashColor] = useState<'none' | 'player' | 'ai'>('none');
  const duelPhaseRef = useRef<'WAIT' | 'FEINT' | 'GO' | 'RESULT'>('WAIT');
  duelPhaseRef.current = duelPhase;
  const duelRoundRef = useRef(1);
  duelRoundRef.current = duelRound;
  const duelWinsRef = useRef(0);
  duelWinsRef.current = duelWins;
  const goTimeRef = useRef(0);
  const duelTimeoutRef = useRef<number | null>(null);
  const feintTimeoutRef = useRef<number | null>(null);
  const duelWaitIntervalRef = useRef<number | null>(null);

  // FlashCatch canvas refs (+ Combo multiplier, Magnet Pulse, Gold Comets & Shields)
  const fcShipXRef = useRef(W / 2);
  const fcShipVxRef = useRef(0);
  const fcTiltRef = useRef(0);
  const fcKeysRef = useRef({ left: false, right: false });
  const fcDragRef = useRef<number | null>(null);
  const fcItemsRef = useRef<
    { x: number; y: number; vx: number; vy: number; kind: 'star' | 'comet' | 'bomb' | '2x' | 'shield' }[]
  >([]);
  const fcCdRef = useRef(0.5);
  const fcDoubleRef = useRef(0);
  const fcMagnetRef = useRef(0);
  const fcShieldRef = useRef(0);
  const [magnetReady, setMagnetReady] = useState(true);
  const fcMagnetCdRef = useRef(0);
  const fcHeartsRef = useRef(3);
  const fcParticlesRef = useRef(new ParticleSystem());
  const fcElapsedRef = useRef(0);

  // RhythmPulse canvas refs (Live Music Beat Sync + Gold Downbeats)
  const rpRingRef = useRef(140);
  const rpBeatKindRef = useRef<'normal' | 'gold'>('normal');
  const rpMsgRef = useRef('TAP ON THE BEAT');
  const rpPrevProgRef = useRef(0);
  const rpBeatHitRef = useRef(false);
  const rpArmedRef = useRef(false);
  const rpHitSeqRef = useRef(0);
  const rpLastHitPtsRef = useRef(0);
  const rpOppLastSeqRef = useRef(0);
  const rpOppPulseRef = useRef<{ alpha: number; r: number; pts: number }>({
    alpha: 0,
    r: 54,
    pts: 0,
  });
  const rpParticlesRef = useRef(new ParticleSystem());

  const finishGame = useCallback(
    (wonOverride?: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      if (duelTimeoutRef.current) window.clearTimeout(duelTimeoutRef.current);
      if (feintTimeoutRef.current) window.clearTimeout(feintTimeoutRef.current);
      if (duelWaitIntervalRef.current) {
        window.clearInterval(duelWaitIntervalRef.current);
        duelWaitIntervalRef.current = null;
      }
      if (isLobbyRef.current) {
        reportLobbyLive({ x: 0, y: 0, p: 0, t: scoreRef.current }, true);
      }
      const won = wonOverride ?? scoreRef.current >= 180;
      if (won) {
        sound.playCrowdCheer('win');
        haptics.win();
      } else {
        sound.playGameOver();
        haptics.error();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId,
        score: scoreRef.current,
        won,
        durationSeconds: Math.max(5, (Date.now() - startMsRef.current) / 1000),
      });
      setRewardSummary(summary);
    },
    [gameId, recordGameSession, reportLobbyLive]
  );

  const scheduleDuelRound = useCallback(() => {
    const rng = rngRef.current;
    duelPhaseRef.current = 'WAIT';
    setDuelPhase('WAIT');
    setDuelFlashColor('none');
    setDuelMsg('STEADY... Draw ONLY on GREEN');
    if (duelTimeoutRef.current) window.clearTimeout(duelTimeoutRef.current);
    if (feintTimeoutRef.current) window.clearTimeout(feintTimeoutRef.current);
    if (duelWaitIntervalRef.current) {
      window.clearInterval(duelWaitIntervalRef.current);
      duelWaitIntervalRef.current = null;
    }

    const hasFeint = rng() < 0.42;
    if (hasFeint) {
      const feintMs = 700 + rng() * 650;
      const postFeintMs = 700 + rng() * 900;
      feintTimeoutRef.current = window.setTimeout(() => {
        if (stateRef.current !== 'PLAYING') return;
        duelPhaseRef.current = 'FEINT';
        setDuelPhase('FEINT');
        setDuelMsg('HOLD FIRE! AMBER DECOY!');
        sound.playTap();
        duelTimeoutRef.current = window.setTimeout(() => {
          if (stateRef.current !== 'PLAYING') return;
          goTimeRef.current = performance.now();
          duelPhaseRef.current = 'GO';
          setDuelPhase('GO');
          setDuelMsg('GREEN — DRAW NOW!');
          sound.playPowerUp();
          haptics.powerUp();
        }, postFeintMs);
      }, feintMs);
    } else {
      const waitMs = 1050 + rng() * 1700;
      duelTimeoutRef.current = window.setTimeout(() => {
        if (stateRef.current !== 'PLAYING') return;
        goTimeRef.current = performance.now();
        duelPhaseRef.current = 'GO';
        setDuelPhase('GO');
        setDuelMsg('GREEN — DRAW NOW!');
        sound.playPowerUp();
        haptics.powerUp();
      }, waitMs);
    }
  }, []);

  const nextColorPrompt = useCallback(() => {
    const rng = rngRef.current;
    const w = Math.floor(rng() * 4);
    let ink = Math.floor(rng() * 4);
    if (ink === w) ink = (w + 1 + Math.floor(rng() * 3)) % 4;
    setWordIdx(w);
    setInkIdx(ink);
    setColorRule(rng() < 0.65 ? 'ink' : 'word');
    const maxSec = Math.max(1.35, 2.5 - Math.min(1.0, streakRef.current * 0.08));
    promptMaxRef.current = maxSec;
    promptTimerRef.current = maxSec;
    setPromptPct(100);
  }, []);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`)
      : Math.random;
    sessionRecordedRef.current = false;
    startMsRef.current = Date.now();
    setScore(0);
    setStreak(0);
    setHearts(3);
    fcHeartsRef.current = 3;
    setTimeLeft(gameId === 'targetblitz' ? 35 : 40);
    setRewardSummary(null);

    setLaserPos({ r: 1, c: 1 });
    setWarnCells([]);
    setBonusCell(null);
    setFiring(false);
    phaseShieldRef.current = false;
    setPhaseShieldUp(false);
    setPhaseReady(true);

    blitzTargetsRef.current = [];
    blitzSpawnRef.current = 0.1;
    blitzParticlesRef.current.clear();

    nextColorPrompt();

    duelRoundRef.current = 1;
    duelWinsRef.current = 0;
    setDuelRound(1);
    setDuelWins(0);
    setDuelFlashColor('none');
    if (gameId === 'reactionduel') scheduleDuelRound();

    fcShipXRef.current = W / 2;
    fcShipVxRef.current = 0;
    fcTiltRef.current = 0;
    fcItemsRef.current = [];
    fcDoubleRef.current = 0;
    fcMagnetRef.current = 0;
    fcShieldRef.current = 0;
    fcMagnetCdRef.current = 0;
    setMagnetReady(true);
    fcElapsedRef.current = 0;
    fcParticlesRef.current.clear();

    rpRingRef.current = 140;
    rpBeatKindRef.current = 'normal';
    rpMsgRef.current = 'TAP ON THE BEAT';
    rpPrevProgRef.current = sound.getRhythmBeatProgress();
    rpBeatHitRef.current = false;
    rpArmedRef.current = false;
    rpHitSeqRef.current = 0;
    rpLastHitPtsRef.current = 0;
    rpOppLastSeqRef.current = 0;
    rpOppPulseRef.current = { alpha: 0, r: 54, pts: 0 };
    rpParticlesRef.current.clear();

    sound.playTap();
    haptics.tap();
    setGameState('PLAYING');
  }, [gameId, lobbyMatch, nextColorPrompt, scheduleDuelRound]);

  // Countdown clock for timed reflex modes
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    if (gameId === 'flashcatch' || gameId === 'reactionduel' || gameId === 'laserdodger') return;
    const id = window.setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          finishGame();
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [finishGame, gameId, gameState]);

  // ColorSprint per-prompt urgency bar timer
  useEffect(() => {
    if (gameState !== 'PLAYING' || gameId !== 'colorsprint') return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      promptTimerRef.current -= dt;
      if (promptTimerRef.current <= 0) {
        setStreak(0);
        sound.playError();
        haptics.error();
        nextColorPrompt();
      } else {
        setPromptPct(Math.max(0, Math.round((promptTimerRef.current / promptMaxRef.current) * 100)));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [gameId, gameState, nextColorPrompt]);

  // LaserDodger wave loop (Rows + Cols + Diagonal Sweeps + Bonus Cell)
  useEffect(() => {
    if (gameState !== 'PLAYING' || gameId !== 'laserdodger') return;
    let alive = true;
    let waveNum = 0;
    const runCycle = () => {
      if (!alive || stateRef.current !== 'PLAYING') return;
      waveNum += 1;
      const rng = rngRef.current;
      const dangerSet = new Set<number>();
      const r1 = Math.floor(rng() * 4);
      const c1 = Math.floor(rng() * 4);
      for (let i = 0; i < 4; i++) {
        dangerSet.add(r1 * 4 + i);
        dangerSet.add(i * 4 + c1);
      }
      if (waveNum >= 3 && rng() < 0.65) {
        // Diagonal sweep
        const mainDiag = rng() < 0.5;
        for (let i = 0; i < 4; i++) {
          dangerSet.add(mainDiag ? i * 4 + i : i * 4 + (3 - i));
        }
      }

      const safeCells = Array.from({ length: 16 }, (_, idx) => idx).filter((idx) => !dangerSet.has(idx));
      if (safeCells.length > 0 && rng() < 0.72) {
        setBonusCell(safeCells[Math.floor(rng() * safeCells.length)]);
      } else {
        setBonusCell(null);
      }

      const cellsArr = Array.from(dangerSet);
      setWarnCells(cellsArr);
      setFiring(false);

      const warnMs = Math.max(540, Math.round(920 / diffRef.current.speedScale));
      window.setTimeout(() => {
        if (!alive || stateRef.current !== 'PLAYING') return;
        setFiring(true);
        sound.playLaser();
        haptics.impact();
        setLaserPos((pos) => {
          const curIdx = pos.r * 4 + pos.c;
          if (dangerSet.has(curIdx)) {
            if (phaseShieldRef.current) {
              phaseShieldRef.current = false;
              setPhaseShieldUp(false);
              sound.playBreak();
              haptics.powerUp();
            } else {
              sound.playError();
              haptics.error();
              setHearts((h) => {
                const nh = h - 1;
                if (nh <= 0) finishGame(false);
                return nh;
              });
            }
          } else {
            setScore((s) => s + 35);
            sound.playScore();
            haptics.score();
          }
          return pos;
        });
        window.setTimeout(() => {
          if (!alive) return;
          setWarnCells([]);
          setFiring(false);
          window.setTimeout(runCycle, 340);
        }, 260);
      }, warnMs);
    };
    const startT = window.setTimeout(runCycle, 450);
    return () => {
      alive = false;
      window.clearTimeout(startT);
    };
  }, [finishGame, gameId, gameState]);

  useEffect(() => {
    if (!lobbyMatch || gameState !== 'PLAYING' || gameId === 'reactionduel') return;
    if (gameId === 'laserdodger') {
      reportLobbyLive({
        x: laserPos.c,
        y: laserPos.r,
        p: phaseShieldUp ? 1 : 0,
        s: 1,
        t: score,
      });
    } else if (gameId === 'rhythmpulse') {
      reportLobbyLive({
        x: streak,
        y: rpHitSeqRef.current,
        s: rpLastHitPtsRef.current,
        p: 1,
        t: score,
      });
    } else {
      reportLobbyLive({ x: 0, y: 0, t: score });
    }
  }, [gameId, gameState, laserPos.c, laserPos.r, lobbyMatch, phaseShieldUp, reportLobbyLive, score, streak]);

  // Canvas loop for TargetBlitz (Moving & Shrinking Bullseyes), FlashCatch, & RhythmPulse
  useEffect(() => {
    if (gameId !== 'flashcatch' && gameId !== 'rhythmpulse' && gameId !== 'targetblitz') return;
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');

      if (stateRef.current === 'PLAYING') {
        fcElapsedRef.current += dt;
        const cfg = diffRef.current;

        if (gameId === 'targetblitz') {
          const rng = rngRef.current;
          blitzParticlesRef.current.update(dt);
          blitzSpawnRef.current -= dt;
          if (blitzSpawnRef.current <= 0 && blitzTargetsRef.current.length < 7) {
            blitzSpawnRef.current = Math.max(0.22, 0.44 / cfg.spawnScale);
            const r = rng();
            const kind: 'good' | 'gold' | 'trap' =
              r < 0.2 ? 'gold' : r < 0.5 ? 'trap' : 'good';
            const spd = (kind === 'gold' ? 168 : 118) * cfg.speedScale;
            const ang = rng() * Math.PI * 2;
            const maxR = kind === 'gold' ? 15 : 19;
            const life = (kind === 'gold' ? 1.15 : 1.55) / Math.sqrt(cfg.speedScale);
            blitzTargetsRef.current.push({
              id: blitzIdRef.current++,
              x: 34 + rng() * (W - 68),
              y: 38 + rng() * (H - 76),
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              r: maxR,
              maxR,
              kind,
              ttl: life,
              maxTtl: life,
            });
          }

          const nextTargets: BlitzTarget[] = [];
          for (const t of blitzTargetsRef.current) {
            t.ttl -= dt;
            if (t.ttl <= 0) {
              if (t.kind === 'good') setStreak(0);
              continue;
            }
            t.x += t.vx * dt;
            t.y += t.vy * dt;
            if (t.x < t.r + 8) {
              t.x = t.r + 8;
              t.vx = Math.abs(t.vx);
            } else if (t.x > W - t.r - 8) {
              t.x = W - t.r - 8;
              t.vx = -Math.abs(t.vx);
            }
            if (t.y < t.r + 8) {
              t.y = t.r + 8;
              t.vy = Math.abs(t.vy);
            } else if (t.y > H - t.r - 8) {
              t.y = H - t.r - 8;
              t.vy = -Math.abs(t.vy);
            }
            t.r = Math.max(6.5, t.maxR * (0.3 + 0.7 * (t.ttl / t.maxTtl)));
            nextTargets.push(t);
          }
          blitzTargetsRef.current = nextTargets;
        } else if (gameId === 'flashcatch') {
          const rng = rngRef.current;
          fcParticlesRef.current.update(dt);
          if (fcDoubleRef.current > 0) fcDoubleRef.current = Math.max(0, fcDoubleRef.current - dt);
          if (fcMagnetRef.current > 0) fcMagnetRef.current = Math.max(0, fcMagnetRef.current - dt);
          if (fcMagnetCdRef.current > 0) {
            fcMagnetCdRef.current = Math.max(0, fcMagnetCdRef.current - dt);
            if (fcMagnetCdRef.current === 0) setMagnetReady(true);
          }

          let tvx = 0;
          if (fcDragRef.current !== null) {
            tvx = Math.max(-300, Math.min(300, (fcDragRef.current - fcShipXRef.current) * 11));
          } else {
            tvx = ((fcKeysRef.current.right ? 1 : 0) - (fcKeysRef.current.left ? 1 : 0)) * 275;
          }
          fcShipVxRef.current += (tvx - fcShipVxRef.current) * Math.min(1, dt * 14);
          fcShipXRef.current = Math.max(
            24,
            Math.min(W - 24, fcShipXRef.current + fcShipVxRef.current * dt)
          );
          fcTiltRef.current +=
            ((fcShipVxRef.current / 275) * 0.34 - fcTiltRef.current) * Math.min(1, dt * 14);

          fcCdRef.current -= dt;
          if (fcCdRef.current <= 0) {
            fcCdRef.current = Math.max(0.24, 0.46 / cfg.spawnScale);
            const r = rng();
            const kind: 'star' | 'comet' | 'bomb' | '2x' | 'shield' =
              r < 0.27 * cfg.spawnScale
                ? 'bomb'
                : r > 0.94
                  ? 'shield'
                  : r > 0.87
                    ? '2x'
                    : r > 0.74
                      ? 'comet'
                      : 'star';
            fcItemsRef.current.push({
              x: 24 + rng() * (W - 48),
              y: -20,
              vx: kind === 'comet' ? (rng() - 0.5) * 145 : kind === 'star' ? (rng() - 0.5) * 65 : 0,
              vy: (kind === 'comet' ? 235 : 176 + Math.min(130, fcElapsedRef.current * 4.2)) * cfg.speedScale,
              kind,
            });
          }

          const nextItems = [];
          for (const it of fcItemsRef.current) {
            if (fcMagnetRef.current > 0 && it.kind !== 'bomb') {
              const mdx = fcShipXRef.current - it.x;
              const mdy = H - 46 - it.y;
              const mdist = Math.hypot(mdx, mdy) || 1;
              if (mdist < 210) {
                it.x += (mdx / mdist) * 290 * dt;
                it.y += (mdy / mdist) * 290 * dt;
              }
            }
            it.x += it.vx * dt;
            if (it.x < 16 || it.x > W - 16) it.vx *= -1;
            it.y += it.vy * dt;
            if (it.y > H + 24) continue;

            if (Math.hypot(it.x - fcShipXRef.current, it.y - (H - 46)) < 27) {
              if (it.kind === 'star' || it.kind === 'comet') {
                const ns = streakRef.current + 1;
                setStreak(ns);
                const comboMult = Math.min(4, 1 + Math.floor(ns / 5));
                const base = it.kind === 'comet' ? 45 : 22;
                const pts = (fcDoubleRef.current > 0 ? base * 2 : base) * comboMult;
                setScore((s) => s + pts);
                sound.playScore();
                haptics.score();
                fcParticlesRef.current.burst(it.x, it.y, it.kind === 'comet' ? '#38BDF8' : '#FACC15', 11, 95);
                fcParticlesRef.current.popup(it.x, it.y - 8, `${it.kind === 'comet' ? 'COMET ' : ''}+${pts}`, it.kind === 'comet' ? '#7DD3FC' : '#FDE047');
              } else if (it.kind === '2x') {
                fcDoubleRef.current = 7 * cfg.powerUpDurationScale;
                sound.playPowerUp();
                haptics.powerUp();
                fcParticlesRef.current.burst(it.x, it.y, '#A855F7', 12, 95);
                fcParticlesRef.current.popup(it.x, it.y - 8, '2X SURGE!', '#C084FC');
              } else if (it.kind === 'shield') {
                fcShieldRef.current = 1;
                sound.playPowerUp();
                haptics.powerUp();
                fcParticlesRef.current.burst(it.x, it.y, '#22D3EE', 12, 90);
                fcParticlesRef.current.popup(it.x, it.y - 8, 'SHIELD!', '#22D3EE');
              } else {
                if (fcShieldRef.current > 0) {
                  fcShieldRef.current = 0;
                  sound.playBreak();
                  haptics.impact();
                  fcParticlesRef.current.burst(it.x, it.y, '#22D3EE', 14, 100);
                  fcParticlesRef.current.popup(it.x, it.y - 8, 'BLOCKED!', '#67E8F9');
                } else {
                  setStreak(0);
                  fcHeartsRef.current -= 1;
                  setHearts(fcHeartsRef.current);
                  sound.playExplosion();
                  haptics.error();
                  fcParticlesRef.current.burst(it.x, it.y, '#EF4444', 16, 110);
                  if (fcHeartsRef.current <= 0) finishGame(false);
                }
              }
              continue;
            }
            nextItems.push(it);
          }
          fcItemsRef.current = nextItems;
        } else {
          // RhythmPulse ring locked 1:1 to live 128 BPM musical beat
          rpParticlesRef.current.update(dt);
          const prog = sound.getRhythmBeatProgress();
          const prev = rpPrevProgRef.current;

          // Arm the next beat once mid-cycle (~0.42), and flag missed beat after grace window (~0.24)
          if (prog >= 0.42 && prev < 0.42) {
            rpBeatHitRef.current = false;
            rpArmedRef.current = true;
            rpBeatKindRef.current = rngRef.current() < 0.28 ? 'gold' : 'normal';
          }
          if (prog >= 0.24 && prev < 0.24 && rpArmedRef.current && !rpBeatHitRef.current) {
            rpMsgRef.current = 'MISSED BEAT!';
            setStreak(0);
            rpArmedRef.current = false;
            haptics.error();
          }

          if (isLobbyRef.current && oppLiveRef.current) {
            const ol = oppLiveRef.current;
            if (ol.y > rpOppLastSeqRef.current) {
              rpOppLastSeqRef.current = ol.y;
              rpOppPulseRef.current = { alpha: 1, r: 54, pts: ol.s ?? 0 };
            }
          }
          if (rpOppPulseRef.current.alpha > 0) {
            rpOppPulseRef.current.alpha = Math.max(0, rpOppPulseRef.current.alpha - dt * 2.2);
            rpOppPulseRef.current.r += dt * 115;
          }

          rpRingRef.current = 54 + (1 - prog) * 86;
          rpPrevProgRef.current = prog;
        }
      }

      if (canvas && ctx) {
        const dpr = window.devicePixelRatio || 1;
        if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
          canvas.width = W * dpr;
          canvas.height = H * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.38, 12, W * 0.5, H * 0.5, 230);
        bgGrad.addColorStop(0, gameId === 'flashcatch' ? '#0E294A' : gameId === 'rhythmpulse' ? '#1E143B' : '#0B1D3B');
        bgGrad.addColorStop(1, '#050814');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        for (let i = 0; i < 16; i++) {
          const sx = (i * 57 + 19) % W;
          const sy = ((i * 71 + fcElapsedRef.current * 24) % (H + 20)) - 10;
          ctx.fillRect(sx, sy, 2, 2);
        }

        if (gameId === 'targetblitz') {
          // Subtle radar reticle grid
          ctx.strokeStyle = 'rgba(59, 130, 246, 0.12)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(W / 2, H / 2, 70, 0, Math.PI * 2);
          ctx.arc(W / 2, H / 2, 135, 0, Math.PI * 2);
          ctx.moveTo(W / 2, 0);
          ctx.lineTo(W / 2, H);
          ctx.moveTo(0, H / 2);
          ctx.lineTo(W, H / 2);
          ctx.stroke();

          for (const t of blitzTargetsRef.current) {
            ctx.save();
            ctx.translate(t.x, t.y);
            if (t.kind === 'trap') {
              ctx.fillStyle = '#E11D48';
              ctx.beginPath();
              ctx.arc(0, 0, t.r, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#FDA4AF';
              ctx.lineWidth = 2.5;
              ctx.stroke();
              ctx.fillStyle = '#FFFFFF';
              ctx.font = `bold ${Math.round(t.r)}px sans-serif`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('✕', 0, 1);
            } else {
              const outer = t.kind === 'gold' ? '#FACC15' : '#2563EB';
              const inner = t.kind === 'gold' ? '#FEF08A' : '#38BDF8';
              ctx.fillStyle = outer;
              ctx.beginPath();
              ctx.arc(0, 0, t.r, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 2;
              ctx.stroke();
              // Bullseye center ring
              ctx.fillStyle = inner;
              ctx.beginPath();
              ctx.arc(0, 0, t.r * 0.44, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
          blitzParticlesRef.current.draw(ctx);
        } else if (gameId === 'flashcatch') {
          if (fcMagnetRef.current > 0) {
            const pulseR = 92 + Math.sin(fcElapsedRef.current * 14) * 8;
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
            ctx.lineWidth = 2.4;
            ctx.beginPath();
            ctx.arc(fcShipXRef.current, H - 46, pulseR, Math.PI, Math.PI * 2);
            ctx.stroke();
          }
          for (const it of fcItemsRef.current) {
            ctx.save();
            ctx.translate(it.x, it.y);
            if (it.kind === 'star') {
              ctx.rotate(fcElapsedRef.current * 2.5);
              ctx.fillStyle = '#FACC15';
              ctx.beginPath();
              for (let i = 0; i < 10; i++) {
                const rad = i % 2 === 0 ? 11.5 : 5;
                const a = (i * Math.PI) / 5 - Math.PI / 2;
                if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
                else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
              }
              ctx.closePath();
              ctx.fill();
              ctx.strokeStyle = '#FEF9C3';
              ctx.lineWidth = 1.2;
              ctx.stroke();
            } else if (it.kind === 'comet') {
              // Fast cyan-gold shooting comet
              ctx.fillStyle = 'rgba(56, 189, 248, 0.32)';
              ctx.beginPath();
              ctx.moveTo(-8, 0);
              ctx.lineTo(0, -24);
              ctx.lineTo(8, 0);
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#38BDF8';
              ctx.beginPath();
              ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#FEF08A';
              ctx.beginPath();
              ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
              ctx.fill();
            } else if (it.kind === '2x') {
              ctx.fillStyle = '#A855F7';
              ctx.beginPath();
              for (let k = 0; k < 6; k++) {
                const a = (k * Math.PI) / 3;
                if (k === 0) ctx.moveTo(Math.cos(a) * 12, Math.sin(a) * 12);
                else ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
              }
              ctx.closePath();
              ctx.fill();
              ctx.fillStyle = '#FFFFFF';
              ctx.font = '900 9px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('2X', 0, 0.5);
            } else if (it.kind === 'shield') {
              ctx.fillStyle = 'rgba(34, 211, 238, 0.28)';
              ctx.beginPath();
              ctx.arc(0, 0, 12, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#22D3EE';
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.fillStyle = '#E0F2FE';
              ctx.font = '900 10px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('S', 0, 0.5);
            } else {
              // Bomb with danger pulse ring & fuse spark
              ctx.fillStyle = 'rgba(239, 68, 68, 0.22)';
              ctx.beginPath();
              ctx.arc(0, 0, 15, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#DC2626';
              ctx.beginPath();
              ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = '#FCA5A5';
              ctx.lineWidth = 2;
              ctx.stroke();
              ctx.fillStyle = '#FDE047';
              ctx.beginPath();
              ctx.arc(5, -10, 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          // Articulated Magnet Catcher Ship
          ctx.save();
          ctx.translate(fcShipXRef.current, H - 46);
          ctx.rotate(fcTiltRef.current);
          if (fcShieldRef.current > 0) {
            ctx.strokeStyle = '#22D3EE';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, 30, 0, Math.PI * 2);
            ctx.stroke();
          }
          const fl = 11 + Math.sin(fcElapsedRef.current * 40) * 4 + Math.abs(fcTiltRef.current) * 14;
          ctx.fillStyle = fcDoubleRef.current > 0 ? '#C084FC' : '#F97316';
          ctx.beginPath();
          ctx.moveTo(-6, 9);
          ctx.lineTo(0, 9 + fl);
          ctx.lineTo(6, 9);
          ctx.closePath();
          ctx.fill();

          // Wing energy scoop arms
          ctx.fillStyle = '#0284C7';
          ctx.beginPath();
          ctx.moveTo(-28, -4);
          ctx.lineTo(-16, -15);
          ctx.lineTo(-12, 4);
          ctx.moveTo(28, -4);
          ctx.lineTo(16, -15);
          ctx.lineTo(12, 4);
          ctx.fill();

          // Main hull
          ctx.fillStyle = '#38BDF8';
          ctx.beginPath();
          ctx.roundRect(-24, -10, 48, 18, 9);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = '#E0F2FE';
          ctx.fillRect(-10, -6, 20, 5);
          ctx.restore();

          fcParticlesRef.current.draw(ctx);
        } else {
          // RhythmPulse synced audio-visual rings + equalizer bars
          const prog = sound.getRhythmBeatProgress();
          const nearBeat = Math.min(prog, 1 - prog) < 0.16;
          const isGoldBeat = rpBeatKindRef.current === 'gold';

          // Equalizer bars radiating around center
          for (let i = 0; i < 16; i++) {
            const ang = (i * Math.PI * 2) / 16;
            const amp = 10 + Math.abs(Math.sin(prog * Math.PI + i * 0.7)) * (nearBeat ? 26 : 16);
            ctx.strokeStyle = isGoldBeat ? 'rgba(250,204,21,0.45)' : 'rgba(56,189,248,0.4)';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(W / 2 + Math.cos(ang) * 62, H / 2 + Math.sin(ang) * 62);
            ctx.lineTo(W / 2 + Math.cos(ang) * (62 + amp), H / 2 + Math.sin(ang) * (62 + amp));
            ctx.stroke();
          }

          ctx.strokeStyle = nearBeat ? '#4ADE80' : '#38BDF8';
          ctx.lineWidth = nearBeat ? 6 : 4.5;
          ctx.beginPath();
          ctx.arc(W / 2, H / 2, 54, 0, Math.PI * 2);
          ctx.stroke();

          if (!rpBeatHitRef.current) {
            ctx.strokeStyle = nearBeat ? '#4ADE80' : isGoldBeat ? '#FACC15' : '#A855F7';
            ctx.lineWidth = isGoldBeat ? 5 : 4;
            ctx.beginPath();
            ctx.arc(W / 2, H / 2, rpRingRef.current, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Live Same-Screen Rival Beat Pulse & Score Strip
          if (isLobbyRef.current && oppLiveRef.current) {
            const ol = oppLiveRef.current;
            const oppColor = lobbyRoleRef.current === 'guest' ? '#38BDF8' : '#FB7185';
            if (rpOppPulseRef.current.alpha > 0.02) {
              ctx.save();
              ctx.globalAlpha = rpOppPulseRef.current.alpha;
              ctx.strokeStyle = oppColor;
              ctx.lineWidth = 4;
              ctx.beginPath();
              ctx.arc(W / 2, H / 2, rpOppPulseRef.current.r, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();
            }
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.beginPath();
            ctx.roundRect(W / 2 - 96, 54, 192, 22, 11);
            ctx.fill();
            ctx.strokeStyle = oppColor;
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.fillStyle = oppColor;
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.fillText(
              `RIVAL: ${ol.t ?? 0} PTS • ${ol.x ?? 0} STREAK`,
              W / 2,
              68
            );
          }

          ctx.fillStyle = isGoldBeat ? '#FACC15' : '#7DD3FC';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(isGoldBeat ? '128 BPM · GOLD BEAT (2× PTS)' : '128 BPM · SYNCED BEAT', W / 2, 42);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 15px sans-serif';
          ctx.fillText(rpMsgRef.current, W / 2, H - 44);
          rpParticlesRef.current.draw(ctx);
        }
      }

      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [finishGame, gameId]);

  // Animated 60fps Cyber-Gunslinger Showdown Canvas for ReactionDuel
  useEffect(() => {
    if (gameId !== 'reactionduel') return;
    let raf = 0;
    const renderDuel = (nowMs: number) => {
      const canvas = duelCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const t = nowMs / 1000;
          const dW = 308;
          const dH = 180;
          const dpr = window.devicePixelRatio || 1;
          if (canvas.width !== dW * dpr || canvas.height !== dH * dpr) {
            canvas.width = dW * dpr;
            canvas.height = dH * dpr;
          }
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          const skyGrad = ctx.createLinearGradient(0, 0, 0, dH);
          skyGrad.addColorStop(0, '#090D1F');
          skyGrad.addColorStop(0.65, '#1E1B4B');
          skyGrad.addColorStop(1, '#311042');
          ctx.fillStyle = skyGrad;
          ctx.fillRect(0, 0, dW, dH);

          // Neon canyon silhouette + sweeping spotlights
          ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
          ctx.beginPath();
          ctx.moveTo(48 + Math.sin(t * 1.4) * 6, 0);
          ctx.lineTo(14, dH - 42);
          ctx.lineTo(98, dH - 42);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(dW - 48 - Math.sin(t * 1.4) * 6, 0);
          ctx.lineTo(dW - 98, dH - 42);
          ctx.lineTo(dW - 14, dH - 42);
          ctx.closePath();
          ctx.fill();

          // Drifting dust motes
          ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
          for (let i = 0; i < 14; i++) {
            const mx = ((i * 39 + t * 28) % dW);
            const my = 20 + ((i * 29) % (dH - 68));
            ctx.fillRect(mx, my, 2, 2);
          }

          ctx.fillStyle = '#0B1120';
          ctx.fillRect(0, dH - 42, dW, 42);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, dH - 42);
          ctx.lineTo(dW, dH - 42);
          ctx.stroke();

          // Pulsing Center Hologram Signal Reticle
          const orbColor =
            duelPhase === 'GO'
              ? '#10B981'
              : duelPhase === 'FEINT'
                ? '#F59E0B'
                : duelPhase === 'WAIT'
                  ? '#EF4444'
                  : '#38BDF8';
          const pulse = duelPhase === 'GO' ? 24 + Math.sin(t * 18) * 3 : 21 + Math.sin(t * 4) * 1.5;
          ctx.strokeStyle = orbColor + '55';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(dW / 2, 46, pulse + 6, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = orbColor;
          ctx.beginPath();
          ctx.arc(dW / 2, 46, pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.fillStyle = '#0F172A';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            duelPhase === 'GO' ? 'DRAW!' : duelPhase === 'FEINT' ? 'FAKE' : duelPhase === 'WAIT' ? 'HOLD' : 'DONE',
            dW / 2,
            46
          );

          const amRedDuel = Boolean(lobbyMatch && lobbyMatch.role === 'guest');
          const myColor = amRedDuel ? '#F43F5E' : '#38BDF8';
          const oppColor = amRedDuel ? '#38BDF8' : '#F43F5E';

          // Laser Draw Shot Bolt & Muzzle Flash
          if (duelFlashColor !== 'none') {
            const pWonShot = duelFlashColor === 'player';
            const boltColor = pWonShot ? myColor : oppColor;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.moveTo(78, dH - 70);
            ctx.lineTo(dW - 78, dH - 70);
            ctx.stroke();
            ctx.strokeStyle = boltColor;
            ctx.lineWidth = 2.5;
            ctx.stroke();

            const mx = pWonShot ? 78 : dW - 78;
            ctx.fillStyle = '#FACC15';
            ctx.beginPath();
            ctx.arc(mx, dH - 70, 9 + Math.sin(t * 30) * 3, 0, Math.PI * 2);
            ctx.fill();
          }

          const drawGunslinger = (gx: number, facing: 1 | -1, color: string, armed: boolean) => {
            const breathe = Math.sin(t * 3.5 + gx) * 1.4;
            ctx.save();
            ctx.translate(gx, dH - 42);
            // Legs
            ctx.strokeStyle = '#94A3B8';
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(-6, 0); ctx.lineTo(-4, -22);
            ctx.moveTo(6, 0); ctx.lineTo(4, -22);
            ctx.stroke();
            // Cyber cloak + torso
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(-14, -12 + breathe);
            ctx.lineTo(-10, -48 + breathe);
            ctx.lineTo(10, -48 + breathe);
            ctx.lineTo(14, -12 + breathe);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = 1.4;
            ctx.stroke();
            // Arm + blaster
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(facing * 4, -40 + breathe);
            ctx.lineTo(facing * (armed ? 24 : 13), armed ? -40 + breathe : -28 + breathe);
            ctx.stroke();
            if (armed) {
              ctx.fillStyle = '#F8FAFC';
              ctx.fillRect(facing > 0 ? 22 : -30, -44 + breathe, 8, 5);
            }
            // Wide cowboy visor hat & head
            ctx.fillStyle = '#0F172A';
            ctx.beginPath();
            ctx.arc(0, -58 + breathe, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = color;
            ctx.fillRect(facing > 0 ? 1 : -7, -60 + breathe, 6, 3);
            ctx.fillStyle = '#1E293B';
            ctx.beginPath();
            ctx.roundRect(-14, -67 + breathe, 28, 3.5, 2);
            ctx.fill();
            ctx.restore();
          };

          drawGunslinger(56, 1, myColor, duelPhase === 'GO' || duelFlashColor === 'player');
          drawGunslinger(dW - 56, -1, oppColor, duelPhase === 'GO' || duelFlashColor === 'ai');
        }
      }
      raf = requestAnimationFrame(renderDuel);
    };
    raf = requestAnimationFrame(renderDuel);
    return () => cancelAnimationFrame(raf);
  }, [duelFlashColor, duelPhase, gameId, lobbyMatch]);

  const handleBlitzTap = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING' || gameId !== 'targetblitz') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * W;
    const ty = ((e.clientY - rect.top) / rect.height) * H;

    let hitIdx = -1;
    let bestDist = Infinity;
    blitzTargetsRef.current.forEach((t, i) => {
      const d = Math.hypot(tx - t.x, ty - t.y);
      if (d <= t.r + 8 && d < bestDist) {
        bestDist = d;
        hitIdx = i;
      }
    });

    if (hitIdx >= 0) {
      const t = blitzTargetsRef.current[hitIdx];
      blitzTargetsRef.current.splice(hitIdx, 1);
      if (t.kind === 'trap') {
        setStreak(0);
        setScore((s) => Math.max(0, s - 25));
        sound.playError();
        haptics.error();
        blitzParticlesRef.current.burst(t.x, t.y, '#EF4444', 12, 100);
        blitzParticlesRef.current.popup(t.x, t.y - 8, '-25 DECOY', '#FCA5A5');
      } else {
        const bullseye = bestDist <= t.r * 0.48;
        const ns = streakRef.current + 1;
        setStreak(ns);
        const pts = (t.kind === 'gold' ? 65 : bullseye ? 45 : 25) + Math.min(25, ns * 2);
        setScore((s) => s + pts);
        sound.playScore();
        haptics.score();
        blitzParticlesRef.current.burst(t.x, t.y, t.kind === 'gold' ? '#FACC15' : '#38BDF8', 12, 100);
        blitzParticlesRef.current.popup(
          t.x,
          t.y - 8,
          bullseye ? `BULLSEYE +${pts}` : `+${pts}`,
          t.kind === 'gold' ? '#FDE047' : '#7DD3FC'
        );
      }
    }
  }, [gameId]);

  const handleRhythmTap = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || gameId !== 'rhythmpulse') return;
    if (rpBeatHitRef.current) return;
    const prog = sound.getRhythmBeatProgress();
    const beatErr = Math.min(prog, 1 - prog);
    const mult = rpBeatKindRef.current === 'gold' ? 2 : 1;
    let nextStreak = streak;
    let nextScore = scoreRef.current;
    let hitPts = 0;
    if (beatErr <= 0.15) {
      rpBeatHitRef.current = true;
      rpArmedRef.current = false;
      nextStreak = streak + 1;
      setStreak(nextStreak);
      hitPts = 50 * Math.min(4, 1 + Math.floor(nextStreak / 3)) * mult;
      nextScore = scoreRef.current + hitPts;
      setScore(nextScore);
      rpMsgRef.current = `PERFECT! +${hitPts}`;
      sound.playMatch();
      haptics.score();
      rpParticlesRef.current.burst(W / 2, H / 2, '#4ADE80', 14, 110);
    } else if (beatErr <= 0.28) {
      rpBeatHitRef.current = true;
      rpArmedRef.current = false;
      nextStreak = streak + 1;
      setStreak(nextStreak);
      hitPts = 25 * mult;
      nextScore = scoreRef.current + hitPts;
      setScore(nextScore);
      rpMsgRef.current = `GOOD! +${hitPts}`;
      sound.playScore();
      haptics.tap();
      rpParticlesRef.current.burst(W / 2, H / 2, '#38BDF8', 8, 80);
    } else {
      nextStreak = 0;
      setStreak(0);
      rpMsgRef.current = 'OFF BEAT!';
      sound.playError();
      haptics.error();
    }
    rpHitSeqRef.current += 1;
    rpLastHitPtsRef.current = hitPts;
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: nextStreak,
          y: rpHitSeqRef.current,
          s: hitPts,
          p: 1,
          t: nextScore,
        },
        true
      );
    }
  }, [gameId, reportLobbyLive, streak]);

  const triggerMagnet = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || gameId !== 'flashcatch' || fcMagnetCdRef.current > 0) return;
    fcMagnetRef.current = 3.2;
    fcMagnetCdRef.current = 6.5;
    setMagnetReady(false);
    sound.playPowerUp();
    haptics.powerUp();
  }, [gameId]);

  const triggerPhaseShield = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || gameId !== 'laserdodger' || !phaseReady) return;
    phaseShieldRef.current = true;
    setPhaseShieldUp(true);
    setPhaseReady(false);
    sound.playPowerUp();
    haptics.powerUp();
    window.setTimeout(() => {
      if (stateRef.current === 'PLAYING') setPhaseReady(true);
    }, 5500);
  }, [gameId, phaseReady]);

  const moveLaserPlayer = useCallback(
    (dr: number, dc: number) => {
      if (stateRef.current !== 'PLAYING' || gameId !== 'laserdodger') return;
      haptics.move();
      sound.playMove();
      setLaserPos((p) => {
        const nr = Math.max(0, Math.min(3, p.r + dr));
        const nc = Math.max(0, Math.min(3, p.c + dc));
        const idx = nr * 4 + nc;
        setBonusCell((bc) => {
          if (bc === idx) {
            setScore((s) => s + 40);
            sound.playPowerUp();
            haptics.powerUp();
            return null;
          }
          return bc;
        });
        return { r: nr, c: nc };
      });
    },
    [gameId]
  );

  const handleDuelTap = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || gameId !== 'reactionduel') return;
    if (duelPhaseRef.current === 'RESULT') return;

    const curRound = duelRoundRef.current;
    const isLobby = isLobbyRef.current;

    if (!isLobby) {
      if (duelPhase === 'WAIT' || duelPhase === 'FEINT') {
        if (duelTimeoutRef.current) window.clearTimeout(duelTimeoutRef.current);
        if (feintTimeoutRef.current) window.clearTimeout(feintTimeoutRef.current);
        sound.playError();
        haptics.error();
        setDuelFlashColor('ai');
        setDuelMsg(
          duelPhase === 'FEINT' ? 'BAITED BY DECOY! False Start' : 'FALSE START! Wait for GREEN'
        );
        duelPhaseRef.current = 'RESULT';
        setDuelPhase('RESULT');
        window.setTimeout(() => {
          if (curRound >= 5) finishGame(duelWinsRef.current >= 3);
          else {
            const nextR = curRound + 1;
            duelRoundRef.current = nextR;
            setDuelRound(nextR);
            scheduleDuelRound();
          }
        }, 980);
      } else if (duelPhase === 'GO') {
        const reactMs = Math.round(performance.now() - goTimeRef.current);
        const aiMs = Math.round(420 - diffRef.current.aiSmartness * 165);
        const wonRound = reactMs <= aiMs;
        duelPhaseRef.current = 'RESULT';
        setDuelPhase('RESULT');
        if (wonRound) {
          setDuelFlashColor('player');
          const pts = Math.max(30, 145 - Math.floor(reactMs / 4));
          setScore((s) => s + pts);
          duelWinsRef.current += 1;
          setDuelWins(duelWinsRef.current);
          setDuelMsg(`OUTDREW AI! ${reactMs}ms vs ${aiMs}ms`);
          sound.playScore();
          haptics.score();
        } else {
          setDuelFlashColor('ai');
          setDuelMsg(`TOO SLOW! ${reactMs}ms vs AI ${aiMs}ms`);
          sound.playError();
          haptics.error();
        }
        window.setTimeout(() => {
          if (curRound >= 5) {
            finishGame(duelWinsRef.current >= 3);
          } else {
            const nextR = curRound + 1;
            duelRoundRef.current = nextR;
            setDuelRound(nextR);
            scheduleDuelRound();
          }
        }, 1050);
      }
      return;
    }

    // Multiplayer Lobby PvP Showdown (zero AI)
    const isFalseStart = duelPhaseRef.current === 'WAIT' || duelPhaseRef.current === 'FEINT';
    const wasFeint = duelPhaseRef.current === 'FEINT';
    const reactMs = isFalseStart
      ? 0
      : Math.max(1, Math.min(2000, Math.round(performance.now() - goTimeRef.current)));

    if (duelTimeoutRef.current) window.clearTimeout(duelTimeoutRef.current);
    if (feintTimeoutRef.current) window.clearTimeout(feintTimeoutRef.current);
    if (duelWaitIntervalRef.current) {
      window.clearInterval(duelWaitIntervalRef.current);
      duelWaitIntervalRef.current = null;
    }

    duelPhaseRef.current = 'RESULT';
    setDuelPhase('RESULT');
    reportLobbyLive(
      {
        x: reactMs,
        y: curRound,
        p: isFalseStart ? 2 : 1,
        x2: duelWinsRef.current,
        t: scoreRef.current,
      },
      true
    );

    const resolvePvpRound = (oppMs: number | null, oppFalseStart: boolean) => {
      if (stateRef.current !== 'PLAYING') return;
      let wonRound = false;
      if (oppMs === null) {
        if (!isFalseStart) {
          wonRound = true;
          const pts = Math.max(30, 145 - Math.floor(reactMs / 4));
          scoreRef.current += pts;
          setScore(scoreRef.current);
          duelWinsRef.current += 1;
          setDuelWins(duelWinsRef.current);
          setDuelFlashColor('player');
          setDuelMsg(`OUTDREW RIVAL! ${reactMs}ms`);
          sound.playScore();
          haptics.score();
        } else {
          setDuelFlashColor('ai');
          setDuelMsg(wasFeint ? 'BAITED BY DECOY!' : 'FALSE START!');
          sound.playError();
          haptics.error();
        }
      } else if (isFalseStart && oppFalseStart) {
        setDuelFlashColor('none');
        setDuelMsg('BOTH FALSE STARTED! Draw');
        sound.playTap();
      } else if (isFalseStart) {
        setDuelFlashColor('ai');
        setDuelMsg(wasFeint ? 'BAITED! Rival wins round' : 'FALSE START! Rival wins round');
        sound.playError();
        haptics.error();
      } else if (oppFalseStart) {
        wonRound = true;
        const pts = Math.max(35, 145 - Math.floor(reactMs / 4));
        scoreRef.current += pts;
        setScore(scoreRef.current);
        duelWinsRef.current += 1;
        setDuelWins(duelWinsRef.current);
        setDuelFlashColor('player');
        setDuelMsg(`RIVAL FALSE START! You win (${reactMs}ms)`);
        sound.playScore();
        haptics.score();
      } else if (reactMs < oppMs || (reactMs === oppMs && lobbyRoleRef.current === 'host')) {
        wonRound = true;
        const pts = Math.max(30, 145 - Math.floor(reactMs / 4));
        scoreRef.current += pts;
        setScore(scoreRef.current);
        duelWinsRef.current += 1;
        setDuelWins(duelWinsRef.current);
        setDuelFlashColor('player');
        setDuelMsg(`OUTDREW RIVAL! ${reactMs}ms vs ${oppMs}ms`);
        sound.playScore();
        haptics.score();
      } else {
        setDuelFlashColor('ai');
        setDuelMsg(`TOO SLOW! ${reactMs}ms vs ${oppMs}ms`);
        sound.playError();
        haptics.error();
      }

      reportLobbyLive(
        {
          x: reactMs,
          y: curRound,
          p: isFalseStart ? 2 : 1,
          x2: duelWinsRef.current,
          t: scoreRef.current,
        },
        true
      );

      window.setTimeout(() => {
        if (stateRef.current !== 'PLAYING') return;
        if (curRound >= 5) {
          finishGame(duelWinsRef.current >= 3 || (wonRound && duelWinsRef.current >= 3));
        } else {
          const nextR = curRound + 1;
          duelRoundRef.current = nextR;
          setDuelRound(nextR);
          scheduleDuelRound();
        }
      }, 1050);
    };

    const curOpp = oppLiveRef.current;
    if (curOpp && curOpp.y === curRound) {
      resolvePvpRound(curOpp.x, curOpp.p === 2);
      return;
    }

    setDuelMsg(isFalseStart ? 'FALSE START! Waiting for rival...' : `${reactMs}ms! Waiting for rival...`);
    const startedWaitAt = performance.now();
    duelWaitIntervalRef.current = window.setInterval(() => {
      const oppNow = oppLiveRef.current;
      if (oppNow && oppNow.y === curRound) {
        if (duelWaitIntervalRef.current) {
          window.clearInterval(duelWaitIntervalRef.current);
          duelWaitIntervalRef.current = null;
        }
        resolvePvpRound(oppNow.x, oppNow.p === 2);
      } else if (performance.now() - startedWaitAt >= 2400) {
        if (duelWaitIntervalRef.current) {
          window.clearInterval(duelWaitIntervalRef.current);
          duelWaitIntervalRef.current = null;
        }
        resolvePvpRound(null, false);
      }
    }, 60);
  }, [duelPhase, finishGame, gameId, reportLobbyLive, scheduleDuelRound]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameId === 'laserdodger') {
        if (e.key === 'ArrowUp') { e.preventDefault(); moveLaserPlayer(-1, 0); }
        if (e.key === 'ArrowDown') { e.preventDefault(); moveLaserPlayer(1, 0); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); moveLaserPlayer(0, -1); }
        if (e.key === 'ArrowRight') { e.preventDefault(); moveLaserPlayer(0, 1); }
        if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          triggerPhaseShield();
        }
      } else if (gameId === 'flashcatch') {
        if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') fcKeysRef.current.left = true;
        if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') fcKeysRef.current.right = true;
        if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          triggerMagnet();
        }
      } else if (gameId === 'rhythmpulse' && (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp')) {
        e.preventDefault();
        handleRhythmTap();
      } else if (gameId === 'reactionduel' && (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp')) {
        e.preventDefault();
        handleDuelTap();
      } else if (gameId === 'colorsprint' && ['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        if (stateRef.current !== 'PLAYING') return;
        const targetIdx = colorRule === 'ink' ? inkIdx : wordIdx;
        if (idx === targetIdx) {
          const ns = streak + 1;
          setStreak(ns);
          setScore((s) => s + 25 + ns * 5);
          sound.playScore();
          haptics.score();
        } else {
          setStreak(0);
          sound.playError();
          haptics.error();
        }
        nextColorPrompt();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') fcKeysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') fcKeysRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    colorRule,
    gameId,
    handleDuelTap,
    handleRhythmTap,
    inkIdx,
    moveLaserPlayer,
    nextColorPrompt,
    streak,
    triggerMagnet,
    triggerPhaseShield,
    wordIdx,
  ]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={score >= 180}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5 text-xs font-mono">
          {gameId !== 'flashcatch' && gameId !== 'reactionduel' && gameId !== 'laserdodger' && (
            <span className="flex items-center gap-1 text-sky-300 font-bold">
              <Clock className="w-3.5 h-3.5" />
              {timeLeft}s
            </span>
          )}
          {(gameId === 'laserdodger' || gameId === 'flashcatch') && (
            <span className="flex items-center gap-0.5">
              {[0, 1, 2].map((i) => (
                <Heart
                  key={i}
                  className={`w-3.5 h-3.5 ${
                    i < hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
                  }`}
                />
              ))}
            </span>
          )}
        </div>
      }
    >
      <div className="w-full max-w-[340px] mx-auto select-none">
        {gameId === 'targetblitz' && (
          <div className="space-y-2">
            <p className="text-center text-[11px] font-semibold text-sky-300">
              Tap drifting bullseyes fast — center hits pay bonus! Avoid red ✕
            </p>
            <canvas
              ref={canvasRef}
              onPointerDown={handleBlitzTap}
              className="w-full aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none cursor-crosshair"
            />
          </div>
        )}

        {(gameId === 'flashcatch' || gameId === 'rhythmpulse') && (
          <div className="space-y-3">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                if (gameId === 'rhythmpulse') handleRhythmTap();
                else {
                  const rect = e.currentTarget.getBoundingClientRect();
                  fcDragRef.current = ((e.clientX - rect.left) / rect.width) * W;
                }
              }}
              onPointerMove={(e) => {
                if (gameId === 'flashcatch' && (e.buttons > 0 || e.pointerType === 'touch')) {
                  const rect = e.currentTarget.getBoundingClientRect();
                  fcDragRef.current = ((e.clientX - rect.left) / rect.width) * W;
                }
              }}
              onPointerUp={() => {
                fcDragRef.current = null;
              }}
              className="w-full aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none"
            />
            {gameId === 'flashcatch' ? (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <HoldButton
                    onHoldStart={() => {
                      fcKeysRef.current.left = true;
                      haptics.move();
                    }}
                    onHoldEnd={() => {
                      fcKeysRef.current.left = false;
                    }}
                    className="h-14 rounded-2xl bg-slate-800 active:bg-blue-600 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    Left
                  </HoldButton>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      triggerMagnet();
                    }}
                    disabled={!magnetReady}
                    className={`h-14 rounded-2xl font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none ${
                      magnetReady
                        ? 'bg-cyan-500 text-slate-950 active:scale-95'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    <Magnet className="w-4 h-4" />
                    {magnetReady ? 'Magnet' : 'Wait'}
                  </button>
                  <HoldButton
                    onHoldStart={() => {
                      fcKeysRef.current.right = true;
                      haptics.move();
                    }}
                    onHoldEnd={() => {
                      fcKeysRef.current.right = false;
                    }}
                    className="h-14 rounded-2xl bg-slate-800 active:bg-blue-600 text-white font-bold flex items-center justify-center gap-1 cursor-pointer"
                  >
                    Right
                    <ArrowRight className="w-5 h-5" />
                  </HoldButton>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleRhythmTap();
                }}
                className="w-full h-14 rounded-2xl bg-blue-600 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg touch-none"
              >
                <Zap className="w-4 h-4" />
                HIT BEAT (Z)
              </button>
            )}
          </div>
        )}

        {gameId === 'laserdodger' && (
          <div className="space-y-3">
            <div className="relative p-3 rounded-2xl bg-gradient-to-b from-[#0C1633] to-[#060B18] border border-slate-700/90 shadow-inner">
              <div className="grid grid-cols-4 gap-2 relative z-10">
                {Array.from({ length: 16 }, (_, idx) => {
                  const r = Math.floor(idx / 4);
                  const c = idx % 4;
                  const isPlayer = laserPos.r === r && laserPos.c === c;
                  const oppLive = lobbyMatch?.opponentLive;
                  const isRival =
                    Boolean(lobbyMatch && oppLive && oppLive.s !== 0) &&
                    oppLive!.y === r &&
                    oppLive!.x === c;
                  const amRed = lobbyMatch?.role === 'guest';
                  const danger = warnCells.includes(idx);
                  const isBonus = bonusCell === idx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        if (Math.abs(r - laserPos.r) + Math.abs(c - laserPos.c) === 1) {
                          moveLaserPlayer(r - laserPos.r, c - laserPos.c);
                        }
                      }}
                      className={`aspect-square rounded-xl border flex items-center justify-center transition-all cursor-pointer relative touch-none overflow-hidden ${
                        danger
                          ? firing
                            ? 'bg-rose-600/85 border-rose-200 shadow-lg shadow-rose-500/50 scale-[0.98]'
                            : 'bg-amber-500/25 border-amber-400 animate-pulse'
                          : isBonus
                            ? 'bg-amber-500/20 border-amber-400 shadow-md shadow-amber-500/20'
                            : 'bg-slate-900/90 border-slate-700/80 hover:border-slate-500'
                      }`}
                    >
                      {danger && (
                        <span
                          className={`absolute inset-x-0 top-1/2 -translate-y-1/2 h-1.5 ${
                            firing ? 'bg-white shadow-[0_0_10px_#fff]' : 'border-t border-dashed border-amber-300/80'
                          }`}
                        />
                      )}
                      {isBonus && !isPlayer && !isRival && (
                        <span className="relative z-10 text-amber-300 font-bold text-base drop-shadow">★</span>
                      )}
                      {isPlayer && (
                        <span
                          key={`${laserPos.r}-${laserPos.c}`}
                          className={`relative z-10 ${isRival ? 'w-5 h-5 -translate-x-1.5' : 'w-8 h-8'} rounded-lg border-2 border-white shadow-md animate-tile-spawn flex items-center justify-center ${
                            phaseShieldUp
                              ? 'bg-cyan-400 ring-2 ring-cyan-200'
                              : amRed
                                ? 'bg-rose-500'
                                : 'bg-blue-500'
                          }`}
                        >
                          <span className="w-3.5 h-1.5 rounded-full bg-white/90 -mt-1.5" />
                        </span>
                      )}
                      {isRival && (
                        <span
                          className={`relative z-10 ${isPlayer ? 'w-5 h-5 translate-x-1.5' : 'w-8 h-8'} rounded-lg border-2 border-white/90 shadow-md flex items-center justify-center ${
                            oppLive?.p === 1 ? 'ring-2 ring-cyan-300' : ''
                          } ${amRed ? 'bg-blue-500' : 'bg-rose-500'}`}
                        >
                          <span className="w-3.5 h-1.5 rounded-full bg-white/90 -mt-1.5" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div className="grid grid-cols-3 gap-1.5 w-[168px]">
                <div />
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    moveLaserPlayer(-1, 0);
                  }}
                  className="h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer touch-none"
                  aria-label="Up"
                >
                  <ArrowUp className="w-5 h-5" />
                </button>
                <div />
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    moveLaserPlayer(0, -1);
                  }}
                  className="h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer touch-none"
                  aria-label="Left"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    moveLaserPlayer(1, 0);
                  }}
                  className="h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer touch-none"
                  aria-label="Down"
                >
                  <ArrowDown className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    moveLaserPlayer(0, 1);
                  }}
                  className="h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer touch-none"
                  aria-label="Right"
                >
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  triggerPhaseShield();
                }}
                disabled={!phaseReady}
                className={`flex-1 h-14 rounded-2xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer touch-none ${
                  phaseReady
                    ? 'bg-cyan-500 text-slate-950 active:scale-95 shadow-md'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                <Shield className="w-4 h-4" />
                {phaseShieldUp ? 'SHIELD ON' : phaseReady ? 'Phase Shield' : 'Recharging'}
              </button>
            </div>
          </div>
        )}

        {gameId === 'colorsprint' && (
          <div className="p-4 rounded-2xl bg-[#0B1224] border border-slate-800 space-y-4 text-center">
            <div className="flex items-center justify-between text-xs font-bold">
              <span
                className={`px-2.5 py-1 rounded-lg ${
                  colorRule === 'ink'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}
              >
                {colorRule === 'ink' ? 'RULE: MATCH INK COLOR' : 'RULE: MATCH WRITTEN WORD'}
              </span>
              <span className="font-mono text-emerald-400">{streak} streak</span>
            </div>
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-blue-500 transition-all duration-75"
                style={{ width: `${promptPct}%` }}
              />
            </div>
            <div className="py-6 rounded-2xl bg-slate-950 border border-slate-800">
              <span
                key={`${wordIdx}-${inkIdx}-${colorRule}`}
                className="inline-block font-display text-4xl font-extrabold tracking-wide animate-tile-spawn"
                style={{ color: COLOR_OPTIONS[inkIdx].hex }}
              >
                {COLOR_OPTIONS[wordIdx].name}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {COLOR_OPTIONS.map((opt, idx) => (
                <button
                  key={opt.name}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    if (gameState !== 'PLAYING') return;
                    const targetIdx = colorRule === 'ink' ? inkIdx : wordIdx;
                    if (idx === targetIdx) {
                      const ns = streak + 1;
                      setStreak(ns);
                      setScore((s) => s + 25 + ns * 5);
                      sound.playScore();
                      haptics.score();
                    } else {
                      setStreak(0);
                      sound.playError();
                      haptics.error();
                    }
                    nextColorPrompt();
                  }}
                  className="h-14 rounded-2xl font-display font-bold text-sm text-white border border-white/15 cursor-pointer active:scale-95 shadow touch-none"
                  style={{ backgroundColor: opt.hex }}
                >
                  {opt.name} ({idx + 1})
                </button>
              ))}
            </div>
          </div>
        )}

        {gameId === 'reactionduel' && (
          <div className="p-4 rounded-2xl bg-[#0B1224] border border-slate-800 space-y-3 text-center">
            <div className="flex justify-between text-xs font-mono text-slate-400">
              <span>Round {duelRound}/5</span>
              <span className="text-emerald-400 font-bold">Wins: {duelWins}</span>
            </div>
            <canvas
              ref={duelCanvasRef}
              onPointerDown={(e) => {
                e.preventDefault();
                handleDuelTap();
              }}
              className="w-full aspect-[308/180] rounded-2xl border border-slate-700 cursor-pointer touch-none"
            />
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleDuelTap();
              }}
              className={`w-full h-16 rounded-2xl font-display text-lg font-extrabold transition-all cursor-pointer active:scale-[0.98] flex flex-col items-center justify-center border-2 touch-none ${
                duelPhase === 'GO'
                  ? 'bg-emerald-500 border-emerald-200 text-slate-950 shadow-xl shadow-emerald-500/30'
                  : duelPhase === 'FEINT'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                    : duelPhase === 'WAIT'
                      ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                      : 'bg-slate-900 border-blue-500/40 text-white'
              }`}
            >
              <span>
                {duelPhase === 'GO'
                  ? 'FIRE NOW!'
                  : duelPhase === 'FEINT'
                    ? 'HOLD — DECOY!'
                    : duelPhase === 'WAIT'
                      ? 'WAIT FOR GREEN...'
                      : 'NEXT ROUND'}
              </span>
              <span className="text-[11px] font-mono font-semibold opacity-90">{duelMsg}</span>
            </button>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
