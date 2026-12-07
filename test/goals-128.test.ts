// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const point = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));

describe('G128: the help words in a monster token\'s tip can be pointed at in the hand-drawn set', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('hand-drawn: the figures\' own words are help words, and pointing at one in the tip opens its help', async () => {
    localStorage.setItem('mw-visuals', 'drawn');
    await import('../src/ui/main');
    const { enemyCard } = await import('../src/ui/cards');
    const { tip } = await import('../src/ui/tooltip');
    const box = document.createElement('div');
    box.innerHTML = enemyCard('ice-golems');
    const terms = [...box.querySelectorAll('[data-kw]')].map((e) => [e.getAttribute('data-kw'), e.textContent]);
    // Ice 2 Attack · 4 Armor · 5 Fame, and each thing resisted.
    for (const want of [['ice', 'Ice'], ['attack', 'Attack'], ['armor', 'Armor'], ['fame', 'Fame'], ['paralyze', 'Paralyze'], ['resistance', 'Resists'], ['resistance', 'Physical']]) expect(terms).toContainEqual(want);
    expect(terms.filter(([k]) => k === 'ice').length).toBe(2);
    expect(box.querySelector('.stats')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('Ice 2 Attack4 Armor5 Fame');
    // Fire, Cold Fire and a summoner too; Cold Fire is spelled as two words.
    box.innerHTML = enemyCard('fire-mages');
    expect(box.querySelector('.stats [data-kw="fire"]')!.textContent).toBe('Fire');
    box.innerHTML = enemyCard('altem-mages');
    expect(box.querySelector('.stats [data-kw="coldFire"]')!.textContent).toBe('Cold Fire');
    box.innerHTML = enemyCard('orc-summoners');
    expect(box.querySelector('.stats [data-kw="summon"]')!.textContent).toBe('Summons');
    box.innerHTML = enemyCard('prowlers');
    expect(box.querySelector('.stats [data-kw="ice"], .stats [data-kw="fire"]')).toBeNull();
    // A token on the page: pointing at it shows its tip; pointing at Ice in the tip opens Ice's help beside it.
    const token = document.createElement('span');
    token.innerHTML = `<i ${tip(enemyCard('ice-golems'))}>token</i>`;
    document.getElementById('app')!.append(token);
    point(token.querySelector('i'));
    const first = document.getElementById('tip')!;
    expect(first.textContent).toContain('Ice Golems');
    point(first.querySelector('.stats [data-kw="ice"]'));
    vi.advanceTimersByTime(600);
    const layers = [...document.querySelectorAll<HTMLElement>('.tiplayer')].filter((l) => l.style.display !== 'none');
    expect(layers.length).toBe(2);
    expect(layers[1].textContent).toMatch(/^Ice.*Ice Attacks are halved by Ice resistance/);
    point(first.querySelector('.stats [data-kw="armor"]'));
    vi.advanceTimersByTime(600);
    expect([...document.querySelectorAll<HTMLElement>('.tiplayer')].filter((l) => l.style.display !== 'none')[1].textContent).toMatch(/^Armor/);
  });

  it('Midjourney: the figures stay plain and the row of traits carries the help, as before', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    await import('../src/ui/main');
    const { enemyCard } = await import('../src/ui/cards');
    const box = document.createElement('div');
    box.innerHTML = enemyCard('ice-golems');
    expect(box.querySelector('.stats [data-kw]')).toBeNull();
    expect([...box.querySelectorAll('.traitrow .trait')].map((e) => [e.getAttribute('data-kw'), e.textContent])).toEqual([['ice', 'Ice attack'], ['paralyze', 'Paralyze'], ['resistance', 'Resists Physical'], ['resistance', 'Resists Ice']]);
  });
});
