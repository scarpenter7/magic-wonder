// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, moveCost, terrainCost, type Action, type GameState } from '../src/engine';

// Wings of Wind: "Spend 1 to 5 Move to travel that many revealed spaces". A flight costs 1 Move for each space of the
// way, whatever the terrain; the map has to show that cost, not the terrain's.

type Move = Extract<Action, { type: 'move' }>;
const dist = (a: { q: number; r: number }, b: { q: number; r: number }) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));

function flying(): { s: GameState; id: number } {
  let s = createGame({ seed: 5, players: ['Goldyx', 'Tovak'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  Object.assign(s.players[id], { movePoints: 5, flight: { max: 5, cost: 'perSpace' } });
  return { s, id };
}

describe('the cost of a flight', () => {
  it('is 1 Move for each space of the way, and is what the move spends', () => {
    const { s, id } = flying();
    const p = s.players[id];
    const flights = legalActions(s).filter((a): a is Move => a.type === 'move' && !!a.fly);
    expect(flights.length).toBeGreaterThan(6);
    for (const a of flights) expect(moveCost(s, a)).toBe(dist(p, a));
    const far = flights.find((a) => dist(p, a) === 2)!;
    expect(applyAction(s, far).state.players[id].movePoints).toBe(3);
  });

  it('is the terrain cost on foot', () => {
    const { s, id } = flying();
    s.players[id].flight = null;
    const walks = legalActions(s).filter((a): a is Move => a.type === 'move');
    expect(walks.length).toBeGreaterThan(0);
    for (const a of walks) expect(moveCost(s, a)).toBe(terrainCost(s, s.players[id], s.hexes[`${a.q},${a.r}`].terrain));
  });
});

describe('the map with a flight in hand', () => {
  beforeEach(() => { document.body.innerHTML = '<div id="app"></div>'; });

  it('labels each landing with the flight cost, not the terrain cost', async () => {
    const ui = await import('../src/ui/main');
    const { s, id } = flying();
    const legal = legalActions(s);
    const host = document.createElement('div');
    host.innerHTML = `<svg>${ui.mapSvg(s, legal, true, id)}</svg>`;
    // Every space that can be gone to carries one cost label: together they are the costs of the moves on offer.
    const moves = legal.filter((a): a is Move => a.type === 'move');
    expect(moves.filter((a) => a.fly).length).toBeGreaterThan(6);
    const shown = [...host.querySelectorAll('.mcost:not(.far) text')].map((t) => Number(t.textContent)).sort();
    expect(shown).toEqual(moves.map((a) => moveCost(s, a)).sort());
    // Next to the hero a flight costs 1, where no terrain does.
    expect(shown).toContain(1);
  });
});
