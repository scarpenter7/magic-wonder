// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// G33: in the block phase each attacking enemy is settled on its own: blocked with the Block gathered, or its attack
// accepted ("Take X damage → Y Wounds in hand"). Its dangers are named; losing the hand asks once more; the phase ends
// when the last enemy is settled. Since 2026-12-07 (Sam) the enemy's Block bar on the combat screen is the control: a
// bar past its mark blocks, one short of it takes the attack; the fight's table keeps the warnings and who takes it.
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
const row = (i: number) => document.querySelector(`[data-key="defend-${i}"]`)!;
const enemy = (i: number) => document.querySelector(`.cenemy[data-key="ce-${i}"]`)!;
const bar = (i: number) => enemy(i).querySelector<HTMLElement>('.cbar')!;
/** What takes the attack: the bar itself when it is short of its mark, the quiet line under it when it could block. */
const take = (i: number) => enemy(i).querySelector<HTMLElement>('[data-accept]')!;
const takeText = (i: number) => (take(i).querySelector('.cbdo') ?? take(i)).textContent!.trim();
const phase = () => document.querySelector('.combat .phase.on')!.textContent;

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
    // No single "End block phase", and no "Block …" in the turn box.
    expect([...document.querySelectorAll('.turnbox [data-act]')].map((b) => b.textContent).filter((t) => /End block phase|^Block /.test(t!))).toEqual([]);
    // Armor 2: Brutal 4 is 8 damage, 4 Wounds; Ice 2 is 1 Wound; Poison 3 is 2 Wounds.
    // G98: the whole cost, Brutal's doubling, Paralyze's lost hand and Poison's Wounds in the discard pile included.
    expect(takeText(0)).toBe('Take 8 damage (doubled: Brutal) → 4 Wounds in hand');
    expect(takeText(1)).toBe('Take 2 damage → 1 Wound in hand, and the rest of your hand is discarded (Paralyze)');
    expect(takeText(2)).toBe('Take 3 damage → 2 Wounds in hand + 2 in discard (Poison)');
    // Short of its mark, the bar does not block: clicking it takes the attack, and it says so.
    expect(bar(0).hasAttribute('data-defend')).toBe(false);
    expect(bar(0).querySelector('.cbnum')!.textContent).toBe('0/4');
    expect(take(0)).toBe(bar(0));
    expect(bar(0).classList.contains('take')).toBe(true);
    expect(document.querySelector('.combatscreen button.defend, .combatscreen button.take:not(.cbalt)')).toBeNull();
    expect(row(0).textContent).toContain('Brutal: its damage is doubled, to 8.');
    expect(row(1).querySelector('.dangers.loud')!.textContent).toContain('Paralyze: one Wound and your whole hand is discarded');
    expect(row(2).textContent).toContain('Poison: each Wound also puts a Wound in your discard pile');
    // Accepting the Ironclads brings the Hags to a knockout (4 + 2 Wounds against a hand limit of 5).
    click(take(0));
    expect(take(0).classList.contains('taken')).toBe(true);
    expect(takeText(0)).toMatch(/^✓ Taken: 4 Wounds/);
    expect(takeText(2)).toBe('Take 3 damage → 2 Wounds in hand + 2 in discard (Poison) (knockout)');
    expect(row(2).textContent).toContain('Knockout');
    // Taken back freely.
    click(take(0));
    expect(takeText(2)).toBe('Take 3 damage → 2 Wounds in hand + 2 in discard (Poison)');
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
    expect(document.querySelector('[data-key^="defend-"]')).toBeNull();
    expect(document.querySelector('.cbar.block')).toBeNull();
    expect(phase()).not.toBe('Block');
  });

  it('defends with the Block gathered, and says "up to" where a Unit could take the damage', async () => {
    const s = blockPhase(['prowlers', 'cursed-hags'], (st) => {
      st.combat!.points.block.physical = 4;
      st.players[st.combat!.playerId].units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    // Past its mark, the bar blocks; taking the attack all the same is the quiet line under it.
    expect(bar(0).getAttribute('data-defend')).toBe('0');
    expect(bar(0).classList.contains('go')).toBe(true);
    expect(bar(0).querySelector('.cbdo')!.textContent).toBe('Block Prowlers');
    expect(take(0).classList.contains('cbalt')).toBe(true);
    expect(takeText(0)).toMatch(/^or take 4 damage → up to 2 Wounds in hand/);
    // (Block 4 is enough for the Hags' attack of 3 as well, so theirs is the quiet line too.)
    expect(takeText(1)).toBe('or take 3 damage → up to 2 Wounds in hand + up to 2 in discard (Poison) (less if a Unit takes it)');
    click(bar(0));
    expect(document.querySelector('[data-key="defend-0"]')).toBeNull();
    expect(enemy(0).querySelector('.cbar')).toBeNull();
    expect(enemy(0).getAttribute('data-state')).toBe('blocked');
    expect(phase()).toBe('Block');
    // A Unit could take it, so Take asks who takes the damage.
    click(take(1));
    expect(row(1).querySelector('.takechoice')).not.toBeNull();
    click(row(1).querySelector('[data-take-to=""]'));
    expect(phase()).not.toBe('Block');
  });

  const choice = (i: number, label: RegExp) => [...row(i).querySelectorAll<HTMLButtonElement>('.takechoice button.tk')].find((b) => label.test(b.querySelector('b')!.textContent!))!;

  it('Take asks who takes the damage: the hero, or a Unit, each saying what it costs (Poison)', async () => {
    const s = blockPhase(['cursed-hags'], (st) => {
      st.players[st.combat!.playerId].units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    click(take(0));
    const box = row(0).querySelector('.takechoice')!;
    expect(box.querySelector('.tkhead')!.textContent).toBe('3 damage from Cursed Hags: who takes it?');
    expect(choice(0, /^Your hero$/).textContent).toContain('Your hero takes 3: 2 Wounds into your hand');
    expect(choice(0, /^Peasants/).textContent).toContain('Peasants takes 3 and takes two Wounds (Poison)');
    // Cancel goes back to the bar.
    click(box.querySelector('[data-take-cancel]'));
    expect(row(0).querySelector('.takechoice')).toBeNull();
    click(take(0));
    click(choice(0, /^Peasants/));
    // The last attack settled: the block phase ends and the damage goes where it was told.
    expect(phase()).not.toBe('Block');
    expect(phase()).not.toBe('Damage');
    expect(document.querySelector('.combat')!.textContent).not.toContain('Damage to assign');
    const saved = JSON.parse(localStorage.getItem('mw-save')!);
    const log: string[] = saved.log;
    expect(log.some((l) => /Sam: Peasants takes damage/.test(l))).toBe(true);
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
    expect(row(0).querySelector('.dangers.loud')!.textContent).toContain('A Unit given this damage is destroyed, not wounded.');
    const hand = document.querySelectorAll('.hand .card').length;
    click(take(0));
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
    click(take(0));
    // Brutal 4 is 8 damage. Peasants (Armor 3) leave 5 for the Foresters or the hero.
    expect(choice(0, /^Peasants/).textContent).toContain('Peasants takes 3 and is wounded; 5 left to place');
    click(choice(0, /^Peasants/));
    expect(row(0).querySelector('.tkhead')!.textContent).toBe('5 damage from Ironclads left: who takes it?');
    expect(row(0).querySelector('.tkdone')!.textContent).toContain('Peasants takes 3 and is wounded');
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

  // Sam, 2026-12-07: a Unit that resists the enemy's attack comes up on the combat screen by itself.
  const offers = (i: number) => [...enemy(i).querySelectorAll<HTMLButtonElement>('.cbunits .cbunit')];
  const golems = { id: 'guardian-golems', spent: false, wounds: 0, damaged: false };

  it('offers a Unit that resists the attack on the enemy itself, saying what comes of it', async () => {
    // Guardian Golems: Armor 3, Physical Resistance. The Hags strike for 3 (physical), the Ice Golems for Ice 2.
    const s = blockPhase(['cursed-hags', 'ice-golems'], (st) => {
      st.players[st.combat!.playerId].units.push({ ...golems }, { id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    // On the Hags, at once and without accepting the attack first: the Golems, and not the Peasants, who resist nothing.
    expect(offers(0).map((b) => b.dataset.kind)).toEqual(['guardian-golems']);
    expect(enemy(0).querySelector('.cbunitshead')!.textContent).toBe('A Unit that resists this attack can take it:');
    expect(offers(0)[0].querySelector('b')!.textContent).toBe('Guardian Golems · Armor 3');
    expect(offers(0)[0].querySelector(':scope > span')!.textContent).toBe('Guardian Golems takes 3 and is unhurt (it resists).');
    expect(row(0).querySelector('.takechoice')).toBeNull();
    // The Ice Golems' attack is Ice, which the Guardian Golems do not resist: nothing is offered there.
    expect(offers(1)).toEqual([]);
    // One click gives them the attack: no question, the enemy is settled, and the Golems are spoken for.
    click(offers(0)[0]);
    expect(document.querySelector('.takechoice')).toBeNull();
    expect(bar(0).classList.contains('taken')).toBe(true);
    expect(bar(0).querySelector('.cbdo')!.textContent).toContain('Taken: Guardian Golems unhurt');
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
    expect(saved.log.some((l: string) => /Sam: Guardian Golems takes damage/.test(l))).toBe(true);
    const sam = saved.state.players[saved.state.combat.playerId];
    expect(sam.units[0].wounds).toBe(0);
    expect(saved.state.combat.woundsTaken).toBe(0);
  });

  it('says so when the attack is more than the Unit shrugs off, and offers it with a full Block bar too', async () => {
    // Ironclads: Brutal 4 is 8 damage. The Golems take 3 unhurt, 3 more with a Wound, and 2 are left for the hero.
    const s = blockPhase(['ironclads'], (st) => {
      st.players[st.combat!.playerId].units.push({ ...golems });
      st.combat!.points.block.physical = 4;
    });
    await show(s);
    expect(bar(0).classList.contains('go')).toBe(true);
    expect(offers(0)[0].querySelector(':scope > span')!.textContent).toMatch(/^Guardian Golems takes 6 and is wounded; then your hero takes 2: 1 Wound into your hand\.$/);
    // Under the bar: the Units first, then the quiet line for taking it oneself.
    expect([...enemy(0).querySelector('.cbwrap')!.children].map((x) => x.className.split(' ')[0])).toEqual(['cbar', 'cbunits', 'cbalt']);
  });

  it('offers no Unit that is wounded, has taken damage already, or does not resist', async () => {
    const s = blockPhase(['cursed-hags'], (st) => {
      st.players[st.combat!.playerId].units.push({ ...golems, wounds: 1 }, { ...golems, damaged: true }, { id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    expect(enemy(0).querySelector('.cbunits')).toBeNull();
  });

  it('shows nothing to settle when every enemy is blocked or defeated', async () => {
    const s = blockPhase(['prowlers'], (st) => { st.combat!.enemies[0].blocked = true; });
    await show(s);
    expect(document.querySelector('[data-key^="defend-"]')).toBeNull();
    expect([...document.querySelectorAll('.turnbox [data-act]')].some((b) => b.textContent === 'End block phase')).toBe(true);
  });
});
