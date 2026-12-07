// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * What the sweep of the two sets found (Sam, 2026-12-06), kept from coming back. The Midjourney set is the one played
 * most, so the hand-drawn set is held to it: the same information, the same help, the same behaviour.
 */
describe('the hand-drawn set keeps up with the Midjourney set', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('a card\'s text box is what its lines are measured from, in every set', () => {
    // cardcut.ts fits the text by each line's place inside the box. Where the box was not their reference (only the
    // painted card's was), every hand-drawn card seemed too full and each effect was cut to one line.
    const shared = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(shared).toMatch(/^\.face \.cfx \{ position: relative; \}$/m);
    const cut = readFileSync('src/ui/cardcut.ts', 'utf8');
    expect(cut).toMatch(/offsetTop \+ \(c as HTMLElement\)\.offsetHeight/);
  });

  it('a Unit\'s card explains its Armor and shows what the Unit resists, in both sets', async () => {
    for (const look of ['drawn', 'midjourney']) {
      vi.resetModules();
      document.body.innerHTML = '<div id="app"></div>';
      localStorage.clear();
      localStorage.setItem('mw-visuals', look);
      await import('../src/ui/main');
      const { unitFace } = await import('../src/ui/cards');
      const box = document.createElement('div');
      box.innerHTML = unitFace('fire-golems', { cls: 'card' });
      const armor = box.querySelector('.badge.arm, .badge.uarm')!;
      expect([look, armor.textContent, armor.hasAttribute('data-tip')]).toEqual([look, '4', true]);
      const marks = [...box.querySelectorAll('.resrow .resmark')];
      expect([look, marks.map((m) => m.className)]).toEqual([look, ['resmark r-physical', 'resmark r-fire']]);
      for (const m of marks) { expect(m.hasAttribute('data-tip')).toBe(true); expect(m.querySelector('svg')).not.toBeNull(); }
      box.innerHTML = unitFace('peasants', { cls: 'card' });
      expect(box.querySelector('.resrow')).toBeNull();
    }
  });
});
