// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame, currentPlayerId, legalActions, applyAction, type GameState } from '../src/engine';

// Sam, 2026-12-08: at a city, "Buy an Advanced Action" seemed not to respond. Its choices opened in the floating bar
// the hand uses, which is placed above whatever holds it: above the turn panel, off the top of the window. They now
// open in the panel, under the option.
function atGreenCity(): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const pid = currentPlayerId(s)!;
  if (s.players[pid].controller !== 'human') s.turnIndex = s.turnOrder.indexOf(0);
  const p = s.players[currentPlayerId(s)!];
  Object.assign(s.hexes[`${p.q},${p.r}`], { site: 'city', color: 'green', owner: p.id, garrison: [], shields: { [p.id]: 1 } });
  p.influencePoints = 9;
  return s;
}

describe('a site\'s choices open in the panel, under the option', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('Buy an Advanced Action at a green city lists the offer, and a click buys one', async () => {
    const s = atGreenCity();
    const offer = s.offers.advanced.slice();
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    const open = document.querySelector<HTMLElement>('.sitebox [data-siteopt="advanced"]')!;
    expect(open).not.toBeNull();
    open.click();
    const list = document.querySelector('.sitebox > .choices')!;
    expect(list).not.toBeNull();
    const buys = [...list.querySelectorAll<HTMLElement>('button[data-act]')];
    expect(buys.length).toBe(offer.length);
    buys[1].click();
    vi.advanceTimersByTime(1500);
    const after = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    expect(after.offers.advanced).not.toContain(offer[1]);
  });

  it('in the panel\'s flow, not floating above it', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/\.sitebox > \.choices \{ position: static;/);
  });
});
