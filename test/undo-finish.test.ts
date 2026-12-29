// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { connect } from '../src/net/platform';
import { canon, type Entry, type GameInfo } from '../src/net/protocol';
import { Session, freshGame, resolve } from '../src/net/session';
import { Hub } from './fakeclaude';

// "White player is stuck after undoing and cannot do anything!!!" and "it's possible he accidentally clicked end turn
// when he meant to click undo. Shouldn't you be able to undo out of this though??" (Sam, 2026-12-28, of an online game
// with three players): the end of a hero's actions could never be taken back, whatever it did.
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const undoButton = () => document.getElementById('undo') as HTMLButtonElement;
const saved = () => JSON.parse(localStorage.getItem('mw-save')!);
const button = (words: RegExp) => [...document.querySelectorAll<HTMLElement>('.turnbox [data-act], [data-act]')].find((b) => words.test(b.textContent ?? ''));
const basic = (g: Game, card: string): Action => g.legal().find((a) => a.type === 'playCard' && a.mode === 'basic' && g.state.players[currentPlayerId(g.state)!].hand[a.handIndex] === card)!;

function start(set: (s: GameState) => void = () => {}): GameState {
  let s = createGame({ seed: 3, players: ['Norowas', 'Krang', 'Tovak'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  s.time = 'day';
  Object.assign(s.players[0], { hand: ['swiftness', 'march', 'rage', 'improvisation', 'mana-draw'], deck: Array(11).fill('march'), discard: [] });
  set(s);
  return s;
}

describe('taking back the end of the actions', () => {
  it('goes back to the turn, and then to the play before it (Sam\'s own game)', () => {
    const first = start();
    const g = new Game(first);
    g.act(basic(g, 'swiftness'));
    const played = g.state;
    g.act({ type: 'endTurn' });
    expect(g.state.endOfTurn).not.toBeNull();
    expect(g.lastFixed).toBe(false);
    g.act(g.legal().find((a) => a.type === 'tidy')!);
    g.undo();
    expect(g.undoPlan()).toMatchObject({ ok: true, index: 1 });
    g.undo();
    expect(g.state).toBe(played);
    g.undo();
    expect(g.state).toBe(first);
    expect(g.canUndo()).toBe(false);
  });

  it('also while holding a die from Mana Steal that is not used yet, and not once it is', () => {
    const steal = (s: GameState) => { Object.assign(s.source[0], { color: 'white', takenBy: 0 }); s.players[0].tactic = 3; s.players[0].stolenDie = 0; };
    const first = start(steal);
    const g = new Game(first);
    g.act(basic(g, 'swiftness'));
    g.act({ type: 'endTurn' });
    expect(g.lastFixed).toBe(false);
    g.undo();
    g.undo();
    expect(g.state).toBe(first);
    const used = new Game(start((s) => { steal(s); s.players[0].stolenUsed = true; }));
    used.act(basic(used, 'swiftness'));
    used.act({ type: 'endTurn' });
    expect(used.lastFixed).toBe(true);
  });

  it('is not open once a die was rolled, a Skill or an Artifact was drawn, or the turn has passed', () => {
    const ends = (set: (s: GameState) => void, before?: (g: Game) => Action): Game => {
      const g = new Game(start(set));
      g.act(before ? before(g) : basic(g, 'swiftness'));
      g.act({ type: 'endTurn' });
      return g;
    };
    const level = ends((s) => { s.players[0].fame = 3; });
    expect(level.state.players[0].pending[0].kind).toBe('levelUp');
    expect(level.lastFixed).toBe(true);
    const artifact = ends((s) => { s.players[0].rewards = ['artifact']; });
    expect(artifact.lastFixed).toBe(true);
    const roll = ends((s) => { s.players[0].rewards = ['crystalRoll']; });
    expect(roll.lastFixed).toBe(true);
    // A reward picked from what already lies open draws nothing.
    const spell = ends((s) => { s.players[0].rewards = ['spell']; });
    expect(spell.state.players[0].pending[0].kind).toBe('spell');
    expect(spell.undoPlan()).toMatchObject({ ok: true, index: 1 });
    // Nothing left in hand to throw away: the cards are drawn at once and the next hero plays.
    const none = ends((s) => { s.players[0].hand = ['swiftness']; });
    expect(currentPlayerId(none.state)).not.toBe(0);
    expect(none.canUndo()).toBe(false);
  });

  it('is said in an online record only where Undo used to mean something else, and old records mean what they did', () => {
    const lines: string[] = [];
    const info = { seed: 3, rounds: 6, rules: 9, seats: ['Norowas', 'Krang', 'Tovak'].map((hero) => ({ hero, kind: 'local', who: null, name: hero })) } as unknown as Parameters<typeof freshGame>[0];
    const g = freshGame(info);
    const say = (e: Entry): void => { lines.push(canon(e)); if (e.type === 'undo') g.undo(e); else g.act(e); };
    while (g.state.phase === 'tactics') say(g.legal()[0]);
    const side = () => g.legal().find((a) => a.type === 'playCard' && a.mode === 'sidewaysMove')!;
    say(side());
    expect(g.undoEntry()).toEqual({ type: 'undo' });
    say(side());
    const two = g.state;
    say({ type: 'endTurn' });
    // Undo of old took back the second card from under the end of the actions; today's takes back the end first.
    expect(g.undoEntry()).toEqual({ type: 'undo', end: true });
    const then = lines.slice();
    say({ type: 'undo', end: true });
    expect(g.state).toBe(two);
    const replay = (all: string[]): Game => {
      const b = freshGame(info);
      for (const l of all) { const e = resolve(b, l, true)!; expect(e, l).not.toBeNull(); if (e.type === 'undo') b.undo(e); else b.act(e); }
      return b;
    };
    expect(canon(replay(lines).state)).toBe(canon(two));
    const old = replay([...then, '{"type":"undo"}']);
    expect(old.state.endOfTurn).not.toBeNull();
    expect(old.moves.filter((m) => m.action.type === 'playCard')).toHaveLength(1);
  });
});

describe('taking back the end of the actions on the screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useRealTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
  });
  const show = async (s: GameState) => {
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
    await import('../src/ui/main');
    click(document.getElementById('ready') ?? document.body);
  };

  it('the button has no padlock where it can be taken back, and Undo does it, a reload in between included', async () => {
    await show(start());
    click(document.querySelector('.hand .card[data-cardid="swiftness"] .zone.basic'));
    expect(button(/Finish actions/)!.querySelector('.lock')).toBeNull();
    click(button(/Finish actions/));
    expect(saved().state.endOfTurn).not.toBeNull();
    expect(button(/End turn/)!.querySelector('.lock')).not.toBeNull();
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await import('../src/ui/main');
    click(document.getElementById('ready') ?? document.body);
    expect(undoButton().disabled).toBe(false);
    click(undoButton());
    expect(saved().state.endOfTurn).toBeNull();
    expect(saved().log).toHaveLength(1);
    click(undoButton());
    expect(saved().state.players[0].hand).toContain('swiftness');
    expect(saved().log).toHaveLength(0);
    // The turn played on from there is one turn for Replay.
    click(document.querySelector('.hand .card[data-cardid="swiftness"] .zone.basic'));
    click(button(/Finish actions/));
    click(undoButton());
    click(document.querySelector('.hand .card[data-cardid="march"] .zone.basic'));
    click(button(/Finish actions/));
    click(button(/End turn/));
    const turn = saved().turns.find((t: { pid: number }) => t.pid === 0);
    expect(turn.steps.map((x: { action: Action }) => x.action.type)).toEqual(['playCard', 'playCard', 'endTurn', 'finishTurn']);
    expect(turn.ended).toBe(true);
  }, 30000);

  it('keeps the padlock where a die would be rolled', async () => {
    await show(start((s) => { s.players[0].rewards = ['crystalRoll']; }));
    click(document.querySelector('.hand .card[data-cardid="swiftness"] .zone.basic'));
    expect(button(/Claim your reward/)!.querySelector('.lock')).not.toBeNull();
  });
});

describe('taking back the end of the actions in an online game', () => {
  it('a guest who pressed Finish actions by mistake takes it back, and the card before it, on every page', async () => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
    const hub = new Hub();
    const hooks = (of: () => Session) => ({ load() {}, changed() {}, apply(e: Entry) { const g = of().game!; if (e.type === 'undo') g.undo(e); else g.act(e); return 0; } });
    const hostNet = (await connect(hub.viewer({ id: 'u_owner', level: 'admin' })))!;
    let host!: Session;
    host = Session.host(hostNet, hooks(() => host), { seats: ['Krang', 'Norowas', 'Tovak'].map((hero, i) => ({ hero, kind: i ? 'remote' as const : 'local' as const, who: null, name: '' })), seed: 4, rounds: 2 }, 'Kim');
    // The third player, elsewhere and without a screen.
    const thirdNet = (await connect(hub.viewer({ id: 'u_third', guest: true })))!;
    let games: GameInfo[] = [];
    thirdNet.watchGames((g) => { games = g; });
    await vi.advanceTimersByTimeAsync(100);
    let third!: Session;
    third = Session.join(thirdNet, hooks(() => third), games[0], 'Lou');
    third.take(2);

    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_friend', guest: true });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(200);
    click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Join as Norowas'));
    await vi.advanceTimersByTimeAsync(200);
    host.start();
    await vi.advanceTimersByTimeAsync(300);

    const others = async () => {
      for (let i = 0; i < 400 && currentPlayerId(host.game!.state) !== 1; i++) {
        const s = currentPlayerId(host.game!.state) === 0 ? host : third;
        const legal = s.game!.legal();
        const a = legal.find((x) => ['endTurn', 'finishTurn', 'tactic'].includes(x.type)) ?? legal[0];
        s.game!.act(a); s.local(a);
        await vi.advanceTimersByTimeAsync(100);
      }
    };
    await others();
    if (host.game!.state.phase === 'tactics') {
      click(document.querySelector('[data-act]'));
      await vi.advanceTimersByTimeAsync(300);
      await others();
    }
    expect(host.game!.state.phase).toBe('turns');
    const before = canon(host.game!.state);
    const sideways = () => { click(document.querySelector('.hand [data-side]')); click(document.querySelector('.hand .sidemenu button')); };
    const hand = () => host.game!.state.players[1].hand.length;
    const had = hand();
    sideways();
    await vi.advanceTimersByTimeAsync(300);
    sideways();
    await vi.advanceTimersByTimeAsync(300);
    const two = canon(host.game!.state);
    expect(hand()).toBe(had - 2);
    click(button(/Finish actions/));
    await vi.advanceTimersByTimeAsync(300);
    expect(host.game!.state.endOfTurn).not.toBeNull();
    expect(undoButton().disabled).toBe(false);
    for (const want of [two, null, before]) {
      click(undoButton());
      await vi.advanceTimersByTimeAsync(300);
      if (want) expect(canon(host.game!.state)).toBe(want);
      expect(canon(third.game!.state)).toBe(canon(host.game!.state));
    }
    expect(host.log.slice(-3)).toEqual(['{"end":true,"type":"undo"}', '{"type":"undo"}', '{"type":"undo"}']);
    // And the turn is played on from there.
    sideways();
    await vi.advanceTimersByTimeAsync(300);
    click(button(/Finish actions/));
    await vi.advanceTimersByTimeAsync(300);
    click(button(/End turn/));
    await vi.advanceTimersByTimeAsync(300);
    expect(currentPlayerId(host.game!.state)).not.toBe(1);
    expect(canon(third.game!.state)).toBe(canon(host.game!.state));
    expect(hub.errors).toEqual([]);
    vi.useRealTimers();
  }, 60000);
});
