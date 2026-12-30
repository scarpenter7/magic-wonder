// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, applyAction, createGame, legalActions, type Action, type GameState } from '../src/engine';
import { canon } from '../src/net/protocol';
import { resolve } from '../src/net/session';

// The Undo button where a card cannot go in pieces (Sam, 2026-12-30): what it takes back, and the reason beside it.

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const undo = () => document.getElementById('undo') as HTMLButtonElement;
const why = () => document.querySelector('.undowhy')?.textContent ?? '';
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;

/** A hero beside a dungeon, a Wound in hand and a wounded Unit, so that the Healing of a card waits to be spent. */
function start(hand: string[]): GameState {
  let s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  Object.assign(s, { turnIndex: s.turnOrder.indexOf(0), time: 'day' });
  for (const k of ['0,0', '1,0']) Object.assign(s.hexes[k], { terrain: 'plains' });
  s.hexes['1,0'].site = 'dungeon';
  Object.assign(s.players[0], { q: 0, r: 0, hand, deck: ['swiftness', 'rage'], discard: [], units: [{ id: 'peasants', spent: false, wounds: 1, damaged: false }] });
  return s;
}
/** The game on screen after these moves, opened as a kept game is: they are its turn so far. */
async function show(s: GameState, does: ((a: Action, s: GameState) => boolean)[]): Promise<Game> {
  const g = new Game(s);
  for (const want of does) g.act(g.legal().find((a) => want(a, g.state))!);
  localStorage.setItem('mw-visuals', 'midjourney');
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: [], ai: { playouts: 60, maxMs: 300 }, undo: { start: s, moves: g.moves.map((m) => m.action) } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  return g;
}
const card = (id: string) => (a: Action, s: GameState) => a.type === 'playCard' && a.mode === 'basic' && s.players[0].hand[a.handIndex] === id;
const kind = (type: Action['type']) => (a: Action) => a.type === type;
const step = (a: Action) => a.type === 'move' && a.q === 1 && a.r === 0;

describe('the Undo button and a card used in parts', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('is off once the Move of the card is spent on entering a dungeon, and says why the Healing stays too', async () => {
    await show(start(['refreshing-walk', 'wound']), [card('refreshing-walk'), kind('healWound'), step, kind('enterSite')]);
    expect(undo().disabled).toBe(true);
    expect(why()).toMatch(/^Cannot take back Move to .*: Enter the dungeon.* came after it and turned up .+\. "Heal a Wound in your hand" came from Refreshing Walk, which stays, so it stays too\.$/);
  });

  it('takes the card and its Healing back in one press where another card paid for the Move', async () => {
    await show(start(['march', 'refreshing-walk', 'wound']), [card('march'), card('refreshing-walk'), kind('healWound'), step, kind('enterSite')]);
    expect(undo().disabled).toBe(false);
    click(undo());
    expect([...saved().players[0].hand].sort()).toEqual(['refreshing-walk', 'wound']);
    expect(saved().combat).not.toBeNull();
    expect(undo().disabled).toBe(true);
  });

  it('names the card where the Healing is the latest thing in question', async () => {
    const s = start(['refreshing-walk', 'wound', 'tranquility']);
    s.players[0].skills = [{ id: 'krang-regenerate', flipped: false, usedThisTurn: false }] as never;
    s.players[0].crystals.red = 1;
    await show(s, [(a) => a.type === 'useSkill' && a.ops.some((o) => o.op === 'draw'), kind('healUnit'), (a, t) => card('tranquility')(a, t) && a.type === 'playCard' && a.ops.some((o) => o.op === 'draw')]);
    expect(undo().disabled).toBe(true);
    expect(why()).toMatch(/^Cannot take back "Heal Peasants" by itself: it came from Regenerate, which revealed something\.$/);
  });

  it('an online record says such an Undo in a way of its own, and every page reads it the same', () => {
    const play = (): Game => {
      const g = new Game(start(['march', 'refreshing-walk', 'wound']));
      for (const want of [card('march'), card('refreshing-walk'), kind('healWound'), step, kind('enterSite')]) g.act(g.legal().find((a) => want(a, g.state))!);
      return g;
    };
    const [mine, theirs] = [play(), play()];
    const line = canon(mine.undoEntry()!);
    expect(line).toBe('{"end":"whole","type":"undo"}');
    mine.undo();
    const read = resolve(theirs, line);
    expect(read).toEqual({ type: 'undo', end: 'whole' });
    theirs.undo(read as { type: 'undo' });
    expect(canon(theirs.state)).toBe(canon(mine.state));
    // Said twice, or where nothing can go, it is refused.
    expect(resolve(theirs, line)).toBeNull();
  });
});
