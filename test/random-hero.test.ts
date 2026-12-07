// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HEROES } from '../src/engine';

describe('game setup: a hero drawn at random (Sam, 2026-12-06)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('a random pick never matches a chosen hero nor another random pick', async () => {
    const { drawHeroes, RANDOM_HERO } = await import('../src/ui/main');
    let seed = 9;
    const rand = () => ((seed = (seed * 48271) % 2147483647) % 10000) / 10000;
    const seen = new Set<string>();
    for (let n = 0; n < 400; n++) {
      const got = drawHeroes(['Tovak', RANDOM_HERO, 'Goldyx', RANDOM_HERO], rand);
      expect(got[0]).toBe('Tovak');
      expect(got[2]).toBe('Goldyx');
      expect(new Set(got).size).toBe(4);
      for (const h of got) expect(HEROES).toContain(h);
      seen.add(got[1]);
      seen.add(got[3]);
    }
    // Every hero nobody chose can come up, and only those.
    expect([...seen].sort()).toEqual(HEROES.filter((h) => h !== 'Tovak' && h !== 'Goldyx').sort());
    // Four random picks: four different heroes; the edges of the draw stay in range.
    for (const r of [() => 0, () => 0.999999, () => 1, rand]) {
      const all = drawHeroes([RANDOM_HERO, RANDOM_HERO, RANDOM_HERO, RANDOM_HERO], r);
      expect(new Set(all).size).toBe(4);
      for (const h of all) expect(HEROES).toContain(h);
    }
    expect(drawHeroes(['Arythea', 'Krang'])).toEqual(['Arythea', 'Krang']);
  });

  it('the setup offers Random for every hero, shows a question mark for it, and starts with heroes that differ', async () => {
    const { RANDOM_HERO } = await import('../src/ui/main');
    const rows = () => [...document.querySelectorAll<HTMLElement>('#rows [data-row]')];
    const pick = (row: HTMLElement, value: string) => { const sel = row.querySelector<HTMLSelectElement>('select.hero')!; sel.value = value; sel.dispatchEvent(new Event('change', { bubbles: true })); };
    const count = document.getElementById('count') as HTMLSelectElement;
    count.value = '4';
    count.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rows().length).toBe(4);
    for (const r of rows()) expect([...r.querySelectorAll('select.hero option')].map((o) => o.textContent)).toEqual([...HEROES, 'Random']);
    pick(rows()[0], 'Norowas');
    for (const r of rows().slice(1)) pick(r, RANDOM_HERO);
    expect(rows()[1].querySelector('.fig .figrandom')!.textContent).toBe('?');
    expect(rows()[0].querySelector('.fig .figrandom')).toBeNull();
    // The ⓘ says how it is drawn.
    rows()[1].querySelector<HTMLElement>('[data-heroinfo]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.querySelector('.heroabout')!.textContent).toMatch(/Random hero.*nobody has chosen.*never get the same hero/s);
    for (const r of rows()) (r.querySelector('.ctl') as HTMLSelectElement).value = 'human';
    document.getElementById('start')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const kept = JSON.parse(localStorage.getItem('mw-save')!).state as { players: { hero: string }[] };
    const heroes = kept.players.map((p) => p.hero);
    expect(heroes[0]).toBe('Norowas');
    expect(new Set(heroes).size).toBe(4);
    for (const h of heroes) expect(HEROES).toContain(h);
  });
});
