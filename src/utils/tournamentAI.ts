import {
  AvatarId,
  DifficultyLevel,
  GameId,
  TournamentLength,
  TournamentMvpBadgeDef,
  TournamentMvpBadgeId,
  TournamentMvpHighlight,
  TournamentRoundResult,
} from '../types';
import { getDifficultyConfig } from './difficulty';

const AI_RIVAL_PROFILES: { name: string; avatarId: AvatarId }[] = [
  { name: 'Nova Bot', avatarId: 'nova' },
  { name: 'Draco AI', avatarId: 'dragon' },
  { name: 'Ronin-X', avatarId: 'samurai' },
  { name: 'Phantom Core', avatarId: 'phantom' },
  { name: 'Phoenix Apex', avatarId: 'phoenix' },
  { name: 'Laser Droid', avatarId: 'cyborg' },
  { name: 'Volt Spark', avatarId: 'volt' },
  { name: 'Shadow Hood', avatarId: 'reaper' },
  { name: 'Magma Titan', avatarId: 'titan' },
  { name: 'Cosmic Astra', avatarId: 'astra' },
  { name: 'Sky Valkyrie', avatarId: 'valkyrie' },
  { name: 'Crimson Apex', avatarId: 'inferno' },
];

export function pickAiRivalProfile(): { name: string; avatarId: AvatarId } {
  return AI_RIVAL_PROFILES[Math.floor(Math.random() * AI_RIVAL_PROFILES.length)];
}

export function pickAiRivalName(): string {
  return pickAiRivalProfile().name;
}

/** Per-second average scoring pace for each game on Medium difficulty */
const GAME_SCORE_PACE: Record<GameId, { pointsPerSec: number; burstSize: number }> = {
  blockdrop: { pointsPerSec: 12, burstSize: 40 },
  snakerush: { pointsPerSec: 4.5, burstSize: 10 },
  brickbreaker: { pointsPerSec: 11, burstSize: 15 },
  memoryflip: { pointsPerSec: 14, burstSize: 50 },
  quicktap: { pointsPerSec: 16, burstSize: 20 },
  numbermerge: { pointsPerSec: 18, burstSize: 16 },
  pistolhero: { pointsPerSec: 14, burstSize: 15 },
  skyflap: { pointsPerSec: 0.45, burstSize: 1 },
  goalrush: { pointsPerSec: 0.14, burstSize: 1 },
  tictactoe: { pointsPerSec: 0.1, burstSize: 1 },
  bubblepop: { pointsPerSec: 13, burstSize: 25 },
  skyhop: { pointsPerSec: 22, burstSize: 20 },
  molewhack: { pointsPerSec: 14, burstSize: 15 },
  meteordodge: { pointsPerSec: 15, burstSize: 10 },
  patternpulse: { pointsPerSec: 0.28, burstSize: 1 },
  penaltypro: { pointsPerSec: 0.15, burstSize: 1 },
  freekick: { pointsPerSec: 0.15, burstSize: 1 },
  tennisace: { pointsPerSec: 0.16, burstSize: 1 },
  minigolf: { pointsPerSec: 9, burstSize: 30 },
  mazerunner: { pointsPerSec: 14, burstSize: 30 },
  basketball: { pointsPerSec: 0.22, burstSize: 2 },
  airhockey: { pointsPerSec: 0.15, burstSize: 1 },
  bowling: { pointsPerSec: 4.5, burstSize: 10 },
  boxing: { pointsPerSec: 0.2, burstSize: 1 },
  fruitdash: { pointsPerSec: 15, burstSize: 20 },
  carrush: { pointsPerSec: 13, burstSize: 15 },
  colorring: { pointsPerSec: 0.35, burstSize: 1 },
  worddash: { pointsPerSec: 14, burstSize: 40 },
  mathblitz: { pointsPerSec: 16, burstSize: 25 },
  stacktower: { pointsPerSec: 0.42, burstSize: 1 },
  galaxystrike: { pointsPerSec: 16, burstSize: 20 },
  neonpinball: { pointsPerSec: 20, burstSize: 25 },
  mazechomp: { pointsPerSec: 15, burstSize: 20 },
  cyberdash: { pointsPerSec: 16, burstSize: 10 },
  tankduel: { pointsPerSec: 14, burstSize: 50 },
  asteroidblast: { pointsPerSec: 15, burstSize: 25 },
  archerypro: { pointsPerSec: 12, burstSize: 40 },
  dartsmaster: { pointsPerSec: 13, burstSize: 25 },
  gemswap: { pointsPerSec: 18, burstSize: 30 },
  beatdrop: { pointsPerSec: 18, burstSize: 20 },
  // Adventure (12)
  relicraider: { pointsPerSec: 15, burstSize: 25 },
  shadowcrypt: { pointsPerSec: 14, burstSize: 25 },
  skyislands: { pointsPerSec: 16, burstSize: 25 },
  lavatemple: { pointsPerSec: 15, burstSize: 25 },
  piratecove: { pointsPerSec: 16, burstSize: 25 },
  frostcavern: { pointsPerSec: 14, burstSize: 25 },
  junglerun: { pointsPerSec: 15, burstSize: 25 },
  cybervault: { pointsPerSec: 16, burstSize: 30 },
  desertruins: { pointsPerSec: 15, burstSize: 25 },
  deepabyss: { pointsPerSec: 14, burstSize: 25 },
  starodyssey: { pointsPerSec: 16, burstSize: 30 },
  dragonkeep: { pointsPerSec: 15, burstSize: 30 },
  // Action (9)
  laservanguard: { pointsPerSec: 16, burstSize: 20 },
  mecharena: { pointsPerSec: 15, burstSize: 25 },
  botswarm: { pointsPerSec: 17, burstSize: 20 },
  turboblaster: { pointsPerSec: 16, burstSize: 20 },
  neonsniper: { pointsPerSec: 14, burstSize: 30 },
  orbitdefense: { pointsPerSec: 15, burstSize: 25 },
  dronestrike: { pointsPerSec: 16, burstSize: 20 },
  plasmasiege: { pointsPerSec: 15, burstSize: 25 },
  cosmicraid: { pointsPerSec: 17, burstSize: 20 },
  // Arcade (8)
  hypertrack: { pointsPerSec: 16, burstSize: 20 },
  lavaleap: { pointsPerSec: 15, burstSize: 15 },
  pulseglider: { pointsPerSec: 15, burstSize: 15 },
  railgrinder: { pointsPerSec: 16, burstSize: 20 },
  neonsurfer: { pointsPerSec: 15, burstSize: 20 },
  windwalker: { pointsPerSec: 15, burstSize: 15 },
  gravityflip: { pointsPerSec: 16, burstSize: 15 },
  rocketdrift: { pointsPerSec: 17, burstSize: 20 },
  // Puzzle (8)
  gemcascade: { pointsPerSec: 18, burstSize: 30 },
  tileslider: { pointsPerSec: 14, burstSize: 40 },
  hexconnect: { pointsPerSec: 14, burstSize: 35 },
  codebreaker: { pointsPerSec: 13, burstSize: 45 },
  pipeflow: { pointsPerSec: 14, burstSize: 40 },
  memorymatrix: { pointsPerSec: 15, burstSize: 35 },
  sudokusprint: { pointsPerSec: 14, burstSize: 40 },
  runematch: { pointsPerSec: 16, burstSize: 30 },
  // Sports (7)
  speedsprint: { pointsPerSec: 15, burstSize: 20 },
  homerunderby: { pointsPerSec: 14, burstSize: 30 },
  volleysmash: { pointsPerSec: 13, burstSize: 25 },
  pingpongpro: { pointsPerSec: 14, burstSize: 25 },
  slamdunkpro: { pointsPerSec: 16, burstSize: 25 },
  curvemaster: { pointsPerSec: 14, burstSize: 30 },
  badmintonblitz: { pointsPerSec: 13, burstSize: 25 },
  // Reflex (6)
  laserdodger: { pointsPerSec: 16, burstSize: 15 },
  flashcatch: { pointsPerSec: 17, burstSize: 20 },
  rhythmpulse: { pointsPerSec: 16, burstSize: 25 },
  targetblitz: { pointsPerSec: 16, burstSize: 20 },
  colorsprint: { pointsPerSec: 15, burstSize: 25 },
  reactionduel: { pointsPerSec: 14, burstSize: 30 },
};

export function computeAiTickGain(
  gameId: GameId,
  difficulty: DifficultyLevel,
  dtSeconds: number,
  playerScore = 0,
  elapsedSeconds = 0
): number {
  const cfg = getDifficultyConfig(difficulty);
  const pace = GAME_SCORE_PACE[gameId] ?? { pointsPerSec: 10, burstSize: 10 };

  // Fair baseline centered around 50/50 equal odds on Medium, slightly kinder on Easy,
  // slightly sharper on Difficult/Terrible while softly pacing against player progress.
  const baseSkill =
    difficulty === 'easy'
      ? 0.72
      : difficulty === 'medium'
        ? 0.94
        : difficulty === 'difficult'
          ? 1.06
          : 1.15;

  // Natural human-like rhythm variance (periodic hot streaks and brief pauses)
  const wave = 0.85 + 0.3 * Math.sin(elapsedSeconds * 0.45 + gameId.length);
  let dynamicScale = baseSkill * wave;

  if (elapsedSeconds > 4 && pace.burstSize > 2) {
    const expectedPlayer = Math.max(pace.burstSize, playerScore);
    const playerRate = expectedPlayer / Math.max(4, elapsedSeconds);
    const ratio = playerRate / Math.max(0.5, pace.pointsPerSec);
    // Keep AI within realistic competitive range of the player (~50/50 fair contest)
    dynamicScale *= Math.max(0.68, Math.min(1.26, 0.72 + ratio * 0.28 + cfg.aiSmartness * 0.06));
  }

  const chance = pace.pointsPerSec * dynamicScale * dtSeconds;

  if (pace.burstSize <= 2) {
    return Math.random() < chance ? pace.burstSize : 0;
  }

  const ticks = Math.random() < chance / pace.burstSize ? 1 : 0;
  return ticks * pace.burstSize;
}

/** Games that have distinct levels/stages and the fair range an AI rival can pick in Tournaments */
export const GAME_LEVEL_RANGES: Partial<Record<GameId, { min: number; max: number }>> = {
  brickbreaker: { min: 1, max: 6 },
  pistolhero: { min: 1, max: 6 },
  mazerunner: { min: 1, max: 6 },
  blockdrop: { min: 1, max: 5 },
  memoryflip: { min: 1, max: 3 },
  minigolf: { min: 1, max: 6 },
  mathblitz: { min: 1, max: 4 },
  galaxystrike: { min: 1, max: 5 },
  mazechomp: { min: 1, max: 3 },
  tankduel: { min: 1, max: 4 },
  relicraider: { min: 1, max: 4 },
  shadowcrypt: { min: 1, max: 4 },
  dragonkeep: { min: 1, max: 10 },
  cybervault: { min: 1, max: 4 },
  laservanguard: { min: 1, max: 4 },
  mecharena: { min: 1, max: 4 },
};

export function pickRandomTournamentLevel(gameId: GameId): number | undefined {
  const range = GAME_LEVEL_RANGES[gameId];
  if (!range) return undefined;
  return range.min + Math.floor(Math.random() * (range.max - range.min + 1));
}

export function getTournamentBonusXp(
  totalRounds: TournamentLength,
  playerWins: number,
  aiWins: number
): number {
  const champion = playerWins > aiWins;
  const base = totalRounds === 5 ? 90 : totalRounds === 7 ? 140 : 200;
  return champion ? base : Math.round(base * 0.35);
}

export const TOURNAMENT_MVP_BADGES: TournamentMvpBadgeDef[] = [
  { id: 'series-mvp', title: 'Series MVP', subtitle: 'Win a tournament' },
  { id: 'clean-sweep', title: 'Clean Sweep', subtitle: 'Undefeated round sweep' },
  { id: 'clutch-closer', title: 'Clutch Closer', subtitle: 'Win final decider' },
  { id: 'score-titan', title: 'Score Titan', subtitle: 'Dominate round 2x AI' },
  { id: 'giant-slayer', title: 'Giant Slayer', subtitle: 'Win Difficult or Terrible' },
  { id: 'marathon-champ', title: 'Marathon MVP', subtitle: 'Win 7 or 9 rounds' },
];

export function computeTournamentMvpSummary(params: {
  totalRounds: TournamentLength;
  difficulty: DifficultyLevel;
  playerWins: number;
  aiWins: number;
  draws: number;
  roundResults: TournamentRoundResult[];
}): { mvp: TournamentMvpHighlight; earnedBadges: TournamentMvpBadgeId[] } {
  const { totalRounds, difficulty, playerWins, aiWins, draws, roundResults } = params;

  // Find standout MVP round (highest relative win margin, tie-breaking on playerScore)
  let best = roundResults[0] ?? {
    round: 1,
    gameId: 'pistolhero' as GameId,
    playerScore: 0,
    aiScore: 0,
    winner: 'draw' as const,
  };
  let bestImpact = -Infinity;

  for (const r of roundResults) {
    const winBonus = r.winner === 'player' ? 1000 : r.winner === 'draw' ? 200 : 0;
    const ratio = r.aiScore > 0 ? r.playerScore / r.aiScore : r.playerScore > 0 ? 3 : 1;
    const impact = winBonus + ratio * 100 + r.playerScore * 0.1;
    if (impact > bestImpact) {
      bestImpact = impact;
      best = r;
    }
  }

  const mvp: TournamentMvpHighlight = {
    gameId: best.gameId,
    round: best.round,
    playerScore: best.playerScore,
    aiScore: best.aiScore,
  };

  const earnedBadges: TournamentMvpBadgeId[] = [];
  const wonSeries = playerWins > aiWins;

  if (wonSeries) {
    earnedBadges.push('series-mvp');
  }
  if (wonSeries && aiWins === 0 && draws === 0 && playerWins === totalRounds) {
    earnedBadges.push('clean-sweep');
  }
  const lastRound = roundResults[roundResults.length - 1];
  if (
    wonSeries &&
    lastRound?.winner === 'player' &&
    playerWins - aiWins <= 1
  ) {
    earnedBadges.push('clutch-closer');
  }
  const hasDominantRound = roundResults.some(
    (r) => r.winner === 'player' && r.playerScore >= Math.max(50, r.aiScore * 2)
  );
  if (hasDominantRound) {
    earnedBadges.push('score-titan');
  }
  if (wonSeries && (difficulty === 'difficult' || difficulty === 'terrible')) {
    earnedBadges.push('giant-slayer');
  }
  if (wonSeries && (totalRounds === 7 || totalRounds === 9)) {
    earnedBadges.push('marathon-champ');
  }

  return { mvp, earnedBadges };
}
