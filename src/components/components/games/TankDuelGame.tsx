import { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, Heart, Shield, Sparkles, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { createSeededRng } from '../../utils/seededRng';
import { sound } from '../../utils/sound';
import { JoystickVector, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 340;

type PowerUpKind = 'triple' | 'shield' | 'speed' | 'heal';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ArenaMap {
  name: string;
  wallFill: string;
  wallStroke: string;
  blocks: Rect[];
  playerSpawn: { x: number; y: number };
  enemySpawns: { x: number; y: number; color: string }[];
}

const ARENA_MAPS: ArenaMap[] = [
  {
    name: 'Crossroads',
    wallFill: '#1E293B',
    wallStroke: '#3B82F6',
    blocks: [
      { x: 96, y: 90, w: 32, h: 52 },
      { x: 212, y: 90, w: 32, h: 52 },
      { x: 96, y: 198, w: 32, h: 52 },
      { x: 212, y: 198, w: 32, h: 52 },
      { x: 152, y: 152, w: 36, h: 36 },
    ],
    playerSpawn: { x: 46, y: 294 },
    enemySpawns: [
      { x: 294, y: 46, color: '#F43F5E' },
      { x: 46, y: 46, color: '#A855F7' },
      { x: 294, y: 294, color: '#F97316' },
      { x: 170, y: 46, color: '#10B981' },
    ],
  },
  {
    name: 'Twin Forts',
    wallFill: '#172554',
    wallStroke: '#38BDF8',
    blocks: [
      { x: 76, y: 76, w: 22, h: 110 },
      { x: 76, y: 76, w: 68, h: 22 },
      { x: 242, y: 154, w: 22, h: 110 },
      { x: 196, y: 242, w: 68, h: 22 },
      { x: 152, y: 146, w: 36, h: 48 },
    ],
    playerSpawn: { x: 40, y: 298 },
    enemySpawns: [
      { x: 300, y: 42, color: '#F43F5E' },
      { x: 120, y: 42, color: '#A855F7' },
      { x: 300, y: 216, color: '#F97316' },
      { x: 40, y: 130, color: '#10B981' },
    ],
  },
  {
    name: 'Ricochet Grid',
    wallFill: '#1E1B4B',
    wallStroke: '#60A5FA',
    blocks: [
      { x: 84, y: 112, w: 60, h: 22 },
      { x: 196, y: 112, w: 60, h: 22 },
      { x: 140, y: 162, w: 60, h: 22 },
      { x: 84, y: 212, w: 60, h: 22 },
      { x: 196, y: 212, w: 60, h: 22 },
    ],
    playerSpawn: { x: 50, y: 296 },
    enemySpawns: [
      { x: 290, y: 44, color: '#F43F5E' },
      { x: 50, y: 44, color: '#A855F7' },
      { x: 290, y: 296, color: '#F97316' },
      { x: 170, y: 54, color: '#10B981' },
    ],
  },
  {
    name: 'Labyrinth',
    wallFill: '#0F172A',
    wallStroke: '#0EA5E9',
    blocks: [
      { x: 76, y: 74, w: 24, h: 126 },
      { x: 158, y: 140, w: 24, h: 130 },
      { x: 240, y: 74, w: 24, h: 126 },
      { x: 128, y: 74, w: 84, h: 22 },
    ],
    playerSpawn: { x: 38, y: 296 },
    enemySpawns: [
      { x: 302, y: 44, color: '#F43F5E' },
      { x: 38, y: 44, color: '#A855F7' },
      { x: 302, y: 296, color: '#F97316' },
      { x: 202, y: 296, color: '#10B981' },
    ],
  },
  {
    name: 'Coliseum',
    wallFill: '#1E293B',
    wallStroke: '#818CF8',
    blocks: [
      { x: 64, y: 64, w: 38, h: 22 },
      { x: 238, y: 64, w: 38, h: 22 },
      { x: 64, y: 254, w: 38, h: 22 },
      { x: 238, y: 254, w: 38, h: 22 },
      { x: 144, y: 144, w: 52, h: 52 },
    ],
    playerSpawn: { x: 170, y: 300 },
    enemySpawns: [
      { x: 42, y: 42, color: '#F43F5E' },
      { x: 298, y: 42, color: '#A855F7' },
      { x: 298, y: 298, color: '#F97316' },
      { x: 42, y: 298, color: '#10B981' },
    ],
  },
];

interface Shell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  bounces: number;
  maxBounces: number;
  ownerId: string;
  grace: number;
  color: string;
}

interface EnemyTank {
  id: string;
  x: number;
  y: number;
  angle: number;
  fireCd: number;
  strafeSign: number;
  strafeTimer: number;
  color: string;
  shieldTimer: number;
  tripleTimer: number;
  speedTimer: number;
}

interface PowerUpItem {
  id: number;
  x: number;
  y: number;
  kind: PowerUpKind;
  ttl: number;
}

interface BlastParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface FloatingBanner {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export function TankDuelGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const startStage = lobbyMatch ? ((lobbyMatch.matchRound - 1) % ARENA_MAPS.length) + 1 : tournamentMatch?.level ?? 1;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [stage, setStage] = useState(startStage);
  const [mapName, setMapName] = useState(ARENA_MAPS[(startStage - 1) % ARENA_MAPS.length].name);
  const [hearts, setHearts] = useState(3);
  const [activeBuff, setActiveBuff] = useState<{ triple: number; shield: number; speed: number }>({
    triple: 0,
    shield: 0,
    speed: 0,
  });
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerRef = useRef({
    x: 52,
    y: 290,
    angle: -Math.PI / 2,
    invuln: 0,
    tripleTimer: 0,
    shieldTimer: 0,
    speedTimer: 0,
    fireCd: 0,
  });
  const oppTankRef = useRef({
    x: 294,
    y: 46,
    targetX: 294,
    targetY: 46,
    angle: Math.PI / 2,
    alive: true,
    hearts: 3,
    shield: false,
    triple: false,
    lastFireSeq: 0,
  });
  const enemiesRef = useRef<EnemyTank[]>([]);
  const shellsRef = useRef<Shell[]>([]);
  const powerUpsRef = useRef<PowerUpItem[]>([]);
  const particlesRef = useRef<BlastParticle[]>([]);
  const bannersRef = useRef<FloatingBanner[]>([]);
  const mapRef = useRef<ArenaMap>(ARENA_MAPS[0]);
  const powerSpawnCdRef = useRef(2.5);
  const nextPowerIdRef = useRef(1);
  const rngRef = useRef<() => number>(Math.random);
  const fireSeqRef = useRef(0);

  const joyRef = useRef<JoystickVector>({ x: 0, y: 0 });
  const keysRef = useRef({ left: false, right: false, up: false, down: false });
  const scoreRef = useRef(0);
  const stageRef = useRef(startStage);
  const heartsRef = useRef(3);
  const elapsedRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const oppLive = lobbyMatch?.opponentLive ?? null;
  const oppFinished = lobbyMatch?.opponentFinished ?? false;

  const isBlocked = useCallback((x: number, y: number, r: number, blocks: Rect[]) => {
    if (x < r + 6 || x > W - r - 6 || y < r + 6 || y > H - r - 6) return true;
    return blocks.some(
      (b) => x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.h
    );
  }, []);

  const spawnBlast = useCallback((x: number, y: number, color: string, label?: string) => {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 45 + Math.random() * 90;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        life: 0.45,
        color,
      });
    }
    if (label) {
      bannersRef.current.push({ x, y: y - 10, text: label, color, life: 0.85 });
    }
  }, []);

  const spawnPowerUp = useCallback(() => {
    const rng = rngRef.current;
    const blocks = mapRef.current.blocks;
    const kinds: PowerUpKind[] = ['triple', 'shield', 'speed', 'heal'];
    const kind = kinds[Math.floor(rng() * kinds.length)];
    for (let attempt = 0; attempt < 25; attempt++) {
      const x = 34 + rng() * (W - 68);
      const y = 34 + rng() * (H - 68);
      if (!isBlocked(x, y, 16, blocks)) {
        powerUpsRef.current.push({
          id: nextPowerIdRef.current++,
          x,
          y,
          kind,
          ttl: 12,
        });
        return;
      }
    }
  }, [isBlocked]);

  const spawnStage = useCallback((st: number) => {
    const arena = ARENA_MAPS[(st - 1) % ARENA_MAPS.length];
    mapRef.current = arena;
    setMapName(arena.name);

    const isGuest = isLobbyRef.current && lobbyRoleRef.current === 'guest';
    const mySpawn = isGuest ? arena.enemySpawns[0] : arena.playerSpawn;
    const oppSpawn = isGuest ? arena.playerSpawn : arena.enemySpawns[0];

    playerRef.current = {
      x: mySpawn.x,
      y: mySpawn.y,
      angle: isGuest ? Math.PI / 2 : -Math.PI / 2,
      invuln: 0.8,
      tripleTimer: 0,
      shieldTimer: 0,
      speedTimer: 0,
      fireCd: 0,
    };
    oppTankRef.current = {
      x: oppSpawn.x,
      y: oppSpawn.y,
      targetX: oppSpawn.x,
      targetY: oppSpawn.y,
      angle: isGuest ? -Math.PI / 2 : Math.PI / 2,
      alive: true,
      hearts: 3,
      shield: false,
      triple: false,
      lastFireSeq: 0,
    };
    setActiveBuff({ triple: 0, shield: 0, speed: 0 });
    shellsRef.current = [];
    powerUpsRef.current = [];
    particlesRef.current = [];
    bannersRef.current = [];
    powerSpawnCdRef.current = 2.2;

    if (isLobbyRef.current) {
      enemiesRef.current = [];
      return;
    }

    const count = Math.min(4, 2 + Math.floor((st - 1) / 1));
    enemiesRef.current = arena.enemySpawns.slice(0, count).map((sp, idx) => ({
      id: `enemy-${idx}`,
      x: sp.x,
      y: sp.y,
      angle: Math.atan2(arena.playerSpawn.y - sp.y, arena.playerSpawn.x - sp.x),
      fireCd: 0.8 + Math.random() * 0.7,
      strafeSign: idx % 2 === 0 ? 1 : -1,
      strafeTimer: 1.4 + Math.random(),
      color: sp.color,
      shieldTimer: 0,
      tripleTimer: 0,
      speedTimer: 0,
    }));
  }, []);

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
            y2: fireSeqRef.current,
            p: Math.max(0, heartsRef.current),
            t: scoreRef.current,
          },
          true
        );
      }
      if (won) {
        sound.playWin();
        sound.playCrowdCheer('win');
      } else {
        sound.playGameOver();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'tankduel',
        score: scoreRef.current,
        won: won || (!isLobbyRef.current && scoreRef.current >= 300),
        durationSeconds: elapsedRef.current,
      });
      setRewardSummary(summary);
    },
    [recordGameSession, reportLobbyLive]
  );

  const fireShell = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const p = playerRef.current;
    if (p.fireCd > 0) return;
    const playerShells = shellsRef.current.filter((s) => s.ownerId === 'player').length;
    const maxAllowed = p.tripleTimer > 0 ? 6 : 3;
    if (playerShells >= maxAllowed) return;

    p.fireCd = p.speedTimer > 0 ? 0.14 : 0.22;
    const offsets = p.tripleTimer > 0 ? [-0.22, 0, 0.22] : [0];
    const spd = p.speedTimer > 0 ? 310 : 270;
    const myColor = isLobbyRef.current && lobbyRoleRef.current === 'guest' ? '#F43F5E' : '#38BDF8';

    for (const off of offsets) {
      const a = p.angle + off;
      shellsRef.current.push({
        x: p.x + Math.cos(a) * 16,
        y: p.y + Math.sin(a) * 16,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        bounces: 2,
        maxBounces: 2,
        ownerId: 'player',
        grace: 0.12,
        color: myColor,
      });
    }
    if (isLobbyRef.current) {
      fireSeqRef.current = (fireSeqRef.current % 900) + 1;
      const normAng = ((p.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      reportLobbyLive(
        {
          x: Math.round(p.x),
          y: Math.round(p.y),
          x2: Math.round(normAng * 100),
          y2: fireSeqRef.current,
          bx: p.shieldTimer > 0 ? 1 : 0,
          by: p.tripleTimer > 0 ? 1 : 0,
          p: Math.max(0, heartsRef.current),
          t: scoreRef.current,
        },
        true
      );
    }
    sound.playShoot();
    haptics.tap();
  }, [reportLobbyLive]);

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

    const arena = mapRef.current;
    ctx.fillStyle = '#070C1A';
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, H / 2, 18, W / 2, H / 2, W * 0.72);
    glow.addColorStop(0, 'rgba(37, 99, 235, 0.14)');
    glow.addColorStop(1, 'rgba(7, 12, 26, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Subtle tactical grid
    ctx.strokeStyle = 'rgba(30, 58, 138, 0.22)';
    ctx.lineWidth = 1;
    for (let g = 34; g < W; g += 34) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, H);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(W, g);
      ctx.stroke();
    }

    ctx.strokeStyle = arena.wallStroke;
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // Arena walls
    for (const blk of arena.blocks) {
      ctx.fillStyle = arena.wallFill;
      ctx.fillRect(blk.x, blk.y, blk.w, blk.h);
      ctx.strokeStyle = arena.wallStroke;
      ctx.lineWidth = 1.75;
      ctx.strokeRect(blk.x, blk.y, blk.w, blk.h);
    }

    // Power-ups
    const pulse = 1 + Math.sin(elapsedRef.current * 6) * 0.12;
    for (const item of powerUpsRef.current) {
      const color =
        item.kind === 'triple'
          ? '#38BDF8'
          : item.kind === 'shield'
            ? '#FACC15'
            : item.kind === 'speed'
              ? '#10B981'
              : '#F43F5E';
      const letter =
        item.kind === 'triple' ? '3X' : item.kind === 'shield' ? 'S' : item.kind === 'speed' ? '⚡' : '+';
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(letter, 0, 0.5);
      ctx.restore();
    }

    // Shells
    for (const s of shellsRef.current) {
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    const drawTank = (
      x: number,
      y: number,
      ang: number,
      color: string,
      alpha = 1,
      hasShield = false,
      hasSpeed = false
    ) => {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(x, y);
      if (hasShield) {
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (hasSpeed) {
        ctx.strokeStyle = '#10B981';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.rotate(ang);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-13, -11, 26, 22, 5);
      ctx.fill();
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(4, -2.5, 16, 5);
      ctx.restore();
    };

    if (isLobbyRef.current) {
      const opp = oppTankRef.current;
      const oppIsHost = lobbyRoleRef.current === 'guest';
      if (opp.alive) {
        drawTank(
          opp.x,
          opp.y,
          opp.angle,
          oppIsHost ? '#2563EB' : '#DC2626',
          1,
          opp.shield,
          false
        );
      }
    } else {
      for (const e of enemiesRef.current) {
        drawTank(e.x, e.y, e.angle, e.color, 1, e.shieldTimer > 0, e.speedTimer > 0);
      }
    }
    const p = playerRef.current;
    const myColor = isLobbyRef.current && lobbyRoleRef.current === 'guest' ? '#DC2626' : '#2563EB';
    drawTank(
      p.x,
      p.y,
      p.angle,
      myColor,
      p.invuln > 0 ? 0.5 : 1,
      p.shieldTimer > 0,
      p.speedTimer > 0
    );

    // Particles
    for (const pt of particlesRef.current) {
      ctx.globalAlpha = Math.max(0, pt.life / 0.45);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Floating labels
    for (const b of bannersRef.current) {
      ctx.globalAlpha = Math.min(1, b.life / 0.4);
      ctx.fillStyle = b.color;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.text, b.x, b.y);
    }
    ctx.globalAlpha = 1;
  }, []);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:tank:${lobbyMatch.matchRound}`)
      : Math.random;
    fireSeqRef.current = 0;
    const initSt = lobbyMatch
      ? ((lobbyMatch.matchRound - 1) % ARENA_MAPS.length) + 1
      : tournamentMatch?.level ?? 1;
    scoreRef.current = 0;
    stageRef.current = initSt;
    heartsRef.current = 3;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    setScore(0);
    setStage(initSt);
    setHearts(3);
    setRewardSummary(null);
    spawnStage(initSt);
    sound.playTap();
    setGameState('PLAYING');
    if (lobbyMatch) {
      const p = playerRef.current;
      const normAng = ((p.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      reportLobbyLive(
        {
          x: Math.round(p.x),
          y: Math.round(p.y),
          x2: Math.round(normAng * 100),
          y2: 0,
          p: 3,
          t: 0,
        },
        true
      );
    }
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive, spawnStage, tournamentMatch?.level]);

  // Receive live Opponent tank position, shells & HP in Lobby Mode
  useEffect(() => {
    if (!lobbyMatch || stateRef.current !== 'PLAYING') return;
    const opp = oppTankRef.current;
    if (oppFinished) {
      opp.alive = false;
    }
    if (!oppLive) return;
    opp.targetX = Math.max(18, Math.min(W - 18, oppLive.x));
    opp.targetY = Math.max(18, Math.min(H - 18, oppLive.y));
    opp.angle = (oppLive.x2 ?? 0) / 100;
    opp.shield = oppLive.bx === 1;
    opp.triple = oppLive.by === 1;
    opp.hearts = Math.max(0, Math.round(oppLive.p ?? 3));

    const fSeq = Math.round(oppLive.y2 ?? 0);
    if (fSeq > 0 && fSeq !== opp.lastFireSeq && opp.alive) {
      opp.lastFireSeq = fSeq;
      const offsets = opp.triple ? [-0.22, 0, 0.22] : [0];
      const oppColor = lobbyMatch.role === 'guest' ? '#38BDF8' : '#F43F5E';
      for (const off of offsets) {
        const a = opp.angle + off;
        shellsRef.current.push({
          x: opp.x + Math.cos(a) * 16,
          y: opp.y + Math.sin(a) * 16,
          vx: Math.cos(a) * 270,
          vy: Math.sin(a) * 270,
          bounces: 2,
          maxBounces: 2,
          ownerId: 'opp',
          grace: 0.14,
          color: oppColor,
        });
      }
    }

    if ((opp.hearts <= 0 || oppFinished) && opp.alive) {
      opp.alive = false;
      scoreRef.current += 220;
      setScore(scoreRef.current);
      spawnBlast(opp.x, opp.y, '#FACC15', 'VICTORY! +220');
      finishGame(true);
    }
  }, [finishGame, lobbyMatch, oppFinished, oppLive, spawnBlast]);

  const togglePause = useCallback(() => {
    setGameState((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let last = performance.now();
    let buffUiTimer = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      elapsedRef.current += dt;
      const dCfg = diffRef.current;
      const blocks = mapRef.current.blocks;

      const p = playerRef.current;
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
      if (p.fireCd > 0) p.fireCd = Math.max(0, p.fireCd - dt);
      if (p.tripleTimer > 0) p.tripleTimer = Math.max(0, p.tripleTimer - dt);
      if (p.shieldTimer > 0) p.shieldTimer = Math.max(0, p.shieldTimer - dt);
      if (p.speedTimer > 0) p.speedTimer = Math.max(0, p.speedTimer - dt);

      buffUiTimer += dt;
      if (buffUiTimer >= 0.25) {
        buffUiTimer = 0;
        setActiveBuff({
          triple: Math.ceil(p.tripleTimer),
          shield: Math.ceil(p.shieldTimer),
          speed: Math.ceil(p.speedTimer),
        });
      }

      // Move Player
      let mx = joyRef.current.x;
      let my = joyRef.current.y;
      if (keysRef.current.left) mx -= 1;
      if (keysRef.current.right) mx += 1;
      if (keysRef.current.up) my -= 1;
      if (keysRef.current.down) my += 1;
      const mag = Math.hypot(mx, my);
      if (mag > 0.15) {
        const moveSpd = p.speedTimer > 0 ? 190 : 140;
        const nx = (mx / Math.max(1, mag)) * moveSpd * dt;
        const ny = (my / Math.max(1, mag)) * moveSpd * dt;
        p.angle = Math.atan2(my, mx);
        if (!isBlocked(p.x + nx, p.y, 13, blocks)) p.x += nx;
        if (!isBlocked(p.x, p.y + ny, 13, blocks)) p.y += ny;
      }

      // Spawn Power-Ups periodically (frequency & duration scaled by difficulty)
      powerSpawnCdRef.current -= dt;
      const maxFloorPickups = dCfg.level === 'easy' ? 3 : dCfg.level === 'terrible' ? 1 : 2;
      if (powerSpawnCdRef.current <= 0) {
        powerSpawnCdRef.current = 6.5 / dCfg.powerUpRateScale;
        if (powerUpsRef.current.length < maxFloorPickups) spawnPowerUp();
      }
      const durScale = dCfg.powerUpDurationScale;
      powerUpsRef.current = powerUpsRef.current.filter((item) => {
        item.ttl -= dt;
        if (item.ttl <= 0) return false;
        // Player pickup
        if (Math.hypot(p.x - item.x, p.y - item.y) < 22) {
          sound.playPowerUp();
          haptics.powerUp();
          if (item.kind === 'triple') p.tripleTimer = Math.round(8 * durScale);
          else if (item.kind === 'shield') p.shieldTimer = Math.round(10 * durScale);
          else if (item.kind === 'speed') p.speedTimer = Math.round(8 * durScale);
          else if (item.kind === 'heal') {
            if (heartsRef.current < 3) {
              heartsRef.current += 1;
              setHearts(heartsRef.current);
            } else {
              scoreRef.current += 75;
              setScore(scoreRef.current);
            }
          }
          spawnBlast(item.x, item.y, '#38BDF8', item.kind.toUpperCase());
          return false;
        }
        // Enemy pickup
        for (const e of enemiesRef.current) {
          if (Math.hypot(e.x - item.x, e.y - item.y) < 21) {
            if (item.kind === 'triple') e.tripleTimer = Math.round(7 * durScale);
            else if (item.kind === 'shield' || item.kind === 'heal') e.shieldTimer = Math.round(8 * durScale);
            else if (item.kind === 'speed') e.speedTimer = Math.round(7 * durScale);
            spawnBlast(item.x, item.y, e.color);
            return false;
          }
        }
        return true;
      });

      if (isLobbyRef.current) {
        const opp = oppTankRef.current;
        opp.x += (opp.targetX - opp.x) * Math.min(1, dt * 15);
        opp.y += (opp.targetY - opp.y) * Math.min(1, dt * 15);
        const normAng = ((p.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        reportLobbyLive({
          x: Math.round(p.x),
          y: Math.round(p.y),
          x2: Math.round(normAng * 100),
          y2: fireSeqRef.current,
          bx: p.shieldTimer > 0 ? 1 : 0,
          by: p.tripleTimer > 0 ? 1 : 0,
          p: Math.max(0, heartsRef.current),
          t: scoreRef.current,
        });
      }

      // Enemy AI tanks — ONLY in solo / AI tournament (zero AI tanks in lobby mode!)
      if (!isLobbyRef.current) {
      for (const e of enemiesRef.current) {
        if (e.shieldTimer > 0) e.shieldTimer = Math.max(0, e.shieldTimer - dt);
        if (e.tripleTimer > 0) e.tripleTimer = Math.max(0, e.tripleTimer - dt);
        if (e.speedTimer > 0) e.speedTimer = Math.max(0, e.speedTimer - dt);

        // Find nearest rival (player or another enemy)
        let targetX = p.x;
        let targetY = p.y;
        let bestDist = Math.hypot(p.x - e.x, p.y - e.y);

        for (const other of enemiesRef.current) {
          if (other.id === e.id) continue;
          const d = Math.hypot(other.x - e.x, other.y - e.y);
          if (d < bestDist * 0.92) {
            bestDist = d;
            targetX = other.x;
            targetY = other.y;
          }
        }

        const dx = targetX - e.x;
        const dy = targetY - e.y;
        const targetAng = Math.atan2(dy, dx);
        e.angle = targetAng;

        e.strafeTimer -= dt;
        if (e.strafeTimer <= 0) {
          e.strafeTimer = 1.1 + Math.random() * 1.1;
          e.strafeSign *= -1;
        }

        const spd = (68 + dCfg.aiSmartness * 42) * (e.speedTimer > 0 ? 1.38 : 1) * dt;
        const moveAng = bestDist < 85 ? targetAng + e.strafeSign * 1.1 : targetAng;
        const stepX = Math.cos(moveAng) * spd;
        const stepY = Math.sin(moveAng) * spd;
        const movedX = !isBlocked(e.x + stepX, e.y, 13, blocks);
        const movedY = !isBlocked(e.x, e.y + stepY, 13, blocks);
        if (movedX) e.x += stepX;
        if (movedY) e.y += stepY;
        if (!movedX && !movedY) {
          const altAng = targetAng + e.strafeSign * (Math.PI / 2);
          const ax = Math.cos(altAng) * spd;
          const ay = Math.sin(altAng) * spd;
          if (!isBlocked(e.x + ax, e.y, 13, blocks)) e.x += ax;
          if (!isBlocked(e.x, e.y + ay, 13, blocks)) e.y += ay;
        }

        e.fireCd -= dt;
        if (e.fireCd <= 0) {
          e.fireCd = Math.max(0.65, (1.75 - dCfg.aiSmartness * 0.65) / dCfg.spawnScale);
          const offsets = e.tripleTimer > 0 ? [-0.2, 0, 0.2] : [0];
          const shellSpd = 225 * dCfg.speedScale;
          for (const off of offsets) {
            const a = e.angle + off;
            shellsRef.current.push({
              x: e.x + Math.cos(a) * 16,
              y: e.y + Math.sin(a) * 16,
              vx: Math.cos(a) * shellSpd,
              vy: Math.sin(a) * shellSpd,
              bounces: 1,
              maxBounces: 1,
              ownerId: e.id,
              grace: 0.14,
              color: e.color,
            });
          }
        }
      }
      }

      // Solid Tank-to-Tank Collision Separation (no passing through each other)
      const MIN_TANK_DIST = 26;
      const separateTanks = (a: { x: number; y: number }, b: { x: number; y: number }) => {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist >= MIN_TANK_DIST) return;
        const nx = dist > 0.01 ? dx / dist : 1;
        const ny = dist > 0.01 ? dy / dist : 0;
        const overlap = MIN_TANK_DIST - dist;
        const pushA = overlap * 0.5;
        const pushB = overlap * 0.5;

        if (!isBlocked(a.x - nx * pushA, a.y, 13, blocks)) a.x -= nx * pushA;
        if (!isBlocked(a.x, a.y - ny * pushA, 13, blocks)) a.y -= ny * pushA;
        if (!isBlocked(b.x + nx * pushB, b.y, 13, blocks)) b.x += nx * pushB;
        if (!isBlocked(b.x, b.y + ny * pushB, 13, blocks)) b.y += ny * pushB;

        const remDx = b.x - a.x;
        const remDy = b.y - a.y;
        const remDist = Math.hypot(remDx, remDy);
        if (remDist < MIN_TANK_DIST - 0.5) {
          const remOverlap = MIN_TANK_DIST - remDist;
          if (!isBlocked(a.x - nx * remOverlap, a.y - ny * remOverlap, 13, blocks)) {
            a.x -= nx * remOverlap;
            a.y -= ny * remOverlap;
          } else if (!isBlocked(b.x + nx * remOverlap, b.y + ny * remOverlap, 13, blocks)) {
            b.x += nx * remOverlap;
            b.y += ny * remOverlap;
          }
        }
      };

      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < enemiesRef.current.length; i++) {
          separateTanks(p, enemiesRef.current[i]);
          for (let j = i + 1; j < enemiesRef.current.length; j++) {
            separateTanks(enemiesRef.current[i], enemiesRef.current[j]);
          }
        }
      }

      // Sub-stepped bouncing shells with exact circle-AABB normal push-out
      const nextShells: Shell[] = [];
      const SHELL_R = 4;
      const SHELL_STEPS = 2;
      const shellDt = dt / SHELL_STEPS;
      for (const s of shellsRef.current) {
        if (s.grace > 0) s.grace = Math.max(0, s.grace - dt);
        let destroyed = false;
        let consumed = false;

        for (let step = 0; step < SHELL_STEPS; step++) {
          s.x += s.vx * shellDt;
          s.y += s.vy * shellDt;
          let bounced = false;

          if (s.x < SHELL_R + 4) {
            s.x = SHELL_R + 4;
            s.vx = Math.abs(s.vx);
            bounced = true;
          } else if (s.x > W - SHELL_R - 4) {
            s.x = W - SHELL_R - 4;
            s.vx = -Math.abs(s.vx);
            bounced = true;
          }
          if (s.y < SHELL_R + 4) {
            s.y = SHELL_R + 4;
            s.vy = Math.abs(s.vy);
            bounced = true;
          } else if (s.y > H - SHELL_R - 4) {
            s.y = H - SHELL_R - 4;
            s.vy = -Math.abs(s.vy);
            bounced = true;
          }

          for (const b of blocks) {
            const cx = Math.max(b.x, Math.min(s.x, b.x + b.w));
            const cy = Math.max(b.y, Math.min(s.y, b.y + b.h));
            const dx = s.x - cx;
            const dy = s.y - cy;
            const distSq = dx * dx + dy * dy;
            if (distSq < SHELL_R * SHELL_R) {
              const dist = Math.sqrt(distSq);
              let nx = 0;
              let ny = 0;
              if (dist > 0.001) {
                nx = dx / dist;
                ny = dy / dist;
              } else {
                const leftPen = s.x - b.x;
                const rightPen = b.x + b.w - s.x;
                const topPen = s.y - b.y;
                const bottomPen = b.y + b.h - s.y;
                const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
                if (minPen === leftPen) nx = -1;
                else if (minPen === rightPen) nx = 1;
                else if (minPen === topPen) ny = -1;
                else ny = 1;
              }
              s.x = cx + nx * (SHELL_R + 0.5);
              s.y = cy + ny * (SHELL_R + 0.5);
              const dot = s.vx * nx + s.vy * ny;
              if (dot < 0) {
                s.vx -= 2 * dot * nx;
                s.vy -= 2 * dot * ny;
              }
              bounced = true;
              break;
            }
          }

          if (bounced) {
            s.bounces -= 1;
            if (s.bounces < 0) {
              destroyed = true;
              break;
            }
            sound.playBounce();
          }

          // Check player shells hitting live Opponent in Lobby Mode
          if (
            isLobbyRef.current &&
            s.ownerId === 'player' &&
            oppTankRef.current.alive &&
            Math.hypot(s.x - oppTankRef.current.x, s.y - oppTankRef.current.y) < 16
          ) {
            consumed = true;
            scoreRef.current += 100;
            setScore(scoreRef.current);
            sound.playExplosion();
            haptics.impact();
            spawnBlast(oppTankRef.current.x, oppTankRef.current.y, '#FACC15', 'HIT! +100');
            break;
          }

          // Check enemy hits in Solo / AI Tournament
          const bouncedOnce = s.bounces < s.maxBounces;
          enemiesRef.current = enemiesRef.current.filter((e) => {
            if (consumed) return true;
            const isSelfBeforeBounce = s.ownerId === e.id && (!bouncedOnce || s.grace > 0);
            if (isSelfBeforeBounce) return true;
            if (Math.hypot(s.x - e.x, s.y - e.y) < 16) {
              consumed = true;
              if (e.shieldTimer > 0) {
                e.shieldTimer = 0;
                sound.playHit();
                spawnBlast(e.x, e.y, '#FACC15', 'BLOCKED');
                return true;
              }
              const byPlayer = s.ownerId === 'player';
              scoreRef.current += byPlayer ? 100 : 40;
              setScore(scoreRef.current);
              sound.playExplosion();
              if (byPlayer) haptics.impact();
              spawnBlast(e.x, e.y, e.color, byPlayer ? '+100' : 'KO!');
              return false;
            }
            return true;
          });
          if (consumed) break;

          // Enemy/Opponent shells hitting Player
          if (
            s.ownerId !== 'player' &&
            p.invuln <= 0 &&
            Math.hypot(s.x - p.x, s.y - p.y) < 15
          ) {
            if (p.shieldTimer > 0) {
              p.shieldTimer = 0;
              sound.playHit();
              haptics.tick();
              spawnBlast(p.x, p.y, '#FACC15', 'SHIELD!');
              consumed = true;
              break;
            }
            heartsRef.current -= 1;
            setHearts(heartsRef.current);
            p.invuln = 1.2;
            sound.playExplosion();
            haptics.error();
            spawnBlast(p.x, p.y, '#F43F5E', 'HIT!');
            if (heartsRef.current <= 0) {
              finishGame(false);
              return;
            }
            consumed = true;
            break;
          }
        }

        if (!destroyed && !consumed) nextShells.push(s);
      }
      shellsRef.current = nextShells;

      // Particles & banners
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        return pt.life > 0;
      });
      bannersRef.current = bannersRef.current.filter((b) => {
        b.life -= dt;
        b.y -= 26 * dt;
        return b.life > 0;
      });

      if (!isLobbyRef.current && enemiesRef.current.length === 0) {
        stageRef.current += 1;
        setStage(stageRef.current);
        scoreRef.current += 150;
        setScore(scoreRef.current);
        sound.playLevelUp();
        sound.playCrowdCheer('goal');
        spawnStage(stageRef.current);
      }

      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, isBlocked, reportLobbyLive, spawnBlast, spawnPowerUp, spawnStage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft') keysRef.current.left = true;
      if (e.key === 'ArrowRight') keysRef.current.right = true;
      if (e.key === 'ArrowUp') keysRef.current.up = true;
      if (e.key === 'ArrowDown') keysRef.current.down = true;
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        fireShell();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') keysRef.current.left = false;
      if (e.key === 'ArrowRight') keysRef.current.right = false;
      if (e.key === 'ArrowUp') keysRef.current.up = false;
      if (e.key === 'ArrowDown') keysRef.current.down = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [fireShell, togglePause]);

  return (
    <GameLayout
      gameId="tankduel"
      gameState={gameState}
      score={score}
      won={lobbyMatch ? hearts > 0 && score >= (lobbyMatch.opponentScore ?? 0) : score >= 300}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5">
          <span className="font-mono text-xs font-bold text-sky-400">
            S{stage} · {mapName}
          </span>
          <div className="flex items-center gap-1">
            {[1, 2, 3].map((n) => (
              <Heart
                key={n}
                className={`w-4 h-4 ${
                  n <= hearts ? 'text-rose-500 fill-rose-500' : 'text-slate-300 dark:text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2.5">
        {(activeBuff.triple > 0 || activeBuff.shield > 0 || activeBuff.speed > 0) && (
          <div className="flex items-center gap-2 text-[11px] font-bold">
            {activeBuff.triple > 0 && (
              <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 flex items-center gap-1">
                <Sparkles className="w-3 h-3" /> 3X {activeBuff.triple}s
              </span>
            )}
            {activeBuff.shield > 0 && (
              <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-300 flex items-center gap-1">
                <Shield className="w-3 h-3" /> {activeBuff.shield}s
              </span>
            )}
            {activeBuff.speed > 0 && (
              <span className="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center gap-1">
                <Zap className="w-3 h-3" /> {activeBuff.speed}s
              </span>
            )}
          </div>
        )}

        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            className="block w-[306px] h-[306px] sm:w-[340px] sm:h-[340px] rounded-xl touch-none"
          />
        </div>

        <div className="w-full max-w-[340px] flex items-center justify-between gap-4">
          <VirtualJoystick
            size={124}
            label="Drive"
            onChange={(v) => {
              joyRef.current = v;
            }}
          />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              fireShell();
            }}
            className="flex-1 min-h-[68px] rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 cursor-pointer touch-none select-none"
          >
            <Crosshair className="w-5 h-5" />
            Fire
          </button>
        </div>
      </div>
    </GameLayout>
  );
}
