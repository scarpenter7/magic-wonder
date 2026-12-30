// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type Action, type GameState, type Player } from '../src/engine';
import { leftover, influenceUses, moveUses } from '../src/ui/leftover';

// "When ending turn, if there are leftover movement or influence, display a warning panel and ask for confirmation."
// (Sam, 2026-12-29). And of panels: "try to think about what would be useful for the user to know before making
// decisions" (2026-12-30): it says what is left, and what that could still do from here.

function turn(tweak: (p: Player, s: GameState) => void = () => undefined, time: 'day' | 'night' = 'day'): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.time = time;
  s.turnIndex = s.turnOrder.indexOf(0);
  Object.assign(s.players[0], { hand: ['march', 'stamina', 'rage'], deck: ['march', 'stamina', 'promise', 'march', 'stamina', 'rage'], discard: [], units: [], skills: [], cardsUsed: 1, actionsTaken: 1, movePoints: 0, influencePoints: 0 });
  Object.assign(s.players[1], { q: 0, r: -1 });
  tweak(s.players[0], s);
  return s;
}
/** The hero at a village, with these Units for hire. */
const village = (more: (p: Player, s: GameState) => void) => turn((p, s) => {
  Object.assign(s.hexes[`${p.q},${p.r}`], { site: 'village' });
  s.offers.units = ['peasants', 'foresters'];
  more(p, s);
});
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const click = (el: Element | null | undefined, more: MouseEventInit = {}) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...more })); };
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const mine = () => saved().players[0];
const end = () => [...document.querySelectorAll('.turnbox [data-act]')].find((b) => /Finish actions|End turn|End your last turn|Level up|Announce/.test(b.textContent!));
const warning = () => document.querySelector<HTMLElement>('[data-leftover]');
const title = () => warning()!.querySelector('.phead2 b')!.textContent;
const uses = (what: 'move' | 'influence') => [...warning()!.querySelectorAll(`[data-left="${what}"] li`)].map((x) => x.textContent!);
const anyway = () => warning()!.querySelector('[data-leaveanyway]');
const keep = () => warning()!.querySelector('[data-keepplaying]');

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  vi.useFakeTimers();
  vi.resetModules();
  localStorage.clear();
});

describe('Move or Influence left over as the turn ends', () => {
  it('is asked about before the actions are finished; Keep playing changes nothing', async () => {
    await show(turn((p) => { p.movePoints = 3; p.influencePoints = 2; }));
    expect(warning()).toBeNull();
    click(end());
    expect(title()).toBe('You still have Move 3 and Influence 2');
    expect(saved().endOfTurn).toBeNull();
    // The spaces in reach stay lit beside it.
    expect(warning()!.parentElement!.matches('.side')).toBe(true);
    expect(document.querySelectorAll('#map [data-move], #map [data-walk]').length).toBeGreaterThan(0);
    click(keep());
    expect(warning()).toBeNull();
    expect(mine()).toMatchObject({ movePoints: 3, influencePoints: 2 });
    expect(saved().endOfTurn).toBeNull();
  });

  it('ends the turn at the second word, is not asked again at End turn, and Undo still takes it back', async () => {
    await show(turn((p) => { p.movePoints = 3; }));
    click(end());
    expect(anyway()!.textContent).toContain('Finish actions anyway');
    // It is the very action the turn box offers, and its padlock says the same.
    expect(anyway()!.getAttribute('data-act')).toBe(end()!.getAttribute('data-act'));
    expect(!!anyway()!.querySelector('.lock')).toBe(!!end()!.querySelector('.lock'));
    expect(warning()!.querySelector('.psum')!.textContent).toBe('Undo can still take this back until you end your turn');
    click(anyway());
    expect(saved().endOfTurn).not.toBeNull();
    expect(mine().movePoints).toBe(0);
    expect(warning()).toBeNull();
    click(document.getElementById('undo'));
    expect(mine().movePoints).toBe(3);
    expect(warning()).toBeNull();
    // Asked afresh the next time, and then the last End turn goes through at once.
    click(end());
    click(anyway());
    click(end());
    expect(warning()).toBeNull();
    expect(saved().turnOrder[saved().turnIndex]).toBe(1);
  });

  it('makes the same move as ever: nothing about the warning is in the game', async () => {
    const s = turn((p) => { p.movePoints = 3; });
    await show(s);
    click(end());
    click(anyway());
    expect(saved()).toEqual(JSON.parse(JSON.stringify(applyAction(s, { type: 'endTurn' }).state)));
  });

  it('says nothing where nothing is left', async () => {
    await show(turn());
    click(end());
    expect(warning()).toBeNull();
    expect(saved().endOfTurn).not.toBeNull();
  });

  it('Esc keeps playing; Enter does not end the turn', async () => {
    await show(turn((p) => { p.movePoints = 3; }));
    click(end());
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(warning()).not.toBeNull();
    expect(saved().endOfTurn).toBeNull();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(warning()).toBeNull();
    expect(mine().movePoints).toBe(3);
  });

  it('the second click of a double click answers nothing', async () => {
    await show(turn((p) => { p.movePoints = 3; }));
    const spot = { detail: 1, clientX: 500, clientY: 500 };
    click(end(), spot);
    click(anyway(), { ...spot, detail: 2 });
    expect(warning()).not.toBeNull();
    expect(saved().endOfTurn).toBeNull();
    click(keep(), { ...spot, detail: 2 });
    expect(warning()).not.toBeNull();
    vi.advanceTimersByTime(600);
    click(anyway(), spot);
    expect(saved().endOfTurn).not.toBeNull();
  });

  it('goes away when a card is taken up instead', async () => {
    await show(turn((p) => { p.movePoints = 3; p.hand = ['improvisation', 'march', 'rage']; }));
    click(end());
    click(document.querySelector('.hand .card[data-cardid="improvisation"] .zone.basic'));
    expect(warning()).toBeNull();
    expect(document.querySelector('.cardpanel')).not.toBeNull();
  });

  it('is not asked in a replay or of a computer player', async () => {
    const s = turn((p) => { p.movePoints = 3; p.controller = 'ai'; });
    await show(s);
    vi.advanceTimersByTime(4000);
    expect(warning()).toBeNull();
  });
});

describe('what it says can still be done', () => {
  const sayMove = (s: GameState) => moveUses(s, legalActions(s));

  it('names the places in reach and what exploring costs', () => {
    const s = turn((p) => { p.movePoints = 9; });
    const said = sayMove(s).join('. ');
    expect(said).toMatch(/spaces are in reach, lit on the map/);
    expect(said).toMatch(/Among them: .*\(\d+ Move\)/);
  });

  it('with too little for any step, says how much more would do and where it could come from', () => {
    const s = turn((p) => { p.movePoints = 1; });
    expect(legalActions(s).some((a) => a.type === 'move')).toBe(false);
    expect(sayMove(s)).toEqual([expect.stringMatching(/^Not enough for the next space: \d more Move would do, and a card can still add some$/)]);
    const bare = turn((p) => { p.movePoints = 1; p.hand = []; });
    expect(sayMove(bare)).toEqual([expect.stringMatching(/^Not enough for the next space: \d more Move would do$/)]);
  });

  it('names the Units that can be paid for, and healing for a Wound', async () => {
    await show(village((p) => { p.influencePoints = 5; p.hand.push('wound'); }));
    click(end());
    expect(uses('influence')).toEqual(['Recruit Peasants (4) or Foresters (5)', 'Buy healing: 3 Influence a point · 1 Wound to heal']);
  });

  it('says why nothing can be bought, and that a card could still help', async () => {
    await show(village((p) => { p.influencePoints = 2; }));
    click(end());
    expect(uses('influence')).toEqual(['Recruit: needs 4 Influence (you have 2)', 'Buy healing: no Wounds to heal', 'A card can still add Influence']);
  });

  it('away from everybody, says that there is nobody to deal with', () => {
    const s = turn((p) => { p.influencePoints = 4; });
    expect(influenceUses(s, legalActions(s), null)).toEqual(['There is nobody here to deal with']);
  });

  it('counts Influence as the counter shows it: Reputation in, and nothing below 1', async () => {
    await show(village((p) => { p.influencePoints = 3; p.reputation = 3; }));
    click(end());
    expect(title()).toBe('You still have Influence 4');
  });
  it('does not ask where a bad Reputation leaves nothing, nor for a good one alone', async () => {
    await show(village((p) => { p.influencePoints = 1; p.reputation = -5; }));
    click(end());
    expect(warning()).toBeNull();
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    await show(village((p) => { p.reputation = 5; }));
    click(end());
    expect(warning()).toBeNull();
  });
});

describe('when it is asked', () => {
  const asks = (s: GameState, a: Action) => leftover(a, s, legalActions(s), s.players[0].influencePoints);
  const END: Action = { type: 'endTurn' };
  const ANNOUNCE: Action = { type: 'announceEndOfRound' };

  it('announcing the end of the Round also ends the turn, and loses what a Skill had brought', async () => {
    const s = turn((p) => { p.deck = []; p.cardsUsed = p.actionsTaken = 0; p.movePoints = 2; });
    expect(asks(s, ANNOUNCE)).toEqual({ move: 2, influence: 0 });
    await show(s);
    click(end());
    expect(anyway()!.textContent).toContain('Announce anyway');
    expect(anyway()!.querySelector('.lock')).not.toBeNull();
    expect(saved().endAnnouncedBy).toBeNull();
    click(anyway());
    expect(saved().endAnnouncedBy).toBe(0);
  });

  it('but not where announcing is all that is left to do', () => {
    const s = turn((p) => { p.deck = []; p.hand = []; p.cardsUsed = p.actionsTaken = 0; p.movePoints = 2; });
    expect(legalActions(s)).toEqual([ANNOUNCE]);
    expect(asks(s, ANNOUNCE)).toBeNull();
  });

  it('not after a rest or the turn\'s action, when the points are of no more use', () => {
    expect(asks(turn((p) => { p.movePoints = 2; p.rested = true; }), END)).toBeNull();
    expect(asks(turn((p) => { p.movePoints = 2; p.actionDone = true; }), END)).toBeNull();
    expect(asks(turn((p) => { p.movePoints = 2; }), END)).toEqual({ move: 2, influence: 0 });
    // Dealing with the locals leaves Influence that can still be spent.
    expect(asks(turn((p) => { p.influencePoints = 2; p.interacted = true; }), END)).toEqual({ move: 0, influence: 2 });
  });

  it('never for anything but the end of the turn', () => {
    const s = turn((p) => { p.movePoints = 9; p.influencePoints = 9; });
    for (const a of legalActions(s)) if (a.type !== 'endTurn') expect(asks(s, a), a.type).toBeNull();
  });
});
