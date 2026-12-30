// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type GameState } from '../src/engine';
import { go, option, panel } from './panel';

// The Undo button with a card draw in between (Sam, 2026-12-10): it takes back the moves before the draw, and when it
// cannot, the reason shows beside it.

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

function start(hand: string[], deck: string[]): GameState {
  let s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.turnIndex = s.turnOrder.indexOf(0);
  s.time = 'day';
  Object.assign(s.players[0], { hand, deck, discard: [] });
  return s;
}
async function show(s: GameState) {
  localStorage.setItem('mw-visuals', 'midjourney');
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}
/** Click a card's upper half (its basic effect) and then, if it asks one, the choice whose words match. */
function playBasic(card: string, choice?: RegExp) {
  click(document.querySelector(`.hand .card[data-cardid="${card}"] .zone.basic`));
  if (choice) { if (panel()) { click(option(choice)); go(); } else click([...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => choice.test(b.textContent ?? ''))); }
}

describe('the Undo button with a card draw in between', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('takes back the move before the draw, and then says why nothing more can go', async () => {
    await show(start(['march', 'tranquility'], ['swiftness', 'rage']));
    playBasic('march');
    playBasic('tranquility', /draw/i);
    const hand = () => [...document.querySelectorAll<HTMLElement>('.hand .card')].map((c) => c.dataset.cardid);
    expect(hand()).toEqual(['rage']);
    const undo = () => document.getElementById('undo') as HTMLButtonElement;
    expect(undo().disabled).toBe(false);
    expect(document.querySelector('.undowhy')).toBeNull();
    click(undo());
    expect([...hand()].sort()).toEqual(['march', 'rage']);
    expect(undo().disabled).toBe(true);
    expect(document.querySelector('.undowhy')?.textContent).toMatch(/Nothing to take back: Tranquility .* revealed something/);
  });
});
