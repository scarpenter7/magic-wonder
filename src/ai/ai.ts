import {
  CARDS, ENEMY, Rng, UNIT, WOUND, applyAction, enemyAbilities, enemyArmor, enemyAttack, currentPlayerId, legalActions, slotHexes, slotInWedge,
  type Action, type GameState, type Player,
} from '../engine';

/**
 * A computer-controlled hero. It plans one turn at a time by playing the turn out many times with a
 * biased random policy, scoring where each try ends up, and keeping the best line.
 *
 * It does not peek: every plan is made on a copy of the game in which everything the hero cannot
 * see (deck orders, face-down tokens, the tile stack) has been reshuffled.
 */

const clone = <T>(x: T): T => structuredClone(x);
const dist = (q1: number, r1: number, q2: number, r2: number): number =>
  (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(q1 + r1 - q2 - r2)) / 2;

/** Reshuffle everything hidden from `pid`, so planning cannot use information the hero does not have. */
export function determinize(state: GameState, pid: number, seed: number): GameState {
  const s = clone(state);
  s.rngState = seed | 0;
  const rng = new Rng(s);
  rng.shuffle(s.players[pid].deck);
  rng.shuffle(s.players[pid].skillDeck);
  for (const deck of Object.values(s.decks)) rng.shuffle(deck);
  for (const kind of ['core', 'countryside'] as const) {
    const slots = s.tileStack.map((t, i) => (t.kind === kind ? i : -1)).filter((i) => i >= 0);
    const tiles = rng.shuffle(slots.map((i) => s.tileStack[i]));
    slots.forEach((slot, k) => (s.tileStack[slot] = tiles[k]));
  }
  // A face-down token could be anything still unseen in its pile: put it back, shuffle, and draw another.
  for (const pile of Object.values(s.enemyPiles)) rng.shuffle(pile.draw);
  for (const hex of Object.values(s.hexes)) {
    for (const g of hex.garrison ?? []) {
      if (g.revealed) continue;
      const pile = s.enemyPiles[ENEMY[g.enemyId].group].draw;
      pile.unshift(g.enemyId);
      g.enemyId = pile.pop()!;
    }
    if (hex.ruin && !hex.ruin.revealed) {
      s.ruinPile.unshift(hex.ruin.token);
      hex.ruin.token = rng.shuffle(s.ruinPile).pop()!;
    }
  }
  for (const pile of Object.values(s.enemyPiles)) rng.shuffle(pile.draw);
  rng.shuffle(s.ruinPile);
  return s;
}

// ---------------------------------------------------------------- evaluation

const SITE_PULL: Record<string, number> = { keep: 3, mageTower: 3, den: 3, dungeon: 2, ruins: 2, spawningGrounds: 1, tomb: 1, city: 1, monastery: 1, village: 1 };

interface Goal { q: number; r: number; pull: number }

/** Things worth walking to: unconquered sites, rampaging enemies, and places from which to explore. */
function goals(state: GameState): Goal[] {
  const out: Goal[] = [];
  for (const hex of Object.values(state.hexes)) {
    if (hex.enemy) out.push({ q: hex.q, r: hex.r, pull: 2 });
    else if (hex.site && hex.owner === undefined && SITE_PULL[hex.site]) out.push({ q: hex.q, r: hex.r, pull: SITE_PULL[hex.site] });
  }
  if (state.tileStack.length) {
    for (const slot of Object.keys(state.placedTiles)) {
      const [i, j] = slot.split(',').map(Number);
      for (const [di, dj] of [[1, 0], [0, 1], [-1, 1], [1, -1], [-1, 0], [0, -1]]) {
        if (!slotInWedge(i + di, j + dj) || state.placedTiles[`${i + di},${j + dj}`]) continue;
        // Any revealed space touching the empty slot will do.
        for (const [q, r] of slotHexes(i + di, j + dj)) {
          for (const [dq, dr] of [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]) {
            const near = state.hexes[`${q + dq},${r + dr}`];
            if (near && near.terrain !== 'lake' && near.terrain !== 'mountain') out.push({ q: near.q, r: near.r, pull: 4 });
          }
        }
      }
    }
  }
  return out;
}

/** How far the hero is from something worth doing. */
function nearestGoal(state: GameState, p: Player): number {
  let best = 12;
  for (const g of goals(state)) best = Math.min(best, dist(p.q, p.r, g.q, g.r) + (4 - g.pull));
  return best;
}

/** A hero's standing: mostly Fame, plus the things that turn into Fame later, less the Wounds that slow it down. */
export function evaluate(state: GameState, pid: number): number {
  const p = state.players[pid];
  const cards = [...p.deck, ...p.hand, ...p.discard, ...p.playArea, ...p.tacticStore];
  const count = (type: string) => cards.filter((id) => (type === 'wound' ? id === WOUND : CARDS[id].type === type)).length;
  const crystals = p.crystals.red + p.crystals.blue + p.crystals.green + p.crystals.white;
  let score = p.fame * 12 + p.level * 12;
  score += 12 * count('spell') + 8 * count('advanced') + 12 * count('artifact') + 8 * p.skills.length;
  score += 3 * crystals + 1.5 * p.reputation;
  score += p.units.reduce((n, u) => n + UNIT[u.id].level * (u.wounds ? 3 : 7), 0);
  score -= 8 * count('wound') + 3 * p.hand.filter((id) => id === WOUND).length;
  score += 10 * p.rewards.length + 8 * p.pending.length + 6 * p.pendingCrystals;
  for (const hex of Object.values(state.hexes)) {
    if (hex.owner === pid && hex.site === 'keep') score += 8;
    if (hex.shields?.[pid]) score += 15 * hex.shields[pid];
  }
  score += 8 * Object.keys(state.placedTiles).length;
  score -= 4 * nearestGoal(state, p);
  // Cards still to come this Round are worth keeping: spending one for nothing is a loss.
  score += 0.8 * (p.deck.length + p.hand.filter((id) => id !== WOUND).length);
  return score;
}

// ---------------------------------------------------------------- playing a turn out

/** How eagerly the playout policy picks each kind of action. The search then keeps whichever line scored best. */
function weight(a: Action, state: GameState, goal: Goal | null): number {
  const p = state.players[currentPlayerId(state)!];
  switch (a.type) {
    case 'attack': return 30 * a.targets.length;
    case 'block': return 25;
    case 'explore': return 14;
    case 'recruit': return 12;
    case 'useSkill': return 8;
    case 'useUnit': return 5;
    case 'claim': return a.index >= 0 ? 10 : 1;
    case 'healUnit': return 10;
    case 'buy': return 8;
    case 'buyHealing': return 6;
    case 'chooseCrystal': return 5;
    case 'playCard': {
      const base = (a.mode === 'strong' ? 5 : a.mode === 'basic' ? 5 : 3) * (state.combat ? 1.5 : 1);
      // On the way to a goal, Move is what matters.
      const moving = goal && !state.combat && dist(p.q, p.r, goal.q, goal.r) > 0 && a.ops.some((o) => o.op === 'move');
      return moving ? base * 3 : base;
    }
    case 'move': {
      // Steps toward this playout's goal are strongly preferred; steps away are rare.
      if (!goal) return 6;
      const now = dist(p.q, p.r, goal.q, goal.r);
      const then = dist(a.q, a.r, goal.q, goal.r);
      return then < now ? 30 : then === now ? 3 : 0.5;
    }
    case 'challenge': return a.targets.length === 1 ? 4 : 1;
    case 'enterSite': return 4;
    case 'assignDamage': return 5;
    case 'endPhase': return state.combat?.phase === 'ranged' ? 6 : 2;
    case 'endTurn': return 2;
    case 'rest': return 0.3;
    case 'burnMonastery': return 0.3;
    case 'plunder': return 0.5;
    case 'announceEndOfRound': return 1;
    default: return 2;
  }
}

function pick(actions: Action[], state: GameState, rng: Rng, goal: Goal | null): Action {
  const weights = actions.map((a) => weight(a, state, goal));
  let roll = rng.next() * weights.reduce((x, y) => x + y, 0);
  for (let i = 0; i < actions.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return actions[i];
  }
  return actions[actions.length - 1];
}

// ---------------------------------------------------------------- fighting sensibly

type Adding = Extract<Action, { type: 'playCard' | 'useUnit' | 'useSkill' }>;

/** Attack or Block points an action would add to the pool. */
function gain(a: Action, kind: 'attack' | 'block', rangedOnly: boolean): number {
  if (a.type !== 'playCard' && a.type !== 'useUnit' && a.type !== 'useSkill') return 0;
  return a.ops.reduce((n, o) => n + (o.op === kind && !(rangedOnly && o.op === 'attack' && o.kind === 'melee') ? o.n : 0), 0);
}

/** The strongest contribution each card, Unit or Skill can make, best first; cheaper ways win ties. */
function bestSources(legal: Action[], kind: 'attack' | 'block', rangedOnly: boolean): Adding[] {
  const best = new Map<string, Adding>();
  for (const a of legal) {
    const g = gain(a, kind, rangedOnly);
    if (g <= 0) continue;
    const add = a as Adding;
    const source = add.type === 'playCard' ? `c${add.handIndex}` : add.type === 'useUnit' ? `u${add.unit}` : `s${add.skill}`;
    const held = best.get(source);
    const better = !held || g > gain(held, kind, rangedOnly) || (g === gain(held, kind, rangedOnly) && add.ops.length < held.ops.length);
    if (better) best.set(source, add);
  }
  return [...best.values()].sort((x, y) => gain(y, kind, rangedOnly) - gain(x, kind, rangedOnly));
}

const total = (pool: Record<string, number>): number => Object.values(pool).reduce((x, y) => x + y, 0);

/**
 * A steady hand in combat: block the worst attack if the cards can cover it, gather attack only
 * when it can bring something down, and never spend cards on a fight that cannot be moved.
 * (It ignores elements and resistances; the search around it catches the cases where that matters.)
 */
function combatPolicy(s: GameState, legal: Action[], rng: Rng): Action {
  const c = s.combat!;
  const p = s.players[c.playerId];
  const end = legal.find((a) => a.type === 'endPhase')!;
  if (c.phase === 'damage') {
    // Let a Unit soak a blow that would cost the hero two or more Wounds.
    const units = legal.filter((a) => a.type === 'assignDamage' && a.to >= 0);
    const hero = legal.find((a) => a.type === 'assignDamage' && a.to < 0)!;
    return units.length && c.damage!.remaining > p.armor ? rng.pick(units) : hero;
  }
  const live = c.enemies.filter((e) => !e.defeated);
  if (c.phase === 'block') {
    const damage = (i: number) => enemyAttack(c.enemies[i])!.value * (enemyAbilities(c.enemies[i]).includes('brutal') ? 2 : 1);
    const blocks = legal.filter((a): a is Extract<Action, { type: 'block' }> => a.type === 'block');
    if (blocks.length) return blocks.sort((x, y) => damage(y.target) - damage(x.target))[0];
    const attackers = live.filter((e) => !e.blocked && !e.noAttack && enemyAttack(e));
    if (!attackers.length) return end;
    const sources = bestSources(legal, 'block', false);
    const reach = total(c.points.block) + sources.reduce((n, a) => n + gain(a, 'block', false), 0);
    const need = Math.min(...attackers.map((e) => enemyAttack(e)!.value * (enemyAbilities(e).includes('swift') ? 2 : 1)));
    return sources.length && reach >= need ? sources[0] : end;
  }
  const ranged = c.phase === 'ranged';
  const attacks = legal.filter((a): a is Extract<Action, { type: 'attack' }> => a.type === 'attack');
  const everything = attacks.find((a) => a.targets.length === live.length);
  if (everything) return everything;
  const armors = live.map(enemyArmor).sort((x, y) => x - y);
  // How many enemies a given number of points could bring down, cheapest first.
  const felled = (points: number) => { let k = 0; for (const armor of armors) { if (points < armor) break; points -= armor; k++; } return k; };
  const sources = bestSources(legal, 'attack', ranged);
  const pool = total(c.points.ranged) + total(c.points.siege) + (ranged ? 0 : total(c.points.melee));
  const reach = pool + sources.reduce((n, a) => n + gain(a, 'attack', ranged), 0);
  if (sources.length && felled(reach) > felled(pool)) return sources[0];
  if (attacks.length) return attacks.sort((x, y) => y.targets.length - x.targets.length)[0];
  return end;
}

/** Play from `state` until the hero's turn (or pending choice) is over. Returns the actions taken and the final score. */
function playout(start: GameState, pid: number, rng: Rng, maxSteps: number, prefix: Action[] = []): { line: Action[]; score: number } {
  let s = start;
  const line: Action[] = [];
  // Replay the opening of an earlier line, as far as it is still legal here, then carry on at random.
  const opening = [...prefix];
  // Most playouts head somewhere in particular; nearer goals are picked more often.
  let goal: Goal | null = null;
  if (start.phase === 'turns' && rng.next() < 0.8) {
    const me = start.players[pid];
    const options = goals(start);
    const odds = options.map((g) => g.pull / (1 + dist(me.q, me.r, g.q, g.r)) ** 2);
    let roll = rng.next() * odds.reduce((x, y) => x + y, 0);
    goal = options.find((_, i) => (roll -= odds[i]) <= 0) ?? null;
  }
  const phase = s.phase;
  const turn = s.turnIndex + s.round * 100;
  while (line.length < maxSteps) {
    if (s.phase !== phase || currentPlayerId(s) !== pid) break;
    if (s.phase === 'turns' && !s.endOfTurn && s.turnIndex + s.round * 100 !== turn) break;
    const legal = legalActions(s);
    if (legal.length === 0) break;
    const planned = opening.shift();
    const follow = planned && legal.find((x) => JSON.stringify(x) === JSON.stringify(planned));
    if (!follow) opening.length = 0;
    // In a fight, mostly follow the combat policy; elsewhere, and now and then in fights, try things.
    const free = () => (s.combat && rng.next() < 0.85 ? combatPolicy(s, legal, rng) : pick(legal, s, rng, goal));
    const action = follow ?? (legal.length === 1 ? legal[0] : free());
    line.push(action);
    const wasEnding = action.type === 'endTurn' || action.type === 'announceEndOfRound';
    // The action was taken from `legal` just above: no need to list the legal actions again to check it.
    s = applyAction(s, action, true).state;
    // Stop once the turn has truly passed (an extra turn from The Right Moment starts a new plan).
    if (wasEnding && !s.endOfTurn) break;
    if ((action.type === 'claim' || action.type === 'finishTurn') && !s.endOfTurn) break;
  }
  // A line that ran out of steps mid-fight is judged as if the fight were abandoned there.
  return { line, score: evaluate(s, pid) - (s.combat ? 15 : 0) };
}

export interface AiOptions {
  /** Playouts per plan. More is stronger and slower. */
  playouts?: number;
  /** Stop planning after this many milliseconds, if set. */
  maxMs?: number;
  seed?: number;
}

/** Plan the rest of the current hero's turn. Returns the best line found; its first action is the move to make. */
export function planTurn(state: GameState, options: AiOptions = {}): Action[] {
  const pid = currentPlayerId(state);
  if (pid === null) return [];
  const legal = legalActions(state);
  if (legal.length <= 1) return legal;
  const seed = options.seed ?? (state.rngState ^ 0x5f3759df);
  const rng = new Rng({ rngState: seed });
  const playouts = options.playouts ?? 80;
  const deadline = options.maxMs ? Date.now() + options.maxMs : Infinity;
  let best: { line: Action[]; score: number; world: number } | null = null;
  for (let k = 0; k < playouts && Date.now() < deadline; k++) {
    // Half the playouts start fresh in a newly reshuffled world; the rest try to improve on the best
    // line so far by keeping a random part of its opening.
    const refine: boolean = best !== null && k % 2 === 1;
    const worldSeed: number = refine ? best!.world : seed + (k >> 2) * 7919;
    const prefix = refine ? best!.line.slice(0, 1 + rng.int(best!.line.length)) : [];
    const result = playout(determinize(state, pid, worldSeed), pid, rng, 60, prefix);
    if (!best || result.score > best.score) best = { ...result, world: worldSeed };
  }
  return best && best.line.length ? best.line : [legal[0]];
}

/**
 * Keeps a plan between calls: it follows the planned line while each step is still legal, and plans
 * again whenever the game has moved on in a way the plan did not expect.
 */
export class AiHero {
  private plan: Action[] = [];
  constructor(private options: AiOptions = {}) {}

  choose(state: GameState): Action {
    const legal = legalActions(state).map((a) => JSON.stringify(a));
    const next = this.plan[0];
    if (!next || !legal.includes(JSON.stringify(next))) this.plan = planTurn(state, this.options);
    return this.plan.shift()!;
  }

  /** Call after each action is applied: anything that revealed hidden information invalidates the plan. */
  observe(irreversible: boolean): void {
    if (irreversible) this.plan = [];
  }
}
