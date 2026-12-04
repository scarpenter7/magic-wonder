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
      expect(tipText()).toMatch(/Takes back your last step/);
      // After a card is played, End turn explains itself too.
      click(document.querySelector('.turnbox .actions.rest .back'));
      click(document.querySelector('.hand .card .sidetab'));
      const line = document.querySelector('.hand .sidemenu button');
      if (line) click(line);
      const end = [...document.querySelectorAll<HTMLElement>('.turnbox [data-act]')].find((b) => /End turn/.test(b.textContent ?? ''))!;
      hover(end);
      expect(tipText()).toContain('Ends your turn');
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

describe('G75: every card keeps one height; long text scrolls inside it', () => {
  it('sets one height per kind and size, and lets the effects box scroll', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    for (const rule of ['.face:not(.mini) { height: var(--fh-card); }', '.face.big { height: var(--fh-big); }', '.face.ucard:not(.mini) { height: var(--fh-unit); }']) expect(css).toContain(rule);
    expect(css).toMatch(/\.face:not\(\.mini\) \.cfx \{[^}]*overflow-y: auto/);
    expect(css).toMatch(/\.face:not\(\.mini\) \.fx \{[^}]*line-clamp: unset/);
  });

  it('marks a box that holds more than it shows, fades it until the end, and turns the wheel into its scroll', async () => {
    vi.resetModules();
    const { markScrolls, wireCardWheel } = await import('../src/ui/cardscroll');
    document.body.innerHTML = '<div class="face card"><div class="cfx"><div class="fx">a</div><div class="rule"></div><div class="fx">b</div></div></div><div class="face card short"><div class="cfx"><div class="fx">c</div></div></div>';
    const [box, small] = [...document.querySelectorAll<HTMLElement>('.cfx')];
    const set = (el: HTMLElement, k: string, v: number) => Object.defineProperty(el, k, { configurable: true, get: () => v });
    set(box, 'clientHeight', 100);
    set(small, 'clientHeight', 100);
    const kids = [...box.children] as HTMLElement[];
    kids.forEach((c, i) => { set(c, 'offsetTop', i * 70); set(c, 'offsetHeight', 60); });
    set(small.children[0] as HTMLElement, 'offsetTop', 0);
    set(small.children[0] as HTMLElement, 'offsetHeight', 40);
    let moved = 0;
    markScrolls(document, () => moved++);
    expect(box.classList.contains('scrolls')).toBe(true);
    expect(box.classList.contains('atend')).toBe(false);
    expect(small.classList.contains('scrolls')).toBe(false);
    wireCardWheel();
    const wheel = new WheelEvent('wheel', { deltaY: 200, bubbles: true, cancelable: true });
    box.children[0].dispatchEvent(wheel);
    expect(wheel.defaultPrevented).toBe(true);
    expect(box.scrollTop).toBeGreaterThan(0);
    box.dispatchEvent(new Event('scroll'));
    expect(box.classList.contains('atend')).toBe(true);
    expect(moved).toBe(1);
    // Over a card that does not scroll, the wheel is left alone.
    const free = new WheelEvent('wheel', { deltaY: 200, bubbles: true, cancelable: true });
    small.dispatchEvent(free);
    expect(free.defaultPrevented).toBe(false);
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
