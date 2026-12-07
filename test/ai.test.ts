import { describe, expect, it } from 'vitest';
import { AiHero, determinize, evaluate, levelOf, planTurn } from '../src/ai/ai';
import { ENEMY, Rng, applyAction, createGame, currentPlayerId, legalActions, scoreGame, viewFor, type GameState } from '../src/engine';

const game = (seed: number, totalRounds = 6) =>
  createGame({
    seed,
    totalRounds,
    players: [
      { name: 'AI', hero: 'Tovak', controller: 'ai' },
      { name: 'Random', hero: 'Arythea', controller: 'ai' },
    ],
  });

/** The same game with everything hidden from `pid` lying in another order: nothing a hero could tell apart. */
function scrambled(state: GameState, pid: number): GameState {
  const s = structuredClone(state);
  s.players[pid].deck.reverse();
  s.players[pid].skillDeck.reverse();
  for (const deck of Object.values(s.decks)) deck.reverse();
  for (const kind of ['core', 'countryside'] as const) {
    const slots = s.tileStack.map((t, i) => (t.kind === kind ? i : -1)).filter((i) => i >= 0);
    const tiles = slots.map((i) => s.tileStack[i]).reverse();
    slots.forEach((slot, k) => (s.tileStack[slot] = tiles[k]));
  }
  for (const pile of Object.values(s.enemyPiles)) pile.draw.reverse();
  s.ruinPile.reverse();
  // Each face-down defender changes places with a token still in its pile.
  for (const hex of Object.values(s.hexes)) {
    for (const g of hex.garrison ?? []) {
      const pile = s.enemyPiles[ENEMY[g.enemyId].group].draw;
      if (g.revealed || !pile.length) continue;
      [g.enemyId, pile[0]] = [pile[0], g.enemyId];
    }
    if (hex.ruin && !hex.ruin.revealed && s.ruinPile.length) [hex.ruin.token, s.ruinPile[0]] = [s.ruinPile[0], hex.ruin.token];
  }
  return s;
}

describe('AI hero', () => {
  it('has three levels: the number kept with a game says which', () => {
    expect([120, 320, 1000].map((playouts) => levelOf({ playouts }))).toEqual(['easy', 'medium', 'hard']);
    // (Games saved before there were levels kept 60 or 120 tries, or 320: they go on as Easy and Medium.)
    expect(levelOf({ playouts: 60 })).toBe('easy');
    expect(levelOf({})).toBe('easy');
    expect(levelOf({ playouts: 120, level: 'hard' })).toBe('hard');
  });

  it('Easy and Medium plan legal lines too, and Hard beats Medium over a game', () => {
    let s = game(3);
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    for (const level of ['easy', 'medium'] as const) expect(legalActions(s)).toContainEqual(planTurn(s, { level, maxMs: 400 })[0]);
    let g = game(14, 4);
    const ais = [new AiHero({ level: 'hard' }), new AiHero({ playouts: 60 })];
    while (g.phase !== 'gameOver') {
      const pid = currentPlayerId(g)!;
      const result = applyAction(g, ais[pid].choose(g));
      ais[pid].observe(result.irreversible);
      g = result.state;
    }
    const [hard, other] = scoreGame(g);
    expect(hard.total).toBeGreaterThan(other.total);
  }, 240000);

  it('plans only legal lines', () => {
    let s = game(3);
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    const line = planTurn(s, { level: 'hard' });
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
    // And the game it plans on is the same whatever order the hidden things really lie in.
    expect(determinize(scrambled(s, 0), 0, 99)).toEqual(d);
  });

  it('makes the same plan whatever lies face down', () => {
    // Two heroes play; at each of the first hero's decisions, the plan is made again on the same game with every
    // hidden thing rearranged (its deck, the tiles to come, the tokens face down on the map). It must not differ.
    let s = game(21, 3);
    const heroes = [new AiHero({ level: 'hard', seed: 5 }), new AiHero({ level: 'hard', seed: 6 })];
    let compared = 0;
    let faceDown = 0;
    for (let steps = 0; s.phase !== 'gameOver' && compared < 60 && steps < 1500; steps++) {
      const pid = currentPlayerId(s)!;
      if (pid === 0 && legalActions(s).length > 1 && steps % 3 === 0) {
        const twin = scrambled(s, 0);
        if (JSON.stringify(twin.hexes) !== JSON.stringify(s.hexes)) faceDown++;
        expect(planTurn(twin, { level: 'hard', seed: 9 })).toEqual(planTurn(s, { level: 'hard', seed: 9 }));
        compared++;
      }
      const done = applyAction(s, heroes[pid].choose(s));
      heroes[pid].observe(done.irreversible);
      s = done.state;
    }
    expect(compared).toBeGreaterThan(20);
    // (Some of those moments had tokens face down on the map that were swapped for others.)
    expect(faceDown).toBeGreaterThan(0);
  }, 120000);

  it('finishes a game and outscores a random player', () => {
    let s = game(11);
    const ai = new AiHero({ level: 'hard' });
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
    // A hero that fights most turns: well clear of what wandering and the odd lucky fight would bring.
    expect(mine.fame).toBeGreaterThan(30);
  }, 120000);

  it('two AI heroes both make their way: Fame, levels, Units, and every step legal', () => {
    for (const [seed, heroes] of [[31, ['Norowas', 'Krang']], [32, ['Goldyx', 'Wolfhawk', 'Braevalar']]] as const) {
      let s = createGame({ seed, totalRounds: 4, players: heroes.map((hero) => ({ name: hero, hero, controller: 'ai' as const })) });
      const ais = heroes.map(() => new AiHero({ level: 'hard' }));
      let steps = 0;
      while (s.phase !== 'gameOver') {
        const pid = currentPlayerId(s)!;
        // (applyAction checks the action against the rules and throws if the AI ever offers an illegal one.)
        const result = applyAction(s, ais[pid].choose(s));
        ais[pid].observe(result.irreversible);
        s = result.state;
        if (++steps > 20000) throw new Error('game did not terminate');
      }
      const fame = s.players.map((p) => p.fame);
      expect(Math.min(...fame)).toBeGreaterThan(8);
      expect(fame.reduce((a, b) => a + b, 0) / fame.length).toBeGreaterThan(20);
      expect(Math.max(...s.players.map((p) => p.level))).toBeGreaterThanOrEqual(4);
      expect(s.players.some((p) => p.units.length > 0)).toBe(true);
    }
  }, 240000);

  it('values what a hero has: Fame, and Wounds against it', () => {
    const s = game(5);
    const base = evaluate(s, 0);
    const famed = structuredClone(s);
    famed.players[0].fame += 5;
    const hurt = structuredClone(s);
    hurt.players[0].discard.push('wound');
    expect(evaluate(famed, 0)).toBeGreaterThan(base + 5);
    expect(evaluate(hurt, 0)).toBeLessThan(base - 2);
  });
});
