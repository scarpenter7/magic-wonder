// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, Rng, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { actionText, logText, logWords } from '../src/ui/text';
import { orcFight } from './orcfight';
import { go, option, panel } from './panel';

// "Seems like there is a duplicated log line here with the influence 5, reputation -1 ... Make sure that is fixed across
// all logs" (Sam, 2026-12-28). Undo took a play back in the game but left its line in the log, so a play undone and made
// again stood there twice; and a game kept with such lines is put right when it is opened.
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const logged = () => [...document.querySelector('.log')!.innerHTML.split('<br>')].map((l) => { const d = document.createElement('div'); d.innerHTML = l; return d.textContent!; }).filter(Boolean).reverse();
const undo = () => click(document.getElementById('undo'));
const play = (card: string, choice?: RegExp) => {
  click(document.querySelector(`.hand .card[data-cardid="${card}"] .zone.basic`));
  if (choice) { if (panel()) { click(option(choice)); go(); } else click([...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => choice.test(b.textContent ?? ''))); }
};
const saved = () => JSON.parse(localStorage.getItem('mw-save')!);

function start(hand: string[], alone = false): GameState {
  let s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, ...(alone ? [] : [{ name: 'Bo', hero: 'Tovak', controller: 'human' as const }])] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  s.time = 'day';
  Object.assign(s.players[0], { hand, deck: ['march', 'march', 'march', 'march', 'march', 'march'], discard: [] });
  return s;
}
async function show(state: GameState, log: string[] = [], more: object = {}) {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state, log, ai: { playouts: 60, maxMs: 300 }, ...more }));
  await import('../src/ui/main');
  click(document.getElementById('ready') ?? document.body);
}
/** A turn of these actions, as kept with a save, with its log lines as today's page and an older one wrote them. */
function turn(s0: GameState, picks: ((a: Action, s: GameState) => boolean)[]) {
  let s = s0;
  const steps = picks.map((want) => {
    const pid = currentPlayerId(s)!;
    const action = legalActions(s).find((a) => want(a, s))!;
    const x = { action, text: actionText(action, s), cardId: 'handIndex' in action ? s.players[pid].hand[action.handIndex] : undefined, now: `Sam: ${logText(action, s)}` };
    s = applyAction(s, action).state;
    return x;
  });
  return { state: s, kept: { pid: 0, round: s0.round, start: s0, ended: false, steps: steps.map(({ action, text, cardId }) => ({ action, text, cardId })) }, now: steps.map((x) => x.now), old: steps.map((x) => `Sam: ${x.text}`) };
}
const basic = (id: string, op?: string) => (a: Action, s: GameState) => a.type === 'playCard' && a.mode === 'basic' && s.players[0].hand[a.handIndex] === id && (!op || a.ops[0].op === op);

describe('Undo and the log', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('takes the line of a play off with the play, and one made again stands there once', async () => {
    await show(start(['threaten', 'march', 'rage']));
    play('threaten');
    expect(logged()).toEqual(['Sam: Threaten (basic): Influence 2']);
    expect(saved().state.players[0].influencePoints).toBe(2);
    undo();
    expect(logged()).toEqual([]);
    play('threaten');
    play('march');
    expect(logged()).toEqual(['Sam: Threaten (basic): Influence 2', 'Sam: March (basic): Move 2']);
    // The play itself counted once.
    expect(saved().state.players[0].influencePoints).toBe(2);
    expect(saved().log).toHaveLength(2);
  });

  it('keeps two real plays that read the same, and takes back only one of them', async () => {
    await show(start(['march', 'march', 'rage']));
    play('march');
    play('march');
    expect(logged()).toEqual(['Sam: March (basic): Move 2', 'Sam: March (basic): Move 2']);
    undo();
    expect(logged()).toEqual(['Sam: March (basic): Move 2']);
  });

  it('takes off an earlier play when Undo passes over a card draw, and leaves the draw', async () => {
    await show(start(['march', 'tranquility', 'rage']));
    play('march');
    play('tranquility', /draw/i);
    undo();
    expect(logged()).toEqual(['Sam: Tranquility (basic): draw 1']);
  });

  // "Logs should erase when actions are undone" (Sam, 2026-12-28).
  it('goes back line by line with several Undos in a row', async () => {
    await show(start(['march', 'stamina', 'threaten', 'rage']));
    const was = [logged()];
    for (const c of ['march', 'stamina']) { play(c); was.push(logged()); }
    click(document.querySelector('[data-move]'));
    was.push(logged());
    play('threaten');
    was.push(logged());
    expect(was.map((x) => x.length)).toEqual([0, 1, 2, 3, 4]);
    expect(was[3][2]).toMatch(/^Sam: Move to [a-z]/);
    for (const x of was.slice(0, 4).reverse()) { undo(); expect(logged()).toEqual(x); }
    expect((document.getElementById('undo') as HTMLButtonElement).disabled).toBe(true);
  });

  it('goes back line by line in a fight, whatever was done there', async () => {
    const { Rng } = await import('../src/engine');
    let undone = 0;
    for (let seed = 0; seed < 4; seed++) {
      document.body.innerHTML = '<div id="app"></div>';
      vi.resetModules();
      localStorage.clear();
      await show(orcFight());
      const rng = new Rng({ rngState: 5 + seed });
      let said = 0;
      const step = () => {
        const can = [...document.querySelectorAll<HTMLButtonElement>('.combatscreen [data-act], .combatscreen [data-accept], .choices [data-act], .hand .zone:not(.none)')].filter((b) => !b.disabled);
        if (can.length) click(can[Math.floor(rng.next() * can.length)]);
        return can.length > 0;
      };
      for (let n = 0; n < 40 && document.querySelector('.combatscreen'); n++) {
        const before = logged();
        if (!step()) break;
        if (logged().length > before.length) said++;
      }
      expect(said).toBeGreaterThan(1);
      click(document.querySelector('[data-fightok]') ?? document.body);
      // As far back as Undo goes: a card drawn or a monster turned up is there to stay.
      for (;;) {
        const b = document.getElementById('undo') as HTMLButtonElement | null;
        if (!b || b.disabled) break;
        const now = logged();
        click(b);
        // One play's lines go (a play before a card drawn goes from under it), and all the others stay as they stood.
        const left = logged();
        expect(left.length, `seed ${seed}`).toBeLessThan(now.length);
        const cut = now.findIndex((x, i) => x !== left[i]);
        const rest = now.length - left.length;
        expect([...now.slice(0, cut), ...now.slice(cut + rest)], `seed ${seed}`).toEqual(left);
        undone++;
      }
    }
    expect(undone).toBeGreaterThan(4);
  }, 60000);

  it('takes an earlier line that reads the same for what it is: the older turn keeps its own', async () => {
    await show(start(['march', 'rage']), ['Sam: March (basic): Move 2', 'Sam: End turn', 'Bo: End turn']);
    play('march');
    undo();
    expect(logged()).toEqual(['Sam: March (basic): Move 2', 'Sam: End turn', 'Bo: End turn']);
  });
});

describe('a kept game whose log holds plays that were taken back', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
  });
  const before = ['Sam: March (basic): Move 2', 'Sam: End turn', 'Bo: End turn'];

  it('loses the doubles, in the old words and the new (Sam\'s own case)', async () => {
    const t = turn(start(['threaten', 'march', 'rage']), [basic('march'), basic('threaten')]);
    const words = t.now.map((l) => logWords(l, t.state));
    await show(t.state, [...before, ...t.old, ...t.now], { turns: [{ ...t.kept, open: true }] });
    expect(logged()).toEqual([...before, ...words]);
  });

  it('loses what was undone before, between and after the moves that stand', async () => {
    const t = turn(start(['threaten', 'march', 'rage']), [basic('march'), basic('threaten')]);
    const words = t.now.map((l) => logWords(l, t.state));
    await show(t.state, [...before, 'Sam: Rage (sideways): Move 1', t.old[0], 'Sam: Sideways: Influence 1', t.old[1], 'Sam: Rage (sideways): Influence 1'], { turns: [{ ...t.kept, open: true }] });
    expect(logged()).toEqual([...before, ...words]);
  });

  it('keeps two real plays that read the same, and the double of neither', async () => {
    const t = turn(start(['march', 'march', 'rage']), [basic('march'), basic('march')]);
    await show(t.state, [...before, t.now[0], ...t.now], { turns: [{ ...t.kept, open: true }] });
    expect(logged()).toEqual([...before, 'Sam: March (basic): Move 2', 'Sam: March (basic): Move 2']);
  });

  // The first of these cost a player their game for an hour on 2026-12-28: it would not open.
  it('opens whatever part of the turn the log still holds', async () => {
    const first = start(['march', 'stamina', 'threaten', 'rage']);
    const g = new Game(first);
    for (const c of ['march', 'stamina', 'threaten']) g.act(g.legal().find((a) => a.type === 'playCard' && a.mode === 'basic' && g.state.players[0].hand[a.handIndex] === c)!);
    const steps = g.moves.map((m) => ({ action: m.action, text: actionText(m.action, m.before), cardId: 'handIndex' in m.action ? m.before.players[0].hand[m.action.handIndex] : undefined }));
    const all = g.moves.map((m) => `Sam: ${logText(m.action, m.before)}`);
    for (let held = 0; held < 8; held++) {
      document.body.innerHTML = '<div id="app"></div>';
      vi.resetModules();
      localStorage.clear();
      const log = all.filter((_, i) => held & (1 << i));
      await show(g.state, log, { turns: [{ pid: 0, round: first.round, start: first, ended: false, steps, open: true }] });
      expect(document.querySelector('.turnbox'), `held ${held}`).not.toBeNull();
      expect(logged().filter((l) => log.some((x) => logWords(x, g.state) === l)).length, `held ${held}`).toBeGreaterThanOrEqual(held & 4 ? 1 : 0);
    }
  });

  it('leaves a turn that is not kept for Replay as it was', async () => {
    const lines = ['Sam: Strong: Move 4', 'Sam: Strong: Move 4', 'Sam: End turn', 'Bo: End turn'];
    await show(start(['march', 'rage']), lines);
    expect(logged()).toEqual(lines);
  });

  it('puts the last turn right too, and not the lines of a hero alone who plays the same card turn after turn', async () => {
    const ends = (a: Action) => a.type === 'endTurn';
    const t = turn(start(['march', 'rage'], true), [basic('march'), ends, (a) => a.type === 'finishTurn' || a.type === 'endTurn']);
    const kept = { ...t.kept, ended: true };
    const u = turn(t.state, [basic('march')]);
    const last = t.now.map((l) => logWords(l, t.state));
    await show(u.state, [...before.slice(0, 2), t.now[0], ...t.now, u.old[0], ...u.now], { turns: [kept, { ...u.kept, open: true }] });
    expect(logged()).toEqual([...before.slice(0, 2), ...last, 'Sam: March (basic): Move 2']);
  });

  it('comes out right after turns with many moves taken back at random', async () => {
    const seeds = Number(process.env.LOG_SEEDS ?? 6);
    for (let seed = 0; seed < seeds; seed++) {
      document.body.innerHTML = '<div id="app"></div>';
      vi.resetModules();
      localStorage.clear();
      const rng = new Rng({ rngState: 40 + seed });
      const first = start(['march', 'stamina', 'threaten', 'march', 'rage', 'swiftness', 'mana-draw'], seed % 2 === 1);
      const g = new Game(first);
      const log = seed % 2 ? before.slice(0, 2) : [...before];
      let undone = 0;
      for (let n = 0; n < 24; n++) {
        if (g.canUndo() && rng.next() < 0.4) { g.undo(); undone++; continue; }
        const can = g.legal().filter((a) => ['playCard', 'move'].includes(a.type));
        if (!can.length) { if (!g.canUndo()) break; g.undo(); undone++; continue; }
        const a = can[Math.floor(rng.next() * can.length)];
        // (An older page on some seeds, today's on others.)
        log.push(`Sam: ${seed % 3 ? logText(a, g.state) : actionText(a, g.state)}`);
        g.act(a);
      }
      expect(undone).toBeGreaterThan(0);
      const steps = g.moves.map((m) => ({ action: m.action, text: actionText(m.action, m.before), cardId: 'handIndex' in m.action ? m.before.players[0].hand[m.action.handIndex] : undefined }));
      const right = g.moves.map((m) => logWords(`Sam: ${logText(m.action, m.before)}`, g.state));
      await show(g.state, log.slice(-60), { turns: [{ pid: 0, round: first.round, start: first, ended: false, steps, open: true }] });
      expect(logged(), `seed ${seed}`).toEqual([...(seed % 2 ? before.slice(0, 2) : before), ...right].slice(-40));
    }
  }, 60000 + 3000 * Number(process.env.LOG_SEEDS ?? 6));

  it('says spawning grounds in words, in lines already kept too', async () => {
    const s = start(['march']);
    await show(s, ['Sam: Enter the spawningGrounds']);
    expect(logged()).toEqual(['Sam: Enter the spawning grounds']);
    const at = structuredClone(s);
    at.hexes[`${at.players[0].q},${at.players[0].r}`].site = 'spawningGrounds';
    expect(actionText({ type: 'enterSite' } as Action, at)).toBe('Enter the spawning grounds');
  });
});
