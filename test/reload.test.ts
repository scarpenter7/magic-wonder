// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, type GameState } from '../src/engine';
import { canon } from '../src/net/protocol';
import { connect } from '../src/net/platform';
import type { Entry } from '../src/net/protocol';
import { Session } from '../src/net/session';
import { Hub } from './fakeclaude';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const text = () => document.getElementById('app')!.textContent!;
const rnd = (seed: number) => (n: number) => (seed = (seed * 48271) % 2147483647) % n;

function played(steps: number, seed = 3): Game {
  const g = new Game(createGame({ seed, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  const r = rnd(seed + 10);
  for (let i = 0; i < steps && g.state.phase !== 'gameOver'; i++) {
    const all = g.legal();
    const rest = all.filter((a) => a.type !== 'endTurn');
    const pool = rest.length && r(6) ? rest : all;
    g.act(pool[r(pool.length)]);
  }
  return g;
}

describe('carrying a game across a reload', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
    delete (globalThis as { claude?: unknown }).claude;
  });

  it('keeps nothing of a game out of its saved form: played on from there, it goes exactly as it would have', () => {
    for (const at of [0, 7, 60, 200]) {
      const a = played(at);
      const b = new Game(JSON.parse(JSON.stringify(a.state)) as GameState);
      expect(canon(b.state)).toBe(canon(a.state));
      const r1 = rnd(77);
      for (let i = 0; i < 150 && a.state.phase !== 'gameOver'; i++) {
        const legal = a.legal();
        expect(b.legal().map(canon)).toEqual(legal.map(canon));
        const k = r1(legal.length);
        a.act(legal[k]);
        b.act(b.legal()[k]);
      }
      expect(canon(b.state)).toBe(canon(a.state));
    }
  });

  it('saves the game as it goes, offers it again from the first screen, and has a button to reload', async () => {
    const ui = await import('../src/ui/main');
    expect(text()).not.toContain('Your saved games');
    ui.startGame([{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], 9, 4);
    for (let i = 0; i < 12; i++) {
      const next = document.getElementById('ready') ?? (/tactic/i.test(document.querySelector('.turn')?.textContent ?? '') ? document.querySelector('[data-act]') : null);
      if (!next) break;
      click(next);
    }
    click(document.querySelector('.hand .card:not(.dead) .sidetab'));
    click([...document.querySelectorAll('.sidemenu button')].find((b) => b.textContent!.startsWith('Move')));
    const kept = JSON.parse(localStorage.getItem('mw-save')!);
    expect(kept.v).toBe(1);
    expect(kept.state.phase).toBe('turns');
    const mover = kept.state.players.find((p: { movePoints: number }) => p.movePoints === 1);
    expect(mover).toBeDefined();
    const hand = document.querySelectorAll('.hand .card').length;
    const turn = document.querySelector('.turn')!.textContent;
    // The reload button is there; pressing it is safe whatever the page is allowed to do.
    expect(document.getElementById('reload')).not.toBeNull();
    click(document.getElementById('reload'));
    await vi.advanceTimersByTimeAsync(50);
    // Menu leaves for the first screen without losing the game.
    click(document.getElementById('menu'));
    expect(document.getElementById('start')).not.toBeNull();
    expect(text()).toContain('Your saved games');
    expect(text()).toContain('Sam (Goldyx), Ann (Tovak)');
    click(document.querySelector('[data-do="continue"]'));
    await vi.advanceTimersByTimeAsync(0);
    click(document.getElementById('ready'));
    expect(document.querySelector('.turn')!.textContent).toBe(turn);
    expect(document.querySelectorAll('.hand .card').length).toBe(hand);
    expect(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v).toBe('1');
    // The tutorial does not take its place.
    click(document.getElementById('menu'));
    click(document.getElementById('tutorial'));
    expect(document.querySelector('.coach')).not.toBeNull();
    click(document.getElementById('menu'));
    expect(text()).toContain('Your saved games');
    // Deleting takes two clicks.
    click(document.querySelector('[data-do="delete"]'));
    expect(localStorage.getItem('mw-save')).not.toBeNull();
    click(document.querySelector('[data-do="delete"]'));
    await vi.advanceTimersByTimeAsync(0);
    expect(localStorage.getItem('mw-save')).toBeNull();
    expect(Object.keys(localStorage).filter((k) => k.startsWith('mw-slot-'))).toEqual([]);
    expect(text()).not.toContain('Your saved games');
  });

  it('opens straight into the game that was on screen when the page was last loaded', async () => {
    const g = played(40);
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: ['Sam: something'], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    expect(document.getElementById('start')).toBeNull();
    expect(document.querySelector('.layout, .cover')).not.toBeNull();
    click(document.getElementById('ready'));
    expect(document.querySelector('.round')!.textContent).toBe(`Round ${g.state.round} of 4`);
    expect(document.querySelector('.log')!.textContent).toContain('Sam: something');
    expect(localStorage.getItem('mw-restoring')).toBeNull();
  });

  it('goes on with the tutorial where a reload left it, in the middle of a fight, and forgets it once it is left (Sam, 2026-12-28)', async () => {
    await import('../src/ui/main');
    click(document.getElementById('tutorial'));
    const title = () => document.querySelector('.coach h3')?.textContent;
    for (let i = 0; i < 60 && title() !== 'Defend'; i++) {
      const lit = document.querySelector('.spot:not(.look)');
      // (A space of the map and a half of a card take the same click as a button.)
      click(lit);
    }
    expect(title()).toBe('Defend');
    expect(localStorage.getItem('mw-save')).toBeNull();
    // The page is loaded anew: the same step of the same fight, with its button lit.
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await import('../src/ui/main');
    expect(title()).toBe('Defend');
    expect(document.querySelector('.combatscreen .coach .todo')!.textContent).toContain('Click Defend');
    const lit = document.querySelector('.spot:not(.look)');
    expect(lit!.textContent).toContain('Defend');
    click(lit);
    expect(title()).toBe('Strike back');
    // Left, it does not come back.
    click(document.querySelector('[data-tut="exit"]'));
    expect(document.getElementById('start')).not.toBeNull();
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await import('../src/ui/main');
    expect(document.querySelector('.coach')).toBeNull();
    expect(document.getElementById('start')).not.toBeNull();
  });

  it('does not try twice to open a kept game that broke the page, nor one that is not a game', async () => {
    const g = played(10);
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: [], ai: { playouts: 120, maxMs: 800 } }));
    localStorage.setItem('mw-restoring', '1');
    await import('../src/ui/main');
    expect(document.getElementById('start')).not.toBeNull();
    expect(localStorage.getItem('mw-save')).toBeNull();
    vi.resetModules();
    localStorage.setItem('mw-save', '{"v":1,"state":{"players":"<img src=x onerror=alert(1)>"}}');
    await import('../src/ui/main');
    expect(document.getElementById('start')).not.toBeNull();
    expect(text()).not.toContain('Your saved games');
  });

  it('goes back into an online game after a reload, as its host or as a guest', async () => {
    const hub = new Hub();
    // Hosting from this screen.
    let page = hub.viewer({ id: 'u_owner', level: 'admin' });
    (globalThis as { claude?: unknown }).claude = page;
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(50);
    const pick = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; };
    pick(document.querySelector('[data-row="1"] .ctl'), 'remote');
    click(document.getElementById('start'));
    await vi.advanceTimersByTimeAsync(200);
    expect(text()).toContain('Online game');
    expect(JSON.parse(localStorage.getItem('mw-online')!).role).toBe('host');
    click(document.getElementById('go'));
    await vi.advanceTimersByTimeAsync(300);
    for (let i = 0; i < 20 && !document.querySelector('.hand .card'); i++) {
      const tactic = [...document.querySelectorAll('[data-act]')].find((b) => b.textContent!.startsWith('Tactic'));
      if (tactic) click(tactic);
      await vi.advanceTimersByTimeAsync(1000);
    }
    await vi.advanceTimersByTimeAsync(3000);
    expect(document.getElementById('reload')).not.toBeNull();
    expect(document.getElementById('menu')).toBeNull();
    const turn = document.querySelector('.turn')!.textContent;
    // The page reloads: everything it held is gone, and it comes back as a new page for the same person.
    hub.close(page);
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    page = hub.viewer({ id: 'u_owner', level: 'admin' });
    (globalThis as { claude?: unknown }).claude = page;
    await import('../src/ui/main');
    expect(text()).toContain('Going back into your online game');
    await vi.advanceTimersByTimeAsync(3000);
    expect(document.querySelector('.topbar #quit')).not.toBeNull();
    // The game is theirs still, and the connection is as it should be: there is nothing to say about it.
    expect(document.querySelector('.topbar #gamemenu')).not.toBeNull();
    expect(document.querySelector('.onlinenote')).toBeNull();
    expect(document.querySelector('.turn')!.textContent).toBe(turn);
    // Leaving on purpose is not undone by the next reload.
    click(document.getElementById('quit'));
    expect(localStorage.getItem('mw-online')).toBeNull();
    hub.close(page);

    // As a guest of a game hosted elsewhere.
    const hostPage = hub.viewer({ id: 'u_other', level: 'admin' });
    const hostNet = (await connect(hostPage))!;
    let host!: Session;
    host = Session.host(hostNet, { load() {}, changed() {}, apply(e: Entry) { if (e.type === 'undo') host.game!.undo(e); else if (e.type === 'rewind') host.game!.rewind(e.to); else host.game!.act(e); return 0; } }, { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Wolfhawk', kind: 'remote', who: null, name: '' }], seed: 4, rounds: 2 }, 'Kim');
    localStorage.clear();
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    page = hub.viewer({ id: 'u_friend', guest: true });
    (globalThis as { claude?: unknown }).claude = page;
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(300);
    click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Join as Wolfhawk'));
    await vi.advanceTimersByTimeAsync(300);
    host.start();
    await vi.advanceTimersByTimeAsync(500);
    expect(JSON.parse(localStorage.getItem('mw-online')!)).toEqual({ id: host.info.id, role: 'guest' });
    hub.close(page);
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    page = hub.viewer({ id: 'u_friend', guest: true });
    (globalThis as { claude?: unknown }).claude = page;
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(1500);
    expect(document.querySelector('.topbar #quit')).not.toBeNull();
    expect(document.querySelector('.onlinenote')).toBeNull();
    expect(host.info.seats[1].who).toBe('u_friend');
  }, 60000);
});
