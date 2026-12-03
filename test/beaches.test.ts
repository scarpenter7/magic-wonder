// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, type GameState } from '../src/engine';

// G25: sand only where land meets water: the open sea or a lake. Never where water meets water, and lakes inside the
// land get a shore of their own.
const neighbours = (k: string): string[] => {
  const [q, r] = k.split(',').map(Number);
  return [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]].map(([dq, dr]) => `${q + dq},${r + dr}`);
};

describe('beaches', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    localStorage.setItem('mw-visuals', 'midjourney');
  });

  it('lie where land meets the sea or a lake, and nowhere water meets water', async () => {
    const { frontier } = await import('../src/ui/main');
    const s: GameState = createGame({ seed: 11, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }], totalRounds: 4 });
    // A lake on the coast, and one inside the land.
    const before = frontier(s).sides;
    const coastal = before.beach.map(([land]) => land).find((k) => s.hexes[k] && s.hexes[k].terrain !== 'lake' && !s.hexes[k].site)!;
    const onCoast = new Set(before.beach.map(([land]) => land));
    const inland = Object.keys(s.hexes).find((k) => !onCoast.has(k) && k !== coastal && !s.hexes[k].site && neighbours(k).every((n) => s.hexes[n]))!;
    expect(coastal && inland).toBeTruthy();
    s.hexes[coastal] = { ...s.hexes[coastal], terrain: 'lake' };
    s.hexes[inland] = { ...s.hexes[inland], terrain: 'lake' };

    const { sides } = frontier(s);
    const terrain = (k: string) => s.hexes[k]?.terrain;
    // No sand from a lake to the sea, and every other coastal space keeps its beach.
    expect(sides.beach.every(([land]) => terrain(land) !== 'lake')).toBe(true);
    expect(sides.beach.some(([land]) => land === coastal)).toBe(false);
    for (const side of before.beach) if (terrain(side[0]) !== 'lake') expect(sides.beach).toContainEqual(side);
    // A shore on every side where land meets a lake, and none between two lakes.
    const expected = Object.keys(s.hexes).filter((k) => terrain(k) === 'lake')
      .flatMap((lake) => neighbours(lake).filter((n) => s.hexes[n] && terrain(n) !== 'lake').map((n) => [n, lake]));
    expect(sides.shore.length).toBe(expected.length);
    for (const side of expected) expect(sides.shore).toContainEqual(side);
    expect(sides.shore.filter(([n, lake]) => n === inland || lake === inland).length).toBe(neighbours(inland).filter((n) => terrain(n) !== 'lake').length);
    expect(sides.shore.every(([land]) => terrain(land) !== 'lake')).toBe(true);

    // On screen, by night too: the lake shores are drawn, darkened with the night.
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: { ...s, time: 'night' }, log: [], ai: { playouts: 120, maxMs: 800 } }));
    vi.resetModules();
    await import('../src/ui/main');
    document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    const shore = document.querySelectorAll('#map g.beach.lake path');
    expect(shore.length).toBeGreaterThan(0);
    expect(document.querySelector('#map g.beach.lake path[stroke="#0a1440"]')).not.toBeNull();
    expect(document.querySelector('#map g.beach:not(.lake)')).not.toBeNull();
  });

  it('run along the whole coast in the Midjourney set, beside land still to be explored too, with no red line (G30)', async () => {
    const { frontier } = await import('../src/ui/main');
    const s: GameState = createGame({ seed: 11, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], totalRounds: 4 });
    const { sides, coast } = frontier(s);
    // Every side of the coast has sand but where a lake meets the sea, and some of it lies along fogged land.
    const coastSides = coast.split('M').length - 1;
    const lakeCoast = sides.beach.length - coastSides;
    expect(lakeCoast).toBeLessThanOrEqual(0);
    expect(sides.beach.some(([land]) => !s.hexes[land])).toBe(true);
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 11, 4);
    expect(document.querySelector('#map path.coast')).toBeNull();
    const hit = document.querySelector('#map path.coasthit')!;
    expect(hit.getAttribute('d')).toBe(coast);
    hit.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')!.textContent).toContain('No map tile can ever be laid beyond this line');
  });

  it('keep the red coast line in the hand-drawn set', async () => {
    localStorage.setItem('mw-visuals', 'drawn');
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 11, 4);
    expect(document.querySelector('#map path.coast:not(.under)')).not.toBeNull();
    expect(document.querySelector('#map path.coasthit')).toBeNull();
  });
});
