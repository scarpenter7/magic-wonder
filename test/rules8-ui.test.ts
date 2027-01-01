// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, UNIT, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState, type Hex, type Player } from '../src/engine';

// Rules 8 on the screen (Sam, 2026-12-27: "make sure for monasteries and mage towers, the buy adv actions/spells brings
// up a similar screen that resembles the unit recruiting screen"), and the choices the Ultimate Edition rulebook brings.

function turn(set: (s: GameState, p: Player) => void, rules?: number): GameState {
  let s = createGame({ seed: 7, rules, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s).find((a) => a.type === 'chooseTactic' && a.tactic === 1) ?? legalActions(s)[0]).state;
  s = structuredClone(s);
  const p = s.players[currentPlayerId(s)!];
  Object.assign(p, { hand: ['march', 'rage'], q: 0, r: 0 });
  set(s, p);
  return s;
}
const AWAY = [0, -1] as const;
function here(s: GameState, set: Partial<Hex>, at = '0,0'): void {
  const h = s.hexes[at];
  for (const k of ['site', 'color', 'enemy', 'rampaging', 'owner', 'garrison'] as const) delete h[k];
  Object.assign(h, { terrain: 'plains' }, set);
  if (at !== '0,0') return;
  // (The portal gone, the others stand elsewhere: with one of them on its space the hero could only walk on, rules 9.)
  for (const o of s.players) if (o.id !== currentPlayerId(s)! && o.q === 0 && o.r === 0) Object.assign(o, { q: AWAY[0], r: AWAY[1] });
}
const act = (s: GameState, pred: (a: Action) => boolean): GameState => applyAction(s, legalActions(s).find(pred)!).state;
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const $ = <T extends HTMLElement>(q: string): T | null => document.querySelector<T>(q);
const $$ = (q: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(q)];
const button = (words: RegExp): HTMLElement | undefined => $$('button[data-act]').find((b) => words.test(text(b)));

describe('rules 8 on the screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  /** A pop-up of things to buy, piece by piece, whatever it sells. */
  const shape = (view: Element) => ({
    frame: [...view.classList].filter((c) => c !== 'buyview' && c !== 'opening'),
    // (Recruit's head also counts the Command tokens, which cards do not take.)
    head: [...view.querySelector('.pilehead')!.children].map((c) => c.tagName + (c.className ? `.${c.className}` : '')).filter((c, i, l) => l.indexOf(c) === i),
    cards: [...view.querySelectorAll('.pilebody > .pilecards > .recruitcard')].map((c) => [!!c.querySelector('.face'), !!c.querySelector('button.primary, .sitewhy')]),
  });

  it('a monastery opens its Advanced Actions as Recruit opens its Units: the same pop-up, cards, prices and way back', async () => {
    const s = turn((g, p) => {
      here(g, { site: 'monastery' });
      p.influencePoints = 9;
      g.offers.monastery = ['training', 'ice-shield'];
      g.offers.units = ['herbalists', 'peasants', 'utem-guardsmen', 'foresters'];
    });
    await show(s);
    $('.sitebox [data-siteopt="recruit"]')!.click();
    const recruit = shape($('.recruitview')!);
    $('.recruitview [data-recruit-close], .recruitview .pilehead button')!.click();
    expect($('.recruitview')).toBeNull();
    expect(text($('.sitebox [data-siteopt="advanced"]'))).toContain('Buy an Advanced Action');
    $('.sitebox [data-siteopt="advanced"]')!.click();
    const view = $('[data-buyview="advanced"]')!;
    const buy = shape(view);
    expect(buy.frame).toEqual(recruit.frame);
    expect(buy.head).toEqual(recruit.head);
    expect(buy.cards).toEqual([[true, true], [true, true]]);
    expect(recruit.cards.every(([face, below]) => face && below)).toBe(true);
    expect(text(view.querySelector('.pilehead b'))).toBe('Buy an Advanced Action at the monastery');
    expect(text(view.querySelector('.pilehead .chip'))).toBe('Influence to spend: 9');
    expect([...view.querySelectorAll('.recruitcard .cname, .recruitcard .ctitle')].map(text)).toEqual(['training', 'ice-shield'].map((id) => CARDS[id].name));
    expect([...view.querySelectorAll('.recruitcard button')].map(text)).toEqual(['Buy for 6 Influence', 'Buy for 6 Influence']);
    // The cards are among the Units on offer in the side column too, whoever looks.
    expect($$('.monasteryoffer .face')).toHaveLength(2);
    view.querySelectorAll<HTMLElement>('.recruitcard button')[1].click();
    vi.advanceTimersByTime(1500);
    const p = saved().players[currentPlayerId(s)!];
    expect(p.deck.at(-1)).toBe('ice-shield');
    expect(saved().offers.monastery).toEqual(['training']);
    // The locals are dealt with already, and 3 Influence is too little for another: the option says why.
    expect(text($('.sitebox'))).toContain('Needs 6 Influence (you have 3)');
  });

  it('with nothing left to sell the monastery says so', async () => {
    await show(turn((g, p) => { here(g, { site: 'monastery' }); p.influencePoints = 9; g.offers.monastery = []; }));
    expect(text($('.sitebox'))).toContain('None on offer until the next Round');
  });

  it('a mage tower sells Spells the same way, with a button for each kind of mana that could pay', async () => {
    const s = turn((g, p) => {
      here(g, { site: 'mageTower', owner: 1 - p.id });
      g.offers.spells = ['fireball', 'snowstorm', 'tremor'];
      g.source.forEach((d, i) => { d.color = i ? 'black' : 'red'; });
      Object.assign(p, { influencePoints: 7, crystals: { red: 1, blue: 1, green: 0, white: 0 }, tokens: { ...p.tokens, red: 1 } });
    });
    await show(s);
    $('.sitebox [data-siteopt="spell"]')!.click();
    const view = $('[data-buyview="spell"]')!;
    expect(view.classList.contains('recruitview')).toBe(true);
    const cards = [...view.querySelectorAll('.recruitcard')];
    expect(cards).toHaveLength(3);
    expect(text(cards[0])).toContain('Buy for 7 Influence and:');
    expect([...cards[0].querySelectorAll('button')].map(text).sort()).toEqual(['Crystal', 'Die', 'Token']);
    expect([...cards[0].querySelectorAll('button')].map((b) => b.title).sort()).toEqual(['Buy for 7 Influence and a red Source die', 'Buy for 7 Influence and a red crystal', 'Buy for 7 Influence and a red token']);
    expect([...cards[0].querySelectorAll('button')].every((b) => b.querySelector('svg, .tok'))).toBe(true);
    expect([...cards[1].querySelectorAll('button')].map(text)).toEqual(['Buy for 7 Influence and a blue crystal']);
    // Nothing to pay with: the card is there, greyed, and says what is missing.
    const third = CARDS.tremor.color!;
    if (third !== 'red' && third !== 'blue') {
      expect(cards[2].classList.contains('off')).toBe(true);
      expect(text(cards[2])).toContain(`No ${third} mana to pay with`);
    }
    [...cards[0].querySelectorAll<HTMLElement>('button')].find((b) => text(b) === 'Crystal')!.click();
    vi.advanceTimersByTime(1500);
    const p = saved().players[currentPlayerId(s)!];
    expect([p.crystals.red, p.tokens.red, p.deck.at(-1)]).toEqual([0, 1, 'fireball']);
  });

  it('attacks land in the order they are taken', async () => {
    let s = turn((g, p) => {
      here(g, { enemy: 'swordsmen', rampaging: 'orc' }, '1,0');
      Object.assign(p, { handLimit: 30, hand: ['march'], units: [{ id: 'peasants', spent: false, wounds: 0 }] });
    });
    s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
    s.combat!.enemies.push({ ...structuredClone(s.combat!.enemies[0]), enemyId: 'prowlers', hexKey: null });
    s = act(s, (a) => a.type === 'endPhase');
    await show(s);
    const row = (i: number): HTMLElement => $(`.cerow[data-key="ce-${i}"]`)!;
    // The second first, on the Peasants; then the first, on the hero.
    row(1).querySelector<HTMLElement>('[data-accept]:not([data-tohand])')!.click();
    expect(text($('.takechoice'))).toContain('Attacks land in the order you take them.');
    $('[data-take-to]:not([data-take-to=""])')!.click();
    if ($('.takechoice')) $('[data-take-to=""]')!.click();
    row(0).querySelector<HTMLElement>('[data-tohand]')!.click();
    vi.advanceTimersByTime(3000);
    const e = saved().combat!.enemies;
    expect(saved().combat!.phase).toBe('attack');
    expect(e[1].hurt!.units.map((u) => u.id)).toEqual(['peasants']);
    expect(e[0].hurt!.wounds).toBeGreaterThan(0);
  });

  it('rewards say what comes first, and another can be claimed before it; a gold die asks for its colour', async () => {
    let s = turn((_, p) => { p.rewards = ['spell', 'artifact']; p.cardsUsed = 1; });
    s = act(s, (a) => a.type === 'endTurn');
    s.players[currentPlayerId(s)!].pending.unshift({ kind: 'crystal' });
    await show(s);
    expect(text($('.lvlup .ask'))).toBe('Gold rolled: pick the colour of your crystal');
    expect($$('.crystalpick')).toHaveLength(4);
    expect($$('.rewardorder button').map(text)).toEqual(['A Spell', 'An Artifact'].map((x) => expect.stringMatching(new RegExp(x.replace(/^An? /, ''), 'i'))));
    $$('.rewardorder button')[1].click();
    vi.advanceTimersByTime(1500);
    expect(text($('.lvlup .ask'))).toContain('Pick the Artifact to keep');
    expect($('.rewardorder')).toBeNull();
  });

  it('two Artifacts won together: the pop-up says how many are kept', async () => {
    let s = turn((_, p) => { p.rewards = ['artifact', 'artifact']; p.cardsUsed = 1; });
    s = act(s, (a) => a.type === 'endTurn');
    await show(s);
    expect(text($('.lvlup .ask'))).toContain('2 of these 3 are yours');
  });

  it('ending the turn says a card is owed, or that the hero has to fall back', async () => {
    await show(turn((g, p) => {
      here(g, {});
      here(g, { terrain: 'lake' }, '1,0');
      Object.assign(p, { q: 1, r: 0, trail: ['0,0'], cardsUsed: 1, actionsTaken: 1, diceUsed: 1 });
    }));
    expect(text($('[data-withdraw]'))).toBe('Nobody can stop here: back to safe ground, 1 Wound');
    $('[data-withdraw]')!.closest<HTMLElement>('[data-act]')!.click();
    vi.advanceTimersByTime(3000);
    for (let i = 0; i < 4; i++) { button(/^End turn/)?.click(); vi.advanceTimersByTime(1500); }
    const p = saved().players[0].q === 0 && saved().players[0].hand.includes('wound') ? saved().players[0] : saved().players[1];
    expect([p.q, p.r, p.hand.filter((c) => c === 'wound').length]).toEqual([0, 0, 1]);
  });

  it('a turn of Units alone asks for one card before the next hero plays', async () => {
    let s = turn((_, p) => { Object.assign(p, { actionDone: true, actionsTaken: 1, cardsUsed: 0 }); });
    s = act(s, (a) => a.type === 'endTurn');
    await show(s);
    expect(document.body.textContent).toContain('you used no card this turn, so discard one');
    expect(button(/^End turn/)).toBeUndefined();
  });

  it('between two Rounds each hero with a Banner is asked, then the Round begins', async () => {
    let s = turn((g, p) => {
      here(g, {});
      p.units = [{ id: 'peasants', spent: false, wounds: 0, banner: 'banner-of-courage' } as Player['units'][number]];
      Object.assign(p, { cardsUsed: 1, deck: ['march'] });
      g.endAnnouncedBy = 1 - p.id;
      g.finalTurnsLeft = 1;
    });
    const id = currentPlayerId(s)!;
    s = act(s, (a) => a.type === 'endTurn');
    while (s.endOfTurn) s = act(s, (a) => a.type === 'finishTurn');
    expect(s.bannerQueue).toEqual([id]);
    await show(s);
    expect(document.body.textContent).toContain('A new Round begins: take a Banner back into your deck');
    const take = button(/Banner of Courage/)!;
    expect(text(take)).toContain(UNIT.peasants.name);
    take.click();
    vi.advanceTimersByTime(3000);
    const after = saved();
    expect(after.round).toBe(2);
    expect([...after.players[id].hand, ...after.players[id].deck]).toContain('banner-of-courage');
  });
});
