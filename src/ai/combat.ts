import {
  CARDS, ENEMY, SKILL, UNIT, WOUND, applyAction, enemyArmor, enemyAttack, legalActions,
  type Action, type BasicColor, type Combat, type Element, type GameState, type Op, type Payment, type Player, type Pool,
} from '../engine';
import { canBlock, canDefeat, standing } from '../engine/effects';
import { eases } from '../engine/engine';
import { W, cardCost, cardWorth, unitRating, woundCost, type Ctx } from './value';

/**
 * Fights, played out exactly. In each phase the hero has a few things worth doing: bring down some set of enemies,
 * block one of them, weaken them with a card, or move on. For each, the cheapest cards that do it are found by
 * arithmetic (using the engine's own rules for what defeats and what blocks), then the choice is played out in the
 * engine and the fight goes on from there. The best line to the end of the fight wins.
 */

export type Play = Extract<Action, { type: 'playCard' | 'useUnit' | 'useSkill' }>;

export interface Solved {
  value: number;
  line: Action[];
}

/** One way of using one card, Unit or Skill, with what it gives and what it costs. */
export interface Variant {
  play: Play;
  /** The card, Unit or Skill it uses up: two variants of one source cannot both be chosen. */
  source: string;
  /** The card played, and other hand cards it discards or plays along, by id. */
  cards: string[];
  pays: Payment[];
  cost: number;
  attack: { kind: 'melee' | 'ranged' | 'siege'; element: Element; n: number }[];
  block: { element: Element; n: number }[];
  featureBlock: boolean;
  ignoreSwift: boolean;
  /** Move and Influence it gives (outside fights). */
  move: number;
  influence: number;
  /** Total points, for a quick bound on what a set of sources could reach. */
  points: number;
}

/** Steps a play may have besides attacking and blocking and still be counted by arithmetic alone. */
const PLAIN = new Set<Op['op']>(['pay', 'attack', 'block', 'featureBlock', 'blockFlag', 'wound', 'reputation', 'fame', 'discard', 'throwAway', 'playExtra', 'shifted', 'diplomacy']);

const ZERO = (): Pool => ({ physical: 0, fire: 0, ice: 0, coldFire: 0 });

/** The mana a hero can still pay with, kept track of while cards are put together. */
interface Purse {
  tokens: Record<BasicColor, number>;
  endless: BasicColor[];
  crystals: Record<BasicColor, number>;
  gold: number;
  black: number;
  blackEndless: boolean;
  dice: number;
  taken: Set<number>;
  stolen: boolean;
}

export function purseOf(state: GameState, p: Player): Purse {
  const frozen = state.center.freeze !== null && state.center.freeze !== p.id;
  const dice = p.diceLocked ? 0 : Math.max(0, (frozen ? 0 : 1) + p.extraDice - p.diceUsed);
  return {
    tokens: { ...p.tokens }, endless: p.endless, crystals: { ...p.crystals }, gold: p.goldTokens, black: p.blackTokens, blackEndless: p.endless.length > 0,
    dice, taken: new Set(state.source.map((d, i) => (d.takenBy !== null ? i : -1)).filter((i) => i >= 0)), stolen: p.stolenDie !== null && !p.stolenUsed,
  };
}

function pay(purse: Purse, x: Payment, undo = false): boolean {
  const d = undo ? 1 : -1;
  switch (x.from) {
    case 'token':
      if (purse.endless.includes(x.color)) return true;
      if (!undo && purse.tokens[x.color] <= 0) return false;
      purse.tokens[x.color] += d;
      return true;
    case 'crystal':
      if (!undo && purse.crystals[x.color] <= 0) return false;
      purse.crystals[x.color] += d;
      return true;
    case 'goldToken':
      if (!undo && purse.gold <= 0) return false;
      purse.gold += d;
      return true;
    case 'blackToken':
      if (purse.blackEndless) return true;
      if (!undo && purse.black <= 0) return false;
      purse.black += d;
      return true;
    case 'stolen':
      if (!undo && !purse.stolen) return false;
      purse.stolen = undo;
      return true;
    case 'die':
    case 'blackDie':
      if (undo) { purse.taken.delete(x.index); purse.dice++; return true; }
      if (purse.dice <= 0 || purse.taken.has(x.index)) return false;
      purse.taken.add(x.index);
      purse.dice--;
      return true;
  }
}

const payCost = (x: Payment, ctx: Ctx): number =>
  x.from === 'crystal' ? (ctx.finalTurn ? 0.5 : W.crystal) : x.from === 'die' || x.from === 'blackDie' ? 0.2 : x.from === 'stolen' ? 0.3 : 0.05;

/** What using a source costs the hero, beyond the fight: the card that will not be there next turn, the mana, the Wound taken for it. */
export function playCost(state: GameState, p: Player, play: Play, ctx: Ctx): number {
  let cost = 0;
  if (play.type === 'playCard') {
    const id = p.hand[play.handIndex];
    const rest = p.hand.filter((_, i) => i !== play.handIndex);
    cost += cardCost(id, ctx);
    if (CARDS[id].type === 'artifact' && play.mode === 'strong' && !ctx.finalTurn) cost += cardWorth(id, ctx) - 2;
    for (const o of play.ops) {
      if (o.op === 'discard' || o.op === 'playExtra') cost += cardCost(rest[o.handIndex] ?? WOUND, ctx);
      if (o.op === 'throwAway') cost += cardCost(rest[o.handIndex] ?? WOUND, ctx) + Math.max(0, cardWorth(rest[o.handIndex] ?? WOUND, ctx));
    }
  } else if (play.type === 'useUnit') {
    const u = p.units[play.unit];
    cost += ctx.lastTurn ? 0.1 : (0.25 + 0.5 * ctx.roundShare) * [0, 1.1, 1.7, 2.5, 3.4][UNIT[u.id].level] * (unitRating(u.id) / 5);
  } else {
    cost += SKILL[play.skill].frequency === 'turn' ? 0.03 : ctx.lastTurn ? 0.03 : 0.5;
  }
  for (const o of play.ops) {
    if (o.op === 'pay') cost += payCost(o.payment, ctx);
    else if (o.op === 'wound') cost += woundCost(ctx) + W.woundInHand;
    else if (o.op === 'reputation') cost -= o.n * W.reputation * ctx.rf;
    else if (o.op === 'fame') cost -= o.n;
    else if (o.op === 'blockFlag') cost -= (o.destroy ? 3 : 0) + (o.armor ? 1 : 0) + (o.fireAttack ? 1.2 : 0);
  }
  return cost;
}

/** The card, Unit or Skill a play uses up. Copies of a card (or twin Units) are told apart by number. */
export function sourceOf(p: Player, play: Play): string {
  if (play.type === 'playCard') return `c:${p.hand[play.handIndex]}`;
  if (play.type === 'useUnit') return `u:${unitSig(p, play.unit)}`;
  return `s:${play.skill}`;
}
const unitSig = (p: Player, i: number): string => {
  const u = p.units[i];
  return `${u.id} ${u.banner ?? ''} ${u.bonded ? 'b' : ''}`;
};

export function variantOf(state: GameState, p: Player, play: Play, ctx: Ctx, plainOnly = true): Variant | null {
  if (plainOnly && !play.ops.every((o) => PLAIN.has(o.op))) return null;
  const v: Variant = { play, source: sourceOf(p, play), cards: [], pays: [], cost: playCost(state, p, play, ctx), attack: [], block: [], featureBlock: false, ignoreSwift: false, move: 0, influence: 0, points: 0 };
  let rest = p.hand;
  if (play.type === 'playCard') {
    v.cards.push(p.hand[play.handIndex]);
    rest = p.hand.filter((_, i) => i !== play.handIndex);
  }
  for (const o of play.ops) {
    if (o.op === 'pay') v.pays.push(o.payment);
    else if (o.op === 'attack') { v.attack.push({ kind: o.kind, element: o.element, n: o.n }); v.points += o.n; }
    else if (o.op === 'block') { v.block.push({ element: o.element, n: o.n }); v.points += o.n; }
    else if (o.op === 'featureBlock') { v.featureBlock = true; v.points += 4; }
    else if (o.op === 'move') v.move += o.n;
    else if (o.op === 'influence') v.influence += o.n;
    else if (o.op === 'blockFlag' && o.ignoreSwift) v.ignoreSwift = true;
    else if (o.op === 'discard' || o.op === 'throwAway' || o.op === 'playExtra') {
      // The card it takes along leaves the hand too; the later steps count from the hand without it.
      const id = rest[o.handIndex];
      if (id === undefined) return null;
      v.cards.push(id);
      rest = rest.filter((_, i) => i !== o.handIndex);
    }
  }
  return v;
}

/** The same play, written for a hand that has since lost some cards (and for twin Units already used). */
export function rewrite(play: Play, from: Player, now: Player): Play | null {
  if (play.type === 'useSkill') return play;
  if (play.type === 'useUnit') {
    if (!now.units[play.unit]?.spent && now.units[play.unit]?.wounds === 0) return play;
    const sig = unitSig(from, play.unit);
    const unit = now.units.findIndex((u, i) => !u.spent && u.wounds === 0 && unitSig(now, i) === sig);
    return unit < 0 ? null : { ...play, unit };
  }
  const id = from.hand[play.handIndex];
  const handIndex = now.hand.indexOf(id);
  if (handIndex < 0) return null;
  let then = from.hand.filter((_, i) => i !== play.handIndex);
  let rest = now.hand.filter((_, i) => i !== handIndex);
  const ops: Op[] = [];
  for (const o of play.ops) {
    if (o.op !== 'discard' && o.op !== 'throwAway' && o.op !== 'playExtra') { ops.push(o); continue; }
    const other = then[o.handIndex];
    const at = rest.indexOf(other);
    if (at < 0) return null;
    ops.push({ ...o, handIndex: at });
    then = then.filter((_, i) => i !== o.handIndex);
    rest = rest.filter((_, i) => i !== at);
  }
  return { ...play, handIndex, ops };
}

/** How many of each source the hero has: copies of a card in hand, twin Units ready. */
function supply(p: Player): Map<string, number> {
  const out = new Map<string, number>();
  for (const id of p.hand) if (id !== WOUND) out.set(`c:${id}`, (out.get(`c:${id}`) ?? 0) + 1);
  p.units.forEach((u, i) => { if (!u.spent && u.wounds === 0) out.set(`u:${unitSig(p, i)}`, (out.get(`u:${unitSig(p, i)}`) ?? 0) + 1); });
  for (const s of p.skills) out.set(`s:${s.id}`, 1);
  return out;
}

/** What a set of plays adds up to. */
export interface Sum {
  melee: Pool;
  ranged: Pool;
  siege: Pool;
  block: Pool;
  featureBlock: boolean;
  ignoreSwift: boolean;
  move: number;
  influence: number;
}

/**
 * The cheapest few sets of plays that reach a goal. `reached` is asked with what a set adds up to; sets are built
 * source by source, dearest sets cut off as soon as a cheaper one is known. `size` is what one play counts for
 * towards `needAtLeast`, the least a set must add up to before it is worth asking.
 */
export function cheapest(
  state: GameState, p: Player, variants: Variant[], size: (v: Variant) => number,
  reached: (sum: Sum) => boolean, needAtLeast: number, keep = 2,
): Variant[][] {
  const have = supply(p);
  // One entry per copy of a source, the strongest sources first so that good sets are found early.
  const groups = new Map<string, Variant[]>();
  for (const v of variants) {
    if (size(v) <= 0) continue;
    let g = groups.get(v.source);
    if (!g) groups.set(v.source, (g = []));
    g.push(v);
  }
  const sources: Variant[][] = [];
  for (const [source, g] of groups) {
    g.sort((a, b) => size(b) / (b.cost + 0.4) - size(a) / (a.cost + 0.4));
    for (let k = 0; k < Math.min(have.get(source) ?? 1, 3); k++) sources.push(g);
  }
  sources.sort((a, b) => Math.max(...b.map(size)) - Math.max(...a.map(size)));
  const most = sources.map((g) => Math.max(...g.map(size)));
  const tail = most.map((_, i) => most.slice(i).reduce((x, y) => x + y, 0));
  tail.push(0);

  const best: { cost: number; set: Variant[] }[] = [];
  const bar = () => (best.length < keep ? Infinity : best[best.length - 1].cost);
  const purse = purseOf(state, p);
  const hand = new Map<string, number>();
  for (const id of p.hand) hand.set(id, (hand.get(id) ?? 0) + 1);
  const sum: Sum = { melee: ZERO(), ranged: ZERO(), siege: ZERO(), block: ZERO(), featureBlock: false, ignoreSwift: false, move: 0, influence: 0 };
  const chosen: Variant[] = [];
  let total = 0;
  let tries = 0;

  const walk = (i: number, cost: number): void => {
    if (cost >= bar() || tries > 2500) return;
    if (total >= needAtLeast && chosen.length) {
      tries++;
      if (reached(sum)) {
        // No cheaper set is found by adding to one that already does the job.
        best.push({ cost, set: [...chosen] });
        best.sort((a, b) => a.cost - b.cost);
        if (best.length > keep) best.pop();
        return;
      }
    }
    if (i >= sources.length || total + tail[i] < needAtLeast) return;
    for (const v of sources[i]) {
      // The cards it needs must still be in hand, and its mana still unspent.
      let paid = 0;
      while (paid < v.pays.length && pay(purse, v.pays[paid])) paid++;
      if (paid < v.pays.length) { while (paid-- > 0) pay(purse, v.pays[paid], true); continue; }
      for (const id of v.cards) hand.set(id, (hand.get(id) ?? 0) - 1);
      if (!v.cards.some((id) => hand.get(id)! < 0)) {
        for (const a of v.attack) (a.kind === 'melee' ? sum.melee : a.kind === 'ranged' ? sum.ranged : sum.siege)[a.element] += a.n;
        for (const b of v.block) sum.block[b.element] += b.n;
        const was = [sum.featureBlock, sum.ignoreSwift];
        sum.featureBlock ||= v.featureBlock;
        sum.ignoreSwift ||= v.ignoreSwift;
        sum.move += v.move;
        sum.influence += v.influence;
        total += size(v);
        chosen.push(v);
        walk(i + 1, cost + Math.max(0.01, v.cost));
        chosen.pop();
        total -= size(v);
        sum.move -= v.move;
        sum.influence -= v.influence;
        [sum.featureBlock, sum.ignoreSwift] = was;
        for (const a of v.attack) (a.kind === 'melee' ? sum.melee : a.kind === 'ranged' ? sum.ranged : sum.siege)[a.element] -= a.n;
        for (const b of v.block) sum.block[b.element] -= b.n;
      }
      for (const id of v.cards) hand.set(id, hand.get(id)! + 1);
      for (let k = v.pays.length - 1; k >= 0; k--) pay(purse, v.pays[k], true);
    }
    walk(i + 1, cost);
  };
  walk(0, 0);
  return best.map((b) => b.set);
}

const attackSize = (v: Variant): number => v.attack.reduce((n, a) => n + a.n, 0);
const blockSize = (v: Variant): number => v.block.reduce((n, b) => n + b.n, 0) + (v.featureBlock ? 4 : 0);

const plus = (a: Pool, b: Pool): Pool => ({ physical: a.physical + b.physical, fire: a.fire + b.fire, ice: a.ice + b.ice, coldFire: a.coldFire + b.coldFire });

/** Sets of enemies worth striking at together: each alone, pairs, and everyone; all sets while they are few. */
function strikeSets(live: number[]): number[][] {
  if (live.length <= 3) {
    const out: number[][] = [];
    for (let mask = 1; mask < 1 << live.length; mask++) out.push(live.filter((_, i) => mask & (1 << i)));
    return out;
  }
  const out: number[][] = live.map((i) => [i]);
  for (let a = 0; a < live.length; a++) for (let b = a + 1; b < live.length; b++) out.push([live[a], live[b]]);
  out.push([...live]);
  return out;
}

export interface FightOptions {
  /** How many positions one fight may look at. */
  nodes: number;
  /** Cards that only weaken or help (not plain attacks and blocks) tried in a row in one phase. */
  tricks: number;
  deadline: number;
}

export class Fight {
  private memo = new Map<string, Solved>();
  nodes = 0;

  constructor(private ctx: Ctx, private leaf: (state: GameState) => number, private opts: FightOptions) {}

  private spent(): boolean {
    return this.nodes >= this.opts.nodes || Date.now() > this.opts.deadline;
  }

  /** The best the hero can make of the fight from here: the value at its end, and the actions that get there. */
  solve(state: GameState, tricks = 0, lastTrick = ''): Solved {
    const c = state.combat;
    if (!c || c.playerId !== this.ctx.pid || state.phase !== 'turns') return { value: this.leaf(state), line: [] };
    const p = state.players[this.ctx.pid];
    const sig = signature(state, p, c) + (tricks ? `|${tricks}${lastTrick}` : '');
    const known = this.memo.get(sig);
    if (known) return known;
    this.nodes++;
    const legal = legalActions(state);
    let best: Solved | null = null;
    const consider = (line: Action[], next: GameState, t = 0, last = ''): void => {
      const rest = this.solve(next, t, last);
      if (!best || rest.value > best.value) best = { value: rest.value, line: [...line, ...rest.line] };
    };

    if (c.phase === 'damage') {
      for (const a of legal) {
        if (a.type === 'assignDamage') { consider([a], applyAction(state, a, true).state); continue; }
        // From rules 8 the hero also picks which attack comes first, and may still use what lessens one.
        if (this.spent()) break;
        if (a.type === 'nextAttack' || a.type === 'wings') consider([a], applyAction(state, a, true).state);
        else if ((a.type === 'playCard' || a.type === 'useUnit' || a.type === 'useSkill') && tricks < this.opts.tricks && a.ops.some(eases)) consider([a], applyAction(state, a, true).state, tricks + 1, lastTrick);
      }
      this.memo.set(sig, best!);
      return best!;
    }

    const end = legal.find((a) => a.type === 'endPhase')!;
    // Out of time: stop spending cards and see the fight out.
    if (this.spent()) {
      consider([end], applyAction(state, end, true).state);
      this.memo.set(sig, best!);
      return best!;
    }

    const plays = legal.filter((a): a is Play => a.type === 'playCard' || a.type === 'useUnit' || a.type === 'useSkill');
    const variants: Variant[] = [];
    const others: Play[] = [];
    for (const play of plays) {
      const v = variantOf(state, p, play, this.ctx);
      if (v && (v.attack.length || v.block.length || v.featureBlock)) variants.push(v);
      else if (!v || play.ops.some((o) => o.op !== 'pay')) others.push(play);
    }
    const live = standing(c);

    /** Play a set out in the engine, then make the attack or block it was put together for. */
    const carry = (set: Variant[], then: Action): void => {
      let s = state;
      const line: Action[] = [];
      for (const v of set) {
        const play = rewrite(v.play, p, s.players[p.id]);
        if (!play) return;
        s = applyAction(s, play, true).state;
        line.push(play);
        // (A card that fells the last enemy ends the fight there and then.)
        if (!s.combat) return consider(line, s);
      }
      // The engine has the last word on whether the points are enough.
      const fight = s.combat!;
      if (then.type === 'attack' ? !canDefeat(fight, then.targets) : then.type === 'block' ? !canBlock(fight, then.target) : false) return;
      line.push(then);
      consider(line, applyAction(s, then, true).state);
    };

    if (c.phase === 'block') {
      const blocks = legal.filter((a) => a.type === 'block');
      // Points already gathered (by a Skill, by Diplomacy) that block something: use them.
      for (const b of blocks) consider([b], applyAction(state, b, true).state);
      for (const i of live) {
        const e = c.enemies[i];
        const attack = enemyAttack(e);
        if (!attack || e.noAttack || e.blocked || attack.value <= 0) continue;
        const sets = cheapest(state, p, variants, blockSize, (sum) => {
          const trial: Combat = { ...c, points: { ...c.points, block: plus(c.points.block, sum.block) }, featureBlock: c.featureBlock || sum.featureBlock, blockIgnoresSwift: c.blockIgnoresSwift || sum.ignoreSwift };
          return canBlock(trial, i);
        }, 1, this.opts.nodes > 80 ? 2 : 1);
        for (const set of sets) carry(set, { type: 'block', target: i });
      }
      for (const a of legal) if (a.type === 'cumber' || a.type === 'shortBlock' || a.type === 'parley' || a.type === 'wings') consider([a], applyAction(state, a, true).state, tricks, lastTrick);
    } else {
      // Points already there that bring something down.
      const ready = legal.filter((a): a is Extract<Action, { type: 'attack' }> => a.type === 'attack');
      if (ready.length) {
        const most = ready.reduce((x, y) => (y.targets.length > x.targets.length ? y : x));
        consider([most], applyAction(state, most, true).state);
      }
      const sets = strikeSets(live);
      const found: { set: Variant[]; targets: number[]; cost: number; fame: number }[] = [];
      for (const targets of sets) {
        // (Points already in the pools count too, and Sword of Justice doubles some: so the bound is a loose one.)
        const armor = targets.reduce((n, i) => n + enemyArmor(c.enemies[i]), 0);
        const pooled = [c.points.melee, c.points.ranged, c.points.siege].reduce((n, pool) => n + pool.physical + pool.fire + pool.ice + pool.coldFire, 0);
        const options = cheapest(state, p, variants, attackSize, (sum) => {
          const trial: Combat = { ...c, points: { melee: plus(c.points.melee, sum.melee), ranged: plus(c.points.ranged, sum.ranged), siege: plus(c.points.siege, sum.siege), block: c.points.block } };
          return canDefeat(trial, targets);
        }, Math.max(1, (c.doublePhysical ? armor / 2 : armor) - pooled), this.opts.nodes > 80 ? 2 : 1);
        const fame = targets.reduce((n, i) => n + ENEMY[c.enemies[i].enemyId].fame, 0);
        for (const set of options) found.push({ set, targets, cost: set.reduce((n, v) => n + v.cost, 0), fame });
      }
      // Bigger bags first; among equals, the cheaper.
      found.sort((a, b) => b.fame - a.fame || a.cost - b.cost);
      for (const f of found.slice(0, this.opts.nodes > 80 ? 8 : 5)) carry(f.set, { type: 'attack', targets: f.targets });
      for (const a of legal) if (a.type === 'agility' || a.type === 'wings') consider([a], applyAction(state, a, true).state, tricks, lastTrick);
    }

    // Cards that do something else to the fight: weaken an enemy, stop its attack, make mana. A few in a row at most,
    // in a fixed order so that the same pair is not tried both ways round.
    if (tricks < this.opts.tricks) {
      const seen = new Set<string>();
      for (const play of others) {
        if (this.spent()) break;
        const source = sourceOf(p, play);
        if (source < lastTrick || !useful(play, c)) continue;
        const what = JSON.stringify(play.ops.filter((o) => o.op !== 'pay')) + source;
        if (seen.has(what)) continue;
        seen.add(what);
        consider([play], applyAction(state, play, true).state, tricks + 1, source);
      }
    }
    consider([end], applyAction(state, end, true).state);
    this.memo.set(sig, best!);
    return best!;
  }
}

/** Whether a play that is not a plain attack or block can matter in this phase of a fight. */
function useful(play: Play, c: Combat): boolean {
  for (const o of play.ops) {
    switch (o.op) {
      case 'enemy': case 'enemies': case 'unitBoost': case 'unitsBoost': case 'shrug': case 'duel': case 'attacksBecome':
      case 'cardAttackBonus': case 'justice': case 'famePerEnemy': case 'wings': case 'unitsResistAll': case 'readyUnit':
      case 'token': case 'specialToken': case 'setDie': case 'extraDie': case 'polarize': case 'manaExploit': case 'manaClaim': case 'agility':
      case 'moveInCombat': case 'gloryAll': case 'endless': case 'sideways': case 'shapeshift': case 'playWound': case 'puppetUse':
      case 'attack': case 'block': case 'blockFlag': case 'featureBlock':
        return true;
      case 'move':
        if (c.phase === 'block') return true;
        break;
    }
  }
  return false;
}

/** What tells two moments of a fight apart, as far as what can still be done goes. */
function signature(state: GameState, p: Player, c: Combat): string {
  return JSON.stringify([
    c, [...p.hand].sort(), p.tokens, p.crystals, p.goldTokens, p.blackTokens, p.diceUsed, p.extraDice, p.movePoints, p.fame,
    p.units.map((u) => [u.spent, u.wounds, u.damaged]), p.skills.map((s) => [s.flipped, s.usedThisTurn]),
    state.source.map((d) => d.takenBy), p.unitBoost, p.cardAttackBonus, p.ambush, p.sidewaysBoost, p.shapeshift,
  ]);
}
