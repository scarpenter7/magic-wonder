// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('UI', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
  });

  it('plays a short game against an AI hero through the screen without errors', async () => {
    const ui = await import('../src/ui/main');
    expect(document.querySelector('#start')).not.toBeNull();
    ui.startGame([
      { name: 'Sam', hero: 'Tovak', controller: 'human' },
      { name: 'Bot', hero: 'Arythea', controller: 'ai' },
    ], 21, 2);
    let seed = 1;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let clicks = 0;
    for (let step = 0; step < 3000 && !document.querySelector('#again'); step++) {
      const buttons = [...document.querySelectorAll<HTMLElement>('[data-act], [data-move], [data-explore]')];
      const cards = [...document.querySelectorAll<HTMLElement>('.card:not(.dead)')];
      const targets = [...buttons, ...(buttons.length < 3 ? cards : [])];
      if (targets.length) {
        targets[rand(targets.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        clicks++;
      } else if (cards.length) cards[rand(cards.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else vi.advanceTimersByTime(400);
    }
    expect(clicks).toBeGreaterThan(20);
    expect(document.querySelector('#again')).not.toBeNull();
    expect(document.querySelector('table')!.textContent).toContain('Sam');
  }, 120000);

  it('covers the screen between two human players', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([
      { name: 'Ann', hero: 'Goldyx', controller: 'human' },
      { name: 'Ben', hero: 'Norowas', controller: 'human' },
    ], 5, 2);
    expect(document.querySelector('.cover')).not.toBeNull();
    expect(document.querySelector('.hand')).toBeNull();
    document.getElementById('ready')!.click();
    expect(document.querySelector('.cover')).toBeNull();
    expect(document.querySelectorAll('[data-act]').length).toBe(6); // the six tactics
  });

  it('explains whatever the pointer rests on', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([
      { name: 'Sam', hero: 'Krang', controller: 'human' },
      { name: 'Bot', hero: 'Wolfhawk', controller: 'ai' },
    ], 9, 2);
    // Get past the tactics so that it is Sam's turn with cards in hand.
    for (let i = 0; i < 40 && !document.querySelector('.hand .card:not(.dead)'); i++) {
      const tactic = [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => b.textContent!.startsWith('Tactic'));
      if (tactic) tactic.click();
      else vi.advanceTimersByTime(400);
    }
    const point = (el: Element) => el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    const tipText = () => document.getElementById('tip')!.textContent!;
    // A map space says what terrain it is and what entering costs.
    // The start tile and the two tiles revealed beside it: 21 spaces, each with something to say.
    const hexes = [...document.querySelectorAll('polygon.hex')];
    expect(hexes.length).toBe(21);
    expect(hexes.every((h) => h.hasAttribute('data-tip'))).toBe(true);
    const said = hexes.map((h) => { point(h); return tipText(); });
    expect(document.getElementById('tip')!.style.display).toBe('flex');
    expect(said.every((t) => /Entering costs \d Move|Cannot be entered/.test(t))).toBe(true);
    expect(said.filter((t) => t.startsWith('Magic portal')).length).toBe(1);
    expect(said.filter((t) => /^(Plains|Forest|Hills|Lake|Swamp|Wasteland|Desert|Mountain)/.test(t)).length).toBeGreaterThan(8);
    // A hero's piece names the player; a status chip defines its term.
    point(document.querySelector('.mapwrap .turnring')!);
    expect(tipText()).toContain('Sam');
    point(document.querySelector('.chip[data-kw="reputation"]')!);
    expect(tipText()).toContain('Reputation');
    expect(tipText()).toContain('locals');
    // A card in hand shows the whole card with its terms defined beside it; an offered Unit shows its abilities.
    point(document.querySelector('.hand .card')!);
    expect(document.querySelector('#tip .face.big')).not.toBeNull();
    expect(document.querySelectorAll('#tip .tipbox.term').length).toBeGreaterThan(0);
    point(document.querySelector('.offers .ucard')!);
    expect(tipText()).toContain('Recruited at');
    // Moving off everything hides the tip.
    point(document.body);
    expect(document.getElementById('tip')!.style.display).toBe('none');
  });

  it('has a picture and a definition for everything in the game', async () => {
    const { CARDS, ENEMIES, UNITS, HEROES } = await import('../src/engine');
    const { hasCardArt, unitArt, cardArt } = await import('../src/ui/cardart');
    const { HERO_LOOK, UNIT_LOOK, hasEnemyLook } = await import('../src/ui/figures');
    const { GLOSSARY, SITE_INFO, TERRAIN_INFO, kw, pickTerms, termsIn } = await import('../src/ui/glossary');
    for (const id of Object.keys(CARDS)) { expect(hasCardArt(id), id).toBe(true); expect(cardArt(id)).toContain('<svg'); }
    for (const u of UNITS) { expect(u.id === 'catapults' || u.id in UNIT_LOOK, u.id).toBe(true); expect(unitArt(u.id)).toContain('<svg'); }
    for (const e of ENEMIES) {
      expect(hasEnemyLook(e.id), e.id).toBe(true);
      for (const ability of e.abilities) expect(termsIn(ability), ability).toHaveLength(1);
    }
    for (const hero of HEROES) expect(hero in HERO_LOOK, hero).toBe(true);
    expect(Object.keys(SITE_INFO).length).toBe(13);
    expect(Object.keys(TERRAIN_INFO).length).toBe(8);
    expect(termsIn('Ranged Cold Fire Attack 4 against a Fortified enemy')).toEqual(['fortified', 'coldFire', 'ranged', 'attack']);
    expect(kw('Block 3 <now>')).toBe('<span class="kw" data-kw="block">Block</span> 3 &lt;now&gt;');
    // Unusual terms are offered before everyday ones.
    expect(pickTerms(['move', 'attack', 'swift', 'armor', 'poison'])).toEqual(['swift', 'poison', 'attack', 'armor']);
    expect(Object.values(GLOSSARY).every((t) => t.text.length > 20)).toBe(true);
  });
});
