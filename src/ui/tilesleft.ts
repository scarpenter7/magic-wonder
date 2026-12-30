/**
 * How many map tiles of each kind are left (Sam, 2026-12-30: "add in the corner how many of each map tile type is left in
 * the game. When hovering over core tiles, make sure an info panels describes the increased constraints of placement of
 * those tiles"). Two small tiles stand under the map's own buttons, each with its number; pointing at one says when its
 * kind comes and where it may be laid.
 *
 * It tells only what every player can work out from the setup: never which tile comes next, or what is on it.
 */
import { nextTileKind, type GameState } from '../engine';

export type TileKind = 'countryside' | 'core';
export const TILE_NAMES: Record<TileKind, string> = { countryside: 'Countryside', core: 'Core' };

/** How many tiles of this kind are still in the deck. */
export const tilesLeft = (s: GameState, kind: TileKind): number =>
  s.tileStack.filter((t) => (t.kind === 'core') === (kind === 'core')).length;

/** The cities already on the map, of all there are in this game. */
const citiesFound = (s: GameState): number => Object.values(s.hexes).filter((h) => h.site === 'city').length;

export interface TileRules { intro: string; rules: string[] }

/** Where a Core tile may be laid, next to what a Countryside tile may do. With the deck empty, a stricter rule stands for both. */
export function coreRules(s: GameState): TileRules {
  const coast = 'It can never be laid on the coast, the tile places along either shore of the land. A Countryside tile can.';
  if (s.tileStack.length === 0) return { intro: 'A Core tile is harder to place:', rules: ['It must touch at least three tiles, as every tile must once the deck is empty.', coast] };
  return {
    intro: 'A Core tile is harder to place than a Countryside tile:',
    rules: ['It must touch at least two tiles already on the map. A Countryside tile may also touch only one, if that one touches two others.', coast],
  };
}

export interface TilesHelp extends TileRules { title: string; lines: string[] }

/** What pointing at one of the two numbers says. `lines` come first, then the rules of placement. */
export function tilesHelp(s: GameState, kind: TileKind): TilesHelp {
  const n = tilesLeft(s, kind);
  const next = nextTileKind(s);
  const core = kind === 'core';
  const lines: string[] = [];
  if (s.tileStack.length === 0) {
    lines.push(next
      ? 'The tile deck is empty. Exploring can now only fill a hole in the land, with a tile left out at the start: Countryside tiles first, then Core tiles without a city.'
      : 'The tile deck is empty, and there is no more land to discover.');
  } else if (n === 0) lines.push(core ? 'There is no Core tile in the deck any more.' : 'All of them are on the map. Every tile from here on is a Core tile.');
  else if (next === kind) lines.push(core ? 'The next tile is a Core tile: the Countryside tiles are all on the map.' : `The next tile is one of these.${tilesLeft(s, 'core') ? ' The Core tiles come after them.' : ''}`);
  else lines.push(core ? 'They come after the last Countryside tile.' : 'They come after the last Core tile.');
  if (core && s.cityCount) {
    const found = citiesFound(s);
    lines.push(`The cities are on Core tiles: ${found >= s.cityCount ? (s.cityCount === 1 ? 'the only one has been found.' : `all ${s.cityCount} have been found.`) : `${found} of ${s.cityCount} found so far.`}`);
  }
  const title = `${TILE_NAMES[kind]} tiles: ${n || 'none'} left`;
  if (!next) return { title, lines, intro: '', rules: [] };
  if (core) return { title, lines, ...coreRules(s) };
  return {
    title, lines, intro: 'Where a Countryside tile can go:',
    rules: s.tileStack.length === 0
      ? ['It must touch at least three tiles, as every tile must once the deck is empty.', 'It can be laid on the coast.']
      : ['It must touch at least two tiles already on the map, or one tile that itself touches two others.', 'It can be laid on the coast, the tile places along either shore of the land.'],
  };
}
