// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, tollsOf, woundsOf, type Action, type GameState, type Payment, type Player } from '../src/engine';
import { newRules, manaRules, paymentsOf, tollCount, woundNews, woundWarning } from '../src/ui/woundwarn';
import { preferTokens } from '../src/ui/payorder';
import { placeTile } from '../src/engine/state';
import { Rng } from '../src/engine/rng';
import { AiHero } from '../src/ai/ai';

// "When you play refreshing walk strong side, it GIVES you another wound?!?!?! Why?" ... "confirmed mana exploit was
// played from Tovak. Add to the UI a clear explanation of taking wounds and a warning on spending mana. Find other
// spells, cards, and skills that have this effect. This should not come as a surprise to the player" (Sam, 2026-12-30)

function turn(tweak: (p: Player, s: GameState) => void = () => undefined): GameState {
  let s = createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bo', hero: 'Tovak', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.time = 'day';
  s.turnIndex = s.turnOrder.indexOf(0);
  for (const d of s.source) d.color = 'black';
  Object.assign(s.players[0], { hand: ['refreshing-walk', 'wound', 'stamina'], deck: Array(8).fill('march'), discard: [], units: [], skills: [], cardsUsed: 1, actionsTaken: 1, movePoints: 0, influencePoints: 0, crystals: { red: 0, blue: 0, green: 1, white: 0 } });
  Object.assign(s.players[1], { q: 0, r: -2 });
  tweak(s.players[0], s);
  return s;
}
const exploit = (s: GameState, color: 'red' | 'green' = 'red', hit: Record<number, never[]> = {}) => { s.center.exploit = { owner: 1, color, hit }; };
const wounded = (p: Player) => { p.units = [{ id: 'peasants', spent: false, wounds: 1, damaged: false }]; };
const find = (s: GameState, id: string, mode: string, more: (a: Extract<Action, { type: 'playCard' }>) => boolean = () => true) =>
  legalActions(s).find((a): a is Extract<Action, { type: 'playCard' }> => a.type === 'playCard' && s.players[currentPlayerId(s)!].hand[a.handIndex] === id && a.mode === mode && more(a))!;
const inHand = (s: GameState, i = 0) => s.players[i].hand.filter((x) => x === 'wound').length;
const spell = (id: string, night: Partial<Player> = {}) => (p: Player, s: GameState) => { s.time = 'night'; Object.assign(p, { hand: [id, 'march'], blackTokens: 1, tokens: { red: 1, blue: 1, green: 1, white: 1 }, crystals: { red: 0, blue: 0, green: 0, white: 0 }, ...night }); };

describe('why a Wound was taken', () => {
  it('Refreshing Walk paid with green under Mana Exploit: the Wound is named, before and after', () => {
    const s = turn((p, g) => { wounded(p); exploit(g); });
    const a = find(s, 'refreshing-walk', 'strong');
    const r = applyAction(s, a).state;
    // What Sam saw: one Wound before, two after, with the Healing waiting.
    expect([inHand(s), inHand(r), r.players[0].healPoints]).toEqual([1, 2, 2]);
    const w = woundWarning(s, [a], 'Refreshing Walk')!;
    expect(w).toEqual({ n: 1, why: ["Bo's Mana Exploit gives you a Wound for using green mana"], then: ['Healing 2 then waits for you to spend, on Wounds in your hand or on a wounded Unit'] });
    expect(woundNews(s, a, r, 'Refreshing Walk', true)).toEqual([{ pid: 0, n: 1, why: ["Bo's Mana Exploit, for using green mana"], foreign: false }]);
  });

  it('is told where the card heals it at once, too', () => {
    const s = turn((_, g) => exploit(g));
    const a = find(s, 'refreshing-walk', 'strong');
    const r = applyAction(s, a).state;
    expect(inHand(r)).toBe(0);
    expect(woundWarning(s, [a], '')!.then).toEqual(['Its Healing takes every Wound out of your hand again']);
    expect(woundNews(s, a, r, '', true)).toHaveLength(1);
  });

  it('nothing is said where nothing is in force, for the named colour, or once the colour has been paid for', () => {
    const none = turn();
    const named = turn((_, g) => exploit(g, 'green'));
    const paid = turn((_, g) => exploit(g, 'red', { 0: ['green'] as never[] }));
    const own = turn((_, g) => { g.center.exploit = { owner: 0, color: 'red', hit: {} }; g.curses = [{ owner: 0, color: 'green' }]; });
    for (const s of [none, named, paid, own]) {
      const a = find(s, 'refreshing-walk', 'strong');
      expect(woundWarning(s, [a], '')).toBeNull();
      expect(woundNews(s, a, applyAction(s, a).state, '', true)).toEqual([]);
    }
    expect(woundWarning(turn((_, g) => exploit(g)), [find(none, 'refreshing-walk', 'basic')], '')).toBeNull();
  });

  it('Mana Curse, and both at once', () => {
    const s = turn((_, g) => { exploit(g); g.curses = [{ owner: 1, color: 'green' }]; });
    const w = woundWarning(s, [find(s, 'refreshing-walk', 'strong')], '')!;
    expect(w.n).toBe(2);
    expect(w.why).toEqual(["Bo's Mana Exploit gives you a Wound for using green mana", "Bo's Mana Curse gives you a Wound for using green mana"]);
  });

  it.each([
    ['fireball', 'Firestorm itself gives you a Wound'], ['snowstorm', 'Blizzard itself gives you a Wound'],
  ])('a card that gives one of its own: %s at night', (id, words) => {
    const s = turn((p, g) => { spell(id)(p, g); g.combat = structuredClone(g.combat); });
    // (Attacks are for a fight: one with a rampaging enemy.)
    const h = Object.values(s.hexes).find((x) => Math.max(Math.abs(x.q), Math.abs(x.r), Math.abs(x.q + x.r)) === 1 && !x.site)!;
    Object.assign(h, { enemy: 'prowlers', rampaging: true, terrain: 'plains' });
    const f = applyAction(s, legalActions(s).find((a) => a.type === 'challenge')!).state;
    const a = find(f, id, 'strong');
    expect(woundWarning(f, [a], id === 'fireball' ? 'Firestorm' : 'Blizzard')!.why).toEqual([words]);
  });

  it('Mana Radiance: every hero is told, each of their own crystals', () => {
    const s = turn((p, g) => { spell('mana-meltdown', { crystals: { red: 2, blue: 0, green: 0, white: 0 } })(p, g); g.players[1].crystals = { red: 3, blue: 0, green: 0, white: 0 }; });
    const a = find(s, 'mana-meltdown', 'strong', (x) => x.ops.some((o) => o.op === 'radiance' && o.color === 'red') && x.ops.every((o) => o.op !== 'pay' || o.payment.from !== 'crystal'));
    expect(woundWarning(s, [a], 'Mana Radiance')!.why).toEqual(['Mana Radiance gives you a Wound for each red crystal you hold: you have 2']);
    const news = woundNews(s, a, applyAction(s, a).state, 'Mana Radiance', true);
    expect(news.map((x) => [x.pid, x.n, x.foreign])).toEqual([[0, 2, false], [1, 3, true]]);
    expect(news[1].why).toEqual(["Sam's Mana Radiance, one for each red crystal you held"]);
  });

  it('Mana Meltdown and Healing Ritual: the hero who gets the Wound is told', () => {
    const s = turn((p, g) => { spell('mana-meltdown')(p, g); g.players[1].crystals = { red: 0, blue: 0, green: 0, white: 0 }; });
    const a = find(s, 'mana-meltdown', 'basic');
    expect(woundWarning(s, [a], '')).toBeNull();
    expect(woundNews(s, a, applyAction(s, a).state, '', true)).toEqual([{ pid: 1, n: 1, why: ["Sam's Mana Meltdown, as you had no crystal to lose"], foreign: true }]);
    const t = turn((p) => { p.hand = ['wound', 'wound', 'march']; p.skills = [{ id: 'arythea-healing-ritual', flipped: false, usedThisTurn: false }] as never; });
    const r = legalActions(t).find((x) => x.type === 'useSkill' && x.ops.some((o) => o.op === 'healingRitual' && o.to === 1))!;
    expect(woundNews(t, r, applyAction(t, r).state, 'Healing Ritual', true)).toEqual([{ pid: 1, n: 1, why: ["Sam's Healing Ritual passed it on"], foreign: true }]);
  });

  it('Horn of Wrath: the die is told of, never how it falls', () => {
    const s = turn((p) => { p.hand = ['horn-of-wrath', 'march']; });
    const h = Object.values(s.hexes).find((x) => Math.max(Math.abs(x.q), Math.abs(x.r), Math.abs(x.q + x.r)) === 1 && !x.site)!;
    Object.assign(h, { enemy: 'prowlers', rampaging: true, terrain: 'plains' });
    const f = applyAction(s, legalActions(s).find((a) => a.type === 'challenge')!).state;
    const a = find(f, 'horn-of-wrath', 'basic');
    const said = Array.from({ length: 12 }, (_, i) => { const g = structuredClone(f); g.rngState = i * 7919 + 1; return JSON.stringify(woundWarning(g, [a], 'Horn of Wrath')); });
    expect(new Set(said).size).toBe(1);
    expect(JSON.parse(said[0])).toEqual({ n: 0, why: ['A die is rolled: red or black gives you a Wound'], then: [] });
  });

  it('a Wound for mana that knocks the hero out in a fight says so', () => {
    const s = turn((p) => { p.hand = ['refreshing-walk', 'determination', 'march']; p.crystals = { red: 0, blue: 1, green: 0, white: 0 }; });
    const h = Object.values(s.hexes).find((x) => Math.max(Math.abs(x.q), Math.abs(x.r), Math.abs(x.q + x.r)) === 1 && !x.site)!;
    Object.assign(h, { enemy: 'prowlers', rampaging: true, terrain: 'plains' });
    let f = applyAction(s, legalActions(s).find((a) => a.type === 'challenge')!).state;
    f = applyAction(f, legalActions(f).find((a) => a.type === 'endPhase')!).state;
    f = structuredClone(f);
    exploit(f, 'green');
    f.combat!.woundsTaken = f.players[0].handLimit - 1;
    const a = legalActions(f).find((x) => x.type === 'playCard' && x.mode === 'strong')!;
    expect(woundWarning(f, [a], '')!.then.at(-1)).toMatch(/you are knocked out, and lose every other card/);
  });
});

describe('the notes agree with the game', () => {
  it('in computer games full of these effects every Wound outside a fight is noted, and the state is as it was without', () => {
    const ids = ['tovak-mana-exploit', 'arythea-healing-ritual'];
    let seen = 0;
    for (const seed of [1, 2, 3, 4]) {
      let s = createGame({ seed, rounds: 2, players: ['Tovak', 'Arythea', 'Goldyx'].map((hero) => ({ name: hero, hero, controller: 'ai' as const })) } as never);
      s = structuredClone(s);
      for (const p of s.players) { p.skills = ids.map((id) => ({ id, flipped: false, usedThisTurn: false })) as never; p.hand.push('mana-claim', 'mana-meltdown', 'blood-ritual'); p.crystals = { red: 2, blue: 2, green: 2, white: 2 }; }
      const ai = new AiHero({ playouts: 2, maxMs: 10 });
      void ai;
      let r = seed * 7919;
      const pick = (n: number): number => { r = (r * 1103515245 + 12345) & 0x7fffffff; return r % n; };
      for (let k = 0; k < 260 && s.phase !== 'gameOver'; k++) {
        const legal = legalActions(s);
        if (!legal.length) break;
        const like = legal.filter((a) => JSON.stringify(a).match(/manaExploit|manaClaim|meltdown|radiance|healingRitual|"pay"|"wound"/));
        const a = like.length && pick(3) ? like[pick(like.length)] : legal[pick(legal.length)];
        const { state } = applyAction(s, a, true);
        const all = (g: GameState, i: number) => [...g.players[i].hand, ...g.players[i].discard, ...g.players[i].playArea, ...g.players[i].deck].filter((x) => x === 'wound').length;
        const notes = woundsOf(s, a);
        const heals = JSON.stringify(a).match(/"heal|healWound|buyHealing|throwAway|woundDraw|playWound/);
        if (!s.combat && !state.combat && a.type !== 'endTurn' && a.type !== 'finishTurn' && !heals) {
          for (const p of s.players) {
            const n = notes.filter((w) => w.player === p.id).length;
            expect(all(state, p.id) - all(s, p.id), `${seed}.${k} ${JSON.stringify(a)}`).toBe(n - (a.type === 'useSkill' && a.skill === 'arythea-healing-ritual' && p.id === currentPlayerId(s) ? (a.ops.find((o) => o.op === 'healingRitual') as { n: number } | undefined)?.n ?? 0 : 0));
            seen += n;
          }
          // What a way of paying says it costs is what it costs.
          const me = s.players[currentPlayerId(s)!];
          expect(tollsOf(s, me, paymentsOf(a)).length).toBe(notes.filter((w) => w.cause.by === 'exploit' || w.cause.by === 'curse').length);
        }
        s = state;
      }
    }
    expect(seen).toBeGreaterThan(10);
  }, 60_000);
});

/**
 * The very turn it was reported from (a player's saved game, read on 2026-12-30): Arythea in Round 4, at night, after
 * Tovak's Mana Exploit had named white. The hero, cards, dice, crystals, Units and the tile explored are the save's; the
 * land around it, which the save's reading does not give, is laid here so that the same tile can be explored.
 */
function reported(): GameState {
  let s = createGame({ seed: 450585, players: [{ name: 'Player 1', hero: 'Arythea', controller: 'human' }, { name: 'Rival 1', hero: 'Tovak', controller: 'ai' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  const at = s.tileStack.findIndex((x) => x.id === 'core-4');
  const core4 = at >= 0 ? s.tileStack.splice(at, 1)[0] : s.spareTiles.core.find((x) => x.id === 'core-4')!;
  const land = [...s.tileStack].reverse().filter((x) => x.kind === 'countryside');
  const rng = new Rng(s);
  ([[2, 0], [1, 1], [2, 1], [3, 0]] as const).forEach(([i, j], k) => placeTile(s, land[k], i, j, rng));
  s.tileStack = [core4];
  Object.assign(s, { round: 4, time: 'night', rngState: -1180796161, turnOrder: [0, 1], turnIndex: 0 });
  s.source = (['white', 'white', 'green', 'green'] as const).map((color) => ({ ...s.source[0], color, takenBy: null }));
  Object.assign(s.hexes['4,-9'], { terrain: 'plains', site: 'keep', owner: 0 });
  delete s.hexes['4,-9'].garrison; delete s.hexes['4,-9'].enemy;
  Object.assign(s.players[0], {
    q: 4, r: -9, fame: 13, level: 3, armor: 3, reputation: 1, handLimit: 5, tactic: 2, movePoints: 0, influencePoints: 0, healPoints: 0,
    skills: [{ id: 'arythea-hot-swordsmanship', flipped: false, usedThisTurn: false }],
    hand: ['wound', 'stamina', 'determination', 'concentration', 'march', 'refreshing-walk'],
    deck: ['swiftness', 'stamina', 'tranquility', 'wound', 'battle-versatility', 'crystallize', 'swiftness', 'wound', 'rage', 'wound', 'promise', 'march'],
    discard: ['threaten', 'improvisation', 'mana-draw'], crystals: { red: 1, blue: 0, green: 1, white: 0 },
    units: [{ id: 'peasants', spent: false, wounds: 1, damaged: false }, { id: 'utem-crossbowmen', spent: false, wounds: 0, damaged: false }],
  });
  s.center.exploit = { owner: 1, color: 'white', hit: {} };
  return s;
}
/** Up to the moment before Refreshing Walk: Stamina for Move 2, then the tile explored. */
function reportedTurn(): GameState {
  let s = reported();
  s = applyAction(s, legalActions(s).find((a) => a.type === 'playCard' && a.handIndex === 1 && a.mode === 'basic')!).state;
  s = applyAction(s, legalActions(s).find((a) => a.type === 'explore' && a.i === 3 && a.j === 1)!).state;
  return s;
}

describe('the turn it was reported from', () => {
  it.each([['the green Source die', 'die', 2], ['a green crystal', 'crystal', undefined]] as const)('paid with %s: a Wound, warned of and explained', (_, from, index) => {
    const s = reportedTurn();
    const a = legalActions(s).find((x): x is Extract<Action, { type: 'playCard' }> => x.type === 'playCard' && x.handIndex === 4 && x.mode === 'strong' && x.ops.some((o) => o.op === 'pay' && o.payment.from === from && (index === undefined || (o.payment as { index: number }).index === index)))!;
    const r = applyAction(s, a).state;
    expect([inHand(s), inHand(r), r.players[0].healPoints]).toEqual([1, 2, 2]);
    expect(woundWarning(s, [a], 'Refreshing Walk')).toEqual({ n: 1, why: ["Rival 1's Mana Exploit gives you a Wound for using green mana"], then: ['Healing 2 then waits for you to spend, on Wounds in your hand or on a wounded Unit'] });
    expect(woundNews(s, a, r, 'Refreshing Walk', true)[0].why).toEqual(["Rival 1's Mana Exploit, for using green mana"]);
  });
});

describe('what pays', () => {
  const pays = (s: GameState) => preferTokens(legalActions(s), tollCount(s)).filter((a) => a.type === 'playCard' && a.mode === 'strong' && a.handIndex === 0).map((a) => paymentsOf(a)[0]);
  it('a gold token that costs a Wound does not take the place of a green crystal that does not', () => {
    const s = turn((p, g) => { p.goldTokens = 1; exploit(g, 'green'); });
    expect(pays(s).map((p: Payment) => p.from)).toEqual(['crystal', 'goldToken']);
    // Without Mana Exploit the token pays, as it did.
    expect(pays(turn((p) => { p.goldTokens = 1; })).map((p) => p.from)).toEqual(['goldToken']);
  });
});

describe('what is in force', () => {
  it('says what is left to pay, for the hero and for the others', () => {
    const s = turn((_, g) => { exploit(g, 'red', { 0: ['green'] as never[] }); g.curses = [{ owner: 1, color: 'blue' }]; });
    const [a, b] = manaRules(s, s.players[0]);
    expect([a.name, a.short, a.left]).toEqual(["Bo's Mana Exploit", 'Any mana but red or green gives you a Wound', ['blue', 'white', 'gold', 'black']]);
    expect([b.name, b.short, b.left]).toEqual(["Bo's Mana Curse", 'Blue mana gives you a Wound', ['blue']]);
    expect(manaRules(s, s.players[1])).toEqual([]);
    expect(newRules(turn(), s, s.players[0]).map((r) => r.name)).toEqual(["Bo's Mana Exploit", "Bo's Mana Curse"]);
    expect(newRules(s, s, s.players[0])).toEqual([]);
  });
});

// ------------------------------------------------------------------------------------------------ on screen
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const half = (card: string, side: 'basic' | 'strong') => document.querySelector(`.hand .card[data-cardid="${card}"] .zone.${side}`);
const warning = () => document.querySelector<HTMLElement>('[data-woundwarn]');
const text = (sel: string) => document.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

describe('on screen', () => {
  beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });

  it("warns before Refreshing Walk's green mana, though the other warnings are off; Go back changes nothing", async () => {
    await show(turn((p, g) => { wounded(p); exploit(g); }));
    expect(text('[data-owntoll]')).toBe('Any mana but red gives you a Wound');
    expect(text('[data-toll]')).toBe('Mana Exploit: any mana but red');
    const was = saved();
    click(half('refreshing-walk', 'strong'));
    const pay = document.querySelector('.paypop [data-zone]');
    if (pay) { expect(text('.paypop .costswound')).toBe('Gives you a Wound (Mana Exploit)'); click(pay); }
    expect(warning()!.querySelector('.phead2 b')!.textContent!.trim()).toBe('This gives you a Wound');
    expect(warning()!.textContent).toContain("Bo's Mana Exploit gives you a Wound for using green mana");
    click(warning()!.querySelector('[data-lockback]'));
    expect(warning()).toBeNull();
    expect(saved()).toEqual(was);
  });

  it('then does it, and says why the Wound came and that Healing waits, on screen and in the log', async () => {
    await show(turn((p, g) => { wounded(p); exploit(g); }));
    click(half('refreshing-walk', 'strong'));
    const pay = document.querySelector('.paypop [data-zone]');
    if (pay) click(pay);
    click(warning()!.querySelector('[data-lockgo]'));
    expect(inHand(saved())).toBe(2);
    const notes = [...document.querySelectorAll('[data-woundnote]')].map((x) => x.textContent);
    expect(notes[0]).toContain('You took a Wound');
    expect(notes[0]).toContain("Bo's Mana Exploit, for using green mana");
    expect(notes[1]).toContain('Healing 2 is waiting for you');
    expect(JSON.parse(localStorage.getItem('mw-save')!).log.at(-1)).toBe("Sam: takes a Wound: Bo's Mana Exploit, for using green mana");
    click(document.querySelector('[data-woundnoteok]'));
    expect(document.querySelector('[data-woundnote]')).toBeNull();
    // Undo takes it all back, the log line too.
    click(document.getElementById('undo'));
    expect(inHand(saved())).toBe(1);
    expect(JSON.parse(localStorage.getItem('mw-save')!).log.join()).not.toContain('takes a Wound');
  });

  it('on a panel the options that cost one say so, and the last button is not asked about again', async () => {
    await show(turn((p, g) => { p.hand = ['crystallize', 'march']; p.crystals = { red: 0, blue: 0, green: 0, white: 0 }; p.tokens = { red: 1, blue: 1, green: 0, white: 0 }; exploit(g); }));
    click(half('crystallize', 'basic'));
    const opt = (re: RegExp) => [...document.querySelectorAll('.cardpanel .opt')].find((x) => re.test(x.textContent!));
    expect(opt(/^Pay a red/)!.querySelector('.costswound')).toBeNull();
    expect(opt(/^Pay a blue/)!.querySelector('.costswound')!.textContent).toBe('Gives you a Wound');
    expect(text('[data-tolls]')).toContain("Bo's Mana Exploit: any mana but red gives you a Wound");
    click(opt(/^Pay a blue/));
    expect(text('[data-pwound]')).toContain("Bo's Mana Exploit gives you a Wound for using blue mana");
    click(document.querySelector('[data-panelgo]'));
    expect(warning()).toBeNull();
    expect(inHand(saved())).toBe(1);
  });

  it('no warning where nothing costs a Wound', async () => {
    await show(turn());
    expect(document.querySelector('[data-owntoll], [data-toll]')).toBeNull();
    click(half('refreshing-walk', 'strong'));
    const pay = document.querySelector('.paypop [data-zone]');
    if (pay) click(pay);
    expect(warning()).toBeNull();
    expect(inHand(saved())).toBe(0);
    expect(document.querySelector('[data-woundnote]')).toBeNull();
  });

  it('on the turn it was reported from: the rule in force, the warning, and why the Wound came', async () => {
    await show(reportedTurn());
    expect(text('[data-owntoll]')).toBe('Any mana but white gives you a Wound');
    click(half('refreshing-walk', 'strong'));
    const ways = [...document.querySelectorAll('.paypop [data-zone]')];
    expect(ways.length).toBeGreaterThan(1);
    expect(ways.every((x) => x.querySelector('.costswound')?.textContent === 'Gives you a Wound (Mana Exploit)')).toBe(true);
    click(ways[0]);
    expect(warning()!.textContent).toContain("Rival 1's Mana Exploit gives you a Wound for using green mana");
    click(warning()!.querySelector('[data-lockgo]'));
    expect(document.querySelector('[data-woundnote]')!.textContent).toContain("Rival 1's Mana Exploit, for using green mana");
  });
});
