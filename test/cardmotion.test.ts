// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createGame, type Action, type GameState } from '../src/engine';
import { cardMotion, manaMotion, type CardStep } from '../src/ui/cardmotion';

/**
 * Cards on the move, checked without a browser: jsdom has no animation engine and lays nothing out, so every
 * element gets a place on screen and a stand-in records the animations asked for. What is checked is which
 * pictures set off where: card backs dealt from the draw pile, faces swept to the discard pile, and so on.
 */

let asked: { el: Element; frames: Keyframe[]; delay: number }[] = [];
const realRect = Element.prototype.getBoundingClientRect;

beforeEach(() => {
  asked = [];
  (Element.prototype as any).animate = function (this: Element, frames: Keyframe[], o: KeyframeAnimationOptions) { asked.push({ el: this, frames, delay: Number(o?.delay ?? 0) }); return {}; };
  // Cards in the hand sit side by side; everything else at one spot.
  Element.prototype.getBoundingClientRect = function (this: Element) { return at(Number((this as HTMLElement).dataset?.card ?? 0)); };
});
afterEach(() => {
  delete (Element.prototype as any).animate;
  Element.prototype.getBoundingClientRect = realRect;
  document.body.innerHTML = '';
});

const at = (i: number): DOMRect => ({ left: 10 + i * 150, top: 10, right: 150 + i * 150, bottom: 200, width: 140, height: 190, x: 10 + i * 150, y: 10, toJSON: () => ({}) }) as DOMRect;

const game = (): GameState => createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Arythea', controller: 'ai' }] });

/** The screen as `main.ts` draws it, reduced to what the motion looks at: the map, the hero, the hand and its piles. */
function screen(s: GameState, pid = 0): void {
  document.body.innerHTML = `<div class="mapwrap"><svg id="map"><g data-key="hero-${pid}"><g class="in"></g></g></svg></div>
    <span data-key="portrait-1"></span>
    <div class="res"><span class="piles"><button class="pilebtn" data-pile="draw"></button><button class="pilebtn" data-pile="discard"></button></span></div>
    <div class="hand" data-handof="${pid}">${s.players[pid].hand.map((id, i) => `<div class="face card" data-card="${i}" data-cardid="${id}"></div>`).join('')}</div>`;
}

function step(prev: GameState, next: GameState, action: Action = { type: 'endTurn' }, extra: Partial<CardStep> = {}): CardStep {
  const rect = document.body.getBoundingClientRect();
  return {
    prev, next, action, actor: 0, landed: 0, keys: new Map(), numRects: new Map(),
    hand: { pid: 0, cards: prev.players[0].hand.map((id, i) => ({ id, rect: at(i) })) },
    piles: new Map([['draw', rect], ['discard', rect]]),
    ...extra,
  };
}

const flying = (cls: string): number => document.querySelectorAll(`#fx .flycard.${cls}`).length;

describe('cards on the move', () => {
  it('sweeps the table onto the discard pile at the end of a turn, then deals the new cards face down and turns them up', () => {
    const prev = game();
    const p = prev.players[0];
    p.playArea = p.hand.splice(0, 2);
    const next = structuredClone(prev);
    const q = next.players[0];
    q.discard.push(...q.playArea);
    q.playArea = [];
    q.hand.push(q.deck.pop()!, q.deck.pop()!);
    screen(next);
    const out = cardMotion(step(prev, next));
    expect(out.hand).toBe(true);
    expect(flying('tossed')).toBe(2);
    expect(flying('dealt')).toBe(2);
    expect(document.querySelectorAll('#fx .dealt .cardback').length).toBe(2);
    // The two new cards wait, edge on, for the cards dealt to them.
    const turned = asked.filter((a) => a.el.matches('.hand [data-card]') && String(a.frames[0].transform).includes('rotateY(-90deg)'));
    expect(turned.map((a) => (a.el as HTMLElement).dataset.card)).toEqual(['3', '4']);
    expect(Math.min(...turned.map((a) => a.delay))).toBeGreaterThan(300);
    expect(out.ms).toBeGreaterThan(800);
  });

  it('sends a card discarded from the hand to the discard pile, and closes the gap', () => {
    const prev = game();
    const next = structuredClone(prev);
    const q = next.players[0];
    q.discard.push(...q.hand.splice(1, 1));
    screen(next);
    const out = cardMotion(step(prev, next, { type: 'rest', handIndex: 1 }, { cardId: prev.players[0].hand[1] }));
    // Shown on its way to the pile, so the table's flourish is not wanted.
    expect(out.playedFrom).toBeNull();
    expect(flying('tossed')).toBe(1);
    expect(flying('dealt')).toBe(0);
    // The cards after it slide left into its place.
    expect(asked.some((a) => a.el.matches('.hand [data-card]') && String(a.frames[0].transform).startsWith('translate('))).toBe(true);
  });

  it('leaves the card played to the table for the table to show', () => {
    const prev = game();
    const next = structuredClone(prev);
    const q = next.players[0];
    q.playArea.push(...q.hand.splice(0, 1));
    screen(next);
    const out = cardMotion(step(prev, next, { type: 'playCard', handIndex: 0, mode: 'basic', ops: [] }, { cardId: prev.players[0].hand[0] }));
    expect(out.playedFrom).toBeDefined();
    expect(out.playedFrom).not.toBeNull();
    expect(document.querySelectorAll('#fx .flycard').length).toBe(0);
  });

  it('brings a Wound from the hero into the hand as the blow lands, and heals one away in a glow', () => {
    const prev = game();
    const hurt = structuredClone(prev);
    hurt.players[0].hand.push('wound');
    screen(hurt);
    cardMotion(step(prev, hurt, { type: 'assignDamage', to: -1 }, { landed: 230 }));
    expect(flying('wounding')).toBe(1);
    const shake = asked.find((a) => a.el.matches('.hand [data-card="5"]') && a.frames.length === 6);
    expect(shake!.delay).toBeGreaterThan(230);

    document.body.innerHTML = '';
    const healed = structuredClone(hurt);
    healed.players[0].hand.pop();
    screen(healed);
    cardMotion(step(hurt, healed, { type: 'buyHealing' }));
    expect(flying('healed')).toBe(1);
    expect(document.querySelectorAll('#fx .spark').length).toBeGreaterThan(4);
  });

  it('carries a card won from its offer to the draw pile', () => {
    const prev = game();
    const won = prev.offers.advanced[0];
    const next = structuredClone(prev);
    next.offers.advanced.shift();
    next.players[0].deck.push(won);
    screen(next);
    const rect = document.body.getBoundingClientRect();
    const out = cardMotion(step(prev, next, { type: 'claim', index: 0 }, { keys: new Map([[`offer-${won}`, { rect }]]) }));
    expect(flying('prize')).toBe(1);
    expect(document.querySelector('#fx .prize .face')!.className).toContain('t-advanced');
    expect(out.ms).toBeGreaterThan(1500);
  });

  it('gathers everything into the draw pile at the end of a Round, shuffles it and deals a new hand', () => {
    const prev = game();
    prev.players[0].discard = prev.players[0].deck.splice(0, 4);
    const next = structuredClone(prev);
    next.round++;
    const q = next.players[0];
    q.deck = [...q.deck, ...q.hand, ...q.discard];
    q.hand = [];
    q.discard = [];
    for (let k = 0; k < 5; k++) q.hand.push(q.deck.pop()!);
    screen(next);
    cardMotion(step(prev, next, { type: 'endTurn' }));
    // The old hand goes back to the draw pile, the discard pile is gathered into it, and it is shuffled.
    expect(flying('tossed')).toBe(5 + 4);
    expect(flying('riffle')).toBe(6);
    expect(flying('dealt')).toBe(5);
  });

  it('puts a card taken back with Undo back in its place from the table', () => {
    const prev = game();
    const card = prev.players[0].hand[0];
    prev.players[0].playArea.push(prev.players[0].hand.shift()!);
    const next = structuredClone(prev);
    next.players[0].hand.push(next.players[0].playArea.pop()!);
    screen(next);
    cardMotion(step(prev, next, { type: 'endPhase' }, { undo: true }));
    expect(document.querySelector('#fx .flycard.tossed .face')!.className).toContain(`k-`);
    expect(document.querySelectorAll('#fx .flycard').length).toBe(1);
    expect(next.players[0].hand.at(-1)).toBe(card);
  });

  it('shows another hero drawing at their portrait', () => {
    const prev = game();
    const next = structuredClone(prev);
    next.players[1].hand.push(next.players[1].deck.pop()!, next.players[1].deck.pop()!);
    screen(next);
    const out = cardMotion({ ...step(prev, next), actor: 1 });
    expect(document.querySelectorAll('#fx .flycard.dealt.mini').length).toBe(2);
    expect(out.ms).toBeGreaterThan(0);
  });

  it('flies the mana paid to what it pays for', () => {
    const prev = game();
    const rect = document.body.getBoundingClientRect();
    screen(prev);
    const pay: Action = { type: 'playCard', handIndex: 0, mode: 'strong', ops: [{ op: 'pay', payment: { from: 'die', index: 1, as: 'red' } }, { op: 'pay', payment: { from: 'crystal', color: 'blue' } }] };
    const ms = manaMotion(step(prev, prev, pay, { keys: new Map([['die-1', { rect }]]), numRects: new Map([['tc0-blue', rect]]) }), prev.source);
    expect(document.querySelectorAll('#fx .orb').length).toBe(2);
    expect(ms).toBeGreaterThan(400);
  });
});

describe('In play strip sizes (G49)', () => {
  it('takes its card height from the set card height, so a turned card is never cut off', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    // The holder is half the card: its height (and a sideways holder's width) follows --fh-card, not a number.
    expect(css).toMatch(/\.tablecards \{[^}]*--th: calc\(var\(--fh-card[^)]*\) \/ 2\)/);
    expect(css).toMatch(/\.tcard \.face \{[^}]*zoom: \.5;[^}]*height: var\(--fh-card\)/);
    expect(css).not.toMatch(/--tfh/);
    // Every set that draws cards gives them a height.
    for (const set of ['storybook', 'classic']) expect(css).toMatch(new RegExp(`body\\[data-css="${set}"\\] \\{[^}]*--fh-card: \\d+px`));
  });
});

describe('In play strip on pointing (G132)', () => {
  it('moves no card in play when pointed at, while the hand keeps its lift', async () => {
    const { readFileSync } = await import('node:fs');
    const shared = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(shared).not.toMatch(/\.tcard:hover \{[^}]*transform: translate/);
    // Every set lifts a card on pointing (.card:not(.dead):hover); the strip's cards are exempt, with more weight.
    expect(shared).toMatch(/\.tcard \.card:not\(\.dead\):hover, \.tcard \.card\.sel:hover \{ transform: none; \}/);
    for (const f of ['style-classic.css', 'style-storybook.css']) expect(readFileSync(`src/ui/${f}`, 'utf8')).toMatch(/\.card:not\(\.dead\):hover \{ transform: translateY/);
    expect(shared).toMatch(/\.tray \.hand \.card:hover \{ transform: translateY/);
  });
});
