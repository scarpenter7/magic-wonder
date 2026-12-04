// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hub } from './fakeclaude';

// Saved games: every game played at one screen has a slot of its own, kept in the shared page's store in the
// player's private corner (so it follows them to any device) and in the browser (so it is there at once, and when
// the store is away). Any of them can be exported to a file and imported again.

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const text = () => document.getElementById('app')!.textContent!;
const rows = () => [...document.querySelectorAll<HTMLElement>('#savelist [data-slot]')];
const button = (row: HTMLElement, what: string) => row.querySelector<HTMLElement>(`[data-do="${what}"]`)!;
const localSlots = () => Object.keys(localStorage).filter((k) => k.startsWith('mw-slot-'));
const two = (a: string, b: string, ai = false) => [{ name: 'Sam', hero: a, controller: 'human' as const }, { name: 'Bot', hero: b, controller: (ai ? 'ai' : 'human') as 'ai' | 'human' }];

/** A fresh page load, as `claude` would be there (or without it). */
async function load(claude?: Any) {
  vi.clearAllTimers();
  vi.resetModules();
  document.body.innerHTML = '<div id="app"></div>';
  if (claude) (globalThis as { claude?: unknown }).claude = claude; else delete (globalThis as { claude?: unknown }).claude;
  const ui = await import('../src/ui/main');
  await vi.advanceTimersByTimeAsync(50);
  return ui;
}

/** Leave the game on screen for the first screen. */
async function menu() {
  // Between human players a cover hides the screen until the next one is ready.
  if (!document.getElementById('menu')) click(document.getElementById('ready'));
  click(document.getElementById('menu'));
  await vi.advanceTimersByTimeAsync(2000);
}

describe('saved games', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });

  it('keeps every game in a slot of its own, newest first, and continues the one picked', async () => {
    const ui = await load();
    ui.startGame(two('Tovak', 'Goldyx'), 11, 4);
    await menu();
    vi.setSystemTime(Date.now() + 60_000);
    ui.startGame(two('Krang', 'Arythea'), 12, 6);
    await menu();
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('Krang');
    expect(rows()[0].textContent).toContain('Round 1 of 6');
    expect(rows()[1].textContent).toContain('Tovak');
    expect(rows()[1].textContent).toContain('Round 1 of 4');
    expect(text()).toContain('Saved in this browser only');
    click(button(rows()[1], 'continue'));
    await vi.advanceTimersByTimeAsync(0);
    click(document.getElementById('ready'));
    expect(document.querySelector('.round')!.textContent).toBe('Round 1 of 4');
    // Continuing makes it the game last played.
    await menu();
    expect(rows()[0].textContent).toContain('Tovak');
    // A reload on the first screen goes back into the game last on screen; the other is still in the list.
    await load();
    expect(document.getElementById('start')).toBeNull();
    await menu();
    expect(rows().length).toBe(2);
  });

  it('saves to the player\'s own corner of the shared page, so the game follows them to another device', async () => {
    const hub = new Hub();
    const ui = await load(hub.viewer({ id: 'u_sam', level: 'admin' }));
    ui.startGame(two('Norowas', 'Wolfhawk'), 21, 4);
    await menu();
    const summaries = [...hub.docs.keys()].filter((k) => k.startsWith('data/users/u_sam/mw/saves/'));
    const bodies = [...hub.docs.keys()].filter((k) => k.startsWith('data/users/u_sam/mw/bodies/'));
    expect(summaries.length).toBe(1);
    expect(bodies.length).toBe(1);
    expect(hub.errors).toEqual([]);
    const original = JSON.parse(localStorage.getItem('mw-save')!).state;
    expect(text()).not.toContain('in this browser only');

    // Another device: nothing in its browser.
    localStorage.clear();
    await load(hub.viewer({ id: 'u_sam', level: 'admin' }));
    expect(document.getElementById('start')).not.toBeNull();
    expect(rows().length).toBe(1);
    expect(rows()[0].textContent).toContain('Sam (Norowas)');
    click(button(rows()[0], 'continue'));
    await vi.advanceTimersByTimeAsync(50);
    click(document.getElementById('ready'));
    expect(JSON.parse(localStorage.getItem('mw-save')!).state).toEqual(original);

    // Someone else on the same page sees none of it.
    localStorage.clear();
    await load(hub.viewer({ id: 'u_ann', level: 'interact' }));
    expect(rows().length).toBe(0);
    expect(text()).not.toContain('Your saved games');
  });

  it('keeps games in the browser while the store is away, and sends them on once it is back', async () => {
    const hub = new Hub();
    const ui = await load(hub.viewer({ id: 'u_sam', level: 'admin', db: false }));
    ui.startGame(two('Braevalar', 'Krang'), 31, 4);
    await menu();
    expect(rows().length).toBe(1);
    expect([...hub.docs.keys()].some((k) => k.startsWith('data/users/'))).toBe(false);
    await load(hub.viewer({ id: 'u_sam', level: 'admin' }));
    await menu();
    await vi.advanceTimersByTimeAsync(3000);
    expect([...hub.docs.keys()].filter((k) => k.startsWith('data/users/u_sam/mw/saves/')).length).toBe(1);
  });

  it('a game deleted on one device is let go by another, not sent back', async () => {
    const hub = new Hub();
    const ui = await load(hub.viewer({ id: 'u_sam', level: 'admin' }));
    ui.startGame(two('Tovak', 'Goldyx'), 41, 4);
    await menu();
    const here = { ...localStorage };
    // The second device deletes it.
    localStorage.clear();
    await load(hub.viewer({ id: 'u_sam', level: 'admin' }));
    click(button(rows()[0], 'delete'));
    click(button(rows()[0], 'delete'));
    await vi.advanceTimersByTimeAsync(100);
    expect(rows().length).toBe(0);
    expect([...hub.docs.keys()].filter((k) => k.startsWith('data/users/u_sam/mw/bodies/'))).toEqual([]);
    // Back on the first device, whose browser still has it, minus the last game on screen.
    localStorage.clear();
    for (const [k, v] of Object.entries(here)) if (k !== 'mw-save') localStorage.setItem(k, v as string);
    await load(hub.viewer({ id: 'u_sam', level: 'admin' }));
    await vi.advanceTimersByTimeAsync(3000);
    expect(rows().length).toBe(0);
    expect(localSlots()).toEqual([]);
  });

  it('exports a game to a file and imports it again, as a game of its own', async () => {
    const hub = new Hub();
    const page = hub.viewer({ id: 'u_sam', level: 'admin' });
    const saved: { filename: string; data: string }[] = [];
    const downloads = { save: async (r: { filename: string; data: string }) => { saved.push(r); return { status: 'saved' }; } };
    const claude = { tab: page.tab, use: async (n: string) => (n === 'downloads' ? downloads : page.use(n)) };
    const ui = await load(claude);
    ui.startGame(two('Arythea', 'Tovak'), 51, 4);
    await menu();
    click(button(rows()[0], 'export'));
    await vi.advanceTimersByTimeAsync(50);
    expect(saved.length).toBe(1);
    expect(saved[0].filename).toMatch(/^Magic Wonder - Arythea vs Tovak - round 1 - \d{4}-\d\d-\d\d\.json$/);
    const file = JSON.parse(saved[0].data);
    expect(file.format).toBe('magic-wonder-save');
    expect(file.kept.state.players[0].hero).toBe('Arythea');

    const input = document.getElementById('importfile') as HTMLInputElement;
    Object.defineProperty(input, 'files', { configurable: true, value: [new File([saved[0].data], saved[0].filename, { type: 'application/json' })] });
    input.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(50);
    expect(document.getElementById('start')).toBeNull();
    await menu();
    expect(rows().length).toBe(2);
    expect(rows().every((r) => r.textContent!.includes('Arythea'))).toBe(true);

    // A file that is not a saved game is turned away with a word, and nothing changes.
    Object.defineProperty(input, 'files', { configurable: true, value: [new File(['{"hello":1}'], 'notes.json')] });
    input.dispatchEvent(new Event('change'));
    await vi.advanceTimersByTimeAsync(50);
    expect(document.getElementById('start')).not.toBeNull();
    expect(text()).toContain('notes.json is not a Magic Wonder saved game');
    expect(rows().length).toBe(2);
  });

  it('says so when a saved game cannot be continued by this version, instead of breaking', async () => {
    const meta = { id: 'gold1', created: 1, updated: 2, players: [{ name: 'Sam', hero: 'Tovak', ai: false }], round: 3, totalRounds: 6 };
    localStorage.setItem('mw-slot-gold1', JSON.stringify({ meta, kept: { v: 1, state: { players: [], phase: 'turns' } } }));
    await load();
    expect(rows().length).toBe(1);
    click(button(rows()[0], 'continue'));
    await vi.advanceTimersByTimeAsync(0);
    expect(document.getElementById('start')).not.toBeNull();
    expect(text()).toContain('saved by an older version of Magic Wonder and cannot be continued');
    // Deleting it still works.
    click(button(rows()[0], 'delete'));
    click(button(rows()[0], 'delete'));
    await vi.advanceTimersByTimeAsync(0);
    expect(rows().length).toBe(0);
  });
});
