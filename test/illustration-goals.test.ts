// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, slotHexes, slotInWedge, type GameState } from '../src/engine';

// G6: a dark ocean beyond the coast, and no red coast line. G14: a paper map around it all, never blurred.
// G3, G4: painted icons. G2: painted card materials.
describe('the painted surroundings of the map, icons and cards', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem('mw-visuals', 'midjourney');
  });

  it('lays the ocean a few spaces out from the land, never over land still to be found', async () => {
    const { frontier } = await import('../src/ui/main');
    const s: GameState = createGame({ seed: 11, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }], totalRounds: 4 });
    const { ocean, sea, open } = frontier(s);
    const keys = new Set(ocean.map(([q, r]) => `${q},${r}`));
    // Every space of the shallow sea along the coast lies in the ocean, and so does all the land.
    for (const [q, r] of sea) expect(keys.has(`${q},${r}`)).toBe(true);
    for (const k of Object.keys(s.hexes)) expect(keys.has(k)).toBe(true);
    // The wedge's land not reached yet is left to the paper map: only laid tiles and the places open now are in it.
    const known = new Set([...Object.keys(s.placedTiles), ...open.map(([i, j]) => `${i},${j}`)]);
    const wedgeSpaces = new Map<string, string>();
    for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) if (slotInWedge(i, j)) for (const [q, r] of slotHexes(i, j)) wedgeSpaces.set(`${q},${r}`, `${i},${j}`);
    for (const k of keys) if (wedgeSpaces.has(k)) expect(known.has(wedgeSpaces.get(k)!)).toBe(true);
    expect(ocean.length).toBeGreaterThan(sea.length);
  });

  it('draws the paper map and the ocean by day and night, with the painted icons and card materials', async () => {
    const s: GameState = createGame({ seed: 11, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }], totalRounds: 4 });
    for (const time of ['day', 'night'] as const) {
      localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: { ...s, time }, log: [], ai: { playouts: 120, maxMs: 800 } }));
      vi.resetModules();
      document.body.innerHTML = '<div id="app"></div>';
      await import('../src/ui/main');
      document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(document.querySelector('#map g.paper rect')).not.toBeNull();
      expect(document.querySelector('#map g.ocean')).not.toBeNull();
      // By night the paper is lit as by a lamp: dimmed, still there.
      expect(!!document.querySelector('#map g.paper rect + rect')).toBe(time === 'night');
      // The page is marked so the stylesheet hides the blurred backdrop and the coast line, and dresses the cards.
      for (const cls of ['paper', 'cardtex', 'plock']) expect(document.body.classList.contains(cls)).toBe(true);
      expect(document.body.style.getPropertyValue('--mat-parch')).toContain('data:image');
      // Painted icons in the Heroes panel, the draw and discard piles told apart.
      expect(document.querySelector('.player .chip svg.picon')).not.toBeNull();
      const draw = document.querySelector('[data-count="draw"] svg use')?.getAttribute('href');
      const discard = document.querySelector('[data-count="discard"] svg use')?.getAttribute('href');
      expect(draw && discard && draw !== discard).toBeTruthy();
    }
  });
});
