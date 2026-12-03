// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

// G16: the map turns by one hex side each way and back. Only where the spaces lie turns; everything standing on them
// stays upright, and clicking, walking and the outlines work just the same. The turn is kept in this browser.
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
/** The centre of every space's outline, as one sorted list. */
const centres = (): string[] => [...document.querySelectorAll('#map polygon.hex')].map((p) => {
  const pts = p.getAttribute('points')!.split(' ').map((xy) => xy.split(',').map(Number));
  return [pts.reduce((a, b) => a + b[0], 0) / pts.length, pts.reduce((a, b) => a + b[1], 0) / pts.length];
}).map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).sort();
/** The same centres turned about the map's origin by `steps` sixths of a turn, clockwise on screen. Every set's spaces
 * are regular hexagons (G24), so one hex side is exactly 60 degrees. */
const turnedBy = (list: string[], steps: number, _set?: string): string[] => list.map((c) => {
  const [x, y] = c.split(',').map(Number); const a = steps * Math.PI / 3;
  return `${Math.round(x * Math.cos(a) - y * Math.sin(a))},${Math.round(x * Math.sin(a) + y * Math.cos(a))}`;
});
const near = (a: string[], b: string[]) => a.length === b.length && a.every((c) => { const [x, y] = c.split(',').map(Number); return b.some((d) => { const [u, v] = d.split(',').map(Number); return Math.abs(x - u) <= 1.5 && Math.abs(y - v) <= 1.5; }); });

describe('turning the map', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  for (const set of ['drawn', 'midjourney']) {
    it(`turns by 60 degrees each way and back, keeping everything upright and playable (${set})`, async () => {
      localStorage.setItem('mw-visuals', set);
      const ui = await import('../src/ui/main');
      ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Ann', hero: 'Goldyx', controller: 'human' }], 7, 2);
      for (let i = 0; i < 12; i++) {
        const next = document.getElementById('ready') ?? (/tactic/i.test(document.querySelector('.turn')?.textContent ?? '') ? document.querySelector('[data-act]') : null);
        if (!next) break;
        click(next);
      }
      const start = centres();
      // Every space is a regular hexagon (G24): its six corners as far from its centre as its sides are long.
      for (const poly of [...document.querySelectorAll('#map polygon.hex')].slice(0, 5)) {
        const pts = poly.getAttribute('points')!.split(' ').map((xy) => xy.split(',').map(Number));
        const cx = pts.reduce((a, p) => a + p[0], 0) / 6, cy = pts.reduce((a, p) => a + p[1], 0) / 6;
        const radii = pts.map(([x, y]) => Math.hypot(x - cx, y - cy));
        const sides = pts.map(([x, y], i) => Math.hypot(x - pts[(i + 1) % 6][0], y - pts[(i + 1) % 6][1]));
        for (const v of [...radii, ...sides]) expect(v).toBeCloseTo(radii[0], 0);
      }
      const turn = (way: string) => click(document.querySelector(`[data-turn="${way}"]`));

      // One step right and every space has gone exactly 60 degrees round the map's centre, clockwise.
      turn('1');
      expect(near(centres(), turnedBy(start, 1, set))).toBe(true);
      expect(localStorage.getItem('mw-map-turn')).not.toBe('0');
      expect(document.querySelector('.turnback')!.textContent).toContain('60°');
      // Nothing on the map is drawn turned: no rotate() anywhere in it.
      expect(document.getElementById('map')!.innerHTML).not.toMatch(/rotate\(/);

      // Left twice is one step left of the usual view, the other way round.
      turn('-1'); turn('-1');
      expect(near(centres(), turnedBy(start, -1, set))).toBe(true);
      const left = centres();

      // Walking on the turned map: a space is clicked and the hero goes there.
      const move = () => Number(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v);
      for (let i = 0; i < 8 && move() < 4; i++) {
        for (const card of [...document.querySelectorAll('.hand .card:not(.dead)')]) {
          click(card.querySelector('.sidetab'));
          const forMove = [...document.querySelectorAll('.sidemenu [data-act]')].find((x) => /Move \d/.test(x.textContent!));
          if (forMove) { click(forMove); break; }
          click(card.querySelector('.sidetab'));
        }
      }
      const step = document.querySelector<SVGElement>('polygon.hex[data-walk]')!;
      const hero = document.querySelector('.turnring')!.closest('[data-key]')!.getAttribute('data-key')!;
      click(step);
      vi.advanceTimersByTime(4000);
      expect(document.querySelector(`[data-key="${hero}"]`)!.getAttribute('data-hex')).toBe(step.dataset.walk);
      // The frontier is still drawn.
      expect(document.querySelectorAll('#map polygon.maybe, #map polygon.ghost').length).toBeGreaterThan(0);

      // A double-click brings back the usual view, which is remembered too.
      document.querySelector('[data-turn="1"]')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
      expect(near(centres(), turnedBy(left, 1, set))).toBe(true);
      expect(localStorage.getItem('mw-map-turn')).toBe('0');
      expect(document.querySelector('.turnback')).toBeNull();
    });
  }

  it('opens turned as it was left', async () => {
    localStorage.setItem('mw-map-turn', '2');
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 7, 2);
    expect(document.querySelector('.turnback')!.textContent).toContain('120°');
  });
});
