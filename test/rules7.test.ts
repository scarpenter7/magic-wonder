import { describe, expect, it } from 'vitest';
import {
  RULES, applyAction, createGame, currentPlayerId, damagePreview, enemyArmor, legalActions, moveCost,
  type Action, type BasicColor, type GameState, type Op, type Player,
  enemyAbilities,
} from '../src/engine';
import { AiHero } from '../src/ai/ai';

// Rules 7 (Sam, 2026-12-26: "All but the map"): seven rulings of the board game's FAQ. Each is tested as it is now, and
// as it still is in a game begun under rules 6.

function turn(hand: string[], opts: { rules?: number; night?: boolean; tactic?: number } = {}): { s: GameState; id: number; p: Player } {
  let s = createGame({ seed: 7, rules: opts.rules, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') {
    const legal = legalActions(s);
    s = applyAction(s, legal.find((a) => a.type === 'chooseTactic' && a.tactic === 1) ?? legal[0]).state;
  }
  const id = currentPlayerId(s)!;
  const p = s.players[id];
  p.hand = [...hand];
  if (opts.night) s.time = 'night';
  if (opts.tactic) p.tactic = opts.tactic;
  for (const d of s.source) d.color = 'gold';
  if (opts.night) for (const d of s.source) d.color = 'black';
  p.crystals = { red: 3, blue: 3, green: 3, white: 3 };
  return { s, id, p };
}
const me = (s: GameState): Player => s.players[currentPlayerId(s)!];
const has = (s: GameState, pred: (a: Action) => boolean): boolean => legalActions(s).some(pred);
const act = (s: GameState, pred: (a: Action) => boolean): GameState => {
  const a = legalActions(s).find(pred);
  if (!a) throw new Error('expected action not legal');
  return applyAction(s, a).state;
};
const card = (s: GameState, id: string, mode: string, ops?: (o: Op[]) => boolean) => (a: Action): boolean =>
  a.type === 'playCard' && a.mode === mode && me(s).hand[a.handIndex] === id && (!ops || ops(a.ops));
const is = (type: Action['type']) => (a: Action): boolean => a.type === type;
const withOp = (op: Op['op']) => (ops: Op[]): boolean => ops.some((o) => o.op === op);
const unit = (id: string) => ({ id, spent: false, wounds: 0, damaged: false });
function fight(s: GameState, ...enemies: string[]): GameState {
  s.hexes['1,0'].enemy = enemies[0];
  s.hexes['1,0'].rampaging = 'orc';
  s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
  for (const enemyId of enemies.slice(1)) s.combat!.enemies.push({ ...structuredClone(s.combat!.enemies[0]), enemyId, hexKey: null });
  return s;
}
const endPhase = (s: GameState): GameState => applyAction(s, { type: 'endPhase' }).state;
function skipTo(s: GameState, phase: string): GameState {
  while (s.combat && s.combat.phase !== phase) s = s.combat.phase === 'damage' ? applyAction(s, { type: 'assignDamage', to: -1 }).state : endPhase(s);
  return s;
}
function city(s: GameState, color: BasicColor, garrison: string[]): void {
  const h = s.hexes['1,0'];
  delete h.enemy;
  delete h.rampaging;
  Object.assign(h, { terrain: 'plains', site: 'city', color, shields: {}, shieldOrder: [], garrison: garrison.map((enemyId) => ({ enemyId, revealed: true })) });
}
const intoCity = (a: Action): boolean => a.type === 'move' && a.q === 1 && a.r === 0;

describe('rules 7', () => {
  it('new games are played under them, and under those that came after', () => {
    expect(RULES).toBeGreaterThanOrEqual(7);
    expect(turn([]).s.rules).toBe(RULES);
  });

  describe('healing and special effects before a rest', () => {
    const heals = withOp('heal');
    it('a card that heals leaves the rest open; what is left of the Wounds is rested away', () => {
      let { s } = turn(['tranquility', 'march', 'wound', 'wound', 'wound']);
      s = act(s, card(s, 'tranquility', 'strong', heals));
      expect(me(s).hand).toEqual(['march', 'wound']);
      s = act(s, is('rest'));
      expect(me(s).hand).toEqual([]);
      expect(me(s).discard.filter((c) => c === 'wound')).toHaveLength(1);
      // Rested: no moving, fighting or dealing with the locals.
      expect(has(s, (a) => ['move', 'explore', 'challenge', 'recruit', 'rest'].includes(a.type))).toBe(false);
    });
    it('with only Wounds left, it is a slow recovery, and optional', () => {
      let { s } = turn(['tranquility', 'wound', 'wound', 'wound']);
      s = act(s, card(s, 'tranquility', 'strong', heals));
      expect(me(s).hand).toEqual(['wound']);
      expect(has(s, is('endTurn'))).toBe(true);
      s = act(s, is('slowRecovery'));
      expect(me(s).hand).toEqual([]);
    });
    it('so does a Unit that heals, and a card with a special effect', () => {
      const { s, p } = turn(['march', 'mana-draw', 'wound', 'wound']);
      p.units = [unit('herbalists')];
      expect(has(act(s, (a) => a.type === 'useUnit' && heals(a.ops)), is('rest'))).toBe(true);
      expect(has(act(s, card(s, 'mana-draw', 'basic')), is('rest'))).toBe(true);
    });
    it('Refreshing Walk heals before a rest, and its Move is given up', () => {
      let { s } = turn(['refreshing-walk', 'march', 'wound', 'wound']);
      s = act(s, card(s, 'refreshing-walk', 'basic', heals));
      expect(me(s).movePoints).toBe(2);
      s = act(s, is('rest'));
      expect(me(s).movePoints).toBe(0);
    });
    it('Move, Influence, a card played sideways and a step taken all rule it out', () => {
      const { s, p } = turn(['march', 'promise', 'tranquility', 'wound', 'wound']);
      for (const pred of [card(s, 'march', 'basic'), card(s, 'promise', 'basic'), card(s, 'march', 'sidewaysMove')]) expect(has(act(s, pred), is('rest'))).toBe(false);
      p.movePoints = 9;
      const healed = act(s, card(s, 'tranquility', 'basic', heals));
      expect(has(healed, is('rest'))).toBe(true);
      expect(has(act(healed, is('move')), is('rest'))).toBe(false);
    });
    it('the end of the Round, plunder and the like still need a turn nothing was done in', () => {
      const { s, p } = turn(['tranquility', 'march', 'wound']);
      p.deck = [];
      expect(has(s, is('announceEndOfRound'))).toBe(true);
      expect(has(act(s, card(s, 'tranquility', 'basic', heals)), is('announceEndOfRound'))).toBe(false);
    });
    it('the next turn starts fresh', () => {
      let { s, id } = turn(['tranquility', 'wound', 'wound']);
      s = act(s, card(s, 'tranquility', 'basic', heals));
      s = act(s, is('endTurn'));
      while (s.endOfTurn) s = act(s, is('finishTurn'));
      expect(s.players[id].quiet).toBeUndefined();
    });
    it('under rules 6 any card played rules it out', () => {
      const { s } = turn(['tranquility', 'march', 'wound', 'wound', 'wound'], { rules: 6 });
      const healed = act(s, card(s, 'tranquility', 'strong', heals));
      expect(has(healed, is('rest'))).toBe(false);
      expect(healed.players.some((p) => 'quiet' in p)).toBe(false);
    });
  });

  describe('Long Night as soon as the deck is empty', () => {
    const night = (rules?: number) => {
      const t = turn(['march', 'march'], { night: true, tactic: 2, rules });
      t.p.deck = ['rage'];
      t.p.discard = ['promise', 'stamina', 'stamina', 'crystallize', 'swiftness'];
      return t;
    };
    const drawing = (s: GameState): GameState => {
      s = act(s, card(s, 'march', 'basic'));
      s = act(s, is('endTurn'));
      return act(s, is('finishTurn'));
    };
    it('in the middle of the draw at the end of a turn, and the draw goes on', () => {
      let { s, id } = night();
      s = drawing(s);
      // March kept, one card drawn, three short of the hand limit of 5.
      expect(s.players[id].hand).toEqual(['march', 'rage']);
      expect(s.endOfTurn).toMatchObject({ playerId: id, owed: 3 });
      expect(currentPlayerId(s)).toBe(id);
      expect(legalActions(s).map((a) => a.type)).toEqual(['longNight', 'finishTurn']);
      const used = act(s, is('longNight'));
      expect(used.players[id].hand).toHaveLength(5);
      expect(used.players[id].deck).toHaveLength(0);
      expect(used.players[id].tacticFlipped).toBe(true);
      expect(used.endOfTurn).toBeNull();
      expect(currentPlayerId(used)).not.toBe(id);
      // Or not: the tactic is kept for later.
      const kept = act(s, is('finishTurn'));
      expect(kept.players[id].hand).toHaveLength(2);
      expect(kept.players[id].tacticFlipped).toBe(false);
      expect(currentPlayerId(kept)).not.toBe(id);
    });
    it('not on a last turn, whose cards could not be played, nor by day, nor twice', () => {
      const last = night();
      last.s.endAnnouncedBy = 1 - last.id;
      last.s.finalTurnsLeft = 1;
      let s = act(last.s, card(last.s, 'march', 'basic'));
      s = act(s, is('endTurn'));
      while (s.endOfTurn) s = act(s, is('finishTurn'));
      expect(s.endOfTurn).toBeNull();
      const day = night();
      day.s.time = 'day';
      expect(drawing(day.s).endOfTurn).toBeNull();
      const spent = night();
      spent.p.tacticFlipped = true;
      expect(drawing(spent.s).endOfTurn).toBeNull();
    });
    it('after a card that draws more than the deck holds, which then gets the rest', () => {
      let { s, p } = night();
      p.hand = ['tranquility', 'march'];
      s = act(s, card(s, 'tranquility', 'strong', withOp('draw')));
      expect(me(s).hand).toEqual(['march', 'rage']);
      expect(me(act(s, is('longNight'))).hand).toHaveLength(3);
      // Anything done in between, and the rest of that draw is gone.
      const later = act(act(s, card(s, 'march', 'basic')), is('longNight'));
      expect(later.players[p.id].hand).toEqual(['rage']);
      expect(later.players[p.id].deck).toHaveLength(3);
    });
    it('in a fight and after it', () => {
      const { s, p } = night();
      p.deck = [];
      p.handLimit = 20;
      const inFight = fight(s, 'prowlers');
      expect(has(inFight, is('longNight'))).toBe(true);
      const after = endPhase(skipTo(inFight, 'attack'));
      expect(after.players[p.id].actionDone).toBe(true);
      expect(has(after, is('longNight'))).toBe(true);
    });
    it('under rules 6 only on a turn before its action', () => {
      const { s, id, p } = night(6);
      const over = drawing(structuredClone(s));
      expect(over.endOfTurn).toBeNull();
      expect(over.players[id].hand).toHaveLength(2);
      p.deck = [];
      expect(has(s, is('longNight'))).toBe(true);
      expect(has(fight(s, 'prowlers'), is('longNight'))).toBe(false);
    });
  });

  describe('a monster summoned in the Red city is Brutal', () => {
    const assault = (color: BasicColor, monster: string, rules?: number): GameState => {
      const { s, p } = turn(['march'], { rules });
      p.movePoints = 5;
      p.handLimit = 30;
      city(s, color, ['illusionists', 'swordsmen']);
      const g = act(s, intoCity);
      g.enemyPiles.dungeon.draw.push(monster);
      return endPhase(g);
    };
    it('its damage is doubled, on the screen and in the summary of the fight', () => {
      let s = assault('red', 'gargoyle');
      expect(damagePreview(s)!.attacks[0]).toMatchObject({ damage: 10, brutal: true });
      s = skipTo(s, 'attack');
      // Gargoyle 5 and Swordsmen 6, both doubled, against the hero's Armor 2.
      s.combat!.points.melee.coldFire = 99;
      s = act(s, (a) => a.type === 'attack' && a.targets.length === 2);
      expect(s.fought!.enemies.map((e) => e.hurt!.wounds)).toEqual([5, 6]);
      expect(s.fought!.enemies[0].hurt!.summoned).toBe('gargoyle');
    });
    it('a Brutal monster is not doubled twice, and other cities do not make it Brutal', () => {
      expect(damagePreview(assault('red', 'minotaur'))!.attacks[0].damage).toBe(10);
      for (const color of ['blue', 'white', 'green'] as const) expect(damagePreview(assault(color, 'gargoyle'))!.attacks[0]).toMatchObject({ damage: 5, brutal: false });
      // Nor does the Green city make it Poison: the FAQ speaks of the Red city alone.
      expect(enemyAbilities(assault('green', 'gargoyle').combat!.enemies[0])).not.toContain('poison');
    });
    it('under rules 6 it is not', () => {
      expect(damagePreview(assault('red', 'gargoyle', 6))!.attacks[0]).toMatchObject({ damage: 5, brutal: false });
    });
  });

  describe('Ice Shield weakens the enemy even when the Block is too low', () => {
    const shielded = (enemies: string[], rules?: number): GameState => {
      const { s, p } = turn(['ice-shield'], { rules });
      p.handLimit = 40;
      const g = skipTo(fight(s, ...enemies), 'block');
      return act(g, card(g, 'ice-shield', 'strong'));
    };
    it('against the enemy the hero names; the attack is not stopped and the Block is spent', () => {
      let s = shielded(['fire-dragon', 'swordsmen']);
      expect(legalActions(s).filter(is('shortBlock'))).toHaveLength(2);
      s = act(s, (a) => a.type === 'shortBlock' && a.target === 1);
      expect(s.combat!.enemies.map(enemyArmor)).toEqual([7, 2]);
      expect(s.combat!.enemies[1].blocked).toBe(false);
      expect(s.combat!.points.block).toEqual({ physical: 0, fire: 0, ice: 0, coldFire: 0 });
      expect(has(s, is('shortBlock'))).toBe(false);
      s = skipTo(s, 'attack');
      expect(s.combat!.enemies.map((e) => e.hurt!.wounds)).toEqual([5, 3]);
      expect(s.combat!.enemies.map(enemyArmor)).toEqual([7, 2]);
    });
    it('with one enemy it goes there by itself as the phase ends; with several, only where it was put', () => {
      expect(enemyArmor(skipTo(shielded(['fire-dragon']), 'attack').combat!.enemies[0])).toBe(4);
      expect(skipTo(shielded(['fire-dragon', 'swordsmen']), 'attack').combat!.enemies.map(enemyArmor)).toEqual([7, 5]);
    });
    it('a block that is enough works as before, once', () => {
      let s = shielded(['guardsmen']);
      expect(has(s, is('shortBlock'))).toBe(false);
      s = act(s, is('block'));
      expect([s.combat!.enemies[0].blocked, enemyArmor(s.combat!.enemies[0])]).toEqual([true, 4]);
      expect(enemyArmor(skipTo(s, 'attack').combat!.enemies[0])).toBe(4);
    });
    it('does nothing to an enemy with Ice Resistance, nor through a summoned monster', () => {
      expect(has(shielded(['ice-mages']), is('shortBlock'))).toBe(false);
      expect(enemyArmor(skipTo(shielded(['ice-mages']), 'attack').combat!.enemies[0])).toBe(6);
      expect(has(shielded(['orc-summoners']), is('shortBlock'))).toBe(false);
    });
    it('Exploding Shield still needs the block to succeed', () => {
      const { s, p } = turn(['burning-shield'], { night: true });
      p.handLimit = 40;
      let g = skipTo(fight(s, 'swordsmen'), 'block');
      g = act(g, card(g, 'burning-shield', 'strong'));
      expect(has(g, is('shortBlock'))).toBe(false);
      expect(skipTo(g, 'attack').combat!.enemies[0].defeated).toBe(false);
    });
    it('under rules 6 it is lost', () => {
      const s = shielded(['fire-dragon'], 6);
      expect(has(s, is('shortBlock'))).toBe(false);
      expect(enemyArmor(skipTo(s, 'attack').combat!.enemies[0])).toBe(7);
    });
  });

  describe('Ambush adds to a card played sideways', () => {
    const ready = (phase: string, rules?: number): GameState => {
      const { s, p } = turn(['ambush', 'march', 'stamina', 'rage'], { rules });
      p.handLimit = 40;
      return skipTo(fight(act(s, card(s, 'ambush', 'basic')), 'golems'), phase);
    };
    const n = (s: GameState, id: string, mode: string): number => (legalActions(s).find(card(s, id, mode)) as { ops: { n: number }[] }).ops[0].n;
    it('Block 1 becomes 3 and Attack 1 becomes 2, and that uses it up', () => {
      let s = ready('block');
      expect(n(s, 'march', 'sidewaysBlock')).toBe(3);
      s = act(s, card(s, 'march', 'sidewaysBlock'));
      expect(s.combat!.points.block.physical).toBe(3);
      expect(me(s).ambush).toBeNull();
      expect(n(s, 'stamina', 'sidewaysBlock')).toBe(1);
      expect(n(ready('attack'), 'march', 'sidewaysAttack')).toBe(2);
    });
    it('a card played sideways for Move leaves it be', () => {
      let { s } = turn(['ambush', 'march']);
      s = act(s, card(s, 'ambush', 'basic'));
      expect(n(s, 'march', 'sidewaysMove')).toBe(1);
      expect(me(act(s, card(s, 'march', 'sidewaysMove'))).ambush).not.toBeNull();
    });
    it('under rules 6 sideways cards neither get it nor use it up', () => {
      const s = ready('block', 6);
      expect(n(s, 'march', 'sidewaysBlock')).toBe(1);
      expect(me(act(s, card(s, 'march', 'sidewaysBlock'))).ambush).not.toBeNull();
    });
  });

  describe('entering a city always costs 2 Move', () => {
    const cost = (rules: number | undefined, set: (s: GameState, id: number) => GameState): number => {
      const { s, id } = turn(['song-of-wind', 'march'], { rules });
      city(s, 'red', ['golems']);
      const g = set(s, id);
      me(g).movePoints = 9;
      return moveCost(g, legalActions(g).find(intoCity) as Extract<Action, { type: 'move' }>);
    };
    const song = (s: GameState): GameState => act(s, card(s, 'song-of-wind', 'strong', (ops) => ops.filter((o) => o.op === 'pay').length === 1));
    const prayer = (who: (id: number) => number) => (s: GameState, id: number): GameState => { s.center.weather = who(id); return s; };
    it('whatever Song of Wind or Prayer of Weather say', () => {
      expect([cost(undefined, (s) => s), cost(undefined, song), cost(undefined, prayer((id) => 1 - id)), cost(undefined, prayer((id) => id))]).toEqual([2, 2, 2, 2]);
    });
    it('and 2 is what is spent', () => {
      let { s } = turn(['song-of-wind']);
      city(s, 'red', ['golems']);
      s = song(s);
      expect(me(s).movePoints).toBe(2);
      s = act(s, intoCity);
      expect(s.combat!.moveLeft).toBe(0);
    });
    it('under rules 6 they change it', () => {
      expect([cost(6, song), cost(6, prayer((id) => 1 - id))]).toEqual([0, 3]);
    });
  });

  describe('Magic Talent casting Time Bending is set aside for the Round', () => {
    const cast = (rules?: number): { s: GameState; id: number } => {
      const { s, id, p } = turn(['magic-talent', 'ice-bolt', 'march'], { night: true, rules });
      s.offers.spells = ['space-bending', 'fireball', 'snowstorm'];
      p.blackTokens = 1;
      let g = act(s, card(s, 'magic-talent', 'basic', withOp('timeBending')));
      g = act(g, is('endTurn'));
      while (g.endOfTurn) g = act(g, is('finishTurn'));
      return { s: g, id };
    };
    it('it does not come back to hand; the Spell stays in the offer', () => {
      const { s, id } = cast();
      expect(currentPlayerId(s)).toBe(id);
      expect(s.players[id].setAside).toEqual(['magic-talent']);
      expect(s.players[id].hand).toEqual(['march']);
      expect(s.offers.spells).toContain('space-bending');
    });
    it('the Spell cast from hand is still the one set aside', () => {
      const { s, id, p } = turn(['space-bending', 'march'], { night: true });
      p.blackTokens = 1;
      expect(act(s, card(s, 'space-bending', 'strong')).players[id].setAside).toEqual(['space-bending']);
    });
    it('under rules 6 it comes back', () => {
      const { s, id } = cast(6);
      expect(s.players[id].hand).toContain('magic-talent');
      expect(s.players[id].setAside).toEqual([]);
    });
  });

  it('AI heroes at every level play on through a night of Long Night, healing and rests', () => {
    for (const playouts of [30, 1000]) {
      let s = createGame({ seed: 11, players: ['Tovak', 'Norowas'].map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 2 });
      s.time = 'night';
      const ai = new AiHero({ playouts, maxMs: 60 });
      let steps = 0;
      while (s.phase !== 'gameOver' && steps++ < 400) {
        for (const p of s.players) if (p.tactic !== null && !p.tacticFlipped) p.tactic = 2;
        const legal = legalActions(s);
        const a = ai.choose(s);
        expect(legal.some((x) => JSON.stringify(x) === JSON.stringify(a))).toBe(true);
        s = applyAction(s, a).state;
      }
      expect(s.phase).toBe('gameOver');
    }
  }, 60000);
});
