// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, applyAction, createGame, legalActions, type Action, type GameState } from '../src/engine';
import { canon } from '../src/net/protocol';

// Healing that waits to be spent, as a Unit is wounded too, goes to a Wound in hand by clicking that Wound (Sam,
// 2027-01-01: "you should be able to click wounds in hand to heal them with heal points if desired instead of just a
// button in the corner").

const all = (q: string) => [...document.querySelectorAll<HTMLElement>(q)];
const wounds = () => all('.hand .card[data-cardid="wound"]');
const onWounds = () => all('.hand .card[data-cardid="wound"] > [data-handheal]');
const corner = () => all('.turnbox [data-act], .choices [data-act]').find((el) => /Heal a Wound in your hand/.test(el.textContent!));
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
/** A click of the mouse itself, at a place on the screen: the first or the second of a double click. */
const press = (el: Element, x: number, detail = 1) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail, clientX: x, clientY: 50 }));
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const me = () => saved().players[0];
/** What pointing at it says. */
const words = (el: Element) => { el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 })); return document.getElementById('tip')?.textContent ?? ''; };

function start(p: object, change?: (s: GameState) => void): GameState {
  let s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  Object.assign(s, { turnIndex: s.turnOrder.indexOf(0), time: 'day' });
  Object.assign(s.players[0], { deck: ['swiftness', 'rage'], discard: [], units: [{ id: 'utem-guardsmen', spent: false, wounds: 1, damaged: false }] }, p);
  change?.(s);
  return s;
}
async function show(s: GameState, moves: Action[] = []): Promise<void> {
  const g = new Game(s);
  for (const a of moves) g.act(a);
  localStorage.setItem('mw-visuals', 'midjourney');
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: [], ai: { playouts: 60, maxMs: 300 }, undo: { start: s, moves: g.moves.map((m) => m.action) } }));
  await import('../src/ui/main');
  const ready = document.getElementById('ready');
  if (ready) click(ready);
}

describe('clicking a Wound in hand', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('heals it for 1 Healing, just as the button in the corner does, which stays', async () => {
    const s = start({ hand: ['wound', 'march', 'wound'], healPoints: 2 });
    await show(s);
    expect(onWounds()).toHaveLength(2);
    expect(wounds().every((w) => w.classList.contains('healable') && !w.classList.contains('dead'))).toBe(true);
    expect(onWounds()[0].textContent).toBe('Heal · 1 Healing');
    expect(corner()).toBeTruthy();
    click(onWounds()[1]);
    const byWound = canon(saved());
    expect(me()).toMatchObject({ hand: ['march', 'wound'], healPoints: 1 });
    expect(me().units[0].wounds).toBe(1);
    expect(byWound).toBe(canon(applyAction(s, { type: 'healWound' }).state));
    // The rest of the Healing goes the same way, and then no Wound offers itself.
    vi.advanceTimersByTime(600);
    click(onWounds()[0]);
    expect(me()).toMatchObject({ hand: ['march'], healPoints: 0 });
    expect(onWounds()).toHaveLength(0);
  });

  it('is taken back by Undo', async () => {
    await show(start({ hand: ['wound', 'march'], healPoints: 2 }));
    click(onWounds()[0]);
    expect(me().hand).toEqual(['march']);
    click(document.getElementById('undo'));
    expect(me()).toMatchObject({ hand: ['wound', 'march'], healPoints: 2 });
    expect(onWounds()).toHaveLength(1);
  });

  it('says first what it costs, what is left, and which Unit that leaves too little for', async () => {
    await show(start({ hand: ['wound', 'march'], healPoints: 2 }));
    expect(words(onWounds()[0])).toContain('Click to heal it for 1 Healing: it leaves your hand. You have 2 Healing, so 1 would be left.');
    expect(words(onWounds()[0])).toContain('That would be too little for Utem Guardsmen, which takes 2.');
  });

  it('says nothing of a Unit that can still be healed after it, or could not be before', async () => {
    await show(start({ hand: ['wound', 'march'], healPoints: 3 }));
    expect(words(onWounds()[0])).not.toContain('too little');
    vi.resetModules();
    await show(start({ hand: ['wound', 'march'], healPoints: 1 }));
    expect(words(onWounds()[0])).toContain('You have 1 Healing.');
    expect(words(onWounds()[0])).not.toContain('too little');
  });

  it('asks first where healing it draws a card, which cannot be undone', async () => {
    localStorage.removeItem('mw-lockwarn');
    await show(start({ hand: ['wound', 'march'], healPoints: 2, healDraw: true }));
    expect(words(onWounds()[0])).toMatch(/it leaves your hand, and draws a card\..*Cannot be undone\./s);
    expect(onWounds()[0].querySelector('.lock')).toBeTruthy();
    click(onWounds()[0]);
    expect(me().hand).toEqual(['wound', 'march']);
    vi.advanceTimersByTime(600);
    click(document.querySelector('[data-lockgo]'));
    expect(me().hand).not.toContain('wound');
    expect(me().hand).toHaveLength(2);
  });

  it('spends one point on a double click, not two, and a click a moment later the next', async () => {
    await show(start({ hand: ['wound', 'wound', 'march'], healPoints: 2 }));
    press(onWounds()[0], 40);
    press(onWounds()[0], 40, 2);
    expect(me()).toMatchObject({ hand: ['wound', 'march'], healPoints: 1 });
    vi.advanceTimersByTime(600);
    press(onWounds()[0], 40);
    expect(me()).toMatchObject({ hand: ['march'], healPoints: 0 });
  });

  it('is not offered with no Healing waiting', async () => {
    await show(start({ hand: ['wound', 'march'], healPoints: 0 }));
    expect(onWounds()).toHaveLength(0);
    expect(wounds()[0].classList.contains('dead')).toBe(true);
    expect(words(wounds()[0])).toContain('Does nothing.');
  });

  it('is what the note about waiting Healing says to do, beside what the Unit takes', async () => {
    const walk = () => click(document.querySelector('.hand .card[data-cardid="refreshing-walk"] .zone.basic'));
    await show(start({ hand: ['refreshing-walk', 'wound'] }));
    walk();
    expect(document.querySelector('[data-woundnote]')!.textContent).toContain('click a Wound in your hand to heal it, or gather more Healing for Utem Guardsmen, which takes 2');
    expect(onWounds()).toHaveLength(1);
    vi.resetModules();
    await show(start({ hand: ['refreshing-walk', 'wound'], units: [{ id: 'peasants', spent: false, wounds: 1, damaged: false }] }));
    walk();
    expect(document.querySelector('[data-woundnote]')!.textContent).toContain('click a Wound in your hand to heal it, or Heal on the Unit, in the Units tab');
  });
});
