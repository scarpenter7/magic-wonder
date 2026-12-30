import { applyAction, currentPlayerId, legalActions, type Action, type GameState } from '../engine';

/**
 * Maximal Effect, for the computer heroes. They weigh it whole, everything the card thrown away will do named at once
 * (`past.repeats` in the engine), and play it as everyone does since 2026-12-30: one time, then the next.
 */

type Play = Extract<Action, { type: 'playCard' | 'again' }>;

/**
 * An action as the rules have it played now: itself where it is on offer, or a Maximal Effect named whole as one step
 * after another. They stop where a step brings something to light: what comes next is thought over once it is seen.
 * Null if the rules offer no such thing.
 */
export function asPlayed(state: GameState, action: Action): Action[] | null {
  const legal = legalActions(state);
  const whole = JSON.stringify(action);
  if (legal.some((a) => JSON.stringify(a) === whole)) return [action];
  if (action.type !== 'playCard') return null;
  const pid = currentPlayerId(state)!;
  const take = (s: GameState, options: Play[], ops: string[]): Action[] | null => {
    for (const a of options) {
      const mine = a.ops.filter((o) => o.op !== 'again').map((o) => JSON.stringify(o));
      if (mine.some((o, i) => o !== ops[i])) continue;
      const done = applyAction(s, a, true);
      if (done.irreversible) return [a];
      const left = ops.slice(mine.length);
      if (!done.state.players[pid].again) { if (left.length) continue; return [a]; }
      const more = take(done.state, repeats(done.state), left);
      if (more) return [a, ...more];
    }
    return null;
  };
  return take(state, legal.filter((a): a is Play => a.type === 'playCard' && a.handIndex === action.handIndex && a.mode === action.mode && a.ops.some((o) => o.op === 'again')), action.ops.map((o) => JSON.stringify(o)));
}

const repeats = (s: GameState): Play[] => legalActions(s).filter((a): a is Play => a.type === 'again');

/** How many ways of going through the times still to come are looked at. */
const WAYS = 60;

/** The times still to come of a Maximal Effect under way: the way through them that `worth` likes best. */
export function finishRepeats(state: GameState, worth: (state: GameState) => number): Action[] {
  const pid = currentPlayerId(state)!;
  let best: { line: Action[]; value: number } | null = null;
  const seen = new Set<string>();
  const walk = (s: GameState, line: Action[]): void => {
    const next = s.players[pid].again ? repeats(s) : [];
    if (!next.length) {
      const value = worth(s);
      if (!best || value > best.value) best = { line, value };
      return;
    }
    for (const a of next) {
      if (seen.size >= WAYS && best) return;
      const then = applyAction(s, a, true).state;
      // (The same things in another order come to the same.)
      const sig = JSON.stringify(then);
      if (seen.has(sig)) continue;
      seen.add(sig);
      walk(then, [...line, a]);
    }
  };
  walk(state, []);
  return (best as { line: Action[] } | null)?.line ?? [];
}
