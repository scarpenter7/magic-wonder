// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type GameState } from '../src/engine';

/** A two-hero game in its first turn, in the given Round. */
function game(round: number): GameState {
  let s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Ann', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.round = round;
  return s;
}
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

describe('the offers say they turn over at the end of each Round', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('marks the card each card offer loses at the end of the Round, and says the Units are all replaced', async () => {
    const s = game(1);
    await show(s);
    for (const [fold, ids] of [['advanced', s.offers.advanced], ['spells', s.offers.spells]] as const) {
      const panel = document.querySelector(`[data-fold="${fold}"]`)!;
      const leaving = panel.querySelectorAll('.oslot.leaving');
      // The rules engine takes the first card of the row away at the end of the Round (see endRound).
      expect(leaving.length).toBe(1);
      expect(leaving[0].querySelector('[data-key]')!.getAttribute('data-key')).toBe(`offer-${ids[0]}`);
      expect(leaving[0].querySelector('.obadge')!.textContent).toContain('Leaves');
      expect(panel.querySelector('.offernote')!.textContent).toBe('At the end of each Round the card marked ⌛ leaves and a new one is turned up on the right.');
    }
    expect(document.querySelector('[data-fold="units"] .offernote')!.textContent).toBe('At the end of the Round all of them go, and new Units are dealt.');
  });

  it('marks nothing in the last Round, which ends the game', async () => {
    const s = game(1);
    s.round = s.totalRounds;
    await show(s);
    expect(document.querySelector('.oslot.leaving, .offernote')).toBeNull();
  });

  it('is right about which card goes: the first one leaves and a new one comes in at the end', () => {
    let s = game(1);
    const before = [...s.offers.advanced];
    // Play the Round out: every hero rests until the Round ends.
    for (let k = 0; k < 400 && s.round === 1; k++) {
      const legal = legalActions(s);
      const a = legal.find((x) => x.type === 'announceEndOfRound') ?? legal.find((x) => x.type === 'endTurn') ?? legal.find((x) => x.type === 'rest') ?? legal.find((x) => x.type === 'finishTurn') ?? legal[0];
      s = applyAction(s, a).state;
    }
    expect(s.round).toBe(2);
    expect(s.offers.advanced.slice(0, -1)).toEqual(before.slice(1));
    expect(s.offers.advanced).not.toContain(before[0]);
  });
});
