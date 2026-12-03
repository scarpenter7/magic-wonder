// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const start = async (set = 'midjourney') => {
  localStorage.setItem('mw-visuals', set);
  const ui = await import('../src/ui/main');
  ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }], 33, 2);
  // On to Sam's turn: a tactic chosen, the AI's own turn played out.
  for (let i = 0; i < 60 && !document.querySelector('.tray .res .poolbox .lbl[data-kw="token"]'); i++) {
    const tactic = [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => /^Tactic|Early Bird|Rethink|Mana Steal|Planning|Great Start|Right Moment/.test(b.textContent!) || b.classList.contains('tacticpick'));
    if (tactic) click(tactic); else vi.advanceTimersByTime(800);
    document.getElementById('ready') && click(document.getElementById('ready'));
  }
  return ui;
};

describe('G37 to G39', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G37: Mana, Crystals and the Source dice above the hand form one group of large gems with bold counts', async () => {
    await start();
    const boxes = [...document.querySelectorAll('.tray .res .poolbox')];
    expect(boxes.map((b) => b.querySelector('.lbl')!.textContent)).toEqual(['Mana', 'Crystals', 'Source']);
    // Tovak starts with a crystal or none; either way any gem shown is large and its count bold.
    for (const gem of document.querySelectorAll('.tray .res .poolbox .mana')) {
      expect(gem.querySelector('svg')!.getAttribute('width')).toBe('30');
      expect(gem.querySelector('b')).not.toBeNull();
    }
    expect(document.querySelector('.tray .res .dice svg')!.getAttribute('width')).toBe('30');
  });

  for (const set of ['midjourney', 'drawn']) {
    it(`G38: a site's guards stand as large as a roaming monster's token, at the top of the space (${set})`, async () => {
      await start(set);
      const tokens = [...document.querySelectorAll<SVGGElement>('#map [data-key^="tok-"]')];
      expect(tokens.length).toBeGreaterThan(0);
      // The token's size: every token is drawn at scale r / 10.
      const radius = (t: Element) => t.innerHTML.match(/scale\(([\d.]+)\)/)?.[1];
      const y = (t: Element) => Number(t.getAttribute('transform')!.match(/translate\([-\d.]+ ([-\d.]+)\)/)![1]);
      const onSite = tokens.filter((t) => y(t) < 0);
      const roaming = tokens.filter((t) => y(t) === 3);
      expect(onSite.length).toBeGreaterThan(0);
      expect(roaming.length).toBeGreaterThan(0);
      expect(onSite.every((t) => y(t) === (set === 'drawn' ? -22 : -17))).toBe(true);
      expect(new Set(tokens.map(radius))).toEqual(new Set(['1.3']));
      // Still explained when pointed at.
      onSite[0].dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
      expect(document.getElementById('tip')!.textContent!.length).toBeGreaterThan(10);
    });
  }

  it('G39: each hero folds to one line and opens again by itself, remembered in this browser', async () => {
    await start();
    const hero = (id: number) => document.querySelector(`[data-key="player-${id}"]`)!;
    click(document.querySelector('[data-pfold="1"]'));
    expect(hero(1).classList.contains('pclosed')).toBe(true);
    expect(hero(0).classList.contains('pclosed')).toBe(false);
    // Folded, it still shows who it is, Fame and Level, and the Hand, Draw and Discard counts.
    expect(hero(1).querySelector('.hname')!.textContent).toBe('Bot');
    expect(hero(1).textContent).toMatch(/Hand\s*\d/);
    expect(JSON.parse(localStorage.getItem('mw-folded')!)).toContain('hero-1');
    // After a reload too.
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    await start();
    expect(hero(1).classList.contains('pclosed')).toBe(true);
    click(document.querySelector('[data-pfold="1"]'));
    expect(hero(1).classList.contains('pclosed')).toBe(false);
  });
});
