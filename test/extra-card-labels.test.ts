import { describe, expect, it } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { decisionPath } from '../src/ui/choices';
import { actionText } from '../src/ui/text';

// Sam (2026-12-08): Concentration, strong, with Improvisation: the cards offered to discard named Improvisation (the
// card being played along) and left out Stamina. The names were read from the hand before Improvisation left it.

type Play = Extract<Action, { type: 'playCard' }>;

function turn(hand: string[]): GameState {
  let s = createGame({ seed: 6, players: [{ name: 'Sam', hero: 'Wolfhawk', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const p = s.players[currentPlayerId(s)!];
  p.hand = hand;
  p.tokens.green = 1;
  return s;
}

describe('the names in a play that takes cards out of the hand on the way', () => {
  const hand = ['improvisation', 'march', 'promise', 'concentration', 'decompose', 'determination', 'tranquility', 'stamina'];

  it('name the very card each discard takes, in the buttons and in the log', () => {
    const s = turn(hand);
    const plays = legalActions(s).filter((a): a is Play => a.type === 'playCard' && a.handIndex === 3 && a.mode === 'strong' && a.ops.some((o) => o.op === 'playExtra' && s.players[currentPlayerId(s)!].hand.filter((_, i) => i !== 3)[o.handIndex] === 'improvisation'));
    expect(plays.length).toBeGreaterThan(0);
    const named = new Set<string>();
    for (const a of plays) {
      const t = applyAction(s, a).state;
      const before = s.players[currentPlayerId(s)!];
      const after = t.players[before.id];
      const gone = after.discard.filter((id) => !before.discard.includes(id) || after.discard.filter((x) => x === id).length > before.discard.filter((x) => x === id).length);
      expect(gone).toHaveLength(1);
      const label = decisionPath(a, s).find((step) => step.startsWith('discard '))!;
      expect(label.toLowerCase()).toBe(`discard ${gone[0]}`);
      expect(actionText(a, s).toLowerCase()).toContain(`discard ${gone[0]}`);
      named.add(gone[0]);
    }
    // Every other card in hand can be the one discarded, Stamina too; the cards being played cannot.
    expect([...named].sort()).toEqual(['decompose', 'determination', 'march', 'promise', 'stamina', 'tranquility']);
  });
});
