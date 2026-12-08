import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowLeftRight, ArrowRight, Crosshair } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { haptics } from '../../utils/haptics';
import { HoldButton } from '../../utils/multiTouch';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';
import { getDifficultyConfig } from '../../utils/difficulty';
import { createSeededRng } from '../../utils/seededRng';

const W = 340;
const H = 410;
const COLS = 9;
const ROWS = 11;
const R = 16.5;
const COLORS = ['#F43F5E', '#38BDF8', '#10B981', '#FACC15', '#A855F7'];

interface FlyingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
}

function isOddRow(r: number, parity = 0): boolean {
  return (r + parity) % 2 === 1;
}

function rowColLimit(r: number, parity = 0): number {
  return isOddRow(r, parity) ? COLS - 1 : COLS;
}

function cellCenter(r: number, c: number, parity = 0): { x: number; y: number } {
  const offset = isOddRow(r, parity) ? R : 0;
  return {
    x: 24 + c * (R * 2 + 2) + offset,
    y: 26 + r * (R * 1.75),
  };
}

function createInitialGrid(rng: () => number = Math.random): (string | null)[][] {
  const grid: (string | null)[][] = Array.from({ length: ROWS }, () =>
    Array<string | null>(COLS).fill(null)
  );
  for (let r = 0; r < 5; r++) {
    const maxCols = rowColLimit(r, 0);
    for (let c = 0; c < maxCols; c++) {
      grid[r][c] = COLORS[Math.floor(rng() * COLORS.length)];
    }
  }
  return grid;
}

function getNeighbors(r: number, c: number, parity = 0): [number, number][] {
  const odd = isOddRow(r, parity);
  const deltas: [number, number][] = odd
    ? [
        [0, -1],
        [0, 1],
        [-1, 0],
        [-1, 1],
        [1, 0],
        [1, 1],
      ]
    : [
        [0, -1],
        [0, 1],
        [-1, -1],
        [-1, 0],
        [1, -1],
        [1, 0],
      ];

  return deltas
    .map(([dr, dc]) => [r + dr, c + dc] as [number, number])
    .filter(([nr, nc]) => {
      if (nr < 0 || nr >= ROWS) return false;
      const limit = rowColLimit(nr, parity);
      return nc >= 0 && nc < limit;
    });
}

interface AiFlyingBubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
}

export function BubblePopGame() {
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
  const lobbyRoleRef = useRef<'host' | 'guest'>(lobbyMatch?.role ?? 'host');
  lobbyRoleRef.current = lobbyMatch?.role ?? 'host';
  const oppNameRef = useRef(lobbyMatch?.opponentName ?? 'RIVAL');
  oppNameRef.current = lobbyMatch?.opponentName ?? 'RIVAL';
  const oppLiveRef = useRef(lobbyMatch?.opponentLive ?? null);
  oppLiveRef.current = lobbyMatch?.opponentLive ?? null;
  const rngRef = useRef<() => number>(Math.random);
  const shotSeqRef = useRef(0);
  const lastOppShotSeqRef = useRef(0);

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [won, setWon] = useState(false);
  const [currentColor, setCurrentColor] = useState(COLORS[0]);
  const [nextColor, setNextColor] = useState(COLORS[1]);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const gridRef = useRef<(string | null)[][]>(createInitialGrid());
  const rowParityRef = useRef(0);
  const aimAngleRef = useRef(-Math.PI / 2);
  const currentColorRef = useRef(COLORS[0]);
  const nextColorRef = useRef(COLORS[1]);
  const flyingRef = useRef<FlyingBubble | null>(null);
  const aiFlyingRef = useRef<AiFlyingBubble | null>(null);
  const aiAimAngleRef = useRef(-Math.PI * 0.6);
  const aiShootTimerRef = useRef(1.2);
  const aiNextColorRef = useRef(COLORS[2]);
  const aiPopupsRef = useRef<{ x: number; y: number; text: string; life: number }[]>([]);
  const shotsCountRef = useRef(0);
  const keysRef = useRef({ left: false, right: false });
  const isAimDraggingRef = useRef(false);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const pickAvailableColor = useCallback((): string => {
    const present = new Set<string>();
    for (const row of gridRef.current) {
      for (const cell of row) {
        if (cell) present.add(cell);
      }
    }
    const pool = present.size > 0 ? Array.from(present) : COLORS;
    return pool[Math.floor(rngRef.current() * pool.length)];
  }, []);

  const finishGame = useCallback(
    (didWin: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      setWon(didWin);
      if (didWin) {
        haptics.win();
        sound.playWin();
        sound.playCrowdCheer('win');
      } else {
        haptics.error();
        sound.playGameOver();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'bubblepop',
        score: scoreRef.current,
        won: didWin,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const swapBubbles = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || flyingRef.current) return;
    const prevCurr = currentColorRef.current;
    const prevNext = nextColorRef.current;
    currentColorRef.current = prevNext;
    nextColorRef.current = prevCurr;
    setCurrentColor(prevNext);
    setNextColor(prevCurr);
    haptics.move();
    sound.playMove();
  }, []);

  const fireBubble = useCallback(() => {
    if (stateRef.current !== 'PLAYING' || flyingRef.current) return;
    const fireAngle = aimAngleRef.current;
    const firedColorIdx = Math.max(0, COLORS.indexOf(currentColorRef.current));
    const speed = 480 * Math.max(0.9, Math.min(1.15, diffRef.current.speedScale));
    flyingRef.current = {
      x: W / 2,
      y: H - 34,
      vx: Math.cos(fireAngle) * speed,
      vy: Math.sin(fireAngle) * speed,
      color: currentColorRef.current,
    };
    const nextLoaded = nextColorRef.current;
    currentColorRef.current = nextLoaded;
    setCurrentColor(nextLoaded);
    const upcoming = pickAvailableColor();
    nextColorRef.current = upcoming;
    setNextColor(upcoming);
    if (isLobbyRef.current) {
      shotSeqRef.current += 1;
      reportLobbyLive(
        {
          x: Math.round(fireAngle * 100),
          y: Math.max(0, COLORS.indexOf(nextLoaded)),
          x2: Math.round(fireAngle * 100),
          y2: shotSeqRef.current,
          s: firedColorIdx,
          p: 1,
          t: scoreRef.current,
        },
        true
      );
    }
    haptics.tap();
    sound.playTap();
  }, [pickAvailableColor, reportLobbyLive]);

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

    const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.35, 16, W * 0.5, H * 0.45, 225);
    bgGrad.addColorStop(0, '#131C3A');
    bgGrad.addColorStop(1, '#070A16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Danger line
    const dangerY = H - 68;
    ctx.strokeStyle = 'rgba(244, 63, 94, 0.4)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(10, dangerY);
    ctx.lineTo(W - 10, dangerY);
    ctx.stroke();
    ctx.setLineDash([]);

    const drawOrb = (x: number, y: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, R - 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.beginPath();
      ctx.arc(x - 4.5, y - 4.5, 4.5, 0, Math.PI * 2);
      ctx.fill();
    };

    // Grid bubbles
    const grid = gridRef.current;
    const parity = rowParityRef.current;
    for (let r = 0; r < ROWS; r++) {
      const limit = rowColLimit(r, parity);
      for (let c = 0; c < limit; c++) {
        const col = grid[r][c];
        if (!col) continue;
        const { x, y } = cellCenter(r, c, parity);
        drawOrb(x, y, col);
      }
    }

    // Long reflected aim trajectory (raycast with up to 2 bank-shot wall bounces)
    const lx = W / 2;
    const ly = H - 34;
    if (!flyingRef.current) {
      const points: { x: number; y: number }[] = [{ x: lx, y: ly }];
      let rx = lx;
      let ry = ly;
      let rdx = Math.cos(aimAngleRef.current);
      let rdy = Math.sin(aimAngleRef.current);
      const stepSize = 5;
      let bounces = 0;
      const minX = R + 4;
      const maxX = W - R - 4;

      for (let i = 0; i < 110; i++) {
        rx += rdx * stepSize;
        ry += rdy * stepSize;
        if (rx <= minX) {
          rx = minX + (minX - rx);
          rdx = Math.abs(rdx);
          points.push({ x: minX, y: ry });
          bounces++;
        } else if (rx >= maxX) {
          rx = maxX - (rx - maxX);
          rdx = -Math.abs(rdx);
          points.push({ x: maxX, y: ry });
          bounces++;
        }

        let hit = ry <= 26 || bounces > 2;
        if (!hit) {
          outerRay: for (let r = 0; r < ROWS; r++) {
            const limit = rowColLimit(r, parity);
            for (let c = 0; c < limit; c++) {
              if (!grid[r][c]) continue;
              const pos = cellCenter(r, c, parity);
              if (Math.hypot(rx - pos.x, ry - pos.y) <= R * 1.82) {
                hit = true;
                break outerRay;
              }
            }
          }
        }
        if (hit) {
          points.push({ x: rx, y: Math.max(26, ry) });
          break;
        }
        if (i === 109) points.push({ x: rx, y: ry });
      }

      if (points.length >= 2) {
        ctx.save();
        ctx.strokeStyle = currentColorRef.current;
        ctx.globalAlpha = 0.55;
        ctx.lineWidth = 2.6;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let k = 1; k < points.length; k++) {
          ctx.lineTo(points[k].x, points[k].y);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.setLineDash([]);

        // Predicted impact reticle
        const end = points[points.length - 1];
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = currentColorRef.current;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(end.x, end.y, R * 0.72, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Mini Switch/Next Bubble Slot on launcher deck (tap to swap)
    const nx = lx - 48;
    const ny = ly + 4;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.arc(nx, ny, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = nextColorRef.current;
    ctx.beginPath();
    ctx.arc(nx, ny, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(nx - 3, ny - 3, 3, 0, Math.PI * 2);
    ctx.fill();

    // Same-screen AI or Lobby Rival Turret & Flying Bubble
    if (isTourneyRef.current || isLobbyRef.current) {
      const isLobby = isLobbyRef.current;
      const accent = isLobby
        ? lobbyRoleRef.current === 'guest'
          ? '#38BDF8'
          : '#FB7185'
        : '#C084FC';
      const labelColor = isLobby
        ? lobbyRoleRef.current === 'guest'
          ? '#7DD3FC'
          : '#FDA4AF'
        : '#E9D5FF';
      const ax = W - 46;
      const ay = H - 30;
      if (!aiFlyingRef.current) {
        ctx.save();
        ctx.strokeStyle = isLobby ? accent : 'rgba(192, 132, 252, 0.5)';
        ctx.globalAlpha = isLobby ? 0.55 : 1;
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(ax + Math.cos(aiAimAngleRef.current) * 145, ay + Math.sin(aiAimAngleRef.current) * 145);
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = aiNextColorRef.current;
      ctx.beginPath();
      ctx.arc(ax, ay, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = labelColor;
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isLobby ? oppNameRef.current.slice(0, 6).toUpperCase() : 'AI', ax, ay + 21);

      if (aiFlyingRef.current) {
        drawOrb(aiFlyingRef.current.x, aiFlyingRef.current.y, aiFlyingRef.current.color);
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(aiFlyingRef.current.x, aiFlyingRef.current.y, R, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Launcher orb
    if (!flyingRef.current) {
      drawOrb(lx, ly, currentColorRef.current);
    }

    // Flying orb
    if (flyingRef.current) {
      drawOrb(flyingRef.current.x, flyingRef.current.y, flyingRef.current.color);
    }

    // AI / Rival Score popups
    for (const p of aiPopupsRef.current) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = isLobbyRef.current
        ? lobbyRoleRef.current === 'guest'
          ? '#7DD3FC'
          : '#FDA4AF'
        : '#E9D5FF';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }, []);

  const startGame = useCallback(() => {
    rngRef.current = lobbyMatch
      ? createSeededRng(`${lobbyMatch.roomId}:bubblepop:${lobbyMatch.matchRound}`)
      : Math.random;
    shotSeqRef.current = 0;
    lastOppShotSeqRef.current = 0;
    rowParityRef.current = 0;
    gridRef.current = createInitialGrid(rngRef.current);
    aimAngleRef.current = -Math.PI / 2;
    aiAimAngleRef.current = -Math.PI * 0.6;
    flyingRef.current = null;
    aiFlyingRef.current = null;
    aiShootTimerRef.current = 1.1;
    aiPopupsRef.current = [];
    shotsCountRef.current = 0;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    const initialCurrent = pickAvailableColor();
    currentColorRef.current = initialCurrent;
    setCurrentColor(initialCurrent);
    const upcoming = pickAvailableColor();
    nextColorRef.current = upcoming;
    setNextColor(upcoming);
    aiNextColorRef.current = pickAvailableColor();
    setScore(0);
    setAiScore(0);
    setWon(false);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    if (lobbyMatch) {
      reportLobbyLive(
        {
          x: Math.round(-Math.PI / 2 * 100),
          y: Math.max(0, COLORS.indexOf(initialCurrent)),
          y2: 0,
          p: 1,
          t: 0,
        },
        true
      );
    }
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, pickAvailableColor, reportLobbyLive]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();

    const snapBubble = (fx: number, fy: number, color: string, owner: 'player' | 'ai') => {
      const grid = gridRef.current;
      const parity = rowParityRef.current;
      let bestR = 0;
      let bestC = 0;
      let bestDist = Infinity;

      for (let r = 0; r < ROWS; r++) {
        const limit = rowColLimit(r, parity);
        for (let c = 0; c < limit; c++) {
          if (grid[r][c] !== null) continue;
          const pos = cellCenter(r, c, parity);
          const d = Math.hypot(fx - pos.x, fy - pos.y);
          if (d < bestDist) {
            bestDist = d;
            bestR = r;
            bestC = c;
          }
        }
      }

      grid[bestR][bestC] = color;

      // Flood-fill match
      const visited = new Set<string>();
      const queue: [number, number][] = [[bestR, bestC]];
      const matched: [number, number][] = [];
      while (queue.length > 0) {
        const [cr, cc] = queue.shift()!;
        const key = `${cr},${cc}`;
        if (visited.has(key)) continue;
        visited.add(key);
        if (grid[cr][cc] !== color) continue;
        matched.push([cr, cc]);
        for (const [nr, nc] of getNeighbors(cr, cc, parity)) {
          if (!visited.has(`${nr},${nc}`)) queue.push([nr, nc]);
        }
      }

      if (matched.length >= 3) {
        for (const [mr, mc] of matched) {
          grid[mr][mc] = null;
        }
        // Drop floating clusters
        const anchored = new Set<string>();
        const q2: [number, number][] = [];
        const topLimit = rowColLimit(0, parity);
        for (let c = 0; c < topLimit; c++) {
          if (grid[0][c]) {
            q2.push([0, c]);
            anchored.add(`0,${c}`);
          }
        }
        while (q2.length > 0) {
          const [ar, ac] = q2.shift()!;
          for (const [nr, nc] of getNeighbors(ar, ac, parity)) {
            const k = `${nr},${nc}`;
            if (!anchored.has(k) && grid[nr][nc]) {
              anchored.add(k);
              q2.push([nr, nc]);
            }
          }
        }
        let dropped = 0;
        for (let r = 0; r < ROWS; r++) {
          const limit = rowColLimit(r, parity);
          for (let c = 0; c < limit; c++) {
            if (grid[r][c] && !anchored.has(`${r},${c}`)) {
              grid[r][c] = null;
              dropped++;
            }
          }
        }
        const gained = matched.length * 20 + dropped * 35;
        if (owner === 'player') {
          scoreRef.current += gained;
          setScore(scoreRef.current);
          haptics.score();
          sound.playMatch();
        } else if (isLobbyRef.current) {
          aiPopupsRef.current.push({
            x: fx,
            y: fy,
            text: `${oppNameRef.current.slice(0, 5)} +${gained}`,
            life: 0.9,
          });
        } else {
          aiScoreRef.current += gained;
          setAiScore(aiScoreRef.current);
          aiPopupsRef.current.push({ x: fx, y: fy, text: `AI +${gained}`, life: 0.9 });
        }
      } else if (owner === 'player') {
        haptics.impact();
        sound.playHit();
      }

      // Check win (all cleared)
      const anyLeft = grid.some((row) => row.some((c) => c !== null));
      if (!anyLeft) {
        if (owner === 'player') {
          scoreRef.current += 300;
          setScore(scoreRef.current);
        } else if (!isLobbyRef.current) {
          aiScoreRef.current += 300;
          setAiScore(aiScoreRef.current);
        }
        finishGame(true);
        return;
      }

      if (owner === 'player') {
        // Periodically push a new top row while preserving hex parity
        const dropInterval = Math.max(4, Math.round(7 / diffRef.current.spawnScale));
        shotsCountRef.current += 1;
        if (shotsCountRef.current % dropInterval === 0) {
          for (let r = ROWS - 1; r >= 1; r--) {
            grid[r] = [...grid[r - 1]];
          }
          const nextParity = 1 - rowParityRef.current;
          rowParityRef.current = nextParity;
          const topCols = rowColLimit(0, nextParity);
          grid[0] = Array.from({ length: COLS }, (_, c) =>
            c < topCols ? COLORS[Math.floor(rngRef.current() * COLORS.length)] : null
          );
        }

        // Check lose (bubble in bottom rows)
        if (grid[ROWS - 1].some((c) => c !== null) || grid[ROWS - 2].some((c) => c !== null)) {
          finishGame(false);
        }
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;
      const parity = rowParityRef.current;

      if (keysRef.current.left) {
        aimAngleRef.current = Math.max(-Math.PI + 0.25, aimAngleRef.current - 1.9 * dt);
      }
      if (keysRef.current.right) {
        aimAngleRef.current = Math.min(-0.25, aimAngleRef.current + 1.9 * dt);
      }

      const FLY_STEPS = 3;
      const flyDt = dt / FLY_STEPS;
      const f = flyingRef.current;
      if (f) {
        let collided = false;
        for (let step = 0; step < FLY_STEPS; step++) {
          f.x += f.vx * flyDt;
          f.y += f.vy * flyDt;

          if (f.x - R <= 4) {
            f.x = R + 4;
            f.vx = Math.abs(f.vx);
            haptics.tick();
            sound.playBounce();
          } else if (f.x + R >= W - 4) {
            f.x = W - R - 4;
            f.vx = -Math.abs(f.vx);
            haptics.tick();
            sound.playBounce();
          }

          collided = f.y <= 26;
          if (!collided) {
            const grid = gridRef.current;
            outer: for (let r = 0; r < ROWS; r++) {
              const limit = rowColLimit(r, parity);
              for (let c = 0; c < limit; c++) {
                if (!grid[r][c]) continue;
                const pos = cellCenter(r, c, parity);
                if (Math.hypot(f.x - pos.x, f.y - pos.y) <= R * 1.85) {
                  collided = true;
                  break outer;
                }
              }
            }
          }
          if (collided) break;
        }

        if (collided) {
          const snapped = f;
          flyingRef.current = null;
          snapBubble(snapped.x, snapped.y, snapped.color, 'player');
        }
      }

      // Live Same-Board Lobby Rival Aim + Shots
      if (isLobbyRef.current) {
        reportLobbyLive({
          x: Math.round(aimAngleRef.current * 100),
          y: Math.max(0, COLORS.indexOf(currentColorRef.current)),
          y2: shotSeqRef.current,
          p: 1,
          t: scoreRef.current,
        });
        const ol = oppLiveRef.current;
        if (ol) {
          aiAimAngleRef.current = Math.max(-Math.PI + 0.22, Math.min(-0.22, (ol.x ?? -157) / 100));
          aiNextColorRef.current = COLORS[Math.abs(ol.y ?? 1) % COLORS.length];
          if ((ol.y2 ?? 0) > lastOppShotSeqRef.current) {
            lastOppShotSeqRef.current = ol.y2!;
            const shootAng = Math.max(-Math.PI + 0.22, Math.min(-0.22, (ol.x2 ?? ol.x ?? -157) / 100));
            const spd = 460;
            aiFlyingRef.current = {
              x: W - 46,
              y: H - 30,
              vx: Math.cos(shootAng) * spd,
              vy: Math.sin(shootAng) * spd,
              color: COLORS[Math.abs(ol.s ?? 0) % COLORS.length],
            };
          }
        }
        if (aiFlyingRef.current) {
          const af = aiFlyingRef.current;
          let collided = false;
          for (let step = 0; step < FLY_STEPS; step++) {
            af.x += af.vx * flyDt;
            af.y += af.vy * flyDt;
            if (af.x - R <= 4) {
              af.x = R + 4;
              af.vx = Math.abs(af.vx);
            } else if (af.x + R >= W - 4) {
              af.x = W - R - 4;
              af.vx = -Math.abs(af.vx);
            }
            collided = af.y <= 26;
            if (!collided) {
              const grid = gridRef.current;
              outerOpp: for (let r = 0; r < ROWS; r++) {
                const limit = rowColLimit(r, parity);
                for (let c = 0; c < limit; c++) {
                  if (!grid[r][c]) continue;
                  const pos = cellCenter(r, c, parity);
                  if (Math.hypot(af.x - pos.x, af.y - pos.y) <= R * 1.85) {
                    collided = true;
                    break outerOpp;
                  }
                }
              }
            }
            if (collided) break;
          }
          if (collided) {
            const snapped = af;
            aiFlyingRef.current = null;
            snapBubble(snapped.x, snapped.y, snapped.color, 'ai');
          }
        }
      } else if (isTourneyRef.current) {
        const ax = W - 46;
        const ay = H - 30;
        if (!aiFlyingRef.current) {
          aiShootTimerRef.current -= dt;
          if (aiShootTimerRef.current <= 0) {
            const smart = diffRef.current.aiSmartness;
            const grid = gridRef.current;
            const color = aiNextColorRef.current;
            const candidates: { x: number; y: number }[] = [];
            for (let r = 0; r < ROWS - 2; r++) {
              const limit = rowColLimit(r, parity);
              for (let c = 0; c < limit; c++) {
                if (grid[r][c] === color) {
                  candidates.push(cellCenter(r, c, parity));
                }
              }
            }
            const pick =
              candidates.length > 0 && Math.random() < 0.38 + smart * 0.5
                ? candidates[Math.floor(Math.random() * candidates.length)]
                : { x: 40 + Math.random() * (W - 80), y: 90 + Math.random() * 80 };
            const scatter = (1 - smart) * 0.28;
            const ang = Math.max(
              -Math.PI + 0.25,
              Math.min(-0.25, Math.atan2(pick.y - ay, pick.x - ax) + (Math.random() * 2 - 1) * scatter)
            );
            aiAimAngleRef.current = ang;
            const spd = 450;
            aiFlyingRef.current = {
              x: ax,
              y: ay,
              vx: Math.cos(ang) * spd,
              vy: Math.sin(ang) * spd,
              color,
            };
            aiNextColorRef.current = pickAvailableColor();
            aiShootTimerRef.current = 2.4 - smart * 1.05;
          }
        } else {
          const af = aiFlyingRef.current;
          let collided = false;
          for (let step = 0; step < FLY_STEPS; step++) {
            af.x += af.vx * flyDt;
            af.y += af.vy * flyDt;
            if (af.x - R <= 4) {
              af.x = R + 4;
              af.vx = Math.abs(af.vx);
            } else if (af.x + R >= W - 4) {
              af.x = W - R - 4;
              af.vx = -Math.abs(af.vx);
            }
            collided = af.y <= 26;
            if (!collided) {
              const grid = gridRef.current;
              outerAi: for (let r = 0; r < ROWS; r++) {
                const limit = rowColLimit(r, parity);
                for (let c = 0; c < limit; c++) {
                  if (!grid[r][c]) continue;
                  const pos = cellCenter(r, c, parity);
                  if (Math.hypot(af.x - pos.x, af.y - pos.y) <= R * 1.85) {
                    collided = true;
                    break outerAi;
                  }
                }
              }
            }
            if (collided) break;
          }
          if (collided) {
            const snapped = af;
            aiFlyingRef.current = null;
            snapBubble(snapped.x, snapped.y, snapped.color, 'ai');
          }
        }
      }

      aiPopupsRef.current = aiPopupsRef.current
        .map((p) => ({ ...p, y: p.y - 26 * dt, life: p.life - dt }))
        .filter((p) => p.life > 0);

      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, pickAvailableColor, reportLobbyLive]);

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
        keysRef.current.left = true;
      } else if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        keysRef.current.right = true;
      } else if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        fireBubble();
      } else if (e.key === 'x' || e.key === 'X' || e.key === 'ArrowDown') {
        e.preventDefault();
        swapBubbles();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 's' || e.key === 'S') keysRef.current.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [fireBubble, swapBubbles, togglePause]);

  const handleAimPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (stateRef.current !== 'PLAYING') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const tx = ((e.clientX - rect.left) / rect.width) * W;
    const ty = ((e.clientY - rect.top) / rect.height) * H;
    const ang = Math.atan2(ty - (H - 34), tx - W / 2);
    aimAngleRef.current = Math.max(-Math.PI + 0.22, Math.min(-0.22, ang));
  };

  return (
    <GameLayout
      gameId="bubblepop"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={lobbyMatch ? score >= lobbyMatch.opponentScore : won}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <button
          type="button"
          onClick={swapBubbles}
          className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          aria-label="Switch active and next bubble"
        >
          <span
            className="w-4 h-4 rounded-full border border-white/50 inline-block"
            style={{ backgroundColor: currentColor }}
          />
          <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
          <span
            className="w-4 h-4 rounded-full border border-white/50 inline-block"
            style={{ backgroundColor: nextColor }}
          />
        </button>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-3">
        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              if (stateRef.current !== 'PLAYING') return;
              const rect = e.currentTarget.getBoundingClientRect();
              const tx = ((e.clientX - rect.left) / rect.width) * W;
              const ty = ((e.clientY - rect.top) / rect.height) * H;
              // Tapping the mini standby bubble slot swaps without shooting
              if (Math.hypot(tx - (W / 2 - 48), ty - (H - 30)) <= 22) {
                swapBubbles();
                return;
              }
              if (flyingRef.current) return;
              isAimDraggingRef.current = true;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore
              }
              handleAimPointer(e);
            }}
            onPointerMove={(e) => {
              if (isAimDraggingRef.current || (e.pointerType === 'mouse' && e.buttons > 0)) {
                handleAimPointer(e);
              }
            }}
            onPointerUp={(e) => {
              if (!isAimDraggingRef.current) return;
              isAimDraggingRef.current = false;
              try {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              } catch {
                // ignore
              }
              handleAimPointer(e);
              fireBubble();
            }}
            onPointerCancel={() => {
              isAimDraggingRef.current = false;
            }}
            className="block w-[306px] h-[369px] sm:w-[340px] sm:h-[410px] rounded-xl touch-none cursor-crosshair"
          />
        </div>

        <div className="w-full max-w-[340px] grid grid-cols-4 gap-2">
          <HoldButton
            onHoldStart={() => {
              keysRef.current.left = true;
            }}
            onHoldEnd={() => {
              keysRef.current.left = false;
            }}
            className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-pink-600 active:text-white flex items-center justify-center cursor-pointer"
            aria-label="Aim left"
          >
            <ArrowLeft className="w-5 h-5" />
          </HoldButton>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              swapBubbles();
            }}
            className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center gap-1.5 text-xs font-display font-bold cursor-pointer touch-none"
            aria-label="Switch bubble color"
          >
            <ArrowLeftRight className="w-4 h-4" />
            Swap
          </button>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              fireBubble();
            }}
            className="min-h-[52px] rounded-2xl bg-pink-600 hover:bg-pink-500 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 shadow-md shadow-pink-600/25 cursor-pointer touch-none"
          >
            <Crosshair className="w-4 h-4" />
            Shoot
          </button>

          <HoldButton
            onHoldStart={() => {
              keysRef.current.right = true;
            }}
            onHoldEnd={() => {
              keysRef.current.right = false;
            }}
            className="min-h-[52px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-pink-600 active:text-white flex items-center justify-center cursor-pointer"
            aria-label="Aim right"
          >
            <ArrowRight className="w-5 h-5" />
          </HoldButton>
        </div>
      </div>
    </GameLayout>
  );
}
