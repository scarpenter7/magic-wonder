// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

async function open(arrange: (s: GameState, pid: number) => void = () => undefined): Promise<number> {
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

describe('G107-G111', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G111: the glowing outlines are drawn after the plain ones, the selected space last', async () => {
    await open();
    const polys = () => [...document.querySelectorAll('polygon.hex')];
    const lit = (p: Element) => p.classList.contains('go') || p.classList.contains('fight') || p.classList.contains('sel');
    const first = polys().findIndex(lit);
    if (first >= 0) expect(polys().slice(first).every(lit)).toBe(true);
    click(polys()[0]);
    const after = polys();
    expect(after[after.length - 1].classList.contains('sel')).toBe(true);
  });

  it('G107: cards to pick are the card itself scaled whole, never widened and squashed', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toContain('.rewardpop .rewardpick .face, .rewardpop .rewardpick .face.ucard, .rewardpop .rewardpick .ucard { zoom: 1.36; }');
    expect(css).toContain('.rewardpick .face { zoom: .8; }');
    expect(css).not.toMatch(/\.rewardpick \.face \{ width:/);
  });

  it('G109: Skill tiles are one fixed size like cards, the row never scrolls and shrinks evenly to fit', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toContain('.tabcards.skills .skilltile { width: 150px; height: var(--fh-card);');
    expect(css).toMatch(/\.tabcards \{ overflow: hidden; \}/);
    expect(css).toContain('* var(--tab-fit, 1)); }');
    expect(readFileSync('src/ui/resize.ts', 'utf8')).toContain("row.style.setProperty('--tab-fit', (1 / over).toFixed(3));");
  });

  it('G110: each hero\'s chips, crystals included, sit in one even grid beside the portrait', async () => {
    await open((s) => { for (const p of s.players) p.crystals = { red: 1, blue: 0, green: 0, white: 1 } as never; });
    const hero = document.querySelector('.player')!;
    const grid = hero.querySelector('.phead .pchips')!;
    expect(grid.querySelector('[data-kw="crystal"]')).not.toBeNull();
    expect(grid.querySelectorAll('.chip').length).toBeGreaterThanOrEqual(8);
    expect([...hero.children].filter((c) => c.classList.contains('bar') && c.querySelector('[data-kw="crystal"]')).length).toBe(0);
  });
});
