// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../src/engine';

describe('a space\'s guards stand close together (Sam, 2026-12-06)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  for (const set of ['midjourney', 'drawn']) {
    it(`${set}: two, three and four tokens each overlap their neighbour a little, and none is hidden`, async () => {
      localStorage.setItem('mw-visuals', set);
      const ui = await import('../src/ui/main');
      const s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
      const h = Object.values(s.hexes).find((x) => !x.site && x.terrain !== 'lake' && x.terrain !== 'mountain' && !x.enemy && (x.q !== 0 || x.r !== 0))!;
      h.site = 'keep';
      const steps = (n: number) => {
        h.garrison = ['prowlers', 'diggers', 'cursed-hags', 'wolf-riders'].slice(0, n).map((enemyId) => ({ enemyId, revealed: false }));
        const box = document.createElement('div');
        box.innerHTML = `<svg>${ui.mapSvg(s, [], false, null)}</svg>`;
        const xs = [...box.querySelectorAll(`[data-tokhex="${h.q},${h.r}"]`)].map((g) => Number(/translate\((-?[\d.]+)/.exec(g.getAttribute('transform')!)![1]));
        expect(xs.length).toBe(n);
        // Centred on the space.
        expect(Math.abs(xs[0] + xs[n - 1])).toBeLessThan(0.2);
        return xs.slice(1).map((x, i) => x - xs[i]);
      };
      // A token is 26 across: a step under that is an overlap; well over half of each token stays in view.
      for (const d of steps(2)) expect(d).toBeCloseTo(24, 1);
      for (const d of steps(3)) expect(d).toBeCloseTo(22, 1);
      for (const d of steps(4)) { expect(d).toBeLessThan(22); expect(d).toBeGreaterThan(17); }
    });
  }
});
