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
