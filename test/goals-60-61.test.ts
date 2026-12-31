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

  it('only light up on pointing, and ask how to pay when the strong half is clicked', async () => {
    await open();
    // Nothing on any half, not even its name (Sam, 2026-12-28): no chips to pay with.
    expect(document.querySelectorAll('.hand .paychip, .hand .zone .chips').length).toBe(0);
    for (const z of document.querySelectorAll('.hand .zone:not(.none)')) expect(z.textContent).toBe('');
    // March: a green crystal, or the gold die standing in for green by day.
    click(card('march').querySelector('.zone.strong'));
    const menu = document.querySelector('.paypop')!;
    expect(card('march').classList.contains('menu')).toBe(true);
    expect([...menu.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Gold die (as green, by day)', 'Green crystal (you have 1)']);
    // And what it brings, after an arrow, with its icon (Sam, 2026-12-31).
    const brings = menu.querySelector('.paygets')!;
    expect(brings.textContent!.replace(/\u2060/g, '').trim()).toBe('→ get Move 4');
    expect(brings.querySelectorAll('.ic').length).toBe(1);
    // One prompt at a time: the Sideways tab puts it away.
    click(card('rage').querySelector('.sidetab'));
    expect(document.querySelector('.paypop')).toBeNull();
    expect(document.querySelector('.sidemenu')).not.toBeNull();
    const uses = [...document.querySelectorAll('.sidemenu button')];
    expect(uses.map((b) => b.textContent!.replace(/\u2060/g, '').trim())).toEqual(['Move 1', 'Influence 1']);
    expect(document.querySelector('.sidemenu .ask')!.textContent).toBe('Sideways → get');
    expect(uses.every((b) => b.querySelectorAll('.ic').length === 1)).toBe(true);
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

  it('needs no button: the game saves itself, and the top bar has only Menu (Sam, 2026-12-28)', async () => {
    await open();
    expect(localStorage.getItem('mw-save')).not.toBeNull();
    const buttons = [...document.querySelectorAll('.topbar button')].map((b) => b.textContent!.trim());
    expect(buttons).toContain('Menu');
    expect(buttons.filter((b) => /save|export|import/i.test(b))).toEqual([]);
    click(document.getElementById('menu'));
    expect([...document.querySelectorAll('.setup button')].map((b) => b.textContent!.trim()).filter((b) => /save|export|import/i.test(b))).toEqual([]);
    expect([...document.querySelectorAll('#savelist [data-slot] button')].map((b) => b.textContent)).toEqual(['Continue', 'Delete']);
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
