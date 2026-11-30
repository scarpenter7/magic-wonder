import type { EnemyGroup } from './enemies';
import type { BasicColor } from './types';

export type Reward = 'spell' | 'artifact' | 'advancedAction' | 'unit' | 'crystals4';

export type RuinToken =
  | { id: string; kind: 'altar'; color: BasicColor }
  | { id: string; kind: 'enemies'; enemies: EnemyGroup[]; rewards: Reward[] };

export const ALTAR_COST = 3;
export const ALTAR_FAME = 7;

/**
 * Base-game ancient ruins tokens. The set of tokens comes from the wiki's token list; the rewards
 * were read from a small picture of the tokens and should be checked against the physical ones.
 */
export const RUIN_TOKENS: RuinToken[] = [
  { id: 'altar-blue', kind: 'altar', color: 'blue' },
  { id: 'altar-green', kind: 'altar', color: 'green' },
  { id: 'altar-red', kind: 'altar', color: 'red' },
  { id: 'altar-white', kind: 'altar', color: 'white' },
  { id: 'brown-red', kind: 'enemies', enemies: ['dungeon', 'draconum'], rewards: ['artifact', 'artifact'] },
  { id: 'green-red', kind: 'enemies', enemies: ['orc', 'draconum'], rewards: ['artifact', 'advancedAction'] },
  { id: 'grey-white', kind: 'enemies', enemies: ['keep', 'city'], rewards: ['artifact', 'spell'] },
  { id: 'grey-brown', kind: 'enemies', enemies: ['keep', 'dungeon'], rewards: ['artifact'] },
  { id: 'grey-purple', kind: 'enemies', enemies: ['keep', 'mageTower'], rewards: ['unit'] },
  { id: 'green-brown', kind: 'enemies', enemies: ['orc', 'dungeon'], rewards: ['artifact'] },
  { id: 'green-green', kind: 'enemies', enemies: ['orc', 'orc'], rewards: ['crystals4'] },
  { id: 'brown-purple', kind: 'enemies', enemies: ['dungeon', 'mageTower'], rewards: ['spell', 'crystals4'] },
];
