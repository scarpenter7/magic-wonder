import { EXTRA_CARDS } from './playable';
import type { BasicColor, CardDef, Terrain, TimeOfDay } from './types';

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
        strong: { kind: 'boost', bonus: 2 },
      },
      { id: 'improvisation', name: 'Improvisation', color: 'red', basic: { kind: 'discardFor', amount: 3 }, strong: { kind: 'discardFor', amount: 5 } },
      // Hero-specific cards, each replacing one basic card in that hero's deck.
      {
        id: 'battle-versatility', name: 'Battle Versatility', color: 'red',
        basic: { kind: 'choice', options: [{ kind: 'attack', amount: 2 }, { kind: 'block', amount: 2 }, { kind: 'attack', amount: 1, ranged: true }] },
        strong: { kind: 'choice', options: [
          { kind: 'attack', amount: 4 }, { kind: 'block', amount: 4 },
          { kind: 'attack', amount: 3, element: 'fire' }, { kind: 'block', amount: 3, element: 'fire' },
          { kind: 'attack', amount: 3, ranged: true }, { kind: 'attack', amount: 2, siege: true },
        ] },
      },
      {
        id: 'cold-toughness', name: 'Cold Toughness', color: 'blue',
        basic: { kind: 'choice', options: [{ kind: 'attack', amount: 2, element: 'ice' }, { kind: 'block', amount: 3, element: 'ice' }] },
        strong: { kind: 'featureBlock', amount: 5 },
      },
      {
        id: 'will-focus', name: 'Will Focus', color: 'green',
        basic: { kind: 'choice', options: [{ kind: 'gainToken', colors: ['blue', 'white', 'red'] }, { kind: 'gainCrystal', color: 'green' }] },
        strong: { kind: 'boost', bonus: 3 },
      },
      {
        id: 'noble-manners', name: 'Noble Manners', color: 'white',
        basic: { kind: 'all', effects: [{ kind: 'influence', amount: 2 }, { kind: 'courtesy', reputation: false }] },
        strong: { kind: 'all', effects: [{ kind: 'influence', amount: 4 }, { kind: 'courtesy', reputation: true }] },
      },
      // Expansion heroes' cards.
      {
        id: 'swift-reflexes', name: 'Swift Reflexes', color: 'white',
        basic: { kind: 'choice', options: [{ kind: 'move', amount: 2 }, { kind: 'attack', amount: 1, ranged: true }, { kind: 'enemy', attack: -1 }] },
        strong: { kind: 'choice', options: [{ kind: 'move', amount: 4 }, { kind: 'attack', amount: 3, ranged: true }, { kind: 'enemy', attack: -2 }] },
      },
      {
        id: 'tirelessness', name: 'Tirelessness', color: 'blue',
        basic: { kind: 'all', effects: [{ kind: 'move', amount: 2 }, { kind: 'moveBonus', persistent: false }] },
        strong: { kind: 'all', effects: [{ kind: 'move', amount: 4 }, { kind: 'moveBonus', persistent: true }] },
      },
      {
        id: 'savage-harvesting', name: 'Savage Harvesting', color: 'green',
        basic: { kind: 'all', effects: [{ kind: 'move', amount: 2 }, { kind: 'harvest', charges: 1 }] },
        strong: { kind: 'all', effects: [{ kind: 'move', amount: 4 }, { kind: 'harvest', charges: 99 }] },
      },
      {
        id: 'ruthless-coercion', name: 'Ruthless Coercion', color: 'red',
        basic: { kind: 'all', effects: [{ kind: 'influence', amount: 2 }, { kind: 'recruitDiscount', amount: 2, reputation: -1 }] },
        strong: { kind: 'coercion' },
      },
      {
        id: 'one-with-the-land', name: 'One With the Land', color: 'green',
        basic: { kind: 'choice', options: [{ kind: 'move', amount: 2 }, { kind: 'heal', amount: 1 }, { kind: 'block', amount: 2 }] },
        strong: { kind: 'choice', options: [{ kind: 'move', amount: 4 }, { kind: 'heal', amount: 2 }, { kind: 'landBlock' }] },
      },
      {
        id: 'druidic-paths', name: 'Druidic Paths', color: 'blue',
        basic: { kind: 'all', effects: [{ kind: 'move', amount: 2 }, { kind: 'terrainOnce', by: 1, min: 2 }] },
        strong: { kind: 'all', effects: [{ kind: 'move', amount: 4 }, { kind: 'terrainChoice', by: 1, min: 2 }] },
      },
      { id: WOUND, name: 'Wound', color: null, basic: { kind: 'unimplemented', note: 'wound' }, strong: { kind: 'unimplemented', note: 'wound' } },
    ] as CardDef[]
  ).concat(EXTRA_CARDS).map((c) => [c.id, c]),
);

/** Starting deed deck. Hero-specific replacement cards arrive with the full card set. */
export const BASIC_DECK: string[] = [
  'rage', 'rage', 'determination', 'swiftness', 'swiftness', 'march', 'march', 'stamina', 'stamina',
  'tranquility', 'promise', 'threaten', 'crystallize', 'mana-draw', 'concentration', 'improvisation',
];

/** The four base-game heroes, then the three from the expansions. */
export const HEROES = ['Arythea', 'Tovak', 'Goldyx', 'Norowas', 'Wolfhawk', 'Krang', 'Braevalar'];

/** Each hero swaps basic cards for cards of their own: [replaced, replacement] pairs. */
export const HERO_CARDS: Record<string, [string, string][]> = {
  Arythea: [['rage', 'battle-versatility']],
  Tovak: [['determination', 'cold-toughness']],
  Goldyx: [['concentration', 'will-focus']],
  Norowas: [['promise', 'noble-manners']],
  Wolfhawk: [['swiftness', 'swift-reflexes'], ['stamina', 'tirelessness']],
  Krang: [['march', 'savage-harvesting'], ['threaten', 'ruthless-coercion']],
  Braevalar: [['march', 'one-with-the-land'], ['stamina', 'druidic-paths']],
};

export function deckFor(hero: string): string[] {
  const deck = [...BASIC_DECK];
  for (const [from, to] of HERO_CARDS[hero] ?? []) deck[deck.indexOf(from)] = to;
  return deck;
}

/** Move cost by terrain as [day, night]; null means impassable. Checked against the terrain reference pages. */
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
  effect: string;
  implemented: boolean;
}

/** Tactic numbers set turn order. Effects are from the tactic cards, reworded; all are wired up. */
export const TACTICS: Record<TimeOfDay, TacticDef[]> = {
  day: [
    { number: 1, name: 'Early Bird', effect: 'None.', implemented: true },
    { number: 2, name: 'Rethink', effect: 'When taken: discard up to 3 cards (Wounds allowed), draw as many, then shuffle the discard pile into the deck.', implemented: true },
    { number: 3, name: 'Mana Steal', effect: 'When taken: set aside a basic-colour Source die. Use its mana on one turn this day, then re-roll and return it.', implemented: true },
    { number: 4, name: 'Planning', effect: 'At end of turn, with 2 or more cards in hand before drawing, draw as if the hand limit were 1 higher.', implemented: true },
    { number: 5, name: 'Great Start', effect: 'When taken: draw 2 cards.', implemented: true },
    { number: 6, name: 'The Right Moment', effect: 'Once this day, during a turn: take another turn straight after this one.', implemented: true },
  ],
  night: [
    { number: 1, name: 'From the Dusk', effect: 'None.', implemented: true },
    { number: 2, name: 'Long Night', effect: 'Once this night, as soon as your deck is empty: shuffle the discard pile and put 3 random cards from it back as the deck. If you were drawing, go on drawing.', implemented: true },
    { number: 3, name: 'Mana Search', effect: 'Once a turn, before using Source mana: re-roll up to 2 Source dice. Gold (depleted) dice must be chosen first.', implemented: true },
    { number: 4, name: 'Midnight Meditation', effect: 'Once this night, before a turn: shuffle up to 5 hand cards (Wounds allowed) into the deck and draw as many.', implemented: true },
    { number: 5, name: 'Preparation', effect: 'When taken: search the deck for any one card and take it; shuffle the deck.', implemented: true },
    { number: 6, name: 'Sparing Power', effect: 'Before each turn: either put the top deck card under this tactic, or flip it and take every card stored there.', implemented: true },
  ],
};


/** Fame needed to reach each level (index 0 = level 1), as printed on the Fame track. */
export const LEVEL_FAME = [0, 3, 8, 15, 24, 35, 48, 63, 80, 99];

export function levelFor(fame: number): number {
  let level = 1;
  while (level < LEVEL_FAME.length && fame >= LEVEL_FAME[level]) level++;
  return level;
}

/** Armor and hand limit by level pair (1-2, 3-4, ...), as printed on the level tokens. */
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

/**
 * City garrisons by city colour and level (1-11), as shown on the city cards. Each entry is the
 * pile one defender is drawn from.
 */
const garrison = (rows: string): import('./enemies').EnemyGroup[][] =>
  rows.trim().split(/\s*\|\s*/).map((row) =>
    [...row].map((ch) => ({ K: 'keep', M: 'mageTower', C: 'city', D: 'dungeon' } as const)[ch as 'K' | 'M' | 'C' | 'D']));

export const CITY_GARRISON: Record<BasicColor, import('./enemies').EnemyGroup[][]> = {
  blue: garrison('KM | MM | MC | KMC | MMC | MCC | KMMC | MMCC | MCCC | KMMCC | MMCCC'),
  white: garrison('C | KC | CC | KKC | KCC | KKKC | KKCC | KCCC | KKKCC | KKCCC | KCCCC'),
  green: garrison('KD | DD | KKD | KDC | DDC | KKDC | KDDC | DDCC | KDDDC | KDDCC | DDCCC'),
  red: garrison('C | DM | DC | DMM | DMC | DDMM | DMMC | DMCC | DDMMC | DDMCC | DMCCC'),
};

export const HEALING_COST = { village: 3, monastery: 2 } as const;
