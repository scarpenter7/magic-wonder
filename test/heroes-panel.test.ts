// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const panel = () => [...document.querySelectorAll<HTMLElement>('.fold[data-fold="heroes"] .player, [data-fold="heroes"] .player')];
const heroes = () => [...document.querySelectorAll<HTMLElement>('.player')];
const nameOf = (el: HTMLElement) => el.querySelector('.pname b')!.textContent;
const count = (el: HTMLElement, key: string) => Number(el.querySelector(`[data-count="${key}"]`)!.textContent!.replace(/\D+/g, ''));

function threePlayers(): Game {
  return new Game(createGame({ seed: 11, players: [
    { name: 'Sam', hero: 'Goldyx', controller: 'human' },
    { name: 'Ann', hero: 'Tovak', controller: 'human' },
    { name: 'Bo', hero: 'Arythea', controller: 'human' },
  ], totalRounds: 4 }));
}

async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
}

describe('the Heroes panel', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('lists the heroes in the order they play this Round, by their tactics', async () => {
    const g = threePlayers();
    // Choose tactics so that the turn order differs from the seats.
    const wanted: Record<string, number> = { Sam: 5, Ann: 1, Bo: 4 };
    while (g.state.phase === 'tactics') {
      const who = g.state.players[currentPlayerId(g.state)!];
      g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic === wanted[who.name])!);
    }
    expect(g.state.turnOrder.map((id) => g.state.players[id].name)).toEqual(['Ann', 'Bo', 'Sam']);
    await show(g.state);
    expect(heroes().map(nameOf)).toEqual(['Ann', 'Bo', 'Sam']);
    expect(heroes().map((el) => el.querySelector('.chip.order')!.textContent)).toEqual(['1st', '2nd', '3rd']);
    // The hero whose turn it is is marked.
    const now = g.state.players[currentPlayerId(g.state)!].name;
    expect(nameOf(heroes().find((el) => el.classList.contains('cur'))!)).toBe(now);
    // G17: only that hero's panel is marked, with a word on why, and the folded summary says it too.
    expect(heroes().filter((el) => el.classList.contains('cur'))).toHaveLength(1);
    expect(document.querySelector('.player.cur .nowtag')!.textContent).toBe('Playing now');
    expect(document.querySelector('[data-fold="heroes"] .sum .sumnow')!.textContent).toContain(now);
    // The mark follows the turn as it passes.
    // Play a card sideways, then end the turn.
    g.act(g.legal().find((a) => a.type === 'playCard')!);
    for (let i = 0; i < 20 && g.state.players[currentPlayerId(g.state)!].name === now; i++) {
      const end = g.legal().find((a) => a.type === 'endTurn' || a.type === 'finishTurn');
      g.act(end ?? g.legal()[0]);
    }
    const next = g.state.players[currentPlayerId(g.state)!].name;
    expect(next).not.toBe(now);
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await show(g.state);
    expect(heroes().filter((el) => el.classList.contains('cur')).map(nameOf)).toEqual([next]);
  });

  it('while tactics are chosen, lists those who have chosen by their tactics, then those still to choose', async () => {
    const g = threePlayers();
    const first = g.state.tacticsQueue[0];
    const second = g.state.tacticsQueue[1];
    const third = g.state.tacticsQueue[2];
    g.act({ type: 'chooseTactic', tactic: 4 } as never);
    await show(g.state);
    const names = heroes().map(nameOf);
    expect(names).toEqual([first, second, third].map((id) => g.state.players[id].name));
    expect(heroes().map((el) => el.querySelector('.chip.order')!.textContent)).toEqual(['1st', 'choosing', 'chooses 2nd']);
    expect(nameOf(heroes().find((el) => el.classList.contains('cur'))!)).toBe(g.state.players[second].name);
    expect(document.querySelector('.player.cur .nowtag')!.textContent).toBe('Choosing a tactic');
  });

  it('shows each hero\'s hand, draw pile and discard pile, matching the game, and opens the piles of the hero on screen', async () => {
    const g = threePlayers();
    while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && ![2, 3].includes(a.tactic))!);
    const s = structuredClone(g.state);
    const pid = currentPlayerId(s)!;
    const other = s.players.find((p) => p.id !== pid)!;
    // Move some cards about so the counts differ, and set two aside as Sparing Power would.
    other.discard.push(...other.deck.splice(0, 3));
    s.players[pid].tacticStore = s.players[pid].deck.splice(0, 2);
    await show(s);
    for (const el of heroes()) {
      const p = s.players.find((x) => x.name === nameOf(el))!;
      expect(count(el, 'hand')).toBe(p.hand.length);
      expect(count(el, 'draw')).toBe(p.deck.length + p.tacticStore.length);
      expect(count(el, 'discard')).toBe(p.discard.length);
    }
    // The help text says what is counted, and the hand limit apart from the count.
    const mine = heroes().find((el) => nameOf(el) === s.players[pid].name)!;
    expect(mine.querySelector('[data-count="hand"]')!.textContent).not.toContain('/');
    // The draw count of the hero on screen matches the Draw button beside the hand, and opens the same pile.
    const drawButton = document.querySelector('.piles [data-pile="draw"] b')!.textContent;
    expect(String(count(mine, 'draw'))).toBe(drawButton);
    expect(mine.querySelector('button[data-count="draw"]')).not.toBeNull();
    click(mine.querySelector('button[data-count="draw"]'));
    expect(document.querySelector('.pileview')?.getAttribute('data-pileview')).toBe('draw');
    // A rival's counts are only counts.
    const rival = heroes().find((el) => nameOf(el) === other.name)!;
    expect(rival.querySelector('button[data-count]')).toBeNull();
  });
});
