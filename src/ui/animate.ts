import { currentPlayerId, type Action, type GameState, type Player } from '../engine';
import { enemyToken, iconSvg } from './art';
import { cardFace } from './cards';
import { heroPortrait } from './figures';

/**
 * Motion. The screen is rebuilt from the game state after every action; this module makes the change
 * visible. It photographs the old screen (`capture`), and once the new one is drawn it compares the two
 * (`play`): numbers that changed bump and show their difference, new things arrive, things that are gone
 * leave, pieces slide, and each action gets its own flourish. It never changes the game, only how the
 * step from one state to the next looks, so the same code animates live play and replays.
 */

export interface Snapshot {
  /** Keyed elements: where they were and what state they showed. */
  keys: Map<string, { rect: DOMRect; state?: string; enemy?: string }>;
  /** Watched numbers by key. */
  nums: Map<string, number>;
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

export function capture(): Snapshot {
  const snap: Snapshot = { keys: new Map(), nums: new Map() };
  if (!canAnimate()) return snap;
  document.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => snap.keys.set(el.dataset.key!, { rect: el.getBoundingClientRect(), state: el.dataset.state, enemy: el.dataset.enemy }));
  document.querySelectorAll<HTMLElement>('[data-watch]').forEach((el) => snap.nums.set(el.dataset.watch!, Number(el.dataset.v)));
  return snap;
}

// ---------------------------------------------------------------- building blocks

const EASE = 'cubic-bezier(.2,.8,.3,1)';

function run(el: Element, frames: Keyframe[], duration: number, delay = 0, easing = EASE): Animation | null {
  try { return el.animate(frames, { duration, delay, easing, fill: 'backwards' }); } catch { return null; }
}

/** The layer that temporary effects are drawn on, above the game and below the tooltips. */
function layer(): HTMLElement {
  let el = document.getElementById('fx');
  if (!el) {
    el = document.createElement('div');
    el.id = 'fx';
    document.body.appendChild(el);
  }
  return el;
}

/** Add a short-lived element to the effects layer; it removes itself when its animation ends. */
function spawn(html: string, cls: string, x: number, y: number, frames: Keyframe[], duration: number, delay = 0): void {
  const el = document.createElement('div');
  el.className = `fxi ${cls}`;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  el.innerHTML = html;
  layer().appendChild(el);
  const a = run(el, frames, duration, delay);
  if (a) a.onfinish = () => el.remove();
  else el.remove();
}

const centre = (r: DOMRect): [number, number] => [r.left + r.width / 2, r.top + r.height / 2];
const onScreen = (r: DOMRect): boolean => r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;

function floater(text: string, cls: string, x: number, y: number, delay = 0): void {
  spawn(text, `floater ${cls}`, x, y, [
    { transform: 'translate(-50%, -30%) scale(.6)', opacity: 0 },
    { transform: 'translate(-50%, -90%) scale(1.1)', opacity: 1, offset: 0.18 },
    { transform: 'translate(-50%, -150%) scale(1)', opacity: 1, offset: 0.7 },
    { transform: 'translate(-50%, -220%) scale(1)', opacity: 0 },
  ], 1300, delay);
}

function bump(el: Element, good: boolean): void {
  run(el, [
    { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
    { transform: 'scale(1.28)', boxShadow: `0 0 0 3px ${good ? '#7fe08a' : '#ff7a6a'}`, offset: 0.3 },
    { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' },
  ], 520);
}

const pop = (el: Element, delay = 0, duration = 420): void => {
  run(el, [{ transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1.12)', opacity: 1, offset: 0.7 }, { transform: 'scale(1)', opacity: 1 }], duration, delay);
};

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

  // Things: arrivals, changes of state, and the hero's walk.
  let order = 0;
  const seen = new Set<string>();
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
        const dx = nx - ox;
        const dy = ny - oy;
        // Walk with a little hop.
        run(inner, [
          { transform: `translate(${-dx}px, ${-dy}px)` },
          { transform: `translate(${-dx / 2}px, ${-dy / 2 - 5}px)`, offset: 0.5 },
          { transform: 'translate(0px, 0px)' },
        ], 340, 0, 'ease-in-out');
        lasts(340);
      }
      return;
    }
    if (!old) {
      if (fresh) return;
      if (kind === 'hex') { run(inner, [{ transform: 'scale(.1) rotate(-40deg)', opacity: 0 }, { transform: 'scale(1.08) rotate(0deg)', opacity: 1, offset: 0.75 }, { transform: 'scale(1)', opacity: 1 }], 520, (order++ % 7) * 70); lasts(950); }
      else if (kind === 'tok' || kind === 'ruin') { pop(inner, 450 + (order++ % 7) * 60); lasts(900); }
      else if (kind === 'own') { pop(inner, 200, 600); const r = el.getBoundingClientRect(); if (onScreen(r)) floater('Conquered!', 'gold', ...centre(r), 300); lasts(700); }
      else if (kind === 'card') { run(el, [{ transform: 'translateY(60px) rotate(6deg)', opacity: 0 }, { transform: 'translateY(0) rotate(0)', opacity: 1 }], 380, (order++ % 8) * 80); lasts(500); }
      else if (kind === 'unit' || kind === 'skill' || kind === 'offer') { pop(el, 150); lasts(500); }
      else if (kind === 'combat') { run(el, [{ transform: 'translateX(40px)', opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], 350); }
      else if (kind === 'phase') { run(el, [{ transform: 'scale(1.5)', filter: 'brightness(1.6)' }, { transform: 'scale(1)', filter: 'brightness(1)' }], 450); }
      return;
    }
    if (old.state === el.dataset.state) return;
    if (kind === 'die') { run(el, [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(360deg) scale(1.5)', offset: 0.5 }, { transform: 'rotate(720deg) scale(1)' }], 600); lasts(400); }
    else if (kind === 'tok') { run(inner, [{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)', offset: 0.5 }, { transform: 'scaleX(1)' }], 500); lasts(500); }
    else if (kind === 'unit' || kind === 'skill') { run(el, [{ transform: 'scale(1)', filter: 'brightness(1)' }, { transform: 'scale(1.18)', filter: 'brightness(1.5)', offset: 0.4 }, { transform: 'scale(1)', filter: 'brightness(1)' }], 550); lasts(450); }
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
    ], 700);
    lasts(700);
  }

  // A card leaving the hand flies to the middle of the table, shows itself, and goes.
  if (step.cardId) {
    const from = (step.fromHand && 'handIndex' in action ? before.keys.get(`card-${action.handIndex}`)?.rect : null) ?? document.querySelector(`[data-key="portrait-${actor}"]`)?.getBoundingClientRect();
    const wrap = document.querySelector('.mapwrap')?.getBoundingClientRect();
    if (from && wrap && wrap.width) {
      const [fx, fy] = centre(from);
      const tx = wrap.left + wrap.width / 2;
      const ty = wrap.top + wrap.height * 0.62;
      const small = Math.max(0.2, Math.min(1, from.width / 236));
      const discard = action.type !== 'playCard';
      spawn(cardFace(step.cardId, { cls: 'big' }), 'flycard', 0, 0, [
        { transform: `translate(${fx}px, ${fy}px) translate(-50%, -50%) scale(${small})`, opacity: 0.9 },
        { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(.78) rotate(${discard ? -8 : 0}deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(${tx}px, ${ty}px) translate(-50%, -50%) scale(.78) rotate(${discard ? -8 : 0}deg)`, opacity: 1, offset: 0.78 },
        { transform: `translate(${tx}px, ${ty + (discard ? 60 : -40)}px) translate(-50%, -50%) scale(.6)`, opacity: 0 },
      ], 1150);
      lasts(650);
    }
  }

  // What happened to the hero, shown above the piece once the camera has settled.
  const notes: [string, string][] = [];
  if (now.fame > was.fame) notes.push([`+${now.fame - was.fame} Fame`, 'gold']);
  if (now.level > was.level) notes.push([`Level ${now.level}!`, 'gold']);
  if (now.reputation !== was.reputation) notes.push([`${now.reputation > was.reputation ? '+' : '−'}${Math.abs(now.reputation - was.reputation)} Reputation`, now.reputation > was.reputation ? 'good' : 'bad']);
  const hurt = woundsOf(now) - woundsOf(was);
  if (hurt > 0) notes.push([hurt > 1 ? `${hurt} Wounds` : 'Wound', 'bad']);
  if (hurt < 0) notes.push([`Healed ${-hurt}`, 'good']);
  const icon = emblemFor(step);
  if (notes.length || icon) {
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
  if (hurt > 0) {
    spawn('', 'flash', 0, 0, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], 520);
    const map = document.querySelector('.mapwrap');
    if (map) run(map, [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], 320, 0, 'linear');
  }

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
    if (b !== null && (a !== b || action.type === 'endTurn')) {
      const p = next.players[b];
      lasts(banner(`${heroPortrait(p.hero, step.colors[b], 34)} ${p.name}'s turn`, 'turn', 650, total > 600 ? 500 : 0));
    }
  }
  return Math.min(total, 1700);
}

/** A ribbon for moments outside the game's own steps, such as a replay beginning. */
export function announce(html: string, hold = 800): number {
  return canAnimate() ? banner(html, 'calm', hold) : 0;
}
