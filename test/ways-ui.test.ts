// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type GameState, type Hex, type Player } from '../src/engine';

// The Move it takes to get to any space, on the map, in its tip and in its panel (Sam, 2026-12-30).

const bare = (s: GameState, k: string, set: Partial<Hex> = {}): void => {
  const h = s.hexes[k];
  for (const x of ['site', 'color', 'enemy', 'rampaging', 'owner', 'garrison', 'ruin'] as const) delete h[x];
  Object.assign(h, { terrain: 'plains' }, set);
};
/** Tovak to act on open plains by day, against a computer hero unless told otherwise. */
function table(set: (s: GameState, p: Player) => void = () => undefined, rival: 'human' | 'ai' = 'ai'): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Tovak', hero: 'Tovak', controller: 'human' }, { name: 'Arythea', hero: 'Arythea', controller: rival }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  for (const k of Object.keys(s.hexes)) bare(s, k);
  Object.assign(s.players[0], { hand: ['march', 'rage'], q: 0, r: 0, movePoints: 0, cardsUsed: 1, actionsTaken: 1 });
  set(s, s.players[0]);
  return s;
}
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const $ = (q: string): HTMLElement | null => document.querySelector<HTMLElement>(q);
const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const hex = (k: string): Element => $(`polygon.hex[data-hex="${k}"]`)!;
function point(el: Element): void {
  for (const type of ['pointerover', 'pointermove']) el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: 10, clientY: 10 }));
  vi.advanceTimersByTime(600);
}
const mark = (): string => text($('#map > .hexcost'));
const words = (): string => [...document.querySelectorAll('#tip .tway > *')].map(text).join(' | ');

describe('the Move it takes, on the screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('with no Move in hand, pointing at any space says it, on the map and in words', async () => {
    await show(table((s) => bare(s, '1,0', { terrain: 'lake' })));
    expect(document.querySelectorAll('polygon.hex.go').length).toBe(0);
    expect(mark()).toBe('');
    point(hex('1,-1'));
    expect(mark()).toBe('2NEED 2 MORE');
    expect(words()).toBe('2 Move to get here | You have 0: 2 more needed.');
    point(hex('2,-2'));
    expect(mark()).toBe('4NEED 4 MORE');
    // Where no walk leads: a cross, and why.
    point(hex('1,0'));
    expect(mark()).toBe('✕');
    expect(words()).toBe('No way onto this lake');
    // One mark at a time, and none where the hero stands.
    expect(document.querySelectorAll('#map .mcost').length).toBe(1);
    point(hex('0,0'));
    expect(mark()).toBe('');
    expect(words()).toBe('');
  });

  it('a token in the middle of a space says it too', async () => {
    await show(table((s) => { bare(s, '2,-2', { rampaging: 'orc', enemy: 'prowlers' }); bare(s, '2,-1', { site: 'keep', garrison: [{ enemyId: 'gargoyle', revealed: false }] }); }));
    point($('#map [data-tokhex="2,-2"] .in')!);
    expect(text($('#tip'))).toContain('Prowlers');
    expect(mark()).toBe('✕');
    expect(words()).toBe('No way in: an enemy holds this space | 2 Move gets you beside it. | You have 0: 2 more needed.');
    point($('#map [data-tokhex="2,-1"] .in')!);
    expect(mark()).toBe('4NEED 4 MORE');
    expect(words()).toContain('4 Move to get here');
  });

  it('the tutorial shows it as a game does', async () => {
    await import('../src/ui/main');
    document.getElementById('tutorial')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const marks = [...document.querySelectorAll('polygon.hex')].map((h) => { point(h); return mark(); });
    expect(marks.filter((m) => m === '').length).toBe(1);
    expect(marks.filter((m) => /^\d+NEED \d+ MORE$/.test(m)).length).toBeGreaterThan(8);
  });

  it('a click opens the panel with the same, and the space keeps its mark while it is looked at', async () => {
    await show(table());
    hex('2,-2').dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(text($('.inspect .tway'))).toBe('4 Move to get hereYou have 0: 4 more needed.');
    expect(text($('#map > .lookcost'))).toBe('4NEED 4 MORE');
    point(hex('1,-1'));
    expect([mark(), text($('#map > .lookcost'))]).toEqual(['2NEED 2 MORE', '4NEED 4 MORE']);
  });

  it('what the Move in hand reaches keeps the mark it has, with the same number in words', async () => {
    await show(table((_, p) => { p.movePoints = 5; }));
    point(hex('2,-2'));
    expect(mark()).toBe('');
    expect(words()).toBe('4 Move to get here | You have 5, so 1 would be left.');
    expect(hex('2,-2').getAttribute('data-walk')).toBe('2,-2');
  });

  it('a far fight is marked with what the walk costs, not with all the Move in hand', async () => {
    await show(table((s, p) => { p.movePoints = 6; bare(s, '2,-2', { site: 'keep', garrison: [{ enemyId: 'prowlers', revealed: false }] }); }));
    expect([...document.querySelectorAll('#map .mcost.far.fight')].map(text)).toEqual(['4']);
    point(hex('2,-2'));
    expect(words()).toBe('4 Move to get here | You have 6. The other 2 would be lost when the fight begins.');
  });

  it('a place for a map tile says what walking there and exploring take', async () => {
    await show(table());
    const tile = $('#map polygon.maybe[data-tile]')!;
    point(tile);
    const n = Number(/^(\d+)NEED \1 MORE$/.exec(mark())![1]);
    expect(n).toBeGreaterThan(1);
    expect(words()).toContain(`${n} Move to explore here`);
  });

  it('on another hero\'s turn it is still the player\'s own walk', async () => {
    await show(table((s, p) => { p.terrain.set.plains = 1; s.turnIndex = s.turnOrder.indexOf(1); }));
    point(hex('1,-1'));
    expect(words()).toBe('2 Move to get here | From where you stand, on your turn, if nothing changes before then.');
    expect(mark()).toBe('2');
  });
});
