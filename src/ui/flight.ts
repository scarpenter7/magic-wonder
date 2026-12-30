/** Cards and Skills that carry the hero over or under the land: what they ask is answered on the map. */
import { flightReach, type Action, type Effect, type GameState, type Player } from '../engine';

type Flight = Omit<Extract<Effect, { kind: 'flight' }>, 'kind'>;

const does = (acts: Action[], op: string): boolean => acts.length > 0 && acts.every((a) => 'ops' in a && a.ops.every((o) => o.op === op || o.op === 'pay') && a.ops.some((o) => o.op === op));
/** Whether all these plays do is begin a flight, once paid for. */
export const isFlight = (acts: Action[]): boolean => does(acts, 'flight');
/** Whether all these plays do is recruit a Unit for free, once paid for. */
export const isFreeRecruit = (acts: Action[]): boolean => does(acts, 'recruitFree');

/** What to click, and what it costs. */
export function flightWords(f: Flight, p: Player): string {
  if (f.assault) return 'Click a lit site to come up inside it. The fight starts at once.';
  if (f.avoid?.length) return 'Click a lit space to come up there, for no Move.';
  if (f.cost === 'perSpace') return `Click a lit space to land there. Each space of the way costs 1 Move, and you have ${p.movePoints}.`;
  return 'Click a lit space to land there: the next space for no Move, two away for 2 Move.';
}

/** Why a flight cannot begin now, where it is for want of a place to end; '' for any other reason. */
export function flightWhy(e: Effect, s: GameState, p: Player): string {
  if (e.kind !== 'flight' || s.combat || p.interacted || p.actionDone || p.rested) return '';
  const { kind: _k, ...f } = e;
  if (flightReach(s, p, f).size) return '';
  return f.assault ? 'No defended site in reach' : f.cost === 'perSpace' && p.movePoints < 1 ? 'Needs Move first: 1 for each space' : 'Nowhere to land';
}
