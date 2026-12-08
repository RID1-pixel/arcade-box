import { ACHIEVEMENTS } from '../data/achievements';
import {
  AchievementDef,
  DifficultyLevel,
  GameId,
  GameSessionPayload,
  GameStats,
  PlayerProfile,
  UnlockedAchievement,
} from '../types';

export function getXpRequiredForLevel(level: number): number {
  if (level <= 1) return 0;
  return 50 * level * (level - 1) + 50 * (level - 1);
}

export interface RankTier {
  id: string;
  name: string;
  minLevel: number;
  maxLevel: number | null;
  xpBonusPercent: number;
  accentHex: string;
  badgeClass: string;
  perkLabel: string;
}

export const RANK_TIERS: RankTier[] = [
  {
    id: 'bronze-rookie',
    name: 'Bronze Rookie',
    minLevel: 1,
    maxLevel: 4,
    xpBonusPercent: 0,
    accentHex: '#D97706',
    badgeClass: 'bg-amber-600/15 text-amber-500 border-amber-500/30',
    perkLabel: 'Base Match XP',
  },
  {
    id: 'silver-contender',
    name: 'Silver Contender',
    minLevel: 5,
    maxLevel: 9,
    xpBonusPercent: 5,
    accentHex: '#94A3B8',
    badgeClass: 'bg-slate-400/15 text-slate-300 border-slate-400/35',
    perkLabel: '+5% Match XP Boost',
  },
  {
    id: 'gold-tactician',
    name: 'Gold Tactician',
    minLevel: 10,
    maxLevel: 15,
    xpBonusPercent: 10,
    accentHex: '#F59E0B',
    badgeClass: 'bg-amber-400/15 text-amber-400 border-amber-400/40',
    perkLabel: '+10% Match XP Boost',
  },
  {
    id: 'platinum-ace',
    name: 'Platinum Ace',
    minLevel: 16,
    maxLevel: 22,
    xpBonusPercent: 15,
    accentHex: '#38BDF8',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-400/40',
    perkLabel: '+15% Match XP Boost',
  },
  {
    id: 'diamond-master',
    name: 'Diamond Master',
    minLevel: 23,
    maxLevel: 30,
    xpBonusPercent: 20,
    accentHex: '#60A5FA',
    badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-400/45',
    perkLabel: '+20% Match XP Boost',
  },
  {
    id: 'cobalt-champion',
    name: 'Cobalt Champion',
    minLevel: 31,
    maxLevel: 40,
    xpBonusPercent: 25,
    accentHex: '#2563EB',
    badgeClass: 'bg-blue-600/20 text-blue-300 border-blue-500/50',
    perkLabel: '+25% Match XP Boost',
  },
  {
    id: 'obsidian-grandmaster',
    name: 'Obsidian Grandmaster',
    minLevel: 41,
    maxLevel: 52,
    xpBonusPercent: 30,
    accentHex: '#818CF8',
    badgeClass: 'bg-indigo-500/20 text-indigo-300 border-indigo-400/50',
    perkLabel: '+30% Match XP Boost',
  },
  {
    id: 'arcade-legend',
    name: 'Arcade Legend',
    minLevel: 53,
    maxLevel: null,
    xpBonusPercent: 40,
    accentHex: '#FACC15',
    badgeClass: 'bg-yellow-400/15 text-yellow-300 border-yellow-400/50',
    perkLabel: '+40% Match XP Boost',
  },
];

export interface RankInfo extends RankTier {
  tierIndex: number;
  division: 'III' | 'II' | 'I' | 'MAX';
  fullTitle: string;
  nextRank: RankTier | null;
  levelsToNextRank: number;
}

export function getRankFromLevel(level: number): RankInfo {
  const safeLevel = Math.max(1, Math.floor(level));
  let tierIndex = 0;
  for (let i = 0; i < RANK_TIERS.length; i++) {
    const t = RANK_TIERS[i];
    if (safeLevel >= t.minLevel && (t.maxLevel === null || safeLevel <= t.maxLevel)) {
      tierIndex = i;
      break;
    }
  }

  const tier = RANK_TIERS[tierIndex];
  const nextRank = tierIndex < RANK_TIERS.length - 1 ? RANK_TIERS[tierIndex + 1] : null;
  const levelsToNextRank = nextRank ? Math.max(1, nextRank.minLevel - safeLevel) : 0;

  let division: 'III' | 'II' | 'I' | 'MAX' = 'MAX';
  if (tier.maxLevel !== null) {
    const span = Math.max(1, tier.maxLevel - tier.minLevel + 1);
    const offset = safeLevel - tier.minLevel;
    const ratio = offset / span;
    if (span === 2) {
      division = offset === 0 ? 'II' : 'I';
    } else if (ratio < 1 / 3) {
      division = 'III';
    } else if (ratio < 2 / 3) {
      division = 'II';
    } else {
      division = 'I';
    }
  }

  const fullTitle = division === 'MAX' ? tier.name : `${tier.name} ${division}`;

  return {
    ...tier,
    tierIndex,
    division,
    fullTitle,
    nextRank,
    levelsToNextRank,
  };
}

export function getRankFromXp(xp: number): RankInfo {
  const { level } = getLevelFromXp(xp);
  return getRankFromLevel(level);
}

export function getLevelFromXp(xp: number): {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
} {
  let level = 1;
  while (xp >= getXpRequiredForLevel(level + 1)) {
    level++;
  }

  const currentThreshold = getXpRequiredForLevel(level);
  const nextThreshold = getXpRequiredForLevel(level + 1);
  const span = Math.max(1, nextThreshold - currentThreshold);
  const currentLevelXp = xp - currentThreshold;
  const progressPercent = Math.min(100, Math.round((currentLevelXp / span) * 100));

  const rank = getRankFromLevel(level);

  return {
    level,
    title: rank.fullTitle,
    currentLevelXp,
    nextLevelXp: span,
    progressPercent,
  };
}

export function calculateSessionXp(payload: GameSessionPayload): {
  baseXp: number;
  scoreXp: number;
} {
  const { gameId, score, won } = payload;
  const baseXp = score > 0 || won ? 20 : 10;

  let scoreXp = 0;
  switch (gameId) {
    case 'blockdrop':
      scoreXp = Math.min(120, Math.floor(score / 25));
      break;
    case 'snakerush':
      scoreXp = Math.min(120, Math.floor(score / 5));
      break;
    case 'brickbreaker':
      scoreXp = Math.min(120, Math.floor(score / 20));
      break;
    case 'memoryflip':
      scoreXp = won ? Math.min(120, 40 + Math.floor(score / 25)) : Math.min(40, Math.floor(score / 20));
      break;
    case 'quicktap':
      scoreXp = Math.min(120, Math.floor(score / 8));
      break;
    case 'numbermerge':
      scoreXp = Math.min(120, Math.floor(score / 40));
      break;
    case 'pistolhero':
      scoreXp = Math.min(140, Math.floor(score / 15));
      break;
    case 'skyflap':
      scoreXp = Math.min(120, score * 4);
      break;
    case 'goalrush':
    case 'penaltypro':
    case 'freekick':
    case 'tennisace':
    case 'basketball':
    case 'airhockey':
    case 'bowling':
    case 'boxing':
      scoreXp = Math.min(130, (won ? 25 : 0) + Math.floor(score / 10));
      break;
    case 'minigolf':
      scoreXp = Math.min(130, 20 + Math.floor(score / 12));
      break;
    case 'tictactoe':
      scoreXp = won ? 35 : 15;
      break;
    case 'mazerunner':
    case 'bubblepop':
    case 'skyhop':
    case 'molewhack':
    case 'meteordodge':
    case 'fruitdash':
    case 'carrush':
    case 'worddash':
    case 'mathblitz':
      scoreXp = Math.min(125, Math.floor(score / 12));
      break;
    case 'patternpulse':
    case 'colorring':
    case 'stacktower':
      scoreXp = Math.min(120, Math.floor(score / 8));
      break;
    case 'galaxystrike':
    case 'neonpinball':
    case 'mazechomp':
    case 'cyberdash':
    case 'tankduel':
    case 'asteroidblast':
    case 'archerypro':
    case 'dartsmaster':
    case 'gemswap':
    case 'beatdrop':
      scoreXp = Math.min(135, (won ? 20 : 0) + Math.floor(score / 15));
      break;
    default:
      scoreXp = Math.min(135, (won ? 20 : 0) + Math.floor(score / 14));
      break;
  }

  return { baseXp, scoreXp };
}

export function calculateSessionCoins(
  payload: GameSessionPayload,
  difficulty: DifficultyLevel = 'medium'
): number {
  const { score, won } = payload;
  const { scoreXp } = calculateSessionXp(payload);
  const baseCoins = score > 0 || won ? 8 : 5;
  const winBonus = won ? 8 : 0;
  const performanceBonus = Math.min(24, Math.round(scoreXp / 4.5));
  const diffBonus =
    score > 0 || won
      ? difficulty === 'terrible'
        ? 12
        : difficulty === 'difficult'
          ? 7
          : difficulty === 'medium'
            ? 3
            : 0
      : 0;
  return Math.max(5, Math.min(55, baseCoins + winBonus + performanceBonus + diffBonus));
}

export function evaluateUnlockedAchievements(
  payload: GameSessionPayload,
  updatedProfile: PlayerProfile,
  updatedStats: Record<GameId, GameStats>,
  alreadyUnlocked: UnlockedAchievement[]
): AchievementDef[] {
  const unlockedIds = new Set(alreadyUnlocked.map((a) => a.id));
  const newlyUnlocked: AchievementDef[] = [];

  const grant = (id: string) => {
    if (unlockedIds.has(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (def) {
      unlockedIds.add(id);
      newlyUnlocked.push(def);
    }
  };

  if (updatedProfile.totalGamesPlayed >= 1) grant('first-quarter');
  if (updatedProfile.totalGamesPlayed >= 10) grant('arcade-regular');
  if (updatedProfile.totalGamesPlayed >= 25) grant('cabinet-veteran');

  const distinctPlayed = (Object.keys(updatedStats) as GameId[]).filter(
    (gid) => updatedStats[gid].gamesPlayed > 0
  ).length;
  if (distinctPlayed >= 10) grant('all-rounder');
  if (distinctPlayed >= 25) grant('arcade-explorer-25');

  const m = payload.metrics ?? {};
  if (payload.gameId === 'blockdrop') {
    if ((m.linesCleared ?? 0) >= 5) grant('line-clearer');
    if (payload.score >= 1000) grant('block-tactician');
  }

  if (payload.gameId === 'snakerush') {
    if ((m.foodEaten ?? 0) >= 10) grant('hungry-serpent');
    if (payload.score >= 250) grant('apex-viper');
  }

  if (payload.gameId === 'brickbreaker') {
    if ((m.bricksBroken ?? 0) >= 20) grant('wall-smasher');
    if (m.stageCleared) grant('brick-master');
  }

  if (payload.gameId === 'memoryflip') {
    if (payload.won) grant('sharp-mind');
    if (
      payload.won &&
      (m.memoryDifficulty === 'medium' || m.memoryDifficulty === 'hard') &&
      (m.memoryMoves ?? 999) <= 18
    ) {
      grant('photographic');
    }
  }

  if (payload.gameId === 'quicktap') {
    if ((m.quickTapHits ?? 0) >= 20) grant('trigger-finger');
    if ((m.quickTapHits ?? 0) >= 30 && (m.quickTapAccuracy ?? 0) >= 85) {
      grant('lightning-reflex');
    }
  }

  if (payload.gameId === 'numbermerge') {
    if ((m.maxTile ?? 0) >= 256) grant('tile-crafter');
    if ((m.maxTile ?? 0) >= 512) grant('number-wizard');
  }

  const { baseXp, scoreXp } = calculateSessionXp(payload);
  const bonusAchievementXp = newlyUnlocked.reduce((sum, a) => sum + a.xpReward, 0);
  const projectedXp = updatedProfile.xp + baseXp + scoreXp + bonusAchievementXp;
  const projectedLevel = getLevelFromXp(projectedXp).level;

  if (projectedLevel >= 3) grant('rising-star');
  if (projectedLevel >= 5) grant('arcade-legend');

  return newlyUnlocked;
}

export function evaluateTournamentAchievements(
  earnedBadges: string[],
  alreadyUnlocked: UnlockedAchievement[]
): AchievementDef[] {
  const unlockedIds = new Set(alreadyUnlocked.map((a) => a.id));
  const newlyUnlocked: AchievementDef[] = [];

  const grant = (id: string) => {
    if (unlockedIds.has(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (def) {
      unlockedIds.add(id);
      newlyUnlocked.push(def);
    }
  };

  if (earnedBadges.includes('series-mvp')) grant('tourney-champion');
  if (earnedBadges.includes('clean-sweep')) grant('tourney-clean-sweep');
  if (earnedBadges.includes('giant-slayer')) grant('tourney-giant-slayer');

  return newlyUnlocked;
}
