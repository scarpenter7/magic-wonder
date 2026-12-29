// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type GameState } from '../src/engine';
import { edgeSpot } from '../src/ui/herolink';

// Sam, 2026-12-29: "when hovering over players on the map, that should highlight the corresponding player in the right
// hand side and vice versa."
const $ = (at: string) => document.querySelector<HTMLElement>(at);
const over = (el: Element | null, pointerType = 'mouse') => { expect(el).toBeTruthy(); const e = new MouseEvent('pointerover', { bubbles: true, clientX: 5, clientY: 5 }); Object.defineProperty(e, 'pointerType', { value: pointerType }); el!.dispatchEvent(e); };
const click = (el: Element | null) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const piece = (id: number) => $(`#map [data-key="hero-${id}"]`);
const row = (id: number) => $(`.player[data-key="player-${id}"]`);
/** What is lit: pieces on the map and rows of the list (the names in the folded line go by `named`). */
const lit = () => [...document.querySelectorAll<HTMLElement>('.linked[data-key]')].map((el) => el.dataset.key).sort();
const named = () => [...document.querySelectorAll<HTMLElement>('.linked[data-who]')].map((el) => el.textContent);
const both = (id: number) => [`hero-${id}`, `player-${id}`];

function game(): GameState {
  let s = createGame({ seed: 11, players: [
    { name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Arythea', controller: 'human' },
  ], totalRounds: 4 });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  return structuredClone(s);
}

describe.each(['midjourney', 'drawn'])('a hero on the map and in the Heroes list (%s)', (look) => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('mw-visuals', look);
    const s = game();
    // Sam and Ann share a space; Bo stands elsewhere.
    const spot = Object.values(s.hexes).find((h) => !h.enemy && !h.site && !['lake', 'mountain'].includes(h.terrain) && (h.q !== s.players[0].q || h.r !== s.players[0].r))!;
    s.players[2].q = spot.q; s.players[2].r = spot.r;
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
    await import('../src/ui/main');
    click(document.getElementById('ready'));
    expect(row(0)).not.toBeNull();
    expect(lit()).toEqual([]);
  });

  it('pointing at a hero on the map lights up their row, also where two share a space', () => {
    for (const id of [0, 1, 2]) { over(piece(id)!.querySelector('.in')!.lastElementChild); expect(lit()).toEqual(both(id)); }
    over($('#map polygon.hex'));
    expect(lit()).toEqual([]);
  });

  it('pointing anywhere in a row lights up that hero on the map', () => {
    for (const id of [0, 1, 2]) for (const part of ['.hname', '.pport svg', '.pchips .chip']) { over(row(id)!.querySelector(part)); expect(lit()).toEqual(both(id)); }
    over($('.tray'));
    expect(lit()).toEqual([]);
  });

  it('a piece has one line to show, and nothing in the game changes', () => {
    const saved = localStorage.getItem('mw-save');
    for (const id of [0, 1, 2]) expect(!!piece(id)!.querySelector('.heroline')).not.toBe(piece(id)!.querySelector('.in')!.classList.contains('outlined'));
    over(row(1)!.querySelector('.hname'));
    expect(localStorage.getItem('mw-save')).toBe(saved);
  });

  it('stays when the page is drawn again, and works on the folded list by name', () => {
    over(row(2)!.querySelector('.hname'));
    click($('[data-fold="heroes"] .foldhead'));
    expect($('[data-fold="heroes"]')!.classList.contains('closed')).toBe(true);
    over(piece(1)!.querySelector('.in'));
    expect(named()).toHaveLength(1);
    expect(named()[0]).toContain('Ann');
    over($('.sum [data-who="2"]'));
    expect(lit()).toEqual(both(2));
    click(document.getElementById('anim'));
    expect(lit()).toEqual(both(2));
    expect(named()[0]).toContain('Bo');
  });

  it('waits while the map moves, and a finger lights up nothing', () => {
    over(piece(0));
    $('.mapwrap')!.classList.add('moving');
    over(piece(2));
    expect(lit()).toEqual(both(0));
    $('.mapwrap')!.classList.remove('moving');
    over(row(2), 'touch');
    expect(lit()).toEqual([]);
  });

  it('a hero out of sight has a sign at the map\'s edge, for as long as they are pointed at', () => {
    const box = (x: number, y: number, w: number, h: number) => () => ({ left: x, top: y, width: w, height: h, right: x + w, bottom: y + h, x, y }) as DOMRect;
    $('.mapwrap')!.getBoundingClientRect = box(0, 100, 800, 400);
    piece(0)!.getBoundingClientRect = box(300, 300, 20, 40);
    piece(2)!.getBoundingClientRect = box(1190, 280, 20, 40);
    over(row(0));
    expect($('.herooff')).toBeNull();
    over(row(2));
    expect(document.querySelectorAll('.mapwrap > .herooff')).toHaveLength(1);
    expect($('.herooff')!.style.left).toBe('756px');
    expect($('.herooff')!.style.top).toBe('200px');
    expect($('.herooff svg')).not.toBeNull();
    over($('.tray'));
    expect($('.herooff')).toBeNull();
  });
});

describe('the sign at the edge', () => {
  it('stands towards the hero, inside the panel, and points at them', () => {
    expect(edgeSpot({ x: 400, y: 200 }, 800, 400)).toBeNull();
    expect(edgeSpot({ x: 400, y: 900 }, 800, 400)).toEqual({ x: 400, y: 356, turn: 90 });
    const far = edgeSpot({ x: -3000, y: -100 }, 800, 400)!;
    expect(far.x).toBe(44);
    expect(far.y).toBeGreaterThan(44);
    expect(far.y).toBeLessThan(200);
  });
});
