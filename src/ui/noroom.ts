// Why a tile place beside the land cannot be explored now (Sam, 2026-12-06): a short note written on the map where
// the tile would lie, and the rule in full for whoever points at it.
import { TILE_SIDES, exploreSlots, nextTileKind, slotInWedge, slotOnCoast, type GameState } from '../engine';

export interface NoRoom {
  slot: [number, number];
  /** 'coast': a Core tile is never laid on the coast. 'alone': the place does not touch enough tiles. */
  why: 'coast' | 'alone';
  kind: 'core' | 'countryside';
}

/** The tile places beside the land where the next tile may not be laid, each with the rule that keeps it out. */
export function noRoom(s: GameState): NoRoom[] {
  const kind = nextTileKind(s);
  // With the deck empty the sea closes round the land, and there is nothing left to explain.
  if (!kind || s.tileStack.length === 0) return [];
  const open = new Set(exploreSlots(s).map(([i, j]) => `${i},${j}`));
  const out = new Map<string, NoRoom>();
  for (const k of Object.keys(s.placedTiles)) {
    const [pi, pj] = k.split(',').map(Number);
    for (const [di, dj] of TILE_SIDES) {
      const [i, j] = [pi + di, pj + dj];
      const at = `${i},${j}`;
      if (!slotInWedge(i, j) || s.placedTiles[at] || open.has(at) || out.has(at)) continue;
      out.set(at, { slot: [i, j], why: kind === 'core' && slotOnCoast(i, j) ? 'coast' : 'alone', kind });
    }
  }
  return [...out.values()].sort((a, b) => a.slot[0] - b.slot[0] || a.slot[1] - b.slot[1]);
}

/** The note on the map, in lines short enough for a tile place. */
export function noRoomNote(n: NoRoom): string[] {
  return n.why === 'coast' ? ['Core tiles cannot', 'be laid on the coast'] : ['A tile here must', 'touch two tiles'];
}

/** The rule in full: a title and the sentences under it. */
export function noRoomHelp(n: NoRoom): { title: string; lines: string[] } {
  if (n.why === 'coast') {
    return { title: 'No Core tile on the coast', lines: ['The next tile is a Core tile, and a Core tile is never laid on the coast: the tile places along either shore of the land.', 'It must also touch at least two tiles already on the map.'] };
  }
  return {
    title: 'No tile can be laid here yet',
    lines: [
      n.kind === 'core'
        ? 'The next tile is a Core tile, which must be laid beside at least two tiles already on the map. This place touches only one.'
        : 'A Countryside tile must touch two tiles already on the map, or one tile that itself touches two. This place touches a single tile at the end of a row.',
      'It opens when another tile is laid next to it.',
      ...(n.kind === 'core' ? ['A Core tile is never laid on the coast either.'] : []),
    ],
  };
}
