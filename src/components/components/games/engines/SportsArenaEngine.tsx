import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUp, Clock, Wind, Zap } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { DifficultyLevel, GameId, SessionRewardSummary } from '../../../types';
import { getDifficultyConfig } from '../../../utils/difficulty';
import { haptics } from '../../../utils/haptics';
import { HoldButton } from '../../../utils/multiTouch';
import { ParticleSystem } from '../../../utils/particles';
import { createSeededRng } from '../../../utils/seededRng';
import { sound } from '../../../utils/sound';
import { GameLayout, PlayState } from '../GameLayout';

const getSprintTargetDist = (lvl: DifficultyLevel) =>
  lvl === 'terrible' ? 300 : lvl === 'difficult' ? 220 : lvl === 'medium' ? 150 : 100;

type SportsKind =
  | 'sprint'
  | 'baseball'
  | 'dunk'
  | 'discgolf'
  | 'volleyball'
  | 'badminton'
  | 'pingpong';

const SPORTS_META: Record<string, { kind: SportsKind; bg: string; accent: string }> = {
  speedsprint: { kind: 'sprint', bg: '#0A192F', accent: '#3B82F6' },
  homerunderby: { kind: 'baseball', bg: '#071F13', accent: '#EF4444' },
  slamdunkpro: { kind: 'dunk', bg: '#1A0F0A', accent: '#F97316' },
  curvemaster: { kind: 'discgolf', bg: '#071C14', accent: '#22C55E' },
  volleysmash: { kind: 'volleyball', bg: '#1B1408', accent: '#F59E0B' },
  pingpongpro: { kind: 'pingpong', bg: '#071426', accent: '#38BDF8' },
  badmintonblitz: { kind: 'badminton', bg: '#061B15', accent: '#10B981' },
};

const W = 340;
const H = 380;

export function SportsArenaEngine({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const cfgMeta = SPORTS_META[gameId] ?? SPORTS_META.speedsprint;
  const effectiveDiff = lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty;
  const diffCfg = getDifficultyConfig(effectiveDiff);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const oppFinishedRef = useRef(Boolean(lobbyMatch?.opponentFinished));
  oppFinishedRef.current = Boolean(lobbyMatch?.opponentFinished);
  const rngRef = useRef<() => number>(Math.random);
  const lastLivePushRef = useRef(0);
  const guestTargetSideBallRef = useRef({ x: 95, y: 155 });
  const guestTargetPingBallRef = useRef({ u: 0, v: 0.5 });
  const guestTargetPingOppURef = useRef(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(45);
  const [pPoints, setPPoints] = useState(0);
  const [aiPoints, setAiPoints] = useState(0);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;

  const scoreRef = useRef(0);
  const pPointsRef = useRef(0);
  const aiPointsRef = useRef(0);
  const elapsedRef = useRef(0);
  const sessionRecordedRef = useRef(false);
  const particlesRef = useRef(new ParticleSystem());
  const feedbackRef = useRef('');
  const feedbackTimerRef = useRef(0);

  // 1. Sprint
  const pDistRef = useRef(0);
  const aiDistRef = useRef(0);
  const pVelRef = useRef(0);
  const lastFootRef = useRef<'L' | 'R' | null>(null);
  const sprintCadenceRef = useRef(0);
  const sprintStaminaRef = useRef(100);
  const sprintTiredTimerRef = useRef(0);

  // 2. Baseball HomeRunDerby
  const pitchRef = useRef({ z: 0, speed: 1.05, wait: 0.7, swung: false, active: true });
  const ballsLeftRef = useRef(10);
  const hrHitRef = useRef({ active: false, x: W / 2, y: H - 56, z: 0, vx: 0, vy: 0, vz: 0, cleared: false });
  const batSwingRef = useRef(0);
  const impactRingRef = useRef(0);

  // 3. SlamDunkPro (Full Arena Dunk Contest with Fixed Hoop, Active Blocker & Slam Timing)
  const dunkRef = useRef({
    phase: 'run' as 'run' | 'air' | 'reset',
    px: 38,
    py: H - 58,
    vx: 0,
    vy: 0,
    rimY: 168,
    rimFlex: 0,
    blockerX: 230,
    blockerY: H - 58,
    blockerVx: 0,
    blockerVy: 0,
    blockerJumpDelay: 0,
    blockerWillContest: true,
    blockerArmsUp: false,
    blockerFakeRolled: false,
    slammed: false,
    spin: 0,
    combo: 0,
    wait: 0,
  });

  // 4. DiscCurve (Pro Flying Disc Golf — manual hyzer/anhyzer spin + wind + predicted arc)
  const discRef = useRef({
    active: false,
    x: W / 2,
    y: H - 54,
    vx: 0,
    vy: 0,
    curve: 0,
    curveBias: 0, // -1 (Left Hook) to +1 (Right Hook)
    spinAngle: 0,
    aimOsc: 0,
    wind: 0.3,
    basketX: W / 2,
    throwsLeft: 8,
    trail: [] as { x: number; y: number }[],
    trees: [
      { x: 110, y: 195, r: 16 },
      { x: 230, y: 155, r: 16 },
    ],
  });

  // 5 & 6. Side-View Gravity Court (Volleyball & Badminton — 2 Human Figure Teams)
  const sideRef = useRef({
    px: 108,
    py: H - 46,
    pvy: 0,
    pBackX: 48,
    pBackY: H - 46,
    pBackVy: 0,
    pHands: 0,
    pBackHands: 0,
    aix: 232,
    aiy: H - 46,
    aivy: 0,
    aiBackX: 292,
    aiBackY: H - 46,
    aiBackVy: 0,
    aiHands: 0,
    aiBackHands: 0,
    bx: 95,
    by: 160,
    bvx: 90,
    bvy: -140,
    rot: 0,
    smashAnim: 0,
    trail: [] as { x: number; y: number }[],
  });

  // 7. 3D-Perspective Table Tennis (u in [-1,1], v in [0,1], z = height above table)
  const pingRef = useRef({
    pu: 0,
    prevPu: 0,
    aiu: 0,
    u: 0,
    v: 0.5,
    z: 22,
    vu: 0.45,
    vv: 0.92,
    vz: 65,
    spinU: 0,
    lastTouch: 'ai' as 'player' | 'ai',
    topspinReady: 0,
    bounceMark: { u: 0, v: 0.5, age: 0 },
  });

  const keysRef = useRef({ left: false, right: false });
  const dragXRef = useRef<number | null>(null);

  const isMatchWinType =
    cfgMeta.kind === 'volleyball' || cfgMeta.kind === 'badminton' || cfgMeta.kind === 'pingpong';

  const showFb = (txt: string) => {
    feedbackRef.current = txt;
    feedbackTimerRef.current = 0.85;
  };

  const finishGame = useCallback(
    (wonOverride?: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      const won =
        wonOverride ??
        (isMatchWinType
          ? pPointsRef.current > aiPointsRef.current
          : cfgMeta.kind === 'sprint'
            ? pDistRef.current >= aiDistRef.current
            : scoreRef.current >= 160);
      if (won) {
        sound.playCrowdCheer('win');
        haptics.win();
      } else {
        sound.playGameOver();
        haptics.error();
      }
      setGameState('GAME_OVER');
      const nativeLabel = isMatchWinType
        ? `${pPointsRef.current}-${aiPointsRef.current}`
        : cfgMeta.kind === 'sprint'
          ? `${Math.round(pDistRef.current)}m`
          : `${scoreRef.current} pts`;
      const nativeValue = isMatchWinType
        ? pPointsRef.current
        : cfgMeta.kind === 'sprint'
          ? Math.round(pDistRef.current)
          : scoreRef.current;
      const summary = recordGameSession({
        gameId,
        score: scoreRef.current,
        won,
        durationSeconds: Math.max(5, elapsedRef.current),
        metrics: {
          nativeScoreLabel: nativeLabel,
          nativeScoreValue: nativeValue,
        },
      });
      setRewardSummary(summary);
    },
    [cfgMeta.kind, gameId, isMatchWinType, recordGameSession]
  );

  const randomizeDiscHole = useCallback((roundNum: number) => {
    const rng = rngRef.current;
    const d = discRef.current;
    d.active = false;
    d.x = W / 2;
    d.y = H - 54;
    d.trail = [];
    d.basketX = 76 + ((roundNum * 97) % (W - 152));
    d.wind = Number(((rng() - 0.5) * 2.2).toFixed(2));
    d.trees = [
      { x: 75 + rng() * 75, y: 145 + rng() * 85, r: 16 },
      { x: 190 + rng() * 75, y: 120 + rng() * 95, r: 16 },
    ];
  }, []);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`)
      : Math.random;
    const rng = rngRef.current;

    scoreRef.current = 0;
    pPointsRef.current = 0;
    aiPointsRef.current = 0;
    elapsedRef.current = 0;
    lastLivePushRef.current = 0;
    sessionRecordedRef.current = false;
    particlesRef.current.clear();
    feedbackRef.current = '';
    feedbackTimerRef.current = 0;

    pDistRef.current = 0;
    aiDistRef.current = 0;
    pVelRef.current = 0;
    lastFootRef.current = null;
    sprintCadenceRef.current = 0;
    sprintStaminaRef.current = 100;
    sprintTiredTimerRef.current = 0;

    ballsLeftRef.current = 10;
    pitchRef.current = { z: 0, speed: 0.95 + diffRef.current.speedScale * 0.25, wait: 0.5, swung: false, active: true };
    hrHitRef.current = { active: false, x: W / 2, y: H - 56, z: 0, vx: 0, vy: 0, vz: 0, cleared: false };
    batSwingRef.current = 0;
    impactRingRef.current = 0;

    dunkRef.current = {
      phase: 'run',
      px: 38,
      py: H - 58,
      vx: 0,
      vy: 0,
      rimY: 168,
      rimFlex: 0,
      blockerX: 230,
      blockerY: H - 58,
      blockerVx: 0,
      blockerVy: 0,
      blockerJumpDelay: 0,
      blockerWillContest: true,
      blockerArmsUp: false,
      blockerFakeRolled: false,
      slammed: false,
      spin: 0,
      combo: 0,
      wait: 0,
    };

    discRef.current.throwsLeft = 8;
    discRef.current.aimOsc = 0;
    discRef.current.curveBias = 0;
    discRef.current.trail = [];
    randomizeDiscHole(1);

    sideRef.current = {
      px: 118,
      py: H - 46,
      pvy: 0,
      pBackX: 54,
      pBackY: H - 46,
      pBackVy: 0,
      pHands: 0,
      pBackHands: 0,
      aix: 222,
      aiy: H - 46,
      aivy: 0,
      aiBackX: 286,
      aiBackY: H - 46,
      aiBackVy: 0,
      aiHands: 0,
      aiBackHands: 0,
      bx: 95,
      by: 155,
      bvx: 95,
      bvy: -135,
      rot: 0,
      smashAnim: 0,
      trail: [],
    };
    guestTargetSideBallRef.current = { x: W - 95, y: 155 };

    const initVuDir = rng() > 0.5 ? 1 : -1;
    pingRef.current = {
      pu: 0,
      prevPu: 0,
      aiu: 0,
      u: 0,
      v: 0.45,
      z: 28,
      vu: initVuDir * 0.42,
      vv: 0.85 * Math.min(1.15, diffRef.current.speedScale),
      vz: 85,
      spinU: 0,
      lastTouch: 'ai',
      topspinReady: 0,
      bounceMark: { u: 0, v: 0.5, age: 0 },
    };
    guestTargetPingBallRef.current = { u: 0, v: 0.55 };
    guestTargetPingOppURef.current = 0;

    setScore(0);
    setPPoints(0);
    setAiPoints(0);
    setTimeLeft(45);
    setRewardSummary(null);
    sound.playWhistle();
    haptics.tap();
    setGameState('PLAYING');
  }, [gameId, lobbyMatch, randomizeDiscHole]);

  const handleSprintStride = useCallback(
    (foot: 'L' | 'R') => {
      if (stateRef.current !== 'PLAYING' || cfgMeta.kind !== 'sprint') return;
      if (sprintTiredTimerRef.current > 0) {
        if (lastFootRef.current !== foot) {
          lastFootRef.current = foot;
          pVelRef.current = Math.min(10.8, pVelRef.current + 1.2);
        }
        showFb('TIRED! CATCH BREATH!');
        sound.playRim();
        haptics.tick();
        return;
      }

      if (lastFootRef.current !== foot) {
        lastFootRef.current = foot;
        sprintCadenceRef.current = Math.min(100, sprintCadenceRef.current + 15);
        const isTurbo = sprintCadenceRef.current >= 100;
        const turboBoost = isTurbo ? 6.6 : 3.75;
        pVelRef.current = Math.min(28.5, pVelRef.current + turboBoost);

        const strainCost = isTurbo ? 12 : pVelRef.current >= 18.5 ? 8.5 : 3.2;
        sprintStaminaRef.current = Math.max(0, sprintStaminaRef.current - strainCost);

        if (isTurbo) {
          sprintCadenceRef.current = 40;
          showFb('TURBO STRIDE!');
          particlesRef.current.burst(W * 0.32, H - 70, '#38BDF8', 8, 70);
        }

        if (sprintStaminaRef.current <= 0) {
          sprintTiredTimerRef.current = 1.65;
          pVelRef.current = Math.min(pVelRef.current, 10.5);
          sprintCadenceRef.current = 0;
          showFb('TIRED! PACE YOURSELF!');
          sound.playError();
          haptics.error();
          particlesRef.current.burst(W * 0.32, H - 75, '#93C5FD', 12, 85);
        } else {
          sound.playMove();
          haptics.move();
        }
      } else {
        sprintCadenceRef.current = Math.max(0, sprintCadenceRef.current - 30);
        pVelRef.current = Math.max(1.5, pVelRef.current - 2.4);
        haptics.tick();
      }
    },
    [cfgMeta.kind]
  );

  const adjustDiscCurve = useCallback((delta: number) => {
    if (stateRef.current !== 'PLAYING' || cfgMeta.kind !== 'discgolf') return;
    discRef.current.curveBias = Math.max(-1, Math.min(1, Number((discRef.current.curveBias + delta).toFixed(2))));
    sound.playTap();
    haptics.tick();
  }, [cfgMeta.kind]);

  const handleActionPrimary = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;

    if (cfgMeta.kind === 'baseball') {
      const p = pitchRef.current;
      if (!p.active || p.swung || p.wait > 0) return;
      p.swung = true;
      batSwingRef.current = 0.34;
      ballsLeftRef.current -= 1;

      const delta = Math.abs(p.z - 1);
      if (delta < 0.145) {
        const perfect = delta < 0.068;
        const pts = perfect ? 90 : 45;
        const distFt = perfect ? Math.round(412 + (0.068 - delta) * 650) : Math.round(285 + (0.145 - delta) * 850);
        scoreRef.current += pts;
        setScore(scoreRef.current);
        impactRingRef.current = 0.36;
        hrHitRef.current = {
          active: true,
          x: W / 2,
          y: H - 64,
          z: 6,
          vx: (p.z - 1) * 440 + (Math.random() - 0.5) * 45,
          vy: perfect ? -285 : -205,
          vz: perfect ? 260 : 185,
          cleared: false,
        };
        showFb(perfect ? `HOME RUN ${distFt}ft! +${pts}` : `DOUBLE ${distFt}ft! +${pts}`);
        if (perfect) sound.playCrowdCheer('goal');
        else sound.playScore();
        haptics.score();
        particlesRef.current.burst(W / 2, H - 68, '#FACC15', 18, 150);
      } else {
        showFb(p.z < 1 ? 'TOO EARLY!' : 'TOO LATE!');
        sound.playError();
        haptics.error();
      }
      p.active = false;
      p.wait = 0.88;
    } else if (cfgMeta.kind === 'dunk') {
      const d = dunkRef.current;
      const cfg = diffRef.current;
      const rng = rngRef.current;
      if (d.phase === 'run') {
        if (d.px >= 122 && d.px <= 262) {
          d.phase = 'air';
          const highArc = d.px < 178;
          const flightTime = highArc ? 0.69 : 0.56;
          d.vx = Math.max(92, (274 - d.px) / flightTime);
          d.vy = highArc ? -468 : -426;

          const contestChance =
            cfg.level === 'easy'
              ? 0.56
              : cfg.level === 'medium'
                ? 0.72
                : cfg.level === 'difficult'
                  ? 0.84
                  : 0.92;
          d.blockerWillContest = d.blockerY >= H - 60 && rng() < contestChance;
          const nearBlocker = Math.abs(d.px - d.blockerX) < 58;
          d.blockerJumpDelay = nearBlocker
            ? 0.02
            : Math.max(0.03, (0.14 - cfg.aiSmartness * 0.08) + rng() * 0.07);
          d.blockerArmsUp = d.blockerWillContest;
          d.slammed = false;
          sound.playJump();
          haptics.tap();
          particlesRef.current.burst(d.px, d.py + 12, '#38BDF8', 8, 70);
        } else {
          d.combo = 0;
          showFb(d.px < 122 ? 'WAIT FOR PAD!' : 'TOO LATE!');
          d.phase = 'reset';
          d.wait = 0.55;
          sound.playError();
          haptics.error();
        }
      } else if (d.phase === 'air' && !d.slammed) {
        const rimDist = Math.hypot(d.px - 274, d.py - d.rimY);
        d.slammed = true;
        if (rimDist < 66) {
          const poster = rimDist < 34;
          const beatBlocker = d.blockerY < H - 72;
          d.combo += 1;
          const comboBonus = Math.min(40, (d.combo - 1) * 15);
          const pts = (poster ? 85 : 55) + comboBonus + (beatBlocker ? 20 : 0);
          scoreRef.current += pts;
          setScore(scoreRef.current);
          d.rimFlex = 0.42;
          showFb(
            poster && beatBlocker
              ? `POSTERIZED! +${pts}`
              : poster
                ? `POSTER SLAM! +${pts}`
                : d.combo > 1
                  ? `STREAK x${d.combo}! +${pts}`
                  : `CLEAN DUNK! +${pts}`
          );
          if (poster) sound.playCrowdCheer('goal');
          else sound.playScore();
          haptics.win();
          particlesRef.current.confetti(274, d.rimY, 24);
        } else {
          d.combo = 0;
          showFb(d.px < 240 ? 'TOO EARLY!' : 'RIM CLANG!');
          sound.playRim();
          haptics.error();
        }
        d.phase = 'reset';
        d.wait = 0.65;
      }
    } else if (cfgMeta.kind === 'discgolf') {
      const d = discRef.current;
      if (d.active || d.throwsLeft <= 0) return;
      d.throwsLeft -= 1;
      const aimAngle = Math.sin(d.aimOsc) * 0.52;
      d.active = true;
      d.x = W / 2;
      d.y = H - 54;
      d.trail = [{ x: d.x, y: d.y }];
      d.vx = Math.sin(aimAngle) * 305;
      d.vy = -Math.cos(aimAngle) * 335;
      d.curve = d.curveBias * 210 - Math.sin(aimAngle) * 70;
      sound.playKick();
      haptics.tap();
    } else if (cfgMeta.kind === 'volleyball' || cfgMeta.kind === 'badminton') {
      const s = sideRef.current;
      const isBad = cfgMeta.kind === 'badminton';
      const jumpVel = isBad ? -325 : -360;
      let jumped = false;
      if (s.py >= H - 48) {
        s.pvy = jumpVel;
        s.pHands = 0.52;
        jumped = true;
      } else {
        s.pHands = 0.45;
      }
      if (s.pBackY >= H - 48) {
        s.pBackVy = jumpVel * 0.98;
        s.pBackHands = 0.52;
        jumped = true;
      } else {
        s.pBackHands = 0.45;
      }
      if (jumped) {
        sound.playMove();
        haptics.tap();
      }
      // Overhead spike/smash when ball/shuttle is near either stationary human teammate's raised reach
      const isLobbyGuestSide = isLobbyRef.current && lobbyRoleRef.current === 'guest';
      const frontHit = Math.hypot(s.bx - s.px, s.by - (s.py - 22)) < (isBad ? 46 : 44);
      const backHit = Math.hypot(s.bx - s.pBackX, s.by - (s.pBackY - 22)) < (isBad ? 46 : 44);
      if ((frontHit || backHit) && s.bx < W / 2 + 18) {
        s.smashAnim = 0.28;
        if (frontHit) s.pHands = 0.52;
        if (backHit) s.pBackHands = 0.52;
        if (!isLobbyGuestSide) {
          const targetAiX = frontHit ? 276 : 230;
          const distToTarget = Math.max(85, targetAiX - s.bx);
          if (!isBad) {
            s.bvy = frontHit ? -145 : -245;
            s.bvx = Math.min(245, Math.max(135, distToTarget * 1.15));
            showFb('SPIKE!');
          } else {
            s.bvy = frontHit ? -105 : -215;
            s.bvx = Math.min(270, Math.max(155, distToTarget * 1.35));
            showFb('SMASH!');
          }
        } else {
          showFb(isBad ? 'SMASH!' : 'SPIKE!');
        }
        scoreRef.current += 15;
        setScore(scoreRef.current);
        sound.playBreak();
        haptics.impact();
        particlesRef.current.burst(s.bx, s.by, cfgMeta.accent, 10, 95);
      }
      if (isLobbyRef.current) {
        reportLobbyLive(
          {
            x: Math.round(s.py),
            y: Math.round(s.pBackY),
            x2: isLobbyGuestSide ? (s.pHands > 0 ? 1 : 0) : pPointsRef.current,
            y2: isLobbyGuestSide ? (s.pBackHands > 0 ? 1 : 0) : aiPointsRef.current,
            bx: Math.round(s.bx),
            by: Math.round(s.by),
            s: (s.pHands > 0 ? 1 : 0) + (s.pBackHands > 0 ? 2 : 0),
            p: 0,
            t: scoreRef.current,
          },
          true
        );
      }
    } else if (cfgMeta.kind === 'pingpong') {
      const pg = pingRef.current;
      pg.topspinReady = 0.26;
      const isLobbyGuest = isLobbyRef.current && lobbyRoleRef.current === 'guest';
      if (pg.v > 0.72 && (isLobbyGuest || pg.vv > 0) && Math.abs(pg.u - pg.pu) < 0.34) {
        if (!isLobbyGuest) {
          const paddleVelU = (pg.pu - pg.prevPu) * 26;
          pg.vv = -Math.min(1.55, Math.abs(pg.vv) * 1.18 + 0.16);
          pg.vu = (pg.u - pg.pu) * 2.4 + paddleVelU * 0.24;
          pg.vz = 115;
          pg.spinU = paddleVelU * 0.45;
          pg.lastTouch = 'player';
        }
        scoreRef.current += 22;
        setScore(scoreRef.current);
        showFb('TOPSPIN!');
        sound.playHit();
        haptics.impact();
        particlesRef.current.burst(W / 2 + pg.u * 135, H - 62, '#38BDF8', 12, 105);
      }
      if (isLobbyRef.current) {
        reportLobbyLive(
          {
            x: Math.round(pg.pu * 200 + 500),
            y: 0,
            s: 1,
            bx: Math.round(pg.u * 200 + 500),
            by: Math.round(pg.v * 200 + 500),
            x2: pPointsRef.current,
            y2: aiPointsRef.current,
            p: 0,
            t: scoreRef.current,
          },
          true
        );
      }
    }
  }, [cfgMeta.accent, cfgMeta.kind, reportLobbyLive]);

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

    ctx.fillStyle = cfgMeta.bg;
    ctx.fillRect(0, 0, W, H);

    if (cfgMeta.kind === 'sprint') {
      const targetDist = getSprintTargetDist(diffRef.current.level);
      // Night Stadium Floodlights, Animated Crowd & Multi-Lane Tartan Track
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#030816');
      sky.addColorStop(1, '#0F172A');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      // Sweeping floodlight beams
      ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
      ctx.beginPath();
      ctx.moveTo(16, 0); ctx.lineTo(130, H); ctx.lineTo(42, H); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W - 16, 0); ctx.lineTo(W - 42, H); ctx.lineTo(W - 130, H); ctx.closePath(); ctx.fill();

      // Cheering bleacher lights
      for (let i = 0; i < 14; i++) {
        const sy = 32 + i * 25 + ((pDistRef.current * 14) % 25);
        if (sy > H - 16) continue;
        const bob = Math.sin(elapsedRef.current * 8 + i) * 1.5;
        ctx.fillStyle = i % 3 === 0 ? '#38BDF8' : i % 3 === 1 ? '#FACC15' : '#FB7185';
        ctx.beginPath();
        ctx.arc(20 + bob, sy, 3.6, 0, Math.PI * 2);
        ctx.arc(W - 20 - bob, sy, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Tartan Track Surface
      const trackG = ctx.createLinearGradient(0, 24, 0, H - 24);
      trackG.addColorStop(0, '#991B1B');
      trackG.addColorStop(1, '#7F1D1D');
      ctx.fillStyle = trackG;
      ctx.fillRect(40, 24, W - 80, H - 48);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(40, 24, W - 80, H - 48);
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(W / 2, 24);
      ctx.lineTo(W / 2, H - 24);
      ctx.stroke();
      ctx.setLineDash([]);

      // Scrolling distance markers & lane numbers
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      const off = (pDistRef.current * 14) % 44;
      for (let y = 40 + off; y < H - 30; y += 44) {
        ctx.beginPath();
        ctx.moveTo(44, y);
        ctx.lineTo(W - 44, y);
        ctx.stroke();
      }

      // Checkered Finish Tape
      for (let fx = 42; fx < W - 46; fx += 12) {
        ctx.fillStyle = ((fx / 12) | 0) % 2 === 0 ? '#FFFFFF' : '#0F172A';
        ctx.fillRect(fx, 44, 12, 7);
      }

      const playerY = H - 56 - Math.min(1, pDistRef.current / targetDist) * (H - 110);
      const aiY = H - 56 - Math.min(1, aiDistRef.current / targetDist) * (H - 110);
      const amRedSprint = isLobbyRef.current && lobbyRoleRef.current === 'guest';
      const myLaneColor = amRedSprint ? '#F43F5E' : '#38BDF8';
      const oppLaneColor = amRedSprint ? '#38BDF8' : '#F43F5E';

      const drawSprinter = (sx: number, sy: number, dist: number, jersey: string, label: string, speedRatio: number) => {
        ctx.save();
        ctx.translate(sx, sy);
        // Track shadow
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(0, 6, 12, 6, 0, 0, Math.PI * 2);
        ctx.fill();
        if (speedRatio > 0.35) {
          ctx.strokeStyle = jersey + '88';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-4, 12); ctx.lineTo(-4, 14 + speedRatio * 20);
          ctx.moveTo(4, 12); ctx.lineTo(4, 14 + speedRatio * 20);
          ctx.stroke();
        }
        const stride = Math.sin(dist * 1.45) * 8;
        // Striding legs & cleats
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-4, 2); ctx.lineTo(-5, 6 + stride);
        ctx.moveTo(4, 2); ctx.lineTo(5, 6 - stride);
        ctx.stroke();
        // Pumping arms
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(-9, -2); ctx.lineTo(-12, -3 - stride * 0.8);
        ctx.moveTo(9, -2); ctx.lineTo(12, -3 + stride * 0.8);
        ctx.stroke();
        // Torso & racing bib
        ctx.fillStyle = jersey;
        ctx.beginPath();
        ctx.roundRect(-9, -7, 18, 12, 5);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Head
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(0, -6, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 8.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, 0, -17);
        ctx.restore();
      };

      const isTired = sprintTiredTimerRef.current > 0;
      const stamRatio = Math.max(0, Math.min(1, sprintStaminaRef.current / 100));

      drawSprinter(
        W * 0.68,
        aiY,
        aiDistRef.current,
        oppLaneColor,
        isLobbyRef.current ? (amRedSprint ? 'HOST' : 'RIVAL') : 'AI',
        0.55
      );
      drawSprinter(
        W * 0.32,
        playerY,
        pDistRef.current,
        isTired ? '#F59E0B' : myLaneColor,
        isTired ? 'TIRED!' : 'YOU',
        isTired ? 0.1 : Math.min(1, pVelRef.current / 24)
      );

      // Sweat droplets when fatigued or low stamina
      if (isTired || stamRatio < 0.32) {
        ctx.fillStyle = '#93C5FD';
        for (let d = 0; d < 3; d++) {
          const ang = elapsedRef.current * 8 + d * 2.1;
          ctx.beginPath();
          ctx.arc(W * 0.32 + Math.cos(ang) * 14, playerY - 10 + Math.sin(ang) * 7, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Dual Cadence + Stamina Bars along bottom track shoulder
      const cadPct = Math.min(1, sprintCadenceRef.current / 100);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(42, H - 22, 114, 14);
      ctx.fillStyle = cadPct > 0.78 ? '#FACC15' : '#38BDF8';
      ctx.fillRect(44, H - 15, 110 * cadPct, 5);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('TURBO', 45, H - 17);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.fillRect(W - 156, H - 22, 114, 14);
      ctx.fillStyle = isTired ? '#EF4444' : stamRatio < 0.38 ? '#F59E0B' : '#22C55E';
      ctx.fillRect(W - 154, H - 15, 110 * stamRatio, 5);
      ctx.fillStyle = isTired ? '#FCA5A5' : '#CBD5E1';
      ctx.textAlign = 'right';
      ctx.fillText(isTired ? 'TIRED!' : 'STAMINA', W - 45, H - 17);

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '700 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.min(targetDist, Math.round(pDistRef.current))}m / ${targetDist}m`, W / 2, 18);
    } else if (cfgMeta.kind === 'baseball') {
      // Night sky + Stadium floodlight beams
      const skyGrad = ctx.createLinearGradient(0, 0, 0, 120);
      skyGrad.addColorStop(0, '#04120B');
      skyGrad.addColorStop(1, '#072215');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, 125);

      ctx.save();
      ctx.fillStyle = 'rgba(254, 249, 195, 0.08)';
      ctx.beginPath();
      ctx.moveTo(16, 12);
      ctx.lineTo(185, 290);
      ctx.lineTo(40, 290);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W - 16, 12);
      ctx.lineTo(W - 40, 290);
      ctx.lineTo(W - 185, 290);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Animated cheering crowd along outfield bleachers
      for (let i = 0; i < 24; i++) {
        const cx = 20 + i * 13;
        const wave = Math.sin(elapsedRef.current * 7 + i * 0.8) * (hrHitRef.current.cleared ? 3.5 : 1.2);
        const cy = 54 + Math.pow((cx - W / 2) / 150, 2) * 26 + wave;
        ctx.fillStyle = i % 3 === 0 ? '#38BDF8' : i % 3 === 1 ? '#FACC15' : '#F43F5E';
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Diamond infield
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.arc(W / 2, H + 30, 125, Math.PI * 1.15, Math.PI * 1.85);
      ctx.fill();

      // Foul chalk lines
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 2, H - 30);
      ctx.lineTo(14, 92);
      ctx.moveTo(W / 2, H - 30);
      ctx.lineTo(W - 14, 92);
      ctx.stroke();

      // Outfield fence + distance markers
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(W / 2, H - 40, 275, Math.PI * 1.24, Math.PI * 1.76);
      ctx.stroke();
      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('400 FT', W / 2, 74);

      // Pitcher's mound + animated pitcher windup
      const p = pitchRef.current;
      ctx.fillStyle = '#92400E';
      ctx.beginPath();
      ctx.ellipse(W / 2, 122, 24, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      const armAng = p.wait > 0 ? -Math.PI * 0.75 + Math.sin(elapsedRef.current * 8) * 0.25 : p.z < 0.2 ? -0.2 + p.z * 8 : 0.6;
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(W / 2 + 5, 108);
      ctx.lineTo(W / 2 + 5 + Math.cos(armAng) * 14, 108 + Math.sin(armAng) * 14);
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(W / 2, 108, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Home plate & pulsing strike sweet zone ring
      const sweetPulse = p.active && Math.abs(p.z - 1) < 0.145;
      ctx.strokeStyle = sweetPulse ? '#FACC15' : '#10B981';
      ctx.lineWidth = sweetPulse ? 3.5 : 2.5;
      ctx.beginPath();
      ctx.arc(W / 2, H - 64, sweetPulse ? 20 : 18, 0, Math.PI * 2);
      ctx.stroke();

      if (impactRingRef.current > 0) {
        const prog = 1 - impactRingRef.current / 0.36;
        ctx.strokeStyle = `rgba(250, 204, 21, ${1 - prog})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(W / 2, H - 64, 18 + prog * 48, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(W / 2 - 12, H - 42);
      ctx.lineTo(W / 2 + 12, H - 42);
      ctx.lineTo(W / 2 + 12, H - 34);
      ctx.lineTo(W / 2, H - 26);
      ctx.lineTo(W / 2 - 12, H - 34);
      ctx.closePath();
      ctx.fill();

      // Batter & Animated Swing Arc
      const swingProg = batSwingRef.current > 0 ? 1 - batSwingRef.current / 0.34 : 0;
      const batAngle = batSwingRef.current > 0 ? 0.55 - swingProg * 2.25 : 0.48 + Math.sin(elapsedRef.current * 4) * 0.06;
      if (batSwingRef.current > 0) {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(W / 2 - 20, H - 58, 30, -1.6, 0.45);
        ctx.stroke();
      }
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(W / 2 - 28, H - 56, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.save();
      ctx.translate(W / 2 - 20, H - 58);
      ctx.rotate(batAngle);
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.roundRect(0, -3.5, 36, 7, 3);
      ctx.fill();
      ctx.restore();

      // Incoming pitch zooming smoothly with trail & ground shadow
      if (p.active) {
        const y = 112 + p.z * (H - 64 - 112);
        const r = 4 + p.z * 7.8;
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(W / 2, Math.max(112, y - 24));
        ctx.lineTo(W / 2, y);
        ctx.stroke();

        ctx.fillStyle = 'rgba(0,0,0,0.32)';
        ctx.beginPath();
        ctx.ellipse(W / 2, y + 10, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(W / 2, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#EF4444';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
      // 3D Parabolic Fly-ball + Ground Shadow
      if (hrHitRef.current.active) {
        const hr = hrHitRef.current;
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(hr.x, hr.y, 7, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const ballR = Math.min(13, 6 + hr.z * 0.045);
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.arc(hr.x, hr.y - hr.z * 0.42, ballR, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.fillStyle = '#E2E8F0';
      ctx.font = '700 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`Pitches Left: ${ballsLeftRef.current}`, W / 2, 22);
    } else if (cfgMeta.kind === 'dunk') {
      const d = dunkRef.current;
      // Indoor Arena Spotlights + Upper Stands Crowd
      const arenaBg = ctx.createLinearGradient(0, 0, 0, H - 44);
      arenaBg.addColorStop(0, '#0B0F1E');
      arenaBg.addColorStop(0.55, '#171C30');
      arenaBg.addColorStop(1, '#231612');
      ctx.fillStyle = arenaBg;
      ctx.fillRect(0, 0, W, H - 44);

      // Arena Spotlights
      ctx.fillStyle = 'rgba(253, 224, 71, 0.06)';
      ctx.beginPath();
      ctx.moveTo(45, 0); ctx.lineTo(240, H - 44); ctx.lineTo(120, H - 44); ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(W - 45, 0); ctx.lineTo(W - 100, H - 44); ctx.lineTo(W - 210, H - 44); ctx.closePath(); ctx.fill();

      // Cheering Crowd Gallery
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(0, 42, W, 44);
      for (let i = 0; i < 20; i++) {
        const cx = 12 + i * 17;
        const bounce = d.rimFlex > 0 ? Math.abs(Math.sin(elapsedRef.current * 18 + i)) * 5 : Math.sin(elapsedRef.current * 4 + i) * 1.2;
        ctx.fillStyle = i % 3 === 0 ? '#F97316' : i % 3 === 1 ? '#38BDF8' : '#FACC15';
        ctx.beginPath();
        ctx.arc(cx, 66 - bounce, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Polished Hardwood Floor + Key Markings
      const courtGrad = ctx.createLinearGradient(0, H - 44, 0, H);
      courtGrad.addColorStop(0, '#B45309');
      courtGrad.addColorStop(1, '#78350F');
      ctx.fillStyle = courtGrad;
      ctx.fillRect(0, H - 44, W, 44);
      ctx.fillStyle = 'rgba(220, 38, 38, 0.28)';
      ctx.fillRect(190, H - 44, 150, 44);
      ctx.strokeStyle = '#FBBF24';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, H - 44); ctx.lineTo(W, H - 44); ctx.stroke();

      // Takeoff Zone Glow Pad
      const inPad = d.phase === 'run' && d.px >= 122 && d.px <= 262;
      ctx.fillStyle = inPad ? 'rgba(56, 189, 248, 0.45)' : 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(122, H - 44, 140, 9);
      ctx.fillStyle = inPad ? '#E0F2FE' : '#7DD3FC';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('TAKEOFF ZONE', 192, H - 20);

      // Fixed Pro Hoop Stanchion, Glass Backboard & Breakaway Rim on Right
      const flexY = d.rimFlex > 0 ? Math.sin(elapsedRef.current * 40) * 5 * d.rimFlex : 0;
      const rY = d.rimY + flexY;
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(306, rY - 22, 12, H - 44 - (rY - 22));
      ctx.fillStyle = '#F97316';
      ctx.fillRect(302, H - 110, 20, 66); // Pad
      // Support arm
      ctx.fillStyle = '#475569';
      ctx.fillRect(296, rY - 12, 14, 7);
      // Glass Backboard
      ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.fillRect(292, rY - 52, 6, 60);
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2;
      ctx.strokeRect(292, rY - 52, 6, 60);
      // Rim
      ctx.strokeStyle = '#F97316';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(258, rY);
      ctx.lineTo(292, rY);
      ctx.stroke();
      // White Net
      ctx.strokeStyle = 'rgba(255,255,255,0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(260, rY + 2);
      ctx.lineTo(266, rY + 24);
      ctx.lineTo(284, rY + 24);
      ctx.lineTo(290, rY + 2);
      ctx.moveTo(269, rY + 2);
      ctx.lineTo(275, rY + 24);
      ctx.moveTo(281, rY + 2);
      ctx.lineTo(275, rY + 24);
      ctx.stroke();

      // Target Slam Ring over Rim when Player is Airborne
      if (d.phase === 'air' && !d.slammed) {
        const rimDist = Math.hypot(d.px - 274, d.py - d.rimY);
        const ready = rimDist < 66;
        ctx.strokeStyle = ready ? '#FACC15' : 'rgba(56, 189, 248, 0.7)';
        ctx.lineWidth = ready ? 3 : 2;
        ctx.beginPath();
        ctx.arc(274, rY, Math.max(16, Math.min(48, rimDist * 0.65)), 0, Math.PI * 2);
        ctx.stroke();
      }

      // Active Red Defender Blocker in Paint
      const blockerAir = d.blockerY < H - 61;
      const blockerShadowW = Math.max(7, 15 - (H - 58 - d.blockerY) * 0.08);
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(d.blockerX, H - 42, blockerShadowW, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Defender legs
      const legStride = d.phase === 'run' && !blockerAir ? Math.sin(elapsedRef.current * 14) * 5 : 0;
      ctx.strokeStyle = '#FDA4AF';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(d.blockerX - 5, d.blockerY + 12);
      ctx.lineTo(d.blockerX - 6 - legStride, d.blockerY + (blockerAir ? 20 : 15));
      ctx.moveTo(d.blockerX + 5, d.blockerY + 12);
      ctx.lineTo(d.blockerX + 6 + legStride, d.blockerY + (blockerAir ? 20 : 15));
      ctx.stroke();

      // Defender outstretched blocking arms
      if (blockerAir || d.blockerArmsUp) {
        ctx.strokeStyle = '#FDA4AF';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(d.blockerX - 7, d.blockerY - 12);
        ctx.lineTo(d.blockerX - 11, d.blockerY - 30);
        ctx.moveTo(d.blockerX + 7, d.blockerY - 12);
        ctx.lineTo(d.blockerX + 9, d.blockerY - 32);
        ctx.stroke();
        ctx.fillStyle = '#FECDD3';
        ctx.beginPath();
        ctx.arc(d.blockerX - 11, d.blockerY - 31, 4, 0, Math.PI * 2);
        ctx.arc(d.blockerX + 9, d.blockerY - 33, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Defender jersey & head
      ctx.fillStyle = '#E11D48';
      ctx.beginPath();
      ctx.roundRect(d.blockerX - 11, d.blockerY - 15, 22, 28, 7);
      ctx.fill();
      ctx.strokeStyle = '#FDA4AF';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#FFE4E6';
      ctx.beginPath();
      ctx.arc(d.blockerX, d.blockerY - 21, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(d.blockerX - 7, d.blockerY - 25, 14, 3);
      if (blockerAir) {
        ctx.fillStyle = '#FACC15';
        ctx.font = '900 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', d.blockerX, d.blockerY - 38);
      }

      // Player Dunker & Dribbled Basketball
      const dribbleY = d.phase === 'run' ? Math.abs(Math.sin(elapsedRef.current * 9)) * 16 : 0;
      ctx.save();
      ctx.translate(d.px, d.py);
      ctx.rotate(d.spin);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#F97316';
      ctx.beginPath();
      ctx.arc(13, d.phase === 'run' ? dribbleY - 2 : -10, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7C2D12';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#FDE68A';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        d.phase === 'run'
          ? inPad
            ? 'JUMP NOW! (Z)'
            : 'DRIBBLE TO TAKEOFF ZONE...'
          : 'TAP SLAM OVER RIM! (Z)',
        W / 2,
        26
      );
    } else if (cfgMeta.kind === 'discgolf') {
      const d = discRef.current;
      // Woodland Fairway + Wind Streamers + Detailed Chain Basket + Curved Predicted Trajectory
      const parkSky = ctx.createLinearGradient(0, 0, 0, 90);
      parkSky.addColorStop(0, '#042F2E');
      parkSky.addColorStop(1, '#065F46');
      ctx.fillStyle = parkSky;
      ctx.fillRect(0, 0, W, 90);
      ctx.fillStyle = '#064E3B';
      ctx.fillRect(24, 18, W - 48, H - 36);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
      for (let y = 44; y < H - 30; y += 44) {
        ctx.fillRect(24, y, W - 48, 20);
      }
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.4)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 18, W - 48, H - 36);

      // Animated wind leaves/streamers
      ctx.strokeStyle = 'rgba(167, 243, 208, 0.25)';
      ctx.lineWidth = 1.4;
      for (let wi = 0; wi < 6; wi++) {
        const wy = 95 + wi * 42;
        const wx = ((elapsedRef.current * (d.wind * 75 + (d.wind >= 0 ? 20 : -20)) + wi * 67) % (W - 60) + (W - 60)) % (W - 60) + 30;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + (d.wind >= 0 ? 18 : -18), wy + 2);
        ctx.stroke();
      }

      // Lush Layered Pine Trees
      for (const tr of d.trees) {
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(tr.x + 3, tr.y + 5, tr.r + 3, tr.r, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#065F46';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r + 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(tr.x - 2, tr.y - 2, tr.r - 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6EE7B7';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Disc Golf Chain Basket + Target Flag
      ctx.fillStyle = 'rgba(250, 204, 21, 0.14)';
      ctx.beginPath();
      ctx.arc(d.basketX, 56, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(d.basketX - 2, 42, 4, 34);
      // Hanging silver chains
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.2;
      for (let ch = -12; ch <= 12; ch += 4) {
        ctx.beginPath();
        ctx.moveTo(d.basketX + ch, 40);
        ctx.lineTo(d.basketX + ch * 0.45, 56);
        ctx.stroke();
      }
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.6;
      ctx.strokeRect(d.basketX - 16, 40, 32, 4);
      ctx.strokeRect(d.basketX - 15, 54, 30, 8);

      // Predicted Curved Flight Path Preview (reflects aim, wind & curveBias!)
      if (!d.active) {
        const ang = Math.sin(d.aimOsc) * 0.52;
        const simCurve = d.curveBias * 210 - Math.sin(ang) * 70 + d.wind * 95;
        let px = W / 2;
        let py = H - 54;
        let pvx = Math.sin(ang) * 305;
        let pvy = -Math.cos(ang) * 335;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.moveTo(px, py);
        for (let step = 0; step < 26; step++) {
          const sdt = 0.036;
          pvx += simCurve * sdt;
          px += pvx * sdt;
          py += pvy * sdt;
          ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (d.trail.length > 1) {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        d.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }

      // Spinning Flying Disc
      const dx = d.active ? d.x : W / 2;
      const dy = d.active ? d.y : H - 54;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(d.spinAngle);
      ctx.fillStyle = '#0EA5E9';
      ctx.beginPath();
      ctx.ellipse(0, 0, 12.5, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#BAE6FD';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Wind + Curve + Throws HUD
      ctx.fillStyle = '#E2E8F0';
      ctx.font = 'bold 10.5px monospace';
      ctx.textAlign = 'center';
      const wDir = d.wind >= 0 ? `WIND→${(Math.abs(d.wind) * 10).toFixed(0)}` : `WIND←${(Math.abs(d.wind) * 10).toFixed(0)}`;
      const cLbl = d.curveBias === 0 ? 'STRAIGHT' : d.curveBias < 0 ? `HYZER ${Math.abs(Math.round(d.curveBias * 100))}%` : `ANHYZER ${Math.round(d.curveBias * 100)}%`;
      ctx.fillText(`${wDir} | ${cLbl} | DISCS:${d.throwsLeft}`, W / 2, 24);
    } else if (cfgMeta.kind === 'volleyball' || cfgMeta.kind === 'badminton') {
      const s = sideRef.current;
      // Rich Sunset Beach vs Indoor Arena Backdrop
      if (cfgMeta.kind === 'volleyball') {
        const beachSky = ctx.createLinearGradient(0, 0, 0, H - 32);
        beachSky.addColorStop(0, '#1E1B4B');
        beachSky.addColorStop(0.55, '#9A3412');
        beachSky.addColorStop(0.82, '#F59E0B');
        beachSky.addColorStop(1, '#0284C7');
        ctx.fillStyle = beachSky;
        ctx.fillRect(0, 0, W, H - 32);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.4)';
        ctx.beginPath();
        ctx.arc(W * 0.72, 132, 34, 0, Math.PI * 2);
        ctx.fill();
        // Shimmering ocean band & waves
        ctx.fillStyle = '#0369A1';
        ctx.fillRect(0, H - 78, W, 46);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
        ctx.lineWidth = 1.6;
        for (let wx = 0; wx < W; wx += 42) {
          const offset = Math.sin(elapsedRef.current * 2.5 + wx * 0.08) * 3;
          ctx.beginPath();
          ctx.moveTo(wx, H - 64 + offset);
          ctx.quadraticCurveTo(wx + 21, H - 68 + offset, wx + 42, H - 64 + offset);
          ctx.stroke();
        }
        ctx.fillStyle = '#D97706';
        ctx.fillRect(0, H - 32, W, 32);
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(16, H - 32);
        ctx.lineTo(W - 16, H - 32);
        ctx.stroke();
      } else {
        const badBg = ctx.createLinearGradient(0, 0, 0, H - 32);
        badBg.addColorStop(0, '#04120E');
        badBg.addColorStop(1, '#064E3B');
        ctx.fillStyle = badBg;
        ctx.fillRect(0, 0, W, H - 32);
        ctx.fillStyle = 'rgba(52, 211, 153, 0.08)';
        ctx.beginPath();
        ctx.moveTo(60, 0); ctx.lineTo(155, H - 32); ctx.lineTo(25, H - 32); ctx.closePath(); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(W - 60, 0); ctx.lineTo(W - 25, H - 32); ctx.lineTo(W - 155, H - 32); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#065F46';
        ctx.fillRect(0, H - 32, W, 32);
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(16, H - 32); ctx.lineTo(W - 16, H - 32); ctx.stroke();
      }

      // Center tall net with diamond mesh cross-threads
      const netTop = cfgMeta.kind === 'volleyball' ? H - 130 : H - 115;
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(W / 2 - 3, netTop, 6, H - 32 - netTop);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1;
      for (let ny = netTop + 10; ny < H - 34; ny += 10) {
        ctx.beginPath();
        ctx.moveTo(W / 2 - 4, ny);
        ctx.lineTo(W / 2 + 4, ny);
        ctx.stroke();
      }
      ctx.fillStyle = '#FACC15';
      ctx.fillRect(W / 2 - 5, netTop, 10, 6);

      // Stationary jump-spot court markers so players clearly see fixed vertical lanes
      const amRedSide = isLobbyRef.current && lobbyRoleRef.current === 'guest';
      for (const markerX of [s.pBackX, s.px, s.aix, s.aiBackX]) {
        const isLeft = markerX < W / 2;
        const isBlueMarker = isLeft ? !amRedSide : amRedSide;
        ctx.fillStyle = isBlueMarker ? 'rgba(56, 189, 248, 0.22)' : 'rgba(244, 63, 94, 0.22)';
        ctx.beginPath();
        ctx.ellipse(markerX, H - 30, 18, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2-Human Figure Teams (strictly vertical jump & raise hands — volleyball = bare hands, badminton = racket)
      const isBadminton = cfgMeta.kind === 'badminton';
      const drawHumanFigure = (
        hx: number,
        hy: number,
        jerseyColor: string,
        trimColor: string,
        num: string,
        handsUpRatio: number,
        isAirborne: boolean,
        facingRight: boolean
      ) => {
        ctx.save();
        // Court floor shadow
        ctx.fillStyle = 'rgba(0,0,0,0.28)';
        ctx.beginPath();
        ctx.ellipse(hx, H - 31, isAirborne ? 10 : 14, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        const legBend = isAirborne ? 4 : 0;
        // Legs
        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(hx - 4, hy + 4);
        ctx.lineTo(hx - 5 - legBend * 0.4, hy + 15 - legBend);
        ctx.moveTo(hx + 4, hy + 4);
        ctx.lineTo(hx + 5 + legBend * 0.4, hy + 15 - legBend);
        ctx.stroke();

        // Shorts
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.roundRect(hx - 7, hy + 1, 14, 6, 2);
        ctx.fill();

        // Raised / Ready Arms (purely raise hands upward)
        const armAngle = handsUpRatio * 1.15;
        const leftHandX = hx - 9 - Math.cos(armAngle) * 5;
        const leftHandY = hy - 12 - handsUpRatio * 17;
        const rightHandX = hx + 9 + Math.cos(armAngle) * 5;
        const rightHandY = hy - 12 - handsUpRatio * 17;

        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(hx - 6, hy - 11);
        ctx.lineTo(leftHandX, leftHandY);
        ctx.moveTo(hx + 6, hy - 11);
        ctx.lineTo(rightHandX, rightHandY);
        ctx.stroke();

        // Hands (Volleyball holds nothing; Badminton holds a racket in net-facing hand)
        ctx.fillStyle = handsUpRatio > 0.2 ? '#FFFFFF' : '#FDE68A';
        ctx.beginPath();
        ctx.arc(leftHandX, leftHandY, 3, 0, Math.PI * 2);
        ctx.arc(rightHandX, rightHandY, 3, 0, Math.PI * 2);
        ctx.fill();

        if (isBadminton) {
          const rHandX = facingRight ? rightHandX : leftHandX;
          const rHandY = facingRight ? rightHandY : leftHandY;
          const dirSign = facingRight ? 1 : -1;
          const swingRot = facingRight
            ? -Math.PI * 0.36 - handsUpRatio * 0.42
            : Math.PI + Math.PI * 0.36 + handsUpRatio * 0.42;
          ctx.save();
          ctx.translate(rHandX, rHandY);
          ctx.rotate(swingRot);
          // Handle grip
          ctx.strokeStyle = jerseyColor;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(6, 0);
          ctx.stroke();
          // Shaft
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(6, 0);
          ctx.lineTo(17, 0);
          ctx.stroke();
          // Racket stringed oval head
          ctx.strokeStyle = dirSign > 0 ? '#34D399' : '#FB7185';
          ctx.lineWidth = 2;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
          ctx.beginPath();
          ctx.ellipse(24, 0, 7.5, 5.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Subtle mesh cross-strings
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.moveTo(19, -3.5);
          ctx.lineTo(19, 3.5);
          ctx.moveTo(24, -4.8);
          ctx.lineTo(24, 4.8);
          ctx.moveTo(29, -3.5);
          ctx.lineTo(29, 3.5);
          ctx.moveTo(17.5, 0);
          ctx.lineTo(30.5, 0);
          ctx.stroke();
          ctx.restore();
        }

        // Jersey Torso
        ctx.fillStyle = jerseyColor;
        ctx.beginPath();
        ctx.roundRect(hx - 8, hy - 14, 16, 17, 5);
        ctx.fill();
        ctx.strokeStyle = trimColor;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Jersey Number
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 9px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(num, hx, hy - 5.5);

        // Head
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(hx, hy - 21, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = jerseyColor;
        ctx.fillRect(hx - 6, hy - 25, 12, 2.5);
        ctx.restore();
      };

      const pFrontUp = s.pHands > 0 || s.py < H - 52 ? 1 : 0.25;
      const pBackUp = s.pBackHands > 0 || s.pBackY < H - 52 ? 1 : 0.25;
      const aiFrontUp = s.aiHands > 0 || s.aiy < H - 52 ? 1 : 0.25;
      const aiBackUp = s.aiBackHands > 0 || s.aiBackY < H - 52 ? 1 : 0.25;

      const leftMain = amRedSide ? '#E11D48' : '#2563EB';
      const leftBack = amRedSide ? '#BE123C' : '#0284C7';
      const leftTrim = amRedSide ? '#FECDD3' : '#BAE6FD';
      const rightMain = amRedSide ? '#2563EB' : '#E11D48';
      const rightBack = amRedSide ? '#0284C7' : '#BE123C';
      const rightTrim = amRedSide ? '#BAE6FD' : '#FECDD3';

      // Local Team (Left Court: #1 Front + #2 Back, facing net right)
      drawHumanFigure(s.pBackX, s.pBackY, leftBack, leftTrim, '2', pBackUp, s.pBackY < H - 50, true);
      drawHumanFigure(s.px, s.py, leftMain, '#FFFFFF', '1', pFrontUp, s.py < H - 50, true);

      // Rival Team (Right Court: #3 Front + #4 Back, facing net left)
      drawHumanFigure(s.aix, s.aiy, rightMain, '#FFFFFF', '3', aiFrontUp, s.aiy < H - 50, false);
      drawHumanFigure(s.aiBackX, s.aiBackY, rightBack, rightTrim, '4', aiBackUp, s.aiBackY < H - 50, false);

      // Ball / Shuttlecock Streak Trail + Detailed Ball
      if (s.trail.length > 1) {
        for (let ti = 0; ti < s.trail.length; ti++) {
          const pt = s.trail[ti];
          const a = ((ti + 1) / s.trail.length) * (s.smashAnim > 0 ? 0.55 : 0.25);
          ctx.fillStyle = cfgMeta.kind === 'badminton' ? `rgba(52, 211, 153, ${a})` : `rgba(251, 146, 60, ${a})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 4 * ((ti + 1) / s.trail.length), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.save();
      ctx.translate(s.bx, s.by);
      if (cfgMeta.kind === 'badminton') {
        ctx.rotate(Math.atan2(s.bvy, s.bvx));
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-12, -8);
        ctx.lineTo(-10, 0);
        ctx.lineTo(-12, 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(6, 0, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.rotate(elapsedRef.current * 4);
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = '#B45309';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-10, -2); ctx.quadraticCurveTo(0, -6, 10, -2);
        ctx.moveTo(-10, 2); ctx.quadraticCurveTo(0, 6, 10, 2);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // 3D-Perspective Table Tennis Match!
      const pg = pingRef.current;
      const project = (u: number, v: number, z: number) => {
        const persp = 0.56 + 0.44 * v;
        return {
          x: W / 2 + u * (142 * persp),
          y: 88 + v * (H - 150) - z * (0.45 + 0.55 * v),
          s: persp,
        };
      };

      // Arena Spotlight
      const spot = ctx.createRadialGradient(W / 2, H * 0.48, 25, W / 2, H * 0.48, 195);
      spot.addColorStop(0, 'rgba(30, 64, 175, 0.35)');
      spot.addColorStop(1, 'rgba(7, 20, 38, 0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, W, H);

      // Table legs / apron shadow
      const tl = project(-1, 0, 0);
      const tr = project(1, 0, 0);
      const bl = project(-1, 1, 0);
      const br = project(1, 1, 0);

      // 3D Table Surface
      const tblG = ctx.createLinearGradient(0, tl.y, 0, bl.y);
      tblG.addColorStop(0, '#1E3A8A');
      tblG.addColorStop(1, '#1D4ED8');
      ctx.fillStyle = tblG;
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.fill();

      // Wood apron edge
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(bl.x, bl.y, br.x - bl.x, 12);

      // White Table Boundary + Center Line
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(tl.x, tl.y);
      ctx.lineTo(tr.x, tr.y);
      ctx.lineTo(br.x, br.y);
      ctx.lineTo(bl.x, bl.y);
      ctx.closePath();
      ctx.stroke();

      const tc = project(0, 0, 0);
      const bc = project(0, 1, 0);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(tc.x, tc.y);
      ctx.lineTo(bc.x, bc.y);
      ctx.stroke();

      // Standing 3D Net at v = 0.5
      const nlBase = project(-1.04, 0.5, 0);
      const nrBase = project(1.04, 0.5, 0);
      const nlTop = project(-1.04, 0.5, 16);
      const nrTop = project(1.04, 0.5, 16);
      ctx.fillStyle = 'rgba(148, 163, 184, 0.32)';
      ctx.beginPath();
      ctx.moveTo(nlBase.x, nlBase.y);
      ctx.lineTo(nrBase.x, nrBase.y);
      ctx.lineTo(nrTop.x, nrTop.y);
      ctx.lineTo(nlTop.x, nlTop.y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(nlTop.x, nlTop.y);
      ctx.lineTo(nrTop.x, nrTop.y);
      ctx.stroke();

      // Table bounce ripple ring
      if (pg.bounceMark.age > 0) {
        const bm = project(pg.bounceMark.u, pg.bounceMark.v, 0);
        const radius = (1 - pg.bounceMark.age) * 18 * bm.s;
        ctx.strokeStyle = `rgba(250, 204, 21, ${pg.bounceMark.age * 0.8})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(bm.x, bm.y, Math.max(2, radius), Math.max(1, radius * 0.45), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      const amRedPing = isLobbyRef.current && lobbyRoleRef.current === 'guest';
      const oppBladeColor = amRedPing ? '#2563EB' : '#E11D48';
      const oppRimColor = amRedPing ? '#7DD3FC' : '#FDA4AF';
      const myBladeColor = amRedPing
        ? pg.topspinReady > 0
          ? '#F43F5E'
          : '#E11D48'
        : pg.topspinReady > 0
          ? '#38BDF8'
          : '#0EA5E9';

      // Far Rival Ping-Pong Paddle
      const aiP = project(pg.aiu, -0.02, 10);
      ctx.save();
      ctx.translate(aiP.x, aiP.y);
      ctx.fillStyle = oppBladeColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 21, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = oppRimColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // Ball Shadow on Table Surface + 3D Ping-Pong Ball
      const bGround = project(pg.u, pg.v, 0);
      const bPos = project(pg.u, pg.v, Math.max(0, pg.z));
      if (pg.v >= -0.05 && pg.v <= 1.08 && Math.abs(pg.u) <= 1.12) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
        const shScale = Math.max(0.35, 1 - pg.z / 135);
        ctx.beginPath();
        ctx.ellipse(bGround.x, bGround.y, 7 * bGround.s * shScale, 3.5 * bGround.s * shScale, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = Math.abs(pg.vv) > 1.25 ? '#FACC15' : '#FB923C';
      ctx.beginPath();
      ctx.arc(bPos.x, bPos.y, 7.2 * bPos.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Player Angled Wooden-Handle Rubber Racket
      const pPos = project(pg.pu, 1.03, 14);
      const tilt = Math.max(-0.45, Math.min(0.45, (pg.pu - pg.prevPu) * 6));
      ctx.save();
      ctx.translate(pPos.x, pPos.y);
      ctx.rotate(tilt);
      // Handle
      ctx.fillStyle = '#B45309';
      ctx.beginPath();
      ctx.roundRect(-5, 13, 10, 22, 4);
      ctx.fill();
      // Rubber blade
      ctx.fillStyle = myBladeColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, 28, 19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }

    if (feedbackRef.current) {
      ctx.fillStyle = '#FACC15';
      ctx.font = '800 17px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(feedbackRef.current, W / 2, 140);
    }

    particlesRef.current.draw(ctx);
  }, [cfgMeta.bg, cfgMeta.kind]);

  const handleJumpPlayer = useCallback(
    (which: 'front' | 'back' | 'both') => {
      if (stateRef.current !== 'PLAYING') return;
      if (cfgMeta.kind !== 'volleyball' && cfgMeta.kind !== 'badminton') return;
      if (which === 'both') {
        handleActionPrimary();
        return;
      }
      const s = sideRef.current;
      const isBad = cfgMeta.kind === 'badminton';
      const jumpVel = isBad ? -325 : -360;
      const isLobbyGuestSide = isLobbyRef.current && lobbyRoleRef.current === 'guest';
      if (which === 'back') {
        if (s.pBackY >= H - 48) {
          s.pBackVy = jumpVel * 0.98;
          sound.playMove();
          haptics.tap();
        }
        s.pBackHands = 0.52;
        if (Math.hypot(s.bx - s.pBackX, s.by - (s.pBackY - 22)) < (isBad ? 46 : 44) && s.bx < W / 2 + 18) {
          s.smashAnim = 0.28;
          if (!isLobbyGuestSide) {
            s.bvy = isBad ? -215 : -245;
            s.bvx = isBad ? 195 : 185;
          }
          showFb(isBad ? 'CLEAR!' : 'SPIKE!');
          scoreRef.current += 15;
          setScore(scoreRef.current);
          sound.playBreak();
          haptics.impact();
          particlesRef.current.burst(s.bx, s.by, cfgMeta.accent, 10, 95);
        }
      } else {
        if (s.py >= H - 48) {
          s.pvy = jumpVel;
          sound.playMove();
          haptics.tap();
        }
        s.pHands = 0.52;
        if (Math.hypot(s.bx - s.px, s.by - (s.py - 22)) < (isBad ? 46 : 44) && s.bx < W / 2 + 18) {
          s.smashAnim = 0.28;
          if (!isLobbyGuestSide) {
            s.bvy = isBad ? -105 : -145;
            s.bvx = isBad ? 225 : 205;
          }
          showFb(isBad ? 'SMASH!' : 'SPIKE!');
          scoreRef.current += 15;
          setScore(scoreRef.current);
          sound.playBreak();
          haptics.impact();
          particlesRef.current.burst(s.bx, s.by, cfgMeta.accent, 10, 95);
        }
      }
      if (isLobbyRef.current) {
        reportLobbyLive(
          {
            x: Math.round(s.py),
            y: Math.round(s.pBackY),
            x2: isLobbyGuestSide ? (s.pHands > 0 ? 1 : 0) : pPointsRef.current,
            y2: isLobbyGuestSide ? (s.pBackHands > 0 ? 1 : 0) : aiPointsRef.current,
            bx: Math.round(s.bx),
            by: Math.round(s.by),
            s: (s.pHands > 0 ? 1 : 0) + (s.pBackHands > 0 ? 2 : 0),
            p: 0,
            t: scoreRef.current,
          },
          true
        );
      }
    },
    [cfgMeta.accent, cfgMeta.kind, handleActionPrimary, reportLobbyLive]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (cfgMeta.kind === 'volleyball' || cfgMeta.kind === 'badminton') {
        if (e.key === 'a' || e.key === 'A') {
          e.preventDefault();
          handleJumpPlayer('back');
          return;
        }
        if (e.key === 's' || e.key === 'S') {
          e.preventDefault();
          handleJumpPlayer('front');
          return;
        }
        if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
          e.preventDefault();
          handleJumpPlayer('both');
          return;
        }
        return;
      }

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true;
        if (cfgMeta.kind === 'discgolf') adjustDiscCurve(-0.25);
        else handleSprintStride('L');
      }
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        keysRef.current.right = true;
        if (cfgMeta.kind === 'discgolf') adjustDiscCurve(0.25);
        else handleSprintStride('R');
      }
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        if (cfgMeta.kind !== 'sprint') {
          e.preventDefault();
          handleActionPrimary();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [adjustDiscCurve, cfgMeta.kind, handleActionPrimary, handleJumpPlayer, handleSprintStride]);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        const cfg = diffRef.current;
        particlesRef.current.update(dt);
        if (feedbackTimerRef.current > 0) {
          feedbackTimerRef.current = Math.max(0, feedbackTimerRef.current - dt);
          if (feedbackTimerRef.current === 0) feedbackRef.current = '';
        }

        if (cfgMeta.kind === 'sprint') {
          const targetDist = getSprintTargetDist(cfg.level);
          if (sprintTiredTimerRef.current > 0) {
            sprintTiredTimerRef.current = Math.max(0, sprintTiredTimerRef.current - dt);
            sprintStaminaRef.current = Math.min(100, sprintStaminaRef.current + dt * 24);
            pVelRef.current = Math.min(pVelRef.current, 10.5);
          } else if (pVelRef.current > 20) {
            sprintStaminaRef.current = Math.max(0, sprintStaminaRef.current - (pVelRef.current - 20) * 4.4 * dt);
            if (sprintStaminaRef.current <= 0) {
              sprintTiredTimerRef.current = 1.65;
              pVelRef.current = 10.2;
              showFb('TIRED! PACE YOURSELF!');
              sound.playError();
              haptics.error();
            }
          } else {
            const regenRate = pVelRef.current < 13 ? 34 : 18;
            sprintStaminaRef.current = Math.min(100, sprintStaminaRef.current + regenRate * dt);
          }

          pVelRef.current = Math.max(0, pVelRef.current - dt * (11.2 + cfg.speedScale * 2.1));
          pDistRef.current += pVelRef.current * dt * 1.1;
          scoreRef.current = Math.round((pDistRef.current / targetDist) * 420);
          setScore(scoreRef.current);

          if (isLobbyRef.current) {
            const opp = oppLiveRef.current;
            if (opp) {
              aiDistRef.current += (opp.x - aiDistRef.current) * Math.min(1, dt * 12);
            }
            const reachedFinish = pDistRef.current >= targetDist;
            const oppWonFirst =
              (opp !== null && (opp.p === 1 || opp.x >= targetDist)) || oppFinishedRef.current;

            if (reachedFinish || oppWonFirst) {
              const pWon = reachedFinish && !oppWonFirst;
              if (pWon) scoreRef.current += 160;
              setScore(scoreRef.current);
              reportLobbyLive(
                {
                  x: Math.min(2000, Math.round(pDistRef.current * 10) / 10),
                  y: 0,
                  p: pWon ? 1 : 0,
                  t: scoreRef.current,
                },
                true
              );
              finishGame(pWon);
            } else if (now - lastLivePushRef.current > 90) {
              lastLivePushRef.current = now;
              reportLobbyLive({
                x: Math.min(2000, Math.round(pDistRef.current * 10) / 10),
                y: 0,
                p: 0,
                t: scoreRef.current,
              });
            }
          } else {
            const lateKick = aiDistRef.current > targetDist * 0.65 ? 1.6 : 0;
            aiDistRef.current += (10.5 + cfg.aiSmartness * 8.2 + lateKick) * dt;
            if (pDistRef.current >= targetDist || aiDistRef.current >= targetDist) {
              const pWon = pDistRef.current >= aiDistRef.current;
              if (pWon) scoreRef.current += 160;
              setScore(scoreRef.current);
              finishGame(pWon);
            }
          }
        } else if (cfgMeta.kind === 'baseball') {
          if (batSwingRef.current > 0) batSwingRef.current = Math.max(0, batSwingRef.current - dt);
          if (impactRingRef.current > 0) impactRingRef.current = Math.max(0, impactRingRef.current - dt);
          const p = pitchRef.current;
          if (p.wait > 0) {
            p.wait = Math.max(0, p.wait - dt);
            if (p.wait === 0) {
              if (ballsLeftRef.current <= 0) {
                finishGame();
              } else {
                p.z = 0;
                p.swung = false;
                p.active = true;
                p.speed = 0.85 + cfg.speedScale * 0.32 + rngRef.current() * 0.35;
              }
            }
          } else if (p.active) {
            p.z += p.speed * dt;
            if (p.z > 1.25) {
              p.active = false;
              p.wait = 0.7;
              ballsLeftRef.current -= 1;
              showFb('STRIKE!');
              sound.playError();
            }
          }
          if (hrHitRef.current.active) {
            const hr = hrHitRef.current;
            hr.x += hr.vx * dt;
            hr.y += hr.vy * dt;
            hr.z += hr.vz * dt;
            hr.vz -= 210 * dt;
            if (!hr.cleared && hr.y < 105) {
              hr.cleared = true;
              particlesRef.current.confetti(hr.x, 78, 22);
            }
            if (hr.y < -25 || hr.z < -20) hr.active = false;
          }
        } else if (cfgMeta.kind === 'dunk') {
          const rem = Math.max(0, 45 - Math.floor(elapsedRef.current));
          setTimeLeft(rem);
          if (rem <= 0) finishGame();

          const d = dunkRef.current;
          if (d.rimFlex > 0) d.rimFlex = Math.max(0, d.rimFlex - dt * 1.4);

          if (d.phase === 'run') {
            d.px += (140 + cfg.speedScale * 22) * dt;
            // Active patrol across the paint + occasional early pump-fake hop
            const patrolTarget =
              224 +
              Math.sin(elapsedRef.current * (2.6 + cfg.speedScale * 0.7)) * 27 +
              (d.px > 90 ? -8 : 0);
            d.blockerX += (patrolTarget - d.blockerX) * Math.min(1, dt * 6.5);
            if (!d.blockerFakeRolled && d.px >= 96 && d.px <= 120) {
              d.blockerFakeRolled = true;
              if (rngRef.current() < 0.28) {
                d.blockerVy = -265;
                d.blockerArmsUp = true;
              }
            }
            if (d.blockerY < H - 58 || d.blockerVy < 0) {
              d.blockerY = Math.min(H - 58, d.blockerY + d.blockerVy * dt);
              d.blockerVy += 640 * dt;
              if (d.blockerY >= H - 58) {
                d.blockerY = H - 58;
                d.blockerVy = 0;
                d.blockerArmsUp = false;
              }
            }
            if (d.px > 268) {
              d.combo = 0;
              d.phase = 'reset';
              d.wait = 0.55;
              showFb('MISSED TAKEOFF!');
            }
          } else if (d.phase === 'air') {
            d.px += d.vx * dt;
            d.py += d.vy * dt;
            d.vy += 650 * dt;
            d.spin += 6.2 * dt;

            if (d.blockerWillContest && d.blockerY >= H - 59) {
              d.blockerJumpDelay -= dt;
              if (d.blockerJumpDelay <= 0) {
                const jumpImpulse =
                  cfg.level === 'easy'
                    ? -348
                    : cfg.level === 'medium'
                      ? -376
                      : cfg.level === 'difficult'
                        ? -396
                        : -414;
                d.blockerVy = jumpImpulse;
                const interceptX = Math.max(198, Math.min(262, d.px + d.vx * 0.26));
                d.blockerVx = Math.max(-95, Math.min(105, (interceptX - d.blockerX) * 3.1));
                d.blockerArmsUp = true;
                d.blockerWillContest = false;
              }
            }

            if (d.blockerY < H - 58 || d.blockerVy < 0) {
              d.blockerX = Math.max(192, Math.min(268, d.blockerX + d.blockerVx * dt));
              d.blockerY = Math.min(H - 58, d.blockerY + d.blockerVy * dt);
              d.blockerVy += 640 * dt;
              if (d.blockerY >= H - 58) {
                d.blockerY = H - 58;
                d.blockerVy = 0;
                d.blockerVx = 0;
              }
            }

            const blockHandY = d.blockerY - 15;
            if (
              !d.slammed &&
              d.blockerY < H - 72 &&
              d.py > 184 &&
              Math.hypot(d.px - d.blockerX, d.py - blockHandY) < 25
            ) {
              d.slammed = true;
              d.combo = 0;
              d.phase = 'reset';
              d.wait = 0.65;
              showFb('BLOCKED!');
              sound.playError();
              haptics.error();
              particlesRef.current.burst(d.px, d.py, '#F43F5E', 16, 110);
              particlesRef.current.popup(d.blockerX, blockHandY - 14, 'REJECTED!', '#FDA4AF');
            } else if (d.py >= H - 58) {
              d.py = H - 58;
              d.phase = 'reset';
              d.wait = 0.45;
            }
          } else {
            d.wait -= dt;
            if (d.blockerY < H - 58) {
              d.blockerY = Math.min(H - 58, d.blockerY + Math.max(120, d.blockerVy) * dt);
              d.blockerVy += 640 * dt;
            } else {
              d.blockerY = H - 58;
              d.blockerVy = 0;
            }
            d.blockerVx = 0;
            d.blockerArmsUp = false;
            if (d.wait <= 0) {
              d.phase = 'run';
              d.px = 38;
              d.py = H - 58;
              d.vx = 0;
              d.vy = 0;
              d.spin = 0;
              d.slammed = false;
              d.blockerFakeRolled = false;
              d.blockerWillContest = true;
            }
          }
        } else if (cfgMeta.kind === 'discgolf') {
          const d = discRef.current;
          d.aimOsc += (1.95 + cfg.speedScale * 0.42) * dt;
          if (d.active) {
            d.spinAngle += 14 * dt;
            d.vx += (d.curve + d.wind * 95) * dt;
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            d.vx *= 0.992;
            d.vy *= 0.992;
            d.trail.push({ x: d.x, y: d.y });
            if (d.trail.length > 16) d.trail.shift();

            // Tree collisions
            for (const tr of d.trees) {
              if (Math.hypot(d.x - tr.x, d.y - tr.y) < tr.r + 9) {
                d.active = false;
                showFb('HIT A TREE!');
                sound.playHit();
                haptics.error();
                particlesRef.current.burst(d.x, d.y, '#10B981', 10, 85);
                if (d.throwsLeft <= 0) finishGame();
                else randomizeDiscHole(9 - d.throwsLeft);
                break;
              }
            }

            if (d.active && Math.hypot(d.x - d.basketX, d.y - 54) < 25) {
              d.active = false;
              const isAce = Math.hypot(d.x - d.basketX, d.y - 54) < 12;
              const pts = isAce ? 95 : 70;
              scoreRef.current += pts;
              setScore(scoreRef.current);
              showFb(isAce ? `ACE CHAINS! +${pts}` : `CHAINS! +${pts}`);
              sound.playCrowdCheer('goal');
              haptics.win();
              particlesRef.current.confetti(d.basketX, 54, 22);
              if (d.throwsLeft <= 0) finishGame();
              else randomizeDiscHole(9 - d.throwsLeft);
            } else if (d.active && (d.y < 10 || d.x < 12 || d.x > W - 12)) {
              d.active = false;
              showFb('OUT OF BOUNDS');
              sound.playError();
              if (d.throwsLeft <= 0) finishGame();
              else randomizeDiscHole(9 - d.throwsLeft);
            }
          }
        } else if (cfgMeta.kind === 'volleyball' || cfgMeta.kind === 'badminton') {
          const s = sideRef.current;
          const isBad = cfgMeta.kind === 'badminton';
          const isLobby = isLobbyRef.current;
          const amGuest = isLobby && lobbyRoleRef.current === 'guest';
          const opp = oppLiveRef.current;
          s.trail.push({ x: s.bx, y: s.by });
          if (s.trail.length > 8) s.trail.shift();
          if (s.smashAnim > 0) s.smashAnim = Math.max(0, s.smashAnim - dt);

          if (s.pHands > 0) s.pHands = Math.max(0, s.pHands - dt);
          if (s.pBackHands > 0) s.pBackHands = Math.max(0, s.pBackHands - dt);
          if (s.aiHands > 0) s.aiHands = Math.max(0, s.aiHands - dt);
          if (s.aiBackHands > 0) s.aiBackHands = Math.max(0, s.aiBackHands - dt);

          // Stationary X court positions: players ONLY jump vertically and raise hands
          s.px = 118;
          s.pBackX = 54;
          s.aix = 222;
          s.aiBackX = 286;

          // Local player team vertical jumps
          s.py += s.pvy * dt;
          s.pvy += 860 * dt;
          if (s.py >= H - 46) {
            s.py = H - 46;
            s.pvy = 0;
          }
          s.pBackY += s.pBackVy * dt;
          s.pBackVy += 860 * dt;
          if (s.pBackY >= H - 46) {
            s.pBackY = H - 46;
            s.pBackVy = 0;
          }

          if (amGuest) {
            // Guest tracks mirrored Host ball & Host jumpers directly (zero AI)
            if (opp) {
              s.aiy += (opp.x - s.aiy) * Math.min(1, dt * 16);
              s.aiBackY += (opp.y - s.aiBackY) * Math.min(1, dt * 16);
              const hostHands = opp.s ?? 0;
              if ((hostHands & 1) !== 0) s.aiHands = Math.max(s.aiHands, 0.25);
              if ((hostHands & 2) !== 0) s.aiBackHands = Math.max(s.aiBackHands, 0.25);

              if (opp.bx !== undefined && opp.by !== undefined) {
                const mirrorX = W - opp.bx;
                const mirrorY = opp.by;
                if (Math.hypot(mirrorX - s.bx, mirrorY - s.by) > 95) {
                  s.bx = mirrorX;
                  s.by = mirrorY;
                } else {
                  s.bx += (mirrorX - s.bx) * Math.min(1, dt * 20);
                  s.by += (mirrorY - s.by) * Math.min(1, dt * 20);
                }
              }

              const newGuestPts = opp.y2 ?? 0;
              const newHostPts = opp.x2 ?? 0;
              if (newGuestPts > pPointsRef.current) {
                pPointsRef.current = newGuestPts;
                setPPoints(newGuestPts);
                scoreRef.current += 55;
                setScore(scoreRef.current);
                sound.playCrowdCheer('goal');
                haptics.score();
              }
              if (newHostPts > aiPointsRef.current) {
                aiPointsRef.current = newHostPts;
                setAiPoints(newHostPts);
                sound.playError();
                haptics.error();
              }
              if (opp.p === 1 || pPointsRef.current >= 7 || aiPointsRef.current >= 7) {
                finishGame(pPointsRef.current > aiPointsRef.current);
              }
            }
            if (now - lastLivePushRef.current > 85) {
              lastLivePushRef.current = now;
              reportLobbyLive({
                x: Math.round(s.py),
                y: Math.round(s.pBackY),
                x2: s.pHands > 0 ? 1 : 0,
                y2: s.pBackHands > 0 ? 1 : 0,
                t: scoreRef.current,
              });
            }
          } else {
            // Host (or Solo/Tourney) simulates authoritative ball + right side
            if (isLobby) {
              if (opp) {
                s.aiy += (opp.x - s.aiy) * Math.min(1, dt * 16);
                s.aiBackY += (opp.y - s.aiBackY) * Math.min(1, dt * 16);
                if ((opp.x2 ?? 0) > 0) s.aiHands = Math.max(s.aiHands, 0.25);
                if ((opp.y2 ?? 0) > 0) s.aiBackHands = Math.max(s.aiBackHands, 0.25);
              }
            } else {
              // Solo/Tourney AI side vertical jumps
              if (s.bx > W / 2 && s.bvy > -30) {
                if (
                  s.aiy >= H - 47 &&
                  Math.abs(s.bx - s.aix) < 38 &&
                  s.by < H - 56 &&
                  Math.random() < 0.05 + cfg.aiSmartness * 0.09
                ) {
                  s.aivy = isBad ? -290 : -320;
                  s.aiHands = 0.48;
                }
                if (
                  s.aiBackY >= H - 47 &&
                  Math.abs(s.bx - s.aiBackX) < 38 &&
                  s.by < H - 56 &&
                  Math.random() < 0.045 + cfg.aiSmartness * 0.08
                ) {
                  s.aiBackVy = isBad ? -285 : -315;
                  s.aiBackHands = 0.48;
                }
              }

              s.aiy += s.aivy * dt;
              s.aivy += 860 * dt;
              if (s.aiy >= H - 46) {
                s.aiy = H - 46;
                s.aivy = 0;
              }
              s.aiBackY += s.aiBackVy * dt;
              s.aiBackVy += 860 * dt;
              if (s.aiBackY >= H - 46) {
                s.aiBackY = H - 46;
                s.aiBackVy = 0;
              }
            }

            // Ball/Shuttle gravity + drag
            s.bx += s.bvx * dt;
            s.by += s.bvy * dt;
            s.bvy += (isBad ? 305 : 340) * dt;
            if (isBad) {
              s.bvx *= Math.pow(0.84, dt);
            }

            if (s.bx < 16) {
              s.bx = 16;
              s.bvx = Math.abs(s.bvx) * 0.85;
            } else if (s.bx > W - 16) {
              s.bx = W - 16;
              s.bvx = -Math.abs(s.bvx) * 0.85;
            }
            if (s.by < 14) {
              s.by = 14;
              s.bvy = Math.abs(s.bvy) * 0.6;
            }

            // Net collision
            const netTop = isBad ? H - 115 : H - 130;
            if (s.by > netTop && Math.abs(s.bx - W / 2) < 12) {
              s.bvx *= -0.8;
              s.bx = s.bx < W / 2 ? W / 2 - 13 : W / 2 + 13;
              sound.playRim();
            }

            // Left team hit detection
            const pFrontActive = s.pHands > 0 || s.py < H - 49;
            const pBackActive = s.pBackHands > 0 || s.pBackY < H - 49;
            const pFrontHit =
              Math.hypot(s.bx - s.px, s.by - (s.py - (pFrontActive ? 22 : 10))) <
              (pFrontActive ? (isBad ? 38 : 37) : 17);
            const pBackHit =
              Math.hypot(s.bx - s.pBackX, s.by - (s.pBackY - (pBackActive ? 22 : 10))) <
              (pBackActive ? (isBad ? 38 : 37) : 17);
            if ((pFrontHit || pBackHit) && s.bvy > -45) {
              const hitterFront = pFrontHit;
              const hitterX = hitterFront ? s.px : s.pBackX;
              if (hitterFront) s.pHands = 0.45;
              else s.pBackHands = 0.45;
              const aimX = rngRef.current() > 0.45 ? 284 : 222;
              s.bvy = isBad ? -275 : -305;
              s.bvx = Math.min(230, Math.max(105, (aimX - hitterX) * 0.88));
              scoreRef.current += 10;
              setScore(scoreRef.current);
              sound.playHit();
              haptics.tap();
            }

            // Right team return (Challenger live jumpers in Lobby, AI in Solo/Tourney)
            const aiFrontActive = s.aiHands > 0 || s.aiy < H - 49;
            const aiBackActive = s.aiBackHands > 0 || s.aiBackY < H - 49;
            const aiActiveRad = isLobby ? (isBad ? 38 : 37) : 27 + cfg.aiSmartness * 5;
            const aiPassiveRad = isLobby ? 17 : 14;
            const aiFrontHit =
              Math.hypot(s.bx - s.aix, s.by - (s.aiy - (aiFrontActive ? 22 : 10))) <
              (aiFrontActive ? aiActiveRad : aiPassiveRad);
            const aiBackHit =
              Math.hypot(s.bx - s.aiBackX, s.by - (s.aiBackY - (aiBackActive ? 22 : 10))) <
              (aiBackActive ? aiActiveRad : aiPassiveRad);
            if ((aiFrontHit || aiBackHit) && s.bvy > -30) {
              const aiFromFront = aiFrontHit;
              const aiX = aiFromFront ? s.aix : s.aiBackX;
              if (aiFromFront) s.aiHands = 0.45;
              else s.aiBackHands = 0.45;
              const aimPlayerX = rngRef.current() > 0.45 ? 54 : 118;
              s.bvy = isBad ? -270 : -295;
              s.bvx = Math.max(-225, Math.min(-95, (aimPlayerX - aiX) * 0.86));
              sound.playHit();
            }

            // Floor touch scoring
            let matchEndedNow = false;
            let pointScoredNow = false;
            if (s.by >= H - 38) {
              pointScoredNow = true;
              if (s.bx >= W / 2) {
                pPointsRef.current += 1;
                setPPoints(pPointsRef.current);
                scoreRef.current += 55;
                setScore(scoreRef.current);
                sound.playCrowdCheer('goal');
                haptics.score();
                if (pPointsRef.current >= 7) {
                  matchEndedNow = true;
                  finishGame(true);
                }
              } else {
                aiPointsRef.current += 1;
                setAiPoints(aiPointsRef.current);
                sound.playError();
                haptics.error();
                if (aiPointsRef.current >= 7) {
                  matchEndedNow = true;
                  finishGame(false);
                }
              }
              s.bx = s.bx >= W / 2 ? 250 : 90;
              s.by = 140;
              s.bvx = s.bx >= W / 2 ? -92 : 92;
              s.bvy = -125;
            }

            if (isLobby && (matchEndedNow || pointScoredNow || now - lastLivePushRef.current > 85)) {
              lastLivePushRef.current = now;
              reportLobbyLive(
                {
                  x: Math.round(s.py),
                  y: Math.round(s.pBackY),
                  x2: pPointsRef.current,
                  y2: aiPointsRef.current,
                  bx: Math.round(s.bx),
                  by: Math.round(s.by),
                  s: (s.pHands > 0 ? 1 : 0) + (s.pBackHands > 0 ? 2 : 0),
                  p: matchEndedNow ? 1 : 0,
                  t: scoreRef.current,
                },
                matchEndedNow || pointScoredNow
              );
            }
          }
        } else {
          // 3D-Perspective Table Tennis Physics
          const pg = pingRef.current;
          const isLobby = isLobbyRef.current;
          const amGuest = isLobby && lobbyRoleRef.current === 'guest';
          const opp = oppLiveRef.current;

          if (pg.topspinReady > 0) pg.topspinReady = Math.max(0, pg.topspinReady - dt);
          if (pg.bounceMark.age > 0) pg.bounceMark.age = Math.max(0, pg.bounceMark.age - dt * 2.4);
          pg.prevPu = pg.pu;
          if (dragXRef.current !== null) {
            pg.pu = Math.max(-0.96, Math.min(0.96, (dragXRef.current - W / 2) / 138));
          } else {
            const dir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
            pg.pu = Math.max(-0.96, Math.min(0.96, pg.pu + dir * 2.1 * dt));
          }

          if (amGuest) {
            if (opp) {
              const targetOppU = -((opp.x - 500) / 200);
              pg.aiu += (targetOppU - pg.aiu) * Math.min(1, dt * 16);

              if (opp.bx !== undefined && opp.by !== undefined) {
                const mirrorU = -((opp.bx - 500) / 200);
                const mirrorV = 1 - (opp.by - 500) / 200;
                if (Math.hypot(mirrorU - pg.u, mirrorV - pg.v) > 0.65) {
                  pg.u = mirrorU;
                  pg.v = mirrorV;
                } else {
                  pg.u += (mirrorU - pg.u) * Math.min(1, dt * 20);
                  pg.v += (mirrorV - pg.v) * Math.min(1, dt * 20);
                }
                pg.z = 8 + Math.abs(Math.sin(pg.v * Math.PI * 2)) * 28;
              }

              const newGuestPts = opp.y2 ?? 0;
              const newHostPts = opp.x2 ?? 0;
              if (newGuestPts > pPointsRef.current) {
                pPointsRef.current = newGuestPts;
                setPPoints(newGuestPts);
                scoreRef.current += 65;
                setScore(scoreRef.current);
                sound.playCrowdCheer('goal');
                haptics.score();
              }
              if (newHostPts > aiPointsRef.current) {
                aiPointsRef.current = newHostPts;
                setAiPoints(newHostPts);
                sound.playError();
                haptics.error();
              }
              if (opp.p === 1 || pPointsRef.current >= 7 || aiPointsRef.current >= 7) {
                finishGame(pPointsRef.current > aiPointsRef.current);
              }
            }
            if (now - lastLivePushRef.current > 85) {
              lastLivePushRef.current = now;
              reportLobbyLive({
                x: Math.round(pg.pu * 200 + 500),
                y: 0,
                s: pg.topspinReady > 0 ? 1 : 0,
                t: scoreRef.current,
              });
            }
          } else {
            // Advance 3D ball (u, v, z) — Host (or Solo) authoritative
            pg.u += (pg.vu + pg.spinU * 0.28) * dt;
            pg.v += pg.vv * dt;
            pg.z += pg.vz * dt;
            pg.vz -= 470 * dt;
            pg.spinU *= Math.pow(0.84, dt);

            if (pg.z <= 0 && pg.v >= 0 && pg.v <= 1 && Math.abs(pg.u) <= 1.04) {
              pg.z = 0;
              pg.vz = Math.max(135, Math.abs(pg.vz) * 0.86);
              pg.bounceMark = { u: pg.u, v: pg.v, age: 1 };
              sound.playBounce();
              haptics.tick();
            }

            if (Math.abs(pg.v - 0.5) < 0.032 && pg.z < 12) {
              pg.vz = 95;
              pg.z = 13;
              pg.vv *= 0.82;
              sound.playRim();
            }

            if (isLobby) {
              if (opp) {
                const targetOppU = -((opp.x - 500) / 200);
                pg.aiu += (targetOppU - pg.aiu) * Math.min(1, dt * 16);
              }
            } else {
              // AI Paddle tracking (Solo/Tourney only)
              const aiTrackU = (0.72 + cfg.aiSmartness * 0.62) * dt;
              const aiDriftU = Math.sin(elapsedRef.current * 2.4) * (0.28 - cfg.aiSmartness * 0.16);
              const aiTargetU = pg.vv < 0 ? pg.u + aiDriftU : 0;
              if (aiTargetU > pg.aiu + 0.08) pg.aiu += aiTrackU;
              else if (aiTargetU < pg.aiu - 0.08) pg.aiu -= aiTrackU;
              pg.aiu = Math.max(-0.92, Math.min(0.92, pg.aiu));
            }

            // Player Paddle hit (near end v >= 0.92 && <= 1.12)
            if (pg.vv > 0 && pg.v >= 0.92 && pg.v <= 1.12 && Math.abs(pg.u - pg.pu) < 0.28) {
              const swingU = (pg.pu - pg.prevPu) * 24;
              const bonusSpd = pg.topspinReady > 0 ? 0.22 : 0.05;
              pg.vv = -Math.min(1.52, Math.abs(pg.vv) * 1.05 + bonusSpd);
              pg.vu = (pg.u - pg.pu) * 2.25 + swingU * 0.18;
              pg.vz = pg.topspinReady > 0 ? 116 : 138;
              pg.spinU = swingU * 0.35;
              pg.lastTouch = 'player';
              scoreRef.current += pg.topspinReady > 0 ? 18 : 10;
              setScore(scoreRef.current);
              sound.playHit();
              haptics.impact();
              particlesRef.current.burst(W / 2 + pg.u * 135, H - 60, '#38BDF8', 8, 80);
            } else if (
              pg.vv < 0 &&
              pg.v <= 0.06 &&
              pg.v >= -0.09 &&
              Math.abs(pg.u - pg.aiu) < (isLobby ? 0.28 : Math.abs(pg.vv) > 1.25 ? 0.18 : 0.22)
            ) {
              const oppTopspin = isLobby && (opp?.s ?? 0) === 1;
              pg.vv = Math.min(1.48, Math.abs(pg.vv) * 1.03 + (oppTopspin ? 0.16 : 0.04));
              pg.vu = (pg.u - pg.aiu) * 1.85 + (isLobby ? 0 : (Math.random() - 0.5) * 0.34);
              pg.vz = oppTopspin ? 118 : 135;
              pg.spinU *= -0.45;
              pg.lastTouch = 'ai';
              sound.playHit();
            }

            // Out of bounds / miss scoring
            let matchEndedNow = false;
            let pointScoredNow = false;
            if (pg.v < -0.14 || pg.v > 1.18 || Math.abs(pg.u) > 1.22) {
              pointScoredNow = true;
              const playerWonRally =
                pg.v < -0.14 || (Math.abs(pg.u) > 1.22 && pg.v < 0.5 && pg.lastTouch === 'ai');
              if (playerWonRally) {
                pPointsRef.current += 1;
                setPPoints(pPointsRef.current);
                scoreRef.current += 65;
                setScore(scoreRef.current);
                sound.playCrowdCheer('goal');
                haptics.score();
                if (pPointsRef.current >= 7) {
                  matchEndedNow = true;
                  finishGame(true);
                }
              } else {
                aiPointsRef.current += 1;
                setAiPoints(aiPointsRef.current);
                sound.playError();
                haptics.error();
                if (aiPointsRef.current >= 7) {
                  matchEndedNow = true;
                  finishGame(false);
                }
              }
              pg.u = 0;
              pg.v = 0.5;
              pg.z = 32;
              pg.vu = (rngRef.current() > 0.5 ? 1 : -1) * 0.38;
              pg.vv = playerWonRally ? 0.85 : -0.85;
              pg.vz = 90;
              pg.spinU = 0;
            }

            if (isLobby && (matchEndedNow || pointScoredNow || now - lastLivePushRef.current > 85)) {
              lastLivePushRef.current = now;
              reportLobbyLive(
                {
                  x: Math.round(pg.pu * 200 + 500),
                  y: 0,
                  bx: Math.round(pg.u * 200 + 500),
                  by: Math.round(pg.v * 200 + 500),
                  x2: pPointsRef.current,
                  y2: aiPointsRef.current,
                  p: matchEndedNow ? 1 : 0,
                  t: scoreRef.current,
                },
                matchEndedNow || pointScoredNow
              );
            }
          }
        }
      }

      if (
        stateRef.current === 'PLAYING' &&
        isLobbyRef.current &&
        !isMatchWinType &&
        cfgMeta.kind !== 'sprint' &&
        now - lastLivePushRef.current > 240
      ) {
        lastLivePushRef.current = now;
        reportLobbyLive({ x: 0, y: 0, t: scoreRef.current });
      }

      draw();
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [cfgMeta.kind, draw, finishGame, isMatchWinType, randomizeDiscHole, reportLobbyLive]);

  const isHorizontalCourt = cfgMeta.kind === 'pingpong';
  const isNetTeamSport = cfgMeta.kind === 'volleyball' || cfgMeta.kind === 'badminton';
  const amRedLobby = Boolean(lobbyMatch && lobbyMatch.role === 'guest');

  const nativeScoreDisplay = isMatchWinType
    ? `${pPoints}-${aiPoints}`
    : cfgMeta.kind === 'sprint'
      ? `${Math.round(pDistRef.current)}m`
      : undefined;

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      gameScoreLabel={nativeScoreDisplay}
      won={isMatchWinType ? pPoints > aiPoints : score >= 160}
      tournamentOutcome={
        isMatchWinType && !lobbyMatch
          ? pPoints > aiPoints
            ? 'player'
            : aiPoints > pPoints
              ? 'ai'
              : 'draw'
          : undefined
      }
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2 text-xs font-mono">
          {isMatchWinType && (
            <span className="font-bold text-white">
              YOU{' '}
              <span className={amRedLobby ? 'text-rose-400' : 'text-sky-400'}>{pPoints}</span> –{' '}
              <span className={amRedLobby ? 'text-sky-400' : 'text-rose-400'}>{aiPoints}</span>{' '}
              {lobbyMatch ? (amRedLobby ? 'BLUE' : 'RED') : 'AI'}
            </span>
          )}
          {cfgMeta.kind === 'dunk' && (
            <span className="flex items-center gap-1 text-sky-300 font-bold">
              <Clock className="w-3.5 h-3.5" />
              {timeLeft}s
            </span>
          )}
        </div>
      }
    >
      <div className="w-full flex flex-col items-center gap-3 select-none">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            if (isHorizontalCourt) {
              const rect = e.currentTarget.getBoundingClientRect();
              dragXRef.current = ((e.clientX - rect.left) / rect.width) * W;
            } else if (isNetTeamSport) {
              const rect = e.currentTarget.getBoundingClientRect();
              const tapX = ((e.clientX - rect.left) / rect.width) * W;
              if (tapX < 86) handleJumpPlayer('back');
              else if (tapX <= W / 2) handleJumpPlayer('front');
              else handleJumpPlayer('both');
            } else {
              handleActionPrimary();
            }
          }}
          onPointerMove={(e) => {
            if (isHorizontalCourt && (e.buttons > 0 || e.pointerType === 'touch')) {
              const rect = e.currentTarget.getBoundingClientRect();
              dragXRef.current = ((e.clientX - rect.left) / rect.width) * W;
            }
          }}
          onPointerUp={() => {
            dragXRef.current = null;
          }}
          className="w-full max-w-[340px] aspect-[340/380] rounded-2xl border border-slate-700/80 shadow-xl touch-none"
        />

        {cfgMeta.kind === 'sprint' && (
          <div className="w-full max-w-[340px] grid grid-cols-2 gap-3">
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); handleSprintStride('L'); }}
              className="h-14 rounded-2xl bg-blue-600 active:scale-95 text-white font-display font-bold text-sm cursor-pointer shadow-lg touch-none"
            >
              LEFT STRIDE (A)
            </button>
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); handleSprintStride('R'); }}
              className="h-14 rounded-2xl bg-sky-500 active:scale-95 text-slate-950 font-display font-bold text-sm cursor-pointer shadow-lg touch-none"
            >
              RIGHT STRIDE (S)
            </button>
          </div>
        )}

        {!isHorizontalCourt && !isNetTeamSport && cfgMeta.kind !== 'sprint' && (
          cfgMeta.kind === 'discgolf' ? (
            <div className="w-full max-w-[340px] flex gap-2">
              <button
                type="button"
                onPointerDown={(e) => { e.preventDefault(); adjustDiscCurve(-0.25); }}
                className="w-20 h-14 rounded-2xl bg-slate-800 active:bg-emerald-600 text-white font-display font-bold text-xs flex flex-col items-center justify-center cursor-pointer touch-none"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>HYZER (A)</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => { e.preventDefault(); handleActionPrimary(); }}
                className="flex-1 h-14 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg touch-none"
              >
                <Wind className="w-4 h-4" />
                THROW DISC (Z)
              </button>
              <button
                type="button"
                onPointerDown={(e) => { e.preventDefault(); adjustDiscCurve(0.25); }}
                className="w-20 h-14 rounded-2xl bg-slate-800 active:bg-emerald-600 text-white font-display font-bold text-xs flex flex-col items-center justify-center cursor-pointer touch-none"
              >
                <ArrowRight className="w-4 h-4" />
                <span>ANHYZ (S)</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); handleActionPrimary(); }}
              className="w-full max-w-[340px] h-14 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg touch-none"
            >
              <Zap className="w-4 h-4" />
              {cfgMeta.kind === 'baseball'
                ? 'SWING BAT (Z)'
                : 'JUMP / SLAM (Z)'}
            </button>
          )
        )}

        {isNetTeamSport && (
          <div className="w-full max-w-[340px] grid grid-cols-3 gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleJumpPlayer('back');
              }}
              className="h-12 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-sky-600 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none"
            >
              <ArrowUp className="w-3.5 h-3.5 text-sky-300" />
              #2 JUMP (A)
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleJumpPlayer('both');
              }}
              className="h-12 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer shadow-lg touch-none"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              {cfgMeta.kind === 'volleyball' ? 'SPIKE (Z)' : 'SMASH (Z)'}
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleJumpPlayer('front');
              }}
              className="h-12 rounded-xl bg-slate-800 hover:bg-slate-700 active:bg-sky-600 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none"
            >
              <ArrowUp className="w-3.5 h-3.5 text-sky-300" />
              #1 JUMP (S)
            </button>
          </div>
        )}

        {isHorizontalCourt && (
          <div className="w-full max-w-[340px] flex gap-2">
            <HoldButton
              onHoldChange={(pressed) => {
                keysRef.current.left = pressed;
                if (pressed) haptics.move();
              }}
              className="w-16 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer"
              aria-label="Move Left"
            >
              <ArrowLeft className="w-5 h-5" />
            </HoldButton>
            <button
              type="button"
              onPointerDown={(e) => { e.preventDefault(); handleActionPrimary(); }}
              className="flex-1 h-12 rounded-xl bg-blue-600 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer touch-none"
            >
              TOPSPIN (Z)
            </button>
            <HoldButton
              onHoldChange={(pressed) => {
                keysRef.current.right = pressed;
                if (pressed) haptics.move();
              }}
              className="w-16 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer"
              aria-label="Move Right"
            >
              <ArrowRight className="w-5 h-5" />
            </HoldButton>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
