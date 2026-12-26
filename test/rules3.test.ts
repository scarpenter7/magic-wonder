import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  CARDS, SKILLS, SKILL_EFFECTS, UNIT_ABILITIES, Rng,
  applyAction, createGame, currentPlayerId, enemyArmor, enemyResists, legalActions, terrainCost, upgrade,
  type Action, type GameState, type Op, type Player,
} from '../src/engine';

// Rules 3: the second clauses. Every card, Unit and Skill that had only its main effect now has all of it.

const game = (heroes = ['Tovak', 'Arythea'], seed = 7, rules?: number): GameState =>
  createGame({ seed, rules, players: heroes.map((hero, i) => ({ name: hero, hero, controller: i ? 'ai' as const : 'human' as const })) });

function turn(hand: string[] = ['march', 'rage', 'promise', 'stamina', 'swiftness'], opts: { heroes?: string[]; night?: boolean; rules?: number } = {}): { s: GameState; id: number } {
  let s = game(opts.heroes, 7, opts.rules);
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  s.players[id].hand = hand;
  if (opts.night) {
    s.time = 'night';
    s.players[id].blackTokens = 1;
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
const give = (s: GameState, id: number, ...skills: string[]): void => {
  s.players[id].skills.push(...skills.map((k) => ({ id: k, flipped: false, usedThisTurn: false })));
};
const skill = (id: string, ops?: (ops: Op[]) => boolean) => (a: Action) => a.type === 'useSkill' && a.skill === id && (!ops || ops(a.ops));
const card = (s: GameState, cardId: string, mode: string, ops?: (ops: Op[]) => boolean) => (a: Action) =>
  a.type === 'playCard' && a.mode === mode && s.players[currentPlayerId(s)!].hand[a.handIndex] === cardId && (!ops || ops(a.ops));
const hasOp = (name: Op['op']) => (ops: Op[]) => ops.some((o) => o.op === name);
const noOp = (name: Op['op']) => (ops: Op[]) => !ops.some((o) => o.op === name);
/** End the phase; a fight already won (no enemy left standing ends it at once) is left as it is. */
const endPhase = (s: GameState): GameState => (s.combat ? applyAction(s, { type: 'endPhase' }).state : s);
/** On to a phase of the fight; blows on the way fall on the hero. */
const skipTo = (s: GameState, phase: string): GameState => {
  while (s.combat && s.combat.phase !== phase) s = s.combat.phase === 'damage' ? applyAction(s, { type: 'assignDamage', to: -1 }).state : endPhase(s);
  return s;
};
const unit = (id: string, more: object = {}) => ({ id, spent: false, wounds: 0, damaged: false, ...more });
const crystals = (p: Player, n = 1): void => { p.crystals = { red: n, blue: n, green: n, white: n }; };

function fight(s: GameState, ...enemies: string[]): GameState {
  s.hexes['1,0'].enemy = enemies[0];
  s.hexes['1,0'].rampaging = 'orc';
  s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
  for (const enemyId of enemies.slice(1)) s.combat!.enemies.push({ ...s.combat!.enemies[0], enemyId, hexKey: null });
  return s;
}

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

describe('rules 3: nothing is partly in', () => {
  it('no card, Unit ability or Skill is left with a part that does nothing', () => {
    const unbuilt = (x: unknown): boolean => JSON.stringify(x).includes('"unimplemented"');
    expect(Object.values(CARDS).filter((c) => c.id !== 'wound' && unbuilt(c)).map((c) => c.id)).toEqual([]);
    expect(Object.entries(UNIT_ABILITIES).filter(([, a]) => unbuilt(a)).map(([id]) => id)).toEqual([]);
    expect(SKILLS.filter((k) => !SKILL_EFFECTS[k.id] || unbuilt(SKILL_EFFECTS[k.id])).map((k) => k.id)).toEqual([]);
    const source = readFileSync(new URL('../src/engine/playable.ts', import.meta.url), 'utf8');
    expect(source.match(/\/\/ PARTIAL/g)).toBeNull();
  });

  it('a rules 2 game kept in the browser is filled in and plays on, with the cards as they were', () => {
    // A rules 2 game kept in the browser by the page before this one lacks what rules 3 added; it is filled in and plays on.
    const kept = structuredClone(game(['Krang', 'Wolfhawk'], 5, 2)) as any;
    delete kept.center.howl;
    for (const p of kept.players) for (const k of ['endless', 'tempo', 'spentCrystals', 'agility', 'learning', 'healFame']) delete p[k];
    let back = upgrade(kept);
    expect([back.rules, back.center.howl, back.players[0].endless, back.players[1].spentCrystals.red]).toEqual([2, null, [], 0]);
    for (let k = 0; k < 60 && back.phase !== 'gameOver'; k++) back = applyAction(back, legalActions(back)[k % 2 ? 0 : legalActions(back).length - 1]).state;
    // Under rules 2 Agility is Move and nothing more; under rules 3 it carries its second clause.
    const old = turn(['agility'], { rules: 2 });
    expect((find(old.s, card(old.s, 'agility', 'basic')) as any).ops).toEqual([{ op: 'move', n: 2 }]);
    const now = turn(['agility']);
    expect((find(now.s, card(now.s, 'agility', 'basic')) as any).ops).toEqual([{ op: 'move', n: 2 }, { op: 'agility', ranged: false }]);
  }, 120000);
});

describe('rules 3: Advanced Actions', () => {
  it('Blood Ritual\'s three tokens may be gold or black', () => {
    const { s, id } = turn(['blood-ritual']);
    crystals(s.players[id]);
    const dark = act(s, card(s, 'blood-ritual', 'strong', (ops) => ops.filter((o) => o.op === 'specialToken').length === 2));
    expect(dark.players[id].goldTokens + dark.players[id].blackTokens).toBe(2);
  });

  it('Steady Tempo goes back under the deck, or on top of it, at end of turn', () => {
    let { s, id } = turn(['steady-tempo', 'march']);
    crystals(s.players[id]);
    const under = pass(act(s, card(s, 'steady-tempo', 'basic', hasOp('tempo'))));
    expect(under.players[id].deck[0]).toBe('steady-tempo');
    expect(under.players[id].discard).not.toContain('steady-tempo');
    const kept = pass(act(s, card(s, 'steady-tempo', 'basic', noOp('tempo'))));
    expect(kept.players[id].discard).toContain('steady-tempo');
    // The strong effect puts it on top: it is the first card drawn.
    const top = pass(act(s, card(s, 'steady-tempo', 'strong', hasOp('tempo'))));
    expect(top.players[id].hand).toContain('steady-tempo');
    // With no deck to go under, it is discarded like any other card.
    s.players[id].deck = [];
    const none = pass(act(s, card(s, 'steady-tempo', 'basic', hasOp('tempo'))));
    expect(none.players[id].discard).toContain('steady-tempo');
  });

  it('Crystal Mastery brings back the crystals spent this turn', () => {
    let { s, id } = turn(['crystal-mastery', 'march', 'promise']);
    s.players[id].crystals = { red: 0, blue: 1, green: 1, white: 1 };
    for (const d of s.source) d.takenBy = 1 - id;
    s = act(s, card(s, 'crystal-mastery', 'strong'));
    s = act(s, card(s, 'march', 'strong'));
    s = act(s, card(s, 'promise', 'strong'));
    expect(s.players[id].crystals).toEqual({ red: 0, blue: 0, green: 0, white: 0 });
    s = pass(s);
    expect(s.players[id].crystals).toEqual({ red: 0, blue: 1, green: 1, white: 1 });
  });

  it('Agility turns Move into Attack in a fight: one for one, or two for one Ranged Attack', () => {
    // Move kept from before the fight becomes Attack, one for one, as the Attack phase begins (Sam, 2026-12-08).
    let { s, id } = turn(['agility', 'march']);
    s = act(s, card(s, 'agility', 'basic'));
    s = act(s, card(s, 'march', 'basic'));
    expect(s.players[id].movePoints).toBe(4);
    s = fight(s, 'prowlers');
    expect(s.combat!.moveLeft).toBe(4);
    expect(has(s, (a) => a.type === 'agility')).toBe(false);
    s = skipTo(s, 'attack');
    expect([s.combat!.points.melee.physical, s.combat!.moveLeft]).toEqual([4, 0]);
    expect(has(s, (a) => a.type === 'agility')).toBe(false);

    // Move gathered in the fight becomes the phase's Attack at once (Sam, 2026-12-08).
    let t = turn(['agility', 'march', 'stamina']);
    crystals(t.s.players[t.id]);
    t.s.players[t.id].movePoints = 3;
    t.s = fight(t.s, 'prowlers');
    // The strong Agility, played in the Ranged & Siege phase: its Move 4 is Ranged Attack 2.
    t.s = act(t.s, card(t.s, 'agility', 'strong'));
    expect([t.s.combat!.points.ranged.physical, t.s.combat!.moveLeft]).toEqual([2, 3]);
    // March's Move 2 is Ranged Attack 1.
    t.s = act(t.s, card(t.s, 'march', 'basic'));
    expect([t.s.combat!.points.ranged.physical, t.s.combat!.moveLeft]).toEqual([3, 3]);
    // The 3 Move kept from before the fight may still be spent, two for one, leaving 1.
    t.s = applyAction(t.s, { type: 'agility', to: 'ranged' }).state;
    expect([t.s.combat!.points.ranged.physical, t.s.combat!.moveLeft]).toEqual([4, 1]);
    // In the Attack phase the point left is Attack, and Stamina's Move 2 is Attack 2.
    t.s = skipTo(t.s, 'attack');
    expect([t.s.combat!.points.melee.physical, t.s.combat!.moveLeft]).toEqual([1, 0]);
    t.s = act(t.s, card(t.s, 'stamina', 'basic'));
    expect([t.s.combat!.points.melee.physical, t.s.combat!.moveLeft]).toEqual([3, 0]);
  });

  it('under the basic Agility, Move gathered in the Ranged & Siege phase waits for the Attack phase', () => {
    const t = turn(['agility', 'march']);
    t.s = act(t.s, card(t.s, 'agility', 'basic'));
    t.s.players[t.id].movePoints = 0;
    t.s = fight(t.s, 'prowlers');
    t.s = act(t.s, card(t.s, 'march', 'basic'));
    expect([t.s.combat!.points.ranged.physical, t.s.combat!.moveLeft]).toEqual([0, 2]);
    t.s = skipTo(t.s, 'attack');
    expect([t.s.combat!.points.melee.physical, t.s.combat!.moveLeft]).toEqual([2, 0]);
  });

  it('Song of Wind crosses lakes for a blue mana', () => {
    let { s, id } = turn(['song-of-wind']);
    s.players[id].crystals = { red: 0, blue: 1, green: 0, white: 1 };
    for (const d of s.source) d.takenBy = 1 - id;
    const dry = act(s, card(s, 'song-of-wind', 'strong', (ops) => ops.filter((o) => o.op === 'pay').length === 1));
    expect(terrainCost(dry, dry.players[id], 'lake')).toBeNull();
    const wet = act(s, card(s, 'song-of-wind', 'strong', (ops) => ops.filter((o) => o.op === 'pay').length === 2));
    expect(terrainCost(wet, wet.players[id], 'lake')).toBe(0);
    expect([wet.players[id].crystals.blue, wet.players[id].movePoints, terrainCost(wet, wet.players[id], 'plains')]).toEqual([0, 2, 0]);
  });

  it('Diplomacy lets Influence block: physical, or Fire or Ice from the strong effect', () => {
    let { s, id } = turn(['diplomacy', 'promise', 'diplomacy']);
    crystals(s.players[id]);
    s = act(s, card(s, 'diplomacy', 'strong', (ops) => ops.some((o) => o.op === 'diplomacy' && o.element === 'ice')));
    s = act(s, card(s, 'promise', 'basic'));
    expect(s.players[id].influencePoints).toBe(6);
    s = skipTo(fight(s, 'fire-mages'), 'block');
    expect(s.combat!.influenceLeft).toBe(6);
    // Played in the Block phase, the card itself blocks.
    const direct = act(s, card(s, 'diplomacy', 'basic'));
    expect(direct.combat!.points.block.physical).toBe(2);
    s = applyAction(s, { type: 'parley' }).state;
    expect([s.combat!.points.block.ice, s.combat!.influenceLeft]).toEqual([6, 0]);
    // Ice Block 6 stops Fire Mages' Fire Attack 6.
    expect(has(s, (a) => a.type === 'block')).toBe(true);
  });

  it('Mana Storm re-rolls the Source and opens three more dice, black and gold as any colour', () => {
    let { s, id } = turn(['mana-storm', 'march', 'rage', 'promise', 'stamina'], { night: true });
    const p = s.players[id];
    p.crystals = { red: 0, blue: 0, green: 0, white: 1 };
    p.blackTokens = 0;
    for (const d of s.source) d.takenBy = null;
    const done = applyAction(s, find(s, card(s, 'mana-storm', 'strong', (ops) => ops[0].op === 'pay' && (ops[0] as any).payment.from === 'crystal')));
    expect(done.irreversible).toBe(true);
    s = done.state;
    expect(s.players[id].extraDice).toBe(3);
    s.source.forEach((d, i) => { d.color = i % 2 ? 'gold' : 'black'; d.takenBy = null; });
    // Night, and only black and gold dice: each still pays for any colour, and four dice may be used in all.
    let used = 0;
    for (const c of ['march', 'promise', 'stamina']) {
      const strong = find(s, card(s, c, 'strong')) as any;
      expect(strong.ops[0].payment.from).toBe('die');
      s = applyAction(s, strong).state;
      used++;
    }
    expect(s.players[id].diceUsed).toBe(used);
    expect(s.source.filter((d) => d.takenBy === id).length).toBe(3);
  });

  it('Learning buys an Advanced Action for Influence, once, wherever the hero stands', () => {
    let { s, id } = turn(['learning', 'promise', 'threaten']);
    crystals(s.players[id]);
    s.offers.advanced = ['fire-bolt', 'ice-bolt', 'path-finding'];
    s = act(s, card(s, 'learning', 'basic'));
    expect(has(s, (a) => a.type === 'buy')).toBe(false);
    s = act(s, card(s, 'promise', 'strong'));
    expect(s.players[id].influencePoints).toBe(6);
    const buys = legalActions(s).filter((a) => a.type === 'buy');
    expect(buys).toEqual([0, 1, 2].map((index) => ({ type: 'buy', item: 'advancedAction', index, learn: true })));
    s = applyAction(s, buys[1]).state;
    expect([s.players[id].discard, s.players[id].influencePoints, s.players[id].interacted]).toEqual([['ice-bolt'], 0, false]);
    s.players[id].influencePoints = 20;
    expect(has(s, (a) => a.type === 'buy')).toBe(false);
    // The strong effect costs 9 and puts the card in hand.
    let t = turn(['learning', 'march']);
    crystals(t.s.players[t.id]);
    t.s.offers.advanced = ['fire-bolt', 'ice-bolt', 'path-finding'];
    t.s = act(t.s, card(t.s, 'learning', 'strong'));
    t.s.players[t.id].influencePoints = 9;
    t.s = applyAction(t.s, { type: 'buy', item: 'advancedAction', index: 0, learn: true }).state;
    expect(t.s.players[t.id].hand).toEqual(['march', 'fire-bolt']);
  });

  it('Ambush adds to the first card that attacks or blocks, whichever comes first', () => {
    // (By rules 6: from rules 7 a card played sideways counts too, in test/rules7.test.ts.)
    let { s, id } = turn(['ambush', 'rage', 'rage', 'determination'], { rules: 6 });
    s = act(s, card(s, 'ambush', 'basic'));
    s = skipTo(fight(s, 'prowlers'), 'block');
    const block = act(s, card(s, 'determination', 'basic', hasOp('block')));
    expect(block.combat!.points.block.physical).toBe(4);
    expect(block.players[id].ambush).toBeNull();
    // A sideways card does not use it up.
    s = act(s, card(s, 'determination', 'sidewaysBlock'));
    expect(s.players[id].ambush).not.toBeNull();
    s = skipTo(s, 'attack');
    s = act(s, card(s, 'rage', 'basic', hasOp('attack')));
    expect(s.combat!.points.melee.physical).toBe(3);
    s = act(s, card(s, 'rage', 'basic', hasOp('attack')));
    expect(s.combat!.points.melee.physical).toBe(5);
  });
});

describe('rules 3: Spells, Artifacts and the Altem Mages', () => {
  it('Chill takes Fire Resistance away as well as the attack', () => {
    let { s, id } = turn(['chill']);
    crystals(s.players[id]);
    s = fight(s, 'fire-mages');
    const cold = act(s, card(s, 'chill', 'basic'));
    expect([cold.combat!.enemies[0].noAttack, enemyResists(cold.combat!.enemies[0])]).toEqual([true, []]);
    // In the Attack phase there is no attack left to stop, but the resistance can still go.
    s = skipTo(s, 'attack');
    const late = act(s, card(s, 'chill', 'basic'));
    expect(enemyResists(late.combat!.enemies[0])).toEqual([]);
  });

  it('Rebirth readies Units worth three levels', () => {
    let { s, id } = turn(['restoration'], { night: true });
    crystals(s.players[id]);
    for (const d of s.source) d.takenBy = 1 - id;
    s.players[id].units = [unit('peasants', { spent: true }), unit('utem-guardsmen', { spent: true }), unit('fire-golems', { spent: true })];
    const ways = legalActions(s).filter(card(s, 'restoration', 'strong')).map((a: any) => a.ops.filter((o: Op) => o.op === 'readyUnit').map((o: any) => o.unit));
    // Levels 1, 2 and 3: the two lesser Units together, or the level III one alone.
    expect(ways.sort()).toEqual([[0, 1], [2]]);
    s = act(s, card(s, 'restoration', 'strong', (ops) => ops.filter((o) => o.op === 'readyUnit').length === 2));
    expect(s.players[id].units.map((u) => u.spent)).toEqual([false, false, true]);
  });

  it('a Ring thrown away gives endless mana of its colour and black, and Fame for each Spell of that colour', () => {
    let { s, id } = turn(['ruby-ring', 'rage', 'threaten', 'fireball', 'fireball'], { night: true });
    const p = s.players[id];
    p.blackTokens = 0;
    for (const d of s.source) d.takenBy = 1 - id;
    expect(has(s, card(s, 'rage', 'strong'))).toBe(false);
    s = act(s, card(s, 'ruby-ring', 'strong'));
    expect(s.players[id].playArea).toEqual([]);
    s = act(s, card(s, 'threaten', 'strong'));
    expect(s.players[id].influencePoints).toBe(5);
    s = fight(s, 'prowlers');
    const fame = s.players[id].fame;
    s = act(s, card(s, 'fireball', 'basic'));
    expect(s.players[id].fame).toBe(fame + 1);
    // Red and black, as often as wanted: Firestorm too.
    s = act(s, card(s, 'fireball', 'strong'));
    expect(s.players[id].fame).toBe(fame + 2);
    expect(s.combat!.points.siege.fire).toBe(8);
    s = skipTo(s, 'attack');
    expect(has(s, card(s, 'rage', 'strong'))).toBe(true);
  });

  it('Horn of Wrath, thrown away, adds up to six to its Siege Attack at the risk of a Wound each', () => {
    let { s, id } = turn(['horn-of-wrath']);
    s = fight(s, 'prowlers');
    const ways = legalActions(s).filter(card(s, 'horn-of-wrath', 'strong')).map((a: any) => a.ops[0].n);
    expect(ways).toEqual([6, 7, 8, 9, 10, 11, 12]);
    const safe = applyAction(s, find(s, card(s, 'horn-of-wrath', 'strong', noOp('rollWounds'))));
    expect([safe.irreversible, safe.state.combat!.points.siege.physical]).toEqual([false, 6]);
    const bold = applyAction(s, find(s, card(s, 'horn-of-wrath', 'strong', (ops) => ops.some((o) => o.op === 'rollWounds' && o.n === 6))));
    expect([bold.irreversible, bold.state.combat!.points.siege.physical]).toEqual([true, 12]);
    expect(bold.state.players[id].hand.filter((c) => c === 'wound').length).toBeLessThanOrEqual(6);
  });

  it('Golden Grail pays Fame for each point of its Healing, or draws a card for each Wound healed', () => {
    let { s, id } = turn(['golden-grail', 'wound']);
    s.players[id].units = [unit('peasants', { wounds: 1 })];
    const fame = s.players[id].fame;
    s = act(s, card(s, 'golden-grail', 'basic'));
    // With a Unit wounded the hero spends the points; each one spent pays its Fame then.
    expect([s.players[id].fame, s.players[id].healPoints]).toEqual([fame, 2]);
    s = applyAction(s, { type: 'healWound' }).state;
    expect([s.players[id].fame, s.players[id].healPoints, s.players[id].hand]).toEqual([fame + 1, 1, []]);
    s = applyAction(s, { type: 'healUnit', unit: 0 }).state;
    expect(s.players[id].fame).toBe(fame + 2);

    let t = turn(['golden-grail', 'wound', 'wound', 'wound']);
    const deck = t.s.players[t.id].deck.length;
    const done = applyAction(t.s, find(t.s, card(t.s, 'golden-grail', 'strong')));
    expect(done.irreversible).toBe(true);
    expect([done.state.players[t.id].hand.length, done.state.players[t.id].deck.length]).toEqual([3, deck - 3]);
    expect(done.state.players[t.id].hand).not.toContain('wound');
  });

  it('the Amulet of the Sun brings day to the night; the Amulet of Darkness brings night to the day', () => {
    let { s, id } = turn(['amulet-of-the-sun', 'march'], { night: true });
    Object.assign(s.hexes['1,0'], { site: 'keep', garrison: [{ enemyId: 'guardsmen', revealed: false }] });
    for (const d of s.source) { d.color = 'gold'; d.takenBy = null; }
    expect(terrainCost(s, s.players[id], 'forest')).toBe(5);
    expect(has(s, card(s, 'march', 'strong'))).toBe(false);
    const done = applyAction(s, find(s, card(s, 'amulet-of-the-sun', 'basic')));
    s = done.state;
    expect(terrainCost(s, s.players[id], 'forest')).toBe(3);
    expect(s.hexes['1,0'].garrison![0].revealed).toBe(true);
    expect(done.irreversible).toBe(true);
    expect(has(s, card(s, 'march', 'strong'))).toBe(true);

    let t = turn(['amulet-of-darkness', 'fireball']);
    crystals(t.s.players[t.id]);
    expect(terrainCost(t.s, t.s.players[t.id], 'desert')).toBe(5);
    t.s = act(t.s, card(t.s, 'amulet-of-darkness', 'basic', (ops) => ops.some((o) => o.op === 'specialToken' && o.color === 'black')));
    expect(terrainCost(t.s, t.s.players[t.id], 'desert')).toBe(3);
    // By day, with black mana in hand: a Spell's strong effect.
    t.s = fight(t.s, 'prowlers');
    expect(has(t.s, card(t.s, 'fireball', 'strong'))).toBe(true);
  });

  it('Altem Mages gain any mana, strengthen their Cold Fire with blue and red, and bend every attack for black', () => {
    let { s, id } = turn([], { night: true });
    const p = s.players[id];
    p.units = [unit('altem-mages')];
    p.crystals = { red: 1, blue: 1, green: 0, white: 0 };
    for (const d of s.source) d.takenBy = 1 - id;
    expect(has(s, (a) => a.type === 'useUnit' && a.ops.filter((o) => o.op === 'specialToken').length === 2)).toBe(true);
    s = fight(s, 'guardsmen');
    const coldFire = () => legalActions(s).filter((a) => a.type === 'useUnit' && a.ability === 1).map((a: any) => `${a.ops.filter((o: Op) => o.op === 'pay').length} ${a.ops.find((o: Op) => o.op === 'attack' || o.op === 'block')?.n}`);
    s = skipTo(s, 'attack');
    expect(coldFire().sort()).toEqual(['0 5', '1 7', '1 7', '2 9']);
    // Guardsmen are fortified: in the Ranged phase only Siege reaches them, unless every attack counts as Siege.
    let r = turn([], { night: true });
    r.s.players[r.id].units = [unit('altem-mages')];
    r.s = fight(r.s, 'guardsmen');
    r.s.combat!.points.ranged.physical = 7;
    expect(has(r.s, (a) => a.type === 'attack')).toBe(false);
    r.s = act(r.s, (a) => a.type === 'useUnit' && a.ability === 2 && a.ops.some((o) => o.op === 'attacksBecome' && o.what === 'siege'));
    expect(has(r.s, (a) => a.type === 'attack')).toBe(true);
    expect(r.s.players[r.id].blackTokens).toBe(0);
    // Golems resist physical attacks: as Cold Fire, 5 points are enough for their Armor 5.
    let g = turn([], { night: true });
    g.s.players[g.id].units = [unit('altem-mages')];
    g.s = skipTo(fight(g.s, 'golems'), 'attack');
    g.s.combat!.points.melee.physical = 5;
    expect(has(g.s, (a) => a.type === 'attack')).toBe(false);
    g.s = act(g.s, (a) => a.type === 'useUnit' && a.ability === 2 && a.ops.some((o) => o.op === 'attacksBecome' && o.what === 'coldFire'));
    expect(has(g.s, (a) => a.type === 'attack')).toBe(true);
  });
});

describe('rules 3: Skills', () => {
  it('Hawk Eyes makes exploring cheaper at night and sees garrisons from two spaces by day', () => {
    let { s, id } = turn();
    const far = Object.values(s.hexes).find((h) => (Math.abs(h.q) + Math.abs(h.r) + Math.abs(h.q + h.r)) / 2 === 2)!;
    Object.assign(far, { site: 'keep', garrison: [{ enemyId: 'guardsmen', revealed: false }] });
    const before = act(s, card(s, 'march', 'sidewaysMove'));
    expect(far.garrison).toBeDefined();
    expect(before.hexes[`${far.q},${far.r}`].garrison![0].revealed).toBe(false);
    give(s, id, 'wolfhawk-hawk-eyes');
    const seen = act(s, card(s, 'march', 'sidewaysMove'));
    expect(seen.hexes[`${far.q},${far.r}`].garrison![0].revealed).toBe(true);
    s.players[id].movePoints = 1;
    expect(has(s, (a) => a.type === 'explore')).toBe(false);
    s.time = 'night';
    const explores = legalActions(s).filter((a) => a.type === 'explore');
    if (s.tileStack.length && explores.length) expect(applyAction(s, explores[0]).state.players[id].movePoints).toBe(0);
    else { s.players[id].movePoints = 2; expect(legalActions(s).some((a) => a.type === 'explore')).toBe(s.tileStack.length > 0 && legalActions({ ...s, time: 'day' } as GameState).some((a) => a.type === 'explore')); }
  });

  it('Feral Allies makes exploring cost 1 less', () => {
    const { s, id } = turn();
    s.players[id].movePoints = 2;
    const explore = legalActions(s).find((a) => a.type === 'explore');
    if (!explore) return;
    expect(applyAction(s, explore).state.players[id].movePoints).toBe(0);
    give(s, id, 'braevalar-feral-allies');
    expect(applyAction(s, explore).state.players[id].movePoints).toBe(1);
  });

  it('Wolf\'s Howl counts empty Command tokens, and weakens the others\' Units until its owner plays again', () => {
    let { s, id } = turn(['march', 'rage']);
    give(s, id, 'wolfhawk-wolf-s-howl');
    s.players[id].level = 5;
    s.players[id].units = [unit('peasants')];
    s = act(s, skill('wolfhawk-wolf-s-howl'));
    // Three Command tokens at level 5, one Unit: 4 + 2.
    expect((find(s, card(s, 'march', 'sidewaysMove')) as any).ops[0].n).toBe(6);
    expect(s.center.howl).toBe(id);
    s = pass(s);
    const other = currentPlayerId(s)!;
    s.players[other].units = [unit('peasants')];
    s.players[other].q = 0; s.players[other].r = 0;
    s = skipTo(fight(s, 'prowlers'), 'block');
    expect((find(s, (a) => a.type === 'useUnit' && a.ops.some((o) => o.op === 'block')) as any).ops[0].n).toBe(1);
    s = pass(s);
    expect(currentPlayerId(s)).toBe(id);
    expect(s.center.howl).toBeNull();
  });

  it('Battle Frenzy can be turned for Attack 4, and comes back after a turn of rest', () => {
    let { s, id } = turn(['march', 'rage']);
    give(s, id, 'krang-battle-frenzy');
    s = skipTo(fight(s, 'prowlers'), 'attack');
    expect(legalActions(s).filter(skill('krang-battle-frenzy')).map((a: any) => a.ops[0].n)).toEqual([2, 4]);
    s = act(s, skill('krang-battle-frenzy', hasOp('flip')));
    expect([s.combat!.points.melee.physical, s.players[id].skills[0].flipped]).toEqual([4, true]);
    s = pass(pass(s));
    expect(currentPlayerId(s)).toBe(id);
    expect(s.players[id].skills[0].flipped).toBe(true);
    s.players[id].hand = ['march', 'rage'];
    s = act(s, (a) => a.type === 'rest');
    expect(s.players[id].skills[0].flipped).toBe(false);
  });

  it('Shamanic Ritual is turned back as the turn\'s action; Arcane Disguise hides a bad Reputation and is turned back for green mana', () => {
    let { s, id } = turn(['march', 'rage']);
    give(s, id, 'krang-shamanic-ritual', 'krang-arcane-disguise');
    s = act(s, skill('krang-shamanic-ritual'));
    expect(s.players[id].skills[0].flipped).toBe(true);
    expect(has(s, skill('krang-shamanic-ritual'))).toBe(false);
    s = pass(pass(s));
    s.players[id].hand = ['march', 'rage'];
    s = act(s, skill('krang-shamanic-ritual', hasOp('unflip')));
    expect([s.players[id].skills[0].flipped, s.players[id].actionDone]).toEqual([false, true]);

    let t = turn(['promise']);
    give(t.s, t.id, 'krang-arcane-disguise');
    Object.assign(t.s.hexes['1,0'], { site: 'village' });
    Object.assign(t.s.players[t.id], { q: 1, r: 0, reputation: -7, influencePoints: 4 });
    t.s.offers.units = ['peasants'];
    // At the bottom of the Reputation track nobody will deal with the hero.
    expect(has(t.s, (a) => a.type === 'recruit')).toBe(false);
    t.s = act(t.s, skill('krang-arcane-disguise', hasOp('ignoreReputation')));
    expect(has(t.s, (a) => a.type === 'recruit')).toBe(true);
    expect(t.s.players[t.id].skills[0].flipped).toBe(true);
    t.s = pass(pass(t.s));
    expect(t.s.players[t.id].skills[0].flipped).toBe(true);
    for (const d of t.s.source) d.takenBy = 1 - t.id;
    expect(has(t.s, skill('krang-arcane-disguise'))).toBe(false);
    t.s.players[t.id].crystals.green = 1;
    t.s = act(t.s, skill('krang-arcane-disguise', hasOp('unflip')));
    expect([t.s.players[t.id].skills[0].flipped, t.s.players[t.id].crystals.green]).toEqual([false, 0]);
  });

  it('Beguile is worth 3, 2 at a fortified site and 4 in a magical glade', () => {
    const worth = (site?: object) => {
      const { s, id } = turn();
      give(s, id, 'braevalar-beguile');
      if (site) { Object.assign(s.hexes['1,0'], site); Object.assign(s.players[id], { q: 1, r: 0 }); }
      return (find(s, skill('braevalar-beguile')) as any).ops[0].n;
    };
    expect([worth(), worth({ site: 'keep', owner: 0 }), worth({ site: 'keep', owner: 1 }), worth({ site: 'glade' })]).toEqual([3, 2, 2, 4]);
  });

  it('Forked Lightning strikes up to three enemies for 1 each', () => {
    let { s, id } = turn();
    give(s, id, 'braevalar-forked-lightning');
    s = fight(s, 'prowlers', 'wolf-riders', 'high-dragon', 'guardsmen', 'ironclads');
    // The High Dragon resists Cold Fire; Guardsmen are fortified, out of reach in the Ranged phase.
    const ways = legalActions(s).filter(skill('braevalar-forked-lightning')).map((a: any) => a.ops.map((o: any) => o.target));
    expect(ways).toEqual([[0, 1, 4]]);
    s = act(s, skill('braevalar-forked-lightning'));
    expect(s.combat!.enemies.map(enemyArmor)).toEqual([2, 3, 9, 7, 2]);
  });

  it('Secret Ways climbs mountains for 5, and crosses lakes for 2 with a blue mana', () => {
    let { s, id } = turn();
    expect(terrainCost(s, s.players[id], 'mountain')).toBeNull();
    give(s, id, 'braevalar-secret-ways');
    expect(terrainCost(s, s.players[id], 'mountain')).toBe(5);
    s.players[id].crystals.blue = 1;
    for (const d of s.source) d.takenBy = 1 - id;
    const plain = act(s, skill('braevalar-secret-ways', noOp('pay')));
    expect([plain.players[id].movePoints, terrainCost(plain, plain.players[id], 'lake')]).toEqual([1, null]);
    const wet = act(s, skill('braevalar-secret-ways', hasOp('pay')));
    expect([wet.players[id].movePoints, terrainCost(wet, wet.players[id], 'lake'), wet.players[id].crystals.blue]).toEqual([1, 2, 0]);
  });
});

describe('rules 3: whole games', () => {
  it('random play with every card and Skill of the game never breaks the rules', () => {
    const cards = Object.keys(CARDS).filter((c) => c !== 'wound');
    for (const [seed, heroes] of [[31, ['Krang', 'Wolfhawk']], [32, ['Braevalar', 'Norowas', 'Arythea']], [33, ['Goldyx', 'Tovak']], [34, ['Wolfhawk', 'Krang', 'Braevalar', 'Goldyx']]] as const) {
      let s = game([...heroes], seed);
      const rng = new Rng({ rngState: seed * 7919 });
      s.players.forEach((p) => {
        const own = SKILLS.filter((k) => (seed % 2 ? k.hero === p.hero : ['Krang', 'Wolfhawk', 'Braevalar'].includes(k.hero))).map((k) => k.id);
        for (const k of rng.shuffle(own).slice(0, 8)) p.skills.push({ id: k, flipped: false, usedThisTurn: false, ...(k === 'krang-master-of-chaos' ? { chaos: 'red' as const } : {}) });
        p.skillDeck = p.skillDeck.filter((k) => !p.skills.some((x) => x.id === k));
        p.deck.push(...rng.shuffle([...cards]).slice(0, 14));
        rng.shuffle(p.deck);
        p.crystals = { red: 3, blue: 3, green: 3, white: 3 };
        p.units.push({ id: rng.pick(['peasants', 'altem-mages', 'herbalists']), spent: false, wounds: 0, damaged: false });
      });
      for (let k = 0; k < 1800 && s.phase !== 'gameOver'; k++) {
        const legal = legalActions(s);
        expect(legal.length).toBeGreaterThan(0);
        const busy = legal.filter((a) => a.type !== 'endTurn' && a.type !== 'announceEndOfRound' && a.type !== 'rest');
        const pool = busy.length && rng.next() < 0.85 ? busy : legal;
        s = applyAction(s, pool[rng.int(pool.length)]).state;
      }
      for (const p of s.players) {
        expect(Number.isFinite(p.fame)).toBe(true);
        for (const color of ['red', 'blue', 'green', 'white'] as const) {
          expect(p.crystals[color]).toBeGreaterThanOrEqual(0);
          expect(p.crystals[color]).toBeLessThanOrEqual(3);
          expect(p.tokens[color]).toBeGreaterThanOrEqual(0);
        }
        expect(p.blackTokens).toBeGreaterThanOrEqual(0);
      }
    }
  }, 300000);
});
