// @vitest-environment jsdom
// Sam, 2026-12-28: "In the game menu, I want to be able to click on each different character to show their info,
// including their starting basic cards (and the basic card they replace), and their skills. Hovering on each skill
// should show the full content of the skill similar to what's in encyclopedia."
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, HERO_CARDS, HEROES, SKILLS } from '../src/engine';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel);
const all = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const view = () => document.getElementById('heroview');
const click = (el: Element | null) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
const point = (el: Element) => el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
const tipUp = () => { const t = document.getElementById('tip'); return t && t.style.display === 'flex' ? t : null; };
const esc = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
const names = (hero: string) => SKILLS.filter((s) => s.hero === hero).map((s) => s.name);

describe('who a hero is, on the first screen', () => {
  beforeEach(async () => {
    vi.useRealTimers();
    view()?.remove();
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('a click on each portrait shows that hero: their own cards, what each replaces, and every Skill', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    await import('../src/ui/main');
    expect(all('.herostrip .hcell')).toHaveLength(7);
    for (const hero of HEROES) {
      click($(`.herostrip [data-hero-open="${hero}"]`));
      expect(view()!.querySelector('h2')!.textContent).toBe(hero);
      const swaps = all('#heroview .hv-swap').map((el) => [...el.querySelectorAll('.cname')].map((n) => n.textContent));
      expect(swaps, hero).toEqual(HERO_CARDS[hero].map(([was, own]) => [CARDS[own].name, CARDS[was].name]));
      expect(all('#heroview .hv-skill b').map((b) => b.textContent), hero).toEqual(names(hero));
      expect(names(hero).length).toBeGreaterThan(0);
      click($('[data-hv-close]'));
      expect(view()).toBeNull();
    }
  });

  it('pointing at a Skill, or reaching it with the keyboard, shows its encyclopedia page', async () => {
    await import('../src/ui/main');
    const { entries, entryBody } = await import('../src/ui/entries');
    const { openEncyclopedia, closeEncyclopedia } = await import('../src/ui/encyclopedia');
    click($('.herostrip [data-hero-open="Tovak"]'));
    const mine = SKILLS.filter((s) => s.hero === 'Tovak');
    all('#heroview .hv-skill').forEach((tile, i) => {
      const e = entries().find((x) => x.key === `skills:${mine[i].id}`)!;
      point(tile);
      const page = tipUp()!.querySelector('.encpage')!;
      const holder = document.createElement('div');
      holder.innerHTML = entryBody(e, false);
      expect(page.innerHTML).toBe(holder.innerHTML);
      expect(page.querySelector('h2')!.textContent).toBe(mine[i].name);
      expect([...page.querySelectorAll('h3')].map((h) => h.textContent)).toEqual(['Effect', 'Use']);
      // Nothing in it that only the encyclopedia itself can follow.
      expect(page.querySelector('button')).toBeNull();
    });
    // The encyclopedia still has its link to the hero's other Skills.
    openEncyclopedia(`skills:${mine[0].id}`);
    expect($('#encyclopedia .enc-dbody')!.textContent).toContain("All of Tovak's Skills");
    closeEncyclopedia();
    const last = all('#heroview .hv-skill').at(-1)!;
    $('[data-hv-close]')!.focus();
    expect(tipUp()).toBeNull();
    last.focus();
    expect(tipUp()!.querySelector('h2')!.textContent).toBe(mine.at(-1)!.name);
    // On to something else: the page goes.
    $('[data-hv-close]')!.focus();
    expect(tipUp()).toBeNull();
  });

  it('chooses nothing, moves nothing, leads to the other heroes, and gives the screen back', async () => {
    await import('../src/ui/main');
    const picked = () => all('#rows select.hero').map((s) => (s as HTMLSelectElement).value);
    const before = picked();
    const app = document.getElementById('app')!.innerHTML;
    const cell = $('.herostrip [data-hero-open="Krang"]')!;
    click(cell);
    expect(document.getElementById('app')!.innerHTML).toBe(app);
    click($('#heroview [data-hv-hero="Goldyx"]'));
    expect(view()!.querySelector('h2')!.textContent).toBe('Goldyx');
    expect(picked()).toEqual(before);
    esc();
    expect(view()).toBeNull();
    expect(document.activeElement).toBe(cell);
    // A click beside the panel closes it too; a click on the panel does not.
    click(cell);
    click($('#heroview .hv-panel'));
    expect(view()).not.toBeNull();
    click(view());
    expect(view()).toBeNull();
    expect(picked()).toEqual(before);
  });

  it('Esc closes the encyclopedia first when that lies over it', async () => {
    await import('../src/ui/main');
    click($('.herostrip [data-hero-open="Krang"]'));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }));
    expect(document.getElementById('encyclopedia')).not.toBeNull();
    esc();
    expect(document.getElementById('encyclopedia')).toBeNull();
    expect(view()).not.toBeNull();
    esc();
    expect(view()).toBeNull();
  });

  it('the ⓘ of a row opens the same view, in the hand-drawn set too; for Random it still says how one is drawn', async () => {
    localStorage.setItem('mw-visuals', 'drawn');
    await import('../src/ui/main');
    const row = $('#rows [data-row="1"]')!;
    const list = row.querySelector<HTMLSelectElement>('select.hero')!;
    const pick = (hero: string) => { list.value = hero; list.dispatchEvent(new Event('change', { bubbles: true })); };
    const info = row.querySelector<HTMLElement>('[data-heroinfo]')!;
    pick('Braevalar');
    click(info);
    expect(view()!.querySelector('h2')!.textContent).toBe('Braevalar');
    expect(all('#heroview .hv-swap')).toHaveLength(2);
    esc();
    pick('random');
    click(info);
    expect(view()).toBeNull();
    expect($('#rows .heroabout')!.textContent).toContain('Random hero');
    expect(info.getAttribute('aria-expanded')).toBe('true');
    pick('Tovak');
    expect($('#rows .heroabout')).toBeNull();
    expect(info.getAttribute('aria-expanded')).toBe('false');
  });
});
