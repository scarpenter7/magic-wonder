import {
  CARDS, ENEMY, Rng, UNIT, WOUND, applyAction, currentPlayerId, legalActions, slotHexes, slotInWedge,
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

/** How far the hero is from something worth doing: an unconquered site, a rampaging enemy, or the map's edge. */
function nearestGoal(state: GameState, p: Player): number {
  let best = 12;
  for (const hex of Object.values(state.hexes)) {
    let pull = 0;
    if (hex.enemy) pull = 2;
    else if (hex.site && hex.owner === undefined && SITE_PULL[hex.site]) pull = SITE_PULL[hex.site];
    if (pull) best = Math.min(best, dist(p.q, p.r, hex.q, hex.r) + (4 - pull));
  }
  if (state.tileStack.length) {
    // The nearest empty tile slot inside the wedge.
    for (const slot of Object.keys(state.placedTiles)) {
      const [i, j] = slot.split(',').map(Number);
      for (const [di, dj] of [[1, 0], [0, 1], [-1, 1], [1, -1], [-1, 0], [0, -1]]) {
        if (!slotInWedge(i + di, j + dj) || state.placedTiles[`${i + di},${j + dj}`]) continue;
        const [cq, cr] = slotHexes(i + di, j + dj)[0];
        best = Math.min(best, Math.max(0, dist(p.q, p.r, cq, cr) - 2) + 1);
      }
    }
  }
  return best;
}

/** A hero's standing: mostly Fame, plus the things that turn into Fame later, less the Wounds that slow it down. */
export function evaluate(state: GameState, pid: number): number {
  const p = state.players[pid];
  const cards = [...p.deck, ...p.hand, ...p.discard, ...p.playArea, ...p.tacticStore];
  const count = (type: string) => cards.filter((id) => CARDS[id].type === type).length;
  const crystals = p.crystals.red + p.crystals.blue + p.crystals.green + p.crystals.white;
  let score = p.fame * 10 + p.level * 12;
  score += 12 * count('spell') + 8 * count('advanced') + 12 * count('artifact') + 8 * p.skills.length;
  score += 3 * crystals + 1.5 * p.reputation;
  score += p.units.reduce((n, u) => n + UNIT[u.id].level * (u.wounds ? 3 : 7), 0);
  score -= 14 * count('wound') + 4 * p.hand.filter((id) => id === WOUND).length;
  score += 10 * p.rewards.length + 8 * p.pending.length + 6 * p.pendingCrystals;
  for (const hex of Object.values(state.hexes)) {
    if (hex.owner === pid && hex.site === 'keep') score += 8;
    if (hex.shields?.[pid]) score += 15 * hex.shields[pid];
  }
  score += 8 * Object.keys(state.placedTiles).length;
  score -= 3 * nearestGoal(state, p);
  // Cards still to come this Round are worth keeping: spending one for nothing is a loss.
  score += 1.2 * (p.deck.length + p.hand.filter((id) => id !== WOUND).length);
  return score;
}

// ---------------------------------------------------------------- playing a turn out

/** How eagerly the playout policy picks each kind of action. The search then keeps whichever line scored best. */
function weight(a: Action, state: GameState): number {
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
    case 'playCard': return a.mode === 'strong' ? 5 : a.mode === 'basic' ? 5 : 3;
    case 'move': return 6;
    case 'challenge': return a.targets.length === 1 ? 4 : 1;
    case 'enterSite': return 4;
    case 'assignDamage': return 5;
    case 'endPhase': return state.combat?.phase === 'ranged' ? 6 : 3;
    case 'endTurn': return 3;
    case 'rest': return 0.3;
    case 'burnMonastery': return 0.3;
    case 'plunder': return 0.5;
    case 'announceEndOfRound': return 1;
    default: return 2;
  }
}

function pick(actions: Action[], state: GameState, rng: Rng): Action {
  const weights = actions.map((a) => weight(a, state));
  let roll = rng.next() * weights.reduce((x, y) => x + y, 0);
  for (let i = 0; i < actions.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return actions[i];
  }
  return actions[actions.length - 1];
}

/** Play from `state` until the hero's turn (or pending choice) is over. Returns the actions taken and the final score. */
function playout(start: GameState, pid: number, rng: Rng, maxSteps: number): { line: Action[]; score: number } {
  let s = start;
  const line: Action[] = [];
  const phase = s.phase;
  const turn = s.turnIndex + s.round * 100;
  while (line.length < maxSteps) {
    if (s.phase !== phase || currentPlayerId(s) !== pid) break;
    if (s.phase === 'turns' && !s.endOfTurn && s.turnIndex + s.round * 100 !== turn) break;
    const legal = legalActions(s);
    if (legal.length === 0) break;
    const action = legal.length === 1 ? legal[0] : pick(legal, s, rng);
    line.push(action);
    const wasEnding = action.type === 'endTurn' || action.type === 'announceEndOfRound';
    s = applyAction(s, action).state;
    // Stop once the turn has truly passed (an extra turn from The Right Moment starts a new plan).
    if (wasEnding && !s.endOfTurn) break;
    if (action.type === 'claim' && !s.endOfTurn) break;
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
  let best: { line: Action[]; score: number } | null = null;
  for (let k = 0; k < playouts && Date.now() < deadline; k++) {
    // A different reshuffle of the unseen every few playouts.
    const world = determinize(state, pid, seed + (k >> 2) * 7919);
    const result = playout(world, pid, rng, 60);
    if (!best || result.score > best.score) best = result;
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
