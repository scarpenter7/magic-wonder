// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const point = (el: Element) => el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
const tipText = () => document.getElementById('tip')!.innerHTML;

describe('G27, G28, G29', () => {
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
    // On the first screen, before a game.
    point(document.querySelector('#rows .fig')!);
    expect(tipText()).toContain('svg class="art scene band whole heroscene"');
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

  it('G28: props are small, scattered differently on each space, steady, clear of the middle, and blended in', async () => {
    const { setTheme } = await import('../src/ui/theme');
    setTheme('midjourney');
    const { growthArt, PROP_DEFS } = await import('../src/ui/painted');
    const { ART } = await import('../src/ui/artdata');
    const layouts = new Set<string>();
    for (let q = -6; q <= 6; q++) for (const terrain of ['forest', 'hills', 'wasteland', 'desert', 'swamp']) {
      const art = growthArt(terrain, q, 2 - q);
      expect(growthArt(terrain, q, 2 - q)).toBe(art);
      if (!art) continue;
      layouts.add(art);
      const props = [...art.matchAll(/translate\(([-\d.]+) ([-\d.]+)\)( scale\(-1 1\))?" filter="url\(#tint-(\w+)\)"><use href="#a-([^"]+)" x="[-\d.]+" y="[-\d.]+" width="([\d.]+)"/g)];
      expect(props.length).toBeGreaterThanOrEqual(2);
      for (const [, xs, ys, , tint, key, ws] of props) {
        const [x, y, w] = [Number(xs), Number(ys), Number(ws)];
        expect(tint).toBe(terrain);
        // At most two fifths of the size the picture was built at, inside the space, and off its middle.
        expect(w).toBeLessThanOrEqual(ART[key][1] * 0.45);
        expect(Math.abs(y)).toBeLessThan(18 * Math.sqrt(3));
        expect(Math.abs(x)).toBeLessThanOrEqual(31 - Math.abs(y) / Math.sqrt(3) + 0.1);
        expect((x / 17) ** 2 + ((y - 4) / 15) ** 2).toBeGreaterThanOrEqual(0.99);
      }
      expect(art).toContain('mask="url(#m-propfade)"');
      expect(art).toContain('fill="url(#g-propshadow)"');
    }
    expect(layouts.size).toBeGreaterThan(20);
    // Some spaces are bare; mirror flips occur; by night the tint is the night one.
    expect([...Array(40).keys()].some((i) => growthArt('desert', i, -i) === '')).toBe(true);
    expect([...layouts].some((a) => a.includes('scale(-1 1)'))).toBe(true);
    expect(growthArt('forest', 1, 1, true)).toContain('url(#tint-forest-n)');
    expect(PROP_DEFS).toContain('id="tint-forest-n"');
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
});
