import React from 'react';
import { GameId } from '../../../types';
import {
  DragonKeepGame,
  LavaTempleGame,
  PirateCoveGame,
  RelicRaiderGame,
  ShadowCryptGame,
  SkyIslandsGame,
} from './adventure/AdventureActionSet';
import {
  CyberVaultGame,
  DeepAbyssGame,
  DesertRuinsGame,
  FrostCavernGame,
  JungleRunGame,
  StarOdysseyGame,
} from './adventure/AdventureExploreSet';

export function AdventureQuestEngine({ gameId }: { gameId: GameId }) {
  switch (gameId) {
    case 'shadowcrypt':
      return <ShadowCryptGame gameId={gameId} />;
    case 'skyislands':
      return <SkyIslandsGame gameId={gameId} />;
    case 'lavatemple':
      return <LavaTempleGame gameId={gameId} />;
    case 'piratecove':
      return <PirateCoveGame gameId={gameId} />;
    case 'frostcavern':
      return <FrostCavernGame gameId={gameId} />;
    case 'junglerun':
      return <JungleRunGame gameId={gameId} />;
    case 'cybervault':
      return <CyberVaultGame gameId={gameId} />;
    case 'desertruins':
      return <DesertRuinsGame gameId={gameId} />;
    case 'deepabyss':
      return <DeepAbyssGame gameId={gameId} />;
    case 'starodyssey':
      return <StarOdysseyGame gameId={gameId} />;
    case 'dragonkeep':
      return <DragonKeepGame gameId={gameId} />;
    case 'relicraider':
    default:
      return <RelicRaiderGame gameId={gameId} />;
  }
}
