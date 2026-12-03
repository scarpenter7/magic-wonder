import { describe, expect, it } from 'vitest';
import { AiHero } from '../src/ai/ai';
import { readFileSync } from 'node:fs';
import { Game, RULES, applyAction, createGame, currentPlayerId, damagePreview, legalActions, upgrade, type Action, type GameState } from '../src/engine';

// Rules 5 and G32. Ending a phase of a fight can be taken back unless it draws, rolls or turns something up (G32;
// no change to any state, so for every game). Druidic Paths and Mana Draw follow their cards (rules 5).

function turn(seed = 7): { s: GameState; id: number } {
  let s = createGame({ seed, players: ['Tovak', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  return { s, id: currentPlayerId(s)! };
}

/** A fight against a rampaging enemy on the next space. */
function fight(s: GameState, enemy: string): GameState {
  s.hexes['1,0'].enemy = enemy;
  s.hexes['1,0'].rampaging = 'orc';
  return applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
}

/** End the phase through a Game, as the screen does: says whether it could be undone, and undoes it if so. */
function endPhase(s: GameState): { after: GameState; undoable: boolean; undone: GameState | null } {
  const game = new Game(s);
  game.act({ type: 'endPhase' });
  const after = game.state;
  const undoable = game.canUndo();
  if (undoable) game.undo();
  return { after, undoable, undone: undoable ? game.state : null };
}

describe('G32: ending a combat phase', () => {
  it('ending the Block phase can always be undone, back to the blocks as they were', () => {
    const { s } = turn();
    let t = fight(s, 'ice-golems');
    t = applyAction(t, { type: 'endPhase' }).state;
    expect(t.combat!.phase).toBe('block');
    t.combat!.points.block.physical = 1;
    const { after, undoable, undone } = endPhase(t);
    expect(after.combat!.phase).not.toBe('block');
    expect(undoable).toBe(true);
    expect(undone).toEqual(t);
    expect(undone!.combat!.points.block.physical).toBe(1);
  });

  it('ending Block can be undone even when the blow lands on the hero, or is blocked and the fight moves on', () => {
    const { s, id } = turn();
    // No Unit to take it: the Wounds go straight into the hand.
    s.players[id].units = [];
    let t = skip(fight(s, 'prowlers'), 'block');
    const r = endPhase(t);
    expect(r.after.players[id].hand.filter((c) => c === 'wound').length).toBeGreaterThan(0);
    expect(r.after.combat!.phase).toBe('attack');
    expect(r.undoable).toBe(true);
    expect(r.undone).toEqual(t);
    // Blocked: nothing is dealt.
    t = skip(fight(turn().s, 'prowlers'), 'block');
    t.combat!.enemies[0].blocked = true;
    expect(endPhase(t).undoable).toBe(true);
  });

  it('ending Ranged & Siege can be undone, unless a Summoner draws its monster', () => {
    const plain = fight(turn().s, 'prowlers');
    expect(plain.combat!.phase).toBe('ranged');
    const r = endPhase(plain);
    expect(r.after.combat!.phase).toBe('block');
    expect(r.undoable).toBe(true);
    expect(r.undone).toEqual(plain);

    const summoners = fight(turn().s, 'orc-summoners');
    const q = endPhase(summoners);
    expect(q.after.combat!.enemies[0].summonedId).toBeTruthy();
    expect(q.undoable).toBe(false);

    // A Summoner already defeated, or stopped from attacking, draws nothing.
    const done = fight(turn().s, 'orc-summoners');
    done.combat!.enemies.push({ ...done.combat!.enemies[0], enemyId: 'prowlers', hexKey: null });
    done.combat!.enemies[0].defeated = true;
    expect(endPhase(done).after.combat!.enemies[0].summonedId ?? null).toBeNull();
    expect(endPhase(done).undoable).toBe(true);
  });

  it('ending the fight can be undone, unless its rewards roll or draw', () => {
    // A rampaging enemy beaten: Fame and Reputation, nothing rolled.
    let t = skip(fight(turn().s, 'prowlers'), 'attack');
    t.combat!.points.melee.physical = 10;
    t = applyAction(t, { type: 'attack', targets: [0] }).state;
    const r = endPhase(t);
    expect(r.after.combat).toBeNull();
    expect(r.undoable).toBe(true);
    expect(r.undone).toEqual(t);

    // Walking away from an enemy left standing ends the fight too.
    const left = skip(fight(turn().s, 'prowlers'), 'attack');
    expect(endPhase(left).undoable).toBe(true);

    // A monster den rolls two dice for its crystals: that cannot be taken back.
    const { s, id } = turn();
    Object.assign(s.hexes['1,0'], { site: 'den', garrison: [{ enemyId: 'minotaur', revealed: false }] });
    Object.assign(s.players[id], { q: 1, r: 0 });
    let d = skip(applyAction(s, { type: 'enterSite' }).state, 'attack');
    d.combat!.points.melee.physical = 10;
    d = applyAction(d, { type: 'attack', targets: [0] }).state;
    const den = endPhase(d);
    expect(den.after.hexes['1,0'].owner).toBe(id);
    expect(den.undoable).toBe(false);
  });

  it('the AI still plays whole games, its plans following what can and cannot be undone', () => {
    let s = createGame({ seed: 11, players: ['Krang', 'Goldyx'].map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 2 });
    const ais = [0, 1].map((i) => new AiHero({ playouts: 6, seed: 40 + i }));
    let steps = 0;
    let undoableEnds = 0;
    while (s.phase !== 'gameOver' && steps++ < 3000) {
      const a = ais[currentPlayerId(s)!].choose(s);
      const done = applyAction(s, a);
      if (a.type === 'endPhase' && !done.irreversible) undoableEnds++;
      ais.forEach((h) => h.observe(done.irreversible));
      s = done.state;
    }
    expect(s.phase).toBe('gameOver');
    expect(undoableEnds).toBeGreaterThan(0);
  }, 120000);
});

function skip(s: GameState, phase: string): GameState {
  while (s.combat && s.combat.phase !== phase) {
    s = s.combat.phase === 'damage' ? applyAction(s, { type: 'assignDamage', to: -1 }).state : applyAction(s, { type: 'endPhase' }).state;
  }
  return s;
}

// ---------------------------------------------------------------- rules 5: Druidic Paths and Mana Draw as their cards say (G9 check)


describe('the damage preview (for G33)', () => {
  it('says what each unblocked attack would do, and it is what happens', () => {
    const { s, id } = turn();
    s.players[id].units = [];
    s.players[id].hand = ['march', 'rage', 'stamina'];
    let t = fight(s, 'ice-golems');
    t.combat!.enemies.push({ ...t.combat!.enemies[0], enemyId: 'prowlers', hexKey: null });
    expect(damagePreview(t)).toBeNull();
    t = applyAction(t, { type: 'endPhase' }).state;
    const preview = damagePreview(t)!;
    const armor = t.players[id].armor;
    expect(preview.unitsCanTake).toBe(false);
    expect(preview.woundsToKnockout).toBe(t.players[id].handLimit);
    expect(preview.attacks.map((a) => [a.enemy, a.paralyze, a.poison])).toEqual([[0, true, false], [1, false, false]]);
    for (const a of preview.attacks) expect(a.wounds).toBe(Math.ceil(a.damage / armor));
    const wounds = preview.attacks.reduce((n, a) => n + a.wounds, 0);
    const after = applyAction(t, { type: 'endPhase' }).state;
    const hand = after.players[id].hand;
    expect(hand.filter((c) => c === 'wound').length).toBe(wounds);
    // Paralyze: nothing but Wounds is left in hand.
    expect(hand.every((c) => c === 'wound')).toBe(true);
    // A blocked enemy drops out of the preview.
    t.combat!.enemies[0].blocked = true;
    expect(damagePreview(t)!.attacks.map((a) => a.enemy)).toEqual([1]);
  });
});

describe('rules 5', () => {
  it('games begun under rules 4 are replayed move for move', () => {
    expect(RULES).toBe(5);
    const games = JSON.parse(readFileSync(new URL('./fixtures/rules4-games.json', import.meta.url), 'utf8')) as { seed: number; heroes: string[]; extra: string[]; actions: Action[]; end: any }[];
    const within = (old: any, now: any, path: string): string | null => {
      if (old === null || typeof old !== 'object') return old === now ? null : `${path}: ${JSON.stringify(old)} != ${JSON.stringify(now)}`;
      if (Array.isArray(old)) {
        if (!Array.isArray(now) || now.length !== old.length) return `${path}: length`;
        for (let i = 0; i < old.length; i++) { const d = within(old[i], now[i], `${path}[${i}]`); if (d) return d; }
        return null;
      }
      for (const k of Object.keys(old)) { const d = within(old[k], now?.[k], `${path}.${k}`); if (d) return d; }
      return null;
    };
    expect(games.length).toBe(3);
    for (const g of games) {
      let s = createGame({ rules: 4, seed: g.seed, players: g.heroes.map((hero) => ({ name: hero, hero, controller: 'ai' as const })), totalRounds: 6 });
      for (const p of s.players) p.deck.push(...g.extra);
      g.actions.forEach((a, i) => {
        try { s = applyAction(s, a).state; } catch (e) { throw new Error(`seed ${g.seed}, action ${i}: ${(e as Error).message}`); }
      });
      expect(within(g.end, s, 'state')).toBeNull();
    }
  }, 120000);

  it('a rules 4 game kept in the browser plays on as it was', () => {
    const kept = upgrade(structuredClone(createGame({ rules: 4, seed: 3, players: [{ name: 'A', hero: 'Tovak', controller: 'human' }] })));
    expect(kept.rules).toBe(4);
  });

  /** A space next to 1,0 (not the hero's own), made a forest. */
  const forest = (s: GameState): [number, number] => ([[2, 0], [2, -1], [1, -1], [1, 1]] as [number, number][]).find(([q, r]) => s.hexes[`${q},${r}`])!;

  /** On plains next to a forest: two steps, the first costing 2 and the second 3 (by day). */
  function paths(rules?: number): { s: GameState; id: number } {
    let s = createGame({ seed: 7, rules, players: ['Braevalar', 'Arythea'].map((hero) => ({ name: hero, hero, controller: 'human' as const })) });
    while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
    const id = currentPlayerId(s)!;
    s.time = 'day';
    Object.assign(s.players[id], { q: 0, r: 0, hand: ['druidic-paths'], movePoints: 3 });
    for (const k of ['0,0', '1,0']) Object.assign(s.hexes[k], { terrain: 'plains', site: undefined, enemy: undefined });
    const [fq, fr] = forest(s);
    Object.assign(s.hexes[`${fq},${fr}`], { terrain: 'forest', site: undefined, enemy: undefined, garrison: undefined });
    for (const o of s.players) if (o.id !== id) Object.assign(o, { q: -5, r: 5 });
    return { s, id };
  }

  it('Druidic Paths keeps its discount for the first space it makes cheaper', () => {
    let { s, id } = paths();
    s = applyAction(s, legalActions(s).find((a) => a.type === 'playCard' && a.mode === 'basic')!).state;
    expect(s.players[id].movePoints).toBe(5);
    // Plains cost 2 anyway: the discount waits.
    s = applyAction(s, { type: 'move', q: 1, r: 0 }).state;
    expect(s.players[id].movePoints).toBe(3);
    expect(s.players[id].terrain.once).not.toBeNull();
    // The forest costs 3, less 1.
    s = applyAction(s, { type: 'move', q: forest(s)[0], r: forest(s)[1] }).state;
    expect(s.players[id].movePoints).toBe(1);
    expect(s.players[id].terrain.once).toBeNull();

    // Under rules 4 it went on the first space entered, saving nothing there.
    ({ s, id } = paths(4));
    s = applyAction(s, legalActions(s).find((a) => a.type === 'playCard' && a.mode === 'basic')!).state;
    s = applyAction(s, { type: 'move', q: 1, r: 0 }).state;
    expect(s.players[id].terrain.once).toBeNull();
    s = applyAction(s, { type: 'move', q: forest(s)[0], r: forest(s)[1] }).state;
    expect(s.players[id].movePoints).toBe(0);
  });

  it('Mana Draw can turn a die black, at night, but never gold', () => {
    const colours = (s: GameState): string[] => [...new Set(legalActions(s).flatMap((a) => (a.type === 'playCard' && a.mode === 'strong' ? a.ops.filter((o) => o.op === 'setDie').map((o: any) => o.color) : [])))].sort();
    const setup = (night: boolean, rules?: number) => {
      const { s, id } = turn();
      s.rules = rules ?? s.rules;
      s.time = night ? 'night' : 'day';
      Object.assign(s.players[id], { hand: ['mana-draw'], tokens: { red: 0, blue: 0, green: 0, white: 1 }, blackTokens: 0 });
      s.source.forEach((d) => { d.color = 'red'; d.takenBy = null; });
      return { s, id };
    };
    expect(colours(setup(false).s)).toEqual(['blue', 'green', 'red', 'white']);
    expect(colours(setup(true, 4).s)).toEqual(['blue', 'green', 'red', 'white']);
    const { s, id } = setup(true);
    expect(colours(s)).toEqual(['black', 'blue', 'green', 'red', 'white']);
    const t = applyAction(s, legalActions(s).find((a) => a.type === 'playCard' && a.mode === 'strong' && a.ops.some((o) => o.op === 'setDie' && o.color === 'black'))!).state;
    expect(t.players[id].blackTokens).toBe(2);
    expect(t.source.some((d) => d.color === 'black' && d.noReroll)).toBe(true);
  });
});
