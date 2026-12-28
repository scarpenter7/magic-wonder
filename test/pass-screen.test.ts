// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, ENEMY, type Action, type GameState } from '../src/engine';
import { capture, play } from '../src/ui/animate';
import { setTempo, skipAll } from '../src/ui/fx';
import { standing } from '../src/ui/standing';

// Sam, 2026-12-27: when the screen was passed to the next player, every monster on the map seemed to shatter. The
// page in between shows no map, and a token no longer on the screen was taken for a monster beaten.
const realRect = Element.prototype.getBoundingClientRect;
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  (Element.prototype as any).animate = () => ({ finish() { /* nothing runs here */ }, addEventListener() { /* no events here */ } });
  Element.prototype.getBoundingClientRect = () => ({ left: 100, top: 100, right: 160, bottom: 160, width: 60, height: 60, x: 100, y: 100, toJSON: () => ({}) }) as DOMRect;
});
afterEach(() => {
  skipAll();
  setTempo(1);
  vi.useRealTimers();
  delete (Element.prototype as any).animate;
  Element.prototype.getBoundingClientRect = realRect;
  document.body.innerHTML = '';
});

const broken = (): number => document.querySelectorAll('#fx .crumble').length;
const orc = Object.values(ENEMY).find((e) => e.group === 'orc')!.id;
const base = (): GameState => createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Ann', hero: 'Arythea', controller: 'human' }] });
/** A game with one orc band roaming, and the same game without it. */
function pair(): { with_: GameState; without: GameState; key: string } {
  const with_ = base();
  for (const h of Object.values(with_.hexes)) { delete h.enemy; delete h.garrison; }
  const without = structuredClone(with_);
  const h = Object.values(with_.hexes)[0];
  h.enemy = orc;
  return { with_, without, key: `tok-${h.q},${h.r}-${orc}-0` };
}
const board = (key: string) => { document.body.innerHTML = `<div class="mapwrap"><svg id="map"><g data-key="${key}" data-enemy="${orc}" data-state="up"><g class="in"></g></g></svg></div>`; };
const end = { type: 'endTurn' } as Action;

describe('a monster shatters only when it has fallen', () => {
  it('not when the map leaves the screen with the monster still standing', () => {
    const { with_, key } = pair();
    expect([...standing(with_)]).toEqual([key]);
    board(key);
    const shot = capture();
    document.body.innerHTML = '<div class="cover"><h1>Pass the screen to Ann</h1></div>';
    play(shot, { prev: with_, next: with_, action: end, actor: 0, colors: ['#f00', '#00f'] });
    expect(broken()).toBe(0);
  });

  it('still when it is gone from the game, live and in a replay, but not when a step is taken back', () => {
    const { with_, without, key } = pair();
    const gone = (extra: { replay?: boolean; undo?: boolean }): number => {
      board(key);
      const shot = capture();
      document.body.innerHTML = '<div class="mapwrap"><svg id="map"></svg></div>';
      play(shot, { prev: with_, next: without, action: end, actor: 0, colors: ['#f00', '#00f'], ...extra });
      const n = broken();
      skipAll();
      return n;
    };
    expect(gone({})).toBe(1);
    expect(gone({ replay: true })).toBe(1);
    expect(gone({ undo: true })).toBe(0);
  });

  it('a defeat in a fight going on counts at once, the last of two alike first', () => {
    const { with_ } = pair();
    const h = Object.values(with_.hexes)[0];
    delete h.enemy;
    h.garrison = [{ enemyId: orc, revealed: true }, { enemyId: orc, revealed: true }];
    const k = `${h.q},${h.r}`;
    expect(standing(with_).size).toBe(2);
    with_.combat = { enemies: [{ enemyId: orc, defeated: true, hexKey: k }, { enemyId: orc, defeated: false, hexKey: k }] } as never;
    expect([...standing(with_)]).toEqual([`tok-${k}-${orc}-0`]);
  });

  it('in a real game for two at one screen: End turn passes the screen, and every monster stays whole and in the game', async () => {
    const ui = await import('../src/ui/main');
    const click = (el: Element | null | undefined) => el?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Ann', hero: 'Goldyx', controller: 'human' }], 7, 2);
    let passed = 0;
    let shown: string[] = [];
    for (let i = 0; i < 60 && passed < 4; i++) {
      const ready = document.getElementById('ready');
      if (ready) {
        if (shown.length) { passed++; expect(broken()).toBe(0); }
        click(ready);
        // The next player finds the monsters where they were.
        const now = [...document.querySelectorAll<SVGElement>('#map [data-key^="tok-"]')].map((el) => el.dataset.key!);
        if (shown.length) expect(now).toEqual(shown);
        continue;
      }
      shown = [...document.querySelectorAll<SVGElement>('#map [data-key^="tok-"]')].map((el) => el.dataset.key!);
      const acts = [...document.querySelectorAll<HTMLElement>('[data-act]')];
      click(acts.find((b) => /Rest|Finish|End turn|End your turn|Discard/.test(b.textContent!)) ?? acts[0]);
      vi.advanceTimersByTime(50);
    }
    expect(shown.length).toBeGreaterThan(0);
    expect(passed).toBeGreaterThan(1);
  });
});
