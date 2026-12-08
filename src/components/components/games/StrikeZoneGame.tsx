import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, CircleDot } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { ParticleSystem } from '../../utils/particles';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';

const W = 340;
const H = 390;
const TOTAL_FRAMES = 5;

interface Pin {
  x: number;
  y: number;
  standing: boolean;
  vx: number;
  vy: number;
}

function createPins(centerX = W / 2): Pin[] {
  const pins: Pin[] = [];
  const rows = [1, 2, 3, 4];
  const baseY = 92;
  for (let r = 0; r < rows.length; r++) {
    const count = rows[r];
    const spacing = 22;
    const startX = centerX - ((count - 1) * spacing) / 2;
    for (let c = 0; c < count; c++) {
      pins.push({
        x: startX + c * spacing,
        y: baseY - r * 17,
        standing: true,
        vx: 0,
        vy: 0,
      });
    }
  }
  return pins;
}

function getPinsMask(pins: Pin[]): number {
  let mask = 0;
  for (let i = 0; i < pins.length && i < 10; i++) {
    if (pins[i].standing) mask |= 1 << i;
  }
  return mask;
}

export function StrikeZoneGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffRef = useRef(
    getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty)
  );
  diffRef.current = getDifficultyConfig(
    lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty
  );
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const isTourneyRef = useRef(Boolean(tournamentMatch) && !lobbyMatch);
  isTourneyRef.current = Boolean(tournamentMatch) && !lobbyMatch;
  const isTwinLanesRef = useRef(Boolean(tournamentMatch) || Boolean(lobbyMatch));
  isTwinLanesRef.current = Boolean(tournamentMatch) || Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const lastLivePushRef = useRef(0);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [frame, setFrame] = useState(1);
  const [ballNum, setBallNum] = useState<1 | 2>(1);
  const [banner, setBanner] = useState<string | null>(null);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const bowlerXRef = useRef(W / 2);
  const hookRef = useRef(0);
  const hookDirRef = useRef(1);
  const pinsRef = useRef<Pin[]>(createPins());
  const ballRef = useRef({ x: W / 2, y: H - 46, vx: 0, vy: 0, hook: 0, rolling: false });

  const aiLaneCenter = 250;
  const playerLaneCenter = isTwinLanesRef.current ? 90 : W / 2;
  const aiPinsRef = useRef<Pin[]>(createPins(aiLaneCenter));
  const aiBallRef = useRef({
    x: aiLaneCenter,
    y: H - 46,
    vx: 0,
    vy: 0,
    hook: 0,
    rolling: false,
    waitTimer: 0.9,
    ballNum: 1 as 1 | 2,
    frame: 1,
  });
  const particlesRef = useRef(new ParticleSystem());

  const frameRef = useRef(1);
  const ballNumRef = useRef<1 | 2>(1);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const waitTimerRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const finishGame = useCallback(() => {
    if (sessionRecordedRef.current) return;
    sessionRecordedRef.current = true;
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: 500,
          y: H - 46,
          x2: getPinsMask(pinsRef.current),
          y2: frameRef.current,
          p: 0,
          t: scoreRef.current,
        },
        true
      );
    }
    const won = scoreRef.current >= 60;
    if (won) {
      haptics.win();
      sound.playCrowdCheer('win');
    } else {
      haptics.error();
      sound.playGameOver();
    }
    setGameState('GAME_OVER');
    const summary = recordGameSession({
      gameId: 'bowling',
      score: scoreRef.current,
      won,
      durationSeconds: (Date.now() - startTimeRef.current) / 1000,
    });
    setRewardSummary(summary);
  }, [recordGameSession, reportLobbyLive]);

  const rollBall = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    const b = ballRef.current;
    if (b.rolling || waitTimerRef.current > 0) return;

    b.rolling = true;
    b.x = bowlerXRef.current;
    b.y = H - 46;
    b.vx = hookRef.current * 45;
    b.vy = -345;
    b.hook = hookRef.current * -160;
    haptics.tap();
    sound.playMove();
    if (isLobbyRef.current) {
      reportLobbyLive(
        {
          x: Math.round(b.x - playerLaneCenter + 500),
          y: Math.round(b.y),
          x2: getPinsMask(pinsRef.current),
          y2: frameRef.current,
          p: 1,
          t: scoreRef.current,
        },
        true
      );
    }
  }, [playerLaneCenter, reportLobbyLive]);

  const moveLane = useCallback((dir: number) => {
    if (stateRef.current !== 'PLAYING' || ballRef.current.rolling) return;
    const minX = isTwinLanesRef.current ? 36 : 92;
    const maxX = isTwinLanesRef.current ? 144 : W - 92;
    bowlerXRef.current = Math.max(minX, Math.min(maxX, bowlerXRef.current + dir * 12));
    haptics.move();
    sound.playMove();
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

    // Alley backdrop
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, W, H);

    const twinLanes = isTwinLanesRef.current;
    const amRedBowl = isLobbyRef.current && lobbyRoleRef.current === 'guest';
    const myBallColor = isLobbyRef.current ? (amRedBowl ? '#F43F5E' : '#38BDF8') : '#6366F1';
    const oppBallColor = isLobbyRef.current ? (amRedBowl ? '#38BDF8' : '#F43F5E') : '#A855F7';

    if (twinLanes) {
      // Twin Lanes (Left = Local Player, Right = Lobby Opponent or AI Rival)
      const drawLaneBg = (laneX: number, laneW: number, label: string, color: string) => {
        ctx.fillStyle = '#1E293B';
        ctx.fillRect(laneX - 10, 22, 10, H - 44);
        ctx.fillRect(laneX + laneW, 22, 10, H - 44);
        const wood = ctx.createLinearGradient(0, 0, 0, H);
        wood.addColorStop(0, '#D97706');
        wood.addColorStop(1, '#FDE68A');
        ctx.fillStyle = wood;
        ctx.fillRect(laneX, 22, laneW, H - 44);
        ctx.strokeStyle = 'rgba(120, 53, 15, 0.18)';
        ctx.lineWidth = 1;
        for (let x = laneX + 16; x < laneX + laneW; x += 16) {
          ctx.beginPath();
          ctx.moveTo(x, 22);
          ctx.lineTo(x, H - 22);
          ctx.stroke();
        }
        ctx.fillStyle = color;
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, laneX + laneW / 2, 15);
      };
      drawLaneBg(
        24,
        132,
        isLobbyRef.current ? (amRedBowl ? 'YOU (RED)' : 'YOU (BLUE)') : 'YOU',
        isLobbyRef.current ? (amRedBowl ? '#FDA4AF' : '#93C5FD') : '#93C5FD'
      );
      drawLaneBg(
        184,
        132,
        isLobbyRef.current ? (amRedBowl ? 'HOST (BLUE)' : 'RIVAL (RED)') : 'AI RIVAL',
        isLobbyRef.current ? (amRedBowl ? '#93C5FD' : '#FDA4AF') : '#E9D5FF'
      );
    } else {
      // Gutters
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(68, 22, 18, H - 44);
      ctx.fillRect(W - 86, 22, 18, H - 44);

      // Wood lane
      const wood = ctx.createLinearGradient(0, 0, 0, H);
      wood.addColorStop(0, '#D97706');
      wood.addColorStop(1, '#FDE68A');
      ctx.fillStyle = wood;
      ctx.fillRect(86, 22, W - 172, H - 44);

      // Lane planks
      ctx.strokeStyle = 'rgba(120, 53, 15, 0.18)';
      ctx.lineWidth = 1;
      for (let x = 104; x < W - 86; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, 22);
        ctx.lineTo(x, H - 22);
        ctx.stroke();
      }
    }

    // Pins (Player)
    for (const pin of pinsRef.current) {
      ctx.save();
      ctx.globalAlpha = pin.standing ? 1 : 0.35;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(pin.x, pin.y, twinLanes ? 6.5 : 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // Pins & Ball (Right Lane: Lobby Opponent or AI)
    if (twinLanes) {
      for (const pin of aiPinsRef.current) {
        ctx.save();
        ctx.globalAlpha = pin.standing ? 1 : 0.35;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = oppBallColor;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
      const ab = aiBallRef.current;
      ctx.fillStyle = oppBallColor;
      ctx.beginPath();
      ctx.arc(ab.x, ab.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Aim & hook meter
    const b = ballRef.current;
    if (!b.rolling && waitTimerRef.current <= 0) {
      ctx.strokeStyle = 'rgba(99, 102, 241, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(bowlerXRef.current, H - 46);
      ctx.quadraticCurveTo(
        bowlerXRef.current + hookRef.current * 36,
        H / 2,
        bowlerXRef.current - hookRef.current * 20,
        75
      );
      ctx.stroke();
      ctx.setLineDash([]);

      // Hook bar
      const barX = twinLanes ? 22 : 70;
      const barW = twinLanes ? 136 : W - 140;
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.beginPath();
      ctx.roundRect(barX, H - 16, barW, 8, 4);
      ctx.fill();
      const markerX = barX + barW / 2 + hookRef.current * ((barW - 12) / 2);
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(markerX, H - 12, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    particlesRef.current.draw(ctx);

    // Bowling ball (Player)
    const bx = b.rolling ? b.x : bowlerXRef.current;
    const by = b.rolling ? b.y : H - 46;
    ctx.fillStyle = myBallColor;
    ctx.beginPath();
    ctx.arc(bx, by, twinLanes ? 12 : 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#E0E7FF';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(bx - 3.5, by - 3.5, 2, 0, Math.PI * 2);
    ctx.arc(bx + 2.5, by - 3.5, 2, 0, Math.PI * 2);
    ctx.arc(bx, by + 2, 2, 0, Math.PI * 2);
    ctx.fill();
  }, []);

  const startGame = useCallback(() => {
    const pCenter = isTwinLanesRef.current ? 90 : W / 2;
    bowlerXRef.current = pCenter;
    hookRef.current = 0;
    pinsRef.current = createPins(pCenter);
    ballRef.current = { x: pCenter, y: H - 46, vx: 0, vy: 0, hook: 0, rolling: false };
    aiPinsRef.current = createPins(aiLaneCenter);
    aiBallRef.current = {
      x: aiLaneCenter,
      y: H - 46,
      vx: 0,
      vy: 0,
      hook: 0,
      rolling: false,
      waitTimer: 0.85,
      ballNum: 1,
      frame: 1,
    };
    frameRef.current = 1;
    ballNumRef.current = 1;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    lastLivePushRef.current = 0;
    waitTimerRef.current = 0;
    particlesRef.current.clear();
    setFrame(1);
    setBallNum(1);
    setScore(0);
    setAiScore(0);
    setBanner(null);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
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

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      const twinLanes = isTwinLanesRef.current;

      if (waitTimerRef.current > 0) {
        waitTimerRef.current -= dt;
        if (waitTimerRef.current <= 0) {
          setBanner(null);
          const remaining = pinsRef.current.filter((p) => p.standing).length;
          if (remaining === 0 || ballNumRef.current === 2) {
            if (frameRef.current >= TOTAL_FRAMES) {
              finishGame();
              return;
            }
            frameRef.current += 1;
            ballNumRef.current = 1;
            pinsRef.current = createPins(playerLaneCenter);
          } else {
            ballNumRef.current = 2;
          }
          setFrame(frameRef.current);
          setBallNum(ballNumRef.current);
          ballRef.current = { x: bowlerXRef.current, y: H - 46, vx: 0, vy: 0, hook: 0, rolling: false };
          if (isLobbyRef.current) {
            reportLobbyLive(
              {
                x: Math.round(bowlerXRef.current - playerLaneCenter + 500),
                y: H - 46,
                x2: getPinsMask(pinsRef.current),
                y2: frameRef.current,
                p: 0,
                t: scoreRef.current,
              },
              true
            );
          }
        }
      } else if (!ballRef.current.rolling) {
        hookRef.current += hookDirRef.current * 1.5 * diffRef.current.speedScale * dt;
        if (hookRef.current >= 1) {
          hookRef.current = 1;
          hookDirRef.current = -1;
        } else if (hookRef.current <= -1) {
          hookRef.current = -1;
          hookDirRef.current = 1;
        }
      } else {
        const b = ballRef.current;
        const laneMin = twinLanes ? 24 : 86;
        const laneMax = twinLanes ? 156 : W - 86;
        const SUBSTEPS = 3;
        const subDt = dt / SUBSTEPS;

        for (let s = 0; s < SUBSTEPS && b.rolling; s++) {
          b.vx += b.hook * subDt;
          b.x += b.vx * subDt;
          b.y += b.vy * subDt;

          if (b.x < laneMin || b.x > laneMax) {
            b.vx = 0;
          }

          // Pin collisions
          for (const pin of pinsRef.current) {
            if (!pin.standing) continue;
            if (Math.hypot(b.x - pin.x, b.y - pin.y) < 22) {
              pin.standing = false;
              pin.vx = (pin.x - b.x) * 10 + (Math.random() - 0.5) * 80;
              pin.vy = -120;
              scoreRef.current += 10;
              setScore(scoreRef.current);
              particlesRef.current.burst(pin.x, pin.y, '#FFFFFF', 6, 110, 0);
              haptics.impact();
              sound.playStrike();

              const chainOdds = Math.max(0.58, 0.86 - diffRef.current.aiSmartness * 0.28);
              for (const other of pinsRef.current) {
                if (other.standing && Math.hypot(other.x - pin.x, other.y - pin.y) < 26) {
                  if (Math.random() < chainOdds) {
                    other.standing = false;
                    other.vx = (other.x - pin.x) * 8;
                    other.vy = -100;
                    scoreRef.current += 10;
                    setScore(scoreRef.current);
                    particlesRef.current.burst(other.x, other.y, '#FFFFFF', 5, 90, 0);
                  }
                }
              }
            }
          }

          if (b.y < 16) {
            b.rolling = false;
            const standing = pinsRef.current.filter((p) => p.standing).length;
            if (standing === 0 && ballNumRef.current === 1) {
              scoreRef.current += 25;
              setScore(scoreRef.current);
              particlesRef.current.confetti(playerLaneCenter, 70, 26);
              haptics.win();
              sound.playCrowdCheer('goal');
              setBanner('STRIKE! +25');
            } else if (standing === 0) {
              scoreRef.current += 12;
              setScore(scoreRef.current);
              particlesRef.current.confetti(playerLaneCenter, 70, 18);
              haptics.win();
              sound.playCrowdCheer('goal');
              setBanner('SPARE! +12');
            } else {
              setBanner(`${10 - standing} PINS`);
            }
            waitTimerRef.current = 0.95;
            break;
          }
        }

        if (b.rolling) {
          particlesRef.current.trail(b.x, b.y, '#818CF8', 3);
        }

        for (const pin of pinsRef.current) {
          if (!pin.standing) {
            pin.x += pin.vx * dt;
            pin.y += pin.vy * dt;
          }
        }
      }

      // Twin-Lane Opponent (Lobby Live Sync OR Tournament AI)
      if (isLobbyRef.current) {
        const opp = oppLiveRef.current;
        if (opp) {
          const targetX = Math.max(198, Math.min(302, aiLaneCenter + (opp.x - 500)));
          aiBallRef.current.x += (targetX - aiBallRef.current.x) * Math.min(1, dt * 16);
          aiBallRef.current.y += (opp.y - aiBallRef.current.y) * Math.min(1, dt * 16);
          const mask = opp.x2 ?? 1023;
          for (let i = 0; i < aiPinsRef.current.length && i < 10; i++) {
            aiPinsRef.current[i].standing = (mask & (1 << i)) !== 0;
          }
        }
        if (ballRef.current.rolling && now - lastLivePushRef.current > 85) {
          lastLivePushRef.current = now;
          reportLobbyLive({
            x: Math.round(ballRef.current.x - playerLaneCenter + 500),
            y: Math.round(ballRef.current.y),
            x2: getPinsMask(pinsRef.current),
            y2: frameRef.current,
            p: 1,
            t: scoreRef.current,
          });
        }
      } else if (isTourneyRef.current) {
        const ab = aiBallRef.current;
        const smart = diffRef.current.aiSmartness;
        if (ab.frame <= TOTAL_FRAMES) {
          if (!ab.rolling) {
            ab.waitTimer -= dt;
            if (ab.waitTimer <= 0) {
              const standing = aiPinsRef.current.filter((p) => p.standing);
              const targetX = standing.length > 0 ? standing[0].x : aiLaneCenter;
              const aimErr = (1 - smart) * (Math.random() * 44 - 22);
              ab.x = Math.max(198, Math.min(302, targetX + aimErr));
              ab.y = H - 46;
              ab.vx = (Math.random() * 2 - 1) * (1 - smart) * 35;
              ab.vy = -335;
              ab.hook = -ab.vx * 1.4;
              ab.rolling = true;
            }
          } else {
            const SUBSTEPS = 3;
            const subDt = dt / SUBSTEPS;
            for (let s = 0; s < SUBSTEPS && ab.rolling; s++) {
              ab.vx += ab.hook * subDt;
              ab.x += ab.vx * subDt;
              ab.y += ab.vy * subDt;
              if (ab.x < 184 || ab.x > 316) ab.vx = 0;

              for (const pin of aiPinsRef.current) {
                if (!pin.standing) continue;
                if (Math.hypot(ab.x - pin.x, ab.y - pin.y) < 20) {
                  pin.standing = false;
                  pin.vx = (pin.x - ab.x) * 9;
                  pin.vy = -110;
                  aiScoreRef.current += 10;
                  setAiScore(aiScoreRef.current);
                  particlesRef.current.burst(pin.x, pin.y, '#C084FC', 5, 90, 0);
                  for (const other of aiPinsRef.current) {
                    if (other.standing && Math.hypot(other.x - pin.x, other.y - pin.y) < 26) {
                      if (Math.random() < 0.55 + smart * 0.35) {
                        other.standing = false;
                        other.vx = (other.x - pin.x) * 8;
                        other.vy = -95;
                        aiScoreRef.current += 10;
                        setAiScore(aiScoreRef.current);
                      }
                    }
                  }
                }
              }
              if (ab.y < 16) {
                ab.rolling = false;
                const rem = aiPinsRef.current.filter((p) => p.standing).length;
                if (rem === 0 && ab.ballNum === 1) {
                  aiScoreRef.current += 25;
                  setAiScore(aiScoreRef.current);
                  particlesRef.current.popup(aiLaneCenter, 65, 'AI STRIKE!', '#E9D5FF');
                } else if (rem === 0) {
                  aiScoreRef.current += 12;
                  setAiScore(aiScoreRef.current);
                  particlesRef.current.popup(aiLaneCenter, 65, 'AI SPARE!', '#E9D5FF');
                }
                if (rem === 0 || ab.ballNum === 2) {
                  ab.frame += 1;
                  ab.ballNum = 1;
                  if (ab.frame <= TOTAL_FRAMES) aiPinsRef.current = createPins(aiLaneCenter);
                } else {
                  ab.ballNum = 2;
                }
                ab.x = aiLaneCenter;
                ab.y = H - 46;
                ab.waitTimer = 1.15 - smart * 0.35;
                break;
              }
            }
            if (ab.rolling) particlesRef.current.trail(ab.x, ab.y, '#C084FC', 2.5);
            for (const pin of aiPinsRef.current) {
              if (!pin.standing) {
                pin.x += pin.vx * dt;
                pin.y += pin.vy * dt;
              }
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
  }, [draw, finishGame, gameState, playerLaneCenter, reportLobbyLive]);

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
        moveLane(-1);
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        moveLane(1);
      } else if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        rollBall();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moveLane, rollBall, togglePause]);

  return (
    <GameLayout
      gameId="bowling"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      won={score >= 60}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Frame</p>
            <p className="font-mono text-base font-bold tabular-nums">
              {frame}/{TOTAL_FRAMES}
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Ball</p>
            <p className="font-mono text-base font-bold tabular-nums">{ballNum}</p>
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="relative rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              e.preventDefault();
              rollBall();
            }}
            className="block w-[306px] h-[351px] sm:w-[340px] sm:h-[390px] rounded-xl touch-none cursor-pointer"
          />
          {banner && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="px-5 py-2 rounded-2xl bg-slate-950/85 border border-indigo-400/50 font-display text-2xl font-extrabold text-white shadow-2xl animate-arcade-pop">
                {banner}
              </span>
            </div>
          )}
        </div>

        <div className="w-full max-w-[340px] grid grid-cols-4 gap-2 touch-none">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              moveLane(-1);
            }}
            className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-indigo-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
            aria-label="Move bowler left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              rollBall();
            }}
            className="col-span-2 min-h-[52px] rounded-2xl bg-indigo-600 hover:bg-indigo-500 active:scale-95 text-white font-display font-bold text-base flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 cursor-pointer touch-none select-none"
          >
            <CircleDot className="w-5 h-5" />
            Bowl
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              moveLane(1);
            }}
            className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-indigo-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
            aria-label="Move bowler right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </GameLayout>
  );
}
