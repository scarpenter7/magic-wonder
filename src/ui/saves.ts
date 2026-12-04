// Saved games played at this screen (against the AI, or pass-and-play): as many as the player likes, each in a slot
// of its own. Every slot is kept twice. In the shared page's store, in the player's own corner of it that nobody
// else can read, so that it follows them to any device. And in this browser, so that it is there at once, and still
// there when the store cannot be reached; whatever the browser kept while the store was away is sent on later.
//
// In the store a slot is two documents: a small summary, which is all the list of saved games reads, and the game
// itself, as one string of JSON, read only when the game is opened or exported. A deleted slot leaves its summary
// behind marked as deleted, so that a copy still kept in another browser is let go, not sent back.

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

/** What the list of saved games shows of a slot. */
export interface SaveMeta {
  id: string;
  created: number;
  updated: number;
  /** One entry per hero: the player's name, the hero, and whether the AI plays it. */
  players: { name: string; hero: string; ai: boolean }[];
  round: number;
  totalRounds: number;
}

/** A slot in full: its summary and the game as the page keeps it. */
/** A kept game without its turns to replay, noting whose they were, so that their Replay buttons can say so (G64). */
export function withoutTurns(kept: Record<string, unknown>): Record<string, unknown> {
  const turns = Array.isArray(kept.turns) ? kept.turns as { pid?: unknown; open?: unknown }[] : [];
  return { ...kept, turns: [], turnsLost: turns.filter((k) => !k.open && Number.isInteger(k.pid)).map((k) => k.pid) };
}

export interface SaveFile { meta: SaveMeta; kept: Record<string, unknown> }

/** One line of the list of saved games. */
export interface SaveEntry { meta: SaveMeta; local: boolean; remote: boolean }

/** How far the store has answered: not there at all, not yet, in full, or not within the time allowed. */
export type RemoteState = 'none' | 'loading' | 'ready' | 'slow' | 'failed';

const LOCAL = 'mw-slot-';
/** The browser keeps this many slots at most, the newest; the store keeps them all. */
const LOCAL_MAX = 12;
/** Under the store's 256 KiB a document, with room for the fields around the game. */
const BODY_MAX = 250_000;
/** Moves are sent to the store at most this often: a burst of them (an AI turn) becomes one write. */
const EVERY_MS = 2500;

const bytes = (s: string): number => new TextEncoder().encode(s).length;

export function newSaveId(): string {
  return `g${Date.now().toString(36)}${Array.from({ length: 6 }, () => Math.floor(Math.random() * 36).toString(36)).join('')}`;
}

/** A summary as it came from the store or the browser, checked field by field; null if it is not one. */
export function readMeta(x: Any): SaveMeta | null {
  if (!x || typeof x !== 'object') return null;
  const { id, created, updated, players, round, totalRounds } = x;
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,60}$/.test(id)) return null;
  if (![created, updated, round, totalRounds].every((n) => typeof n === 'number' && Number.isFinite(n))) return null;
  if (!Array.isArray(players) || !players.length || players.length > 8) return null;
  const ps: SaveMeta['players'] = [];
  for (const p of players as Any[]) {
    if (!p || typeof p.name !== 'string' || typeof p.hero !== 'string') return null;
    ps.push({ name: p.name.slice(0, 40), hero: p.hero.slice(0, 40), ai: !!p.ai });
  }
  return { id, created, updated, players: ps, round, totalRounds };
}

// ---------------------------------------------------------------- this browser

function localKeys(): string[] {
  try { return Object.keys(localStorage).filter((k) => k.startsWith(LOCAL)); } catch { return []; }
}

function localRead(id: string): SaveFile | null {
  try {
    const f = JSON.parse(localStorage.getItem(LOCAL + id) ?? 'null');
    const meta = readMeta(f?.meta);
    return meta && f.kept && typeof f.kept === 'object' ? { meta, kept: f.kept } : null;
  } catch { return null; }
}

function localMetas(): SaveMeta[] {
  return localKeys().map((k) => localRead(k.slice(LOCAL.length))?.meta).filter((m): m is SaveMeta => !!m);
}

function localDrop(id: string): void { try { localStorage.removeItem(LOCAL + id); } catch { /* nothing kept */ } }

/** Keep a slot in this browser. When the browser is full, the oldest other slots make room, then the turns to replay. */
function localWrite(file: SaveFile): void {
  const text = (kept: Record<string, unknown>) => JSON.stringify({ meta: file.meta, kept });
  const tryPut = (s: string): boolean => { try { localStorage.setItem(LOCAL + file.meta.id, s); return true; } catch { return false; } };
  const others = () => localMetas().filter((m) => m.id !== file.meta.id).sort((a, b) => a.updated - b.updated);
  for (const m of others().slice(0, Math.max(0, others().length - (LOCAL_MAX - 1)))) localDrop(m.id);
  const full = text(file.kept);
  if (tryPut(full)) return;
  for (const m of others()) { localDrop(m.id); if (tryPut(full)) return; }
  tryPut(text(withoutTurns(file.kept)));
}

// ---------------------------------------------------------------- the store

export class Saves {
  private db: Any = null;
  private uid: string | null = null;
  private remote = new Map<string, SaveMeta & { deleted?: boolean }>();
  private pending = new Map<string, SaveFile>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<void> = Promise.resolve();
  private synced = false;
  state: RemoteState = 'none';
  /** Set when the store refused something, to be shown to the player. */
  trouble = '';

  constructor(private changed: () => void = () => {}) {}

  /** Find the player's corner of the store, if this page has one, and follow what is saved there. */
  async attach(claude: Any): Promise<void> {
    if (!claude || typeof claude.use !== 'function') return;
    const use = (name: string): Promise<Any> => Promise.resolve().then(() => claude.use(name)).catch(() => null);
    const [db, user] = await Promise.all([use('db'), use('user')]);
    if (!db || !user) return;
    const uid = await Promise.resolve(user.id()).catch(() => null);
    // Someone who may not write to the page (a viewer) has no corner of their own to write in.
    const may = await Promise.resolve(user.can?.('data.write')).catch(() => null);
    if (typeof uid !== 'string' || !uid || may === false) return;
    this.db = db;
    this.uid = uid;
    this.state = 'loading';
    this.changed();
    const slow = setTimeout(() => { if (this.state === 'loading') { this.state = 'slow'; this.changed(); } }, 10_000);
    try {
      this.summaries().onSnapshot((snap: Any) => {
        const seen = new Map<string, SaveMeta & { deleted?: boolean }>();
        for (const d of snap.docs as Any[]) {
          const body = d.data();
          if (body?.deleted === true && typeof body.id === 'string') {
            seen.set(body.id, { id: body.id, created: 0, updated: Number(body.updated) || 0, players: [], round: 0, totalRounds: 0, deleted: true });
            continue;
          }
          const meta = readMeta(body);
          if (meta) seen.set(meta.id, meta);
        }
        this.remote = seen;
        if (!snap.metadata?.fromCache) {
          clearTimeout(slow);
          this.state = 'ready';
          if (!this.synced) { this.synced = true; this.sync(); }
        }
        this.changed();
      }, () => { clearTimeout(slow); this.state = 'failed'; this.changed(); });
    } catch {
      clearTimeout(slow);
      this.state = 'failed';
      this.changed();
    }
  }

  private summaries(): Any { return this.db.collection(`data/users/${this.uid}/mw/saves`); }
  private bodyDoc(id: string): Any { return this.db.doc(`data/users/${this.uid}/mw/bodies/${id}`); }

  /** Once the store has answered: what this browser kept that the store has not, is sent; what was deleted, goes. */
  private sync(): void {
    for (const m of localMetas()) {
      const r = this.remote.get(m.id);
      if (r?.deleted && r.updated >= m.updated) { localDrop(m.id); continue; }
      if (!r || r.updated < m.updated) { const f = localRead(m.id); if (f) this.pending.set(m.id, f); }
    }
    if (this.pending.size) this.later();
  }

  /** Every saved game, newest first. */
  list(): SaveEntry[] {
    const all = new Map<string, SaveEntry>();
    for (const m of localMetas()) all.set(m.id, { meta: m, local: true, remote: false });
    for (const [id, m] of this.remote) {
      const here = all.get(id);
      if (m.deleted) { if (here && m.updated >= here.meta.updated) all.delete(id); continue; }
      if (!here) all.set(id, { meta: m, local: false, remote: true });
      else all.set(id, { meta: here.meta.updated >= m.updated ? here.meta : m, local: true, remote: true });
    }
    for (const f of this.pending.values()) { const e = all.get(f.meta.id); if (e) e.meta = f.meta; }
    return [...all.values()].sort((a, b) => b.meta.updated - a.meta.updated);
  }

  /** Whether a slot is kept in the store (or about to be). */
  get online(): boolean { return !!this.db; }

  /** Keep a game: in this browser now, in the store when the moves pause. */
  put(file: SaveFile): void {
    localWrite(file);
    if (!this.db) return;
    this.pending.set(file.meta.id, file);
    this.later();
  }

  private later(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, EVERY_MS);
  }

  /** Send whatever is waiting to the store now, one write after another. */
  flush(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    if (!this.db || !this.pending.size) return this.writing;
    const batch = [...this.pending.values()];
    this.pending.clear();
    this.writing = this.writing.then(async () => {
      for (const f of batch) {
        // A newer copy of the same game, kept while this one was waiting, is sent in its place by the next flush.
        if (this.pending.has(f.meta.id)) continue;
        await this.send(f);
      }
    });
    return this.writing;
  }

  private async send(f: SaveFile): Promise<void> {
    let json = JSON.stringify(f.kept);
    if (bytes(json) > BODY_MAX) json = JSON.stringify(withoutTurns(f.kept));
    if (bytes(json) > BODY_MAX) { this.trouble = 'A game was too large to save online; it is kept in this browser only.'; this.changed(); return; }
    const attempt = async (): Promise<void> => {
      // The game first, then its summary: a summary in the store always has its game there too.
      await this.bodyDoc(f.meta.id).set({ id: f.meta.id, updated: f.meta.updated, json });
      await this.summaries().doc(f.meta.id).set({ ...f.meta });
    };
    try {
      await attempt();
    } catch (e: Any) {
      if (e?.code === 'unavailable' || e?.code === 'resource_exhausted') {
        await new Promise((done) => setTimeout(done, 800 + Math.random() * 1200));
        try { await attempt(); return; } catch { /* kept in the browser, sent again at the next save */ }
        if (!this.pending.has(f.meta.id)) { this.pending.set(f.meta.id, f); this.later(); }
        return;
      }
      this.trouble = e?.code === 'quota_exceeded' ? 'The shared page has no room left for saved games. Delete some old ones; until then, games are kept in this browser only.'
        : 'Your games cannot be saved online here, so they are kept in this browser only.';
      if (e?.code !== 'quota_exceeded') this.db = null;
      this.changed();
    }
  }

  /** A saved game in full: the newer of the browser's copy and the store's. */
  async load(id: string): Promise<SaveFile | null> {
    const waiting = this.pending.get(id);
    if (waiting) return waiting;
    const here = localRead(id);
    const there = this.remote.get(id);
    if (!this.db || !there || there.deleted || (here && here.meta.updated >= there.updated)) return here;
    try {
      const snap = await this.bodyDoc(id).get();
      const body = snap.exists ? snap.data() : null;
      const kept = typeof body?.json === 'string' ? JSON.parse(body.json) : null;
      if (kept && typeof kept === 'object') return { meta: there, kept };
    } catch { /* the browser's copy, if any, will do */ }
    return here;
  }

  /** Delete a saved game everywhere. */
  async remove(id: string): Promise<void> {
    this.pending.delete(id);
    localDrop(id);
    const known = this.remote.get(id);
    if (known) this.remote.set(id, { ...known, deleted: true, updated: Date.now() });
    this.changed();
    if (!this.db) return;
    const db = this.db;
    this.writing = this.writing.then(async () => {
      try {
        await this.summaries().doc(id).set({ id, deleted: true, updated: Date.now() });
        await db.doc(`data/users/${this.uid}/mw/bodies/${id}`).delete();
      } catch { /* the store will be told the next time: the browser has already let it go */ }
    });
    await this.writing;
  }
}
