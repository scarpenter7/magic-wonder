import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  ADVANCED_ACTIONS, ARTIFACTS, CARDS, HEROES, NEW_IN_RULES_2, RULES, SKILLS, SKILL_EFFECTS, SPELLS, Rng,
  applyAction, commandTokens, createGame, currentPlayerId, enemyAbilities, enemyAttack, enemyResists, legalActions, scoreGame, terrainCost, upgrade,
  type Action, type GameState, type Op, type Player,
} from '../src/engine';

// The Skills and cards that came with rules 2: every Skill of the seven heroes and every card of the base game.

const game = (heroes = ['Tovak', 'Arythea'], seed = 7, rules?: number): GameState =>
  createGame({ seed, rules, players: heroes.map((hero, i) => ({ name: hero, hero, controller: i ? 'ai' as const : 'human' as const })) });

/** Past the tactics, at the first player's turn, with a plain hand. */
function turn(hand: string[] = ['march', 'rage', 'promise', 'stamina', 'swiftness'], heroes?: string[]): { s: GameState; id: number } {
  let s = game(heroes);
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  s.players[id].hand = hand;
  return { s, id };
}

const find = (s: GameState, pred: (a: Action) => boolean): Action => {
  const a = legalActions(s).find(pred);
  if (!a) throw new Error('expected action not legal');
  return a;
};
const has = (s: GameState, pred: (a: Action) => boolean): boolean => legalActions(s).some(pred);
const act = (s: GameState, pred: (a: Action) => boolean): GameState => applyAction(s, find(s, pred)).state;
const give = (s: GameState, id: number, ...skills: string[]): void => {
  s.players[id].skills.push(...skills.map((k) => ({ id: k, flipped: false, usedThisTurn: false })));
};
const skill = (id: string, ops?: (ops: Op[]) => boolean) => (a: Action) => a.type === 'useSkill' && a.skill === id && (!ops || ops(a.ops));
const card = (s: GameState, cardId: string, mode: string, ops?: (ops: Op[]) => boolean) => (a: Action) =>
  a.type === 'playCard' && a.mode === mode && s.players[currentPlayerId(s)!].hand[a.handIndex] === cardId && (!ops || ops(a.ops));
const hasOp = (name: Op['op']) => (ops: Op[]) => ops.some((o) => o.op === name);
const endPhase = (s: GameState): GameState => applyAction(s, { type: 'endPhase' }).state;
const skipTo = (s: GameState, phase: string): GameState => { while (s.combat && s.combat.phase !== phase) s = endPhase(s); return s; };
const unit = (id: string, more: object = {}) => ({ id, spent: false, wounds: 0, damaged: false, ...more });

/** A fight with rampaging enemies: the first stands east of the portal, the rest join it. */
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
  while (s.combat) s = endPhase(s);
  while (s.players[pid].pendingCrystals) s = applyAction(s, legalActions(s)[0]).state;
  s = applyAction(s, { type: 'endTurn' }).state;
  while (s.endOfTurn) s = applyAction(s, legalActions(s)[0]).state;
  return s;
}

describe('rules 2: what is in the game', () => {
  it('every Skill of every hero and every card in the library can be played', () => {
    expect(RULES).toBe(4);
    expect(SKILLS.filter((k) => !SKILL_EFFECTS[k.id]).map((k) => k.id)).toEqual([]);
    for (const hero of HEROES) expect(SKILLS.filter((k) => k.hero === hero && SKILL_EFFECTS[k.id]).length).toBe(10);
    expect([...ADVANCED_ACTIONS, ...SPELLS, ...ARTIFACTS].filter((c) => !CARDS[c.id]).map((c) => c.id)).toEqual([]);
    const s = game();
    expect(s.players[0].skillDeck.length).toBe(10);
    expect(s.decks.advanced.length + s.offers.advanced.length).toBe(ADVANCED_ACTIONS.length);
    expect(s.decks.spells.length + s.offers.spells.length).toBe(SPELLS.length);
    expect(s.decks.artifacts.length).toBe(ARTIFACTS.length);
  });

  it('a game set up under rules 1 keeps the cards and Skills it had, and an older kept game is brought up to date', () => {
    const old = game(['Tovak', 'Arythea'], 7, 1);
    const all = [...old.decks.advanced, ...old.decks.spells, ...old.decks.artifacts, ...old.offers.advanced, ...old.offers.spells, ...old.players.flatMap((p) => p.skillDeck)];
    expect(all.some((id) => NEW_IN_RULES_2.has(id))).toBe(false);
    expect(old.players[0].skillDeck.length).toBe(9);
    expect(old.rules).toBe(1);
    // A game kept in the browser by the page before this one has none of the new fields.
    const kept = structuredClone(old) as any;
    delete kept.rules; delete kept.center;
    for (const p of kept.players) for (const k of ['puppets', 'defeated', 'crystalChoices', 'setAside', 'flight', 'taxState']) delete p[k];
    const now = upgrade(kept);
    expect(now.rules).toBe(1);
    expect(now.center.exploit).toBeNull();
    expect(now.players[0].puppets).toEqual([]);
    let s = now;
    for (let k = 0; k < 40 && s.phase !== 'gameOver'; k++) s = applyAction(s, legalActions(s)[0]).state;
  });
});

describe('rules 1 games', () => {
  /** Everything in `old` is found, equal, in `now`; `now` may hold more (what a newer engine adds). */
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

  it('are replayed move for move as the engine before rules 2 played them', () => {
    // Three whole games played by AI heroes on the engine as it was, with where each one ended. An online game
    // begun before rules 2 is rebuilt from just such a record: every action must still be legal and lead to the same place.
    const games = JSON.parse(readFileSync(new URL('./fixtures/rules1-games.json', import.meta.url), 'utf8')) as { seed: number; heroes: string[]; actions: Action[]; end: unknown }[];
    expect(games.length).toBe(3);
    for (const g of games) {
      let s = createGame({ rules: 1, seed: g.seed, players: g.heroes.map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 6 });
      g.actions.forEach((a, i) => {
        try { s = applyAction(s, a).state; } catch (e) { throw new Error(`seed ${g.seed}, action ${i}: ${(e as Error).message}`); }
      });
      expect(within(g.end, s, 'state')).toBeNull();
      // These were real games: fights won, levels gained, Skills taken.
      expect(s.players.reduce((n, p) => n + p.skills.length, 0)).toBeGreaterThan(1);
    }
  }, 120000);
});

describe('rules 2: Arythea', () => {
  it('Power of Pain plays a Wound sideways for 2; the Wound is discarded at end of turn', () => {
    let { s, id } = turn(['wound', 'march']);
    give(s, id, 'arythea-power-of-pain');
    s = act(s, skill('arythea-power-of-pain', (ops) => ops.some((o) => o.op === 'move' && o.n === 2)));
    expect(s.players[id].movePoints).toBe(2);
    expect(s.players[id].hand).toEqual(['march']);
    expect(s.players[id].playArea).toEqual(['wound']);
    expect(has(s, skill('arythea-power-of-pain'))).toBe(false);
    s = applyAction(s, { type: 'endTurn' }).state;
    expect(s.players[id].discard).toContain('wound');
  });

  it('Invocation turns a Wound into red or black mana and another card into white or green', () => {
    const { s, id } = turn(['wound', 'march']);
    give(s, id, 'arythea-invocation');
    const red = act(s, skill('arythea-invocation', (ops) => ops.some((o) => o.op === 'token' && o.color === 'red')));
    expect(red.players[id].tokens.red).toBe(1);
    expect(red.players[id].discard).toEqual(['wound']);
    const black = act(s, skill('arythea-invocation', (ops) => ops.some((o) => o.op === 'specialToken')));
    expect(black.players[id].blackTokens).toBe(1);
    const green = act(s, skill('arythea-invocation', (ops) => ops.some((o) => o.op === 'token' && o.color === 'green')));
    expect(green.players[id].hand).toEqual(['wound']);
    expect(has(s, skill('arythea-invocation', (ops) => ops.some((o) => o.op === 'token' && o.color === 'blue')))).toBe(false);
  });

  it('Polarization turns mana into its opposite: red to blue, black to anything by day, gold to black at night', () => {
    const { s, id } = turn();
    give(s, id, 'arythea-polarization');
    const p = s.players[id];
    p.tokens.red = 1;
    p.blackTokens = 1;
    p.goldTokens = 1;
    for (const d of s.source) d.takenBy = 1;
    const turns = (st: GameState) => legalActions(st).filter(skill('arythea-polarization')).map((a) => (a as any).ops[0]).map((o) => `${o.payment.from}>${o.to}`).sort();
    expect(turns(s)).toEqual(['blackToken>blue', 'blackToken>green', 'blackToken>red', 'blackToken>white', 'token>blue']);
    const blue = act(s, skill('arythea-polarization', (ops) => (ops[0] as any).to === 'blue' && (ops[0] as any).payment.from === 'token'));
    expect(blue.players[id].tokens).toMatchObject({ red: 0, blue: 1 });
    expect(has(blue, skill('arythea-polarization'))).toBe(false);
    s.time = 'night';
    expect(turns(s)).toEqual(['goldToken>black', 'token>blue']);
    const dark = act(s, skill('arythea-polarization', (ops) => (ops[0] as any).to === 'black'));
    expect([dark.players[id].goldTokens, dark.players[id].blackTokens]).toEqual([0, 2]);
  });

  it('Healing Ritual throws away two Wounds and hands one to the nearest hero', () => {
    let { s, id } = turn(['wound', 'wound', 'wound', 'march']);
    give(s, id, 'arythea-healing-ritual');
    const other = 1 - id;
    const before = s.players[other].hand.length;
    s = act(s, skill('arythea-healing-ritual', (ops) => (ops[0] as any).n === 2));
    expect(s.players[id].hand).toEqual(['wound', 'march']);
    expect(s.players[other].hand.filter((c) => c === 'wound').length).toBe(1);
    expect(s.players[other].hand.length).toBe(before + 1);
    expect(s.players[id].skills[0].flipped).toBe(true);
  });
});

describe('rules 2: Tovak, Norowas and Goldyx', () => {
  it('Mana Exploit gives a token and Wounds the others once for each other colour they use, until its owner plays again', () => {
    let { s, id } = turn();
    give(s, id, 'tovak-mana-exploit');
    s = act(s, skill('tovak-mana-exploit', (ops) => (ops[0] as any).color === 'red'));
    expect(s.players[id].tokens.red).toBe(1);
    expect(s.center.exploit).toMatchObject({ owner: id, color: 'red' });
    s = pass(s);
    const other = currentPlayerId(s)!;
    expect(other).not.toBe(id);
    const q = s.players[other];
    q.hand = ['march', 'stamina', 'promise'];
    q.crystals.green = 2;
    q.crystals.white = 1;
    q.crystals.blue = 1;
    const wounds = (st: GameState) => st.players[other].hand.filter((c) => c === 'wound').length;
    const strong = (st: GameState, c: string, from: string) => act(st, card(st, c, 'strong', (ops) => ops[0].op === 'pay' && (ops[0] as any).payment.from === from));
    s = strong(s, 'march', 'crystal');
    expect(wounds(s)).toBe(1);
    s.players[other].hand.push('march');
    s = strong(s, 'march', 'crystal');
    expect(wounds(s)).toBe(1);
    s = strong(s, 'promise', 'crystal');
    expect(wounds(s)).toBe(2);
    s = strong(s, 'stamina', 'crystal');
    expect(wounds(s)).toBe(3);
    expect(s.center.exploit!.hit[other]).toEqual(['green', 'white', 'blue']);
    s = pass(s);
    expect(currentPlayerId(s)).toBe(id);
    expect(s.center.exploit).toBeNull();
  });

  it('Leadership adds 3 to a Unit\'s Block, 2 to its Attack or 1 to its Ranged Attack, once', () => {
    let { s, id } = turn();
    give(s, id, 'norowas-leadership');
    s.players[id].units = [unit('utem-crossbowmen'), unit('peasants')];
    s = fight(s, 'prowlers');
    const gains = (st: GameState, u: number) => legalActions(st).filter((a) => a.type === 'useUnit' && a.unit === u).flatMap((a: any) => a.ops).filter((o: any) => o.op === 'attack' || o.op === 'block').map((o: any) => `${o.op === 'block' ? 'block' : o.kind} ${o.n}`);
    expect(gains(s, 0)).toEqual(['ranged 2']);
    s = act(s, skill('norowas-leadership'));
    expect(gains(s, 0)).toEqual(['ranged 3']);
    s = skipTo(s, 'block');
    expect(gains(s, 0)).toEqual(['block 6']);
    s = act(s, (a) => a.type === 'useUnit' && a.unit === 0);
    expect(s.combat!.points.block.physical).toBe(6);
    expect(gains(s, 1)).toEqual(['block 2']);
    expect(s.players[id].unitBoost).toBeNull();
  });

  it('Bonds of Loyalty brings two Units to the offer and holds one of its own: 5 cheaper, never disbanded, at the hero\'s side underground', () => {
    let { s, id } = turn();
    const p = s.players[id];
    // Gained at a level-up.
    p.fame = 3;
    p.skillDeck = ['norowas-forward-march', 'norowas-bonds-of-loyalty'];
    const offered = s.offers.units.length;
    p.cardsUsed = 1;
    s = applyAction(s, { type: 'endTurn' }).state;
    s = act(s, (a) => a.type === 'claim' && a.skill === 'norowas-bonds-of-loyalty');
    expect(s.offers.units.length).toBe(offered + 2);
    while (currentPlayerId(s) !== id || s.endOfTurn) s = currentPlayerId(s) === id ? applyAction(s, legalActions(s)[0]).state : pass(s);
    const me = s.players[id];
    Object.assign(s.hexes['1,0'], { site: 'village' });
    Object.assign(me, { q: 1, r: 0, influencePoints: 1, units: [unit('foresters')] });
    s.offers.units = ['peasants', 'herbalists'];
    expect(commandTokens(me)).toBe(1);
    // Peasants cost 4: out of reach for 1 Influence, except under the Bonds, where they cost nothing.
    expect(legalActions(s).filter((a) => a.type === 'recruit')).toEqual([{ type: 'recruit', index: 0, bonds: true }, { type: 'recruit', index: 1, bonds: true }]);
    s = applyAction(s, { type: 'recruit', index: 0, bonds: true }).state;
    expect(s.players[id].units.map((u) => [u.id, !!u.bonded])).toEqual([['foresters', false], ['peasants', true]]);
    expect(s.players[id].influencePoints).toBe(1);
    // Full again: a new Unit replaces the Foresters, never the bound Peasants.
    s.players[id].influencePoints = 9;
    expect(legalActions(s).filter((a) => a.type === 'recruit')).toEqual([{ type: 'recruit', index: 0, disband: 0 }]);
    // In a dungeon only the bound Unit fights.
    let d = structuredClone(s);
    Object.assign(d.players[id], { interacted: false, actionsTaken: 0 });
    Object.assign(d.hexes['1,0'], { site: 'dungeon' });
    d = skipTo(applyAction(d, { type: 'enterSite' }).state, 'block');
    expect(legalActions(d).filter((a) => a.type === 'useUnit').map((a: any) => a.unit)).toEqual([1]);
  });

  it('Prayer of Weather makes terrain 2 cheaper for its owner and 1 dearer for the others, until its owner plays again', () => {
    let { s, id } = turn();
    give(s, id, 'norowas-prayer-of-weather');
    const cost = (st: GameState, pid: number, t: 'plains' | 'hills' | 'swamp' | 'lake') => terrainCost(st, st.players[pid], t);
    expect([cost(s, id, 'plains'), cost(s, id, 'hills'), cost(s, id, 'swamp')]).toEqual([2, 3, 5]);
    s = act(s, skill('norowas-prayer-of-weather'));
    expect([cost(s, id, 'plains'), cost(s, id, 'hills'), cost(s, id, 'swamp'), cost(s, id, 'lake')]).toEqual([1, 1, 3, null]);
    expect([cost(s, 1 - id, 'plains'), cost(s, 1 - id, 'hills'), cost(s, 1 - id, 'swamp')]).toEqual([3, 4, 5]);
    s = pass(pass(s));
    expect(currentPlayerId(s)).toBe(id);
    expect(cost(s, 1 - id, 'plains')).toBe(2);
  });

  it('Flight moves a space for free, over anything, and provokes nobody', () => {
    let { s, id } = turn();
    give(s, id, 'goldyx-flight');
    // A rampaging enemy beside both the start and the landing: on foot this step would start a fight.
    const [land, beast] = (() => {
      for (const a of ['1,0', '0,1', '1,-1', '-1,1', '0,-1', '-1,0']) for (const b of ['1,0', '0,1', '1,-1', '-1,1', '0,-1', '-1,0']) {
        if (a === b || !s.hexes[a] || !s.hexes[b]) continue;
        const [aq, ar] = a.split(',').map(Number);
        const [bq, br] = b.split(',').map(Number);
        if (Math.abs(aq - bq) + Math.abs(ar - br) + Math.abs(aq + ar - bq - br) === 2 && !['lake', 'mountain'].includes(s.hexes[a].terrain)) return [a, b];
      }
      throw new Error('no such pair');
    })();
    s.hexes[beast].enemy = 'prowlers';
    s.hexes[beast].rampaging = 'orc';
    expect(has(s, (a) => a.type === 'move')).toBe(false);
    s = act(s, skill('goldyx-flight'));
    const [q, r] = land.split(',').map(Number);
    expect(has(s, (a) => a.type === 'move' && a.fly === true && `${a.q},${a.r}` === beast)).toBe(false);
    s = applyAction(s, { type: 'move', q, r, fly: true }).state;
    expect([s.players[id].q, s.players[id].r, s.players[id].movePoints]).toEqual([q, r, 0]);
    expect(s.combat).toBeNull();
    expect(s.players[id].flight).toBeNull();
    expect(has(s, (a) => a.type === 'move' && a.fly === true)).toBe(false);
  });

  it('Universal Power adds a mana to a sideways card: +3, or +4 for a card of that colour', () => {
    let { s, id } = turn(['march', 'rage']);
    give(s, id, 'goldyx-universal-power');
    s.players[id].tokens.green = 1;
    s = act(s, skill('goldyx-universal-power', (ops) => ops[0].op === 'pay' && (ops[0] as any).payment.from === 'token'));
    const sideways = (c: string) => (find(s, card(s, c, 'sidewaysMove')) as any).ops[0].n;
    expect([sideways('march'), sideways('rage')]).toEqual([4, 3]);
    s = act(s, card(s, 'march', 'sidewaysMove'));
    expect((find(s, card(s, 'rage', 'sidewaysMove')) as any).ops[0].n).toBe(1);
  });

  it('Source Freeze keeps the others from their Source die, then pays a crystal from the Source', () => {
    let { s, id } = turn();
    give(s, id, 'goldyx-source-freeze');
    s.source.forEach((d, i) => { d.color = i === 0 ? 'green' : 'red'; d.takenBy = null; });
    s = act(s, skill('goldyx-source-freeze'));
    s = pass(s);
    const other = currentPlayerId(s)!;
    s.players[other].hand = ['march', 'mana-draw'];
    expect(has(s, card(s, 'march', 'strong'))).toBe(false);
    // An extra die from a card is still theirs to take.
    const drawn = act(s, card(s, 'mana-draw', 'basic'));
    expect(has(drawn, card(drawn, 'march', 'strong'))).toBe(true);
    s.source.forEach((d) => { d.color = 'green'; d.takenBy = null; });
    s = pass(s);
    expect(currentPlayerId(s)).toBe(id);
    expect(s.center.freeze).toBeNull();
    expect(s.players[id].crystals.green).toBe(1);
  });
});

describe('rules 2: Braevalar, Krang and Wolfhawk', () => {
  it('Elemental Resistance and Battle Hardened take the edge off the next blow to the hero', () => {
    const wounds = (skillId: string, enemy: string) => {
      let { s, id } = turn();
      give(s, id, skillId);
      s = fight(s, enemy);
      s = skipTo(act(s, skill(skillId)), 'attack');
      return s.players[id].hand.filter((c) => c === 'wound').length;
    };
    // Armor 2. Prowlers: physical 4. Fire Mages: fire 6.
    expect(wounds('krang-battle-hardened', 'prowlers')).toBe(1);
    expect(wounds('braevalar-elemental-resistance', 'prowlers')).toBe(2);
    expect(wounds('krang-battle-hardened', 'fire-mages')).toBe(3);
    expect(wounds('braevalar-elemental-resistance', 'fire-mages')).toBe(2);
  });

  it('Shapeshift turns a Basic Action\'s Move into Block or Attack, once', () => {
    let { s, id } = turn(['march', 'stamina']);
    give(s, id, 'braevalar-shapeshift');
    s = skipTo(fight(s, 'prowlers'), 'block');
    expect(has(s, card(s, 'march', 'basic'))).toBe(false);
    s = act(s, skill('braevalar-shapeshift'));
    s.players[id].crystals.green = 1;
    const strong = find(s, card(s, 'march', 'strong', hasOp('block'))) as any;
    expect(strong.ops.map((o: Op) => o.op)).toEqual(['pay', 'shifted', 'block']);
    s = act(s, card(s, 'march', 'basic', hasOp('block')));
    expect(s.combat!.points.block.physical).toBe(2);
    expect(has(s, card(s, 'stamina', 'basic'))).toBe(false);
  });

  it('Nature\'s Vengeance weakens an enemy and makes it Cumbersome; Move then slows it, and rivals find blocking harder', () => {
    let { s, id } = turn(['march', 'rage']);
    give(s, id, 'braevalar-nature-s-vengeance');
    s = skipTo(fight(s, 'prowlers'), 'block');
    s = act(s, skill('braevalar-nature-s-vengeance'));
    const e = () => s.combat!.enemies[0];
    expect(enemyAttack(e())!.value).toBe(3);
    expect(enemyAbilities(e())).toContain('cumbersome');
    s = act(s, card(s, 'march', 'basic'));
    expect(s.players[id].movePoints).toBe(2);
    s = applyAction(s, { type: 'cumber', target: 0 }).state;
    expect([enemyAttack(e())!.value, s.players[id].movePoints]).toEqual([1, 0]);
    s = act(s, card(s, 'rage', 'sidewaysBlock'));
    s = applyAction(s, { type: 'block', target: 0 }).state;
    expect(e().blocked).toBe(true);
    expect(s.center.vengeance).toBe(id);
    // The other hero, in a fight of their own, needs 1 more Block than the attack.
    s = pass(s);
    const other = currentPlayerId(s)!;
    s.players[other].hand = ['rage'];
    s.hexes['1,0'].enemy = 'prowlers';
    s.hexes['1,0'].rampaging = 'orc';
    s.players[other].q = 0; s.players[other].r = 0;
    s = skipTo(applyAction(s, { type: 'challenge', targets: ['1,0'] }).state, 'block');
    s.combat!.points.block.physical = 4;
    expect(has(s, (a) => a.type === 'block')).toBe(false);
    s.combat!.points.block.physical = 5;
    expect(has(s, (a) => a.type === 'block')).toBe(true);
  });

  it('Puppet Master keeps the token of a fallen enemy and later spends it for Attack or Block', () => {
    let { s, id } = turn();
    give(s, id, 'krang-puppet-master');
    s = skipTo(fight(s, 'fire-mages'), 'attack');
    s.combat!.points.melee.physical = 20;
    s = endPhase(applyAction(s, { type: 'attack', targets: [0] }).state);
    expect(s.players[id].defeated).toEqual(['fire-mages']);
    const pile = s.enemyPiles.mageTower.discard.length;
    s = act(s, skill('krang-puppet-master', hasOp('puppetKeep')));
    expect(s.players[id].puppets).toEqual(['fire-mages']);
    expect(s.enemyPiles.mageTower.discard.length).toBe(pile - 1);
    s = pass(pass(s));
    expect(s.players[id].puppets).toEqual(['fire-mages']);
    s = fight(s, 'prowlers');
    s = skipTo(s, 'block');
    // Fire Mages: Armor 5, Fire Resistance, Fire Attack 6. Half the Armor as Ice Block; half the attack as Fire Attack.
    expect((find(s, skill('krang-puppet-master')) as any).ops[1]).toEqual({ op: 'block', n: 3, element: 'ice' });
    s = skipTo(s, 'attack');
    s = act(s, skill('krang-puppet-master'));
    expect(s.combat!.points.melee.fire).toBe(3);
    expect(s.players[id].puppets).toEqual([]);
  });

  it('Master of Chaos steps its marker round the colours and pays what it lands on', () => {
    let { s, id } = turn();
    give(s, id, 'krang-master-of-chaos');
    s.players[id].skills[0].chaos = 'blue';
    // Blue to green: Move 1.
    s = act(s, skill('krang-master-of-chaos'));
    expect([s.players[id].skills[0].chaos, s.players[id].movePoints]).toEqual(['green', 1]);
    expect(has(s, skill('krang-master-of-chaos'))).toBe(false);
    // Green to black is a Ranged Cold Fire Attack: nothing to gain outside a fight. Unused, it may be turned on for nothing.
    s = pass(pass(s));
    expect(has(s, skill('krang-master-of-chaos'))).toBe(false);
    s = pass(pass(s));
    expect(legalActions(s).filter(skill('krang-master-of-chaos')).map((a: any) => a.ops)).toEqual([[{ op: 'chaos', to: 'black' }]]);
    s = act(s, skill('krang-master-of-chaos'));
    // Black to white: Influence 2, in the same turn.
    s = act(s, skill('krang-master-of-chaos'));
    expect([s.players[id].skills[0].chaos, s.players[id].influencePoints]).toEqual(['white', 2]);
    // On gold the choice is free.
    s.players[id].skills[0].chaos = 'red';
    s.players[id].skills[0].usedThisTurn = false;
    expect(legalActions(s).filter(skill('krang-master-of-chaos')).length).toBe(2);
  });

  it('Mana Suppression makes the others pay double for their first basic mana, and pays its owner a crystal of that colour', () => {
    let { s, id } = turn();
    give(s, id, 'krang-mana-suppression');
    s = act(s, skill('krang-mana-suppression'));
    s = pass(s);
    const other = currentPlayerId(s)!;
    const q = s.players[other];
    q.hand = ['march', 'march', 'stamina'];
    q.crystals.green = 1;
    for (const d of s.source) d.takenBy = id;
    expect(has(s, card(s, 'march', 'strong'))).toBe(false);
    q.crystals.green = 3;
    q.crystals.blue = 1;
    const strong = find(s, card(s, 'march', 'strong')) as any;
    expect(strong.ops.map((o: Op) => o.op)).toEqual(['pay', 'pay', 'move']);
    s = applyAction(s, strong).state;
    expect(s.players[other].crystals.green).toBe(1);
    expect(s.center.suppression!.tokens).toEqual(['green']);
    // Only the first basic mana of the turn is taxed.
    expect((find(s, card(s, 'march', 'strong')) as any).ops.map((o: Op) => o.op)).toEqual(['pay', 'move']);
    s = pass(s);
    expect(currentPlayerId(s)).toBe(id);
    expect(s.center.suppression).toBeNull();
    expect(s.players[id].crystals.green).toBe(1);
  });

  it('Deadly Aim adds 1 to a card\'s attack in the Ranged phase and 2 in the Attack phase', () => {
    let { s, id } = turn(['swiftness', 'rage', 'rage']);
    give(s, id, 'wolfhawk-deadly-aim');
    s.players[id].crystals.white = 1;
    s = fight(s, 'prowlers');
    const ranged = act(act(s, skill('wolfhawk-deadly-aim')), card(s, 'swiftness', 'strong'));
    expect(ranged.combat!.points.ranged.physical).toBe(4);
    s = skipTo(s, 'attack');
    s = act(s, skill('wolfhawk-deadly-aim'));
    s = act(s, card(s, 'rage', 'sidewaysAttack'));
    expect(s.combat!.points.melee.physical).toBe(3);
    s = act(s, card(s, 'rage', 'basic', hasOp('attack')));
    expect(s.combat!.points.melee.physical).toBe(5);
  });

  it('Know Your Prey strips an ability, a resistance or an element from an enemy', () => {
    let { s, id } = turn();
    give(s, id, 'wolfhawk-know-your-prey');
    s = fight(s, 'fire-dragon');
    const options = legalActions(s).filter(skill('wolfhawk-know-your-prey')).map((a: any) => a.ops[0]);
    expect(options).toEqual([
      { op: 'enemy', target: 0, loseResist: 'physical' }, { op: 'enemy', target: 0, loseResist: 'fire' }, { op: 'enemy', target: 0, element: 'physical' },
    ]);
    const plain = applyAction(s, { type: 'useSkill', skill: 'wolfhawk-know-your-prey', ops: [options[2]] }).state;
    expect(enemyAttack(plain.combat!.enemies[0])).toEqual({ value: 9, element: 'physical' });
    const soft = applyAction(s, { type: 'useSkill', skill: 'wolfhawk-know-your-prey', ops: [options[0]] }).state;
    expect(enemyResists(soft.combat!.enemies[0])).toEqual(['fire']);
    let swift = turn();
    give(swift.s, swift.id, 'wolfhawk-know-your-prey');
    swift.s = fight(swift.s, 'wolf-riders');
    swift.s = act(swift.s, skill('wolfhawk-know-your-prey', (ops) => (ops[0] as any).loseAbility === 'swift'));
    expect(enemyAbilities(swift.s.combat!.enemies[0])).toEqual([]);
  });

  it('Dueling blocks for 1, attacks the same enemy for 1, and earns Fame if no Unit joined in', () => {
    const duel = (withUnit: boolean) => {
      let { s, id } = turn();
      give(s, id, 'wolfhawk-dueling');
      s.players[id].units = [unit('peasants')];
      s = skipTo(fight(s, 'prowlers'), 'block');
      s = act(s, skill('wolfhawk-dueling'));
      expect(s.combat!.points.block.physical).toBe(1);
      if (withUnit) s = act(s, (a) => a.type === 'useUnit' && a.ops.some((o) => o.op === 'block'));
      s.combat!.points.block.physical = 4;
      s = applyAction(s, { type: 'block', target: 0 }).state;
      s = skipTo(s, 'attack');
      expect(s.combat!.points.melee.physical).toBe(1);
      s.combat!.points.melee.physical = 3;
      const fame = s.players[id].fame;
      s = applyAction(s, { type: 'attack', targets: [0] }).state;
      return s.players[id].fame - fame;
    };
    expect(duel(false)).toBe(1);
    expect(duel(true)).toBe(0);
  });
});

describe('rules 2: Advanced Actions', () => {
  it('Into the Heat strengthens Units for the fight and keeps them out of harm', () => {
    let { s, id } = turn(['into-the-heat']);
    s.players[id].units = [unit('peasants')];
    s = fight(s, 'prowlers');
    s = act(s, card(s, 'into-the-heat', 'basic'));
    s = skipTo(s, 'block');
    expect((find(s, (a) => a.type === 'useUnit' && a.ops.some((o) => o.op === 'block')) as any).ops[0].n).toBe(4);
    // No Unit may take the blow: the hero is Wounded and the fight moves on.
    s = endPhase(s);
    expect(s.combat!.phase).toBe('attack');
    expect(s.players[id].hand.filter((c) => c === 'wound').length).toBe(2);
    expect((find(s, (a) => a.type === 'useUnit') as any).ops[0].n).toBe(4);
  });

  it('Maximal Effect uses another Action three times over and throws it away', () => {
    let { s, id } = turn(['maximal-effect', 'march', 'rage']);
    const basic = act(s, card(s, 'maximal-effect', 'basic', (ops) => ops.filter((o) => o.op === 'move').length === 3));
    expect(basic.players[id].movePoints).toBe(6);
    expect([basic.players[id].hand, basic.players[id].playArea, basic.players[id].discard]).toEqual([['rage'], ['maximal-effect'], []]);
    s.players[id].crystals.red = 1;
    const strong = act(s, card(s, 'maximal-effect', 'strong', (ops) => ops.filter((o) => o.op === 'move').length === 2));
    expect(strong.players[id].movePoints).toBe(8);
    // Rage in a fight: Attack 2 or Block 2, three times; in the Attack phase that is Attack 6.
    s = skipTo(fight(s, 'prowlers'), 'attack');
    const rage = legalActions(s).filter(card(s, 'maximal-effect', 'basic'));
    expect(rage.length).toBe(1);
    expect(applyAction(s, rage[0]).state.combat!.points.melee.physical).toBe(6);
  });

  it('Magic Talent casts a Spell from the offer for a discarded card of its colour, or takes one for a mana', () => {
    let { s, id } = turn(['magic-talent', 'rage', 'march']);
    s.offers.spells = ['fireball', 'restoration', 'snowstorm'];
    s.players[id].crystals.red = 1;
    s.players[id].crystals.blue = 1;
    s.players[id].crystals.green = 1;
    s.players[id].hand.push('wound');
    // Restoration (green) for the green March: Heal 3.
    const healed = act(s, card(s, 'magic-talent', 'basic', (ops) => ops.some((o) => o.op === 'using' && o.id === 'restoration')));
    expect(healed.players[id].hand).toEqual(['rage']);
    expect(healed.players[id].discard).toEqual(['march']);
    expect(healed.offers.spells).toEqual(['fireball', 'restoration', 'snowstorm']);
    expect(healed.players[id].crystals.green).toBe(0);
    // Fireball needs a fight; no blue card is in hand for Snowstorm.
    expect(has(s, card(s, 'magic-talent', 'basic', (ops) => ops.some((o) => o.op === 'using' && o.id !== 'restoration')))).toBe(false);
    // Strong: blue mana for the card, then red mana for Fireball, which goes to the discard pile.
    const taken = act(s, card(s, 'magic-talent', 'strong', (ops) => ops.some((o) => o.op === 'takeOffer' && o.index === 0)));
    expect(taken.players[id].discard).toEqual(['fireball']);
    expect(taken.offers.spells.slice(0, 2)).toEqual(['restoration', 'snowstorm']);
    expect([taken.players[id].crystals.red, taken.players[id].crystals.blue]).toEqual([0, 0]);
  });

  it('Training and the Book of Wisdom trade an Action card for a card of its colour from the offer', () => {
    let { s, id } = turn(['training', 'book-of-wisdom', 'rage', 'march']);
    s.offers.advanced = ['fire-bolt', 'ice-bolt', 'path-finding'];
    s.offers.spells = ['fireball', 'snowstorm', 'tremor'];
    const trained = act(s, card(s, 'training', 'basic', (ops) => ops.some((o) => o.op === 'takeOffer' && o.index === 0)));
    expect(trained.players[id].discard).toEqual(['fire-bolt']);
    expect(trained.players[id].hand).toEqual(['book-of-wisdom', 'march']);
    expect(has(s, card(s, 'training', 'basic', (ops) => ops.some((o) => o.op === 'takeOffer' && o.index === 1)))).toBe(false);
    s.players[id].crystals.green = 1;
    const strong = act(s, card(s, 'training', 'strong', (ops) => ops.some((o) => o.op === 'takeOffer' && o.index === 2)));
    expect(strong.players[id].hand).toEqual(['book-of-wisdom', 'rage', 'path-finding']);
    const read = act(s, card(s, 'book-of-wisdom', 'basic', (ops) => ops.some((o) => o.op === 'takeOffer' && o.index === 0)));
    expect(read.players[id].hand).toEqual(['training', 'march', 'fire-bolt']);
    // Training is a green Action itself, so it can be the card given up; here March is.
    const wise = act(s, card(s, 'book-of-wisdom', 'strong', (ops) => ops.some((o) => o.op === 'takeOffer' && o.index === 2) && ops.some((o) => o.op === 'throwAway' && o.handIndex === 2)));
    expect(wise.players[id].hand).toEqual(['training', 'rage', 'tremor']);
    expect(wise.players[id].crystals.green).toBe(2);
    expect(wise.players[id].playArea).toEqual([]);
  });
});

describe('rules 2: Spells', () => {
  it('Space Bending steps two spaces at once and provokes nobody; Time Bending brings another turn', () => {
    let { s, id } = turn(['space-bending', 'march']);
    const p = s.players[id];
    p.crystals.blue = 1;
    p.movePoints = 5;
    const far = Object.values(s.hexes).filter((h) => Math.abs(h.q) + Math.abs(h.r) + Math.abs(h.q + h.r) === 4 && !['lake', 'mountain'].includes(h.terrain) && !h.enemy && !h.site);
    expect(far.length).toBeGreaterThan(0);
    expect(has(s, (a) => a.type === 'move' && a.q === far[0].q && a.r === far[0].r)).toBe(false);
    s = act(s, card(s, 'space-bending', 'basic'));
    s = applyAction(s, { type: 'move', q: far[0].q, r: far[0].r }).state;
    expect([s.players[id].q, s.players[id].r]).toEqual([far[0].q, far[0].r]);

    let t = turn(['space-bending', 'march', 'rage']);
    t.s.time = 'night';
    Object.assign(t.s.players[t.id], { blackTokens: 1 });
    t.s.players[t.id].crystals.blue = 1;
    for (const d of t.s.source) d.takenBy = 1 - t.id;
    t.s = act(t.s, card(t.s, 'space-bending', 'strong'));
    t.s = act(t.s, card(t.s, 'march', 'basic'));
    const deck = t.s.players[t.id].deck.length;
    t.s = applyAction(t.s, { type: 'endTurn' }).state;
    expect(currentPlayerId(t.s)).toBe(t.id);
    expect(t.s.players[t.id].hand).toEqual(['rage', 'march']);
    expect(t.s.players[t.id].setAside).toEqual(['space-bending']);
    expect(t.s.players[t.id].deck.length).toBe(deck);
    expect(t.s.players[t.id].timeBending).toBe(false);
  });

  it('Wings of Wind flies up to five spaces for a Move each; Wings of Night grounds enemies for Move kept from before the fight', () => {
    let { s, id } = turn(['wings-of-wind']);
    const p = s.players[id];
    p.crystals.white = 1;
    p.movePoints = 3;
    s = act(s, card(s, 'wings-of-wind', 'basic'));
    const flights = legalActions(s).filter((a) => a.type === 'move' && a.fly) as Extract<Action, { type: 'move' }>[];
    const dist = (a: { q: number; r: number }) => (Math.abs(a.q) + Math.abs(a.r) + Math.abs(a.q + a.r)) / 2;
    expect(Math.max(...flights.map(dist))).toBe(3);
    const three = flights.find((a) => dist(a) === 3)!;
    s = applyAction(s, three).state;
    expect(s.players[id].movePoints).toBe(0);
    expect(s.combat).toBeNull();

    // Wings of Night as it was before rules 4: every enemy named at once, paid with Move left from before the fight.
    let n = turn(['wings-of-wind']);
    n.s.rules = 3;
    n.s.time = 'night';
    Object.assign(n.s.players[n.id], { blackTokens: 1, movePoints: 1 });
    n.s.players[n.id].crystals.white = 1;
    for (const d of n.s.source) d.takenBy = 1 - n.id;
    n.s = fight(n.s, 'prowlers', 'prowlers', 'prowlers');
    expect(n.s.combat!.moveLeft).toBe(1);
    const sizes = legalActions(n.s).filter(card(n.s, 'wings-of-wind', 'strong')).map((a: any) => a.ops.filter((o: Op) => o.op === 'enemy').length);
    expect(Math.max(...sizes)).toBe(2);
    n.s = act(n.s, card(n.s, 'wings-of-wind', 'strong', (ops) => ops.filter((o) => o.op === 'enemy').length === 2));
    expect(n.s.combat!.enemies.filter((e) => e.noAttack).length).toBe(2);
    expect(n.s.combat!.moveLeft).toBe(0);
  });

  it('Call to Arms borrows an ability from the offer; Call to Glory recruits for free', () => {
    let { s, id } = turn(['call-to-arms']);
    s.players[id].crystals.white = 1;
    s.offers.units = ['peasants', 'foresters'];
    const moved = act(s, card(s, 'call-to-arms', 'basic', (ops) => ops.some((o) => o.op === 'using' && o.id === 'peasants') && ops.some((o) => o.op === 'move')));
    expect(moved.players[id].movePoints).toBe(2);
    expect(moved.offers.units).toEqual(['peasants', 'foresters']);
    s.time = 'night';
    s.players[id].blackTokens = 1;
    for (const d of s.source) d.takenBy = 1 - id;
    const hired = act(s, card(s, 'call-to-arms', 'strong', (ops) => ops.some((o) => o.op === 'recruitFree' && o.index === 1)));
    expect(hired.players[id].units.map((u) => u.id)).toEqual(['foresters']);
    expect(hired.offers.units).toEqual(['peasants']);
  });

  it('Underground Travel passes under what is in the way; Underground Attack comes up inside the walls', () => {
    let { s, id } = turn(['underground-travel']);
    s.players[id].crystals.green = 1;
    s = act(s, card(s, 'underground-travel', 'basic'));
    const flights = legalActions(s).filter((a) => a.type === 'move' && a.fly) as Extract<Action, { type: 'move' }>[];
    expect(flights.length).toBeGreaterThan(3);
    for (const a of flights) expect(['lake', 'mountain', 'swamp']).not.toContain(s.hexes[`${a.q},${a.r}`].terrain);
    s = applyAction(s, flights[flights.length - 1]).state;
    expect(s.players[id].movePoints).toBe(0);
    expect(s.combat).toBeNull();

    let n = turn(['underground-travel']);
    n.s.time = 'night';
    n.s.players[n.id].blackTokens = 1;
    n.s.players[n.id].crystals.green = 1;
    for (const d of n.s.source) d.takenBy = 1 - n.id;
    const keep = Object.values(n.s.hexes).find((h) => (Math.abs(h.q) + Math.abs(h.r) + Math.abs(h.q + h.r)) / 2 === 2 && !['lake', 'swamp'].includes(h.terrain))!;
    Object.assign(keep, { site: 'keep', garrison: [{ enemyId: 'guardsmen', revealed: false }] });
    delete keep.enemy;
    n.s = act(n.s, card(n.s, 'underground-travel', 'strong'));
    // Only defended places can be come up under.
    const ways = legalActions(n.s).filter((a) => a.type === 'move' && a.fly) as Extract<Action, { type: 'move' }>[];
    expect(ways).toContainEqual({ type: 'move', q: keep.q, r: keep.r, fly: true });
    for (const a of ways) expect(['keep', 'mageTower', 'city']).toContain(n.s.hexes[`${a.q},${a.r}`].site);
    n.s = applyAction(n.s, { type: 'move', q: keep.q, r: keep.r, fly: true }).state;
    expect(n.s.combat!.ignoreSiteFort).toBe(true);
    expect(n.s.combat!.from).toEqual({ q: 0, r: 0 });
    expect(n.s.players[n.id].reputation).toBe(-1);
  });

  it('Meditation puts two cards from the discard pile back on the deck and draws two more at end of turn', () => {
    let { s, id } = turn(['meditation']);
    const p = s.players[id];
    p.crystals.green = 1;
    p.discard = ['rage', 'promise', 'wound'];
    p.deck = ['march', 'march', 'march', 'march', 'march', 'march', 'march', 'march'];
    s = act(s, card(s, 'meditation', 'basic', (ops) => ops.some((o) => o.op === 'undiscardRandom' && o.where === 'top')));
    expect(s.players[id].deck.length).toBe(10);
    expect(s.players[id].discard.length).toBe(1);
    s = applyAction(s, { type: 'endTurn' }).state;
    expect(s.players[id].hand.length).toBe(7);

    // Trance as it was before rules 4: Wounds could not be chosen.
    let n = turn(['meditation']);
    n.s.rules = 3;
    const q = n.s.players[n.id];
    n.s.time = 'night';
    q.blackTokens = 1;
    q.crystals.green = 1;
    for (const d of n.s.source) d.takenBy = 1 - n.id;
    q.discard = ['rage', 'promise', 'wound'];
    const trance = legalActions(n.s).filter(card(n.s, 'meditation', 'strong'));
    expect(trance.length).toBe(2);
    n.s = applyAction(n.s, trance.find((a: any) => a.ops.some((o: Op) => o.op === 'undiscard' && o.where === 'top'))!).state;
    expect(n.s.players[n.id].deck.slice(-2).sort()).toEqual(['promise', 'rage']);
    expect(n.s.players[n.id].discard).toEqual(['wound']);
  });
});

describe('rules 2: Artifacts', () => {
  it('a Banner is carried by a Unit, stays with it, and goes to the discard pile with it', () => {
    let { s, id } = turn(['banner-of-glory', 'banner-of-protection']);
    s.players[id].units = [unit('peasants')];
    s = act(s, card(s, 'banner-of-glory', 'basic'));
    expect(s.players[id].units[0].banner).toBe('banner-of-glory');
    expect(s.players[id].playArea).toEqual([]);
    // A second Banner replaces the first.
    s = act(s, card(s, 'banner-of-protection', 'basic'));
    expect(s.players[id].units[0].banner).toBe('banner-of-protection');
    expect(s.players[id].discard).toEqual(['banner-of-glory']);
    expect(scoreGame(s).find((x) => x.playerId === id)!.loot).toBe(4);
    // Disbanded for a new recruit, the Unit gives its Banner up.
    Object.assign(s.hexes['1,0'], { site: 'village' });
    Object.assign(s.players[id], { q: 1, r: 0, influencePoints: 9 });
    s.offers.units = ['foresters'];
    s = applyAction(s, { type: 'recruit', index: 0, disband: 0 }).state;
    expect(s.players[id].discard).toEqual(['banner-of-glory', 'banner-of-protection']);
  });

  it('Banner of Glory: +1 to Armor, Attacks and Blocks, and Fame for fighting; thrown away it is for every Unit', () => {
    let { s, id } = turn(['banner-of-glory']);
    s.players[id].units = [unit('peasants', { banner: 'banner-of-glory' }), unit('foresters')];
    s = skipTo(fight(s, 'prowlers'), 'block');
    const fame = s.players[id].fame;
    const blocked = act(s, (a) => a.type === 'useUnit' && a.unit === 0 && a.ops.some((o) => o.op === 'block'));
    expect([blocked.combat!.points.block.physical, blocked.players[id].fame]).toEqual([3, fame + 1]);
    // Armor 3 + 1 soaks the whole of Prowlers' 4.
    let hit = endPhase(s);
    hit = applyAction(hit, { type: 'assignDamage', to: 0 }).state;
    expect(hit.players[id].hand.filter((c) => c === 'wound').length).toBe(0);
    const all = act(s, card(s, 'banner-of-glory', 'strong'));
    expect((find(all, (a) => a.type === 'useUnit' && a.unit === 1 && a.ops.some((o) => o.op === 'block')) as any).ops[0].n).toBe(4);
    expect(all.players[id].playArea).toEqual([]);
  });

  it('Banner of Fear cancels an attack for Fame, or three of them; Protection shields its Unit and sheds Wounds; Courage readies', () => {
    let { s, id } = turn(['banner-of-fear', 'banner-of-protection', 'banner-of-courage']);
    s.players[id].units = [unit('peasants', { banner: 'banner-of-fear' }), unit('foresters', { banner: 'banner-of-protection' }), unit('herbalists', { banner: 'banner-of-courage', spent: true })];
    // Courage, outside combat: once a Round.
    let c = act(s, (a) => a.type === 'useUnit' && a.unit === 2);
    expect([c.players[id].units[2].spent, c.players[id].units[2].bannerUsed]).toEqual([false, true]);
    c.players[id].units[2].spent = true;
    expect(has(c, (a) => a.type === 'useUnit' && a.unit === 2)).toBe(false);
    const ready = act(s, card(s, 'banner-of-courage', 'strong'));
    expect(ready.players[id].units.every((u) => !u.spent)).toBe(true);

    s = fight(s, 'ice-mages', 'prowlers', 'prowlers', 'prowlers');
    const calm = act(s, card(s, 'banner-of-fear', 'strong', (ops) => ops.length === 3));
    expect(calm.combat!.enemies.filter((e) => e.noAttack).length).toBe(3);
    expect(has(s, card(s, 'banner-of-fear', 'strong', (ops) => ops.length === 4))).toBe(false);
    s = act(s, card(s, 'banner-of-protection', 'strong'));
    s = skipTo(s, 'block');
    const fame = s.players[id].fame;
    s = act(s, (a) => a.type === 'useUnit' && a.unit === 0 && a.ops.some((o) => o.op === 'enemy' && o.target === 1));
    expect([s.combat!.enemies[1].noAttack, s.players[id].fame, s.players[id].units[0].spent]).toEqual([true, fame + 1, true]);
    // Ice Mages' Ice 5 on the Foresters (Armor 4): the Banner's Ice Resistance and +1 Armor take it all.
    s = endPhase(s);
    expect(s.combat!.damage!.enemy).toBe(0);
    s = applyAction(s, { type: 'assignDamage', to: 1 }).state;
    expect(s.players[id].units[1].wounds).toBe(0);
    // The Prowlers left Wound the hero; at end of turn those Wounds are thrown away.
    while (s.combat!.phase === 'damage') s = applyAction(s, { type: 'assignDamage', to: -1 }).state;
    const wounds = s.players[id].hand.filter((x) => x === 'wound').length;
    expect(wounds).toBeGreaterThan(0);
    s = pass(s);
    const p = s.players[id];
    expect([...p.hand, ...p.discard, ...p.deck].filter((x) => x === 'wound').length).toBe(0);
  });

  it('Sword of Justice turns cards into Attack 3 each, doubles physical attacks, and pays Fame for each enemy felled', () => {
    let { s, id } = turn(['sword-of-justice', 'march', 'rage', 'wound']);
    s = skipTo(fight(s, 'prowlers', 'golems'), 'attack');
    const basics = legalActions(s).filter(card(s, 'sword-of-justice', 'basic'));
    expect(basics.length).toBe(4);
    let b = applyAction(s, basics.find((a: any) => a.ops.filter((o: Op) => o.op === 'discard').length === 2)!).state;
    expect(b.combat!.points.melee.physical).toBe(6);
    expect(b.players[id].hand.filter((c) => c !== 'wound')).toEqual([]);
    expect(b.players[id].discard.filter((c) => c !== 'wound').sort()).toEqual(['march', 'rage']);
    const fame = b.players[id].fame;
    b = endPhase(applyAction(b, { type: 'attack', targets: [0] }).state);
    expect(b.players[id].fame).toBe(fame + 2 + 1);
    // Strong: Golems (Armor 5, Physical Resistance) fall to 3 physical points, doubled and unresisted.
    let t = act(s, card(s, 'sword-of-justice', 'strong'));
    t.combat!.points.melee.physical = 2;
    expect(has(t, (a) => a.type === 'attack' && a.targets.includes(1))).toBe(false);
    t.combat!.points.melee.physical = 3;
    expect(has(t, (a) => a.type === 'attack' && a.targets.length === 1 && a.targets[0] === 1)).toBe(true);
    expect(t.players[id].playArea).toEqual([]);
  });
});

describe('rules 2: whole games', () => {
  /** Play at random, with every hero holding Skills and new cards, and expect the rules never to trip. */
  const playout = (seed: number, heroes: string[], steps: number): GameState => {
    let s = game(heroes, seed);
    const rng = new Rng({ rngState: seed * 7919 });
    const newCards = [...NEW_IN_RULES_2].filter((x) => CARDS[x]);
    s.players.forEach((p: Player, i) => {
      const own = SKILLS.filter((k) => k.hero === p.hero).map((k) => k.id);
      for (const k of rng.shuffle(own).slice(0, 6)) p.skills.push({ id: k, flipped: false, usedThisTurn: false, ...(k === 'krang-master-of-chaos' ? { chaos: 'red' as const } : {}) });
      p.skillDeck = p.skillDeck.filter((k) => !p.skills.some((x) => x.id === k));
      p.deck.push(...rng.shuffle([...newCards]).slice(0, 7));
      rng.shuffle(p.deck);
      p.crystals = { red: 2, blue: 2, green: 2, white: 2 };
      if (i === 0) p.units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    for (let k = 0; k < steps && s.phase !== 'gameOver'; k++) {
      const legal = legalActions(s);
      expect(legal.length).toBeGreaterThan(0);
      // Lean towards doing things over ending the turn, so that Skills and cards get used.
      const busy = legal.filter((a) => a.type !== 'endTurn' && a.type !== 'announceEndOfRound' && a.type !== 'rest');
      const pool = busy.length && rng.next() < 0.85 ? busy : legal;
      s = applyAction(s, pool[rng.int(pool.length)]).state;
    }
    return s;
  };

  it('random play with every Skill and card in hand never breaks the rules', () => {
    for (const [seed, heroes] of [[1, ['Arythea', 'Tovak']], [2, ['Goldyx', 'Norowas', 'Krang']], [3, ['Wolfhawk', 'Braevalar']], [4, ['Krang', 'Arythea', 'Norowas', 'Goldyx']]] as const) {
      const s = playout(seed, [...heroes], 1500);
      for (const p of s.players) {
        expect(Number.isFinite(p.fame)).toBe(true);
        expect(p.movePoints).toBeGreaterThanOrEqual(0);
        for (const color of ['red', 'blue', 'green', 'white'] as const) {
          expect(p.crystals[color]).toBeGreaterThanOrEqual(0);
          expect(p.tokens[color]).toBeGreaterThanOrEqual(0);
        }
      }
    }
  }, 240000);
});
