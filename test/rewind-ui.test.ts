// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';
import { connect } from '../src/net/platform';
import { canon, type Entry, type GameInfo } from '../src/net/protocol';
import { Session } from '../src/net/session';
import { Hub } from './fakeclaude';

// The list of turns, what goes, and the banner (Sam, 2026-12-30), at one screen and between pages.
const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
const $ = (s: string) => document.querySelector<HTMLElement>(s);
const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
const words = (s: string) => $(s)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
const logged = () => (($('[data-fold="log"] .log') ?? $('.log'))?.innerHTML ?? '').split('<br>').map((l) => { const d = document.createElement('div'); d.innerHTML = l; return d.textContent!; }).filter(Boolean);
const saved = () => JSON.parse(localStorage.getItem('mw-save')!);
const choose = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; el!.dispatchEvent(new Event('change', { bubbles: true })); };
let seed = 7;
const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  vi.useFakeTimers();
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '', '/');
  seed = 7;
  delete (globalThis as { claude?: unknown }).claude;
});
/** The page is loaded on the game this browser keeps. (On Game Juggler it waits in the list of saved games.) */
async function open(): Promise<void> {
  document.body.innerHTML = '<div id="app"></div>';
  history.replaceState(null, '', '/');
  vi.resetModules();
  await import('../src/ui/main');
  if ($('#start')) { click($('[data-do="continue"]')); await vi.advanceTimersByTimeAsync(50); }
  if ($('#ready')) click($('#ready'));
}
/** Some moves at this screen, whoever's turn it is. */
async function wander(moves: number): Promise<void> {
  for (let i = 0; i < moves; i++) {
    if ($('#ready')) { click($('#ready')); continue; }
    if ($('[data-fightok]')) { click($('[data-fightok]')); await vi.advanceTimersByTimeAsync(100); continue; }
    const acts = all('[data-act], [data-move], [data-explore-go]:not([disabled]), [data-accept]');
    const ends = acts.filter((b) => /Finish actions|End turn|End your last turn|Tactic|^\d/.test(b.textContent ?? ''));
    const cards = all('.hand .zone:not(.none)');
    const from = ends.length && rand(3) === 0 ? ends : [...acts, ...cards];
    if (from.length) click(from[rand(from.length)]);
    await vi.advanceTimersByTimeAsync(120);
  }
}

describe('Rewind at one screen', () => {
  it('has nothing to go back to before the first move', async () => {
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: createGame({ seed: 5, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }] }), log: [], ai: { playouts: 60, maxMs: 300 } }));
    await open();
    expect($('#rewind')).toHaveProperty('disabled', true);
  });

  const table = (n: number): GameState => createGame({ seed: 5, players: [['Sam', 'Tovak'], ['Bo', 'Goldyx'], ['Kim', 'Krang'], ['Lee', 'Arythea']].slice(0, n).map(([name, hero]) => ({ name, hero, controller: 'human' as const })) });
  /** A game played on by the rules, kept as this screen keeps one, and opened. */
  async function played(n: number, enough: (g: Game) => boolean, undo: number, each: (g: Game) => void = () => {}): Promise<Game> {
    const start = table(n);
    const g = new Game(start);
    for (let i = 0; i < 9000 && !enough(g) && g.state.phase !== 'gameOver'; i++) {
      const l = g.legal();
      const keen = l.filter((a) => a.type !== 'endTurn' && a.type !== 'rest' && a.type !== 'announceEndOfRound');
      const from = keen.length && rand(5) ? keen : l;
      if (rand(undo) === 0 && g.canUndo()) g.undo(); else g.act(from[rand(from.length)]);
      each(g);
    }
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: [], ai: { playouts: 60, maxMs: 300 }, past: { start, lines: g.history.lines } }));
    await open();
    return g;
  }

  it('lists the turns, says what goes, goes back, and can be taken back until someone plays, a reload in between or not', async () => {
    const at = new Set<string>();
    await played(2, (g) => g.history.lines.length > 70 && !g.state.combat && !g.state.fought, 12, (g) => at.add(canon(g.state)));
    const end = canon(saved().state);
    click($('#rewind'));
    expect(words('.rewind .phead2 b')).toBe('Rewind the game');
    const turns = all('[data-rewindto]');
    expect(turns.length).toBeGreaterThan(4);
    // Nothing is done by looking: Esc puts it away.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect($('[data-rewindpanel]')).toBeNull();
    expect(canon(saved().state)).toBe(end);
    click($('#rewind'));
    click(all('[data-rewindto]')[3]);
    expect(words('.rewind .phead2 b')).toMatch(/^Go back to before (Sam|Bo)'s (turn|tactic) in Round \d\?$/);
    expect(all('.rwturn.goes')).toHaveLength(4);
    expect(words('.rewind .phead2 small')).toMatch(/^These 4 turns go: \d+ moves, by /);
    const n = all('.rwturn.goes small').reduce((sum, x) => sum + Number(/^(\d+) move/.exec(x.textContent!)![1]), 0);
    expect(words('[data-rewindgo]')).toBe(`Rewind ${n} moves`);
    const place = words('.rewind .phead2 b')!.slice('Go back to '.length, -1);
    click($('[data-rewindgo]'));
    if ($('#ready')) click($('#ready'));
    const back = canon(saved().state);
    expect(at.has(back)).toBe(true);
    expect(words('.rewindband')).toBe(`The game was rewoundBack to ${place}Take the rewind backOK`);
    expect(logged()[0]).toBe(`The players rewound the game to ${place}`);
    const told = logged().slice(1);

    // The page is loaded anew: the game, the banner and the way back are still there.
    await open();
    expect(canon(saved().state)).toBe(back);
    click($('[data-rewindback]'));
    if ($('#ready')) click($('#ready'));
    expect(canon(saved().state)).toBe(end);
    // The log says again what stands again.
    expect(logged()[0]).toBe('The players took the rewind back: the game goes on where it was');
    expect(logged()[1]).not.toBe(told[0]);
    expect(logged()).toContain(told[0]);
    expect(words('.rewindband')).toContain('The rewind was taken back');
    click($('[data-rewindread]'));
    expect($('.rewindband')).toBeNull();
    // Someone plays: that settles a rewind, and its banner goes.
    click($('#rewind'));
    click(all('[data-rewindto]')[2]);
    click($('[data-rewindgo]'));
    if ($('#ready')) click($('#ready'));
    expect($('[data-rewindback]')).not.toBeNull();
    const was = canon(saved().state);
    for (let i = 0; i < 20 && canon(saved().state) === was; i++) await wander(1);
    expect($('.rewindband')).toBeNull();
  }, 60000);

  it('to the very start of the game: it can be taken back too, a reload in between or not (seen on the live site)', async () => {
    await played(2, (g) => g.history.lines.length > 12 && !g.state.combat && !g.state.fought, 12);
    const end = canon(saved().state);
    for (const again of [false, true]) {
      click($('#rewind'));
      click(all('[data-rewindto]').at(-1));
      click($('[data-rewindgo]'));
      if ($('#ready')) click($('#ready'));
      if (again) await open();
      expect(saved().state.players.every((p: { tactic?: number }) => !p.tactic)).toBe(true);
      expect($('#rewind')).toHaveProperty('disabled', true);
      click($('[data-rewindback]'));
      if ($('#ready')) click($('#ready'));
      expect(canon(saved().state)).toBe(end);
    }
  }, 60000);

  it('a very long game keeps its newer turns, and still fits a saved game', async () => {
    const g = await played(4, (x) => JSON.stringify(x.history.lines).length > 100_000, 2);
    expect(g.state.phase).not.toBe('gameOver');
    expect(canon(saved().state)).toBe(canon(g.state));
    expect(JSON.stringify(saved().past).length).toBeLessThan(90_000);
    click($('#rewind'));
    expect(all('[data-rewindto]').length).toBeGreaterThan(5);
    click(all('[data-rewindto]').at(-1));
    click($('[data-rewindgo]'));
    expect($('[data-rewindgo]')).toBeNull();
  }, 60000);

  it('is not offered in the tutorial', async () => {
    const { startTutorial } = await import('../src/ui/main');
    startTutorial();
    expect($('.topbar')).not.toBeNull();
    expect($('#rewind')).toBeNull();
  });
});

describe('Rewind online', () => {
  /** This page and a friend's, both in a game this page or the friend created. */
  async function table(mine: 'creator' | 'player') {
    const hub = new Hub();
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_here', level: 'admin' });
    const net = (await connect(hub.viewer({ id: 'u_there', level: 'interact' })))!;
    let games: GameInfo[] = [];
    net.watchGames((g) => { games = g; });
    let there!: Session;
    const hooks = { load() {}, changed() {}, apply(e: Entry) { const g = there.game!; if (e.type === 'undo') g.undo(e); else if (e.type === 'rewind') g.rewind(e.to); else g.act(e); return 0; } };
    if (mine === 'player') there = Session.host(net, hooks, { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Tovak', kind: 'remote', who: null, name: '' }], seed: 4, rounds: 4 }, 'Robin');
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(80);
    if (mine === 'creator') {
      choose($('[data-row="1"] .ctl'), 'remote');
      ($('#seed') as HTMLInputElement).value = '4';
      click($('#start'));
      await vi.advanceTimersByTimeAsync(150);
      there = Session.join(net, hooks, games[0], 'Robin');
      there.take(1);
      await vi.advanceTimersByTimeAsync(250);
      click($('#go'));
    } else {
      click($('[data-game][data-do="join"], [data-game]'));
      await vi.advanceTimersByTimeAsync(250);
      expect(there.info.seats[1].who).toBe('u_here');
      there.start();
    }
    await vi.advanceTimersByTimeAsync(400);
    const play = async (moves: number) => {
      for (let i = 0, done = 0; i < moves * 6 && done < moves; i++) {
        const g = there.game!;
        const pid = currentPlayerId(g.state)!;
        if (there.control(pid) === 'local' && there.mayAct()) { const l = g.legal(); const ends = l.filter((a) => a.type === 'endTurn'); const a = (ends.length && rand(3) === 0 ? ends : l)[rand((ends.length && rand(3) === 0 ? ends : l).length)] ?? l[0]; g.act(a); there.local(a); done++; await vi.advanceTimersByTimeAsync(150); } else { await wander(1); done++; }
        await vi.advanceTimersByTimeAsync(150);
      }
      await vi.advanceTimersByTimeAsync(3000);
    };
    return { hub, there, play };
  }

  it('the creator rewinds from the list; everyone is told who did it', async () => {
    const { hub, there, play } = await table('creator');
    const { pastTurns } = await import('../src/ui/rewind');
    for (let i = 0; i < 6 && pastTurns(there.game!).length < 6; i++) await play(20);
    expect($('#rewind')).toHaveProperty('disabled', false);
    click($('#rewind'));
    click(all('[data-rewindto]')[2]);
    expect(words('.rewind .ptips')).toContain('Everyone in the game sees that you did this');
    expect($('.rewind .ptips .old')).toBeNull();
    click($('[data-rewindgo]'));
    await vi.advanceTimersByTimeAsync(1500);
    expect(words('.rewindband b')).toBe('You rewound the game');
    expect(there.log.at(-1)).toMatch(/^\{"to":\d+,"type":"rewind"\}$/);
    expect(there.game!.history.lines.at(-1)!.entry.type).toBe('rewind');
    click($('[data-rewindback]'));
    await vi.advanceTimersByTimeAsync(1500);
    expect(words('.rewindband b')).toBe('You took the rewind back');
    expect(there.log.length).toBe(there.game!.history.lines.length);
    expect(hub.errors).toEqual([]);
  }, 60000);

  it('another player has no such button, sees whose doing it was, and their Undo and Replay are of the game as it stands', async () => {
    const { there, play } = await table('player');
    await play(40);
    expect($('.topbar')).not.toBeNull();
    expect($('#rewind')).toBeNull();
    const { pastTurns } = await import('../src/ui/rewind');
    const turns = pastTurns(there.game!);
    const t = turns[turns.length - 4];
    there.game!.rewind(t.to);
    there.local({ type: 'rewind', to: t.to });
    await vi.advanceTimersByTimeAsync(2000);
    expect(words('.rewindband b')).toBe('Robin rewound the game');
    expect($('[data-rewindback]')).toBeNull();
    expect(logged()[0]).toMatch(/^Robin rewound the game to before /);
    // A turn that was there to be replayed and is gone is not offered: only turns that stand are.
    const over = new Set(pastTurns(there.game!).filter((x) => x.over && x.kind === 'turn').map((x) => x.pid));
    expect(new Set(all('[data-replay]:not([disabled])').map((b) => Number(b.dataset.replay)))).toEqual(over);
  }, 60000);
});
