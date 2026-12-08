import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { ParticleSystem } from '../../utils/particles';
import { sound } from '../../utils/sound';
import { ControlModeToggle, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 400;
const LANE_CENTERS = [76, 170, 264];

interface TrafficCar {
  lane: number;
  y: number;
  color: string;
  kind: 'car' | 'coin' | 'shield' | 'nitro';
}

interface SkidSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

const CAR_COLORS = ['#EF4444', '#F59E0B', '#A855F7', '#EC4899'];

export function TurboLaneGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const aiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffRef = useRef(
    getDifficultyConfig(tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty)
  );
  diffRef.current = getDifficultyConfig(
    tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty
  );
  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const lobbyMatchRef = useRef(lobbyMatch);
  lobbyMatchRef.current = lobbyMatch;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [shieldActive, setShieldActive] = useState(false);
  const [nitroActive, setNitroActive] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerLaneRef = useRef(1);
  const playerXRef = useRef(LANE_CENTERS[1]);
  const playerAngleRef = useRef(0);
  const aiCarRef = useRef({ lane: 1, x: LANE_CENTERS[1], angle: 0, alive: true, shield: 0, cooldown: 0 });
  const aiEntitiesRef = useRef<TrafficCar[]>([]);
  const aiSpawnTimerRef = useRef(0.75);
  const skidMarksRef = useRef<SkidSegment[]>([]);
  const entitiesRef = useRef<TrafficCar[]>([]);
  const particlesRef = useRef(new ParticleSystem());
  const shieldTimerRef = useRef(0);
  const nitroTimerRef = useRef(0);
  const powerUpCdRef = useRef(2.5);
  const scrollRef = useRef(0);
  const aiScrollRef = useRef(0);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const distAccumRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);
  const touchStartXRef = useRef<number | null>(null);
  const joySteerRef = useRef({ x: 0, cooldown: 0 });
  const oppInterpRef = useRef({ x: LANE_CENTERS[1], angle: 0, scroll: 0 });

  stateRef.current = gameState;

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    const won = scoreRef.current >= 250;
    haptics.error();
    sound.playExplosion();
    if (won) {
      sound.playWin();
      sound.playCrowdCheer('win');
    } else {
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'carrush',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
    });
    setRewardSummary(summary);
  }, [recordGameSession]);

  const shiftLane = useCallback((dir: -1 | 1) => {
    if (stateRef.current !== 'PLAYING') return;
    const next = Math.max(0, Math.min(2, playerLaneRef.current + dir));
    if (next !== playerLaneRef.current) {
      playerLaneRef.current = next;
      haptics.move();
      sound.playMove();
    }
  }, []);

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

    // Grass shoulders with scrolling roadside shrubs/lamps
    const grassGrad = ctx.createLinearGradient(0, 0, 0, H);
    grassGrad.addColorStop(0, '#043927');
    grassGrad.addColorStop(1, '#065F46');
    ctx.fillStyle = grassGrad;
    ctx.fillRect(0, 0, W, H);

    const roadOff = scrollRef.current % 80;
    for (let ry = roadOff - 80; ry < H + 40; ry += 80) {
      ctx.fillStyle = '#047857';
      ctx.beginPath();
      ctx.arc(15, ry + 14, 9, 0, Math.PI * 2);
      ctx.arc(W - 15, ry + 54, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
      ctx.beginPath();
      ctx.arc(24, ry + 40, 4, 0, Math.PI * 2);
      ctx.arc(W - 24, ry + 20, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Asphalt highway with surface sheen
    const roadGrad = ctx.createLinearGradient(30, 0, W - 30, 0);
    roadGrad.addColorStop(0, '#0F172A');
    roadGrad.addColorStop(0.5, '#1E293B');
    roadGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = roadGrad;
    ctx.fillRect(30, 0, W - 60, H);

    // Shoulder stripes
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(30, 0, 5, H);
    ctx.fillRect(W - 35, 0, 5, H);

    // Scrolling dashed lane dividers
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 18]);
    ctx.lineDashOffset = -(scrollRef.current % 40);
    ctx.beginPath();
    ctx.moveTo(123, 0);
    ctx.lineTo(123, H);
    ctx.moveTo(217, 0);
    ctx.lineTo(217, H);
    ctx.stroke();
    ctx.setLineDash([]);

    // Tire drift skid marks on asphalt
    for (const sk of skidMarksRef.current) {
      ctx.strokeStyle = `rgba(15, 23, 42, ${sk.alpha.toFixed(2)})`;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sk.x1, sk.y1);
      ctx.lineTo(sk.x2, sk.y2);
      ctx.stroke();
    }

    // Traffic & Distinct Pickups
    for (const e of entitiesRef.current) {
      const cx = LANE_CENTERS[e.lane];
      if (e.kind === 'coin') {
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(cx, e.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#713F12';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('$', cx, e.y + 0.5);
      } else if (e.kind === 'shield' || e.kind === 'nitro') {
        const isShield = e.kind === 'shield';
        ctx.save();
        ctx.translate(cx, e.y);
        ctx.fillStyle = isShield ? '#22D3EE' : '#F97316';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          if (i === 0) ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 13);
          else ctx.lineTo(Math.cos(a) * 13, Math.sin(a) * 13);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isShield ? 'S' : 'N', 0, 0.5);
        ctx.restore();
      } else {
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.roundRect(cx - 19, e.y - 28, 38, 56, 8);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(cx - 13, e.y - 12, 26, 16);
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(cx - 15, e.y + 22, 8, 5);
        ctx.fillRect(cx + 7, e.y + 22, 8, 5);
      }
    }

    // Player Car (with realistic drift yaw rotation + tire accents)
    const px = playerXRef.current;
    const py = H - 62;
    const pAngle = playerAngleRef.current;
    const isDrifting = Math.abs(pAngle) > 0.08;

    if (shieldTimerRef.current > 0) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(px, py, 34, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(pAngle);

    // Wheels
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-22, -20, 4, 12);
    ctx.fillRect(18, -20, 4, 12);
    ctx.fillRect(-22, 10, 4, 13);
    ctx.fillRect(18, 10, 4, 13);

    // Chassis
    ctx.fillStyle = '#2563EB';
    ctx.beginPath();
    ctx.roundRect(-19, -28, 38, 56, 9);
    ctx.fill();
    ctx.strokeStyle = isDrifting ? '#38BDF8' : '#93C5FD';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Windshield & racing stripe
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-3, -27, 6, 54);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-13, -14, 26, 15);

    // Headlights & glowing drift brake lights
    ctx.fillStyle = '#FDE047';
    ctx.fillRect(-15, -27, 8, 4);
    ctx.fillRect(7, -27, 8, 4);
    ctx.fillStyle = isDrifting ? '#FB7185' : '#DC2626';
    ctx.fillRect(-15, 24, 8, 4);
    ctx.fillRect(7, 24, 8, 4);

    // Exhaust / Nitro afterburner rocket flames
    const boostScale = nitroTimerRef.current > 0 ? 1.8 : 0.7;
    const fl = (9 + Math.random() * 5) * boostScale;
    for (const ex of [-10, 10]) {
      ctx.fillStyle = nitroTimerRef.current > 0 ? '#F97316' : '#38BDF8';
      ctx.beginPath();
      ctx.moveTo(ex - 3, 28);
      ctx.lineTo(ex + 3, 28);
      ctx.lineTo(ex, 28 + fl);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.beginPath();
      ctx.moveTo(ex - 1.5, 28);
      ctx.lineTo(ex + 1.5, 28);
      ctx.lineTo(ex, 28 + fl * 0.55);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    particlesRef.current.draw(ctx);

    // Draw Rival / AI Mini-Track on separate canvas during Tournament or Multiplayer Lobby
    const aiCanvas = aiCanvasRef.current;
    const activeLobby = lobbyMatchRef.current;
    if (aiCanvas && (isTourneyRef.current || activeLobby)) {
      const actx = aiCanvas.getContext('2d');
      if (actx) {
        if (aiCanvas.width !== W || aiCanvas.height !== H) {
          aiCanvas.width = W;
          aiCanvas.height = H;
        }
        actx.setTransform(1, 0, 0, 1, 0, 0);
        const isLobbyView = Boolean(activeLobby && !isTourneyRef.current);
        const oppIsHost = activeLobby?.role === 'guest';
        // Separate rival asphalt strip
        actx.fillStyle = isTourneyRef.current ? '#1E113A' : oppIsHost ? '#081833' : '#260B1D';
        actx.fillRect(0, 0, W, H);
        actx.fillStyle = '#0F172A';
        actx.fillRect(30, 0, W - 60, H);
        actx.fillStyle = isTourneyRef.current ? '#A855F7' : oppIsHost ? '#38BDF8' : '#FB7185';
        actx.fillRect(30, 0, 5, H);
        actx.fillRect(W - 35, 0, 5, H);

        actx.strokeStyle = 'rgba(255,255,255,0.45)';
        actx.lineWidth = 3;
        actx.setLineDash([22, 18]);
        const activeScroll = isLobbyView ? oppInterpRef.current.scroll : aiScrollRef.current;
        actx.lineDashOffset = -(activeScroll % 40);
        actx.beginPath();
        actx.moveTo(123, 0);
        actx.lineTo(123, H);
        actx.moveTo(217, 0);
        actx.lineTo(217, H);
        actx.stroke();
        actx.setLineDash([]);

        if (isTourneyRef.current) {
          for (const e of aiEntitiesRef.current) {
            const cx = LANE_CENTERS[e.lane];
            if (e.kind === 'coin') {
              actx.fillStyle = '#FACC15';
              actx.beginPath();
              actx.arc(cx, e.y, 11, 0, Math.PI * 2);
              actx.fill();
            } else if (e.kind === 'shield' || e.kind === 'nitro') {
              actx.fillStyle = e.kind === 'shield' ? '#22D3EE' : '#F97316';
              actx.beginPath();
              actx.arc(cx, e.y, 12, 0, Math.PI * 2);
              actx.fill();
            } else {
              actx.fillStyle = e.color;
              actx.beginPath();
              actx.roundRect(cx - 18, e.y - 26, 36, 52, 8);
              actx.fill();
            }
          }
          const ai = aiCarRef.current;
          if (ai.alive) {
            if (ai.shield > 0) {
              actx.strokeStyle = '#38BDF8';
              actx.lineWidth = 3;
              actx.beginPath();
              actx.arc(ai.x, H - 62, 32, 0, Math.PI * 2);
              actx.stroke();
            }
            actx.save();
            actx.translate(ai.x, H - 62);
            actx.rotate(ai.angle);
            actx.fillStyle = '#9333EA';
            actx.beginPath();
            actx.roundRect(-19, -28, 38, 56, 9);
            actx.fill();
            actx.strokeStyle = '#E9D5FF';
            actx.lineWidth = 2;
            actx.stroke();
            actx.fillStyle = '#0F172A';
            actx.fillRect(-13, -14, 26, 15);
            actx.restore();
          } else {
            actx.fillStyle = 'rgba(15,23,42,0.72)';
            actx.fillRect(0, 0, W, H);
            actx.fillStyle = '#FCA5A5';
            actx.font = 'bold 26px monospace';
            actx.textAlign = 'center';
            actx.fillText('CRASHED', W / 2, H / 2);
          }
        } else if (activeLobby) {
          const opp = oppInterpRef.current;
          const oppFx = activeLobby.opponentLive?.y ?? 0;
          const oppX = opp.x;
          if (oppFx === 1) {
            actx.strokeStyle = '#38BDF8';
            actx.lineWidth = 3;
            actx.beginPath();
            actx.arc(oppX, H - 62, 34, 0, Math.PI * 2);
            actx.stroke();
          }
          actx.save();
          actx.translate(oppX, H - 62);
          actx.rotate(opp.angle);
          actx.fillStyle = oppIsHost ? '#2563EB' : '#F43F5E';
          actx.beginPath();
          actx.roundRect(-19, -28, 38, 56, 9);
          actx.fill();
          actx.strokeStyle = oppIsHost ? '#BFDBFE' : '#FECDD3';
          actx.lineWidth = 2;
          actx.stroke();
          actx.fillStyle = '#0F172A';
          actx.fillRect(-13, -14, 26, 15);
          if (oppFx === 2) {
            actx.fillStyle = '#F97316';
            actx.fillRect(-10, 28, 6, 14);
            actx.fillRect(4, 28, 6, 14);
          }
          actx.restore();
          if (activeLobby.opponentFinished) {
            actx.fillStyle = 'rgba(15,23,42,0.68)';
            actx.fillRect(0, 0, W, H);
            actx.fillStyle = oppIsHost ? '#93C5FD' : '#FDA4AF';
            actx.font = 'bold 24px monospace';
            actx.textAlign = 'center';
            actx.fillText('FINISHED', W / 2, H / 2);
          }
        }
      }
    }
  }, []);

  const startGame = useCallback(() => {
    playerLaneRef.current = 1;
    playerXRef.current = LANE_CENTERS[1];
    playerAngleRef.current = 0;
    aiCarRef.current = { lane: 1, x: LANE_CENTERS[1], angle: 0, alive: true, shield: 0, cooldown: 0 };
    aiEntitiesRef.current = [];
    aiSpawnTimerRef.current = 0.75;
    skidMarksRef.current = [];
    entitiesRef.current = [];
    particlesRef.current.clear();
    shieldTimerRef.current = 0;
    nitroTimerRef.current = 0;
    powerUpCdRef.current = 2.5;
    scrollRef.current = 0;
    aiScrollRef.current = 0;
    oppInterpRef.current = { x: LANE_CENTERS[1], angle: 0, scroll: 0 };
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    distAccumRef.current = 0;
    setScore(0);
    setAiScore(0);
    setShieldActive(false);
    setNitroActive(false);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    haptics.tap();
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();
    let spawnTimer = 0.7;

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const diff = diffRef.current;
      const nitroMult = nitroTimerRef.current > 0 ? 1.48 : 1;
      const speed = (240 + Math.min(220, scoreRef.current * 0.45)) * diff.speedScale * nitroMult;
      scrollRef.current += speed * dt;
      aiScrollRef.current += speed * dt;
      distAccumRef.current += dt * (nitroTimerRef.current > 0 ? 20 : 10);
      if (distAccumRef.current >= 1) {
        const pts = Math.floor(distAccumRef.current);
        distAccumRef.current -= pts;
        scoreRef.current += pts;
        setScore(scoreRef.current);
        if (isTourneyRef.current && aiCarRef.current.alive) {
          aiScoreRef.current += pts;
          setAiScore(aiScoreRef.current);
        }
      }

      if (shieldTimerRef.current > 0) {
        shieldTimerRef.current = Math.max(0, shieldTimerRef.current - dt);
        if (shieldTimerRef.current === 0) setShieldActive(false);
      }
      if (nitroTimerRef.current > 0) {
        nitroTimerRef.current = Math.max(0, nitroTimerRef.current - dt);
        if (nitroTimerRef.current === 0) setNitroActive(false);
      }
      if (powerUpCdRef.current > 0) {
        powerUpCdRef.current = Math.max(0, powerUpCdRef.current - dt);
      }

      // Joystick lane steering
      if (joySteerRef.current.cooldown > 0) {
        joySteerRef.current.cooldown = Math.max(0, joySteerRef.current.cooldown - dt);
      }
      if (Math.abs(joySteerRef.current.x) < 0.22) {
        joySteerRef.current.cooldown = 0;
      } else if (joySteerRef.current.cooldown === 0) {
        if (joySteerRef.current.x < -0.4) {
          shiftLane(-1);
          joySteerRef.current.cooldown = 0.24;
        } else if (joySteerRef.current.x > 0.4) {
          shiftLane(1);
          joySteerRef.current.cooldown = 0.24;
        }
      }

      // Player lateral steering & drift physics
      const targetX = LANE_CENTERS[playerLaneRef.current];
      const prevPx = playerXRef.current;
      playerXRef.current += (targetX - playerXRef.current) * Math.min(1, dt * 13);
      const latVel = (playerXRef.current - prevPx) / (dt || 0.016);
      const targetAngle = Math.max(-0.42, Math.min(0.42, latVel * 0.00125));
      playerAngleRef.current += (targetAngle - playerAngleRef.current) * Math.min(1, dt * 16);

      // Scroll and fade asphalt skid marks
      const py = H - 62;
      const updatedSkids: SkidSegment[] = [];
      for (const sk of skidMarksRef.current) {
        sk.y1 += speed * dt;
        sk.y2 += speed * dt;
        sk.alpha -= dt * 0.85;
        if (sk.alpha > 0.04 && sk.y1 < H + 40) updatedSkids.push(sk);
      }

      if (Math.abs(playerAngleRef.current) > 0.075) {
        const cos = Math.cos(playerAngleRef.current);
        const sin = Math.sin(playerAngleRef.current);
        for (const side of [-14, 14]) {
          const rx = playerXRef.current + side * cos - 22 * sin;
          const ry = py + side * sin + 22 * cos;
          updatedSkids.push({
            x1: rx,
            y1: ry,
            x2: rx - latVel * dt * 0.6,
            y2: ry + 8,
            alpha: 0.42,
          });
          if (Math.random() < 0.72) {
            particlesRef.current.trail(rx, ry, '#CBD5E1', 3.4);
          }
        }
      } else if (Math.random() < 0.4) {
        particlesRef.current.trail(playerXRef.current, H - 30, '#38BDF8', 2.2);
      }
      skidMarksRef.current = updatedSkids.slice(-70);

      // Independent AI Mini-Track Simulation during Tournament Match
      const ai = aiCarRef.current;
      if (isTourneyRef.current && ai.alive) {
        if (ai.shield > 0) ai.shield = Math.max(0, ai.shield - dt);
        if (ai.cooldown > 0) ai.cooldown = Math.max(0, ai.cooldown - dt);
        aiSpawnTimerRef.current -= dt;
        if (aiSpawnTimerRef.current <= 0) {
          aiSpawnTimerRef.current = Math.max(0.45, (0.95 - aiScoreRef.current * 0.0007) / diff.spawnScale);
          const aiRoll = Math.random();
          const aLane = Math.floor(Math.random() * 3);
          if (aiRoll < 0.22) {
            aiEntitiesRef.current.push({ lane: aLane, y: -36, color: '#FACC15', kind: 'coin' });
          } else if (aiRoll < 0.28) {
            aiEntitiesRef.current.push({ lane: aLane, y: -36, color: '#38BDF8', kind: 'shield' });
          } else {
            aiEntitiesRef.current.push({
              lane: aLane,
              y: -40,
              color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
              kind: 'car',
            });
          }
        }
        const aiSpd = (235 + Math.min(200, aiScoreRef.current * 0.4)) * diff.speedScale;
        const nextAiEnt: TrafficCar[] = [];
        const ay = H - 62;
        if (ai.cooldown <= 0) {
          const hazardInLane = (lane: number) =>
            aiEntitiesRef.current.some(
              (e) => e.kind === 'car' && e.lane === lane && e.y > ay - 195 && e.y < ay + 30
            );
          if (hazardInLane(ai.lane) && Math.random() < 0.35 + diff.aiSmartness * 0.6) {
            const safeLanes = [0, 1, 2].filter((l) => l !== ai.lane && !hazardInLane(l));
            if (safeLanes.length > 0) {
              ai.lane = safeLanes[Math.floor(Math.random() * safeLanes.length)];
              ai.cooldown = 0.24;
            }
          }
        }
        const prevAx = ai.x;
        ai.x += (LANE_CENTERS[ai.lane] - ai.x) * Math.min(1, dt * 13);
        const aiLatVel = (ai.x - prevAx) / (dt || 0.016);
        ai.angle += (Math.max(-0.38, Math.min(0.38, aiLatVel * 0.0012)) - ai.angle) * Math.min(1, dt * 15);

        for (const e of aiEntitiesRef.current) {
          e.y += aiSpd * dt;
          const ex = LANE_CENTERS[e.lane];
          if (Math.abs(ai.x - ex) < 28 && Math.abs(ay - e.y) < (e.kind === 'car' ? 46 : 32)) {
            if (e.kind === 'coin') {
              aiScoreRef.current += 25;
              setAiScore(aiScoreRef.current);
              continue;
            }
            if (e.kind === 'shield' || e.kind === 'nitro') {
              ai.shield = 5;
              continue;
            }
            if (ai.shield > 0) {
              ai.shield = 0;
              continue;
            }
            ai.alive = false;
            continue;
          }
          if (e.y < H + 60) nextAiEnt.push(e);
        }
        aiEntitiesRef.current = nextAiEnt;
      }

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = Math.max(0.4, (0.92 - scoreRef.current * 0.0008) / diff.spawnScale);
        const roll = Math.random();
        const targetPlayerLane = Math.random() < diff.aiSmartness * 0.45;
        const lane = targetPlayerLane
          ? playerLaneRef.current
          : Math.floor(Math.random() * 3);
        const activePowerUps = entitiesRef.current.filter(
          (e) => e.kind === 'shield' || e.kind === 'nitro'
        ).length;

        if (roll < 0.24) {
          entitiesRef.current.push({ lane, y: -36, color: '#FACC15', kind: 'coin' });
        } else if (
          activePowerUps < 2 &&
          powerUpCdRef.current <= 0 &&
          roll < 0.24 + 0.075 * diff.powerUpRateScale
        ) {
          const kind = Math.random() < 0.55 ? 'shield' : 'nitro';
          entitiesRef.current.push({
            lane,
            y: -36,
            color: kind === 'shield' ? '#38BDF8' : '#F97316',
            kind,
          });
          powerUpCdRef.current = 4.8 / Math.max(0.65, diff.powerUpRateScale);
        } else {
          entitiesRef.current.push({
            lane,
            y: -40,
            color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
            kind: 'car',
          });
        }
      }

      const next: TrafficCar[] = [];
      for (const e of entitiesRef.current) {
        e.y += speed * dt;
        const ex = LANE_CENTERS[e.lane];
        const hitX = Math.abs(playerXRef.current - ex) < 30;
        const hitY = Math.abs(py - e.y) < (e.kind === 'car' ? 48 : 34);

        if (hitX && hitY) {
          if (e.kind === 'coin') {
            const pts = nitroTimerRef.current > 0 ? 50 : 25;
            scoreRef.current += pts;
            setScore(scoreRef.current);
            haptics.score();
            particlesRef.current.burst(ex, e.y, '#FACC15', 10, 120, 0);
            particlesRef.current.popup(ex, e.y - 10, `+${pts}`, '#FDE047');
            sound.playScore();
            continue;
          }
          if (e.kind === 'shield') {
            shieldTimerRef.current = 6 * diff.powerUpDurationScale;
            setShieldActive(true);
            haptics.powerUp();
            particlesRef.current.burst(ex, e.y, '#38BDF8', 12, 130, 0);
            particlesRef.current.popup(ex, e.y - 10, 'SHIELD!', '#7DD3FC');
            sound.playPowerUp();
            continue;
          }
          if (e.kind === 'nitro') {
            nitroTimerRef.current = 4.2 * diff.powerUpDurationScale;
            setNitroActive(true);
            haptics.powerUp();
            particlesRef.current.burst(ex, e.y, '#F97316', 14, 150, 0);
            particlesRef.current.popup(ex, e.y - 10, 'NITRO 2X!', '#FDBA74');
            sound.playPowerUp();
            continue;
          }
          if (nitroTimerRef.current > 0) {
            haptics.impact();
            particlesRef.current.burst(ex, e.y, '#F97316', 16, 160, 0);
            sound.playBreak();
            continue;
          }
          if (shieldTimerRef.current > 0) {
            shieldTimerRef.current = 0;
            setShieldActive(false);
            haptics.impact();
            particlesRef.current.burst(ex, e.y, '#EF4444', 16, 160, 0);
            sound.playExplosion();
            continue;
          }
          particlesRef.current.burst(playerXRef.current, py, '#EF4444', 20, 170, 0);
          finishGame();
          return;
        }
        if (e.y < H + 60) next.push(e);
      }
      entitiesRef.current = next;

      if (lobbyMatchRef.current) {
        const opp = oppInterpRef.current;
        const oppLive = lobbyMatchRef.current.opponentLive;
        const oppLane = Math.max(0, Math.min(2, Math.round(oppLive?.x ?? 1)));
        const targetOppX = LANE_CENTERS[oppLane];
        const prevOppX = opp.x;
        opp.x += (targetOppX - opp.x) * Math.min(1, dt * 16);
        const oppTargetAng = Math.max(-0.22, Math.min(0.22, ((opp.x - prevOppX) / Math.max(dt, 0.008)) * 0.00055));
        opp.angle += (oppTargetAng - opp.angle) * Math.min(1, dt * 14);
        if (!lobbyMatchRef.current.opponentFinished) {
          opp.scroll += Math.max(240, oppLive?.s ?? 320) * dt;
        }

        reportLobbyLive({
          x: playerLaneRef.current,
          y: shieldTimerRef.current > 0 ? 1 : nitroTimerRef.current > 0 ? 2 : 0,
          s: Math.round(speed),
          t: Math.floor((Date.now() - startTimeRef.current) / 1000),
        });
      }

      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, reportLobbyLive, shiftLane]);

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
        shiftLane(-1);
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        shiftLane(1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shiftLane, togglePause]);

  return (
    <GameLayout
      gameId="carrush"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={score >= 250}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3">
          {nitroActive && (
            <div className="text-center">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Nitro</p>
              <p className="font-mono text-sm font-bold text-orange-400">2X</p>
            </div>
          )}
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Shield</p>
            <p className={`font-mono text-sm font-bold ${shieldActive ? 'text-sky-400' : 'text-slate-400'}`}>
              {shieldActive ? 'ACTIVE' : 'OFF'}
            </p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-lg flex flex-col items-center gap-3">
        <div className="flex items-start justify-center gap-2 sm:gap-3 min-h-0 shrink">
          <div
            className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl touch-none"
            onTouchStart={(e) => {
              touchStartXRef.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchStartXRef.current === null) return;
              const dx = e.changedTouches[0].clientX - touchStartXRef.current;
              touchStartXRef.current = null;
              if (Math.abs(dx) > 20) shiftLane(dx > 0 ? 1 : -1);
            }}
          >
            <canvas
              ref={canvasRef}
              className={`block rounded-xl aspect-[340/400] w-auto h-auto max-h-[calc(100dvh-250px)] ${
                tournamentMatch ? 'max-w-[228px] sm:max-w-[290px]' : 'max-w-[340px]'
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
                  {tournamentMatch ? 'AI LANE' : lobbyMatch?.opponentName ?? 'VS'}
                </span>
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
              </div>
              <canvas
                ref={aiCanvasRef}
                className={`ai-mini-canvas block w-[88px] h-[104px] sm:w-[116px] sm:h-[136px] rounded-lg border ${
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
                <span>{tournamentMatch ? (aiCarRef.current.alive ? 'LIVE' : 'OUT') : 'LIVE'}</span>
                <span>
                  {tournamentMatch
                    ? aiCarRef.current.shield > 0
                      ? 'SHIELD'
                      : 'RACING'
                    : lobbyMatch?.opponentLive?.s
                      ? `${lobbyMatch.opponentLive.s}`
                      : '--'}
                </span>
              </div>
            </div>
          )}
        </div>

        {settings.controlMode === 'joystick' ? (
          <div className="w-full max-w-[340px] flex items-center justify-between gap-3">
            <VirtualJoystick
              axis="horizontal"
              size={120}
              label="Steer Lanes"
              onChange={(v) => {
                joySteerRef.current.x = v.x;
              }}
            />
            <ControlModeToggle compact />
          </div>
        ) : (
          <div className="w-full max-w-[340px] flex flex-col gap-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Controls
              </span>
              <ControlModeToggle compact />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  shiftLane(-1);
                }}
                className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center gap-2 font-display font-bold text-sm cursor-pointer touch-none select-none"
              >
                <ArrowLeft className="w-5 h-5" />
                Left Lane
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault();
                  shiftLane(1);
                }}
                className="min-h-[54px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center gap-2 font-display font-bold text-sm cursor-pointer touch-none select-none"
              >
                Right Lane
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
