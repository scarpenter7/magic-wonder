import type { BasicColor } from './types';

/**
 * Card reference data for the base game: Units, Advanced Actions, Spells and Artifacts.
 * Effects are summarised in our own words from the fan wiki's card pages (read 2026-11-29).
 * Reference text only: what each card does in play is in `playable.ts`.
 *
 * Not on the wiki, so filled in from recollection and to be checked against the cards:
 * - the colour of each Advanced Action and Spell;
 * - which Unit abilities cost mana (the wiki lists only the effects).
 */

export type RecruitSite = 'village' | 'monastery' | 'keep' | 'mageTower' | 'city';

export interface UnitDef {
  id: string;
  name: string;
  elite: boolean;
  level: 1 | 2 | 3 | 4;
  cost: number;
  armor: number;
  resistances: ('physical' | 'fire' | 'ice')[];
  recruitAt: RecruitSite[];
  copies: number;
  abilities: string[];
}

const U = (
  name: string, elite: boolean, level: UnitDef['level'], cost: number, armor: number, copies: number,
  recruitAt: RecruitSite[], abilities: string[], resistances: UnitDef['resistances'] = [],
): UnitDef => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, elite, level, cost, armor, resistances, recruitAt, copies, abilities,
});

/**
 * `abilities` says what is paid and what comes of it, each with its verb (Sam, 2026-12-31: "White crystal" on the
 * Illusionists "resembles the cost of their other ability"): what is given up, an arrow, what it brings; no arrow where
 * nothing is. The costs are those of `UNIT_ABILITIES` (playable.ts); a test holds the two together.
 */
export const UNITS: UnitDef[] = [
  U('Peasants', false, 1, 4, 3, 3, ['village'], ['Get Attack or Block 2', 'Get Influence 2', 'Get Move 2']),
  U('Herbalists', false, 1, 3, 2, 2, ['village', 'monastery'], ['Pay green mana → heal 2', 'Ready a level I or II Unit', 'Get a green mana token']),
  U('Foresters', false, 1, 5, 4, 2, ['village'], ['Get Move 2, and pay 1 less Move for forests, hills and swamps this turn (minimum 0)', 'Get Block 3']),
  U('Utem Crossbowmen', false, 2, 6, 4, 2, ['village', 'keep'], ['Get Attack or Block 3', 'Get Ranged Attack 2']),
  U('Utem Guardsmen', false, 2, 5, 5, 2, ['village', 'keep'], ['Get Attack 2', 'Get Block 4; an enemy blocked this way loses Swift']),
  U('Utem Swordsmen', false, 2, 6, 4, 2, ['keep'], ['Get Attack or Block 3', 'This Unit takes a Wound → get Attack or Block 6']),
  U('Guardian Golems', false, 2, 7, 3, 2, ['keep', 'mageTower'], ['Get Attack or Block 2', 'Pay red mana → get Fire Block 4', 'Pay blue mana → get Ice Block 4'], ['physical']),
  U('Illusionists', false, 2, 7, 2, 2, ['monastery', 'mageTower'], ['Get Influence 4', 'Pay white mana → stop one unfortified enemy from attacking this combat', 'Get a white crystal'], ['physical']),
  U('Red Cape Monks', false, 2, 7, 4, 1, ['monastery'], ['Get Attack or Block 3', 'Pay red mana → get Fire Attack or Fire Block 4']),
  U('Northern Monks', false, 2, 7, 4, 1, ['monastery'], ['Get Attack or Block 3', 'Pay blue mana → get Ice Attack or Ice Block 4']),
  U('Savage Monks', false, 2, 7, 4, 1, ['monastery'], ['Get Attack or Block 3', 'Pay green mana → get Siege Attack 4']),
  U('Fire Golems', true, 3, 8, 4, 2, ['mageTower', 'keep'], ['Get Attack or Block 3', 'Pay red mana → get Ranged Fire Attack 4'], ['physical', 'fire']),
  U('Ice Golems', true, 3, 8, 4, 2, ['mageTower', 'keep'], ['Get Attack or Block 3', 'Pay blue mana → get Ice Attack 6'], ['physical', 'ice']),
  U('Fire Mages', true, 3, 9, 4, 2, ['mageTower', 'monastery'], ['Get Ranged Fire Attack 3', 'Pay red mana → get Fire Attack or Fire Block 6', 'Get a red mana token and a red crystal'], ['fire']),
  U('Ice Mages', true, 3, 9, 4, 2, ['mageTower', 'monastery'], ['Get Ice Attack or Ice Block 4', 'Pay blue mana → get Siege Ice Attack 4', 'Get a blue mana token and a blue crystal'], ['ice']),
  U('Amotep Gunners', true, 3, 8, 6, 2, ['keep', 'city'], ['Get Attack or Block 5', 'Pay red mana → get Ranged Fire Attack 6']),
  U('Amotep Freezers', true, 3, 8, 6, 2, ['keep', 'city'], ['Get Attack or Block 5', 'Pay blue mana → stop one enemy from attacking this combat and give it Armor -3 (minimum 1)']),
  U('Catapults', true, 3, 9, 4, 3, ['keep', 'city'], ['Get Siege Attack 3', 'Pay red mana → get Siege Fire Attack 5', 'Pay blue mana → get Siege Ice Attack 5']),
  U('Altem Mages', true, 4, 12, 5, 2, ['city'], ['Get 2 mana tokens of any colours', 'Get Cold Fire Attack or Block 5. Pay blue or red mana → get 7 instead; pay both → get 9', 'Pay black mana → all your attacks this combat become Cold Fire, or all become Siege as well'], ['fire', 'ice']),
  U('Altem Guardians', true, 4, 11, 7, 3, ['city'], ['Get Attack 5', 'Get Block 8; an enemy blocked this way loses Swift', 'Pay green mana → all your Units get every resistance this turn']),
];

export interface ActionCardDef {
  id: string;
  name: string;
  color: BasicColor;
  basic: string;
  strong: string;
}

const A = (name: string, color: BasicColor, basic: string, strong: string): ActionCardDef => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, color, basic, strong,
});

export const ADVANCED_ACTIONS: ActionCardDef[] = [
  A('Fire Bolt', 'red', 'Gain a red crystal.', 'Ranged Fire Attack 3.'),
  A('Blood Rage', 'red', 'Attack 2, or take a Wound for Attack 5.', 'Attack 4, or take a Wound for Attack 9.'),
  A('Intimidate', 'red', 'Influence 4 or Attack 3. Reputation -1.', 'Influence 8 or Attack 7. Reputation -2.'),
  A('Blood Ritual', 'red', 'Take a Wound. Gain a red mana token and a mana token of any colour.', 'Take a Wound. Gain three mana tokens of any colours.'),
  A('Into the Heat', 'red', 'At the start of combat: your Units get +2 Attack and Block this combat, and cannot be assigned damage this turn.', 'The same with +3.'),
  A('Decompose', 'red', 'Throw away an Action card from hand; gain two crystals of its colour.', 'Throw away an Action card from hand; gain one crystal of each other basic colour.'),
  A('Maximal Effect', 'red', 'Play with another Action card: use its basic effect three times, then throw that card away.', 'Play with another Action card: use its strong effect twice for free, then throw that card away.'),
  A('Ice Bolt', 'blue', 'Gain a blue crystal.', 'Ranged Ice Attack 3.'),
  A('Ice Shield', 'blue', 'Ice Block 3.', 'Ice Block 3; the enemy you block with it gets Armor -3 (minimum 1), even if the Block is too low to stop its attack.'),
  A('Frost Bridge', 'blue', 'Move 2. Swamps cost 1 this turn.', 'Move 4. Lakes can be crossed, and lakes and swamps cost 1 this turn.'),
  A('Pure Magic', 'blue', 'Pay a mana: green Move 4, white Influence 4, blue Block 4, red Attack 4.', 'The same with 7.'),
  A('Steady Tempo', 'blue', 'Move 2. At end of turn it may go to the bottom of a non-empty deck instead of the discard pile.', 'Move 4. At end of turn it may go on top of the deck.'),
  A('Crystal Mastery', 'blue', 'Gain a crystal of a colour you already own.', 'Crystals spent this turn return to the Inventory at end of turn.'),
  A('Magic Talent', 'blue', 'Discard a card: play one Spell of its colour in the offer this turn as if in hand; it stays in the offer. (If it is Time Bending, Magic Talent is set aside for the Round.)', 'Pay a mana: gain a Spell of that colour from the offer to the discard pile.'),
  A('Swift Bolt', 'white', 'Gain a white crystal.', 'Ranged Attack 4.'),
  A('Agility', 'white', 'Move 2. In combat this turn, leftover Move can be spent as Attack, one for one.', 'Move 4. As basic, and 2 Move can also buy 1 Ranged Attack.'),
  A('Song of Wind', 'white', 'Move 2. Plains, deserts and wastelands cost 1 less (minimum 0).', 'Move 2. Those terrains cost 2 less; pay blue mana to cross lakes for 0.'),
  A('Heroic Tale', 'white', 'Influence 3. Reputation +1 per Unit recruited this turn.', 'Influence 6. Fame +1 and Reputation +1 per Unit recruited this turn.'),
  A('Diplomacy', 'white', 'Influence 2. Influence may be used as Block this turn.', 'Influence 4. Influence may be used as Ice or Fire Block (choose one) this turn.'),
  A('Mana Storm', 'white', 'Take a basic-colour Source die: gain a crystal of its colour, re-roll it and return it.', 'Re-roll the whole Source. Use three extra dice this turn; gold and black count as any basic colour.'),
  A('Learning', 'white', 'Influence 2. Once this turn, pay 6 Influence for an Advanced Action from the offer to the discard pile.', 'Influence 4. Once this turn, pay 9 Influence for an Advanced Action from the offer to hand.'),
  A('Crushing Bolt', 'green', 'Gain a green crystal.', 'Siege Attack 3.'),
  A('Refreshing Walk', 'green', 'Move 2 and Heal 1.', 'Move 4 and Heal 2.'),
  A('Path Finding', 'green', 'Move 2. All terrain costs 1 less (minimum 2).', 'Move 4. All terrain costs 2.'),
  A('Regeneration', 'green', 'Heal 1. Ready a level I or II Unit.', 'Heal 2. Ready a level I, II or III Unit.'),
  A('In Need', 'green', 'Influence 3, +1 per Wound in hand or on your Units.', 'Influence 5, +2 per Wound in hand or on your Units.'),
  A('Ambush', 'green', 'Move 2. +1 to your first Attack card of any kind or +2 to your first Block card of any kind this turn, whichever you play first. The bonus is of that card\'s own kind (Ranged, Siege, Fire, Ice or Cold Fire). A card played sideways as Attack or Block counts; Units and Skills do not.', 'Move 4. +2 or +4 likewise.'),
  A('Training', 'green', 'Throw away an Action card from hand; take an Advanced Action of its colour from the offer to the discard pile.', 'The same, to hand.'),
];

export interface SpellDef {
  id: string;
  /** Day name, then the night (strong) name. */
  name: string;
  nightName: string;
  color: BasicColor;
  basic: string;
  strong: string;
}

const Sp = (name: string, nightName: string, color: BasicColor, basic: string, strong: string): SpellDef => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, nightName, color, basic, strong,
});

export const SPELLS: SpellDef[] = [
  Sp('Fireball', 'Firestorm', 'red', 'Ranged Fire Attack 5.', 'Take a Wound. Siege Fire Attack 8.'),
  Sp('Flame Wall', 'Flame Wave', 'red', 'Fire Attack 5 or Fire Block 7.', 'The same, +2 for each enemy faced.'),
  Sp('Burning Shield', 'Exploding Shield', 'red', 'Fire Block 4; if the block succeeds, also Fire Attack 4 in the Attack phase.', 'Fire Block 4; if the block succeeds, the blocked enemy is destroyed.'),
  Sp('Demolish', 'Disintegrate', 'red', 'Ignore site fortifications this turn. Enemies get Armor -1 (minimum 1).', 'Attack phase only: destroy one enemy. The others get Armor -1 (minimum 1).'),
  Sp('Snowstorm', 'Blizzard', 'blue', 'Ranged Ice Attack 5.', 'Take a Wound. Siege Ice Attack 8.'),
  Sp('Mana Bolt', 'Mana Thunderbolt', 'blue', 'Pay a mana: blue Ice Attack 8, red Cold Fire Attack 7, white Ranged Ice Attack 6, green Siege Ice Attack 5.', 'The same at 11, 10, 9 and 8.'),
  Sp('Chill', 'Lethal Chill', 'blue', 'One enemy does not attack this combat and loses Fire Resistance this turn.', 'One enemy does not attack this combat and gets Armor -4 (minimum 1) this turn.'),
  Sp('Space Bending', 'Time Bending', 'blue', 'This turn, move and explore two spaces away as if adjacent, leaping what lies between; no provoking rampaging enemies.', 'At end of turn set this aside for the Round, take back the other cards played, skip drawing and take another turn at once.'),
  Sp('Expose', 'Mass Expose', 'white', 'One enemy loses all fortifications and resistances this combat. Ranged Attack 2.', 'All enemies lose fortifications, or all lose resistances, this combat. Ranged Attack 3.'),
  Sp('Whirlwind', 'Tornado', 'white', 'One enemy does not attack this combat.', 'Attack phase only: destroy one enemy.'),
  Sp('Wings of Wind', 'Wings of Night', 'white', 'Spend 1 to 5 Move to travel that many revealed spaces, ending on a safe space; no provoking.', 'One enemy does not attack this combat. More enemies can be added for Move points: 1 for the second, 2 for the third, and so on.'),
  Sp('Call to Arms', 'Call to Glory', 'white', 'Use one ability of a Unit in the offer this turn; it cannot take damage.', 'Recruit one Unit from the offer for free.'),
  Sp('Tremor', 'Earthquake', 'green', 'One enemy gets Armor -3, or all get Armor -2 (minimum 1).', 'One enemy gets Armor -3 (-6 if fortified), or all get -2 (-4 if fortified).'),
  Sp('Underground Travel', 'Underground Attack', 'green', 'Move up to 3 revealed spaces, not through swamps or lakes, ending on a safe space; no provoking.', 'The same, but ending on a fortified site or another player as an assault that ignores fortifications; withdraw to the starting space.'),
  Sp('Restoration', 'Rebirth', 'green', 'Heal 3, or 5 in a forest.', 'The same, and ready up to 3 levels of Units, or 5 in a forest.'),
  Sp('Meditation', 'Trance', 'green', 'Put two random cards from the discard pile on top or bottom of the deck. Draw two over the hand limit at end of turn.', 'The same, choosing the cards.'),
  // The four that reach the other heroes. They are dealt only when two or more heroes play.
  Sp('Mana Meltdown', 'Mana Radiance', 'red', 'Each other hero loses a crystal at random; one with no crystal takes a Wound instead. You may gain one of the crystals lost.', 'Name a basic colour: every hero, you too, takes a Wound for each crystal of it they hold. Gain two crystals of that colour.'),
  Sp('Mana Claim', 'Mana Curse', 'blue', 'Take a die of a basic colour from the Source and keep it until the Round ends: three mana tokens of its colour this turn, or one at the start of each of your later turns this Round.', 'The same, and until the Round ends each other hero takes a Wound, once a turn, for using mana of that colour.'),
  Sp('Mind Read', 'Mind Steal', 'white', 'Name a colour and gain a crystal of it. Each other hero discards a Spell or Action card of that colour from hand, or shows a hand that has none.', 'The same, and you may take one Action card (not a Spell) discarded this way into your hand, for good.'),
  Sp('Energy Flow', 'Energy Steal', 'green', 'Ready one of your Units. If you do, you may spend one Unit of level I or II of each other hero.', 'Ready one of your Units and heal it. If you do, you may spend one Unit of level III or less of each other hero.'),
];

export interface ArtifactDef {
  id: string;
  name: string;
  banner: boolean;
  /** For banners: the effect while assigned to a Unit. */
  basic: string;
  /** The stronger effect; using it throws the Artifact away. */
  strong: string;
}

const Ar = (name: string, basic: string, strong: string, banner = false): ArtifactDef => ({
  id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, banner, basic, strong,
});

export const ARTIFACTS: ArtifactDef[] = [
  Ar('Banner of Glory', 'The Unit gets Armor +1 and +1 to its attacks and blocks; Fame +1 whenever it attacks or blocks.', 'All your Units get those bonuses this turn; Fame +1 for each that attacks or blocks.', true),
  Ar('Banner of Fear', 'In the Block phase, spend the Unit to cancel one enemy attack; Fame +1.', 'Up to three enemies do not attack this combat.', true),
  Ar('Banner of Protection', 'The Unit gets Armor +1 and Fire and Ice Resistance.', 'At end of turn, throw away every Wound received this turn.', true),
  Ar('Banner of Courage', 'Once a Round, outside combat, flip it to ready the Unit.', 'Outside combat: ready all your Units.', true),
  Ar('Ruby Ring', 'Gain a red mana token and a red crystal. Fame +1.', 'Endless red and black mana this turn. Fame +1 per red Spell cast.'),
  Ar('Sapphire Ring', 'Gain a blue mana token and a blue crystal. Fame +1.', 'Endless blue and black mana this turn. Fame +1 per blue Spell cast.'),
  Ar('Diamond Ring', 'Gain a white mana token and a white crystal. Fame +1.', 'Endless white and black mana this turn. Fame +1 per white Spell cast.'),
  Ar('Emerald Ring', 'Gain a green mana token and a green crystal. Fame +1.', 'Endless green and black mana this turn. Fame +1 per green Spell cast.'),
  Ar('Sword of Justice', 'Cards you play sideways in the Attack phase give Attack 3 each. Fame +1 per enemy defeated this turn.', 'Physical attacks count double in the Attack phase and enemies lose Physical Resistance. Fame +1 per enemy defeated this turn.'),
  Ar('Horn of Wrath', 'Siege Attack 6. Roll a mana die: black or red means a Wound.', 'Siege Attack 6, plus up to 6 more; roll a die per extra point and take a Wound for each black or red.'),
  Ar('Golden Grail', 'Heal 2. Fame +1 per point of this Healing spent.', 'Heal 6. Draw a card for each Wound healed from hand this turn.'),
  Ar('Endless Bag of Gold', 'Influence 4. Fame +2.', 'Influence 9. Fame +3.'),
  Ar('Endless Gem Pouch', 'Roll a mana die twice: a crystal per colour rolled (gold is a free choice, black is Fame +1).', 'Gain a mana token of each basic colour, plus gold by day or black at night.'),
  Ar('Book of Wisdom', 'Throw away an Action card from hand; gain an Advanced Action of its colour from the offer to hand.', 'Throw away an Action card from hand; gain a Spell of its colour from the offer to hand, and a crystal of that colour.'),
  Ar('Amulet of the Sun', 'Gain a gold mana token. At night: forests cost 3, gold mana works, and garrisons and ruins are revealed as by day.', 'The same with three gold tokens.'),
  Ar('Amulet of Darkness', 'Gain a mana token of any colour. By day: deserts cost 3 and black mana works as at night.', 'The same with three tokens.'),
];
