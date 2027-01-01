// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMY, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState, type Player } from '../src/engine';
import { comes } from '../src/ui/lockwarn';

// "Can you make the undo lock icon brighter so it's more noticeable? Also provide a warning panel as soon as you click
// any option that cannot be undone. Allow the player to disable that warning in the future." (Sam, 2026-12-30)

const far = (a: { q: number; r: number }, b: { q: number; r: number }) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
function turn(tweak: (p: Player, s: GameState) => void = () => undefined): GameState {
  let s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bo', hero: 'Tovak', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.time = 'day';
  s.turnIndex = s.turnOrder.indexOf(0);
  Object.assign(s.players[0], { hand: ['march', 'stamina', 'rage'], deck: Array(8).fill('march'), discard: [], units: [], skills: [], cardsUsed: 1, actionsTaken: 1, movePoints: 0, influencePoints: 0, crystals: { red: 3, blue: 3, green: 3, white: 3 } });
  Object.assign(s.players[1], { q: 0, r: -2 });
  // (Nothing face down near the hero but what a test puts there.)
  for (const h of Object.values(s.hexes)) for (const g of h.garrison ?? []) g.revealed = true;
  tweak(s.players[0], s);
  return s;
}
const here = (p: Player, s: GameState) => s.hexes[`${p.q},${p.r}`];
const den = (more: (p: Player, s: GameState) => void = () => undefined) => turn((p, s) => { Object.assign(here(p, s), { site: 'den', garrison: [{ enemyId: 'gargoyle', revealed: false }] }); more(p, s); });
/** A keep whose garrison is face down, two steps from the hero: the step towards it shows who holds it. */
const keep = (move: number, away = 2) => turn((p, s) => {
  const free = Object.values(s.hexes).filter((h) => !h.site && !h.enemy && !['lake', 'mountain'].includes(h.terrain));
  const k = free.find((h) => far(h, p) === away)!;
  for (const h of free) h.terrain = 'plains';
  Object.assign(k, { site: 'keep', garrison: [{ enemyId: s.enemyPiles.keep.draw[0], revealed: false }] });
  p.movePoints = move;
});

async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await again();
}
async function again(): Promise<void> {
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const click = (el: Element | null | undefined, more: MouseEventInit = {}) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...more })); };
const key = (k: string, on: Element = document.body) => on.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const act = (re: RegExp) => [...document.querySelectorAll('[data-act]')].find((b) => re.test(b.textContent ?? ''));
const warning = () => document.querySelector<HTMLElement>('[data-lockwarn]');
const brings = () => [...warning()!.querySelectorAll('.ptips li')].map((x) => x.textContent!);
const what = () => warning()!.querySelector('.phead2 small')!.textContent!;
const back = () => warning()!.querySelector('[data-lockback]');
const go = () => warning()!.querySelector('[data-lockgo]');
const box = () => warning()!.querySelector<HTMLInputElement>('[data-lockoff]')!;
const toggle = () => document.getElementById('lockwarn')!;
const half = (card: string, side: 'basic' | 'strong' = 'basic') => document.querySelector(`.hand .card[data-cardid="${card}"] .zone.${side}`);

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  vi.useFakeTimers();
  vi.resetModules();
  localStorage.clear();
  // (As a new player has it: test/setup.ts.)
  localStorage.removeItem('mw-lockwarn');
});

describe('a click that cannot be undone', () => {
  it('is asked about before anything happens; Go back changes nothing', async () => {
    await show(den());
    const was = saved();
    click(act(/Enter the den/));
    expect(what()).toBe('Enter the den');
    expect(brings()).toEqual(['The enemy in the monster den is turned up, and the fight begins']);
    expect(saved()).toEqual(was);
    click(back());
    expect(warning()).toBeNull();
    expect(saved()).toEqual(was);
    // Asked afresh the next time, and then it is done.
    click(act(/Enter the den/));
    click(go());
    expect(warning()).toBeNull();
    expect(saved().combat?.enemies[0].enemyId).toBe('gargoyle');
  });

  it('does what it always did: nothing of the warning is in the game', async () => {
    const s = den();
    await show(s);
    click(act(/Enter the den/));
    click(go());
    expect(saved()).toEqual(JSON.parse(JSON.stringify(applyAction(s, { type: 'enterSite' }).state)));
  });

  it('never names what is still hidden', async () => {
    await show(den());
    click(act(/Enter the den/));
    expect(warning()!.textContent).not.toMatch(/gargoyle/i);
  });

  it('what can be undone goes through at once', async () => {
    await show(turn((p, s) => { Object.assign(here(p, s), { site: 'den', garrison: [{ enemyId: 'gargoyle', revealed: true }] }); }));
    click(half('march'));
    expect(warning()).toBeNull();
    expect(saved().players[0].movePoints).toBe(2);
    click(act(/Enter the den/));
    expect(warning()).toBeNull();
    expect(saved().combat).not.toBeNull();
  });

  it('the plain end of the turn is not asked about', async () => {
    await show(turn((p) => { p.diceUsed = 1; }));
    click(act(/Finish actions/));
    expect(warning()).toBeNull();
    click(act(/End turn/));
    expect(warning()).toBeNull();
    expect(currentPlayerId(saved())).toBe(1);
  });

  it('Esc goes back, and Enter from anywhere else does nothing', async () => {
    await show(den());
    click(act(/Enter the den/));
    key('Enter');
    expect(warning()).not.toBeNull();
    expect(saved().combat).toBeNull();
    key('Escape');
    expect(warning()).toBeNull();
    expect(saved().combat).toBeNull();
  });

  it('the second click of a double click answers nothing, a slow one included', async () => {
    await show(den());
    const spot = { detail: 1, clientX: 500, clientY: 500 };
    click(act(/Enter the den/), spot);
    for (const b of [go(), back()]) click(b, { ...spot, detail: 2 });
    vi.advanceTimersByTime(700);
    click(go(), { ...spot, detail: 2 });
    expect(warning()).not.toBeNull();
    expect(saved().combat).toBeNull();
    vi.advanceTimersByTime(400);
    click(go(), spot);
    expect(saved().combat).not.toBeNull();
  });
});

describe('every way there is to click', () => {
  it('a half of a card, and the last button of its panel', async () => {
    await show(turn((p) => { p.hand = ['tranquility', 'wound', 'march']; }));
    click(half('tranquility'));
    // Healing can be undone and drawing cannot: only the one chosen asks.
    const pick = (re: RegExp) => click([...document.querySelectorAll('.cardpanel .opt')].find((b) => re.test(b.textContent!)));
    pick(/draw a card/i);
    expect(warning()).toBeNull();
    click(document.querySelector('[data-panelgo]'));
    expect(what()).toMatch(/^Tranquility: draw a card/);
    expect(brings()).toEqual(['You draw a card']);
    // Going back leaves the panel as it was answered.
    click(back());
    expect(document.querySelector('.cardpanel .opt.on')!.textContent).toMatch(/draw a card/i);
    pick(/heal 1/i);
    click(document.querySelector('[data-panelgo]'));
    expect(warning()).toBeNull();
    expect(saved().players[0].hand).toEqual(['march']);
  });

  it('a step on the map, and a walk of several: asked once, at the start', async () => {
    await show(keep(8, 3));
    const s = saved();
    const k = Object.values(s.hexes).find((h) => h.site === 'keep' && h.garrison?.some((g) => !g.revealed))!;
    const goal = [...document.querySelectorAll('[data-walk]')].find((x) => { const [q, r] = x.getAttribute('data-walk')!.split(',').map(Number); return far({ q, r }, k) === 1; });
    click(goal);
    expect(brings()).toEqual(['You see who defends the keep']);
    expect(saved().players[0]).toMatchObject({ q: s.players[0].q, r: s.players[0].r });
    click(go());
    await vi.advanceTimersByTimeAsync(4000);
    expect(warning()).toBeNull();
    const [q, r] = goal!.getAttribute('data-walk')!.split(',').map(Number);
    expect(saved().players[0]).toMatchObject({ q, r });
  });

  it('a tactic, once the choice passes to somebody else', async () => {
    const s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bo', hero: 'Tovak', controller: 'human' }] });
    await show(s);
    click(document.querySelector('.tacticpick, .turnbox [data-act]'));
    expect(brings()).toEqual([expect.stringMatching(/^It is (?:Sam|Bo)'s turn to choose a tactic then$/)]);
    click(go());
    expect(saved().players.filter((p) => p.tactic !== null)).toHaveLength(1);
  });

  it('buying a card, plundering and the dice: each says what it brings', () => {
    const s = turn((p, x) => { Object.assign(here(p, x), { site: 'village' }); p.influencePoints = 20; });
    const say = (st: GameState, a: Action) => comes(st, a, applyAction(st, a, true).state);
    expect(say(s, { type: 'plunder' } as Action)).toEqual(['You draw 2 cards']);
    const m = turn((p) => { p.tactic = 1; });
    expect(say(m, { type: 'manaSearch', dice: [0, 1] } as Action)).toEqual(['The 2 dice you picked are rolled again']);
  });
});

describe('one question for one click', () => {
  it('the warning of Move left over says it too, and nothing more is asked', async () => {
    // Fame for a new Level: finishing the actions draws the Skills to choose from.
    await show(turn((p) => { p.movePoints = 2; p.fame = 2; p.level = 1; p.rewards = []; Object.assign(p, { fame: 3 }); }));
    click(act(/Level up|Finish actions/));
    expect(warning()).toBeNull();
    const left = document.querySelector<HTMLElement>('[data-leftover]')!;
    expect(left.querySelector('.psum')!.textContent).toMatch(/Cannot be undone\. 2 Skills are drawn for you to choose from/);
    click(left.querySelector('[data-leaveanyway]'));
    expect(warning()).toBeNull();
    expect(saved().endOfTurn).not.toBeNull();
  });

  it('a new Level with nothing left over is asked about by itself', async () => {
    await show(turn((p) => { p.fame = 3; p.level = 1; p.diceUsed = 1; }));
    click(act(/Level up|Finish actions/));
    expect(brings()).toEqual(['2 Skills are drawn for you to choose from']);
  });

  it('exploring is asked about in the pop-up of the tile, and nowhere else', async () => {
    await show(turn((p, s) => { p.movePoints = 9; for (const h of Object.values(s.hexes)) if (!['lake', 'mountain'].includes(h.terrain)) h.terrain = 'plains'; }));
    let s = saved();
    // Walk to where a tile can be laid.
    for (let i = 0; i < 6 && !legalActions(s).some((a) => a.type === 'explore'); i++) s = applyAction(s, legalActions(s).filter((a) => a.type === 'move').sort((a, b) => (a as { r: number }).r - (b as { r: number }).r)[0]).state;
    await show({ ...s, players: s.players.map((p) => (p.id === 0 ? { ...p, movePoints: 5 } : p)) });
    click(document.querySelector('#map [data-tile][data-beside]'));
    expect(document.querySelector('.tileask')!.textContent).toMatch(/cannot be undone/);
    click(document.querySelector('[data-explore-go]'));
    expect(warning()).toBeNull();
    expect(saved().tileStack.length).toBe(s.tileStack.length - 1);
  });
});

describe('switching it off and on', () => {
  it('from the warning itself, for good, and on again from the top of the screen', async () => {
    await show(den());
    expect(toggle().textContent).toMatch(/Warnings: on/);
    click(act(/Enter the den/));
    box().checked = true;
    box().dispatchEvent(new Event('change', { bubbles: true }));
    click(back());
    expect(toggle().textContent).toMatch(/Warnings: off/);
    // A reload remembers it.
    await again();
    expect(toggle().textContent).toMatch(/Warnings: off/);
    click(toggle());
    expect(toggle().textContent).toMatch(/Warnings: on/);
    click(act(/Enter the den/));
    expect(box().checked).toBe(false);
    click(back());
    click(toggle());
    click(act(/Enter the den/));
    expect(warning()).toBeNull();
    expect(saved().combat).not.toBeNull();
  });

  it('leaves the warning of Move left over, and the padlocks, as they are', async () => {
    localStorage.setItem('mw-lockwarn', 'off');
    await show(den((p) => { p.movePoints = 3; }));
    expect(act(/Enter the den/)!.querySelector('.lock')).not.toBeNull();
    click(act(/Finish actions/));
    expect(document.querySelector('[data-leftover]')).not.toBeNull();
  });
});

/** The same game as far as anybody can see, with everything that lies face down in another order, and other luck. */
function reshuffled(s: GameState, roll: (k: number) => number): GameState {
  const o = structuredClone(s);
  const mix = <T>(list: T[]): void => { for (let i = list.length - 1; i > 0; i--) { const j = roll(i + 1); [list[i], list[j]] = [list[j], list[i]]; } };
  o.rngState = (o.rngState + 1 + roll(100000)) >>> 0;
  for (const h of Object.values(o.hexes)) for (const g of h.garrison ?? []) if (!g.revealed) { const pile = o.enemyPiles[ENEMY[g.enemyId].group].draw; if (pile.length) { const i = roll(pile.length); [g.enemyId, pile[i]] = [pile[i], g.enemyId]; } }
  Object.values(o.enemyPiles).forEach((x) => mix(x.draw));
  Object.values(o.decks).forEach((x) => mix(x));
  o.players.forEach((p) => { mix(p.deck); mix(p.skillDeck); });
  return o;
}

describe('what it says, in games played at random', () => {
  it('there is always something to say, and it is the same whatever lies face down', () => {
    let asked = 0;
    const wrong = new Set<string>();
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      let s = createGame({ seed, players: [{ name: 'A', hero: 'Tovak', controller: 'human' }, { name: 'B', hero: 'Arythea', controller: 'human' }] });
      let n = seed * 7919;
      const roll = (k: number) => { n = (n * 1103515245 + 12345) % 2147483648; return n % k; };
      for (let step = 0; step < 500 && s.phase !== 'gameOver'; step++) {
        const legal = legalActions(s);
        const a = legal[roll(legal.length)];
        const r = applyAction(s, a, true);
        const ends = a.type === 'finishTurn' || a.type === 'forfeit' || a.type === 'endTurn';
        if (r.irreversible && !r.known && !(ends && (a.type !== 'endTurn' || !r.state.endOfTurn || r.state.endOfTurn.owed || currentPlayerId(r.state) !== currentPlayerId(s)))) {
          const words = comes(s, a, r.state);
          const other = reshuffled(s, roll);
          const again = comes(other, a, applyAction(other, a, true).state);
          if (!words.length || /undefined|null|NaN|\[object/.test(words.join(' ')) || again.join('|') !== words.join('|')) wrong.add(`${JSON.stringify(a)}: ${words.join('|')} / ${again.join('|')}`);
          asked++;
          kinds.add(a.type);
        }
        s = r.state;
      }
    }
    expect([...wrong]).toEqual([]);
    expect(asked).toBeGreaterThan(100);
    expect(kinds.size).toBeGreaterThan(5);
  }, 60000);
});
