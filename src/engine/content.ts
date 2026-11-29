import type { CardDef, Terrain, TimeOfDay } from './types';

export const WOUND = 'wound';

/** The 16 shared basic action cards. Effects are encoded as data; no card text is reproduced. */
export const CARDS: Record<string, CardDef> = Object.fromEntries(
  (
    [
      { id: 'march', name: 'March', color: 'green', basic: { kind: 'move', amount: 2 }, strong: { kind: 'move', amount: 4 } },
      { id: 'stamina', name: 'Stamina', color: 'blue', basic: { kind: 'move', amount: 2 }, strong: { kind: 'move', amount: 4 } },
      { id: 'swiftness', name: 'Swiftness', color: 'white', basic: { kind: 'move', amount: 2 }, strong: { kind: 'attack', amount: 3, ranged: true } },
      {
        id: 'rage', name: 'Rage', color: 'red',
        basic: { kind: 'choice', options: [{ kind: 'attack', amount: 2 }, { kind: 'block', amount: 2 }] },
        strong: { kind: 'attack', amount: 4 },
      },
      {
        id: 'determination', name: 'Determination', color: 'blue',
        basic: { kind: 'choice', options: [{ kind: 'attack', amount: 2 }, { kind: 'block', amount: 2 }] },
        strong: { kind: 'block', amount: 5 },
      },
      {
        id: 'tranquility', name: 'Tranquility', color: 'green',
        basic: { kind: 'choice', options: [{ kind: 'heal', amount: 1 }, { kind: 'draw', amount: 1 }] },
        strong: { kind: 'choice', options: [{ kind: 'heal', amount: 2 }, { kind: 'draw', amount: 2 }] },
      },
      { id: 'promise', name: 'Promise', color: 'white', basic: { kind: 'influence', amount: 2 }, strong: { kind: 'influence', amount: 4 } },
      {
        id: 'threaten', name: 'Threaten', color: 'red',
        basic: { kind: 'influence', amount: 2 },
        strong: { kind: 'all', effects: [{ kind: 'influence', amount: 5 }, { kind: 'reputation', amount: -1 }] },
      },
      { id: 'crystallize', name: 'Crystallize', color: 'blue', basic: { kind: 'crystallize', free: false }, strong: { kind: 'crystallize', free: true } },
      { id: 'mana-draw', name: 'Mana Draw', color: 'white', basic: { kind: 'extraDie' }, strong: { kind: 'setDieForTokens' } },
      {
        id: 'concentration', name: 'Concentration', color: 'green',
        basic: { kind: 'gainToken', colors: ['blue', 'white', 'red'] },
        strong: { kind: 'unimplemented', note: 'boosted strong effect of another card' },
      },
      { id: 'improvisation', name: 'Improvisation', color: 'red', basic: { kind: 'discardFor', amount: 3 }, strong: { kind: 'discardFor', amount: 5 } },
      { id: WOUND, name: 'Wound', color: null, basic: { kind: 'unimplemented', note: 'wound' }, strong: { kind: 'unimplemented', note: 'wound' } },
    ] as CardDef[]
  ).map((c) => [c.id, c]),
);

/** Starting deed deck. Hero-specific replacement cards arrive with the full card set. */
export const BASIC_DECK: string[] = [
  'rage', 'rage', 'determination', 'swiftness', 'swiftness', 'march', 'march', 'stamina', 'stamina',
  'tranquility', 'promise', 'threaten', 'crystallize', 'mana-draw', 'concentration', 'improvisation',
];

export const HEROES = ['Arythea', 'Tovak', 'Goldyx', 'Norowas'];

/** Move cost by terrain as [day, night]; null means impassable. */
export const TERRAIN_COST: Record<Terrain, [number, number] | null> = {
  plains: [2, 2],
  hills: [3, 3],
  forest: [3, 5],
  wasteland: [4, 4],
  desert: [5, 3],
  swamp: [5, 5],
  lake: null,
  mountain: null,
};

export function moveCost(terrain: Terrain, time: TimeOfDay): number | null {
  const c = TERRAIN_COST[terrain];
  return c ? c[time === 'day' ? 0 : 1] : null;
}

export const EXPLORE_COST = 2;
export const MAX_CRYSTALS = 3;
export const BASE_HAND_LIMIT = 5;

export interface TacticDef {
  number: number;
  name: string;
  implemented: boolean;
}

/** Tactic numbers set turn order. Only some effects are wired up so far. */
export const TACTICS: Record<TimeOfDay, TacticDef[]> = {
  day: [
    { number: 1, name: 'Early Bird', implemented: true },
    { number: 2, name: 'Rethink', implemented: false },
    { number: 3, name: 'Mana Steal', implemented: false },
    { number: 4, name: 'Planning', implemented: true },
    { number: 5, name: 'Great Start', implemented: true },
    { number: 6, name: 'The Right Moment', implemented: false },
  ],
  night: [
    { number: 1, name: 'From the Dusk', implemented: true },
    { number: 2, name: 'Long Night', implemented: false },
    { number: 3, name: 'Mana Search', implemented: false },
    { number: 4, name: 'Midnight Meditation', implemented: false },
    { number: 5, name: 'Preparation', implemented: false },
    { number: 6, name: 'Sparing Power', implemented: false },
  ],
};


/** Fame needed to reach each level (index 0 = level 1), as printed on the Fame track. */
export const LEVEL_FAME = [0, 3, 8, 15, 24, 35, 48, 63, 80, 99];

export function levelFor(fame: number): number {
  let level = 1;
  while (level < LEVEL_FAME.length && fame >= LEVEL_FAME[level]) level++;
  return level;
}

/** Armor and hand limit by level pair (1-2, 3-4, ...). Higher pairs are from recollection; needs checking. */
export function levelStats(level: number): { armor: number; handLimit: number } {
  return [
    { armor: 2, handLimit: 5 },
    { armor: 3, handLimit: 5 },
    { armor: 3, handLimit: 6 },
    { armor: 4, handLimit: 6 },
    { armor: 4, handLimit: 7 },
  ][Math.floor((level - 1) / 2)];
}

export const MAX_REPUTATION = 7;

/**
 * Influence modifier for each Reputation position from -7 to +7, as printed on the Reputation track.
 * null is the "X" space, where locals refuse to deal with the hero at all.
 */
export const REPUTATION_MODIFIER: (number | null)[] = [null, -5, -3, -2, -1, -1, 0, 0, 0, 1, 1, 2, 2, 3, 5];

export function reputationModifier(reputation: number): number | null {
  return REPUTATION_MODIFIER[reputation + MAX_REPUTATION];
}
