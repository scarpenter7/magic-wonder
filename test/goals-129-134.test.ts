// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

async function open(arrange: (s: GameState, pid: number) => void = () => undefined, second: 'human' | 'ai' = 'human'): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: second }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  arrange(s, pid);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 5, maxMs: 30 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
  return pid;
}

describe('G129 to G134', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G130: the bar above the hand shows Move, Influence, Mana and Crystals while a rival plays too', async () => {
    // The AI's turn, the only human hero waiting with two red crystals and a green token.
    await open((s) => {
      const ai = s.players.findIndex((x) => x.controller === 'ai');
      s.turnOrder = [ai, 1 - ai];
      s.turnIndex = 0;
      const me = s.players[1 - ai];
      me.crystals.red = 2;
      me.tokens.green = 1;
    }, 'ai');
    const bar = document.querySelector('.tray .res')!;
    const words = bar.textContent!.replace(/\s+/g, ' ');
    expect(words).toMatch(/Move 0/);
    expect(words).toMatch(/Influence 0/);
    expect(bar.querySelector('[data-pool="mana"]')).not.toBeNull();
    expect(bar.querySelector('[data-pool="crystals"]')!.textContent).toMatch(/2/);
    expect(bar.querySelector('.srcbox')).not.toBeNull();
    // And the hand on screen is that hero's.
    expect(document.querySelector('.tray .hand')!.getAttribute('data-handof')).toBe(String(JSON.parse(localStorage.getItem('mw-save')!).state.players.findIndex((x: { controller: string }) => x.controller === 'human')));
  });
});
