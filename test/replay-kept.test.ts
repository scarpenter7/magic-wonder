// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Hub } from './fakeclaude';
import { diff, patch } from '../src/ui/delta';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const replays = () => [...document.querySelectorAll<HTMLButtonElement>('[data-replay]')].map((b) => ({ on: !b.disabled, title: b.title }));

/** Plays at this screen until each hero has finished a turn: Sam (human) moves or ends at once, Ann is the AI. */
async function playSome(enough = 2): Promise<void> {
  for (let i = 0; i < 600; i++) {
    await vi.advanceTimersByTimeAsync(400);
    const ready = document.getElementById('ready');
    if (ready) { click(ready); continue; }
    if (replays().filter((r) => r.on).length >= enough) return;
    // The panel of a card that asks something: its first open answer to each question, then its last button.
    const next = document.querySelector<HTMLElement>('.cardpanel [data-panelgo]') ?? document.querySelector<HTMLElement>('.cardpanel .pstep.now .opt:not(.ahead)');
    if (next) { click(next); continue; }
    const b = [...document.querySelectorAll<HTMLElement>('[data-act]')];
    const pick = b.find((x) => /^Tactic/.test(x.textContent ?? '') || x.classList.contains('tacticpick')) ?? b.find((x) => /^Move/.test((x.textContent ?? '').trim())) ?? b.find((x) => /End turn|Finish actions|Level up|Claim your/.test(x.textContent ?? ''));
    if (pick) { click(pick); continue; }
    // A card's choices are open (how to pay, say): take the first, or clicking the card again would only close them.
    if (document.querySelector('.choices') && b[0]) { click(b[0]); continue; }
    const z = document.querySelector('.hand .zone.basic:not(.none)');
    if (z) { click(z); continue; }
    // Nothing above can be done (a hand with no Move, say): any action on offer, opening a menu such as Rest if need be.
    const any = b[0] ?? document.querySelector<HTMLElement>('button.branch');
    if (any) click(any);
  }
}

describe('G64: Replay after a reload', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    delete (globalThis as { claude?: unknown }).claude;
  });

  it('keeps a state as its difference from another, and gets it back whole', () => {
    const a = { x: 1, list: [1, 2, { y: 3 }], gone: true, deep: { k: [5, 6] } };
    const b = { x: 2, list: [1, 2, { y: 4 }, 9], deep: { k: [5] }, new: 'n' };
    expect(patch(a, diff(a, b))).toEqual(b);
    expect(patch(b, diff(b, a))).toEqual(a);
    expect(diff(a, structuredClone(a))).toBeNull();
    expect(a.list.length).toBe(3);
  });

  it('replays each hero\'s last turn after a reload, and after continuing from the saved games, exactly as played', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'ai' }], 9, 4);
    await playSome();
    expect(replays().map((r) => r.on)).toEqual([true, true]);
    const kept = JSON.parse(localStorage.getItem('mw-save')!);
    // The turns are kept small: each start as what differs from the game as it stands.
    expect(kept.turns.length).toBeGreaterThanOrEqual(2);
    for (const k of kept.turns) { expect(k.start).toBeUndefined(); expect(JSON.stringify(k).length).toBeLessThan(JSON.stringify(kept.state).length / 3); }
    // Played again from its start, each turn ends where the game really went next.
    const { applyAction, upgrade } = await import('../src/engine');
    const { canon } = await import('../src/net/protocol');
    const ends = kept.turns.filter((k: { open?: boolean }) => !k.open).map((k: { from: never; steps: { action: never }[] }) => {
      let s = upgrade(patch(kept.state, k.from));
      for (const x of k.steps) s = applyAction(s, x.action, true).state;
      return canon(s);
    });
    const starts = kept.turns.map((k: { from: never }) => canon(upgrade(patch(kept.state, k.from))));
    expect(ends.every((e: string) => e === canon(upgrade(kept.state)) || starts.includes(e))).toBe(true);
    // Reload.
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await import('../src/ui/main');
    if (document.getElementById('ready')) click(document.getElementById('ready'));
    expect(replays().map((r) => r.on)).toEqual([true, true]);
    // Watching it walks every step and comes back to the game as it is.
    click(document.querySelector('[data-replay="1"]'));
    expect(document.querySelector('.replaybar')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(60000);
    const step = document.querySelector('.replaybar')!.textContent!.match(/Step (\d+) of (\d+)/)!;
    expect(step[1]).toBe(step[2]);
    click(document.querySelector('[data-rp="stop"]'));
    expect(document.querySelector('.replaybar')).toBeNull();
    // From the first screen's list of saved games.
    click(document.getElementById('menu'));
    click(document.querySelector('[data-do="continue"]'));
    await vi.advanceTimersByTimeAsync(200);
    if (document.getElementById('ready')) click(document.getElementById('ready'));
    expect(replays().map((r) => r.on)).toEqual([true, true]);
  }, 60000);

  it('says on the button when a turn was too large to keep', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], 9, 4);
    const kept = JSON.parse(localStorage.getItem('mw-save')!);
    localStorage.setItem('mw-save', JSON.stringify({ ...kept, turns: [], turnsLost: [1] }));
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await import('../src/ui/main');
    if (document.getElementById('ready')) click(document.getElementById('ready'));
    const ann = document.querySelector<HTMLButtonElement>('[data-replay="1"]')!;
    expect(ann.disabled).toBe(true);
    expect(ann.textContent).toContain('not kept');
    expect(ann.title).toContain('too large to keep');
    expect(document.querySelector<HTMLButtonElement>('[data-replay="0"]')!.textContent).not.toContain('not kept');
  });

  it('replays in an online game after the host reloads', async () => {
    const hub = new Hub();
    let page = hub.viewer({ id: 'u_owner', level: 'admin' });
    (globalThis as { claude?: unknown }).claude = page;
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(50);
    const pick = (el: Element | null, value: string) => { (el as HTMLSelectElement).value = value; el!.dispatchEvent(new Event('change', { bubbles: true })); };
    pick(document.querySelector('[data-row="1"] .ctl'), 'remote');
    // The quick AI, so the test does not wait on a long think when the machine is busy.
    pick(document.getElementById('strength'), '120');
    click(document.getElementById('start'));
    for (let i = 0; i < 50 && !document.getElementById('go'); i++) await vi.advanceTimersByTimeAsync(100);
    click(document.getElementById('go'));
    for (let i = 0; i < 50 && !document.querySelector('.turnbox'); i++) await vi.advanceTimersByTimeAsync(100);
    // One finished turn is enough to replay, and stopping there keeps the test short when the machine is busy.
    await playSome(1);
    const before = replays().map((r) => r.on);
    expect(before.some(Boolean)).toBe(true);
    hub.close(page);
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    page = hub.viewer({ id: 'u_owner', level: 'admin' });
    (globalThis as { claude?: unknown }).claude = page;
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(1500);
    expect(replays().map((r) => r.on)).toEqual(before);
    hub.close(page);
  }, 120000);
});
