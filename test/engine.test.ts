import { describe, expect, it } from 'vitest';
import {
  ADVANCED_ACTIONS, ARTIFACTS, HEROES, SKILL_EFFECTS, enemyAttack, BASIC_COLORS, CITY_GARRISON, RUIN_TOKENS, SPELLS, UNITS, CORE_TILES, SKILLS, COUNTRYSIDE_TILES, ENEMIES, Game, START_TILE_A, Rng, applyAction, commandTokens, createGame, deckFor, scoreGame, BASIC_DECK, levelFor, reputationModifier, currentPlayerId, legalActions, viewFor,
  type Action, type GameState,
} from '../src/engine';

/** After the turn's action or a rest: no moving, no other action, nothing played sideways and no Move, Influence,
 * attack or block gained; healing and special effects still work (G106), and the turn can be ended. */
function onlyAfterAction(s: GameState): void {
  const legal = legalActions(s);
  expect(legal).toContainEqual({ type: 'endTurn' });
  for (const a of legal) {
    expect(['endTurn', 'playCard', 'useUnit', 'useSkill', 'healUnit', 'rightMoment']).toContain(a.type);
    if (a.type === 'playCard') expect(a.mode.startsWith('sideways')).toBe(false);
    if ('ops' in a) for (const o of a.ops) expect(['move', 'influence', 'attack', 'block']).not.toContain(o.op);
  }
}

/** End the turn and draw: past the end-of-turn step where cards may be discarded before drawing, if nothing is left to choose. */
function endTurn(s: GameState): GameState {
  let t = applyAction(s, { type: 'endTurn' }).state;
  while (t.endOfTurn?.confirm) t = applyAction(t, { type: 'finishTurn' }).state;
  return t;
}

const twoPlayers = (seed = 7, revealedTiles = 2): GameState =>
  createGame({
    seed,
    revealedTiles,
    players: [
      { name: 'Sam', hero: 'Tovak', controller: 'human' },
      { name: 'Bot', hero: 'Arythea', controller: 'ai' },
    ],
  });
/** A game with only the start tile on the table, for tests that lay the next tile themselves. */
const startTileOnly = (): GameState => twoPlayers(7, 0);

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
    // Eight countryside tiles for two heroes: two start face up beside the start tile, six wait in the stack.
    expect(s.tileStack.map((t) => t.kind).filter((k) => k === 'countryside').length).toBe(6);
    expect(s.tileStack.length).toBe(9);
    expect(Object.keys(s.placedTiles).sort()).toEqual(['0,0', '0,1', '1,0']);
    const laid = ['1,0', '0,1'].map((slot) => s.placedTiles[slot]);
    expect(laid.every((id) => COUNTRYSIDE_TILES.some((t) => t.id === id))).toBe(true);
    expect(new Set([...laid, ...s.tileStack.map((t) => t.id)]).size).toBe(11);
    expect(Object.keys(startTileOnly().hexes).length).toBe(7);
    expect(startTileOnly().tileStack.length).toBe(11);
    const basic = s.source.filter((d) => (BASIC_COLORS as string[]).includes(d.color)).length;
    expect(basic * 2).toBeGreaterThanOrEqual(s.source.length);
    expect(Object.keys(s.hexes).length).toBe(21);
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
    s = applyAction(s, { type: 'chooseTactic', tactic: 4 }).state;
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

/** Both players pick tactics (the first to choose takes `mine`), resolving any follow-up choice simply. */
function withTactic(mine: number, time: 'day' | 'night' = 'day'): { s: GameState; id: number } {
  let s = twoPlayers();
  s.time = time;
  const id = currentPlayerId(s)!;
  s = applyAction(s, { type: 'chooseTactic', tactic: mine }).state;
  return { s, id };
}
/** Finish tactic selection and hand the turn to player `id`. */
function toTurnOf(s: GameState, id: number): GameState {
  while (s.phase === 'tactics') {
    const legal = legalActions(s);
    s = applyAction(s, legal.find((a) => a.type === 'chooseTactic' && a.tactic === 1) ?? legal[0]).state;
  }
  while (currentPlayerId(s) !== id) {
    s = applyAction(s, find(s, (a) => a.type === 'rest')).state;
    s = endTurn(s);
  }
  return s;
}

describe('tactic effects', () => {
  it('Rethink swaps up to three cards and reshuffles', () => {
    let { s, id } = withTactic(2);
    expect(currentPlayerId(s)).toBe(id);
    expect(legalActions(s).every((a) => a.type === 'rethink' && a.handIndices.length <= 3)).toBe(true);
    s = applyAction(s, find(s, (a) => a.type === 'rethink' && a.handIndices.length === 3)).state;
    const p = s.players[id];
    expect([p.hand.length, p.deck.length, p.discard.length]).toEqual([5, 11, 0]);
    expect(currentPlayerId(s)).not.toBe(id);
  });

  it('Mana Steal keeps a die for one later use on top of the usual die', () => {
    let { s, id } = withTactic(3);
    s = applyAction(s, legalActions(s)[0]).state;
    const die = s.players[id].stolenDie!;
    const color = s.source[die].color as 'red';
    s = toTurnOf(s, id);
    expect(s.source[die].takenBy).toBe(id);
    const card = { red: 'rage', blue: 'stamina', green: 'march', white: 'promise' }[color];
    s.players[id].hand = [card, 'crystallize'];
    s.players[id].diceUsed = 1; // usual die already spent
    const stolen = (a: Action) => a.type === 'playCard' && a.ops.some((o) => o.op === 'pay' && o.payment.from === 'stolen');
    // Unused, it survives the end of a turn.
    let kept = endTurn(applyAction(s, find(s, (a) => a.type === 'rest')).state);
    expect(kept.players[id].stolenDie).toBe(die);
    s = applyAction(s, find(s, stolen)).state;
    expect(legalActions(s).some(stolen)).toBe(false);
    s = endTurn(s);
    expect(s.players[id].stolenDie).toBeNull();
    expect(s.source[die].takenBy).toBeNull();
  });

  it('The Right Moment grants a second turn in a row, once', () => {
    let { s, id } = withTactic(6);
    s = toTurnOf(s, id);
    s = applyAction(s, { type: 'rightMoment' }).state;
    s = applyAction(s, find(s, (a) => a.type === 'rest')).state;
    s = endTurn(s);
    expect(currentPlayerId(s)).toBe(id);
    expect(legalActions(s)).not.toContainEqual({ type: 'rightMoment' });
    s = applyAction(s, find(s, (a) => a.type === 'rest')).state;
    s = endTurn(s);
    expect(currentPlayerId(s)).not.toBe(id);
  });

  it('Preparation fetches a chosen card from the deck', () => {
    let { s, id } = withTactic(5, 'night');
    const want = s.players[id].deck[0];
    const had = s.players[id].hand.filter((x) => x === want).length;
    s = applyAction(s, { type: 'prepare', card: want }).state;
    const p = s.players[id];
    expect([p.hand.length, p.deck.length]).toEqual([6, 10]);
    expect(p.hand.filter((x) => x === want).length).toBe(had + 1);
  });

  it('Sparing Power stores a card before each turn until it is cashed in', () => {
    let { s, id } = withTactic(6, 'night');
    s = toTurnOf(s, id);
    expect(legalActions(s)).toEqual([{ type: 'sparingPower', choice: 'stash' }, { type: 'sparingPower', choice: 'take' }]);
    s = applyAction(s, { type: 'sparingPower', choice: 'stash' }).state;
    expect([s.players[id].tacticStore.length, s.players[id].deck.length]).toEqual([1, 10]);
    expect((viewFor(s, id).players[id] as any).tacticStore).toBeUndefined();
    s = applyAction(s, find(s, (a) => a.type === 'rest')).state;
    s = toTurnOf(endTurn(s), id);
    const hand = s.players[id].hand.length;
    s = applyAction(s, { type: 'sparingPower', choice: 'take' }).state;
    expect(s.players[id].hand.length).toBe(hand + 1);
    expect(legalActions(s).some((a) => a.type === 'sparingPower')).toBe(false);
  });

  it('Long Night refills an empty deck with three discards', () => {
    let { s, id } = withTactic(2, 'night');
    s = toTurnOf(s, id);
    const p = s.players[id];
    p.discard = [...p.deck];
    p.deck = [];
    s = applyAction(s, { type: 'longNight' }).state;
    expect([s.players[id].deck.length, s.players[id].discard.length]).toEqual([3, 8]);
    expect(legalActions(s)).not.toContainEqual({ type: 'longNight' });
  });

  it('Mana Search re-rolls up to two dice, depleted gold ones first', () => {
    let { s, id } = withTactic(3, 'night');
    s = toTurnOf(s, id);
    ['gold', 'red', 'blue', 'green'].forEach((c, i) => (s.source[i].color = c as any));
    const searches = legalActions(s).filter((a) => a.type === 'manaSearch') as { dice: number[] }[];
    expect(searches.length).toBe(4);
    expect(searches.every((a) => a.dice.includes(0))).toBe(true);
    s = applyAction(s, { type: 'manaSearch', dice: [0] }).state;
    expect(legalActions(s).some((a) => a.type === 'manaSearch')).toBe(false);
  });

  it('Midnight Meditation swaps hand cards before a turn, once a night', () => {
    let { s, id } = withTactic(4, 'night');
    s = toTurnOf(s, id);
    s = applyAction(s, find(s, (a) => a.type === 'meditate' && a.handIndices.length === 5)).state;
    const p = s.players[id];
    expect([p.hand.length, p.deck.length, p.tacticFlipped]).toEqual([5, 11, true]);
    expect(legalActions(s).some((a) => a.type === 'meditate')).toBe(false);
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
    t = endTurn(t);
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
    // From the usual opening, the next free slots lie beyond the two tiles already laid.
    const opening = intoTurns(twoPlayers());
    Object.assign(opening.players[currentPlayerId(opening)!], { q: 2, r: -4, movePoints: 2 });
    expect(legalActions(opening).filter((a) => a.type === 'explore').every((a) => a.type === 'explore' && a.i + a.j === 2)).toBe(true);
    expect(legalActions(opening).some((a) => a.type === 'explore')).toBe(true);
    const s = intoTurns(startTileOnly());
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
    // Resting ends everything else: no movement, no other action, only healing and special effects (G106).
    onlyAfterAction(t);
  });

  it('undo rewinds a turn until hidden information is revealed', () => {
    const g = new Game(intoTurns(twoPlayers()));
    const before = g.state;
    g.act(g.legal().find((a) => a.type === 'playCard' && a.mode === 'sidewaysMove')!);
    expect(g.canUndo()).toBe(true);
    g.undo();
    expect(g.state).toEqual(before);
    g.act(g.legal().find((a) => a.type === 'rest')!);
    // The end of the actions turns nothing up; the end of the turn draws the next cards.
    g.act({ type: 'endTurn' });
    expect(g.canUndo()).toBe(true);
    g.act({ type: 'finishTurn' });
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

/** A fight against one rampaging enemy placed east of the portal, with a chosen hand. */
function fight(enemy: string, hand: string[]): GameState {
  const s = intoTurns(twoPlayers());
  const p = s.players[currentPlayerId(s)!];
  p.hand = hand;
  s.hexes['1,0'].enemy = enemy;
  s.hexes['1,0'].rampaging = 'orc';
  return applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
}
const me = (s: GameState) => s.players[s.combat?.playerId ?? currentPlayerId(s)!];
const play = (s: GameState, pred: (a: Action) => boolean) => applyAction(s, find(s, pred)).state;
const card = (hand: number, mode: string) => (a: Action) => a.type === 'playCard' && a.handIndex === hand && a.mode === mode;
/** End the phase; a fight already won (no enemy left standing ends it at once) is left as it is. */
const endPhase = (s: GameState): GameState => (s.combat ? applyAction(s, { type: 'endPhase' }).state : s);

describe('combat', () => {
  it('a ranged attack defeats an enemy before it strikes, for Fame and Reputation', () => {
    let s = fight('prowlers', ['swiftness', 'march']);
    const id = me(s).id;
    me(s).tokens.white = 1;
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false);
    s = play(s, card(0, 'strong'));
    s = applyAction(s, { type: 'attack', targets: [0] }).state;
    s = endPhase(s);
    expect(s.combat).toBeNull();
    expect(s.players[id].fame).toBe(2);
    expect(s.players[id].reputation).toBe(1);
    expect(s.hexes['1,0'].enemy).toBeUndefined();
    expect(s.players[id].hand).toEqual(['march']);
    // Combat was the action: March, a Move card, cannot be played now; ending the turn is all that is left.
    expect(legalActions(s)).toEqual([{ type: 'endTurn' }]);
  });

  it('blocking in full prevents wounds, then melee finishes the enemy', () => {
    let s = fight('prowlers', ['determination', 'rage', 'rage', 'march']);
    const id = me(s).id;
    me(s).tokens.blue = 1;
    s = endPhase(s);
    expect(s.combat!.phase).toBe('block');
    s = play(s, card(3, 'sidewaysBlock'));
    expect(legalActions(s).some((a) => a.type === 'block')).toBe(false); // 1 block against attack 4
    s = play(s, card(0, 'strong'));
    s = applyAction(s, { type: 'block', target: 0 }).state;
    s = endPhase(s);
    expect(s.combat!.phase).toBe('attack');
    expect(s.players[id].hand).toEqual(['rage', 'rage']);
    s = play(s, card(0, 'basic'));
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false); // 2 attack against armor 3
    s = play(s, card(0, 'basic'));
    s = applyAction(s, { type: 'attack', targets: [0] }).state;
    s = endPhase(s);
    expect(s.players[id].fame).toBe(2);
  });

  it('an unblocked poisonous attack wounds the hand and the discard pile, and the enemy stays', () => {
    let s = fight('cursed-hags', ['march']);
    const id = me(s).id;
    s = endPhase(endPhase(endPhase(s)));
    expect(s.combat).toBeNull();
    const p = s.players[id];
    expect(p.hand.filter((x) => x === 'wound').length).toBe(2); // attack 3 against armor 2
    expect(p.discard.filter((x) => x === 'wound').length).toBe(2);
    expect(p.fame).toBe(0);
    expect(s.hexes['1,0'].enemy).toBe('cursed-hags');
  });

  it('brutal doubles damage and enough wounds knock the hero out', () => {
    let s = fight('ironclads', ['march', 'rage']);
    const id = me(s).id;
    s = endPhase(endPhase(s));
    expect(s.players[id].hand).toEqual(['march', 'rage', 'wound', 'wound', 'wound', 'wound']); // 8 damage
    let k = fight('ironclads', ['march', 'rage']);
    me(k).armor = 1;
    const kid = me(k).id;
    k = endPhase(endPhase(k));
    expect(k.combat!.knockedOut).toBe(true);
    expect(k.players[kid].hand.every((x) => x === 'wound')).toBe(true);
    expect(k.players[kid].discard).toEqual(expect.arrayContaining(['march', 'rage']));
  });

  it('swift needs double block; resistance halves attacks; fortified ignores ranged attacks', () => {
    let s = endPhase(fight('wolf-riders', []));
    s.combat!.points.block.physical = 5;
    expect(legalActions(s).some((a) => a.type === 'block')).toBe(false);
    s.combat!.points.block.physical = 6;
    expect(legalActions(s).some((a) => a.type === 'block')).toBe(true);

    s = endPhase(endPhase(fight('ironclads', [])));
    s.combat!.points.melee.physical = 5;
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false);
    s.combat!.points.melee.physical = 4;
    s.combat!.points.melee.fire = 1;
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(true);

    s = fight('diggers', []);
    s.combat!.points.ranged.physical = 10;
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false);
    s.combat!.points.siege.physical = 3;
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(true);
  });

  it('summoners fight through a dungeon monster that leaves after the damage phase', () => {
    let s = fight('orc-summoners', []);
    const before = s.enemyPiles.dungeon.draw.length;
    s = endPhase(s);
    const summoned = s.combat!.enemies[0].summonedId;
    expect(summoned).not.toBeNull();
    expect(s.enemyPiles.dungeon.draw.length).toBe(before - 1);
    s = endPhase(s);
    expect(s.combat!.enemies[0].summonedId).toBeNull();
    expect(s.enemyPiles.dungeon.discard).toEqual([summoned]);
    expect(me(s).hand.filter((x) => x === 'wound').length).toBeGreaterThan(0);
  });

  it('moving between two spaces next to a rampaging enemy provokes it', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    s.hexes['1,0'].enemy = 'prowlers';
    Object.assign(p, { q: 1, r: -1, movePoints: 4 });
    expect(legalActions(s)).not.toContainEqual({ type: 'move', q: 1, r: 0 });
    const after = applyAction(s, { type: 'move', q: 0, r: 0 }).state;
    expect(after.combat!.enemies.map((e) => e.hexKey)).toEqual(['1,0']);
    expect(after.players[p.id].movePoints).toBe(0);
  });

  it('revealing a tile puts enemy tokens on its rampaging spaces', () => {
    const s = intoTurns(startTileOnly());
    const p = s.players[currentPlayerId(s)!];
    s.tileStack.push(COUNTRYSIDE_TILES[0]);
    Object.assign(p, { q: 1, r: -1, movePoints: 2 });
    const after = applyAction(s, { type: 'explore', i: 1, j: 0 }).state;
    const enemies = Object.values(after.hexes).filter((h) => h.enemy);
    expect(enemies.length).toBe(1);
    expect(enemies[0].rampaging).toBe('orc');
    const keepTile = intoTurns(startTileOnly());
    keepTile.tileStack.push(COUNTRYSIDE_TILES[2]);
    Object.assign(keepTile.players[currentPlayerId(keepTile)!], { q: 1, r: -1, movePoints: 2 });
    const k = applyAction(keepTile, { type: 'explore', i: 1, j: 0 }).state;
    expect(Object.values(k.hexes).filter((h) => h.garrison).map((h) => h.site)).toEqual(['keep']);
    expect(k.enemyPiles.keep.draw.length).toBe(9);
    expect(after.enemyPiles.orc.draw.length).toBe(11);
    expect((viewFor(after, 0) as any).enemyPiles).toBeUndefined();
  });

  it('levels up at end of turn and recovers slowly from a hand of wounds', () => {
    let s = intoTurns(twoPlayers());
    const id = currentPlayerId(s)!;
    Object.assign(s.players[id], { fame: 8, hand: ['wound', 'wound'] });
    expect(legalActions(s)).toEqual([{ type: 'slowRecovery' }]);
    s = applyAction(s, { type: 'slowRecovery' }).state;
    s = endTurn(s);
    // Reaching level 2 on the way brings a Skill and an Advanced Action to choose.
    expect(currentPlayerId(s)).toBe(id);
    const offered = s.offers.advanced[1];
    const pick = find(s, (a) => a.type === 'claim' && a.index === 1 && !!a.skill) as any;
    const claimed = applyAction(s, pick);
    s = claimed.state;
    expect(s.players[id].skills.map((x) => x.id)).toEqual([pick.skill]);
    expect(s.commonSkills.length).toBe(1);
    // The choice turns nothing new up, so it can be taken back: the offer is topped up only when the turn is finished.
    expect(claimed.irreversible).toBe(false);
    expect(s.offers.advanced.length).toBe(2);
    expect(legalActions(s)).toEqual([{ type: 'finishTurn' }]);
    const finished = applyAction(s, { type: 'finishTurn' });
    expect(finished.irreversible).toBe(true);
    s = finished.state;
    expect(s.endOfTurn).toBeNull();
    expect(s.offers.advanced.length).toBe(3);
    expect([...s.players[id].hand, ...s.players[id].deck]).toContain(offered);
    const p = s.players[id];
    expect([p.level, p.armor, p.handLimit]).toEqual([3, 3, 5]);
    expect(p.hand.filter((x) => x === 'wound').length).toBe(1);
    expect(p.hand.length).toBe(5);
    expect(commandTokens(p)).toBe(2);
  });
});

/** A turn for the first player with a site placed east of the portal (or under the hero). */
function atSite(site: Record<string, unknown>, standingOn = false): { s: GameState; id: number } {
  const s = intoTurns(twoPlayers());
  const id = currentPlayerId(s)!;
  Object.assign(s.hexes['1,0'], site);
  if (standingOn) Object.assign(s.players[id], { q: 1, r: 0 });
  return { s, id };
}
const skipTo = (s: GameState, phase: string) => {
  while (s.combat && s.combat.phase !== phase) s = endPhase(s);
  return s;
};

describe('sites', () => {
  it('a keep garrison is hidden until a hero stands next to it by day', () => {
    const { s, id } = atSite({ site: 'keep', garrison: [{ enemyId: 'swordsmen', revealed: false }] });
    // Start two spaces away from the keep, on a space made walkable for the test.
    Object.assign(s.players[id], { q: 0, r: -1 });
    s.hexes['0,-1'].terrain = 'plains';
    expect(viewFor(s, id).hexes['1,0'].garrison).toEqual([{ enemyId: 'hidden', revealed: false }]);
    s.players[id].movePoints = 2;
    const after = applyAction(s, { type: 'move', q: 0, r: 0 }).state;
    expect(after.hexes['1,0'].garrison![0].revealed).toBe(true);
  });

  it('assaulting a keep costs Reputation, needs siege before melee, and conquers it on a win', () => {
    let { s, id } = atSite({ site: 'keep', garrison: [{ enemyId: 'swordsmen', revealed: false }] });
    s.players[id].movePoints = 2;
    s = applyAction(s, { type: 'move', q: 1, r: 0 }).state;
    expect(s.players[id].reputation).toBe(-1);
    expect(s.combat!.enemies[0].siteFortified).toBe(true);
    s.combat!.points.ranged.physical = 9;
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false);
    s.combat!.points.siege.physical = 5;
    s = applyAction(s, { type: 'attack', targets: [0] }).state;
    s = endPhase(s);
    expect(s.hexes['1,0'].owner).toBe(id);
    expect(s.hexes['1,0'].garrison).toBeUndefined();
    expect(s.players[id].fame).toBe(4);
    // Ending the turn on an owned keep raises the hand limit by one per keep.
    s.players[id].hand = [];
    s = endTurn(s);
    while (s.endOfTurn) s = applyAction(s, legalActions(s)[0]).state; // the level-up from 4 Fame
    expect(s.players[id].hand.length).toBe(6);
  });

  it('a fortified enemy behind walls cannot be hit before the attack phase, and a failed assault withdraws', () => {
    let { s, id } = atSite({ site: 'mageTower', garrison: [{ enemyId: 'monks', revealed: true }] });
    s.players[id].movePoints = 2;
    s = applyAction(s, { type: 'move', q: 1, r: 0 }).state;
    s.combat!.enemies[0].enemyId = 'guardsmen';
    s.combat!.points.siege.physical = 20;
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false);
    s = skipTo(s, 'attack');
    s = endPhase(s);
    const p = s.players[id];
    expect([p.q, p.r]).toEqual([0, 0]);
    expect(s.hexes['1,0'].owner).toBeUndefined();
    expect(s.hexes['1,0'].garrison).toEqual([{ enemyId: 'guardsmen', revealed: true }]);
  });

  it('conquering a mage tower banks a Spell reward and opens the space', () => {
    let { s, id } = atSite({ site: 'mageTower', garrison: [{ enemyId: 'monks', revealed: true }] });
    s.players[id].movePoints = 2;
    s = skipTo(applyAction(s, { type: 'move', q: 1, r: 0 }).state, 'attack');
    s.combat!.points.melee.physical = 5;
    s = endPhase(applyAction(s, { type: 'attack', targets: [0] }).state);
    expect(s.players[id].rewards).toEqual(['spell']);
    expect(s.hexes['1,0'].owner).toBe(id);
  });

  it('a monster den pays two die rolls of crystals, Fame or free choices', () => {
    let { s, id } = atSite({ site: 'den', garrison: [{ enemyId: 'minotaur', revealed: false }] }, true);
    s = skipTo(applyAction(s, { type: 'enterSite' }).state, 'attack');
    s.combat!.points.melee.physical = 5;
    s = endPhase(applyAction(s, { type: 'attack', targets: [0] }).state);
    expect(s.hexes['1,0'].owner).toBe(id);
    expect(legalActions(s).some((a) => a.type === 'enterSite')).toBe(false);
    // Rolled at the end of the turn (rules 8), a gold one bringing its choice of colour.
    expect([s.players[id].rewards, s.players[id].fame]).toEqual([['crystalRoll', 'crystalRoll'], 4]);
    s.players[id].cardsUsed = 1;
    s = applyAction(s, { type: 'endTurn' }).state;
    const p = s.players[id];
    const crystals = Object.values(p.crystals).reduce((a, b) => a + b, 0);
    expect(crystals + p.pending.filter((c) => c.kind === 'crystal').length + (p.fame - 4)).toBe(2);
  });

  it('a dungeon is fought under night rules and banks a reward once', () => {
    let { s, id } = atSite({ site: 'dungeon' }, true);
    s.players[id].hand = ['march'];
    s.source.forEach((d) => (d.color = 'gold'));
    expect(legalActions(s).some((a) => a.type === 'playCard' && a.mode === 'strong')).toBe(true);
    s = applyAction(s, { type: 'enterSite' }).state;
    expect(s.combat!.nightRules).toBe(true);
    s = skipTo(s, 'attack');
    s.players[id].hand = ['rage'];
    s.players[id].tokens.red = 0;
    expect(legalActions(s).some((a) => a.type === 'playCard' && a.mode === 'strong')).toBe(false); // gold is dead in the dark
    s.combat!.points.melee.physical = 20;
    s.combat!.points.melee.fire = 20;
    s = endPhase(applyAction(s, { type: 'attack', targets: [0] }).state);
    expect(s.players[id].rewards.length).toBe(1);
    expect(s.hexes['1,0'].owner).toBe(id);
  });

  it('burning a monastery costs 3 Reputation and wins an Artifact', () => {
    let { s, id } = atSite({ site: 'monastery' }, true);
    s = applyAction(s, { type: 'burnMonastery' }).state;
    expect(s.players[id].reputation).toBe(-3);
    expect(ENEMIES.find((e) => e.id === s.combat!.enemies[0].enemyId)!.group).toBe('mageTower');
    s = skipTo(s, 'attack');
    s.combat!.points.melee.physical = 20;
    s.combat!.points.melee.fire = 20;
    s.combat!.points.melee.ice = 20;
    s = endPhase(applyAction(s, { type: 'attack', targets: [0] }).state);
    expect(s.players[id].rewards).toEqual(['artifact']);
    expect(s.hexes['1,0'].burned).toBe(true);
  });

  it('villages sell healing for Influence, adjusted by Reputation, and can be plundered', () => {
    let { s, id } = atSite({ site: 'village' }, true);
    Object.assign(s.players[id], { hand: ['wound', 'wound', 'march'], influencePoints: 5, reputation: 2 });
    s = applyAction(s, { type: 'buyHealing' }).state; // 5 + 1 for Reputation, less 3
    expect(s.players[id].influencePoints).toBe(3);
    expect(legalActions(s).some((a) => a.type === 'move')).toBe(false);
    s = applyAction(s, { type: 'buyHealing' }).state;
    expect(s.players[id].hand).toEqual(['march']);
    expect(s.players[id].influencePoints).toBe(0);

    const v = atSite({ site: 'village' }, true);
    v.s.players[v.id].reputation = -7; // the X space: no dealings at all
    Object.assign(v.s.players[v.id], { hand: ['wound', 'march'], influencePoints: 9 });
    expect(legalActions(v.s).some((a) => a.type === 'buyHealing')).toBe(false);
    const plundered = applyAction(v.s, { type: 'plunder' }).state;
    expect(plundered.players[v.id].hand.length).toBe(4);
    expect(legalActions(plundered).some((a) => a.type === 'plunder')).toBe(false);
  });

  it('a glade removes a Wound and a mine gives its crystal at end of turn', () => {
    let { s, id } = atSite({ site: 'glade' }, true);
    Object.assign(s.players[id], { hand: ['wound', 'march'], cardsUsed: 1 });
    s = endTurn(s);
    expect(s.players[id].hand.includes('wound')).toBe(false);

    const m = atSite({ site: 'mine', color: 'green' }, true);
    m.s.players[m.id].cardsUsed = 1;
    expect(endTurn(m.s).players[m.id].crystals.green).toBe(1);
  });
});

describe('hero cards', () => {
  it('each base hero swaps one basic card for their own', () => {
    expect(deckFor('Tovak').sort()).toEqual([...BASIC_DECK.filter((c) => c !== 'determination'), 'cold-toughness'].sort());
    expect(deckFor('Arythea').filter((c) => c === 'rage').length).toBe(1);
    expect(deckFor('Goldyx')).toContain('will-focus');
    expect(deckFor('Norowas')).not.toContain('promise');
    const s = twoPlayers();
    for (const p of s.players) expect([...p.deck, ...p.hand].length).toBe(16);
  });

  it('Battle Versatility offers ranged and siege attacks before the block phase', () => {
    let s = fight('prowlers', ['battle-versatility']);
    me(s).tokens.red = 1;
    s.source.forEach((d) => (d.color = 'black'));
    const kinds = legalActions(s).filter((a) => a.type === 'playCard').map((a: any) => `${a.mode}:${a.ops.at(-1).kind}:${a.ops.at(-1).n}`);
    expect(kinds.sort()).toEqual(['basic:ranged:1', 'strong:ranged:3', 'strong:siege:2']);
    s = skipTo(s, 'attack');
    expect(legalActions(s).some((a) => a.type === 'playCard' && a.ops.some((o) => o.op === 'attack' && o.element === 'fire' && o.n === 3))).toBe(true);
  });

  it('Cold Toughness grows by one for each feature of the blocked enemy', () => {
    let s = skipTo(fight('wolf-riders', ['cold-toughness']), 'block'); // swift: needs 6
    me(s).tokens.blue = 1;
    s = play(s, card(0, 'strong'));
    expect(s.combat!.points.block.ice).toBe(5);
    s = applyAction(s, { type: 'block', target: 0 }).state;
    expect(s.combat!.featureBlock).toBe(false);
  });

  it('Concentration plays another card at full strength for free, plus 2', () => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.hand = ['concentration', 'march', 'threaten'];
    p.tokens.green = 1;
    s.source.forEach((d) => (d.color = 'black'));
    const boosted = legalActions(s).filter((a) => a.type === 'playCard' && a.handIndex === 0 && a.mode === 'strong') as any[];
    expect(boosted.length).toBe(2);
    const march = applyAction(s, boosted.find((a) => a.ops.some((o: any) => o.op === 'move'))).state.players[p.id];
    expect(march.movePoints).toBe(6);
    expect(march.hand).toEqual(['threaten']);
    expect(march.playArea.sort()).toEqual(['concentration', 'march']);
    const threat = applyAction(s, boosted.find((a) => a.ops.some((o: any) => o.op === 'influence'))).state.players[p.id];
    expect([threat.influencePoints, threat.reputation]).toEqual([7, -1]);
  });

  it('Noble Manners earns Fame only when used while dealing with locals', () => {
    let { s, id } = atSite({ site: 'village' }, true);
    Object.assign(s.players[id], { hand: ['noble-manners', 'promise', 'wound'] });
    s = play(s, card(0, 'basic'));
    s = play(s, card(0, 'basic'));
    const idle = endTurn(s);
    expect(idle.players[id].fame).toBe(0);
    s = applyAction(s, { type: 'buyHealing' }).state;
    s = endTurn(s);
    expect(s.players[id].fame).toBe(1);
  });
});

describe('expansion heroes', () => {
  const three = (seed = 7): GameState =>
    createGame({ seed, players: ['Wolfhawk', 'Krang', 'Braevalar'].map((hero) => ({ name: hero, hero, controller: 'ai' as const })) });
  const solo = (hand: string[]) => {
    const s = intoTurns(twoPlayers());
    const p = s.players[currentPlayerId(s)!];
    p.hand = hand;
    s.source.forEach((d) => (d.color = 'black'));
    return { s, id: p.id };
  };

  it('all seven heroes can be chosen, and the three newcomers swap two basic cards each', () => {
    expect(HEROES).toEqual(['Arythea', 'Tovak', 'Goldyx', 'Norowas', 'Wolfhawk', 'Krang', 'Braevalar']);
    const swaps: Record<string, [string[], string[]]> = {
      Wolfhawk: [['swiftness', 'stamina'], ['swift-reflexes', 'tirelessness']],
      Krang: [['march', 'threaten'], ['savage-harvesting', 'ruthless-coercion']],
      Braevalar: [['march', 'stamina'], ['one-with-the-land', 'druidic-paths']],
    };
    for (const [hero, [out, into]] of Object.entries(swaps)) {
      const deck = deckFor(hero);
      expect(deck.length).toBe(16);
      for (const c of into) expect(deck.filter((x) => x === c).length).toBe(1);
      for (const c of out) expect(deck.filter((x) => x === c).length).toBe(BASIC_DECK.filter((x) => x === c).length - 1);
      expect(SKILLS.filter((k) => k.hero === hero && SKILL_EFFECTS[k.id]).length).toBeGreaterThanOrEqual(6);
    }
    for (const p of three().players) expect([...p.deck, ...p.hand].sort()).toEqual(deckFor(p.hero).sort());
  });

  it('Swift Reflexes can weaken an enemy attack instead of moving or shooting', () => {
    let s = fight('prowlers', ['swift-reflexes']);
    expect(legalActions(s).some((a) => a.type === 'playCard' && a.ops.some((o) => o.op === 'attack' && o.kind === 'ranged' && o.n === 1))).toBe(true);
    s = skipTo(s, 'block');
    const before = enemyAttack(s.combat!.enemies[0])!.value;
    s = play(s, (a) => a.type === 'playCard' && a.ops.some((o) => o.op === 'enemy' && o.attack === -1));
    expect(enemyAttack(s.combat!.enemies[0])!.value).toBe(before - 1);
  });

  it('Tirelessness adds 1 to the next Move card, or to every other one when powered', () => {
    let { s, id } = solo(['tirelessness', 'march', 'stamina']);
    s = play(s, card(0, 'basic'));
    s = play(s, card(0, 'basic'));
    expect(s.players[id].movePoints).toBe(5);
    s = play(s, card(0, 'basic'));
    expect(s.players[id].movePoints).toBe(7);

    ({ s, id } = solo(['tirelessness', 'march', 'stamina', 'rage']));
    s.players[id].tokens.blue = 1;
    s = play(s, card(0, 'strong'));
    s = play(s, card(0, 'basic'));
    s = play(s, card(0, 'basic'));
    expect(s.players[id].movePoints).toBe(10);
    s = play(s, card(0, 'sidewaysMove'));
    expect(s.players[id].movePoints).toBe(12);
  });

  it('Savage Harvesting trades a card for a crystal of its colour after a step', () => {
    let { s, id } = solo(['savage-harvesting', 'rage', 'wound']);
    s = play(s, card(0, 'basic'));
    expect(legalActions(s).some((a) => a.type === 'harvest')).toBe(false);
    s = play(s, (a) => a.type === 'move');
    expect(legalActions(s).filter((a) => a.type === 'harvest')).toEqual([{ type: 'harvest', handIndex: 0 }]);
    s = applyAction(s, { type: 'harvest', handIndex: 0 }).state;
    expect(s.players[id].crystals.red).toBe(1);
    expect(s.players[id].hand).toEqual(['wound']);
    expect(s.players[id].discard).toContain('rage');
    expect(legalActions(s).some((a) => a.type === 'harvest')).toBe(false);
  });

  it('Ruthless Coercion makes a recruit cheaper at a cost in Reputation, or readies Units', () => {
    let { s, id } = atSite({ site: 'village' }, true);
    s.offers.units = ['peasants'];
    s.players[id].hand = ['ruthless-coercion'];
    expect(legalActions(s).some((a) => a.type === 'recruit')).toBe(false);
    s = play(s, card(0, 'basic'));
    s = applyAction(s, { type: 'recruit', index: 0 }).state;
    expect([s.players[id].influencePoints, s.players[id].reputation]).toEqual([0, -1]);

    ({ s, id } = atSite({ site: 'village' }, true));
    Object.assign(s.players[id], { hand: ['ruthless-coercion'], units: [{ id: 'peasants', spent: true, wounds: 0, damaged: false }] });
    s.players[id].tokens.red = 1;
    s.source.forEach((d) => (d.color = 'black'));
    const strong = legalActions(s).filter(card(0, 'strong')) as any[];
    expect(strong.length).toBe(2);
    s = applyAction(s, strong.find((a) => a.ops.some((o: any) => o.op === 'readyUnit'))).state;
    expect([s.players[id].influencePoints, s.players[id].reputation, s.players[id].units[0].spent]).toEqual([4, -1, false]);
  });

  it('One With the Land blocks with the Move cost of the ground underfoot', () => {
    let s = fight('prowlers', ['one-with-the-land']);
    s.hexes[`${me(s).q},${me(s).r}`].terrain = 'hills';
    me(s).tokens.green = 1;
    s.source.forEach((d) => (d.color = 'black'));
    s = skipTo(s, 'block');
    expect(legalActions(s).some((a) => a.type === 'playCard' && a.mode === 'basic' && a.ops.some((o) => o.op === 'block' && o.n === 2))).toBe(true);
    s = play(s, card(0, 'strong'));
    expect(s.combat!.points.block.fire).toBe(3);
  });

  it('Druidic Paths makes the next space, or one kind of terrain, cheaper', () => {
    let { s, id } = solo(['druidic-paths']);
    Object.assign(s.hexes['1,0'], { terrain: 'forest', site: undefined });
    s = play(s, card(0, 'basic'));
    s = applyAction(s, { type: 'move', q: 1, r: 0 }).state;
    expect(s.players[id].movePoints).toBe(0);
    expect(s.players[id].terrain.once).toBeNull();

    ({ s, id } = solo(['druidic-paths']));
    Object.assign(s.hexes['1,0'], { terrain: 'forest', site: undefined });
    s.players[id].tokens.blue = 1;
    expect(legalActions(s).filter(card(0, 'strong')).length).toBe(6);
    s = play(s, (a) => card(0, 'strong')(a) && a.type === 'playCard' && a.ops.some((o) => o.op === 'terrain' && o.reduce?.terrains[0] === 'forest'));
    s = applyAction(s, { type: 'move', q: 1, r: 0 }).state;
    expect(s.players[id].movePoints).toBe(2);
  });

  it('their skills run: a taunt, a curse and a storm of mana', () => {
    let s = skipTo(fight('prowlers', []), 'block');
    me(s).skills = ['wolfhawk-taunt', 'krang-curse', 'braevalar-thunderstorm'].map((id) => ({ id, flipped: false, usedThisTurn: false }));
    const base = enemyAttack(s.combat!.enemies[0])!.value;
    s = play(s, (a) => a.type === 'useSkill' && a.skill === 'wolfhawk-taunt' && a.ops.some((o) => o.op === 'enemy' && o.attack === 2));
    expect(enemyAttack(s.combat!.enemies[0])!.value).toBe(base + 2);
    s = play(s, (a) => a.type === 'useSkill' && a.skill === 'krang-curse' && a.ops.some((o) => o.op === 'enemy' && o.attack === -1));
    expect(enemyAttack(s.combat!.enemies[0])!.value).toBe(base + 1);
    s = play(s, (a) => a.type === 'useSkill' && a.skill === 'braevalar-thunderstorm' && a.ops.filter((o) => o.op === 'token' && o.color === 'green').length === 2);
    expect(me(s).tokens.green).toBe(2);
  });

  it('random players finish games as the new heroes with rules intact', () => {
    for (let seed = 1; seed <= 6; seed++) {
      let s = three(seed);
      const bot = new Rng({ rngState: seed * 77 });
      let steps = 0;
      while (s.phase !== 'gameOver') {
        const legal = legalActions(s);
        expect(legal.length).toBeGreaterThan(0);
        s = applyAction(s, bot.pick(legal)).state;
        for (const p of s.players) {
          expect(p.movePoints).toBeGreaterThanOrEqual(0);
          expect(Object.values(p.crystals).every((n) => n >= 0 && n <= 3)).toBe(true);
        }
        if (++steps > 200000) throw new Error('game did not terminate');
      }
      expect(scoreGame(s).length).toBe(3);
    }
  });
});

describe('more sites', () => {
  it('a magical glade gives gold mana at the start of a turn by day', () => {
    let s = intoTurns(twoPlayers());
    const first = currentPlayerId(s)!;
    const other = 1 - first;
    s.hexes['1,0'].site = 'glade';
    Object.assign(s.players[other], { q: 1, r: 0 });
    s = endTurn(applyAction(s, find(s, (a) => a.type === 'rest')).state);
    expect(s.players[other].goldTokens).toBe(1);
    s.players[other].hand = ['march'];
    s.source.forEach((d) => (d.color = 'black'));
    s = applyAction(s, find(s, (a) => a.type === 'playCard' && a.mode === 'strong')).state;
    expect([s.players[other].movePoints, s.players[other].goldTokens]).toEqual([4, 0]);
  });

  it('spawning grounds hold two monsters, and only the survivor after a partial win', () => {
    let { s, id } = atSite({ site: 'spawningGrounds' }, true);
    s = skipTo(applyAction(s, { type: 'enterSite' }).state, 'attack');
    expect(s.combat!.enemies.length).toBe(2);
    const survivor = s.combat!.enemies[1].enemyId;
    s.combat!.points.melee = { physical: 30, fire: 30, ice: 30, coldFire: 0 };
    s = endPhase(applyAction(s, { type: 'attack', targets: [0] }).state);
    expect(s.hexes['1,0'].owner).toBeUndefined();
    expect(s.hexes['1,0'].garrison!.map((g) => g.revealed)).toEqual([true]);
    expect(s.hexes['1,0'].garrison![0].enemyId).toBe(survivor);

    const again = atSite({ site: 'spawningGrounds' }, true);
    let t = skipTo(applyAction(again.s, { type: 'enterSite' }).state, 'attack');
    t.combat!.points.melee = { physical: 60, fire: 60, ice: 60, coldFire: 0 };
    t = endPhase(applyAction(t, { type: 'attack', targets: [0, 1] }).state);
    const p = t.players[again.id];
    expect(p.rewards).toEqual(['artifact', 'crystalRoll', 'crystalRoll', 'crystalRoll']);
    expect(t.hexes['1,0'].owner).toBe(again.id);
    expect(legalActions(t).some((a) => a.type === 'enterSite')).toBe(false);
  });

  it('a tomb pits the hero against a Draconum in the dark for a Spell and an Artifact', () => {
    let { s, id } = atSite({ site: 'tomb' }, true);
    s = applyAction(s, { type: 'enterSite' }).state;
    expect(ENEMIES.find((e) => e.id === s.combat!.enemies[0].enemyId)!.group).toBe('draconum');
    expect(s.combat!.nightRules).toBe(true);
    s = skipTo(s, 'attack');
    s.combat!.points.melee = { physical: 30, fire: 30, ice: 30, coldFire: 30 };
    s = endPhase(applyAction(s, { type: 'attack', targets: [0] }).state);
    expect(s.players[id].rewards).toEqual(['spell', 'artifact']);
    expect(s.players[id].reputation).toBe(0); // no Reputation for a Draconum met in a tomb
  });

  it('an altar in the ruins trades three mana of its colour for 7 Fame', () => {
    let { s, id } = atSite({ site: 'ruins', ruin: { token: 'altar-blue', revealed: true } }, true);
    s.source.forEach((d) => (d.color = 'red'));
    expect(legalActions(s).some((a) => a.type === 'enterSite')).toBe(false);
    Object.assign(s.players[id].tokens, { blue: 2 });
    s.players[id].crystals.blue = 2;
    s = applyAction(s, { type: 'enterSite' }).state;
    const p = s.players[id];
    expect([p.fame, p.tokens.blue, p.crystals.blue]).toEqual([7, 0, 1]);
    expect(s.hexes['1,0'].ruin).toBeUndefined();
    expect(s.hexes['1,0'].owner).toBe(id);
    onlyAfterAction(s);
  });

  it('enemies in the ruins guard a reward, and a hidden token is turned over on entry', () => {
    let { s, id } = atSite({ site: 'ruins', ruin: { token: 'brown-purple', revealed: false } }, true);
    expect(viewFor(s, id).hexes['1,0'].ruin).toEqual({ token: 'hidden', revealed: false });
    s = applyAction(s, { type: 'enterSite' }).state;
    const groups = s.combat!.enemies.map((e) => ENEMIES.find((d) => d.id === e.enemyId)!.group);
    expect(groups).toEqual(['dungeon', 'mageTower']);
    s = skipTo(s, 'attack');
    s.combat!.points.melee = { physical: 60, fire: 60, ice: 60, coldFire: 0 };
    s = endPhase(applyAction(s, { type: 'attack', targets: [0, 1] }).state);
    expect(s.players[id].rewards).toEqual(['spell', 'crystals4']);
    s.players[id].cardsUsed = 1;
    s = applyAction(s, { type: 'endTurn' }).state;
    expect(Object.values(s.players[id].crystals)).toEqual([1, 1, 1, 1]);
    expect(s.hexes['1,0'].owner).toBe(id);
  });

  it('revealing a ruins tile places a token, face up by day', () => {
    const s = intoTurns(startTileOnly());
    s.tileStack.push(COUNTRYSIDE_TILES[7]);
    Object.assign(s.players[currentPlayerId(s)!], { q: 1, r: -1, movePoints: 2 });
    const after = applyAction(s, { type: 'explore', i: 1, j: 0 }).state;
    const ruins = Object.values(after.hexes).filter((h) => h.ruin);
    expect(ruins.length).toBe(1);
    expect(ruins[0].ruin!.revealed).toBe(true);
    expect(after.ruinPile.length).toBe(11);
  });
});

/** A turn for the first player with the given Units, at a village east of the portal unless told otherwise. */
function withUnits(ids: string[], site: Record<string, unknown> = { site: 'village' }) {
  const { s, id } = atSite(site, true);
  s.players[id].units = ids.map((u) => ({ id: u, spent: false, wounds: 0, damaged: false }));
  return { s, id };
}

describe('units', () => {
  it('are recruited with Influence where their icon matches, up to the command limit', () => {
    let { s, id } = atSite({ site: 'village' }, true);
    s.offers.units = ['peasants', 'utem-swordsmen', 'foresters'];
    s.players[id].influencePoints = 5;
    const recruits = legalActions(s).filter((a) => a.type === 'recruit') as any[];
    expect(recruits.map((a) => a.index)).toEqual([0, 2]); // Swordsmen need a keep
    s = applyAction(s, { type: 'recruit', index: 0 }).state;
    expect(s.players[id].units.map((u) => u.id)).toEqual(['peasants']);
    expect(s.players[id].influencePoints).toBe(1);
    expect(s.offers.units).toEqual(['utem-swordsmen', 'foresters']);
    // One Command token at level 1: a second Unit means disbanding the first.
    s.players[id].influencePoints = 5;
    expect(legalActions(s)).toContainEqual({ type: 'recruit', index: 1, disband: 0 });
  });

  it('add their abilities to a fight and are spent until the next Round', () => {
    let { s, id } = withUnits(['utem-crossbowmen']);
    s.hexes['1,-1'].enemy = 'prowlers';
    s = applyAction(s, { type: 'challenge', targets: ['1,-1'] }).state;
    s = applyAction(s, find(s, (a) => a.type === 'useUnit' && a.ability === 1)).state; // Ranged Attack 2
    expect(s.combat!.points.ranged.physical).toBe(2);
    expect(s.players[id].units[0].spent).toBe(true);
    expect(legalActions(s).some((a) => a.type === 'useUnit')).toBe(false);
  });

  it('can take damage in place of the hero', () => {
    let { s, id } = withUnits(['peasants']); // armor 3
    s.hexes['1,-1'].enemy = 'ironclads'; // attack 4, brutal: 8 damage
    s = skipTo(applyAction(s, { type: 'challenge', targets: ['1,-1'] }).state, 'damage');
    expect(s.combat!.damage).toEqual({ enemy: 0, remaining: 8 });
    s = applyAction(s, { type: 'assignDamage', to: 0 }).state;
    // The Unit is Wounded and soaks 3; the hero (armor 2) takes the other 5 as three Wounds.
    expect(s.players[id].units[0].wounds).toBe(1);
    expect(s.combat!.phase).toBe('attack');
    expect(s.players[id].hand.filter((x) => x === 'wound').length).toBe(3);
  });

  it('paid abilities need mana, and healing a Unit costs its level', () => {
    let { s, id } = withUnits(['red-cape-monks', 'herbalists']);
    s.source.forEach((d) => (d.color = 'black'));
    s.players[id].units[0].wounds = 1;
    expect(legalActions(s).some((a) => a.type === 'useUnit' && a.unit === 0)).toBe(false); // wounded
    expect(legalActions(s).some((a) => a.type === 'useUnit' && a.unit === 1 && a.ability === 0)).toBe(false); // no green mana
    s.players[id].tokens.green = 1;
    s = applyAction(s, find(s, (a) => a.type === 'useUnit' && a.unit === 1 && a.ability === 0)).state; // Heal 2
    expect(s.players[id].healPoints).toBe(2);
    s = applyAction(s, { type: 'healUnit', unit: 0 }).state; // level II
    expect([s.players[id].units[0].wounds, s.players[id].healPoints]).toEqual([0, 0]);
  });

  it('cannot follow the hero into a dungeon', () => {
    let { s } = withUnits(['peasants'], { site: 'dungeon' });
    s = skipTo(applyAction(s, { type: 'enterSite' }).state, 'attack');
    expect(legalActions(s).some((a) => a.type === 'useUnit')).toBe(false);
  });
});

describe('skills and gained cards', () => {
  it('a once-a-turn skill works every turn; a once-a-Round skill flips', () => {
    let s = intoTurns(twoPlayers());
    const id = currentPlayerId(s)!;
    s.players[id].skills = [
      { id: 'tovak-cold-swordsmanship', flipped: false, usedThisTurn: false },
      { id: 'tovak-i-feel-no-pain', flipped: false, usedThisTurn: false },
      { id: 'goldyx-white-crystal-craft', flipped: false, usedThisTurn: false },
    ];
    s.players[id].hand.push('wound');
    // (Double Time and its like are used by themselves as the turn begins: test/rules6.test.ts.)
    s = applyAction(s, find(s, (a) => a.type === 'useSkill' && a.skill === 'tovak-i-feel-no-pain')).state;
    expect(s.players[id].hand).not.toContain('wound');
    s = applyAction(s, find(s, (a) => a.type === 'useSkill' && a.skill === 'goldyx-white-crystal-craft')).state;
    expect([s.players[id].crystals.blue, s.players[id].tokens.white]).toEqual([1, 1]);
    expect(legalActions(s).some((a) => a.type === 'useSkill')).toBe(false);
    s = toTurnOf(endTurn(applyAction(s, find(s, (a) => a.type === 'rest')).state), id);
    s.players[id].hand.push('wound');
    expect(legalActions(s).filter((a) => a.type === 'useSkill').map((a: any) => a.skill)).toEqual(['tovak-i-feel-no-pain']);
  });

  it('a Spell costs mana for its basic effect and black mana at night for its strong one', () => {
    let s = fight('prowlers', ['fireball']);
    const id = me(s).id;
    s.source.forEach((d) => (d.color = 'green'));
    expect(legalActions(s).some((a) => a.type === 'playCard')).toBe(false);
    me(s).tokens.red = 1;
    expect(legalActions(s).filter((a) => a.type === 'playCard').map((a: any) => a.mode)).toEqual(['basic']);
    s.time = 'night';
    me(s).blackTokens = 1;
    const strong = find(s, (a) => a.type === 'playCard' && a.mode === 'strong');
    s = applyAction(s, strong).state;
    expect(s.combat!.points.siege.fire).toBe(8);
    expect(s.players[id].hand).toEqual(['wound']);
  });

  it('enemy-targeting effects can stop an attack or cut Armor', () => {
    let s = skipTo(fight('ironclads', ['whirlwind', 'tremor']), 'block');
    Object.assign(me(s).tokens, { white: 1, green: 1 });
    s = applyAction(s, find(s, (a) => a.type === 'playCard' && a.ops.some((o) => o.op === 'enemy' && !!o.noAttack))).state;
    s = applyAction(s, find(s, (a) => a.type === 'playCard' && a.ops.some((o) => o.op === 'enemy' && o.armor === -3))).state;
    s = skipTo(s, 'attack');
    expect(me(s).hand.includes('wound')).toBe(false);
    s.combat!.points.melee.fire = 1; // armor 3 - 3, floor of 1
    expect(legalActions(s)).toContainEqual({ type: 'attack', targets: [0] });
  });

  it('an Artifact reward is a choice of two at end of turn, placed on top of the deck', () => {
    let s = intoTurns(twoPlayers());
    const id = currentPlayerId(s)!;
    Object.assign(s.players[id], { rewards: ['artifact'], cardsUsed: 1 });
    const top = s.decks.artifacts.slice(-2).reverse();
    s = endTurn(s);
    expect(s.players[id].pending[0]).toEqual({ kind: 'artifact', options: top });
    const claimed = applyAction(s, { type: 'claim', index: 1 });
    expect(claimed.irreversible).toBe(false);
    s = claimed.state;
    expect(s.players[id].deck.at(-1)).toBe(top[1]);
    expect(s.decks.artifacts[0]).toBe(top[0]);
    expect(s.endOfTurn).toMatchObject({ confirm: true });
    s = applyAction(s, { type: 'finishTurn' }).state;
    expect(s.endOfTurn).toBeNull();
  });

  it('end-of-turn choices can be taken back, one by one, until the turn is finished', () => {
    const s = intoTurns(twoPlayers());
    const id = currentPlayerId(s)!;
    // Two choices: a Spell, then a level-up. Its Skills are drawn as the turn ends, so neither choice turns anything up.
    Object.assign(s.players[id], { rewards: ['spell'], fame: 3, cardsUsed: 1 });
    const g = new Game(s);
    g.act({ type: 'endTurn' });
    const atChoice = JSON.stringify(g.state);
    const spells = g.state.offers.spells.slice();
    g.act(g.legal().find((a) => a.type === 'claim' && a.index === 0)!);
    expect(g.state.offers.spells).toEqual(spells.slice(1));
    expect(g.canUndo()).toBe(true);
    g.act(g.legal().find((a) => a.type === 'claim' && !!a.skill)!);
    // All chosen: what is left is to discard cards before drawing, if wanted, and finish.
    expect(g.legal().at(-1)).toEqual({ type: 'finishTurn' });
    expect(g.legal().slice(0, -1).every((a) => a.type === 'tidy')).toBe(true);
    expect(g.canUndo()).toBe(true);
    g.undo();
    g.undo();
    expect(JSON.stringify(g.state)).toBe(atChoice);
    // Finishing the turn tops the offer up and passes the turn; that cannot be taken back.
    g.act(g.legal().find((a) => a.type === 'claim' && a.index === 1)!);
    g.act(g.legal()[0]);
    g.act({ type: 'finishTurn' });
    expect(g.state.offers.spells.length).toBe(spells.length);
    expect(g.canUndo()).toBe(false);
    expect(currentPlayerId(g.state)).not.toBe(id);
  });
});

describe('cities and scoring', () => {
  function cityState() {
    const { s, id } = atSite({ site: 'city', color: 'white', garrison: [{ enemyId: 'guardsmen', revealed: true }, { enemyId: 'freezers', revealed: true }], shields: {}, shieldOrder: [] });
    s.cityCount = 1;
    s.players[id].movePoints = 2;
    return { s: applyAction(s, { type: 'move', q: 1, r: 0 }).state, id };
  }

  it('a White city adds 1 Armor to its defenders and a partial win leaves Shields but no city', () => {
    let { s, id } = cityState();
    expect(s.players[id].reputation).toBe(-1);
    s = skipTo(s, 'attack');
    s.combat!.points.melee = { physical: 7, fire: 0, ice: 0, coldFire: 0 };
    expect(legalActions(s).some((a) => a.type === 'attack')).toBe(false); // Guardsmen armor 7 + 1
    s.combat!.points.melee.physical = 8;
    s = endPhase(applyAction(s, { type: 'attack', targets: [0] }).state);
    expect(s.hexes['1,0'].shields).toEqual({ [id]: 1 });
    expect(s.hexes['1,0'].owner).toBeUndefined();
    expect([s.players[id].q, s.players[id].r]).toEqual([0, 0]);
    expect(s.hexes['1,0'].garrison!.map((g) => g.enemyId)).toEqual(['freezers']);
  });

  it('taking the last city starts the final turns, and scoring counts achievements', () => {
    let { s, id } = cityState();
    s = skipTo(s, 'attack');
    s.combat!.points.melee = { physical: 100, fire: 0, ice: 0, coldFire: 0 };
    s = endPhase(applyAction(s, { type: 'attack', targets: [0, 1] }).state);
    expect(s.hexes['1,0'].owner).toBe(id);
    expect(s.finalTurns).toBe(3);
    s.players[id].crystals.red = 3;
    s.players[id].deck.push('fireball', 'fire-bolt', 'ruby-ring');
    const mine = scoreGame(s).find((x) => x.playerId === id)!;
    expect([mine.knowledge, mine.loot, mine.cities]).toEqual([3, 3, 7]);
    // Greatest Knowledge, Greatest Loot and Greatest City Conqueror, less the Greatest Beating for the Wounds of the assault.
    expect(mine.beating).toBeLessThan(0);
    expect(mine.titles).toBeGreaterThanOrEqual(3 + 3 + 5 - 3);
    // One turn each for both players after this one, then the game is over.
    let turns = 0;
    while (s.phase !== 'gameOver') {
      const legal = legalActions(s);
      const end = legal.find((a) => a.type === 'endTurn');
      if (end) turns++;
      s = applyAction(s, end ?? legal.find((a) => a.type === 'rest' || a.type === 'slowRecovery' || a.type === 'claim') ?? legal[0]).state;
    }
    expect(turns).toBe(3);
  });
});

describe('tracks', () => {
  it('matches the printed Fame and Reputation tracks', () => {
    expect([0, 2, 3, 7, 8, 23, 24, 98, 99, 119].map(levelFor)).toEqual([1, 1, 2, 2, 3, 4, 5, 9, 10, 10]);
    expect([-7, -6, -1, 0, 1, 2, 7].map(reputationModifier)).toEqual([null, -5, 0, 0, 0, 1, 5]);
  });
});

describe('reference data', () => {
  it('has city garrisons that grow with level, and complete skill sets', () => {
    for (const color of BASIC_COLORS) {
      expect(CITY_GARRISON[color].length).toBe(11);
      expect(CITY_GARRISON[color].map((g) => g.length)).toEqual(
        color === 'white' || color === 'red' ? [1, 2, 2, 3, 3, 4, 4, 4, 5, 5, 5] : [2, 2, color === 'green' ? 3 : 2, 3, 3, color === 'blue' ? 3 : 4, 4, 4, color === 'blue' ? 4 : 5, 5, 5],
      );
    }
    expect(SKILLS.filter((s) => s.hero === 'Arythea').length).toBe(10);
    expect(SKILLS.filter((s) => s.hero === 'Tovak').length).toBe(10);
    expect(SKILLS.filter((s) => s.hero === 'Norowas').length).toBe(10);
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length);
    expect(SKILLS.length).toBe(70);
    // Base-game card library: 20 regular and 20 elite Unit cards, 28 Advanced Actions (7 a colour), 16 Spells (4 a colour), 16 Artifacts.
    const copies = (elite: boolean) => UNITS.filter((u) => u.elite === elite).reduce((n, u) => n + u.copies, 0);
    expect([copies(false), copies(true)]).toEqual([20, 20]);
    for (const color of BASIC_COLORS) {
      expect(ADVANCED_ACTIONS.filter((c) => c.color === color).length).toBe(7);
      expect(SPELLS.filter((c) => c.color === color).length).toBe(5);
    }
    expect(ARTIFACTS.length).toBe(16);
    expect(RUIN_TOKENS.length).toBe(12);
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
          expect(p.units.length).toBeLessThanOrEqual(commandTokens(p));
          expect(s.hexes[`${p.q},${p.r}`].enemy).toBeUndefined();
          expect(p.movePoints).toBeGreaterThanOrEqual(0);
          expect(s.hexes[`${p.q},${p.r}`]).toBeDefined();
        }
        if (s.round !== lastRound && s.phase !== 'gameOver') {
          expect(s.time).toBe(s.round % 2 === 1 ? 'day' : 'night');
          lastRound = s.round;
        }
        if (++steps > 200000) throw new Error('game did not terminate');
      }
      expect(s.round).toBeLessThanOrEqual(7);
      expect(scoreGame(s).length).toBe(n);
    }
  });
  it('draws the order for choosing tactics by lot when the game is set up, and by Fame after that', () => {
    // Over many games every hero is first to choose about as often as any other, and every order turns up.
    for (const n of [2, 3, 4]) {
      const first = new Array(n).fill(0);
      const orders = new Set<string>();
      for (let seed = 1; seed <= 600; seed++) {
        const s = createGame({ seed: seed * 7919, players: ['Arythea', 'Tovak', 'Goldyx', 'Norowas'].slice(0, n).map((hero, i) => ({ name: `P${i}`, hero, controller: 'human' as const })), totalRounds: 2 });
        expect([...s.tacticsQueue].sort()).toEqual([...Array(n).keys()]);
        first[s.tacticsQueue[0]]++;
        orders.add(s.tacticsQueue.join(''));
      }
      for (const count of first) expect(Math.abs(count - 600 / n)).toBeLessThan(600 / n * 0.3);
      expect(orders.size).toBe([0, 1, 2, 6, 24][n]);
    }
    // The same seed gives the same order, so a game can be replayed.
    const again = (seed: number) => createGame({ seed, players: [{ name: 'A', hero: 'Arythea', controller: 'human' }, { name: 'B', hero: 'Tovak', controller: 'human' }, { name: 'C', hero: 'Goldyx', controller: 'human' }], totalRounds: 2 }).tacticsQueue;
    expect(again(42)).toEqual(again(42));
  });
});
