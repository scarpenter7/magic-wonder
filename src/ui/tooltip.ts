import { REPUTATION_MODIFIER } from '../engine';
import { GLOSSARY, kw } from './glossary';
import { cutCards, wireCutCards } from './cardcut';

/**
 * The Reputation track (G53): its 15 places, -7 to +7, each with what it adds to Influence when dealing with locals
 * (✕: they refuse), the hero's place marked when given.
 */
export function reputationTrack(here?: number): string {
  const cells = REPUTATION_MODIFIER.map((m, i) => {
    const r = i - 7;
    const bonus = m === null ? '✕' : m > 0 ? `+${m}` : `${m}`;
    return `<span class="rc${r === here ? ' here' : ''}${m === null ? ' no' : m > 0 ? ' up' : m < 0 ? ' down' : ''}" title="Reputation ${r > 0 ? '+' : ''}${r}: ${m === null ? 'they refuse to deal' : `${bonus} Influence`}"><i>${r > 0 ? '+' : ''}${r}</i><b>${bonus}</b></span>`;
  }).join('');
  return `<div class="reptrack" aria-label="Reputation track"><span class="rlab"><i>Reputation</i><b>Influence</b></span>${cells}</div>`;
}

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
 * While the map is on screen, every tip is shown in a corner of the map panel: the bottom right one, unless the
 * thing explained lies under it. A definition followed from a tip stacks on that tip, and the word it explains
 * stays lit while it is up. Without the map (the first screen, the encyclopedia) a tip sits beside its thing.
 *
 * A card marked `data-peek` (a card in a pile being looked through, or offered as a reward) is only magnified while the
 * pointer is on it: the big card goes the moment the pointer leaves, and never stays. A card already shown at a
 * readable size (READABLE_CARD wide or more) is not magnified at all (G59).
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
const DWELL_MS = 220;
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

/** Tips that outlast a redraw of the page, for a layer that stands over it. */
const kept = new Map<string, string>();
/** Register a tip panel under a name of its own, which `resetTips` leaves alone. */
export function keepTip(name: string, html: string): string {
  kept.set(name, html);
  return `data-tip="${name}"`;
}

const ANCHOR = '[data-kw], [data-tip]';

/** What to show for an element that carries a tip, or null. */
/** A hero's help, for a portrait with nothing fuller round it (G96): set by the game, which knows the heroes' cards. */
let heroHelp: (hero: string) => string | null = () => null;
export function setHeroHelp(fn: (hero: string) => string | null): void { heroHelp = fn; }

function contentFor(anchor: Element): string | null {
  // While a panel of decisions is open, a card in hand is an answer to click: its help would open over the panel.
  if (document.body.classList.contains('panelopen') && anchor.closest('.tray .hand')) return null;
  // Its answers say what they do themselves (a card among them can still be read large).
  if (anchor.matches('.cardpanel .opt, .cardpanel .closedopt, .cardpanel .pfoot *')) return null;
  const key = anchor.getAttribute('data-kw');
  if (key && GLOSSARY[key]) return `<div class="tipbox term"><b>${GLOSSARY[key].name}</b>${kw(GLOSSARY[key].text, key)}${key === 'reputation' ? reputationTrack() : ''}</div>`;
  const hero = anchor.getAttribute('data-herotip');
  if (hero !== null && !anchor.matches(ANCHOR)) { const html = heroHelp(hero); return html ? `<div class="tipmain">${html}</div>` : null; }
  const id = anchor.getAttribute('data-tip');
  if (id !== null) {
    const html = registry.get(id) ?? kept.get(id);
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
  /** Set when the tip was put in a corner of the map panel: which one. */
  docked: Corner | null;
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
  cutCards(box);
  wireCutCards(box);
  const layer: Layer = { anchor, box, held: false, dist: Infinity, holdTimer: null, docked: null };
  stack.push(layer);
  if (anchor.hasAttribute('data-kw')) anchor.classList.add('tip-src');
  layer.docked = dock(level);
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

type Corner = 'br' | 'bl' | 'tr' | 'tl';

/** The map panel, whose corners the tips are shown in; null when it is not on screen or something covers it. */
function region(): Box | null {
  if (document.getElementById('encyclopedia')) return null;
  const r = document.querySelector('.mapwrap')?.getBoundingClientRect();
  if (!r || r.width < 260 || r.height < 160) return null;
  return { left: Math.max(0, r.left), top: Math.max(0, r.top), right: Math.min(window.innerWidth, r.right), bottom: Math.min(window.innerHeight, r.bottom) };
}

/**
 * Put a tip in a corner of the map panel. The first tip goes to the bottom right corner; only when the thing it
 * explains lies under that corner (or the open space panel does) is another corner used: bottom left, then the top
 * ones. A definition followed from a tip stacks on the tip it came from, away from the corner (above a tip at the
 * bottom); when the stack reaches the far edge of the map, a new column starts beside it. Tips already up never
 * move, so the word being pointed at stays under the pointer.
 */
function dock(level: number): Corner | null {
  const { box, anchor } = stack[level];
  const w = box.offsetWidth;
  const h = box.offsetHeight;
  const R = region();
  if (!R || !w || !h) return null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pad = 8;
  const gap = 8;
  const put = (left: number, top: number, corner: Corner): Corner => {
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    return corner;
  };
  const prev = level > 0 ? stack[level - 1] : null;
  if (!prev) {
    if (w > R.right - R.left - 2 * pad) return null;
    const avoid: Box[] = [anchor.getBoundingClientRect()];
    const panel = document.querySelector('.inspect');
    if (panel) avoid.push(panel.getBoundingClientRect());
    // Never over the button that does what a panel of decisions says.
    const foot = document.querySelector('.cardpanel .pfoot');
    if (foot) avoid.push(foot.getBoundingClientRect());
    const at = (corner: Corner): [number, number] => [
      corner[1] === 'r' ? R.right - pad - w : R.left + pad,
      // A tip taller than the map keeps its corner and runs past the far edge, as far as the window allows.
      corner[0] === 'b' ? Math.max(4, R.bottom - pad - h) : Math.min(R.top + pad, Math.max(4, vh - 4 - h)),
    ];
    for (const corner of ['br', 'bl', 'tr', 'tl'] as Corner[]) {
      const [left, top] = at(corner);
      if (!avoid.some((a) => a.right > a.left && overlaps(a, { left, top, right: left + w, bottom: top + h }))) return put(left, top, corner);
    }
    return put(...at('br'), 'br');
  }
  const corner = prev.docked;
  if (!corner) return null;
  const p = prev.box.getBoundingClientRect();
  const right = corner[1] === 'r';
  const bottom = corner[0] === 'b';
  // On the tip it came from, in the same column.
  const left = right ? p.right - w : p.left;
  const top = bottom ? p.top - gap - h : p.bottom + gap;
  if (left >= 4 && left + w <= vw - 4 && (bottom ? top >= Math.max(4, R.top + pad) : top + h <= Math.min(vh - 4, R.bottom - pad))) return put(left, top, corner);
  // No room left in the column: a new one beside every tip that is up, starting from the corner's edge again.
  const boxes = stack.slice(0, level).map((l) => l.box.getBoundingClientRect());
  const colLeft = right ? Math.min(...boxes.map((b) => b.left)) - gap - w : Math.max(...boxes.map((b) => b.right)) + gap;
  const colTop = bottom ? Math.max(4, R.bottom - pad - h) : Math.min(R.top + pad, Math.max(4, vh - 4 - h));
  if (colLeft >= 4 && colLeft + w <= vw - 4) return put(colLeft, colTop, corner);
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
  // Things in a field marked `data-tipclear` (the Skills of the hero view) keep their neighbours in sight: the tip
  // stands beside the whole field where there is room.
  const field = level === 0 ? anchor.closest('[data-tipclear]')?.getBoundingClientRect() : undefined;
  if (field && field.right + gap + w <= vw - 6) { left = field.right + gap; top = clamp(host.top, h, vh); }
  else if (field && field.left - gap - w >= 6) { left = field.left - gap - w; top = clamp(host.top, h, vh); }
  else if (level > 0) {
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

/**
 * A card shown at a size that can be read needs no magnified copy (G59): pointing at it lifts it (the stylesheet), and
 * its highlighted words explain themselves. Only a card drawn small gets the copy.
 */
export const READABLE_CARD = 100;
const readable = (a: Element): boolean => a.getBoundingClientRect().width >= READABLE_CARD;
const peekAt = (target: Element | null): Element | null => {
  const a = target?.closest('[data-peek]') ?? null;
  return a && !a.closest('.tiplayer') && !readable(a) && contentFor(a) ? a : null;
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
  cutCards(box);
  wireCutCards(box);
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
  // A hero's portrait explains itself (G96), unless something round it already has a fuller help.
  let anchor = target?.closest(ANCHOR) ?? target?.closest('[data-herotip]') ?? null;
  if (anchor && (within ? !within.contains(anchor) : anchor.closest('.tiplayer'))) anchor = null;
  if (anchor && !contentFor(anchor)) anchor = null;
  // A readable card that would only be magnified has no tip of its own.
  if (anchor?.hasAttribute('data-peek') && readable(anchor)) anchor = null;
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

/**
 * On the final score (Sam, 2026-12-06) a tip lies over the table it explains, with no map corner to stand in, so it
 * goes when the pointer moves away from both the thing explained and the tip. A moment's grace lets the pointer
 * cross to the tip, and lasts for as long as it keeps coming nearer. The hero view's tips go the same way.
 */
const AWAY_MS = 180;
const fleeting = (anchor: Element): boolean => !!anchor.closest('.setup.victory, .heroview');
let away: { timer: ReturnType<typeof setTimeout>; dist: number } | null = null;

function cancelAway(): void {
  if (away) clearTimeout(away.timer);
  away = null;
}

function leaving(x: number, y: number): void {
  if (away || !stack.length) return;
  const reach = (px: number, py: number): number => Math.min(...stack.map((l) => distance(l.box, px, py)));
  const arm = (dist: number): void => {
    away = {
      dist,
      timer: setTimeout(() => {
        away = null;
        if (!stack.length || !fleeting(stack[0].anchor)) return;
        const p = last;
        const here = p ? anchorAt(pointAt(p.x, p.y)) : null;
        // Back on the thing explained, or on a tip: it stays.
        if (p && here && (here.k >= 0 || here.anchor || stack.some((l) => inside(l.box, p.x, p.y)))) return;
        const d = p ? reach(p.x, p.y) : Infinity;
        if (d < dist - 2) return arm(d);
        hide();
      }, AWAY_MS),
    };
  };
  arm(reach(x, y));
}

/** A tip that was rested on stays put, except in the hero view, where the next Skill pointed at takes its place. `k`: the tip the pointer is on, if any. */
const stays = (l: Layer, k: number): boolean => l.held && !(k < 0 && !!l.anchor.closest('.heroview'));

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
  if (k >= 0 || anchor || stack.some((l) => inside(l.box, x, y))) cancelAway();
  else if (stack[0] && fleeting(stack[0].anchor)) leaving(x, y);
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
  if (stays(next, k)) return;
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
      if (here && here.anchor === anchor && stack[k + 1] && !stays(stack[k + 1], k)) open(k + 1, anchor, p!.x, p!.y);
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

/** Show an element's own tip as pointing at it does, for one reached with the keyboard. */
export function showTip(anchor: Element): void {
  if (stack[0]?.anchor === anchor) return;
  const r = anchor.getBoundingClientRect();
  open(0, anchor, r.left + r.width / 2, r.top + r.height / 2);
}

/** Put every tip away. */
export function hideTips(): void {
  cancelPending();
  cancelAway();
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
