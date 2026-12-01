/**
 * The building blocks of motion, shared by `animate.ts` (the step from one screen to the next) and
 * `cardmotion.ts` (cards travelling between the piles, the hand and the table). Everything here only draws:
 * short-lived pictures on a layer above the game, and Web Animations on elements already on screen.
 */

export const EASE = 'cubic-bezier(.2,.8,.3,1)';

export function run(el: Element, frames: Keyframe[], duration: number, delay = 0, easing = EASE): Animation | null {
  try { return el.animate(frames, { duration, delay, easing, fill: 'backwards' }); } catch { return null; }
}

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
      { transform: 'translate(-50%, -50%) scale(.4)', opacity: 1 },
      { transform: `translate(calc(-50% + ${(Math.cos(angle) * d).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * d).toFixed(1)}px)) scale(1)`, opacity: 1, offset: 0.6 },
      { transform: `translate(calc(-50% + ${(Math.cos(angle) * d * 1.25).toFixed(1)}px), calc(-50% + ${(Math.sin(angle) * d * 1.25 + 8).toFixed(1)}px)) scale(.3)`, opacity: 0 },
    ], 560, delay + (i % 3) * 25);
    el.style.setProperty('--spark', colour);
  }
}
