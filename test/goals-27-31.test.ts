// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const point = (el: Element) => el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
const tipText = () => document.getElementById('tip')!.innerHTML;

describe('G27 to G31', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G27: a hero\'s help panel shows the whole painting in the Midjourney set, and the figure in the hand-drawn one', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    const { ART, SETS } = await import('../src/ui/artdata');
    for (const k of Object.values(SETS.midjourney.pic.hero)) expect(ART[`e-${k}`], k).toBeDefined();
    const ui = await import('../src/ui/main');
    // On the first screen the pictures open nothing on pointing (G78); the ⓘ beside the hero opens who they are.
    point(document.querySelector('#rows .fig')!);
    expect(document.getElementById('tip')?.style.display ?? 'none').not.toBe('flex');
    document.querySelector<HTMLElement>('#rows [data-heroinfo]')!.click();
    expect(document.getElementById('heroview')!.textContent).toContain('Starts with the usual sixteen cards');
    document.querySelector<HTMLElement>('[data-hv-close]')!.click();
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 7, 2);
    // From the map and from the Heroes panel.
    for (const el of [document.querySelector('#map [data-key^="hero-"]')!, document.querySelector('[data-key^="portrait-"]')!]) {
      point(el);
      expect(tipText()).toMatch(/href="#a-e-midjourney-hero-(Tovak|Goldyx)"/);
      document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    }
    const { setTheme } = await import('../src/ui/theme');
    setTheme('drawn');
    const { wholeOf } = await import('../src/ui/painted');
    expect(wholeOf('Tovak', 'hero')).toBeNull();
  });

  it('G28, as revised by Sam (2026-12-03): each terrain is told by its ground; a mountain is one towering peak', async () => {
    const { setTheme } = await import('../src/ui/theme');
    setTheme('midjourney');
    const { growthArt } = await import('../src/ui/painted');
    // No trees, rocks or reeds pasted on: the painted ground of forest, hills, wasteland, desert and swamp says it all.
    for (let q = -6; q <= 6; q++) for (const terrain of ['forest', 'hills', 'wasteland', 'desert', 'swamp', 'plains', 'lake']) expect(growthArt(terrain, q, 2 - q)).toBe('');
    // A mountain carries one peak, the same every time it is drawn, darkened with the night.
    const peak = growthArt('mountain', 2, 1);
    expect(peak).toBe(growthArt('mountain', 2, 1));
    expect(peak.match(/<use href="#a-[^"]*prop-mountain/g)?.length).toBe(1);
    expect(growthArt('mountain', 2, 1, true)).toContain('url(#tint-mountain-n)');
  });

  it('G29: the Source dice sit above the hand, not in the top bar, and the tutorial points there', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 7, 2);
    expect(document.querySelector('.topbar .dice')).toBeNull();
    const dice = document.querySelectorAll('.tray .res .dice [data-key^="die-"]');
    expect(dice.length).toBeGreaterThan(0);
    const res = document.querySelector('.tray .res')!.textContent!;
    expect(res.indexOf('Crystals')).toBeLessThan(res.indexOf('Source'));
    point(dice[0]);
    expect(document.getElementById('tip')!.textContent).toContain('mana dice in the Source');
    const { TUTORIAL } = await import('../src/ui/tutorial');
    const spots = TUTORIAL.map((t) => t.spot ?? '').filter((s) => s.includes('.dice'));
    expect(spots.length).toBe(2);
    expect(spots.every((s) => s.includes('.res .dice') && !s.includes('.topbar'))).toBe(true);
  });

  it('G31: every site\'s info panel holds all its rows, and scrolls rather than clipping them', async () => {
    for (const set of ['midjourney', 'drawn']) {
      vi.resetModules();
      document.body.innerHTML = '<div id="app"></div>';
      localStorage.setItem('mw-visuals', set);
      const ui = await import('../src/ui/main');
      ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 21, 2);
      let opened = 0;
      for (const hex of [...document.querySelectorAll<SVGElement>('#map polygon.hex')]) {
        hex.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        const panel = document.querySelector('.inspect');
        if (!panel) continue;
        opened++;
        // Its rows are all there: the site or terrain first, each with its name and line.
        const rows = [...panel.querySelectorAll('.irow')];
        expect(rows.length).toBeGreaterThan(0);
        for (const r of rows) expect(r.textContent!.trim().length).toBeGreaterThan(0);
        document.querySelector<HTMLElement>('[data-inspect-close]')?.click();
      }
      expect(opened).toBeGreaterThan(10);
    }
    // The panel scrolls past the room it has, nothing in it may shrink, and its picture gives up height on a short map.
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    const g31 = css.slice(css.indexOf('G31:'));
    expect(g31).toContain('.mapwrap { container-type: size; }');
    expect(g31).toMatch(/\.inspect > svg\.scene[^{]*\{ max-height: clamp\(40px, 24cqh, 170px\)/);
    expect(g31).toContain('.inspect > * { flex-shrink: 0; }');
    for (const sheet of ['style-classic.css', 'style-storybook.css']) expect(readFileSync(`src/ui/${sheet}`, 'utf8')).toMatch(/\.inspect \{[^}]*max-height: calc\(100% - 16px\); overflow: auto;/);
  });
});
