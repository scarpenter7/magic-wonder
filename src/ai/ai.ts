import { asPast, currentPlayerId, legalActions, type Action, type GameState } from '../engine';
import * as choices from './choices';
import { Fight } from './combat';
import { determinize } from './hidden';
import { Planner, idleCost, turnStart, type Candidate, type Effort, type TurnStart } from './plan';
import { planByPlayouts } from './playouts';
import { asPlayed, finishRepeats } from './repeats';
import { context, judge } from './value';

export { determinize };

/**
 * The computer-controlled heroes, at three levels. Easy and Medium are the first AI (`playouts.ts`): turns tried
 * out at random, the best kept. Hard plans a turn the way a player does: it looks at what there is to do within
 * reach (an enemy to fight, a site to take, locals to deal with, land to explore, a better place to stand), works
 * out the cheapest cards that would do each, plays the promising ones out in the rules engine (fights exactly, to
 * their end) and takes the line that leaves it best off.
 *
 * None of them peeks: every plan is made on a copy of the game in which everything the hero cannot see (deck
 * orders, face-down tokens, the tile stack) has been reshuffled, and Hard judges a fight against a face-down token
 * over every token it could be. None has a handicap either way: the same rules, cards and dice as any player.
 */

/** A hero's standing as the Hard rival judges it, in points of final score: what is banked, what the hand may bring, how well they are placed. */
export function evaluate(state: GameState, pid: number): number {
  return judge(state, context(state, pid));
}

/** How strong a rival: Easy and Medium try turns out at random (fewer tries, more tries); Hard plans. */
export type AiLevel = 'easy' | 'medium' | 'hard';

/** The number the game keeps for each level (in saved games and online games: once it was a count of tries). */
export const LEVEL_PLAYOUTS: Record<AiLevel, number> = { easy: 120, medium: 320, hard: 1000 };

export interface AiOptions {
  /** The level, as its number: 1000 and up is Hard; below that, the tries an Easy or Medium rival makes per plan. */
  playouts?: number;
  /** The level by name; it wins over `playouts`. */
  level?: AiLevel;
  /** Stop planning after this many milliseconds, if set, and take the best line found by then. */
  maxMs?: number;
  seed?: number;
}

export const levelOf = (options: AiOptions): AiLevel =>
  options.level ?? ((options.playouts ?? LEVEL_PLAYOUTS.easy) >= LEVEL_PLAYOUTS.hard ? 'hard' : (options.playouts ?? 0) > 200 ? 'medium' : 'easy');

function effortOf(options: AiOptions): Effort {
  const deadline = options.maxMs ? Date.now() + options.maxMs : Infinity;
  return { nodes: 3200, fightNodes: 400, tricks: 2, fundings: 3, fights: 16, stays: 6, deadline };
}

/** What the hero looked at for its last plan, best first: for tests, and for watching it think. */
export let lastThoughts: Candidate[] = [];

/** Plan the rest of the current hero's turn. Returns the best line found; its first action is the move to make. */
export function planTurn(state: GameState, options: AiOptions = {}, memory: Memory = {}): Action[] {
  const pid = currentPlayerId(state);
  if (pid === null) return [];
  const legal = legalActions(state);
  if (legal.length <= 1) return legal;
  // Between two Rounds: a Banner on a Unit is worth more there than back in the deck.
  if (state.bannerQueue?.length) return legal.filter((a) => a.type === 'keepBanners');
  const level = levelOf(options);
  if (level !== 'hard') {
    // Easy and Medium: the tries of their level, unless the caller names a number of its own (tests do).
    const playouts = options.level ? LEVEL_PLAYOUTS[level] : options.playouts;
    return planByPlayouts(state, { ...(playouts ? { playouts } : {}), ...(options.maxMs ? { maxMs: options.maxMs } : {}), ...(options.seed !== undefined ? { seed: options.seed } : {}) });
  }
  const line = think(state, pid, legal, options, memory);
  // Whatever was planned, the next step has to be something the rules allow.
  const allowed = new Set(legal.map((a) => JSON.stringify(a)));
  return line.length && allowed.has(JSON.stringify(line[0])) ? line : [choices.fallback(legal)];
}

/** What a hero carries from one plan to the next within a turn. */
export interface Memory {
  /** How things stood when the turn began: what the turn has done since is measured against it. */
  began?: TurnStart;
}

function think(state: GameState, pid: number, legal: Action[], options: AiOptions, memory: Memory): Action[] {
  const seed = options.seed ?? (state.rngState ^ 0x5f3759df);
  const world = determinize(state, pid, seed);
  const p = world.players[pid];
  lastThoughts = [];
  if (world.mindRead) return [choices.mindRead(world, p, legal)];
  if (world.endOfTurn) return [choices.claim(world, p, legal, context(world, pid))];
  if (world.pendingTactic) return [choices.tacticChoice(world, p, legal)];
  if (world.phase === 'tactics') return [choices.tactic(world, p, legal)];
  if (legal.every((a) => a.type === 'chooseCrystal')) return [choices.crystal(p, legal)];
  const first = choices.opening(world, p, legal);
  if (first) return [first];

  const effort = effortOf(options);
  const ctx = context(world, pid);
  // In the middle of a Maximal Effect, something having come to light (or the seat having been a player's).
  if (p.again) {
    const line = finishRepeats(world, (s) => (s.combat ? new Fight(ctx, (x) => judge(x, ctx), { nodes: 60, tricks: 1, deadline: effort.deadline }).solve(s).value : judge(s, ctx)));
    return line.length ? line : [choices.fallback(legal)];
  }
  // A turn is planned several times over (after each thing that comes to light): what it began with is kept.
  if ((p.actionsTaken === 0 && !world.combat) || !memory.began) memory.began = turnStart(world, pid);
  const began = memory.began;
  if (world.combat) {
    const fight = new Fight(ctx, (s) => judge(s, ctx) - idleCost(s, ctx, began), { nodes: Math.floor(effort.nodes / 2.5), tricks: effort.tricks, deadline: effort.deadline });
    return fight.solve(world).line;
  }
  const planner = new Planner(world, ctx, effort, began);
  const best = planner.run();
  lastThoughts = planner.seen;
  return best?.line ?? [];
}

/**
 * Keeps a plan between calls: it follows the planned line while each step is still legal, and plans
 * again whenever the game has moved on in a way the plan did not expect.
 */
export class AiHero {
  private plan: Action[] = [];
  private memory: Memory = {};
  constructor(private options: AiOptions = {}) {}

  choose(state: GameState): Action {
    // It weighs Maximal Effect whole, everything the card thrown away will do named at once, and plays it one time
    // after another, as the rules have it.
    const steps = asPlayed(state, asPast('repeats', () => this.next(state)));
    if (steps) { this.plan.unshift(...steps.slice(1)); return steps[0]; }
    this.plan = [];
    return this.next(state);
  }

  private next(state: GameState): Action {
    const legal = legalActions(state).map((a) => JSON.stringify(a));
    const next = this.plan[0];
    if (!next || !legal.includes(JSON.stringify(next))) this.plan = planTurn(state, this.options, this.memory);
    return this.plan.shift()!;
  }

  /** Call after each action is applied: anything that revealed hidden information invalidates the plan. */
  observe(irreversible: boolean): void {
    if (irreversible) this.plan = [];
  }
}
