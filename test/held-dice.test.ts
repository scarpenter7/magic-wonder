// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, SKILL, UNIT, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { decisionPath, heldDice } from '../src/ui/choices';
import { answers, go, option, panel, pick } from './panel';

// Sam, 2026-12-28: "Make sure that the number of mana source dice available on your turn updates as soon as a strong
// effect of a card is selected even if the full card hasn't been activated yet because of intermediate decisions made."
type Colour = GameState['source'][number]['color'];
function game(o: { hand?: string[]; night?: boolean; source?: Colour[]; fight?: 'block' | 'ranged' | 'attack'; spells?: string[]; crystals?: number } = {}): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  if (o.night) s.time = 'night';
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.turnIndex = s.turnOrder.indexOf(0);
  const p = s.players[0];
  p.hand = o.hand ?? ['magic-talent', 'march', 'rage', 'determination', 'promise'];
  p.crystals = { red: 0, blue: 0, green: 0, white: 0 };
  if (o.crystals) for (const c of ['red', 'blue', 'green', 'white'] as const) p.crystals[c] = o.crystals;
  s.source = (o.source ?? ['blue', 'blue', 'red', 'green']).map((color) => ({ color, takenBy: null, noReroll: false }));
  if (o.spells) s.offers.spells = o.spells;
  if (o.fight) {
    s.hexes['1,0'].enemy = 'prowlers';
    s.hexes['1,0'].rampaging = 'orc';
    s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
    for (const enemyId of ['ice-mages', 'fire-mages']) s.combat!.enemies.push({ ...s.combat!.enemies[0], enemyId, hexKey: null });
    if (o.fight !== 'ranged') s.combat!.phase = o.fight;
  }
  expect(currentPlayerId(s)).toBe(0);
  return s;
}
const spellOf = (color: string, n = 0): string => Object.values(CARDS).filter((c) => c.type === 'spell' && c.color === color)[n].id;

describe('Source dice chosen on the way through a card count at once', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });
  const open = async (s: GameState): Promise<void> => {
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
  };
  const left = (): string => document.querySelector('.srcbox .srcleft')!.textContent!;
  const heldNow = (): number[] => [...document.querySelectorAll<HTMLElement>('.dice [data-held]')].map((d) => Number(d.dataset.key!.slice(4)));
  const click = (at: string, words: string): void => {
    const b = [...document.querySelectorAll<HTMLElement>(at)].find((x) => x.textContent!.includes(words));
    if (!b) throw new Error(`no "${words}" among ${[...document.querySelectorAll(at)].map((x) => x.textContent!.trim()).join(' | ')}`);
    b.click();
  };
  const half = (i: number, mode: 'basic' | 'strong') => document.querySelector<HTMLElement>(`.hand .card[data-card="${i}"] .zone.${mode}`)!.click();
  const state = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;

  it("Magic Talent: its strong effect paid with a die leaves 0, while the Spell is still to be chosen", async () => {
    await open(game({ crystals: 1, spells: [spellOf('red'), spellOf('green'), spellOf('white')] }));
    expect(left()).toBe('1 left');
    half(0, 'strong');
    // Nothing is chosen while it asks how to pay.
    expect(left()).toBe('1 left');
    pick('Blue Source die');
    expect(panel()).not.toBeNull();
    expect(left()).toBe('0 left');
    expect(heldNow()).toEqual([0]);
    // The other dice are marked as they are when none is left, and the die's words say what it is for.
    expect(document.querySelectorAll('.dice [data-noleft]').length).toBe(3);
    const { showTip } = await import('../src/ui/tooltip');
    showTip(document.querySelector('[data-key="die-0"]')!);
    expect(document.getElementById('tip')!.textContent).toContain('In use for Magic Talent, whose choices are still open.');
    showTip(document.querySelector('.srcleft')!);
    expect(document.getElementById('tip')!.textContent).toContain('may still use no dice from the Source this turn.');
    expect(document.getElementById('tip')!.textContent).toContain('One of them is in use for Magic Talent');
    // No Spell is offered for another die.
    expect(panel()!.querySelectorAll('.pstep')[2]?.textContent ?? '').not.toContain('Source die as');
    // Closing the choices puts it back.
    document.querySelector<HTMLElement>('[data-closechoices]')!.click();
    expect(left()).toBe('1 left');
    expect(heldNow()).toEqual([]);
    expect(state().players[0].diceUsed).toBe(0);
  });

  it('paid with a crystal, the die is still there for the Spell; it goes once a Spell is paid with it', async () => {
    await open(game({ crystals: 1, spells: [spellOf('red'), spellOf('green'), spellOf('white')] }));
    half(0, 'strong');
    pick('Blue crystal');
    expect(left()).toBe('1 left');
    expect(heldNow()).toEqual([]);
    pick(CARDS[spellOf('red')].name);
    expect(left()).toBe('1 left');
    pick('Red Source die');
    expect(left()).toBe('0 left');
    expect(state().players[0].diceUsed).toBe(0);
    go();
    expect(left()).toBe('0 left');
    expect(state().players[0].diceUsed).toBe(1);
  });

  it('Undo after the card is played puts the die and the count back', async () => {
    await open(game({ hand: ['crystallize', 'march'] }));
    half(0, 'strong');
    // (The die is the only blue mana: it is said, not asked.)
    expect(panel()!.querySelector('.ptips')!.textContent).toContain('pay the blue Source die');
    expect(left()).toBe('0 left');
    pick('Green crystal');
    go();
    expect(left()).toBe('0 left');
    expect(state().source[0].takenBy).toBe(0);
    document.getElementById('undo')!.click();
    expect(left()).toBe('1 left');
    expect(heldNow()).toEqual([]);
    expect(document.querySelector('[data-key="die-0"]')!.getAttribute('data-state')).toBe('blue-false');
  });

  it("a Spell of the same colour is offered whichever pays for the card: the die for it and the crystal for the Spell, or the other way round", async () => {
    await open(game({ crystals: 1, spells: [spellOf('blue'), spellOf('blue', 1), spellOf('red')] }));
    half(0, 'strong');
    pick('Blue Source die');
    const spells = () => answers(/Which card do you take/).join();
    for (const id of [spellOf('blue'), spellOf('blue', 1), spellOf('red')]) expect(spells()).toContain(CARDS[id].name);
    // The blue Spell has one way left to be paid: the crystal, said with it.
    expect(option(CARDS[spellOf('blue')].name).textContent).toContain('ay a blue crystal');
    expect(option(CARDS[spellOf('blue')].name).textContent).not.toContain('Source die');
    document.querySelector<HTMLElement>('[data-closechoices]')!.click();
    half(0, 'strong');
    pick('Blue crystal');
    for (const id of [spellOf('blue'), spellOf('blue', 1), spellOf('red')]) expect(spells()).toContain(CARDS[id].name);
    expect(option(CARDS[spellOf('blue')].name).textContent).toContain('ay the blue Source die');
  });

  it('with a further die allowed, one is left after the first is chosen', async () => {
    const s = game({ crystals: 1, spells: [spellOf('red'), spellOf('green'), spellOf('white')] });
    s.players[0].extraDice = 1;
    await open(s);
    expect(left()).toBe('2 left');
    half(0, 'strong');
    pick('Blue Source die');
    expect(left()).toBe('1 left');
    pick(CARDS[spellOf('red')].name);
    pick('Red Source die');
    expect(left()).toBe('0 left');
    go();
    expect(state().source.filter((d) => d.takenBy === 0).length).toBe(2);
  });

  it('playing another card puts the die back', async () => {
    await open(game({ crystals: 1, spells: [spellOf('red'), spellOf('green'), spellOf('white')] }));
    half(0, 'strong');
    pick('Blue Source die');
    expect(left()).toBe('0 left');
    half(1, 'basic');
    expect(left()).toBe('1 left');
    expect(state().players[0].diceUsed).toBe(0);
  });

  it('Mana Draw: the die to be set is in use once chosen, beside the one the turn allows', async () => {
    await open(game({ hand: ['mana-draw', 'march'], crystals: 1 }));
    half(0, 'strong');
    expect(panel()!.querySelector('.ptips')!.textContent).toContain('pay a white crystal');
    expect(left()).toBe('1 left');
    pick(/^Red\b/);
    expect(heldNow()).toEqual([2]);
    expect(left()).toBe('1 left');
  });

  it('for every card, Skill and Unit: what is shown at each step is what the game then takes, never more than allowed', () => {
    const odd = new Set<string>();
    let seen = 0, held = 0;
    const check = (s: GameState, name: string): void => {
      const mine = (a: Action) => a.type === 'playCard' ? a.handIndex === 0 : a.type === 'useSkill' || a.type === 'useUnit';
      for (const a of legalActions(s).filter(mine)) {
        const path = decisionPath(a, s);
        seen++;
        const after = applyAction(s, a, true).state;
        const was = s.players[0], is = after.players[0];
        const allowed = 1 + is.extraDice;
        if (is.diceUsed > allowed) odd.add(`${name}: takes ${is.diceUsed} of ${allowed}`);
        const all = heldDice(a, path, s);
        if (all.used !== is.diceUsed - was.diceUsed) odd.add(`${name}: ${path.join(' > ')}: says ${all.used}, takes ${is.diceUsed - was.diceUsed}`);
        const taken = after.source.flatMap((d, i) => (d.takenBy === 0 && s.source[i]?.takenBy === null ? [i] : []));
        if ([...all.dice].sort().join() !== taken.join()) odd.add(`${name}: ${path.join(' > ')}: says dice ${all.dice}, takes ${taken}`);
        // Step by step the number never falls back, and a step that names a die that pays counts it there and then.
        let before = 0;
        for (let k = 1; k <= path.length; k++) {
          const now = heldDice(a, path.slice(0, k), s).used;
          const named = path.slice(0, k).filter((x) => /^pay .*Source die/.test(x)).length;
          if (now < before || now < named) odd.add(`${name}: ${path.slice(0, k).join(' > ')}: ${now} counted, ${named} named`);
          if (now && k < path.length) held++;
          before = now;
        }
      }
    };
    const spells = ['red', 'blue', 'green', 'white'].map((c) => spellOf(c));
    const settings = [{ night: false }, { night: true }, { fight: 'ranged' as const }, { fight: 'block' as const }, { fight: 'attack' as const, night: true }];
    for (const o of settings) for (const source of [['red', 'blue', 'green', 'white', 'black'], ['gold', 'red', 'red', 'blue', 'green']] as Colour[][]) {
      const base = (hand: string[]) => { const s = game({ ...o, source, spells, hand, crystals: 1 }); return s; };
      for (const id of Object.keys(CARDS).filter((x) => x !== 'wound')) check(base([id, 'march', 'rage']), id);
      for (const id of Object.keys(SKILL)) { const s = base(['march']); s.players[0].skills = [{ id, flipped: false } as GameState['players'][number]['skills'][number]]; check(s, id); }
      for (const id of Object.keys(UNIT)) { const s = base(['march']); s.players[0].units = [{ id, spent: false, wounds: 0 } as GameState['players'][number]['units'][number]]; check(s, id); }
    }
    expect([...odd].slice(0, 20)).toEqual([]);
    expect(seen).toBeGreaterThan(3000);
    expect(held).toBeGreaterThan(300);
    console.log(`${seen} actions, ${held} steps with a die chosen and more to decide`);
  }, 120_000);
});
