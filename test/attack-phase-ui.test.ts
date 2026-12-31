// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type GameState } from '../src/engine';

// The screen's side of attack-phase.test.ts (Sam, 2026-12-31): what a card gives in the Attack phase is there to click,
// a half that cannot be used says which phase it is for, and Burning Shield's Fire Attack says where it comes from.
function fight(hand: string[], phase: 'block' | 'attack', night = false): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  if (night) s.time = 'night';
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.turnIndex = s.turnOrder.indexOf(0);
  const p = s.players[0];
  p.hand = hand;
  p.crystals = { red: 1, blue: 1, green: 1, white: 1 };
  if (night) p.blackTokens = 1;
  s.hexes['1,0'].enemy = 'ironclads';
  s.hexes['1,0'].rampaging = 'orc';
  s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
  if (phase === 'attack') s.combat!.enemies[0].noAttack = true;
  while (s.combat!.phase !== phase) s = applyAction(s, { type: 'endPhase' }).state;
  return s;
}
const open = async (s: GameState): Promise<void> => {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
};
const half = (card: string, mode: string) => document.querySelector<HTMLElement>(`.hand .card[data-cardid="${card}"] .zone.${mode}`)!;
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const notes = () => [...document.querySelectorAll('.combatscreen .csnote')].map((x) => x.textContent);

describe('the Attack phase on screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('Lethal Chill glows and takes Armor when clicked; Burning Shield says it is for the Block phase', async () => {
    await open(fight(['chill', 'burning-shield', 'rage'], 'attack', true));
    expect(half('chill', 'strong').classList.contains('helps')).toBe(true);
    half('chill', 'strong').click();
    for (let k = 0; k < 4 && !saved().combat!.enemies[0].armorMod; k++) {
      document.querySelector<HTMLElement>('.paypop button, .cardpanel .opt:not(.ahead):not([disabled]), .cerow.picking .ceacts button')?.click();
    }
    expect(saved().combat!.enemies[0].armorMod).toBe(-4);
    expect(half('burning-shield', 'basic').classList.contains('none')).toBe(true);
    half('burning-shield', 'basic').dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 5, clientY: 5 }));
    vi.advanceTimersByTime(2000);
    expect(document.querySelector('.tiplayer')!.textContent).toContain('Only in the Block phase');
  });

  it("Burning Shield's Fire Attack is announced, then named", async () => {
    await open(fight(['burning-shield', 'rage'], 'block'));
    half('burning-shield', 'basic').click();
    document.querySelector<HTMLElement>('.paypop button')?.click();
    expect(notes()).toEqual(['Burning Shield: block an enemy with this Block and you also get Fire Attack 4 in the Attack phase.']);
    document.querySelector<HTMLElement>('[data-defend]')!.click();
    vi.advanceTimersByTime(5000);
    expect(saved().combat!.phase).toBe('attack');
    expect(notes()).toEqual(['Fire Attack 4 comes from your Burning Shield block.']);
  });
});
