import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Heart } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const GRID_W = 15;
const GRID_H = 15;
const CELL = 22;
const W = GRID_W * CELL;
const H = GRID_H * CELL;

// Corner starts: Bottom-Left = (1, 13), Top-Right = (13, 1)
const BOTTOM_LEFT_SPAWN = { x: 1, y: 13 };
const TOP_RIGHT_SPAWN = { x: 13, y: 1 };

// 1 = wall, 2 = power orb, 0 = dot, 3 = empty corridor
const BASE_MAP: number[][] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 3, 1],
  [1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 1],
  [1, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 0, 1, 1, 3, 1, 1, 0, 1, 1, 0, 1],
  [1, 0, 0, 0, 0, 1, 3, 3, 3, 1, 0, 0, 0, 0, 1],
  [1, 1, 1, 0, 1, 1, 3, 3, 3, 1, 1, 0, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 1, 1, 0, 1, 1, 1, 1, 1, 0, 1, 1, 0, 1],
  [1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
  [1, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
  [1, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 2, 0, 0, 1],
  [1, 0, 1, 1, 1, 1, 0, 1, 0, 1, 1, 1, 1, 0, 1],
  [1, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

interface Mover {
  x: number;
  y: number;
  dx: number;
  dy: number;
  lastCx: number;
  lastCy: number;
}

interface Bot extends Mover {
  color: string;
}

export function MazeChompGame() {
  const { recordGameSession, settings, tournamentMatch, lobbyMatch, reportLobbyLive } = useApp();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const diffCfg = getDifficultyConfig(
    tournamentMatch?.difficulty ?? lobbyMatch?.difficulty ?? settings.difficulty
  );
  const diffRef = useRef(diffCfg);
  diffRef.current = diffCfg;

  const isTourneyRef = useRef(Boolean(tournamentMatch));
  isTourneyRef.current = Boolean(tournamentMatch);
  const lobbyMatchRef = useRef(lobbyMatch);
  lobbyMatchRef.current = lobbyMatch;

  const startLvl = tournamentMatch?.level ?? 1;

  const [gameState, setGameState] = useState<PlayState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [aiScore, setAiScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [level, setLevel] = useState(startLvl);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const gridRef = useRef<number[][]>([]);
  const dotsLeftRef = useRef(0);
  const playerRef = useRef<Mover & { wantDx: number; wantDy: number }>({
    x: BOTTOM_LEFT_SPAWN.x,
    y: BOTTOM_LEFT_SPAWN.y,
    dx: 1,
    dy: 0,
    wantDx: 1,
    wantDy: 0,
    lastCx: -1,
    lastCy: -1,
  });
  const aiRivalRef = useRef<Mover & { invuln: number }>({
    x: TOP_RIGHT_SPAWN.x,
    y: TOP_RIGHT_SPAWN.y,
    dx: -1,
    dy: 0,
    lastCx: -1,
    lastCy: -1,
    invuln: 0,
  });
  const oppDrawRef = useRef({
    x: TOP_RIGHT_SPAWN.x,
    y: TOP_RIGHT_SPAWN.y,
    dx: -1,
    dy: 0,
  });
  const oppTargetRef = useRef({
    x: TOP_RIGHT_SPAWN.x,
    y: TOP_RIGHT_SPAWN.y,
    dx: -1,
    dy: 0,
    lastKey: '',
    age: 0,
  });
  const botsRef = useRef<Bot[]>([]);
  const powerTimerRef = useRef(0);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const livesRef = useRef(3);
  const levelRef = useRef(startLvl);
  const elapsedRef = useRef(0);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const getLocalSpawn = useCallback(() => {
    const activeLobby = lobbyMatchRef.current;
    // In Multiplayer: Host starts Bottom-Left, Guest starts Top-Right on the same maze!
    if (activeLobby && activeLobby.role === 'guest') {
      return { ...TOP_RIGHT_SPAWN, dx: -1, dy: 0 };
    }
    return { ...BOTTOM_LEFT_SPAWN, dx: 1, dy: 0 };
  }, []);

  const getRivalSpawn = useCallback(() => {
    const activeLobby = lobbyMatchRef.current;
    if (activeLobby && activeLobby.role === 'guest') {
      return { ...BOTTOM_LEFT_SPAWN, dx: 1, dy: 0 };
    }
    return { ...TOP_RIGHT_SPAWN, dx: -1, dy: 0 };
  }, []);

  const resetPositions = useCallback(() => {
    const local = getLocalSpawn();
    const rival = getRivalSpawn();
    playerRef.current = {
      x: local.x,
      y: local.y,
      dx: local.dx,
      dy: local.dy,
      wantDx: local.dx,
      wantDy: local.dy,
      lastCx: -1,
      lastCy: -1,
    };
    aiRivalRef.current = {
      x: rival.x,
      y: rival.y,
      dx: rival.dx,
      dy: rival.dy,
      lastCx: -1,
      lastCy: -1,
      invuln: 1.0,
    };
    oppDrawRef.current = { x: rival.x, y: rival.y, dx: rival.dx, dy: rival.dy };
    oppTargetRef.current = { x: rival.x, y: rival.y, dx: rival.dx, dy: rival.dy, lastKey: '', age: 0 };
    botsRef.current = [
      { x: 7, y: 5, dx: 1, dy: 0, lastCx: -1, lastCy: -1, color: '#F43F5E' },
      { x: 6, y: 6, dx: -1, dy: 0, lastCx: -1, lastCy: -1, color: '#38BDF8' },
      { x: 8, y: 6, dx: 0, dy: 1, lastCx: -1, lastCy: -1, color: '#A855F7' },
      { x: 7, y: 6, dx: 0, dy: -1, lastCx: -1, lastCy: -1, color: '#F97316' },
    ];
  }, [getLocalSpawn, getRivalSpawn]);

  const loadLevel = useCallback(
    (lvl: number) => {
      let count = 0;
      gridRef.current = BASE_MAP.map((r) =>
        r.map((v) => {
          if (v === 0 || v === 2) count += 1;
          return v;
        })
      );
      dotsLeftRef.current = count;
      levelRef.current = lvl;
      setLevel(lvl);
      powerTimerRef.current = 0;
      resetPositions();
    },
    [resetPositions]
  );

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      const finalWon = isTourneyRef.current
        ? scoreRef.current >= aiScoreRef.current
        : won || scoreRef.current >= 450;
      if (finalWon) {
        sound.playWin();
        sound.playCrowdCheer('win');
      } else {
        sound.playGameOver();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'mazechomp',
        score: scoreRef.current,
        won: finalWon,
        durationSeconds: elapsedRef.current,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const drawChomper = (
    ctx: CanvasRenderingContext2D,
    gx: number,
    gy: number,
    dx: number,
    dy: number,
    color: string,
    elapsed: number,
    tag?: string,
    ringColor?: string
  ) => {
    const px = gx * CELL + CELL / 2;
    const py = gy * CELL + CELL / 2;
    const moving = dx !== 0 || dy !== 0;
    const mouth = moving ? (Math.sin(elapsed * 16) + 1) * 0.24 + 0.08 : 0.25;
    const ang = dx === 1 ? 0 : dx === -1 ? Math.PI : dy === 1 ? Math.PI / 2 : dy === -1 ? -Math.PI / 2 : 0;

    if (ringColor) {
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(px, py, 11.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 9.2, ang + mouth, ang + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();

    if (tag) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 7.5px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(tag, px, py - 12);
    }
  };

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

    ctx.fillStyle = '#060A17';
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, H / 2, 16, W / 2, H / 2, W * 0.7);
    glow.addColorStop(0, 'rgba(37, 99, 235, 0.14)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Subtle corner start-pad highlights (Bottom-Left & Top-Right)
    const activeLobby = lobbyMatchRef.current;
    if (isTourneyRef.current || activeLobby) {
      ctx.fillStyle = activeLobby ? 'rgba(56, 189, 248, 0.2)' : 'rgba(250, 204, 21, 0.16)';
      ctx.fillRect(BOTTOM_LEFT_SPAWN.x * CELL + 2, BOTTOM_LEFT_SPAWN.y * CELL + 2, CELL - 4, CELL - 4);
      ctx.fillStyle = isTourneyRef.current ? 'rgba(192, 132, 252, 0.2)' : 'rgba(244, 63, 94, 0.22)';
      ctx.fillRect(TOP_RIGHT_SPAWN.x * CELL + 2, TOP_RIGHT_SPAWN.y * CELL + 2, CELL - 4, CELL - 4);
    }

    const grid = gridRef.current;
    const pulse = 1 + Math.sin(elapsedRef.current * 7) * 0.16;
    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const v = grid[y]?.[x] ?? 0;
        const cx = x * CELL + CELL / 2;
        const cy = y * CELL + CELL / 2;
        if (v === 1) {
          ctx.fillStyle = '#1E3A8A';
          ctx.beginPath();
          ctx.roundRect(x * CELL + 1.5, y * CELL + 1.5, CELL - 3, CELL - 3, 4);
          ctx.fill();
        } else if (v === 0) {
          ctx.fillStyle = '#93C5FD';
          ctx.beginPath();
          ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (v === 2) {
          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.arc(cx, cy, 5.2 * pulse, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Bots (smooth float positions)
    const scared = powerTimerRef.current > 0;
    const blinking = scared && powerTimerRef.current < 2 && Math.floor(elapsedRef.current * 10) % 2 === 0;
    for (const bot of botsRef.current) {
      const bx = bot.x * CELL + CELL / 2;
      const by = bot.y * CELL + CELL / 2;
      ctx.fillStyle = scared ? (blinking ? '#E2E8F0' : '#2563EB') : bot.color;
      ctx.beginPath();
      ctx.arc(bx, by - 1, 8.5, Math.PI, 0);
      ctx.lineTo(bx + 8.5, by + 8.5);
      ctx.lineTo(bx - 8.5, by + 8.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx - 4.5 + bot.dx * 1.2, by - 3.5 + bot.dy * 1.2, 3, 3.5);
      ctx.fillRect(bx + 1.5 + bot.dx * 1.2, by - 3.5 + bot.dy * 1.2, 3, 3.5);
    }

    // Draw Rival / Online Opponent on the exact same shared maze
    if (isTourneyRef.current) {
      const ai = aiRivalRef.current;
      const blink = ai.invuln > 0 && Math.floor(elapsedRef.current * 12) % 2 === 0;
      if (!blink) {
        drawChomper(
          ctx,
          ai.x,
          ai.y,
          ai.dx,
          ai.dy,
          '#C084FC',
          elapsedRef.current,
          'AI',
          'rgba(192, 132, 252, 0.7)'
        );
      }
    } else if (activeLobby) {
      const opp = oppDrawRef.current;
      const oppIsHost = activeLobby.role === 'guest';
      const oppColor = oppIsHost ? '#38BDF8' : '#FB7185';
      const oppRing = oppIsHost ? 'rgba(56, 189, 248, 0.8)' : 'rgba(244, 63, 94, 0.8)';
      const oppTag = activeLobby.opponentName.slice(0, 6).toUpperCase();
      drawChomper(
        ctx,
        opp.x,
        opp.y,
        opp.dx,
        opp.dy,
        oppColor,
        elapsedRef.current,
        oppTag,
        oppRing
      );
    }

    // Local Player Chomper (Host = Blue, Challenger = Red in lobby; Gold in solo/AI)
    const p = playerRef.current;
    const playerColor = activeLobby
      ? activeLobby.role === 'host'
        ? '#38BDF8'
        : '#FB7185'
      : '#FACC15';
    drawChomper(
      ctx,
      p.x,
      p.y,
      p.dx,
      p.dy,
      playerColor,
      elapsedRef.current,
      isTourneyRef.current || activeLobby ? 'YOU' : undefined
    );
  }, []);

  const startGame = useCallback(() => {
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    livesRef.current = 3;
    elapsedRef.current = 0;
    sessionRecordedRef.current = false;
    setScore(0);
    setAiScore(0);
    setLives(3);
    setRewardSummary(null);
    loadLevel(tournamentMatch?.level ?? 1);
    sound.playTap();
    setGameState('PLAYING');
    requestAnimationFrame(() => draw());
  }, [draw, loadLevel, tournamentMatch?.level]);

  const togglePause = useCallback(() => {
    setGameState((p) => (p === 'PLAYING' ? 'PAUSED' : p === 'PAUSED' ? 'PLAYING' : p));
  }, []);

  const setDir = useCallback((dx: number, dy: number) => {
    const p = playerRef.current;
    if (p.wantDx !== dx || p.wantDy !== dy) {
      haptics.move();
    }
    p.wantDx = dx;
    p.wantDy = dy;
    if (p.dx === -dx && p.dy === -dy) {
      p.dx = dx;
      p.dy = dy;
    }
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let last = performance.now();

    const canWalk = (gx: number, gy: number) =>
      gx >= 0 && gx < GRID_W && gy >= 0 && gy < GRID_H && gridRef.current[gy]?.[gx] !== 1;

    const advanceMover = (
      m: Mover,
      speed: number,
      dt: number,
      chooseDir: (cx: number, cy: number) => void,
      allowCornerSnap = false
    ) => {
      const dist = speed * dt;
      if (m.dx === 0 && m.dy === 0) {
        const cx = Math.round(m.x);
        const cy = Math.round(m.y);
        m.lastCx = cx;
        m.lastCy = cy;
        chooseDir(cx, cy);
        if (m.dx === 0 && m.dy === 0) return;
      }

      const nextX = m.x + m.dx * dist;
      const nextY = m.y + m.dy * dist;

      const cx = Math.round(m.x);
      const cy = Math.round(m.y);
      const crossedX = m.dx > 0 ? m.x <= cx && nextX >= cx : m.dx < 0 ? m.x >= cx && nextX <= cx : false;
      const crossedY = m.dy > 0 ? m.y <= cy && nextY >= cy : m.dy < 0 ? m.y >= cy && nextY <= cy : false;
      const nearCenter =
        Math.abs(m.x - cx) < (allowCornerSnap ? 0.18 : 0.05) &&
        Math.abs(m.y - cy) < (allowCornerSnap ? 0.18 : 0.05);
      const newTile = m.lastCx !== cx || m.lastCy !== cy;

      if (crossedX || crossedY || (nearCenter && (newTile || allowCornerSnap))) {
        const prevDx = m.dx;
        const prevDy = m.dy;
        if (crossedX || crossedY || newTile) {
          m.lastCx = cx;
          m.lastCy = cy;
        }
        chooseDir(cx, cy);
        if (m.dx !== prevDx || m.dy !== prevDy) {
          m.x = cx;
          m.y = cy;
        }
        if (!canWalk(cx + m.dx, cy + m.dy)) {
          m.x = cx;
          m.y = cy;
          m.dx = 0;
          m.dy = 0;
          return;
        }
      }

      if (m.dx !== 0) m.y = Math.round(m.y);
      if (m.dy !== 0) m.x = Math.round(m.x);
      m.x += m.dx * dist;
      m.y += m.dy * dist;
    };

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - last) / 1000);
      last = now;
      elapsedRef.current += dt;
      if (powerTimerRef.current > 0) powerTimerRef.current = Math.max(0, powerTimerRef.current - dt);

      const p = playerRef.current;
      const playerSpeed = Math.min(7.2, 5.8 + (levelRef.current - 1) * 0.3);

      advanceMover(
        p,
        playerSpeed,
        dt,
        (cx, cy) => {
          if (canWalk(cx + p.wantDx, cy + p.wantDy)) {
            p.dx = p.wantDx;
            p.dy = p.wantDy;
          } else if (!canWalk(cx + p.dx, cy + p.dy)) {
            p.dx = 0;
            p.dy = 0;
          }
        },
        true
      );

      // Collect pellets at player's current cell
      const cellX = Math.round(p.x);
      const cellY = Math.round(p.y);
      if (Math.hypot(p.x - cellX, p.y - cellY) < 0.35) {
        const cellVal = gridRef.current[cellY]?.[cellX];
        if (cellVal === 0 || cellVal === 2) {
          gridRef.current[cellY][cellX] = 3;
          dotsLeftRef.current -= 1;
          if (cellVal === 2) {
            powerTimerRef.current = 7 * diffRef.current.powerUpDurationScale;
            scoreRef.current += 50;
            sound.playPowerUp();
            haptics.powerUp();
          } else {
            scoreRef.current += 10;
            sound.playTap();
          }
          setScore(scoreRef.current);

          if (dotsLeftRef.current <= 0) {
            scoreRef.current += 200;
            setScore(scoreRef.current);
            sound.playLevelUp();
            sound.playCrowdCheer('goal');
            loadLevel(levelRef.current + 1);
            draw();
            animId = requestAnimationFrame(loop);
            return;
          }
        }
      }

      // Sync multiplayer live position & update opponent interpolation on shared board
      const activeLobby = lobbyMatchRef.current;
      if (activeLobby) {
        reportLobbyLive({
          x: p.x,
          y: p.y,
          bx: p.dx,
          by: p.dy,
          p: powerTimerRef.current > 0 ? 1 : 0,
          s: livesRef.current,
        });
        const live = activeLobby.opponentLive;
        if (live) {
          const tgt = oppTargetRef.current;
          const liveKey = `${live.x}:${live.y}:${live.bx ?? 0}:${live.by ?? 0}`;
          if (liveKey !== tgt.lastKey) {
            tgt.lastKey = liveKey;
            tgt.x = live.x;
            tgt.y = live.y;
            tgt.dx = typeof live.bx === 'number' ? live.bx : tgt.dx;
            tgt.dy = typeof live.by === 'number' ? live.by : tgt.dy;
            tgt.age = 0;
          } else {
            tgt.age = Math.min(0.22, tgt.age + dt);
          }

          let predX = tgt.x;
          let predY = tgt.y;
          if ((tgt.dx !== 0 || tgt.dy !== 0) && tgt.age > 0) {
            const stepTiles = Math.min(0.75, playerSpeed * tgt.age);
            const lookX = Math.round(tgt.x + tgt.dx * Math.ceil(stepTiles));
            const lookY = Math.round(tgt.y + tgt.dy * Math.ceil(stepTiles));
            if (canWalk(lookX, lookY)) {
              predX = tgt.x + tgt.dx * stepTiles;
              predY = tgt.y + tgt.dy * stepTiles;
            }
          }

          if (Math.hypot(predX - oppDrawRef.current.x, predY - oppDrawRef.current.y) > 4) {
            oppDrawRef.current.x = predX;
            oppDrawRef.current.y = predY;
          } else {
            oppDrawRef.current.x += (predX - oppDrawRef.current.x) * Math.min(1, dt * 14);
            oppDrawRef.current.y += (predY - oppDrawRef.current.y) * Math.min(1, dt * 14);
          }
          oppDrawRef.current.dx = tgt.dx;
          oppDrawRef.current.dy = tgt.dy;

          const ox = Math.round(live.x);
          const oy = Math.round(live.y);
          const oppCell = gridRef.current[oy]?.[ox];
          if ((oppCell === 0 || oppCell === 2) && Math.hypot(live.x - ox, live.y - oy) < 0.45) {
            gridRef.current[oy][ox] = 3;
            dotsLeftRef.current = Math.max(0, dotsLeftRef.current - 1);
            if (dotsLeftRef.current <= 0) {
              loadLevel(levelRef.current + 1);
              draw();
              animId = requestAnimationFrame(loop);
              return;
            }
          }
        }
      }

      // Shared-screen AI Rival Chomper during AI Tournament
      if (isTourneyRef.current) {
        const ai = aiRivalRef.current;
        if (ai.invuln > 0) ai.invuln = Math.max(0, ai.invuln - dt);
        const aiSpeed = Math.min(6.7, playerSpeed * (0.86 + diffRef.current.aiSmartness * 0.14));

        advanceMover(
          ai,
          aiSpeed,
          dt,
          (cx, cy) => {
            const dirs = [
              { dx: 1, dy: 0 },
              { dx: -1, dy: 0 },
              { dx: 0, dy: 1 },
              { dx: 0, dy: -1 },
            ].filter((d) => canWalk(cx + d.dx, cy + d.dy));
            const nonReverse = dirs.filter((d) => !(d.dx === -ai.dx && d.dy === -ai.dy));
            const choices = nonReverse.length > 0 ? nonReverse : dirs;
            if (choices.length === 0) return;

            const scored = choices.map((d) => {
              const nx = cx + d.dx;
              const ny = cy + d.dy;
              let val = 0;
              const cell = gridRef.current[ny]?.[nx];
              if (cell === 2) val += 45;
              else if (cell === 0) val += 22;

              // Look 2-3 tiles ahead along corridor for dots
              for (let step = 2; step <= 3; step++) {
                const fx = nx + d.dx * (step - 1);
                const fy = ny + d.dy * (step - 1);
                if (!canWalk(fx, fy)) break;
                const fc = gridRef.current[fy]?.[fx];
                if (fc === 2) val += 20;
                else if (fc === 0) val += 9;
              }

              // React to nearby patrol bots
              const scaredBots = powerTimerRef.current > 0;
              for (const b of botsRef.current) {
                const dist = Math.hypot(nx - b.x, ny - b.y);
                if (dist < 2.6) {
                  val += scaredBots ? 35 / Math.max(0.5, dist) : -48 / Math.max(0.4, dist);
                }
              }

              val += (Math.random() - 0.5) * (1 - diffRef.current.aiSmartness * 0.6) * 14;
              return { d, val };
            });

            scored.sort((a, b) => b.val - a.val);
            ai.dx = scored[0].d.dx;
            ai.dy = scored[0].d.dy;
          },
          true
        );

        const acx = Math.round(ai.x);
        const acy = Math.round(ai.y);
        if (Math.hypot(ai.x - acx, ai.y - acy) < 0.35) {
          const cellVal = gridRef.current[acy]?.[acx];
          if (cellVal === 0 || cellVal === 2) {
            gridRef.current[acy][acx] = 3;
            dotsLeftRef.current -= 1;
            if (cellVal === 2) {
              powerTimerRef.current = 7 * diffRef.current.powerUpDurationScale;
              aiScoreRef.current += 50;
            } else {
              aiScoreRef.current += 10;
            }
            setAiScore(aiScoreRef.current);

            if (dotsLeftRef.current <= 0) {
              aiScoreRef.current += 200;
              setAiScore(aiScoreRef.current);
              loadLevel(levelRef.current + 1);
              draw();
              animId = requestAnimationFrame(loop);
              return;
            }
          }
        }
      }

      // Smooth 60fps patrol bot movement
      const scared = powerTimerRef.current > 0;
      const baseBotSpeed = Math.min(6.4, (4.3 + (levelRef.current - 1) * 0.25) * diffRef.current.speedScale);
      const botSpeed = scared ? baseBotSpeed * 0.62 : baseBotSpeed;

      for (const bot of botsRef.current) {
        let choseThisTile = false;
        advanceMover(bot, botSpeed, dt, (cx, cy) => {
          if (choseThisTile) return;
          choseThisTile = true;
          const dirs = [
            { dx: 1, dy: 0 },
            { dx: -1, dy: 0 },
            { dx: 0, dy: 1 },
            { dx: 0, dy: -1 },
          ].filter((d) => canWalk(cx + d.dx, cy + d.dy));
          const nonReverse = dirs.filter((d) => !(d.dx === -bot.dx && d.dy === -bot.dy));
          const choices = nonReverse.length > 0 ? nonReverse : dirs;
          if (choices.length > 0) {
            if (Math.random() < diffRef.current.aiSmartness * 0.6) {
              const target =
                isTourneyRef.current &&
                Math.hypot(aiRivalRef.current.x - cx, aiRivalRef.current.y - cy) <
                  Math.hypot(p.x - cx, p.y - cy)
                  ? aiRivalRef.current
                  : p;
              choices.sort((a, b) => {
                const da = Math.hypot(cx + a.dx - target.x, cy + a.dy - target.y);
                const db = Math.hypot(cx + b.dx - target.x, cy + b.dy - target.y);
                return scared ? db - da : da - db;
              });
              bot.dx = choices[0].dx;
              bot.dy = choices[0].dy;
            } else {
              const pick = choices[Math.floor(Math.random() * choices.length)];
              bot.dx = pick.dx;
              bot.dy = pick.dy;
            }
          }
        });
      }

      // Smooth circle collisions for Player & AI Rival
      for (const bot of botsRef.current) {
        if (Math.hypot(bot.x - p.x, bot.y - p.y) < 0.62) {
          if (scared) {
            bot.x = 7;
            bot.y = 5;
            bot.dx = 1;
            bot.dy = 0;
            scoreRef.current += 100;
            setScore(scoreRef.current);
            sound.playMatch();
            haptics.impact();
          } else {
            livesRef.current -= 1;
            setLives(livesRef.current);
            sound.playExplosion();
            haptics.error();
            if (livesRef.current <= 0) {
              finishGame(false);
              return;
            }
            resetPositions();
            break;
          }
        }

        if (isTourneyRef.current && aiRivalRef.current.invuln <= 0) {
          const ai = aiRivalRef.current;
          if (Math.hypot(bot.x - ai.x, bot.y - ai.y) < 0.62) {
            if (scared) {
              bot.x = 7;
              bot.y = 5;
              aiScoreRef.current += 100;
              setAiScore(aiScoreRef.current);
            } else {
              ai.x = TOP_RIGHT_SPAWN.x;
              ai.y = TOP_RIGHT_SPAWN.y;
              ai.dx = -1;
              ai.dy = 0;
              ai.invuln = 1.6;
            }
          }
        }
      }

      draw();
      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [draw, finishGame, gameState, loadLevel, reportLobbyLive, resetPositions]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        setDir(-1, 0);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setDir(1, 0);
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        setDir(0, -1);
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        setDir(0, 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setDir, togglePause]);

  return (
    <GameLayout
      gameId="mazechomp"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch ? aiScore : undefined}
      won={tournamentMatch ? score >= aiScore : score >= 450}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3">
          <span className="font-mono text-xs font-bold text-sky-400">L{level}</span>
          <div className="flex items-center gap-1">
            {[1, 2, 3].map((n) => (
              <Heart
                key={n}
                className={`w-4 h-4 ${
                  n <= lives ? 'text-rose-500 fill-rose-500' : 'text-slate-300 dark:text-slate-700'
                }`}
              />
            ))}
          </div>
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2.5">
        {(tournamentMatch || lobbyMatch) && (
          <div className="w-full max-w-[330px] px-3 py-1 rounded-xl bg-slate-900 border border-slate-800 text-[11px] font-semibold text-sky-300 text-center">
            {lobbyMatch
              ? lobbyMatch.role === 'guest'
                ? 'Shared Maze: You start Top-Right · Host starts Bottom-Left'
                : 'Shared Maze: You start Bottom-Left · Guest starts Top-Right'
              : 'Shared Maze: You start Bottom-Left · AI Rival starts Top-Right'}
          </div>
        )}

        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            onPointerDown={(e) => {
              swipeStartRef.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              const s = swipeStartRef.current;
              if (!s) return;
              const dx = e.clientX - s.x;
              const dy = e.clientY - s.y;
              if (Math.hypot(dx, dy) < 14) return;
              if (Math.abs(dx) > Math.abs(dy)) setDir(dx > 0 ? 1 : -1, 0);
              else setDir(0, dy > 0 ? 1 : -1);
              swipeStartRef.current = { x: e.clientX, y: e.clientY };
            }}
            onPointerUp={() => {
              swipeStartRef.current = null;
            }}
            onPointerCancel={() => {
              swipeStartRef.current = null;
            }}
            className="block w-[300px] h-[300px] sm:w-[330px] sm:h-[330px] rounded-xl touch-none"
          />
        </div>

        <div className="grid grid-cols-3 gap-2 w-48 touch-none">
          <div />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setDir(0, -1);
            }}
            className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
            aria-label="Up"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setDir(-1, 0);
            }}
            className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
            aria-label="Left"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setDir(0, 1);
            }}
            className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
            aria-label="Down"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setDir(1, 0);
            }}
            className="min-h-[48px] rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 active:bg-blue-600 active:text-white flex items-center justify-center cursor-pointer touch-none select-none"
            aria-label="Right"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </GameLayout>
  );
}
