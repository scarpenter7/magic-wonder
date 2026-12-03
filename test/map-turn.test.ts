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
/**
 * The same centres with every space moved one hex side round the map's origin, `steps` times (negative: the other
 * way). Each layout places a space at q·u + r·v; turning moves (q, r) to (-r, q + r). On the drawn map, whose spaces
 * are regular, that is a turn of 60 degrees on screen; the painted map's spaces are wider than tall, so there the
 * land turns by one hex side but not by exactly 60 degrees.
 */
const BASIS: Record<string, [[number, number], [number, number]]> = { drawn: [[34 * Math.sqrt(3), 0], [17 * Math.sqrt(3), 51]], midjourney: [[0, 72], [-54, 36]] };
const turnedBy = (list: string[], steps: number, set: string): string[] => list.map((c) => {
  const [[ux, uy], [vx, vy]] = BASIS[set];
  const [x, y] = c.split(',').map(Number); const det = ux * vy - vx * uy;
  let q = (x * vy - vx * y) / det, r = (ux * y - x * uy) / det;
  for (let i = 0; i < ((steps % 6) + 6) % 6; i++) [q, r] = [-r, q + r];
  return `${Math.round(ux * q + vx * r)},${Math.round(uy * q + vy * r)}`;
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
      const turn = (way: string) => click(document.querySelector(`[data-turn="${way}"]`));

      // One step right and every space has gone one hex side round the map's centre, clockwise.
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
