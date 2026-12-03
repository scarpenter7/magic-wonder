// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { HERO_HUE, heroColor, setTheme } from '../src/ui/theme';
import { HEROES } from '../src/engine';

describe('hero colours', () => {
  it('in the Midjourney set, a hero has one colour whatever seat they take, and no two heroes share one', () => {
    setTheme('midjourney');
    for (const hero of HEROES) for (let seat = 0; seat < 4; seat++) expect(heroColor(hero, seat)).toBe(HERO_HUE[hero]);
    expect(new Set(HEROES.map((h) => heroColor(h, 0))).size).toBe(HEROES.length);
    expect([heroColor('Arythea', 2), heroColor('Tovak', 0), heroColor('Goldyx', 1)]).toEqual(['#d9432f', '#3b86d4', '#2f9f4a']);
  });

  it('the hand-drawn set gives each hero the same colour too', () => {
    setTheme('drawn');
    for (const hero of HEROES) for (let seat = 0; seat < 4; seat++) expect(heroColor(hero, seat)).toBe(HERO_HUE[hero]);
    expect(heroColor('Goldyx', 0)).not.toBe(heroColor('Arythea', 0));
  });
});
