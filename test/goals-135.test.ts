// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, legalActions, type Action, type GameState } from '../src/engine';

/** The tutorial's fight, in the phase asked for, with a hand that tells the phases apart and one red crystal. */
async function fight(phase: 'ranged' | 'block' | 'damage' | 'attack', look = 'midjourney'): Promise<void> {
  localStorage.setItem('mw-visuals', look);
  const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
  let s = tutorialGame();
  for (const step of TUTORIAL) {
    if (step.title === 'Block') break;
    if (!step.want) continue;
    s = structuredClone(applyAction(s, legalActions(s).find((x) => step.want!(x, s))!).state);
    step.after?.(s);
  }
  s.combat!.phase = phase;
  const p = s.players[0];
  p.hand = ['swiftness', 'rage', 'determination', 'march', 'wound', 'fireball'];
  p.crystals = { red: 1, blue: 0, green: 0, white: 0 };
  p.tokens = { red: 0, blue: 0, green: 0, white: 0 } as GameState['players'][number]['tokens'];
  for (const d of s.source) d.color = 'green';
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const glow = (): Record<string, string> => Object.fromEntries([...document.querySelectorAll('.hand .card')].map((c) => [c.getAttribute('data-cardid')!, `${c.classList.contains('helps') ? c.getAttribute('data-helps') : '-'}${c.querySelector('.sidetab.helps') ? '+side' : ''}`]));

describe('G135: in a fight, what can help in the phase being played glows', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('Ranged & Siege: only what attacks at range, and only where its mana can be paid', async () => {
    await fight('ranged');
    // Fireball's basic effect is a Ranged Fire Attack, paid with the red crystal. Swiftness's Ranged Attack 3 needs white
    // mana, which is not there. Sideways gives nothing in this phase. The Wound never glows.
    expect(glow()).toEqual({ swiftness: '-', rage: '-', determination: '-', march: '-', wound: '-', fireball: 'basic' });
    expect(document.querySelector('[data-glowhint]')!.textContent).toBe('The glowing card can help in the Ranged & Siege phase.');
  });

  it('Block: the cards that block; every other card only on its Sideways tab', async () => {
    await fight('block');
    expect(glow()).toEqual({ swiftness: '-+side', rage: 'basic+side', determination: 'basic+side', march: '-+side', wound: '-', fireball: '-+side' });
    expect(document.querySelector('.hand .card[data-cardid="rage"] .zone.basic')!.classList.contains('helps')).toBe(true);
    expect(document.querySelector('.hand .card[data-cardid="rage"] .zone.strong')!.classList.contains('helps')).toBe(false);
    expect(document.querySelector('[data-glowhint]')!.textContent).toBe('Glowing cards can help in the Block phase.');
  });

  it('Damage: nothing changes it here, so nothing glows and nothing is said', async () => {
    await fight('damage');
    expect(Object.values(glow()).every((v) => v === '-')).toBe(true);
    expect(document.querySelector('[data-glowhint]')).toBeNull();
  });

  it('Attack: every card that attacks, in both sets; the glow moves with the phase', async () => {
    for (const look of ['midjourney', 'drawn']) {
      document.body.innerHTML = '<div id="app"></div>';
      vi.resetModules();
      localStorage.clear();
      await fight('attack', look);
      expect([look, glow()]).toEqual([look, { swiftness: '-+side', rage: 'both+side', determination: 'basic+side', march: '-+side', wound: '-', fireball: 'basic+side' }]);
    }
  });

  it('the rule itself: by phase, from what an action does; nothing out of a fight', async () => {
    const { helpsPhase } = await import('../src/ui/phasehelp');
    const at = (phase: string | null) => ({ combat: phase ? { phase } : null }) as never as GameState;
    const play = (...ops: object[]) => ({ type: 'playCard', handIndex: 0, mode: 'basic', ops }) as never as Action;
    const melee = play({ op: 'attack', n: 3, kind: 'melee', element: 'physical' });
    const ranged = play({ op: 'attack', n: 2, kind: 'ranged', element: 'physical' });
    const siege = { type: 'useUnit', unit: 0, ability: 0, ops: [{ op: 'attack', n: 2, kind: 'siege', element: 'fire' }] } as never as Action;
    const block = { type: 'useSkill', skill: 'x', ops: [{ op: 'block', n: 2, element: 'physical' }] } as never as Action;
    const move = play({ op: 'move', n: 2 });
    expect(['ranged', 'block', 'damage', 'attack'].map((ph) => helpsPhase(melee, at(ph)))).toEqual([false, false, false, true]);
    expect(['ranged', 'block', 'damage', 'attack'].map((ph) => helpsPhase(ranged, at(ph)))).toEqual([true, false, false, true]);
    expect(['ranged', 'block', 'damage', 'attack'].map((ph) => helpsPhase(siege, at(ph)))).toEqual([true, false, false, true]);
    expect(['ranged', 'block', 'damage', 'attack'].map((ph) => helpsPhase(block, at(ph)))).toEqual([false, true, false, false]);
    expect(['ranged', 'block', 'damage', 'attack'].some((ph) => helpsPhase(move, at(ph)))).toBe(false);
    // An enemy made harmless helps before its attack lands, while damage is dealt too (possible from rules 8); one made
    // softer helps when attacking.
    expect(['ranged', 'block', 'damage', 'attack'].map((ph) => helpsPhase(play({ op: 'enemy', target: 0, noAttack: true }), at(ph)))).toEqual([true, true, true, false]);
    expect(['ranged', 'block', 'damage', 'attack'].map((ph) => helpsPhase(play({ op: 'enemy', target: 0, armor: -2 }), at(ph)))).toEqual([true, false, false, true]);
    expect(helpsPhase(melee, at(null))).toBe(false);
    expect(helpsPhase({ type: 'endTurn' } as Action, at('attack'))).toBe(false);
  });
});
