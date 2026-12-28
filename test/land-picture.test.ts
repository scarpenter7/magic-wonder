// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Sam, 2026-12-28: the map with the painted set still moved less smoothly than the hand-drawn one. The painted land, and
// every glow and soft shadow on it, is painted once in quiet moments; from then on the finished pictures are only moved.
const PANEL = { w: 1000, h: 500 };
const wrap = () => document.querySelector<HTMLElement>('.mapwrap')!;
const point = (type: string, x: number, y: number) => wrap().dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, buttons: type === 'pointerup' ? 0 : 1 }));
const files: string[] = [];
let copies = 0;

describe('the painted land and its lights are painted once', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    files.length = 0;
    copies = 0;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('mapwrap') ? PANEL.w : 0; });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('mapwrap') ? PANEL.h : 0; });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return (this.classList.contains('mapwrap') ? { left: 0, top: 0, right: PANEL.w, bottom: PANEL.h, width: PANEL.w, height: PANEL.h, x: 0, y: 0 } : { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }) as DOMRect;
    });
  });
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); delete (URL as any).createObjectURL; delete (URL as any).revokeObjectURL; delete (SVGElement.prototype as any).getBBox; });

  /** Give jsdom what a browser has for painting pictures; `blank` is a browser that quietly draws nothing. */
  function canPaint(blank = false): void {
    vi.stubGlobal('Blob', class { constructor(parts: string[]) { files.push(parts.join('')); } });
    (URL as any).createObjectURL = () => 'blob:picture';
    (URL as any).revokeObjectURL = () => undefined;
    vi.stubGlobal('Image', class { src = ''; naturalWidth = 2560; naturalHeight = 2560; decode = () => Promise.resolve(); });
    vi.stubGlobal('DOMMatrix', class { constructor(public m: number[]) {} });
    (SVGElement.prototype as any).getBBox = () => ({ x: -10, y: -10, width: 20, height: 20 });
    const ctx = new Proxy({} as any, { get: (t, k) => k in t ? t[k]
      : k === 'getImageData' ? () => ({ data: new Array(400).fill(blank ? 0 : 255) })
      : k === 'createPattern' ? () => ({ setTransform: () => undefined })
      : k === 'drawImage' ? () => { copies++; } : () => undefined, set: (t, k, v) => { t[k] = v; return true; } });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => done(new (globalThis as any).Blob(['']) as Blob));
  }
  async function game() {
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 7, 2);
    // The finished pictures on the shelf load at once.
    for (let i = 0; i < 400; i++) { await vi.advanceTimersByTimeAsync(40); document.querySelectorAll('#stills image:not([data-in])').forEach((p) => { p.setAttribute('data-in', ''); p.dispatchEvent(new Event('load')); }); }
    return ui;
  }

  it('takes the map\'s own land away once its picture is ready, and carries every painting it needs in it', async () => {
    canPaint();
    await game();
    expect(wrap().classList.contains('pictured')).toBe(true);
    expect(wrap().querySelectorAll('canvas.landpic')).toHaveLength(1);
    // The land is still in the map (hidden by the stylesheet), whole, with every space of it.
    expect(document.querySelectorAll('#map > .land [data-key^="hex-"]').length).toBe(document.querySelectorAll('#map polygon.hex').length);
    const land = files.find((f) => f.includes('data-key="hex-'))!;
    for (const [, id] of land.matchAll(/url\(#([\w-]+)\)/g)) expect(land, id).toContain(`id="${id}"`);
    expect(land).not.toContain('class="hex'); // borders, tokens and buildings stay with the map
    expect(() => { const d = new DOMParser().parseFromString(land, 'image/svg+xml'); if (d.querySelector('parsererror')) throw new Error('not a picture'); }).not.toThrow();
  });

  it('a drag copies and paints nothing: what lies ready is slid', async () => {
    canPaint();
    await game();
    const before = copies;
    const was = wrap().querySelector<HTMLElement>('.landpic')!.style.transform;
    point('pointerdown', 500, 250);
    for (const [x, y] of [[490, 245], [460, 230], [400, 200]]) point('pointermove', x, y);
    expect(copies).toBe(before);
    expect(wrap().querySelector<HTMLElement>('.landpic')!.style.transform).not.toBe(was);
    point('pointerup', 400, 200);
  });

  it('a browser that cannot make the picture keeps the map as it was', async () => {
    canPaint(true);
    await game();
    expect(wrap().classList.contains('pictured')).toBe(false);
    expect(document.querySelector('#map .stillpic')).toBeNull();
    expect(document.querySelector('#map > .land')).not.toBeNull();
  });

  it('a lit piece gives way to its picture, and is still there to point at; words stay words', async () => {
    canPaint();
    const { stillMap, rectOf } = await import('../src/ui/stills');
    document.body.insertAdjacentHTML('beforeend', '<svg><defs><filter id="soft"><feDropShadow/></filter><radialGradient id="g-x"/><clipPath id="c-x"><circle fill="url(#g-x)"/></clipPath></defs></svg>'
      + '<div class="mapwrap"><svg id="map"><g data-key="tok-1"><g class="tokglow" data-group="orc" style="filter: drop-shadow(0 0 1px #f00)"><circle r="10" clip-path="url(#c-x)"/></g><g filter="url(#soft)"><text>3</text></g></g></svg></div>');
    stillMap();
    for (let i = 0; i < 40; i++) { await vi.advanceTimersByTimeAsync(40); document.querySelectorAll('#stills image').forEach((p) => p.dispatchEvent(new Event('load'))); }
    const token = document.querySelector<SVGGElement>('.tokglow')!;
    expect(token.dataset.group).toBe('orc');
    expect(token.style.filter).toBe('');
    expect(token.querySelector('.stillbody > circle')).not.toBeNull();
    expect(token.querySelectorAll('.stillpic')).toHaveLength(1);
    expect(document.querySelector('text')!.parentElement!.getAttribute('filter')).toBe('url(#soft)');
    // Its picture carries what it leans on, also what that leans on in turn.
    expect(files[0]).toContain('id="c-x"');
    expect(files[0]).toContain('id="g-x"');
    // The light round a piece is no part of its place on the screen.
    let shown = '';
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => { shown = token.querySelector<SVGElement>('.stillpic')!.style.display; return {} as DOMRect; });
    rectOf(token.parentElement!);
    expect(shown).toBe('none');
    expect(token.querySelector<SVGElement>('.stillpic')!.style.display).toBe('');
    // Going over the map again changes nothing more.
    stillMap();
    expect(token.querySelectorAll('.stillpic')).toHaveLength(1);
  });
});
