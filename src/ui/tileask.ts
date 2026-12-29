/**
 * Land not explored yet is pointed at and clicked a whole tile at a time (Sam, 2026-12-29: "don't make individual hexes
 * highlight, make the whole tile highlight. When clicking it, it should pop up an option to explore only if next to it").
 *
 * Here: the outline of a tile place as one shape, what a hero may do about it, and where its small pop-up stands.
 */
import { legalActions, exploreCost, tilesBeside, type Action, type GameState } from '../engine';

type Point = [number, number];

/** The outline of several spaces that lie together, as one ring of corners. `cells`: the corners of each space, in order. */
export function ringOf(cells: Point[][]): Point[] {
  const same = (a: Point, b: Point): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
  const sides = cells.flatMap((c) => c.map((p, i) => [p, c[(i + 1) % c.length]] as [Point, Point]));
  // A side two of the spaces share runs once each way; what is left goes round the outside.
  const rim = sides.filter(([a, b]) => !sides.some(([c, d]) => same(a, d) && same(b, c)));
  const ring: Point[] = [];
  let side: [Point, Point] | undefined = rim[0];
  while (side && ring.length < rim.length) {
    ring.push(side[0]);
    const end: Point = side[1];
    side = rim.find(([a]) => same(a, end));
  }
  return ring;
}

/**
 * What the hero whose turn it is can do about the tile place `at` ("i,j"): explore it (`go`), or not for want of Move,
 * or not any more this turn (`acted`). Null where there is nothing to offer, above all where it is not next to the hero.
 */
export function tileOffer(s: GameState, pid: number, at: string, legal: Action[]): { go: Action | null; cost: number; have: number; acted: boolean } | null {
  const p = s.players[pid];
  if (!tilesBeside(s, p).some((slot) => slot.join(',') === at)) return null;
  const cost = exploreCost(s, p);
  const here = (a: Action): boolean => a.type === 'explore' && `${a.i},${a.j}` === at;
  const go = legal.find(here) ?? null;
  // Were there Move enough, would the rules allow it? They are asked themselves, so that none is told twice.
  const acted = p.actionDone || p.rested || p.interacted;
  if (!go && !acted && !legalActions({ ...s, players: s.players.map((o) => (o.id === pid ? { ...o, movePoints: Math.max(cost, o.movePoints) } : o)) }).some(here)) return null;
  return { go, cost, have: Math.max(0, p.movePoints), acted: !go && acted };
}

/**
 * Where the pop-up stands in the map's panel: over the tile's upper side or, with no room there, under its lower side,
 * and always wholly inside the panel. `tile`: the box of the tile on the panel; all in screen pixels.
 */
export function askSpot(tile: { left: number; top: number; right: number; bottom: number }, box: { w: number; h: number }, panel: { w: number; h: number }): Point {
  const gap = 8;
  const keep = (v: number, size: number, room: number): number => Math.max(gap, Math.min(v, room - size - gap));
  const above = tile.top - box.h - gap;
  const y = above >= gap ? above : tile.bottom + gap + box.h + gap <= panel.h ? tile.bottom + gap : above;
  return [keep((tile.left + tile.right - box.w) / 2, box.w, panel.w), keep(y, box.h, panel.h)];
}
