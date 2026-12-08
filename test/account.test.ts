import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Account, showCode, tidyCode } from '../src/net/account';
import { TreeHub } from './faketree';

// Invite codes on the hosted site: no accounts, a code per friend, the same code on two devices is one player.

const tickFor = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const got = async <T>(asked: Promise<T>): Promise<T> => { await tickFor(60); return asked; };

describe('invite codes', () => {
  let hub: TreeHub;
  beforeEach(() => { vi.useFakeTimers(); hub = new TreeHub(); });
  afterEach(() => { vi.useRealTimers(); });

  /** A browser that has never been here, with the nameless identity the store gives it. */
  async function browser(uid: string): Promise<Account> {
    const account = new Account(hub.page(uid).tree, Promise.resolve(uid));
    await tickFor(60);
    return account;
  }

  it('lets the first visitor set the site up, and nobody after them', async () => {
    const sam = await browser('uid-sam-laptop');
    expect(sam.state).toBe('setup');
    expect(await got(sam.claimOwner('Sam'))).toBe(true);
    await tickFor(60);
    expect(sam.state).toBe('in');
    expect(sam.me).toMatchObject({ name: 'Sam', admin: true });
    expect(sam.net?.key).toBe(sam.me!.id);
    expect(sam.players.map((p) => p.name)).toEqual(['Sam']);
    // Someone arriving later is asked for a code, not offered the site.
    const later = await browser('uid-stranger');
    expect(later.state).toBe('out');
    expect(await got(later.claimOwner('Mallory'))).toBe(false);
    expect(later.net).toBeNull();
  });

  it('makes a friend the same player on every device their code is entered on, until the owner takes it away', async () => {
    const sam = await browser('uid-sam-laptop');
    await got(sam.claimOwner('Sam'));
    await tickFor(60);
    const code = (await got(sam.addPlayer('Robin')))!;
    expect(code).toMatch(/^[A-Z0-9]{10}$/);
    await tickFor(60);
    expect(sam.players.map((p) => p.name)).toEqual(['Sam', 'Robin']);

    const phone = await browser('uid-robin-phone');
    expect(phone.state).toBe('out');
    // A code that is not known gets a plain answer.
    expect(await got(phone.enter('AAAAA-BBBBB'))).toBe(false);
    expect(phone.note).toContain('not known');
    expect(await got(phone.enter('nope'))).toBe(false);
    // Typed with a dash and in small letters, it is the same code.
    expect(await got(phone.enter(showCode(code).toLowerCase()))).toBe(true);
    await tickFor(60);
    expect(phone.state).toBe('in');
    expect(phone.me).toMatchObject({ name: 'Robin', admin: false });
    expect(phone.note).toBe('');
    expect(phone.players).toEqual([]);

    const desktop = await browser('uid-robin-desktop');
    await got(desktop.enter(code));
    await tickFor(60);
    expect(desktop.me!.id).toBe(phone.me!.id);
    expect(desktop.net!.key).toBe(phone.net!.key);
    expect(desktop.me!.id).not.toBe(sam.me!.id);

    // Signing out on one device leaves the other as it was, and the code still works.
    await got(desktop.forget());
    await tickFor(60);
    expect(desktop.state).toBe('out');
    expect(desktop.net).toBeNull();
    expect(phone.state).toBe('in');

    // The owner takes the code away: Robin is out at once, and the code is dead.
    await got(sam.removePlayer(code));
    await tickFor(100);
    expect(phone.state).toBe('out');
    expect(phone.net).toBeNull();
    expect(phone.note).toContain('no longer works');
    expect(await got(desktop.enter(code))).toBe(false);
    // The owner cannot lock themselves out, and a friend cannot hand out codes.
    await got(sam.removePlayer(sam.me!.code));
    await tickFor(60);
    expect(sam.state).toBe('in');
    expect(await got(phone.addPlayer('Eve'))).toBeNull();
  });

  it('comes back as the same player when the page is opened again', async () => {
    const sam = await browser('uid-sam-laptop');
    await got(sam.claimOwner('Sam'));
    await tickFor(60);
    const again = await browser('uid-sam-laptop');
    expect(again.state).toBe('in');
    expect(again.me!.id).toBe(sam.me!.id);
  });

  it('says so when the store cannot be reached', async () => {
    const lost = new Account(hub.page('uid-x').tree, new Promise<string>(() => {}));
    await tickFor(13_000);
    expect(lost.state).toBe('offline');
    const failed = new Account(hub.page('uid-y').tree, Promise.reject(new Error('no')));
    await tickFor(60);
    expect(failed.state).toBe('offline');
  });

  it('reads codes however they are typed', () => {
    expect(tidyCode(' abcde-fgh23 ')).toBe('ABCDEFGH23');
    expect(showCode('ABCDEFGH23')).toBe('ABCDE-FGH23');
  });
});
