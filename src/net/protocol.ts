// What the players' pages say to each other in an online game, and how each checks what it hears.
//
// The game's record (the setup and the list of every action taken, in order) is kept in the shared store. While
// people are in the game, one of their pages keeps it (called the host here, whoever it is at the moment): it alone
// adds to the record. Everyone else rebuilds the same game from that record, because the rules are deterministic.
// A player whose turn it is sends their actions to that page, which checks each against the rules before adding it
// to the record. Nothing a page hears from another is trusted until the rules accept it.

import { HEROES, type Action, type RewindEntry, type UndoEntry } from '../engine';

/**
 * What this version of the page can read of a game's record, told to the others: 1 since a record can take the game back
 * to an earlier turn (2026-12-30). A page left open from before stops at such a line until it is reloaded.
 */
export const READS = 1;

/** One line of the record: an action, taking the last one back, or taking the whole game back to an earlier turn. */
export type Entry = Action | UndoEntry | RewindEntry;

/** Who sits where. A `local` seat is played at the host's own screen; a `remote` one by whoever holds `who`. */
export interface Seat { hero: string; kind: 'local' | 'ai' | 'remote'; who: string | null; name: string }

export interface GameInfo {
  v: 1;
  id: string;
  /** The key of the player who created the game: they alone may delete it, and the lobby is theirs. */
  host: string;
  created: number;
  /** Counts the host's changes to this description, so that the newest one wins wherever it is heard. */
  rev: number;
  seed: number;
  rounds: number;
  /** The set of cards and Skills the game is played with. A game hosted before there was a choice has none: set 1. */
  rules?: number;
  status: 'lobby' | 'playing' | 'over';
  seats: Seat[];
  /** How hard the AI heroes think (playouts), as the creator chose: whichever page runs them. */
  ai?: number;
}

/** What a page tells the others about itself, kept current for as long as it is open. */
export interface Beacon {
  /** The game this page is in. */
  g: string;
  /** The key this page claims; the platform's own word for who it is counts for more when there is one. */
  k: string;
  nick?: string;
  /** The page keeping the game only: marks it, with the number its lease was taken under. */
  host?: number;
  /** The page keeping the game only: how long the record is, its checksum, and its newest lines. */
  n?: number;
  h?: number;
  tail?: { at: number; e: string[] };
  /** The page keeping the game only: counts up every few seconds while that page is awake, as its sign of life. */
  hb?: number;
  /** Host only: the game's description, for pages that cannot read the shared data. */
  info?: GameInfo;
  /** Guest: the seat it would like (-1 to give its seat up). */
  want?: number;
  /** Guest: actions it has taken that the host has not yet recorded, starting at line `at`. */
  q?: { id: string; at: number; e: string[] };
  /** Guest: the first line it is missing, when the record did not reach it another way. */
  need?: number;
  /** Guest: counts the times it has asked, so that asking again for the same line is heard as a new request. */
  ask?: number;
  /** The game's creator, caught up to this many lines: asks the page keeping the game to hand it back. */
  bid?: number;
  /** What this page can read of a record (see `READS`). Pages from before there was such a number say nothing. */
  reads?: number;
}

/** Who holds the lease on keeping a game, as the store says: their key, and the number they took it under. */
export interface Claim { k: string; e: number }

/** A part of the record sent on request. */
export interface Slice { g: string; at: number; e: string[] }

export const CHUNK = 100;
/** Sizes are kept well inside the platform's 4 KiB limit for anything sent between pages. */
export const MAX_SEND = 2400;

const ID = /^[a-z0-9]{6,24}$/;
const KEY = /^[A-Za-z0-9_.~:@+-]{3,80}$/;

/** The same text for the same value whatever order its fields were written in. */
export function canon(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canon).join(',')}]`;
  if (value && typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    return `{${Object.keys(rec).filter((k) => rec[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canon(rec[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** A running checksum of the record: two pages with the same number after the same line hold the same record. */
export function chain(hash: number, line: string): number {
  let h = (hash ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < line.length; i++) h = Math.imul(h ^ line.charCodeAt(i), 16777619) >>> 0;
  return h;
}

export const newId = (): string => Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');

/** A name typed by a player, made safe to keep: plain text of modest length. It is still escaped when shown. */
export const cleanName = (name: unknown, fallback: string): string =>
  (typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 20) : '') || fallback;

const isKey = (v: unknown): v is string => typeof v === 'string' && KEY.test(v);
const lines = (v: unknown): string[] | null => (Array.isArray(v) && v.length <= 400 && v.every((x) => typeof x === 'string' && x.length <= 1200) ? (v as string[]) : null);

/** Read a game's description from shared data, or null if it is not one. */
export function readInfo(raw: unknown): GameInfo | null {
  const d = raw as Partial<GameInfo> | null;
  if (!d || d.v !== 1 || typeof d.id !== 'string' || !ID.test(d.id) || !isKey(d.host)) return null;
  if (!Number.isFinite(d.created) || !Number.isInteger(d.rev) || !Number.isInteger(d.seed) || ![2, 4, 6].includes(d.rounds as number)) return null;
  if (d.status !== 'lobby' && d.status !== 'playing' && d.status !== 'over') return null;
  if (!Array.isArray(d.seats) || d.seats.length < 1 || d.seats.length > 4) return null;
  const seats: Seat[] = [];
  for (const s of d.seats as Partial<Seat>[]) {
    if (!s || !HEROES.includes(s.hero as string) || !['local', 'ai', 'remote'].includes(s.kind as string)) return null;
    if (s.who !== null && !isKey(s.who)) return null;
    seats.push({ hero: s.hero!, kind: s.kind!, who: s.who ?? null, name: cleanName(s.name, s.hero!) });
  }
  const rules = Number.isInteger(d.rules) && d.rules! >= 1 && d.rules! <= 99 ? { rules: d.rules! } : {};
  const ai = Number.isInteger(d.ai) && d.ai! >= 20 && d.ai! <= 2000 ? { ai: d.ai! } : {};
  return { v: 1, id: d.id, host: d.host, created: d.created!, rev: d.rev!, seed: d.seed!, rounds: d.rounds!, ...rules, ...ai, status: d.status, seats };
}

/** Read what another page says about itself, or null if it says nothing usable. */
export function readBeacon(raw: unknown): Beacon | null {
  const d = raw as Partial<Beacon> | null;
  if (!d || typeof d !== 'object' || typeof d.g !== 'string' || !ID.test(d.g) || !isKey(d.k)) return null;
  const out: Beacon = { g: d.g, k: d.k };
  if (typeof d.nick === 'string') out.nick = cleanName(d.nick, '');
  if (Number.isFinite(d.host)) out.host = d.host;
  if (Number.isInteger(d.n) && d.n! >= 0) out.n = d.n;
  if (Number.isFinite(d.h)) out.h = d.h;
  if (Number.isInteger(d.hb) && d.hb! >= 0) out.hb = d.hb;
  if (Number.isInteger(d.want)) out.want = d.want;
  if (Number.isInteger(d.need) && d.need! >= 0) out.need = d.need;
  if (Number.isInteger(d.ask)) out.ask = d.ask;
  if (Number.isInteger(d.bid) && d.bid! >= 0) out.bid = d.bid;
  if (Number.isInteger(d.reads) && d.reads! >= 0) out.reads = d.reads;
  const info = d.info ? readInfo(d.info) : null;
  if (info && info.id === d.g) out.info = info;
  const tail = d.tail && lines(d.tail.e);
  if (tail && Number.isInteger(d.tail!.at) && d.tail!.at >= 0) out.tail = { at: d.tail!.at, e: tail };
  const q = d.q && lines(d.q.e);
  if (q && Number.isInteger(d.q!.at) && d.q!.at >= 0 && typeof d.q!.id === 'string' && d.q!.id.length <= 24) out.q = { id: d.q!.id, at: d.q!.at, e: q };
  return out;
}

export function readSlice(raw: unknown): Slice | null {
  const d = raw as Partial<Slice> | null;
  const e = d && lines(d.e);
  if (!d || !e || typeof d.g !== 'string' || !ID.test(d.g) || !Number.isInteger(d.at) || d.at! < 0) return null;
  return { g: d.g, at: d.at!, e };
}

/** As many lines from `from` on as fit in one message. */
export function fit(all: string[], from: number, budget = MAX_SEND): string[] {
  const out: string[] = [];
  let size = 0;
  for (let i = from; i < all.length; i++) {
    size += all[i].length + 3;
    if (size > budget && out.length) break;
    out.push(all[i]);
  }
  return out;
}

/** The newest lines that fit in one message, and where they start. */
export function tailOf(all: string[], budget = MAX_SEND): { at: number; e: string[] } {
  let at = all.length;
  let size = 0;
  while (at > 0 && size + all[at - 1].length + 3 <= budget) size += all[--at].length + 3;
  return { at, e: all.slice(at) };
}

// ---------------------------------------------------------------- the connection

export interface Peer { key: string; me: boolean; sameTab: boolean; guest: boolean; beacon: Beacon | null }

/** What a session needs from the place the page is hosted. `platform.ts` provides it; tests provide their own. */
export interface Net {
  /** This viewer's key: who they are, as far as seats are concerned. */
  key: string;
  /** Whether this page can reach the others who have it open. Without that it can only watch. */
  readonly live: boolean;
  /** False when it is known that this viewer cannot keep a game's record, so cannot keep a game going. */
  mayHost(): boolean;
  /** Take or renew the lease on keeping a game, for `ttlMs`. False if someone else holds it. */
  claim(id: string, ttlMs: number, epoch: number): Promise<boolean>;
  /** Who holds the lease on keeping a game (null: nobody ever has). */
  watchClaim(id: string, fn: (claim: Claim | null) => void): () => void;
  /** Tell the others about this page (null: nothing to tell). */
  beacon(b: Beacon | null): void;
  /** Everyone who has the page open now, this page included. */
  peers(): Peer[];
  onPeers(fn: () => void): () => void;
  send(slice: Slice): void;
  /** `from` is the sender's key where the platform vouches for it. */
  onSlice(fn: (slice: Slice, from: string | null) => void): () => void;
  /** The games on record, newest first. */
  watchGames(fn: (games: GameInfo[]) => void): () => void;
  saveGame(info: GameInfo): Promise<void>;
  saveChunk(id: string, i: number, e: string[]): Promise<void>;
  /** The record of one game, as far as it is whole from the start. */
  watchLog(id: string, fn: (all: string[]) => void): () => void;
  readLog(id: string): Promise<string[]>;
  /** Remove a game and its record. */
  removeGame(id: string): Promise<void>;
}
