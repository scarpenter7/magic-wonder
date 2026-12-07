// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TILE_SIDES, createGame, exploreSlots, slotInWedge, type GameState } from '../src/engine';
import { noRoom, noRoomHelp, noRoomNote } from '../src/ui/noroom';

const game = (): GameState => createGame({ seed: 11, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }], totalRounds: 4 });
/** The same game with a Core tile next. */
const coreNext = (): GameState => { const s = game(); s.tileStack = [...s.tileStack.filter((t) => t.kind !== 'core'), ...s.tileStack.filter((t) => t.kind === 'core')]; return s; };
const keys = (list: { slot: [number, number] }[]): string[] => list.map((n) => n.slot.join(','));

describe('the map says why a tile place cannot be explored (Sam, 2026-12-06)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('every tile place beside the land is laid, open, or explained', () => {
    for (const s of [game(), coreNext()]) {
      const open = new Set(exploreSlots(s).map((x) => x.join(',')));
      const shut = new Set(keys(noRoom(s)));
      for (const k of Object.keys(s.placedTiles)) {
        const [i, j] = k.split(',').map(Number);
        for (const [di, dj] of TILE_SIDES) {
          const at = `${i + di},${j + dj}`;
          if (!slotInWedge(i + di, j + dj) || s.placedTiles[at]) { expect(shut.has(at)).toBe(false); continue; }
          expect(open.has(at) !== shut.has(at)).toBe(true);
        }
      }
    }
  });

  it('a Core tile next: the places on the coast say so', () => {
    const s = coreNext();
    const shut = noRoom(s);
    expect(keys(shut)).toEqual(['0,2', '2,0']);
    for (const n of shut) {
      expect(n).toMatchObject({ why: 'coast', kind: 'core' });
      expect(noRoomNote(n)).toEqual(['Core tiles cannot', 'be laid on the coast']);
      expect(noRoomHelp(n).title).toBe('No Core tile on the coast');
      expect(noRoomHelp(n).lines.join(' ')).toMatch(/never laid on the coast/);
    }
    // The same places take a Countryside tile.
    expect(noRoom(game())).toEqual([]);
  });

  it('a place at the end of a row of single tiles says it must touch two', () => {
    const s = game();
    s.placedTiles['2,0'] = s.placedTiles['1,0'];
    const far = noRoom(s).find((n) => n.slot.join(',') === '3,0')!;
    expect(far).toMatchObject({ why: 'alone', kind: 'countryside' });
    expect(noRoomNote(far)).toEqual(['A tile here must', 'touch two tiles']);
    expect(noRoomHelp(far).lines.join(' ')).toMatch(/must touch two tiles already on the map, or one tile that itself touches two.*opens when another tile is laid next to it/);
    const c = coreNext();
    c.placedTiles['1,1'] = c.placedTiles['1,0'];
    const alone = noRoom(c).filter((n) => n.why === 'alone');
    expect(alone.length).toBeGreaterThan(0);
    for (const n of alone) expect(noRoomHelp(n).lines[0]).toMatch(/Core tile, which must be laid beside at least two tiles/);
  });

  it('with the deck empty there is nothing to explain: the sea closes round the land', () => {
    const s = coreNext();
    s.tileStack = [];
    expect(noRoom(s)).toEqual([]);
  });

  for (const set of ['midjourney', 'drawn']) {
    it(`${set}: the note is written on the place itself, which is in view, and pointing at it gives the rule`, async () => {
      localStorage.setItem('mw-visuals', set);
      const { mapSvg } = await import('../src/ui/main');
      const box = document.createElement('div');
      box.innerHTML = mapSvg(coreNext(), [], false, null);
      const notes = [...box.querySelectorAll('text.noroomnote')];
      expect(notes.map((t) => t.getAttribute('data-noroom-note'))).toEqual(['0,2', '2,0']);
      expect([...notes[0].querySelectorAll('tspan')].map((t) => t.textContent)).toEqual(['Core tiles cannot', 'be laid on the coast']);
      // All seven spaces of the place carry the rule, and none of them is a place that can be explored.
      const cells = [...box.querySelectorAll('polygon.noroom[data-noroom="2,0"]')];
      expect(cells.length).toBe(7);
      for (const c of cells) expect(c.getAttribute('data-tip')).toBeTruthy();
      // The map's frame takes the note in.
      const [x, y, w, h] = box.querySelector('svg')!.getAttribute('viewBox')!.split(' ').map(Number);
      for (const t of notes) {
        const tx = Number(t.getAttribute('x')); const ty = Number(t.getAttribute('y'));
        expect(tx - 70).toBeGreaterThan(x); expect(tx + 70).toBeLessThan(x + w);
        expect(ty - 12).toBeGreaterThan(y); expect(ty + 30).toBeLessThan(y + h);
      }
      // With a Countryside tile next, nothing is shut and nothing is written.
      box.innerHTML = mapSvg(game(), [], false, null);
      expect(box.querySelector('.noroomnote, .noroom')).toBeNull();
    });
  }
});
