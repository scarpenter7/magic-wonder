import type { BasicColor, CardDef, Effect, Terrain } from './types';
import type { Element } from './enemies';

/**
 * Playable versions of the cards, Unit abilities and Skills, encoded as effects the engine can run.
 * Anything listed in `library.ts` or `skills.ts` but missing here is not in the game yet and is
 * left out of the decks. PARTIAL marks a card whose secondary clause is not modelled.
 */

const atk = (amount: number, extra: { ranged?: boolean; siege?: boolean; element?: Element } = {}): Effect => ({ kind: 'attack', amount, ...extra });
const blk = (amount: number, element?: Element): Effect => ({ kind: 'block', amount, ...(element ? { element } : {}) });
const move = (amount: number): Effect => ({ kind: 'move', amount });
const inf = (amount: number): Effect => ({ kind: 'influence', amount });
const all = (...effects: Effect[]): Effect => ({ kind: 'all', effects });
const choice = (...options: Effect[]): Effect => ({ kind: 'choice', options });
const crystal = (color: BasicColor): Effect => ({ kind: 'gainCrystal', color });
const token = (...colors: BasicColor[]): Effect => ({ kind: 'gainToken', colors });
const anyToken: Effect = choice(token('red', 'blue', 'green', 'white'), { kind: 'specialToken', color: 'gold' }, { kind: 'specialToken', color: 'black' });
const wound: Effect = { kind: 'takeWound' };
const none = (note: string): Effect => ({ kind: 'unimplemented', note });
const OPEN: Terrain[] = ['plains', 'desert', 'wasteland'];
const ALL_LAND: Terrain[] = ['plains', 'hills', 'forest', 'wasteland', 'desert', 'swamp'];

const card = (type: CardDef['type'], name: string, color: BasicColor | null, basic: Effect, strong: Effect): CardDef => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, type, color, basic, strong,
});
const A = (name: string, color: BasicColor, basic: Effect, strong: Effect) => card('advanced', name, color, basic, strong);
const S = (name: string, color: BasicColor, basic: Effect, strong: Effect) => card('spell', name, color, basic, strong);
const R = (name: string, basic: Effect, strong: Effect) => card('artifact', name, null, basic, strong);

export const ADVANCED_CARDS: CardDef[] = [
  A('Fire Bolt', 'red', crystal('red'), atk(3, { ranged: true, element: 'fire' })),
  A('Blood Rage', 'red', choice(atk(2), all(wound, atk(5))), choice(atk(4), all(wound, atk(9)))),
  A('Intimidate', 'red', all(choice(inf(4), atk(3)), { kind: 'reputation', amount: -1 }), all(choice(inf(8), atk(7)), { kind: 'reputation', amount: -2 })),
  A('Blood Ritual', 'red', all(wound, token('red'), anyToken), all(wound, { kind: 'tokens', count: 3 })), // PARTIAL: strong gives basic colours only
  A('Decompose', 'red', { kind: 'decompose', others: false }, { kind: 'decompose', others: true }),
  A('Ice Bolt', 'blue', crystal('blue'), atk(3, { ranged: true, element: 'ice' })),
  A('Ice Shield', 'blue', blk(3, 'ice'), all(blk(3, 'ice'), { kind: 'blockFlag', armor: -3 })),
  A('Frost Bridge', 'blue', all(move(2), { kind: 'terrain', set: { swamp: 1 } }), all(move(4), { kind: 'terrain', set: { swamp: 1, lake: 1 } })),
  A('Pure Magic', 'blue',
    { kind: 'payFor', options: { green: move(4), white: inf(4), blue: blk(4), red: atk(4) } },
    { kind: 'payFor', options: { green: move(7), white: inf(7), blue: blk(7), red: atk(7) } }),
  A('Steady Tempo', 'blue', move(2), move(4)), // PARTIAL: does not return to the deck
  A('Crystal Mastery', 'blue', { kind: 'crystalOwned' }, none('spent crystals return')),
  A('Swift Bolt', 'white', crystal('white'), atk(4, { ranged: true })),
  A('Agility', 'white', move(2), move(4)), // PARTIAL: Move cannot be spent as Attack
  A('Song of Wind', 'white',
    all(move(2), { kind: 'terrain', reduce: { terrains: OPEN, by: 1, min: 0 } }),
    all(move(2), { kind: 'terrain', reduce: { terrains: OPEN, by: 2, min: 0 } })), // PARTIAL: no lake crossing
  A('Heroic Tale', 'white', all(inf(3), { kind: 'recruitBonus', fame: 0, reputation: 1 }), all(inf(6), { kind: 'recruitBonus', fame: 1, reputation: 1 })),
  A('Diplomacy', 'white', inf(2), inf(4)), // PARTIAL: Influence cannot be used as Block
  A('Mana Storm', 'white', { kind: 'dieCrystal' }, none('re-roll the Source and use three extra dice')),
  A('Learning', 'white', inf(2), inf(4)), // PARTIAL: cannot buy an Advanced Action with it
  A('Crushing Bolt', 'green', crystal('green'), atk(3, { siege: true })),
  A('Refreshing Walk', 'green', all(move(2), { kind: 'heal', amount: 1, optional: true }), all(move(4), { kind: 'heal', amount: 2, optional: true })),
  A('Path Finding', 'green',
    all(move(2), { kind: 'terrain', reduce: { terrains: ALL_LAND, by: 1, min: 2 } }),
    all(move(4), { kind: 'terrain', set: { plains: 2, hills: 2, forest: 2, wasteland: 2, desert: 2, swamp: 2 } })),
  A('Regeneration', 'green',
    all({ kind: 'heal', amount: 1, optional: true }, { kind: 'readyUnit', maxLevel: 2 }),
    all({ kind: 'heal', amount: 2, optional: true }, { kind: 'readyUnit', maxLevel: 3 })),
  A('In Need', 'green', { kind: 'influencePerWound', base: 2, per: 1 }, { kind: 'influencePerWound', base: 4, per: 2 }),
  A('Ambush', 'green', move(2), move(4)), // PARTIAL: no bonus to the first Attack or Block
];

export const SPELL_CARDS: CardDef[] = [
  S('Fireball', 'red', atk(5, { ranged: true, element: 'fire' }), all(wound, atk(8, { siege: true, element: 'fire' }))),
  S('Flame Wall', 'red',
    choice(atk(5, { element: 'fire' }), blk(7, 'fire')),
    choice({ kind: 'perEnemy', effect: atk(5, { element: 'fire' }), bonus: 2 }, { kind: 'perEnemy', effect: blk(7, 'fire'), bonus: 2 })),
  S('Burning Shield', 'red', all(blk(4, 'fire'), { kind: 'blockFlag', fireAttack: 4 }), all(blk(4, 'fire'), { kind: 'blockFlag', destroy: true })),
  S('Demolish', 'red',
    { kind: 'enemies', armor: -1, ignoreSiteFort: true },
    all({ kind: 'enemy', destroy: true }, { kind: 'enemies', armor: -1 })),
  S('Snowstorm', 'blue', atk(5, { ranged: true, element: 'ice' }), all(wound, atk(8, { siege: true, element: 'ice' }))),
  S('Mana Bolt', 'blue',
    { kind: 'payFor', options: { blue: atk(8, { element: 'ice' }), red: atk(7, { element: 'coldFire' }), white: atk(6, { ranged: true, element: 'ice' }), green: atk(5, { siege: true, element: 'ice' }) } },
    { kind: 'payFor', options: { blue: atk(11, { element: 'ice' }), red: atk(10, { element: 'coldFire' }), white: atk(9, { ranged: true, element: 'ice' }), green: atk(8, { siege: true, element: 'ice' }) } }),
  S('Chill', 'blue', { kind: 'enemy', noAttack: true }, { kind: 'enemy', noAttack: true, armor: -4 }), // PARTIAL: Fire Resistance is not removed
  S('Expose', 'white',
    all({ kind: 'enemy', loseFort: true, loseRes: true }, atk(2, { ranged: true })),
    choice(all({ kind: 'enemies', loseFort: true }, atk(3, { ranged: true })), all({ kind: 'enemies', loseRes: true }, atk(3, { ranged: true })))),
  S('Whirlwind', 'white', { kind: 'enemy', noAttack: true }, { kind: 'enemy', destroy: true }),
  S('Tremor', 'green',
    choice({ kind: 'enemy', armor: -3 }, { kind: 'enemies', armor: -2 }),
    choice({ kind: 'enemy', armor: -3, fortifiedArmor: -6 }, { kind: 'enemies', armor: -2, fortifiedArmor: -4 })),
  S('Restoration', 'green', { kind: 'heal', amount: 3, forest: 5 }, { kind: 'heal', amount: 3, forest: 5 }), // PARTIAL: strong does not ready Units
];

const ring = (name: string, color: BasicColor) => R(name, all(token(color), crystal(color), { kind: 'fame', amount: 1 }), none('endless mana'));

export const ARTIFACT_CARDS: CardDef[] = [
  ring('Ruby Ring', 'red'),
  ring('Sapphire Ring', 'blue'),
  ring('Diamond Ring', 'white'),
  ring('Emerald Ring', 'green'),
  R('Horn of Wrath', all(atk(6, { siege: true }), { kind: 'rollWound' }), none('boosted siege attack')),
  R('Golden Grail', { kind: 'heal', amount: 2 }, { kind: 'heal', amount: 6 }), // PARTIAL: no Fame or card draw
  R('Endless Bag of Gold', all(inf(4), { kind: 'fame', amount: 2 }), all(inf(9), { kind: 'fame', amount: 3 })),
  R('Endless Gem Pouch',
    { kind: 'rollCrystals', rolls: 2 },
    all(token('red'), token('blue'), token('green'), token('white'),
      { kind: 'byTime', day: { kind: 'specialToken', color: 'gold' }, night: { kind: 'specialToken', color: 'black' } })),
  R('Amulet of the Sun',
    all({ kind: 'specialToken', color: 'gold' }, { kind: 'goldAnytime' }),
    all({ kind: 'specialToken', color: 'gold' }, { kind: 'specialToken', color: 'gold' }, { kind: 'specialToken', color: 'gold' }, { kind: 'goldAnytime' })), // PARTIAL: forests and reveals unchanged
  R('Amulet of Darkness', anyToken, { kind: 'tokens', count: 3 }), // PARTIAL: deserts and black mana by day unchanged
];

export const EXTRA_CARDS: CardDef[] = [...ADVANCED_CARDS, ...SPELL_CARDS, ...ARTIFACT_CARDS];

export interface UnitAbility {
  /** Mana that must be paid first. Costs are from recollection of the cards; the wiki lists effects only. */
  mana?: BasicColor;
  effect: Effect;
  /** The Unit is Wounded by using this. */
  woundsSelf?: boolean;
}

const ab = (effect: Effect, mana?: BasicColor): UnitAbility => ({ effect, ...(mana ? { mana } : {}) });
const either = (n: number, element?: Element): Effect => choice(atk(n, element ? { element } : {}), blk(n, element));
const swiftBlock = (n: number): Effect => all(blk(n), { kind: 'blockFlag', ignoreSwift: true });

export const UNIT_ABILITIES: Record<string, UnitAbility[]> = {
  'peasants': [ab(either(2)), ab(inf(2)), ab(move(2))],
  'herbalists': [ab({ kind: 'heal', amount: 2 }, 'green'), ab({ kind: 'readyUnit', maxLevel: 2 }), ab(token('green'))],
  'foresters': [ab(all(move(2), { kind: 'terrain', reduce: { terrains: ['forest', 'hills', 'swamp'], by: 1, min: 0 } })), ab(blk(3))],
  'utem-crossbowmen': [ab(either(3)), ab(atk(2, { ranged: true }))],
  'utem-guardsmen': [ab(atk(2)), ab(swiftBlock(4))],
  'utem-swordsmen': [ab(either(3)), { effect: either(6), woundsSelf: true }],
  'guardian-golems': [ab(either(2)), ab(blk(4, 'fire'), 'red'), ab(blk(4, 'ice'), 'blue')],
  'illusionists': [ab(inf(4)), ab({ kind: 'enemy', noAttack: true, unfortifiedOnly: true }, 'white'), ab(crystal('white'))],
  'red-cape-monks': [ab(either(3)), ab(either(4, 'fire'), 'red')],
  'northern-monks': [ab(either(3)), ab(either(4, 'ice'), 'blue')],
  'savage-monks': [ab(either(3)), ab(atk(4, { siege: true }), 'green')],
  'fire-golems': [ab(either(3)), ab(atk(4, { ranged: true, element: 'fire' }), 'red')],
  'ice-golems': [ab(either(3)), ab(atk(6, { element: 'ice' }), 'blue')],
  'fire-mages': [ab(atk(3, { ranged: true, element: 'fire' })), ab(either(6, 'fire'), 'red'), ab(all(token('red'), crystal('red')))],
  'ice-mages': [ab(either(4, 'ice')), ab(atk(4, { siege: true, element: 'ice' }), 'blue'), ab(all(token('blue'), crystal('blue')))],
  'amotep-gunners': [ab(either(5)), ab(atk(6, { ranged: true, element: 'fire' }), 'red')],
  'amotep-freezers': [ab(either(5)), ab({ kind: 'enemy', noAttack: true, armor: -3 }, 'blue')],
  'catapults': [ab(atk(3, { siege: true })), ab(atk(5, { siege: true, element: 'fire' }), 'red'), ab(atk(5, { siege: true, element: 'ice' }), 'blue')],
  'altem-mages': [ab({ kind: 'tokens', count: 2 }), ab(either(5, 'coldFire'))], // PARTIAL: no mana boosts, no black-mana ability
  'altem-guardians': [ab(atk(5)), ab(swiftBlock(8)), ab({ kind: 'unitsResistAll' }, 'green')],
};

const byTime = (day: Effect, night: Effect): Effect => ({ kind: 'byTime', day, night });
const motivation = (color: BasicColor): Effect => all({ kind: 'draw', amount: 2 }, { kind: 'ifLeastFame', effect: token(color) });
const craft = (color: BasicColor): Effect => all(crystal('blue'), token(color));

/** Skills the engine can run, by skill id. Interactive and Unit-boosting skills are not in yet. */
export const SKILL_EFFECTS: Record<string, Effect> = {
  'arythea-dark-paths': byTime(move(1), move(2)),
  'arythea-burning-power': choice(atk(1, { siege: true }), atk(1, { siege: true, element: 'fire' })),
  'arythea-hot-swordsmanship': choice(atk(2), atk(2, { element: 'fire' })),
  'arythea-dark-negotiation': byTime(inf(2), inf(3)),
  'arythea-dark-fire-magic': all(crystal('red'), choice(token('red'), { kind: 'specialToken', color: 'black' })),
  'arythea-motivation': motivation('red'),
  'tovak-double-time': byTime(move(2), move(1)),
  'tovak-night-sharpshooting': byTime(atk(1, { ranged: true }), atk(2, { ranged: true })),
  'tovak-cold-swordsmanship': choice(atk(2), atk(2, { element: 'ice' })),
  'tovak-shield-mastery': choice(blk(3), blk(2, 'fire'), blk(2, 'ice')),
  'tovak-resistance-break': { kind: 'enemy', armorPerResistance: true },
  'tovak-i-feel-no-pain': { kind: 'woundDraw' },
  'tovak-i-don-t-give-a-damn': { kind: 'sideways', value: 2, advancedValue: 3 },
  'tovak-who-needs-magic': { kind: 'sideways', value: 2, noDiceValue: 3 },
  'tovak-motivation': motivation('blue'),
  'goldyx-freezing-power': choice(atk(1, { siege: true }), atk(1, { siege: true, element: 'ice' })),
  'goldyx-potion-making': { kind: 'heal', amount: 2 },
  'goldyx-white-crystal-craft': craft('white'),
  'goldyx-green-crystal-craft': craft('green'),
  'goldyx-red-crystal-craft': craft('red'),
  'goldyx-glittering-fortune': { kind: 'influencePerCrystalColor' },
  'goldyx-motivation': motivation('green'),
  'norowas-forward-march': { kind: 'moveByUnits', max: 3 },
  'norowas-day-sharpshooting': byTime(atk(2, { ranged: true }), atk(1, { ranged: true })),
  'norowas-inspiration': choice({ kind: 'readyUnit', maxLevel: 4 }, { kind: 'healUnit' }),
  'norowas-bright-negotiation': byTime(inf(3), inf(2)),
  'norowas-leaves-in-the-wind': all(crystal('green'), token('white')),
  'norowas-whispers-in-the-treetops': all(crystal('white'), token('green')),
  'norowas-motivation': motivation('white'),
  // Expansion heroes. PARTIAL marks a skill with only its main clause.
  'wolfhawk-refreshing-bath': all({ kind: 'heal', amount: 1, optional: true }, crystal('blue')),
  'wolfhawk-refreshing-breeze': all({ kind: 'heal', amount: 1, optional: true }, crystal('white')),
  'wolfhawk-hawk-eyes': move(1), // PARTIAL: no cheaper exploring or far-sighted reveals
  'wolfhawk-on-her-own': choice(inf(1), all(inf(3), { kind: 'noRecruit' })),
  'wolfhawk-taunt': choice({ kind: 'enemy', attack: -1 }, { kind: 'enemy', attack: 2, armor: -2 }),
  'wolfhawk-motivation': all({ kind: 'draw', amount: 2 }, { kind: 'ifLeastFame', effect: { kind: 'fame', amount: 1 } }),
  'wolfhawk-wolf-s-howl': { kind: 'sideways', value: 4 }, // PARTIAL: no bonus for empty Command tokens, no penalty to rivals' Units
  'krang-spirit-guides': choice(move(1), blk(1)),
  'krang-battle-frenzy': atk(2), // PARTIAL: cannot be flipped for Attack 4
  'krang-shamanic-ritual': anyToken, // PARTIAL: comes back each Round instead of costing an action
  'krang-regenerate': { kind: 'payFor', options: {
    red: all({ kind: 'heal', amount: 1 }, { kind: 'draw', amount: 1 }),
    blue: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
    green: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
    white: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
  } },
  'krang-arcane-disguise': inf(2), // PARTIAL: cannot be flipped to ignore Reputation
  'krang-curse': choice({ kind: 'enemy', attack: -1 }, { kind: 'enemy', armor: -1 }),
  'braevalar-feral-allies': choice(atk(1), { kind: 'enemy', attack: -1 }), // PARTIAL: exploring is not cheaper
  'braevalar-thunderstorm': all(token('green', 'blue'), token('green', 'white')),
  'braevalar-lightning-storm': all(token('blue', 'green'), token('blue', 'red')),
  'braevalar-beguile': inf(3), // PARTIAL: always 3, wherever the hero stands
  'braevalar-forked-lightning': atk(1, { ranged: true, element: 'coldFire' }), // PARTIAL: one attack, not up to three
  'braevalar-secret-ways': move(1), // PARTIAL: mountains and lakes stay closed
  'braevalar-regenerate': { kind: 'payFor', options: {
    green: all({ kind: 'heal', amount: 1 }, { kind: 'draw', amount: 1 }),
    red: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
    blue: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
    white: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
  } },
};
