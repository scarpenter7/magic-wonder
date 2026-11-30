import type { Element, EnemyGroup } from './enemies';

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
  | { kind: 'attack'; amount: number; ranged?: boolean; siege?: boolean; element?: Element }
  | { kind: 'block'; amount: number; element?: Element }
  /** Play another Action card's strong effect for free, with a bonus to its Move, Influence, Attack or Block. */
  | { kind: 'boost'; bonus: number }
  /** Ice Block 5, plus 1 for each ability, resistance and attack element of the enemy blocked. */
  | { kind: 'featureBlock'; amount: number }
  /** Fame (and optionally Reputation) at end of turn if the hero interacted with locals. */
  | { kind: 'courtesy'; reputation: boolean }
  | { kind: 'heal'; amount: number }
  | { kind: 'draw'; amount: number }
  | { kind: 'reputation'; amount: number }
  | { kind: 'gainToken'; colors: BasicColor[] }
  | { kind: 'gainCrystal'; color: BasicColor }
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
  | { from: 'die'; index: number; as: BasicColor }
  /** The die set aside with the Mana Steal tactic. */
  | { from: 'stolen'; index: number; as: BasicColor }
  /** A gold mana token, usable as any basic colour by day. */
  | { from: 'goldToken'; as: BasicColor };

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
  | { op: 'discard'; handIndex: number }
  | { op: 'attack'; n: number; kind: AttackKind; element: Element }
  | { op: 'block'; n: number; element: Element }
  /** Move another hand card into play alongside the card being played. */
  | { op: 'playExtra'; handIndex: number }
  | { op: 'featureBlock' }
  | { op: 'courtesy'; reputation: boolean };

export type AttackKind = 'melee' | 'ranged' | 'siege';

export type PlayMode = 'basic' | 'strong' | 'sidewaysMove' | 'sidewaysInfluence' | 'sidewaysAttack' | 'sidewaysBlock';

export type Action =
  | { type: 'chooseTactic'; tactic: number }
  | { type: 'playCard'; handIndex: number; mode: PlayMode; ops: Op[] }
  /** Standard Rest: discard one non-Wound card and do nothing else this turn. */
  | { type: 'rest'; handIndex: number }
  | { type: 'move'; q: number; r: number }
  | { type: 'explore'; i: number; j: number }
  /** Slow Recovery: with only Wounds in hand, discard one of them. */
  | { type: 'slowRecovery' }
  /** Fight one or more adjacent rampaging enemies; targets are hex keys. */
  | { type: 'challenge'; targets: string[] }
  /** Spend the whole attack pool on these combat enemies (indices). */
  | { type: 'attack'; targets: number[] }
  /** Spend the whole block pool on one combat enemy (index). */
  | { type: 'block'; target: number }
  | { type: 'endPhase' }
  /** Enter the adventure site the hero stands on (monster den or dungeon) and fight. */
  | { type: 'enterSite' }
  | { type: 'burnMonastery' }
  /** Spend Influence at a village or monastery to remove one Wound from hand. */
  | { type: 'buyHealing' }
  | { type: 'plunder' }
  /** Pick the colour for a reward crystal when the die came up gold. */
  | { type: 'chooseCrystal'; color: BasicColor }
  // Tactic decisions and abilities.
  | { type: 'rethink'; handIndices: number[] }
  | { type: 'stealDie'; index: number }
  | { type: 'prepare'; card: string }
  | { type: 'rightMoment' }
  | { type: 'longNight' }
  | { type: 'manaSearch'; dice: number[] }
  | { type: 'meditate'; handIndices: number[] }
  | { type: 'sparingPower'; choice: 'stash' | 'take' }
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
  /** Id of the enemy token standing on this space. */
  enemy?: string;
  /** Enemy tokens defending the site here; face down until revealed. */
  garrison?: { enemyId: string; revealed: boolean }[];
  /** Player whose Shield marks this site as conquered (and, for a keep, owned). */
  owner?: number;
  /** A monastery that has been burned down. */
  burned?: boolean;
  /** The ancient ruins token here; face down when found at night. */
  ruin?: { token: string; revealed: boolean };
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
  level: number;
  armor: number;
  handLimit: number;
  deck: string[];
  hand: string[];
  discard: string[];
  playArea: string[];
  crystals: Record<BasicColor, number>;
  tactic: number | null;
  /** A once-per-round tactic ability has been spent. */
  tacticFlipped: boolean;
  /** Cards held face down under Sparing Power. */
  tacticStore: string[];
  /** Source die index held by Mana Steal, and whether its mana was used this turn. */
  stolenDie: number | null;
  stolenUsed: boolean;
  /** The Right Moment: take another turn after this one. */
  extraTurn: boolean;
  manaSearchUsed: boolean;
  sparingDone: boolean;
  // Per-turn state, cleared at end of turn.
  tokens: Record<BasicColor, number>;
  movePoints: number;
  influencePoints: number;
  diceUsed: number;
  extraDice: number;
  cardsUsed: number;
  rested: boolean;
  /** The turn's one action (so far: combat) has been taken; no more movement. */
  actionDone: boolean;
  /** Interacting with locals this turn: movement is over and the Reputation modifier has been applied. */
  interacted: boolean;
  plundered: boolean;
  /** Reward crystals still to be given a colour. */
  pendingCrystals: number;
  /** Rewards earned but not yet claimable because those card types are not in the game yet. */
  rewards: ('spell' | 'artifact' | 'advancedAction' | 'unit')[];
  /** Gold and black mana tokens; like other tokens they vanish at end of turn. */
  goldTokens: number;
  blackTokens: number;
  /** End-of-turn Fame and Reputation owed if the hero interacted this turn. */
  courtesyFame: number;
  courtesyReputation: number;
  actionsTaken: number;
}

export interface CombatEnemy {
  enemyId: string;
  /** Map space of a rampaging enemy; null for enemies not standing on the map. */
  hexKey: string | null;
  defeated: boolean;
  blocked: boolean;
  /** Token summoned to attack in this enemy's place during the block and damage phases. */
  summonedId: string | null;
  /** Defends the site being fought over, as opposed to a rampaging enemy that joined in. */
  fromGarrison: boolean;
  /** Protected by the walls of a fortified site. */
  siteFortified: boolean;
  /** Drawn just for this fight; discarded afterwards even if it survives. */
  temp: boolean;
  halfFame: boolean;
}

export type Pool = Record<Element, number>;

export interface Combat {
  playerId: number;
  /** Damage is assigned automatically between block and attack while heroes have no units. */
  phase: 'ranged' | 'block' | 'attack';
  enemies: CombatEnemy[];
  points: { melee: Pool; ranged: Pool; siege: Pool; block: Pool };
  woundsTaken: number;
  knockedOut: boolean;
  site: { hexKey: string; kind: Site } | null;
  /** Space to fall back to after a failed assault. */
  from: { q: number; r: number } | null;
  /** Dungeons are fought under night rules whatever the time. */
  nightRules: boolean;
  /** The block pool gains 1 Ice Block per feature of the enemy it is used on. */
  featureBlock: boolean;
}

export interface GameState {
  combat: Combat | null;
  /** Face-down pile of ancient ruins tokens. */
  ruinPile: string[];
  /** A choice a player owes straight after picking a tactic. */
  pendingTactic: { playerId: number; kind: 'rethink' | 'manaSteal' | 'preparation' } | null;
  enemyPiles: Record<EnemyGroup, { draw: string[]; discard: string[] }>;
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
