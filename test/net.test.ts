import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { currentPlayerId, type Game } from '../src/engine';
import { connect } from '../src/net/platform';
import { CHUNK, canon, type Entry, type GameInfo, type Net, type Seat } from '../src/net/protocol';
import { Session, type Hooks } from '../src/net/session';
import { Hub } from './fakeclaude';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

/** One player's page without a screen: the session, and hooks that play entries straight onto its game. */
class Page {
  session!: Session;
  loads = 0;
  hooks: Hooks = {
    load: () => { this.loads++; },
    apply: (entry: Entry) => { const g = this.session.game!; if (entry.type === 'undo') g.undo(entry); else if (entry.type === 'rewind') g.rewind(entry.to); else g.act(entry); return 0; },
    changed: () => {},
  };
  constructor(public net: Net, public claude: Any) {}
  get game(): Game { return this.session.game!; }
  /** Take one action for whoever's turn it is, if that hero is this page's to play. Random, but repeatable. */
  step(rnd: () => number): boolean {
    const g = this.session.game;
    if (!g || g.state.phase === 'gameOver' || !this.session.mayAct()) return false;
    const pid = currentPlayerId(g.state)!;
    const who = this.session.control(pid);
    if (who === 'remote') return false;
    const legal = g.legal();
    const rest = legal.filter((a) => a.type !== 'endTurn');
    const pool = rest.length && rnd() < 0.8 ? rest : legal;
    const a = pool[Math.floor(rnd() * pool.length)];
    g.act(a);
    this.session.local(a);
    return true;
  }
}

const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const seats = (...kinds: Seat['kind'][]): Seat[] => kinds.map((kind, i) => ({ hero: ['Tovak', 'Goldyx', 'Norowas', 'Arythea'][i], kind, who: null, name: '' }));
const tickFor = (ms: number) => vi.advanceTimersByTimeAsync(ms);

async function open(hub: Hub, options: Parameters<Hub['viewer']>[0]): Promise<Page> {
  const claude = hub.viewer(options);
  const net = await connect(claude);
  return new Page(net!, claude);
}

/** Play until the game ends or `limit` actions have been taken, letting messages travel between actions. */
async function play(pages: Page[], rnd: () => number, limit = 100000): Promise<number> {
  let taken = 0;
  let idle = 0;
  while (taken < limit && idle < 400) {
    const acted = pages.some((p) => p.step(rnd));
    if (acted) { taken++; idle = 0; } else idle++;
    await tickFor(acted && taken % 7 ? 3 : 40);
    if (pages[0].session.game?.state.phase === 'gameOver') break;
  }
  await tickFor(3000);
  return taken;
}

const same = (a: Page, b: Page) => {
  expect(b.session.log.length).toBe(a.session.log.length);
  expect(canon(b.game.state)).toBe(canon(a.game.state));
};

describe('online play', () => {
  let hub: Hub;
  beforeEach(() => { vi.useFakeTimers(); hub = new Hub(); });
  afterEach(() => { vi.useRealTimers(); });

  async function lobby(kinds: Seat['kind'][], rounds = 2): Promise<{ host: Page; info: () => GameInfo }> {
    const host = await open(hub, { id: 'u_owner', level: 'admin' });
    host.session = Session.host(host.net, host.hooks, { seats: seats(...kinds), seed: 11, rounds }, 'Sam');
    await tickFor(50);
    return { host, info: () => host.session.info };
  }

  async function join(info: GameInfo, options: Parameters<Hub['viewer']>[0], seat?: number, nick = 'Friend'): Promise<Page> {
    const page = await open(hub, options);
    page.session = Session.join(page.net, page.hooks, info, nick);
    if (seat !== undefined) page.session.take(seat);
    await tickFor(100);
    return page;
  }

  it('lets an invited guest take a seat, and seats nobody took go to the AI', async () => {
    const { host, info } = await lobby(['local', 'remote', 'remote']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1, 'Robin <b>');
    expect(info().seats[1]).toMatchObject({ kind: 'remote', who: 'u_friend', name: 'Robin b' });
    expect(guest.session.mySeat()).toBe(1);
    // A second guest cannot take a seat that is taken, but can take the free one, and can move.
    const other = await join(info(), { id: null, guest: true, vouched: false }, 1);
    expect(other.session.mySeat()).toBe(-1);
    other.session.take(2);
    await tickFor(100);
    expect(other.session.mySeat()).toBe(2);
    expect(info().seats[2].who).toBe(other.net.key);
    other.session.take(-1);
    await tickFor(100);
    expect(info().seats[2].who).toBeNull();
    host.session.start();
    await tickFor(100);
    expect(info().seats.map((s) => s.kind)).toEqual(['local', 'remote', 'ai']);
    expect(guest.session.game).not.toBeNull();
    expect(guest.session.control(1)).toBe('local');
    expect(guest.session.control(0)).toBe('remote');
    expect(host.session.control(2)).toBe('ai');
    expect(other.session.control(2)).toBe('remote');
    expect(hub.errors).toEqual([]);
  });

  it('plays a whole game between a host, a guest and a watcher, every page ending in the same place', async () => {
    const { host, info } = await lobby(['local', 'remote', 'ai']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    const watcher = await join(info(), { id: 'u_other', guest: true });
    host.session.start();
    await tickFor(100);
    const taken = await play([host, guest], rng(5));
    expect(host.game.state.phase).toBe('gameOver');
    expect(taken).toBeGreaterThan(100);
    same(host, guest);
    same(host, watcher);
    expect(info().status).toBe('over');
    // The record is kept in parts of a fixed size, and what is kept is what was played.
    const parts = [...hub.docs.entries()].filter(([path]) => path.startsWith('mwlog/')).map(([, body]) => body);
    expect(parts.every((p) => p.e.length <= CHUNK)).toBe(true);
    expect(parts.sort((a, b) => a.i - b.i).flatMap((p) => p.e)).toEqual(host.session.log);
    expect(hub.errors).toEqual([]);
    // Guests cannot write shared data, and never tried to.
    expect(guest.session.saveTrouble).toBe(false);
  });

  it('brings a late arrival up to date, with or without the shared store', async () => {
    const { host, info } = await lobby(['local', 'remote', 'ai'], 4);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    await play([host, guest], rng(9), 260);
    expect(host.session.log.length).toBeGreaterThan(200);
    const viaStore = await join(info(), { id: 'u_late', guest: true, room: false });
    const viaRoom = await join(info(), { id: 'u_later', guest: true, db: false });
    await tickFor(8000);
    same(host, viaStore);
    same(host, viaRoom);
    // Both then follow the game as it goes on.
    await play([host, guest], rng(3), 40);
    await tickFor(40000);
    same(host, viaStore);
    same(host, viaRoom);
    same(host, guest);
    expect(viaStore.session.status()).toMatch(/cannot reach/);
    expect(hub.errors).toEqual([]);
  });

  it('catches a page up over a room that loses half of what is sent through it', async () => {
    const { host, info } = await lobby(['local', 'remote', 'ai'], 4);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    await play([host, guest], rng(13), 300);
    hub.dropMessages = 0.5;
    const late = await join(info(), { id: 'u_late', guest: true, db: false });
    await tickFor(60000);
    same(host, late);
    expect(hub.errors).toEqual([]);
  });

  it('goes on when the page keeping it closes: another player who may save takes it up, and the creator takes it back', async () => {
    // Six Rounds, so that the game is still going throughout.
    const { host, info } = await lobby(['local', 'remote', 'remote'], 6);
    const member = await join(info(), { id: 'u_member', level: 'interact' }, 1, 'Ann');
    const friend = await join(info(), { id: 'u_friend', guest: true }, 2, 'Robin');
    host.session.start();
    await tickFor(100);
    await play([host, member, friend], rng(2), 130);
    // The creator leaves when it is someone else's turn (on their own turn, the game would wait for them).
    for (let i = 0; i < 400 && host.session.control(currentPlayerId(host.game.state)!) === 'local'; i++) { host.step(rng(i + 50)); await tickFor(40); }
    await tickFor(2000);
    const before = host.session.log.length;
    same(host, member);
    hub.close(host.claude);
    host.session.leave();
    await tickFor(8000);
    // The member's page keeps the game now; the friend, who cannot save, plays on through it.
    expect(member.session.role).toBe('host');
    expect(friend.session.hostHere()).toBe(true);
    expect(member.session.log.length).toBe(before);
    await play([member, friend], rng(4), 40);
    expect(member.session.log.length).toBeGreaterThan(before);
    same(member, friend);
    const stored = () => [...hub.docs.entries()].filter(([path]) => path.startsWith(`mwlog/${info().id}`)).sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([, body]) => body.e);
    await tickFor(3000);
    expect(stored()).toEqual(member.session.log);

    // The creator comes back, catches up, and their page takes the game back.
    const again = await open(hub, { id: 'u_owner', level: 'admin' });
    again.session = Session.join(again.net, again.hooks, structuredClone([...hub.docs.values()].find((d) => d.id === info().id)), 'Sam');
    await tickFor(10000);
    expect(again.session.role).toBe('host');
    expect(member.session.role).toBe('guest');
    same(again, member);
    await play([again, member, friend], rng(8), 60);
    same(again, member);
    same(again, friend);
    // The creator's say over the seats is back with them.
    again.session.setSeat(2, 'ai');
    await tickFor(300);
    expect(friend.session.mySeat()).toBe(-1);
    expect(hub.errors).toEqual([]);
  });

  /** The page stops doing anything, but stays listed in the room: a tab asleep in the background, or the remains of a page that reloaded. */
  const freeze = (page: Page) => { (page.session as Any).closed = true; };

  it('takes the game up from another page of the same player that has gone silent, and keeps the move made meanwhile', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    const rnd = rng(3);
    await play([host, guest], rnd, 12);
    // The same player opens the game a second time (or their page reloads and the old one lingers in the room).
    const again = await join(info(), { id: 'u_owner', level: 'admin' });
    await tickFor(3000);
    expect(again.session.role).toBe('guest');
    same(host, again);
    freeze(host);
    // Whoever is to move makes a move that the silent page never answers.
    const before = again.session.log.length;
    let moved = 0;
    for (let i = 0; i < 200 && !moved; i++) { if (again.step(rnd) || guest.step(rnd)) moved++; await tickFor(20); }
    expect(moved).toBe(1);
    await tickFor(5000);
    expect(again.session.role).toBe('guest');
    // Within a quarter of a minute the page that is awake keeps the game, and nothing was lost on it.
    await tickFor(12_000);
    expect(again.session.role).toBe('host');
    expect(again.session.status()).toBe('Online');
    await tickFor(9000);
    expect(again.session.note).toBe('');
    // The game goes on between the two pages that are there.
    await play([again, guest], rnd, 25);
    expect(again.session.log.length).toBeGreaterThan(before + 10);
    same(again, guest);
    expect(hub.errors).toEqual([]);
  });

  it('leaves the game with a page that keeps showing it is there, however long nobody moves', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    const again = await join(info(), { id: 'u_owner', level: 'admin' });
    const mate = await join(info(), { id: 'u_mate', level: 'interact' });
    await tickFor(120_000);
    expect(host.session.role).toBe('host');
    expect(again.session.role).toBe('guest');
    expect(mate.session.role).toBe('guest');
    expect(guest.session.status()).toBe('Online');
    expect(hub.errors).toEqual([]);
  });

  it('lets another player who may save take the game from a silent keeper once its lease has run out', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const mate = await join(info(), { id: 'u_mate', level: 'interact' }, 1);
    host.session.start();
    await tickFor(100);
    const rnd = rng(9);
    await play([host, mate], rnd, 10);
    freeze(host);
    await tickFor(25_000);
    expect(mate.session.role).toBe('guest');
    await tickFor(10_000);
    expect(mate.session.role).toBe('host');
    expect(hub.errors).toEqual([]);
  });

  it('keeps a game with nobody in it, and whoever comes back first takes it up', async () => {
    const { host, info } = await lobby(['local', 'remote', 'ai'], 6);
    const member = await join(info(), { id: 'u_member', level: 'interact' }, 1, 'Ann');
    host.session.start();
    await tickFor(100);
    await play([host, member], rng(12), 90);
    await tickFor(3000);
    const kept = host.session.log.slice();
    const state = canon(host.game.state);
    for (const p of [host, member]) { hub.close(p.claude); p.session.leave(); }
    await tickFor(60000);
    // Nobody there: nothing happens, and the game waits in the store.
    const back = await join(structuredClone([...hub.docs.values()].find((d) => d.id === info().id)), { id: 'u_member', level: 'interact' }, undefined, 'Ann');
    await tickFor(8000);
    expect(back.session.role).toBe('host');
    expect(back.session.log).toEqual(kept);
    expect(canon(back.game.state)).toBe(state);
    // The AI's turns are taken on their page; the creator's hero waits for the creator.
    expect(back.session.control(2)).toBe('ai');
    expect(back.session.control(0)).toBe('remote');
    expect(back.session.control(1)).toBe('local');
    expect(hub.errors).toEqual([]);
  });

  it('a player who cannot save waits for one who can, and is told so', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const friend = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    await play([host, friend], rng(2), 30);
    hub.close(host.claude);
    host.session.leave();
    await tickFor(8000);
    expect(friend.session.role).toBe('guest');
    expect(friend.session.hostHere()).toBe(false);
    expect(friend.session.mayAct()).toBe(false);
    expect(friend.session.status()).toMatch(/Waiting for a player who can save/);
  });

  it('recovers when the page taking the game up has a shorter record than the others had seen', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    await play([host, guest], rng(6), 60);
    await tickFor(3000);
    const kept = host.session.log.length;
    // From here on the saves are lost, though the guest still hears each move directly.
    hub.lose = /^mwlog\//;
    await play([host, guest], rng(7), 25);
    expect(guest.session.log.length).toBeGreaterThan(kept);
    hub.close(host.claude);
    host.session.leave();
    await tickFor(3000);
    hub.lose = null;
    const again = await open(hub, { id: 'u_owner', level: 'admin' });
    again.session = Session.join(again.net, again.hooks, structuredClone([...hub.docs.values()].find((d) => d.id === info().id)));
    await tickFor(8000);
    expect(again.session.role).toBe('host');
    expect(again.session.log.length).toBe(kept);
    same(again, guest);
    await play([again, guest], rng(8), 50);
    same(again, guest);
    expect(hub.errors).toEqual([]);
  });

  it('takes nothing from a guest that the rules do not allow, or that is not theirs to do', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    const cheat = await join(info(), { id: 'u_cheat', guest: true });
    host.session.start();
    await tickFor(100);
    // Play until it is the guest's turn to act.
    for (let i = 0; i < 400 && guest.session.control(currentPlayerId(host.game.state)!) !== 'local'; i++) { host.step(rng(i + 1)); await tickFor(20); }
    await tickFor(500);
    const n = host.session.log.length;
    const legal = guest.game.legal();
    // Someone without the seat sends a perfectly legal action: ignored.
    cheat.session.local(legal[0]);
    await tickFor(300);
    expect(host.session.log.length).toBe(n);
    // The guest sends something that is not a legal action at all: ignored, and the guest's game is put right.
    guest.session.local({ type: 'move', q: 99, r: 99 });
    await tickFor(300);
    expect(host.session.log.length).toBe(n);
    await tickFor(12000);
    expect(guest.session.log.length).toBe(n);
    expect(guest.session.note).toMatch(/did not reach the game/);
    expect(canon(guest.game.state)).toBe(canon(host.game.state));
    // After which the guest plays on as usual.
    expect(guest.step(rng(1))).toBe(true);
    await tickFor(300);
    expect(host.session.log.length).toBe(n + 1);
    same(host, guest);
    expect(hub.errors).toEqual([]);
  });

  it('takes back a move from before a card draw on every page alike (Sam, 2026-12-10)', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    let done = false;
    for (let i = 0; i < 3000 && !done; i++) {
      const g = guest.game;
      const mine = guest.session.control(currentPlayerId(g.state)!) === 'local' && guest.session.mayAct();
      if (mine && g.state.phase === 'turns' && !g.state.combat) {
        // A card played that reveals nothing, then a card that draws.
        const draw = g.legal().find((x) => x.type === 'playCard' && x.ops.some((o) => o.op === 'draw'));
        const plain = g.legal().find((x) => x.type === 'playCard' && x !== draw && !x.ops.some((o) => o.op === 'draw') && x.mode.startsWith('sideways'));
        if (draw && plain && g.moves.length === 0) {
          g.act(plain); guest.session.local(plain);
          await tickFor(60);
          const again = g.legal().find((x) => x.type === 'playCard' && x.ops.some((o) => o.op === 'draw'))!;
          g.act(again); guest.session.local(again);
          await tickFor(60);
          const plan = g.undoPlan();
          if (g.lastFixed && plan.ok && plan.index < g.moves.length - 1) done = true;
          else { await tickFor(30); }
        }
      }
      if (!done) { if (!mine) host.step(rng(i + 5)); else guest.step(rng(i)); await tickFor(30); }
    }
    expect(done).toBe(true);
    await tickFor(300);
    same(host, guest);
    const drawn = guest.game.state.players[1].hand.slice();
    guest.game.undo();
    guest.session.local({ type: 'undo' });
    await tickFor(300);
    same(host, guest);
    // The draw stays, the card played before it is back in hand.
    expect(guest.game.state.players[1].hand.length).toBe(drawn.length + 1);
    expect(host.session.log.at(-1)).toBe('{"type":"undo"}');
    expect(hub.errors).toEqual([]);
  });

  it('lets a guest take a move back, and lets the host give a seat to the AI or reopen it', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    for (let i = 0; i < 2000; i++) {
      const g = guest.game;
      const mine = guest.session.control(currentPlayerId(g.state)!) === 'local' && guest.session.mayAct();
      if (mine && g.state.phase === 'turns') {
        const a = g.legal().find((x) => x.type === 'playCard');
        if (a) { g.act(a); guest.session.local(a); if (g.canUndo()) break; }
      }
      if (!mine) host.step(rng(i + 3)); else if (g.state.phase !== 'turns') guest.step(rng(i));
      await tickFor(30);
    }
    await tickFor(300);
    same(host, guest);
    expect(guest.game.canUndo()).toBe(true);
    guest.game.undo();
    guest.session.local({ type: 'undo' });
    await tickFor(300);
    same(host, guest);
    expect(host.session.log.at(-1)).toBe('{"type":"undo"}');

    host.session.setSeat(1, 'ai');
    await tickFor(200);
    expect(guest.session.mySeat()).toBe(-1);
    expect(host.session.control(1)).toBe('ai');
    host.session.setSeat(1, 'remote');
    await tickFor(200);
    expect(info().seats[1].who).toBeNull();
    guest.session.take(1);
    await tickFor(200);
    expect(guest.session.mySeat()).toBe(1);
    expect(hub.errors).toEqual([]);
  });

  it('tells a viewer who cannot write shared data that they cannot host', async () => {
    const guest = await open(hub, { id: 'u_friend', guest: true });
    await tickFor(50);
    expect(guest.net.mayHost()).toBe(false);
    const member = await open(hub, { id: 'u_viewer', level: 'view' });
    expect(member.net.mayHost()).toBe(false);
    // Should one try anyway, the record cannot be saved and the session says so.
    guest.session = Session.host(guest.net, guest.hooks, { seats: seats('local', 'remote'), seed: 1, rounds: 2 });
    await tickFor(100);
    expect(guest.session.saveTrouble).toBe(true);
    expect(guest.session.status()).toMatch(/cannot be saved/);
  });

  it('deletes a game and its record when its creator ends it', async () => {
    const { host, info } = await lobby(['local', 'remote']);
    const guest = await join(info(), { id: 'u_friend', guest: true }, 1);
    host.session.start();
    await tickFor(100);
    await play([host, guest], rng(2), 30);
    await host.session.end();
    hub.close(host.claude);
    await tickFor(500);
    expect([...hub.docs.keys()]).toEqual([]);
    expect(guest.session.gone).toBe(true);
    expect(guest.session.mayAct()).toBe(false);
  });
});
