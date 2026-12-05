import { ENEMY } from '../engine';
import { enemyToken, GROUP_COLOR, iconSvg } from './art';
import { BACK, centre, countTo, floater, later, onScreen, run, spawn, sparks } from './fx';

/**
 * Enemies falling and places taken (G43). A defeated enemy's token cracks and shatters into shards in its group's
 * colour, with a flash and a short shake; the big ones (dragons, a city's defenders, Draconum) first rear up and
 * roar, and collapse more slowly. Several defeated together fall one after another. When the combat ends, the Fame
 * flies to the hero's Fame counter, which counts up as it arrives. A site conquered gets its Shield planted with a
 * thump and a ring of light; a monastery burnt goes up in flames.
 */

/** Dragons, city defenders and Draconum get the bigger moment. */
export const isBig = (enemyId: string): boolean => {
  const def = ENEMY[enemyId];
  return !!def && (def.group === 'draconum' || def.group === 'city' || /dragon/i.test(def.name));
};

/** Shake the map: lightly for a blow, harder for a roar. */
export function quake(strength: number, delay: number, ms = 320): void {
  const map = document.querySelector('.mapwrap');
  if (!map) return;
  const d = strength;
  run(map, [0, -d, d * 0.8, -d * 0.6, d * 0.4, -d * 0.2, 0].map((x, i) => ({ transform: `translate(${x}px, ${i % 2 ? d * 0.3 : 0}px)` })), ms, delay, 'linear');
}

/**
 * A token at (x, y), `size` pixels across, cracks and shatters. Returns when it is over. `face` is false for a
 * token that was face down.
 */
export function shatter(enemyId: string, x: number, y: number, size: number, delay: number, face = true): number {
  const def = ENEMY[enemyId];
  if (!def) return delay;
  const [fill, ink] = GROUP_COLOR[def.group];
  const big = isBig(enemyId);
  const roar = big ? 650 : 0;
  const crack = roar + 170;
  const token = `<svg class="tokpic" width="${size}" height="${size}" viewBox="-11 -11 22 22">${enemyToken(enemyId, 10, face, false)}` +
    '<path class="crack" d="M-2-10 1-4-3 0 2 3-1 7 1 10M1-4 6-3M-3 0-8 2M2 3 7 6" fill="none" stroke="#fff" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  // The token: (a roar,) a jolt as the blow cracks it, then it is gone and the shards fly.
  const frames: Keyframe[] = big
    ? [
      { transform: 'translate(-50%, -50%) scale(1)', filter: 'brightness(1)', opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(1.35) rotate(-6deg)', filter: 'brightness(1.3) drop-shadow(0 0 8px #ff4a2a)', opacity: 1, offset: 0.25 },
      { transform: 'translate(-50%, -50%) scale(1.3) rotate(5deg)', filter: 'brightness(1.3) drop-shadow(0 0 8px #ff4a2a)', opacity: 1, offset: 0.45 },
      { transform: 'translate(-50%, -50%) scale(1.1) rotate(0deg)', filter: 'brightness(2)', opacity: 1, offset: 0.72 },
      { transform: 'translate(-50%, -50%) scale(1.05) rotate(0deg)', filter: 'brightness(2.4)', opacity: 1, offset: 0.95 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', filter: 'brightness(2.4)', opacity: 0 },
    ]
    : [
      { transform: 'translate(-50%, -50%) scale(1)', filter: 'brightness(1)', opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(1.14) rotate(-5deg)', filter: 'brightness(2)', opacity: 1, offset: 0.5 },
      { transform: 'translate(-50%, -50%) scale(1.08) rotate(3deg)', filter: 'brightness(2.2)', opacity: 1, offset: 0.92 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', filter: 'brightness(2.2)', opacity: 0 },
    ];
  const held = spawn(token, 'crumble', x, y, frames, crack, delay, 'ease-out');
  // The crack shows as the blow lands (after the roar, for a big one).
  const line = held.querySelector('.crack');
  if (line) run(line, [{ opacity: 0 }, { opacity: 0, offset: roar / crack }, { opacity: 1, offset: Math.min(0.99, (roar + 40) / crack) }, { opacity: 1 }], crack, delay, 'linear');
  if (big) {
    // It rears up and roars: rings of red go out, and the map shakes.
    for (let i = 0; i < 2; i++) {
      spawn('', 'roar', x, y, [
        { transform: 'translate(-50%, -50%) scale(.4)', opacity: 0.9 },
        { transform: `translate(-50%, -50%) scale(${(size / 20 * 2.6).toFixed(2)})`, opacity: 0 },
      ], 520, delay + 80 + i * 220, 'ease-out');
    }
    quake(5, delay + 120, 520);
  }
  // A flash where it breaks, then the shards in its group's colour.
  const at = delay + crack;
  spawn('', 'boom', x, y, [
    { transform: 'translate(-50%, -50%) scale(.2)', opacity: 1 },
    { transform: `translate(-50%, -50%) scale(${(size / 24 * (big ? 2.6 : 1.8)).toFixed(2)})`, opacity: 0 },
  ], big ? 520 : 380, at, 'ease-out');
  const n = big ? 14 : 9;
  const fall = big ? 1100 : 760;
  for (let i = 0; i < n; i++) {
    const angle = (i / n) * Math.PI * 2 + (i % 3) * 0.3;
    const d = size * (big ? 0.9 : 0.75) * (0.7 + (i % 4) * 0.15);
    const ox = Math.cos(angle) * d;
    const oy = Math.sin(angle) * d;
    const s = (size / 22) * (0.8 + (i % 3) * 0.35);
    const shard = spawn('', 'shard', x, y, [
      { transform: 'translate(-50%, -50%) rotate(0deg) scale(1)', opacity: 1 },
      { transform: `translate(calc(-50% + ${ox.toFixed(1)}px), calc(-50% + ${(oy - size * 0.25).toFixed(1)}px)) rotate(${(i % 2 ? 1 : -1) * (160 + i * 25)}deg) scale(1)`, opacity: 1, offset: 0.45 },
      { transform: `translate(calc(-50% + ${(ox * 1.25).toFixed(1)}px), calc(-50% + ${(oy + size * 0.6).toFixed(1)}px)) rotate(${(i % 2 ? 1 : -1) * (300 + i * 30)}deg) scale(.6)`, opacity: 0 },
    ], fall, at, 'cubic-bezier(.2,.7,.5,1)');
    shard.style.setProperty('--fill', i % 3 === 2 ? ink : fill);
    shard.style.setProperty('--ink', ink);
    shard.style.width = `${(7 * s).toFixed(1)}px`;
    shard.style.height = `${(6 * s).toFixed(1)}px`;
    shard.style.clipPath = ['polygon(0 0,100% 30%,40% 100%)', 'polygon(20% 0,100% 60%,0 100%)', 'polygon(0 40%,70% 0,100% 100%)'][i % 3];
  }
  if (big) {
    // A cloud of dust where the great beast fell.
    for (let i = 0; i < 4; i++) {
      spawn('', 'grain puff', x + (i - 1.5) * size * 0.25, y + size * 0.3, [
        { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0.8 },
        { transform: `translate(calc(-50% + ${(i - 1.5) * 18}px), calc(-50% - 14px)) scale(2.2)`, opacity: 0 },
      ], 900, at + 100 + i * 60, 'ease-out').style.setProperty('--c', '#b9a58a');
    }
  }
  quake(big ? 4 : 2.5, at, big ? 380 : 240);
  // What it is worth, hanging where it fell until the combat ends.
  floater(`+${def.fame} ${iconSvg('fame', 13)}`, 'gold', x, y - size * 0.3, at + 120);
  return at + fall;
}

/**
 * The Fame of a combat goes to the hero: a star for each part of it flies from the fight to the Fame counter,
 * which counts up as they arrive. Returns how long it takes, or 0 when the counter is not on screen.
 */
export function fameFlight(from: [number, number], counter: HTMLElement | null, was: number, now: number, delay: number): number {
  const r = counter?.getBoundingClientRect();
  if (!counter || !onScreen(r) || now <= was) return 0;
  const gain = now - was;
  const stars = Math.min(6, gain);
  const [tx, ty] = centre(r);
  const ms = 640;
  for (let i = 0; i < stars; i++) {
    const at = delay + i * 140;
    const sx = from[0] + (i - (stars - 1) / 2) * 14;
    const el = spawn(`${iconSvg('fame', 20)}${i === 0 ? `<b>+${gain}</b>` : ''}`, 'famestar', 0, 0, [
      { transform: `translate(${sx}px, ${from[1]}px) translate(-50%, -50%) scale(.4)`, opacity: 0 },
      { transform: `translate(${sx}px, ${from[1] - 34}px) translate(-50%, -50%) scale(1.3)`, opacity: 1, offset: 0.25 },
      { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(.7)`, opacity: 1, offset: 0.92 },
      { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(.3)`, opacity: 0 },
    ], ms, at, 'cubic-bezier(.45,.05,.35,1)');
    el.style.zIndex = '3';
  }
  // The counter jumps as each star lands, and counts the Fame up.
  for (let i = 0; i < stars; i++) run(counter, [{ transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' }, { transform: 'scale(1.25)', boxShadow: '0 0 0 3px #ffd76a, 0 0 14px #ffd76a', offset: 0.35 }, { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' }], 300, delay + i * 140 + ms * 0.92);
  countTo(counter, was, now, delay + ms * 0.92, Math.max(40, (stars * 140) / gain));
  later(() => sparks(tx, ty, '#ffe08a', 0, 8, 22), delay + (stars - 1) * 140 + ms);
  return delay + (stars - 1) * 140 + ms + 200;
}

/** A Shield planted on a site taken: it drops, lands with a thump, and a ring of light goes out. */
export function plantShield(el: Element, inner: Element, delay: number): number {
  (inner as HTMLElement).style.transformBox = 'fill-box';
  (inner as HTMLElement).style.transformOrigin = '50% 100%';
  run(inner, [
    { transform: 'translateY(-40px) scale(1.6)', opacity: 0 },
    { transform: 'translateY(-40px) scale(1.6)', opacity: 1, offset: 0.25 },
    { transform: 'translateY(2px) scale(1.2, .75)', opacity: 1, offset: 0.62 },
    { transform: 'translateY(-4px) scale(.95, 1.08)', opacity: 1, offset: 0.8 },
    { transform: 'translateY(0) scale(1)', opacity: 1 },
  ], 760, delay, 'cubic-bezier(.55,0,.6,1)');
  later(() => {
    const r = el.getBoundingClientRect();
    if (!onScreen(r)) return;
    const x = r.left + r.width / 2;
    const y = r.bottom - 2;
    spawn('', 'lightring', x, y, [
      { transform: 'translate(-50%, -50%) scale(.2, .1)', opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(2.4, 1)', opacity: 0 },
    ], 760, 0, 'ease-out');
    sparks(x, y - r.height * 0.4, '#ffe08a', 80, 12, 40);
    quake(2, 0, 200);
  }, delay + 470);
  return delay + 1100;
}

/** Flames over a burnt monastery: tongues of fire rise and flicker, then smoke. */
export function flames(r: DOMRect, delay: number): number {
  if (!onScreen(r)) return 0;
  const [x, y] = centre(r);
  const w = r.width * 0.5;
  for (let i = 0; i < 14; i++) {
    const fx = x + ((i * 37) % 100 / 100 - 0.5) * w;
    const fy = y + ((i * 53) % 60 / 100) * w * 0.4;
    const s = 0.7 + (i % 4) * 0.2;
    const el = spawn('', 'flame', fx, fy, [
      { transform: 'translate(-50%, -50%) scale(.2, .3)', opacity: 0 },
      { transform: `translate(-50%, -80%) scale(${s}, ${s * 1.2})`, opacity: 1, offset: 0.3 },
      { transform: `translate(calc(-50% + ${(i % 2 ? 4 : -4)}px), -140%) scale(${s * 0.8}, ${s * 1.4})`, opacity: 0.9, offset: 0.6 },
      { transform: `translate(calc(-50% + ${(i % 2 ? -3 : 3)}px), -230%) scale(.3, .6)`, opacity: 0 },
    ], 700, delay + i * 90, 'ease-out');
    el.style.setProperty('--hot', i % 3 ? '#ff9a2a' : '#ffd84a');
  }
  for (let i = 0; i < 5; i++) {
    spawn('', 'grain puff', x + (i - 2) * w * 0.2, y - w * 0.2, [
      { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0.6 },
      { transform: `translate(calc(-50% + ${(i - 2) * 6}px), calc(-50% - ${40 + i * 6}px)) scale(2.4)`, opacity: 0 },
    ], 1300, delay + 600 + i * 140, 'ease-out').style.setProperty('--c', '#5a5048');
  }
  return delay + 14 * 90 + 700;
}

/** A Unit used for an ability: it lifts out of its row, glows, and gives the sign of what it does. */
export function unitAbility(el: Element, icon: string, delay: number): number {
  run(el, [
    { transform: 'translateY(0) scale(1)', filter: 'brightness(1)', zIndex: 3 },
    { transform: 'translateY(-10px) scale(1.12)', filter: 'brightness(1.4) drop-shadow(0 0 8px #ffe08a)', offset: 0.35 },
    { transform: 'translateY(-8px) scale(1.1) rotate(4deg)', filter: 'brightness(1.3) drop-shadow(0 0 8px #ffe08a)', offset: 0.6 },
    { transform: 'translateY(0) scale(1) rotate(0deg)', filter: 'brightness(1)' },
  ], 640, delay, BACK);
  const r = el.getBoundingClientRect();
  if (onScreen(r) && icon) {
    spawn(iconSvg(icon, 22), 'emblem', r.left + r.width / 2, r.top, [
      { transform: 'translate(-50%, 0) scale(.3)', opacity: 0 },
      { transform: 'translate(-50%, -80%) scale(1.2)', opacity: 1, offset: 0.4 },
      { transform: 'translate(-50%, -130%) scale(1)', opacity: 0 },
    ], 700, delay + 150, BACK);
  }
  return delay + 700;
}
