import { currentPlayerId, type Action, type GameState, type Player } from '../engine';
import { enemyToken, iconSvg } from './art';
import { cardFace } from './cards';
import { cardMotion, manaMotion, type HandShot } from './cardmotion';
import { heroPortrait } from './figures';
import { bump, centre, floater, layer, onScreen, pop, run, spawn, sparks, tableSpot } from './fx';

/**
 * Motion. The screen is rebuilt from the game state after every action; this module makes the change
 * visible. It photographs the old screen (`capture`), and once the new one is drawn it compares the two
 * (`play`): numbers that changed bump and show their difference, new things arrive, things that are gone
 * leave, pieces slide, and each action gets its own flourish. It never changes the game, only how the
 * step from one state to the next looks, so the same code animates live play and replays.
 */

export interface Snapshot {
  /** Keyed elements: where they were, where within their row, and what state they showed. */
  keys: Map<string, { rect: DOMRect; rel?: [number, number]; state?: string; enemy?: string }>;
  /** Watched numbers by key, and where they were shown. */
  nums: Map<string, number>;
  numRects: Map<string, DOMRect>;
  /** The hand on screen, card by card, and the buttons of its piles. */
  hand: HandShot | null;
  piles: Map<string, DOMRect>;
}

export interface Step {
  prev: GameState;
  next: GameState;
  action: Action;
  /** The player who acted. */
  actor: number;
  /** The card involved, if the action used one from the hand. */
  cardId?: string;
  /** True when that card was visible in the hand on screen, so it can fly out of its place. */
  fromHand?: boolean;
  /** Colours of the players' pieces. */
  colors: string[];
  replay?: boolean;
  /** A step taken back: things go back where they were, without the fanfare. */
  undo?: boolean;
  /** Whether a hero's turn is announced by the screen itself ("Your turn", main.ts): then no ribbon here. */
  ownTurn?: (pid: number) => boolean;
}

let enabled = true;
try { enabled = localStorage.getItem('mw-animations') !== 'off'; } catch { /* storage may be unavailable */ }

export const animationsOn = (): boolean => enabled;
export function setAnimations(on: boolean): void {
  enabled = on;
  try { localStorage.setItem('mw-animations', on ? 'on' : 'off'); } catch { /* ignore */ }
}

/** Whether motion can and should be shown here. */
export function canAnimate(): boolean {
  if (!enabled || typeof document === 'undefined' || typeof document.body.animate !== 'function') return false;
  return !(typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
}

/** Kinds of keyed things that sit in a row, where a neighbour leaving makes the rest close up. */
const ROWS = new Set(['offer', 'unit']);

export function capture(): Snapshot {
  const snap: Snapshot = { keys: new Map(), nums: new Map(), numRects: new Map(), hand: null, piles: new Map() };
  if (!canAnimate()) return snap;
  document.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => {
    const key = el.dataset.key!;
    const rect = el.getBoundingClientRect();
    const row = ROWS.has(key.slice(0, key.indexOf('-'))) ? el.parentElement?.getBoundingClientRect() : undefined;
    snap.keys.set(key, { rect, rel: row ? [rect.left - row.left, rect.top - row.top] : undefined, state: el.dataset.state, enemy: el.dataset.enemy });
  });
  document.querySelectorAll<HTMLElement>('[data-watch]').forEach((el) => {
    snap.nums.set(el.dataset.watch!, Number(el.dataset.v));
    snap.numRects.set(el.dataset.watch!, el.getBoundingClientRect());
  });
  const hand = document.querySelector<HTMLElement>('.hand[data-handof]');
  if (hand) snap.hand = { pid: Number(hand.dataset.handof), cards: [...hand.querySelectorAll<HTMLElement>(':scope > [data-card]')].map((el) => ({ id: el.dataset.cardid!, rect: el.getBoundingClientRect() })) };
  document.querySelectorAll<HTMLElement>('.pilebtn[data-pile]').forEach((el) => snap.piles.set(el.dataset.pile!, el.getBoundingClientRect()));
  return snap;
}

// ---------------------------------------------------------------- building blocks

/** A wide ribbon across the map: whose turn, which round, a fight beginning. */
function banner(html: string, cls = '', hold = 900, delay = 0): number {
  const wrap = document.querySelector('.mapwrap')?.getBoundingClientRect();
  const x = wrap && wrap.width ? wrap.left + wrap.width / 2 : window.innerWidth / 2;
  const y = wrap && wrap.height ? wrap.top + wrap.height * 0.3 : window.innerHeight * 0.3;
  const total = hold + 500;
  spawn(html, `banner ${cls}`, x, y, [
    { transform: 'translate(-50%, -50%) translateX(-60px) scaleX(.6)', opacity: 0 },
    { transform: 'translate(-50%, -50%) translateX(0) scaleX(1)', opacity: 1, offset: 250 / total },
    { transform: 'translate(-50%, -50%) translateX(0) scaleX(1)', opacity: 1, offset: (250 + hold) / total },
    { transform: 'translate(-50%, -50%) translateX(60px) scaleX(.6)', opacity: 0 },
  ], total, delay);
  return total + delay;
}

// ---------------------------------------------------------------- characters in motion

/** Screen pixels per unit of the map's own coordinates; motion of things on the map is given in map units. */
function mapScale(): number {
  const svg = document.getElementById('map') as unknown as { getScreenCTM?: () => { a: number } | null } | null;
  const m = svg?.getScreenCTM ? svg.getScreenCTM() : null;
  return m && m.a > 0 ? m.a : 1;
}

function dust(x: number, y: number, delay = 0): void {
  for (const [dx, grow] of [[-9, 1.5], [0, 1.9], [9, 1.5]]) {
    spawn('', 'dust', x + dx, y, [
      { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0.75 },
      { transform: `translate(${dx * 1.4 - 11}px, -120%) scale(${grow})`, opacity: 0 },
    ], 460, delay);
  }
}

/** A hero walks from one space to the next: steps, a lean into the stride, swinging legs, and dust at both ends. */
function walk(el: Element, inner: Element, dx: number, dy: number, from: DOMRect | undefined): number {
  const ms = Math.round(Math.min(760, 400 + Math.hypot(dx, dy) * 1.6));
  const lean = Math.max(-8, Math.min(8, dx * 0.13));
  const at = (p: number, hop: number, tilt: number, squash = '1, 1') => `translate(${(-dx * (1 - p)).toFixed(1)}px, ${(-dy * (1 - p) - hop).toFixed(1)}px) rotate(${tilt.toFixed(1)}deg) scale(${squash})`;
  run(inner, [
    { transform: at(0, 0, 0) },
    { transform: at(0.22, 5, lean), offset: 0.2 },
    { transform: at(0.45, 0, lean), offset: 0.42 },
    { transform: at(0.7, 5, lean), offset: 0.64 },
    { transform: at(1, 0, 0, '1.1, .88'), offset: 0.86 },
    { transform: at(1, 1.5, 0, '.97, 1.04'), offset: 0.93 },
    { transform: at(1, 0, 0) },
  ], ms, 0, 'linear');
  // The drawn figures have parts of their own to move.
  inner.querySelectorAll('.leg').forEach((leg, i) => {
    const a = i % 2 ? -22 : 22;
    run(leg, [0, a, -a, a, -a, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms * 0.88, 0, 'ease-in-out');
  });
  inner.querySelectorAll('.wing').forEach((wing) => run(wing, [0, -16, 9, -16, 9, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms, 0, 'ease-in-out'));
  inner.querySelectorAll('.held').forEach((held) => run(held, [0, 5, -4, 5, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms, 0, 'ease-in-out'));
  if (from && onScreen(from)) dust(from.left + from.width / 2, from.bottom - 4);
  setTimeout(() => { const r = el.getBoundingClientRect(); if (onScreen(r)) dust(r.left + r.width / 2, r.bottom - 4); }, ms * 0.86);
  return ms;
}

const TINT: Record<string, string> = { fire: '#ffa24a', ice: '#9bdcff', coldFire: '#dba6ff', physical: '#fff6cf' };

/** The cut, or the burst, where an attack lands. */
function impact(x: number, y: number, colour: string, delay: number, ranged: boolean, mirror: boolean): void {
  const art = ranged
    ? `<svg width="70" height="70" viewBox="-35 -35 70 70"><path d="M0-30 6-8 28-12 10 2 22 24 0 12-22 24-10 2-28-12-6-8Z" fill="${colour}" stroke="#fff" stroke-width="2"/></svg>`
    : `<svg width="84" height="84" viewBox="-42 -42 84 84"><path d="M-34 22Q-6-40 34-22Q0-22-34 22Z" fill="${colour}" stroke="#fff" stroke-width="1.5"/><path d="M-26 30Q4-18 36-8" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/></svg>`;
  const flip = mirror ? ' scaleX(-1)' : '';
  spawn(art, 'hitfx', x, y, [
    { transform: `translate(-50%, -50%)${flip} scale(.25) rotate(-35deg)`, opacity: 0 },
    { transform: `translate(-50%, -50%)${flip} scale(1.05) rotate(0deg)`, opacity: 1, offset: 0.35 },
    { transform: `translate(-50%, -50%)${flip} scale(1.35) rotate(12deg)`, opacity: 0 },
  ], 380, delay);
}

/** A stand-in for an enemy that has no token on the map (a dungeon's monster, say), beside the hero for the length of a blow. */
function phantom(enemyId: string, x: number, y: number, size: number, ms: number, lunge: [number, number] | null): void {
  const frames: Keyframe[] = lunge
    ? [{ transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.2 },
      { transform: `translate(-50%, -50%) translate(${lunge[0]}px, ${lunge[1]}px) scale(1.1)`, opacity: 1, offset: 0.5 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.8 }, { transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }]
    : [{ transform: 'translate(-50%, -50%) scale(.6)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.2 },
      { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.75 }, { transform: 'translate(-50%, -50%) scale(.7)', opacity: 0 }];
  spawn(`<svg width="${size}" height="${size}" viewBox="-11 -11 22 22">${enemyToken(enemyId, 10, true, false)}</svg>`, 'phantom', x, y, frames, ms);
}

interface Blow { ms: number; hit: number }

/**
 * The hero attacks. In the attack phase they lunge at the enemy and swing what they hold; in the ranged phase
 * they loose something that flies there. Returns how long it takes and the moment the blow lands.
 */
function strike(step: Step, before: Snapshot): Blow | null {
  const { prev, action, actor } = step;
  if (action.type !== 'attack' || !prev.combat) return null;
  const el = document.querySelector(`#map [data-key="hero-${actor}"]`);
  const inner = el?.querySelector('.in');
  const r = el?.getBoundingClientRect();
  if (!el || !inner || !r || !onScreen(r)) return null;
  const ranged = prev.combat.phase === 'ranged';
  const pool = ranged ? { ...prev.combat.points.ranged } : prev.combat.points.melee;
  if (ranged) for (const [k, n] of Object.entries(prev.combat.points.siege)) pool[k as keyof typeof pool] += n;
  const colour = TINT[(['coldFire', 'fire', 'ice'] as const).find((k) => pool[k] > 0) ?? 'physical'];
  const hx = r.left + r.width / 2;
  const hy = r.top + r.height * 0.5;
  const k = mapScale();
  // Where each enemy struck stood on the old screen. One with no token on the map appears beside the hero.
  const used = new Set<string>();
  const spots = action.targets.map((i, n) => {
    const enemy = prev.combat!.enemies[i];
    const found = [...before.keys].find(([key, old]) => key.startsWith('tok-') && old.enemy === enemy.enemyId && !used.has(key) && onScreen(old.rect));
    if (found) { used.add(found[0]); return { x: found[1].rect.left + found[1].rect.width / 2, y: found[1].rect.top + found[1].rect.height / 2, key: found[0], id: enemy.enemyId }; }
    return { x: hx + r.height * 1.05, y: hy + (n - (action.targets.length - 1) / 2) * r.height * 0.6, key: null, id: enemy.enemyId };
  });
  if (!spots.length) return null;
  const main = spots[0];
  let vx = (main.x - hx) / k;
  let vy = (main.y - hy) / k;
  let len = Math.hypot(vx, vy);
  // An enemy on the hero's own space is struck with a short step to the side.
  if (len < 6) { vx = 1; vy = 0; len = 1; }
  const ux = vx / len;
  const uy = vy / len;
  const side = ux >= 0 ? 1 : -1;
  const ms = ranged ? 620 : 600;
  const hit = ranged ? 430 : 270;
  for (const s of spots) if (!s.key) phantom(s.id, s.x, s.y, r.height * 0.55, ms + 250, null);
  const held = inner.querySelector('.held:not(.off)') ?? inner.querySelector('.held');
  if (ranged) {
    // Draw back, loose, and let it fly.
    run(inner, [{ transform: 'translate(0px, 0px)' }, { transform: `translate(${(-ux * 4).toFixed(1)}px, ${(-uy * 4).toFixed(1)}px) rotate(${-side * 5}deg)`, offset: 0.2 }, { transform: `translate(${(ux * 3).toFixed(1)}px, ${(uy * 3).toFixed(1)}px)`, offset: 0.32 }, { transform: 'translate(0px, 0px)' }], ms * 0.7);
    if (held) run(held, [0, -side * 22, side * 28, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms * 0.7);
    spots.forEach((s, n) => {
      const angle = Math.atan2(s.y - hy, s.x - hx) * 180 / Math.PI;
      spawn('', 'bolt', 0, 0, [
        { transform: `translate(${hx}px, ${hy}px) translate(-50%, -50%) rotate(${angle}deg) scaleX(.4)`, opacity: 0 },
        { transform: `translate(${hx + (s.x - hx) * 0.12}px, ${hy + (s.y - hy) * 0.12}px) translate(-50%, -50%) rotate(${angle}deg) scaleX(1)`, opacity: 1, offset: 0.12 },
        { transform: `translate(${s.x}px, ${s.y}px) translate(-50%, -50%) rotate(${angle}deg) scaleX(1)`, opacity: 1 },
      ], 290, 130 + n * 40);
      const flyer = layer().lastElementChild as HTMLElement | null;
      if (flyer) flyer.style.setProperty('--bolt', colour);
    });
  } else {
    const reach = Math.min(len * 0.62, 30);
    const to = (f: number, tilt: number) => `translate(${(ux * reach * f).toFixed(1)}px, ${(uy * reach * f).toFixed(1)}px) rotate(${tilt.toFixed(1)}deg)`;
    run(inner, [
      { transform: to(0, 0) },
      { transform: to(-0.22, -side * 7), offset: 0.24 },
      { transform: to(1, side * 9), offset: 0.45 },
      { transform: to(0.92, side * 6), offset: 0.62 },
      { transform: to(0, 0) },
    ], ms, 0, 'ease-in-out');
    if (held) run(held, [{ transform: 'rotate(0deg)' }, { transform: `rotate(${-side * 38}deg)`, offset: 0.24 }, { transform: `rotate(${side * 82}deg)`, offset: 0.45 }, { transform: `rotate(${side * 70}deg)`, offset: 0.62 }, { transform: 'rotate(0deg)' }], ms, 0, 'ease-in-out');
    inner.querySelectorAll('.leg').forEach((leg, i) => run(leg, [0, i % 2 ? side * 16 : -side * 16, i % 2 ? -side * 20 : side * 20, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms, 0, 'ease-in-out'));
    inner.querySelectorAll('.wing').forEach((wing) => run(wing, [0, 12, -22, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), ms, 0, 'ease-in-out'));
  }
  spots.forEach((s, n) => {
    impact(s.x, s.y, colour, hit + n * 60, ranged, side < 0);
    // A token that survives the blow shudders under it.
    const token = s.key ? document.querySelector(`#map [data-key="${s.key}"] .in`) : null;
    if (token) run(token, [0, 4, -4, 3, -2, 0].map((d) => ({ transform: `translate(${d * side}px, 0px)` })), 300, hit + n * 60, 'linear');
  });
  return { ms, hit };
}

/**
 * Enemies attack the hero: each lunges from where it stands. A blocked one glances off a shield; one whose blow
 * lands knocks the hero back. Returns how long it takes and the moment of the first blow.
 */
function struck(step: Step, hurt: number): Blow | null {
  const { prev, next, action, actor } = step;
  const combat = prev.combat;
  if (!combat) return null;
  const blocked = action.type === 'block' && next.combat?.enemies[action.target]?.blocked && !combat.enemies[action.target].blocked;
  const attackers = blocked ? [action.target]
    : hurt > 0 ? combat.enemies.map((e, i) => i).filter((i) => { const e = combat.enemies[i]; return !e.defeated && !e.blocked && !e.dealt && !e.noAttack && (next.combat ? next.combat.enemies[i]?.dealt : true); }).slice(0, 3)
    : [];
  if (!attackers.length) return null;
  const el = document.querySelector(`#map [data-key="hero-${actor}"]`);
  const inner = el?.querySelector('.in');
  const r = el?.getBoundingClientRect();
  if (!el || !inner || !r || !onScreen(r)) return null;
  const hx = r.left + r.width / 2;
  const hy = r.top + r.height * 0.5;
  const k = mapScale();
  const used = new Set<Element>();
  const hit = 230;
  let side = 1;
  attackers.forEach((i, n) => {
    const enemy = combat.enemies[i];
    const id = enemy.summonedId ?? enemy.enemyId;
    const token = [...document.querySelectorAll(`#map [data-enemy="${enemy.enemyId}"]`)].find((t) => !used.has(t));
    const delay = n * 150;
    if (token) {
      used.add(token);
      const t = token.getBoundingClientRect();
      const vx = (hx - (t.left + t.width / 2)) / k;
      const vy = (hy - (t.top + t.height / 2)) / k;
      const len = Math.hypot(vx, vy) || 1;
      const reach = len < 6 ? 0 : Math.min(len * 0.6, 30);
      if (n === 0 && reach) side = vx >= 0 ? 1 : -1;
      const to = (f: number, s: number) => `translate(${(vx / len * reach * f).toFixed(1)}px, ${(vy / len * reach * f - (reach ? 0 : 7 * Math.max(0, f))).toFixed(1)}px) scale(${s})`;
      run(token.querySelector('.in') ?? token, [{ transform: to(0, 1) }, { transform: to(-0.15, 0.95), offset: 0.2 }, { transform: to(1, 1.15), offset: 0.5 }, { transform: to(blocked ? -0.3 : 0.5, 1), offset: 0.7 }, { transform: to(0, 1) }], 460, delay, 'ease-in-out');
    } else {
      // No token on the map: the enemy appears beside the hero for its blow.
      const x = hx + r.height * 1.05;
      const y = hy + (n - (attackers.length - 1) / 2) * r.height * 0.6;
      setTimeout(() => phantom(id, x, y, r.height * 0.55, 620, [(hx - x) * 0.6, (hy - y) * 0.6]), delay);
      if (n === 0) side = -1;
    }
    if (blocked) {
      spawn(iconSvg('block', 40), 'shieldfx', hx + side * -r.width * 0.25, hy, [
        { transform: 'translate(-50%, -50%) scale(.4)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.15)', opacity: 1, offset: 0.25 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%, -50%) scale(1.3)', opacity: 0 },
      ], 520, delay + hit - 110);
    } else {
      impact(hx, hy, '#ff7a6a', delay + hit, false, side > 0);
    }
  });
  // The hero braces behind the shield, or reels from the blow.
  const push = blocked ? 2.5 : 7;
  run(inner, [{ transform: 'translate(0px, 0px) rotate(0deg)' }, { transform: `translate(${side * push}px, 0px) rotate(${side * (blocked ? 3 : 11)}deg)`, offset: 0.3 }, { transform: `translate(${side * push * 0.4}px, 0px) rotate(${side * -3}deg)`, offset: 0.65 }, { transform: 'translate(0px, 0px) rotate(0deg)' }], 380, hit, 'ease-out');
  if (blocked) { const shield = inner.querySelector('.held.off') ?? inner.querySelector('.held'); if (shield) run(shield, [0, -side * 14, 0].map((deg) => ({ transform: `rotate(${deg}deg)` })), 380, hit - 80); }
  return { ms: hit + 400 + (attackers.length - 1) * 150, hit };
}

const woundsOf = (p: Player): number => [...p.hand, ...p.deck, ...p.discard].filter((c) => c === 'wound').length;

/** The symbol that rises from the hero for each kind of action. */
function emblemFor(step: Step): string {
  const a = step.action;
  switch (a.type) {
    case 'playCard': {
      const op = a.ops.find((o) => ['move', 'influence', 'attack', 'block', 'heal'].includes(o.op)) as { op: string; kind?: string } | undefined;
      return !op ? 'special' : op.op === 'attack' ? (op.kind === 'siege' ? 'siege' : op.kind === 'ranged' ? 'ranged' : 'attack') : op.op;
    }
    case 'attack': case 'challenge': case 'enterSite': case 'burnMonastery': return 'attack';
    case 'block': return 'block';
    case 'assignDamage': return 'wound';
    case 'buyHealing': case 'healUnit': return 'heal';
    case 'recruit': case 'useUnit': return 'unit';
    case 'buy': return 'influence';
    case 'plunder': case 'rest': case 'slowRecovery': case 'prepare': case 'rethink': return 'draw';
    case 'chooseCrystal': case 'harvest': case 'stealDie': case 'manaSearch': case 'meditate': case 'sparingPower': return 'mana';
    case 'useSkill': case 'chooseTactic': case 'rightMoment': case 'longNight': return 'special';
    case 'claim': return 'fame';
    case 'explore': return 'map';
    default: return '';
  }
}

/** A die rolled again: tossed up, tumbling, and landing. */
function tumble(el: Element, delay: number): void {
  run(el, [
    { transform: 'translateY(0) rotate(0deg) scale(1)' },
    { transform: 'translateY(-16px) rotate(200deg) scale(1.25)', offset: 0.4 },
    { transform: 'translateY(0) rotate(400deg) scale(.9)', offset: 0.75 },
    { transform: 'translateY(-3px) rotate(420deg) scale(1.05)', offset: 0.87 },
    { transform: 'translateY(0) rotate(360deg) scale(1)' },
  ], 720, delay, 'ease-out');
}

/** A Unit recruited from the offer travels from the offer to its new master's row. Returns false if it was not in the offer. */
function recruitFlight(el: HTMLElement, key: string, before: Snapshot, present: Set<string>): boolean {
  const id = /^unit-\d+-\d+-(.+)$/.exec(key)?.[1];
  if (!id) return false;
  const was = [...before.keys].find(([k]) => k.startsWith(`offer-${id}-`) && /-\d+$/.test(k) && k.slice(6).replace(/-\d+$/, '') === id && !present.has(k));
  const now = el.getBoundingClientRect();
  if (!was || !onScreen(was[1].rect) || !onScreen(now)) return false;
  const [ox, oy] = centre(was[1].rect);
  const [nx, ny] = centre(now);
  const s = was[1].rect.width / (now.width || 1);
  run(el, [
    { transform: `translate(${(ox - nx).toFixed(1)}px, ${(oy - ny).toFixed(1)}px) scale(${s.toFixed(2)})`, filter: 'brightness(1.6)', zIndex: 5 },
    { transform: `translate(${((ox - nx) / 2).toFixed(1)}px, ${((oy - ny) / 2 - 40).toFixed(1)}px) scale(1.2)`, filter: 'brightness(1.4)', offset: 0.5 },
    { transform: 'translate(0px, 0px) scale(1)', filter: 'brightness(1)' },
  ], 720, 100, 'cubic-bezier(.3,.7,.35,1)');
  sparks(nx, ny, '#ffe08a', 780, 8, 30);
  return true;
}

/** A Unit's state is `spent-wounds`. A blow makes it shudder red, healing glows green, using it tips it, readying it lifts it. */
function unitChange(el: HTMLElement, was: string, now: string): number {
  const [s0, w0] = was.split('-');
  const [s1, w1] = now.split('-');
  const r = el.getBoundingClientRect();
  const wounds = Number(w1) - Number(w0);
  if (wounds > 0) {
    run(el, [0, -6, 6, -5, 4, -2, 0].map((d, i, all) => ({ transform: `translateX(${d}px)`, boxShadow: i === 0 || i === all.length - 1 ? '0 0 0 0 transparent' : '0 0 0 3px #ff5a4a, 0 0 14px #ff5a4a' })), 520, 120, 'linear');
    if (onScreen(r)) floater('Wounded', 'bad', r.left + r.width / 2, r.top, 150);
    return 640;
  }
  if (wounds < 0) {
    run(el, [{ filter: 'brightness(1)', boxShadow: '0 0 0 0 transparent' }, { filter: 'brightness(1.5)', boxShadow: '0 0 0 3px #7fe08a, 0 0 16px #7fe08a', offset: 0.4 }, { filter: 'brightness(1)', boxShadow: '0 0 0 0 transparent' }], 700);
    if (onScreen(r)) { floater('Healed', 'good', r.left + r.width / 2, r.top); sparks(...centre(r), '#9dffb0', 150, 8, 28); }
    return 700;
  }
  if (s0 === 'false' && s1 === 'true') {
    run(el, [{ transform: 'rotate(0deg) translateY(0)', filter: 'brightness(1.5)' }, { transform: 'rotate(10deg) translateY(-6px)', filter: 'brightness(1.3)', offset: 0.35 }, { transform: 'rotate(0deg) translateY(0)', filter: 'brightness(1)' }], 520, 0, 'ease-in-out');
    return 520;
  }
  if (s0 === 'true' && s1 === 'false') {
    run(el, [{ transform: 'translateY(0) scale(1)', filter: 'brightness(1)' }, { transform: 'translateY(-8px) scale(1.08)', filter: 'brightness(1.5)', offset: 0.4 }, { transform: 'translateY(0) scale(1)', filter: 'brightness(1)' }], 560, 200);
    return 760;
  }
  return 0;
}

// ---------------------------------------------------------------- the step from one screen to the next

/**
 * Animate the change from the photographed screen to the one now showing.
 * Returns how long the main motion lasts, so the caller can wait before the next action.
 */
export function play(before: Snapshot, step: Step): number {
  if (!canAnimate()) return 0;
  const { prev, next, action, actor } = step;
  let total = 0;
  const lasts = (ms: number) => { total = Math.max(total, ms); };
  const fresh = before.keys.size === 0;
  if (fresh && before.nums.size === 0) return 0;
  const was = prev.players[actor];
  const now = next.players[actor];

  // Numbers: bump the ones that changed and show by how much.
  document.querySelectorAll<HTMLElement>('[data-watch]').forEach((el) => {
    const old = before.nums.get(el.dataset.watch!);
    const value = Number(el.dataset.v);
    if (Number.isNaN(value)) return;
    if (old === undefined) {
      // A number that was not on screen before, such as a first crystal of a colour.
      if (!fresh && el.dataset.pop && value > 0) { pop(el); const r = el.getBoundingClientRect(); if (onScreen(r)) floater(`+${value}`, 'good', r.left + r.width / 2, r.top); }
      return;
    }
    if (old === value) return;
    const up = value > old;
    const good = el.dataset.bad ? !up : up;
    bump(el, good);
    const r = el.getBoundingClientRect();
    if (onScreen(r)) floater(`${up ? '+' : '−'}${Math.abs(value - old)}`, good ? 'good' : 'bad', r.left + r.width / 2, r.top);
    lasts(450);
  });

  // Blows: the hero's on an enemy, or an enemy's on the hero. Everything that follows from one waits for it to land.
  const hurt = woundsOf(now) - woundsOf(was);
  const blow = step.undo ? null : strike(step, before) ?? struck(step, hurt);
  const landed = blow?.hit ?? 0;
  if (blow) lasts(blow.ms);

  // Cards: dealt, played, discarded, healed, won; and the mana that pays for them.
  const cards = cardMotion({ ...step, hand: before.hand, piles: before.piles, keys: before.keys, numRects: before.numRects, landed });
  lasts(cards.ms);
  if (!step.undo) lasts(manaMotion({ ...step, hand: before.hand, piles: before.piles, keys: before.keys, numRects: before.numRects, landed }, prev.source));
  const round = next.round !== prev.round;

  // Things: arrivals, changes of state, and the hero's walk.
  let order = 0;
  const seen = new Set<string>();
  const present = new Set([...document.querySelectorAll<HTMLElement>('[data-key]')].map((el) => el.dataset.key!));
  document.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => {
    const key = el.dataset.key!;
    seen.add(key);
    const kind = key.slice(0, key.indexOf('-'));
    const old = before.keys.get(key);
    const inner = el.querySelector('.in') ?? el;
    if (kind === 'hero') {
      const id = Number(key.slice(5));
      const a = prev.players[id];
      const b = next.players[id];
      if (a && old?.state && old.state !== el.dataset.state && (a.q !== b.q || a.r !== b.r)) {
        // The piece's place on the map, in map units, is kept as its state.
        const [ox, oy] = old.state.split(',').map(Number);
        const [nx, ny] = el.dataset.state!.split(',').map(Number);
        lasts(walk(el, inner, nx - ox, ny - oy, old.rect));
      }
      return;
    }
    if (!old) {
      if (fresh) return;
      if (kind === 'hex') { run(inner, [{ transform: 'scale(.1) rotate(-40deg)', opacity: 0 }, { transform: 'scale(1.08) rotate(0deg)', opacity: 1, offset: 0.75 }, { transform: 'scale(1)', opacity: 1 }], 520, (order++ % 7) * 70); lasts(950); }
      else if (kind === 'tok' || kind === 'ruin') { pop(inner, 450 + (order++ % 7) * 60); lasts(900); }
      else if (kind === 'own') { pop(inner, 200, 600); const r = el.getBoundingClientRect(); if (onScreen(r)) floater('Conquered!', 'gold', ...centre(r), 300); lasts(700); }
      else if (kind === 'card') { if (!cards.hand) { run(el, [{ transform: 'translateY(60px) rotate(6deg)', opacity: 0 }, { transform: 'translateY(0) rotate(0)', opacity: 1 }], 380, (order++ % 8) * 80); lasts(500); } }
      else if (kind === 'unit' && recruitFlight(el, key, before, present)) lasts(800);
      else if (kind === 'offer' && !step.undo) {
        // A new card or Unit is dealt into the offer from the right.
        run(el, [{ transform: 'translateX(46px) rotate(8deg)', opacity: 0 }, { transform: 'translateX(-3px) rotate(-1deg)', opacity: 1, offset: 0.75 }, { transform: 'translateX(0) rotate(0)', opacity: 1 }], 460, 350 + (order++ % 6) * 70);
        lasts(700);
      }
      else if (kind === 'unit' || kind === 'skill') {
        pop(el, 150, 520);
        const r = el.getBoundingClientRect();
        if (onScreen(r) && !step.undo) sparks(...centre(r), '#ffe08a', 300, 8, 30);
        lasts(600);
      }
      else if (kind === 'tac') {
        run(el, [{ transform: 'scale(2.2) rotate(-12deg)', opacity: 0, filter: 'brightness(2)' }, { transform: 'scale(.9) rotate(2deg)', opacity: 1, filter: 'brightness(1.5)', offset: 0.6 }, { transform: 'scale(1) rotate(0)', opacity: 1, filter: 'brightness(1)' }], 520);
        lasts(520);
      }
      else if (kind === 'combat') { run(el, [{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], 350); }
      else if (kind === 'phase') { run(el, [{ transform: 'scale(1.5)', filter: 'brightness(1.6)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], 450); }
      return;
    }
    // Things in a row slide up when a neighbour leaves it.
    if (old.rel && ROWS.has(kind)) {
      const row = el.parentElement?.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (row) {
        const dx = old.rel[0] - (r.left - row.left);
        const dy = old.rel[1] - (r.top - row.top);
        if (Math.abs(dx) > 2 || Math.abs(dy) > 2) { run(el, [{ transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` }, { transform: 'translate(0px, 0px)' }], 380, 120); lasts(500); }
      }
    }
    // A new Round rolls every die in the Source.
    if (kind === 'die' && round) { tumble(el, (order++ % 8) * 70); lasts(900); return; }
    if (old.state === el.dataset.state) return;
    if (kind === 'die') { run(el, [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(360deg) scale(1.5)', offset: 0.5 }, { transform: 'rotate(720deg) scale(1)' }], 600); lasts(400); }
    else if (kind === 'tok') { run(inner, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)', offset: 0.5 }, { transform: 'scaleX(1)' }], 500); lasts(500); }
    else if (kind === 'unit') lasts(unitChange(el, old.state ?? '', el.dataset.state ?? ''));
    else if (kind === 'skill') {
      // A Skill used is turned over; one that comes back for the new Round is turned face up again.
      const used = el.dataset.state === 'true';
      run(el, [{ transform: 'perspective(300px) rotateX(0deg)', filter: 'brightness(1)' }, { transform: 'perspective(300px) rotateX(90deg)', filter: `brightness(${used ? 1.8 : 1.2})`, offset: 0.45 }, { transform: 'perspective(300px) rotateX(0deg)', filter: 'brightness(1)' }], 520, 0, 'ease-in-out');
      const r = el.getBoundingClientRect();
      if (used && onScreen(r)) sparks(...centre(r), '#ffe08a', 200, 6, 22);
      lasts(520);
    }
    else if (kind === 'cmb') {
      const state = el.dataset.state ?? '';
      const colour = state === 'defeated' ? '#ff5a4a' : state === 'blocked' ? '#5aa8ff' : '#ffb04a';
      run(el, [{ backgroundColor: 'transparent', transform: 'translateX(0)' }, { backgroundColor: colour, transform: 'translateX(-6px)', offset: 0.2 }, { backgroundColor: colour, transform: 'translateX(6px)', offset: 0.4 }, { backgroundColor: 'transparent', transform: 'translateX(0)' }], 650);
      const r = el.getBoundingClientRect();
      if (state && onScreen(r)) floater(state === 'defeated' ? 'Defeated!' : state === 'blocked' ? 'Blocked' : state === 'damage dealt' ? 'Hit!' : state, state === 'blocked' ? 'good' : state === 'defeated' ? 'gold' : 'bad', r.left + r.width * 0.3, r.top + r.height / 2);
      lasts(650);
    }
  });

  // Departures: enemy tokens that left the map burst where they stood.
  for (const [key, old] of before.keys) {
    if (seen.has(key) || !key.startsWith('tok-') || !old.enemy || !onScreen(old.rect)) continue;
    const size = old.rect.width;
    spawn(`<svg width="${size}" height="${size}" viewBox="-11 -11 22 22">${enemyToken(old.enemy, 10, old.state !== 'down', false)}</svg><i class="slash"></i>`, 'ghost', old.rect.left, old.rect.top, [
      { transform: 'scale(1) rotate(0)', opacity: 1, filter: 'brightness(1)' },
      { transform: 'scale(1.25) rotate(-8deg)', opacity: 1, filter: 'brightness(2.2)', offset: 0.25 },
      { transform: 'scale(.3) rotate(40deg)', opacity: 0, filter: 'brightness(1)' },
    ], 700, landed);
    lasts(700 + landed);
  }

  // A card played flies from the hand to the middle of the table, shows itself, and goes. One that went straight to
  // the discard pile has already been shown on its way there.
  if (step.cardId && cards.playedFrom !== null && !step.undo) {
    const from = cards.playedFrom ?? document.querySelector(`[data-key="portrait-${actor}"]`)?.getBoundingClientRect();
    const to = tableSpot();
    if (from && to) {
      const [fx, fy] = centre(from);
      const [tx, ty] = to;
      const small = Math.max(0.2, Math.min(1, from.width / 236));
      const discard = action.type !== 'playCard';
      // An Artifact used for its strong effect is thrown away for good: it burns up instead of staying on the table.
      const burnt = action.type === 'playCard' && !next.players[actor].playArea.includes(step.cardId) && prev.players[actor].playArea.length === next.players[actor].playArea.length;
      const el = spawn(cardFace(step.cardId, { cls: 'big' }), `flycard${burnt ? ' burnt' : ''}`, 0, 0, [
        { transform: `translate(${fx}px, ${fy}px) translate(-50%, -50%) scale(${small})`, opacity: 0.9 },
        { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(.78) rotate(${discard ? -8 : 0}deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(.78) rotate(${discard ? -8 : 0}deg)`, opacity: 1, offset: 0.78 },
        { transform: `translate(${tx}px, ${ty + (discard ? 60 : -40)}px) translate(-50%, -50%) scale(.6)`, opacity: 0, ...(burnt ? { filter: 'sepia(1) brightness(.5)' } : {}) },
      ], 1150);
      if (burnt) { el.style.setProperty('--glow', '#ff9a3a'); sparks(tx, ty, '#ffb04a', 820, 12, 80); }
      lasts(650);
    }
  }

  // What happened to the hero, shown above the piece once the camera has settled.
  const notes: [string, string][] = [];
  if (now.fame > was.fame) notes.push([`+${now.fame - was.fame} Fame`, 'gold']);
  if (now.level > was.level) notes.push([`Level ${now.level}!`, 'gold']);
  if (now.reputation !== was.reputation) notes.push([`${now.reputation > was.reputation ? '+' : '−'}${Math.abs(now.reputation - was.reputation)} Reputation`, now.reputation > was.reputation ? 'good' : 'bad']);
  if (hurt > 0) notes.push([hurt > 1 ? `${hurt} Wounds` : 'Wound', 'bad']);
  if (hurt < 0) notes.push([`Healed ${-hurt}`, 'good']);
  const icon = emblemFor(step);
  if ((notes.length || icon) && !step.undo) {
    setTimeout(() => {
      const r = document.querySelector(`[data-key="hero-${actor}"]`)?.getBoundingClientRect();
      if (!r || !onScreen(r)) return;
      const x = r.left + r.width / 2;
      if (icon) {
        spawn(iconSvg(icon, 22), 'emblem', x, r.top, [
          { transform: 'translate(-50%, -20%) scale(.2)', opacity: 0 },
          { transform: 'translate(-50%, -110%) scale(1.15)', opacity: 1, offset: 0.3 },
          { transform: 'translate(-50%, -120%) scale(1)', opacity: 1, offset: 0.7 },
          { transform: 'translate(-50%, -170%) scale(.8)', opacity: 0 },
        ], 850);
      }
      notes.forEach(([text, cls], i) => floater(text, `${cls} large`, x, r.top - 8, 250 + i * 320));
    }, 350);
    lasts(notes.length ? 700 + notes.length * 250 : 500);
  }
  if (hurt > 0 && !step.undo) {
    spawn('', 'flash', 0, 0, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], 520, landed);
    const map = document.querySelector('.mapwrap');
    if (map) run(map, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], 320, landed, 'linear');
  }

  if (step.undo) return Math.min(total, 900);

  // Ribbons for the big moments.
  if (!prev.combat && next.combat) lasts(banner(`${iconSvg('attack', 26)} Combat!`, 'fight', 600));
  if (prev.combat && !next.combat) lasts(banner(prev.combat.enemies.every((e) => e.defeated) ? `${iconSvg('fame', 24)} Victory` : 'Combat over', 'calm', 600, 300));
  if (now.level > was.level) {
    const portrait = document.querySelector(`[data-key="portrait-${actor}"]`);
    if (portrait) run(portrait, [{ filter: 'drop-shadow(0 0 0 #ffe08a)', transform: 'scale(1)' }, { filter: 'drop-shadow(0 0 12px #ffe08a)', transform: 'scale(1.35)', offset: 0.4 }, { filter: 'drop-shadow(0 0 0 #ffe08a)', transform: 'scale(1)' }], 900);
  }
  if (next.round !== prev.round) {
    lasts(banner(`${iconSvg(next.time, 30)} Round ${next.round} · ${next.time === 'day' ? 'Day' : 'Night'}`, `round ${next.time}`, 1200));
    const map = document.querySelector('.mapwrap');
    if (map) run(map, [{ filter: 'brightness(.35)' }, { filter: 'brightness(1)' }], 900);
  } else if (!step.replay && next.phase === 'turns' && !next.endOfTurn) {
    const a = prev.phase === 'turns' ? currentPlayerId(prev) : null;
    const b = currentPlayerId(next);
    if (b !== null && (a !== b || action.type === 'endTurn' || action.type === 'finishTurn')) {
      const p = next.players[b];
      const wait = total > 600 ? 500 : 0;
      if (!step.ownTurn?.(b)) lasts(banner(`${heroPortrait(p.hero, step.colors[b], 34)} ${p.name}'s turn`, 'turn', 650, wait));
      // The hero whose turn it is gives a hop, so the eye finds them.
      const piece = document.querySelector(`#map [data-key="hero-${b}"] .in`);
      if (piece) run(piece, [{ transform: 'translateY(0) scale(1)' }, { transform: 'translateY(-9px) scale(1.12, .92)', offset: 0.3 }, { transform: 'translateY(0) scale(.94, 1.08)', offset: 0.6 }, { transform: 'translateY(-3px) scale(1)', offset: 0.8 }, { transform: 'translateY(0) scale(1)' }], 600, wait + 300, 'ease-out');
    }
  }
  return Math.min(total, 1700);
}

/** A ribbon for moments outside the game's own steps, such as a replay beginning. */
export function announce(html: string, hold = 800): number {
  return canAnimate() ? banner(html, 'calm', hold) : 0;
}

/**
 * The end of the game: the winner's figure drops in and bounces, the rows of the score table come in one by one,
 * and sparks fly.
 */
export function celebrate(): void {
  if (!canAnimate()) return;
  const hero = document.querySelector('.setup.wide > svg, .setup.wide > .standing, .setup.wide > :first-child');
  if (hero) run(hero, [{ transform: 'translateY(-120px) scale(.6)', opacity: 0 }, { transform: 'translateY(8px) scale(1.05, .95)', opacity: 1, offset: 0.55 }, { transform: 'translateY(-10px) scale(.98, 1.02)', offset: 0.75 }, { transform: 'translateY(0) scale(1)', opacity: 1 }], 900, 100, 'ease-out');
  const title = document.querySelector('.setup.wide h1');
  if (title) run(title, [{ transform: 'scale(.4)', opacity: 0, letterSpacing: '.4em' }, { transform: 'scale(1.08)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1, letterSpacing: 'normal' }], 700, 500);
  document.querySelectorAll('.setup.wide tr').forEach((row, i) => run(row, [{ transform: 'translateX(-40px)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], 420, 900 + i * 140));
  const first = document.querySelectorAll('.setup.wide tr')[1];
  if (first) run(first, [{ backgroundColor: 'transparent' }, { backgroundColor: '#ffd76a44', offset: 0.5 }, { backgroundColor: 'transparent' }], 1400, 900 + 140 + 400);
  const r = (title ?? hero)?.getBoundingClientRect();
  if (r && onScreen(r)) {
    const [x, y] = centre(r);
    for (let k = 0; k < 5; k++) sparks(x + (k - 2) * r.width * 0.2, y - 10 * (k % 2), ['#ffd76a', '#ff8a7a', '#9bdcff', '#8ff09a', '#dba6ff'][k], 700 + k * 180, 12, 70 + k * 6);
  }
}
