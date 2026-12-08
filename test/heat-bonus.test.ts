// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UNITS, applyAction, legalActions, unitBonus, type GameState } from '../src/engine';

/** The tutorial's fight in its Attack phase, the hero with Peasants and Utem Guardsmen. */
async function fight(): Promise<GameState> {
  const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
  let s = tutorialGame();
  for (const step of TUTORIAL) {
    if (step.title === 'Block') break;
    if (!step.want) continue;
    s = structuredClone(applyAction(s, legalActions(s).find((x) => step.want!(x, s))!).state);
    step.after?.(s);
  }
  s.combat!.phase = 'attack';
  s.players[s.combat!.playerId].units = [{ id: 'peasants', spent: false, wounds: 0, damaged: false }, { id: 'herbalists', spent: false, wounds: 0, damaged: false }];
  return s;
}
const lines = (html: string): HTMLElement[] => { const d = document.createElement('div'); d.innerHTML = html; return [...d.querySelectorAll<HTMLElement>('.fx')]; };

describe('Into the Heat: the Units\' Attack and Block values carry the +X on their cards (Sam, 2026-12-07)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('writes the bonus after the value of every Attack and Block line, and on no other line', async () => {
    const { unitFace } = await import('../src/ui/cards');
    for (const u of UNITS) {
      const plain = lines(unitFace(u.id, { terms: true }));
      expect(plain.some((l) => l.querySelector('.boost'))).toBe(false);
      const boosted = lines(unitFace(u.id, { terms: true, boost: { n: 2, why: 'Into the Heat: +2 this combat.' } }));
      u.abilities.forEach((text, i) => {
        const marks = boosted[i].querySelectorAll('.boost');
        expect(marks.length, `${u.name}: ${text}`).toBe(/(Attack|Block) \d/.test(text) ? 1 : 0);
        if (marks.length) expect(marks[0].textContent).toBe('+2');
        // Nothing else in the line changes.
        expect(boosted[i].textContent!.replace(' +2', '')).toBe(plain[i].textContent);
        expect(boosted[i].classList.contains('boosted')).toBe(marks.length === 1);
      });
    }
    const peasants = lines(unitFace('peasants', { boost: { n: 2, why: '' } })).map((l) => l.textContent);
    expect(peasants).toContain('Attack or Block 2 +2');
    expect(peasants.filter((l) => /Influence|Move/.test(l!)).every((l) => !l!.includes('+2'))).toBe(true);
    // The value the bonus follows is the first one: what mana adds comes after it.
    const withMana = UNITS.find((u) => u.abilities.some((a) => /Attack or Block 5; pay/.test(a)))!;
    expect(lines(unitFace(withMana.id, { boost: { n: 3, why: '' } })).map((l) => l.textContent).find((l) => /pay/.test(l!))).toMatch(/Attack or Block 5 \+3; pay blue or red mana for 7, both for 9/);
    // Less, under a rival's Wolf's Howl.
    const less = lines(unitFace('peasants', { boost: { n: -1, why: '' } }))[0].querySelector('.boost')!;
    expect(less.textContent).toBe('−1');
    expect(less.classList.contains('less')).toBe(true);
  });

  it('the figure is the rules\' own', async () => {
    const s = await fight();
    const p = s.players[s.combat!.playerId];
    expect(unitBonus(s, p, p.units[0])).toBe(0);
    s.combat!.unitBonus = 2;
    expect(unitBonus(s, p, p.units[0])).toBe(2);
    // What the Unit then gives is its value and the bonus: Peasants' Attack 2 becomes 4.
    const use = legalActions(s).filter((a) => a.type === 'useUnit' && a.unit === 0);
    const gains = use.map((a) => { const after = applyAction(structuredClone(s), a).state; return after.combat ? after.combat.points.melee.physical - s.combat!.points.melee.physical : 0; });
    expect(Math.max(...gains)).toBe(4);
    s.center.howl = p.id === 0 ? 1 : 0;
    expect(unitBonus(s, p, p.units[0])).toBe(1);
  });

  for (const look of ['midjourney', 'drawn']) {
    it(`${look}: in the fight, the hero's Unit cards show it once Into the Heat is played`, async () => {
      localStorage.setItem('mw-visuals', look);
      const s = await fight();
      s.combat!.unitBonus = 3;
      localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
      await import('../src/ui/main');
      document.getElementById('ready')?.click();
      document.querySelector<HTMLElement>('[data-handtab="units"]')!.click();
      const cards = [...document.querySelectorAll<HTMLElement>('.tabcards .unitslot .ucard')];
      expect(cards.length).toBe(2);
      const peasants = [...cards[0].querySelectorAll('.fx')].map((l) => l.textContent);
      expect(peasants).toContain('Attack or Block 2 +3');
      expect(cards[0].querySelector('.boost')!.getAttribute('data-tip')).toBeTruthy();
      // Herbalists heal and give mana: nothing to add to.
      expect(cards[1].querySelector('.boost')).toBeNull();
    });
  }

  it('without it, the cards read as printed', async () => {
    const s = await fight();
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    document.querySelector<HTMLElement>('[data-handtab="units"]')!.click();
    expect(document.querySelectorAll('.tabcards .unitslot .ucard').length).toBe(2);
    expect(document.querySelector('.tabcards .boost')).toBeNull();
  });
});
