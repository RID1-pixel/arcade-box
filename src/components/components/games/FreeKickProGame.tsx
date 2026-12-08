import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CircleDot, Shield } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { ParticleSystem } from '../../utils/particles';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 370;
const GOAL_X = 48;
const GOAL_Y = 38;
const GOAL_W = 244;
const GOAL_H = 88;
const MAX_KICKS = 8;

type HeightKind = 'low' | 'mid' | 'high';
type TurnRole = 'kicker' | 'keeper';

// Outcome codes for Lobby turn-outcome packet: 0=GOAL, 1=TOP_CORNER, 2=KEEPER_SAVE, 3=WALL, 4=POST, 5=WIDE
type OutcomeCode = 0 | 1 | 2 | 3 | 4 | 5;

function heightToCode(h: HeightKind): number {
  return h === 'low' ? 0 : h === 'high' ? 2 : 1;
}

function codeToHeight(c: number | undefined): HeightKind {
  if (c === 0) return 'low';
  if (c === 2) return 'high';
  return 'mid';
}

export function FreeKickProGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;

  const isLobbyMode = Boolean(lobbyMatch);
  const isAiTurnMode = Boolean(tournamentMatch) && !lobbyMatch;
  const isTurnMode = isLobbyMode || isAiTurnMode;

  const isLobbyRef = useRef(isLobbyMode);
  isLobbyRef.current = isLobbyMode;
  const isAiTurnRef = useRef(isAiTurnMode);
  isAiTurnRef.current = isAiTurnMode;
  const isTurnModeRef = useRef(isTurnMode);
  isTurnModeRef.current = isTurnMode;
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [oppScore, setOppScore] = useState(0);
  const [kicksLeft, setKicksLeft] = useState(MAX_KICKS);
  const [goals, setGoals] = useState(0);
  const [oppGoals, setOppGoals] = useState(0);
  const [streak, setStreak] = useState(0);
  const [curve, setCurve] = useState(0); // -1 to 1
  const [shotHeight, setShotHeight] = useState<HeightKind>('mid');
  const [activeRole, setActiveRole] = useState<TurnRole>('kicker');
  const [banner, setBanner] = useState<string | null>(null);
  const [nextTurnCue, setNextTurnCue] = useState<string | null>(null);
  const [shotClock, setShotClock] = useState<number | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const shotHeightRef = useRef<HeightKind>('mid');
  shotHeightRef.current = shotHeight;
  const aimXRef = useRef(W / 2);
  const curveRef = useRef(0);
  const wallXRef = useRef(W / 2 - 42);
  const wallDirRef = useRef(1);
  const keeperXRef = useRef(W / 2);
  const keeperDirRef = useRef(-1);
  const keeperManualXRef = useRef(W / 2);
  const keeperDiveRef = useRef({
    diving: false,
    dir: 0,
    startX: W / 2,
    targetX: W / 2,
    targetY: GOAL_Y + GOAL_H - 18,
    progress: 0,
    delay: 0,
    duration: 0.58,
    savedFlash: 0,
    committed: false,
  });
  const ballRef = useRef({
    x: W / 2,
    y: H - 42,
    vx: 0,
    vy: 0,
    curveAccel: 0,
    targetY: GOAL_Y + GOAL_H * 0.52,
    heightKind: 'mid' as HeightKind,
    flying: false,
    resolved: false,
    awaitingLobbyResult: false,
    scale: 1,
  });
  const targetRef = useRef({ x: GOAL_X + 46, y: GOAL_Y + 34 });
  const particlesRef = useRef(new ParticleSystem());
  const wallJumpRef = useRef(0);
  const crowdCheerRef = useRef(0);

  const turnIdxRef = useRef(0);
  const activeRoleRef = useRef<TurnRole>('kicker');
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const oppScoreRef = useRef(0);
  const kicksLeftRef = useRef(MAX_KICKS);
  const streakRef = useRef(0);
  const goalsRef = useRef(0);
  const oppGoalsRef = useRef(0);
  const waitTimerRef = useRef(0);
  const readyTimerRef = useRef(0);
  const aiWindupTimerRef = useRef(0);
  const shotClockRef = useRef(0);
  const lobbyAwaitOutcomeTimerRef = useRef(0);
  const handledShotTurnRef = useRef(-1);
  const handledOutcomeTurnRef = useRef(-1);
  const lastLiveSyncAtRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? tournamentMatch?.aiName ?? 'AI');
  oppNameRef.current = lobbyMatch?.opponentName ?? tournamentMatch?.aiName ?? 'AI';

  stateRef.current = gameState;

  const getRoleForTurn = useCallback((idx: number): TurnRole => {
    if (!isTurnModeRef.current) return 'kicker';
    if (isLobbyRef.current) {
      const kickerIsHost = idx % 2 === 0;
      const amHost = lobbyRoleRef.current === 'host';
      return kickerIsHost === amHost ? 'kicker' : 'keeper';
    }
    return idx % 2 === 0 ? 'kicker' : 'keeper';
  }, []);

  const getTurnCueLabel = useCallback((idx: number): string => {
    const num = idx + 1;
    if (!isTurnModeRef.current) return `KICK ${num}/${MAX_KICKS}`;
    const role = getRoleForTurn(idx);
    if (isLobbyRef.current) {
      const kickerLabel =
        idx % 2 === 0
          ? lobbyRoleRef.current === 'host'
            ? 'YOU (BLUE)'
            : `${oppNameRef.current} (BLUE)`
          : lobbyRoleRef.current === 'guest'
            ? 'YOU (RED)'
            : `${oppNameRef.current} (RED)`;
      return role === 'kicker'
        ? `TURN ${num}/${MAX_KICKS} · ${kickerLabel} KICK`
        : `TURN ${num}/${MAX_KICKS} · YOU ARE KEEPER — DIVE TO SAVE!`;
    }
    return role === 'kicker'
      ? `TURN ${num}/${MAX_KICKS} · YOUR KICK vs AI KEEPER`
      : `TURN ${num}/${MAX_KICKS} · YOU ARE KEEPER — GUARD GOAL!`;
  }, [getRoleForTurn]);

  const getHeightY = useCallback((h: HeightKind) => {
    if (h === 'low') return GOAL_Y + GOAL_H - 16;
    if (h === 'high') return GOAL_Y + 20;
    return GOAL_Y + GOAL_H * 0.52;
  }, []);

  const chooseHeight = useCallback((h: HeightKind) => {
    if (stateRef.current !== 'PLAYING') return;
    if (activeRoleRef.current === 'kicker' && ballRef.current.flying) return;
    shotHeightRef.current = h;
    setShotHeight(h);
    haptics.tap();
    sound.playTap();
  }, []);

  const setupRound = useCallback((nextIdx: number) => {
    const nextRole = getRoleForTurn(nextIdx);
    activeRoleRef.current = nextRole;
    setActiveRole(nextRole);

    const ty = getHeightY(shotHeightRef.current);
    ballRef.current = {
      x: W / 2,
      y: H - 42,
      vx: 0,
      vy: 0,
      curveAccel: 0,
      targetY: ty,
      heightKind: shotHeightRef.current,
      flying: false,
      resolved: false,
      awaitingLobbyResult: false,
      scale: 1,
    };
    keeperXRef.current = W / 2;
    keeperManualXRef.current = W / 2;
    keeperDiveRef.current = {
      diving: false,
      dir: 0,
      startX: W / 2,
      targetX: W / 2,
      targetY: GOAL_Y + GOAL_H - 18,
      progress: 0,
      delay: 0,
      duration: 0.58,
      savedFlash: 0,
      committed: false,
    };
    const side = isLobbyRef.current ? (nextIdx % 2 === 0 ? -1 : 1) : Math.random() < 0.5 ? 1 : -1;
    targetRef.current = {
      x: side < 0 ? GOAL_X + 38 : GOAL_X + GOAL_W - 38,
      y: GOAL_Y + 22 + (isLobbyRef.current ? ((nextIdx * 13) % 36) : Math.random() * 44),
    };

    readyTimerRef.current = isTurnModeRef.current ? 0.85 : 0;
    aiWindupTimerRef.current = isAiTurnRef.current && nextRole === 'keeper' ? 1.15 : 0;
    shotClockRef.current = isLobbyRef.current && nextRole === 'kicker' ? 15 : 0;
    setShotClock(shotClockRef.current > 0 ? Math.ceil(shotClockRef.current) : null);
    lobbyAwaitOutcomeTimerRef.current = 0;

    if (isTurnModeRef.current) {
      setNextTurnCue(getTurnCueLabel(nextIdx));
    } else {
      setNextTurnCue(null);
    }

    if (isLobbyRef.current && nextRole === 'keeper') {
      reportLobbyLive(
        {
          x: Math.round(W / 2),
          y: Math.round(GOAL_Y + GOAL_H - 18),
          p: scoreRef.current,
          s: goalsRef.current,
          t: nextIdx * 10,
        },
        true
      );
    }
  }, [getHeightY, getRoleForTurn, getTurnCueLabel, reportLobbyLive]);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = isLobbyRef.current
      ? scoreRef.current > oppScoreRef.current || (scoreRef.current === oppScoreRef.current && goalsRef.current >= oppGoalsRef.current)
      : isAiTurnRef.current
        ? scoreRef.current > aiScoreRef.current || (scoreRef.current === aiScoreRef.current && goalsRef.current >= oppGoalsRef.current)
        : goalsRef.current >= 4;
    sound.playWhistle();
    if (won) {
      haptics.win();
      sound.playCrowdCheer('win');
    } else {
      haptics.error();
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'freekick',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      metrics: {
        nativeScoreLabel: isTurnModeRef.current
          ? `${goalsRef.current}G · ${scoreRef.current} pts`
          : `${goalsRef.current}/${MAX_KICKS} Goals`,
        nativeScoreValue: goalsRef.current,
      },
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const launchFreeKick = useCallback(
    (tx: number, ty: number, curveVal: number, heightK: HeightKind, isKeeperPlayer: boolean) => {
      const b = ballRef.current;
      if (b.flying) return;

      b.targetY = ty;
      b.heightKind = heightK;
      const dx = tx - b.x;
      const dy = ty - b.y;
      // Slightly gentler flight duration when human keeps goal so reaction dive feels fair
      const dur = isKeeperPlayer ? (isLobbyRef.current ? 0.88 : 0.78) : isLobbyRef.current ? 0.88 : 0.65;
      const accelMag = dur === 0.65 ? 400 : Math.round(400 * Math.pow(0.65 / dur, 2));
      const spinLead = curveVal * 130 * (0.65 / dur);

      b.vx = dx / dur - spinLead;
      b.vy = dy / dur;
      b.curveAccel = curveVal * accelMag;
      b.flying = true;
      b.resolved = false;
      b.awaitingLobbyResult = false;
      wallJumpRef.current = 0.46;
      shotClockRef.current = 0;
      setShotClock(null);

      if (!isKeeperPlayer) {
        if (isLobbyRef.current) {
          keeperDiveRef.current = {
            diving: false,
            dir: 0,
            startX: keeperXRef.current,
            targetX: keeperXRef.current,
            targetY: GOAL_Y + GOAL_H - 18,
            progress: 0,
            delay: 0,
            duration: 0.62,
            savedFlash: 0,
            committed: false,
          };
        } else {
          // AI Goalkeeper dive
          const smart = diffRef.current.aiSmartness;
          const missSpread = 22 + (1 - smart) * 76;
          const wrongSideChance = Math.max(0.14, 0.36 - smart * 0.2);
          const perceivedAimX = tx - curveVal * 36;
          let diveTargetX = perceivedAimX + (Math.random() * 2 - 1) * missSpread;
          if (Math.random() < wrongSideChance) {
            const center = GOAL_X + GOAL_W / 2;
            diveTargetX = center - (tx - center) * 0.78;
          }
          diveTargetX = Math.max(GOAL_X + 22, Math.min(GOAL_X + GOAL_W - 22, diveTargetX));
          const wrongHeight = Math.random() < Math.max(0.16, 0.38 - smart * 0.18);
          const desiredY = wrongHeight
            ? GOAL_Y + GOAL_H * 0.55
            : heightK === 'high'
              ? GOAL_Y + 26
              : heightK === 'low'
                ? GOAL_Y + GOAL_H - 14
                : GOAL_Y + GOAL_H * 0.56;
          const diveDx = diveTargetX - keeperXRef.current;
          const diveDir = Math.abs(diveDx) < 10 ? 0 : Math.sign(diveDx);
          keeperDiveRef.current = {
            diving: true,
            dir: diveDir,
            startX: keeperXRef.current,
            targetX: diveTargetX,
            targetY: desiredY,
            progress: 0,
            delay: Math.max(0.05, 0.13 - smart * 0.06),
            duration: Math.max(0.50, 0.68 - smart * 0.14),
            savedFlash: 0,
            committed: true,
          };
        }
      }

      particlesRef.current.burst(b.x, b.y, '#FFFFFF', 10, 110, 0);
      haptics.impact();
      sound.playKick();
    },
    []
  );

  const triggerKeeperDive = useCallback(
    (diveX: number, diveY: number) => {
      if (stateRef.current !== 'PLAYING' || activeRoleRef.current !== 'keeper' || waitTimerRef.current > 0) return;
      const clampedX = Math.max(GOAL_X + 22, Math.min(GOAL_X + GOAL_W - 22, diveX));
      const clampedY = Math.max(GOAL_Y + 18, Math.min(GOAL_Y + GOAL_H - 14, diveY));
      const kd = keeperDiveRef.current;

      if (!ballRef.current.flying) {
        keeperManualXRef.current = clampedX;
        keeperXRef.current = clampedX;
        if (isLobbyRef.current) {
          reportLobbyLive(
            {
              x: Math.round(clampedX),
              y: Math.round(clampedY),
              p: scoreRef.current,
              s: goalsRef.current,
              t: turnIdxRef.current * 10,
            },
            true
          );
        }
        sound.playMove();
        haptics.move();
        return;
      }

      if (kd.committed) return;
      const diveDx = clampedX - keeperXRef.current;
      const diveDir = Math.abs(diveDx) < 8 ? 0 : Math.sign(diveDx);
      keeperDiveRef.current = {
        diving: true,
        dir: diveDir,
        startX: keeperXRef.current,
        targetX: clampedX,
        targetY: clampedY,
        progress: 0,
        delay: 0,
        duration: 0.44,
        savedFlash: 0,
        committed: true,
      };

      if (isLobbyRef.current) {
        reportLobbyLive(
          {
            x: Math.round(clampedX),
            y: Math.round(clampedY),
            p: scoreRef.current,
            s: goalsRef.current,
            t: turnIdxRef.current * 10 + 2,
          },
          true
        );
      }

      sound.playTap();
      haptics.impact();
    },
    [reportLobbyLive]
  );

  const strikeBall = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || activeRoleRef.current !== 'kicker') return;
    const b = ballRef.current;
    if (b.flying || waitTimerRef.current > 0 || readyTimerRef.current > 0) return;

    const ty = getHeightY(shotHeightRef.current);
    const tx = aimXRef.current;
    const crv = curveRef.current;
    launchFreeKick(tx, ty, crv, shotHeightRef.current, false);

    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: Math.round(tx),
          y: Math.round(ty),
          x2: Math.round((crv + 1) * 100),
          y2: heightToCode(shotHeightRef.current),
          bx: Math.round(wallXRef.current),
          p: scoreRef.current,
          s: goalsRef.current,
          t: turnIdxRef.current * 10 + 1,
        },
        true
      );
    }
  }, [getHeightY, launchFreeKick, reportLobbyLive]);

  const nudgeAimOrKeeper = useCallback(
    (dir: number) => {
      if (stateRef.current !== 'PLAYING' || waitTimerRef.current > 0) return;
      if (activeRoleRef.current === 'keeper') {
        const ty = getHeightY(shotHeightRef.current);
        if (ballRef.current.flying) {
          const diveDest = dir === 0 ? keeperXRef.current : dir < 0 ? GOAL_X + 40 : GOAL_X + GOAL_W - 40;
          triggerKeeperDive(diveDest, ty);
        } else {
          const nextX = Math.max(GOAL_X + 24, Math.min(GOAL_X + GOAL_W - 24, keeperXRef.current + dir * 24));
          triggerKeeperDive(nextX, ty);
        }
        return;
      }
      if (ballRef.current.flying) return;
      aimXRef.current = Math.max(GOAL_X + 12, Math.min(GOAL_X + GOAL_W - 12, aimXRef.current + dir * 18));
      haptics.move();
      sound.playMove();
    },
    [getHeightY, triggerKeeperDive]
  );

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

    // Night stadium backdrop with tiered cheering spectators & floodlights
    const sky = ctx.createLinearGradient(0, 0, 0, GOAL_Y + GOAL_H);
    sky.addColorStop(0, '#040814');
    sky.addColorStop(1, '#0F1E3F');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, GOAL_Y + GOAL_H);

    for (const fx of [26, W - 26]) {
      ctx.fillStyle = 'rgba(254, 249, 195, 0.08)';
      ctx.beginPath();
      ctx.moveTo(fx, 8);
      ctx.lineTo(fx - 48, GOAL_Y + GOAL_H);
      ctx.lineTo(fx + 48, GOAL_Y + GOAL_H);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.fillRect(fx - 7, 4, 14, 5);
    }

    const nowSec = performance.now() / 1000;
    const fanColors = ['#38BDF8', '#F43F5E', '#FACC15', '#34D399', '#A855F7', '#F8FAFC'];
    for (let row = 0; row < 3; row++) {
      const baseY = 20 + row * 12;
      ctx.fillStyle = row % 2 === 0 ? '#111827' : '#1E293B';
      ctx.fillRect(0, baseY - 2, W, 12);
      for (let i = 0; i < 28; i++) {
        const sx = 6 + i * 12;
        const cheerBounce =
          crowdCheerRef.current > 0
            ? Math.abs(Math.sin(nowSec * 14 + i)) * 5
            : Math.sin(nowSec * 3.2 + i * 0.9 + row) * 1.4;
        const col = fanColors[(i * 7 + row * 3) % fanColors.length];
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(sx - 3, baseY + 2 - cheerBounce, 6, 7, 2);
        ctx.fill();
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(sx, baseY - cheerBounce, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = '#1D4ED8';
    ctx.fillRect(0, GOAL_Y + GOAL_H - 12, W, 12);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('ARCADE CUP  •  FREE KICK PRO  •  ARCADE CUP', W / 2, GOAL_Y + GOAL_H - 4);

    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#15803D' : '#166534';
      const yStart = GOAL_Y + GOAL_H + i * ((H - (GOAL_Y + GOAL_H)) / 5);
      ctx.fillRect(0, yStart, W, (H - (GOAL_Y + GOAL_H)) / 5 + 1);
    }
    const pitchGlow = ctx.createRadialGradient(W / 2, H * 0.65, 16, W / 2, H * 0.65, W * 0.72);
    pitchGlow.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    pitchGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = pitchGlow;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, GOAL_Y + GOAL_H, W - 48, 120);

    // Goal + Net Mesh
    ctx.fillStyle = 'rgba(15,23,42,0.48)';
    ctx.fillRect(GOAL_X, GOAL_Y, GOAL_W, GOAL_H);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1;
    for (let nx = GOAL_X + 14; nx < GOAL_X + GOAL_W; nx += 14) {
      ctx.beginPath();
      ctx.moveTo(nx, GOAL_Y);
      ctx.lineTo(nx, GOAL_Y + GOAL_H);
      ctx.stroke();
    }
    for (let ny = GOAL_Y + 14; ny < GOAL_Y + GOAL_H; ny += 14) {
      ctx.beginPath();
      ctx.moveTo(GOAL_X, ny);
      ctx.lineTo(GOAL_X + GOAL_W, ny);
      ctx.stroke();
    }
    ctx.strokeStyle = activeRoleRef.current === 'keeper' ? '#38BDF8' : '#FFFFFF';
    ctx.lineWidth = 3.5;
    ctx.strokeRect(GOAL_X, GOAL_Y, GOAL_W, GOAL_H);

    // Target bullseye
    const tg = targetRef.current;
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(tg.x, tg.y, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(250,204,21,0.22)';
    ctx.fill();

    // Dynamic Team Colors: Blue Host vs Red Challenger/AI
    const kickerIsBlue = isLobbyRef.current
      ? turnIdxRef.current % 2 === 0
      : activeRoleRef.current === 'kicker';
    const defWallColor = kickerIsBlue ? '#EF4444' : '#2563EB';
    const defWallArm = kickerIsBlue ? '#FCA5A5' : '#93C5FD';
    const keeperJersey = kickerIsBlue ? '#F59E0B' : '#0284C7';
    const keeperArm = kickerIsBlue ? '#F59E0B' : '#38BDF8';

    // Articulated Human Goalkeeper
    const kx = keeperXRef.current;
    const kd = keeperDiveRef.current;
    const ease = kd.diving ? 1 - Math.pow(1 - kd.progress, 2.2) : 0;
    const baseKy = GOAL_Y + GOAL_H - 18;
    const arcLift = kd.diving ? Math.sin(kd.progress * Math.PI) * 11 : 0;
    const ky = kd.diving ? baseKy + (kd.targetY - baseKy) * ease - arcLift : baseKy;
    const lean = kd.diving
      ? kd.dir === 0
        ? 0
        : kd.dir * ease * 1.18
      : keeperDirRef.current * 0.14;

    ctx.fillStyle = kd.diving ? 'rgba(0,0,0,0.34)' : 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(
      kx,
      GOAL_Y + GOAL_H - 3,
      kd.diving ? 18 + Math.abs(kd.dir) * 8 * ease : 10,
      4,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    if (kd.diving && kd.dir !== 0 && kd.progress > 0.08 && kd.progress < 0.92) {
      ctx.save();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
      ctx.lineWidth = 2;
      for (let t = 0; t < 3; t++) {
        const ty = ky - 6 + t * 6;
        ctx.beginPath();
        ctx.moveTo(kx - kd.dir * 12, ty);
        ctx.lineTo(kx - kd.dir * (26 + t * 5), ty);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(lean);
    ctx.fillStyle = '#0F172A';
    if (kd.diving && kd.dir !== 0) {
      ctx.fillRect(-5, 5, 4.5, 14);
      ctx.fillRect(1, 3, 4.5, 13);
    } else {
      ctx.fillRect(-7, 4, 5, 13);
      ctx.fillRect(2, 4, 5, 13);
    }
    const reachBoost = kd.diving ? 6 * ease : 0;
    ctx.strokeStyle = keeperArm;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.lineTo(-19 - reachBoost * 0.5, -16 - reachBoost);
    ctx.moveTo(7, -8);
    ctx.lineTo(19 + reachBoost * 0.5, -16 - reachBoost);
    ctx.stroke();
    ctx.fillStyle = kd.savedFlash > 0 ? '#FFFFFF' : '#FEF08A';
    ctx.beginPath();
    ctx.arc(-20 - reachBoost * 0.5, -17 - reachBoost, 5, 0, Math.PI * 2);
    ctx.arc(20 + reachBoost * 0.5, -17 - reachBoost, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = keeperJersey;
    ctx.beginPath();
    ctx.roundRect(-8, -11, 16, 17, 4);
    ctx.fill();
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(0, -17, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3-man Articulated Human Defensive Wall
    const wx = wallXRef.current;
    const wallJumpOffset = wallJumpRef.current > 0 ? Math.sin((wallJumpRef.current / 0.46) * Math.PI) * 14 : 0;
    for (let i = 0; i < 3; i++) {
      const mx = wx + i * 24;
      const my = 186 - wallJumpOffset;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(mx - 6, my + 12, 4.5, 13);
      ctx.fillRect(mx + 1.5, my + 12, 4.5, 13);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(mx - 7, my + 24, 6, 3);
      ctx.fillRect(mx + 1, my + 24, 6, 3);
      ctx.fillStyle = defWallColor;
      ctx.beginPath();
      ctx.roundRect(mx - 8, my - 5, 16, 18, 4);
      ctx.fill();
      ctx.strokeStyle = defWallArm;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(mx - 7, my + 1);
      ctx.lineTo(mx + 7, my + 6);
      ctx.moveTo(mx + 7, my + 1);
      ctx.lineTo(mx - 7, my + 6);
      ctx.stroke();
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(mx, my - 11, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1F2937';
      ctx.beginPath();
      ctx.arc(mx, my - 13.5, 5, Math.PI, 0);
      ctx.fill();
    }

    // Curved preview arc (for kicker) or Dive Cue (for keeper)
    const b = ballRef.current;
    if (activeRoleRef.current === 'kicker' && !b.flying && waitTimerRef.current <= 0 && readyTimerRef.current <= 0) {
      const targetY = getHeightY(shotHeightRef.current);
      ctx.save();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      const ctrlX = (b.x + aimXRef.current) / 2 - curveRef.current * 65;
      const ctrlY = (b.y + targetY) / 2 - (shotHeightRef.current === 'high' ? 18 : shotHeightRef.current === 'mid' ? 6 : 0);
      ctx.quadraticCurveTo(ctrlX, ctrlY, aimXRef.current, targetY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(aimXRef.current, targetY, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (activeRoleRef.current === 'keeper' && waitTimerRef.current <= 0 && !kd.committed) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 96, GOAL_Y - 24, 192, 18, 6);
      ctx.fill();
      ctx.fillStyle = '#7DD3FC';
      ctx.font = 'bold 9.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        b.flying ? 'TAP GOAL OR BUTTON TO DIVE!' : 'TAP GOAL TO GUARD / DIVE',
        W / 2,
        GOAL_Y - 15
      );
      ctx.restore();
    }

    particlesRef.current.draw(ctx);

    if (!b.flying && aiWindupTimerRef.current > 0 && aiWindupTimerRef.current < 0.35 && activeRoleRef.current === 'keeper') {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 16 + (0.35 - aiWindupTimerRef.current) * 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    const loftLift =
      b.flying && b.heightKind === 'high'
        ? Math.sin(Math.max(0, Math.min(1, (H - 42 - b.y) / Math.max(1, H - 42 - b.targetY))) * Math.PI) * 14
        : 0;
    const rad = 10 * b.scale + loftLift * 0.12;
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 8, rad * 0.85, rad * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(b.x, b.y - loftLift, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(b.x, b.y - loftLift, rad * 0.38, 0, Math.PI * 2);
    ctx.fill();
  }, [getHeightY]);

  const startGame = useCallback(() => {
    turnIdxRef.current = 0;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    oppScoreRef.current = 0;
    kicksLeftRef.current = MAX_KICKS;
    streakRef.current = 0;
    goalsRef.current = 0;
    oppGoalsRef.current = 0;
    waitTimerRef.current = 0;
    handledShotTurnRef.current = -1;
    handledOutcomeTurnRef.current = -1;
    aimXRef.current = W / 2;
    curveRef.current = 0;
    shotHeightRef.current = 'mid';
    wallXRef.current = W / 2 - 42;
    particlesRef.current.clear();
    setupRound(0);
    setScore(0);
    setAiScore(0);
    setOppScore(0);
    setGoals(0);
    setOppGoals(0);
    setKicksLeft(MAX_KICKS);
    setStreak(0);
    setCurve(0);
    setShotHeight('mid');
    setBanner(null);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    sound.playWhistle();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, setupRound]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();

    const applyOutcome = (
      code: OutcomeCode,
      kickerPts: number,
      isKeeperTurn: boolean
    ) => {
      ballRef.current.flying = false;
      ballRef.current.resolved = true;
      kicksLeftRef.current -= 1;
      setKicksLeft(kicksLeftRef.current);

      const scored = code === 0 || code === 1;
      const savedByKeeper = code === 2;
      const msg =
        code === 1
          ? 'BEND IT! TOP CORNER!'
          : code === 0
            ? 'GOAL!'
            : code === 2
              ? isKeeperTurn
                ? 'YOU SAVED IT! +115'
                : isLobbyRef.current
                  ? `SAVED BY ${oppNameRef.current.toUpperCase()}!`
                  : 'DIVING KEEPER SAVE!'
              : code === 3
                ? 'BLOCKED BY WALL!'
                : code === 4
                  ? 'OFF THE POST!'
                  : 'WIDE!';

      if (scored) {
        crowdCheerRef.current = 1.1;
        if (isKeeperTurn) {
          oppGoalsRef.current += 1;
          setOppGoals(oppGoalsRef.current);
          if (isAiTurnRef.current) {
            aiScoreRef.current += kickerPts;
            setAiScore(aiScoreRef.current);
          } else {
            oppScoreRef.current += kickerPts;
            setOppScore(oppScoreRef.current);
          }
          particlesRef.current.confetti(ballRef.current.x, ballRef.current.y, 18);
          particlesRef.current.popup(ballRef.current.x, ballRef.current.y, `SCORED! +${kickerPts}`, '#FB7185');
          haptics.error();
          sound.playError();
        } else {
          goalsRef.current += 1;
          streakRef.current += 1;
          scoreRef.current += kickerPts;
          setGoals(goalsRef.current);
          setScore(scoreRef.current);
          setStreak(streakRef.current);
          particlesRef.current.confetti(ballRef.current.x, ballRef.current.y, 24);
          particlesRef.current.popup(ballRef.current.x, ballRef.current.y, `+${kickerPts}`, '#FDE047');
          haptics.win();
          sound.playCrowdCheer('goal');
        }
      } else {
        if (!isKeeperTurn) {
          streakRef.current = 0;
          setStreak(0);
          const keeperBonus = savedByKeeper ? 115 : code === 3 ? 75 : 55;
          if (isAiTurnRef.current || !isTurnModeRef.current) {
            aiScoreRef.current += keeperBonus;
            setAiScore(aiScoreRef.current);
          } else {
            oppScoreRef.current += keeperBonus;
            setOppScore(oppScoreRef.current);
          }
          haptics.error();
          sound.playError();
        } else {
          // Player was Keeper and opponent missed or player saved!
          if (savedByKeeper) {
            scoreRef.current += 115;
            setScore(scoreRef.current);
            keeperDiveRef.current.savedFlash = 0.4;
            particlesRef.current.burst(ballRef.current.x, ballRef.current.y, '#38BDF8', 18, 150, 0);
            particlesRef.current.popup(ballRef.current.x, ballRef.current.y, 'SAVE! +115', '#38BDF8');
            haptics.win();
            sound.playCrowdCheer('goal');
          } else {
            haptics.tap();
            sound.playRim();
          }
        }
      }

      setBanner(msg);
      waitTimerRef.current = 0.98;
    };

    const resolveShotLocal = (isKeeperTurn: boolean) => {
      const b = ballRef.current;
      const kd = keeperDiveRef.current;
      const easeDive = kd.diving ? 1 - Math.pow(1 - kd.progress, 2.2) : 0;
      const baseKy = GOAL_Y + GOAL_H - 18;
      const currentKeeperY = kd.diving
        ? baseKy + (kd.targetY - baseKy) * easeDive - Math.sin(kd.progress * Math.PI) * 10
        : baseKy;
      const gloveReachX = keeperXRef.current + (kd.diving ? kd.dir * 16 * easeDive : 0);
      const gloveReachY = currentKeeperY - (kd.diving ? 7 : 12);

      const distTorso = Math.hypot(b.x - keeperXRef.current, b.y - currentKeeperY);
      const distGloves = Math.hypot(b.x - gloveReachX, b.y - gloveReachY);
      const keeperCaught =
        b.y <= GOAL_Y + GOAL_H - 4 &&
        b.y >= GOAL_Y + 12 &&
        (distTorso < 15 || distGloves < 14);

      let outcomeCode: OutcomeCode = 5;
      let pts = 0;

      if (keeperCaught) {
        kd.savedFlash = 0.4;
        haptics.impact();
        sound.playRim();
        particlesRef.current.burst(b.x, b.y, '#FEF08A', 16, 150, 0);
        outcomeCode = 2;
      } else {
        const hitLeftPost = Math.abs(b.x - GOAL_X) < 7;
        const hitRightPost = Math.abs(b.x - (GOAL_X + GOAL_W)) < 7;
        if (hitLeftPost || hitRightPost) {
          haptics.impact();
          sound.playRim();
          particlesRef.current.burst(b.x, b.y, '#FFFFFF', 12, 140, 0);
          outcomeCode = 4;
        } else if (b.x >= GOAL_X + 6 && b.x <= GOAL_X + GOAL_W - 6) {
          const tg = targetRef.current;
          const bonus = Math.hypot(b.x - tg.x, b.y - tg.y) < 26 ? 60 : 0;
          pts = 90 + bonus + (!isKeeperTurn ? streakRef.current * 25 : 0);
          outcomeCode = bonus > 0 ? 1 : 0;
        } else {
          outcomeCode = 5;
        }
      }

      applyOutcome(outcomeCode, pts, isKeeperTurn);

      if (isLobbyRef.current && isKeeperTurn) {
        reportLobbyLive(
          {
            x: outcomeCode === 0 || outcomeCode === 1 ? 1 : 0,
            y: pts,
            x2: outcomeCode,
            bx: Math.round(keeperXRef.current),
            by: Math.round(currentKeeperY),
            p: scoreRef.current,
            s: goalsRef.current,
            t: turnIdxRef.current * 10 + 3,
          },
          true
        );
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      if (wallJumpRef.current > 0) wallJumpRef.current = Math.max(0, wallJumpRef.current - dt);
      if (crowdCheerRef.current > 0) crowdCheerRef.current = Math.max(0, crowdCheerRef.current - dt);

      const dCfg = diffRef.current;
      const curTurn = turnIdxRef.current;
      const curRole = activeRoleRef.current;
      const oppLive = oppLiveRef.current;

      if (isLobbyRef.current && oppLive) {
        if (typeof oppLive.p === 'number' && oppLive.p > oppScoreRef.current) {
          oppScoreRef.current = oppLive.p;
          setOppScore(oppScoreRef.current);
        }
        if (typeof oppLive.s === 'number' && oppLive.s > oppGoalsRef.current) {
          oppGoalsRef.current = oppLive.s;
          setOppGoals(oppGoalsRef.current);
        }
      }

      if (readyTimerRef.current > 0) {
        readyTimerRef.current = Math.max(0, readyTimerRef.current - dt);
        if (readyTimerRef.current === 0) setNextTurnCue(null);
      }

      // Defensive wall patrols smoothly before kick, freezes horizontally when ball launches so wall physics stay deterministic
      if (!ballRef.current.flying && waitTimerRef.current <= 0) {
        wallXRef.current += wallDirRef.current * (36 * dCfg.speedScale) * dt;
        if (wallXRef.current < 72) {
          wallXRef.current = 72;
          wallDirRef.current = 1;
        } else if (wallXRef.current > W - 122) {
          wallXRef.current = W - 122;
          wallDirRef.current = -1;
        }
      }

      const kd = keeperDiveRef.current;
      if (kd.savedFlash > 0) kd.savedFlash = Math.max(0, kd.savedFlash - dt);

      if (kd.diving) {
        if (kd.delay > 0) {
          kd.delay = Math.max(0, kd.delay - dt);
        } else {
          kd.progress = Math.min(1, kd.progress + dt / kd.duration);
          const ease = 1 - Math.pow(1 - kd.progress, 2.2);
          keeperXRef.current = kd.startX + (kd.targetX - kd.startX) * ease;
        }
      } else if (curRole === 'keeper') {
        keeperXRef.current += (keeperManualXRef.current - keeperXRef.current) * Math.min(1, dt * 12);
      } else if (isLobbyRef.current && oppLive && oppLive.t !== undefined && oppLive.t >= curTurn * 10 && oppLive.t < (curTurn + 1) * 10) {
        if (oppLive.t === curTurn * 10 + 2 && !kd.committed) {
          const diveDestX = Math.max(GOAL_X + 22, Math.min(GOAL_X + GOAL_W - 22, oppLive.x));
          const diveDestY = Math.max(GOAL_Y + 18, Math.min(GOAL_Y + GOAL_H - 14, oppLive.y));
          const diveDx = diveDestX - keeperXRef.current;
          keeperDiveRef.current = {
            diving: true,
            dir: Math.abs(diveDx) < 8 ? 0 : Math.sign(diveDx),
            startX: keeperXRef.current,
            targetX: diveDestX,
            targetY: diveDestY,
            progress: 0,
            delay: 0,
            duration: 0.44,
            savedFlash: 0,
            committed: true,
          };
        } else if (!kd.committed) {
          keeperXRef.current += (oppLive.x - keeperXRef.current) * Math.min(1, dt * 10);
        }
      } else {
        keeperXRef.current += keeperDirRef.current * (64 * dCfg.speedScale) * dt;
        if (keeperXRef.current < GOAL_X + 26) {
          keeperXRef.current = GOAL_X + 26;
          keeperDirRef.current = 1;
        } else if (keeperXRef.current > GOAL_X + GOAL_W - 26) {
          keeperXRef.current = GOAL_X + GOAL_W - 26;
          keeperDirRef.current = -1;
        }
      }

      const easeDive = kd.diving ? 1 - Math.pow(1 - kd.progress, 2.2) : 0;
      const baseKy = GOAL_Y + GOAL_H - 18;
      const currentKeeperY = kd.diving
        ? baseKy + (kd.targetY - baseKy) * easeDive - Math.sin(kd.progress * Math.PI) * 10
        : baseKy;
      const gloveReachX = keeperXRef.current + (kd.diving ? kd.dir * 16 * easeDive : 0);
      const gloveReachY = currentKeeperY - (kd.diving ? 7 : 12);

      if (waitTimerRef.current > 0) {
        waitTimerRef.current -= dt;
        if (waitTimerRef.current <= 0) {
          setBanner(null);
          if (kicksLeftRef.current <= 0) {
            finishGame();
            return;
          }
          const nextIdx = turnIdxRef.current + 1;
          turnIdxRef.current = nextIdx;
          setupRound(nextIdx);
        }
      } else if (!ballRef.current.flying) {
        if (curRole === 'kicker') {
          if (isLobbyRef.current && readyTimerRef.current <= 0 && shotClockRef.current > 0) {
            shotClockRef.current = Math.max(0, shotClockRef.current - dt);
            setShotClock(Math.ceil(shotClockRef.current));
            if (shotClockRef.current === 0) {
              strikeBall();
            }
          }
        } else {
          // Player is GOALKEEPER: listen for AI windup or Lobby shot
          if (isAiTurnRef.current) {
            if (readyTimerRef.current <= 0 && aiWindupTimerRef.current > 0) {
              aiWindupTimerRef.current = Math.max(0, aiWindupTimerRef.current - dt);
              if (aiWindupTimerRef.current === 0) {
                const smart = dCfg.aiSmartness;
                const curves = [-0.75, -0.5, 0, 0.5, 0.75];
                const pickedCurve = curves[Math.floor(Math.random() * curves.length)];
                const pickedH: HeightKind = Math.random() < 0.45 ? 'high' : Math.random() < 0.5 ? 'mid' : 'low';
                const sideOffset = Math.random() < 0.5 ? GOAL_X + 26 + Math.random() * 44 : GOAL_X + GOAL_W - 26 - Math.random() * 44;
                const tx = Math.random() < 0.55 + smart * 0.25 ? sideOffset : GOAL_X + 75 + Math.random() * (GOAL_W - 150);
                launchFreeKick(tx, getHeightY(pickedH), pickedCurve, pickedH, true);
              }
            }
          } else if (isLobbyRef.current && oppLive) {
            const turnTag = oppLive.t ?? -1;
            if (
              turnTag >= curTurn * 10 + 1 &&
              turnTag < (curTurn + 1) * 10 &&
              handledShotTurnRef.current < curTurn
            ) {
              handledShotTurnRef.current = curTurn;
              readyTimerRef.current = 0;
              setNextTurnCue(null);
              if (typeof oppLive.bx === 'number') {
                wallXRef.current = Math.max(72, Math.min(W - 122, oppLive.bx));
              }
              const hKind = codeToHeight(oppLive.y2);
              const tx = Math.max(GOAL_X + 12, Math.min(GOAL_X + GOAL_W - 12, oppLive.x));
              const ty = Math.max(GOAL_Y + 14, Math.min(GOAL_Y + GOAL_H - 14, oppLive.y || getHeightY(hKind)));
              const crv = Math.max(-1, Math.min(1, ((oppLive.x2 ?? 100) / 100) - 1));
              launchFreeKick(tx, ty, crv, hKind, true);
            }
          }

          if (isLobbyRef.current && now - lastLiveSyncAtRef.current > 160 && !kd.committed) {
            lastLiveSyncAtRef.current = now;
            reportLobbyLive(
              {
                x: Math.round(keeperXRef.current),
                y: Math.round(baseKy),
                p: scoreRef.current,
                s: goalsRef.current,
                t: curTurn * 10,
              },
              false
            );
          }
        }
      } else {
        const b = ballRef.current;
        if (b.awaitingLobbyResult) {
          // Kicker waits briefly at goal line for Keeper's authoritative packet
          if (
            oppLive &&
            oppLive.t === curTurn * 10 + 3 &&
            handledOutcomeTurnRef.current < curTurn
          ) {
            handledOutcomeTurnRef.current = curTurn;
            if (typeof oppLive.bx === 'number') keeperXRef.current = oppLive.bx;
            const code = Math.max(0, Math.min(5, oppLive.x2 ?? (oppLive.x === 1 ? 0 : 2))) as OutcomeCode;
            applyOutcome(code, oppLive.y ?? 0, false);
          } else {
            lobbyAwaitOutcomeTimerRef.current += dt;
            if (lobbyAwaitOutcomeTimerRef.current >= 2.1 && handledOutcomeTurnRef.current < curTurn) {
              handledOutcomeTurnRef.current = curTurn;
              resolveShotLocal(false);
            }
          }
        } else {
          const SUBSTEPS = 3;
          const subDt = dt / SUBSTEPS;
          for (let s = 0; s < SUBSTEPS && b.flying && !b.awaitingLobbyResult; s++) {
            b.vx += b.curveAccel * subDt;
            b.x += b.vx * subDt;
            b.y += b.vy * subDt;
            b.scale = Math.max(0.62, 0.62 + ((b.y - GOAL_Y) / (H - GOAL_Y)) * 0.38);

            const distTorso = Math.hypot(b.x - keeperXRef.current, b.y - currentKeeperY);
            const distGloves = Math.hypot(b.x - gloveReachX, b.y - gloveReachY);
            const keeperCaught =
              b.y <= GOAL_Y + GOAL_H - 4 &&
              b.y >= GOAL_Y + 12 &&
              (distTorso < 15 || distGloves < 14);

            // Hit standing wall (High Kick lofts cleanly over the wall!)
            if (
              b.heightKind !== 'high' &&
              b.y <= 204 &&
              b.y >= 174 &&
              b.x >= wallXRef.current - 6 &&
              b.x <= wallXRef.current + 54
            ) {
              particlesRef.current.burst(b.x, b.y, '#EF4444', 12, 130, 0);
              applyOutcome(3, 0, curRole === 'keeper');
              if (isLobbyRef.current && curRole === 'keeper') {
                reportLobbyLive(
                  {
                    x: 0,
                    y: 0,
                    x2: 3,
                    bx: Math.round(keeperXRef.current),
                    by: Math.round(currentKeeperY),
                    p: scoreRef.current,
                    s: goalsRef.current,
                    t: curTurn * 10 + 3,
                  },
                  true
                );
              }
            } else if (keeperCaught && (curRole === 'keeper' || !isLobbyRef.current)) {
              kd.savedFlash = 0.4;
              haptics.impact();
              sound.playRim();
              particlesRef.current.burst(b.x, b.y, '#FEF08A', 16, 150, 0);
              particlesRef.current.burst(b.x, b.y, '#F59E0B', 10, 110, 0);
              applyOutcome(2, 0, curRole === 'keeper');
              if (isLobbyRef.current && curRole === 'keeper') {
                reportLobbyLive(
                  {
                    x: 0,
                    y: 0,
                    x2: 2,
                    bx: Math.round(keeperXRef.current),
                    by: Math.round(currentKeeperY),
                    p: scoreRef.current,
                    s: goalsRef.current,
                    t: curTurn * 10 + 3,
                  },
                  true
                );
              }
            } else if (b.y <= b.targetY) {
              if (curRole === 'kicker' && isLobbyRef.current) {
                b.awaitingLobbyResult = true;
              } else {
                resolveShotLocal(curRole === 'keeper');
              }
            }
          }
          if (b.flying && !b.awaitingLobbyResult) {
            particlesRef.current.trail(b.x, b.y, '#FACC15', 2.8);
          }
        }
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, getHeightY, launchFreeKick, reportLobbyLive, setupRound, strikeBall]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        nudgeAimOrKeeper(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        nudgeAimOrKeeper(1);
      } else if (e.key === 'a' || e.key === 'A') {
        if (activeRoleRef.current === 'keeper') {
          nudgeAimOrKeeper(-1);
        } else if (!ballRef.current.flying) {
          setCurve((c) => {
            const next = Math.max(-1, +(c - 0.25).toFixed(2));
            curveRef.current = next;
            return next;
          });
        }
      } else if (e.key === 's' || e.key === 'S' || e.key === 'd' || e.key === 'D') {
        if (activeRoleRef.current === 'keeper') {
          nudgeAimOrKeeper(1);
        } else if (!ballRef.current.flying) {
          setCurve((c) => {
            const next = Math.min(1, +(c + 0.25).toFixed(2));
            curveRef.current = next;
            return next;
          });
        }
      } else if (e.key === '1') {
        e.preventDefault();
        chooseHeight('low');
      } else if (e.key === '2') {
        e.preventDefault();
        chooseHeight('mid');
      } else if (e.key === '3') {
        e.preventDefault();
        chooseHeight('high');
      } else if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        e.preventDefault();
        if (activeRoleRef.current === 'keeper') {
          nudgeAimOrKeeper(0);
        } else {
          strikeBall();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chooseHeight, nudgeAimOrKeeper, strikeBall, togglePause]);

  const wonMatch = isLobbyMode
    ? score > oppScore || (score === oppScore && goals >= oppGoals)
    : isAiTurnMode
      ? score > aiScore || (score === aiScore && goals >= oppGoals)
      : goals >= 4;

  const myBadgeColor = lobbyMatch?.role === 'guest' ? 'text-rose-400' : 'text-sky-400';
  const rivalBadgeColor = lobbyMatch?.role === 'guest' ? 'text-sky-400' : 'text-rose-400';

  return (
    <GameLayout
      gameId="freekick"
      gameState={gameState}
      score={score}
      gameScoreLabel={isTurnMode ? `${goals}G · ${score} pts` : `${goals}/${MAX_KICKS} Goals`}
      aiScore={isAiTurnMode ? aiScore : undefined}
      tournamentOutcome={
        isAiTurnMode
          ? score > aiScore
            ? 'player'
            : score < aiScore
              ? 'ai'
              : 'draw'
          : undefined
      }
      won={wonMatch}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3">
          {isTurnMode && (
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold ${
                activeRole === 'kicker'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-sky-500/20 text-sky-300'
              }`}
            >
              {activeRole === 'kicker' ? 'YOU KICK' : 'YOU KEEP'}
            </span>
          )}
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Goals</p>
            <p className="font-mono text-base font-bold tabular-nums text-emerald-500">{goals}</p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Left</p>
            <p className="font-mono text-base font-bold tabular-nums">{kicksLeft}</p>
          </div>
          {!isTurnMode && (
            <div className="text-center">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Streak</p>
              <p className="font-mono text-base font-bold tabular-nums text-amber-500">{streak}x</p>
            </div>
          )}
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2.5">
        {isTurnMode && (
          <div className="w-full max-w-[340px] flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono font-bold">
            <span className={myBadgeColor}>
              You: {goals}G ({score})
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] ${
                activeRole === 'kicker'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-sky-600 text-white'
              }`}
            >
              {activeRole === 'kicker'
                ? shotClock !== null
                  ? `KICKER · ${shotClock}s`
                  : 'YOUR KICK'
                : 'KEEPER'}
            </span>
            <span className={rivalBadgeColor}>
              {isLobbyMode ? lobbyMatch?.opponentName : 'AI'}: {oppGoals}G ({isLobbyMode ? oppScore : aiScore})
            </span>
          </div>
        )}

        <div className="relative rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              if (stateRef.current !== 'PLAYING') return;
              const rect = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - rect.left) / rect.width) * W;
              const y = ((e.clientY - rect.top) / rect.height) * H;
              if (activeRoleRef.current === 'keeper') {
                triggerKeeperDive(x, y);
              } else if (!ballRef.current.flying) {
                aimXRef.current = Math.max(GOAL_X + 12, Math.min(GOAL_X + GOAL_W - 12, x));
              }
            }}
            className="block w-[306px] h-[333px] sm:w-[340px] sm:h-[370px] rounded-xl touch-none cursor-pointer"
          />
          {nextTurnCue && !banner && gameState === 'PLAYING' && (
            <div className="pointer-events-none absolute top-2.5 inset-x-2 flex justify-center">
              <span className="px-3 py-1 rounded-xl bg-slate-950/90 border border-sky-400/50 font-mono text-[11px] font-bold text-sky-200 shadow-lg text-center">
                {nextTurnCue}
              </span>
            </div>
          )}
          {banner && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="px-4 py-2 rounded-2xl bg-slate-950/85 border border-emerald-400/50 font-display text-lg font-extrabold text-white shadow-2xl animate-arcade-pop text-center">
                {banner}
              </span>
            </div>
          )}
        </div>

        {/* Target Kick / Dive Height Selector (Low / Middle / High) */}
        <div className="w-full max-w-[340px] grid grid-cols-3 gap-2 touch-none">
          {(
            [
              { id: 'low', label: activeRole === 'keeper' ? 'Dive Low' : 'Low Kick' },
              { id: 'mid', label: activeRole === 'keeper' ? 'Mid Height' : 'Middle' },
              { id: 'high', label: activeRole === 'keeper' ? 'Dive High' : 'High Kick' },
            ] as const
          ).map((h) => (
            <button
              key={h.id}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                chooseHeight(h.id);
              }}
              className={`min-h-[38px] rounded-xl border text-xs font-bold transition-all cursor-pointer touch-none select-none ${
                shotHeight === h.id
                  ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                  : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {h.label}
            </button>
          ))}
        </div>

        {activeRole === 'kicker' ? (
          <>
            {/* Curve Spin Selector */}
            <div className="w-full max-w-[340px] flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">Curve</span>
              <div className="flex items-center gap-1.5">
                {[-1, -0.5, 0, 0.5, 1].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      haptics.tap();
                      sound.playTap();
                      setCurve(val);
                      curveRef.current = val;
                    }}
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                      curve === val
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {val < 0 ? `L${Math.abs(val) * 2}` : val > 0 ? `R${val * 2}` : '0'}
                  </button>
                ))}
              </div>
            </div>

            <div className="w-full max-w-[340px] grid grid-cols-4 gap-2 touch-none">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  nudgeAimOrKeeper(-1);
                }}
                className="min-h-[50px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
                aria-label="Aim left"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  strikeBall();
                }}
                className="col-span-2 min-h-[50px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 cursor-pointer touch-none select-none"
              >
                <CircleDot className="w-5 h-5" />
                Strike
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  nudgeAimOrKeeper(1);
                }}
                className="min-h-[50px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
                aria-label="Aim right"
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </>
        ) : (
          <div className="w-full max-w-[340px] grid grid-cols-3 gap-2 touch-none">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                nudgeAimOrKeeper(-1);
              }}
              className="min-h-[50px] rounded-2xl bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer touch-none select-none"
            >
              <ArrowLeft className="w-4 h-4" />
              Dive Left
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                nudgeAimOrKeeper(0);
              }}
              className="min-h-[50px] rounded-2xl bg-amber-600 hover:bg-amber-500 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer touch-none select-none"
            >
              <Shield className="w-4 h-4" />
              Guard Mid
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                nudgeAimOrKeeper(1);
              }}
              className="min-h-[50px] rounded-2xl bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer touch-none select-none"
            >
              Dive Right
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
