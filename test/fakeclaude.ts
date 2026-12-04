// A stand-in for the hosting platform's shared store and room, shaped like the real ones and as strict about
// sizes and permissions, so that several "viewers" can play a game against each other inside one test.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
type Level = 'view' | 'interact' | 'admin';

interface ViewerOptions { id: string | null; level?: Level; guest?: boolean; vouched?: boolean; db?: boolean; room?: boolean }
interface Tab { peer: string; opts: Required<ViewerOptions>; presence: Record<string, Any>; onPeers: Set<(c: Any) => void>; topics: Map<string, Set<(m: Any) => void>> }

const sortKeys = (v: Any): Any => (Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v);
const bytes = (v: Any): number => new TextEncoder().encode(JSON.stringify(v)).length;
const fail = (code: string, message: string): Promise<never> => Promise.reject({ code, message });
/** Whether a path lies in someone else's private corner of the store (`data/users/<id>/`), which reads as empty. */
const hidden = (path: string, id: string | null): boolean => { const m = /^data\/users\/([^/]+)(\/|$)/.exec(path); return !!m && m[1] !== id; };

export class Hub {
  docs = new Map<string, Any>();
  /** Leases on documents: who holds each, and until when. */
  leases = new Map<string, { holder: string; until: number }>();
  /** Anything a page did that the real platform would have refused. */
  errors: string[] = [];
  /** Writes to paths matching this are silently lost, as if the page had closed first. */
  lose: RegExp | null = null;
  writes = 0;
  latency = 5;
  /** The share of room messages that never arrive (the real room promises nothing about delivery). */
  dropMessages = 0;
  private dice = 7;
  private chance(): number { this.dice = (this.dice * 48271) % 2147483647; return this.dice / 2147483647; }
  private tabs: Tab[] = [];
  private watchers: { col: string; where: [string, Any] | null; fn: (snap: Any) => void; tab: Tab }[] = [];
  private n = 0;

  private later(fn: () => void): void { setTimeout(fn, this.latency); }

  private snap(col: string, where: [string, Any] | null, viewer: string | null = null): Any {
    const docs = [...this.docs.entries()].filter(([path]) => !hidden(path, viewer) && path.startsWith(`${col}/`) && path.split('/').length === col.split('/').length + 1)
      .filter(([, body]) => !where || body[where[0]] === where[1]).sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([path, body]) => ({ id: path.split('/').pop()!, exists: true, data: () => structuredClone(body), metadata: { fromCache: false, hasPendingWrites: false } }));
    return { docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: false, hasPendingWrites: false } };
  }

  private touched(path: string): void {
    const col = path.split('/').slice(0, -1).join('/');
    for (const w of this.watchers) if (w.col === col) this.later(() => { if (this.watchers.includes(w)) w.fn(this.snap(w.col, w.where, w.tab.opts.id)); });
  }

  private peersFor(me: Tab): Any[] {
    return this.tabs.filter((t) => t.opts.room).map((t) => Object.freeze({
      peer: t.peer, by: t.opts.vouched ? t.opts.id : null, isMe: t.opts.id !== null && t.opts.id === me.opts.id || t === me, sameTab: t === me, kind: 'viewer', guest: t.opts.guest,
      presence: structuredClone(t.presence), updatedAt: Date.now(),
    }));
  }

  private roomChanged(): void {
    for (const t of this.tabs) for (const fn of [...t.onPeers]) this.later(() => { if (t.onPeers.has(fn)) fn({ peers: this.peersFor(t), joined: [], left: [], updated: [] }); });
  }

  /** Close a viewer's page: it leaves the room and hears nothing more. */
  close(claude: Any): void {
    const tab: Tab = claude.tab;
    this.tabs = this.tabs.filter((t) => t !== tab);
    this.watchers = this.watchers.filter((w) => w.tab !== tab);
    tab.onPeers.clear();
    tab.topics.clear();
    this.roomChanged();
  }

  /** One page open in one browser tab: what `window.claude` would be there. */
  viewer(options: ViewerOptions): Any {
    const opts = { level: 'view' as Level, guest: false, vouched: true, db: true, room: true, ...options };
    const tab: Tab = { peer: `peer${++this.n}`, opts, presence: {}, onPeers: new Set(), topics: new Map() };
    this.tabs.push(tab);
    const mayWrite = opts.level !== 'view';

    const docRef = (path: string): Any => ({
      id: path.split('/').pop(), path,
      get: async () => ({ id: path.split('/').pop(), exists: this.docs.has(path) && !hidden(path, opts.id), data: () => structuredClone(this.docs.get(path)), metadata: { fromCache: false, hasPendingWrites: false } }),
      set: (data: Any) => {
        if (!mayWrite || hidden(path, opts.id)) return fail('invalid_argument', 'this viewer may not write');
        if (!data || typeof data !== 'object' || Array.isArray(data)) return fail('invalid_argument', 'body must be an object');
        if (bytes(data) > 256 * 1024) { this.errors.push(`document too large: ${path}`); return fail('invalid_argument', 'too large'); }
        this.writes++;
        if (this.lose?.test(path)) return Promise.resolve();
        // The real store does not keep the order of fields.
        this.docs.set(path, sortKeys(structuredClone(data)));
        this.touched(path);
        return new Promise<void>((done) => this.later(done));
      },
      acquire: (o: { holder: string; ttlMs?: number; data?: Record<string, Any> }) => {
        if (!mayWrite || hidden(path, opts.id)) return fail('invalid_argument', 'this viewer may not write');
        const now = Date.now();
        const ttl = Math.min(600000, Math.max(1000, o.ttlMs || 30000));
        const held = this.leases.get(path);
        if (held && held.until > now && held.holder !== o.holder) return new Promise((done) => this.later(() => done({ acquired: false, expiresAt: new Date(held.until).toISOString() })));
        this.writes++;
        this.leases.set(path, { holder: o.holder, until: now + ttl });
        if (o.data) { this.docs.set(path, sortKeys({ ...(this.docs.get(path) ?? {}), ...structuredClone(o.data) })); this.touched(path); }
        return new Promise((done) => this.later(() => done({ acquired: true, version: 1, expiresAt: new Date(now + ttl).toISOString(), holder: o.holder })));
      },
      delete: () => {
        if (!mayWrite || hidden(path, opts.id)) return fail('invalid_argument', 'this viewer may not write');
        this.docs.delete(path);
        this.leases.delete(path);
        this.touched(path);
        return Promise.resolve();
      },
    });
    const query = (col: string, where: [string, Any] | null): Any => ({
      path: col,
      where: (field: string, op: string, value: Any) => { if (op !== '==') throw new Error('fake store: only == is supported'); return query(col, [field, value]); },
      get: async () => this.snap(col, where, opts.id),
      onSnapshot: (fn: (snap: Any) => void) => {
        const w = { col, where, fn, tab };
        this.watchers.push(w);
        this.later(() => { if (this.watchers.includes(w)) fn(this.snap(col, where, opts.id)); });
        return () => { this.watchers = this.watchers.filter((x) => x !== w); };
      },
      doc: (id: string) => docRef(`${col}/${id}`),
    });
    const db = { doc: (path: string) => { if (path.split('/').length % 2) throw new TypeError('document paths have an even number of segments'); return docRef(path); },
      collection: (path: string) => { if (path.split('/').length % 2 === 0) throw new TypeError('collection paths have an odd number of segments'); return query(path, null); } };

    const room = {
      peers: () => Object.freeze(this.peersFor(tab)),
      onPeers: (fn: (c: Any) => void) => { tab.onPeers.add(fn); this.later(() => { if (tab.onPeers.has(fn)) fn({ peers: this.peersFor(tab) }); }); return () => tab.onPeers.delete(fn); },
      presence: (patch: Record<string, Any>) => {
        const merged = { ...tab.presence };
        for (const [k, v] of Object.entries(patch)) { if (v === null) delete merged[k]; else merged[k] = structuredClone(v); }
        if (bytes(merged) > 4096) { this.errors.push(`presence over 4 KiB (${bytes(merged)})`); return fail('invalid_argument', 'presence too large'); }
        tab.presence = merged;
        this.roomChanged();
        return Promise.resolve();
      },
      emit: (topic: string, data: Any) => {
        if (!/^[a-z][a-z0-9_.-]{0,47}$/.test(topic)) { this.errors.push(`bad topic ${topic}`); return fail('invalid_argument', 'topic'); }
        if (opts.level === 'view') return fail('not_permitted', 'viewers may not send');
        if (bytes(data) > 4096) { this.errors.push(`message over 4 KiB (${bytes(data)})`); return fail('invalid_argument', 'too large'); }
        const copy = structuredClone(data);
        for (const t of this.tabs) for (const fn of [...(t.topics.get(topic) ?? [])]) {
          if (this.chance() < this.dropMessages) continue;
          this.later(() => fn({ topic, data: structuredClone(copy), peer: tab.peer, by: opts.vouched ? opts.id : null, isMe: t === tab || (opts.id !== null && t.opts.id === opts.id), sameTab: t === tab, kind: 'viewer', guest: opts.guest }));
        }
        return Promise.resolve();
      },
      on: (topic: string, fn: (m: Any) => void) => { if (!tab.topics.has(topic)) tab.topics.set(topic, new Set()); tab.topics.get(topic)!.add(fn); return () => tab.topics.get(topic)?.delete(fn); },
      connected: () => true,
    };
    const user = { id: async () => opts.id, can: async (name: string) => (opts.guest ? null : name === 'data.write' ? mayWrite : false), isOwner: async () => opts.level === 'admin', canEdit: async () => opts.level === 'admin' };
    return { tab, use: async (name: string) => (name === 'db' ? (opts.db ? db : null) : name === 'room' ? (opts.room ? room : null) : name === 'user' ? user : null) };
  }
}
