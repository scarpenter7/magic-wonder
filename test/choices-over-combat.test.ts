// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { legalActions } from '../src/engine';
import { answers, closed, panel } from './panel';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('a card\'s choices show over the combat screen (Sam, 2026-12-06: Battle Versatility in the hand-drawn set)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('the choices stand above the combat screen in every set, and under the pop-ups and help panels', () => {
    const shared = readFileSync('src/ui/style-shared.css', 'utf8');
    const level = (css: string, rule: RegExp): number => Number(new RegExp(`${rule.source}[^}]*z-index: (\\d+)`).exec(css)![1]);
    const choices = level(shared, /\.tray \.choices \{/);
    expect(choices).toBeGreaterThan(level(shared, /\.mapwrap > \.combatscreen \{/));
    for (const set of ['classic', 'storybook']) {
      const css = readFileSync(`src/ui/style-${set}.css`, 'utf8');
      expect(choices).toBeLessThan(level(css, /#tip \{/));
    }
    expect(choices).toBeLessThan(level(shared, /\.guide \{/));
  });

  for (const look of ['drawn', 'midjourney']) {
    it(`Battle Versatility's strong effect asks which of its attacks, on the panel panel, during a fight (${look})`, async () => {
      localStorage.setItem('mw-visuals', look);
      const { orcFight } = await import('./orcfight');
      let s = orcFight();
      s.combat!.phase = 'attack';
      const p = s.players[0];
      p.hand = ['battle-versatility', ...p.hand.slice(0, 2)];
      p.crystals.red = 1;
      localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
      await import('../src/ui/main');
      document.getElementById('ready')?.click();
      expect(document.querySelector('.combatscreen')).not.toBeNull();
      // The combat screen shows each enemy in full, so pointing at one opens no panel about it (Sam, 2026-12-06);
      // the words on it still explain themselves.
      const row = document.querySelector('.combatscreen .cerow')!;
      expect(row.hasAttribute('data-tip')).toBe(false);
      expect(document.querySelector('.combatscreen .cenemy')!.closest('[data-tip]')).toBeNull();
      expect(document.querySelector('.combatscreen .cenemy [data-tip]')).toBeNull();
      expect(document.querySelectorAll('.combatscreen .cenemy [data-kw]').length).toBeGreaterThan(2);
      click(document.querySelector('.hand .card[data-cardid="battle-versatility"] .zone.strong'));
      // How to pay first, where there is more than one way; then which attack.
      // The panel takes the side column, so that the enemies stay in view (Sam, 2026-12-29).
      expect(panel()!.parentElement!.matches('.side')).toBe(true);
      expect(answers(/What should it do/)).toEqual(['Attack 4', 'Fire Attack 3', 'Ranged Attack 3', 'Siege Attack 2']);
      expect(closed(/What should it do/)).toEqual([['Block 4', 'Only in the Block phase'], ['Fire Block 3', 'Only in the Block phase']]);
    });
  }
});
