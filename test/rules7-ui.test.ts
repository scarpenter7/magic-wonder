// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADVANCED_ACTIONS, CARDS, applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// Rules 7 on the screen: Long Night in the middle of the draw, Ice Shield on a Block that falls short, and the words.

function turn(rules?: number): GameState {
  let s = createGame({ seed: 7, rules, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s).find((a) => a.type === 'chooseTactic' && a.tactic === 1) ?? legalActions(s)[0]).state;
  return s;
}
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const button = (words: RegExp): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('button[data-act]')].find((b) => words.test(b.textContent!));

describe('rules 7 on the screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('the deck runs out in the draw: Long Night is offered there, says what it draws, and passes the turn', async () => {
    let s = turn();
    const id = currentPlayerId(s)!;
    const p = s.players[id];
    Object.assign(s, { time: 'night' });
    Object.assign(p, { tactic: 2, hand: ['march', 'march'], deck: ['rage'], discard: ['promise', 'stamina', 'stamina', 'crystallize'] });
    s = applyAction(s, legalActions(s).find((a) => a.type === 'playCard')!).state;
    s = applyAction(s, { type: 'endTurn' }).state;
    s = applyAction(s, { type: 'finishTurn' }).state;
    await show(s);
    expect(document.body.textContent).toContain('Your deck ran out with 3 more to draw: use Long Night and go on drawing, or end the turn');
    expect(button(/End turn without Long Night/)).toBeTruthy();
    button(/Long Night: 3 random discards become the deck, then draw 3/)!.click();
    vi.advanceTimersByTime(4000);
    expect(saved().players[id].hand).toHaveLength(5);
    expect(currentPlayerId(saved())).not.toBe(id);
  });

  it('Ice Shield on a Block too low names the enemy it weakens, and the enemy row shows the Armor gone', async () => {
    let s = turn();
    s.players[currentPlayerId(s)!].hand = ['march', 'march'];
    s.hexes['1,0'].enemy = 'swordsmen';
    s.hexes['1,0'].rampaging = 'orc';
    s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
    s = applyAction(s, { type: 'endPhase' }).state;
    s.combat!.points.block.ice = 3;
    s.combat!.blockExtras = [{ armor: -3, resisted: 'ice' }];
    await show(s);
    button(/Ice Shield on Swordsmen: Armor -3, though the Block is too low to stop its attack/)!.click();
    vi.advanceTimersByTime(3000);
    expect(saved().combat!.enemies[0]).toMatchObject({ armorMod: -3, blocked: false });
    expect(button(/Ice Shield on/)).toBeUndefined();
  });

  it('the card texts say what the cards now do', async () => {
    const { effectText } = await import('../src/ui/text');
    expect(effectText(CARDS.ambush.basic)).toContain('a card played sideways as Attack or Block counts, Units and Skills do not');
    expect(effectText(CARDS['ice-shield'].strong)).toContain('even if the Block is too low');
    const about = (id: string) => ADVANCED_ACTIONS.find((c) => c.id === id)!;
    expect(about('ambush').basic).toContain('A card played sideways as Attack or Block counts');
    expect(about('ice-shield').strong).toContain('even if the Block is too low');
    expect(about('magic-talent').basic).toContain('set aside for the Round');
  });

  it.each([[7, 'A card played sideways as Attack or Block counts'], [6, 'Cards played sideways, Units and Skills neither get it']])('"Ambush ready" says it by the rules of the game being played (rules %i)', async (rules, words) => {
    const s = turn(rules);
    s.players[currentPlayerId(s)!].ambush = { attack: 1, block: 2 };
    await show(s);
    const chip = [...document.querySelectorAll('.chip[data-tip]')].find((c) => c.textContent === 'Ambush ready')!;
    chip.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')?.textContent).toContain(words);
  });
});
