import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Heart,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { HoldButton } from '../../utils/multiTouch';
import { ParticleSystem } from '../../utils/particles';
import { createSeededRng } from '../../utils/seededRng';
import { sound } from '../../utils/sound';
import { ControlModeToggle, JoystickVector, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 350;
const MAX_LEVEL = 10;
const PLAYER_R = 12;

type EnemyKind = 'grunt' | 'dasher' | 'tank' | 'boss';

interface Enemy {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  speed: number;
  kind: EnemyKind;
  color: string;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: 'player' | 'ai' | 'opp';
}

interface Pickup {
  x: number;
  y: number;
  kind: 'heal' | 'rapid';
  ttl: number;
}

function getWaveConfig(level: number): { total: number; interval: number; hasBoss: boolean } {
  return {
    total: 6 + level * 3,
    interval: Math.max(0.45, 1.35 - level * 0.085),
    hasBoss: level === 5 || level === 10,
  };
}

export function PistolHeroGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const isTourneyRef = useRef(Boolean(tournamentMatch) && !lobbyMatch);
  isTourneyRef.current = Boolean(tournamentMatch) && !lobbyMatch;
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const opponentNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  opponentNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [startLevel, setStartLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [hp, setHp] = useState(4);
  const [level, setLevel] = useState(1);
  const allowAutoFire = (diffCfg.level === 'easy' || diffCfg.level === 'medium') && level < 9;
  const [autoFire, setAutoFire] = useState(true);
  const [wonAll, setWonAll] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerRef = useRef({ x: W / 2 - 28, y: H / 2, angle: 0, invuln: 0, muzzle: 0, stride: 0, moving: false });
  const oppHeroRef = useRef({
    x: W / 2 + 28,
    y: H / 2,
    targetX: W / 2 + 28,
    targetY: H / 2,
    angle: Math.PI,
    invuln: 0,
    muzzle: 0,
    stride: 0,
    moving: false,
    alive: true,
    lastShotSeq: 0,
  });
  const aiHeroRef = useRef({
    x: W / 2 + 28,
    y: H / 2,
    angle: Math.PI,
    hp: 4,
    invuln: 0,
    muzzle: 0,
    stride: 0,
    moving: false,
    cooldown: 0,
    rapidTimer: 0,
    alive: true,
  });
  const rngRef = useRef<() => number>(Math.random);
  const shotSeqRef = useRef(0);

  const enemiesRef = useRef<Enemy[]>([]);
  const bulletsRef = useRef<Bullet[]>([]);
  const pickupsRef = useRef<Pickup[]>([]);
  const particlesRef = useRef(new ParticleSystem());
  const dirsRef = useRef({ up: false, down: false, left: false, right: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const playerVelRef = useRef({ vx: 0, vy: 0 });
  const autoFireRef = useRef(true);
  const rapidTimerRef = useRef(0);
  const fireCooldownRef = useRef(0);
  const aiWaypointRef = useRef({ x: W * 0.72, y: H * 0.3, timer: 1.8 });

  const levelRef = useRef(1);
  const spawnedCountRef = useRef(0);
  const waveTotalRef = useRef(9);
  const spawnTimerRef = useRef(0.5);
  const bossSpawnedRef = useRef(false);

  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const hpRef = useRef(4);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;
  autoFireRef.current = allowAutoFire && autoFire && levelRef.current < 9;

  const oppLive = lobbyMatch?.opponentLive ?? null;
  const oppFinished = lobbyMatch?.opponentFinished ?? false;

  useEffect(() => {
    if (!lobbyMatch) return;
    const opp = oppHeroRef.current;
    if (oppFinished) {
      opp.alive = false;
    }
    if (!oppLive) return;
    opp.targetX = Math.max(PLAYER_R + 4, Math.min(W - PLAYER_R - 4, oppLive.x));
    opp.targetY = Math.max(PLAYER_R + 4, Math.min(H - PLAYER_R - 4, oppLive.y));
    const oppAng = ((oppLive.x2 ?? 0) / 100);
    opp.angle = oppAng;
    opp.alive = oppLive.p !== 0 && !oppFinished;
    const seq = Math.round(oppLive.y2 ?? 0);
    if (seq !== opp.lastShotSeq && seq > 0 && opp.alive) {
      opp.lastShotSeq = seq;
      opp.muzzle = 0.08;
      bulletsRef.current.push({
        x: opp.x + Math.cos(oppAng) * 18,
        y: opp.y + Math.sin(oppAng) * 18,
        vx: Math.cos(oppAng) * 420,
        vy: Math.sin(oppAng) * 420,
        owner: 'opp',
      });
    }
  }, [lobbyMatch, oppFinished, oppLive]);

  const spawnEnemy = useCallback((lvl: number, forceBoss = false) => {
    const rng = rngRef.current;
    const edge = Math.floor(rng() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) {
      x = rng() * W;
      y = -18;
    } else if (edge === 1) {
      x = W + 18;
      y = rng() * H;
    } else if (edge === 2) {
      x = rng() * W;
      y = H + 18;
    } else {
      x = -18;
      y = rng() * H;
    }

    const spdScale = diffRef.current.speedScale;
    if (forceBoss) {
      const bossHp = lvl === 10 ? 24 : 14;
      enemiesRef.current.push({
        x,
        y,
        r: 20,
        hp: bossHp,
        maxHp: bossHp,
        speed: (44 + lvl * 2) * (0.85 + spdScale * 0.2),
        kind: 'boss',
        color: '#E11D48',
      });
      return;
    }

    const roll = rng();
    if (lvl >= 3 && roll < 0.24) {
      const tankHp = 3 + Math.floor(lvl / 4);
      enemiesRef.current.push({
        x,
        y,
        r: 14,
        hp: tankHp,
        maxHp: tankHp,
        speed: (48 + lvl * 3) * (0.85 + spdScale * 0.2),
        kind: 'tank',
        color: '#A855F7',
      });
    } else if (lvl >= 2 && roll < 0.56) {
      enemiesRef.current.push({
        x,
        y,
        r: 9.5,
        hp: 1,
        maxHp: 1,
        speed: (82 + lvl * 4.5) * (0.82 + spdScale * 0.22),
        kind: 'dasher',
        color: '#FB923C',
      });
    } else {
      const gruntHp = lvl >= 6 ? 2 : 1;
      enemiesRef.current.push({
        x,
        y,
        r: 11,
        hp: gruntHp,
        maxHp: gruntHp,
        speed: (60 + lvl * 3.8) * (0.84 + spdScale * 0.2),
        kind: 'grunt',
        color: '#F43F5E',
      });
    }
  }, []);

  const shootPistol = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (fireCooldownRef.current > 0) return;

    const p = playerRef.current;
    let aimAngle = p.angle;
    let bestDist = Infinity;
    for (const e of enemiesRef.current) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < bestDist) {
        bestDist = d;
        aimAngle = Math.atan2(e.y - p.y, e.x - p.x);
      }
    }
    p.angle = aimAngle;
    p.muzzle = 0.08;

    const speed = 420;
    const muzzleX = p.x + Math.cos(aimAngle) * 18;
    const muzzleY = p.y + Math.sin(aimAngle) * 18;
    bulletsRef.current.push({
      x: muzzleX,
      y: muzzleY,
      vx: Math.cos(aimAngle) * speed,
      vy: Math.sin(aimAngle) * speed,
      owner: 'player',
    });

    fireCooldownRef.current = rapidTimerRef.current > 0 ? 0.14 : 0.28;
    if (isLobbyRef.current) {
      shotSeqRef.current = (shotSeqRef.current % 900) + 1;
      const normAng = ((aimAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      reportLobbyLive(
        {
          x: Math.round(p.x),
          y: Math.round(p.y),
          x2: Math.round(normAng * 100),
          y2: shotSeqRef.current,
          p: Math.max(1, hpRef.current),
          s: levelRef.current,
          t: scoreRef.current,
        },
        true
      );
    }
    sound.playLaser();
    haptics.tap();
  }, [reportLobbyLive]);

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      if (isLobbyRef.current) {
        const p = playerRef.current;
        const normAng = ((p.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        reportLobbyLive(
          {
            x: Math.round(p.x),
            y: Math.round(p.y),
            x2: Math.round(normAng * 100),
            y2: shotSeqRef.current,
            p: 0,
            s: levelRef.current,
            t: scoreRef.current,
          },
          true
        );
      }
      setWonAll(won);
      if (won) {
        sound.playWin();
        sound.playCrowdCheer('win');
      } else {
        sound.playGameOver();
      }

      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'pistolhero',
        score: scoreRef.current,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRewardSummary(summary);
    },
    [recordGameSession, reportLobbyLive]
  );

  const drawHero = (
    ctx: CanvasRenderingContext2D,
    hero: { x: number; y: number; angle: number; invuln: number; muzzle: number; stride: number; moving: boolean },
    bodyColor: string,
    strokeColor: string,
    footColor: string,
    label?: string,
    dimmed = false,
    hpRatio = 1
  ) => {
    ctx.save();
    ctx.translate(hero.x, hero.y);
    if (dimmed) ctx.globalAlpha = 0.35;
    else if (hero.invuln > 0 && Math.floor(hero.invuln * 15) % 2 === 0) ctx.globalAlpha = 0.48;

    // Ground contact shadow & tactical aura ring
    ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = strokeColor;
    ctx.globalAlpha *= 0.4;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_R + 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.08, hpRatio));
    ctx.stroke();
    ctx.globalAlpha = dimmed ? 0.35 : hero.invuln > 0 && Math.floor(hero.invuln * 15) % 2 === 0 ? 0.48 : 1;

    ctx.save();
    ctx.rotate(hero.angle);

    // Subtle aiming laser line
    ctx.strokeStyle = strokeColor;
    ctx.globalAlpha *= 0.28;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(54, 0);
    ctx.stroke();
    ctx.globalAlpha = dimmed ? 0.35 : hero.invuln > 0 && Math.floor(hero.invuln * 15) % 2 === 0 ? 0.48 : 1;

    // Animated tactical boots
    const step = hero.moving ? Math.sin(hero.stride) * 5.2 : 0;
    ctx.fillStyle = footColor;
    ctx.beginPath();
    ctx.roundRect(step - 4, -12, 8, 4.5, 2);
    ctx.roundRect(-step - 4, 7.5, 8, 4.5, 2);
    ctx.fill();

    // Armored shoulder pauldrons & chest rig
    ctx.fillStyle = footColor;
    ctx.beginPath();
    ctx.roundRect(-8, -11.5, 13, 23, 5);
    ctx.fill();

    // Forward weapon arm + Rail Pistol
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(2, -4, 19, 8, 2.5);
    ctx.fill();
    ctx.fillStyle = '#94A3B8';
    ctx.beginPath();
    ctx.roundRect(7, -3, 14, 6, 2);
    ctx.fill();
    ctx.fillStyle = strokeColor;
    ctx.fillRect(10, -1.2, 8, 2.4);
    ctx.fillStyle = '#E2E8F0';
    ctx.fillRect(20, -2, 4, 4);

    if (hero.muzzle > 0) {
      const flare = ctx.createRadialGradient(26, 0, 1, 26, 0, 10);
      flare.addColorStop(0, '#FFFFFF');
      flare.addColorStop(0.45, '#FDE047');
      flare.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.arc(26, 0, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Armored torso & combat helmet
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_R - 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Visor optics
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(1, -6.5, 8.5, 13, 4);
    ctx.fill();
    ctx.fillStyle = strokeColor;
    ctx.beginPath();
    ctx.roundRect(3.5, -5, 4.5, 10, 2.2);
    ctx.fill();

    ctx.restore();

    if (label) {
      ctx.font = 'bold 8.5px monospace';
      ctx.textAlign = 'center';
      const tw = ctx.measureText(label).width + 10;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.beginPath();
      ctx.roundRect(-tw / 2, -28, tw, 13, 4);
      ctx.fill();
      ctx.strokeStyle = dimmed ? '#64748B' : strokeColor;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = dimmed ? '#94A3B8' : '#FFFFFF';
      ctx.fillText(label, 0, -18.5);
    }

    ctx.restore();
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

    // Arena Background
    ctx.fillStyle = '#070B18';
    ctx.fillRect(0, 0, W, H);
    const spot = ctx.createRadialGradient(W * 0.5, H * 0.5, 16, W * 0.5, H * 0.5, 210);
    spot.addColorStop(0, 'rgba(37, 99, 235, 0.16)');
    spot.addColorStop(1, 'rgba(7, 11, 24, 0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = 'rgba(59, 130, 246, 0.09)';
    ctx.lineWidth = 1;
    for (let x = 28; x < W; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 28; y < H; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Pickups (blink rapidly in the last 2.8s before expiring)
    const nowMs = performance.now();
    for (const pk of pickupsRef.current) {
      const expiring = pk.ttl <= 2.8;
      const blinkFreq = pk.ttl <= 1.2 ? 0.032 : 0.018;
      const blinkOn = !expiring || Math.sin(nowMs * blinkFreq) > 0;
      if (expiring) {
        const ringAlpha = blinkOn ? 0.85 : 0.25;
        ctx.strokeStyle = pk.kind === 'heal'
          ? `rgba(16, 185, 129, ${ringAlpha})`
          : `rgba(250, 204, 21, ${ringAlpha})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.05, pk.ttl / 2.8));
        ctx.stroke();
      }
      if (!blinkOn) {
        ctx.save();
        ctx.globalAlpha = 0.25;
      }
      ctx.fillStyle = pk.kind === 'heal' ? '#10B981' : '#FACC15';
      ctx.beginPath();
      ctx.roundRect(pk.x - 9, pk.y - 9, 18, 18, 5);
      ctx.fill();
      ctx.fillStyle = '#06111B';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pk.kind === 'heal' ? '+' : '⚡', pk.x, pk.y + 0.5);
      if (!blinkOn) {
        ctx.restore();
      }
    }

    // Bullets
    for (const b of bulletsRef.current) {
      const oppColor = lobbyRoleRef.current === 'guest' ? '#60A5FA' : '#F87171';
      ctx.fillStyle =
        b.owner === 'opp'
          ? oppColor
          : b.owner === 'ai'
            ? '#C084FC'
            : rapidTimerRef.current > 0
              ? '#38BDF8'
              : '#FACC15';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Enemies with animated pulse
    const nowPulse = performance.now() * 0.008;
    for (const e of enemiesRef.current) {
      const bob = Math.sin(nowPulse + e.x * 0.1) * 1.4;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y + bob, e.r, 0, Math.PI * 2);
      ctx.fill();

      if (e.kind === 'boss') {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (e.kind === 'tank') {
        ctx.strokeStyle = '#E9D5FF';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(e.x - e.r * 0.3, e.y - 2 + bob, 2, 0, Math.PI * 2);
      ctx.arc(e.x + e.r * 0.3, e.y - 2 + bob, 2, 0, Math.PI * 2);
      ctx.fill();

      if (e.maxHp > 1) {
        const bw = e.r * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - bw / 2, e.y - e.r - 7 + bob, bw, 3.5);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(e.x - bw / 2, e.y - e.r - 7 + bob, bw * (e.hp / e.maxHp), 3.5);
      }
    }

    particlesRef.current.draw(ctx);

    // Same-map Opponent Operator in Lobby Mode (Blue = Host, Red = Challenger) OR AI Hunter in Tournament
    if (isLobbyRef.current) {
      const opp = oppHeroRef.current;
      const oppIsHost = lobbyRoleRef.current === 'guest';
      const shortTag = opponentNameRef.current.slice(0, 7).toUpperCase();
      drawHero(
        ctx,
        opp,
        oppIsHost ? '#2563EB' : '#DC2626',
        oppIsHost ? '#93C5FD' : '#FCA5A5',
        oppIsHost ? '#1E40AF' : '#991B1B',
        opp.alive ? shortTag : `${shortTag} KO`,
        !opp.alive,
        opp.alive ? 1 : 0.1
      );
    } else if (isTourneyRef.current) {
      const ai = aiHeroRef.current;
      drawHero(
        ctx,
        ai,
        '#9333EA',
        '#E9D5FF',
        '#581C87',
        ai.alive ? 'AI' : 'AI KO',
        !ai.alive,
        Math.max(0.1, ai.hp / 4)
      );
    }

    // Local Player Operator (Blue = Host, Red = Challenger in Lobby)
    const myIsRed = isLobbyRef.current && lobbyRoleRef.current === 'guest';
    drawHero(
      ctx,
      playerRef.current,
      myIsRed ? '#DC2626' : '#2563EB',
      myIsRed ? '#FCA5A5' : '#93C5FD',
      myIsRed ? '#991B1B' : '#1E40AF',
      isLobbyRef.current || isTourneyRef.current ? 'YOU' : undefined,
      false,
      Math.max(0.1, hpRef.current / 4)
    );
  }, []);

  const setupWave = useCallback((lvl: number) => {
    const cfg = getWaveConfig(lvl);
    levelRef.current = lvl;
    waveTotalRef.current = cfg.total;
    spawnedCountRef.current = 0;
    spawnTimerRef.current = 0.4;
    bossSpawnedRef.current = false;
    setLevel(lvl);
    if (lvl >= 9) {
      particlesRef.current.popup(W / 2, H / 2 - 42, 'WAVE 9+: MANUAL AIM ONLY!', '#F43F5E');
    }
  }, []);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:pistol:${lobbyMatch.matchRound}`)
      : Math.random;
    shotSeqRef.current = 0;

    const multi = Boolean(lobbyMatch) || isTourneyRef.current;
    const isHost = !lobbyMatch || lobbyMatch.role === 'host';
    playerRef.current = {
      x: multi ? (isHost ? W / 2 - 36 : W / 2 + 36) : W / 2,
      y: H / 2,
      angle: isHost ? 0 : Math.PI,
      invuln: 0,
      muzzle: 0,
      stride: 0,
      moving: false,
    };
    oppHeroRef.current = {
      x: isHost ? W / 2 + 36 : W / 2 - 36,
      y: H / 2,
      targetX: isHost ? W / 2 + 36 : W / 2 - 36,
      targetY: H / 2,
      angle: isHost ? Math.PI : 0,
      invuln: 0,
      muzzle: 0,
      stride: 0,
      moving: false,
      alive: true,
      lastShotSeq: 0,
    };
    aiHeroRef.current = {
      x: W / 2 + 34,
      y: H / 2,
      angle: Math.PI,
      hp: 4,
      invuln: 0,
      muzzle: 0,
      stride: 0,
      moving: false,
      cooldown: 0.3,
      rapidTimer: 0,
      alive: true,
    };
    enemiesRef.current = [];
    bulletsRef.current = [];
    pickupsRef.current = [];
    particlesRef.current.clear();
    rapidTimerRef.current = 0;
    fireCooldownRef.current = 0;
    aiWaypointRef.current = { x: W * 0.72, y: H * 0.3, timer: 1.8 };
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    hpRef.current = 4;
    setScore(0);
    setAiScore(0);
    setHp(4);
    setWonAll(false);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    setupWave(lobbyMatch ? 1 : isTourneyRef.current ? (tournamentMatch?.level ?? 1) : startLevel);
    sound.playTap();
    setGameState('PLAYING');
    if (lobbyMatch) {
      reportLobbyLive(
        {
          x: Math.round(playerRef.current.x),
          y: Math.round(playerRef.current.y),
          x2: 0,
          y2: 0,
          p: 4,
          s: 1,
          t: 0,
        },
        true
      );
    }
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive, setupWave, startLevel, tournamentMatch?.level]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const p = playerRef.current;
      const ai = aiHeroRef.current;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.muzzle > 0) p.muzzle = Math.max(0, p.muzzle - dt);
      if (rapidTimerRef.current > 0) rapidTimerRef.current = Math.max(0, rapidTimerRef.current - dt);
      if (fireCooldownRef.current > 0) fireCooldownRef.current = Math.max(0, fireCooldownRef.current - dt);

      // Player Movement
      const dCfg = diffRef.current;
      let dx = joyVecRef.current.x;
      let dy = joyVecRef.current.y;
      if (dirsRef.current.left) dx -= 1;
      if (dirsRef.current.right) dx += 1;
      if (dirsRef.current.up) dy -= 1;
      if (dirsRef.current.down) dy += 1;
      const mag = Math.hypot(dx, dy);
      if (mag > 0.08) {
        const clamped = Math.min(1, mag);
        const moveSpeed = 175 * clamped;
        const vx = (dx / mag) * moveSpeed;
        const vy = (dy / mag) * moveSpeed;
        playerVelRef.current = { vx, vy };
        p.moving = true;
        p.stride += dt * 15;
        p.x = Math.max(PLAYER_R + 4, Math.min(W - PLAYER_R - 4, p.x + vx * dt));
        p.y = Math.max(PLAYER_R + 4, Math.min(H - PLAYER_R - 4, p.y + vy * dt));
        if (enemiesRef.current.length === 0) {
          p.angle = Math.atan2(dy, dx);
        }
      } else {
        playerVelRef.current = { vx: 0, vy: 0 };
        p.moving = false;
      }

      // Smooth live Opponent Hero interpolation + position broadcast in Lobby Mode
      if (isLobbyRef.current) {
        const opp = oppHeroRef.current;
        if (opp.muzzle > 0) opp.muzzle = Math.max(0, opp.muzzle - dt);
        const dxOpp = opp.targetX - opp.x;
        const dyOpp = opp.targetY - opp.y;
        const distOpp = Math.hypot(dxOpp, dyOpp);
        opp.moving = distOpp > 1.5;
        if (opp.moving) {
          opp.stride += dt * 14;
          opp.x += dxOpp * Math.min(1, dt * 14);
          opp.y += dyOpp * Math.min(1, dt * 14);
        }
        const normAng = ((p.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        reportLobbyLive({
          x: Math.round(p.x),
          y: Math.round(p.y),
          x2: Math.round(normAng * 100),
          y2: shotSeqRef.current,
          p: Math.max(1, hpRef.current),
          s: levelRef.current,
          t: scoreRef.current,
        });
      }

      // Same-Map AI Rival Hunter Logic ONLY in AI Tournament (never in lobby mode)
      if (isTourneyRef.current && !isLobbyRef.current && ai.alive) {
        if (ai.invuln > 0) ai.invuln = Math.max(0, ai.invuln - dt);
        if (ai.muzzle > 0) ai.muzzle = Math.max(0, ai.muzzle - dt);
        if (ai.rapidTimer > 0) ai.rapidTimer = Math.max(0, ai.rapidTimer - dt);
        if (ai.cooldown > 0) ai.cooldown = Math.max(0, ai.cooldown - dt);

        // Tactical arena waypoints so AI roams naturally instead of camping center
        const wp = aiWaypointRef.current;
        wp.timer -= dt;
        if (wp.timer <= 0 || Math.hypot(wp.x - ai.x, wp.y - ai.y) < 22) {
          const spots = [
            { x: W * 0.22, y: H * 0.24 },
            { x: W * 0.78, y: H * 0.24 },
            { x: W * 0.22, y: H * 0.76 },
            { x: W * 0.78, y: H * 0.76 },
            { x: W * 0.5, y: H * 0.22 },
            { x: W * 0.5, y: H * 0.78 },
          ];
          const pick = spots[Math.floor(Math.random() * spots.length)];
          wp.x = pick.x;
          wp.y = pick.y;
          wp.timer = 1.6 + Math.random() * 1.4;
        }

        const wpDx = wp.x - ai.x;
        const wpDy = wp.y - ai.y;
        const wpDist = Math.hypot(wpDx, wpDy) || 1;
        let steerX = (wpDx / wpDist) * 0.65;
        let steerY = (wpDy / wpDist) * 0.65;
        let nearestEnemy: Enemy | null = null;
        let nearestEnemyDist = Infinity;

        for (const e of enemiesRef.current) {
          const d = Math.hypot(e.x - ai.x, e.y - ai.y);
          if (d < nearestEnemyDist) {
            nearestEnemyDist = d;
            nearestEnemy = e;
          }
          if (d < 95 && d > 0.1) {
            const push = ((95 - d) / 95) * (1.3 + dCfg.aiSmartness * 1.4);
            steerX += ((ai.x - e.x) / d) * push;
            steerY += ((ai.y - e.y) / d) * push;
          }
        }

        // Chase pickups if safe
        for (const pk of pickupsRef.current) {
          const d = Math.hypot(pk.x - ai.x, pk.y - ai.y);
          if (d < 130 && nearestEnemyDist > 52) {
            steerX += ((pk.x - ai.x) / Math.max(1, d)) * 0.9;
            steerY += ((pk.y - ai.y) / Math.max(1, d)) * 0.9;
          }
        }

        const steerMag = Math.hypot(steerX, steerY);
        if (steerMag > 0.12) {
          const aiSpeed = 122 + dCfg.aiSmartness * 62;
          ai.moving = true;
          ai.stride += dt * 14;
          ai.x = Math.max(PLAYER_R + 6, Math.min(W - PLAYER_R - 6, ai.x + (steerX / steerMag) * aiSpeed * dt));
          ai.y = Math.max(PLAYER_R + 6, Math.min(H - PLAYER_R - 6, ai.y + (steerY / steerMag) * aiSpeed * dt));
        } else {
          ai.moving = false;
        }

        // Solid circle collision separation between Player and Tournament AI
        const cdx = p.x - ai.x;
        const cdy = p.y - ai.y;
        const cDist = Math.hypot(cdx, cdy);
        const minHeroDist = PLAYER_R * 2 + 2;
        if (cDist < minHeroDist) {
          const nx = cDist > 0.01 ? cdx / cDist : 1;
          const ny = cDist > 0.01 ? cdy / cDist : 0;
          const overlap = (minHeroDist - cDist) * 0.5;
          p.x = Math.max(PLAYER_R + 4, Math.min(W - PLAYER_R - 4, p.x + nx * overlap));
          p.y = Math.max(PLAYER_R + 4, Math.min(H - PLAYER_R - 4, p.y + ny * overlap));
          ai.x = Math.max(PLAYER_R + 6, Math.min(W - PLAYER_R - 6, ai.x - nx * overlap));
          ai.y = Math.max(PLAYER_R + 6, Math.min(H - PLAYER_R - 6, ai.y - ny * overlap));
        }

        // 8-direction grid line-of-sight AI shooting
        if (nearestEnemy && ai.cooldown <= 0) {
          const rawAng = Math.atan2(nearestEnemy.y - ai.y, nearestEnemy.x - ai.x);
          const step45 = Math.PI / 4;
          const snappedAng = Math.round(rawAng / step45) * step45;
          const angDiff = Math.atan2(Math.sin(rawAng - snappedAng), Math.cos(rawAng - snappedAng));
          ai.angle = snappedAng;
          if (Math.abs(angDiff) <= 0.24) {
            ai.muzzle = 0.08;
            const bSpeed = 400;
            bulletsRef.current.push({
              x: ai.x + Math.cos(snappedAng) * 18,
              y: ai.y + Math.sin(snappedAng) * 18,
              vx: Math.cos(snappedAng) * bSpeed,
              vy: Math.sin(snappedAng) * bSpeed,
              owner: 'ai',
            });
            const baseCd = 0.56 - dCfg.aiSmartness * 0.24;
            ai.cooldown = ai.rapidTimer > 0 ? baseCd * 0.55 : baseCd;
          }
        }
      }

      // Wave spawning
      const cfg = getWaveConfig(levelRef.current);
      if (spawnedCountRef.current < waveTotalRef.current) {
        spawnTimerRef.current -= dt;
        if (spawnTimerRef.current <= 0) {
          spawnTimerRef.current = cfg.interval / dCfg.spawnScale;
          spawnedCountRef.current += 1;
          spawnEnemy(levelRef.current, false);
        }
      } else if (cfg.hasBoss && !bossSpawnedRef.current) {
        bossSpawnedRef.current = true;
        spawnEnemy(levelRef.current, true);
      }

      if (autoFireRef.current && levelRef.current < 9 && enemiesRef.current.length > 0 && fireCooldownRef.current <= 0) {
        shootPistol();
      }

      // Sub-stepped bullet movement prevents fast bullets tunneling past dashers
      const liveBullets: Bullet[] = [];
      for (const b of bulletsRef.current) {
        let hitEnemy = false;
        let outOfBounds = false;
        const B_STEPS = 2;
        const bDt = dt / B_STEPS;
        for (let step = 0; step < B_STEPS; step++) {
          b.x += b.vx * bDt;
          b.y += b.vy * bDt;
          if (b.x < -10 || b.x > W + 10 || b.y < -10 || b.y > H + 10) {
            outOfBounds = true;
            break;
          }
          for (const e of enemiesRef.current) {
            if (e.hp <= 0) continue;
            if (Math.hypot(b.x - e.x, b.y - e.y) <= e.r + 4) {
              e.hp -= 1;
              hitEnemy = true;
              if (e.hp <= 0) {
                const pts = e.kind === 'boss' ? 150 : e.kind === 'tank' ? 35 : 15;
                if (b.owner === 'player') {
                  scoreRef.current += pts;
                  setScore(scoreRef.current);
                  particlesRef.current.popup(e.x, e.y - 10, `+${pts}`, '#FDE047');
                  if (e.kind === 'boss' || e.kind === 'tank') {
                    sound.playExplosion();
                    haptics.impact();
                    if (e.kind === 'boss') {
                      sound.playCrowdCheer('goal');
                      haptics.win();
                    }
                  } else {
                    sound.playBreak();
                    haptics.tick();
                  }
                } else if (b.owner === 'ai') {
                  aiScoreRef.current += pts;
                  setAiScore(aiScoreRef.current);
                  particlesRef.current.popup(e.x, e.y - 10, `AI +${pts}`, '#D8B4FE');
                  if (e.kind === 'boss') sound.playExplosion();
                }
                particlesRef.current.burst(e.x, e.y, e.color, e.kind === 'boss' ? 24 : 12, 160, 0);

                if (rngRef.current() < 0.14 * dCfg.powerUpRateScale) {
                  pickupsRef.current.push({
                    x: e.x,
                    y: e.y,
                    kind: rngRef.current() < 0.55 ? 'heal' : 'rapid',
                    ttl: 8,
                  });
                }
              } else {
                particlesRef.current.burst(b.x, b.y, '#FFFFFF', 5, 80, 0);
                if (b.owner === 'player') sound.playHit();
              }
              break;
            }
          }
          if (hitEnemy) break;
        }
        if (!hitEnemy && !outOfBounds) liveBullets.push(b);
      }
      bulletsRef.current = liveBullets;
      enemiesRef.current = enemiesRef.current.filter((e) => e.hp > 0);

      // Move enemies toward nearest active hero
      for (const e of enemiesRef.current) {
        const dp = Math.hypot(p.x - e.x, p.y - e.y);
        const opp = oppHeroRef.current;
        const dopp = isLobbyRef.current && opp.alive ? Math.hypot(opp.x - e.x, opp.y - e.y) : Infinity;
        const dai =
          isTourneyRef.current && !isLobbyRef.current && ai.alive
            ? Math.hypot(ai.x - e.x, ai.y - e.y)
            : Infinity;

        const targetHero = dopp < dp ? opp : dai < dp ? ai : p;
        const lead =
          targetHero === p
            ? (e.kind === 'dasher' ? dCfg.aiSmartness * 0.25 : dCfg.aiSmartness * 0.1)
            : 0;
        const tx = targetHero.x + (targetHero === p ? playerVelRef.current.vx * lead : 0);
        const ty = targetHero.y + (targetHero === p ? playerVelRef.current.vy * lead : 0);
        const ang = Math.atan2(ty - e.y, tx - e.x);
        e.x += Math.cos(ang) * e.speed * dt;
        e.y += Math.sin(ang) * e.speed * dt;

        if (p.invuln <= 0 && Math.hypot(p.x - e.x, p.y - e.y) < PLAYER_R + e.r - 2) {
          hpRef.current -= 1;
          setHp(hpRef.current);
          p.invuln = 1.1;
          sound.playError();
          haptics.error();
          if (hpRef.current <= 0) {
            finishGame(false);
            return;
          }
        }

        if (
          isTourneyRef.current &&
          ai.alive &&
          ai.invuln <= 0 &&
          Math.hypot(ai.x - e.x, ai.y - e.y) < PLAYER_R + e.r - 2
        ) {
          ai.hp -= 1;
          ai.invuln = 1.1;
          particlesRef.current.burst(ai.x, ai.y, '#C084FC', 10, 110, 0);
          if (ai.hp <= 0) {
            ai.alive = false;
            particlesRef.current.popup(ai.x, ai.y - 12, 'AI KO!', '#F43F5E');
          }
        }
      }

      // Pickups
      const nextPickups: Pickup[] = [];
      for (const pk of pickupsRef.current) {
        pk.ttl -= dt;
        if (pk.ttl <= 0) continue;
        if (Math.hypot(p.x - pk.x, p.y - pk.y) <= PLAYER_R + 11) {
          sound.playPowerUp();
          haptics.powerUp();
          particlesRef.current.burst(pk.x, pk.y, pk.kind === 'heal' ? '#10B981' : '#FACC15', 14, 130, 0);
          particlesRef.current.popup(pk.x, pk.y - 8, pk.kind === 'heal' ? '+1 HP' : 'RAPID!', '#FFFFFF');
          if (pk.kind === 'heal') {
            hpRef.current = Math.min(4, hpRef.current + 1);
            setHp(hpRef.current);
          } else {
            rapidTimerRef.current = 7 * dCfg.powerUpDurationScale;
          }
          continue;
        }
        if (
          isTourneyRef.current &&
          ai.alive &&
          Math.hypot(ai.x - pk.x, ai.y - pk.y) <= PLAYER_R + 11
        ) {
          particlesRef.current.burst(pk.x, pk.y, '#C084FC', 10, 110, 0);
          if (pk.kind === 'heal') ai.hp = Math.min(4, ai.hp + 1);
          else ai.rapidTimer = 7 * dCfg.powerUpDurationScale;
          continue;
        }
        nextPickups.push(pk);
      }
      pickupsRef.current = nextPickups;

      // Check wave cleared
      const waveDone =
        spawnedCountRef.current >= waveTotalRef.current &&
        (!cfg.hasBoss || bossSpawnedRef.current) &&
        enemiesRef.current.length === 0;

      if (waveDone) {
        scoreRef.current += 100 * levelRef.current;
        setScore(scoreRef.current);
        if (isTourneyRef.current && ai.alive) {
          aiScoreRef.current += 100 * levelRef.current;
          setAiScore(aiScoreRef.current);
        }
        if (levelRef.current >= MAX_LEVEL) {
          finishGame(true);
          return;
        }
        sound.playWin();
        particlesRef.current.confetti(W / 2, H / 2, 24);
        particlesRef.current.popup(W / 2, H / 2 - 20, `WAVE ${levelRef.current} CLEAR!`, '#38BDF8');
        setupWave(levelRef.current + 1);
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, reportLobbyLive, setupWave, shootPistol, spawnEnemy]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        dirsRef.current.up = true;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        dirsRef.current.down = true;
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        dirsRef.current.left = true;
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        dirsRef.current.right = true;
      } else if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        shootPistol();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp') dirsRef.current.up = false;
      if (e.key === 'ArrowDown') dirsRef.current.down = false;
      if (e.key === 'ArrowLeft') dirsRef.current.left = false;
      if (e.key === 'ArrowRight') dirsRef.current.right = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [shootPistol, togglePause]);

  const handleCanvasDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * W;
    const ty = ((e.clientY - rect.top) / rect.height) * H;
    const p = playerRef.current;
    const dx = tx - p.x;
    const dy = ty - p.y;
    if (Math.hypot(dx, dy) > 6) {
      p.x = Math.max(PLAYER_R + 4, Math.min(W - PLAYER_R - 4, p.x + dx * 0.25));
      p.y = Math.max(PLAYER_R + 4, Math.min(H - PLAYER_R - 4, p.y + dy * 0.25));
    }
  };

  const holdDir = (key: keyof typeof dirsRef.current, active: boolean) => {
    dirsRef.current[key] = active;
    if (active) haptics.move();
  };

  return (
    <GameLayout
      gameId="pistolhero"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= (lobbyMatch.opponentScore ?? 0) : wonAll}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      setupContent={
        tournamentMatch || lobbyMatch ? undefined : (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Starting Level (1–10)
            </p>
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    sound.playTap();
                    setStartLevel(lvl);
                  }}
                  className={`min-h-[38px] rounded-xl border font-mono text-xs font-bold transition-all cursor-pointer ${
                    startLevel === lvl
                      ? 'bg-rose-600 border-rose-500 text-white shadow-sm'
                      : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        )
      }
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Wave</p>
            <p className="font-mono text-base font-bold tabular-nums">
              {level}/{MAX_LEVEL}
            </p>
          </div>
          <div className="flex items-center gap-0.5" aria-label={`${hp} health`}>
            {[1, 2, 3, 4].map((n) => (
              <Heart
                key={n}
                className={`w-4 h-4 ${
                  n <= hp ? 'text-rose-500 fill-rose-500' : 'text-slate-300 dark:text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2 min-h-0">
        {lobbyMatch && (
          <div className="w-full max-w-[340px] grid grid-cols-2 gap-2 shrink-0">
            <div
              className={`rounded-xl px-2.5 py-1.5 bg-slate-900/95 border flex items-center justify-between gap-2 ${
                lobbyMatch.role === 'host' ? 'border-sky-500/50' : 'border-rose-500/50'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-[9px] font-black uppercase flex items-center gap-1 ${
                    lobbyMatch.role === 'host' ? 'text-sky-300' : 'text-rose-300'
                  }`}
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  YOU LIVE
                </p>
                <p className="font-mono text-[11px] font-bold text-white tabular-nums">
                  {score.toLocaleString()} • W{level} • {hp}HP
                </p>
              </div>
            </div>

            <div
              className={`rounded-xl px-2.5 py-1.5 bg-slate-900/95 border flex items-center justify-between gap-2 ${
                lobbyMatch.role === 'host' ? 'border-rose-500/50' : 'border-sky-500/50'
              }`}
            >
              <div className="min-w-0">
                <p
                  className={`text-[9px] font-black uppercase flex items-center gap-1 truncate ${
                    lobbyMatch.role === 'host' ? 'text-rose-300' : 'text-sky-300'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full animate-pulse shrink-0 ${
                      lobbyMatch.role === 'host' ? 'bg-rose-400' : 'bg-sky-400'
                    }`}
                  />
                  <span className="truncate">{lobbyMatch.opponentName}</span>
                </p>
                <p className="font-mono text-[11px] font-bold text-white tabular-nums">
                  {lobbyMatch.opponentScore.toLocaleString()}
                  {lobbyMatch.opponentLive?.s ? ` • W${lobbyMatch.opponentLive.s}` : ''}
                  {lobbyMatch.opponentLive?.p !== undefined ? ` • ${lobbyMatch.opponentLive.p}HP` : ''}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl shrink min-h-0">
          <canvas
            ref={canvasRef}
            onPointerDown={handleCanvasDrag}
            onPointerMove={handleCanvasDrag}
            className="block w-auto h-auto max-h-[calc(100dvh-235px)] max-w-[340px] aspect-[340/350] rounded-xl touch-none"
          />
        </div>

        {/* Mobile Controls: Joystick / D-Pad + Fire & Auto-Fire */}
        <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
          {settings.controlMode === 'joystick' ? (
            <VirtualJoystick
              size={112}
              label="Move"
              onChange={(vec) => {
                joyVecRef.current = vec;
              }}
            />
          ) : (
            <div className="grid grid-cols-3 gap-1.5 w-40">
              <div />
              <HoldButton
                onHoldStart={() => holdDir('up', true)}
                onHoldEnd={() => holdDir('up', false)}
                className="min-h-[46px] rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move up"
              >
                <ArrowUp className="w-4 h-4" />
              </HoldButton>
              <div />
              <HoldButton
                onHoldStart={() => holdDir('left', true)}
                onHoldEnd={() => holdDir('left', false)}
                className="min-h-[46px] rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move left"
              >
                <ArrowLeft className="w-4 h-4" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => holdDir('down', true)}
                onHoldEnd={() => holdDir('down', false)}
                className="min-h-[46px] rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move down"
              >
                <ArrowDown className="w-4 h-4" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => holdDir('right', true)}
                onHoldEnd={() => holdDir('right', false)}
                className="min-h-[46px] rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move right"
              >
                <ArrowRight className="w-4 h-4" />
              </HoldButton>
            </div>
          )}

          <div className="flex-1 flex flex-col gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                shootPistol();
              }}
              className="min-h-[54px] rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-600/25 cursor-pointer touch-none"
            >
              <Crosshair className="w-5 h-5" />
              Shoot
            </button>
            <div className="flex items-center gap-1.5">
              {allowAutoFire ? (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setAutoFire((v) => !v);
                  }}
                  className={`flex-1 min-h-[38px] px-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer touch-none ${
                    autoFire
                      ? 'bg-blue-600/15 border-blue-500/50 text-blue-500 dark:text-blue-400'
                      : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  Auto: {autoFire ? 'ON' : 'OFF'}
                </button>
              ) : (
                <div
                  title={level >= 9 ? 'Auto-shoot is disabled on Levels 9 & 10' : 'Auto-shoot is only available on Easy and Medium difficulty'}
                  className="flex-1 min-h-[38px] px-2 rounded-xl border bg-slate-100 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-rose-500 dark:text-rose-400 text-[11px] font-semibold flex items-center justify-center whitespace-nowrap"
                >
                  {level >= 9 ? 'Manual (Lv.9+)' : 'Manual Only'}
                </div>
              )}
              <ControlModeToggle compact />
            </div>
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
