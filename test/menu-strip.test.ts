// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { HEROES } from '../src/engine';

const click = (el: Element | null) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const heroes = () => [...document.querySelectorAll<HTMLSelectElement>('#rows select.hero')].map((s) => s.value);
const label = (hero: string) => document.querySelector(`[data-pick="${hero}"] .hwho`)!.textContent;

describe('the first screen shows the heroes in tall panels (Midjourney set)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('shows every hero, whole, named, marked with who has chosen it; a click picks a hero for Player 1', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    await import('../src/ui/main');
    const setup = document.querySelector('.setup.title')!;
    expect(setup.classList.contains('withstrip')).toBe(true);
    const cells = [...document.querySelectorAll<HTMLElement>('.herostrip .hcell')];
    expect(cells.map((c) => c.dataset.pick)).toEqual(HEROES);
    for (const c of cells) {
      expect(c.querySelector('svg use')!.getAttribute('href')).toMatch(/^#a-e-midjourney-hero-/);
      expect(c.querySelector('.hname')!.textContent).toBe(c.dataset.pick);
    }
    const [first, second] = heroes();
    expect(label(first)).toBe('Player 1');
    expect(label(second)).toBe('Rival 1');
    expect(document.querySelectorAll('.hcell.chosen').length).toBe(2);
    // A hero nobody has: Player 1 takes it.
    const free = HEROES.find((h) => h !== first && h !== second)!;
    click(document.querySelector(`[data-pick="${free}"]`));
    expect(heroes()).toEqual([free, second]);
    expect(label(free)).toBe('Player 1');
    expect(label(first)).toBe('');
    // The rival's hero: they swap.
    click(document.querySelector(`[data-pick="${second}"]`));
    expect(heroes()).toEqual([second, free]);
    expect(label(free)).toBe('Rival 1');
    // A renamed player shows by their new name.
    const name = document.querySelector<HTMLInputElement>('#rows [data-row="0"] input')!;
    name.value = 'Sam';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    expect(label(second)).toBe('Sam');
    // More heroes: the new rows show too.
    const count = document.getElementById('count') as HTMLSelectElement;
    count.value = '3';
    count.dispatchEvent(new Event('change'));
    expect(label(heroes()[2])).toBe('Rival 2');
  });

  it('leaves the hand-drawn set as it was', async () => {
    localStorage.setItem('mw-visuals', 'drawn');
    await import('../src/ui/main');
    expect(document.querySelector('.herostrip')).toBeNull();
    expect(document.querySelector('.setup.title')!.classList.contains('withstrip')).toBe(false);
  });

  it('carries its two typefaces inside the page, needing nothing from the network', () => {
    const html = readFileSync('dist/index.html', 'utf8');
    for (const face of ["font-family:'MW Cinzel';font-style:normal;font-weight:700", "font-family:'MW Alegreya Sans';font-style:normal;font-weight:400"]) expect(html).toContain(face);
    expect(html).toContain('src:url(data:font/woff2;base64,');
    expect(html).not.toContain('fonts.googleapis.com');
  });
});
