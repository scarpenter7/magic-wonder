import { describe, expect, it } from 'vitest';
import { AiHero } from '../src/ai/ai';
import { Game, applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// End of the Turn, step 7a: "Before drawing, you may discard any number of non-Wound cards from your hand, if you wish."

function turn(hand: string[], seed = 7): { s: GameState; id: number } {
  let s = createGame({ seed, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  Object.assign(s.players[id], { hand, cardsUsed: 1 });
  return { s, id };
}

describe('discarding before drawing at the end of a turn', () => {
  it('is not offered on a last turn of the Round: the decks are shuffled before the cards could be played', () => {
    const { s, id } = turn(['rage', 'rage', 'march', 'wound']);
    // The other hero has announced the end of the Round: this turn is this hero's last.
    s.endAnnouncedBy = s.players.find((p) => p.id !== id)!.id;
    s.finalTurnsLeft = 1;
    expect(legalActions(s).filter((a) => a.type === 'tidy')).toEqual([]);
    const t = applyAction(s, { type: 'endTurn' }).state;
    // Nothing to choose, so the turn ends at once, and the Round with it.
    expect(t.endOfTurn).toBeNull();
    expect(t.round).toBe(s.round + 1);
  });

  it('is still offered on a last turn in a game begun under earlier rules (its record is replayed line by line)', () => {
    let s = createGame({ seed: 7, rules: 5, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    const id = currentPlayerId(s)!;
    Object.assign(s.players[id], { hand: ['rage', 'march'], cardsUsed: 1 });
    s.endAnnouncedBy = s.players.find((p) => p.id !== id)!.id;
    s.finalTurnsLeft = 1;
    const t = applyAction(s, { type: 'endTurn' }).state;
    expect(legalActions(t)).toEqual([{ type: 'tidy', card: 'rage' }, { type: 'tidy', card: 'march' }, { type: 'finishTurn' }]);
  });

  it('is not offered on the last turns of the game, but still is on the turn that took the last city', () => {
    const { s } = turn(['rage', 'march']);
    s.finalTurns = s.players.length + 1;
    let t = applyAction(s, { type: 'endTurn' }).state;
    expect(legalActions(t)).toEqual([{ type: 'tidy', card: 'rage' }, { type: 'tidy', card: 'march' }, { type: 'finishTurn' }]);
    t = applyAction(t, { type: 'finishTurn' }).state;
    expect(t.finalTurns).toBe(s.players.length);
    const next = currentPlayerId(t)!;
    Object.assign(t.players[next], { hand: ['rage', 'march'], cardsUsed: 1 });
    const u = applyAction(t, { type: 'endTurn' }).state;
    expect(u.endOfTurn).toBeNull();
    expect(currentPlayerId(u)).not.toBe(next);
  });

  it('offers each kind of non-Wound card in hand, and End turn to keep them all', () => {
    const { s, id } = turn(['rage', 'rage', 'march', 'wound']);
    const t = applyAction(s, { type: 'endTurn' }).state;
    expect(currentPlayerId(t)).toBe(id);
    expect(t.endOfTurn?.confirm).toBe(true);
    expect(legalActions(t)).toEqual([{ type: 'tidy', card: 'rage' }, { type: 'tidy', card: 'march' }, { type: 'finishTurn' }]);
  });

  it('cards discarded are drawn again from the deck, any number of them, and Wounds stay', () => {
    const { s, id } = turn(['rage', 'rage', 'march', 'wound']);
    const deck = s.players[id].deck.length;
    let t = applyAction(s, { type: 'endTurn' }).state;
    t = applyAction(t, { type: 'tidy', card: 'rage' }).state;
    t = applyAction(t, { type: 'tidy', card: 'rage' }).state;
    expect(t.players[id].hand).toEqual(['march', 'wound']);
    expect(t.players[id].discard.filter((c) => c === 'rage').length).toBe(2);
    // With no Rage left, it is no longer offered; the Wound never is.
    expect(legalActions(t)).toEqual([{ type: 'tidy', card: 'march' }, { type: 'finishTurn' }]);
    t = applyAction(t, { type: 'finishTurn' }).state;
    expect(t.endOfTurn).toBeNull();
    expect(t.players[id].hand.length).toBe(t.players[id].handLimit);
    expect(t.players[id].hand).toContain('wound');
    expect(t.players[id].deck.length).toBe(deck - (t.players[id].handLimit - 2));
    expect(currentPlayerId(t)).not.toBe(id);
  });

  it('each discard can be taken back until the turn is finished', () => {
    const { s, id } = turn(['rage', 'march']);
    const game = new Game(applyAction(s, { type: 'endTurn' }).state);
    const before = game.state;
    game.act({ type: 'tidy', card: 'march' });
    expect(game.canUndo()).toBe(true);
    game.undo();
    expect(game.state).toEqual(before);
    expect(game.state.players[id].hand).toEqual(['rage', 'march']);
  });

  it('a hand of Wounds only, or nothing to draw (Time Bending), goes straight to drawing', () => {
    const { s, id } = turn(['wound', 'wound']);
    // (A hand of Wounds ends its turn after a Slow Recovery.)
    s.players[id].rested = true;
    const t = applyAction(s, { type: 'endTurn' }).state;
    expect(t.endOfTurn).toBeNull();
    expect(currentPlayerId(t)).not.toBe(id);

    // Time Bending skips the draw: nothing to discard for.
    const bent = turn(['rage']);
    const u = applyAction(bent.s, { type: 'endTurn' }).state;
    u.endOfTurn!.noDraw = true;
    expect(legalActions(u)).toEqual([{ type: 'finishTurn' }]);
  });

  it('comes after the rewards are chosen, and they can still be taken back', () => {
    const { s, id } = turn(['rage', 'march']);
    s.players[id].rewards = ['spell'];
    let t = applyAction(s, { type: 'endTurn' }).state;
    expect(legalActions(t).every((a) => a.type === 'claim')).toBe(true);
    t = applyAction(t, legalActions(t)[0]).state;
    expect(t.endOfTurn?.confirm).toBe(true);
    expect(legalActions(t).map((a) => a.type)).toEqual(['tidy', 'tidy', 'finishTurn']);
  });

  it('the AI plays whole games with it', () => {
    let s = createGame({ seed: 9, players: ['Goldyx', 'Krang'].map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 2 });
    const ais = [0, 1].map((i) => new AiHero({ playouts: 6, seed: 20 + i }));
    let steps = 0;
    while (s.phase !== 'gameOver' && steps++ < 3000) {
      const a = ais[currentPlayerId(s)!].choose(s);
      const done = applyAction(s, a);
      ais.forEach((h) => h.observe(done.irreversible));
      s = done.state;
    }
    expect(s.phase).toBe('gameOver');
  }, 120000);
});
