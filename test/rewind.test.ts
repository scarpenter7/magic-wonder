import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';
import { connect } from '../src/net/platform';
import { canon, type Entry, type GameInfo, type Net, type Seat } from '../src/net/protocol';
import { Session, freshGame, resolve, type Hooks } from '../src/net/session';
import { pastTurns, rewound, turnGist, turnPlace } from '../src/ui/rewind';
import { Hub } from './fakeclaude';

// "I'd like an admin mode that allows undoing of previous players turns" (Sam, 2026-12-30). Agreed: the game's creator
// alone; a list of past turns; the turn picked and every one after it go; the same moves bring the same cards and dice;
// it can be taken back until someone plays.

const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const HEROES = ['Tovak', 'Goldyx', 'Norowas', 'Arythea'];
const fresh = (n = 3, seed = 5): GameState => createGame({ seed, players: HEROES.slice(0, n).map((hero) => ({ name: hero, hero, controller: 'human' as const })), totalRounds: 4 });
/** Random play, with a take-back now and then. */
function wander(g: Game, rnd: () => number, moves: number, each: () => void = () => {}): void {
  for (let i = 0; i < moves && g.state.phase !== 'gameOver'; i++) {
    if (rnd() < 0.08 && g.canUndo()) g.undo();
    else { const all = g.legal(); const keen = all.filter((a) => a.type !== 'endTurn' && a.type !== 'rest'); const from = keen.length && rnd() < 0.75 ? keen : all; g.act(from[Math.floor(rnd() * from.length)]); }
    each();
  }
}

describe('a game taken back to an earlier turn', () => {
  it('stands exactly as it did when that turn began, Undo included, and can go forward again', () => {
    for (const seed of [1, 2, 3]) {
      const rnd = rng(seed);
      const g = new Game(fresh(1 + seed, seed));
      const at = [canon(g.state)];
      wander(g, rnd, 160, () => at.push(canon(g.state)));
      const turns = pastTurns(g);
      expect(turns.length).toBeGreaterThan(8);
      // Each turn of the list begins where it says, and the last one ends where the game is.
      for (const t of turns) if (t.steps.length) expect(canon(t.steps[0].before)).toBe(at[t.to]);
      const end = canon(g.state);
      const n = g.history.lines.length;
      const t = turns[turns.length >> 1];
      g.rewind(t.to);
      expect(canon(g.state)).toBe(at[t.to]);
      expect(canon(g.stoodAt(t.to).undoPlan().ok)).toBe(canon(g.undoPlan().ok));
      expect(pastTurns(g).length).toBe(turns.length >> 1);
      expect(rewound(g, () => false)).toEqual({ at: n, to: t.to, back: false });
      // The same moves bring the same cards and dice: chance is part of the game that was gone back to.
      for (const { at: k, line } of g.standing(n)) if (k >= t.to) { if (line.entry.type === 'undo') g.undo(line.entry); else g.act(line.entry as Parameters<Game['act']>[0]); }
      expect(canon(g.state)).toBe(end);
      expect(rewound(g, () => false)).toBeNull();
    }
  });

  it('can be taken back, whole, even after what the computer played at once', () => {
    const g = new Game(fresh(3));
    wander(g, rng(4), 90);
    const end = canon(g.state);
    const n = g.history.lines.length;
    const t = pastTurns(g)[5];
    g.rewind(t.to);
    const pid = currentPlayerId(g.state)!;
    g.act(g.legal()[0]);
    // A person's move settles it; a computer's does not.
    expect(rewound(g, () => false)).toBeNull();
    expect(rewound(g, (id) => id === pid)).toEqual({ at: n, to: t.to, back: false });
    g.rewind(n);
    expect(canon(g.state)).toBe(end);
    expect(rewound(g, () => false)).toMatchObject({ back: true });
    // Told again from its history, it comes out the same, and nowhere it never was can be gone to.
    expect(canon(Game.retold(g.history.start, g.history.lines).state)).toBe(end);
    for (const to of [-1, 0.5, g.history.lines.length, 1e6, NaN]) { expect(g.mayRewind(to)).toBe(false); expect(() => g.rewind(to)).toThrow(); }
  });

  it('names the turns by Round and hero, with what they came to', () => {
    const g = new Game(fresh(2));
    wander(g, rng(8), 60);
    const turns = pastTurns(g);
    expect(turnPlace(g.state, turns[0])).toMatch(/^before (Tovak|Goldyx)'s tactic in Round 1$/);
    expect(turns.filter((t) => t.kind === 'tactic' && t.round === 1)).toHaveLength(2);
    expect(turns.filter((t) => !t.over).length).toBeLessThanOrEqual(1);
    for (const t of turns) { expect(turnGist(t)).not.toMatch(/undefined|NaN|\[object/); if (t.steps.length) expect(turnGist(t)).not.toBe(''); }
  });
});

class Page {
  session!: Session;
  hooks: Hooks = {
    load: () => {}, changed: () => {},
    apply: (e: Entry) => { const g = this.session.game!; if (e.type === 'undo') g.undo(e); else if (e.type === 'rewind') g.rewind(e.to); else g.act(e); return 0; },
  };
  constructor(public net: Net, public claude: { tab: unknown }) {}
  get game(): Game { return this.session.game!; }
  rewind(to: number): void { this.game.rewind(to); this.session.local({ type: 'rewind', to }); }
  step(rnd: () => number): boolean {
    const g = this.session.game;
    if (!g || g.state.phase === 'gameOver' || !this.session.mayAct() || this.session.control(currentPlayerId(g.state)!) === 'remote') return false;
    const all = g.legal(); const keen = all.filter((a) => a.type !== 'endTurn'); const from = keen.length && rnd() < 0.7 ? keen : all;
    const a = from[Math.floor(rnd() * from.length)];
    g.act(a);
    this.session.local(a);
    return true;
  }
}

describe('online', () => {
  let hub: Hub;
  const tickFor = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  beforeEach(() => { vi.useFakeTimers(); hub = new Hub(); });
  afterEach(() => { vi.useRealTimers(); });
  const open = async (id: string, level: 'admin' | 'interact' = 'interact'): Promise<Page> => { const claude = hub.viewer({ id, level }); return new Page((await connect(claude))!, claude); };
  const same = (...pages: Page[]) => { for (const p of pages.slice(1)) { expect(p.session.log).toEqual(pages[0].session.log); expect(canon(p.game.state)).toBe(canon(pages[0].game.state)); } };
  async function play(pages: Page[], rnd: () => number, limit: number): Promise<void> {
    for (let done = 0, idle = 0; done < limit && idle < 300;) { if (pages.some((p) => p.step(rnd))) { done++; idle = 0; await tickFor(20); } else { idle++; await tickFor(60); } if (pages[0].game.state.phase === 'gameOver') break; }
    await tickFor(2500);
  }
  async function three(kinds: Seat['kind'][] = ['local', 'remote', 'remote'], rounds = 4): Promise<{ sam: Page; ana: Page; ben: Page; info: () => GameInfo }> {
    const sam = await open('u_sam', 'admin');
    sam.session = Session.host(sam.net, sam.hooks, { seats: kinds.map((kind, i) => ({ hero: HEROES[i], kind, who: null, name: '' })), seed: 11, rounds }, 'Sam');
    await tickFor(50);
    const [ana, ben] = [await open('u_ana'), await open('u_ben')];
    for (const [i, p] of [ana, ben].entries()) { p.session = Session.join(p.net, p.hooks, sam.session.info, ['Ana', 'Ben'][i]); if (kinds[i + 1] === 'remote') p.session.take(i + 1); await tickFor(100); }
    sam.session.start();
    await tickFor(100);
    return { sam, ana, ben, info: () => sam.session.info };
  }

  it('the creator takes three players back and forward again; all pages, and one that comes later, hold the same game', async () => {
    const { sam, ana, ben, info } = await three();
    const rnd = rng(3);
    await play([sam, ana, ben], rnd, 120);
    same(sam, ana, ben);
    const end = canon(sam.game.state);
    const n = sam.session.log.length;
    // Back over turns of the others, in the middle of somebody's.
    const turns = pastTurns(sam.game);
    const t = turns[turns.length - 6];
    expect(turns.slice(-6).some((x) => x.pid !== 0)).toBe(true);
    sam.rewind(t.to);
    await tickFor(1500);
    same(sam, ana, ben);
    expect(sam.session.log[n]).toBe(`{"to":${t.to},"type":"rewind"}`);
    expect(canon(ana.game.state)).toBe(canon(t.steps[0].before));
    // Whoever's turn it is again may play, and nobody else.
    const now = currentPlayerId(sam.game.state)!;
    expect([sam, ana, ben].map((p) => p.session.control(now) === 'local')).toEqual([0, 1, 2].map((i) => i === now));
    sam.rewind(n);
    await tickFor(1500);
    same(sam, ana, ben);
    expect(canon(ben.game.state)).toBe(end);
    // Back once more, and played on from there.
    sam.rewind(turns[4].to);
    await play([sam, ana, ben], rnd, 60);
    same(sam, ana, ben);
    const late = await open('u_late');
    late.session = Session.join(late.net, late.hooks, info());
    await tickFor(3000);
    same(sam, late);
    expect(hub.errors).toEqual([]);
  });

  it('nobody else can: a rewind sent in by a player is refused, and theirs is put right', async () => {
    const { sam, ana, ben } = await three();
    await play([sam, ana, ben], rng(5), 50);
    const n = sam.session.log.length;
    const was = canon(sam.game.state);
    for (const p of [ana, ben]) { p.rewind(3); await tickFor(12000); }
    expect(sam.session.log.length).toBe(n);
    expect(canon(sam.game.state)).toBe(was);
    same(sam, ana, ben);
    // The same line is read where it is a record's own, and only where it names a place in it.
    expect(resolve(sam.game, '{"to":3,"type":"rewind"}')).toBeNull();
    expect(resolve(sam.game, '{"to":3,"type":"rewind"}', true)).toEqual({ type: 'rewind', to: 3 });
    for (const line of [`{"to":${n},"type":"rewind"}`, '{"to":-1,"type":"rewind"}', '{"to":"3","type":"rewind"}', '{"type":"rewind"}', '{"to":1.5,"type":"rewind"}']) expect(resolve(sam.game, line, true)).toBeNull();
  });

  it('a finished game taken back is in play again, for the list too, and finishes again', async () => {
    const { sam, ana, ben, info } = await three(['local', 'remote', 'remote'], 2);
    const rnd = rng(9);
    await play([sam, ana, ben], rnd, 5000);
    expect(sam.game.state.phase).toBe('gameOver');
    expect(info().status).toBe('over');
    const turns = pastTurns(sam.game);
    sam.rewind(turns[turns.length - 3].to);
    await tickFor(2000);
    same(sam, ana, ben);
    expect(info().status).toBe('playing');
    expect(ana.session.info.status).toBe('playing');
    expect((hub.docs.get(`mwgames/${info().id}`) as GameInfo).status).toBe('playing');
    await play([sam, ana, ben], rnd, 5000);
    expect(sam.game.state.phase).toBe('gameOver');
    expect(info().status).toBe('over');
    same(sam, ana, ben);
  });

  it('a rewind outlives its maker: the others go on from it when the creator leaves', async () => {
    const { sam, ana, ben } = await three(['ai', 'remote', 'remote']);
    const rnd = rng(6);
    await play([sam, ana, ben], rnd, 70);
    const t = pastTurns(sam.game).filter((x) => x.pid === 1).at(-2)!;
    sam.rewind(t.to);
    await tickFor(1500);
    sam.session.leave();
    hub.close(sam.claude);
    await tickFor(9000);
    expect([ana, ben].filter((p) => p.session.role === 'host')).toHaveLength(1);
    same(ana, ben);
    expect(canon(ana.game.state)).toBe(canon(t.steps[0].before));
    await play([ana, ben], rnd, 20);
    same(ana, ben);
  });

  it('knows who is here on a page from before this version', async () => {
    const { sam, ana, ben } = await three();
    await tickFor(500);
    expect(sam.session.olderPages()).toEqual([]);
    // What such a page says of itself: the same, without the number.
    const tell = ben.net.beacon.bind(ben.net);
    ben.net.beacon = (b) => tell(b && { ...b, reads: undefined });
    ben.session.setNick('Ben');
    await tickFor(500);
    expect(sam.session.olderPages()).toEqual(['Ben']);
    expect(ana.session.olderPages()).toEqual(['Ben']);
  });

  it('records made before say what they always said', () => {
    const info: GameInfo = { v: 1, id: 'abcdef123456', host: 'u_sam', created: 1, rev: 1, seed: 4, rounds: 4, rules: 9, status: 'playing', seats: HEROES.slice(0, 2).map((hero) => ({ hero, kind: 'local' as const, who: 'u_sam', name: hero })) };
    const g = freshGame(info);
    const lines: string[] = [];
    const rnd = rng(12);
    for (let i = 0; i < 80; i++) { const undo = rnd() < 0.1 ? g.undoEntry() : null; if (undo) g.undo(undo); else { const all = g.legal(); const a = all[Math.floor(rnd() * all.length)]; g.act(a); lines.push(canon(a)); continue; } lines.push(canon(undo)); }
    const again = freshGame(info);
    for (const line of lines) { const e = resolve(again, line, true)!; if (e.type === 'undo') again.undo(e); else if (e.type !== 'rewind') again.act(e); }
    expect(canon(again.state)).toBe(canon(g.state));
  });
});
