import { describe, expect, it } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';

// Healing (rulebook): add up the Healing points of the turn; each point throws away a Wound from hand, and healing a
// Wound of a Unit costs points equal to the Unit's level. The hero decides where the points go. "Any unspent Healing
// points disappear when entering combat."

const WOUNDED_UNIT = { id: 'utem-guardsmen', spent: false, wounds: 1, damaged: false }; // level 2

function turn(hand: string[], units: object[] = [], seed = 7): { s: GameState; id: number } {
  let s = createGame({ seed, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  Object.assign(s.players[id], { hand, units: structuredClone(units), crystals: { red: 0, blue: 0, green: 1, white: 0 } });
  return { s, id };
}

/** Play Tranquility for Heal 2, paid with the green crystal. */
function heal2(s: GameState): GameState {
  const a = legalActions(s).find((x) => x.type === 'playCard' && x.ops.some((o) => o.op === 'heal' && o.n === 2) && x.ops.some((o) => o.op === 'pay' && o.payment.from === 'crystal'));
  return applyAction(s, a as Action).state;
}

describe('spending Healing', () => {
  it('heals Wounds in hand at once when no Unit is wounded, and keeps the rest', () => {
    const { s, id } = turn(['tranquility', 'wound', 'march']);
    const t = heal2(s);
    expect(t.players[id].hand).toEqual(['march']);
    expect(t.players[id].healPoints).toBe(1);
    expect(legalActions(t).some((a) => a.type === 'healWound')).toBe(false);
  });

  it('leaves the choice to the hero when a Unit is wounded: the Unit instead of the Wound in hand', () => {
    const { s, id } = turn(['tranquility', 'wound', 'march'], [WOUNDED_UNIT]);
    let t = heal2(s);
    expect(t.players[id].hand).toEqual(['wound', 'march']);
    expect(t.players[id].healPoints).toBe(2);
    const types = legalActions(t).map((a) => a.type);
    expect(types).toContain('healWound');
    expect(types).toContain('healUnit');
    t = applyAction(t, { type: 'healUnit', unit: 0 }).state;
    expect(t.players[id].units[0].wounds).toBe(0);
    expect(t.players[id].hand).toEqual(['wound', 'march']);
    expect(t.players[id].healPoints).toBe(0);
    expect(legalActions(t).some((a) => a.type === 'healWound' || a.type === 'healUnit')).toBe(false);
  });

  it('or the Wound in hand, after which a level 2 Unit can no longer be paid for', () => {
    const { s, id } = turn(['tranquility', 'wound', 'march'], [WOUNDED_UNIT]);
    let t = heal2(s);
    const step = applyAction(t, { type: 'healWound' });
    expect(step.irreversible).toBe(false);
    t = step.state;
    expect(t.players[id].hand).toEqual(['march']);
    expect(t.players[id].healPoints).toBe(1);
    expect(t.players[id].units[0].wounds).toBe(1);
    expect(legalActions(t).some((a) => a.type === 'healWound' || a.type === 'healUnit')).toBe(false);
  });

  it('loses unspent Healing when a fight starts', () => {
    const { s, id } = turn(['tranquility', 'march'], [WOUNDED_UNIT]);
    let t = heal2(s);
    expect(t.players[id].healPoints).toBe(2);
    const p = t.players[id];
    const beside = Object.values(t.hexes).find((h) => Math.max(Math.abs(h.q - p.q), Math.abs(h.r - p.r), Math.abs(h.q + h.r - p.q - p.r)) === 1)!;
    Object.assign(beside, { rampaging: 'orc', enemy: 'prowlers' });
    const challenge = legalActions(t).find((a) => a.type === 'challenge')!;
    t = applyAction(t, challenge).state;
    expect(t.combat).not.toBeNull();
    expect(t.players[id].healPoints).toBe(0);
  });
});
