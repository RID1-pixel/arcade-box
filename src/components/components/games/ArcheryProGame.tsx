import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, Wind } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const VIEW_W = 340;
const VIEW_H = 350;
const TOTAL_ARROWS = 8;
const RACE_TARGET_SCORE = 200;
const TARGET_Z = -12;
const TARGET_RADIUS = 1.35;

interface ArrowFlight {
  mesh: THREE.Group;
  start: THREE.Vector3;
  targetLocalX: number;
  targetLocalY: number;
  windBias: number;
  t: number;
  dur: number;
  stuck: boolean;
}

function createArcheryTargetTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Woven straw backing
  ctx.fillStyle = '#B45309';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 420; i++) {
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(251,191,36,0.22)' : 'rgba(120,53,15,0.28)';
    ctx.lineWidth = 2;
    const angle = (i / 420) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 246 + (i % 12), angle, angle + 0.25);
    ctx.stroke();
  }

  // Olympic 10-ring target face
  const rings = [
    { r: 244, color: '#F8FAFC', stroke: '#CBD5E1', label: '1' },
    { r: 220, color: '#E2E8F0', stroke: '#94A3B8', label: '2' },
    { r: 196, color: '#1E293B', stroke: '#334155', label: '3' },
    { r: 172, color: '#0F172A', stroke: '#475569', label: '4' },
    { r: 148, color: '#2563EB', stroke: '#1D4ED8', label: '5' },
    { r: 124, color: '#1D4ED8', stroke: '#60A5FA', label: '6' },
    { r: 100, color: '#EF4444', stroke: '#DC2626', label: '7' },
    { r: 76, color: '#DC2626', stroke: '#FCA5A5', label: '8' },
    { r: 52, color: '#FACC15', stroke: '#CA8A04', label: '9' },
    { r: 28, color: '#FDE047', stroke: '#A16207', label: '10' },
  ];
  for (const ring of rings) {
    ctx.fillStyle = ring.color;
    ctx.beginPath();
    ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = ring.stroke;
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Inner X-ring + crisp score numerals along right axis
  ctx.strokeStyle = 'rgba(113, 63, 18, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 13, 0, Math.PI * 2);
  ctx.stroke();

  ctx.font = 'bold 13px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  rings.forEach((ring, idx) => {
    if (idx % 2 === 1 || idx === 9) {
      const prevR = idx < rings.length - 1 ? rings[idx + 1].r : 0;
      const midR = (ring.r + prevR) / 2;
      ctx.fillStyle = idx === 3 ? '#E2E8F0' : idx >= 7 ? '#713F12' : '#0F172A';
      if (idx === 9) {
        ctx.fillText('X', cx, cy);
      } else {
        ctx.fillText(ring.label, cx + midR, cy);
      }
    }
  });

  // Subtle parchment shading vignette
  const grad = ctx.createRadialGradient(cx - 40, cy - 40, 40, cx, cy, 248);
  grad.addColorStop(0, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(15,23,42,0.16)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTurfTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  for (let i = 0; i < 8; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#0D4A38' : '#09392B';
    ctx.fillRect(0, i * 64, 256, 64);
  }
  // Subtle meadow texture blades
  for (let i = 0; i < 650; i++) {
    const gx = (i * 73) % 256;
    const gy = (i * 137) % 512;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(52, 211, 153, 0.08)' : 'rgba(6, 78, 59, 0.25)';
    ctx.fillRect(gx, gy, 2, 5);
  }
  // Crisp lane chalk lines & yardage tick marks
  ctx.fillStyle = 'rgba(248,250,252,0.28)';
  ctx.fillRect(10, 0, 5, 512);
  ctx.fillRect(241, 0, 5, 512);
  for (let y = 64; y < 512; y += 128) {
    ctx.fillRect(10, y, 236, 3);
    ctx.fillStyle = 'rgba(248,250,252,0.12)';
    ctx.fillRect(118, y - 16, 20, 3);
    ctx.fillStyle = 'rgba(248,250,252,0.28)';
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  return tex;
}

function buildArrowMesh(vaneColorHex = 0x38bdf8): THREE.Group {
  const root = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.18 });
  const vaneMat = new THREE.MeshStandardMaterial({
    color: vaneColorHex,
    emissive: vaneColorHex,
    emissiveIntensity: 0.45,
    side: THREE.DoubleSide,
  });

  // Shaft pointing along -Z
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.05, 8), shaftMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.52;
  root.add(shaft);

  // Broadhead point + brass collar
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.15, 6), headMat);
  head.rotation.x = -Math.PI / 2;
  head.position.z = -0.05;
  root.add(head);

  // 3 fletching vanes
  const vaneGeo = new THREE.PlaneGeometry(0.085, 0.23);
  for (let i = 0; i < 3; i++) {
    const vane = new THREE.Mesh(vaneGeo, vaneMat);
    vane.rotation.x = Math.PI / 2;
    vane.rotation.y = (i / 3) * Math.PI * 2;
    vane.position.z = 0.94;
    root.add(vane);
  }
  return root;
}

interface BowRig {
  root: THREE.Group;
  nockedArrow: THREE.Group;
  upperString: THREE.Mesh;
  lowerString: THREE.Mesh;
  sightGlow: THREE.Mesh;
}

function buildBowGroup(): BowRig {
  const root = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.45, metalness: 0.18 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.85, metalness: 0.05 });
  const limbMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3, metalness: 0.72 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.8 });
  const stringMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  // Sculpted riser + leather grip
  const riser = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.52, 0.095), woodMat);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.22, 0.105), gripMat);
  grip.position.y = -0.05;
  root.add(riser, grip);

  // Forward stabilizer rod + brass tip
  const stab = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.42, 8), limbMat);
  stab.rotation.x = Math.PI / 2;
  stab.position.set(0, -0.18, -0.24);
  const stabTip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.05, 8), trimMat);
  stabTip.rotation.x = Math.PI / 2;
  stabTip.position.set(0, -0.18, -0.45);
  root.add(stab, stabTip);

  // Fiber-optic bow sight ring beside riser
  const sightBracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), limbMat);
  sightBracket.position.set(0.05, 0.11, -0.05);
  const sightGlow = new THREE.Mesh(
    new THREE.TorusGeometry(0.042, 0.006, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  sightGlow.position.set(0.095, 0.11, -0.06);
  root.add(sightBracket, sightGlow);

  // Upper & lower curved recurve limbs + tips
  const upperLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.034, 0.64, 8), limbMat);
  upperLimb.position.set(0, 0.52, 0.095);
  upperLimb.rotation.x = 0.36;
  const upperTip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.02, 0.12, 8), trimMat);
  upperTip.position.set(0, 0.82, 0.22);
  upperTip.rotation.x = 0.52;
  root.add(upperLimb, upperTip);

  const lowerLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.02, 0.64, 8), limbMat);
  lowerLimb.position.set(0, -0.52, 0.095);
  lowerLimb.rotation.x = -0.36;
  const lowerTip = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.014, 0.12, 8), trimMat);
  lowerTip.position.set(0, -0.82, 0.22);
  lowerTip.rotation.x = -0.52;
  root.add(lowerLimb, lowerTip);

  // Split 2-segment bowstring for realistic V-draw animation
  const strGeo = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 6);
  const upperString = new THREE.Mesh(strGeo, stringMat);
  const lowerString = new THREE.Mesh(strGeo.clone(), stringMat);
  root.add(upperString, lowerString);

  const nockedArrow = buildArrowMesh();
  nockedArrow.position.set(0.05, 0.03, -0.55);
  root.add(nockedArrow);

  return { root, nockedArrow, upperString, lowerString, sightGlow };
}

function scoreFromOffset(dx: number, dy: number): { pts: number; label: string; tier: 'bull' | 'inner' | 'blue' | 'outer' | 'edge' | 'miss' } {
  const distNorm = (Math.hypot(dx, dy) / TARGET_RADIUS) * 58;
  if (distNorm <= 10) return { pts: 100, label: 'Bullseye +100!', tier: 'bull' };
  if (distNorm <= 20) return { pts: 75, label: 'Inner +75', tier: 'inner' };
  if (distNorm <= 33) return { pts: 50, label: 'Blue +50', tier: 'blue' };
  if (distNorm <= 46) return { pts: 30, label: 'Outer +30', tier: 'outer' };
  if (distNorm <= 60) return { pts: 15, label: 'Edge +15', tier: 'edge' };
  return { pts: 0, label: 'Miss!', tier: 'miss' };
}

export function ArcheryProGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const diffCfg = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;

  const isLobby = Boolean(lobbyMatch);
  const isAiRace = Boolean(tournamentMatch) && !isLobby;
  const isTurnRace = isAiRace || isLobby;

  const isLobbyRef = useRef(isLobby);
  isLobbyRef.current = isLobby;
  const isTourneyRef = useRef(isAiRace);
  isTourneyRef.current = isAiRace;
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [oppScore, setOppScore] = useState(0);
  const [turnOwner, setTurnOwner] = useState<'player' | 'ai'>('player');
  const [lobbyTurn, setLobbyTurn] = useState(0);
  const [turnLocked, setTurnLocked] = useState(false);
  const [arrowsLeft, setArrowsLeft] = useState(TOTAL_ARROWS);
  const [wind, setWind] = useState(0);
  const [lastCallout, setLastCallout] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [drawPct, setDrawPct] = useState(0);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  // Aim normalized in [-2.6..2.6] X, [0.85..2.85] Y world space at target plane
  const aimRef = useRef({ x: 0, y: 1.75, pulling: false });
  const drawChargeRef = useRef(0);
  const drawSyncRef = useRef(0);
  const pointerDragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    baseAimX: number;
    baseAimY: number;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    baseAimX: 0,
    baseAimY: 1.75,
  });
  const targetPosRef = useRef({ x: 0, y: 1.75, phase: 0 });
  const targetRecoilRef = useRef(0);
  const stringTwangRef = useRef(0);
  const windRef = useRef(0);
  const pendingShotRef = useRef<{ dx: number; dy: number; windBias: number; isOpponent?: boolean; vaneHex?: number }[]>([]);
  const resetShotsFlagRef = useRef(false);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const oppScoreRef = useRef(0);
  const turnOwnerRef = useRef<'player' | 'ai'>('player');
  const lobbyTurnRef = useRef(0);
  const turnLockedRef = useRef(false);
  const arrowsRef = useRef(TOTAL_ARROWS);
  const elapsedRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);
  const aiTurnTimerRef = useRef<number | null>(null);

  stateRef.current = gameState;
  const isStageMounted = gameState !== 'TITLE_MENU';
  const isMyTurnNow = isLobby
    ? (lobbyMatch?.role === 'host' ? lobbyTurn % 2 === 0 : lobbyTurn % 2 === 1) && !turnLocked
    : isAiRace
      ? turnOwner === 'player' && !turnLocked
      : arrowsLeft > 0;
  const canPlayerActRef = useRef(false);
  canPlayerActRef.current = gameState === 'PLAYING' && isMyTurnNow;

  useEffect(() => {
    return () => {
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
      if (aiTurnTimerRef.current !== null) window.clearTimeout(aiTurnTimerRef.current);
    };
  }, []);

  const rollWind = useCallback((): number => {
    const w = Math.round((Math.random() * 2 - 1) * 32);
    windRef.current = w;
    setWind(w);
    return w;
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (aiTurnTimerRef.current !== null) {
      window.clearTimeout(aiTurnTimerRef.current);
      aiTurnTimerRef.current = null;
    }
    const won = isLobbyRef.current
      ? scoreRef.current >= oppScoreRef.current
      : isTourneyRef.current
        ? scoreRef.current >= aiScoreRef.current
        : scoreRef.current >= 400;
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
      gameId: 'archerypro',
      score: scoreRef.current,
      won,
      durationSeconds: elapsedRef.current,
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  // Listen for opponent turns & 200-point win finish in Multiplayer Lobby
  const oppLive = lobbyMatch?.opponentLive;
  const oppFinishedFlag = lobbyMatch?.opponentFinished ?? false;
  const oppOfficialScore = lobbyMatch?.opponentScore ?? 0;
  const oppName = lobbyMatch?.opponentName ?? 'Opponent';

  useEffect(() => {
    if (!isLobby || gameState !== 'PLAYING' || sessionRecordedRef.current) return;

    if (oppLive && typeof oppLive.t === 'number' && oppLive.t > lobbyTurnRef.current) {
      lobbyTurnRef.current = oppLive.t;
      setLobbyTurn(oppLive.t);
      const nextOppScore = Math.max(oppScoreRef.current, oppLive.p ?? oppOfficialScore);
      oppScoreRef.current = nextOppScore;
      setOppScore(nextOppScore);

      pendingShotRef.current.push({
        dx: oppLive.x / 1000,
        dy: oppLive.y / 1000,
        windBias: ((oppLive.s ?? 0) / 32) * 0.52,
        isOpponent: true,
        vaneHex: lobbyRoleRef.current === 'host' ? 0xf43f5e : 0x38bdf8,
      });
      sound.playSwish();
      if (typeof oppLive.y2 === 'number') {
        windRef.current = oppLive.y2;
        setWind(oppLive.y2);
      }

      const shotPts = oppLive.x2 ?? 0;
      setLastCallout(`${oppName}: +${shotPts} (${nextOppScore}/${RACE_TARGET_SCORE})`);

      if (nextOppScore >= RACE_TARGET_SCORE) {
        turnLockedRef.current = true;
        setTurnLocked(true);
        setLastCallout(`${oppName} hit ${RACE_TARGET_SCORE}!`);
        if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = window.setTimeout(() => {
          finishTimerRef.current = null;
          finishGame();
        }, 780);
      } else {
        turnLockedRef.current = false;
        setTurnLocked(false);
      }
      return;
    }

    if (oppFinishedFlag && oppOfficialScore >= RACE_TARGET_SCORE) {
      oppScoreRef.current = Math.max(oppScoreRef.current, oppOfficialScore);
      setOppScore(oppScoreRef.current);
      turnLockedRef.current = true;
      setTurnLocked(true);
      setLastCallout(`${oppName} hit ${RACE_TARGET_SCORE}!`);
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        finishGame();
      }, 600);
    }
  }, [isLobby, gameState, oppLive, oppFinishedFlag, oppOfficialScore, oppName, finishGame]);

  const shootArrow = useCallback(() => {
    if (!canPlayerActRef.current) return;
    if (!isLobbyRef.current && !isTourneyRef.current && arrowsRef.current <= 0) return;

    const t = targetPosRef.current;
    const aim = aimRef.current;
    const dc = drawChargeRef.current;
    const swayDamp = 1 - dc * 0.38;
    const swayX = Math.sin(elapsedRef.current * 2.8) * (0.16 + diffRef.current.speedScale * 0.08) * swayDamp;
    const swayY = Math.cos(elapsedRef.current * 2.2) * (0.12 + diffRef.current.speedScale * 0.06) * swayDamp;

    drawChargeRef.current = 0;
    stringTwangRef.current = 1;
    setDrawPct(0);

    const shotWind = windRef.current;
    const windShift = (shotWind / 32) * 0.52;
    const hitX = aim.x + swayX + windShift;
    const hitY = aim.y + swayY;
    const dx = hitX - t.x;
    const dy = hitY - t.y;
    const { pts, label, tier } = scoreFromOffset(dx, dy);

    const localVaneHex = isLobbyRef.current && lobbyRoleRef.current === 'guest' ? 0xf43f5e : 0x38bdf8;
    pendingShotRef.current.push({ dx, dy, windBias: windShift, isOpponent: false, vaneHex: localVaneHex });
    sound.playSwish();

    if (tier === 'bull') {
      haptics.win();
      sound.playWin();
      sound.playCrowdCheer('goal');
    } else if (tier === 'inner' || tier === 'blue') {
      haptics.score();
      sound.playScore();
    } else if (tier === 'outer' || tier === 'edge') {
      haptics.impact();
      sound.playHit();
    } else {
      haptics.error();
      sound.playError();
    }

    scoreRef.current += pts;
    setScore(scoreRef.current);

    if (isLobbyRef.current) {
      const nextTurn = lobbyTurnRef.current + 1;
      lobbyTurnRef.current = nextTurn;
      setLobbyTurn(nextTurn);
      const nextWind = rollWind();
      turnLockedRef.current = true;
      setTurnLocked(true);

      reportLobbyLive(
        {
          x: Math.round(dx * 1000),
          y: Math.round(dy * 1000),
          x2: pts,
          y2: nextWind,
          p: scoreRef.current,
          s: shotWind,
          t: nextTurn,
        },
        true
      );

      if (scoreRef.current >= RACE_TARGET_SCORE) {
        setLastCallout(`${label} • ${RACE_TARGET_SCORE}+ WIN!`);
        if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = window.setTimeout(() => {
          finishTimerRef.current = null;
          finishGame();
        }, 780);
      } else {
        setLastCallout(`${label} • ${scoreRef.current}/${RACE_TARGET_SCORE}`);
        window.setTimeout(() => {
          if (stateRef.current === 'PLAYING' && scoreRef.current < RACE_TARGET_SCORE) {
            turnLockedRef.current = false;
            setTurnLocked(false);
          }
        }, 420);
      }
      return;
    }

    if (isTourneyRef.current) {
      turnLockedRef.current = true;
      setTurnLocked(true);

      if (scoreRef.current >= RACE_TARGET_SCORE) {
        setLastCallout(`${label} • ${RACE_TARGET_SCORE}+ WIN!`);
        if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
        finishTimerRef.current = window.setTimeout(() => {
          finishTimerRef.current = null;
          finishGame();
        }, 780);
        return;
      }

      setLastCallout(`${label} • AI Aiming...`);
      turnOwnerRef.current = 'ai';
      setTurnOwner('ai');

      if (aiTurnTimerRef.current !== null) window.clearTimeout(aiTurnTimerRef.current);
      aiTurnTimerRef.current = window.setTimeout(() => {
        aiTurnTimerRef.current = null;
        if (stateRef.current !== 'PLAYING' || sessionRecordedRef.current) return;

        const smart = diffRef.current.aiSmartness;
        const angle = Math.random() * Math.PI * 2;
        const maxSpread = 0.28 + (1 - smart) * 0.92;
        const errRadius = Math.pow(Math.random(), 0.7) * maxSpread;
        const aiDx = Math.cos(angle) * errRadius;
        const aiDy = Math.sin(angle) * errRadius;
        const aiResult = scoreFromOffset(aiDx, aiDy);

        pendingShotRef.current.push({
          dx: aiDx,
          dy: aiDy,
          windBias: (windRef.current / 32) * 0.52,
          isOpponent: true,
          vaneHex: 0xf43f5e,
        });
        sound.playSwish();

        aiScoreRef.current += aiResult.pts;
        setAiScore(aiScoreRef.current);
        setLastCallout(`AI: +${aiResult.pts} (${aiScoreRef.current}/${RACE_TARGET_SCORE})`);

        if (aiScoreRef.current >= RACE_TARGET_SCORE) {
          if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
          finishTimerRef.current = window.setTimeout(() => {
            finishTimerRef.current = null;
            finishGame();
          }, 780);
        } else {
          window.setTimeout(() => {
            if (stateRef.current !== 'PLAYING' || sessionRecordedRef.current) return;
            rollWind();
            turnOwnerRef.current = 'player';
            setTurnOwner('player');
            turnLockedRef.current = false;
            setTurnLocked(false);
          }, 560);
        }
      }, 950);
      return;
    }

    // Solo Classic 8-Arrow Mode
    setLastCallout(label);
    arrowsRef.current -= 1;
    setArrowsLeft(arrowsRef.current);
    if (arrowsRef.current <= 0) {
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        finishGame();
      }, 650);
    } else {
      rollWind();
    }
  }, [finishGame, reportLobbyLive, rollWind]);

  const startGame = useCallback(() => {
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    if (aiTurnTimerRef.current !== null) {
      window.clearTimeout(aiTurnTimerRef.current);
      aiTurnTimerRef.current = null;
    }
    aimRef.current = { x: 0, y: 1.75, pulling: false };
    drawChargeRef.current = 0;
    targetRecoilRef.current = 0;
    stringTwangRef.current = 0;
    pointerDragRef.current.active = false;
    setIsDrawing(false);
    setDrawPct(0);
    targetPosRef.current = { x: 0, y: 1.75, phase: 0 };
    pendingShotRef.current = [];
    resetShotsFlagRef.current = true;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    oppScoreRef.current = 0;
    turnOwnerRef.current = 'player';
    lobbyTurnRef.current = 0;
    turnLockedRef.current = false;
    arrowsRef.current = TOTAL_ARROWS;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    setScore(0);
    setAiScore(0);
    setOppScore(0);
    setTurnOwner('player');
    setLobbyTurn(0);
    setTurnLocked(false);
    setArrowsLeft(TOTAL_ARROWS);
    setLastCallout(null);
    setRewardSummary(null);
    if (isLobbyRef.current) {
      // Deterministic starting wind on turn 0 for both players
      windRef.current = 6;
      setWind(6);
    } else {
      rollWind();
    }
    sound.playTap();
    setGameState('PLAYING');
  }, [rollWind]);

  const togglePause = useCallback(() => {
    aimRef.current.pulling = false;
    drawChargeRef.current = 0;
    pointerDragRef.current.active = false;
    setIsDrawing(false);
    setDrawPct(0);
    setGameState((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
  }, []);

  useEffect(() => {
    if (!isStageMounted) return;
    const container = mountRef.current;
    if (!container) return;

    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!probeGl) {
      setWebglError('3D WebGL context unavailable on this browser.');
      return;
    }
    const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
    const glRendererStr = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(glRendererStr);
    probeGl.getExtension('WEBGL_lose_context')?.loseContext();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !isSoftwareGl, powerPreference: 'high-performance' });
    } catch {
      setWebglError('Unable to launch 3D WebGL archery renderer.');
      return;
    }

    setWebglError(null);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(VIEW_W, VIEW_H, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.borderRadius = '12px';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError('3D context interrupted. Tap Restart to resume.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b152d);
    scene.fog = new THREE.FogExp2(0x101c3a, 0.019);

    const camera = new THREE.PerspectiveCamera(46, VIEW_W / VIEW_H, 0.1, 100);
    camera.position.set(0, 1.85, 6.2);
    camera.lookAt(0, 1.65, TARGET_Z);

    let pmrem: THREE.PMREMGenerator | null = null;
    let envTex: THREE.Texture | null = null;
    if (!isSoftwareGl) {
      pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
    }

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x064e3b, isSoftwareGl ? 1.5 : 1.05);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfef3c7, isSoftwareGl ? 2.0 : 1.85);
    keyLight.position.set(6, 12, 8);
    scene.add(keyLight);
    const sunsetLight = new THREE.DirectionalLight(0xf97316, 1.25);
    sunsetLight.position.set(-6, 5, -24);
    scene.add(sunsetLight);

    // Dusk Archery Meadow Turf
    const turfTex = createTurfTexture();
    turfTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 68),
      new THREE.MeshStandardMaterial({ map: turfTex, roughness: 0.85, metalness: 0.05 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -16);
    scene.add(ground);

    // Dusk Sunset Gradient Sky Bands + Halo Sun
    const skyGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 26),
      new THREE.MeshBasicMaterial({ color: 0x311842, transparent: true, opacity: 0.55, fog: false })
    );
    skyGlow.position.set(0, 11, -52);
    scene.add(skyGlow);

    const horizonGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 9),
      new THREE.MeshBasicMaterial({ color: 0x9a3412, transparent: true, opacity: 0.38, fog: false })
    );
    horizonGlow.position.set(0, 3.2, -51);
    scene.add(horizonGlow);

    const duskSun = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 32),
      new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.48, fog: false })
    );
    duskSun.position.set(0, 4.4, -48);
    scene.add(duskSun);
    const sunHalo = new THREE.Mesh(
      new THREE.RingGeometry(4.3, 6.8, 32),
      new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.16, fog: false, side: THREE.DoubleSide })
    );
    sunHalo.position.set(0, 4.4, -48.1);
    scene.add(sunHalo);

    // Distant Mountain Ridge Silhouettes
    const ridgeMat = new THREE.MeshBasicMaterial({ color: 0x111936, fog: false });
    const ridgeSpecs = [
      { x: -16, w: 18, h: 7.5, z: -43 },
      { x: -5, w: 16, h: 6.2, z: -44 },
      { x: 6, w: 19, h: 8.1, z: -43.5 },
      { x: 18, w: 17, h: 6.8, z: -43 },
    ];
    ridgeSpecs.forEach((r) => {
      const mtn = new THREE.Mesh(new THREE.ConeGeometry(r.w * 0.55, r.h, 4), ridgeMat);
      mtn.position.set(r.x, r.h * 0.45, r.z);
      mtn.rotation.y = Math.PI * 0.25;
      scene.add(mtn);
    });

    // Drifting Clouds
    const clouds: { mesh: THREE.Group; speed: number; baseX: number }[] = [];
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0x475569, transparent: true, opacity: 0.35, fog: false });
    for (let i = 0; i < 4; i++) {
      const cg = new THREE.Group();
      const c1 = new THREE.Mesh(new THREE.SphereGeometry(1.4, 8, 6), cloudMat);
      c1.scale.set(2.4, 0.55, 0.4);
      const c2 = new THREE.Mesh(new THREE.SphereGeometry(1.0, 8, 6), cloudMat);
      c2.position.set(1.5, 0.25, 0);
      c2.scale.set(1.8, 0.5, 0.4);
      cg.add(c1, c2);
      const bx = -14 + i * 9;
      cg.position.set(bx, 7.6 + (i % 2) * 1.4, -39 - i * 1.5);
      scene.add(cg);
      clouds.push({ mesh: cg, speed: 0.28 + i * 0.08, baseX: bx });
    }

    // Multi-tiered Pine Trees framing the outdoor archery lane
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.25, 2.0, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.9 });
    const leafGeo1 = new THREE.ConeGeometry(1.25, 2.3, 8);
    const leafGeo2 = new THREE.ConeGeometry(0.95, 2.0, 8);
    const leafGeo3 = new THREE.ConeGeometry(0.62, 1.5, 8);
    const leafMatDark = new THREE.MeshStandardMaterial({ color: 0x064e3b, roughness: 0.85 });
    const leafMatMid = new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.8 });
    for (let i = 0; i < 14; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.0;
      const tier1 = new THREE.Mesh(leafGeo1, leafMatDark);
      tier1.position.y = 2.2;
      const tier2 = new THREE.Mesh(leafGeo2, leafMatMid);
      tier2.position.y = 3.25;
      const tier3 = new THREE.Mesh(leafGeo3, leafMatDark);
      tier3.position.y = 4.15;
      tree.add(trunk, tier1, tier2, tier3);
      const scale = 0.88 + (i % 3) * 0.16;
      tree.scale.setScalar(scale);
      tree.position.set(side * (6.1 + (i % 3) * 1.55), 0, 2 - Math.floor(i / 2) * 5.0);
      scene.add(tree);
    }

    // Wooden Range Side Fence Rails & Glowing Torch Braziers
    const fenceMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.82 });
    const torchFlameMeshes: THREE.Mesh[] = [];
    const flameMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.42 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 22), fenceMat);
      rail.position.set(side * 4.5, 0.72, -5);
      scene.add(rail);
      for (let z = 2; z >= -15; z -= 4.25) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.05, 6), fenceMat);
        post.position.set(side * 4.5, 0.52, z);
        scene.add(post);
      }
      // Range Torch Braziers flanking target lane
      for (const tz of [-6.5, -12.5]) {
        const brazierPost = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.075, 1.85, 8),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.35 })
        );
        brazierPost.position.set(side * 4.25, 0.92, tz);
        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.22, 0.1, 0.2, 8),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.3 })
        );
        bowl.position.set(side * 4.25, 1.88, tz);
        const flame = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 6), flameMat);
        flame.position.set(side * 4.25, 2.12, tz);
        const halo = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), emberMat);
        halo.position.set(side * 4.25, 2.08, tz);
        scene.add(brazierPost, bowl, flame, halo);
        torchFlameMeshes.push(flame);
      }
    }

    // Wind Pennant Flag Pole beside Target
    const flagPole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.06, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.25 })
    );
    flagPole.position.set(-3.7, 1.8, TARGET_Z);
    scene.add(flagPole);
    const windFlag = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xf97316, side: THREE.DoubleSide, roughness: 0.45 })
    );
    windFlag.position.set(-3.12, 3.32, TARGET_Z);
    scene.add(windFlag);

    // 3D Wind-Borne Meadow Pollen / Leaves Particles drifting across the range
    const windParticles: { mesh: THREE.Mesh; baseY: number; z: number; phase: number }[] = [];
    const pollenGeo = new THREE.PlaneGeometry(0.08, 0.045);
    const pollenMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < 24; i++) {
      const pm = new THREE.Mesh(pollenGeo, pollenMat);
      const px = -5 + ((i * 1.9) % 10);
      const py = 0.6 + ((i * 0.73) % 3.2);
      const pz = 1.5 - ((i * 1.45) % 15);
      pm.position.set(px, py, pz);
      scene.add(pm);
      windParticles.push({ mesh: pm, baseY: py, z: pz, phase: i * 0.65 });
    }

    // Grounded Moving 3D Target Stand & Straw Bale
    const targetRig = new THREE.Group();
    targetRig.position.set(0, 0, TARGET_Z);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 });
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.3, 0.13), woodMat);
    legL.position.set(-0.75, 1.05, -0.18);
    legL.rotation.z = -0.2;
    const legR = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.3, 0.13), woodMat);
    legR.position.set(0.75, 1.05, -0.18);
    legR.rotation.z = 0.2;
    const backBrace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.25, 0.12), woodMat);
    backBrace.position.set(0, 1.0, -0.55);
    backBrace.rotation.x = 0.34;
    const crossBar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.1, 0.12), woodMat);
    crossBar.position.set(0, 0.68, -0.18);
    const sledBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.9), woodMat);
    sledBase.position.set(0, 0.05, -0.22);
    targetRig.add(legL, legR, backBrace, crossBar, sledBase);

    const targetHead = new THREE.Group();
    targetHead.position.y = 1.75;
    const targetTex = createArcheryTargetTexture();
    targetTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const baleMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.88 });
    const faceMat = new THREE.MeshStandardMaterial({ map: targetTex, roughness: 0.52 });
    const targetDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(TARGET_RADIUS, TARGET_RADIUS, 0.36, 44),
      [baleMat, faceMat, baleMat]
    );
    targetDisc.rotation.x = Math.PI / 2;
    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(TARGET_RADIUS + 0.02, 0.045, 10, 44),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
    );
    rimRing.position.z = 0.16;
    targetHead.add(targetDisc, rimRing);
    targetRig.add(targetHead);
    scene.add(targetRig);

    // Foreground 3D Recurve Bow & Aim Reticle
    const bow = buildBowGroup();
    bow.root.position.set(0.55, 1.25, 4.4);
    scene.add(bow.root);

    const reticleGroup = new THREE.Group();
    const reticleMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    const reticleRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.025, 8, 24), reticleMat);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.025, 0.01), reticleMat);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.72, 0.01), reticleMat);
    reticleGroup.add(reticleRing, crossH, crossV);
    reticleGroup.position.set(0, 1.75, TARGET_Z + 0.45);
    scene.add(reticleGroup);

    // 3D Impact Sparks
    const impactSparks: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number }[] = [];
    const sparkGeo = new THREE.SphereGeometry(0.035, 6, 6);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    const arrowFlights: ArrowFlight[] = [];
    const glCtx = renderer.getContext() as WebGL2RenderingContext;
    const hasSync = isSoftwareGl && typeof glCtx.fenceSync === 'function';
    let disposed = false;
    let raf = 0;
    let syncTimer = 0;
    let last = performance.now();

    if (!isSoftwareGl) renderer.compile(scene, camera);

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      if (!hasSync) {
        raf = requestAnimationFrame(cb);
        return;
      }
      const fence = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      glCtx.flush();
      const poll = () => {
        if (disposed) {
          if (fence) glCtx.deleteSync(fence);
          return;
        }
        if (!fence) {
          raf = requestAnimationFrame(cb);
          return;
        }
        const status = glCtx.clientWaitSync(fence, 0, 0);
        if (status === glCtx.CONDITION_SATISFIED || status === glCtx.ALREADY_SIGNALED) {
          glCtx.deleteSync(fence);
          raf = requestAnimationFrame(cb);
        } else {
          syncTimer = window.setTimeout(poll, 2);
        }
      };
      syncTimer = window.setTimeout(poll, 2);
    };

    const upVec = new THREE.Vector3(0, 1, 0);
    const topNock = new THREE.Vector3(0, 0.85, 0.24);
    const botNock = new THREE.Vector3(0, -0.85, 0.24);
    const nockPt = new THREE.Vector3();
    const segDir = new THREE.Vector3();

    const loop = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000));
      last = now;

      if (resetShotsFlagRef.current) {
        resetShotsFlagRef.current = false;
        while (arrowFlights.length > 0) {
          const item = arrowFlights.pop()!;
          targetHead.remove(item.mesh);
          scene.remove(item.mesh);
        }
      }

      while (pendingShotRef.current.length > 0) {
        const shot = pendingShotRef.current.shift()!;
        const arrow = buildArrowMesh(shot.vaneHex ?? 0x38bdf8);
        const startPos = shot.isOpponent
          ? new THREE.Vector3(-0.85, 1.18, bow.root.position.z - 0.5)
          : new THREE.Vector3(bow.root.position.x, bow.root.position.y, bow.root.position.z - 0.5);
        arrow.position.copy(startPos);
        scene.add(arrow);
        arrowFlights.push({
          mesh: arrow,
          start: startPos,
          targetLocalX: shot.dx,
          targetLocalY: shot.dy,
          windBias: shot.windBias,
          t: 0,
          dur: 0.28,
          stuck: false,
        });
      }

      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        const spd = 1.15 * diffRef.current.speedScale;
        targetPosRef.current.phase += dt * spd;
        targetPosRef.current.x = Math.sin(targetPosRef.current.phase) * 2.1;
        targetPosRef.current.y = 1.75 + Math.cos(targetPosRef.current.phase * 1.4) * 0.45;
      }

      // Target movement + hit recoil wobble
      targetRecoilRef.current = Math.max(0, targetRecoilRef.current - dt * 4.5);
      targetRig.position.x = targetPosRef.current.x;
      targetHead.position.y = targetPosRef.current.y;
      targetHead.rotation.x = -Math.sin(targetRecoilRef.current * Math.PI) * 0.14;

      // Drifting clouds & flickering range torches
      for (const c of clouds) {
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > 22) c.mesh.position.x = -22;
      }
      for (let i = 0; i < torchFlameMeshes.length; i++) {
        const f = torchFlameMeshes[i];
        const flicker = 0.85 + Math.sin(now * 0.016 + i * 2.1) * 0.22;
        f.scale.set(0.95, flicker, 0.95);
      }

      // Update wind flag flutter & 3D wind-borne pollen
      const wDir = Math.sign(windRef.current) || 1;
      const wMag = Math.abs(windRef.current) / 32;
      windFlag.position.x = -3.7 + wDir * 0.55;
      windFlag.rotation.y = Math.sin(now * (0.004 + wMag * 0.013)) * (0.18 + wMag * 0.28);

      const windSpeedWorld = (windRef.current / 32) * 3.8;
      for (const p of windParticles) {
        p.mesh.position.x += (windSpeedWorld + Math.sin(now * 0.002 + p.phase) * 0.25) * dt;
        if (p.mesh.position.x > 5.5) p.mesh.position.x = -5.5;
        if (p.mesh.position.x < -5.5) p.mesh.position.x = 5.5;
        p.mesh.position.y = p.baseY + Math.sin(now * 0.003 + p.phase) * 0.18;
        p.mesh.rotation.z = now * 0.004 + p.phase;
      }

      // Update hold-draw zoom charge & sway reticle + foreground bow tracking
      const aim = aimRef.current;
      if (stateRef.current === 'PLAYING' && aim.pulling) {
        drawChargeRef.current = Math.min(1, drawChargeRef.current + dt * 2.15);
      } else {
        drawChargeRef.current = Math.max(0, drawChargeRef.current - dt * 6.5);
      }
      const dc = drawChargeRef.current;
      stringTwangRef.current = Math.max(0, stringTwangRef.current - dt * 5.2);
      drawSyncRef.current += dt;
      if (drawSyncRef.current >= 0.06) {
        drawSyncRef.current = 0;
        const pct = Math.round(dc * 100);
        setDrawPct((prev) => (prev === pct ? prev : pct));
      }

      const swayDamp = 1 - dc * 0.38;
      const swayX = Math.sin(elapsedRef.current * 2.8) * (0.16 + diffRef.current.speedScale * 0.08) * swayDamp;
      const swayY = Math.cos(elapsedRef.current * 2.2) * (0.12 + diffRef.current.speedScale * 0.06) * swayDamp;
      const rx = aim.x + swayX;
      const ry = aim.y + swayY;
      reticleGroup.position.set(rx, ry, TARGET_Z + 0.45);
      reticleGroup.scale.setScalar(THREE.MathUtils.lerp(1.0, 0.72, dc));
      const reticleHex = aim.pulling ? (dc >= 0.85 ? 0x22c55e : 0xfacc15) : 0x38bdf8;
      reticleMat.color.setHex(reticleHex);
      (bow.sightGlow.material as THREE.MeshBasicMaterial).color.setHex(reticleHex);

      // Smoothly zoom 3D camera into target zone while bow is held drawn
      const targetFov = THREE.MathUtils.lerp(46, 25, dc);
      if (Math.abs(camera.fov - targetFov) > 0.01) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
      camera.position.z = THREE.MathUtils.lerp(camera.position.z, THREE.MathUtils.lerp(6.2, 4.7, dc), Math.min(1, dt * 10));
      camera.position.x = THREE.MathUtils.lerp(camera.position.x, rx * 0.24 * dc, Math.min(1, dt * 10));
      camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.85 + (ry - 1.75) * 0.22 * dc, Math.min(1, dt * 10));
      camera.lookAt(
        THREE.MathUtils.lerp(0, rx, 0.72 * dc),
        THREE.MathUtils.lerp(1.65, ry, 0.72 * dc),
        TARGET_Z
      );

      bow.root.position.x = THREE.MathUtils.lerp(bow.root.position.x, 0.55 + rx * 0.16, Math.min(1, dt * 8));
      bow.root.position.y = THREE.MathUtils.lerp(bow.root.position.y, 1.18 + (ry - 1.75) * 0.14, Math.min(1, dt * 8));
      bow.root.lookAt(rx, ry, TARGET_Z);
      bow.nockedArrow.visible = canPlayerActRef.current;
      const pullZ = THREE.MathUtils.lerp(-0.55, -0.14, dc);
      bow.nockedArrow.position.z = THREE.MathUtils.lerp(bow.nockedArrow.position.z, pullZ, Math.min(1, dt * 14));

      // Dynamic V-shaped bowstring tracking nocked arrow tail + release twang
      const twang = Math.sin(now * 0.065) * stringTwangRef.current * 0.055;
      nockPt.set(0.05 * dc, 0.03 * dc, 0.24 + dc * 0.42 + twang);
      segDir.subVectors(topNock, nockPt);
      const topLen = segDir.length();
      bow.upperString.position.copy(nockPt).addScaledVector(segDir, 0.5);
      bow.upperString.scale.set(1, topLen, 1);
      bow.upperString.quaternion.setFromUnitVectors(upVec, segDir.normalize());

      segDir.subVectors(nockPt, botNock);
      const botLen = segDir.length();
      bow.lowerString.position.copy(botNock).addScaledVector(segDir, 0.5);
      bow.lowerString.scale.set(1, botLen, 1);
      bow.lowerString.quaternion.setFromUnitVectors(upVec, segDir.normalize());

      // Ballistic arc + wind curve for flying arrows, then parent to moving targetHead on impact
      for (const a of arrowFlights) {
        if (!a.stuck) {
          a.t = Math.min(1, a.t + dt / a.dur);
          const worldTargetX = targetRig.position.x + a.targetLocalX;
          const worldTargetY = targetHead.position.y + a.targetLocalY;
          const arcLift = Math.sin(a.t * Math.PI) * 0.55;
          a.mesh.position.set(
            THREE.MathUtils.lerp(a.start.x, worldTargetX, a.t) - Math.sin(a.t * Math.PI) * a.windBias * 0.25,
            THREE.MathUtils.lerp(a.start.y, worldTargetY, a.t) + arcLift,
            THREE.MathUtils.lerp(a.start.z, TARGET_Z + 0.18, a.t)
          );
          a.mesh.rotation.x = Math.cos(a.t * Math.PI) * 0.12;
          if (a.t >= 1) {
            a.stuck = true;
            scene.remove(a.mesh);
            targetHead.add(a.mesh);
            a.mesh.position.set(a.targetLocalX, a.targetLocalY, 0.18);
            a.mesh.rotation.set(0.06, (Math.random() - 0.5) * 0.08, 0);
            targetRecoilRef.current = 1;
            // Spawn 3D impact sparks when striking near target face
            if (Math.hypot(a.targetLocalX, a.targetLocalY) <= TARGET_RADIUS + 0.2) {
              for (let s = 0; s < 8; s++) {
                const sm = new THREE.Mesh(sparkGeo, sparkMat);
                sm.position.set(worldTargetX, worldTargetY, TARGET_Z + 0.24);
                scene.add(sm);
                const ang = (s / 8) * Math.PI * 2 + Math.random() * 0.5;
                impactSparks.push({
                  mesh: sm,
                  vx: Math.cos(ang) * (1.2 + Math.random() * 1.4),
                  vy: Math.sin(ang) * (1.2 + Math.random() * 1.4) + 0.6,
                  vz: 0.8 + Math.random() * 1.2,
                  life: 0.34,
                });
              }
            }
          }
        }
      }

      // Update 3D impact sparks
      for (let i = impactSparks.length - 1; i >= 0; i--) {
        const sp = impactSparks[i];
        sp.life -= dt;
        if (sp.life <= 0) {
          scene.remove(sp.mesh);
          impactSparks.splice(i, 1);
        } else {
          sp.vy -= 5.8 * dt;
          sp.mesh.position.x += sp.vx * dt;
          sp.mesh.position.y += sp.vy * dt;
          sp.mesh.position.z += sp.vz * dt;
          sp.mesh.scale.setScalar(sp.life / 0.34);
        }
      }

      renderer.render(scene, camera);
      afterDraw(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      if (syncTimer) clearTimeout(syncTimer);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && 'map' in m && m.map instanceof THREE.Texture) m.map.dispose();
            m?.dispose();
          }
        }
      });
      sparkGeo.dispose();
      sparkMat.dispose();
      pollenGeo.dispose();
      pollenMat.dispose();
      targetTex.dispose();
      turfTex.dispose();
      if (envTex) envTex.dispose();
      if (pmrem) pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [isStageMounted]);

  const releaseDraw = useCallback(() => {
    if (!aimRef.current.pulling) return;
    aimRef.current.pulling = false;
    pointerDragRef.current.active = false;
    pointerDragRef.current.pointerId = null;
    setIsDrawing(false);
    shootArrow();
  }, [shootArrow]);

  useEffect(() => {
    const onGlobalRelease = () => releaseDraw();
    window.addEventListener('pointerup', onGlobalRelease);
    window.addEventListener('pointercancel', onGlobalRelease);
    window.addEventListener('blur', onGlobalRelease);
    return () => {
      window.removeEventListener('pointerup', onGlobalRelease);
      window.removeEventListener('pointercancel', onGlobalRelease);
      window.removeEventListener('blur', onGlobalRelease);
    };
  }, [releaseDraw]);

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
        aimRef.current.x = Math.max(-2.6, aimRef.current.x - 0.22);
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        aimRef.current.x = Math.min(2.6, aimRef.current.x + 0.22);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        aimRef.current.y = Math.max(0.85, aimRef.current.y - 0.2);
      } else if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        if (!e.repeat && !aimRef.current.pulling && canPlayerActRef.current) {
          aimRef.current.pulling = true;
          setIsDrawing(true);
          haptics.tap();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        releaseDraw();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [releaseDraw, togglePause]);

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPlayerActRef.current) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
    const initX = Math.max(-2.6, Math.min(2.6, nx * 2.8));
    const initY = Math.max(0.85, Math.min(2.85, 1.75 + ny * 1.15));
    aimRef.current.x = initX;
    aimRef.current.y = initY;
    aimRef.current.pulling = true;
    pointerDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      baseAimX: initX,
      baseAimY: initY,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer capture rejection
    }
    setIsDrawing(true);
    haptics.tap();
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const drag = pointerDragRef.current;
    if (aimRef.current.pulling && drag.active) {
      // Precision zoomed drag relative to touch/click anchor
      const dx = (e.clientX - drag.startX) / Math.max(1, rect.width);
      const dy = (e.clientY - drag.startY) / Math.max(1, rect.height);
      const dragGain = 3.2 - drawChargeRef.current * 0.9;
      aimRef.current.x = Math.max(-2.6, Math.min(2.6, drag.baseAimX + dx * dragGain));
      aimRef.current.y = Math.max(0.85, Math.min(2.85, drag.baseAimY - dy * (dragGain * 0.65)));
      return;
    }
    if (e.pointerType === 'mouse') {
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = 1 - ((e.clientY - rect.top) / rect.height) * 2;
      aimRef.current.x = Math.max(-2.6, Math.min(2.6, nx * 2.8));
      aimRef.current.y = Math.max(0.85, Math.min(2.85, 1.75 + ny * 1.15));
    }
  };

  return (
    <GameLayout
      gameId="archerypro"
      gameState={gameState}
      score={score}
      aiScore={isAiRace ? aiScore : undefined}
      tournamentOutcome={
        isAiRace
          ? score > aiScore
            ? 'player'
            : aiScore > score
              ? 'ai'
              : 'draw'
          : undefined
      }
      won={isLobby ? score >= oppScore : isAiRace ? score >= aiScore : score >= 400}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5 font-mono text-xs font-bold">
          <span className="inline-flex items-center gap-1 text-sky-400">
            <Wind className="w-3.5 h-3.5" />
            {wind > 0 ? `→${wind}` : wind < 0 ? `←${Math.abs(wind)}` : '0'}
          </span>
          {isTurnRace ? (
            <span
              className={`px-2 py-0.5 rounded-md ${
                isMyTurnNow
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {isMyTurnNow ? 'YOUR TURN' : isLobby ? 'OPP TURN' : 'AI TURN'} · 200 GOAL
            </span>
          ) : (
            <span className="text-slate-400">3D • Arrows {arrowsLeft}</span>
          )}
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        {isTurnRace && gameState === 'PLAYING' && (
          <div className="w-full max-w-[340px] flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono font-bold">
            <span className={lobbyMatch?.role === 'guest' ? 'text-rose-400' : 'text-sky-400'}>
              You: {score}/{RACE_TARGET_SCORE}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] ${
                isMyTurnNow ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-amber-300'
              }`}
            >
              {isMyTurnNow
                ? 'YOUR SHOT'
                : isLobby
                  ? `${lobbyMatch?.opponentName ?? 'Opponent'}'s Turn`
                  : 'AI Taking Aim...'}
            </span>
            <span className={lobbyMatch?.role === 'guest' ? 'text-sky-400' : 'text-rose-400'}>
              {isLobby ? `${lobbyMatch?.opponentName}: ${oppScore}` : `AI: ${aiScore}`}/{RACE_TARGET_SCORE}
            </span>
          </div>
        )}

        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl relative">
          {webglError ? (
            <div className="w-[306px] h-[315px] sm:w-[340px] sm:h-[350px] rounded-xl bg-slate-950 flex flex-col items-center justify-center p-4 text-center gap-2">
              <p className="text-sm font-bold text-rose-400">{webglError}</p>
            </div>
          ) : (
            <div
              ref={mountRef}
              onPointerMove={handleMove}
              onPointerDown={handleViewportPointerDown}
              onPointerUp={(e) => {
                if (pointerDragRef.current.pointerId === e.pointerId) {
                  try {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  } catch {
                    // ignore
                  }
                }
                releaseDraw();
              }}
              onPointerCancel={() => releaseDraw()}
              className="w-[306px] h-[315px] sm:w-[340px] sm:h-[350px] rounded-xl overflow-hidden bg-[#0A1328] touch-none cursor-crosshair"
            />
          )}
          {lastCallout && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-slate-950 text-xs font-mono font-bold text-amber-400 border border-amber-500/30 pointer-events-none whitespace-nowrap">
              {lastCallout}
            </div>
          )}
          {isDrawing && gameState === 'PLAYING' && (
            <div className="absolute bottom-3 left-3 right-3 px-2.5 py-1.5 rounded-lg bg-slate-950/85 border border-emerald-500/40 pointer-events-none flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold text-emerald-300">
                ZOOM {(1 + drawPct / 100).toFixed(1)}x · DRAG TO AIM
              </span>
              <div className="w-20 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-75"
                  style={{ width: `${drawPct}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={isTurnRace && !isMyTurnNow}
          onPointerDown={(e) => {
            if (!canPlayerActRef.current) return;
            e.preventDefault();
            aimRef.current.pulling = true;
            pointerDragRef.current = {
              active: true,
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              baseAimX: aimRef.current.x,
              baseAimY: aimRef.current.y,
            };
            setIsDrawing(true);
            haptics.tap();
          }}
          onPointerMove={(e) => {
            if (!aimRef.current.pulling || !pointerDragRef.current.active) return;
            const drag = pointerDragRef.current;
            const dx = (e.clientX - drag.startX) / 220;
            const dy = (e.clientY - drag.startY) / 140;
            aimRef.current.x = Math.max(-2.6, Math.min(2.6, drag.baseAimX + dx * 2.2));
            aimRef.current.y = Math.max(0.85, Math.min(2.85, drag.baseAimY - dy * 1.4));
          }}
          onPointerUp={() => releaseDraw()}
          onPointerCancel={() => releaseDraw()}
          className={`w-full max-w-[340px] min-h-[54px] rounded-2xl text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg touch-none select-none transition-colors ${
            isTurnRace && !isMyTurnNow
              ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
              : isDrawing
                ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-600/30 cursor-pointer'
                : 'bg-blue-600 hover:bg-blue-500 shadow-blue-600/25 cursor-pointer'
          }`}
        >
          <Crosshair className="w-4 h-4" />
          {isDrawing
            ? `Release to Fire! (${drawPct}% Zoom)`
            : isTurnRace
              ? isMyTurnNow
                ? `Hold to Draw & Zoom (First to ${RACE_TARGET_SCORE})`
                : isLobby
                  ? `Waiting for ${lobbyMatch?.opponentName ?? 'Opponent'}...`
                  : 'AI Rival Aiming...'
              : `Hold to Draw & Zoom (${arrowsLeft} left)`}
        </button>
      </div>
    </GameLayout>
  );
}
