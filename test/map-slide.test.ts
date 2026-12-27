// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The painted map is costly to draw (Sam, 2026-12-26: moving it was not smooth). When it sets off it is drawn once,
// larger than its panel, and the finished picture is slid behind the panel; at rest just what is seen is drawn.
const PANEL = { w: 1000, h: 500 };
const map = () => document.getElementById('map')! as unknown as HTMLElement;
const wrap = () => document.querySelector<HTMLElement>('.mapwrap')!;
const drawn = () => map().getAttribute('viewBox')!.split(' ').map(Number);
const moved = () => {
  if (map().style.transform === 'none') return { x: 0, y: 0, k: 1 };
  const [, x, y, k] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)(?: scale\(([\d.]+)\))?/.exec(map().style.transform)!;
  return { x: Number(x), y: Number(y), k: k ? Number(k) : 1 };
};
/** The land the panel shows, worked out from what is drawn and where it has been slid. */
const seen = () => {
  const [x, y, w] = drawn();
  const t = moved();
  const scale = (parseFloat(map().style.width) / w) * t.k;
  return { x: x - t.x / scale, y: y - t.y / scale, w: PANEL.w / scale, h: PANEL.h / scale, scale };
};
const inHand = () => { const [x, y, w, h] = drawn(); const s = seen(); return s.x >= x - 1 && s.y >= y - 1 && s.x + s.w <= x + w + 1 && s.y + s.h <= y + h + 1; };
const point = (type: string, x: number, y: number) => wrap().dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 }));

describe('the map slides as one finished picture', () => {
  beforeEach(async () => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('mapwrap') ? PANEL.w : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('mapwrap') ? PANEL.h : 0; });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return (this.classList.contains('mapwrap') ? { left: 0, top: 0, right: PANEL.w, bottom: PANEL.h, width: PANEL.w, height: PANEL.h, x: 0, y: 0 } : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }) as DOMRect;
    });
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 7, 2);
    for (let i = 0; i < 2; i++) document.querySelector<HTMLElement>('[data-zoom="in"]')!.click();
    vi.advanceTimersByTime(500);
  });
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  it('a drag moves the picture under the pointer without drawing it again', () => {
    const before = seen();
    expect(inHand()).toBe(true);
    point('pointerdown', 500, 250);
    point('pointermove', 490, 245);
    const was = drawn();
    for (const [x, y] of [[480, 240], [440, 220], [400, 200]]) {
      point('pointermove', x, y);
      expect(drawn()).toEqual(was);
      expect(wrap().classList.contains('moving')).toBe(true);
    }
    const now = seen();
    expect(moved().k).toBe(1);
    expect((now.x - before.x) * now.scale).toBeCloseTo(100, -0.5);
    expect((now.y - before.y) * now.scale).toBeCloseTo(50, -0.5);
    point('pointerup', 400, 200);
    vi.advanceTimersByTime(500);
    // At rest just what the panel shows is drawn, in the same place.
    expect(wrap().classList.contains('moving')).toBe(false);
    expect(moved()).toEqual({ x: 0, y: 0, k: 1 });
    expect(drawn()[2] * now.scale).toBeCloseTo(PANEL.w, 0);
    expect((seen().x - now.x) * now.scale).toBeCloseTo(0, -0.5);
  });

  it('never shows land that has not been drawn, however far it is dragged', () => {
    for (const [dx, dy] of [[1e5, 0], [-1e5, 0], [0, 1e5], [0, -1e5], [1e5, 1e5]]) {
      point('pointerdown', 500, 250);
      for (const k of [0.002, 0.005, 0.01, 1]) { point('pointermove', 500 + dx * k, 250 + dy * k); expect(inHand(), `${dx},${dy} at ${k}`).toBe(true); }
      point('pointerup', 0, 0);
      vi.advanceTimersByTime(500);
      expect(inHand()).toBe(true);
    }
  });

  it('the wheel stretches the picture, keeps the point under the pointer, and draws it sharp once it rests', () => {
    const was = drawn();
    const before = seen();
    const at = { x: 700, y: 150 };
    const under = (s: ReturnType<typeof seen>) => [s.x + at.x / s.scale, s.y + at.y / s.scale];
    map().dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100, clientX: at.x, clientY: at.y }));
    expect(drawn()).toEqual(was);
    expect(moved().k).toBeCloseTo(1.15, 2);
    const held = under(before), now = under(seen());
    expect(Math.hypot(now[0] - held[0], now[1] - held[1])).toBeLessThan(1);
    vi.advanceTimersByTime(500);
    expect(moved().k).toBe(1);
    expect(seen().scale / before.scale).toBeCloseTo(1.15, 2);
    const rest = under(seen());
    expect(Math.hypot(rest[0] - held[0], rest[1] - held[1])).toBeLessThan(1);
    // Far out again, more land comes into view than was drawn: it is drawn at once, not left bare.
    for (let i = 0; i < 12; i++) { map().dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 100, clientX: at.x, clientY: at.y })); expect(inHand()).toBe(true); }
  });
});
