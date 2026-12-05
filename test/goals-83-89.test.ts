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

describe('G83: painted enemy tokens glow in their group\'s colour, with no ring', () => {
  it('face up and face down, in the painted set', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    localStorage.setItem('mw-visuals', 'midjourney');
    const { enemyToken, GLOW_COLOR } = await import('../src/ui/art');
    expect(GLOW_COLOR).toMatchObject({ orc: expect.any(String), city: '#f5cf3f', draconum: expect.any(String) });
    for (const [id, group] of [['prowlers', 'orc'], ['swordsmen', 'keep']] as const) {
      const up = enemyToken(id, 14);
      expect(up).toContain(`class="tokglow" data-group="${group}"`);
      expect(up).toContain(`drop-shadow(0 0 2.2px ${GLOW_COLOR[group]})`);
      // No coloured ring: no stroked circle around the picture.
      expect(up).not.toMatch(/<circle r="9\.5" fill="none" stroke=/);
      expect(up).not.toContain('r="10.4"');
      const down = enemyToken(id, 14, false);
      expect(down).toContain('class="tokglow"');
      expect(down).not.toMatch(/<circle r="9\.9" fill="none"/);
    }
  });
});

describe('G85: every round token is centred on its face', () => {
  it('names a face spot for every enemy painting, each inside its picture', () => {
    const spots = JSON.parse(readFileSync('art/midjourney/faces.json', 'utf8')) as Record<string, [number, number, number]>;
    const { readdirSync } = require('node:fs') as typeof import('node:fs');
    const enemies = readdirSync('art/midjourney').filter((f: string) => /^enemy-.*\.webp$/.test(f)).map((f: string) => f.replace('.webp', ''));
    expect(enemies.length).toBeGreaterThan(20);
    for (const e of enemies) {
      expect(spots[e], e).toBeDefined();
      const [cx, cy, part] = spots[e];
      // The square cut lies wholly inside the (square) painting, so no token shows an empty edge.
      expect(cx - part / 2, e).toBeGreaterThanOrEqual(0);
      expect(cy - part / 2, e).toBeGreaterThanOrEqual(0);
      expect(cx + part / 2, e).toBeLessThanOrEqual(1);
      expect(cy + part / 2, e).toBeLessThanOrEqual(1);
    }
  });
});

describe('G84, UI part: painted Attack and Armor badges on tokens', () => {
  it('draws the element\'s icon with the Attack beside it, and the Armor on the painted shield', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const { enemyToken } = await import('../src/ui/art');
    const fire = enemyToken('fire-mages', 14);
    expect(fire).toContain('class="tokatk"');
    expect(fire).toContain('#a-x-midjourney-icon-fire');
    expect(fire).toContain('#a-x-midjourney-icon-block');
    expect(enemyToken('orc-summoners', 14)).toContain('#a-x-midjourney-icon-summon');
    // A summoner's attack is the monster it calls: "?" (Sam, 2026-12-04).
    expect(enemyToken('orc-summoners', 14)).toMatch(/>\?<\/text>/);
    expect(enemyToken('orc-summoners', 14)).not.toMatch(/>S<\/text>/);
    expect(enemyToken('prowlers', 14, true, false)).not.toContain('tokatk');
  });
});
