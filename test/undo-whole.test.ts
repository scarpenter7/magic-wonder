import { describe, expect, it } from 'vitest';
import { Game, actionKey, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState, type Op, type TurnEntry, type UndoEntry } from '../src/engine';
import { Rng } from '../src/engine/rng';
import { placeTile } from '../src/engine/state';
import { CORE_TILES, COUNTRYSIDE_TILES } from '../src/engine/tiles';

// Sam (2026-12-30): a hero played Refreshing Walk (Move 2, Heal 1), spent the Healing, walked into ruins and entered them.
// Undo then took back the Healing and left the Move, "but that doesn't make sense because those two are coupled together
// with the card". Past a move that stays, what a card, Unit or Skill gave now goes only together with it.

type Play = Extract<Action, { type: 'playCard' }>;
const me = (g: Game) => g.state.players[currentPlayerId(g.state)!];
const did = (g: Game) => g.moves.map((m) => m.action.type);
/** The turn's plays by the card, Skill or Unit used, other moves by their kind. */
const told = (g: Game) => g.moves.map(({ action: a, before }) => {
  const p = before.players[currentPlayerId(before)!];
  return a.type === 'playCard' ? p.hand[a.handIndex] : a.type === 'useSkill' ? a.skill : a.type === 'useUnit' ? p.units[a.unit].id : a.type;
});
function play(g: Game, card: string, mode: string, pick: (ops: Op[]) => boolean = () => true): void {
  const a = g.legal().find((x): x is Play => x.type === 'playCard' && x.mode === mode && me(g).hand[x.handIndex] === card && pick(x.ops));
  if (!a) throw new Error(`cannot play ${card} ${mode}`);
  g.act(a);
}
function make(g: Game, type: Action['type'], pick: (a: never) => boolean = () => true): void {
  const a = g.legal().find((x) => x.type === type && pick(x as never));
  if (!a) throw new Error(`cannot ${type}`);
  g.act(a);
}
const draws = (ops: Op[]) => ops.some((o) => o.op === 'draw');

/** The turn in the game Sam was sent (Round 4, Arythea to act), as read from its save on 2026-12-30: the hero, the cards, the mana and the tiles about them. */
function sentTurn(): Game {
  let s = createGame({ seed: 450585, rules: 9, totalRounds: 6, players: ['Arythea', 'Tovak'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.time = 'night';
  const rng = new Rng(s);
  const tile = (id: string) => [...COUNTRYSIDE_TILES, ...CORE_TILES].find((t) => t.id === id)!;
  placeTile(s, tile('countryside-9'), 3, 0, rng);
  placeTile(s, tile('countryside-1'), 2, 1, rng);
  s.tileStack = [tile('core-4')];
  s.ruinPile = ['green-red'];
  Object.assign(s, { round: 4, turnOrder: [0, 1], turnIndex: 0, rngState: -1180796161 });
  s.center.exploit = { owner: 1, color: 'white', hit: {} };
  s.source = (['white', 'white', 'green', 'green'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
  const keep = s.hexes['4,-9'];
  keep.owner = 0;
  delete keep.garrison;
  // (The orcs that roamed beside it were beaten earlier in the game.)
  delete s.hexes['5,-9'].enemy;
  delete s.hexes['5,-9'].rampaging;
  Object.assign(s.players[0], {
    q: 4, r: -9, fame: 13, level: 3, armor: 3, reputation: 1, handLimit: 5, tactic: 2,
    hand: ['wound', 'stamina', 'determination', 'concentration', 'march', 'refreshing-walk'],
    deck: ['swiftness', 'stamina', 'tranquility', 'wound', 'battle-versatility', 'crystallize', 'swiftness', 'wound', 'rage', 'wound', 'promise', 'march'],
    discard: ['threaten', 'improvisation', 'mana-draw'],
    crystals: { red: 1, blue: 0, green: 1, white: 0 },
    units: [{ id: 'peasants', spent: false, wounds: 1, damaged: false }, { id: 'utem-crossbowmen', spent: false, wounds: 0, damaged: false }],
    skills: [{ id: 'arythea-hot-swordsmanship', flipped: false, usedThisTurn: false }],
  });
  Object.assign(s.players[1], { q: 8, r: -9 });
  return new Game(s);
}
function sentSteps(g: Game): void {
  play(g, 'stamina', 'basic');
  g.act({ type: 'explore', i: 3, j: 1 });
  expect(g.state.hexes['5,-10']).toMatchObject({ site: 'ruins', tileId: 'core-4', ruin: { token: 'green-red', revealed: false } });
  play(g, 'refreshing-walk', 'basic');
  make(g, 'healWound');
  play(g, 'march', 'basic');
  make(g, 'move', (a: { q: number; r: number }) => a.q === 5 && a.r === -10);
  make(g, 'enterSite');
}

/** Any turn, set up by hand: the hero among open land, a Wound in hand and a wounded Unit, so that Healing waits to be spent. */
function turn(hand: string[], more: Partial<GameState['players'][number]> = {}, land: Record<string, object> = {}): Game {
  let s = createGame({ seed: 7, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.time = 'day';
  for (const h of Object.values(s.hexes)) if (h.terrain !== 'lake' && h.terrain !== 'mountain') { h.terrain = 'plains'; delete h.site; delete h.garrison; delete h.enemy; delete h.rampaging; }
  for (const [k, h] of Object.entries(land)) Object.assign(s.hexes[k], h);
  const far = Object.values(s.hexes).filter((h) => h.terrain === 'plains').sort((a, b) => Math.abs(b.q) + Math.abs(b.r) - Math.abs(a.q) - Math.abs(a.r))[0];
  Object.assign(s.players[1 - currentPlayerId(s)!], { q: far.q, r: far.r });
  Object.assign(s.players[currentPlayerId(s)!], {
    q: 0, r: 0, hand, deck: ['rage', 'swiftness', 'promise', 'threaten'], discard: [], crystals: { red: 2, blue: 2, green: 2, white: 2 },
    units: [{ id: 'peasants', spent: false, wounds: 1, damaged: false }], skills: [], ...more,
  });
  return new Game(s);
}
const orc = { enemy: 'prowlers', rampaging: 'orc' };
/** Undo until it can go no further. */
function undoAll(g: Game): void { for (let n = 0; g.canUndo() && n < 30; n++) g.undo(); }

describe("the turn in the game Sam was sent", () => {
  it('the Healing of Refreshing Walk stays with its Move once the ruins are entered, and the reason names the card', () => {
    const g = sentTurn();
    sentSteps(g);
    expect(told(g)).toEqual(['stamina', 'explore', 'refreshing-walk', 'healWound', 'march', 'move', 'enterSite']);
    expect(g.state.combat!.enemies).toHaveLength(2);
    expect(me(g).hand).not.toContain('wound');
    // What the save's record says of Undo there still means what it did: the Healing alone.
    const then = sentTurn();
    sentSteps(then);
    then.undo({ type: 'undo' });
    expect(told(then)).toEqual(['stamina', 'explore', 'refreshing-walk', 'march', 'move', 'enterSite']);
    expect(me(then).hand).toContain('wound');
    // Undo now: nothing goes.
    expect(g.canUndo()).toBe(false);
    expect(g.undoEntry()).toBeNull();
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'needs', index: 5, blocker: 6, tied: { index: 3, source: 2 } });
  });

  it('nor in the next phase of the fight: only the end of the phase goes', () => {
    const g = sentTurn();
    sentSteps(g);
    make(g, 'endPhase');
    undoAll(g);
    expect(did(g)).toEqual(['playCard', 'explore', 'playCard', 'healWound', 'playCard', 'move', 'enterSite']);
    expect(me(g).hand).not.toContain('wound');
  });

  it('until the ruins are entered every step still goes back, one by one, to the exploring', () => {
    const g = sentTurn();
    sentSteps(g);
    const h = new Game(g.moves[0].before);
    for (const m of g.moves.slice(0, -1)) h.act(m.action);
    for (const left of [5, 4, 3, 2]) { h.undo(); expect(h.moves).toHaveLength(left); }
    expect(me(h).hand).toContain('refreshing-walk');
    expect(me(h).hand).toContain('wound');
  });
});

describe('what a play gave goes with it or not at all', () => {
  const walk = (g: Game, q: number, r: number) => make(g, 'move', (a: { q: number; r: number }) => a.q === q && a.r === r);

  it('the card and its Healing go in one press where the Move is not needed', () => {
    // March pays for the step into the dungeon; Refreshing Walk was only played for its Healing.
    const g = turn(['march', 'refreshing-walk', 'wound'], {}, { '1,0': { site: 'dungeon' } });
    play(g, 'march', 'basic');
    play(g, 'refreshing-walk', 'basic');
    make(g, 'healWound');
    walk(g, 1, 0);
    make(g, 'enterSite');
    const plan = g.undoPlan();
    expect(plan).toMatchObject({ ok: true, index: 1, taken: [1, 2] });
    const entry = g.undoEntry()!;
    expect(entry).toEqual({ type: 'undo', end: 'whole' });
    g.undo();
    expect(told(g)).toEqual(['march', 'move', 'enterSite']);
    expect(me(g).hand.sort()).toEqual(['refreshing-walk', 'wound']);
    expect(g.canUndo()).toBe(false);
  });

  it('with two plays of Healing, the one that can go takes just what it paid for', () => {
    const g = turn(['refreshing-walk', 'wound', 'wound'], { skills: [{ id: 'goldyx-potion-making', flipped: false, usedThisTurn: false }] as never }, { '1,0': { site: 'dungeon' } });
    play(g, 'refreshing-walk', 'basic');
    make(g, 'useSkill');
    make(g, 'healWound');
    make(g, 'healUnit');
    make(g, 'healWound');
    walk(g, 1, 0);
    make(g, 'enterSite');
    g.undo();
    // Refreshing Walk took the hero to the dungeon and healed one Wound; Potion Making and its two points are gone.
    expect(told(g)).toEqual(['refreshing-walk', 'healWound', 'move', 'enterSite']);
    expect(me(g).units[0].wounds).toBe(1);
    expect(me(g).hand).toEqual(['wound']);
    expect(g.canUndo()).toBe(false);
  });

  it('a play that itself drew a card keeps its Healing spent', () => {
    // Regenerate gives Healing and draws a card at once.
    const g = turn(['wound', 'tranquility'], { skills: [{ id: 'krang-regenerate', flipped: false, usedThisTurn: false }] as never });
    make(g, 'useSkill', (a: { ops: Op[] }) => draws(a.ops));
    make(g, 'healUnit');
    // The latest move goes back as ever: nothing came after it.
    expect(g.undoPlan()).toMatchObject({ ok: true, index: 1 });
    play(g, 'tranquility', 'basic', draws);
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'tied', index: 1, source: 0, blocker: 0 });
  });

  it('the colour chosen for a crystal stays with the card that rolled it', () => {
    let g: Game | null = null;
    for (let seed = 1; seed < 200 && !g; seed++) {
      const t = turn(['endless-gem-pouch', 'tranquility'], {}, { '1,0': orc });
      t.state.rngState = seed;
      // (Only in a fight can anything else be done before the colour is chosen.)
      t.act({ type: 'challenge', targets: ['1,0'] });
      play(t, 'endless-gem-pouch', 'basic');
      if (me(t).pendingCrystals === 1) g = t;
    }
    make(g!, 'chooseCrystal');
    expect(g!.undoPlan()).toMatchObject({ ok: true, index: 2 });
    play(g!, 'tranquility', 'basic', draws);
    // The colour stays, and Undo goes on to the challenge before the card.
    expect(g!.undoPlan()).not.toMatchObject({ taken: [2] });
  });

  it('an attack goes with every card behind it, a block with the card that made it', () => {
    const g = turn(['rage', 'swift-bolt', 'determination', 'tranquility'], {}, { '1,0': orc });
    g.act({ type: 'challenge', targets: ['1,0'] });
    make(g, 'endPhase');
    play(g, 'determination', 'strong');
    make(g, 'block');
    while (g.state.combat!.phase !== 'attack') make(g, 'endPhase');
    play(g, 'rage', 'basic', (ops) => ops.some((o) => o.op === 'attack'));
    play(g, 'swift-bolt', 'sidewaysAttack');
    make(g, 'attack');
    play(g, 'tranquility', 'basic', draws);
    g.undo();
    expect(told(g)).not.toContain('attack');
    expect(told(g)).not.toContain('rage');
    expect(told(g)).not.toContain('swift-bolt');
    expect(me(g).hand).toEqual(expect.arrayContaining(['rage', 'swift-bolt']));
    undoAll(g);
    expect(told(g)).toEqual(['tranquility']);
  });

  it('Healing that a later play had put to use is not lost to a fight begun since', () => {
    // Potion Making heals the Unit and a Wound; with no Unit wounded, Refreshing Walk then heals the other Wound by itself.
    const g = turn(['march', 'refreshing-walk', 'wound', 'wound'], { skills: [{ id: 'goldyx-potion-making', flipped: false, usedThisTurn: false }] as never }, { '1,0': { site: 'dungeon', terrain: 'hills' } });
    play(g, 'march', 'basic');
    make(g, 'useSkill');
    make(g, 'healUnit');
    make(g, 'healWound');
    play(g, 'refreshing-walk', 'basic');
    expect(me(g).hand).toEqual([]);
    walk(g, 1, 0);
    make(g, 'enterSite');
    // Without Potion Making its Healing would have waited, with the Unit wounded again, and ended as the fight began.
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'needs', index: 5, blocker: 6 });
    expect(told(g)).toEqual(['march', 'goldyx-potion-making', 'healUnit', 'healWound', 'refreshing-walk', 'move', 'enterSite']);
  });

  it('Move that Agility turned into Attack as the damage was dealt counts as well', () => {
    const g = turn(['agility', 'promise', 'tranquility'], {}, { '1,0': orc });
    play(g, 'agility', 'basic');
    g.act({ type: 'challenge', targets: ['1,0'] });
    for (let n = 0; n < 9 && g.state.combat!.phase !== 'attack'; n++) g.act(g.legal().find((a) => a.type === 'assignDamage') ?? { type: 'endPhase' });
    play(g, 'promise', 'sidewaysAttack');
    make(g, 'attack');
    play(g, 'tranquility', 'basic', draws);
    g.undo();
    expect(told(g)).not.toContain('attack');
    expect(told(g)).not.toContain('agility');
  });

  it('a step still goes back alone while its Move can be walked again', () => {
    const g = turn(['march', 'tranquility']);
    play(g, 'march', 'basic');
    walk(g, 1, 0);
    play(g, 'tranquility', 'basic', draws);
    expect(g.undoEntry()).toEqual({ type: 'undo' });
    g.undo();
    expect(told(g)).toEqual(['march', 'tranquility']);
    expect(me(g).movePoints).toBe(2);
    g.undo();
    expect(told(g)).toEqual(['tranquility']);
  });
});

describe('every kind of play', () => {
  const PARTS = new Set(['healWound', 'healUnit', 'chooseCrystal', 'again', 'harvest', 'agility', 'parley', 'wings', 'cumber', 'attack', 'block', 'shortBlock']);
  /** Without the turn's move `g`, could its move `i` still be made? */
  const needs = (t: readonly TurnEntry[], i: number, g: number): boolean => {
    let s = t[g].before;
    for (let k = g + 1; ; k++) {
      const a = legalActions(s).find((x) => x.type === t[k].action.type && actionKey(s, x) === t[k].key);
      if (k === i) return !a;
      if (a) s = applyAction(s, a, true).state;
      if (currentPlayerId(s) !== t[k].actor) return true;
    }
  };
  /** Healing that came to nothing: lost on the way, or left with no way to spend it. */
  const healing = (t: readonly TurnEntry[], s: GameState): number => t.reduce((n, e) => n + (e.action.type === 'healWound' || e.action.type === 'healUnit' ? 0 : Math.max(0, e.before.players[e.actor!].healPoints - e.after.players[e.actor!].healPoints)), t.length && !legalActions(s).some((a) => a.type === 'healWound' || a.type === 'healUnit') ? s.players[t[0].actor!].healPoints : 0);
  const gave = (e: TurnEntry, op: string) => 'ops' in e.action && (e.action as Play).ops.some((o) => o.op === op);

  it('at random: Undo never leaves a play behind with what it gave taken back (UNDO_SEEDS for more)', () => {
    const cards = ['refreshing-walk', 'regeneration', 'restoration', 'tranquility', 'golden-grail', 'march', 'stamina', 'rage', 'swift-bolt', 'agility', 'ice-shield', 'savage-harvesting', 'concentration', 'improvisation', 'determination', 'in-need'];
    let reached = 0;
    for (let seed = 1; seed <= Number(process.env.UNDO_SEEDS ?? 60); seed++) {
      const r = new Rng({ rngState: seed * 7919 } as never);
      const one = <T,>(l: readonly T[]): T => l[Math.floor(r.next() * l.length)];
      const g = turn(['tranquility', one(cards), one(cards), one(cards), 'wound', 'wound'], { skills: [{ id: one(['goldyx-potion-making', 'wolfhawk-refreshing-bath', 'krang-regenerate']), flipped: false, usedThisTurn: false }] as never }, { '1,0': one([{ site: 'dungeon' }, orc, { site: 'dungeon' }]), '0,-1': one([{ site: 'dungeon' }, {}, orc]) });
      const id = currentPlayerId(g.state);
      for (let n = 0; n < 12; n++) {
        const legal = g.legal().filter((a) => !['endTurn', 'rest', 'announceEndOfRound', 'forfeit'].includes(a.type));
        if (!legal.length) break;
        const type = one([...new Set(legal.map((a) => a.type))].flatMap((x) => (PARTS.has(x) ? [x, x, x] : [x])));
        g.act(one(legal.filter((a) => a.type === type)));
        if (currentPlayerId(g.state) !== id) break;
        if (!g.moves[g.moves.length - 1]?.fixed) continue;
        // Undo to the end on a game of its own.
        const t = [...g.moves];
        const h = new Game(t[0].before);
        for (const m of t) h.act(m.action, true);
        let left = t.map((_, i) => i);
        for (let plan = h.undoPlan(); plan.ok; plan = h.undoPlan()) {
          const { taken } = plan;
          h.undo();
          left = left.filter((_, i) => !taken.includes(i));
          reached++;
        }
        expect(healing(h.moves, h.state), `seed ${seed}: ${told(g).join(', ')}`).toBeLessThanOrEqual(healing(t, g.state));
        t.forEach((e, i) => {
          if (left.includes(i) || !PARTS.has(e.action.type)) return;
          const words = `seed ${seed}: ${told(g).join(', ')}, without ${e.action.type}`;
          if (e.action.type.startsWith('heal')) expect(t.some((m, k) => k < i && !left.includes(k) && gave(m, 'heal')), words).toBe(true);
          else expect(left.filter((k) => k < i && ['playCard', 'useUnit', 'useSkill'].includes(t[k].action.type) && 'ops' in t[k].action && (t[k].action as Play).ops.some((o) => o.op === e.action.type || (e.action.type === 'chooseCrystal' && /rollCrystals|dieCrystal/.test(o.op))) && needs(t, i, k)), words).toEqual([]);
        });
      }
    }
    expect(reached).toBeGreaterThan(50);
  }, 120000);
});
