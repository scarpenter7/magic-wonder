import type { Action, GameState, Terrain } from '../engine';
import { BACK, centre, floater, later, onScreen, run, spawn, sparks } from './fx';

/**
 * Heroes on the move (G42). A step on foot is a bound from one space to the next: the hero crouches, turns toward
 * where it goes, leaps, and lands with a squash; footprints are left behind and fade; the ground answers the
 * terrain it lands on (a splash in a swamp or at a lake, a puff of snow on a mountain, leaves in a forest, sand in
 * the desert, pebbles on hills); and the Move it cost floats off the space. Flying is a swoop, Underground Travel a
 * dive into the ground and back up, Space Bending a blink. A space explored turns over as it is laid.
 */

/** Screen pixels per unit of the map's own coordinates. */
export function mapScale(): number {
  const svg = document.getElementById('map') as unknown as { getScreenCTM?: () => { a: number } | null } | null;
  const m = svg?.getScreenCTM ? svg.getScreenCTM() : null;
  return m && m.a > 0 ? m.a : 1;
}

// ---------------------------------------------------------------- the ground answers

type Touch = 'splash' | 'swamp' | 'snow' | 'leaves' | 'sand' | 'pebbles' | 'grass' | 'ash';
const TOUCH: Record<Terrain, Touch> = { lake: 'splash', swamp: 'swamp', mountain: 'snow', forest: 'leaves', desert: 'sand', hills: 'pebbles', plains: 'grass', wasteland: 'ash' };

/** Each set's own colours for what the ground throws up: the hand-drawn map is brighter, the painted one earthier. */
function palette(touch: Touch): string[] {
  const drawn = document.body.dataset.theme === 'drawn';
  switch (touch) {
    case 'splash': return drawn ? ['#bfe6ff', '#7cc4f5', '#ffffff'] : ['#a9d4ea', '#6aa6c4', '#e8f6ff'];
    case 'swamp': return drawn ? ['#9cc46a', '#6f9a4a', '#c8e0a0'] : ['#7f9a5a', '#566e3c', '#a9b98a'];
    case 'snow': return drawn ? ['#ffffff', '#e8f2ff', '#cfe0f5'] : ['#f4f6f8', '#dfe6ee', '#c4ccd6'];
    case 'leaves': return drawn ? ['#6cbf4a', '#a8d65a', '#e0a33a'] : ['#5b8a3a', '#8aa64a', '#b7853a'];
    case 'sand': return drawn ? ['#f3d58a', '#e2b866', '#fff0c0'] : ['#d9b77a', '#bf9a5e', '#ecd7a6'];
    case 'pebbles': return drawn ? ['#b9aa92', '#8f8270', '#d8ccb6'] : ['#9d917f', '#7a6f60', '#bdb2a0'];
    case 'grass': return drawn ? ['#e2d3a6', '#b9d985', '#cdb98a'] : ['#cbb88d', '#9fb070', '#b8a47a'];
    case 'ash': return drawn ? ['#8a8a8a', '#5e5e5e', '#b0a8a0'] : ['#7a726a', '#504a44', '#9a9088'];
  }
}

/** A handful of bits thrown up from the ground where a foot lands. `dir` is the way the hero was going (-1 left, 1 right). */
export function groundTouch(terrain: Terrain | undefined, x: number, y: number, delay: number, dir: number, size = 1): number {
  const touch = TOUCH[terrain ?? 'plains'] ?? 'grass';
  const colours = palette(touch);
  const bit = (cls: string, n: number, path: (i: number) => [number, number, number, number], ms: number, extra: (i: number) => Keyframe = () => ({})) => {
    for (let i = 0; i < n; i++) {
      const [ux, uy, ex, ey] = path(i);
      const el = spawn('', `grain ${cls}`, x, y, [
        { transform: 'translate(-50%, -50%) scale(.5)', opacity: 0.95, ...extra(i) },
        { transform: `translate(calc(-50% + ${(ux * size).toFixed(1)}px), calc(-50% + ${(uy * size).toFixed(1)}px)) scale(1) rotate(${i * 47}deg)`, opacity: 0.95, offset: 0.45 },
        { transform: `translate(calc(-50% + ${(ex * size).toFixed(1)}px), calc(-50% + ${(ey * size).toFixed(1)}px)) scale(.7) rotate(${i * 90}deg)`, opacity: 0 },
      ], ms, delay + (i % 3) * 30, 'cubic-bezier(.25,.7,.45,1)');
      el.style.setProperty('--c', colours[i % colours.length]);
    }
  };
  const spread = (i: number, n: number) => (i - (n - 1) / 2) / ((n - 1) / 2 || 1);
  switch (touch) {
    case 'splash': case 'swamp': {
      bit('drop', 7, (i) => { const s = spread(i, 7); return [s * 16 - dir * 4, -16 - (1 - Math.abs(s)) * 10, s * 26, 6]; }, 520);
      // A ring spreads on the water.
      const ring = spawn('', 'ripple', x, y + 2, [
        { transform: 'translate(-50%, -50%) scale(.2, .1)', opacity: 0.9 },
        { transform: `translate(-50%, -50%) scale(${1.6 * size}, ${0.6 * size})`, opacity: 0 },
      ], 700, delay, 'ease-out');
      ring.style.setProperty('--c', colours[0]);
      return delay + 700;
    }
    case 'snow':
      bit('puff', 6, (i) => { const s = spread(i, 6); return [s * 12, -10 - (i % 2) * 6, s * 20, -22]; }, 700);
      bit('flake', 4, (i) => { const s = spread(i, 4); return [s * 18, -18, s * 24 + dir * 6, -4]; }, 900);
      return delay + 900;
    case 'leaves':
      bit('leaf', 6, (i) => { const s = spread(i, 6); return [s * 14, -18 - (i % 2) * 8, s * 22 + dir * 10, 8]; }, 900, (i) => ({ borderRadius: i % 2 ? '0 100% 0 100%' : '100% 0 100% 0' }));
      return delay + 900;
    case 'sand':
      bit('grain', 8, (i) => { const s = spread(i, 8); return [-dir * 10 + s * 10, -5 - (i % 3) * 2, -dir * 26 + s * 18, -2]; }, 520);
      bit('puff', 3, (i) => [(i - 1) * 10 - dir * 6, -4, (i - 1) * 18 - dir * 14, -8], 640);
      return delay + 640;
    case 'pebbles':
      bit('pebble', 5, (i) => { const s = spread(i, 5); return [s * 12, -12 - (i % 2) * 5, s * 20, 2]; }, 560);
      return delay + 560;
    case 'ash':
      bit('puff', 4, (i) => [(i - 1.5) * 9, -6, (i - 1.5) * 16, -16], 700);
      return delay + 700;
    default:
      bit('puff', 3, (i) => [(i - 1) * 9 - dir * 3, -4, (i - 1) * 15 - dir * 8, -12], 480);
      bit('blade', 3, (i) => [(i - 1) * 7, -9, (i - 1) * 12, -4], 520);
      return delay + 520;
  }
}

// ---------------------------------------------------------------- footprints

interface Print { x: number; y: number; angle: number; born: number; snow: boolean }
const prints: Print[] = [];
const LIFE = 2600;

/** Leave footprints along a step, in the map's own units; they fade over a couple of seconds. */
function leavePrints(x0: number, y0: number, x1: number, y1: number, startIn: number, ms: number, snow: boolean): void {
  const now = performance.now();
  const angle = Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI + 90;
  const n = 4;
  for (let i = 0; i < n; i++) {
    const t = 0.18 + i * 0.2;
    const side = i % 2 ? 1 : -1;
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const px = -(y1 - y0) / len * 3 * side;
    const py = (x1 - x0) / len * 3 * side;
    prints.push({ x: x0 + (x1 - x0) * t + px, y: y0 + (y1 - y0) * t + py, angle, born: now + startIn + ms * t, snow });
  }
}

/**
 * Put the footprints still fading onto the map, which is drawn afresh after every action: under the pieces, in the
 * map's own units, so they stay on the ground when the view moves.
 */
export function drawTrail(): void {
  const now = performance.now();
  while (prints.length && now - prints[0].born > LIFE) prints.shift();
  const svg = document.getElementById('map');
  const hero = svg?.querySelector('[data-key^="hero-"]');
  svg?.querySelector('g.trail')?.remove();
  if (!svg || !hero?.parentNode || !prints.length) return;
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
  g.setAttribute('class', 'trail');
  g.setAttribute('pointer-events', 'none');
  hero.parentNode.insertBefore(g, hero);
  for (const p of prints) {
    const e = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
    e.setAttribute('rx', '2.2');
    e.setAttribute('ry', '3.6');
    e.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.angle.toFixed(0)})`);
    e.setAttribute('fill', p.snow ? '#7c8aa0' : '#2a1a0c');
    e.setAttribute('opacity', '0');
    g.appendChild(e);
    const age = now - p.born;
    const left = LIFE - Math.max(0, age);
    // Not set down yet: it appears when the foot does. Already there: it carries on fading from where it was.
    const start = Math.max(0, 1 - Math.max(0, age) / LIFE) * 0.7;
    try {
      e.animate([{ opacity: start }, { opacity: 0 }], { duration: left, delay: Math.max(0, -age), easing: 'ease-in', fill: 'backwards' });
    } catch { /* no animation here */ }
  }
}

// ---------------------------------------------------------------- the step itself

export interface Stride {
  el: Element;
  inner: Element;
  /** How far the piece moved, in map units. */
  dx: number;
  dy: number;
  /** Where it stood on the old screen. */
  from: DOMRect | undefined;
  /** Where it stood, in map units. */
  at: [number, number];
  prev: GameState;
  next: GameState;
  action: Action;
  pid: number;
}

const hexDistance = (aq: number, ar: number, bq: number, br: number): number => (Math.abs(aq - bq) + Math.abs(aq + ar - bq - br) + Math.abs(ar - br)) / 2;

/** Where the piece's feet are, below its own origin, in map units. */
function footOf(el: Element): number {
  try {
    const ctm = (el as SVGGraphicsElement).getScreenCTM?.();
    const r = el.getBoundingClientRect();
    // The map's picture is slid about behind its panel, and browsers differ on whether an element's own matrix counts
    // that, so the origin is found from where the whole picture lies.
    const svg = document.getElementById('map') as unknown as SVGSVGElement;
    const root = svg.getScreenCTM();
    if (ctm && root && r.height) return Math.max(2, (r.bottom - (svg.getBoundingClientRect().top - svg.viewBox.baseVal.y * root.a + ctm.f - root.f)) / mapScale() - 2);
  } catch { /* no layout */ }
  return 8;
}

/** The hero goes from one space to the next. Returns how long it takes. */
export function stride(s: Stride): number {
  const { el, inner, dx, dy, prev, next, action, pid } = s;
  const a = prev.players[pid];
  const b = next.players[pid];
  const there = next.hexes[`${b.q},${b.r}`]?.terrain;
  const here = prev.hexes[`${a.q},${a.r}`]?.terrain;
  const k = mapScale();
  const dir = dx < -0.5 ? -1 : 1;
  const flying = action.type === 'move' && !!action.fly;
  const underground = flying && !!a.flight?.avoid?.length;
  const bent = !flying && hexDistance(a.q, a.r, b.q, b.r) > 1;
  const r = el.getBoundingClientRect();
  const foot = footOf(el);
  let ms: number;
  if (underground) ms = dive(inner, dx, dy, s.from, r, there);
  else if (flying) ms = swoop(el, inner, dx, dy, s.from, r, there, dir);
  else if (bent) ms = blink(inner, dx, dy, s.from, r);
  else {
    ms = bound(inner, dx, dy, dir);
    leavePrints(s.at[0], s.at[1] + foot, s.at[0] + dx, s.at[1] + dy + foot, 0, ms, there === 'mountain' || here === 'mountain');
    // The ground answers at both ends: lightly as the hero pushes off, fully where they land.
    if (onScreen(s.from)) groundTouch(here, s.from.left + s.from.width / 2, s.from.bottom - 3, 60, dir, 0.6);
    later(() => { const now = el.getBoundingClientRect(); if (onScreen(now)) groundTouch(there, now.left + now.width / 2, now.bottom - 3, 0, dir, Math.max(1.1, Math.min(1.6, k / 2.5))); }, ms * 0.8);
  }
  // The Move it cost floats off the space.
  const cost = a.movePoints - b.movePoints;
  if (cost > 0) later(() => { const now = el.getBoundingClientRect(); if (onScreen(now)) floater(`−${cost} Move`, 'move', now.left + now.width / 2, now.top + now.height * 0.2); }, ms * 0.75);
  return ms;
}

/** A bound on foot: crouch, turn toward the way, leap, land with a squash, settle. */
function bound(inner: Element, dx: number, dy: number, dir: number): number {
  const dist = Math.hypot(dx, dy);
  const ms = Math.round(Math.min(640, 380 + dist * 1.4));
  const hop = 7 + Math.min(9, dist * 0.12);
  const lean = Math.max(-10, Math.min(10, dx * 0.16));
  const turn = dir * 22;
  const at = (p: number, up: number, tilt: number, sx: number, sy: number, rot = turn) =>
    // Turning toward the way it goes, drawn flat: a slight narrowing and a skew, since a map piece cannot turn in depth.
    `translate(${(-dx * (1 - p)).toFixed(1)}px, ${(-dy * (1 - p) - up).toFixed(1)}px) skewY(${(-rot / 22 * 5).toFixed(1)}deg) rotate(${tilt.toFixed(1)}deg) scale(${(sx * (1 - Math.abs(rot) / 22 * 0.08)).toFixed(3)}, ${sy})`;
  run(inner, [
    { transform: at(0, 0, 0, 1, 1, 0) },
    // Crouch and turn toward where it goes.
    { transform: at(0, -1, -lean * 0.4, 1.1, 0.86), offset: 0.14 },
    // Push off, stretched.
    { transform: at(0.12, hop * 0.55, lean, 0.92, 1.12), offset: 0.28 },
    { transform: at(0.5, hop, lean * 0.6, 1, 1), offset: 0.52 },
    { transform: at(0.86, hop * 0.4, lean * 0.2, 0.96, 1.06), offset: 0.72 },
    // Land with a squash, then settle facing forward again.
    { transform: at(1, -1, 0, 1.16, 0.84), offset: 0.82 },
    { transform: at(1, 1.2, 0, 0.97, 1.04, turn * 0.3), offset: 0.92 },
    { transform: at(1, 0, 0, 1, 1, 0) },
  ], ms, 0, 'linear');
  inner.querySelectorAll('.leg').forEach((leg, i) => {
    const a = i % 2 ? -26 : 26;
    run(leg, [0, -a * 0.4, a, -a, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms * 0.85, 0, 'ease-in-out');
  });
  inner.querySelectorAll('.wing').forEach((wing) => run(wing, [0, -20, 12, -16, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms, 0, 'ease-in-out'));
  inner.querySelectorAll('.held').forEach((held) => run(held, [0, -8, 10, -4, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms, 0, 'ease-in-out'));
  return ms;
}

/** Flight: up into the air, across, and down; wind streams past, and the shadow stays on the ground. */
function swoop(el: Element, inner: Element, dx: number, dy: number, from: DOMRect | undefined, to: DOMRect, terrain: Terrain | undefined, dir: number): number {
  const dist = Math.hypot(dx, dy);
  const ms = Math.round(Math.min(1100, 620 + dist * 1.2));
  const lift = 26 + Math.min(30, dist * 0.2);
  const at = (p: number, up: number, s: number, tilt: number) => `translate(${(-dx * (1 - p)).toFixed(1)}px, ${(-dy * (1 - p) - up).toFixed(1)}px) rotate(${tilt}deg) scale(${s})`;
  run(inner, [
    { transform: at(0, 0, 1, 0) },
    { transform: at(0, -2, 1.05, -dir * 4), offset: 0.08 },
    { transform: at(0.1, lift * 0.8, 1.18, dir * 10), offset: 0.3 },
    { transform: at(0.55, lift, 1.22, dir * 6), offset: 0.55 },
    { transform: at(0.92, lift * 0.35, 1.1, -dir * 4), offset: 0.82 },
    { transform: at(1, 0, 0.94, 0), offset: 0.93 },
    { transform: at(1, 0, 1, 0) },
  ], ms, 0, 'ease-in-out');
  // Streaks of wind along the way.
  if (from && onScreen(from)) {
    const [fx, fy] = centre(from);
    const [tx, ty] = centre(to);
    const angle = Math.atan2(ty - fy, tx - fx) * 180 / Math.PI;
    for (let i = 0; i < 5; i++) {
      const t = 0.15 + i * 0.16;
      const x = fx + (tx - fx) * t;
      const y = fy + (ty - fy) * t - 24 - (i % 2) * 10;
      spawn('', 'wind', x, y, [
        { transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(.2)`, opacity: 0 },
        { transform: `translate(-50%, -50%) rotate(${angle}deg) scaleX(1)`, opacity: 0.8, offset: 0.4 },
        { transform: `translate(-50%, -50%) translateX(${dir * 20}px) rotate(${angle}deg) scaleX(.6)`, opacity: 0 },
      ], 420, ms * t, 'ease-out');
    }
    groundTouch(undefined, fx, from.bottom - 3, 40, dir, 0.7);
  }
  later(() => { const now = el.getBoundingClientRect(); if (onScreen(now)) groundTouch(terrain, now.left + now.width / 2, now.bottom - 3, 0, dir, 1); }, ms * 0.9);
  return ms;
}

/** Underground Travel: sink into the ground in a burst of earth, and come up again at the far end. */
function dive(inner: Element, dx: number, dy: number, from: DOMRect | undefined, to: DOMRect, terrain: Terrain | undefined): number {
  const ms = 980;
  (inner as HTMLElement).style.transformBox = 'fill-box';
  (inner as HTMLElement).style.transformOrigin = '50% 100%';
  run(inner, [
    { transform: `translate(${-dx}px, ${-dy}px) scale(1, 1)`, opacity: 1 },
    { transform: `translate(${-dx}px, ${-dy - 2}px) scale(1.1, .9)`, opacity: 1, offset: 0.1 },
    { transform: `translate(${-dx}px, ${-dy + 4}px) scale(.6, 0)`, opacity: 0.6, offset: 0.36 },
    { transform: 'translate(0px, 4px) scale(.6, 0)', opacity: 0.6, offset: 0.58 },
    { transform: 'translate(0px, -3px) scale(.92, 1.15)', opacity: 1, offset: 0.82 },
    { transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 },
  ], ms, 0, 'ease-in-out');
  if (from && onScreen(from)) groundTouch('hills', from.left + from.width / 2, from.bottom - 4, ms * 0.28, 1, 1.2);
  if (onScreen(to)) groundTouch(terrain === 'mountain' ? 'mountain' : 'hills', to.left + to.width / 2, to.bottom - 4, ms * 0.62, -1, 1.3);
  return ms;
}

/** Space Bending: the hero folds away into a swirl and steps out of one two spaces off. */
function blink(inner: Element, dx: number, dy: number, from: DOMRect | undefined, to: DOMRect): number {
  const ms = 760;
  run(inner, [
    { transform: `translate(${-dx}px, ${-dy}px) scale(1) rotate(0deg)`, opacity: 1, filter: 'brightness(1)' },
    { transform: `translate(${-dx}px, ${-dy}px) scale(.1, 1.3) rotate(0deg)`, opacity: 0.2, filter: 'brightness(2.5)', offset: 0.4 },
    { transform: 'translate(0px, 0px) scale(.1, 1.3)', opacity: 0.2, filter: 'brightness(2.5)', offset: 0.5 },
    { transform: 'translate(0px, 0px) scale(1.1, .95)', opacity: 1, filter: 'brightness(1.4)', offset: 0.8 },
    { transform: 'translate(0px, 0px) scale(1)', opacity: 1, filter: 'brightness(1)' },
  ], ms, 0, 'ease-in-out');
  for (const [r, at] of [[from, 0.1], [to, 0.5]] as const) {
    if (!r || !onScreen(r)) continue;
    const [x, y] = centre(r);
    spawn('', 'swirl', x, y, [
      { transform: 'translate(-50%, -50%) scale(.2) rotate(0deg)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(180deg)', opacity: 0.95, offset: 0.5 },
      { transform: 'translate(-50%, -50%) scale(1.3) rotate(360deg)', opacity: 0 },
    ], 520, ms * at, 'ease-out');
    sparks(x, y, '#b79cff', ms * at + 200, 8, 26);
  }
  return ms;
}

// ---------------------------------------------------------------- land newly found

/** A space explored is laid face down and turned over as it lands, with a thump of dust. */
export function layTile(inner: Element, delay: number): number {
  (inner as HTMLElement).style.transformBox = 'fill-box';
  (inner as HTMLElement).style.transformOrigin = '50% 50%';
  run(inner, [
    { transform: 'translateY(-26px) scale(.7, .7) rotate(-14deg)', opacity: 0, filter: 'brightness(.25)' },
    { transform: 'translateY(-14px) scale(.02, .9) rotate(-6deg)', opacity: 1, filter: 'brightness(.25)', offset: 0.42 },
    { transform: 'translateY(-6px) scale(.02, .95) rotate(-2deg)', opacity: 1, filter: 'brightness(1.6)', offset: 0.5 },
    { transform: 'translateY(2px) scale(1.06, 1.06) rotate(0deg)', opacity: 1, filter: 'brightness(1.15)', offset: 0.82 },
    { transform: 'translateY(0) scale(1, 1) rotate(0deg)', opacity: 1, filter: 'brightness(1)' },
  ], 640, delay, 'ease-out');
  later(() => {
    const r = inner.getBoundingClientRect();
    if (!onScreen(r)) return;
    const [x, y] = centre(r);
    spawn('', 'dustring', x, y, [
      { transform: 'translate(-50%, -50%) scale(.5, .3)', opacity: 0.8 },
      { transform: 'translate(-50%, -50%) scale(1.25, .75)', opacity: 0 },
    ], 520, 0, 'ease-out').style.setProperty('--w', `${r.width.toFixed(0)}px`);
  }, delay + 520);
  return delay + 700;
}

/** A face-down token turned face up as a hero comes near: a flip, a flash, and a glint. */
export function revealToken(inner: Element, delay: number): number {
  (inner as HTMLElement).style.transformBox = 'fill-box';
  (inner as HTMLElement).style.transformOrigin = '50% 50%';
  run(inner, [
    { transform: 'scaleX(1) translateY(0)', filter: 'brightness(1)' },
    { transform: 'scaleX(0) translateY(-5px)', filter: 'brightness(2.2)', offset: 0.45 },
    { transform: 'scaleX(1.15) translateY(-3px)', filter: 'brightness(1.6)', offset: 0.7 },
    { transform: 'scaleX(1) translateY(0)', filter: 'brightness(1)' },
  ], 560, delay, BACK);
  later(() => { const r = inner.getBoundingClientRect(); if (onScreen(r)) sparks(...centre(r), '#fff3c4', 0, 6, r.width * 0.6); }, delay + 300);
  return delay + 560;
}
