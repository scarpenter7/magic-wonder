// Who a visitor to the hosted site is: someone holding an invite code, or nobody yet.
//
// There are no accounts to sign up for. The site's owner makes a code for each friend; a friend types theirs once on
// each device they play on, and from then on that browser is that player. The same code on a phone and a computer
// is the same player on both, so a seat follows them. A code the owner takes away stops working at once.
//
// Underneath, every browser has a nameless identity of its own from the store (`uid`), which is all the store's rules
// can see; the code a browser has entered is kept under it. In the store:
//   setup            true once the site has an owner
//   codes/<code>     { p, name, admin? }   the player a code stands for (`p` is who they are in games)
//   members/<uid>    { c }                 the code this browser entered
// The rules (`database.rules.json`) let anyone holding a code read that one code, the owner read and change them all,
// and only players read or write the games.

import type { Net } from './protocol';
import { connectTree, type Tree } from './tree';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export interface Player { code: string; id: string; name: string; admin: boolean }

/** `setup`: the site has no owner yet. `out`: no code entered here. `offline`: the store did not answer. */
export type AccountState = 'loading' | 'setup' | 'out' | 'in' | 'offline';

// Letters and digits that are not mistaken for one another when read out or typed.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE = /^[A-Z0-9]{10}$/;
const pick = (n: number, from: string): string => {
  const dice = new Uint32Array(n);
  crypto.getRandomValues(dice);
  return Array.from(dice, (d) => from[d % from.length]).join('');
};
export const newCode = (): string => pick(10, ALPHABET);
const newPlayerId = (): string => `p_${pick(14, 'abcdefghijklmnopqrstuvwxyz0123456789')}`;
/** A code as typed, with whatever spaces, dashes and small letters, as it is kept. */
export const tidyCode = (typed: string): string => typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
/** A code as shown: in two halves, easier to read out. */
export const showCode = (code: string): string => (code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : code);
const tidyName = (name: unknown): string => (typeof name === 'string' ? name.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 30) : '');

function readPlayer(code: string, v: Any): Player | null {
  if (!v || typeof v.p !== 'string' || !/^p_[a-z0-9]{8,24}$/.test(v.p)) return null;
  return { code, id: v.p, name: tidyName(v.name) || 'Player', admin: v.admin === true };
}

export class Account {
  state: AccountState = 'loading';
  /** The player this browser is, once it has entered a code that stands. */
  me: Player | null = null;
  /** The connection to the games, while there is a player. */
  net: Net | null = null;
  /** Something to tell the visitor: a code that was not known, one that was taken away. */
  note = '';
  /** Everyone with a code, for the owner. */
  players: Player[] = [];
  private uid: string | null = null;
  private fns = new Set<() => void>();
  private stopCode: (() => void) | null = null;
  private stopList: (() => void) | null = null;
  private stopSetup: (() => void) | null = null;
  private hasOwner: boolean | null = null;
  private code: string | null = null;
  private nets = new Map<string, Net>();

  constructor(private tree: Tree, uid: Promise<string>, private make: (tree: Tree, id: string) => Net = connectTree) {
    const slow = setTimeout(() => { if (this.state === 'loading') this.set('offline'); }, 12_000);
    uid.then((id) => {
      this.uid = id;
      this.stopSetup = tree.watch('setup', (v) => { this.hasOwner = v === true; this.settle(); }, () => {});
      tree.watch(`members/${id}`, (v) => {
        clearTimeout(slow);
        const c = (v as { c?: unknown } | null)?.c;
        this.follow(typeof c === 'string' && CODE.test(c) ? c : null);
      }, () => { clearTimeout(slow); this.set('offline'); });
    }).catch(() => { clearTimeout(slow); this.set('offline'); });
  }

  onChange(fn: () => void): () => void { this.fns.add(fn); return () => { this.fns.delete(fn); }; }

  private set(state: AccountState): void {
    this.state = state;
    this.fns.forEach((fn) => fn());
  }

  /** Where things stand, once the store has said which code (if any) this browser holds and whether it stands. */
  private settle(): void {
    if (this.me) return this.set('in');
    if (this.code) return; // waiting to hear whether the code stands
    if (this.hasOwner === null) return;
    this.set(this.hasOwner ? 'out' : 'setup');
  }

  /** Follow the code this browser holds: the player it stands for, for as long as it does. */
  private follow(code: string | null): void {
    if (code === this.code && (code !== null || this.state !== 'loading')) return;
    this.stopCode?.();
    this.stopCode = null;
    this.code = code;
    if (!code) { this.become(null); return this.settle(); }
    this.stopCode = this.tree.watch(`codes/${code}`, (v) => {
      if (this.code !== code) return;
      const player = readPlayer(code, v);
      if (!player) {
        // The code no longer stands: the owner took it away.
        const was = this.me;
        this.code = null;
        this.stopCode?.();
        this.stopCode = null;
        this.become(null);
        if (was) this.note = 'Your invite code no longer works. Ask whoever runs this site for a new one.';
        if (this.uid) void this.tree.set(`members/${this.uid}`, null).catch(() => {});
        return this.settle();
      }
      this.become(player);
      this.settle();
    }, () => { if (this.code === code) { this.code = null; this.become(null); this.settle(); } });
  }

  private become(player: Player | null): void {
    const was = this.me;
    this.me = player;
    this.net = player ? this.nets.get(player.id) ?? this.make(this.tree, player.id) : null;
    if (player && this.net) this.nets.set(player.id, this.net);
    if (player) this.note = '';
    if (player?.admin && !this.stopList) {
      this.stopList = this.tree.watch('codes', (v) => {
        this.players = Object.entries(v && typeof v === 'object' ? v as Record<string, Any> : {})
          .map(([code, x]) => readPlayer(code, x)).filter((p): p is Player => !!p)
          .sort((a, b) => Number(b.admin) - Number(a.admin) || a.name.localeCompare(b.name));
        this.fns.forEach((fn) => fn());
      }, () => {});
    } else if (!player?.admin && this.stopList) {
      this.stopList();
      this.stopList = null;
      this.players = [];
    }
    if (was?.id !== player?.id && was && !player) this.players = [];
  }

  /** Enter an invite code on this device. False (with a note) if the code is not known. */
  async enter(typed: string): Promise<boolean> {
    const code = tidyCode(typed);
    if (!this.uid) return false;
    if (!CODE.test(code)) { this.note = 'An invite code is ten letters and digits, like ABCDE-FGH23.'; this.set(this.state); return false; }
    try {
      const player = readPlayer(code, await this.tree.get(`codes/${code}`));
      if (!player) { this.note = 'That code is not known here. Check it with whoever invited you.'; this.set(this.state); return false; }
      this.note = '';
      await this.tree.set(`members/${this.uid}`, { c: code });
      return true;
    } catch {
      this.note = 'The site could not be reached just now. Try again in a moment.';
      this.set(this.state);
      return false;
    }
  }

  /** On a site nobody owns yet: become its owner, with a first code of one's own. */
  async claimOwner(name: string): Promise<boolean> {
    if (!this.uid || this.state !== 'setup') return false;
    const code = newCode();
    try {
      await this.tree.update('', { [`codes/${code}`]: { p: newPlayerId(), name: tidyName(name) || 'Owner', admin: true }, setup: true, [`members/${this.uid}`]: { c: code } });
      return true;
    } catch {
      this.note = 'That did not work: someone may have set this site up already. Reload the page to see.';
      this.set(this.state);
      return false;
    }
  }

  /** Stop being this player on this device. The code still works, here and elsewhere. */
  async forget(): Promise<void> {
    if (!this.uid) return;
    this.note = '';
    await this.tree.set(`members/${this.uid}`, null).catch(() => {});
  }

  /** The owner makes a code for someone. Resolves the code, or null if it could not be made. */
  async addPlayer(name: string): Promise<string | null> {
    if (!this.me?.admin) return null;
    const code = newCode();
    try { await this.tree.set(`codes/${code}`, { p: newPlayerId(), name: tidyName(name) || 'Player' }); return code; } catch { return null; }
  }

  /** The owner takes a code away: whoever holds it is out at once. The owner's own stays. */
  async removePlayer(code: string): Promise<void> {
    if (!this.me?.admin || code === this.me.code) return;
    await this.tree.set(`codes/${code}`, null).catch(() => {});
  }
}
