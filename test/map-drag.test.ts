// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

// G26: the map (its spaces and the places tiles may still go) can be dragged a little past each of its edges, so the
// edge and some of what lies beyond it show, but
// never so far that the map is lost from view.
const box = () => document.getElementById('map')!.getAttribute('viewBox')!.split(' ').map(Number);
const extent = () => {
  const pts = [...document.querySelectorAll('#map polygon.hex, #map polygon.maybe, #map polygon.ghost')].flatMap((p) => p.getAttribute('points')!.split(' ').map((xy) => xy.split(',').map(Number)));
  return { x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) };
};
const drag = (dx: number, dy: number) => {
  const wrap = document.querySelector('.mapwrap')!;
  wrap.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 500, clientY: 400, buttons: 1 }));
  wrap.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 500 + dx, clientY: 400 + dy, buttons: 1 }));
  wrap.dispatchEvent(new MouseEvent('pointerup', { bubbles: true }));
};

describe('dragging the map', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  for (const [set, turn] of [['drawn', '0'], ['midjourney', '0'], ['midjourney', '1']]) {
    it(`goes a little past every edge, and no further (${set}, turned ${turn})`, async () => {
      localStorage.setItem('mw-visuals', set);
      localStorage.setItem('mw-map-turn', turn);
      const ui = await import('../src/ui/main');
      ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 7, 2);
      for (let i = 0; i < 4; i++) document.querySelector<HTMLElement>('[data-zoom="in"]')!.click();
      const map = extent();
      // Far to each side: the view stops past the map's edge, by a margin, with most of the view still on the map.
      for (const [dx, dy, check] of [
        [1e5, 0, (b: number[]) => b[0] < map.x0 && b[0] + b[2] * 0.6 > map.x0],
        [-1e5, 0, (b: number[]) => b[0] + b[2] > map.x1 && b[0] + b[2] * 0.4 < map.x1],
        [0, 1e5, (b: number[]) => b[1] < map.y0 && b[1] + b[3] * 0.6 > map.y0],
        [0, -1e5, (b: number[]) => b[1] + b[3] > map.y1 && b[1] + b[3] * 0.4 < map.y1],
      ] as [number, number, (b: number[]) => boolean][]) {
        drag(dx, dy);
        expect(check(box()), `${dx},${dy}: ${box().join(' ')} vs ${JSON.stringify(map)}`).toBe(true);
      }
      // Follow hero brings the view back around the hero.
      document.querySelector<HTMLElement>('[data-zoom="hero"]')!.click();
      const b = box();
      const hero = document.querySelector('.turnring')!.closest('[data-key]')!.getAttribute('data-state')!.split(',').map(Number);
      expect(hero[0] > b[0] && hero[0] < b[0] + b[2] && hero[1] > b[1] && hero[1] < b[1] + b[3]).toBe(true);
    });
  }
});
