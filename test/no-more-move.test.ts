// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, Game, SKILL, UNIT, applyAction, createGame, currentPlayerId, legalActions, pastActions, type Action, type GameState, type Player } from '../src/engine';
import { AiHero } from '../src/ai/ai';
import { canon } from '../src/net/protocol';
import { resolve } from '../src/net/session';
import { NO_MORE_MOVE, noMoreMove } from '../src/ui/options';
import { answers, closed, go } from './panel';

// "after performing an action that blocks move later (combat, recruit etc.), it should block the player from playing move
// cards since they can't move. That includes cards played sideways." (Sam, 2026-12-30)

type Play = Extract<Action, { type: 'playCard' }>;
const plays = (s: GameState, card: string, mode?: string, from = legalActions(s)): Play[] => from.filter((a): a is Play => a.type === 'playCard' && s.players[currentPlayerId(s)!].hand[a.handIndex] === card && (!mode || a.mode === mode));
const words = (s: GameState, card: string, mode?: string): string[] => plays(s, card, mode).map((a) => a.ops.filter((o) => o.op !== 'pay').map((o) => ('n' in o ? `${o.op} ${o.n}` : o.op)).join(' + '));
const run = (s: GameState, a: Action | undefined): GameState => { expect(a).toBeTruthy(); return applyAction(s, a!).state; };

/** Sam to act, by day, on a village with Influence to spend. */
function village(tweak: (p: Player, s: GameState) => void = () => undefined): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.time = 'day';
  s.turnIndex = s.turnOrder.indexOf(0);
  const p = s.players[0];
  Object.assign(p, { hand: ['march'], deck: ['stamina', 'promise', 'march', 'stamina'], discard: [], units: [], skills: [], influencePoints: 9, movePoints: 3, cardsUsed: 1, actionsTaken: 1, crystals: { red: 1, blue: 1, green: 1, white: 1 }, tokens: { red: 0, blue: 0, green: 0, white: 0 } });
  // Bo is out of the way: on a hero's space nobody deals.
  Object.assign(s.players[1], { q: 1, r: -1 });
  s.hexes[`${p.q},${p.r}`].site = 'village';
  s.offers.units = ['peasants', 'peasants', 'foresters'];
  s.source.forEach((d) => { d.takenBy = 1; });
  tweak(p, s);
  return s;
}
/** The same, after recruiting the Peasants at the head of the offer. */
const recruited = (tweak?: (p: Player, s: GameState) => void): GameState => run(village(tweak), legalActions(village(tweak)).find((a) => a.type === 'recruit' && a.index === 0));
/** Sam's turn after its action (a fight), or after a rest. */
const after = (what: 'actionDone' | 'rested', tweak: (p: Player, s: GameState) => void): GameState => village((p, s) => { p[what] = true; p.movePoints = p.influencePoints = 0; tweak(p, s); });

describe('after dealing with the locals', () => {
  it('Move cards are closed, and a sideways card gives Influence only', () => {
    const hand = ['march', 'stamina', 'swiftness', 'path-finding', 'frost-bridge', 'agility', 'ambush', 'tirelessness', 'savage-harvesting'];
    const before = village((p) => { p.hand = [...hand]; });
    for (const id of hand) expect(words(before, id, 'sidewaysMove')).toEqual(['move 1']);
    expect(words(before, 'march', 'basic')).toEqual(['move 2']);
    const s = recruited((p) => { p.hand = [...hand]; });
    expect(s.players[0].movePoints).toBe(0);
    for (const id of hand) expect(plays(s, id).map((a) => a.mode), id).toEqual(['sidewaysInfluence']);
  });

  it('buying healing ends it as well', () => {
    const s0 = village((p) => { p.hand = ['march', 'wound']; });
    const s = run(s0, legalActions(s0).find((a) => a.type === 'buyHealing'));
    expect(plays(s, 'march').map((a) => a.mode)).toEqual(['sidewaysInfluence']);
  });

  it('no card, Unit or Skill gives a play that is nothing but Move', () => {
    const walks = new Set(['move', 'moveBonus', 'terrain', 'terrainOnce', 'harvest', 'flight', 'spaceBending', 'pay']);
    const look = (tweak: (p: Player, s: GameState) => void): void => {
      for (const time of ['day', 'night'] as const) {
        const s = recruited((p, x) => { p.level = 5; tweak(p, x); x.time = time; });
        for (const a of legalActions(s)) if ('ops' in a && a.ops.some((o) => o.op !== 'pay')) expect(a.ops.every((o) => walks.has(o.op)), JSON.stringify(a)).toBe(false);
      }
    };
    for (const id of Object.keys(CARDS)) if (id !== 'wound') look((p) => { p.hand = [id]; p.blackTokens = 1; });
    for (const id of Object.keys(UNIT)) look((p) => { p.units = [{ id, spent: false, wounds: 0, damaged: false }]; });
    for (const id of Object.keys(SKILL)) look((p) => { p.skills = [{ id, flipped: false, usedThisTurn: false }]; });
  });

  it('a card that also does something that still counts can be played for that', () => {
    // Refreshing Walk heals while there is a Wound to heal; without one it only walks.
    expect(words(recruited((p) => { p.hand = ['refreshing-walk', 'wound']; }), 'refreshing-walk', 'basic')).toEqual(['heal 1']);
    expect(words(recruited((p) => { p.hand = ['refreshing-walk']; }), 'refreshing-walk', 'basic')).toEqual([]);
    // Steady Tempo goes back to the deck.
    expect(words(recruited((p) => { p.hand = ['steady-tempo']; }), 'steady-tempo', 'basic')).toEqual(['tempo']);
    expect(words(recruited((p) => { p.hand = ['steady-tempo']; p.deck = []; }), 'steady-tempo', 'basic')).toEqual([]);
    // One effect of several.
    expect(words(recruited((p) => { p.hand = ['pure-magic']; }), 'pure-magic', 'basic')).toEqual(['influence 4']);
    expect(words(recruited((p) => { p.hand = ['improvisation', 'rage']; }), 'improvisation', 'basic')).toEqual(['discard + influence 3']);
    // A card that makes another stronger is not played with one that only walks.
    expect(plays(recruited((p) => { p.hand = ['concentration', 'march']; }), 'concentration', 'strong')).toEqual([]);
    expect(words(recruited((p) => { p.hand = ['concentration', 'promise']; }), 'concentration', 'strong')).toEqual(['playExtra + influence 6']);
  });

  it('the turn can always be ended or gone on with: a hero who has used no card still can', () => {
    const s = recruited((p) => { p.hand = ['march']; p.cardsUsed = 0; });
    expect(legalActions(s).some((a) => a.type === 'endTurn')).toBe(false);
    const t = run(s, plays(s, 'march')[0]);
    expect(legalActions(t).some((a) => a.type === 'endTurn')).toBe(true);
  });

  it('Maximal Effect is not left with nothing to choose', () => {
    let s = recruited((p) => { p.hand = ['maximal-effect', 'pure-magic']; p.crystals.white = 1; p.crystals.green = 3; });
    expect(plays(s, 'maximal-effect', 'basic').length).toBe(1);
    s = run(s, plays(s, 'maximal-effect', 'basic')[0]);
    // The white mana went on Influence; only green is left, and the card still has to do its work twice more.
    for (let i = 0; i < 2; i++) { expect(s.players[0].again).toBeTruthy(); s = run(s, legalActions(s).find((a) => a.type === 'again')); }
    expect(s.players[0].again).toBeUndefined();
    expect(plays(recruited((p) => { p.hand = ['maximal-effect', 'march']; }), 'maximal-effect', 'basic')).toEqual([]);
  });

  it('Move before that, and in the Block phase against a Cumbersome enemy, is as it was', () => {
    const s = village((p) => { p.hand = ['march', 'refreshing-walk']; });
    expect(plays(s, 'march').map((a) => a.mode)).toEqual(['sidewaysMove', 'sidewaysInfluence', 'basic', 'strong']);
    expect(words(s, 'refreshing-walk', 'basic')).toEqual(['move 2']);
  });
});

// "Yes, fix it, go live" (Sam, 2026-12-30), to: after a fight, Refreshing Walk is blocked completely, though its healing
// should be allowed (Ultimate Edition, p. 6: healing, and Move and Influence effects, may be played after the action too).
describe('after a fight or a rest', () => {
  for (const what of ['actionDone', 'rested'] as const) {
    it(`a card that gives more than Move or Influence is had for the rest of it (${what})`, () => {
      const s = after(what, (p) => { p.hand = ['refreshing-walk', 'wound', 'wound', 'steady-tempo', 'endless-bag-of-gold', 'ruthless-coercion']; p.units = [{ id: 'peasants', spent: true, wounds: 0, damaged: false }]; });
      expect([words(s, 'refreshing-walk', 'basic'), words(s, 'refreshing-walk', 'strong')]).toEqual([['heal 1'], ['heal 2']]);
      expect([words(s, 'steady-tempo', 'basic'), words(s, 'steady-tempo', 'strong')]).toEqual([['tempo'], ['tempo']]);
      expect([words(s, 'endless-bag-of-gold', 'basic'), words(s, 'endless-bag-of-gold', 'strong')]).toEqual([['fame 2'], ['fame 3']]);
      expect([words(s, 'ruthless-coercion', 'basic'), words(s, 'ruthless-coercion', 'strong')]).toEqual([[], ['reputation -1 + readyUnit']]);
      expect(legalActions(s).some((a) => a.type === 'playCard' && a.mode.startsWith('sideways'))).toBe(false);
      // The Wound goes, and no Move is shown as gained.
      let t = run(s, plays(s, 'refreshing-walk', 'basic')[0]);
      expect(t.players[0].movePoints).toBe(0);
      expect(t.players[0].hand.filter((x) => x === 'wound').length).toBe(1);
      t = run(s, plays(s, 'endless-bag-of-gold', 'basic')[0]);
      expect([t.players[0].fame - s.players[0].fame, t.players[0].influencePoints]).toEqual([2, 0]);
      t = run(s, plays(s, 'ruthless-coercion', 'strong')[0]);
      expect([t.players[0].units[0].spent, t.players[0].influencePoints]).toEqual([false, 0]);
    });

    it(`nothing is offered that would bring nothing (${what})`, () => {
      const none = (tweak: (p: Player) => void) => expect(legalActions(after(what, tweak)).filter((a) => a.type === 'playCard')).toEqual([]);
      none((p) => { p.hand = ['refreshing-walk', 'march', 'promise']; });
      none((p) => { p.hand = ['steady-tempo']; p.deck = []; p.crystals.blue = 0; });
      none((p) => { p.hand = ['ruthless-coercion', 'intimidate', 'noble-manners', 'heroic-tale', 'diplomacy', 'learning']; });
      expect(plays(after(what, (p) => { p.hand = ['concentration', 'march']; }), 'concentration', 'strong')).toEqual([]);
      // Thrown away for Maximal Effect, Steady Tempo has nothing to go back to the deck with.
      none((p) => { p.hand = ['maximal-effect', 'steady-tempo']; p.crystals = { red: 1, blue: 0, green: 0, white: 0 }; p.deck = []; });
    });

    it(`no card, Unit or Skill gives Move, Influence or anything for a fight (${what})`, () => {
      const barred = new Set(['move', 'influence', 'attack', 'block', 'moveInCombat', 'moveBonus', 'terrainOnce', 'harvest', 'flight', 'spaceBending']);
      const look = (tweak: (p: Player) => void): void => {
        for (const time of ['day', 'night'] as const) {
          const s = after(what, (p, x) => { p.level = 5; p.blackTokens = 1; tweak(p); x.time = time; });
          for (const a of legalActions(s)) if ('ops' in a) { expect(a.ops.some((o) => barred.has(o.op)), JSON.stringify(a)).toBe(false); expect(legalActions(run(s, a)).length).toBeGreaterThan(0); }
        }
      };
      for (const id of Object.keys(CARDS)) if (id !== 'wound') look((p) => { p.hand = [id, 'wound', 'refreshing-walk', 'pure-magic']; p.units = [{ id: 'peasants', spent: true, wounds: 1, damaged: false }]; });
      for (const id of Object.keys(UNIT)) look((p) => { p.hand = ['wound']; p.units = [{ id, spent: false, wounds: 0, damaged: false }]; });
      for (const id of Object.keys(SKILL)) look((p) => { p.hand = ['wound', 'march']; p.skills = [{ id, flipped: false, usedThisTurn: false }]; });
    });

    it(`a card that makes another stronger is had for it as well (${what})`, () => {
      const s = after(what, (p) => { p.hand = ['concentration', 'refreshing-walk', 'wound', 'wound']; });
      expect(words(s, 'concentration', 'strong')).toEqual(['playExtra + heal 2']);
      // Maximal Effect heals as long as there is something to heal, and then it is over.
      let t = after(what, (p) => { p.hand = ['maximal-effect', 'refreshing-walk', 'wound', 'wound']; });
      t = run(t, plays(t, 'maximal-effect', 'basic')[0]);
      expect([t.players[0].hand, t.players[0].movePoints, t.players[0].again]).toEqual([[], 0, undefined]);
      expect(legalActions(t)).toContainEqual({ type: 'endTurn' });
    });
  }

  it('it is sent and kept in the record as what it gave', () => {
    const s = after('actionDone', (p) => { p.hand = ['refreshing-walk', 'wound']; });
    const a = plays(s, 'refreshing-walk', 'basic')[0];
    const g = new Game(s);
    expect(resolve(g, canon(a))).toEqual(a);
    g.act(resolve(g, canon(a), true) as Action);
    expect(g.state.players[0].hand).toEqual([]);
    // As it was sent before today, after dealing with the locals, it still replays, Move and all.
    const r = recruited((p) => { p.hand = ['refreshing-walk', 'wound']; });
    const old = { type: 'playCard', handIndex: 0, mode: 'basic', ops: [{ op: 'move', n: 2 }, { op: 'heal', n: 1 }] } as Action;
    expect(resolve(new Game(r), canon(old))).toBeNull();
    expect(applyAction(r, resolve(new Game(r), canon(old), true) as Action).state.players[0]).toMatchObject({ hand: [], movePoints: r.players[0].movePoints + 2 });
  });

  it('a computer hero heals with it, and does not waste the cards that bring it nothing', () => {
    const end = (hand: string[]): GameState => {
      let s = after('actionDone', (p) => { p.hand = hand; });
      const ai = new AiHero({ level: 'hard', maxMs: 300, seed: 3 });
      for (let i = 0; i < 20 && !s.endOfTurn && currentPlayerId(s) === 0; i++) { const r = applyAction(s, ai.choose(s)); ai.observe(r.irreversible); s = r.state; }
      return s;
    };
    const s = end(['refreshing-walk', 'wound', 'march']);
    expect(s.players[0].hand).toEqual(['march']);
    expect(end(['refreshing-walk', 'march']).players[0].hand).toEqual(['refreshing-walk', 'march']);
  });
});

describe('games under way', () => {
  it('a record that holds such a play still replays to the same state, but nobody can send one', () => {
    const s = recruited((p) => { p.hand = ['march', 'stamina']; });
    const side = plays(s, 'march', 'sidewaysMove', pastActions(s))[0];
    const basic = plays(s, 'stamina', 'basic', pastActions(s))[0];
    const g = new Game(s);
    expect(resolve(g, canon(side))).toBeNull();
    for (const a of [side, basic]) { const e = resolve(g, canon(a.type === 'playCard' && a.mode === 'basic' ? { ...a, handIndex: 0 } : a), true); expect(e).toBeTruthy(); g.act(e as Action); }
    expect(g.state.players[0].hand).toEqual([]);
    expect(g.state.players[0].movePoints).toBe(3);
  });

  it('computer heroes who have dealt with the locals finish their turn', () => {
    for (const level of ['easy', 'hard'] as const) {
      let s = recruited((p) => { p.hand = ['march', 'stamina', 'refreshing-walk']; p.cardsUsed = 0; });
      const ai = new AiHero({ level, maxMs: 300, seed: 3 });
      for (let i = 0; i < 20 && s.turnIndex === s.turnOrder.indexOf(0) && !s.endOfTurn; i++) { const r = applyAction(s, ai.choose(s)); ai.observe(r.irreversible); s = r.state; }
      expect(!!s.endOfTurn || s.turnIndex !== s.turnOrder.indexOf(0)).toBe(true);
    }
  });
});

describe('the reason', () => {
  const me = (s: GameState) => s.players[0];
  it('is given for what only moves, whatever mana there is', () => {
    const s = recruited((p) => { p.hand = ['march', 'refreshing-walk']; p.crystals.green = 0; });
    for (const id of ['march', 'stamina', 'frost-bridge', 'steady-tempo', 'song-of-wind', 'druidic-paths', 'agility', 'ambush', 'refreshing-walk', 'underground-travel']) if (id !== 'steady-tempo') expect(noMoreMove(CARDS[id].basic, s, me(s)), id).toBe(true);
    for (const id of ['promise', 'rage', 'tranquility', 'steady-tempo', 'improvisation', 'pure-magic', 'concentration']) expect(noMoreMove(CARDS[id].basic, s, me(s)), id).toBe(false);
    const hurt = recruited((p) => { p.hand = ['refreshing-walk', 'wound']; });
    expect(noMoreMove(CARDS['refreshing-walk'].basic, hurt, me(hurt))).toBe(false);
    const fresh = village();
    expect(noMoreMove(CARDS.march.basic, fresh, me(fresh))).toBe(false);
  });
  it('and after a fight or a rest, where Influence is of no use either', () => {
    for (const what of ['actionDone', 'rested'] as const) {
      const s = after(what, (p) => { p.hand = ['march', 'refreshing-walk', 'rage', 'promise', 'noble-manners', 'intimidate', 'improvisation']; });
      expect(legalActions(s).filter((a) => a.type === 'playCard')).toEqual([]);
      expect(noMoreMove(CARDS.march.basic, s, me(s))).toBe(true);
      expect(noMoreMove(CARDS['refreshing-walk'].basic, s, me(s))).toBe(true);
      expect(noMoreMove(CARDS.rage.basic, s, me(s))).toBe(false);
    }
  });
});

describe('on screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });
  async function show(s: GameState): Promise<void> {
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
  }
  const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
  const card = (id: string) => document.querySelector(`.hand .card[data-cardid="${id}"]`)!;
  const why = (id: string, mode: 'basic' | 'strong') => card(id).querySelector(`.zinfo.for-${mode}`)?.textContent ?? '';
  const mine = () => (JSON.parse(localStorage.getItem('mw-save')!).state as GameState).players[0];

  it('a Move card says why neither half can be played, and turns sideways for Influence at one click', async () => {
    await show(recruited((p) => { p.hand = ['march', 'promise']; p.crystals.green = 0; }));
    expect([why('march', 'basic'), why('march', 'strong')]).toEqual([NO_MORE_MOVE, NO_MORE_MOVE]);
    click(card('march').querySelector('.zone.basic'));
    expect(mine().hand).toEqual(['march', 'promise']);
    const tab = card('march').querySelector('.sidetab')!;
    expect(tab.textContent).toBe('Sideways: Influence 1');
    const had = mine().influencePoints;
    click(tab);
    expect([mine().hand, mine().influencePoints]).toEqual([['promise'], had + 1]);
  });

  it('Improvisation keeps Move on its panel, closed, with the reason', async () => {
    await show(recruited((p) => { p.hand = ['improvisation', 'march']; }));
    click(card('improvisation').querySelector('.zone.basic'));
    expect(answers(/Which card/)).toEqual(['Discard March']);
    expect(closed()).toContainEqual(['Move 3', NO_MORE_MOVE]);
    go();
    expect([mine().movePoints, mine().hand]).toEqual([0, []]);
  });

  it('so does Steady Tempo, which can still go back to the deck', async () => {
    await show(recruited((p) => { p.hand = ['steady-tempo']; }));
    click(card('steady-tempo').querySelector('.zone.basic'));
    expect(closed()).toEqual([['Move 2', NO_MORE_MOVE]]);
    expect(answers().length).toBe(1);
  });

  it('after a fight the whole card says it', async () => {
    await show(after('actionDone', (p) => { p.hand = ['march', 'swiftness', 'rage']; }));
    const { showTip } = await import('../src/ui/tooltip');
    const tipOf = (id: string) => { showTip(card(id) as HTMLElement); return document.getElementById('tip')!.querySelector('.tipnote')!.textContent; };
    expect(card('march').classList.contains('dead')).toBe(true);
    expect(tipOf('march')).toBe(`${NO_MORE_MOVE}.`);
    expect(tipOf('swiftness')).toBe(`${NO_MORE_MOVE}, and the rest of this card is of no use right now.`);
    expect(tipOf('rage')).toBe('Nothing to do with this card right now.');
  });

  it('after a fight a card played for a part of it says what it gives now, and why the rest is gone', async () => {
    await show(after('actionDone', (p) => { p.hand = ['refreshing-walk', 'wound', 'endless-bag-of-gold', 'steady-tempo']; }));
    const { showTip } = await import('../src/ui/tooltip');
    const tipOf = (id: string) => { showTip(card(id).querySelector('.zone.basic') as HTMLElement); return document.getElementById('tip')!.querySelector('[data-part]')!.textContent; };
    expect([why('refreshing-walk', 'basic'), why('refreshing-walk', 'strong')]).toEqual(['Now only: Heal 1', 'Now only: Heal 2']);
    expect(tipOf('refreshing-walk')).toBe(`Now only: Heal 1. ${NO_MORE_MOVE}.`);
    expect(tipOf('endless-bag-of-gold')).toBe("Now only: Fame +2. Influence is of no use after this turn's action.");
    expect(card('refreshing-walk').querySelector('.sidetab')).toBeNull();
    click(card('refreshing-walk').querySelector('.zone.basic'));
    expect([mine().movePoints, mine().hand]).toEqual([0, ['endless-bag-of-gold', 'steady-tempo']]);
    // What is too long for the card is said in the tip beside it.
    expect(why('steady-tempo', 'basic')).toBe('Not for Move any more');
    expect(tipOf('steady-tempo')).toBe(`Now only: at end of turn it goes under the deck. ${NO_MORE_MOVE}.`);
    // Steady Tempo asks, as it does after dealing with the locals: its Move stands there closed.
    click(card('steady-tempo').querySelector('.zone.basic'));
    expect(closed()).toEqual([['Move 2', NO_MORE_MOVE]]);
  });

  it('a Skill and a Unit that only give Move say it too', async () => {
    await show(recruited((p) => { p.hand = ['promise']; p.level = 5; p.skills = [{ id: 'krang-spirit-guides', flipped: false, usedThisTurn: false }]; p.units = [{ id: 'foresters', spent: false, wounds: 0, damaged: false }]; }));
    click(document.querySelector('[data-handtab="skills"]'));
    expect(document.querySelector('.tray')!.textContent).toContain(NO_MORE_MOVE);
    click(document.querySelector('[data-handtab="units"]'));
    expect(document.querySelector('.tray .unitslot')!.classList.contains('usable')).toBe(false);
  });
});
