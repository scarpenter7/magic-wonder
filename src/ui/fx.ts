/**
 * The building blocks of motion, shared by `animate.ts` (the step from one screen to the next), `cardmotion.ts`
 * (cards travelling between the piles, the hand and the table), `journey.ts` (heroes on the move) and `defeat.ts`
 * (enemies falling, sites taken). Everything here only draws: short-lived pictures on a layer above the game, and
 * Web Animations on elements already on screen.
 *
 * Three things hold for every motion made here: it runs quicker on an AI hero's turn (`setTempo`), a click
 * anywhere finishes it at once (`skipAll`), and none of it is made when animations are off (the callers check).
 */

export const EASE = 'cubic-bezier(.2,.8,.3,1)';
/** Shoots a little past the end and settles back: for things that arrive. */
export const BACK = 'cubic-bezier(.34,1.56,.64,1)';
/** Draws back a little before going: for things that leave. */
export const WINDUP = 'cubic-bezier(.5,-0.45,.6,1)';

/** How long motion takes: 1 normally, less on an AI hero's turn so a game against the AI keeps moving. */
let tempo = 1;
export const setTempo = (t: number): void => { tempo = t; };
export const getTempo = (): number => tempo;

/** The motion made since the last skip, so a click can finish it all. */
const running = new Set<Animation>();
const pending = new Map<ReturnType<typeof setTimeout>, { fn: () => void; must: boolean }>();

export function run(el: Element, frames: Keyframe[], duration: number, delay = 0, easing = EASE): Animation | null {
  try {
    const a = el.animate(frames, { duration: duration * tempo, delay: delay * tempo, easing, fill: 'backwards' });
    if (a && typeof a.finish === 'function') {
      running.add(a);
      a.addEventListener?.('finish', () => running.delete(a));
      a.addEventListener?.('cancel', () => running.delete(a));
    }
    return a;
  } catch { return null; }
}

/**
 * Do something a little later, on the motion's own clock: quicker on the AI's turn. A skip drops it, unless it
 * `must` happen (putting a number right, say), in which case the skip does it at once.
 */
export function later(fn: () => void, ms: number, must = false): void {
  const t = setTimeout(() => { pending.delete(t); fn(); }, ms * tempo);
  pending.set(t, { fn, must });
}

/** Finish every motion now: pieces jump to where they are going and the effects layer is cleared. */
export function skipAll(): void {
  const due = [...pending.values()].filter((p) => p.must);
  for (const t of pending.keys()) clearTimeout(t);
  pending.clear();
  for (const p of due) { try { p.fn(); } catch { /* a page already gone */ } }
  for (const a of [...running]) { try { a.finish(); } catch { /* an animation that cannot finish is left */ } }
  running.clear();
  const fx = document.getElementById('fx');
  if (fx) fx.replaceChildren();
}

/** Whether anything is moving now that a click could finish. */
export const busy = (): boolean => running.size > 0 || pending.size > 0;

/** The layer that temporary effects are drawn on, above the game and below the tooltips. */
export function layer(): HTMLElement {
  let el = document.getElementById('fx');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fx';
    document.body.appendChild(el);
  }
  return el;
}

/** Add a short-lived element to the effects layer; it removes itself when its animation ends. */
export function spawn(html: string, cls: string, x: number, y: number, frames: Keyframe[], duration: number, delay = 0, easing = EASE): HTMLElement {
  const el = document.createElement('div');
  el.className = `fxi ${cls}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.innerHTML = html;
  layer().appendChild(el);
  const a = run(el, frames, duration, delay, easing);
  if (a) a.onfinish = () => el.remove();
  else el.remove();
  return el;
}

/**
 * Count a number shown in an element from one value to another, a step at a time: a pile filling as cards land
 * on it, Fame climbing as it arrives. Only the first number in the element's text changes.
 */
export function countTo(el: Element | null, from: number, to: number, start: number, step: number): void {
  if (!el || from === to) return;
  const text = [...el.childNodes].find((n) => n.nodeType === 3 && /-?\d+/.test(n.textContent ?? '')) ?? (el.querySelector('b') ?? null);
  if (!text) return;
  const set = (v: number) => { text.textContent = (text.textContent ?? '').replace(/-?\d+/, String(v)); };
  set(from);
  const dir = to > from ? 1 : -1;
  for (let v = from + dir, k = 0; dir > 0 ? v <= to : v >= to; v += dir, k++) {
    const value = v;
    later(() => set(value), start + k * step);
  }
  // Whatever happens, the right number is there in the end.
  later(() => set(to), start + Math.abs(to - from) * step + 20, true);
}

export const centre = (r: DOMRect): [number, number] => [r.left + r.width / 2, r.top + r.height / 2];
export const onScreen = (r: DOMRect | undefined | null): r is DOMRect => !!r && r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;

export function floater(text: string, cls: string, x: number, y: number, delay = 0): void {
  spawn(text, `floater ${cls}`, x, y, [
    { transform: 'translate(-50%, -30%) scale(.6)', opacity: 0 },
    { transform: 'translate(-50%, -90%) scale(1.1)', opacity: 1, offset: 0.18 },
    { transform: 'translate(-50%, -150%) scale(1)', opacity: 1, offset: 0.7 },
    { transform: 'translate(-50%, -220%) scale(1)', opacity: 0 },
  ], 1300, delay);
}

export function bump(el: Element, good: boolean, delay = 0): void {
  run(el, [
    { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
    { transform: 'scale(1.28)', boxShadow: `0 0 0 3px ${good ? '#7fe08a' : '#ff7a6a'}`, offset: 0.3 },
    { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
  ], 520, delay);
}

export const pop = (el: Element, delay = 0, duration = 420): void => {
  run(el, [{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], duration, delay);
};

/** Where the middle of the table is: the spot on the map where played cards are shown. */
export function tableSpot(): [number, number] | null {
  const wrap = document.querySelector('.mapwrap')?.getBoundingClientRect();
  return wrap && wrap.width ? [wrap.left + wrap.width / 2, wrap.top + wrap.height * 0.62] : null;
}

/** A small burst of sparks, for a card healed away, a mana payment landing, a prize won. */
export function sparks(x: number, y: number, colour: string, delay = 0, n = 8, spread = 34): void {
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 + (i % 2 ? 0.3 : 0);
    const d = spread * (0.7 + (i % 3) * 0.2);
    const el = spawn('', 'spark', x, y, [
      // Unseen until it starts, so a spark that waits its turn is not a dot on screen meanwhile.
      { transform: 'translate(-50%, -50%) scale(.4)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(.45)', opacity: 1, offset: 0.05 },
      { transform: `translate(calc(-50% + ${(Math.cos(angle) * d).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * d).toFixed(1)}px)) scale(1)`, opacity: 1, offset: 0.6 },
      { transform: `translate(calc(-50% + ${(Math.cos(angle) * d * 1.25).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * d * 1.25 + 8).toFixed(1)}px)) scale(.3)`, opacity: 0 },
    ], 560, delay + (i % 3) * 25);
    el.style.setProperty('--spark', colour);
  }
}
