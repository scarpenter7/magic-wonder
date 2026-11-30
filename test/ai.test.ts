import { describe, expect, it } from 'vitest';
import { AiHero, determinize, planTurn } from '../src/ai/ai';
import { Rng, applyAction, createGame, currentPlayerId, legalActions, scoreGame, viewFor } from '../src/engine';

const game = (seed: number) =>
  createGame({
    seed,
    players: [
      { name: 'AI', hero: 'Tovak', controller: 'ai' },
      { name: 'Random', hero: 'Arythea', controller: 'ai' },
    ],
  });

describe('AI hero', () => {
  it('plans only legal lines', () => {
    let s = game(3);
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    const line = planTurn(s, { playouts: 10 });
    expect(line.length).toBeGreaterThan(0);
    expect(legalActions(s)).toContainEqual(line[0]);
  });

  it('plans without seeing hidden information', () => {
    const s = game(4);
    const d = determinize(s, 0, 99);
    // What the hero can see is untouched; only the unseen is reshuffled.
    expect(JSON.stringify(viewFor(d, 0).players[0].hand)).toBe(JSON.stringify(viewFor(s, 0).players[0].hand));
    expect([...d.players[0].deck].sort()).toEqual([...s.players[0].deck].sort());
    expect(d.tileStack.map((t) => t.kind)).toEqual(s.tileStack.map((t) => t.kind));
  });

  it('finishes a game and outscores a random player', () => {
    let s = game(11);
    const ai = new AiHero({ playouts: 50 });
    const dice = new Rng({ rngState: 77 });
    let steps = 0;
    while (s.phase !== 'gameOver') {
      const pid = currentPlayerId(s)!;
      const action = pid === 0 ? ai.choose(s) : dice.pick(legalActions(s));
      const result = applyAction(s, action);
      if (pid === 0) ai.observe(result.irreversible);
      s = result.state;
      if (++steps > 20000) throw new Error('game did not terminate');
    }
    const [mine, theirs] = scoreGame(s);
    expect(mine.total).toBeGreaterThan(theirs.total);
    expect(mine.fame).toBeGreaterThan(0);
  }, 120000);
});
