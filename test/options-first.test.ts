// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, SKILL_EFFECTS, UNIT, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState, type Player } from '../src/engine';
import { decisionPath, openingPath } from '../src/ui/choices';
import { optionLists } from '../src/ui/options';

// "there should be a confirm button when playing tranquility to bring up the list of options and if that option is
// disabled (for healing) it should be a disabled button with a reason. Not a sudden draw card that cannot be undone"
// (Sam, 2026-12-29). A card half, Skill or Unit with other options than the one it can be used for now shows them all.

type Phase = 'ranged' | 'block' | 'attack' | null;
/** Sam to act: on the map, or in a fight with Prowlers in this phase. */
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
  s.combat!.phase = phase;
  return s;
}

async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const click = (el: Element | null | undefined, more: MouseEventInit = {}) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...more })); };
const half = (card: string, mode: 'basic' | 'strong') => document.querySelector(`.hand .card[data-cardid="${card}"] .zone.${mode}`);
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const mine = () => saved().players[0];
const list = () => document.querySelector('.tray .choices');
const words = (b: Element) => b.textContent!.replace(/[▸\s]+/g, ' ').trim();
const open = () => [...list()!.querySelectorAll('[data-act], .branch')].map(words);
const closed = () => [...list()!.querySelectorAll<HTMLButtonElement>('button.closedopt')].map((b) => { expect(b.disabled).toBe(true); return [b.querySelector('small')!.previousSibling!.textContent, b.querySelector('small')!.textContent]; });

describe('a card shows its options before it does one of them', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  for (const phase of ['ranged', 'block', 'attack'] as const) it(`Tranquility in a fight: nothing is drawn until Draw is clicked (${phase})`, async () => {
    await show(at(phase, (p) => { p.hand = ['tranquility', 'march', 'wound']; }));
    click(half('tranquility', 'basic'));
    expect(mine().hand).toEqual(['tranquility', 'march', 'wound']);
    expect(open()).toEqual(['Draw 1']);
    expect(closed()).toEqual([['Heal 1', 'Not during a fight']]);
    // A click on the closed one does nothing; the list can be put away, with the card still in hand.
    click(list()!.querySelector('.closedopt'));
    click(list()!.querySelector('[data-closechoices]'));
    expect(list()).toBeNull();
    expect(mine().hand).toEqual(['tranquility', 'march', 'wound']);
    click(half('tranquility', 'basic'));
    click(list()!.querySelector('[data-act]'));
    expect(mine().hand.length).toBe(3);
    expect(mine().deck.length).toBe(3);
  });

  it('its strong half asks after it is paid for, and the mana is spent only with the draw', async () => {
    await show(at('block', (p) => { p.hand = ['tranquility', 'march']; }));
    click(half('tranquility', 'strong'));
    click(document.querySelector('.paypop button'));
    expect(mine().hand).toEqual(['tranquility', 'march']);
    expect(mine().crystals.green).toBe(1);
    expect(open()).toEqual(['Draw 2']);
    expect(closed()).toEqual([['Heal 2', 'Not during a fight']]);
    click(list()!.querySelector('[data-act]'));
    expect(mine().hand.length).toBe(3);
    expect(mine().crystals.green).toBe(0);
  });

  it('a double click opens the list and draws nothing', async () => {
    await show(at('block', (p) => { p.hand = ['tranquility', 'march']; }));
    vi.advanceTimersByTime(2000);
    const spot = { clientX: 400, clientY: 700 };
    click(half('tranquility', 'basic'), { ...spot, detail: 1 });
    click(list()!.querySelector('[data-act]'), { ...spot, detail: 2 });
    expect(mine().hand).toEqual(['tranquility', 'march']);
    expect(open()).toEqual(['Draw 1']);
    // A click somewhere else at once is meant, and so is one a moment later.
    click(list()!.querySelector('[data-act]'), { clientX: 500, clientY: 500, detail: 1 });
    expect(mine().deck.length).toBe(3);
  });

  it('nor does the double click that pays for it', async () => {
    await show(at('block', (p) => { p.hand = ['tranquility', 'march']; }));
    click(half('tranquility', 'strong'));
    vi.advanceTimersByTime(2000);
    const spot = { clientX: 400, clientY: 600 };
    click(document.querySelector('.paypop button'), { ...spot, detail: 1 });
    click(list()!.querySelector('[data-act]'), { ...spot, detail: 2 });
    expect(mine().hand).toEqual(['tranquility', 'march']);
    vi.advanceTimersByTime(600);
    click(list()!.querySelector('[data-act]'), { ...spot, detail: 1 });
    expect(mine().hand.length).toBe(3);
  });

  it('out of a fight both are there, as before; a card with one effect is still played at once', async () => {
    await show(at(null, (p) => { p.hand = ['tranquility', 'march', 'wound']; }));
    click(half('tranquility', 'basic'));
    expect(open()).toEqual(['Heal 1', 'Draw 1']);
    expect(closed()).toEqual([]);
    click(half('march', 'basic'));
    expect(mine().hand).toEqual(['tranquility', 'wound']);
    expect(mine().movePoints).toBe(2);
  });

  it('Tranquility played by way of Concentration has its list too', async () => {
    await show(at('block', (p) => { p.hand = ['concentration', 'tranquility', 'rage']; }));
    click(half('concentration', 'strong'));
    click(document.querySelector('.paypop button'));
    if (open().length > 1) { expect(open()).toContain('Tranquility'); click([...list()!.querySelectorAll('.branch')].find((b) => words(b) === 'Tranquility')); }
    expect(mine().hand.length).toBe(3);
    expect(open()).toEqual(['Draw 2']);
    expect(closed()).toEqual([['Heal 2', 'Not during a fight']]);
  });

  it('Improvisation says beside the cards to discard what they cannot be had for now', async () => {
    await show(at('attack', (p) => { p.hand = ['improvisation', 'march', 'promise']; }));
    click(half('improvisation', 'basic'));
    expect(open()).toEqual(['March', 'Promise']);
    expect(words(list()!.querySelector('.then')!)).toBe('→ Attack 3');
    expect(closed()).toEqual([['Move 3', 'Not during a fight'], ['Influence 3', 'Not during a fight'], ['Block 3', 'Only in the Block phase']]);
    click(list()!.querySelector('[data-act]'));
    expect(mine().hand).toEqual(['promise']);
  });

  it('Units and Skills ask as well', async () => {
    await show(at('attack', (p) => { p.units = [{ id: 'peasants', spent: false, wounds: 0, damaged: false } as never]; p.skills = [{ id: 'krang-curse', flipped: false } as never]; }));
    click(document.querySelector('.handtabs [data-handtab="units"]'));
    click(document.querySelector('.tabcards [data-tabuse]'));
    expect(mine().units[0].spent).toBe(false);
    expect(open()).toEqual(['Attack 2']);
    expect(closed()).toEqual([['Block 2', 'Only in the Block phase'], ['Influence 2', 'Not during a fight'], ['Move 2', 'Not during a fight']]);
    click(document.querySelector('.handtabs [data-handtab="skills"]'));
    click(document.querySelector('.tabcards [data-tabuse]'));
    expect(open()).toEqual(['Prowlers: Armor -1']);
    expect(closed()).toEqual([['Target one enemy: attack -1', 'Not in the Attack phase']]);
    click(list()!.querySelector('[data-act]'));
    expect(saved().combat!.enemies[0].armorMod ?? 1).not.toBe(0);
  });
});

describe('every card, Skill and Unit', () => {
  const uses = (s: GameState): Map<string, Action[]> => {
    const out = new Map<string, Action[]>();
    for (const a of legalActions(s)) {
      const key = a.type === 'playCard' && a.handIndex === 0 && !a.mode.startsWith('sideways') ? a.mode : a.type === 'useSkill' || a.type === 'useUnit' ? a.type : '';
      if (key) out.set(key, [...(out.get(key) ?? []), a]);
    }
    return out;
  };
  const all: [string, (p: Player) => void][] = [
    ...Object.keys(CARDS).filter((id) => id !== 'wound').map((id): [string, (p: Player) => void] => [id, (p) => { p.hand = [id, 'tranquility', 'rage', 'wound']; }]),
    ...Object.keys(SKILL_EFFECTS).map((id): [string, (p: Player) => void] => [id, (p) => { p.hand = ['march', 'wound']; p.skills = [{ id, flipped: false } as never]; }]),
    ...Object.keys(UNIT).map((id): [string, (p: Player) => void] => [id, (p) => { p.units = [{ id, spent: false, wounds: 0, damaged: false } as never]; }]),
  ];
  for (const time of ['day', 'night'] as const) for (const phase of [null, 'ranged', 'block', 'attack'] as const) {
    it(`says why each closed option is closed, never one that is open, and changes nothing (${phase ?? 'map'}, ${time})`, () => {
      const plain: string[] = [];
      for (const [id, tweak] of all) {
        const s = at(phase, tweak, time);
        const before = JSON.stringify(s);
        const legal = JSON.stringify(legalActions(s));
        for (const [kind, acts] of uses(s)) {
          for (const a of acts) {
            const path = decisionPath(a, s);
            for (const l of optionLists(a, s)) {
              expect(l.depth, `${id} ${kind}`).toBeGreaterThan(0);
              expect(l.depth, `${id} ${kind}: ${path}`).toBeLessThan(path.length);
              const offered = new Set(acts.map((x) => decisionPath(x, s)).filter((x) => x.slice(0, l.depth).join() === path.slice(0, l.depth).join()).map((x) => x[l.depth].toLowerCase()));
              for (const c of l.closed) {
                expect(c.text && c.why, `${id} ${kind}`).toBeTruthy();
                expect(c.why, `${id} ${kind}: ${c.text}`).not.toBe('Not possible right now');
                expect(offered.has(c.text.toLowerCase()), `${id} ${kind}: ${c.text} is open`).toBe(false);
              }
              expect(new Set(l.closed.map((c) => c.text)).size, `${id} ${kind}`).toBe(l.closed.length);
            }
          }
          const path = openingPath(acts, s);
          if (path) expect(acts.some((a) => path.every((x, i) => decisionPath(a, s)[i] === x)), `${id} ${kind}`).toBe(true);
          else plain.push(`${id} ${kind}`);
        }
        expect(JSON.stringify(s), id).toBe(before);
        expect(JSON.stringify(legalActions(s)), id).toBe(legal);
      }
      // What is still played at a click has one effect only: none of the cards and Units with "this or that" on them.
      for (const id of [...['tranquility', 'battle-versatility', 'swift-reflexes', 'one-with-the-land', 'improvisation', 'intimidate', 'pure-magic', 'flame-wall'].flatMap((x) => [`${x} basic`, `${x} strong`]), 'rage basic', 'determination basic', 'cold-toughness basic', 'krang-spirit-guides useSkill', 'krang-curse useSkill', 'braevalar-feral-allies useSkill', ...Object.keys(UNIT).map((x) => `${x} useUnit`)]) expect(plain, id).not.toContain(id);
      expect(currentPlayerId(at(null, () => undefined))).toBe(0);
    });
  }
});
