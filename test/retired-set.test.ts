// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

// G13: the set painted from The Battle for Wesnoth was retired. A player who chose it before opens the game in the
// Midjourney set, with no error, and nothing of the old set is built into the page.
describe('the retired Wesnoth set', () => {
  it('opens a saved Wesnoth choice in the Midjourney set', async () => {
    localStorage.setItem('mw-visuals', 'wesnoth');
    vi.resetModules();
    const { theme, THEMES } = await import('../src/ui/theme');
    expect(theme().id).toBe('midjourney');
    expect(THEMES.map((t) => t.id)).toEqual(['drawn', 'midjourney']);
    localStorage.removeItem('mw-visuals');
  });

  it('builds no Wesnoth picture', async () => {
    const { ART, SETS } = await import('../src/ui/artdata');
    expect(Object.keys(SETS)).toEqual(['midjourney']);
    // Every picture belongs to the Midjourney set, but for the soft masks the map's ground is cut with.
    expect(Object.keys(ART).filter((k) => !k.includes('-midjourney-') && !k.startsWith('m-soft-'))).toEqual([]);
    // And every enemy keeps its whole picture, for its help panel (G21).
    for (const k of Object.values(SETS.midjourney.pic.enemy)) expect(ART[`e-${k}`], k).toBeDefined();
  });
});
