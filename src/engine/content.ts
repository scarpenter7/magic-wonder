import type { CardDef, Terrain, TileDef, TimeOfDay } from './types';
import type { Rng } from './rng';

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

/**
 * PLACEHOLDER MAP TILES. These are not the published tile layouts: the start tile is a stand-in and
 * the rest are generated from terrain weights. Real layouts (with sites and enemies) replace this in milestone 2.
 */
export const START_TILE: TileDef = {
  id: 'start-A',
  kind: 'start',
  hexes: [
    { terrain: 'plains', site: 'portal' },
    { terrain: 'plains' },
    { terrain: 'lake' },
    { terrain: 'lake' },
    { terrain: 'lake' },
    { terrain: 'plains' },
    { terrain: 'forest' },
  ],
};

const COUNTRYSIDE_WEIGHTS: [Terrain, number][] = [
  ['plains', 5], ['forest', 3], ['hills', 3], ['swamp', 1], ['desert', 1], ['wasteland', 1], ['lake', 1], ['mountain', 1],
];
const CORE_WEIGHTS: [Terrain, number][] = [
  ['plains', 2], ['forest', 2], ['hills', 3], ['swamp', 2], ['desert', 3], ['wasteland', 3], ['lake', 1], ['mountain', 2],
];

function weighted(rng: Rng, weights: [Terrain, number][]): Terrain {
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let roll = rng.int(total);
  for (const [t, w] of weights) {
    if (roll < w) return t;
    roll -= w;
  }
  return weights[0][0];
}

export function generatePlaceholderTile(rng: Rng, kind: 'countryside' | 'core', n: number): TileDef {
  const weights = kind === 'countryside' ? COUNTRYSIDE_WEIGHTS : CORE_WEIGHTS;
  const hexes = Array.from({ length: 7 }, () => ({ terrain: weighted(rng, weights) }));
  // Keep the centre walkable so a tile is never a dead end by construction.
  if (TERRAIN_COST[hexes[0].terrain] === null) hexes[0].terrain = 'plains';
  return { id: `${kind}-${n}`, kind, hexes };
}
