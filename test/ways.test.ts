import { describe, expect, it } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, neighbors, type Action, type GameState, type Hex, type Player } from '../src/engine';
import { tileWords, wayMark, wayWords, waysFor } from '../src/ui/ways';
import { reachable } from '../src/ui/reach';

// "I want to be able to display how many move points it takes to get to any given hex when I hover or click on a hex"
// (Sam, 2026-12-30). What is told must be what walking there then costs by the rules, whatever Move the hero has now.

const rich = (s: GameState, id: number, n = 999): GameState => ({ ...s, players: s.players.map((p) => (p.id === id ? { ...p, movePoints: n } : p)) });

/** Every space real moves can lead to with Move to spare: the least each took, and the least without provoking anybody. */
function played(s: GameState, id: number): Map<string, { cost: number; calm: number | null }> {
  const out = new Map<string, { cost: number; calm: number | null }>();
  const seen = new Set<string>();
  const open = [{ s: rich(s, id), cost: 0 }];
  while (open.length) {
    open.sort((a, b) => a.cost - b.cost);
    const at = open.shift()!;
    const p = at.s.players[id];
    const key = `${p.q},${p.r},${!!p.flight},${!!p.terrain.once}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (const a of legalActions(at.s)) {
      if (a.type !== 'move') continue;
      const next = applyAction(at.s, a, true).state;
      const c = next.combat;
      const cost = at.cost + at.s.players[id].movePoints - (c ? 0 : next.players[id].movePoints);
      const k = `${a.q},${a.r}`;
      // (A fight takes the Move that is left: what the step itself cost is asked with just enough of it in hand.)
      const paid = c ? at.cost + stepCost(at.s, id, a) : cost;
      const provoked = !!c && c.enemies.some((e) => e.hexKey !== null && e.hexKey !== k);
      const was = out.get(k);
      const calm = provoked ? was?.calm ?? null : Math.min(paid, was?.calm ?? Infinity);
      out.set(k, { cost: Math.min(paid, was?.cost ?? Infinity), calm });
      if (!c) open.push({ s: next, cost: paid });
    }
  }
  out.delete(`${s.players[id].q},${s.players[id].r}`);
  return out;
}
/** The least Move with which the rules allow this step. */
function stepCost(s: GameState, id: number, a: Extract<Action, { type: 'move' }>): number {
  for (let n = 0; n < 12; n++) if (legalActions(rich(s, id, n)).some((x) => x.type === 'move' && x.q === a.q && x.r === a.r)) return n;
  throw new Error('no price found');
}

/** Positions out of real games: heroes that wander, explore and act at random, stopped now and then as their turn stands. */
function* positions(seed: number, count: number, every: number): Generator<GameState> {
  let x = seed * 7919 + 1;
  const pick = (n: number): number => { x = (x * 1103515245 + 12345) % 2147483648; return Math.floor((x / 2147483648) * n); };
  let s = createGame({ seed, players: ['Tovak', 'Arythea', 'Goldyx'].slice(0, 2 + (seed % 2)).map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  let given = 0;
  for (let i = 0; i < 4000 && given < count; i++) {
    const id = currentPlayerId(s);
    if (id === null) return;
    const legal = legalActions(s);
    // Land is wanted: a tile is laid whenever one can be, and Move is found for it now and then.
    const lay = legal.filter((a) => a.type === 'explore');
    const walk = legal.filter((a) => a.type === 'move');
    if (s.phase === 'turns' && !s.combat && pick(3) === 0) s = rich(s, id, pick(7));
    const from = lay.length && pick(2) ? lay : walk.length && pick(2) ? walk : legal;
    const a = from[pick(from.length)];
    if (!legalActions(s).some((b) => JSON.stringify(b) === JSON.stringify(a))) continue;
    s = applyAction(s, a, true).state;
    const p = s.players[currentPlayerId(s) ?? 0];
    if (i % every === 0 && s.phase === 'turns' && !s.combat && !s.endOfTurn && !p.rested && !p.actionDone && !p.interacted && legalActions(rich(s, p.id)).some((b) => b.type === 'move')) { given++; yield s; }
  }
}
/** The same position with a card or Skill at work that changes what walking costs or how it goes. */
const twists: [string, (s: GameState, p: Player) => void][] = [
  ['as it is', () => undefined],
  ['at night', (s) => { s.time = s.time === 'day' ? 'night' : 'day'; }],
  ['Path Finding', (_, p) => { p.terrain.reduce.push({ terrains: ['plains', 'hills', 'forest', 'wasteland', 'desert', 'swamp', 'lake', 'mountain'], by: 1, min: 2 }); }],
  ['Druidic Paths', (_, p) => { p.terrain.once = { by: 1, min: 2 }; }],
  ['a bridge of frost', (_, p) => { p.terrain.set.lake = 1; p.terrain.set.swamp = 1; }],
  ['Space Bending', (_, p) => { p.spaceBending = true; }],
  ['Wings of Wind', (_, p) => { p.flight = { max: 5, cost: 'perSpace' }; }],
  ['the Flight Skill', (_, p) => { p.flight = { max: 2, cost: 'skill' }; }],
  ['Underground Travel', (_, p) => { p.flight = { max: 3, cost: 'free', avoid: ['swamp', 'lake'] }; }],
  ['a rival\'s Prayer of Weather', (s, p) => { s.center.weather = (p.id + 1) % s.players.length; }],
];

const bare = (s: GameState, k: string, set: Partial<Hex> = {}): void => {
  const h = s.hexes[k];
  for (const x of ['site', 'color', 'enemy', 'rampaging', 'owner', 'garrison', 'ruin'] as const) delete h[x];
  Object.assign(h, { terrain: 'plains' }, set);
};
/** Tovak at the portal by day with 3 Move, Arythea away, on open plains. */
function table(set: (s: GameState, p: Player) => void = () => undefined, rules?: number): GameState {
  let s = createGame({ seed: 7, rules, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  for (const k of Object.keys(s.hexes)) bare(s, k);
  Object.assign(s.players[0], { hand: ['march', 'rage'], q: 0, r: 0, movePoints: 3, cardsUsed: 1, actionsTaken: 1 });
  Object.assign(s.players[1], { q: -1, r: 1 });
  if (!s.hexes['-1,1']) Object.assign(s.players[1], { q: 0, r: 0 });
  set(s, s.players[0]);
  return s;
}
const said = (s: GameState, k: string, id = 0): string => { const w = wayWords(s, waysFor(s, id), k)!; return [w.head, ...w.lines].join(' | '); };

describe('what it takes to get to a space', () => {
  it('is what walking there costs by the rules, in positions out of many games, by day and night', () => {
    let spaces = 0, spots = 0, provoking = 0;
    const times = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      let n = 0;
      for (const at of positions(seed, 5, 23)) {
        for (const [name, twist] of n++ % 2 ? twists.slice(0, 5) : [twists[0], ...twists.slice(5)]) {
          const s = structuredClone(at);
          const id = currentPlayerId(s)!;
          twist(s, s.players[id]);
          s.players[id].movePoints = 0;
          const real = played(s, id);
          const w = waysFor(s, id);
          const what = `seed ${seed}, position ${n}, ${name}`;
          expect(w.halt, what).toBe(null);
          expect([...w.to.keys()].sort(), what).toEqual([...real.keys()].sort());
          for (const [k, r] of real) {
            const way = w.to.get(k)!;
            expect([k, way.cost, way.calm], what).toEqual([k, r.cost, r.calm]);
            if (way.provokes.length) provoking++;
            spaces++;
          }
          // Every other space says why not.
          for (const k of Object.keys(s.hexes)) if (!real.has(k) && k !== `${s.players[id].q},${s.players[id].r}`) expect(wayWords(s, w, k), `${what}, ${k}`).not.toBe(null);
          times.add(s.time);
          spots++;
        }
      }
    }
    expect([...times].sort()).toEqual(['day', 'night']);
    expect(spots).toBeGreaterThan(250);
    expect(spaces).toBeGreaterThan(4000);
    expect(provoking).toBeGreaterThan(50);
  }, 240_000);

  it('is the number the map gives, wherever the Move in hand reaches', () => {
    let n = 0;
    for (let seed = 20; seed < 28; seed++) for (const at of positions(seed, 4, 19)) {
      const s = rich(at, currentPlayerId(at)!, 6);
      const w = waysFor(s, currentPlayerId(s)!);
      const free = waysFor({ ...rich(at, currentPlayerId(at)!, 0) }, currentPlayerId(at)!);
      for (const [k, r] of reachable(s)) {
        expect(w.to.get(k)!.cost).toBe(r.cost);
        // The search that knows no limit finds the same walk.
        expect([k, free.to.get(k)!.cost, free.to.get(k)!.provokes.length]).toEqual([k, r.cost, r.provokes.length]);
        n++;
      }
    }
    expect(n).toBeGreaterThan(200);
  }, 120_000);
});

describe('in words', () => {
  const [near, far] = ['1,0', '2,-1'];
  it('sets it against the Move in hand', () => {
    expect(said(table(), near)).toBe('2 Move to get here | You have 3, so 1 would be left.');
    expect(said(table(), far)).toBe('4 Move to get here | You have 3: 1 more needed.');
    expect(said(table((_, p) => { p.movePoints = 4; }), far)).toBe('4 Move to get here | That is all the Move you have.');
    expect(said(table((_, p) => { p.movePoints = 0; }), near)).toBe('2 Move to get here | You have 0: 2 more needed.');
    const s = table();
    expect(wayWords(s, waysFor(s, 0), '0,0')).toBe(null);
    expect(wayMark(s, waysFor(s, 0), far)).toEqual({ text: '4', note: 'NEED 1 MORE', fight: false });
    expect(wayMark(s, waysFor(s, 0), '0,0')).toBe(null);
  });
  it('says when the walk is not for this turn, and counts no card that lasts for this turn only', () => {
    const set = (x: Partial<Player>) => table((_, p) => { p.terrain.set.plains = 1; Object.assign(p, x); });
    expect(said(set({}), near)).toMatch(/^1 Move to get here/);
    expect(said(set({ rested: true }), near)).toBe('2 Move to get here | Not this turn: you rested.');
    expect(said(set({ interacted: true, movePoints: 0 }), near)).toContain('dealing with the locals ended your moving');
    expect(said(set({ actionDone: true }), near)).toContain('your action ended your moving');
    // On another's turn it is told all the same, from where the hero stands.
    const s = set({});
    s.turnIndex = s.turnOrder.indexOf(1);
    expect(said(s, near)).toBe('2 Move to get here | From where you stand, on your turn, if nothing changes before then.');
    const w = table((_, p) => { p.hand = ['wound', 'wound']; p.cardsUsed = p.actionsTaken = p.movePoints = 0; });
    expect(said(w, near)).toContain('with only Wounds in hand you can only rest');
  });
  it('names a fight that arriving starts, and a way round it', () => {
    // The enemy is beside the portal and beside the next space: stepping straight there passes it.
    const s = table((g) => bare(g, '0,-1', { rampaging: 'orc', enemy: 'prowlers' }));
    expect(said(s, '1,-1')).toBe('2 Move to get here | You have 3. The other 1 would be lost when the fight begins. | The last step passes Prowlers, which starts a fight. | Another way, for 4 Move, starts no fight.');
    expect(wayMark(s, waysFor(s, 0), '1,-1')!.fight).toBe(true);
    expect(said(s, '0,-1')).toBe('No way in: an enemy holds this space | You are already beside it.');
    const keep = table((g) => bare(g, far, { site: 'keep', garrison: [{ enemyId: 'prowlers', revealed: false }] }));
    expect(said(keep, far)).toBe('4 Move to get here | You have 3: 1 more needed. | Arriving is an assault on the keep: it starts a fight and costs 1 Reputation.');
  });
  it('says why no walk leads there', () => {
    expect(said(table((g) => bare(g, near, { terrain: 'lake' })), near)).toBe('No way in | A lake can be entered only with a card or Skill that allows it.');
    // Shut in by water on every side.
    const shut = table((g) => { for (const [q, r] of neighbors(0, 0)) if (g.hexes[`${q},${r}`]) g.hexes[`${q},${r}`].terrain = 'lake'; });
    expect(said(shut, far)).toBe('No way there yet | Lakes, mountains or unexplored land lie in between.');
    expect(wayMark(shut, waysFor(shut, 0), far)!.text).toBe('✕');
    // Every way in leads through a keep.
    const walled = table((g) => { for (const [q, r] of neighbors(0, 0)) if (g.hexes[`${q},${r}`]) bare(g, `${q},${r}`, { site: 'keep', garrison: [{ enemyId: 'prowlers', revealed: false }] }); });
    expect(said(walled, far)).toBe('Not in one walk | Every way there runs into a fight first, and a fight ends your moving. In the way: the defended keep. | With that way clear it would take 4 Move from where you stand.');
    // A rival at home in their own keep.
    const home = table((g) => { bare(g, near, { site: 'keep', owner: 1 }); Object.assign(g.players[1], { q: 1, r: 0 }); });
    expect(said(home, near)).toBe('No way in right now | Arythea is here, at home in this keep.');
    // Another hero's space is walked through (rules 9), and was closed before.
    const met = (rules?: number) => table((g) => Object.assign(g.players[1], { q: 1, r: 0 }), rules);
    expect(said(met(), near)).toBe('2 Move to get here | You have 3, so 1 would be left. | Nobody can stop here, only walk on.');
    expect(said(met(8), near)).toBe('No way in right now | Arythea is here.');
  });
  it('for land not explored yet, adds the walk beside it and the exploring', () => {
    const s = table();
    const w = waysFor(s, 0);
    expect(w.tiles.size).toBeGreaterThan(0);
    for (const [at, t] of w.tiles) {
      const words = tileWords(s, w, at)!;
      expect(words.head).toBe(`${t.walk + 2} Move to explore here`);
      // By the rules: with exactly so much Move some walk ends in exploring this very place.
      const can = (n: number): boolean => {
        const open = [rich(s, 0, n)], seen = new Set<string>();
        while (open.length) {
          const x = open.shift()!;
          for (const a of legalActions(x)) {
            if (a.type === 'explore' && `${a.i},${a.j}` === at) return true;
            if (a.type !== 'move') continue;
            const next = applyAction(x, a, true).state;
            const id = `${a.q},${a.r},${next.players[0].movePoints}`;
            if (!next.combat && !seen.has(id)) { seen.add(id); open.push(next); }
          }
        }
        return false;
      };
      expect([at, can(t.cost), can(t.cost - 1)]).toEqual([at, true, false]);
    }
  });
});
