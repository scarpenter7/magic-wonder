// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';
import { readFileSync } from 'node:fs';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const card = (id: string) => document.querySelector(`.hand .card[data-cardid="${id}"]`)!;

async function open(arrange?: (s: GameState, pid: number) => void): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic !== 2 && a.tactic !== 3) ?? g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  s.players[pid].hand = ['march', 'improvisation', 'rage', 'stamina', 'promise'];
  s.players[pid].crystals.green = 1;
  s.time = 'day';
  s.source.forEach((d, i) => { d.color = (['gold', 'red', 'white'] as const)[i % 3]; d.takenBy = null; });
  arrange?.(s, pid);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('G60, G61: the halves of a card in hand', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('show a clean label on pointing, and ask how to pay when the strong half is clicked', async () => {
    await open();
    // Nothing but the label on any half: no chips to pay with.
    expect(document.querySelectorAll('.hand .paychip, .hand .zone .chips').length).toBe(0);
    for (const z of document.querySelectorAll('.hand .zone:not(.none)')) expect(z.textContent).toMatch(/^(Basic|Strong)$/);
    // March: a green crystal, or the gold die standing in for green by day.
    click(card('march').querySelector('.zone.strong'));
    const menu = document.querySelector('.paypop')!;
    expect(card('march').classList.contains('menu')).toBe(true);
    expect([...menu.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Gold die (as green, by day)', 'Green crystal (you have 1)']);
    // One prompt at a time: the Sideways tab puts it away.
    click(card('rage').querySelector('.sidetab'));
    expect(document.querySelector('.paypop')).toBeNull();
    expect(document.querySelector('.sidemenu')).not.toBeNull();
    // Escape too.
    click(card('march').querySelector('.zone.strong'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.paypop')).toBeNull();
  });

  it('say in one short line why a half cannot be played', async () => {
    await open((s) => { s.source.forEach((d) => { d.color = 'red'; }); });
    // No white mana anywhere: Promise's strong half says so, and nothing else.
    const strong = card('promise').querySelector('.zone.strong')!;
    expect(strong.classList.contains('none')).toBe(true);
    expect(card('promise').querySelector('.zinfo.for-strong')!.textContent).toBe('No white mana');
    click(strong);
    expect(document.querySelector('.paypop')).toBeNull();
  });

  it('keep the hints above the type label printed on the card', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    const story = readFileSync('src/ui/style-storybook.css', 'utf8');
    const zone = Number(css.match(/\.hand \.card \.zone \{ z-index: (\d+)/)![1]);
    const label = Number(story.match(/\.face \.ctype \{[^}]*z-index: (\d+)/)![1]);
    expect(zone).toBeGreaterThan(label);
  });
});

describe('Save in the game', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('is in the top bar, saves, says the game saves itself, and offers a file', async () => {
    await open();
    const save = document.getElementById('savegame')!;
    expect(save.closest('.topbar')).not.toBeNull();
    localStorage.removeItem('mw-save');
    click(save);
    expect(localStorage.getItem('mw-save')).not.toBeNull();
    const panel = document.querySelector('.savepanel')!;
    expect(panel.textContent).toContain('Saved');
    expect(panel.textContent).toContain('saves itself after every move');
    expect(document.getElementById('savefile')).not.toBeNull();
    click(document.querySelector('.topbar .round'));
    expect(document.querySelector('.savepanel')).toBeNull();
  });
});

describe('G63: the Midjourney set is the default look', () => {
  beforeEach(() => { vi.resetModules(); localStorage.clear(); document.body.innerHTML = '<div id="app"></div>'; });

  it('opens in Midjourney in a fresh browser, and a choice of Hand-drawn sticks across reloads', async () => {
    let t = await import('../src/ui/theme');
    expect(t.theme().id).toBe('midjourney');
    expect(t.THEMES[0].id).toBe('midjourney');
    t.setTheme('drawn');
    vi.resetModules();
    t = await import('../src/ui/theme');
    expect(t.theme().id).toBe('drawn');
    // A choice that no longer exists falls back to the default.
    localStorage.setItem('mw-visuals', 'gone');
    vi.resetModules();
    t = await import('../src/ui/theme');
    expect(t.theme().id).toBe('midjourney');
  });
});
