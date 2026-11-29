import type { BasicColor, Site, Terrain, TileDef, TileHex } from './types';

/**
 * Base-game map tiles, transcribed from images of the tiles. Countryside 7, 9, 10 and core 1, 2, 3, 7
 * were confirmed against full-size images; the rest come from thumbnails.
 *
 * Each tile is written in reading order as it appears face up:
 *
 *      NW  NE
 *    W   C   E
 *      SW  SE
 *
 * Hex notation: terrain[:site[:colour]][!orc|!draconum][?]
 * A trailing "?" marks a site that still needs checking against the physical tile.
 */
const TERRAIN: Record<string, Terrain> = {
  P: 'plains', H: 'hills', F: 'forest', W: 'wasteland', D: 'desert', S: 'swamp', L: 'lake', M: 'mountain',
};

function hex(spec: string): TileHex {
  const unsure = spec.endsWith('?');
  const [body, rampaging] = spec.replace('?', '').split('!');
  const [t, site, color] = body.split(':');
  return {
    terrain: TERRAIN[t],
    ...(site ? { site: site as Site } : {}),
    ...(color ? { color: color as BasicColor } : {}),
    ...(rampaging ? { rampaging: rampaging as 'orc' | 'draconum' } : {}),
    ...(unsure ? { unsure } : {}),
  };
}

function tile(id: string, kind: TileDef['kind'], spec: string): TileDef {
  const [nw, ne, w, c, e, sw, se] = spec.trim().split(/\s+/).map(hex);
  const hexes = [c, e, ne, nw, w, sw, se]; // centre, then DIRS order
  return { id, kind, ...(c.site === 'city' ? { city: true } : {}), hexes };
}

/** Sea spaces are modelled as lake: impassable. */
export const START_TILE_A = tile('start-A', 'start', 'P F  L P:portal P  L L');

export const COUNTRYSIDE_TILES: TileDef[] = [
  tile('countryside-1', 'countryside', 'F!orc L  F F:glade P:village  P P'),
  tile('countryside-2', 'countryside', 'H!orc F:glade  P H P:village  H:mine:green P'),
  tile('countryside-3', 'countryside', 'P H:keep  P F H  P:village H:mine:white'),
  tile('countryside-4', 'countryside', 'D D  H!orc D:mageTower M  P P:village'),
  tile('countryside-5', 'countryside', 'F P:monastery  F:glade L P!orc  F H:mine:blue'),
  tile('countryside-6', 'countryside', 'M F  H:den H:mine:red P  H F!orc'),
  tile('countryside-7', 'countryside', 'L F!orc  P:monastery S F:glade  P P:dungeon'),
  tile('countryside-8', 'countryside', 'F:glade F:ruins  F S!orc P  S S:village'),
  tile('countryside-9', 'countryside', 'W:dungeon M  P M W:keep  W:mageTower P'),
  tile('countryside-10', 'countryside', 'H:den F  H M P  H:keep H:ruins'),
  tile('countryside-11', 'countryside', 'H L  P:ruins P:mageTower L  L H!orc'),
];

export const CORE_TILES: TileDef[] = [
  tile('core-1', 'core', 'M D:tomb  H:spawningGrounds D:monastery D  H D'),
  tile('core-2', 'core', 'L S:ruins  F L H:mine:green  S:mageTower S!draconum'),
  tile('core-3', 'core', 'M W:ruins  W:tomb W H:mageTower  H:mine:white W'),
  tile('core-4', 'core', 'H:mine:blue H  W M!draconum W:keep  W:ruins W'),
  tile('core-5', 'core', 'F:glade S:village  L P:city:green S!orc  F!orc S'),
  tile('core-6', 'core', 'F P:monastery  M!draconum P:city:blue L  H L'),
  tile('core-7', 'core', 'W:spawningGrounds P  W:keep P:city:white F  L L!draconum'),
  tile('core-8', 'core', 'D:ruins H:mine:red  W!draconum P:city:red D  W D!draconum'),
];
