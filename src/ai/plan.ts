import {
  ENEMY, EXPLORE_COST, currentPlayerId, passingThrough, HEALING_COST, RUIN, UNIT, WOUND, applyAction, distance, exploreSlots, key, legalActions, moveCost, neighbors,
  reputationModifier, slotCenter, slotHexes, enterCost,
  type Action, type EnemyGroup, type GameState, type Hex, type Player,
} from '../engine';
import { clone } from '../engine/state';
import { Fight, cheapest, rewrite, variantOf, type Play, type Solved, type Variant } from './combat';
import { W, judge, keepWorth, potential, spite, standing, unitWorth, woundCost, type Ctx } from './value';

/**
 * A hero's turn, planned by what there is to do rather than by trying things at random. From where the hero stands
 * it lists what the hand could reach (a fight, a site, locals to deal with, land to explore, a better place to
 * stand), finds the cheapest cards that get there, plays each out in the engine (fights exactly, to their end) and
 * keeps the line that leaves the hero best off.
 *
 * What the hero cannot see is never looked at: the game it plans on has everything hidden reshuffled, and a fight
 * against a face-down token is judged over every token it could be.
 */

export interface Effort {
  /** Positions all the fights of one plan may look at between them, and the most any one of them may. */
  nodes: number;
  fightNodes: number;
  /** Helper cards (those that weaken an enemy or make mana) tried in a row within a fight. */
  tricks: number;
  /** Ways of paying for the same walk that are played out. */
  fundings: number;
  /** Fights played out per plan. */
  fights: number;
  /** Places to simply end the turn that are looked at closely. */
  stays: number;
  /** Stop looking and take the best so far after this moment. */
  deadline: number;
}

export interface Candidate extends Solved {
  what: string;
}

/** How things stood when the hero's turn began. */
export interface TurnStart {
  tiles: number;
  fame: number;
}
export const turnStart = (state: GameState, pid: number): TurnStart => ({ tiles: Object.keys(state.placedTiles).length, fame: state.players[pid].fame });

/**
 * What it costs to let a turn go by with nothing to show for it: no Fame won, nothing bought or recruited, no new
 * land, no rest taken. (A fight that brings nothing down is such a turn too: it is no way round the cost.)
 */
export function idleCost(state: GameState, ctx: Ctx, began: TurnStart): number {
  const p = state.players[ctx.pid];
  if (ctx.finalTurn || p.fame > began.fame || p.interacted || p.rested) return 0;
  return Object.keys(state.placedTiles).length > began.tiles ? 0 : W.idle;
}


// ---------------------------------------------------------------- the map, as the engine walks it

const cityConquered = (hex: Hex): boolean => hex.site === 'city' && hex.owner !== undefined;
const sharedSpace = (hex: Hex): boolean => hex.site === 'portal' || cityConquered(hex);
function isAssault(hex: Hex, p: Player): boolean {
  if (hex.site === 'keep') return hex.owner !== p.id;
  if (hex.site === 'city') return !cityConquered(hex);
  return hex.site === 'mageTower' && hex.owner === undefined;
}
const adjacentEnemies = (state: GameState, q: number, r: number): string[] =>
  neighbors(q, r).map(([nq, nr]) => key(nq, nr)).filter((k) => state.hexes[k]?.enemy);

interface Routes {
  /** Spaces the hero can come to rest on, with the Move it takes. (Another hero's space is only walked through: rules 9.) */
  cost: Map<string, number>;
  prev: Map<string, { from: string; fly?: true }>;
  /** Walls that can be stormed: the space to storm from, and the Move for the whole way in. */
  assaults: { key: string; from: string; cost: number }[];
}

/** Everywhere the hero could walk with `budget` Move, without provoking anyone on the way. */
function routes(state: GameState, p: Player, budget: number): Routes {
  const start = key(p.q, p.r);
  const cost = new Map<string, number>([[start, 0]]);
  const prev = new Map<string, { from: string; fly?: true }>();
  const assaults = new Map<string, { key: string; from: string; cost: number }>();
  const through = new Set<string>(passingThrough(state, p) ? [start] : []);
  // Druidic Paths makes one space cheaper, not every one: walk as if it were not there.
  const walker = p.terrain.once ? { ...p, terrain: { ...p.terrain, once: null } } : p;
  const open: [number, string][] = [[0, start]];
  // A flight in hand: every landing the engine offers is a first step of its own.
  if (p.flight) {
    for (const a of legalActions(state)) {
      if (a.type !== 'move' || !a.fly) continue;
      const k = key(a.q, a.r);
      const c = moveCost(state, a);
      if (isAssault(state.hexes[k], p)) { assaults.set(k, { key: k, from: start, cost: c }); continue; }
      cost.set(k, c);
      prev.set(k, { from: start, fly: true });
      open.push([c, k]);
    }
  }
  while (open.length) {
    let at = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[at][0]) at = i;
    const [d, k] = open.splice(at, 1)[0];
    if (d > cost.get(k)!) continue;
    const from = state.hexes[k];
    const near = adjacentEnemies(state, from.q, from.r);
    for (const [q, r] of neighbors(from.q, from.r)) {
      const nk = key(q, r);
      const hex = state.hexes[nk];
      if (!hex || hex.enemy) continue;
      const step = enterCost(state, walker, hex);
      if (step === null || d + step > budget) continue;
      const taken = !sharedSpace(hex) && state.players.some((o) => o.id !== p.id && o.q === q && o.r === r);
      if (taken && (state.rules < 9 || isAssault(hex, p))) continue;
      if (isAssault(hex, p)) {
        const known = assaults.get(nk);
        // Storm from where no rampaging enemy is drawn in, if there is such a way; else not from another hero's space (a
        // storm that fails falls back to it, and no hero can stay there); else the cheapest.
        const drawsIn = near.some((e) => adjacentEnemies(state, q, r).includes(e));
        const rank = d + step + (drawsIn ? 100 : 0) + (through.has(k) ? 50 : 0);
        if (!known || rank < (known as unknown as { rank: number }).rank) assaults.set(nk, Object.assign({ key: nk, from: k, cost: d + step }, { rank }));
        continue;
      }
      // Passing a rampaging enemy (beside it before the step and after) provokes it: not a way to walk.
      if (near.length && adjacentEnemies(state, q, r).some((e) => near.includes(e))) continue;
      if (d + step < (cost.get(nk) ?? Infinity)) {
        cost.set(nk, d + step);
        prev.set(nk, { from: k });
        if (taken) through.add(nk);
        open.push([d + step, nk]);
      }
    }
  }
  for (const k of through) cost.delete(k);
  return { cost, prev, assaults: [...assaults.values()] };
}

/** The steps from the hero's space to `to`, as actions. */
function steps(r: Routes, to: string): Action[] {
  const out: Action[] = [];
  for (let k = to; r.prev.has(k); k = r.prev.get(k)!.from) {
    const [q, rr] = k.split(',').map(Number);
    out.unshift({ type: 'move', q, r: rr, ...(r.prev.get(k)!.fly ? { fly: true as const } : {}) });
  }
  return out;
}

function exploreCost(state: GameState, p: Player): number {
  if (state.rules < 3) return EXPLORE_COST;
  const has = (id: string) => p.skills.some((s) => s.id === id);
  return Math.max(0, EXPLORE_COST - (has('braevalar-feral-allies') ? 1 : 0) - (state.time === 'night' && has('wolfhawk-hawk-eyes') ? 1 : 0));
}

/** Steps a play can have that change how the hero travels: such a card is tried first, and the walk planned after it. */
const TRAVEL = new Set(['terrain', 'terrainOnce', 'flight', 'moveBonus', 'spaceBending', 'weather']);
/** Steps whose outcome is not known until they are done. */
const CHANCY = new Set(['draw', 'woundDraw', 'rollWound', 'rollCrystals', 'dieCrystal', 'takeOffer', 'undiscardRandom', 'manaStorm', 'rollWounds', 'meltdown', 'mindRead', 'healingRitual']);

const isPlay = (a: Action): a is Play => a.type === 'playCard' || a.type === 'useUnit' || a.type === 'useSkill';

// ---------------------------------------------------------------- hidden tokens

interface World {
  state: GameState;
  weight: number;
}

/** The tokens of a pile lying face down on the map: the hero has not seen them, nor those still in the pile. */
function faceDown(state: GameState, group: EnemyGroup): string[] {
  const out: string[] = [];
  for (const hex of Object.values(state.hexes)) for (const g of hex.garrison ?? []) if (!g.revealed && ENEMY[g.enemyId].group === group) out.push(g.enemyId);
  return out;
}

const tally = (ids: string[]): [string, number][] => {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts];
};

/** The game once for each token that could be the next one drawn from a pile, weighted by how many there are. */
function drawWorlds(state: GameState, group: EnemyGroup): World[] {
  const pile = state.enemyPiles[group];
  // Any token not yet seen may be on top; once the pile is empty (its size is no secret) the discards are shuffled back in.
  const pool = pile.draw.length ? [...pile.draw, ...faceDown(state, group)] : [...pile.discard];
  if (!pool.length) return [{ state, weight: 1 }];
  return tally(pool).map(([id, n]) => {
    const s = clone(state);
    const draw = s.enemyPiles[group];
    if (!draw.draw.length) { draw.draw = draw.discard; draw.discard = []; }
    const at = draw.draw.lastIndexOf(id);
    if (at >= 0) draw.draw.push(...draw.draw.splice(at, 1));
    else draw.draw.push(id);
    return { state: s, weight: n / pool.length };
  });
}

/** The game once for each token a face-down defender could be. */
function garrisonWorlds(state: GameState, hexKey: string): World[] {
  const g = state.hexes[hexKey].garrison ?? [];
  const hidden = g.findIndex((x) => !x.revealed);
  if (hidden < 0) return [{ state, weight: 1 }];
  // With several face down (a city seen from afar), only the first is gone through; the rest stay as dealt.
  const group = ENEMY[g[hidden].enemyId].group;
  const pool = [...state.enemyPiles[group].draw, ...faceDown(state, group)];
  return tally(pool).map(([id, n]) => {
    const s = clone(state);
    s.hexes[hexKey].garrison![hidden].enemyId = id;
    return { state: s, weight: n / pool.length };
  });
}

// ---------------------------------------------------------------- the planner

export class Planner {
  private fightsLeft: number;
  private nodesLeft: number;
  private improveGain = 0;
  /** Everything looked at, best first: for tests and for watching the AI think. */
  seen: Candidate[] = [];

  /** `began`: the tiles on the map and the hero's Fame when this turn began, to know what it has done so far. */
  constructor(private root: GameState, private ctx: Ctx, private effort: Effort, private began: TurnStart = turnStart(root, ctx.pid)) {
    this.fightsLeft = effort.fights;
    this.nodesLeft = effort.nodes;
  }

  private get pid(): number { return this.ctx.pid; }
  private late(): boolean { return Date.now() > this.effort.deadline; }

  private offer(what: string, value: number, line: Action[]): void {
    if (!line.length || !Number.isFinite(value)) return;
    this.seen.push({ what, value, line });
  }

  /** The best line found, checked step by step against the rules. */
  run(): Candidate | null {
    const p = this.root.players[this.pid];
    const legal = legalActions(this.root);
    if (p.actionDone || p.rested) {
      const done = this.close(this.root, []);
      this.offer('finish', done.value, done.line);
    } else {
      // What tidying up before the end of the turn is worth here; other lines are credited with the same.
      const tidy = this.improve(this.root, []);
      this.improveGain = Math.max(0, tidy.value - judge(this.root, this.ctx));
      if (p.interacted) this.deal(this.root, []);
      else this.planFrom(this.root, [], legal, 0);
      const here = this.close(this.root, []);
      this.offer('stay', here.value - this.idle(this.root), here.line);
      if (!p.interacted) {
        this.rest(legal);
        this.announce(legal);
      }
    }
    this.seen.sort((a, b) => b.value - a.value);
    for (const c of this.seen) if (this.lawful(c.line)) return c;
    return null;
  }

  /** What it costs to let a turn go by with nothing to show for it. */
  private idle(state: GameState): number {
    return idleCost(state, this.ctx, this.began);
  }

  /** Whether every step of a line is legal when its turn comes. */
  private lawful(line: Action[]): boolean {
    let s = this.root;
    try {
      for (const a of line) {
        const r = applyAction(s, a);
        s = r.state;
        // What follows a reveal is planned again once it is seen.
        if (r.irreversible || a.type === 'endTurn') break;
      }
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------- ending a turn well

  /**
   * Before a turn ends: anything that leaves the hero better off without moving or fighting (healing, turning the
   * unused die into a crystal, a Skill that gives something for nothing, a Spell that takes from the other
   * heroes). One step at a time, best first. `open`: the last step brought something to light or handed the
   * choice to another hero, so the turn is planned again from there.
   */
  private improve(state: GameState, line: Action[]): { state: GameState; value: number; line: Action[]; open: boolean } {
    let s = state;
    let value = judge(s, this.ctx);
    const out = [...line];
    for (let round = 0; round < 6 && !this.late(); round++) {
      let pick: { a: Action; s: GameState; v: number; open: boolean } | null = null;
      for (const a of legalActions(s)) {
        let open = false;
        if (a.type === 'healWound' || a.type === 'healUnit') { /* always worth a look */ }
        else if (!isPlay(a)) continue;
        else if (a.type === 'playCard' && a.mode.startsWith('sideways')) continue;
        else if (a.ops.some((o) => o.op === 'move' || o.op === 'influence' || o.op === 'attack' || o.op === 'block' || TRAVEL.has(o.op))) continue;
        else if (a.ops.some((o) => CHANCY.has(o.op))) {
          // Of the steps with an unknown outcome, only those that reach the other heroes are weighed here: what the
          // caster gets from them is certain enough.
          if (!a.ops.some((o) => o.op === 'meltdown' || o.op === 'mindRead')) continue;
          open = true;
        }
        const next = applyAction(s, a, true).state;
        // A Wound taken for mana, or a Unit spent for nothing, shows in the judgement; what is gained is weighed against it.
        const v = judge(next, this.ctx) + spite(s, this.pid, a, this.ctx) - (a.type === 'useSkill' ? 0 : 0.02);
        if (v > value + 0.05 && (!pick || v > pick.v)) pick = { a, s: next, v, open };
      }
      if (!pick) break;
      s = pick.s;
      value = pick.v;
      out.push(pick.a);
      if (pick.open || currentPlayerId(s) !== this.pid) return { state: s, value, line: out, open: true };
    }
    return { state: s, value, line: out, open: false };
  }

  /** Tidy up and end the turn. A turn must use a card while the hero holds one that can be played: the least useful goes. */
  private close(state: GameState, line: Action[]): Solved {
    const done = this.improve(state, line);
    if (done.open) return { value: done.value, line: done.line };
    let s = done.state;
    const out = done.line;
    let legal = legalActions(s);
    if (!legal.some((a) => a.type === 'endTurn')) {
      let pick: { a: Action; s: GameState; v: number } | null = null;
      for (const a of legal) {
        if (a.type !== 'playCard') continue;
        const next = applyAction(s, a, true).state;
        const v = judge(next, this.ctx);
        if (!pick || v > pick.v) pick = { a, s: next, v };
      }
      if (!pick) return { value: -Infinity, line: [] };
      s = pick.s;
      out.push(pick.a);
      legal = legalActions(s);
      if (!legal.some((a) => a.type === 'endTurn')) return { value: -Infinity, line: [] };
    }
    out.push({ type: 'endTurn' });
    return { value: judge(s, this.ctx), line: out };
  }

  /**
   * Rest: a card and every Wound in hand go to the discard pile, and nothing else happens this turn. A card or a Unit
   * that heals may be used first (rules 7): a Wound healed is gone for good, one rested away comes back.
   */
  private rest(legal: Action[]): void {
    if (!this.root.players[this.pid].hand.includes(WOUND)) return;
    this.restFrom(this.root, [], legal);
    for (const a of legal) {
      if (this.late()) return;
      if (!isPlay(a) || !a.ops.some((o) => o.op === 'heal')) continue;
      const next = applyAction(this.root, a, true).state;
      if (next.players[this.pid].hand.includes(WOUND)) this.restFrom(next, [a], legalActions(next));
    }
  }

  private restFrom(state: GameState, line: Action[], legal: Action[]): void {
    const p = state.players[this.pid];
    const rests = legal.filter((a): a is Extract<Action, { type: 'rest' }> => a.type === 'rest');
    const least = rests.length ? rests.reduce((x, y) => (keepWorth(p.hand[y.handIndex]) < keepWorth(p.hand[x.handIndex]) ? y : x)) : legal.find((a) => a.type === 'slowRecovery');
    if (!least) return;
    const done = this.close(applyAction(state, least, true).state, [...line, least]);
    this.offer('rest', done.value, done.line);
  }

  /**
   * End the Round, when the deck is empty: the cards in hand are given up for a fresh hand a turn sooner. Worth it
   * once those cards have no good turn left in them.
   */
  private announce(legal: Action[]): void {
    const a = legal.find((x) => x.type === 'announceEndOfRound');
    if (!a) return;
    const others = this.seen.filter((c) => c.what !== 'stay' && c.what !== 'rest');
    const gain = others.length ? Math.max(...others.map((c) => c.value)) - judge(this.root, this.ctx) : -Infinity;
    if (gain < 1.2) this.offer('announce', 1e9, [a]);
  }

  // ---------------------------------------------------------------- moving and what it leads to

  private planFrom(state: GameState, line: Action[], legal: Action[], depth: number): void {
    const p = state.players[this.pid];
    const plays = legal.filter(isPlay);
    const walkers: Variant[] = [];
    for (const play of plays) {
      if (!play.ops.some((o) => o.op === 'move')) continue;
      const v = variantOf(state, p, play, this.ctx, false);
      if (v && v.move > 0) walkers.push(v);
    }
    // The most Move the hand could make: the best of each source, as many times as there are copies.
    const bySource = new Map<string, number>();
    for (const v of walkers) bySource.set(v.source, Math.max(bySource.get(v.source) ?? 0, v.move));
    let extra = 0;
    for (const [source, most] of bySource) extra += most * (source.startsWith('c:') ? p.hand.filter((id) => `c:${id}` === source).length : 1);
    const reach = routes(state, p, p.movePoints + extra);

    /** Pay for a walk of `need` Move and make it; each way of paying is handed to `then`. */
    const go = (need: number, path: Action[], then: (s: GameState, l: Action[]) => void, ways = depth ? 1 : this.effort.fundings): void => {
      const short = need - p.movePoints;
      const sets = short <= 0 ? [[] as Variant[]] : cheapest(state, p, walkers, (v) => v.move, (sum) => sum.move >= short, short, ways);
      for (const set of sets) {
        let s = state;
        const l = [...line];
        let ok = true;
        for (const v of set) {
          const play = rewrite(v.play, p, s.players[this.pid]);
          if (!play) { ok = false; break; }
          s = applyAction(s, play, true).state;
          l.push(play);
        }
        if (!ok || s.players[this.pid].movePoints < need) continue;
        for (const step of path) {
          if (s.combat && step !== path[path.length - 1]) { ok = false; break; }
          s = applyAction(s, step, true).state;
          l.push(step);
        }
        if (ok) then(s, l);
      }
    };

    // Fights within reach, the most promising first.
    interface Fighting { prior: number; need: number; path: Action[]; start: Action; hidden: null | { kind: 'garrison'; hex: string } | { kind: 'draw'; group: EnemyGroup } | { kind: 'sample' }; peek: boolean; what: string }
    const fights: Fighting[] = [];
    const prior = (q: number, r: number): number => this.ctx.targets.find((t) => t.q === q && t.r === r && t.kind !== 'locals' && t.kind !== 'rest' && t.kind !== 'explore')?.worth ?? 0.5;
    const rampaging = new Map<string, { cost: number; from: string }>();
    for (const [k, c] of reach.cost) {
      const hex = state.hexes[k];
      for (const e of adjacentEnemies(state, hex.q, hex.r)) {
        const known = rampaging.get(e);
        if (!known || c < known.cost) rampaging.set(e, { cost: c, from: k });
      }
      // An altar in the ruins: its tribute of mana for Fame, if the hero can pay it on arriving.
      if (hex.site === 'ruins' && hex.ruin?.revealed && RUIN[hex.ruin.token].kind === 'altar') {
        go(c, steps(reach, k), (s, l) => {
          const enter = legalActions(s).find((a) => a.type === 'enterSite');
          if (enter) this.offer(`altar ${k}`, judge(applyAction(s, enter, true).state, this.ctx) + this.improveGain, [...l, enter]);
        }, 1);
      }
      const enter = this.entering(hex);
      if (enter) fights.push({ prior: prior(hex.q, hex.r), need: c, path: steps(reach, k), start: { type: 'enterSite' }, hidden: enter.hidden, peek: false, what: `enter ${hex.site} ${k}` });
    }
    for (const [e, { cost, from }] of rampaging) {
      const hex = state.hexes[e];
      fights.push({ prior: prior(hex.q, hex.r), need: cost, path: steps(reach, from), start: { type: 'challenge', targets: [e] }, hidden: null, peek: false, what: `challenge ${hex.enemy} ${e}` });
    }
    for (const a of reach.assaults) {
      const hex = state.hexes[a.key];
      const faceDown = (hex.garrison ?? []).some((g) => !g.revealed);
      const retake = hex.site === 'keep' && hex.owner !== undefined;
      // By day (and always at a city) the defenders are seen from the space beside the walls, before the hero commits.
      const seenFirst = faceDown && (hex.site === 'city' || state.time === 'day' || p.daySight);
      fights.push({
        prior: prior(hex.q, hex.r), need: a.cost, path: steps(reach, a.from), start: { type: 'move', q: hex.q, r: hex.r },
        hidden: retake ? { kind: 'draw', group: 'keep' } : faceDown ? { kind: 'garrison', hex: a.key } : null, peek: seenFirst, what: `assault ${hex.site} ${a.key}`,
      });
    }
    fights.sort((a, b) => b.prior - a.prior);
    for (const f of fights) {
      if (this.fightsLeft <= 0 || this.late()) break;
      if (f.prior < -4) continue;
      this.fightsLeft--;
      // (Against tokens not yet seen, one way of paying for the walk is enough to know whether to go.)
      go(f.need, f.path, (s, l) => this.fight(s, l, f.start, f.hidden, f.peek, f.what), f.hidden || depth ? 1 : this.effort.fundings);
    }

    // Land to explore: each place the next tile could go, from the nearest space beside it.
    const slots = exploreSlots(state);
    if (slots.length && !this.late()) {
      const cost = exploreCost(state, p);
      const worth = this.ctx.targets.find((t) => t.kind === 'explore')?.worth ?? 0;
      for (const [i, j] of slots) {
        let at: { k: string; c: number } | null = null;
        for (const [q, r] of slotHexes(i, j)) {
          for (const [nq, nr] of neighbors(q, r)) {
            const c = reach.cost.get(key(nq, nr));
            if (c !== undefined && (!at || c < at.c)) at = { k: key(nq, nr), c };
          }
        }
        if (!at) continue;
        const [cq, cr] = slotCenter(i, j);
        go(at.c + cost, steps(reach, at.k), (s, l) => {
          const me = s.players[this.pid];
          // New land: what it is worth to have it, with what is left in hand to use on it.
          const value = standing(s, this.ctx, false) + this.potentialWithoutExplore(s) + worth + 0.12 * Math.min(4, me.movePoints - cost) - 0.01 * distance(me.q, me.r, cq, cr) + this.improveGain;
          this.offer(`explore ${i},${j}`, value, [...l, { type: 'explore', i, j }]);
        }, 1);
      }
    }

    // Locals to deal with.
    for (const [k, c] of reach.cost) {
      if (this.late()) break;
      const hex = state.hexes[k];
      if (!this.localsAt(hex, p)) continue;
      go(c, steps(reach, k), (s, l) => this.deal(s, l), 1);
    }

    // Better places to stand: the few that promise most are played out to the end of the turn.
    const places: { k: string; c: number; v: number }[] = [];
    for (const [k, c] of reach.cost) {
      if (c === 0) continue;
      const hex = state.hexes[k];
      const lure = hex.site === 'mine' && hex.color && p.crystals[hex.color] < 3 ? W.crystal : hex.site === 'glade' && [...p.hand, ...p.deck, ...p.discard].includes(WOUND) ? woundCost(this.ctx) : 0;
      places.push({ k, c, v: potential(state, this.ctx, k) + lure - 0.22 * Math.max(0, c - p.movePoints) });
    }
    places.sort((a, b) => b.v - a.v);
    for (const place of places.slice(0, this.effort.stays)) {
      if (this.late()) break;
      go(place.c, steps(reach, place.k), (s, l) => {
        const done = this.close(s, l);
        this.offer(`walk ${place.k}`, done.value - this.idle(s), done.line);
      }, 1);
    }

    // Cards that change the going (cheaper terrain, a flight): play one, and plan the walk again after it.
    if (depth < 1) {
      const seen = new Set<string>();
      for (const play of plays) {
        if (this.late() || seen.size >= 2) break;
        if (!play.ops.some((o) => TRAVEL.has(o.op))) continue;
        const what = JSON.stringify(play.ops.filter((o) => o.op !== 'pay'));
        if (seen.has(what)) continue;
        seen.add(what);
        const next = applyAction(state, play, true).state;
        this.planFrom(next, [...line, play], legalActions(next), depth + 1);
      }
    }
  }

  private potentialWithoutExplore(state: GameState): number {
    return potential(state, { ...this.ctx, targets: this.ctx.targets.filter((t) => t.kind !== 'explore') });
  }

  /** Whether the hero could enter the site on this space for a fight, and what of it is hidden. */
  private entering(hex: Hex): { hidden: null | { kind: 'garrison'; hex: string } | { kind: 'draw'; group: EnemyGroup } | { kind: 'sample' } } | null {
    const k = key(hex.q, hex.r);
    switch (hex.site) {
      case 'dungeon': return { hidden: { kind: 'draw', group: 'dungeon' } };
      case 'tomb': return { hidden: { kind: 'draw', group: 'draconum' } };
      case 'den':
        if (hex.owner !== undefined || !hex.garrison?.length) return null;
        return { hidden: hex.garrison.some((g) => !g.revealed) ? { kind: 'garrison', hex: k } : null };
      case 'spawningGrounds':
        if (hex.owner !== undefined) return null;
        return { hidden: hex.garrison?.length && hex.garrison.every((g) => g.revealed) ? null : { kind: 'sample' } };
      case 'ruins': {
        if (!hex.ruin) return null;
        // A face-down token is turned over by entering; that is left to the walk-and-see of a later turn by day.
        if (!hex.ruin.revealed) return null;
        const token = RUIN[hex.ruin.token];
        if (token.kind === 'altar') return null;
        return { hidden: hex.garrison?.length ? null : { kind: 'sample' } };
      }
      default: return null;
    }
  }

  /**
   * A fight, from the step that starts it. Against face-down tokens it is played out once for each token it could
   * be. `peek`: the tokens are seen before the hero commits, so a hopeless one can still be walked away from.
   */
  private fight(state: GameState, line: Action[], start: Action, hidden: null | { kind: 'garrison'; hex: string } | { kind: 'draw'; group: EnemyGroup } | { kind: 'sample' }, peek: boolean, what: string): void {
    const worlds: World[] =
      !hidden ? [{ state, weight: 1 }]
      : hidden.kind === 'garrison' ? garrisonWorlds(state, hidden.hex)
      : hidden.kind === 'draw' ? drawWorlds(state, hidden.group)
      : this.samples(state);
    // (Already beside the walls with the tokens still face down: there is no looking first.)
    if (!line.length) peek = false;
    const away = peek ? judge(state, this.ctx) - this.idle(state) - 0.3 : -Infinity;
    let value = 0;
    let first: Action[] | null = null;
    for (const w of worlds) {
      let s: GameState;
      try { s = applyAction(w.state, start, true).state; } catch { return; }
      // Each fight may use a share of the thinking still left: the promising ones come first and get the most.
      const nodes = Math.max(14, Math.min(this.effort.fightNodes, Math.floor((this.nodesLeft * 0.3) / worlds.length)));
      const solver = new Fight(this.ctx, (x) => judge(x, this.ctx) - this.idle(x), { nodes, tricks: this.effort.tricks, deadline: this.effort.deadline });
      const solved = s.combat ? solver.solve(s) : { value: judge(s, this.ctx) - this.idle(s), line: [] };
      this.nodesLeft = Math.max(0, this.nodesLeft - solver.nodes);
      value += w.weight * Math.max(solved.value, away);
      first ??= solved.line;
    }
    value += this.improveGain;
    // With a peek first, the plan is only to walk up and look; otherwise the fight is on.
    if (hidden || peek) this.offer(what, value, peek ? line : [...line, start]);
    else this.offer(what, value, [...line, start, ...(first ?? [])]);
  }

  /** A few games with everything hidden dealt afresh, for fights against more than one unseen token. */
  private samples(state: GameState): World[] {
    const out: World[] = [];
    for (let k = 0; k < 4; k++) {
      const s = clone(state);
      for (const pile of Object.values(s.enemyPiles)) {
        // (A plain rotation is enough to bring different tokens to the top.)
        if (pile.draw.length > 1) pile.draw.unshift(...pile.draw.splice(pile.draw.length - (k * 2 + 1) % pile.draw.length));
      }
      out.push({ state: s, weight: 0.25 });
    }
    return out;
  }

  // ---------------------------------------------------------------- dealing with locals

  private localsAt(hex: Hex, p: Player): boolean {
    if (hex.site === 'village') return true;
    if (hex.site === 'monastery') return !hex.burned;
    if (hex.site === 'keep') return hex.owner === p.id;
    if (hex.site === 'mageTower') return hex.owner !== undefined;
    return cityConquered(hex);
  }

  /** At a place with locals: what Influence could buy, each with the cheapest cards that pay for it. */
  private deal(state: GameState, line: Action[]): void {
    const p = state.players[this.pid];
    const hex = state.hexes[key(p.q, p.r)];
    const modifier = p.interacted ? 0 : p.ignoreReputation ? 0 : reputationModifier(p.reputation);
    if (modifier === null) return;
    const base = p.influencePoints + modifier + (!p.interacted && hex.site === 'city' ? hex.shields?.[p.id] ?? 0 : 0);
    const legal = legalActions(state);
    const givers: Variant[] = [];
    for (const play of legal.filter(isPlay)) {
      if (!play.ops.some((o) => o.op === 'influence')) continue;
      const v = variantOf(state, p, play, this.ctx, false);
      if (v && v.influence > 0) givers.push(v);
    }
    // What is for sale here, and for how much.
    const wants: { need: number; match: (a: Action, s: GameState) => boolean; what: string }[] = [];
    const icon = hex.site === 'city' ? (hex.color === 'white' ? 'any' : 'city') : hex.site;
    const room = p.units.filter((u) => !u.bonded).length < 1 + Math.floor((p.level - 1) / 2);
    const bonds = p.skills.some((s) => s.id === 'norowas-bonds-of-loyalty') && !p.units.some((u) => u.bonded);
    if (!p.noRecruit) {
      const seen = new Set<string>();
      for (const id of state.offers.units) {
        const unit = UNIT[id];
        if (seen.has(id) || (icon !== 'any' && !unit.recruitAt.includes(icon as never))) continue;
        seen.add(id);
        const cost = Math.max(0, unit.cost - (p.recruitDiscount?.amount ?? 0));
        if (bonds) wants.push({ need: Math.max(0, cost - 5), match: (a, s) => a.type === 'recruit' && !!a.bonds && s.offers.units[a.index] === id, what: `recruit ${id}` });
        else if (room) wants.push({ need: cost, match: (a, s) => a.type === 'recruit' && a.disband === undefined && s.offers.units[a.index] === id, what: `recruit ${id}` });
        else {
          // No Command token free: the weakest Unit makes way, if the newcomer is clearly better.
          const weakest = p.units.map((u, i) => ({ i, w: unitWorth(u, this.ctx) })).filter((x) => !p.units[x.i].bonded).sort((a, b) => a.w - b.w)[0];
          if (weakest && unitWorth({ id, spent: false, wounds: 0 }, this.ctx) > weakest.w + 3) wants.push({ need: cost, match: (a, s) => a.type === 'recruit' && a.disband === weakest.i && s.offers.units[a.index] === id, what: `recruit ${id} for ${p.units[weakest.i].id}` });
        }
      }
    }
    const healing = hex.site === 'village' ? HEALING_COST.village : hex.site === 'monastery' && !hex.burned ? HEALING_COST.monastery : null;
    const hurt = p.hand.filter((id) => id === WOUND).length + p.units.filter((u) => u.wounds > 0).length;
    if (healing !== null) for (let n = 1; n <= Math.min(3, hurt); n++) wants.push({ need: healing * n, match: (a) => a.type === 'buyHealing', what: `heal ${n}` });
    for (const item of ['spell', 'advancedAction', 'artifact'] as const) {
      const need = item === 'spell' ? 7 : item === 'advancedAction' ? 6 : 12;
      wants.push({ need, match: (a) => a.type === 'buy' && a.item === item && !a.learn && a.index !== -1, what: `buy ${item}` });
    }

    for (const want of wants) {
      if (this.late()) break;
      const short = want.need - base;
      const sets = short <= 0 ? [[] as Variant[]] : cheapest(state, p, givers, (v) => v.influence, (sum) => sum.influence >= short, short, 1);
      for (const set of sets) {
        let s = state;
        const l = [...line];
        let ok = true;
        for (const v of set) {
          const play = rewrite(v.play, p, s.players[this.pid]);
          if (!play) { ok = false; break; }
          s = applyAction(s, play, true).state;
          l.push(play);
        }
        if (!ok) continue;
        // Buy, and keep buying the same while it can be paid for and still does good (healing, mostly).
        let bought = 0;
        for (let k = 0; k < 4; k++) {
          const options = legalActions(s).filter((a) => want.match(a, s));
          if (!options.length) break;
          let pick: { a: Action; s: GameState; v: number } | null = null;
          for (const a of options) {
            const next = applyAction(s, a, true).state;
            const v = judge(next, this.ctx);
            if (!pick || v > pick.v) pick = { a, s: next, v };
          }
          if (!pick || (bought > 0 && pick.v <= judge(s, this.ctx))) break;
          s = pick.s;
          l.push(pick.a);
          bought++;
          // Healing bought goes on the Wounds in hand at once, or waits to be given to a Unit.
          for (let h = 0; h < 3; h++) {
            const heals = legalActions(s).filter((a) => a.type === 'healWound' || a.type === 'healUnit');
            if (!heals.length) break;
            const a = heals.find((x) => x.type === 'healWound') ?? heals[0];
            s = applyAction(s, a, true).state;
            l.push(a);
          }
          if (!want.what.startsWith('heal')) break;
        }
        if (!bought) continue;
        const done = this.close(s, l);
        this.offer(want.what, done.value, done.line);
      }
    }
  }
}
