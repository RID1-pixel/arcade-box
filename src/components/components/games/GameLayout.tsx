import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Clock,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SmilePlus,
  Sparkles,
  Swords,
  Users,
  Vibrate,
  Video,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EMOJI_MAP } from '../../data/emojis';
import { GAME_MAP } from '../../data/games';
import { getLobbyScreenMode, getLobbyScreenModeLabel } from '../../data/lobbyModes';
import { GameCategory, GameId, LobbyLiveState, LobbyReaction, SessionRewardSummary } from '../../types';
import { getDifficultyMeta } from '../../utils/difficulty';
import { getMusicTrackForGame, sound } from '../../utils/sound';
import { computeAiTickGain } from '../../utils/tournamentAI';
import { PlayerAvatar } from '../ui/Avatars';
import { DifficultySlider } from '../ui/DifficultySlider';
import { GameArtwork } from '../ui/GameArtwork';
import { GameDetailsModal } from '../ui/GameDetailsModal';

export type PlayState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

function LobbyRivalTelemetryCanvas({
  live,
  category,
  isOpponentHost,
  opponentName,
  finished,
}: {
  live: LobbyLiveState | null | undefined;
  category: GameCategory;
  isOpponentHost: boolean;
  opponentName: string;
  finished: boolean;
}) {
  const miniRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = miniRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = 136;
    const h = 112;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#060B18';
    ctx.fillRect(0, 0, w, h);

    const accent = isOpponentHost ? '#38BDF8' : '#FB7185';
    const gridStroke = isOpponentHost ? 'rgba(56,189,248,0.16)' : 'rgba(244,63,94,0.16)';
    ctx.strokeStyle = gridStroke;
    ctx.lineWidth = 1;

    if (category === 'Sports') {
      ctx.strokeRect(8, 14, w - 16, h - 28);
      ctx.beginPath();
      ctx.moveTo(w / 2, 14);
      ctx.lineTo(w / 2, h - 14);
      ctx.stroke();
    } else if (category === 'Reflex') {
      for (let lane = 1; lane <= 3; lane++) {
        const lx = (w / 4) * lane;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, h);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    } else {
      for (let x = 22; x < w; x += 22) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 22; y < h; y += 22) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    }

    if (!live) {
      ctx.fillStyle = 'rgba(148,163,184,0.85)';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(finished ? 'ROUND COMPLETE' : 'CONNECTING FEED...', w / 2, h / 2);
      ctx.fillStyle = accent;
      ctx.fillText(opponentName.slice(0, 12).toUpperCase(), w / 2, h - 6);
      return;
    }

    const scaleX = live.x > 360 ? 1000 : 350;
    const scaleY = live.y > 430 ? 1000 : 420;
    const px = Math.max(10, Math.min(w - 10, (live.x / scaleX) * w));
    const py = Math.max(14, Math.min(h - 14, (live.y / scaleY) * h));

    if (category === 'Sports') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(px - 16, py - 3, 32, 6, 3);
      ctx.fill();
    } else if (category === 'Reflex') {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(px - 7, py - 10, 14, 20, 4);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      ctx.strokeStyle = isOpponentHost ? 'rgba(56,189,248,0.35)' : 'rgba(251,113,133,0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 14, 0, Math.PI * 2);
      ctx.stroke();

      if (typeof live.x2 === 'number' && live.x2 !== 0) {
        const ang = live.x2 / 100;
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + Math.cos(ang) * 18, py + Math.sin(ang) * 18);
        ctx.stroke();
      }

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    if (typeof live.bx === 'number' && typeof live.by === 'number') {
      const bScaleX = live.bx > 360 ? 1000 : 350;
      const bScaleY = live.by > 430 ? 1000 : 420;
      const bx = Math.max(4, Math.min(w - 4, (live.bx / bScaleX) * w));
      const by = Math.max(4, Math.min(h - 4, (live.by / bScaleY) * h));
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'left';
    if (typeof live.s === 'number') {
      ctx.fillText(`STG ${live.s}`, 6, 11);
    }
    ctx.textAlign = 'right';
    if (typeof live.p === 'number') {
      ctx.fillText(`${live.p}`, w - 6, 11);
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.fillText(opponentName.slice(0, 12).toUpperCase(), w / 2, h - 5);
  }, [live, category, isOpponentHost, opponentName, finished]);

  return (
    <canvas
      ref={miniRef}
      width={136}
      height={112}
      className="rival-feed-canvas w-full h-full block object-contain rounded-lg"
    />
  );
}

interface GameLayoutProps {
  gameId: GameId;
  gameState: PlayState;
  score: number;
  /** Native game-specific score label (e.g. "5-2", "1200 Alt", "4/5 Goals") shown alongside Final Score (points) */
  gameScoreLabel?: string;
  /** Live AI rival score for Tournament Mode (uses real same-map AI when passed, else simulated ticker) */
  aiScore?: number;
  /** Optional explicit outcome for VS games where score alone might tie */
  tournamentOutcome?: 'player' | 'ai' | 'draw';
  extraHud?: React.ReactNode;
  endExtraContent?: React.ReactNode;
  supportsPause?: boolean;
  won?: boolean;
  rewardSummary: SessionRewardSummary | null;
  setupContent?: React.ReactNode;
  onStart: () => void;
  onPauseToggle?: () => void;
  onRestart: () => void;
  children: React.ReactNode;
}

export function GameLayout({
  gameId,
  gameState,
  score,
  gameScoreLabel,
  aiScore,
  tournamentOutcome,
  extraHud,
  endExtraContent,
  supportsPause = true,
  won = false,
  rewardSummary,
  setupContent,
  onStart,
  onPauseToggle,
  onRestart,
  children,
}: GameLayoutProps) {
  const {
    closeGame,
    stats,
    settings,
    profile,
    toggleSound,
    toggleHaptics,
    markGameTested,
    recordGameSession,
    showToast,
    tournamentMatch,
    submitTournamentRound,
    exitTournament,
    lobbyMatch,
    reportLobbyScore,
    reportLobbyLiveFrame,
    sendLobbyReaction,
    advanceLobbyTourneyRound,
    rematchLobbyMatch,
    returnToLobbyRoom,
    exitLobbyToArcade,
    isGameFullscreen,
    toggleGameFullscreen,
  } = useApp();

  const meta = GAME_MAP[gameId];
  const lobbyScreenMode = getLobbyScreenMode(gameId);
  const isMiniScreenMode = lobbyScreenMode === 'mini';
  const gameStats = stats[gameId];
  const highScore = gameStats?.highScore ?? 0;
  const normalizedUnit = meta.scoreUnit && !/^pts$/i.test(meta.scoreUnit) && !/^points$/i.test(meta.scoreUnit)
    ? meta.scoreUnit
    : '';
  const currentGameScoreDisplay =
    gameScoreLabel ??
    (normalizedUnit ? `${score.toLocaleString()} ${normalizedUnit}` : score.toLocaleString());
  const bestGameScoreDisplay =
    gameStats?.nativeBestLabel ??
    (normalizedUnit && highScore > 0 ? `${highScore.toLocaleString()} ${normalizedUnit}` : highScore.toLocaleString());
  const effectiveDifficulty = tournamentMatch
    ? tournamentMatch.difficulty
    : lobbyMatch
      ? lobbyMatch.difficulty
      : settings.difficulty;
  const diffMeta = getDifficultyMeta(effectiveDifficulty);
  const TOURNAMENT_LEVEL_TIME_CAP = 90;
  const hasLevelTimeCap = Boolean(
    tournamentMatch && tournamentMatch.level !== undefined && gameId !== 'brickbreaker'
  );

  // Fallback real-time AI score ticker for games without a native canvas AI rival
  const [simAiScore, setSimAiScore] = useState(0);
  const [tourneyTimeLeft, setTourneyTimeLeft] = useState(TOURNAMENT_LEVEL_TIME_CAP);
  const isFullscreen = isGameFullscreen;
  const [showGamePageModal, setShowGamePageModal] = useState(false);
  const [countdownPhase, setCountdownPhase] = useState<'READY' | 'GO' | null>(null);
  const [showRivalFeed, setShowRivalFeed] = useState(true);
  const [showMinimizedResults, setShowMinimizedResults] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [activeOppReaction, setActiveOppReaction] = useState<LobbyReaction | null>(null);
  const [activeLocalReaction, setActiveLocalReaction] = useState<LobbyReaction | null>(null);
  const lastSeenOppSeqRef = useRef(0);
  const lastSeenLocalSeqRef = useRef(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const countdownTimersRef = useRef<number[]>([]);
  const submittedRoundRef = useRef(false);
  const autoStartedLobbyRoundRef = useRef<string | null>(null);
  const latestScoreRef = useRef(score);
  const latestAiScoreRef = useRef(0);
  const latestOutcomeRef = useRef(tournamentOutcome);
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;

  latestScoreRef.current = score;
  latestOutcomeRef.current = tournamentOutcome;

  useEffect(() => {
    return () => {
      countdownTimersRef.current.forEach((id) => window.clearTimeout(id));
      countdownTimersRef.current = [];
    };
  }, []);

  const lobbyAutoKeyForReactions = lobbyMatch
    ? `${lobbyMatch.mode}_${lobbyMatch.roomId}_${lobbyMatch.matchRound}_${lobbyMatch.tourneyIndex}`
    : null;

  useEffect(() => {
    lastSeenOppSeqRef.current = 0;
    lastSeenLocalSeqRef.current = 0;
    setActiveOppReaction(null);
    setActiveLocalReaction(null);
  }, [lobbyAutoKeyForReactions]);

  // Show incoming & outgoing lobby emojis with unique CSS animation for 3.2s
  const oppReactionSeq = lobbyMatch?.opponentReaction?.seq ?? 0;
  const oppReactionId = lobbyMatch?.opponentReaction?.id;
  useEffect(() => {
    if (!oppReactionId || oppReactionSeq <= 0) {
      if (oppReactionSeq === 0) {
        lastSeenOppSeqRef.current = 0;
        setActiveOppReaction(null);
      }
      return;
    }
    if (oppReactionSeq === lastSeenOppSeqRef.current) return;
    lastSeenOppSeqRef.current = oppReactionSeq;
    setActiveOppReaction({ id: oppReactionId, seq: oppReactionSeq });
    const t = window.setTimeout(() => {
      setActiveOppReaction((cur) => (cur?.seq === oppReactionSeq ? null : cur));
    }, 3200);
    return () => window.clearTimeout(t);
  }, [oppReactionId, oppReactionSeq]);

  const localReactionSeq = lobbyMatch?.localReaction?.seq ?? 0;
  const localReactionId = lobbyMatch?.localReaction?.id;
  useEffect(() => {
    if (!localReactionId || localReactionSeq <= 0) {
      if (localReactionSeq === 0) {
        lastSeenLocalSeqRef.current = 0;
        setActiveLocalReaction(null);
      }
      return;
    }
    if (localReactionSeq === lastSeenLocalSeqRef.current) return;
    lastSeenLocalSeqRef.current = localReactionSeq;
    setActiveLocalReaction({ id: localReactionId, seq: localReactionSeq });
    const t = window.setTimeout(() => {
      setActiveLocalReaction((cur) => (cur?.seq === localReactionSeq ? null : cur));
    }, 2600);
    return () => window.clearTimeout(t);
  }, [localReactionId, localReactionSeq]);

  // Capture live canvas frames only during Mini Screen Lobby matches and stream P2P to opponent
  const lobbyActiveForStream = Boolean(
    lobbyMatch && isMiniScreenMode && lobbyMatch.status === 'playing' && !lobbyMatch.localFinished
  );
  useEffect(() => {
    if (!lobbyActiveForStream || gameState !== 'PLAYING') return;
    if (!captureCanvasRef.current) {
      captureCanvasRef.current = document.createElement('canvas');
    }

    const captureAndSend = () => {
      const stageEl = stageRef.current;
      const cap = captureCanvasRef.current;
      if (!stageEl || !cap) return;
      const candidates = Array.from(stageEl.querySelectorAll('canvas')).filter((c) => {
        if (
          c.classList.contains('rival-feed-canvas') ||
          c.classList.contains('ai-mini-canvas')
        ) {
          return false;
        }
        return c.width >= 24 && c.height >= 24;
      });
      if (candidates.length === 0) return;
      candidates.sort((a, b) => {
        const ra = a.getBoundingClientRect();
        const rb = b.getBoundingClientRect();
        return rb.width * rb.height - ra.width * ra.height;
      });
      const source = candidates[0];
      const maxDim = 136;
      const ratio = source.width / source.height;
      const targetW = ratio >= 1 ? maxDim : Math.max(64, Math.round(maxDim * ratio));
      const targetH = ratio >= 1 ? Math.max(64, Math.round(maxDim / ratio)) : maxDim;
      if (cap.width !== targetW || cap.height !== targetH) {
        cap.width = targetW;
        cap.height = targetH;
      }
      const ctx = cap.getContext('2d');
      if (!ctx) return;
      try {
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(source, 0, 0, targetW, targetH);
        let chosen: string | null = null;
        for (const q of [0.42, 0.28, 0.18]) {
          const candidate = cap.toDataURL('image/webp', q);
          if (candidate.startsWith('data:image/webp') && candidate.length <= 32000) {
            chosen = candidate;
            break;
          }
        }
        if (!chosen) {
          for (const q of [0.4, 0.28, 0.18]) {
            const candidate = cap.toDataURL('image/jpeg', q);
            if (candidate.startsWith('data:image/jpeg') && candidate.length <= 32000) {
              chosen = candidate;
              break;
            }
          }
        }
        if (chosen) {
          reportLobbyLiveFrame(chosen);
        }
      } catch {
        // Ignore cross-origin or transient canvas readback errors
      }
    };

    const kick = window.setTimeout(captureAndSend, 80);
    const timer = window.setInterval(captureAndSend, 145);
    return () => {
      window.clearTimeout(kick);
      window.clearInterval(timer);
    };
  }, [lobbyActiveForStream, gameState, reportLobbyLiveFrame]);

  const toggleFullscreen = async () => {
    await toggleGameFullscreen();
  };

  useEffect(() => {
    if (gameState !== 'GAME_OVER') {
      setShowMinimizedResults(false);
    }
    if (gameState === 'TITLE_MENU') {
      setSimAiScore(0);
      setTourneyTimeLeft(TOURNAMENT_LEVEL_TIME_CAP);
      submittedRoundRef.current = false;
    }
  }, [gameState, gameId]);

  // Adaptive per-game procedural music synchronized with PlayState (no BGM for PatternPulse)
  useEffect(() => {
    if (!settings.soundEnabled || gameId === 'patternpulse') {
      sound.stopMusic(gameId === 'patternpulse');
      return;
    }
    if (gameState === 'PLAYING') {
      sound.startMusic(getMusicTrackForGame(gameId, meta.category));
    } else if (gameState === 'TITLE_MENU') {
      sound.startMusic('home');
    } else {
      sound.stopMusic();
    }
  }, [gameId, gameState, meta.category, settings.soundEnabled]);

  useEffect(() => {
    if (!tournamentMatch || aiScore !== undefined || gameState !== 'PLAYING') return;
    const matchStart = Date.now();
    const timer = window.setInterval(() => {
      const elapsedSec = (Date.now() - matchStart) / 1000;
      const gain = computeAiTickGain(
        gameId,
        effectiveDifficulty,
        0.35,
        latestScoreRef.current,
        elapsedSec
      );
      if (gain > 0) {
        setSimAiScore((prev) => prev + gain);
      }
    }, 350);
    return () => window.clearInterval(timer);
  }, [tournamentMatch, aiScore, gameState, gameId, effectiveDifficulty]);

  const resolvedAiScore = aiScore !== undefined ? aiScore : simAiScore;
  latestAiScoreRef.current = resolvedAiScore;

  // 90-second countdown cap for leveled games in tournaments so rounds stay brisk
  useEffect(() => {
    if (!hasLevelTimeCap || gameState !== 'PLAYING') return;
    const timer = window.setInterval(() => {
      setTourneyTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [hasLevelTimeCap, gameState]);

  useEffect(() => {
    if (
      !hasLevelTimeCap ||
      gameState !== 'PLAYING' ||
      tourneyTimeLeft > 0 ||
      submittedRoundRef.current
    ) {
      return;
    }
    submittedRoundRef.current = true;
    const finalP = latestScoreRef.current;
    const finalAi = latestAiScoreRef.current;
    recordGameSession({
      gameId,
      score: finalP,
      won: finalP >= finalAi,
      durationSeconds: TOURNAMENT_LEVEL_TIME_CAP,
    });
    showToast('⏱ 90s Time Limit Reached!');
    submitTournamentRound(finalP, finalAi, latestOutcomeRef.current);
  }, [
    hasLevelTimeCap,
    gameState,
    tourneyTimeLeft,
    gameId,
    recordGameSession,
    showToast,
    submitTournamentRound,
  ]);

  // Auto-advance from GAME_OVER to Tournament Round Result screen after brief beat
  useEffect(() => {
    if (!tournamentMatch || gameState !== 'GAME_OVER' || submittedRoundRef.current) return;
    const t = window.setTimeout(() => {
      if (!submittedRoundRef.current) {
        submittedRoundRef.current = true;
        submitTournamentRound(score, resolvedAiScore, tournamentOutcome);
      }
    }, 1050);
    return () => window.clearTimeout(t);
  }, [tournamentMatch, gameState, score, resolvedAiScore, tournamentOutcome, submitTournamentRound]);

  const reportedLobbyFinishScoreRef = useRef<number | null>(null);

  // Sync live score & reliably confirm completion to Online/Hotspot Lobby opponent
  const hasLobbyMatch = Boolean(lobbyMatch);
  const lobbyRoomId = lobbyMatch?.roomId;
  const lobbyMatchRound = lobbyMatch?.matchRound;
  const lobbyLocalFinished = Boolean(lobbyMatch?.localFinished);
  useEffect(() => {
    if (!hasLobbyMatch) {
      reportedLobbyFinishScoreRef.current = null;
      return;
    }
    if (gameState === 'PLAYING') {
      reportedLobbyFinishScoreRef.current = null;
      reportLobbyScore(score, false);
      return;
    }
    if (gameState === 'GAME_OVER') {
      if (reportedLobbyFinishScoreRef.current !== score) {
        reportedLobbyFinishScoreRef.current = score;
        reportLobbyScore(score, true);
      }
      if (!lobbyLocalFinished) {
        const retryId = window.setInterval(() => {
          reportLobbyScore(score, true);
        }, 950);
        return () => window.clearInterval(retryId);
      }
    }
  }, [
    hasLobbyMatch,
    lobbyRoomId,
    lobbyMatchRound,
    lobbyLocalFinished,
    gameState,
    score,
    reportLobbyScore,
  ]);

  const runWithCountdown = (action: () => void) => {
    if (countdownPhase !== null) return;
    countdownTimersRef.current.forEach((id) => window.clearTimeout(id));
    countdownTimersRef.current = [];
    setCountdownPhase('READY');
    sound.playTap();
    const t1 = window.setTimeout(() => {
      setCountdownPhase('GO');
      sound.playPowerUp();
    }, 650);
    const t2 = window.setTimeout(() => {
      setCountdownPhase(null);
      countdownTimersRef.current = [];
      action();
    }, 1070);
    countdownTimersRef.current = [t1, t2];
  };

  const handleStart = () => {
    runWithCountdown(() => {
      markGameTested(gameId);
      setSimAiScore(0);
      setTourneyTimeLeft(TOURNAMENT_LEVEL_TIME_CAP);
      submittedRoundRef.current = false;
      reportedLobbyFinishScoreRef.current = null;
      onStartRef.current();
    });
  };

  // Host-only synchronized start: when a lobby match launches, auto-start both Host & Challenger from TITLE_MENU
  const lobbyAutoKey = lobbyMatch
    ? `${lobbyMatch.mode}_${lobbyMatch.roomId}_${lobbyMatch.matchRound}_${lobbyMatch.tourneyIndex}`
    : null;
  const lobbyStatus = lobbyMatch?.status;
  useEffect(() => {
    if (!lobbyAutoKey || lobbyStatus !== 'playing' || gameState !== 'TITLE_MENU') {
      return;
    }
    if (autoStartedLobbyRoundRef.current === lobbyAutoKey) {
      return;
    }
    autoStartedLobbyRoundRef.current = lobbyAutoKey;
    handleStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lobbyAutoKey, lobbyStatus, gameState]);

  const handleRestartWithCountdown = () => {
    runWithCountdown(() => {
      onRestart();
    });
  };

  const handleBackClick = () => {
    if (tournamentMatch) {
      exitTournament();
    } else if (lobbyMatch) {
      void returnToLobbyRoom();
    } else {
      closeGame();
    }
  };

  const isWaitingOnLobbyRival = Boolean(
    lobbyMatch &&
      isMiniScreenMode &&
      gameState === 'GAME_OVER' &&
      !lobbyMatch.opponentFinished &&
      lobbyMatch.status !== 'finished'
  );
  const isSpectatingRival = isWaitingOnLobbyRival && !showMinimizedResults;

  const isActivePlay = gameState !== 'TITLE_MENU';
  const lobbyHasMoreRounds =
    lobbyMatch &&
    lobbyMatch.lobbyType === 'tournament' &&
    lobbyMatch.tourneyIndex + 1 < lobbyMatch.tourneyQueue.length;
  const lobbyHostWinsAfter =
    lobbyMatch && score > lobbyMatch.opponentScore && lobbyMatch.role === 'host'
      ? lobbyMatch.hostWins + 1
      : lobbyMatch && lobbyMatch.opponentFinished && lobbyMatch.opponentScore > score && lobbyMatch.role === 'guest'
        ? lobbyMatch.hostWins + 1
        : lobbyMatch?.hostWins ?? 0;
  const lobbyGuestWinsAfter =
    lobbyMatch && score > lobbyMatch.opponentScore && lobbyMatch.role === 'guest'
      ? lobbyMatch.guestWins + 1
      : lobbyMatch && lobbyMatch.opponentFinished && lobbyMatch.opponentScore > score && lobbyMatch.role === 'host'
        ? lobbyMatch.guestWins + 1
        : lobbyMatch?.guestWins ?? 0;

  return (
    <div
      ref={containerRef}
      className={
        isActivePlay || isFullscreen
          ? `${
              isFullscreen ? 'fixed inset-0 z-50' : ''
            } h-[100dvh] max-h-[100dvh] overflow-hidden flex flex-col bg-slate-50 dark:bg-[#060913] text-slate-900 dark:text-slate-100 select-none`
          : 'min-h-screen flex flex-col bg-slate-50 dark:bg-[#060913] text-slate-900 dark:text-slate-100 select-none'
      }
    >
      {/* Compact Game Top Bar */}
      <header
        className={`sticky top-0 z-30 shrink-0 border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#080D1B]/95 backdrop-blur-md ${
          isFullscreen ? 'pt-2.5 sm:pt-4' : ''
        }`}
      >
        <div
          className={`${isFullscreen ? 'max-w-5xl' : 'max-w-3xl'} mx-auto px-2.5 sm:px-5 flex items-center justify-between gap-2 ${
            isFullscreen ? 'h-12' : isActivePlay ? 'h-11' : 'h-14'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleBackClick}
              className={`${
                isActivePlay ? 'min-h-[38px] min-w-[38px]' : 'min-h-[44px] min-w-[44px]'
              } -ml-1.5 flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer`}
              aria-label={tournamentMatch ? 'Exit Tournament' : 'Back to Arcade'}
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-bold tracking-tight truncate">
                {meta.title}
              </h1>
              {tournamentMatch ? (
                <p className="text-[10px] font-semibold text-amber-500 leading-none truncate">
                  Tourney R{tournamentMatch.round}/{tournamentMatch.totalRounds}
                  {tournamentMatch.level ? ` · Lvl ${tournamentMatch.level}` : ''} ·{' '}
                  {diffMeta.emoji} {diffMeta.label} · {tournamentMatch.playerWins}-{tournamentMatch.aiWins}
                </p>
              ) : lobbyMatch ? (
                <p
                  className={`text-[10px] font-semibold leading-none truncate ${
                    lobbyMatch.role === 'host' ? 'text-sky-400' : 'text-rose-400'
                  }`}
                >
                  {lobbyMatch.role === 'host' ? 'Blue Host' : 'Red Challenger'} ·{' '}
                  {lobbyMatch.lobbyType === 'tournament'
                    ? `Tourney R${lobbyMatch.tourneyIndex + 1}/${lobbyMatch.tourneyLength}`
                    : lobbyMatch.mode === 'hotspot'
                      ? 'Hotspot Match'
                      : 'Online Match'}{' '}
                  · {getLobbyScreenModeLabel(lobbyScreenMode)} · {diffMeta.emoji} {diffMeta.label}
                </p>
              ) : (
                gameState !== 'TITLE_MENU' && (
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-none">
                    {diffMeta.display}
                  </p>
                )
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={toggleHaptics}
              className={`min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                settings.hapticsEnabled
                  ? 'text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              aria-label={settings.hapticsEnabled ? 'Disable haptics' : 'Enable haptics'}
              title={settings.hapticsEnabled ? 'Haptics ON' : 'Haptics OFF'}
            >
              <Vibrate className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleSound}
              className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={settings.soundEnabled ? 'Mute sound' : 'Enable sound'}
              title={settings.soundEnabled ? 'Sound ON' : 'Sound OFF'}
            >
              {settings.soundEnabled ? (
                <Volume2 className="w-5 h-5" />
              ) : (
                <VolumeX className="w-5 h-5 text-slate-400" />
              )}
            </button>

            {supportsPause && (gameState === 'PLAYING' || gameState === 'PAUSED') && onPauseToggle && (
              <button
                type="button"
                onClick={onPauseToggle}
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label={gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
              >
                {gameState === 'PAUSED' ? (
                  <Play className="w-5 h-5 text-blue-500" />
                ) : (
                  <Pause className="w-5 h-5" />
                )}
              </button>
            )}

            {gameState !== 'TITLE_MENU' && !tournamentMatch && !lobbyMatch && (
              <button
                type="button"
                onClick={handleRestartWithCountdown}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Restart game"
              >
                <RotateCcw className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              className={`min-h-[40px] px-2.5 flex items-center justify-center gap-1.5 rounded-xl transition-colors cursor-pointer ${
                isFullscreen
                  ? 'text-blue-600 dark:text-sky-400 bg-blue-600/15 hover:bg-blue-600/25'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen'}
              title={isFullscreen ? 'Exit Full Screen' : 'Full Screen (PC & Mobile)'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4 shrink-0" /> : <Maximize2 className="w-4 h-4 shrink-0" />}
              <span className="hidden sm:inline text-xs font-bold whitespace-nowrap">
                {isFullscreen ? 'Exit Full' : 'Full Screen'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 flex flex-col items-center w-full ${
          isFullscreen ? 'max-w-5xl' : 'max-w-3xl'
        } mx-auto px-2 sm:px-5 ${
          isActivePlay
            ? `${isFullscreen ? 'pt-3 sm:pt-5 pb-3' : 'py-1.5 sm:py-2'} min-h-0 overflow-hidden`
            : isFullscreen
              ? 'pt-5 sm:pt-8 pb-5 overflow-y-auto'
              : 'py-3 sm:py-5'
        }`}
      >
        {gameState === 'TITLE_MENU' ? (
          <div className="w-full max-w-md sm:max-w-lg my-auto space-y-2.5 animate-arcade-pop">
            {/* Tournament / Lobby Round Display sits cleanly ON TOP of the box, never over the thumbnail */}
            {tournamentMatch ? (
              <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#0D1426] border border-amber-500/45 text-white shadow-md">
                <span className="text-xs font-bold flex items-center gap-2 text-amber-400">
                  <Swords className="w-4 h-4 shrink-0" />
                  <span>
                    Round {tournamentMatch.round}/{tournamentMatch.totalRounds}
                    {tournamentMatch.level
                      ? ` · Lvl ${tournamentMatch.level}${hasLevelTimeCap ? ' · 90s Limit' : ''}`
                      : ''}
                  </span>
                </span>
                <span className="font-mono text-xs font-extrabold tabular-nums text-white">
                  {tournamentMatch.playerWins} - {tournamentMatch.aiWins}
                </span>
              </div>
            ) : lobbyMatch ? (
              <div
                className={`flex items-center justify-between px-4 py-2.5 rounded-2xl bg-[#0D1426] border text-white shadow-md ${
                  lobbyMatch.role === 'host' ? 'border-blue-500/60' : 'border-rose-500/60'
                }`}
              >
                <span
                  className={`text-xs font-bold flex items-center gap-2 ${
                    lobbyMatch.role === 'host' ? 'text-sky-400' : 'text-rose-400'
                  }`}
                >
                  {lobbyMatch.mode === 'hotspot' ? (
                    <Wifi className="w-4 h-4 shrink-0" />
                  ) : (
                    <Users className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {lobbyMatch.role === 'host' ? 'Blue Host' : 'Red Challenger'} ·{' '}
                    {lobbyMatch.lobbyType === 'tournament'
                      ? `Tourney R${lobbyMatch.tourneyIndex + 1}/${lobbyMatch.tourneyLength}`
                      : `Match #${lobbyMatch.matchRound}`}
                  </span>
                </span>
                <span
                  className={`font-mono text-xs font-bold ${
                    lobbyMatch.role === 'host' ? 'text-rose-300' : 'text-sky-300'
                  }`}
                >
                  vs {lobbyMatch.opponentName}
                </span>
              </div>
            ) : null}

            <div className="w-full rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/90 overflow-hidden shadow-xl">
              <div className="h-40 sm:h-44 w-full relative">
                <GameArtwork gameId={gameId} className="w-full h-full" />
              </div>

              <div className="p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-blue-600 dark:text-sky-400">
                      {meta.category}
                    </p>
                    <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white mt-0.5">
                      {meta.title}
                    </h2>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">High Score</p>
                    <p className="font-mono text-base sm:text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                      {bestGameScoreDisplay}
                    </p>
                    {gameStats?.nativeBestLabel && (
                      <p className="font-mono text-[10px] font-semibold text-blue-600 dark:text-sky-400 tabular-nums">
                        Final Best: {highScore.toLocaleString()} pts
                      </p>
                    )}
                  </div>
                </div>

                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  {meta.tagline}
                </p>

                {setupContent && <div className="mt-4">{setupContent}</div>}

                <div className="mt-4">
                  {tournamentMatch || lobbyMatch ? (
                    <div className="rounded-2xl bg-slate-50 dark:bg-[#080D1B] border border-slate-200 dark:border-slate-800/90 px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {lobbyMatch ? `vs ${lobbyMatch.opponentName}` : 'AI Difficulty'}
                      </span>
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {diffMeta.display}
                      </span>
                    </div>
                  ) : (
                    <DifficultySlider />
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="text-slate-900 dark:text-white">Controls:</strong>{' '}
                    {meta.controlsSummary}
                  </p>
                </div>

                <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
                  {lobbyMatch ? (
                    <div
                      className={`w-full min-h-[48px] px-5 py-3 rounded-2xl font-display font-bold text-sm flex items-center justify-center gap-2 border ${
                        lobbyMatch.role === 'host'
                          ? 'bg-blue-600/15 border-blue-500/40 text-blue-600 dark:text-sky-300'
                          : 'bg-rose-600/15 border-rose-500/40 text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      <Play className="w-4 h-4 fill-current" />
                      <span>
                        {lobbyMatch.role === 'host'
                          ? 'Starting match for both sides...'
                          : 'Blue Host started match — Launching...'}
                      </span>
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowGamePageModal(true)}
                        className="sm:w-auto min-h-[48px] px-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800/90 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4 text-blue-500" />
                        <span>Game Page</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleStart}
                        className="flex-1 min-h-[48px] px-6 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 active:scale-[0.99] text-white font-display font-bold text-base shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all cursor-pointer"
                      >
                        <Play className="w-5 h-5 fill-current" />
                        {tournamentMatch ? `Start Round ${tournamentMatch.round}` : 'Start Game'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="w-full flex-1 min-h-0 flex flex-col items-center">
            {/* Unified Match / Score HUD — Pinned outside scroll/animation layer so always visible in Fullscreen */}
            {lobbyMatch ? (
              (() => {
                const localIsHost = lobbyMatch.role === 'host';
                const hostName = localIsHost ? profile.name : lobbyMatch.opponentName;
                const guestName = localIsHost ? lobbyMatch.opponentName : profile.name;
                const hostAvatar = localIsHost ? profile.avatarId : lobbyMatch.opponentAvatar;
                const guestAvatar = localIsHost ? lobbyMatch.opponentAvatar : profile.avatarId;
                const hostLiveScore = localIsHost ? score : lobbyMatch.opponentScore;
                const guestLiveScore = localIsHost ? lobbyMatch.opponentScore : score;
                const hostDone = localIsHost ? gameState === 'GAME_OVER' : lobbyMatch.opponentFinished;
                const guestDone = localIsHost ? lobbyMatch.opponentFinished : gameState === 'GAME_OVER';
                return (
                  <div className="w-full max-w-lg mb-1.5 px-3 py-1.5 rounded-2xl bg-gradient-to-r from-blue-600/25 via-[#0D1426] to-rose-600/25 border border-white/15 text-white shrink-0 relative z-30">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar avatarId={hostAvatar} size={24} />
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-sky-300 truncate">
                            {hostName} {localIsHost ? '(You)' : ''} {hostDone ? '✓' : ''}
                          </p>
                          <p className="font-mono text-xs font-extrabold tabular-nums leading-none text-white">
                            {hostLiveScore.toLocaleString()}
                          </p>
                        </div>
                      </div>

                      <div className="text-center shrink-0 px-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 flex items-center justify-center gap-1">
                          {lobbyMatch.mode === 'hotspot' ? <Wifi className="w-3 h-3" /> : <Users className="w-3 h-3" />}
                          {lobbyMatch.lobbyType === 'tournament'
                            ? `R${lobbyMatch.tourneyIndex + 1}/${lobbyMatch.tourneyLength}`
                            : lobbyMatch.mode === 'hotspot'
                              ? 'Hotspot'
                              : 'Online'}
                        </span>
                        <span className="font-mono text-[11px] font-bold">
                          <span className="text-sky-300">{lobbyMatch.hostWins}</span>
                          <span className="text-slate-400"> - </span>
                          <span className="text-rose-300">{lobbyMatch.guestWins}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2 min-w-0 text-right">
                        <div className="min-w-0">
                          <p className="text-[10px] font-bold text-rose-300 truncate">
                            {guestName} {!localIsHost ? '(You)' : ''} {guestDone ? '✓' : ''}
                          </p>
                          <p className="font-mono text-xs font-extrabold tabular-nums leading-none text-white">
                            {guestLiveScore.toLocaleString()}
                          </p>
                        </div>
                        <PlayerAvatar avatarId={guestAvatar} size={24} />
                      </div>
                    </div>

                    {/* Lobby Quick Actions: Toggle Live Rival Feed + Animated Emoji Bar */}
                    <div className="mt-1.5 pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {isMiniScreenMode && (
                          <button
                            type="button"
                            onClick={() => setShowRivalFeed((v) => !v)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                              showRivalFeed
                                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                : 'bg-white/5 border-white/10 text-slate-300'
                            }`}
                          >
                            {showRivalFeed ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                            Mini Screen
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowEmojiPicker((v) => !v)}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold border transition cursor-pointer ${
                            showEmojiPicker
                              ? 'bg-amber-500/25 border-amber-400/50 text-amber-300'
                              : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/15'
                          }`}
                        >
                          <SmilePlus className="w-3 h-3" />
                          Emojis
                        </button>
                      </div>
                      {extraHud && <div className="flex items-center gap-2.5">{extraHud}</div>}
                    </div>

                    {showEmojiPicker && (
                      <div className="mt-1.5 pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-center gap-1.5">
                        {(profile.equippedEmojis ?? [])
                          .slice(0, 5)
                          .map((id) => EMOJI_MAP[id])
                          .filter(Boolean)
                          .map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                sendLobbyReaction(opt.id);
                                setShowEmojiPicker(false);
                              }}
                              title={`${opt.label} (${opt.char})`}
                              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 active:scale-90 border border-white/15 flex items-center justify-center text-base transition cursor-pointer"
                            >
                              {opt.char}
                            </button>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })()
            ) : tournamentMatch && gameId !== 'patternpulse' ? (
              <div className="w-full max-w-lg mb-1.5 px-3 py-1.5 rounded-2xl bg-gradient-to-r from-blue-600/15 via-slate-900/5 to-purple-600/15 dark:from-blue-600/20 dark:via-[#0D1426] dark:to-purple-600/20 border border-blue-500/30 shrink-0 relative z-30">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <PlayerAvatar avatarId={profile.avatarId} size={24} />
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 truncate">
                        {profile.name}
                      </p>
                      <p className="font-mono text-xs font-extrabold tabular-nums text-slate-900 dark:text-white leading-none">
                        {score.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div className="text-center shrink-0 px-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-500 block leading-tight">
                      R{tournamentMatch.round}/{tournamentMatch.totalRounds}
                      {tournamentMatch.level ? ` · Lvl ${tournamentMatch.level}` : ''}
                    </span>
                    {hasLevelTimeCap ? (
                      <span
                        className={`mt-0.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-mono text-[10px] font-extrabold tabular-nums border ${
                          tourneyTimeLeft <= 10
                            ? 'bg-rose-500/20 border-rose-500/50 text-rose-400 animate-pulse'
                            : tourneyTimeLeft <= 20
                              ? 'bg-amber-500/20 border-amber-500/50 text-amber-400'
                              : 'bg-slate-800/70 border-slate-700 text-sky-300'
                        }`}
                      >
                        <Clock className="w-2.5 h-2.5" />
                        {Math.floor(tourneyTimeLeft / 60)}:
                        {String(tourneyTimeLeft % 60).padStart(2, '0')}
                      </span>
                    ) : (
                      <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        VS
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 min-w-0 text-right">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold text-purple-600 dark:text-purple-400 truncate">
                        {tournamentMatch.aiName}
                      </p>
                      <p className="font-mono text-xs font-extrabold tabular-nums text-slate-900 dark:text-white leading-none">
                        {resolvedAiScore.toLocaleString()}
                      </p>
                    </div>
                    <PlayerAvatar avatarId={tournamentMatch.aiAvatarId} size={24} />
                  </div>
                </div>
                {extraHud && (
                  <div className="mt-1 pt-1 border-t border-slate-200/60 dark:border-slate-700/50 flex items-center justify-center gap-3">
                    {extraHud}
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full max-w-md mb-1.5 px-3.5 py-1.5 rounded-2xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2.5 shrink-0 relative z-30">
                <div className="min-w-0">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    {gameScoreLabel ? 'Game Score' : 'Score'}
                  </p>
                  <p className="font-mono text-sm sm:text-base font-bold tabular-nums text-slate-900 dark:text-white leading-tight truncate">
                    {gameScoreLabel ? `${currentGameScoreDisplay}` : `${score.toLocaleString()} pts`}
                  </p>
                  {gameScoreLabel && (
                    <p className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400 leading-none mt-0.5 tabular-nums">
                      {score.toLocaleString()} pts
                    </p>
                  )}
                </div>

                {extraHud}

                <div className="text-right shrink-0">
                  <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">High Score</p>
                  <p className="font-mono text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400 leading-tight">
                    {gameStats?.nativeBestLabel ?? `${Math.max(highScore, score).toLocaleString()} pts`}
                  </p>
                </div>
              </div>
            )}

            {/* Game Canvas / Arena — overflow-y-auto ensures controls are never clipped on short viewports */}
            <div
              ref={stageRef}
              className="arcade-play-stage relative w-full flex-1 min-h-0 flex flex-col items-center justify-start overflow-y-auto overflow-x-hidden pb-safe"
              data-tourney={tournamentMatch || lobbyMatch ? 'true' : undefined}
              data-fullscreen={isFullscreen ? 'true' : undefined}
            >
              {/* Expanded Live Spectator Arena when player finishes/loses first online */}
              {isSpectatingRival && lobbyMatch && (
                <div className="w-full max-w-md my-auto rounded-3xl bg-[#0B1224] border-2 border-emerald-500/40 shadow-2xl p-3 sm:p-4 flex flex-col items-center gap-2.5">
                  <div className="w-full flex items-center justify-between gap-2 px-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <PlayerAvatar
                        avatarId={lobbyMatch.opponentAvatar}
                        size={30}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                          <span className="text-[10px] font-black uppercase tracking-wider text-emerald-300">
                            Spectating Live
                          </span>
                        </div>
                        <p
                          className={`text-xs font-extrabold truncate ${
                            lobbyMatch.role === 'host' ? 'text-rose-300' : 'text-sky-300'
                          }`}
                        >
                          {lobbyMatch.opponentName}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Rival Score
                      </p>
                      <p className="font-mono text-lg font-extrabold tabular-nums text-white leading-none">
                        {lobbyMatch.opponentScore.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <div
                    className={`relative w-full aspect-[340/390] max-h-[calc(100dvh-310px)] rounded-2xl overflow-hidden bg-slate-950 border-2 ${
                      lobbyMatch.role === 'host' ? 'border-rose-500/50' : 'border-sky-500/50'
                    }`}
                  >
                    {lobbyMatch.opponentLiveFrame ? (
                      <img
                        src={lobbyMatch.opponentLiveFrame}
                        alt={`${lobbyMatch.opponentName} live screen`}
                        className="w-full h-full object-contain bg-slate-950"
                      />
                    ) : (
                      <LobbyRivalTelemetryCanvas
                        live={lobbyMatch.opponentLive}
                        category={meta.category}
                        isOpponentHost={lobbyMatch.role === 'guest'}
                        opponentName={lobbyMatch.opponentName}
                        finished={lobbyMatch.opponentFinished}
                      />
                    )}

                    <div className="pointer-events-none absolute inset-x-2 bottom-2 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-xl bg-slate-950/85 border border-white/15 text-[10px] font-bold text-slate-200 backdrop-blur-sm">
                        Watching {lobbyMatch.opponentName} finish...
                      </span>
                      <span className="px-2.5 py-1 rounded-xl bg-slate-950/85 border border-white/15 font-mono text-[10px] font-extrabold text-amber-300 backdrop-blur-sm tabular-nums">
                        You: {score.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="w-full flex flex-wrap items-center justify-center gap-1.5">
                    {(profile.equippedEmojis ?? [])
                      .slice(0, 5)
                      .map((id) => EMOJI_MAP[id])
                      .filter(Boolean)
                      .map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => sendLobbyReaction(opt.id)}
                          title={`${opt.label} (${opt.char})`}
                          className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 active:scale-90 border border-white/15 flex items-center justify-center text-base transition cursor-pointer"
                        >
                          {opt.char}
                        </button>
                      ))}
                  </div>

                  <div className="w-full grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMinimizedResults(true)}
                      className="min-h-[40px] px-2 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/35 border border-blue-500/40 text-sky-300 font-bold text-xs transition cursor-pointer"
                    >
                      My Results
                    </button>
                    <button
                      type="button"
                      onClick={() => void returnToLobbyRoom()}
                      className="min-h-[40px] px-2 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition cursor-pointer"
                    >
                      Lobby Room
                    </button>
                    <button
                      type="button"
                      onClick={() => void exitLobbyToArcade()}
                      className="min-h-[40px] px-2 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 font-bold text-xs transition cursor-pointer"
                    >
                      Leave
                    </button>
                  </div>
                </div>
              )}

              {/* Keep player board mounted; minimize into corner PiP while spectating rival */}
              <div
                className={
                  isSpectatingRival
                    ? `fixed right-2 bottom-20 sm:bottom-5 sm:right-5 z-30 w-28 sm:w-36 rounded-2xl overflow-hidden bg-slate-950/95 border-2 shadow-2xl pointer-events-auto ${
                        lobbyMatch?.role === 'host' ? 'border-sky-500/75' : 'border-rose-500/75'
                      }`
                    : 'w-full flex flex-col items-center'
                }
              >
                {isSpectatingRival && (
                  <button
                    type="button"
                    onClick={() => setShowMinimizedResults(true)}
                    className={`w-full px-2 py-1 flex items-center justify-between text-[9px] font-black uppercase tracking-wider text-white cursor-pointer ${
                      lobbyMatch?.role === 'host' ? 'bg-blue-600/90' : 'bg-rose-600/90'
                    }`}
                    title="Inspect your finished board & score"
                  >
                    <span className="truncate">YOU · {score.toLocaleString()}</span>
                    <span className="text-[8px] px-1 rounded bg-black/35 shrink-0">DONE</span>
                  </button>
                )}
                <div
                  className={
                    isSpectatingRival
                      ? 'relative w-full aspect-[340/390] overflow-hidden bg-slate-950 pointer-events-none select-none'
                      : 'w-full flex flex-col items-center'
                  }
                >
                  <div
                    className={
                      isSpectatingRival
                        ? 'w-[340px] origin-top-left scale-[0.315] sm:scale-[0.41]'
                        : 'w-full flex flex-col items-center'
                    }
                  >
                    {children}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Pause Overlay */}
      {gameState === 'PAUSED' && (
        <div
          className={`fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75 ${
            isFullscreen ? '' : 'backdrop-blur-sm animate-screen-reveal'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label="Game paused"
        >
          <div className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 p-6 text-center shadow-2xl animate-arcade-pop">
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Game Paused
            </h2>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              Current score: <span className="font-mono font-semibold">{score.toLocaleString()}</span>
            </p>
            <div className="mt-6 space-y-2.5">
              {onPauseToggle && (
                <button
                  type="button"
                  onClick={onPauseToggle}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Resume
                </button>
              )}
              {!tournamentMatch && !lobbyMatch && (
                <button
                  type="button"
                  onClick={handleRestartWithCountdown}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restart
                </button>
              )}
              <button
                type="button"
                onClick={handleBackClick}
                className="w-full min-h-[44px] px-4 py-2 rounded-2xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-medium text-sm transition-colors cursor-pointer"
              >
                {tournamentMatch
                  ? 'Forfeit & Exit Tournament'
                  : lobbyMatch
                    ? 'Return to Lobby Room'
                    : 'Back to Arcade'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over / Victory Overlay */}
      {gameState === 'GAME_OVER' && !isSpectatingRival && (
        <div
          className={`fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/80 overflow-y-auto ${
            isFullscreen ? '' : 'backdrop-blur-sm animate-screen-reveal'
          }`}
          role="dialog"
          aria-modal="true"
          aria-label={won ? 'Round complete' : 'Game over'}
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl animate-arcade-pop my-auto">
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                {meta.title}
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                {tournamentMatch
                  ? `Round ${tournamentMatch.round} Finished`
                  : won
                    ? 'Stage Cleared!'
                    : 'Game Over'}
              </h2>

              <div className="mt-4 py-3.5 px-4 rounded-2xl bg-slate-100 dark:bg-[#070B17] border border-slate-200 dark:border-slate-800/80">
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="pr-2 border-r border-slate-200 dark:border-slate-800/90">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      High Score
                    </p>
                    <p className="mt-0.5 font-mono text-lg sm:text-xl font-extrabold tabular-nums text-blue-600 dark:text-sky-400 truncate">
                      {currentGameScoreDisplay}
                    </p>
                    {gameStats?.nativeBestLabel && (
                      <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                        Best: {gameStats.nativeBestLabel}
                      </p>
                    )}
                  </div>
                  <div className="pl-1">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Final Score
                    </p>
                    <p className="mt-0.5 font-mono text-lg sm:text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                      {score.toLocaleString()} <span className="text-xs font-bold text-slate-500">pts</span>
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      Best: {Math.max(highScore, score).toLocaleString()} pts
                    </p>
                  </div>
                </div>
                {tournamentMatch && (
                  <p className="mt-1 text-xs font-semibold text-purple-500 tabular-nums">
                    {tournamentMatch.aiName}: {resolvedAiScore.toLocaleString()}
                  </p>
                )}
                {lobbyMatch && (() => {
                  const oppDone = Boolean(lobbyMatch.opponentFinished || lobbyMatch.status === 'finished');
                  return (
                    <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
                      {lobbyMatch.lobbyType === 'tournament' && (
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-400">
                          Series R{lobbyMatch.tourneyIndex + 1}/{lobbyMatch.tourneyLength} ·{' '}
                          <span className="text-sky-400">{lobbyHostWinsAfter}</span> -{' '}
                          <span className="text-rose-400">{lobbyGuestWinsAfter}</span>
                        </p>
                      )}
                      <p
                        className={`text-xs font-semibold tabular-nums ${
                          lobbyMatch.role === 'host' ? 'text-rose-400' : 'text-sky-400'
                        }`}
                      >
                        {lobbyMatch.opponentName} ({lobbyMatch.role === 'host' ? 'Red' : 'Blue'}):{' '}
                        {lobbyMatch.opponentScore.toLocaleString()}{' '}
                        {oppDone ? '(Finished)' : '(Still playing...)'}
                      </p>
                      {oppDone && (
                        <p
                          className={`text-xs font-extrabold ${
                            score > lobbyMatch.opponentScore
                              ? 'text-emerald-400'
                              : score < lobbyMatch.opponentScore
                                ? 'text-rose-400'
                                : 'text-amber-400'
                          }`}
                        >
                          {score > lobbyMatch.opponentScore
                            ? 'Victory!'
                            : score < lobbyMatch.opponentScore
                              ? `${lobbyMatch.opponentName} Won`
                              : 'Draw Match!'}
                        </p>
                      )}
                    </div>
                  );
                })()}
                {rewardSummary?.newHighScore && (
                  <p className="mt-1.5 text-xs font-semibold text-amber-500 flex items-center justify-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    New Personal Best!
                  </p>
                )}
              </div>

              {rewardSummary && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-blue-50 dark:bg-blue-950/35 border border-blue-200/70 dark:border-blue-500/25">
                    <div className="text-left">
                      <span className="text-xs font-medium text-blue-900 dark:text-blue-200 block">
                        XP Earned
                      </span>
                      {rewardSummary.rankBonusXp > 0 && (
                        <span className="text-[11px] font-medium text-sky-600 dark:text-sky-400 block">
                          Includes +{rewardSummary.rankBonusXp} XP ({rewardSummary.rankName} +{rewardSummary.rankBonusPercent}%)
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                      +{rewardSummary.xpEarned} XP
                    </span>
                  </div>

                  <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-500/30">
                    <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                      Coins Earned
                    </span>
                    <span className="font-mono text-sm font-extrabold text-amber-600 dark:text-amber-400 tabular-nums">
                      +{rewardSummary.coinsEarned} Coins
                    </span>
                  </div>
                </div>
              )}

              {rewardSummary?.rankedUp && (
                <div className="mt-2.5 px-4 py-2.5 rounded-2xl bg-blue-600/15 border border-blue-500/40 text-xs font-bold text-blue-700 dark:text-sky-300">
                  Rank Up! Promoted to {rewardSummary.newRankName}
                </div>
              )}

              {rewardSummary?.leveledUp && (
                <div className="mt-2.5 px-4 py-2.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Level Up! You reached Level {rewardSummary.newLevel}
                </div>
              )}

              {rewardSummary && rewardSummary.newlyUnlockedAchievements.length > 0 && (
                <div className="mt-3 space-y-1.5 text-left">
                  {rewardSummary.newlyUnlockedAchievements.map((ach) => (
                    <div
                      key={ach.id}
                      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30"
                    >
                      <Award className="w-4 h-4 text-amber-500 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {ach.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          +{ach.xpReward} XP bonus
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {endExtraContent && <div className="mt-3 text-left">{endExtraContent}</div>}
            </div>

            {tournamentMatch ? (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => {
                    if (!submittedRoundRef.current) {
                      submittedRoundRef.current = true;
                      submitTournamentRound(score, resolvedAiScore, tournamentOutcome);
                    }
                  }}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition-colors cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  See Round Winner
                </button>
              </div>
            ) : lobbyMatch ? (
              <div className="mt-6 flex flex-col gap-2.5">
                {lobbyHasMoreRounds ? (
                  lobbyMatch.role === 'host' ? (
                    lobbyMatch.opponentFinished || lobbyMatch.status === 'finished' ? (
                      <button
                        type="button"
                        onClick={() => void advanceLobbyTourneyRound()}
                        className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 transition-colors cursor-pointer"
                      >
                        <Swords className="w-4 h-4" />
                        Next Tournament Game ({lobbyMatch.tourneyIndex + 2}/{lobbyMatch.tourneyLength})
                      </button>
                    ) : (
                      <div className="w-full px-4 py-3 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-xs font-bold text-blue-600 dark:text-sky-300 text-center">
                        Waiting for Red Challenger to finish Round {lobbyMatch.tourneyIndex + 1}...
                      </div>
                    )
                  ) : (
                    <div className="w-full px-4 py-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-600 dark:text-rose-300 text-center">
                      Waiting for Blue Host to start Round {lobbyMatch.tourneyIndex + 2}...
                    </div>
                  )
                ) : lobbyMatch.role === 'host' ? (
                  lobbyMatch.opponentFinished || lobbyMatch.status === 'finished' ? (
                    <button
                      type="button"
                      onClick={() => void rematchLobbyMatch()}
                      className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-display font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Play Rematch (Both Sides)
                    </button>
                  ) : (
                    <div className="w-full px-4 py-3 rounded-2xl bg-blue-500/10 border border-blue-500/30 text-xs font-bold text-blue-600 dark:text-sky-300 text-center">
                      Waiting for Red Challenger to finish...
                    </div>
                  )
                ) : (
                  <div className="w-full px-4 py-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-bold text-rose-600 dark:text-rose-300 text-center">
                    Match complete — Return to Lobby Room or wait for Blue Host.
                  </div>
                )}

                {/* Send Animated Emoji After Round */}
                <div className="flex flex-wrap items-center justify-center gap-1.5 py-1">
                  {(profile.equippedEmojis ?? [])
                    .slice(0, 5)
                    .map((id) => EMOJI_MAP[id])
                    .filter(Boolean)
                    .map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => sendLobbyReaction(opt.id)}
                        title={`${opt.label} (${opt.char})`}
                        className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/15 active:scale-90 border border-slate-200 dark:border-white/10 flex items-center justify-center text-lg transition cursor-pointer"
                      >
                        {opt.char}
                      </button>
                    ))}
                </div>

                {isWaitingOnLobbyRival && (
                  <button
                    type="button"
                    onClick={() => setShowMinimizedResults(false)}
                    className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/20 transition-colors cursor-pointer"
                  >
                    <Eye className="w-4 h-4" />
                    Watch {lobbyMatch.opponentName} Live
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void returnToLobbyRoom()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-sm transition-colors cursor-pointer"
                >
                  Back to Lobby Room
                </button>
                <button
                  type="button"
                  onClick={() => void exitLobbyToArcade()}
                  className="w-full min-h-[40px] px-4 py-2 rounded-2xl text-slate-500 dark:text-slate-400 hover:text-rose-500 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Leave Room
                </button>
              </div>
            ) : (
              <div className="mt-6 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleRestartWithCountdown}
                  className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Play Again
                </button>
                <button
                  type="button"
                  onClick={closeGame}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-sm transition-colors cursor-pointer"
                >
                  Back to Arcade
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      {/* Floating Live Rival Mini Screen PiP Card (Mini Screen games only, outside stageRef) */}
      {lobbyMatch && isMiniScreenMode && showRivalFeed && gameState === 'PLAYING' && !isSpectatingRival && (
        <div
          className={`fixed right-2 bottom-20 sm:bottom-5 sm:right-5 z-40 w-28 sm:w-36 rounded-2xl overflow-hidden bg-slate-950 border-2 shadow-2xl pointer-events-auto ${
            lobbyMatch.role === 'host' ? 'border-rose-500/80' : 'border-sky-500/80'
          }`}
        >
          <div
            className={`px-2 py-1 flex items-center justify-between text-[9px] font-black uppercase tracking-wider text-white ${
              lobbyMatch.role === 'host' ? 'bg-rose-600/95' : 'bg-blue-600/95'
            }`}
          >
            <span className="flex items-center gap-1 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse shrink-0" />
              <Video className="w-2.5 h-2.5 shrink-0" />
              <span className="truncate">{lobbyMatch.opponentName}</span>
            </span>
            <button
              type="button"
              onClick={() => setShowRivalFeed(false)}
              className="text-white/80 hover:text-white ml-1 cursor-pointer"
              aria-label="Hide rival live feed"
            >
              ×
            </button>
          </div>
          <div className="relative aspect-[136/112] bg-slate-950">
            {lobbyMatch.opponentLiveFrame ? (
              <img
                src={lobbyMatch.opponentLiveFrame}
                alt={`${lobbyMatch.opponentName} live feed`}
                className="w-full h-full object-contain bg-slate-950"
              />
            ) : (
              <LobbyRivalTelemetryCanvas
                live={lobbyMatch.opponentLive}
                category={meta.category}
                isOpponentHost={lobbyMatch.role === 'guest'}
                opponentName={lobbyMatch.opponentName}
                finished={lobbyMatch.opponentFinished}
              />
            )}
            <span className="pointer-events-none absolute right-1 bottom-1 px-1.5 py-0.5 rounded bg-slate-950/85 border border-white/15 font-mono text-[9px] font-bold text-white tabular-nums">
              {lobbyMatch.opponentScore.toLocaleString()}
            </span>
          </div>
        </div>
      )}

      {/* Floating Animated Opponent & Local Emoji Reaction Overlays — Always above Game Over & Pause */}
      {lobbyMatch && activeOppReaction && EMOJI_MAP[activeOppReaction.id] && (
        <div
          key={`opp-game-rx-${activeOppReaction.seq}`}
          className={`fixed top-24 left-4 sm:left-8 z-[60] pointer-events-none px-3.5 py-2 rounded-2xl bg-slate-950/95 border-2 shadow-2xl flex items-center gap-2 ${
            lobbyMatch.role === 'host' ? 'border-rose-400/85' : 'border-sky-400/85'
          } ${EMOJI_MAP[activeOppReaction.id].animClass}`}
        >
          <span className="text-3xl leading-none">
            {EMOJI_MAP[activeOppReaction.id].char}
          </span>
          <div className="text-left">
            <p
              className={`text-[10px] font-black uppercase ${
                lobbyMatch.role === 'host' ? 'text-rose-300' : 'text-sky-300'
              }`}
            >
              {lobbyMatch.opponentName}
            </p>
            <p className="text-[9px] font-bold text-slate-300">
              {EMOJI_MAP[activeOppReaction.id].label}
            </p>
          </div>
        </div>
      )}

      {lobbyMatch && activeLocalReaction && EMOJI_MAP[activeLocalReaction.id] && (
        <div
          key={`local-game-rx-${activeLocalReaction.seq}`}
          className={`fixed top-24 right-4 sm:right-8 z-[60] pointer-events-none px-3 py-1.5 rounded-2xl bg-slate-950/92 border border-white/25 shadow-xl flex items-center gap-1.5 ${
            EMOJI_MAP[activeLocalReaction.id].animClass
          }`}
        >
          <span className="text-2xl leading-none">
            {EMOJI_MAP[activeLocalReaction.id].char}
          </span>
          <span className="text-[10px] font-bold text-white">Sent</span>
        </div>
      )}

      {/* Pre-Start READY (Orange) -> GO! (Green) Countdown Overlay */}
      {countdownPhase && (
        <div
          className={`fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 ${
            isFullscreen ? '' : 'backdrop-blur-sm animate-screen-reveal'
          }`}
          aria-live="assertive"
        >
          <div
            key={countdownPhase}
            className={`px-10 py-6 rounded-3xl border-2 shadow-2xl animate-arcade-pop text-center ${
              countdownPhase === 'READY'
                ? 'bg-[#171107]/95 border-orange-500/80 shadow-orange-500/30'
                : 'bg-[#071A12]/95 border-emerald-500/80 shadow-emerald-500/35'
            }`}
          >
            <p
              className={`font-display text-4xl sm:text-5xl font-black tracking-wider ${
                countdownPhase === 'READY' ? 'text-orange-400' : 'text-emerald-400'
              }`}
            >
              {countdownPhase === 'READY' ? 'READY' : 'GO!'}
            </p>
          </div>
        </div>
      )}

      {/* Game Page / Rules Modal */}
      {showGamePageModal && (
        <GameDetailsModal
          game={meta}
          stats={stats[gameId]}
          onClose={() => setShowGamePageModal(false)}
          hidePlayButton
        />
      )}
    </div>
  );
}
