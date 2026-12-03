// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, type GameState } from '../src/engine';

// G15: in the Midjourney set the hand panel lies on the map's scene, the day picture by day and the night one by night.
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

describe('the hand panel scene', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem('mw-visuals', 'midjourney');
  });

  it('is marked by day or night, and the set hands both pictures to the stylesheet at full size', async () => {
    const s = createGame({ seed: 5, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }], totalRounds: 4 });
    await show(s);
    expect(document.querySelector('.tray')!.classList.contains('night')).toBe(false);
    for (const name of ['screen-map-day', 'screen-map-night']) expect(document.body.style.getPropertyValue(`--${name}`)).toMatch(/^url\("data:image/);
    const { ART } = await import('../src/ui/artdata');
    // Upscaled and kept 2560 wide, sharp on a wide window (G34).
    expect(ART['b-midjourney-screen-map-day'][1]).toBeGreaterThanOrEqual(2560);

    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    await show({ ...s, time: 'night' });
    expect(document.querySelector('.tray')!.classList.contains('night')).toBe(true);
  });

  it('is styled only for the Midjourney set, with the night picture by night', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/body\[data-theme="midjourney"\]\.screens \.tray \{[^}]*var\(--screen-map-day\)[^}]*cover/);
    expect(css).toMatch(/body\[data-theme="midjourney"\]\.screens \.tray\.night \{[^}]*var\(--screen-map-night\)/);
  });
});
