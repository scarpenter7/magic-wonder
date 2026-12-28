/**
 * The glows and soft shadows on the painted map, each painted once (Sam, 2026-12-28: the map with the painted set still
 * moved less smoothly than the hand-drawn one). A token's glow is five blurs laid over each other, and a browser works
 * all of them out again whenever the token is drawn: at each breath it takes, and whenever the map sets off or rests.
 * Here each glowing or shadowed picture is painted with its light, once, in a quiet moment; from then on that finished
 * picture stands in its place. It looks the same, and the piece itself stays, unseen, to be pointed at and measured.
 *
 * Until a picture is ready, and wherever it cannot be made, the piece is drawn with its own light, exactly as before.
 */

/** Pixels to a unit of the piece: as fine as the paintings themselves. */
const FINE = 7;
/** How far the light reaches past the piece, in the piece's own units. */
const REACH = { soft: 5, tint: 7, glow: 20 };
const LIT = '.prop[filter], [filter="url(#soft)"], [style*="drop-shadow"]';
const SVG = 'http://www.w3.org/2000/svg';

interface Still { id: string; box: [number, number, number, number] }
/** Each piece's own drawing, and the picture made of it: null while it is waited for, false where none could be made. */
const made = new Map<string, Still | null | false>();
const queue: { key: string; art: string; box: [number, number, number, number] }[] = [];
let busy = false;
let count = 0;

/** The definitions a drawing leans on (its paintings, gradients, clips and filters), each with those it leans on itself. */
export function defsFor(art: string, find: (id: string) => Element | null = (id) => document.getElementById(id)): string {
  const got = new Map<string, string>();
  const gather = (text: string) => {
    for (const m of text.matchAll(/(?:url\(["']?#|href="#)([\w-]+)/g)) {
      if (got.has(m[1])) continue;
      const def = find(m[1])?.outerHTML ?? '';
      got.set(m[1], def);
      if (def) gather(def.replace(/href="data:[^"]*"/g, ''));
    }
  };
  gather(art);
  return [...got.values()].join('');
}

const quiet = (): Promise<void> => new Promise((done) => {
  const go = () => (document.querySelector('.mapwrap.moving') ? setTimeout(go, 120) : done());
  if (typeof requestIdleCallback === 'function') requestIdleCallback(go, { timeout: 300 }); else setTimeout(go, 16);
});

/** Where the finished pictures are kept on the page, to be shown by reference wherever they are needed. */
function shelf(): Element {
  let el: Element | null = document.getElementById('stills');
  if (!el) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('style', 'position:absolute');
    el = document.createElementNS(SVG, 'defs');
    el.id = 'stills';
    svg.append(el);
    document.body.append(svg);
  }
  return el;
}

async function paint(art: string, box: [number, number, number, number]): Promise<Still | false> {
  const [x, y, w, h] = box;
  const [pw, ph] = [Math.ceil(w * FINE), Math.ceil(h * FINE)];
  const file = `<svg xmlns="${SVG}" viewBox="${x} ${y} ${w} ${h}" width="${pw}" height="${ph}"><defs>${defsFor(art)}</defs>${art}</svg>`;
  const from = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = from;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = pw; c.height = ph;
    c.getContext('2d')!.drawImage(img, 0, 0, pw, ph);
    // A browser that quietly drew nothing keeps the piece's own light.
    const t = document.createElement('canvas');
    t.width = t.height = 5;
    const tc = t.getContext('2d')!;
    tc.drawImage(c, 0, 0, 5, 5);
    if (!tc.getImageData(0, 0, 5, 5).data.some((v, i) => i % 4 === 3 && v > 40)) return false;
    const blob = await new Promise<Blob | null>((done) => c.toBlob(done));
    if (!blob) return false;
    const url = URL.createObjectURL(blob);
    const pic = document.createElementNS(SVG, 'image');
    const id = `still-${++count}`;
    pic.id = id;
    for (const [k, v] of Object.entries({ x, y, width: w, height: h, preserveAspectRatio: 'none', decoding: 'sync' })) pic.setAttribute(k, String(v));
    const loaded = new Promise<boolean>((done) => { pic.addEventListener('load', () => done(true)); pic.addEventListener('error', () => done(false)); setTimeout(() => done(false), 5000); });
    pic.setAttribute('href', url);
    shelf().append(pic);
    return (await loaded) && { id, box };
  } catch { return false; } finally { URL.revokeObjectURL(from); }
}

async function work(): Promise<void> {
  if (busy) return;
  busy = true;
  let fresh = 0;
  while (queue.length) {
    const next = queue.shift()!;
    await quiet();
    made.set(next.key, await paint(next.art, next.box));
    fresh++;
  }
  busy = false;
  if (fresh) { await quiet(); stillMap(); }
}

/** Put the finished picture in the place of a lit piece; the piece itself stays under it, unseen. */
function place(el: SVGGElement, s: Still): void {
  const own = document.createElementNS(SVG, 'g');
  own.setAttribute('class', 'stillbody');
  if (getComputedStyle(el).pointerEvents !== 'none') own.setAttribute('pointer-events', 'painted');
  own.append(...el.childNodes);
  const pic = document.createElementNS(SVG, 'use');
  pic.setAttribute('class', 'stillpic');
  pic.setAttribute('href', `#${s.id}`);
  el.append(own, pic);
  el.removeAttribute('filter');
  el.style.filter = '';
  el.dataset.still = '';
}

/** Go over the map just drawn: lit pieces whose pictures are ready are changed for them, and the others are asked for. */
export function stillMap(map: Element | null = document.getElementById('map')): void {
  if ((window as any).__old) return;
  if (!map || typeof URL.createObjectURL !== 'function' || typeof SVGElement === 'undefined') return;
  for (const lit of map.querySelectorAll<SVGGElement>(LIT)) {
    if (!lit.isConnected || lit.parentElement?.closest(LIT) || lit.closest('.land, [data-still]')) continue;
    // Words stay words, sharp at any size.
    if (lit.querySelector('text')) continue;
    const light = lit.getAttribute('filter');
    const style = lit.style.filter;
    const body = lit.localName === 'g' ? lit.innerHTML : lit.outerHTML.replace(/ style="[^"]*"/, '').replace(/ filter="[^"]*"/, '');
    const art = `<g${light ? ` filter="${light}"` : ''}${style ? ` style="filter:${style.replace(/"/g, "'")}"` : ''}>${body}</g>`;
    const s = made.get(art);
    if (s) {
      let el = lit;
      if (lit.localName !== 'g') {
        // A picture lit by itself is given a group to stand in.
        el = document.createElementNS(SVG, 'g');
        lit.replaceWith(el);
        lit.removeAttribute('filter'); lit.style.filter = '';
        el.append(lit);
      }
      place(el, s);
    } else if (s === undefined) {
      const b = lit.getBBox();
      if (!(b.width > 0 && b.height > 0)) continue;
      const r = style ? REACH.glow : light === 'url(#soft)' ? REACH.soft : REACH.tint;
      made.set(art, null);
      queue.push({ key: art, art, box: [b.x - r, b.y - r, b.width + 2 * r, b.height + 2 * r].map((v) => +v.toFixed(2)) as [number, number, number, number] });
    }
  }
  if (queue.length) void work();
}

/**
 * Where a piece stands on the screen. The finished pictures reach past their pieces, by the light around them, and
 * that light is no part of the piece.
 */
export function rectOf(el: Element): DOMRect {
  const pics = [...el.querySelectorAll<SVGElement>('.stillpic')];
  for (const p of pics) p.style.display = 'none';
  const r = el.getBoundingClientRect();
  for (const p of pics) p.style.display = '';
  return r;
}
/** The same for many pieces at once: `measure` runs while all the light on the map is put aside. */
export function withoutLight<T>(measure: () => T): T {
  const map = document.getElementById('map');
  map?.classList.add('unlit');
  try { return measure(); } finally { map?.classList.remove('unlit'); }
}
