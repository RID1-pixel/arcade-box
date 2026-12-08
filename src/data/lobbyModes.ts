import { GameId } from '../types';

export type LobbyScreenMode = 'same' | 'mini' | 'none';

export const LOBBY_SCREEN_MODE: Record<GameId, LobbyScreenMode> = {
  // Action (14) — 2 same, 12 mini
  pistolhero: 'same',
  meteordodge: 'mini',
  galaxystrike: 'mini',
  tankduel: 'same',
  asteroidblast: 'mini',
  laservanguard: 'mini',
  mecharena: 'mini',
  botswarm: 'mini',
  turboblaster: 'mini',
  neonsniper: 'mini',
  orbitdefense: 'mini',
  dronestrike: 'mini',
  plasmasiege: 'mini',
  cosmicraid: 'mini',

  // Arcade (18) — 12 same, 6 mini
  skyflap: 'same',
  skyhop: 'same',
  snakerush: 'same',
  brickbreaker: 'mini',
  carrush: 'mini',
  colorring: 'same',
  stacktower: 'same',
  neonpinball: 'mini',
  mazechomp: 'same',
  cyberdash: 'mini',
  hypertrack: 'mini',
  lavaleap: 'same',
  pulseglider: 'same',
  railgrinder: 'same',
  neonsurfer: 'same',
  windwalker: 'same',
  gravityflip: 'same',
  rocketdrift: 'mini',

  // Sports (18) — ALL 18 same
  goalrush: 'same',
  penaltypro: 'same',
  freekick: 'same',
  tennisace: 'same',
  minigolf: 'same',
  basketball: 'same',
  airhockey: 'same',
  bowling: 'same',
  boxing: 'same',
  archerypro: 'same',
  dartsmaster: 'same',
  speedsprint: 'same',
  homerunderby: 'same',
  volleysmash: 'same',
  pingpongpro: 'same',
  slamdunkpro: 'same',
  curvemaster: 'same',
  badmintonblitz: 'same',

  // Puzzle (18) — 4 same, 1 mini, 13 none
  tictactoe: 'same',
  bubblepop: 'same',
  patternpulse: 'none',
  blockdrop: 'mini',
  memoryflip: 'same',
  numbermerge: 'none',
  mazerunner: 'same',
  worddash: 'none',
  mathblitz: 'none',
  gemswap: 'none',
  gemcascade: 'none',
  tileslider: 'none',
  hexconnect: 'none',
  codebreaker: 'none',
  pipeflow: 'none',
  memorymatrix: 'none',
  sudokusprint: 'none',
  runematch: 'none',

  // Reflex (10) — 4 same, 1 mini, 5 none
  molewhack: 'same',
  quicktap: 'none',
  fruitdash: 'mini',
  beatdrop: 'none',
  laserdodger: 'same',
  flashcatch: 'none',
  rhythmpulse: 'same',
  targetblitz: 'none',
  colorsprint: 'none',
  reactionduel: 'same',

  // Adventure (12) — 9 same, 3 mini (DesertRuins, FrostCavern, JungleExpedition)
  relicraider: 'same',
  shadowcrypt: 'same',
  skyislands: 'same',
  lavatemple: 'same',
  piratecove: 'same',
  frostcavern: 'mini',
  junglerun: 'mini',
  cybervault: 'same',
  desertruins: 'mini',
  deepabyss: 'same',
  starodyssey: 'same',
  dragonkeep: 'same',
};

export function getLobbyScreenMode(gameId: GameId): LobbyScreenMode {
  return LOBBY_SCREEN_MODE[gameId] ?? 'mini';
}

export function getLobbyScreenModeLabel(mode: LobbyScreenMode): string {
  switch (mode) {
    case 'same':
      return 'Same Screen';
    case 'mini':
      return 'Mini Screen';
    case 'none':
      return 'None';
  }
}

export function seededLobbyRng(seedStr: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
