import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 350;
const H = 260;
const GROUND_Y = H - 44;
const PLAYER_X = 72;
const PLAYER_SIZE = 24;

type ObstacleKind =
  | 'spike'
  | 'double-spike'
  | 'tall-spire'
  | 'block'
  | 'drone'
  | 'pad'
  | 'shard';

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: ObstacleKind;
  collected?: boolean;
  bobPhase?: number;
}

interface DashParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

interface SectorTheme {
  name: string;
  accent: string;
  grid: string;
  bgBottom: string;
  bgPulse: string;
}

const SECTOR_THEMES: SectorTheme[] = [
  { name: 'Sector 1', accent: '#38BDF8', grid: 'rgba(37, 99, 235, ', bgBottom: '#091128', bgPulse: '#0F1B3D' },
  { name: 'Sector 2', accent: '#818CF8', grid: 'rgba(99, 102, 241, ', bgBottom: '#0B102E', bgPulse: '#171E54' },
  { name: 'Sector 3', accent: '#C084FC', grid: 'rgba(168, 85, 247, ', bgBottom: '#130B2E', bgPulse: '#241354' },
  { name: 'Sector 4', accent: '#FBBF24', grid: 'rgba(245, 158, 11, ', bgBottom: '#1A1109', bgPulse: '#2E1E0B' },
  { name: 'Overdrive', accent: '#FB7185', grid: 'rgba(244, 63, 94, ', bgBottom: '#1C0813', bgPulse: '#340E21' },
];

function getSectorFromScore(pts: number): number {
  if (pts >= 800) return 5;
  if (pts >= 500) return 4;
  if (pts >= 280) return 3;
  if (pts >= 120) return 2;
  return 1;
}

function buildShuffledPatternBag(sector: number, lastId: number): number[] {
  const maxId =
    sector === 1 ? 7 : sector === 2 ? 11 : sector === 3 ? 14 : sector === 4 ? 17 : 18;
  const ids = Array.from({ length: maxId }, (_, i) => i);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  if (ids.length > 1 && ids[0] === lastId) {
    const swapIdx = ids.length - 1;
    [ids[0], ids[swapIdx]] = [ids[swapIdx], ids[0]];
  }
  return ids;
}

function createSetpieceById(id: number, x0: number, gapPx: number): { obs: Obstacle[]; spanPx: number } {
  const obs: Obstacle[] = [];
  switch (id) {
    case 0:
      // Ground spike + high reward shard
      obs.push(
        { x: x0, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 4, y: GROUND_Y - 84, w: 16, h: 16, kind: 'shard' }
      );
      return { obs, spanPx: 26 + gapPx };
    case 1:
      // 2-tier Skybridge + low drone ambush
      obs.push(
        { x: x0, y: GROUND_Y - 40, w: 78, h: 14, kind: 'block' },
        { x: x0 + 24, y: GROUND_Y - 64, w: 14, h: 14, kind: 'shard' },
        { x: x0 + 112, y: GROUND_Y - 88, w: 74, h: 14, kind: 'block' },
        { x: x0 + 118, y: GROUND_Y - 30, w: 26, h: 18, kind: 'drone', bobPhase: 0.7 },
        { x: x0 + 148, y: GROUND_Y - 114, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 190 + gapPx };
    case 2:
      // Double spike + tight follow-up single spike
      obs.push(
        { x: x0, y: GROUND_Y, w: 44, h: 24, kind: 'double-spike' },
        { x: x0 + 12, y: GROUND_Y - 76, w: 14, h: 14, kind: 'shard' },
        { x: x0 + 118, y: GROUND_Y, w: 24, h: 24, kind: 'spike' }
      );
      return { obs, spanPx: 144 + gapPx };
    case 3:
      // Telegraphed Tall Spire requiring double jump or timing
      obs.push(
        { x: x0, y: GROUND_Y, w: 24, h: 52, kind: 'tall-spire' },
        { x: x0 + 2, y: GROUND_Y - 88, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 30 + gapPx };
    case 4:
      // Bounce pad vault over Double Spike onto elevated bridge
      obs.push(
        { x: x0, y: GROUND_Y, w: 28, h: 10, kind: 'pad' },
        { x: x0 + 82, y: GROUND_Y, w: 44, h: 24, kind: 'double-spike' },
        { x: x0 + 102, y: GROUND_Y - 108, w: 14, h: 14, kind: 'shard' },
        { x: x0 + 162, y: GROUND_Y - 62, w: 72, h: 14, kind: 'block' }
      );
      return { obs, spanPx: 236 + gapPx };
    case 5:
      // Elevated platform over ground spike + hover drone
      obs.push(
        { x: x0, y: GROUND_Y - 40, w: 76, h: 14, kind: 'block' },
        { x: x0 + 34, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 132, y: GROUND_Y - 58, w: 26, h: 18, kind: 'drone', bobPhase: 1.5 },
        { x: x0 + 132, y: GROUND_Y - 98, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 160 + gapPx };
    case 6:
      // 3-Step Staircase Ascent
      obs.push(
        { x: x0, y: GROUND_Y - 36, w: 54, h: 14, kind: 'block' },
        { x: x0 + 78, y: GROUND_Y - 72, w: 54, h: 14, kind: 'block' },
        { x: x0 + 86, y: GROUND_Y, w: 44, h: 24, kind: 'double-spike' },
        { x: x0 + 156, y: GROUND_Y - 104, w: 58, h: 14, kind: 'block' },
        { x: x0 + 184, y: GROUND_Y - 130, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 216 + gapPx };
    case 7:
      // Drone Corridor: low hover drone + rear spike
      obs.push(
        { x: x0, y: GROUND_Y - 54, w: 26, h: 18, kind: 'drone', bobPhase: 2.2 },
        { x: x0 + 98, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 98, y: GROUND_Y - 82, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 126 + gapPx };
    case 8:
      // Spike -> Mid Pad -> High Shard Vault
      obs.push(
        { x: x0, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 78, y: GROUND_Y, w: 28, h: 10, kind: 'pad' },
        { x: x0 + 152, y: GROUND_Y, w: 44, h: 24, kind: 'double-spike' },
        { x: x0 + 166, y: GROUND_Y - 116, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 198 + gapPx };
    case 9:
      // Narrow Twin Spires with Floating Rescue Bridge
      obs.push(
        { x: x0, y: GROUND_Y, w: 24, h: 48, kind: 'tall-spire' },
        { x: x0 + 62, y: GROUND_Y - 74, w: 66, h: 14, kind: 'block' },
        { x: x0 + 95, y: GROUND_Y - 102, w: 14, h: 14, kind: 'shard' },
        { x: x0 + 150, y: GROUND_Y, w: 24, h: 24, kind: 'spike' }
      );
      return { obs, spanPx: 178 + gapPx };
    case 10:
      // Low Drone -> Immediate Double Spike
      obs.push(
        { x: x0, y: GROUND_Y - 46, w: 26, h: 18, kind: 'drone', bobPhase: 0.4 },
        { x: x0 + 104, y: GROUND_Y, w: 44, h: 24, kind: 'double-spike' },
        { x: x0 + 54, y: GROUND_Y - 96, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 150 + gapPx };
    case 11:
      // Rapid Pad Over Spike -> Skybridge -> Rear Drone
      obs.push(
        { x: x0, y: GROUND_Y, w: 28, h: 10, kind: 'pad' },
        { x: x0 + 76, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 116, y: GROUND_Y - 82, w: 70, h: 14, kind: 'block' },
        { x: x0 + 148, y: GROUND_Y - 108, w: 14, h: 14, kind: 'shard' },
        { x: x0 + 216, y: GROUND_Y - 40, w: 26, h: 18, kind: 'drone', bobPhase: 3.1 }
      );
      return { obs, spanPx: 244 + gapPx };
    case 12:
      // Split-Gate Choice: Ride top block OR stay low under hover drone
      obs.push(
        { x: x0, y: GROUND_Y - 52, w: 72, h: 14, kind: 'block' },
        { x: x0 + 30, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 114, y: GROUND_Y - 98, w: 26, h: 18, kind: 'drone', bobPhase: 1.9 },
        { x: x0 + 114, y: GROUND_Y - 34, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 144 + gapPx };
    case 13:
      // Zig-Zag Drone Slalom + End Spike
      obs.push(
        { x: x0, y: GROUND_Y - 82, w: 26, h: 18, kind: 'drone', bobPhase: 0.2 },
        { x: x0 + 82, y: GROUND_Y - 36, w: 26, h: 18, kind: 'drone', bobPhase: 2.5 },
        { x: x0 + 172, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 82, y: GROUND_Y - 84, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 198 + gapPx };
    case 14:
      // Rhythm Hop Gauntlet (3 spaced ground hazards)
      obs.push(
        { x: x0, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 96, y: GROUND_Y, w: 44, h: 24, kind: 'double-spike' },
        { x: x0 + 196, y: GROUND_Y, w: 24, h: 24, kind: 'spike' },
        { x: x0 + 114, y: GROUND_Y - 84, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 222 + gapPx };
    case 15:
      // Tall Spire + High Rear Hover Drone
      obs.push(
        { x: x0, y: GROUND_Y, w: 24, h: 52, kind: 'tall-spire' },
        { x: x0 + 106, y: GROUND_Y - 66, w: 26, h: 18, kind: 'drone', bobPhase: 4.1 },
        { x: x0 + 106, y: GROUND_Y - 108, w: 14, h: 14, kind: 'shard' }
      );
      return { obs, spanPx: 136 + gapPx };
    case 16:
      // Tight Narrow Squeeze Bridges over Double Spikes
      obs.push(
        { x: x0, y: GROUND_Y - 46, w: 48, h: 14, kind: 'block' },
        { x: x0 + 16, y: GROUND_Y, w: 44, h: 24, kind: 'double-spike' },
        { x: x0 + 92, y: GROUND_Y - 82, w: 48, h: 14, kind: 'block' },
        { x: x0 + 112, y: GROUND_Y - 110, w: 14, h: 14, kind: 'shard' },
        { x: x0 + 112, y: GROUND_Y, w: 24, h: 24, kind: 'spike' }
      );
      return { obs, spanPx: 144 + gapPx };
    default:
      // Pattern 17 Overdrive Finale Gauntlet
      obs.push(
        { x: x0, y: GROUND_Y, w: 28, h: 10, kind: 'pad' },
        { x: x0 + 82, y: GROUND_Y, w: 24, h: 50, kind: 'tall-spire' },
        { x: x0 + 150, y: GROUND_Y - 76, w: 58, h: 14, kind: 'block' },
        { x: x0 + 178, y: GROUND_Y - 104, w: 14, h: 14, kind: 'shard' },
        { x: x0 + 236, y: GROUND_Y - 52, w: 26, h: 18, kind: 'drone', bobPhase: 1.2 },
        { x: x0 + 244, y: GROUND_Y, w: 44, h: 24, kind: 'double-spike' }
      );
      return { obs, spanPx: 292 + gapPx };
  }
}

export function CyberDashGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const aiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const lobbyMatchRef = useRef(lobbyMatch);
  lobbyMatchRef.current = lobbyMatch;
  const soundEnabledRef = useRef(settings.soundEnabled);
  soundEnabledRef.current = settings.soundEnabled;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [aiDead, setAiDead] = useState(false);
  const [aiFlash, setAiFlash] = useState<string | null>(null);
  const [jumpsLeft, setJumpsLeft] = useState(2);
  const [sector, setSector] = useState(1);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerRef = useRef({
    y: GROUND_Y - PLAYER_SIZE,
    vy: 0,
    jumps: 0,
    rot: 0,
    onGround: true,
  });
  const aiRef = useRef({
    y: GROUND_Y - PLAYER_SIZE,
    vy: 0,
    jumps: 0,
    rot: 0,
    onGround: true,
    alive: true,
    score: 0,
  });
  const obsRef = useRef<Obstacle[]>([]);
  const aiObsRef = useRef<Obstacle[]>([]);
  const aiBagRef = useRef<number[]>([]);
  const aiLastPatternRef = useRef(-1);
  const aiSpawnCdRef = useRef(0.75);
  const patternBagRef = useRef<number[]>([]);
  const lastPatternRef = useRef(-1);
  const particlesRef = useRef<DashParticle[]>([]);
  const aiParticlesRef = useRef<DashParticle[]>([]);
  const spawnCdRef = useRef(0.75);
  const jumpStepRef = useRef(0);
  const scoreRef = useRef(0);
  const sectorRef = useRef(1);
  const elapsedRef = useRef(0);
  const beatFlashRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const aiFlashTimerRef = useRef<number | null>(null);
  const oppInterpRef = useRef({
    y: GROUND_Y - PLAYER_SIZE,
    speed: 245,
    scroll: 0,
    rot: 0,
  });

  stateRef.current = gameState;

  useEffect(() => {
    return () => {
      if (aiFlashTimerRef.current !== null) {
        window.clearTimeout(aiFlashTimerRef.current);
      }
    };
  }, []);

  const triggerAiFlash = useCallback((msg: string) => {
    setAiFlash(msg);
    if (aiFlashTimerRef.current !== null) window.clearTimeout(aiFlashTimerRef.current);
    aiFlashTimerRef.current = window.setTimeout(() => {
      setAiFlash(null);
      aiFlashTimerRef.current = null;
    }, 700);
  }, []);

  const spawnDust = useCallback(
    (target: DashParticle[], x: number, y: number, color: string, count = 6) => {
      for (let i = 0; i < count; i++) {
        target.push({
          x,
          y,
          vx: -60 - Math.random() * 90,
          vy: (Math.random() - 0.5) * 110,
          life: 0.34,
          color,
        });
      }
    },
    []
  );

  const spawnAdventureSetpiece = useCallback((speed: number, curScore: number, isAi: boolean) => {
    const curSector = getSectorFromScore(curScore);
    const bagRef = isAi ? aiBagRef : patternBagRef;
    const lastRef = isAi ? aiLastPatternRef : lastPatternRef;
    if (bagRef.current.length === 0) {
      bagRef.current = buildShuffledPatternBag(curSector, lastRef.current);
    }
    const patternId = bagRef.current.shift()!;
    lastRef.current = patternId;

    const sectorGapTighten = (curSector - 1) * 14;
    const gapPx = Math.max(
      118,
      204 - sectorGapTighten - (diffRef.current.spawnScale - 1) * 32
    );
    const { obs, spanPx } = createSetpieceById(patternId, W + 32, gapPx);
    if (isAi) {
      aiObsRef.current.push(...obs);
    } else {
      obsRef.current.push(...obs);
    }
    return spanPx / speed;
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = isTourneyRef.current
      ? scoreRef.current >= aiRef.current.score
      : scoreRef.current >= 500;
    sound.playExplosion();
    haptics.error();
    if (won) sound.playCrowdCheer('win');
    else sound.playGameOver();
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'cyberdash',
      score: scoreRef.current,
      won,
      durationSeconds: elapsedRef.current,
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const jump = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const p = playerRef.current;
    if (p.jumps < 2) {
      const isDouble = p.jumps === 1;
      p.vy = isDouble ? -400 : -435;
      p.jumps += 1;
      p.onGround = false;
      setJumpsLeft(Math.max(0, 2 - p.jumps));
      spawnDust(
        particlesRef.current,
        PLAYER_X,
        p.y + PLAYER_SIZE,
        isDouble ? '#38BDF8' : '#FFFFFF',
        isDouble ? 9 : 5
      );
      if (soundEnabledRef.current) {
        sound.playBeatJump(jumpStepRef.current++, isDouble);
      } else {
        sound.playJump();
      }
      if (isDouble) haptics.tick();
      else haptics.tap();
    }
  }, [spawnDust]);

  const drawArena = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      obsList: Obstacle[],
      particles: DashParticle[],
      runner: { y: number; rot: number },
      theme: SectorTheme,
      cubeFill: string,
      cubeStroke: string,
      scrollShift: number,
      flash: number,
      overlayKO: boolean
    ) => {
      const bg = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
      bg.addColorStop(0, '#050814');
      bg.addColorStop(1, flash > 0.25 ? theme.bgPulse : theme.bgBottom);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Beat equalizer backdrop bars
      ctx.fillStyle = `${theme.grid}${0.08 + flash * 0.1})`;
      for (let i = 0; i < 14; i++) {
        const barH = 18 + Math.abs(Math.sin(elapsedRef.current * 6 + i * 0.7)) * (26 + flash * 28);
        ctx.fillRect(i * 26 + 4, GROUND_Y - barH, 16, barH);
      }

      // Parallax neon grid lines
      ctx.strokeStyle = `${theme.grid}${0.18 + flash * 0.16})`;
      ctx.lineWidth = 1;
      const shift = Math.floor(scrollShift) % 35;
      for (let x = -shift; x < W; x += 35) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, GROUND_Y);
        ctx.stroke();
      }

      // Ground
      ctx.fillStyle = '#0D1730';
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = flash > 0.35 ? '#F8FAFC' : theme.accent;
      ctx.fillRect(0, GROUND_Y, W, 3);

      // Obstacles, skybridges, bounce pads, drones & shards
      for (const o of obsList) {
        if (o.kind === 'shard' && !o.collected) {
          ctx.save();
          ctx.translate(o.x, o.y);
          ctx.rotate(elapsedRef.current * 3);
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.moveTo(0, -9);
          ctx.lineTo(7, 0);
          ctx.lineTo(0, 9);
          ctx.lineTo(-7, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (o.kind === 'block') {
          ctx.fillStyle = '#1E3A8A';
          ctx.beginPath();
          ctx.roundRect(o.x, o.y, o.w, o.h, 5);
          ctx.fill();
          ctx.fillStyle = theme.accent;
          ctx.fillRect(o.x + 2, o.y, o.w - 4, 3.5);
        } else if (o.kind === 'pad') {
          ctx.fillStyle = '#0284C7';
          ctx.beginPath();
          ctx.roundRect(o.x, GROUND_Y - 8, o.w, 8, 4);
          ctx.fill();
          ctx.fillStyle = '#38BDF8';
          ctx.fillRect(o.x + 4, GROUND_Y - 10, o.w - 8, 3);
        } else if (o.kind === 'spike') {
          ctx.fillStyle = '#F43F5E';
          ctx.beginPath();
          ctx.moveTo(o.x - 12, GROUND_Y);
          ctx.lineTo(o.x, GROUND_Y - 24);
          ctx.lineTo(o.x + 12, GROUND_Y);
          ctx.closePath();
          ctx.fill();
        } else if (o.kind === 'double-spike') {
          ctx.fillStyle = '#F43F5E';
          for (const ox of [-11, 11]) {
            ctx.beginPath();
            ctx.moveTo(o.x + ox - 11, GROUND_Y);
            ctx.lineTo(o.x + ox, GROUND_Y - 24);
            ctx.lineTo(o.x + ox + 11, GROUND_Y);
            ctx.closePath();
            ctx.fill();
          }
          ctx.fillStyle = '#FDA4AF';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('2X', o.x, GROUND_Y - 30);
        } else if (o.kind === 'tall-spire') {
          ctx.fillStyle = '#EF4444';
          ctx.beginPath();
          ctx.roundRect(o.x - 10, GROUND_Y - o.h, 20, o.h, [4, 4, 0, 0]);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.fillRect(o.x - 6, GROUND_Y - o.h + 5, 12, 4);
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('2X', o.x, GROUND_Y - o.h - 6);
        } else if (o.kind === 'drone') {
          const hoverY = o.y + Math.sin(elapsedRef.current * 7 + (o.bobPhase ?? 0)) * 5;
          ctx.fillStyle = '#A855F7';
          ctx.beginPath();
          ctx.roundRect(o.x - 13, hoverY - 9, 26, 16, 7);
          ctx.fill();
          ctx.fillStyle = '#F43F5E';
          ctx.beginPath();
          ctx.arc(o.x - 5, hoverY - 1, 3.5, 0, Math.PI * 2);
          ctx.arc(o.x + 5, hoverY - 1, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Particles
      for (const pt of particles) {
        ctx.globalAlpha = Math.max(0, pt.life / 0.34);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - 2, pt.y - 2, 4, 4);
      }
      ctx.globalAlpha = 1;

      // Runner Cube
      if (!overlayKO) {
        ctx.save();
        ctx.translate(PLAYER_X, runner.y + PLAYER_SIZE / 2);
        ctx.rotate(runner.rot);
        ctx.fillStyle = cubeFill;
        ctx.beginPath();
        ctx.roundRect(-PLAYER_SIZE / 2, -PLAYER_SIZE / 2, PLAYER_SIZE, PLAYER_SIZE, 5);
        ctx.fill();
        ctx.strokeStyle = cubeStroke;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-5, -5, 4, 4);
        ctx.fillRect(2, -5, 4, 4);
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#FDA4AF';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('OUT!', W / 2, H / 2);
      }
    },
    []
  );

  const draw = useCallback(() => {
    const dpr = window.devicePixelRatio || 1;
    const flash = beatFlashRef.current;
    const pTheme = SECTOR_THEMES[Math.min(SECTOR_THEMES.length - 1, sectorRef.current - 1)];

    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        if (canvas.width !== W * dpr || canvas.height !== H * dpr) {
          canvas.width = W * dpr;
          canvas.height = H * dpr;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawArena(
          ctx,
          obsRef.current,
          particlesRef.current,
          playerRef.current,
          pTheme,
          '#2563EB',
          pTheme.accent,
          elapsedRef.current * 175,
          flash,
          false
        );
      }
    }

    const aiCanvas = aiCanvasRef.current;
    const activeLobby = lobbyMatchRef.current;
    if ((isTourneyRef.current || activeLobby) && aiCanvas) {
      const actx = aiCanvas.getContext('2d');
      if (actx) {
        const aw = 136;
        const ah = 101;
        if (aiCanvas.width !== aw * dpr || aiCanvas.height !== ah * dpr) {
          aiCanvas.width = aw * dpr;
          aiCanvas.height = ah * dpr;
        }
        actx.setTransform((aw * dpr) / W, 0, 0, (ah * dpr) / H, 0, 0);

        const isLobbyView = Boolean(activeLobby && !isTourneyRef.current);
        if (isLobbyView) {
          const live = activeLobby?.opponentLive;
          const opp = oppInterpRef.current;
          const oppIsHost = activeLobby?.role === 'guest';
          const oppSector = Math.max(1, Math.min(SECTOR_THEMES.length, live?.s ?? 1));
          const oppTheme = SECTOR_THEMES[oppSector - 1];
          const oppFinished = Boolean(activeLobby?.opponentFinished || activeLobby?.status === 'finished');
          drawArena(
            actx,
            [],
            [],
            { y: opp.y, rot: opp.rot },
            oppTheme,
            oppIsHost ? '#2563EB' : '#E11D48',
            oppIsHost ? '#93C5FD' : '#FDA4AF',
            opp.scroll,
            flash * 0.7,
            oppFinished
          );
        } else {
          const aiSec = getSectorFromScore(aiRef.current.score);
          const aiTheme = SECTOR_THEMES[Math.min(SECTOR_THEMES.length - 1, aiSec - 1)];
          drawArena(
            actx,
            aiObsRef.current,
            aiParticlesRef.current,
            aiRef.current,
            aiTheme,
            '#7E22CE',
            '#C084FC',
            elapsedRef.current * 175,
            flash * 0.7,
            !aiRef.current.alive
          );
        }
      }
    }
  }, [drawArena]);

  const startGame = useCallback(() => {
    playerRef.current = { y: GROUND_Y - PLAYER_SIZE, vy: 0, jumps: 0, rot: 0, onGround: true };
    aiRef.current = {
      y: GROUND_Y - PLAYER_SIZE,
      vy: 0,
      jumps: 0,
      rot: 0,
      onGround: true,
      alive: true,
      score: 0,
    };
    obsRef.current = [];
    aiObsRef.current = [];
    patternBagRef.current = [];
    aiBagRef.current = [];
    lastPatternRef.current = -1;
    aiLastPatternRef.current = -1;
    particlesRef.current = [];
    aiParticlesRef.current = [];
    spawnCdRef.current = 0.75;
    aiSpawnCdRef.current = 0.75;
    jumpStepRef.current = 0;
    scoreRef.current = 0;
    sectorRef.current = 1;
    elapsedRef.current = 0;
    beatFlashRef.current = 0;
    oppInterpRef.current = { y: GROUND_Y - PLAYER_SIZE, speed: 245, scroll: 0, rot: 0 };
    sessionRecordedRef.current = false;
    setScore(0);
    setAiScore(0);
    setAiDead(false);
    setAiFlash(null);
    setSector(1);
    setJumpsLeft(2);
    setRewardSummary(null);
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw]);

  const togglePause = useCallback(() => {
    setGameState((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let last = performance.now();
    let scoreTick = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      elapsedRef.current += dt;
      const dCfg = diffRef.current;

      // Escalating speed across long run (starts 245, climbs smoothly past 445)
      const speed = (245 + Math.min(200, elapsedRef.current * 4.9)) * dCfg.speedScale;

      const beatProg = sound.getRhythmBeatProgress();
      beatFlashRef.current = Math.max(0, 1 - beatProg * 2.1);

      scoreTick += dt;
      if (scoreTick >= 0.25) {
        scoreTick = 0;
        scoreRef.current += 5;
        setScore(scoreRef.current);
        const nextSec = getSectorFromScore(scoreRef.current);
        if (nextSec !== sectorRef.current) {
          sectorRef.current = nextSec;
          setSector(nextSec);
          sound.playPowerUp();
          haptics.powerUp();
        }
        if (isTourneyRef.current && aiRef.current.alive) {
          aiRef.current.score += 5;
          setAiScore(aiRef.current.score);
        }
      }

      spawnCdRef.current -= dt;
      if (spawnCdRef.current <= 0) {
        const delay = spawnAdventureSetpiece(speed, scoreRef.current, false);
        const minCd = Math.max(0.54, 0.88 - (sectorRef.current - 1) * 0.08);
        spawnCdRef.current = Math.max(minCd, delay / Math.max(0.88, dCfg.spawnScale * 0.94));
      }

      const p = playerRef.current;
      const SUBSTEPS = 2;
      const subDt = dt / SUBSTEPS;
      let landed = false;

      for (let s = 0; s < SUBSTEPS; s++) {
        const prevBottom = p.y + PLAYER_SIZE;
        p.vy += 1280 * subDt;
        p.y += p.vy * subDt;

        if (p.y >= GROUND_Y - PLAYER_SIZE) {
          p.y = GROUND_Y - PLAYER_SIZE;
          p.vy = 0;
          landed = true;
        }

        const nextObs: Obstacle[] = [];
        for (const o of obsRef.current) {
          o.x -= speed * subDt;
          if (o.x + o.w < -45) continue;

          if (o.kind === 'shard') {
            if (!o.collected && Math.hypot(o.x - PLAYER_X, o.y - (p.y + PLAYER_SIZE / 2)) < 22) {
              o.collected = true;
              scoreRef.current += 30;
              setScore(scoreRef.current);
              spawnDust(particlesRef.current, o.x, o.y, '#FACC15', 8);
              sound.playScore();
              haptics.score();
              continue;
            }
          } else if (o.kind === 'block') {
            const withinX = PLAYER_X + 10 > o.x && PLAYER_X - 10 < o.x + o.w;
            if (withinX) {
              const curBottom = p.y + PLAYER_SIZE;
              if (p.vy >= 0 && prevBottom <= o.y + 8 && curBottom >= o.y) {
                p.y = o.y - PLAYER_SIZE;
                p.vy = 0;
                landed = true;
              } else if (p.y + 4 < o.y + o.h && curBottom > o.y + 6) {
                finishGame();
                return;
              }
            }
          } else if (o.kind === 'pad') {
            if (
              PLAYER_X + 11 > o.x &&
              PLAYER_X - 11 < o.x + o.w &&
              p.y + PLAYER_SIZE >= GROUND_Y - 10
            ) {
              p.vy = -535;
              p.jumps = 1;
              setJumpsLeft(1);
              spawnDust(particlesRef.current, PLAYER_X, GROUND_Y - 8, '#38BDF8', 10);
              sound.playBeatJump(jumpStepRef.current++, true);
              haptics.powerUp();
            }
          } else if (o.kind === 'drone') {
            const hoverY = o.y + Math.sin(elapsedRef.current * 7 + (o.bobPhase ?? 0)) * 5;
            if (Math.abs(o.x - PLAYER_X) < 18 && Math.abs(hoverY - (p.y + PLAYER_SIZE / 2)) < 17) {
              finishGame();
              return;
            }
          } else {
            const halfW = o.kind === 'double-spike' ? 21 : 10;
            const hitH = o.kind === 'tall-spire' ? o.h - 6 : 19;
            if (Math.abs(o.x - PLAYER_X) < halfW && p.y + PLAYER_SIZE > GROUND_Y - hitH) {
              finishGame();
              return;
            }
          }

          nextObs.push(o);
        }
        obsRef.current = nextObs;
      }

      if (landed) {
        if (!p.onGround || p.jumps !== 0) {
          p.jumps = 0;
          setJumpsLeft(2);
        }
        p.onGround = true;
        p.rot = 0;
      } else {
        p.onGround = false;
        p.rot += dt * 7;
      }

      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.life -= dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        return pt.life > 0;
      });

      // Independent Tournament AI Arena
      if (isTourneyRef.current) {
        const ai = aiRef.current;
        if (ai.alive) {
          aiSpawnCdRef.current -= dt;
          if (aiSpawnCdRef.current <= 0) {
            const aiSec = getSectorFromScore(ai.score);
            const delay = spawnAdventureSetpiece(speed, ai.score, true);
            const minCd = Math.max(0.54, 0.88 - (aiSec - 1) * 0.08);
            aiSpawnCdRef.current = Math.max(minCd, delay / Math.max(0.88, dCfg.spawnScale * 0.94));
          }

          // Smart AI jump planner before physics step
          const aheadHaz = aiObsRef.current.find(
            (o) => o.kind !== 'shard' && o.x + o.w > PLAYER_X - 4 && o.x < PLAYER_X + 108
          );
          if (aheadHaz) {
            const dist = aheadHaz.x - PLAYER_X;
            const smart = dCfg.aiSmartness;
            const reactWindow = 48 + speed * 0.14;
            const needJump =
              (aheadHaz.kind === 'spike' ||
                aheadHaz.kind === 'double-spike' ||
                aheadHaz.kind === 'tall-spire') &&
              dist > 10 &&
              dist < reactWindow;
            const needBlockHop =
              aheadHaz.kind === 'block' &&
              dist > 6 &&
              dist < 62 &&
              aheadHaz.y < ai.y + PLAYER_SIZE;
            const needDroneAvoid =
              aheadHaz.kind === 'drone' &&
              dist > 8 &&
              dist < 76 &&
              aheadHaz.y > GROUND_Y - 72;

            if ((needJump || needBlockHop || needDroneAvoid) && Math.random() < smart * 0.92 + 0.12) {
              if (ai.onGround || (aheadHaz.kind === 'tall-spire' && ai.jumps < 2 && ai.vy > -120)) {
                ai.vy = ai.jumps === 1 ? -400 : -435;
                ai.jumps += 1;
                ai.onGround = false;
                spawnDust(aiParticlesRef.current, PLAYER_X, ai.y + PLAYER_SIZE, '#C084FC', 4);
              }
            }
          }

          let aiLanded = false;
          for (let s = 0; s < SUBSTEPS; s++) {
            const aiPrevBottom = ai.y + PLAYER_SIZE;
            ai.vy += 1280 * subDt;
            ai.y += ai.vy * subDt;
            if (ai.y >= GROUND_Y - PLAYER_SIZE) {
              ai.y = GROUND_Y - PLAYER_SIZE;
              ai.vy = 0;
              aiLanded = true;
            }

            const nextAiObs: Obstacle[] = [];
            for (const o of aiObsRef.current) {
              o.x -= speed * subDt;
              if (o.x + o.w < -45) continue;

              if (o.kind === 'shard') {
                if (!o.collected && Math.hypot(o.x - PLAYER_X, o.y - (ai.y + PLAYER_SIZE / 2)) < 22) {
                  o.collected = true;
                  ai.score += 30;
                  setAiScore(ai.score);
                  triggerAiFlash('+30');
                  spawnDust(aiParticlesRef.current, o.x, o.y, '#FACC15', 6);
                  continue;
                }
              } else if (o.kind === 'block') {
                const withinX = PLAYER_X + 10 > o.x && PLAYER_X - 10 < o.x + o.w;
                if (withinX) {
                  const curBottom = ai.y + PLAYER_SIZE;
                  if (ai.vy >= 0 && aiPrevBottom <= o.y + 8 && curBottom >= o.y) {
                    ai.y = o.y - PLAYER_SIZE;
                    ai.vy = 0;
                    aiLanded = true;
                  } else if (ai.y + 4 < o.y + o.h && curBottom > o.y + 6) {
                    ai.alive = false;
                    setAiDead(true);
                    triggerAiFlash('KO!');
                  }
                }
              } else if (o.kind === 'pad') {
                if (
                  PLAYER_X + 11 > o.x &&
                  PLAYER_X - 11 < o.x + o.w &&
                  ai.y + PLAYER_SIZE >= GROUND_Y - 10
                ) {
                  ai.vy = -535;
                  ai.jumps = 1;
                  spawnDust(aiParticlesRef.current, PLAYER_X, GROUND_Y - 8, '#C084FC', 7);
                }
              } else if (o.kind === 'drone') {
                const hoverY = o.y + Math.sin(elapsedRef.current * 7 + (o.bobPhase ?? 0)) * 5;
                if (Math.abs(o.x - PLAYER_X) < 17 && Math.abs(hoverY - (ai.y + PLAYER_SIZE / 2)) < 16) {
                  ai.alive = false;
                  setAiDead(true);
                  triggerAiFlash('KO!');
                }
              } else {
                const halfW = o.kind === 'double-spike' ? 19 : 10;
                const hitH = o.kind === 'tall-spire' ? o.h - 6 : 18;
                if (Math.abs(o.x - PLAYER_X) < halfW && ai.y + PLAYER_SIZE > GROUND_Y - hitH) {
                  ai.alive = false;
                  setAiDead(true);
                  triggerAiFlash('KO!');
                }
              }

              if (ai.alive) {
                nextAiObs.push(o);
              }
            }
            if (ai.alive) {
              aiObsRef.current = nextAiObs;
            }
          }

          if (ai.alive) {
            if (aiLanded) {
              ai.jumps = 0;
              ai.onGround = true;
              ai.rot = 0;
            } else {
              ai.onGround = false;
              ai.rot += dt * 7;
            }
          }
        }

        aiParticlesRef.current = aiParticlesRef.current.filter((pt) => {
          pt.life -= dt;
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          return pt.life > 0;
        });
      }

      if (lobbyMatchRef.current) {
        const oppLive = lobbyMatchRef.current.opponentLive;
        const opp = oppInterpRef.current;
        const targetY = Math.max(20, Math.min(GROUND_Y - PLAYER_SIZE, oppLive?.y ?? GROUND_Y - PLAYER_SIZE));
        const targetSpeed = Math.max(200, oppLive?.x ?? 245);
        opp.speed += (targetSpeed - opp.speed) * Math.min(1, dt * 8);
        if (!lobbyMatchRef.current.opponentFinished) {
          opp.scroll += opp.speed * dt * 0.72;
        }
        opp.y += (targetY - opp.y) * Math.min(1, dt * 18);
        if (opp.y < GROUND_Y - PLAYER_SIZE - 2) {
          opp.rot += dt * 7;
        } else {
          opp.rot = 0;
        }

        reportLobbyLive({
          x: Math.round(speed),
          y: Math.round(p.y),
          p: Math.max(0, 2 - p.jumps),
          s: sectorRef.current,
          t: scoreRef.current,
        });
      }

      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, reportLobbyLive, spawnAdventureSetpiece, spawnDust, triggerAiFlash]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        jump();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [jump, togglePause]);

  return (
    <GameLayout
      gameId="cyberdash"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      tournamentOutcome={
        tournamentMatch
          ? score > aiScore
            ? 'player'
            : aiScore > score
              ? 'ai'
              : 'draw'
          : undefined
      }
      won={tournamentMatch ? score >= aiScore : score >= 500}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3">
          <div className="text-center">
            <p className="text-[10px] font-medium text-slate-400">Sector</p>
            <p className="font-mono text-xs font-bold text-sky-400">
              {SECTOR_THEMES[Math.min(SECTOR_THEMES.length - 1, sector - 1)].name}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-medium text-slate-400">Air</span>
            {[0, 1].map((idx) => (
              <span
                key={idx}
                className={`w-2.5 h-2.5 rounded-full transition-colors ${
                  idx < jumpsLeft ? 'bg-sky-400 shadow-sm shadow-sky-400/60' : 'bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
      }
    >
      <div className="w-full max-w-lg flex flex-col items-center gap-3 min-h-0">
        <div className="flex items-start justify-center gap-2 sm:gap-3 min-h-0 shrink">
          <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl shrink min-h-0">
            <canvas
              ref={canvasRef}
              onPointerDown={(e) => {
                e.preventDefault();
                jump();
              }}
              className={`block rounded-xl touch-none cursor-pointer w-auto h-auto aspect-[350/260] ${
                tournamentMatch ? 'max-w-[228px] sm:max-w-[290px]' : 'max-w-[320px] sm:max-w-[350px]'
              }`}
            />
          </div>

          {tournamentMatch && (
            <div
              className={`w-[100px] sm:w-[132px] rounded-2xl p-1.5 sm:p-2 flex flex-col items-center shadow-lg shrink-0 ${
                tournamentMatch
                  ? 'bg-[#0D0A22] border border-purple-500/40 shadow-purple-900/20'
                  : lobbyMatch?.role === 'guest'
                    ? 'bg-[#081326] border border-blue-500/50 shadow-blue-900/20'
                    : 'bg-[#170914] border border-rose-500/50 shadow-rose-900/20'
              }`}
            >
              <div className="w-full flex items-center justify-between px-1 mb-1">
                <span
                  className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider truncate ${
                    tournamentMatch
                      ? 'text-purple-300'
                      : lobbyMatch?.role === 'guest'
                        ? 'text-sky-300'
                        : 'text-rose-300'
                  }`}
                >
                  {tournamentMatch ? 'AI Bot' : lobbyMatch?.opponentName ?? 'VS'}
                </span>
                {tournamentMatch && aiFlash ? (
                  <span className="text-[9px] sm:text-[10px] font-extrabold text-emerald-400">
                    {aiFlash}
                  </span>
                ) : (
                  <span
                    className={`font-mono text-[10px] sm:text-xs font-bold tabular-nums ${
                      tournamentMatch
                        ? 'text-purple-200'
                        : lobbyMatch?.role === 'guest'
                          ? 'text-sky-200'
                          : 'text-rose-200'
                    }`}
                  >
                    {tournamentMatch ? aiScore : lobbyMatch?.opponentScore ?? 0}
                  </span>
                )}
              </div>
              <canvas
                ref={aiCanvasRef}
                className={`ai-mini-canvas block w-[88px] h-[66px] sm:w-[116px] sm:h-[86px] rounded-lg border ${
                  tournamentMatch
                    ? 'border-purple-500/20'
                    : lobbyMatch?.role === 'guest'
                      ? 'border-blue-500/25'
                      : 'border-rose-500/25'
                }`}
              />
              <div
                className={`w-full mt-1 px-1 flex items-center justify-between text-[9px] sm:text-[10px] font-mono tabular-nums ${
                  tournamentMatch
                    ? 'text-purple-300/80'
                    : lobbyMatch?.role === 'guest'
                      ? 'text-sky-300/80'
                      : 'text-rose-300/80'
                }`}
              >
                <span>
                  {tournamentMatch
                    ? aiDead
                      ? 'OUT'
                      : `Sec.${getSectorFromScore(aiScore)}`
                    : lobbyMatch?.opponentFinished
                      ? 'DONE'
                      : `Sec.${lobbyMatch?.opponentLive?.s ?? 1}`}
                </span>
                <span>
                  {tournamentMatch
                    ? `${aiScore} pts`
                    : `${lobbyMatch?.opponentScore ?? 0} pts`}
                </span>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            jump();
          }}
          className="w-full max-w-[350px] min-h-[56px] rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 cursor-pointer touch-none select-none"
        >
          <ArrowUp className="w-5 h-5" />
          Jump / 2X Double Jump
        </button>
      </div>
    </GameLayout>
  );
}
