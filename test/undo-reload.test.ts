// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Rng, applyAction, createGame, currentPlayerId, legalActions, type GameState, type Hex } from '../src/engine';
import { connect } from '../src/net/platform';
import { canon, type Entry } from '../src/net/protocol';
import { Session } from '../src/net/session';
import { Hub } from './fakeclaude';
import { orcFight } from './orcfight';
import { go, option, panel } from './panel';

// "undo's cannot be performed after a reload, that's a problem" (Sam, 2026-12-28): the save held the game but not the
// moves Undo goes back over. What could be taken back before a reload can be taken back after it, and nothing else can.
// "it seems like we still can't move thru heroes": games already saved take up walking through each other too.
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const logged = () => [...(document.querySelector('.log')?.innerHTML ?? '').split('<br>')].map((l) => { const d = document.createElement('div'); d.innerHTML = l; return d.textContent!; }).filter(Boolean).reverse();
const undoButton = () => document.getElementById('undo') as HTMLButtonElement | null;
const saved = () => JSON.parse(localStorage.getItem('mw-save')!);
const play = (card: string, choice?: RegExp) => {
  click(document.querySelector(`.hand .card[data-cardid="${card}"] .zone.basic`));
  if (choice) { if (panel()) { click(option(choice)); go(); } else click([...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => choice.test(b.textContent ?? ''))); }
};
/** The page is loaded anew, on whatever the browser kept. */
async function reload(): Promise<void> {
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  await import('../src/ui/main');
  click(document.getElementById('ready') ?? document.body);
}
/** Everything that Undo takes back, one after the other: the game and the log after each. */
function undoAll(): { state: string; log: string[] }[] {
  const out: { state: string; log: string[] }[] = [];
  while (undoButton() && !undoButton()!.disabled) { click(undoButton()); out.push({ state: canon(saved().state), log: logged() }); }
  return out;
}
const stored = (): [string, string][] => Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)!]);
function putBack(all: [string, string][]): void { localStorage.clear(); for (const [k, v] of all) localStorage.setItem(k, v); }

function start(hand: string[], rules?: number): GameState {
  let s = createGame({ seed: 3, rules, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bo', hero: 'Tovak', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  s.time = 'day';
  Object.assign(s.players[0], { hand, deck: ['march', 'march', 'march', 'march', 'march', 'march'], discard: [] });
  return s;
}
async function show(state: GameState, more: object = {}): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state, log: [], ai: { playouts: 60, maxMs: 300 }, ...more }));
  await reload();
}
beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  vi.useRealTimers();
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
  delete (globalThis as { claude?: unknown }).claude;
});

describe('Undo after a reload', () => {
  it('takes back every move of the turn, one by one, and their lines in the log', async () => {
    const first = start(['march', 'stamina', 'threaten', 'rage']);
    await show(first);
    play('march');
    play('stamina');
    click(document.querySelector('[data-move]'));
    play('threaten');
    expect(logged()).toHaveLength(4);
    const at = stored();
    const asPlayed = undoAll();
    expect(asPlayed).toHaveLength(4);
    putBack(at);
    // (A second reload finds as much as the first.)
    await reload();
    await reload();
    expect(undoButton()!.disabled).toBe(false);
    expect(undoAll()).toEqual(asPlayed);
    expect(logged()).toEqual([]);
    expect(canon(saved().state)).toBe(canon(first));
    // Played on from there, and reloaded in between, it goes the same way.
    play('march');
    await reload();
    play('stamina');
    await reload();
    click(undoButton());
    expect(logged()).toEqual(['Sam: March (basic): Move 2']);
    expect(saved().state.players[0].movePoints).toBe(2);
  }, 60000);

  it('works for a game opened from the list of saved games', async () => {
    await show(start(['march', 'stamina', 'rage']));
    play('march');
    play('stamina');
    click(document.getElementById('menu'));
    click(document.querySelector('[data-do="continue"]'));
    await new Promise((done) => setTimeout(done, 20));
    click(document.getElementById('ready') ?? document.body);
    expect(undoAll()).toHaveLength(2);
  });

  it('leaves a card drawn where it is, and takes back the play before it', async () => {
    await show(start(['march', 'tranquility', 'rage']));
    play('march');
    play('tranquility', /draw/i);
    const drawn = saved().state.players[0].hand;
    await reload();
    expect(undoAll()).toHaveLength(1);
    expect(saved().state.players[0].hand).toEqual(expect.arrayContaining(['march', ...drawn]));
    expect(logged()).toEqual(['Sam: Tranquility (basic): draw 1']);
    expect(document.querySelector('.undowhy')!.textContent).toContain('revealed something');
  });

  it('knows a move that is no part of a turn: the tactic a hero alone has just chosen', async () => {
    await show(createGame({ seed: 5, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }] }));
    const before = canon(saved().state);
    click([...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => /Early Bird/.test(b.textContent ?? '')));
    expect(saved().state.phase).toBe('turns');
    expect(saved().undo.moves).toHaveLength(1);
    await reload();
    expect(undoAll().map((x) => x.state)).toEqual([before]);
  });

  it('gives back nothing of another hero\'s', async () => {
    await show(start(['march', 'rage']));
    play('march');
    for (let i = 0; i < 6 && currentPlayerId(saved().state) === 0; i++) click([...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => /Finish actions|End turn/.test(b.textContent ?? '')));
    expect(currentPlayerId(saved().state)).toBe(1);
    await reload();
    expect(undoButton()?.disabled ?? true).toBe(true);
  });

  it('adds nothing to a save while the turn is kept for Replay anyway', async () => {
    await show(start(['march', 'stamina', 'threaten', 'rage']));
    play('march');
    play('stamina');
    expect(saved().undo).toBeUndefined();
    await reload();
    play('threaten');
    expect(saved().undo).toBeUndefined();
    click(undoButton());
    expect(saved().undo).toBeUndefined();
    expect(saved().turns).toHaveLength(1);
  });

  it('is the same with and without a reload, whatever has been done (games and fights played at random)', async () => {
    let compared = 0;
    let kinds = 0;
    const seeds = Number(process.env.RELOAD_SEEDS ?? 4);
    for (let seed = 0; seed < seeds; seed++) {
      localStorage.clear();
      const rng = new Rng({ rngState: 90 + seed });
      const any = <T,>(list: T[]): T => list[Math.floor(rng.next() * list.length)];
      await show(seed % 2 ? orcFight() : createGame({ seed: seed + 1, players: [{ name: 'Sam', hero: any(['Goldyx', 'Arythea', 'Krang']), controller: 'human' }, ...(seed % 4 ? [{ name: 'Bo', hero: 'Tovak', controller: 'human' as const }] : [])] }));
      for (let round = 0; round < Number(process.env.RELOAD_ROUNDS ?? 5); round++) {
        for (let n = 0; n < 9; n++) {
          click(document.getElementById('ready') ?? document.body);
          const can = [...document.querySelectorAll<HTMLElement>('[data-act], [data-accept], [data-fightok], [data-move], [data-explore], [data-explore-go]:not([disabled]), .hand .zone:not(.none), .sidemenu button, button.branch')].filter((b) => !(b as HTMLButtonElement).disabled);
          if (!can.length) break;
          click(rng.next() < 0.1 && undoButton() && !undoButton()!.disabled ? undoButton() : any(can));
        }
        if (!localStorage.getItem('mw-save')) break;
        const at = stored();
        const asPlayed = undoAll();
        putBack(at);
        await reload();
        expect(undoAll(), `seed ${seed}, round ${round}`).toEqual(asPlayed);
        compared += asPlayed.length;
        if (asPlayed.length) kinds++;
        putBack(at);
        await reload();
      }
    }
    if (process.env.RELOAD_SEEDS) console.log('RESULT', compared, kinds);
    expect(compared).toBeGreaterThan(8);
  }, 120000 + 30000 * Number(process.env.RELOAD_SEEDS ?? 0));
});

describe('a game always opens, with Undo or without it', () => {
  /** A save as today's page writes it, the turn under way with two moves. */
  async function twoMoves(): Promise<Record<string, unknown> & { turns: Record<string, unknown>[] }> {
    await show(start(['march', 'stamina', 'threaten', 'rage']));
    play('march');
    play('stamina');
    return saved();
  }
  const opens = async (kept: unknown): Promise<number> => {
    localStorage.clear();
    localStorage.setItem('mw-save', JSON.stringify(kept));
    await reload();
    expect(document.querySelector('.turnbox')).not.toBeNull();
    expect(document.querySelectorAll('.hand .card').length).toBe(2);
    expect(saved().state.players[0].movePoints).toBe(4);
    return undoAll().length;
  };

  it('when what is kept for Undo is missing, spoilt or no longer leads to the game', async () => {
    const kept = await twoMoves();
    expect(await opens(kept)).toBe(2);
    expect(await opens({ ...kept, turns: [] })).toBe(0);
    expect(await opens({ ...kept, turns: undefined })).toBe(0);
    for (const undo of [null, 1, 'x', {}, { from: null }, { from: null, moves: 3 }, { from: 7, moves: [{ type: 'endTurn' }] }, { from: { '=': null }, moves: [null] }, { from: { '~': { players: { '=': 4 } } }, moves: [{ type: 'endTurn' }] }]) {
      // (The turn kept for Replay still serves.)
      expect(await opens({ ...kept, undo }), JSON.stringify(undo)).toBe(2);
      expect(await opens({ ...kept, turns: [], undo }), JSON.stringify(undo)).toBe(0);
    }
    const [turn] = kept.turns as { steps: unknown[] }[];
    expect(await opens({ ...kept, turns: [{ ...turn, steps: turn.steps.slice(1) }] })).toBe(0);
    expect(await opens({ ...kept, turns: [{ ...turn, steps: [] }] })).toBe(0);
    expect(await opens({ ...kept, turns: [{ ...turn, steps: [{ action: { type: 'playCard', handIndex: 99, mode: 'basic', ops: [] }, text: '' }] }] })).toBe(0);
  }, 120000);
});

describe('Undo after a reload in the tutorial', () => {
  it('goes back to the step the move was made in', async () => {
    await import('../src/ui/main');
    click(document.getElementById('tutorial'));
    const title = () => document.querySelector('.coach h3')?.textContent;
    const lesson = () => canon(JSON.parse(sessionStorage.getItem('mw-lesson')!).state);
    let compared = 0;
    for (let i = 0; i < 40 && document.querySelector('.coach'); i++) {
      click(document.querySelector('.spot:not(.look)') ?? document.querySelector('[data-tut="next"]'));
      if (!undoButton() || undoButton()!.disabled || i % 3) continue;
      const kept = sessionStorage.getItem('mw-lesson')!;
      click(undoButton());
      const [was, step] = [lesson(), title()];
      sessionStorage.setItem('mw-lesson', kept);
      await reload();
      expect(undoButton()!.disabled).toBe(false);
      click(undoButton());
      expect(title()).toBe(step);
      expect(lesson()).toBe(was);
      // And on with the lesson as it stood.
      sessionStorage.setItem('mw-lesson', kept);
      await reload();
      compared++;
    }
    expect(compared).toBeGreaterThan(2);
  }, 60000);
});

describe('Undo after a reload in an online game', () => {
  it('is there for the host, whose record brings the moves back', async () => {
    vi.useFakeTimers();
    const hub = new Hub();
    let page = hub.viewer({ id: 'u_owner', level: 'admin' });
    const open = async (ms: number) => {
      document.body.innerHTML = '<div id="app"></div>';
      vi.resetModules();
      (globalThis as { claude?: unknown }).claude = page;
      await import('../src/ui/main');
      await vi.advanceTimersByTimeAsync(ms);
    };
    await open(50);
    const pick = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; el!.dispatchEvent(new Event('change', { bubbles: true })); };
    pick(document.querySelector('[data-row="1"] .ctl'), 'remote');
    click(document.getElementById('start'));
    await vi.advanceTimersByTimeAsync(200);
    // Both heroes are played at this screen once the other seat is given to it.
    const seat = document.querySelector('select[data-seat="1"], select[data-olseat="1"]');
    if (seat) pick(seat, 'local');
    await vi.advanceTimersByTimeAsync(200);
    click(document.getElementById('go'));
    await vi.advanceTimersByTimeAsync(300);
    for (let i = 0; i < 60; i++) {
      await vi.advanceTimersByTimeAsync(500);
      if (document.getElementById('ready')) { click(document.getElementById('ready')); continue; }
      if (undoButton() && !undoButton()!.disabled && document.querySelectorAll('.hand .card').length === 4) break;
      // (Choosing a tactic can bring a choice of its own.)
      const tactic = /tactic/i.test(document.querySelector('.turn')?.textContent ?? '') ? document.querySelector('[data-act]') : null;
      if (tactic) { click(tactic); continue; }
      const side = document.querySelector('.sidemenu button');
      if (side) { click(side); continue; }
      click(document.querySelector('.hand .card:not(.dead) .sidetab') ?? document.body);
    }
    expect(undoButton()!.disabled).toBe(false);
    await vi.advanceTimersByTimeAsync(3000);
    hub.close(page);
    page = hub.viewer({ id: 'u_owner', level: 'admin' });
    await open(3000);
    click(document.getElementById('ready') ?? document.body);
    expect(document.querySelectorAll('.hand .card').length).toBe(4);
    expect(undoButton()!.disabled).toBe(false);
    click(undoButton());
    await vi.advanceTimersByTimeAsync(500);
    expect(document.querySelectorAll('.hand .card').length).toBe(5);
    hub.close(page);
  }, 60000);

  it('is there for a guest, and reaches the host', async () => {
    vi.useFakeTimers();
    const hub = new Hub();
    const hostNet = (await connect(hub.viewer({ id: 'u_other', level: 'admin' })))!;
    let host!: Session;
    host = Session.host(hostNet, { load() {}, changed() {}, apply(e: Entry) { if (e.type === 'undo') host.game!.undo(e); else if (e.type === 'rewind') host.game!.rewind(e.to); else host.game!.act(e); return 0; } }, { seats: [{ hero: 'Krang', kind: 'local', who: null, name: '' }, { hero: 'Wolfhawk', kind: 'remote', who: null, name: '' }], seed: 4, rounds: 2 }, 'Kim');
    let page = hub.viewer({ id: 'u_friend', guest: true });
    const open = async () => {
      document.body.innerHTML = '<div id="app"></div>';
      vi.resetModules();
      (globalThis as { claude?: unknown }).claude = page;
      await import('../src/ui/main');
      await vi.advanceTimersByTimeAsync(1500);
    };
    await open();
    click([...document.querySelectorAll('button')].find((b) => b.textContent === 'Join as Wolfhawk'));
    await vi.advanceTimersByTimeAsync(300);
    host.start();
    const mine = () => currentPlayerId(host.game!.state) === 1;
    for (let i = 0; i < 80 && !(mine() && host.game!.canUndo() && host.game!.state.phase === 'turns'); i++) {
      if (!mine()) {
        const legal = host.game!.legal();
        const a = legal.find((x) => x.type === 'endTurn' || x.type === 'finishTurn' || x.type === 'chooseTactic') ?? legal[0];
        host.game!.act(a);
        host.local(a);
      } else if (/tactic/i.test(document.querySelector('.turn')?.textContent ?? '')) click(document.querySelector('[data-act]') ?? document.body);
      else click(document.querySelector('.sidemenu button') ?? document.querySelector('.hand .card:not(.dead) .sidetab') ?? document.body);
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(mine() && host.game!.canUndo()).toBe(true);
    const cards = host.game!.state.players[1].hand.length;
    hub.close(page);
    page = hub.viewer({ id: 'u_friend', guest: true });
    await open();
    expect(document.querySelectorAll('.hand .card').length).toBe(cards);
    expect(undoButton()!.disabled).toBe(false);
    click(undoButton());
    await vi.advanceTimersByTimeAsync(1500);
    expect(host.game!.state.players[1].hand.length).toBe(cards + 1);
    expect(document.querySelectorAll('.hand .card').length).toBe(cards + 1);
    hub.close(page);
  }, 60000);
});

describe('walking through heroes in games already saved', () => {
  const bare = (s: GameState, k: string, set: Partial<Hex> = {}): void => {
    const h = s.hexes[k];
    for (const x of ['site', 'color', 'enemy', 'rampaging', 'owner', 'garrison', 'ruin'] as const) delete h[x];
    Object.assign(h, { terrain: 'plains' }, set);
  };
  /** As in Sam's picture: on a monastery with 4 Move, a computer rival on the plains beside it and a keep behind them. */
  function met(rules?: number): GameState {
    let s = createGame({ seed: 7, rules, players: [{ name: 'Player 1', hero: 'Arythea', controller: 'human' }, { name: 'Rival 1', hero: 'Wolfhawk', controller: 'ai' }] });
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    s = structuredClone(s);
    s.turnIndex = s.turnOrder.indexOf(0);
    for (const k of Object.keys(s.hexes)) bare(s, k);
    bare(s, '0,0', { site: 'monastery' });
    bare(s, '2,-1', { site: 'keep', garrison: [{ enemyId: 'crossbowmen', revealed: true }] } as Partial<Hex>);
    Object.assign(s.players[0], { hand: ['march', 'stamina', 'rage'], q: 0, r: 0, movePoints: 0, cardsUsed: 0, actionsTaken: 0 });
    Object.assign(s.players[1], { q: 1, r: 0 });
    return s;
  }
  const space = () => document.querySelector<HTMLElement>('polygon.hex[data-hex="1,0"]')!;

  it('a game begun today opens the rival\'s space', async () => {
    await show(met());
    play('march');
    play('stamina');
    expect([...space().classList]).toEqual(expect.arrayContaining(['go', 'pass']));
    expect(document.querySelector('#map .mpass')!.textContent).toBe('PASS ONLY');
  });

  it('a game saved under rules 8 opens it too, in the middle of a turn, and Undo works across the change', async () => {
    const s = met(8);
    let now = s;
    const steps = ['march', 'stamina'].map((card) => {
      const action = legalActions(now).find((a) => a.type === 'playCard' && a.mode === 'basic' && now.players[0].hand[a.handIndex] === card)!;
      now = applyAction(now, action).state;
      return { action, text: '', cardId: card };
    });
    expect(legalActions(now).some((a) => a.type === 'move' && a.q === 1 && a.r === 0)).toBe(false);
    await show(now, { turns: [{ pid: 0, round: s.round, start: s, ended: false, steps, open: true }] });
    expect(saved().state.rules).toBe(9);
    expect([...space().classList]).toEqual(expect.arrayContaining(['go', 'pass']));
    click(space());
    click(document.querySelector('[data-movehere]') ?? document.body);
    if (saved().state.players[0].q === 0) click([...document.querySelectorAll('[data-act], button')].find((b) => /^Move here/.test(b.textContent ?? '')) ?? document.body);
    expect([saved().state.players[0].q, saved().state.players[0].r]).toEqual([1, 0]);
    await reload();
    expect(undoAll()).toHaveLength(3);
    expect(canon({ ...saved().state, rules: 8 })).toBe(canon(s));
  });

  it('games older than that stay as they are', async () => {
    for (const rules of [5, 7]) {
      await show({ ...met(rules), rules });
      expect(saved().state.rules).toBe(rules);
      expect([...space().classList]).not.toContain('pass');
    }
  });
});
