import { describe, expect, it } from 'vitest';
import {
  BASIC_COLORS, Game, RUIN, RULES, applyAction, createGame, currentPlayerId, enemyArmor, legalActions, moveCost, withdrawal,
  type Action, type GameState, type Hex, type Op, type Player,
} from '../src/engine';
import { AiHero } from '../src/ai/ai';

// Rules 8 (Sam, 2026-12-26: "The ultimate edition should supersede the FAQ and any other previous rules", "Fix all 22"):
// the Ultimate Edition rulebook. Each rule is tested as it is now, and as it still is in a game begun under rules 7.

type Opts = { rules?: number; night?: boolean; tactic?: number; players?: number };
function turn(hand: string[], opts: Opts = {}): { s: GameState; id: number; p: Player } {
  let s = createGame({ seed: 7, rules: opts.rules, players: ['Tovak', 'Arythea', 'Goldyx'].slice(0, opts.players ?? 2).map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') {
    const legal = legalActions(s);
    s = applyAction(s, legal.find((a) => a.type === 'chooseTactic' && a.tactic === (opts.tactic ?? 1)) ?? legal[0]).state;
  }
  const id = currentPlayerId(s)!;
  const p = s.players[id];
  p.hand = [...hand];
  if (opts.night) s.time = 'night';
  for (const d of s.source) d.color = opts.night ? 'black' : 'gold';
  p.crystals = { red: 1, blue: 1, green: 1, white: 1 };
  return { s, id, p };
}
const me = (s: GameState): Player => s.players[currentPlayerId(s)!];
const other = (s: GameState): Player => s.players[1 - currentPlayerId(s)!];
const all = <T extends Action['type']>(s: GameState, type: T): Extract<Action, { type: T }>[] => legalActions(s).filter((a): a is Extract<Action, { type: T }> => a.type === type);
const has = (s: GameState, pred: (a: Action) => boolean): boolean => legalActions(s).some(pred);
const act = (s: GameState, pred: (a: Action) => boolean): GameState => {
  const a = legalActions(s).find(pred);
  if (!a) throw new Error(`not legal: ${pred}; there is ${[...new Set(legalActions(s).map((x) => x.type))].join(', ')}`);
  return applyAction(s, a).state;
};
const is = (type: Action['type']) => (a: Action): boolean => a.type === type;
const card = (s: GameState, id: string, mode: string, ops?: (o: Op[]) => boolean) => (a: Action): boolean =>
  a.type === 'playCard' && a.mode === mode && me(s).hand[a.handIndex] === id && (!ops || ops(a.ops));
const skill = (p: Player, ...ids: string[]): void => { for (const id of ids) p.skills.push({ id, flipped: false, usedThisTurn: false } as Player['skills'][number]); };
const unit = (id: string, more: object = {}): Player['units'][number] => ({ id, spent: false, wounds: 0, damaged: false, ...more }) as Player['units'][number];
const AWAY = [0, -1] as const;
/** The hero stands here, on plains, with this and nothing else on the space. */
function here(s: GameState, set: Partial<Hex> = {}, at = '0,0'): Hex {
  const h = s.hexes[at];
  for (const k of ['site', 'color', 'enemy', 'rampaging', 'owner', 'garrison', 'shields', 'shieldOrder', 'burned'] as const) delete h[k];
  Object.assign(h, { terrain: 'plains' }, set);
  if (at !== '0,0') return h;
  Object.assign(me(s), { q: 0, r: 0 });
  // (The portal gone, the others stand elsewhere: with one of them on its space the hero could only walk on, rules 9.)
  for (const o of s.players) if (o.id !== me(s).id && o.q === 0 && o.r === 0) Object.assign(o, { q: AWAY[0], r: AWAY[1] });
  return h;
}
function fight(s: GameState, ...enemies: string[]): GameState {
  here(s);
  here(s, { enemy: enemies[0], rampaging: 'orc' }, '1,0');
  s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
  for (const enemyId of enemies.slice(1)) s.combat!.enemies.push({ ...structuredClone(s.combat!.enemies[0]), enemyId, hexKey: null });
  return s;
}
const endPhase = (s: GameState): GameState => applyAction(s, { type: 'endPhase' }).state;
function skipTo(s: GameState, phase: string): GameState {
  while (s.combat && s.combat.phase !== phase) s = s.combat.phase === 'damage' ? applyAction(s, { type: 'assignDamage', to: -1 }).state : endPhase(s);
  return s;
}
/** Into the site and everything there beaten, without a scratch. */
function clear(s: GameState): GameState {
  s = act(s, is('enterSite'));
  for (const e of s.combat!.enemies) e.noAttack = true;
  s = skipTo(s, 'attack');
  s.combat!.points.melee.coldFire = 200;
  return applyAction(s, all(s, 'attack').sort((a, b) => b.targets.length - a.targets.length)[0]).state;
}
/** The turn ended, a card having been used, up to the first choice. */
const over = (s: GameState): GameState => { s = structuredClone(s); me(s).cardsUsed ||= 1; return act(s, is('endTurn')); };
const finish = (s: GameState, pick: (a: Action) => boolean = () => false): GameState => {
  s = over(s);
  while (s.endOfTurn) s = applyAction(s, legalActions(s).find(pick) ?? all(s, 'finishTurn')[0] ?? legalActions(s)[0]).state;
  return s;
};
const wounds = (p: Player): number => [...p.hand, ...p.discard].filter((c) => c === 'wound').length;
const crystals = (p: Player): number => BASIC_COLORS.reduce((n, c) => n + p.crystals[c], 0);

describe('rules 8: the Ultimate Edition rulebook', () => {
  it('new games are played under them; older games keep their own', () => {
    expect(RULES).toBeGreaterThanOrEqual(8);
    expect(turn([]).s.rules).toBe(RULES);
    expect(turn([], { rules: 7 }).s.offers).not.toHaveProperty('monastery');
  });

  it('spawning grounds: only the survivor waits for the next visitor', () => {
    const left = (rules?: number): string[] => {
      const { s } = turn(['march'], { rules });
      here(s, { site: 'spawningGrounds' });
      let g = act(s, is('enterSite'));
      for (const e of g.combat!.enemies) e.noAttack = true;
      g = skipTo(g, 'attack');
      g.combat!.enemies.forEach((e, i) => { e.enemyId = ['gargoyle', 'minotaur'][i]; });
      g.combat!.points.melee.coldFire = 200;
      g = act(g, (a) => a.type === 'attack' && a.targets.length === 1 && a.targets[0] === 0);
      if (g.combat) g = endPhase(g);
      return g.hexes['0,0'].garrison!.map((e) => e.enemyId);
    };
    expect(left()).toEqual(['minotaur']);
    expect(left(7)).toHaveLength(2);
  });

  describe('crystals won in a fight come at the end of the turn', () => {
    const den = (rules?: number, site: Hex['site'] = 'den'): GameState => {
      const { s } = turn(['march'], { rules });
      here(s, { site, garrison: site === 'den' ? [{ enemyId: 'gargoyle', revealed: true }] : undefined });
      return clear(s);
    };
    it('two dice for a den, rolled then and not before', () => {
      const won = den();
      expect(me(won).rewards).toEqual(['crystalRoll', 'crystalRoll']);
      expect(crystals(me(won))).toBe(4);
      const fame = me(won).fame;
      const id = currentPlayerId(won)!;
      const s = over(won);
      const rolls = s.players[id].crystalRolls!.rolls;
      expect(rolls).toHaveLength(2);
      const gold = rolls.filter((c) => c === 'gold').length;
      const black = rolls.filter((c) => c === 'black').length;
      expect(crystals(s.players[id])).toBe(4 + 2 - gold - black);
      expect(s.players[id].fame).toBe(fame + black);
      expect(s.players[id].pending.filter((c) => c.kind === 'crystal')).toHaveLength(gold);
    });
    it('a gold die gives the crystal of choice, of a colour there is still room for', () => {
      const won = den();
      const id = currentPlayerId(won)!;
      won.players[id].crystals = { red: 3, blue: 0, green: 2, white: 3 };
      won.players[id].rewards = Array<'crystalRoll'>(12).fill('crystalRoll');
      let s = over(won);
      const p = s.players[id];
      p.crystals = { red: 3, blue: 0, green: 2, white: 3 };
      expect(p.pending[0].kind).toBe('crystal');
      expect(all(s, 'claim').map((a) => BASIC_COLORS[a.index])).toEqual(BASIC_COLORS.filter((c) => c === 'blue' || c === 'green'));
      s = act(s, (a) => a.type === 'claim' && BASIC_COLORS[a.index] === 'blue');
      expect(s.players[id].crystals.blue).toBe(1);
    });
    it('under rules 7 they came at once', () => {
      const won = den(7);
      expect(me(won).rewards).toEqual([]);
      expect(me(won).crystalRolls!.rolls).toHaveLength(2);
    });
  });

  describe('a hand of nothing but Wounds', () => {
    const hand = (rules?: number): GameState => {
      const { s, p } = turn(['wound', 'wound'], { rules });
      p.units = [unit('herbalists')];
      skill(p, 'tovak-motivation');
      return s;
    };
    it('may still use Skills, Units and Healing before it is slowly recovered', () => {
      const s = hand();
      expect(has(s, is('useSkill'))).toBe(true);
      const healed = act(s, (a) => a.type === 'useUnit' && a.ops.some((o) => o.op === 'heal'));
      expect(wounds(me(healed))).toBeLessThan(2);
      const r = act(s, is('slowRecovery'));
      expect(me(r).hand).toEqual(['wound']);
      // The one card a turn asks for can only be a Wound rested away: no ending the turn, moving, fighting or dealing first.
      Object.assign(me(s), { movePoints: 9, influencePoints: 9 });
      expect(legalActions(s).filter((a) => !['useSkill', 'useUnit', 'slowRecovery'].includes(a.type))).toEqual([]);
    });
    it('under rules 7 it could only be recovered', () => expect(legalActions(hand(7)).map((a) => a.type)).toEqual(['slowRecovery']));
  });

  describe('the hero picks the order in which unblocked enemies deal their damage', () => {
    const struck = (rules?: number): GameState => {
      const { s, p } = turn(['march'], { rules });
      p.units = [unit('peasants')];
      p.handLimit = 30;
      return skipTo(fight(s, 'swordsmen', 'prowlers', 'wolf-riders'), 'damage');
    };
    it('another attack can be brought to the front, once, before anything of the first is dealt', () => {
      let s = struck();
      expect(s.combat!.damage!.enemy).toBe(0);
      expect(all(s, 'nextAttack').map((a) => a.target)).toEqual([1, 2]);
      s = act(s, (a) => a.type === 'nextAttack' && a.target === 2);
      expect(s.combat!.damage).toMatchObject({ enemy: 2, chosen: true });
      expect(has(s, is('nextAttack'))).toBe(false);
      // The Peasants take that one; the two others follow, and with no Unit left the order says nothing more.
      s = act(s, (a) => a.type === 'assignDamage' && a.to === 0);
      expect(s.combat!.enemies[2].hurt!.units).toHaveLength(1);
      expect(s.combat!.phase).toBe('attack');
      expect(s.combat!.enemies.map((e) => (e.hurt!.wounds ?? 0) > 0)).toEqual([true, true, false]);
    });
    it('nothing is asked where the order changes nothing', () => {
      const { s, p } = turn(['march']);
      p.handLimit = 30;
      expect(endPhase(skipTo(fight(s, 'swordsmen', 'prowlers'), 'block')).combat!.phase).toBe('attack');
    });
    it('under rules 7 they came in the order they stand', () => expect(has(struck(7), is('nextAttack'))).toBe(false));
  });

  describe('while a summoned monster fights, its Summoner cannot be reached', () => {
    const called = (hand: string[], rules?: number, monster = 'minotaur'): GameState => {
      const { s, p } = turn(hand, { rules });
      p.handLimit = 30;
      const g = fight(s, 'orc-summoners');
      g.enemyPiles.dungeon.draw.push(monster);
      return skipTo(g, 'block');
    };
    const tremor = (o: Op[]): boolean => o.some((x) => x.op === 'enemy');
    it('Tremor in the Block phase shakes the monster, and the Summoner is as it was', () => {
      let s = called(['tremor']);
      const before = enemyArmor(s.combat!.enemies[0]);
      s = act(s, card(s, 'tremor', 'basic', tremor));
      expect(enemyArmor(s.combat!.enemies[0])).toBeLessThan(before);
      s = skipTo(s, 'attack');
      expect(enemyArmor(s.combat!.enemies[0])).toBe(4);
      const old = called(['tremor'], 7);
      expect(enemyArmor(skipTo(act(old, card(old, 'tremor', 'basic', tremor)), 'attack').combat!.enemies[0])).toBeLessThan(4);
    });
    it('what was done to the Summoner before it called stays', () => {
      const { s, p } = turn(['tremor']);
      p.handLimit = 30;
      let g = fight(s, 'orc-summoners');
      g = act(g, card(g, 'tremor', 'basic', tremor));
      const shaken = enemyArmor(g.combat!.enemies[0]);
      expect(shaken).toBeLessThan(4);
      expect(enemyArmor(skipTo(g, 'attack').combat!.enemies[0])).toBe(shaken);
    });
    it('blocked, the monster gives no Fame and the Summoner fights on', () => {
      let s = called(['march'], undefined, 'gargoyle');
      s.combat!.points.block.coldFire = 30;
      const fame = me(s).fame;
      s = act(s, is('block'));
      expect(me(s).fame).toBe(fame);
      expect(skipTo(s, 'attack').combat!.enemies[0].defeated).toBe(false);
    });
  });

  describe('Forced Withdrawal', () => {
    const onIce = (rules?: number): GameState => {
      const { s } = turn(['frost-bridge', 'march'], { rules });
      here(s);
      here(s, { terrain: 'lake' }, '1,0');
      const g = act(s, card(s, 'frost-bridge', 'strong'));
      return act(g, (a) => a.type === 'move' && a.q === 1 && a.r === 0);
    };
    it('a turn that ends on a lake goes back to safe ground, a Wound for each space', () => {
      const s = onIce();
      const id = currentPlayerId(s)!;
      expect(withdrawal(s, me(s))).toBe(1);
      const r = finish(s);
      expect([r.players[id].q, r.players[id].r, wounds(r.players[id])]).toEqual([0, 0, 1]);
      expect(r.players[id]).not.toHaveProperty('trail');
    });
    it('not from safe ground, and under rules 7 not at all', () => {
      const { s } = turn(['march']);
      here(s);
      expect(withdrawal(s, me(s))).toBe(0);
      const old = onIce(7);
      const r = finish(old);
      expect([r.players[currentPlayerId(old)!].q, wounds(r.players[currentPlayerId(old)!])]).toEqual([1, 0]);
    });
  });

  it('an extra turn uses up nobody\'s last turn', () => {
    const left = (rules?: number): number => {
      const { s, p } = turn(['march', 'march'], { rules });
      s.finalTurns = 2;
      p.extraTurn = true;
      return finish(s).finalTurns!;
    };
    expect(left()).toBe(2);
    expect(left(7)).toBe(1);
  });

  describe('a card is played or discarded every turn, one fought by Units alone too', () => {
    const byUnits = (rules?: number): GameState => {
      const { s, p } = turn(['march', 'wound'], { rules });
      p.deck = ['rage', 'rage', 'rage', 'rage', 'rage', 'rage'];
      p.units = [unit('utem-swordsmen')];
      let g = fight(s, 'prowlers');
      g.combat!.enemies[0].noAttack = true;
      g = skipTo(g, 'attack');
      g = act(g, (a) => a.type === 'useUnit' && a.ops.some((o) => o.op === 'attack'));
      g.combat!.points.melee.physical = 9;
      return act(g, is('attack'));
    };
    it('the turn can end, and asks for a card before the draw', () => {
      const s = byUnits();
      const id = currentPlayerId(s)!;
      let r = act(s, is('endTurn'));
      expect(r.endOfTurn!.owes).toBe(true);
      // One card that is not a Wound, and no way on without it.
      expect(legalActions(r).map((a) => a.type)).toEqual(['tidy']);
      r = act(r, is('tidy'));
      expect(has(r, is('finishTurn'))).toBe(true);
      while (r.endOfTurn) r = act(r, is('finishTurn'));
      expect(r.players[id].discard).toContain('march');
    });
    it('a Skill that discards a card has used one, a Wound too', () => {
      const { s, p } = turn(['march', 'wound']);
      here(s);
      skill(p, 'arythea-invocation');
      const used = (color: string): number => me(act(s, (a) => a.type === 'useSkill' && a.ops.some((o) => 'color' in o && o.color === color))).cardsUsed;
      expect([used('green'), used('red')]).toEqual([1, 1]);
    });
    it('under rules 7 nothing was asked', () => expect(act(byUnits(7), is('endTurn')).endOfTurn?.owes).toBeUndefined());
  });

  it('two Artifacts won together: three are drawn and two kept', () => {
    const { s, id, p } = turn(['march']);
    p.rewards = ['artifact', 'artifact'];
    const top = s.decks.artifacts.slice(-3);
    let r = over(s);
    expect(r.players[id].pending[0]).toMatchObject({ kind: 'artifact', keep: 2 });
    expect(all(r, 'claim')).toHaveLength(3);
    r = act(r, is('claim'));
    expect(all(r, 'claim')).toHaveLength(2);
    r = act(r, is('claim'));
    const p2 = r.players[id];
    const own = [...p2.hand, ...p2.deck].filter((c) => top.includes(c));
    expect(own).toHaveLength(2);
    expect(r.decks.artifacts[0]).toBe(top.find((c) => !own.includes(c)));
    const old = turn(['march'], { rules: 7 });
    old.p.rewards = ['artifact', 'artifact'];
    expect(over(old.s).players[old.id].pending.filter((c) => c.kind === 'artifact')).toHaveLength(2);
  });

  describe('between two Rounds', () => {
    /** The last turn of the Round, this hero's, with what the test gives it; then the Round ends. */
    const last = (set: (s: GameState, p: Player) => void, rules?: number): { s: GameState; id: number } => {
      const { s, id, p } = turn(['march'], { rules });
      here(s);
      p.deck = ['rage', 'rage', 'rage', 'rage', 'rage', 'rage', 'rage', 'rage', 'rage', 'rage'];
      s.endAnnouncedBy = 1 - id;
      s.finalTurnsLeft = 1;
      set(s, p);
      return { s: finish(s), id };
    };
    it('a larger hand won on the last turn is for the new Round\'s first hand', () => {
      const n = (rules?: number): number => { const { s, id } = last((_, p) => { p.handBonus = 2; }, rules); return s.players[id].hand.length; };
      expect(n()).toBe(7);
      expect(n(7)).toBe(5);
      const { s, id } = last((_, p) => { p.handBonus = 2; });
      expect(s.players[id].handBonus).toBe(0);
    });
    it('Banners may be taken off Units and shuffled back into the deck, by each hero in turn', () => {
      const banners = (s: GameState, p: Player): void => {
        p.units = [unit('peasants', { banner: 'banner-of-courage' }), unit('foresters', { banner: 'banner-of-glory' })];
        other(s).units = [unit('peasants', { banner: 'banner-of-fear' })];
      };
      const { s, id } = last(banners);
      expect([...s.bannerQueue!].sort()).toEqual([0, 1]);
      expect(s.round).toBe(1);
      let r = s;
      const order: number[] = [];
      while (r.bannerQueue?.length) {
        const who = currentPlayerId(r)!;
        order.push(who);
        expect(new Set(legalActions(r).map((a) => a.type))).toEqual(new Set(['takeBanner', 'keepBanners']));
        r = who === id && order.filter((x) => x === id).length === 1 ? act(r, is('takeBanner')) : act(r, is('keepBanners'));
      }
      expect(order.sort()).toEqual(id === 0 ? [0, 0, 1] : [0, 1, 1]);
      expect(r.round).toBe(2);
      const p = r.players[id];
      expect(p.units.map((u) => u.banner)).toEqual([undefined, 'banner-of-glory']);
      expect([...p.hand, ...p.deck]).toContain('banner-of-courage');
      expect(r.players[1 - id].units[0].banner).toBe('banner-of-fear');
      expect(last(banners, 7).s.round).toBe(2);
    });
    it('no Banners, no question; nor when the game ends with the Round', () => {
      expect(last(() => {}).s.bannerQueue).toBeUndefined();
      const { s } = last((g, p) => { p.units = [unit('peasants', { banner: 'banner-of-courage' })]; g.totalRounds = 1; });
      expect(s.phase).toBe('gameOver');
    });
  });

  it('the Green city sells the unseen top card of the Advanced Action deck too', () => {
    const at = (rules?: number): GameState => {
      const { s, p } = turn(['march'], { rules });
      here(s, { site: 'city', color: 'green', owner: p.id, garrison: [], shields: {}, shieldOrder: [] });
      p.influencePoints = 6;
      return s;
    };
    const s = at();
    const top = s.decks.advanced.at(-1)!;
    const offer = [...s.offers.advanced];
    const r = act(s, (a) => a.type === 'buy' && a.index === -1);
    expect(me(r).deck.at(-1)).toBe(top);
    expect([r.offers.advanced, r.decks.advanced.includes(top), me(r).influencePoints]).toEqual([offer, false, 0]);
    expect(all(at(7), 'buy').map((a) => a.index)).not.toContain(-1);
  });

  it('a mine gives nothing to a hero with three crystals of its colour', () => {
    const tokens = (rules?: number): number => {
      const { s, id, p } = turn(['march'], { rules });
      here(s, { site: 'mine', color: 'green' });
      p.crystals.green = 3;
      const r = finish(s);
      expect(r.players[id].crystals.green).toBe(3);
      return r.players[id].tokens.green;
    };
    expect(tokens()).toBe(0);
    expect(tokens(7)).toBe(1);
  });

  it('a Skill of the hero\'s own among the common ones is not offered back', () => {
    const offered = (rules?: number): (string | undefined)[] => {
      const { s, p } = turn(['march'], { rules });
      s.commonSkills = ['tovak-motivation', 'arythea-polarization', 'goldyx-potion-making'];
      p.fame = 3;
      p.level = 1;
      p.skillDeck = ['tovak-double-time', 'tovak-night-sharpshooting'];
      const r = over(s);
      return all(r, 'claim').map((a) => a.skill);
    };
    expect(new Set(offered().filter((x) => x && ['tovak-motivation', 'arythea-polarization', 'goldyx-potion-making'].includes(x)))).toEqual(new Set(['arythea-polarization', 'goldyx-potion-making']));
    expect(offered(7)).toContain('tovak-motivation');
  });

  it('Influence is for the place where the hero stands: walking on loses it', () => {
    const { s, p } = turn(['march']);
    here(s);
    here(s, { site: 'village' }, '1,0');
    Object.assign(p, { influencePoints: 5, movePoints: 4 });
    const go = (g: GameState): number => me(act(g, (a) => a.type === 'move' && a.q === 1 && a.r === 0)).influencePoints;
    expect(go(s)).toBe(0);
    expect(go({ ...s, rules: 7 })).toBe(5);
    // What came by itself as the turn began could as well have come later.
    expect(go({ ...s, players: s.players.map((x) => (x.id === p.id ? { ...x, autoInfluence: 2 } : x)) })).toBe(2);
  });

  describe('the end of the Round', () => {
    const bare = (rules?: number): GameState => {
      const { s, id, p } = turn([], { rules });
      here(s, { site: 'mine', color: 'green' });
      Object.assign(p, { deck: [], units: [unit('peasants')] });
      s.endAnnouncedBy = 1 - id;
      s.finalTurnsLeft = 1;
      return s;
    };
    it('with no card left once it is announced, the turn is given up and brings nothing', () => {
      const s = bare();
      const id = currentPlayerId(s)!;
      expect(legalActions(s)).toEqual([{ type: 'forfeit' }]);
      const r = act(s, is('forfeit'));
      expect(r.players[id].crystals.green).toBe(1);
      expect(r.round).toBe(2);
      expect(has(bare(7), is('useUnit'))).toBe(true);
    });
    it('announcing it leaves nothing behind: no mana from a glade, no points', () => {
      const { s, id, p } = turn(['march']);
      Object.assign(p, { deck: [], goldTokens: 1, movePoints: 3, influencePoints: 2 });
      const r = act(s, is('announceEndOfRound'));
      expect([r.players[id].goldTokens, r.players[id].movePoints, r.players[id].influencePoints]).toEqual([0, 0, 0]);
    });
    it('it cannot be announced when a Skill drew the last card this turn', () => {
      const after = (rules?: number): boolean => {
        const { s, p } = turn(['march', 'wound'], { rules });
        p.deck = ['rage'];
        skill(p, 'tovak-i-feel-no-pain');
        return has(act(s, is('useSkill')), is('announceEndOfRound'));
      };
      expect(after()).toBe(false);
      expect(after(7)).toBe(true);
    });
  });

  it('the hero says which mana pays for a Spell', () => {
    const ways = (rules?: number): string[] => {
      const { s, p } = turn(['march'], { rules });
      here(s, { site: 'mageTower', owner: 1 - p.id });
      s.offers.spells = ['fireball', 'snowstorm', 'tremor'];
      s.source[0].color = 'red';
      p.influencePoints = 7;
      p.tokens.red = 1;
      return all(s, 'buy').filter((a) => a.index === 0).map((a) => a.payment!.from);
    };
    expect(new Set(ways())).toEqual(new Set(['die', 'crystal', 'token']));
    expect(ways(7)).toHaveLength(1);
  });

  it('and for the tribute of an altar', () => {
    const at = (rules?: number): GameState => {
      const { s, p } = turn(['march'], { rules });
      here(s, { site: 'ruins', ruin: { token: Object.values(RUIN).find((r) => r.kind === 'altar' && r.color === 'red')!.id, revealed: true } } as Partial<Hex>);
      s.source.forEach((d, i) => { d.color = i ? 'blue' : 'red'; });
      p.crystals.red = 3;
      p.tokens.red = 1;
      return s;
    };
    const s = at();
    const ways = all(s, 'enterSite');
    // Tokens, a die and crystals as before when nothing is said; or without the die, without the token, or crystals alone.
    expect(ways[0].pays).toBeUndefined();
    expect(ways.slice(1).map((a) => a.pays!.map((x) => x.from).sort().join())).toEqual(expect.arrayContaining(['crystal,crystal,token', 'crystal,crystal,die', 'crystal,crystal,crystal']));
    const kept = applyAction(s, ways.find((a) => a.pays?.every((x) => x.from === 'crystal'))!).state;
    expect([me(kept).crystals.red, me(kept).tokens.red, me(kept).fame]).toEqual([0, 1, me(s).fame + 7]);
    expect(me(applyAction(s, { type: 'enterSite' }).state).crystals.red).toBe(2);
    expect(all(at(7), 'enterSite')).toHaveLength(1);
  });

  it('rewards are claimed in the order the hero likes, level-ups after them', () => {
    const { s, id, p } = turn(['march']);
    p.rewards = ['spell', 'artifact', 'advancedAction'];
    Object.assign(p, { fame: 3, level: 1 });
    let r = over(s);
    const kinds = (g: GameState): string[] => g.players[id].pending.map((c) => c.kind);
    expect(kinds(r)).toEqual(['spell', 'artifact', 'advancedAction', 'levelUp']);
    expect(all(r, 'rewardFirst').map((a) => a.at)).toEqual([1, 2]);
    r = act(r, (a) => a.type === 'rewardFirst' && a.at === 2);
    expect(kinds(r)[0]).toBe('advancedAction');
    // Brought to the front, it is claimed before another is: nobody goes round in circles.
    expect(has(r, is('rewardFirst'))).toBe(false);
    r = act(r, is('claim'));
    expect(new Set(kinds(r))).toEqual(new Set(['spell', 'artifact', 'levelUp']));
    expect(all(r, 'rewardFirst')).toHaveLength(1);
    const old = turn(['march'], { rules: 7 });
    old.p.rewards = ['spell', 'artifact'];
    expect(has(over(old.s), is('rewardFirst'))).toBe(false);
  });

  it('what makes a terrain cheaper applies in the order that suits the hero', () => {
    const cost = (rules?: number): number => {
      const { s, p } = turn(['march'], { rules });
      here(s);
      here(s, { terrain: 'hills' }, '1,0');
      p.movePoints = 9;
      // First one that takes off 2 down to 0, then one that takes off 1 but never below 2.
      p.terrain.reduce = [{ terrains: ['hills'], by: 2, min: 0 }, { terrains: ['hills'], by: 1, min: 2 }];
      return moveCost(s, all(s, 'move').find((a) => a.q === 1 && a.r === 0)!);
    };
    expect(cost()).toBe(0);
    expect(cost(7)).toBeGreaterThan(0);
  });

  describe('special effects work while damage is dealt', () => {
    const struck = (hand: string[], rules?: number, set: (p: Player) => void = () => {}): GameState => {
      const { s, p } = turn(hand, { rules });
      p.handLimit = 30;
      p.units = [unit('peasants')];
      set(p);
      return skipTo(fight(s, 'swordsmen'), 'damage');
    };
    it('Crystallize and drawing cards, but no Healing and no Attack', () => {
      const s = struck(['crystallize', 'tranquility', 'rage', 'wound']);
      const plays = all(s, 'playCard');
      expect(new Set(plays.map((a) => me(s).hand[a.handIndex]))).toEqual(new Set(['crystallize', 'tranquility']));
      expect(plays.flatMap((a) => a.ops).filter((o) => o.op === 'heal' || o.op === 'attack')).toEqual([]);
      expect(all(struck(['crystallize'], 7), 'playCard')).toEqual([]);
    });
    it('what a Unit has already taken stays taken', () => {
      let s = struck(['crystallize']);
      const full = s.combat!.damage!.remaining;
      s = act(s, (a) => a.type === 'assignDamage' && a.to === 0);
      if (s.combat!.phase !== 'damage') return;
      const left = s.combat!.damage!.remaining;
      expect(left).toBeLessThan(full);
      s = act(s, is('playCard'));
      expect(s.combat!.damage!.remaining).toBe(left);
    });
  });

  describe('monasteries sell Advanced Actions', () => {
    const at = (offer: string[], rules?: number): GameState => {
      const { s, p } = turn(['march'], { rules });
      here(s, { site: 'monastery' });
      if (s.offers.monastery) s.offers.monastery = [...offer];
      p.influencePoints = 6;
      return s;
    };
    const buys = (s: GameState) => all(s, 'buy').filter((a) => a.item === 'advancedAction');
    it('those among the Units, for 6 Influence, onto the draw pile; the place stays empty', () => {
      const s = at(['training', 'ice-shield']);
      expect(buys(s).map((a) => [a.index, a.monastery])).toEqual([[0, true], [1, true]]);
      const offer = [...s.offers.advanced];
      const r = applyAction(s, buys(s)[1]).state;
      expect(me(r).deck.at(-1)).toBe('ice-shield');
      expect(me(r).influencePoints).toBe(0);
      expect(r.offers.monastery).toEqual(['training']);
      expect(r.offers.advanced).toEqual(offer);
      // Nothing new was turned up, so it can be taken back.
      const g = new Game(s);
      g.act(buys(s)[1]);
      expect(g.canUndo()).toBe(true);
    });
    it('not with too little Influence, not at a burned one, not elsewhere, not under rules 7', () => {
      const poor = at(['training']);
      me(poor).influencePoints = 5;
      const burned = at(['training']);
      burned.hexes['0,0'].burned = true;
      const village = at(['training']);
      village.hexes['0,0'].site = 'village';
      for (const s of [poor, burned, village, at(['training'], 7)]) expect(buys(s)).toEqual([]);
    });
    it('one card for each monastery that stands, dealt anew each Round, the old ones under the deck', () => {
      const { s, id, p } = turn(['march']);
      for (const h of Object.values(s.hexes)) if (h.site === 'monastery') delete h.site;
      here(s);
      here(s, { site: 'monastery' }, '1,0');
      here(s, { site: 'monastery', burned: true }, '0,1');
      s.offers.monastery = ['training'];
      s.decks.advanced = s.decks.advanced.filter((c) => c !== 'training');
      p.deck = [];
      s.endAnnouncedBy = 1 - id;
      s.finalTurnsLeft = 1;
      const r = finish(s);
      expect(r.round).toBe(2);
      expect(r.offers.monastery).toHaveLength(1);
      expect(r.offers.monastery).not.toContain('training');
      expect(r.decks.advanced).toContain('training');
    });
  });

  it('heroes who do anything at random still finish their games: no hand of Wounds goes round for ever', () => {
    for (let seed = 1; seed <= 12; seed++) {
      let s = createGame({ seed, players: Array.from({ length: 2 + (seed % 3) }, (_, k) => ({ name: `P${k}`, hero: ['Tovak', 'Norowas', 'Krang', 'Goldyx'][k], controller: 'ai' as const })) });
      let r = seed * 7919;
      let steps = 0;
      while (s.phase !== 'gameOver' && steps++ < 5000) {
        const legal = legalActions(s);
        r = (r * 1103515245 + 12345) % 2147483648;
        s = applyAction(s, legal[Math.floor((r / 2147483648) * legal.length)]).state;
      }
      expect([seed, s.phase]).toEqual([seed, 'gameOver']);
    }
  }, 60000);

  it('AI heroes play whole games by them, never stuck and never against the rules', () => {
    for (const [seed, playouts] of [[11, 40], [23, 400], [31, 40]] as const) {
      let s = createGame({ seed, players: ['Tovak', 'Norowas', 'Goldyx'].map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 3 });
      const ai = new AiHero({ playouts, maxMs: 40 });
      let steps = 0;
      while (s.phase !== 'gameOver' && steps++ < 1500) {
        // Banners, Influence and wealth now and then, so that every new choice comes up.
        if (steps === 60) for (const p of s.players) p.units = [unit('peasants', { banner: 'banner-of-courage' })];
        const legal = legalActions(s);
        const a = ai.choose(s);
        expect(legal.some((x) => JSON.stringify(x) === JSON.stringify(a))).toBe(true);
        s = applyAction(s, a).state;
      }
      expect(s.phase).toBe('gameOver');
    }
  }, 180000);
});
