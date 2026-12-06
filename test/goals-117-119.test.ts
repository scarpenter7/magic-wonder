// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

async function open(arrange: (s: GameState, pid: number) => void = () => undefined): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  arrange(s, pid);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('G117-G119 and G110 reopened', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G119: a redraw keeps the hand, and every other scrolled part, where it was', async () => {
    await open((s, pid) => { s.players[pid].hand = [...s.players[pid].hand, 'march', 'stamina', 'swiftness']; s.players[pid].crystals.green = 1; });
    const hand = () => document.querySelector<HTMLElement>('.tray .hand')!;
    const side = () => document.querySelector<HTMLElement>('.sidescroll')!;
    hand().scrollLeft = 420;
    side().scrollTop = 130;
    const before = hand();
    // Open a card's payment choice: the screen is drawn anew.
    click(document.querySelector('.hand .card .zone.strong[data-asks]'));
    expect(hand()).not.toBe(before);
    expect(document.querySelector('.hand .card.menu .paymenu')).not.toBeNull();
    expect(hand().scrollLeft).toBe(420);
    expect(side().scrollTop).toBe(130);
    // Paying, and taking it back, keep it too.
    click(document.querySelector('.hand .card.menu .paymenu button'));
    expect(hand().scrollLeft).toBe(420);
    const undo = document.getElementById('undo') as HTMLButtonElement;
    if (!undo.disabled) { click(undo); expect(hand().scrollLeft).toBe(420); }
  });
});
