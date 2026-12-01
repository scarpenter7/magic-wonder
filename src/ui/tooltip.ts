import { GLOSSARY, kw } from './glossary';

/**
 * Hover help, in layers. Anything on the page can carry a tip:
 *   data-tip="id"   a prepared panel (see `tip`)
 *   data-kw="key"   one glossary term
 * A tip shows only what was pointed at. The game's terms inside it are highlighted; pointing at one (or clicking
 * it) opens its definition in a tip of its own beside the first, and so on, one layer per term followed.
 *
 * Tips stay up until a click lands somewhere else (or Esc). Once the pointer has been on a tip, it stays put
 * whatever the pointer passes over, so its words can be read and followed at leisure. Before that, pointing at
 * something else shows that instead, except while the pointer is heading for the tip, when it waits a moment
 * in case it is only passing over on the way.
 *
 * A term's definition goes towards a corner of the map (or of the screen), where it covers least, stacking
 * down from the corner as more are followed; the word it explains stays lit while it is up. Only when no corner
 * has room does it sit beside the tip it came from.
 *
 * A card marked `data-peek` (cards in hand and in a pile being looked through) is only magnified while the
 * pointer is on it: the big card goes the moment the pointer leaves, and never stays.
 *
 * Elements marked `data-terms` have no tip of their own: their terms are highlighted where they are written.
 * A finger gets the same: a tap shows a tip, a tap on a term in it opens the next, a tap elsewhere puts them away.
 */

const registry = new Map<string, string>();
let counter = 0;
let last: { x: number; y: number; touch: boolean } | null = null;
/** What the pointer was last over, for when the page cannot be asked what lies at a point. */
let lastTarget: Element | null = null;

/** While the pointer heads for a tip, how long it must rest on something else before that is shown instead. */
const DWELL_MS = 300;
/** How long the pointer must rest on a tip for it to stay put. Until then it lets the pointer through to what is under it. */
const HOLD_MS = 250;

/** Forget the tips of the previous screen. Call before building a new one. */
export function resetTips(): void {
  registry.clear();
  counter = 0;
}

/** Register a tip panel and return the attribute that attaches it to an element. */
export function tip(html: string): string {
  const id = `t${counter++}`;
  registry.set(id, html);
  return `data-tip="${id}"`;
}

const ANCHOR = '[data-kw], [data-tip]';

/** What to show for an element that carries a tip, or null. */
function contentFor(anchor: Element): string | null {
  const key = anchor.getAttribute('data-kw');
  if (key && GLOSSARY[key]) return `<div class="tipbox term"><b>${GLOSSARY[key].name}</b>${kw(GLOSSARY[key].text, key)}</div>`;
  const id = anchor.getAttribute('data-tip');
  if (id !== null) {
    const html = registry.get(id);
    return html ? `<div class="tipmain${html.includes('class="face') ? ' bare' : ''}">${html}</div>` : null;
  }
  return null;
}

// ---------------------------------------------------------------- the layers

interface Layer {
  anchor: Element;
  box: HTMLElement;
  /** The pointer has been on this tip: it now stays until a click elsewhere. */
  held: boolean;
  /** How far the pointer was from the tip last time, to tell whether it is heading there. */
  dist: number;
  holdTimer: ReturnType<typeof setTimeout> | null;
  /** Set when the tip was put in a corner: which side of the map it keeps to. */
  docked: 'left' | 'right' | null;
}
const stack: Layer[] = [];
let pending: { level: number; anchor: Element; timer: ReturnType<typeof setTimeout> } | null = null;

function boxFor(level: number): HTMLElement {
  const id = level === 0 ? 'tip' : `tip${level}`;
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.className = 'tiplayer';
    el.style.zIndex = String(50 + level);
    document.body.appendChild(el);
  }
  return el;
}

function closeFrom(level: number): void {
  while (stack.length > level) {
    const l = stack.pop()!;
    if (l.holdTimer) clearTimeout(l.holdTimer);
    l.anchor.classList.remove('tip-src');
    l.box.style.display = 'none';
    l.box.classList.remove('held');
  }
  if (pending && pending.level >= level) cancelPending();
}

function cancelPending(): void {
  if (pending) clearTimeout(pending.timer);
  pending = null;
}

function open(level: number, anchor: Element, x: number, y: number): void {
  const html = contentFor(anchor);
  closeFrom(level);
  if (!html) return;
  const box = boxFor(level);
  if (box.dataset.html !== html) {
    box.innerHTML = html;
    box.dataset.html = html;
  }
  box.classList.remove('held');
  box.style.display = 'flex';
  const layer: Layer = { anchor, box, held: false, dist: Infinity, holdTimer: null, docked: null };
  stack.push(layer);
  if (anchor.hasAttribute('data-kw')) {
    anchor.classList.add('tip-src');
    layer.docked = dock(level);
  }
  if (!layer.docked) place(box, level, anchor, x, y);
  layer.dist = distance(box, x, y);
}

/** From a point to the nearest edge of a box; 0 inside it. */
function distance(el: Element, x: number, y: number): number {
  const r = el.getBoundingClientRect();
  const dx = Math.max(r.left - x, 0, x - r.right);
  const dy = Math.max(r.top - y, 0, y - r.bottom);
  return Math.hypot(dx, dy);
}

const clamp = (v: number, size: number, max: number) => Math.max(6, Math.min(max - size - 6, v));

type Box = { left: number; top: number; right: number; bottom: number };
const overlaps = (a: Box, b: Box): boolean => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The space definitions are tucked into the corners of: the map, when it is on screen, else the whole window. */
function region(): Box {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const map = document.getElementById('encyclopedia') ? null : document.querySelector('.mapwrap');
  const r = map?.getBoundingClientRect();
  return r && r.width > 260 && r.height > 200 ? { left: Math.max(0, r.left), top: Math.max(0, r.top), right: Math.min(vw, r.right), bottom: Math.min(vh, r.bottom) } : { left: 0, top: 0, right: vw, bottom: vh };
}

/**
 * Put a definition in a corner: below the definition it was followed from if there is room, else in a fresh column
 * beside that one. The first goes to the map's edge on the side away from what it explains, as near a corner as
 * it can: it starts at the top (then the bottom) corner and slides along the edge past anything in its way. Failing
 * the map's edges, the window's are tried. Nothing it belongs to is covered: not the word, not the tips before it,
 * not the open space panel.
 */
function dock(level: number): 'left' | 'right' | null {
  const { box, anchor } = stack[level];
  const w = box.offsetWidth;
  const h = box.offsetHeight;
  if (!w || !h) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 8;
  const gap = 8;
  const avoid: Box[] = [anchor.getBoundingClientRect(), ...stack.slice(0, level).map((l) => l.box.getBoundingClientRect())];
  const panel = document.querySelector('.inspect');
  if (panel) avoid.push(panel.getBoundingClientRect());
  const free = (b: Box): boolean => b.left >= 4 && b.top >= 4 && b.right <= vw - 4 && b.bottom <= vh - 4 && !avoid.some((a) => overlaps(a, b));
  const put = (b: Box, side: 'left' | 'right'): 'left' | 'right' => {
    box.style.left = `${b.left}px`;
    box.style.top = `${b.top}px`;
    return side;
  };
  /** Along one edge of a region, from one end: the first free place, sliding past whatever is in the way. */
  const along = (R: Box, side: 'left' | 'right', from: 'top' | 'bottom', x?: number): Box | null => {
    const left = x ?? (side === 'right' ? R.right - pad - w : R.left + pad);
    let top = from === 'top' ? R.top + pad : R.bottom - pad - h;
    for (let n = 0; n < 16; n++) {
      if (top < R.top + pad - 1 || top + h > R.bottom - pad + 1) return null;
      const b = { left, top, right: left + w, bottom: top + h };
      if (left < 4 || b.right > vw - 4) return null;
      const hit = avoid.filter((a) => overlaps(a, b));
      if (!hit.length) return free(b) ? b : null;
      top = from === 'top' ? Math.max(...hit.map((a) => a.bottom)) + gap : Math.min(...hit.map((a) => a.top)) - gap - h;
    }
    return null;
  };
  const map = region();
  const screen = { left: 0, top: 0, right: vw, bottom: vh };
  const prev = level > 0 ? stack[level - 1] : null;
  if (prev?.docked) {
    const p = prev.box.getBoundingClientRect();
    const side = prev.docked;
    const R = p.left >= map.left - 1 && p.right <= map.right + 1 ? map : screen;
    const below = { left: side === 'right' ? p.right - w : p.left, top: p.bottom + gap, right: 0, bottom: 0 };
    below.right = below.left + w;
    below.bottom = below.top + h;
    if (below.bottom <= R.bottom - pad && free(below)) return put(below, side);
    const column = along(R, side, 'top', side === 'right' ? p.left - gap - w : p.right + gap);
    if (column) return put(column, side);
  }
  const ref = prev ? prev.box.getBoundingClientRect() : anchor.getBoundingClientRect();
  const away: 'left' | 'right' = (ref.left + ref.right) / 2 < (map.left + map.right) / 2 ? 'right' : 'left';
  const sides = [away, away === 'right' ? 'left' : 'right'] as const;
  for (const R of [map, screen]) {
    for (const side of sides) {
      for (const from of ['top', 'bottom'] as const) {
        const b = along(R, side, from);
        if (b) return put(b, side);
      }
    }
  }
  return null;
}

/** Put a tip beside what it belongs to: the first beside the thing on the page, each later one beside the tip before. */
function place(el: HTMLElement, level: number, anchor: Element, x: number, y: number): void {
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const host = anchor.getBoundingClientRect();
  const gap = 10;
  let left = 0;
  let top = 0;
  if (level > 0) {
    // Beside the tip it came from, level with the word pointed at; failing room on either side, under the word.
    const parent = stack[level - 1].box.getBoundingClientRect();
    if (parent.right + gap + w <= vw - 6) { left = parent.right + gap; top = clamp(host.top - 10, h, vh); }
    else if (parent.left - gap - w >= 6) { left = parent.left - gap - w; top = clamp(host.top - 10, h, vh); }
    else { left = clamp(host.left, w, vw); top = host.bottom + gap + h <= vh - 6 ? host.bottom + gap : clamp(host.top - gap - h, h, vh); }
  } else {
    const above = () => { left = clamp(host.left + host.width / 2 - w / 2, w, vw); top = host.top - gap - h >= 6 ? host.top - gap - h : clamp(host.bottom + gap, h, vh); };
    if (anchor.closest('.choices, .topbar, .res')) above();
    else if (host.width > vw * 0.5 || host.height > vh * 0.5) {
      left = clamp(x + 18, w, vw);
      top = clamp(y + 18, h, vh);
    } else if (host.right + gap + w <= vw - 6) {
      left = host.right + gap;
      top = clamp(host.top, h, vh);
    } else if (host.left - gap - w >= 6) {
      left = host.left - gap - w;
      top = clamp(host.top, h, vh);
    } else above();
  }
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}

// ---------------------------------------------------------------- cards magnified while pointed at

let peek: { anchor: Element; box: HTMLElement } | null = null;

const peekAt = (target: Element | null): Element | null => {
  const a = target?.closest('[data-peek]') ?? null;
  return a && !a.closest('.tiplayer') && contentFor(a) ? a : null;
};

function showPeek(anchor: Element, x: number, y: number): void {
  const html = contentFor(anchor)!;
  let box = document.getElementById('tippeek');
  if (!box) {
    box = document.createElement('div');
    box.id = 'tippeek';
    box.className = 'tiplayer peek';
    box.style.zIndex = '70';
    document.body.appendChild(box);
  }
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  box.style.display = 'flex';
  peek = { anchor, box };
  place(box, 0, anchor, x, y);
}

function hidePeek(): void {
  if (!peek) return;
  peek.box.style.display = 'none';
  peek = null;
}

/** The tip-bearing element under the pointer, counting only those of the page or of the tip the pointer is on. */
function anchorAt(target: Element | null): { k: number; anchor: Element | null } {
  let k = -1;
  for (let i = stack.length - 1; i >= 0; i--) if (target && stack[i].box.contains(target)) { k = i; break; }
  const within = k >= 0 ? stack[k].box : null;
  let anchor = target?.closest(ANCHOR) ?? null;
  if (anchor && (within ? !within.contains(anchor) : anchor.closest('.tiplayer'))) anchor = null;
  if (anchor && !contentFor(anchor)) anchor = null;
  return { k, anchor };
}

function hold(l: Layer): void {
  if (l.holdTimer) clearTimeout(l.holdTimer);
  l.holdTimer = null;
  l.held = true;
  l.box.classList.add('held');
}

const inside = (el: Element, x: number, y: number): boolean => {
  const r = el.getBoundingClientRect();
  return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
};

/** The pointer has moved: show what it points at, without ever taking away a tip it has rested on. */
function update(target: Element | null, x: number, y: number): void {
  // A card is magnified only while it is pointed at; that leaves the other tips as they are.
  const card = peekAt(target);
  if (card) {
    if (peek?.anchor !== card) showPeek(card, x, y);
    return;
  }
  hidePeek();
  const { k, anchor } = anchorAt(target);
  for (let i = 0; i <= k; i++) if (!stack[i].held) hold(stack[i]);
  // Over a tip that has not been rested on yet: it stays while the pointer is on it, and is held if it stays a moment.
  for (let i = stack.length - 1; i > k; i--) {
    const l = stack[i];
    if (l.held) continue;
    if (inside(l.box, x, y)) {
      l.holdTimer ??= setTimeout(() => {
        l.holdTimer = null;
        if (!last || !inside(l.box, last.x, last.y) || !stack.includes(l)) return;
        hold(l);
        // Now the tip takes the pointer: whatever word of it the pointer rests on opens at once.
        update(pointAt(last.x, last.y), last.x, last.y);
      }, HOLD_MS);
      cancelPending();
      l.dist = 0;
      return;
    }
    if (l.holdTimer) { clearTimeout(l.holdTimer); l.holdTimer = null; }
  }
  const next = stack[k + 1];
  if (!anchor || (next && anchor === next.anchor)) {
    if (next) next.dist = distance(next.box, x, y);
    if (pending && (!anchor || pending.anchor !== anchor)) cancelPending();
    return;
  }
  if (!next) return open(k + 1, anchor, x, y);
  if (next.held) return;
  // Heading for the tip: what lies on the way is shown only if the pointer rests there.
  const d = distance(next.box, x, y);
  const heading = d < next.dist;
  next.dist = d;
  if (!heading) {
    cancelPending();
    return open(k + 1, anchor, x, y);
  }
  if (pending?.anchor === anchor) return;
  cancelPending();
  pending = {
    level: k + 1, anchor,
    timer: setTimeout(() => {
      pending = null;
      const p = last;
      const here = p ? anchorAt(pointAt(p.x, p.y)) : null;
      if (here && here.anchor === anchor && stack[k + 1] && !stack[k + 1].held) open(k + 1, anchor, p!.x, p!.y);
    }, DWELL_MS),
  };
}

/** A click or tap: on a term in a tip, open it; anywhere outside the tips, put them away (and, by touch, show what was tapped). */
function press(target: Element | null, x: number, y: number, touch: boolean): void {
  const card = peekAt(target);
  if (card) {
    if (touch) showPeek(card, x, y);
    return;
  }
  hidePeek();
  const { k, anchor } = anchorAt(target);
  if (k >= 0) {
    if (anchor && stack[k + 1]?.anchor !== anchor) open(k + 1, anchor, x, y);
    else if (!anchor) closeFrom(k + 1);
    return;
  }
  if (anchor && stack[0]?.anchor === anchor) return;
  hide();
  if (touch && anchor) open(0, anchor, x, y);
}

const pointAt = (x: number, y: number): Element | null => (typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : lastTarget);

/** Put every tip away. */
export function hideTips(): void {
  cancelPending();
  closeFrom(0);
  hidePeek();
}
const hide = hideTips;

/** After the screen is rebuilt, show the tip for whatever now lies under the pointer, if none is up. */
export function refreshTip(): void {
  if (!last || last.touch || typeof document.elementFromPoint !== 'function') return;
  // A tip whose element was redrawn away, and that the pointer never went onto, gives way to the new one.
  if (stack[0] && !stack[0].held && !stack[0].anchor.isConnected) closeFrom(0);
  if (peek && !peek.anchor.isConnected) hidePeek();
  update(pointAt(last.x, last.y), last.x, last.y);
}

let installed = false;
export function installTips(): void {
  if (installed) return;
  installed = true;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    last = { x: e.clientX, y: e.clientY, touch: false };
    lastTarget = e.target as Element;
    update(e.target as Element, e.clientX, e.clientY);
  });
  document.addEventListener('pointerdown', (e) => {
    const touch = e.pointerType === 'touch';
    last = { x: e.clientX, y: e.clientY, touch };
    const target = e.target as Element;
    // A finger gets tips for things, not for the words on buttons it is about to press,
    // nor for a map space: a tap there opens the panel that lists what is on it.
    const pressed = touch && !target.closest('.tiplayer') && (!!target.closest('button[data-terms], [data-terms] button, button [data-kw]') || !!target.closest('#map [data-hex]'));
    press(pressed ? null : target, e.clientX, e.clientY, touch);
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
}
