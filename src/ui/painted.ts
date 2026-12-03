import { ART } from './artdata';
import { artSet } from './theme';

/**
 * The painted artwork (see artdata.ts and CREDITS.md). Every picture is defined once on the page as an
 * SVG symbol and then shown wherever it is needed by reference, so a large image is never repeated.
 */

/** Symbols for all the pictures, to be placed once in the page's definitions. */
export const pictureDefs = (): string =>
  Object.entries(ART).map(([k, [data, w, h]]) =>
    // A soft edge is a mask stretched over whatever it is applied to; a ground picture is also a pattern that repeats across the map.
    k.startsWith('b-') ? ''   // a backdrop for the page: shown by the stylesheet, never drawn as a picture
      : k.startsWith('m-') ? `<mask id="${k}" maskContentUnits="objectBoundingBox"><image href="${data}" width="1" height="1" preserveAspectRatio="none"/></mask>`
      : `<symbol id="a-${k}" viewBox="0 0 ${w} ${h}"><image href="${data}" width="${w}" height="${h}"/></symbol>`
        + (k.startsWith('g-') ? `<pattern id="gp-${k}" patternUnits="userSpaceOnUse" width="${w}" height="${h}"><use href="#a-${k}" width="${w}" height="${h}"/></pattern>` : '')).join('');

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
/** An enemy's whole picture, for its help panel (not only the face its token shows), if the set has one. */
export const wholeOf = (id: string, group: 'enemy' | 'hero' = 'enemy'): string | null => {
  const k = artSet()?.pic[group]?.[id];
  return k && ART[`e-${k}`] ? `e-${k}` : null;
};
/**
 * A picture shown as a wide band across the head of a help panel: the whole width, cropped to `ratio` (width to
 * height) about the point `focus` of its height (0 the top, 1 the bottom).
 */
/** An enemy's whole picture, uncropped, filling the width it is given (G21). */
export const wholeSvg = (key: string, cls = ''): string => { const [w, h] = size(key); return bandSvg(key, w / h, 0.5, `whole ${cls}`.trim()); };
export const bandSvg = (key: string, ratio: number, focus = 0.4, cls = ''): string => {
  const [pw, ph] = size(key);
  const h = Math.min(ph, pw / ratio);
  const y = Math.max(0, Math.min(ph - h, ph * focus - h / 2));
  return `<svg class="art scene band ${cls}" viewBox="0 ${y.toFixed(1)} ${pw} ${h.toFixed(1)}" preserveAspectRatio="xMidYMid slice"><use href="#a-${key}" width="${pw}" height="${ph}"/></svg>`;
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

/**
 * Seamless ground. A set may paint a terrain as one picture that repeats without a seam. Such ground is not cut
 * to the space: it is laid in map coordinates, so it runs on from one space to the next, and each space's patch
 * reaches a little past its outline with a soft edge. Laid lowest terrain first, every terrain melts onto the
 * ones beneath it, and where two pictures of the same terrain meet they blend the same way.
 */
const LAYERS = ['lake', 'swamp', 'plains', 'desert', 'wasteland', 'hills', 'forest', 'mountain'];
const SOFT = Object.keys(ART).filter((k) => k.startsWith('m-soft-')).length;
/** How far a patch of seamless ground reaches from the centre of its space (36 to a corner). */
const REACH = 48;
const groundOf = (terrain: string, q: number, r: number): [string, number] | null => {
  const list = artSet()?.ground?.[terrain];
  if (!list?.length) return null;
  const n = pick(q, r, list.length, 5);
  return [list[n], n];
};
/** Whether the set in use paints this terrain as seamless ground. */
export const seamless = (terrain: string): boolean => !!artSet()?.ground?.[terrain]?.length;
/** The order in which seamless ground is laid: lowest terrain first, and within a terrain one picture at a time. */
export const groundRank = (terrain: string, q: number, r: number): number => {
  const g = groundOf(terrain, q, r);
  return g ? 1 + LAYERS.indexOf(terrain) * 8 + g[1] : 0;
};
/**
 * The soft-edged patch of seamless ground for the space centred at (x, y) on the map. A `shade` (night) is laid on
 * the patch itself, under the same soft edge, so the part that reaches past the space is darkened with the rest.
 */
export const softGround = (terrain: string, q: number, r: number, x: number, y: number, shade = ''): string => patch(groundOf(terrain, q, r)![0], q, r, x, y, shade);
const patch = (key: string, q: number, r: number, x: number, y: number, shade: string): string => {
  const box = `x="${(x - REACH).toFixed(1)}" y="${(y - REACH).toFixed(1)}" width="${REACH * 2}" height="${REACH * 2}"`;
  return `<g mask="url(#m-soft-${pick(q, r, SOFT, 9)})"><rect ${box} fill="url(#gp-${key})"/>${shade ? `<rect ${box} ${shade}/>` : ''}</g>`;
};

/**
 * One of the set's smaller pictures, by name, if it has it: a mana gem (mana-red), a hero's Shield (shield-Tovak), the back
 * of an enemy token (token-orc), a ruins token (ruin-back), the sun and moon (time-day), a tactic (tactic-early-bird), a card
 * back (back-deed), what a site looks like close up (scene-village), the fog over land not yet explored (tile-countryside).
 */
export const extraOf = (name: string): string | null => {
  const k = artSet()?.extra?.[name];
  return k && ART[k] ? k : null;
};
/** A picture fitted inside a box and centred on (x, y), keeping its shape. For the map and for tokens. */
export const fitted = (key: string, x: number, y: number, box: number, extra = ''): string => {
  const [w, h] = size(key);
  const k = box / Math.max(w, h);
  return picture(key, x - (w * k) / 2, y - (h * k) / 2, w * k, h * k, extra);
};
/** A picture standing on its own in the page, outside the map: w by h on screen, keeping its shape. */
export const pictureSvg = (key: string, w: number, h: number = w, cls = ''): string => {
  const [pw, ph] = size(key);
  return `<svg class="art ${cls}" width="${w}" height="${h}" viewBox="0 0 ${pw} ${ph}"><use href="#a-${key}" width="${pw}" height="${ph}"/></svg>`;
};
/** A Skill's painting, where the set has one: skill-tovak-motivation for Tovak's Motivation. */
export const skillPicture = (id: string): string | null => extraOf(`skill-${id}`);
/** The name a tactic's picture goes by: "The Right Moment" is tactic-the-right-moment. */
export const tacticPicture = (name: string): string | null => extraOf(`tactic-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`);
/** A soft-edged patch of fog (or of sea) over the space centred at (x, y): land the map has not reached yet. */
export const fogPatch = (name: string, q: number, r: number, x: number, y: number, shade = ''): string => {
  const key = extraOf(name);
  return key ? patch(key, q, r, x, y, shade) : '';
};

/** The outline of a painted map space: a regular flat-topped hexagon, 72 units across and 62.4 tall (G24). */
const SPACE = '36,0 18,31.18 -18,31.18 -36,0 -18,-31.18 18,-31.18';
/** The ground of one space on its own: one of the painted tiles for its terrain, 72 units across. */
export function groundArt(terrain: string, q: number, r: number): string {
  const set = artSet()!;
  const own = groundOf(terrain, q, r);
  if (own) return `<polygon points="${SPACE}" fill="url(#gp-${own[0]})"/>`;
  // A set without painted ground for this terrain (none today) borrows plains', or leaves the space to its fill.
  const tiles = set.terrain[terrain] ?? set.terrain.plains ?? [];
  if (tiles.length) return picture(tiles[pick(q, r, tiles.length)], -36, -36, 72, 72);
  const plain = groundOf('plains', q, r);
  return plain ? `<polygon points="${SPACE}" fill="url(#gp-${plain[0]})"/>` : '';
}

/** Where the foot of a cut-out rests, below the centre of its space: three quarters of the way to its bottom side. */
const FOOT = 23;
/** A cut-out of the set's own, which stands from its foot. */
const stands = (key: string): boolean => !!artSet()?.stand?.includes(key);
const onFoot = (key: string, dx = 0, dy = 0, scale = 1, extra = ''): string => {
  const [w, h] = size(key).map((v) => v * scale);
  return picture(key, dx - w / 2, dy + FOOT - h, w, h, extra);
};

/** A picture centred on its space, or standing on it when it is taller than the space. */
function standing(key: string, extra = '', scale = 1): string {
  if (stands(key)) return onFoot(key, 0, 0, 1, extra);
  const [w, h] = size(key).map((v) => v * scale);
  // Buildings 96 tall rise above their space; everything else is centred.
  const y = w === 72 && h === 96 ? -60 : -h / 2;
  return picture(key, -w / 2, y, w, h, extra);
}

/** Woods are several clumps to a space, back to front: [across, down, size]. Everything else is one prop in the middle. */
const SCATTER: Record<string, [number, number, number][]> = { forest: [[-16, -14, 0.8], [17, -8, 0.8], [-4, 6, 0.9]] };
/** Out of a hundred spaces of a terrain, how many carry a prop. Bare ground between them keeps the land from looking planted. */
const DENSITY: Record<string, number> = { swamp: 60, wasteland: 60, desert: 50 };

/** Trees, rocks, reeds and flowers growing on a space. Empty for bare ground. */
export function growthArt(terrain: string, q: number, r: number): string {
  const list = artSet()?.overlay[terrain];
  if (!list?.length) return '';
  if (stands(list.find((k) => k) ?? '')) {
    if (pick(q, r, 100, 11) >= (DENSITY[terrain] ?? 100)) return '';
    return (SCATTER[terrain] ?? [[0, 3, 1]]).map(([dx, dy, k], i) => onFoot(list[pick(q, r, list.length, 7 + i * 13)], dx, dy, k)).join('');
  }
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

/** Whether a site's picture fills the whole space, hiding the ground. A cut-out never does: it stands on the ground. */
export const siteFillsSpace = (site: string): boolean => {
  const set = artSet();
  if (!set || (site !== 'keep' && site !== 'city')) return false;
  return !stands(set.sites[site === 'city' ? 'city-red' : site]);
};
