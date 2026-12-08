import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { HoldButton } from '../../utils/multiTouch';
import { ParticleSystem } from '../../utils/particles';
import { sound } from '../../utils/sound';
import { ControlModeToggle, JoystickVector, VirtualJoystick } from '../ui/VirtualJoystick';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 400;
const GOAL_W = 114;
const GOAL_X = (W - GOAL_W) / 2;
const MALLET_R = 20;
const PUCK_R = 11;
const WIN_GOALS = 7;

export function NeonHockeyGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(lobbyMatch?.difficulty ?? tournamentMatch?.difficulty ?? settings.difficulty);
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;
  const isLobbyRef = useRef(Boolean(lobbyMatch));
  isLobbyRef.current = Boolean(lobbyMatch);
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [playerGoals, setPlayerGoals] = useState(0);
  const [aiGoals, setAiGoals] = useState(0);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerRef = useRef({ x: W / 2, y: H - 55, vx: 0, vy: 0 });
  const aiRef = useRef({ x: W / 2, y: 55, vx: 0, vy: 0 });
  const puckRef = useRef({ x: W / 2, y: H / 2, vx: 90, vy: 130 });
  const particlesRef = useRef(new ParticleSystem());
  const dirsRef = useRef({ up: false, down: false, left: false, right: false });
  const joyVecRef = useRef<JoystickVector>({ x: 0, y: 0 });

  const playerGoalsRef = useRef(0);
  const aiGoalsRef = useRef(0);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);
  const guestTargetPuckRef = useRef({ x: W / 2, y: H / 2 });
  const guestTargetOppRef = useRef({ x: W / 2, y: 55 });

  stateRef.current = gameState;

  const oppLive = lobbyMatch?.opponentLive ?? null;
  const oppFinished = lobbyMatch?.opponentFinished ?? false;

  const resetRound = useCallback((towardPlayer: boolean) => {
    playerRef.current = { x: W / 2, y: H - 55, vx: 0, vy: 0 };
    aiRef.current = { x: W / 2, y: 55, vx: 0, vy: 0 };
    puckRef.current = {
      x: W / 2,
      y: H / 2,
      vx: (Math.random() > 0.5 ? 1 : -1) * 75,
      vy: towardPlayer ? 150 : -150,
    };
  }, []);

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      sound.playWhistle();
      if (won) sound.playCrowdCheer('win');
      else sound.playGameOver();
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'airhockey',
        score: scoreRef.current,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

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

    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#070B16');
    bg.addColorStop(0.5, '#0B132B');
    bg.addColorStop(1, '#070B16');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const iceGlow = ctx.createRadialGradient(W / 2, H / 2, 16, W / 2, H / 2, W * 0.7);
    iceGlow.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
    iceGlow.addColorStop(0.65, 'rgba(14, 165, 233, 0.04)');
    iceGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = iceGlow;
    ctx.fillRect(0, 0, W, H);

    // Rink border & center line
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, W - 20, H - 20, 22);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(236, 72, 153, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(12, H / 2);
    ctx.lineTo(W - 12, H / 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 42, 0, Math.PI * 2);
    ctx.stroke();

    // Goal mouths (Blue = Host side, Red = Challenger side in Lobby)
    const amRed = isLobbyRef.current && lobbyRoleRef.current === 'guest';
    const bottomColor = amRed ? '#F43F5E' : '#38BDF8';
    const bottomInner = amRed ? '#881337' : '#0C4A6E';
    const topColor = amRed ? '#38BDF8' : '#F43F5E';
    const topInner = amRed ? '#0C4A6E' : '#881337';

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(GOAL_X, 6, GOAL_W, 10);
    ctx.fillRect(GOAL_X, H - 16, GOAL_W, 10);
    ctx.strokeStyle = topColor;
    ctx.lineWidth = 3;
    ctx.strokeRect(GOAL_X, 6, GOAL_W, 8);
    ctx.strokeStyle = bottomColor;
    ctx.strokeRect(GOAL_X, H - 14, GOAL_W, 8);

    particlesRef.current.draw(ctx);

    // Top Mallet (Opponent in Lobby, AI in Solo/Tourney)
    const ai = aiRef.current;
    ctx.fillStyle = topColor;
    ctx.beginPath();
    ctx.arc(ai.x, ai.y, MALLET_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = topInner;
    ctx.beginPath();
    ctx.arc(ai.x, ai.y, 8, 0, Math.PI * 2);
    ctx.fill();

    // Bottom Player Mallet
    const pl = playerRef.current;
    ctx.fillStyle = bottomColor;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, MALLET_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = bottomInner;
    ctx.beginPath();
    ctx.arc(pl.x, pl.y, 8, 0, Math.PI * 2);
    ctx.fill();

    // Puck
    const pk = puckRef.current;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(pk.x, pk.y, PUCK_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, []);

  const startGame = useCallback(() => {
    playerGoalsRef.current = 0;
    aiGoalsRef.current = 0;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    particlesRef.current.clear();
    resetRound(true);
    setPlayerGoals(0);
    setAiGoals(0);
    setScore(0);
    setAiScore(0);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    guestTargetPuckRef.current = { x: W / 2, y: H / 2 };
    guestTargetOppRef.current = { x: W / 2, y: 55 };
    sound.playWhistle();
    setGameState('PLAYING');
    if (lobbyMatch) {
      reportLobbyLive(
        {
          x: Math.round(W / 2),
          y: Math.round(H - 55),
          bx: Math.round(W / 2),
          by: Math.round(H / 2),
          x2: 0,
          y2: 0,
          p: 0,
          t: 0,
        },
        true
      );
    }
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive, resetRound]);

  // Sync incoming Host / Challenger live positions in Lobby Mode
  useEffect(() => {
    if (!lobbyMatch || stateRef.current !== 'PLAYING') return;
    if (lobbyMatch.role === 'guest' && oppLive) {
      guestTargetOppRef.current = {
        x: Math.max(12 + MALLET_R, Math.min(W - 12 - MALLET_R, W - oppLive.x)),
        y: Math.max(12 + MALLET_R, Math.min(H / 2 - MALLET_R, H - oppLive.y)),
      };
      if (oppLive.bx !== undefined && oppLive.by !== undefined) {
        guestTargetPuckRef.current = { x: W - oppLive.bx, y: H - oppLive.by };
      }
      const myGoals = Math.max(0, Math.round(oppLive.y2 ?? 0));
      const hostGoals = Math.max(0, Math.round(oppLive.x2 ?? 0));
      if (myGoals !== playerGoalsRef.current) {
        playerGoalsRef.current = myGoals;
        setPlayerGoals(myGoals);
        scoreRef.current = myGoals * 80 + (myGoals >= WIN_GOALS ? 150 : 0);
        setScore(scoreRef.current);
        particlesRef.current.confetti(W / 2, 24, 18);
        particlesRef.current.popup(W / 2, H / 2, 'GOAL! +80', '#F43F5E');
        sound.playCrowdCheer('goal');
        haptics.win();
      }
      if (hostGoals !== aiGoalsRef.current) {
        aiGoalsRef.current = hostGoals;
        setAiGoals(hostGoals);
        particlesRef.current.popup(W / 2, H / 2, 'HOST GOAL', '#38BDF8');
        sound.playError();
        haptics.error();
      }
      if (oppLive.p === 1 || myGoals >= WIN_GOALS || hostGoals >= WIN_GOALS) {
        scoreRef.current = myGoals * 80 + (myGoals >= WIN_GOALS ? 150 : 0);
        setScore(scoreRef.current);
        finishGame(myGoals >= hostGoals);
      }
    } else if (lobbyMatch.role === 'host' && oppFinished && playerGoalsRef.current < WIN_GOALS && aiGoalsRef.current < WIN_GOALS) {
      finishGame(playerGoalsRef.current >= aiGoalsRef.current);
    }
  }, [finishGame, lobbyMatch, oppFinished, oppLive]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();

    const RINK_PAD = 12;
    const CORNER_R = 22;
    const POST_R = 5;
    const SUBSTEPS = 4;

    const bouncePost = (px: number, py: number) => {
      const pk = puckRef.current;
      const dx = pk.x - px;
      const dy = pk.y - py;
      const dist = Math.hypot(dx, dy);
      const minDist = PUCK_R + POST_R;
      if (dist < minDist && dist > 0.0001) {
        const nx = dx / dist;
        const ny = dy / dist;
        pk.x = px + nx * (minDist + 0.5);
        pk.y = py + ny * (minDist + 0.5);
        const dot = pk.vx * nx + pk.vy * ny;
        if (dot < 0) {
          pk.vx -= 2 * dot * nx;
          pk.vy -= 2 * dot * ny;
          sound.playHit();
        }
      }
    };

    const clampPuckToRink = (allowGoalCheck: boolean): 'player_goal' | 'ai_goal' | null => {
      const pk = puckRef.current;
      let hitWall = false;

      // Side walls
      if (pk.x - PUCK_R < RINK_PAD) {
        pk.x = RINK_PAD + PUCK_R;
        if (pk.vx < 0) {
          pk.vx = Math.abs(pk.vx);
          hitWall = true;
        }
      } else if (pk.x + PUCK_R > W - RINK_PAD) {
        pk.x = W - RINK_PAD - PUCK_R;
        if (pk.vx > 0) {
          pk.vx = -Math.abs(pk.vx);
          hitWall = true;
        }
      }

      // Goalposts on top and bottom goal edges
      bouncePost(GOAL_X, RINK_PAD);
      bouncePost(GOAL_X + GOAL_W, RINK_PAD);
      bouncePost(GOAL_X, H - RINK_PAD);
      bouncePost(GOAL_X + GOAL_W, H - RINK_PAD);

      const inGoalMouth = pk.x > GOAL_X + PUCK_R * 0.4 && pk.x < GOAL_X + GOAL_W - PUCK_R * 0.4;

      if (pk.y - PUCK_R < RINK_PAD) {
        if (allowGoalCheck && inGoalMouth) {
          return 'player_goal';
        }
        if (!inGoalMouth) {
          pk.y = RINK_PAD + PUCK_R;
          if (pk.vy < 0) {
            pk.vy = Math.abs(pk.vy);
            hitWall = true;
          }
        }
      } else if (pk.y + PUCK_R > H - RINK_PAD) {
        if (allowGoalCheck && inGoalMouth) {
          return 'ai_goal';
        }
        if (!inGoalMouth) {
          pk.y = H - RINK_PAD - PUCK_R;
          if (pk.vy > 0) {
            pk.vy = -Math.abs(pk.vy);
            hitWall = true;
          }
        }
      }

      // Rounded inner corners so puck smoothly hugs curved boards
      const maxCornerDist = CORNER_R - PUCK_R;
      const corners: [number, number][] = [
        [RINK_PAD + CORNER_R, RINK_PAD + CORNER_R],
        [W - RINK_PAD - CORNER_R, RINK_PAD + CORNER_R],
        [RINK_PAD + CORNER_R, H - RINK_PAD - CORNER_R],
        [W - RINK_PAD - CORNER_R, H - RINK_PAD - CORNER_R],
      ];
      for (const [cx, cy] of corners) {
        const inQuadrant =
          (cx < W / 2 ? pk.x < cx : pk.x > cx) && (cy < H / 2 ? pk.y < cy : pk.y > cy);
        if (!inQuadrant) continue;
        const dx = pk.x - cx;
        const dy = pk.y - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxCornerDist && dist > 0.001) {
          const nx = dx / dist;
          const ny = dy / dist;
          pk.x = cx + nx * maxCornerDist;
          pk.y = cy + ny * maxCornerDist;
          const dot = pk.vx * nx + pk.vy * ny;
          if (dot > 0) {
            pk.vx -= 2 * dot * nx;
            pk.vy -= 2 * dot * ny;
            hitWall = true;
          }
        }
      }

      if (hitWall) sound.playHit();
      return null;
    };

    const collideMallet = (mallet: { x: number; y: number; vx: number; vy: number }, color: string) => {
      const pk = puckRef.current;
      const dx = pk.x - mallet.x;
      const dy = pk.y - mallet.y;
      const dist = Math.hypot(dx, dy);
      const minDist = MALLET_R + PUCK_R;
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : 0;
        const ny = dist > 0.001 ? dy / dist : (mallet.y > H / 2 ? -1 : 1);
        pk.x = mallet.x + nx * (minDist + 0.5);
        pk.y = mallet.y + ny * (minDist + 0.5);

        const relVx = pk.vx - mallet.vx;
        const relVy = pk.vy - mallet.vy;
        const sep = relVx * nx + relVy * ny;
        if (sep < 0) {
          pk.vx -= 1.85 * sep * nx;
          pk.vy -= 1.85 * sep * ny;
        }
        pk.vx += mallet.vx * 0.45;
        pk.vy += mallet.vy * 0.45;

        const spd = Math.hypot(pk.vx, pk.vy);
        if (spd < 245) {
          const scale = 245 / (spd || 1);
          pk.vx = (spd ? pk.vx : nx) * scale;
          pk.vy = (spd ? pk.vy : ny) * scale;
        } else if (spd > 530) {
          const scale = 530 / spd;
          pk.vx *= scale;
          pk.vy *= scale;
        }
        particlesRef.current.burst(pk.x, pk.y, color, 10, 140, 0);
        sound.playHit();
        haptics.impact();

        // Always keep puck inside the rink after mallet push
        clampPuckToRink(false);
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      const dCfg = diffRef.current;
      const pl = playerRef.current;
      let dx = joyVecRef.current.x;
      let dy = joyVecRef.current.y;
      if (dirsRef.current.left) dx -= 1;
      if (dirsRef.current.right) dx += 1;
      if (dirsRef.current.up) dy -= 1;
      if (dirsRef.current.down) dy += 1;
      const mag = Math.hypot(dx, dy);
      if (mag > 0.08) {
        const clamped = Math.min(1, mag);
        pl.vx = (dx / mag) * 305 * clamped;
        pl.vy = (dy / mag) * 305 * clamped;
        pl.x = Math.max(RINK_PAD + MALLET_R, Math.min(W - RINK_PAD - MALLET_R, pl.x + pl.vx * dt));
        pl.y = Math.max(H / 2 + MALLET_R, Math.min(H - RINK_PAD - MALLET_R, pl.y + pl.vy * dt));
      } else {
        const damp = Math.pow(0.8, dt * 60);
        pl.vx *= damp;
        pl.vy *= damp;
      }

      const ai = aiRef.current;
      const pk = puckRef.current;

      if (isLobbyRef.current && lobbyRoleRef.current === 'guest') {
        // Challenger smoothly follows Host's authoritative puck + Blue Host mallet at top
        const oppT = guestTargetOppRef.current;
        const puckT = guestTargetPuckRef.current;
        const lerpF = Math.min(1, dt * 18);
        ai.vx = ((oppT.x - ai.x) / (dt || 0.016)) * 0.5;
        ai.vy = ((oppT.y - ai.y) / (dt || 0.016)) * 0.5;
        ai.x += (oppT.x - ai.x) * lerpF;
        ai.y += (oppT.y - ai.y) * lerpF;
        if (Math.hypot(puckT.x - pk.x, puckT.y - pk.y) > 120) {
          pk.x = puckT.x;
          pk.y = puckT.y;
        } else {
          pk.x += (puckT.x - pk.x) * Math.min(1, dt * 22);
          pk.y += (puckT.y - pk.y) * Math.min(1, dt * 22);
        }
        reportLobbyLive({
          x: Math.round(pl.x),
          y: Math.round(pl.y),
          t: scoreRef.current,
        });
      } else {
        if (isLobbyRef.current && lobbyRoleRef.current === 'host') {
          // Host reads mirrored Challenger Red mallet at top (zero AI bot!)
          const targetX = oppLive ? Math.max(RINK_PAD + MALLET_R, Math.min(W - RINK_PAD - MALLET_R, W - oppLive.x)) : ai.x;
          const targetY = oppLive ? Math.max(RINK_PAD + MALLET_R, Math.min(H / 2 - MALLET_R, H - oppLive.y)) : ai.y;
          const lerpF = Math.min(1, dt * 18);
          const nextX = ai.x + (targetX - ai.x) * lerpF;
          const nextY = ai.y + (targetY - ai.y) * lerpF;
          ai.vx = (nextX - ai.x) / (dt || 0.016);
          ai.vy = (nextY - ai.y) / (dt || 0.016);
          ai.x = nextX;
          ai.y = nextY;
        } else {
          // Smart AI Mallet logic in Solo / AI Tournament only
          let targetX = W / 2;
          let targetY = 50;

          if (pk.y < H / 2 + 20) {
            if (pk.vy < -15 && dCfg.aiSmartness > 0.5) {
              const t = Math.min(0.65, Math.max(0, (pk.y - ai.y) / Math.abs(pk.vy)));
              let projX = pk.x + pk.vx * t * dCfg.aiSmartness;
              if (projX < 24) projX = 48 - projX;
              if (projX > W - 24) projX = 2 * (W - 24) - projX;
              targetX = Math.max(36, Math.min(W - 36, projX));
            } else {
              targetX = pk.x;
            }
            if (pk.y < H / 2 - 12 && pk.y > ai.y - 10) {
              targetY = Math.min(H / 2 - 26, pk.y - 10);
            } else {
              targetY = 44;
            }
          } else {
            targetX = W / 2 + (pk.x - W / 2) * (0.28 * dCfg.aiSmartness);
            targetY = 48;
          }

          const aiSpd = (165 + playerGoalsRef.current * 8) * (0.76 + dCfg.aiSmartness * 0.62);
          const adx = targetX - ai.x;
          const ady = targetY - ai.y;
          const adist = Math.hypot(adx, ady) || 1;
          const move = Math.min(aiSpd * dt, adist);
          ai.vx = (adx / adist) * (move / (dt || 0.016));
          ai.vy = (ady / adist) * (move / (dt || 0.016));
          ai.x = Math.max(RINK_PAD + MALLET_R, Math.min(W - RINK_PAD - MALLET_R, ai.x + (adx / adist) * move));
          ai.y = Math.max(RINK_PAD + MALLET_R, Math.min(H / 2 - MALLET_R, ai.y + (ady / adist) * move));
        }

        // Sub-stepped puck physics (Authoritative on Host / Solo)
        const subDt = dt / SUBSTEPS;
        const subFriction = Math.pow(0.86, subDt);
        for (let s = 0; s < SUBSTEPS; s++) {
          pk.x += pk.vx * subDt;
          pk.y += pk.vy * subDt;
          pk.vx *= subFriction;
          pk.vy *= subFriction;

          const goalResult = clampPuckToRink(true);
          if (goalResult === 'player_goal') {
            playerGoalsRef.current += 1;
            scoreRef.current += 80;
            setPlayerGoals(playerGoalsRef.current);
            setScore(scoreRef.current);
            particlesRef.current.confetti(pk.x, 18, 22);
            particlesRef.current.popup(W / 2, H / 2, 'GOAL! +80', '#38BDF8');
            sound.playCrowdCheer('goal');
            haptics.win();
            if (playerGoalsRef.current >= WIN_GOALS) {
              scoreRef.current += 150;
              setScore(scoreRef.current);
              if (isLobbyRef.current) {
                reportLobbyLive(
                  {
                    x: Math.round(pl.x),
                    y: Math.round(pl.y),
                    bx: Math.round(W / 2),
                    by: Math.round(H / 2),
                    x2: playerGoalsRef.current,
                    y2: aiGoalsRef.current,
                    p: 1,
                    t: scoreRef.current,
                  },
                  true
                );
              }
              finishGame(true);
              return;
            }
            resetRound(false);
            break;
          } else if (goalResult === 'ai_goal') {
            aiGoalsRef.current += 1;
            aiScoreRef.current += 80;
            setAiGoals(aiGoalsRef.current);
            setAiScore(aiScoreRef.current);
            particlesRef.current.burst(pk.x, H - 18, '#F43F5E', 16, 150, 0);
            particlesRef.current.popup(W / 2, H / 2, isLobbyRef.current ? 'RIVAL GOAL' : 'AI GOAL', '#FDA4AF');
            sound.playError();
            haptics.error();
            if (aiGoalsRef.current >= WIN_GOALS) {
              aiScoreRef.current += 150;
              setAiScore(aiScoreRef.current);
              if (isLobbyRef.current) {
                reportLobbyLive(
                  {
                    x: Math.round(pl.x),
                    y: Math.round(pl.y),
                    bx: Math.round(W / 2),
                    by: Math.round(H / 2),
                    x2: playerGoalsRef.current,
                    y2: aiGoalsRef.current,
                    p: 1,
                    t: scoreRef.current,
                  },
                  true
                );
              }
              finishGame(false);
              return;
            }
            resetRound(true);
            break;
          }

          collideMallet(pl, '#38BDF8');
          collideMallet(ai, '#F43F5E');
        }

        if (isLobbyRef.current && lobbyRoleRef.current === 'host') {
          reportLobbyLive({
            x: Math.round(pl.x),
            y: Math.round(pl.y),
            bx: Math.round(pk.x),
            by: Math.round(pk.y),
            x2: playerGoalsRef.current,
            y2: aiGoalsRef.current,
            p: 0,
            t: scoreRef.current,
          });
        }
      }

      particlesRef.current.trail(pk.x, pk.y, '#FACC15', 2.4);
      particlesRef.current.update(dt);
      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, oppLive, reportLobbyLive, resetRound]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        dirsRef.current.left = true;
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        dirsRef.current.right = true;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        dirsRef.current.up = true;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        dirsRef.current.down = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') dirsRef.current.left = false;
      if (e.key === 'ArrowRight') dirsRef.current.right = false;
      if (e.key === 'ArrowUp') dirsRef.current.up = false;
      if (e.key === 'ArrowDown') dirsRef.current.down = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [togglePause]);

  const handleDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    if (e.pointerType === 'mouse' && e.buttons === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    const pl = playerRef.current;
    const nx = Math.max(12 + MALLET_R, Math.min(W - 12 - MALLET_R, x));
    const ny = Math.max(H / 2 + MALLET_R, Math.min(H - 12 - MALLET_R, y));
    const rawVx = (nx - pl.x) * 18;
    const rawVy = (ny - pl.y) * 18;
    const vMag = Math.hypot(rawVx, rawVy);
    if (vMag > 650) {
      pl.vx = (rawVx / vMag) * 650;
      pl.vy = (rawVy / vMag) * 650;
    } else {
      pl.vx = rawVx;
      pl.vy = rawVy;
    }
    pl.x = nx;
    pl.y = ny;
  };

  return (
    <GameLayout
      gameId="airhockey"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      tournamentOutcome={
        tournamentMatch && !lobbyMatch
          ? playerGoals > aiGoals
            ? 'player'
            : aiGoals > playerGoals
              ? 'ai'
              : 'draw'
          : undefined
      }
      won={playerGoals >= WIN_GOALS || (Boolean(lobbyMatch) && playerGoals >= aiGoals)}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="text-center">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Match</p>
          <p className="font-mono text-base font-bold tabular-nums">
            <span className={lobbyMatch?.role === 'guest' ? 'text-rose-500' : 'text-sky-500'}>{playerGoals}</span> -{' '}
            <span className={lobbyMatch?.role === 'guest' ? 'text-sky-500' : 'text-rose-500'}>{aiGoals}</span>
          </p>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={handleDrag}
            onPointerMove={handleDrag}
            className="block w-[306px] h-[360px] sm:w-[340px] sm:h-[400px] rounded-xl touch-none"
          />
        </div>

        {/* Mobile Joystick / D-Pad */}
        <div className="w-full max-w-[340px] flex items-center justify-between gap-4">
          {settings.controlMode === 'joystick' ? (
            <div className="flex-1 flex justify-start">
              <VirtualJoystick
                size={112}
                label="Mallet"
                onChange={(vec) => {
                  joyVecRef.current = vec;
                }}
              />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-1.5 w-44 mx-auto">
              <div />
              <HoldButton
                onHoldStart={() => {
                  dirsRef.current.up = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  dirsRef.current.up = false;
                }}
                className="min-h-[46px] rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-sky-500 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move up"
              >
                <ArrowUp className="w-4 h-4" />
              </HoldButton>
              <div />
              <HoldButton
                onHoldStart={() => {
                  dirsRef.current.left = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  dirsRef.current.left = false;
                }}
                className="min-h-[46px] rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-sky-500 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move left"
              >
                <ArrowLeft className="w-4 h-4" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => {
                  dirsRef.current.down = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  dirsRef.current.down = false;
                }}
                className="min-h-[46px] rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-sky-500 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move down"
              >
                <ArrowDown className="w-4 h-4" />
              </HoldButton>
              <HoldButton
                onHoldStart={() => {
                  dirsRef.current.right = true;
                  haptics.move();
                }}
                onHoldEnd={() => {
                  dirsRef.current.right = false;
                }}
                className="min-h-[46px] rounded-xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-sky-500 active:text-white flex items-center justify-center cursor-pointer"
                aria-label="Move right"
              >
                <ArrowRight className="w-4 h-4" />
              </HoldButton>
            </div>
          )}
          <ControlModeToggle />
        </div>
      </div>
    </GameLayout>
  );
}
