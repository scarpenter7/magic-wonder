import { describe, expect, it } from 'vitest';
import { Game, Rng, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { AiHero } from '../src/ai/ai';
import { canon } from '../src/net/protocol';
import { resolve } from '../src/net/session';

// "Do AI's ever undo on their turn?" (Sam, 2026-12-28). They do not; but the hero after one who chose Mana Steal could
// take back the die that hero had chosen. Undo is for one's own moves only, whoever the others are and wherever they play.

const heroes = (controllers: ('human' | 'ai')[], seed: number): GameState =>
  createGame({ seed, players: controllers.map((controller, i) => ({ name: `P${i}`, hero: ['Tovak', 'Arythea', 'Goldyx', 'Norowas'][i], controller })) });

/** The first hero has taken Mana Steal and its die; the next is to choose a tactic. */
function stolen(controllers: ('human' | 'ai')[]): { g: Game; thief: number; before: GameState } {
  const g = new Game(heroes(controllers, 5));
  const thief = currentPlayerId(g.state)!;
  g.act({ type: 'chooseTactic', tactic: 3 });
  const before = g.state;
  g.act(g.legal().find((a) => a.type === 'stealDie')!);
  return { g, thief, before };
}

describe('Undo takes back only the moves of the hero who is to act', () => {
  for (const who of ['ai', 'human'] as const) {
    it(`leaves the die another hero took with Mana Steal (${who === 'ai' ? 'a computer hero' : 'another person, on this screen or online'})`, () => {
      const { g, thief, before } = stolen([who, who, who]);
      expect(currentPlayerId(g.state)).not.toBe(thief);
      expect(g.lastFixed).toBe(true);
      expect(g.canUndo()).toBe(false);
      expect(g.undoPlan()).toMatchObject({ ok: false, why: 'empty' });
      expect(resolve(g, canon({ type: 'undo' }))).toBeNull();
      // Nor by way of a move of one's own: that one goes, and no more.
      const die = g.state.players[thief].stolenDie;
      g.act({ type: 'chooseTactic', tactic: 2 });
      expect(g.canUndo()).toBe(true);
      g.undo();
      expect(g.canUndo()).toBe(false);
      expect(g.state.players[thief].stolenDie).toBe(die);
      // An online game in which it was taken back before this was put right still comes out as it was played.
      expect(resolve(g, canon({ type: 'undo' }), true)).toEqual({ type: 'undo' });
      g.undo({ type: 'undo' });
      expect(g.state).toEqual(before);
    });
  }

  it('leaves the hero alone, or the last to choose who also plays first, their own die to take back', () => {
    const g = new Game(heroes(['human'], 5));
    g.act({ type: 'chooseTactic', tactic: 3 });
    g.act(g.legal().find((a) => a.type === 'stealDie')!);
    expect(g.canUndo()).toBe(true);
  });

  it('whatever has been done: games played at random, by two to four heroes', () => {
    let handed = 0;
    const kinds = new Set<string>();
    for (let seed = 1; seed <= Number(process.env.UNDO_SEEDS ?? 12); seed++) {
      const g = new Game(heroes((['human', 'human', 'human', 'human'] as const).slice(0, 2 + (seed % 3)), seed));
      const rng = new Rng({ rngState: seed });
      for (let n = 0; n < 500 && g.state.phase !== 'gameOver'; n++) {
        const legal = g.legal();
        // (Each kind of move as likely as the next, so that the rarer ones come up.)
        const types = [...new Set(legal.map((a) => a.type))];
        const type = types[Math.floor(rng.next() * types.length)];
        const some = legal.filter((a) => a.type === type);
        const a: Action = some[Math.floor(rng.next() * some.length)];
        const actor = currentPlayerId(g.state);
        g.act(a);
        const now = currentPlayerId(g.state);
        const plan = g.undoPlan();
        if (now !== null && now !== actor) {
          handed++;
          kinds.add(a.type);
          expect(plan, `seed ${seed}: ${JSON.stringify(a)}`).toMatchObject({ ok: false, why: 'empty' });
          expect(g.lastFixed).toBe(true);
        }
        if (plan.ok) expect(g.moves[plan.index].actor, `seed ${seed}`).toBe(now);
        if (plan.ok && rng.next() < 0.2) g.undo();
      }
    }
    expect(handed).toBeGreaterThan(100);
    if (process.env.UNDO_SEEDS) console.log('RESULT', handed, [...kinds].join());
  }, 120000);

  it('a computer hero thinks on copies: the game it is shown stays as it was', () => {
    const s = heroes(['ai', 'ai'], 3);
    const ai = [new AiHero({ playouts: 4, maxMs: 20 }), new AiHero({ playouts: 4, maxMs: 20 })];
    let now = s;
    for (let n = 0; n < 60 && now.phase !== 'gameOver'; n++) {
      const as = JSON.stringify(now);
      const a = ai[currentPlayerId(now)!].choose(now);
      expect(JSON.stringify(now)).toBe(as);
      expect(legalActions(now).some((x) => JSON.stringify(x) === JSON.stringify(a))).toBe(true);
      now = applyAction(now, a).state;
    }
  }, 60000);
});
