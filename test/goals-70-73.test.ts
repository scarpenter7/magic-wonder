// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const hover = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
const tipText = () => document.getElementById('tip')?.textContent ?? '';

async function open(visuals = 'midjourney', arrange?: (s: GameState, pid: number) => void): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && ![2, 3].includes(a.tactic)) ?? g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  arrange?.(s, pid);
  localStorage.setItem('mw-visuals', visuals);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('G73: every action button explains itself', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  for (const visuals of ['midjourney', 'drawn']) {
    it(`Rest, its choices, End turn and Undo say what they do (${visuals})`, async () => {
      await open(visuals);
      const rest = [...document.querySelectorAll<HTMLElement>('.turnbox button')].find((b) => b.textContent!.trim().startsWith('Rest'))!;
      hover(rest);
      expect(tipText()).toContain('Resting is your action for this turn');
      expect(tipText()).toContain('slow recovery');
      expect(tipText()).toContain('not healed away');
      click(rest);
      hover(document.querySelector('.turnbox .actions.rest [data-act]'));
      expect(tipText()).toContain('Resting is your action');
      hover(document.getElementById('undo'));
      expect(tipText()).toMatch(/Takes back your latest step it can/);
      // After a card is played, End turn explains itself too.
      click(document.querySelector('.turnbox .actions.rest .back'));
      click(document.querySelector('.hand .card .sidetab'));
      const line = document.querySelector('.hand .sidemenu button');
      if (line) click(line);
      const end = [...document.querySelectorAll<HTMLElement>('.turnbox [data-act]')].find((b) => /Finish actions/.test(b.textContent ?? ''))!;
      hover(end);
      // The step that finishes the actions is not called End turn: that is only the last click (Sam, 2026-12-06).
      expect(tipText()).toContain('You are done acting this turn');
      expect(tipText()).toContain('End turn is the last button');
    });
  }
});

describe('G70: a Unit card shows its Armor and resistances plainly', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('in the Midjourney set: a shield with the Armor, a mark for each resistance, each explained on pointing', async () => {
    const { UNIT } = await import('../src/engine');
    const tough = Object.keys(UNIT).find((k) => UNIT[k].resistances.length >= 2)!;
    await open('midjourney', (s, pid) => { s.players[pid].units = [{ id: tough, spent: false, wounds: 0 } as never]; s.offers.units = [tough, ...s.offers.units.slice(1)]; });
    click(document.querySelector('.handtabs [data-handtab="units"]'));
    const card = document.querySelector('.tabcards .face.ucard')!;
    const arm = card.querySelector('.ustats .uarm')!;
    expect(arm.textContent).toBe(String(UNIT[tough].armor));
    hover(arm);
    expect(tipText()).toContain(`Armor ${UNIT[tough].armor}`);
    expect(tipText()).toContain('before it is wounded');
    const marks = [...card.querySelectorAll('.ustats .resmark')];
    expect(marks.length).toBe(UNIT[tough].resistances.length);
    hover(marks[0]);
    expect(tipText()).toMatch(/^Resists /);
    hover(card.querySelector('.badge.cost'));
    expect(tipText()).toContain('Influence');
    hover(card.querySelector('.sites'));
    expect(tipText()).toMatch(/Recruited at a /);
    // In the offer too.
    expect(document.querySelector('.offers .face.ucard .ustats .uarm')).not.toBeNull();
  });
});

describe('G74: a Spell\'s basic emblem', () => {
  it('is drawn as one of the strong effect\'s emblems, so its crystal sits in the same setting', async () => {
    vi.resetModules();
    const { cardFace } = await import('../src/ui/cards');
    const { CARDS } = await import('../src/engine');
    const spell = Object.keys(CARDS).find((k) => CARDS[k].type === 'spell')!;
    document.body.innerHTML = cardFace(spell, { cls: 'big' });
    const top = document.querySelector('.rule.top')!;
    const pair = document.querySelectorAll('.rule.two .emb');
    expect(top.querySelector('.emb > .pay svg')).not.toBeNull();
    expect(pair[0].querySelector('.pay svg')!.getAttribute('width')).toBe(top.querySelector('.pay svg')!.getAttribute('width'));
  });
});

describe('G80: long card text ends in an ellipsis; the whole text opens over the card on pointing', () => {
  it('keeps one height per kind and size, with no scroll bar, and a cut effect clamped', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    for (const rule of ['.face:not(.mini) { height: var(--fh-card); }', '.face.big { height: var(--fh-big); }', '.face.ucard:not(.mini) { height: var(--fh-unit); }']) expect(css).toContain(rule);
    expect(css).toContain('.face:not(.mini) .cfx { min-height: 0; overflow: visible; }');
    expect(css).not.toMatch(/\.cfx \{[^}]*overflow-y: auto/);
    expect(css).toMatch(/\.fx\.cut \{[^}]*-webkit-box-orient: vertical;[^}]*text-overflow: ellipsis/);
  });

  const layout = (box: HTMLElement, heights: number[], room: number) => {
    const set = (el: HTMLElement, k: string, v: number) => Object.defineProperty(el, k, { configurable: true, get: () => v });
    set(box, 'clientHeight', room);
    let top = 0;
    [...box.children].forEach((c, i) => { set(c as HTMLElement, 'offsetTop', top); set(c as HTMLElement, 'offsetHeight', heights[i]); top += heights[i]; });
  };

  it('cuts the longest effect line by line until both fit, never below a line, and opens the whole text over the card', async () => {
    vi.resetModules();
    const { cutCards, wireCutCards } = await import('../src/ui/cardcut');
    document.body.innerHTML = '<div class="face card"><div class="cart">pic</div><div class="cfx"><div class="fx" style="line-height:10px">a</div><div class="rule"></div><div class="fx" style="line-height:10px">b</div></div></div><div class="face card short"><div class="cfx"><div class="fx" style="line-height:10px">c</div></div></div>';
    const [box, small] = [...document.querySelectorAll<HTMLElement>('.cfx')];
    layout(box, [60, 10, 30], 70);
    layout(small, [20], 70);
    cutCards(document);
    const [a, b] = [...box.querySelectorAll<HTMLElement>('.fx')];
    expect(a.classList.contains('cut')).toBe(true);
    expect(a.style.getPropertyValue('-webkit-line-clamp')).toBe('3');
    expect(b.classList.contains('cut')).toBe(false);
    expect(box.closest('.face')!.classList.contains('textcut')).toBe(true);
    expect(small.closest('.face')!.classList.contains('textcut')).toBe(false);
    wireCutCards(document);
    const face = box.closest<HTMLElement>('.face')!;
    face.dispatchEvent(new PointerEvent('pointerenter'));
    // Laid over the page at the card's place, so a scrolling row of cards cannot clip it.
    const full = document.querySelector('body > .face.fullface')!;
    expect(full.classList.contains('card')).toBe(true);
    expect(full.querySelector('.cfx.cfxfull .fx.cut')).toBeNull();
    expect(full.querySelectorAll('.cfxfull .fx').length).toBe(2);
    expect(full.textContent).not.toContain('pic');
    face.dispatchEvent(new PointerEvent('pointerleave'));
    expect(document.querySelector('.fullface')).toBeNull();
  });

  it('in hand, each part of the whole text plays its half', async () => {
    vi.resetModules();
    const { cutCards, wireCutCards } = await import('../src/ui/cardcut');
    document.body.innerHTML = '<div class="hand"><div class="face card halves"><div class="cfx"><div class="fx" style="line-height:10px">a</div><div class="rule"></div><div class="fx" style="line-height:10px">b</div></div><div class="zone basic"><span class="zlabel">Basic</span></div><div class="zone strong"><span class="zlabel">Strong</span></div></div></div>';
    const box = document.querySelector<HTMLElement>('.cfx')!;
    layout(box, [60, 10, 60], 70);
    cutCards(document);
    wireCutCards(document);
    const face = document.querySelector<HTMLElement>('.face')!;
    face.dispatchEvent(new PointerEvent('pointerenter'));
    const played: string[] = [];
    face.querySelectorAll<HTMLElement>(':scope > .zone').forEach((z) => z.addEventListener('click', () => played.push(z.classList.contains('strong') ? 'strong' : 'basic')));
    const halves = [...document.querySelectorAll<HTMLElement>('body > .fullface .fullhalf')];
    expect(halves.map((h) => h.textContent)).toEqual(['Basic', 'Strong']);
    halves[1].click();
    halves[0].click();
    expect(played).toEqual(['strong', 'basic']);
  });

  it('stays closed over a card whose menu is open, so the menu can be read and clicked (found in the tutorial)', async () => {
    vi.resetModules();
    const { cutCards, wireCutCards } = await import('../src/ui/cardcut');
    document.body.innerHTML = '<div class="hand"><div class="face card halves menu"><div class="cfx"><div class="fx" style="line-height:10px">a</div><div class="rule"></div><div class="fx" style="line-height:10px">b</div></div><div class="zone basic"></div><div class="zone strong"></div><div class="sidemenu paymenu"><button>White die</button></div></div></div>';
    layout(document.querySelector<HTMLElement>('.cfx')!, [60, 10, 60], 70);
    cutCards(document);
    wireCutCards(document);
    document.querySelector<HTMLElement>('.face')!.dispatchEvent(new PointerEvent('pointerenter'));
    expect(document.querySelector('.fullface')).toBeNull();
  });
});

describe('G72: at a site, every option is listed, with why one cannot be taken', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  const atVillage = (influence: number, wounds = 0) => (s: GameState, pid: number) => {
    const k = Object.keys(s.hexes).find((key) => s.hexes[key].site === 'village')!;
    const [q, r] = k.split(',').map(Number);
    const p = s.players[pid];
    p.q = q; p.r = r;
    p.influencePoints = influence;
    p.reputation = 0;
    p.hand = [...p.hand.slice(0, 5 - wounds), ...Array(wounds).fill('wound')];
  };

  it('lists recruiting, healing and plunder at a village, greys what cannot be done with the reason, and Recruit opens only the village\'s Units', async () => {
    const { UNIT } = await import('../src/engine');
    await open('midjourney', atVillage(4));
    const box = document.querySelector('.turnbox .sitebox')!;
    expect(box.querySelector('h3')!.textContent).toContain('At the village');
    const rows = [...box.querySelectorAll('.siteopt')].map((r) => r.querySelector('button')!.textContent!.trim());
    expect(rows).toEqual(['Recruit', 'Buy healing', 'Plunder']);
    const heal = [...box.querySelectorAll('.siteopt')].find((r) => r.textContent!.includes('Buy healing'))!;
    expect(heal.classList.contains('off')).toBe(true);
    expect(heal.querySelector('.sitewhy')!.textContent).toBe('No Wounds to heal');
    // Recruit opens the Units this kind of place recruits, and none of any other.
    click(box.querySelector('[data-siteopt="recruit"]'));
    const view = document.querySelector('.recruitview')!;
    const names = [...view.querySelectorAll('.recruitcard .cname')].map((n) => n.textContent);
    const offer = JSON.parse(localStorage.getItem('mw-save')!).state.offers.units as string[];
    expect(names.length).toBe(offer.filter((id) => UNIT[id].recruitAt.includes('village' as never)).length);
    for (const n of names) expect(offer.some((id) => UNIT[id].name === n && UNIT[id].recruitAt.includes('village' as never))).toBe(true);
    // One that costs more than there is to spend says so.
    const dear = [...view.querySelectorAll('.recruitcard.off .sitewhy')].map((x) => x.textContent);
    for (const d of dear) expect(d).toMatch(/Needs \d+ Influence \(you have 4\)|offered twice/);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.recruitview')).toBeNull();
  });

  it('says why when the locals will not deal, and asks which Unit to disband when no command token is free', async () => {
    await open('midjourney', (s, pid) => { atVillage(9, 1)(s, pid); s.offers.units = ['peasants', 'herbalists']; s.players[pid].units = [{ id: 'peasants', spent: false, wounds: 0 } as never]; });
    const box = document.querySelector('.turnbox .sitebox')!;
    const heal = [...box.querySelectorAll('.siteopt')].find((r) => r.textContent!.includes('Buy healing'))!;
    expect(heal.classList.contains('off')).toBe(false);
    click(box.querySelector('[data-siteopt="recruit"]'));
    const pick = document.querySelector<HTMLElement>('.recruitview [data-recruitpick]')!;
    expect(pick.textContent).toContain('disbanding one of yours');
    click(pick);
    expect(document.querySelector('.recruitview .pilehead')!.textContent).toMatch(/Disband which Unit to make room for/);
    const disband = document.querySelector<HTMLElement>('.recruitview [data-act]')!;
    expect(disband.textContent).toContain('Disband Peasants');
  });

  it('greys every option when Reputation makes the locals refuse', async () => {
    await open('midjourney', (s, pid) => { atVillage(9, 1)(s, pid); s.players[pid].reputation = -7; });
    const why = [...document.querySelectorAll('.turnbox .sitebox .siteopt .sitewhy')].map((x) => x.textContent);
    expect(why.slice(0, 2).every((w) => /refuse to deal with you \(Reputation -7\)/.test(w ?? ''))).toBe(true);
  });
});

describe('G81: an enemy\'s traits as icons, and Fame with the laurel', () => {
  it('shows every trait as its painted icon with its name and help, and Fame with the laurel, in the Midjourney set', async () => {
    vi.resetModules();
    localStorage.setItem('mw-visuals', 'midjourney');
    const { enemyCard, traitRow } = await import('../src/ui/cards');
    const { ENEMY } = await import('../src/engine');
    const { extraOf } = await import('../src/ui/painted');
    const id = Object.keys(ENEMY).find((k) => ENEMY[k].abilities.includes('brutal') && ENEMY[k].resistances.includes('physical'))!;
    document.body.innerHTML = enemyCard(id);
    const traits = [...document.querySelectorAll('.traitrow .trait')];
    const names = traits.map((t) => t.textContent);
    expect(names).toContain('Brutal');
    expect(names).toContain('Resists Physical');
    expect(names[0]).toMatch(/attack$/);
    for (const t of traits) { expect(t.querySelector('svg')).not.toBeNull(); expect(t.getAttribute('data-kw')).toBeTruthy(); }
    expect(document.body.textContent).not.toMatch(/Abilities:/);
    const fame = [...document.querySelectorAll('.stats .stat')].find((s) => s.textContent!.includes('Fame'))!;
    expect(fame.innerHTML).toContain(extraOf('icon-fame')!.slice(0, 40));
    // Every kind there is has its icon.
    document.body.innerHTML = traitRow({ attack: 'coldFire', abilities: ['fortified', 'swift', 'brutal', 'poison', 'paralyze', 'summon', 'cumbersome'], resists: ['physical', 'fire', 'ice'] });
    expect(document.querySelectorAll('.trait.plain').length).toBe(0);
    expect(document.querySelectorAll('.trait svg').length).toBe(11);
  });
});

describe('G68 and G71, UI\'s parts', () => {
  it('stands a hero in the painted frame, and names places with their painted icons', async () => {
    vi.resetModules();
    localStorage.setItem('mw-visuals', 'midjourney');
    const { heroPiece } = await import('../src/ui/figures');
    const { placeIcon } = await import('../src/ui/art');
    const piece = heroPiece('Tovak', '#3b7bd8');
    expect(piece).toContain('class="heroframe"');
    expect(piece).toContain('drop-shadow(0 0 1.4px #3b7bd8)');
    for (const site of ['village', 'monastery', 'mageTower', 'keep', 'city', 'mine', 'glade', 'ruins', 'dungeon', 'tomb', 'den', 'spawningGrounds', 'portal']) expect(placeIcon(site), site).toContain('siteicon');
  });
});
