// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('the first screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G36: changing the number of heroes keeps the players already set up', async () => {
    await import('../src/ui/main');
    const rows = () => [...document.querySelectorAll<HTMLElement>('#rows [data-row]')];
    const read = () => rows().map((r) => [r.querySelector('input')!.value, r.querySelector<HTMLSelectElement>('select.hero')!.value, r.querySelector<HTMLSelectElement>('select.ctl')!.value]);
    const set = (i: number, name: string, hero: string, ctl: string) => {
      const r = rows()[i];
      r.querySelector('input')!.value = name;
      const h = r.querySelector<HTMLSelectElement>('select.hero')!; h.value = hero; h.dispatchEvent(new Event('change', { bubbles: true }));
      r.querySelector<HTMLSelectElement>('select.ctl')!.value = ctl;
    };
    const count = (n: number) => { const c = document.querySelector<HTMLSelectElement>('#count')!; c.value = String(n); c.dispatchEvent(new Event('change')); };
    set(0, 'Sam', 'Krang', 'human');
    set(1, 'Ann', 'Wolfhawk', 'human');
    const first = read();
    count(4);
    expect(read().slice(0, 2)).toEqual(first);
    expect(rows()).toHaveLength(4);
    // New rows take heroes nobody has, "Rival N" and AI.
    const added = read().slice(2);
    expect(added.map((r) => r[0])).toEqual(['Rival 2', 'Rival 3']);
    expect(added.every((r) => r[2] === 'ai')).toBe(true);
    expect(new Set(read().map((r) => r[1])).size).toBe(4);
    set(2, 'Bo', 'Arythea', 'human');
    const three = read().slice(0, 3);
    count(3);
    expect(read()).toEqual(three);
    count(2);
    expect(read()).toEqual(first);
    // The picture beside each kept row is its own hero's; pointing at it opens nothing (G78).
    rows()[0].querySelector('.fig')!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')).toBeNull();
    expect(rows()[0].querySelector('.fig')!.innerHTML).toContain('Krang');
  });

  it('G35: the buttons and the two menus stand in rows of their own, with gaps', async () => {
    localStorage.setItem('mw-visuals', 'drawn');
    await import('../src/ui/main');
    const btns = document.querySelector('.setup .setupbtns')!;
    expect([...btns.children].map((b) => b.textContent!.trim())).toEqual(['Start game', 'Play the tutorial', 'Import a save file', '★ How to win', '📖 Encyclopedia']);
    const menus = document.querySelector('.setup .setupmenus')!;
    expect(menus.querySelectorAll('select.visuals, select.textsize')).toHaveLength(2);
    expect(btns.querySelector('select')).toBeNull();
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/\.setup \.setupbtns, \.setup \.setupmenus \{ display: flex; flex-wrap: wrap; align-items: center; gap: 10px 12px; \}/);
  });
});
