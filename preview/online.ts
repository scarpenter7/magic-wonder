// Preview only: an online game between made-up players inside one page, with the tests' stand-in for the store.
import { currentPlayerId } from '../src/engine';
import { connect } from '../src/net/platform';
import { Session } from '../src/net/session';
import { Hub } from '../test/fakeclaude';
const q = new URLSearchParams(location.search);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => unknown) => { for (let i = 0; i < 400; i++) { const x = f(); if (x) return x as any; await wait(50); } throw new Error('waited in vain'); };
const button = (w: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === w);
(async () => {
  localStorage.clear();
  const hub = new Hub();
  const creator = q.get('as') !== 'guest';
  const hooksOf = (at: { s: Session | null }) => ({ load() {}, changed() {}, apply(e: any) { const g = at.s!.game!; if (e.type === 'undo') g.undo(e); else if (e.type === 'rewind') g.rewind(e.to); else g.act(e); return 0; } });
  const other: { s: Session | null } = { s: null };
  const play = () => setInterval(() => { const s = other.s!, g = s.game; if (!g || q.get('still')) return; const pid = currentPlayerId(g.state); if (pid === null || s.control(pid) !== 'local' || !s.mayAct()) return; const l = g.legal(); const a = l.find((x) => x.type === 'endTurn') ?? l[0]; g.act(a); s.local(a); }, 1500);
  if (creator) {
    (globalThis as any).claude = hub.viewer({ id: 'u_sam', level: 'admin' });
    await import('../src/ui/main');
    const ctl = await until(() => document.querySelector('[data-row="1"] .ctl option[value="remote"]') && document.querySelector('[data-row="1"] .ctl'));
    ctl.value = 'remote'; ctl.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('start')!.click();
    await until(() => document.getElementById('go'));
    const net = (await connect(hub.viewer({ id: 'u_robin', guest: true })))!;
    let games: any[] = []; net.watchGames((g) => { games = g; });
    await until(() => games.length);
    other.s = Session.join(net, hooksOf(other), games[0], 'Robin'); other.s.take(1);
    await wait(600);
    document.getElementById('go')!.click();
    play();
  } else {
    const page = hub.viewer({ id: 'u_robin', level: 'admin' });
    other.s = Session.host((await connect(page))!, hooksOf(other), { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Wolfhawk', kind: 'remote', who: null, name: '' }], seed: 4, rounds: 3 }, 'Robin');
    (globalThis as any).claude = hub.viewer({ id: 'u_sam', guest: true });
    await import('../src/ui/main');
    (await until(() => button('Join as Wolfhawk'))).click();
    await wait(500);
    other.s.start(); play();
    if (q.get('trouble')) { await wait(4000); other.s.leave(); hub.close(page); }
  }
  document.title = 'ready';
})();
