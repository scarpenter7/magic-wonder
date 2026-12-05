// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/ui/style-shared.css', 'utf8');

describe('G87: the hand panel can be resized on its Skills and Units too', () => {
  it('scales the Skills and Units with the panel, as the hand, and gives them the hand\'s height', () => {
    expect(css).toContain('.tray .hand, .tray .tabcards { zoom: calc(var(--hand-scale, 1) * var(--ts) * var(--hand-fit, 1)); }');
    expect(css).toContain('.tray .hand, .tray .tabcards { zoom: var(--hand-scale, 1); }');
    expect(css).toContain('.tray .tabcards { height: var(--hand-h, auto); }');
    // Not zoomed twice by the text size rule.
    expect(css).toContain('.tray > :not(.hand):not(.tabcards)');
    const resize = readFileSync('src/ui/resize.ts', 'utf8');
    expect(resize.match(/'\.tray \.hand, \.tray \.tabcards'/g)?.length).toBe(2);
    expect(resize).toContain("setProperty('--hand-h'");
  });
});

const set = (el: HTMLElement, k: string, v: number) => Object.defineProperty(el, k, { configurable: true, get: () => v });

describe('G86, G88, G89: card text and washes', () => {
  it('G88: the top wash is measured from the top of the box down past the divider', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const { cutCards } = await import('../src/ui/cardcut');
    document.body.innerHTML = '<div class="face card t-spell"><div class="cfx"><div class="rule top"></div><div class="fx basic">a</div><div class="rule"></div><div class="fx strong">b</div></div></div>';
    const box = document.querySelector<HTMLElement>('.cfx')!;
    const [top, basic, rule, strong] = [...box.children] as HTMLElement[];
    set(box, 'clientHeight', 200);
    [[top, 4, 20], [basic, 31, 15], [rule, 50, 22], [strong, 80, 30]].forEach(([el, t, h]) => { set(el as HTMLElement, 'offsetTop', t as number); set(el as HTMLElement, 'offsetHeight', h as number); });
    cutCards(document);
    expect(basic.style.getPropertyValue('--above')).toBe('31px');
    expect(basic.style.getPropertyValue('--below')).toBe('30px');
    const css = readFileSync('src/ui/style-storybook.css', 'utf8');
    expect(css).toContain('top: calc(3.6px - var(--bw, 9px) - var(--above, 23px));');
  });

  it('G89: a cut card in a tip keeps its picture and grows; the encyclopedia\'s large card does the same', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const { wireCutCards } = await import('../src/ui/cardcut');
    document.body.innerHTML = '<div id="tip"><div class="face card textcut"><div class="cart">pic</div><div class="cfx"><div class="fx basic cut" style="-webkit-line-clamp:2">a</div></div></div></div>';
    wireCutCards(document);
    const face = document.querySelector<HTMLElement>('.face')!;
    expect(face.classList.contains('tipgrow')).toBe(true);
    expect(face.classList.contains('tipfull')).toBe(false);
    expect(face.querySelector('.fx.cut')).toBeNull();
    expect(css).toContain('.face.tipgrow { height: auto !important; }');
    expect(readFileSync('src/ui/encyclopedia.ts', 'utf8')).toMatch(/cutCards\(pane\);\s*wireCutCards\(pane\);/);
  });

  it('G86: a cut Unit card in the Units view opens its whole abilities, and clicking them is clicking the card', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const { cutCards, wireCutCards } = await import('../src/ui/cardcut');
    document.body.innerHTML = '<div class="tabcards"><div class="unitslot" data-tabuse="unit-1"><div class="face ucard card"><div class="cfx"><div class="fx">a</div><div class="fx">b</div><div class="fx">c</div></div></div></div></div>';
    const box = document.querySelector<HTMLElement>('.cfx')!;
    set(box, 'clientHeight', 40);
    [...box.children].forEach((c, i) => { set(c as HTMLElement, 'offsetTop', i * 30); set(c as HTMLElement, 'offsetHeight', 30); });
    cutCards(document);
    wireCutCards(document);
    let used = 0;
    document.querySelector<HTMLElement>('.unitslot')!.addEventListener('click', () => used++);
    document.querySelector<HTMLElement>('.face')!.dispatchEvent(new PointerEvent('pointerenter'));
    const full = document.querySelector<HTMLElement>('body > .fullface')!;
    expect(full.classList.contains('playable')).toBe(true);
    full.click();
    expect(used).toBe(1);
  });
});
