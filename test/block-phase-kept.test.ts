// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// "looks like when you end ranged phase it also ends block phase too" (Sam, 2026-12-29). The attacks a player chose to
// take were kept on screen under a key that comes back: after Undo to an earlier phase, and when the same enemies are
// fought again in the Round. The block phase then found nothing left to decide and ended by itself. A choice counts for
// one visit to one phase; and the second click of a double click on "End ranged phase" does not take the attack.

/** Sam is to act, beside a space for a rampaging enemy. */
function turn(tweak: (s: GameState) => void = () => undefined): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  Object.assign(s.players[0], { hand: ['march', 'stamina', 'march', 'stamina', 'march'], deck: ['march', 'stamina', 'march', 'stamina', 'march', 'stamina'], discard: [], armor: 2 });
  tweak(s);
  return s;
}
/** The fight as it begins, in the ranged phase. */
function fight(enemies: string[], tweak: (s: GameState) => void = () => undefined): GameState {
  let s = turn(tweak);
  Object.assign(s.hexes['1,0'], { enemy: enemies[0], rampaging: 'orc' });
  s = structuredClone(applyAction(s, { type: 'challenge', targets: ['1,0'] }).state);
  for (const enemyId of enemies.slice(1)) s.combat!.enemies.push({ ...structuredClone(s.combat!.enemies[0]), enemyId, hexKey: null });
  expect(currentPlayerId(s)).toBe(0);
  expect(s.combat!.phase).toBe('ranged');
  return s;
}
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready') ?? document.body);
}
const click = (el: Element | null | undefined, more: MouseEventInit = {}) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...more })); };
const row = (i: number) => document.querySelector(`.cerow[data-key="ce-${i}"]`)!;
const button = (i: number, label: RegExp) => [...row(i).querySelectorAll<HTMLButtonElement>('.ceacts > button')].find((b) => label.test(b.textContent!));
const words = (i: number) => [...row(i).querySelectorAll('.ceacts > button .rbt')].map((b) => b.textContent!.trim());
const phase = () => document.querySelector('.combatscreen .phase.on')?.textContent;
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const undoTo = (there: () => boolean) => { for (let n = 0; n < 12 && !there(); n++) click(document.getElementById('undo')); expect(there()).toBe(true); };
const TAKE = /^Take \d+ damage/;
const END = /End ranged phase/;

describe('the block phase is always stopped at while an enemy still attacks', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('after an attack was taken and Undo went back to the ranged phase', async () => {
    await show(fight(['prowlers']));
    click(button(0, END));
    expect(phase()).toBe('Block');
    click(button(0, TAKE));
    expect(phase()).toBe('Attack');
    expect(saved().combat!.woundsTaken).toBeGreaterThan(0);
    undoTo(() => saved().combat?.phase === 'ranged');
    click(button(0, END));
    expect(phase()).toBe('Block');
    expect(saved().combat!.phase).toBe('block');
    expect(saved().combat!.woundsTaken).toBe(0);
    expect(words(0)).toEqual([expect.stringMatching(TAKE)]);
  });

  it('with one attack of two taken when Undo went back: neither is taken now', async () => {
    await show(fight(['prowlers', 'cursed-hags']));
    click(button(0, /^Skip/));
    click(button(1, END));
    click(button(0, TAKE));
    expect(row(0).textContent).toContain('Taken:');
    undoTo(() => saved().combat?.phase === 'ranged');
    // (What was passed over in the ranged phase itself still is.)
    click(button(1, END));
    expect(phase()).toBe('Block');
    expect(words(0)).toEqual([expect.stringMatching(TAKE)]);
    // Taking the other one alone does not end the phase.
    click(button(1, TAKE));
    expect(phase()).toBe('Block');
  });

  it('when Undo went back within the block phase, what was taken there still shows, and can be taken back', async () => {
    await show(fight(['prowlers']));
    click(button(0, END));
    click(button(0, TAKE));
    undoTo(() => saved().combat?.phase === 'block');
    expect(phase()).toBe('Block');
    expect(row(0).textContent).toContain('Taken:');
    click(button(0, /Taken:/));
    expect(words(0)).toEqual([expect.stringMatching(TAKE)]);
  });

  it('when the same enemy is fought again in the same Round', async () => {
    // The enemy stands beside Sam and is let live; Sam then has another turn at once (The Right Moment), as they would
    // later in the Round after everyone else's.
    await show(turn((s) => {
      Object.assign(s.hexes['1,0'], { enemy: 'prowlers', rampaging: 'orc' });
      s.players[0].extraTurn = true;
      s.players[0].hand = ['march', 'march', 'march', 'march', 'march'];
      s.players[0].handLimit = 8;
    }));
    const key = () => { const s = saved(); return `${s.round}.${s.turnIndex}.${s.combat!.enemies.map((e) => e.enemyId)}`; };
    const challenge = () => { click(document.querySelector('#map [data-challenge]')); click(document.querySelector('[data-dare-go]')); expect(phase()).toMatch(/Ranged/); };
    challenge();
    const first = key();
    click(button(0, END));
    click(button(0, TAKE));
    click(button(0, /^Let Prowlers live/));
    expect(saved().combat).toBeNull();
    // On to the next turn, by whatever the end of a turn asks.
    const over = () => saved().fought === undefined && !saved().endOfTurn;
    for (let n = 0; n < 12 && !over(); n++) {
      vi.advanceTimersByTime(9000);
      const on = [...document.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.disabled);
      // The fight's summary first, then the turn's own steps, and the card that a turn without one gives up.
      const next = [/^Confirm/, /^End turn/, /^Finish actions/, /^Discard March/].map((want) => on.find((b) => want.test(b.textContent!.trim()))).find(Boolean);
      click(next);
    }
    expect(over()).toBe(true);
    expect(currentPlayerId(saved())).toBe(0);
    challenge();
    expect(key()).toBe(first);
    click(button(0, END));
    expect(phase()).toBe('Block');
    expect(saved().combat!.woundsTaken).toBe(0);
    expect(words(0)).toEqual([expect.stringMatching(TAKE)]);
  });

  it('an enemy passed over is not passed over in the same fight fought again', async () => {
    await show(turn((s) => {
      Object.assign(s.hexes['1,0'], { enemy: 'prowlers', rampaging: 'orc' });
      Object.assign(s.hexes['0,1'], { enemy: 'diggers', rampaging: 'orc' });
    }));
    const both = () => {
      const a = [...document.querySelectorAll<HTMLElement>('.turnbox [data-act], .turnbox [data-pick]')].find((b) => /challenge/i.test(b.textContent!) && /prowlers/i.test(b.textContent!) && /diggers/i.test(b.textContent!));
      click(a);
      expect(saved().combat!.enemies.length).toBe(2);
    };
    both();
    click(button(0, /^Skip/));
    expect(row(0).textContent).toContain('Skipped in this phase');
    undoTo(() => saved().combat === null);
    both();
    expect(words(0)).toEqual([expect.stringMatching(/^Skip/)]);
    expect(words(1)).toEqual([expect.stringMatching(/^Skip/)]);
  });

  it('a double click on "End ranged phase" ends that phase only', async () => {
    await show(fight(['prowlers']));
    vi.advanceTimersByTime(2000);
    const at = { clientX: 900, clientY: 400 };
    click(button(0, END), { ...at, detail: 1 });
    expect(phase()).toBe('Block');
    click(button(0, TAKE), { ...at, detail: 2 });
    expect(phase()).toBe('Block');
    expect(saved().combat!.woundsTaken).toBe(0);
    // A click of its own, a moment later, does what it says; so does one somewhere else at once.
    vi.advanceTimersByTime(600);
    click(button(0, TAKE), { ...at, detail: 1 });
    expect(phase()).toBe('Attack');
  });

  it('Undo can be clicked fast, back through the phases', async () => {
    await show(fight(['prowlers']));
    vi.advanceTimersByTime(2000);
    click(button(0, END));
    click(button(0, TAKE));
    vi.advanceTimersByTime(2000);
    const at = { clientX: 940, clientY: 170 };
    for (let n = 1; n < 12 && saved().combat?.phase !== 'ranged'; n++) {
      const was = saved().combat!.phase;
      click(document.getElementById('undo'), { ...at, detail: n });
      expect(saved().combat!.phase).not.toBe(was);
    }
    expect(phase()).toMatch(/Ranged/);
  });
});
