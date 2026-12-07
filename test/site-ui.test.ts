// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Account } from '../src/net/account';
import { TreeHub } from './faketree';

// The first screen on the game's own site: no invite code, no online play; with one, the same Play online as on the
// artifact, plus (for the owner) the list of players and their codes.

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const type = (id: string, value: string) => { (document.getElementById(id) as HTMLInputElement).value = value; };
const choose = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; el!.dispatchEvent(new Event('change', { bubbles: true })); };
const text = () => document.getElementById('app')!.textContent!;
const tickFor = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('the game on its own site', () => {
  let hub: TreeHub;
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    delete (globalThis as { claude?: unknown }).claude;
    hub = new TreeHub();
  });

  /** Open the game in a browser the store knows as `uid`. */
  async function visit(uid: string): Promise<Account> {
    const account = new Account(hub.page(uid).tree, Promise.resolve(uid));
    (globalThis as { mwOnline?: Account }).mwOnline = account;
    await import('../src/ui/main');
    await tickFor(100);
    return account;
  }
  /** Someone elsewhere, without a screen, who already holds a code. */
  async function elsewhere(uid: string, code: string): Promise<Account> {
    const account = new Account(hub.page(uid).tree, Promise.resolve(uid));
    await tickFor(60);
    void account.enter(code);
    await tickFor(120);
    return account;
  }

  it('lets the first visitor set the site up, make a code for a friend, and start an online game', async () => {
    const sam = await visit('uid-sam');
    expect(text()).toContain('Nobody has set this site up for online play yet');
    expect(document.querySelector('[data-row="1"] .ctl option[value="remote"]')).toBeNull();
    type('ownername', 'Sam');
    click(document.getElementById('claimsite'));
    await tickFor(200);
    expect(sam.state).toBe('in');
    expect(text()).toContain('You are here as Sam');
    expect(text()).toContain('To start an online game');
    expect(text()).toContain('Anyone else with an invite code can then take those seats');
    // One's own code is not spelled out beside one's name until asked for (the owner's list of players stays folded).
    const line = () => document.querySelector('#account > p')!.textContent!;
    expect(line()).not.toContain(sam.me!.code.slice(0, 5));
    expect(document.querySelector('details.players')!.hasAttribute('open')).toBe(false);
    click(document.getElementById('showcode'));
    expect(line()).toContain(`${sam.me!.code.slice(0, 5)}-${sam.me!.code.slice(5)}`);

    // A code for Robin, shown to hand over.
    type('newplayer', 'Robin <i>');
    click(document.getElementById('addplayer'));
    await tickFor(200);
    expect(sam.players.map((p) => p.name)).toEqual(['Sam', 'Robin i']);
    const robinCode = sam.players[1].code;
    expect(text()).toContain(`The code for Robin <i> is ${robinCode.slice(0, 5)}-${robinCode.slice(5)}`);
    expect(document.querySelector('#account i')).toBeNull();
    expect(text()).toContain('Players and invite codes (2)');

    // Robin, elsewhere, enters it and is a player; Sam hosts a game with a seat for them.
    const robin = await elsewhere('uid-robin', robinCode);
    expect(robin.state).toBe('in');
    choose(document.querySelector('[data-row="1"] .ctl'), 'remote');
    click(document.getElementById('start'));
    await tickFor(200);
    expect(text()).toContain('Online game');
    expect(text()).toContain('Anyone else with an invite code will find this game');
    let games: { id: string; host: string }[] = [];
    robin.net!.watchGames((g) => { games = g; });
    await tickFor(100);
    expect(games).toHaveLength(1);
    expect(games[0].host).toBe(sam.me!.id);
    expect(hub.errors).toEqual([]);
  });

  it('asks a visitor for their invite code, says so when it is wrong, and lets them in when it is right', async () => {
    // The site has an owner and a code for Robin already.
    const owner = new Account(hub.page('uid-sam').tree, Promise.resolve('uid-sam'));
    await tickFor(60);
    void owner.claimOwner('Sam');
    await tickFor(120);
    let code = '';
    void owner.addPlayer('Robin').then((c) => { code = c!; });
    await tickFor(120);

    const robin = await visit('uid-robin-laptop');
    expect(text()).toContain('Online play here is by invitation');
    expect(text()).not.toContain('Set up online play');
    type('invitecode', 'WRONG-CODE1');
    click(document.getElementById('entercode'));
    await tickFor(200);
    expect(text()).toContain('That code is not known here');
    type('invitecode', code.toLowerCase());
    click(document.getElementById('entercode'));
    await tickFor(300);
    expect(robin.state).toBe('in');
    expect(text()).toContain('You are here as Robin');
    expect(text()).not.toContain(code.slice(0, 5));
    expect(text()).toContain('No online games at the moment');
    // A friend sees no list of players.
    expect(text()).not.toContain('Players and invite codes');

    // The owner takes the code away: Robin is back at the door, told why.
    void owner.removePlayer(code);
    await tickFor(300);
    expect(robin.state).toBe('out');
    expect(text()).toContain('Your invite code no longer works');
    expect(document.getElementById('invitecode')).not.toBeNull();

    // Signing out on a device needs no owner.
    void owner.addPlayer('Robin').then((c) => { code = c!; });
    await tickFor(120);
    type('invitecode', code);
    click(document.getElementById('entercode'));
    await tickFor(300);
    expect(text()).toContain('You are here as Robin');
    click(document.getElementById('forgetcode'));
    await tickFor(300);
    expect(text()).toContain('Online play here is by invitation');
    expect(text()).not.toContain('no longer works');
  });
});
