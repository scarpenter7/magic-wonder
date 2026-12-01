// One page's part in an online game: the host's, or a guest's.

import { Game, RULES, createGame, currentPlayerId } from '../engine';
import { CHUNK, MAX_SEND, canon, chain, cleanName, fit, newId, tailOf, type Beacon, type Entry, type GameInfo, type Net, type Seat, type Slice } from './protocol';

export interface Hooks {
  /** Put this game on screen as it stands (a start, or a catch-up too long to play step by step). */
  load(game: Game): void;
  /** Play one more entry on the game on screen, and say how long its motion takes. */
  apply(entry: Entry): number;
  /** The seats, the people present or the connection changed. */
  changed(): void;
  wait?(fn: () => void, ms: number): void;
  now?(): number;
}

const UNDO = canon({ type: 'undo' });

/** The game as it starts for these seats. Every page builds exactly this, so heroes are named for themselves. */
export function freshGame(info: GameInfo): Game {
  const names = info.seats.map((s, i) => { const k = info.seats.slice(0, i).filter((o) => o.hero === s.hero).length; return k ? `${s.hero} ${k + 1}` : s.hero; });
  // A game is replayed from its record, so it keeps the cards and Skills it began with: those of rules 1 if it says nothing.
  return new Game(createGame({ rules: info.rules ?? 1, seed: info.seed, players: info.seats.map((s, i) => ({ name: names[i], hero: s.hero, controller: 'human' as const })), totalRounds: info.rounds }));
}

/** The action this line stands for, if the rules allow it now. */
export function resolve(game: Game, line: string): Entry | null {
  if (line === UNDO) return game.canUndo() ? { type: 'undo' } : null;
  return game.legal().find((a) => canon(a) === line) ?? null;
}

function run(game: Game, entry: Entry): void {
  if (entry.type === 'undo') game.undo();
  else game.act(entry);
}

export class Session {
  game: Game | null = null;
  /** The lines played on `game`, in order. */
  log: string[] = [];
  /** Set when the game was removed by its host. */
  gone = false;
  /** A short note for the player when something went wrong. */
  note = '';
  private stops: Array<() => void> = [];
  private closed = false;
  private pumping = false;
  private wait: (fn: () => void, ms: number) => void;
  private now: () => number;

  // The host's side.
  private epoch = 0;
  private hash = 0;
  private inbox: { at: number; line: string; key: string }[] = [];
  private seen = new Map<string, number>();
  private dirty = new Set<number>();
  private flushing = false;
  private writing = false;
  private saving = false;
  private unsaved = false;
  private sent = new Map<string, string>();
  /** True while the record cannot be saved. */
  saveTrouble = false;

  // A guest's side.
  /** What the host has recorded, as far as it has reached this page. */
  private confirmed: string[] = [];
  private hashes: number[] = [0];
  /** How many of `log`'s lines the host has recorded; the rest are this player's own, on their way. */
  private acked = 0;
  private qid = '';
  private want: number | undefined;
  private nick = '';
  private hostN = 0;
  private hostEpoch: number | undefined;
  private syncing = false;
  private hold = false;
  private need: number | undefined;
  private asks = 0;
  private progress = 0;
  private pendingSince = 0;

  private constructor(private net: Net, private hooks: Hooks, public info: GameInfo, public role: 'host' | 'guest') {
    this.wait = hooks.wait ?? ((fn, ms) => { setTimeout(fn, ms); });
    this.now = hooks.now ?? (() => Date.now());
  }

  // ---------------------------------------------------------------- starting

  /** Open a lobby for a new game. */
  static host(net: Net, hooks: Hooks, setup: { seats: Seat[]; seed: number; rounds: number }, nick = ''): Session {
    const seats = setup.seats.map((s) => ({ ...s, who: s.kind === 'local' ? net.key : null, name: s.kind === 'local' ? cleanName(nick, 'Host') : s.hero }));
    const s = new Session(net, hooks, { v: 1, id: newId(), host: net.key, created: Date.now(), rev: 0, seed: setup.seed, rounds: setup.rounds, rules: RULES, status: 'lobby', seats }, 'host');
    s.nick = nick;
    s.beginHost();
    s.save();
    return s;
  }

  /** Take up hosting a game this player hosted before, from its saved record. */
  static async resume(net: Net, hooks: Hooks, info: GameInfo): Promise<Session> {
    const s = new Session(net, hooks, structuredClone(info), 'host');
    if (info.status !== 'lobby') {
      const lines = await net.readLog(info.id);
      s.game = freshGame(info);
      for (const line of lines) {
        const entry = resolve(s.game, line);
        // A line the rules refuse ends the usable record; the game goes on from the line before.
        if (!entry) break;
        run(s.game, entry);
        s.log.push(line);
        s.hash = chain(s.hash, line);
      }
      const last = Math.floor(Math.max(0, s.log.length - 1) / CHUNK);
      s.dirty.add(last).add(last + 1);
    }
    s.beginHost();
    s.save();
    return s;
  }

  /** Enter someone else's game, to play in it or to watch. */
  static join(net: Net, hooks: Hooks, info: GameInfo, nick = ''): Session {
    const s = new Session(net, hooks, structuredClone(info), 'guest');
    s.nick = nick;
    s.progress = s.now();
    s.stops.push(net.onPeers(() => s.heardHost()));
    s.stops.push(net.onSlice((slice, from) => { if (slice.g === s.info.id && (from === null || from === s.info.host)) s.ingest(slice.at, slice.e); }));
    s.stops.push(net.watchLog(info.id, (all) => { if (!s.hold) s.ingest(0, all); }));
    s.stops.push(net.watchGames((games) => {
      const mine = games.find((g) => g.id === s.info.id);
      if (mine) s.newInfo(mine);
      else if (!s.hostHere() && s.sawList) { s.gone = true; s.notify(); }
      s.sawList = true;
    }));
    if (info.status !== 'lobby') s.game = freshGame(info);
    s.tell();
    s.tick();
    // Whatever is already known of the game is taken up once the caller has the session in hand.
    s.wait(() => s.heardHost(), 0);
    return s;
  }
  private sawList = false;

  private beginHost(): void {
    this.epoch = Date.now();
    this.stops.push(this.net.onPeers(() => this.heardGuests()));
    this.tell();
    this.flush();
    this.heardGuests();
  }

  // ---------------------------------------------------------------- shared

  /** Who decides for this hero from where this page sits: this screen, the host's AI, or someone elsewhere. */
  control(pid: number): 'local' | 'ai' | 'remote' {
    const seat = this.info.seats[pid];
    if (this.role === 'host') return seat.kind;
    return seat.kind === 'remote' && seat.who === this.net.key ? 'local' : 'remote';
  }

  /** The seat this player holds as a guest, or -1. */
  mySeat(): number {
    return this.role === 'guest' ? this.info.seats.findIndex((s) => s.kind === 'remote' && s.who === this.net.key) : -1;
  }

  /** The keys of the players who have this game open now. */
  present(): Set<string> {
    return new Set(this.net.peers().filter((p) => p.beacon?.g === this.info.id).map((p) => p.key));
  }

  hostHere(): boolean {
    return this.role === 'host' || this.net.peers().some((p) => p.key === this.info.host && p.beacon?.g === this.info.id && p.beacon.host !== undefined && !(p.me && p.sameTab));
  }

  /** Whether this page may take an action for its player right now, as far as the connection goes. */
  mayAct(): boolean {
    if (this.closed || this.gone) return false;
    if (this.role === 'host') return true;
    const pending = this.log.slice(this.acked);
    return !this.syncing && !this.pumping && this.confirmed.length <= this.log.length && this.hostHere()
      && pending.length < 30 && pending.reduce((n, l) => n + l.length + 3, 0) < MAX_SEND - 400;
  }

  /** Whether the connection is as it should be for this player's part in the game. */
  healthy(): boolean {
    if (this.gone || this.closed) return false;
    return this.role === 'host' ? !this.saveTrouble : this.net.live && this.hostHere();
  }

  /** How things stand, in a few words for the player. */
  status(): string {
    if (this.gone) return 'The host has closed this game';
    if (this.role === 'host') return this.saveTrouble ? 'Hosting — the record cannot be saved right now' : 'Hosting';
    if (!this.net.live) return 'Watching — this page cannot reach the other players';
    if (!this.hostHere()) return 'The host is away — the game waits for them';
    if (this.syncing || this.hostN > this.confirmed.length + 12) return 'Catching up…';
    return this.mySeat() >= 0 ? 'Online' : 'Watching';
  }

  /** The player took this action (or took one back) on the game on screen. */
  local(entry: Entry): void {
    const line = canon(entry);
    this.log.push(line);
    if (this.role === 'host') return this.record(line);
    if (!this.qid) { this.qid = newId(); this.pendingSince = this.now(); }
    this.tell();
  }

  /** The name this player goes by. */
  setNick(nick: string): void {
    this.nick = nick;
    this.tell();
  }

  /** Stop taking part. A host's game stays on record and can be resumed. */
  leave(): void {
    this.closed = true;
    this.stops.forEach((stop) => stop());
    this.stops = [];
    this.net.beacon(null);
  }

  // ---------------------------------------------------------------- the host

  /** Lobby over: seats nobody took go to the AI, and the game begins. */
  start(): void {
    if (this.role !== 'host' || this.info.status !== 'lobby') return;
    this.info.seats.forEach((s) => { if (s.kind === 'remote' && s.who === null) s.kind = 'ai'; });
    this.info.status = 'playing';
    this.game = freshGame(this.info);
    this.save();
    this.hooks.load(this.game);
  }

  /** Hand a seat to the AI, to this screen, or open it for someone to join. */
  setSeat(i: number, kind: Seat['kind']): void {
    const seat = this.info.seats[i];
    if (this.role !== 'host' || !seat) return;
    Object.assign(seat, { kind, who: kind === 'local' ? this.net.key : null, name: kind === 'local' ? cleanName(this.nick, 'Host') : seat.hero });
    this.save();
    this.notify();
  }

  /** Resolves once everything played so far has been saved, or after `ms` if that does not come. For a host about to leave. */
  settled(ms = 2500): Promise<void> {
    const until = this.now() + ms;
    return new Promise((done) => {
      const look = (): void => {
        if (this.role !== 'host' || (!this.dirty.size && !this.writing && !this.saving) || this.now() >= until) done();
        else this.wait(look, 60);
      };
      look();
    });
  }

  /** Remove the game and its record for everyone. */
  async end(): Promise<void> {
    if (this.role !== 'host') return;
    this.leave();
    await this.net.removeGame(this.info.id).catch(() => {});
  }

  private heardGuests(): void {
    if (this.closed) return;
    let seats = false;
    for (const p of this.net.peers()) {
      const b = p.beacon;
      if (!b || b.g !== this.info.id || (p.me && p.sameTab)) continue;
      if (p.me && b.host !== undefined && b.host > this.epoch) this.note = 'This game is now being hosted from another tab or window of yours.';
      if (b.want !== undefined && this.seatRequest(p.key, b.want, b.nick)) seats = true;
      if (b.q) {
        const mark = `${p.key}:${b.q.id}`;
        let top = this.seen.get(mark) ?? -1;
        b.q.e.forEach((line, i) => { const at = b.q!.at + i; if (at > top) { this.inbox.push({ at, line, key: p.key }); top = at; } });
        if (this.seen.size > 300) this.seen.clear();
        this.seen.set(mark, top);
      }
      if (b.need !== undefined && b.need < this.log.length) {
        // Send the missing part once per request; a page still stuck a moment later asks again.
        const asked = `${b.need}:${b.ask ?? 0}`;
        if (this.sent.get(p.key) !== asked) {
          this.sent.set(p.key, asked);
          this.net.send({ g: this.info.id, at: b.need, e: fit(this.log, b.need) });
        }
      }
    }
    if (seats) this.save();
    this.pump();
    this.notify();
  }

  private seatRequest(key: string, want: number, nick?: string): boolean {
    const seats = this.info.seats;
    const now = seats.findIndex((s) => s.kind === 'remote' && s.who === key);
    const free = (i: number) => { seats[i].who = null; seats[i].name = seats[i].hero; };
    if (want < 0) { if (now < 0) return false; free(now); return true; }
    const seat = seats[want];
    if (!seat || seat.kind !== 'remote') return false;
    const name = cleanName(nick, 'Guest');
    if (want === now) { if (seat.name === name) return false; seat.name = name; return true; }
    if (seat.who !== null) return false;
    if (now >= 0) free(now);
    seat.who = key;
    seat.name = name;
    return true;
  }

  /** Take the next waiting action from a guest, if it is theirs to take and the rules allow it. */
  private pump(): void {
    if (this.role === 'guest') return this.pumpGuest();
    while (!this.pumping && this.game && this.inbox.length) {
      const next = this.inbox.shift()!;
      const pid = currentPlayerId(this.game.state);
      const seat = pid === null ? null : this.info.seats[pid];
      if (next.at !== this.log.length || !seat || seat.kind !== 'remote' || seat.who !== next.key) continue;
      const entry = resolve(this.game, next.line);
      if (!entry) continue;
      this.pumping = true;
      const ms = this.hooks.apply(entry);
      this.log.push(next.line);
      this.record(next.line);
      this.wait(() => { this.pumping = false; this.pump(); }, Math.min(ms, this.inbox.length ? 160 : 500));
    }
  }

  /** A line has been played on the host's game: keep it, and let everyone know. */
  private record(line: string): void {
    this.hash = chain(this.hash, line);
    this.dirty.add(Math.floor((this.log.length - 1) / CHUNK));
    if (this.game?.state.phase === 'gameOver' && this.info.status !== 'over') { this.info.status = 'over'; this.save(); }
    this.tell();
    this.flush();
  }

  private async flush(): Promise<void> {
    if (this.flushing || this.closed) return;
    this.flushing = true;
    while (this.dirty.size && !this.closed) {
      const i = Math.min(...this.dirty);
      this.dirty.delete(i);
      try {
        this.writing = true;
        await this.net.saveChunk(this.info.id, i, this.log.slice(i * CHUNK, (i + 1) * CHUNK));
        this.writing = false;
        if (this.saveTrouble) { this.saveTrouble = false; this.notify(); }
        // The others hear each move directly; the saved record only has to keep up, so it is written at a gentle pace.
        await new Promise<void>((done) => this.wait(done, 700));
      } catch {
        this.writing = false;
        this.dirty.add(i);
        if (!this.saveTrouble) { this.saveTrouble = true; this.notify(); }
        this.flushing = false;
        this.wait(() => this.flush(), 4000);
        return;
      }
    }
    this.flushing = false;
  }

  /** Save the game's description, one write at a time. */
  private async save(): Promise<void> {
    this.info.rev++;
    this.tell();
    this.unsaved = true;
    if (this.saving) return;
    this.saving = true;
    while (this.unsaved && !this.closed) {
      this.unsaved = false;
      try {
        await this.net.saveGame(structuredClone(this.info));
        if (this.saveTrouble) { this.saveTrouble = false; this.notify(); }
      } catch {
        if (!this.saveTrouble) { this.saveTrouble = true; this.notify(); }
        break;
      }
    }
    this.saving = false;
  }

  // ---------------------------------------------------------------- a guest

  /** Ask for a seat (-1: give mine up). The host answers by changing the game's description. */
  take(seat: number, nick = this.nick): void {
    this.want = seat;
    this.nick = nick;
    this.tell();
  }

  private newInfo(info: GameInfo): void {
    if (info.rev <= this.info.rev) return;
    this.info = structuredClone(info);
    if (this.info.status !== 'lobby' && !this.game) {
      this.game = freshGame(this.info);
      this.hooks.load(this.game);
      this.settle();
    }
    // A seat this player asked for and then lost is not asked for again.
    if (this.want !== undefined && this.want >= 0 && this.info.seats[this.want]?.kind !== 'remote') { this.want = undefined; this.tell(); }
    this.notify();
  }

  private heardHost(): void {
    if (this.closed) return;
    const host = this.net.peers().find((p) => p.key === this.info.host && p.beacon?.g === this.info.id && p.beacon.host !== undefined && !(p.me && p.sameTab));
    const b = host?.beacon;
    if (b) {
      this.gone = false;
      if (b.info) this.newInfo(b.info);
      if (b.n !== undefined && b.h !== undefined) {
        if (b.tail) this.ingest(b.tail.at, b.tail.e);
        this.hostN = b.n;
        // The host's record is the record. If this page's copy differs anywhere, it starts over from the host's.
        // A host that has just come back may hold less than it had told everyone before it left.
        const back = b.host !== this.hostEpoch;
        this.hostEpoch = b.host;
        if (back && b.n < this.confirmed.length) this.resync();
        else if (b.n <= this.confirmed.length) {
          if (this.hashes[b.n] !== b.h) this.resync();
          else if (b.n === this.confirmed.length) this.hold = false;
        }
        this.settle();
      }
    }
    this.notify();
  }

  /** Lines of the record have arrived, starting at line `at`. */
  private ingest(at: number, lines: string[]): void {
    if (this.closed || at > this.confirmed.length) return;
    for (let i = 0; i < lines.length; i++) {
      const j = at + i;
      if (j < this.confirmed.length) {
        if (this.confirmed[j] !== lines[i]) return this.resync();
      } else {
        this.confirmed.push(lines[i]);
        this.hashes.push(chain(this.hashes[j], lines[i]));
        this.progress = this.now();
      }
    }
    // A page that asked for missing lines asks for the next ones as these arrive.
    if (this.need !== undefined && this.need !== this.confirmed.length) { this.need = this.confirmed.length; this.tell(); }
    this.settle();
  }

  /** This page's copy of the record cannot be right: drop it and take the host's again from the first line. */
  private resync(): void {
    this.confirmed = [];
    this.hashes = [0];
    this.syncing = true;
    this.hold = true;
    this.need = 0;
    this.progress = this.now();
    this.tell();
  }

  /** Square the game on screen with what the host has recorded. */
  private settle(): void {
    if (!this.game || this.closed) return;
    if (this.syncing) {
      if (this.confirmed.length < this.hostN || this.hold) return;
      this.syncing = false;
      return this.rebuild();
    }
    while (this.acked < Math.min(this.log.length, this.confirmed.length)) {
      // The host recorded something other than what this player did: the host's version stands.
      if (this.log[this.acked] !== this.confirmed[this.acked]) return this.rebuild();
      this.acked++;
      this.pendingSince = this.now();
      this.note = '';
    }
    if (this.acked === this.log.length && this.qid) this.qid = '';
    if (this.need !== undefined && this.confirmed.length >= this.hostN) this.need = undefined;
    this.tell();
    this.pumpGuest();
    this.notify();
  }

  /** Start the game on screen again from the first line of the host's record. */
  private rebuild(): void {
    this.game = freshGame(this.info);
    this.log = [];
    this.acked = 0;
    this.qid = '';
    this.pumping = false;
    if (!this.quiet(this.confirmed.length)) return;
    this.hooks.load(this.game);
    this.tell();
    this.shown = '';
    this.notify();
  }

  /** Play recorded lines on the game without showing each one. False if the record turned out to be unusable. */
  private quiet(upTo: number): boolean {
    while (this.log.length < upTo) {
      const line = this.confirmed[this.log.length];
      const entry = resolve(this.game!, line);
      if (!entry) { this.resync(); return false; }
      run(this.game!, entry);
      this.log.push(line);
      this.acked++;
    }
    return true;
  }

  /** Show the next recorded line this page has not played yet. A long backlog is skipped through, not watched. */
  private pumpGuest(): void {
    if (this.pumping || this.closed || !this.game || this.syncing || this.acked !== this.log.length) return;
    const behind = this.confirmed.length - this.log.length;
    if (behind <= 0) return;
    if (behind > 12) {
      if (!this.quiet(this.confirmed.length - 3)) return;
      this.hooks.load(this.game);
    }
    const line = this.confirmed[this.log.length];
    const entry = resolve(this.game, line);
    if (!entry) return this.resync();
    this.pumping = true;
    const ms = this.hooks.apply(entry);
    this.log.push(line);
    this.acked++;
    this.wait(() => { this.pumping = false; this.pumpGuest(); this.notify(); }, Math.min(ms, behind > 1 ? 160 : 500));
  }

  /** Now and then: ask for missing lines that did not come, and give up on actions the host never took. */
  private tick(): void {
    if (this.closed) return;
    const now = this.now();
    if (this.hostHere()) {
      if (this.hostN > this.confirmed.length && now - this.progress > 1500) { this.need = this.confirmed.length; this.asks++; this.progress = now; this.tell(); }
      if (this.log.length > this.acked && !this.syncing && now - this.pendingSince > 8000) {
        this.note = 'Your last move did not reach the host. Please make it again.';
        this.rebuild();
      }
    } else {
      this.pendingSince = now;
    }
    this.wait(() => this.tick(), 1000);
  }

  /** Tell the screen that something it shows has changed, and only then: the others' pages chatter constantly. */
  private shown = '';
  private notify(): void {
    if (this.closed) return;
    const sig = [this.info.rev, this.info.status, this.saveTrouble, this.gone, this.note, this.status(), this.mayAct(), [...this.present()].sort().join(' ')].join('|');
    if (sig === this.shown) return;
    this.shown = sig;
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- telling the others

  private tell(): void {
    if (this.closed) return;
    const b: Beacon = { g: this.info.id, k: this.net.key };
    if (this.nick) b.nick = cleanName(this.nick, '');
    if (this.role === 'host') {
      Object.assign(b, { host: this.epoch, n: this.log.length, h: this.hash, tail: tailOf(this.log), info: this.info });
    } else {
      if (this.want !== undefined) b.want = this.want;
      if (this.log.length > this.acked) b.q = { id: this.qid, at: this.acked, e: this.log.slice(this.acked) };
      if (this.need !== undefined) { b.need = this.need; b.ask = this.asks; }
    }
    this.net.beacon(b);
  }
}
