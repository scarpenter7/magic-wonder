import type { Element, EnemyAbility, EnemyGroup } from './enemies';

/**
 * The newest content set. 1: before every Skill and card was in. 2: all of them in, some with their main effect
 * only. 3: every card and Skill whole. 6: nothing is discarded before the draw on a hero's last turn of the Round or
 * the game, and the Skills that only ever give Move or Influence are used by themselves as each turn begins. 7: seven
 * rulings of the board game's FAQ. 8: the Ultimate Edition rulebook, which stands above the FAQ and every older rule
 * (Sam, 2026-12-26): 22 rules brought into line with it, and monasteries sell Advanced Actions. 9: heroes walk
 * through each other's spaces (Sam, 2026-12-28). (All three are listed in the
 * README under "Rules versions". A game keeps the set it began with: an online game is replayed from its record, line
 * by line. The one exception: a game of rules 8 played at one screen goes on under rules 9, see `takeUp`.)
 */
export const RULES = 9;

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
  | { kind: 'byTime'; day: Effect; night: Effect }
  | { kind: 'takeWound' }
  | { kind: 'specialToken'; color: 'gold' | 'black' }
  /** Gain this many mana tokens of any basic colours. */
  | { kind: 'tokens'; count: number; /** Gold and black too. */ any?: boolean }
  | { kind: 'crystalOwned' }
  | { kind: 'terrain'; set?: Partial<Record<Terrain, number>>; reduce?: { terrains: Terrain[]; by: number; min: number } }
  /** Pay one mana of any basic colour; the effect depends on the colour paid. */
  | { kind: 'payFor'; options: Partial<Record<BasicColor, Effect>> }
  | { kind: 'readyUnit'; maxLevel: number }
  | { kind: 'healUnit' }
  /** Affect one enemy in the current fight. */
  | { kind: 'enemy'; noAttack?: boolean; attack?: number; armor?: number; fortifiedArmor?: number; armorPerResistance?: boolean; loseFort?: boolean; loseRes?: boolean; destroy?: boolean; unfortifiedOnly?: boolean; loseResist?: 'physical' | 'fire' | 'ice'; resisted?: Resisted }
  | { kind: 'enemies'; armor?: number; fortifiedArmor?: number; loseFort?: boolean; loseRes?: boolean; ignoreSiteFort?: boolean; resisted?: Resisted }
  | { kind: 'influencePerWound'; base: number; per: number }
  /** An attack or block that grows by `bonus` for each enemy faced. */
  | { kind: 'perEnemy'; effect: Effect; bonus: number }
  | { kind: 'fame'; amount: number }
  | { kind: 'rollWound' }
  | { kind: 'rollCrystals'; rolls: number }
  /** Throw away an Action card from hand for crystals: two of its colour, or one of each other colour. */
  | { kind: 'decompose'; others: boolean }
  | { kind: 'dieCrystal' }
  /** Modifies the block being built: it ignores Swift, weakens or destroys the enemy blocked, or leaves an attack behind. */
  | { kind: 'blockFlag'; ignoreSwift?: boolean; armor?: number; destroy?: boolean; fireAttack?: number; resisted?: Resisted }
  | { kind: 'unitsResistAll' }
  | { kind: 'recruitBonus'; fame: number; reputation: number }
  | { kind: 'moveByUnits'; max: number }
  | { kind: 'influencePerCrystalColor' }
  | { kind: 'woundDraw' }
  | { kind: 'ifLeastFame'; effect: Effect; /** Also with nobody else playing (Braevalar's Regenerate). */ solo?: true }
  | { kind: 'goldAnytime' }
  /** The next card that gives Move (or every other one, if persistent) gives 1 more. */
  | { kind: 'moveBonus'; persistent: boolean }
  /** After moving a space, a card may be discarded for a crystal of its colour: once, or after every step. */
  | { kind: 'harvest'; charges: number }
  /** Influence 6 and Reputation -1; level I and II Units may be readied at once for 2 Influence per level. */
  | { kind: 'coercion' }
  | { kind: 'recruitDiscount'; amount: number; reputation: number }
  /** Block equal to the move cost of the hero's space: Fire by day, Ice at night. */
  | { kind: 'landBlock' }
  /** The next space entered costs less, or (chosen) every space of one terrain type does. */
  | { kind: 'terrainOnce'; by: number; min: number }
  | { kind: 'terrainChoice'; by: number; min: number }
  | { kind: 'noRecruit' }
  /** The next card played sideways is worth more. */
  | { kind: 'sideways'; value: number; advancedValue?: number; noDiceValue?: number; color?: BasicColor; colorValue?: number; /** +1 for each Command token with no Unit. */ perEmptyCommand?: boolean }
  | { kind: 'heal'; amount: number; forest?: number; optional?: boolean; /** Golden Grail: Fame for each point spent, or a card drawn for each Wound healed from hand this turn. */ fame?: boolean; draw?: boolean }
  // ---- Skills added with rules 2.
  /** Power of Pain: one Wound is played sideways, for this much. */
  | { kind: 'woundSideways'; value: number }
  /** Invocation: discard a Wound for red or black mana, or another card for white or green. */
  | { kind: 'invocation' }
  /** Polarization: one mana becomes its opposite colour. */
  | { kind: 'polarize' }
  /** Healing Ritual: up to two Wounds leave the hand; one of them goes to the nearest hero. */
  | { kind: 'healingRitual' }
  /** Mana Exploit: a mana token; rivals are Wounded for using other colours. */
  | { kind: 'manaExploit' }
  /** Leadership: the next Unit activated blocks, attacks or shoots harder. */
  | { kind: 'unitBoost'; block: number; attack: number; ranged: number }
  /** A Skill that is never used: it simply holds (Bonds of Loyalty). */
  | { kind: 'passive' }
  /** Prayer of Weather. */
  | { kind: 'weather' }
  /** A move through the air or under the ground: over what lies between, to a safe space, provoking nobody. */
  | { kind: 'flight'; max: number; cost: 'perSpace' | 'free' | 'skill'; avoid?: Terrain[]; assault?: boolean }
  | { kind: 'sourceFreeze' }
  /** Ignore some of the next damage the hero is assigned, by the element of the attack. */
  | { kind: 'shrug'; amounts: Record<Element, number> }
  | { kind: 'shapeshift' }
  | { kind: 'vengeance' }
  | { kind: 'puppet' }
  | { kind: 'chaos' }
  | { kind: 'manaSuppression' }
  /** Deadly Aim: the next card that attacks gives more. */
  | { kind: 'cardAttackBonus'; ranged: number; melee: number }
  | { kind: 'knowPrey' }
  | { kind: 'duel' }
  // ---- Cards added with rules 2.
  /** Into the Heat: Units fight harder this combat and take no damage. */
  | { kind: 'unitsBoost'; amount: number }
  /** Maximal Effect: another Action card's effect several times over; that card is thrown away. */
  | { kind: 'multiply'; strong: boolean; times: number }
  /** Magic Talent: discard a card to cast a Spell of its colour from the offer. */
  | { kind: 'offerSpell' }
  /** Take a card from an offer: paid for with mana of its colour, or with an Action card of its colour thrown away. */
  | { kind: 'gainFromOffer'; which: 'spells' | 'advanced'; cost: 'mana' | 'action'; to: 'hand' | 'discard'; crystal?: boolean }
  | { kind: 'spaceBending' }
  | { kind: 'timeBending' }
  /** Wings of Night: one enemy does not attack; more of them for Move left over from before the fight. */
  | { kind: 'wingsOfNight' }
  | { kind: 'offerUnitAbility' }
  | { kind: 'freeRecruit' }
  /** Meditation: two cards from the discard pile go back on the deck, and two more are drawn at end of turn. */
  | { kind: 'meditation'; choose: boolean }
  /** A Banner is given to a Unit to carry. */
  | { kind: 'banner'; card: string }
  | { kind: 'gloryAll' }
  | { kind: 'enemiesNoAttack'; max: number }
  | { kind: 'shedWounds' }
  | { kind: 'readyAll' }
  /** Sword of Justice: discard cards for Attack 3 each, or double physical attacks; Fame for each enemy felled. */
  | { kind: 'swordDiscard'; amount: number }
  | { kind: 'swordStrong' }
  // ---- Second clauses, whole since rules 3.
  /** Steady Tempo: at end of turn the card goes back on or under the deck. */
  | { kind: 'tempo'; card: string; where: 'top' | 'bottom' }
  | { kind: 'crystalsReturn' }
  /** Agility: Move, which in a fight this turn can be spent as Attack (and, two for one, as Ranged Attack). */
  | { kind: 'agility'; amount: number; ranged: boolean }
  /** Pay a mana to cross lakes at this cost for the turn. */
  | { kind: 'lakes'; color: BasicColor; cost: number }
  /** Diplomacy: Influence, which this turn can be used as Block of one of these elements. */
  | { kind: 'diplomacy'; amount: number; elements: Element[] }
  | { kind: 'manaStorm' }
  /** Learning: once this turn, an Advanced Action from the offer for Influence. */
  | { kind: 'learning'; cost: number; to: 'hand' | 'discard' }
  /** Ambush: more from the first card that attacks or blocks this turn, sideways or not (rules 7), whichever comes first. */
  | { kind: 'ambush'; attack: number; block: number }
  /** Ready spent Units worth up to so many levels. */
  | { kind: 'readyLevels'; levels: number; forest?: number }
  /** A Ring thrown away: endless mana of its colour and black, and Fame for each Spell of that colour cast. */
  | { kind: 'endless'; color: BasicColor }
  /** Horn of Wrath: Siege Attack, with up to `extra` more at the risk of a Wound each. */
  | { kind: 'horn'; amount: number; extra: number }
  | { kind: 'daySight' }
  | { kind: 'blackAnytime' }
  /** Altem Mages: every attack this combat is Cold Fire, or counts as Siege too. */
  | { kind: 'attacksBecome'; what: 'coldFire' | 'siege' }
  | { kind: 'howl' }
  /** A Skill turns itself face down until something turns it back. */
  | { kind: 'flipSelf'; skill: string }
  | { kind: 'ignoreReputation'; skill: string }
  | { kind: 'beguile' }
  /** Forked Lightning: a Ranged Cold Fire Attack 1 against each of up to so many enemies. */
  | { kind: 'forked'; max: number }
  // ---- rules 4: the four Spells that reach the other heroes.
  /** Mana Meltdown: every other hero loses a crystal at random, or takes a Wound for having none; one crystal lost may be kept. */
  | { kind: 'meltdown' }
  /** Mana Radiance: a Wound to every hero for each crystal of a colour, then two crystals of it. */
  | { kind: 'radiance' }
  /** Mana Claim: a die of a basic colour is held until the Round ends, for three mana now or one each later turn. Mana Curse also Wounds rivals who use that colour. */
  | { kind: 'manaClaim'; curse: boolean }
  /** Mind Read: a crystal of a colour, and every other hero discards a Spell or Action card of it. Mind Steal: one Action card discarded may be taken. */
  | { kind: 'mindRead'; steal: boolean }
  /** Energy Flow: ready a Unit (Energy Steal: and heal it), then spend one Unit of each other hero up to a level. */
  | { kind: 'energyFlow'; maxLevel: number; heal: boolean }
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

export type CardType = 'basic' | 'advanced' | 'spell' | 'artifact' | 'wound';

export interface CardDef {
  id: string;
  name: string;
  /** Defaults to a basic Action card. Spells cost mana for either effect; an Artifact's strong effect throws it away. */
  type?: CardType;
  /** null for wounds and artifacts. */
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
  | { from: 'goldToken'; as: BasicColor }
  | { from: 'blackToken' }
  | { from: 'blackDie'; index: number };

/** A fully resolved step of a card effect. Actions carry these, so nothing is left to choose at apply time. */
export type Op =
  | { op: 'pay'; payment: Payment }
  | { op: 'move'; n: number }
  | { op: 'influence'; n: number }
  | { op: 'draw'; n: number }
  | { op: 'heal'; n: number; fame?: true }
  | { op: 'reputation'; n: number }
  | { op: 'token'; color: BasicColor }
  | { op: 'crystal'; color: BasicColor }
  | { op: 'extraDie' }
  | { op: 'setDie'; index: number; color: BasicColor | 'black' }
  | { op: 'discard'; handIndex: number }
  | { op: 'attack'; n: number; kind: AttackKind; element: Element }
  | { op: 'block'; n: number; element: Element }
  /** Move another hand card into play alongside the card being played. */
  | { op: 'playExtra'; handIndex: number }
  | { op: 'featureBlock' }
  | { op: 'courtesy'; reputation: boolean }
  | { op: 'wound' }
  | { op: 'specialToken'; color: 'gold' | 'black' }
  | { op: 'terrain'; set?: Partial<Record<Terrain, number>>; reduce?: { terrains: Terrain[]; by: number; min: number } }
  | { op: 'readyUnit'; unit: number }
  | { op: 'healUnit'; unit: number }
  | { op: 'enemy'; target: number; noAttack?: boolean; attack?: number; armor?: number; loseFort?: boolean; loseRes?: boolean; destroy?: boolean;
      /** Know Your Prey: one ability or resistance is ignored, or the attack loses an element. Nature's Vengeance: it becomes Cumbersome. */
      loseAbility?: EnemyAbility; loseResist?: 'physical' | 'fire' | 'ice'; element?: Element; cumbersome?: boolean;
      /** The Armor lost stands for an attack of that size on this enemy alone (Forked Lightning). */
      strike?: true }
  | { op: 'enemies'; armor?: number; fortifiedArmor?: number; loseFort?: boolean; loseRes?: boolean; ignoreSiteFort?: boolean; /** Enemies with this resistance are not touched. */ resisted?: Resisted }
  | { op: 'fame'; n: number }
  | { op: 'rollWound' }
  | { op: 'rollCrystals'; n: number }
  | { op: 'throwAway'; handIndex: number }
  /** Maximal Effect, taken one time at a time: the card thrown away still does its effect this many times more (`Player.again`). */
  | { op: 'again'; card: string; strong: boolean; left: number }
  /** Sword of Justice: until the fight ends, each card played sideways gives exactly this much Attack. */
  | { op: 'swordSide'; n: number }
  | { op: 'dieCrystal'; index: number }
  | { op: 'blockFlag'; ignoreSwift?: boolean; armor?: number; destroy?: boolean; fireAttack?: number; resisted?: Resisted }
  | { op: 'unitsResistAll' }
  | { op: 'recruitBonus'; fame: number; reputation: number }
  | { op: 'woundDraw' }
  | { op: 'goldAnytime' }
  | { op: 'moveBonus'; persistent: boolean }
  | { op: 'harvest'; charges: number }
  | { op: 'recruitDiscount'; amount: number; reputation: number }
  | { op: 'terrainOnce'; by: number; min: number }
  | { op: 'noRecruit' }
  | { op: 'sideways'; value: number; advancedValue?: number; noDiceValue?: number; color?: BasicColor; colorValue?: number }
  // ---- rules 2
  /** A Wound leaves the hand for the table, as a card played sideways. */
  | { op: 'playWound' }
  /** One mana is spent and a token of another colour takes its place. */
  | { op: 'polarize'; payment: Payment; to: ManaColor }
  | { op: 'healingRitual'; n: number; to: number | null }
  | { op: 'manaExploit'; color: BasicColor | 'black' }
  | { op: 'unitBoost'; block: number; attack: number; ranged: number }
  | { op: 'weather' }
  | { op: 'flight'; max: number; cost: 'perSpace' | 'free' | 'skill'; avoid?: Terrain[]; assault?: boolean }
  | { op: 'sourceFreeze' }
  | { op: 'shrug'; amounts: Record<Element, number> }
  /** Shapeshift is made ready; `shifted` marks the card that uses it. */
  | { op: 'shapeshift' }
  | { op: 'shifted' }
  | { op: 'vengeance' }
  | { op: 'puppetKeep'; enemy: string }
  | { op: 'puppetUse'; enemy: string }
  | { op: 'chaos'; to: ManaColor }
  | { op: 'manaSuppression' }
  | { op: 'cardAttackBonus'; ranged: number; melee: number }
  | { op: 'duel'; target: number }
  | { op: 'unitsBoost'; n: number }
  | { op: 'takeOffer'; which: 'spells' | 'advanced'; index: number; to: 'hand' | 'discard' }
  | { op: 'spaceBending' }
  | { op: 'timeBending' }
  /** Move left over from before the fight is spent. */
  | { op: 'combatMove'; n: number }
  | { op: 'recruitFree'; index: number; disband?: number; bonds?: true }
  /** Names the Spell or Unit in an offer that the steps after it belong to. */
  | { op: 'using'; kind: 'spell' | 'unit'; id: string; /** The Spell's strong effect. */ strong?: true }
  | { op: 'undiscard'; card: string; where: 'top' | 'bottom' }
  | { op: 'undiscardRandom'; n: number; where: 'top' | 'bottom' }
  | { op: 'handBonus'; n: number }
  | { op: 'banner'; unit: number; card: string }
  | { op: 'bannerFlip'; unit: number }
  | { op: 'gloryAll' }
  | { op: 'shedWounds' }
  | { op: 'famePerEnemy' }
  | { op: 'justice' }
  // ---- rules 3
  | { op: 'tempo'; card: string; where: 'top' | 'bottom' }
  | { op: 'crystalsReturn' }
  | { op: 'agility'; ranged: boolean }
  /** Move gathered during a fight (Agility). */
  | { op: 'moveInCombat'; n: number }
  | { op: 'diplomacy'; element: Element }
  | { op: 'manaStorm' }
  | { op: 'learning'; cost: number; to: 'hand' | 'discard' }
  | { op: 'ambush'; attack: number; block: number }
  | { op: 'endless'; color: BasicColor }
  | { op: 'rollWounds'; n: number }
  | { op: 'healDraw' }
  | { op: 'daySight' }
  | { op: 'blackAnytime' }
  | { op: 'attacksBecome'; what: 'coldFire' | 'siege' }
  | { op: 'howl' }
  | { op: 'flip'; skill: string }
  /** `action`: turning it back is the turn's action (Shamanic Ritual). */
  | { op: 'unflip'; skill: string; action?: true }
  | { op: 'ignoreReputation' }
  // ---- rules 4
  /** Wings of Night is in play: more enemies can be stopped for Move. */
  | { op: 'wings' }
  | { op: 'meltdown' }
  | { op: 'radiance'; color: BasicColor }
  /** `burst`: three mana now; otherwise one at the start of each later turn this Round. */
  | { op: 'manaClaim'; index: number; burst: boolean; curse: boolean }
  | { op: 'mindRead'; color: BasicColor; steal: boolean }
  /** A Unit of another hero is spent. */
  | { op: 'spendUnit'; player: number; unit: number };

/** Fire Resistance shrugs off what red cards do besides attacking, Ice Resistance what blue ones do. */
export type Resisted = 'fire' | 'ice';

export type AttackKind = 'melee' | 'ranged' | 'siege';

export type PlayMode = 'basic' | 'strong' | 'sidewaysMove' | 'sidewaysInfluence' | 'sidewaysAttack' | 'sidewaysBlock';

export type Action =
  | { type: 'chooseTactic'; tactic: number }
  | { type: 'playCard'; handIndex: number; mode: PlayMode; ops: Op[] }
  /** Standard Rest: discard one non-Wound card and do nothing else this turn. */
  | { type: 'rest'; handIndex: number }
  /** `fly`: through the air or under the ground (Flight, Wings of Wind, Underground Travel), not on foot. */
  | { type: 'move'; q: number; r: number; fly?: true }
  /** Spend every Move point gathered in the Block phase on a Cumbersome enemy: its attack drops by as much. */
  | { type: 'cumber'; target: number }
  /** Block phase, Ice Shield: name the enemy whose attack the Block gathered is too low to stop; it still loses Armor (rules 7). */
  | { type: 'shortBlock'; target: number }
  /** Agility: spend the Move kept for this fight as Attack, one for one, or as Ranged Attack, two for one. */
  | { type: 'agility'; to: 'melee' | 'ranged' }
  /** Diplomacy: spend the Influence kept for this fight as Block. */
  | { type: 'parley' }
  /** Wings of Night: stop one more enemy, for 1 Move more than the last. */
  | { type: 'wings'; target: number }
  /** Mind Read: the card a hero gives up (an index into their hand). */
  | { type: 'yield'; handIndex: number }
  /** Mind Steal: take one of the Action cards given up (an index into the list), or -1 for none. */
  | { type: 'mindSteal'; index: number }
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
  /** `pays`: the mana for an altar's tribute, when there is a choice (rules 8); left out, tokens go first, then a die, then crystals. */
  | { type: 'enterSite'; pays?: Payment[] }
  | { type: 'burnMonastery' }
  /** Spend Influence at a village or monastery to remove one Wound from hand. */
  | { type: 'buyHealing' }
  | { type: 'plunder' }
  /** Pick the colour for a reward crystal when the die came up gold. */
  | { type: 'chooseCrystal'; color: BasicColor }
  /** Maximal Effect: what the card thrown away does this time (see `Player.again`). */
  | { type: 'again'; ops: Op[] }
  /** Activate a ready Unit's ability (index into its ability list). */
  | { type: 'useUnit'; unit: number; ability: number; ops: Op[] }
  | { type: 'useSkill'; skill: string; ops: Op[] }
  /** Spend banked Healing points on a wounded Unit. */
  | { type: 'healUnit'; unit: number }
  /** Spend 1 Healing on a Wound in hand. */
  | { type: 'healWound' }
  /** Savage Harvesting: discard a card just after moving for a crystal of its colour. */
  | { type: 'harvest'; handIndex: number }
  /** Recruit from the Unit offer, disbanding a Unit first when at the command limit. */
  | { type: 'recruit'; index: number; disband?: number; /** Under Bonds of Loyalty: 5 cheaper, and never disbanded. */ bonds?: true }
  /** An Advanced Action at index -1 is the unseen top card of its deck (Green city, rules 8). */
  | { type: 'buy'; item: 'spell' | 'advancedAction' | 'artifact'; index?: number; /** From the Unit offer, at a monastery (rules 8): an index into `offers.monastery`. */ monastery?: true; payment?: Payment; /** The extra mana owed under Mana Suppression. */ tax?: Payment; /** Bought with Learning, wherever the hero stands. */ learn?: true }
  /** Take unblocked damage on a Unit (index), or -1 for the hero to take the rest. */
  | { type: 'assignDamage'; to: number }
  /** Damage phase: another unblocked enemy deals its damage first (rules 8: the hero picks the order). */
  | { type: 'nextAttack'; target: number }
  /** End-of-turn pick: a reward card or Unit, or a level-up Skill with its Advanced Action. -1 passes. */
  | { type: 'claim'; index: number; skill?: string; disband?: number; bonds?: true }
  /** Claim another reward before the one at the head: `at` is its place among those pending (rules 8). */
  | { type: 'rewardFirst'; at: number }
  /** A new Round begins: a Unit's Banner is shuffled back into the hero's deck, or every Banner still out stays (rules 8). */
  | { type: 'takeBanner'; unit: number }
  | { type: 'keepBanners' }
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
  /** No card in hand or deck once the end of the Round is announced: the turn is given up, and brings nothing (rules 8). */
  | { type: 'forfeit' }
  | { type: 'endTurn' }
  /** After the end-of-turn choices: draw up and pass the turn. */
  | { type: 'finishTurn' }
  /**
   * End of turn, before drawing: discard a card that is not a Wound from the hand (one copy of it). Any number may go,
   * one at a time; each can be taken back until the turn is finished.
   */
  | { type: 'tidy'; card: string };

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
  /** City only: Shield tokens per player id, and the order in which players first placed one. */
  shields?: Record<number, number>;
  shieldOrder?: number[];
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

export type RewardKind = 'spell' | 'artifact' | 'advancedAction' | 'unit' | 'crystalRoll' | 'crystals4';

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
  /** The last crystal reward's dice (G104): a basic colour gave that crystal, gold a crystal of a chosen colour, black 1 Fame. */
  crystalRolls?: { seq: number; rolls: string[] };
  /**
   * Rewards won or bought this turn, paid at its end. `crystalRoll`: one reward die (a crystal, or Fame for black);
   * `crystals4`: a crystal of each colour (both waiting for the end of the turn since rules 8).
   */
  rewards: RewardKind[];
  /** Gold and black mana tokens; like other tokens they vanish at end of turn. */
  goldTokens: number;
  blackTokens: number;
  /** End-of-turn Fame and Reputation owed if the hero interacted this turn. */
  courtesyFame: number;
  courtesyReputation: number;
  units: PlayerUnit[];
  /** Healing left over after Wounds in hand, spendable on Units this turn. */
  healPoints: number;
  /** This turn's changes to terrain costs. */
  terrain: { set: Partial<Record<Terrain, number>>; reduce: { terrains: Terrain[]; by: number; min: number }[]; once?: { by: number; min: number } | null };
  moveBonus: { persistent: boolean } | null;
  harvest: number;
  harvestReady: boolean;
  recruitDiscount: { amount: number; reputation: number } | null;
  noRecruit: boolean;
  unitsResistAll: boolean;
  /** Fame and Reputation gained for each Unit recruited this turn. */
  recruitFame: number;
  recruitReputation: number;
  sidewaysBoost: { value: number; advancedValue?: number; noDiceValue?: number; color?: BasicColor; colorValue?: number } | null;
  /** Sword of Justice is in play: until the fight ends, a card played sideways gives exactly this much Attack. */
  swordSide?: number;
  /** Maximal Effect is being carried out: this card's effect is still to be used `left` times, one after another. */
  again?: { card: string; strong: boolean; left: number; /** It has given Move already (Tirelessness adds to one card once). */ moved?: true };
  /** No Source dice for the rest of this turn. */
  diceLocked: boolean;
  goldAnytime: boolean;
  skills: PlayerSkill[];
  skillDeck: string[];
  // ---- rules 2. Per turn, cleared at its end, unless said otherwise.
  /** Wounds taken into hand or discard pile this turn (Banner of Protection throws them away). */
  woundsThisTurn: number;
  /** Leadership waiting for the next Unit to be activated. */
  unitBoost: { block: number; attack: number; ranged: number } | null;
  /** A flight still to be made. */
  flight: { max: number; cost: 'perSpace' | 'free' | 'skill'; avoid?: Terrain[]; assault?: boolean } | null;
  shapeshift: boolean;
  /** Deadly Aim waiting for the next card that attacks. */
  cardAttackBonus: { ranged: number; melee: number } | null;
  /** Enemy tokens kept by Puppet Master. Lasting. */
  puppets: string[];
  /** Enemy tokens defeated this turn. */
  defeated: string[];
  gloryAll: boolean;
  shedWounds: boolean;
  /** Fame for each enemy defeated this turn (Sword of Justice). */
  famePerEnemy: number;
  spaceBending: boolean;
  timeBending: boolean;
  /** Cards set aside until the end of the Round (Time Bending). */
  setAside: string[];
  /** Cards drawn over the hand limit at the end of this turn (Meditation). */
  handBonus: number;
  /** Mana Suppression: 0 nothing paid yet, 1 the extra mana is owed, 2 settled for this turn. */
  taxState: 0 | 1 | 2;
  /** Crystals owed at the start of a turn, each a choice among some colours (Source Freeze, Mana Suppression). */
  crystalChoices: BasicColor[][];
  // ---- rules 3. Per turn.
  /** Cards that go back to the deck at end of turn (Steady Tempo). */
  tempo: { card: string; where: 'top' | 'bottom' }[];
  crystalsReturn: boolean;
  spentCrystals: Record<BasicColor, number>;
  agility: { ranged: boolean } | null;
  /** Diplomacy: the element Influence blocks with this turn. */
  diplomacy: Element | null;
  /** Mana Storm: gold and black dice stand for any basic colour. */
  stormDice: boolean;
  learning: { cost: number; to: 'hand' | 'discard' } | null;
  ambush: { attack: number; block: number } | null;
  /** Card and Unit uses this turn that only heal or do something special: they leave the hero free to rest (rules 7). */
  quiet?: number;
  /** Cards an effect could not draw because the deck ran out, drawn if Long Night is used straight away (rules 7). */
  drawOwed?: number;
  /** Colours of endless mana (a Ring thrown away); black comes with any of them. */
  endless: BasicColor[];
  /** Healing points left that pay Fame as they are spent (Golden Grail). */
  healFame: number;
  healDraw: boolean;
  daySight: boolean;
  blackAnytime: boolean;
  ignoreReputation: boolean;
  /** End-of-turn choices still to make. */
  pending: PendingChoice[];
  actionsTaken: number;
  // ---- rules 4
  /** Source dice held by Mana Claim until the Round ends; `each`: one mana of its colour at the start of every turn. */
  claims: { die: number; each: boolean }[];
  /** Colours a Mana Curse has already Wounded this hero for, this turn. */
  curseHits: BasicColor[];
  // ---- rules 8. Per turn; none at rest.
  /** The spaces walked through this turn, oldest first: the way back if the turn ends where no hero can stand. */
  trail?: string[];
  /** The Influence that came by itself as the turn began (Dark and Bright Negotiation): walking on does not lose it. */
  autoInfluence?: number;
  /** A Skill drew the last card of the deck this turn, which was not empty as the turn began: the Round's end cannot be announced. */
  ranOut?: boolean;
}

export interface PlayerSkill {
  id: string;
  flipped: boolean;
  usedThisTurn: boolean;
  /** Master of Chaos: the colour its marker points at. */
  chaos?: ManaColor;
  /** Master of Chaos: not used last turn, so the marker may be turned once for nothing. */
  idle?: boolean;
}

export interface PlayerUnit {
  id: string;
  spent: boolean;
  /** 0, 1, or 2 when poisoned. */
  wounds: number;
  /** Already took damage in the current combat. */
  damaged: boolean;
  /** The Banner this Unit carries (a card id), and whether its once-a-Round use is spent. */
  banner?: string;
  bannerUsed?: boolean;
  /** Recruited under Bonds of Loyalty. */
  bonded?: boolean;
  /** Attacked or blocked this turn (Banner of Glory pays Fame once for each Unit). */
  fought?: boolean;
}

export type PendingChoice =
  | { kind: 'spell' | 'advancedAction' | 'unit' }
  /** `keep`: how many of the options are kept, when more than one was won together (rules 8). */
  | { kind: 'artifact'; options?: string[]; keep?: number }
  /** A gold reward die: a crystal of a colour of choice (rules 8). A claim's index is the colour's place in BASIC_COLORS. */
  | { kind: 'crystal' }
  | { kind: 'levelUp'; skills?: string[] };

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
  noAttack: boolean;
  /** Changes from card effects and city bonuses. */
  armorMod: number;
  attackBonus: number;
  extraAbilities: EnemyAbility[];
  /** What its city gives a monster it summons, if that attacks physically (Red: Brutal; rules 7). */
  summonGains?: EnemyAbility;
  loseFort: boolean;
  loseRes: boolean;
  /** Its unblocked damage has been assigned. */
  dealt: boolean;
  /** What its attack did, for the summary when the fight ends; none while it has hurt nobody. */
  hurt?: Hurt;
  /** Fame earned for the way it was felled, over its own (Dueling). */
  bonusFame?: number;
  /** Abilities and resistances it is treated as not having, and a changed attack element (rules 2). */
  lostAbilities?: EnemyAbility[];
  lostResists?: ('physical' | 'fire' | 'ice')[];
  element?: Element;
  /** A Summoner's own changes, kept aside while what it summoned stands in its place: nothing reaches it then (rules 8). */
  own?: OwnChanges;
}

/** What effects have done to an enemy in this fight. */
export type OwnChanges = Pick<CombatEnemy, 'noAttack' | 'armorMod' | 'attackBonus' | 'extraAbilities' | 'loseFort' | 'loseRes' | 'lostAbilities' | 'lostResists' | 'element'>;

export type Pool = Record<Element, number>;

/** What one enemy's attack did. */
export interface Hurt {
  /** Wounds into the hero's hand. */
  wounds: number;
  /** As many again into the discard pile, by Poison. */
  poison: number;
  /** The hero's other cards in hand were discarded, by Paralyze. */
  paralyzed: boolean;
  /** Units it hurt: the Wounds each took, and whether it was destroyed. */
  units: { id: string; wounds: number; destroyed: boolean }[];
  /** The monster that struck in a Summoner's place. */
  summoned?: string;
}

/** One enemy as a fight left it: what beating it brought, and what it did. */
export interface FoughtEnemy {
  enemyId: string;
  defeated: boolean;
  /** Fame for beating it, as it was paid (half for a rival's keep, more by a Sword of Justice or a Duel). */
  fame: number;
  reputation: number;
  /** A Shield placed on the city it defended. */
  shield: boolean;
  hurt: Hurt | null;
}

/**
 * What a fight came to (Sam, 2026-12-26): told by enemy, then what the place gave and what belongs to no one enemy.
 * It stands on the game from the end of the fight until the hero ends the turn, for the screen to show.
 */
export interface FightReport {
  playerId: number;
  enemies: FoughtEnemy[];
  /** The place fought over, if any: whether it was taken, and what that gave. */
  site: {
    kind: Site; won: boolean;
    /** What is paid at the end of the turn: cards and Units to pick, and (rules 8) crystals. */
    rewards: Player['rewards'];
    /** Before rules 8, crystals came at once: by colour; how many were still to be given a colour; and Fame from black rolls. */
    crystals: BasicColor[]; choose: number; fame: number;
  } | null;
  /** Fame gained during the fight by cards, Units and Skills, for no one enemy. */
  otherFame: number;
  /** Wounds taken during the fight that no enemy dealt. */
  otherWounds: number;
  knockedOut: boolean;
  /** A failed assault put the hero back where it came from. */
  fellBack: boolean;
}

export interface Combat {
  playerId: number;
  /** Damage is assigned automatically between block and attack while heroes have no units. */
  phase: 'ranged' | 'block' | 'damage' | 'attack';
  enemies: CombatEnemy[];
  points: { melee: Pool; ranged: Pool; siege: Pool; block: Pool };
  woundsTaken: number;
  knockedOut: boolean;
  /** The hero's Fame as the fight began (none in a fight begun before it was kept). */
  fameBefore?: number;
  site: { hexKey: string; kind: Site } | null;
  /** Space to fall back to after a failed assault. */
  from: { q: number; r: number } | null;
  /** Dungeons are fought under night rules whatever the time. */
  nightRules: boolean;
  /** The block pool gains 1 Ice Block per feature of the enemy it is used on. */
  featureBlock: boolean;
  blockIgnoresSwift: boolean;
  /** Applied to the enemy the current block is used on. */
  blockArmor: number;
  blockDestroys: boolean;
  blockFireAttack: number;
  /** Attack that joined the hero's points by itself for the Attack phase, and the card or Skill it is from, for the screen to say. */
  carried?: { from: string; n: number; element: Element }[];
  ignoreSiteFort: boolean;
  /** Dungeons, tombs and monastery burnings are fought alone. */
  noUnits: boolean;
  /** The unblocked attack currently being assigned. */
  damage: { enemy: number; remaining: number; /** The hero picked this one to come first (rules 8). */ chosen?: true } | null;
  // ---- rules 2
  /** Added to every Unit's Attack and Block this combat (Into the Heat). */
  unitBonus: number;
  unitsNoDamage: boolean;
  /** Damage the hero ignores from the next attack that reaches them, one entry per Skill used. */
  shrugs: Record<Element, number>[];
  /** Dueling: the enemy duelled, and whether a Unit has had any part in the fight. */
  duel: number | null;
  unitsInvolved: boolean;
  /** Sword of Justice: physical attack points count double in the Attack phase. */
  doublePhysical: boolean;
  /** Move the hero had left when the fight began. */
  moveLeft: number;
  /** Added to every attack when it is blocked (a rival's Nature's Vengeance). */
  blockPenalty: number;
  // ---- rules 3
  /** Influence the hero had left when the fight began (Diplomacy turns it into Block). */
  influenceLeft: number;
  allColdFire: boolean;
  allSiege: boolean;
  // ---- rules 4
  /** Enemies stopped by Wings of Night so far: the next one costs this much Move. */
  wings: number;
  /** Extras riding on the current block that an enemy with the named resistance shrugs off. */
  blockExtras: { armor?: number; destroy?: boolean; resisted: Resisted }[];
}

/** Interactive Skills lying in the centre of the table: each lasts until its owner's next turn. */
export interface Center {
  /** Mana Exploit: who used it, the colour that is safe, and the colours each rival has already been Wounded for. */
  exploit: { owner: number; color: ManaColor; hit: Record<number, ManaColor[]> } | null;
  /** Prayer of Weather, Source Freeze and Nature's Vengeance: the player who used it. */
  weather: number | null;
  freeze: number | null;
  vengeance: number | null;
  /** Mana Suppression: its owner and the mana others have had to leave on it. */
  suppression: { owner: number; tokens: BasicColor[] } | null;
  /** Wolf's Howl: the others' Units attack and block for 1 less. */
  howl: number | null;
}

export interface GameState {
  /** Which set of cards and Skills the game was set up with: 1 is the set before every Skill and card was in. */
  rules: number;
  center: Center;
  /** Mana Curse: until the Round ends, rivals of `owner` take a Wound, once a turn, for using mana of the colour. */
  curses: { owner: number; color: BasicColor }[];
  /**
   * Mind Read being answered: the heroes in `queue` each give up a card of the colour, one after another; then,
   * for Mind Steal, its caster may take one Action card from those given up.
   */
  mindRead: { by: number; color: BasicColor; steal: boolean; queue: number[]; discarded: { player: number; card: string }[] } | null;
  combat: Combat | null;
  /** The fight fought this turn, once it is over; gone when the turn is ended. */
  fought?: FightReport;
  /** Face-down pile of ancient ruins tokens. */
  ruinPile: string[];
  decks: { advanced: string[]; spells: string[]; artifacts: string[]; regular: string[]; elite: string[] };
  /** Offers; index 0 is the lowest (oldest) slot. */
  offers: { advanced: string[]; spells: string[]; units: string[]; /** Advanced Actions among the Units, sold at monasteries (rules 8). */ monastery?: string[] };
  commonSkills: string[];
  /** The player whose turn is ending while they make end-of-turn choices. */
  /**
   * The end-of-turn choices (rewards, level-ups). `confirm`: every choice is made and the turn waits for
   * `finishTurn`, so the choices can still be taken back. `refill`: offers a card was taken from, topped up
   * from their decks only when the turn is finished (a new card turned up could not be taken back).
   */
  endOfTurn: { playerId: number; again: boolean; /** Waiting for the hero to finish the turn: claims are made, and cards may be discarded before drawing. */ confirm?: boolean; refill?: ('advanced' | 'spells')[]; /** Time Bending: no cards are drawn. */ noDraw?: boolean; /** The deck ran out in the draw, this many cards short: Long Night may go on with it (rules 7). */ owed?: number; /** No card was used this turn: one must be discarded before it ends (rules 8). */ owes?: boolean; /** The reward at the head was picked to come first (rules 8). */ picked?: boolean; /** The Source dice this turn used, as they last showed. They are rolled already, but nobody sees that until the turn passes (`shownDice`), so the end of the actions can still be taken back. */ dice?: { index: number; color: ManaColor }[] } | null;
  /** The Round is over and heroes with Banners on their Units may take them back, one after another, before the decks are shuffled (rules 8). */
  bannerQueue?: number[];
  coreRevealed: boolean;
  cityLevel: number;
  cityCount: number;
  /** Turn ends left once every city has fallen; null until then. */
  finalTurns: number | null;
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
  /**
   * Tiles left in the box at setup: once the deck is empty, exploring takes one of these at random (Countryside first,
   * then non-City Core), and only to fill a hole: a place with tiles on three or more sides.
   */
  spareTiles: { countryside: TileDef[]; core: TileDef[] };
}

export interface PlayerSetup {
  name: string;
  hero: string;
  controller: 'human' | 'ai';
}

export interface SetupOptions {
  /** The content set; the newest unless said otherwise. Older games are replayed with the set they began with. */
  rules?: number;
  seed: number;
  players: PlayerSetup[];
  totalRounds?: number;
  countrysideTiles?: number;
  /** Tiles laid face up beside the start tile during setup, taken from the top of the stack (default 2). */
  revealedTiles?: number;
  cityLevel?: number;
  cityTiles?: number;
  nonCityTiles?: number;
}
