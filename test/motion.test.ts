// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, ENEMY, type Action, type GameState } from '../src/engine';
import { capture, celebrate, ENDSCENE_MS, play, rolled } from '../src/ui/animate';
import { ROLL_MS } from '../src/ui/dice';
import { playToTable, tableCards } from '../src/ui/cardmotion';
import { fameFlight, flames, isBig, plantShield, shatter, unitAbility } from '../src/ui/defeat';
import { countTo, later, setTempo, skipAll, spawn } from '../src/ui/fx';
import { drawTrail, groundTouch, layTile, stride } from '../src/ui/journey';

/**
 * Motion for G41 to G44, checked without a browser. jsdom has no animation engine and lays nothing out, so every
 * element gets a place on screen and a stand-in records each animation asked for, with its timing. What is checked
 * is what is set going and when: shards in a group's colour, a card held up and settled in its place, the right
 * kind of journey for each kind of move, Fame counted up as it arrives, and every motion quicker on the AI's turn
 * and finished by a click.
 */

interface Asked { el: Element; frames: Keyframe[]; duration: number; delay: number; finished: boolean }
let asked: Asked[] = [];
const realRect = Element.prototype.getBoundingClientRect;

beforeEach(() => {
  asked = [];
  vi.useFakeTimers();
  (Element.prototype as any).animate = function (this: Element, frames: Keyframe[], o: KeyframeAnimationOptions) {
    const rec: Asked = { el: this, frames, duration: Number(o?.duration ?? 0), delay: Number(o?.delay ?? 0), finished: false };
    asked.push(rec);
    return { finish() { rec.finished = true; }, addEventListener() { /* no events here */ } };
  };
  Element.prototype.getBoundingClientRect = () => ({ left: 100, top: 100, right: 160, bottom: 160, width: 60, height: 60, x: 100, y: 100, toJSON: () => ({}) }) as DOMRect;
});
afterEach(() => {
  skipAll();
  setTempo(1);
  vi.useRealTimers();
  delete (Element.prototype as any).animate;
  Element.prototype.getBoundingClientRect = realRect;
  document.body.innerHTML = '';
});

const game = (): GameState => createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Arythea', controller: 'ai' }] });
const fx = (cls: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`#fx .${cls}`)];

describe('G43: a defeat with weight', () => {
  it('cracks a token and breaks it into shards of its group colour, with its Fame hanging where it fell', () => {
    const orc = Object.values(ENEMY).find((e) => e.group === 'orc')!;
    const end = shatter(orc.id, 200, 200, 40, 100);
    expect(fx('crumble').length).toBe(1);
    expect(fx('shard').length).toBe(9);
    expect(fx('shard')[0].style.getPropertyValue('--fill')).toBe('#8cc653');
    expect(fx('roar').length).toBe(0);
    expect(fx('floater')[0].textContent).toContain(`+${orc.fame}`);
    expect(end).toBeGreaterThan(800);
  });

  it('gives the big foes a roar first and a slower fall', () => {
    const dragon = Object.values(ENEMY).find((e) => e.group === 'draconum')!;
    expect(isBig(dragon.id)).toBe(true);
    const small = shatter(Object.values(ENEMY).find((e) => e.group === 'orc')!.id, 0, 0, 40, 0);
    document.getElementById('fx')!.replaceChildren();
    const big = shatter(dragon.id, 0, 0, 40, 0);
    expect(fx('roar').length).toBe(2);
    expect(fx('shard').length).toBe(14);
    expect(big).toBeGreaterThan(small + 500);
  });

  it('flies the Fame of a combat to the counter, which counts up as it arrives', () => {
    document.body.innerHTML = '<span class="chip" data-watch="p0-fame" data-v="7">7/8</span>';
    const counter = document.querySelector<HTMLElement>('[data-watch]')!;
    const ms = fameFlight([50, 50], counter, 3, 7, 0);
    expect(fx('famestar').length).toBe(4);
    expect(fx('famestar')[0].textContent).toContain('+4');
    expect(counter.textContent).toBe('3/8');
    vi.advanceTimersByTime(ms);
    expect(counter.textContent).toBe('7/8');
  });

  it('plants a Shield with a thump and a ring of light, and burns a monastery in flames', () => {
    document.body.innerHTML = '<svg id="map"><g data-key="own-0,0-0"><g class="in"></g></g></svg><div class="mapwrap"></div>';
    const own = document.querySelector('[data-key]')!;
    plantShield(own, own.querySelector('.in')!, 100);
    vi.advanceTimersByTime(600);
    expect(fx('lightring').length).toBe(1);
    flames(document.body.getBoundingClientRect(), 0);
    expect(fx('flame').length).toBe(14);
  });

  it('lifts a Unit that uses an ability and shows what it does', () => {
    document.body.innerHTML = '<div data-key="unit-0-0-peasants"></div>';
    unitAbility(document.querySelector('[data-key]')!, 'attack', 0);
    expect(fx('emblem').length).toBe(1);
  });
});

describe('G42: livelier hero movement', () => {
  function journey(action: Action, setup: (s: GameState) => void = () => {}) {
    const prev = game();
    const p = prev.players[0];
    setup(prev);
    const next = structuredClone(prev);
    const q = next.players[0];
    if (action.type === 'move') { q.q = action.q; q.r = action.r; q.movePoints = p.movePoints - 2; }
    document.body.innerHTML = `<svg id="map"><g data-key="hero-0"><g class="in"><g class="leg"></g><g class="leg"></g></g></g></svg>`;
    const el = document.querySelector('[data-key="hero-0"]')!;
    const ms = stride({ el, inner: el.querySelector('.in')!, dx: 30, dy: 20, from: el.getBoundingClientRect(), at: [0, 0], prev, next, action, pid: 0 });
    return { ms, inner: el.querySelector('.in')! };
  }

  it('bounds on foot: a crouch, a leap, a landing, swinging legs, footprints, the ground answering and the cost floating off', () => {
    const prev = game();
    const p = prev.players[0];
    p.movePoints = 4;
    const hex = Object.values(prev.hexes).find((h) => h.terrain === 'forest' && (h.q !== p.q || h.r !== p.r))!;
    const { ms, inner } = journey({ type: 'move', q: hex.q, r: hex.r }, (s) => { s.players[0].movePoints = 4; });
    const bound = asked.find((a) => a.el === inner)!;
    expect(bound.frames.length).toBe(8);
    expect(String(bound.frames[1].transform)).toContain('scale(');
    expect(asked.filter((a) => a.el.matches('.leg')).length).toBe(2);
    vi.advanceTimersByTime(ms);
    expect(fx('leaf').length).toBeGreaterThan(0);
    expect(fx('floater').some((f) => f.textContent === '−2 Move')).toBe(true);
    // Footprints go onto the map itself, under the pieces.
    drawTrail();
    expect(document.querySelectorAll('#map g.trail ellipse').length).toBeGreaterThan(0);
  });

  it('swoops through the air on a flight, dives underground for Underground Travel, and blinks for Space Bending', () => {
    const fly = journey({ type: 'move', q: 1, r: 0, fly: true }, (s) => { s.players[0].flight = { max: 5, cost: 'perSpace' }; });
    expect(fx('wind').length).toBe(5);
    expect(fly.ms).toBeGreaterThan(600);
    document.getElementById('fx')!.replaceChildren();
    asked = [];
    const dive = journey({ type: 'move', q: 1, r: 0, fly: true }, (s) => { s.players[0].flight = { max: 3, cost: 'free', avoid: ['swamp', 'lake'] }; });
    expect(String(asked.find((a) => a.el === dive.inner)!.frames[2].transform)).toContain('scale(.6, 0)');
    document.getElementById('fx')!.replaceChildren();
    journey({ type: 'move', q: 2, r: 0 });
    expect(fx('swirl').length).toBe(2);
  });

  it('answers each terrain in its own way', () => {
    const kinds: [Parameters<typeof groundTouch>[0], string][] = [['lake', 'drop'], ['swamp', 'drop'], ['mountain', 'flake'], ['forest', 'leaf'], ['desert', 'grain'], ['hills', 'pebble'], ['plains', 'blade']];
    for (const [terrain, cls] of kinds) {
      document.getElementById('fx')?.replaceChildren();
      groundTouch(terrain, 0, 0, 0, 1);
      expect(fx(cls).length, terrain).toBeGreaterThan(0);
    }
    expect(fx('ripple').length).toBe(0);
    groundTouch('lake', 0, 0, 0, 1);
    expect(fx('ripple').length).toBe(1);
  });

  it('turns a newly explored tile over as it is laid', () => {
    document.body.innerHTML = '<svg><g class="in"></g></svg>';
    layTile(document.querySelector('.in')!, 0);
    const lay = asked[0];
    expect(String(lay.frames[1].transform)).toContain('scale(.02');
    vi.advanceTimersByTime(600);
    expect(fx('dustring').length).toBe(1);
  });
});

describe('G41: playing a card is a moment', () => {
  it('lays the cards in play out on the table, sideways ones turned', () => {
    document.body.innerHTML = tableCards(['march', 'rage'], [false, true], () => '');
    expect(document.querySelectorAll('.tcard').length).toBe(2);
    expect(document.querySelector('[data-key="table-1"]')!.className).toContain('side');
    expect(document.querySelector<HTMLElement>('[data-key="table-1"]')!.dataset.state).toBe('rage:side');
  });

  it('lifts the card, holds it up with the half used glowing, and settles it in its place on the table', () => {
    const s = game();
    const card = s.players[0].hand[0];
    s.players[0].playArea.push(card);
    document.body.innerHTML = `<div class="mapwrap"></div>${tableCards(s.players[0].playArea, [false], () => '')}`;
    const ms = playToTable({ action: { type: 'playCard', handIndex: 0, mode: 'strong', ops: [{ op: 'move', amount: 4 } as never] }, next: s, actor: 0, cardId: card }, document.body.getBoundingClientRect());
    expect(ms).toBeLessThanOrEqual(1000);
    expect(document.querySelector('#fx .played .fx.strong.lit')).not.toBeNull();
    const flight = asked.find((a) => a.el.matches('.played'))!;
    expect(flight.frames.length).toBe(6);
    // The card in its place appears as the one flying there lands.
    const slot = asked.find((a) => a.el.matches('[data-key="table-0"]'))!;
    expect(slot.delay).toBeGreaterThan(800);
    // Move leaves footprints toward the hero.
    expect(fx('print').length).toBe(7);
  });

  it('turns a sideways card sideways, and gives each effect its own flourish', () => {
    const s = game();
    const card = s.players[0].hand[0];
    s.players[0].playArea.push(card);
    document.body.innerHTML = `<div class="mapwrap"></div>${tableCards(s.players[0].playArea, [true], () => '')}`;
    playToTable({ action: { type: 'playCard', handIndex: 0, mode: 'sidewaysBlock', ops: [] }, next: s, actor: 0, cardId: card }, document.body.getBoundingClientRect());
    const flight = asked.find((a) => a.el.matches('.played'))!;
    expect(String(flight.frames[3].transform)).toContain('rotate(90deg)');
    expect(fx('shieldfx').length).toBe(1);
    expect(fx('shimmer').length).toBe(1);
  });
});

describe('G44: everything quicker on the AI turn, and finished by a click', () => {
  it('runs quicker at a faster tempo', () => {
    spawn('', 'x', 0, 0, [{ opacity: 0 }, { opacity: 1 }], 1000, 200);
    setTempo(0.65);
    spawn('', 'x', 0, 0, [{ opacity: 0 }, { opacity: 1 }], 1000, 200);
    expect(asked.map((a) => [a.duration, a.delay])).toEqual([[1000, 200], [650, 130]]);
  });

  it('finishes everything at once on a skip, and still puts the numbers right', () => {
    document.body.innerHTML = '<b>2</b>';
    const b = document.querySelector('b')!;
    countTo(b, 2, 6, 100, 100);
    let ran = false;
    later(() => { ran = true; }, 500);
    spawn('', 'x', 0, 0, [{ opacity: 0 }, { opacity: 1 }], 1000);
    expect(b.textContent).toBe('2');
    skipAll();
    expect(asked.every((a) => a.finished)).toBe(true);
    expect(document.getElementById('fx')!.children.length).toBe(0);
    expect(b.textContent).toBe('6');
    vi.advanceTimersByTime(1000);
    expect(ran).toBe(false);
  });
});

describe('G44: the big moments', () => {
  /** Play one step on a small screen: the map, a hero, and the numbers named. */
  function step(prev: GameState, next: GameState, screen: string, action: Action = { type: 'endPhase' }): number {
    document.body.innerHTML = screen;
    const snap = capture();
    document.body.innerHTML = screen.replace(/data-v="(\d+)" data-new="(\d+)"/g, 'data-v="$2"');
    return play(snap, { prev, next, action, actor: 0, colors: ['#c33', '#33c'] });
  }
  const base = '<div class="mapwrap"><svg id="map"><g data-key="hero-0" data-state="0,0"><g class="in"></g></g></svg></div><span data-watch="x" data-v="1" data-new="1">1</span>';

  it('plays a fanfare for a level reached', () => {
    const prev = game();
    const next = structuredClone(prev);
    next.players[0].level = 2;
    step(prev, next, base);
    expect(fx('banner.levelup').length).toBe(1);
    expect(fx('rays').length).toBe(1);
  });

  it('sweeps dusk across the map when Day turns to Night', () => {
    const prev = game();
    const next = structuredClone(prev);
    next.round = 2;
    next.time = 'night';
    step(prev, next, base);
    expect(fx('sweep.night').length).toBe(1);
  });

  it('flies a gem into the place of a crystal gained', () => {
    const prev = game();
    const next = structuredClone(prev);
    next.players[0].crystals.blue = 1;
    step(prev, next, `${base}<span data-watch="tc0-blue" data-v="0" data-new="1" data-pop="1">1</span>`);
    expect(fx('gem').length).toBe(1);
    expect(fx('gem')[0].style.getPropertyValue('--mana')).not.toBe('');
  });

  it('sets a monastery burnt in flames', () => {
    const prev = game();
    const next = structuredClone(prev);
    const k = Object.keys(next.hexes)[0];
    next.hexes[k].burned = true;
    step(prev, next, base.replace('</svg>', `<g data-key="hex-${k}"><g class="in"></g></g></svg>`));
    expect(fx('flame').length).toBeGreaterThan(0);
  });
});

describe('The end of the game: Victory or Defeat, then the scores (Sam, 2026-12-06)', () => {
  const endScreen = (): void => {
    document.body.innerHTML = '<div id="app"><div class="setup wide victory"><svg></svg><h1>Sam wins</h1><table><tr><th>Hero</th></tr><tr><td>Sam</td></tr><tr><td>Bot</td></tr></table></div></div>';
  };
  const later = (el: Element | null) => asked.filter((a) => a.el === el);

  it('shows Victory for two seconds before the scores come in, with fireworks and then confetti', () => {
    endScreen();
    celebrate({ won: true, figure: '<svg class="fig"></svg>', colour: '#3b86d4', line: 'Sam wins with 40 points' });
    const scene = document.querySelector<HTMLElement>('#fx .endscene.won')!;
    expect(scene).not.toBeNull();
    expect(scene.querySelector('.esword')!.textContent).toBe('Victory');
    expect(scene.querySelector('.esline')!.textContent).toBe('Sam wins with 40 points');
    expect(scene.querySelector('.esfig svg.fig')).not.toBeNull();
    // The scene lasts two seconds and fades at its end.
    const whole = later(scene)[0];
    expect(whole.duration).toBe(ENDSCENE_MS);
    expect(whole.frames[whole.frames.length - 1].opacity).toBe(0);
    // The scores wait for it: the box, the title and every row start after it.
    expect(Math.min(...later(document.querySelector('.setup.wide')).map((a) => a.delay))).toBeGreaterThanOrEqual(ENDSCENE_MS - 200);
    expect(later(document.querySelector('.setup.wide h1'))[0].delay).toBeGreaterThanOrEqual(ENDSCENE_MS);
    for (const row of document.querySelectorAll('.setup.wide tr')) expect(later(row)[0].delay).toBeGreaterThanOrEqual(ENDSCENE_MS);
    // Fireworks in the scene; confetti only as the scores come in.
    expect(fx('firework').length).toBeGreaterThan(0);
    expect(fx('confetti').length).toBe(0);
    vi.advanceTimersByTime(ENDSCENE_MS);
    expect(fx('confetti').length).toBeGreaterThan(20);
  });

  it('shows Defeat with the hero greying and ash falling, and no confetti afterwards', () => {
    endScreen();
    celebrate({ won: false, figure: '<svg class="fig"></svg>', colour: '#d9432f', line: 'Bot wins with 44 points' });
    const scene = document.querySelector<HTMLElement>('#fx .endscene.lost')!;
    expect(scene.querySelector('.esword')!.textContent).toBe('Defeat');
    const fig = later(scene.querySelector('.esfig'))[0];
    expect(String(fig.frames[fig.frames.length - 1].filter)).toContain('grayscale');
    expect(fx('ash').length).toBeGreaterThan(10);
    expect(fx('firework').length).toBe(0);
    vi.advanceTimersByTime(ENDSCENE_MS + 3000);
    expect(fx('confetti').length).toBe(0);
  });

  it('goes straight to the scores on a click', () => {
    endScreen();
    celebrate({ won: true, figure: '<svg></svg>', colour: '#3b86d4', line: '' });
    skipAll();
    expect(document.querySelector('#fx .endscene')).toBeNull();
    expect(asked.filter((a) => a.el.closest('.setup.wide')).every((a) => a.finished)).toBe(true);
  });
});

describe('A Source die rolled (Sam, 2026-12-07)', () => {
  const source = (states: string[]) => `<div class="source">${states.map((st, i) => `<span data-key="die-${i}" data-state="${st}"><svg></svg></span>`).join('')}</div>`;
  function roll(before: string[], after: string[], round = false, undo = false): number {
    const prev = game();
    const next = structuredClone(prev);
    if (round) next.round = prev.round + 1;
    document.body.innerHTML = source(before);
    const snap = capture();
    document.body.innerHTML = source(after);
    return play(snap, { prev, next, action: { type: 'endTurn' } as Action, actor: 0, colors: ['#c33', '#33c'], undo });
  }

  it('knows a roll from a die taken', () => {
    expect(rolled('red-true', 'blue-false', false)).toBe(true); // used, back in the Source at the turn's end
    expect(rolled('red-true', 'red-false', false)).toBe(true); // rolled the same colour again
    expect(rolled('red-false', 'gold-false', false)).toBe(true); // re-rolled by an effect
    expect(rolled('red-false', 'red-true', false)).toBe(false); // taken
    expect(rolled('red-false', 'red-false', false)).toBe(false);
    expect(rolled('red-false', 'red-false', true)).toBe(true); // a new Round rolls them all
  });

  it('throws a used die as a cube for three seconds, landing on its new colour, back in the Source', () => {
    // The step lasts the whole roll, so the next hero waits for the die to land.
    const ms = roll(['red-true', 'green-false'], ['blue-false', 'green-false']);
    expect(ms).toBe(ROLL_MS);
    expect(ROLL_MS).toBe(3000);
    const cubes = fx('droll');
    expect(cubes.length).toBe(1);
    // Six faces, the new colour in front, so it settles facing the player.
    const sides = cubes[0].querySelectorAll('.dside');
    expect(sides.length).toBe(6);
    expect(new Set([...sides].map((d) => d.querySelector('[data-die]')?.getAttribute('data-die') ?? d.innerHTML)).size).toBe(6);
    const tumble = asked.find((a) => a.el.classList.contains('dcube'))!;
    expect(String(tumble.frames[tumble.frames.length - 1].transform)).toBe('rotateX(1440deg) rotateY(1080deg) rotateZ(360deg)');
    // The cube's path and spin take the whole three seconds; the die in the Source stays hidden until it lands back.
    expect(asked.find((a) => a.el === cubes[0])!.duration).toBe(3000);
    const onDie = asked.filter((a) => a.el === document.querySelector('[data-key="die-0"]'));
    const hidden = onDie.find((a) => a.frames[0].opacity === 0)!;
    expect(hidden.duration).toBe(3000);
    expect(hidden.frames[0].opacity).toBe(0);
    expect(fx('dshadow').length).toBe(1);
    // The die not rolled does not move.
    expect(asked.some((a) => a.el === document.querySelector('[data-key="die-1"]'))).toBe(false);
  });

  it('rolls every die at a new Round, all done within three seconds', () => {
    roll(['red-false', 'green-false', 'gold-true', 'white-false'], ['blue-false', 'green-false', 'black-false', 'red-false'], true);
    const cubes = fx('droll');
    expect(cubes.length).toBe(4);
    for (const c of cubes) { const a = asked.find((x) => x.el === c)!; expect(a.delay + a.duration).toBeLessThanOrEqual(ROLL_MS); }
    expect(new Set(cubes.map((c) => asked.find((x) => x.el === c)!.delay)).size).toBe(4);
  });

  it('only spins a die taken, and rolls nothing on an undo', () => {
    roll(['red-false'], ['red-true']);
    expect(fx('droll').length).toBe(0);
    roll(['red-true'], ['blue-false'], false, true);
    expect(fx('droll').length).toBe(0);
  });

  it('is finished at once by a click', () => {
    roll(['red-true'], ['blue-false']);
    skipAll();
    expect(fx('droll').length).toBe(0);
  });
});
