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
const GOAL_X = 36;
const GOAL_Y = 58;
const GOAL_W = 268;
const GOAL_H = 112;
const SOLO_TOTAL_SHOTS = 5;
const TURN_TOTAL_SHOTS = 10; // 5 alternating kicks per side

type HeightKind = 'low' | 'mid' | 'high';
type TurnRole = 'kicker' | 'keeper';

function heightToCode(h: HeightKind): number {
  return h === 'low' ? 0 : h === 'high' ? 2 : 1;
}

function codeToHeight(c: number | undefined): HeightKind {
  if (c === 0) return 'low';
  if (c === 2) return 'high';
  return 'mid';
}

export function PenaltyProGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;

  const isLobbyMode = Boolean(lobbyMatch);
  const isAiTurnMode = Boolean(tournamentMatch) && !lobbyMatch;
  const isTurnMode = isLobbyMode || isAiTurnMode;
  const totalShots = isTurnMode ? TURN_TOTAL_SHOTS : SOLO_TOTAL_SHOTS;

  const isLobbyRef = useRef(isLobbyMode);
  isLobbyRef.current = isLobbyMode;
  const isAiTurnRef = useRef(isAiTurnMode);
  isAiTurnRef.current = isAiTurnMode;
  const isTurnModeRef = useRef(isTurnMode);
  isTurnModeRef.current = isTurnMode;
  const totalShotsRef = useRef(totalShots);
  totalShotsRef.current = totalShots;
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [oppScore, setOppScore] = useState(0);
  const [goals, setGoals] = useState(0);
  const [oppGoals, setOppGoals] = useState(0);
  const [round, setRound] = useState(1);
  const [turnIndex, setTurnIndex] = useState(0); // 0 .. totalShots - 1
  const [activeRole, setActiveRole] = useState<TurnRole>('kicker');
  const [banner, setBanner] = useState<string | null>(null);
  const [nextTurnCue, setNextTurnCue] = useState<string | null>(null);
  const [shotHeight, setShotHeight] = useState<HeightKind>('mid');
  const [shotClock, setShotClock] = useState<number | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const shotHeightRef = useRef<HeightKind>('mid');
  shotHeightRef.current = shotHeight;
  const aimXRef = useRef(W / 2);
  const aimYRef = useRef(GOAL_Y + GOAL_H * 0.52);
  const aimDirRef = useRef(1);
  const powerRef = useRef(0.5);
  const powerDirRef = useRef(1);

  const keeperRef = useRef({
    x: W / 2,
    y: GOAL_Y + GOAL_H - 22,
    vy: 0,
    startX: W / 2,
    startY: GOAL_Y + GOAL_H - 22,
    targetX: W / 2,
    targetY: GOAL_Y + GOAL_H - 22,
    dive: 0,
    diveAngle: 0,
    diveProgress: 0,
    reactionDelay: 0.08,
    jumped: false,
    committedDive: false,
    manualStanceX: W / 2,
  });

  const ballRef = useRef({
    x: W / 2,
    y: H - 46,
    scale: 1,
    flying: false,
    startX: W / 2,
    startY: H - 46,
    targetX: W / 2,
    targetY: GOAL_Y + 42,
    t: 0,
    resolved: false,
    shotPower: 0.65,
  });

  const bonusTargetRef = useRef({ x: GOAL_X + 54, y: GOAL_Y + 34, r: 16 });
  const particlesRef = useRef(new ParticleSystem());

  const turnIdxRef = useRef(0);
  const activeRoleRef = useRef<TurnRole>('kicker');
  const roundRef = useRef(1);
  const goalsRef = useRef(0);
  const oppGoalsRef = useRef(0);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const oppScoreRef = useRef(0);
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
    const tot = totalShotsRef.current;
    if (!isTurnModeRef.current) return `KICK ${num}/${tot}`;
    const role = getRoleForTurn(idx);
    if (isLobbyRef.current) {
      const kickerName =
        idx % 2 === 0
          ? lobbyRoleRef.current === 'host'
            ? 'YOU (BLUE)'
            : `${oppNameRef.current} (BLUE)`
          : lobbyRoleRef.current === 'guest'
            ? 'YOU (RED)'
            : `${oppNameRef.current} (RED)`;
      return role === 'kicker'
        ? `TURN ${num}/${tot} · ${kickerName} KICK`
        : `TURN ${num}/${tot} · YOU ARE KEEPER — DIVE TO SAVE!`;
    }
    return role === 'kicker'
      ? `TURN ${num}/${tot} · YOUR KICK vs AI KEEPER`
      : `TURN ${num}/${tot} · YOU ARE KEEPER — GUARD GOAL!`;
  }, [getRoleForTurn]);

  const placeBonusTarget = useCallback((seedIdx?: number) => {
    const leftSide = seedIdx !== undefined ? seedIdx % 2 === 0 : Math.random() < 0.5;
    bonusTargetRef.current = {
      x: leftSide ? GOAL_X + 42 : GOAL_X + GOAL_W - 42,
      y: GOAL_Y + 32 + (seedIdx !== undefined ? ((seedIdx * 11) % 26) : Math.random() * 28),
      r: 17,
    };
  }, []);

  const getHeightY = useCallback((h: HeightKind) => {
    if (h === 'low') return GOAL_Y + GOAL_H - 20;
    if (h === 'high') return GOAL_Y + 24;
    return GOAL_Y + GOAL_H * 0.52;
  }, []);

  const resetKick = useCallback((nextIdx: number) => {
    const ty = getHeightY(shotHeightRef.current);
    aimYRef.current = ty;
    aimXRef.current = W / 2;
    powerRef.current = 0.5;
    const nextRole = getRoleForTurn(nextIdx);
    activeRoleRef.current = nextRole;
    setActiveRole(nextRole);
    setTurnIndex(nextIdx);

    ballRef.current = {
      x: W / 2,
      y: H - 46,
      scale: 1,
      flying: false,
      startX: W / 2,
      startY: H - 46,
      targetX: W / 2,
      targetY: ty,
      t: 0,
      resolved: false,
      shotPower: 0.65,
    };
    const baseY = GOAL_Y + GOAL_H - 22;
    keeperRef.current = {
      x: W / 2,
      y: baseY,
      vy: 0,
      startX: W / 2,
      startY: baseY,
      targetX: W / 2,
      targetY: baseY,
      dive: 0,
      diveAngle: 0,
      diveProgress: 0,
      reactionDelay: nextRole === 'keeper' ? 0 : 0.08,
      jumped: false,
      committedDive: false,
      manualStanceX: W / 2,
    };
    placeBonusTarget(isLobbyRef.current ? nextIdx : undefined);

    readyTimerRef.current = isTurnModeRef.current ? 0.85 : 0;
    aiWindupTimerRef.current = isAiTurnRef.current && nextRole === 'keeper' ? 1.15 : 0;
    shotClockRef.current = isLobbyRef.current && nextRole === 'kicker' ? 14 : 0;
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
          y: Math.round(baseY),
          bx: 0,
          p: scoreRef.current,
          s: goalsRef.current,
          t: nextIdx * 10,
        },
        true
      );
    }
  }, [getHeightY, getRoleForTurn, getTurnCueLabel, placeBonusTarget, reportLobbyLive]);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = isLobbyRef.current
      ? scoreRef.current > oppScoreRef.current || (scoreRef.current === oppScoreRef.current && goalsRef.current >= oppGoalsRef.current)
      : isAiTurnRef.current
        ? scoreRef.current > aiScoreRef.current || (scoreRef.current === aiScoreRef.current && goalsRef.current >= oppGoalsRef.current)
        : goalsRef.current >= 3;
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
      gameId: 'penaltypro',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      metrics: {
        nativeScoreLabel: isTurnModeRef.current
          ? `${goalsRef.current}G · ${scoreRef.current} pts`
          : `${goalsRef.current}/${SOLO_TOTAL_SHOTS} Goals`,
        nativeScoreValue: goalsRef.current,
      },
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const launchShot = useCallback((tx: number, ty: number, powerVal: number, isKeeperPlayer: boolean) => {
    const b = ballRef.current;
    if (b.flying) return;

    b.flying = true;
    b.resolved = false;
    b.t = 0;
    b.startX = b.x;
    b.startY = b.y;
    b.targetX = tx;
    b.targetY = ty;
    b.shotPower = powerVal;
    aimYRef.current = ty;
    shotClockRef.current = 0;
    setShotClock(null);

    if (!isKeeperPlayer) {
      if (isLobbyRef.current) {
        // Opponent player controls keeper live — start keeper at their current live stance
        const k = keeperRef.current;
        const baseY = GOAL_Y + GOAL_H - 22;
        k.startX = k.x;
        k.startY = baseY;
        k.y = baseY;
        k.vy = 0;
        k.targetX = k.x;
        k.targetY = baseY;
        k.dive = 0;
        k.diveProgress = 0;
        k.diveAngle = 0;
        k.jumped = false;
        k.committedDive = false;
        k.reactionDelay = 0;
      } else {
        // Diving AI Keeper
        const smart = diffRef.current.aiSmartness;
        const readChance = 0.1 + smart * 0.32;
        const baseY = GOAL_Y + GOAL_H - 22;
        let guessX: number;
        let guessY: number;

        if (Math.random() < readChance) {
          const scatter = (1 - smart * 0.55) * 54;
          guessX = tx + (Math.random() * 2 - 1) * scatter;
          guessY = ty + (Math.random() * 2 - 1) * (scatter * 0.6);
        } else {
          const zones = [GOAL_X + 38, W / 2, GOAL_X + GOAL_W - 38];
          guessX = zones[Math.floor(Math.random() * zones.length)] + (Math.random() * 20 - 10);
          guessY = GOAL_Y + 26 + Math.random() * (GOAL_H - 46);
        }

        const clampedX = Math.max(GOAL_X + 26, Math.min(GOAL_X + GOAL_W - 26, guessX));
        const clampedY = Math.max(GOAL_Y + 22, Math.min(baseY, guessY));
        const k = keeperRef.current;
        k.startX = k.x;
        k.startY = baseY;
        k.y = baseY;
        k.vy = 0;
        k.targetX = clampedX;
        k.targetY = clampedY;
        k.dive = Math.sign(clampedX - k.x);
        k.diveProgress = 0;
        k.diveAngle = 0;
        k.jumped = false;
        k.committedDive = true;
        k.reactionDelay = Math.max(0.06, 0.18 - smart * 0.09);
      }
    }

    particlesRef.current.burst(b.x, b.y, '#FFFFFF', 10, 110, 0);
    haptics.impact();
    sound.playKick();
  }, []);

  const triggerKeeperDive = useCallback((diveX: number, diveY: number) => {
    if (stateRef.current !== 'PLAYING' || activeRoleRef.current !== 'keeper' || waitTimerRef.current > 0) return;
    const baseY = GOAL_Y + GOAL_H - 22;
    const clampedX = Math.max(GOAL_X + 24, Math.min(GOAL_X + GOAL_W - 24, diveX));
    const clampedY = Math.max(GOAL_Y + 20, Math.min(baseY, diveY));
    const k = keeperRef.current;

    if (!ballRef.current.flying) {
      // Pre-kick positioning / dive stance on goal line
      k.manualStanceX = clampedX;
      k.x = clampedX;
      k.targetX = clampedX;
      k.targetY = clampedY;
      if (isLobbyRef.current) {
        reportLobbyLive(
          {
            x: Math.round(clampedX),
            y: Math.round(clampedY),
            bx: 0,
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

    if (k.committedDive) return;
    k.committedDive = true;
    k.startX = k.x;
    k.startY = baseY;
    k.y = baseY;
    k.vy = 0;
    k.targetX = clampedX;
    k.targetY = clampedY;
    k.dive = Math.abs(clampedX - k.x) < 8 ? 0 : Math.sign(clampedX - k.x);
    k.diveProgress = 0;
    k.diveAngle = 0;
    k.jumped = true;
    k.reactionDelay = 0;
    const heightDelta = Math.max(0, baseY - clampedY);
    k.vy = heightDelta > 8 ? -Math.min(325, Math.sqrt(2 * 680 * (heightDelta + 10))) : 0;

    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: Math.round(clampedX),
          y: Math.round(clampedY),
          bx: 1,
          p: scoreRef.current,
          s: goalsRef.current,
          t: turnIdxRef.current * 10 + 2,
        },
        true
      );
    }

    sound.playTap();
    haptics.impact();
  }, [reportLobbyLive]);

  const shoot = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (activeRoleRef.current !== 'kicker') return;
    const b = ballRef.current;
    if (b.flying || waitTimerRef.current > 0 || readyTimerRef.current > 0) return;

    const chosenY = getHeightY(shotHeightRef.current);
    const chosenX = aimXRef.current;
    const pwr = powerRef.current;
    launchShot(chosenX, chosenY, pwr, false);

    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: Math.round(chosenX),
          y: Math.round(chosenY),
          x2: Math.round(pwr * 100),
          y2: heightToCode(shotHeightRef.current),
          p: scoreRef.current,
          s: goalsRef.current,
          t: turnIdxRef.current * 10 + 1,
        },
        true
      );
    }
  }, [getHeightY, launchShot, reportLobbyLive]);

  const nudgeAimOrKeeper = useCallback((dir: number) => {
    if (stateRef.current !== 'PLAYING' || waitTimerRef.current > 0) return;
    if (activeRoleRef.current === 'keeper') {
      const ty = getHeightY(shotHeightRef.current);
      if (ballRef.current.flying) {
        const diveDest = dir === 0 ? keeperRef.current.x : dir < 0 ? GOAL_X + 44 : GOAL_X + GOAL_W - 44;
        triggerKeeperDive(diveDest, ty);
      } else {
        const nextX = Math.max(GOAL_X + 26, Math.min(GOAL_X + GOAL_W - 26, keeperRef.current.x + dir * 28));
        triggerKeeperDive(nextX, ty);
      }
      return;
    }
    if (ballRef.current.flying) return;
    aimXRef.current = Math.max(GOAL_X + 16, Math.min(GOAL_X + GOAL_W - 16, aimXRef.current + dir * 24));
    haptics.move();
    sound.playMove();
  }, [getHeightY, triggerKeeperDive]);

  const chooseHeight = useCallback(
    (h: HeightKind) => {
      if (stateRef.current !== 'PLAYING') return;
      if (activeRoleRef.current === 'kicker' && ballRef.current.flying) return;
      shotHeightRef.current = h;
      setShotHeight(h);
      aimYRef.current = getHeightY(h);
      haptics.tap();
      sound.playTap();
    },
    [getHeightY]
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

    // Night stadium backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, GOAL_Y + GOAL_H);
    sky.addColorStop(0, '#09142B');
    sky.addColorStop(1, '#132A4A');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, GOAL_Y + GOAL_H);

    // Stadium crowd silhouettes
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#38BDF8' : i % 2 === 0 ? '#F43F5E' : '#FACC15';
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(10 + i * 12, 26 + (i % 2) * 8, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Turf
    const turf = ctx.createLinearGradient(0, GOAL_Y + GOAL_H, 0, H);
    turf.addColorStop(0, '#166534');
    turf.addColorStop(1, '#15803D');
    ctx.fillStyle = turf;
    ctx.fillRect(0, GOAL_Y + GOAL_H, W, H - (GOAL_Y + GOAL_H));

    // Penalty box lines
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(24, GOAL_Y + GOAL_H, W - 48, 130);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(W / 2, H - 46, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Goal frame & net
    ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
    ctx.fillRect(GOAL_X, GOAL_Y, GOAL_W, GOAL_H);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    for (let x = GOAL_X + 20; x < GOAL_X + GOAL_W; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, GOAL_Y);
      ctx.lineTo(x, GOAL_Y + GOAL_H);
      ctx.stroke();
    }
    for (let y = GOAL_Y + 20; y < GOAL_Y + GOAL_H; y += 20) {
      ctx.beginPath();
      ctx.moveTo(GOAL_X, y);
      ctx.lineTo(GOAL_X + GOAL_W, y);
      ctx.stroke();
    }
    ctx.strokeStyle = activeRoleRef.current === 'keeper' ? '#38BDF8' : '#FFFFFF';
    ctx.lineWidth = 4;
    ctx.strokeRect(GOAL_X, GOAL_Y, GOAL_W, GOAL_H);

    // Bonus Corner Target Ring (visible to kicker or during solo/turn kicks)
    const bt = bonusTargetRef.current;
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(bt.x, bt.y, bt.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+50', bt.x, bt.y);

    // Team Colors for Keeper Jersey (Blue Host vs Red Challenger/AI)
    const kickerIsBlueHost = isLobbyRef.current
      ? turnIdxRef.current % 2 === 0
      : activeRoleRef.current === 'kicker';
    const keeperJerseyColor = kickerIsBlueHost ? '#DC2626' : '#2563EB';
    const keeperSleeveColor = kickerIsBlueHost ? '#F43F5E' : '#38BDF8';

    // Goalkeeper (animated full-body diving save pose)
    const k = keeperRef.current;
    const isDiving = k.diveProgress > 0.05;
    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(k.x, GOAL_Y + GOAL_H - 4, isDiving ? 22 : 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(k.diveAngle);

    if (isDiving && Math.abs(k.diveAngle) > 0.25) {
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.35)';
      ctx.lineWidth = 2;
      for (let s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(-k.dive * 10, s * 8 + 18);
        ctx.lineTo(-k.dive * 24, s * 8 + 30);
        ctx.stroke();
      }
    }

    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.roundRect(-8, 12, 6, isDiving ? 14 : 11, 3);
    ctx.roundRect(2, 12, 6, isDiving ? 14 : 11, 3);
    ctx.fill();

    const armStretch = isDiving ? 1 : 0;
    ctx.fillStyle = keeperSleeveColor;
    ctx.beginPath();
    ctx.roundRect(-24 - armStretch * 4, -10 - armStretch * 7, 48 + armStretch * 8, 11, 5.5);
    ctx.fill();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(-26 - armStretch * 4, -5 - armStretch * 7, 6, 0, Math.PI * 2);
    ctx.arc(26 + armStretch * 4, -5 - armStretch * 7, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = keeperSleeveColor;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = keeperJerseyColor;
    ctx.beginPath();
    ctx.roundRect(-10, -10, 20, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(0, -17, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Reticle or Keeper Dive Cue
    const b = ballRef.current;
    if (activeRoleRef.current === 'kicker' && !b.flying && waitTimerRef.current <= 0 && readyTimerRef.current <= 0) {
      const ty = aimYRef.current;
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(aimXRef.current, ty, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(aimXRef.current - 16, ty);
      ctx.lineTo(aimXRef.current + 16, ty);
      ctx.moveTo(aimXRef.current, ty - 16);
      ctx.lineTo(aimXRef.current, ty + 16);
      ctx.stroke();
    } else if (activeRoleRef.current === 'keeper' && waitTimerRef.current <= 0 && !k.committedDive) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 96, GOAL_Y - 26, 192, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#7DD3FC';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        b.flying ? 'TAP GOAL OR BUTTON TO DIVE!' : 'TAP GOAL TO GUARD / DIVE',
        W / 2,
        GOAL_Y - 16
      );
      ctx.restore();
    }

    // Power Meter Bar along bottom (during Kicker turn) or Keeper Status Bar
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(65, H - 18, W - 130, 10, 5);
    ctx.fill();
    if (activeRoleRef.current === 'kicker') {
      const pColor = powerRef.current > 0.78 ? '#F43F5E' : powerRef.current > 0.45 ? '#22C55E' : '#38BDF8';
      ctx.fillStyle = pColor;
      ctx.beginPath();
      ctx.roundRect(65, H - 18, (W - 130) * powerRef.current, 10, 5);
      ctx.fill();
    } else {
      ctx.fillStyle = b.flying ? '#FACC15' : '#38BDF8';
      const fillFrac = b.flying ? Math.max(0.15, 1 - b.t) : aiWindupTimerRef.current > 0 ? Math.max(0.12, 1 - aiWindupTimerRef.current / 1.15) : 0.45;
      ctx.beginPath();
      ctx.roundRect(65, H - 18, (W - 130) * fillFrac, 10, 5);
      ctx.fill();
    }

    particlesRef.current.draw(ctx);

    // Kicker Indicator on Penalty Spot (before ball leaves)
    if (!b.flying && aiWindupTimerRef.current > 0 && aiWindupTimerRef.current < 0.35 && activeRoleRef.current === 'keeper') {
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 17 + (0.35 - aiWindupTimerRef.current) * 20, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ball
    const rad = 11 * b.scale;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + rad * 0.9, rad * 0.9, rad * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(b.x, b.y, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(b.x, b.y, rad * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const startGame = useCallback(() => {
    turnIdxRef.current = 0;
    roundRef.current = 1;
    goalsRef.current = 0;
    oppGoalsRef.current = 0;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    oppScoreRef.current = 0;
    waitTimerRef.current = 0;
    handledShotTurnRef.current = -1;
    handledOutcomeTurnRef.current = -1;
    aimXRef.current = W / 2;
    powerRef.current = 0.5;
    particlesRef.current.clear();
    resetKick(0);
    setRound(1);
    setGoals(0);
    setOppGoals(0);
    setScore(0);
    setAiScore(0);
    setOppScore(0);
    setBanner(null);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    sound.playWhistle();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, resetKick]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();

    const applyResolution = (
      saved: boolean,
      kickerScoredPts: number,
      hitBonus: boolean,
      isKeeperTurn: boolean
    ) => {
      if (saved) {
        if (isKeeperTurn) {
          scoreRef.current += 115;
          setScore(scoreRef.current);
          haptics.win();
          sound.playCrowdCheer('goal');
          particlesRef.current.burst(ballRef.current.x, ballRef.current.y, '#38BDF8', 18, 155, 80);
          particlesRef.current.popup(ballRef.current.x, ballRef.current.y - 12, 'SAVED! +115', '#38BDF8');
          setBanner('YOU SAVED IT! +115');
        } else {
          if (isAiTurnRef.current || !isTurnModeRef.current) {
            aiScoreRef.current += 115;
            setAiScore(aiScoreRef.current);
          } else {
            oppScoreRef.current += 115;
            setOppScore(oppScoreRef.current);
          }
          haptics.error();
          sound.playError();
          particlesRef.current.burst(ballRef.current.x, ballRef.current.y, '#F59E0B', 16, 145, 80);
          particlesRef.current.popup(ballRef.current.x, ballRef.current.y - 12, 'GREAT SAVE!', '#FBBF24');
          setBanner(isLobbyRef.current ? `SAVED BY ${oppNameRef.current.toUpperCase()}!` : 'SAVED!');
        }
      } else {
        if (isKeeperTurn) {
          oppGoalsRef.current += 1;
          setOppGoals(oppGoalsRef.current);
          if (isAiTurnRef.current) {
            aiScoreRef.current += kickerScoredPts;
            setAiScore(aiScoreRef.current);
          } else {
            oppScoreRef.current += kickerScoredPts;
            setOppScore(oppScoreRef.current);
          }
          haptics.error();
          sound.playError();
          particlesRef.current.confetti(ballRef.current.x, ballRef.current.y, 18);
          particlesRef.current.popup(ballRef.current.x, ballRef.current.y - 12, `SCORED! +${kickerScoredPts}`, '#FB7185');
          setBanner(isLobbyRef.current ? `${oppNameRef.current.toUpperCase()} SCORED!` : 'AI SCORED!');
        } else {
          goalsRef.current += 1;
          setGoals(goalsRef.current);
          scoreRef.current += kickerScoredPts;
          setScore(scoreRef.current);
          particlesRef.current.confetti(ballRef.current.x, ballRef.current.y, 26);
          particlesRef.current.popup(
            ballRef.current.x,
            ballRef.current.y - 12,
            hitBonus ? `TOP BIN! +${kickerScoredPts}` : `GOAL! +${kickerScoredPts}`,
            '#FDE047'
          );
          haptics.win();
          sound.playCrowdCheer('goal');
          setBanner(hitBonus ? 'TOP BIN!' : 'GOAL!');
        }
      }
      waitTimerRef.current = 1.05;
    };

    const resolveBallLocal = () => {
      const b = ballRef.current;
      const k = keeperRef.current;
      b.resolved = true;
      b.flying = false;

      const cos = Math.cos(-k.diveAngle);
      const sin = Math.sin(-k.diveAngle);
      const relX = b.x - k.x;
      const relY = b.y - k.y;
      const localX = relX * cos - relY * sin;
      const localY = relX * sin + relY * cos;
      const hitArms = Math.abs(localX) <= 24 && Math.abs(localY + 8) <= 12;
      const hitTorso = Math.abs(localX) <= 12 && Math.abs(localY) <= 18;
      const saved = hitArms || hitTorso;

      const bt = bonusTargetRef.current;
      const hitBonus = !saved && Math.hypot(b.x - bt.x, b.y - bt.y) <= bt.r + 10;
      const pts = saved ? 0 : 100 + (hitBonus ? 50 : 0) + Math.round(b.shotPower * 30);
      const isKeeperTurn = activeRoleRef.current === 'keeper';

      applyResolution(saved, pts, hitBonus, isKeeperTurn);

      if (isLobbyRef.current) {
        if (isKeeperTurn) {
          reportLobbyLive(
            {
              x: saved ? 0 : 1,
              y: pts,
              x2: hitBonus ? 1 : 0,
              bx: Math.round(k.x),
              by: Math.round(k.y),
              p: scoreRef.current,
              s: goalsRef.current,
              t: turnIdxRef.current * 10 + 3,
            },
            true
          );
        } else {
          reportLobbyLive(
            {
              x: Math.round(b.targetX),
              y: Math.round(b.targetY),
              p: scoreRef.current,
              s: goalsRef.current,
              t: turnIdxRef.current * 10 + 4,
            },
            true
          );
        }
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const b = ballRef.current;
      const k = keeperRef.current;
      const baseY = GOAL_Y + GOAL_H - 22;
      const curTurn = turnIdxRef.current;
      const curRole = activeRoleRef.current;
      const oppLive = oppLiveRef.current;

      // Sync Opponent Live Score & Goals if available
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
        if (readyTimerRef.current === 0) {
          setNextTurnCue(null);
        }
      }

      if (waitTimerRef.current > 0) {
        waitTimerRef.current -= dt;
        if (k.y < baseY) {
          k.vy += 680 * dt;
          k.y = Math.min(baseY, k.y + k.vy * dt);
          if (k.y >= baseY) k.vy = 0;
        }
        if (waitTimerRef.current <= 0) {
          if (roundRef.current >= totalShotsRef.current) {
            finishGame();
            return;
          }
          const nextIdx = turnIdxRef.current + 1;
          turnIdxRef.current = nextIdx;
          roundRef.current = nextIdx + 1;
          setRound(roundRef.current);
          setBanner(null);
          resetKick(nextIdx);
        }
      } else if (!b.flying) {
        if (curRole === 'kicker') {
          if (isLobbyRef.current) {
            // Mirror Lobby Keeper's live horizontal positioning
            if (oppLive && oppLive.t !== undefined && oppLive.t >= curTurn * 10 && oppLive.t < (curTurn + 1) * 10) {
              k.x += (oppLive.x - k.x) * Math.min(1, dt * 10);
            } else {
              k.x = W / 2 + Math.sin(now * 0.004) * 6;
            }
            k.y = baseY;

            // Optional safety shot clock in Lobby
            if (readyTimerRef.current <= 0 && shotClockRef.current > 0) {
              shotClockRef.current = Math.max(0, shotClockRef.current - dt);
              setShotClock(Math.ceil(shotClockRef.current));
              if (shotClockRef.current === 0) {
                shoot();
              }
            }
          } else {
            k.x = W / 2 + Math.sin(now * 0.005) * 8;
            k.y = baseY;
          }

          if (readyTimerRef.current <= 0) {
            const aimSpd = (102 + (roundRef.current % 6) * 12) * (0.85 + diffRef.current.speedScale * 0.14);
            aimXRef.current += aimDirRef.current * aimSpd * dt;
            if (aimXRef.current > GOAL_X + GOAL_W - 18) {
              aimXRef.current = GOAL_X + GOAL_W - 18;
              aimDirRef.current = -1;
            } else if (aimXRef.current < GOAL_X + 18) {
              aimXRef.current = GOAL_X + 18;
              aimDirRef.current = 1;
            }

            powerRef.current += powerDirRef.current * (1.05 + diffRef.current.speedScale * 0.14) * dt;
            if (powerRef.current >= 1) {
              powerRef.current = 1;
              powerDirRef.current = -1;
            } else if (powerRef.current <= 0.15) {
              powerRef.current = 0.15;
              powerDirRef.current = 1;
            }
          }
        } else {
          // Player is GOALKEEPER: position manually & listen for AI or Opponent shot
          k.x += (k.manualStanceX - k.x) * Math.min(1, dt * 12);
          k.y = baseY;

          if (isAiTurnRef.current) {
            if (readyTimerRef.current <= 0 && aiWindupTimerRef.current > 0) {
              aiWindupTimerRef.current = Math.max(0, aiWindupTimerRef.current - dt);
              if (aiWindupTimerRef.current === 0) {
                // AI Kicker fires toward a challenging corner/mid spot
                const smart = diffRef.current.aiSmartness;
                const cornerBias = Math.random() < 0.45 + smart * 0.3;
                const targetX = cornerBias
                  ? Math.random() < 0.5
                    ? GOAL_X + 26 + Math.random() * 48
                    : GOAL_X + GOAL_W - 26 - Math.random() * 48
                  : GOAL_X + 74 + Math.random() * (GOAL_W - 148);
                const heights: HeightKind[] = ['low', 'mid', 'high'];
                const pickedH = heights[Math.floor(Math.random() * heights.length)];
                const targetY = getHeightY(pickedH);
                const pwr = 0.52 + smart * 0.34;
                launchShot(targetX, targetY, pwr, true);
              }
            }
          } else if (isLobbyRef.current && oppLive) {
            // Wait for opponent Kicker's shot event (t === curTurn * 10 + 1)
            const turnTag = oppLive.t ?? -1;
            if (
              turnTag >= curTurn * 10 + 1 &&
              turnTag < (curTurn + 1) * 10 &&
              handledShotTurnRef.current < curTurn
            ) {
              handledShotTurnRef.current = curTurn;
              readyTimerRef.current = 0;
              setNextTurnCue(null);
              const shotH = codeToHeight(oppLive.y2);
              const tx = Math.max(GOAL_X + 14, Math.min(GOAL_X + GOAL_W - 14, oppLive.x));
              const ty = Math.max(GOAL_Y + 18, Math.min(GOAL_Y + GOAL_H - 16, oppLive.y || getHeightY(shotH)));
              const pwr = Math.max(0.25, Math.min(1, (oppLive.x2 ?? 65) / 100));
              launchShot(tx, ty, pwr, true);
            }
          }

          if (isLobbyRef.current && now - lastLiveSyncAtRef.current > 160 && !k.committedDive) {
            lastLiveSyncAtRef.current = now;
            reportLobbyLive(
              {
                x: Math.round(k.x),
                y: Math.round(baseY),
                bx: 0,
                p: scoreRef.current,
                s: goalsRef.current,
                t: curTurn * 10,
              },
              false
            );
          }
        }
      } else {
        // Ball in flight!
        // Slightly friendlier flight speed when human is Keeper so diving is responsive & fair
        const flightRate =
          curRole === 'keeper'
            ? isLobbyRef.current
              ? 1.18 + b.shotPower * 0.25
              : 1.32 + b.shotPower * 0.32
            : isLobbyRef.current
              ? 1.18 + b.shotPower * 0.25
              : 1.9 + b.shotPower * 0.65;

        b.t = Math.min(1, b.t + dt * flightRate);
        const ease = 1 - Math.pow(1 - b.t, 2);
        b.x = b.startX + (b.targetX - b.startX) * ease;
        b.y = b.startY + (b.targetY - b.startY) * ease - Math.sin(b.t * Math.PI) * 26;
        b.scale = 1 - b.t * 0.4;
        if (b.t < 0.98) particlesRef.current.trail(b.x, b.y, '#FFFFFF', 2.6);

        // Keeper dive motion
        if (curRole === 'kicker' && isLobbyRef.current && oppLive) {
          // Live mirror opponent's Keeper dive if they triggered phase 2
          if (oppLive.t === curTurn * 10 + 2 && !k.committedDive) {
            k.committedDive = true;
            k.startX = k.x;
            k.startY = baseY;
            k.targetX = Math.max(GOAL_X + 24, Math.min(GOAL_X + GOAL_W - 24, oppLive.x));
            k.targetY = Math.max(GOAL_Y + 20, Math.min(baseY, oppLive.y));
            k.dive = Math.abs(k.targetX - k.x) < 8 ? 0 : Math.sign(k.targetX - k.x);
            k.diveProgress = 0;
            k.jumped = true;
            const hd = Math.max(0, baseY - k.targetY);
            k.vy = hd > 8 ? -Math.min(325, Math.sqrt(2 * 680 * (hd + 10))) : 0;
          } else if (oppLive.t === curTurn * 10 && !k.committedDive) {
            k.x += (oppLive.x - k.x) * Math.min(1, dt * 10);
          }
        }

        if (k.committedDive && b.t >= k.reactionDelay) {
          if (!k.jumped) {
            k.jumped = true;
            const heightDelta = Math.max(0, baseY - k.targetY);
            k.vy = heightDelta > 8 ? -Math.min(315, Math.sqrt(2 * 680 * (heightDelta + 8))) : 0;
          }
          const diveSpeed = curRole === 'keeper' ? 3.8 : 3.0 + diffRef.current.aiSmartness * 1.4;
          k.diveProgress = Math.min(1, k.diveProgress + dt * diveSpeed);
          const dEase = 1 - Math.pow(1 - k.diveProgress, 2.2);
          k.x = k.startX + (k.targetX - k.startX) * dEase;
          k.vy += 680 * dt;
          k.y = Math.min(baseY, k.y + k.vy * dt);
          if (k.y >= baseY) k.vy = 0;

          const dx = k.targetX - k.startX;
          const horizRatio = Math.max(-1, Math.min(1, dx / 70));
          k.diveAngle = k.dive === 0 ? 0 : horizRatio * 1.18 * dEase;

          if (k.diveProgress > 0.12 && k.diveProgress < 0.35 && Math.random() < 0.55) {
            particlesRef.current.trail(k.x, GOAL_Y + GOAL_H - 8, '#86EFAC', 2.5);
          }
        }

        if (b.t >= 1 && !b.resolved) {
          if (curRole === 'kicker' && isLobbyRef.current) {
            // Wait up to 2.0s for Keeper's authoritative turn outcome packet (t === curTurn * 10 + 3)
            if (
              oppLive &&
              oppLive.t === curTurn * 10 + 3 &&
              handledOutcomeTurnRef.current < curTurn
            ) {
              handledOutcomeTurnRef.current = curTurn;
              b.resolved = true;
              b.flying = false;
              if (typeof oppLive.bx === 'number') k.x = oppLive.bx;
              if (typeof oppLive.by === 'number') k.y = oppLive.by;
              const scored = oppLive.x === 1;
              const pts = oppLive.y ?? 0;
              const hitBonus = oppLive.x2 === 1;
              applyResolution(!scored, pts, hitBonus, false);
            } else {
              lobbyAwaitOutcomeTimerRef.current += dt;
              if (lobbyAwaitOutcomeTimerRef.current >= 2.1 && handledOutcomeTurnRef.current < curTurn) {
                handledOutcomeTurnRef.current = curTurn;
                resolveBallLocal();
              }
            }
          } else {
            resolveBallLocal();
          }
        }
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, getHeightY, launchShot, reportLobbyLive, resetKick, shoot]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        nudgeAimOrKeeper(-1);
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        nudgeAimOrKeeper(1);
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
          shoot();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chooseHeight, nudgeAimOrKeeper, shoot, togglePause]);

  const wonMatch = isLobbyMode
    ? score > oppScore || (score === oppScore && goals >= oppGoals)
    : isAiTurnMode
      ? score > aiScore || (score === aiScore && goals >= oppGoals)
      : goals >= 3;

  const myBadgeColor = lobbyMatch?.role === 'guest' ? 'text-rose-400' : 'text-sky-400';
  const rivalBadgeColor = lobbyMatch?.role === 'guest' ? 'text-sky-400' : 'text-rose-400';

  return (
    <GameLayout
      gameId="penaltypro"
      gameState={gameState}
      score={score}
      gameScoreLabel={isTurnMode ? `${goals}G · ${score} pts` : `${goals}/${SOLO_TOTAL_SHOTS} Goals`}
      aiScore={isAiTurnMode ? aiScore : undefined}
      tournamentOutcome={
        isAiTurnMode
          ? score > aiScore
            ? 'player'
            : aiScore > score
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
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Turn</p>
            <p className="font-mono text-base font-bold tabular-nums">
              {round}/{totalShots}
            </p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2 min-h-0">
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

        <div className="relative rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl shrink min-h-0">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              if (stateRef.current !== 'PLAYING') return;
              if (activeRoleRef.current === 'keeper') {
                const rect = e.currentTarget.getBoundingClientRect();
                const px = ((e.clientX - rect.left) / rect.width) * W;
                const py = ((e.clientY - rect.top) / rect.height) * H;
                triggerKeeperDive(px, py);
              } else {
                shoot();
              }
            }}
            className="block w-auto h-auto max-h-[calc(100dvh-270px)] max-w-[340px] aspect-[340/370] rounded-xl touch-none cursor-pointer"
          />
          {nextTurnCue && !banner && gameState === 'PLAYING' && (
            <div className="pointer-events-none absolute top-2.5 inset-x-2 flex justify-center">
              <span className="px-3 py-1 rounded-xl bg-slate-950/90 border border-sky-400/50 font-mono text-[11px] font-bold text-sky-200 shadow-lg text-center">
                {nextTurnCue}
              </span>
            </div>
          )}
          {banner && (
            <div className="pointer-events-none absolute top-2.5 inset-x-0 flex justify-center">
              <span className="px-4 py-1 rounded-xl bg-slate-950/90 border border-emerald-400/50 font-display text-sm font-extrabold text-white shadow-xl animate-arcade-pop">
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

        {activeRole === 'keeper' ? (
          <div className="w-full max-w-[340px] grid grid-cols-3 gap-2 touch-none">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                nudgeAimOrKeeper(-1);
              }}
              className="min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer touch-none select-none"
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
              className="min-h-[48px] rounded-2xl bg-amber-600 hover:bg-amber-500 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer touch-none select-none"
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
              className="min-h-[48px] rounded-2xl bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 shadow-md cursor-pointer touch-none select-none"
            >
              Dive Right
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="w-full max-w-[340px] grid grid-cols-4 gap-2 touch-none">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                nudgeAimOrKeeper(-1);
              }}
              className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
              aria-label="Aim left"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                shoot();
              }}
              className="col-span-2 min-h-[48px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25 cursor-pointer touch-none select-none"
            >
              <CircleDot className="w-5 h-5" />
              Shoot
            </button>

            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                nudgeAimOrKeeper(1);
              }}
              className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
              aria-label="Aim right"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
