import type { Action, Payment } from '../engine';

/**
 * Mana tokens before crystals (G129). A mana token is lost at the end of the turn and a crystal is kept, so where a
 * cost can be paid with a token of the colour, the token pays:
 *
 * - Among the ways to do one thing that differ only in what pays, a way that spends a crystal where another spends a
 *   token of that colour (or a gold token as that colour) is the worse one. If setting those aside leaves a single
 *   way, it is the only one offered, and the screen pays with the token at once, without asking.
 * - Where a choice is left anyway (a Source die could pay, or two colours could), every way is offered, tokens first,
 *   then dice, then crystals, so that a crystal is spent only when the player picks it on purpose.
 *
 * Where a rival's Mana Exploit or Mana Curse makes some mana cost a Wound (Sam, 2026-12-30), a way that costs none is
 * never set aside for one that does, and the ways that cost fewest are offered first.
 *
 * This is what the screen offers; the rules (and the AI, which is Game Rules') are untouched.
 */
const FROM = ['token', 'goldToken', 'blackToken', 'die', 'stolen', 'blackDie', 'crystal'];
const isPayment = (x: unknown): x is Payment => !!x && typeof x === 'object' && typeof (x as { from?: unknown }).from === 'string' && FROM.includes((x as { from: string }).from);

/** Every payment inside an action, in order, and the action with each of them blanked: what it does, whatever pays. */
function split(a: Action): { pays: Payment[]; rest: string } {
  const pays: Payment[] = [];
  const rest = JSON.stringify(a, (_k, v) => { if (isPayment(v)) { pays.push(v); return '$'; } return v; });
  return { pays, rest };
}

const colourOf = (p: Payment): string | null => ('color' in p ? p.color : 'as' in p ? p.as : null);
/** Whether paying with `b` in place of `a` saves a crystal: the same colour from a token. */
const saves = (a: Payment, b: Payment): boolean => a.from === 'crystal' && (b.from === 'token' || b.from === 'goldToken') && colourOf(b) === a.color;
const same = (a: Payment, b: Payment): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Where a way of paying stands in the order they are offered in: tokens, then dice, then crystals (its worst part counts). */
export const payRank = (pays: Payment[]): number => Math.max(-1, ...pays.map((p) => FROM.indexOf(p.from)));

/** The actions the screen offers, from the legal ones: tokens pay before crystals. The order is otherwise kept. */
export function preferTokens(legal: Action[], wounds?: (pays: Payment[]) => number): Action[] {
  const parts = legal.map(split);
  const cost = wounds ? parts.map((p) => (p.pays.length ? wounds(p.pays) : 0)) : parts.map(() => 0);
  const groups = new Map<string, number[]>();
  parts.forEach((p, i) => { if (!p.pays.length) return; const g = groups.get(p.rest); if (g) g.push(i); else groups.set(p.rest, [i]); });
  const drop = new Set<number>();
  const order = new Map<number, number[]>();
  for (const members of groups.values()) {
    if (members.length < 2) continue;
    const worse = (i: number): boolean => members.some((j) => j !== i && cost[j] <= cost[i] && parts[j].pays.length === parts[i].pays.length
      && parts[i].pays.every((p, k) => same(p, parts[j].pays[k]) || saves(p, parts[j].pays[k]))
      && parts[i].pays.some((p, k) => saves(p, parts[j].pays[k])));
    const best = members.filter((i) => !worse(i));
    if (best.length === 1) { for (const i of members) if (i !== best[0]) drop.add(i); continue; }
    // A choice is left: all of them, tokens first. They take the places the group had in the list.
    order.set(members[0], [...members].sort((x, y) => cost[x] - cost[y] || payRank(parts[x].pays) - payRank(parts[y].pays) || x - y));
  }
  const placed = new Map<number, number>();
  for (const sorted of order.values()) { const slots = [...sorted].sort((x, y) => x - y); slots.forEach((slot, n) => placed.set(slot, sorted[n])); }
  return legal.map((_, i) => placed.get(i) ?? i).filter((i) => !drop.has(i)).map((i) => legal[i]);
}
