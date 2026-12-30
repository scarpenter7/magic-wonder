/**
 * What it takes to get to any space of the map, whatever Move the hero has (Sam, 2026-12-30: "I want to be able to
 * display how many move points it takes to get to any given hex when I hover or click on a hex").
 *
 * `reachable` (reach.ts) tries real moves, and so knows only the spaces that the Move in hand pays for. Here the
 * cheapest walk to every space is looked for step by step, each step asked of the rules engine (`footSteps`,
 * `provokedBy`, `flightReach`), so that terrain, night, cards, Skills, cities, other heroes and rampaging enemies count
 * as they do in play. It is worked out once for each state of the game, in a moment; `test/ways.test.ts` holds it to
 * walks played on the rules.
 *
 * For a hero who is not on the move (another's turn, or their own moving is over) it is the walk from where they stand
 * at the start of a turn, with nothing in play that lasts for one turn only, as day or night has it now.
 */
import {
  ENEMY, WOUND, currentPlayerId, distance, enterCost, exploreCost, exploreSlots, flightReach, footSteps, isAssault, legalActions, movedOut, neighbors, noStanding,
  occupied, provokedBy, slotHexes, type GameState, type Hex, type Player,
} from '../engine';
import { SITE_INFO } from './glossary';
import { reachable } from './reach';

/** One walk: its Move in all, and what arriving does. */
export interface Way {
  cost: number;
  steps: number;
  /** The last step starts a fight: with these rampaging enemies (their spaces), or by an assault on the place. */
  provokes: string[];
  assault: boolean;
  /** Nobody can stop there, only walk on. */
  pass: boolean;
  /** Where arriving provokes somebody: the Move of the cheapest way that does not. */
  calm: number | null;
}

/** Why no walk leads there. `foe`: the space of the first enemy or defended place in the way; `cost`: the Move once that way is clear. */
export type Barred =
  | { why: 'enemy'; beside: Way | null }
  | { why: 'ground' }
  | { why: 'hero'; who: number }
  | { why: 'fight'; foe: string; cost: number }
  | { why: 'cut' };

export interface Ways {
  pid: number;
  /** The Move the hero has now; 0 when not on the move. */
  have: number;
  /** Null while the hero can walk; otherwise why not now. */
  halt: 'turn' | 'fight' | 'locals' | 'action' | 'rest' | 'wounds' | null;
  to: Map<string, Way>;
  no: Map<string, Barred>;
  /** For each place the next tile can go, by "i,j": the walk to the nearest space beside it, and with exploring added. */
  tiles: Map<string, { walk: number; cost: number }>;
}

const PLENTY = 999;
const keyOf = (q: number, r: number): string => `${q},${r}`;
const fights = (w: Way): boolean => w.assault || w.provokes.length > 0;

/** Whether, and why, this hero cannot walk now. */
function haltOf(s: GameState, p: Player): Ways['halt'] {
  if (s.phase !== 'turns' || s.endOfTurn || s.turnOrder[s.turnIndex] !== p.id) return 'turn';
  if (s.combat) return 'fight';
  if (p.rested) return 'rest';
  if (p.actionDone) return 'action';
  if (movedOut(s, p)) return 'locals';
  // Holding nothing but Wounds, the hero can only rest (rules 8). The rules are asked, as a card already used changes that.
  if (p.hand.length && p.hand.every((id) => id === WOUND) && currentPlayerId(s) === p.id) {
    const rich = { ...s, players: s.players.map((o) => (o.id === p.id ? { ...o, movePoints: PLENTY } : o)) };
    const legal = legalActions(rich);
    if (legal.some((a) => a.type === 'slowRecovery') && !legal.some((a) => a.type === 'move')) return 'wounds';
  }
  return null;
}

/** The hero at the start of a turn, as far as walking goes: what a card or Skill does for one turn is over. */
const fresh = (p: Player): Player => ({ ...p, terrain: { set: {}, reduce: [], once: null }, flight: null, spaceBending: false });

interface Node { q: number; r: number; cost: number; steps: number; flight: boolean; once: boolean }

/** Cheapest first; of ways that cost the same, the one with fewer steps. */
function nextOf<T extends { cost: number; steps: number }>(open: T[]): T {
  let at = 0;
  for (let i = 1; i < open.length; i++) if (open[i].cost < open[at].cost || (open[i].cost === open[at].cost && open[i].steps < open[at].steps)) at = i;
  return open.splice(at, 1)[0];
}

function walks(s: GameState, p: Player): Map<string, Way> {
  const to = new Map<string, Way>();
  const done = new Set<string>();
  const open: Node[] = [{ q: p.q, r: p.r, cost: 0, steps: 0, flight: !!p.flight, once: !!p.terrain.once }];
  while (open.length) {
    const at = nextOf(open);
    // A flight still in hand, and one cheaper space still to come, make another walk of it.
    const id = `${at.q},${at.r},${at.flight},${at.once}`;
    if (done.has(id)) continue;
    done.add(id);
    const plain = { ...p.terrain, once: null };
    const here: Player = { ...p, q: at.q, r: at.r, movePoints: PLENTY, flight: at.flight ? p.flight : null, terrain: at.once ? p.terrain : plain };
    const foot = footSteps(s, here);
    const air = here.flight ? flightReach(s, here, here.flight) : new Map<string, number>();
    for (const k of new Set([...foot.keys(), ...air.keys()])) {
      // The engine offers a space one way only: by flight, unless walking there is cheaper.
      const fly = air.has(k) && !(foot.has(k) && foot.get(k)! < air.get(k)!);
      const step = (fly ? air : foot).get(k)!;
      const hex = s.hexes[k];
      const cost = at.cost + step;
      const assault = isAssault(hex, p);
      const provokes = fly ? [] : provokedBy(s, here, hex.q, hex.r);
      const was = to.get(k);
      const calm = provokes.length ? null : cost;
      if (!was || cost < was.cost || (cost === was.cost && provokes.length < was.provokes.length)) {
        to.set(k, { cost, steps: at.steps + 1, provokes, assault, pass: !assault && !provokes.length && noStanding(s, p, hex), calm: calm ?? was?.calm ?? null });
      } else if (calm !== null && (was.calm === null || calm < was.calm)) was.calm = calm;
      // A fight ends the walk.
      if (assault || provokes.length) continue;
      // The one cheaper space (Druidic Paths) is used up by the first step it makes cheaper; before rules 5, by the next step.
      const once = at.once && (fly || (s.rules >= 5 && enterCost(s, { ...here, terrain: plain }, hex) === step));
      open.push({ q: hex.q, r: hex.r, cost, steps: at.steps + 1, flight: at.flight && !fly, once });
    }
  }
  to.delete(keyOf(p.q, p.r));
  return to;
}

/** As if whoever stands in the way were beaten: the cheapest walk to each space, and the first of them on it. */
function forced(s: GameState, p: Player): Map<string, { cost: number; foe: string | null }> {
  const out = new Map<string, { cost: number; foe: string | null }>();
  const open = [{ q: p.q, r: p.r, cost: 0, steps: 0, foe: null as string | null }];
  while (open.length) {
    const at = nextOf(open);
    const k = keyOf(at.q, at.r);
    if (out.has(k)) continue;
    out.set(k, { cost: at.cost, foe: at.foe });
    for (const [q, r] of neighbors(at.q, at.r)) {
      const hex = s.hexes[keyOf(q, r)];
      if (!hex || out.has(keyOf(q, r))) continue;
      const step = enterCost(s, p, hex);
      if (step === null || (occupied(s, p, hex) && (s.rules < 9 || isAssault(hex, p)))) continue;
      const foe = at.foe ?? (hex.enemy || isAssault(hex, p) ? keyOf(q, r) : provokedBy(s, { ...p, q: at.q, r: at.r }, q, r)[0] ?? null);
      open.push({ q, r, cost: at.cost + step, steps: at.steps + 1, foe });
    }
  }
  return out;
}

let last: { state: GameState; pid: number; ways: Ways } | null = null;

export function waysFor(s: GameState, pid: number): Ways {
  if (last?.state === s && last.pid === pid) return last.ways;
  const halt = haltOf(s, s.players[pid]);
  const p = halt === null ? s.players[pid] : fresh(s.players[pid]);
  const to = walks(s, p);
  // What the Move in hand reaches is marked on the map, and walked to at a click: the very same walk is told here.
  if (halt === null && currentPlayerId(s) === pid) {
    for (const [k, r] of reachable(s)) to.set(k, { cost: r.cost, steps: r.path.length, provokes: r.provokes, assault: r.assault, pass: r.back > 0, calm: r.provokes.length ? to.get(k)?.calm ?? null : r.cost });
  }
  const no = new Map<string, Barred>();
  let past: ReturnType<typeof forced> | null = null;
  for (const [k, h] of Object.entries(s.hexes)) {
    if (to.has(k) || k === keyOf(p.q, p.r)) continue;
    const who = occupied(s, p, h) ? s.players.find((o) => o.id !== pid && o.q === h.q && o.r === h.r)!.id : null;
    if (h.enemy) {
      const beside = neighbors(h.q, h.r).some(([q, r]) => q === p.q && r === p.r)
        ? { cost: 0, steps: 0, provokes: [], assault: false, pass: false, calm: 0 }
        : neighbors(h.q, h.r).map(([q, r]) => to.get(keyOf(q, r))).filter((w): w is Way => !!w && !w.pass)
          .sort((a, b) => Number(fights(a)) - Number(fights(b)) || a.cost - b.cost)[0] ?? null;
      no.set(k, { why: 'enemy', beside });
    } else if (enterCost(s, p, h) === null) no.set(k, { why: 'ground' });
    else if (who !== null && (s.rules < 9 || isAssault(h, p))) no.set(k, { why: 'hero', who });
    else {
      past ??= forced(s, p);
      const way = past.get(k);
      no.set(k, way?.foe ? { why: 'fight', foe: way.foe, cost: way.cost } : { why: 'cut' });
    }
  }
  const tiles: Ways['tiles'] = new Map();
  const ends: [Hex, number][] = [[s.hexes[keyOf(p.q, p.r)], 0], ...[...to].filter(([, w]) => !fights(w)).map(([k, w]) => [s.hexes[k], w.cost] as [Hex, number])];
  const near = p.spaceBending ? 2 : 1;
  for (const [i, j] of exploreSlots(s)) {
    const cells = slotHexes(i, j);
    let walk = Infinity;
    for (const [h, cost] of ends) if (h && cost < walk && cells.some(([q, r]) => distance(h.q, h.r, q, r) <= near)) walk = cost;
    if (walk < Infinity) tiles.set(keyOf(i, j), { walk, cost: walk + exploreCost(s, p) });
  }
  const ways: Ways = { pid, have: halt === null ? Math.max(0, p.movePoints) : 0, halt, to, no, tiles };
  last = { state: s, pid, ways };
  return ways;
}

// ---------------------------------------------------------------- in words

const joined = (words: string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const foesAt = (s: GameState, spaces: string[]): string => joined([...new Set(spaces.map((k) => ENEMY[s.hexes[k]?.enemy ?? '']?.name ?? 'a rampaging enemy'))]);
const placeOf = (h: Hex | undefined): string => (h?.site ? SITE_INFO[h.site].name.toLowerCase() : 'place');

/** What is said of a space or a tile place. `head` in bold, then a line for each of `lines`. */
export interface WayWords { head: string; lines: string[]; tone: 'ok' | 'short' | 'no' }

/** What the hero has against what it takes, or when they can walk again. `lost`: a fight begins there, which takes the Move left over. */
function balance(w: Ways, cost: number, lost = false): string {
  switch (w.halt) {
    case null: return cost <= w.have ? (cost === w.have ? 'That is all the Move you have.' : lost ? `You have ${w.have}. The other ${w.have - cost} would be lost when the fight begins.` : `You have ${w.have}, so ${w.have - cost} would be left.`) : `You have ${w.have}: ${cost - w.have} more needed.`;
    case 'turn': return 'From where you stand, on your turn, if nothing changes before then.';
    case 'wounds': return 'Not this turn: with only Wounds in hand you can only rest.';
    case 'fight': return 'Not this turn: a fight ends your moving.';
    case 'locals': return 'Not this turn: dealing with the locals ended your moving.';
    case 'rest': return 'Not this turn: you rested.';
    case 'action': return 'Not this turn: your action ended your moving.';
  }
}

/** Null for the space the hero stands on. `told`: the map already says, in a warning of its own, what arriving there starts or that nobody can stop there. */
export function wayWords(s: GameState, w: Ways, k: string, told = false): WayWords | null {
  const h = s.hexes[k];
  const p = s.players[w.pid];
  if (!h || k === keyOf(p.q, p.r)) return null;
  const way = w.to.get(k);
  if (way) {
    const lines = [balance(w, way.cost, fights(way) && !p.agility)];
    if (!told && fights(way)) {
      const foes = foesAt(s, way.provokes);
      lines.push(way.assault ? `Arriving is an assault on the ${placeOf(h)}: it starts a fight and costs 1 Reputation.${foes ? ` ${foes} would join in.` : ''}` : `The last step passes ${foes}, which starts a fight.`);
    }
    if (!told && way.pass) lines.push('Nobody can stop here, only walk on.');
    if (way.provokes.length && way.calm !== null) {
      const foes = foesAt(s, way.provokes);
      lines.push(way.assault ? `Another way, for ${way.calm} Move, keeps ${foes} out of it.` : `Another way, for ${way.calm} Move, starts no fight.`);
    }
    return { head: `${way.cost} Move to get here`, lines, tone: w.halt !== null || way.cost > w.have ? 'short' : 'ok' };
  }
  const bar = w.no.get(k);
  if (!bar) return null;
  switch (bar.why) {
    case 'enemy': {
      const by = bar.beside;
      return {
        head: 'No way in: an enemy holds this space', tone: 'no',
        lines: [!by ? 'No way leads to a space beside it now.' : by.steps === 0 ? 'You are already beside it.' : `${by.cost} Move gets you beside it${fights(by) ? ', but that starts a fight' : ''}.`, ...(by && by.steps ? [balance(w, by.cost)] : [])],
      };
    }
    // (What could carry a hero there is said with the terrain.)
    case 'ground': return { head: `No way onto this ${h.terrain}`, lines: [], tone: 'no' };
    case 'hero': return { head: 'No way in right now', lines: [`${s.players[bar.who].name} is here${isAssault(h, p) ? ', at home in this keep' : ''}.`], tone: 'no' };
    case 'fight': {
      const foe = s.hexes[bar.foe];
      return {
        head: 'Not in one walk', tone: 'no',
        lines: [`Every way there runs into a fight first, and a fight ends your moving. In the way: ${foe.enemy ? ENEMY[foe.enemy].name : `the defended ${placeOf(foe)}`}.`, `With that way clear it would take ${bar.cost} Move from where you stand.`],
      };
    }
    case 'cut': return { head: 'No way there yet', lines: ['Lakes, mountains or unexplored land lie in between.'], tone: 'no' };
  }
}

/** What it takes to explore a tile place, or null where no tile can go now. */
export function tileWords(s: GameState, w: Ways, at: string): WayWords | null {
  if (!exploreSlots(s).some((slot) => slot.join(',') === at)) return null;
  const t = w.tiles.get(at);
  if (!t) return { head: 'No way there yet', lines: ['No space beside this place can be walked to now.'], tone: 'no' };
  return { head: `${t.cost} Move to explore here`, lines: [...(t.walk ? [`${t.walk} to walk beside it and ${t.cost - t.walk} to explore.`] : []), balance(w, t.cost)], tone: w.halt !== null || t.cost > w.have ? 'short' : 'ok' };
}

/** The mark on the map for a space or tile place: its number (✕ where no walk leads), and what is still wanting. */
export function wayMark(s: GameState, w: Ways, over: string): { text: string; note: string; fight: boolean } | null {
  const tile = over.startsWith('tile ');
  const at = tile ? w.tiles.get(over.slice(5)) : w.to.get(over);
  if (!at) return !tile && w.no.has(over) ? { text: '✕', note: '', fight: false } : null;
  const note = w.halt !== null ? (w.halt === 'turn' ? '' : 'NOT THIS TURN') : at.cost > w.have ? `NEED ${at.cost - w.have} MORE` : '';
  return { text: String(at.cost), note, fight: !tile && fights(at as Way) };
}
