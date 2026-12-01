// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const hover = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
const card = (id: string) => document.querySelector(`.hand .card[data-cardid="${id}"]`)!;
const kept = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;

/** A game opened on a turn arranged for the test: a known hand, two green crystals, and a green, a red and a white die. */
async function open(): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic !== 2 && a.tactic !== 3) ?? g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  s.players[pid].hand = ['march', 'improvisation', 'rage', 'stamina', 'promise'];
  s.players[pid].crystals.green = 2;
  s.time = 'day';
  s.source.forEach((d, i) => { d.color = (['green', 'red', 'white'] as const)[i % 3]; d.takenBy = null; });
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('the cards in hand', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('are played by the half that is clicked: the upper for the basic effect, the lower for the strong one', async () => {
    const pid = await open();
    // The lower half of March offers each way to pay for it, and says how many crystals of its colour there are.
    const strong = card('march').querySelector('.zone.strong')!;
    expect(strong.querySelector('.zlabel')!.textContent).toBe('Strong: pay with');
    expect(strong.querySelector('.zinfo')!.textContent).toContain('2 green crystals');
    const chips = [...strong.querySelectorAll('.paychip')];
    expect(chips.map((c) => c.textContent)).toEqual(['die', '×2']);
    expect(chips.map((c) => c.getAttribute('title'))).toEqual(['Pay with a Source die', 'Pay with one of your green crystals']);
    // Paying with the crystal plays the strong effect at once.
    click(chips[1]);
    expect(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v).toBe('4');
    expect(kept().players[pid].crystals.green).toBe(1);
    expect(kept().source.every((d) => d.takenBy === null)).toBe(true);
    expect(document.querySelector('.hand .card[data-cardid="march"]')).toBeNull();
    // The upper half of Stamina is its basic effect, which needs no further choice.
    click(card('stamina').querySelector('.zone.basic'));
    expect(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v).toBe('6');
    expect(document.querySelector('.choices')).toBeNull();
    // Promise is white; its lower half now has only the die to pay with, and counts no crystals.
    const promise = card('promise').querySelector('.zone.strong')!;
    expect([...promise.querySelectorAll('.paychip')].map((c) => c.textContent)).toEqual(['die']);
    expect(promise.querySelector('.zinfo')!.textContent).toContain('0 white crystals');
    expect(promise.querySelector('.zlabel')!.textContent).toBe('Strong');
    // A half that leaves something to decide carries on with the steps, already past what the click settled.
    click(card('improvisation').querySelector('.zone.strong'));
    expect(document.querySelector('.choices .crumbs')!.textContent).toContain('Strong');
    expect([...document.querySelectorAll('.choices button[data-act]')].map((b) => b.textContent)).toContain('discard Rage, Move 5');
    click(card('rage').querySelector('.zone.basic'));
    expect(document.querySelector('.choices')!.textContent).toContain('Rage');
    // The tab on the card opens every way to play it, sideways included.
    click(card('promise').querySelector('.sidetab'));
    const all = [...document.querySelectorAll('.choices button')].map((b) => b.textContent!.trim());
    expect(all).toContain('Sideways: Move 1');
    expect(all.some((t) => t.startsWith('Strong'))).toBe(true);
    // Taking the die for Promise's strong effect: Influence 4, and the white die is gone from the Source.
    click(card('promise').querySelector('.zone.strong'));
    expect(kept().players[pid].influencePoints).toBe(4);
    expect(kept().source.filter((d) => d.takenBy !== null).map((d) => d.color)).toEqual(['white']);
    // With the turn's die used, a strong effect that cannot be paid for says so.
    expect(card('improvisation').querySelector('.zone.strong')!.classList.contains('none')).toBe(true);
    expect(card('improvisation').querySelector('.zone.strong .zinfo')!.textContent).toMatch(/No mana for this · \s*0 red crystals/);
  });

  it('marks what cannot be undone, says what the next level takes and brings, and folds panels away', async () => {
    await open();
    // Ending the turn draws cards, so it cannot be taken back; a card played for Move can.
    click(card('stamina').querySelector('.zone.basic'));
    const end = [...document.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'End turn')!;
    expect(end.querySelector('.lock')).not.toBeNull();
    hover(end.querySelector('.lock'));
    expect(document.getElementById('tip')!.textContent).toContain('Cannot be undone');
    click(card('march').querySelector('.sidetab'));
    const sideways = [...document.querySelectorAll('.choices button')].find((b) => b.textContent!.startsWith('Sideways: Move'))!;
    expect(sideways.querySelector('.lock')).toBeNull();
    expect(document.querySelector('.turnbox small')!.textContent).toContain('marks what cannot be undone');

    // Fame is shown against what the next level takes, and pointing at it lays the whole ladder out.
    const fame = document.querySelector('.player [data-watch$="-fame"]')!;
    expect(fame.textContent).toBe('0/3');
    hover(fame);
    const tip = document.getElementById('tip')!.textContent!;
    expect(tip).toContain('Level 2 comes at 3 Fame: 3 more.');
    expect(tip).toContain('It brings a Skill of your choice and an Advanced Action.');
    expect(tip).toContain('8 Fame');
    expect(tip).toContain('Armor 3, a Command token (2 Units)');
    expect(tip).toContain('99 Fame');
    expect(document.querySelectorAll('#tip .lv.next').length).toBe(1);

    // Folding a panel hides it and is remembered; the actions, map and hand have no such heading.
    const heroes = document.querySelector('[data-fold="heroes"]')!;
    expect(heroes.classList.contains('closed')).toBe(false);
    click(heroes.querySelector('.foldhead'));
    expect(heroes.classList.contains('closed')).toBe(true);
    expect(JSON.parse(localStorage.getItem('mw-folded')!)).toEqual(['heroes']);
    click(card('rage'));
    expect(document.querySelector('[data-fold="heroes"]')!.classList.contains('closed')).toBe(true);
    expect(document.querySelector('[data-fold="heroes"] .sum')!.textContent).toContain('Sam 0');
    expect([...document.querySelectorAll('[data-fold]')].map((el) => el.getAttribute('data-fold')).sort()).toEqual(['advanced', 'heroes', 'log', 'spells', 'units']);
    expect(document.querySelector('.turnbox .foldhead, .tray .foldhead, .mapwrap .foldhead')).toBeNull();
    click(document.querySelector('[data-fold="heroes"] .foldhead'));
    expect(JSON.parse(localStorage.getItem('mw-folded')!)).toEqual([]);
  });
});
