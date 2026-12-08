import { useCallback, useEffect, useRef, useState } from 'react';
import { Target } from 'lucide-react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const VIEW_W = 340;
const VIEW_H = 340;
const BOARD_R = 1.48; // Physical dartboard radius in 3D scene units
const TOTAL_DARTS = 9;

interface DartFlight {
  mesh: THREE.Group;
  startX: number;
  startY: number;
  startZ: number;
  endX: number;
  endY: number;
  endZ: number;
  t: number;
  dur: number;
  done: boolean;
}

function createDartboardTexture(): THREE.CanvasTexture {
  const size = 512;
  const cx = size / 2;
  const cy = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0B132B';
  ctx.fillRect(0, 0, size, size);

  const outerR = 236;
  const sectors = 20;
  for (let i = 0; i < sectors; i++) {
    const a0 = (i / sectors) * Math.PI * 2 - Math.PI / 2 - Math.PI / sectors;
    const a1 = a0 + (Math.PI * 2) / sectors;
    ctx.fillStyle = i % 2 === 0 ? '#0B132B' : '#E2E8F0';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, outerR, a0, a1);
    ctx.closePath();
    ctx.fill();

    // Double ring
    ctx.strokeStyle = i % 2 === 0 ? '#2563EB' : '#F43F5E';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR - 9, a0, a1);
    ctx.stroke();

    // Triple ring
    ctx.beginPath();
    ctx.arc(cx, cy, 138, a0, a1);
    ctx.stroke();
  }

  // Outer surround black ring with crisp sector numbers
  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 40;
  ctx.beginPath();
  ctx.arc(cx, cy, outerR + 18, 0, Math.PI * 2);
  ctx.stroke();

  // Metallic wire ring borders
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 2;
  for (const r of [outerR, outerR - 18, 147, 129, 42, 20]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < sectors; i++) {
    const ang = (i / sectors) * Math.PI * 2 - Math.PI / 2 - Math.PI / sectors;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 42, cy + Math.sin(ang) * 42);
    ctx.lineTo(cx + Math.cos(ang) * outerR, cy + Math.sin(ang) * outerR);
    ctx.stroke();
  }

  // Outer Bull & Bullseye
  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(cx, cy, 20, 0, Math.PI * 2);
  ctx.fill();

  const numbers = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2 - Math.PI / 2;
    ctx.fillText(String(numbers[i]), cx + Math.cos(ang) * (outerR + 14), cy + Math.sin(ang) * (outerR + 14));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildDartMesh(flightColor = 0x38bdf8): THREE.Group {
  const root = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 });
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.35, roughness: 0.45 });
  const flightMat = new THREE.MeshStandardMaterial({
    color: flightColor,
    emissive: flightColor,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.4,
  });

  // Needle tip pointing toward -Z into the board
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.14, 10), metalMat);
  tip.rotation.x = -Math.PI / 2;
  tip.position.z = -0.07;
  root.add(tip);

  // Brass grooved barrel
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.22, 12), brassMat);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.z = 0.11;
  root.add(barrel);

  // Collar ring
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.005, 8, 16), metalMat);
  collar.position.z = 0.22;
  root.add(collar);

  // Shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.24, 10), shaftMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = 0.34;
  root.add(shaft);

  // 4-fin crossed tail flights
  const finGeo = new THREE.PlaneGeometry(0.14, 0.18);
  const finA = new THREE.Mesh(finGeo, flightMat);
  finA.rotation.x = Math.PI / 2;
  finA.position.z = 0.48;
  root.add(finA);

  const finB = new THREE.Mesh(finGeo, flightMat);
  finB.rotation.x = Math.PI / 2;
  finB.rotation.y = Math.PI / 2;
  finB.position.z = 0.48;
  root.add(finB);

  return root;
}

export function DartsMasterGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const diffCfg = getDifficultyConfig(tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppScoreRef = useRef(lobbyMatch?.opponentScore ?? 0);
  oppScoreRef.current = lobbyMatch?.opponentScore ?? 0;
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const throwSeqRef = useRef(0);
  const lastOppSeqRef = useRef(0);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [dartsLeft, setDartsLeft] = useState(TOTAL_DARTS);
  const [phase, setPhase] = useState<'AIM_X' | 'AIM_Y'>('AIM_X');
  const [callout, setCallout] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const sweepRef = useRef({ x: 0, y: 0, lockedX: 0, phase: 'AIM_X' as 'AIM_X' | 'AIM_Y', t: 0 });
  const pendingThrowsRef = useRef<{ x: number; y: number; flightColor?: number }[]>([]);
  const resetBoardFlagRef = useRef(false);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const dartsRef = useRef(TOTAL_DARTS);
  const elapsedRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);
  const finishTimerRef = useRef<number | null>(null);

  stateRef.current = gameState;
  const isStageMounted = gameState !== 'TITLE_MENU';

  useEffect(() => {
    return () => {
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
    };
  }, []);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive({ x: 0, y: 0, y2: throwSeqRef.current, p: 0, t: scoreRef.current }, true);
    }
    const won = isLobbyRef.current
      ? scoreRef.current >= oppScoreRef.current
      : isTourneyRef.current
        ? scoreRef.current >= aiScoreRef.current
        : scoreRef.current >= 220;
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
      gameId: 'dartsmaster',
      score: scoreRef.current,
      won,
      durationSeconds: elapsedRef.current,
    });
    setRewardSummary(summary);
  }, [recordGameSession, reportLobbyLive]);

  const handleAction = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || dartsRef.current <= 0) return;
    const sw = sweepRef.current;
    if (sw.phase === 'AIM_X') {
      sw.lockedX = sw.x;
      sw.phase = 'AIM_Y';
      setPhase('AIM_Y');
      haptics.tap();
      sound.playTap();
      return;
    }

    const tx = sw.lockedX;
    const ty = sw.y;
    const myFlight = isLobbyRef.current
      ? lobbyRoleRef.current === 'guest'
        ? 0xf43f5e
        : 0x38bdf8
      : 0x38bdf8;
    pendingThrowsRef.current.push({ x: tx, y: ty, flightColor: myFlight });
    // Map board units (radius 1.48 corresponds to 126px ring on 2D board)
    const normDist = (Math.hypot(tx, ty) / BOARD_R) * 126;

    sound.playSwish();
    let pts = 0;
    let msg = 'Miss!';
    if (normDist <= 11) {
      pts = 50;
      msg = 'Bullseye +50!';
      haptics.win();
      sound.playWin();
      sound.playCrowdCheer('goal');
    } else if (normDist <= 23) {
      pts = 25;
      msg = 'Outer Bull +25';
      haptics.score();
      sound.playScore();
    } else if (normDist <= 126) {
      const base = normDist >= 69 && normDist <= 79 ? 45 : normDist >= 115 ? 35 : 20;
      pts = base;
      msg = normDist >= 69 && normDist <= 79 ? 'Triple Ring +45!' : normDist >= 115 ? 'Double Ring +35!' : '+20';
      haptics.score();
      sound.playScore();
    } else {
      haptics.error();
      sound.playError();
    }

    scoreRef.current += pts;
    setScore(scoreRef.current);
    setCallout(msg);

    if (isLobbyRef.current) {
      throwSeqRef.current += 1;
      reportLobbyLive(
        {
          x: Math.round(tx * 100),
          y: Math.round(ty * 100),
          y2: throwSeqRef.current,
          s: pts,
          p: 1,
          t: scoreRef.current,
        },
        true
      );
    } else if (isTourneyRef.current) {
      const smart = diffRef.current.aiSmartness;
      const aiPts = Math.random() < smart * 0.5 ? 45 : Math.random() < 0.7 ? 25 : 20;
      aiScoreRef.current += aiPts;
      setAiScore(aiScoreRef.current);
    }

    dartsRef.current -= 1;
    setDartsLeft(dartsRef.current);
    sw.phase = 'AIM_X';
    setPhase('AIM_X');

    if (dartsRef.current <= 0) {
      if (finishTimerRef.current !== null) window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        finishGame();
      }, 620);
    }
  }, [finishGame, reportLobbyLive]);

  const startGame = useCallback(() => {
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
    sweepRef.current = { x: 0, y: 0, lockedX: 0, phase: 'AIM_X', t: 0 };
    pendingThrowsRef.current = [];
    resetBoardFlagRef.current = true;
    throwSeqRef.current = 0;
    lastOppSeqRef.current = 0;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    dartsRef.current = TOTAL_DARTS;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    setScore(0);
    setAiScore(0);
    setDartsLeft(TOTAL_DARTS);
    setPhase('AIM_X');
    setCallout(null);
    setRewardSummary(null);
    if (lobbyMatch) {
      reportLobbyLive({ x: 0, y: 0, y2: 0, p: 1, t: 0 }, true);
    }
    sound.playTap();
    setGameState('PLAYING');
  }, [lobbyMatch, reportLobbyLive]);

  const togglePause = useCallback(() => {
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
      setWebglError('Unable to launch 3D WebGL darts renderer.');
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
    scene.background = new THREE.Color(0x060b18);
    scene.fog = new THREE.FogExp2(0x060b18, 0.045);

    const camera = new THREE.PerspectiveCamera(44, VIEW_W / VIEW_H, 0.1, 40);
    camera.position.set(0, 0.05, 5.25);
    camera.lookAt(0, 0, 0);

    let pmrem: THREE.PMREMGenerator | null = null;
    let envTex: THREE.Texture | null = null;
    if (!isSoftwareGl) {
      pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
    }

    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, isSoftwareGl ? 1.5 : 1.0);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfef3c7, isSoftwareGl ? 2.1 : 1.85);
    keyLight.position.set(1.8, 3.2, 4.5);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.15);
    rimLight.position.set(-2.5, -1.2, 3.2);
    scene.add(rimLight);

    // Pub Arena Wall + Recessed Oak Surround Cabinet
    const wall = new THREE.Mesh(
      new THREE.PlaneGeometry(16, 14),
      new THREE.MeshStandardMaterial({ color: 0x090f20, roughness: 0.85, metalness: 0.15 })
    );
    wall.position.set(0, 0, -0.35);
    scene.add(wall);

    const cabinet = new THREE.Group();
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b1f14, roughness: 0.65, metalness: 0.15 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3, metalness: 0.8 });

    const backBoard = new THREE.Mesh(new THREE.BoxGeometry(3.9, 3.9, 0.16), woodMat);
    backBoard.position.z = -0.22;
    cabinet.add(backBoard);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.08, 12, 48),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5, metalness: 0.45 })
    );
    trimRing.position.z = -0.05;
    cabinet.add(trimRing);

    const brassPlaque = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.04), brassMat);
    brassPlaque.position.set(0, 1.76, -0.1);
    cabinet.add(brassPlaque);

    const spotlightHood = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.26, 0.22, 16),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.25 })
    );
    spotlightHood.position.set(0, 1.98, 0.35);
    spotlightHood.rotation.x = 0.6;
    cabinet.add(spotlightHood);
    scene.add(cabinet);

    // 3D Sisal Dartboard Cylinder + Canvas Texture + Metallic Spider Rings
    const boardTex = createDartboardTexture();
    boardTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const boardSideMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const boardFaceMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.55, metalness: 0.1 });
    const boardMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.68, 1.68, 0.14, 48),
      [boardSideMat, boardFaceMat, boardSideMat]
    );
    boardMesh.rotation.x = Math.PI / 2;
    boardMesh.position.z = -0.07;
    scene.add(boardMesh);

    // Interactive 3D Laser Crosshair Guide
    const aimGroup = new THREE.Group();
    const lineMatX = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 });
    const lineMatY = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.88 });
    const vLaser = new THREE.Mesh(new THREE.BoxGeometry(0.025, 3.05, 0.015), lineMatX);
    const hLaser = new THREE.Mesh(new THREE.BoxGeometry(3.05, 0.025, 0.015), lineMatY);
    const reticleRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.08, 0.014, 10, 24),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    aimGroup.add(vLaser, hLaser, reticleRing);
    aimGroup.position.z = 0.05;
    scene.add(aimGroup);

    const activeDarts: DartFlight[] = [];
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

    const loop = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.04, Math.max(0.001, (now - last) / 1000));
      last = now;

      if (resetBoardFlagRef.current) {
        resetBoardFlagRef.current = false;
        while (activeDarts.length > 0) {
          const item = activeDarts.pop()!;
          scene.remove(item.mesh);
        }
      }

      if (isLobbyRef.current && oppLiveRef.current) {
        const ol = oppLiveRef.current;
        if (ol.y2 && ol.y2 > lastOppSeqRef.current) {
          lastOppSeqRef.current = ol.y2;
          pendingThrowsRef.current.push({
            x: ol.x / 100,
            y: ol.y / 100,
            flightColor: lobbyRoleRef.current === 'guest' ? 0x38bdf8 : 0xf43f5e,
          });
        }
      }

      while (pendingThrowsRef.current.length > 0) {
        const pt = pendingThrowsRef.current.shift()!;
        const dart = buildDartMesh(pt.flightColor ?? 0x38bdf8);
        dart.position.set(pt.x * 0.35, -1.4, 4.2);
        scene.add(dart);
        activeDarts.push({
          mesh: dart,
          startX: pt.x * 0.35,
          startY: -1.4,
          startZ: 4.2,
          endX: pt.x,
          endY: pt.y,
          endZ: 0.08,
          t: 0,
          dur: 0.24,
          done: false,
        });
      }

      if (stateRef.current === 'PLAYING') {
        elapsedRef.current += dt;
        const sw = sweepRef.current;
        const spd = 2.4 * diffRef.current.speedScale;
        sw.t += dt * spd;
        if (sw.phase === 'AIM_X') {
          sw.x = Math.sin(sw.t) * (BOARD_R * 0.96);
        } else {
          sw.y = Math.sin(sw.t * 1.15) * (BOARD_R * 0.96);
        }
      }

      const sw = sweepRef.current;
      vLaser.position.x = sw.phase === 'AIM_X' ? sw.x : sw.lockedX;
      lineMatX.opacity = sw.phase === 'AIM_X' ? 0.9 : 0.4;
      hLaser.visible = sw.phase === 'AIM_Y';
      hLaser.position.y = sw.y;
      reticleRing.visible = sw.phase === 'AIM_Y';
      reticleRing.position.set(sw.lockedX, sw.y, 0.02);

      // Animate thrown 3D darts arcing into the board
      for (const d of activeDarts) {
        if (!d.done) {
          d.t = Math.min(1, d.t + dt / d.dur);
          const arcLift = Math.sin(d.t * Math.PI) * 0.42;
          d.mesh.position.set(
            THREE.MathUtils.lerp(d.startX, d.endX, d.t),
            THREE.MathUtils.lerp(d.startY, d.endY, d.t) + arcLift,
            THREE.MathUtils.lerp(d.startZ, d.endZ, d.t)
          );
          d.mesh.rotation.x = (1 - d.t) * -0.28 + 0.04;
          if (d.t >= 1) {
            d.done = true;
            d.mesh.position.set(d.endX, d.endY, d.endZ);
            d.mesh.rotation.set(0.05, (Math.random() - 0.5) * 0.08, 0);
          }
        }
      }

      // Subtle cinematic camera breathing follow
      camera.position.x += ((sw.phase === 'AIM_X' ? sw.x : sw.lockedX) * 0.16 - camera.position.x) * Math.min(1, dt * 6);
      camera.lookAt(0, 0, 0);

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
      boardTex.dispose();
      if (envTex) envTex.dispose();
      if (pmrem) pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement);
    };
  }, [isStageMounted]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp') {
        e.preventDefault();
        handleAction();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleAction, togglePause]);

  return (
    <GameLayout
      gameId="dartsmaster"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : tournamentMatch ? score >= aiScore : score >= 220}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={<span className="font-mono text-xs font-bold text-sky-400">3D • Darts {dartsLeft}</span>}
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl relative">
          {webglError ? (
            <div className="w-[300px] h-[300px] sm:w-[340px] sm:h-[340px] rounded-xl bg-slate-950 flex flex-col items-center justify-center p-4 text-center gap-2">
              <p className="text-sm font-bold text-rose-400">{webglError}</p>
            </div>
          ) : (
            <div
              ref={mountRef}
              onPointerDown={handleAction}
              className="w-[300px] h-[300px] sm:w-[340px] sm:h-[340px] rounded-xl overflow-hidden bg-[#060B18] touch-none cursor-pointer"
            />
          )}
          {callout && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-slate-950 text-xs font-mono font-bold text-amber-400 border border-amber-500/30 pointer-events-none">
              {callout}
            </div>
          )}
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            handleAction();
          }}
          className="w-full max-w-[340px] min-h-[54px] rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 cursor-pointer touch-none select-none"
        >
          <Target className="w-4 h-4" />
          {phase === 'AIM_X' ? 'Lock Horizontal' : 'Lock Height & Throw 3D Dart'}
        </button>
      </div>
    </GameLayout>
  );
}
