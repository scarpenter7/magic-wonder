// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, exploreSlots, legalActions, slotOnCoast, type GameState } from '../src/engine';
import { coreRules, tilesHelp, tilesLeft } from '../src/ui/tilesleft';

const game = (n = 2): GameState => createGame({ seed: 11, players: [['Sam', 'Tovak'], ['Bo', 'Goldyx'], ['Kim', 'Krang'], ['Lee', 'Arythea']].slice(0, n).map(([name, hero]) => ({ name, hero, controller: 'human' as const })), totalRounds: 4 });
/** The same game with only its Core tiles still to come. */
const coreNext = (): GameState => { const s = game(); s.tileStack = s.tileStack.filter((t) => t.kind === 'core'); return s; };
const all = (h: ReturnType<typeof tilesHelp>) => [h.title, ...h.lines, h.intro, ...h.rules].join(' ');

describe('how many map tiles of each kind are left (Sam, 2026-12-30)', () => {
  it('counts the deck by kind, as the setup of each number of heroes has it', () => {
    // Full Conquest: 8, 9 or 11 Countryside tiles, two of them face up at the start; one city a hero and one plain Core tile fewer.
    expect([2, 3, 4].map((n) => [tilesLeft(game(n), 'countryside'), tilesLeft(game(n), 'core')])).toEqual([[6, 3], [7, 5], [9, 7]]);
    for (const s of [game(), coreNext()]) expect(tilesLeft(s, 'countryside') + tilesLeft(s, 'core')).toBe(s.tileStack.length);
  });

  it('the Core panel gives the stricter rules, and they are the rules the game plays by', () => {
    const s = coreNext();
    const h = tilesHelp(s, 'core');
    expect(h.title).toBe('Core tiles: 3 left');
    expect(h.lines[0]).toBe('The next tile is a Core tile: the Countryside tiles are all on the map.');
    expect(h.intro).toMatch(/harder to place than a Countryside tile/);
    expect(h.rules[0]).toMatch(/at least two tiles already on the map/);
    expect(h.rules[1]).toMatch(/never be laid on the coast/);
    expect(h.rules).toEqual(coreRules(s).rules);
    for (const [i, j] of exploreSlots(s)) expect(slotOnCoast(i, j)).toBe(false);
    expect(exploreSlots(game()).some(([i, j]) => slotOnCoast(i, j))).toBe(true);
  });

  it('says when each kind comes', () => {
    const s = game();
    expect(tilesHelp(s, 'countryside').lines).toEqual(['The next tile is one of these. The Core tiles come after them.']);
    expect(tilesHelp(s, 'core').lines[0]).toBe('They come after the last Countryside tile.');
    expect(tilesHelp(coreNext(), 'countryside')).toMatchObject({ title: 'Countryside tiles: none left', lines: ['All of them are on the map. Every tile from here on is a Core tile.'] });
  });

  it('tells how many cities have been found, never which tile is next', () => {
    const s = game();
    expect(all(tilesHelp(s, 'core'))).toContain('The cities are on Core tiles: 0 of 2 found so far.');
    const turned = { ...s, tileStack: [...s.tileStack.filter((t) => t.kind === 'core').reverse(), ...s.tileStack.filter((t) => t.kind !== 'core').reverse()] };
    for (const kind of ['core', 'countryside'] as const) expect(tilesHelp(turned, kind)).toEqual(tilesHelp(s, kind));
    const [a, b] = Object.values(s.hexes);
    a.site = 'city';
    expect(all(tilesHelp(s, 'core'))).toContain('1 of 2 found so far');
    b.site = 'city';
    expect(all(tilesHelp(s, 'core'))).toContain('all 2 have been found');
  });

  it('with the deck empty, only holes are filled; with the box empty too, nothing', () => {
    const s = game();
    s.tileStack = [];
    expect(tilesHelp(s, 'core').title).toBe('Core tiles: none left');
    expect(all(tilesHelp(s, 'core'))).toMatch(/only fill a hole.*at least three tiles.*never be laid on the coast/);
    expect(all(tilesHelp(s, 'countryside'))).toMatch(/at least three tiles/);
    s.spareTiles = { countryside: [], core: [] };
    expect(tilesHelp(s, 'core')).toMatchObject({ rules: [], intro: '' });
    expect(tilesHelp(s, 'core').lines[0]).toMatch(/no more land to discover/);
  });
});

const $ = (q: string) => document.querySelector<HTMLElement>(q);
const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
const point = (el: Element | null) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 })); };
const tipText = () => $('#tip')?.textContent ?? '';
const count = (kind: string) => $(`.mapwrap [data-tilesleft="${kind}"] b`)?.textContent;

/** The page, on this game. */
async function open(state: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  // (On Game Juggler it waits in the list of saved games.)
  if ($('#start')) { click($('[data-do="continue"]')); await vi.advanceTimersByTimeAsync(50); }
  if ($('#ready')) click($('#ready'));
}
/** Past the Tactics, to the first hero's turn. */
function toTurn(s: GameState): GameState {
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  return s;
}

for (const set of ['midjourney', 'drawn']) {
  describe(`${set}: the two numbers on the map`, () => {
    beforeEach(() => {
      document.body.innerHTML = '<div id="app"></div>';
      vi.useFakeTimers();
      vi.resetModules();
      localStorage.clear();
      sessionStorage.clear();
      history.replaceState(null, '', '/');
      localStorage.setItem('mw-visuals', set);
    });

    it('stand with the map\'s buttons, and the top bar does not count the tiles a second time', async () => {
      await open(toTurn(game()));
      expect([count('countryside'), count('core')]).toEqual(['6', '3']);
      expect(document.querySelectorAll('.mapctl > .tilesleft > button')).toHaveLength(2);
      expect(document.querySelectorAll('.tilesleft .tilemark polygon')).toHaveLength(14);
      expect($('.topbar')!.textContent).not.toMatch(/tiles left/);
    });

    it('pointing at Core opens its panel; so does the keyboard, which puts it away again', async () => {
      await open(toTurn(game()));
      point($('[data-tilesleft="core"]'));
      expect(tipText()).toContain('Core tiles: 3 left');
      expect($('#tip')!.querySelectorAll('.tilerules li')).toHaveLength(2);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect($('#tip')!.style.display).toBe('none');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
      $('[data-tilesleft="countryside"]')!.focus();
      expect($('#tip')!.style.display).not.toBe('none');
      expect(tipText()).toContain('Countryside tiles: 6 left');
      $('[data-tilesleft="countryside"]')!.blur();
      expect($('#tip')!.style.display).toBe('none');
    });

    it('with a Core tile next, every place on the map gives the Core rules; before that, none does', async () => {
      await open(toTurn(coreNext()));
      expect([count('countryside'), count('core')]).toEqual(['0', '3']);
      for (const el of document.querySelectorAll('#map polygon.maybe, #map polygon.ghost')) { point(el); expect(tipText()).toMatch(/next Core tile.*at least two tiles.*never be laid on the coast/); }
      const shut = document.querySelector('#map polygon.noroom');
      point(shut);
      expect(tipText()).toMatch(/never laid on the coast.*at least two tiles/);
    });
    it('before that, the places say Countryside and nothing of Core tiles', async () => {
      await open(toTurn(game()));
      point(document.querySelector('#map polygon.maybe'));
      expect(tipText()).toContain('The next Countryside tile can be laid here');
      expect(tipText()).not.toMatch(/Core/);
    });

    it('go down as a tile is turned over', async () => {
      let s = toTurn(game());
      const p = s.players[currentPlayerId(s)!];
      // Onto a space beside a place for a tile, with Move for it.
      const { slotHexes, distance } = await import('../src/engine');
      const beside = (h: { q: number; r: number }) => exploreSlots(s).find(([i, j]) => slotHexes(i, j).some(([q, r]) => distance(h.q, h.r, q, r) === 1));
      const near = Object.values(s.hexes).find((h) => !h.site && !h.enemy && h.terrain !== 'lake' && beside(h))!;
      const [i, j] = beside(near)!;
      Object.assign(p, { q: near.q, r: near.r, movePoints: 2 });
      await open(s);
      click($(`#map [data-tile="${i},${j}"]`));
      click($('[data-explore-go]'));
      await vi.advanceTimersByTimeAsync(4000);
      expect([count('countryside'), count('core')]).toEqual(['5', '3']);
    });
  });
}

describe('their place on the map', () => {
  it('goes with the map\'s buttons, to the foot of the map and in every size of text', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/\.mapctl > \.tilesleft \{ position: absolute; right: 0; top: calc\(100% \+ 6px\)/);
    for (const band of ['rewindband', 'mapbanner']) expect(css).toContain(`.mapwrap:has(> .${band}) > .mapctl > .tilesleft`);
    // On a small map, only the picture and the number.
    expect(css).toMatch(/@container \(max-width: 700px\) or \(max-height: 280px\) \{ \.mapctl \.tilecount > span \{ display: none; \}/);
  });
});
