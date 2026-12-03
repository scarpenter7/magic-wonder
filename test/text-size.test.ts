// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// G23: the size of the text is a setting, in steps, kept in this browser. It reaches the page as --ts, which the
// stylesheet zooms everything outside the map by; the labels on the map grow with it, and the side column widens.
describe('the text size setting', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    document.body.removeAttribute('style');
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  const menu = () => document.querySelector<HTMLSelectElement>('select.textsize')!;
  const choose = (v: string) => { menu().value = v; menu().dispatchEvent(new Event('change')); };

  it('is offered on the first screen and in the game, reaches the page, and survives a reload', async () => {
    const ui = await import('../src/ui/main');
    expect([...menu().options].map((o) => o.textContent)).toEqual(['Text: 90%', 'Text: 100%', 'Text: 115%', 'Text: 130%', 'Text: 150%']);
    expect(document.body.style.getPropertyValue('--ts')).toBe('1');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 7, 2);
    const width = () => Number(document.body.style.getPropertyValue('--side-w').replace('px', ''));
    const before = width();
    choose('1.5');
    expect(document.body.style.getPropertyValue('--ts')).toBe('1.5');
    expect(document.body.dataset.text).toBe('150');
    expect(localStorage.getItem('mw-text')).toBe('1.5');
    expect(menu().value).toBe('1.5');
    // The side column widens with its text (as far as the window lets it).
    expect(width()).toBeGreaterThanOrEqual(Math.min(before, 420));

    // A fresh page opens at the size chosen.
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    document.body.removeAttribute('style');
    await import('../src/ui/main');
    expect(document.body.style.getPropertyValue('--ts')).toBe('1.5');
    expect(menu().value).toBe('1.5');
  });

  it('grows the labels on the map but not its pictures', async () => {
    localStorage.setItem('mw-text', '1.3');
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Ann', hero: 'Goldyx', controller: 'human' }], 7, 2);
    const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    for (let i = 0; i < 12; i++) {
      const next = document.getElementById('ready') ?? (/tactic/i.test(document.querySelector('.turn')?.textContent ?? '') ? document.querySelector('[data-act]') : null);
      if (!next) break;
      click(next);
    }
    const move = () => Number(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v);
    for (let i = 0; i < 8 && move() < 4; i++) {
      for (const card of [...document.querySelectorAll('.hand .card:not(.dead)')]) {
        click(card.querySelector('.sidetab'));
        const forMove = [...document.querySelectorAll('.sidemenu [data-act]')].find((x) => /Move \d/.test(x.textContent!));
        if (forMove) { click(forMove); break; }
        click(card.querySelector('.sidetab'));
      }
    }
    const costs = [...document.querySelectorAll('#map g.mcost')];
    expect(costs.length).toBeGreaterThan(0);
    expect(costs.every((c) => c.getAttribute('transform')!.includes('scale(1.3)'))).toBe(true);
    expect(document.querySelector('#map polygon.hex')!.getAttribute('transform')).toBeNull();
  });

  it('zooms everything outside the map, and things placed by script from inside', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    const from = css.indexOf('G23:');
    const rule = css.slice(from, css.indexOf('/* ----', from));
    for (const sel of ['.topbar', '.side > *', '.tray > :not(.hand)', '.mapwrap > .inspect', '.pileview', '.enc-panel', '.guide > *', '.rewardpop > *', '.tiplayer > *', '.setup']) expect(rule, sel).toContain(sel);
    expect(rule).toContain('zoom: calc(var(--hand-scale, 1) * var(--ts) * var(--hand-fit, 1))');
    expect(rule).toMatch(/\.yourturn \{ transform: translate\(-50%, -50%\) scale\(var\(--ts\)\); \}/);
    expect(rule).not.toMatch(/#map|\.mapwrap \{|svg[^;]*zoom/);
  });
});
