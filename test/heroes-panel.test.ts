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
    // A rival's piles open too (G67): the cards not yet played, hand and draw pile together, sorted, and the discards.
    const rival = heroes().find((el) => nameOf(el) === other.name)!;
    click(rival.querySelector('button[data-count="hand"]'));
    const view = document.querySelector('.pileview')!;
    expect(view.getAttribute('data-pileview')).toBe('unplayed');
    expect(view.textContent).toContain(other.name);
    expect(view.querySelectorAll('.pilecards .face').length).toBe(other.hand.length + other.deck.length + other.tacticStore.length);
    expect(view.textContent).not.toMatch(/In hand/);
    expect([...view.querySelectorAll('.piletabs button')].map((b) => b.textContent)).toEqual(['Hand and draw pile', 'Discard pile']);
    // Its draw count opens the same: clicked while open, it closes it.
    const fresh = () => heroes().find((el) => nameOf(el) === other.name)!;
    click(fresh().querySelector('button[data-count="draw"]'));
    expect(document.querySelector('.pileview')).toBeNull();
    click(fresh().querySelector('button[data-count="draw"]'));
    expect(document.querySelector('.pileview')?.getAttribute('data-pileview')).toBe('unplayed');
    click(fresh().querySelector('button[data-count="discard"]'));
    expect(document.querySelector('.pileview')?.getAttribute('data-pileview')).toBe('discard');
    expect(document.querySelectorAll('.pileview .pilecards .face').length).toBe(other.discard.length);
  });

  it('G67: has no Skills or Units in the panel; their buttons open them in the hand panel, another hero\'s to look at only', async () => {
    const g = threePlayers();
    while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && ![2, 3].includes(a.tactic))!);
    const s = structuredClone(g.state);
    const pid = currentPlayerId(s)!;
    const other = s.players.find((p) => p.id !== pid)!;
    other.skills = [{ id: s.players[pid].skillDeck?.[0] ?? 'goldyx-flight', flipped: false } as never];
    other.units = [{ id: 'peasants', spent: false, wounds: 0 } as never];
    s.players[pid].units = [{ id: 'herbalists', spent: false, wounds: 0 } as never];
    await show(s);
    expect(document.querySelector('.player .chip.skill, .player .ucard, .player .minis')).toBeNull();
    // The hand panel has three tabs; the hand is on.
    expect([...document.querySelectorAll('.handtabs .htab')].map((b) => b.textContent!.replace(/[\d/]+/g, '').trim())).toEqual(['Hand', 'Skills', 'Units']);
    expect(document.querySelector('.handtabs .htab.on')!.getAttribute('data-handtab')).toBe('hand');
    click(document.querySelector('.handtabs [data-handtab="units"]'));
    expect(document.querySelector('.hand[data-handof]')).toBeNull();
    expect(document.querySelectorAll('.tabcards.units .face.ucard').length).toBe(1);
    // Another hero's Units, from their button: a header says whose, and a way back to the hand.
    const rival = heroes().find((el) => nameOf(el) === other.name)!;
    click(rival.querySelector('[data-herotab="units"]'));
    expect(document.querySelector('.handtabs .tabwho')!.textContent).toContain(`${other.name}'s Units`);
    expect(document.querySelectorAll('.tabcards.units .face.ucard').length).toBe(1);
    expect(document.querySelector('.tabcards [data-tabuse]')).toBeNull();
    click(heroes().find((el) => nameOf(el) === other.name)!.querySelector('[data-herotab="skills"]'));
    expect(document.querySelector('.handtabs .tabwho')!.textContent).toContain(`${other.name}'s Skills`);
    expect(document.querySelectorAll('.tabcards.skills .skilltile').length).toBe(1);
    click(document.querySelector('[data-tabhome]'));
    expect(document.querySelector('.hand[data-handof]')).not.toBeNull();
  });

  it('G67: a Unit is used from its tab, and the panel goes back to the hand when a new turn begins', async () => {
    const g = threePlayers();
    while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && ![2, 3].includes(a.tactic))!);
    const s = structuredClone(g.state);
    const pid = currentPlayerId(s)!;
    s.players[pid].units = [{ id: 'peasants', spent: false, wounds: 0 } as never];
    await show(s);
    click(document.querySelector('.handtabs [data-handtab="units"]'));
    const slot = document.querySelector('.tabcards .unitslot.usable')!;
    expect(slot.querySelector('.usetag')!.textContent).toContain('Use');
    click(slot);
    const options = [...document.querySelectorAll<HTMLElement>('.choices [data-act], .choices button.branch')];
    expect(options.length).toBeGreaterThan(1);
    // Drill down to the first thing it can do, and do it.
    for (let i = 0; i < 4 && !document.querySelector('.choices [data-act]'); i++) click(document.querySelector('.choices button.branch'));
    click(document.querySelector('.choices [data-act]'));
    const kept = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    expect(kept.players[pid].units[0].spent).toBe(true);
    expect(document.querySelector('.tabcards .face.ucard.spent')).not.toBeNull();
    // Play a card sideways from the hand, then stay on the Units tab and end the turn: the next hero's turn opens on the hand.
    click(document.querySelector('.handtabs [data-handtab="hand"]'));
    const tab = document.querySelector('.hand .card .sidetab')!;
    click(tab);
    const line = document.querySelector('.hand .sidemenu button');
    if (line) click(line);
    click(document.querySelector('.handtabs [data-handtab="units"]'));
    for (let i = 0; i < 6 && document.querySelector('.handtabs .htab.on')?.getAttribute('data-handtab') !== 'hand'; i++) {
      const end = [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => /End turn|End the turn|Finish actions|Level up|Claim your/.test(b.textContent ?? ''));
      if (end) click(end); else break;
      if (document.getElementById('ready')) click(document.getElementById('ready'));
    }
    expect(document.querySelector('.handtabs .htab.on')!.getAttribute('data-handtab')).toBe('hand');
  });
});
