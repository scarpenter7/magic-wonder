// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentPlayerId } from '../src/engine';
import { connect } from '../src/net/platform';
import type { Entry } from '../src/net/protocol';
import { Session } from '../src/net/session';
import { Hub } from './fakeclaude';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const choose = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; el!.dispatchEvent(new Event('change', { bubbles: true })); };
const text = () => document.getElementById('app')!.textContent!;

describe('online play on screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    localStorage.removeItem('mw-lockwarn');
  });

  /** A guest somewhere else, without a screen. */
  async function elsewhere(hub: Hub, id: string) {
    const net = (await connect(hub.viewer({ id, guest: true })))!;
    const page = { net, session: null as Session | null, games: [] as import('../src/net/protocol').GameInfo[] };
    net.watchGames((g) => { page.games = g; });
    const hooks = { load() {}, changed() {}, apply(e: Entry) { const g = page.session!.game!; if (e.type === 'undo') g.undo(e); else if (e.type === 'rewind') g.rewind(e.to); else g.act(e); return 0; } };
    return { page, hooks };
  }

  // Sam, 2026-12-30: "remove the online panel on the side, I don't see a reason for it".
  // (First of all here: on Game Juggler the pages of tests before it would hear the clicks on Delete too.)
  it('has no online panel beside the map: the top bar holds Leave, and for the creator who plays each hero and Delete', async () => {
    const hub = new Hub();
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_owner', level: 'admin' });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(50);
    choose(document.querySelector('[data-row="1"] .ctl'), 'remote');
    click(document.getElementById('start'));
    await vi.advanceTimersByTimeAsync(100);
    const { page, hooks } = await elsewhere(hub, 'u_friend');
    await vi.advanceTimersByTimeAsync(100);
    page.session = Session.join(page.net, hooks, page.games[0], 'Robin');
    page.session.take(1);
    await vi.advanceTimersByTimeAsync(300);
    click(document.getElementById('go'));
    await vi.advanceTimersByTimeAsync(300);

    const seat = () => document.querySelector<HTMLSelectElement>('.gamepop [data-seat="1"], .gamepop [data-olseat="1"]');
    const pop = () => document.querySelector('.topbar .gamepop');
    const side = document.querySelector('.side')!;
    expect(side.textContent).not.toContain('Online game');
    expect(side.querySelector('#quit, #endgame, select')).toBeNull();
    expect(document.getElementById('menu')).toBeNull();
    // All is well: nothing is said of the connection.
    expect(document.querySelector('.onlinenote')).toBeNull();
    // Closed until it is asked for; a click elsewhere, Esc and its own button close it.
    expect(pop()).toBeNull();
    click(document.getElementById('gamemenu'));
    expect(seat()!.selectedOptions[0].textContent).toBe('Robin');
    click(document.querySelector('.round'));
    expect(pop()).toBeNull();
    click(document.getElementById('gamemenu'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(pop()).toBeNull();
    click(document.getElementById('gamemenu'));
    click(document.getElementById('gamemenu'));
    expect(pop()).toBeNull();
    // It stays open while the game goes on around it, and shows a seat given up.
    click(document.getElementById('gamemenu'));
    page.session.take(-1);
    await vi.advanceTimersByTimeAsync(400);
    expect(seat()!.selectedOptions[0].textContent).toBe('Open seat');
    // A seat goes to the AI from here.
    choose(seat(), 'ai');
    await vi.advanceTimersByTimeAsync(400);
    expect(page.session.info.seats[1].kind).toBe('ai');
    // Deleting asks once more.
    if (!pop()) click(document.getElementById('gamemenu'));
    click(document.getElementById('endgame'));
    expect(document.getElementById('endgame')!.textContent).toBe('Click again to confirm');
    expect([...hub.docs.keys()].some((k) => k.startsWith('mwgames/'))).toBe(true);
    click(document.getElementById('endgame'));
    await vi.advanceTimersByTimeAsync(500);
    expect([...hub.docs.keys()].some((k) => k.startsWith('mwgames/'))).toBe(false);
    expect(document.querySelector('.topbar')).toBeNull();
    expect(hub.errors).toEqual([]);
  }, 60000);

  it('hosts a game from the setup screen, seats a guest, and plays their moves as they arrive', async () => {
    const hub = new Hub();
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_owner', level: 'admin' });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(50);
    expect(text()).toContain('To start an online game');
    // Two heroes: this screen's, and one for someone elsewhere.
    choose(document.querySelector('[data-row="1"] .ctl'), 'remote');
    choose(document.getElementById('rounds'), '2');
    click(document.getElementById('start'));
    await vi.advanceTimersByTimeAsync(100);
    expect(text()).toContain('Online game');
    // The online seat says plainly that nobody has taken it yet.
    expect(text()).toContain('Open — waiting for a player');
    expect(text()).toContain('0 of 1 online seat taken. The open seat goes to the AI if you start now.');

    const { page, hooks } = await elsewhere(hub, 'u_friend');
    await vi.advanceTimersByTimeAsync(100);
    expect(page.games).toHaveLength(1);
    page.session = Session.join(page.net, hooks, page.games[0], 'Robin');
    page.session.take(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(text()).toContain('Robin');
    expect(text()).toContain('2 here');
    // Taken, and by someone who is here: on the seat itself, in the seat's menu, and in the count above the Start button.
    expect(text()).toContain('✓ Taken · here');
    expect(text()).not.toContain('Open — waiting for a player');
    expect(document.querySelector('select[data-seat="1"] option[value="remote"]')!.textContent).toBe('Online: Robin');
    expect(text()).toContain('✓ The online seat is taken.');

    click(document.getElementById('go'));
    await vi.advanceTimersByTimeAsync(300);
    expect(document.querySelector('.topbar #quit')).not.toBeNull();
    const guest = page.session;
    expect(guest.game).not.toBeNull();

    // Both sides play: the host by clicking, the guest by sending actions. Each page must follow the other.
    let seed = 3;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let mine = 0;
    let theirs = 0;
    for (let step = 0; step < 4000 && !document.querySelector('#again'); step++) {
      const g = guest.game!;
      const pid = currentPlayerId(g.state);
      if (pid !== null && guest.control(pid) === 'local' && guest.mayAct()) {
        const legal = g.legal();
        const rest = legal.filter((a) => a.type !== 'endTurn');
        const a = (rest.length && rand(5) ? rest : legal)[rand((rest.length && rand(5) ? rest : legal).length)] ?? legal[0];
        g.act(a);
        guest.local(a);
        theirs++;
      } else {
        // A fight of this screen's hero ends in its summary, which is confirmed first.
        const over = document.querySelector('[data-fightok]');
        if (over) { click(over); await vi.advanceTimersByTimeAsync(120); continue; }
        // Points left over as the turn ends are asked about, and so is what cannot be undone: now one answer, now the other. (Left to chance among all
        // there is to click, the question would be passed by, and the turns would hardly end.)
        const asked = document.querySelectorAll('[data-keepplaying], [data-leaveanyway], [data-lockback], [data-lockgo]');
        if (asked.length) { click(asked[rand(asked.length)]); await vi.advanceTimersByTimeAsync(120); continue; }
        // (A new level's Skill, and a Unit won, are picked before the button that takes them is there.)
        const buttons = [...document.querySelectorAll<HTMLElement>('[data-act], [data-move], [data-explore], [data-explore-go]:not([disabled]), [data-defend], [data-accept], [data-levelskill], [data-rewardunit]')];
        const cards = [...document.querySelectorAll<HTMLElement>('.hand .zone:not(.none), .hand [data-side], button.branch[data-pick]')];
        const targets = [...buttons, ...(buttons.length < 3 ? cards : [])];
        if (targets.length) { click(targets[rand(targets.length)]); mine++; }
      }
      await vi.advanceTimersByTimeAsync(120);
    }
    await vi.advanceTimersByTimeAsync(3000);
    expect(mine).toBeGreaterThan(20);
    expect(theirs).toBeGreaterThan(20);
    expect(document.querySelector('#again')).not.toBeNull();
    expect(guest.game!.state.phase).toBe('gameOver');
    expect(hub.errors).toEqual([]);
    // Finishing as its creator removes the game for everyone.
    click(document.getElementById('again'));
    await vi.advanceTimersByTimeAsync(500);
    expect([...hub.docs.keys()]).toEqual([]);
    expect(text()).toContain('No online games');
  }, 120000);

  it('shows a guest the games on offer, seats them, and lets them play their own hero only', async () => {
    const hub = new Hub();
    // The host is elsewhere this time, played without a screen.
    const hostPage = hub.viewer({ id: 'u_owner', level: 'admin' });
    const hostNet = (await connect(hostPage))!;
    let host!: Session;
    const hostHooks = { load() {}, changed() {}, apply(e: Entry) { if (e.type === 'undo') host.game!.undo(e); else if (e.type === 'rewind') host.game!.rewind(e.to); else host.game!.act(e); return 0; } };
    host = Session.host(hostNet, hostHooks, { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Wolfhawk', kind: 'remote', who: null, name: '' }], seed: 4, rounds: 2 }, 'Sam');

    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_friend', guest: true });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(200);
    expect(text()).toContain("Sam's game");
    expect(text()).toContain('When someone starts an online game on this page');
    expect(document.querySelector('option[value="remote"]')).toBeNull();
    click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Join as Wolfhawk'));
    await vi.advanceTimersByTimeAsync(200);
    expect(text()).toContain('You have a seat');
    expect(host.info.seats[1].who).toBe('u_friend');
    host.start();
    await vi.advanceTimersByTimeAsync(300);
    expect(document.querySelector('.topbar #quit')).not.toBeNull();

    const hostStep = () => {
      const g = host.game!;
      const pid = currentPlayerId(g.state);
      if (pid === null || host.control(pid) !== 'local') return false;
      const legal = g.legal();
      const a = legal.find((x) => x.type !== 'endTurn') ?? legal[0];
      g.act(a);
      host.local(a);
      return true;
    };
    // Until it is the guest's turn nothing on screen can be clicked; then their own hero's choices appear.
    let waited = 0;
    for (let i = 0; i < 300 && !document.querySelector('[data-act]'); i++) {
      expect(document.querySelectorAll('[data-act], [data-move], [data-explore], [data-explore-go]').length).toBe(0);
      if (hostStep()) waited++;
      await vi.advanceTimersByTimeAsync(700);
    }
    expect(document.querySelectorAll('[data-act]').length).toBeGreaterThan(0);
    expect(document.querySelector('.turn')!.textContent).toMatch(/Wolfhawk|Choose a tactic/);
    const before = host.log.length;
    click(document.querySelector('[data-act]'));
    // (Nothing goes to the others while the question is up.)
    const asks = document.querySelector('[data-lockgo]');
    if (asks) { await vi.advanceTimersByTimeAsync(600); expect(host.log.length).toBe(before); click(document.querySelector('[data-lockgo]')); }
    await vi.advanceTimersByTimeAsync(600);
    expect(host.log.length).toBe(before + 1);
    // What the host takes back leaves this page's log as well, and played again it stands there once.
    const log = () => document.querySelector('.log')!.innerHTML.split('<br>');
    const send = async (e: Entry) => { if (e.type === 'undo') host.game!.undo(e); else if (e.type === 'rewind') host.game!.rewind(e.to); else host.game!.act(e); host.local(e); await vi.advanceTimersByTimeAsync(700); };
    // (The guest's own turn first, where theirs is the first: a card played sideways, and the end of it.)
    for (let i = 0; i < 20 && host.control(currentPlayerId(host.game!.state)!) !== 'local'; i++) {
      const tab = document.querySelector('.hand .card .sidetab');
      const acts = [...document.querySelectorAll('[data-act]')];
      const end = acts.find((x) => /End turn|Finish actions/.test(x.textContent!));
      if (end || !tab) click(end ?? acts[0]);
      else { click(tab); click(document.querySelector('.sidemenu button')); }
      document.querySelector<HTMLElement>('[data-lockgo]')?.click();
      await vi.advanceTimersByTimeAsync(2000);
    }
    expect(host.control(currentPlayerId(host.game!.state)!)).toBe('local');
    const unplayed = log();
    const card = host.game!.legal().find((a) => a.type === 'playCard' && a.mode.startsWith('sideways'))!;
    await send(card);
    const played = log();
    expect(played).toHaveLength(unplayed.length + 1);
    await send({ type: 'undo' });
    expect(log()).toEqual(unplayed);
    await send(card);
    expect(log()).toEqual(played);
    // The only page that can save the game leaves: this guest, who cannot, is told, and waits until someone who can is back.
    host.leave();
    hub.close(hostPage);
    await vi.advanceTimersByTimeAsync(6000);
    expect(document.querySelector('.topbar .onlinenote, .turnbox h2')).not.toBeNull();
    expect(document.querySelector('.topbar')!.textContent).toContain('Waiting for a player who can save the game');
    expect(document.querySelectorAll('[data-act], [data-move], [data-explore], [data-explore-go]').length).toBe(0);
    click(document.getElementById('quit'));
    expect(text()).toContain('Continue as Wolfhawk');
    expect(text()).toContain('nobody there right now');
    expect(waited).toBeGreaterThan(0);
    expect(hub.errors).toEqual([]);
  }, 60000);

  // Sam, 2026-12-29: "It should also say the player name in parentheses (Hedi)".
  it.each([
    ['Hedi', 'Krang (Hedi)'],
    ['Maximiliana-Josephine the Third', 'Krang (Maximiliana-Josephin)'],
    ['', 'Krang (Host)'],
    ['krang', 'Krang'],
    ['Tom & "Jo"', 'Krang (Tom & "Jo")'],
  ])('says who plays the hero it waits for (%s)', async (nick, called) => {
    const hub = new Hub();
    const hostNet = (await connect(hub.viewer({ id: 'u_owner', level: 'admin' })))!;
    let host!: Session;
    const hostHooks = { load() {}, changed() {}, apply(e: Entry) { if (e.type === 'undo') host.game!.undo(e); else if (e.type === 'rewind') host.game!.rewind(e.to); else host.game!.act(e); return 0; } };
    host = Session.host(hostNet, hostHooks, { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Tovak', kind: 'ai', who: null, name: '' }, { hero: 'Wolfhawk', kind: 'remote', who: null, name: '' }], seed: 4, rounds: 2 }, nick);
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_friend', guest: true });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(200);
    click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Join as Wolfhawk'));
    await vi.advanceTimersByTimeAsync(200);
    host.start();
    await vi.advanceTimersByTimeAsync(300);
    // What the turn panel's heading and the top bar say while each of the others is to move.
    const said: Record<string, Set<string>> = { Krang: new Set(), Tovak: new Set() };
    for (let i = 0; i < 80 && !(said.Krang.size && said.Tovak.size); i++) {
      const g = host.game!;
      const p = g.state.players[currentPlayerId(g.state)!];
      if (p.hero === 'Wolfhawk') { click(document.querySelector('[data-act]')); await vi.advanceTimersByTimeAsync(700); continue; }
      said[p.hero].add(document.querySelector('.turnbox h2')!.textContent!);
      said[p.hero].add(document.querySelector('.topbar .turn')!.textContent!.trim());
      const legal = g.legal();
      const a = legal.find((x) => x.type === 'endTurn') ?? legal[0];
      g.act(a);
      host.local(a);
      await vi.advanceTimersByTimeAsync(700);
    }
    expect([...said.Krang]).toEqual([`Waiting for ${called}`]);
    // Nobody plays an AI hero, so there is no name to add.
    expect([...said.Tovak]).toEqual(['Waiting for Tovak']);
    expect(hub.errors).toEqual([]);
  }, 60000);

  it('says in the top bar that the connection is in trouble, once and only while it is', async () => {
    const hub = new Hub();
    const hostPage = hub.viewer({ id: 'u_owner', level: 'admin' });
    const hostNet = (await connect(hostPage))!;
    let host!: Session;
    const hostHooks = { load() {}, changed() {}, apply(e: Entry) { if (e.type === 'undo') host.game!.undo(e); else if (e.type === 'rewind') host.game!.rewind(e.to); else host.game!.act(e); return 0; } };
    host = Session.host(hostNet, hostHooks, { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Wolfhawk', kind: 'remote', who: null, name: '' }], seed: 4, rounds: 2 }, 'Sam');
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_friend', guest: true });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(200);
    click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Join as Wolfhawk'));
    await vi.advanceTimersByTimeAsync(200);
    host.start();
    await vi.advanceTimersByTimeAsync(300);
    expect(document.querySelector('.onlinenote')).toBeNull();
    // Someone else's game: nothing here to delete it or to change its seats.
    expect(document.querySelector('#endgame, .topbar select[data-seat], .topbar select[data-olseat]')).toBeNull();
    // Both of these may hold when the only page that can save the game goes: it is this player's turn, or it is not.
    const mine = currentPlayerId(host.game!.state) === 1;
    host.leave();
    hub.close(hostPage);
    await vi.advanceTimersByTimeAsync(6000);
    const why = 'Waiting for a player who can save the game';
    expect(document.querySelector('.topbar')!.textContent!.split(why)).toHaveLength(2);
    expect(document.querySelector('.onlinenote')?.textContent ?? null).toBe(mine ? null : why);
    // They are back: nothing more is said.
    host = Session.join((await connect(hub.viewer({ id: 'u_owner', level: 'admin' })))!, hostHooks, host.info, 'Sam');
    await vi.advanceTimersByTimeAsync(8000);
    expect(document.querySelector('.onlinenote')).toBeNull();
    expect(document.querySelector('.topbar')!.textContent).not.toContain(why);
    expect(hub.errors).toEqual([]);
  }, 60000);

  it('has room for only so many unfinished online games, and says so', async () => {
    const hub = new Hub();
    const other = hub.viewer({ id: 'u_other', level: 'admin' });
    const otherNet = (await connect(other))!;
    const quiet = { load() {}, changed() {}, apply() { return 0; } };
    for (let i = 0; i < 6; i++) Session.host(otherNet, quiet, { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Tovak', kind: 'remote', who: null, name: '' }], seed: i, rounds: 2 }, 'Kim');
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_owner', level: 'admin' });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(300);
    expect(text()).toContain('There is room for 6 unfinished online games');
    choose(document.querySelector('[data-row="1"] .ctl'), 'remote');
    click(document.getElementById('start'));
    await vi.advanceTimersByTimeAsync(100);
    expect(document.getElementById('start')).not.toBeNull();
    expect(document.getElementById('onlinefull')!.textContent).toContain('already 6 online games');
    expect([...hub.docs.keys()].filter((k) => k.startsWith('mwgames/'))).toHaveLength(6);
    // A game for this screen alone can still be started.
    choose(document.querySelector('[data-row="1"] .ctl'), 'ai');
    click(document.getElementById('start'));
    await vi.advanceTimersByTimeAsync(100);
    expect(document.getElementById('start')).toBeNull();
  });
});
