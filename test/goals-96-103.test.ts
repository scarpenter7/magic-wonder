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

describe('G101: combat opens as a large screen over the map', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('shows every enemy and every control on the screen, none in the side column, and hides and shows with nothing changed', async () => {
    const { applyAction, legalActions } = await import('../src/engine');
    const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
    let s = tutorialGame();
    for (const step of TUTORIAL) {
      if (step.title === 'Block') break;
      if (!step.want) continue;
      s = structuredClone(applyAction(s, legalActions(s).find((x) => step.want!(x, s))!).state);
      step.after?.(s);
    }
    // (The Skill the lesson lets the learner pick has no part in this.)
    s.players[0].skills = [];
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    const screen = document.querySelector('.mapwrap > .combatscreen')!;
    expect(screen).not.toBeNull();
    // The enemy at full size: its figures and its traits with their rules, readable without pointing.
    const enemy = screen.querySelector('.cenemy')!;
    expect(enemy.querySelector('.cename')!.textContent).toBe('Diggers');
    expect(enemy.querySelectorAll('.cestat').length).toBe(3);
    expect(enemy.querySelector('.traitlist .traititem small')!.textContent!.length).toBeGreaterThan(20);
    expect(screen.querySelector('.cshead .phase.on')!.textContent).toBe('Block');
    // Every control of the fight is on the screen; the side column only says the fight is on. Since 2026-12-08 (Sam)
    // there is no panel beside the enemies: each enemy's choice is under its bar, and above the first enemy stand the
    // hints and the other choices on the left, Undo on the right.
    // (G118: the Peasants' Block is not listed there a second time; one line points at the Units tab, and opens it.)
    expect(screen.querySelector('.turnbox, .cscontrols, .box.combat')).toBeNull();
    expect(screen.querySelector('.cstop [data-act]')).toBeNull();
    expect(screen.querySelector('.cstopleft .tabhint')!.textContent).toBe('Use Units from the tab below.');
    expect(screen.querySelector('.cstopleft .tabhint [data-handtab="units"]')).not.toBeNull();
    expect(screen.querySelector('.cstopright #undo')).not.toBeNull();
    expect(document.querySelector('.sidefoot [data-act], .sidefoot .combat, .sidefoot .turnbox')).toBeNull();
    expect(document.querySelector('.sidefoot .combataside')!.textContent).toContain('Combat is on');
    // Hidden, then shown again: the same fight, in the same phase.
    const before = JSON.parse(localStorage.getItem('mw-save')!).state.combat;
    click(screen.querySelector('[data-combathide]'));
    expect(document.querySelector('.combatscreen')).toBeNull();
    expect(document.querySelectorAll('[data-combatshow]').length).toBe(1);
    click(document.querySelector('.combatshowbar'));
    expect(document.querySelector('.combatscreen .cshead .phase.on')!.textContent).toBe('Block');
    expect(JSON.parse(localStorage.getItem('mw-save')!).state.combat).toEqual(before);
  });
});

describe('G103: one way back to a choice put away', () => {
  it('has no floating second button', async () => {
    const { readFileSync } = await import('node:fs');
    expect(readFileSync('src/ui/main.ts', 'utf8')).not.toContain('rewardfab');
  });
});

describe('G105: defenders of fortified sites show the Fortified trait', () => {
  it('says which walls fortify them, doubly where they are fortified themselves, and nothing on open ground', async () => {
    vi.resetModules();
    localStorage.setItem('mw-visuals', 'midjourney');
    const { enemyCard, traitList } = await import('../src/ui/cards');
    expect(enemyCard('swordsmen', undefined, 'keep')).toContain('Fortified (by the keep)');
    expect(enemyCard('swordsmen')).not.toContain('Fortified (by');
    expect(enemyCard('prowlers', undefined, 'ruins')).not.toContain('Fortified (by');
    const twice = traitList({ attack: 'physical', abilities: ['fortified', 'walls'], resists: [], site: 'city' });
    expect(twice).toContain('Doubly fortified');
    expect(twice.replace(/<[^>]+>/g, '')).toContain('cannot be attacked in the Ranged &amp; Siege phase at all');
    expect(twice).not.toContain('Fortified (by the city)');
    expect(traitList({ attack: 'physical', abilities: ['walls'], resists: [], site: 'mageTower' }).replace(/<[^>]+>/g, '')).toContain('Only Siege attacks hit it');
  });
});

describe('G104: crystal reward rolls say what each die rolled and what it gave', () => {
  it('keeps the dice, and puts each result in words', async () => {
    vi.resetModules();
    const { rollCrystals } = await import('../src/engine/effects');
    const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }], totalRounds: 4 }));
    const s = structuredClone(g.state);
    const p = s.players[0];
    const faces = ['gold', 'black'];
    let k = 0;
    const fame = p.fame;
    rollCrystals(s, p, 2, { pick: <T,>(xs: T[]) => faces[k++] as unknown as T } as never);
    expect(p.crystalRolls).toEqual({ seq: 1, rolls: ['gold', 'black'] });
    expect([p.pendingCrystals, p.fame - fame]).toEqual([1, 1]);
    document.body.innerHTML = '<div id="app"></div>';
    const { rollWords } = await import('../src/ui/main');
    expect(rollWords(['gold', 'black', 'red'])).toBe('Gold (choose a crystal colour), Black (+1 Fame instead of a crystal), Red (a red crystal)');
  });
});
