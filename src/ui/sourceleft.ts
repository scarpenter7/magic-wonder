import type { GameState, Player } from '../engine';

/**
 * How many of the Source's dice the hero may still use this turn (Sam, 2026-12-06): one a turn, more with cards and
 * Skills that say so, none of the usual one under a rival's Source Freeze, none at all once Who Needs Magic? was
 * used at full value. `of` is how many the turn allows in all.
 */
export function sourceLeft(s: GameState, p: Player): { left: number; of: number; used: number; frozen: boolean; locked: boolean } {
  const frozen = s.center.freeze !== null && s.center.freeze !== p.id;
  const of = (frozen ? 0 : 1) + p.extraDice;
  return { left: p.diceLocked ? 0 : Math.max(0, of - p.diceUsed), of, used: p.diceUsed, frozen, locked: p.diceLocked };
}
