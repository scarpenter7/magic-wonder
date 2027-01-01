// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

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

describe('G107-G111', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G111: the glowing outlines are drawn after the plain ones, the selected space last', async () => {
    await open();
    const polys = () => [...document.querySelectorAll('polygon.hex')];
    const lit = (p: Element) => p.classList.contains('go') || p.classList.contains('fight') || p.classList.contains('sel');
    const first = polys().findIndex(lit);
    if (first >= 0) expect(polys().slice(first).every(lit)).toBe(true);
    click(polys()[0]);
    const after = polys();
    expect(after[after.length - 1].classList.contains('sel')).toBe(true);
  });

  it('G107: cards to pick are the card itself scaled whole, never widened and squashed', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toContain('.rewardpop .rewardpick .face, .rewardpop .rewardpick .face.ucard, .rewardpop .rewardpick .ucard { zoom: 1.36; }');
    expect(css).toContain('.rewardpick .face { zoom: .8; }');
    expect(css).not.toMatch(/\.rewardpick \.face \{ width:/);
  });

  it('G109: Skill tiles are one fixed size like cards, the row never scrolls and shrinks evenly to fit', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toContain('.tabcards.skills .skilltile { width: 178px; height: var(--fh-card);');
    // Sam, 2026-12-06: a text too long for the tile ends in "…" (cut to the lines that fit), and the whole tile opens
    // over it on pointing; the words keep one size.
    expect(css).toContain('.tabcards.skills .skilltile .tline.cut { display: -webkit-box;');
    expect(css).not.toContain('--tfs');
    // Units in the panel stand as tall as the cards in hand.
    expect(css).toContain('.tray .tabcards.units .unitslot { zoom: var(--unit-fill, 1); }');
    for (const [card, unit, fill] of [...css.matchAll(/--unit-fill: ([\d.]+); --fh-card: (\d+)px; --fh-unit: (\d+)px/g)].map((m) => [Number(m[2]), Number(m[3]), Number(m[1])])) expect(Math.abs(unit * fill - card)).toBeLessThan(1);
    expect([...css.matchAll(/--unit-fill: /g)].length).toBe(2);
    // The Armor shield stands above the Unit's name and the resistances line up beside it, just above the name.
    expect(css).toContain('.face.ucard .ustats { position: absolute; right: 4px; bottom: 18px; display: flex; flex-direction: row;');
    expect(css).toContain('.face.ucard .resrow { display: flex; flex-direction: row;');
    // The shield laid on a spent Unit lies over those marks (Sam, 2026-12-06).
    const z = (rule: string) => Number(new RegExp(`${rule.replace(/[.]/g, '\\.')} \\{[^}]*z-index: (\\d+)`).exec(css)![1]);
    expect(z('.face.ucard .unitmarks')).toBeGreaterThan(z('.face.ucard .ustatline'));
    expect(css).toMatch(/\.tabcards \{ overflow: hidden; \}/);
    expect(css).toContain('* var(--tab-fit, 1)); }');
    expect(readFileSync('src/ui/resize.ts', 'utf8')).toContain("row.style.setProperty('--tab-fit', (1 / over).toFixed(3));");
  });

  it('G110: each hero\'s chips, crystals included, sit in one even grid beside the portrait', async () => {
    await open((s) => { for (const p of s.players) p.crystals = { red: 1, blue: 0, green: 0, white: 1 } as never; });
    const hero = document.querySelector('.player')!;
    const grid = hero.querySelector('.phead .pchips')!;
    expect(grid.querySelector('[data-kw="crystal"]')).not.toBeNull();
    expect(grid.querySelectorAll('.chip').length).toBeGreaterThanOrEqual(8);
    expect([...hero.children].filter((c) => c.classList.contains('bar') && c.querySelector('[data-kw="crystal"]')).length).toBe(0);
  });

  it('Gold mana at night and black mana by day are crossed out on the Source and in the hero\'s mana', async () => {
    await open((st) => { st.time = 'day'; for (const q of st.players) { q.blackTokens = 1; q.goldTokens = 1; } st.source.push({ color: 'black', takenBy: null } as never); });
    expect(document.querySelector('[data-state="black-false"][data-off] .manaoff')).not.toBeNull();
    expect(document.querySelector('.mana.off[data-kw="black"] .manaoff')).not.toBeNull();
    expect(document.querySelector('.mana.off[data-kw="gold"]')).toBeNull();
    const { manaOff } = await import('../src/ui/main');
    const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }], totalRounds: 4 }));
    const s = structuredClone(g.state), p = s.players[0];
    s.time = 'day';
    expect(manaOff(s, p, 'black')).toMatch(/by day/);
    expect(manaOff(s, p, 'gold')).toBe('');
    s.time = 'night';
    expect(manaOff(s, p, 'gold')).toMatch(/at night/);
    expect(manaOff(s, p, 'black')).toBe('');
    p.goldAnytime = true;
    expect(manaOff(s, p, 'gold')).toBe('');
  });

  it('G114: an elemental Attack shows its element, never the fist; tokens use the painted element rings', async () => {
    await open();
    const { enemyToken, attackIcon } = await import('../src/ui/art');
    const { artSet } = await import('../src/ui/theme');
    const { enemyCard } = await import('../src/ui/cards');
    const fist = attackIcon('physical', 15);
    for (const [id, el] of [['fire-golems', 'fire'], ['ice-mages', 'ice'], ['altem-mages', 'coldFire']] as const) {
      expect(attackIcon(el, 15)).not.toBe(fist);
      expect(enemyCard(id)).not.toContain(fist);
      if (artSet()) expect(enemyToken(id, 10)).toContain(`data-element="${el}"`);
    }
    expect(enemyCard('prowlers')).toContain(fist);
    expect(enemyToken('prowlers', 10)).not.toContain('data-element');
  });

  it('A wounded Unit says what healing it costs, and is healed from the Units tab when the Healing is there', async () => {
    const pid = await open((s, id) => { const p = s.players[id]; p.units = [{ id: 'utem-guardsmen', spent: false, wounds: 1 } as never]; p.healPoints = 1; });
    click(document.querySelector('[data-handtab="units"]'));
    const note = document.querySelector('.unitslot .healtag')!;
    expect(note.tagName).toBe('SPAN');
    expect(note.textContent).toMatch(/Needs 2 Healing · you have 1/);
    expect(pid).toBeGreaterThanOrEqual(0);
  });

  it('The kept hand size is capped, so an empty hand can never blow the panel up', async () => {
    localStorage.setItem('mw-layout', JSON.stringify({ side: 420, hand: 9 }));
    await open();
    expect(Number(document.body.style.getPropertyValue('--hand-scale'))).toBeLessThanOrEqual(2.5);
    localStorage.removeItem('mw-layout');
  });

  it('G115: the wheel zooms the map only over the map, never through something shown on top of it', async () => {
    await open();
    const wrap = document.querySelector('.mapwrap')!;
    const over = document.createElement('div');
    wrap.appendChild(over);
    const onTop = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    over.dispatchEvent(onTop);
    expect(onTop.defaultPrevented).toBe(false);
    const onMap = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    document.querySelector('#map polygon')!.dispatchEvent(onMap);
    expect(onMap.defaultPrevented).toBe(true);
  });

  it('G116: a Unit ability button says its whole cost: the mana it asks for, and that the Unit is wounded', async () => {
    const { unitAbilityNote, decisionPath } = await import('../src/ui/choices');
    const { UNIT, UNIT_ABILITIES, legalActions } = await import('../src/engine');
    const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }], totalRounds: 4 }));
    while (g.state.phase === 'tactics') g.act(g.legal()[0]);
    const s = structuredClone(g.state), p = s.players[0];
    expect(unitAbilityNote(s, 'utem-swordsmen', 0)).toBe('');
    expect(unitAbilityNote(s, 'utem-swordsmen', 1)).toBe('this Unit is wounded');
    expect(unitAbilityNote(s, 'herbalists', 0)).toBe('pay green mana');
    // Every ability with a mana cost or a self-wound says so.
    for (const id of Object.keys(UNIT)) UNIT_ABILITIES[id].forEach((ab, i) => expect(!!unitAbilityNote(s, id, i)).toBe(!!(ab.mana || ab.black || ab.woundsSelf)));
    // On the button itself.
    p.units = [{ id: 'herbalists', spent: false, wounds: 0 } as never];
    p.tokens.green = 1; p.hand = ['wound', ...p.hand];
    const heal = legalActions(s).filter((a) => a.type === 'useUnit').map((a) => decisionPath(a, s)[1]);
    expect(heal).toContain('Heal 2 (pay green mana)');
  });

  it('A Skill tile shows its picture from the top edge, and opens whole on pointing: the whole picture and all the words', async () => {
    const pid = await open((s, id) => { s.players[id].skills = [{ id: 'krang-puppet-master', flipped: false } as never]; });
    expect(pid).toBeGreaterThanOrEqual(0);
    click(document.querySelector('[data-handtab="skills"]'));
    const tile = document.querySelector<HTMLElement>('.tabcards.skills .skilltile')!;
    const { SKILL } = await import('../src/engine');
    expect(tile.querySelector('.tline')!.textContent).toBe(SKILL['krang-puppet-master'].effect);
    // The whole tile is kept for it, and no tooltip doubles it.
    expect(tile.dataset.wholetile).toBe(`${pid}-krang-puppet-master`);
    expect(tile.hasAttribute('data-tip')).toBe(false);
    // Pointing opens it over the tile (where there is a screen to measure); leaving closes it.
    const real = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = () => ({ left: 10, top: 500, right: 190, bottom: 730, width: 180, height: 230, x: 10, y: 500, toJSON: () => ({}) });
    try {
      tile.dispatchEvent(new MouseEvent('mouseenter'));
      const whole = document.querySelector('body > .tilewhole .skilltile.whole')!;
      expect(whole.querySelector('.tline')!.textContent).toBe(SKILL['krang-puppet-master'].effect);
      expect(whole.querySelector('.tline.cut')).toBeNull();
      tile.dispatchEvent(new MouseEvent('mouseleave'));
      expect(document.querySelector('.tilewhole')).toBeNull();
    } finally { Element.prototype.getBoundingClientRect = real; }
  });

  it('The Source says how many dice the hero may still use this turn', async () => {
    // On the screen: the count beside the Source, and no free die marked while one may be used.
    await open();
    expect(document.querySelector('.srcbox .srcleft')!.getAttribute('data-srcleft')).toBe('1');
    expect(document.querySelector('.srcbox .srcleft')!.textContent).toBe('1 left');
    expect(document.querySelector('.dice [data-noleft]')).toBeNull();
    const { sourceLeft } = await import('../src/ui/sourceleft');
    const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bot', hero: 'Tovak', controller: 'ai' }], totalRounds: 4 }));
    const s = structuredClone(g.state), p = s.players[0];
    expect(sourceLeft(s, p)).toMatchObject({ left: 1, of: 1 });
    p.diceUsed = 1;
    expect(sourceLeft(s, p).left).toBe(0);
    p.extraDice = 2;
    expect(sourceLeft(s, p)).toMatchObject({ left: 2, of: 3 });
    s.center.freeze = 1;
    expect(sourceLeft(s, p)).toMatchObject({ left: 1, of: 2, frozen: true });
    p.diceLocked = true;
    expect(sourceLeft(s, p).left).toBe(0);
  });

  it('With no Source dice left the count says 0 and the free dice are marked', async () => {
    await open((st, id) => { st.players[id].diceUsed = 1; });
    expect(document.querySelector('.srcbox .srcleft.none')!.textContent).toBe('0 left');
    expect(document.querySelectorAll('.dice [data-noleft]').length).toBeGreaterThan(0);
  });
});
