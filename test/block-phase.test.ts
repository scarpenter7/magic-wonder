// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// G33: in the block phase each attacking enemy is settled in its own row: "Defend ✓" spends the Block gathered,
// "Take X damage → Y Wounds" accepts the attack. Its dangers are named; losing the hand asks once more; the phase
// ends when the last enemy is settled.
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
const take = (i: number) => row(i).querySelector<HTMLButtonElement>('button.take')!;
const defend = (i: number) => row(i).querySelector<HTMLButtonElement>('button.defend')!;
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
    expect(take(0).textContent).toBe('Take 8 damage → 4 Wounds');
    expect(take(1).textContent).toBe('Take 2 damage → 1 Wound');
    expect(take(2).textContent).toBe('Take 3 damage → 2 Wounds');
    expect(defend(0).disabled).toBe(true);
    expect(defend(0).textContent).toBe('Defend: 4 more Block');
    expect(row(0).textContent).toContain('Brutal: its damage is doubled, to 8.');
    expect(row(1).querySelector('.dangers.loud')!.textContent).toContain('Paralyze: one Wound and your whole hand is discarded');
    expect(row(2).textContent).toContain('Poison: each Wound also puts a Wound in your discard pile');
    // Accepting the Ironclads brings the Hags to a knockout (4 + 2 Wounds against a hand limit of 5).
    click(take(0));
    expect(take(0).classList.contains('on')).toBe(true);
    expect(take(2).textContent).toBe('Take 3 damage → 2 Wounds (knockout)');
    expect(row(2).textContent).toContain('Knockout');
    // Taken back freely.
    click(take(0));
    expect(take(2).textContent).toBe('Take 3 damage → 2 Wounds');
    // Paralyze asks once more.
    click(take(1));
    expect(take(1).textContent).toContain('lose your hand? Click again');
    click(take(1));
    expect(take(1).classList.contains('on')).toBe(true);
    expect(phase()).toBe('Block');
    // Settling the last two ends the phase: the attacks reach the hero.
    // The Ironclads now bring a knockout (1 + 4 Wounds), so they ask too; then the Hags, last, end the phase.
    click(take(0));
    expect(take(0).textContent).toContain('lose your hand? Click again');
    click(take(0));
    click(take(2));
    click(take(2));
    expect(document.querySelector('[data-key^="defend-"]')).toBeNull();
    expect(phase()).not.toBe('Block');
  });

  it('defends with the Block gathered, and says "up to" where a Unit could take the damage', async () => {
    const s = blockPhase(['prowlers', 'cursed-hags'], (st) => {
      st.combat!.points.block.physical = 4;
      st.players[st.combat!.playerId].units.push({ id: 'peasants', spent: false, wounds: 0, damaged: false });
    });
    await show(s);
    expect(defend(0).disabled).toBe(false);
    expect(defend(0).textContent).toBe('Defend ✓');
    expect(take(1).textContent).toBe('Take 3 damage → up to 2 Wounds');
    click(defend(0));
    expect(document.querySelector('[data-key="defend-0"]')).toBeNull();
    expect(phase()).toBe('Block');
    click(take(1));
    expect(phase()).not.toBe('Block');
  });

  it('shows nothing to settle when every enemy is blocked or defeated', async () => {
    const s = blockPhase(['prowlers'], (st) => { st.combat!.enemies[0].blocked = true; });
    await show(s);
    expect(document.querySelector('[data-key^="defend-"]')).toBeNull();
    expect([...document.querySelectorAll('.turnbox [data-act]')].some((b) => b.textContent === 'End block phase')).toBe(true);
  });
});
