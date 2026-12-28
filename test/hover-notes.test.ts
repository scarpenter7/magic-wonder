// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { clearOf } from '../src/ui/cardcut';

// Sam, 2026-12-28: pointing at a card put "Strong" and "Not possible right now" over its words.
const TAB = 20;
const NOTE = 18;

describe('what shows on a card pointed at stays off its words', () => {
  it('a half has no name on it, and its note is drawn on the card, not in the half', () => {
    for (const set of ['shared', 'classic', 'storybook']) expect(readFileSync(`src/ui/style-${set}.css`, 'utf8')).not.toContain('zlabel');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toContain('.hand .card > .zone.strong:hover ~ .zinfo.for-strong { display: inline-flex; }');
  });

  it('keeps the tab and the note on the picture while the text leaves them room', () => {
    expect(clearOf(75, 69, TAB, NOTE)).toEqual({ tab: 4, note: 44 });
  });

  it('is clear of the text, the name and each other however far up the text reaches', () => {
    for (let text = 90; text >= -120; text--) {
      for (const tab of [TAB, 0]) {
        const at = clearOf(text, 69, tab, NOTE);
        expect(at.note + NOTE).toBeLessThanOrEqual(Math.min(text, 69));
        if (!tab) continue;
        expect(at.tab + tab).toBeLessThanOrEqual(text);
        expect(at.note >= at.tab + tab || at.note + NOTE <= at.tab).toBe(true);
      }
    }
  });

  it('on a wordy card, whose whole text opens over it, the note comes along beside the halves', async () => {
    vi.resetModules();
    const { cutCards, wireCutCards } = await import('../src/ui/cardcut');
    document.body.innerHTML = '<div class="hand"><div class="face card halves"><div class="cfx"><div class="fx" style="line-height:10px">a</div><div class="rule"></div><div class="fx" style="line-height:10px">b</div></div><div class="zone basic"></div><div class="zone strong none"></div><span class="zinfo for-strong bad">No red mana</span></div></div>';
    const box = document.querySelector<HTMLElement>('.cfx')!;
    const set = (el: HTMLElement, k: string, v: number) => Object.defineProperty(el, k, { configurable: true, get: () => v });
    set(box, 'clientHeight', 70);
    [...box.children].forEach((c, i) => { set(c as HTMLElement, 'offsetTop', [0, 60, 70][i]); set(c as HTMLElement, 'offsetHeight', [60, 10, 60][i]); });
    cutCards(document);
    wireCutCards(document);
    document.querySelector<HTMLElement>('.face')!.dispatchEvent(new PointerEvent('pointerenter'));
    const full = document.querySelector<HTMLElement>('body > .fullface')!;
    expect(full.querySelector(':scope > .zinfo.for-strong')!.textContent).toBe('No red mana');
    expect([...full.querySelectorAll('.fullhalf')].map((h) => h.textContent)).toEqual(['', '']);
    // The picture that still shows is the card's own: pointing there brings up the note of its half.
    const strong = document.querySelector<HTMLElement>('.hand .zone.strong')!;
    strong.dispatchEvent(new PointerEvent('pointerenter'));
    expect(full.dataset.at).toBe('strong');
    strong.dispatchEvent(new PointerEvent('pointerleave'));
    expect(full.dataset.at).toBeUndefined();
  });
});
