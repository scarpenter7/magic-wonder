// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, exploreCost, exploreSlots, legalActions, slotHexes, tilesBeside, type GameState } from '../src/engine';
import { askSpot, ringOf, tileOffer } from '../src/ui/tileask';

// Sam, 2026-12-29: "When hovering over a unexplored tile, don't make individual hexes highlight, make the whole tile
// highlight. When clicking it, it should pop up an option to explore only if next to it."
const $ = (at: string) => document.querySelector<HTMLElement>(at);
const all = (at: string) => [...document.querySelectorAll<SVGElement>(at)];
const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
const over = (el: Element) => { const e = new MouseEvent('pointerover', { bubbles: true, clientX: 5, clientY: 5 }); Object.defineProperty(e, 'pointerType', { value: 'mouse' }); el.dispatchEvent(e); };
const tile = (at: string) => $(`#map polygon[data-tile="${at}"]`);
const pop = () => $('.mapwrap > .tileask');
const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();
const saved = () => JSON.parse(localStorage.getItem('mw-save')!).state as GameState;

/** A turn under way, the hero standing beside one or two of the open places, with `move` Move in hand. */
function beside(move: number, change?: (s: GameState) => void): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }], totalRounds: 4 });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  const p = s.players[0];
  const spot = Object.values(s.hexes).find((h) => {
    if (h.enemy || h.site || h.terrain === 'lake' || h.terrain === 'mountain') return false;
    p.q = h.q; p.r = h.r;
    const n = tilesBeside(s, p).length;
    return n > 0 && n < exploreSlots(s).length;
  })!;
  p.q = spot.q; p.r = spot.r; p.movePoints = move;
  change?.(s);
  return s;
}
async function open(s: GameState, look = 'midjourney'): Promise<void> {
  vi.resetModules();
  document.body.innerHTML = '<div id="app"></div>';
  localStorage.setItem('mw-visuals', look);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  expect($('.turnbox')).not.toBeNull();
}

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); sessionStorage.clear(); document.body.innerHTML = '<div id="app"></div>'; });

describe.each(['midjourney', 'drawn'])('an unexplored tile is one thing on the map (%s)', (look) => {
  it('lights up whole, with one border round all seven spaces', async () => {
    const s = beside(2);
    await open(s, look);
    const slots = exploreSlots(s).map(String);
    expect(all('#map [data-tile]').map((t) => t.dataset.tile)).toEqual(slots);
    for (const at of slots) {
      const points = tile(at)!.getAttribute('points')!;
      // Seven spaces side by side have 18 sides between them that face outwards.
      expect(points.split(' ').length).toBe(18);
      over(tile(at)!);
      expect(all('#map > .hexover polygon').map((p) => p.getAttribute('points'))).toEqual([points, points]);
    }
    // An explored space is still pointed at by itself.
    const hex = $('#map polygon.hex')!;
    over(hex);
    expect($('#map > .hexover polygon')!.getAttribute('points')).toBe(hex.getAttribute('points'));
  });

  it('clicked next to the hero, it offers Explore, which lays the tile; nothing happens before that', async () => {
    const s = beside(2);
    await open(s, look);
    const at = String(tilesBeside(s, s.players[0])[0]);
    const placed = Object.keys(s.placedTiles).length;
    click(tile(at));
    expect(words(pop()!)).toContain('Lay the next Countryside tile here. Turning over a tile cannot be undone.');
    expect(tile(at)!.classList.contains('asked')).toBe(true);
    expect(all('#map .asked').length).toBe(1);
    // Closed by its cross, by Esc, by a second click, and by a click on a tile further off.
    const far = exploreSlots(s).map(String).find((k) => !tilesBeside(s, s.players[0]).map(String).includes(k))!;
    for (const shut of [() => click($('[data-explore-no]')), () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), () => click(tile(at)), () => click(tile(far))]) {
      shut();
      expect(pop()).toBeNull();
      expect($('#map .asked')).toBeNull();
      click(tile(at));
      expect(pop()).not.toBeNull();
    }
    click($('[data-explore-go]'));
    vi.advanceTimersByTime(3000);
    expect(pop()).toBeNull();
    const after = saved();
    expect(Object.keys(after.placedTiles).length).toBe(placed + 1);
    expect(after.placedTiles[at]).toBeTruthy();
    expect(after.players[0].movePoints).toBe(0);
  });

  it('clicked from further off, it offers nothing', async () => {
    const s = beside(9);
    await open(s, look);
    const near = tilesBeside(s, s.players[0]).map(String);
    const far = exploreSlots(s).map(String).filter((k) => !near.includes(k));
    expect(far.length).toBeGreaterThan(0);
    for (const at of far) { click(tile(at)); expect(pop()).toBeNull(); expect(tile(at)!.dataset.beside).toBeUndefined(); }
  });
});

describe('what the pop-up says when exploring is not possible yet', () => {
  it('short of Move: what it takes, and it stays open and offers Explore once a card has brought the Move', async () => {
    const s = beside(0, (g) => { g.players[0].hand = ['march', 'rage', 'rage']; });
    await open(s);
    const at = String(tilesBeside(s, s.players[0])[0]);
    click(tile(at));
    expect(words(pop()!)).toContain('Exploring takes 2 Move, and you have 0. Play cards for 2 more.');
    expect(($('[data-explore-go]') as HTMLButtonElement).disabled).toBe(true);
    click($('.hand .card[data-cardid="march"] .zone.basic'));
    vi.advanceTimersByTime(3000);
    expect(($('[data-explore-go]') as HTMLButtonElement).disabled).toBe(false);
    click($('[data-explore-go]'));
    vi.advanceTimersByTime(3000);
    expect(saved().placedTiles[at]).toBeTruthy();
  });

  it('after the turn\'s action: that it waits for the next turn', async () => {
    const s = beside(4, (g) => { g.players[0].actionDone = true; g.players[0].cardsUsed = 1; });
    await open(s);
    click(tile(String(tilesBeside(s, s.players[0])[0])));
    expect(words(pop()!)).toContain('You can explore here next turn.');
    expect(($('[data-explore-go]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('offers exactly what the rules allow, wherever the hero stands', () => {
    const s = beside(0);
    for (const h of Object.values(s.hexes)) for (const movePoints of [0, 1, 2, 5]) {
      const t: GameState = { ...s, players: [{ ...s.players[0], q: h.q, r: h.r, movePoints }] };
      const legal = legalActions(t);
      for (const slot of exploreSlots(t)) {
        const offer = tileOffer(t, currentPlayerId(t)!, String(slot), legal);
        const may = legal.some((a) => a.type === 'explore' && a.i === slot[0] && a.j === slot[1]);
        expect(!!offer?.go).toBe(may);
        const next = slotHexes(...slot).some(([q, r]) => Math.max(Math.abs(q - h.q), Math.abs(r - h.r), Math.abs(q + r - h.q - h.r)) === 1);
        if (!next) expect(offer).toBeNull();
        else if (offer) expect([offer.cost, offer.have, offer.acted]).toEqual([exploreCost(t, t.players[0]), movePoints, false]);
      }
    }
  });
});

describe('its shape and its place', () => {
  it('the ring round spaces that lie together leaves out the sides they share', () => {
    const square = (x: number, y: number): [number, number][] => [[x, y], [x + 10, y], [x + 10, y + 10], [x, y + 10]];
    expect(ringOf([square(0, 0)])).toEqual(square(0, 0));
    expect(ringOf([square(0, 0), square(10, 0)]).length).toBe(6);
  });

  it('the pop-up stands over the tile, under it where there is no room above, and never leaves the panel', () => {
    const [box, panel] = [{ w: 200, h: 100 }, { w: 800, h: 500 }];
    expect(askSpot({ left: 300, top: 200, right: 500, bottom: 380 }, box, panel)).toEqual([300, 92]);
    expect(askSpot({ left: 300, top: 40, right: 500, bottom: 220 }, box, panel)).toEqual([300, 228]);
    for (const x of [-500, 0, 700, 2000]) for (const y of [-500, 0, 400, 2000]) {
      const [l, t] = askSpot({ left: x, top: y, right: x + 200, bottom: y + 180 }, box, panel);
      expect(l).toBeGreaterThanOrEqual(8); expect(t).toBeGreaterThanOrEqual(8);
      expect(l + box.w).toBeLessThanOrEqual(panel.w - 8); expect(t + box.h).toBeLessThanOrEqual(panel.h - 8);
    }
  });
});
