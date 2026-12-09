// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, applyAction, createGame, currentPlayerId, legalActions, type GameState } from '../src/engine';

// The sweep of the Advanced Actions and Spells (Sam, 2026-12-08):
// - paying for a card's effect opens a pop-up just above the card, outside the hand, for either half of a Spell and
//   the strong half of an Action; it asks only what the card itself costs (Magic Talent's own blue, not the Spell's);
// - a card that asks which enemy lights the rows of the enemies it can pick, and the row's button picks;
// - Learning opens the Advanced Actions on offer as cards, as buying one at a Monastery does;
// - Mind Read names a colour with short buttons, what it does said once above them.
function game(card: string, opts: { night?: boolean; fight?: 'block' | 'ranged'; hand?: string[] } = {}): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  if (opts.night) s.time = 'night';
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s.turnIndex = s.turnOrder.indexOf(0);
  const p = s.players[0];
  p.hand = opts.hand ?? [card, 'march', 'rage', 'determination', 'promise', 'swiftness'];
  p.crystals = { red: 1, blue: 1, green: 1, white: 1 };
  if (opts.night) p.blackTokens = 1;
  if (opts.fight) {
    s.hexes['1,0'].enemy = 'prowlers';
    s.hexes['1,0'].rampaging = 'orc';
    s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
    for (const enemyId of ['ice-mages', 'fire-mages']) s.combat!.enemies.push({ ...s.combat!.enemies[0], enemyId, hexKey: null });
    if (opts.fight === 'block') s = applyAction(s, { type: 'endPhase' }).state;
  }
  expect(currentPlayerId(s)).toBe(0);
  return s;
}

describe('the Advanced Actions and Spells, as a player plays them', () => {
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
  const half = (i: number, mode: 'basic' | 'strong') => document.querySelector<HTMLElement>(`.hand .card[data-card="${i}"] .zone.${mode}`)!;
  const ways = () => [...document.querySelectorAll<HTMLElement>('.paypop button')].map((b) => b.textContent!.trim());
  const bar = () => [...document.querySelectorAll<HTMLElement>('.choices > button')].map((b) => b.textContent!.trim());
  const state = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;

  it("a Spell's basic half asks how to pay in a pop-up above the hand, not inside the card", async () => {
    await open(game('chill', { fight: 'block' }));
    expect(half(0, 'basic').hasAttribute('data-asks')).toBe(true);
    half(0, 'basic').click();
    const pop = document.querySelector('.paypop')!;
    expect(pop).not.toBeNull();
    expect(pop.closest('.hand')).toBeNull();
    expect(pop.parentElement!.closest('.tray')).not.toBeNull();
    expect(pop.querySelector('.ask')!.textContent).toBe('Pay for Chill with');
    expect(ways()).toEqual(['Gold die (as blue, by day)', 'Blue die from the Source', 'Blue crystal (you have 1)']);
    expect(half(0, 'basic').classList.contains('paying')).toBe(true);
    // Clicking the half again puts it away; the other half asks for itself.
    half(0, 'basic').click();
    expect(document.querySelector('.paypop')).toBeNull();
  });

  it("a Spell's strong side is named by its night name, and its two payments are said briefly", async () => {
    await open(game('chill', { fight: 'block', night: true }));
    half(0, 'strong').click();
    expect(document.querySelector('.paypop .ask')!.textContent).toBe('Pay for Lethal Chill with');
    expect(ways()).toEqual(['Blue die from the Source + Black mana token', 'Blue crystal + Black mana token']);
  });

  it('a card that asks which enemy lights the rows it can pick, and a row\'s button plays it on that enemy', async () => {
    await open(game('chill', { fight: 'block' }));
    half(0, 'basic').click();
    [...document.querySelectorAll<HTMLElement>('.paypop button')].find((b) => b.textContent!.includes('crystal'))!.click();
    const rows = [...document.querySelectorAll<HTMLElement>('.cerow')];
    // Ice Mages resist Ice: Chill cannot touch them.
    expect(rows.map((r) => (r.classList.contains('picking') ? 'pick' : r.classList.contains('unpicked') ? 'wait' : ''))).toEqual(['pick', 'wait', 'pick']);
    const fire = rows[2].querySelector<HTMLElement>('.ceacts > button[data-rowtarget]')!;
    expect(fire.textContent).toContain('Chill: Fire Mages');
    expect(fire.textContent).toContain('loses Fire Resistance');
    // The bar under the fight still offers the same answers.
    expect(bar()).toContain('Fire Mages: does not attack, loses Fire Resistance');
    fire.click();
    const after = state();
    expect(after.combat!.enemies[2].noAttack).toBe(true);
    expect(after.players[0].crystals.blue).toBe(0);
    expect(document.querySelector('.cerow.picking')).toBeNull();
  });

  it("Magic Talent's strong half asks only its own blue; the Spell to take comes next, each with the mana it needs", async () => {
    await open(game('magic-talent'));
    half(0, 'strong').click();
    expect(ways().every((w) => !w.includes('+'))).toBe(true);
    expect(ways()).toContain('Blue crystal (you have 1)');
    [...document.querySelectorAll<HTMLElement>('.paypop button')].find((b) => b.textContent!.includes('Blue crystal'))!.click();
    expect(document.querySelector('.choices .crumbs')!.textContent).toContain('pay blue crystal');
    const offer = state().offers.spells.map((id) => CARDS[id].name);
    expect(bar().filter((b) => b.startsWith('Take ')).map((b) => b.replace(/^Take (.*?) to the discard pile.*$/, '$1')).sort()).toEqual([...offer].sort());
  });

  it('Mind Read names a colour: short buttons, and what naming it does said once above them', async () => {
    await open(game('mind-read'));
    half(0, 'basic').click();
    document.querySelector<HTMLElement>('.paypop button')!.click();
    expect(document.querySelector('.choices .ask')!.textContent).toBe('Gain a crystal of the colour named; each other hero discards a Spell or Action card of it from hand, or shows a hand with none');
    expect(bar().filter((b) => b !== '✕')).toEqual(['Red', 'Blue', 'Green', 'White']);
  });

  it('Learning opens the Advanced Actions on offer as cards, says what is missing, and takes one', async () => {
    const s = game('learning');
    await open(s);
    half(0, 'basic').click();
    const learn = () => document.querySelector<HTMLElement>('[data-learnopen]')!;
    expect(learn().textContent).toContain('Learning: take an Advanced Action for 6 Influence');
    expect(learn().textContent).toContain('(you have 2)');
    // No list of "Learning: take …" buttons in the panel any more.
    expect([...document.querySelectorAll('.turnbox [data-act]')].some((b) => b.textContent!.includes('Learning: take'))).toBe(false);
    learn().click();
    const view = document.querySelector('[data-learnview]')!;
    expect(view.querySelector('.pilehead b')!.textContent).toBe('Learning: take an Advanced Action');
    const cards = () => [...document.querySelectorAll<HTMLElement>('[data-learnview] .recruitcard')];
    expect(cards().map((c) => c.querySelector('.face .cname, .face .ctitle')!.textContent)).toEqual(s.offers.advanced.map((id) => CARDS[id].name));
    expect(cards().every((c) => c.querySelector('.sitewhy')!.textContent === 'Needs 6 Influence (you have 2)')).toBe(true);
    document.querySelector<HTMLElement>('[data-learn-close]')!.click();
    expect(document.querySelector('[data-learnview]')).toBeNull();
    // Enough Influence: Promise (2) and two cards sideways (1 each).
    half(3, 'basic').click();
    for (const i of [1, 0]) {
      document.querySelector<HTMLElement>(`.hand .card[data-card="${i}"] [data-side]`)?.click();
      [...document.querySelectorAll<HTMLElement>(`.hand .card[data-card="${i}"] .sidetab, .hand .card[data-card="${i}"] .sidemenu button`)].find((b) => b.textContent!.includes('Influence'))!.click();
    }
    expect(state().players[0].influencePoints).toBe(6);
    learn().click();
    const first = cards()[0].querySelector<HTMLElement>('button.primary')!;
    expect(first.textContent).toContain('Take for 6 Influence');
    first.click();
    expect(state().players[0].discard).toContain(s.offers.advanced[0]);
    expect(document.querySelector('[data-learnview]')).toBeNull();
    expect(document.querySelector('[data-learnopen]')).toBeNull();
  });
});

describe('In Need, as printed in the Ultimate Edition', () => {
  it('gives Influence 3, +1 per Wound; strong 5, +2 per Wound', () => {
    let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    s.turnIndex = s.turnOrder.indexOf(0);
    const p = s.players[0];
    p.hand = ['in-need', 'wound'];
    p.crystals = { red: 0, blue: 0, green: 1, white: 0 };
    const play = (mode: 'basic' | 'strong') => {
      const a = legalActions(s).find((x) => x.type === 'playCard' && x.handIndex === 0 && x.mode === mode)!;
      return applyAction(s, a).state.players[0].influencePoints;
    };
    expect(play('basic')).toBe(4);
    expect(play('strong')).toBe(7);
  });
});
