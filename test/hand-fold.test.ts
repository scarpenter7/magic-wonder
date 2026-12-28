// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const app = () => $('#app')!;
const shut = () => $('.tray')!.classList.contains('shut');
const foldBtn = () => $('[data-handfold]');
const tabsOn = () => [...document.querySelectorAll<HTMLElement>('.handtabs .htab.on')].map((el) => el.dataset.handtab);
const kept = () => JSON.parse(localStorage.getItem('mw-folded') ?? '[]') as string[];

function position(arrange: (s: GameState, pid: number) => void = () => undefined): GameState {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  arrange(s, currentPlayerId(s)!);
  return s;
}
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
}
/** Orcs beside the hero, who may challenge them. */
const besideOrcs = (hand: string[]) => position((s, pid) => {
  const p = s.players[pid];
  p.hand = hand;
  const near = Object.values(s.hexes).find((h) => Math.max(Math.abs(h.q - p.q), Math.abs(h.r - p.r), Math.abs(h.q + h.r - p.q - p.r)) === 1)!;
  Object.assign(near, { terrain: 'plains', site: undefined, rampaging: 'orc', enemy: 'prowlers' });
});
const challenge = () => click([...document.querySelectorAll('.turnbox [data-act]')].find((el) => /Challenge/.test(el.textContent!)));

describe('the hand panel folds away (Sam, 2026-12-28)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('folds at a click and opens at another, and stays so over a redraw and a reload', async () => {
    const s = position();
    await show(s);
    expect(shut()).toBe(false);
    expect(foldBtn()!.getAttribute('aria-expanded')).toBe('true');
    expect(tabsOn()).toEqual(['hand']);
    click(foldBtn());
    expect(shut()).toBe(true);
    expect(foldBtn()!.getAttribute('aria-expanded')).toBe('false');
    expect(tabsOn()).toEqual([]);
    // What the hand holds, and the mana to pay with, stay in sight.
    expect($('.handtabs [data-handtab="hand"] b')!.textContent).toBe(String(s.players[0].hand.length));
    expect($('.handtabs [data-handtab="hand"] .usedot')).not.toBeNull();
    expect($('.tray .res .dice')).not.toBeNull();
    expect(kept()).toContain('hand');
    // A redraw (a pile opened over the map) and a reload leave it folded.
    click($('.pilebtn[data-pile="deck"]'));
    expect(shut()).toBe(true);
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await show(s);
    expect(shut()).toBe(true);
    click(foldBtn());
    expect(shut()).toBe(false);
    expect(kept()).not.toContain('hand');
    expect($('.handtabs [data-handtab="hand"] .usedot')).toBeNull();
  });

  it('opens at any of its tabs, on what the tab holds, and marks what is new until then', async () => {
    await show(position((s, pid) => { s.players[pid].units = [{ id: 'peasants', spent: false, wounds: 0 } as never]; }));
    click($('.handtabs [data-handtab="units"]'));
    click(foldBtn());
    expect(shut()).toBe(true);
    expect(tabsOn()).toEqual([]);
    click($('.handtabs [data-handtab="units"]'));
    expect(shut()).toBe(false);
    expect(tabsOn()).toEqual(['units']);
    expect($('.tray .tabcards')).not.toBeNull();
    // The Units button in the Heroes panel opens it too.
    click(foldBtn());
    click($('.player [data-herotab="units"]'));
    expect(shut()).toBe(false);
    expect($('.tray .tabcards')).not.toBeNull();
  });

  it('leaves no card half chosen behind', async () => {
    await show(position((s, pid) => { s.players[pid].hand = ['march', 'stamina']; s.players[pid].crystals.green = 1; s.players[pid].crystals.blue = 1; }));
    click($('.hand .card .zone.strong[data-asks]'));
    expect($('.paypop')).not.toBeNull();
    click(foldBtn());
    expect($('.paypop')).toBeNull();
    expect($('.hand .card.menu, .hand .card.sel')).toBeNull();
    click(foldBtn());
    expect($('.paypop')).toBeNull();
  });

  it('opens by itself for a fight, may be folded again in it, and is folded again after it', async () => {
    await show(besideOrcs(['rage', 'determination', 'march']));
    click(foldBtn());
    expect(shut()).toBe(true);
    challenge();
    expect($('.combatscreen')).not.toBeNull();
    expect(shut()).toBe(false);
    expect(tabsOn()).toEqual(['hand']);
    // Folded in the fight, it stays so through the phases, and the fight itself has a way to open it.
    click(foldBtn());
    expect(shut()).toBe(true);
    click([...document.querySelectorAll('.combatscreen [data-act]')].find((el) => /End ranged phase/.test(el.textContent!)));
    expect($('.combatscreen')).not.toBeNull();
    expect(shut()).toBe(true);
    const way = $('.combatscreen [data-glowhint] [data-handtab="hand"]');
    expect(way!.textContent).toBe('Open your hand');
    click(way);
    expect(shut()).toBe(false);
    expect($('.combatscreen [data-glowhint] [data-handtab]')).toBeNull();
  });

  it('is folded again once a fight it opened for is undone', async () => {
    await show(besideOrcs(['rage', 'determination', 'march']));
    click(foldBtn());
    challenge();
    expect(shut()).toBe(false);
    const undo = document.getElementById('undo') as HTMLButtonElement;
    expect(undo.disabled).toBe(false);
    click(undo);
    expect($('.combatscreen')).toBeNull();
    expect(shut()).toBe(true);
  });

  it('opens by itself to choose the card a rest gives up', async () => {
    await show(position((s, pid) => { s.players[pid].hand = ['rage', 'march', 'wound']; }));
    click(foldBtn());
    click([...document.querySelectorAll('.turnbox .rest [data-pick]')].find((el) => /Rest/.test(el.textContent!)));
    expect(shut()).toBe(false);
  });

  it('is open as the tutorial begins, whatever was kept, and what is folded there is not kept', async () => {
    localStorage.setItem('mw-folded', '["hand"]');
    await import('../src/ui/main');
    click(document.getElementById('tutorial'));
    expect($('.coach')).not.toBeNull();
    expect(shut()).toBe(false);
    click(foldBtn());
    expect(shut()).toBe(true);
    click(foldBtn());
    expect(shut()).toBe(false);
    expect(kept()).toContain('hand');
  });

  it('keeps the folded cards laid out, out of sight, so that their height is known', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    const rule = css.match(/\.tray\.shut > \.hand, \.tray\.shut > \.tabcards \{([^}]*)\}/)![1];
    expect(rule).toContain('position: absolute');
    expect(rule).toContain('visibility: hidden');
    expect(rule).not.toContain('display: none');
  });

  it('does not play a card, or walk the hero, with the second click of a double click', async () => {
    const press = (el: Element | null | undefined, x: number, y: number) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }));
    const card = () => document.querySelector('.hand [data-zone]:not([data-asks])');
    const inHand = () => $('.handtabs [data-handtab="hand"] b')!.textContent;
    await show(position((s, pid) => { s.players[pid].hand = ['march', 'march', 'stamina']; }));
    vi.setSystemTime(Date.now() + 1000);
    press(foldBtn(), 50, 512);
    expect(shut()).toBe(true);
    // The map now lies where the Fold button was.
    const step = () => document.querySelector('#map [data-hex]');
    const before = app().innerHTML;
    press(step(), 51, 512);
    expect(app().innerHTML).toBe(before);
    vi.setSystemTime(Date.now() + 1000);
    press(foldBtn(), 50, 769);
    expect(shut()).toBe(false);
    // And a card where the Open button was.
    press(card(), 50, 770);
    expect(inHand()).toBe('3');
    // Pointing at a card and clicking it is a click of its own, however soon.
    press(card(), 240, 640);
    expect(inHand()).toBe('2');
  });
});
