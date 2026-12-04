// The online connection as the hosting platform provides it: a shared store that keeps a game's record, and
// a room that reaches whoever has the page open. Either may be missing for a given viewer; the game copes.

import { CHUNK, MAX_SEND, readBeacon, readInfo, readSlice, type Beacon, type Claim, type GameInfo, type Net, type Peer } from './protocol';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const GAMES = 'mwgames';
const LOG = 'mwlog';
/** One document per game, whose lease says which page keeps the game. */
const REF = 'mwref';
const TOPIC = 'mwlog';
const chunkId = (id: string, i: number): string => `${id}-${String(i).padStart(4, '0')}`;

/** Put the parts of a record together, as far as they are whole from the start. */
export function assemble(parts: { i: number; e: string[] }[]): string[] {
  const by = new Map(parts.map((p) => [p.i, p.e]));
  const out: string[] = [];
  for (let i = 0; by.has(i); i++) {
    const e = by.get(i)!;
    out.push(...e);
    if (e.length < CHUNK) break;
  }
  return out;
}

const part = (data: Any): { i: number; e: string[] } | null =>
  (data && Number.isInteger(data.i) && data.i >= 0 && Array.isArray(data.e) && data.e.length <= CHUNK && data.e.every((x: unknown) => typeof x === 'string') ? { i: data.i, e: data.e } : null);

function ownToken(): string {
  const fresh = Array.from({ length: 20 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
  try {
    const kept = localStorage.getItem('mw-key');
    if (kept && /^[a-z0-9]{20}$/.test(kept)) return kept;
    localStorage.setItem('mw-key', fresh);
  } catch { /* no storage: the key lasts as long as the page */ }
  return fresh;
}

/** Connect to whatever the platform offers this viewer. Null when the page stands alone. */
export async function connect(claude: Any): Promise<Net | null> {
  if (!claude || typeof claude.use !== 'function') return null;
  const use = (name: string): Promise<Any> => Promise.resolve().then(() => claude.use(name)).catch(() => null);
  const [db, room, user] = await Promise.all([use('db'), use('room'), use('user')]);
  if (!db && !room) return null;
  const id: string | null = user ? await Promise.resolve(user.id()).catch(() => null) : null;
  const canWrite: boolean | null = user ? await Promise.resolve(user.can('data.write')).catch(() => null) : null;
  const key = id ?? `k_${ownToken()}`;
  let roomDead = false;
  let last = '';
  const quiet = (): void => {};
  const dead = (): void => { roomDead = true; };

  const peers = (): Peer[] => {
    if (!room || roomDead) return [];
    return (room.peers() as Any[]).filter((p) => p.kind !== 'agent').flatMap((p) => {
      const beacon = readBeacon(p.presence?.mw);
      // The platform's word for who someone is counts; failing that, the key the page itself gives.
      const who: string | undefined = p.by ?? beacon?.k ?? (p.isMe ? key : undefined);
      return who ? [{ key: who, me: !!p.isMe, sameTab: !!p.sameTab, guest: !!p.guest, beacon }] : [];
    });
  };

  return {
    key,
    get live() { return !!room && !roomDead; },
    mayHost: () => !!db && !!room && !roomDead && canWrite !== false && !peers().some((p) => p.me && p.sameTab && p.guest),
    beacon(b: Beacon | null) {
      if (!room || roomDead) return;
      let text = JSON.stringify(b);
      // Never over the platform's limit: the newest lines of the record are the part that can be left out.
      if (b && text.length > 3800) { b = { ...b, tail: { at: b.n ?? 0, e: [] } }; text = JSON.stringify(b); }
      if (text === last) return;
      last = text;
      Promise.resolve().then(() => room.presence({ mw: b })).catch(quiet);
    },
    peers,
    onPeers(fn) {
      if (!room) return quiet;
      return room.onPeers(() => fn(), dead);
    },
    send(slice) {
      if (!room || roomDead || JSON.stringify(slice).length > MAX_SEND + 800) return;
      Promise.resolve().then(() => room.emit(TOPIC, slice)).catch(quiet);
    },
    onSlice(fn) {
      if (!room) return quiet;
      return room.on(TOPIC, (msg: Any) => {
        const slice = readSlice(msg?.data);
        if (slice && !(msg.isMe && msg.sameTab)) fn(slice, msg.by ?? null);
      }, dead);
    },
    watchGames(fn) {
      if (!db) return quiet;
      return db.collection(GAMES).onSnapshot((snap: Any) => {
        const games = (snap.docs as Any[]).map((d) => readInfo(d.data())).filter((g): g is GameInfo => !!g);
        fn(games.sort((a, b) => b.created - a.created));
      }, quiet);
    },
    async saveGame(info) {
      if (!db) throw new Error('no store');
      await db.doc(`${GAMES}/${info.id}`).set(info);
    },
    async saveChunk(id, i, e) {
      if (!db) throw new Error('no store');
      await db.doc(`${LOG}/${chunkId(id, i)}`).set({ g: id, i, e });
    },
    watchLog(id, fn) {
      if (!db) return quiet;
      return db.collection(LOG).where('g', '==', id).onSnapshot((snap: Any) => {
        fn(assemble((snap.docs as Any[]).map((d) => part(d.data())).filter((p): p is { i: number; e: string[] } => !!p)));
      }, quiet);
    },
    async readLog(id) {
      if (!db) return [];
      const snap = await db.collection(LOG).where('g', '==', id).get();
      return assemble((snap.docs as Any[]).map((d) => part(d.data())).filter((p): p is { i: number; e: string[] } => !!p));
    },
    async claim(id, ttlMs, epoch) {
      if (!db) throw new Error('no store');
      const r = await db.doc(`${REF}/${id}`).acquire({ holder: key, ttlMs, data: { g: id, k: key, e: epoch } });
      return !!r?.acquired;
    },
    watchClaim(id, fn) {
      if (!db) return quiet;
      return db.collection(REF).where('g', '==', id).onSnapshot((snap: Any) => {
        const d = (snap.docs as Any[]).map((x) => x.data()).find((x) => x && x.g === id);
        const claim: Claim | null = d && typeof d.k === 'string' && Number.isFinite(d.e) ? { k: d.k, e: d.e } : null;
        fn(claim);
      }, quiet);
    },
    async removeGame(id) {
      if (!db) return;
      await db.doc(`${GAMES}/${id}`).delete();
      await db.doc(`${REF}/${id}`).delete().catch(() => {});
      const snap = await db.collection(LOG).where('g', '==', id).get();
      for (const d of snap.docs as Any[]) await db.doc(`${LOG}/${d.id}`).delete();
    },
  };
}
