import { describe, expect, it } from 'vitest';
import { CARDS, UNIT, Game, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { decisionPath, distinct, itemsOf, setView, treeView, type Leaf } from '../src/ui/choices';
import { actionText } from '../src/ui/text';

const leavesOf = (acts: Action[], all: Action[], s: GameState): Leaf[] => distinct(acts.map((a) => ({ a, index: all.indexOf(a), text: actionText(a, s), path: decisionPath(a, s) })), s);

const plain = (html: string): string => html.replace(/<span class="lock".*?<\/svg><\/span>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

/**
 * Follow every step button of a tree to its end: which actions can be reached, the most buttons ever on show, and
 * anything on the way that would puzzle a player: two buttons that read the same, or a button that repeats a step
 * already taken.
 */
function explore(leaves: Leaf[], picks: string[] = [], seen = new Set<string>()): { reached: number[]; widest: number; views: number; odd: string[] } {
  const view = treeView(leaves, picks, '');
  const acts = [...view.html.matchAll(/data-act="(\d+)"/g)].map((m) => Number(m[1]));
  const steps = [...view.html.matchAll(/class="branch" data-pick="(\d+)"/g)].map((m) => view.targets[Number(m[1])]);
  const crumbs = [...view.html.matchAll(/<span class="crumbs">(.*?)<\/span>(?=<span class="ask"|<button|$)/gs)].flatMap((m) => [...m[1].matchAll(/<span>(.*?)<\/span>/g)].map((x) => plain(x[1]).toLowerCase()));
  const buttons = [...view.html.matchAll(/<button[^>]*>(.*?)<\/button>/gs)].map((m) => plain(m[1]).replace(/ ▸$/, ''));
  const at = `[${picks.join(' > ')}] ${crumbs.join(' > ')} :: ${buttons.join(' | ')}`;
  const odd: string[] = [];
  if (new Set(buttons).size !== buttons.length) odd.push(`same button twice at ${at}`);
  if (buttons.some((b) => !b)) odd.push(`a button with nothing on it at ${at}`);
  if (buttons.some((b) => crumbs.includes(b.toLowerCase()))) odd.push(`a button repeats a step already taken at ${at}`);
  if (buttons.length === 1 && leaves.length > 1) odd.push(`a step with a single answer at ${at}`);
  // Two buttons that begin with the same answer each carry a second decision along with it.
  const firsts = view.acts.filter((x) => x.path.length > view.depth).map((x) => x.path[view.depth]);
  if (new Set(firsts).size !== firsts.length) odd.push(`two decisions on one button at ${at}`);
  // Ways of paying, side by side, must all pay for the same thing: what one gets is decided before how to pay. Not so where
  // the mana itself decides it (Sam, 2026-12-30: "you should pick the mana first"): there each way says what it brings.
  const pays = view.acts.filter((x) => x.path[view.depth]?.startsWith('pay '));
  if (pays.length > 1 && new Set(pays.map((x) => x.path.slice(view.depth + 1).join(' > '))).size > 1) odd.push(`payments for different things side by side at ${at}`);
  if (pays.length && pays.length < view.acts.length && view.depth > 0) odd.push(`a payment beside an answer of another kind at ${at}`);
  let out = { reached: acts, widest: acts.length + steps.length, views: 1, odd };
  for (const to of steps) {
    const key = to.join('|');
    if (seen.has(key)) throw new Error(`the tree loops at ${key}`);
    seen.add(key);
    const below = explore(leaves, to, seen);
    out = { reached: [...out.reached, ...below.reached], widest: Math.max(out.widest, below.widest), views: out.views + below.views, odd: [...out.odd, ...below.odd] };
  }
  return out;
}

const sorted = (list: number[]): number[] => [...new Set(list)].sort((a, b) => a - b);

/** The lists of choices as the screen makes them: one for each half of each card in hand, one for resting, one for all else. */
function lists(s: GameState, all: Action[]): Map<string, Action[]> {
  const p = s.players[currentPlayerId(s)!];
  const out = new Map<string, Action[]>();
  for (const a of all) {
    if (a.type === 'move' || a.type === 'explore' || itemsOf(a)) continue;
    // Sideways plays have a menu of their own on the card, one line each.
    if (a.type === 'playCard' && a.mode.startsWith('sideways')) continue;
    const key = a.type === 'playCard' ? `${CARDS[p.hand[a.handIndex]].name}, ${a.mode}` : a.type === 'rest' ? 'rest' : 'side';
    if (!out.has(key)) out.set(key, []);
    out.get(key)!.push(a);
  }
  return out;
}

function ready(seed: number, hero = 'Goldyx'): GameState {
  const g = new Game(createGame({ seed, players: [{ name: 'A', hero, controller: 'human' }, { name: 'B', hero: 'Tovak', controller: 'human' }], totalRounds: 2 }));
  while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic !== 2) ?? g.legal()[0]);
  return structuredClone(g.state);
}

describe('choosing among many actions', () => {
  it('offers Improvisation a decision at a time: what to pay with, what to discard, what for', () => {
    const s = ready(3);
    const pid = currentPlayerId(s)!;
    s.players[pid].hand = ['determination', 'improvisation', 'crystallize', 'stamina', 'promise'];
    s.players[pid].crystals.red = 1;
    // The red crystal is the only red mana to hand: the Source shows none.
    s.source.forEach((d) => { if (d.color === 'red' || d.color === 'gold') d.color = 'blue'; });
    const all = legalActions(s);
    const acts = all.filter((a) => a.type === 'playCard' && a.handIndex === 1);
    expect(acts.length).toBeGreaterThan(15);
    const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    // The upper half of the card, as a click on it shows it: the half is a step already taken, with nothing
    // before it to go back to. Which card to discard is asked first, under one word.
    const leaves = leavesOf(acts.filter((a) => a.type === 'playCard' && a.mode === 'basic'), all, s);
    const basic = treeView(leaves, [], '<b>Improvisation</b>');
    expect(basic.html).toContain('<span class="crumbs"><span>Basic</span></span>');
    expect(basic.html).toContain('<span class="ask">Which card do you discard?</span>');
    expect(buttons(basic.html)).toEqual(['Determination ▸', 'Crystallize ▸', 'Stamina ▸', 'Promise ▸']);
    // No button there plays the card: what the discard is for is a decision of its own.
    expect(basic.acts).toEqual([]);
    const last = treeView(leaves, ['Basic', 'discard Stamina'], '');
    expect(buttons(last.html)).toEqual(['Move 3', 'Influence 3']);
    const chosen = all[Number(last.html.match(/data-act="(\d+)"[^>]*>(?:<[^>]+>)*Move(?:<\/span>)? 3/)![1])];
    expect(actionText(chosen, s)).toBe('Basic: discard Stamina, Move 3');
    // One step back undoes one decision; a decision that no longer exists is forgotten.
    expect(last.back).toEqual(['Basic']);
    expect(basic.back).toBeNull();
    expect(buttons(treeView(leaves, ['Basic', 'discard Rage'], '').html)).toEqual(buttons(basic.html));
    // Two decisions stay two steps however few the answers: with one other card but Stamina gone, still a step each.
    const few = structuredClone(s);
    few.players[pid].hand = ['improvisation', 'swiftness', 'threaten'];
    const fewAll = legalActions(few);
    const fewLeaves = leavesOf(fewAll.filter((a) => a.type === 'playCard' && a.handIndex === 0 && a.mode === 'basic'), fewAll, few);
    expect(fewLeaves.length).toBe(4);
    expect(buttons(treeView(fewLeaves, [], '').html)).toEqual(['Swiftness ▸', 'Threaten ▸']);
    expect(buttons(treeView(fewLeaves, ['Basic', 'discard Threaten'], '').html)).toEqual(['Move 3', 'Influence 3']);
    // Every action is still there, and nothing on the way reads oddly.
    for (const list of [leaves, fewLeaves]) {
      const walked = explore(list);
      expect(sorted(walked.reached)).toEqual(sorted(list.map((l) => l.index)));
      expect(walked.widest).toBeLessThanOrEqual(6);
      expect(walked.odd).toEqual([]);
    }
    // The lower half pays first: one way to pay here, so that step is taken already and the discard is asked.
    const half = leavesOf(acts.filter((a) => a.type === 'playCard' && a.mode === 'strong'), all, s);
    const strong = treeView(half, [], '');
    expect(strong.html).toContain('<span class="crumbs"><span>Strong</span><i>›</i><span>pay red crystal</span></span>');
    expect(strong.html).toContain('<span class="ask">Which card do you discard?</span>');
    // Resting: one decision, then the card to give up.
    const rest = leavesOf(all.filter((a) => a.type === 'rest'), all, s);
    expect(rest.map((l) => l.path)).toContainEqual(['Rest', 'discard Stamina']);
    expect(buttons(treeView(rest, ['Rest'], '').html)).toEqual(['Determination', 'Improvisation', 'Crystallize', 'Stamina', 'Promise']);
    // Undo folds it up again, and there is no arrow for it (Sam, 2026-12-30).
    expect(treeView(rest, ['Rest'], '', 0, true).back).toEqual([]);
    expect(treeView(rest, ['Rest'], '', 0, true).html).toMatch(/^\s*<span class="crumbs"><span>Rest<\/span><\/span>/);
    expect(buttons(treeView(rest, ['Rest'], '', 0, true).html)[0]).toBe('Determination');
  });

  it('names a Source die by the colour it shows, so that a gold die and the die of the colour are two choices', () => {
    const s = ready(3);
    const pid = currentPlayerId(s)!;
    s.time = 'day';
    s.players[pid].hand = ['crystallize', 'stamina', 'march'];
    s.source.forEach((d, i) => { d.color = (['blue', 'gold', 'green'] as const)[i % 3]; d.takenBy = null; });
    const all = legalActions(s);
    const strong = leavesOf(all.filter((a) => a.type === 'playCard' && a.handIndex === 0 && a.mode === 'strong'), all, s);
    // Two dice and four colours of crystal: eight actions, no two reading alike.
    expect(strong.length).toBe(8);
    expect(new Set(strong.map((l) => l.path.join(' > '))).size).toBe(8);
    expect(strong.map((l) => l.path)).toContainEqual(['Strong', 'pay blue Source die', 'green crystal']);
    expect(strong.map((l) => l.path)).toContainEqual(['Strong', 'pay gold Source die as blue', 'green crystal']);
    const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => plain(m[1]).replace(/ ▸$/, ''));
    expect(buttons(treeView(strong, [], '').html)).toEqual(['Blue Source die', 'Gold Source die as blue']);
    expect(buttons(treeView(strong, ['Strong', 'pay blue Source die'], '').html)).toEqual(['Red crystal', 'Blue crystal', 'Green crystal', 'White crystal']);
    expect(explore(strong).odd).toEqual([]);
    // Mana Draw's strong effect sets a die: which die is part of the wording too.
    s.players[pid].hand = ['mana-draw', 'march'];
    s.players[pid].crystals.white = 1;
    const draw = legalActions(s);
    const set = leavesOf(draw.filter((a) => a.type === 'playCard' && a.handIndex === 0 && a.mode === 'strong'), draw, s);
    expect(set.map((l) => l.path.slice(-2))).toContainEqual(['set the gold Source die', 'to red, for 2 red mana tokens']);
    expect(new Set(set.map((l) => l.path.join(' > '))).size).toBe(set.length);
    expect(explore(set).odd).toEqual([]);
  });

  it('lets several mana tokens be picked one by one, in any order', () => {
    const s = ready(3);
    const pid = currentPlayerId(s)!;
    s.players[pid].hand = ['blood-ritual', 'march', 'stamina'];
    s.players[pid].crystals.red = 1;
    s.source.forEach((d) => { d.takenBy = pid; });
    const all = legalActions(s);
    const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => plain(m[1]).replace(/ ▸$/, ''));
    // Strong: any three tokens, gold and black among them. Fifty-six mixes; each pick offers all six colours, whatever was picked before.
    const strong = leavesOf(all.filter((a) => a.type === 'playCard' && a.handIndex === 0 && a.mode === 'strong'), all, s);
    expect(strong.length).toBe(56);
    const first = treeView(strong, [], '');
    expect(first.html).toContain('<span class="ask">1st mana token</span>');
    expect(buttons(first.html)).toEqual(['Red', 'Blue', 'Green', 'White', 'Gold', 'Black']);
    const base = ['Strong', 'pay red crystal', 'take a Wound'];
    const second = treeView(strong, [...base, '1st mana token: white'], '');
    expect(second.html).toContain('<span class="ask">2nd mana token</span>');
    expect(buttons(second.html)).toEqual(['Red', 'Blue', 'Green', 'White', 'Gold', 'Black']);
    const third = treeView(strong, [...base, '1st mana token: white', '2nd mana token: red'], '');
    expect(third.html).toContain('<span class="ask">3rd mana token</span>');
    expect(buttons(third.html)).toEqual(['Red', 'Blue', 'Green', 'White', 'Gold', 'Black']);
    // White, red, then blue is the action that gains one of each of those, in whatever order the rules list it.
    const got = all[Number(third.html.match(/data-act="(\d+)"[^>]*>(?:<[^>]+>)*Blue/)![1])] as Extract<Action, { type: 'playCard' }>;
    expect(got.ops.filter((o) => o.op === 'token').map((o) => (o as { color: string }).color).sort()).toEqual(['blue', 'red', 'white']);
    const walked = explore(strong);
    expect(sorted(walked.reached)).toEqual(sorted(strong.map((l) => l.index)));
    expect(walked.odd).toEqual([]);
    // Basic: a red token and one more of any colour. The red one is not a choice, so only the second is asked.
    const basic = leavesOf(all.filter((a) => a.type === 'playCard' && a.handIndex === 0 && a.mode === 'basic'), all, s);
    const only = treeView(basic, [], '');
    expect(only.html).toContain('<span>1st mana token: red</span>');
    expect(only.html).toContain('<span class="ask">2nd mana token</span>');
    expect(buttons(only.html)).toEqual(['Red', 'Blue', 'Green', 'White', 'Gold', 'Black']);
    expect(explore(basic).odd).toEqual([]);
  });

  it('keeps every list short, every action reachable and every step sensible, for every card and Unit met in play', () => {
    let seed = 99;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const long = new Map<string, number>();
    const odd = new Set<string>();
    let checked = 0;
    const check = (s: GameState, all: Action[]) => {
      for (const [key, acts] of lists(s, all)) {
        const leaves = leavesOf(acts, all, s);
        // No two actions of a list may read the same from the first step to the last.
        const paths = leaves.map((l) => l.path.join(' > '));
        paths.forEach((path, i) => { if (paths.indexOf(path) !== i) odd.add(`${key}: two actions read "${path}"`); });
        const walked = explore(leaves);
        expect(sorted(walked.reached)).toEqual(sorted(leaves.map((l) => l.index)));
        walked.odd.filter((what) => !(what.startsWith('payments for different things') && /^(?:Crystallize, basic|Pure Magic|Mana Bolt|Song of Wind, strong)/.test(key))).forEach((what) => odd.add(`${key}: ${what}`));
        if (acts.length > 6) long.set(key, Math.max(long.get(key) ?? 0, acts.length));
        // Never more than a dozen buttons at once, where a flat list ran to scores.
        // (Where the mana decides what one gets, every mana there is stands there: tokens, crystals and dice of four colours.)
        if (walked.widest > (/^(?:Crystallize, basic|Pure Magic|Mana Bolt)/.test(key) ? 16 : 12)) odd.add(`${key}: ${walked.widest} buttons at once :: ${treeView(leaves, [], '').html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 500)}`);
        checked++;
      }
    };
    const bases = new Map<string, GameState>();
    for (const start of [1, 2, 3, 4]) {
      const g = new Game(createGame({ seed: start, players: [{ name: 'A', hero: ['Goldyx', 'Arythea', 'Norowas', 'Krang'][start - 1], controller: 'human' }, { name: 'B', hero: ['Tovak', 'Wolfhawk', 'Braevalar', 'Tovak'][start - 1], controller: 'human' }], totalRounds: 4 }));
      for (let n = 0; n < 900 && g.state.phase !== 'gameOver'; n++) {
        const s = g.state;
        const all = g.legal();
        check(s, all);
        // A turn of each kind is kept: outside a fight and in each phase of one, by day and at night.
        const kind = `${s.combat?.phase ?? 'none'} ${s.time}`;
        if (s.phase === 'turns' && !s.endOfTurn && !bases.has(kind)) bases.set(kind, structuredClone(s));
        const rest = all.filter((a) => a.type !== 'endTurn');
        g.act((rest.length && rnd(6) ? rest : all)[rnd((rest.length && rnd(6) ? rest : all).length)] ?? all[0]);
      }
    }
    expect(checked).toBeGreaterThan(2000);
    // Improvisation is not alone: these too used to show every combination.
    expect(long.size).toBeGreaterThan(3);
    // Every card of the game in turn, in each of those turns, with every kind of mana to hand: tokens, crystals,
    // and a Source holding a gold die beside the dice of each colour.
    expect(bases.size).toBeGreaterThanOrEqual(6);
    const ids = Object.keys(CARDS).filter((id) => id !== 'wound');
    const units = Object.keys(UNIT);
    const colours = ['gold', 'red', 'blue', 'green', 'white', 'black'] as const;
    for (const base of bases.values()) {
      ids.forEach((id, i) => {
        const s = structuredClone(base);
        const p = s.players[currentPlayerId(s)!];
        p.hand = [id, 'march', 'wound', ids[(i + 7) % ids.length], 'march'];
        for (const c of ['red', 'blue', 'green', 'white'] as const) { p.tokens[c] = i % 2; p.crystals[c] = 1; }
        p.goldTokens = i % 2;
        p.blackTokens = 1;
        p.diceUsed = 0;
        s.source.forEach((d, k) => { d.color = colours[(k + i) % colours.length]; d.takenBy = null; });
        p.units = [0, 1, 2].map((k) => ({ id: units[(i + k * (i % 3 ? 5 : 0)) % units.length], spent: k === 1, wounds: k === 2 ? 1 : 0, damaged: false }));
        check(s, legalActions(s));
      });
    }
    expect([...odd]).toEqual([]);
  }, 180000);

  it('asks where Meditation puts the cards first, then each card, a second copy named as such', () => {
    let s = createGame({ seed: 2, players: [{ name: 'A', hero: 'Goldyx', controller: 'human' }, { name: 'B', hero: 'Tovak', controller: 'human' }] });
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    const p = s.players[currentPlayerId(s)!];
    s.time = 'night';
    Object.assign(p, { hand: ['meditation'], discard: ['march', 'march', 'rage'], blackTokens: 1 });
    p.crystals.green = 1;
    const paths = legalActions(s).filter((a) => a.type === 'playCard' && a.mode === 'strong').map((a) => decisionPath(a, s));
    expect(paths.length).toBeGreaterThan(0);
    const tails = paths.map((path) => path.slice(-3).join(' | '));
    expect(tails).toContain('put on top of the deck | March | a second March');
    expect(tails).toContain('put under the deck | March | Rage');
    expect(paths.every((path) => new Set(path).size === path.length)).toBe(true);
  });

  it('offers combinations as things to tick', () => {
    const g = new Game(createGame({ seed: 5, players: [{ name: 'A', hero: 'Goldyx', controller: 'human' }, { name: 'B', hero: 'Tovak', controller: 'human' }], totalRounds: 2 }));
    g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic === 2)!);
    const all = g.legal();
    const acts = all.filter((a) => a.type === 'rethink');
    expect(acts.length).toBeGreaterThan(20);
    const leaves = leavesOf(acts, all, g.state);
    const none = setView('rethink', leaves, [], g.state);
    expect((none.match(/data-tick=/g) ?? []).length).toBe(5);
    expect(none).toContain('Rethink: keep this hand');
    const two = setView('rethink', leaves, [0, 3], g.state);
    expect((two.match(/class="tick on"/g) ?? []).length).toBe(2);
    const act = all[Number(two.match(/data-act="(\d+)"/)![1])];
    expect(act).toMatchObject({ type: 'rethink' });
    expect([...(act as Extract<Action, { type: 'rethink' }>).handIndices].sort()).toEqual([0, 3]);
    // More than the tactic allows: no button to press.
    const many = setView('rethink', leaves, [0, 1, 2, 3], g.state);
    expect(many).not.toContain('data-act=');
    expect(many).toContain('disabled');
  });
});
