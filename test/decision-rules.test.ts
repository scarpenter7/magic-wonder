import { describe, expect, it } from 'vitest';
import { Game, applyAction, asPast, createGame, currentPlayerId, flightReach, legalActions, pastActions, type Action, type GameState, type Op, type Player } from '../src/engine';
import { canon } from '../src/net/protocol';
import { resolve } from '../src/net/session';

// The cards whose decisions Sam settled on 2026-12-30: Sword of Justice ("boost sideways cards for attack from +1 to +3"),
// Maximal Effect ("one at a time", in current games too), Mana Meltdown (usable in a fight), and the cards of the map,
// which are not to be played with nowhere to land. Games already played hold these plays in their old form.

type Play = Extract<Action, { type: 'playCard' }>;
const plays = (s: GameState, card: string, mode?: string, from = legalActions(s)): Play[] => from.filter((a): a is Play => a.type === 'playCard' && s.players[currentPlayerId(s)!].hand[a.handIndex] === card && (!mode || a.mode === mode));
const has = (a: Action, op: Op['op']): boolean => 'ops' in a && a.ops.some((o) => o.op === op);

function at(phase: 'ranged' | 'block' | 'attack' | null, tweak: (p: Player, s: GameState) => void, players = 2): GameState {
  let s = createGame({ seed: 7, players: ['Tovak', 'Goldyx', 'Arythea'].slice(0, players).map((hero, i) => ({ name: `P${i}`, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.time = 'day';
  s.turnIndex = s.turnOrder.indexOf(0);
  Object.assign(s.players[0], { hand: ['march'], deck: ['stamina', 'promise', 'march', 'stamina'], discard: [], units: [], skills: [], crystals: { red: 1, blue: 1, green: 1, white: 1 } });
  s.source.forEach((d) => { d.takenBy = 1; });
  tweak(s.players[0], s);
  if (!phase) return s;
  Object.assign(s.hexes['1,0'], { enemy: 'prowlers', rampaging: 'orc' });
  s = structuredClone(applyAction(s, { type: 'challenge', targets: ['1,0'] }).state);
  s.combat!.phase = phase;
  return s;
}
const run = (s: GameState, a: Action | undefined): GameState => { expect(a).toBeTruthy(); return applyAction(s, a!).state; };

describe('Sword of Justice, basic', () => {
  const start = (hand: string[], tweak: (p: Player) => void = () => undefined): GameState => at('attack', (p) => { p.hand = ['sword-of-justice', ...hand]; tweak(p); });

  it('asks nothing, and each card played sideways in the Attack phase is an Attack 3', () => {
    const s = start(['march', 'rage', 'wound']);
    expect(plays(s, 'sword-of-justice', 'basic').length).toBe(1);
    let b = run(s, plays(s, 'sword-of-justice', 'basic')[0]);
    expect(b.players[0].hand).toEqual(['march', 'rage', 'wound']);
    b = run(b, plays(b, 'march', 'sidewaysAttack')[0]);
    b = run(b, plays(b, 'rage', 'sidewaysAttack')[0]);
    expect(b.combat!.points.melee.physical).toBe(6);
    // Wounds cannot be used for it.
    expect(plays(b, 'wound')).toEqual([]);
  });

  it('is not added to by a Skill for sideways cards, and does not use one up', () => {
    const s = start(['march', 'rage'], (p) => { p.sidewaysBoost = { value: 2 }; });
    let b = run(s, plays(s, 'sword-of-justice', 'basic')[0]);
    b = run(b, plays(b, 'march', 'sidewaysAttack')[0]);
    expect(b.combat!.points.melee.physical).toBe(3);
    expect(b.players[0].sidewaysBoost).toEqual({ value: 2 });
  });

  it('is over with the fight', () => {
    let s = start(['march', 'rage', 'stamina']);
    s = run(s, plays(s, 'sword-of-justice', 'basic')[0]);
    for (const c of ['march', 'rage']) s = run(s, plays(s, c, 'sidewaysAttack')[0]);
    s = run(s, legalActions(s).find((a) => a.type === 'attack'));
    for (let i = 0; i < 4 && s.combat; i++) s = run(s, legalActions(s).find((a) => a.type === 'endPhase'));
    expect(s.combat).toBeNull();
    expect(s.players[0].swordSide).toBeUndefined();
  });

  it('is still understood in its old form in the record of a game begun before', () => {
    const s = start(['march', 'rage']);
    const old = plays(s, 'sword-of-justice', 'basic', pastActions(s)).filter((a) => has(a, 'discard'));
    expect(old.length).toBeGreaterThan(0);
    const both = old.find((a) => a.ops.filter((o) => o.op === 'discard').length === 2)!;
    expect(run(s, both).combat!.points.melee.physical).toBe(6);
    const g = new Game(s);
    expect(resolve(g, canon(both))).toBeNull();
    expect(resolve(g, canon(both), true)).toEqual(both);
  });
});

describe('Maximal Effect', () => {
  it('throws a card with a choice away and asks one time after another, each settled before the next', () => {
    let s = at(null, (p) => { p.hand = ['maximal-effect', 'tranquility', 'wound', 'march']; });
    const first = plays(s, 'maximal-effect', 'basic').filter((a) => a.ops.some((o) => o.op === 'heal' || o.op === 'draw'));
    expect(first.length).toBe(2);
    s = run(s, first.find((a) => has(a, 'draw')));
    expect(s.players[0].again).toMatchObject({ card: 'tranquility', left: 2 });
    // Nothing else can be done until all three are answered.
    for (let left = 2; left > 0; left--) {
      expect(legalActions(s).every((a) => a.type === 'again')).toBe(true);
      const hand = s.players[0].hand.length;
      s = run(s, legalActions(s).find((a) => has(a, 'draw')));
      expect(s.players[0].hand.length).toBe(hand + 1);
    }
    expect(s.players[0].again).toBeUndefined();
    expect(s.players[0].discard).not.toContain('tranquility');
  });

  it('is read in its old form, all three at once, from a game begun before', () => {
    const s = at(null, (p) => { p.hand = ['maximal-effect', 'tranquility', 'wound']; });
    const old = plays(s, 'maximal-effect', 'basic', pastActions(s)).filter((a) => a.ops.filter((o) => o.op === 'draw').length === 3);
    expect(old.length).toBe(1);
    expect(resolve(new Game(s), canon(old[0]), true)).toEqual(old[0]);
    const b = run(s, old[0]);
    expect(b.players[0].again).toBeUndefined();
    expect(b.players[0].hand.length).toBe(4);
  });

  it('is weighed whole by computer heroes, which is no longer a way to play it', () => {
    const s = at(null, (p) => { p.hand = ['maximal-effect', 'tranquility', 'wound']; });
    expect(asPast('repeats', () => plays(s, 'maximal-effect', 'basic').some((a) => a.ops.filter((o) => o.op === 'draw').length === 3))).toBe(true);
    expect(plays(s, 'maximal-effect', 'basic').some((a) => a.ops.filter((o) => o.op === 'draw').length === 3)).toBe(false);
  });
});

describe('cards of the map', () => {
  it('Wings of Wind waits for Move to fly with, and is offered once there is some', () => {
    const dry = at(null, (p) => { p.hand = ['wings-of-wind', 'march']; p.movePoints = 0; });
    expect(plays(dry, 'wings-of-wind', 'basic')).toEqual([]);
    const s = at(null, (p) => { p.hand = ['wings-of-wind', 'march']; p.movePoints = 3; });
    expect(plays(s, 'wings-of-wind', 'basic').length).toBeGreaterThan(0);
    const b = run(s, plays(s, 'wings-of-wind', 'basic')[0]);
    expect(b.players[0].flight).toBeTruthy();
    const reach = flightReach(s, s.players[0], { max: 5, cost: 'perSpace' } as never);
    expect(reach.size).toBeGreaterThan(0);
    // An older game may hold it played with nothing to fly with.
    expect(plays(dry, 'wings-of-wind', 'basic', pastActions(dry)).length).toBeGreaterThan(0);
  });

  it('Underground Attack is not offered with no defended site in reach', () => {
    const s = at(null, (p, g) => { p.hand = ['underground-travel', 'march']; p.blackTokens = 1; g.time = 'night'; });
    // The mage tower two spaces away is one.
    expect(s.hexes['2,-1'].site).toBe('mageTower');
    expect(plays(s, 'underground-travel', 'strong').length).toBeGreaterThan(0);
    delete s.hexes['2,-1'].site;
    expect(plays(s, 'underground-travel', 'strong')).toEqual([]);
    expect(plays(s, 'underground-travel', 'basic').length).toBeGreaterThan(0);
  });
});

describe('Mana Meltdown in a fight', () => {
  it('can be used, and asks which crystal to keep at once, with the fight going on after', () => {
    let s = at('ranged', (p, g) => {
      p.hand = ['mana-meltdown', 'march'];
      g.players[1].crystals = { red: 0, blue: 0, green: 0, white: 1 };
      g.players[2].crystals = { red: 0, blue: 1, green: 0, white: 0 };
    }, 3);
    s = run(s, plays(s, 'mana-meltdown', 'basic')[0]);
    expect(legalActions(s).map((a) => (a.type === 'chooseCrystal' ? a.color : a.type)).sort()).toEqual(['blue', 'white']);
    s = run(s, legalActions(s).find((a) => a.type === 'chooseCrystal' && a.color === 'white'));
    expect(s.players[0].crystals.white).toBe(2);
    expect(s.combat!.phase).toBe('ranged');
    expect(legalActions(s).some((a) => a.type === 'endPhase' || a.type === 'attack')).toBe(true);
  });
});

describe("Braevalar's Regenerate", () => {
  const drawn = (players: number, fame: number[]): string[] => {
    const s = at(null, (p, g) => { p.hand = ['wound', 'march']; p.skills = [{ id: 'braevalar-regenerate', flipped: false } as never]; g.players.forEach((x, i) => { x.fame = fame[i]; }); }, players);
    return legalActions(s).filter((a) => a.type === 'useSkill' && has(a, 'draw')).map((a) => { const o = (a as Extract<Action, { ops: Op[] }>).ops.find((x) => x.op === 'pay')! as Extract<Op, { op: 'pay' }>; return 'color' in o.payment ? o.payment.color : '?'; }).sort();
  };
  it('draws for green, for any colour with the lowest Fame, and for any colour when playing alone, as its card says', () => {
    expect(drawn(2, [3, 3])).toEqual(['green']);
    expect(drawn(2, [1, 3])).toEqual(['blue', 'green', 'red', 'white']);
    expect(drawn(1, [5])).toEqual(['blue', 'green', 'red', 'white']);
  });
});
