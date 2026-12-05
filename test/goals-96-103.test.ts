// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

async function open(arrange: (s: GameState, pid: number) => void): Promise<number> {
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
const atVillage = (deck: number) => (s: GameState, pid: number) => {
  const k = Object.keys(s.hexes).find((key) => s.hexes[key].site === 'village')!;
  const [q, r] = k.split(',').map(Number);
  Object.assign(s.players[pid], { q, r, reputation: 0 });
  s.players[pid].deck = s.players[pid].deck.slice(0, deck);
};

describe('G99: plundering a village says how many cards it will draw', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });
  for (const [deck, words] of [[5, 'draw 2 cards'], [1, 'draw 1 card (only 1 left in your draw pile)'], [0, 'draws nothing (your draw pile is empty)']] as const) {
    it(`with ${deck} in the draw pile: ${words}`, async () => {
      await open(atVillage(deck));
      const row = [...document.querySelectorAll('.turnbox .sitebox .siteopt')].find((r) => r.textContent!.includes('Plunder'))!;
      expect(row.textContent).toContain(`${words}, Reputation −1`);
    });
  }
});
