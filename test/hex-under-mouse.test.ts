// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Sam, 2026-12-28: "When you mouse over any hex, there should be a more visible border around that hex (not glowing like
// when you select the hex)."
const mark = () => [...document.querySelectorAll('#map > .hexover polygon')].map((p) => p.getAttribute('points') ?? '');
const over = (el: Element, pointerType = 'mouse') => { const e = new MouseEvent('pointerover', { bubbles: true, clientX: 5, clientY: 5 }); Object.defineProperty(e, 'pointerType', { value: pointerType }); el.dispatchEvent(e); };
const hexes = () => [...document.querySelectorAll<SVGElement>('#map polygon.hex')];

describe.each(['midjourney', 'drawn'])('the space under the mouse (%s)', (look) => {
  beforeEach(async () => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem('mw-visuals', look);
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 7, 2);
  });

  it('has a border round it, on every space, and one at a time', () => {
    expect(mark()).toEqual(['', '']);
    expect(hexes().length).toBeGreaterThan(10);
    for (const h of hexes()) { over(h); expect(mark()).toEqual([h.getAttribute('points'), h.getAttribute('points')]); }
    over(document.querySelector('.tray')!);
    expect(mark()).toEqual(['', '']);
  });

  it('is found through what stands on it, and stays when the page is drawn again', () => {
    const piece = document.querySelector<SVGElement>('#map [data-key^="hero-"]')!;
    const space = document.querySelector(`#map polygon.hex[data-hex="${piece.dataset.hex}"]`)!.getAttribute('points');
    over(piece.firstElementChild!);
    expect(mark()[0]).toBe(space);
  });

  it('a selected space keeps its own look, and selecting works as before', () => {
    const k = hexes()[3].dataset.hex!;
    over(hexes()[3]);
    document.querySelector<SVGElement>(`#map polygon.hex[data-hex="${k}"]`)!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    const now = document.querySelector<SVGElement>(`#map polygon.hex[data-hex="${k}"]`)!;
    expect(now.classList.contains('sel')).toBe(true);
    expect(mark()).toEqual(['', '']);
    const other = hexes().find((h) => h.dataset.hex !== k)!;
    over(other);
    expect(mark()[0]).toBe(other.getAttribute('points'));
  });

  it('changes nothing while the map moves, and leaves nothing under a finger', () => {
    const [a, b] = hexes();
    over(a);
    document.querySelector('.mapwrap')!.classList.add('moving');
    over(b);
    expect(mark()[0]).toBe(a.getAttribute('points'));
    document.querySelector('.mapwrap')!.classList.remove('moving');
    over(b, 'touch');
    expect(mark()[0]).toBe('');
  });
});
