// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

describe('G90: the Sideways tab can be clicked on every card in hand', () => {
  it('lifts the tab and its menu above the card\'s click halves, and keeps the menu\'s words light', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    const halves = css.indexOf('.hand .card .zone { z-index: 4; }');
    const tab = css.indexOf('.hand .card > .sidetab, .hand .card > .sidemenu { z-index: 6; }');
    expect(halves).toBeGreaterThan(-1);
    expect(tab).toBeGreaterThan(halves);
    expect(css).toMatch(/\.sidemenu \.kw \{ color: #ffd98a;/);
    expect(css).toContain('.sidemenu button, .sidemenu button b, .sidemenu .ask { color: #fff8ea;');
  });

  it('on a card whose whole text is open over it, the tab is there too, and clicks the card\'s own', async () => {
    vi.resetModules();
    const { cutCards, wireCutCards } = await import('../src/ui/cardcut');
    document.body.innerHTML = '<div class="hand"><div class="face card halves"><div class="cfx"><div class="fx" style="line-height:10px">a</div><div class="rule"></div><div class="fx" style="line-height:10px">b</div></div><div class="zone basic"></div><div class="zone strong"></div><button class="sidetab" data-side="0">Sideways ▾</button></div></div>';
    const box = document.querySelector<HTMLElement>('.cfx')!;
    const set = (el: HTMLElement, k: string, v: number) => Object.defineProperty(el, k, { configurable: true, get: () => v });
    set(box, 'clientHeight', 70);
    [...box.children].forEach((c, i) => { set(c as HTMLElement, 'offsetTop', [0, 60, 70][i]); set(c as HTMLElement, 'offsetHeight', [60, 10, 60][i]); });
    cutCards(document);
    wireCutCards(document);
    let clicked = 0;
    document.querySelector<HTMLElement>('.hand .sidetab')!.addEventListener('click', () => clicked++);
    document.querySelector<HTMLElement>('.face')!.dispatchEvent(new PointerEvent('pointerenter'));
    const tab = document.querySelector<HTMLElement>('body > .fullface > .sidetab')!;
    expect(tab.textContent).toBe('Sideways ▾');
    tab.click();
    expect(clicked).toBe(1);
  });
});
