// A stand-in for the realtime store the hosted site uses (Firebase's Realtime Database), kept in memory: one tree of
// values, pages that follow parts of it, and entries the store removes by itself when a page's connection goes.
// Like the real one it keeps no empty lists or objects, and hands a list with gaps back as an object.
/* eslint-disable @typescript-eslint/no-explicit-any */
import type { Tree } from '../src/net/tree';

type Any = any;

interface Conn { uid: string; up: boolean; closed: boolean; drops: Set<string>; online: Set<(on: boolean) => void> }

/** A value as the store keeps it: nothing empty, nothing null. */
function tidy(v: Any): Any {
  if (v === null || v === undefined) return undefined;
  if (Array.isArray(v)) { const o: Record<string, Any> = {}; v.forEach((x, i) => { const t = tidy(x); if (t !== undefined) o[i] = t; }); return Object.keys(o).length ? o : undefined; }
  if (typeof v === 'object') { const o: Record<string, Any> = {}; for (const [k, x] of Object.entries(v)) { const t = tidy(x); if (t !== undefined) o[k] = t; } return Object.keys(o).length ? o : undefined; }
  return v;
}

/** A value as the store hands it out: an object whose keys are 0..n-1 comes back as a list. */
function out(v: Any): Any {
  if (v === undefined) return null;
  if (!v || typeof v !== 'object') return v;
  const keys = Object.keys(v);
  const o: Record<string, Any> = {};
  for (const k of keys) o[k] = out(v[k]);
  if (keys.length && keys.every((k, i) => String(i) === k)) return keys.map((k) => o[k]);
  return o;
}

export class TreeHub {
  root: Record<string, Any> = {};
  latency = 5;
  writes = 0;
  /** Anything a page did that the real store's rules would have refused. */
  errors: string[] = [];
  /** Writes to paths matching this fail, as when the store cannot be reached. */
  fail: RegExp | null = null;
  private conns: Conn[] = [];
  private watchers: { path: string; fn: (v: unknown) => void; conn: Conn }[] = [];
  private n = 0;

  private later(fn: () => void): void { setTimeout(fn, this.latency); }

  read(path: string): Any {
    let node: Any = this.root;
    for (const seg of path.split('/').filter(Boolean)) { if (!node || typeof node !== 'object') return null; node = node[seg]; }
    return out(node === undefined ? undefined : structuredClone(node));
  }

  private put(path: string, value: Any): void {
    const segs = path.split('/').filter(Boolean);
    const v = tidy(structuredClone(value));
    const walk = (node: Record<string, Any>, i: number): boolean => {
      const seg = segs[i];
      if (i === segs.length - 1) { if (v === undefined) delete node[seg]; else node[seg] = v; }
      else {
        if (!node[seg] || typeof node[seg] !== 'object') { if (v === undefined) return Object.keys(node).length > 0; node[seg] = {}; }
        if (!walk(node[seg], i + 1)) delete node[seg];
      }
      return Object.keys(node).length > 0;
    };
    walk(this.root, 0);
    this.writes++;
    for (const w of this.watchers) {
      if (w.path === path || w.path.startsWith(`${path}/`) || path.startsWith(`${w.path}/`)) this.later(() => { if (this.watchers.includes(w) && w.conn.up) w.fn(this.read(w.path)); });
    }
  }

  /** What the store's rules would refuse, for the paths the game writes. */
  private check(conn: Conn, path: string, value: Any): void {
    // Who the rules take a browser for: the player its invite code stands for, where it has entered one.
    const code = this.read(`members/${conn.uid}/c`);
    const uid = (typeof code === 'string' && this.read(`codes/${code}/p`)) || conn.uid;
    conn = { ...conn, uid };
    const m = /^mw\/(room|slice)\/([^/]+)(\/|$)/.exec(path);
    if (m) {
      const was = this.read(`mw/${m[1]}/${m[2]}`);
      if (was && was.k !== conn.uid) this.errors.push(`${conn.uid} wrote ${path}, which is ${was.k}'s`);
      if (path === `mw/${m[1]}/${m[2]}` && value && value.k !== conn.uid) this.errors.push(`${conn.uid} wrote ${path} as ${value.k}`);
    }
    const g = /^mw\/games\/([^/]+)$/.exec(path);
    if (g) {
      const was = this.read(path);
      if (value === null && was && was.host !== conn.uid) this.errors.push(`${conn.uid} deleted ${was.host}'s game`);
      if (value && was && value.host !== was.host) this.errors.push(`${conn.uid} changed whose game ${g[1]} is`);
      if (value && !was && value.host !== conn.uid) this.errors.push(`${conn.uid} made a game as ${value.host}`);
    }
  }

  /** One page open in one browser tab, signed in as `uid`. */
  page(uid: string): { tree: Tree; close(): void; drop(): void; back(): void } {
    const conn: Conn = { uid, up: true, closed: false, drops: new Set(), online: new Set() };
    this.conns.push(conn);
    const gone = (): Promise<never> => Promise.reject(new Error('offline'));
    const write = (path: string, value: unknown): Promise<void> => {
      if (!conn.up) return gone();
      if (this.fail?.test(path)) return Promise.reject(new Error('unavailable'));
      return new Promise((done) => this.later(() => { this.check(conn, path, value); this.put(path, value); done(); }));
    };
    const leave = (): void => {
      conn.up = false;
      for (const p of conn.drops) this.put(p, null);
      conn.drops.clear();
      conn.online.forEach((fn) => fn(false));
    };
    const tree: Tree = {
      offset: () => 0,
      set: write,
      update: async (path, values) => {
        if (!conn.up) return gone();
        if (this.fail?.test(path)) throw new Error('unavailable');
        await new Promise<void>((done) => this.later(done));
        for (const [k, v] of Object.entries(values)) { const at = path ? `${path}/${k}` : k; this.check(conn, at, v); this.put(at, v); }
      },
      get: (path) => (conn.up ? new Promise((done) => this.later(() => done(this.read(path)))) : gone()),
      watch: (path, fn) => {
        const w = { path, fn, conn };
        this.watchers.push(w);
        this.later(() => { if (this.watchers.includes(w) && conn.up) fn(this.read(path)); });
        return () => { this.watchers = this.watchers.filter((x) => x !== w); };
      },
      transact: (path, fn) => {
        if (!conn.up) return gone();
        return new Promise((done) => this.later(() => {
          const next = fn(this.read(path));
          if (next === undefined) return done(false);
          this.put(path, next);
          done(true);
        }));
      },
      dropOnLeave: async (path) => { if (!conn.up) return gone(); conn.drops.add(path); },
      online: (fn) => { conn.online.add(fn); this.later(() => { if (conn.online.has(fn)) fn(conn.up); }); return () => { conn.online.delete(fn); }; },
      newKey: () => `p${++this.n}`,
    };
    return {
      tree,
      /** The tab is closed: it hears nothing more, and the store drops what it was to drop. */
      close: () => { conn.closed = true; leave(); this.watchers = this.watchers.filter((w) => w.conn !== conn); },
      /** The connection is lost; the page itself goes on. */
      drop: leave,
      /** The connection comes back: the page hears everything as it now stands. */
      back: () => {
        if (conn.closed) return;
        conn.up = true;
        conn.online.forEach((fn) => fn(true));
        for (const w of this.watchers) if (w.conn === conn) this.later(() => { if (this.watchers.includes(w) && conn.up) w.fn(this.read(w.path)); });
      },
    };
  }
}
