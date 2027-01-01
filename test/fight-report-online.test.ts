// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { currentPlayerId } from '../src/engine';
import { connect } from '../src/net/platform';
import { canon, type Entry, type GameInfo } from '../src/net/protocol';
import { Session } from '../src/net/session';
import { fightLines } from '../src/ui/fightreport';
import { Hub } from './fakeclaude';

// The summary that closes a fight, in a game between two pages (Sam, 2026-12-26): only the hero who fought is asked to
// confirm it, the other page finds the rewards in its log, and neither waits for the other.

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const choose = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; el!.dispatchEvent(new Event('change', { bubbles: true })); };

describe('a fight\'s summary in an online game', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('is asked of the player who fought and of nobody else, and both pages hold the same game', async () => {
    let seed = 11;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    // The game set up here is the same one every time.
    vi.spyOn(Math, 'random').mockImplementation(() => rand(1_000_000) / 1_000_000);
    const hub = new Hub();
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_owner', level: 'admin' });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(50);
    choose(document.querySelector('[data-row="1"] .ctl'), 'remote');
    click(document.getElementById('start'));
    await vi.advanceTimersByTimeAsync(100);
    const net = (await connect(hub.viewer({ id: 'u_friend', guest: true })))!;
    let games: GameInfo[] = [];
    net.watchGames((g) => { games = g; });
    let guest!: Session;
    const hooks = { load() {}, changed() {}, apply(e: Entry) { if (e.type === 'undo') guest.game!.undo(e); else if (e.type === 'rewind') guest.game!.rewind(e.to); else guest.game!.act(e); return 0; } };
    await vi.advanceTimersByTimeAsync(100);
    guest = Session.join(net, hooks, games[0], 'Robin');
    guest.take(1);
    await vi.advanceTimersByTimeAsync(200);
    click(document.getElementById('go'));
    await vi.advanceTimersByTimeAsync(300);

    const seen = { host: 0, guest: 0 };
    for (let i = 0; i < 1500 && !(seen.host && seen.guest); i++) {
      const g = guest.game!;
      const pid = currentPlayerId(g.state);
      if (pid === null) break;
      if (pid === 1 && guest.mayAct()) {
        const legal = g.legal();
        const keen = legal.filter((a) => a.type === 'attack' || a.type === 'challenge');
        const rest = legal.filter((a) => a.type !== 'endTurn' && a.type !== 'rest');
        const from = keen.length ? keen : rest.length && rand(6) ? rest : legal;
        const a = from[rand(from.length)];
        const had = !!g.state.fought;
        g.act(a);
        guest.local(a);
        await vi.advanceTimersByTimeAsync(150);
        if (!had && g.state.fought) {
          expect(document.querySelector('.fightpop')).toBeNull();
          const log = document.querySelector('[data-fold="log"] .log')!.innerHTML.replace(/<br>/g, '\n').replace(/<[^>]+>/g, '');
          for (const l of fightLines(g.state.fought)) expect(log).toContain(l);
          seen.guest++;
        }
        continue;
      }
      const ok = document.querySelector('[data-fightok]');
      if (ok) {
        // The other page already has the end of the fight: nothing there waits for this button.
        const fought = g.state.fought!;
        expect(fought.playerId).toBe(0);
        expect([...document.querySelectorAll('.fightpop [data-foe]')].length).toBe(fought.enemies.length);
        const before = canon(g.state);
        click(ok);
        await vi.advanceTimersByTimeAsync(150);
        expect(document.querySelector('.fightpop')).toBeNull();
        expect(canon(g.state)).toBe(before);
        seen.host++;
        continue;
      }
      // Asked about what is left over, this player means it: otherwise the warning is opened and left again for ever.
      const leave = document.querySelector('[data-leftover] [data-leaveanyway]');
      if (leave) { click(leave); await vi.advanceTimersByTimeAsync(150); continue; }
      const all = [...document.querySelectorAll<HTMLElement>('[data-act], [data-move], [data-explore], [data-explore-go]:not([disabled]), [data-accept], [data-skip]')];
      const keen = all.filter((b) => /^(Defeat|Challenge)/.test(b.textContent ?? '') || b.dataset.fight);
      const cards = [...document.querySelectorAll<HTMLElement>('.hand .zone:not(.none), .hand [data-side], .paypop button, button.branch[data-pick]')];
      const rest = all.filter((b) => !/Finish actions|End turn|Rest/.test(b.textContent ?? ''));
      const from = keen.length ? keen : rand(5) ? [...rest, ...(rest.length < 4 ? cards : [])] : [...all, ...cards];
      if (from.length) click(from[rand(from.length)]);
      await vi.advanceTimersByTimeAsync(150);
    }
    expect(seen.host).toBeGreaterThan(0);
    expect(seen.guest).toBeGreaterThan(0);
    expect(hub.errors).toEqual([]);
  }, 120000);
});
