import type { GameState, Hex } from '../engine';

/**
 * Which enemy tokens stand on the map in a state of the game. The map is drawn from this, and the motion asks it who
 * has really fallen: a token can also leave the screen because the map itself is not on it, as while the screen is
 * passed to the next player.
 */

/** How many of each enemy on a space have been defeated in the combat going on, and so no longer stand there. */
function fallenAt(s: GameState, k: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of s.combat?.enemies ?? []) {
    if (!e.defeated) continue;
    if (e.hexKey === k || (e.fromGarrison && s.combat!.site?.hexKey === k)) out.set(e.enemyId, (out.get(e.enemyId) ?? 0) + 1);
  }
  return out;
}

export interface Standing { enemyId: string; revealed: boolean; /** The token's name on the map: it keeps it when a neighbour falls. */ key: string; guard: boolean }

/** The enemy tokens standing on a space, in the order they are drawn. */
export function standingAt(s: GameState, h: Hex): Standing[] {
  const k = `${h.q},${h.r}`;
  // An enemy defeated in the fight going on falls then and there: its token leaves the map with the blow (G43),
  // though the Fame for it is only counted when the combat ends.
  const fallen = fallenAt(s, k);
  return [...(h.enemy ? [{ enemyId: h.enemy, revealed: true, guard: false }] : []), ...(h.garrison ?? []).map((g) => ({ enemyId: g.enemyId, revealed: g.revealed, guard: true }))]
    // The last copies go, so the ones still standing keep their keys.
    .filter((g, i, all) => all.slice(i).filter((o) => o.enemyId === g.enemyId).length > (fallen.get(g.enemyId) ?? 0))
    // Keyed by which copy of the enemy it is, so a token keeps its identity when a neighbour falls.
    .map((g, i, all) => ({ ...g, key: `tok-${k}-${g.enemyId}-${all.slice(0, i).filter((o) => o.enemyId === g.enemyId).length}` }));
}

/** The names of all the enemy tokens standing on the map. */
export const standing = (s: GameState): Set<string> => new Set(Object.values(s.hexes).flatMap((h) => standingAt(s, h).map((t) => t.key)));
