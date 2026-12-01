// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVANCED_ACTIONS, ARTIFACTS, ENEMIES, SKILLS, SPELLS, UNITS } from '../src/engine';
import { CATS, entries, matches } from '../src/ui/entries';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const key = (k: string, target: EventTarget = window) => target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
const enc = () => document.getElementById('encyclopedia');
const tiles = () => [...document.querySelectorAll<HTMLElement>('#encyclopedia .enc-tile')];
const names = () => tiles().map((t) => t.querySelector('b')!.textContent!.replace(/ \/ .*$/, ''));
const type = (text: string) => {
  const input = document.querySelector<HTMLInputElement>('.enc-search')!;
  input.value = text;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};
const section = (id: string) => click(document.querySelector(`.enc-cat[data-cat="${id}"]`));
const chip = (facet: string, value: string) => click(document.querySelector(`.enc-fchip[data-facet="${facet}"][data-value="${value}"]`));
const detailTitle = () => document.querySelector('.enc-detail h2')?.textContent;

describe('the encyclopedia data', () => {
  it('has an entry for every enemy, Unit, Advanced Action, Spell, Artifact and Skill, and every site', () => {
    const keys = new Set(entries().map((e) => e.key));
    for (const e of ENEMIES) expect(keys).toContain(`monsters:${e.id}`);
    for (const u of UNITS) expect(keys).toContain(`units:${u.id}`);
    for (const a of ADVANCED_ACTIONS) expect(keys).toContain(`advanced:${a.id}`);
    for (const s of SPELLS) expect(keys).toContain(`spells:${s.id}`);
    for (const a of ARTIFACTS) expect(keys).toContain(`artifacts:${a.id}`);
    for (const s of SKILLS) expect(keys).toContain(`skills:${s.id}`);
    for (const s of ['village', 'monastery', 'keep', 'mageTower', 'city', 'den', 'spawningGrounds', 'dungeon', 'tomb', 'ruins', 'glade', 'mine', 'portal']) expect(keys).toContain(`sites:${s}`);
    expect(keys.size).toBe(entries().length);
  });

  it('gives every entry a picture and a page, and only filter values its section knows', () => {
    for (const e of entries()) {
      expect(e.thumb().length, e.key).toBeGreaterThan(20);
      expect(e.detail().length, e.key).toBeGreaterThan(50);
      const facets = new Map(CATS.find((c) => c.id === e.cat)!.facets.map((f) => [f.key, new Set(f.values.map(([v]) => v))]));
      for (const [k, values] of Object.entries(e.facets)) {
        expect(facets.has(k), `${e.key} ${k}`).toBe(true);
        for (const v of values) expect(facets.get(k)!.has(v), `${e.key} ${k}=${v}`).toBe(true);
      }
    }
  });

  it('every link on a page leads somewhere', () => {
    const keys = new Set(entries().map((e) => e.key));
    for (const e of entries()) {
      for (const m of e.detail().matchAll(/data-enc-go="([^"]+)"/g)) {
        const [path] = m[1].split('?');
        if (path.includes(':')) expect(keys, `${e.key} → ${m[1]}`).toContain(path);
        else expect(CATS.some((c) => c.id === path), `${e.key} → ${m[1]}`).toBe(true);
      }
    }
  });

  it('searches every word, in names and in rules text', () => {
    const medusa = entries().find((e) => e.key === 'monsters:medusa')!;
    expect(matches(medusa, 'paralyze')).toBe(true);
    expect(matches(medusa, 'medusa brown')).toBe(true);
    expect(matches(medusa, 'medusa fire')).toBe(false);
    const fireball = entries().find((e) => e.key === 'spells:fireball')!;
    expect(matches(fireball, 'firestorm')).toBe(true);
  });
});

describe('the encyclopedia on screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('opens from the first screen and closes with Esc', async () => {
    await import('../src/ui/main');
    click(document.querySelector('#app [data-enc-open]'));
    expect(enc()).not.toBeNull();
    expect(tiles().length).toBe(entries().length);
    // The overview counts every section.
    expect(document.querySelector('.enc-cat[data-cat="monsters"] i')!.textContent).toBe(String(ENEMIES.length));
    key('Escape');
    expect(enc()).toBeNull();
  });

  it('narrows to what is searched for, across every section, and counts it per section', async () => {
    const { openEncyclopedia } = await import('../src/ui/encyclopedia');
    openEncyclopedia();
    type('golem');
    expect(names()).toEqual(expect.arrayContaining(['Golems', 'Ice Golems', 'Fire Golems', 'Guardian Golems']));
    expect(document.querySelector('.enc-cat[data-cat="units"] i')!.textContent).toBe('3');
    expect(document.querySelectorAll('.enc-tile mark').length).toBeGreaterThan(0);
    type('zzzz');
    expect(tiles()).toHaveLength(0);
    expect(document.querySelector('.enc-empty')).not.toBeNull();
  });

  it('filters a section by its own facets and sorts it', async () => {
    const { openEncyclopedia } = await import('../src/ui/encyclopedia');
    openEncyclopedia('monsters');
    expect(tiles()).toHaveLength(ENEMIES.length);
    chip('ability', 'fortified');
    expect(tiles().length).toBe(ENEMIES.filter((e) => e.abilities.includes('fortified')).length);
    chip('ability', 'swift');
    expect(tiles().length).toBe(ENEMIES.filter((e) => e.abilities.includes('fortified') || e.abilities.includes('swift')).length);
    chip('group', 'keep');
    expect(names().sort()).toEqual(ENEMIES.filter((e) => e.group === 'keep' && (e.abilities.includes('fortified') || e.abilities.includes('swift'))).map((e) => e.name).sort());
    click(document.querySelector('[data-clear]'));
    const sort = document.querySelector<HTMLSelectElement>('[data-sort]')!;
    sort.value = 'armor';
    sort.dispatchEvent(new Event('change', { bubbles: true }));
    const top = Math.max(...ENEMIES.map((e) => e.armor));
    expect(names()[0]).toBe(ENEMIES.find((e) => e.armor === top)!.name);
    click(document.querySelector('[data-dir]'));
    expect(names()[0]).toBe(ENEMIES.find((e) => e.armor === Math.min(...ENEMIES.map((x) => x.armor)))!.name);
  });

  it('shows an entry in full, follows its links and comes back', async () => {
    const { openEncyclopedia } = await import('../src/ui/encyclopedia');
    openEncyclopedia('monsters:guardsmen');
    expect(detailTitle()).toBe('Guardsmen');
    expect(document.querySelector('.enc-detail')!.textContent).toContain('Fortified');
    click(document.querySelector('.enc-detail [data-enc-go="sites:keep"]'));
    expect(detailTitle()).toBe('Keep');
    // The keep lists who recruits there, and the way back.
    click(document.querySelector('.enc-detail [data-enc-go="units:utem-swordsmen"]'));
    expect(detailTitle()).toBe('Utem Swordsmen');
    click(document.querySelector('[data-back]'));
    expect(detailTitle()).toBe('Keep');
    click(document.querySelector('[data-back]'));
    expect(detailTitle()).toBe('Guardsmen');
  });

  it('steps through the list with the arrow keys', async () => {
    const { openEncyclopedia } = await import('../src/ui/encyclopedia');
    openEncyclopedia('spells');
    const input = document.querySelector('.enc-search')!;
    key('ArrowDown', input);
    expect(detailTitle()).toBe(names()[0]);
    key('ArrowDown', input);
    expect(detailTitle()).toBe(names()[1]);
    expect(document.querySelector<HTMLElement>('.enc-tile.on')!.dataset.key).toBe(tiles()[1].dataset.key);
  });

  it('a link to a section with a filter opens that section filtered', async () => {
    const { openEncyclopedia } = await import('../src/ui/encyclopedia');
    openEncyclopedia('skills?hero=Tovak');
    expect(tiles().length).toBe(SKILLS.filter((s) => s.hero === 'Tovak').length);
    expect(document.querySelector('.enc-cat.on')!.getAttribute('data-cat')).toBe('skills');
  });

  it('can be opened in a game, from the top bar and from what is on a map space, without disturbing it', async () => {
    const { Game, createGame } = await import('../src/engine');
    const g = new Game(createGame({ seed: 5, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Ann', hero: 'Goldyx', controller: 'human' }], totalRounds: 4 }));
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: [], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    click(document.getElementById('ready'));
    const before = localStorage.getItem('mw-save');
    click(document.querySelector('.topbar [data-enc-open]'));
    expect(enc()).not.toBeNull();
    type('village');
    click(tiles().find((t) => t.dataset.key === 'sites:village'));
    expect(detailTitle()).toBe('Village');
    key('Escape', document.querySelector('.enc-search')!);
    key('Escape');
    expect(enc()).toBeNull();
    expect(localStorage.getItem('mw-save')).toBe(before);
    expect(document.querySelector('.topbar')).not.toBeNull();
  });
});
