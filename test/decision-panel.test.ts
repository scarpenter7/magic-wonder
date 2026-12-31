// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, SKILL_EFFECTS, UNIT, applyAction, createGame, legalActions, type Action, type GameState, type Player } from '../src/engine';
import { decisionPath, distinct, isPay, openingPath, spends } from '../src/ui/choices';
import { optionLists } from '../src/ui/options';
import { panelView } from '../src/ui/panel';
import { answers, cancel, closed, go, goButton, label, option, panel, pick, questions, tips } from './panel';

// "For every card with intermediate decisions, I want a dedicated pop up panel to guide the player thru the decisions"
// (Sam, 2026-12-29), "hideable so you can see what's behind it", with a banner over the map for its abilities; and "the
// panel should tell you before you pick which mana to pay the benefits of it's green" (2026-12-30).

type Phase = 'ranged' | 'block' | 'attack' | null;
function at(phase: Phase, tweak: (p: Player, s: GameState) => void, time: 'day' | 'night' = 'day'): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.time = time;
  s.turnIndex = s.turnOrder.indexOf(0);
  Object.assign(s.players[0], { hand: ['march'], deck: ['stamina', 'promise', 'march', 'stamina'], discard: [], units: [], skills: [], crystals: { red: 1, blue: 1, green: 1, white: 1 }, tokens: { red: 0, blue: 0, green: 0, white: 0 } });
  s.source.forEach((d) => { d.takenBy = 1; });
  tweak(s.players[0], s);
  if (!phase) return s;
  Object.assign(s.hexes['1,0'], { enemy: 'prowlers', rampaging: 'orc' });
  s = structuredClone(applyAction(s, { type: 'challenge', targets: ['1,0'] }).state);
  s.combat!.enemies.push({ ...s.combat!.enemies[0], enemyId: 'fire-mages', hexKey: null });
  s.combat!.phase = phase;
  return s;
}
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
const key = (k: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
const card = (id: string) => document.querySelector(`.hand .card[data-cardid="${id}"]`);
const half = (id: string, mode: 'basic' | 'strong') => card(id)!.querySelector(`.zone.${mode}`);
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const mine = () => saved().players[0];
const small = (what: string): string => [...option(what).querySelectorAll('small')].map((x) => x.textContent).join(' / ');
const skill = (id: string) => ({ id, flipped: false }) as never;
const useSkill = (): void => { click(document.querySelector('.handtabs [data-handtab="skills"]')); click(document.querySelector('.tabcards [data-tabuse]')); };

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  vi.useFakeTimers();
  vi.resetModules();
  localStorage.clear();
});

describe('the panel', () => {
  it('can be hidden to see what is behind it, and comes back with the answers kept', async () => {
    await show(at(null, (p) => { p.hand = ['improvisation', 'march', 'rage']; }));
    click(half('improvisation', 'basic'));
    pick('Rage');
    click(document.querySelector('[data-panelhide]'));
    expect(panel()).toBeNull();
    expect(document.querySelector('.panelbar')!.textContent).toContain('Improvisation');
    expect(mine().hand).toEqual(['improvisation', 'march', 'rage']);
    click(document.querySelector('[data-panelshow]'));
    expect(panel()!.querySelector('.opt.on')!.getAttribute('aria-label')).toBe('Rage');
    // Esc puts it all back; Enter is the last button.
    key('Escape');
    expect(panel()).toBeNull();
    expect(mine().hand.length).toBe(3);
    click(half('improvisation', 'basic'));
    pick('Rage', 'Influence 3');
    key('Enter');
    expect(mine().hand).toEqual(['march']);
    expect(mine().influencePoints).toBe(3);
  });

  it('takes an answer from the hand and from an enemy\'s row', async () => {
    await show(at('block', (p) => { p.hand = ['swift-reflexes', 'march']; }));
    click(half('swift-reflexes', 'basic'));
    expect(panel()!.parentElement!.matches('.side')).toBe(true);
    // What each enemy comes to is said before one is picked.
    expect(small('Prowlers')).toContain('Attack 4 becomes 3');
    expect(small('Fire Mages')).toContain('Attack 6 becomes 5');
    click(document.querySelectorAll('.cerow [data-rowtarget]')[1]);
    expect(label(panel()!.querySelector('.opt.on')!)).toBe('Fire Mages');
    expect(saved().combat!.enemies[1].attackBonus).toBe(0);
    go();
    expect(saved().combat!.enemies[1].attackBonus).toBe(-1);
  });

  it('shows no help of its own over an answer: it would cover the last button while the pointer is on the answer', async () => {
    await show(at(null, (p) => { p.hand = ['march', 'wound']; p.skills = [skill('braevalar-regenerate')]; }));
    useSkill();
    const { showTip } = await import('../src/ui/tooltip');
    showTip(option('Green crystal'));
    expect(document.getElementById('tip')?.textContent ?? '').toBe('');
    expect(option('Green crystal').querySelector('[data-kw]:not(.lock)')).toBeNull();
  });

  it('says of an element which enemies halve it', async () => {
    await show(at('attack', (p) => { p.hand = ['march']; p.skills = [skill('arythea-hot-swordsmanship')]; }));
    useSkill();
    expect(small('Attack 2')).toBe('');
    expect(small('Fire Attack 2')).toBe('Counts for half against Fire Mages');
  });

  it('Druidic Paths asks which terrain costs less this turn, with what each costs now and then', async () => {
    await show(at(null, (p) => { p.hand = ['druidic-paths', 'march']; }));
    click(half('druidic-paths', 'strong'));
    expect(questions()).toEqual(['Which terrain costs less this turn?']);
    expect(answers()).toEqual(['Plains', 'Hills', 'Forest', 'Wasteland', 'Desert', 'Swamp']);
    expect(small('Forest')).toBe('3 Move now, 2 this turn');
    expect(small('Plains')).toBe('Stays at 2 Move');
    pick('Forest');
    go();
    expect(mine().movePoints).toBe(4);
  });

  it('Maximal Effect goes one time at a time, each with the panel, and cannot be left halfway', async () => {
    await show(at(null, (p) => { p.hand = ['maximal-effect', 'tranquility', 'wound', 'march']; }));
    click(half('maximal-effect', 'basic'));
    pick('Tranquility', 'Draw 1');
    go();
    vi.advanceTimersByTime(3000);
    expect(panel()!.textContent).toContain('Time 2 of 3');
    expect(panel()!.querySelector('[data-closechoices]')).toBeNull();
    expect(mine().hand.length).toBe(3);
    pick('Heal 1');
    go();
    vi.advanceTimersByTime(3000);
    expect(panel()!.textContent).toContain('Time 3 of 3');
  });

  it('Call to Glory opens the recruit panel, every Unit free', async () => {
    await show(at(null, (p, s) => { p.hand = ['call-to-arms', 'march']; p.blackTokens = 1; s.offers.units = ['peasants', 'foresters']; }, 'night'));
    click(half('call-to-arms', 'strong'));
    if (document.querySelector('.paypop button')) click(document.querySelector('.paypop button'));
    const view = document.querySelector('[data-gloryview]')!;
    expect(view.textContent).toContain('recruit one Unit for free');
    const free = [...view.querySelectorAll('[data-act]')].filter((b) => b.textContent!.includes('Recruit for free'));
    expect(free.length).toBe(2);
    const influence = mine().influencePoints;
    click(free[0]);
    expect(mine().units.map((u) => u.id)).toEqual(['peasants']);
    expect(mine().influencePoints).toBe(influence);
  });
});

describe('cards of the map', () => {
  it('a banner over the map names the ability in use, the spaces it reaches are lit, and one click lands', async () => {
    await show(at(null, (p) => { p.hand = ['wings-of-wind', 'march']; p.movePoints = 3; }));
    click(half('wings-of-wind', 'basic'));
    if (document.querySelector('.paypop button')) click(document.querySelector('.paypop button'));
    const banner = () => document.querySelector('[data-mapbanner]');
    expect(banner()!.querySelector('b')!.textContent).toBe('Using Wings of Wind map ability');
    expect(mine().hand).toContain('wings-of-wind');
    const lit = document.querySelectorAll('#map polygon.hex.go');
    expect(lit.length).toBeGreaterThan(0);
    const from = `${mine().q},${mine().r}`;
    click(lit[0]);
    vi.advanceTimersByTime(5000);
    expect(`${mine().q},${mine().r}`).not.toBe(from);
    expect(mine().hand).not.toContain('wings-of-wind');
    expect(banner()).toBeNull();
  });

  it('cancelling puts the card back; with nowhere to land it cannot be played, and says why', async () => {
    await show(at(null, (p) => { p.hand = ['underground-travel', 'wings-of-wind']; p.movePoints = 0; }));
    expect(half('wings-of-wind', 'basic')!.classList.contains('none')).toBe(true);
    expect(card('wings-of-wind')!.textContent).toContain('Needs Move first: 1 for each space');
    click(half('underground-travel', 'basic'));
    if (document.querySelector('.paypop button')) click(document.querySelector('.paypop button'));
    expect(document.querySelector('[data-mapbanner] b')!.textContent).toBe('Using Underground Travel map ability');
    cancel();
    expect(document.querySelector('[data-mapbanner]')).toBeNull();
    expect(mine().hand).toEqual(['underground-travel', 'wings-of-wind']);
  });
});

describe('Skills', () => {
  it("Regenerate asks for the mana first, and says before that what green mana brings", async () => {
    await show(at(null, (p) => { p.hand = ['march', 'wound']; p.skills = [skill('braevalar-regenerate')]; }));
    useSkill();
    expect(tips()[0]).toBe('Green mana also draws a card. Any other colour only heals, unless you have the lowest Fame');
    expect(questions()).toEqual(['What do you pay with?']);
    // What brings the card stands first and is marked.
    expect(answers()).toEqual(['Green crystal', 'Red crystal', 'Blue crystal', 'White crystal']);
    expect(option('Green crystal').classList.contains('best')).toBe(true);
    expect(small('Green crystal')).toContain('→ heal 1 and draw a card');
    expect(small('Red crystal')).toContain('→ heal 1 only');
    expect(small('Green crystal')).toContain('You have 1');
    expect(small('Green crystal')).toContain('Cannot be undone');
    pick('Green crystal');
    go();
    expect(mine().hand).toEqual(['march', expect.any(String)]);
    expect(mine().hand).not.toContain('wound');
    expect(mine().crystals.green).toBe(0);
  });

  it('says what green would bring even with none to pay with, and never spends the one mana there is unasked', async () => {
    await show(at(null, (p) => { p.hand = ['march', 'wound']; p.skills = [skill('braevalar-regenerate')]; p.crystals = { red: 1, blue: 0, green: 0, white: 0 }; }));
    useSkill();
    expect(tips()[0]).toContain('Green mana also draws a card, but you have no green mana to pay with');
    expect(answers()).toEqual(['Red crystal']);
    expect(mine().crystals.red).toBe(1);
    cancel();
    expect(mine().hand).toContain('wound');
  });

  it('says so where the lowest Fame makes every colour draw', async () => {
    await show(at(null, (p, s) => { p.hand = ['march', 'wound']; p.skills = [skill('krang-regenerate')]; s.players[1].fame = 5; }));
    useSkill();
    expect(tips()[0]).toBe('You have the lowest Fame, so any colour of mana also draws a card');
  });

  it('Secret Ways asks for the blue mana first, what it adds beside going without', async () => {
    await show(at(null, (p) => { p.hand = ['march']; p.skills = [skill('braevalar-secret-ways')]; }));
    useSkill();
    expect(questions()).toEqual(['Do you pay one mana more?']);
    expect(small('No, nothing more')).toBe('Get Move 1');
    expect(small('Yes, blue crystal')).toContain('→ cross lakes for 2 Move this turn and get Move 1');
  });
});

describe('every card, Skill and Unit', () => {
  const all: [string, (p: Player) => void][] = [
    ...Object.keys(CARDS).filter((id) => id !== 'wound').map((id): [string, (p: Player) => void] => [id, (p) => { p.hand = [id, 'tranquility', 'rage', 'wound']; }]),
    ...Object.keys(SKILL_EFFECTS).map((id): [string, (p: Player) => void] => [id, (p) => { p.hand = ['march', 'wound']; p.skills = [skill(id)]; }]),
    ...Object.keys(UNIT).map((id): [string, (p: Player) => void] => [id, (p) => { p.units = [{ id, spent: false, wounds: 0, damaged: false } as never]; }]),
  ];
  for (const phase of [null, 'ranged', 'block', 'attack'] as const) for (const time of ['day', 'night'] as const) {
    it(`every way to use it can be reached through its questions, each a whole question, with no mana or card given up unsaid (${phase ?? 'map'}, ${time})`, () => {
      for (const [id, tweak] of all) {
        const s = at(phase, (p, g) => { tweak(p); p.blackTokens = 1; g.source.forEach((d, i) => { d.takenBy = null; d.color = (['gold', 'red', 'green', 'black'] as const)[i % 4]; }); }, time);
        const groups = new Map<string, Action[]>();
        for (const a of legalActions(s)) {
          const k = a.type === 'playCard' && a.handIndex === 0 && !a.mode.startsWith('sideways') ? a.mode : a.type === 'useSkill' || a.type === 'useUnit' ? a.type : '';
          if (k) groups.set(k, [...(groups.get(k) ?? []), a]);
        }
        for (const [kind, acts] of groups) {
          const where = `${id} ${kind}`;
          const opening = openingPath(acts, s);
          if (!opening) { if (kind === 'useSkill') expect(decisionPath(acts[0], s).some((x) => isPay(x) || spends(x)), where).toBe(false); continue; }
          const leaves = distinct(acts.map((a, index) => ({ a, index, text: '', path: decisionPath(a, s), lists: optionLists(a, s) })), s);
          const reached = new Set<number>();
          const walk = (picks: string[], depth = 0): void => {
            const v = panelView(leaves, picks, s);
            expect(v.steps.length, where).toBeGreaterThan(0);
            for (const st of v.steps) {
              expect(st.ask, where).toMatch(/\?$/);
              const words = st.options.map((o) => o.text);
              expect(new Set(words).size, `${where}: ${words}`).toBe(words.length);
              expect(st.ask === 'Which Unit?' && words.some((w) => /^Heal \d/.test(w)), where).toBe(false);
            }
            if (v.done) { reached.add(v.done.index); }
            if (depth > 6) return;
            const next = v.steps.find((st) => !st.answered);
            if (next) for (const o of next.options) walk(o.path, depth + 1);
          };
          walk(opening);
          expect([...reached].sort((a, b) => a - b), where).toEqual([...new Set(leaves.map((l) => l.index))].sort((a, b) => a - b));
        }
      }
    }, 120000);
  }
});
