import { describe, expect, it } from 'vitest';
import { CARDS, Game, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { decisionPath, itemsOf, setView, treeView, type Leaf } from '../src/ui/choices';
import { actionText } from '../src/ui/text';

const leavesOf = (acts: Action[], all: Action[], s: GameState): Leaf[] => acts.map((a) => ({ a, index: all.indexOf(a), text: actionText(a, s), path: decisionPath(a, s) }));

/** Follow every step button of a tree to its end: which actions can be reached, and the most buttons ever on show. */
function explore(leaves: Leaf[], picks: string[] = [], seen = new Set<string>()): { reached: number[]; widest: number; views: number } {
  const view = treeView(leaves, picks, '');
  const acts = [...view.html.matchAll(/data-act="(\d+)"/g)].map((m) => Number(m[1]));
  const steps = [...view.html.matchAll(/class="branch" data-pick="(\d+)"/g)].map((m) => view.targets[Number(m[1])]);
  let out = { reached: acts, widest: acts.length + steps.length, views: 1 };
  for (const to of steps) {
    const key = to.join('|');
    if (seen.has(key)) throw new Error(`the tree loops at ${key}`);
    seen.add(key);
    const below = explore(leaves, to, seen);
    out = { reached: [...out.reached, ...below.reached], widest: Math.max(out.widest, below.widest), views: out.views + below.views };
  }
  return out;
}

function ready(seed: number, hero = 'Goldyx'): GameState {
  const g = new Game(createGame({ seed, players: [{ name: 'A', hero, controller: 'human' }, { name: 'B', hero: 'Tovak', controller: 'human' }], totalRounds: 2 }));
  while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic !== 2) ?? g.legal()[0]);
  return structuredClone(g.state);
}

describe('choosing among many actions', () => {
  it('offers Improvisation a decision at a time: how to play it, what to discard, what for', () => {
    const s = ready(3);
    const pid = currentPlayerId(s)!;
    s.players[pid].hand = ['determination', 'improvisation', 'crystallize', 'stamina', 'promise'];
    s.players[pid].crystals.red = 1;
    const all = legalActions(s);
    const acts = all.filter((a) => (a.type === 'playCard' || a.type === 'rest') && a.handIndex === 1);
    expect(acts.length).toBeGreaterThan(15);
    const leaves = leavesOf(acts, all, s);
    const top = treeView(leaves, [], '<b>Improvisation</b>');
    const buttons = (html: string) => [...html.matchAll(/<button[^>]*>(.*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    expect(buttons(top.html)).toEqual(['Sideways: Move 1', 'Sideways: Influence 1', 'Basic ▸', 'Strong ▸', 'Rest (discard Improvisation and all Wounds in hand)']);
    // Basic: which card to discard is asked first, under one word.
    const basic = treeView(leaves, ['Basic'], '');
    expect(basic.html).toContain('<span class="ask">Discard</span>');
    expect(buttons(basic.html)).toEqual(['◂', 'Determination ▸', 'Crystallize ▸', 'Stamina ▸', 'Promise ▸']);
    // Then what the discard is for; these are the actions themselves.
    const last = treeView(leaves, ['Basic', 'discard Stamina'], '');
    expect(buttons(last.html)).toEqual(['◂', 'Move 3', 'Influence 3']);
    const chosen = all[Number(last.html.match(/data-act="(\d+)"[^>]*>Move 3/)![1])];
    expect(actionText(chosen, s)).toBe('Basic: discard Stamina, Move 3');
    // The back button undoes one decision; a decision that no longer exists is forgotten.
    expect(last.targets[Number(last.html.match(/class="back" data-pick="(\d+)"/)![1])]).toEqual(['Basic']);
    expect(buttons(treeView(leaves, ['Basic', 'discard Rage'], '').html)).toEqual(buttons(top.html));
    // Every action is still there, each exactly once.
    const walked = explore(leaves);
    expect([...walked.reached].sort((a, b) => a - b)).toEqual(leaves.map((l) => l.index).sort((a, b) => a - b));
    expect(walked.widest).toBeLessThanOrEqual(6);
  });

  it('keeps every list short and every action reachable, for every card and Unit met in play', () => {
    let seed = 99;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const long = new Map<string, number>();
    let checked = 0;
    for (const start of [1, 2, 3, 4]) {
      const g = new Game(createGame({ seed: start, players: [{ name: 'A', hero: ['Goldyx', 'Arythea', 'Norowas', 'Krang'][start - 1], controller: 'human' }, { name: 'B', hero: ['Tovak', 'Wolfhawk', 'Braevalar', 'Tovak'][start - 1], controller: 'human' }], totalRounds: 4 }));
      for (let n = 0; n < 900 && g.state.phase !== 'gameOver'; n++) {
        const s = g.state;
        const all = g.legal();
        const pid = currentPlayerId(s)!;
        // The lists as the screen makes them: one per card in hand, and one for everything else.
        const lists = new Map<string, Action[]>();
        for (const a of all) {
          if (a.type === 'move' || a.type === 'explore' || itemsOf(a)) continue;
          const key = a.type === 'playCard' || a.type === 'rest' ? `card ${CARDS[s.players[pid].hand[a.handIndex]].name}` : 'side';
          if (!lists.has(key)) lists.set(key, []);
          lists.get(key)!.push(a);
        }
        for (const [key, acts] of lists) {
          const leaves = leavesOf(acts, all, s);
          const walked = explore(leaves);
          expect([...walked.reached].sort((a, b) => a - b)).toEqual(leaves.map((l) => l.index).sort((a, b) => a - b));
          if (acts.length > 6) long.set(key, Math.max(long.get(key) ?? 0, acts.length));
          // Never more than a dozen buttons at once, where a flat list ran to scores.
          expect(walked.widest).toBeLessThanOrEqual(12);
          checked++;
        }
        const rest = all.filter((a) => a.type !== 'endTurn');
        g.act((rest.length && rnd(6) ? rest : all)[rnd((rest.length && rnd(6) ? rest : all).length)] ?? all[0]);
      }
    }
    expect(checked).toBeGreaterThan(2000);
    // Improvisation is not alone: these too used to show every combination.
    expect(long.size).toBeGreaterThan(3);
  }, 120000);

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
