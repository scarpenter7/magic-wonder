// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, neighbors, type Action, type GameState, type Hex, type Player } from '../src/engine';
import { endAnyway } from './panel';

// Rules 9 on the screen (Sam, 2026-12-28, "Yes, allow passing", told that the game would warn before a turn ends on
// another hero's space): the map marks the space, pointing at it and its panel say what stopping there costs, and so do
// the turn panel and the button that ends the turn.

const bare = (s: GameState, k: string, set: Partial<Hex> = {}): void => {
  const h = s.hexes[k];
  for (const x of ['site', 'color', 'enemy', 'rampaging', 'owner', 'garrison', 'ruin'] as const) delete h[x];
  Object.assign(h, { terrain: 'plains' }, set);
};
const me = (s: GameState): Player => s.players[currentPlayerId(s)!];
const rival = (s: GameState): Player => s.players[1 - currentPlayerId(s)!];
function table(set: (s: GameState) => void = () => {}, rules?: number): GameState {
  let s = createGame({ seed: 7, rules, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  for (const k of Object.keys(s.hexes)) bare(s, k);
  Object.assign(me(s), { hand: ['march', 'rage'], q: 0, r: 0, movePoints: 6, cardsUsed: 1, actionsTaken: 1 });
  Object.assign(rival(s), { q: 1, r: 0 });
  set(s);
  return s;
}
const step = (s: GameState, k: string): GameState => applyAction(s, legalActions(s).find((a: Action) => a.type === 'move' && `${a.q},${a.r}` === k)!).state;
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const $ = (q: string): HTMLElement | null => document.querySelector<HTMLElement>(q);
/** What pointing at a space says. */
const tipOf = (k: string): string => {
  $(`polygon.hex[data-hex="${k}"]`)!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
  vi.advanceTimersByTime(600);
  return text($('#tip'));
};

describe('rules 9 on the screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('the map marks another hero\'s space "pass only", over the hero, and says what a turn that ends there costs', async () => {
    const s = table();
    await show(s);
    const space = $('polygon.hex[data-hex="1,0"]')!;
    expect([...space.classList]).toEqual(expect.arrayContaining(['go', 'pass']));
    expect(space.dataset.pass).toBe('1');
    expect(document.querySelectorAll('#map .mpass').length).toBe(1);
    expect(text($('#map .mpass'))).toBe('PASS ONLY');
    // Drawn after the heroes, so that no portrait hides it.
    const hero = $(`#map [data-key="hero-${rival(s).id}"]`)!;
    expect(hero.compareDocumentPosition($('#map .mpass')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tipOf('1,0')).toContain(`Pass through only: ${rival(s).name} is here`);
    expect(tipOf('1,0')).toContain('take 1 Wound, one for each space');
    // Pointing at the hero who stands there says it too, first, and then who they are.
    hero.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    vi.advanceTimersByTime(600);
    expect(text($('#tip'))).toMatch(new RegExp(`^Pass through only: ${rival(s).name} is here.*take 1 Wound.*Level 1`));
    // The space past the other hero is within reach, and unmarked.
    expect([...$('polygon.hex[data-hex="2,-1"]')!.classList]).not.toContain('pass');
    expect($('polygon.hex[data-hex="2,-1"]')!.dataset.walk).toBe('2,-1');
  });

  it('standing there: the panel says it, the place offers nothing, and ending the turn names the Wounds and takes them', async () => {
    const s = step(table((g) => bare(g, '1,0', { site: 'village' })), '1,0');
    const id = currentPlayerId(s)!;
    await show(s);
    expect(text($('[data-passbox]'))).toBe(`You are on ${rival(s).name}'s spaceWalk on, or explore from here. If your turn ends here, you go back to the nearest safe space and take 1 Wound, one for each space.`);
    expect($('.sitebox')).toBeNull();
    const end = $('button[data-act] [data-withdraw]')!;
    expect(text(end)).toBe('You cannot stay here: back to safe ground, 1 Wound');
    end.closest<HTMLElement>('button')!.click();
    // (There is Move left: the question about it says the same.)
    expect(text($('[data-leftover] [data-withdraw]')!)).toBe('You cannot stay here: back to safe ground, 1 Wound');
    endAnyway();
    vi.advanceTimersByTime(9000);
    const after = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    expect([after.players[id].q, after.players[id].r]).toEqual([0, 0]);
    expect(after.players[id].hand).toContain('wound');
    expect(document.body.textContent).toContain('Forced Withdrawal: back to safe ground, 1 Wound taken');
  });

  it('a closed step says why: an owner at home in the keep, or a rampaging enemy it would provoke', async () => {
    await show(table((g) => bare(g, '1,0', { site: 'keep', owner: rival(g).id, garrison: [] })));
    expect($('polygon.hex[data-hex="1,0"]')!.dataset.move).toBeUndefined();
    expect(tipOf('1,0')).toMatch(/(Tovak|Arythea) is at home in this keep, so nobody else can enter it/);
  });

  it('and the enemy it would provoke is named', async () => {
    const s = table((g) => {
      const both = neighbors(0, 0).map(String).find((k) => k !== '1,0' && neighbors(1, 0).map(String).includes(k) && g.hexes[k])!;
      bare(g, both, { enemy: 'prowlers', rampaging: 'orc' });
      me(g).movePoints = 2;
    });
    await show(s);
    expect($('polygon.hex[data-hex="1,0"]')!.dataset.move).toBeUndefined();
    expect(tipOf('1,0')).toMatch(/would provoke the Prowlers.*this step is closed/);
  });

  it('a game begun under rules older than 8 shows none of it (one of rules 8 goes on under rules 9: undo-reload.test.ts)', async () => {
    await show(table(undefined, 7));
    expect($('polygon.hex[data-hex="1,0"]')!.dataset.move).toBeUndefined();
    expect($('.mpass')).toBeNull();
    expect(tipOf('1,0')).not.toContain('Pass through');
  });
});
