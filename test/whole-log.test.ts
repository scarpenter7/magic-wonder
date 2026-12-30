// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';
import { connect } from '../src/net/platform';
import type { Entry, GameInfo } from '../src/net/protocol';
import { Session } from '../src/net/session';
import { linesAsTurns, moreEarly, noEarly, olderLines, readEarly } from '../src/ui/wholelog';
import { Hub } from './fakeclaude';

// "Enhance the logs panel so that you can expand it to a much bigger panel and scroll all the way to down to the very
// first moves of the game. Make the logs navigable so that each line break differentiates player's turns" (Sam, 2026-12-30).
const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
const press = (key: string, on: EventTarget = document.activeElement ?? document) => on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
const $ = (s: string) => document.querySelector<HTMLElement>(s);
const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
const saved = () => JSON.parse(localStorage.getItem('mw-save')!);
/** The small log, newest first. */
const small = () => $('#app .log')!.innerHTML.split('<br>').map((l) => { const d = document.createElement('div'); d.innerHTML = l; return text(d)!; }).filter(Boolean);
const heads = () => all('.wl-turn h4 b').map((x) => x.textContent!);
/** The whole log, newest first, each line with its hero's name as in the small one. */
const whole = () => all('.wl-turn').flatMap((b) => { const who = /^(.*)'s (?:turn|Banners)$/.exec(b.querySelector('h4 b')?.textContent ?? '')?.[1]; return [...b.querySelectorAll('p')].map((p) => { const l = text(p)!; return who && !names.some((n) => l.startsWith(`${n}: `)) ? `${who}: ${l}` : l; }); });
const names = ['Sam', 'Bo', 'Kim', 'Lee'];
const open = () => { click($('[data-logopen]')); expect($('#wholelog')).not.toBeNull(); };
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
// (Each test loads a page of its own, whose keys would otherwise still be listened for in the next one.)
afterEach(() => { if ($('#wholelog')) press('Escape', window); });
async function load(): Promise<void> {
  if ($('#wholelog')) press('Escape', window);
  document.body.innerHTML = '<div id="app"></div>';
  history.replaceState(null, '', '/');
  vi.resetModules();
  await import('../src/ui/main');
  if ($('#start')) { click($('[data-do="continue"]')); await vi.advanceTimersByTimeAsync(50); }
  if ($('#ready')) click($('#ready'));
}
async function wander(moves: number): Promise<void> {
  for (let i = 0; i < moves; i++) {
    if ($('#ready')) { click($('#ready')); continue; }
    if ($('[data-fightok]')) { click($('[data-fightok]')); await vi.advanceTimersByTimeAsync(100); continue; }
    const acts = all('#app [data-act], #app [data-move], #app [data-explore-go]:not([disabled]), #app [data-accept]');
    const ends = acts.filter((b) => /Finish actions|End turn|End your last turn|Tactic|^\d/.test(b.textContent ?? ''));
    const cards = all('.hand .zone:not(.none)');
    const from = ends.length && rand(3) === 0 ? ends : [...acts, ...cards];
    if (from.length) click(from[rand(from.length)]);
    await vi.advanceTimersByTimeAsync(120);
  }
}
/** Back to an earlier turn and forth again. */
async function retold(): Promise<void> {
  click($('#rewind'));
  click(all('[data-rewindto]')[1]);
  click($('[data-rewindgo]'));
  if ($('#ready')) click($('#ready'));
  click($('[data-rewindback]'));
  if ($('#ready')) click($('#ready'));
}
const plain = (l: string) => l.replace(/\{[^|{}]*\|([^{}]*)\}/g, '$1').replace(/\s+/g, ' ');
const table = (n: number): GameState => createGame({ seed: 5, players: [['Sam', 'Tovak'], ['Bo', 'Goldyx'], ['Kim', 'Krang'], ['Lee', 'Arythea']].slice(0, n).map(([name, hero]) => ({ name, hero, controller: 'human' as const })) });
/** A game played on by the rules, kept as this screen keeps one, and opened. `kept`: what the save holds besides. */
async function played(n: number, enough: (g: Game) => boolean, undo: number, kept: (g: Game, start: GameState) => object = (g, start) => ({ past: { start, lines: g.history.lines } })): Promise<Game> {
  const start = table(n);
  const g = new Game(start);
  for (let i = 0; i < 9000 && !(enough(g) && !g.state.combat && !g.state.fought) && g.state.phase !== 'gameOver'; i++) {
    const l = g.legal();
    const keen = l.filter((a) => a.type !== 'endTurn' && a.type !== 'rest' && a.type !== 'announceEndOfRound');
    const from = keen.length && rand(5) ? keen : l;
    if (rand(undo) === 0 && g.canUndo()) g.undo(); else g.act(from[rand(from.length)]);
  }
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: [], ai: { playouts: 60, maxMs: 300 }, ...kept(g, start) }));
  await load();
  return g;
}

describe('the whole log at one screen', () => {
  it('goes back to the first move, each turn a block of its own under its hero, by Round, newest first', async () => {
    const g = await played(3, (x) => x.state.round > 1 && x.state.phase === 'turns' && x.history.lines.length > 160, 9);
    open();
    const { pastTurns } = await import('../src/ui/rewind');
    const turns = pastTurns(g).filter((t) => t.steps.length && t.kind === 'turn');
    expect(turns.length).toBeGreaterThan(10);
    // One block for each turn, in the same order: a break always means another turn.
    expect(heads().filter((x) => x.endsWith('turn'))).toEqual(turns.map((t) => `${g.state.players[t.pid].name}'s turn`).reverse());
    // The tactics of a Round are one block, with everyone's choice.
    const tactics = all('.wl-turn.wl-tactics');
    expect(tactics).toHaveLength(2);
    for (const t of tactics) expect([...new Set([...t.querySelectorAll('p')].map((p) => text(p)!.split(':')[0]))].sort()).toEqual(['Bo', 'Kim', 'Sam']);
    expect(all('.wl-rhead h3').map(text)).toEqual(['Round 2', 'Round 1']);
    // Every move that stands is there, down to the very first.
    expect(whole().length).toBeGreaterThanOrEqual(g.standing().filter((x) => x.line.entry.type !== 'undo').length - g.history.lines.filter((x) => x.entry.type === 'undo').length * 2);
    expect(whole().at(-1)).toMatch(/^Drawn by lot, the order to choose tactics: /);
    expect(text($('.wl-begins'))).toBe('The game began here.');
    // Only the turn under way says so.
    expect(all('.wl-turn.wl-now').length).toBeLessThanOrEqual(1);
  }, 60000);

  it.each([7, 21, 99])('says what the small log says, word for word (deal %i)', async (deal) => {
    seed = deal;
    await played(2, (x) => x.history.lines.length > 110, 7);
    // (Going back and taking that back has the small log told anew as well.)
    await retold();
    open();
    const own = small();
    expect(own).toHaveLength(40);
    expect(own.shift()).toMatch(/took the rewind back/);
    expect(whole().slice(1, own.length + 1)).toEqual(own);
  }, 60000);

  it('follows the game as it is played, and Undo takes a line off it', async () => {
    let s = table(2);
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    s = structuredClone(s);
    s.turnIndex = s.turnOrder.indexOf(0);
    Object.assign(s.players[0], { hand: ['threaten', 'march', 'rage'], deck: ['march', 'march', 'march', 'march', 'march', 'march'], discard: [] });
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
    await load();
    const shows = (lines: string[]) => { open(); expect(whole()).toEqual(lines); expect(small()).toEqual(lines); press('Escape'); };
    const play = async (card: string) => { click($(`.hand .card[data-cardid="${card}"] .zone.basic`)); await vi.advanceTimersByTimeAsync(300); };
    shows([]);
    await play('threaten');
    await play('march');
    shows(['Sam: March (basic): Move 2', 'Sam: Threaten (basic): Influence 2']);
    click($('#undo'));
    shows(['Sam: Threaten (basic): Influence 2']);
    open();
    expect(all('.wl-turn.wl-now h4 b').map(text)).toEqual(["Sam's turn"]);
  }, 60000);

  it('shows one hero alone, and goes to a Round, the newest move and the first', async () => {
    await played(3, (x) => x.state.round > 1 && x.state.phase === 'turns' && x.history.lines.length > 100, 9);
    open();
    expect(all('[data-wl-go]').map(text)).toEqual(['Newest', 'Round 2', 'Round 1', 'First moves']);
    click(all('[data-wl-only]').find((b) => text(b) === 'Kim'));
    expect(new Set(heads())).toEqual(new Set(["Kim's turn", 'Tactics chosen']));
    expect(all('.wl-turn.wl-tactics p').every((p) => text(p)!.startsWith('Kim: '))).toBe(true);
    expect($('[data-wl-only][aria-pressed="true"]')!.textContent).toBe('Kim');
    click($('[data-wl-only=""]'));
    expect(new Set(heads()).size).toBe(4);
    // (jsdom has no layout: where each button goes is what can be told here.)
    const at: string[] = [];
    all('.wl-round').forEach((r) => { r.scrollIntoView = () => { at.push(r.dataset.k!); }; });
    click($('[data-wl-go="r1"]'));
    expect(at).toEqual(['r1']);
    Object.defineProperty($('.wl-body')!, 'scrollHeight', { value: 5000 });
    click($('[data-wl-go="end"]'));
    expect($('.wl-body')!.scrollTop).toBe(5000);
    click($('[data-wl-go="top"]'));
    expect($('.wl-body')!.scrollTop).toBe(0);
  }, 60000);

  it('opens from the heading without folding the small log, and closes by its button, Esc and a click beside it; no key plays the game behind it', async () => {
    await played(2, (x) => x.history.lines.length > 30, 9);
    const before = JSON.stringify(saved().state);
    for (const shut of [() => click($('[data-wl-close]')), () => press('Escape'), () => click($('#wholelog'))]) {
      open();
      expect($('[data-fold="log"]')!.classList.contains('closed')).toBe(false);
      press('Enter', document.body);
      shut();
      expect($('#wholelog')).toBeNull();
    }
    expect(JSON.stringify(saved().state)).toBe(before);
  }, 60000);

  it('a space named in it is shown on the map, and the log opens again where it was left', async () => {
    await played(2, (x) => x.history.lines.length > 90 && x.state.phase === 'turns', 9);
    open();
    click(all('[data-wl-only]').find((b) => text(b) === 'Bo'));
    const link = $('#wholelog [data-place]')!;
    const place = link.dataset.place!;
    Object.defineProperty($('.wl-body')!, 'scrollHeight', { value: 900 });
    $('.wl-body')!.scrollTop = 250;
    link.focus();
    press('Enter');
    expect($('#wholelog')).toBeNull();
    expect($('.inspect')).not.toBeNull();
    expect($(`#map [data-hex="${place}"]`)).not.toBeNull();
    open();
    expect($('[data-wl-only][aria-pressed="true"]')!.textContent).toBe('Bo');
    press('Escape');
    // Closed by hand, it opens at the newest move, everyone's.
    open();
    expect($('[data-wl-only][aria-pressed="true"]')!.textContent).toBe('Everyone');
  }, 60000);

  it('a card named in it shows the card, as in the small log', async () => {
    await played(2, (x) => x.history.lines.length > 60, 9);
    open();
    const card = $('#wholelog .cardname[data-tip]')!;
    const { showTip } = await import('../src/ui/tooltip');
    showTip(card);
    expect($('.tiplayer, .tip')).not.toBeNull();
  }, 60000);

  it('a rewind is told where the game went on, and what was taken back is not listed', async () => {
    await played(2, (x) => x.history.lines.length > 70, 9);
    open();
    const n = all('.wl-turn').length;
    press('Escape');
    click($('#rewind'));
    click(all('[data-rewindto]')[3]);
    click($('[data-rewindgo]'));
    if ($('#ready')) click($('#ready'));
    open();
    expect(text($('.wl-turn.wl-game p'))).toBe('The players rewound the game to here');
    expect(all('.wl-turn').length).toBeLessThan(n);
    press('Escape');
    click($('[data-rewindback]'));
    if ($('#ready')) click($('#ready'));
    open();
    expect(text($('.wl-turn.wl-game p'))).toBe('The players took the rewind back: the game goes on where it was');
    expect(all('.wl-turn').length).toBe(n + 1);
  }, 60000);

  it('a very long game, whose history no longer fits its save, still tells its first turns', async () => {
    const g = await played(4, (x) => JSON.stringify(x.history.lines).length > 100_000, 2);
    expect(g.state.phase).not.toBe('gameOver');
    const { pastTurns } = await import('../src/ui/rewind');
    const turns = pastTurns(g).filter((t) => t.steps.length && t.kind === 'turn').map((t) => `${g.state.players[t.pid].name}'s turn`).reverse();
    for (const again of [false, true]) {
      if (again) await load();
      expect(JSON.stringify(saved().past).length).toBeLessThan(90_000);
      expect(saved().early.turns.length).toBeGreaterThan(5);
      open();
      expect(heads().filter((x) => x.endsWith('turn'))).toEqual(turns);
      expect(whole().at(-1)).toMatch(/^Drawn by lot/);
      expect(text($('.wl-begins'))).toBe('The game began here.');
      press('Escape');
    }
  }, 90000);

  it('a game begun before histories were kept tells the lines it still has, and says that its first moves are gone', async () => {
    await played(2, (x) => x.history.lines.length > 130 && x.state.phase === 'turns', 9);
    await retold();
    // As such a page kept it: the last 60 lines, and nothing to go back to.
    const kept = saved();
    kept.log = kept.log.filter((l: string) => !/rewind back/.test(l));
    kept.log.unshift('Bo: March (basic): Move 2');
    expect(kept.log).toHaveLength(60);
    delete kept.past;
    localStorage.clear();
    localStorage.setItem('mw-save', JSON.stringify(kept));
    await load();
    const old = saved().log as string[];
    expect(saved().early.cut).toBe(true);
    open();
    expect(whole().reverse()).toEqual(old.map(plain));
    expect(all('.wl-rhead h3').map(text)).toContain('Earlier');
    expect(heads().length).toBeGreaterThan(3);
    expect(text($('.wl-begins'))).toBe("The game's first moves were not kept, so the log begins here.");
    press('Escape');
    // It goes on from there, and nothing is lost with later reloads.
    await wander(20);
    const n = saved().past.lines.length;
    await load();
    expect(n).toBeGreaterThan(0);
    open();
    expect(whole().at(-1)).toBe(plain(old[0]));
    expect(whole().length).toBeGreaterThanOrEqual(60);
  }, 60000);

  it('a save with something else in its place opens all the same', async () => {
    for (const early of [5, 'x', { turns: 3 }, { turns: [null, 4, { lines: 'a' }, { kind: 'turn', pid: 9, round: 'z', lines: ['Kim: hello'] }] }]) {
      await played(2, (x) => x.history.lines.length > 20, 9, () => ({ early, log: ['Sam: something', 7] }));
      open();
      expect(whole().join()).toMatch(/something|hello/);
    }
  }, 60000);

  it('tells the lesson too', async () => {
    const { startTutorial } = await import('../src/ui/main');
    startTutorial();
    open();
    expect(text($('.wl-begins'))).toBe('Nothing has been played yet.');
  });
});

describe('the whole log online', () => {
  it('is whole for someone who opens the game later, though the small log starts afresh; it grows while it is read, and closes with the game', async () => {
    const hub = new Hub();
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_here', level: 'admin' });
    const net = (await connect(hub.viewer({ id: 'u_there', level: 'interact' })))!;
    let games: GameInfo[] = [];
    net.watchGames((g) => { games = g; });
    let there!: Session;
    const hooks = { load() {}, changed() {}, apply(e: Entry) { const g = there.game!; if (e.type === 'undo') g.undo(e); else if (e.type === 'rewind') g.rewind(e.to); else g.act(e); return 0; } };
    there = Session.host(net, hooks, { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Goldyx', kind: 'local', who: null, name: '' }, { hero: 'Tovak', kind: 'remote', who: null, name: '' }], seed: 4, rounds: 4 }, 'Robin');
    await vi.advanceTimersByTimeAsync(80);
    expect(games).toHaveLength(1);
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(80);
    click($('[data-game][data-do="join"], [data-game]'));
    await vi.advanceTimersByTimeAsync(250);
    there.start();
    await vi.advanceTimersByTimeAsync(400);
    const step = async () => {
      const g = there.game!;
      const pid = currentPlayerId(g.state)!;
      if (there.control(pid) === 'local' && there.mayAct()) { const l = g.legal(); const ends = l.filter((a) => a.type === 'endTurn' || a.type === 'finishTurn'); const from = ends.length && rand(3) === 0 ? ends : l; const a = from[rand(from.length)]; g.act(a); there.local(a); } else await wander(1);
      await vi.advanceTimersByTimeAsync(300);
    };
    for (let i = 0; i < 60; i++) await step();
    await vi.advanceTimersByTimeAsync(3000);
    // The page is loaded anew, and finds its way back into the game.
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(3000);
    if ($('#ready')) click($('#ready'));
    if (!$('[data-logopen]')) { click($('[data-game]')); await vi.advanceTimersByTimeAsync(3000); }
    expect(small().length).toBeLessThan(10);
    open();
    const { pastTurns } = await import('../src/ui/rewind');
    const turns = () => pastTurns(there.game!).filter((t) => t.steps.length && t.kind === 'turn').map((t) => `${there.game!.state.players[t.pid].name}'s turn`).reverse();
    expect(turns().length).toBeGreaterThan(3);
    expect(heads().filter((x) => x.endsWith('turn'))).toEqual(turns());
    expect(whole().at(-1)).toMatch(/^Drawn by lot/);
    // The other hero's moves come in while it is open; blocks that did not change stay the same elements.
    const first = all('.wl-turn').at(-1)!;
    const had = all('.wl-turn p').length;
    let once = true;
    for (let i = 0; i < 60 && all('.wl-turn p').length === had; i++) {
      const g = there.game!;
      if (there.control(currentPlayerId(g.state)!) === 'local' && there.mayAct()) await step(); else { once = false; press('Escape'); await step(); if ($('[data-logopen]')) open(); }
    }
    expect(all('.wl-turn p').length).toBeGreaterThan(had);
    expect(heads().filter((x) => x.endsWith('turn'))).toEqual(turns());
    if (once) expect(first.isConnected).toBe(true);
  }, 90000);
});

describe('the lines of an older log', () => {
  const log = ['Bo: Move to 1,2', 'Bo: End turn', 'Sam: March (basic): Move 2', 'Sam: Move to 2,2'];
  it('are those before the history begins', () => {
    expect(olderLines(log, log.slice(2))).toEqual({ lines: log.slice(0, 2), cut: false });
    expect(olderLines(log, [])).toEqual({ lines: log, cut: false });
    expect(olderLines(log, ['Sam: earlier', ...log])).toEqual({ lines: [], cut: true });
    expect(olderLines([], [])).toEqual({ lines: [], cut: true });
    // Worded otherwise somewhere in the middle: only what is surely older.
    expect(olderLines(log, [log[2], 'Sam: Move to a forest']).lines).toEqual(log.slice(0, 2));
    // A rewind wrote the log anew: what was before it is not known.
    expect(olderLines([...log, 'The players rewound the game to before Bo\'s turn in Round 1'], log)).toEqual({ lines: [], cut: true });
  });
  it('are told turn by turn, also where one hero plays alone', () => {
    expect(linesAsTurns([...log, 'Sam: End turn', 'Sam: Move to 3,3', 'Bo: Tactic 2: Rethink', 'Sam: Tactic 1: Early Bird'], ['Sam', 'Bo']).map((t) => [t.kind, t.pid, t.lines.length]))
      .toEqual([['turn', 1, 2], ['turn', 0, 3], ['turn', 0, 1], ['tactics', null, 2]]);
  });
  it('are kept within what a save may take up, the oldest going first', () => {
    const turn = (i: number) => ({ kind: 'turn' as const, pid: 0, round: 1, time: 'day' as const, lines: [`${i} ${'x'.repeat(900)}`] });
    const e = moreEarly(noEarly(), Array.from({ length: 60 }, (_, i) => turn(i)));
    expect(e.cut).toBe(true);
    expect(JSON.stringify(e).length).toBeLessThan(41_500);
    expect(e.turns.at(-1)!.lines[0]).toMatch(/^59 /);
    expect(readEarly(JSON.parse(JSON.stringify(e)), 1)).toEqual(e);
  });
});
