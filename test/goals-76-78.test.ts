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

  it('G78: the hero pictures open nothing on pointing; the ⓘ opens who the hero is, and follows a change of hero', async () => {
    await import('../src/ui/main');
    const row = document.querySelector<HTMLElement>('#rows .row')!;
    row.querySelector('.fig')!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')).toBeNull();
    expect(row.querySelector('.fig')!.hasAttribute('data-tip')).toBe(false);
    row.querySelector<HTMLElement>('[data-heroinfo]')!.click();
    const about = () => document.querySelector('#rows .heroabout');
    expect(about()!.textContent).toContain('Arythea');
    const sel = row.querySelector<HTMLSelectElement>('select.hero')!;
    sel.value = 'Krang';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(about()!.textContent).toContain('Krang');
    document.querySelector<HTMLElement>('#rows [data-heroinfo]')!.click();
    expect(about()).toBeNull();
  });
});
