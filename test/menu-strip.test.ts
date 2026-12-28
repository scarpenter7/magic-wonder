// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { HEROES } from '../src/engine';

const click = (el: Element | null) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const heroes = () => [...document.querySelectorAll<HTMLSelectElement>('#rows select.hero')].map((s) => s.value);
const label = (hero: string) => document.querySelector(`[data-hero-open="${hero}"] .hwho`)!.textContent;

describe('the first screen shows the heroes in tall panels (Midjourney set)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('shows every hero, whole, named, marked with who has chosen it; choosing is done in the rows, not here (Sam, 2026-12-28)', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    await import('../src/ui/main');
    const setup = document.querySelector('.setup.title')!;
    expect(setup.classList.contains('withstrip')).toBe(true);
    const cells = [...document.querySelectorAll<HTMLElement>('.herostrip .hcell')];
    expect(cells.map((c) => c.dataset.heroOpen)).toEqual(HEROES);
    for (const c of cells) {
      expect(c.querySelector('svg use')!.getAttribute('href')).toMatch(/^#a-e-midjourney-hero-/);
      expect(c.querySelector('.hname')!.textContent).toBe(c.dataset.heroOpen);
    }
    const [first, second] = heroes();
    expect(label(first)).toBe('Player 1');
    expect(label(second)).toBe('Rival 1');
    expect(document.querySelectorAll('.hcell.chosen').length).toBe(2);
    // A click on any of them, taken or free, chooses nothing.
    const free = HEROES.find((h) => h !== first && h !== second)!;
    for (const h of [free, second]) { click(document.querySelector(`[data-hero-open="${h}"]`)); click(document.querySelector('[data-hv-close]')); }
    expect(heroes()).toEqual([first, second]);
    // The player's own list does, and the badge follows it.
    const list = document.querySelector<HTMLSelectElement>('#rows [data-row="0"] select.hero')!;
    list.value = free;
    list.dispatchEvent(new Event('change', { bubbles: true }));
    expect(label(free)).toBe('Player 1');
    expect(label(first)).toBe('');
    // A renamed player shows by their new name.
    const name = document.querySelector<HTMLInputElement>('#rows [data-row="0"] input')!;
    name.value = 'Sam';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    expect(label(free)).toBe('Sam');
    // More heroes: the new rows show too.
    const count = document.getElementById('count') as HTMLSelectElement;
    count.value = '3';
    count.dispatchEvent(new Event('change'));
    expect(label(heroes()[2])).toBe('Rival 2');
  });

  it('keeps the heroes still whatever is opened or folded beside them (Sam, 2026-12-26)', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    const rule = (sel: string) => { const at = css.indexOf(`${sel} {`); expect(at, sel).toBeGreaterThan(-1); return css.slice(at, css.indexOf('}', at)); };
    // Their height comes from the window and the text size, never from the words beside them.
    expect(rule('.herostrip')).toMatch(/height: calc\(min\(\(100vh - 36px\) \/ var\(--ts, 1\), var\(--menu\)\) - \d+px\)/);
    expect(rule('.herostrip')).not.toMatch(/min-height|align-self: stretch/);
    // The words scroll by themselves, with their scrollbar's room kept free, so the heroes' width stays too.
    expect(rule('.withstrip .setupmain')).toMatch(/overflow-y: auto/);
    expect(rule('.withstrip .setupmain')).toMatch(/scrollbar-gutter: stable/);
    // The panel's top is set by the window alone: a longer menu grows downwards.
    expect(rule('#app:has(> .setup.title.withstrip)')).toMatch(/align-content: start/);
    expect(rule('#app:has(> .setup.title.withstrip)')).toMatch(/padding-top: calc\(\(100vh - var\(--tall\)\) \/ 2\)/);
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
