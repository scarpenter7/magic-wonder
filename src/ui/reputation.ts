/**
 * What a hero's Reputation does to the choice that Arcane Disguise asks for: Influence 2, or the Reputation ignored this
 * turn (Sam, 2027-01-01: "This should show what my reputation is so I can more easily make the decision that's better").
 * The Reputation and what it does to Influence now stand at the top of the panel (hints.ts), and each answer says what it
 * would come to (panel.ts). Facts only: which is better is the player's to say.
 */
import { passingThrough, reputationModifier, type Action, type GameState, type Player } from '../engine';

export const DISGUISE = 'krang-arcane-disguise';

/** Where the hero stands, can they deal with locals there (recruit, heal, buy)? As the rules engine sees it (recruitSite). */
export function dealsHere(s: GameState, p: Player): boolean {
  const h = s.hexes[`${p.q},${p.r}`];
  if (!h?.site) return false;
  if (h.site === 'village') return true;
  if (h.site === 'monastery') return !h.burned;
  if (h.site === 'keep') return h.owner === p.id;
  return (h.site === 'mageTower' || h.site === 'city') && h.owner !== undefined;
}

/** Arcane Disguise being used, and not being turned face up again. */
export const disguises = (a: Action): boolean => a.type === 'useSkill' && a.skill === DISGUISE && !a.ops.some((o) => o.op === 'unflip');

const signed = (n: number): string => `${n > 0 ? '+' : ''}${n}`;
/** No dealing with locals any more this turn: the turn's action is done, or the hero has rested. */
const over = (p: Player): boolean => p.actionDone || p.rested;

/** The hero's Reputation, and what it does to their Influence this turn as things stand. */
export function reputationNow(p: Player): string {
  const yours = `Your Reputation ${signed(p.reputation)}`;
  const m = reputationModifier(p.reputation);
  if (over(p)) return `${yours} no longer counts this turn: you can't deal with locals any more`;
  if (p.interacted) return `${yours} has already counted this turn. Ignoring it now changes nothing`;
  if (m === null) return `${yours} makes locals refuse to deal with you, unless it is ignored`;
  if (m === 0) return `${yours} neither adds nor takes any Influence. Ignoring it changes nothing`;
  return m > 0 ? `${yours} adds ${m} Influence when you first deal with locals this turn. If it is ignored, it adds nothing`
    : `${yours} takes ${-m} Influence when you first deal with locals this turn`;
}

/** What one answer of Arcane Disguise would come to, in the same words for both so that they can be compared. */
export function disguiseNote(a: Extract<Action, { type: 'useSkill' }>, s: GameState, p: Player): string {
  const ignores = a.ops.some((o) => o.op === 'ignoreReputation');
  const gain = a.ops.reduce((n, o) => n + (o.op === 'influence' ? o.n : 0), 0);
  if (over(p)) return ignores ? 'Changes nothing any more this turn' : '';
  // The Reputation and a city's Shields count once, at the first dealing.
  if (p.interacted) return ignores ? `Your Influence stays at ${p.influencePoints}` : `You would have ${p.influencePoints + gain} Influence left to spend here`;
  const here = dealsHere(s, p) && !passingThrough(s, p);
  // (From rules 8 Influence is for the place where the hero stands: walkOn in the engine.)
  if (!here && s.rules >= 8) return ignores ? 'Still counts after you walk on, wherever you deal with locals this turn' : 'No locals to deal with here, and this Influence is lost if you walk on';
  const m = ignores || p.ignoreReputation ? 0 : reputationModifier(p.reputation);
  if (m === null) return 'Locals would still refuse to deal with you';
  const h = s.hexes[`${p.q},${p.r}`];
  const shields = here && h.site === 'city' ? h.shields?.[p.id] ?? 0 : 0;
  const parts: [number, string][] = ([[p.influencePoints, ''], [gain, ''], [m, ' for Reputation'], [shields, ' for your Shields']] as [number, string][]).filter(([n]) => n);
  const sum = parts.map(([n, what], i) => `${i ? (n < 0 ? ' - ' : ' + ') : n < 0 ? '-' : ''}${Math.abs(n)}${what}`).join('');
  return `With locals${here ? ' here' : ''} you would have ${p.influencePoints + gain + m + shields} Influence so far${parts.length > 1 ? ` (${sum})` : ''}`;
}
