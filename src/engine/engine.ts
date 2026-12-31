import { CARDS, EXPLORE_COST, HEALING_COST, MAX_CRYSTALS, WOUND, levelFor, levelStats, reputationModifier } from './content';
import type { EnemyGroup } from './enemies';
import {
  CHAOS, applyOps, asPast, past, attackerDef, baseDef, blackPayments, canBlock, canBlockShort, canDefeat, cumbersomeHere, dropNonWounds, enemyAbilities, enemyAttack, enemyResists,
  mindReadCards, mindReadSettle, mindReadYield, mindStealPicks, noteWound, notingWounds, paymentOptions, paymentSets, resolutions, rollCrystals, standBack, standIn, standing, type WoundNote,
} from './effects';
import { distance, key, neighbors, slotHexes } from './hex';
import { Rng } from './rng';
import { ALTAR_COST, ALTAR_FAME } from './ruins';
import {
  BONDS, COMBAT_DEFAULTS, ENEMY, GROUPS, RUIN, SKILL, UNIT, bondsFree, cardOf, closedGround, changeReputation, hasSkill, skillEffectOf, unitAbilitiesOf, clone, commandFree, commandTokens, createGame,
  currentPlayerId, dealUnitOffer, drawCards, drawEnemy, drawFor, enterCost, longNightReady, emptyCenter, exploreSlots, fork, gainCard, isBasic, nextTileKind, placeTile, removeUnit, rollDie, rollSource, takeTile,
  takeFromOffer, terrainCost, upgrade, zeroColors, zeroPool,
} from './state';
import {
  BASIC_COLORS, DIE_FACES,
  type Action, type BasicColor, type Combat, type CombatEnemy, type Die, type Effect, type GameState, type Hex, type Op, type Payment,
  type FightReport, type FoughtEnemy, type Hurt, type PendingChoice, type Player, type PlayerUnit,
} from './types';
import type { Element } from './enemies';

export { createGame, currentPlayerId, upgrade };

const SPELL_COST = 7;
const ADVANCED_ACTION_COST = 6;
const ARTIFACT_COST = 12;
const BONDS_DISCOUNT = 5;

// ---------------------------------------------------------------- small queries

/** Hex keys of rampaging enemies next to a space. */
function adjacentEnemies(state: GameState, q: number, r: number): string[] {
  return neighbors(q, r).map(([nq, nr]) => key(nq, nr)).filter((k) => state.hexes[k]?.enemy).sort();
}

function subsets<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let mask = 1; mask < 1 << items.length; mask++) out.push(items.filter((_, i) => mask & (1 << i)));
  return out;
}

/** Index sets picking between min and max hand cards, one per distinct combination of cards. */
function cardSubsets(hand: string[], min: number, max: number): number[][] {
  const seen = new Set<string>();
  const out: number[][] = min === 0 ? [[]] : [];
  for (const idx of subsets(hand.map((_, i) => i))) {
    if (idx.length < min || idx.length > max) continue;
    const sig = idx.map((i) => hand[i]).sort().join();
    if (!seen.has(sig)) seen.add(sig), out.push(idx);
  }
  return out;
}

const cityConquered = (hex: Hex): boolean => hex.site === 'city' && hex.owner !== undefined;

/** Where several heroes may stand together. */
const sharedSpace = (hex: Hex): boolean => hex.site === 'portal' || cityConquered(hex);

/** Whether another hero stands on a space that heroes may not share. */
export const occupied = (state: GameState, p: Player, hex: Hex): boolean =>
  !sharedSpace(hex) && state.players.some((o) => o.id !== p.id && o.q === hex.q && o.r === hex.r);

/**
 * Whether the hero is only passing through where it stands: another hero is there (rules 9; rulebook, p. 7). Heroes do
 * not fight each other, so nothing can be done there but walk on, explore or end the turn, which Forced Withdrawal follows.
 */
export const passingThrough = (state: GameState, p: Player): boolean =>
  state.rules >= 9 && !!state.hexes[key(p.q, p.r)] && occupied(state, p, state.hexes[key(p.q, p.r)]);

/** Moving onto another's keep, an unconquered keep or mage tower, or a defended city is an assault. */
export function isAssault(hex: Hex, p: Player): boolean {
  if (hex.site === 'keep') return hex.owner !== p.id;
  if (hex.site === 'city') return !cityConquered(hex);
  return hex.site === 'mageTower' && hex.owner === undefined;
}

/**
 * A hero next to a fortified site sees its garrison: by day for keeps and towers, always for cities. Returns whether
 * anything was turned face up.
 */
function revealNearby(state: GameState, p: Player): boolean {
  let turned = false;
  const show = (hex: Hex): void => {
    for (const g of hex.garrison!) {
      if (!g.revealed) turned = true;
      g.revealed = true;
    }
  };
  const showRuin = (hex: Hex): void => {
    if (!hex.ruin!.revealed) turned = true;
    hex.ruin!.revealed = true;
  };
  // An Amulet of the Sun shows at night what the day would.
  const light = state.time === 'day' || p.daySight;
  for (const [q, r] of neighbors(p.q, p.r)) {
    const hex = state.hexes[key(q, r)];
    if (hex?.ruin && !hex.ruin.revealed && p.daySight) showRuin(hex);
    if (!hex?.garrison) continue;
    if (hex.site === 'city' || (light && (hex.site === 'keep' || hex.site === 'mageTower'))) show(hex);
  }
  const here = state.hexes[key(p.q, p.r)];
  if (here?.ruin && !here.ruin.revealed && p.daySight) showRuin(here);
  // Hawk Eyes: by day, the garrisons of fortified sites two spaces away are seen as well.
  if (state.rules >= 3 && state.time === 'day' && hasSkill(p, HAWK_EYES)) {
    for (const hex of Object.values(state.hexes)) {
      if (hex.garrison && distance(p.q, p.r, hex.q, hex.r) === 2 && (hex.site === 'keep' || hex.site === 'mageTower' || hex.site === 'city')) show(hex);
    }
  }
  return turned;
}

const HAWK_EYES = 'wolfhawk-hawk-eyes';
const FERAL_ALLIES = 'braevalar-feral-allies';
const MOTIVATION = '-motivation';
const FRENZY = 'krang-battle-frenzy';
const RITUAL = 'krang-shamanic-ritual';
const DISGUISE = 'krang-arcane-disguise';

/** What exploring costs this hero: 1 less with Feral Allies, and 1 less at night with Hawk Eyes. */
export function exploreCost(state: GameState, p: Player): number {
  if (state.rules < 3) return EXPLORE_COST;
  return Math.max(0, EXPLORE_COST - (hasSkill(p, FERAL_ALLIES) ? 1 : 0) - (state.time === 'night' && hasSkill(p, HAWK_EYES) ? 1 : 0));
}

/** What cannot be gained once the turn's action is done: Move, Influence, and attacks and blocks outside a fight. */
const AFTER_ACTION_BARRED = new Set<Op['op']>(['move', 'influence', 'attack', 'block', 'moveInCombat']);

/** What Move is, and what only a walk can use: nothing of it is left once the hero has dealt with the locals. */
const FOR_WALKING = new Set<Op['op']>(['move', 'moveBonus', 'terrain', 'terrainOnce', 'harvest', 'flight', 'spaceBending']);
/** Steps that are no gain by themselves: what is given up for the rest, and what waits for a fight that cannot come any more. */
const NO_GAIN = new Set<Op['op']>(['pay', 'discard', 'throwAway', 'playExtra', 'playWound', 'using', 'shifted', 'again', 'agility', 'ambush']);
/** What a use that also gives Move or Influence can still be made for once the turn's action is done. */
const STILL_COUNTS = new Set<Op['op']>(['heal', 'healUnit', 'fame', 'readyUnit', 'draw', 'crystal', 'token', 'specialToken', 'tempo']);
/** Steady Tempo goes under the deck only if there is a deck to go under, and nowhere once it is thrown away (Maximal Effect). */
const nowhere = (p: Player, o: Op, ops: Op[]): boolean =>
  o.op === 'tempo' && ((o.where === 'bottom' && !p.deck.length) || !!p.again || ops.some((x) => x.op === 'throwAway'));

/** Whether this hero has dealt with the locals or done the turn's action, or rested: no walking on this turn. */
export const movedOut = (state: GameState, p: Player): boolean => !state.combat && (p.interacted || p.actionDone || p.rested);

/**
 * Whether these steps give nothing but Move to a hero who has dealt with the locals, and so cannot move any more (Sam,
 * 2026-12-30: "it should block the player from playing move cards since they can't move. That includes cards played
 * sideways"). With something else in them that still counts (Refreshing Walk with a Wound to heal, Steady Tempo going
 * back to the deck) they stay open. A gold Master of Chaos turns the same way whatever it is used for.
 */
const onlyWalks = (p: Player, ops: Op[]): boolean =>
  p.interacted && ops.some((o) => FOR_WALKING.has(o.op)) && ops.every((o) => FOR_WALKING.has(o.op) || NO_GAIN.has(o.op) || nowhere(p, o, ops) || (o.op === 'chaos' && o.to === 'gold'));

/**
 * What these steps still bring, outside a fight, a hero who has dealt with the locals, done the turn's action or rested;
 * null where that is nothing. The rulebook lets effects be played after the action too, Move and Influence among them
 * (Ultimate Edition, p. 6), but there is no use for those points any more. So a card that gives them along with something
 * that does count is had for the rest (Sam, 2026-12-30): Refreshing Walk heals, Steady Tempo goes back to the deck,
 * Ruthless Coercion readies Units, the Endless Bag of Gold gives its Fame. The points themselves are not given, so that
 * nothing is shown as gained that is lost at once.
 */
export function stillBrings(p: Player, ops: Op[]): Op[] | null {
  if (p.actionDone || p.rested) {
    if (!ops.some((o) => AFTER_ACTION_BARRED.has(o.op))) return ops;
    const rest = ops.filter((o) => !AFTER_ACTION_BARRED.has(o.op) && !FOR_WALKING.has(o.op));
    return rest.some((o) => STILL_COUNTS.has(o.op) && !nowhere(p, o, ops)) ? rest : null;
  }
  if (!p.interacted || !ops.some((o) => FOR_WALKING.has(o.op))) return ops;
  return onlyWalks(p, ops) ? null : ops.filter((o) => !FOR_WALKING.has(o.op));
}

/** These uses, each cut down to what it still brings, without those that bring nothing; what comes to the same is offered once. */
function cutDown<A extends Action>(p: Player, actions: A[]): A[] {
  const cut = new Set<string>();
  return actions.flatMap((a) => {
    if (!('ops' in a)) return [a];
    const ops = stillBrings(p, a.ops);
    if (ops === null) return [];
    if (ops === a.ops) return [a];
    const less = { ...a, ops };
    const key = JSON.stringify(less);
    return cut.has(key) ? [] : (cut.add(key), [less]);
  });
}

/** Whether a way to use a card, Unit or Skill is closed because the hero's moving, or the turn's action, is over. */
export const tooLate = (state: GameState, p: Player, ops: Op[]): boolean => !state.combat && stillBrings(p, ops) === null;

/** A card or Unit use that leaves the hero free to rest this turn (rules 7): one that heals, or only does something special. */
const quietUse = (ops: Op[]): boolean => ops.some((o) => o.op === 'heal') || !ops.some((o) => AFTER_ACTION_BARRED.has(o.op));

/** Whether the hero may still rest: nothing done yet this turn but, from rules 7, healing and special effects. */
const mayRest = (state: GameState, p: Player): boolean => p.actionsTaken === (state.rules >= 7 ? p.quiet ?? 0 : 0);

/** The tile places next to this hero: where the next tile may legally go (exploreSlots), within reach. */
export function tilesBeside(state: GameState, p: Player): [number, number][] {
  // Space Bending reaches a tile from two spaces away.
  const reach = p.spaceBending ? 2 : 1;
  return exploreSlots(state).filter(([i, j]) => slotHexes(i, j).some(([q, r]) => distance(p.q, p.r, q, r) <= reach && distance(p.q, p.r, q, r) > 0));
}

/** Those this hero can explore now. */
const exploreTargets = (state: GameState, p: Player): [number, number][] => (p.movePoints < exploreCost(state, p) ? [] : tilesBeside(state, p));

/** How to pay an altar's tribute: tokens first, then a Source die, then crystals. Null if it cannot be met. */
function altarPayment(state: GameState, p: Player, color: BasicColor): Payment[] | null {
  const pays: Payment[] = [];
  // Under a rival's Mana Suppression the tribute costs one mana more.
  const sup = state.center.suppression;
  const cost = ALTAR_COST + (sup && sup.owner !== p.id && p.taxState === 0 ? 1 : 0);
  const add = (n: number, pay: Payment) => { for (let k = 0; k < n && pays.length < cost; k++) pays.push(pay); };
  add(p.tokens[color], { from: 'token', color });
  if (state.time === 'day') add(p.goldTokens, { from: 'goldToken', as: color });
  const die = paymentOptions(state, p, color).find((x) => x.from === 'die' || x.from === 'stolen');
  if (die) add(1, die);
  add(p.crystals[color], { from: 'crystal', color });
  return pays.length === cost ? pays : null;
}

/**
 * Every other way to pay an altar's tribute than the one above, which is the first choice (rules 8: the hero says which
 * mana pays; rulebook, p. 5): so many tokens, so many crystals, and at most one die.
 */
function altarWays(state: GameState, p: Player, color: BasicColor): Payment[][] {
  const usual = altarPayment(state, p, color);
  if (state.rules < 8 || !usual) return [];
  const options = paymentOptions(state, p, color);
  const dice = options.filter((x) => x.from === 'die' || x.from === 'stolen');
  const gold = state.time === 'day' ? p.goldTokens : 0;
  const times = (n: number, pay: Payment): Payment[] => Array.from({ length: n }, () => pay);
  const out: Payment[][] = [];
  for (const die of [null, ...dice]) {
    const left = usual.length - (die ? 1 : 0);
    for (let t = Math.min(left, p.tokens[color]); t >= 0; t--) {
      for (let g = Math.min(left - t, gold); g >= 0; g--) {
        const c = left - t - g;
        if (c <= p.crystals[color]) out.push([...times(t, { from: 'token', color }), ...times(g, { from: 'goldToken', as: color }), ...(die ? [die] : []), ...times(c, { from: 'crystal', color })]);
      }
    }
  }
  const same = JSON.stringify(usual);
  return out.filter((w) => JSON.stringify(w) !== same);
}
/** What the altar where the hero stands takes when nothing else is said. Null where there is none to pay. */
export function altarTribute(state: GameState, p: Player): Payment[] | null {
  const token = altarHere(state, p);
  return token && altarPayment(state, p, token);
}
/** The colour of an altar in view where the hero stands. */
function altarHere(state: GameState, p: Player): BasicColor | null {
  const hex = state.hexes[key(p.q, p.r)];
  const token = hex.site === 'ruins' && hex.ruin?.revealed ? RUIN[hex.ruin.token] : null;
  return token?.kind === 'altar' ? token.color : null;
}

function canEnterSite(state: GameState, p: Player, hex: Hex): boolean {
  switch (hex.site) {
    case 'dungeon':
    case 'tomb': return true;
    case 'den': return hex.owner === undefined && !!hex.garrison?.length;
    case 'spawningGrounds': return hex.owner === undefined;
    case 'ruins': {
      if (!hex.ruin) return false;
      const token = RUIN[hex.ruin.token];
      // A face-down token can always be turned over; a visible altar needs its tribute in hand.
      return !hex.ruin.revealed || token.kind === 'enemies' || altarPayment(state, p, token.color) !== null;
    }
    default: return false;
  }
}

/** A space a hero may come to rest on without a fight: open ground, no enemy, no defended walls, nobody else. */
function safeSpace(state: GameState, p: Player, hex: Hex): boolean {
  // Lakes and mountains are no place to stop, unless the hero can walk them this turn (Secret Ways, Frost Bridge).
  // (From rules 8 a bridge of frost is no place to stop either: a turn that ends there is followed by Forced Withdrawal.)
  const closed = state.rules >= 8 ? closedGround(p, hex.terrain) : state.rules >= 3 ? terrainCost(state, p, hex.terrain) === null : hex.terrain === 'lake' || hex.terrain === 'mountain';
  if (closed || hex.enemy || isAssault(hex, p)) return false;
  return !occupied(state, p, hex);
}

/**
 * Where a flight in hand can end, and what each landing costs in Move. Flight passes over anything that is on the
 * map; Underground Travel cannot pass swamps or lakes. Underground Attack must come up under a defended place.
 */
function flyTargets(state: GameState, p: Player): Map<string, number> {
  const out = new Map<string, number>();
  const f = p.flight;
  if (!f) return out;
  const steps = new Map<string, number>([[key(p.q, p.r), 0]]);
  let edge: [number, number][] = [[p.q, p.r]];
  for (let d = 1; d <= f.max; d++) {
    const next: [number, number][] = [];
    for (const [q, r] of edge) {
      for (const [nq, nr] of neighbors(q, r)) {
        const k = key(nq, nr);
        const hex = state.hexes[k];
        if (!hex || steps.has(k) || f.avoid?.includes(hex.terrain)) continue;
        steps.set(k, d);
        next.push([nq, nr]);
        const cost = f.cost === 'free' ? 0 : f.cost === 'perSpace' ? d : d === 1 ? 0 : 2;
        if (cost <= p.movePoints && (f.assault ? isAssault(hex, p) && !(state.rules >= 9 && occupied(state, p, hex)) : safeSpace(state, p, hex))) out.set(k, cost);
      }
    }
    edge = next;
  }
  return out;
}

/**
 * The Move a `move` action spends: the terrain's cost on foot; for a flight, what the flight charges for that landing
 * (Wings of Wind: 1 for each space of the way; Underground Travel: nothing; the Flight skill: 0 or 2).
 */
export function moveCost(state: GameState, action: Extract<Action, { type: 'move' }>): number {
  const p = state.players[currentPlayerId(state)!];
  if (action.fly) return flyTargets(state, p).get(key(action.q, action.r)) ?? 0;
  return enterCost(state, p, state.hexes[key(action.q, action.r)]) ?? 0;
}

// ---------------------------------------------------------------- interaction with locals

/** Which Unit recruitment icon the site under the hero offers, if any. 'any' is the White city. */
function recruitSite(hex: Hex, p: Player): string | null {
  switch (hex.site) {
    case 'village': return 'village';
    case 'monastery': return hex.burned ? null : 'monastery';
    case 'keep': return hex.owner === p.id ? 'keep' : null;
    case 'mageTower': return hex.owner !== undefined ? 'mageTower' : null;
    case 'city': return cityConquered(hex) ? (hex.color === 'white' ? 'any' : 'city') : null;
    default: return null;
  }
}

/** Influence available here, counting the one-off Reputation modifier and city Shields. Null: locals refuse to deal. */
function influenceHere(p: Player, hex: Hex): number | null {
  if (p.interacted) return p.influencePoints;
  // Arcane Disguise: the hero's Reputation is not looked at this turn.
  const modifier = p.ignoreReputation ? 0 : reputationModifier(p.reputation);
  if (modifier === null) return null;
  return p.influencePoints + modifier + (hex.site === 'city' ? hex.shields?.[p.id] ?? 0 : 0);
}

function interact(p: Player, hex: Hex, cost: number): void {
  p.influencePoints = influenceHere(p, hex)! - cost;
  p.interacted = true;
  p.movePoints = 0;
  p.actionsTaken++;
}

function interactionActions(state: GameState, p: Player, hex: Hex): Action[] {
  const influence = influenceHere(p, hex);
  if (influence === null) return [];
  const actions: Action[] = [];
  const healing = hex.site === 'village' ? HEALING_COST.village : hex.site === 'monastery' && !hex.burned ? HEALING_COST.monastery : null;
  const hurt = p.hand.includes(WOUND) || p.units.some((u) => u.wounds > 0);
  if (healing !== null && hurt && influence >= healing) actions.push({ type: 'buyHealing' });

  const icon = p.noRecruit ? null : recruitSite(hex, p);
  const discount = p.recruitDiscount?.amount ?? 0;
  if (icon) {
    const seen = new Set<string>();
    state.offers.units.forEach((id, index) => {
      const unit = UNIT[id];
      if (seen.has(id)) return;
      if (icon !== 'any' && !unit.recruitAt.includes(icon as never)) return;
      const cost = Math.max(0, unit.cost - discount);
      // Under Bonds of Loyalty a Unit costs 5 less, and has a place of its own.
      const bonds = bondsFree(p) && Math.max(0, cost - BONDS_DISCOUNT) <= influence;
      if (cost > influence && !bonds) return;
      seen.add(id);
      if (bonds) actions.push({ type: 'recruit', index, bonds: true });
      if (cost > influence) return;
      if (commandFree(p)) actions.push({ type: 'recruit', index });
      else if (!bonds) p.units.forEach((u, disband) => { if (!u.bonded) actions.push({ type: 'recruit', index, disband }); });
    });
  }

  const conquered = cityConquered(hex);
  if ((hex.site === 'mageTower' && hex.owner !== undefined) || (conquered && hex.color === 'blue')) {
    if (influence >= SPELL_COST) {
      state.offers.spells.forEach((id, index) => {
        // From rules 8 the hero says which mana pays; before, the first there was.
        const ways = paymentSets(state, p, CARDS[id].color!);
        for (const pays of state.rules >= 8 ? ways : ways.slice(0, 1)) actions.push({ type: 'buy', item: 'spell', index, payment: pays[0], ...(pays[1] ? { tax: pays[1] } : {}) });
      });
    }
  }
  if (conquered && hex.color === 'green' && influence >= ADVANCED_ACTION_COST) {
    state.offers.advanced.forEach((_, index) => actions.push({ type: 'buy', item: 'advancedAction', index }));
    // Or the top card of the deck, unseen (rules 8).
    if (state.rules >= 8 && state.decks.advanced.length) actions.push({ type: 'buy', item: 'advancedAction', index: -1 });
  }
  // A monastery teaches the Advanced Actions among the Units (rules 8).
  if (hex.site === 'monastery' && !hex.burned && influence >= ADVANCED_ACTION_COST) {
    state.offers.monastery?.forEach((_, index) => actions.push({ type: 'buy', item: 'advancedAction', index, monastery: true }));
  }
  if (conquered && hex.color === 'red' && influence >= ARTIFACT_COST && state.decks.artifacts.length > 0) {
    actions.push({ type: 'buy', item: 'artifact' });
  }
  return actions;
}

// ---------------------------------------------------------------- cards, units and skills

/** Where a flight could end if it were begun now, by space, with what each landing costs in Move. */
export function flightReach(state: GameState, p: Player, flight: NonNullable<Player['flight']>): Map<string, number> {
  return flyTargets(state, { ...p, flight });
}

/** A flight is begun only where it can end: with nowhere to land, the card would be spent for nothing (Sam, 2026-12-29). */
function landing<T extends Action>(state: GameState, p: Player, actions: T[]): T[] {
  if (past.all) return actions;
  const known = new Map<string, boolean>();
  return actions.filter((a) => {
    const flight = 'ops' in a ? a.ops.find((o): o is Extract<Op, { op: 'flight' }> => o.op === 'flight') : undefined;
    if (!flight) return true;
    const { op: _op, ...f } = flight;
    const sig = JSON.stringify(f);
    if (!known.has(sig)) known.set(sig, flightReach(state, p, f).size > 0);
    return known.get(sig)!;
  });
}

/** What a card played sideways gives now, before anything a card or Skill adds to a single Attack, Block or Move. */
export function sidewaysValue(p: Player, cardId: string): number {
  if (p.swordSide) return p.swordSide;
  const b = p.sidewaysBoost;
  if (!b) return 1;
  const type = CARDS[cardId].type ?? 'basic';
  if (b.advancedValue && type !== 'basic') return b.advancedValue;
  if (b.noDiceValue && p.diceUsed === 0) return b.noDiceValue;
  // Universal Power: more for an Action or Spell of the colour of the mana added.
  if (b.colorValue && b.color && CARDS[cardId].color === b.color && type !== 'artifact') return b.colorValue;
  return b.value;
}

/** Ways to pay for an effect, each with the options that follow once it is paid. */
function paidResolutions(state: GameState, p: Player, payments: Payment[][], resolve: (s: GameState, sp: Player) => Op[][]): Op[][] {
  const out: Op[][] = [];
  for (const pays of payments) {
    const paid = fork(state);
    const pp = paid.players[p.id];
    const ops = pays.map((payment) => ({ op: 'pay', payment }) as Op);
    applyOps(paid, pp, ops);
    for (const rest of resolve(paid, pp)) out.push([...ops, ...rest]);
  }
  return out;
}

function cardActions(state: GameState, p: Player): Action[] {
  const actions: Action[] = [];
  const phase = state.combat?.phase ?? null;
  const seen = new Set<string>();
  p.hand.forEach((cardId, handIndex) => {
    if (cardId === WOUND || seen.has(cardId)) return;
    seen.add(cardId);
    const card = cardOf(state, cardId);
    const type = card.type ?? 'basic';
    const n = sidewaysValue(p, cardId);
    if (phase === null) {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysMove', ops: [{ op: 'move', n }] });
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysInfluence', ops: [{ op: 'influence', n }] });
    } else if (phase === 'attack') {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysAttack', ops: [{ op: 'attack', n, kind: 'melee', element: 'physical' }] });
    } else if (phase === 'block') {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysBlock', ops: [{ op: 'block', n, element: 'physical' }] });
      if (cumbersomeHere(state.combat!)) actions.push({ type: 'playCard', handIndex, mode: 'sidewaysMove', ops: [{ op: 'move', n }] });
    }

    // Resolve against the state as it will be once the card has left the hand.
    const after = fork(state);
    const ap = after.players[p.id];
    ap.hand.splice(handIndex, 1);
    const colour = card.color ? paymentSets(after, ap, card.color) : [];
    // Action cards and Artifacts are free to play; Spells always cost mana of their colour.
    const basicPayments = type === 'spell' ? colour : [[]];
    for (const ops of paidResolutions(after, ap, basicPayments, (s, sp) => resolutions(s, sp, card.basic))) {
      actions.push({ type: 'playCard', handIndex, mode: 'basic', ops });
    }
    // The strong effect: mana of the card's colour; a Spell also needs black mana (night only); an Artifact is thrown away.
    const strongPayments =
      type === 'artifact' ? [[]]
      : type === 'spell' ? colour.flatMap((c) => {
          const paid = fork(after);
          applyOps(paid, paid.players[p.id], c.map((payment) => ({ op: 'pay', payment })));
          return blackPayments(paid, paid.players[p.id]).map((b) => [...c, b]);
        })
      : colour;
    for (const ops of paidResolutions(after, ap, strongPayments, (s, sp) => resolutions(s, sp, card.strong))) {
      actions.push({ type: 'playCard', handIndex, mode: 'strong', ops });
    }
    // Shapeshift: a Basic Action's Move, Attack or Block may be had as one of the other two.
    if (p.shapeshift && type === 'basic') {
      const seenShift = new Set<string>();
      for (const [mode, effect, payments] of [['basic', card.basic, basicPayments], ['strong', card.strong, strongPayments]] as const) {
        for (const to of ['move', 'attack', 'block'] as const) {
          const shifted = shiftEffect(effect, to);
          if (!shifted) continue;
          for (const ops of paidResolutions(after, ap, payments, (s, sp) => resolutions(s, sp, shifted))) {
            let paid = 0;
            while (ops[paid]?.op === 'pay') paid++;
            const marked: Op[] = [...ops.slice(0, paid), { op: 'shifted' }, ...ops.slice(paid)];
            const sig = `${mode} ${JSON.stringify(marked)}`;
            if (!seenShift.has(sig)) seenShift.add(sig), actions.push({ type: 'playCard', handIndex, mode, ops: marked });
          }
        }
      }
    }
    if (phase === null && mayRest(state, p)) actions.push({ type: 'rest', handIndex });
  });
  return landing(state, p, heightened(state, p, actions));
}

/** What Ambush and Deadly Aim add to the first card that attacks or blocks. */
function heightened(state: GameState, p: Player, actions: Action[]): Action[] {
  const phase = state.combat?.phase ?? null;
  // Ambush: the first card that attacks or blocks this turn gives more, whichever comes first.
  const ambush = p.ambush;
  if (ambush && phase) {
    for (const a of actions) {
      // (A card played sideways is played as Attack 1 or Block 1, so from rules 7 it counts too.)
      if (a.type !== 'again' && (a.type !== 'playCard' || (state.rules < 7 && a.mode.startsWith('sideways')))) continue;
      const at = a.ops.findIndex((o) => o.op === 'attack' || o.op === 'block');
      if (at >= 0) a.ops = a.ops.map((o, i) => (i !== at ? o : o.op === 'attack' ? { ...o, n: o.n + ambush.attack } : o.op === 'block' ? { ...o, n: o.n + ambush.block } : o));
    }
  }
  // Deadly Aim: the next card that attacks gives 1 more in the Ranged and Siege phase, 2 more in the Attack phase.
  const aim = p.cardAttackBonus;
  if (aim && (phase === 'ranged' || phase === 'attack')) {
    const bonus = phase === 'ranged' ? aim.ranged : aim.melee;
    for (const a of actions) {
      if (a.type !== 'playCard' && a.type !== 'again') continue;
      const at = a.ops.findIndex((o) => o.op === 'attack');
      if (at >= 0) a.ops = a.ops.map((o, i) => (i === at && o.op === 'attack' ? { ...o, n: o.n + bonus } : o));
    }
  }
  return actions;
}

/** An effect with its fixed Move, Attack and Block turned into `to`; null if there is nothing to turn. */
function shiftEffect(e: Effect, to: 'move' | 'attack' | 'block'): Effect | null {
  const made = (amount: number, element?: Effect extends { element?: infer E } ? E : never): Effect =>
    to === 'move' ? { kind: 'move', amount }
    : to === 'attack' ? { kind: 'attack', amount, ...(element ? { element } : {}) }
    : { kind: 'block', amount, ...(element ? { element } : {}) };
  switch (e.kind) {
    case 'move': return to === 'move' ? null : made(e.amount);
    case 'attack': return to === 'attack' ? null : made(e.amount, e.element as never);
    case 'block': return to === 'block' ? null : made(e.amount, e.element as never);
    case 'choice': {
      const options = e.options.map((o) => shiftEffect(o, to)).filter((o): o is Effect => o !== null);
      return options.length ? { kind: 'choice', options } : null;
    }
    case 'all': {
      const parts = e.effects.map((x) => shiftEffect(x, to));
      return parts.some((x) => x !== null) ? { kind: 'all', effects: e.effects.map((x, i) => parts[i] ?? x) } : null;
    }
    default: return null;
  }
}

const GLORY = 'banner-of-glory';
const FEAR = 'banner-of-fear';
const PROTECTION = 'banner-of-protection';
const COURAGE = 'banner-of-courage';
const glorious = (p: Player, u: PlayerUnit): boolean => p.gloryAll || u.banner === GLORY;

/**
 * What is added to every Attack and Block of a Unit as things stand: Into the Heat (this combat), a Banner of Glory,
 * and 1 less under a rival's Wolf's Howl. (Leadership, which goes to one of them once, is not in it.)
 */
export function unitBonus(state: GameState, p: Player, u: PlayerUnit): number {
  // Wolf's Howl, used by a rival, takes 1 off them all.
  const howl = state.center.howl !== null && state.center.howl !== p.id ? -1 : 0;
  return (state.combat?.unitBonus ?? 0) + (glorious(p, u) ? 1 : 0) + howl;
}

/** What a Unit's Attacks and Blocks gain from Into the Heat, a Banner of Glory, and (once) Leadership. */
function unitBoosted(state: GameState, p: Player, u: PlayerUnit, ops: Op[]): Op[] {
  const flat = unitBonus(state, p, u);
  const lead = p.unitBoost;
  if (!flat && !lead) return ops;
  let led = false;
  return ops.map((o) => {
    if (o.op !== 'attack' && o.op !== 'block') return o;
    let n = Math.max(0, o.n + flat);
    // Leadership: +3 to a Block, +2 to an Attack, +1 to a Ranged Attack, nothing to a Siege Attack; one of them.
    const extra = !lead || led ? 0 : o.op === 'block' ? lead.block : o.kind === 'melee' ? lead.attack : o.kind === 'ranged' ? lead.ranged : 0;
    if (extra) led = true;
    n += extra;
    return { ...o, n };
  });
}

function unitActions(state: GameState, p: Player): Action[] {
  const c = state.combat;
  const actions: Action[] = [];
  const seen = new Set<string>();
  p.units.forEach((u, unit) => {
    // Where Units cannot follow, only the one bound by Bonds of Loyalty fights.
    if (c?.noUnits && !u.bonded) return;
    const sig = u.banner || u.bonded ? `${u.id} ${u.banner ?? ''} ${u.bonded ? 'b' : ''} ${u.bannerUsed ? 'u' : ''}` : u.id;
    // Banner of Courage: once a Round, outside combat, its Unit is made ready again.
    if (u.banner === COURAGE && u.spent && !u.bannerUsed && !c && !seen.has(`ready ${sig}`)) {
      seen.add(`ready ${sig}`);
      actions.push({ type: 'useUnit', unit, ability: unitAbilitiesOf(state, u.id).length, ops: [{ op: 'readyUnit', unit }, { op: 'bannerFlip', unit }] });
    }
    if (u.spent || u.wounds > 0 || seen.has(sig)) return;
    seen.add(sig);
    unitAbilitiesOf(state, u.id).forEach((ability, index) => {
      const payments = ability.black ? blackPayments(state, p).map((x) => [x]) : ability.mana ? paymentSets(state, p, ability.mana) : [[]];
      for (const ops of paidResolutions(state, p, payments, (s, sp) => resolutions(s, sp, ability.effect))) {
        if (ops.some((o) => o.op !== 'pay')) actions.push({ type: 'useUnit', unit, ability: index, ops: unitBoosted(state, p, u, ops) });
      }
    });
    // Banner of Fear: in the Block phase its Unit is spent to cancel one enemy attack, for 1 Fame.
    if (u.banner === FEAR && c?.phase === 'block') {
      for (const target of standing(c)) {
        const e = c.enemies[target];
        if (!enemyAttack(e) || e.noAttack || e.blocked) continue;
        actions.push({ type: 'useUnit', unit, ability: unitAbilitiesOf(state, u.id).length, ops: [{ op: 'enemy', target, noAttack: true }, { op: 'fame', n: 1 }] });
      }
    }
  });
  return actions;
}

function skillActions(state: GameState, p: Player): Action[] {
  const actions: Action[] = [];
  for (const s of p.skills) {
    if (s.flipped && !s.usedThisTurn && state.rules >= 3 && !state.combat) {
      // Two of Krang's Skills can be turned face up again: Shamanic Ritual as the turn's action, Arcane Disguise for a green mana.
      if (s.id === RITUAL && !p.actionDone && !p.rested && !p.interacted) actions.push({ type: 'useSkill', skill: s.id, ops: [{ op: 'unflip', skill: s.id, action: true }] });
      if (s.id === DISGUISE) for (const pays of paymentSets(state, p, 'green')) actions.push({ type: 'useSkill', skill: s.id, ops: [...pays.map((payment) => ({ op: 'pay', payment }) as Op), { op: 'unflip', skill: s.id }] });
    }
    if (s.flipped || s.usedThisTurn) continue;
    for (const ops of resolutions(state, p, skillEffectOf(state, s.id))) {
      if (ops.length) actions.push({ type: 'useSkill', skill: s.id, ops });
    }
  }
  return actions;
}

/** Ways to spend the Healing kept this turn: 1 on a Wound in hand, or a Unit's level on one of its Wounds. */
function healUnitActions(p: Player): Action[] {
  const actions: Action[] = [];
  if (p.healPoints >= 1 && p.hand.includes(WOUND)) actions.push({ type: 'healWound' });
  p.units.forEach((u, unit) => {
    if (u.wounds > 0 && p.healPoints >= UNIT[u.id].level) actions.push({ type: 'healUnit', unit });
  });
  return actions;
}

// ---------------------------------------------------------------- pending choices

function pendingTacticActions(state: GameState, p: Player): Action[] {
  switch (state.pendingTactic!.kind) {
    case 'rethink': return cardSubsets(p.hand, 0, 3).map((handIndices) => ({ type: 'rethink', handIndices }));
    case 'manaSteal': {
      const seen = new Set<string>();
      const out: Action[] = [];
      state.source.forEach((d, index) => {
        if (d.takenBy !== null || !isBasic(d.color) || seen.has(d.color)) return;
        seen.add(d.color);
        out.push({ type: 'stealDie', index });
      });
      return out;
    }
    case 'preparation': return [...new Set(p.deck)].sort().map((cardId) => ({ type: 'prepare', card: cardId }));
  }
}

/** Options for the end-of-turn choice at the head of the queue. */
function claimActions(state: GameState, p: Player): Action[] {
  const head = p.pending[0];
  switch (head.kind) {
    case 'spell': return state.offers.spells.map((_, index) => ({ type: 'claim', index }));
    case 'advancedAction': return state.offers.advanced.map((_, index) => ({ type: 'claim', index }));
    case 'artifact': return head.options!.map((_, index) => ({ type: 'claim', index }));
    // (A colour with three crystals already has no room for one more.)
    case 'crystal': return BASIC_COLORS.flatMap((color, index): Action[] => (p.crystals[color] < MAX_CRYSTALS ? [{ type: 'claim', index }] : []));
    case 'unit': {
      const out: Action[] = [{ type: 'claim', index: -1 }];
      state.offers.units.forEach((_, index) => {
        if (commandFree(p)) out.push({ type: 'claim', index });
        if (bondsFree(p)) out.push({ type: 'claim', index, bonds: true });
        if (!commandFree(p) && !bondsFree(p)) p.units.forEach((u, disband) => { if (!u.bonded) out.push({ type: 'claim', index, disband }); });
      });
      return out;
    }
    case 'levelUp': {
      const out: Action[] = [];
      const actions = state.offers.advanced.map((_, index) => index);
      // Take one of your two revealed Skills with any Advanced Action, or a common Skill with the lowest one.
      for (const skill of head.skills!) for (const index of actions.length ? actions : [-1]) out.push({ type: 'claim', index, skill });
      // (From rules 8 the common Skills are other heroes' alone: one of your own turned down is gone for you.)
      for (const skill of state.commonSkills) if (state.rules < 8 || SKILL[skill].hero !== p.hero) out.push({ type: 'claim', index: actions.length ? 0 : -1, skill });
      if (out.length === 0) for (const index of actions) out.push({ type: 'claim', index });
      return out.length ? out : [{ type: 'claim', index: -1 }];
    }
  }
}

/**
 * Rewards still to claim that could come before the one at the head, one of each kind (rules 8: the hero picks the
 * order). Level-ups wait until every reward is claimed. A reward brought to the front is claimed before another is.
 */
function rewardOrder(state: GameState, p: Player): Action[] {
  if (state.rules < 8 || state.endOfTurn?.picked) return [];
  const seen = new Set<string>(p.pending[0] ? [p.pending[0].kind] : []);
  if (seen.has('levelUp')) return [];
  return p.pending.flatMap((c, at): Action[] => {
    if (c.kind === 'levelUp' || seen.has(c.kind)) return [];
    seen.add(c.kind);
    return [{ type: 'rewardFirst', at }];
  });
}

/** The spaces one step can reach: those next to the hero, and under Space Bending those two away as well. */
function stepsFrom(p: Player): [number, number][] {
  const near = neighbors(p.q, p.r);
  if (!p.spaceBending) return near;
  const far: [number, number][] = [];
  for (let dq = -2; dq <= 2; dq++) for (let dr = -2; dr <= 2; dr++) if (distance(0, 0, dq, dr) === 2) far.push([p.q + dq, p.r + dr]);
  return [...near, ...far];
}

/**
 * The next steps on foot, each with its Move: the spaces next to the hero (and, under Space Bending, those two away)
 * that the hero has the Move for.
 */
export function footSteps(state: GameState, p: Player): Map<string, number> {
  const walk = new Map<string, number>();
  const beside = p.spaceBending ? [] : adjacentEnemies(state, p.q, p.r);
  for (const [q, r] of stepsFrom(p)) {
    const hex = state.hexes[key(q, r)];
    if (!hex || hex.enemy) continue;
    const cost = enterCost(state, p, hex);
    if (cost === null || cost > p.movePoints) continue;
    // Another hero's space can be walked through from rules 9 on (before that it was closed), but not where the step
    // would start a fight there: into a keep whose owner is at home, or past a rampaging enemy.
    if (occupied(state, p, hex) && (state.rules < 9 || isAssault(hex, p) || adjacentEnemies(state, q, r).some((e) => beside.includes(e)))) continue;
    walk.set(key(q, r), cost);
  }
  return walk;
}

/**
 * The rampaging enemies a step on foot from where the hero stands to (q, r) provokes: those beside both spaces.
 * (Nobody is provoked by a hero stepping through bent space.)
 */
export function provokedBy(state: GameState, p: Player, q: number, r: number): string[] {
  if (p.spaceBending) return [];
  const before = adjacentEnemies(state, p.q, p.r);
  return adjacentEnemies(state, q, r).filter((k) => before.includes(k));
}

// ---------------------------------------------------------------- legal actions

const crystalChoice = (p: Player): Action[] => (p.crystalChoices[0] ?? BASIC_COLORS).map((color) => ({ type: 'chooseCrystal', color }));

/** Maximal Effect: what the card thrown away can do this time. */
function againActions(state: GameState, p: Player): Action[] {
  const { card, strong } = p.again!;
  const def = cardOf(state, card);
  const actions = resolutions(state, p, strong ? def.strong : def.basic).map((ops): Action => ({ type: 'again', ops: structuredClone(ops) }));
  return heightened(state, p, p.rested || p.actionDone ? cutDown(p, actions) : actions);
}

/** Those offered: once the hero cannot move any more, none that only gives Move, unless the card has nothing else to do. */
function againOffered(state: GameState, p: Player): Action[] {
  const actions = againActions(state, p);
  const useful = cutDown(p, actions);
  return past.all ? [...actions, ...useful] : useful.length ? useful : actions;
}

/** The plays that games already played may hold in their record, though the rules no longer offer them (see `past`). */
export const pastActions = (state: GameState): Action[] => asPast('all', () => legalActions(state));

export function legalActions(state: GameState): Action[] {
  const pid = currentPlayerId(state);
  if (pid === null) return [];
  const p = state.players[pid];
  const read = state.mindRead;
  if (read) {
    // Mind Read: a hero with more than one card of the colour picks which to give up.
    if (read.queue.length) return mindReadCards(p, read.color).map((card) => ({ type: 'yield', handIndex: p.hand.indexOf(card) }));
    // Mind Steal: its caster may keep one of the Action cards given up.
    return [...mindStealPicks(state).map((index): Action => ({ type: 'mindSteal', index })), { type: 'mindSteal', index: -1 }];
  }
  // The deck ran out in the draw: Long Night may bring three cards back and go on with it.
  if (state.endOfTurn?.owed) return [{ type: 'longNight' }, { type: 'finishTurn' }];
  if (state.endOfTurn?.confirm) {
    const tidy = tidyActions(state, p);
    // A turn in which no card was used ends with a discard (rules 8).
    return state.endOfTurn.owes && tidy.length ? tidy : [...tidy, { type: 'finishTurn' }];
  }
  if (state.endOfTurn) return [...claimActions(state, p), ...rewardOrder(state, p)];
  // A new Round is about to begin: Banners may be shuffled back into their owner's deck.
  if (state.bannerQueue?.length) return [...bannered(p).map((unit): Action => ({ type: 'takeBanner', unit })), { type: 'keepBanners' }];
  if (state.pendingTactic) return pendingTacticActions(state, p);
  if (state.phase === 'tactics') return state.availableTactics.map((tactic) => ({ type: 'chooseTactic', tactic }));

  // A crystal to choose is chosen at once, in a fight too (Sam, 2026-12-29: its mana may be wanted there).
  if (p.pendingCrystals > 0 && !past.all) return crystalChoice(p);
  // Maximal Effect goes on with the card thrown away before anything else is done.
  if (p.again) return [...againOffered(state, p), ...(state.rules >= 7 && p.drawOwed && longNightReady(state, p) ? [{ type: 'longNight' } as Action] : [])];

  const c = state.combat;
  if (c) {
    if (c.phase === 'damage') {
      // The hero can always take what is left; an unwounded Unit can absorb its Armor's worth first.
      const actions: Action[] = [];
      const seen = new Set<string>();
      p.units.forEach((u, to) => {
        const sig = u.banner || u.bonded ? `${u.id} ${u.banner ?? ''} ${u.bonded ? 'b' : ''}` : u.id;
        if (u.wounds > 0 || u.damaged || seen.has(sig) || (c.noUnits && !u.bonded)) return;
        seen.add(sig);
        actions.push({ type: 'assignDamage', to });
      });
      if (state.rules >= 8 && c.unitsNoDamage) actions.length = 0;
      actions.push({ type: 'assignDamage', to: -1 });
      if (state.rules < 8) return actions;
      // Another unblocked enemy may come first, as long as nothing of this one's damage is dealt yet.
      actions.push(...attackOrder(p, c).map((target): Action => ({ type: 'nextAttack', target })));
      // Special effects work here as in every phase.
      return [...actions, ...damagePlays(state, p), ...wingsActions(state, c)];
    }
    const actions = [...cardActions(state, p), ...unitActions(state, p), ...skillActions(state, p)];
    // Agility: Move kept for the fight becomes Attack, one for one, or (strong) Ranged Attack, two for one.
    if (p.agility && c.moveLeft > 0 && c.phase === 'attack') actions.push({ type: 'agility', to: 'melee' });
    if (p.agility?.ranged && c.moveLeft >= 2 && c.phase === 'ranged') actions.push({ type: 'agility', to: 'ranged' });
    // Wings of Night: each further enemy stopped costs 1 Move more than the one before.
    if (c.phase === 'ranged' || c.phase === 'block') actions.push(...wingsActions(state, c));
    if (c.phase === 'block') {
      // Diplomacy: Influence kept for the fight becomes Block.
      if (p.diplomacy && c.influenceLeft > 0) actions.push({ type: 'parley' });
      for (const i of standing(c)) if (canBlock(c, i)) actions.push({ type: 'block', target: i });
      // Move gathered in this phase slows a Cumbersome enemy: 1 off its attack for each point.
      if (p.movePoints > 0) {
        for (const i of standing(c)) {
          const e = c.enemies[i];
          if (!e.blocked && !e.noAttack && enemyAbilities(e).includes('cumbersome') && (enemyAttack(e)?.value ?? 0) > 0) actions.push({ type: 'cumber', target: i });
        }
      }
    } else {
      for (const targets of subsets(standing(c))) if (canDefeat(c, targets)) actions.push({ type: 'attack', targets });
    }
    // Ice Shield weakens the enemy it is meant for even when the Block falls short.
    if (c.phase === 'block') for (const i of standing(c)) if (canBlockShort(state, c, i)) actions.push({ type: 'shortBlock', target: i });
    if (state.rules >= 7 && longNightReady(state, p)) actions.push({ type: 'longNight' });
    actions.push({ type: 'endPhase' });
    return actions;
  }

  if (p.pendingCrystals > 0) return crystalChoice(p);
  const night = state.time === 'night';
  const unused = !p.tacticFlipped;
  // The end of the Round is announced and no card is left, in hand or deck: the turn is given up (rules 8), unless a
  // Long Night brings cards back.
  if (state.rules >= 8 && state.endAnnouncedBy !== null && p.actionsTaken === 0 && !p.rested && !p.actionDone && !p.hand.length && !p.deck.length && !p.ranOut
    && !(night && p.tactic === 6 && !p.tacticFlipped && p.tacticStore.length)) {
    return [{ type: 'forfeit' }, ...(longNightReady(state, p) ? [{ type: 'longNight' } as Action] : [])];
  }
  // The Right Moment (day 6): once a day, book another turn straight after this one.
  const rightMoment: Action[] =
    !night && p.tactic === 6 && unused && state.endAnnouncedBy === null ? [{ type: 'rightMoment' }] : [];
  if (p.rested || p.actionDone) {
    // After the turn's action (a fight, dealing with locals) or a rest the hero cannot move, interact or take another
    // action, but cards, Units and Skills still work for what applies then: Heal above all, and special effects
    // such as mana and crystals (G106). A use that gives Move or Influence besides is had for the rest of it; nothing is
    // turned sideways. Puppet Master may still keep the token of an enemy brought down this turn.
    const after = cutDown(p, [...cardActions(state, p), ...unitActions(state, p), ...skillActions(state, p)]
      .filter((a) => (a.type === 'playCard' ? !a.mode.startsWith('sideways') : a.type === 'useUnit' || a.type === 'useSkill')));
    const refill: Action[] = state.rules >= 7 && longNightReady(state, p) ? [{ type: 'longNight' }] : [];
    return [...rightMoment, ...refill, ...after, ...healUnitActions(p), { type: 'endTurn' }];
  }

  // Sparing Power (night 6): a choice owed before each turn begins.
  if (night && p.tactic === 6 && unused && !p.sparingDone && p.actionsTaken === 0) {
    const options: Action[] = [{ type: 'sparingPower', choice: 'take' }];
    if (p.deck.length > 0) options.unshift({ type: 'sparingPower', choice: 'stash' });
    return options;
  }
  // Long Night (night 2): once a night, an empty deck gets 3 random cards back from the discard pile.
  const longNight: Action[] = longNightReady(state, p) ? [{ type: 'longNight' }] : [];

  const hasCards = p.hand.length > 0;
  const playable = p.hand.some((cardId) => cardId !== WOUND);
  const freshTurn = p.actionsTaken === 0;
  const canAnnounce = freshTurn && p.deck.length === 0 && state.endAnnouncedBy === null && !p.ranOut;
  // With nothing left to draw or hold, ending the round is the only option.
  if (canAnnounce && !hasCards) return [{ type: 'announceEndOfRound' }, ...longNight];
  const actions: Action[] = [...(canAnnounce ? [{ type: 'announceEndOfRound' } as Action] : []), ...longNight, ...rightMoment];
  // A hand of nothing but Wounds can only be slowly recovered. (From rules 8 special effects and Healing come before
  // that, as in any turn: below.)
  if (hasCards && !playable && freshTurn && state.rules < 8) return [...actions, { type: 'slowRecovery' }];

  const plays = [...cardActions(state, p), ...unitActions(state, p), ...skillActions(state, p)];
  // (Games already played hold Move played after dealing with the locals in their record.)
  actions.push(...(past.all && p.interacted ? plays : []), ...cutDown(p, plays), ...healUnitActions(p));
  // Nothing but Wounds left after a card that healed: the hero may still rest, and recovers slowly.
  if (hasCards && !playable && mayRest(state, p)) actions.push({ type: 'slowRecovery' });

  const here = state.hexes[key(p.q, p.r)];
  // From rules 8, holding nothing but Wounds and no card used yet, the hero can meet the turn's one card (rulebook, p. 6)
  // only by resting: no moving, fighting or dealing before that. Special effects, Healing, a swap by Midnight Meditation
  // and what is drawn by plunder come first if the hero likes, and so does a Skill that itself uses up a Wound.
  if (state.rules >= 8 && hasCards && !playable && !p.cardsUsed && mayRest(state, p)) {
    if (here.site === 'village' && freshTurn && !p.plundered) actions.push({ type: 'plunder' });
    if (night && p.tactic === 4 && unused && freshTurn) for (const handIndices of cardSubsets(p.hand, 1, 5)) actions.push({ type: 'meditate', handIndices });
    return actions.filter((a) => !('ops' in a) || quietUse(a.ops) || a.ops.some((o) => o.op === 'playWound' || o.op === 'discard'));
  }
  // On another hero's space nothing can be done with the place itself, nor is anyone challenged from it.
  const passing = passingThrough(state, p);
  if (!passing) actions.push(...interactionActions(state, p, here));
  // Learning: once this turn, an Advanced Action from the offer for Influence, wherever the hero stands.
  if (p.learning && p.influencePoints >= p.learning.cost) {
    state.offers.advanced.forEach((_, index) => actions.push({ type: 'buy', item: 'advancedAction', index, learn: true }));
  }
  // A turn must use at least one card while the hero still holds a playable one.
  const mayEnd = p.cardsUsed > 0 || !playable;
  if (p.interacted) {
    if (mayEnd) actions.push({ type: 'endTurn' });
    return actions;
  }
  if (here.site === 'village' && freshTurn && !p.plundered && !passing) actions.push({ type: 'plunder' });
  if (here.site === 'monastery' && !here.burned && !passing) actions.push({ type: 'burnMonastery' });
  if (!passing && canEnterSite(state, p, here)) {
    actions.push({ type: 'enterSite' });
    const altar = altarHere(state, p);
    if (altar) for (const pays of altarWays(state, p, altar)) actions.push({ type: 'enterSite', pays });
  }

  // Midnight Meditation (night 4): once a night, before a turn, swap up to 5 hand cards for fresh ones.
  if (night && p.tactic === 4 && unused && freshTurn) {
    for (const handIndices of cardSubsets(p.hand, 1, 5)) actions.push({ type: 'meditate', handIndices });
  }
  // Mana Search (night 3): once a turn, before taking Source mana, re-roll up to 2 dice, depleted gold first.
  if (night && p.tactic === 3 && !p.manaSearchUsed && p.diceUsed === 0) {
    const free = state.source.map((d, i) => (d.takenBy === null ? i : -1)).filter((i) => i >= 0);
    const gold = free.filter((i) => state.source[i].color === 'gold').length;
    // Every allowed choice of dice, even two of the same colour: the player ticks the very dice they mean.
    for (const dice of subsets(free)) {
      if (dice.length > 2) continue;
      if (dice.filter((i) => state.source[i].color === 'gold').length !== Math.min(dice.length, gold)) continue;
      actions.push({ type: 'manaSearch', dice });
    }
  }

  const walk = footSteps(state, p);
  // Through the air or under the ground: Flight, Wings of Wind, Underground Travel. A space is offered one way
  // only: by flight, unless walking there is cheaper.
  const fly = flyTargets(state, p);
  for (const [k, cost] of fly) {
    if (walk.has(k) && walk.get(k)! < cost) continue;
    const [q, r] = k.split(',').map(Number);
    actions.push({ type: 'move', q, r, fly: true });
  }
  for (const [k, cost] of walk) {
    if (fly.has(k) && fly.get(k)! <= cost) continue;
    const [q, r] = k.split(',').map(Number);
    actions.push({ type: 'move', q, r });
  }
  for (const [i, j] of exploreTargets(state, p)) actions.push({ type: 'explore', i, j });
  // Savage Harvesting: straight after a step, a coloured card may be traded for a crystal.
  if (p.harvest > 0 && p.harvestReady) {
    const seen = new Set<string>();
    p.hand.forEach((cardId, handIndex) => {
      if (!CARDS[cardId].color || seen.has(cardId)) return;
      seen.add(cardId);
      actions.push({ type: 'harvest', handIndex });
    });
  }
  if (!passing) for (const targets of subsets(adjacentEnemies(state, p.q, p.r))) actions.push({ type: 'challenge', targets });

  if (mayEnd) actions.push({ type: 'endTurn' });
  return actions;
}

// ---------------------------------------------------------------- combat flow

const combatant = (enemyId: string, extra: Partial<CombatEnemy> = {}): CombatEnemy => ({
  enemyId, hexKey: null, defeated: false, blocked: false, summonedId: null,
  fromGarrison: false, siteFortified: false, temp: false, halfFame: false,
  noAttack: false, armorMod: 0, attackBonus: 0, extraAbilities: [], loseFort: false, loseRes: false, dealt: false,
  ...extra,
});

/** A city defender, with the bonus its city gives: White armor, Blue elemental attack, Red brutal, Green poison. */
function cityDefender(enemyId: string, color: BasicColor, rules: number): CombatEnemy {
  const e = combatant(enemyId, { fromGarrison: true, siteFortified: true });
  const element = ENEMY[enemyId].attack?.element;
  if (color === 'white') e.armorMod = 1;
  if (color === 'blue' && element && element !== 'physical') e.attackBonus = element === 'coldFire' ? 1 : 2;
  if (color === 'red' && element === 'physical') e.extraAbilities = ['brutal'];
  if (color === 'green' && element === 'physical') e.extraAbilities = ['poison'];
  // A summoner has no attack of its own: in the Red city what it summons is Brutal (the FAQ rules on that city alone).
  if (rules >= 7 && !element && color === 'red') e.summonGains = 'brutal';
  return e;
}

function startCombat(
  state: GameState, p: Player, enemies: CombatEnemy[],
  opts: Partial<Pick<Combat, 'site' | 'from' | 'nightRules' | 'noUnits'>> = {},
): void {
  // Combat is the turn's action: unspent Move and Influence are lost, and so is unspent Healing (rulebook, Healing).
  p.healPoints = p.healFame = 0;
  const moveLeft = p.movePoints;
  const influenceLeft = p.influencePoints;
  p.movePoints = p.influencePoints = 0;
  for (const u of p.units) u.damaged = false;
  const vengeance = state.center.vengeance;
  delete state.fought;
  state.combat = {
    ...COMBAT_DEFAULTS(),
    moveLeft,
    influenceLeft,
    blockPenalty: vengeance !== null && vengeance !== p.id ? 1 : 0,
    playerId: p.id,
    phase: 'ranged',
    enemies,
    points: { melee: zeroPool(), ranged: zeroPool(), siege: zeroPool(), block: zeroPool() },
    woundsTaken: 0,
    knockedOut: false,
    fameBefore: p.fame,
    featureBlock: false, blockIgnoresSwift: false, blockArmor: 0, blockDestroys: false, blockFireAttack: 0,
    ignoreSiteFort: false, noUnits: false, damage: null,
    site: null, from: null, nightRules: false, ...opts,
  };
}

const rampagers = (state: GameState, hexKeys: string[]): CombatEnemy[] =>
  hexKeys.map((hexKey) => combatant(state.hexes[hexKey].enemy!, { hexKey }));

function clearBlock(c: Combat): void {
  c.points.block = zeroPool();
  c.featureBlock = c.blockIgnoresSwift = c.blockDestroys = false;
  c.blockArmor = c.blockFireAttack = 0;
  c.blockExtras = [];
}

/** A block that falls short: the attack is not stopped and the Block is spent, but Ice Shield still takes its Armor. */
function blockShort(c: Combat, target: number): void {
  const e = c.enemies[target];
  for (const extra of c.blockExtras) if (extra.armor && !enemyResists(e).includes(extra.resisted)) e.armorMod += extra.armor;
  clearBlock(c);
}

/** Damage an unblocked enemy deals: its Attack, doubled if Brutal. */
/** What one enemy still attacking would do if it is not blocked (for the screen's warnings: G33). */
export interface DamagePreview {
  /** Its index in the fight's enemies. */
  enemy: number;
  /** Its damage, Brutal doubled. */
  damage: number;
  /** The Wounds that damage gives the hero, at the hero's Armor (after Elemental Resistance or Battle Hardened, if unused). */
  wounds: number;
  brutal: boolean;
  /** Each Wound to the hero also puts a Wound in the discard pile; a Unit it wounds takes two. */
  poison: boolean;
  /** A Wound to the hero discards every non-Wound card in hand; a Unit it wounds is destroyed. */
  paralyze: boolean;
}

/**
 * The attacks still to come in this fight, in the order they will be dealt, with what each would do unblocked; and
 * how many more Wounds the hero can take this fight before being knocked out (every non-Wound card discarded), and
 * whether any Unit could take some of the damage instead. Null outside the Block and damage phases.
 */
export function damagePreview(state: GameState): { attacks: DamagePreview[]; woundsToKnockout: number; unitsCanTake: boolean } | null {
  const c = state.combat;
  if (!c || (c.phase !== 'block' && c.phase !== 'damage')) return null;
  const p = state.players[currentPlayerId(state)!];
  const attacks = c.enemies.flatMap((e, enemy): DamagePreview[] => {
    const attack = enemyAttack(e);
    if (e.defeated || e.blocked || e.noAttack || e.dealt || !attack) return [];
    const abilities = enemyAbilities(e);
    const damage = c.damage?.enemy === enemy ? c.damage.remaining : damageOf(e);
    let taken = damage;
    for (const amounts of c.shrugs) taken -= amounts[attack.element];
    taken = Math.max(0, taken);
    return [{ enemy, damage, wounds: Math.ceil(taken / p.armor), brutal: abilities.includes('brutal'), poison: abilities.includes('poison'), paralyze: abilities.includes('paralyze') }];
  });
  const unitsCanTake = !c.unitsNoDamage && p.units.some((u) => u.wounds === 0 && !u.damaged && (!c.noUnits || u.bonded));
  return { attacks, woundsToKnockout: c.knockedOut ? 0 : Math.max(0, p.handLimit - c.woundsTaken), unitsCanTake };
}

function damageOf(e: CombatEnemy): number {
  return enemyAttack(e)!.value * (enemyAbilities(e).includes('brutal') ? 2 : 1);
}

/** The enemy's own tally of what its attack did, begun when it first hurts someone. */
const hurtBy = (e: CombatEnemy): Hurt => (e.hurt ??= { wounds: 0, poison: 0, paralyzed: false, units: [], ...(e.summonedId ? { summoned: e.summonedId } : {}) });

function heroTakes(p: Player, c: Combat, e: CombatEnemy, damage: number): void {
  const abilities = enemyAbilities(e);
  // Elemental Resistance and Battle Hardened: some of the first damage to reach the hero is ignored.
  if (c.shrugs.length && damage > 0) {
    const element = enemyAttack(e)!.element;
    for (const amounts of c.shrugs) damage -= amounts[element];
    c.shrugs = [];
    damage = Math.max(0, damage);
  }
  // One Wound per Armor's worth of damage, rounded up.
  const wounds = Math.ceil(damage / p.armor);
  for (let k = 0; k < wounds; k++) {
    p.hand.push(WOUND);
    if (abilities.includes('poison')) p.discard.push(WOUND);
  }
  p.woundsThisTurn += wounds * (abilities.includes('poison') ? 2 : 1);
  c.woundsTaken += wounds;
  if (wounds > 0) {
    const hurt = hurtBy(e);
    hurt.wounds += wounds;
    if (abilities.includes('poison')) hurt.poison += wounds;
    if (abilities.includes('paralyze')) hurt.paralyzed = true;
  }
  if (wounds > 0 && abilities.includes('paralyze')) dropNonWounds(p);
  if (!c.knockedOut && c.woundsTaken >= p.handLimit) {
    c.knockedOut = true;
    dropNonWounds(p);
  }
}

/**
 * Whether a Unit resists an attack of this element: by its own resistances, by a Banner of Protection (Fire and Ice),
 * or because all the hero's Units resist everything this turn. Cold Fire takes both Fire and Ice Resistance.
 */
export function unitResists(p: Player, u: Player['units'][number], el: Element): boolean {
  const def = UNIT[u.id];
  const shielded = u.banner === PROTECTION;
  const has = (r: 'physical' | 'fire' | 'ice') => p.unitsResistAll || def.resistances.includes(r) || (shielded && r !== 'physical');
  return el === 'coldFire' ? has('fire') && has('ice') : has(el);
}

/** A Unit soaks up its Armor's worth; a Unit resistant to the attack does so once before it is Wounded. */
function unitTakes(p: Player, c: Combat, e: CombatEnemy, unitIndex: number, damage: number): number {
  const u = p.units[unitIndex];
  const def = UNIT[u.id];
  const el = enemyAttack(e)!.element;
  // A Banner of Protection lends Fire and Ice Resistance; it and a Banner of Glory each add 1 Armor.
  const shielded = u.banner === PROTECTION;
  const resists = unitResists(p, u, el);
  const armor = def.armor + (shielded ? 1 : 0) + (glorious(p, u) ? 1 : 0);
  u.damaged = true;
  c.unitsInvolved = true;
  let left = damage;
  if (resists) left -= armor;
  if (left > 0) {
    const abilities = enemyAbilities(e);
    left -= armor;
    u.wounds = abilities.includes('poison') ? 2 : 1;
    hurtBy(e).units.push({ id: u.id, wounds: u.wounds, destroyed: abilities.includes('paralyze') });
    // A paralyzed Unit is destroyed outright.
    if (abilities.includes('paralyze')) removeUnit(p, unitIndex);
  }
  return Math.max(0, left);
}

/** A Unit could take a blow. Units take none under Into the Heat; where Units cannot follow, only the one bound by Bonds of Loyalty can. */
const canAbsorb = (p: Player, c: Combat): boolean => !c.unitsNoDamage && p.units.some((u) => u.wounds === 0 && !u.damaged && (!c.noUnits || u.bonded));

/** The unblocked attacks whose damage is still to come. */
const attacksLeft = (c: Combat): number[] =>
  c.enemies.map((_, i) => i).filter((i) => { const e = c.enemies[i]; return !e.defeated && !e.blocked && !e.noAttack && !e.dealt && !!enemyAttack(e); });

/**
 * The other attacks that could be dealt before the one lined up (rules 8). The order changes something only where a
 * Unit can take a blow or a Skill takes the edge off the first one to land. An attack picked to come first is dealt
 * before another can be picked.
 */
function attackOrder(p: Player, c: Combat): number[] {
  const d = c.damage;
  if (!d || d.chosen || d.remaining !== damageOf(c.enemies[d.enemy]) || !(canAbsorb(p, c) || c.shrugs.length)) return [];
  return attacksLeft(c).filter((i) => i !== d.enemy && damageOf(c.enemies[i]) > 0);
}

/** Wings of Night: each further enemy stopped costs 1 Move more than the one before. */
function wingsActions(state: GameState, c: Combat): Action[] {
  if (!(c.wings > 0 && c.moveLeft >= c.wings)) return [];
  return standing(c).flatMap((i): Action[] => {
    const e = c.enemies[i];
    return enemyAttack(e) && !e.noAttack && !e.blocked && !e.dealt ? [{ type: 'wings', target: i }] : [];
  });
}

/** Cards, Units and Skills that can be used while damage is dealt (rules 8): special effects, but no Healing, as in every phase of a fight. */
const damagePlays = (state: GameState, p: Player): Action[] =>
  [...cardActions(state, p), ...unitActions(state, p), ...skillActions(state, p)].filter((a) => a.type !== 'rest');

/** An effect that lessens what enemies are about to do: it stops or weakens an attack, or softens the blow. */
export const eases = (o: Op): boolean =>
  o.op === 'shrug' || (o.op === 'enemy' && (!!o.noAttack || (o.attack ?? 0) < 0 || !!o.element || o.loseAbility === 'brutal' || o.loseAbility === 'poison' || o.loseAbility === 'paralyze'));

/** Kinds of effect that can ease an attack, or lead to one that does: a quick look before working out every play. */
const EASING = new Set<Effect['kind']>(['shrug', 'enemiesNoAttack', 'wingsOfNight', 'vengeance', 'knowPrey', 'boost', 'multiply', 'offerSpell', 'offerUnitAbility']);
const easing = new Map<Effect, boolean>();
function mayEase(e: Effect): boolean {
  const known = easing.get(e);
  if (known !== undefined) return known;
  const parts: Effect[] = e.kind === 'choice' ? e.options : e.kind === 'all' ? e.effects : e.kind === 'byTime' ? [e.day, e.night]
    : e.kind === 'payFor' ? Object.values(e.options) : e.kind === 'ifLeastFame' || e.kind === 'perEnemy' ? [e.effect] : [];
  const yes = EASING.has(e.kind) || (e.kind === 'enemy' && (!!e.noAttack || !!e.attack)) || parts.some(mayEase);
  easing.set(e, yes);
  return yes;
}

/** The hero holds a play that would still ease the damage: the damage phase waits for it (rules 8). */
function canEase(state: GameState, p: Player, c: Combat): boolean {
  if (c.wings > 0 && c.moveLeft >= c.wings) return true;
  const held = p.hand.some((id) => { const card = cardOf(state, id); return mayEase(card.basic) || mayEase(card.strong); })
    || p.units.some((u) => !u.spent && u.wounds === 0 && (!c.noUnits || u.bonded) && unitAbilitiesOf(state, u.id).some((a) => mayEase(a.effect)))
    || p.skills.some((s) => !s.flipped && !s.usedThisTurn && mayEase(skillEffectOf(state, s.id)));
  return held && damagePlays(state, p).some((a) => 'ops' in a && a.ops.some(eases));
}

/**
 * Something was played while damage is dealt (rules 8): the attack lined up is weighed again, less what a Unit has
 * already taken of it (`taken`), and the phase goes on.
 */
function resumeDamage(state: GameState, p: Player, c: Combat, taken: number): void {
  const d = c.damage;
  if (d) {
    const e = c.enemies[d.enemy];
    d.remaining = e.noAttack || e.defeated ? 0 : Math.max(0, damageOf(e) - taken);
    if (d.remaining === 0) {
      if (!e.noAttack) e.dealt = true;
      c.damage = null;
    }
  }
  nextDamage(state, p, c);
}

/** Line up the next unblocked attack for assignment, or move on to the attack phase when none are left. */
function nextDamage(state: GameState, p: Player, c: Combat): void {
  for (;;) {
    const i = c.damage ? c.damage.enemy : attacksLeft(c)[0] ?? -1;
    if (i < 0) break;
    const e = c.enemies[i];
    const remaining = c.damage?.enemy === i ? c.damage.remaining : damageOf(e);
    if (remaining > 0) {
      // (Skills and cards that would still help are looked for once per attack lined up.)
      const [was, lined] = [c.phase, c.damage];
      c.phase = 'damage';
      c.damage = lined ?? { enemy: i, remaining };
      if (canAbsorb(p, c) || (state.rules >= 8 && canEase(state, p, c))) return;
      c.phase = was;
      c.damage = lined;
    }
    if (remaining > 0) heroTakes(p, c, e, remaining);
    e.dealt = true;
    c.damage = null;
  }
  // Summoned monsters leave once their attack is dealt with; they give no Fame.
  for (const [i, e] of c.enemies.entries()) {
    // (A duel fought with what a Summoner called up ends with it: rules 8.)
    if (e.own && c.duel === i) c.duel = null;
    if (e.summonedId) state.enemyPiles.dungeon.discard.push(e.summonedId);
    e.summonedId = null;
    standBack(e);
  }
  c.damage = null;
  c.phase = 'attack';
  p.movePoints = 0;
  // Under Agility, Move kept for the fight becomes Attack, one for one, as the Attack phase begins (Sam, 2026-12-08).
  if (p.agility && c.moveLeft > 0) {
    c.points.melee.physical += c.moveLeft;
    c.moveLeft = 0;
  }
  // Dueling: Attack 1 against the enemy duelled, if it still stands.
  if (c.duel !== null && !c.enemies[c.duel].defeated) {
    c.points.melee.physical += 1;
    (c.carried ??= []).push({ from: 'wolfhawk-dueling', n: 1, element: 'physical' });
  }
}

function finishCombat(state: GameState, p: Player, c: Combat, rng: Rng): void {
  // What the fight comes to, told by enemy, is put down as it is paid out (Sam, 2026-12-26).
  const told = c.enemies.map((e): FoughtEnemy => ({ enemyId: e.enemyId, defeated: e.defeated, fame: 0, reputation: 0, shield: false, hurt: e.hurt ?? null }));
  const report: FightReport = {
    playerId: p.id, enemies: told, site: null, knockedOut: c.knockedOut, fellBack: false,
    otherFame: c.fameBefore === undefined ? 0 : p.fame - c.fameBefore - c.enemies.reduce((n, e) => n + (e.bonusFame ?? 0), 0),
    otherWounds: c.fameBefore === undefined ? 0 : c.woundsTaken - told.reduce((n, t) => n + (t.hurt?.wounds ?? 0), 0),
  };
  state.fought = report;
  delete p.swordSide;
  for (const [i, e] of c.enemies.entries()) {
    if (e.summonedId) state.enemyPiles.dungeon.discard.push(e.summonedId);
    const def = baseDef(e);
    if (!e.defeated) {
      if (e.temp) state.enemyPiles[def.group].discard.push(e.enemyId);
      continue;
    }
    // Retaking another player's keep is worth half Fame, rounded up. Sword of Justice adds 1 for each enemy.
    const fame = (e.halfFame ? Math.ceil(def.fame / 2) : def.fame) + p.famePerEnemy;
    p.fame += fame;
    told[i].fame = fame + (e.bonusFame ?? 0);
    p.defeated.push(e.enemyId);
    state.enemyPiles[def.group].discard.push(e.enemyId);
    if (e.hexKey) {
      // Clearing a rampaging enemy earns Reputation and leaves an ordinary empty space.
      const before = p.reputation;
      changeReputation(p, def.group === 'draconum' ? 2 : 1);
      told[i].reputation = p.reputation - before;
      delete state.hexes[e.hexKey].enemy;
      delete state.hexes[e.hexKey].rampaging;
    }
  }
  for (const u of p.units) u.damaged = false;
  if (c.site) {
    const hex = state.hexes[c.site.hexKey];
    const defenders = c.enemies.filter((e) => e.fromGarrison);
    const won = defenders.every((e) => e.defeated);
    const place: NonNullable<FightReport['site']> = { kind: c.site.kind, won, rewards: [], crystals: [], choose: 0, fame: 0 };
    report.site = place;
    const [owed, rolledBefore] = [p.rewards.length, p.crystalRolls?.seq];
    // Survivors that live at the site stay there, face up.
    const staying = defenders.filter((e) => !e.defeated && !e.temp).map((e) => ({ enemyId: e.enemyId, revealed: true }));
    // (From rules 8 only the survivor is left for the next visitor: rulebook, p. 10.)
    if (state.rules < 8 && c.site.kind === 'spawningGrounds' && !won) {
      // Fallen monsters are replaced by fresh face-down ones for the next visitor.
      for (const e of defenders.filter((d) => d.defeated)) {
        const id = drawEnemy(state, 'dungeon', rng);
        if (id) staying.push({ enemyId: id, revealed: false });
      }
    }
    if (staying.length) hex.garrison = staying; else delete hex.garrison;
    if (c.site.kind === 'city') {
      // One Shield on the city for every defender this hero brought down.
      const felled = defenders.filter((e) => e.defeated).length;
      if (felled) {
        hex.shields![p.id] = (hex.shields![p.id] ?? 0) + felled;
        if (!hex.shieldOrder!.includes(p.id)) hex.shieldOrder!.push(p.id);
        for (const [i, e] of c.enemies.entries()) if (e.fromGarrison && e.defeated) told[i].shield = true;
      }
    }
    const first = hex.owner === undefined;
    // Crystals won are rolled and paid at the end of the turn with the other rewards (rules 8); before, at once.
    const crystals = (rolls: number): void => {
      if (state.rules >= 8) for (let k = 0; k < rolls; k++) p.rewards.push('crystalRoll');
      else rollCrystals(state, p, rolls, rng);
    };
    if (won) {
      switch (c.site.kind) {
        case 'keep': hex.owner = p.id; break;
        case 'mageTower':
          hex.owner = p.id;
          p.rewards.push('spell');
          break;
        case 'den':
          hex.owner = p.id;
          crystals(2);
          break;
        case 'spawningGrounds':
          hex.owner = p.id;
          p.rewards.push('artifact');
          crystals(3);
          break;
        case 'dungeon':
          // A conquered dungeon can be fought again for Fame only.
          if (first) {
            hex.owner = p.id;
            const roll = rng.pick(['red', 'blue', 'green', 'white', 'gold', 'black']);
            p.rewards.push(roll === 'gold' || roll === 'black' ? 'spell' : 'artifact');
          }
          break;
        case 'tomb':
          if (first) {
            hex.owner = p.id;
            p.rewards.push('spell', 'artifact');
          }
          break;
        case 'monastery':
          hex.owner = p.id;
          hex.burned = true;
          p.rewards.push('artifact');
          break;
        case 'ruins': {
          const token = RUIN[hex.ruin!.token];
          hex.owner = p.id;
          delete hex.ruin;
          if (token.kind !== 'enemies') break;
          for (const reward of token.rewards) {
            if (reward === 'crystals4' && state.rules < 8) {
              applyOps(state, p, BASIC_COLORS.map((color) => ({ op: 'crystal', color })));
              place.crystals.push(...BASIC_COLORS);
            }
            else p.rewards.push(reward);
          }
          break;
        }
        case 'city': {
          // The city falls to whoever holds the most Shields; ties go to the first to place one.
          const shields = hex.shields!;
          hex.owner = [...hex.shieldOrder!].sort((a, b) => shields[b] - shields[a])[0];
          const fallen = Object.values(state.hexes).filter(cityConquered).length;
          // Once every city has fallen, each player (the conqueror included) gets one last turn.
          if (fallen >= state.cityCount && state.finalTurns === null) state.finalTurns = state.players.length + 1;
          break;
        }
      }
    } else if (c.from) {
      // A failed assault falls back to where it came from.
      report.fellBack = p.q !== c.from.q || p.r !== c.from.r;
      p.q = c.from.q;
      p.r = c.from.r;
      p.trail?.pop();
    }
    place.rewards = p.rewards.slice(owed);
    if (p.crystalRolls && p.crystalRolls.seq !== rolledBefore) {
      for (const roll of p.crystalRolls.rolls) {
        if (roll === 'gold') place.choose++;
        else if (roll === 'black') place.fame++;
        else place.crystals.push(roll as BasicColor);
      }
    }
  }
  p.actionDone = true;
  state.combat = null;
}

// ---------------------------------------------------------------- turn and round flow

/**
 * Skills that are used by themselves as their owner's turn begins (from rules 6). Each gives a fixed amount of Move or
 * Influence once a turn, asks nothing and costs nothing, and gives the same whenever in the turn it is used; Move and
 * Influence not spent go into a fight with the hero. So using it at once is never worse than waiting.
 */
export const AUTO_SKILLS = new Set(['tovak-double-time', 'arythea-dark-paths', 'wolfhawk-hawk-eyes', 'arythea-dark-negotiation', 'norowas-bright-negotiation']);

/** Start-of-turn effects for the player about to act: a magical glade grants gold mana by day, black at night. */
function beginTurn(state: GameState): void {
  const p = state.players[state.turnOrder[state.turnIndex]];
  if (state.rules >= 6) {
    for (const s of p.skills) {
      if (!AUTO_SKILLS.has(s.id) || s.flipped || s.usedThisTurn) continue;
      const ops = resolutions(state, p, skillEffectOf(state, s.id))[0];
      if (!ops?.length) continue;
      applyOps(state, p, ops);
      s.usedThisTurn = true;
    }
    // What came by itself could as well have come later, so it is not lost by walking on.
    if (state.rules >= 8 && p.influencePoints > 0) p.autoInfluence = p.influencePoints;
  }
  // Interactive Skills last until their owner's next turn, and two of them pay a crystal as they come back.
  const center = state.center;
  const owed = (colors: BasicColor[]): void => {
    if (colors.length === 1) applyOps(state, p, [{ op: 'crystal', color: colors[0] }]);
    else if (colors.length) {
      p.crystalChoices.push(colors);
      p.pendingCrystals++;
    }
  };
  if (center.exploit?.owner === p.id) center.exploit = null;
  if (center.weather === p.id) center.weather = null;
  if (center.vengeance === p.id) center.vengeance = null;
  if (center.howl === p.id) center.howl = null;
  if (center.freeze === p.id) {
    center.freeze = null;
    // Source Freeze: a crystal of a basic colour showing in the Source.
    owed(BASIC_COLORS.filter((color) => state.source.some((d) => d.takenBy === null && d.color === color)));
  }
  if (center.suppression?.owner === p.id) {
    // Mana Suppression: a crystal of a colour left on the Skill, or of any colour if nothing was.
    const left = BASIC_COLORS.filter((color) => center.suppression!.tokens.includes(color));
    center.suppression = null;
    owed(left.length ? left : [...BASIC_COLORS]);
  }
  // Mana Claim, the slow way: one mana of the die's colour each turn.
  for (const claim of p.claims) if (claim.each) p.tokens[state.source[claim.die].color as BasicColor]++;
  if (state.hexes[key(p.q, p.r)].site !== 'glade') return;
  if (state.time === 'day') p.goldTokens++;
  else p.blackTokens++;
}

function beginTurnsIfReady(state: GameState): void {
  if (state.tacticsQueue.length > 0 || state.pendingTactic) return;
  state.turnOrder = state.players.map((x) => x.id).sort((a, b) => state.players[a].tactic! - state.players[b].tactic!);
  state.turnIndex = 0;
  state.phase = 'turns';
  beginTurn(state);
}

/** One crystal at the end of the turn: with three of its colour already, nothing (rules 8). */
function endCrystal(state: GameState, p: Player, color: BasicColor): void {
  if (state.rules < 8) applyOps(state, p, [{ op: 'crystal', color }]);
  else if (p.crystals[color] < MAX_CRYSTALS) p.crystals[color]++;
}

/** Whether a turn cannot end on this space: a lake or a mountain, or (rules 9) where another hero stands. */
export const noStanding = (state: GameState, p: Player, hex: Hex): boolean => closedGround(p, hex.terrain) || (state.rules >= 9 && occupied(state, p, hex));

/**
 * Forced Withdrawal (rules 8; rulebook, p. 11): a hero whose turn ends where nobody can stand, such as a lake crossed
 * on a Frost Bridge or (rules 9) another hero's space, goes back the way it came to the nearest safe space, and takes a Wound for each space.
 */
function withdraw(state: GameState, p: Player): void {
  while (p.trail?.length && noStanding(state, p, state.hexes[key(p.q, p.r)])) {
    [p.q, p.r] = p.trail.pop()!.split(',').map(Number);
    p.hand.push(WOUND);
    noteWound(p.id, { by: 'withdrawal' });
    p.woundsThisTurn++;
  }
}

/** The spaces of Forced Withdrawal ahead if the turn ended now: a Wound for each. */
export function withdrawal(state: GameState, p: Player): number {
  if (state.rules < 8) return 0;
  const trail = [...(p.trail ?? [])];
  let at = key(p.q, p.r);
  let n = 0;
  while (trail.length && noStanding(state, p, state.hexes[at])) { at = trail.pop()!; n++; }
  return n;
}

/**
 * Whether the turn, ended now, asks for a card: none was played or discarded while the hero holds one that is not a
 * Wound (rules 8; rulebook, p. 6). It is discarded before the draw.
 */
export function owesCard(state: GameState, p: Player): boolean {
  return state.rules >= 8 && p.cardsUsed === 0 && !p.timeBending && !lastTurn(state) && p.hand.some((id) => id !== WOUND);
}

/** First half of ending a turn: clear the table, take the space's benefit, queue rewards and level-ups. */
function beginEndOfTurn(state: GameState, p: Player, rng: Rng): void {
  // Time Bending: the cards played come back to hand, nothing is drawn, and another turn follows at once.
  const bent = p.timeBending;
  const again = bent || p.extraTurn;
  const owes = owesCard(state, p);
  if (!bent) p.extraTurn = false;
  if (state.rules >= 8) withdraw(state, p);
  const held = state.source.flatMap((d, index) => (d.takenBy === p.id ? [{ index, color: d.color }] : []));
  clearTurn(state, p, rng, bent);
  endTurnHere(state, p, rng, { again, bent, owes });
  const dice = held.filter(({ index }) => state.source[index].takenBy === null);
  if (state.endOfTurn && dice.length) state.endOfTurn.dice = dice;
}

/**
 * The Source as the players see it. The dice a turn used lie there as they were until play passes to the next turn,
 * and only then show what they rolled (Sam, 2026-12-29: so that the end of the actions can be taken back).
 */
export function shownDice(state: GameState): Die[] {
  const used = state.endOfTurn?.dice;
  if (!used) return state.source;
  return state.source.map((d, i) => {
    const was = used.find((u) => u.index === i);
    return was ? { color: was.color, takenBy: state.endOfTurn!.playerId, noReroll: false } : d;
  });
}

/** Everything that lasts for the turn alone goes: cards played, points, mana tokens, dice taken, and what effects were still good for. */
function clearTurn(state: GameState, p: Player, rng: Rng, bent = false): void {
  // Steady Tempo goes back on or under the deck (under only if there is a deck to go under).
  for (const t of p.tempo) {
    const at = p.playArea.indexOf(t.card);
    if (at < 0 || (t.where === 'bottom' && p.deck.length === 0)) continue;
    p.playArea.splice(at, 1);
    if (t.where === 'top') p.deck.push(t.card); else p.deck.unshift(t.card);
  }
  // Crystal Mastery: the crystals spent this turn come back.
  if (p.crystalsReturn) for (const color of BASIC_COLORS) p.crystals[color] = Math.min(MAX_CRYSTALS, p.crystals[color] + p.spentCrystals[color]);
  p.tempo = [];
  p.spentCrystals = zeroColors();
  p.crystalsReturn = p.stormDice = p.healDraw = p.daySight = p.blackAnytime = p.ignoreReputation = false;
  p.agility = p.diplomacy = p.learning = p.ambush = null;
  p.endless = [];
  p.healFame = 0;
  (bent ? p.hand : p.discard).push(...p.playArea);
  p.playArea = [];
  // Banner of Protection, thrown away: every Wound received this turn is thrown away too.
  if (p.shedWounds) {
    for (let k = 0; k < p.woundsThisTurn; k++) {
      const pile = p.hand.includes(WOUND) ? p.hand : p.discard;
      if (pile.includes(WOUND)) pile.splice(pile.indexOf(WOUND), 1);
    }
  }
  p.woundsThisTurn = p.famePerEnemy = 0;
  p.curseHits = [];
  p.taxState = 0;
  p.unitBoost = p.flight = p.cardAttackBonus = null;
  p.shapeshift = p.gloryAll = p.shedWounds = p.spaceBending = p.timeBending = false;
  p.defeated = [];
  state.source.forEach((d, index) => {
    if (d.takenBy !== p.id) return;
    // A die held by Mana Claim stays out of the Source until the Round ends.
    if (p.claims.some((claim) => claim.die === index)) return;
    // A stolen die stays set aside until its mana has been used.
    if (index === p.stolenDie && !p.stolenUsed) return;
    if (index === p.stolenDie) p.stolenDie = null;
    if (!d.noReroll) rollDie(d, rng);
    d.takenBy = null;
    d.noReroll = false;
  });
  p.stolenUsed = p.manaSearchUsed = p.sparingDone = false;
  p.tokens = zeroColors();
  p.goldTokens = p.blackTokens = 0;
  // Noble Manners pays off only if the hero dealt with locals this turn.
  if (p.interacted) {
    p.fame += p.courtesyFame;
    changeReputation(p, p.courtesyReputation);
  }
  p.courtesyFame = p.courtesyReputation = 0;
  p.movePoints = p.influencePoints = p.healPoints = 0;
  p.diceUsed = p.extraDice = p.cardsUsed = p.actionsTaken = 0;
  delete p.quiet;
  p.rested = p.actionDone = p.interacted = p.plundered = false;
  p.terrain = { set: {}, reduce: [] };
  p.moveBonus = p.recruitDiscount = null;
  p.harvest = 0;
  p.harvestReady = p.noRecruit = false;
  p.unitsResistAll = p.diceLocked = p.goldAnytime = false;
  p.recruitFame = p.recruitReputation = 0;
  p.sidewaysBoost = null;
  delete p.swordSide;
  delete p.again;
  delete p.trail;
  delete p.autoInfluence;
  delete p.ranOut;
  for (const s of p.skills) {
    // Master of Chaos, left alone this turn, may be turned a step for nothing before it is next used.
    if (s.id === CHAOS) s.idle = !s.usedThisTurn;
    s.usedThisTurn = false;
  }
}

/** The rest of it: the space's benefit, the rewards, and the choices they and level-ups bring. */
function endTurnHere(state: GameState, p: Player, rng: Rng, { again, bent, owes }: { again: boolean; bent: boolean; owes: boolean }): void {
  // End-of-turn benefit of the space: a glade soothes one Wound, a mine yields a crystal.
  const here = state.hexes[key(p.q, p.r)];
  if (here.site === 'glade') {
    const pile = p.hand.includes(WOUND) ? p.hand : p.discard;
    if (pile.includes(WOUND)) pile.splice(pile.indexOf(WOUND), 1);
  }
  if (here.site === 'mine' && here.color) endCrystal(state, p, here.color);

  // Rewards won this turn are claimed now, then level-ups: every even level brings a Skill and an Advanced Action.
  p.pending = rewardChoices(state, p, rng);
  p.rewards = [];
  const newLevel = levelFor(p.fame);
  for (let level = p.level + 1; level <= newLevel; level++) if (level % 2 === 0) p.pending.push({ kind: 'levelUp' });
  // Everything the choices will need is drawn now, while ending the turn, so the choices themselves turn nothing
  // up and stay open to take back until the turn is finished.
  for (const c of p.pending) {
    if (c.kind === 'artifact') c.options ??= drawArtifacts(state, (c.keep ?? 1) + 1);
    if (c.kind === 'levelUp') c.skills ??= [p.skillDeck.pop(), p.skillDeck.pop()].filter((id): id is string => !!id);
  }
  p.level = newLevel;
  ({ armor: p.armor, handLimit: p.handLimit } = levelStats(p.level));
  delete state.fought;
  state.endOfTurn = { playerId: p.id, again, ...(bent ? { noDraw: true } : {}), ...(owes ? { owes: true } : {}) };
  continueEndOfTurn(state, rng);
}

const drawArtifacts = (state: GameState, n: number): string[] =>
  Array.from({ length: n }, () => state.decks.artifacts.pop()).filter((id): id is string => !!id);

/**
 * The choices this turn's rewards bring. From rules 8 crystals are paid here first, dice and all (what a die shows can
 * help with the choices after it), a gold one bringing a choice of its own; and Artifacts won together are one
 * reward: one more is drawn than is kept.
 */
function rewardChoices(state: GameState, p: Player, rng: Rng): PendingChoice[] {
  if (state.rules < 8) return p.rewards.map((kind) => ({ kind }) as PendingChoice);
  const out: PendingChoice[] = [];
  for (const kind of p.rewards) if (kind === 'crystals4') for (const color of BASIC_COLORS) endCrystal(state, p, color);
  const rolls = p.rewards.filter((kind) => kind === 'crystalRoll').length;
  if (rolls) {
    p.crystalRolls = { seq: (p.crystalRolls?.seq ?? 0) + 1, rolls: [] };
    for (let k = 0; k < rolls; k++) {
      const roll = rng.pick(DIE_FACES);
      p.crystalRolls.rolls.push(roll);
      if (roll === 'gold') out.push({ kind: 'crystal' });
      else if (roll === 'black') p.fame++;
      else endCrystal(state, p, roll);
    }
  }
  const artifacts = p.rewards.filter((kind) => kind === 'artifact').length;
  for (const kind of p.rewards) {
    if (kind === 'crystalRoll' || kind === 'crystals4') continue;
    if (kind !== 'artifact') out.push({ kind });
    else if (!out.some((c) => c.kind === 'artifact')) out.push(artifacts > 1 ? { kind, keep: artifacts } : { kind });
  }
  return out;
}

/**
 * Work through the end-of-turn queue until a choice is needed. When it is empty, draw and pass the turn, unless
 * a choice was just made (`chosen`): then the turn waits for `finishTurn`, so the choices can be taken back.
 */
function continueEndOfTurn(state: GameState, rng: Rng, chosen = false): void {
  const { playerId, again } = state.endOfTurn!;
  const p = state.players[playerId];
  while (p.pending.length) {
    const head = p.pending[0];
    if (head.kind === 'artifact') {
      // Draw one Artifact more than is won, and keep that many; the last goes under the deck.
      const keep = head.keep ?? 1;
      head.options ??= drawArtifacts(state, keep + 1);
      if (head.options.length > keep) return;
      for (const id of head.options) gainCard(p, id);
    } else if (head.kind === 'levelUp') {
      head.skills ??= [p.skillDeck.pop(), p.skillDeck.pop()].filter((id): id is string => !!id);
      if (head.skills.length || state.commonSkills.length || state.offers.advanced.length) return;
    } else if (head.kind === 'crystal') {
      if (claimActions(state, p).length) return;
    } else {
      const offer = head.kind === 'spell' ? state.offers.spells : head.kind === 'advancedAction' ? state.offers.advanced : state.offers.units;
      if (offer.length) return;
    }
    p.pending.shift();
    delete state.endOfTurn!.picked;
  }
  // The turn also waits, before drawing, while the hand holds a card the hero may discard.
  if (chosen || tidyActions(state, p).length) {
    state.endOfTurn!.confirm = true;
    return;
  }
  finishEndOfTurn(state, rng);
}

/**
 * Whether the turn being played is the hero's last before every deck is shuffled again or the game ends: the end of
 * the Round has been announced, or every city has fallen and the last turns are being played (the turn that took the
 * last city is not one of them: its hero plays once more).
 */
export function lastTurn(state: GameState): boolean {
  const p = state.players[currentPlayerId(state) ?? -1];
  if (!p || state.rules < 6 || p.extraTurn || (state.rules >= 8 && state.endOfTurn?.again)) return false;
  return state.endAnnouncedBy !== null || (state.finalTurns !== null && state.finalTurns <= state.players.length);
}

/**
 * Before drawing at the end of a turn, any number of non-Wound cards may be discarded from the hand (rulebook, End of
 * the Turn, step 7a): one action per kind of card held. Not when nothing will be drawn (Time Bending).
 */
function tidyActions(state: GameState, p: Player): Action[] {
  // Nor on a hero's last turn of the Round or of the game: the decks are shuffled again (or the game is over) before
  // the cards drawn could be played, so there is nothing to choose.
  if (state.endOfTurn?.noDraw || lastTurn(state)) return [];
  return [...new Set(p.hand.filter((id) => id !== WOUND))].map((card): Action => ({ type: 'tidy', card }));
}

/**
 * The cards a hero draws over the Hand limit for where they stand, at the end of a turn and when a new Round is dealt
 * (rulebook, Drawing new cards). On or beside a keep you own: +1 per keep owned anywhere. On or beside a conquered
 * city: +2 for its leader, +1 with a Shield there. The two do not add up; the higher one counts.
 */
export function siteHandBonus(state: GameState, p: Player): number {
  const near = [state.hexes[key(p.q, p.r)], ...neighbors(p.q, p.r).map(([q, r]) => state.hexes[key(q, r)])].filter(Boolean);
  const ownKeep = (h: Hex) => h.site === 'keep' && h.owner === p.id;
  const keeps = near.some(ownKeep) ? Object.values(state.hexes).filter(ownKeep).length : 0;
  const city = Math.max(0, ...near.filter(cityConquered).map((h) => (h.owner === p.id ? 2 : h.shields?.[p.id] ? 1 : 0)));
  return Math.max(keeps, city);
}

/** The end of the end of turn: top up the offers cards were taken from, draw up to the hand limit, and pass. */
function finishEndOfTurn(state: GameState, rng: Rng): void {
  const { playerId, again, refill = [], noDraw, dice } = state.endOfTurn!;
  const p = state.players[playerId];
  // (On a last turn the cards drawn could not be played, so Long Night has nothing to add.)
  const last = lastTurn(state);
  for (const which of refill) {
    const next = state.decks[which].pop();
    if (next) state.offers[which].push(next);
  }
  // Planning (day tactic 4): one extra card when the hand still holds two or more.
  const planning = state.time === 'day' && p.tactic === 4 && p.hand.length >= 2 ? 1 : 0;
  // Meditation: two cards over the limit.
  const want = noDraw ? 0 : Math.max(0, p.handLimit + planning + siteHandBonus(state, p) + p.handBonus - p.hand.length);
  const held = p.hand.length;
  drawCards(p, want);
  // (On the last turn of a Round the bonus is for the next cards drawn: the new Round's hand. Rules 8.)
  if (!(state.rules >= 8 && last && state.endAnnouncedBy !== null)) p.handBonus = 0;
  // Long Night, from rules 7: with the deck run out in the middle of the draw, the hero may refill it and draw on.
  const short = want - (p.hand.length - held);
  if (state.rules >= 7 && short > 0 && !last && longNightReady(state, p)) {
    state.endOfTurn = { playerId, again, owed: short, ...(dice ? { dice } : {}) };
    return;
  }
  passTurn(state, rng);
}

/** The cards are drawn: the turn goes to the next hero, or on to the end of the Round or the game. */
function passTurn(state: GameState, rng: Rng): void {
  const { again } = state.endOfTurn!;
  state.endOfTurn = null;

  // (From rules 8 an extra turn is nobody else's: The Right Moment and Time Bending do not use up a hero's last turn.)
  if (state.finalTurns !== null && !(state.rules >= 8 && again) && --state.finalTurns <= 0) {
    state.phase = 'gameOver';
    return;
  }
  if (again) return beginTurn(state);
  if (state.endAnnouncedBy !== null) {
    state.finalTurnsLeft--;
    if (state.finalTurnsLeft <= 0) return endRound(state, rng);
  }
  state.turnIndex = (state.turnIndex + 1) % state.turnOrder.length;
  beginTurn(state);
}

/** The Units of a hero that carry a Banner. */
const bannered = (p: Player): number[] => p.units.map((u, i) => (u.banner ? i : -1)).filter((i) => i >= 0);

/** The Round is over. From rules 8 heroes with Banners on their Units may take them back first, in turn order. */
function endRound(state: GameState, rng: Rng): void {
  const over = state.round + 1 > state.totalRounds || state.finalTurns !== null;
  const queue = state.rules >= 8 && !over ? state.turnOrder.filter((id) => bannered(state.players[id]).length) : [];
  if (queue.length) state.bannerQueue = queue;
  else newRound(state, rng);
}

function newRound(state: GameState, rng: Rng): void {
  delete state.bannerQueue;
  const previousOrder = state.turnOrder;
  state.round++;
  state.endAnnouncedBy = null;
  state.finalTurnsLeft = 0;
  // The game ends with the last Round, or at once if a Round ends during the final turns.
  if (state.round > state.totalRounds || state.finalTurns !== null) {
    state.phase = 'gameOver';
    return;
  }
  state.time = state.time === 'day' ? 'night' : 'day';
  // Daylight shows what lies in every ruin.
  if (state.time === 'day') for (const hex of Object.values(state.hexes)) if (hex.ruin) hex.ruin.revealed = true;
  for (const p of state.players) {
    p.deck = rng.shuffle([...p.deck, ...p.hand, ...p.discard, ...p.playArea, ...p.tacticStore, ...p.setAside]);
    p.tacticStore = [];
    p.setAside = [];
    p.tacticFlipped = p.stolenUsed = p.extraTurn = p.manaSearchUsed = p.sparingDone = false;
    p.stolenDie = null;
    p.claims = [];
    p.curseHits = [];
    p.hand = [];
    p.discard = [];
    p.playArea = [];
    p.tactic = null;
    // Units ready themselves (Wounds stay) and once-a-Round Skills come back.
    for (const u of p.units) {
      u.spent = false;
      if (u.bannerUsed) u.bannerUsed = false;
    }
    for (const s of p.skills) s.flipped = false;
    // The new hand counts keeps and cities too (rulebook, preparing a new Round).
    // (So does a larger hand won on the last turn of the Round, from rules 8.)
    drawCards(p, p.handLimit + siteHandBonus(state, p) + (state.rules >= 8 ? p.handBonus : 0));
    if (state.rules >= 8) p.handBonus = 0;
  }
  // Interactive Skills still out come back with the rest.
  state.center = emptyCenter();
  // So do the dice held by Mana Claim, and a Mana Curse ends.
  state.curses = [];
  state.mindRead = null;
  rollSource(state, rng);
  dealUnitOffer(state);
  // Each card offer loses its lowest card and gains a new one on top.
  for (const which of ['advanced', 'spells'] as const) {
    if (state.offers[which].length) state.decks[which].unshift(state.offers[which][0]);
    if (state.offers[which].length) takeFromOffer(state, which, 0);
  }
  state.phase = 'tactics';
  state.availableTactics = [1, 2, 3, 4, 5, 6];
  // Lowest Fame picks first; ties go to whoever acted later last round.
  state.tacticsQueue = state.players
    .map((p) => p.id)
    .sort((a, b) => state.players[a].fame - state.players[b].fame || previousOrder.indexOf(b) - previousOrder.indexOf(a));
}

/** A turn spent resting turns Battle Frenzy face up again. */
function calm(state: GameState, p: Player): void {
  if (state.rules < 3) return;
  const frenzy = p.skills.find((k) => k.id === FRENZY);
  if (frenzy) frenzy.flipped = false;
}

// ---------------------------------------------------------------- applying actions

/** Influence is for the action: what was gathered before moving on is lost (rules 8), but not what came by itself. */
function walkOn(state: GameState, p: Player): void {
  if (state.rules >= 8) p.influencePoints = Math.min(p.influencePoints, p.autoInfluence ?? 0);
}

export interface ApplyResult {
  state: GameState;
  /** True when the action revealed hidden information or passed play, so it cannot be undone. */
  irreversible: boolean;
  /** It stands only because another hero acts next: nothing came to light. */
  passed?: true;
  /**
   * It showed nothing new (a site whose enemies were already face up was entered): Undo may take it back. Until
   * 2026-12-30 it could not, and what games played before say of Undo still counts it as a move that stays.
   */
  known?: true;
}

/**
 * The Wounds this action gives, to whom and why, those of a fight aside: tried out, and nothing is changed. (Where dice
 * or a random crystal decide, this knows how they will fall: it is for telling what happened, not what will.)
 */
export const woundsOf = (state: GameState, action: Action): WoundNote[] => notingWounds(() => { applyAction(state, action, true); });

const RANDOM_OPS = new Set(['meltdown', 'mindRead', 'draw', 'rollWound', 'rollCrystals', 'dieCrystal', 'woundDraw', 'takeOffer', 'undiscardRandom', 'healingRitual', 'manaStorm', 'rollWounds']);

/**
 * Carry out an action. It is checked against the rules first, unless the caller vouches for it (`trusted`): the
 * screen and the AI try out actions they have just been given by `legalActions` for this very state, and listing
 * them all again for each one is most of the cost of trying.
 */
export function applyAction(prev: GameState, action: Action, trusted = false): ApplyResult {
  if (!trusted) {
    const wanted = JSON.stringify(action);
    const offers = (list: Action[]) => list.some((a) => JSON.stringify(a) === wanted);
    if (!offers(legalActions(prev)) && !offers(pastActions(prev))) throw new Error(`Illegal action: ${wanted}`);
  }
  const state = clone(prev);
  const rng = new Rng(state);
  const p = state.players[currentPlayerId(state)!];
  const c = state.combat;
  let irreversible = false;
  let known = false;
  // In the damage phase: what Units have already taken of the attack lined up.
  const taken = c?.phase === 'damage' && c.damage ? damageOf(c.enemies[c.damage.enemy]) - c.damage.remaining : 0;
  // Cards owed by a draw the deck was too small for are for a Long Night used straight away.
  const owed = p.drawOwed ?? 0;
  delete p.drawOwed;

  switch (action.type) {
    case 'chooseTactic': {
      p.tactic = action.tactic;
      state.availableTactics = state.availableTactics.filter((t) => t !== action.tactic);
      state.tacticsQueue.shift();
      // Great Start (day tactic 5): draw two cards straight away.
      if (state.time === 'day' && action.tactic === 5) drawCards(p, 2);
      // Rethink, Mana Steal and Preparation each need a choice before play moves on.
      const kind =
        state.time === 'day' ? (action.tactic === 2 ? 'rethink' : action.tactic === 3 ? 'manaSteal' : null)
        : action.tactic === 5 && p.deck.length > 0 ? 'preparation' : null;
      if (kind) state.pendingTactic = { playerId: p.id, kind };
      else beginTurnsIfReady(state);
      // It can be taken back while it turns nothing up (Great Start's draw does) and the same hero is still to act:
      // once another hero has the next choice, it stands (G55).
      irreversible = (state.time === 'day' && action.tactic === 5) || currentPlayerId(state) !== p.id;
      break;
    }
    case 'rethink': {
      const chosen = new Set(action.handIndices);
      p.discard.push(...p.hand.filter((_, i) => chosen.has(i)));
      p.hand = p.hand.filter((_, i) => !chosen.has(i));
      drawCards(p, chosen.size);
      p.deck = rng.shuffle([...p.deck, ...p.discard]);
      p.discard = [];
      state.pendingTactic = null;
      beginTurnsIfReady(state);
      irreversible = true;
      break;
    }
    case 'stealDie':
      state.source[action.index].takenBy = p.id;
      p.stolenDie = action.index;
      state.pendingTactic = null;
      beginTurnsIfReady(state);
      break;
    case 'prepare':
      p.deck.splice(p.deck.indexOf(action.card), 1);
      p.hand.push(action.card);
      rng.shuffle(p.deck);
      state.pendingTactic = null;
      beginTurnsIfReady(state);
      // The hero knows what the deck holds and its new order stays hidden, so nothing comes to light: it can be taken
      // back while the same hero is still to act (G55).
      irreversible = currentPlayerId(state) !== p.id;
      break;
    case 'rightMoment':
      p.tacticFlipped = true;
      p.extraTurn = true;
      break;
    case 'longNight':
      rng.shuffle(p.discard);
      p.deck = p.discard.splice(0, 3);
      p.tacticFlipped = true;
      // Used in the middle of a draw, it goes on with it.
      if (state.endOfTurn?.owed) {
        drawCards(p, state.endOfTurn.owed);
        passTurn(state, rng);
      } else drawCards(p, owed);
      irreversible = true;
      break;
    case 'manaSearch':
      for (const i of action.dice) rollDie(state.source[i], rng);
      p.manaSearchUsed = true;
      irreversible = true;
      break;
    case 'meditate': {
      const chosen = new Set(action.handIndices);
      p.deck.push(...p.hand.filter((_, i) => chosen.has(i)));
      p.hand = p.hand.filter((_, i) => !chosen.has(i));
      rng.shuffle(p.deck);
      drawCards(p, chosen.size);
      p.tacticFlipped = true;
      irreversible = true;
      break;
    }
    case 'sparingPower':
      if (action.choice === 'stash') p.tacticStore.push(p.deck.pop()!);
      else {
        p.hand.push(...p.tacticStore);
        p.tacticStore = [];
        p.tacticFlipped = true;
      }
      p.sparingDone = true;
      irreversible = true;
      break;
    case 'playCard': {
      const [cardId] = p.hand.splice(action.handIndex, 1);
      const sideways = action.mode.startsWith('sideways');
      // An Artifact used for its strong effect is thrown away for good.
      if (!(CARDS[cardId].type === 'artifact' && action.mode === 'strong')) p.playArea.push(cardId);
      if (sideways && p.sidewaysBoost && !p.swordSide) {
        // Who Needs Magic? at full value rules out Source dice for the rest of the turn.
        if (p.sidewaysBoost.noDiceValue && p.diceUsed === 0) p.diceLocked = true;
        p.sidewaysBoost = null;
      }
      // A Ring thrown away pays 1 Fame for each Spell of its colour cast afterwards, from hand or from the offer.
      {
        const cast = [cardId, ...action.ops.flatMap((o) => (o.op === 'using' && o.kind === 'spell' ? [o.id] : []))];
        for (const id of cast) if (CARDS[id].type === 'spell' && CARDS[id].color && p.endless.includes(CARDS[id].color!)) p.fame++;
      }
      if (p.ambush && c && (!sideways || state.rules >= 7) && action.ops.some((o) => o.op === 'attack' || o.op === 'block')) p.ambush = null;
      // Deadly Aim is spent on the first card that attacks.
      if (p.cardAttackBonus && c && action.ops.some((o) => o.op === 'attack')) p.cardAttackBonus = null;
      // Tirelessness: a later card that gives Move gives 1 more.
      if (p.moveBonus && action.ops.some((o) => o.op === 'move')) {
        p.movePoints++;
        if (!p.moveBonus.persistent) p.moveBonus = null;
      }
      applyOps(state, p, action.ops);
      if (p.again && action.ops.some((o) => o.op === 'move')) p.again.moved = true;
      p.cardsUsed++;
      p.actionsTaken++;
      if (state.rules >= 7 && !sideways && quietUse(action.ops)) p.quiet = (p.quiet ?? 0) + 1;
      irreversible = action.ops.some((o) => RANDOM_OPS.has(o.op));
      break;
    }
    case 'again': {
      const { left, moved, ...card } = p.again!;
      const moves = action.ops.some((o) => o.op === 'move');
      if (p.ambush && c && action.ops.some((o) => o.op === 'attack' || o.op === 'block')) p.ambush = null;
      if (p.cardAttackBonus && c && action.ops.some((o) => o.op === 'attack')) p.cardAttackBonus = null;
      if (p.moveBonus && moves && !moved) {
        p.movePoints++;
        if (!p.moveBonus.persistent) p.moveBonus = null;
      }
      if (left > 1) p.again = { ...card, left: left - 1, ...(moved || moves ? { moved: true } : {}) };
      else delete p.again;
      applyOps(state, p, action.ops);
      // (It is still the one card played: where it did nothing that takes the turn so far, the hero may still rest.)
      if (state.rules >= 7 && !quietUse(action.ops) && p.quiet && p.actionsTaken === p.quiet) p.quiet--;
      irreversible = action.ops.some((o) => RANDOM_OPS.has(o.op));
      break;
    }
    case 'harvest': {
      const [cardId] = p.hand.splice(action.handIndex, 1);
      p.discard.push(cardId);
      applyOps(state, p, [{ op: 'crystal', color: CARDS[cardId].color! }]);
      if (state.rules >= 8) p.cardsUsed++;
      p.harvest--;
      p.harvestReady = false;
      break;
    }
    case 'useUnit': {
      const u = p.units[action.unit];
      u.spent = true;
      const fights = action.ops.some((o) => o.op === 'attack' || o.op === 'block');
      // Leadership is spent on the Unit it strengthens; a Banner of Glory pays 1 Fame when its Unit attacks or blocks.
      if (p.unitBoost && action.ops.some((o) => o.op === 'block' || (o.op === 'attack' && o.kind !== 'siege'))) p.unitBoost = null;
      if (fights && glorious(p, u)) p.fame++;
      if (c) c.unitsInvolved = true;
      applyOps(state, p, action.ops);
      if (unitAbilitiesOf(state, u.id)[action.ability]?.woundsSelf) u.wounds = 1;
      p.actionsTaken++;
      if (state.rules >= 7 && quietUse(action.ops)) p.quiet = (p.quiet ?? 0) + 1;
      irreversible = action.ops.some((o) => RANDOM_OPS.has(o.op));
      break;
    }
    case 'useSkill': {
      const s = p.skills.find((x) => x.id === action.skill)!;
      // Master of Chaos turned a step for nothing: the Skill itself is still to use.
      const idleTurn = s.id === CHAOS && action.ops.length === 1;
      // (A Skill being turned face up again is not being used.)
      const turnedBack = action.ops.some((o) => o.op === 'unflip');
      if (SKILL[s.id].frequency !== 'turn' && !turnedBack) s.flipped = true;
      if (!idleTurn) s.usedThisTurn = true;
      if (s.id === CHAOS) s.idle = false;
      applyOps(state, p, action.ops);
      irreversible = action.ops.some((o) => RANDOM_OPS.has(o.op));
      break;
    }
    case 'healUnit': {
      const cost = UNIT[p.units[action.unit].id].level;
      p.healPoints -= cost;
      p.units[action.unit].wounds--;
      // Golden Grail: Fame for each point of its Healing spent.
      const famed = Math.min(cost, p.healFame);
      p.fame += famed;
      p.healFame -= famed;
      break;
    }
    case 'healWound': {
      p.healPoints--;
      p.hand.splice(p.hand.indexOf(WOUND), 1);
      // Golden Grail: Fame for each point of its Healing spent, and a card for each Wound healed from hand.
      const famed = Math.min(1, p.healFame);
      p.fame += famed;
      p.healFame -= famed;
      if (p.healDraw) drawFor(state, p, 1);
      break;
    }
    case 'rest':
      // Standard Rest: one non-Wound card goes, and the Wounds in hand with it.
      p.discard.push(...p.hand.splice(action.handIndex, 1));
      p.discard.push(...p.hand.filter((cardId) => cardId === WOUND));
      p.hand = p.hand.filter((cardId) => cardId !== WOUND);
      p.rested = true;
      p.cardsUsed++;
      p.actionsTaken++;
      // (A healing card played first may have given Move as well: resting, the hero does not move.)
      if (state.rules >= 7) p.movePoints = p.influencePoints = 0;
      calm(state, p);
      break;
    case 'slowRecovery':
      p.hand.splice(p.hand.indexOf(WOUND), 1);
      p.discard.push(WOUND);
      calm(state, p);
      p.rested = true;
      p.cardsUsed++;
      p.actionsTaken++;
      break;
    case 'move': {
      const beside = provokedBy(state, p, action.q, action.r);
      const [fromQ, fromR] = [p.q, p.r];
      if (state.rules >= 8) (p.trail ??= []).push(key(fromQ, fromR));
      const flight = action.fly ? p.flight : null;
      if (action.fly) {
        p.movePoints -= flyTargets(state, p).get(key(action.q, action.r))!;
        p.flight = null;
      } else {
        const into = state.hexes[key(action.q, action.r)];
        const cost = enterCost(state, p, into)!;
        // Druidic Paths: from rules 5 the discount waits for a space it makes cheaper (one costing more than 2). The
        // discount is always 1 Move, so spending it on the first such space is never worse than keeping it.
        const once = p.terrain.once;
        if (once && state.rules >= 5) {
          p.terrain.once = null;
          if (enterCost(state, p, into) === cost) p.terrain.once = once;
        } else p.terrain.once = null;
        p.movePoints -= cost;
      }
      p.harvestReady = p.harvest > 0;
      p.q = action.q;
      p.r = action.r;
      p.actionsTaken++;
      // Skirting a rampaging enemy (adjacent before and after the step) provokes it and ends movement.
      // (Nor is anyone provoked by a hero in flight or underground.)
      const provoked = action.fly ? [] : rampagers(state, beside);
      const dest = state.hexes[key(p.q, p.r)];
      if (isAssault(dest, p)) {
        // Every assault costs Reputation. Provoked rampaging enemies join in, outside the walls.
        changeReputation(p, -1);
        let garrison =
          dest.site === 'city' ? (dest.garrison ?? []).map((g) => cityDefender(g.enemyId, dest.color!, state.rules))
          : (dest.garrison ?? []).map((g) => combatant(g.enemyId, { fromGarrison: true, siteFortified: true }));
        if (dest.site === 'keep' && dest.owner !== undefined) {
          // An absent owner's keep is held by a random garrison, worth half Fame.
          const id = drawEnemy(state, 'keep', rng);
          garrison = id ? [combatant(id, { fromGarrison: true, siteFortified: true, temp: true, halfFame: true })] : [];
          irreversible = true;
        }
        if (dest.garrison?.some((g) => !g.revealed)) irreversible = true;
        startCombat(state, p, [...garrison, ...provoked], {
          site: { hexKey: key(p.q, p.r), kind: dest.site! }, from: { q: fromQ, r: fromR },
        });
        // Underground Attack comes up inside the walls.
        if (flight?.assault) state.combat!.ignoreSiteFort = true;
      } else if (provoked.length) startCombat(state, p, provoked);
      else walkOn(state, p);
      break;
    }
    case 'explore':
      p.movePoints -= exploreCost(state, p);
      placeTile(state, takeTile(state, rng), action.i, action.j, rng);
      walkOn(state, p);
      p.actionsTaken++;
      irreversible = true;
      break;
    case 'challenge':
      startCombat(state, p, rampagers(state, action.targets));
      p.actionsTaken++;
      break;
    case 'enterSite': {
      const hex = state.hexes[key(p.q, p.r)];
      p.actionsTaken++;
      // Nothing comes to light where all was face up before: enemies left over from another fight, or an altar turned
      // over earlier. (A dungeon and a tomb keep nobody, and other places without a garrison draw theirs now.)
      known = hex.site === 'ruins' && !hex.ruin!.revealed ? false
        : hex.garrison ? hex.garrison.every((g) => g.revealed)
        : hex.site === 'ruins' && RUIN[hex.ruin!.token].kind === 'altar';
      irreversible = !known;
      const site = { hexKey: key(p.q, p.r), kind: hex.site! };
      const drawn = (groups: EnemyGroup[]) =>
        groups.map((g) => drawEnemy(state, g, rng)).filter((id): id is string => id !== null);
      if (hex.site === 'dungeon' || hex.site === 'tomb') {
        // A fresh monster each visit, fought alone in the dark: brown in a dungeon, a Draconum in a tomb.
        const ids = drawn([hex.site === 'tomb' ? 'draconum' : 'dungeon']);
        startCombat(state, p, ids.map((id) => combatant(id, { fromGarrison: true, temp: true })), { site, nightRules: true, noUnits: true });
        break;
      }
      if (hex.site === 'ruins') {
        const wasHidden = !hex.ruin!.revealed;
        hex.ruin!.revealed = true;
        const token = RUIN[hex.ruin!.token];
        if (token.kind === 'altar') {
          // Turning over a hidden altar uses the action; a visible one takes its tribute for Fame.
          if (!wasHidden) {
            applyOps(state, p, (action.pays ?? altarPayment(state, p, token.color)!).map((payment) => ({ op: 'pay', payment })));
            p.fame += ALTAR_FAME;
            hex.owner = p.id;
            delete hex.ruin;
          }
          p.movePoints = p.influencePoints = 0;
          p.actionDone = true;
          break;
        }
        hex.garrison ??= drawn(token.enemies).map((enemyId) => ({ enemyId, revealed: true }));
      }
      // Spawning grounds hold two monsters; those already waiting are fought first.
      if (hex.site === 'spawningGrounds') hex.garrison ??= drawn(['dungeon', 'dungeon']).map((enemyId) => ({ enemyId, revealed: true }));
      startCombat(state, p, (hex.garrison ?? []).map((g) => combatant(g.enemyId, { fromGarrison: true })), { site });
      break;
    }
    case 'burnMonastery': {
      changeReputation(p, -3);
      const id = drawEnemy(state, 'mageTower', rng);
      startCombat(state, p, id ? [combatant(id, { fromGarrison: true, temp: true })] : [], {
        site: { hexKey: key(p.q, p.r), kind: 'monastery' }, noUnits: true,
      });
      p.actionsTaken++;
      irreversible = true;
      break;
    }
    case 'buyHealing': {
      const hex = state.hexes[key(p.q, p.r)];
      interact(p, hex, hex.site === 'village' ? HEALING_COST.village : HEALING_COST.monastery);
      applyOps(state, p, [{ op: 'heal', n: 1 }]);
      break;
    }
    case 'recruit': {
      const hex = state.hexes[key(p.q, p.r)];
      const [id] = state.offers.units.splice(action.index, 1);
      // Ruthless Coercion: the first recruit is cheaper, at a cost in Reputation.
      interact(p, hex, Math.max(0, UNIT[id].cost - (p.recruitDiscount?.amount ?? 0) - (action.bonds ? BONDS_DISCOUNT : 0)));
      if (p.recruitDiscount) changeReputation(p, p.recruitDiscount.reputation);
      p.recruitDiscount = null;
      if (action.disband !== undefined) removeUnit(p, action.disband);
      p.units.push({ id, spent: false, wounds: 0, damaged: false, ...(action.bonds ? { bonded: true } : {}) });
      // Heroic Tale: Fame and Reputation for each Unit recruited this turn.
      p.fame += p.recruitFame;
      changeReputation(p, p.recruitReputation);
      break;
    }
    case 'buy': {
      const hex = state.hexes[key(p.q, p.r)];
      if (action.item === 'spell') {
        interact(p, hex, SPELL_COST);
        applyOps(state, p, [action.payment!, ...(action.tax ? [action.tax] : [])].map((payment) => ({ op: 'pay', payment })));
        gainCard(p, takeFromOffer(state, 'spells', action.index!));
      } else if (action.monastery) {
        // From the Unit offer, which is not filled up until the next Round.
        interact(p, hex, ADVANCED_ACTION_COST);
        gainCard(p, state.offers.monastery!.splice(action.index!, 1)[0]);
      } else if (action.item === 'advancedAction' && action.index === -1) {
        interact(p, hex, ADVANCED_ACTION_COST);
        gainCard(p, state.decks.advanced.pop()!);
      } else if (action.learn) {
        // Learning: no dealing with locals, so no Reputation and no end to the hero's movement.
        p.influencePoints -= p.learning!.cost;
        (p.learning!.to === 'hand' ? p.hand : p.discard).push(takeFromOffer(state, 'advanced', action.index!));
        p.learning = null;
        p.actionsTaken++;
      } else if (action.item === 'advancedAction') {
        interact(p, hex, ADVANCED_ACTION_COST);
        gainCard(p, takeFromOffer(state, 'advanced', action.index!));
      } else {
        // A bought Artifact is drawn at end of turn, like one won in combat.
        interact(p, hex, ARTIFACT_COST);
        p.rewards.push('artifact');
      }
      // (At a monastery no card takes the place of the one bought, so nothing new is seen and it can be taken back.)
      irreversible = !action.monastery;
      break;
    }
    case 'plunder':
      drawFor(state, p, 2);
      changeReputation(p, -1);
      p.plundered = true;
      irreversible = true;
      break;
    case 'chooseCrystal':
      applyOps(state, p, [{ op: 'crystal', color: action.color }]);
      p.pendingCrystals--;
      p.crystalChoices.shift();
      break;
    case 'agility':
      if (action.to === 'melee') {
        c!.points.melee.physical += c!.moveLeft;
        c!.moveLeft = 0;
      } else {
        c!.points.ranged.physical += Math.floor(c!.moveLeft / 2);
        c!.moveLeft %= 2;
      }
      break;
    case 'parley':
      c!.points.block[p.diplomacy!] += c!.influenceLeft;
      c!.influenceLeft = 0;
      break;
    case 'wings':
      c!.enemies[action.target].noAttack = true;
      c!.moveLeft -= c!.wings;
      c!.wings++;
      break;
    case 'yield':
      mindReadYield(state, p, p.hand[action.handIndex]);
      state.mindRead!.queue.shift();
      mindReadSettle(state);
      // A card shown to the table cannot be taken back.
      irreversible = true;
      break;
    case 'mindSteal': {
      const taken = action.index >= 0 ? state.mindRead!.discarded[action.index] : null;
      if (taken) {
        const pile = state.players[taken.player].discard;
        pile.splice(pile.lastIndexOf(taken.card), 1);
        p.hand.push(taken.card);
      }
      state.mindRead = null;
      irreversible = true;
      break;
    }
    case 'cumber': {
      const e = c!.enemies[action.target];
      e.attackBonus -= Math.min(p.movePoints, enemyAttack(e)!.value);
      p.movePoints = 0;
      break;
    }
    case 'attack':
      // Dueling: 1 Fame for felling the enemy duelled in the Attack phase, if no Unit had a part in the fight.
      if (c!.phase === 'attack' && c!.duel !== null && action.targets.includes(c!.duel) && !c!.unitsInvolved) {
        p.fame++;
        c!.enemies[c!.duel].bonusFame = 1;
      }
      for (const i of action.targets) c!.enemies[i].defeated = true;
      // An attack's leftover points are wasted.
      c!.points.ranged = zeroPool();
      c!.points.siege = zeroPool();
      if (c!.phase === 'attack') {
        c!.points.melee = zeroPool();
        delete c!.carried;
      }
      break;
    case 'block': {
      const e = c!.enemies[action.target];
      e.blocked = true;
      // Extras riding on this block: Ice Shield weakens the enemy, Burning Shield strikes back or destroys it.
      e.armorMod += c!.blockArmor;
      if (c!.blockDestroys && !e.own) e.defeated = true;
      for (const extra of c!.blockExtras) {
        // (Exploding Shield does nothing to an enemy that resists fire, Ice Shield nothing to one that resists ice.)
        if (enemyResists(e).includes(extra.resisted)) continue;
        e.armorMod += extra.armor ?? 0;
        // (A summoned monster is gone once blocked, destroyed or not, and pays no Fame; its Summoner stands: rules 8.)
        if (extra.destroy && !e.own) e.defeated = true;
      }
      c!.points.melee.fire += c!.blockFireAttack;
      if (c!.blockFireAttack) (c!.carried ??= []).push({ from: 'burning-shield', n: c!.blockFireAttack, element: 'fire' });
      clearBlock(c!);
      break;
    }
    case 'shortBlock':
      blockShort(c!, action.target);
      break;
    case 'nextAttack':
      c!.damage = { enemy: action.target, remaining: damageOf(c!.enemies[action.target]), chosen: true };
      break;
    case 'assignDamage': {
      const d = c!.damage!;
      const e = c!.enemies[d.enemy];
      if (action.to < 0) {
        heroTakes(p, c!, e, d.remaining);
        d.remaining = 0;
      } else d.remaining = unitTakes(p, c!, e, action.to, d.remaining);
      nextDamage(state, p, c!);
      break;
    }
    case 'endPhase': {
      // Ending a phase can be taken back unless it turns something up: a Summoner's monster drawn as Ranged & Siege
      // ends, or crystals rolled and monsters drawn as the fight ends. (Ending the Block phase never does.)
      const piles = () => Object.values(state.enemyPiles).map((pile) => pile.draw.length).join();
      const before = piles();
      const ended = (): boolean => state.rngState !== prev.rngState || piles() !== before;
      if (c!.phase === 'attack' || standing(c!).length === 0) {
        finishCombat(state, p, c!, rng);
        irreversible = ended();
        break;
      }
      if (c!.phase === 'ranged') {
        c!.points.ranged = zeroPool();
        c!.points.siege = zeroPool();
        // Summoners call a dungeon monster to attack in their place.
        for (const i of standing(c!)) {
          const e = c!.enemies[i];
          if (attackerDef(e).abilities.includes('summon')) e.summonedId = drawEnemy(state, 'dungeon', rng);
          // From here to the Attack phase effects reach the monster, never its Summoner (rules 8).
          if (state.rules >= 8 && e.summonedId) standIn(e);
        }
        c!.phase = 'block';
        irreversible = ended();
        break;
      }
      // Ice Shield left unassigned: with one enemy it can be meant for, that is the one.
      if (c!.phase === 'block') {
        const meant = standing(c!).filter((i) => canBlockShort(state, c!, i));
        if (meant.length === 1) blockShort(c!, meant[0]);
      }
      clearBlock(c!);
      nextDamage(state, p, c!);
      irreversible = ended();
      break;
    }
    case 'announceEndOfRound':
      state.endAnnouncedBy = p.id;
      state.finalTurnsLeft = state.players.length - 1;
      // The turn is over at once: whatever it had gathered is gone (rules 8).
      if (state.rules >= 8) clearTurn(state, p, rng);
      if (state.finalTurnsLeft === 0) endRound(state, rng);
      else {
        state.turnIndex = (state.turnIndex + 1) % state.turnOrder.length;
        beginTurn(state);
      }
      irreversible = true;
      break;
    case 'forfeit':
      // No benefit from the space, no rewards and nothing drawn: the turn simply passes.
      clearTurn(state, p, rng);
      state.endOfTurn = { playerId: p.id, again: false };
      passTurn(state, rng);
      irreversible = true;
      break;
    case 'endTurn': {
      // Finishing the actions stays open to Undo while the hero still has the turn to end and nothing came to light:
      // no crystal rolled, no Artifact or Skill drawn, no card drawn (Sam, 2026-12-28). The dice used are rolled
      // here, but shown only once the turn passes (`shownDice`).
      const seen = () => `${p.crystalRolls?.seq}.${state.decks.artifacts.length}.${p.skillDeck.length}`;
      const before = seen();
      beginEndOfTurn(state, p, rng);
      irreversible = seen() !== before || !state.endOfTurn || !!state.endOfTurn.owed;
      break;
    }
    case 'claim': {
      // A choice made at the end of the turn can be taken back until the turn is finished, as long as it turns
      // nothing new face up. So an offer is topped up only when the turn is finished, unless a later choice this
      // turn takes from the same offer; and drawing the next choice's Skills or Artifacts cannot be undone.
      const head = p.pending.shift()!;
      delete state.endOfTurn!.picked;
      const offerDecks = () => state.decks.advanced.length + state.decks.spells.length;
      const before = offerDecks();
      const take = (which: 'advanced' | 'spells', index: number): string => {
        const later = p.pending.some((c) => (which === 'spells' ? c.kind === 'spell' : c.kind === 'advancedAction' || c.kind === 'levelUp'));
        if (later) return takeFromOffer(state, which, index);
        const [id] = state.offers[which].splice(index, 1);
        (state.endOfTurn!.refill ??= []).push(which);
        return id;
      };
      if (head.kind === 'spell' && action.index >= 0) gainCard(p, take('spells', action.index));
      if (head.kind === 'advancedAction' && action.index >= 0) gainCard(p, take('advanced', action.index));
      if (head.kind === 'artifact') {
        gainCard(p, head.options![action.index]);
        const left = head.options!.filter((_, i) => i !== action.index);
        // (Of several won together, each kept one is picked in turn; the last left goes under the deck.)
        if ((head.keep ?? 1) > 1) p.pending.unshift({ ...head, options: left, keep: head.keep! - 1 });
        else state.decks.artifacts.unshift(...left);
      }
      if (head.kind === 'crystal') endCrystal(state, p, BASIC_COLORS[action.index]);
      if (head.kind === 'unit' && action.index >= 0) {
        const [id] = state.offers.units.splice(action.index, 1);
        if (action.disband !== undefined) removeUnit(p, action.disband);
        p.units.push({ id, spent: false, wounds: 0, damaged: false, ...(action.bonds ? { bonded: true } : {}) });
      }
      if (head.kind === 'levelUp') {
        const revealed = head.skills ?? [];
        if (action.skill) {
          // The Skill you take stays with you; any others just revealed join the common offer.
          state.commonSkills = state.commonSkills.filter((id) => id !== action.skill);
          state.commonSkills.push(...revealed.filter((id) => id !== action.skill));
          p.skills.push({ id: action.skill, flipped: false, usedThisTurn: false });
          // Bonds of Loyalty brings two Regular Units to the offer; Master of Chaos starts on a rolled colour.
          if (action.skill === BONDS) for (let k = 0; k < 2; k++) { const id = state.decks.regular.pop(); if (id) state.offers.units.push(id); }
          if (action.skill === CHAOS) p.skills[p.skills.length - 1].chaos = rng.pick(DIE_FACES);
        }
        if (action.index >= 0) gainCard(p, take('advanced', action.index));
      }
      const drawn = () => state.decks.artifacts.length + p.skillDeck.length;
      const pile = drawn();
      continueEndOfTurn(state, rng, true);
      // (Bonds of Loyalty turns two Units up in the offer, and Master of Chaos rolls for its marker.)
      irreversible = offerDecks() !== before || drawn() !== pile || action.skill === BONDS || action.skill === CHAOS;
      break;
    }
    case 'rewardFirst':
      p.pending.unshift(...p.pending.splice(action.at, 1));
      state.endOfTurn!.picked = true;
      // (An offer with nothing left in it is passed over, as when its turn comes by itself.)
      continueEndOfTurn(state, rng, true);
      break;
    case 'takeBanner': {
      const u = p.units[action.unit];
      p.discard.push(u.banner!);
      delete u.banner;
      delete u.bannerUsed;
      if (bannered(p).length) break;
      irreversible = true;
      state.bannerQueue!.shift();
      if (!state.bannerQueue!.length) newRound(state, rng);
      break;
    }
    case 'keepBanners':
      irreversible = true;
      state.bannerQueue!.shift();
      if (!state.bannerQueue!.length) newRound(state, rng);
      break;
    case 'finishTurn': {
      irreversible = true;
      // (Long Night offered in the middle of the draw, and left for later: the turn passes as it is.)
      if (state.endOfTurn!.owed) passTurn(state, rng);
      else finishEndOfTurn(state, rng);
      break;
    }
    case 'tidy':
      p.hand.splice(p.hand.indexOf(action.card), 1);
      p.discard.push(action.card);
      delete state.endOfTurn!.owes;
      break;
  }
  if (state.rules >= 8) {
    // Something played while damage is dealt may change what is left of it.
    if (c?.phase === 'damage' && (action.type === 'playCard' || action.type === 'again' || action.type === 'useUnit' || action.type === 'useSkill' || action.type === 'wings')) resumeDamage(state, p, c, taken);
    // The end of the Round is announced only on a deck that was empty as the turn began. (Motivation is used before the turn.)
    if (action.type === 'useSkill' && !action.skill.endsWith(MOTIVATION) && prev.players[p.id].deck.length > 0 && p.deck.length === 0 && state.phase === 'turns') p.ranOut = true;
  }
  // A fight is over the moment no enemy is left standing, in whatever phase (G100): the phases still to come are
  // skipped and the victory is taken at once. It stays open to Undo unless the victory rolls or draws something.
  const fight = state.combat;
  if (fight && standing(fight).length === 0) {
    const piles = () => Object.values(state.enemyPiles).map((pile) => pile.draw.length).join();
    const [rolled, drawn] = [state.rngState, piles()];
    finishCombat(state, state.players[fight.playerId], fight, rng);
    if (state.rngState !== rolled || piles() !== drawn) irreversible = true;
  }
  // The card thrown away for Maximal Effect can do no more: that is the end of it.
  const again = state.players[p.id];
  if (again.again && !again.pendingCrystals && !againActions(state, again).length) delete again.again;
  // Garrisons next to the hero who just acted are turned face up.
  if (state.phase === 'turns' && revealNearby(state, state.players[p.id])) irreversible = true;
  // Golden Grail draws a card for each Wound healed from hand: cards drawn cannot be put back.
  if (state.players[p.id].healDraw && state.players[p.id].deck.length < prev.players[p.id].deck.length) irreversible = true;
  if (known && !irreversible) return { state, irreversible: true, known: true };
  // Once another hero is to act, what was done stands: their Undo is for their own moves (Sam, 2026-12-28).
  const next = currentPlayerId(state);
  if (!irreversible && next !== null && next !== p.id) return { state, irreversible: true, passed: true };
  return { state, irreversible };
}

// ---------------------------------------------------------------- scoring

export interface Score {
  playerId: number;
  fame: number;
  knowledge: number;
  loot: number;
  leader: number;
  conqueror: number;
  adventurer: number;
  beating: number;
  cities: number;
  titles: number;
  total: number;
}

const ADVENTURE_SITES = new Set(['den', 'spawningGrounds', 'dungeon', 'tomb', 'ruins']);

/** Final scores: Fame, the standard achievements with their titles, and Full Conquest city points. */
export function scoreGame(state: GameState): Score[] {
  const hexes = Object.values(state.hexes);
  const scores = state.players.map((p): Score => {
    const banners = p.units.map((u) => u.banner).filter((id): id is string => !!id);
    const cards = [...p.deck, ...p.hand, ...p.discard, ...p.playArea, ...p.tacticStore, ...(p.setAside ?? []), ...banners];
    const count = (type: string) => cards.filter((id) => (type === 'wound' ? id === WOUND : CARDS[id].type === type)).length;
    const crystals = BASIC_COLORS.reduce((n, color) => n + p.crystals[color], 0);
    const owned = (sites: (s: string) => boolean) => hexes.filter((h) => h.owner === p.id && h.site && sites(h.site)).length;
    const led = hexes.filter((h) => cityConquered(h) && h.owner === p.id).length;
    const shielded = hexes.filter((h) => cityConquered(h) && h.owner !== p.id && h.shields?.[p.id]).length;
    return {
      playerId: p.id,
      fame: p.fame,
      knowledge: 2 * count('spell') + count('advanced'),
      loot: 2 * count('artifact') + Math.floor(crystals / 2),
      // Wounded Units count for half their level, rounded down.
      leader: p.units.reduce((n, u) => n + (u.wounds ? Math.floor(UNIT[u.id].level / 2) : UNIT[u.id].level), 0),
      conqueror: 2 * owned((s) => s === 'keep' || s === 'mageTower' || s === 'monastery'),
      adventurer: 2 * owned((s) => ADVENTURE_SITES.has(s)),
      beating: -2 * count('wound'),
      // 7 Fame for each city led, 4 for each other city with one of your Shields.
      cities: 7 * led + 4 * shielded,
      titles: 0,
      total: 0,
    };
  });
  // Title for the best in each category: +3 alone, +1 each when tied (nothing if the best is zero).
  const title = (field: 'knowledge' | 'loot' | 'leader' | 'conqueror' | 'adventurer' | 'cities', alone = 3, tied = 1) => {
    const best = Math.max(...scores.map((s) => s[field]));
    if (best <= 0) return;
    const winners = scores.filter((s) => s[field] === best);
    for (const s of winners) s.titles += winners.length === 1 ? alone : tied;
  };
  (['knowledge', 'loot', 'leader', 'conqueror', 'adventurer'] as const).forEach((f) => title(f));
  title('cities', 5, 2);
  // Greatest Beating: the hero with the most Wounds loses 3 more, or 1 each when tied.
  const worst = Math.min(...scores.map((s) => s.beating));
  if (worst < 0) {
    const losers = scores.filter((s) => s.beating === worst);
    for (const s of losers) s.titles -= losers.length === 1 ? 3 : 1;
  }
  for (const s of scores) s.total = s.fame + s.knowledge + s.loot + s.leader + s.conqueror + s.adventurer + s.beating + s.cities + s.titles;
  return scores;
}

// ---------------------------------------------------------------- hidden information

/** The state as one player may see it: other hands, deck orders, face-down tokens and unseen piles are hidden. */
export function viewFor(state: GameState, playerId: number) {
  const { rngState: _r, seed: _s, tileStack, spareTiles: _box, players, enemyPiles, hexes, ruinPile, decks, ...rest } = clone(state);
  for (const hex of Object.values(hexes)) {
    hex.garrison = hex.garrison?.map((g) => (g.revealed ? g : { enemyId: 'hidden', revealed: false }));
    if (!hex.garrison) delete hex.garrison;
    if (hex.ruin && !hex.ruin.revealed) hex.ruin.token = 'hidden';
  }
  return {
    ...rest,
    source: shownDice(state).map((d) => ({ ...d })),
    hexes,
    tilesRemaining: tileStack.length,
    nextTileKind: nextTileKind(state),
    enemyPileCounts: Object.fromEntries(GROUPS.map((g) => [g, enemyPiles[g].draw.length])),
    deckCounts: Object.fromEntries(Object.entries(decks).map(([k, v]) => [k, v.length])),
    ruinsRemaining: ruinPile.length,
    players: players.map(({ deck, hand, tacticStore, skillDeck, ...p }) => ({
      ...p,
      tacticStoreCount: tacticStore.length,
      deckCount: deck.length,
      handCount: hand.length,
      hand: p.id === playerId ? hand : null,
    })),
  };
}

// ---------------------------------------------------------------- session with undo

/** One move of the turn as the Game keeps it, for taking it back. */
export interface TurnEntry {
  action: Action;
  /** The game just before and just after the move. */
  before: GameState;
  after: GameState;
  /** The move revealed something (a card drawn, a die rolled, a tile or a token turned over): it stays, always. */
  fixed: boolean;
  /** Counted as `fixed` until 2026-12-30, though it showed nothing new: Undo may take it back now (see `ApplyResult.known`). */
  known?: true;
  /** What the move is, told by the cards, Units and offers it names rather than their places (see `actionKey`). */
  key: string;
  /** For a fixed move, and the end of the actions: what it brought to light (see `revealOf`), which must come out the same if moves are taken back. */
  reveal: string;
  /** Whose move it was: a turn's moves can begin with another hero's choice of a die (see `Game.undo`). */
  actor: number | null;
}

/**
 * What Undo would do now. `ok`: it takes back the move at `index` of the turn's moves, and the moves after it are
 * played again (`entries`, `state`). Otherwise why not: `empty`, nothing done yet this turn; `fixed`, every move
 * since the turn began revealed something; `needs`, the move at `blocker` cannot be made without the one at
 * `index`; `reveal`, without it the move at `blocker` would bring something else to light; `tied`, the move at `index`
 * only carries out what the play at `source` gave, and that has to stay, because of the move at `blocker`.
 * `lost`, without the move at `index` the Healing of a play after it would come to nothing.
 * `taken`: every move that goes, `index` the first of them: a play can go together with what was done with it.
 * `tied`: a move that stays for that reason, whatever `why` says of a later one.
 */
export type UndoPlan =
  | { ok: true; index: number; taken: number[]; entries: TurnEntry[]; state: GameState }
  | { ok: false; why: 'empty' | 'fixed' | 'needs' | 'reveal' | 'tied' | 'lost'; index: number | null; blocker: number | null; source?: number; tied?: { index: number; source: number } };

/**
 * Taking a move back, as an online game's record says it: which moves Undo may take back that it once could not. Games
 * already played, and pages not reloaded since, go by the earlier ones, so each keeps its meaning, and a later one is said only
 * where the earlier ones would take back another move.
 * Without `end`: none (Undo until 2026-12-28). `true`: one that rolled no die (the first hours of 2026-12-29).
 * `'dice'`: one that rolled only the dice the turn used, which nobody has seen yet (until 2026-12-30).
 * `'known'`: that too, and also entering a site where nothing new came to light (`ApplyResult.known`; for the rest of
 * 2026-12-30).
 * `'whole'`: the same moves, but never a part of what a play gave while the rest of it stays (`UndoPlan.tied`; Undo now).
 */
export interface UndoEntry { type: 'undo'; end?: true | 'dice' | 'known' | 'whole' }
type UndoEnd = UndoEntry['end'];

/**
 * Taking the whole game back to an earlier turn, other heroes' turns included (Sam, 2026-12-30). `to`: the game goes on
 * from where it stood after the first `to` lines of its history. Nothing leaves the history: this is one more line of
 * it, so every page that reads it comes out the same, and going back to just before this line takes it back.
 */
export interface RewindEntry { type: 'rewind'; to: number }

/** One line of a game's history, and the hero who was to act when it was made (null for a rewind). */
export interface PastLine { entry: Action | UndoEntry | RewindEntry; actor: number | null }
/** A line that still stands: where it is in the history, and the one before it that stands. */
interface Standing { line: PastLine; at: number; before: Standing | null }

/** How many of the latest moves Undo tries before it gives up (each try plays the moves after it again), those that once could not go aside. */
const UNDO_TRIES = 8;

/**
 * A move told by what it names, not where those things sit: cards in hand by their card (a card played along, or
 * discarded, by the hand as the moves before it in the same play left it), Units by their kind and which of that
 * kind, offers by the card on offer. Taking back an earlier move can shift every place, never what a move is.
 */
export function actionKey(state: GameState, action: Action): string {
  const id = currentPlayerId(state);
  const p = id === null || id === undefined ? null : state.players[id];
  if (!p) return JSON.stringify(action);
  const unitOf = (who: Player, i: number | undefined) => {
    const u = i === undefined ? undefined : who.units[i];
    return u ? `${u.id}#${who.units.slice(0, i).filter((x) => x.id === u.id).length}` : i;
  };
  const a = JSON.parse(JSON.stringify(action)) as Record<string, unknown> & { ops?: Record<string, unknown>[] };
  let hand = [...p.hand];
  const take = (i: number) => { const card = hand[i]; hand = hand.filter((_, k) => k !== i); return card; };
  if (typeof a.handIndex === 'number') a.handIndex = action.type === 'playCard' ? take(a.handIndex) : hand[a.handIndex];
  if (Array.isArray(a.handIndices)) a.handIndices = (a.handIndices as number[]).map((i) => hand[i]).sort();
  if ((action.type === 'useUnit' || action.type === 'healUnit') && typeof a.unit === 'number') a.unit = unitOf(p, a.unit);
  if (typeof a.disband === 'number') a.disband = unitOf(p, a.disband);
  if (action.type === 'recruit' && typeof a.index === 'number') a.index = state.offers.units[a.index];
  for (const o of a.ops ?? []) {
    if ((o.op === 'discard' || o.op === 'throwAway' || o.op === 'playExtra') && typeof o.handIndex === 'number') o.handIndex = take(o.handIndex);
    if ((o.op === 'readyUnit' || o.op === 'healUnit' || o.op === 'banner' || o.op === 'bannerFlip') && typeof o.unit === 'number') o.unit = unitOf(p, o.unit);
    if (o.op === 'spendUnit' && typeof o.unit === 'number' && typeof o.player === 'number') o.unit = unitOf(state.players[o.player], o.unit);
    if (o.op === 'recruitFree') { if (typeof o.index === 'number') o.index = state.offers.units[o.index]; if (typeof o.disband === 'number') o.disband = unitOf(p, o.disband); }
    if (o.op === 'takeOffer' && typeof o.index === 'number') o.index = state.offers[o.which as 'spells' | 'advanced'][o.index];
  }
  return JSON.stringify(a);
}

/** Everything in the game a hero cannot see or foretell, piece by piece (the acting hero's own hand aside). */
function hiddenParts(state: GameState, actor: number): Record<string, string> {
  const out: Record<string, string> = { rng: String(state.rngState), tiles: JSON.stringify([state.tileStack.map((t) => t.id), state.spareTiles]), ruins: JSON.stringify(state.ruinPile) };
  state.players.forEach((q, i) => {
    out[`deck${i}`] = JSON.stringify(q.deck);
    out[`skills${i}`] = JSON.stringify(q.skillDeck);
    if (i !== actor) out[`hand${i}`] = JSON.stringify(q.hand);
  });
  for (const [g, pile] of Object.entries(state.enemyPiles)) out[`pile:${g}`] = JSON.stringify(pile);
  for (const [k, d] of Object.entries(state.decks)) out[`decks:${k}`] = JSON.stringify(d);
  for (const [k, o] of Object.entries(state.offers)) out[`offers:${k}`] = JSON.stringify(o);
  state.source.forEach((d, i) => (out[`die${i}`] = d.color));
  for (const [k, h] of Object.entries(state.hexes)) out[`hex:${k}`] = JSON.stringify(h);
  out.combat = JSON.stringify(state.combat?.enemies.map((e) => e.enemyId) ?? null);
  return out;
}

/** What a move brought to light: each hidden piece it changed, as it was and as it became. */
export function revealOf(before: GameState, after: GameState, actor: number): string {
  const a = hiddenParts(before, actor);
  const b = hiddenParts(after, actor);
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  return JSON.stringify(keys.filter((k) => a[k] !== b[k]).map((k) => [k, a[k] ?? null, b[k] ?? null]));
}

/** Whether a move of the turn stays, whatever Undo takes back (`end`: which moves Undo takes back all the same, see `UndoEntry`). */
const stands = (e: TurnEntry, end: UndoEnd): boolean =>
  (e.fixed && !(e.known && (end === 'known' || end === 'whole'))) || (e.action.type === 'endTurn' && (end === undefined || (end === true && e.before.rngState !== e.after.rngState)));

// What a play gave can be spent by moves of their own: Healing on a Wound or a Unit, Attack on an enemy, Move on a step.
// Past a move that stays, Undo must not take such a move back and leave the play lying there half used (Sam,
// 2026-12-30: Refreshing Walk's Healing came back, its Move could not, for the ruins had been entered with it).

/** Points a move spends. */
interface Spends {
  of: 'healing' | 'harvest' | 'crystal' | 'again' | 'attack' | 'block' | 'move' | 'influence';
  /** How many there are of them, and whether whatever it takes to spend them this way is there. */
  pool: (state: GameState, p: Player) => [points: number, way: boolean];
  /** It empties the pool: every play that filled it has its share in the move. */
  all?: true;
  /** A move of the hero's own (a step, a purchase), not just what is left to do of a play: it may go alone while the points can still be spent. */
  own?: true;
}
const sum = (q: Record<Element, number>): number => q.physical + q.fire + q.ice + q.coldFire;
const moveHeld = (s: GameState, p: Player): number => p.movePoints + (s.combat?.moveLeft ?? 0);
const influenceHeld = (s: GameState, p: Player): number => p.influencePoints + (s.combat?.influenceLeft ?? 0);
const HEALS: Spends = { of: 'healing', pool: (_, p) => [p.healPoints, true] };
const BLOCKS: Spends = {
  of: 'block',
  all: true,
  pool: ({ combat: c }) => [c ? sum(c.points.block) + c.blockArmor + c.blockFireAttack + c.blockExtras.length + Number(c.blockDestroys) + Number(c.featureBlock) + Number(c.blockIgnoresSwift) : 0, true],
};
const BUYS: Spends = { of: 'influence', own: true, pool: (s, p) => [influenceHeld(s, p), true] };
const SPENDS: Partial<Record<Action['type'], Spends>> = {
  healWound: HEALS,
  healUnit: HEALS,
  chooseCrystal: { of: 'crystal', pool: (_, p) => [p.pendingCrystals, true] },
  harvest: { of: 'harvest', pool: (_, p) => [p.harvest, true] },
  again: { of: 'again', pool: (_, p) => [p.again?.left ?? 0, true] },
  attack: { of: 'attack', all: true, pool: ({ combat: c }) => [c ? sum(c.points.ranged) + sum(c.points.siege) + sum(c.points.melee) : 0, true] },
  block: BLOCKS,
  shortBlock: BLOCKS,
  agility: { of: 'move', all: true, pool: (s, p) => [moveHeld(s, p), !!p.agility] },
  cumber: { of: 'move', all: true, pool: (s, p) => [moveHeld(s, p), true] },
  wings: { of: 'move', pool: (s, p) => [moveHeld(s, p), (s.combat?.wings ?? 0) > 0] },
  parley: { of: 'influence', all: true, pool: (s, p) => [influenceHeld(s, p), !!p.diplomacy] },
  move: { of: 'move', own: true, pool: (s, p) => [moveHeld(s, p), !!p.flight] },
  buyHealing: BUYS,
  recruit: BUYS,
  buy: BUYS,
};
/** Moves that give something to spend later. (Others only carry points over, as a fight does when it begins.) */
const GIVES = new Set<Action['type']>(['playCard', 'useUnit', 'useSkill', 'again', 'buyHealing', 'agility', 'parley']);

/** The plays whose points the move at `i` of the turn spends, latest first. */
function giversOf(t: readonly TurnEntry[], i: number, spends = SPENDS[t[i].action.type]): number[] {
  if (!spends) return [];
  const of = (s: GameState) => spends.pool(s, s.players[t[i].actor!]);
  const out = new Set<number>();
  let points = true;
  let way = true;
  for (let k = i - 1; k >= 0 && (points || way); k--) {
    if (t[k].actor !== t[i].actor) break;
    const [had, could] = of(t[k].before);
    const [has, can] = of(t[k].after);
    if ((points && has > had) || (way && can && !could)) {
      if (GIVES.has(t[k].action.type)) out.add(k);
      // The Attack phase begins (a phase ended, or the last damage was dealt): Move kept for the fight has become Attack.
      else if (spends.of === 'attack') for (const g of giversOf(t.slice(0, k + 1), k, SPENDS.agility)) out.add(g);
    }
    if (had === 0) points = false;
    if (can && !could) way = false;
  }
  return [...out].sort((a, b) => b - a);
}

/** The points given in a turn that nothing was done with: lost on the way, or still there. */
function idle(t: readonly TurnEntry[], spends: Spends): number {
  let out = 0;
  for (const e of t) {
    if (e.actor === null || (e.action.type === 'explore' ? 'move' : SPENDS[e.action.type]?.of) === spends.of) continue;
    const [had] = spends.pool(e.before, e.before.players[e.actor]);
    const [has] = spends.pool(e.after, e.after.players[e.actor]);
    if (has < had) out += had - has;
  }
  const last = t[t.length - 1];
  return last && last.actor !== null ? out + spends.pool(last.after, last.after.players[last.actor])[0] : 0;
}

/**
 * Wraps the pure engine with take-backs. A turn's moves are kept until play passes to another hero (or the round or
 * the phase of the game moves on). Undo takes back the latest move it can: a move that revealed something stays, and
 * a move before it can still be taken back as long as every move after it can be made again and each reveal comes
 * out exactly as it did (Sam, 2026-12-10: see the cards drawn, then still change what was done before). What a play
 * gave goes back only if the whole play can (Sam, 2026-12-30), see `partOf`.
 */
export class Game {
  private turn: TurnEntry[] = [];
  private plan: UndoPlan | undefined;
  /** Whether the latest move revealed something or passed play. */
  lastFixed = false;
  /** Every line since the game began (or was opened) here, taken back or not, and the game they began from. */
  private past: PastLine[] = [];
  private from: GameState;
  /** For each number of lines, the last one that still stands after so many. */
  private tips: (Standing | null)[] = [null];
  constructor(public state: GameState) { this.from = state; }

  /** The game's history: where it begins, and all its lines. */
  get history(): { start: GameState; lines: readonly PastLine[] } {
    return { start: this.from, lines: this.past };
  }

  /** The lines that still stand, oldest first, each with its place in the history. */
  standing(after = this.past.length): { at: number; line: PastLine }[] {
    const out: { at: number; line: PastLine }[] = [];
    for (let s = this.tips[after]; s; s = s.before) out.push({ at: s.at, line: s.line });
    return out.reverse();
  }

  private note(entry: PastLine['entry'], actor: number | null): void {
    const line = { entry, actor };
    this.tips.push(entry.type === 'rewind' ? this.tips[entry.to] : { line, at: this.past.length, before: this.tips[this.past.length] });
    this.past.push(line);
  }

  /** The game as it stood after so many lines of its history. */
  stoodAt(after: number): Game {
    const g = new Game(this.from);
    for (const { line } of this.standing(after)) if (line.entry.type === 'undo') g.undo(line.entry); else g.act(line.entry as Action, true);
    return g;
  }

  /** Whether the history has such a point to go back to. */
  mayRewind(to: number): boolean {
    return Number.isInteger(to) && to >= 0 && to < this.past.length;
  }

  /** Go back to where the game stood after the first `to` lines of its history. What Undo can take back there comes back too. */
  rewind(to: number): void {
    if (!this.mayRewind(to)) throw new Error('Nothing to go back to');
    const then = this.stoodAt(to);
    this.note({ type: 'rewind', to }, null);
    this.turn = then.turn;
    this.state = then.state;
    this.lastFixed = false;
    this.plan = undefined;
  }

  /** A game with this history, as it stands at its end. */
  static retold(start: GameState, lines: readonly PastLine[]): Game {
    const g = new Game(start);
    for (const { entry, actor } of lines) {
      if (entry.type === 'rewind' && !g.mayRewind(entry.to)) throw new Error('Nothing to go back to');
      g.note(entry, actor);
    }
    const then = g.stoodAt(lines.length);
    g.turn = then.turn;
    g.state = then.state;
    return g;
  }

  /** Take over the history of the same game told from further back. */
  recall(other: Game): void {
    this.from = other.from;
    this.past = other.past;
    this.tips = other.tips;
  }

  /** The moves of the turn so far, oldest first. */
  get moves(): readonly TurnEntry[] {
    return this.turn;
  }

  legal(): Action[] {
    return legalActions(this.state);
  }

  /** `again`: the move was made before, by the rules, and is only made once more. */
  act(action: Action, again = false): void {
    const before = this.state;
    const actor = currentPlayerId(before);
    const result = applyAction(before, action, again);
    const after = result.state;
    const passes = actor === null || actor === undefined || currentPlayerId(after) !== actor || after.round !== before.round || after.phase !== before.phase;
    const fixed = result.irreversible && !result.passed;
    if (fixed && passes) this.turn = [];
    else this.turn.push({ action, before, after, fixed, ...(result.known ? { known: true as const } : {}), key: actionKey(before, action), reveal: fixed || action.type === 'endTurn' ? revealOf(before, after, actor!) : '', actor: actor ?? null });
    this.state = after;
    this.note(action, actor ?? null);
    this.lastFixed = result.irreversible;
    this.plan = undefined;
  }

  /** What Undo would do now (worked out once per move): only the moves of the hero who is to act are theirs to take back. */
  undoPlan(): UndoPlan {
    return (this.plan ??= this.planFrom(this.own(), 'whole'));
  }

  /** Where the moves of the hero who is to act begin among the turn's moves. */
  private own(): number {
    const now = currentPlayerId(this.state);
    let own = this.turn.length;
    while (own > 0 && this.turn[own - 1].actor === now) own--;
    return own;
  }

  /** `end`: which moves may go that once could not (see `UndoEntry`). */
  private planFrom(first: number, end: UndoEnd): UndoPlan {
    const t = this.turn;
    if (t.length <= first) return { ok: false, why: 'empty', index: null, blocker: null };
    let refused: Extract<UndoPlan, { ok: false }> | null = null;
    let tied: { index: number; source: number } | undefined;
    let tries = 0;
    for (let i = t.length - 1; i >= first && tries < UNDO_TRIES; i--) {
      if (stands(t[i], end)) continue;
      if (t[i].action.type !== 'endTurn' && !t[i].known) tries++;
      // The latest move: simply go back to before it.
      if (i === t.length - 1) return { ok: true, index: i, taken: [i], entries: t.slice(0, i), state: t[i].before };
      let tried = end === 'whole' ? this.partOf(i, end) : this.without([i], end);
      if (end === 'whole' && tried.ok && this.losesHealing(tried)) tried = { ok: false, why: 'lost', index: i, blocker: null };
      if (tried.ok) return tried;
      if (tried.why === 'tied') tied ??= { index: i, source: tried.source! };
      refused ??= tried;
    }
    if (refused) return tied ? { ...refused, tied } : refused;
    return { ok: false, why: 'fixed', index: null, blocker: t.length - 1 };
  }

  canUndo(): boolean {
    return this.undoPlan().ok;
  }

  /** How the record of an online game says what Undo would do now (null: nothing). */
  undoEntry(): UndoEntry | null {
    const now = this.undoPlan();
    if (!now.ok) return null;
    for (const end of [undefined, true, 'dice', 'known'] as const) {
      const then = this.planFrom(this.own(), end);
      if (then.ok && then.taken.join() === now.taken.join()) return end ? { type: 'undo', end } : { type: 'undo' };
    }
    return { type: 'undo', end: 'whole' };
  }

  /** Whether a player may make this take-back now. */
  mayUndo(entry: UndoEntry): boolean {
    return this.planFrom(this.own(), entry.end).ok;
  }

  /**
   * Whether the record of an online game may say this take-back here. Until 2026-12-28 a hero could also take back the
   * die the hero before them had just chosen with Mana Steal, and games played then must still come out as they were
   * played.
   */
  couldUndo(entry: UndoEntry = { type: 'undo' }): boolean {
    return this.mayUndo(entry) || (!entry.end && this.planFrom(0, undefined).ok);
  }

  /**
   * Take back a move: what Undo would do now, or what a line of an online game's record stands for (`entry`). Returns
   * which of the turn's moves it was, and how many moves it replaced from there on.
   */
  undo(entry?: UndoEntry): { index: number; action: Action; replaced: number } {
    const said = entry ?? this.undoEntry() ?? { type: 'undo' as const };
    const actor = currentPlayerId(this.state);
    let plan = entry ? this.planFrom(this.own(), entry.end) : this.undoPlan();
    if (!plan.ok && entry && !entry.end) plan = this.planFrom(0, undefined);
    if (!plan.ok) throw new Error('Nothing to undo');
    const replaced = this.turn.length - plan.index;
    const action = this.turn[plan.index].action;
    this.turn = plan.entries;
    this.state = plan.state;
    this.note(said, actor);
    this.lastFixed = false;
    this.plan = undefined;
    return { index: plan.index, action, replaced };
  }

  /**
   * The turn without its move at `i`, some move after which stays. Where that move only spends what a play gave, both go
   * at once, or neither (Sam, 2026-12-30: no card may be taken back in pieces). A step or a purchase is a move of the
   * hero's own and still goes alone, while its points can be spent again as things stand now; where they would be lost
   * (a fight has begun, say), it is held to the same rule.
   */
  private partOf(i: number, end: UndoEnd): UndoPlan {
    const t = this.turn;
    const alone = this.without([i], end);
    const spends = SPENDS[t[i].action.type];
    if (!alone.ok || !spends) return alone;
    const givers = giversOf(t, i);
    if (!givers.length) return alone;
    if (spends.own && this.canRepeat(alone.state, t[i])) return alone;
    let why: { source: number; blocker: number | null } | null = null;
    for (const some of this.withGivers(i, new Set())) {
      const source = Math.max(...some.filter((k) => k !== i));
      const standing = some.find((k) => stands(t[k], end));
      if (standing !== undefined) { why ??= { source: standing, blocker: standing }; continue; }
      const both = this.without(some, end, true);
      if (!both.ok) { why ??= { source, blocker: both.blocker }; continue; }
      if (this.whole(both, i)) return both;
      why ??= { source, blocker: null };
    }
    return { ok: false, why: 'tied', index: i, source: why?.source ?? givers[0], blocker: why?.blocker ?? null };
  }

  /**
   * Healing heals the Wounds in hand at once while no Unit is wounded, and otherwise waits to be spent. So with a Unit
   * wounded again, a play after the moves taken back can find its Healing waiting, and a fight begun since would end it.
   */
  private losesHealing(plan: Extract<UndoPlan, { ok: true }>): boolean {
    return idle(plan.entries, HEALS) > idle(this.turn, HEALS) && !legalActions(plan.state).some((a) => a.type === 'healWound' || a.type === 'healUnit');
  }

  /** The sets of plays that could go for the points of the move at `i` to go with it, in the order to try them. */
  private withGivers(i: number, seen: Set<number>): number[][] {
    const t = this.turn;
    const spends = SPENDS[t[i].action.type];
    const givers = spends ? giversOf(t, i).filter((g) => !seen.has(g)) : [];
    if (!spends || !givers.length) return [[i]];
    const deeper = new Set([...seen, i]);
    const each = givers.map((g) => this.withGivers(g, deeper));
    // (One play is enough if it paid for the move by itself; otherwise the ones before it have to go as well.)
    const upTo = givers.map((_, n) => each.slice(0, n + 1).map((sets) => sets[0]).flat());
    const some = spends.all ? [upTo[upTo.length - 1]] : [...each.flat(), ...upTo.slice(1)];
    if (!spends.own) return some;
    return [...(seen.size ? [[i]] : []), ...some.map((x) => [i, ...x])];
  }

  /** Whether the move at `i` is among what a plan takes away, and no play it leaves behind has given more for nothing than before. */
  private whole(plan: Extract<UndoPlan, { ok: true }>, i: number): boolean {
    const gone = new Set(plan.taken);
    return gone.has(i) && plan.taken.every((k) => {
      const spends = SPENDS[this.turn[k].action.type];
      if (!spends || !giversOf(this.turn, k).some((g) => !gone.has(g))) return true;
      if (spends.own && this.canRepeat(plan.state, this.turn[k])) return true;
      return !spends.all && idle(plan.entries, spends) <= idle(this.turn, spends);
    });
  }

  /** Whether what a move spent could be spent the same way as things stand in `state`. */
  private canRepeat(state: GameState, e: TurnEntry): boolean {
    if (currentPlayerId(state) !== e.actor) return false;
    const a = e.action;
    return legalActions(state).some((x) => x.type === a.type && (a.type === 'move' ? !!(x as typeof a).fly === !!a.fly : actionKey(state, x) === e.key));
  }

  /** The turn played again without its moves at `out`. `parts`: a move that only spends what a play gave goes too if it can no longer be made. */
  private without(out: number[], end: UndoEnd, parts = false): UndoPlan {
    const t = this.turn;
    const index = Math.min(...out);
    const taken = new Set(out);
    const entries = t.slice(0, index);
    let s = t[index].before;
    for (let k = index + 1; k < t.length; k++) {
      if (taken.has(k)) continue;
      const e = t[k];
      const actor = currentPlayerId(s);
      const legal = legalActions(s);
      const same = JSON.stringify(e.action);
      const a = legal.find((x) => JSON.stringify(x) === same && actionKey(s, x) === e.key) ?? legal.find((x) => x.type === e.action.type && actionKey(s, x) === e.key)
        // (A play of a form no longer offered, in the record of a game begun before.)
        ?? pastActions(s).find((x) => x.type === e.action.type && actionKey(s, x) === e.key);
      if (!a && parts && !stands(e, end) && SPENDS[e.action.type] && !SPENDS[e.action.type]!.own) { taken.add(k); continue; }
      if (!a || actor === null || actor === undefined) return { ok: false, why: 'needs', index, blocker: k };
      const r = applyAction(s, a, true);
      const fixed = r.irreversible && !r.passed;
      const reveal = fixed || a.type === 'endTurn' ? revealOf(s, r.state, actor) : '';
      const again: TurnEntry = { action: a, before: s, after: r.state, fixed, ...(r.known ? { known: true as const } : {}), key: e.key, reveal, actor };
      if (stands(again, end) !== stands(e, end) || (stands(e, end) && reveal !== e.reveal)) return { ok: false, why: 'reveal', index, blocker: k };
      entries.push(again);
      s = r.state;
    }
    return { ok: true, index, taken: [...taken].sort((a, b) => a - b), entries, state: s };
  }
}
