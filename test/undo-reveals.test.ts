import { describe, expect, it } from 'vitest';
import { Game, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';

// Sam (2026-12-10): a move that reveals something (a card drawn, a tile, an enemy, a die rolled) stays, but the moves
// before it can still be taken back, as if the reveal had come first. Undo takes back the latest move it can; when
// it cannot, the game says why. Within the turn only, online games alike.

type Play = Extract<Action, { type: 'playCard' }>;

function turn(hand: string[], deck: string[], seed = 7): { g: Game; id: number } {
  let s = createGame({ seed, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const id = currentPlayerId(s)!;
  Object.assign(s.players[id], { hand, deck, discard: [] });
  return { g: new Game(s), id };
}
/** Play a card from hand by name, picking the first way that passes `pick`. */
function play(g: Game, card: string, mode: string, pick: (a: Play) => boolean = () => true): void {
  const p = g.state.players[currentPlayerId(g.state)!];
  const a = g.legal().find((x): x is Play => x.type === 'playCard' && x.mode === mode && p.hand[x.handIndex] === card && pick(x));
  if (!a) throw new Error(`cannot play ${card} ${mode}`);
  g.act(a);
}
const draws = (a: Play) => a.ops.some((o) => o.op === 'draw');
const hex = (q: number, r: number, h: { q: number; r: number }) => Math.max(Math.abs(q - h.q), Math.abs(r - h.r), Math.abs(q + r - h.q - h.r));

describe('Undo with a card draw in between', () => {
  it('takes back the moves before the draw and keeps the drawn card', () => {
    // (Cards are drawn from the end of the deck as listed.)
    const { g, id } = turn(['march', 'stamina', 'tranquility'], ['swiftness', 'determination', 'rage']);
    play(g, 'march', 'basic');
    play(g, 'stamina', 'basic');
    play(g, 'tranquility', 'basic', draws);
    expect(g.lastFixed).toBe(true);
    expect(g.state.players[id].hand).toEqual(['rage']);
    // The latest move that can go is Stamina: the draw stays, as if it had been made first.
    const plan = g.undoPlan();
    expect(plan.ok && g.moves[plan.index].action).toMatchObject({ type: 'playCard' });
    const first = g.undo();
    expect(first.index).toBe(1);
    let p = g.state.players[id];
    expect([...p.hand].sort()).toEqual(['rage', 'stamina']);
    expect(p.movePoints).toBe(2);
    expect(p.playArea).toEqual(['march', 'tranquility']);
    expect(p.deck).toEqual(['swiftness', 'determination']);
    g.undo();
    p = g.state.players[id];
    expect([...p.hand].sort()).toEqual(['march', 'rage', 'stamina']);
    expect(p.movePoints).toBe(0);
    expect(p.playArea).toEqual(['tranquility']);
    // Only the draw is left, and it stays.
    expect(g.canUndo()).toBe(false);
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'fixed' });
    // The turn goes on from here as from any other point.
    play(g, 'stamina', 'basic');
    expect(g.state.players[id].movePoints).toBe(2);
  });

  it('reaches back across the phases of a fight, and the blocks are played out again', () => {
    const { g, id } = turn(['determination', 'tranquility'], ['rage', 'march', 'improvisation']);
    const s = g.state;
    s.players[id].crystals.blue = 1;
    s.hexes['1,0'].enemy = 'prowlers';
    s.hexes['1,0'].rampaging = 'orc';
    g.act({ type: 'challenge', targets: ['1,0'] });
    g.act({ type: 'endPhase' });
    play(g, 'determination', 'strong');
    g.act(g.legal().find((a) => a.type === 'block')!);
    while (g.state.combat && g.state.combat.phase !== 'attack') g.act({ type: 'endPhase' });
    play(g, 'tranquility', 'basic', draws);
    expect(g.state.players[id].hand).toContain('improvisation');
    // Undo, again and again: every move but the draw can go.
    let n = 0;
    while (g.canUndo() && n < 10) { g.undo(); n++; }
    const p = g.state.players[id];
    expect(p.hand).toContain('determination');
    expect(p.hand).toContain('improvisation');
    expect(p.playArea).toEqual(['tranquility']);
    expect(p.crystals.blue).toBe(1);
    expect(p.woundsThisTurn).toBe(0);
    // A rampaging enemy is face up already, so even the challenge goes: the draw is all that stays.
    expect(g.state.combat).toBeNull();
    expect(g.moves.map((m) => m.action.type)).toEqual(['playCard']);
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'fixed' });
  });

  it('cannot take back what a later reveal needs, and says which move needs it', () => {
    // A space beside the land's edge, and one next to it that can be walked to for 2 Move.
    const { g, id } = turn(['march', 'stamina'], ['rage']);
    const s = g.state;
    const p = s.players[id];
    s.time = 'day';
    let from: [number, number] | null = null;
    let to: [number, number] | null = null;
    for (const h of Object.values(s.hexes)) {
      Object.assign(p, { q: h.q, r: h.r, movePoints: 9 });
      if (!legalActions(s).some((a) => a.type === 'explore')) continue;
      for (const x of Object.values(s.hexes)) {
        if (hex(x.q, x.r, h) !== 1) continue;
        Object.assign(p, { q: x.q, r: x.r, movePoints: 2 });
        if (legalActions(s).some((a) => a.type === 'move' && !a.fly && a.q === h.q && a.r === h.r)) { from = [x.q, x.r]; to = [h.q, h.r]; break; }
      }
      if (from) break;
    }
    expect(from && to).toBeTruthy();
    Object.assign(p, { q: from![0], r: from![1], movePoints: 0 });
    play(g, 'march', 'basic');
    g.act({ type: 'move', q: to![0], r: to![1] });
    play(g, 'stamina', 'basic');
    g.act(g.legal().find((a) => a.type === 'explore')!);
    expect(g.lastFixed).toBe(true);
    // Stamina paid for the exploring, the step got the hero there, March paid for the step.
    const plan = g.undoPlan();
    expect(plan).toMatchObject({ ok: false, why: 'needs', index: 2, blocker: 3 });
    expect(g.canUndo()).toBe(false);
  });

  it('cannot take back a move that would change what a later draw shows', () => {
    // Meditation (strong) puts two cards from the discard pile on top of the deck; Tranquility then draws one.
    const { g, id } = turn(['meditation', 'tranquility'], ['stamina', 'swiftness']);
    const s = g.state;
    s.time = 'night';
    Object.assign(s.players[id], { discard: ['rage', 'march'], blackTokens: 1 });
    s.players[id].crystals.green = 1;
    play(g, 'meditation', 'strong', (a) => a.ops.filter((o) => o.op === 'undiscard').length === 2);
    play(g, 'tranquility', 'basic', draws);
    expect(['rage', 'march']).toContain(g.state.players[id].hand[0]);
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'reveal', index: 0, blocker: 1 });
  });

  it('takes back the latest move at once, as before, when nothing was revealed after it', () => {
    const { g, id } = turn(['march', 'stamina'], ['rage']);
    const start = g.state;
    play(g, 'march', 'basic');
    const mid = g.state;
    play(g, 'stamina', 'basic');
    expect(g.undo()).toMatchObject({ index: 1, replaced: 1 });
    expect(g.state).toBe(mid);
    g.undo();
    expect(g.state).toBe(start);
    expect(g.state.players[id].hand).toEqual(['march', 'stamina']);
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'empty' });
  });

  it('keeps nothing from a turn once play has passed to another hero', () => {
    const { g, id } = turn(['march', 'stamina'], ['rage', 'swiftness', 'tranquility', 'promise', 'threaten']);
    play(g, 'march', 'basic');
    g.act({ type: 'endTurn' });
    while (currentPlayerId(g.state) === id) g.act(g.legal().find((a) => a.type === 'finishTurn')!);
    expect(g.moves).toHaveLength(0);
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'empty' });
  });
});
