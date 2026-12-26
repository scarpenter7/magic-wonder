// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Action } from '../src/engine';
import { treeView, type Leaf } from '../src/ui/choices';

const leaf = (a: Action, index: number, text: string, path: string[] = [text]): Leaf => ({ a, index, text, path });
const buttons = (html: string): HTMLButtonElement[] => { const d = document.createElement('div'); d.innerHTML = html; return [...d.querySelectorAll('button')]; };

describe('a button that defeats an enemy glows (Sam, 2026-12-07)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('marks the Defeat button, and no other button of the fight', () => {
    const attack = { type: 'attack', targets: [0] } as Action;
    const end = { type: 'endPhase' } as Action;
    const view = buttons(treeView([leaf(attack, 0, 'Defeat Prowlers'), leaf(end, 1, 'End combat')], [], '').html);
    expect(view.map((b) => [b.textContent, b.classList.contains('defeat')])).toEqual([['Defeat Prowlers', true], ['End combat', false]]);
    // Several ways to defeat the same enemy open from one button, which glows as well.
    const ways = buttons(treeView([leaf(attack, 0, 'Defeat Prowlers, with Fire', ['Defeat Prowlers', 'with Fire']), leaf(attack, 1, 'Defeat Prowlers, with Ice', ['Defeat Prowlers', 'with Ice']), leaf(end, 2, 'End combat')], [], '').html);
    const branch = ways.find((b) => b.classList.contains('branch'))!;
    expect(branch.textContent).toContain('Defeat Prowlers');
    expect(branch.classList.contains('defeat')).toBe(true);
    expect(ways.find((b) => b.textContent === 'End combat')!.classList.contains('defeat')).toBe(false);
  });

  // Since the same evening the choice is the enemy's bar on the combat screen (its own tests: combat-bars); it glows
  // as the button did.
  it('in a fight on screen, the glow is there once the Attack is enough, and only then', async () => {
    // The tutorial's fight, played as an ordinary game: enough Attack for either enemy, or for both at once.
    const { applyAction, legalActions } = await import('../src/engine');
    const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
    let s = tutorialGame();
    for (const step of TUTORIAL) {
      if (step.title === 'Attack') break;
      if (!step.want) continue;
      s = structuredClone(applyAction(s, legalActions(s).find((x) => step.want!(x, s))!).state);
      step.after?.(s);
    }
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    let seen = 0;
    for (let i = 0; i < 80; i++) {
      // Since 2026-12-08 the bar glows, and the row's one button under it says Defeat.
      for (const bar of document.querySelectorAll<HTMLElement>('.cbar.go.defeat')) {
        expect(Number(bar.dataset.have)).toBeGreaterThanOrEqual(Number(bar.dataset.need));
        expect(bar.closest('.cerow')!.querySelector('.ceacts > button')!.textContent).toMatch(/^Defeat /);
        seen++;
      }
      for (const b of document.querySelectorAll('.cerow [data-act]')) if (b.textContent!.includes('Defeat ')) expect(b.closest('.cerow')!.querySelector('.cbar.go.defeat')).not.toBeNull();
      const next = document.querySelector('[data-tut="next"]');
      if (next) { if (next.textContent === 'Finish') break; click(next); continue; }
      const act = document.querySelector('[data-act]') ?? document.querySelector('.tabcards [data-tabuse].spot') ?? document.querySelector('.paypop button') ?? document.querySelector('polygon.hex[data-move]') ?? document.querySelector('.hand .card.spot .zone:not(.none)') ?? document.querySelector('.hand .card:not(.dead) .zone:not(.none)');
      if (!act) break;
      click(act);
      vi.advanceTimersByTime(1800);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('the glow breathes, is still with animations off, and holds for those who ask for less motion', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/body:not\(\.still\) button\.defeat \{ animation: defeatglow [\d.]+s ease-in-out infinite; \}/);
    expect(css).toMatch(/@keyframes defeatglow/);
    expect(css).toMatch(/body:not\(\.still\) \.cbar\.go \{ animation: cbgo [\d.]+s ease-in-out infinite; \}/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.cbar\.go \{ animation: none !important; \} \}/);
    expect(css).toMatch(/button\.defeat \{[^}]*box-shadow:/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ button\.defeat \{ animation: none !important; \} \}/);
  });
});
