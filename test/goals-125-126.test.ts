// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const unit = (id: string) => ({ id, spent: false, wounds: 0, damaged: false });

async function open(arrange: (s: GameState, pid: number) => void = () => undefined): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  arrange(s, pid);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('G125 and G126', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G125: the title menu is laid in the middle of a page as tall as the window, and keeps its width', async () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    const page = /#app:has\(> \.setup\.title\) \{([^}]*)\}/.exec(css)![1];
    expect(page).toMatch(/min-height: 100vh/);
    expect(page).toMatch(/display: grid/);
    // Safe: a menu taller than the window starts at the top, where it scrolls inside itself (G76).
    expect(page).toMatch(/align-content: safe center/);
    expect(page).toMatch(/padding: 18px/);
    expect(page).toMatch(/box-sizing: border-box/);
    const menu = /#app > \.setup\.title, #app > \.setup\.title\.withstrip \{([^}]*)\}/.exec(css)![1];
    expect(menu).toMatch(/margin-top: 0/);
    expect(menu).toMatch(/width: 100%/);
    expect(menu).toMatch(/justify-self: center/);
    // The menu is the page's own child, in every set.
    for (const look of ['midjourney', 'drawn']) {
      vi.resetModules();
      document.body.innerHTML = '<div id="app"></div>';
      localStorage.clear();
      localStorage.setItem('mw-visuals', look);
      await import('../src/ui/main');
      expect(document.querySelector('#app > .setup.title')).not.toBeNull();
    }
  });

  it('G126: the Units tab shows the command tokens as the Heroes panel does, and keeps up with them', async () => {
    const pid = await open((s, p) => { s.players[p].level = 3; s.players[p].units = [unit('peasants')]; });
    const tab = () => document.querySelector('.handtabs [data-handtab="units"]')!;
    const chip = () => document.querySelector(`.player [data-herotab="units"][data-hero="${pid}"]`)!;
    // One Unit, two tokens: 1/2, one mark lit, on the tab as in the Heroes panel.
    expect(tab().querySelector('[data-tabcmd] b')!.textContent).toBe('1/2');
    expect(chip().textContent).toContain('1/2');
    expect(tab().querySelectorAll('.cmd').length).toBe(2);
    expect(tab().querySelectorAll('.cmd.held').length).toBe(1);
    expect(tab().querySelectorAll('.cmd').length).toBe(chip().querySelectorAll('.cmd').length);
    // The same help as there: the Command token's.
    expect(tab().querySelector('[data-tabcmd]')!.getAttribute('data-kw')).toBe('command');
    expect(chip().getAttribute('data-kw')).toBe('command');
    const { GLOSSARY } = await import('../src/ui/glossary');
    expect(GLOSSARY.command.text).toMatch(/gain more at odd levels.*disbanding/);
    // Open, the tab's row says how many are free.
    expect(document.querySelector('[data-cmdnote]')).toBeNull();
    click(tab());
    expect(document.querySelector('.handtabs [data-cmdnote]')!.textContent).toBe('1 of 2 command tokens used, 1 free for a new Unit');
    expect(document.querySelectorAll('.tabcards.units .unitslot').length).toBe(1);
  });

  it('G126: full, and in a fight; and in the hand-drawn set with the Unit mark', async () => {
    localStorage.setItem('mw-visuals', 'drawn');
    await open((s, p) => { s.players[p].units = [unit('peasants')]; });
    const tab = document.querySelector('.handtabs [data-handtab="units"]')!;
    expect(tab.querySelector('[data-tabcmd] b')!.textContent).toBe('1/1');
    expect(tab.querySelector('[data-tabcmd] svg')).not.toBeNull();
    expect(tab.querySelector('.cmd')).toBeNull();
    click(tab);
    expect(document.querySelector('.handtabs [data-cmdnote]')!.textContent).toBe('1 of 1 command token used: a new Unit takes the place of one of these');
    const { commandMarks } = await import('../src/ui/main');
    const s = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    const p = s.players[0];
    p.level = 5;
    p.units = [unit('peasants'), unit('herbalists')];
    expect(commandMarks(p)).toMatchObject({ tokens: 3, used: 2, free: 1 });
    p.skills = [{ id: 'norowas-bonds-of-loyalty', flipped: false } as GameState['players'][number]['skills'][number]];
    expect(commandMarks(p)).toMatchObject({ tokens: 4, used: 2, free: 2 });
  });

  it('each city sets out its defenders\' bonus as a section of its own, with icons, apart from what it sells', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    await import('../src/ui/main');
    const { cityGuards, cityTrade, CITY_GUARDS } = await import('../src/ui/cityinfo');
    expect(Object.keys(CITY_GUARDS).sort()).toEqual(['blue', 'green', 'red', 'white']);
    const box = document.createElement('div');
    const rows = (color: string) => { box.innerHTML = cityGuards(color); return [...box.querySelectorAll('.cityguards .cgrow:not(.cgall)')].map((r) => [r.querySelectorAll('.cgico svg').length, r.querySelector('b')!.textContent, r.querySelector('.cgwho')!.textContent]); };
    expect(rows('white')).toEqual([[1, '+1 Armor', 'every defender']]);
    expect(rows('blue')).toEqual([[2, '+2 Attack', 'defenders that attack with Fire or Ice'], [1, '+1 Attack', 'defenders that attack with Cold Fire']]);
    expect(rows('red')).toEqual([[1, 'Brutal', 'defenders with a physical attack, and monsters they summon that have one: unblocked, it deals double damage']]);
    expect(rows('green')).toEqual([[1, 'Poison', 'defenders with a physical attack: each Wound it gives brings a second']]);
    expect(box.querySelector('.cghead')!.textContent).toBe("Its defenders' bonus");
    expect(box.querySelector('.cgall')!.textContent).toContain('Fortified');
    expect(box.querySelector('.cityguards')!.getAttribute('data-cityguards')).toBe('green');
    // The words explain themselves on pointing, like everywhere.
    expect(box.querySelector('.cgrow b [data-kw="poison"], .cgrow b[data-kw="poison"]')).not.toBeNull();
    // What the city sells is the rest of its line, without the bonus.
    expect(cityTrade('white')).toBe('Any Unit on offer can be recruited here.');
    expect(cityTrade('red')).toBe('Artifacts are sold here for 12 Influence.');
    for (const c of ['white', 'blue', 'red', 'green']) expect(cityTrade(c)).not.toMatch(/defenders/);
    expect(cityGuards(undefined)).toBe('');
  });
});
