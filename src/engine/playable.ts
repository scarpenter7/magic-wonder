import type { BasicColor, CardDef, Effect, Terrain } from './types';
import type { Element } from './enemies';

/**
 * Playable versions of the cards, Unit abilities and Skills, encoded as effects the engine can run.
 * Every card in `library.ts` and every Skill in `skills.ts` has its entry here, whole. The shorter effects some of
 * them had before rules 3 are kept at the foot of the file, for games begun under rules 1 or 2.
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
/** Amulet of the Sun, at night: forests cost 3, gold mana works, and what is hidden is seen as by day. */
const SUNLIGHT: Effect = all({ kind: 'goldAnytime' }, { kind: 'daySight' }, { kind: 'byTime', day: all(), night: { kind: 'terrain', set: { forest: 3 } } });
/** Amulet of Darkness, by day: deserts cost 3 and black mana works as at night. */
const DARKNESS: Effect = all({ kind: 'blackAnytime' }, { kind: 'byTime', day: { kind: 'terrain', set: { desert: 3 } }, night: all() });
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
  A('Blood Ritual', 'red', all(wound, token('red'), anyToken), all(wound, { kind: 'tokens', count: 3, any: true })),
  A('Decompose', 'red', { kind: 'decompose', others: false }, { kind: 'decompose', others: true }),
  A('Ice Bolt', 'blue', crystal('blue'), atk(3, { ranged: true, element: 'ice' })),
  A('Ice Shield', 'blue', blk(3, 'ice'), all(blk(3, 'ice'), { kind: 'blockFlag', armor: -3, resisted: 'ice' })),
  A('Frost Bridge', 'blue', all(move(2), { kind: 'terrain', set: { swamp: 1 } }), all(move(4), { kind: 'terrain', set: { swamp: 1, lake: 1 } })),
  A('Pure Magic', 'blue',
    { kind: 'payFor', options: { green: move(4), white: inf(4), blue: blk(4), red: atk(4) } },
    { kind: 'payFor', options: { green: move(7), white: inf(7), blue: blk(7), red: atk(7) } }),
  A('Steady Tempo', 'blue',
    choice(move(2), all({ kind: 'tempo', card: 'steady-tempo', where: 'bottom' }, move(2))),
    choice(move(4), all({ kind: 'tempo', card: 'steady-tempo', where: 'top' }, move(4)))),
  A('Crystal Mastery', 'blue', { kind: 'crystalOwned' }, { kind: 'crystalsReturn' }),
  A('Swift Bolt', 'white', crystal('white'), atk(4, { ranged: true })),
  A('Agility', 'white', { kind: 'agility', amount: 2, ranged: false }, { kind: 'agility', amount: 4, ranged: true }),
  A('Song of Wind', 'white',
    all(move(2), { kind: 'terrain', reduce: { terrains: OPEN, by: 1, min: 0 } }),
    // (Whether to pay for the lakes is settled first, so that it is a choice of its own on screen.)
    all(choice(all(), { kind: 'lakes', color: 'blue', cost: 0 }), move(2), { kind: 'terrain', reduce: { terrains: OPEN, by: 2, min: 0 } })),
  A('Heroic Tale', 'white', all(inf(3), { kind: 'recruitBonus', fame: 0, reputation: 1 }), all(inf(6), { kind: 'recruitBonus', fame: 1, reputation: 1 })),
  A('Diplomacy', 'white', { kind: 'diplomacy', amount: 2, elements: ['physical'] }, { kind: 'diplomacy', amount: 4, elements: ['fire', 'ice'] }),
  A('Mana Storm', 'white', { kind: 'dieCrystal' }, { kind: 'manaStorm' }),
  A('Learning', 'white', all(inf(2), { kind: 'learning', cost: 6, to: 'discard' }), all(inf(4), { kind: 'learning', cost: 9, to: 'hand' })),
  A('Crushing Bolt', 'green', crystal('green'), atk(3, { siege: true })),
  A('Refreshing Walk', 'green', all(move(2), { kind: 'heal', amount: 1, optional: true }), all(move(4), { kind: 'heal', amount: 2, optional: true })),
  A('Path Finding', 'green',
    all(move(2), { kind: 'terrain', reduce: { terrains: ALL_LAND, by: 1, min: 2 } }),
    all(move(4), { kind: 'terrain', set: { plains: 2, hills: 2, forest: 2, wasteland: 2, desert: 2, swamp: 2 } })),
  A('Regeneration', 'green',
    all({ kind: 'heal', amount: 1, optional: true }, { kind: 'readyUnit', maxLevel: 2 }),
    all({ kind: 'heal', amount: 2, optional: true }, { kind: 'readyUnit', maxLevel: 3 })),
  A('In Need', 'green', { kind: 'influencePerWound', base: 3, per: 1 }, { kind: 'influencePerWound', base: 5, per: 2 }),
  A('Ambush', 'green', all(move(2), { kind: 'ambush', attack: 1, block: 2 }), all(move(4), { kind: 'ambush', attack: 2, block: 4 })),
  // Rules 2.
  A('Into the Heat', 'red', { kind: 'unitsBoost', amount: 2 }, { kind: 'unitsBoost', amount: 3 }),
  A('Maximal Effect', 'red', { kind: 'multiply', strong: false, times: 3 }, { kind: 'multiply', strong: true, times: 2 }),
  A('Magic Talent', 'blue', { kind: 'offerSpell' }, { kind: 'gainFromOffer', which: 'spells', cost: 'mana', to: 'discard' }),
  A('Training', 'green',
    { kind: 'gainFromOffer', which: 'advanced', cost: 'action', to: 'discard' },
    { kind: 'gainFromOffer', which: 'advanced', cost: 'action', to: 'hand' }),
];

export const SPELL_CARDS: CardDef[] = [
  S('Fireball', 'red', atk(5, { ranged: true, element: 'fire' }), all(wound, atk(8, { siege: true, element: 'fire' }))),
  S('Flame Wall', 'red',
    choice(atk(5, { element: 'fire' }), blk(7, 'fire')),
    choice({ kind: 'perEnemy', effect: atk(5, { element: 'fire' }), bonus: 2 }, { kind: 'perEnemy', effect: blk(7, 'fire'), bonus: 2 })),
  // (Its attack can also be had straight from the hand, without a block: Sam, 2026-12-31.)
  S('Burning Shield', 'red', choice(all(blk(4, 'fire'), { kind: 'blockFlag', fireAttack: 4 }), atk(4, { element: 'fire' })), all(blk(4, 'fire'), { kind: 'blockFlag', destroy: true, resisted: 'fire' })),
  S('Demolish', 'red',
    { kind: 'enemies', armor: -1, ignoreSiteFort: true, resisted: 'fire' },
    all({ kind: 'enemy', destroy: true, resisted: 'fire' }, { kind: 'enemies', armor: -1, resisted: 'fire' })),
  S('Snowstorm', 'blue', atk(5, { ranged: true, element: 'ice' }), all(wound, atk(8, { siege: true, element: 'ice' }))),
  S('Mana Bolt', 'blue',
    { kind: 'payFor', options: { blue: atk(8, { element: 'ice' }), red: atk(7, { element: 'coldFire' }), white: atk(6, { ranged: true, element: 'ice' }), green: atk(5, { siege: true, element: 'ice' }) } },
    { kind: 'payFor', options: { blue: atk(11, { element: 'ice' }), red: atk(10, { element: 'coldFire' }), white: atk(9, { ranged: true, element: 'ice' }), green: atk(8, { siege: true, element: 'ice' }) } }),
  S('Chill', 'blue', { kind: 'enemy', noAttack: true, loseResist: 'fire', resisted: 'ice' }, { kind: 'enemy', noAttack: true, armor: -4, resisted: 'ice' }),
  S('Expose', 'white',
    all({ kind: 'enemy', loseFort: true, loseRes: true }, atk(2, { ranged: true })),
    choice(all({ kind: 'enemies', loseFort: true }, atk(3, { ranged: true })), all({ kind: 'enemies', loseRes: true }, atk(3, { ranged: true })))),
  S('Whirlwind', 'white', { kind: 'enemy', noAttack: true }, { kind: 'enemy', destroy: true }),
  S('Tremor', 'green',
    choice({ kind: 'enemy', armor: -3 }, { kind: 'enemies', armor: -2 }),
    choice({ kind: 'enemy', armor: -3, fortifiedArmor: -6 }, { kind: 'enemies', armor: -2, fortifiedArmor: -4 })),
  S('Restoration', 'green', { kind: 'heal', amount: 3, forest: 5 }, all({ kind: 'heal', amount: 3, forest: 5, optional: true }, { kind: 'readyLevels', levels: 3, forest: 5 })),
  // Rules 2.
  S('Space Bending', 'blue', { kind: 'spaceBending' }, { kind: 'timeBending' }),
  S('Wings of Wind', 'white', { kind: 'flight', max: 5, cost: 'perSpace' }, { kind: 'wingsOfNight' }),
  S('Call to Arms', 'white', { kind: 'offerUnitAbility' }, { kind: 'freeRecruit' }),
  S('Underground Travel', 'green',
    { kind: 'flight', max: 3, cost: 'free', avoid: ['swamp', 'lake'] },
    { kind: 'flight', max: 3, cost: 'free', avoid: ['swamp', 'lake'], assault: true }),
  S('Meditation', 'green', { kind: 'meditation', choose: false }, { kind: 'meditation', choose: true }),
  // Rules 4: the four Spells that reach the other heroes (night names: Mana Radiance, Mana Curse, Mind Steal, Energy Steal).
  S('Mana Meltdown', 'red', { kind: 'meltdown' }, { kind: 'radiance' }),
  S('Mana Claim', 'blue', { kind: 'manaClaim', curse: false }, { kind: 'manaClaim', curse: true }),
  S('Mind Read', 'white', { kind: 'mindRead', steal: false }, { kind: 'mindRead', steal: true }),
  S('Energy Flow', 'green', { kind: 'energyFlow', maxLevel: 2, heal: false }, { kind: 'energyFlow', maxLevel: 3, heal: true }),
];

const ring = (name: string, color: BasicColor) => R(name, all(token(color), crystal(color), { kind: 'fame', amount: 1 }), { kind: 'endless', color });
const legacyRing = (name: string, color: BasicColor) => R(name, all(token(color), crystal(color), { kind: 'fame', amount: 1 }), none('endless mana'));

export const ARTIFACT_CARDS: CardDef[] = [
  ring('Ruby Ring', 'red'),
  ring('Sapphire Ring', 'blue'),
  ring('Diamond Ring', 'white'),
  ring('Emerald Ring', 'green'),
  R('Horn of Wrath', all(atk(6, { siege: true }), { kind: 'rollWound' }), { kind: 'horn', amount: 6, extra: 6 }),
  R('Golden Grail', { kind: 'heal', amount: 2, fame: true }, { kind: 'heal', amount: 6, draw: true }),
  R('Endless Bag of Gold', all(inf(4), { kind: 'fame', amount: 2 }), all(inf(9), { kind: 'fame', amount: 3 })),
  R('Endless Gem Pouch',
    { kind: 'rollCrystals', rolls: 2 },
    all(token('red'), token('blue'), token('green'), token('white'),
      { kind: 'byTime', day: { kind: 'specialToken', color: 'gold' }, night: { kind: 'specialToken', color: 'black' } })),
  R('Amulet of the Sun',
    all({ kind: 'specialToken', color: 'gold' }, SUNLIGHT),
    all({ kind: 'specialToken', color: 'gold' }, { kind: 'specialToken', color: 'gold' }, { kind: 'specialToken', color: 'gold' }, SUNLIGHT)),
  R('Amulet of Darkness', all(anyToken, DARKNESS), all({ kind: 'tokens', count: 3, any: true }, DARKNESS)),
  // Rules 2. A Banner's basic effect gives it to a Unit to carry; what it does there is in the engine.
  R('Banner of Glory', { kind: 'banner', card: 'banner-of-glory' }, { kind: 'gloryAll' }),
  R('Banner of Fear', { kind: 'banner', card: 'banner-of-fear' }, { kind: 'enemiesNoAttack', max: 3 }),
  R('Banner of Protection', { kind: 'banner', card: 'banner-of-protection' }, { kind: 'shedWounds' }),
  R('Banner of Courage', { kind: 'banner', card: 'banner-of-courage' }, { kind: 'readyAll' }),
  R('Sword of Justice', { kind: 'swordDiscard', amount: 3 }, { kind: 'swordStrong' }),
  R('Book of Wisdom',
    { kind: 'gainFromOffer', which: 'advanced', cost: 'action', to: 'hand' },
    { kind: 'gainFromOffer', which: 'spells', cost: 'action', to: 'hand', crystal: true }),
];

export const EXTRA_CARDS: CardDef[] = [...ADVANCED_CARDS, ...SPELL_CARDS, ...ARTIFACT_CARDS];

export interface UnitAbility {
  /** Mana that must be paid first. Costs are from recollection of the cards; the wiki lists effects only. */
  mana?: BasicColor;
  /** Black mana must be paid first (so: at night, or under an Amulet of Darkness). */
  black?: true;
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
  'amotep-freezers': [ab(either(5)), ab({ kind: 'enemy', noAttack: true, armor: -3, resisted: 'ice' }, 'blue')],
  'catapults': [ab(atk(3, { siege: true })), ab(atk(5, { siege: true, element: 'fire' }), 'red'), ab(atk(5, { siege: true, element: 'ice' }), 'blue')],
  'altem-mages': [
    ab({ kind: 'tokens', count: 2, any: true }),
    // Cold Fire Attack or Block 5; 7 for a blue or a red mana, 9 for both.
    ab(choice(either(5, 'coldFire'), { kind: 'payFor', options: { blue: either(7, 'coldFire'), red: either(7, 'coldFire') } }, { kind: 'payFor', options: { blue: { kind: 'payFor', options: { red: either(9, 'coldFire') } } } })),
    { black: true, effect: choice({ kind: 'attacksBecome', what: 'coldFire' }, { kind: 'attacksBecome', what: 'siege' }) },
  ],
  'altem-guardians': [ab(atk(5)), ab(swiftBlock(8)), ab({ kind: 'unitsResistAll' }, 'green')],
};

const byTime = (day: Effect, night: Effect): Effect => ({ kind: 'byTime', day, night });
const motivation = (color: BasicColor): Effect => all({ kind: 'draw', amount: 2 }, { kind: 'ifLeastFame', effect: token(color) });
const craft = (color: BasicColor): Effect => all(crystal('blue'), token(color));

/** What each Skill does, by skill id. */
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
  // Expansion heroes.
  'wolfhawk-refreshing-bath': all({ kind: 'heal', amount: 1, optional: true }, crystal('blue')),
  'wolfhawk-refreshing-breeze': all({ kind: 'heal', amount: 1, optional: true }, crystal('white')),
  'wolfhawk-hawk-eyes': move(1), // and, in the engine: cheaper exploring at night, garrisons seen from two spaces by day
  'wolfhawk-on-her-own': choice(inf(1), all(inf(3), { kind: 'noRecruit' })),
  'wolfhawk-taunt': choice({ kind: 'enemy', attack: -1 }, { kind: 'enemy', attack: 2, armor: -2 }),
  'wolfhawk-motivation': all({ kind: 'draw', amount: 2 }, { kind: 'ifLeastFame', effect: { kind: 'fame', amount: 1 } }),
  'wolfhawk-wolf-s-howl': all({ kind: 'sideways', value: 4, perEmptyCommand: true }, { kind: 'howl' }),
  'krang-spirit-guides': choice(move(1), blk(1)),
  'krang-battle-frenzy': choice(atk(2), all(atk(4), { kind: 'flipSelf', skill: 'krang-battle-frenzy' })),
  'krang-shamanic-ritual': anyToken, // turned back at the start of a Round, or as the turn's action (in the engine)
  'krang-regenerate': { kind: 'payFor', options: {
    red: all({ kind: 'heal', amount: 1 }, { kind: 'draw', amount: 1 }),
    blue: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
    green: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
    white: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', effect: { kind: 'draw', amount: 1 } }),
  } },
  'krang-arcane-disguise': choice(inf(2), { kind: 'ignoreReputation', skill: 'krang-arcane-disguise' }),
  'krang-curse': choice({ kind: 'enemy', attack: -1 }, { kind: 'enemy', armor: -1 }),
  'braevalar-feral-allies': choice(atk(1), { kind: 'enemy', attack: -1 }), // and, in the engine: exploring costs 1 less
  'braevalar-thunderstorm': all(token('green', 'blue'), token('green', 'white')),
  'braevalar-lightning-storm': all(token('blue', 'green'), token('blue', 'red')),
  'braevalar-beguile': { kind: 'beguile' },
  'braevalar-forked-lightning': { kind: 'forked', max: 3 },
  'braevalar-secret-ways': all(choice(all(), { kind: 'lakes', color: 'blue', cost: 2 }), move(1)), // and, in the engine: mountains for 5
  'braevalar-regenerate': { kind: 'payFor', options: {
    green: all({ kind: 'heal', amount: 1 }, { kind: 'draw', amount: 1 }),
    red: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', solo: true, effect: { kind: 'draw', amount: 1 } }),
    blue: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', solo: true, effect: { kind: 'draw', amount: 1 } }),
    white: all({ kind: 'heal', amount: 1 }, { kind: 'ifLeastFame', solo: true, effect: { kind: 'draw', amount: 1 } }),
  } },
  // Rules 2: the Skills that were missing, the interactive ones among them.
  'arythea-power-of-pain': { kind: 'woundSideways', value: 2 },
  'arythea-invocation': { kind: 'invocation' }, // the mana need not be spent at once
  'arythea-polarization': { kind: 'polarize' },
  'arythea-healing-ritual': { kind: 'healingRitual' },
  'tovak-mana-exploit': { kind: 'manaExploit' },
  'norowas-leadership': { kind: 'unitBoost', block: 3, attack: 2, ranged: 1 },
  'norowas-bonds-of-loyalty': { kind: 'passive' },
  'norowas-prayer-of-weather': { kind: 'weather' },
  'goldyx-flight': { kind: 'flight', max: 2, cost: 'skill' },
  'goldyx-universal-power': { kind: 'payFor', options: Object.fromEntries(
    (['red', 'blue', 'green', 'white'] as const).map((color) => [color, { kind: 'sideways', value: 3, color, colorValue: 4 } as Effect])) },
  'goldyx-source-freeze': { kind: 'sourceFreeze' },
  'braevalar-elemental-resistance': { kind: 'shrug', amounts: { physical: 1, fire: 2, ice: 2, coldFire: 1 } },
  'braevalar-shapeshift': { kind: 'shapeshift' },
  'braevalar-nature-s-vengeance': { kind: 'vengeance' },
  'krang-battle-hardened': { kind: 'shrug', amounts: { physical: 2, fire: 1, ice: 1, coldFire: 1 } },
  'krang-puppet-master': { kind: 'puppet' },
  'krang-master-of-chaos': { kind: 'chaos' },
  'krang-mana-suppression': { kind: 'manaSuppression' },
  'wolfhawk-deadly-aim': { kind: 'cardAttackBonus', ranged: 1, melee: 2 },
  'wolfhawk-know-your-prey': { kind: 'knowPrey' },
  'wolfhawk-dueling': { kind: 'duel' },
};

/**
 * What came with rules 2. A game set up under rules 1 (and any game still being replayed from its record) leaves
 * these out of its decks, so that it runs exactly as it did.
 */
/** What came with rules 4: the Spells that reach the other heroes. They are dealt only when two or more heroes play. */
export const NEW_IN_RULES_4: ReadonlySet<string> = new Set(['mana-meltdown', 'mana-claim', 'mind-read', 'energy-flow']);

export const NEW_IN_RULES_2: ReadonlySet<string> = new Set([
  'into-the-heat', 'maximal-effect', 'magic-talent', 'training',
  'space-bending', 'wings-of-wind', 'call-to-arms', 'underground-travel', 'meditation',
  'banner-of-glory', 'banner-of-fear', 'banner-of-protection', 'banner-of-courage', 'sword-of-justice', 'book-of-wisdom',
  'arythea-power-of-pain', 'arythea-invocation', 'arythea-polarization', 'arythea-healing-ritual', 'tovak-mana-exploit',
  'norowas-leadership', 'norowas-bonds-of-loyalty', 'norowas-prayer-of-weather',
  'goldyx-flight', 'goldyx-universal-power', 'goldyx-source-freeze',
  'braevalar-elemental-resistance', 'braevalar-shapeshift', 'braevalar-nature-s-vengeance',
  'krang-battle-hardened', 'krang-puppet-master', 'krang-master-of-chaos', 'krang-mana-suppression',
  'wolfhawk-deadly-aim', 'wolfhawk-know-your-prey', 'wolfhawk-dueling',
]);

// ---------------------------------------------------------------- before rules 3

/**
 * The cards, Skills and Unit that had only their main effect before rules 3, as they were. A game set up under
 * rules 1 or 2 goes on playing them this way, so that it runs (and replays from its record) exactly as it did.
 */
export const LEGACY_CARDS: Record<string, CardDef> = Object.fromEntries([
  A('Blood Ritual', 'red', all(wound, token('red'), anyToken), all(wound, { kind: 'tokens', count: 3 })),
  A('Steady Tempo', 'blue', move(2), move(4)),
  A('Crystal Mastery', 'blue', { kind: 'crystalOwned' }, none('spent crystals return')),
  A('Agility', 'white', move(2), move(4)),
  A('Song of Wind', 'white',
    all(move(2), { kind: 'terrain', reduce: { terrains: OPEN, by: 1, min: 0 } }),
    all(move(2), { kind: 'terrain', reduce: { terrains: OPEN, by: 2, min: 0 } })),
  A('Diplomacy', 'white', inf(2), inf(4)),
  A('Mana Storm', 'white', { kind: 'dieCrystal' }, none('re-roll the Source and use three extra dice')),
  A('Learning', 'white', inf(2), inf(4)),
  A('Ambush', 'green', move(2), move(4)),
  S('Chill', 'blue', { kind: 'enemy', noAttack: true }, { kind: 'enemy', noAttack: true, armor: -4 }),
  S('Restoration', 'green', { kind: 'heal', amount: 3, forest: 5 }, { kind: 'heal', amount: 3, forest: 5 }),
  R('Horn of Wrath', all(atk(6, { siege: true }), { kind: 'rollWound' }), none('boosted siege attack')),
  R('Golden Grail', { kind: 'heal', amount: 2 }, { kind: 'heal', amount: 6 }),
  R('Amulet of the Sun',
    all({ kind: 'specialToken', color: 'gold' }, { kind: 'goldAnytime' }),
    all({ kind: 'specialToken', color: 'gold' }, { kind: 'specialToken', color: 'gold' }, { kind: 'specialToken', color: 'gold' }, { kind: 'goldAnytime' })),
  R('Amulet of Darkness', anyToken, { kind: 'tokens', count: 3 }),
  legacyRing('Ruby Ring', 'red'), legacyRing('Sapphire Ring', 'blue'), legacyRing('Diamond Ring', 'white'), legacyRing('Emerald Ring', 'green'),
].map((c) => [c.id, c]));

export const LEGACY_SKILL_EFFECTS: Record<string, Effect> = {
  'wolfhawk-wolf-s-howl': { kind: 'sideways', value: 4 },
  'krang-battle-frenzy': atk(2),
  'krang-arcane-disguise': inf(2),
  'braevalar-beguile': inf(3),
  'braevalar-forked-lightning': atk(1, { ranged: true, element: 'coldFire' }),
  'braevalar-secret-ways': move(1),
};

export const LEGACY_UNIT_ABILITIES: Record<string, UnitAbility[]> = {
  'altem-mages': [ab({ kind: 'tokens', count: 2 }), ab(either(5, 'coldFire'))],
};
