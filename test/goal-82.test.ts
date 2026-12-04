// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const badge = (kind: string) => document.querySelector(`.handtabs [data-handtab="${kind}"] .newbadge`);

/** A game whose hero has two Skills and three Units, and had seen only `seen` of them. */
async function open(visuals: string, seen?: (pid: number) => unknown): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s: GameState = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  s.players[pid].skills = [{ id: 'goldyx-freezing-power', flipped: false, usedThisTurn: false } as never, { id: 'goldyx-potion-making', flipped: false, usedThisTurn: false } as never];
  s.players[pid].units = [{ id: 'peasants', spent: false, wounds: 0 } as never, { id: 'foresters', spent: false, wounds: 0 } as never, { id: 'peasants', spent: false, wounds: 0 } as never];
  localStorage.setItem('mw-visuals', visuals);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 }, ...(seen ? { seen: seen(pid) } : {}) }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('G82: a badge on the Skills and Units tabs when something new arrives', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('a hero seen for the first time has nothing new', async () => {
    await open('midjourney');
    expect(badge('skills')).toBeNull();
    expect(badge('units')).toBeNull();
  });

  for (const visuals of ['midjourney', 'drawn']) {
    it(`(${visuals}) a tab with something new says New, without a count, until the player has opened it`, async () => {
      await open(visuals, (pid) => ({ [pid]: { skills: ['goldyx-freezing-power'], units: { peasants: 1 } } }));
      expect(badge('skills')!.textContent).toBe('New');
      expect(badge('units')!.textContent).toBe('New');
      expect(badge('units')!.classList.contains('glow')).toBe(true);
      // Inside the tab nothing is singled out (Sam, 2026-12-04).
      click(document.querySelector('.handtabs [data-handtab="units"]'));
      expect(badge('units')).toBeNull();
      expect(document.querySelector('.tabcards .newtag, .tabcards .fresh')).toBeNull();
      expect(badge('skills')!.textContent).toBe('New');
      click(document.querySelector('.handtabs [data-handtab="skills"]'));
      expect(document.querySelector('.tabcards .newtag, .tabcards .fresh')).toBeNull();
      // Units were seen on leaving them; Skills once the hand is back.
      expect(badge('units')).toBeNull();
      click(document.querySelector('.handtabs [data-handtab="hand"]'));
      expect(badge('skills')).toBeNull();
      expect(badge('units')).toBeNull();
    });
  }

  it('what was seen is kept with the game', async () => {
    const pid = await open('midjourney', (p) => ({ [p]: { skills: [], units: {} } }));
    click(document.querySelector('.handtabs [data-handtab="skills"]'));
    click(document.querySelector('.handtabs [data-handtab="hand"]'));
    const kept = JSON.parse(localStorage.getItem('mw-save')!);
    expect(kept.seen[pid].skills).toEqual(['goldyx-freezing-power', 'goldyx-potion-making']);
    expect(kept.seen[pid].units).toEqual({});
  });

  it('another hero\'s tabs, looked at through their icons, carry no badge', async () => {
    const pid = await open('midjourney', (p) => ({ [p]: { skills: [], units: {} } }));
    const other = document.querySelector<HTMLElement>(`[data-herotab="skills"][data-hero="${1 - pid}"]`);
    click(other);
    expect(document.querySelector('.handtabs .tabwho')).not.toBeNull();
    expect(document.querySelector('.handtabs .newbadge')).toBeNull();
  });
});
