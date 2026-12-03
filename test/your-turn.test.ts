// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const banner = () => document.getElementById('yourturn');

async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  if (document.getElementById('ready')) click(document.getElementById('ready'));
}

describe('the Your turn banner', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('says "Choose your tactic" and then "Your turn" to a lone player at the screen, and goes by itself', async () => {
    const g = new Game(createGame({ seed: 4, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'ai' }], totalRounds: 4 }));
    // Make the human choose first.
    while (g.state.phase === 'tactics' && g.state.players[currentPlayerId(g.state)!].controller === 'ai') g.act(g.legal().find((a) => a.type === 'chooseTactic' && ![2, 3].includes(a.tactic))!);
    if (g.state.phase !== 'tactics') return;
    await show(g.state);
    expect(banner()!.textContent).toBe('Choose your tactic');
    expect(getComputedStyle(banner()!).pointerEvents).toBe('none');
    vi.advanceTimersByTime(2500);
    expect(banner()).toBeNull();
  });

  it('names the hero when several people share the screen, and a click puts it away at once', async () => {
    const g = new Game(createGame({ seed: 4, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
    while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && ![2, 3].includes(a.tactic))!);
    const who = g.state.players[currentPlayerId(g.state)!];
    await show(g.state);
    expect(banner()!.textContent).toBe(`${who.name}'s turn`);
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    vi.advanceTimersByTime(300);
    expect(banner()).toBeNull();
  });

  it('never shows for an AI hero\'s turn', async () => {
    const g = new Game(createGame({ seed: 4, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'ai' }], totalRounds: 4 }));
    while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && ![2, 3].includes(a.tactic))!);
    if (g.state.players[currentPlayerId(g.state)!].controller !== 'ai') {
      g.act(g.legal().find((a) => a.type === 'playCard')!);
      for (let i = 0; i < 20 && g.state.players[currentPlayerId(g.state)!].controller !== 'ai'; i++) g.act(g.legal().find((a) => a.type === 'endTurn' || a.type === 'finishTurn') ?? g.legal()[0]);
    }
    expect(g.state.players[currentPlayerId(g.state)!].controller).toBe('ai');
    await show(g.state);
    expect(banner()).toBeNull();
  });
});
