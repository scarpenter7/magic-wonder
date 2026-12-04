import { describe, expect, it } from 'vitest';
import { AiHero } from '../src/ai/ai';
import {
  TILE_SIDES, applyAction, createGame, currentPlayerId, exploreSlots, legalActions, nextTileKind, slotHexes, slotOnCoast, upgrade, viewFor,
  type GameState,
} from '../src/engine';

// Where a newly explored tile may go (Ultimate Edition rulebook, Movement step 5; Scenario Book, Wedge Map).

const game = (seed = 4, heroes = ['Tovak', 'Goldyx']): GameState =>
  createGame({ seed, players: heroes.map((hero) => ({ name: hero, hero, controller: 'ai' as const })) });
const key = (i: number, j: number) => `${i},${j}`;
const sides = (s: GameState, i: number, j: number) => TILE_SIDES.filter(([di, dj]) => s.placedTiles[key(i + di, j + dj)]).length;

/** Lay the next tile at (i, j) by hand, as if explored. */
function lay(s: GameState, i: number, j: number): void {
  s.placedTiles[key(i, j)] = s.tileStack.pop()!.id;
}

/** Make the next tile of the deck a Core tile (or a Countryside one). */
function next(s: GameState, kind: 'core' | 'countryside'): void {
  const at = s.tileStack.findIndex((t) => t.kind === kind);
  s.tileStack.push(s.tileStack.splice(at, 1)[0]);
}

describe('placing explored tiles', () => {
  it('opens with the start tile and two beside it, and Countryside on top', () => {
    const s = game();
    expect(Object.keys(s.placedTiles).sort()).toEqual(['0,0', '0,1', '1,0']);
    expect(nextTileKind(s)).toBe('countryside');
    // Three places touch two tiles or a tile that borders two: (1,1) between the two, and the next one out along each coast.
    expect(exploreSlots(s)).toEqual([[0, 2], [1, 1], [2, 0]]);
  });

  it('a Countryside tile never starts a chain of single tiles', () => {
    const s = game();
    lay(s, 2, 0);
    // (3,0) would touch only (2,0), which borders only (1,0): not allowed.
    expect(exploreSlots(s).map(String)).not.toContain('3,0');
    for (const [i, j] of exploreSlots(s)) {
      const ok = sides(s, i, j) >= 2 || TILE_SIDES.some(([di, dj]) => s.placedTiles[key(i + di, j + dj)] && sides(s, i + di, j + dj) >= 2);
      expect(ok, `${i},${j}`).toBe(true);
    }
    // Filling in (1,1) gives (2,0) two neighbours, and (3,0) opens.
    lay(s, 1, 1);
    expect(exploreSlots(s).map(String)).toContain('3,0');
  });

  it('a Core tile needs two tiles beside it and stays off the coastline', () => {
    const s = game();
    lay(s, 2, 0);
    lay(s, 1, 1);
    next(s, 'core');
    expect(nextTileKind(s)).toBe('core');
    const slots = exploreSlots(s);
    expect(slots.length).toBeGreaterThan(0);
    for (const [i, j] of slots) {
      expect(slotOnCoast(i, j), `${i},${j}`).toBe(false);
      expect(sides(s, i, j)).toBeGreaterThanOrEqual(2);
    }
    // (3,0) is open to Countryside but not to Core: it is on the coast.
    expect(slots.map(String)).not.toContain('3,0');
    expect(slots.map(String)).toContain('2,1');
  });

  it('heroes can only explore those places, and only from a space beside one', () => {
    let s = game(7, ['Tovak', 'Arythea']);
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    const id = currentPlayerId(s)!;
    s.players[id].movePoints = 10;
    const legal = new Set(exploreSlots(s).map(String));
    // Stand next to every open place in turn: the place is offered only if the rules allow it.
    for (const k of Object.keys(s.hexes)) {
      const t = structuredClone(s);
      Object.assign(t.players[id], { q: t.hexes[k].q, r: t.hexes[k].r });
      for (const a of legalActions(t)) if (a.type === 'explore') expect(legal.has(`${a.i},${a.j}`), `${a.i},${a.j}`).toBe(true);
    }
  });

  it('a city lands where the rules allow in every game played through', () => {
    for (const seed of [1, 2, 3]) {
      let s = createGame({ seed, players: ['Krang', 'Norowas'].map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 3 });
      const ais = [0, 1].map((i) => new AiHero({ playouts: 4, seed: seed * 7 + i }));
      let steps = 0;
      while (s.phase !== 'gameOver' && steps++ < 3000) {
        const a = ais[currentPlayerId(s)!].choose(s);
        if (a.type === 'explore') {
          const kind = nextTileKind(s);
          if (kind === 'core') expect(slotOnCoast(a.i, a.j)).toBe(false);
          expect(exploreSlots(s).map(String)).toContain(`${a.i},${a.j}`);
        }
        const done = applyAction(s, a);
        ais.forEach((h) => h.observe(done.irreversible));
        s = done.state;
      }
      expect(s.phase).toBe('gameOver');
    }
  }, 120000);
});

describe('when the tile deck is empty', () => {
  /** The deck run dry: every tile laid in a ring so that holes are left. */
  function dry(): GameState {
    const s = game();
    // Lay Countryside along both coasts and one row in, leaving (2,1) as a hole with three or more tiles beside it.
    for (const [i, j] of [[2, 0], [1, 1], [0, 2], [3, 0], [1, 2], [0, 3], [2, 2]]) s.placedTiles[key(i, j)] = 'x';
    s.tileStack = [];
    return s;
  }

  it('keeps the tiles left out at setup', () => {
    const s = game();
    expect(s.spareTiles.countryside.length).toBeGreaterThan(0);
    expect(s.spareTiles.core.length).toBeGreaterThan(0);
    expect(s.spareTiles.core.every((t) => t.kind === 'core' && !t.city)).toBe(true);
    const ids = new Set([...s.tileStack, ...s.spareTiles.countryside, ...s.spareTiles.core].map((t) => t.id));
    for (const id of Object.values(s.placedTiles)) expect(ids.has(id)).toBe(false);
  });

  it('a tile left out at setup fills a hole: a place with three or more tiles beside it', () => {
    const s = dry();
    expect(nextTileKind(s)).toBe('countryside');
    const slots = exploreSlots(s);
    expect(slots.map(String)).toContain('2,1');
    for (const [i, j] of slots) expect(sides(s, i, j)).toBeGreaterThanOrEqual(3);
  });

  it('exploring a hole lays a spare Countryside tile, then non-City Core tiles once those run out', () => {
    let s = game(7, ['Tovak', 'Arythea']);
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    const id = currentPlayerId(s)!;
    for (const [i, j] of [[2, 0], [1, 1], [0, 2], [3, 0], [1, 2], [0, 3], [2, 2]]) {
      const tile = s.tileStack.find((t) => t.kind === 'countryside') ?? s.spareTiles.countryside.pop()!;
      s.tileStack = s.tileStack.filter((t) => t !== tile);
      for (const [n, [q, r]] of slotHexes(i, j).entries()) s.hexes[`${q},${r}`] = { q, r, tileId: tile.id, ...tile.hexes[n], site: undefined, rampaging: undefined } as any;
      s.placedTiles[key(i, j)] = tile.id;
    }
    s.tileStack = [];
    const [q, r] = slotHexes(2, 1)[1];
    const beside = Object.values(s.hexes).find((h) => Math.abs(h.q - q) + Math.abs(h.r - r) + Math.abs(h.q - q + h.r - r) === 2 && !h.tileId.includes('x'))!;
    Object.assign(s.players[id], { q: beside.q, r: beside.r, movePoints: 5 });
    const spare = s.spareTiles.countryside.length;
    const explore = legalActions(s).find((a) => a.type === 'explore' && a.i === 2 && a.j === 1);
    expect(explore).toBeTruthy();
    const done = applyAction(s, explore!);
    expect(done.irreversible).toBe(true);
    expect(done.state.spareTiles.countryside.length).toBe(spare - 1);
    expect(done.state.placedTiles['2,1']).toBeTruthy();

    // With no spare Countryside left, a non-City Core tile from the box, still never on the coast.
    const t = dry();
    t.spareTiles.countryside = [];
    expect(nextTileKind(t)).toBe('core');
    for (const [i, j] of exploreSlots(t)) expect(slotOnCoast(i, j)).toBe(false);
    // And with the box empty too, no more exploring.
    t.spareTiles.core = [];
    expect(nextTileKind(t)).toBeNull();
    expect(exploreSlots(t)).toEqual([]);
  });

  it('the box stays hidden from players, and a game saved before it plays on', () => {
    const s = game();
    const view = viewFor(s, 0) as any;
    expect(view.spareTiles).toBeUndefined();
    expect(view.nextTileKind).toBe('countryside');
    const old = structuredClone(s) as any;
    delete old.spareTiles;
    const back = upgrade(old);
    expect(back.spareTiles).toEqual({ countryside: [], core: [] });
  });
});
