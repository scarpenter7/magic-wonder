// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { decisionPath, distinct, setView, type Leaf } from '../src/ui/choices';
import { actionText } from '../src/ui/text';

const leavesOf = (acts: Action[], all: Action[], s: GameState): Leaf[] => distinct(acts.map((a) => ({ a, index: all.indexOf(a), text: actionText(a, s), path: decisionPath(a, s) })), s);

// Mana Search (night tactic 3): once a turn, before taking mana from the Source, re-roll up to two of its dice,
// depleted (gold) ones first. Sam (2026-12-08) re-rolled two black dice and could not tell that both had been rolled.

type Search = Extract<Action, { type: 'manaSearch' }>;
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

/** Sam's turn at night with Mana Search, the Source showing the colours given. */
function night(colors: string[]): GameState {
  let s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.turnIndex = s.turnOrder.indexOf(0);
  s.time = 'night';
  Object.assign(s.players[0], { tactic: 3, manaSearchUsed: false, diceUsed: 0 });
  s.source = colors.map((color) => ({ color: color as any, takenBy: null, noReroll: false }));
  return s;
}
const searches = (s: GameState) => legalActions(s).filter((a): a is Search => a.type === 'manaSearch').map((a) => [...a.dice].sort());

describe('Mana Search', () => {
  it('offers every die on its own and every pair, two of the same colour included', () => {
    const s = night(['black', 'black', 'blue', 'red']);
    expect(currentPlayerId(s)).toBe(0);
    expect(searches(s)).toEqual(expect.arrayContaining([[0], [1], [2], [3], [0, 1], [0, 2], [1, 2], [1, 3], [2, 3]]));
    expect(searches(s)).toHaveLength(4 + 6);
  });

  it('still takes gold dice first', () => {
    const s = night(['gold', 'black', 'black', 'blue']);
    const all = searches(s);
    expect(all.every((d) => d.includes(0))).toBe(true);
    expect(all).toEqual(expect.arrayContaining([[0], [0, 1], [0, 2], [0, 3]]));
    expect(all).toHaveLength(4);
  });

  it('lets the second of two black dice be ticked on its own', () => {
    const g = new Game(night(['black', 'black', 'blue', 'red']));
    const all = g.legal();
    const leaves = leavesOf(all.filter((a) => a.type === 'manaSearch'), all, g.state);
    const second = setView('manaSearch', leaves, [1], g.state);
    expect(second).toContain('data-act=');
    expect(all[Number(second.match(/data-act="(\d+)"/)![1])]).toEqual({ type: 'manaSearch', dice: [1] });
    const withBlue = setView('manaSearch', leaves, [1, 2], g.state);
    expect([...(all[Number(withBlue.match(/data-act="(\d+)"/)![1])] as Search).dice].sort()).toEqual([1, 2]);
  });

  // Sam (2026-12-28) ticked the white die alone, with a gold one in the Source, and read "Those cannot be re-rolled together".
  it('says why the dice ticked cannot be re-rolled', () => {
    const button = (colors: string[], ticked: number[]): string => {
      const g = new Game(night(colors));
      const all = g.legal();
      const holder = document.createElement('div');
      holder.innerHTML = setView('manaSearch', leavesOf(all.filter((a) => a.type === 'manaSearch'), all, g.state), ticked, g.state);
      const last = [...holder.querySelectorAll('button')].pop()!;
      return `${last.disabled ? 'no' : 'yes'}: ${last.textContent!.trim()}`;
    };
    const sams = ['gold', 'blue', 'white', 'red'];
    expect(button(sams, [])).toBe('no: Tick the dice to re-roll');
    expect(button(sams, [2])).toBe('no: Pick the gold die first');
    expect(button(sams, [1, 2])).toBe('no: Pick the gold die first');
    expect(button(sams, [0, 1, 2])).toBe('no: Two dice at most');
    expect(button(sams, [0])).toMatch(/^yes: /);
    expect(button(sams, [2, 0])).toMatch(/^yes: /);
    // Two gold dice or more: only they can be ticked, one or two of them.
    expect(button(['gold', 'gold', 'gold', 'red'], [0, 1, 2])).toBe('no: Two dice at most');
    // No gold: any die or pair, black ones too.
    expect(button(['black', 'blue', 'white', 'red'], [0])).toMatch(/^yes: /);
    expect(button(['black', 'blue', 'white', 'red'], [0, 1, 2])).toBe('no: Two dice at most');
  });
});

describe('the log after Mana Search', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('says what each re-rolled die became, even a die that came up black again', async () => {
    const s = night(['black', 'black', 'blue', 'red']);
    localStorage.setItem('mw-visuals', 'midjourney');
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    // Tick both black dice and re-roll them.
    // The dice to tick are on show as soon as the turn begins.
    const ticks = () => [...document.querySelectorAll<HTMLElement>('[data-tick]')];
    expect(ticks().length).toBe(4);
    click(ticks().find((t) => t.dataset.tick === '0'));
    click(ticks().find((t) => t.dataset.tick === '1'));
    click(document.querySelector('.pickset button.primary[data-act]'));
    const text = document.querySelector('.log')!.textContent!;
    expect(text).toMatch(/Mana Search rolled black → (red|blue|green|white|gold|black), black → (red|blue|green|white|gold|black)/);
  });
});
