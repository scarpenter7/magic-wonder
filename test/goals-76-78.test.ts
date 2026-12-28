// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

describe('G76 to G78: the first screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G77: says Mage Knight wherever a player sees the name, and keeps the fan-project line', async () => {
    await import('../src/ui/main');
    expect(document.querySelector('.setup h1')!.textContent).toBe('Mage Knight');
    expect(document.body.textContent).not.toMatch(/Magic Wonder/);
    expect(document.querySelector('.credits')!.textContent).toMatch(/unofficial fan project.*WizKids/i);
    expect(readFileSync('scripts/build.mjs', 'utf8')).toContain('<title>Mage Knight</title>');
    for (const file of ['main.ts', 'tutorial.ts', 'entries.ts', 'glossary.ts', 'encyclopedia.ts']) expect(readFileSync(`src/ui/${file}`, 'utf8'), file).not.toMatch(/Magic Wonder/);
  });

  it('G76: Play online folds to its heading and remembers how it was left; older saved games fold under one line', async () => {
    const now = Date.now();
    for (let i = 0; i < 3; i++) localStorage.setItem(`mw-slot-g${i}`, JSON.stringify({ meta: { id: `g${i}`, created: now - i, updated: now - i * 1000, players: [{ name: 'Sam', hero: 'Tovak', ai: false }], round: 1, totalRounds: 4 }, kept: {} }));
    await import('../src/ui/main');
    const online = document.querySelector<HTMLDetailsElement>('details.onlinebox')!;
    expect(online.open).toBe(false);
    expect(online.querySelector('summary')!.textContent).toBe('Play online');
    const kept = document.querySelectorAll('.savelist .keptgame');
    if (kept.length > 1) {
      expect(document.querySelector('.savelist > .keptgame')).not.toBeNull();
      expect(document.querySelector('.savelist details.moresaves summary')!.textContent).toBe(`${kept.length - 1} more saved games`);
    }
    online.open = true;
    online.dispatchEvent(new Event('toggle'));
    expect(localStorage.getItem('mw-onlineopen')).toBe('1');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/\.setup\.title \{ max-height: calc\(\(100vh - 36px\) \/ var\(--ts, 1\)\); overflow-y: auto;/);
  });

  it('G78: the hero pictures open nothing on pointing; the ⓘ opens who the row\'s hero is, whoever that is now', async () => {
    await import('../src/ui/main');
    const row = document.querySelector<HTMLElement>('#rows .row')!;
    row.querySelector('.fig')!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')).toBeNull();
    expect(row.querySelector('.fig')!.hasAttribute('data-tip')).toBe(false);
    row.querySelector<HTMLElement>('[data-heroinfo]')!.click();
    const about = () => document.querySelector('#heroview h2');
    expect(about()!.textContent).toBe('Arythea');
    document.querySelector<HTMLElement>('[data-hv-close]')!.click();
    expect(about()).toBeNull();
    const sel = row.querySelector<HTMLSelectElement>('select.hero')!;
    sel.value = 'Krang';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector<HTMLElement>('#rows [data-heroinfo]')!.click();
    expect(about()!.textContent).toBe('Krang');
  });
});

describe('G79: the end of the Round announced', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('shows a lasting band, marks each hero\'s last turn, and words the banner and End turn', async () => {
    const { Game, createGame, currentPlayerId } = await import('../src/engine');
    const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Krang', controller: 'human' }], totalRounds: 4 }));
    while (g.state.phase === 'tactics') g.act(g.legal()[0]);
    const s = structuredClone(g.state);
    const now = currentPlayerId(s)!;
    const order = s.turnOrder;
    const by = order[(order.indexOf(now) + order.length - 1) % order.length];
    s.endAnnouncedBy = by;
    s.finalTurnsLeft = 2;
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
    const ui = await import('../src/ui/main');
    document.getElementById('ready')?.click();
    const band = document.querySelector('.mapwrap .roundband')!;
    expect(band.textContent).toContain(`Round ${s.round} ends: one last turn each`);
    expect(band.textContent).toContain(`announced by ${s.players[by].name}`);
    const tag = (id: number) => [...document.querySelectorAll('.player')].find((el) => el.querySelector('.pname')!.textContent!.includes(s.players[id].name))!.querySelector('.lasttag')!.textContent;
    expect(tag(by)).toContain('Announced the end');
    expect(tag(now)).toContain('Last turn (now)');
    const third = order.find((id) => id !== now && id !== by)!;
    expect(tag(third)).toContain('Last turn');
    expect(document.getElementById('yourturn')!.textContent).toMatch(/last turn this Round/);
    expect(ui.lastTurns(s)).toEqual({ by, left: [now, third], done: [] });
    // Play a card: on a last turn nothing is discarded before the draw (the decks are shuffled next), so the one
    // button left is End turn itself, and it says it is the last turn.
    document.querySelector<HTMLElement>('.hand .card .sidetab')!.click();
    document.querySelector<HTMLElement>('.hand .sidemenu button')?.click();
    const acts = [...document.querySelectorAll<HTMLElement>('.turnbox [data-act]')];
    expect(acts.find((b) => /Finish actions/.test(b.textContent ?? ''))).toBeUndefined();
    const end = acts.find((b) => /End your last turn/.test(b.textContent ?? ''));
    expect(end).toBeDefined();
  });
});
