export type BasicColor = 'red' | 'blue' | 'green' | 'white';
export type ManaColor = BasicColor | 'gold' | 'black';
export const BASIC_COLORS: BasicColor[] = ['red', 'blue', 'green', 'white'];
export const DIE_FACES: ManaColor[] = ['red', 'blue', 'green', 'white', 'gold', 'black'];

export type Terrain =
  | 'plains'
  | 'hills'
  | 'forest'
  | 'wasteland'
  | 'desert'
  | 'swamp'
  | 'lake'
  | 'mountain';

export type TimeOfDay = 'day' | 'night';

/** Card effects are data, so content can be swapped without touching the engine. */
export type Effect =
  | { kind: 'move'; amount: number }
  | { kind: 'influence'; amount: number }
  | { kind: 'attack'; amount: number; ranged?: boolean }
  | { kind: 'block'; amount: number }
  | { kind: 'heal'; amount: number }
  | { kind: 'draw'; amount: number }
  | { kind: 'reputation'; amount: number }
  | { kind: 'gainToken'; colors: BasicColor[] }
  | { kind: 'crystallize'; free: boolean }
  | { kind: 'extraDie' }
  | { kind: 'setDieForTokens' }
  | { kind: 'discardFor'; amount: number }
  | { kind: 'choice'; options: Effect[] }
  | { kind: 'all'; effects: Effect[] }
  | { kind: 'unimplemented'; note: string };

export interface CardDef {
  id: string;
  name: string;
  /** null for wounds. */
  color: BasicColor | null;
  basic: Effect;
  strong: Effect;
}

export type Payment =
  | { from: 'token'; color: BasicColor }
  | { from: 'crystal'; color: BasicColor }
  | { from: 'die'; index: number; as: BasicColor };

/** A fully resolved step of a card effect. Actions carry these, so nothing is left to choose at apply time. */
export type Op =
  | { op: 'pay'; payment: Payment }
  | { op: 'move'; n: number }
  | { op: 'influence'; n: number }
  | { op: 'draw'; n: number }
  | { op: 'heal'; n: number }
  | { op: 'reputation'; n: number }
  | { op: 'token'; color: BasicColor }
  | { op: 'crystal'; color: BasicColor }
  | { op: 'extraDie' }
  | { op: 'setDie'; index: number; color: BasicColor }
  | { op: 'discard'; handIndex: number };

export type PlayMode = 'basic' | 'strong' | 'sidewaysMove' | 'sidewaysInfluence';

export type Action =
  | { type: 'chooseTactic'; tactic: number }
  | { type: 'playCard'; handIndex: number; mode: PlayMode; ops: Op[] }
  /** Standard Rest: discard one non-Wound card and do nothing else this turn. */
  | { type: 'rest'; handIndex: number }
  | { type: 'move'; q: number; r: number }
  | { type: 'explore'; i: number; j: number }
  | { type: 'announceEndOfRound' }
  | { type: 'endTurn' };

export interface Die {
  color: ManaColor;
  takenBy: number | null;
  noReroll: boolean;
}

export interface Hex {
  q: number;
  r: number;
  terrain: Terrain;
  tileId: string;
  site?: Site;
  /** Mine crystal colour or city colour. */
  color?: BasicColor;
  rampaging?: 'orc' | 'draconum';
}

export type Site =
  | 'portal' | 'village' | 'monastery' | 'glade' | 'mine' | 'keep' | 'mageTower'
  | 'den' | 'spawningGrounds' | 'dungeon' | 'tomb' | 'ruins' | 'city';

export interface TileHex {
  terrain: Terrain;
  site?: Site;
  color?: BasicColor;
  rampaging?: 'orc' | 'draconum';
  /** Site read from a low-resolution reference image and not yet confirmed. */
  unsure?: boolean;
}

export interface TileDef {
  id: string;
  kind: 'start' | 'countryside' | 'core';
  city?: boolean;
  /** Index 0 is the centre; 1-6 follow DIRS order (E, NE, NW, W, SW, SE). */
  hexes: TileHex[];
}

export interface Player {
  id: number;
  name: string;
  hero: string;
  controller: 'human' | 'ai';
  q: number;
  r: number;
  fame: number;
  reputation: number;
  handLimit: number;
  deck: string[];
  hand: string[];
  discard: string[];
  playArea: string[];
  crystals: Record<BasicColor, number>;
  tactic: number | null;
  // Per-turn state, cleared at end of turn.
  tokens: Record<BasicColor, number>;
  movePoints: number;
  influencePoints: number;
  diceUsed: number;
  extraDice: number;
  cardsUsed: number;
  rested: boolean;
  actionsTaken: number;
}

export interface GameState {
  seed: number;
  rngState: number;
  phase: 'tactics' | 'turns' | 'gameOver';
  round: number;
  totalRounds: number;
  time: TimeOfDay;
  players: Player[];
  /** Players still to pick a tactic, in picking order. */
  tacticsQueue: number[];
  availableTactics: number[];
  turnOrder: number[];
  turnIndex: number;
  endAnnouncedBy: number | null;
  finalTurnsLeft: number;
  source: Die[];
  hexes: Record<string, Hex>;
  /** Tile slot key "i,j" -> tile id. */
  placedTiles: Record<string, string>;
  tileStack: TileDef[];
}

export interface PlayerSetup {
  name: string;
  hero: string;
  controller: 'human' | 'ai';
}

export interface SetupOptions {
  seed: number;
  players: PlayerSetup[];
  totalRounds?: number;
  countrysideTiles?: number;
  cityTiles?: number;
  nonCityTiles?: number;
}
