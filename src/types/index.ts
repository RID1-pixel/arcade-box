export type GameId =
  | 'blockdrop'
  | 'snakerush'
  | 'brickbreaker'
  | 'memoryflip'
  | 'quicktap'
  | 'numbermerge'
  | 'pistolhero'
  | 'skyflap'
  | 'goalrush'
  | 'tictactoe'
  | 'bubblepop'
  | 'skyhop'
  | 'molewhack'
  | 'meteordodge'
  | 'patternpulse'
  | 'penaltypro'
  | 'freekick'
  | 'tennisace'
  | 'minigolf'
  | 'mazerunner'
  | 'basketball'
  | 'airhockey'
  | 'bowling'
  | 'boxing'
  | 'fruitdash'
  | 'carrush'
  | 'colorring'
  | 'worddash'
  | 'mathblitz'
  | 'stacktower'
  | 'galaxystrike'
  | 'neonpinball'
  | 'mazechomp'
  | 'cyberdash'
  | 'tankduel'
  | 'asteroidblast'
  | 'archerypro'
  | 'dartsmaster'
  | 'gemswap'
  | 'beatdrop'
  // Adventure (12)
  | 'relicraider'
  | 'shadowcrypt'
  | 'skyislands'
  | 'lavatemple'
  | 'piratecove'
  | 'frostcavern'
  | 'junglerun'
  | 'cybervault'
  | 'desertruins'
  | 'deepabyss'
  | 'starodyssey'
  | 'dragonkeep'
  // Action (9)
  | 'laservanguard'
  | 'mecharena'
  | 'botswarm'
  | 'turboblaster'
  | 'neonsniper'
  | 'orbitdefense'
  | 'dronestrike'
  | 'plasmasiege'
  | 'cosmicraid'
  // Arcade (8)
  | 'hypertrack'
  | 'lavaleap'
  | 'pulseglider'
  | 'railgrinder'
  | 'neonsurfer'
  | 'windwalker'
  | 'gravityflip'
  | 'rocketdrift'
  // Puzzle (8)
  | 'gemcascade'
  | 'tileslider'
  | 'hexconnect'
  | 'codebreaker'
  | 'pipeflow'
  | 'memorymatrix'
  | 'sudokusprint'
  | 'runematch'
  // Sports (7)
  | 'speedsprint'
  | 'homerunderby'
  | 'volleysmash'
  | 'pingpongpro'
  | 'slamdunkpro'
  | 'curvemaster'
  | 'badmintonblitz'
  // Reflex (6)
  | 'laserdodger'
  | 'flashcatch'
  | 'rhythmpulse'
  | 'targetblitz'
  | 'colorsprint'
  | 'reactionduel';

export type GameCategory =
  | 'All'
  | 'Adventure'
  | 'Action'
  | 'Arcade'
  | 'Puzzle'
  | 'Sports'
  | 'Reflex';

export type MainTab =
  | 'home'
  | 'games'
  | 'tournament'
  | 'lobby'
  | 'leaderboard'
  | 'achievements'
  | 'store'
  | 'profile'
  | 'settings';

export type ThemeMode = 'dark' | 'light';

export type AccentColorId =
  | 'electric-blue'
  | 'cyan-neon'
  | 'emerald-matrix'
  | 'violet-pulse'
  | 'crimson-turbo'
  | 'gold-championship';

export type DifficultyLevel = 'easy' | 'medium' | 'difficult' | 'terrible';

export type ControlMode = 'joystick' | 'dpad';

export type AvatarId =
  | 'fox'
  | 'knight'
  | 'bot'
  | 'pilot'
  | 'ghost'
  | 'owl'
  | 'cat'
  | 'racer'
  | 'wolf'
  | 'shark'
  | 'panda'
  | 'dragon'
  | 'nova'
  | 'samurai'
  | 'phantom'
  | 'phoenix'
  | 'cyborg'
  | 'volt'
  | 'reaper'
  | 'titan'
  | 'astra'
  | 'valkyrie'
  | 'inferno';

export type EmojiId =
  | 'happy'
  | 'rofl'
  | 'gg'
  | 'angry'
  | 'tear'
  | 'fire'
  | 'cool'
  | 'party'
  | 'bolt'
  | 'bullseye'
  | 'flex'
  | 'ice'
  | 'mindblown'
  | 'skull'
  | 'rocket'
  | 'crown'
  | 'trophy';

export interface LobbyReaction {
  id: EmojiId;
  seq: number;
}

export interface GameMeta {
  id: GameId;
  title: string;
  tagline: string;
  category: Exclude<GameCategory, 'All'>;
  controlsSummary: string;
  instructions: string[];
  accentColor: string;
  scoreUnit: string;
  featured?: boolean;
  updatedVersion?: number;
}

export interface GameStats {
  highScore: number;
  gamesPlayed: number;
  lastScore: number;
  lastPlayedAt: number | null;
  tested?: boolean;
  playedVersion?: number;
  bestExtra?: number;
  nativeBestLabel?: string;
  nativeBestValue?: number;
  nativeLastLabel?: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  gameId?: GameId;
  category: 'Milestone' | 'Mastery';
  iconKey:
    | 'trophy'
    | 'flame'
    | 'zap'
    | 'star'
    | 'grid'
    | 'crown'
    | 'target'
    | 'shield'
    | 'layers';
}

export interface UnlockedAchievement {
  id: string;
  unlockedAt: number;
}

export interface DailyMissionItem {
  id: string;
  title: string;
  description: string;
  type: 'play_any' | 'play_category' | 'win_any' | 'distinct_games' | 'score_threshold' | 'play_game';
  category?: Exclude<GameCategory, 'All'>;
  gameId?: GameId;
  threshold?: number;
  target: number;
  progress: number;
  xpReward: number;
  claimed: boolean;
}

export interface DailyMissionState {
  dateKey: string;
  distinctGamesToday: GameId[];
  missions: DailyMissionItem[];
}

export interface DailyStreakState {
  currentStreak: number;
  bestStreak: number;
  lastPlayedDate: string | null;
  activeDates: string[];
}

export interface PlayerProfile {
  name: string;
  avatarId: AvatarId;
  xp: number;
  coins: number;
  coinsUpdatedAt?: number;
  unlockedAvatars: AvatarId[];
  unlockedColors: AccentColorId[];
  unlockedEmojis: EmojiId[];
  equippedEmojis: EmojiId[];
  accentColor: AccentColorId;
  totalGamesPlayed: number;
  totalPlayTimeSeconds: number;
}

export interface AppSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  theme: ThemeMode;
  difficulty: DifficultyLevel;
  controlMode: ControlMode;
}

export interface GameSessionPayload {
  gameId: GameId;
  score: number;
  won?: boolean;
  durationSeconds?: number;
  metrics?: {
    linesCleared?: number;
    foodEaten?: number;
    bricksBroken?: number;
    stageCleared?: boolean;
    memoryDifficulty?: 'easy' | 'medium' | 'hard';
    memoryMoves?: number;
    quickTapHits?: number;
    quickTapAccuracy?: number;
    maxTile?: number;
    nativeScoreLabel?: string;
    nativeScoreValue?: number;
  };
}

export interface SessionRewardSummary {
  xpEarned: number;
  coinsEarned: number;
  baseXp: number;
  scoreXp: number;
  rankBonusXp: number;
  rankName: string;
  rankBonusPercent: number;
  newHighScore: boolean;
  previousBest: number;
  leveledUp: boolean;
  newLevel: number;
  rankedUp: boolean;
  newRankName: string;
  newlyUnlockedAchievements: AchievementDef[];
}

export type TournamentLength = 5 | 7 | 9;

export interface TournamentRoundResult {
  round: number;
  gameId: GameId;
  level?: number;
  playerScore: number;
  aiScore: number;
  winner: 'player' | 'ai' | 'draw';
}

export interface TournamentMatchInfo {
  round: number;
  totalRounds: TournamentLength;
  gameId: GameId;
  level?: number;
  aiName: string;
  aiAvatarId: AvatarId;
  playerWins: number;
  aiWins: number;
  difficulty: DifficultyLevel;
}

export type TournamentMvpBadgeId =
  | 'series-mvp'
  | 'clean-sweep'
  | 'clutch-closer'
  | 'score-titan'
  | 'giant-slayer'
  | 'marathon-champ';

export interface TournamentMvpBadgeDef {
  id: TournamentMvpBadgeId;
  title: string;
  subtitle: string;
}

export interface TournamentMvpHighlight {
  gameId: GameId;
  round: number;
  playerScore: number;
  aiScore: number;
}

export interface TournamentHistoryEntry {
  id: string;
  completedAt: number;
  totalRounds: TournamentLength;
  difficulty: DifficultyLevel;
  playerWins: number;
  aiWins: number;
  draws: number;
  outcome: 'player' | 'ai' | 'draw';
  aiName: string;
  aiAvatarId?: AvatarId;
  bonusXpAwarded: number;
  mvp: TournamentMvpHighlight;
  earnedBadges: TournamentMvpBadgeId[];
  roundResults: TournamentRoundResult[];
}

export interface ActiveTournamentState {
  id: string;
  totalRounds: TournamentLength;
  difficulty: DifficultyLevel;
  gameQueue: GameId[];
  gameLevels: (number | undefined)[];
  currentRound: number;
  playerWins: number;
  aiWins: number;
  draws: number;
  roundResults: TournamentRoundResult[];
  aiName: string;
  aiAvatarId: AvatarId;
  phase: 'IN_MATCH' | 'ROUND_RESULT' | 'FINAL_SUMMARY';
  lastRound: TournamentRoundResult | null;
  bonusXpAwarded: number;
  mvp?: TournamentMvpHighlight;
  earnedBadges?: TournamentMvpBadgeId[];
}

export type LobbyMode = 'online' | 'hotspot';
export type LobbyFormat = 'single' | 'tournament';
export type LobbyTourneyLength = 5 | 7 | 9;

export interface LobbyLiveState {
  x: number;
  y: number;
  x2?: number;
  y2?: number;
  bx?: number;
  by?: number;
  p?: number;
  s?: number;
  t?: number;
}

export interface LobbyMatchInfo {
  mode: LobbyMode;
  lobbyType: LobbyFormat;
  roomId: string;
  roomName: string;
  role: 'host' | 'guest';
  gameId: GameId;
  difficulty: DifficultyLevel;
  opponentName: string;
  opponentAvatar: AvatarId;
  opponentScore: number;
  opponentFinished: boolean;
  localScore: number;
  localFinished: boolean;
  matchRound: number;
  tourneyLength: LobbyTourneyLength;
  tourneyIndex: number;
  tourneyQueue: GameId[];
  hostWins: number;
  guestWins: number;
  status: 'playing' | 'finished';
  opponentLive?: LobbyLiveState | null;
  opponentLiveFrame?: string | null;
  opponentReaction?: LobbyReaction | null;
  localReaction?: LobbyReaction | null;
}

