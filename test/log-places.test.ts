// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, legalActions, type Action, type GameState, type Hex } from '../src/engine';
import { actionText, logParts, logText, logWords, placeWords } from '../src/ui/text';
import { orcFight } from './orcfight';

// The log named a space by its coordinates, which mean nothing to a player (Sam, 2026-12-28): it says what the space is,
// and that name leads to it on the map.
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const links = () => [...document.querySelectorAll<HTMLElement>('.log [data-place]')];
const logged = () => $('.log')!.innerHTML.split('<br>').map((l) => { const d = document.createElement('div'); d.innerHTML = l; return d.textContent!; });
const COORDS = /-?\d+,-?\d+/;
const chosen = () => [...document.querySelectorAll<SVGElement>('#map polygon.hex.sel')].map((el) => el.dataset.hex);
/** Where the middle of the map's panel is, and where a space lies, both in the map's own measure. */
const middle = () => { const [x, y, w, h] = document.getElementById('map')!.getAttribute('viewBox')!.split(' ').map(Number); return [x + w / 2, y + h / 2]; };
const width = () => Number(document.getElementById('map')!.getAttribute('viewBox')!.split(' ')[2]);
const lies = (k: string) => {
  const pts = document.querySelector(`#map polygon.hex[data-hex="${k}"]`)!.getAttribute('points')!.split(' ').map((p) => p.split(',').map(Number));
  return [0, 1].map((i) => pts.reduce((n, p) => n + p[i], 0) / pts.length);
};
const inTheMiddle = (k: string) => { const [a, b] = [middle(), lies(k)]; expect(Math.hypot(a[0] - b[0], a[1] - b[1]), `${k} in the middle`).toBeLessThan(1); };

function position(arrange: (s: GameState) => void = () => undefined): GameState {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  arrange(s);
  return s;
}
async function show(state: GameState, log: string[] = [], more: object = {}): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state, log, ai: { playouts: 120, maxMs: 800 }, ...more }));
  await import('../src/ui/main');
}
const beside = (was: GameState): string => { const s = structuredClone(was); s.players[0].movePoints = 20; const a = legalActions(s).find((x) => x.type === 'move') as Extract<Action, { type: 'move' }>; return `${a.q},${a.r}`; };
const farthest = (s: GameState): string => Object.keys(s.hexes).sort((a, b) => { const d = (k: string) => { const [q, r] = k.split(',').map(Number); return Math.abs(q) + Math.abs(r) + Math.abs(q + r); }; return d(b) - d(a); })[0];

describe('a space in words', () => {
  const at = (h: Partial<Hex>) => placeWords({ q: 0, r: 0, terrain: 'plains', tileId: 'x', ...h } as Hex);
  it('names its terrain and its site as the game does elsewhere', () => {
    expect(at({ terrain: 'forest', site: 'den' })).toBe('a forest with a monster den');
    expect(at({ terrain: 'hills' })).toBe('hills');
    expect(at({ terrain: 'desert' })).toBe('a desert');
    expect(at({ site: 'village' })).toBe('plains with a village');
    expect(at({ terrain: 'hills', site: 'mine', color: 'red' })).toBe('hills with a red crystal mine');
    expect(at({ site: 'city', color: 'blue' })).toBe('plains with the blue city');
    expect(at({ terrain: 'swamp', site: 'spawningGrounds' })).toBe('a swamp with spawning grounds');
    expect(at({ terrain: 'wasteland', site: 'ruins' })).toBe('a wasteland with ancient ruins');
    expect(at({ site: 'monastery', burned: true })).toBe('plains with a burned monastery');
    expect(placeWords(undefined)).toBe('another space');
  });
  it('gives nothing away of a token still face down', () => {
    const plain = at({ terrain: 'hills', site: 'keep' });
    expect(at({ terrain: 'hills', site: 'keep', garrison: [{ enemyId: 'swordsmen', revealed: false }] })).toBe(plain);
    expect(at({ terrain: 'hills', site: 'ruins', ruin: { token: 'x', revealed: false } })).toBe('hills with ancient ruins');
  });
  it('stands in the log as a place, in plain words elsewhere, and in lines kept from before', () => {
    const s = position();
    const k = beside(s);
    const [q, r] = k.split(',').map(Number);
    const a: Action = { type: 'move', q, r };
    const name = placeWords(s.hexes[k]);
    expect(actionText(a, s)).toBe(`Move to ${name}`);
    expect(actionText({ ...a, fly: true } as Action, s)).toBe(`Fly to ${name}`);
    expect(logParts(`Sam: ${logText(a, s)}`, s)).toEqual([{ text: 'Sam: Move to ' }, { text: name, at: k }]);
    expect(logWords(logText(a, s), s)).toBe(`Move to ${name}`);
    expect(logParts(`Sam: Move to ${k}`, s)).toEqual([{ text: 'Sam: Move to ' }, { text: name, at: k }]);
    // A space that is not on this map leads nowhere.
    expect(logParts('Sam: Fly to 40,-40', s)).toEqual([{ text: 'Sam: Fly to ' }, { text: 'another space' }]);
    expect(logParts('Sam: End turn', s)).toEqual([{ text: 'Sam: End turn' }]);
  });
});

describe('the log leads to the space', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('writes a move with a link, which puts the space in the middle and selects it', async () => {
    const s = position((x) => { x.players[0].movePoints = 20; });
    await show(s);
    const k = beside(s);
    click($(`#map polygon.hex[data-move="${k}"]`));
    vi.advanceTimersByTime(3000);
    expect(logged()[0]).toBe(`Sam: Move to ${placeWords(s.hexes[k])}`);
    expect(logged().join('\n')).not.toMatch(COORDS);
    expect(links()[0].dataset.place).toBe(k);
    const wide = width();
    click(links()[0]);
    vi.advanceTimersByTime(2000);
    expect(chosen()).toEqual([k]);
    expect($('.inspect')!.dataset.inspect).toBe(k);
    inTheMiddle(k);
    expect(width()).toBeCloseTo(wide, 0);
    // Once more: it stays selected.
    click(links()[0]);
    expect(chosen()).toEqual([k]);
  });

  for (const set of ['drawn', 'midjourney']) for (const turn of ['0', '2']) for (const zoom of ['in', 'out', 'fit']) {
    it(`reaches a space at the very edge of the land (${set}, turned ${turn}, zoom ${zoom})`, async () => {
      localStorage.setItem('mw-visuals', set);
      localStorage.setItem('mw-map-turn', turn);
      const s = position();
      const k = farthest(s);
      await show(s, [`Sam: Move to ${k}`]);
      for (let i = 0; i < 3; i++) click($(`[data-zoom="${zoom}"]`));
      const wide = width();
      click(links()[0]);
      vi.advanceTimersByTime(2000);
      inTheMiddle(k);
      expect(width()).toBeCloseTo(wide, 0);
      expect(chosen()).toEqual([k]);
      // A turn of the map keeps it there, and "follow the hero" lets go of it.
      click($('[data-turn="1"]'));
      vi.advanceTimersByTime(2000);
      inTheMiddle(k);
      click($('[data-zoom="hero"]'));
      vi.advanceTimersByTime(2000);
      expect(Math.hypot(...[0, 1].map((i) => middle()[i] - lies(k)[i]))).toBeGreaterThan(20);
    });
  }

  it('works from the keyboard, and stays on the link', async () => {
    const s = position();
    const k = beside(s);
    await show(s, [`Sam: Move to ${farthest(s)}`, `Sam: Move to ${k}`]);
    for (const key of ['Enter', ' ']) {
      links()[0].focus();
      expect(document.activeElement).toBe(links()[0]);
      const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      links()[0].dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
      expect(chosen()).toEqual([k]);
      expect(document.activeElement).toBe(links()[0]);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(chosen()).toEqual([]);
    }
  });

  it('puts the combat screen away, as Hide does, and the fight goes on from its button', async () => {
    const s = orcFight();
    await show(s, ['Goldyx: Move to 0,0']);
    expect($('.combatscreen')).not.toBeNull();
    click(links()[0]);
    expect($('.combatscreen')).toBeNull();
    expect(chosen()).toEqual(['0,0']);
    click($('[data-combatshow]'));
    expect($('.combatscreen')).not.toBeNull();
    expect(document.querySelectorAll('.cenemy').length).toBe(s.combat!.enemies.length);
  });

  it('closes a pile of cards that stands over the map', async () => {
    const s = position();
    await show(s, [`Sam: Move to ${beside(s)}`]);
    click($('[data-pile="draw"]') ?? $('[data-pile="deck"]'));
    expect($('.pileview')).not.toBeNull();
    click(links()[0]);
    expect($('.pileview')).toBeNull();
    expect(chosen()).toEqual([beside(s)]);
  });

  it('stops a replay to look, and the map follows the turn again when it goes on; an old turn has names too', async () => {
    const g = new Game(position((x) => { x.players[0].movePoints = 20; }));
    const start = g.state;
    const steps: { action: Action; text: string }[] = [];
    for (let i = 0; i < 3; i++) { const a = g.legal().find((x) => x.type === 'move') as Extract<Action, { type: 'move' }>; steps.push({ action: a, text: `Move to ${a.q},${a.r}` }); g.act(a); }
    await show(g.state, [], { turns: [{ pid: 0, round: 1, start, steps, ended: true }] });
    click($('[data-replay="0"]'));
    click($('[data-rp="next"]'));
    click($('[data-rp="pause"]'));
    expect($('.replaybar')!.textContent).toContain('Step 1 of 3');
    expect($('.caption')!.textContent).not.toMatch(COORDS);
    expect($('.log')!.textContent).not.toMatch(COORDS);
    click(links()[0]);
    const k = links()[0].dataset.place!;
    expect(chosen()).toEqual([k]);
    vi.advanceTimersByTime(8000);
    expect($('.replaybar')!.textContent).toContain('Step 1 of 3');
    click($('[data-rp="pause"]'));
    vi.advanceTimersByTime(8000);
    expect($('.replaybar')!.textContent).toContain('Step 3 of 3');
    click($('[data-rp="stop"]'));
    expect($('.replaybar')).toBeNull();
  });

  it('keeps the name of the space as it was when the hero went there, over a reload', async () => {
    const s = position((x) => { x.players[0].movePoints = 20; const [q, r] = beside(x).split(',').map(Number); Object.assign(x.hexes[`${q},${r}`], { site: 'monastery', terrain: 'plains' }); });
    await show(s);
    click($(`#map polygon.hex[data-move="${beside(s)}"]`));
    vi.advanceTimersByTime(3000);
    const kept = JSON.parse(localStorage.getItem('mw-save')!);
    kept.state.hexes[beside(s)].burned = true;
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await show(kept.state, kept.log);
    expect(logged()[0]).toBe('Sam: Move to plains with a monastery');
    expect(currentPlayerId(kept.state)).toBe(0);
    expect(links().length).toBe(1);
  });
});
