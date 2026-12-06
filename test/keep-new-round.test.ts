import { describe, expect, it } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// Preparing a new Round: each player draws up to their Hand limit, which "may be increased if they are on or next to a
// keep or city". Drawing new cards: on or next to a keep you own, the limit rises by the number of keeps you own
// anywhere on the map; keep and city bonuses do not add up.

/** A two-hero game at its first turn, taken to the deal of the next Round, with `prepare` applied just before. */
function nextRound(prepare: (s: GameState, id: number) => void): { s: GameState; id: number } {
  let s = createGame({ seed: 11, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  prepare(s, id);
  // An empty deck lets the hero announce the end of the Round; the other hero then has one last turn.
  const p = s.players[id];
  p.discard.push(...p.deck, ...p.hand);
  p.deck = [];
  p.hand = [];
  s = applyAction(s, { type: 'announceEndOfRound' }).state;
  while (s.round === 1) {
    const legal = legalActions(s);
    s = applyAction(s, legal.find((a) => a.type === 'endTurn') ?? legal.find((a) => a.type === 'finishTurn') ?? legal[0]).state;
  }
  return { s, id };
}

describe('the hand dealt for a new Round', () => {
  it('is the Hand limit away from keeps and cities', () => {
    const { s, id } = nextRound(() => {});
    expect(s.round).toBe(2);
    expect(s.players[id].hand.length).toBe(s.players[id].handLimit);
  });

  it('counts every keep owned when the hero stands next to one of them', () => {
    const { s, id } = nextRound((t, me) => {
      const p = t.players[me];
      const [q, r] = Object.values(t.hexes).filter((h) => !(h.q === p.q && h.r === p.r)).map((h) => [h.q, h.r]).find(([hq, hr]) => Math.max(Math.abs(hq - p.q), Math.abs(hr - p.r), Math.abs(hq + hr - p.q - p.r)) === 1)!;
      Object.assign(t.hexes[`${q},${r}`], { site: 'keep', owner: me });
      delete t.hexes[`${q},${r}`].garrison;
      // A second keep of theirs, far away: it counts too.
      const far = Object.values(t.hexes).find((h) => Math.max(Math.abs(h.q - p.q), Math.abs(h.r - p.r), Math.abs(h.q + h.r - p.q - p.r)) > 1)!;
      Object.assign(far, { site: 'keep', owner: me });
      delete far.garrison;
    });
    expect(s.players[id].hand.length).toBe(s.players[id].handLimit + 2);
    // The other hero, with no keep, has the plain limit.
    const other = s.players.find((x) => x.id !== id)!;
    expect(other.hand.length).toBe(other.handLimit);
  });

  it('gives nothing for keeps the hero is not next to', () => {
    const { s, id } = nextRound((t, me) => {
      const p = t.players[me];
      const far = Object.values(t.hexes).find((h) => Math.max(Math.abs(h.q - p.q), Math.abs(h.r - p.r), Math.abs(h.q + h.r - p.q - p.r)) > 1)!;
      Object.assign(far, { site: 'keep', owner: me });
      delete far.garrison;
    });
    expect(s.players[id].hand.length).toBe(s.players[id].handLimit);
  });
});
