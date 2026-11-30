/**
 * Hero skills, transcribed from the skill description cards and reworded. Data only for now:
 * nothing here is wired into the rules yet.
 */
export interface SkillDef {
  id: string;
  hero: string;
  name: string;
  /** How often it can be used. Interactive skills also affect other players. */
  frequency: 'turn' | 'round' | 'passive';
  interactive?: boolean;
  effect: string;
}

const S = (hero: string, name: string, frequency: SkillDef['frequency'], effect: string, interactive = false): SkillDef => ({
  id: `${hero.toLowerCase()}-${name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/-$/, '')}`,
  hero, name, frequency, effect, ...(interactive ? { interactive } : {}),
});

const motivation = (hero: string, color: string) =>
  S(hero, 'Motivation', 'round',
    `Usable on any player's turn: draw 2 cards; with the lowest Fame (not tied) also gain a ${color} mana token. No other Motivation skill until the end of your next turn.`);

export const SKILLS: SkillDef[] = [
  S('Arythea', 'Dark Paths', 'turn', 'Move 1 by day or Move 2 at night.'),
  S('Arythea', 'Burning Power', 'turn', 'Siege Attack 1 or Fire Siege Attack 1.'),
  S('Arythea', 'Hot Swordsmanship', 'turn', 'Attack 2 or Fire Attack 2.'),
  S('Arythea', 'Dark Negotiation', 'turn', 'Influence 2 by day or Influence 3 at night.'),
  S('Arythea', 'Dark Fire Magic', 'round', 'Gain a red crystal, and a red or black mana token.'),
  S('Arythea', 'Power of Pain', 'turn', 'Play one Wound sideways as if it were a normal card, for +2 instead of +1. It goes to the discard pile at end of turn.'),
  S('Arythea', 'Invocation', 'turn', 'Discard a Wound for a red or black mana token, or a non-Wound card for a white or green one. The token must be spent at once.'),
  S('Arythea', 'Polarization', 'turn', 'Use one mana as its opposite colour (red/blue, green/white, gold/black). By day black can be any colour but cannot power a Spell\'s strong effect; at night gold can be black only for that purpose.'),
  motivation('Arythea', 'red'),
  S('Arythea', 'Healing Ritual', 'round', 'Outside combat: remove up to two Wounds from hand. One of them goes to the nearest hero\'s hand instead of the Wound pile.', true),

  S('Tovak', 'Double Time', 'turn', 'Move 2 by day or Move 1 at night.'),
  S('Tovak', 'Night Sharpshooting', 'turn', 'Ranged Attack 1 by day or Ranged Attack 2 at night.'),
  S('Tovak', 'Cold Swordsmanship', 'turn', 'Attack 2 or Ice Attack 2.'),
  S('Tovak', 'Shield Mastery', 'turn', 'Block 3, Fire Block 2 or Ice Block 2.'),
  S('Tovak', 'Resistance Break', 'turn', 'One enemy gets Armor -1 for each resistance it has, to a minimum of 1.'),
  S('Tovak', 'I Feel No Pain', 'turn', 'Outside combat: discard a Wound from hand and draw a card.'),
  S('Tovak', "I Don't Give a Damn", 'turn', 'One card played sideways gives +2 instead of +1, or +3 if it is an Advanced Action, Spell or Artifact.'),
  S('Tovak', 'Who Needs Magic?', 'turn', 'One card played sideways gives +2 instead of +1, or +3 if no Source die is used this turn.'),
  motivation('Tovak', 'blue'),
  S('Tovak', 'Mana Exploit', 'round', 'Gain a mana token of any colour but gold. Until your next turn, other players take a Wound when they use mana of a different colour, at most one Wound per colour each.', true),

  S('Norowas', 'Forward March', 'turn', 'Move 1 for each ready, unwounded Unit you control, up to Move 3.'),
  S('Norowas', 'Day Sharpshooting', 'turn', 'Ranged Attack 2 by day or Ranged Attack 1 at night.'),
  S('Norowas', 'Inspiration', 'round', 'Outside combat: ready or heal one Unit.'),
  S('Norowas', 'Bright Negotiation', 'turn', 'Influence 3 by day or Influence 2 at night.'),
  S('Norowas', 'Leaves in the Wind', 'round', 'Gain a green crystal and a white mana token.'),
  S('Norowas', 'Whispers in the Treetops', 'round', 'Gain a white crystal and a green mana token.'),
  S('Norowas', 'Leadership', 'turn', 'When activating a Unit, add +3 to its Block, +2 to its Attack or +1 to its Ranged (not Siege) Attack, whatever its element.'),
  S('Norowas', 'Bonds of Loyalty', 'passive', 'When gained, two Regular Units join the offer. Acts as an extra Command token: a Unit recruited under it costs 5 less Influence, can be used where Units normally cannot, and cannot be disbanded.'),
  motivation('Norowas', 'white'),
  S('Norowas', 'Prayer of Weather', 'round', 'Until your next turn, all terrain costs you 2 less Move (minimum 1) and every other player 1 more (maximum 5).', true),

  S('Goldyx', 'Freezing Power', 'turn', 'Siege Attack 1 or Ice Siege Attack 1.'),
  S('Goldyx', 'Potion Making', 'round', 'Outside combat: Heal 2.'),
  S('Goldyx', 'White Crystal Craft', 'round', 'Gain a blue crystal and a white mana token.'),
  S('Goldyx', 'Green Crystal Craft', 'round', 'Gain a blue crystal and a green mana token.'),
  S('Goldyx', 'Red Crystal Craft', 'round', 'Gain a blue crystal and a red mana token.'),
  S('Goldyx', 'Glittering Fortune', 'turn', 'During interaction: Influence 1 for each different colour of crystal in the Inventory. Usable only for that interaction.'),
  // Braevalar is an expansion hero, recorded for later.
  S('Braevalar', 'Elemental Resistance', 'turn', 'Ignore the next 2 damage assigned to the hero from one Fire or Ice attack, or 1 damage from any other attack.'),
  S('Braevalar', 'Feral Allies', 'turn', 'Attack 1, or reduce one enemy attack by 1. Exploring always costs 1 Move less.'),
  S('Braevalar', 'Thunderstorm', 'round', 'Gain a green or blue mana token and a green or white mana token.'),
  S('Braevalar', 'Lightning Storm', 'round', 'Gain a blue or green mana token and a blue or red mana token.'),
  S('Braevalar', 'Beguile', 'turn', 'Influence 3; Influence 2 at a fortified site; Influence 4 at a magical glade.'),
  S('Braevalar', 'Forked Lightning', 'turn', 'Ranged Cold Fire Attack 1 against each of up to 3 different enemies.'),
  S('Braevalar', 'Shapeshift', 'turn', 'One Basic Action card giving a fixed amount of Move, Attack or Block gives the same amount of one of the other two instead, keeping any element.'),
  S('Braevalar', 'Secret Ways', 'turn', 'Move 1. Mountains can be entered for 5 Move and count as safe. By paying a blue mana, lakes can be entered for 2 Move this turn and count as safe at its end.'),
  S('Braevalar', 'Regenerate', 'turn', 'Pay one mana of any colour to throw away a Wound from hand. Also draw a card if the mana was green, you have the lowest Fame (not tied), or you are playing solo.'),
  S('Braevalar', "Nature's Vengeance", 'round', 'Reduce one enemy attack by 1 and give that enemy Cumbersome this turn. Until your next turn, every other enemy\'s attack is 1 higher in the Block phase.', true),

  // Krang is an expansion hero, recorded for later.
  S('Krang', 'Spirit Guides', 'turn', 'Move 1, and optionally +1 to a Block of any type in the Block phase.'),
  S('Krang', 'Battle Hardened', 'turn', 'Ignore the next 2 damage assigned to the hero from one physical attack, or 1 damage from a non-physical one.'),
  S('Krang', 'Battle Frenzy', 'turn', 'Attack 2. May be flipped for Attack 4 instead this turn; it flips back after a turn spent resting.'),
  S('Krang', 'Shamanic Ritual', 'passive', 'Flip to gain a mana token of any colour. Flipping it back takes the turn\'s action.'),
  S('Krang', 'Regenerate', 'turn', 'Pay one mana of any colour to throw away a Wound from hand. Also draw a card if the mana was red or you have the lowest Fame (not tied).'),
  S('Krang', 'Arcane Disguise', 'turn', 'Influence 2. Or flip it to ignore your Reputation position this turn; flip it back on any turn by paying a green mana.'),
  S('Krang', 'Puppet Master', 'turn', 'Keep one enemy token defeated this turn, or discard a kept token for Attack equal to half its attack (same element) or Block equal to half its Armor, rounded up. Fire or Ice Resistance on the token makes the Block the opposite element.'),
  S('Krang', 'Master of Chaos', 'turn', 'A marker starts on a rolled mana colour. Move it one colour clockwise to gain: blue Block 3, green Move 1, black Cold Fire Ranged Attack 1, white Influence 2, red Attack 2, gold your choice. If unused on your turn, it may be advanced once before your next turn.'),
  S('Krang', 'Curse', 'turn', 'Reduce one enemy attack by 1, or one enemy\'s Armor by 1 (minimum 1). Not on a fortified enemy in the Ranged and Siege phase.'),
  S('Krang', 'Mana Suppression', 'round', 'Until your next turn, each player\'s first use of basic mana on their turn costs one extra mana of that colour, placed on this skill. On your next turn gain a crystal matching one of those tokens, or any colour if there are none.', true),

  // Wolfhawk is an expansion hero, recorded for later.
  S('Wolfhawk', 'Refreshing Bath', 'round', 'Outside combat: Heal 1 and gain a blue crystal.'),
  S('Wolfhawk', 'Refreshing Breeze', 'round', 'Outside combat: Heal 1 and gain a white crystal.'),
  S('Wolfhawk', 'Hawk Eyes', 'turn', 'Move 1. Also, at night exploring costs 1 Move less, and by day garrisons of fortified sites can be revealed from 2 spaces away.'),
  S('Wolfhawk', 'On Her Own', 'turn', 'Influence 1, or Influence 3 if no Unit is recruited for Influence this turn.'),
  S('Wolfhawk', 'Deadly Aim', 'turn', 'Add +1 to a card giving any Attack in the Ranged and Siege phase, or +2 to one giving any Attack (sideways included) in the Attack phase.'),
  S('Wolfhawk', 'Know Your Prey', 'round', 'In combat: ignore one offensive or defensive ability of an enemy, or strip one element from an enemy attack (Fire or Ice becomes physical; Cold Fire becomes Fire or Ice). Not against arcane-immune enemies.'),
  S('Wolfhawk', 'Taunt', 'turn', 'In the Block phase: reduce one enemy attack by 1, or raise it by 2 and lower that enemy\'s Armor by 2 (minimum 1). No Armor reduction if the enemy is prevented from attacking.'),
  S('Wolfhawk', 'Dueling', 'turn', 'In the Block phase: Block 1, then Attack 1 against the same enemy in the Attack phase. +1 Fame for defeating it if no Unit blocked, attacked, affected it or took damage. No bonus if it falls in the Ranged phase.'),
  S('Wolfhawk', 'Motivation', 'round', "Usable on any player's turn: draw 2 cards; with the lowest Fame (not tied) also gain Fame 1. No other Motivation skill until the end of your next turn."),
  S('Wolfhawk', "Wolf's Howl", 'round', 'Outside interaction: one card played sideways gives +4 instead of +1, plus 1 per Command token with no Unit. Until your next turn, other players\' Units get -1 to all Attacks and Blocks.', true),

  S('Goldyx', 'Flight', 'round', 'Move to an adjacent space for free, or two spaces for 2 Move. Must end on a safe space; does not provoke rampaging enemies.'),
  S('Goldyx', 'Universal Power', 'turn', 'Add one mana to a card played sideways: it gives +3 instead of +1, or +4 if it is an Action or Spell of that mana\'s colour.'),
  motivation('Goldyx', 'green'),
  S('Goldyx', 'Source Freeze', 'round', 'Other players cannot take their usual Source die until your next turn. Then gain a crystal of any basic colour showing in the Source.', true),
];
