import { describe, expect, it } from 'vitest';
import { AUTO_SKILLS, RULES, SKILL, applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// Rules 6. Skills that only ever give a fixed Move or Influence once a turn are used by themselves as the turn
// begins (Sam, 2026-12-06): there is nothing to gain by waiting, since what is not spent goes into a fight with the
// hero. And nothing is discarded before the draw on a last turn (test/end-discard.test.ts).

const skill = (id: string) => ({ id, flipped: false, usedThisTurn: false });

/** End the turn of the hero to play, as if a card had been played in it. */
function pass(s: GameState): GameState {
  const id = currentPlayerId(s)!;
  s.players[id].cardsUsed = 1;
  let t = applyAction(s, { type: 'endTurn' }).state;
  if (currentPlayerId(t) === id && t.endOfTurn) t = applyAction(t, { type: 'finishTurn' }).state;
  return t;
}

/** A two-hero game on its first turn, each hero holding the Skills given; then the first hero's turn is ended. */
function secondTurn(skills: string[], rules = RULES, night = false): { s: GameState; id: number } {
  let s = createGame({ seed: 4, rules, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  if (night) s.time = 'night';
  for (const p of s.players) p.skills = skills.map(skill);
  const first = currentPlayerId(s)!;
  s = pass(s);
  const id = currentPlayerId(s)!;
  expect(id).not.toBe(first);
  return { s, id };
}

describe('Skills used by themselves as the turn begins', () => {
  it('are the ones that give a fixed Move or Influence once a turn, and nothing else', () => {
    expect([...AUTO_SKILLS].sort()).toEqual(['arythea-dark-negotiation', 'arythea-dark-paths', 'norowas-bright-negotiation', 'tovak-double-time', 'wolfhawk-hawk-eyes']);
    for (const id of AUTO_SKILLS) expect(SKILL[id].frequency).toBe('turn');
  });

  it('Double Time gives its Move at once, by day and at night, and is then used for the turn', () => {
    const day = secondTurn(['tovak-double-time']);
    expect(day.s.players[day.id].movePoints).toBe(2);
    expect(day.s.players[day.id].skills[0].usedThisTurn).toBe(true);
    expect(legalActions(day.s).some((a) => a.type === 'useSkill')).toBe(false);
    const night = secondTurn(['tovak-double-time'], RULES, true);
    expect(night.s.players[night.id].movePoints).toBe(1);
  });

  it('several of them add up, Move and Influence alike', () => {
    const { s, id } = secondTurn(['tovak-double-time', 'arythea-dark-paths', 'arythea-dark-negotiation', 'norowas-bright-negotiation', 'wolfhawk-hawk-eyes']);
    expect(s.players[id].movePoints).toBe(2 + 1 + 1);
    expect(s.players[id].influencePoints).toBe(2 + 3);
  });

  it('leave the turn fresh: the hero may still rest, and the Skill is there again next turn', () => {
    const { s, id } = secondTurn(['tovak-double-time']);
    expect(s.players[id].actionsTaken).toBe(0);
    expect(legalActions(s).some((a) => a.type === 'rest')).toBe(true);
    // Round the table once: the Move not spent is gone, and the Skill gives it afresh.
    let t = s;
    for (let i = 0; i < 2; i++) t = pass(t);
    expect(currentPlayerId(t)).toBe(id);
    expect(t.players[id].movePoints).toBe(2);
  });

  it('take the Move into a fight, where a card such as Agility can still spend it', () => {
    const { s, id } = secondTurn(['tovak-double-time']);
    const p = s.players[id];
    const beside = Object.values(s.hexes).find((h) => Math.max(Math.abs(h.q - p.q), Math.abs(h.r - p.r), Math.abs(h.q + h.r - p.q - p.r)) === 1)!;
    Object.assign(beside, { rampaging: 'orc', enemy: 'prowlers' });
    const t = applyAction(s, legalActions(s).find((a) => a.type === 'challenge')!).state;
    expect(t.combat!.moveLeft).toBe(2);
  });

  it('do nothing by themselves in a game begun under earlier rules, where they are still used by hand', () => {
    const { s, id } = secondTurn(['tovak-double-time'], 5);
    expect(s.players[id].movePoints).toBe(0);
    expect(legalActions(s).some((a) => a.type === 'useSkill' && a.skill === 'tovak-double-time')).toBe(true);
  });

  it('leave every other Skill to the player', () => {
    const { s, id } = secondTurn(['norowas-forward-march', 'goldyx-glittering-fortune', 'krang-spirit-guides']);
    expect(s.players[id].movePoints).toBe(0);
    expect(s.players[id].skills.every((k) => !k.usedThisTurn)).toBe(true);
  });
});
