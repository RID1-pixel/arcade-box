import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ArrowLeft, ArrowRight, ArrowUp, Heart, Shield, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const VIEW_W = 340;
const VIEW_H = 400;
const LANE_X = [-2.35, 0, 2.35] as const;
const MAX_ACTIVE_OBJS = 34;
const ARCH_COUNT = 12;
const TOWER_COUNT = 18;
const STREAK_COUNT = 24;

type TrackItemKind = 'barricade' | 'hurdle' | 'cell' | 'shield' | 'ramp';

interface TrackObject {
  active: boolean;
  kind: TrackItemKind;
  lane: number;
  z: number;
  passed: boolean;
  mesh: THREE.Group;
}

function createRoadTexture(): THREE.CanvasTexture {
  const cvs = document.createElement('canvas');
  cvs.width = 256;
  cvs.height = 512;
  const ctx = cvs.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#070C1D';
    ctx.fillRect(0, 0, 256, 512);

    // Metallic mag-rail deck lanes
    ctx.fillStyle = '#0D1736';
    ctx.fillRect(10, 0, 68, 512);
    ctx.fillRect(94, 0, 68, 512);
    ctx.fillRect(178, 0, 68, 512);

    // Subtle transverse panel ribs
    ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
    for (let y = 0; y < 512; y += 32) {
      ctx.fillRect(10, y, 236, 2);
    }

    // Glowing cyan lane separators
    ctx.fillStyle = 'rgba(56, 189, 248, 0.8)';
    for (let y = 0; y < 512; y += 64) {
      ctx.fillRect(83, y + 6, 4, 38);
      ctx.fillRect(169, y + 6, 4, 38);
    }

    // Center speed chevrons
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.42)';
    ctx.lineWidth = 3;
    for (const cx of [44, 128, 212]) {
      for (let y = 32; y < 512; y += 128) {
        ctx.beginPath();
        ctx.moveTo(cx - 14, y + 12);
        ctx.lineTo(cx, y);
        ctx.lineTo(cx + 14, y + 12);
        ctx.stroke();
      }
    }

    // Outer neon curb rails
    ctx.fillStyle = '#38BDF8';
    ctx.fillRect(0, 0, 7, 512);
    ctx.fillRect(249, 0, 7, 512);
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(1, 0, 2, 512);
    ctx.fillRect(253, 0, 2, 512);
  }
  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPlayerCraft(): {
  root: THREE.Group;
  shieldMesh: THREE.Mesh;
  leftFlame: THREE.Mesh;
  rightFlame: THREE.Mesh;
} {
  const root = new THREE.Group();

  const hullMat = new THREE.MeshStandardMaterial({
    color: 0x2563eb,
    metalness: 0.82,
    roughness: 0.2,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.78,
    roughness: 0.28,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    metalness: 0.12,
    roughness: 0.06,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x22d3ee,
    emissive: 0x06b6d4,
    emissiveIntensity: 2.5,
    roughness: 0.15,
  });

  // Main sculpted fuselage
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, 2.0), hullMat);
  body.position.set(0, 0.32, 0);
  root.add(body);

  // Twin side air intakes
  const intakeGeo = new THREE.BoxGeometry(0.18, 0.2, 1.05);
  const intakeL = new THREE.Mesh(intakeGeo, wingMat);
  intakeL.position.set(-0.42, 0.3, -0.1);
  const intakeR = intakeL.clone();
  intakeR.position.set(0.42, 0.3, -0.1);
  root.add(intakeL, intakeR);

  // Needle nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.96, 6), hullMat);
  nose.rotation.x = -Math.PI / 2;
  nose.rotation.z = Math.PI / 6;
  nose.position.set(0, 0.3, -1.44);
  root.add(nose);

  // Swept wing blades + glowing wingtip stabilizers
  const leftWing = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.07, 0.82), wingMat);
  leftWing.position.set(-0.78, 0.26, 0.26);
  leftWing.rotation.y = 0.28;
  leftWing.rotation.z = -0.09;
  root.add(leftWing);

  const rightWing = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.07, 0.82), wingMat);
  rightWing.position.set(0.78, 0.26, 0.26);
  rightWing.rotation.y = -0.28;
  rightWing.rotation.z = 0.09;
  root.add(rightWing);

  const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.56), glowMat);
  tipL.position.set(-1.24, 0.34, 0.42);
  tipL.rotation.z = 0.22;
  const tipR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.32, 0.56), glowMat);
  tipR.position.set(1.24, 0.34, 0.42);
  tipR.rotation.z = -0.22;
  root.add(tipL, tipR);

  // Cockpit canopy
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10), canopyMat);
  canopy.scale.set(0.88, 0.52, 1.72);
  canopy.position.set(0, 0.48, -0.22);
  root.add(canopy);

  // Twin engine bells & thruster flames
  const flameGeo = new THREE.ConeGeometry(0.15, 0.72, 8);
  const flameMat = new THREE.MeshStandardMaterial({
    color: 0x67e8f9,
    emissive: 0x38bdf8,
    emissiveIntensity: 3.2,
    transparent: true,
    opacity: 0.9,
  });

  const leftBell = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.46, 10), wingMat);
  leftBell.rotation.x = Math.PI / 2;
  leftBell.position.set(-0.28, 0.32, 0.98);
  root.add(leftBell);

  const rightBell = leftBell.clone();
  rightBell.position.set(0.28, 0.32, 0.98);
  root.add(rightBell);

  const leftFlame = new THREE.Mesh(flameGeo, flameMat);
  leftFlame.rotation.x = Math.PI / 2;
  leftFlame.position.set(-0.28, 0.32, 1.52);
  root.add(leftFlame);

  const rightFlame = new THREE.Mesh(flameGeo, flameMat);
  rightFlame.rotation.x = Math.PI / 2;
  rightFlame.position.set(0.28, 0.32, 1.52);
  root.add(rightFlame);

  // Under-chassis hover strip
  const underGlow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.05, 1.25), glowMat);
  underGlow.position.set(0, 0.16, 0);
  root.add(underGlow);

  // Shield Bubble
  const shieldMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.42, 18, 14),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.9,
      transparent: true,
      opacity: 0.26,
      wireframe: true,
    })
  );
  shieldMesh.position.set(0, 0.4, 0);
  shieldMesh.visible = false;
  root.add(shieldMesh);

  return { root, shieldMesh, leftFlame, rightFlame };
}

function buildObstacleGroup(kind: TrackItemKind): THREE.Group {
  const grp = new THREE.Group();
  if (kind === 'barricade') {
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.22, 0.92),
      new THREE.MeshStandardMaterial({ color: 0x7f1d1d, metalness: 0.72, roughness: 0.28 })
    );
    body.position.y = 0.62;
    grp.add(body);

    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.56, 0.22, 0.98),
      new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0xef4444,
        emissiveIntensity: 2.3,
      })
    );
    stripe.position.y = 0.88;
    const stripeLow = stripe.clone();
    stripeLow.position.y = 0.34;
    grp.add(stripe, stripeLow);
  } else if (kind === 'hurdle') {
    const postMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.85, roughness: 0.25 });
    const leftP = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.24), postMat);
    leftP.position.set(-0.78, 0.31, 0);
    const rightP = leftP.clone();
    rightP.position.set(0.78, 0.31, 0);
    const laser = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 1.56, 10),
      new THREE.MeshStandardMaterial({
        color: 0xfb923c,
        emissive: 0xf97316,
        emissiveIntensity: 2.8,
      })
    );
    laser.rotation.z = Math.PI / 2;
    laser.position.y = 0.44;
    grp.add(leftP, rightP, laser);
  } else if (kind === 'ramp') {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(1.48, 0.18, 1.9),
      new THREE.MeshStandardMaterial({
        color: 0x059669,
        emissive: 0x10b981,
        emissiveIntensity: 1.5,
        metalness: 0.4,
        roughness: 0.25,
      })
    );
    pad.rotation.x = 0.18;
    pad.position.y = 0.18;
    const chev = new THREE.Mesh(
      new THREE.BoxGeometry(1.12, 0.08, 0.9),
      new THREE.MeshStandardMaterial({
        color: 0x6ee7b7,
        emissive: 0x34d399,
        emissiveIntensity: 2.6,
      })
    );
    chev.rotation.x = 0.18;
    chev.position.y = 0.28;
    grp.add(pad, chev);
  } else if (kind === 'cell') {
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xeab308,
        emissiveIntensity: 2.0,
        metalness: 0.55,
        roughness: 0.18,
      })
    );
    crystal.position.y = 0.68;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.035, 6, 18),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    halo.position.y = 0.68;
    grp.add(crystal, halo);
  } else {
    const orb = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.42, 1),
      new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x06b6d4,
        emissiveIntensity: 2.2,
        metalness: 0.35,
        roughness: 0.15,
      })
    );
    orb.position.y = 0.68;
    grp.add(orb);
  }
  return grp;
}

export function Hypertrack3DGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch } = useApp();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const diffCfg = getDifficultyConfig(
    tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty
  );
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [meters, setMeters] = useState(0);
  const [speedKmh, setSpeedKmh] = useState(240);
  const [hearts, setHearts] = useState(1);
  const [nitro, setNitro] = useState(40);
  const [nitroActive, setNitroActive] = useState(false);
  const [shieldActive, setShieldActive] = useState(false);
  const [combo, setCombo] = useState(1);
  const [callout, setCallout] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const stateRef = useRef<PlayState>('TITLE_MENU');
  stateRef.current = gameState;
  const isStageMounted = gameState !== 'TITLE_MENU';

  const laneRef = useRef(1);
  const playerXRef = useRef(0);
  const playerYRef = useRef(0);
  const playerVyRef = useRef(0);
  const rollRef = useRef(0);

  const scoreRef = useRef(0);
  const metersRef = useRef(0);
  const heartsRef = useRef(1);
  const nitroRef = useRef(40);
  const nitroTimerRef = useRef(0);
  const shieldTimerRef = useRef(0);
  const invulnRef = useRef(0);
  const comboRef = useRef(1);
  const comboTimerRef = useRef(0);
  const shakeRef = useRef(0);
  const calloutTimerRef = useRef(0);
  const spawnCdRef = useRef(0.7);
  const elapsedRef = useRef(0);
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const poolRef = useRef<TrackObject[]>([]);

  const showBanner = useCallback((txt: string) => {
    setCallout(txt);
    calloutTimerRef.current = 1.05;
  }, []);

  const shiftLane = useCallback((dir: -1 | 1) => {
    if (stateRef.current !== 'PLAYING') return;
    const next = Math.max(0, Math.min(2, laneRef.current + dir));
    if (next !== laneRef.current) {
      laneRef.current = next;
      sound.playMove();
      haptics.move();
    }
  }, []);

  const triggerJump = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (playerYRef.current <= 0.05) {
      playerVyRef.current = 11.8;
      sound.playJump();
      haptics.tap();
    }
  }, []);

  const triggerSlamDown = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (playerYRef.current > 0.25) {
      playerVyRef.current = -18;
      sound.playMove();
    }
  }, []);

  const triggerNitro = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (nitroRef.current >= 50 && nitroTimerRef.current <= 0) {
      nitroRef.current = Math.max(0, nitroRef.current - 50);
      nitroTimerRef.current = 3.4;
      setNitro(nitroRef.current);
      setNitroActive(true);
      showBanner('HYPER NITRO!');
      sound.playPowerUp();
      haptics.powerUp();
    }
  }, [showBanner]);

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    setScore(scoreRef.current);
    setMeters(Math.floor(metersRef.current));
    const won = scoreRef.current >= 420;
    if (won) {
      sound.playCrowdCheer('win');
      haptics.win();
    } else {
      sound.playGameOver();
      haptics.error();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'hypertrack',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const startGame = useCallback(() => {
    laneRef.current = 1;
    playerXRef.current = 0;
    playerYRef.current = 0;
    playerVyRef.current = 0;
    rollRef.current = 0;

    scoreRef.current = 0;
    metersRef.current = 0;
    heartsRef.current = 1;
    nitroRef.current = 50;
    nitroTimerRef.current = 0;
    shieldTimerRef.current = 0;
    invulnRef.current = 0.8;
    comboRef.current = 1;
    comboTimerRef.current = 0;
    shakeRef.current = 0;
    calloutTimerRef.current = 0;
    spawnCdRef.current = 0.55;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();

    for (const item of poolRef.current) {
      item.active = false;
      item.mesh.visible = false;
    }

    setScore(0);
    setMeters(0);
    setSpeedKmh(240);
    setHearts(1);
    setNitro(50);
    setNitroActive(false);
    setShieldActive(false);
    setCombo(1);
    setCallout(null);
    setRewardSummary(null);
    sound.playTap();
    haptics.tap();
    setGameState('PLAYING');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'));
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        shiftLane(-1);
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        shiftLane(1);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'z' || e.key === 'Z') {
        e.preventDefault();
        triggerJump();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        triggerSlamDown();
      } else if (e.key === 'x' || e.key === 'X') {
        e.preventDefault();
        triggerNitro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shiftLane, triggerJump, triggerNitro, triggerSlamDown]);

  // Main Three.js setup & 60fps loop — runs once GameLayout mounts the active stage
  useEffect(() => {
    if (!isStageMounted) return;
    const container = mountRef.current;
    if (!container) return;

    // Probe WebGL & software rasterizer before creating the main renderer
    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!probeGl) {
      setWebglError('3D WebGL context is unavailable on this browser.');
      return;
    }
    const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
    const glRendererStr = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
    const isSoftwareGl = /swiftshader|llvmpipe|software/i.test(glRendererStr);
    probeGl.getExtension('WEBGL_lose_context')?.loseContext();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('Unable to start 3D WebGL renderer.');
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
    renderer.domElement.style.borderRadius = '14px';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setWebglError('3D graphics context interrupted. Tap Restart to resume.');
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x060b1c);
    scene.fog = new THREE.FogExp2(0x060b1c, 0.017);

    const camera = new THREE.PerspectiveCamera(62, VIEW_W / VIEW_H, 0.1, 140);
    camera.position.set(0, 3.6, 6.8);
    camera.lookAt(0, 1.0, -14);

    let pmrem: THREE.PMREMGenerator | null = null;
    let envTex: THREE.Texture | null = null;
    if (!isSoftwareGl) {
      pmrem = new THREE.PMREMGenerator(renderer);
      envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
    }

    const hemi = new THREE.HemisphereLight(0x7dd3fc, 0x1e1b4b, isSoftwareGl ? 1.45 : 1.05);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfef3c7, isSoftwareGl ? 2.1 : 1.8);
    keyLight.position.set(8, 16, 12);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.2);
    rimLight.position.set(-10, 6, -20);
    scene.add(rimLight);

    // Track surface with animated scrolling texture
    const roadTex = createRoadTexture();
    roadTex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const roadGeo = new THREE.PlaneGeometry(8.2, 130);
    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.45,
      metalness: 0.35,
    });
    const road = new THREE.Mesh(roadGeo, roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -52);
    scene.add(road);

    // Distant synthwave horizon sun + glow halo + cyber mountains
    const sunMesh = new THREE.Mesh(
      new THREE.CircleGeometry(14, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.3, fog: false })
    );
    sunMesh.position.set(0, 12, -98);
    scene.add(sunMesh);

    const sunRing = new THREE.Mesh(
      new THREE.RingGeometry(15.2, 16.4, 32),
      new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.45, side: THREE.DoubleSide, fog: false })
    );
    sunRing.position.set(0, 12, -98);
    scene.add(sunRing);

    // Instanced overhead neon track arches
    const archGeo = new THREE.TorusGeometry(4.85, 0.09, 8, 24, Math.PI);
    const archMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x2563eb,
      emissiveIntensity: 1.9,
    });
    const archInst = new THREE.InstancedMesh(archGeo, archMat, ARCH_COUNT);
    archInst.frustumCulled = false;
    const archZ: number[] = [];
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ARCH_COUNT; i++) {
      archZ.push(-i * 10);
      dummy.position.set(0, 0, -i * 10);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      archInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(archInst);

    // Instanced side cyber-city towers + neon beacon crowns
    const towerGeo = new THREE.BoxGeometry(2.6, 1, 2.6);
    const towerMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.65,
      roughness: 0.45,
      metalness: 0.65,
    });
    const towerInst = new THREE.InstancedMesh(towerGeo, towerMat, TOWER_COUNT);
    towerInst.frustumCulled = false;
    const towerData: { x: number; h: number; z: number }[] = [];
    for (let i = 0; i < TOWER_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (8.5 + (i % 3) * 3.5);
      const h = 6 + (i % 5) * 4.5;
      const z = -Math.floor(i / 2) * 12;
      towerData.push({ x, h, z });
      dummy.position.set(x, h / 2 - 0.5, z);
      dummy.scale.set(1, h, 1);
      dummy.updateMatrix();
      towerInst.setMatrixAt(i, dummy.matrix);
    }
    scene.add(towerInst);

    // 3D Warp Speed-Streaks along tunnel edges
    const streakGeo = new THREE.BoxGeometry(0.06, 0.06, 3.2);
    const streakMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.5 });
    const streakInst = new THREE.InstancedMesh(streakGeo, streakMat, STREAK_COUNT);
    streakInst.frustumCulled = false;
    const streakData = Array.from({ length: STREAK_COUNT }, (_, i) => ({
      x: (i % 2 === 0 ? -1 : 1) * (4.4 + (i % 4) * 1.1),
      y: 0.8 + (i % 5) * 1.15,
      z: -i * 4.5,
    }));
    scene.add(streakInst);

    // Player hover-craft
    const craft = buildPlayerCraft();
    scene.add(craft.root);

    // Pre-allocated track object pool (includes turbo launch ramps)
    const kinds: TrackItemKind[] = ['barricade', 'hurdle', 'cell', 'shield', 'ramp'];
    const pool: TrackObject[] = [];
    for (let i = 0; i < MAX_ACTIVE_OBJS; i++) {
      const kind = kinds[i % kinds.length];
      const mesh = buildObstacleGroup(kind);
      mesh.visible = false;
      scene.add(mesh);
      pool.push({ active: false, kind, lane: 1, z: -100, passed: false, mesh });
    }
    poolRef.current = pool;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const glCtx = renderer.getContext() as WebGL2RenderingContext;
    const hasSync = isSoftwareGl && typeof glCtx.fenceSync === 'function';
    let disposed = false;
    let raf = 0;
    let syncTimer = 0;
    let last = performance.now();
    let lastHudSync = 0;

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      if (!hasSync) {
        raf = requestAnimationFrame(cb);
        return;
      }
      const fence = glCtx.fenceSync(glCtx.SYNC_GPU_COMMANDS_COMPLETE, 0);
      glCtx.flush();
      const pollFence = () => {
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
          syncTimer = window.setTimeout(pollFence, 2);
        }
      };
      syncTimer = window.setTimeout(pollFence, 2);
    };

    const loop = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const playing = stateRef.current === 'PLAYING';
      const cfg = diffRef.current;

      if (playing) {
        elapsedRef.current += dt;
        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt * 3.5);
        if (calloutTimerRef.current > 0) {
          calloutTimerRef.current = Math.max(0, calloutTimerRef.current - dt);
          if (calloutTimerRef.current === 0) setCallout(null);
        }
        if (comboTimerRef.current > 0) {
          comboTimerRef.current = Math.max(0, comboTimerRef.current - dt);
          if (comboTimerRef.current === 0 && comboRef.current > 1) {
            comboRef.current = 1;
            setCombo(1);
          }
        }
        if (shieldTimerRef.current > 0) {
          shieldTimerRef.current = Math.max(0, shieldTimerRef.current - dt);
          if (shieldTimerRef.current <= 0) setShieldActive(false);
        }
        if (nitroTimerRef.current > 0) {
          nitroTimerRef.current = Math.max(0, nitroTimerRef.current - dt);
          if (nitroTimerRef.current <= 0) setNitroActive(false);
        }
      }

      const boostMult = nitroTimerRef.current > 0 ? 1.58 : 1;
      const forwardSpeed = playing
        ? (29 + Math.min(24, elapsedRef.current * 0.5)) * cfg.speedScale * boostMult
        : 10;

      // Dynamic Sector Color Pulse every 500m
      const sector = Math.floor(metersRef.current / 500) % 3;
      archMat.emissive.setHex(sector === 0 ? 0x2563eb : sector === 1 ? 0x7c3aed : 0x059669);

      // Scroll road texture & instanced arches/towers/speed-streaks
      roadTex.offset.y -= forwardSpeed * dt * 0.085;
      for (let i = 0; i < ARCH_COUNT; i++) {
        archZ[i] += forwardSpeed * dt;
        if (archZ[i] > 12) archZ[i] -= ARCH_COUNT * 10;
        dummy.position.set(0, 0, archZ[i]);
        dummy.scale.set(1, 1, 1);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        archInst.setMatrixAt(i, dummy.matrix);
      }
      archInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < TOWER_COUNT; i++) {
        const td = towerData[i];
        td.z += forwardSpeed * dt;
        if (td.z > 14) td.z -= (TOWER_COUNT / 2) * 12;
        dummy.position.set(td.x, td.h / 2 - 0.5, td.z);
        dummy.scale.set(1, td.h, 1);
        dummy.updateMatrix();
        towerInst.setMatrixAt(i, dummy.matrix);
      }
      towerInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < STREAK_COUNT; i++) {
        const st = streakData[i];
        st.z += forwardSpeed * (nitroTimerRef.current > 0 ? 1.85 : 1.25) * dt;
        if (st.z > 10) st.z -= STREAK_COUNT * 4.5;
        dummy.position.set(st.x, st.y, st.z);
        dummy.scale.set(1, 1, nitroTimerRef.current > 0 ? 1.8 : 1);
        dummy.updateMatrix();
        streakInst.setMatrixAt(i, dummy.matrix);
      }
      streakInst.instanceMatrix.needsUpdate = true;

      // Update player craft motion + jump + camera bank/FOV/shake
      const targetX = LANE_X[laneRef.current];
      const dx = targetX - playerXRef.current;
      playerXRef.current += dx * Math.min(1, dt * 16);
      rollRef.current += (Math.max(-0.42, Math.min(0.42, -dx * 0.2)) - rollRef.current) * Math.min(1, dt * 14);

      if (playerYRef.current > 0 || playerVyRef.current > 0) {
        playerVyRef.current -= 28 * dt;
        playerYRef.current += playerVyRef.current * dt;
        if (playerYRef.current <= 0) {
          playerYRef.current = 0;
          playerVyRef.current = 0;
        }
      }

      const hoverBob = Math.sin(now * 0.008) * 0.07;
      craft.root.position.set(playerXRef.current, playerYRef.current + hoverBob, 2.2);
      craft.root.rotation.z = rollRef.current;
      craft.root.rotation.x = Math.min(0.3, playerVyRef.current * 0.025);
      const blinkHide = invulnRef.current > 0 && Math.floor(elapsedRef.current * 14) % 2 === 0;
      craft.root.visible = !blinkHide;
      craft.shieldMesh.visible = shieldTimerRef.current > 0;
      craft.shieldMesh.rotation.y += dt * 1.8;

      const flameLen = (nitroTimerRef.current > 0 ? 1.95 : 1.05) + Math.sin(now * 0.04) * 0.18;
      craft.leftFlame.scale.set(1, flameLen, 1);
      craft.rightFlame.scale.set(1, flameLen, 1);

      const targetFov = nitroTimerRef.current > 0 ? 72 : 62;
      if (Math.abs(camera.fov - targetFov) > 0.1) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
        camera.updateProjectionMatrix();
      }
      const shakeAmt = shakeRef.current * 0.16;
      camera.position.x += (playerXRef.current * 0.44 - camera.position.x) * Math.min(1, dt * 10);
      camera.position.y = 3.6 + (shakeAmt > 0 ? (Math.random() - 0.5) * shakeAmt : 0);
      camera.rotation.z = rollRef.current * 0.14;

      if (playing) {
        metersRef.current += forwardSpeed * dt;
        scoreRef.current += Math.round(dt * 14 * boostMult);
        if (now - lastHudSync >= 85) {
          lastHudSync = now;
          setMeters(Math.floor(metersRef.current));
          setScore(scoreRef.current);
          setSpeedKmh(Math.round(forwardSpeed * 9.5));
        }

        // Spawn patterns cleanly from inactive pool items
        spawnCdRef.current -= dt;
        if (spawnCdRef.current <= 0) {
          spawnCdRef.current = Math.max(0.35, 0.74 / cfg.spawnScale);
          const pickLane = Math.floor(Math.random() * 3);
          const r = Math.random();
          const wantKind: TrackItemKind =
            r < 0.28 ? 'barricade' : r < 0.48 ? 'hurdle' : r < 0.62 ? 'ramp' : r < 0.91 ? 'cell' : 'shield';
          const slot = pool.find((p) => !p.active && p.kind === wantKind);
          if (slot) {
            slot.active = true;
            slot.lane = pickLane;
            slot.z = -96;
            slot.passed = false;
            slot.mesh.position.set(LANE_X[pickLane], 0, -96);
            slot.mesh.visible = true;
          }
          if (elapsedRef.current > 8 && wantKind !== 'shield' && Math.random() < 0.46) {
            const altLane = (pickLane + 1) % 3;
            const secondKind: TrackItemKind = Math.random() < 0.45 ? 'hurdle' : 'cell';
            const slot2 = pool.find((p) => !p.active && p.kind === secondKind && p !== slot);
            if (slot2) {
              slot2.active = true;
              slot2.lane = altLane;
              slot2.z = -96;
              slot2.passed = false;
              slot2.mesh.position.set(LANE_X[altLane], 0, -96);
              slot2.mesh.visible = true;
            }
          }
        }

        // Advance & collide active track objects
        for (const obj of pool) {
          if (!obj.active) continue;
          obj.z += forwardSpeed * dt;
          // Nitro magnet gently pulls nearby energy cells into player's lane
          if (obj.kind === 'cell' && nitroTimerRef.current > 0 && obj.z > -16) {
            obj.mesh.position.x += (playerXRef.current - obj.mesh.position.x) * Math.min(1, dt * 8);
          } else {
            obj.mesh.position.x = LANE_X[obj.lane];
          }
          obj.mesh.position.z = obj.z;
          if (obj.kind === 'cell' || obj.kind === 'shield') {
            obj.mesh.rotation.y += dt * 3.0;
          }

          if (obj.z > 9) {
            obj.active = false;
            obj.mesh.visible = false;
            continue;
          }

          // Check player collision around z = 2.2
          const laneMatch = Math.abs(obj.mesh.position.x - playerXRef.current) < 0.96;
          if (!obj.passed && Math.abs(obj.z - 2.2) < 1.2 && laneMatch) {
            if (obj.kind === 'cell') {
              obj.passed = true;
              obj.active = false;
              obj.mesh.visible = false;
              comboRef.current = Math.min(4, comboRef.current + 1);
              comboTimerRef.current = 3.2;
              setCombo(comboRef.current);
              const pts = 25 * comboRef.current;
              scoreRef.current += pts;
              nitroRef.current = Math.min(100, nitroRef.current + 22);
              setScore(scoreRef.current);
              setNitro(nitroRef.current);
              if (comboRef.current >= 2) showBanner(`CHAIN x${comboRef.current}! +${pts}`);
              sound.playScore();
              haptics.score();
            } else if (obj.kind === 'shield') {
              obj.passed = true;
              obj.active = false;
              obj.mesh.visible = false;
              shieldTimerRef.current = 6.5 * cfg.powerUpDurationScale;
              setShieldActive(true);
              showBanner('ENERGY SHIELD!');
              sound.playPowerUp();
              haptics.powerUp();
            } else if (obj.kind === 'ramp') {
              obj.passed = true;
              playerVyRef.current = 13.6;
              nitroRef.current = Math.min(100, nitroRef.current + 18);
              scoreRef.current += 35;
              setScore(scoreRef.current);
              setNitro(nitroRef.current);
              showBanner('TURBO LAUNCH +35!');
              sound.playJump();
              haptics.powerUp();
            } else if (obj.kind === 'hurdle' && playerYRef.current > 0.65) {
              obj.passed = true;
              scoreRef.current += 30;
              setScore(scoreRef.current);
              showBanner('JUMP CLEAR +30!');
              sound.playScore();
            } else {
              obj.passed = true;
              if (nitroTimerRef.current > 0) {
                obj.active = false;
                obj.mesh.visible = false;
                scoreRef.current += 35;
                setScore(scoreRef.current);
                shakeRef.current = 0.35;
                showBanner('NITRO SMASH +35!');
                sound.playBreak();
                haptics.impact();
              } else if (invulnRef.current <= 0) {
                comboRef.current = 1;
                setCombo(1);
                if (shieldTimerRef.current > 0) {
                  shieldTimerRef.current = 0;
                  setShieldActive(false);
                  invulnRef.current = 0.9;
                  shakeRef.current = 0.4;
                  showBanner('SHIELD ABSORBED!');
                  sound.playBreak();
                  haptics.impact();
                } else {
                  heartsRef.current -= 1;
                  setHearts(heartsRef.current);
                  invulnRef.current = 1.15;
                  shakeRef.current = 0.85;
                  showBanner('HULL HIT!');
                  sound.playError();
                  haptics.error();
                  if (heartsRef.current <= 0) {
                    finishGame();
                  }
                }
              }
            }
          } else if (
            !obj.passed &&
            (obj.kind === 'barricade' || obj.kind === 'hurdle') &&
            Math.abs(obj.z - 2.2) < 0.7 &&
            Math.abs(obj.mesh.position.x - playerXRef.current) >= 1.1 &&
            Math.abs(obj.mesh.position.x - playerXRef.current) < 2.65
          ) {
            // Near-miss dodge bonus when passing right beside a barricade!
            obj.passed = true;
            scoreRef.current += 20;
            setScore(scoreRef.current);
            showBanner('NEAR MISS +20!');
            sound.playSwish();
          }
        }
      }

      renderer.render(scene, camera);
      afterDraw(loop);
    };

    raf = requestAnimationFrame(loop);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(syncTimer);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      poolRef.current = [];
      roadTex.dispose();
      roadGeo.dispose();
      roadMat.dispose();
      sunMesh.geometry.dispose();
      (sunMesh.material as THREE.Material).dispose();
      sunRing.geometry.dispose();
      (sunRing.material as THREE.Material).dispose();
      archGeo.dispose();
      archMat.dispose();
      towerGeo.dispose();
      towerMat.dispose();
      streakGeo.dispose();
      streakMat.dispose();
      envTex?.dispose();
      pmrem?.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, [isStageMounted, finishGame, showBanner]);

  return (
    <GameLayout
      gameId="hypertrack"
      gameState={gameState}
      score={score}
      gameScoreLabel={`${meters}m · ${speedKmh} km/h`}
      won={score >= 420}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={() => setGameState((s) => (s === 'PLAYING' ? 'PAUSED' : 'PLAYING'))}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-2.5 text-xs font-mono">
          <span className="text-sky-400 font-bold">{speedKmh} km/h</span>
          {shieldActive && <Shield className="w-3.5 h-3.5 text-cyan-400" />}
          <span className="flex items-center gap-1">
            <Heart
              className={`w-3.5 h-3.5 ${
                hearts > 0 ? 'text-rose-500 fill-rose-500' : 'text-slate-700'
              }`}
            />
            <span className="text-[11px] font-bold text-rose-400">1 LIFE</span>
          </span>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2 select-none">
        <div className="w-full max-w-[340px] flex items-center justify-between px-3 py-1.5 rounded-xl bg-slate-900 border border-blue-500/30 text-[11px] font-mono">
          <span className="text-sky-300 font-bold tabular-nums">
            {meters}m{combo > 1 ? ` · x${combo}` : ''}
          </span>
          <div className="flex items-center gap-2">
            <span className={nitroActive ? 'text-amber-300 font-bold' : 'text-slate-400'}>
              NITRO {Math.round(nitro)}%
            </span>
            <div className="w-16 h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  nitroActive ? 'bg-amber-400 animate-pulse' : 'bg-sky-500'
                }`}
                style={{ width: `${Math.min(100, nitro)}%` }}
              />
            </div>
          </div>
        </div>

        <div className="relative w-[306px] h-[360px] sm:w-[340px] sm:h-[400px] rounded-2xl border border-blue-500/40 bg-[#060B1C] shadow-xl overflow-hidden">
          <div
            ref={mountRef}
            onPointerDown={(e) => {
              touchStartRef.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerUp={(e) => {
              const st = touchStartRef.current;
              touchStartRef.current = null;
              if (!st) return;
              const dx = e.clientX - st.x;
              const dy = e.clientY - st.y;
              if (Math.abs(dy) > 24 && dy < 0 && Math.abs(dy) > Math.abs(dx)) {
                triggerJump();
              } else if (Math.abs(dy) > 24 && dy > 0 && Math.abs(dy) > Math.abs(dx)) {
                triggerSlamDown();
              } else if (Math.abs(dx) > 22) {
                shiftLane(dx > 0 ? 1 : -1);
              } else {
                const rect = e.currentTarget.getBoundingClientRect();
                const rx = e.clientX - rect.left;
                if (rx < rect.width * 0.36) shiftLane(-1);
                else if (rx > rect.width * 0.64) shiftLane(1);
                else triggerJump();
              }
            }}
            className="w-full h-full touch-none cursor-pointer"
          />
          {callout && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-lg bg-slate-950/90 border border-cyan-400/40 text-[11px] font-mono font-bold text-cyan-300 pointer-events-none whitespace-nowrap">
              {callout}
            </div>
          )}
          {webglError && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-5 text-center bg-[#060B1C]">
              <p className="font-display text-sm font-bold text-rose-400">{webglError}</p>
            </div>
          )}
        </div>

        <div className="w-full max-w-[340px] grid grid-cols-4 gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              shiftLane(-1);
            }}
            className="h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none"
            aria-label="Left Lane"
          >
            <ArrowLeft className="w-4 h-4" />
            Left
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerJump();
            }}
            className="h-12 rounded-xl bg-blue-600 active:scale-95 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none"
          >
            <ArrowUp className="w-4 h-4" />
            Jump (Z)
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerNitro();
            }}
            disabled={nitro < 50 && !nitroActive}
            className={`h-12 rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none ${
              nitro >= 50 || nitroActive
                ? 'bg-amber-500 text-slate-950 active:scale-95'
                : 'bg-slate-800 text-slate-500'
            }`}
          >
            <Zap className="w-4 h-4" />
            Boost (X)
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              shiftLane(1);
            }}
            className="h-12 rounded-xl bg-slate-800 active:bg-blue-600 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer touch-none"
            aria-label="Right Lane"
          >
            Right
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </GameLayout>
  );
}
