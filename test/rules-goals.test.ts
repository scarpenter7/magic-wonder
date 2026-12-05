import { describe, expect, it } from 'vitest';
import { Game, SKILLS, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';

// The Game Rules goals of 2026-12-04: G52, G55, G100, G102 and G106.

function turn(hand: string[], heroes = ['Tovak', 'Arythea'], seed = 7): { s: GameState; id: number } {
  let s = createGame({ seed, players: heroes.map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  s.players[id].hand = hand;
  return { s, id };
}
const plays = (s: GameState, card: string, mode: string) => legalActions(s).filter((a): a is Extract<Action, { type: 'playCard' }> => a.type === 'playCard' && a.mode === mode && s.players[currentPlayerId(s)!].hand[a.handIndex] === card);
function fight(s: GameState, ...enemies: string[]): GameState {
  s.hexes['1,0'].enemy = enemies[0];
  s.hexes['1,0'].rampaging = 'orc';
  s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
  for (const enemyId of enemies.slice(1)) s.combat!.enemies.push({ ...s.combat!.enemies[0], enemyId, hexKey: null });
  return s;
}

describe('G52: an either/or card offers both choices', () => {
  it('Tranquility asks Heal or Draw even with nothing to heal, and the Heal is simply spent', () => {
    const { s, id } = turn(['tranquility', 'march']);
    const basic = plays(s, 'tranquility', 'basic');
    expect(basic.map((a) => a.ops.map((o) => o.op).join())).toEqual(['heal', 'draw']);
    const t = applyAction(s, basic[0]).state;
    expect(t.players[id].hand).toEqual(['march']);
    expect(t.players[id].playArea).toContain('tranquility');
  });

  it('in a fight it still only draws: no healing in combat', () => {
    const { s } = turn(['tranquility', 'march']);
    const t = fight(s, 'prowlers');
    expect(plays(t, 'tranquility', 'basic').map((a) => a.ops.map((o) => o.op).join())).toEqual(['draw']);
  });
});

describe('G55: Preparation and tactics can be taken back while nothing comes to light', () => {
  /** A night Round about to choose tactics, with the given heroes. */
  function night(heroes: string[]): GameState {
    let s = createGame({ seed: 3, players: heroes.map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
    s.time = 'night';
    return s;
  }

  it('alone: choosing Preparation and taking a card can both be undone, back to the choice with the deck as it was', () => {
    const g = new Game(night(['Goldyx']));
    const start = g.state;
    g.act({ type: 'chooseTactic', tactic: 5 });
    expect(g.canUndo()).toBe(true);
    const choosing = g.state;
    g.act(g.legal().find((a) => a.type === 'prepare')!);
    expect(g.canUndo()).toBe(true);
    g.undo();
    expect(g.state).toEqual(choosing);
    g.undo();
    expect(g.state).toEqual(start);
  });

  it('once another hero is to choose, the choice stands; Great Start, which draws, always stands', () => {
    const s = night(['Goldyx', 'Tovak']);
    const first = currentPlayerId(s)!;
    // A tactic with nothing to follow passes the choice to the other hero.
    const plain = applyAction(s, { type: 'chooseTactic', tactic: 1 });
    expect(currentPlayerId(plain.state)).not.toBe(first);
    expect(plain.irreversible).toBe(true);
    // Preparation keeps the same hero choosing a card: open to Undo.
    expect(applyAction(s, { type: 'chooseTactic', tactic: 5 }).irreversible).toBe(false);
    // By day, Great Start draws two cards.
    const day = createGame({ seed: 3, players: [{ name: 'G', hero: 'Goldyx', controller: 'human' }] });
    expect(applyAction(day, { type: 'chooseTactic', tactic: 5 }).irreversible).toBe(true);
  });
});

describe('G100: a fight ends as soon as no enemy is left standing', () => {
  it('a ranged attack that fells the last enemy wins the fight at once; Undo opens it again', () => {
    const { s, id } = turn(['march']);
    const t = fight(s, 'prowlers');
    t.combat!.points.ranged.physical = 10;
    const g = new Game(t);
    const fame = t.players[id].fame;
    g.act({ type: 'attack', targets: [0] });
    expect(g.state.combat).toBeNull();
    expect(g.state.players[id].fame).toBeGreaterThan(fame);
    expect(g.state.players[id].actionDone).toBe(true);
    expect(g.legal().some((a) => a.type === 'endPhase')).toBe(false);
    expect(g.canUndo()).toBe(true);
    g.undo();
    expect(g.state.combat?.phase).toBe('ranged');
    expect(g.state.combat?.enemies[0].defeated).toBe(false);
  });

  it('with two enemies, felling one leaves the fight going; the Attack phase ends it the same way', () => {
    const { s } = turn(['march']);
    let t = fight(s, 'prowlers', 'prowlers');
    t.combat!.points.ranged.physical = 3;
    t = applyAction(t, { type: 'attack', targets: [0] }).state;
    expect(t.combat?.phase).toBe('ranged');
    t.combat!.enemies[1].noAttack = true;
    t = applyAction(t, { type: 'endPhase' }).state;
    while (t.combat && t.combat.phase !== 'attack') t = applyAction(t, { type: 'endPhase' }).state;
    t.combat!.points.melee.physical = 3;
    t = applyAction(t, { type: 'attack', targets: [1] }).state;
    expect(t.combat).toBeNull();
  });
});

describe('G102: Motivation only on its owner\'s turn', () => {
  it('every Motivation skill says so', () => {
    const motivations = SKILLS.filter((k) => /motivation/.test(k.id));
    expect(motivations.length).toBeGreaterThan(3);
    for (const k of motivations) {
      expect(k.effect, k.id).toMatch(/^On your turn/);
      expect(k.effect, k.id).not.toMatch(/any player's turn/i);
    }
  });

  it('is offered on its owner\'s turn, and never on another hero\'s', () => {
    const { s, id } = turn(['march'], ['Tovak', 'Arythea']);
    const other = s.players.find((x) => x.id !== id)!;
    s.players[id].skills.push({ id: 'tovak-motivation', flipped: false, usedThisTurn: false });
    other.skills.push({ id: 'arythea-motivation', flipped: false, usedThisTurn: false });
    const skills = legalActions(s).filter((a) => a.type === 'useSkill').map((a) => (a as { skill: string }).skill);
    expect(skills).toContain('tovak-motivation');
    expect(skills).not.toContain('arythea-motivation');
  });
});

describe('G106: healing still works after the turn\'s action', () => {
  it('after a won fight, Potion Making heals the Wounds taken; Move cards stay unplayable', () => {
    const { s, id } = turn(['threaten', 'wound', 'wound', 'march'], ['Goldyx', 'Tovak']);
    s.players[id].skills.push({ id: 'goldyx-potion-making', flipped: false, usedThisTurn: false });
    let t = fight(s, 'prowlers');
    t.combat!.points.ranged.physical = 10;
    t = applyAction(t, { type: 'attack', targets: [0] }).state;
    expect(t.players[id].actionDone).toBe(true);
    const heal = legalActions(t).find((a) => a.type === 'useSkill' && a.skill === 'goldyx-potion-making');
    expect(heal).toBeTruthy();
    t = applyAction(t, heal!).state;
    expect(t.players[id].hand.filter((c) => c === 'wound').length).toBe(0);
    expect(legalActions(t).some((a) => a.type === 'move' || (a.type === 'playCard' && s.players[id].hand[a.handIndex] === 'march'))).toBe(false);
  });

  it('after a rest, a healing card can still be played', () => {
    const { s, id } = turn(['march', 'tranquility', 'wound'], ['Goldyx', 'Tovak']);
    let t = applyAction(s, legalActions(s).find((a) => a.type === 'rest' && s.players[id].hand[a.handIndex] === 'march')!).state;
    // Standard Rest discarded the Wound with March; take one back to heal.
    t.players[id].hand.push('wound');
    const heal = plays(t, 'tranquility', 'basic').find((a) => a.ops.some((o) => o.op === 'heal'));
    expect(heal).toBeTruthy();
    t = applyAction(t, heal!).state;
    expect(t.players[id].hand).not.toContain('wound');
  });
});
