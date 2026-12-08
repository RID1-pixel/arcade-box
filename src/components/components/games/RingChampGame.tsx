import { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Shield, Wind, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { SessionRewardSummary } from '../../types';
import { getDifficultyConfig } from '../../utils/difficulty';
import { haptics } from '../../utils/haptics';
import { HoldButton } from '../../utils/multiTouch';
import { ParticleSystem } from '../../utils/particles';
import { sound } from '../../utils/sound';
import { GameLayout, PlayState } from './GameLayout';

const W = 340;
const H = 340;
const TOTAL_ROUNDS = 3;

const RIVAL_TITLES = ['Kid Spark', 'Iron Cruz', 'Duke Nova'];

export function RingChampGame() {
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
  const [matchWon, setMatchWon] = useState(false);
  const [round, setRound] = useState(1);
  const [playerHp, setPlayerHp] = useState(100);
  const [enemyHp, setEnemyHp] = useState(100);
  const [stamina, setStamina] = useState(100);
  const [superCharge, setSuperCharge] = useState(0);
  const [blocking, setBlocking] = useState(false);
  const [rewardSummary, setRewardSummary] = useState<SessionRewardSummary | null>(null);

  const playerHpRef = useRef(100);
  const enemyHpRef = useRef(100);
  const enemyMaxHpRef = useRef(100);
  const staminaRef = useRef(100);
  const superRef = useRef(0);
  const blockingRef = useRef(false);
  const slipRef = useRef<{ dir: -1 | 1; timer: number; cd: number }>({ dir: 1, timer: 0, cd: 0 });
  const playerPunchRef = useRef<{ kind: 'jab' | 'hook' | 'upper'; timer: number; maxTimer: number }>({
    kind: 'jab',
    timer: 0,
    maxTimer: 0.18,
  });
  const counterWindowRef = useRef(0);
  const shakeRef = useRef(0);
  const punchSeqRef = useRef(0);
  const lastPunchCodeRef = useRef(0);
  const lastOppPunchSeqRef = useRef(0);
  const pendingOppStrikeRef = useRef<{ dmg: number; kindCode: number } | null>(null);
  const enemyStateRef = useRef<{
    phase: 'idle' | 'feint' | 'windup' | 'strike' | 'hurt' | 'guard' | 'stagger' | 'weave';
    timer: number;
    bob: number;
    guardBreaksLeft: number;
    comboLeft: number;
    weaveCd: number;
    strikeHand: -1 | 1;
    strikeType: 'cross' | 'hook' | 'upper';
  }>({
    phase: 'idle',
    timer: 0.9,
    bob: 0,
    guardBreaksLeft: 1,
    comboLeft: 0,
    weaveCd: 0,
    strikeHand: 1,
    strikeType: 'cross',
  });
  const comboSpamRef = useRef({ hits: 0, hooks: 0, spamOnGuard: 0, decayTimer: 0 });
  const particlesRef = useRef(new ParticleSystem());
  const roundRef = useRef(1);
  const scoreRef = useRef(0);
  const aiScoreRef = useRef(0);
  const stateRef = useRef<PlayState>('TITLE_MENU');
  const startTimeRef = useRef(Date.now());
  const sessionRecordedRef = useRef(false);

  stateRef.current = gameState;

  const oppLive = lobbyMatch?.opponentLive ?? null;
  const oppFinished = lobbyMatch?.opponentFinished ?? false;

  const finishGame = useCallback(
    (won: boolean) => {
      if (sessionRecordedRef.current) return;
      sessionRecordedRef.current = true;
      setMatchWon(won);
      if (won) {
        sound.playWin();
        sound.playCrowdCheer('win');
      } else {
        sound.playGameOver();
      }
      setGameState('GAME_OVER');
      const summary = recordGameSession({
        gameId: 'boxing',
        score: scoreRef.current,
        won,
        durationSeconds: (Date.now() - startTimeRef.current) / 1000,
      });
      setRewardSummary(summary);
    },
    [recordGameSession]
  );

  const setupRound = useCallback((r: number) => {
    const maxHp = 90 + r * 28;
    roundRef.current = r;
    enemyMaxHpRef.current = maxHp;
    enemyHpRef.current = maxHp;
    enemyStateRef.current = {
      phase: 'idle',
      timer: 0.85,
      bob: 0,
      guardBreaksLeft: r >= 2 ? 2 : 1,
      comboLeft: 0,
      weaveCd: 1.5,
      strikeHand: 1,
      strikeType: 'cross',
    };
    comboSpamRef.current = { hits: 0, hooks: 0, spamOnGuard: 0, decayTimer: 0 };
    counterWindowRef.current = 0;
    setRound(r);
    setEnemyHp(100);
  }, []);

  const handleEnemyDefeated = useCallback(() => {
    scoreRef.current += 160 * roundRef.current;
    setScore(scoreRef.current);
    particlesRef.current.confetti(W / 2, 120, 28);
    if (roundRef.current >= TOTAL_ROUNDS) {
      finishGame(true);
    } else {
      sound.playCrowdCheer('goal');
      sound.playWhistle();
      playerHpRef.current = Math.min(100, playerHpRef.current + 20);
      staminaRef.current = 100;
      setPlayerHp(playerHpRef.current);
      setStamina(100);
      setupRound(roundRef.current + 1);
    }
  }, [finishGame, setupRound]);

  const triggerSlip = useCallback(() => {
    if (stateRef.current !== 'PLAYING') return;
    if (slipRef.current.cd > 0 || slipRef.current.timer > 0) return;
    if (staminaRef.current < 16) {
      particlesRef.current.popup(W / 2, H - 108, 'LOW STAMINA', '#94A3B8');
      return;
    }
    blockingRef.current = false;
    setBlocking(false);
    staminaRef.current = Math.max(0, staminaRef.current - 16);
    setStamina(Math.round(staminaRef.current));
    const nextDir = (slipRef.current.dir * -1) as -1 | 1;
    slipRef.current = { dir: nextDir, timer: 0.34, cd: 0.55 };
    sound.playTap();
    haptics.tap();

    const es = enemyStateRef.current;
    if (es.phase === 'windup' || es.phase === 'strike') {
      counterWindowRef.current = 0.95;
      superRef.current = Math.min(100, superRef.current + 16);
      setSuperCharge(superRef.current);
      particlesRef.current.popup(W / 2 + nextDir * 36, H - 134, 'CLEAN SLIP!', '#38BDF8');
    }
  }, []);

  const throwPunch = useCallback(
    (kind: 'jab' | 'hook' | 'upper') => {
      if (stateRef.current !== 'PLAYING' || blockingRef.current) return;
      if (playerPunchRef.current.timer > 0.04) return;
      if (kind === 'upper' && superRef.current < 100) return;

      const cost = kind === 'upper' ? 0 : kind === 'hook' ? 15 : 8;
      if (!isLobbyRef.current && cost > 0 && staminaRef.current < cost) {
        particlesRef.current.popup(W / 2, H - 104, 'CATCH BREATH!', '#94A3B8');
        sound.playRim();
        return;
      }
      if (!isLobbyRef.current && cost > 0) {
        staminaRef.current = Math.max(0, staminaRef.current - cost);
        setStamina(Math.round(staminaRef.current));
      }

      const dur = kind === 'jab' ? 0.17 : kind === 'upper' ? 0.3 : 0.25;
      playerPunchRef.current = { kind, timer: dur, maxTimer: dur };
      const es = enemyStateRef.current;
      const dCfg = diffRef.current;

      if (kind === 'upper') {
        superRef.current = 0;
        setSuperCharge(0);
      }

      if (isLobbyRef.current) {
        const kindCode = kind === 'upper' ? 3 : kind === 'hook' ? 2 : 1;
        punchSeqRef.current = (punchSeqRef.current % 900) + 1;
        lastPunchCodeRef.current = kindCode;
        reportLobbyLive(
          {
            x: punchSeqRef.current,
            y: kindCode,
            x2: 0,
            p: Math.max(0, Math.round(playerHpRef.current)),
            s: Math.min(100, superRef.current),
            t: scoreRef.current,
          },
          true
        );

        const isGuarding = es.phase === 'guard';
        if (isGuarding && kind === 'jab') {
          particlesRef.current.burst(W / 2, 132, '#64748B', 7, 85, 0);
          particlesRef.current.popup(W / 2, 102, 'GUARDED!', '#CBD5E1');
          sound.playRim();
          haptics.tick();
          return;
        }
        const dmg = kind === 'upper' ? 36 : kind === 'hook' ? (isGuarding ? 10 : 18) : 10;
        scoreRef.current += dmg * 4;
        setScore(scoreRef.current);
        if (kind !== 'upper') {
          superRef.current = Math.min(100, superRef.current + (kind === 'hook' ? 22 : 14));
          setSuperCharge(superRef.current);
        }
        es.phase = 'hurt';
        es.timer = 0.22;
        shakeRef.current = kind === 'upper' ? 0.24 : 0.1;
        particlesRef.current.burst(W / 2, 130, kind === 'upper' ? '#FACC15' : '#38BDF8', 14, 150, 0);
        particlesRef.current.popup(
          W / 2,
          102,
          isGuarding && kind === 'upper' ? 'SHATTER!' : kind === 'upper' ? 'UPPERCUT!' : 'HIT!',
          '#FDE047'
        );
        if (kind === 'upper') {
          sound.playExplosion();
          haptics.win();
        } else {
          sound.playHit();
          haptics.impact();
        }
        return;
      }

      // If AI is currently weaving aside, jabs/hooks whiff unless it's an Uppercut or Counter Window!
      if (es.phase === 'weave' && kind !== 'upper' && counterWindowRef.current <= 0) {
        particlesRef.current.popup(W / 2, 86, 'RIVAL SLIPPED!', '#CBD5E1');
        sound.playTap();
        return;
      }

      // AI Guarding logic
      if (es.phase === 'guard') {
        if (kind === 'upper') {
          const dmg = 44;
          enemyHpRef.current = Math.max(0, enemyHpRef.current - dmg);
          setEnemyHp(Math.round((enemyHpRef.current / enemyMaxHpRef.current) * 100));
          scoreRef.current += dmg * 4;
          setScore(scoreRef.current);
          es.phase = 'stagger';
          es.timer = 1.3;
          shakeRef.current = 0.28;
          comboSpamRef.current = { hits: 0, hooks: 0, spamOnGuard: 0, decayTimer: 0 };
          particlesRef.current.burst(W / 2, 130, '#FACC15', 20, 175, 0);
          particlesRef.current.popup(W / 2, 92, `SHATTER! -${dmg}`, '#FDE047');
          sound.playExplosion();
          haptics.win();
          if (enemyHpRef.current <= 0) handleEnemyDefeated();
          return;
        }

        if (kind === 'hook') {
          es.guardBreaksLeft -= 1;
          const chip = 6;
          enemyHpRef.current = Math.max(1, enemyHpRef.current - chip);
          setEnemyHp(Math.round((enemyHpRef.current / enemyMaxHpRef.current) * 100));
          shakeRef.current = 0.11;
          if (es.guardBreaksLeft <= 0) {
            es.phase = 'stagger';
            es.timer = 1.3;
            comboSpamRef.current = { hits: 0, hooks: 0, spamOnGuard: 0, decayTimer: 0 };
            scoreRef.current += 55;
            setScore(scoreRef.current);
            particlesRef.current.burst(W / 2, 130, '#FB923C', 16, 150, 0);
            particlesRef.current.popup(W / 2, 92, 'GUARD BREAK!', '#FDBA74');
            sound.playBreak();
            haptics.powerUp();
          } else {
            particlesRef.current.burst(W / 2, 132, '#94A3B8', 8, 95, 0);
            particlesRef.current.popup(W / 2, 100, 'CRACK! HOOK AGAIN', '#FDE047');
            sound.playHit();
            haptics.impact();
          }
          return;
        }

        comboSpamRef.current.spamOnGuard += 1;
        particlesRef.current.burst(W / 2, 132, '#64748B', 7, 85, 0);
        particlesRef.current.popup(W / 2, 102, 'BLOCKED · USE HOOK!', '#CBD5E1');
        sound.playRim();
        haptics.tick();

        if (comboSpamRef.current.spamOnGuard >= 3) {
          es.phase = 'windup';
          es.strikeType = 'hook';
          es.strikeHand = Math.random() < 0.5 ? -1 : 1;
          es.timer = Math.max(0.42, 0.58 - roundRef.current * 0.04);
          comboSpamRef.current.spamOnGuard = 0;
          particlesRef.current.popup(W / 2, 74, 'COUNTER INCOMING!', '#F87171');
        }
        return;
      }

      // Smart weave check on predictable heavy hooks (Rounds 2-3, strictly on cooldown so very beatable)
      if (
        kind === 'hook' &&
        counterWindowRef.current <= 0 &&
        es.phase === 'idle' &&
        roundRef.current >= 2 &&
        es.weaveCd <= 0 &&
        Math.random() < (dCfg.aiSmartness > 0.7 ? 0.34 : 0.24)
      ) {
        es.phase = 'weave';
        es.timer = 0.34;
        es.weaveCd = 2.8;
        particlesRef.current.popup(W / 2, 82, 'NICE WEAVE!', '#FDBA74');
        sound.playTap();
        return;
      }

      const dmg = kind === 'upper' ? 40 : kind === 'hook' ? 18 : 10;
      const isCounter = counterWindowRef.current > 0 || es.phase === 'windup' || es.phase === 'stagger';
      const mult = counterWindowRef.current > 0 ? 1.75 : es.phase === 'windup' ? 1.45 : es.phase === 'stagger' ? 1.4 : 1;
      const finalDmg = Math.round(dmg * mult);
      counterWindowRef.current = 0;

      enemyHpRef.current = Math.max(0, enemyHpRef.current - finalDmg);
      setEnemyHp(Math.round((enemyHpRef.current / enemyMaxHpRef.current) * 100));

      if (kind !== 'upper') {
        superRef.current = Math.min(100, superRef.current + (kind === 'hook' ? 22 : 14));
        setSuperCharge(superRef.current);
      }

      const pts = finalDmg * 3;
      scoreRef.current += pts;
      setScore(scoreRef.current);
      shakeRef.current = kind === 'upper' ? 0.26 : kind === 'hook' || isCounter ? 0.14 : 0.06;

      comboSpamRef.current.hits += 1;
      comboSpamRef.current.decayTimer = 1.8;

      const guardThreshold = dCfg.aiSmartness > 0.7 ? 3 : roundRef.current >= 2 ? 3 : 4;
      if (es.phase !== 'stagger' && comboSpamRef.current.hits >= guardThreshold && enemyHpRef.current > 0) {
        es.phase = 'guard';
        es.timer = Math.max(1.05, 1.45 - dCfg.aiSmartness * 0.2);
        es.guardBreaksLeft = roundRef.current >= 2 ? 2 : 1;
        comboSpamRef.current.hits = 0;
        comboSpamRef.current.spamOnGuard = 0;
        particlesRef.current.popup(W / 2, 82, 'RIVAL GUARDS!', '#38BDF8');
      } else if (es.phase !== 'stagger') {
        es.phase = 'hurt';
        es.timer = isCounter ? 0.34 : 0.24;
      }

      particlesRef.current.burst(W / 2, 130, kind === 'upper' ? '#FACC15' : isCounter ? '#4ADE80' : '#38BDF8', 15, 160, 0);
      particlesRef.current.popup(
        W / 2,
        100,
        isCounter ? `COUNTER! -${finalDmg}` : `-${finalDmg}`,
        isCounter ? '#4ADE80' : '#FDE047'
      );
      if (kind === 'upper') {
        sound.playExplosion();
        haptics.win();
      } else if (kind === 'hook') {
        sound.playStrike();
        haptics.impact();
      } else {
        sound.playHit();
        haptics.tap();
      }

      if (enemyHpRef.current <= 0) {
        handleEnemyDefeated();
      }
    },
    [handleEnemyDefeated, reportLobbyLive]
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

    const tSec = performance.now() * 0.001;
    const shakeAmp = shakeRef.current > 0 ? shakeRef.current * 14 : 0;
    const sx = shakeAmp > 0 ? (Math.random() - 0.5) * shakeAmp : 0;
    const sy = shakeAmp > 0 ? (Math.random() - 0.5) * shakeAmp : 0;

    ctx.save();
    ctx.translate(sx, sy);

    // Arena Backdrop + Championship Marquee + Beams
    const arenaGrad = ctx.createLinearGradient(0, 0, 0, H);
    arenaGrad.addColorStop(0, '#070B19');
    arenaGrad.addColorStop(0.55, '#1D1030');
    arenaGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = arenaGrad;
    ctx.fillRect(-10, -10, W + 20, H + 20);

    // Overhead Arena Truss & Marquee
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, W, 24);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.font = '900 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      isLobbyRef.current
        ? 'ONLINE CHAMPIONSHIP BOUT'
        : `BOUT ${roundRef.current}/${TOTAL_ROUNDS} · ${RIVAL_TITLES[roundRef.current - 1] ?? 'CHAMP'}`,
      W / 2,
      16
    );

    // Sweeping spotlights
    const beamShift = Math.sin(tSec * 1.4) * 14;
    ctx.fillStyle = 'rgba(253, 224, 71, 0.08)';
    ctx.beginPath();
    ctx.moveTo(W * 0.18, 22);
    ctx.lineTo(W * 0.02 + beamShift, 226);
    ctx.lineTo(W * 0.48 + beamShift, 226);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.beginPath();
    ctx.moveTo(W * 0.82, 22);
    ctx.lineTo(W * 0.52 - beamShift, 226);
    ctx.lineTo(W * 0.98 - beamShift, 226);
    ctx.closePath();
    ctx.fill();

    // Animated Cheering Crowd Silhouettes
    for (let i = 0; i < 20; i++) {
      const cx = i * 18 + 4;
      const jump = Math.abs(Math.sin(tSec * 4.2 + i * 0.9)) * 3.5;
      const cy = 76 + (i % 2) * 5 - jump;
      ctx.fillStyle = i % 3 === 0 ? '#1E293B' : '#0F172A';
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - 6, cy + 5, 12, 18);
    }

    // Perspective Ring Canvas Mat + Apron
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, 206, W, H - 206);
    const matGrad = ctx.createLinearGradient(0, 206, 0, H);
    matGrad.addColorStop(0, '#334155');
    matGrad.addColorStop(0.28, '#1E293B');
    matGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = matGrad;
    ctx.beginPath();
    ctx.moveTo(12, 206);
    ctx.lineTo(W - 12, 206);
    ctx.lineTo(W + 18, H);
    ctx.lineTo(-18, H);
    ctx.closePath();
    ctx.fill();

    // Ring Center Star Emblem
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(W / 2, 258, 72, 22, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Corner Turnbuckle Posts
    ctx.fillStyle = '#DC2626';
    ctx.fillRect(0, 82, 16, 132);
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(W - 16, 82, 16, 132);
    ctx.fillStyle = '#E2E8F0';
    for (let r = 0; r < 3; r++) {
      ctx.fillRect(14, 92 + r * 34, 8, 10);
      ctx.fillRect(W - 22, 92 + r * 34, 8, 10);
    }

    // Ring Ropes
    const ropeColors = ['#EF4444', '#F8FAFC', '#3B82F6'];
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = ropeColors[i];
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(16, 97 + i * 34);
      ctx.lineTo(W - 16, 97 + i * 34);
      ctx.stroke();
    }

    // Fighter colors
    const amRed = isLobbyRef.current && lobbyRoleRef.current === 'guest';
    const oppTrunk = isLobbyRef.current ? (amRed ? '#2563EB' : '#DC2626') : roundRef.current === 3 ? '#7C3AED' : roundRef.current === 2 ? '#EA580C' : '#DC2626';
    const oppSkin = roundRef.current === 2 ? '#D97706' : '#FDBA74';
    const oppGloveColor = isLobbyRef.current ? (amRed ? '#2563EB' : '#DC2626') : '#E11D48';
    const myGloveFill = amRed ? '#DC2626' : '#2563EB';
    const myGloveStroke = amRed ? '#FCA5A5' : '#93C5FD';

    const es = enemyStateRef.current;
    const weaveX = es.phase === 'weave' ? 32 * es.strikeHand : 0;
    const feintX = es.phase === 'feint' ? -12 * es.strikeHand : 0;
    const ex =
      W / 2 +
      weaveX +
      feintX +
      (es.phase === 'hurt'
        ? (Math.random() - 0.5) * 12
        : es.phase === 'stagger'
          ? Math.sin(es.bob * 3.4) * 14
          : Math.sin(es.bob) * 7);
    const ey = 158 + (es.phase === 'strike' ? 22 : es.phase === 'guard' ? 4 : es.phase === 'weave' ? 10 : 0);

    // Opponent Ground Shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
    ctx.beginPath();
    ctx.ellipse(ex, 224, 42, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunks & Championship Waistband
    ctx.fillStyle = oppTrunk;
    ctx.beginPath();
    ctx.roundRect(ex - 26, ey + 24, 52, 34, 6);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(ex - 26, ey + 24, 52, 7);

    // Sculpted Torso / Shoulders
    ctx.fillStyle = es.phase === 'windup' ? '#FBBF24' : es.phase === 'stagger' ? '#FB923C' : oppSkin;
    ctx.beginPath();
    ctx.moveTo(ex - 36, ey - 22);
    ctx.quadraticCurveTo(ex, ey - 32, ex + 36, ey - 22);
    ctx.lineTo(ex + 26, ey + 26);
    ctx.lineTo(ex - 26, ey + 26);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = es.phase === 'guard' ? '#38BDF8' : 'rgba(15, 23, 42, 0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Pectoral / Ab definition
    ctx.strokeStyle = 'rgba(120, 53, 15, 0.28)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ex - 16, ey - 4);
    ctx.quadraticCurveTo(ex - 6, ey + 2, ex - 2, ey - 6);
    ctx.moveTo(ex + 16, ey - 4);
    ctx.quadraticCurveTo(ex + 6, ey + 2, ex + 2, ey - 6);
    ctx.stroke();

    // Opponent Head & Headband
    ctx.fillStyle = oppSkin;
    ctx.beginPath();
    ctx.arc(ex, ey - 44, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = oppTrunk;
    ctx.fillRect(ex - 20, ey - 58, 40, 7);

    // Eyes / Expression
    ctx.fillStyle = '#0F172A';
    if (es.phase === 'hurt' || es.phase === 'stagger') {
      ctx.lineWidth = 2.2;
      ctx.strokeStyle = '#0F172A';
      ctx.beginPath();
      ctx.moveTo(ex - 10, ey - 46);
      ctx.lineTo(ex - 4, ey - 43);
      ctx.moveTo(ex + 10, ey - 46);
      ctx.lineTo(ex + 4, ey - 43);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(ex - 7, ey - 44, 2.8, 0, Math.PI * 2);
      ctx.arc(ex + 7, ey - 44, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // Determined brow
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 12, ey - 50);
      ctx.lineTo(ex - 3, ey - 47);
      ctx.moveTo(ex + 12, ey - 50);
      ctx.lineTo(ex + 3, ey - 47);
      ctx.stroke();
    }

    // Stagger dizzy stars
    if (es.phase === 'stagger') {
      for (let s = 0; s < 3; s++) {
        const ang = es.bob * 2.5 + (s * Math.PI * 2) / 3;
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(ex + Math.cos(ang) * 26, ey - 70 + Math.sin(ang) * 6, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Opponent Gloves
    const leftActive = es.strikeHand === -1 && (es.phase === 'windup' || es.phase === 'strike');
    const rightActive = es.strikeHand === 1 && (es.phase === 'windup' || es.phase === 'strike');
    const getGlovePos = (side: -1 | 1, active: boolean) => {
      if (es.phase === 'guard') return { gx: ex + side * 14, gy: ey - 38, r: 17 };
      if (active && es.phase === 'windup') return { gx: ex + side * 46, gy: ey - 10, r: 19 };
      if (active && es.phase === 'strike') return { gx: ex + side * 12, gy: ey + 34, r: 22 };
      return { gx: ex + side * 36, gy: ey - 6 + Math.sin(es.bob + side) * 3, r: 15 };
    };
    const lg = getGlovePos(-1, leftActive);
    const rg = getGlovePos(1, rightActive);

    for (const [g, active] of [
      [lg, leftActive],
      [rg, rightActive],
    ] as const) {
      if (active && es.phase === 'windup') {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
        ctx.beginPath();
        ctx.arc(g.gx, g.gy, g.r + 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = active && es.phase === 'windup' ? '#FACC15' : es.phase === 'guard' ? '#0EA5E9' : oppGloveColor;
      ctx.beginPath();
      ctx.arc(g.gx, g.gy, g.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Top Arena Callouts
    ctx.textAlign = 'center';
    if (es.phase === 'guard') {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(ex, ey - 36, 36, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#7DD3FC';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(isLobbyRef.current ? 'GUARD UP! HOOK OR UPPERCUT!' : 'GUARD UP! POWER HOOK TO BREAK!', W / 2, 46);
    } else if (es.phase === 'windup') {
      ctx.fillStyle = '#FDE047';
      ctx.font = '900 12px sans-serif';
      ctx.fillText('INCOMING! HOLD BLOCK OR SLIP!', W / 2, 46);
    } else if (es.phase === 'stagger') {
      ctx.fillStyle = '#4ADE80';
      ctx.font = '900 12px sans-serif';
      ctx.fillText('STAGGERED! UNLOAD COMBOS!', W / 2, 46);
    } else if (counterWindowRef.current > 0) {
      ctx.fillStyle = '#38BDF8';
      ctx.font = '900 12px sans-serif';
      ctx.fillText('COUNTER OPENING! STRIKE NOW!', W / 2, 46);
    }

    // Foreground Player Shoulders & Taped Gloves
    const slipOffset = slipRef.current.timer > 0 ? slipRef.current.dir * 38 : 0;
    const punch = playerPunchRef.current;
    const pRatio = punch.timer > 0 ? Math.sin((punch.timer / punch.maxTimer) * Math.PI) : 0;
    const blockLift = blockingRef.current ? -44 : 0;
    const leftFwd = punch.kind === 'jab' ? -72 * pRatio : 0;
    const rightFwd = punch.kind === 'hook' || punch.kind === 'upper' ? -80 * pRatio : 0;
    const hookCurve = punch.kind === 'hook' ? -24 * pRatio : 0;
    const basePx = W / 2 + slipOffset;

    if (blockingRef.current) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.5)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(basePx, H - 72, 62, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    }

    // Left Glove
    ctx.fillStyle = myGloveFill;
    ctx.beginPath();
    ctx.arc(basePx - 54 + (blockingRef.current ? 18 : 0), H - 50 + blockLift + leftFwd, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = myGloveStroke;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Right Glove
    ctx.fillStyle = punch.kind === 'upper' && punch.timer > 0 ? '#FACC15' : myGloveFill;
    ctx.beginPath();
    ctx.arc(basePx + 54 - (blockingRef.current ? 18 : 0) + hookCurve, H - 50 + blockLift + rightFwd, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = punch.kind === 'upper' && punch.timer > 0 ? '#FEF08A' : myGloveStroke;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Stamina Meter (bottom edge of canvas)
    if (!isLobbyRef.current) {
      const stamPct = Math.max(0, Math.min(1, staminaRef.current / 100));
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.beginPath();
      ctx.roundRect(14, H - 16, 118, 7, 4);
      ctx.fill();
      ctx.fillStyle = stamPct > 0.35 ? '#38BDF8' : '#F97316';
      ctx.beginPath();
      ctx.roundRect(14, H - 16, 118 * stamPct, 7, 4);
      ctx.fill();
    }

    particlesRef.current.draw(ctx);
    ctx.restore();
  }, []);

  const startGame = useCallback(() => {
    playerHpRef.current = 100;
    staminaRef.current = 100;
    superRef.current = 0;
    scoreRef.current = 0;
    aiScoreRef.current = 0;
    blockingRef.current = false;
    slipRef.current = { dir: 1, timer: 0, cd: 0 };
    counterWindowRef.current = 0;
    shakeRef.current = 0;
    punchSeqRef.current = 0;
    lastPunchCodeRef.current = 0;
    lastOppPunchSeqRef.current = 0;
    pendingOppStrikeRef.current = null;
    playerPunchRef.current = { kind: 'jab', timer: 0, maxTimer: 0.18 };
    particlesRef.current.clear();
    setupRound(1);
    if (lobbyMatch) {
      enemyHpRef.current = 100;
      enemyMaxHpRef.current = 100;
      setEnemyHp(100);
    }
    setPlayerHp(100);
    setStamina(100);
    setSuperCharge(0);
    setScore(0);
    setAiScore(0);
    setMatchWon(false);
    setBlocking(false);
    setRewardSummary(null);
    sessionRecordedRef.current = false;
    startTimeRef.current = Date.now();
    sound.playWhistle();
    setGameState('PLAYING');
    if (lobbyMatch) {
      reportLobbyLive({ x: 0, y: 0, x2: 0, p: 100, s: 0, t: 0 }, true);
    }
    requestAnimationFrame(() => draw());
  }, [draw, lobbyMatch, reportLobbyLive, setupRound]);

  // Receive real Opponent Boxer punches, guard, and HP in Lobby Mode
  useEffect(() => {
    if (!lobbyMatch || stateRef.current !== 'PLAYING') return;
    if (oppLive) {
      const oppHpVal = Math.max(0, Math.min(100, Math.round(oppLive.p ?? 100)));
      enemyHpRef.current = oppHpVal;
      setEnemyHp(oppHpVal);

      const oppSeq = Math.round(oppLive.x);
      if (oppSeq > 0 && oppSeq !== lastOppPunchSeqRef.current) {
        lastOppPunchSeqRef.current = oppSeq;
        const kindCode = Math.round(oppLive.y ?? 1);
        const dmg = kindCode === 3 ? 36 : kindCode === 2 ? 18 : 10;
        enemyStateRef.current.phase = 'windup';
        enemyStateRef.current.timer = 0.22;
        pendingOppStrikeRef.current = { dmg, kindCode };
      } else if (
        enemyStateRef.current.phase !== 'windup' &&
        enemyStateRef.current.phase !== 'strike' &&
        enemyStateRef.current.phase !== 'hurt'
      ) {
        enemyStateRef.current.phase = oppLive.x2 === 1 ? 'guard' : 'idle';
      }

      if (oppHpVal <= 0) {
        scoreRef.current += 220;
        setScore(scoreRef.current);
        particlesRef.current.confetti(W / 2, 120, 26);
        finishGame(true);
      }
    } else if (oppFinished && playerHpRef.current > 0) {
      scoreRef.current += 220;
      setScore(scoreRef.current);
      finishGame(true);
    }
  }, [finishGame, lobbyMatch, oppFinished, oppLive]);

  const togglePause = useCallback(() => {
    setGameState((prev) => (prev === 'PLAYING' ? 'PAUSED' : prev === 'PAUSED' ? 'PLAYING' : prev));
  }, []);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let animId = 0;
    let lastTime = performance.now();
    let hudSync = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.032, (now - lastTime) / 1000);
      lastTime = now;

      if (playerPunchRef.current.timer > 0) {
        playerPunchRef.current.timer = Math.max(0, playerPunchRef.current.timer - dt);
      }
      if (slipRef.current.timer > 0) {
        slipRef.current.timer = Math.max(0, slipRef.current.timer - dt);
      }
      if (slipRef.current.cd > 0) {
        slipRef.current.cd = Math.max(0, slipRef.current.cd - dt);
      }
      if (counterWindowRef.current > 0) {
        counterWindowRef.current = Math.max(0, counterWindowRef.current - dt);
      }
      if (shakeRef.current > 0) {
        shakeRef.current = Math.max(0, shakeRef.current - dt);
      }

      if (!isLobbyRef.current) {
        const regen = blockingRef.current ? 10 : 28;
        staminaRef.current = Math.min(100, staminaRef.current + regen * dt);
        hudSync += dt;
        if (hudSync >= 0.1) {
          hudSync = 0;
          setStamina(Math.round(staminaRef.current));
        }
      }

      if (comboSpamRef.current.decayTimer > 0) {
        comboSpamRef.current.decayTimer = Math.max(0, comboSpamRef.current.decayTimer - dt);
        if (comboSpamRef.current.decayTimer === 0) {
          comboSpamRef.current.hits = 0;
        }
      }

      const es = enemyStateRef.current;
      es.bob += dt * 4.5;
      es.timer -= dt;
      if (es.weaveCd > 0) es.weaveCd = Math.max(0, es.weaveCd - dt);

      const dCfg = diffRef.current;
      if (isLobbyRef.current) {
        if (es.timer <= 0) {
          if (es.phase === 'windup' && pendingOppStrikeRef.current) {
            const strike = pendingOppStrikeRef.current;
            pendingOppStrikeRef.current = null;
            es.phase = 'strike';
            es.timer = 0.22;
            if (slipRef.current.timer > 0) {
              superRef.current = Math.min(100, superRef.current + 20);
              setSuperCharge(superRef.current);
              particlesRef.current.popup(W / 2, H - 130, 'SLIPPED!', '#38BDF8');
            } else if (blockingRef.current && strike.kindCode !== 3) {
              sound.playHit();
              haptics.tick();
              superRef.current = Math.min(100, superRef.current + 18);
              setSuperCharge(superRef.current);
              particlesRef.current.burst(W / 2, H - 110, '#38BDF8', 10, 120, 0);
              particlesRef.current.popup(W / 2, H - 130, 'PARRIED!', '#7DD3FC');
            } else {
              const finalDmg = blockingRef.current && strike.kindCode === 3 ? Math.round(strike.dmg * 0.65) : strike.dmg;
              playerHpRef.current = Math.max(0, playerHpRef.current - finalDmg);
              setPlayerHp(playerHpRef.current);
              shakeRef.current = 0.16;
              particlesRef.current.burst(W / 2, H - 70, '#EF4444', 12, 130, 0);
              sound.playError();
              haptics.error();
              reportLobbyLive(
                {
                  x: punchSeqRef.current,
                  y: lastPunchCodeRef.current,
                  x2: blockingRef.current ? 1 : 0,
                  p: Math.max(0, Math.round(playerHpRef.current)),
                  s: Math.min(100, superRef.current),
                  t: scoreRef.current,
                },
                true
              );
              if (playerHpRef.current <= 0) {
                finishGame(false);
                return;
              }
            }
          } else if (es.phase === 'strike' || es.phase === 'hurt' || es.phase === 'stagger') {
            es.phase = oppLive?.x2 === 1 ? 'guard' : 'idle';
            es.timer = 0.4;
          }
        }
        reportLobbyLive({
          x: punchSeqRef.current,
          y: lastPunchCodeRef.current,
          x2: blockingRef.current ? 1 : 0,
          p: Math.max(0, Math.round(playerHpRef.current)),
          s: Math.min(100, superRef.current),
          t: scoreRef.current,
        });
      } else if (es.timer <= 0) {
        if (es.phase === 'idle' || es.phase === 'hurt' || es.phase === 'stagger' || es.phase === 'weave') {
          es.strikeHand = Math.random() < 0.5 ? -1 : 1;
          es.strikeType = roundRef.current >= 2 && Math.random() < 0.45 ? 'hook' : 'cross';
          // Occasional feint before winding up in Round 2-3
          if (roundRef.current >= 2 && es.phase === 'idle' && Math.random() < 0.25) {
            es.phase = 'feint';
            es.timer = 0.24;
          } else {
            es.phase = 'windup';
            const baseWindup = Math.max(0.42, 0.64 - roundRef.current * 0.06);
            es.timer = Math.max(0.38, baseWindup / (0.9 + dCfg.speedScale * 0.16));
            es.comboLeft = roundRef.current >= 2 && Math.random() < 0.4 ? 1 : 0;
          }
        } else if (es.phase === 'feint') {
          es.phase = 'windup';
          es.strikeHand = (es.strikeHand * -1) as -1 | 1;
          const baseWindup = Math.max(0.4, 0.58 - roundRef.current * 0.05);
          es.timer = Math.max(0.36, baseWindup);
          es.comboLeft = 0;
        } else if (es.phase === 'guard') {
          es.phase = 'windup';
          es.strikeType = 'hook';
          es.timer = Math.max(0.42, 0.58 - roundRef.current * 0.05);
          es.comboLeft = roundRef.current >= 2 ? 1 : 0;
          comboSpamRef.current.spamOnGuard = 0;
        } else if (es.phase === 'windup') {
          es.phase = 'strike';
          es.timer = 0.24;
          if (slipRef.current.timer > 0) {
            counterWindowRef.current = 0.95;
            superRef.current = Math.min(100, superRef.current + 22);
            setSuperCharge(superRef.current);
            sound.playTap();
            particlesRef.current.popup(W / 2, H - 134, 'SLIPPED! COUNTER!', '#38BDF8');
          } else if (blockingRef.current) {
            sound.playHit();
            haptics.tick();
            superRef.current = Math.min(100, superRef.current + 18);
            setSuperCharge(superRef.current);
            counterWindowRef.current = 0.72;
            particlesRef.current.burst(W / 2, H - 110, '#38BDF8', 10, 120, 0);
            particlesRef.current.popup(W / 2, H - 130, 'PARRIED! COUNTER NOW!', '#7DD3FC');
          } else {
            const dmg = Math.round((14 + roundRef.current * 4) * (0.86 + dCfg.speedScale * 0.2));
            playerHpRef.current = Math.max(0, playerHpRef.current - dmg);
            setPlayerHp(playerHpRef.current);
            aiScoreRef.current += dmg * 8;
            setAiScore(aiScoreRef.current);
            shakeRef.current = 0.18;
            particlesRef.current.burst(W / 2, H - 70, '#EF4444', 12, 130, 0);
            sound.playError();
            haptics.error();
            if (playerHpRef.current <= 0) {
              aiScoreRef.current += 220;
              setAiScore(aiScoreRef.current);
              finishGame(false);
              return;
            }
          }
        } else if (es.phase === 'strike') {
          if (blockingRef.current || slipRef.current.timer > 0) {
            es.comboLeft = 0;
            es.phase = 'stagger';
            es.timer = 0.8;
          } else if (es.comboLeft > 0) {
            es.comboLeft -= 1;
            es.strikeHand = (es.strikeHand * -1) as -1 | 1;
            es.phase = 'windup';
            es.timer = Math.max(0.36, 0.48 - roundRef.current * 0.03);
            particlesRef.current.popup(W / 2, 72, 'FOLLOW-UP!', '#F87171');
          } else {
            if (dCfg.aiSmartness > 0.45 && Math.random() < 0.36) {
              es.phase = 'guard';
              es.timer = 0.9;
              es.guardBreaksLeft = roundRef.current >= 2 ? 2 : 1;
            } else {
              // Fair recovery opening so player always has tactical counter window
              es.phase = 'idle';
              const baseIdle = Math.max(0.65, 1.0 - roundRef.current * 0.1);
              es.timer = Math.max(0.55, baseIdle);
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
  }, [draw, finishGame, gameState, oppLive, reportLobbyLive]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current !== 'PLAYING' && stateRef.current !== 'PAUSED') return;
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        togglePause();
        return;
      }
      if (stateRef.current !== 'PLAYING') return;
      if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        e.preventDefault();
        throwPunch('jab');
      } else if (e.key === 'z' || e.key === 'Z' || e.key === 'ArrowRight') {
        e.preventDefault();
        throwPunch('hook');
      } else if (e.key === 'x' || e.key === 'X' || e.key === 'ArrowUp') {
        e.preventDefault();
        throwPunch('upper');
      } else if (e.key === ' ' || e.key === 'd' || e.key === 'D' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        triggerSlip();
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        e.preventDefault();
        blockingRef.current = true;
        setBlocking(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        blockingRef.current = false;
        setBlocking(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [throwPunch, togglePause, triggerSlip]);

  return (
    <GameLayout
      gameId="boxing"
      gameState={gameState}
      score={score}
      aiScore={tournamentMatch && !lobbyMatch ? aiScore : undefined}
      tournamentOutcome={tournamentMatch && !lobbyMatch ? (matchWon ? 'player' : 'ai') : undefined}
      won={matchWon}
      rewardSummary={rewardSummary}
      onStart={startGame}
      onPauseToggle={togglePause}
      onRestart={startGame}
      extraHud={
        <div className="flex items-center gap-3.5">
          {!lobbyMatch && (
            <div className="text-center">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Bout</p>
              <p className="font-mono text-base font-bold tabular-nums">
                {round}/{TOTAL_ROUNDS}
              </p>
            </div>
          )}
          <div className="text-center">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">HP</p>
            <p className="font-mono text-base font-bold tabular-nums text-emerald-500">{playerHp}%</p>
          </div>
          {!lobbyMatch && (
            <div className="text-center">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Stam</p>
              <p className="font-mono text-base font-bold tabular-nums text-sky-400">{stamina}%</p>
            </div>
          )}
        </div>
      }
    >
      <div className="w-full max-w-md flex flex-col items-center gap-2.5">
        <div className="w-full max-w-[340px] grid grid-cols-2 gap-3 text-xs">
          <div>
            <div className="flex justify-between mb-1">
              <span className={`font-semibold ${lobbyMatch?.role === 'guest' ? 'text-red-500' : 'text-blue-500'}`}>
                You
              </span>
              <span className="font-mono tabular-nums">{playerHp}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${lobbyMatch?.role === 'guest' ? 'bg-red-500' : 'bg-blue-500'}`}
                style={{ width: `${playerHp}%` }}
              />
            </div>
          </div>
          <div>
            <div className="flex justify-between mb-1">
              <span className={`font-semibold ${lobbyMatch?.role === 'guest' ? 'text-blue-500' : 'text-rose-500'}`}>
                {lobbyMatch ? lobbyMatch.opponentName : RIVAL_TITLES[round - 1] ?? `Rival ${round}`}
              </span>
              <span className="font-mono tabular-nums">{enemyHp}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full ${lobbyMatch?.role === 'guest' ? 'bg-blue-500' : 'bg-rose-500'}`}
                style={{ width: `${enemyHp}%` }}
              />
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-1.5 bg-slate-900 border border-slate-800 shadow-xl">
          <canvas
            ref={canvasRef}
            className="block w-[306px] h-[306px] sm:w-[340px] sm:h-[340px] rounded-xl"
          />
        </div>

        <div className="w-full max-w-[340px] grid grid-cols-2 gap-2">
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              throwPunch('jab');
            }}
            className="min-h-[46px] rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer touch-none"
          >
            <Zap className="w-4 h-4" />
            Jab
          </button>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              throwPunch('hook');
            }}
            className="min-h-[46px] rounded-2xl bg-rose-600 hover:bg-rose-500 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer touch-none"
          >
            <Flame className="w-4 h-4" />
            Power Hook
          </button>
          <HoldButton
            onHoldStart={() => {
              blockingRef.current = true;
              setBlocking(true);
              haptics.tap();
            }}
            onHoldEnd={() => {
              blockingRef.current = false;
              setBlocking(false);
            }}
            className={`min-h-[46px] rounded-2xl border font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer ${
              blocking
                ? 'bg-sky-500 border-sky-400 text-slate-950'
                : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800'
            }`}
          >
            <Shield className="w-4 h-4" />
            Hold Block
          </HoldButton>
          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              triggerSlip();
            }}
            className="min-h-[46px] rounded-2xl bg-cyan-600/90 hover:bg-cyan-500 active:scale-95 text-white font-display font-bold text-sm flex items-center justify-center gap-1.5 cursor-pointer touch-none"
          >
            <Wind className="w-4 h-4" />
            Slip Dodge
          </button>
          <button
            type="button"
            disabled={superCharge < 100}
            onPointerDown={(e) => {
              e.preventDefault();
              throwPunch('upper');
            }}
            className={`col-span-2 min-h-[44px] rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer touch-none ${
              superCharge >= 100
                ? 'bg-amber-400 text-slate-950 shadow-lg shadow-amber-400/25 active:scale-95'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-default'
            }`}
          >
            Uppercut Special ({superCharge}%)
          </button>
        </div>
      </div>
    </GameLayout>
  );
}
