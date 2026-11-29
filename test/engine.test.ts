import { describe, expect, it } from 'vitest';
import {
  BASIC_COLORS, CORE_TILES, COUNTRYSIDE_TILES, ENEMIES, Game, START_TILE_A, Rng, applyAction, createGame, currentPlayerId, legalActions, viewFor,
  type Action, type GameState,
} from '../src/engine';

const twoPlayers = (seed = 7): GameState =>
  createGame({
    seed,
    players: [
      { name: 'Sam', hero: 'Tovak', controller: 'human' },
      { name: 'Bot', hero: 'Arythea', controller: 'ai' },
    ],
  });

/** Skip the tactics phase and return a state where `first` is the active player. */
function intoTurns(state: GameState): GameState {
  let s = state;
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  return s;
}

const find = (s: GameState, pred: (a: Action) => boolean): Action => {
  const a = legalActions(s).find(pred);
  if (!a) throw new Error('expected action not legal');
  return a;
};

describe('setup', () => {
  it('deals 16-card decks, 5-card hands and a valid mana source', () => {
    const s = twoPlayers();
    for (const p of s.players) {
      expect(p.hand.length).toBe(5);
      expect(p.deck.length).toBe(11);
    }
    expect(s.source.length).toBe(4);
    expect(s.tileStack.map((t) => t.kind).filter((k) => k === 'countryside').length).toBe(8);
    expect(s.tileStack.length).toBe(11);
    const basic = s.source.filter((d) => (BASIC_COLORS as string[]).includes(d.color)).length;
    expect(basic * 2).toBeGreaterThanOrEqual(s.source.length);
    expect(Object.keys(s.hexes).length).toBe(7);
    expect(s.hexes['0,0'].site).toBe('portal');
    expect(s.tileStack.filter((t) => t.city).length).toBe(2);
    expect(s.tileStack.slice(0, 3).every((t) => t.kind === 'core')).toBe(true);
  });

  it('is deterministic for a seed', () => {
    expect(twoPlayers(42)).toEqual(twoPlayers(42));
    expect(twoPlayers(42)).not.toEqual(twoPlayers(43));
  });
});

describe('tactics', () => {
  it('sets turn order by tactic number', () => {
    let s = twoPlayers();
    const first = currentPlayerId(s)!;
    s = applyAction(s, { type: 'chooseTactic', tactic: 6 }).state;
    expect(legalActions(s)).not.toContainEqual({ type: 'chooseTactic', tactic: 6 });
    s = applyAction(s, { type: 'chooseTactic', tactic: 2 }).state;
    expect(s.phase).toBe('turns');
    expect(s.turnOrder[1]).toBe(first);
  });

  it('Great Start draws two cards', () => {
    let s = twoPlayers();
    const pid = currentPlayerId(s)!;
    s = applyAction(s, { type: 'chooseTactic', tactic: 5 }).state;
    expect(s.players[pid].hand.length).toBe(7);
  });
});

describe('cards and mana', () => {
  it('March gives 2 move, or 4 when powered with green mana', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.hand = ['march', 'rage'];
    s.source.forEach((d) => (d.color = 'red'));
    expect(legalActions(s).some((a) => a.type === 'playCard' && a.mode === 'strong' && a.handIndex === 0)).toBe(false);

    s.source[1].color = 'green';
    const strong = find(s, (a) => a.type === 'playCard' && a.mode === 'strong' && a.handIndex === 0);
    const after = applyAction(s, strong).state;
    const ap = after.players[p.id];
    expect(ap.movePoints).toBe(4);
    expect(after.source[1].takenBy).toBe(p.id);
    // Only one die from the source per turn.
    ap.hand = ['march'];
    expect(legalActions(after).some((a) => a.type === 'playCard' && a.mode === 'strong')).toBe(false);
  });

  it('gold dice are wild by day and unusable at night', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.hand = ['march'];
    s.source.forEach((d) => (d.color = 'gold'));
    expect(legalActions(s).some((a) => a.type === 'playCard' && a.mode === 'strong')).toBe(true);
    s.time = 'night';
    expect(legalActions(s).some((a) => a.type === 'playCard' && a.mode === 'strong')).toBe(false);
  });

  it('combat-only cards can still be played sideways', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.hand = ['rage'];
    const modes = legalActions(s).filter((a) => a.type === 'playCard').map((a) => (a as any).mode);
    expect(modes.sort()).toEqual(['sidewaysInfluence', 'sidewaysMove']);
  });

  it('Improvisation discards another card for 3 move', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.hand = ['improvisation', 'promise'];
    const a = find(s, (x) => x.type === 'playCard' && x.mode === 'basic' && x.ops.some((o) => o.op === 'move'));
    const after = applyAction(s, a).state.players[p.id];
    expect(after.movePoints).toBe(3);
    expect(after.hand).toEqual([]);
    expect(after.discard).toContain('promise');
  });

  it('Crystallize strong gains a crystal; tokens vanish at end of turn but crystals stay', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.hand = ['crystallize', 'concentration'];
    p.tokens.blue = 1;
    let t = applyAction(s, find(s, (a) => a.type === 'playCard' && a.mode === 'strong' && a.ops.some((o) => o.op === 'crystal' && o.color === 'red'))).state;
    t = applyAction(t, find(t, (a) => a.type === 'playCard' && a.mode === 'basic' && a.ops.some((o) => o.op === 'token' && o.color === 'white'))).state;
    expect(t.players[p.id].tokens.white).toBe(1);
    t = applyAction(t, { type: 'endTurn' }).state;
    expect(t.players[p.id].crystals.red).toBe(1);
    expect(t.players[p.id].tokens.white).toBe(0);
    expect(t.players[p.id].hand.length).toBe(5);
  });
});

describe('movement and exploration', () => {
  it('charges terrain cost, with forest dearer at night', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.movePoints = 3;
    expect(legalActions(s)).toContainEqual({ type: 'move', q: 1, r: -1 }); // forest to the NE, 3 by day
    expect(legalActions(s)).not.toContainEqual({ type: 'move', q: -1, r: 0 }); // sea to the W
    const moved = applyAction(s, { type: 'move', q: 1, r: -1 }).state.players[p.id];
    expect([moved.q, moved.r, moved.movePoints]).toEqual([1, -1, 0]);
    s.time = 'night';
    expect(legalActions(s)).not.toContainEqual({ type: 'move', q: 1, r: -1 });
  });

  it('exploring costs 2 move and reveals a 7-hex tile inside the wedge', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.q = 1;
    p.r = -1;
    p.movePoints = 2;
    const explores = legalActions(s).filter((a) => a.type === 'explore');
    expect(explores).toEqual([{ type: 'explore', i: 0, j: 1 }, { type: 'explore', i: 1, j: 0 }]);
    p.q = 0;
    p.r = 0;
    expect(legalActions(s).some((a) => a.type === 'explore')).toBe(false);
    p.q = 1;
    p.r = -1;
    const top = s.tileStack[s.tileStack.length - 1];
    expect(top.kind).toBe('countryside');
    const { state: after, irreversible } = applyAction(s, explores[1]);
    expect(irreversible).toBe(true);
    expect(Object.keys(after.hexes).length).toBe(14);
    expect(after.tileStack.length).toBe(s.tileStack.length - 1);
    expect(after.players[p.id].movePoints).toBe(0);
    expect(after.hexes['1,-3'].tileId).toBe(top.id);
    expect(after.hexes['1,-3'].terrain).toBe(top.hexes[0].terrain);
  });
});

describe('turn rules', () => {
  it('requires a card to be used before ending the turn', () => {
    const s = intoTurns(twoPlayers());
    expect(legalActions(s)).not.toContainEqual({ type: 'endTurn' });
    const t = applyAction(s, find(s, (a) => a.type === 'rest')).state;
    // Resting ends everything else: no movement or card play afterwards.
    expect(legalActions(t)).toEqual([{ type: 'endTurn' }]);
  });

  it('undo rewinds a turn until hidden information is revealed', () => {
    const g = new Game(intoTurns(twoPlayers()));
    const before = g.state;
    g.act(g.legal().find((a) => a.type === 'playCard' && a.mode === 'sidewaysMove')!);
    expect(g.canUndo()).toBe(true);
    g.undo();
    expect(g.state).toEqual(before);
    g.act(g.legal().find((a) => a.type === 'rest')!);
    g.act({ type: 'endTurn' });
    expect(g.canUndo()).toBe(false);
  });

  it('hides other hands and deck order in a player view', () => {
    const s = twoPlayers();
    const v = viewFor(s, 0);
    expect(v.players[0].hand).toEqual(s.players[0].hand);
    expect(v.players[1].hand).toBeNull();
    expect(v.players[1].handCount).toBe(5);
    expect(JSON.stringify(v)).not.toContain('rngState');
    expect((v.players[0] as any).deck).toBeUndefined();
  });
});

describe('tile data', () => {
  it('has the base-game set with seven hexes each', () => {
    expect(COUNTRYSIDE_TILES.length).toBe(11);
    expect(CORE_TILES.length).toBe(8);
    expect(CORE_TILES.filter((t) => t.city).length).toBe(4);
    for (const t of [START_TILE_A, ...COUNTRYSIDE_TILES, ...CORE_TILES]) expect(t.hexes.length).toBe(7);
    expect(CORE_TILES.filter((t) => t.city).map((t) => t.hexes[0].color).sort()).toEqual(['blue', 'green', 'red', 'white']);
  });
});

describe('enemy data', () => {
  it('has the base-game token counts per group', () => {
    const count = (g: string) => ENEMIES.filter((e) => e.group === g).reduce((n, e) => n + e.copies, 0);
    expect(['orc', 'keep', 'mageTower', 'dungeon', 'city', 'draconum'].map(count)).toEqual([12, 10, 10, 10, 10, 8]);
    for (const e of ENEMIES) expect(e.attack !== null || e.abilities.includes('summon')).toBe(true);
  });
});

describe('full game', () => {
  it.each([1, 2, 3, 4])('random players finish a %i-player game with rules intact', (n) => {
    for (let seed = 1; seed <= 5; seed++) {
      let s = createGame({
        seed,
        players: Array.from({ length: n }, (_, k) => ({ name: `P${k}`, hero: 'Tovak', controller: 'ai' as const })),
      });
      const bot = new Rng({ rngState: seed * 1000 + n });
      let steps = 0;
      let lastRound = 1;
      while (s.phase !== 'gameOver') {
        const legal = legalActions(s);
        expect(legal.length).toBeGreaterThan(0);
        s = applyAction(s, bot.pick(legal)).state;
        for (const p of s.players) {
          expect(p.deck.length + p.hand.length + p.discard.length + p.playArea.length).toBe(16);
          expect(p.movePoints).toBeGreaterThanOrEqual(0);
          expect(s.hexes[`${p.q},${p.r}`]).toBeDefined();
        }
        if (s.round !== lastRound && s.phase !== 'gameOver') {
          expect(s.time).toBe(s.round % 2 === 1 ? 'day' : 'night');
          lastRound = s.round;
        }
        if (++steps > 200000) throw new Error('game did not terminate');
      }
      expect(s.round).toBe(7);
    }
  });
});
