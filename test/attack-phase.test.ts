import { describe, expect, it } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, pastActions, type Action, type GameState, type Op } from '../src/engine';
import { carriedNotes } from '../src/ui/carried';
import { phaseWhy } from '../src/ui/options';
import { cardOf } from '../src/engine/state';

// Sam, 2026-12-31: "cards like burning shield should be allowed to be played during the attack phase, do a sweep thru
// cards with similar issues and fix". Every card, Skill and Unit was tried in every phase of a fight against its text:
// - an effect that stops an attack and also takes Armor (Lethal Chill, Amotep Freezers) works on for the Armor alone;
// - the Amulets give their mana in a fight whatever the time of day;
// - under Diplomacy, Influence played in the Block phase is Block;
// - a card's Move can be used in a fight wherever plain Move can, whatever else the card does for a walk;
// - Attack that joins the points by itself (Burning Shield's after its block, Dueling's) says where it comes from.
type Phase = 'ranged' | 'block' | 'damage' | 'attack';
interface Set { hand: string[]; units?: string[]; skills?: string[]; night?: boolean; enemies?: string[]; tweak?: (s: GameState) => void }
const me = (s: GameState) => s.players[currentPlayerId(s)!];
function fight(o: Set): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  if (o.night) s.time = 'night';
  const p = me(s);
  p.hand = [...o.hand];
  p.skills = (o.skills ?? []).map((id) => ({ id, flipped: false, usedThisTurn: false }));
  p.units = (o.units ?? []).map((id) => ({ id, spent: false, wounds: 0, damaged: false }));
  p.crystals = { red: 3, blue: 3, green: 3, white: 3 };
  if (o.night) p.blackTokens = 2;
  const [first, ...more] = o.enemies ?? ['prowlers'];
  s.hexes['1,0'].enemy = first;
  s.hexes['1,0'].rampaging = 'orc';
  o.tweak?.(s);
  s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
  for (const enemyId of more) s.combat!.enemies.push({ ...structuredClone(s.combat!.enemies[0]), enemyId, hexKey: null });
  return s;
}
const to = (s: GameState, phase: Phase): GameState => {
  while (s.combat && s.combat.phase !== phase) s = applyAction(s, s.combat.phase === 'damage' ? { type: 'assignDamage', to: -1 } : { type: 'endPhase' }).state;
  return s;
};
const plays = (s: GameState, card: string, mode = 'basic') => legalActions(s).filter((a): a is Extract<Action, { type: 'playCard' }> => a.type === 'playCard' && a.mode === mode && me(s).hand[a.handIndex] === card);
const gains = (ops: Op[]): Op[] => ops.filter((o) => o.op !== 'pay');
const play = (s: GameState, card: string, mode = 'basic', which: (ops: Op[]) => boolean = () => true): GameState => applyAction(s, plays(s, card, mode).find((a) => which(a.ops))!).state;

describe('what can be used in each phase of a fight', () => {
  it('Lethal Chill takes Armor in the Attack phase, with no attack left to stop', () => {
    const s = to(fight({ hand: ['chill'], night: true, enemies: ['ironclads'] }), 'attack');
    expect(gains(plays(s, 'chill', 'strong')[0].ops)).toEqual([{ op: 'enemy', target: 0, armor: -4 }]);
    // Ice Resistance shrugs it off then as ever, and Whirlwind, which only stops an attack, has nothing to do.
    expect(plays(to(fight({ hand: ['chill'], night: true, enemies: ['ice-golems'] }), 'attack'), 'chill', 'strong')).toEqual([]);
    expect(plays(to(fight({ hand: ['whirlwind'] }), 'attack'), 'whirlwind')).toEqual([]);
  });

  it('and before that it does both, or takes Armor alone from an enemy blocked already', () => {
    const s = to(fight({ hand: ['chill'], night: true, enemies: ['ironclads', 'prowlers'] }), 'block');
    s.combat!.enemies[1].blocked = true;
    const ways = plays(s, 'chill', 'strong').map((a) => JSON.stringify(gains(a.ops)));
    expect(new Set(ways)).toEqual(new Set([
      JSON.stringify([{ op: 'enemy', target: 0, noAttack: true, armor: -4 }]), JSON.stringify([{ op: 'enemy', target: 1, armor: -4 }]),
    ]));
  });

  it('Amotep Freezers do the same', () => {
    const s = to(fight({ hand: ['march'], units: ['amotep-freezers'], enemies: ['ironclads'] }), 'attack');
    const use = legalActions(s).find((a) => a.type === 'useUnit' && a.ability === 1) as Extract<Action, { type: 'useUnit' }>;
    expect(gains(use.ops)).toEqual([{ op: 'enemy', target: 0, armor: -3 }]);
  });

  it('the Amulets give their mana in every phase, by day and at night', () => {
    for (const night of [false, true]) for (const card of ['amulet-of-the-sun', 'amulet-of-darkness']) for (const phase of ['ranged', 'block', 'attack'] as const) {
      expect(plays(to(fight({ hand: [card], night }), phase), card).length, `${card} ${night ? 'night' : 'day'} ${phase}`).toBeGreaterThan(0);
    }
    const s = play(fight({ hand: ['amulet-of-the-sun', 'swift-bolt'], night: true }), 'amulet-of-the-sun');
    expect(me(s).goldTokens).toBe(1);
    expect(me(s).goldAnytime).toBe(true);
  });

  it('under Diplomacy, Influence played in the Block phase is Block of its kind', () => {
    let s = to(fight({ hand: ['diplomacy', 'promise', 'threaten'], enemies: ['ironclads'] }), 'block');
    expect(plays(s, 'promise')).toEqual([]);
    s = play(s, 'diplomacy', 'strong', (ops) => ops.some((o) => o.op === 'block' && o.element === 'ice'));
    s = play(s, 'promise');
    s = play(s, 'threaten', 'strong');
    expect(s.combat!.points.block).toEqual({ physical: 0, fire: 0, ice: 4 + 2 + 5, coldFire: 0 });
    // In no other phase.
    expect(plays(to(fight({ hand: ['promise'], tweak: (x) => { me(x).diplomacy = 'physical'; } }), 'attack'), 'promise')).toEqual([]);
  });

  it('a record from before still plays Diplomacy as it stood', () => {
    const s = to(fight({ hand: ['diplomacy', 'promise'] }), 'block');
    const old = pastActions(s).find((a) => a.type === 'playCard' && a.mode === 'basic' && a.ops.length === 1 && a.ops[0].op === 'block')!;
    const after = applyAction(s, old).state;
    expect(after.combat!.points.block.physical).toBe(2);
    expect(me(after).diplomacy).toBeNull();
  });

  it('Move that comes with help for a walk slows a Cumbersome enemy like any other Move', () => {
    for (const card of ['frost-bridge', 'song-of-wind', 'path-finding', 'tirelessness', 'savage-harvesting', 'druidic-paths', 'agility']) {
      const s = to(fight({ hand: [card] }), 'block');
      expect(plays(s, card), card).toEqual([]);
      s.combat!.enemies[0].extraAbilities.push('cumbersome');
      const after = applyAction(s, plays(s, card)[0]).state;
      expect(me(after).movePoints, card).toBe(2);
      expect(me(after).terrain, card).toEqual(me(s).terrain);
    }
    const s = to(fight({ hand: ['march'], units: ['foresters'], skills: ['norowas-forward-march'] }), 'block');
    s.combat!.enemies[0].extraAbilities.push('cumbersome');
    expect(legalActions(s).some((a) => a.type === 'useUnit' && a.ability === 0)).toBe(true);
    expect(legalActions(s).some((a) => a.type === 'useSkill')).toBe(true);
  });

  it('and under Agility it is Attack in the Attack phase; a card that heals stays out of a fight', () => {
    const s = to(fight({ hand: ['frost-bridge', 'refreshing-walk', 'regeneration'], tweak: (x) => { me(x).agility = { ranged: false }; } }), 'attack');
    expect(plays(s, 'frost-bridge')[0].ops).toEqual([{ op: 'attack', n: 2, kind: 'melee', element: 'physical' }]);
    expect(plays(s, 'refreshing-walk')).toEqual([]);
    expect(plays(s, 'regeneration')).toEqual([]);
  });
});

describe('Attack that comes by itself says where it is from', () => {
  it('Burning Shield: before the block, after it, and in the Attack phase', () => {
    let s = play(to(fight({ hand: ['burning-shield', 'march'], enemies: ['prowlers', 'ironclads'] }), 'block'), 'burning-shield');
    expect(carriedNotes(s)).toEqual(['Burning Shield: block an enemy with this Block and you also get Fire Attack 4 in the Attack phase.']);
    s = applyAction(s, { type: 'block', target: 0 }).state;
    expect(carriedNotes(s)).toEqual(['Burning Shield gives you Fire Attack 4 in the Attack phase.']);
    s = to(s, 'attack');
    expect(s.combat!.points.melee.fire).toBe(4);
    expect(carriedNotes(s)).toEqual(['Fire Attack 4 of this comes from Burning Shield.']);
    // Spent with everything else gathered.
    s = applyAction(s, { type: 'attack', targets: [0] }).state;
    expect(s.combat ? carriedNotes(s) : []).toEqual([]);
  });

  it('Burning Shield can be played from the hand in the Attack phase, with no block before it', () => {
    const s = play(to(fight({ hand: ['burning-shield'], enemies: ['ironclads'] }), 'attack'), 'burning-shield');
    expect(s.combat!.points.melee.fire).toBe(4);
    expect(carriedNotes(s)).toEqual([]);
    // Not in the Ranged & Siege phase, and in the Block phase it is the Block as ever.
    expect(plays(fight({ hand: ['burning-shield'] }), 'burning-shield')).toEqual([]);
    expect(new Set(plays(to(fight({ hand: ['burning-shield'] }), 'block'), 'burning-shield').map((a) => JSON.stringify(gains(a.ops)))).size).toBe(1);
  });

  it('nothing is said, or given, when no enemy was blocked with it', () => {
    const s = to(play(to(fight({ hand: ['burning-shield'], enemies: ['ironclads'] }), 'block'), 'burning-shield'), 'attack');
    expect(s.combat!.points.melee.fire).toBe(0);
    expect(carriedNotes(s)).toEqual([]);
  });

  it('Exploding Shield says what the block will do, and Dueling what it brings', () => {
    let s = play(to(fight({ hand: ['burning-shield'], night: true }), 'block'), 'burning-shield', 'strong');
    expect(carriedNotes(s)).toEqual(['Exploding Shield: the enemy you block with this Block is destroyed.']);
    s = to(fight({ hand: ['march'], skills: ['wolfhawk-dueling'] }), 'block');
    s = applyAction(s, legalActions(s).find((a) => a.type === 'useSkill')!).state;
    expect(carriedNotes(s)).toEqual(['Dueling gives you Attack 1 in the Attack phase, for Prowlers.']);
    expect(carriedNotes(to(s, 'attack'))).toEqual(['Attack 1 of this comes from Dueling.']);
  });

  it('a half closed for its phase says so', () => {
    const s = to(fight({ hand: ['burning-shield', 'fireball'] }), 'attack');
    expect(phaseWhy(cardOf(s, 'determination').strong, s, me(s))).toBe('Only in the Block phase');
    const b = to(fight({ hand: ['fireball'] }), 'block');
    expect(phaseWhy(cardOf(b, 'fireball').basic, b, me(b))).toBe('Only in the Ranged & Siege or Attack phase');
    expect(phaseWhy(cardOf(s, 'fireball').basic, s, me(s))).toBe('');
  });
});
