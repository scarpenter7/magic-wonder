// One page's part in an online game.
//
// A game belongs to nobody's screen. Its record (the setup, and every action taken, in order) lives in the shared
// store, and the game goes on whoever comes and goes: with nobody there it simply waits, and anyone with a seat can
// come back to it at any time. While people are in it, one of their pages keeps it: that page checks every action
// against the rules, plays the AI heroes, and writes the record. Here that page's part is called the `host` role;
// every other page is a `guest`. The role moves on its own: when the page keeping the game goes, another page that
// may write to the store takes it up from the record, within seconds. Only one page at a time can hold it: it is a
// lease on a document in the store, renewed every few seconds while the page is there. The player who created the
// game takes the role back when they are there, so that their say over the seats (and the lobby) works as before;
// they alone may delete the game.

import { Game, RULES, createGame, currentPlayerId, pastActions, type UndoEntry } from '../engine';
import { CHUNK, MAX_SEND, READS, canon, chain, cleanName, fit, newId, tailOf, type Beacon, type Claim, type Entry, type GameInfo, type Net, type Seat } from './protocol';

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

/** The ways a record says that a move was taken back (see `UndoEntry` in the engine). */
const UNDO: Record<string, UndoEntry> = Object.fromEntries(([{ type: 'undo' }, { type: 'undo', end: true }, { type: 'undo', end: 'dice' }, { type: 'undo', end: 'known' }, { type: 'undo', end: 'whole' }] as UndoEntry[]).map((e) => [canon(e), e]));
/** How long the lease on keeping a game lasts, and how often it is renewed. */
export const LEASE_MS = 10_000;
const RENEW_MS = 3000;
/** With nobody keeping the game, how long the game's creator waits before taking it up, and anyone else. */
const CREATOR_WAIT = 1200;
const OTHERS_WAIT = 4000;
/**
 * A page keeping the game shows a sign of life every few seconds (its beacon's `hb`). How long it may stay silent
 * before a page that can keep the game takes it up: sooner from another page of the same player (a tab left in the
 * background, or what is left of this very page from before it reloaded), later from someone else's.
 */
export const SILENT_OWN = 12_000;
export const SILENT_OTHER = 30_000;
/** A move waits this long for the keeper's answer before the player is asked to make it again. */
const UNHEARD_MS = 8000;
/** After this page itself slept (its clock skipped), how long it leaves the game with whoever keeps it. */
const AWAKE_MS = 60_000;

/** The game as it starts for these seats. Every page builds exactly this, so heroes are named for themselves. */
export function freshGame(info: GameInfo): Game {
  const names = info.seats.map((s, i) => { const k = info.seats.slice(0, i).filter((o) => o.hero === s.hero).length; return k ? `${s.hero} ${k + 1}` : s.hero; });
  // A game is replayed from its record, so it keeps the cards and Skills it began with: those of rules 1 if it says nothing.
  return new Game(createGame({ rules: info.rules ?? 1, seed: info.seed, players: info.seats.map((s, i) => ({ name: names[i], hero: s.hero, controller: 'human' as const })), totalRounds: info.rounds }));
}

/** How a record says that the game was taken back to an earlier turn (see `RewindEntry` in the engine). */
const REWIND = /^\{"to":(\d{1,6}),"type":"rewind"\}$/;

/** The action this line stands for, if the rules allow it now (`kept`: a line of the game's record, already played). */
export function resolve(game: Game, line: string, kept = false): Entry | null {
  // Only the game's creator may take the game back to an earlier turn, and only at their own page, while it keeps the
  // game: it writes such a line itself. Sent in by anyone, creator or not, it is refused like any move that is not theirs.
  const back = REWIND.exec(line);
  if (back) return kept && game.mayRewind(Number(back[1])) ? { type: 'rewind', to: Number(back[1]) } : null;
  const undo = Object.hasOwn(UNDO, line) ? UNDO[line] : null;
  if (undo) return (kept ? game.couldUndo(undo) : game.mayUndo(undo)) ? undo : null;
  // (A game begun before a play changed its form still holds it in the old one.)
  return game.legal().find((a) => canon(a) === line) ?? (kept ? pastActions(game.state).find((a) => canon(a) === line) : undefined) ?? null;
}

export class Session {
  game: Game | null = null;
  /** The lines played on `game`, in order. */
  log: string[] = [];
  /** Set when the game was deleted by its creator. */
  gone = false;
  /** A short note for the player when something went wrong. */
  note = '';
  private stops: Array<() => void> = [];
  private common: Array<() => void> = [];
  private closed = false;
  private pumping = false;
  private wait: (fn: () => void, ms: number) => void;
  private now: () => number;

  // Keeping the game: the lease.
  /** Who holds the lease, as the store last said. */
  private claim: Claim | null = null;
  private epoch = 0;
  /** Until when, by this page's clock, its lease surely holds. */
  private leaseUntil = 0;
  private lastRenew = 0;
  private renewing = false;
  private claiming = false;
  private yielding = false;
  /** Since when nobody has been keeping the game, as this page sees it (0: someone is). */
  private noRefSince = 0;
  /** The record as the store holds it, and whether the store has answered yet. */
  private stored: string[] = [];
  private logHeard = false;
  private sawMine = false;

  // The host's side.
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
  /** What the page keeping the game has recorded, as far as it has reached this page. */
  private confirmed: string[] = [];
  private hashes: number[] = [0];
  /** How many of `log`'s lines have been recorded; the rest are this player's own, on their way. */
  private acked = 0;
  private qid = '';
  private want: number | undefined;
  private nick = '';
  private hostN = 0;
  private hostEpoch: number | undefined;
  /** Host: its sign of life, counted up every few seconds. */
  private beat = 0;
  /** Guest: the keeper's last word (who it is and what its beacon said), and when that last changed. */
  private refWord = '';
  private refHeard = 0;
  /** When the clock was last read, and when it last skipped: a page asleep in the background wakes only now and then. */
  private lastTick = 0;
  private sleptAt = -AWAKE_MS;
  private syncing = false;
  private hold = false;
  private need: number | undefined;
  private asks = 0;
  private progress = 0;
  private pendingSince = 0;
  /** The creator, caught up, asks for the game back: the length of the record they hold. */
  private bid: number | undefined;

  private constructor(private net: Net, private hooks: Hooks, public info: GameInfo, public role: 'host' | 'guest') {
    this.wait = hooks.wait ?? ((fn, ms) => { setTimeout(fn, ms); });
    this.now = hooks.now ?? (() => Date.now());
  }

  // ---------------------------------------------------------------- starting

  /** Open a lobby for a new game, created by this player. */
  static host(net: Net, hooks: Hooks, setup: { seats: Seat[]; seed: number; rounds: number; ai?: number }, nick = ''): Session {
    const seats = setup.seats.map((s) => ({ ...s, who: s.kind === 'local' ? net.key : null, name: s.kind === 'local' ? cleanName(nick, 'Host') : s.hero }));
    const s = new Session(net, hooks, { v: 1, id: newId(), host: net.key, created: Date.now(), rev: 0, seed: setup.seed, rounds: setup.rounds, rules: RULES, status: 'lobby', seats, ...(setup.ai ? { ai: setup.ai } : {}) }, 'host');
    s.nick = nick;
    s.logHeard = true;
    s.watchCommon();
    s.becomeHost(Date.now());
    void s.renew();
    s.save();
    s.tick();
    return s;
  }

  /** Go into a game: to play in it, to watch it, or (whoever is there) to keep it going. */
  static join(net: Net, hooks: Hooks, info: GameInfo, nick = ''): Session {
    const s = new Session(net, hooks, structuredClone(info), 'guest');
    s.nick = nick;
    s.progress = s.now();
    s.noRefSince = s.now();
    if (info.status !== 'lobby') s.game = freshGame(info);
    s.watchCommon();
    s.becomeGuest(true);
    s.tick();
    // Whatever is already known of the game is taken up once the caller has the session in hand.
    s.wait(() => s.heardHost(), 0);
    return s;
  }

  /** What every page follows whatever its part: the game's description, and who keeps the game. */
  private watchCommon(): void {
    this.common.push(this.net.watchGames((games) => {
      const mine = games.find((g) => g.id === this.info.id);
      if (mine) { this.sawMine = true; this.newInfo(mine); }
      else if (this.sawMine && !this.gone) { this.gone = true; this.notify(); }
    }));
    this.common.push(this.net.watchClaim(this.info.id, (c) => {
      this.claim = c;
      // Someone took the game up after this page did: the lease was theirs to take, so it is theirs.
      if (this.role === 'host' && c && c.e > this.epoch && !(c.k === this.net.key && c.e === this.epoch)) {
        if (c.k === this.net.key) this.note = 'This game is now open in another tab or window of yours, which keeps it.';
        this.becomeGuest();
      }
      this.notify();
    }));
  }

  private unsubscribe(): void {
    this.stops.forEach((stop) => stop());
    this.stops = [];
  }

  /** Take up keeping the game, from the record as this page holds it. */
  private becomeHost(epoch: number): void {
    this.unsubscribe();
    this.role = 'host';
    this.epoch = epoch;
    this.leaseUntil = this.now() + LEASE_MS - 1500;
    this.lastRenew = this.now();
    this.noRefSince = 0;
    this.hash = this.log.reduce((h, line) => chain(h, line), 0);
    // Whatever the store does not have yet is written.
    this.dirty.clear();
    const from = Math.min(this.stored.length, this.log.length);
    for (let i = Math.floor(from / CHUNK); i * CHUNK < this.log.length; i++) this.dirty.add(i);
    this.inbox = [];
    this.seen.clear();
    this.sent.clear();
    this.qid = '';
    this.want = undefined;
    this.need = undefined;
    this.bid = undefined;
    this.stops.push(this.net.onPeers(() => this.heardGuests()));
    this.tell();
    void this.flush();
    this.heardGuests();
    this.notify();
  }

  /** Play on as one of the players, the game kept by another page (or by nobody yet). */
  private becomeGuest(first = false): void {
    this.unsubscribe();
    this.role = 'guest';
    this.dirty.clear();
    this.inbox = [];
    this.confirmed = this.log.slice();
    this.hashes = [0];
    for (const line of this.confirmed) this.hashes.push(chain(this.hashes[this.hashes.length - 1], line));
    this.acked = this.log.length;
    this.hostN = this.log.length;
    this.hostEpoch = undefined;
    this.syncing = false;
    this.hold = false;
    this.need = undefined;
    this.pendingSince = this.now();
    if (!first) this.noRefSince = this.now();
    this.stops.push(this.net.onPeers(() => this.heardHost()));
    this.stops.push(this.net.onSlice((slice, from) => { if (slice.g === this.info.id && (from === null || from === this.referee()?.key)) this.ingest(slice.at, slice.e); }));
    this.stops.push(this.net.watchLog(this.info.id, (all) => {
      this.stored = all;
      this.logHeard = true;
      if (this.role === 'guest' && !this.hold) this.ingest(0, all);
    }));
    this.tell();
    this.notify();
  }

  // ---------------------------------------------------------------- shared

  isCreator(): boolean { return this.info.host === this.net.key; }

  /** The creator has the say over the game once their page keeps it (a few seconds after they come back). */
  inCharge(): boolean { return this.role === 'host' && this.isCreator(); }

  /** Who decides for this hero from where this page sits: this screen, an AI run here, or someone elsewhere. */
  control(pid: number): 'local' | 'ai' | 'remote' {
    const seat = this.info.seats[pid];
    if (seat.kind === 'ai') return this.role === 'host' ? 'ai' : 'remote';
    return seat.who !== null && seat.who === this.net.key ? 'local' : 'remote';
  }

  /** The seats this player plays. */
  mySeats(): number[] {
    return this.info.seats.map((s, i) => (s.kind !== 'ai' && s.who !== null && s.who === this.net.key ? i : -1)).filter((i) => i >= 0);
  }

  /** The seat this player holds as an online player, or -1. */
  mySeat(): number {
    return this.info.seats.findIndex((s) => s.kind === 'remote' && s.who === this.net.key);
  }

  /** The keys of the players who have this game open now. */
  present(): Set<string> {
    return new Set(this.net.peers().filter((p) => p.beacon?.g === this.info.id).map((p) => p.key));
  }

  /** Who is here on a page from before this version, which cannot read all that a record may say now, by name. */
  olderPages(): string[] {
    const old = this.net.peers().filter((p) => p.beacon?.g === this.info.id && !(p.me && p.sameTab) && (p.beacon.reads ?? 0) < READS);
    return [...new Set(old.map((p) => (p.key === this.net.key ? 'you, in another tab' : this.info.seats.find((s) => s.who === p.key)?.name ?? (p.beacon!.nick || 'someone who watches'))))];
  }

  /** The page keeping the game now, as far as this page can tell: the one holding the lease, if it is here. */
  private referee() {
    const keeping = this.net.peers().filter((p) => p.beacon?.g === this.info.id && p.beacon.host !== undefined && !(p.me && p.sameTab));
    if (this.claim) return keeping.find((p) => p.key === this.claim!.k && p.beacon!.host === this.claim!.e) ?? null;
    // A store that says nothing (an older game, or none at all): whoever says they keep it, the newest first.
    return keeping.sort((a, b) => b.beacon!.host! - a.beacon!.host!)[0] ?? null;
  }

  /**
   * How long the page keeping the game has said nothing new, in milliseconds (0 with nobody keeping it). A page that
   * is there and awake counts its `hb` up every few seconds, whether or not anything happens in the game.
   */
  private refSilent(): number {
    const ref = this.referee();
    if (!ref) { this.refWord = ''; return 0; }
    const b = ref.beacon!;
    const word = `${ref.key}|${b.host}|${b.hb}|${b.n}|${b.h}`;
    if (word !== this.refWord) { this.refWord = word; this.refHeard = this.now(); }
    return this.now() - this.refHeard;
  }

  /** Whether someone is keeping the game: this page, or another that is here. */
  hostHere(): boolean {
    return this.role === 'host' || !!this.referee();
  }

  /** Whether this page could take up keeping the game now. */
  private mayKeep(): boolean {
    if (this.closed || this.gone || !this.net.mayHost() || this.info.status === 'over') return false;
    if (this.info.status === 'lobby' && !this.isCreator()) return false;
    return this.logHeard && !this.syncing && !this.pumping && this.acked === this.confirmed.length;
  }

  /** Whether this page may take an action for its player right now, as far as the connection goes. */
  mayAct(): boolean {
    if (this.closed || this.gone) return false;
    if (this.role === 'host') return this.now() <= this.leaseUntil;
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
    if (this.gone) return 'The game\'s creator has deleted this game';
    if (this.role === 'host') return this.saveTrouble ? 'Online — the game cannot be saved right now' : 'Online';
    if (!this.net.live) return 'Watching — this page cannot reach the other players';
    if (!this.hostHere()) {
      if (this.info.status === 'lobby') return this.isCreator() ? 'Opening the lobby…' : 'The game\'s creator is away — the lobby waits for them';
      if (this.info.status === 'over') return 'Finished';
      return this.net.mayHost() ? 'Connecting…' : 'Waiting for a player who can save the game';
    }
    if (this.syncing || this.hostN > this.confirmed.length + 12) return 'Catching up…';
    return this.mySeats().length ? 'Online' : 'Watching';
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

  /** Stop taking part. The game stays, and goes on with whoever is there; a page keeping it hands it on. */
  leave(release = true): void {
    if (this.closed) return;
    const keeping = this.role === 'host';
    this.closed = true;
    this.unsubscribe();
    this.common.forEach((stop) => stop());
    this.common = [];
    this.net.beacon(null);
    // What is not saved yet is written, then the lease is let go at once, so that someone else takes the game up soon.
    if (keeping && release) void this.writeAll().then(() => this.net.claim(this.info.id, 1000, this.epoch)).catch(() => {});
  }

  /** The page is going away (closed or reloaded): save what is not saved yet and let the lease go at once, so that
   * someone else takes the game up within seconds. Should the page come back after all, it renews the lease if it can. */
  release(): void {
    if (this.closed || this.role !== 'host') return;
    this.leaseUntil = 0;
    void this.writeAll().then(() => this.net.claim(this.info.id, 1000, this.epoch)).catch(() => {});
  }

  // ---------------------------------------------------------------- keeping the game

  /** Now and then: renew the lease, hand the game to its creator, take it up when nobody keeps it, and the guest's chores. */
  private tick(): void {
    if (this.closed) return;
    const now = this.now();
    // A page asleep in the background is woken only now and then: its clock skips.
    if (this.lastTick && now - this.lastTick > 5000) this.sleptAt = now;
    this.lastTick = now;
    if (this.role === 'host') {
      if (now - this.lastRenew >= RENEW_MS) { this.beat++; this.tell(); void this.renew(); }
      if (!this.isCreator() && this.creatorAsks()) void this.handBack();
    } else {
      const ref = this.referee();
      if (ref) {
        this.noRefSince = 0;
        // A keeper that is listed but says nothing (a page asleep in the background, or what is left of a page that
        // has reloaded) is not keeping the game: a page that can, takes it up, with the move it was waiting on.
        const silent = this.refSilent();
        const limit = ref.key === this.net.key ? SILENT_OWN : SILENT_OTHER;
        const taking = silent > limit && this.mayKeep();
        if (taking) void this.takeOver(true);
        if (this.hostN > this.confirmed.length && now - this.progress > 1500) { this.need = this.confirmed.length; this.asks++; this.progress = now; this.tell(); }
        // An unanswered move is held a little longer while this page may be about to take the game up itself.
        const holding = taking || (silent > UNHEARD_MS - 2000 && this.mayKeep() && now - this.pendingSince <= limit + UNHEARD_MS);
        if (this.log.length > this.acked && !this.syncing && now - this.pendingSince > UNHEARD_MS && !holding) {
          this.note = 'Your last move did not reach the game. Please make it again.';
          this.rebuild();
        }
        // The creator, caught up and awake, asks for the game back.
        const bid = this.isCreator() && this.net.mayHost() && now - this.sleptAt >= AWAKE_MS && !this.syncing && !this.pumping && this.confirmed.length >= this.hostN && this.acked === this.log.length && this.log.length === this.confirmed.length ? this.log.length : undefined;
        if (bid !== this.bid) { this.bid = bid; this.tell(); }
      } else {
        this.pendingSince = now;
        if (!this.noRefSince) this.noRefSince = now;
        if (this.bid !== undefined) { this.bid = undefined; this.tell(); }
        // What the page that kept the game had not saved, and had not sent here, is gone with it: the store's record stands.
        if (now - this.noRefSince > 2500 && (this.syncing || this.hold || this.hostN > this.confirmed.length || this.need !== undefined)) {
          this.hold = false;
          this.need = undefined;
          if (this.syncing) this.ingest(0, this.stored);
          this.hostN = this.confirmed.length;
          this.settle();
        }
        const wait = this.isCreator() ? CREATOR_WAIT : OTHERS_WAIT;
        if (now - this.noRefSince >= wait && this.mayKeep()) void this.takeOver();
      }
    }
    this.wait(() => this.tick(), 1000);
  }

  /**
   * Take up keeping the game. `silent`: from a keeper that is listed but has gone silent; the store grants the lease
   * only if that keeper has let it run out (or is another page of this same player).
   */
  private async takeOver(silent = false): Promise<void> {
    if (this.claiming) return;
    this.claiming = true;
    const epoch = Math.max(this.now(), (this.claim?.e ?? 0) + 1);
    let ok = false;
    try { ok = await this.net.claim(this.info.id, LEASE_MS, epoch); } catch { ok = false; }
    this.claiming = false;
    if (this.closed || this.role === 'host') return;
    // The lease is still held: the keeper is there after all. It is given as long again before this page asks anew.
    if (!ok) { this.noRefSince = this.now(); if (silent) this.refHeard = this.now(); return; }
    // Something arrived while the lease was being taken: let it go again, and look once more.
    const kept = !!this.referee() && (!silent || this.refSilent() < 3000);
    if (kept || !this.mayKeep()) { void this.net.claim(this.info.id, 1000, epoch).catch(() => {}); this.noRefSince = this.now(); return; }
    this.claim = { k: this.net.key, e: epoch };
    this.becomeHost(epoch);
  }

  /** Renew the lease. Lost to someone else: play on as a guest. */
  private async renew(): Promise<void> {
    if (this.renewing || this.closed || this.role !== 'host') return;
    this.renewing = true;
    const at = this.now();
    this.lastRenew = at;
    let ok: boolean | null;
    try { ok = await this.net.claim(this.info.id, LEASE_MS, this.epoch); } catch { ok = null; }
    this.renewing = false;
    if (this.closed || this.role !== 'host') return;
    if (ok === true) {
      const lapsed = this.now() > this.leaseUntil;
      this.leaseUntil = at + LEASE_MS - 1500;
      if (lapsed) { this.pump(); this.notify(); }
    } else if (ok === false) {
      this.becomeGuest();
    }
    // The store did not answer: the lease still holds until it runs out, and then this page stops taking actions.
  }

  /** Whether the game's creator is here, caught up, and asking for the game back. */
  private creatorAsks(): boolean {
    return this.net.peers().some((p) => p.key === this.info.host && p.beacon?.g === this.info.id && p.beacon.bid === this.log.length && !(p.me && p.sameTab));
  }

  private async handBack(): Promise<void> {
    if (this.yielding) return;
    this.yielding = true;
    await this.writeAll();
    this.yielding = false;
    if (this.closed || this.role !== 'host' || !this.creatorAsks()) return;
    void this.net.claim(this.info.id, 1000, this.epoch).catch(() => {});
    this.becomeGuest();
  }

  /** Write whatever is not saved yet, whatever happens to this page meanwhile. */
  private async writeAll(): Promise<void> {
    const parts = [...this.dirty].sort((a, b) => a - b);
    const lines = this.log.slice();
    this.dirty.clear();
    for (const i of parts) {
      try { await this.net.saveChunk(this.info.id, i, lines.slice(i * CHUNK, (i + 1) * CHUNK)); } catch { /* the next page to keep the game writes it from its own copy */ }
    }
    if (this.unsaved) await this.net.saveGame(structuredClone(this.info)).catch(() => {});
  }

  // ---------------------------------------------------------------- the host

  /** Lobby over: seats nobody took go to the AI, and the game begins. The creator's to do. */
  start(): void {
    if (this.role !== 'host' || !this.isCreator() || this.info.status !== 'lobby') return;
    this.info.seats.forEach((s) => { if (s.kind === 'remote' && s.who === null) s.kind = 'ai'; });
    this.info.status = 'playing';
    this.game = freshGame(this.info);
    this.save();
    this.hooks.load(this.game);
  }

  /** Hand a seat to the AI, to the creator's screen, or open it for someone to join. The creator's to do. */
  setSeat(i: number, kind: Seat['kind']): void {
    const seat = this.info.seats[i];
    if (this.role !== 'host' || !this.isCreator() || !seat) return;
    Object.assign(seat, { kind, who: kind === 'local' ? this.net.key : null, name: kind === 'local' ? cleanName(this.nick, 'Host') : seat.hero });
    this.save();
    this.notify();
  }

  /** Resolves once everything played so far has been saved, or after `ms` if that does not come. For a page about to go. */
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

  /** Delete the game and its record for everyone. The creator's to do. */
  async end(): Promise<void> {
    if (!this.isCreator()) return;
    this.leave(false);
    await this.net.removeGame(this.info.id).catch(() => {});
  }

  private heardGuests(): void {
    if (this.closed || this.role !== 'host') return;
    let seats = false;
    for (const p of this.net.peers()) {
      const b = p.beacon;
      if (!b || b.g !== this.info.id || (p.me && p.sameTab)) continue;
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

  /** Take the next waiting action from a player, if it is theirs to take and the rules allow it. */
  private pump(): void {
    if (this.role === 'guest') return this.pumpGuest();
    // A lease that may have run out (a page asleep in the background) takes nothing until it is renewed.
    if (this.now() > this.leaseUntil) { void this.renew(); return; }
    while (!this.pumping && this.game && this.inbox.length) {
      const next = this.inbox.shift()!;
      const pid = currentPlayerId(this.game.state);
      const seat = pid === null ? null : this.info.seats[pid];
      if (next.at !== this.log.length || !seat || seat.kind === 'ai' || seat.who !== next.key) continue;
      const entry = resolve(this.game, next.line);
      if (!entry) continue;
      this.pumping = true;
      const ms = this.hooks.apply(entry);
      this.log.push(next.line);
      this.record(next.line);
      this.wait(() => { this.pumping = false; this.pump(); }, Math.min(ms, this.inbox.length ? 160 : 500));
    }
  }

  /** A line has been played on the game kept here: keep it, and let everyone know. */
  private record(line: string): void {
    this.hash = chain(this.hash, line);
    this.dirty.add(Math.floor((this.log.length - 1) / CHUNK));
    const over = this.game?.state.phase === 'gameOver';
    // (A finished game taken back to an earlier turn is in play again.)
    if (this.game && over !== (this.info.status === 'over')) { this.info.status = over ? 'over' : 'playing'; this.save(); }
    this.tell();
    void this.flush();
  }

  private async flush(): Promise<void> {
    if (this.flushing || this.closed) return;
    this.flushing = true;
    while (this.dirty.size && !this.closed && this.role === 'host') {
      // Never write over a record someone else now keeps.
      if (this.now() > this.leaseUntil) { await this.renew(); if (this.role !== 'host' || this.now() > this.leaseUntil) break; }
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
        if (this.role === 'host') this.dirty.add(i);
        if (!this.saveTrouble) { this.saveTrouble = true; this.notify(); }
        this.flushing = false;
        this.wait(() => { void this.flush(); }, 4000);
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

  /** Ask for a seat (-1: give mine up). The page keeping the game answers by changing the game's description. */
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
    if (this.closed || this.role !== 'guest') return;
    this.refSilent();
    const b = this.referee()?.beacon;
    if (b) {
      this.gone = false;
      this.noRefSince = 0;
      if (b.info) this.newInfo(b.info);
      if (b.n !== undefined && b.h !== undefined) {
        if (b.tail) this.ingest(b.tail.at, b.tail.e);
        this.hostN = b.n;
        // The kept record is the record. If this page's copy differs anywhere, it starts over from the kept one.
        // A page that has just taken the game up may hold less than the one before it had told everyone.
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
    if (this.closed || this.role !== 'guest' || at > this.confirmed.length) return;
    for (let i = 0; i < lines.length; i++) {
      const j = at + i;
      if (j < this.confirmed.length) {
        if (this.confirmed[j] !== lines[i]) {
          // The store lags behind the page keeping the game; only that page's word starts this copy over.
          if (!this.referee()) continue;
          return this.resync();
        }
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

  /** This page's copy of the record cannot be right: drop it and take the kept one again from the first line. */
  private resync(): void {
    this.confirmed = [];
    this.hashes = [0];
    this.syncing = true;
    this.hold = true;
    this.need = 0;
    this.progress = this.now();
    this.tell();
  }

  /** Square the game on screen with what has been recorded. */
  private settle(): void {
    if (!this.game || this.closed || this.role !== 'guest') return;
    if (this.syncing) {
      if (this.confirmed.length < this.hostN || this.hold) return;
      this.syncing = false;
      return this.rebuild();
    }
    while (this.acked < Math.min(this.log.length, this.confirmed.length)) {
      // The record has something other than what this player did: the record stands.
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

  /** Start the game on screen again from the first line of the record. */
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
      const entry = resolve(this.game!, line, true);
      if (!entry) {
        // A line the rules refuse ends the usable record, when nobody keeps the game to say otherwise.
        if (!this.referee()) { this.confirmed.length = this.log.length; this.hashes.length = this.log.length + 1; return true; }
        this.resync();
        return false;
      }
      if (entry.type === 'undo') this.game!.undo(entry); else if (entry.type === 'rewind') this.game!.rewind(entry.to); else this.game!.act(entry);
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
      if (this.confirmed.length <= this.log.length) return;
    }
    const line = this.confirmed[this.log.length];
    const entry = resolve(this.game, line, true);
    if (!entry) {
      if (!this.referee()) { this.confirmed.length = this.log.length; this.hashes.length = this.log.length + 1; return; }
      return this.resync();
    }
    this.pumping = true;
    const ms = this.hooks.apply(entry);
    this.log.push(line);
    this.acked++;
    this.wait(() => { this.pumping = false; this.pumpGuest(); this.notify(); }, Math.min(ms, behind > 1 ? 160 : 500));
  }

  /** Tell the screen that something it shows has changed, and only then: the others' pages chatter constantly. */
  private shown = '';
  private notify(): void {
    if (this.closed) return;
    const sig = [this.role, this.info.rev, this.info.status, this.saveTrouble, this.gone, this.note, this.status(), this.mayAct(), [...this.present()].sort().join(' ')].join('|');
    if (sig === this.shown) return;
    this.shown = sig;
    this.hooks.changed();
  }

  // ---------------------------------------------------------------- telling the others

  private tell(): void {
    if (this.closed) return;
    const b: Beacon = { g: this.info.id, k: this.net.key, reads: READS };
    if (this.nick) b.nick = cleanName(this.nick, '');
    if (this.role === 'host') {
      Object.assign(b, { host: this.epoch, n: this.log.length, h: this.hash, hb: this.beat, tail: tailOf(this.log), info: this.info });
    } else {
      if (this.want !== undefined) b.want = this.want;
      if (this.log.length > this.acked) b.q = { id: this.qid, at: this.acked, e: this.log.slice(this.acked) };
      if (this.need !== undefined) { b.need = this.need; b.ask = this.asks; }
      if (this.bid !== undefined) b.bid = this.bid;
    }
    this.net.beacon(b);
  }
}
