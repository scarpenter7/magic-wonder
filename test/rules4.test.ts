import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CARDS, NEW_IN_RULES_4, RULES, SPELLS,
  applyAction, createGame, currentPlayerId, legalActions, upgrade,
  type Action, type GameState, type Op, type Player,
} from '../src/engine';
import { AiHero } from '../src/ai/ai';

// Rules 4: the four Spells that reach the other heroes, and the Spells already in the game brought in line with their cards.

const game = (heroes = ['Tovak', 'Arythea'], seed = 7, rules?: number): GameState =>
  createGame({ seed, rules, players: heroes.map((hero, i) => ({ name: hero, hero, controller: i ? 'ai' as const : 'human' as const })) });

/** Past the tactics, at the first player's turn, with this hand; at night, with the black mana a Spell's strong effect needs. */
function turn(hand: string[], opts: { heroes?: string[]; night?: boolean; rules?: number } = {}): { s: GameState; id: number } {
  let s = game(opts.heroes, 7, opts.rules);
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  const p = s.players[id];
  p.hand = hand;
  p.crystals = { red: 1, blue: 1, green: 1, white: 1 };
  // (Mana comes from crystals here, so that the Source is left as it lies.)
  p.diceLocked = true;
  if (opts.night) {
    s.time = 'night';
    p.blackTokens = 1;
  }
  return { s, id };
}

const find = (s: GameState, pred: (a: Action) => boolean): Action => {
  const a = legalActions(s).find(pred);
  if (!a) throw new Error('expected action not legal');
  return a;
};
const has = (s: GameState, pred: (a: Action) => boolean): boolean => legalActions(s).some(pred);
const act = (s: GameState, pred: (a: Action) => boolean): GameState => applyAction(s, find(s, pred)).state;
const card = (s: GameState, cardId: string, mode: string, ops?: (ops: Op[]) => boolean) => (a: Action) =>
  a.type === 'playCard' && a.mode === mode && s.players[currentPlayerId(s)!].hand[a.handIndex] === cardId && (!ops || ops(a.ops));
const opOf = <K extends Op['op']>(ops: Op[], name: K) => ops.find((o) => o.op === name) as Extract<Op, { op: K }> | undefined;
const endPhase = (s: GameState): GameState => applyAction(s, { type: 'endPhase' }).state;
const skipTo = (s: GameState, phase: string): GameState => {
  while (s.combat && s.combat.phase !== phase) s = s.combat.phase === 'damage' ? applyAction(s, { type: 'assignDamage', to: -1 }).state : endPhase(s);
  return s;
};
const unit = (id: string, more: object = {}) => ({ id, spent: false, wounds: 0, damaged: false, ...more });
const wounds = (p: Player): number => p.hand.filter((id) => id === 'wound').length;
const noCrystals = (p: Player): void => { p.crystals = { red: 0, blue: 0, green: 0, white: 0 }; };

function fight(s: GameState, ...enemies: string[]): GameState {
  s.hexes['1,0'].enemy = enemies[0];
  s.hexes['1,0'].rampaging = 'orc';
  s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
  for (const enemyId of enemies.slice(1)) s.combat!.enemies.push({ ...s.combat!.enemies[0], enemyId, hexKey: null });
  return s;
}

/** End the turn of whoever is playing, taking the first choice wherever one is owed. */
function pass(s: GameState): GameState {
  const pid = currentPlayerId(s)!;
  s = structuredClone(s);
  s.players[pid].cardsUsed = 1;
  while (s.combat) s = s.combat.phase === 'damage' ? applyAction(s, { type: 'assignDamage', to: -1 }).state : endPhase(s);
  while (s.players[pid].pendingCrystals) s = applyAction(s, legalActions(s)[0]).state;
  s = applyAction(s, { type: 'endTurn' }).state;
  while (s.endOfTurn) s = applyAction(s, legalActions(s)[0]).state;
  return s;
}

describe('rules 4: the set', () => {
  it('has all twenty Spells of the board game, the four that reach other heroes only when there are others', () => {
    expect(RULES).toBeGreaterThanOrEqual(4);
    expect(SPELLS.length).toBe(20);
    for (const sp of SPELLS) expect(CARDS[sp.id]?.type, sp.id).toBe('spell');
    expect(SPELLS.filter((sp) => NEW_IN_RULES_4.has(sp.id)).map((sp) => [sp.id, sp.color, sp.nightName])).toEqual([
      ['mana-meltdown', 'red', 'Mana Radiance'], ['mana-claim', 'blue', 'Mana Curse'], ['mind-read', 'white', 'Mind Steal'], ['energy-flow', 'green', 'Energy Steal'],
    ]);
    const spells = (s: GameState) => [...s.decks.spells, ...s.offers.spells].filter((id) => NEW_IN_RULES_4.has(id)).length;
    expect(spells(game())).toBe(4);
    expect(spells(game(['Tovak', 'Arythea', 'Goldyx']))).toBe(4);
    // Alone there is nobody to reach: the board game leaves these four in the box.
    expect(spells(game(['Tovak']))).toBe(0);
    // A game begun before them goes on without them.
    expect(spells(game(['Tovak', 'Arythea'], 7, 3))).toBe(0);
  });

  it('games begun under rules 3 are replayed move for move', () => {
    const games = JSON.parse(readFileSync(new URL('./fixtures/rules3-games.json', import.meta.url), 'utf8')) as { seed: number; heroes: string[]; actions: Action[]; end: any }[];
    const within = (old: any, now: any, path: string): string | null => {
      if (old === null || typeof old !== 'object') return old === now ? null : `${path}: ${JSON.stringify(old)} != ${JSON.stringify(now)}`;
      if (Array.isArray(old)) {
        if (!Array.isArray(now) || now.length !== old.length) return `${path}: length`;
        for (let i = 0; i < old.length; i++) { const d = within(old[i], now[i], `${path}[${i}]`); if (d) return d; }
        return null;
      }
      for (const k of Object.keys(old)) { const d = within(old[k], now?.[k], `${path}.${k}`); if (d) return d; }
      return null;
    };
    expect(games.length).toBe(3);
    for (const g of games) {
      let s = createGame({ rules: 3, seed: g.seed, players: g.heroes.map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 6 });
      g.actions.forEach((a, i) => {
        try { s = applyAction(s, a).state; } catch (e) { throw new Error(`seed ${g.seed}, action ${i}: ${(e as Error).message}`); }
      });
      expect(within(g.end, s, 'state')).toBeNull();
    }
  }, 120000);

  it('a rules 3 game kept in the browser is filled in and plays on', () => {
    const kept = structuredClone(game(['Krang', 'Wolfhawk'], 5, 3)) as any;
    delete kept.curses;
    delete kept.mindRead;
    for (const p of kept.players) for (const k of ['claims', 'curseHits']) delete p[k];
    let back = upgrade(kept);
    expect([back.rules, back.curses, back.mindRead, back.players[0].claims, back.players[1].curseHits]).toEqual([3, [], null, [], []]);
    for (let k = 0; k < 80 && back.phase !== 'gameOver'; k++) back = applyAction(back, legalActions(back)[k % 2 ? 0 : legalActions(back).length - 1]).state;
  });

  it('whole games with the new Spells in every hand play through to the end', () => {
    for (const [seed, heroes] of [[3, ['Goldyx', 'Norowas']], [8, ['Krang', 'Arythea', 'Tovak']]] as [number, string[]][]) {
      let s = createGame({ seed, players: heroes.map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 4 });
      // Everyone starts with the four Spells in their deck, and some Units and crystals to use them on.
      for (const p of s.players) {
        p.deck.push(...NEW_IN_RULES_4);
        p.units.push(unit('peasants'), unit('foresters'));
        p.crystals = { red: 2, blue: 2, green: 2, white: 2 };
      }
      const ais = heroes.map((_, i) => new AiHero({ playouts: 8, seed: seed * 17 + i }));
      const seen = new Set<string>();
      let steps = 0;
      while (s.phase !== 'gameOver' && steps++ < 5000) {
        const pid = currentPlayerId(s)!;
        const a = ais[pid].choose(s);
        if (a.type === 'yield' || a.type === 'mindSteal' || a.type === 'wings') seen.add(a.type);
        if (a.type === 'playCard') for (const o of a.ops) if (['meltdown', 'radiance', 'manaClaim', 'mindRead', 'spendUnit'].includes(o.op)) seen.add(o.op);
        const done = applyAction(s, a);
        ais.forEach((h) => h.observe(done.irreversible));
        s = done.state;
      }
      expect(s.phase).toBe('gameOver');
      expect(s.mindRead).toBeNull();
      expect([...seen].length).toBeGreaterThan(1);
    }
  }, 240000);
});

describe('rules 4: Mana Meltdown and Mana Radiance', () => {
  it('Mana Meltdown takes a crystal at random from each other hero, Wounds one with none, and gives one crystal lost to its caster', () => {
    const { s, id } = turn(['mana-meltdown'], { heroes: ['Tovak', 'Arythea', 'Goldyx'] });
    const [a, b] = s.players.filter((x) => x.id !== id);
    noCrystals(s.players[id]);
    s.players[id].crystals.red = 1;
    a.crystals = { red: 0, blue: 2, green: 0, white: 0 };
    noCrystals(b);
    const play = find(s, card(s, 'mana-meltdown', 'basic'));
    const done = applyAction(s, play);
    // What was lost is the luck of the draw: it cannot be taken back.
    expect(done.irreversible).toBe(true);
    const t = done.state;
    expect(t.players[a.id].crystals.blue).toBe(1);
    expect(wounds(t.players[b.id])).toBe(wounds(b) + 1);
    // The red crystal paid for the Spell; the blue one lost by the rival is kept.
    expect(t.players[id].crystals).toEqual({ red: 0, blue: 1, green: 0, white: 0 });
  });

  it('with crystals of several colours lost, the caster picks which to keep', () => {
    const { s, id } = turn(['mana-meltdown'], { heroes: ['Tovak', 'Arythea', 'Goldyx'] });
    const [a, b] = s.players.filter((x) => x.id !== id);
    noCrystals(s.players[id]);
    s.players[id].crystals.red = 1;
    a.crystals = { red: 0, blue: 0, green: 3, white: 0 };
    b.crystals = { red: 0, blue: 0, green: 0, white: 1 };
    let t = act(s, card(s, 'mana-meltdown', 'basic'));
    expect(legalActions(t)).toEqual([{ type: 'chooseCrystal', color: 'green' }, { type: 'chooseCrystal', color: 'white' }]);
    t = applyAction(t, { type: 'chooseCrystal', color: 'white' }).state;
    expect(t.players[id].crystals.white).toBe(1);
    expect([t.players[a.id].crystals.green, t.players[b.id].crystals.white]).toEqual([2, 0]);
    expect(legalActions(t).some((x) => x.type === 'chooseCrystal')).toBe(false);
  });

  it('Mana Radiance Wounds every hero, its caster too, for each crystal of the colour named, then gives two of them', () => {
    const { s, id } = turn(['mana-meltdown'], { night: true });
    const me = s.players[id];
    const other = s.players[1 - id];
    me.crystals = { red: 1, blue: 2, green: 0, white: 0 };
    other.crystals = { red: 0, blue: 3, green: 1, white: 0 };
    const plays = legalActions(s).filter(card(s, 'mana-meltdown', 'strong'));
    expect(plays.map((a: any) => opOf(a.ops, 'radiance')!.color).sort()).toEqual(['blue', 'green', 'red', 'white']);
    const t = act(s, card(s, 'mana-meltdown', 'strong', (ops) => opOf(ops, 'radiance')?.color === 'blue'));
    expect(wounds(t.players[id])).toBe(wounds(me) + 2);
    expect(wounds(t.players[other.id])).toBe(wounds(other) + 3);
    // Two crystals more: the third fills the row and the next would be a token.
    expect(t.players[id].crystals.blue).toBe(3);
    expect(t.players[id].tokens.blue).toBe(1);
    expect(t.players[other.id].crystals.blue).toBe(3);
  });
});

describe('rules 4: Mana Claim and Mana Curse', () => {
  const claim = (burst: boolean, color = 'green') => (s: GameState) => (ops: Op[]) => {
    const o = opOf(ops, 'manaClaim');
    return !!o && o.burst === burst && s.source[o.index].color === color;
  };

  it('holds a die of a basic colour until the Round ends, for three mana at once', () => {
    const { s, id } = turn(['mana-claim', 'march']);
    s.source.forEach((d, i) => { d.color = (['green', 'gold', 'black', 'green'] as const)[i % 4]; });
    // Only basic colours can be claimed, each once, either way.
    expect(legalActions(s).filter(card(s, 'mana-claim', 'basic')).length).toBe(2);
    let t = act(s, card(s, 'mana-claim', 'basic', claim(true)(s)));
    const held = t.players[id].claims[0].die;
    expect(t.players[id].tokens.green).toBe(3);
    expect(t.source[held]).toMatchObject({ color: 'green', takenBy: id });
    // The die stays out when the turn ends, and for every turn after it, until the Round is over.
    t = pass(t);
    expect(t.source[held]).toMatchObject({ color: 'green', takenBy: id });
    t = pass(t);
    expect(currentPlayerId(t)).toBe(id);
    expect(t.players[id].tokens.green).toBe(0);
    expect(t.source[held].takenBy).toBe(id);
  });

  it('or for one mana at the start of each later turn', () => {
    const { s, id } = turn(['mana-claim', 'march']);
    s.source[0].color = 'green';
    let t = act(s, card(s, 'mana-claim', 'basic', claim(false)(s)));
    expect(t.players[id].tokens.green).toBe(0);
    t = pass(pass(t));
    expect(currentPlayerId(t)).toBe(id);
    expect(t.players[id].tokens.green).toBe(1);
    t = pass(pass(t));
    expect(t.players[id].tokens.green).toBe(1);
    // A new Round: the die is back in the Source with the rest.
    t.players[id].claims.length && (t = structuredClone(t));
    while (t.phase === 'turns') {
      const a = legalActions(t);
      t = applyAction(t, a.find((x) => x.type === 'announceEndOfRound') ?? a.find((x) => x.type === 'endTurn') ?? a[0]).state;
      if (t.round > s.round) break;
    }
    expect(t.round).toBe(s.round + 1);
    expect(t.players[id].claims).toEqual([]);
    expect(t.source.every((d) => d.takenBy === null)).toBe(true);
  });

  it('Mana Curse also Wounds each rival, once a turn, for using mana of that colour', () => {
    const { s, id } = turn(['mana-claim', 'march'], { night: true });
    s.source[0].color = 'green';
    let t = act(s, card(s, 'mana-claim', 'strong', claim(true)(s)));
    expect(t.curses).toEqual([{ owner: id, color: 'green' }]);
    // Its caster uses green mana freely.
    t.players[id].hand.push('march');
    const before = wounds(t.players[id]);
    t = act(t, card(t, 'march', 'strong'));
    expect(wounds(t.players[id])).toBe(before);
    // (By day again, so that no night tactic stands between the rival and their cards.)
    t.time = 'day';
    t = pass(t);
    const rival = currentPlayerId(t)!;
    expect(rival).not.toBe(id);
    const r = t.players[rival];
    r.hand = ['march', 'march', 'promise'];
    r.tokens = { red: 0, blue: 0, green: 2, white: 1 };
    const had = wounds(r);
    t = act(t, card(t, 'march', 'strong'));
    expect(wounds(t.players[rival])).toBe(had + 1);
    // Only one Wound a turn, and none for other colours.
    t = act(t, card(t, 'march', 'strong'));
    t = act(t, card(t, 'promise', 'strong'));
    expect(wounds(t.players[rival])).toBe(had + 1);
    // Next turn it bites again; the Round's end lifts it.
    t = pass(pass(t));
    expect(currentPlayerId(t)).toBe(rival);
    expect(t.players[rival].curseHits).toEqual([]);
  });
});

describe('rules 4: Mind Read and Mind Steal', () => {
  it('gives a crystal of the colour named; a rival with one such card loses it, one with none loses nothing', () => {
    const { s, id } = turn(['mind-read'], { heroes: ['Tovak', 'Arythea', 'Goldyx'] });
    const [a, b] = s.players.filter((x) => x.id !== id);
    noCrystals(s.players[id]);
    s.players[id].crystals.white = 1;
    a.hand = ['march', 'rage', 'wound'];
    b.hand = ['march', 'promise'];
    const done = applyAction(s, find(s, card(s, 'mind-read', 'basic', (ops) => opOf(ops, 'mindRead')?.color === 'red')));
    const t = done.state;
    expect(done.irreversible).toBe(true);
    expect(t.players[id].crystals.red).toBe(1);
    expect(t.players[a.id].hand).toEqual(['march', 'wound']);
    expect(t.players[a.id].discard).toContain('rage');
    expect(t.players[b.id].hand).toEqual(['march', 'promise']);
    // Nobody had a choice to make: the turn goes on.
    expect(t.mindRead).toBeNull();
    expect(currentPlayerId(t)).toBe(id);
  });

  it('a rival with several cards of the colour picks which to give up, before the turn goes on', () => {
    const { s, id } = turn(['mind-read', 'march'], { heroes: ['Tovak', 'Arythea', 'Goldyx'] });
    const order = s.turnOrder;
    const next = s.players[order[(order.indexOf(id) + 1) % 3]];
    const last = s.players[order[(order.indexOf(id) + 2) % 3]];
    next.hand = ['march', 'stamina', 'march', 'tranquility', 'rage'];
    last.hand = ['march', 'tranquility'];
    let t = act(s, card(s, 'mind-read', 'basic', (ops) => opOf(ops, 'mindRead')?.color === 'green'));
    // The others answer in turn order; one copy of each card is offered.
    expect(currentPlayerId(t)).toBe(next.id);
    expect(legalActions(t)).toEqual([{ type: 'yield', handIndex: 0 }, { type: 'yield', handIndex: 3 }]);
    t = applyAction(t, { type: 'yield', handIndex: 3 }).state;
    expect(t.players[next.id].hand).toEqual(['march', 'stamina', 'march', 'rage']);
    expect(currentPlayerId(t)).toBe(last.id);
    t = applyAction(t, legalActions(t).find((a) => a.type === 'yield' && t.players[last.id].hand[a.handIndex] === 'march')!).state;
    expect(t.players[last.id].hand).toEqual(['tranquility']);
    // Then the caster's turn goes on where it stopped.
    expect(t.mindRead).toBeNull();
    expect(currentPlayerId(t)).toBe(id);
    expect(has(t, card(t, 'march', 'basic'))).toBe(true);
  });

  it('Mind Steal lets its caster keep one Action card given up, but never a Spell', () => {
    const { s, id } = turn(['mind-read'], { heroes: ['Tovak', 'Arythea', 'Goldyx'], night: true });
    const [a, b] = s.players.filter((x) => x.id !== id);
    a.hand = ['fireball', 'march'];
    b.hand = ['rage', 'march'];
    let t = act(s, card(s, 'mind-read', 'strong', (ops) => opOf(ops, 'mindRead')?.color === 'red'));
    expect(currentPlayerId(t)).toBe(id);
    expect(t.mindRead!.discarded.map((d) => d.card).sort()).toEqual(['fireball', 'rage']);
    const picks = legalActions(t);
    expect(picks.length).toBe(2);
    expect(picks.at(-1)).toEqual({ type: 'mindSteal', index: -1 });
    t = applyAction(t, picks[0]).state;
    expect(t.players[id].hand).toContain('rage');
    expect(t.players[b.id].discard).not.toContain('rage');
    expect(t.players[a.id].discard).toContain('fireball');
    expect(t.mindRead).toBeNull();
    // It is the caster's card from now on: it is shuffled into their deck with the rest.
    expect([...t.players[id].hand, ...t.players[id].deck, ...t.players[id].discard, ...t.players[id].playArea].filter((c) => c === 'rage').length).toBeGreaterThan(1);

    // With only a Spell given up there is nothing to keep, and nothing to ask.
    const again = turn(['mind-read'], { heroes: ['Tovak', 'Arythea', 'Goldyx'], night: true });
    for (const x of again.s.players) if (x.id !== again.id) x.hand = ['fireball', 'march'];
    const u = act(again.s, card(again.s, 'mind-read', 'strong', (ops) => opOf(ops, 'mindRead')?.color === 'red'));
    expect(u.mindRead).toBeNull();
  });
});

describe('rules 4: Energy Flow and Energy Steal', () => {
  it('readies a Unit, and may spend one low-level Unit of each other hero', () => {
    const { s, id } = turn(['energy-flow']);
    const other = s.players[1 - id];
    // With no spent Unit of one's own there is nothing to ready, so nothing to cast.
    s.players[id].units = [unit('peasants')];
    expect(has(s, card(s, 'energy-flow', 'basic'))).toBe(false);
    s.players[id].units = [unit('peasants', { spent: true, wounds: 1 })];
    other.units = [unit('peasants'), unit('utem-guardsmen'), unit('fire-mages'), unit('foresters', { spent: true })];
    const plays = legalActions(s).filter(card(s, 'energy-flow', 'basic')) as Extract<Action, { type: 'playCard' }>[];
    // Nothing, or one of the two ready Units of level I or II: the level III Fire Mages and the spent Foresters are out of reach.
    expect(plays.map((a) => opOf(a.ops, 'spendUnit')?.unit ?? -1).sort()).toEqual([-1, 0, 1]);
    const t = act(s, card(s, 'energy-flow', 'basic', (ops) => opOf(ops, 'spendUnit')?.unit === 1));
    expect(t.players[id].units[0]).toMatchObject({ spent: false, wounds: 1 });
    expect(t.players[other.id].units.map((u) => u.spent)).toEqual([false, true, false, true]);
  });

  it('Energy Steal heals the Unit it readies and reaches level III', () => {
    const { s, id } = turn(['energy-flow'], { night: true });
    const other = s.players[1 - id];
    s.players[id].units = [unit('peasants', { spent: true, wounds: 1 })];
    other.units = [unit('fire-mages'), unit('altem-mages')];
    const plays = legalActions(s).filter(card(s, 'energy-flow', 'strong')) as Extract<Action, { type: 'playCard' }>[];
    expect(plays.map((a) => opOf(a.ops, 'spendUnit')?.unit ?? -1).sort()).toEqual([-1, 0]);
    const t = act(s, card(s, 'energy-flow', 'strong', (ops) => opOf(ops, 'spendUnit')?.unit === 0));
    expect(t.players[id].units[0]).toMatchObject({ spent: false, wounds: 0 });
    expect(t.players[other.id].units.map((u) => u.spent)).toEqual([true, false]);
  });
});

describe('rules 4: the Spells already in the game', () => {
  it('Trance may put Wounds back on the deck too', () => {
    const { s, id } = turn(['meditation'], { night: true });
    s.players[id].discard = ['rage', 'promise', 'wound'];
    const picks = (legalActions(s).filter(card(s, 'meditation', 'strong')) as any[]).map((a) => a.ops.filter((o: Op) => o.op === 'undiscard').map((o: any) => o.card).sort().join('+'));
    expect([...new Set(picks)].sort()).toEqual(['promise+rage', 'promise+wound', 'rage+wound']);
  });

  it('Wings of Night stops one enemy as it is cast, and more for Move played during the fight: 1, then 2', () => {
    const { s, id } = turn(['wings-of-wind', 'march', 'stamina', 'swiftness'], { night: true });
    let t = fight(s, 'prowlers', 'prowlers', 'prowlers', 'prowlers');
    expect(has(t, card(t, 'march', 'basic'))).toBe(false);
    t = act(t, card(t, 'wings-of-wind', 'strong', (ops) => opOf(ops, 'enemy')?.target === 0));
    expect(t.combat!.enemies.map((e) => e.noAttack)).toEqual([true, false, false, false]);
    // No Move yet: nobody else can be stopped. Move cards can now be played in the fight.
    expect(has(t, (a) => a.type === 'wings')).toBe(false);
    t = act(t, card(t, 'march', 'basic'));
    expect(t.combat!.moveLeft).toBe(2);
    t = act(t, (a) => a.type === 'wings' && a.target === 1);
    expect([t.combat!.moveLeft, t.combat!.wings]).toEqual([1, 2]);
    // The third enemy costs 2: one Move is not enough, three are.
    expect(has(t, (a) => a.type === 'wings')).toBe(false);
    t = act(t, card(t, 'stamina', 'basic'));
    t = act(t, (a) => a.type === 'wings' && a.target === 3);
    expect(t.combat!.enemies.map((e) => e.noAttack)).toEqual([true, true, false, true]);
    expect(t.combat!.moveLeft).toBe(1);
    // It works in the Block phase as well, and is over once blows have fallen.
    t = skipTo(t, 'block');
    t = act(t, card(t, 'swiftness', 'basic'));
    expect(t.combat!.moveLeft).toBe(3);
    t = act(t, (a) => a.type === 'wings' && a.target === 2);
    t = skipTo(t, 'attack');
    expect(t.players[id].hand.filter((c) => c === 'wound').length).toBe(0);
    expect(has(t, (a) => a.type === 'wings')).toBe(false);
  });

  it('what a red Spell does besides attacking is lost on Fire Resistance, and a blue one on Ice Resistance', () => {
    // Demolish: fire-resistant enemies keep their Armor; the walls are ignored all the same.
    const d = turn(['demolish']);
    let t = fight(d.s, 'prowlers', 'fire-golems');
    const armor = t.combat!.enemies.map((e) => e.armorMod);
    t = act(t, card(t, 'demolish', 'basic'));
    expect(t.combat!.enemies.map((e) => e.armorMod)).toEqual([armor[0] - 1, armor[1]]);
    expect(t.combat!.ignoreSiteFort).toBe(true);

    // Disintegrate cannot destroy an enemy that resists fire.
    const n = turn(['demolish'], { night: true });
    t = fight(n.s, 'prowlers', 'fire-golems');
    for (const e of t.combat!.enemies) e.noAttack = true;
    t = skipTo(t, 'attack');
    const targets = (legalActions(t).filter(card(t, 'demolish', 'strong')) as any[]).map((a) => opOf(a.ops, 'enemy')!.target);
    expect(targets).toEqual([0]);

    // Chill does nothing to an enemy that resists ice; Whirlwind, a white Spell, stops anyone.
    const c = turn(['chill', 'whirlwind']);
    t = fight(c.s, 'prowlers', 'ice-golems');
    expect((legalActions(t).filter(card(t, 'chill', 'basic')) as any[]).map((a) => opOf(a.ops, 'enemy')!.target)).toEqual([0]);
    expect((legalActions(t).filter(card(t, 'whirlwind', 'basic')) as any[]).map((a) => opOf(a.ops, 'enemy')!.target)).toEqual([0, 1]);

    // Exploding Shield blocks a fire-resistant enemy but does not destroy it.
    const b = turn(['burning-shield', 'determination', 'determination'], { night: true });
    t = skipTo(fight(b.s, 'fire-golems'), 'block');
    t = act(t, card(t, 'burning-shield', 'strong'));
    while (!has(t, (a) => a.type === 'block')) t = act(t, card(t, 'determination', 'basic'));
    t = act(t, (a) => a.type === 'block');
    expect(t.combat!.enemies[0]).toMatchObject({ blocked: true, defeated: false });
    const p = turn(['burning-shield'], { night: true });
    t = skipTo(fight(p.s, 'prowlers'), 'block');
    t = act(t, card(t, 'burning-shield', 'strong'));
    t = act(t, (a) => a.type === 'block');
    expect(t.combat?.enemies[0].defeated ?? true).toBe(true);

    // A game begun under rules 3 keeps these as they were.
    const old = turn(['chill'], { rules: 3 });
    t = fight(old.s, 'prowlers', 'ice-golems');
    expect(legalActions(t).filter(card(t, 'chill', 'basic')).length).toBe(2);
  });
});
