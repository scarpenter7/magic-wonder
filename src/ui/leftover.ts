/**
 * Move or Influence left over as the turn ends (Sam, 2026-12-29: "When ending turn, if there are leftover movement or
 * influence, display a warning panel and ask for confirmation"). The warning says how much is left and what it could still
 * do from here, as far as the rules engine knows. It is on screen only: the turn ends by the same action as ever.
 *
 * It is asked once, at the step that loses the points: the one that finishes the actions, whatever its button is called
 * ("Finish actions", "Level up", "End turn"), or announcing the end of the Round. The later "End turn" has nothing left to
 * lose. Nor is it asked where the points are of no use any more: after a rest or the turn's action (a fight, an altar).
 */
import { UNIT, currentPlayerId, exploreCost, legalActions, type Action, type GameState, type Op, type Player } from '../engine';
import { LOCK } from './choices';
import { SITE_INFO, kw } from './glossary';
import { reachable } from './reach';
import { esc } from './text';

export interface Left { move: number; influence: number }
/** One of the locals' options where the hero stands (main.ts, `siteOptions`). */
interface Local { key: string; label: string; cost: string; acts: Action[]; why: string }

/** What this action would lose, or null where nothing is lost that could still be used. `influence`: as the counter shows it. */
export function leftover(a: Action, s: GameState, legal: Action[], influence: number): Left | null {
  const p = s.players[currentPlayerId(s) ?? -1];
  if (!p || s.phase !== 'turns' || s.combat || s.endOfTurn || p.rested || p.actionDone) return null;
  if (a.type === 'announceEndOfRound') {
    // (Before rules 8 it took nothing away. And where it is all the hero can do, there is nothing to ask.)
    if (s.rules < 8 || legal.length === 1) return null;
  } else if (a.type !== 'endTurn') return null;
  // A good Reputation alone is nothing gathered, and a bad one can leave nothing of what was.
  const left = { move: Math.max(0, p.movePoints), influence: p.influencePoints > 0 ? Math.max(0, influence) : 0 };
  return left.move || left.influence ? left : null;
}

const joined = (words: string[], last = 'and'): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`);
const amounts = (l: Left): string => joined([...(l.move ? [`Move ${l.move}`] : []), ...(l.influence ? [`Influence ${l.influence}`] : [])]);

/** What could still bring more of it: "a card or a Skill". */
function sources(op: Op['op'], legal: Action[]): string {
  const from = (type: Action['type']): boolean => legal.some((a) => a.type === type && 'ops' in a && a.ops.some((o) => o.op === op));
  return joined([...(from('playCard') ? ['a card'] : []), ...(from('useUnit') ? ['a Unit'] : []), ...(from('useSkill') ? ['a Skill'] : [])], 'or');
}

/** How much more Move the next step or tile takes, where the hero has too little for any. */
function shortOf(s: GameState, p: Player): number | null {
  for (let more = 1; more <= 6; more++) {
    const rich = { ...s, players: s.players.map((x) => (x.id === p.id ? { ...x, movePoints: x.movePoints + more } : x)) };
    if (legalActions(rich).some((a) => a.type === 'move' || a.type === 'explore')) return more;
  }
  return null;
}

/** What the Move left could still do. */
export function moveUses(s: GameState, legal: Action[]): string[] {
  const p = s.players[currentPlayerId(s)!];
  const out: string[] = [];
  const reach = [...reachable(s)];
  const stand = reach.filter(([, r]) => !r.back);
  if (stand.length) {
    const fights = stand.filter(([, r]) => r.fight).length;
    out.push(`${stand.length === 1 ? '1 space is' : `${stand.length} spaces are`} in reach, lit on the map${fights ? `; ${fights === stand.length ? (fights === 1 ? 'going there' : 'each of them') : `${fights} of them`} would start a fight` : ''}`);
    // The places among them are named: they are what a walk is for. (Nothing is to be had at the portal.)
    const places = stand.flatMap(([k, r]) => { const h = s.hexes[k]; return h?.site && h.site !== 'portal' && !h.burned ? [{ name: h.site === 'city' && h.color ? `the ${h.color} city` : `a ${SITE_INFO[h.site].name.toLowerCase()}`.replace(/^a (?=[aeiou])/, 'an ').replace(/^an? (?=\w+s$)/, ''), cost: r.cost }] : []; }).sort((a, b) => a.cost - b.cost);
    if (places.length) out.push(`Among them: ${joined(places.slice(0, 4).map((x) => `${x.name} (${x.cost} Move)`))}`);
  } else if (reach.length) out.push('You can walk on, but not stop where it takes you');
  if (legal.some((a) => a.type === 'explore')) out.push(`Exploring a new tile costs ${exploreCost(s, p)} Move`);
  if (!out.length) {
    const more = shortOf(s, p);
    const from = sources('move', legal);
    out.push(more === null ? 'There is nowhere to go from here' : `Not enough for the next space: ${more} more Move would do${from ? `, and ${from} can still add some` : ''}`);
  }
  return out;
}

/** What the Influence left could still do, given the locals' options here (null where nobody deals). */
export function influenceUses(s: GameState, legal: Action[], here: { place: string; options: Local[] } | null): string[] {
  const p = s.players[currentPlayerId(s)!];
  const out: string[] = [];
  const discount = p.recruitDiscount?.amount ?? 0;
  // (Plundering and burning take no Influence.)
  const deals = here?.options.filter((o) => o.key !== 'plunder' && o.key !== 'burn') ?? [];
  for (const o of deals) {
    if (o.key === 'recruit' && o.acts.length) {
      const seen = new Map<string, { cost: number; full: boolean }>();
      for (const a of o.acts) if (a.type === 'recruit') {
        const id = s.offers.units[a.index];
        const cost = Math.max(0, UNIT[id].cost - discount - (a.bonds ? 5 : 0));
        const was = seen.get(id);
        if (!was || cost < was.cost) seen.set(id, { cost, full: a.disband !== undefined });
      }
      const units = [...seen].sort((a, b) => a[1].cost - b[1].cost);
      out.push(`Recruit ${joined(units.map(([id, x]) => `${UNIT[id].name} (${x.cost})`), 'or')}${units.every(([, x]) => x.full) ? ', in place of a Unit of yours' : ''}`);
    } else if (o.acts.length) out.push(`${o.label}: ${o.cost}`);
  }
  if (legal.some((a) => a.type === 'buy' && a.learn)) out.push(`Learning: an Advanced Action for ${p.learning!.cost} Influence`);
  if (!out.length) {
    // Why not, where there is someone to deal with; the same reason is given once.
    const whys = new Set(deals.map((o) => o.why));
    if (!deals.length) out.push('There is nobody here to deal with');
    else if (whys.size === 1) out.push([...whys][0]);
    else out.push(...deals.map((o) => `${o.label}: ${o.why.charAt(0).toLowerCase()}${o.why.slice(1)}`));
    const from = sources('influence', legal);
    if (from && deals.some((o) => o.why.startsWith('Needs '))) out.push(`${from.charAt(0).toUpperCase()}${from.slice(1)} can still add Influence`);
  }
  return out;
}

/** The warning. `act`: the number of the action it is about; `words`: what its button says. */
export function leftoverHtml(l: Left, o: { act: number; words: string; ends: boolean; fixed: boolean; brings: string[]; move: string[]; influence: string[]; icon: (what: 'move' | 'influence') => string }): string {
  const part = (what: 'move' | 'influence', n: number, uses: string[]): string => (n ? `<section class="pstep now" data-left="${what}"><h3>${o.icon(what)}<span class="ask">${what === 'move' ? 'Move' : 'Influence'} ${n}</span></h3><ul class="leftuses">${uses.map((x) => `<li>${kw(x)}</li>`).join('')}</ul></section>` : '');
  return `<div class="choices cardpanel leftover at-side" data-leftover role="alertdialog" aria-label="You still have ${esc(amounts(l))}">
    <div class="phead2"><div><b>You still have ${esc(amounts(l))}</b><small>${o.ends ? 'What you do not use is lost when you finish your actions.' : 'Announcing takes your whole turn, and what you have now is lost.'}</small></div></div>
    <div class="psteps">${part('move', l.move, o.move)}${part('influence', l.influence, o.influence)}</div>
    <div class="pfoot"><span class="psum"><small>${o.fixed ? `${LOCK} Cannot be undone${o.brings.length ? `. ${o.brings.map(esc).join('. ')}` : ''}` : 'Undo can still take this back until you end your turn'}</small></span><button class="primary go" data-keepplaying title="Back to your turn: nothing has been done (Esc)">Keep playing</button><button class="go" data-act="${o.act}" data-leaveanyway>${esc(o.words)} anyway${o.fixed ? LOCK : ''}</button></div></div>`;
}
