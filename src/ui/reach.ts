// How far the hero whose turn it is can walk with the Move they have: every space within reach, what it costs
// to get there, and the steps that do it. Worked out by trying the moves on the rules themselves, so whatever
// the rules say about terrain, night, skills and enemies holds here too.

import { applyAction, currentPlayerId, legalActions, type Action, type GameState } from '../engine';

export interface Reach {
  /** Move spent to get there, in all. */
  cost: number;
  /** The moves that get there, one space at a time. */
  path: Action[];
  /** The last step starts a fight (an assault, or a provoked enemy). */
  fight: boolean;
  /** Some step on the way cannot be undone: it turns something face up, or starts a fight. */
  fixed: boolean;
}

let last: { state: GameState; reach: Map<string, Reach> } | null = null;

export function reachable(s: GameState): Map<string, Reach> {
  if (last?.state === s) return last.reach;
  const reach = new Map<string, Reach>();
  const pid = currentPlayerId(s);
  if (pid !== null && s.phase === 'turns' && !s.combat) {
    const start = s.players[pid].movePoints;
    const open: { state: GameState; cost: number; path: Action[]; fixed: boolean }[] = [{ state: s, cost: 0, path: [], fixed: false }];
    let tried = 0;
    while (open.length && tried < 400) {
      // Cheapest first, so the first way found to a space is the cheapest one.
      open.sort((a, b) => a.cost - b.cost || a.path.length - b.path.length);
      const at = open.shift()!;
      for (const a of legalActions(at.state)) {
        if (a.type !== 'move') continue;
        const k = `${a.q},${a.r}`;
        if (reach.has(k)) continue;
        tried++;
        let next: GameState;
        let fixed = at.fixed;
        try { const done = applyAction(at.state, a); next = done.state; fixed ||= done.irreversible; } catch { continue; }
        const cost = start - next.players[pid].movePoints;
        const fight = !!next.combat;
        reach.set(k, { cost, path: [...at.path, a], fight, fixed });
        // A walk goes on from there only if nothing has happened that stops it.
        if (!fight && currentPlayerId(next) === pid && next.phase === 'turns') open.push({ state: next, cost, path: [...at.path, a], fixed });
      }
    }
    const here = s.players[pid];
    reach.delete(`${here.q},${here.r}`);
  }
  last = { state: s, reach };
  return reach;
}
