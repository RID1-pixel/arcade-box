import { GameId } from '../../types';
import { ArcheryProGame } from './ArcheryProGame';
import { AsteroidBlastGame } from './AsteroidBlastGame';
import { BeatDropGame } from './BeatDropGame';
import { BlockDropGame } from './BlockDropGame';
import { BrickBreakerGame } from './BrickBreakerGame';
import { BubblePopGame } from './BubblePopGame';
import { ColorGateGame } from './ColorGateGame';
import { CosmicRaidGame } from './CosmicRaidGame';
import { CyberDashGame } from './CyberDashGame';
import { DartsMasterGame } from './DartsMasterGame';
import { DroneStrikeGame } from './DroneStrikeGame';
import { AdventureQuestEngine } from './engines/AdventureQuestEngine';
import { ArcadeActionShooterEngine } from './engines/ArcadeActionShooterEngine';
import { DashRunnerEngine } from './engines/DashRunnerEngine';
import { PuzzleLogicEngine } from './engines/PuzzleLogicEngine';
import { ReflexChallengeEngine } from './engines/ReflexChallengeEngine';
import { SportsArenaEngine } from './engines/SportsArenaEngine';
import { FreeKickProGame } from './FreeKickProGame';
import { FruitSliceGame } from './FruitSliceGame';
import { GalaxyStrikeGame } from './GalaxyStrikeGame';
import { GemSwapGame } from './GemSwapGame';
import { GoalRushGame } from './GoalRushGame';
import { HoopsRushGame } from './HoopsRushGame';
import { Hypertrack3DGame } from './Hypertrack3DGame';
import { LaserVanguardGame } from './LaserVanguardGame';
import { MathBlitzGame } from './MathBlitzGame';
import { MazeChompGame } from './MazeChompGame';
import { MazeRunnerGame } from './MazeRunnerGame';
import { MemoryFlipGame } from './MemoryFlipGame';
import { MeteorDodgeGame } from './MeteorDodgeGame';
import { MiniGolfGame } from './MiniGolfGame';
import { MoleWhackGame } from './MoleWhackGame';
import { NeonHockeyGame } from './NeonHockeyGame';
import { NeonPinballGame } from './NeonPinballGame';
import { NumberMergeGame } from './NumberMergeGame';
import { PatternPulseGame } from './PatternPulseGame';
import { PenaltyProGame } from './PenaltyProGame';
import { PistolHeroGame } from './PistolHeroGame';
import { QuickTapGame } from './QuickTapGame';
import { RingChampGame } from './RingChampGame';
import { SkyFlapGame } from './SkyFlapGame';
import { SkyHopGame } from './SkyHopGame';
import { SnakeRushGame } from './SnakeRushGame';
import { StackTowerGame } from './StackTowerGame';
import { StrikeZoneGame } from './StrikeZoneGame';
import { TankDuelGame } from './TankDuelGame';
import { TennisAceGame } from './TennisAceGame';
import { TicTacToeGame } from './TicTacToeGame';
import { TurboLaneGame } from './TurboLaneGame';
import { WordScrambleGame } from './WordScrambleGame';

export function GameRenderer({ gameId }: { gameId: GameId }) {
  switch (gameId) {
    case 'pistolhero':
      return <PistolHeroGame />;
    case 'skyflap':
      return <SkyFlapGame />;
    case 'goalrush':
      return <GoalRushGame />;
    case 'penaltypro':
      return <PenaltyProGame />;
    case 'freekick':
      return <FreeKickProGame />;
    case 'tennisace':
      return <TennisAceGame />;
    case 'minigolf':
      return <MiniGolfGame />;
    case 'mazerunner':
      return <MazeRunnerGame />;
    case 'basketball':
      return <HoopsRushGame />;
    case 'airhockey':
      return <NeonHockeyGame />;
    case 'bowling':
      return <StrikeZoneGame />;
    case 'boxing':
      return <RingChampGame />;
    case 'fruitdash':
      return <FruitSliceGame />;
    case 'carrush':
      return <TurboLaneGame />;
    case 'colorring':
      return <ColorGateGame />;
    case 'worddash':
      return <WordScrambleGame />;
    case 'mathblitz':
      return <MathBlitzGame />;
    case 'stacktower':
      return <StackTowerGame />;
    case 'tictactoe':
      return <TicTacToeGame />;
    case 'bubblepop':
      return <BubblePopGame />;
    case 'skyhop':
      return <SkyHopGame />;
    case 'molewhack':
      return <MoleWhackGame />;
    case 'meteordodge':
      return <MeteorDodgeGame />;
    case 'patternpulse':
      return <PatternPulseGame />;
    case 'blockdrop':
      return <BlockDropGame />;
    case 'snakerush':
      return <SnakeRushGame />;
    case 'brickbreaker':
      return <BrickBreakerGame />;
    case 'memoryflip':
      return <MemoryFlipGame />;
    case 'quicktap':
      return <QuickTapGame />;
    case 'numbermerge':
      return <NumberMergeGame />;
    case 'galaxystrike':
      return <GalaxyStrikeGame />;
    case 'neonpinball':
      return <NeonPinballGame />;
    case 'mazechomp':
      return <MazeChompGame />;
    case 'cyberdash':
      return <CyberDashGame />;
    case 'tankduel':
      return <TankDuelGame />;
    case 'asteroidblast':
      return <AsteroidBlastGame />;
    case 'archerypro':
      return <ArcheryProGame />;
    case 'dartsmaster':
      return <DartsMasterGame />;
    case 'gemswap':
      return <GemSwapGame />;
    case 'beatdrop':
      return <BeatDropGame />;

    // 12 Adventure games
    case 'relicraider':
    case 'shadowcrypt':
    case 'skyislands':
    case 'lavatemple':
    case 'piratecove':
    case 'frostcavern':
    case 'junglerun':
    case 'cybervault':
    case 'desertruins':
    case 'deepabyss':
    case 'starodyssey':
    case 'dragonkeep':
      return <AdventureQuestEngine gameId={gameId} />;

    // 9 Action shooter games
    case 'laservanguard':
      return <LaserVanguardGame />;
    case 'dronestrike':
      return <DroneStrikeGame />;
    case 'mecharena':
    case 'botswarm':
    case 'turboblaster':
    case 'neonsniper':
    case 'orbitdefense':
    case 'plasmasiege':
      return <ArcadeActionShooterEngine gameId={gameId} />;
    case 'cosmicraid':
      return <CosmicRaidGame />;

    // 8 Arcade runner/drifter games
    case 'hypertrack':
      return <Hypertrack3DGame />;
    case 'lavaleap':
    case 'pulseglider':
    case 'railgrinder':
    case 'neonsurfer':
    case 'windwalker':
    case 'gravityflip':
    case 'rocketdrift':
      return <DashRunnerEngine gameId={gameId} />;

    // 8 Puzzle games
    case 'gemcascade':
    case 'tileslider':
    case 'hexconnect':
    case 'codebreaker':
    case 'pipeflow':
    case 'memorymatrix':
    case 'sudokusprint':
    case 'runematch':
      return <PuzzleLogicEngine gameId={gameId} />;

    // 7 Sports games
    case 'speedsprint':
    case 'homerunderby':
    case 'volleysmash':
    case 'pingpongpro':
    case 'slamdunkpro':
    case 'curvemaster':
    case 'badmintonblitz':
      return <SportsArenaEngine gameId={gameId} />;

    // 6 Reflex games
    case 'laserdodger':
    case 'flashcatch':
    case 'rhythmpulse':
    case 'targetblitz':
    case 'colorsprint':
    case 'reactionduel':
      return <ReflexChallengeEngine gameId={gameId} />;
  }
}

