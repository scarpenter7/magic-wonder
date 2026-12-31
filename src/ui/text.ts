import { SITE_INFO, TERRAIN_INFO } from './glossary';
import { enterWords } from './ruins';
import {
  BASIC_COLORS, WOUND,
  CARDS, ENEMY, RUIN, SKILL, SPELLS, TACTICS, UNIT, altarTribute, currentPlayerId, enemyAttack, lastTurn, levelFor, unitAbilitiesOf,
  type Action, type Effect, type GameState, type Hex, type Op, type Payment, type Player,
} from '../engine';

/** Everything the screen says in words: payments, effects, and what each action does. */

export const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- describing things in words

/** While the log's own words are made (`logText`), a Unit's name carries which Unit it is. */
let marking = false;
const unitName = (id: string | undefined, none = 'a Unit'): string => { const name = id && UNIT[id]?.name; return !name ? none : marking ? `{unit ${id}|${name}}` : name; };

export const ELEMENT = { physical: '', fire: 'Fire ', ice: 'Ice ', coldFire: 'Cold Fire ' } as const;

/**
 * What is paid, in words. Given the game, a Source die is named by the colour it shows: a gold die standing in
 * for blue is a different payment from the blue die, and the two must not read the same.
 */
export function payText(pay: Payment, s?: GameState): string {
  switch (pay.from) {
    case 'token': return `${pay.color} token`;
    case 'crystal': return `${pay.color} crystal`;
    case 'die': {
      const shown = s?.source[pay.index]?.color;
      return !shown ? `Source die as ${pay.as}` : shown === pay.as ? `${shown} Source die` : `${shown} Source die as ${pay.as}`;
    }
    case 'stolen': return `stolen die (${pay.as})`;
    case 'goldToken': return `gold token as ${pay.as}`;
    case 'blackToken': return 'black token';
    case 'blackDie': return 'black Source die';
  }
}

/** The mana itself, by its own colour: what Polarization turns into something else. */
function manaText(pay: Payment, s: GameState): string {
  switch (pay.from) {
    case 'token': return `${pay.color} token`;
    case 'crystal': return `${pay.color} crystal`;
    case 'die': case 'stolen': return `${s.source[pay.index]?.color ?? pay.as} ${pay.from === 'die' ? 'Source die' : 'stolen die'}`;
    case 'goldToken': return 'gold token';
    case 'blackToken': return 'black token';
    case 'blackDie': return 'black Source die';
  }
}

const SHRUG = (a: Record<string, number>): string =>
  a.fire > a.physical ? `ignore the next ${a.fire} damage to the hero from a Fire or Ice attack (${a.physical} from any other)`
  : `ignore the next ${a.physical} damage to the hero from a physical attack (${a.fire} from any other)`;
const FLIGHT = (f: { max: number; cost: string; assault?: boolean }): string =>
  f.cost === 'skill' ? 'fly to the next space for free, or two spaces for 2 Move, landing on a safe space; nobody is provoked'
  : f.cost === 'perSpace' ? `fly up to ${f.max} spaces for 1 Move each, landing on a safe space; nobody is provoked`
  : f.assault ? `go underground up to ${f.max} spaces (not through swamps or lakes) and come up inside a fortified site: an assault that ignores its walls, after which you withdraw to where you started`
  : `go underground up to ${f.max} spaces (not through swamps or lakes) to a safe space; nobody is provoked`;
const BANNER: Record<string, string> = {
  'banner-of-glory': 'Give it to a Unit: Armor +1 and +1 to its Attacks and Blocks; Fame +1 whenever it attacks or blocks',
  'banner-of-fear': 'Give it to a Unit: in the Block phase it may be spent to cancel one enemy attack, for Fame +1',
  'banner-of-protection': 'Give it to a Unit: Armor +1, and Fire and Ice Resistance',
  'banner-of-courage': 'Give it to a Unit: once a Round, outside combat, the Unit is made ready again',
};
/** What a Banner does for the Unit that carries it, for the Unit's own tooltip. */
export const bannerText = (id: string): string => (BANNER[id] ?? '').replace(/^Give it to a Unit: /, '');
const TIMES = ['', 'once', 'twice', 'three times'];
const TERRAIN_PLURAL: Record<string, string> = { plains: 'plains', hills: 'hills', forest: 'forests', wasteland: 'wastelands', desert: 'deserts', swamp: 'swamps', lake: 'lakes', mountain: 'mountains' };
/** Every terrain a hero can walk onto without help. */
const LAND = ['plains', 'hills', 'forest', 'wasteland', 'desert', 'swamp'];
const andList = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const terrainWords = (ts: string[]): string => (ts.length === LAND.length && LAND.every((t) => ts.includes(t)) ? 'all terrain' : andList(ts.map((t) => TERRAIN_PLURAL[t] ?? t)));

/**
 * What a terrain effect does, said in full: which terrains, and what they cost this turn. Never "cheaper terrain".
 * Path Finding: "all terrain costs 1 less (not below 2) this turn".
 */
export function terrainText(e: { set?: Partial<Record<string, number>>; reduce?: { terrains: string[]; by: number; min: number } }): string {
  const parts: string[] = [];
  if (e.set) {
    const byCost = new Map<number, string[]>();
    for (const [t, cost] of Object.entries(e.set)) if (cost !== undefined) byCost.set(cost, [...(byCost.get(cost) ?? []), t]);
    const lakes = 'lake' in e.set;
    for (const [cost, ts] of byCost) {
      if (ts.length === 1 && ts[0] === 'lake') { parts.push(`cross lakes for ${cost} Move`); continue; }
      const words = terrainWords(ts);
      parts.push(`${lakes && ts.includes('lake') ? 'cross lakes, and ' : ''}pay ${cost} Move for ${words}`);
    }
  }
  if (e.reduce) {
    const words = terrainWords(e.reduce.terrains);
    parts.push(`pay ${e.reduce.by} less for ${words} (not below ${e.reduce.min})`);
  }
  return `${parts.join('; ')} this turn`;
}


const UNLESS = (r?: 'fire' | 'ice'): string => (r ? ` (nothing to an enemy with ${cap(r)} Resistance)` : '');

export function opText(o: Op, s: GameState, p: Player): string {
  switch (o.op) {
    case 'pay': return `pay ${payText(o.payment, s)}`;
    case 'move': return `Move ${o.n}`;
    case 'influence': return `Influence ${o.n}`;
    case 'attack': return `${o.kind === 'melee' ? '' : cap(o.kind) + ' '}${ELEMENT[o.element]}Attack ${o.n}`;
    case 'block': return `${ELEMENT[o.element]}Block ${o.n}`;
    case 'draw': return `draw ${o.n}`;
    case 'heal': return `Heal ${o.n}${o.fame ? ', Fame +1 for each point spent' : ''}${!p.hand.includes(WOUND) && !p.units.some((u) => u.wounds > 0) && !p.healPoints ? ' (nothing to heal)' : ''}`;
    case 'reputation': return `Reputation ${o.n > 0 ? '+' : ''}${o.n}`;
    case 'fame': return `Fame +${o.n}`;
    case 'token': return `${o.color} mana token`;
    case 'specialToken': return `${o.color} mana token`;
    case 'crystal': return `${o.color} crystal`;
    case 'extraDie': return 'one more Source die this turn';
    case 'setDie': { const shown = s.source[o.index]?.color; return `set ${shown ? `the ${shown}` : 'a'} Source die to ${o.color} for 2 ${o.color} tokens`; }
    case 'dieCrystal': return `crystal from the ${s.source[o.index].color} die`;
    case 'discard': return `discard ${CARDS[p.hand[o.handIndex]]?.name ?? 'a card'}`;
    case 'again': return `${CARDS[o.card].name}'s effect ${o.left > 1 ? `${o.left} more times` : 'once more'}`;
    case 'swordSide': return `cards played sideways give Attack ${o.n} each until the fight ends`;
    case 'throwAway': return `throw away ${CARDS[p.hand[o.handIndex]]?.name ?? 'a card'}`;
    case 'playExtra': return `with ${CARDS[p.hand[o.handIndex]]?.name ?? 'another card'}`;
    case 'wound': return 'take a Wound';
    case 'rollWound': return 'roll for a Wound';
    case 'rollCrystals': return `roll ${o.n} dice for crystals`;
    case 'woundDraw': return 'discard a Wound, draw a card';
    case 'readyUnit': return `ready ${unitName(p.units[o.unit].id)}`;
    case 'healUnit': return `heal ${unitName(p.units[o.unit].id)}`;
    case 'terrain': return terrainText(o);
    case 'featureBlock': return '+1 per enemy feature';
    case 'blockFlag': return [o.ignoreSwift && 'ignores Swift', o.armor && (s.rules >= 7 ? `the enemy you block gets Armor ${o.armor}${UNLESS(o.resisted)}, even if the Block is too low` : `blocked enemy Armor ${o.armor}${UNLESS(o.resisted)}`), o.destroy && `destroys the blocked enemy${UNLESS(o.resisted)}`, o.fireAttack && `then Fire Attack ${o.fireAttack}`].filter(Boolean).join(', ');
    case 'wings': return 'while this fight lasts more enemies can be stopped, for 1 Move, then 2, and so on';
    case 'meltdown': return 'each other hero loses a crystal at random, or takes a Wound for having none; you may keep one crystal lost';
    case 'radiance': {
      const wounds = s.players.map((x) => (x.crystals[o.color] ? `${x.id === p.id ? 'you' : x.name} ${x.crystals[o.color]}` : '')).filter(Boolean);
      return `${o.color}: ${wounds.length ? `Wounds for its crystals (${wounds.join(', ')})` : 'nobody holds a crystal of it'}; then 2 ${o.color} crystals`;
    }
    case 'manaClaim': {
      const color = s.source[o.index]?.color ?? 'a';
      return `hold the ${color} die until the Round ends: ${o.burst ? `3 ${color} mana tokens now` : `1 ${color} mana token at the start of each of your later turns`}${o.curse ? `; the others take a Wound, once a turn, for using ${color} mana` : ''}`;
    }
    case 'mindRead': return `${o.color} crystal; each other hero discards a ${o.color} Spell or Action card from hand, or shows a hand with none${o.steal ? '; you may keep one Action card discarded' : ''}`;
    case 'spendUnit': return `spend ${s.players[o.player].name}'s ${unitName(s.players[o.player].units[o.unit]?.id, 'Unit')}`;
    case 'enemy': {
      const name = s.combat ? ENEMY[s.combat.enemies[o.target].enemyId].name : 'enemy';
      if (o.strike) return `Ranged Cold Fire Attack 1 on ${name}`;
      return `${name}: ${[o.noAttack && 'does not attack', o.attack && `attack ${o.attack > 0 ? '+' : ''}${o.attack}`, o.armor && `Armor ${o.armor}`, o.loseFort && 'loses fortification', o.loseRes && 'loses resistances', o.destroy && 'destroyed', o.loseAbility && `is no longer ${cap(o.loseAbility)}`, o.loseResist && `loses ${cap(o.loseResist)} Resistance`, o.element && `its attack becomes ${o.element === 'physical' ? 'physical' : ELEMENT[o.element].trim()}`, o.cumbersome && 'becomes Cumbersome'].filter(Boolean).join(', ')}`;
    }
    case 'tempo': return o.where === 'top' ? 'at end of turn it goes back on top of the deck' : 'at end of turn it goes under the deck';
    case 'crystalsReturn': return 'get back the crystals spent this turn, at its end';
    case 'agility': return o.ranged ? 'in a fight this turn, Move becomes Attack one for one, or Ranged Attack two for one' : 'in a fight this turn, Move becomes Attack one for one';
    case 'moveInCombat': return `Move ${o.n}, kept for this fight`;
    case 'diplomacy': return `Influence can be used as ${ELEMENT[o.element]}Block this turn`;
    case 'manaStorm': return 're-roll the Source; three more dice this turn, gold and black as any basic colour';
    case 'learning': return `once this turn: an Advanced Action from the offer for ${o.cost} Influence, to ${o.to === 'hand' ? 'hand' : 'the discard pile'}`;
    case 'ambush': return `your first Attack card of any kind gets +${o.attack}, or your first Block card +${o.block}, whichever you play first`;
    case 'endless': return `endless ${o.color} and black mana this turn; Fame +1 for each ${o.color} Spell cast`;
    case 'rollWounds': return `roll ${o.n === 1 ? 'a die' : `${o.n} dice`}: a Wound for each black or red`;
    case 'healDraw': return 'draw a card for each Wound healed from hand this turn';
    case 'daySight': return 'garrisons and ruins nearby are seen as by day';
    case 'blackAnytime': return 'use black mana as at night';
    case 'attacksBecome': return o.what === 'coldFire' ? 'all your attacks this combat are Cold Fire' : 'all your attacks this combat count as Siege too';
    case 'howl': return "until your next turn, the others' Units attack and block for 1 less";
    case 'flip': return `${SKILL[o.skill]?.name ?? 'the Skill'} is turned face down`;
    case 'unflip': return `turn ${SKILL[o.skill]?.name ?? 'the Skill'} face up again${o.action ? ' (this is the turn\'s action)' : ''}`;
    case 'ignoreReputation': return 'your Reputation is ignored this turn';
    case 'using': return o.kind === 'spell' ? `cast ${o.strong ? SPELLS.find((x) => x.id === o.id)?.nightName ?? CARDS[o.id].name : CARDS[o.id].name} from the offer` : `${unitName(o.id)} from the offer`;
    case 'playWound': return 'a Wound, played sideways';
    case 'polarize': return `${manaText(o.payment, s)} becomes ${o.to} mana`;
    case 'healingRitual': return `throw away ${o.n === 1 ? 'a Wound' : `${o.n} Wounds`}${o.to !== null ? `; ${o.n === 1 ? 'it goes' : 'one of them goes'} to ${s.players[o.to].name}` : ''}`;
    case 'manaExploit': return `${o.color} mana token; until your next turn the others take a Wound for using any other colour`;
    case 'unitBoost': return `the next Unit used gets Block +${o.block}, Attack +${o.attack} or Ranged Attack +${o.ranged}`;
    case 'weather': return 'until your next turn, terrain costs you 2 less Move and everyone else 1 more';
    case 'flight': return FLIGHT(o);
    case 'sourceFreeze': return 'the others lose their Source die until your next turn; then a crystal of a colour in the Source';
    case 'shrug': return SHRUG(o.amounts);
    case 'shapeshift': return 'the next Basic Action may give Move, Attack or Block in place of one another';
    case 'shifted': return 'shapeshifted';
    case 'vengeance': return "until your next turn, the others' enemies are 1 harder to block";
    case 'puppetKeep': return `keep the ${ENEMY[o.enemy].name} token`;
    case 'puppetUse': return `give up the ${ENEMY[o.enemy].name} token`;
    case 'chaos': return `marker to ${o.to}`;
    case 'manaSuppression': return 'until your next turn, the first basic mana each of the others uses in a turn costs one more of its colour';
    case 'cardAttackBonus': return `the next card that attacks gives +${s.combat?.phase === 'ranged' ? o.ranged : o.melee}`;
    case 'duel': return `duel ${s.combat ? ENEMY[s.combat.enemies[o.target].enemyId].name : 'an enemy'}: Attack 1 against it in the Attack phase, Fame +1 if it falls with no Unit's help`;
    case 'unitsBoost': return `Units get +${o.n} Attack and Block this combat and cannot be assigned damage`;
    case 'takeOffer': return `take ${CARDS[s.offers[o.which][o.index]]?.name ?? 'a card'} to ${o.to === 'hand' ? 'hand' : 'the discard pile'}`;
    case 'spaceBending': return 'this turn spaces two away count as next to you; nobody is provoked';
    case 'timeBending': return 'at end of turn: take back the cards played, draw nothing, and take another turn';
    case 'combatMove': return `spend ${o.n} Move left from before the fight`;
    case 'recruitFree': {
      const gone = o.disband !== undefined ? p.units[o.disband] : null;
      const state = gone ? [gone.wounds ? 'Wounded' : '', gone.spent ? 'spent' : '', gone.banner ? 'with its Banner' : ''].filter(Boolean).join(', ') : '';
      return `recruit ${unitName(s.offers.units[o.index], 'a Unit')} for free${o.bonds ? ' under Bonds of Loyalty' : ''}${gone ? `, disbanding ${unitName(gone.id)}${state ? ` (${state})` : ''}` : ''}`;
    }
    case 'undiscard': return `put ${CARDS[o.card].name} ${o.where === 'top' ? 'on top of' : 'under'} the deck`;
    case 'undiscardRandom': return `${o.n} random cards from the discard pile go ${o.where === 'top' ? 'on top of' : 'under'} the deck`;
    case 'handBonus': return `draw ${o.n} more at end of turn`;
    case 'banner': return `${unitName(p.units[o.unit].id)} carries it`;
    case 'bannerFlip': return 'by its Banner of Courage';
    case 'gloryAll': return 'give every Unit Armor +1 and +1 to Attacks and Blocks this turn; Fame +1 for each that attacks or blocks';
    case 'shedWounds': return 'throw away every Wound received this turn, at its end';
    case 'famePerEnemy': return 'Fame +1 for each enemy defeated this turn';
    case 'justice': return 'physical attacks count double in the Attack phase; enemies lose Physical Resistance';
    case 'enemies': return `target all enemies: ${[o.armor && `Armor ${o.armor}${o.fortifiedArmor ? ` (${o.fortifiedArmor} if fortified)` : ''}`, o.loseFort && 'lose fortification', o.loseRes && 'lose resistances'].filter(Boolean).join(', ')}${UNLESS(o.armor || o.loseFort || o.loseRes ? o.resisted : undefined)}${o.ignoreSiteFort ? '; walls ignored' : ''}`.replace('all enemies: ;', 'all enemies:');
    case 'unitsResistAll': return 'Units gain all resistances';
    case 'recruitBonus': return `${o.fame ? `Fame +${o.fame} and ` : ''}Reputation +${o.reputation} for each Unit recruited this turn`;
    case 'courtesy': return `Fame +1${o.reputation ? ' and Reputation +1' : ''} if you spend Influence at a site this turn`;
    case 'goldAnytime': return 'gold mana works at night';
    case 'moveBonus': return o.persistent ? '+1 Move from every other Move card' : '+1 Move from the next Move card';
    case 'harvest': return o.charges > 1 ? 'after each step, may discard a card for a crystal' : 'after one step, may discard a card for a crystal';
    case 'recruitDiscount': return `next Unit costs ${o.amount} less (Reputation ${o.reputation} if used)`;
    case 'terrainOnce': return `first space over ${o.min} Move costs ${o.by} less`;
    case 'noRecruit': return 'recruit no Units this turn';
    case 'sideways': return `the next card played sideways gives ${o.value}${o.colorValue ? `, or ${o.colorValue} if it is ${o.color}` : o.advancedValue ? `, or ${o.advancedValue} if it is an Advanced Action, Spell or Artifact` : o.noDiceValue ? `, or ${o.noDiceValue} if you use no Source die this turn` : ''}`;
  }
}

/**
 * The short forms used on a card in hand, where there is room for three lines: each still says what the effect
 * does. The full sentence shows when the card is pointed at. Null: the full text is short enough.
 */
function briefText(e: Effect): string | null {
  switch (e.kind) {
    case 'terrain': {
      const parts: string[] = [];
      if (e.set) {
        const byCost = new Map<number, string[]>();
        for (const [t, cost] of Object.entries(e.set)) if (cost !== undefined) byCost.set(cost, [...(byCost.get(cost) ?? []), t]);
        for (const [cost, ts] of byCost) parts.push(ts.length === 1 && ts[0] === 'lake' ? `cross lakes for ${cost} Move` : `pay ${cost} Move for ${terrainWords(ts).replace(' and ', ', ')}${ts.includes('lake') ? ' (lakes crossable)' : ''}`);
      }
      if (e.reduce) parts.push(`pay ${e.reduce.by} less Move for ${terrainWords(e.reduce.terrains).replace(' and ', ', ')}${e.reduce.min > 0 ? ` (min ${e.reduce.min})` : ''}`);
      return parts.join('; ');
    }
    case 'setDieForTokens': return "set a Source die to any colour but gold: gain 2 tokens of it";
    case 'boost': return `play another Action card's strong effect free, +${e.bonus}`;
    case 'featureBlock': return `Ice Block ${e.amount}, +1 per ability, resistance and element of the enemy`;
    case 'courtesy': return `gain Fame +1${e.reputation ? ', Reputation +1' : ''} if you spend Influence at a site`;
    case 'recruitBonus': return `gain ${e.fame ? 'Fame and ' : ''}Reputation +1 per Unit recruited`;
    case 'dieCrystal': return "gain a crystal of a Source die's colour, then re-roll that die";
    case 'rollCrystals': return `roll ${e.rolls} dice: crystals of their colours (gold any, black Fame +1)`;
    case 'rollWound': return 'roll a die: Wound on red or black';
    case 'terrainChoice': return `pick a terrain: −${e.by} Move (min ${e.min})`;
    case 'terrainOnce': return `pay ${e.by} less for the first space over ${e.min} Move`;
    case 'unitsResistAll': return 'give all your Units every Resistance this turn';
    case 'crystalOwned': return 'gain a crystal of a colour you have';
    case 'lakes': return `pay ${e.color}: lakes cost ${e.cost} Move`;
    // G58: "an Action card", never "an Action", and a verb first, in room for three lines.
    case 'decompose': return e.others ? 'Throw away an Action card: a crystal of each other colour' : 'Throw away an Action card: 2 crystals of its colour';
    case 'multiply': return `throw away an Action card: its ${e.strong ? 'strong' : 'basic'} effect ×${e.times}${e.strong ? ', free' : ''}`;
    // The full text, shown on pointing, says where the card goes (the discard pile, or the hand).
    case 'gainFromOffer': return e.cost === 'mana' ? null : e.which === 'advanced' ? 'throw away an Action card: Advanced Action, same colour' : `throw away an Action card: Spell of its colour${e.crystal ? ' + crystal' : ''}`;
    case 'manaStorm': return 're-roll the Source; 3 more dice, gold and black as any colour';
    case 'ambush': return `add +${e.attack} to your first Attack card of any kind or +${e.block} to your first Block card, whichever you play first`;
    default: return null;
  }
}

/** Armor taken off an enemy, as the card says it: "Armor -3 (-6 if fortified; not below 1)". */
const lessArmor = (armor: number, fortified?: number): string => (armor < 0 ? `Armor ${armor} (${fortified ? `${fortified} if fortified; ` : ''}not below 1)` : `Armor ${armor > 0 ? '+' : ''}${armor}`);
/** A card effect in a few words, for the card faces, starting with what you do (G58). `brief`: the shorter forms for a card in hand. */
export const effectText = (e: Effect, brief = false): string => { const t = effectWords(e, brief); return t.charAt(0).toUpperCase() + t.slice(1); };
/** The words of a card effect, as they run on inside a sentence. */
function effectWords(e: Effect, brief = false): string {
  if (brief) { const short = briefText(e); if (short !== null) return short; }
  switch (e.kind) {
    case 'move': return `Move ${e.amount}`;
    case 'influence': return `Influence ${e.amount}`;
    case 'attack': return `${e.siege ? 'Siege ' : e.ranged ? 'Ranged ' : ''}${ELEMENT[e.element ?? 'physical']}Attack ${e.amount}`;
    case 'block': return `${ELEMENT[e.element ?? 'physical']}Block ${e.amount}`;
    case 'heal': return `Heal ${e.amount}${e.forest ? ` (${e.forest} in forest)` : ''}${e.fame ? '; Fame +1 for each point of it spent' : ''}${e.draw ? '; draw a card for each Wound healed from hand this turn' : ''}`;
    case 'draw': return `draw ${e.amount}`;
    case 'reputation': return `Reputation ${e.amount}`;
    case 'fame': return `Fame +${e.amount}`;
    case 'gainToken': return e.colors.length > 2 ? `gain a ${e.colors.join('/')} mana token` : `gain a ${e.colors.join(' or ')} mana token`;
    case 'gainCrystal': return `gain a ${e.color} crystal`;
    case 'specialToken': return `gain a ${e.color} mana token`;
    case 'tokens': return e.any ? `gain ${e.count} mana tokens of any colours, gold and black too` : `gain ${e.count} mana tokens of any colours`;
    case 'crystallize': return e.free ? 'gain a crystal of any colour' : 'pay one mana to gain a crystal of its colour';
    case 'crystalOwned': return 'gain a crystal of a colour you already have a crystal of';
    case 'extraDie': return 'use one more Source die';
    case 'setDieForTokens': return 'take a Source die and turn it to any colour but gold (black only where black mana works): 2 mana tokens of that colour; it is not re-rolled when it goes back';
    case 'discardFor': return `discard a card: Move, Influence, Attack or Block ${e.amount}`;
    case 'boost': return `play another Action card's strong effect for free, with +${e.bonus} to its Move, Influence, Attack or Block`;
    case 'featureBlock': return `Ice Block ${e.amount}, +1 for each ability, resistance and attack element of the enemy blocked`;
    case 'courtesy': return `gain Fame +1${e.reputation ? ' and Reputation +1' : ''} if you spend Influence at a site this turn`;
    case 'byTime': return !effectWords(e.day, brief) ? `${effectWords(e.night, brief)}, at night only` : !effectWords(e.night, brief) ? `${effectWords(e.day, brief)}, by day only` : `${effectWords(e.day, brief)} by day, ${effectWords(e.night, brief)} at night`;
    case 'takeWound': return 'take a Wound';
    case 'terrain': return terrainText(e);
    case 'payFor': {
      // A payment that asks for a second one (Altem Mages: blue, then red) is said as one: "blue and red: ...".
      const flat = (opts: Partial<Record<string, Effect>>, paid: string[]): string[] => Object.entries(opts).flatMap(([c, x]) =>
        x!.kind === 'payFor' ? flat(x!.options, [...paid, c]) : [`${andList([...paid, c])} for ${effectWords(x!, brief)}`]);
      return `pay mana: ${flat(e.options, []).join('; ')}`;
    }
    case 'readyUnit': return `ready a Unit up to level ${e.maxLevel}`;
    case 'healUnit': return 'heal a Unit';
    // (Sam, 2026-12-06: the card says everything. Armor taken off never goes below 1, a fortified enemy may lose more,
    // an enemy can be destroyed outright only in the Attack phase, and In Need counts the Wounds on Units too.)
    case 'enemy': return `target one ${e.unfortifiedOnly ? 'unfortified ' : ''}enemy: ${[e.noAttack && 'no attack this combat', e.loseResist && `loses ${cap(e.loseResist)} Resistance`, e.attack && `attack ${e.attack > 0 ? '+' : ''}${e.attack}`, e.armor && lessArmor(e.armor, e.fortifiedArmor), e.armorPerResistance && 'Armor -1 per resistance (not below 1)', e.loseFort && 'no fortification', e.loseRes && 'no resistances', e.destroy && 'destroyed (Attack phase only)'].filter(Boolean).join(', ')}`;
    case 'enemies': return `target all enemies: ${[e.armor && lessArmor(e.armor, e.fortifiedArmor), e.loseFort && 'no fortification', e.loseRes && 'no resistances', e.ignoreSiteFort && 'ignore the walls of the site this turn'].filter(Boolean).join(', ')}`;
    case 'influencePerWound': return `Influence ${e.base}, +${e.per} per Wound in your hand or on your Units`;
    case 'perEnemy': return `${effectWords(e.effect, brief)}, +${e.bonus} per enemy`;
    case 'rollWound': return 'roll a mana die: a Wound if it shows red or black';
    case 'rollCrystals': return `roll a mana die ${e.rolls === 2 ? 'twice' : `${e.rolls} times`}: a crystal of each basic colour rolled, one of your choice for gold, Fame +1 for black`;
    case 'decompose': return e.others ? "throw away an Action card from your hand: gain a crystal of each of the three colours other than that card's" : "throw away an Action card from your hand: gain 2 crystals of that card's colour";
    case 'dieCrystal': return 'gain a crystal of the colour of one basic-colour Source die, then re-roll that die';
    case 'blockFlag': return [e.ignoreSwift && 'ignores Swift', e.armor && `the enemy you block gets ${lessArmor(e.armor)}, even if the Block is too low`, e.destroy && 'destroys the blocked enemy', e.fireAttack && `then Fire Attack ${e.fireAttack}`].filter(Boolean).join(', ');
    case 'unitsResistAll': return 'give all your Units Physical, Fire and Ice Resistance this turn';
    case 'recruitBonus': return `gain ${e.fame ? 'Fame +1 and ' : ''}Reputation +1 for each Unit recruited this turn`;
    case 'moveByUnits': return `Move 1 per ready Unit (max ${e.max})`;
    case 'influencePerCrystalColor': return 'Influence 1 per crystal colour';
    case 'woundDraw': return 'discard a Wound, draw';
    case 'ifLeastFame': return `${effectWords(e.effect, brief)}, if you are last in Fame`;
    case 'goldAnytime': return 'use gold mana at night too';
    case 'moveBonus': return e.persistent ? 'add +1 to every other Move card' : 'add +1 to the next Move card';
    case 'harvest': return e.charges > 1 ? 'discard a card for a crystal of its colour after any space moved, as often as you like' : 'discard a card for a crystal of its colour after moving a space, once';
    case 'coercion': return 'Influence 6, Reputation -1; may ready level I-II Units for 2 Influence per level';
    case 'recruitDiscount': return `pay ${e.amount} less for the next Unit (Reputation ${e.reputation} if used)`;
    case 'landBlock': return "Block equal to your space's Move cost (Fire by day, Ice at night)";
    case 'terrainOnce': return `pay ${e.by} less for the first space you enter this turn that costs more than ${e.min} Move`;
    case 'terrainChoice': return `pick a terrain: it costs ${e.by} less this turn (not below ${e.min})`;
    case 'noRecruit': return 'recruit no Units this turn';
    case 'sideways': return e.perEmptyCommand ? `play the next card sideways for +${e.value}, and 1 more for each Command token with no Unit` : e.colorValue ? `play the next card sideways for +${e.value}, or +${e.colorValue} if it is an Action card or Spell of that colour` : 'play the next card sideways for more';
    case 'woundSideways': return `play one Wound sideways, for ${e.value}`;
    case 'invocation': return 'discard a Wound for a red or black mana token, or another card for a white or green one';
    case 'polarize': return 'turn one mana into its opposite colour (red and blue, green and white); by day black can become any basic colour, at night gold can become black';
    case 'healingRitual': return 'throw away up to 2 Wounds from hand, outside combat; one of them goes to the nearest hero';
    case 'manaExploit': return 'gain a mana token of any colour but gold; until your next turn the others take a Wound for using any other colour, once for each colour';
    case 'unitBoost': return `give the next Unit used Block +${e.block}, Attack +${e.attack} or Ranged Attack +${e.ranged}`;
    case 'passive': return 'always in effect';
    case 'weather': return 'pay 2 less Move for terrain until your next turn (never under 1), while everyone else pays 1 more (never over 5)';
    case 'flight': return FLIGHT(e);
    case 'sourceFreeze': return 'stop the others taking their Source die until your next turn; then gain a crystal of a basic colour showing in the Source';
    case 'shrug': return SHRUG(e.amounts);
    case 'shapeshift': return 'turn the Move, Attack or Block of one Basic Action card into one of the other two';
    case 'vengeance': return "target one enemy: attack -1 and Cumbersome; until your next turn the others' enemies are 1 harder to block";
    case 'puppet': return 'keep the token of an enemy defeated this turn; or give up a kept token for Attack of half its attack or Block of half its Armor';
    case 'chaos': return 'turn the marker one colour on: blue Block 3, green Move 1, black Ranged Cold Fire Attack 1, white Influence 2, red Attack 2, gold any of these';
    case 'manaSuppression': return 'make the first basic mana each of the others uses in a turn cost one more of its colour, until your next turn; then gain a crystal of one of those colours';
    case 'cardAttackBonus': return `add +${e.ranged} to the next card that attacks in the Ranged and Siege phase, or +${e.melee} in the Attack phase`;
    case 'knowPrey': return 'target one enemy: ignore one of its abilities or resistances, or take one element out of its attack';
    case 'duel': return 'Block 1 against one enemy, then Attack 1 against it in the Attack phase; Fame +1 if it falls with no help from a Unit';
    case 'unitsBoost': return `give your Units +${e.amount} Attack and Block this combat, at the start of a fight; they cannot be assigned damage`;
    case 'multiply': return `throw away another Action card from your hand and use its ${e.strong ? 'strong' : 'basic'} effect ${TIMES[e.times] ?? `${e.times} times`}${e.strong ? ', for free' : ''}`;
    case 'offerSpell': return 'discard a card: cast a Spell of its colour from the offer, paying for it as usual; it stays in the offer';
    case 'gainFromOffer': {
      const what = e.which === 'advanced' ? 'an Advanced Action' : 'a Spell';
      const where = e.to === 'hand' ? 'hand' : 'the discard pile';
      return e.cost === 'mana' ? `pay a mana: take ${what} of that colour from the offer to ${where}`
        : `throw away an Action card from your hand: take ${what} of that card's colour from the offer to ${where}${e.crystal ? ', and gain a crystal of that colour' : ''}`;
    }
    case 'spaceBending': return 'treat spaces two away as next to you this turn, for moving and exploring; no enemy is provoked';
    case 'timeBending': return 'set this aside for the Round; at end of turn take back the other cards played, draw nothing, and take another turn';
    case 'wingsOfNight': return 'stop one enemy attacking; further enemies can be stopped for Move kept from before the fight or played in it: 1 for the second, 2 for the third, and so on';
    case 'meltdown': return 'make each other hero lose a crystal at random, or take a Wound for having none; you may keep one of the crystals lost';
    case 'radiance': return 'name a basic colour: every hero, you too, takes a Wound for each crystal of it they hold; then gain 2 crystals of it';
    case 'manaClaim': return `hold a basic-colour die from the Source until the Round ends: 3 mana tokens of its colour now, or 1 at the start of each of your later turns${e.curse ? '; until then each other hero takes a Wound, once a turn, for using mana of that colour' : ''}`;
    case 'mindRead': return `name a colour and gain a crystal of it; each other hero discards a Spell or Action card of that colour from hand, or shows a hand with none${e.steal ? '; you may take one Action card discarded this way into your hand, for good' : ''}`;
    case 'energyFlow': return `ready one of your spent Units${e.heal ? ' and heal it' : ''}; then you may spend one Unit of level ${e.maxLevel === 2 ? 'I or II' : 'III or less'} of each other hero`;
    case 'offerUnitAbility': return 'use one ability of a Unit in the offer';
    case 'freeRecruit': return 'recruit one Unit from the offer for free';
    case 'meditation': return `put ${e.choose ? 'two cards of your choice' : 'two random cards'} from the discard pile on top of or under the deck; draw 2 more at end of turn`;
    case 'banner': return BANNER[e.card] ?? 'give it to a Unit';
    case 'gloryAll': return 'give every Unit Armor +1 and +1 to Attacks and Blocks this turn; Fame +1 for each that attacks or blocks';
    case 'enemiesNoAttack': return `stop up to ${e.max} enemies attacking this combat`;
    case 'shedWounds': return 'throw away every Wound received this turn, at its end';
    case 'readyAll': return 'ready all your Units, outside combat';
    case 'swordDiscard': return `cards played sideways give Attack ${e.amount} each until the fight ends; Fame +1 for each enemy defeated this turn`;
    case 'swordStrong': return "double your physical attacks in the Attack phase and take away enemies' Physical Resistance; Fame +1 for each enemy defeated this turn";
    case 'tempo': return e.where === 'top' ? 'put it back on top of the deck at end of turn, if you like' : 'put it under the deck at end of turn, if you like';
    case 'crystalsReturn': return 'get back the crystals spent this turn, at its end';
    case 'agility': return `Move ${e.amount}; in a fight this turn Move can be spent as Attack, one for one${e.ranged ? ', or as Ranged Attack, two for one' : ''}`;
    case 'lakes': return `pay ${e.color} mana: lakes can be crossed for ${e.cost} Move this turn`;
    case 'diplomacy': return `Influence ${e.amount}; Influence can be used as ${e.elements.map((x) => (x === 'physical' ? 'Block' : `${ELEMENT[x]}Block`)).join(' or ')} this turn`;
    case 'manaStorm': return 're-roll the Source; use three more dice this turn, gold and black as any basic colour';
    case 'learning': return `pay ${e.cost} Influence, once this turn, for an Advanced Action from the offer, to ${e.to === 'hand' ? 'hand' : 'the discard pile'}`;
    case 'ambush': return `add +${e.attack} to your first Attack card this turn or +${e.block} to your first Block card, whichever you play first; the bonus is of that card's own kind (Ranged, Siege, Fire, Ice or Cold Fire); a card played sideways as Attack or Block counts, Units and Skills do not`;
    case 'readyLevels': return `ready Units worth up to ${e.levels} levels${e.forest ? ` (${e.forest} in forest)` : ''}`;
    case 'endless': return `use endless ${e.color} and black mana this turn; Fame +1 for each ${e.color} Spell cast`;
    case 'horn': return `Siege Attack ${e.amount}, and up to ${e.extra} more: roll a die for each extra point, a Wound for each black or red`;
    case 'daySight': return 'see garrisons and ruins as by day';
    case 'blackAnytime': return 'use black mana as at night';
    case 'attacksBecome': return e.what === 'coldFire' ? 'make all your attacks this combat Cold Fire' : 'count all your attacks this combat as Siege too';
    case 'howl': return "weaken the others' Units by 1 in attack and block until your next turn";
    case 'flipSelf': return 'this Skill stays face down until a turn spent resting';
    case 'ignoreReputation': return 'turn this face down to ignore your Reputation this turn; a green mana turns it back';
    case 'beguile': return 'Influence 3; 2 at a fortified site; 4 at a magical glade';
    case 'forked': return `Ranged Cold Fire Attack 1 against each of up to ${e.max} enemies`;
    case 'choice': {
      // "This, or the same with something more": said once, with the something more after it.
      const [plain, more] = e.options;
      if (e.options.length === 2 && more.kind === 'all' && more.effects[0]?.kind === 'tempo') return `${effectWords(plain, brief)}; ${effectWords(more.effects[0], brief)}`;
      const texts = e.options.map((x) => effectWords(x, brief));
      // A choice between something and nothing is something one may do.
      if (texts.some((t) => !t)) return `may ${texts.filter(Boolean).join(' or ')}`;
      return texts.join(' or ');
    }
    case 'all': {
      const texts = e.effects.map((x) => effectWords(x, brief)).filter(Boolean);
      // What one may do comes after what the card does anyway.
      const ordered = [...texts.filter((t) => !t.startsWith('may ')), ...texts.filter((t) => t.startsWith('may '))];
      // The same thing more than once is said once, with how many times.
      const merged: string[] = [];
      for (const t of ordered) {
        const last = merged[merged.length - 1];
        const m = last?.match(/^(.*) ×(\d+)$/);
        if (last === t) merged[merged.length - 1] = `${t} ×2`;
        else if (m && m[1] === t) merged[merged.length - 1] = `${t} ×${Number(m[2]) + 1}`;
        else merged.push(t);
      }
      // A part that holds commas of its own is set off with semicolons, so the list still reads.
      return merged.map((t, i) => (i === 0 ? t : `${t.includes(',') || merged[i - 1].includes(',') ? '; ' : ', '}${t}`)).join('');
    }
    case 'unimplemented': return 'not in the game yet';
  }
}

/**
 * The hero as the next step of a play finds them: a card played along (Concentration), discarded (Improvisation) or
 * thrown away leaves the hand, and the steps after it count their cards in the hand without it, as the game does.
 */
export function afterOp(o: Op, p: Player): Player {
  return o.op === 'playExtra' || o.op === 'discard' || o.op === 'throwAway' ? { ...p, hand: p.hand.filter((_, i) => i !== o.handIndex) } : p;
}

export const opsText = (ops: Op[], s: GameState, p: Player): string => {
  const out: string[] = [];
  for (const o of ops) {
    out.push(opText(o, s, p));
    p = afterOp(o, p);
  }
  return out.filter(Boolean).join(', ') || 'no effect';
};

export const MODE = { basic: 'Basic', strong: 'Strong', sidewaysMove: 'Sideways', sidewaysInfluence: 'Sideways', sidewaysAttack: 'Sideways', sidewaysBlock: 'Sideways' } as const;

/**
 * The step that ends a hero's actions, named by what it begins (Sam, 2026-12-06): "End turn" is only ever the last
 * click, the one that passes play. So where a reward or a Level is due, the button claims it; where cards may be
 * discarded before drawing, it finishes the actions; and it is "End turn" itself only when nothing comes between.
 */
export function endTurnWords(s: GameState): string {
  const p = s.players[currentPlayerId(s) ?? -1];
  if (!p) return 'End turn';
  const rewards = p.rewards.length;
  let levels = 0;
  for (let level = p.level + 1; level <= levelFor(p.fame); level++) if (level % 2 === 0) levels++;
  const claim = `Claim your reward${rewards > 1 ? 's' : ''}`;
  if (rewards && levels) return `${claim} and level up`;
  if (rewards) return claim;
  if (levels) return 'Level up';
  // (No discarding before the draw on a last turn of the Round or the game: nothing drawn then could be played.)
  if (!p.timeBending && !lastTurn(s) && p.hand.some((id) => id !== WOUND)) return 'Finish actions';
  return 'End turn';
}

/** The rewards of the end of a turn, one by one. */
export const REWARD_NAME: Record<Player['pending'][number]['kind'], string> = { spell: 'Spell', artifact: 'Artifact', advancedAction: 'Advanced Action', unit: 'Unit', crystal: 'crystal', levelUp: 'level-up' };

/** With "a" or "an" where the name of one thing takes it: "a forest", "an ...", but "hills", "spawning grounds". */
const oneOf = (name: string): string => (/s$/.test(name) ? name : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`);
/**
 * A space of the map by what is seen on it, as the game names it elsewhere: its terrain and its site, "a forest with a
 * monster den" (Sam, 2026-12-28: the log gave coordinates nobody can read). Its tokens are left out: one may still be
 * face down.
 */
export function placeWords(h: Hex | undefined): string {
  if (!h) return 'another space';
  const land = oneOf(TERRAIN_INFO[h.terrain].name.toLowerCase());
  if (!h.site) return land;
  const site = SITE_INFO[h.site].name.toLowerCase();
  const named = h.site === 'city' && h.color ? `the ${h.color} city` : h.site === 'mine' && h.color ? oneOf(`${h.color} ${site}`) : oneOf(h.burned ? `burned ${site}` : site);
  return `${land} with ${named}`;
}

/**
 * What an action is called in the log: as `actionText`, but a card played is always named, with how it was played (Sam,
 * 2026-12-28: "the logs should show every single card played"): "Tranquility (basic): Heal 1", "March (sideways): Move 1".
 * The space a hero moves to is marked as a place, "{q,r|its name}", which the log shows as a link to it: the name is
 * kept with it, as the space was then. Units are marked too, "{unit id|name}", since some enemies have the same names.
 */
export function logText(a: Action, s: GameState): string {
  marking = true;
  let text: string;
  try { text = actionText(a, s); } finally { marking = false; }
  if (a.type === 'move') return text.replace(/ to .*$/, ` to {${a.q},${a.r}|${placeWords(s.hexes[`${a.q},${a.r}`])}}`);
  if (a.type !== 'playCard') return text;
  const id = s.players[currentPlayerId(s)!].hand[a.handIndex];
  // By night's name when a Spell is cast by its strong effect, as on the card.
  const name = (a.mode === 'strong' && SPELLS.find((x) => x.id === id)?.nightName) || CARDS[id].name;
  const how = MODE[a.mode];
  return `${name} (${how.toLowerCase()})${text.slice(how.length)}`;
}

/** Every name a card goes by, a Spell's two included, and the Units whose names no enemy shares: which card it is. */
const CARD_NAMED = new Map<string, { card: string } | { unit: string }>([
  ...Object.values(UNIT).filter((u) => !Object.values(ENEMY).some((e) => e.name === u.name)).map((u) => [u.name, { unit: u.id }] as const),
  ...Object.entries(CARDS).filter(([id]) => id !== WOUND).map(([id, c]) => [c.name, { card: id }] as const),
  ...SPELLS.map((x) => [x.nightName, { card: x.id }] as const),
]);
const plainRe = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Skills and the like whose names hold a card's name ("Forward March"): they are passed over whole. */
const NOT_CARDS = [...Object.values(SKILL), ...TACTICS.day, ...TACTICS.night, ...Object.values(ENEMY)].map((x) => x.name).filter((n) => !CARD_NAMED.has(n) && [...CARD_NAMED.keys()].some((c) => n.includes(c)));
const ANY_CARD = [...CARD_NAMED.keys(), ...NOT_CARDS].sort((a, b) => b.length - a.length).map(plainRe).join('|');
/** What the log makes something of: a marked place or Unit, the coordinates that lines kept from before end in, a card's name. */
const LOG_NAMES = new RegExp(`\\{(-?\\d+,-?\\d+)\\|([^{}]*)\\}|\\{unit ([\\w-]+)\\|([^{}]*)\\}|(?<=\\b(?:Move|Fly) to )(-?\\d+,-?\\d+)$|(?<![\\w-])(${ANY_CARD})(?![\\w-])`, 'g');

/** A piece of a log line: plain words, the name of a space (`at`: which one), or that of a card or a Unit. */
export interface LogPart { text: string; at?: string; card?: string; unit?: string }
/** A log line in its pieces. A line kept from before places had names, "Move to 3,-4", is given one from the map. */
export function logParts(said: string, s: GameState): LogPart[] {
  const out: LogPart[] = [];
  let from = 0;
  for (const m of said.matchAll(LOG_NAMES)) {
    const [all, marked, place, unit, unitCalled, coords, called] = m;
    // (A hero may be named as a card is.)
    if (called && (!CARD_NAMED.has(called) || s.players.some((p) => p.name === called))) continue;
    if (m.index > from) out.push({ text: said.slice(from, m.index) });
    from = m.index + all.length;
    const at = marked ?? coords;
    // (A space that is not on the map shown has a name, and nowhere to lead.)
    if (at) out.push({ text: place ?? placeWords(s.hexes[at]), ...(s.hexes[at] ? { at } : {}) });
    else if (unit) out.push(UNIT[unit] ? { text: unitCalled, unit } : { text: unitCalled });
    else out.push({ text: called, ...CARD_NAMED.get(called)! });
  }
  if (from < said.length) out.push({ text: said.slice(from) });
  return out;
}
/** A log line in plain words. */
export const logWords = (said: string, s: GameState): string => logParts(said, s).map((x) => x.text).join('');

export function actionText(a: Action, s: GameState): string {
  const p = s.players[currentPlayerId(s)!];
  const c = s.combat;
  const enemyName = (i: number) => ENEMY[c!.enemies[i].enemyId].name;
  switch (a.type) {
    case 'chooseTactic': { const t = TACTICS[s.time].find((x) => x.number === a.tactic)!; return `Tactic ${t.number}: ${t.name} — ${t.effect}`; }
    case 'playCard': return `${MODE[a.mode]}: ${opsText(a.ops, s, { ...p, hand: p.hand.filter((_, i) => i !== a.handIndex) })}`;
    case 'rest': return `Rest (discard ${CARDS[p.hand[a.handIndex]].name} and all Wounds in hand)`;
    case 'slowRecovery': return 'Slow recovery (discard one Wound)';
    case 'move': return `${a.fly ? 'Fly' : 'Move'} to ${placeWords(s.hexes[`${a.q},${a.r}`])}`;
    case 'again': return `${CARDS[p.again!.card].name}: ${opsText(a.ops, s, p)}`;
    case 'agility': return a.to === 'melee' ? `Agility: spend ${c!.moveLeft} Move as Attack ${c!.moveLeft}` : `Agility: spend ${c!.moveLeft - (c!.moveLeft % 2)} Move as Ranged Attack ${Math.floor(c!.moveLeft / 2)}`;
    case 'wings': return `Wings of Night: ${enemyName(a.target)} does not attack (${c!.wings} Move)`;
    case 'yield': return `${s.mindRead!.steal ? 'Mind Steal' : 'Mind Read'}: give up ${CARDS[p.hand[a.handIndex]].name}`;
    case 'mindSteal': {
      const d = a.index >= 0 ? s.mindRead!.discarded[a.index] : null;
      return d ? `Mind Steal: take ${CARDS[d.card].name} from ${s.players[d.player].name}` : 'Mind Steal: take nothing';
    }
    case 'parley': return `Diplomacy: spend ${c!.influenceLeft} Influence as ${ELEMENT[p.diplomacy ?? 'physical']}Block ${c!.influenceLeft}`;
    case 'cumber': return `Slow ${enemyName(a.target)}: its attack drops by ${Math.min(p.movePoints, enemyAttack(c!.enemies[a.target])?.value ?? 0)} for the Move spent`;
    case 'shortBlock': return `Ice Shield on ${enemyName(a.target)}: Armor ${c!.blockExtras.reduce((n, x) => n + (x.armor ?? 0), 0)}, though the Block is too low to stop its attack`;
    case 'explore': return 'Explore a new tile';
    case 'challenge': return `Challenge ${a.targets.map((k) => ENEMY[s.hexes[k].enemy!].name).join(' and ')}`;
    case 'attack': return `Defeat ${a.targets.map(enemyName).join(' and ')}`; // offered only when the Attack gathered is enough (Sam, 2026-12-06)
    case 'block': return `Block ${enemyName(a.target)}`;
    case 'assignDamage': return a.to < 0 ? `Hero takes the damage (${c!.damage!.remaining})` : `${unitName(p.units[a.to].id)} take the damage`;
    case 'nextAttack': return `${enemyName(a.target)} deals its damage first`;
    case 'endPhase': return c!.phase === 'attack' ? 'End combat' : `End ${c!.phase} phase`;
    case 'enterSite': {
      const h = s.hexes[`${p.q},${p.r}`];
      // At ruins the button names what it starts (G40).
      const words = h.site === 'ruins' && h.ruin ? enterWords(h.ruin.revealed ? RUIN[h.ruin.token] : null) : `Enter the ${h.site === 'spawningGrounds' ? 'spawning grounds' : h.site}`;
      // An altar says what mana it takes, since the hero chooses (rules 8).
      const pays = a.pays ?? (s.rules >= 8 ? altarTribute(s, p) : null);
      if (!pays) return words;
      const each = [...new Set(pays.map((x) => payText(x, s)))].map((t) => { const n = pays.filter((x) => payText(x, s) === t).length; return n > 1 ? `${n} ${t.replace(/^(\S+ \S+)/, '$1s')}` : t; });
      return `${words}: ${each.join(' + ')}`;
    }
    case 'burnMonastery': return 'Burn the monastery (Reputation -3)';
    case 'buyHealing': return 'Buy 1 Healing';
    case 'plunder': return 'Plunder the village (draw 2, Reputation -1)';
    case 'chooseCrystal': return `Take a ${a.color} crystal`;
    case 'useUnit': return `${unitName(p.units[a.unit].id)}: ${opsText(a.ops, s, p)}${unitAbilitiesOf(s, p.units[a.unit].id)[a.ability]?.woundsSelf ? ' (this Unit is wounded)' : ''}`;
    case 'useSkill': return `${SKILL[a.skill].name}: ${opsText(a.ops, s, p)}`;
    case 'healUnit': return `Heal ${unitName(p.units[a.unit].id)}`;
    case 'healWound': return 'Heal a Wound in your hand';
    case 'harvest': return `Savage Harvesting: discard ${CARDS[p.hand[a.handIndex]].name} for a ${CARDS[p.hand[a.handIndex]].color} crystal`;
    case 'recruit': return `Recruit ${unitName(s.offers.units[a.index])} (${a.bonds ? Math.max(0, UNIT[s.offers.units[a.index]].cost - 5) : UNIT[s.offers.units[a.index]].cost})${a.bonds ? ' under Bonds of Loyalty' : ''}${a.disband !== undefined ? `, disbanding ${unitName(p.units[a.disband].id)}` : ''}`;
    case 'buy': return a.item === 'artifact' ? 'Buy an Artifact (12)' : a.item === 'spell' ? `Buy ${CARDS[s.offers.spells[a.index!]].name} (7 + ${payText(a.payment!)}${a.tax ? ` + ${payText(a.tax)}` : ''})` : a.monastery ? `Learn ${CARDS[s.offers.monastery![a.index!]].name} at the monastery (6)` : a.index === -1 ? 'Buy the top card of the Advanced Action deck, unseen (6)' : a.learn ? `Learning: take ${CARDS[s.offers.advanced[a.index!]].name} (${p.learning?.cost ?? 6} Influence)` : `Buy ${CARDS[s.offers.advanced[a.index!]].name} (6)`;
    case 'claim': {
      const head = p.pending[0];
      if (a.index < 0 && !a.skill) return 'Take nothing';
      if (head.kind === 'artifact') return `Keep ${CARDS[head.options![a.index]].name}`;
      if (head.kind === 'crystal') return `Take a ${BASIC_COLORS[a.index]} crystal`;
      if (head.kind === 'spell') return `Take ${CARDS[s.offers.spells[a.index]].name}`;
      if (head.kind === 'advancedAction') return `Take ${CARDS[s.offers.advanced[a.index]].name}`;
      if (head.kind === 'unit') return `Take ${unitName(s.offers.units[a.index])}${a.bonds ? ' under Bonds of Loyalty' : ''}${a.disband !== undefined ? `, disbanding ${unitName(p.units[a.disband].id)}` : ''}`;
      return `Level up: ${a.skill ? SKILL[a.skill].name : 'no Skill'}${a.index >= 0 ? ` + ${CARDS[s.offers.advanced[a.index]].name}` : ''}`;
    }
    case 'rewardFirst': return `Claim the ${REWARD_NAME[p.pending[a.at].kind]} first`;
    case 'takeBanner': return `Take ${CARDS[p.units[a.unit].banner!].name} back from ${unitName(p.units[a.unit].id)}`;
    case 'keepBanners': return 'Leave the Banners where they are';
    case 'forfeit': return 'Pass: no cards left this Round';
    case 'rethink': return a.handIndices.length ? `Rethink: swap ${a.handIndices.map((i) => CARDS[p.hand[i]].name).join(', ')}` : 'Rethink: keep this hand';
    case 'stealDie': return `Steal the ${s.source[a.index].color} die`;
    case 'prepare': return `Preparation: take ${CARDS[a.card].name}`;
    case 'rightMoment': return 'The Right Moment: take another turn after this one';
    case 'longNight': return `Long Night: 3 random discards become the deck${s.endOfTurn?.owed || p.drawOwed ? `, then draw ${Math.min(3, s.endOfTurn?.owed ?? p.drawOwed ?? 0)}` : ''}`;
    case 'manaSearch': return `Mana Search: re-roll ${a.dice.map((i) => s.source[i].color).join(' and ')}`;
    case 'meditate': return `Meditation: swap ${a.handIndices.map((i) => CARDS[p.hand[i]].name).join(', ')}`;
    case 'sparingPower': return a.choice === 'stash' ? 'Sparing Power: store the top card' : 'Sparing Power: take the stored cards';
    case 'announceEndOfRound': return 'Announce the end of the Round';
    case 'endTurn': return endTurnWords(s);
    case 'finishTurn': return s.endOfTurn?.owed ? 'End turn without Long Night' : 'End turn';
    case 'tidy': return `Discard ${CARDS[a.card].name}`;
  }
}

