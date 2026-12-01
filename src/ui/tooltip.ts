import { GLOSSARY, kw } from './glossary';

/**
 * Hover help, in layers. Anything on the page can carry a tip:
 *   data-tip="id"   a prepared panel (see `tip`)
 *   data-kw="key"   one glossary term
 * A tip shows only what was pointed at. The game's terms inside it are highlighted; resting on one opens its
 * definition in a tip of its own beside the first, and so on, one layer per term followed.
 *
 * To be able to reach the words inside a tip, it locks: once it has been on screen a moment (a thin bar fills
 * along its foot), the pointer can leave what it belongs to and move onto it. A locked tip stays while the
 * pointer is on it, or on its way to it; moving anywhere else for a moment puts it away. A tip that has not
 * locked yet lets the pointer pass straight through, so sweeping across the map is as quick as ever.
 *
 * Elements marked `data-terms` have no tip of their own: their terms are highlighted where they are written.
 * A finger gets the same: a tap shows a tip, already locked, and a tap on a term in it opens the next.
 */

const registry = new Map<string, string>();
let counter = 0;
let last: { x: number; y: number; touch: boolean } | null = null;
/** What the pointer was last over, for when the page cannot be asked what lies at a point. */
let lastTarget: Element | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;

/** How long a tip takes to lock: the first one, and those opened from inside another. */
const LOCK_MS = [500, 300];
/** How long a locked tip waits for the pointer to arrive before it gives way. */
const GRACE_MS = 320;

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

interface Layer { anchor: Element; box: HTMLElement; html: string; locked: boolean; lockTimer: ReturnType<typeof setTimeout> | null }
const stack: Layer[] = [];
let pending: { level: number; timer: ReturnType<typeof setTimeout> } | null = null;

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
    if (l.lockTimer) clearTimeout(l.lockTimer);
    l.box.style.display = 'none';
    l.box.classList.remove('locked', 'locking');
  }
  if (pending && pending.level >= level) cancelPending();
}

function cancelPending(): void {
  if (pending) clearTimeout(pending.timer);
  pending = null;
}

function lock(l: Layer): void {
  if (l.lockTimer) clearTimeout(l.lockTimer);
  l.lockTimer = null;
  l.locked = true;
  l.box.classList.remove('locking');
  l.box.classList.add('locked');
}

function open(level: number, anchor: Element, x: number, y: number, touch: boolean): void {
  const html = contentFor(anchor);
  closeFrom(level);
  if (!html) return;
  const box = boxFor(level);
  if (box.dataset.html !== html) {
    box.innerHTML = html;
    box.dataset.html = html;
  }
  box.classList.remove('locked', 'locking');
  box.style.display = 'flex';
  const layer: Layer = { anchor, box, html, locked: false, lockTimer: null };
  stack.push(layer);
  place(level, anchor, x, y);
  if (touch) lock(layer);
  else {
    const ms = LOCK_MS[Math.min(level, 1)];
    box.style.setProperty('--lock', `${ms}ms`);
    // Restart the bar's fill.
    void box.offsetWidth;
    box.classList.add('locking');
    layer.lockTimer = setTimeout(() => lock(layer), ms);
  }
}

const clamp = (v: number, size: number, max: number) => Math.max(6, Math.min(max - size - 6, v));

/** Put a tip beside what it belongs to: the first beside the thing on the page, each later one beside the tip before. */
function place(level: number, anchor: Element, x: number, y: number): void {
  const el = stack[level].box;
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

/**
 * Work out which tips should be showing for the element under the pointer. `force` is set when a locked tip has
 * waited long enough for the pointer and should now give way.
 */
function update(target: Element | null, x: number, y: number, touch: boolean, force = false): void {
  // The deepest tip the pointer is on; -1 for the page itself.
  let k = -1;
  for (let i = stack.length - 1; i >= 0; i--) if (target && stack[i].box.contains(target)) { k = i; break; }
  const within = k >= 0 ? stack[k].box : null;
  let anchor = target?.closest(ANCHOR) ?? null;
  // On the page, only the page's own tips count; inside a tip, only that tip's terms.
  if (anchor && (within ? !within.contains(anchor) : anchor.closest('.tiplayer'))) anchor = null;
  if (anchor && !contentFor(anchor)) anchor = null;
  const next = stack[k + 1];
  if (next && anchor === next.anchor) {
    cancelPending();
    closeFrom(k + 2);
    return;
  }
  // A locked tip waits a moment for the pointer, which may be on its way across to it.
  if (next && next.locked && next.anchor.isConnected && !force && !touch) {
    closeFrom(k + 2);
    if (!pending || pending.level !== k + 1) {
      cancelPending();
      pending = { level: k + 1, timer: setTimeout(() => { pending = null; const p = last; if (p) update(pointAt(p.x, p.y), p.x, p.y, false, true); }, GRACE_MS) };
    }
    return;
  }
  cancelPending();
  closeFrom(k + 1);
  if (anchor) open(k + 1, anchor, x, y, touch);
}

const pointAt = (x: number, y: number): Element | null => (typeof document.elementFromPoint === 'function' ? document.elementFromPoint(x, y) : lastTarget);

function hide(): void {
  cancelPending();
  closeFrom(0);
}

/** After the screen is rebuilt, show the tip for whatever now lies under the pointer. */
export function refreshTip(): void {
  if (!last || last.touch || typeof document.elementFromPoint !== 'function') return;
  // A tip whose element has just been redrawn is opened again from the new one.
  if (stack[0] && !stack[0].anchor.isConnected && !stack[0].box.contains(pointAt(last.x, last.y))) closeFrom(0);
  update(pointAt(last.x, last.y), last.x, last.y, false);
}

let installed = false;
export function installTips(): void {
  if (installed) return;
  installed = true;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    last = { x: e.clientX, y: e.clientY, touch: false };
    lastTarget = e.target as Element;
    update(e.target as Element, e.clientX, e.clientY, false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    last = { x: e.clientX, y: e.clientY, touch: true };
    const target = e.target as Element;
    // A finger gets tips for things, not for the words on buttons it is about to press,
    // nor for a map space: a tap there opens the panel that lists what is on it.
    const inTip = !!target.closest('.tiplayer');
    const pressed = !inTip && (!!target.closest('button[data-terms], [data-terms] button, button [data-kw]') || !!target.closest('#map [data-hex]'));
    if (pressed) hide();
    else update(target, e.clientX, e.clientY, true);
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 8000);
  });
  document.documentElement.addEventListener('mouseleave', hide);
  document.addEventListener('scroll', (e) => { if (!(e.target as Element | null)?.closest?.('.tiplayer')) hide(); }, true);
}
