import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart, Shield, Zap } from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { GameId, SessionRewardSummary } from '../../../types';
import { getDifficultyConfig } from '../../../utils/difficulty';
import { haptics } from '../../../utils/haptics';
import { HoldButton } from '../../../utils/multiTouch';
import { ParticleSystem } from '../../../utils/particles';
import { sound } from '../../../utils/sound';
import { createSeededRng } from '../../../utils/seededRng';
import { GameLayout, PlayState } from '../GameLayout';

type SubMode =
  | 'lanes'
  | 'skyrails'
  | 'slalom'
  | 'stepping'
  | 'thermal'
  | 'wave'
  | 'gravflip'
  | 'orbitdrift';

interface RunnerTheme {
  mode: SubMode;
  bg: string;
  track: string;
  accent: string;
  hazard: string;
  hint: string;
}

const RUNNER_THEMES: Record<string, RunnerTheme> = {
  hypertrack: {
    mode: 'lanes',
    bg: '#060A18',
    track: '#0F172A',
    accent: '#3B82F6',
    hazard: '#EF4444',
    hint: '3-Lane Mag Speedway',
  },
  railgrinder: {
    mode: 'skyrails',
    bg: '#071124',
    track: '#172554',
    accent: '#38BDF8',
    hazard: '#F43F5E',
    hint: 'Switch Rails, Jump Gaps & Snatch Rings',
  },
  neonsurfer: {
    mode: 'slalom',
    bg: '#061326',
    track: '#083344',
    accent: '#14B8A6',
    hazard: '#FB7185',
    hint: 'Carve Buoy Gates & Dodge Sea Mines',
  },
  lavaleap: {
    mode: 'stepping',
    bg: '#1A0B08',
    track: '#451A03',
    accent: '#F97316',
    hazard: '#EF4444',
    hint: 'Crumbling Basalt & Magma Fireballs',
  },
  windwalker: {
    mode: 'thermal',
    bg: '#09152B',
    track: '#1E3A8A',
    accent: '#60A5FA',
    hazard: '#F43F5E',
    hint: 'Ride Updrafts, Fight Down Wind & Dodge Storm Clouds',
  },
  gravityflip: {
    mode: 'gravflip',
    bg: '#0F081F',
    track: '#2E1065',
    accent: '#A855F7',
    hazard: '#F43F5E',
    hint: 'Surface-Only Gravity Flip (Touch Deck First!)',
  },
  pulseglider: {
    mode: 'wave',
    bg: '#061420',
    track: '#0E293D',
    accent: '#06B6D4',
    hazard: '#EF4444',
    hint: 'Hold to Climb 45°, Release to Dive 45°',
  },
  rocketdrift: {
    mode: 'orbitdrift',
    bg: '#050817',
    track: '#0B132B',
    accent: '#2563EB',
    hazard: '#F97316',
    hint: 'Tap to Switch Inner ↔ Outer Orbit',
  },
};

const W = 340;
const H = 400;

export function DashRunnerEngine({ gameId }: { gameId: GameId }) {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const theme = RUNNER_THEMES[gameId] ?? RUNNER_THEMES.hypertrack;
  const mode = theme.mode;
  const isSameLobby = Boolean(lobbyMatch && mode !== 'orbitdrift' && mode !== 'lanes');
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isSameLobbyRef = useRef(isSameLobby);
  isSameLobbyRef.current = isSameLobby;
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const rngRef = useRef<() => number>(Math.random);
  const stepScrollRef = useRef(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [hearts, setHearts] = useState(3);
  const [statusBadge, setStatusBadge] = useState<string | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;

  const scoreRef = useRef(0);
  const heartsRef = useRef(3);
  const elapsedRef = useRef(0);
  const sessionRecordedRef = useRef(false);
  const particlesRef = useRef(new ParticleSystem());
  const keysRef = useRef({ left: false, right: false, hold: false });
  const dragXRef = useRef<number | null>(null);

  // Mode refs
  const laneRef = useRef(1);
  const laneXRef = useRef(W / 2);
  const laneTiltRef = useRef(0);
  const laneItemsRef = useRef<{ lane: number; y: number; kind: 'hazard' | 'coin' | 'shield' }[]>([]);
  const laneCdRef = useRef(0.6);

  // Skyrails
  const railIdxRef = useRef(1);
  const railYRef = useRef(200);
  const railJumpRef = useRef(0);
  const railComboRef = useRef(1);
  const railObsRef = useRef<{ rail: number; x: number; w?: number; kind: 'spike' | 'coin' | 'gap' | 'ring' | 'boost'; scored?: boolean }[]>([]);

  // Slalom
  const surfXRef = useRef(W / 2);
  const surfVxRef = useRef(0);
  const slalomGatesRef = useRef<{ y: number; cx: number; w: number; vx: number; scored: boolean; boost?: boolean }[]>([]);
  const slalomMinesRef = useRef<{ x: number; y: number; r: number; kind: 'mine' | 'reef' | 'orb' | 'shield'; phase?: number }[]>([]);
  const surfComboRef = useRef(1);
  const wakeTrailRef = useRef<{ x: number; y: number; age: number }[]>([]);

  // Stepping Stones (lavaleap)
  const stepHeroRef = useRef({ x: W / 2, y: H - 105, vx: 0, vy: 0, grounded: true });
  const stepPlatsRef = useRef<{ x: number; y: number; w: number; vx: number; hasCoin?: boolean; crumble?: boolean; spring?: boolean; decayTimer?: number; triggered?: boolean }[]>([]);
  const lavaPlumesRef = useRef<{ x: number; y: number; vy: number; warn: number }[]>([]);
  const lavaPlumeCdRef = useRef(2.4);

  // Thermal / Wave / Gravflip
  const pYRef = useRef(H / 2);
  const pVyRef = useRef(0);
  const gravSignRef = useRef(1);
  const gravGroundedRef = useRef(true);
  const waveTrailRef = useRef<{ x: number; y: number }[]>([]);
  const sideObsRef = useRef<{ x: number; y: number; w: number; h: number; baseY?: number; phase?: number; kind: 'spike' | 'ring' | 'wind' | 'downwind' | 'storm' | 'saw' | 'platform' | 'shield'; scored?: boolean; ceiling?: boolean }[]>([]);
  const spawnCdRef = useRef(0.8);

  // OrbitDrift
  const orbitAngleRef = useRef(0);
  const orbitRingRef = useRef<0 | 1>(1); // 0=inner 72px, 1=outer 118px
  const orbitRRef = useRef(118);
  const orbitComboRef = useRef(1);
  const orbitTrailRef = useRef<{ x: number; y: number; age: number }[]>([]);
  const orbitObjsRef = useRef<{ ang: number; ring: 0 | 1; kind: 'mine' | 'star' | 'warp' | 'shield'; speed?: number }[]>([]);

  const shieldRef = useRef(0);
  const invulnRef = useRef(0);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isSameLobbyRef.current) {
      reportLobbyLive({ x: 0, y: 0, s: 0, p: 0, t: scoreRef.current }, true);
    }
    const won = isSameLobbyRef.current
      ? scoreRef.current >= oppScoreRef.current
      : scoreRef.current >= 280;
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
      durationSeconds: elapsedRef.current,
    });
    setRewardSummary(summary);
  }, [gameId, recordGameSession, reportLobbyLive]);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:${gameId}:${lobbyMatch.matchRound}`)
      : Math.random;
    stepScrollRef.current = 0;
    scoreRef.current = 0;
    heartsRef.current =
      mode === 'lanes' || mode === 'slalom' || mode === 'orbitdrift' || mode === 'skyrails'
        ? 3
        : mode === 'stepping'
          ? 2
          : 1;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    particlesRef.current.clear();

    laneRef.current = 1;
    laneXRef.current = W / 2;
    laneTiltRef.current = 0;
    laneItemsRef.current = [];
    laneCdRef.current = 0.55;

    railIdxRef.current = 1;
    railYRef.current = 200;
    railJumpRef.current = 0;
    railComboRef.current = 1;
    railObsRef.current = [];

    surfXRef.current = W / 2;
    surfVxRef.current = 0;
    slalomGatesRef.current = [{ y: -40, cx: W / 2, w: 80, vx: 0, scored: false, boost: false }];
    slalomMinesRef.current = [];
    surfComboRef.current = 1;
    wakeTrailRef.current = [];

    stepHeroRef.current = { x: W / 2, y: H - 105, vx: 0, vy: 0, grounded: true };
    stepPlatsRef.current = [
      { x: W / 2 - 42, y: H - 90, w: 84, vx: 0 },
      { x: 56, y: H - 165, w: 68, vx: 65, hasCoin: true },
      { x: 190, y: H - 240, w: 64, vx: -75, hasCoin: true, crumble: true, decayTimer: 0.78 },
      { x: 96, y: H - 315, w: 62, vx: 82, spring: true },
    ];
    lavaPlumesRef.current = [];
    lavaPlumeCdRef.current = 2.6;

    pYRef.current = mode === 'gravflip' ? H - 68 : H / 2;
    pVyRef.current = 0;
    gravSignRef.current = 1;
    gravGroundedRef.current = true;
    waveTrailRef.current = [];
    sideObsRef.current = [];
    spawnCdRef.current = 0.75;

    orbitAngleRef.current = 0;
    orbitRingRef.current = 1;
    orbitRRef.current = 118;
    orbitComboRef.current = 1;
    orbitTrailRef.current = [];
    orbitObjsRef.current = [
      { ang: 1.4, ring: 1, kind: 'star' },
      { ang: 2.6, ring: 0, kind: 'warp' },
      { ang: 3.7, ring: 1, kind: 'mine' },
      { ang: 4.8, ring: 0, kind: 'star' },
      { ang: 5.7, ring: 0, kind: 'mine' },
    ];

    shieldRef.current = 0;
    invulnRef.current = 0.7;

    setScore(0);
    setHearts(heartsRef.current);
    setStatusBadge(
      mode === 'gravflip'
        ? 'SURFACE READY'
        : mode === 'orbitdrift'
          ? 'ORBIT 1x'
          : mode === 'slalom'
            ? 'CARVE 1x'
            : null
    );
    setRewardSummary(null);
    if (isSameLobbyRef.current) {
      reportLobbyLive({ x: 74, y: mode === 'gravflip' ? H - 68 : H / 2, s: 1, p: 0, t: 0 }, true);
    }
    sound.playTap();
    haptics.tap();
    setGameState('PLAYING');
  }, [gameId, lobbyMatch, mode, reportLobbyLive]);

  const handleControlAction = useCallback(
    (act: 'left' | 'right' | 'up' | 'down' | 'primary') => {
      if (stateRef.current !== 'PLAYING') return;
      if (mode === 'lanes') {
        if (act === 'left' && laneRef.current > 0) {
          laneRef.current -= 1;
          sound.playMove();
          haptics.move();
        } else if (act === 'right' && laneRef.current < 2) {
          laneRef.current += 1;
          sound.playMove();
          haptics.move();
        }
      } else if (mode === 'skyrails') {
        if (act === 'up' && railIdxRef.current > 0) {
          railIdxRef.current -= 1;
          sound.playMove();
          haptics.move();
        } else if (act === 'down' && railIdxRef.current < 2) {
          railIdxRef.current += 1;
          sound.playMove();
          haptics.move();
        } else if (act === 'primary' && railJumpRef.current <= 0) {
          railJumpRef.current = 0.46;
          sound.playJump();
          haptics.tap();
        }
      } else if (mode === 'stepping') {
        const h = stepHeroRef.current;
        if (act === 'primary' || act === 'up') {
          if (h.grounded) {
            h.vy = -425;
            h.grounded = false;
            sound.playJump();
            haptics.move();
          }
        }
      } else if (mode === 'gravflip') {
        // Strict rule: ONLY flip gravity after touching a floor, ceiling, or mid-air platform surface
        if (!gravGroundedRef.current) return;
        gravGroundedRef.current = false;
        gravSignRef.current *= -1;
        pVyRef.current = gravSignRef.current * 185;
        sound.playJump();
        haptics.move();
        particlesRef.current.burst(72, pYRef.current, theme.accent, 8, 80);
      } else if (mode === 'orbitdrift') {
        orbitRingRef.current = orbitRingRef.current === 0 ? 1 : 0;
        sound.playMove();
        haptics.move();
      }
    },
    [mode, theme.accent]
  );

  const takeDamage = useCallback(() => {
    if (invulnRef.current > 0) return;
    if (shieldRef.current > 0) {
      shieldRef.current = 0;
      invulnRef.current = 0.9;
      sound.playBreak();
      haptics.impact();
      return;
    }
    heartsRef.current -= 1;
    setHearts(heartsRef.current);
    invulnRef.current = 1.1;
    sound.playError();
    haptics.error();
    if (heartsRef.current <= 0) finishGame();
  }, [finishGame]);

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
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, theme.bg);
    bgGrad.addColorStop(1, theme.track);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle ambient parallax particles behind all runner modes
    ctx.fillStyle = `${theme.accent}33`;
    for (let i = 0; i < 16; i++) {
      const px = (i * 47 + 13) % W;
      const py = ((i * 61 + elapsedRef.current * (18 + (i % 4) * 10)) % (H + 20)) - 10;
      ctx.fillRect(px, py, 2, 2);
    }

    if (mode === 'lanes') {
      const roadW = 240;
      const roadX = (W - roadW) / 2;
      // Glowing side speed shoulders
      ctx.fillStyle = `${theme.accent}22`;
      ctx.fillRect(roadX - 10, 0, 10, H);
      ctx.fillRect(roadX + roadW, 0, 10, H);
      ctx.fillStyle = theme.track;
      ctx.fillRect(roadX, 0, roadW, H);
      ctx.strokeStyle = `${theme.accent}88`;
      ctx.lineWidth = 2;
      ctx.strokeRect(roadX, -2, roadW, H + 4);

      ctx.strokeStyle = `${theme.accent}66`;
      ctx.lineWidth = 3;
      ctx.setLineDash([22, 18]);
      ctx.lineDashOffset = -elapsedRef.current * 240;
      for (const lx of [roadX + roadW / 3, roadX + (roadW * 2) / 3]) {
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, H);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      for (const it of laneItemsRef.current) {
        const ix = roadX + roadW / 6 + it.lane * (roadW / 3);
        ctx.fillStyle = it.kind === 'hazard' ? theme.hazard : it.kind === 'coin' ? '#FACC15' : '#22D3EE';
        ctx.beginPath();
        if (it.kind === 'hazard') {
          ctx.roundRect(ix - 18, it.y - 20, 36, 40, 8);
          ctx.fill();
          ctx.strokeStyle = '#FCA5A5';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else {
          ctx.arc(ix, it.y, 11, 0, Math.PI * 2);
          ctx.fill();
          if (it.kind === 'shield') {
            ctx.fillStyle = '#061224';
            ctx.font = 'bold 10px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('S', ix, it.y + 0.5);
          }
        }
      }

      const blink = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.translate(laneXRef.current, H - 56);
        ctx.rotate(laneTiltRef.current);
        if (shieldRef.current > 0) {
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(0, 0, 27, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.roundRect(-16, -22, 32, 44, 9);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    } else if (mode === 'skyrails') {
      // Multi-layer Cyber-Monorail Skyline + Bridge Pylons + Lit Windows
      for (let i = 0; i < 9; i++) {
        const bx = ((i * 58 - elapsedRef.current * 28) % (W + 70)) + W + 70;
        const wrapX = (bx % (W + 70)) - 35;
        const bh = 74 + (i % 4) * 36;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
        ctx.fillRect(wrapX, H - bh, 38, bh);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.30)' : 'rgba(168, 85, 247, 0.25)';
        for (let wy = H - bh + 8; wy < H - 14; wy += 14) {
          ctx.fillRect(wrapX + 7, wy, 7, 5);
          ctx.fillRect(wrapX + 22, wy, 7, 5);
        }
      }
      // Vertical steel overpass support struts
      ctx.fillStyle = 'rgba(30, 58, 138, 0.35)';
      for (let i = 0; i < 4; i++) {
        const px = W + 40 - ((i * 110 + elapsedRef.current * 95) % (W + 80));
        ctx.fillRect(px, 90, 8, H - 90);
      }
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const sx = W + 60 - ((i * 68 + elapsedRef.current * 210) % (W + 80));
        const sy = 40 + i * 60;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 38, sy);
        ctx.stroke();
      }

      const railYs = [110, 200, 290];
      for (let rIdx = 0; rIdx < 3; rIdx++) {
        const ry = railYs[rIdx];
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(0, ry + 14);
        ctx.lineTo(W, ry + 14);
        ctx.stroke();

        ctx.strokeStyle = rIdx === railIdxRef.current ? '#7DD3FC' : '#38BDF8';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(0, ry + 14);
        ctx.lineTo(W, ry + 14);
        ctx.stroke();

        // Carve out visible broken rail gaps
        for (const o of railObsRef.current) {
          if (o.kind === 'gap' && o.rail === rIdx) {
            const gw = o.w ?? 66;
            ctx.fillStyle = theme.bg;
            ctx.fillRect(o.x - gw / 2, ry + 6, gw, 16);
            ctx.fillStyle = '#F43F5E';
            ctx.fillRect(o.x - gw / 2 - 3, ry + 10, 4, 8);
            ctx.fillRect(o.x + gw / 2 - 1, ry + 10, 4, 8);
          }
        }
      }

      for (const o of railObsRef.current) {
        if (o.kind === 'gap') continue;
        const ry = railYs[o.rail];
        if (o.kind === 'ring') {
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.ellipse(o.x, ry - 26, 8, 17, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(o.x, ry - 26, 8, 17, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (o.kind === 'boost') {
          ctx.fillStyle = '#10B981';
          ctx.beginPath();
          ctx.roundRect(o.x - 14, ry + 7, 28, 8, 3);
          ctx.fill();
          ctx.strokeStyle = '#A7F3D0';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(o.x - 6, ry + 13);
          ctx.lineTo(o.x + 2, ry + 11);
          ctx.lineTo(o.x - 6, ry + 9);
          ctx.moveTo(o.x + 1, ry + 13);
          ctx.lineTo(o.x + 9, ry + 11);
          ctx.lineTo(o.x + 1, ry + 9);
          ctx.stroke();
        } else if (o.kind === 'spike') {
          // Electrified Hovering Rail Drone
          const hover = Math.sin(elapsedRef.current * 10 + o.x * 0.1) * 2.5;
          ctx.save();
          ctx.translate(o.x, ry - 2 + hover);
          ctx.rotate(elapsedRef.current * 6);
          ctx.fillStyle = '#F43F5E';
          ctx.strokeStyle = '#FDE047';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
            ctx.lineTo(Math.cos(a + Math.PI / 4) * 6, Math.sin(a + Math.PI / 4) * 6);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(o.x, ry - 2, 8.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF9C3';
          ctx.beginPath();
          ctx.arc(o.x - 2, ry - 4, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Cyber-Hoverboard Skater Sprite with 360 Jump Flip & Board Sparks
      const jumpFrac = railJumpRef.current > 0 ? railJumpRef.current / 0.46 : 0;
      const jumpOff = jumpFrac > 0 ? Math.sin(jumpFrac * Math.PI) * 40 : 0;
      const blink = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.translate(74, railYRef.current - 2 - jumpOff);
        if (jumpFrac > 0) ctx.rotate((1 - jumpFrac) * Math.PI * 2);
        if (shieldRef.current > 0) {
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 20, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Hoverboard deck
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.roundRect(-14, 7, 28, 5, 2.5);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Skater body + visor helmet + cape
        ctx.strokeStyle = '#F43F5E';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-4, -4);
        ctx.lineTo(-16, -2 + Math.sin(elapsedRef.current * 16) * 2.5);
        ctx.stroke();
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.roundRect(-5, -6, 10, 13, 3);
        ctx.fill();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(1, -10, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22D3EE';
        ctx.fillRect(1, -12, 5, 3);
        ctx.restore();
      }
    } else if (mode === 'slalom') {
      // Rich Synthwave Sunset + Horizon Islands + Perspective Ocean Grid + Carved Wake
      const skyG = ctx.createLinearGradient(0, 0, 0, 108);
      skyG.addColorStop(0, '#0F172A');
      skyG.addColorStop(0.5, '#3B0764');
      skyG.addColorStop(1, '#BE185D');
      ctx.fillStyle = skyG;
      ctx.fillRect(0, 0, W, 94);

      // Synthwave segmented sun + reflection
      const sunG = ctx.createLinearGradient(0, 18, 0, 92);
      sunG.addColorStop(0, '#FEF08A');
      sunG.addColorStop(0.55, '#FB923C');
      sunG.addColorStop(1, '#F43F5E');
      ctx.fillStyle = sunG;
      ctx.beginPath();
      ctx.arc(W / 2, 70, 36, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#3B0764';
      for (let sy = 54; sy < 92; sy += 6.5) {
        ctx.fillRect(W / 2 - 38, sy, 76, 2.1);
      }

      // Coastal silhouettes
      ctx.fillStyle = '#090D1F';
      ctx.beginPath();
      ctx.moveTo(0, 94);
      ctx.lineTo(44, 64);
      ctx.lineTo(106, 94);
      ctx.lineTo(182, 54);
      ctx.lineTo(256, 94);
      ctx.lineTo(304, 65);
      ctx.lineTo(W, 94);
      ctx.closePath();
      ctx.fill();

      // Perspective ocean gradient & glowing horizon shoreline
      const seaG = ctx.createLinearGradient(0, 94, 0, H);
      seaG.addColorStop(0, '#0B1330');
      seaG.addColorStop(0.5, '#07223B');
      seaG.addColorStop(1, '#042F2E');
      ctx.fillStyle = seaG;
      ctx.fillRect(0, 94, W, H - 94);

      // Shimmer reflection column under sun
      const shimmerG = ctx.createLinearGradient(0, 94, 0, 220);
      shimmerG.addColorStop(0, 'rgba(251, 146, 60, 0.28)');
      shimmerG.addColorStop(1, 'rgba(45, 212, 191, 0)');
      ctx.fillStyle = shimmerG;
      ctx.fillRect(W / 2 - 42, 94, 84, 126);

      // Perspective synthwave water rays
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.16)';
      ctx.lineWidth = 1;
      for (let rx = -4; rx <= 4; rx++) {
        ctx.beginPath();
        ctx.moveTo(W / 2 + rx * 14, 94);
        ctx.lineTo(W / 2 + rx * 62, H);
        ctx.stroke();
      }

      ctx.strokeStyle = '#2DD4BF';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, 94);
      ctx.lineTo(W, 94);
      ctx.stroke();

      // Scrolling water swells & whitecap shimmer
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.25)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 7; i++) {
        const wy = 98 + ((i * 52 + elapsedRef.current * 195) % (H - 80));
        ctx.beginPath();
        ctx.moveTo(0, wy);
        ctx.quadraticCurveTo(W / 2, wy + 13, W, wy);
        ctx.stroke();
      }

      // Dual neon hydro-wake ribbon & spray behind surfboard
      if (wakeTrailRef.current.length > 1) {
        for (const wk of wakeTrailRef.current) {
          const alpha = Math.max(0, 1 - wk.age * 2.0);
          ctx.fillStyle = `rgba(103, 232, 249, ${alpha * 0.72})`;
          ctx.beginPath();
          ctx.arc(wk.x - wk.age * 26, wk.y, 2.8, 0, Math.PI * 2);
          ctx.arc(wk.x + wk.age * 26, wk.y, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Hazards & Collectibles (Mines, Reefs, Wave Orbs, Hydro Shields)
      for (const m of slalomMinesRef.current) {
        if (m.y < 94) continue;
        if (m.kind === 'mine') {
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.rotate(elapsedRef.current * 2.2 + (m.phase ?? 0));
          ctx.strokeStyle = '#FCA5A5';
          ctx.lineWidth = 2;
          for (let sp = 0; sp < 8; sp++) {
            const a = (sp * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * (m.r - 2), Math.sin(a) * (m.r - 2));
            ctx.lineTo(Math.cos(a) * (m.r + 5), Math.sin(a) * (m.r + 5));
            ctx.stroke();
          }
          ctx.fillStyle = '#E11D48';
          ctx.beginPath();
          ctx.arc(0, 0, m.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(-2, -2, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (m.kind === 'reef') {
          // Basalt reef with animated foam ring
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(m.x, m.y + 4, m.r + 5, m.r * 0.65 + 2, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#1E293B';
          ctx.beginPath();
          ctx.moveTo(m.x, m.y - m.r - 2);
          ctx.lineTo(m.x + m.r + 2, m.y + m.r - 1);
          ctx.lineTo(m.x - m.r - 2, m.y + m.r - 1);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#64748B';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        } else if (m.kind === 'orb') {
          const pulse = 1 + Math.sin(elapsedRef.current * 7 + (m.phase ?? 0)) * 0.14;
          ctx.save();
          ctx.translate(m.x, m.y);
          ctx.scale(pulse, pulse);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.moveTo(0, -8);
          ctx.lineTo(7, 0);
          ctx.lineTo(0, 8);
          ctx.lineTo(-7, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#FEF9C3';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.26)';
          ctx.beginPath();
          ctx.arc(m.x, m.y, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#E0F2FE';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('S', m.x, m.y + 3.5);
        }
      }

      // Slalom Buoy Gates (Standard + Gold Turbo Gates)
      for (const g of slalomGatesRef.current) {
        if (g.y < 92) continue;
        const leftX = g.cx - g.w / 2;
        const rightX = g.cx + g.w / 2;
        const gateColor = g.scored ? '#10B981' : g.boost ? '#FACC15' : '#FB7185';
        ctx.strokeStyle = g.scored
          ? 'rgba(16,185,129,0.5)'
          : g.boost
            ? 'rgba(250,204,21,0.85)'
            : 'rgba(56,189,248,0.65)';
        ctx.lineWidth = g.boost ? 2.6 : 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(leftX, g.y);
        ctx.lineTo(rightX, g.y);
        ctx.stroke();
        ctx.setLineDash([]);

        if (!g.scored) {
          ctx.fillStyle = g.boost ? 'rgba(250, 204, 21, 0.14)' : 'rgba(45, 212, 191, 0.1)';
          ctx.fillRect(leftX + 8, g.y - 7, g.w - 16, 14);
          ctx.fillStyle = g.boost ? '#FEF08A' : '#67E8F9';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText(g.boost ? 'TURBO >>' : '▼', g.cx, g.y + 3);
        }

        // Left & right floating buoy pylons + pennant flags
        for (const bx of [leftX, rightX]) {
          ctx.fillStyle = gateColor;
          ctx.beginPath();
          ctx.arc(bx, g.y, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = gateColor;
          ctx.fillRect(bx - 1, g.y - 16, 2, 10);
          ctx.beginPath();
          ctx.moveTo(bx + 1, g.y - 16);
          ctx.lineTo(bx + 9, g.y - 12);
          ctx.lineTo(bx + 1, g.y - 8);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Articulated Cyber-Surfer on Neon Hydro-Board
      const blink = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
      if (!blink) {
        const lean = Math.max(-0.42, Math.min(0.42, surfVxRef.current * 0.0016));
        ctx.save();
        ctx.translate(surfXRef.current, H - 58);
        ctx.rotate(lean);
        if (shieldRef.current > 0) {
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, 27, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Hydro-jet exhaust flame
        ctx.fillStyle = surfComboRef.current >= 3 ? '#FACC15' : '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(-4, 18);
        ctx.lineTo(4, 18);
        ctx.lineTo(0, 26 + Math.sin(elapsedRef.current * 30) * 4);
        ctx.closePath();
        ctx.fill();

        // Neon surfboard hull
        const boardG = ctx.createLinearGradient(-12, -22, 12, 22);
        boardG.addColorStop(0, '#22D3EE');
        boardG.addColorStop(1, '#0D9488');
        ctx.fillStyle = boardG;
        ctx.beginPath();
        ctx.moveTo(0, -24);
        ctx.quadraticCurveTo(13, -6, 9, 20);
        ctx.lineTo(-9, 20);
        ctx.quadraticCurveTo(-13, -6, 0, -24);
        ctx.fill();
        ctx.strokeStyle = '#F0FDFA';
        ctx.lineWidth = 1.8;
        ctx.stroke();

        // Surfer torso & neon visor leaning into the carve
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.roundRect(-6, -4, 12, 13, 4);
        ctx.fill();
        ctx.fillStyle = '#F43F5E';
        ctx.beginPath();
        ctx.arc(lean * 8, -9, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#67E8F9';
        ctx.fillRect(lean * 8 - 3.5, -11, 7, 2.6);
        ctx.restore();
      }
    } else if (mode === 'stepping') {
      // Cracked volcanic basalt cavern walls & glowing magma cracks
      ctx.fillStyle = 'rgba(41, 15, 10, 0.86)';
      ctx.fillRect(0, 0, 28, H);
      ctx.fillRect(W - 28, 0, 28, H);
      ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 6; i++) {
        const y = ((i * 75 + stepScrollRef.current * 0.45) % (H + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(6, y); ctx.lineTo(22, y + 14); ctx.lineTo(12, y + 26);
        ctx.moveTo(W - 6, y + 10); ctx.lineTo(W - 22, y + 22); ctx.lineTo(W - 14, y + 36);
        ctx.stroke();
      }
      // Rising embers
      ctx.fillStyle = 'rgba(251, 146, 60, 0.48)';
      for (let i = 0; i < 14; i++) {
        const ex = 30 + ((i * 31 + 17) % (W - 60));
        const ey = H - ((elapsedRef.current * 55 + i * 37) % H);
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      // Dual-layer surging lava glow at bottom
      const lavaGrad = ctx.createLinearGradient(0, H - 38, 0, H);
      lavaGrad.addColorStop(0, '#FACC15');
      lavaGrad.addColorStop(0.22, '#F97316');
      lavaGrad.addColorStop(1, '#B91C1C');
      ctx.fillStyle = lavaGrad;
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 20) {
        const wy = H - 30 + Math.sin(x * 0.06 + elapsedRef.current * 5) * 3.5;
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      // Erupting lava fireballs & warning plumes
      for (const lp of lavaPlumesRef.current) {
        if (lp.warn > 0) {
          ctx.fillStyle = Math.sin(elapsedRef.current * 24) > 0 ? '#FDE047' : '#F97316';
          ctx.beginPath();
          ctx.arc(lp.x, H - 28, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('!', lp.x, H - 24);
        } else {
          ctx.fillStyle = '#F97316';
          ctx.beginPath();
          ctx.arc(lp.x, lp.y, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(lp.x, lp.y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      for (const pl of stepPlatsRef.current) {
        const shakeX = pl.triggered ? Math.sin(elapsedRef.current * 55) * 2.5 : 0;
        ctx.fillStyle = pl.spring ? '#0E7490' : pl.crumble ? '#9A3412' : '#78350F';
        ctx.beginPath();
        ctx.roundRect(pl.x + shakeX, pl.y, pl.w, 14, 5);
        ctx.fill();
        ctx.strokeStyle = pl.spring ? '#22D3EE' : pl.crumble ? '#FACC15' : '#FB923C';
        ctx.lineWidth = 2;
        ctx.stroke();
        if (pl.spring) {
          ctx.fillStyle = '#22D3EE';
          ctx.fillRect(pl.x + pl.w / 2 - 11, pl.y - 5, 22, 5);
        } else if (pl.crumble) {
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(pl.x + shakeX + pl.w * 0.3, pl.y + 2);
          ctx.lineTo(pl.x + shakeX + pl.w * 0.48, pl.y + 8);
          ctx.lineTo(pl.x + shakeX + pl.w * 0.62, pl.y + 13);
          ctx.stroke();
        }
        if (pl.hasCoin) {
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(pl.x + pl.w / 2, pl.y - 16, 7, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }

      // Articulated Magma-Jumper Hero
      const h = stepHeroRef.current;
      const blinkH = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
      if (!blinkH) {
        ctx.save();
        ctx.translate(h.x, h.y);
        if (!h.grounded && h.vy < 0) {
          ctx.fillStyle = '#FB923C';
          ctx.beginPath();
          ctx.moveTo(-6, 10);
          ctx.lineTo(0, 20 + Math.sin(elapsedRef.current * 30) * 3);
          ctx.lineTo(6, 10);
          ctx.closePath();
          ctx.fill();
        }
        ctx.fillStyle = '#0284C7';
        ctx.beginPath();
        ctx.roundRect(-8, -8, 16, 18, 5);
        ctx.fill();
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        // Helmet & visor
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(0, -10, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22D3EE';
        ctx.fillRect(-4, -12, 8, 3.5);
        ctx.restore();
      }
    } else if (mode === 'thermal') {
      // Wind Walker: Golden-Dawn Alpine Skyscape
      const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, '#0C1E42');
      skyGrad.addColorStop(0.45, '#1D4ED8');
      skyGrad.addColorStop(0.82, '#38BDF8');
      skyGrad.addColorStop(1, '#FDE68A');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Sun halo & disc
      const sunGrad = ctx.createRadialGradient(W - 62, 74, 8, W - 62, 74, 88);
      sunGrad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      sunGrad.addColorStop(0.35, 'rgba(253, 224, 71, 0.35)');
      sunGrad.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(W - 62, 74, 88, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF9C3';
      ctx.beginPath();
      ctx.arc(W - 62, 74, 18, 0, Math.PI * 2);
      ctx.fill();

      // Parallax distant misty mountain ridges & sky spires
      const t = elapsedRef.current;
      ctx.fillStyle = 'rgba(30, 58, 138, 0.48)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 40; x += 40) {
        const mx = x + ((t * 24) % 80);
        const peak = H - 86 - Math.abs(Math.sin(mx * 0.018)) * 58;
        ctx.lineTo(x, peak);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      // Closer emerald-teal canyon ridges
      ctx.fillStyle = 'rgba(15, 118, 110, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      for (let x = 0; x <= W + 35; x += 35) {
        const mx = x + ((t * 48) % 70);
        const peak = H - 48 - Math.abs(Math.cos(mx * 0.025)) * 34;
        ctx.lineTo(x, peak);
      }
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();

      // Soft sunlit cumulus clouds drifting across sky
      for (let i = 0; i < 5; i++) {
        const cx = W + 50 - (((t * (28 + (i % 2) * 14) + i * 94) % (W + 120)));
        const cy = 54 + (i % 3) * 76;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.arc(cx + 16, cy - 6, 22, 0, Math.PI * 2);
        ctx.arc(cx + 34, cy, 16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Drifting breeze streaks & petals
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < 9; i++) {
        const sx = W - ((t * (145 + (i % 3) * 35) + i * 52) % (W + 70));
        const sy = 36 + i * 38 + Math.sin(t * 2 + i) * 6;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.quadraticCurveTo(sx + 18, sy - 4, sx + 36, sy);
        ctx.stroke();
      }

      // Thermal wind updraft columns & radiant sky rings
      for (const o of sideObsRef.current) {
        if (o.kind === 'wind') {
          const wg = ctx.createLinearGradient(o.x, 0, o.x + o.w, 0);
          wg.addColorStop(0, 'rgba(110, 231, 183, 0)');
          wg.addColorStop(0.5, 'rgba(167, 243, 208, 0.28)');
          wg.addColorStop(1, 'rgba(110, 231, 183, 0)');
          ctx.fillStyle = wg;
          ctx.fillRect(o.x, o.y, o.w, o.h);

          // Animated vertical swirling wind ribbons
          ctx.strokeStyle = 'rgba(110, 231, 183, 0.72)';
          ctx.lineWidth = 1.8;
          for (let r = 0; r < 2; r++) {
            ctx.beginPath();
            for (let yy = H; yy >= 0; yy -= 14) {
              const wx = o.x + o.w * (0.3 + r * 0.4) + Math.sin(yy * 0.045 + t * 8 + r * 2) * 5;
              if (yy === H) ctx.moveTo(wx, yy);
              else ctx.lineTo(wx, yy);
            }
            ctx.stroke();
          }

          // Rising air-current chevrons
          ctx.strokeStyle = 'rgba(236, 253, 245, 0.85)';
          ctx.lineWidth = 1.6;
          for (let k = 0; k < 5; k++) {
            const cy = H - (((t * 140 + k * 82) % (H + 20)));
            const cx = o.x + o.w / 2;
            ctx.beginPath();
            ctx.moveTo(cx - 8, cy + 5);
            ctx.lineTo(cx, cy - 3);
            ctx.lineTo(cx + 8, cy + 5);
            ctx.stroke();
          }
        } else if (o.kind === 'downwind') {
          const dwg = ctx.createLinearGradient(o.x, 0, o.x + o.w, 0);
          dwg.addColorStop(0, 'rgba(249, 115, 22, 0)');
          dwg.addColorStop(0.5, 'rgba(244, 63, 94, 0.30)');
          dwg.addColorStop(1, 'rgba(249, 115, 22, 0)');
          ctx.fillStyle = dwg;
          ctx.fillRect(o.x, o.y, o.w, o.h);

          // Descending turbulent downdraft ribbons
          ctx.strokeStyle = 'rgba(251, 146, 60, 0.8)';
          ctx.lineWidth = 1.8;
          for (let r = 0; r < 2; r++) {
            ctx.beginPath();
            for (let yy = 0; yy <= H; yy += 14) {
              const wx = o.x + o.w * (0.3 + r * 0.4) + Math.sin(yy * 0.05 - t * 9 + r * 2) * 5;
              if (yy === 0) ctx.moveTo(wx, yy);
              else ctx.lineTo(wx, yy);
            }
            ctx.stroke();
          }

          // Downward air-current chevrons
          ctx.strokeStyle = 'rgba(254, 215, 170, 0.92)';
          ctx.lineWidth = 1.8;
          for (let k = 0; k < 5; k++) {
            const cy = (t * 175 + k * 82) % (H + 20) - 10;
            const cx = o.x + o.w / 2;
            ctx.beginPath();
            ctx.moveTo(cx - 8, cy - 4);
            ctx.lineTo(cx, cy + 4);
            ctx.lineTo(cx + 8, cy - 4);
            ctx.stroke();
          }

          ctx.fillStyle = 'rgba(254, 202, 202, 0.9)';
          ctx.font = 'bold 8px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('DOWN', o.x + o.w / 2, 28);
        } else if (o.kind === 'storm') {
          const sx = o.x + o.w / 2;
          const sy = o.y + o.h / 2;
          ctx.save();
          ctx.fillStyle = '#334155';
          ctx.strokeStyle = '#F43F5E';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sx - 11, sy + 2, 11, 0, Math.PI * 2);
          ctx.arc(sx, sy - 4, 14, 0, Math.PI * 2);
          ctx.arc(sx + 11, sy + 2, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Glowing lightning bolt core inside storm cloud
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.moveTo(sx + 2, sy - 6);
          ctx.lineTo(sx - 5, sy + 1);
          ctx.lineTo(sx, sy + 1);
          ctx.lineTo(sx - 3, sy + 9);
          ctx.lineTo(sx + 6, sy - 1);
          ctx.lineTo(sx + 1, sy - 1);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (o.kind === 'ring') {
          ctx.save();
          ctx.globalAlpha = o.scored ? 0.3 : 1;
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.ellipse(o.x, o.y, 9, 22, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(o.x, o.y, 9, 22, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#FEF9C3';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(o.x - 1.5, o.y, 6, 17, 0, -Math.PI * 0.4, Math.PI * 0.4);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Soft top sky-storm & bottom mist cloud boundary veils
      const topVeil = ctx.createLinearGradient(0, 0, 0, 18);
      topVeil.addColorStop(0, 'rgba(15, 23, 42, 0.65)');
      topVeil.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = topVeil;
      ctx.fillRect(0, 0, W, 18);
      const botMist = ctx.createLinearGradient(0, H - 22, 0, H);
      botMist.addColorStop(0, 'rgba(255, 255, 255, 0)');
      botMist.addColorStop(1, 'rgba(255, 255, 255, 0.52)');
      ctx.fillStyle = botMist;
      ctx.fillRect(0, H - 22, W, 22);

      // Wind Walker Winged Sky-Glider + Flowing Scarf Ribbon
      const py = pYRef.current;
      const pitch = Math.max(-0.55, Math.min(0.55, Math.atan2(pVyRef.current, 240)));
      // Trailing scarlet scarf ribbon
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(64, py + 2);
      for (let s = 1; s <= 4; s++) {
        ctx.lineTo(64 - s * 8, py + 2 + Math.sin(t * 16 + s * 1.1) * 4 - pitch * s * 3);
      }
      ctx.stroke();

      ctx.save();
      ctx.translate(74, py);
      ctx.rotate(pitch);
      // Glider wing canopy
      const wingG = ctx.createLinearGradient(-16, -12, 16, 4);
      wingG.addColorStop(0, '#E0F2FE');
      wingG.addColorStop(1, '#38BDF8');
      ctx.fillStyle = wingG;
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(16, -2);
      ctx.quadraticCurveTo(-2, -16, -17, -6);
      ctx.lineTo(-9, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Lower wing fin
      ctx.fillStyle = '#0284C7';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-14, 9);
      ctx.lineTo(-8, 1);
      ctx.closePath();
      ctx.fill();
      // Sky-pilot torso & golden visor goggles
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-6, 0, 11, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(7, 2, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(7.5, 0.2, 3.2, 2.2);
      ctx.restore();
    } else if (mode === 'wave' || mode === 'gravflip') {
      // Equalizer Synthwave Skyline (wave) or Atmospheric Streaks (gravflip)
      if (mode === 'wave') {
        for (let i = 0; i < 12; i++) {
          const bx = W + 30 - ((i * 34 + elapsedRef.current * 45) % (W + 60));
          const barH = 38 + Math.abs(Math.sin(elapsedRef.current * 3 + i * 0.9)) * 54;
          ctx.fillStyle = 'rgba(6, 182, 212, 0.14)';
          ctx.fillRect(bx, H - barH, 18, barH);
        }
      }
      ctx.strokeStyle = `${theme.accent}28`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const sx = W - ((elapsedRef.current * (120 + (i % 3) * 40) + i * 55) % (W + 60));
        const sy = 56 + i * 38;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 32, sy);
        ctx.stroke();
      }
      if (mode === 'gravflip') {
        // Cyber-reactor segmented ceiling & floor energy conduits + hex backdrop
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.14)';
        ctx.lineWidth = 1.2;
        for (let hx = 0; hx < 7; hx++) {
          const rx = ((hx * 68 - (elapsedRef.current * 85) % 68) + 68) - 34;
          ctx.strokeRect(rx, 84, 34, H - 168);
        }
        ctx.fillStyle = theme.track;
        ctx.fillRect(0, 0, W, 54);
        ctx.fillRect(0, H - 54, W, 54);
        // Segmented metallic floor & ceiling ribs
        ctx.fillStyle = 'rgba(192, 132, 252, 0.22)';
        for (let rib = 0; rib < 10; rib++) {
          const rx = ((rib * 44 - (elapsedRef.current * 210) % 44) + 44) - 22;
          ctx.fillRect(rx, 42, 22, 8);
          ctx.fillRect(rx, H - 50, 22, 8);
        }
        ctx.strokeStyle = '#A855F7';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(0, 54);
        ctx.lineTo(W, 54);
        ctx.moveTo(0, H - 54);
        ctx.lineTo(W, H - 54);
        ctx.stroke();
      }
      for (const o of sideObsRef.current) {
        if (o.kind === 'wind' || o.kind === 'downwind') {
          const isDown = o.kind === 'downwind';
          ctx.fillStyle = isDown ? 'rgba(251, 113, 133, 0.22)' : 'rgba(52, 211, 153, 0.24)';
          ctx.fillRect(o.x, o.y, o.w, o.h);
          ctx.strokeStyle = isDown ? '#FB7185' : '#34D399';
          ctx.strokeRect(o.x, o.y, o.w, o.h);
        } else if (o.kind === 'ring') {
          ctx.save();
          ctx.globalAlpha = o.scored ? 0.24 : 1;
          ctx.translate(o.x, o.y);
          if (mode === 'gravflip') {
            ctx.rotate(elapsedRef.current * 2.5);
            ctx.fillStyle = 'rgba(34, 211, 238, 0.22)';
            ctx.beginPath();
            ctx.arc(0, 0, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#38BDF8';
            ctx.beginPath();
            ctx.moveTo(0, -10);
            ctx.lineTo(9, 0);
            ctx.lineTo(0, 10);
            ctx.lineTo(-9, 0);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#E0F2FE';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          } else {
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.ellipse(0, 0, 8, 20, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = '#FACC15';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(0, 0, 8, 20, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        } else if (o.kind === 'shield') {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.25)';
          ctx.beginPath();
          ctx.arc(o.x, o.y, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#E0F2FE';
          ctx.font = 'bold 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('S', o.x, o.y + 3.5);
        } else if (o.kind === 'platform') {
          const pg = ctx.createLinearGradient(o.x, o.y, o.x, o.y + o.h);
          pg.addColorStop(0, '#6D28D9');
          pg.addColorStop(1, '#312E81');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.roundRect(o.x, o.y, o.w, o.h, 4);
          ctx.fill();
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#67E8F9';
          ctx.fillRect(o.x + 8, o.y + 4, o.w - 16, 3);
        } else if (o.kind === 'saw') {
          const cx = o.x + o.w / 2;
          const cy = o.y + o.h / 2;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(elapsedRef.current * 9);
          ctx.fillStyle = '#FDA4AF';
          for (let tooth = 0; tooth < 8; tooth++) {
            const ta = (tooth * Math.PI) / 4;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ta - 0.16) * (o.w / 2 - 3), Math.sin(ta - 0.16) * (o.w / 2 - 3));
            ctx.lineTo(Math.cos(ta) * (o.w / 2 + 4), Math.sin(ta) * (o.w / 2 + 4));
            ctx.lineTo(Math.cos(ta + 0.16) * (o.w / 2 - 3), Math.sin(ta + 0.16) * (o.w / 2 - 3));
            ctx.fill();
          }
          ctx.fillStyle = '#E11D48';
          ctx.beginPath();
          ctx.arc(0, 0, o.w / 2 - 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(0, 0, 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (mode === 'wave') {
          // Beveled Neon Laser Barrier Pillar with inner plasma core
          const bg = ctx.createLinearGradient(o.x, 0, o.x + o.w, 0);
          bg.addColorStop(0, '#9F1239');
          bg.addColorStop(0.5, '#FB7185');
          bg.addColorStop(1, '#9F1239');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.roundRect(o.x, o.y, o.w, o.h, 5);
          ctx.fill();
          ctx.strokeStyle = '#FECDD3';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
          ctx.fillRect(o.x + o.w / 2 - 2, o.y + 4, 4, Math.max(0, o.h - 8));
        } else {
          // Glowing laser emitter hazard pylon on floor/ceiling
          const hg = ctx.createLinearGradient(o.x, 0, o.x + o.w, 0);
          hg.addColorStop(0, '#9F1239');
          hg.addColorStop(0.5, '#F43F5E');
          hg.addColorStop(1, '#9F1239');
          ctx.fillStyle = hg;
          ctx.beginPath();
          if (o.ceiling) {
            ctx.moveTo(o.x, o.y);
            ctx.lineTo(o.x + o.w, o.y);
            ctx.lineTo(o.x + o.w / 2, o.y + o.h);
          } else {
            ctx.moveTo(o.x, o.y + o.h);
            ctx.lineTo(o.x + o.w, o.y + o.h);
            ctx.lineTo(o.x + o.w / 2, o.y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#FECDD3';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
      }
      if (mode === 'wave' && waveTrailRef.current.length > 1) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.38)';
        ctx.lineWidth = 7;
        ctx.beginPath();
        waveTrailRef.current.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        waveTrailRef.current.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
      }
      if (mode === 'gravflip' && gravGroundedRef.current) {
        ctx.strokeStyle = '#22D3EE';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(74, pYRef.current, 18, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (mode === 'gravflip') {
        // Articulated cyber gravity-suit runner flipping upside-down cleanly
        ctx.save();
        ctx.translate(74, pYRef.current);
        ctx.scale(1, gravSignRef.current);
        if (shieldRef.current > 0) {
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 21, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Dorsal plasma jetpack flame
        ctx.fillStyle = gravGroundedRef.current ? '#A855F7' : '#22D3EE';
        ctx.beginPath();
        ctx.moveTo(-10, -2);
        ctx.lineTo(-22 - Math.sin(elapsedRef.current * 24) * 3, 1);
        ctx.lineTo(-10, 4);
        ctx.closePath();
        ctx.fill();
        // Striding legs
        const stride = gravGroundedRef.current ? Math.sin(elapsedRef.current * 20) * 5 : 4;
        ctx.strokeStyle = '#E9D5FF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-2, 5);
        ctx.lineTo(stride, 13);
        ctx.moveTo(2, 5);
        ctx.lineTo(-stride, 13);
        ctx.stroke();
        // Armor torso + helmet visor
        ctx.fillStyle = '#A855F7';
        ctx.beginPath();
        ctx.roundRect(-8, -7, 15, 13, 4);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#22D3EE';
        ctx.fillRect(1, -5, 6, 4);
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(74, pYRef.current);
        if (mode === 'wave') ctx.rotate(pVyRef.current < 0 ? -0.68 : 0.68);
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.moveTo(13, 0);
        ctx.lineTo(-11, -10);
        ctx.lineTo(-6, 0);
        ctx.lineTo(-11, 10);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // OrbitDrift: Rich Cosmic Vortex + Dual Orbital Rails + Exhaust Ribbon + Interceptor Ship
      const orbNeb = ctx.createRadialGradient(W / 2, H / 2, 12, W / 2, H / 2, 195);
      orbNeb.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
      orbNeb.addColorStop(0.45, 'rgba(99, 102, 241, 0.16)');
      orbNeb.addColorStop(1, 'rgba(5, 8, 23, 0)');
      ctx.fillStyle = orbNeb;
      ctx.fillRect(0, 0, W, H);

      // Ring tracks with pulsing active highlight
      ctx.strokeStyle = orbitRingRef.current === 0 ? 'rgba(56, 189, 248, 0.72)' : 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = orbitRingRef.current === 0 ? 3 : 1.8;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 72, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = orbitRingRef.current === 1 ? 'rgba(56, 189, 248, 0.72)' : 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = orbitRingRef.current === 1 ? 3 : 1.8;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 118, 0, Math.PI * 2);
      ctx.stroke();

      // Atmospheric cyber-planet core & orbital halo
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 31 + Math.sin(elapsedRef.current * 4) * 1.5, 0, Math.PI * 2);
      ctx.stroke();

      const planetG = ctx.createRadialGradient(W / 2 - 8, H / 2 - 8, 4, W / 2, H / 2, 28);
      planetG.addColorStop(0, '#93C5FD');
      planetG.addColorStop(0.55, '#2563EB');
      planetG.addColorStop(1, '#1E1B4B');
      ctx.fillStyle = planetG;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(191, 219, 254, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(W / 2, H / 2, 38, 10, -0.35, 0, Math.PI * 2);
      ctx.stroke();

      // Exhaust plasma ribbon
      for (const tr of orbitTrailRef.current) {
        const a = Math.max(0, 1 - tr.age * 2.6);
        ctx.fillStyle = `rgba(56, 189, 248, ${a * 0.55})`;
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, 4 * a, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const o of orbitObjsRef.current) {
        const rad = o.ring === 0 ? 72 : 118;
        const ox = W / 2 + Math.cos(o.ang) * rad;
        const oy = H / 2 + Math.sin(o.ang) * rad;
        if (o.kind === 'star') {
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(elapsedRef.current * 3);
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.moveTo(0, -10);
          ctx.lineTo(3, -3);
          ctx.lineTo(10, 0);
          ctx.lineTo(3, 3);
          ctx.lineTo(0, 10);
          ctx.lineTo(-3, 3);
          ctx.lineTo(-10, 0);
          ctx.lineTo(-3, -3);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        } else if (o.kind === 'warp') {
          // Rotating purple/cyan warp ring boost gate
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(o.ang + Math.PI / 2);
          ctx.strokeStyle = '#C084FC';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.ellipse(0, 0, 7, 14, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, 4, 9, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (o.kind === 'shield') {
          ctx.fillStyle = 'rgba(34, 211, 238, 0.28)';
          ctx.beginPath();
          ctx.arc(ox, oy, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#E0F2FE';
          ctx.font = 'bold 9px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('S', ox, oy + 3);
        } else {
          // Spiked plasma mine with danger aura
          ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
          ctx.beginPath();
          ctx.arc(ox, oy, 15, 0, Math.PI * 2);
          ctx.fill();
          ctx.save();
          ctx.translate(ox, oy);
          ctx.rotate(elapsedRef.current * 4);
          ctx.strokeStyle = '#FDA4AF';
          ctx.lineWidth = 1.8;
          for (let k = 0; k < 6; k++) {
            const ka = (k * Math.PI) / 3;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ka) * 8, Math.sin(ka) * 8);
            ctx.lineTo(Math.cos(ka) * 14, Math.sin(ka) * 14);
            ctx.stroke();
          }
          ctx.fillStyle = '#E11D48';
          ctx.beginPath();
          ctx.arc(0, 0, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(-2, -2, 2.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      const sx = W / 2 + Math.cos(orbitAngleRef.current) * orbitRRef.current;
      const sy = H / 2 + Math.sin(orbitAngleRef.current) * orbitRRef.current;
      const blink = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
      if (!blink) {
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(orbitAngleRef.current + Math.PI);
        if (shieldRef.current > 0) {
          ctx.strokeStyle = '#22D3EE';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(0, 0, 20, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Dual thruster flames
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.moveTo(-6, 10);
        ctx.lineTo(-2, 10);
        ctx.lineTo(-4, 18 + Math.sin(elapsedRef.current * 35) * 3);
        ctx.moveTo(2, 10);
        ctx.lineTo(6, 10);
        ctx.lineTo(4, 18 + Math.cos(elapsedRef.current * 35) * 3);
        ctx.fill();

        // Twin-wing interceptor fuselage
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.moveTo(0, -16);
        ctx.lineTo(13, 9);
        ctx.lineTo(4, 6);
        ctx.lineTo(0, 11);
        ctx.lineTo(-4, 6);
        ctx.lineTo(-13, 9);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.7;
        ctx.stroke();
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.ellipse(0, -4, 3, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Live Same-Screen Rival Ghost Silhouette (Host Blue vs Challenger Red)
    const oppLive = oppLiveRef.current;
    if (isSameLobbyRef.current && oppLive && oppLive.s !== 0) {
      const oppStroke = lobbyRoleRef.current === 'guest' ? '#38BDF8' : '#FB7185';
      const oppFill = lobbyRoleRef.current === 'guest' ? 'rgba(56, 189, 248, 0.72)' : 'rgba(251, 113, 133, 0.72)';
      const oppName = oppNameRef.current.slice(0, 6).toUpperCase();
      ctx.save();
      if (mode === 'skyrails') {
        const rx = 86;
        const ry = Math.max(18, Math.min(H - 18, oppLive.y));
        ctx.fillStyle = oppFill;
        ctx.strokeStyle = oppStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(rx - 12, ry - 12, 24, 24, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = oppStroke;
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(oppName, rx, ry - 16);
      } else if (mode === 'slalom') {
        const rx = Math.max(20, Math.min(W - 20, oppLive.x));
        const ry = H - 72;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate((oppLive.p ?? 0) * 0.0016);
        ctx.fillStyle = oppFill;
        ctx.strokeStyle = oppStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -21);
        ctx.quadraticCurveTo(11, -5, 8, 17);
        ctx.lineTo(-8, 17);
        ctx.quadraticCurveTo(-11, -5, 0, -21);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = oppStroke;
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(oppName, rx, ry - 25);
      } else if (mode === 'stepping') {
        const rx = Math.max(16, Math.min(W - 16, oppLive.x));
        const rawY = oppLive.y + stepScrollRef.current;
        const clampedY = Math.max(18, Math.min(H - 18, rawY));
        ctx.fillStyle = oppFill;
        ctx.strokeStyle = oppStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(rx, clampedY, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = oppStroke;
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(rawY < 16 ? `↑ ${oppName}` : rawY > H - 16 ? `↓ ${oppName}` : oppName, rx, clampedY - 15);
      } else if (mode === 'thermal') {
        const ry = Math.max(18, Math.min(H - 18, oppLive.y));
        const rPitch = Math.max(-0.55, Math.min(0.55, Math.atan2(oppLive.p ?? 0, 240)));
        ctx.save();
        ctx.translate(92, ry);
        ctx.rotate(rPitch);
        ctx.fillStyle = oppFill;
        ctx.strokeStyle = oppStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(14, -2);
        ctx.quadraticCurveTo(-2, -14, -15, -5);
        ctx.lineTo(-8, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = oppStroke;
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(oppName, 92, ry - 18);
      } else if (mode === 'wave' || mode === 'gravflip') {
        const ry = Math.max(18, Math.min(H - 18, oppLive.y));
        ctx.fillStyle = oppFill;
        ctx.strokeStyle = oppStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(98, ry);
        ctx.lineTo(74, ry - 10);
        ctx.lineTo(74, ry + 10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = oppStroke;
        ctx.font = 'bold 8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(oppName, 84, ry - 15);
      }
      ctx.restore();
    }

    particlesRef.current.draw(ctx);
  }, [mode, theme]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        keysRef.current.left = true;
        handleControlAction('left');
      }
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        keysRef.current.right = true;
        handleControlAction('right');
      }
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        keysRef.current.hold = true;
        handleControlAction('up');
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleControlAction('down');
      }
      if (e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        keysRef.current.hold = true;
        handleControlAction('primary');
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keysRef.current.hold = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleControlAction]);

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
        if (shieldRef.current > 0) shieldRef.current = Math.max(0, shieldRef.current - dt);
        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        setStatusBadge(shieldRef.current > 0 ? 'Shield' : null);

        if (mode === 'lanes') {
          const roadW = 240;
          const roadX = (W - roadW) / 2;
          const targetX = roadX + roadW / 6 + laneRef.current * (roadW / 3);
          const dx = targetX - laneXRef.current;
          laneXRef.current += dx * Math.min(1, dt * 16);
          laneTiltRef.current += (Math.max(-0.26, Math.min(0.26, dx * 0.008)) - laneTiltRef.current) * dt * 14;
          const spd = (225 + Math.min(160, elapsedRef.current * 4)) * cfg.speedScale;
          scoreRef.current += Math.round(dt * 12);
          setScore(scoreRef.current);

          laneCdRef.current -= dt;
          if (laneCdRef.current <= 0) {
            laneCdRef.current = Math.max(0.35, 0.72 / cfg.spawnScale);
            const r = Math.random();
            laneItemsRef.current.push({
              lane: Math.floor(Math.random() * 3),
              y: -30,
              kind: r < 0.34 ? 'coin' : r < 0.42 ? 'shield' : 'hazard',
            });
          }
          const next = [];
          for (const it of laneItemsRef.current) {
            it.y += spd * dt;
            if (it.y > H + 40) continue;
            const ix = roadX + roadW / 6 + it.lane * (roadW / 3);
            if (Math.abs(ix - laneXRef.current) < 28 && Math.abs(it.y - (H - 56)) < 32) {
              if (it.kind === 'coin') {
                scoreRef.current += 25;
                setScore(scoreRef.current);
                sound.playScore();
                haptics.score();
              } else if (it.kind === 'shield') {
                shieldRef.current = 6;
                sound.playPowerUp();
              } else takeDamage();
              continue;
            }
            next.push(it);
          }
          laneItemsRef.current = next;
        } else if (mode === 'skyrails') {
          const railYs = [110, 200, 290];
          railYRef.current += (railYs[railIdxRef.current] - railYRef.current) * Math.min(1, dt * 16);
          if (railJumpRef.current > 0) railJumpRef.current = Math.max(0, railJumpRef.current - dt);
          scoreRef.current += Math.round(dt * 15);
          setScore(scoreRef.current);

          // Continuous rail-grinding sparks
          if (railJumpRef.current <= 0 && Math.random() < 0.45) {
            particlesRef.current.burst(68, railYRef.current + 11, '#FACC15', 1, 55, 0);
          }

          spawnCdRef.current -= dt;
          if (spawnCdRef.current <= 0) {
            spawnCdRef.current = Math.max(0.36, (0.58 - Math.min(0.18, elapsedRef.current * 0.005)) / cfg.spawnScale);
            const rng = rngRef.current;
            const roll = rng();
            if (roll < 0.25) {
              railObsRef.current.push({
                rail: Math.floor(rng() * 3),
                x: W + 45,
                w: 62 + rng() * 24,
                kind: 'gap',
              });
            } else if (roll < 0.44) {
              railObsRef.current.push({
                rail: Math.floor(rng() * 3),
                x: W + 24,
                kind: 'ring',
              });
            } else if (roll < 0.54) {
              railObsRef.current.push({
                rail: Math.floor(rng() * 3),
                x: W + 24,
                kind: 'boost',
              });
            } else if (roll < 0.78) {
              railObsRef.current.push({
                rail: Math.floor(rng() * 3),
                x: W + 24,
                kind: 'spike',
              });
            } else {
              railObsRef.current.push({
                rail: Math.floor(rng() * 3),
                x: W + 24,
                kind: 'coin',
              });
            }
          }
          const spd = (225 + Math.min(110, elapsedRef.current * 2.8)) * cfg.speedScale;
          const next = [];
          for (const o of railObsRef.current) {
            o.x -= spd * dt;
            if (o.x < -65) continue;
            if (o.kind === 'gap') {
              const gw = o.w ?? 66;
              if (
                !o.scored &&
                o.rail === railIdxRef.current &&
                Math.abs(o.x - 74) < gw * 0.36 &&
                railJumpRef.current <= 0.08
              ) {
                o.scored = true;
                railComboRef.current = 1;
                particlesRef.current.popup(74, railYRef.current - 18, 'RAIL GAP!', '#F43F5E');
                takeDamage();
              }
            } else if (o.rail === railIdxRef.current && Math.abs(o.x - 74) < 19) {
              if (o.kind === 'ring' && !o.scored && railJumpRef.current > 0.08) {
                o.scored = true;
                const pts = 50 * railComboRef.current;
                scoreRef.current += pts;
                railComboRef.current = Math.min(4, railComboRef.current + 1);
                setScore(scoreRef.current);
                sound.playPowerUp();
                haptics.score();
                particlesRef.current.popup(74, railYRef.current - 36, `${railComboRef.current - 1}x TRICK +${pts}`, '#FDE047');
              } else if (o.kind === 'boost' && !o.scored && railJumpRef.current <= 0.12) {
                o.scored = true;
                shieldRef.current = Math.max(shieldRef.current, 4);
                scoreRef.current += 50;
                setScore(scoreRef.current);
                sound.playPowerUp();
                haptics.powerUp();
                particlesRef.current.burst(74, railYRef.current, '#10B981', 12, 95);
                particlesRef.current.popup(74, railYRef.current - 26, 'TURBO SHIELD!', '#34D399');
              } else if (o.kind === 'coin') {
                scoreRef.current += 30;
                setScore(scoreRef.current);
                sound.playScore();
                continue;
              } else if (o.kind === 'spike' && railJumpRef.current <= 0.08) {
                o.scored = true;
                railComboRef.current = 1;
                takeDamage();
                continue;
              }
            }
            next.push(o);
          }
          railObsRef.current = next;
        } else if (mode === 'slalom') {
          if (dragXRef.current !== null) {
            surfVxRef.current = (dragXRef.current - surfXRef.current) * 10.5;
          } else {
            const dir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
            surfVxRef.current += (dir * 305 - surfVxRef.current) * 10 * dt;
          }
          surfXRef.current = Math.max(20, Math.min(W - 20, surfXRef.current + surfVxRef.current * dt));
          wakeTrailRef.current.push({ x: surfXRef.current, y: H - 40, age: 0 });
          wakeTrailRef.current = wakeTrailRef.current
            .map((wk) => ({ ...wk, y: wk.y + 155 * dt, age: wk.age + dt }))
            .filter((wk) => wk.age < 0.48);

          const spd = (210 + Math.min(130, elapsedRef.current * 3.1)) * cfg.speedScale;
          spawnCdRef.current -= dt;
          if (spawnCdRef.current <= 0) {
            spawnCdRef.current = Math.max(0.5, (0.92 - Math.min(0.26, elapsedRef.current * 0.008)) / cfg.spawnScale);
            const rng = rngRef.current;
            const gateW = Math.max(54, 80 - Math.floor(elapsedRef.current * 0.6));
            const gateCx = 68 + rng() * (W - 136);
            const isBoostGate = rng() < 0.25;
            slalomGatesRef.current.push({
              y: 80,
              cx: gateCx,
              w: gateW,
              vx: elapsedRef.current > 7 ? (rng() < 0.5 ? 1 : -1) * (24 + rng() * 32) : 0,
              scored: false,
              boost: isBoostGate,
            });
            if (rng() < 0.72) {
              const hazardRoll = rng();
              slalomMinesRef.current.push({
                x: 26 + rng() * (W - 52),
                y: 66,
                r: hazardRoll < 0.14 ? 10 : hazardRoll < 0.58 ? 11 : 12,
                kind: hazardRoll < 0.08 ? 'shield' : hazardRoll < 0.28 ? 'orb' : hazardRoll < 0.64 ? 'mine' : 'reef',
                phase: rng() * 6.28,
              });
            }
          }

          const nextMines = [];
          for (const m of slalomMinesRef.current) {
            m.y += spd * dt;
            if (m.y > H + 30) continue;
            if (Math.hypot(m.x - surfXRef.current, m.y - (H - 58)) < m.r + 13) {
              if (m.kind === 'orb') {
                const pts = 30 * surfComboRef.current;
                scoreRef.current += pts;
                setScore(scoreRef.current);
                sound.playScore();
                haptics.score();
                particlesRef.current.burst(m.x, m.y, '#FACC15', 8, 80);
                particlesRef.current.popup(m.x, m.y - 12, `+${pts}`, '#FDE047');
              } else if (m.kind === 'shield') {
                shieldRef.current = 1;
                sound.playPowerUp();
                haptics.powerUp();
                particlesRef.current.popup(m.x, m.y - 12, 'SHIELD!', '#22D3EE');
              } else {
                surfComboRef.current = 1;
                setStatusBadge('CARVE 1x');
                takeDamage();
              }
              continue;
            }
            nextMines.push(m);
          }
          slalomMinesRef.current = nextMines;

          const next = [];
          for (const g of slalomGatesRef.current) {
            g.y += spd * dt;
            g.cx += g.vx * dt;
            if (g.cx < 58 || g.cx > W - 58) g.vx *= -1;
            if (g.y > H + 30) continue;
            if (!g.scored && g.y >= H - 66 && g.y <= H - 46) {
              if (Math.abs(surfXRef.current - g.cx) < g.w / 2 - 7) {
                g.scored = true;
                const basePts = g.boost ? 60 : 35;
                const pts = basePts * surfComboRef.current;
                scoreRef.current += pts;
                setScore(scoreRef.current);
                surfComboRef.current = Math.min(5, surfComboRef.current + 1);
                setStatusBadge(shieldRef.current > 0 ? `Shield · ${surfComboRef.current}x` : `CARVE ${surfComboRef.current}x`);
                sound.playScore();
                haptics.score();
                particlesRef.current.burst(surfXRef.current, H - 58, g.boost ? '#FACC15' : '#2DD4BF', 10, 95);
                particlesRef.current.popup(surfXRef.current, H - 84, `${g.boost ? 'TURBO ' : ''}${surfComboRef.current}x +${pts}`, g.boost ? '#FDE047' : '#2DD4BF');
              } else if (
                Math.abs(surfXRef.current - (g.cx - g.w / 2)) < 17 ||
                Math.abs(surfXRef.current - (g.cx + g.w / 2)) < 17
              ) {
                g.scored = true;
                surfComboRef.current = 1;
                setStatusBadge('CARVE 1x');
                takeDamage();
              } else {
                g.scored = true;
                surfComboRef.current = 1;
                setStatusBadge('CARVE 1x');
                particlesRef.current.popup(surfXRef.current, H - 84, 'MISSED!', '#FB7185');
              }
            }
            next.push(g);
          }
          slalomGatesRef.current = next;
        } else if (mode === 'stepping') {
          const h = stepHeroRef.current;
          const dir = (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
          h.vx = dragXRef.current !== null ? (dragXRef.current - h.x) * 8 : dir * 195;
          h.x = Math.max(16, Math.min(W - 16, h.x + h.vx * dt));
          h.vy += 900 * dt;
          h.y += h.vy * dt;
          h.grounded = false;

          // Update lava fireballs & plumes
          lavaPlumeCdRef.current -= dt;
          if (lavaPlumeCdRef.current <= 0) {
            lavaPlumeCdRef.current = Math.max(1.35, (2.6 - Math.min(1.0, elapsedRef.current * 0.03)) / cfg.spawnScale);
            const rng = rngRef.current;
            lavaPlumesRef.current.push({
              x: 46 + rng() * (W - 92),
              y: H - 24,
              vy: -310 - rng() * 80,
              warn: 0.78,
            });
          }
          const nextPlumes = [];
          for (const lp of lavaPlumesRef.current) {
            if (lp.warn > 0) {
              lp.warn -= dt;
            } else {
              lp.y += lp.vy * dt;
              lp.vy += 260 * dt;
              if (Math.hypot(lp.x - h.x, lp.y - h.y) < 20) {
                takeDamage();
                continue;
              }
            }
            if (lp.y < H + 30) nextPlumes.push(lp);
          }
          lavaPlumesRef.current = nextPlumes;

          const activePlats = [];
          for (const pl of stepPlatsRef.current) {
            pl.x += pl.vx * dt;
            if (pl.x < 10 || pl.x + pl.w > W - 10) pl.vx *= -1;
            if (pl.triggered && pl.decayTimer !== undefined) {
              pl.decayTimer -= dt;
              if (pl.decayTimer <= 0) {
                particlesRef.current.burst(pl.x + pl.w / 2, pl.y, '#F97316', 10, 110, 0);
                continue;
              }
            }
            if (h.vy > 0 && h.y + 12 >= pl.y && h.y + 12 <= pl.y + 18 && h.x > pl.x - 6 && h.x < pl.x + pl.w + 6) {
              h.y = pl.y - 12;
              if (pl.spring) {
                h.vy = -535;
                h.grounded = false;
                scoreRef.current += 35;
                setScore(scoreRef.current);
                sound.playPowerUp();
                haptics.powerUp();
                particlesRef.current.burst(h.x, pl.y, '#22D3EE', 10, 90, 0);
                particlesRef.current.popup(h.x, pl.y - 18, 'SPRING +35', '#22D3EE');
              } else {
                h.vy = 0;
                h.grounded = true;
              }
              if (pl.crumble && !pl.triggered) {
                pl.triggered = true;
              }
              if (pl.hasCoin) {
                pl.hasCoin = false;
                scoreRef.current += 45;
                setScore(scoreRef.current);
                sound.playScore();
              }
            }
            if (pl.y < H + 20) activePlats.push(pl);
          }
          stepPlatsRef.current = activePlats;

          if (h.y < H * 0.45) {
            const shift = H * 0.45 - h.y;
            stepScrollRef.current += shift;
            h.y += shift;
            scoreRef.current += Math.round(shift * 0.5);
            setScore(scoreRef.current);
            for (const pl of stepPlatsRef.current) pl.y += shift;
          }
          while (stepPlatsRef.current.length < 5) {
            const rng = rngRef.current;
            const topY = Math.min(...stepPlatsRef.current.map((p) => p.y));
            const width = Math.max(44, 68 - Math.floor(elapsedRef.current * 0.7));
            const speedMag = 58 + Math.min(70, elapsedRef.current * 1.8 + rng() * 50);
            const roll = rng();
            const isSpring = roll < 0.16;
            const isCrumble = !isSpring && roll < 0.54;
            stepPlatsRef.current.push({
              x: 34 + rng() * (W - width - 68),
              y: topY - 78,
              w: width,
              vx: (rng() > 0.5 ? 1 : -1) * speedMag,
              hasCoin: rng() < 0.65,
              crumble: isCrumble,
              spring: isSpring,
              decayTimer: isCrumble ? 0.75 : undefined,
            });
          }
          if (h.y > H - 24) finishGame();
        } else if (mode === 'thermal' || mode === 'wave' || mode === 'gravflip') {
          if (mode === 'wave') {
            pVyRef.current = keysRef.current.hold ? -225 : 225;
            pYRef.current += pVyRef.current * dt;
            waveTrailRef.current.push({ x: 74, y: pYRef.current });
            waveTrailRef.current.forEach((pt) => (pt.x -= 190 * dt));
            waveTrailRef.current = waveTrailRef.current.filter((pt) => pt.x > 0);
            if (pYRef.current < 16 || pYRef.current > H - 16) finishGame();
          } else if (mode === 'thermal') {
            const thermalProgress = Math.min(1, elapsedRef.current / 55 + scoreRef.current / 1800);
            let inUpWind = false;
            let inDownWind = false;
            for (const o of sideObsRef.current) {
              if (74 > o.x && 74 < o.x + o.w) {
                if (o.kind === 'wind') inUpWind = true;
                else if (o.kind === 'downwind') inDownWind = true;
              }
            }
            const baseGravity = 390 + thermalProgress * 115;
            let accel = keysRef.current.hold ? -495 : baseGravity;
            if (inUpWind) {
              accel = keysRef.current.hold ? -560 : -460;
            }
            if (inDownWind) {
              accel = keysRef.current.hold ? 95 : 590 + thermalProgress * 140;
            }
            const maxFall = 250 + thermalProgress * 65;
            pVyRef.current += accel * dt;
            pVyRef.current = Math.max(-255, Math.min(maxFall, pVyRef.current));
            pYRef.current += pVyRef.current * dt;
            if (pYRef.current < 14 || pYRef.current > H - 14) finishGame();
            setStatusBadge(
              inDownWind
                ? 'DOWN WIND ↓'
                : inUpWind
                  ? 'UPDRAFT ↑'
                  : thermalProgress > 0.3
                    ? `GALE LVL ${1 + Math.floor(thermalProgress * 4)}`
                    : null
            );
          } else {
            const prevY = pYRef.current;
            pVyRef.current += 1280 * gravSignRef.current * dt;
            pYRef.current += pVyRef.current * dt;
            gravGroundedRef.current = false;

            if (pYRef.current >= H - 68) {
              pYRef.current = H - 68;
              pVyRef.current = 0;
              if (gravSignRef.current > 0) gravGroundedRef.current = true;
            } else if (pYRef.current <= 68) {
              pYRef.current = 68;
              pVyRef.current = 0;
              if (gravSignRef.current < 0) gravGroundedRef.current = true;
            } else {
              // Check landing / hanging onto mid-corridor anti-grav platforms
              for (const o of sideObsRef.current) {
                if (o.kind !== 'platform') continue;
                if (74 + 10 >= o.x && 74 - 10 <= o.x + o.w) {
                  if (gravSignRef.current > 0 && prevY <= o.y - 10 && pYRef.current >= o.y - 11) {
                    pYRef.current = o.y - 11;
                    pVyRef.current = 0;
                    gravGroundedRef.current = true;
                    break;
                  } else if (gravSignRef.current < 0 && prevY >= o.y + o.h + 10 && pYRef.current <= o.y + o.h + 11) {
                    pYRef.current = o.y + o.h + 11;
                    pVyRef.current = 0;
                    gravGroundedRef.current = true;
                    break;
                  }
                }
              }
            }
            setStatusBadge(
              shieldRef.current > 0
                ? 'Shield'
                : gravGroundedRef.current
                  ? 'SURFACE READY'
                  : 'AIRBORNE'
            );
          }

          const thermalProgress = mode === 'thermal' ? Math.min(1, elapsedRef.current / 55 + scoreRef.current / 1800) : 0;
          scoreRef.current += Math.round(dt * 14);
          setScore(scoreRef.current);
          spawnCdRef.current -= dt;
          if (spawnCdRef.current <= 0) {
            spawnCdRef.current =
              mode === 'gravflip'
                ? Math.max(0.46, (0.82 - Math.min(0.24, elapsedRef.current * 0.008)) / cfg.spawnScale)
                : mode === 'thermal'
                  ? Math.max(0.54, (0.95 - thermalProgress * 0.38) / cfg.spawnScale)
                  : 0.95 / cfg.spawnScale;
            const rng = rngRef.current;
            if (mode === 'thermal') {
              const downWindChance = elapsedRef.current > 2.8 ? 0.28 + thermalProgress * 0.22 : 0;
              const colKind = rng() < downWindChance ? 'downwind' : 'wind';
              const colW = colKind === 'downwind' ? 42 + Math.round(thermalProgress * 10) : 38;
              const ringY = 58 + rng() * (H - 116);
              sideObsRef.current.push({ x: W + 20, y: 0, w: colW, h: H, kind: colKind });
              sideObsRef.current.push({ x: W + 30, y: ringY, w: 16, h: 40, kind: 'ring' });

              // Progressive storm thunderheads away from ring height
              if (elapsedRef.current > 6.5 && rng() < 0.24 + thermalProgress * 0.3) {
                const placeTop = ringY > H * 0.5;
                const stormY = placeTop
                  ? 44 + rng() * Math.max(24, ringY - 125)
                  : Math.min(H - 68, ringY + 72 + rng() * Math.max(20, H - ringY - 140));
                sideObsRef.current.push({ x: W + 38, y: stormY, w: 42, h: 28, kind: 'storm' });
              }
            } else if (mode === 'wave') {
              const gapH = Math.max(96, 122 - Math.floor(elapsedRef.current * 0.55));
              const topH = 38 + rng() * (H - gapH - 76);
              sideObsRef.current.push({ x: W + 20, y: 0, w: 28, h: topH, kind: 'spike' });
              sideObsRef.current.push({ x: W + 20, y: topH + gapH, w: 28, h: H, kind: 'spike' });
              if (rng() < 0.65) {
                sideObsRef.current.push({ x: W + 34, y: topH + gapH / 2, w: 16, h: 40, kind: 'ring' });
              }
            } else {
              const roll = rng();
              if (roll < 0.28) {
                const py = 128 + rng() * (H - 270);
                sideObsRef.current.push({ x: W + 20, y: py, w: 92, h: 12, kind: 'platform' });
                if (rng() < 0.65) {
                  sideObsRef.current.push({ x: W + 62, y: py + (rng() < 0.5 ? -26 : 26), w: 18, h: 18, kind: 'ring' });
                }
              } else if (roll < 0.48) {
                const baseY = 115 + rng() * (H - 250);
                sideObsRef.current.push({ x: W + 20, y: baseY, baseY, phase: rng() * 6.28, w: 24, h: 24, kind: 'saw' });
              } else {
                const ceil = rng() < 0.5;
                const h = 34 + rng() * 28;
                sideObsRef.current.push({ x: W + 20, y: ceil ? 54 : H - 54 - h, w: 24, h, kind: 'spike', ceiling: ceil });
                if (rng() < 0.4) {
                  sideObsRef.current.push({
                    x: W + 28,
                    y: ceil ? 105 + rng() * 45 : H - 115 - rng() * 45,
                    w: 18,
                    h: 18,
                    kind: rng() < 0.14 ? 'shield' : 'ring',
                  });
                }
              }
            }
          }

          const gravSpd =
            mode === 'gravflip'
              ? 220 + Math.min(105, elapsedRef.current * 2.6)
              : mode === 'thermal'
                ? 192 + thermalProgress * 135
                : 196 + Math.min(85, elapsedRef.current * 2.2);
          const next = [];
          for (const o of sideObsRef.current) {
            o.x -= gravSpd * cfg.speedScale * dt;
            if (o.kind === 'saw' && o.baseY !== undefined) {
              o.y = o.baseY + Math.sin(elapsedRef.current * 3.8 + (o.phase ?? 0)) * 42;
            }
            if (o.x + o.w < -20) continue;
            if (o.kind === 'ring' && !o.scored && Math.abs(74 - o.x) < 22 && Math.abs(pYRef.current - o.y) < 30) {
              o.scored = true;
              scoreRef.current += 45;
              setScore(scoreRef.current);
              sound.playScore();
              haptics.score();
              particlesRef.current.burst(o.x, o.y, '#38BDF8', 10, 90);
              particlesRef.current.popup(o.x, o.y - 14, '+45', '#FEF08A');
            } else if (o.kind === 'shield' && !o.scored && Math.abs(74 - o.x) < 22 && Math.abs(pYRef.current - o.y) < 28) {
              o.scored = true;
              shieldRef.current = 1;
              sound.playPowerUp();
              haptics.powerUp();
              particlesRef.current.popup(o.x, o.y - 14, 'SHIELD!', '#22D3EE');
            } else if (
              (o.kind === 'spike' || o.kind === 'saw' || o.kind === 'storm') &&
              74 + (o.kind === 'storm' ? 7 : 9) > o.x &&
              74 - (o.kind === 'storm' ? 7 : 9) < o.x + o.w &&
              pYRef.current + (o.kind === 'storm' ? 7 : 9) > o.y &&
              pYRef.current - (o.kind === 'storm' ? 7 : 9) < o.y + o.h
            ) {
              if (mode === 'gravflip' && shieldRef.current > 0) {
                shieldRef.current = 0;
                invulnRef.current = 0.8;
                sound.playBreak();
                haptics.impact();
                particlesRef.current.burst(74, pYRef.current, '#22D3EE', 12, 95);
                continue;
              }
              finishGame();
              break;
            }
            next.push(o);
          }
          sideObsRef.current = next;
        } else {
          // OrbitDrift
          orbitAngleRef.current += (1.82 + Math.min(1.35, elapsedRef.current * 0.032)) * cfg.speedScale * dt;
          const targetR = orbitRingRef.current === 0 ? 72 : 118;
          orbitRRef.current += (targetR - orbitRRef.current) * Math.min(1, dt * 16);
          scoreRef.current += Math.round(dt * 12);
          setScore(scoreRef.current);

          const sx = W / 2 + Math.cos(orbitAngleRef.current) * orbitRRef.current;
          const sy = H / 2 + Math.sin(orbitAngleRef.current) * orbitRRef.current;
          orbitTrailRef.current.push({ x: sx, y: sy, age: 0 });
          orbitTrailRef.current = orbitTrailRef.current
            .map((t) => ({ ...t, age: t.age + dt }))
            .filter((t) => t.age < 0.36);

          for (const o of orbitObjsRef.current) {
            if (o.kind === 'warp') {
              o.ang -= 0.45 * dt;
            }
            const rad = o.ring === 0 ? 72 : 118;
            const ox = W / 2 + Math.cos(o.ang) * rad;
            const oy = H / 2 + Math.sin(o.ang) * rad;
            if (Math.hypot(ox - sx, oy - sy) < 22) {
              if (o.kind === 'star') {
                const pts = 35 * orbitComboRef.current;
                scoreRef.current += pts;
                setScore(scoreRef.current);
                sound.playScore();
                haptics.score();
                particlesRef.current.burst(ox, oy, '#FACC15', 8, 80);
                particlesRef.current.popup(ox, oy - 12, `+${pts}`, '#FDE047');
              } else if (o.kind === 'warp') {
                orbitComboRef.current = Math.min(4, orbitComboRef.current + 1);
                const pts = 50 * orbitComboRef.current;
                scoreRef.current += pts;
                setScore(scoreRef.current);
                setStatusBadge(shieldRef.current > 0 ? `Shield · ${orbitComboRef.current}x` : `ORBIT ${orbitComboRef.current}x`);
                sound.playPowerUp();
                haptics.powerUp();
                particlesRef.current.burst(ox, oy, '#C084FC', 12, 100);
                particlesRef.current.popup(ox, oy - 14, `WARP ${orbitComboRef.current}x`, '#C084FC');
              } else if (o.kind === 'shield') {
                shieldRef.current = 1;
                setStatusBadge(`Shield · ${orbitComboRef.current}x`);
                sound.playPowerUp();
                haptics.powerUp();
                particlesRef.current.popup(ox, oy - 14, 'SHIELD!', '#22D3EE');
              } else {
                orbitComboRef.current = 1;
                setStatusBadge(`ORBIT 1x`);
                takeDamage();
              }
              const rng = rngRef.current;
              o.ang = orbitAngleRef.current + Math.PI * (0.75 + rng() * 0.9);
              o.ring = rng() < 0.5 ? 0 : 1;
              if (o.kind === 'shield' && rng() < 0.7) o.kind = 'star';
              else if (o.kind === 'star' && shieldRef.current === 0 && rng() < 0.14) o.kind = 'shield';
            }
          }
        }
        if (isSameLobbyRef.current) {
          if (mode === 'skyrails') {
            const jumpOff = railJumpRef.current > 0 ? Math.sin((railJumpRef.current / 0.46) * Math.PI) * 38 : 0;
            reportLobbyLive({ x: 74, y: Math.round(railYRef.current - jumpOff), s: 1, t: scoreRef.current });
          } else if (mode === 'slalom') {
            reportLobbyLive({ x: Math.round(surfXRef.current), y: H - 58, p: Math.round(surfVxRef.current), s: 1, t: scoreRef.current });
          } else if (mode === 'stepping') {
            reportLobbyLive({ x: Math.round(stepHeroRef.current.x), y: Math.round(stepHeroRef.current.y - stepScrollRef.current), s: 1, t: scoreRef.current });
          } else {
            reportLobbyLive({ x: 74, y: Math.round(pYRef.current), p: Math.round(pVyRef.current), s: 1, t: scoreRef.current });
          }
        }
      }

      draw();
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [draw, finishGame, mode, reportLobbyLive, takeDamage]);

  return (
    <GameLayout
      gameId={gameId}
      gameState={gameState}
      score={score}
      won={isSameLobby ? score >= (lobbyMatch?.opponentScore ?? 0) : score >= 280}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2 text-xs font-mono">
          {statusBadge && (
            <span className="text-amber-300 font-bold flex items-center gap-1">
              <Shield className="w-3 h-3" />
              {statusBadge}
            </span>
          )}
          {(mode === 'lanes' || mode === 'slalom' || mode === 'orbitdrift' || mode === 'skyrails' || mode === 'stepping') && (
            <span className="flex items-center gap-0.5">
              {Array.from({ length: mode === 'stepping' ? 2 : 3 }, (_, i) => (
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
      <div className="w-full flex flex-col items-center gap-2 select-none">
        <p className="text-[11px] font-semibold text-sky-400">{theme.hint}</p>
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            keysRef.current.hold = true;
            if (mode === 'slalom' || mode === 'stepping') {
              const rect = e.currentTarget.getBoundingClientRect();
              dragXRef.current = ((e.clientX - rect.left) / rect.width) * W;
              if (mode === 'stepping') handleControlAction('primary');
            } else if (mode === 'lanes') {
              const rect = e.currentTarget.getBoundingClientRect();
              handleControlAction(e.clientX - rect.left < rect.width / 2 ? 'left' : 'right');
            } else if (mode === 'gravflip' || mode === 'orbitdrift' || mode === 'skyrails') {
              handleControlAction('primary');
            }
          }}
          onPointerMove={(e) => {
            if ((mode === 'slalom' || mode === 'stepping') && (e.buttons > 0 || e.pointerType === 'touch')) {
              const rect = e.currentTarget.getBoundingClientRect();
              dragXRef.current = ((e.clientX - rect.left) / rect.width) * W;
            }
          }}
          onPointerUp={() => {
            keysRef.current.hold = false;
            dragXRef.current = null;
          }}
          onPointerLeave={() => {
            keysRef.current.hold = false;
            dragXRef.current = null;
          }}
          className="w-full max-w-[340px] aspect-[340/400] rounded-2xl border border-slate-700/80 shadow-xl touch-none"
        />

        {mode === 'skyrails' ? (
          <div className="w-full max-w-[340px] flex gap-2">
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleControlAction('up');
              }}
              className="w-16 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer touch-none"
              aria-label="Rail Up"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleControlAction('primary');
              }}
              className="flex-1 h-12 rounded-xl bg-blue-600 active:scale-95 text-white font-display font-bold text-sm cursor-pointer touch-none"
            >
              JUMP GAP (Z)
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault();
                handleControlAction('down');
              }}
              className="w-16 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white flex items-center justify-center cursor-pointer touch-none"
              aria-label="Rail Down"
            >
              <ArrowDown className="w-5 h-5" />
            </button>
          </div>
        ) : mode === 'lanes' || mode === 'slalom' || mode === 'stepping' ? (
          <div className="w-full max-w-[340px] flex gap-2">
            <HoldButton
              onHoldStart={() => {
                keysRef.current.left = true;
                if (mode === 'lanes') handleControlAction('left');
              }}
              onHoldEnd={() => {
                keysRef.current.left = false;
              }}
              className="flex-1 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
              Left
            </HoldButton>
            {mode === 'stepping' && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  handleControlAction('primary');
                }}
                className="flex-1 h-12 rounded-xl bg-blue-600 active:scale-95 text-white font-display font-bold text-sm cursor-pointer touch-none"
              >
                HOP (Z)
              </button>
            )}
            <HoldButton
              onHoldStart={() => {
                keysRef.current.right = true;
                if (mode === 'lanes') handleControlAction('right');
              }}
              onHoldEnd={() => {
                keysRef.current.right = false;
              }}
              className="flex-1 h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              Right
              <ArrowRight className="w-5 h-5" />
            </HoldButton>
          </div>
        ) : (
          <HoldButton
            onHoldStart={() => {
              keysRef.current.hold = true;
              handleControlAction('primary');
            }}
            onHoldEnd={() => {
              keysRef.current.hold = false;
            }}
            className="w-full max-w-[340px] h-12 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
          >
            <Zap className="w-5 h-5" />
            {mode === 'orbitdrift'
              ? 'SWITCH ORBIT (Z)'
              : mode === 'gravflip'
                ? 'FLIP GRAVITY (Z)'
                : mode === 'wave'
                  ? 'HOLD (Z / ↑) TO CLIMB'
                  : 'GLIDE UP (Hold Z)'}
          </HoldButton>
        )}
      </div>
    </GameLayout>
  );
}
