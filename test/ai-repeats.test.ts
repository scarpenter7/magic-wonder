// Computer heroes and Maximal Effect: they weigh it whole and play it one time after another, as the rules have it.
import { describe, expect, it } from 'vitest';
import { CARDS, HEROES, WOUND, applyAction, asPast, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { AiHero, type AiOptions } from '../src/ai/ai';
import { asPlayed } from '../src/ai/repeats';

const ACTIONS = Object.keys(CARDS).filter((id) => id !== WOUND && ['basic', 'advanced'].includes(CARDS[id].type ?? 'basic') && id !== 'maximal-effect');

/** A turn with Maximal Effect in hand and a handful of cards to throw away, in a fight on odd deals. */
function deal(n: number): GameState {
  let seed = n * 7919 + 13;
  const pick = (k: number): number => (seed = (seed * 48271) % 2147483647) % k;
  let s = createGame({ seed: n, players: [0, 1].map((i) => ({ name: `P${i}`, hero: HEROES[(n + i * 3) % HEROES.length], controller: 'ai' as const })), totalRounds: 1 });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  const p = s.players[currentPlayerId(s)!];
  p.hand = ['maximal-effect', ACTIONS[n % ACTIONS.length], ACTIONS[pick(ACTIONS.length)], ACTIONS[pick(ACTIONS.length)], ...(pick(2) ? [WOUND] : [])];
  p.crystals = { red: 2, blue: 1, green: 1, white: 1 };
  if (n % 2) {
    for (let i = 0; i < 12 && !s.combat; i++) {
      s = structuredClone(s);
      s.players[p.id].movePoints = 9;
      const into = legalActions(s).find((a) => a.type === 'move' && !!applyAction(s, a, true).state.combat);
      const go = into ?? legalActions(s).filter((a) => a.type === 'move' || a.type === 'explore')[pick(3)];
      if (!go) break;
      s = applyAction(s, go, true).state;
    }
  }
  return s;
}
const offered = (s: GameState, a: Action): boolean => legalActions(s).some((x) => JSON.stringify(x) === JSON.stringify(a));
const plain = (s: GameState, pid: number): GameState => {
  const t = structuredClone(s);
  delete t.players[pid].quiet;
  return t;
};

describe('Maximal Effect played by computer heroes', () => {
  it('comes to the same, step by step, as everything named at once', () => {
    let wholes = 0, fights = 0;
    for (let n = 0; n < ACTIONS.length; n++) {
      const s = deal(n);
      const now = new Set(legalActions(s).map((a) => JSON.stringify(a)));
      const whole = asPast('repeats', () => legalActions(s)).filter((a) => !now.has(JSON.stringify(a)));
      const every = Math.max(1, Math.floor(whole.length / 12));
      for (const a of whole.filter((_, i) => i % every === 0)) {
        wholes++;
        if (s.combat) fights++;
        const steps = asPlayed(s, a);
        expect(steps, JSON.stringify(a)).toBeTruthy();
        let t = s, seen = false;
        for (const step of steps!) {
          expect(offered(t, step)).toBe(true);
          const r = applyAction(t, step, true);
          t = r.state;
          seen ||= r.irreversible;
        }
        // (Whether the hero may still rest afterwards is judged step by step, as it is for a player.)
        if (!seen) expect(plain(t, currentPlayerId(s)!)).toEqual(plain(applyAction(s, a, true).state, currentPlayerId(s)!));
      }
    }
    expect(wholes).toBeGreaterThan(200);
    expect(fights).toBeGreaterThan(40);
  }, 120000);

  const levels: [string, AiOptions][] = [['Easy', { playouts: 8 }], ['Medium', { playouts: 24 }], ['Hard', { level: 'hard', maxMs: 40 }]];
  it.each(levels)('is played by the rules of today on every deal: %s', (_, options) => {
    let effects = 0, again = 0;
    for (let n = 0; n < 60; n++) {
      let s = deal(n);
      const pid = currentPlayerId(s)!;
      const hero = new AiHero({ ...options, seed: n });
      for (let i = 0; i < 40 && s.phase === 'turns' && currentPlayerId(s) === pid && !s.endOfTurn; i++) {
        const a = hero.choose(s);
        expect(offered(s, a), `deal ${n}: ${JSON.stringify(a)}`).toBe(true);
        if (a.type === 'again') again++;
        if (a.type === 'playCard' && a.ops.some((o) => o.op === 'again')) effects++;
        const r = applyAction(s, a);
        s = r.state;
        hero.observe(r.irreversible);
      }
      expect(s.players[pid].again).toBeUndefined();
    }
    expect(effects).toBeGreaterThan(4);
    expect(again).toBeGreaterThanOrEqual(effects);
  }, 120000);
});
