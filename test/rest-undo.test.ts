// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, applyAction, createGame, legalActions, type Action, type GameState } from '../src/engine';
import { endAnyway } from './panel';

// "I should be able to take back finish actions here!" and "Undo should just take back the "finish actions" button.
// Remove the arrow button" (Sam, 2026-12-30, of the Rest list open after Mana Search: Undo was grey, and the arrow that
// led out of the list was squeezed out of sight).
const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
const undo = () => document.getElementById('undo') as HTMLButtonElement;
const saved = () => localStorage.getItem('mw-save');
const HAND = ['decompose', 'rage', 'improvisation', 'stamina', 'crystallize', 'determination'];

function night(set: (s: GameState) => void = () => {}): GameState {
  let s = createGame({ seed: 3, players: ['Goldyx', 'Tovak'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  s.time = 'night';
  s.source.forEach((d, i) => Object.assign(d, { takenBy: null, color: ['black', 'gold', 'green', 'white'][i] ?? 'red' }));
  Object.assign(s.players[0], { tactic: 3, hand: [...HAND], deck: Array(8).fill('march'), discard: [] });
  set(s);
  return s;
}
const search = (g: { legal(): Action[] }): Action => g.legal().find((a) => a.type === 'manaSearch' && a.dice.length === 2)!;
async function show(s: GameState) {
  localStorage.setItem('mw-visuals', 'midjourney');
  localStorage.setItem('mw-warnings', 'off');
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}
const restButton = () => [...document.querySelectorAll('.turnbox .rest [data-pick]')].find((b) => /^\s*Rest/.test(b.textContent!));
const hand = () => [...document.querySelectorAll<HTMLElement>('.hand .card')].map((c) => c.dataset.cardid);

describe('the end of the actions after Mana Search', () => {
  it('is taken back alone; the dice stay as they were rolled', () => {
    const g = new Game(night());
    g.act(search(g));
    const rolled = g.state.source.map((d) => d.color);
    g.act(g.legal().find((a) => a.type === 'playCard' && a.mode === 'sidewaysMove')!);
    const played = g.state;
    g.act({ type: 'endTurn' });
    expect(g.state.endOfTurn).not.toBeNull();
    g.undo();
    expect(g.state).toBe(played);
    g.undo();
    expect(g.state.players[0].hand).toEqual(HAND);
    expect(g.state.source.map((d) => d.color)).toEqual(rolled);
    expect(g.canUndo()).toBe(false);
  });

  it('is taken back after a Rest too, and then the Rest', () => {
    const g = new Game(night());
    g.act(search(g));
    g.act(g.legal().find((a) => a.type === 'rest')!);
    const rested = g.state;
    g.act({ type: 'endTurn' });
    g.undo();
    expect(g.state).toBe(rested);
    g.undo();
    expect(g.state.players[0].hand).toEqual(HAND);
  });
});

describe('Undo with a list open', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  /** Mana Search has been used in the turn shown: its two dice are ticked, and rolled. */
  async function searched() {
    await show(night());
    for (const i of [0, 1]) click(document.querySelectorAll('.pickset[data-family="manaSearch"] [data-tick]')[i]);
    click(document.querySelector('.pickset[data-family="manaSearch"] [data-act]'));
    for (const b of document.querySelectorAll('[data-lockgo]')) click(b);
    expect(undo().disabled).toBe(true);
    expect(document.querySelector('.undowhy')!.textContent).toContain('Nothing to take back: Mana Search');
  }

  it('closes Rest after Mana Search, without a move of the game', async () => {
    await searched();
    const before = saved();
    click(restButton());
    expect(document.querySelector('.turnbox .rest .crumbs')!.textContent).toBe('Rest');
    expect(document.querySelector('.turnbox .back')).toBeNull();
    expect(undo().disabled).toBe(false);
    expect(document.querySelector('.undowhy')!.textContent).toBe('Nothing is done until you pick. Undo goes back.');
    click(undo());
    expect(document.querySelector('.turnbox .rest .crumbs')).toBeNull();
    expect(restButton()).toBeTruthy();
    expect(undo().disabled).toBe(true);
    expect(hand()).toEqual(HAND);
    expect(saved()).toBe(before);
  });

  it('takes back Finish actions, and then the Rest, after Mana Search', async () => {
    await searched();
    click(restButton());
    click([...document.querySelectorAll('.turnbox .rest [data-act]')].find((b) => /Stamina/.test(b.textContent!)));
    expect(hand()).not.toContain('stamina');
    click([...document.querySelectorAll('.turnbox [data-act]')].find((b) => /Finish actions/.test(b.textContent!)));
    if (document.querySelector('[data-leaveanyway]')) endAnyway();
    expect(document.querySelector('.turnbox')!.textContent).not.toMatch(/Finish actions/);
    click(undo());
    expect(document.querySelector('.turnbox')!.textContent).toMatch(/Finish actions/);
    click(undo());
    expect(hand()).toEqual(HAND);
    // The list the card was picked from does not come back open.
    expect(document.querySelector('.turnbox .rest .crumbs')).toBeNull();
    expect(undo().disabled).toBe(true);
  });

  it('closes the list before it takes back a move', async () => {
    // A Unit that gives Move, then Rest opened: Undo folds Rest up first, and the next one takes the Move back.
    await show(night((s) => { s.players[0].skills = []; s.players[0].hand = [...HAND, 'wound']; s.players[0].healPoints = 1; s.players[0].tactic = 5; }));
    click([...document.querySelectorAll('[data-act]')].find((b) => /Heal/i.test(b.textContent!)));
    expect(hand()).not.toContain('wound');
    click(restButton());
    click(undo());
    expect(hand()).not.toContain('wound');
    expect(document.querySelector('.turnbox .rest .crumbs')).toBeNull();
    click(undo());
    expect(hand()).toContain('wound');
  });
});
