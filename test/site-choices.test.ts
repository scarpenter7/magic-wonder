// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, createGame, currentPlayerId, legalActions, applyAction, type GameState } from '../src/engine';

// Sam, 2026-12-08: at a city, "Buy an Advanced Action" seemed not to respond: its choices opened above the window. Then:
// buying an Advanced Action works just as recruiting does, a pop-up of the cards on offer, each with its price and a
// button to buy it, or why it cannot be bought. A Spell at a mage tower or blue city is bought the same way. Other
// options with several choices still open under the option, in the panel.
function atSite(tweak: (s: GameState, p: GameState['players'][number]) => void): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  if (s.players[currentPlayerId(s)!].controller !== 'human') s.turnIndex = s.turnOrder.indexOf(0);
  // (The other hero stands elsewhere: once the portal is another place, two heroes could not both be there.)
  Object.assign(s.players[1 - currentPlayerId(s)!], { q: 0, r: -1 });
  tweak(s, s.players[currentPlayerId(s)!]);
  return s;
}
function atGreenCity(): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  const pid = currentPlayerId(s)!;
  if (s.players[pid].controller !== 'human') s.turnIndex = s.turnOrder.indexOf(0);
  const p = s.players[currentPlayerId(s)!];
  Object.assign(s.hexes[`${p.q},${p.r}`], { site: 'city', color: 'green', owner: p.id, garrison: [], shields: { [p.id]: 1 } });
  p.influencePoints = 9;
  return s;
}

describe('a site\'s choices open in the panel, under the option', () => {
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
  const cards = () => [...document.querySelectorAll<HTMLElement>('[data-buyview] .recruitcard')];

  it('Buy an Advanced Action at a green city opens the offer as cards, each with its price; a click buys one', async () => {
    const s = atGreenCity();
    const offer = s.offers.advanced.slice();
    await open(s);
    const option = document.querySelector<HTMLElement>('.sitebox [data-siteopt="advanced"]')!;
    expect(option.querySelector('.more')).toBeNull();
    option.click();
    // No list in the panel: a pop-up, as Recruit's.
    expect(document.querySelector('.sitebox > .choices')).toBeNull();
    const view = document.querySelector('[data-buyview="advanced"]')!;
    expect(view.classList.contains('recruitview')).toBe(true);
    expect(view.querySelector('.pilehead b')!.textContent).toBe('Buy an Advanced Action at the green city');
    expect(view.querySelector('.pilehead .chip')!.textContent).toBe('Influence to spend: 10');
    expect(cards().map((c) => c.querySelector('.face .cname, .face .ctitle')!.textContent)).toEqual([...offer.map((id) => CARDS[id].name), 'Top card of the deck, unseen until you buy it']);
    expect(cards().map((c) => c.querySelector('button')!.textContent!.trim())).toEqual([...offer, ''].map(() => 'Buy for 6 Influence'));
    // Closed and opened again, as Recruit's.
    document.querySelector<HTMLElement>('[data-buy-close]')!.click();
    expect(document.querySelector('[data-buyview]')).toBeNull();
    option.isConnected ? option.click() : document.querySelector<HTMLElement>('.sitebox [data-siteopt="advanced"]')!.click();
    cards()[1].querySelector('button')!.click();
    vi.advanceTimersByTime(1500);
    const after = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    expect(after.offers.advanced).not.toContain(offer[1]);
    expect(document.querySelector('[data-buyview]')).toBeNull();
  });

  it('with too little Influence, the option says why and opens nothing, as Recruit', async () => {
    await open(atSite((s, p) => { Object.assign(s.hexes[`${p.q},${p.r}`], { site: 'city', color: 'green', owner: p.id, garrison: [], shields: { [p.id]: 1 } }); p.influencePoints = 2; }));
    const option = document.querySelector<HTMLButtonElement>('.sitebox [data-siteopt="advanced"], .sitebox .siteopt.off button')!;
    expect(option.disabled).toBe(true);
    expect(document.querySelector('.sitebox')!.textContent).toContain('Needs 6 Influence (you have 3)');
  });

  it('a Spell at a mage tower: each card says what it costs, its mana included, or why it cannot be bought', async () => {
    const s = atSite((st, p) => {
      Object.assign(st.hexes[`${p.q},${p.r}`], { site: 'mageTower', owner: p.id, garrison: [] });
      p.influencePoints = 8;
      for (const c of ['red', 'blue', 'green', 'white'] as const) p.crystals[c] = 0;
      for (const c of Object.keys(p.tokens) as (keyof typeof p.tokens)[]) p.tokens[c] = 0;
      // No die to take from the Source this turn.
      p.diceUsed = 1;
      p.extraDice = 0;
      p.crystals[CARDS[st.offers.spells[0]].color as 'red'] = 1;
    });
    const spells = s.offers.spells.slice();
    await open(s);
    document.querySelector<HTMLElement>('.sitebox [data-siteopt="spell"]')!.click();
    const view = document.querySelector('[data-buyview="spell"]')!;
    expect(view.querySelector('.pilehead b')!.textContent).toBe('Buy a Spell at the mage tower');
    const first = cards()[0];
    expect(first.querySelector('button')!.textContent!.trim()).toBe(`Buy for 7 Influence and a ${CARDS[spells[0]].color} crystal`);
    for (const [i, c] of cards().entries()) {
      if (i === 0 || CARDS[spells[i]].color === CARDS[spells[0]].color) continue;
      expect(c.classList.contains('off')).toBe(true);
      expect(c.querySelector('.sitewhy')!.textContent).toBe(`No ${CARDS[spells[i]].color} mana to pay with`);
    }
    first.querySelector('button')!.click();
    vi.advanceTimersByTime(1500);
    const after = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    expect(after.offers.spells).not.toContain(spells[0]);
  });

  it('choices that still open in the panel are in its flow, not floating above it', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/\.sitebox > \.choices \{ position: static;/);
  });
});
