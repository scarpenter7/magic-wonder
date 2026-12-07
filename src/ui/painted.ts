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
/** A whole picture filling the box it is given, cropped to it about its middle, as a cover picture would be. */
export const coverSvg = (key: string, cls = ''): string => { const [w, h] = size(key); return `<svg class="art ${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice"><use href="#a-${key}" width="${w}" height="${h}"/></svg>`; };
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

/** The encyclopedia's mark: the painted book where the set has one, else the 📖 glyph (Sam, 2026-12-04). */
export const bookMark = (px = 18): string => {
  const book = extraOf('icon-book');
  return book ? pictureSvg(book, px, px, 'picon book') : '📖';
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

/**
 * Small trees, rocks, dunes and hillocks scattered over a space (G28). Each space gets its own steady scatter, seeded
 * from where it is: how many, where, how big and which way round, kept inside the space and clear of its middle,
 * where a token or a hero stands. Each sits on a soft shadow, its painted patch of ground fades out at its foot, and
 * it takes on a little of the colour of the ground under it, more so by night. Some spaces are left bare.
 */
const SCATTER: Record<string, { n: [number, number]; size: [number, number] }> = {
  forest: { n: [5, 7], size: [0.3, 0.4] }, hills: { n: [3, 4], size: [0.3, 0.38] }, mountain: { n: [2, 3], size: [0.34, 0.44] },
  wasteland: { n: [2, 4], size: [0.3, 0.38] }, desert: { n: [2, 3], size: [0.3, 0.38] }, swamp: { n: [3, 4], size: [0.3, 0.4] },
};
/** The terrains still given scattered props: none, since the ground carries each terrain (Sam, 2026-12-03). */
const SCATTERED = new Set<string>();
/** Out of a hundred spaces of a terrain, how many carry props. Bare ground between them keeps the land from looking planted. */
const DENSITY: Record<string, number> = { swamp: 70, wasteland: 70, desert: 60, hills: 85 };
/** The colour of each terrain's ground, which its props lean towards. */
const GROUND_TINT: Record<string, string> = { forest: '#35532a', hills: '#6c7438', mountain: '#5e5b57', wasteland: '#5f4d3a', desert: '#b98f52', swamp: '#46553a', plains: '#6b8a37' };
/** The defs props are drawn with: a shadow, a fade at the foot, and a tint for each terrain by day and by night. */
export const PROP_DEFS = '<radialGradient id="g-propshadow"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".55" stop-color="#000" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>'
  + '<linearGradient id="g-propfade" x1="0" y1="0" x2="0" y2="1"><stop offset=".74" stop-color="#fff"/><stop offset="1" stop-color="#2a2a2a"/></linearGradient>'
  + '<mask id="m-propfade" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#g-propfade)"/></mask>'
  + Object.entries(GROUND_TINT).flatMap(([t, c]) => [['', c, 0.2], ['-n', '#0a1440', 0.42]].map(([night, colour, k]) =>
    `<filter id="tint-${t}${night}" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">`
    + `${night ? `<feFlood flood-color="${c}" flood-opacity=".18" result="g"/><feComposite in="g" in2="SourceAlpha" operator="in" result="gt"/><feComposite in="gt" in2="SourceGraphic" operator="over" result="s"/>` : ''}`
    + `<feFlood flood-color="${colour}" flood-opacity="${k}"/><feComposite in2="SourceAlpha" operator="in"/><feComposite in2="${night ? 's' : 'SourceGraphic'}" operator="over"/></filter>`)).join('');

/** A steady stream of numbers for one space: the same every time the space is drawn. */
const stream = (q: number, r: number): (() => number) => {
  let a = ((q * 73856093) ^ (r * 19349663) ^ 0x5bd1e995) >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
const HALF_H = 18 * Math.sqrt(3);

/** Trees, rocks, reeds and flowers growing on a space. Empty for bare ground. */
export function growthArt(terrain: string, q: number, r: number, night = false): string {
  const list = artSet()?.overlay[terrain]?.filter((k) => k);
  if (!list?.length) return '';
  if (stands(list[0])) {
    // A mountain is one towering peak on its space, as on the board game's tiles (Sam: keep it). Every other terrain is
    // told by its painted ground alone: a dense canopy, rolling hills, muddy swamp, cracked waste, dunes.
    if (terrain === 'mountain') {
      const key = list[pick(q, r, list.length, 7)];
      const [w] = size(key);
      return `<ellipse class="propshadow" cx="0" cy="${FOOT - 1}" rx="${(w * 0.42).toFixed(1)}" ry="${(w * 0.1).toFixed(1)}" fill="url(#g-propshadow)"/>`
        + `<g class="prop"${pick(q, r, 2, 13) ? ' transform="scale(-1 1)"' : ''} filter="url(#tint-mountain${night ? '-n' : ''})">${onFoot(key)}</g>`;
    }
    if (!SCATTERED.has(terrain)) return '';
    if (pick(q, r, 100, 11) >= (DENSITY[terrain] ?? 100)) return '';
    const rule = SCATTER[terrain] ?? { n: [2, 3] as [number, number], size: [0.3, 0.4] as [number, number] };
    const rnd = stream(q, r);
    const count = rule.n[0] + Math.floor(rnd() * (rule.n[1] - rule.n[0] + 1));
    const spots: [number, number][] = [];
    for (let tries = 0; spots.length < count && tries < 60; tries++) {
      // The foot of a prop: inside the space with a little room to spare, off its middle, and apart from the others.
      const x = (rnd() * 2 - 1) * 30, y = -HALF_H + 10 + rnd() * (2 * HALF_H - 14);
      if (Math.abs(x) > 31 - Math.abs(y) / Math.sqrt(3)) continue;
      if ((x / 17) ** 2 + ((y - 4) / 15) ** 2 < 1) continue;
      if (spots.some(([u, v]) => Math.hypot(u - x, v - y) < 10)) continue;
      spots.push([x, y]);
    }
    const tint = `tint-${GROUND_TINT[terrain] ? terrain : 'plains'}${night ? '-n' : ''}`;
    return spots.sort((a, b) => a[1] - b[1]).map(([x, y]) => {
      const key = list[Math.floor(rnd() * list.length)];
      const k = rule.size[0] + rnd() * (rule.size[1] - rule.size[0]);
      const flip = rnd() < 0.5;
      const [w, h] = size(key).map((v) => v * k);
      return `<ellipse class="propshadow" cx="${x.toFixed(1)}" cy="${(y - 0.4).toFixed(1)}" rx="${(w * 0.46).toFixed(1)}" ry="${Math.max(1.3, w * 0.14).toFixed(1)}" fill="url(#g-propshadow)"/>`
        + `<g class="prop" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})${flip ? ' scale(-1 1)' : ''}" filter="url(#${tint})"><use href="#a-${key}" x="${(-w / 2).toFixed(1)}" y="${(-h).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" mask="url(#m-propfade)"/></g>`;
    }).join('');
  }
  const key = list[pick(q, r, list.length, 7)];
  // Woods are drawn a little smaller than painted, so they spill less over the spaces around them.
  return key ? standing(key, '', terrain === 'forest' ? 0.86 : 1) : '';
}

/** One of a site's paintings (site-keep, site-keep2, …), chosen by where the space is, so neighbours differ but a space never changes. */
const versioned = (pics: Record<string, string>, site: string, q: number, r: number): string | undefined => {
  const all = [site, ...[2, 3, 4, 5, 6].map(n => `${site}${n}`)].filter(k => pics[k]);
  return all.length > 1 ? pics[all[pick(q, r, all.length, 3)]] : pics[site];
};

/** How large a city's picture is drawn on the map, against its painted size (G120). */
export const CITY_SCALE = 0.84;

/** The building or landmark of a site. */
export function sitePicture(site: string, color: string | undefined, burned: boolean, q: number, r: number): string {
  const pics = artSet()!.sites;
  const key = site === 'city' ? pics[`city-${color}`] ?? pics['city-red']
    : site === 'monastery' && burned ? pics['monastery-burned']
    : versioned(pics, site, q, r);
  const extra = burned && site !== 'monastery' ? 'opacity=".45"' : '';
  // G120 (Sam, 2026-12-06): a city is drawn a little smaller than painted, the whole picture scaled evenly and still
  // standing on its foot, so that it lies over the spaces around it only slightly. Nothing more is cut from it.
  if (key && site === 'city' && stands(key)) return onFoot(key, 0, 0, CITY_SCALE, extra);
  return key ? standing(key, extra, site === 'glade' ? 0.55 : site === 'city' ? CITY_SCALE : 1) : '';
}

/** Whether a site's picture fills the whole space, hiding the ground. A cut-out never does: it stands on the ground. */
export const siteFillsSpace = (site: string): boolean => {
  const set = artSet();
  if (!set || (site !== 'keep' && site !== 'city')) return false;
  return !stands(set.sites[site === 'city' ? 'city-red' : site]);
};
