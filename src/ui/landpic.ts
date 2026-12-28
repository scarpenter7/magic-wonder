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

/** The paper the land lies on, at full size and at halves of it, ready to be repeated. */
let paper: { levels: HTMLCanvasElement[]; scale: number } | null = null;
async function readyPaper(): Promise<void> {
  const key = extraOf('tile-paper');
  if (paper || !key) return;
  const img = new Image();
  img.src = ART[key][0];
  await img.decode();
  const levels: HTMLCanvasElement[] = [];
  for (let k = 0; k < 4; k++) {
    await quiet();
    const [c, x] = sheet(img.naturalWidth >> k, img.naturalHeight >> k);
    if (!x) return;
    x.imageSmoothingQuality = 'high';
    x.drawImage(k ? levels[k - 1] : img, 0, 0, c.width, c.height);
    levels.push(c);
  }
  paper = { levels, scale: img.naturalWidth / size(key)[0] };
}

/** Of a picture and its halves, the smallest that still has a pixel for every pixel of the screen. */
const levelFor = (levels: HTMLCanvasElement[], scale: number, need: number): number => {
  let use = 0;
  while (use + 1 < levels.length && scale / 2 ** (use + 1) >= need * 0.98) use++;
  return use;
};

/** The sheet under the map now: the stretch of land on it, and its scale in screen pixels to a map unit. */
let laid: { el: HTMLCanvasElement; win: number[]; scale: number } | null = null;

/** Whether the land laid under the map covers the view `b`; with a scale, whether it is laid at just that scale too. */
export function landHolds(b: number[], scale?: number): boolean {
  if (!laid?.el.isConnected) return false;
  const [w, near] = [laid.win, 0.5];
  if (scale !== undefined && Math.abs(laid.scale / scale - 1) > 1e-6) return false;
  return b[0] >= w[0] - near && b[1] >= w[1] - near && b[0] + b[2] <= w[0] + w[2] + near && b[1] + b[3] <= w[1] + w[3] + near;
}

let readying = 0;
/** After a rest, in a quiet moment, lay the land afresh round where the map now looks, unless what lies there reaches far enough. */
export function readyLand(wrap: HTMLElement, want: () => [number[], number] | null, placed: () => void): void {
  if (!laid?.el.isConnected) return;
  const run = ++readying;
  setTimeout(() => {
    if (run !== readying || !wrap.isConnected) return;
    void quiet().then(() => {
      const w = run === readying && wrap.isConnected ? want() : null;
      if (!w || landHolds(w[0], w[1])) return;
      layLand(wrap, w[0], w[1]);
      placed();
    });
  }, 300);
}

/** Lay the land under the map for the stretch `win` at this scale (screen pixels to a map unit), copied from its picture. */
export function layLand(wrap: HTMLElement, win: number[], scale: number): void {
  const p = land && wrap.classList.contains('pictured') ? pictureOf(land) : undefined;
  const el = p && wrap.querySelector<HTMLCanvasElement>(':scope > .landpic');
  if (!p || !el) return;
  const dpr = window.devicePixelRatio || 1;
  const need = scale * dpr;
  const [w, h] = [Math.ceil(win[2] * need), Math.ceil(win[3] * need)];
  if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
  el.style.width = `${w / dpr}px`; el.style.height = `${h / dpr}px`;
  const ctx = el.getContext('2d', { alpha: false })!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingQuality = 'medium';
  if (paper) {
    const k = levelFor(paper.levels, paper.scale, need);
    const fill = ctx.createPattern(paper.levels[k], 'repeat')!;
    const z = need / (paper.scale / 2 ** k);
    fill.setTransform(new DOMMatrix([z, 0, 0, z, -win[0] * need, -win[1] * need]));
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
    if (p.land.night) { ctx.fillStyle = 'rgba(20, 26, 60, .46)'; ctx.fillRect(0, 0, w, h); }
  }
  const [x, y, lw, lh] = p.land.box;
  ctx.drawImage(p.levels[levelFor(p.levels, p.scale, need)], (x - win[0]) * need, (y - win[1]) * need, lw * need, lh * need);
  laid = { el, win: [...win], scale };
}

/** Slide what is laid to where the map looks: its corner at (x, y), at a scale. Whole pixels of the screen, as the map itself. */
export function slideLand(x: number, y: number, scale: number, snap: (v: number, across: boolean) => number): void {
  if (!laid?.el.isConnected) return;
  const k = scale / laid.scale;
  laid.el.style.transform = `translate(${snap((laid.win[0] - x) * scale, true)}px, ${snap((laid.win[1] - y) * scale, false)}px)${Math.abs(k - 1) < 1e-4 ? '' : ` scale(${k.toFixed(5)})`}`;
}

/** Whether a newly laid tile is still settling into place: until it has, the map draws the land itself. */
const settling = (wrap: HTMLElement): boolean => {
  const own = wrap.querySelector('#map > .land') as (Element & { getAnimations?: (o: object) => Animation[] }) | null;
  return !!own?.getAnimations?.({ subtree: true }).some((a) => a.playState === 'running' || a.pending);
};

/** Show the land's picture under the map if it is ready, and see to it that it will be. */
export function pictureLand(wrap: HTMLElement | null = document.querySelector('.mapwrap')): void {
  if ((window as any).__old) return;
  if (!wrap?.isConnected || !land || typeof URL.createObjectURL !== 'function' || failed.has(land.art)) return;
  const p = pictureOf(land);
  if (p) {
    if (wrap.classList.contains('pictured')) return;
    // Not in the middle of a movement, nor while a tile settles.
    if (settling(wrap) || wrap.classList.contains('moving')) { setTimeout(() => pictureLand(), 200); return; }
    kept.splice(kept.indexOf(p), 1); kept.unshift(p);
    const el = laid && laid.el.isConnected ? null : laid?.el;
    const under = el ?? document.createElement('canvas');
    under.className = 'landpic';
    if (shownOn !== p) laid = null;
    shownOn = p;
    wrap.prepend(under);
    wrap.classList.add('pictured');
    wrap.dispatchEvent(new Event('landready'));
    return;
  }
  if (painting) return;
  const l = painting = land;
  readyPaper().then(() => paint(l)).catch(() => null).then((made) => {
    painting = null;
    if (made) { kept.unshift(made); kept.length = Math.min(kept.length, 2); }
    else if (same(land, l)) { failed.add(l.art); return; }
    pictureLand();
  });
}
let shownOn: Picture | null = null;

/** The map draws its land itself again, for a new tile to be laid; the picture returns when the tile lies still. */
export function drawLand(): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap.pictured');
  if (!wrap) return;
  wrap.classList.remove('pictured');
  wrap.querySelector(':scope > .landpic')?.remove();
  setTimeout(() => pictureLand(), 200);
}
