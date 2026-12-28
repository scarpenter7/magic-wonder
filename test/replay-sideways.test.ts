// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CARDS, LEGACY_SKILL_EFFECTS, LEGACY_UNIT_ABILITIES, SKILL_EFFECTS, UNIT_ABILITIES, applyAction, createGame, currentPlayerId, legalActions,
  type Action, type GameState, type Player,
} from '../src/engine';
import { sidewaysPlay, sidewaysSum, sidewaysWords } from '../src/ui/sideways';
import { randomPlayout } from './sidewaysplay';

// Replays (Sam, 2026-12-28): a card played sideways lies on its side, with the icon and amount of what it gave and
// whatever made it worth more; and the hero's Move and Influence are shown as they stood at each step.

interface Step { action: Action; state: GameState; text: string; cardId?: string }
interface Rec { pid: number; round: number; start: GameState; steps: Step[]; ended: boolean }

/** A turn for `hero`, with these cards and Skills, and a record of it as the screen keeps one. */
function turnOf(hero: string, hand: string[], o: { skills?: string[]; rules?: number; fight?: boolean; edit?: (s: GameState, p: Player) => void } = {}): Rec {
  let s = createGame({ seed: 7, rules: o.rules, players: [hero, 'Norowas'].map((h) => ({ name: h, hero: h, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s).find((a) => a.type === 'chooseTactic' && a.tactic === 1) ?? legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  const p = s.players[0];
  Object.assign(p, { hand: [...hand], deck: ['march', 'march', 'march', 'march', 'march', 'march'], crystals: { red: 3, blue: 3, green: 3, white: 3 } });
  p.skills = (o.skills ?? []).map((id) => ({ id, flipped: false, usedThisTurn: false }) as never);
  Object.assign(s.hexes['1,0'], { enemy: 'swordsmen', rampaging: 'orc', site: undefined });
  o.edit?.(s, p);
  const rec: Rec = { pid: 0, round: s.round, start: s, steps: [], ended: false };
  if (o.fight) take(rec, (a) => a.type === 'challenge');
  return rec;
}
const now = (r: Rec): GameState => r.steps.length ? r.steps[r.steps.length - 1].state : r.start;
function take(r: Rec, pick: (a: Action, p: Player) => boolean): Rec {
  const s = now(r);
  const a = legalActions(s).find((x) => pick(x, s.players[0]));
  if (!a) throw new Error(`not legal: ${pick}`);
  r.steps.push({ action: a, state: applyAction(s, a).state, text: a.type, cardId: 'handIndex' in a ? s.players[0].hand[a.handIndex] : undefined });
  return r;
}
const card = (id: string, mode: string, op?: string) => (a: Action, p: Player): boolean => a.type === 'playCard' && a.mode === mode && p.hand[a.handIndex] === id && (!op || a.ops.some((o) => o.op === op));
const skill = (id: string, op?: string) => (a: Action): boolean => a.type === 'useSkill' && a.skill === id && (!op || a.ops.some((o) => o.op === op));
const to = (r: Rec, phase: string): Rec => {
  while (now(r).combat!.phase !== phase) take(r, (a) => a.type === 'endPhase' || (a.type === 'assignDamage' && a.to < 0));
  return r;
};
const last = (r: Rec) => sidewaysPlay(r, r.steps.length - 1);
const told = (r: Rec): string => { const s = last(r)!; return sidewaysSum(s) || `${s.gain} ${s.total}`; };

describe('what a card played sideways gave, and what raised it', () => {
  it('is 1 of Move, Influence, Block or Attack for a plain one', () => {
    expect(told(take(turnOf('Tovak', ['rage']), card('rage', 'sidewaysMove')))).toBe('move 1');
    expect(told(take(turnOf('Tovak', ['rage']), card('rage', 'sidewaysInfluence')))).toBe('influence 1');
    expect(told(take(to(turnOf('Tovak', ['march'], { fight: true }), 'block'), card('march', 'sidewaysBlock')))).toBe('block 1');
    expect(told(take(to(turnOf('Tovak', ['march', 'march', 'march', 'march', 'march'], { fight: true }), 'attack'), card('march', 'sidewaysAttack')))).toBe('attack 1');
    // A card played for its own text is not one.
    expect(last(take(turnOf('Tovak', ['march']), card('march', 'basic')))).toBeNull();
  });

  it('names I Don\'t Give a Damn: 2, or 3 for an Advanced Action', () => {
    const r = (id: string) => take(take(turnOf('Tovak', [id, 'rage'], { skills: ['tovak-i-don-t-give-a-damn'] }), skill('tovak-i-don-t-give-a-damn')), card(id, 'sidewaysMove'));
    expect(told(r('march'))).toBe("Move 2 = 1 + 1 from I Don't Give a Damn");
    expect(told(r('ambush'))).toBe("Move 3 = 1 + 2 from I Don't Give a Damn");
    // It counts for one card: the next is plain again.
    expect(told(take(r('ambush'), card('rage', 'sidewaysInfluence')))).toBe('influence 1');
  });

  it('names Who Needs Magic?, Universal Power and Wolf\'s Howl', () => {
    expect(told(take(take(turnOf('Tovak', ['march'], { skills: ['tovak-who-needs-magic'] }), skill('tovak-who-needs-magic')), card('march', 'sidewaysInfluence')))).toBe('Influence 3 = 1 + 2 from Who Needs Magic?');
    const magic = turnOf('Goldyx', ['march', 'rage'], { skills: ['goldyx-universal-power'] });
    take(magic, (a) => a.type === 'useSkill' && a.ops.some((o) => o.op === 'sideways' && o.color === 'green'));
    expect(told(take({ ...magic, steps: [...magic.steps] }, card('march', 'sidewaysMove')))).toBe('Move 4 = 1 + 3 from Universal Power');
    expect(told(take({ ...magic, steps: [...magic.steps] }, card('rage', 'sidewaysMove')))).toBe('Move 3 = 1 + 2 from Universal Power');
    // One Command token and no Unit: 4, and 1 more.
    expect(told(take(take(turnOf('Wolfhawk', ['march'], { skills: ['wolfhawk-wolf-s-howl'] }), skill('wolfhawk-wolf-s-howl')), card('march', 'sidewaysMove')))).toBe("Move 5 = 1 + 4 from Wolf's Howl");
  });

  it('names Power of Pain, which lays a Wound sideways itself', () => {
    const r = take(turnOf('Arythea', ['wound', 'march'], { skills: ['arythea-power-of-pain'] }), skill('arythea-power-of-pain', 'influence'));
    expect(last(r)!.cardId).toBe('wound');
    expect(told(r)).toBe('Influence 2 = 1 + 1 from Power of Pain');
  });

  it('names Ambush for an Attack or a Block, from rules 7 on, and Tirelessness for a Move', () => {
    const r = (rules?: number) => take(to(take(take(turnOf('Tovak', ['ambush', 'rage'], { rules }), card('ambush', 'basic')), (a) => a.type === 'challenge'), 'block'), card('rage', 'sidewaysBlock'));
    expect(told(r())).toBe('Block 3 = 1 + 2 from Ambush');
    expect(told(r(6))).toBe('block 1');
    // Tirelessness adds to the Move as the card is played, which the action itself does not say.
    const t = take(take(turnOf('Wolfhawk', ['tirelessness', 'rage']), card('tirelessness', 'basic')), card('rage', 'sidewaysMove'));
    expect(told(t)).toBe('Move 2 = 1 + 1 from Tirelessness');
    expect(now(t).players[0].movePoints).toBe(4);
    expect(sidewaysWords('Sideways: Move 1', last(t))).toBe('Sideways: Move 1 (Move 2 = 1 + 1 from Tirelessness)');
    expect(sidewaysWords('Sideways: Block 3', last(r()))).toBe('Sideways: Block 3 (1 + 2 from Ambush)');
  });

  it('adds several together: Wolf\'s Howl, Ambush and Deadly Aim on one Attack', () => {
    const r = turnOf('Wolfhawk', ['ambush', 'rage', 'march', 'march', 'march'], { skills: ['wolfhawk-wolf-s-howl', 'wolfhawk-deadly-aim'], edit: (_, p) => { p.armor = 20; } });
    take(r, card('ambush', 'basic'));
    take(r, (a) => a.type === 'challenge');
    to(r, 'attack');
    take(r, skill('wolfhawk-wolf-s-howl'));
    take(r, skill('wolfhawk-deadly-aim'));
    take(r, card('rage', 'sidewaysAttack'));
    expect(told(r)).toBe("Attack 8 = 1 + 4 from Wolf's Howl + 1 from Ambush + 2 from Deadly Aim");
    expect(now(r).combat!.points.melee.physical).toBe(8);
  });

  it('knows every Skill, card and Unit in the game that can raise one', () => {
    const kinds = ['sideways', 'woundSideways', 'ambush', 'cardAttackBonus', 'moveBonus'];
    const does = (x: unknown): string[] => kinds.filter((k) => JSON.stringify(x ?? null).includes(`"kind":"${k}"`));
    const found = [
      ...Object.entries({ ...LEGACY_SKILL_EFFECTS, ...SKILL_EFFECTS }), ...Object.entries(CARDS).map(([id, c]) => [id, [c.basic, c.strong]] as const),
      ...Object.entries(UNIT_ABILITIES), ...Object.entries(LEGACY_UNIT_ABILITIES),
    ].flatMap(([id, x]) => does(x).map((k) => `${k} ${id}`));
    expect(found.sort()).toEqual([
      'ambush ambush', 'cardAttackBonus wolfhawk-deadly-aim', 'moveBonus tirelessness', 'sideways goldyx-universal-power', 'sideways tovak-i-don-t-give-a-damn',
      'sideways tovak-who-needs-magic', 'sideways wolfhawk-wolf-s-howl', 'woundSideways arythea-power-of-pain',
    ]);
  });

  it('tells what the hero really gained, in every sideways play of whole random games', () => {
    // Each total is held against the points themselves, before and after.
    const seen = randomPlayout(12);
    expect(seen.plays).toBeGreaterThan(200);
    expect(seen.boosted).toBeGreaterThan(20);
    expect(seen.wrong).toEqual([]);
  }, 120_000);
});

describe('the replay on screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  const click = (q: string): void => { document.querySelector<HTMLElement>(q)!.click(); };
  /** The turn opened from a kept game, as one played before this change was kept, and its replay started. */
  async function watch(r: Rec): Promise<void> {
    const state = structuredClone(now(r));
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state, log: [], ai: { playouts: 20, maxMs: 100 }, turns: [{ pid: 0, round: 1, start: r.start, steps: r.steps.map(({ action, text, cardId }) => ({ action, text, cardId })), ended: true }] }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    click('[data-replay="0"]');
  }
  const next = (): void => click('[data-rp="next"]');
  const pool = (): string[] => ['move', 'influence'].map((k) => document.querySelector(`.replaypool [data-watch="res-0-${k}"]`)!.textContent!);

  it('lays sideways cards on their side with what they gave, names the boost, and leaves the others upright', async () => {
    const r = turnOf('Tovak', ['march', 'rage', 'stamina'], { skills: ['tovak-i-don-t-give-a-damn'] });
    take(r, card('march', 'basic'));
    take(r, card('rage', 'sidewaysMove'));
    take(r, skill('tovak-i-don-t-give-a-damn'));
    take(r, card('stamina', 'sidewaysInfluence'));
    await watch(r);
    expect(pool()).toEqual(['Move 0', 'Influence 0']);
    next();
    expect(document.querySelectorAll('.hand.played > .card.latest').length).toBe(1);
    expect(document.querySelector('.sideplay')).toBeNull();
    expect(pool()).toEqual(['Move 2', 'Influence 0']);
    next();
    const plain = document.querySelector('.sideplay.latest')!;
    expect(plain.querySelector('.sideturn .card .cname')!.textContent).toBe('Rage');
    expect(plain.querySelector('.sidegain')!.textContent).toBe('Move 1');
    expect(plain.querySelector('.sidegain svg, .sidegain img')).not.toBeNull();
    expect(plain.querySelector('.sidewhy')).toBeNull();
    expect(pool()).toEqual(['Move 3', 'Influence 0']);
    next();
    next();
    expect(document.querySelectorAll('.sideplay').length).toBe(2);
    expect(document.querySelectorAll('.hand.played > .card').length).toBe(1);
    const boosted = document.querySelector('.sideplay.latest')!;
    expect(boosted.querySelector('.sidegain')!.textContent).toBe('Influence 2');
    expect(boosted.querySelector('.sidewhy')!.textContent).toBe("1 played sideways+1 I Don't Give a Damn");
    expect(document.querySelector('.caption')!.textContent).toContain("Sideways: Influence 2 (1 + 1 from I Don't Give a Damn)");
    expect(document.querySelector('.log')!.textContent).toContain("Stamina (sideways): Influence 2 (1 + 1 from I Don't Give a Damn)");
    expect(pool()).toEqual(['Move 3', 'Influence 2']);
    // A step back shows the pool as it stood then.
    click('[data-rp="prev"]');
    expect(pool()).toEqual(['Move 3', 'Influence 0']);
    expect(document.querySelectorAll('.sideplay').length).toBe(1);
  });

  it('shows a Wound laid down by Power of Pain, and the pool going down as the hero moves', async () => {
    const r = turnOf('Arythea', ['wound', 'march'], { skills: ['arythea-power-of-pain'], edit: (s) => { Object.assign(s.hexes['1,-1'], { terrain: 'plains', enemy: undefined, rampaging: undefined, site: undefined }); } });
    take(r, skill('arythea-power-of-pain', 'move'));
    take(r, (a) => a.type === 'move' && a.q === 1 && a.r === -1);
    await watch(r);
    next();
    expect(document.querySelector('.sideplay .cname')!.textContent).toBe('Wound');
    expect(document.querySelector('.sideplay .sidewhy')!.textContent).toContain('+1 Power of Pain');
    expect(pool()[0]).toBe('Move 2');
    next();
    expect(pool()[0]).toBe('Move 0');
  });

  it('says where Influence comes from at a place that deals with the hero, as the acting player sees it', async () => {
    const r = turnOf('Tovak', ['promise'], { edit: (s, p) => { Object.assign(s.hexes['0,0'], { site: 'village' }); p.q = 0; p.r = 0; p.reputation = 3; } });
    take(r, card('promise', 'basic'));
    await watch(r);
    next();
    expect(pool()[1]).toBe('Influence 3 (2 from cards, +1 Reputation)');
  });
});
