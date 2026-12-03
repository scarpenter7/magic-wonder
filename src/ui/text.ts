import { enterWords } from './ruins';
import {
  CARDS, ENEMY, RUIN, SKILL, SPELLS, TACTICS, UNIT, currentPlayerId, enemyAttack,
  type Action, type Effect, type GameState, type Op, type Payment, type Player,
} from '../engine';

/** Everything the screen says in words: payments, effects, and what each action does. */

export const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- describing things in words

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
  : f.assault ? `go underground up to ${f.max} spaces (not through swamps or lakes) and come up inside a fortified site: an assault that ignores its walls`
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
const costVerb = (words: string): string => (words === 'all terrain' ? 'costs' : 'cost');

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
      if (ts.length === 1 && ts[0] === 'lake') { parts.push(`lakes can be crossed for ${cost} Move`); continue; }
      const words = terrainWords(ts);
      parts.push(`${lakes && ts.includes('lake') ? 'lakes can be crossed, and ' : ''}${words} ${costVerb(words)} ${cost} Move`);
    }
  }
  if (e.reduce) {
    const words = terrainWords(e.reduce.terrains);
    parts.push(`${words} ${costVerb(words)} ${e.reduce.by} less${e.reduce.min > 0 ? ` (not below ${e.reduce.min})` : ''}`);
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
    case 'heal': return `Heal ${o.n}${o.fame ? ', Fame +1 for each point spent' : ''}`;
    case 'reputation': return `Reputation ${o.n > 0 ? '+' : ''}${o.n}`;
    case 'fame': return `Fame +${o.n}`;
    case 'token': return `${o.color} mana token`;
    case 'specialToken': return `${o.color} mana token`;
    case 'crystal': return `${o.color} crystal`;
    case 'extraDie': return 'one more Source die this turn';
    case 'setDie': { const shown = s.source[o.index]?.color; return `set ${shown ? `the ${shown}` : 'a'} Source die to ${o.color} for 2 ${o.color} tokens`; }
    case 'dieCrystal': return `crystal from the ${s.source[o.index].color} die`;
    case 'discard': return `discard ${CARDS[p.hand[o.handIndex]]?.name ?? 'a card'}`;
    case 'throwAway': return `throw away ${CARDS[p.hand[o.handIndex]]?.name ?? 'a card'}`;
    case 'playExtra': return `with ${CARDS[p.hand[o.handIndex]]?.name ?? 'another card'}`;
    case 'wound': return 'take a Wound';
    case 'rollWound': return 'roll for a Wound';
    case 'rollCrystals': return `roll ${o.n} dice for crystals`;
    case 'woundDraw': return 'discard a Wound, draw a card';
    case 'readyUnit': return `ready ${UNIT[p.units[o.unit].id].name}`;
    case 'healUnit': return `heal ${UNIT[p.units[o.unit].id].name}`;
    case 'terrain': return terrainText(o);
    case 'featureBlock': return '+1 per enemy feature';
    case 'blockFlag': return [o.ignoreSwift && 'ignores Swift', o.armor && `blocked enemy Armor ${o.armor}${UNLESS(o.resisted)}`, o.destroy && `destroys the blocked enemy${UNLESS(o.resisted)}`, o.fireAttack && `then Fire Attack ${o.fireAttack}`].filter(Boolean).join(', ');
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
    case 'spendUnit': return `spend ${s.players[o.player].name}'s ${UNIT[s.players[o.player].units[o.unit]?.id]?.name ?? 'Unit'}`;
    case 'enemy': {
      const name = s.combat ? ENEMY[s.combat.enemies[o.target].enemyId].name : 'enemy';
      if (o.strike) return `Ranged Cold Fire Attack 1 on ${name}`;
      return `${name}: ${[o.noAttack && 'does not attack', o.attack && `attack ${o.attack > 0 ? '+' : ''}${o.attack}`, o.armor && `Armor ${o.armor}`, o.loseFort && 'loses fortification', o.loseRes && 'loses resistances', o.destroy && 'destroyed', o.loseAbility && `is no longer ${cap(o.loseAbility)}`, o.loseResist && `loses ${cap(o.loseResist)} Resistance`, o.element && `its attack becomes ${o.element === 'physical' ? 'physical' : ELEMENT[o.element].trim()}`, o.cumbersome && 'becomes Cumbersome'].filter(Boolean).join(', ')}`;
    }
    case 'tempo': return o.where === 'top' ? 'at end of turn it goes back on top of the deck' : 'at end of turn it goes under the deck';
    case 'crystalsReturn': return 'crystals spent this turn come back at its end';
    case 'agility': return o.ranged ? 'in a fight this turn, Move becomes Attack one for one, or Ranged Attack two for one' : 'in a fight this turn, Move becomes Attack one for one';
    case 'moveInCombat': return `Move ${o.n}, kept for this fight`;
    case 'diplomacy': return `Influence can be used as ${ELEMENT[o.element]}Block this turn`;
    case 'manaStorm': return 're-roll the Source; three more dice this turn, gold and black as any basic colour';
    case 'learning': return `once this turn: an Advanced Action from the offer for ${o.cost} Influence, to ${o.to === 'hand' ? 'hand' : 'the discard pile'}`;
    case 'ambush': return `the first card that attacks gives +${o.attack}, or the first that blocks +${o.block}, whichever comes first`;
    case 'endless': return `endless ${o.color} and black mana this turn; Fame +1 for each ${o.color} Spell cast`;
    case 'rollWounds': return `roll ${o.n === 1 ? 'a die' : `${o.n} dice`}: a Wound for each black or red`;
    case 'healDraw': return 'draw a card for each Wound healed from hand this turn';
    case 'daySight': return 'garrisons and ruins nearby are seen as by day';
    case 'blackAnytime': return 'black mana works as at night';
    case 'attacksBecome': return o.what === 'coldFire' ? 'all your attacks this combat are Cold Fire' : 'all your attacks this combat count as Siege too';
    case 'howl': return "until your next turn, the others' Units attack and block for 1 less";
    case 'flip': return `${SKILL[o.skill]?.name ?? 'the Skill'} is turned face down`;
    case 'unflip': return `turn ${SKILL[o.skill]?.name ?? 'the Skill'} face up again${o.action ? ' (this is the turn\'s action)' : ''}`;
    case 'ignoreReputation': return 'your Reputation is ignored this turn';
    case 'using': return o.kind === 'spell' ? `cast ${o.strong ? SPELLS.find((x) => x.id === o.id)?.nightName ?? CARDS[o.id].name : CARDS[o.id].name} from the offer` : `${UNIT[o.id].name} from the offer`;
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
      return `recruit ${UNIT[s.offers.units[o.index]]?.name ?? 'a Unit'} for free${o.bonds ? ' under Bonds of Loyalty' : ''}${gone ? `, disbanding ${UNIT[gone.id].name}${state ? ` (${state})` : ''}` : ''}`;
    }
    case 'undiscard': return `put ${CARDS[o.card].name} ${o.where === 'top' ? 'on top of' : 'under'} the deck`;
    case 'undiscardRandom': return `${o.n} random cards from the discard pile go ${o.where === 'top' ? 'on top of' : 'under'} the deck`;
    case 'handBonus': return `draw ${o.n} more at end of turn`;
    case 'banner': return `${UNIT[p.units[o.unit].id].name} carries it`;
    case 'bannerFlip': return 'by its Banner of Courage';
    case 'gloryAll': return 'this turn every Unit gets Armor +1 and +1 to Attacks and Blocks; Fame +1 for each that attacks or blocks';
    case 'shedWounds': return 'at end of turn, throw away every Wound received this turn';
    case 'famePerEnemy': return 'Fame +1 for each enemy defeated this turn';
    case 'justice': return 'physical attacks count double in the Attack phase; enemies lose Physical Resistance';
    case 'enemies': return `all enemies: ${[o.armor && `Armor ${o.armor}`, o.loseFort && 'lose fortification', o.loseRes && 'lose resistances'].filter(Boolean).join(', ')}${UNLESS(o.armor || o.loseFort || o.loseRes ? o.resisted : undefined)}${o.ignoreSiteFort ? '; walls ignored' : ''}`.replace('all enemies: ;', 'all enemies:');
    case 'unitsResistAll': return 'Units gain all resistances';
    case 'recruitBonus': return 'bonus for each Unit recruited';
    case 'courtesy': return 'Fame if you deal with locals';
    case 'goldAnytime': return 'gold mana works at night';
    case 'moveBonus': return o.persistent ? '+1 Move from every other Move card' : '+1 Move from the next Move card';
    case 'harvest': return o.charges > 1 ? 'after each step, may discard a card for a crystal' : 'after one step, may discard a card for a crystal';
    case 'recruitDiscount': return `next Unit costs ${o.amount} less (Reputation ${o.reputation} if used)`;
    case 'terrainOnce': return `first space over ${o.min} Move costs ${o.by} less`;
    case 'noRecruit': return 'no recruiting this turn';
    case 'sideways': return 'next sideways card is worth more';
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
        for (const [cost, ts] of byCost) parts.push(ts.length === 1 && ts[0] === 'lake' ? `cross lakes for ${cost} Move` : `${terrainWords(ts).replace(' and ', ', ')}: ${cost} Move${ts.includes('lake') ? ' (lakes crossable)' : ''}`);
      }
      if (e.reduce) parts.push(`${terrainWords(e.reduce.terrains).replace(' and ', ', ')} −${e.reduce.by} Move${e.reduce.min > 0 ? ` (min ${e.reduce.min})` : ''}`);
      return parts.join('; ');
    }
    case 'setDieForTokens': return "set a Source die to any colour but gold: 2 tokens of it";
    case 'boost': return `another Action's strong effect, free, +${e.bonus}`;
    case 'featureBlock': return `Ice Block ${e.amount}, +1 per ability, resistance and element of the enemy`;
    case 'courtesy': return `if you spend Influence at a site: Fame +1${e.reputation ? ', Reputation +1' : ''}`;
    case 'recruitBonus': return `${e.fame ? 'Fame and ' : ''}Reputation +1 per Unit recruited`;
    case 'dieCrystal': return "crystal of a Source die's colour; re-roll it";
    case 'rollCrystals': return `roll ${e.rolls} dice: crystals of their colours (gold any, black Fame +1)`;
    case 'rollWound': return 'roll a die: Wound on red or black';
    case 'terrainChoice': return `one terrain of your choice −${e.by} Move (min ${e.min})`;
    case 'terrainOnce': return `first space over ${e.min} Move −${e.by}`;
    case 'unitsResistAll': return 'all your Units resist everything this turn';
    case 'crystalOwned': return 'crystal of a colour you have';
    case 'lakes': return `pay ${e.color}: lakes cost ${e.cost} Move`;
    default: return null;
  }
}

/** A card effect in a few words, for the card faces. `brief`: the shorter forms for a card in hand. */
export function effectText(e: Effect, brief = false): string {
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
    case 'gainToken': return `${e.colors.join('/')} token`;
    case 'gainCrystal': return `${e.color} crystal`;
    case 'specialToken': return `${e.color} token`;
    case 'tokens': return e.any ? `${e.count} mana tokens of any colours, gold and black too` : `${e.count} tokens of any colours`;
    case 'crystallize': return e.free ? 'crystal of any colour' : 'pay mana for a crystal of its colour';
    case 'crystalOwned': return 'a crystal of a colour you already have a crystal of';
    case 'extraDie': return 'use one more Source die';
    case 'setDieForTokens': return 'take a Source die and turn it to any colour but gold (black only where black mana works): 2 mana tokens of that colour; it is not re-rolled when it goes back';
    case 'discardFor': return `discard a card: Move, Influence, Attack or Block ${e.amount}`;
    case 'boost': return `play another Action card's strong effect for free, with +${e.bonus} to its Move, Influence, Attack or Block`;
    case 'featureBlock': return `Ice Block ${e.amount}, +1 for each ability, resistance and attack element of the enemy blocked`;
    case 'courtesy': return `if you spend Influence at a site this turn: Fame +1${e.reputation ? ' and Reputation +1' : ''}`;
    case 'byTime': return !effectText(e.day, brief) ? `at night: ${effectText(e.night, brief)}` : !effectText(e.night, brief) ? `by day: ${effectText(e.day, brief)}` : `${effectText(e.day, brief)} by day, ${effectText(e.night, brief)} at night`;
    case 'takeWound': return 'take a Wound';
    case 'terrain': return terrainText(e);
    case 'payFor': {
      // A payment that asks for a second one (Altem Mages: blue, then red) is said as one: "blue and red: ...".
      const flat = (opts: Partial<Record<string, Effect>>, paid: string[]): string[] => Object.entries(opts).flatMap(([c, x]) =>
        x!.kind === 'payFor' ? flat(x!.options, [...paid, c]) : [`${andList([...paid, c])} for ${effectText(x!, brief)}`]);
      return `pay mana: ${flat(e.options, []).join('; ')}`;
    }
    case 'readyUnit': return `ready a Unit up to level ${e.maxLevel}`;
    case 'healUnit': return 'heal a Unit';
    case 'enemy': return `one enemy: ${[e.noAttack && 'no attack', e.loseResist && `loses ${cap(e.loseResist)} Resistance`, e.attack && `attack ${e.attack > 0 ? '+' : ''}${e.attack}`, e.armor && `Armor ${e.armor}`, e.armorPerResistance && 'Armor -1 per resistance', e.loseFort && 'no fortification', e.loseRes && 'no resistances', e.destroy && 'destroyed'].filter(Boolean).join(', ')}`;
    case 'enemies': return `all enemies: ${[e.armor && `Armor ${e.armor}`, e.loseFort && 'no fortification', e.loseRes && 'no resistances', e.ignoreSiteFort && 'ignore walls'].filter(Boolean).join(', ')}`;
    case 'influencePerWound': return `Influence ${e.base}, +${e.per} per Wound`;
    case 'perEnemy': return `${effectText(e.effect, brief)}, +${e.bonus} per enemy`;
    case 'rollWound': return 'roll a mana die: a Wound if it shows red or black';
    case 'rollCrystals': return `roll a mana die ${e.rolls === 2 ? 'twice' : `${e.rolls} times`}: a crystal of each basic colour rolled, one of your choice for gold, Fame +1 for black`;
    case 'decompose': return e.others ? 'throw away an Action: a crystal of each other colour' : 'throw away an Action: 2 crystals of its colour';
    case 'dieCrystal': return 'a crystal of the colour of a basic-colour Source die, which is then re-rolled';
    case 'blockFlag': return [e.ignoreSwift && 'ignores Swift', e.armor && `blocked enemy Armor ${e.armor}`, e.destroy && 'destroys the blocked enemy', e.fireAttack && `then Fire Attack ${e.fireAttack}`].filter(Boolean).join(', ');
    case 'unitsResistAll': return 'all your Units gain Physical, Fire and Ice Resistance this turn';
    case 'recruitBonus': return `${e.fame ? 'Fame +1 and ' : ''}Reputation +1 for each Unit recruited this turn`;
    case 'moveByUnits': return `Move 1 per ready Unit (max ${e.max})`;
    case 'influencePerCrystalColor': return 'Influence 1 per crystal colour';
    case 'woundDraw': return 'discard a Wound, draw';
    case 'ifLeastFame': return `if last in Fame: ${effectText(e.effect, brief)}`;
    case 'goldAnytime': return 'gold mana can be used at night';
    case 'moveBonus': return e.persistent ? 'every other Move card gives +1' : 'the next Move card gives +1';
    case 'harvest': return e.charges > 1 ? 'after each space moved, may discard a card for a crystal of its colour' : 'once, after moving a space, may discard a card for a crystal of its colour';
    case 'coercion': return 'Influence 6, Reputation -1; may ready level I-II Units for 2 Influence per level';
    case 'recruitDiscount': return `next Unit costs ${e.amount} less (Reputation ${e.reputation} if used)`;
    case 'landBlock': return "Block equal to your space's Move cost (Fire by day, Ice at night)";
    case 'terrainOnce': return `the first space you enter this turn that costs more than ${e.min} Move costs ${e.by} less`;
    case 'terrainChoice': return `one terrain of your choice costs ${e.by} less this turn (not below ${e.min})`;
    case 'noRecruit': return 'no recruiting this turn';
    case 'sideways': return e.perEmptyCommand ? `the next card played sideways gives +${e.value}, and 1 more for each Command token with no Unit` : e.colorValue ? `the next card played sideways gives +${e.value}, or +${e.colorValue} if it is an Action or Spell of that colour` : 'next sideways card is worth more';
    case 'woundSideways': return `play one Wound sideways, for ${e.value}`;
    case 'invocation': return 'discard a Wound for a red or black mana token, or another card for a white or green one';
    case 'polarize': return 'one mana becomes its opposite colour (red and blue, green and white); by day black becomes any basic colour, at night gold becomes black';
    case 'healingRitual': return 'outside combat: throw away up to 2 Wounds from hand; one of them goes to the nearest hero';
    case 'manaExploit': return 'a mana token of any colour but gold; until your next turn the others take a Wound for using any other colour, once for each colour';
    case 'unitBoost': return `the next Unit used gets Block +${e.block}, Attack +${e.attack} or Ranged Attack +${e.ranged}`;
    case 'passive': return 'always in effect';
    case 'weather': return 'until your next turn, terrain costs you 2 less Move (never under 1) and everyone else 1 more (never over 5)';
    case 'flight': return FLIGHT(e);
    case 'sourceFreeze': return 'the others cannot take their Source die until your next turn; then gain a crystal of a basic colour showing in the Source';
    case 'shrug': return SHRUG(e.amounts);
    case 'shapeshift': return 'one Basic Action card gives its Move, Attack or Block as one of the other two instead';
    case 'vengeance': return "one enemy: attack -1 and Cumbersome; until your next turn the others' enemies are 1 harder to block";
    case 'puppet': return 'keep the token of an enemy defeated this turn; or give up a kept token for Attack of half its attack or Block of half its Armor';
    case 'chaos': return 'turn the marker one colour on: blue Block 3, green Move 1, black Ranged Cold Fire Attack 1, white Influence 2, red Attack 2, gold any of these';
    case 'manaSuppression': return 'until your next turn, the first basic mana each of the others uses in a turn costs one more of its colour; then gain a crystal of one of those colours';
    case 'cardAttackBonus': return `the next card that attacks gives +${e.ranged} in the Ranged and Siege phase, or +${e.melee} in the Attack phase`;
    case 'knowPrey': return 'one enemy: ignore one of its abilities or resistances, or take one element out of its attack';
    case 'duel': return 'Block 1 against one enemy, then Attack 1 against it in the Attack phase; Fame +1 if it falls with no help from a Unit';
    case 'unitsBoost': return `at the start of a fight: Units get +${e.amount} Attack and Block this combat and cannot be assigned damage`;
    case 'multiply': return `with another Action card: its ${e.strong ? 'strong' : 'basic'} effect ${TIMES[e.times] ?? `${e.times} times`}${e.strong ? ' for free' : ''}; that card is thrown away`;
    case 'offerSpell': return 'discard a card: cast a Spell of its colour from the offer, paying for it as usual; it stays in the offer';
    case 'gainFromOffer': {
      const what = e.which === 'advanced' ? 'an Advanced Action' : 'a Spell';
      const where = e.to === 'hand' ? 'hand' : 'the discard pile';
      return e.cost === 'mana' ? `pay a mana: take ${what} of that colour from the offer to ${where}`
        : `throw away an Action card: take ${what} of its colour from the offer to ${where}${e.crystal ? ', and a crystal of that colour' : ''}`;
    }
    case 'spaceBending': return 'this turn spaces two away count as next to you, for moving and exploring; no enemy is provoked';
    case 'timeBending': return 'set this aside for the Round; at end of turn take back the other cards played, draw nothing, and take another turn';
    case 'wingsOfNight': return 'one enemy does not attack; further enemies can be stopped for Move kept from before the fight or played in it: 1 for the second, 2 for the third, and so on';
    case 'meltdown': return 'each other hero loses a crystal at random, or takes a Wound for having none; you may keep one of the crystals lost';
    case 'radiance': return 'name a basic colour: every hero, you too, takes a Wound for each crystal of it they hold; then gain 2 crystals of it';
    case 'manaClaim': return `hold a basic-colour die from the Source until the Round ends: 3 mana tokens of its colour now, or 1 at the start of each of your later turns${e.curse ? '; until then each other hero takes a Wound, once a turn, for using mana of that colour' : ''}`;
    case 'mindRead': return `name a colour and gain a crystal of it; each other hero discards a Spell or Action card of that colour from hand, or shows a hand with none${e.steal ? '; you may take one Action card discarded this way into your hand, for good' : ''}`;
    case 'energyFlow': return `ready one of your spent Units${e.heal ? ' and heal it' : ''}; then you may spend one Unit of level ${e.maxLevel === 2 ? 'I or II' : 'III or less'} of each other hero`;
    case 'offerUnitAbility': return 'use one ability of a Unit in the offer';
    case 'freeRecruit': return 'recruit one Unit from the offer for free';
    case 'meditation': return `${e.choose ? 'two cards of your choice' : 'two random cards'} from the discard pile go on top of or under the deck; draw 2 more at end of turn`;
    case 'banner': return BANNER[e.card] ?? 'give it to a Unit';
    case 'gloryAll': return 'this turn every Unit gets Armor +1 and +1 to Attacks and Blocks; Fame +1 for each that attacks or blocks';
    case 'enemiesNoAttack': return `up to ${e.max} enemies do not attack this combat`;
    case 'shedWounds': return 'at end of turn, throw away every Wound received this turn';
    case 'readyAll': return 'outside combat: ready all your Units';
    case 'swordDiscard': return `discard any number of cards for Attack ${e.amount} each; Fame +1 for each enemy defeated this turn`;
    case 'swordStrong': return 'physical attacks count double in the Attack phase and enemies lose Physical Resistance; Fame +1 for each enemy defeated this turn';
    case 'tempo': return e.where === 'top' ? 'at end of turn it may go back on top of the deck' : 'at end of turn it may go under the deck';
    case 'crystalsReturn': return 'crystals spent this turn come back at its end';
    case 'agility': return `Move ${e.amount}; in a fight this turn Move can be spent as Attack, one for one${e.ranged ? ', or as Ranged Attack, two for one' : ''}`;
    case 'lakes': return `pay ${e.color} mana: lakes can be crossed for ${e.cost} Move this turn`;
    case 'diplomacy': return `Influence ${e.amount}; Influence can be used as ${e.elements.map((x) => (x === 'physical' ? 'Block' : `${ELEMENT[x]}Block`)).join(' or ')} this turn`;
    case 'manaStorm': return 're-roll the Source; use three more dice this turn, gold and black as any basic colour';
    case 'learning': return `once this turn, pay ${e.cost} Influence for an Advanced Action from the offer, to ${e.to === 'hand' ? 'hand' : 'the discard pile'}`;
    case 'ambush': return `+${e.attack} to the first card that attacks or +${e.block} to the first that blocks this turn, whichever comes first`;
    case 'readyLevels': return `ready Units worth up to ${e.levels} levels${e.forest ? ` (${e.forest} in forest)` : ''}`;
    case 'endless': return `endless ${e.color} and black mana this turn; Fame +1 for each ${e.color} Spell cast`;
    case 'horn': return `Siege Attack ${e.amount}, and up to ${e.extra} more: roll a die for each extra point, a Wound for each black or red`;
    case 'daySight': return 'garrisons and ruins are seen as by day';
    case 'blackAnytime': return 'black mana works as at night';
    case 'attacksBecome': return e.what === 'coldFire' ? 'all your attacks this combat are Cold Fire' : 'all your attacks this combat count as Siege too';
    case 'howl': return "until your next turn the others' Units attack and block for 1 less";
    case 'flipSelf': return 'this Skill stays face down until a turn spent resting';
    case 'ignoreReputation': return 'turn this face down to ignore your Reputation this turn; a green mana turns it back';
    case 'beguile': return 'Influence 3; 2 at a fortified site; 4 at a magical glade';
    case 'forked': return `Ranged Cold Fire Attack 1 against each of up to ${e.max} enemies`;
    case 'choice': {
      // "This, or the same with something more": said once, with the something more after it.
      const [plain, more] = e.options;
      if (e.options.length === 2 && more.kind === 'all' && more.effects[0]?.kind === 'tempo') return `${effectText(plain, brief)}; ${effectText(more.effects[0], brief)}`;
      const texts = e.options.map((x) => effectText(x, brief));
      // A choice between something and nothing is something one may do.
      if (texts.some((t) => !t)) return `may ${texts.filter(Boolean).join(' or ')}`;
      return texts.join(' or ');
    }
    case 'all': {
      const texts = e.effects.map((x) => effectText(x, brief)).filter(Boolean);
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

export const opsText = (ops: Op[], s: GameState, p: Player): string => ops.map((o) => opText(o, s, p)).filter(Boolean).join(', ') || 'no effect';

export const MODE = { basic: 'Basic', strong: 'Strong', sidewaysMove: 'Sideways', sidewaysInfluence: 'Sideways', sidewaysAttack: 'Sideways', sidewaysBlock: 'Sideways' } as const;

export function actionText(a: Action, s: GameState): string {
  const p = s.players[currentPlayerId(s)!];
  const c = s.combat;
  const enemyName = (i: number) => ENEMY[c!.enemies[i].enemyId].name;
  switch (a.type) {
    case 'chooseTactic': { const t = TACTICS[s.time].find((x) => x.number === a.tactic)!; return `Tactic ${t.number}: ${t.name} — ${t.effect}`; }
    case 'playCard': return `${MODE[a.mode]}: ${opsText(a.ops, s, { ...p, hand: p.hand.filter((_, i) => i !== a.handIndex) })}`;
    case 'rest': return `Rest (discard ${CARDS[p.hand[a.handIndex]].name} and all Wounds in hand)`;
    case 'slowRecovery': return 'Slow recovery (discard one Wound)';
    case 'move': return a.fly ? `Fly to ${a.q},${a.r}` : `Move to ${a.q},${a.r}`;
    case 'agility': return a.to === 'melee' ? `Agility: spend ${c!.moveLeft} Move as Attack ${c!.moveLeft}` : `Agility: spend ${c!.moveLeft - (c!.moveLeft % 2)} Move as Ranged Attack ${Math.floor(c!.moveLeft / 2)}`;
    case 'wings': return `Wings of Night: ${enemyName(a.target)} does not attack (${c!.wings} Move)`;
    case 'yield': return `${s.mindRead!.steal ? 'Mind Steal' : 'Mind Read'}: give up ${CARDS[p.hand[a.handIndex]].name}`;
    case 'mindSteal': {
      const d = a.index >= 0 ? s.mindRead!.discarded[a.index] : null;
      return d ? `Mind Steal: take ${CARDS[d.card].name} from ${s.players[d.player].name}` : 'Mind Steal: take nothing';
    }
    case 'parley': return `Diplomacy: spend ${c!.influenceLeft} Influence as ${ELEMENT[p.diplomacy ?? 'physical']}Block ${c!.influenceLeft}`;
    case 'cumber': return `Slow ${enemyName(a.target)}: its attack drops by ${Math.min(p.movePoints, enemyAttack(c!.enemies[a.target])?.value ?? 0)} for the Move spent`;
    case 'explore': return 'Explore a new tile';
    case 'challenge': return `Challenge ${a.targets.map((k) => ENEMY[s.hexes[k].enemy!].name).join(' and ')}`;
    case 'attack': return `Attack ${a.targets.map(enemyName).join(' and ')}`;
    case 'block': return `Block ${enemyName(a.target)}`;
    case 'assignDamage': return a.to < 0 ? `Hero takes the damage (${c!.damage!.remaining})` : `${UNIT[p.units[a.to].id].name} takes damage`;
    case 'endPhase': return c!.phase === 'attack' ? 'End combat' : `End ${c!.phase} phase`;
    case 'enterSite': {
      const h = s.hexes[`${p.q},${p.r}`];
      // At ruins the button names what it starts (G40).
      return h.site === 'ruins' && h.ruin ? enterWords(h.ruin.revealed ? RUIN[h.ruin.token] : null) : `Enter the ${h.site}`;
    }
    case 'burnMonastery': return 'Burn the monastery (Reputation -3)';
    case 'buyHealing': return 'Buy 1 Healing';
    case 'plunder': return 'Plunder the village (draw 2, Reputation -1)';
    case 'chooseCrystal': return `Take a ${a.color} crystal`;
    case 'useUnit': return `${UNIT[p.units[a.unit].id].name}: ${opsText(a.ops, s, p)}`;
    case 'useSkill': return `${SKILL[a.skill].name}: ${opsText(a.ops, s, p)}`;
    case 'healUnit': return `Heal ${UNIT[p.units[a.unit].id].name}`;
    case 'harvest': return `Savage Harvesting: discard ${CARDS[p.hand[a.handIndex]].name} for a ${CARDS[p.hand[a.handIndex]].color} crystal`;
    case 'recruit': return `Recruit ${UNIT[s.offers.units[a.index]].name} (${a.bonds ? Math.max(0, UNIT[s.offers.units[a.index]].cost - 5) : UNIT[s.offers.units[a.index]].cost})${a.bonds ? ' under Bonds of Loyalty' : ''}${a.disband !== undefined ? `, disbanding ${UNIT[p.units[a.disband].id].name}` : ''}`;
    case 'buy': return a.item === 'artifact' ? 'Buy an Artifact (12)' : a.item === 'spell' ? `Buy ${CARDS[s.offers.spells[a.index!]].name} (7 + ${payText(a.payment!)}${a.tax ? ` + ${payText(a.tax)}` : ''})` : a.learn ? `Learning: take ${CARDS[s.offers.advanced[a.index!]].name} (${p.learning?.cost ?? 6} Influence)` : `Buy ${CARDS[s.offers.advanced[a.index!]].name} (6)`;
    case 'claim': {
      const head = p.pending[0];
      if (a.index < 0 && !a.skill) return 'Take nothing';
      if (head.kind === 'artifact') return `Keep ${CARDS[head.options![a.index]].name}`;
      if (head.kind === 'spell') return `Take ${CARDS[s.offers.spells[a.index]].name}`;
      if (head.kind === 'advancedAction') return `Take ${CARDS[s.offers.advanced[a.index]].name}`;
      if (head.kind === 'unit') return `Take ${UNIT[s.offers.units[a.index]].name}${a.bonds ? ' under Bonds of Loyalty' : ''}${a.disband !== undefined ? `, disbanding ${UNIT[p.units[a.disband].id].name}` : ''}`;
      return `Level up: ${a.skill ? SKILL[a.skill].name : 'no Skill'}${a.index >= 0 ? ` + ${CARDS[s.offers.advanced[a.index]].name}` : ''}`;
    }
    case 'rethink': return a.handIndices.length ? `Rethink: swap ${a.handIndices.map((i) => CARDS[p.hand[i]].name).join(', ')}` : 'Rethink: keep this hand';
    case 'stealDie': return `Steal the ${s.source[a.index].color} die`;
    case 'prepare': return `Preparation: take ${CARDS[a.card].name}`;
    case 'rightMoment': return 'The Right Moment: take another turn after this one';
    case 'longNight': return 'Long Night: 3 random discards become the deck';
    case 'manaSearch': return `Mana Search: re-roll ${a.dice.map((i) => s.source[i].color).join(' and ')}`;
    case 'meditate': return `Meditation: swap ${a.handIndices.map((i) => CARDS[p.hand[i]].name).join(', ')}`;
    case 'sparingPower': return a.choice === 'stash' ? 'Sparing Power: store the top card' : 'Sparing Power: take the stored cards';
    case 'announceEndOfRound': return 'Announce the end of the Round';
    case 'endTurn': return 'End turn';
    case 'finishTurn': return 'End turn';
  }
}

