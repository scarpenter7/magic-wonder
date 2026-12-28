import { describe, expect, it } from 'vitest';
import {
  RULES, applyAction, createGame, currentPlayerId, legalActions, neighbors, passingThrough, withdrawal,
  type Action, type GameState, type Hex, type Player,
} from '../src/engine';
import { AiHero } from '../src/ai/ai';

// Rules 9 (Sam, 2026-12-28, "Yes, allow passing"): heroes walk through each other's spaces, as the Ultimate Edition
// rulebook has it (p. 7), still without fights between them: nothing is done there, and a turn that ends there is
// followed by Forced Withdrawal. Each rule is tested as it is now, and as it still is in a game begun under rules 8.

/** Three spaces in a row from the hero, bare plains: `a` next to the hero, where the other hero stands, and `b` past it. */
const A = '1,0';
const B = '2,-1';
const bare = (s: GameState, k: string, set: Partial<Hex> = {}): Hex => {
  const h = s.hexes[k];
  for (const x of ['site', 'color', 'enemy', 'rampaging', 'owner', 'garrison', 'shields', 'shieldOrder', 'burned', 'ruin'] as const) delete h[x];
  return Object.assign(h, { terrain: 'plains' }, set);
};
function table(rules?: number, move = 9): GameState {
  let s = createGame({ seed: 7, rules, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  for (const k of Object.keys(s.hexes)) bare(s, k);
  const p = me(s);
  Object.assign(p, { hand: ['march', 'march', 'rage'], q: 0, r: 0, movePoints: move, cardsUsed: 1, actionsTaken: 1 });
  Object.assign(rival(s), { q: 1, r: 0 });
  return s;
}
const me = (s: GameState): Player => s.players[currentPlayerId(s)!];
const rival = (s: GameState): Player => s.players[1 - currentPlayerId(s)!];
const all = <T extends Action['type']>(s: GameState, type: T): Extract<Action, { type: T }>[] => legalActions(s).filter((a): a is Extract<Action, { type: T }> => a.type === type);
const kinds = (s: GameState): Set<string> => new Set(legalActions(s).map((a) => a.type));
const step = (k: string) => (a: Action): boolean => a.type === 'move' && `${a.q},${a.r}` === k;
const can = (s: GameState, k: string): boolean => legalActions(s).some(step(k));
const go = (s: GameState, ...ks: string[]): GameState => ks.reduce((g, k) => applyAction(g, legalActions(g).find(step(k))!).state, s);
const finish = (s: GameState): GameState => {
  s = applyAction(s, all(s, 'endTurn')[0]).state;
  while (s.endOfTurn) s = applyAction(s, all(s, 'finishTurn')[0] ?? legalActions(s)[0]).state;
  return s;
};
const wounds = (p: Player): number => [...p.hand, ...p.discard, ...p.deck].filter((c) => c === 'wound').length;

describe('rules 9: walking through each other\'s spaces', () => {
  it('is what new games are played with, and the spaces of these tests lie as they say', () => {
    expect(RULES).toBe(9);
    const s = table();
    expect([A, B].every((k) => s.hexes[k])).toBe(true);
    expect(neighbors(0, 0).map(String)).toContain(A);
    expect(neighbors(0, 0).map(String)).not.toContain(B);
    expect(neighbors(1, 0).map(String)).toContain(B);
  });

  it('a hero walks through and on, for the ground\'s cost and without a Wound; under rules 8 the space is closed', () => {
    const s = go(table(), A, B);
    const id = currentPlayerId(s)!;
    expect(me(s).movePoints).toBe(5);
    expect(withdrawal(s, me(s))).toBe(0);
    const r = finish(s);
    expect([r.players[id].q, r.players[id].r, wounds(r.players[id])]).toEqual([2, -1, 0]);
    expect(can(table(8), A)).toBe(false);
  });

  it('a turn that ends there goes back the way it came, a Wound for each space', () => {
    let s = go(table(), A);
    const id = currentPlayerId(s)!;
    expect(passingThrough(s, me(s))).toBe(true);
    expect(withdrawal(s, me(s))).toBe(1);
    let r = finish(s);
    expect([r.players[id].q, r.players[id].r, wounds(r.players[id])]).toEqual([0, 0, 1]);
    // Two others in a row: back past both.
    s = table();
    s.players.push({ ...structuredClone(rival(s)), id: 2, name: 'Third', q: 2, r: -1 });
    s.turnOrder.push(2);
    s = go(s, A, B);
    expect(withdrawal(s, me(s))).toBe(2);
    r = finish(s);
    expect([r.players[id].q, r.players[id].r, wounds(r.players[id])]).toEqual([0, 0, 2]);
  });

  it('nothing is done there: no dealing, plunder, burning, entering, or challenge; exploring and walking on are fine', () => {
    for (const site of ['village', 'monastery', 'mageTower', 'dungeon', 'tomb'] as const) {
      const s = table();
      Object.assign(s.hexes[A], { site, ...(site === 'mageTower' ? { owner: rival(s).id } : {}) });
      s.hexes[B].enemy = 'prowlers';
      const g = go(s, A);
      Object.assign(me(g), { influencePoints: 20, movePoints: 9 });
      me(g).crystals = { red: 3, blue: 3, green: 3, white: 3 };
      me(g).hand.push('wound');
      const there = kinds(g);
      for (const k of ['recruit', 'buy', 'buyHealing', 'plunder', 'burnMonastery', 'enterSite', 'challenge']) expect(there.has(k), `${k} at ${site}`).toBe(false);
      for (const k of ['move', 'endTurn', 'playCard']) expect(there.has(k), `${k} at ${site}`).toBe(true);
      // With the other hero gone, the same place can be dealt with, and the enemy beside it challenged.
      Object.assign(rival(g), { q: 0, r: 0 });
      const alone = kinds(g);
      expect(alone.has('challenge')).toBe(true);
      expect(['recruit', 'buyHealing', 'burnMonastery', 'enterSite', 'buy'].some((k) => alone.has(k)), site).toBe(true);
    }
    const open = createGame({ seed: 7, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
    let s = open;
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    // Some space beside unexplored land, with the other hero on it.
    const edge = Object.values(s.hexes).find((h) => {
      if (h.site || h.enemy) return false;
      const g = structuredClone(s);
      Object.assign(me(g), { q: h.q, r: h.r, movePoints: 9 });
      return kinds(g).has('explore');
    })!;
    Object.assign(me(s), { q: edge.q, r: edge.r, movePoints: 9 });
    Object.assign(rival(s), { q: edge.q, r: edge.r });
    expect(passingThrough(s, me(s))).toBe(true);
    expect(kinds(s).has('explore')).toBe(true);
  });

  it('a mine or a glade gives nothing to a hero sent back from it, and gives what the space gone back to has', () => {
    const s = table();
    Object.assign(s.hexes[A], { site: 'mine', color: 'red' });
    Object.assign(s.hexes['0,0'], { site: 'mine', color: 'blue' });
    me(s).crystals = { red: 0, blue: 0, green: 0, white: 0 };
    const id = currentPlayerId(s)!;
    expect(finish(go(s, A)).players[id].crystals).toEqual({ red: 0, blue: 1, green: 0, white: 0 });
  });

  it('a keep with its owner at home is closed; their empty keep is assaulted as ever', () => {
    const s = table();
    Object.assign(s.hexes[A], { site: 'keep', owner: rival(s).id, garrison: [] });
    expect(can(s, A)).toBe(false);
    Object.assign(rival(s), { q: 2, r: -1 });
    expect(can(s, A)).toBe(true);
    expect(go(s, A).combat).toBeTruthy();
  });

  it('a step there that would provoke a rampaging enemy is closed; the same step is open where nobody stands, and with bent space', () => {
    const s = table();
    const both = neighbors(0, 0).map(String).find((k) => k !== A && neighbors(1, 0).map(String).includes(k) && s.hexes[k])!;
    s.hexes[both].enemy = 'prowlers';
    expect(can(s, A)).toBe(false);
    const bent = structuredClone(s);
    me(bent).spaceBending = true;
    expect(can(bent, A)).toBe(true);
    Object.assign(rival(s), { q: 2, r: -1 });
    expect(go(s, A).combat).toBeTruthy();
  });

  it('a failed assault from there goes back to it, and from it to safe ground', () => {
    let s = table();
    Object.assign(s.hexes[B], { site: 'keep', garrison: [{ enemyId: 'prowlers', revealed: true }] });
    s = go(s, A, B);
    const id = currentPlayerId(s)!;
    expect(s.combat!.from).toEqual({ q: 1, r: 0 });
    s.combat!.enemies[0].noAttack = true;
    while (s.combat) s = applyAction(s, { type: 'endPhase' }).state;
    expect([me(s).q, me(s).r]).toEqual([1, 0]);
    expect(withdrawal(s, me(s))).toBe(1);
    const r = finish(s);
    expect([r.players[id].q, r.players[id].r, wounds(r.players[id])]).toEqual([0, 0, 1]);
  });

  it('a flight lands on a safe space, which another hero\'s is not; nor does Underground Attack come up in a keep with its owner at home', () => {
    const s = table();
    me(s).flight = { max: 3, cost: 'free' } as Player['flight'];
    me(s).movePoints = 0;
    expect(can(s, A)).toBe(false);
    expect(can(s, B)).toBe(true);
    Object.assign(s.hexes[A], { site: 'keep', owner: rival(s).id, garrison: [] });
    me(s).flight = { max: 3, cost: 'free', assault: true } as Player['flight'];
    expect(can(s, A)).toBe(false);
    Object.assign(rival(s), { q: 2, r: -1 });
    expect(can(s, A)).toBe(true);
  });

  it('the portal and a conquered city are shared, as before', () => {
    const s = table();
    Object.assign(s.hexes[A], { site: 'city', color: 'white', owner: rival(s).id, garrison: [], shields: { [rival(s).id]: 1 } });
    const g = go(s, A);
    expect(passingThrough(g, me(g))).toBe(false);
    expect(withdrawal(g, me(g))).toBe(0);
    expect(all(g, 'endTurn').length).toBe(1);
  });

  it('computer heroes walk through, and do not end a turn on another hero\'s space by choice', { timeout: 120000 }, () => {
    let through = 0;
    let sentBack = 0;
    let turns = 0;
    for (const seed of [1, 2]) {
      let s = createGame({ seed, players: ['Tovak', 'Arythea', 'Goldyx', 'Norowas'].map((hero) => ({ name: hero, hero, controller: 'ai' as const })) });
      const ai = s.players.map((_, i) => new AiHero({ playouts: 40, seed: seed * 10 + i } as never));
      for (let i = 0; i < 1500 && s.phase !== 'gameOver'; i++) {
        const id = currentPlayerId(s);
        if (id === null) break;
        const a = ai[id].choose(s);
        if (a.type === 'endTurn') { turns++; if (passingThrough(s, me(s))) sentBack++; }
        const done = applyAction(s, a);
        s = done.state;
        ai[id].observe(done.irreversible);
        if (a.type === 'move' && currentPlayerId(s) === id && passingThrough(s, s.players[id])) through++;
      }
    }
    // (Few tries at a turn, to keep the test short: now and then none of them finds the way on.)
    expect(through).toBeGreaterThan(sentBack);
    expect(sentBack / turns).toBeLessThan(0.02);
  });
});
