import { ART } from './artdata';
import { extraOf, size } from './painted';

/**
 * The painted land as one finished picture (Sam, 2026-12-28: the map with the painted set still moved less smoothly
 * than the hand-drawn one). The land is some hundred soft-edged paintings laid over each other, and a browser that has
 * to draw them again whenever a new strip of it comes into view cannot keep up. So the whole land is painted once,
 * piece by piece in quiet moments, onto a canvas that lies under the map; from then on the graphics card only shifts
 * and stretches it. Everything that stands on the land, and every space to click, is still drawn by the map itself.
 *
 * Until the picture is ready, and wherever it cannot be made, the map draws its land itself, exactly as before.
 */

/** The land as the map draws it: its drawing, and the stretch of the map it covers (x, y, width, height). */
export interface Land { art: string; box: number[]; night: boolean }
interface Picture { land: Land; levels: HTMLCanvasElement[]; scale: number }

/** The paintings hold about six pixels to a map unit; more than that shows nothing new. */
const FINEST = 6;
/** The largest picture kept, in pixels. */
const ROOM = 14e6;
/** Side of one piece, in pixels: small enough that painting it does not hold up a frame for long. */
const PIECE = 768;

let land: Land | null = null;
/** The land now shown and the one before it, so that undo, a replay and the turn of day and night are ready at once. */
const kept: Picture[] = [];
let painting: Land | null = null;
const failed = new Set<string>();

const same = (a: Land | null, b: Land | null): boolean => !!a && !!b && a.night === b.night && a.art === b.art && a.box.every((v, i) => v === b.box[i]);
const pictureOf = (l: Land): Picture | undefined => kept.find((p) => same(p.land, l));

/** Told by the map each time it is drawn: the land it shows, or none when the visuals in use paint none. */
export function setLand(l: Land | null): void { land = l; }

/** The dotted outlines of the places for new tiles, as style-storybook.css draws them: a picture file knows no stylesheet. */
const LINES = '.tileline{fill:none;stroke:#2e1f0c;stroke-opacity:.7;stroke-width:1.3;stroke-dasharray:2.5 5;stroke-linecap:round}';

/** The land's drawing as a picture file of its own, with the paintings it uses inside it. */
export function landFile(l: Land, scale: number): string {
  const defs: string[] = [];
  for (const k of new Set([...l.art.matchAll(/url\(#gp-([\w-]+)\)/g)].map((m) => m[1]))) {
    const [data, w, h] = ART[k];
    defs.push(`<pattern id="gp-${k}" patternUnits="userSpaceOnUse" width="${w}" height="${h}"><image href="${data}" width="${w}" height="${h}"/></pattern>`);
  }
  for (const k of new Set([...l.art.matchAll(/url\(#(m-[\w-]+)\)/g)].map((m) => m[1]))) {
    if (ART[k]) defs.push(`<mask id="${k}" maskContentUnits="objectBoundingBox"><image href="${ART[k][0]}" width="1" height="1" preserveAspectRatio="none"/></mask>`);
  }
  const [x, y, w, h] = l.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${Math.round(w * scale)}" height="${Math.round(h * scale)}"><style>${LINES}</style><defs>${defs.join('')}</defs>${l.art}</svg>`;
}

const quiet = (): Promise<void> => new Promise((done) => {
  const go = () => (document.querySelector('.mapwrap.moving') ? setTimeout(go, 120) : done());
  if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 400 }); else setTimeout(go, 16);
});
const sheet = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
};

async function paint(l: Land): Promise<Picture | null> {
  // Only paintings that repeat over the ground and soft edges are carried into the file; a drawing with others in it is left alone.
  if (l.art.includes('href="#')) return null;
  const [, , w, h] = l.box;
  const scale = Math.min(FINEST, Math.sqrt(ROOM / (w * h)));
  const [pw, ph] = [Math.round(w * scale), Math.round(h * scale)];
  const url = URL.createObjectURL(new Blob([landFile(l, scale)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [whole, ctx] = sheet(pw, ph);
    if (!ctx) return null;
    for (let y = 0; y < ph; y += PIECE) for (let x = 0; x < pw; x += PIECE) {
      await quiet();
      // The land has changed meanwhile: this picture is of no use any more.
      if (!same(land, l)) return null;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, Math.min(PIECE, pw - x), Math.min(PIECE, ph - y));
      ctx.clip();
      ctx.drawImage(img, 0, 0, pw, ph);
      ctx.restore();
    }
    // Smaller copies for the map seen from further off, each half the last, so that it never shimmers.
    const levels = [whole];
    for (let k = 1; k < 4 && Math.min(pw, ph) >> k > 300; k++) {
      await quiet();
      const [half, c] = sheet(Math.round(pw / 2 ** k), Math.round(ph / 2 ** k));
      if (!c) break;
      c.imageSmoothingQuality = 'high';
      c.drawImage(levels[k - 1], 0, 0, half.width, half.height);
      levels.push(half);
    }
    // A browser that quietly drew nothing keeps the map's own land.
    const [tiny, t] = sheet(9, 9);
    t?.drawImage(levels[levels.length - 1], 0, 0, tiny.width, tiny.height);
    if (!t || t.getImageData(4, 4, 1, 1).data[3] < 200) return null;
    return { land: l, levels, scale };
  } finally { URL.revokeObjectURL(url); }
}

/** Where the map now looks: the map unit at the panel's top left corner, and screen pixels to a unit. */
let at: [number, number, number] | null = null;

/** Put the picture under the map where the map looks. */
export function placeLand(wrap: HTMLElement, x: number, y: number, scale: number): void {
  at = [x, y, scale];
  const p = land && wrap.classList.contains('pictured') ? pictureOf(land) : undefined;
  if (!p) return;
  const need = scale * (window.devicePixelRatio || 1);
  let use = 0;
  while (use + 1 < p.levels.length && p.scale / 2 ** (use + 1) >= need * 0.95) use++;
  p.levels.forEach((c, i) => {
    c.style.display = i === use ? '' : 'none';
    if (i === use) c.style.transform = `translate(${((p.land.box[0] - x) * scale).toFixed(3)}px, ${((p.land.box[1] - y) * scale).toFixed(3)}px) scale(${scale.toFixed(5)})`;
  });
}

/** Lay the paper the land lies on over the stretch the map has drawn; it moves with the map. */
export function placePaper(wrap: HTMLElement, win: number[], scale: number, transform: string): void {
  const el = wrap.querySelector<HTMLElement>(':scope > .paperpic');
  const key = el && extraOf('tile-paper');
  if (!el || !key) return;
  const [w, h] = size(key);
  const s = el.style;
  s.width = `${(win[2] * scale).toFixed(3)}px`; s.height = `${(win[3] * scale).toFixed(3)}px`;
  s.backgroundSize = `${(w * scale).toFixed(3)}px ${(h * scale).toFixed(3)}px`;
  s.backgroundPosition = `${(-win[0] * scale).toFixed(3)}px ${(-win[1] * scale).toFixed(3)}px`;
  s.transform = transform;
}

/** Whether a newly laid tile is still settling into place: until it has, the map draws the land itself. */
const settling = (wrap: HTMLElement): boolean => {
  const own = wrap.querySelector('#map > .land') as (Element & { getAnimations?: (o: object) => Animation[] }) | null;
  return !!own?.getAnimations?.({ subtree: true }).some((a) => a.playState === 'running' || a.pending);
};

/** Show the land's picture under the map if it is ready, and see to it that it will be. */
export function pictureLand(wrap: HTMLElement | null = document.querySelector('.mapwrap')): void {
  if (!wrap?.isConnected || !land || typeof URL.createObjectURL !== 'function' || failed.has(land.art)) return;
  const p = pictureOf(land);
  if (p) {
    if (settling(wrap)) { setTimeout(() => pictureLand(), 200); return; }
    if (wrap.classList.contains('pictured')) return;
    kept.splice(kept.indexOf(p), 1); kept.unshift(p);
    const paper = document.createElement('div');
    paper.className = 'paperpic';
    const key = extraOf('tile-paper');
    if (key) paper.style.backgroundImage = `${land.night ? 'linear-gradient(#141a3c75, #141a3c75), ' : ''}var(--landpaper)`;
    if (key && !document.documentElement.style.getPropertyValue('--landpaper')) document.documentElement.style.setProperty('--landpaper', `url("${ART[key][0]}")`);
    p.levels.forEach((c) => { c.className = 'landpic'; c.style.width = `${p.land.box[2]}px`; c.style.height = `${p.land.box[3]}px`; });
    wrap.prepend(paper, ...p.levels);
    wrap.classList.add('pictured');
    if (at) placeLand(wrap, ...at);
    wrap.dispatchEvent(new Event('landready'));
    return;
  }
  if (painting) return;
  const l = painting = land;
  paint(l).catch(() => null).then((made) => {
    painting = null;
    if (made) { kept.unshift(made); kept.length = Math.min(kept.length, 2); }
    else if (same(land, l)) { failed.add(l.art); return; }
    pictureLand();
  });
}

/** The map draws its land itself again, for a new tile to be laid; the picture returns when the tile lies still. */
export function drawLand(): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap.pictured');
  if (!wrap) return;
  wrap.classList.remove('pictured');
  wrap.querySelectorAll(':scope > .paperpic, :scope > .landpic').forEach((el) => el.remove());
  setTimeout(() => pictureLand(), 200);
}
