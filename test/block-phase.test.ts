// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// G33: in the block phase each attacking enemy is settled on its own: blocked with the Block gathered, or its attack
// accepted ("Take X damage → Y Wounds into your hand"). Its dangers are named; losing the hand asks once more; the phase
// ends when the last enemy is settled. Since 2026-12-08 (Sam) each enemy has a row on the combat screen, its choice
// under its Block bar: "Defend" when the bar has reached its mark; short of it, a Unit that resists the attack and comes
// out unhurt, then "into your hand", then any other Unit that resists it, then "Give it to a Unit…".
function blockPhase(enemies: string[], tweak: (s: GameState) => void = () => undefined): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  if (s.players[currentPlayerId(s)!].controller !== 'human') { s.turnIndex = s.turnOrder.indexOf(0); }
  s.hexes['1,0'].enemy = enemies[0];
  s.hexes['1,0'].rampaging = 'orc';
  s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
  for (const enemyId of enemies.slice(1)) s.combat!.enemies.push({ ...s.combat!.enemies[0], enemyId, hexKey: null });
  s = applyAction(s, { type: 'endPhase' }).state;
  tweak(s);
  return s;
}
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const enemy = (i: number) => document.querySelector(`.cerow[data-key="ce-${i}"]`)!;
const bar = (i: number) => enemy(i).querySelector<HTMLElement>('.cbar')!;
/** The row's choices, in order. */
const acts = (i: number) => [...enemy(i).querySelectorAll<HTMLButtonElement>('.ceacts > button')];
const words = (b: Element) => b.querySelector('.rbt')!.textContent!.trim();
/** Taking the attack: into the hand, or, once taken, the choice that takes it back. */
const take = (i: number) => enemy(i).querySelector<HTMLElement>('[data-accept]')!;
const takeText = (i: number) => words(take(i));
const defend = (i: number) => enemy(i).querySelector<HTMLElement>('[data-defend]');
const share = (i: number) => enemy(i).querySelector<HTMLElement>('button.share')!;
const phase = () => document.querySelector('.combatscreen .phase.on')!.textContent;
describe('the block phase, enemy by enemy', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('names each enemy\'s danger and its figures, and asks before the hand is lost', async () => {
    const s = blockPhase(['ironclads', 'ice-golems', 'cursed-hags']);
    expect(s.combat!.phase).toBe('block');
    await show(s);
    // No single "End block phase", and no "Defend" above the enemies.
    expect([...document.querySelectorAll('.cstop [data-act]')].map((b) => b.textContent).filter((t) => /End block phase|Defend|^Block /.test(t!))).toEqual([]);
    // Armor 2: Brutal 4 is 8 damage, 4 Wounds; Ice 2 is 1 Wound; Poison 3 is 2 Wounds.
    // G98: the whole cost, Brutal's doubling, Paralyze's lost hand and Poison's Wounds in the discard pile included.
    expect(takeText(0)).toBe('Take 8 damage (doubled: Brutal) → 4 Wounds into your hand');
    expect(takeText(1)).toBe('Take 2 damage → 1 Wound into your hand, and the rest of your hand is discarded (Paralyze)');
    expect(takeText(2)).toBe('Take 3 damage → 2 Wounds into your hand + 2 in discard (Poison)');
    // Short of its mark, the bar does not glow and there is no Defend: the one choice is to take the attack.
    expect(bar(0).classList.contains('go')).toBe(false);
    expect(bar(0).querySelector('.cbnum')!.textContent).toBe('0/4');
    expect(defend(0)).toBeNull();
    expect(acts(0)).toEqual([take(0)]);
    expect(enemy(0).textContent).toContain('Brutal: its damage is doubled, to 8.');
    expect(enemy(1).querySelector('.dangers.loud')!.textContent).toContain('Paralyze: one Wound and your whole hand is discarded');
    expect(enemy(2).textContent).toContain('Poison: each Wound also puts a Wound in your discard pile');
    // Accepting the Ironclads brings the Hags to a knockout (4 + 2 Wounds against a hand limit of 5).
    click(take(0));
    expect(take(0).classList.contains('taken')).toBe(true);
    expect(takeText(0)).toMatch(/^✓ Taken: 4 Wounds/);
    expect(takeText(2)).toBe('Take 3 damage → 2 Wounds into your hand + 2 in discard (Poison) (knockout)');
    expect(enemy(2).textContent).toContain('Knockout');
    // Taken back freely.
    click(take(0));
    expect(takeText(2)).toBe('Take 3 damage → 2 Wounds into your hand + 2 in discard (Poison)');
    // Paralyze asks once more.
    click(take(1));
    expect(takeText(1)).toContain('lose your hand? Click again');
    click(take(1));
    expect(take(1).classList.contains('taken')).toBe(true);
    expect(phase()).toBe('Block');
    // Settling the last two ends the phase: the attacks reach the hero.
    // The Ironclads now bring a knockout (1 + 4 Wounds), so they ask too; then the Hags, last, end the phase.
    click(take(0));
    expect(takeText(0)).toContain('lose your hand? Click again');
    click(take(0));
    click(take(2));
    click(take(2));
    expect(document.querySelector('.cbar.block')).toBeNull();
    expect(phase()).not.toBe('Block');
  });

  it('defends with the Block gathered: "Defend" under a glowing bar, the one choice', async () => {
    const s = blockPhase(['prowlers', 'cursed-hags'], (st) => {
      st.combat!.points.block.physical = 4;
      st.players[st.combat!.playerId].units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    expect(bar(0).classList.contains('go')).toBe(true);
    expect(bar(0).classList.contains('blockit')).toBe(true);
    expect(acts(0)).toEqual([defend(0)]);
    expect(words(defend(0)!)).toBe('Defend');
    expect(defend(0)!.querySelector('svg.check')).not.toBeNull();
    // (Block 4 is enough for the Hags' attack of 3 as well.)
    expect(acts(1).map(words)).toEqual(['Defend']);
    click(defend(0));
    expect(enemy(0).querySelector('.cbar')).toBeNull();
    expect(enemy(0).getAttribute('data-state')).toBe('blocked');
    expect(acts(0)).toEqual([]);
    expect(phase()).toBe('Block');
    // The Block is spent: the Hags' bar is short now, and their attack is taken, into the hand or by a Unit.
    expect(acts(1).map(words)).toEqual(['Take 3 damage → 2 Wounds into your hand + 2 in discard (Poison)', 'Give it to a Unit…']);
    click(share(1));
    expect(enemy(1).querySelector('.takechoice')).not.toBeNull();
    click(enemy(1).querySelector('[data-take-to=""]'));
    expect(phase()).not.toBe('Block');
  });

  it('into the hand: the hero takes it all, with no question, even with a Unit at hand', async () => {
    const s = blockPhase(['cursed-hags'], (st) => {
      st.players[st.combat!.playerId].units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    click(take(0));
    expect(enemy(0).querySelector('.takechoice')).toBeNull();
    expect(phase()).not.toBe('Block');
    const saved = JSON.parse(localStorage.getItem('mw-save')!);
    expect(saved.state.players[saved.state.combat.playerId].units[0].wounds).toBe(0);
    expect(saved.state.combat.woundsTaken).toBe(2);
  });

  const choice = (i: number, label: RegExp) => [...enemy(i).querySelectorAll<HTMLButtonElement>('.takechoice button.tk')].find((b) => label.test(b.querySelector('b')!.textContent!))!;

  it('"Give it to a Unit…" asks who takes the damage: the hero, or a Unit, each saying what it costs (Poison)', async () => {
    const s = blockPhase(['cursed-hags'], (st) => {
      st.players[st.combat!.playerId].units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    click(share(0));
    const box = enemy(0).querySelector('.takechoice')!;
    expect(box.querySelector('.tkhead')!.textContent).toBe('3 damage from Cursed Hags: who takes it?');
    expect(choice(0, /^Your hero$/).textContent).toContain('Your hero takes 3: 2 Wounds into your hand');
    expect(choice(0, /^Peasants/).textContent).toContain('Peasants takes 3 and takes two Wounds (Poison)');
    // Cancel goes back to the choices under the bar.
    click(box.querySelector('[data-take-cancel]'));
    expect(enemy(0).querySelector('.takechoice')).toBeNull();
    click(share(0));
    click(choice(0, /^Peasants/));
    // The last attack settled: the block phase ends and the damage goes where it was told.
    expect(phase()).not.toBe('Block');
    expect(phase()).not.toBe('Damage');
    expect(document.querySelector('.combatscreen')!.textContent).not.toContain('damage to assign');
    const saved = JSON.parse(localStorage.getItem('mw-save')!);
    const log: string[] = saved.log;
    expect(log.some((l) => /Sam: \{unit peasants\|Peasants\} take the damage/.test(l))).toBe(true);
    expect(log.some((l) => /Hero takes the damage/.test(l))).toBe(false);
    const sam = saved.state.players[saved.state.combat.playerId];
    expect(sam.units[0].wounds).toBe(2);
    expect(saved.state.combat.woundsTaken).toBe(0);
  });

  it('warns that a Unit given Paralyze damage is destroyed, and keeps the hand when a Unit takes it', async () => {
    const s = blockPhase(['ice-golems'], (st) => {
      st.players[st.combat!.playerId].units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    expect(enemy(0).querySelector('.dangers.loud')!.textContent).toContain('A Unit given this damage is destroyed, not wounded.');
    const hand = document.querySelectorAll('.hand .card').length;
    click(share(0));
    expect(choice(0, /^Your hero$/).classList.contains('danger')).toBe(true);
    expect(choice(0, /^Your hero$/).textContent).toContain('Paralyze discards the rest of your hand');
    const unit = choice(0, /^Peasants/);
    expect(unit.textContent).toContain('Peasants takes 2 and is destroyed (Paralyze destroys a Unit instead of wounding it)');
    expect(unit.classList.contains('danger')).toBe(true);
    click(unit);
    expect(phase()).not.toBe('Block');
    expect(document.querySelectorAll('.hand .card').length).toBe(hand);
    const saved = JSON.parse(localStorage.getItem('mw-save')!);
    expect(saved.state.players[saved.state.combat.playerId].units).toEqual([]);
    expect(saved.state.combat.woundsTaken).toBe(0);
  });

  it('shares one attack between Units, then the hero, step by step', async () => {
    const s = blockPhase(['ironclads'], (st) => {
      const p = st.players[st.combat!.playerId];
      p.units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false }, { id: 'foresters', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    click(share(0));
    // Brutal 4 is 8 damage. Peasants (Armor 3) leave 5 for the Foresters or the hero.
    expect(choice(0, /^Peasants/).textContent).toContain('Peasants takes 3 and is wounded; 5 left to place');
    click(choice(0, /^Peasants/));
    expect(enemy(0).querySelector('.tkhead')!.textContent).toBe('5 damage from Ironclads left: who takes it?');
    expect(enemy(0).querySelector('.tkdone')!.textContent).toContain('Peasants takes 3 and is wounded');
    expect(choice(0, /^Peasants/)).toBeUndefined();
    // The Foresters (Armor 4) leave 1, and no Unit is left to take it: the hero does, at once.
    expect(choice(0, /^Foresters/).textContent).toContain('Foresters takes 4 and is wounded; then your hero takes 1: 1 Wound into your hand');
    click(choice(0, /^Foresters/));
    expect(phase()).not.toBe('Block');
    expect(phase()).not.toBe('Damage');
    const saved = JSON.parse(localStorage.getItem('mw-save')!);
    expect(saved.state.players[saved.state.combat.playerId].units.map((u: { wounds: number }) => u.wounds)).toEqual([1, 1]);
    expect(saved.state.combat.woundsTaken).toBe(1);
  });

  // Sam, 2026-12-07: a Unit that resists the enemy's attack comes up on the combat screen by itself; 2026-12-08: one
  // that comes out of it unhurt is the first choice, before the hand.
  const offers = (i: number) => [...enemy(i).querySelectorAll<HTMLButtonElement>('.ceacts > button[data-take-unit]')];
  const golems = { id: 'guardian-golems', spent: false, wounds: 0, damaged: false };

  it('offers a Unit that resists the attack, first when it comes out unhurt, saying what comes of it', async () => {
    // Guardian Golems: Armor 3, Physical Resistance. The Hags strike for 3 (physical), the Ice Golems for Ice 2.
    const s = blockPhase(['cursed-hags', 'ice-golems'], (st) => {
      st.players[st.combat!.playerId].units.push({ ...golems }, { id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    // On the Hags, at once and without accepting the attack first: the Golems, and not the Peasants, who resist nothing.
    expect(offers(0).map((b) => b.dataset.kind)).toEqual(['guardian-golems']);
    expect(offers(0)[0].classList.contains('unhurt')).toBe(true);
    expect(offers(0)[0].querySelector('.rbt b')!.textContent).toBe('Guardian Golems takes it');
    expect(offers(0)[0].querySelector('.rbt small')!.textContent).toBe('Guardian Golems takes 3 and is unhurt (it resists).');
    // First the Golems, then the hand, then any other Unit.
    expect(acts(0)).toEqual([offers(0)[0], take(0), share(0)]);
    expect(enemy(0).querySelector('.takechoice')).toBeNull();
    // The Ice Golems' attack is Ice, which the Guardian Golems do not resist: nothing is offered there.
    expect(offers(1)).toEqual([]);
    // One click gives them the attack: no question, the enemy is settled, and the Golems are spoken for.
    click(offers(0)[0]);
    expect(document.querySelector('.takechoice')).toBeNull();
    expect(take(0).classList.contains('taken')).toBe(true);
    expect(takeText(0)).toContain('Taken: Guardian Golems unhurt');
    expect(offers(0)).toEqual([]);
    expect(phase()).toBe('Block');
  });

  it('one click on the offer settles the attack: the Unit takes it, unhurt, and the hero nothing', async () => {
    const s = blockPhase(['cursed-hags'], (st) => { st.players[st.combat!.playerId].units.push({ ...golems }); });
    await show(s);
    click(offers(0)[0]);
    expect(phase()).not.toBe('Block');
    expect(phase()).not.toBe('Damage');
    const saved = JSON.parse(localStorage.getItem('mw-save')!);
    expect(saved.log.some((l: string) => /Sam: \{unit guardian-golems\|Guardian Golems\} take the damage/.test(l))).toBe(true);
    const sam = saved.state.players[saved.state.combat.playerId];
    expect(sam.units[0].wounds).toBe(0);
    expect(saved.state.combat.woundsTaken).toBe(0);
  });

  it('a Unit that resists but would be wounded comes after the hand; with Block enough, Defend is the one choice', async () => {
    // Ironclads: Brutal 4 is 8 damage. The Golems take 3 unhurt, 3 more with a Wound, and 2 are left for the hero.
    const s = blockPhase(['ironclads'], (st) => { st.players[st.combat!.playerId].units.push({ ...golems }); });
    await show(s);
    expect(offers(0)[0].classList.contains('unhurt')).toBe(false);
    expect(offers(0)[0].querySelector('.rbt small')!.textContent).toBe('Guardian Golems takes 6 and is wounded; then your hero takes 2: 1 Wound into your hand.');
    expect(acts(0)).toEqual([take(0), offers(0)[0]]);
  });

  it('with Block enough, Defend alone: no Unit and no hand offered', async () => {
    const s = blockPhase(['ironclads'], (st) => {
      st.players[st.combat!.playerId].units.push({ ...golems });
      st.combat!.points.block.physical = 4;
    });
    await show(s);
    expect(bar(0).classList.contains('go')).toBe(true);
    expect(acts(0).map(words)).toEqual(['Defend']);
  });

  it('offers no Unit that is wounded, has taken damage already, or does not resist', async () => {
    const s = blockPhase(['cursed-hags'], (st) => {
      st.players[st.combat!.playerId].units.push({ ...golems, wounds: 1 }, { ...golems, damaged: true }, { id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    expect(offers(0)).toEqual([]);
    // (The Peasants can still be given it, from the question.)
    expect(acts(0).map(words)).toEqual(['Take 3 damage → 2 Wounds into your hand + 2 in discard (Poison)', 'Give it to a Unit…']);
  });

  it('shows nothing to settle when every enemy is blocked or defeated, and the phase is ended above the enemies', async () => {
    const s = blockPhase(['prowlers'], (st) => { st.combat!.enemies[0].blocked = true; });
    await show(s);
    expect(acts(0)).toEqual([]);
    expect([...document.querySelectorAll('.cstop [data-act]')].some((b) => b.textContent === 'End block phase')).toBe(true);
  });
});
