// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, REPUTATION_MODIFIER, type GameState } from '../src/engine';
import { connect } from '../src/net/platform';
import type { Entry } from '../src/net/protocol';
import { Session } from '../src/net/session';
import { Hub } from './fakeclaude';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const choose = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; el!.dispatchEvent(new Event('change', { bubbles: true })); };

/** A two-hero game in the first turn, Sam's. */
function game(change?: (s: GameState) => void): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.turnIndex = s.turnOrder.indexOf(0);
  change?.(s);
  return s;
}
async function show(s: GameState, set = 'midjourney'): Promise<void> {
  localStorage.setItem('mw-visuals', set);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

describe('UI goals G45 to G59', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('G45: pressing on the map is the map\'s, so a selection is neither dragged nor changed, and a drag takes the pointer', async () => {
    await show(game());
    const wrap = document.querySelector<HTMLElement>('.mapwrap')!;
    const captured: number[] = [];
    wrap.setPointerCapture = (id: number) => { captured.push(id); };
    wrap.hasPointerCapture = (id: number) => captured.includes(id);
    wrap.releasePointerCapture = () => {};
    const svg = wrap.querySelector('svg')!;
    const press = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, buttons: 1, clientX: 300, clientY: 300 });
    Object.defineProperty(press, 'pointerId', { value: 7 });
    svg.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    const drag = new Event('dragstart', { bubbles: true, cancelable: true });
    svg.dispatchEvent(drag);
    expect(drag.defaultPrevented).toBe(true);
    // A small wobble is still a click; a real drag takes the pointer.
    svg.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, buttons: 1, clientX: 302, clientY: 301 }));
    expect(captured).toEqual([]);
    svg.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, buttons: 1, clientX: 340, clientY: 330 }));
    expect(captured).toEqual([7]);
    // The panels over the map keep their own text: pressing there is left to the browser.
    const inPanel = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
    (wrap.querySelector('.mapctl button') as HTMLElement).dispatchEvent(inPanel);
    expect(inPanel.defaultPrevented).toBe(false);
  });

  it('G47: a Source die is one flat face with the one gem of its colour, never the painted 3D die', async () => {
    await show(game());
    const dice = [...document.querySelectorAll('.srcbox .dice svg')];
    expect(dice.length).toBeGreaterThan(0);
    for (const d of dice) {
      expect(d.classList.contains('dieface')).toBe(true);
      const uses = [...d.querySelectorAll('use')].map((u) => u.getAttribute('href'));
      expect(uses).toHaveLength(1);
      expect(uses[0]).toMatch(new RegExp(`mana-${d.getAttribute('data-die')}$`));
      expect(d.innerHTML).not.toContain('icon-die');
    }
    expect(document.getElementById('dieface')).not.toBeNull();
  });

  it('G50: the halves of a card meet at the middle of its divider, measured from the card', async () => {
    const ui = await import('../src/ui/main');
    const card = document.createElement('div');
    card.innerHTML = '<div class="box"><div class="rule"></div></div>';
    const rule = card.querySelector<HTMLElement>('.rule')!;
    Object.defineProperty(card, 'offsetHeight', { value: 200 });
    Object.defineProperty(card, 'clientTop', { value: 2 });
    Object.defineProperty(rule, 'offsetHeight', { value: 4 });
    // On screen the card is lifted and grown by 8% (G22): the split is still in the card's own pixels.
    card.getBoundingClientRect = () => ({ top: 100, height: 216, left: 0, width: 100, right: 100, bottom: 316, x: 0, y: 100, toJSON() {} });
    rule.getBoundingClientRect = () => ({ top: 100 + 2.16 + 120 * 1.08, height: 4 * 1.08, left: 0, width: 100, right: 100, bottom: 0, x: 0, y: 0, toJSON() {} });
    // The divider's middle sits 2 (border) + 120 + 2 (half its height) below the card's top; less the border: 122.
    expect(ui.splitAt(card)).toBeCloseTo(122, 0);
    const bare = document.createElement('div');
    expect(ui.splitAt(bare)).toBeNull();
  });

  it('G53: the Reputation tip says how it works and shows the whole track, the hero\'s place marked', async () => {
    await show(game((s) => { s.players[0].reputation = 3; }));
    const chip = [...document.querySelectorAll<HTMLElement>('.player .chip')].find((c) => c.textContent === '+3')!;
    const id = chip.getAttribute('data-tip');
    expect(id).not.toBeNull();
    const tip = document.createElement('div');
    const { reputationTrack } = await import('../src/ui/tooltip');
    tip.innerHTML = reputationTrack(3);
    const cells = [...tip.querySelectorAll('.rc')];
    expect(cells).toHaveLength(15);
    expect(cells.map((c) => c.querySelector('b')!.textContent)).toEqual(REPUTATION_MODIFIER.map((m) => (m === null ? '✕' : m > 0 ? `+${m}` : `${m}`)));
    expect(tip.querySelector('.rc.here i')!.textContent).toBe('+3');
    const { GLOSSARY } = await import('../src/ui/glossary');
    expect(GLOSSARY.reputation.text).toContain('Once a turn, when you first deal with locals at a village, monastery, keep, mage tower or city');
  });

  it('G53: at a village the Influence counter shows the total and where it comes from', async () => {
    await show(game((s) => {
      const v = Object.values(s.hexes).find((h) => h.site === 'village')!;
      const p = s.players[0];
      Object.assign(p, { q: v.q, r: v.r, reputation: 3, influencePoints: 3 });
    }));
    expect(document.querySelector('.chip.withrep')!.textContent).toBe('Influence 4 (3 from cards, +1 Reputation)');
  });

  it('G53: away from locals, or with Reputation worth nothing, the counter is the plain Influence', async () => {
    await show(game((s) => { s.players[0].reputation = 3; s.players[0].influencePoints = 2; }));
    expect(document.querySelector('.chip.withrep')).toBeNull();
    expect(document.querySelector('.tray')!.textContent).toContain('Influence 2');
  });

  it('G54: the Online game panel folds, keeps its state, sums itself up, and opens when something changes', async () => {
    vi.useFakeTimers();
    const hub = new Hub();
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_owner', level: 'admin' });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(50);
    choose(document.querySelector('[data-row="1"] .ctl'), 'remote');
    click(document.getElementById('start'));
    await vi.advanceTimersByTimeAsync(100);
    // A guest takes the open seat before the game starts.
    const net = (await connect(hub.viewer({ id: 'u_friend', guest: true })))!;
    let games: import('../src/net/protocol').GameInfo[] = [];
    net.watchGames((g) => { games = g; });
    await vi.advanceTimersByTimeAsync(100);
    const hooks = { load() {}, changed() {}, apply(e: Entry) { void e; return 0; } };
    const guest = Session.join(net, hooks, games[0], 'Robin');
    guest.take(1);
    await vi.advanceTimersByTimeAsync(300);
    click(document.getElementById('go'));
    await vi.advanceTimersByTimeAsync(300);
    const panel = () => document.querySelector<HTMLElement>('[data-fold="online"]')!;
    expect(panel().classList.contains('closed')).toBe(false);
    click(panel().querySelector('.foldhead'));
    expect(panel().classList.contains('closed')).toBe(true);
    expect(JSON.parse(localStorage.getItem('mw-folded')!)).toContain('online');
    expect(panel().querySelector('.sum')!.textContent).toMatch(/^Your game · 2 here/);
    // The guest gives up the seat: the panel opens to show it.
    guest.take(-1);
    await vi.advanceTimersByTimeAsync(300);
    expect(panel().classList.contains('closed')).toBe(false);
    expect(panel().textContent).not.toContain('Robin');
    vi.useRealTimers();
  });

  it('G56: Preparation is picked from every card in the draw pile, laid out face up, with how many there are', async () => {
    const s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
    s.pendingTactic = { playerId: 0, kind: 'preparation' };
    const deck = [...s.players[0].deck];
    await show(s);
    // It opens by itself the first time.
    const picks = [...document.querySelectorAll<HTMLElement>('.prepview .prepick')];
    expect(picks).toHaveLength(new Set(deck).size);
    const twice = [...new Set(deck)].filter((id) => deck.filter((x) => x === id).length > 1);
    expect(document.querySelectorAll('.prepview .copies').length).toBe(twice.length);
    // Closed to look at the map, it opens again from the Turn box.
    click(document.querySelector('[data-prep-close]'));
    expect(document.querySelector('.prepview')).toBeNull();
    click(document.querySelector('[data-prepview]'));
    expect(document.querySelector('.prepview')).not.toBeNull();
    // A click on a card takes it.
    const hand = document.querySelectorAll('.hand .card').length;
    const pick = document.querySelectorAll<HTMLElement>('.prepview .prepick')[1];
    const name = pick.getAttribute('title')!.replace(/^Take /, '');
    click(pick);
    expect(document.querySelector('.prepview')).toBeNull();
    expect(document.querySelectorAll('.hand .card').length).toBe(hand + 1);
    expect(document.querySelector('.log')!.textContent).toContain(`Preparation: take ${name}`);
  });

  it('G57: the replay goes back a step at a time, by button or arrow key, down to the first', async () => {
    vi.useFakeTimers();
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Ann', hero: 'Tovak', controller: 'ai' }, { name: 'Bot', hero: 'Arythea', controller: 'ai' }], 4, 2, 20);
    const replayOf = (id: number) => document.querySelector<HTMLButtonElement>(`[data-replay="${id}"]`);
    for (let i = 0; i < 400 && (!replayOf(1) || replayOf(1)!.disabled); i++) vi.advanceTimersByTime(400);
    replayOf(1)!.click();
    const step = () => Number(document.querySelector('.replaybar')!.textContent!.match(/Step (\d+) of/)![1]);
    const total = Number(document.querySelector('.replaybar')!.textContent!.match(/of (\d+)/)![1]);
    expect(total).toBeGreaterThan(2);
    vi.advanceTimersByTime(total * 1200 + 2000);
    expect(step()).toBe(total);
    const prev = () => document.querySelector<HTMLButtonElement>('[data-rp="prev"]')!;
    click(prev());
    expect(step()).toBe(total - 1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(step()).toBe(total - 2);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(step()).toBe(total - 1);
    // It stays paused, and stops at the first step.
    vi.advanceTimersByTime(5000);
    expect(step()).toBe(total - 1);
    for (let i = 0; i < total + 3; i++) click(prev());
    expect(step()).toBe(1);
    expect(prev().disabled).toBe(true);
    click(document.querySelector('[data-rp="next"]'));
    expect(step()).toBe(2);
    vi.useRealTimers();
  });

  it('G59: a card shown at a readable size gets no magnified copy and no copy as a tip; a small one still does', async () => {
    await show(game());
    click(document.querySelector('[data-pile="draw"]'));
    const card = document.querySelector<HTMLElement>('.pilecards .card')!;
    const point = (el: Element) => el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    const { READABLE_CARD } = await import('../src/ui/tooltip');
    card.getBoundingClientRect = () => ({ width: READABLE_CARD + 20, height: 200, top: 0, left: 0, right: 140, bottom: 200, x: 0, y: 0, toJSON() {} });
    point(card);
    const peek = document.getElementById('tippeek');
    expect(!peek || peek.style.display === 'none').toBe(true);
    expect(document.querySelector('#tip .face')).toBeNull();
    // The same card drawn small is magnified while pointed at.
    card.getBoundingClientRect = () => ({ width: 70, height: 110, top: 0, left: 0, right: 70, bottom: 110, x: 0, y: 0, toJSON() {} });
    point(document.body);
    point(card);
    expect(document.getElementById('tippeek')!.style.display).toBe('flex');
  });
});
