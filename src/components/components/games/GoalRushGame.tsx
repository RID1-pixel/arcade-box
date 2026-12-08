import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CircleDot, Compass, Forward, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { ParticleSystem } from '../../utils/particles';
import { sound } from '../../utils/sound';
import { JoystickVector, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 360;
const H = 430;
const GOAL_W = 148;
const GOAL_X = (W - GOAL_W) / 2;
const TOP_BOX_Y = 104;
const BOT_BOX_Y = H - 104;
const MATCH_SECONDS = 75;

type TacticId = 'possession' | 'longball' | 'counter' | 'highpress';

const TACTICS: { id: TacticId; label: string; short: string }[] = [
  { id: 'possession', label: 'Possession Game', short: 'Possession' },
  { id: 'longball', label: 'Long Ball Counter', short: 'Long Ball' },
  { id: 'counter', label: 'Quick Counter', short: 'Counter' },
  { id: 'highpress', label: 'High Press', short: 'High Press' },
];

interface Attacker {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  stride: number;
  moving: boolean;
  num: '7' | '10' | '8' | '9' | '11';
  stun: number;
  unmarking: boolean;
}

const PLAYER_R = 12;
const BALL_R = 8;

type JerseyNum = '7' | '10' | '11' | '2' | '9' | '14' | '4' | '8';
type MatchRoster = Record<JerseyNum, string>;

const pickOne = <T,>(arr: readonly T[]): T => arr[Math.floor(Math.random() * arr.length)];

function createMatchRoster(): MatchRoster {
  return {
    '7': 'Ronaldo',
    '10': 'Messi',
    '8': 'Iniesta',
    '11': pickOne(['Neymar Jr.', 'Mo Salah'] as const),
    '2': pickOne(['Cafu', 'Hakimi'] as const),
    '9': pickOne(['Victor Osimhen', 'Harry Kane', 'Haaland'] as const),
    '14': pickOne(['Rodri', 'Johan Cruyff', 'Bobb'] as const),
    '4': pickOne(['Van Dijk', 'Ramos', 'Saliba'] as const),
  };
}

function getRosterName(num: string, roster: MatchRoster): string {
  return roster[num as JerseyNum] ?? `Player ${num}`;
}

interface AiPlayer {
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  vx: number;
  vy: number;
  r: number;
  phase: number;
  role: 'defender' | 'striker' | 'sweeper4';
  label: string;
  patrolDir: number;
  tackleCd: number;
  manMarkTarget: 0 | 1 | null;
}

interface GoalEvent {
  team: 'player' | 'ai';
  scorer: string;
  scorerName: string;
  assist: string | null;
  assistName: string | null;
  elapsed: number;
}

export function GoalRushGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const effectiveDifficulty =
    tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty;
  const diffCfg = getDifficultyConfig(effectiveDifficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const diffLevelRef = useRef(effectiveDifficulty);
  diffLevelRef.current = effectiveDifficulty;
  const lobbyMatchRef = useRef(lobbyMatch);
  lobbyMatchRef.current = lobbyMatch;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [goals, setGoals] = useState(0);
  const [aiGoals, setAiGoals] = useState(0);
  const [goalEvents, setGoalEvents] = useState<GoalEvent[]>([]);
  const [timeLeft, setTimeLeft] = useState(MATCH_SECONDS);
  const [stamina, setStamina] = useState(100);
  const [banner, setBanner] = useState<string | null>(null);
  const [activeNum, setActiveNum] = useState<'7' | '10' | '8' | '9' | '11'>('7');
  const [passTargetNum, setPassTargetNum] = useState<'7' | '10' | '8' | '9' | '11'>('10');
  const [tacticIdx, setTacticIdx] = useState(0);
  const [roster, setRoster] = useState<MatchRoster>(() => createMatchRoster());
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const rosterRef = useRef<MatchRoster>(roster);
  rosterRef.current = roster;
  const tacticRef = useRef<TacticId>('possession');
  tacticRef.current = TACTICS[tacticIdx].id;

  const attackersRef = useRef<Attacker[]>([
    { x: W * 0.42, y: H - 95, dirX: 0, dirY: -1, stride: 0, moving: false, num: '7', stun: 0, unmarking: false },
    { x: W * 0.72, y: H - 155, dirX: 0, dirY: -1, stride: 0, moving: false, num: '10', stun: 0, unmarking: false },
  ]);
  const activeIdxRef = useRef<number>(0);

  const aiTeamRef = useRef<AiPlayer[]>([
    { x: 112, y: 126, homeX: 112, homeY: 126, vx: 0, vy: 0, r: 12, phase: 0, role: 'defender', label: '2', patrolDir: 1, tackleCd: 0, manMarkTarget: 0 },
    { x: 244, y: 248, homeX: 244, homeY: 248, vx: 0, vy: 0, r: 12, phase: 1.5, role: 'striker', label: '14', patrolDir: -1, tackleCd: 0, manMarkTarget: 1 },
  ]);

  const ballRef = useRef<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    owner: 'player' | 'ai' | 'loose';
    aiCarrierIdx: number | null;
    passingTo: 'player' | 'ai' | null;
    passTargetIdx: number | null;
    spin: number;
  }>({
    x: W * 0.42,
    y: H - 110,
    vx: 0,
    vy: 0,
    owner: 'player',
    aiCarrierIdx: null,
    passingTo: null,
    passTargetIdx: null,
    spin: 0,
  });

  const topKeeperRef = useRef({
    x: W / 2,
    y: 31,
    vx: 108,
    dive: 0,
    reactWait: 0,
    diveRecovery: 0,
  });

  const botKeeperRef = useRef({
    x: W / 2,
    y: H - 31,
    vx: 95,
    dive: 0,
    reactWait: 0,
    diveRecovery: 0,
  });

  const outResetTimerRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const keysRef = useRef({ up: false, down: false, left: false, right: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const sprintingRef = useRef(false);
  const sprintPointersRef = useRef<Set<number>>(new Set());
  const staminaRef = useRef(100);
  const graceTimerRef = useRef(0);
  const assistTimerRef = useRef(0);
  const ballIgnoreRef = useRef<{ team: 'player' | 'ai' | null; idx: number; timer: number }>({
    team: null,
    idx: -1,
    timer: 0,
  });
  const lastPlayerShooterRef = useRef<string>('7');
  const lastPlayerPassRef = useRef<{ from: string; to: string; expiresAt: number } | null>(null);
  const lastAiShooterRef = useRef<string>('14');
  const lastAiPassRef = useRef<{ from: string; to: string; expiresAt: number } | null>(null);
  const goalEventsRef = useRef<GoalEvent[]>([]);
  const topNetShakeRef = useRef(0);
  const botNetShakeRef = useRef(0);
  const animClockRef = useRef(0);
  const aiActionCdRef = useRef(0);

  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const goalsRef = useRef(0);
  const aiGoalsRef = useRef(0);
  const timeLeftRef = useRef(MATCH_SECONDS);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const bannerTimerRef = useRef<number | null>(null);

  stateRef.current = gameState;

  const showBanner = useCallback((text: string, ms = 850) => {
    setBanner(text);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setBanner(null), ms);
  }, []);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    };
  }, []);

  const cycleTactic = useCallback(() => {
    setTacticIdx((prev) => {
      const next = (prev + 1) % TACTICS.length;
      showBanner(`TACTIC: ${TACTICS[next].label.toUpperCase()}`, 750);
      sound.playTap();
      haptics.tap();
      return next;
    });
  }, [showBanner]);

  const resetKickoff = useCallback((whoStarts: 'player' | 'ai' = 'player') => {
    activeIdxRef.current = 0;
    outResetTimerRef.current = 0;
    aiActionCdRef.current = 0.6;
    const isLobby = Boolean(lobbyMatchRef.current);
    const isGuest = lobbyMatchRef.current?.role === 'guest';
    const isTerribleMode = !isLobby && diffLevelRef.current === 'terrible';
    const isDifficultMode = !isLobby && diffLevelRef.current === 'difficult';
    setActiveNum(isGuest ? '9' : '7');
    setPassTargetNum(isGuest ? '11' : '10');

    const baseAttackers: Attacker[] = [
      {
        x: W * 0.43,
        y: H * 0.57,
        dirX: 0,
        dirY: -1,
        stride: 0,
        moving: false,
        num: isGuest ? '9' : '7',
        stun: 0,
        unmarking: false,
      },
      {
        x: W * 0.72,
        y: H * 0.66,
        dirX: 0,
        dirY: -1,
        stride: 0,
        moving: false,
        num: isGuest ? '11' : '10',
        stun: 0,
        unmarking: false,
      },
    ];
    if (isTerribleMode) {
      // Free legendary #8 (Iniesta) alongside #7 Ronaldo & #10 Messi on Terrible difficulty
      baseAttackers.push({
        x: W * 0.25,
        y: H * 0.68,
        dirX: 0,
        dirY: -1,
        stride: 0,
        moving: false,
        num: '8',
        stun: 0,
        unmarking: false,
      });
    }
    attackersRef.current = baseAttackers;

    aiTeamRef.current = isLobby
      ? [
          { x: W * 0.32, y: H * 0.35, homeX: W * 0.32, homeY: H * 0.35, vx: 0, vy: 0, r: 12, phase: 0, role: 'striker', label: isGuest ? '7' : '9', patrolDir: 1, tackleCd: 0, manMarkTarget: 0 },
          { x: W * 0.68, y: H * 0.28, homeX: W * 0.68, homeY: H * 0.28, vx: 0, vy: 0, r: 12, phase: 1.5, role: 'striker', label: isGuest ? '10' : '11', patrolDir: -1, tackleCd: 0, manMarkTarget: 1 },
        ]
      : isDifficultMode
        ? [
            { x: W * 0.5, y: 122, homeX: W * 0.5, homeY: 122, vx: 0, vy: 0, r: 12, phase: 0, role: 'sweeper4', label: '4', patrolDir: 1, tackleCd: 0, manMarkTarget: null },
            { x: 104, y: 162, homeX: 104, homeY: 162, vx: 0, vy: 0, r: 12, phase: 1.0, role: 'defender', label: '2', patrolDir: 1, tackleCd: 0, manMarkTarget: 0 },
            { x: 244, y: H * 0.36, homeX: 244, homeY: H * 0.36, vx: 0, vy: 0, r: 12, phase: 1.8, role: 'striker', label: '14', patrolDir: -1, tackleCd: 0, manMarkTarget: 1 },
          ]
        : isTerribleMode
          ? [
              { x: 104, y: 126, homeX: 104, homeY: 126, vx: 0, vy: 0, r: 12, phase: 0, role: 'defender', label: '2', patrolDir: 1, tackleCd: 0, manMarkTarget: 0 },
              { x: 256, y: 186, homeX: 256, homeY: 186, vx: 0, vy: 0, r: 12, phase: 1.5, role: 'defender', label: '14', patrolDir: -1, tackleCd: 0, manMarkTarget: 1 },
              { x: 180, y: H * 0.36, homeX: 180, homeY: H * 0.36, vx: 0, vy: 0, r: 12, phase: 0.7, role: 'striker', label: '9', patrolDir: 1, tackleCd: 0, manMarkTarget: null },
            ]
          : [
              { x: 112, y: 132, homeX: 112, homeY: 132, vx: 0, vy: 0, r: 12, phase: 0, role: 'defender', label: '2', patrolDir: 1, tackleCd: 0, manMarkTarget: 0 },
              { x: 244, y: H * 0.36, homeX: 244, homeY: H * 0.36, vx: 0, vy: 0, r: 12, phase: 1.5, role: 'striker', label: '14', patrolDir: -1, tackleCd: 0, manMarkTarget: 1 },
            ];

    lastPlayerPassRef.current = null;
    lastAiPassRef.current = null;

    if (whoStarts === 'player') {
      lastPlayerShooterRef.current = attackersRef.current[0].num;
      ballRef.current = {
        x: W * 0.43,
        y: H * 0.57 - 15,
        vx: 0,
        vy: 0,
        owner: 'player',
        aiCarrierIdx: null,
        passingTo: null,
        passTargetIdx: null,
        spin: 0,
      };
    } else {
      const starterIdx = aiTeamRef.current.length - 1;
      aiTeamRef.current[starterIdx].x = W / 2;
      aiTeamRef.current[starterIdx].y = H / 2 - 22;
      lastAiShooterRef.current = aiTeamRef.current[starterIdx].label;
      ballRef.current = {
        x: W / 2,
        y: H / 2 - 6,
        vx: 0,
        vy: 0,
        owner: 'ai',
        aiCarrierIdx: starterIdx,
        passingTo: null,
        passTargetIdx: null,
        spin: 0,
      };
    }
    graceTimerRef.current = 0.7;
  }, []);

  const computeAimTarget = useCallback((p: Attacker) => {
    const goalCenter = GOAL_X + GOAL_W / 2;
    const cornerOffset = p.dirX * 62 + (W / 2 - p.x) * 0.25;
    const targetX = Math.max(GOAL_X + 12, Math.min(GOAL_X + GOAL_W - 12, goalCenter + cornerOffset));
    return { x: targetX, y: 14 };
  }, []);

  const getPassTargetIdx = useCallback((fromIdx: number) => {
    const squad = attackersRef.current;
    if (squad.length <= 2) return fromIdx === 0 ? 1 : 0;
    const passer = squad[fromIdx];
    let bestIdx = (fromIdx + 1) % squad.length;
    let bestScore = -Infinity;
    for (let i = 0; i < squad.length; i++) {
      if (i === fromIdx) continue;
      const mate = squad[i];
      const dx = mate.x - passer.x;
      const dy = mate.y - passer.y;
      const dist = Math.hypot(dx, dy) || 1;
      const align = (dx / dist) * passer.dirX + (dy / dist) * passer.dirY;
      const forwardBonus = mate.y < passer.y ? 0.35 : 0;
      const openBonus = mate.unmarking ? 0.25 : 0;
      const total = align + forwardBonus + openBonus;
      if (total > bestScore) {
        bestScore = total;
        bestIdx = i;
      }
    }
    return bestIdx;
  }, []);

  const passOrSwitch = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const b = ballRef.current;
    const squad = attackersRef.current;
    if (b.owner !== 'player') {
      // Off-ball player switch through squad (#7 -> #10 -> #8 on terrible)
      const nextIdx = (activeIdxRef.current + 1) % squad.length;
      activeIdxRef.current = nextIdx;
      setActiveNum(squad[nextIdx].num);
      setPassTargetNum(squad[getPassTargetIdx(nextIdx)].num);
      sound.playTap();
      haptics.tap();
      return;
    }

    const fromIdx = activeIdxRef.current;
    const toIdx = getPassTargetIdx(fromIdx);
    const passer = squad[fromIdx];
    const mate = squad[toIdx];

    b.owner = 'loose';
    b.passingTo = 'player';
    b.passTargetIdx = toIdx;
    ballIgnoreRef.current = { team: 'player', idx: fromIdx, timer: 0.16 };
    lastPlayerPassRef.current = {
      from: passer.num,
      to: mate.num,
      expiresAt: animClockRef.current + 6.5,
    };

    const leadX = mate.x + (mate.moving ? mate.dirX * 16 : 0);
    const leadY = mate.y + (mate.moving ? mate.dirY * 16 : 0);
    const dx = leadX - b.x;
    const dy = leadY - b.y;
    const dist = Math.hypot(dx, dy) || 1;
    const passSpd = 370;
    b.vx = (dx / dist) * passSpd;
    b.vy = (dy / dist) * passSpd;
    b.spin = 0;

    assistTimerRef.current = 5.0;
    sound.playKick();
    haptics.move();
    particlesRef.current.burst(b.x, b.y, '#38BDF8', 7, 90, 0);
  }, [getPassTargetIdx]);

  const shootOrTackle = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const b = ballRef.current;
    const actIdx = activeIdxRef.current;
    const p = attackersRef.current[actIdx];

    if (b.owner === 'player') {
      b.owner = 'loose';
      b.passingTo = null;
      b.passTargetIdx = null;
      ballIgnoreRef.current = { team: 'player', idx: actIdx, timer: 0.16 };
      lastPlayerShooterRef.current = p.num;
      const aim = computeAimTarget(p);
      const dx = aim.x - b.x;
      const dy = aim.y - b.y;
      const len = Math.hypot(dx, dy) || 1;
      const power = 475;
      b.vx = (dx / len) * power;
      b.vy = (dy / len) * power;
      b.spin = p.dirX * 11;

      const k = topKeeperRef.current;
      k.reactWait = Math.max(0.06, 0.2 - diffRef.current.aiSmartness * 0.12);

      particlesRef.current.burst(b.x, b.y, '#FFFFFF', 10, 120, 0);
      sound.playKick();
      haptics.impact();
    } else {
      // Lunge press / tackle boost toward ball
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const dist = Math.hypot(dx, dy) || 1;
      p.dirX = dx / dist;
      p.dirY = dy / dist;
      p.x = Math.max(22, Math.min(W - 22, p.x + p.dirX * 18));
      p.y = Math.max(46, Math.min(H - 46, p.y + p.dirY * 18));
      particlesRef.current.burst(p.x, p.y, '#38BDF8', 5, 70, 0);
      haptics.tap();
    }
  }, [computeAimTarget]);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = goalsRef.current > aiGoalsRef.current || (goalsRef.current >= 2 && goalsRef.current === aiGoalsRef.current);
    sound.playWhistle();
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'goalrush',
      score: scoreRef.current,
      won,
      durationSeconds: MATCH_SECONDS,
      metrics: {
        nativeScoreLabel: `${goalsRef.current}-${aiGoalsRef.current}`,
        nativeScoreValue: goalsRef.current,
      },
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const drawPlayerSprite = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    jersey: string,
    trim: string,
    stride: number,
    moving: boolean,
    label: string,
    isActive: boolean
  ) => {
    const legSwing = moving ? Math.sin(stride) * 5.2 : 0;

    if (isActive) {
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y + 11, 14, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(x, y + 11, 11, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(x - 5, y + 8 + legSwing, 3.5, 0, Math.PI * 2);
    ctx.arc(x + 5, y + 8 - legSwing, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = jersey;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = trim;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    ctx.fillStyle = '#FDE68A';
    ctx.beginPath();
    ctx.arc(x, y - 3, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 8.5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 5.2);
  };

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

    // Striped grass pitch + stadium floodlight glow
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#15803D' : '#166534';
      ctx.fillRect(0, i * (H / 8), W, H / 8);
    }
    const pitchGlow = ctx.createRadialGradient(W / 2, H / 2, 24, W / 2, H / 2, W * 0.78);
    pitchGlow.addColorStop(0, 'rgba(134, 239, 172, 0.14)');
    pitchGlow.addColorStop(0.65, 'rgba(21, 128, 61, 0)');
    pitchGlow.addColorStop(1, 'rgba(2, 44, 34, 0.32)');
    ctx.fillStyle = pitchGlow;
    ctx.fillRect(0, 0, W, H);

    // Touchlines & Center Circle
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 20, W - 20, H - 40);
    ctx.beginPath();
    ctx.moveTo(10, H / 2);
    ctx.lineTo(W - 10, H / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 42, 0, Math.PI * 2);
    ctx.stroke();

    // Top & Bottom Penalty Boxes
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(W / 2 - 96, 20, 192, TOP_BOX_Y - 20);
    ctx.strokeRect(W / 2 - 96, 20, 192, TOP_BOX_Y - 20);

    ctx.fillRect(W / 2 - 96, BOT_BOX_Y, 192, H - 20 - BOT_BOX_Y);
    ctx.strokeRect(W / 2 - 96, BOT_BOX_Y, 192, H - 20 - BOT_BOX_Y);

    // AI Top Goal Post (+ Top Corner Gold Zones)
    const topShake = topNetShakeRef.current > 0 ? Math.sin(animClockRef.current * 45) * 3 : 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.fillRect(GOAL_X, 3 + topShake * 0.4, GOAL_W, 17);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.48)';
    ctx.fillRect(GOAL_X + 3, 5 + topShake * 0.4, 28, 14);
    ctx.fillRect(GOAL_X + GOAL_W - 31, 5 + topShake * 0.4, 28, 14);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (let nx = GOAL_X + 14; nx < GOAL_X + GOAL_W; nx += 14) {
      ctx.beginPath();
      ctx.moveTo(nx, 3 + topShake * 0.4);
      ctx.lineTo(nx, 20);
      ctx.stroke();
    }
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    ctx.strokeRect(GOAL_X, 3 + topShake * 0.4, GOAL_W, 17);

    // Player's Own Bottom Goal Post (Blue-tinted Home Post)
    const botShake = botNetShakeRef.current > 0 ? Math.sin(animClockRef.current * 45) * 3 : 0;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.fillRect(GOAL_X, H - 20 + botShake * 0.4, GOAL_W, 17);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.lineWidth = 1;
    for (let nx = GOAL_X + 14; nx < GOAL_X + GOAL_W; nx += 14) {
      ctx.beginPath();
      ctx.moveTo(nx, H - 20);
      ctx.lineTo(nx, H - 3 + botShake * 0.4);
      ctx.stroke();
    }
    ctx.strokeStyle = '#BAE6FD';
    ctx.lineWidth = 3;
    ctx.strokeRect(GOAL_X, H - 20 + botShake * 0.4, GOAL_W, 17);

    const activePlayer = attackersRef.current[activeIdxRef.current];
    const mateIdx = getPassTargetIdx(activeIdxRef.current);
    const matePlayer = attackersRef.current[mateIdx] ?? attackersRef.current[0];
    const b = ballRef.current;

    // Pre-pass directional guide & Shot aim guide
    if (b.owner === 'player') {
      const pdx = matePlayer.x - b.x;
      const pdy = matePlayer.y - b.y;
      const pDist = Math.hypot(pdx, pdy) || 1;
      const ux = pdx / pDist;
      const uy = pdy / pDist;
      const tipX = matePlayer.x - ux * 18;
      const tipY = matePlayer.y - uy * 18;

      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.setLineDash([]);

      const ang = Math.atan2(uy, ux);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - Math.cos(ang - 0.45) * 9, tipY - Math.sin(ang - 0.45) * 9);
      ctx.lineTo(tipX - Math.cos(ang + 0.45) * 9, tipY - Math.sin(ang + 0.45) * 9);
      ctx.closePath();
      ctx.fill();

      // Target ring around teammate (#7 or #10)
      ctx.strokeStyle = matePlayer.unmarking ? 'rgba(52, 211, 153, 0.88)' : 'rgba(56, 189, 248, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(matePlayer.x, matePlayer.y, 17 + Math.sin(animClockRef.current * 8) * 1.5, 0, Math.PI * 2);
      ctx.stroke();

      const midX = (b.x + tipX) / 2;
      const midY = (b.y + tipY) / 2 - 8;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.roundRect(midX - 24, midY - 8, 48, 15, 5);
      ctx.fill();
      ctx.fillStyle = '#7DD3FC';
      ctx.font = 'bold 8.5px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`PASS #${matePlayer.num}`, midX, midY);
      ctx.restore();

      const aim = computeAimTarget(activePlayer);
      ctx.save();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(aim.x, aim.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#FACC15';
      ctx.beginPath();
      ctx.arc(aim.x, aim.y + 4, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (b.passingTo === 'player' && b.passTargetIdx !== null) {
      const target = attackersRef.current[b.passTargetIdx];
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(target.x, target.y, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // AI Top Keeper
    const tk = topKeeperRef.current;
    const tkSpread = 15 + Math.abs(tk.dive) * 4;
    ctx.fillStyle = tk.diveRecovery > 0 ? '#D97706' : '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(tk.x - tkSpread, tk.y - 6, tkSpread * 2, 12, 6);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Allied Bottom Keeper (Protects Player's Goal)
    const bk = botKeeperRef.current;
    const bkSpread = 15 + Math.abs(bk.dive) * 4;
    ctx.fillStyle = bk.diveRecovery > 0 ? '#0284C7' : '#38BDF8';
    ctx.beginPath();
    ctx.roundRect(bk.x - bkSpread, bk.y - 6, bkSpread * 2, 12, 6);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Opposition Team (Red for Guest/AI, Blue for Host when viewed from Guest!)
    const isGuestPerspective = lobbyMatchRef.current?.role === 'guest';
    const localPrimary = isGuestPerspective ? '#DC2626' : '#2563EB';
    const localSecondary = isGuestPerspective ? '#EF4444' : '#0284C7';
    const localTrim = isGuestPerspective ? '#FECACA' : '#BAE6FD';
    const oppPrimary = isGuestPerspective ? '#2563EB' : '#DC2626';
    const oppSecondary = isGuestPerspective ? '#0284C7' : '#EF4444';
    const oppTrim = isGuestPerspective ? '#BAE6FD' : '#FECACA';

    aiTeamRef.current.forEach((ai, idx) => {
      const hasBall = b.owner === 'ai' && b.aiCarrierIdx === idx;
      drawPlayerSprite(
        ctx,
        ai.x,
        ai.y,
        ai.role === 'striker' ? oppPrimary : oppSecondary,
        hasBall ? '#FACC15' : oppTrim,
        ai.phase,
        true,
        ai.label,
        hasBall
      );
    });

    // Local Player Team (Host = Blue #7/#10, Guest = Red #9/#11)
    attackersRef.current.forEach((att, idx) => {
      const isAct = idx === activeIdxRef.current;
      if (isAct && (sprintingRef.current || graceTimerRef.current > 0)) {
        ctx.strokeStyle = graceTimerRef.current > 0 ? 'rgba(34,211,238,0.72)' : 'rgba(56, 189, 248, 0.65)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(att.x, att.y, 17, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawPlayerSprite(
        ctx,
        att.x,
        att.y,
        isAct ? localPrimary : localSecondary,
        isAct ? '#FFFFFF' : localTrim,
        att.stride,
        att.moving,
        att.num,
        isAct
      );
      if (!isAct && att.unmarking && b.owner === 'player') {
        ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('FREE!', att.x, att.y - 18);
      }
    });

    particlesRef.current.draw(ctx);

    // Football shadow + Ball
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 6, 7, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.spin);
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
    ctx.arc(4.5, 0, 1.6, 0, Math.PI * 2);
    ctx.arc(-4.5, 0, 1.6, 0, Math.PI * 2);
    ctx.arc(0, 4.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }, [computeAimTarget, getPassTargetIdx]);

  const startGame = useCallback(() => {
    const freshRoster = createMatchRoster();
    rosterRef.current = freshRoster;
    setRoster(freshRoster);
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    goalsRef.current = 0;
    aiGoalsRef.current = 0;
    goalEventsRef.current = [];
    lastPlayerPassRef.current = null;
    lastAiPassRef.current = null;
    ballIgnoreRef.current = { team: null, idx: -1, timer: 0 };
    timeLeftRef.current = MATCH_SECONDS;
    staminaRef.current = 100;
    assistTimerRef.current = 0;
    topNetShakeRef.current = 0;
    botNetShakeRef.current = 0;
    sprintPointersRef.current.clear();
    sprintingRef.current = false;
    particlesRef.current.clear();
    topKeeperRef.current = { x: W / 2, y: 31, vx: 108, dive: 0, reactWait: 0, diveRecovery: 0 };
    botKeeperRef.current = { x: W / 2, y: H - 31, vx: 108, dive: 0, reactWait: 0, diveRecovery: 0 };
    resetKickoff('player');
    setScore(0);
    setAiScore(0);
    setGoals(0);
    setAiGoals(0);
    setGoalEvents([]);
    setTimeLeft(MATCH_SECONDS);
    setStamina(100);
    setBanner(null);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    sound.playWhistle();
    haptics.tap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, resetKickoff]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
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
    let animId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      animClockRef.current += dt;

      if (graceTimerRef.current > 0) graceTimerRef.current = Math.max(0, graceTimerRef.current - dt);
      if (assistTimerRef.current > 0) assistTimerRef.current = Math.max(0, assistTimerRef.current - dt);
      if (topNetShakeRef.current > 0) topNetShakeRef.current = Math.max(0, topNetShakeRef.current - dt);
      if (botNetShakeRef.current > 0) botNetShakeRef.current = Math.max(0, botNetShakeRef.current - dt);
      if (aiActionCdRef.current > 0) aiActionCdRef.current = Math.max(0, aiActionCdRef.current - dt);
      if (ballIgnoreRef.current.timer > 0) {
        ballIgnoreRef.current.timer = Math.max(0, ballIgnoreRef.current.timer - dt);
      }

      const b = ballRef.current;

      if (outResetTimerRef.current > 0) {
        outResetTimerRef.current = Math.max(0, outResetTimerRef.current - dt);
        b.x = Math.max(12, Math.min(W - 12, b.x + b.vx * 0.25 * dt));
        b.y = Math.max(8, Math.min(H - 8, b.y + b.vy * 0.25 * dt));
        b.vx *= 0.88;
        b.vy *= 0.88;
        if (outResetTimerRef.current === 0) {
          resetKickoff('player');
        }
        particlesRef.current.update(dt);
        draw();
        animId = requestAnimationFrame(loop);
        return;
      }

      const dCfg = diffRef.current;
      const dLevel = diffLevelRef.current;
      const actIdx = activeIdxRef.current;
      const squad = attackersRef.current;
      const p = squad[actIdx];
      const primaryMateIdx = getPassTargetIdx(actIdx);
      const mate = squad[primaryMateIdx] ?? squad[0];
      for (const att of squad) {
        if (att.stun > 0) att.stun = Math.max(0, att.stun - dt);
      }

      // 1. Player Movement (VirtualJoystick + WASD/Arrow keys — zero grid!)
      let dx = joyVecRef.current.x;
      let dy = joyVecRef.current.y;
      if (keysRef.current.left) dx -= 1;
      if (keysRef.current.right) dx += 1;
      if (keysRef.current.up) dy -= 1;
      if (keysRef.current.down) dy += 1;

      const wantsSprint = sprintingRef.current && staminaRef.current > 2;
      if (wantsSprint && (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05)) {
        staminaRef.current = Math.max(0, staminaRef.current - 34 * dt);
      } else {
        staminaRef.current = Math.min(100, staminaRef.current + 26 * dt);
      }

      hudAccum += dt;
      if (hudAccum >= 0.1) {
        hudAccum = 0;
        setStamina(Math.round(staminaRef.current));
        const nextNum = squad[getPassTargetIdx(actIdx)]?.num ?? squad[0].num;
        setPassTargetNum((prev) => (prev === nextNum ? prev : nextNum));
      }

      const inputMag = Math.hypot(dx, dy);
      if (inputMag > 0.08 && p.stun <= 0) {
        const clampedMag = Math.min(1, inputMag);
        p.dirX = dx / inputMag;
        p.dirY = dy / inputMag;
        p.moving = true;
        const speed = (wantsSprint ? 250 : 196) * clampedMag;
        p.stride += dt * (wantsSprint ? 18 : 12);
        p.x = Math.max(22, Math.min(W - 22, p.x + p.dirX * speed * dt));
        p.y = Math.max(46, Math.min(H - 46, p.y + p.dirY * speed * dt));
        if (wantsSprint && Math.random() < 0.45) {
          particlesRef.current.trail(p.x, p.y + 8, '#38BDF8', 2.5);
        }
      } else {
        p.moving = false;
      }

      // 2. Smart Teammate Positioning (Supports 2 or 3 attackers — e.g. #7, #10, and free #8 Iniesta)
      const tactic = tacticRef.current;
      for (let tIdx = 0; tIdx < squad.length; tIdx++) {
        if (tIdx === actIdx) continue;
        const tMate = squad[tIdx];
        let nearestMarker: AiPlayer | null = null;
        let nearestMarkerDist = Infinity;
        for (const ai of aiTeamRef.current) {
          const distToMate = Math.hypot(ai.x - tMate.x, ai.y - tMate.y);
          if (distToMate < nearestMarkerDist) {
            nearestMarkerDist = distToMate;
            nearestMarker = ai;
          }
        }

        const isCloselyMarked = nearestMarkerDist < 66;
        tMate.unmarking = isCloselyMarked;

        const flankSign = tIdx === 2 ? -1 : 1;
        let mateTargetX = p.x < W / 2 ? W * 0.74 : W * 0.26;
        if (squad.length > 2) {
          mateTargetX = tIdx === 2 ? W * 0.24 : W * 0.76;
          if (Math.abs(mateTargetX - p.x) < 62) {
            mateTargetX = p.x < W / 2 ? W * 0.78 : W * 0.22;
          }
        }
        let mateTargetY = H * 0.5;
        let mateSpeed = 148;

        if (b.passingTo === 'player' && b.passTargetIdx === tIdx) {
          mateTargetX = b.x + b.vx * 0.14;
          mateTargetY = b.y + b.vy * 0.14;
          mateSpeed = 188;
        } else if (b.owner === 'player') {
          if (tactic === 'possession') {
            mateTargetX =
              squad.length > 2
                ? Math.max(34, Math.min(W - 34, W * 0.5 + flankSign * 102))
                : p.x < W * 0.5
                  ? Math.min(W - 36, p.x + 115)
                  : Math.max(36, p.x - 115);
            mateTargetY = Math.max(72, Math.min(H - 72, p.y - (tIdx === 2 ? 12 : 46)));
          } else if (tactic === 'longball') {
            mateTargetX = squad.length > 2 ? (tIdx === 2 ? W * 0.24 : W * 0.76) : p.x < W * 0.5 ? W * 0.76 : W * 0.24;
            mateTargetY = Math.max(66, Math.min(148, p.y - (tIdx === 2 ? 85 : 120)));
            mateSpeed = 172;
          } else if (tactic === 'counter') {
            mateTargetX = squad.length > 2 ? (tIdx === 2 ? W * 0.2 : W * 0.8) : p.x < W * 0.5 ? W * 0.8 : W * 0.2;
            mateTargetY = Math.max(68, Math.min(H - 90, p.y - (tIdx === 2 ? 75 : 95)));
            mateSpeed = 176;
          } else {
            mateTargetX = W * 0.5 + (squad.length > 2 ? flankSign * 78 : p.x < W * 0.5 ? 64 : -64);
            mateTargetY = Math.max(66, Math.min(135, TOP_BOX_Y + (tIdx === 2 ? 22 : 8)));
          }

          if (isCloselyMarked && nearestMarker) {
            const candidates = [
              { x: W * 0.18, y: Math.max(66, mateTargetY - 40) },
              { x: W * 0.82, y: Math.max(66, mateTargetY - 40) },
              { x: W * 0.5, y: Math.max(66, Math.min(H - 80, p.y - 68)) },
              { x: tMate.x < W / 2 ? W * 0.75 : W * 0.25, y: Math.min(H - 76, p.y + 42) },
            ];
            let bestScore = -Infinity;
            for (const cand of candidates) {
              let minThreat = Infinity;
              for (const ai of aiTeamRef.current) {
                const d = Math.hypot(cand.x - ai.x, cand.y - ai.y);
                if (d < minThreat) minThreat = d;
              }
              const spacingFromP = Math.hypot(cand.x - p.x, cand.y - p.y);
              const pocketScore = minThreat + (spacingFromP > 65 ? 25 : -30);
              if (pocketScore > bestScore) {
                bestScore = pocketScore;
                mateTargetX = cand.x;
                mateTargetY = cand.y;
              }
            }
            mateSpeed = 185;
          }
        } else {
          if (tactic === 'highpress') {
            mateTargetX = Math.max(36, Math.min(W - 36, b.x + (tIdx === 2 ? -54 : tIdx === 0 ? -42 : 42)));
            mateTargetY = Math.max(76, Math.min(H - 95, b.y - 16));
          } else if (tactic === 'longball') {
            mateTargetX = W * 0.5 + (squad.length > 2 ? flankSign * 72 : p.x < W * 0.5 ? 55 : -55);
            mateTargetY = Math.min(H - 110, Math.max(145, b.y - 35));
          } else {
            mateTargetX = squad.length > 2 ? (tIdx === 2 ? W * 0.26 : W * 0.74) : Math.max(36, Math.min(W - 36, W - p.x));
            mateTargetY = Math.max(92, Math.min(H - 75, (p.y + b.y) * 0.5 + 32));
          }
        }

        const mdx = mateTargetX - tMate.x;
        const mdy = mateTargetY - tMate.y;
        const mDist = Math.hypot(mdx, mdy);
        if (mDist > 6) {
          tMate.dirX = mdx / mDist;
          tMate.dirY = mdy / mDist;
          tMate.x = Math.max(22, Math.min(W - 22, tMate.x + tMate.dirX * mateSpeed * dt));
          tMate.y = Math.max(46, Math.min(H - 46, tMate.y + tMate.dirY * mateSpeed * dt));
          tMate.moving = true;
          tMate.stride += dt * 11;
        } else {
          tMate.moving = false;
        }
      }

      // 3. Both Goalkeepers (AI Top GK + Player's Allied Bottom GK)
      const tk = topKeeperRef.current;
      if (tk.diveRecovery > 0) tk.diveRecovery = Math.max(0, tk.diveRecovery - dt);
      if (tk.reactWait > 0) tk.reactWait = Math.max(0, tk.reactWait - dt);
      const tkSpeed = Math.abs(tk.vx) * (0.72 + dCfg.aiSmartness * 0.36);
      if (b.owner === 'loose' && b.passingTo !== 'player' && b.vy < -15) {
        if (tk.reactWait <= 0 && tk.diveRecovery <= 0) {
          const tLine = Math.max(0, (b.y - tk.y) / Math.abs(b.vy));
          const predX = b.x + b.vx * tLine * Math.min(0.84, dCfg.aiSmartness);
          const targetK = Math.max(GOAL_X + 20, Math.min(GOAL_X + GOAL_W - 20, predX));
          const diff = targetK - tk.x;
          tk.dive = Math.abs(diff) > 5 ? Math.sign(diff) : 0;
          tk.x += Math.sign(diff) * Math.min(tkSpeed * 1.1 * dt, Math.abs(diff));
        }
      } else {
        tk.dive = 0;
        tk.x += Math.sign(tk.vx) * tkSpeed * 0.85 * dt;
      }
      if (tk.x < GOAL_X + 20) {
        tk.x = GOAL_X + 20;
        tk.vx = Math.abs(tk.vx);
      } else if (tk.x > GOAL_X + GOAL_W - 20) {
        tk.x = GOAL_X + GOAL_W - 20;
        tk.vx = -Math.abs(tk.vx);
      }

      const bk = botKeeperRef.current;
      if (bk.diveRecovery > 0) bk.diveRecovery = Math.max(0, bk.diveRecovery - dt);
      if (bk.reactWait > 0) bk.reactWait = Math.max(0, bk.reactWait - dt);
      const bkSpeed = Math.abs(bk.vx) * (0.72 + dCfg.aiSmartness * 0.36);
      if (b.owner === 'loose' && b.passingTo !== 'ai' && b.vy > 15) {
        if (bk.reactWait <= 0 && bk.diveRecovery <= 0) {
          const tLine = Math.max(0, (bk.y - b.y) / Math.abs(b.vy));
          const predX = b.x + b.vx * tLine * Math.min(0.84, dCfg.aiSmartness);
          const targetBK = Math.max(GOAL_X + 20, Math.min(GOAL_X + GOAL_W - 20, predX));
          const diff = targetBK - bk.x;
          bk.dive = Math.abs(diff) > 5 ? Math.sign(diff) : 0;
          bk.x += Math.sign(diff) * Math.min(bkSpeed * 1.1 * dt, Math.abs(diff));
        }
      } else {
        bk.dive = 0;
        bk.x += Math.sign(bk.vx) * bkSpeed * 0.85 * dt;
      }
      if (bk.x < GOAL_X + 20) {
        bk.x = GOAL_X + 20;
        bk.vx = Math.abs(bk.vx);
      } else if (bk.x > GOAL_X + GOAL_W - 20) {
        bk.x = GOAL_X + GOAL_W - 20;
        bk.vx = -Math.abs(bk.vx);
      }

      // 4. AI Opposition Team Behavior (Difficulty-aware Defenders + Real AI Attackers!)
      const isDifficult = dLevel === 'difficult';
      const isTerrible = dLevel === 'terrible';

      aiTeamRef.current.forEach((ai, idx) => {
        ai.phase += dt * 10;
        if (ai.tackleCd > 0) ai.tackleCd = Math.max(0, ai.tackleCd - dt);

        if (b.owner === 'ai' && b.aiCarrierIdx === idx) {
          // AI ball carrier dribbles toward player's bottom goal post!
          const goalTx = W * 0.5 + Math.sin(animClockRef.current * 2 + idx) * 32;
          const goalTy = H - 70;
          let gdx = goalTx - ai.x;
          let gdy = goalTy - ai.y;

          // Evade approaching blue presser slightly
          const distToBlue = Math.hypot(p.x - ai.x, p.y - ai.y);
          if (distToBlue < 56 && ai.y < H - 120) {
            gdx += (ai.x - p.x) * 1.1;
          }

          const glen = Math.hypot(gdx, gdy) || 1;
          const carrySpd = isTerrible ? 136 : isDifficult ? 122 : 104;
          ai.x = Math.max(24, Math.min(W - 24, ai.x + (gdx / glen) * carrySpd * dt));
          ai.y = Math.max(48, Math.min(H - 52, ai.y + (gdy / glen) * carrySpd * dt));

          // Pass forward to open AI teammate if defender/blue closes in
          if (aiActionCdRef.current <= 0 && distToBlue < 54 && aiTeamRef.current.length > 1) {
            const partnerIdx = aiTeamRef.current.findIndex(
              (o, oi) => oi !== idx && o.y > ai.y - 18
            );
            if (partnerIdx >= 0) {
              const partner = aiTeamRef.current[partnerIdx];
              b.owner = 'loose';
              b.aiCarrierIdx = null;
              b.passingTo = 'ai';
              b.passTargetIdx = partnerIdx;
              ballIgnoreRef.current = { team: 'ai', idx, timer: 0.16 };
              lastAiPassRef.current = {
                from: ai.label,
                to: partner.label,
                expiresAt: animClockRef.current + 6.5,
              };
              const pdx = partner.x - b.x;
              const pdy = partner.y - b.y;
              const plen = Math.hypot(pdx, pdy) || 1;
              b.vx = (pdx / plen) * 290;
              b.vy = (pdy / plen) * 290;
              aiActionCdRef.current = 0.85;
              sound.playKick();
              return;
            }
          }

          // Shoot at Player's Bottom Goal Post when within range!
          if (aiActionCdRef.current <= 0 && ai.y > BOT_BOX_Y - 52) {
            b.owner = 'loose';
            b.aiCarrierIdx = null;
            b.passingTo = null;
            b.passTargetIdx = null;
            ballIgnoreRef.current = { team: 'ai', idx, timer: 0.16 };
            lastAiShooterRef.current = ai.label;
            const aimX = GOAL_X + 22 + Math.random() * (GOAL_W - 44);
            const aimY = H - 14;
            const sdx = aimX - b.x;
            const sdy = aimY - b.y;
            const slen = Math.hypot(sdx, sdy) || 1;
            const shotSpd = isTerrible ? 380 : isDifficult ? 345 : 300;
            b.vx = (sdx / slen) * shotSpd;
            b.vy = (sdy / slen) * shotSpd;
            botKeeperRef.current.reactWait = Math.max(0.06, 0.2 - diffRef.current.aiSmartness * 0.12);
            aiActionCdRef.current = 1.25;
            sound.playKick();
            particlesRef.current.burst(b.x, b.y, '#EF4444', 8, 95, 0);
          }

          // Blue player cleanly steals the ball from AI carrier
          if (graceTimerRef.current <= 0 && Math.hypot(p.x - ai.x, p.y - ai.y) < 22) {
            b.owner = 'player';
            b.aiCarrierIdx = null;
            lastPlayerShooterRef.current = p.num;
            lastPlayerPassRef.current = null;
            lastAiPassRef.current = null;
            ai.tackleCd = 1.05;
            graceTimerRef.current = 0.65;
            scoreRef.current += 20;
            setScore(scoreRef.current);
            sound.playHit();
            haptics.tap();
            particlesRef.current.burst(b.x, b.y, '#38BDF8', 9, 100, 0);
            showBanner('INTERCEPTED! +20', 550);
          }
          return;
        }

        let targetX = ai.homeX;
        let targetY = ai.homeY;
        let aiSpd = 88;

        if (ai.role === 'sweeper4') {
          // Defender #4 sweeps left-to-right; off-ball returns straight to patrol line (goes forward only with ball!)
          targetX = W * 0.5 + Math.sin(animClockRef.current * 1.55) * 114;
          targetY = ai.homeY;
          aiSpd = 114;
        } else if (ai.role === 'defender') {
          if (b.owner === 'player') {
            if (isDifficult) {
              // Leave position to close & mark ball carrier, not overly aggressive
              const distCarrier = Math.hypot(p.x - ai.x, p.y - ai.y);
              if (distCarrier < 165) {
                targetX = p.x;
                targetY = p.y;
                aiSpd = 114;
              } else {
                targetX = (mate.x + W * 0.5) * 0.5;
                targetY = Math.max(95, Math.min(230, (mate.y + ai.homeY) * 0.5));
                aiSpd = 98;
              }
            } else if (isTerrible) {
              // Aggressive pressing + 1-man marking on teammate, fair speed & cooldown
              if (idx === 0) {
                targetX = p.x;
                targetY = p.y;
                aiSpd = 140;
              } else {
                const distCarrier = Math.hypot(p.x - ai.x, p.y - ai.y);
                if (distCarrier < 72) {
                  targetX = p.x;
                  targetY = p.y;
                  aiSpd = 142;
                } else {
                  targetX = mate.x;
                  targetY = mate.y - 16;
                  aiSpd = 138;
                }
              }
            } else {
              // Easy / Medium: stay mainly in patrol line
              targetX = ai.homeX + Math.sin(animClockRef.current * 1.4 + idx * 2) * 84;
              targetY = ai.homeY;
              aiSpd = dLevel === 'easy' ? 76 : 94;
            }
          } else {
            targetX = ai.homeX + (b.x - W * 0.5) * 0.35;
            targetY = ai.homeY;
            aiSpd = 95;
          }
        } else {
          // AI Attackers (#9, #14): push toward open space when AI attacks, or press midfield
          if (b.owner === 'ai') {
            targetX = idx === 2 ? W * 0.3 : W * 0.7;
            targetY = Math.min(H - 76, b.y + 72);
            aiSpd = 128;
          } else if (b.owner === 'loose') {
            targetX = b.x;
            targetY = b.y;
            aiSpd = 122;
          } else {
            targetX = (idx === 2 ? W * 0.32 : W * 0.68) + (p.x - W * 0.5) * 0.35;
            targetY = Math.max(150, Math.min(H - 125, p.y - 68));
            aiSpd = isTerrible ? 124 : isDifficult ? 108 : 88;
          }
        }

        const oppLive = lobbyMatchRef.current?.opponentLive;
        if (oppLive) {
          const mirrorX = idx === 0 ? W - oppLive.x : W - (oppLive.x2 ?? oppLive.x);
          const mirrorY = idx === 0 ? H - oppLive.y : H - (oppLive.y2 ?? oppLive.y);
          targetX = Math.max(24, Math.min(W - 24, mirrorX));
          targetY = Math.max(46, Math.min(H - 46, mirrorY));
          aiSpd = 215;
        }

        const adx = targetX - ai.x;
        const ady = targetY - ai.y;
        const aDist = Math.hypot(adx, ady);
        if (aDist > 3) {
          ai.x = Math.max(24, Math.min(W - 24, ai.x + (adx / aDist) * aiSpd * dt));
          ai.y = Math.max(54, Math.min(H - 54, ai.y + (ady / aDist) * aiSpd * dt));
        }

        // Clean AI tackle on ball carrier (NO reset back to start — AI wins possession right here!)
        if (
          b.owner === 'player' &&
          graceTimerRef.current <= 0 &&
          ai.tackleCd <= 0 &&
          Math.hypot(p.x - ai.x, p.y - ai.y) < 20
        ) {
          b.owner = 'ai';
          b.aiCarrierIdx = idx;
          b.passingTo = null;
          b.passTargetIdx = null;
          lastAiShooterRef.current = ai.label;
          lastPlayerPassRef.current = null;
          p.stun = 0.55;
          ai.tackleCd = isTerrible ? 0.95 : 1.15;
          aiActionCdRef.current = 0.45;
          sound.playHit();
          haptics.error();
          particlesRef.current.burst(b.x, b.y, '#EF4444', 10, 105, 0);
          showBanner('TACKLED! WIN IT BACK', 650);
        }
      });

      // 4B. Solid Player-to-Player & Keeper Collisions (No Ghosting Through Bodies)
      const clampOutfield = (ent: { x: number; y: number }) => {
        ent.x = Math.max(22, Math.min(W - 22, ent.x));
        ent.y = Math.max(46, Math.min(H - 46, ent.y));
      };
      const separateBodies = (
        a: { x: number; y: number },
        bEnt: { x: number; y: number },
        minDist: number,
        weightA = 0.5
      ) => {
        const dx = bEnt.x - a.x;
        const dy = bEnt.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist < minDist) {
          const nx = dist > 0.001 ? dx / dist : 1;
          const ny = dist > 0.001 ? dy / dist : 0;
          const push = minDist - dist;
          a.x -= nx * push * weightA;
          a.y -= ny * push * weightA;
          bEnt.x += nx * push * (1 - weightA);
          bEnt.y += ny * push * (1 - weightA);
        }
      };

      // Teammates (#7, #10, #8) cannot overlap
      for (let i = 0; i < squad.length; i++) {
        for (let j = i + 1; j < squad.length; j++) {
          separateBodies(squad[i], squad[j], PLAYER_R * 2, 0.5);
        }
      }
      // Opponent vs Opponent spread
      for (let i = 0; i < aiTeamRef.current.length; i++) {
        for (let j = i + 1; j < aiTeamRef.current.length; j++) {
          separateBodies(aiTeamRef.current[i], aiTeamRef.current[j], PLAYER_R * 2, 0.5);
        }
      }
      // Player squad vs Opponent squad physical collisions
      for (let i = 0; i < squad.length; i++) {
        const att = squad[i];
        for (let j = 0; j < aiTeamRef.current.length; j++) {
          const ai = aiTeamRef.current[j];
          separateBodies(att, ai, PLAYER_R * 2, 0.5);
          clampOutfield(ai);
        }
        // Keep outfield players outside goalkeeper body space
        separateBodies(tk, att, 22, 0);
        separateBodies(bk, att, 22, 0);
        clampOutfield(att);
      }
      for (let j = 0; j < aiTeamRef.current.length; j++) {
        const ai = aiTeamRef.current[j];
        separateBodies(tk, ai, 22, 0);
        separateBodies(bk, ai, 22, 0);
        clampOutfield(ai);
      }

      // 5. Continuous Ball Physics
      if (b.owner === 'player') {
        lastPlayerShooterRef.current = p.num;
        b.x = Math.max(12, Math.min(W - 12, p.x + p.dirX * 15));
        b.y = Math.max(24, Math.min(H - 24, p.y + p.dirY * 15));
        b.spin += p.moving ? 10 * dt : 0;
      } else if (b.owner === 'ai' && b.aiCarrierIdx !== null) {
        const carrier = aiTeamRef.current[b.aiCarrierIdx];
        lastAiShooterRef.current = carrier.label;
        b.x = Math.max(12, Math.min(W - 12, carrier.x));
        b.y = Math.max(24, Math.min(H - 24, carrier.y + 14));
        b.spin += 8 * dt;
      } else {
        // Loose ball or in-flight pass/shot
        if (b.passingTo === 'player' && b.passTargetIdx !== null) {
          const rec = attackersRef.current[b.passTargetIdx];
          const rdx = rec.x - b.x;
          const rdy = rec.y - b.y;
          const rDist = Math.hypot(rdx, rdy) || 1;
          const spd = Math.hypot(b.vx, b.vy);
          if (rDist < 120 && spd > 90) {
            b.vx += (rdx / rDist) * 260 * dt;
            b.vy += (rdy / rDist) * 260 * dt;
          }
        }

        const SUBSTEPS = 4;
        const subDt = dt / SUBSTEPS;
        const drag = Math.pow(b.passingTo ? 0.76 : 0.68, subDt);
        let playDone = false;

        for (let s = 0; s < SUBSTEPS && !playDone; s++) {
          b.x += b.vx * subDt;
          b.y += b.vy * subDt;
          b.vx += b.spin * 8 * subDt;
          b.vx *= drag;
          b.vy *= drag;
          b.spin *= Math.pow(0.85, subDt);

          // Top & Bottom Goalpost bounces
          const posts = [
            [GOAL_X, 20],
            [GOAL_X + GOAL_W, 20],
            [GOAL_X, H - 20],
            [GOAL_X + GOAL_W, H - 20],
          ];
          for (const [gx, gy] of posts) {
            const pdx = b.x - gx;
            const pdy = b.y - gy;
            const pdist = Math.hypot(pdx, pdy);
            if (pdist < 11 && pdist > 0.001) {
              const nx = pdx / pdist;
              const ny = pdy / pdist;
              b.x = gx + nx * 11.5;
              b.y = gy + ny * 11.5;
              const dot = b.vx * nx + b.vy * ny;
              if (dot < 0) {
                b.vx -= 1.85 * dot * nx;
                b.vy -= 1.85 * dot * ny;
                sound.playRim();
                haptics.impact();
              }
            }
          }

          // Keeper Saves & Solid Keeper-Ball Collision (Any Approach Angle)
          if (Math.abs(b.x - tk.x) < 21 && Math.abs(b.y - tk.y) < 13) {
            const awayY = b.y >= tk.y ? 1 : -1;
            b.y = tk.y + awayY * 15;
            b.vy = awayY * Math.max(130, Math.abs(b.vy) * 0.64);
            b.vx = (b.x - tk.x) * 6.5;
            b.passingTo = null;
            tk.diveRecovery = 0.65;
            aiScoreRef.current += 40;
            setAiScore(aiScoreRef.current);
            sound.playHit();
            haptics.impact();
            particlesRef.current.burst(b.x, b.y, '#F59E0B', 10, 120, 0);
            showBanner('AI KEEPER SAVE!', 550);
          }

          if (Math.abs(b.x - bk.x) < 22 && Math.abs(b.y - bk.y) < 14) {
            const awayY = b.y <= bk.y ? -1 : 1;
            b.y = bk.y + awayY * 15;
            b.vy = awayY * Math.max(130, Math.abs(b.vy) * 0.64);
            b.vx = (b.x - bk.x) * 6.5;
            b.passingTo = null;
            bk.diveRecovery = 0.55;
            scoreRef.current += 25;
            setScore(scoreRef.current);
            sound.playHit();
            haptics.tap();
            particlesRef.current.burst(b.x, b.y, '#38BDF8', 10, 120, 0);
            showBanner('GREAT SAVE! +25', 550);
          }

          // AI Goal Scored (Top Post) -> Player Team Goal!
          if (b.y <= 20 && b.x >= GOAL_X + 4 && b.x <= GOAL_X + GOAL_W - 4) {
            goalsRef.current += 1;
            const scorerNum = lastPlayerShooterRef.current;
            const passRec = lastPlayerPassRef.current;
            const assistNum =
              passRec &&
              passRec.expiresAt >= animClockRef.current &&
              passRec.to === scorerNum &&
              passRec.from !== scorerNum
                ? passRec.from
                : null;
            const scorerName = getRosterName(scorerNum, rosterRef.current);
            const assistName = assistNum ? getRosterName(assistNum, rosterRef.current) : null;
            const cornerBonus = b.x <= GOAL_X + 34 || b.x >= GOAL_X + GOAL_W - 34 ? 40 : 0;
            const assistBonus = assistNum || assistTimerRef.current > 0 ? 35 : 0;
            const pts = 120 + goalsRef.current * 20 + cornerBonus + assistBonus;
            scoreRef.current += pts;
            const ev: GoalEvent = {
              team: 'player',
              scorer: scorerNum,
              scorerName,
              assist: assistNum,
              assistName,
              elapsed: MATCH_SECONDS - timeLeftRef.current,
            };
            goalEventsRef.current = [...goalEventsRef.current, ev];
            setGoalEvents(goalEventsRef.current);
            setGoals(goalsRef.current);
            setScore(scoreRef.current);
            topNetShakeRef.current = 0.45;
            assistTimerRef.current = 0;
            particlesRef.current.confetti(b.x, 18, 28);
            particlesRef.current.popup(b.x, 42, `#${scorerNum} ${scorerName}! +${pts}`, '#FDE047');
            sound.playCrowdCheer('goal');
            haptics.win();
            showBanner(
              assistNum
                ? `#${scorerNum} ${scorerName} GOAL! (Ast ${assistName})`
                : cornerBonus > 0
                  ? `#${scorerNum} ${scorerName} TOP CORNER! +40`
                  : `#${scorerNum} ${scorerName} GOAL!`,
              1050
            );
            resetKickoff('ai');
            playDone = true;
            break;
          }

          // AI Scores on Player's Bottom Goal Post!
          if (b.y >= H - 20 && b.x >= GOAL_X + 4 && b.x <= GOAL_X + GOAL_W - 4) {
            aiGoalsRef.current += 1;
            aiScoreRef.current += 120;
            const scorerNum = lastAiShooterRef.current;
            const aiPassRec = lastAiPassRef.current;
            const assistNum =
              aiPassRec &&
              aiPassRec.expiresAt >= animClockRef.current &&
              aiPassRec.to === scorerNum &&
              aiPassRec.from !== scorerNum
                ? aiPassRec.from
                : null;
            const scorerName = getRosterName(scorerNum, rosterRef.current);
            const assistName = assistNum ? getRosterName(assistNum, rosterRef.current) : null;
            const ev: GoalEvent = {
              team: 'ai',
              scorer: scorerNum,
              scorerName,
              assist: assistNum,
              assistName,
              elapsed: MATCH_SECONDS - timeLeftRef.current,
            };
            goalEventsRef.current = [...goalEventsRef.current, ev];
            setGoalEvents(goalEventsRef.current);
            setAiGoals(aiGoalsRef.current);
            setAiScore(aiScoreRef.current);
            botNetShakeRef.current = 0.45;
            particlesRef.current.burst(b.x, H - 18, '#EF4444', 20, 130, 0);
            particlesRef.current.popup(b.x, H - 40, `#${scorerNum} ${scorerName}!`, '#F87171');
            sound.playError();
            haptics.error();
            showBanner(
              assistNum
                ? `#${scorerNum} ${scorerName} (Ast ${assistName})`
                : `#${scorerNum} ${scorerName} SCORED!`,
              1050
            );
            resetKickoff('player');
            playDone = true;
            break;
          }

          // Sideline bounce + Endline bounce/wide
          if (b.x < 14) {
            b.x = 14;
            b.vx = Math.abs(b.vx) * 0.72;
            sound.playRim();
          } else if (b.x > W - 14) {
            b.x = W - 14;
            b.vx = -Math.abs(b.vx) * 0.72;
            sound.playRim();
          }
          if (b.y < 14 && (b.x < GOAL_X + 4 || b.x > GOAL_X + GOAL_W - 4)) {
            b.y = 14;
            b.vy = Math.abs(b.vy) * 0.35;
            b.passingTo = null;
          } else if (b.y > H - 14 && (b.x < GOAL_X + 4 || b.x > GOAL_X + GOAL_W - 4)) {
            b.y = H - 14;
            b.vy = -Math.abs(b.vy) * 0.35;
            b.passingTo = null;
          }

          // Reception & Solid Ball-Player Collisions (Blue Squad)
          const spd = Math.hypot(b.vx, b.vy);
          const deflectBallOffBody = (bx: number, by: number, rest = 0.62) => {
            const dx = b.x - bx;
            const dy = b.y - by;
            const d = Math.hypot(dx, dy);
            const minD = PLAYER_R + BALL_R;
            if (d >= minD || d <= 0.001) return false;
            const nx = dx / d;
            const ny = dy / d;
            b.x = bx + nx * (minD + 0.5);
            b.y = by + ny * (minD + 0.5);
            const dot = b.vx * nx + b.vy * ny;
            if (dot < 0) {
              b.vx -= (1 + rest) * dot * nx;
              b.vy -= (1 + rest) * dot * ny;
            }
            b.passingTo = null;
            b.passTargetIdx = null;
            return true;
          };

          if (b.passingTo === 'player' && b.passTargetIdx !== null && b.passTargetIdx < squad.length) {
            const recIdx = b.passTargetIdx;
            const rec = squad[recIdx];
            if (Math.hypot(rec.x - b.x, rec.y - b.y) < 22) {
              activeIdxRef.current = recIdx;
              setActiveNum(rec.num);
              b.owner = 'player';
              b.passingTo = null;
              b.passTargetIdx = null;
              b.vx = 0;
              b.vy = 0;
              haptics.tap();
              particlesRef.current.burst(b.x, b.y, '#38BDF8', 7, 80, 0);
              playDone = true;
              break;
            }
          }

          for (let idx = 0; idx < squad.length; idx++) {
            const att = squad[idx];
            if (
              ballIgnoreRef.current.team === 'player' &&
              ballIgnoreRef.current.idx === idx &&
              ballIgnoreRef.current.timer > 0
            ) {
              continue;
            }
            const dist = Math.hypot(att.x - b.x, att.y - b.y);
            if (dist < PLAYER_R + BALL_R + 1) {
              if (spd < 235 && att.stun <= 0 && b.passingTo !== 'ai') {
                activeIdxRef.current = idx;
                setActiveNum(att.num);
                b.owner = 'player';
                b.passingTo = null;
                b.passTargetIdx = null;
                b.vx = 0;
                b.vy = 0;
                playDone = true;
                break;
              } else if (deflectBallOffBody(att.x, att.y, 0.58)) {
                sound.playHit();
                haptics.impact();
                particlesRef.current.burst(b.x, b.y, '#38BDF8', 6, 85, 0);
              }
            }
          }

          // Reception, Interception & Body-Block Collision (Red AI Team)
          if (!playDone) {
            for (let aiIdx = 0; aiIdx < aiTeamRef.current.length; aiIdx++) {
              const ai = aiTeamRef.current[aiIdx];
              if (
                ballIgnoreRef.current.team === 'ai' &&
                ballIgnoreRef.current.idx === aiIdx &&
                ballIgnoreRef.current.timer > 0
              ) {
                continue;
              }
              const dist = Math.hypot(ai.x - b.x, ai.y - b.y);
              if (b.passingTo === 'ai' && b.passTargetIdx === aiIdx && dist < 21) {
                b.owner = 'ai';
                b.aiCarrierIdx = aiIdx;
                b.passingTo = null;
                b.passTargetIdx = null;
                b.vx = 0;
                b.vy = 0;
                playDone = true;
                break;
              } else if (dist < PLAYER_R + BALL_R) {
                if (ai.tackleCd <= 0 && b.passingTo !== 'ai' && spd < 255) {
                  b.owner = 'ai';
                  b.aiCarrierIdx = aiIdx;
                  b.passingTo = null;
                  b.passTargetIdx = null;
                  b.vx = 0;
                  b.vy = 0;
                  sound.playHit();
                  haptics.tick();
                  playDone = true;
                  break;
                } else if (deflectBallOffBody(ai.x, ai.y, 0.62)) {
                  sound.playHit();
                  haptics.impact();
                  particlesRef.current.burst(b.x, b.y, '#F87171', 7, 95, 0);
                  if (spd > 280) showBanner('BLOCKED!', 500);
                }
              }
            }
          }
        }

        if (!playDone) {
          particlesRef.current.trail(b.x, b.y, '#E2E8F0', 3.0);
        }
      }

      b.x = Math.max(10, Math.min(W - 10, b.x));
      b.y = Math.max(8, Math.min(H - 8, b.y));

      if (lobbyMatchRef.current) {
        const a0 = attackersRef.current[0];
        const a1 = attackersRef.current[1];
        reportLobbyLive({
          x: Math.round(a0.x),
          y: Math.round(a0.y),
          x2: Math.round(a1.x),
          y2: Math.round(a1.y),
          bx: Math.round(b.x),
          by: Math.round(b.y),
          p: activeIdxRef.current,
          s: goalsRef.current,
        });
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, gameState, getPassTargetIdx, reportLobbyLive, resetKickoff, showBanner]);

  useEffect(() => {
    const clearHeld = () => {
      keysRef.current = { up: false, down: false, left: false, right: false };
      sprintPointersRef.current.clear();
      sprintingRef.current = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if ((e.key === 'q' || e.key === 'Q') && !e.repeat) {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        keysRef.current.up = true;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        keysRef.current.down = true;
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        keysRef.current.left = true;
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        keysRef.current.right = true;
      } else if (e.key === 'a' || e.key === 'A') {
        sprintingRef.current = true;
      } else if ((e.key === 'w' || e.key === 'W') && !e.repeat) {
        e.preventDefault();
        cycleTactic();
      } else if ((e.key === 'x' || e.key === 'X') && !e.repeat) {
        e.preventDefault();
        passOrSwitch();
      } else if ((e.key === 'z' || e.key === 'Z') && !e.repeat) {
        e.preventDefault();
        shootOrTackle();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') keysRef.current.up = false;
      if (e.key === 'ArrowDown') keysRef.current.down = false;
      if (e.key === 'ArrowLeft') keysRef.current.left = false;
      if (e.key === 'ArrowRight') keysRef.current.right = false;
      if (e.key === 'a' || e.key === 'A') sprintingRef.current = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearHeld);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearHeld);
    };
  }, [cycleTactic, passOrSwitch, shootOrTackle, togglePause]);

  const handleDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING' || outResetTimerRef.current > 0) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * W;
    const ty = ((e.clientY - rect.top) / rect.height) * H;
    const p = attackersRef.current[activeIdxRef.current];
    if (p.stun > 0) return;
    const dx = tx - p.x;
    const dy = ty - p.y;
    const len = Math.hypot(dx, dy);
    if (len > 4) {
      p.dirX = dx / len;
      p.dirY = dy / len;
      p.moving = true;
      p.stride += 0.35;
      p.x = Math.max(22, Math.min(W - 22, p.x + dx * 0.28));
      p.y = Math.max(46, Math.min(H - 46, p.y + dy * 0.28));
      if (ballRef.current.owner === 'player') {
        ballRef.current.x = Math.max(12, Math.min(W - 12, p.x + p.dirX * 15));
        ballRef.current.y = Math.max(24, Math.min(H - 24, p.y + p.dirY * 15));
      }
    }
  };

  const currentTactic = TACTICS[tacticIdx];

  return (
    <GameLayout
      gameId="goalrush"
      gameState={gameState}
      score={score}
      gameScoreLabel={`${goals}-${aiGoals}`}
      aiScore={tournamentMatch ? aiScore : undefined}
      tournamentOutcome={
        tournamentMatch
          ? goals > aiGoals
            ? 'player'
            : goals < aiGoals
              ? 'ai'
              : score > aiScore
                ? 'player'
                : score < aiScore
                  ? 'ai'
                  : 'draw'
          : undefined
      }
      won={goals > aiGoals || (goals >= 2 && goals === aiGoals)}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      endExtraContent={
        <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/75 border border-slate-200 dark:border-slate-700/70 p-3 text-left space-y-2.5">
          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-sky-600 dark:text-sky-400">Your Squad</span>
            <span className="px-2.5 py-0.5 rounded-lg bg-slate-900 text-white font-mono tabular-nums">
              {goals} – {aiGoals}
            </span>
            <span className="text-rose-600 dark:text-rose-400">Opponents</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-[11px] leading-snug">
            <div className="space-y-1">
              {goalEvents.filter((g) => g.team === 'player').length === 0 ? (
                <p className="text-slate-400">No goals scored</p>
              ) : (
                goalEvents
                  .filter((g) => g.team === 'player')
                  .map((g, i) => (
                    <p key={i} className="font-mono text-slate-700 dark:text-slate-200">
                      ⚽ <span className="font-bold text-sky-600 dark:text-sky-300">#{g.scorer} {g.scorerName}</span>
                      {g.assist ? (
                        <span className="text-slate-400 block sm:inline"> (Ast #{g.assist} {g.assistName})</span>
                      ) : null}
                    </p>
                  ))
              )}
            </div>
            <div className="space-y-1 text-right">
              {goalEvents.filter((g) => g.team === 'ai').length === 0 ? (
                <p className="text-slate-400">Clean sheet</p>
              ) : (
                goalEvents
                  .filter((g) => g.team === 'ai')
                  .map((g, i) => (
                    <p key={i} className="font-mono text-slate-700 dark:text-slate-200">
                      <span className="font-bold text-rose-600 dark:text-rose-300">#{g.scorer} {g.scorerName}</span> ⚽
                      {g.assist ? (
                        <span className="text-slate-400 block sm:inline"> (Ast #{g.assist} {g.assistName})</span>
                      ) : null}
                    </p>
                  ))
              )}
            </div>
          </div>
        </div>
      }
      extraHud={
        <div className="flex items-center gap-3">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Match</p>
            <p className="font-mono text-sm font-bold tabular-nums">
              <span className="text-emerald-500">{goals}</span>
              <span className="text-slate-400 mx-1">–</span>
              <span className="text-rose-500">{aiGoals}</span>
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Active</p>
            <p className="font-mono text-xs sm:text-sm font-bold text-sky-400 truncate max-w-[92px]">
              #{activeNum} {getRosterName(activeNum, roster)}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Time</p>
            <p className="font-mono text-base font-bold tabular-nums">{timeLeft}s</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2 min-h-0">
        <div className="relative rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl shrink min-h-0">
          <canvas
            ref={canvasRef}
            onPointerDown={handleDrag}
            onPointerMove={handleDrag}
            className="block w-auto h-auto max-h-[calc(100dvh-250px)] max-w-[360px] aspect-[360/430] rounded-xl touch-none"
          />
          {banner && (
            <div className="pointer-events-none absolute top-2.5 inset-x-0 flex justify-center">
              <span className="px-3.5 py-1 rounded-xl bg-slate-950/90 border border-emerald-400/50 font-display text-xs sm:text-sm font-extrabold text-white shadow-xl animate-arcade-pop">
                {banner}
              </span>
            </div>
          )}
        </div>

        <div className="w-full max-w-[360px] flex items-center gap-2.5 text-xs">
          <span className="font-medium text-slate-500 dark:text-slate-400">Sprint</span>
          <div className="flex-1 h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-sky-500 transition-all duration-100"
              style={{ width: `${stamina}%` }}
            />
          </div>
          <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
            {stamina}%
          </span>
        </div>

        <div className="w-full max-w-[360px] flex items-center justify-between gap-2.5 touch-none">
          <VirtualJoystick
            size={110}
            label="Dribble"
            onChange={(vec) => {
              joyVecRef.current = vec;
            }}
          />

          <div className="flex-1 flex flex-col gap-2 touch-none">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  passOrSwitch();
                }}
                onContextMenu={(e) => e.preventDefault()}
                className="min-h-[50px] rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg cursor-pointer touch-none"
              >
                <Forward className="w-4 h-4 shrink-0" />
                <span>Pass #{passTargetNum}</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  shootOrTackle();
                }}
                onContextMenu={(e) => e.preventDefault()}
                className="min-h-[50px] rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/25 cursor-pointer touch-none"
              >
                <CircleDot className="w-4 h-4 shrink-0" />
                <span>Shoot / Press</span>
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  sprintPointersRef.current.add(e.pointerId);
                  sprintingRef.current = true;
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                  haptics.tap();
                }}
                onPointerUp={(e) => {
                  sprintPointersRef.current.delete(e.pointerId);
                  sprintingRef.current = sprintPointersRef.current.size > 0;
                }}
                onPointerCancel={(e) => {
                  sprintPointersRef.current.delete(e.pointerId);
                  sprintingRef.current = sprintPointersRef.current.size > 0;
                }}
                onLostPointerCapture={(e) => {
                  sprintPointersRef.current.delete(e.pointerId);
                  sprintingRef.current = sprintPointersRef.current.size > 0;
                }}
                onContextMenu={(e) => e.preventDefault()}
                className="min-h-[42px] rounded-xl bg-sky-600 hover:bg-sky-500 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none"
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>Sprint</span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  cycleTactic();
                }}
                onContextMenu={(e) => e.preventDefault()}
                title="Tap to switch team tactics (or press W)"
                className="min-h-[42px] px-2 rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 active:scale-95 text-slate-900 dark:text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer touch-none"
              >
                <Compass className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">{currentTactic.short}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
