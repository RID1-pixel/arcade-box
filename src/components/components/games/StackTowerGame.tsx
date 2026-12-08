import { useCallback, useEffect, useRef, useState } from 'react';
import { Layers } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { ParticleSystem } from '../../utils/particles';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

const W = 340;
const H = 400;
const BLOCK_H = 22;
const GROUND_BASE_Y = H - 44;

interface StackedBlock {
  x: number;
  w: number;
  color: string;
}

const PALETTE = [
  '#EF4444',
  '#F97316',
  '#FACC15',
  '#22C55E',
  '#06B6D4',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
];

function lerpHex(a: string, b: string, t: number): string {
  const c = Math.max(0, Math.min(1, t));
  const ar = parseInt(a.slice(1, 3), 16);
  const ag = parseInt(a.slice(3, 5), 16);
  const ab = parseInt(a.slice(5, 7), 16);
  const br = parseInt(b.slice(1, 3), 16);
  const bg = parseInt(b.slice(3, 5), 16);
  const bb = parseInt(b.slice(5, 7), 16);
  const r = Math.round(ar + (br - ar) * c);
  const g = Math.round(ag + (bg - ag) * c);
  const bl = Math.round(ab + (bb - ab) * c);
  return `rgb(${r}, ${g}, ${bl})`;
}

const CLOUD_DEFS = [
  { x: 40, y: 72, scale: 1.05, speed: 12, depth: 0.35 },
  { x: 195, y: 128, scale: 0.85, speed: 9, depth: 0.25 },
  { x: 290, y: 54, scale: 1.15, speed: 15, depth: 0.45 },
  { x: 110, y: 198, scale: 0.92, speed: 11, depth: 0.3 },
  { x: 255, y: 248, scale: 0.78, speed: 8, depth: 0.22 },
  { x: 18, y: 310, scale: 0.96, speed: 13, depth: 0.38 },
];

const STAR_DEFS = [
  { x: 28, y: 32, r: 1.3, phase: 0.2 },
  { x: 74, y: 66, r: 1.6, phase: 1.1 },
  { x: 118, y: 24, r: 1.1, phase: 2.3 },
  { x: 162, y: 84, r: 1.4, phase: 0.7 },
  { x: 214, y: 40, r: 1.7, phase: 1.9 },
  { x: 256, y: 78, r: 1.2, phase: 2.8 },
  { x: 304, y: 28, r: 1.5, phase: 0.5 },
  { x: 48, y: 126, r: 1.2, phase: 1.6 },
  { x: 138, y: 148, r: 1.5, phase: 2.4 },
  { x: 286, y: 136, r: 1.3, phase: 1.2 },
  { x: 190, y: 110, r: 1.1, phase: 0.9 },
  { x: 320, y: 92, r: 1.4, phase: 2.1 },
];

const MAX_LEVEL = 10;

interface StackLevelSpec {
  level: number;
  baseWidth: number;
  dualWidth: number;
  baseSpeed: number;
  speedPerFloor: number;
  maxSpeed: number;
  perfectTol: number;
  windAmp: number;
  targetFloors: number;
  scoreMult: number;
}

function getStackLevelSpec(lvl: number): StackLevelSpec {
  const clamped = Math.max(1, Math.min(MAX_LEVEL, lvl));
  return {
    level: clamped,
    baseWidth: Math.round(182 - (clamped - 1) * 8.5),
    dualWidth: Math.round(120 - (clamped - 1) * 4.5),
    baseSpeed: 126 + (clamped - 1) * 13,
    speedPerFloor: 6 + Math.floor(clamped * 0.65),
    maxSpeed: 290 + (clamped - 1) * 16,
    perfectTol: Number(Math.max(2.6, 7.6 - (clamped - 1) * 0.55).toFixed(1)),
    windAmp: clamped >= 5 ? (clamped - 4) * 14 : 0,
    targetFloors: 10 + Math.floor(clamped * 0.6),
    scoreMult: Number((1 + (clamped - 1) * 0.18).toFixed(2)),
  };
}

export function StackTowerGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffRef = useRef(
    getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty)
  );
  diffRef.current = getDifficultyConfig(
    lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty
  );
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const isDualRef = useRef(Boolean(tournamentMatch || lobbyMatch));
  isDualRef.current = Boolean(tournamentMatch || lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [selectedLevel, setSelectedLevel] = useState(1);
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [floors, setFloors] = useState(0);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const levelSpecRef = useRef<StackLevelSpec>(getStackLevelSpec(1));
  const stackRef = useRef<StackedBlock[]>([
    { x: (W - 182) / 2, w: 182, color: PALETTE[0] },
  ]);
  const moverRef = useRef({ x: 80, w: 182, dir: 1, speed: 126, color: PALETTE[1] });
  const aiStackRef = useRef<StackedBlock[]>([
    { x: W * 0.75 - 56, w: 112, color: '#9333EA' },
  ]);
  const oppStackRef = useRef<StackedBlock[]>([
    { x: W * 0.75 - 56, w: 112, color: PALETTE[0] },
  ]);
  const oppFloorsRef = useRef(0);
  const aiMoverRef = useRef({
    x: 196,
    w: 112,
    dir: 1,
    speed: 145,
    color: '#A855F7',
    alive: true,
    dropOffset: 6,
    floors: 0,
  });
  const camElevationRef = useRef(0);
  const aiCamElevationRef = useRef(0);
  const particlesRef = useRef(new ParticleSystem());
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const floorsRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isLobbyRef.current) {
      const top = stackRef.current[stackRef.current.length - 1];
      reportLobbyLive(
        {
          x: Math.round(moverRef.current.x),
          y: Math.round(top.w),
          x2: Math.round(top.x),
          bx: Math.round(moverRef.current.w),
          s: floorsRef.current,
          p: 0,
          t: scoreRef.current,
        },
        true
      );
    }
    const won = floorsRef.current >= levelSpecRef.current.targetFloors;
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
      gameId: 'stacktower',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
    });
    setRewardSummary(summary);
  }, [recordGameSession, reportLobbyLive]);

  const dropBlock = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const stack = stackRef.current;
    const top = stack[stack.length - 1];
    const mov = moverRef.current;
    const spec = levelSpecRef.current;

    const overlapLeft = Math.max(top.x, mov.x);
    const overlapRight = Math.min(top.x + top.w, mov.x + mov.w);
    const overlapW = overlapRight - overlapLeft;

    const groundTopY = GROUND_BASE_Y + camElevationRef.current * BLOCK_H;
    const activeDrawY = groundTopY - (stack.length + 1) * BLOCK_H;

    if (overlapW <= 2) {
      particlesRef.current.burst(mov.x + mov.w / 2, activeDrawY + BLOCK_H / 2, mov.color, 18, 160, 240);
      finishGame();
      return;
    }

    const diff = diffRef.current;
    const perfectTol = Math.max(2.2, spec.perfectTol * (diff.level === 'easy' ? 1.15 : diff.level === 'terrible' ? 0.85 : 1));
    const perfect = Math.abs(mov.x - top.x) <= perfectTol;
    const finalX = perfect ? top.x : overlapLeft;
    const finalW = perfect ? top.w : overlapW;

    stack.push({ x: finalX, w: finalW, color: mov.color });
    floorsRef.current += 1;
    const pts = Math.round((perfect ? 35 : 15) * spec.scoreMult);
    scoreRef.current += pts;
    setFloors(floorsRef.current);
    setScore(scoreRef.current);

    particlesRef.current.burst(finalX + finalW / 2, activeDrawY, mov.color, perfect ? 18 : 9, 130, 120);
    if (perfect) {
      particlesRef.current.popup(finalX + finalW / 2, activeDrawY - 12, `PERFECT! +${pts}`, '#FDE047');
      haptics.score();
      sound.playMatch();
      if (floorsRef.current % 5 === 0) sound.playCrowdCheer('goal');
    } else {
      particlesRef.current.popup(finalX + finalW / 2, activeDrawY - 12, `+${pts}`, '#FFFFFF');
      haptics.tap();
      sound.playTap();
    }

    const nextColor = PALETTE[(stack.length) % PALETTE.length];
    const nextSpeed = Math.min(
      spec.maxSpeed,
      (spec.baseSpeed + floorsRef.current * spec.speedPerFloor) * diff.speedScale
    );
    const minX = isDualRef.current ? 6 : 8;
    const maxX = isDualRef.current ? W / 2 - finalW - 6 : W - finalW - 8;
    moverRef.current = {
      x: Math.random() < 0.5 ? minX : Math.max(minX, maxX),
      w: finalW,
      dir: Math.random() < 0.5 ? 1 : -1,
      speed: nextSpeed,
      color: nextColor,
    };

    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: Math.round(moverRef.current.x),
          y: Math.round(finalW),
          x2: Math.round(finalX),
          bx: Math.round(finalW),
          s: floorsRef.current,
          p: 1,
          t: scoreRef.current,
        },
        true
      );
    }
  }, [finishGame, reportLobbyLive]);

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

    const nowSec = performance.now() * 0.001;
    const camElev = camElevationRef.current;
    const altitude = Math.min(1, camElev / 24);

    // Multi-stage Atmospheric Sky Gradient: Sunlit Day -> Deep Sky -> Dusk -> Starry Stratosphere
    let topCol: string;
    let midCol: string;
    let lowCol: string;
    if (altitude < 0.42) {
      const t = altitude / 0.42;
      topCol = lerpHex('#0284C7', '#0369A1', t);
      midCol = lerpHex('#38BDF8', '#0EA5E9', t);
      lowCol = lerpHex('#E0F2FE', '#7DD3FC', t);
    } else if (altitude < 0.76) {
      const t = (altitude - 0.42) / 0.34;
      topCol = lerpHex('#0369A1', '#1E1B4B', t);
      midCol = lerpHex('#0EA5E9', '#312E81', t);
      lowCol = lerpHex('#7DD3FC', '#0284C7', t);
    } else {
      const t = (altitude - 0.76) / 0.24;
      topCol = lerpHex('#1E1B4B', '#050816', t);
      midCol = lerpHex('#312E81', '#0F172A', t);
      lowCol = lerpHex('#0284C7', '#1E293B', t);
    }

    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    skyGrad.addColorStop(0, topCol);
    skyGrad.addColorStop(0.55, midCol);
    skyGrad.addColorStop(1, lowCol);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Warm Sun (fades gently as you climb into high atmosphere)
    const sunAlpha = Math.max(0, 1 - altitude * 1.45);
    if (sunAlpha > 0.02) {
      const sunX = W * 0.78;
      const sunY = 58 + camElev * 5.5;
      if (sunY < H + 70) {
        const sunHalo = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 58);
        sunHalo.addColorStop(0, `rgba(254, 249, 195, ${0.88 * sunAlpha})`);
        sunHalo.addColorStop(0.35, `rgba(253, 224, 71, ${0.34 * sunAlpha})`);
        sunHalo.addColorStop(1, 'rgba(253, 224, 71, 0)');
        ctx.fillStyle = sunHalo;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 58, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Twinkling Stars & Moon appearing smoothly as you climb into high altitude
    const starAlpha = Math.max(0, Math.min(1, (altitude - 0.52) / 0.35));
    if (starAlpha > 0.02) {
      for (const st of STAR_DEFS) {
        const twinkle = 0.55 + 0.45 * Math.sin(nowSec * 3.1 + st.phase);
        ctx.fillStyle = `rgba(248, 250, 252, ${(starAlpha * twinkle).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle glowing crescent moon
      ctx.save();
      ctx.globalAlpha = starAlpha * 0.9;
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(54, 52, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = topCol;
      ctx.beginPath();
      ctx.arc(60, 48, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Animated Parallax Drifting Fluffy Clouds across the sky
    const cloudVisibility = Math.max(0.18, 1 - Math.max(0, altitude - 0.72) * 2.2);
    for (const c of CLOUD_DEFS) {
      const cx = ((c.x + nowSec * c.speed) % (W + 120)) - 60;
      // Clouds drift downward as tower climbs, wrapping gently across sky bands
      const rawY = c.y + camElev * BLOCK_H * c.depth;
      const cy = ((rawY % (H + 90)) + (H + 90)) % (H + 90) - 45;
      const s = c.scale;

      ctx.save();
      ctx.globalAlpha = cloudVisibility * (0.76 - altitude * 0.16);
      ctx.fillStyle = altitude > 0.55 ? '#CBD5E1' : '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, 16 * s, 0, Math.PI * 2);
      ctx.arc(cx - 15 * s, cy + 4 * s, 12 * s, 0, Math.PI * 2);
      ctx.arc(cx + 16 * s, cy + 3 * s, 13 * s, 0, Math.PI * 2);
      ctx.arc(cx + 4 * s, cy - 8 * s, 12 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = altitude > 0.55 ? 'rgba(148, 163, 184, 0.32)' : 'rgba(186, 230, 253, 0.45)';
      ctx.beginPath();
      ctx.roundRect(cx - 26 * s, cy + 5 * s, 54 * s, 8 * s, 4 * s);
      ctx.fill();
      ctx.restore();
    }

    // Helper to draw solid ground, distant hills & foundation pedestal when near ground level
    const drawGroundBand = (startX: number, bandW: number, elevBlocks: number, baseBlockX: number, baseBlockW: number) => {
      const groundTopY = GROUND_BASE_Y + elevBlocks * BLOCK_H;
      if (groundTopY > H + 36) return;

      ctx.save();
      ctx.beginPath();
      ctx.rect(startX, 0, bandW, H);
      ctx.clip();

      // Distant rolling horizon hills behind ground line
      const hillY = groundTopY - 12 + elevBlocks * BLOCK_H * 0.25;
      if (hillY < H + 20) {
        ctx.fillStyle = '#0D9488';
        ctx.beginPath();
        ctx.moveTo(startX, groundTopY + 12);
        ctx.quadraticCurveTo(startX + bandW * 0.24, hillY - 18, startX + bandW * 0.52, groundTopY + 4);
        ctx.quadraticCurveTo(startX + bandW * 0.78, hillY - 22, startX + bandW, groundTopY + 6);
        ctx.lineTo(startX + bandW, groundTopY + 18);
        ctx.lineTo(startX, groundTopY + 18);
        ctx.closePath();
        ctx.fill();
      }

      // Stylized trees flanking the tower base
      for (const tx of [startX + 20, startX + bandW - 22]) {
        ctx.fillStyle = '#78350F';
        ctx.fillRect(tx - 2.5, groundTopY - 16, 5, 16);
        ctx.fillStyle = '#15803D';
        ctx.beginPath();
        ctx.arc(tx, groundTopY - 21, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.arc(tx - 2, groundTopY - 23, 6.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soil & Lush Grass Turf
      ctx.fillStyle = '#451A03';
      ctx.fillRect(startX, groundTopY + 8, bandW, H - groundTopY + 40);
      ctx.fillStyle = '#15803D';
      ctx.fillRect(startX, groundTopY, bandW, 11);
      ctx.fillStyle = '#22C55E';
      ctx.fillRect(startX, groundTopY, bandW, 4);

      // Concrete foundation pad right under block 0
      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.roundRect(baseBlockX - 8, groundTopY - 3, baseBlockW + 16, 10, 3);
      ctx.fill();
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(baseBlockX - 6, groundTopY - 3, baseBlockW + 12, 2.5);
      ctx.restore();
    };

    const drawBlock = (x: number, y: number, w: number, color: string, isActive = false) => {
      if (y > H + 10 || y + BLOCK_H < -10) return;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(x, y, w, BLOCK_H - 2, 4);
      ctx.fill();
      // Top bevel highlight
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(x + 2, y + 2, Math.max(0, w - 4), 4);
      // Subtle skyscraper window accents for large blocks
      if (w >= 44) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        for (let wx = x + 8; wx < x + w - 10; wx += 14) {
          ctx.fillRect(wx, y + 9, 6, 6);
        }
      }
      if (isActive) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(x, y, w, BLOCK_H - 2, 4);
        ctx.stroke();
      }
    };

    const spec = levelSpecRef.current;
    const stack = stackRef.current;
    const defaultW = isDualRef.current ? spec.dualWidth : spec.baseWidth;
    const baseBlock = stack[0] ?? { x: (W - defaultW) / 2, w: defaultW };

    if (isDualRef.current) {
      const isLobby = isLobbyRef.current;
      const rightStack = isLobby ? oppStackRef.current : aiStackRef.current;
      const rightBase = rightStack[0] ?? { x: W * 0.75 - spec.dualWidth / 2, w: spec.dualWidth };
      drawGroundBand(0, W / 2, camElev, baseBlock.x, baseBlock.w);
      drawGroundBand(W / 2, W / 2, aiCamElevationRef.current, rightBase.x, rightBase.w);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.setLineDash([5, 5]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(W / 2, 16);
      ctx.lineTo(W / 2, H - 16);
      ctx.stroke();
      ctx.setLineDash([]);

      const amRed = isLobby && lobbyRoleRef.current === 'guest';
      const youColor = isLobby ? (amRed ? '#FB7185' : '#38BDF8') : '#FFFFFF';
      const rivalColor = isLobby ? (amRed ? '#38BDF8' : '#FB7185') : '#F3E8FF';

      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = youColor;
      ctx.fillText('YOU', W * 0.25, 22);
      ctx.fillStyle = rivalColor;
      ctx.fillText(
        isLobby ? oppNameRef.current.slice(0, 9).toUpperCase() : 'AI RIVAL',
        W * 0.75,
        22
      );

      const rGroundTopY = GROUND_BASE_Y + aiCamElevationRef.current * BLOCK_H;
      for (let i = 0; i < rightStack.length; i++) {
        const b = rightStack[i];
        const y = rGroundTopY - (i + 1) * BLOCK_H;
        drawBlock(b.x, y, b.w, b.color);
      }

      if (isLobby) {
        const ol = oppLiveRef.current;
        if (ol && ol.p !== 0) {
          const rw = ol.bx || rightStack[rightStack.length - 1]?.w || spec.dualWidth;
          const rx = Math.max(W / 2 + 4, Math.min(W - rw - 4, (ol.x ?? 6) + W / 2));
          const ry = rGroundTopY - (rightStack.length + 1) * BLOCK_H;
          drawBlock(rx, ry, rw, PALETTE[rightStack.length % PALETTE.length], true);
        }
      } else {
        const am = aiMoverRef.current;
        if (am.alive) {
          const amY = rGroundTopY - (rightStack.length + 1) * BLOCK_H;
          drawBlock(am.x, amY, am.w, am.color, true);
        }
      }
    } else {
      drawGroundBand(0, W, camElev, baseBlock.x, baseBlock.w);
    }

    // High-level wind streaks & indicator (Levels 5-10)
    if (spec.windAmp > 0 && (stateRef.current === 'PLAYING' || stateRef.current === 'PAUSED')) {
      const windVal = Math.sin(nowSec * 2.6);
      const streakDir = windVal >= 0 ? 1 : -1;
      ctx.save();
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.28)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 6; i++) {
        const wy = 44 + i * 54;
        const wx = ((nowSec * (65 + spec.windAmp) * streakDir + i * 71) % (W + 80) + (W + 80)) % (W + 80) - 40;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(wx + streakDir * 24, wy);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 46, 8, 92, 20, 8);
      ctx.fill();
      ctx.fillStyle = '#BAE6FD';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`WIND ${streakDir > 0 ? '>>>' : '<<<'}`, W / 2, 18.5);
      ctx.restore();
    }

    // Player Tower rising from ground into sky
    const groundTopY = GROUND_BASE_Y + camElev * BLOCK_H;
    for (let i = 0; i < stack.length; i++) {
      const b = stack[i];
      const y = groundTopY - (i + 1) * BLOCK_H;
      drawBlock(b.x, y, b.w, b.color);
    }

    // Active Moving Block
    if (stateRef.current === 'PLAYING' || stateRef.current === 'PAUSED') {
      const mov = moverRef.current;
      const movY = groundTopY - (stack.length + 1) * BLOCK_H;
      drawBlock(mov.x, movY, mov.w, mov.color, true);
    }

    particlesRef.current.draw(ctx);
  }, []);

  const startGame = useCallback(() => {
    const effectiveLevel = tournamentMatch?.level ?? selectedLevel;
    const spec = getStackLevelSpec(effectiveLevel);
    levelSpecRef.current = spec;

    const startSpeed = spec.baseSpeed * diffRef.current.speedScale;
    const baseW = isDualRef.current ? spec.dualWidth : spec.baseWidth;
    const startX = isDualRef.current ? W * 0.25 - baseW / 2 : (W - baseW) / 2;
    stackRef.current = [{ x: startX, w: baseW, color: PALETTE[0] }];
    moverRef.current = { x: isDualRef.current ? 6 : 16, w: baseW, dir: 1, speed: startSpeed, color: PALETTE[1] };

    const aiStartX = W * 0.75 - baseW / 2;
    const smart = diffRef.current.aiSmartness;
    aiStackRef.current = [{ x: aiStartX, w: baseW, color: '#9333EA' }];
    oppStackRef.current = [{ x: aiStartX, w: baseW, color: PALETTE[0] }];
    oppFloorsRef.current = 0;
    aiMoverRef.current = {
      x: W / 2 + 8,
      w: baseW,
      dir: 1,
      speed: startSpeed * 0.94,
      color: '#C084FC',
      alive: true,
      dropOffset: (1 - smart) * 18 * (Math.random() < 0.5 ? 1 : -1),
      floors: 0,
    };

    camElevationRef.current = 0;
    aiCamElevationRef.current = 0;
    particlesRef.current.clear();
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    floorsRef.current = 0;
    setScore(0);
    setAiScore(0);
    setFloors(0);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    if (lobbyMatch) {
      reportLobbyLive(
        { x: 6, y: baseW, x2: startX, bx: baseW, s: 0, p: 1, t: 0 },
        true
      );
    }
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive, selectedLevel, tournamentMatch?.level]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  // Gentle cloud/sky motion while on Title screen too
  useEffect(() => {
    if (gameState !== 'TITLE_MENU') {
      draw();
      return;
    }
    let animId = 0;
    const idleLoop = () => {
      draw();
      animId = requestAnimationFrame(idleLoop);
    };
    animId = requestAnimationFrame(idleLoop);
    return () => cancelAnimationFrame(animId);
  }, [draw, gameState]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      // Smooth vertical ascent camera from ground into sky
      const targetCam = Math.max(0, stackRef.current.length - 5);
      camElevationRef.current += (targetCam - camElevationRef.current) * Math.min(1, dt * 5.2);
      const rightStackLen = isLobbyRef.current
        ? oppStackRef.current.length
        : aiStackRef.current.length;
      const aiTargetCam = Math.max(0, rightStackLen - 5);
      aiCamElevationRef.current += (aiTargetCam - aiCamElevationRef.current) * Math.min(1, dt * 5.2);

      const spec = levelSpecRef.current;
      const mov = moverRef.current;
      const leftBound = 6;
      const rightBound = isDualRef.current ? W / 2 - mov.w - 6 : W - mov.w - 6;
      const windGust = spec.windAmp > 0 ? spec.windAmp * Math.sin(now * 0.0026) : 0;
      mov.x += (mov.dir * mov.speed + windGust) * dt;
      if (mov.x <= leftBound) {
        mov.x = leftBound;
        mov.dir = 1;
      } else if (mov.x >= rightBound) {
        mov.x = rightBound;
        mov.dir = -1;
      }

      if (isLobbyRef.current) {
        const top = stackRef.current[stackRef.current.length - 1];
        reportLobbyLive({
          x: Math.round(mov.x),
          y: Math.round(top.w),
          x2: Math.round(top.x),
          bx: Math.round(mov.w),
          s: floorsRef.current,
          p: 1,
          t: scoreRef.current,
        });
        const ol = oppLiveRef.current;
        if (ol && (ol.s ?? 0) > oppFloorsRef.current) {
          const targetCount = ol.s ?? oppFloorsRef.current;
          while (oppFloorsRef.current < targetCount) {
            oppFloorsRef.current += 1;
            const prev = oppStackRef.current[oppStackRef.current.length - 1];
            const blockW = Math.max(6, Math.min(120, ol.y || prev.w));
            const blockX =
              ol.x2 !== undefined
                ? Math.max(W / 2 + 4, Math.min(W - blockW - 4, ol.x2 + W / 2))
                : prev.x;
            oppStackRef.current.push({
              x: blockX,
              w: blockW,
              color: PALETTE[oppStackRef.current.length % PALETTE.length],
            });
          }
        }
      }

      // Same-screen AI Tower Runner (Tournament Mode only)
      if (isTourneyRef.current && !isLobbyRef.current) {
        const am = aiMoverRef.current;
        if (am.alive) {
          const prevX = am.x;
          am.x += am.dir * am.speed * dt;
          const aLeft = W / 2 + 6;
          const aRight = W - am.w - 6;
          if (am.x <= aLeft) {
            am.x = aLeft;
            am.dir = 1;
          } else if (am.x >= aRight) {
            am.x = aRight;
            am.dir = -1;
          }

          const aStack = aiStackRef.current;
          const aTop = aStack[aStack.length - 1];
          const targetX = aTop.x + am.dropOffset;
          const crossedTarget =
            (prevX <= targetX && am.x >= targetX) || (prevX >= targetX && am.x <= targetX);

          if (crossedTarget) {
            const overlapLeft = Math.max(aTop.x, am.x);
            const overlapRight = Math.min(aTop.x + aTop.w, am.x + am.w);
            const overlapW = overlapRight - overlapLeft;
            const aGroundTopY = GROUND_BASE_Y + aiCamElevationRef.current * BLOCK_H;
            const aDrawY = aGroundTopY - (aStack.length + 1) * BLOCK_H;

            if (overlapW <= 2) {
              am.alive = false;
              particlesRef.current.burst(am.x + am.w / 2, aDrawY + BLOCK_H / 2, '#C084FC', 14, 130, 180);
              particlesRef.current.popup(W * 0.75, 160, 'AI TOPPLED!', '#F3E8FF');
            } else {
              const perfect = Math.abs(am.x - aTop.x) <= spec.perfectTol;
              const finalX = perfect ? aTop.x : overlapLeft;
              const finalW = perfect ? aTop.w : overlapW;
              aStack.push({ x: finalX, w: finalW, color: am.color });
              am.floors += 1;
              const pts = Math.round((perfect ? 35 : 15) * spec.scoreMult);
              aiScoreRef.current += pts;
              setAiScore(aiScoreRef.current);

              particlesRef.current.popup(finalX + finalW / 2, aDrawY - 12, `AI +${pts}`, '#E9D5FF');

              const smart = diffRef.current.aiSmartness;
              const maxErr = (1 - smart) * 20 + 2;
              am.w = finalW;
              am.x = Math.random() < 0.5 ? aLeft : Math.max(aLeft, W - finalW - 6);
              am.dir = am.x <= aLeft + 2 ? 1 : -1;
              am.speed = Math.min(
                spec.maxSpeed,
                (spec.baseSpeed + am.floors * spec.speedPerFloor) * 0.96 * diffRef.current.speedScale
              );
              am.color = PALETTE[(aStack.length + 3) % PALETTE.length];
              am.dropOffset = (Math.random() * 2 - 1) * maxErr;
            }
          }
        }
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, gameState, reportLobbyLive]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current === 'PLAYING' && (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowDown')) {
        e.preventDefault();
        dropBlock();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dropBlock, togglePause]);

  const activeSpec = getStackLevelSpec(tournamentMatch?.level ?? selectedLevel);

  return (
    <GameLayout
      gameId="stacktower"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : floors >= levelSpecRef.current.targetFloors}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      setupContent={
        tournamentMatch || lobbyMatch ? undefined : (
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Select Level (1–10)
              </p>
              <span className="text-[11px] font-mono font-bold text-amber-500">
                {activeSpec.level <= 3 ? 'Simple' : activeSpec.level <= 6 ? 'Steady' : activeSpec.level <= 8 ? 'Tricky + Wind' : 'Master + Gust'} · Goal {activeSpec.targetFloors}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((lvl) => {
                const active = selectedLevel === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => {
                      sound.playTap();
                      setSelectedLevel(lvl);
                      const nextSpec = getStackLevelSpec(lvl);
                      levelSpecRef.current = nextSpec;
                      stackRef.current = [{ x: (W - nextSpec.baseWidth) / 2, w: nextSpec.baseWidth, color: PALETTE[0] }];
                    }}
                    className={`min-h-[38px] rounded-xl border font-mono text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-sm'
                        : 'bg-slate-50 dark:bg-[#080D1B] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-500/40'
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>
          </div>
        )
      }
      extraHud={
        <div className="flex items-center gap-3.5">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Level</p>
            <p className="font-mono text-base font-bold tabular-nums text-amber-400">
              {levelSpecRef.current.level}/{MAX_LEVEL}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Goal</p>
            <p className="font-mono text-base font-bold tabular-nums">
              {floors}/{levelSpecRef.current.targetFloors}
            </p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              dropBlock();
            }}
            className="block w-[306px] h-[360px] sm:w-[340px] sm:h-[400px] rounded-xl touch-none cursor-pointer"
          />
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            dropBlock();
          }}
          className="w-full max-w-[340px] min-h-[54px] rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-display font-extrabold text-base flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 cursor-pointer touch-none select-none"
        >
          <Layers className="w-5 h-5" />
          Drop Block
        </button>
      </div>
    </GameLayout>
  );
}
