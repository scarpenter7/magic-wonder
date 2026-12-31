// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { connect } from '../src/net/platform';
import type { Entry } from '../src/net/protocol';
import { Session } from '../src/net/session';
import { decisionPath, heldDice } from '../src/ui/choices';
import { Hub } from './fakeclaude';
import { cancel, endAnyway, panel } from './panel';

// Sam, 2026-12-28: "With mana steal, it should clearly show somewhere, perhaps in the mana section that you have stolen
// a mana die".
type Colour = GameState['source'][number]['color'];
const SOURCE: Colour[] = ['blue', 'blue', 'red', 'green'];
/** `thief` has chosen Mana Steal and taken the first blue die; it is `turn`'s turn. */
function game(o: { thief?: number; turn?: number; hand?: string[]; rival?: 'human' | 'ai' } = {}): GameState {
  const thief = o.thief ?? 0;
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: o.rival ?? 'human' }] });
  s.source = SOURCE.map((color) => ({ color, takenBy: null, noReroll: false }));
  while (s.phase === 'tactics') {
    const steal = currentPlayerId(s) === thief ? legalActions(s).find((a) => (a.type === 'chooseTactic' && a.tactic === 3) || (a.type === 'stealDie' && a.index === 0)) : undefined;
    s = applyAction(s, steal ?? legalActions(s).find((a) => a.type !== 'chooseTactic' || a.tactic !== 3)!).state;
  }
  s.turnIndex = s.turnOrder.indexOf(o.turn ?? 0);
  s.players[0].hand = o.hand ?? ['stamina', 'march', 'rage'];
  for (const p of s.players) p.crystals = { red: 0, blue: 0, green: 0, white: 0 };
  expect([s.players[thief].stolenDie, s.source[0].takenBy]).toEqual([0, thief]);
  return s;
}
const pool = () => document.querySelector<HTMLElement>('[data-pool="mana"]')!;
const mine = () => pool().querySelector<HTMLElement>('.stolendie');
const beside = (id: number) => document.querySelector<HTMLElement>(`[data-key="player-${id}"] .pname .stolenchip`);
const left = () => document.querySelector('.srcbox .srcleft')!.textContent!;
const says = (el: Element | null) => `${el!.querySelector('[data-die]')!.getAttribute('data-die')} ${el!.textContent}`;
const half = (i: number, mode: 'basic' | 'strong') => document.querySelector<HTMLElement>(`.hand .card[data-card="${i}"] .zone.${mode}`)!.click();
const click = (at: string, words = ''): void => {
  const b = [...document.querySelectorAll<HTMLElement>(at)].find((x) => x.textContent!.includes(words));
  if (!b) throw new Error(`no "${words}" among ${[...document.querySelectorAll(at)].map((x) => x.textContent!.trim()).join(' | ')}`);
  b.click();
};
async function load(): Promise<void> {
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
async function open(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await load();
}
async function told(el: Element | null): Promise<string> {
  const { showTip } = await import('../src/ui/tooltip');
  showTip(el as HTMLElement);
  return document.getElementById('tip')!.textContent!;
}

describe('the die taken with Mana Steal', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    delete (globalThis as { claude?: unknown }).claude;
  });

  // (First, because an online page left over from it would answer for the others.)
  it("online, a rival's shows beside their name as soon as they take it", async () => {
    const hub = new Hub();
    (globalThis as { claude?: unknown }).claude = hub.viewer({ id: 'u_owner', level: 'admin' });
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(50);
    const choose = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; el!.dispatchEvent(new Event('change', { bubbles: true })); };
    choose(document.querySelector('[data-row="1"] .ctl'), 'remote');
    document.getElementById('start')!.click();
    await vi.advanceTimersByTimeAsync(100);
    const net = (await connect(hub.viewer({ id: 'u_friend', guest: true })))!;
    let games: import('../src/net/protocol').GameInfo[] = [];
    let guest!: Session;
    net.watchGames((g) => { games = g; });
    await vi.advanceTimersByTimeAsync(100);
    guest = Session.join(net, { load() {}, changed() {}, apply(e: Entry) { const g = guest.game!; if (e.type === 'undo') g.undo(); else if (e.type === 'rewind') g.rewind(e.to); else g.act(e); return 0; } }, games[0], 'Robin');
    guest.take(1);
    await vi.advanceTimersByTimeAsync(200);
    document.getElementById('go')!.click();
    await vi.advanceTimersByTimeAsync(300);
    const g = () => guest.game!;
    for (let n = 0; n < 6 && g().state.phase === 'tactics' && g().state.players[1].stolenDie === null; n++) {
      if (currentPlayerId(g().state) === 1) {
        const a = g().legal().find((x) => (x.type === 'chooseTactic' && x.tactic === 3) || x.type === 'stealDie')!;
        g().act(a);
        guest.local(a);
      } else click('[data-act]', 'Early Bird');
      await vi.advanceTimersByTimeAsync(300);
    }
    const p = g().state.players[1];
    const color = g().state.source[p.stolenDie!].color;
    expect(says(beside(1))).toBe(`${color} Stolen`);
    expect(mine()).toBeNull();
    expect(hub.errors).toEqual([]);
  }, 60000);

  for (const visuals of ['', 'hand-drawn']) it(`stands with the hero's mana and beside their name, and is no Source die (${visuals || 'Midjourney'})`, async () => {
    if (visuals) {
      const { THEMES } = await import('../src/ui/theme');
      localStorage.setItem('mw-visuals', THEMES.find((t) => t.layout === 'flat')!.id);
    }
    await open(game());
    expect(mine()!.textContent).toBe('Stolen');
    expect(mine()!.getAttribute('aria-label')).toBe('Stolen blue die');
    expect(beside(0)!.textContent).toBe('Stolen');
    expect(beside(1)).toBeNull();
    // "none" is not said beside it, and the Source still allows its one die.
    expect(pool().textContent).not.toContain('none');
    expect(left()).toBe('1 left');
    expect(document.querySelector('.dice .stolendie')).toBeNull();
    const words = await told(mine());
    expect(words).toContain('Stolen blue die');
    expect(words).toContain('Sam took this die from the Source with Mana Steal. It gives one blue mana');
    expect(await told(document.querySelector('.dice [data-key="die-0"]'))).toContain('Sam took it with Mana Steal. It stays with Sam until used.');
  });

  it('used to pay, it shows as used until the turn ends; Undo and a reload keep up with it', async () => {
    await open(game({ hand: ['stamina', 'march', 'rage'] }));
    half(0, 'strong');
    click('.paypop button', 'Stolen die');
    expect(says(mine())).toBe('blue Used');
    expect(says(beside(0))).toBe('blue Used');
    expect(mine()!.classList.contains('spent')).toBe(true);
    expect(left()).toBe('1 left');
    expect(await told(mine())).toContain('Used this turn. When the turn ends it is rolled again and goes back to the Source.');
    expect(await told(document.querySelector('.dice [data-key="die-0"]'))).toContain('It has been used');
    await load();
    expect(says(mine())).toBe('blue Used');
    document.getElementById('undo')!.click();
    expect(says(mine())).toBe('blue Stolen');
    expect(says(beside(0))).toBe('blue Stolen');
    await load();
    expect(says(mine())).toBe('blue Stolen');
  });

  it('used, it stays in sight as used after Finish actions, through a reload and Undo, until play passes', async () => {
    await open(game({ hand: ['stamina', 'march', 'rage'] }));
    half(0, 'strong');
    click('.paypop button', 'Stolen die');
    for (let again = 0; again < 2; again++) {
      click('[data-act]', 'Finish actions');
      endAnyway();
      expect(says(mine())).toBe('blue Used');
      expect(says(beside(0))).toBe('blue Used');
      expect(await told(document.querySelector('.dice [data-key="die-0"]'))).toContain('Sam took it with Mana Steal. It has been used');
      await load();
      expect(says(mine())).toBe('blue Used');
      if (!again) { document.getElementById('undo')!.click(); expect(says(mine())).toBe('blue Used'); }
    }
    click('[data-act]', 'End turn');
    document.getElementById('ready')?.click();
    expect(beside(0)).toBeNull();
    expect(mine()).toBeNull();
    expect(await told(document.querySelector('.dice [data-key="die-0"]'))).not.toContain('Mana Steal');
  });

  it('while a card paid with it still asks something it is in use, and comes back when that is closed', async () => {
    await open(game({ hand: ['crystallize', 'march'] }));
    half(0, 'strong');
    // (Crystallize asks more than this: the panel asks both.)
    click('.cardpanel .opt', 'Pay the stolen die');
    expect(panel()).not.toBeNull();
    expect(says(mine())).toBe('blue In use');
    expect(says(beside(0))).toBe('blue In use');
    expect(left()).toBe('1 left');
    expect(document.querySelector('.dice [data-held]')).toBeNull();
    expect(await told(mine())).toContain('In use for Crystallize, whose choices are still open.');
    cancel();
    expect(says(mine())).toBe('blue Stolen');
  });

  it('is there turn after turn until it is used, then goes with the end of that turn', async () => {
    // Whoever plays meanwhile does nothing but end their turn.
    const until = (s: GameState, id: number): GameState => {
      for (let n = 0; n < 40 && currentPlayerId(s) !== id; n++) {
        const legal = legalActions(s);
        s = applyAction(s, legal.find((a) => a.type === 'endTurn') ?? legal.find((a) => a.type === 'rest') ?? legal[0]).state;
      }
      return s;
    };
    const turnAfter = (s: GameState): GameState => until(until(s, 1), 0);
    let s = turnAfter(game({ hand: ['stamina', 'march', 'march', 'march', 'march'] }));
    expect(s.round).toBe(1);
    await open(s);
    expect(says(mine())).toBe('blue Stolen');
    s = structuredClone(s);
    s.players[0].hand = ['stamina', 'march', 'march'];
    const pays = (a: Action) => a.type === 'playCard' && a.ops.some((o) => o.op === 'pay' && o.payment.from === 'stolen');
    s = turnAfter(applyAction(s, legalActions(s).find(pays)!).state);
    await open(s);
    expect(mine()).toBeNull();
    expect(beside(0)).toBeNull();
    expect(s.source[0].takenBy).toBeNull();
  });

  it("a rival's stands beside their name, on anyone's turn, and never among the mana of the hand on screen", async () => {
    await open(game({ thief: 1, rival: 'ai' }));
    expect(mine()).toBeNull();
    expect(says(beside(1))).toBe('blue Stolen');
    expect(beside(0)).toBeNull();
    expect(await told(beside(1))).toContain('Bo took this die from the Source with Mana Steal.');
    expect(await told(document.querySelector('.dice [data-key="die-0"]'))).toContain('It stays with Bo until used.');
    // One's own stays in sight while a rival plays.
    await open(game({ rival: 'ai', turn: 1 }));
    expect(says(mine())).toBe('blue Stolen');
  });

  it('is in sight with the hand folded and the hero folded', async () => {
    localStorage.setItem('mw-folded', JSON.stringify(['hero-0', 'hero-1']));
    await open(game());
    document.querySelector<HTMLElement>('[data-handfold]')!.click();
    expect(document.querySelector('[data-handfold]')!.getAttribute('aria-expanded')).toBe('false');
    expect(says(mine())).toBe('blue Stolen');
    expect(says(beside(0))).toBe('blue Stolen');
  });

  it('whatever a card asks after it, the die counts as in use as soon as it is chosen, and only then', () => {
    let seen = 0;
    for (const hand of [['crystallize'], ['magic-talent'], ['stamina'], ['improvisation']]) {
      const s = game({ hand });
      for (const a of legalActions(s)) {
        if (a.type !== 'playCard') continue;
        const path = decisionPath(a, s);
        const uses = applyAction(s, a, true).state.players[0].stolenUsed;
        expect(!!heldDice(a, path, s).stolen, `${hand}: ${path.join(' > ')}`).toBe(uses);
        if (uses) { seen++; expect(heldDice(a, [], s).stolen).toBeUndefined(); }
      }
    }
    expect(seen).toBeGreaterThan(3);
  });
});
