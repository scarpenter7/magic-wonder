// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, exploreSlots, neighbors, type GameState } from '../src/engine';

describe('with no tiles left, the sea closes round the land explored (Sam, 2026-12-06)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  const game = (): GameState => createGame({ seed: 11, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }], totalRounds: 4 });
  /** Every space beside the land that is not land itself. */
  const around = (s: GameState): Set<string> => new Set(Object.values(s.hexes).flatMap((h) => neighbors(h.q, h.r).map(([q, r]) => `${q},${r}`)).filter((k) => !s.hexes[k]));

  for (const set of ['midjourney', 'drawn']) {
    it(`${set}: while tiles are left, land still to be found is not sea; with none left, everything beside the land is`, async () => {
      localStorage.setItem('mw-visuals', set);
      const { frontier, mapSvg } = await import('../src/ui/main');
      const s = game();
      const before = frontier(s);
      const wet = new Set(before.sea.map(([q, r]) => `${q},${r}`));
      expect(before.open.length).toBeGreaterThan(0);
      expect([...around(s)].some((k) => !wet.has(k))).toBe(true);

      s.tileStack = [];
      s.spareTiles = { countryside: [], core: [] };
      expect(exploreSlots(s)).toEqual([]);
      const after = frontier(s);
      const sea = new Set(after.sea.map(([q, r]) => `${q},${r}`));
      // Nowhere left to lay a tile, no outline of one, and every space beside the land is sea.
      expect(after.open).toEqual([]);
      expect(after.outlines).toBe('');
      expect([...around(s)].filter((k) => !sea.has(k))).toEqual([]);
      expect(after.sea.length).toBeGreaterThan(before.sea.length);
      // A beach on every side where land that is not a lake meets that sea, and the ocean beyond it all round.
      const sand = new Set(after.sides.beach.map(([land, water]) => `${land}|${water}`));
      for (const h of Object.values(s.hexes)) for (const [q, r] of neighbors(h.q, h.r)) if (!s.hexes[`${q},${r}`] && h.terrain !== 'lake') expect(sand.has(`${h.q},${h.r}|${q},${r}`)).toBe(true);
      const ocean = new Set(after.ocean.map(([q, r]) => `${q},${r}`));
      for (const k of sea) expect(ocean.has(k)).toBe(true);
      // No outline of a place for a tile is left on the map.
      expect(mapSvg(game(), [], false, null)).toContain('class="maybe');
      expect(mapSvg(s, [], false, null)).not.toContain('class="maybe');
    });
  }

  it('a hole that a tile from the box may still fill stays open land', async () => {
    const { frontier } = await import('../src/ui/main');
    const s = game();
    s.tileStack = [];
    const open = exploreSlots(s);
    const edge = frontier(s);
    expect(edge.open).toEqual(open);
    const sea = new Set(edge.sea.map(([q, r]) => `${q},${r}`));
    const { slotHexes } = await import('../src/engine');
    for (const [i, j] of open) for (const [q, r] of slotHexes(i, j)) expect(sea.has(`${q},${r}`)).toBe(false);
  });
});
