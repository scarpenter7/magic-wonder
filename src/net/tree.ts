// The online connection over a tree-shaped realtime store (Firebase's Realtime Database), for the game hosted on
// its own site, away from the Claude artifact. It provides the same `Net` as `platform.ts`, so a session runs on it
// unchanged. Here every signed-in, invited player may write, so whoever is in a game can keep it: a player alone
// takes their turn with nobody else there.
//
// What lives where, under `mw/`:
//   games/<id>          { host, json }    the game's description; `host` is its creator, who alone may delete it
//   log/<id>/<part>     { n, l: [...] }   the record, in parts of 100 lines; only the first `n` lines of a part count
//   ref/<id>            { g, k, e, until } the lease on keeping the game: who holds it, and until when
//   room/<page>         { k, b, hb }      one entry per open page: who it is, and what it tells the others
//   slice/<page>        { k, n, s }       the last part of a record this page sent on request
// `room` and `slice` entries are removed by the store itself when their page goes.
//
// `Tree` is the little this needs from the store; `site/rtdb.ts` provides it from Firebase, tests from memory.

import { assemble } from './platform';
import { CHUNK, readBeacon, readInfo, readSlice, type Beacon, type Claim, type GameInfo, type Net, type Peer, type Slice } from './protocol';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export interface Tree {
  /** What to add to this page's clock to get the store's. */
  offset(): number;
  /** Write a value at a path, replacing what is there; `null` removes it. */
  set(path: string, value: unknown): Promise<void>;
  /** Write several values under a path at once (keys may hold `/`); `null` removes. */
  update(path: string, values: Record<string, unknown>): Promise<void>;
  get(path: string): Promise<unknown>;
  /** Follow the value at a path: called with it now, and again at every change. */
  watch(path: string, fn: (value: unknown) => void, failed?: () => void): () => void;
  /** Change a value in one step that cannot be interleaved: `fn` gets what is there and returns what should be, or
   *  `undefined` to leave it. Resolves whether the change was made. */
  transact(path: string, fn: (now: unknown) => unknown): Promise<boolean>;
  /** Have the store remove a path by itself when this page's connection goes. */
  dropOnLeave(path: string): Promise<void>;
  /** Whether the store can be reached: called now, and at every change. */
  online(fn: (on: boolean) => void): () => void;
  /** A key no other page has. */
  newKey(): string;
}

const ROOT = 'mw';
const quiet = (): void => {};
const json = (text: unknown): Any => { try { return typeof text === 'string' ? JSON.parse(text) : null; } catch { return null; } };
/** A list as the store hands it back: an array, or (with gaps) an object keyed by position. */
const listOf = (v: Any): string[] => {
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? x : ''));
  if (!v || typeof v !== 'object') return [];
  const out: string[] = [];
  for (const [k, x] of Object.entries(v)) { const i = Number(k); if (Number.isInteger(i) && i >= 0 && i < CHUNK && typeof x === 'string') out[i] = x; }
  return Array.from(out, (x) => x ?? '');
};
/** The parts of one game's record as the store holds them. */
const partsOf = (v: Any): { i: number; e: string[] }[] => {
  if (!v || typeof v !== 'object') return [];
  const out: { i: number; e: string[] }[] = [];
  for (const [k, p] of Object.entries(v as Record<string, Any>)) {
    const i = Number(k);
    if (!Number.isInteger(i) || i < 0 || !p || !Number.isInteger(p.n) || p.n < 0 || p.n > CHUNK) continue;
    const e = listOf(p.l).slice(0, p.n);
    if (e.length === p.n) out.push({ i, e });
  }
  return out;
};

/** How long a part just written is taken to be as this page wrote it, so that only its new lines are sent. */
const FRESH_MS = 2000;

/** The connection for the player signed in as `uid`. */
export function connectTree(tree: Tree, uid: string): Net {
  const page = tree.newKey();
  const roomPath = `${ROOT}/room/${page}`;
  const slicePath = `${ROOT}/slice/${page}`;
  let up = false;
  let room: Record<string, Any> = {};
  let told: { text: string; hb: number | undefined } | null = null;
  let want: Beacon | null = null;
  let sliceN = 0;
  let sliceUp = false;
  const written = new Map<string, { e: string[]; at: number }>();
  const peerFns = new Set<() => void>();

  /** What this page writes about itself goes out in the order it was decided, one write after another. */
  let line: Promise<unknown> = Promise.resolve();
  const inTurn = (write: () => Promise<unknown>): void => { line = line.then(write).catch(quiet); };

  /** Put this page's note where the others see it. After the connection came back, everything is sent anew. */
  const tell = (fresh = false): void => {
    if (!up) return;
    if (!want) {
      if (told || fresh) { told = null; inTurn(() => tree.set(roomPath, null)); }
      return;
    }
    const { hb, ...rest } = want;
    const text = JSON.stringify(rest);
    if (fresh || !told) {
      told = { text, hb };
      inTurn(() => tree.dropOnLeave(roomPath).then(() => tree.set(roomPath, { k: uid, b: text, hb: hb ?? 0 })));
    } else if (told.text !== text) {
      told = { text, hb };
      inTurn(() => tree.update(roomPath, { k: uid, b: text, hb: hb ?? 0 }));
    } else if (told.hb !== hb) {
      // The sign of life is a number of its own, so that it costs next to nothing to send every few seconds.
      told.hb = hb;
      inTurn(() => tree.update(roomPath, { k: uid, hb: hb ?? 0 }));
    }
  };

  tree.online((on) => {
    const was = up;
    up = on;
    if (on && !was) { sliceUp = false; tell(true); }
    peerFns.forEach((fn) => fn());
  });
  tree.watch(`${ROOT}/room`, (v) => { room = v && typeof v === 'object' ? v as Record<string, Any> : {}; peerFns.forEach((fn) => fn()); });

  const peers = (): Peer[] => {
    if (!up) return [];
    const out: Peer[] = [];
    for (const [id, v] of Object.entries(room)) {
      if (!v || typeof v.k !== 'string') continue;
      const raw = json(v.b);
      const beacon = readBeacon(raw && typeof raw === 'object' ? { ...raw, ...(Number.isInteger(v.hb) && raw.host !== undefined ? { hb: v.hb } : {}) } : null);
      // The store's rules let a page write only an entry carrying its own id, so `k` is who it is.
      out.push({ key: v.k, me: v.k === uid, sameTab: id === page, guest: false, beacon });
    }
    return out;
  };

  return {
    key: uid,
    get live() { return up; },
    mayHost: () => up,
    beacon(b: Beacon | null) { want = b; tell(); },
    peers,
    onPeers(fn) { peerFns.add(fn); return () => { peerFns.delete(fn); }; },
    send(slice: Slice) {
      if (!up) return;
      const body = { k: uid, n: ++sliceN, s: JSON.stringify(slice) };
      const first = !sliceUp;
      sliceUp = true;
      inTurn(() => (first ? tree.dropOnLeave(slicePath) : Promise.resolve()).then(() => tree.set(slicePath, body)));
    },
    onSlice(fn) {
      // What was sent before this page began to listen is not for it.
      let first = true;
      const seen = new Map<string, number>();
      return tree.watch(`${ROOT}/slice`, (v) => {
        const all = v && typeof v === 'object' ? v as Record<string, Any> : {};
        for (const [id, x] of Object.entries(all)) {
          if (!x || !Number.isInteger(x.n) || seen.get(id) === x.n) continue;
          seen.set(id, x.n);
          if (first || id === page) continue;
          const slice = readSlice(json(x.s));
          if (slice) fn(slice, typeof x.k === 'string' ? x.k : null);
        }
        first = false;
      });
    },
    watchGames(fn) {
      return tree.watch(`${ROOT}/games`, (v) => {
        const games: GameInfo[] = [];
        for (const [id, x] of Object.entries(v && typeof v === 'object' ? v as Record<string, Any> : {})) {
          const info = readInfo(json(x?.json));
          if (info && info.id === id && info.host === x.host) games.push(info);
        }
        fn(games.sort((a, b) => b.created - a.created));
      });
    },
    async saveGame(info) {
      await tree.set(`${ROOT}/games/${info.id}`, { host: info.host, json: JSON.stringify(info) });
    },
    async saveChunk(id, i, e) {
      const path = `${ROOT}/log/${id}/${i}`;
      const was = written.get(path);
      const now = Date.now();
      const grown = !!was && now - was.at < FRESH_MS && was.e.length <= e.length && was.e.every((line, j) => line === e[j]);
      written.set(path, { e: e.slice(), at: now });
      if (grown) {
        const more: Record<string, unknown> = { n: e.length };
        for (let j = was!.e.length; j < e.length; j++) more[`l/${j}`] = e[j];
        try { await tree.update(path, more); } catch (err) { written.delete(path); throw err; }
      } else {
        try { await tree.set(path, { n: e.length, l: e }); } catch (err) { written.delete(path); throw err; }
      }
    },
    watchLog(id, fn) {
      return tree.watch(`${ROOT}/log/${id}`, (v) => fn(assemble(partsOf(v))));
    },
    async readLog(id) {
      return assemble(partsOf(await tree.get(`${ROOT}/log/${id}`)));
    },
    async claim(id, ttlMs, epoch) {
      return tree.transact(`${ROOT}/ref/${id}`, (cur) => {
        const c = cur as { k?: unknown; until?: unknown } | null;
        const now = Date.now() + tree.offset();
        // Someone else's lease that has not run out stands. One's own (this page's, or another of the same player's) is renewed or taken.
        if (c && typeof c.until === 'number' && c.until > now && c.k !== uid) return undefined;
        return { g: id, k: uid, e: epoch, until: now + ttlMs };
      });
    },
    watchClaim(id, fn) {
      return tree.watch(`${ROOT}/ref/${id}`, (v) => {
        const d = v as { k?: unknown; e?: unknown } | null;
        const claim: Claim | null = d && typeof d.k === 'string' && typeof d.e === 'number' && Number.isFinite(d.e) ? { k: d.k, e: d.e } : null;
        fn(claim);
      });
    },
    async removeGame(id) {
      for (const key of [...written.keys()]) if (key.startsWith(`${ROOT}/log/${id}/`)) written.delete(key);
      await tree.update(ROOT, { [`games/${id}`]: null, [`ref/${id}`]: null, [`log/${id}`]: null });
    },
  };
}
