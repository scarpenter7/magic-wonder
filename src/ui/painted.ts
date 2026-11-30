import { ART } from './artdata';
import { artSet } from './theme';

/**
 * The painted artwork (see artdata.ts and CREDITS.md). Every picture is defined once on the page as an
 * SVG symbol and then shown wherever it is needed by reference, so a large image is never repeated.
 */

/** Symbols for all the pictures, to be placed once in the page's definitions. */
export const pictureDefs = (): string =>
  Object.entries(ART).map(([k, [data, w, h]]) => `<symbol id="a-${k}" viewBox="0 0 ${w} ${h}"><image href="${data}" width="${w}" height="${h}"/></symbol>`).join('');

/** One picture at a place and size. */
export const picture = (key: string, x: number, y: number, w: number, h: number, extra = ''): string =>
  `<use href="#a-${key}" x="${x}" y="${y}" width="${w}" height="${h}" ${extra}/>`;

export const size = (key: string): [number, number] => (ART[key] ? [ART[key][1], ART[key][2]] : [0, 0]);

/** The portrait chosen for a hero, Unit, enemy or card, if it has one. */
export const portraitOf = (group: 'hero' | 'unit' | 'enemy' | 'card', id: string): string | null => {
  const k = artSet()?.pic[group]?.[id];
  return k && ART[`p-${k}`] ? `p-${k}` : null;
};
export const faceOf = (group: 'hero' | 'enemy', id: string): string | null => {
  const k = artSet()?.pic[group]?.[id];
  return k && ART[`f-${k}`] ? `f-${k}` : null;
};
/** A picture made to fill a card's whole frame (your own art), if this card or Unit has one. */
export const sceneOf = (group: 'unit' | 'card', id: string): string | null => {
  const k = artSet()?.pic[group]?.[id];
  return k && ART[`c-${k}`] ? `c-${k}` : null;
};
/** Whether a portrait fills its square, with no cut-out figure to stand on the map. */
export const isFlat = (key: string): boolean => !!artSet()?.flat.includes(key);
/** The painted object on an Artifact card, if it has one. */
export const objectOf = (id: string): string | null => (artSet() && ART[`o-${id}`] ? `o-${id}` : null);

/** A steady pseudo-random number for a map space, so its look never changes between redraws. */
const pick = (q: number, r: number, n: number, salt = 0): number => (((q * 73856093) ^ (r * 19349663) ^ (salt * 83492791)) >>> 0) % n;

/** The ground of a space: one of the painted tiles for its terrain, 72 units across. */
export function groundArt(terrain: string, q: number, r: number): string {
  const set = artSet()!;
  const tiles = set.terrain[terrain] ?? set.terrain.plains;
  return picture(tiles[pick(q, r, tiles.length)], -36, -36, 72, 72);
}

/** A picture centred on its space, or standing on it when it is taller than the space. */
function standing(key: string, extra = '', scale = 1): string {
  const [w, h] = size(key).map((v) => v * scale);
  // Buildings 96 tall rise above their space; everything else is centred.
  const y = w === 72 && h === 96 ? -60 : -h / 2;
  return picture(key, -w / 2, y, w, h, extra);
}

/** Trees, rocks, reeds and flowers growing on a space. Empty for bare ground. */
export function growthArt(terrain: string, q: number, r: number): string {
  const list = artSet()?.overlay[terrain];
  if (!list) return '';
  const key = list[pick(q, r, list.length, 7)];
  // Woods are drawn a little smaller than painted, so they spill less over the spaces around them.
  return key ? standing(key, '', terrain === 'forest' ? 0.86 : 1) : '';
}

/** The building or landmark of a site. */
export function sitePicture(site: string, color: string | undefined, burned: boolean, q: number, r: number): string {
  const pics = artSet()!.sites;
  const key = site === 'city' ? pics[`city-${color}`] ?? pics['city-red']
    : site === 'monastery' && burned ? pics['monastery-burned']
    : site === 'village' ? pics[['village', 'village2', 'village3'][pick(q, r, 3, 3)]]
    : pics[site];
  return key ? standing(key, burned && site !== 'monastery' ? 'opacity=".45"' : '', site === 'glade' ? 0.55 : 1) : '';
}

/** Whether a site's picture fills the whole space, hiding the ground. */
export const siteFillsSpace = (site: string): boolean => !!artSet() && (site === 'keep' || site === 'city');
