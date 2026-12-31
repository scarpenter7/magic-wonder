import { CARDS, MAX_CRYSTALS, WOUND, moveCost } from './content';
import type { Element, EnemyAbility, EnemyDef } from './enemies';
import { distance, key } from './hex';
import { Rng } from './rng';
import {
  ELEMENTS, ENEMY, UNIT, bondsFree, cardOf, changeReputation, commandFree, commandTokens, unitAbilitiesOf, fork, isBasic, isNight, drawFor, removeUnit, rollDie, takeFromOffer,
} from './state';
import {
  BASIC_COLORS, DIE_FACES,
  type BasicColor, type Combat, type CombatEnemy, type Effect, type GameState, type ManaColor, type Op, type OwnChanges, type Payment, type Player, type Pool,
} from './types';

export const CHAOS = 'krang-master-of-chaos';
/** Master of Chaos: the marker goes round these colours, one step each time. */
export const CHAOS_WHEEL: ManaColor[] = ['blue', 'green', 'black', 'white', 'red', 'gold'];
const CHAOS_GAIN: Record<Exclude<ManaColor, 'gold'>, Effect> = {
  blue: { kind: 'block', amount: 3 },
  green: { kind: 'move', amount: 1 },
  black: { kind: 'attack', amount: 1, ranged: true, element: 'coldFire' },
  white: { kind: 'influence', amount: 2 },
  red: { kind: 'attack', amount: 2 },
};
const OPPOSITE: Record<BasicColor, BasicColor> = { red: 'blue', blue: 'red', green: 'white', white: 'green' };

// ---------------------------------------------------------------- enemies as they stand in a fight

export const baseDef = (e: CombatEnemy): EnemyDef => ENEMY[e.enemyId];
/** The token an enemy fights with in the block and damage phases: itself, or what it summoned. */
export const attackerDef = (e: CombatEnemy): EnemyDef => ENEMY[e.summonedId ?? e.enemyId];
/** The token effects reach: the enemy's own, but from rules 8 the monster standing in for a Summoner while it is there. */
export const reachedDef = (e: CombatEnemy): EnemyDef => (e.own ? attackerDef(e) : baseDef(e));
export const enemyArmor = (e: CombatEnemy): number => Math.max(1, reachedDef(e).armor + e.armorMod);
export const enemyResists = (e: CombatEnemy): EnemyDef['resistances'] =>
  (e.loseRes ? [] : e.lostResists ? reachedDef(e).resistances.filter((r) => !e.lostResists!.includes(r)) : reachedDef(e).resistances);
export const enemyAbilities = (e: CombatEnemy): EnemyAbility[] => {
  const all = [...attackerDef(e).abilities, ...e.extraAbilities];
  // A monster summoned in the Red city is Brutal, as its defenders are (rules 7).
  if (e.summonedId && e.summonGains && attackerDef(e).attack?.element === 'physical' && !all.includes(e.summonGains)) all.push(e.summonGains);
  return e.lostAbilities ? all.filter((a) => !e.lostAbilities!.includes(a)) : all;
};
export function enemyAttack(e: CombatEnemy): { value: number; element: Element } | null {
  const a = attackerDef(e).attack;
  return a ? { value: Math.max(0, a.value + e.attackBonus), element: e.element ?? a.element } : null;
}
/** A Cumbersome enemy that still threatens: Move may be spent in the Block phase to slow it. */
export const cumbersomeHere = (c: Combat): boolean =>
  c.enemies.some((e) => !e.defeated && !e.blocked && !e.noAttack && enemyAbilities(e).includes('cumbersome') && (enemyAttack(e)?.value ?? 0) > 0);
/** What a fight has done to an enemy, apart from the token itself. */
const changesOf = (e: CombatEnemy): OwnChanges => ({
  noAttack: e.noAttack, armorMod: e.armorMod, attackBonus: e.attackBonus, extraAbilities: e.extraAbilities, loseFort: e.loseFort, loseRes: e.loseRes,
  ...(e.lostAbilities ? { lostAbilities: e.lostAbilities } : {}), ...(e.lostResists ? { lostResists: e.lostResists } : {}), ...(e.element ? { element: e.element } : {}),
});
/** A summoned monster stands in for its Summoner: what was done to the Summoner waits for its return (rules 8). */
export function standIn(e: CombatEnemy): void {
  e.own = changesOf(e);
  Object.assign(e, { noAttack: false, armorMod: 0, attackBonus: 0, extraAbilities: [], loseFort: false, loseRes: false });
  delete e.lostAbilities; delete e.lostResists; delete e.element;
}
/** The monster is gone, and all that was done to it: the Summoner is as it was. */
export function standBack(e: CombatEnemy): void {
  if (!e.own) return;
  delete e.lostAbilities; delete e.lostResists; delete e.element;
  Object.assign(e, e.own);
  delete e.own;
}
/** The enemy as it will stand once a monster summoned in its place is gone: the Summoner itself. */
export function summonerOf(e: CombatEnemy): CombatEnemy {
  if (!e.own) return e;
  const back = { ...e, summonedId: null };
  standBack(back);
  return back;
}
/** Walls and a fortified enemy each count as one layer of fortification. */
export function fortLayers(c: Combat, e: CombatEnemy): number {
  if (e.loseFort) return 0;
  return (e.siteFortified && !c.ignoreSiteFort && !e.own ? 1 : 0) + (reachedDef(e).abilities.includes('fortified') && !e.lostAbilities?.includes('fortified') ? 1 : 0);
}
export const standing = (c: Combat): number[] => c.enemies.map((e, i) => (e.defeated ? -1 : i)).filter((i) => i >= 0);

/**
 * How the points gathered stand against what they must beat: the points that count in full and those that count for
 * half, each by element, what they come to, and what is needed. The same sums decide whether an enemy can be defeated
 * or blocked (canDefeat, canBlock) and are what the combat screen draws its bars from.
 */
export interface Measure {
  /** Points that count in full, by element. */
  full: Pool;
  /** Points that count for half (pooled, halved, rounded down), by element. */
  halved: Pool;
  /** What the points come to. */
  have: number;
  /** What it takes. */
  need: number;
}
const noPoints = (): Pool => ({ physical: 0, fire: 0, ice: 0, coldFire: 0 });

/** Efficient points count in full; inefficient ones are pooled, halved and rounded down. */
function measure(pools: Pool[], inefficient: (el: Element) => boolean, need: number): Measure {
  const full = noPoints();
  const halved = noPoints();
  for (const pool of pools) for (const el of ELEMENTS) (inefficient(el) ? halved : full)[el] += pool[el];
  const sum = (pool: Pool) => ELEMENTS.reduce((n, el) => n + pool[el], 0);
  return { full, halved, have: sum(full) + Math.floor(sum(halved) / 2), need };
}

/**
 * The Attack gathered against these enemies together, in the phase being played. `barred`: they cannot be attacked in
 * this phase at all (two layers of fortification before the Attack phase). `siegeOnly`: only Siege Attack counts
 * (one layer of fortification before the Attack phase).
 */
export function defeatMeasure(c: Combat, targets: number[]): Measure & { barred: boolean; siegeOnly: boolean } {
  const es = targets.map((i) => c.enemies[i]);
  // One layer of fortification needs siege before the attack phase; two cannot be hit until then.
  const layers = es.map((e) => fortLayers(c, e));
  const barred = c.phase !== 'attack' && layers.some((n) => n >= 2);
  const siegeOnly = c.phase !== 'attack' && layers.some((n) => n >= 1) && !c.allSiege;
  // (Altem Mages may make every attack count as Siege too.)
  let pools =
    c.phase === 'attack' ? [c.points.melee, c.points.ranged, c.points.siege]
    : siegeOnly ? [c.points.siege]
    : [c.points.ranged, c.points.siege];
  // Sword of Justice: physical attacks count double in the Attack phase.
  if (c.doublePhysical && c.phase === 'attack') pools = pools.map((pool) => ({ ...pool, physical: pool.physical * 2 }));
  // Or turn every attack to Cold Fire.
  if (c.allColdFire) pools = pools.map((pool) => ({ physical: 0, fire: 0, ice: 0, coldFire: pool.physical + pool.fire + pool.ice + pool.coldFire }));
  const resisted = (el: Element) =>
    el === 'coldFire'
      ? es.some((e) => enemyResists(e).includes('fire') && enemyResists(e).includes('ice'))
      : es.some((e) => enemyResists(e).includes(el));
  return { ...measure(pools, resisted, es.reduce((s, e) => s + enemyArmor(e), 0)), barred, siegeOnly };
}

export function canDefeat(c: Combat, targets: number[]): boolean {
  const m = defeatMeasure(c, targets);
  return !m.barred && m.have >= m.need;
}

/**
 * The Block gathered against one enemy's attack, or null if there is nothing to block (no attack, not attacking,
 * blocked already). `swift`: the need is doubled. `penalty`: what a rival's Nature's Vengeance adds to it.
 */
export function blockMeasure(c: Combat, target: number): (Measure & { swift: boolean; penalty: number }) | null {
  const e = c.enemies[target];
  const attack = enemyAttack(e);
  if (!attack || e.noAttack || e.blocked) return null;
  const el = attack.element;
  const inefficient = (b: Element) =>
    el === 'physical' ? false
    : el === 'fire' ? !(b === 'ice' || b === 'coldFire')
    : el === 'ice' ? !(b === 'fire' || b === 'coldFire')
    : b !== 'coldFire';
  // Swift enemies need twice the block.
  const swift = enemyAbilities(e).includes('swift') && !c.blockIgnoresSwift;
  // Nature's Vengeance, used by a rival, makes every attack 1 harder to block.
  const penalty = attack.value > 0 ? c.blockPenalty ?? 0 : 0;
  const needed = (attack.value + penalty) * (swift ? 2 : 1);
  // Cold Toughness: one extra Ice Block per ability, resistance and attack element of this enemy.
  const def = attackerDef(e);
  const features = def.abilities.length + def.resistances.length + (el === 'coldFire' ? 2 : el === 'physical' ? 0 : 1);
  const pool = c.featureBlock ? { ...c.points.block, ice: c.points.block.ice + features } : c.points.block;
  return { ...measure([pool], inefficient, needed), swift, penalty };
}

/**
 * Whether Ice Shield's Armor loss can be put on this enemy though the Block gathered does not stop its attack (rules 7:
 * what a Block card does besides blocking holds whether or not the block succeeds).
 */
export function canBlockShort(state: GameState, c: Combat, target: number): boolean {
  const e = c.enemies[target];
  if (state.rules < 7 || c.phase !== 'block' || e.defeated || e.summonedId) return false;
  const m = blockMeasure(c, target);
  return !!m && m.have < m.need && c.blockExtras.some((x) => x.armor && !enemyResists(e).includes(x.resisted));
}

export function canBlock(c: Combat, target: number): boolean {
  const m = blockMeasure(c, target);
  return !!m && m.have >= m.need;
}

// ---------------------------------------------------------------- mana

/** Whether the hero may still take a die from the Source: one a turn, plus extras; none of their own under a rival's Source Freeze. */
export function diceAllowed(state: GameState, p: Player): boolean {
  const frozen = state.center.freeze !== null && state.center.freeze !== p.id;
  return !p.diceLocked && p.diceUsed < (frozen ? 0 : 1) + p.extraDice;
}

/** Take the mana away from where it is, and nothing more. */
function spend(state: GameState, p: Player, pay: Payment): void {
  // (Endless mana, from a Ring thrown away, is a token that is never used up.)
  if (pay.from === 'token') { if (p.tokens[pay.color] > 0) p.tokens[pay.color]--; }
  else if (pay.from === 'crystal') {
    p.crystals[pay.color]--;
    p.spentCrystals[pay.color]++;
  } else if (pay.from === 'stolen') p.stolenUsed = true;
  else if (pay.from === 'goldToken') p.goldTokens--;
  else if (pay.from === 'blackToken') { if (p.blackTokens > 0) p.blackTokens--; }
  else {
    state.source[pay.index].takenBy = p.id;
    p.diceUsed++;
  }
}

/** Mana Suppression weighs on this player's next use of basic mana. */
const taxed = (state: GameState, p: Player): boolean =>
  !!state.center.suppression && state.center.suppression.owner !== p.id && p.taxState === 0;

/**
 * Ways to pay one mana of a colour, each as the list of everything that must be handed over. Under a rival's
 * Mana Suppression the first basic mana of a turn costs a second one of the same colour.
 */
export function paymentSets(state: GameState, p: Player, color: BasicColor): Payment[][] {
  const first = paymentOptions(state, p, color);
  if (!taxed(state, p)) return first.map((x) => [x]);
  const out: Payment[][] = [];
  const seen = new Set<string>();
  for (const x of first) {
    const paid = fork(state);
    spend(paid, paid.players[p.id], x);
    for (const y of paymentOptions(paid, paid.players[p.id], color)) {
      const sig = [JSON.stringify(x), JSON.stringify(y)].sort().join();
      if (!seen.has(sig)) seen.add(sig), out.push([x, y]);
    }
  }
  return out;
}

export function paymentOptions(state: GameState, p: Player, color: BasicColor): Payment[] {
  const out: Payment[] = [];
  const goldWorks = p.goldAnytime || !isNight(state);
  if (p.tokens[color] > 0 || p.endless.includes(color)) out.push({ from: 'token', color });
  if (p.goldTokens > 0 && goldWorks) out.push({ from: 'goldToken', as: color });
  if (p.crystals[color] > 0) out.push({ from: 'crystal', color });
  if (p.stolenDie !== null && !p.stolenUsed && state.source[p.stolenDie].color === color) {
    out.push({ from: 'stolen', index: p.stolenDie, as: color });
  }
  if (diceAllowed(state, p)) {
    const seen = new Set<string>();
    state.source.forEach((d, index) => {
      if (d.takenBy !== null || seen.has(d.color)) return;
      // Gold stands in for any basic colour by day and is depleted at night. Under a Mana Storm gold and black both do, always.
      if (d.color === color || (d.color === 'gold' && (goldWorks || p.stormDice)) || (d.color === 'black' && p.stormDice)) {
        seen.add(d.color);
        out.push({ from: 'die', index, as: color });
      }
    });
  }
  return out;
}

/** Black mana powers the strong effect of Spells, and only under night rules. */
export function blackPayments(state: GameState, p: Player): Payment[] {
  if (!isNight(state) && !p.blackAnytime) return [];
  const out: Payment[] = [];
  if (p.blackTokens > 0 || p.endless.length) out.push({ from: 'blackToken' });
  if (diceAllowed(state, p)) {
    const index = state.source.findIndex((d) => d.takenBy === null && d.color === 'black');
    if (index >= 0) out.push({ from: 'blackDie', index });
  }
  return out;
}

/** Reward rolls of a mana die: a basic colour is a crystal, gold a free choice, black 1 Fame. */
export function rollCrystals(state: GameState, p: Player, rolls: number, rng: Rng): void {
  // What the dice showed is kept, so the screen can say what each gave (G104); `seq` tells one set of rolls from the next.
  p.crystalRolls = { seq: (p.crystalRolls?.seq ?? 0) + 1, rolls: [] };
  for (let k = 0; k < rolls; k++) {
    const roll = rng.pick(DIE_FACES);
    p.crystalRolls.rolls.push(roll);
    if (roll === 'gold') p.pendingCrystals++;
    else if (roll === 'black') p.fame++;
    else applyOps(state, p, [{ op: 'crystal', color: roll }]);
  }
}

// ---------------------------------------------------------------- resolving effects

function multisets<T>(items: T[], size: number): T[][] {
  if (size === 0) return [[]];
  return items.flatMap((item, i) => multisets(items.slice(i), size - 1).map((rest) => [item, ...rest]));
}

function subsets<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let mask = 1; mask < 1 << items.length; mask++) out.push(items.filter((_, i) => mask & (1 << i)));
  return out;
}

/**
 * Forms a play no longer takes, but that games already played hold in their record. While `past.all` is set the rules
 * list plays as they were until 2026-12-29: Sword of Justice discards its cards, a crystal still to be chosen waits for
 * the end of the fight, a flight can be begun with nowhere to land, (until 2026-12-30) Move can be played after
 * dealing with the locals, and (until 2026-12-31) Diplomacy played in the Block phase gives its own Block alone.
 * `past.repeats` (the AI weighs plays with it, see src/ai/repeats.ts): Maximal Effect names
 * everything it does at once.
 */
export const past = { all: false, repeats: false };
export function asPast<T>(which: 'all' | 'repeats', look: () => T): T {
  const was = { ...past };
  past.repeats = true;
  if (which === 'all') past.all = true;
  try { return look(); } finally { Object.assign(past, was); }
}

/** How many ways of repeating an effect are followed further: beyond this the list is long enough, and slow to make. */
const REPEAT_LIMIT = 48;

/** An effect resolved several times running (Maximal Effect). The same gains in another order are one way, not several. */
function repeated(state: GameState, p: Player, effect: Effect, times: number): Op[][] {
  let acc: Op[][] = [[]];
  for (let k = 0; k < times; k++) {
    const next: Op[][] = [];
    const seen = new Set<string>();
    for (const prefix of acc.slice(0, REPEAT_LIMIT)) {
      let s = state;
      if (prefix.length) {
        s = fork(state);
        applyOps(s, s.players[p.id], prefix, true);
      }
      for (const r of resolutions(s, s.players[p.id], effect)) {
        const ops = [...prefix, ...r];
        // A step that names a card by its place in the hand is told apart by the card, not the place.
        const hand = [...p.hand];
        const sig = ops.map((o) => ('handIndex' in o ? `${o.op} ${hand.splice(o.handIndex, 1)[0]}` : JSON.stringify(o))).sort().join();
        if (!seen.has(sig)) seen.add(sig), next.push(ops);
      }
    }
    acc = next;
  }
  return acc;
}

/** Enemies may still be kept from attacking: the first two phases, and from rules 8 while damage is dealt as well. */
const beforeAttacks = (state: GameState, c: Combat): boolean => c.phase === 'ranged' || c.phase === 'block' || (c.phase === 'damage' && state.rules >= 8);

/** Every concrete way to resolve an effect right now. An empty list means it cannot be played. */
/**
 * Move gathered in a fight under Agility, as the phase's Attack (Sam, 2026-12-08): Attack one for one in the Attack
 * phase; Ranged Attack two for one in the Ranged & Siege phase under the strong Agility, an odd point kept as Move for
 * later; otherwise kept, for the Attack phase to turn into Attack.
 */
function agilityOps(phase: 'attack' | 'ranged', ranged: boolean, n: number): Op[] {
  if (phase === 'attack') return [{ op: 'attack', n, kind: 'melee', element: 'physical' }];
  if (!ranged) return [{ op: 'moveInCombat', n }];
  return [...(n >= 2 ? [{ op: 'attack', n: Math.floor(n / 2), kind: 'ranged', element: 'physical' } as Op] : []), ...(n % 2 ? [{ op: 'moveInCombat', n: 1 } as Op] : [])];
}

/** Influence gathered in a fight: of no use there but in the Block phase under Diplomacy, where it is Block, one for one. */
const influenceInFight = (p: Player, phase: Combat['phase'], n: number): Op[][] =>
  (p.diplomacy && phase === 'block' ? [[{ op: 'block', n, element: p.diplomacy }]] : []);

export function resolutions(state: GameState, p: Player, effect: Effect): Op[][] {
  const c = state.combat;
  const phase = c?.phase ?? null;
  switch (effect.kind) {
    // Move and Influence do nothing once a fight has started.
    // (In the Block phase Move slows a Cumbersome enemy.)
    // Under Agility, Move gathered in a fight becomes the phase's Attack at once (Sam, 2026-12-08): in the Attack phase
    // Attack one for one; in the Ranged & Siege phase, under the strong Agility, Ranged Attack two for one, an odd point
    // kept for later. Under the basic Agility it is kept until the Attack phase, which turns it into Attack.
    case 'move':
      if (phase && p.agility && (phase === 'attack' || phase === 'ranged')) return [agilityOps(phase, !!p.agility.ranged, effect.amount)];
      // Once Wings of Night is in play, Move gathered in the fight pays for the further enemies it stops.
      if (c && c.wings > 0 && (phase === 'ranged' || phase === 'block')) return [[{ op: 'moveInCombat', n: effect.amount }]];
      return phase && !(phase === 'block' && cumbersomeHere(c!)) ? [] : [[{ op: 'move', n: effect.amount }]];
    // (Under Diplomacy, Influence gathered in the Block phase is Block at once: Sam, 2026-12-31.)
    case 'influence': return phase ? influenceInFight(p, phase, effect.amount) : [[{ op: 'influence', n: effect.amount }]];
    case 'draw': return [[{ op: 'draw', n: effect.amount }]];
    case 'reputation': return [[{ op: 'reputation', n: effect.amount }]];
    case 'extraDie': return [[{ op: 'extraDie' }]];
    case 'heal': {
      // No healing during combat.
      if (phase) return [];
      const useful = p.hand.includes(WOUND) || p.units.some((u) => u.wounds > 0);
      if (!useful) return effect.optional ? [[]] : [];
      const inForest = state.hexes[key(p.q, p.r)].terrain === 'forest';
      const heal: Op = { op: 'heal', n: effect.forest && inForest ? effect.forest : effect.amount, ...(effect.fame ? { fame: true as const } : {}) };
      return [effect.draw ? [{ op: 'healDraw' }, heal] : [heal]];
    }
    case 'attack': {
      const kind = effect.siege ? 'siege' : effect.ranged ? 'ranged' : 'melee';
      // Melee waits for the attack phase; ranged and siege can also strike first.
      const usable = phase === 'attack' || (phase === 'ranged' && kind !== 'melee');
      return usable ? [[{ op: 'attack', n: effect.amount, kind, element: effect.element ?? 'physical' }]] : [];
    }
    case 'block': return phase === 'block' ? [[{ op: 'block', n: effect.amount, element: effect.element ?? 'physical' }]] : [];
    case 'featureBlock':
      return phase === 'block' ? [[{ op: 'block', n: effect.amount, element: 'ice' }, { op: 'featureBlock' }]] : [];
    case 'blockFlag': {
      const { kind: _k, resisted, ...flags } = effect;
      return phase === 'block' ? [[{ op: 'blockFlag', ...flags, ...(resisted && state.rules >= 4 ? { resisted } : {}) }]] : [];
    }
    case 'courtesy': return [[{ op: 'courtesy', reputation: effect.reputation }]];
    case 'gainCrystal': return [[{ op: 'crystal', color: effect.color }]];
    case 'gainToken': return effect.colors.map((color) => [{ op: 'token', color } as Op]);
    case 'specialToken': return [[{ op: 'specialToken', color: effect.color }]];
    case 'tokens':
      if (effect.any) return multisets(DIE_FACES, effect.count).map((colors) => colors.map((color) => (isBasic(color) ? { op: 'token', color } : { op: 'specialToken', color }) as Op));
      return multisets(BASIC_COLORS, effect.count).map((colors) => colors.map((color) => ({ op: 'token', color }) as Op));
    case 'crystalOwned': return BASIC_COLORS.filter((color) => p.crystals[color] > 0).map((color) => [{ op: 'crystal', color } as Op]);
    case 'byTime': return resolutions(state, p, isNight(state) ? effect.night : effect.day);
    case 'takeWound': return [[{ op: 'wound' }]];
    case 'fame': return [[{ op: 'fame', n: effect.amount }]];
    case 'rollWound': return [[{ op: 'rollWound' }]];
    case 'rollCrystals': return [[{ op: 'rollCrystals', n: effect.rolls }]];
    case 'unitsResistAll': return [[{ op: 'unitsResistAll' }]];
    case 'goldAnytime': return [[{ op: 'goldAnytime' }]];
    // What comes with a card's Move and is of use only on a walk (these, `terrain`, `terrainOnce`, `terrainChoice`) is left
    // out in a fight, and does not keep the Move itself from being used there (Sam, 2026-12-31).
    case 'moveBonus': return phase ? [[]] : [[{ op: 'moveBonus', persistent: effect.persistent }]];
    case 'harvest': return phase ? [[]] : [[{ op: 'harvest', charges: effect.charges }]];
    case 'recruitDiscount': return [[{ op: 'recruitDiscount', amount: effect.amount, reputation: effect.reputation }]];
    case 'noRecruit': return [[{ op: 'noRecruit' }]];
    case 'terrainOnce': return phase ? [[]] : [[{ op: 'terrainOnce', by: effect.by, min: effect.min }]];
    case 'terrainChoice':
      return phase ? [[]] : (['plains', 'hills', 'forest', 'wasteland', 'desert', 'swamp'] as const).map((t) => [{ op: 'terrain', reduce: { terrains: [t], by: effect.by, min: effect.min } } as Op]);
    case 'landBlock': {
      if (phase !== 'block') return [];
      const terrain = state.hexes[key(p.q, p.r)].terrain;
      const n = terrain === 'mountain' ? 5 : terrain === 'lake' ? 2 : moveCost(terrain, state.time)!;
      return [[{ op: 'block', n, element: state.time === 'day' ? 'fire' : 'ice' }]];
    }
    case 'coercion': {
      if (phase && !influenceInFight(p, phase, 1).length) return [];
      // Ready any set of spent level I and II Units that 6 Influence covers, at 2 per level.
      const spent = p.units.map((u, i) => ({ i, level: UNIT[u.id].level, spent: u.spent })).filter((u) => u.spent && u.level <= 2);
      const out: Op[][] = [];
      for (let mask = 0; mask < 1 << spent.length; mask++) {
        const chosen = spent.filter((_, k) => mask & (1 << k));
        const cost = chosen.reduce((n, u) => n + 2 * u.level, 0);
        if (cost > 6) continue;
        const left: Op[] = !phase ? [{ op: 'influence', n: 6 - cost }] : cost < 6 ? influenceInFight(p, phase, 6 - cost)[0] : [];
        out.push([...left, { op: 'reputation', n: -1 }, ...chosen.map((u) => ({ op: 'readyUnit', unit: u.i }) as Op)]);
      }
      return out;
    }
    case 'recruitBonus': return [[{ op: 'recruitBonus', fame: effect.fame, reputation: effect.reputation }]];
    case 'terrain': return phase ? [[]] : [[{ op: 'terrain', ...(effect.set ? { set: effect.set } : {}), ...(effect.reduce ? { reduce: effect.reduce } : {}) }]];
    case 'sideways': {
      const { kind: _k, perEmptyCommand, ...boost } = effect;
      // Wolf's Howl: 1 more for each Command token with no Unit under it.
      if (perEmptyCommand) boost.value += Math.max(0, commandTokens(p) - p.units.filter((u) => !u.bonded).length);
      // (Sword of Justice settles what a sideways card gives: nothing to add to it.)
      return p.sidewaysBoost || p.swordSide ? [] : [[{ op: 'sideways', ...boost }]];
    }
    case 'woundDraw': return !phase && p.hand.includes(WOUND) ? [[{ op: 'woundDraw' }]] : [];
    case 'ifLeastFame': {
      const least = state.players.length === 1 ? !!effect.solo && !past.all : state.players.every((o) => o.id === p.id || o.fame > p.fame);
      return least ? resolutions(state, p, effect.effect) : [[]];
    }
    case 'influencePerWound': {
      const wounds = p.hand.filter((x) => x === WOUND).length + p.units.reduce((n, u) => n + u.wounds, 0);
      return resolutions(state, p, { kind: 'influence', amount: effect.base + effect.per * wounds });
    }
    case 'influencePerCrystalColor': {
      const n = BASIC_COLORS.filter((color) => p.crystals[color] > 0).length;
      return phase || n === 0 ? [] : [[{ op: 'influence', n }]];
    }
    case 'moveByUnits': {
      const n = Math.min(effect.max, p.units.filter((u) => !u.spent && u.wounds === 0).length);
      return n === 0 ? [] : resolutions(state, p, { kind: 'move', amount: n });
    }
    case 'perEnemy': {
      const extra = effect.bonus * (c ? standing(c).length : 0);
      return resolutions(state, p, effect.effect).map((ops) =>
        ops.map((o) => (o.op === 'attack' || o.op === 'block' ? { ...o, n: o.n + extra } : o)));
    }
    case 'readyUnit': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.units.forEach((u, unit) => {
        if (!u.spent || UNIT[u.id].level > effect.maxLevel || seen.has(u.id)) return;
        seen.add(u.id);
        out.push([{ op: 'readyUnit', unit }]);
      });
      // With nothing to ready, the rest of the card still works.
      return out.length ? out : [[]];
    }
    case 'healUnit': {
      if (phase) return [];
      const out: Op[][] = [];
      p.units.forEach((u, unit) => { if (u.wounds > 0) out.push([{ op: 'healUnit', unit }]); });
      return out;
    }
    case 'enemy': {
      // (From rules 8 special effects work in the damage phase too: rulebook, p. 8.)
      if (!c || (phase === 'damage' && state.rules < 8)) return [];
      if (effect.destroy && phase !== 'attack') return [];
      // An effect that stops an attack and does more besides (Lethal Chill and Amotep Freezers take Armor, Chill a
      // resistance) is worth using for the rest alone, once there is no attack left to stop (rulebook, p. 8: combat
      // effects work in any phase; Sam, 2026-12-31).
      const besides = !!effect.noAttack && !!effect.armor;
      if ((effect.noAttack || effect.attack) && phase === 'attack' && !effect.loseResist && !besides) return [];
      const out: Op[][] = [];
      for (const target of standing(c)) {
        const e = c.enemies[target];
        const fortified = fortLayers(c, e) > 0;
        if (effect.unfortifiedOnly && fortified) continue;
        // Fire Resistance shrugs off what a red card does besides attacking; Ice Resistance, a blue one.
        if (effect.resisted && state.rules >= 4 && enemyResists(e).includes(effect.resisted)) continue;
        if (effect.loseResist) {
          // Chill: stops the attack, takes the resistance away, or both, whichever there is to do.
          const stops = !!effect.noAttack && phase !== 'attack' && !!enemyAttack(e) && !e.noAttack && !e.blocked && !e.dealt;
          const strips = enemyResists(e).includes(effect.loseResist);
          if (stops || strips) out.push([{ op: 'enemy', target, ...(stops ? { noAttack: true } : {}), ...(strips ? { loseResist: effect.loseResist } : {}) }]);
          continue;
        }
        const attacks = phase !== 'attack' && !!enemyAttack(e) && !e.noAttack && !e.blocked && !e.dealt;
        if ((effect.noAttack || effect.attack) && !attacks && !besides) continue;
        const armor = effect.armorPerResistance ? -enemyResists(e).length : fortified && effect.fortifiedArmor ? effect.fortifiedArmor : effect.armor;
        if (effect.armorPerResistance && !armor) continue;
        out.push([{
          op: 'enemy', target,
          ...(effect.noAttack && attacks ? { noAttack: true } : {}), ...(effect.attack ? { attack: effect.attack } : {}), ...(armor ? { armor } : {}),
          ...(effect.loseFort ? { loseFort: true } : {}), ...(effect.loseRes ? { loseRes: true } : {}),
          ...(effect.destroy ? { destroy: true } : {}),
        }]);
      }
      return out;
    }
    case 'enemies': {
      if (!c || (phase === 'damage' && state.rules < 8)) return [];
      const { kind: _k, resisted, ...rest } = effect;
      return [[{ op: 'enemies', ...rest, ...(resisted && state.rules >= 4 ? { resisted } : {}) }]];
    }
    case 'payFor': {
      const out: Op[][] = [];
      for (const color of BASIC_COLORS) {
        const option = effect.options[color];
        if (!option) continue;
        for (const pays of paymentSets(state, p, color)) {
          const paid = fork(state);
          const payOps = pays.map((payment) => ({ op: 'pay', payment }) as Op);
          applyOps(paid, paid.players[p.id], payOps);
          for (const ops of resolutions(paid, paid.players[p.id], option)) out.push([...payOps, ...ops]);
        }
      }
      return out;
    }
    case 'decompose': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.hand.forEach((cardId, handIndex) => {
        const def = CARDS[cardId];
        const action = (def.type ?? 'basic') === 'basic' || def.type === 'advanced';
        if (!action || !def.color || seen.has(cardId)) return;
        seen.add(cardId);
        const colors = effect.others ? BASIC_COLORS.filter((x) => x !== def.color) : [def.color, def.color];
        out.push([{ op: 'throwAway', handIndex }, ...colors.map((color) => ({ op: 'crystal', color }) as Op)]);
      });
      return out;
    }
    case 'dieCrystal': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      state.source.forEach((d, index) => {
        if (d.takenBy !== null || !isBasic(d.color) || seen.has(d.color)) return;
        seen.add(d.color);
        out.push([{ op: 'dieCrystal', index }]);
      });
      return out;
    }
    case 'crystallize':
      if (effect.free) return BASIC_COLORS.map((color) => [{ op: 'crystal', color } as Op]);
      return BASIC_COLORS.flatMap((color) =>
        paymentSets(state, p, color)
          .filter((pays) => pays[0].from !== 'crystal')
          .map((pays) => [...pays.map((payment) => ({ op: 'pay', payment }) as Op), { op: 'crystal', color }] as Op[]),
      );
    case 'setDieForTokens': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      state.source.forEach((d, index) => {
        if (d.takenBy !== null || seen.has(d.color)) return;
        seen.add(d.color);
        for (const color of BASIC_COLORS) out.push([{ op: 'setDie', index, color }]);
        // Rules 5: any colour but gold, as the card says. Black is offered only where black mana can be used.
        if (state.rules >= 5 && (isNight(state) || p.blackAnytime)) out.push([{ op: 'setDie', index, color: 'black' }]);
      });
      return out;
    }
    case 'discardFor': {
      const gains: Op[] =
        phase === null ? [{ op: 'move', n: effect.amount }, { op: 'influence', n: effect.amount }]
        : phase === 'attack' ? [{ op: 'attack', n: effect.amount, kind: 'melee', element: 'physical' }]
        : phase === 'block' ? [{ op: 'block', n: effect.amount, element: 'physical' }]
        : [];
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.hand.forEach((cardId, handIndex) => {
        if (cardId === WOUND || seen.has(cardId)) return;
        seen.add(cardId);
        for (const gain of gains) out.push([{ op: 'discard', handIndex }, gain]);
      });
      return out;
    }
    case 'boost': {
      // Pair with another Action card: its strong effect for free, plus the bonus on its first Move, Influence, Attack or Block.
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.hand.forEach((cardId, handIndex) => {
        const def = CARDS[cardId];
        const action = (def.type ?? 'basic') === 'basic' || def.type === 'advanced';
        if (!action || seen.has(cardId) || def.strong.kind === 'boost') return;
        seen.add(cardId);
        const after = fork(state);
        const ap = after.players[p.id];
        ap.hand.splice(handIndex, 1);
        for (const ops of resolutions(after, ap, cardOf(state, cardId).strong)) {
          const at = ops.findIndex((o) => o.op === 'move' || o.op === 'influence' || o.op === 'attack' || o.op === 'block');
          const boosted = ops.map((o, i) => (i === at ? { ...o, n: (o as { n: number }).n + effect.bonus } : o)) as Op[];
          out.push([{ op: 'playExtra', handIndex }, ...boosted]);
        }
      });
      return out;
    }
    case 'unimplemented': return [];
    case 'passive': return [];
    // ---------------------------------------------------------------- Skills of rules 2
    case 'woundSideways': {
      if (!p.hand.includes(WOUND)) return [];
      const n = effect.value;
      const gains: Op[] =
        phase === null ? [{ op: 'move', n }, { op: 'influence', n }]
        : phase === 'attack' ? [{ op: 'attack', n, kind: 'melee', element: 'physical' }]
        : phase === 'block' ? [{ op: 'block', n, element: 'physical' }]
        : [];
      return gains.map((g) => [{ op: 'playWound' }, g]);
    }
    case 'invocation': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.hand.forEach((cardId, handIndex) => {
        if (seen.has(cardId)) return;
        seen.add(cardId);
        const gains: Op[] = cardId === WOUND
          ? [{ op: 'token', color: 'red' }, { op: 'specialToken', color: 'black' }]
          : [{ op: 'token', color: 'white' }, { op: 'token', color: 'green' }];
        for (const g of gains) out.push([{ op: 'discard', handIndex }, g]);
      });
      return out;
    }
    case 'polarize': {
      // A basic mana becomes its opposite. By day black becomes any basic colour; under night rules gold becomes black.
      const night = isNight(state);
      const out: Op[][] = [];
      const turn = (payment: Payment, from: ManaColor) => {
        if (isBasic(from)) out.push([{ op: 'polarize', payment, to: OPPOSITE[from] }]);
        else if (from === 'black' && !night) for (const to of BASIC_COLORS) out.push([{ op: 'polarize', payment, to }]);
        else if (from === 'gold' && night) out.push([{ op: 'polarize', payment, to: 'black' }]);
      };
      for (const color of BASIC_COLORS) {
        if (p.tokens[color] > 0) turn({ from: 'token', color }, color);
        if (p.crystals[color] > 0) turn({ from: 'crystal', color }, color);
      }
      if (p.goldTokens > 0) turn({ from: 'goldToken', as: 'red' }, 'gold');
      if (p.blackTokens > 0) turn({ from: 'blackToken' }, 'black');
      if (p.stolenDie !== null && !p.stolenUsed) {
        const color = state.source[p.stolenDie].color;
        if (isBasic(color)) turn({ from: 'stolen', index: p.stolenDie, as: color }, color);
      }
      if (diceAllowed(state, p)) {
        const seen = new Set<string>();
        state.source.forEach((d, index) => {
          if (d.takenBy !== null || seen.has(d.color)) return;
          seen.add(d.color);
          if (d.color === 'black') turn({ from: 'blackDie', index }, 'black');
          else turn({ from: 'die', index, as: isBasic(d.color) ? d.color : 'red' }, d.color);
        });
      }
      return out;
    }
    case 'healingRitual': {
      if (phase) return [];
      const wounds = p.hand.filter((x) => x === WOUND).length;
      if (!wounds) return [];
      // One of the Wounds goes to the nearest hero: the player's choice among those equally near.
      const others = state.players.filter((o) => o.id !== p.id);
      const near = Math.min(...others.map((o) => distance(p.q, p.r, o.q, o.r)));
      const targets: (number | null)[] = others.length ? others.filter((o) => distance(p.q, p.r, o.q, o.r) === near).map((o) => o.id) : [null];
      return [2, 1].filter((n) => n <= wounds).flatMap((n) => targets.map((to) => [{ op: 'healingRitual', n, to } as Op]));
    }
    case 'manaExploit': return ([...BASIC_COLORS, 'black'] as const).map((color) => [{ op: 'manaExploit', color } as Op]);
    case 'unitBoost': {
      if (!c || phase === 'damage' || p.unitBoost) return [];
      const ready = p.units.some((u) => !u.spent && u.wounds === 0 && (!c.noUnits || u.bonded));
      return ready ? [[{ op: 'unitBoost', block: effect.block, attack: effect.attack, ranged: effect.ranged }]] : [];
    }
    case 'weather': return phase ? [] : [[{ op: 'weather' }]];
    case 'flight': {
      if (phase || p.interacted || p.actionDone || p.rested) return [];
      const { kind: _k, ...flight } = effect;
      return [[{ op: 'flight', ...flight }]];
    }
    case 'sourceFreeze': return [[{ op: 'sourceFreeze' }]];
    case 'shrug': return c && (phase === 'ranged' || phase === 'block' || (phase === 'damage' && state.rules >= 8)) ? [[{ op: 'shrug', amounts: effect.amounts }]] : [];
    case 'shapeshift': return p.shapeshift ? [] : [[{ op: 'shapeshift' }]];
    case 'vengeance': {
      if (!c || !beforeAttacks(state, c)) return [];
      const out: Op[][] = [];
      for (const target of standing(c)) {
        const e = c.enemies[target];
        if (!enemyAttack(e) || e.noAttack || e.blocked || e.dealt) continue;
        out.push([{ op: 'enemy', target, attack: -1, cumbersome: true }, { op: 'vengeance' }]);
      }
      return out;
    }
    case 'puppet': {
      const out: Op[][] = [];
      if (!c) {
        // Keep the token of an enemy defeated this turn.
        for (const enemy of new Set(p.defeated)) out.push([{ op: 'puppetKeep', enemy }]);
        return out;
      }
      // Or give up a kept token: half its attack as Attack, or half its Armor as Block, rounded up.
      for (const enemy of new Set(p.puppets)) {
        const def = ENEMY[enemy];
        if (phase === 'attack' && def.attack) {
          out.push([{ op: 'puppetUse', enemy }, { op: 'attack', n: Math.ceil(def.attack.value / 2), kind: 'melee', element: def.attack.element }]);
        }
        if (phase === 'block') {
          const fire = def.resistances.includes('fire');
          const ice = def.resistances.includes('ice');
          const element: Element = fire && ice ? 'coldFire' : fire ? 'ice' : ice ? 'fire' : 'physical';
          out.push([{ op: 'puppetUse', enemy }, { op: 'block', n: Math.ceil(def.armor / 2), element }]);
        }
      }
      return out;
    }
    case 'chaos': {
      const skill = p.skills.find((s) => s.id === CHAOS);
      if (!skill) return [];
      const to = CHAOS_WHEEL[(CHAOS_WHEEL.indexOf(skill.chaos ?? 'gold') + 1) % CHAOS_WHEEL.length];
      const gains = to === 'gold' ? Object.values(CHAOS_GAIN) : [CHAOS_GAIN[to]];
      const out = gains.flatMap((g) => resolutions(state, p, g)).map((ops) => [{ op: 'chaos', to } as Op, ...ops]);
      // Left unused last turn, the marker may be turned one step for nothing.
      if (skill.idle) out.push([{ op: 'chaos', to }]);
      return out;
    }
    case 'manaSuppression': return [[{ op: 'manaSuppression' }]];
    case 'cardAttackBonus':
      return c && (phase === 'ranged' || phase === 'attack') && !p.cardAttackBonus ? [[{ op: 'cardAttackBonus', ranged: effect.ranged, melee: effect.melee }]] : [];
    case 'knowPrey': {
      if (!c || (phase === 'damage' && state.rules < 8)) return [];
      const out: Op[][] = [];
      for (const target of standing(c)) {
        const e = c.enemies[target];
        for (const ability of new Set(enemyAbilities(e))) {
          if (ability !== 'summon' && ability !== 'cumbersome') out.push([{ op: 'enemy', target, loseAbility: ability }]);
        }
        if (reachedDef(e).abilities.includes('fortified') && !enemyAbilities(e).includes('fortified') && !e.lostAbilities?.includes('fortified')) {
          out.push([{ op: 'enemy', target, loseAbility: 'fortified' }]);
        }
        for (const resist of enemyResists(e)) out.push([{ op: 'enemy', target, loseResist: resist }]);
        const attack = enemyAttack(e);
        if (attack && !e.noAttack && !e.blocked && !e.dealt && phase !== 'attack') {
          if (attack.element === 'coldFire') out.push([{ op: 'enemy', target, element: 'fire' }], [{ op: 'enemy', target, element: 'ice' }]);
          else if (attack.element !== 'physical') out.push([{ op: 'enemy', target, element: 'physical' }]);
        }
      }
      return out;
    }
    case 'duel': {
      if (!c || phase !== 'block' || c.duel !== null) return [];
      const out: Op[][] = [];
      for (const target of standing(c)) {
        const e = c.enemies[target];
        if (!enemyAttack(e) || e.noAttack || e.blocked) continue;
        out.push([{ op: 'block', n: 1, element: 'physical' }, { op: 'duel', target }]);
      }
      return out;
    }
    // ---------------------------------------------------------------- cards of rules 2
    case 'unitsBoost': return c && phase === 'ranged' && !c.noUnits && !c.unitsNoDamage ? [[{ op: 'unitsBoost', n: effect.amount }]] : [];
    case 'multiply': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.hand.forEach((cardId, handIndex) => {
        const def = CARDS[cardId];
        const action = cardId !== WOUND && ((def.type ?? 'basic') === 'basic' || def.type === 'advanced');
        const inner = effect.strong ? cardOf(state, cardId).strong : cardOf(state, cardId).basic;
        // (Not Magic Talent's Spell from the offer: three Spells deep, the ways to play it run to thousands.)
        if (!action || seen.has(cardId) || inner.kind === 'multiply' || inner.kind === 'boost' || inner.kind === 'offerSpell') return;
        seen.add(cardId);
        const after = fork(state);
        const ap = after.players[p.id];
        ap.hand.splice(handIndex, 1);
        const all = repeated(after, ap, inner, effect.times);
        // One time at a time, so that what the first brings is seen before the next is chosen (Sam, 2026-12-29). Where
        // there is nothing to choose, all of it is done at once.
        if (past.repeats || all.length < 2) for (const ops of all) out.push([{ op: 'throwAway', handIndex }, ...ops]);
        else for (const ops of resolutions(after, ap, inner)) out.push([{ op: 'throwAway', handIndex }, ...ops, { op: 'again', card: cardId, strong: effect.strong, left: effect.times - 1 }]);
      });
      return out;
    }
    case 'offerSpell': {
      // Discard a card to cast a Spell of its colour straight from the offer; the Spell is paid for as usual and stays there.
      const out: Op[][] = [];
      const seenCard = new Set<string>();
      p.hand.forEach((cardId, handIndex) => {
        const color = CARDS[cardId].color;
        if (!color || seenCard.has(cardId)) return;
        seenCard.add(cardId);
        const after = fork(state);
        const ap = after.players[p.id];
        ap.discard.push(...ap.hand.splice(handIndex, 1));
        for (const spellId of new Set(state.offers.spells)) {
          const spell = cardOf(state, spellId);
          if (spell.color !== color) continue;
          for (const pays of paymentSets(after, ap, color)) {
            const paid = fork(after);
            const pp = paid.players[p.id];
            const payOps = pays.map((payment) => ({ op: 'pay', payment }) as Op);
            applyOps(paid, pp, payOps);
            for (const ops of resolutions(paid, pp, spell.basic)) out.push([{ op: 'discard', handIndex }, { op: 'using', kind: 'spell', id: spellId }, ...payOps, ...ops]);
            for (const black of blackPayments(paid, pp)) {
              const dark = fork(paid);
              applyOps(dark, dark.players[p.id], [{ op: 'pay', payment: black }]);
              for (const ops of resolutions(dark, dark.players[p.id], spell.strong)) {
                out.push([{ op: 'discard', handIndex }, { op: 'using', kind: 'spell', id: spellId, strong: true }, ...payOps, { op: 'pay', payment: black }, ...ops]);
              }
            }
          }
        }
      });
      return out;
    }
    case 'gainFromOffer': {
      const offer = state.offers[effect.which];
      const out: Op[][] = [];
      const take = (index: number): Op => ({ op: 'takeOffer', which: effect.which, index, to: effect.to });
      if (effect.cost === 'mana') {
        offer.forEach((id, index) => {
          for (const pays of paymentSets(state, p, CARDS[id].color!)) out.push([...pays.map((payment) => ({ op: 'pay', payment }) as Op), take(index)]);
        });
        return out;
      }
      const seen = new Set<string>();
      p.hand.forEach((cardId, handIndex) => {
        const def = CARDS[cardId];
        const action = cardId !== WOUND && ((def.type ?? 'basic') === 'basic' || def.type === 'advanced');
        if (!action || !def.color || seen.has(cardId)) return;
        seen.add(cardId);
        offer.forEach((id, index) => {
          if (CARDS[id].color !== def.color) return;
          out.push([{ op: 'throwAway', handIndex }, take(index), ...(effect.crystal ? [{ op: 'crystal', color: def.color } as Op] : [])]);
        });
      });
      return out;
    }
    case 'spaceBending': return phase || p.interacted || p.actionDone || p.rested || p.spaceBending ? [] : [[{ op: 'spaceBending' }]];
    case 'timeBending': return p.timeBending ? [] : [[{ op: 'timeBending' }]];
    case 'wingsOfNight': {
      if (!c || !beforeAttacks(state, c)) return [];
      const attackers = standing(c).filter((i) => enemyAttack(c.enemies[i]) && !c.enemies[i].noAttack && !c.enemies[i].blocked && !c.enemies[i].dealt);
      // One enemy is stopped as the Spell is played. More can follow while the fight lasts, for 1 Move, then 2, and so on.
      if (state.rules >= 4) return c.wings ? [] : attackers.map((target) => [{ op: 'enemy', target, noAttack: true }, { op: 'wings' }]);
      const out: Op[][] = [];
      // (Before rules 4 every enemy was chosen at once, and paid for with the Move left from before the fight.)
      for (const targets of subsets(attackers)) {
        const cost = (targets.length * (targets.length - 1)) / 2;
        if (cost > c.moveLeft) continue;
        out.push([...targets.map((target) => ({ op: 'enemy', target, noAttack: true }) as Op), ...(cost ? [{ op: 'combatMove', n: cost } as Op] : [])]);
      }
      return out;
    }
    case 'enemiesNoAttack': {
      if (!c || !beforeAttacks(state, c)) return [];
      const attackers = standing(c).filter((i) => enemyAttack(c.enemies[i]) && !c.enemies[i].noAttack && !c.enemies[i].blocked && !c.enemies[i].dealt);
      return subsets(attackers).filter((t) => t.length <= effect.max).map((t) => t.map((target) => ({ op: 'enemy', target, noAttack: true }) as Op));
    }
    case 'offerUnitAbility': {
      if (c?.noUnits) return [];
      const out: Op[][] = [];
      for (const id of new Set(state.offers.units)) {
        for (const ability of unitAbilitiesOf(state, id) ?? []) {
          const payments = ability.black ? blackPayments(state, p).map((x) => [x]) : ability.mana ? paymentSets(state, p, ability.mana) : [[]];
          for (const pays of payments) {
            const paid = fork(state);
            const pp = paid.players[p.id];
            const payOps = pays.map((payment) => ({ op: 'pay', payment }) as Op);
            applyOps(paid, pp, payOps);
            for (const ops of resolutions(paid, pp, ability.effect)) {
              if (ops.length) out.push([{ op: 'using', kind: 'unit', id }, ...payOps, ...ops]);
            }
          }
        }
      }
      return out;
    }
    case 'freeRecruit': {
      const out: Op[][] = [];
      const seen = new Set<string>();
      state.offers.units.forEach((id, index) => {
        if (seen.has(id)) return;
        seen.add(id);
        if (commandFree(p)) out.push([{ op: 'recruitFree', index }]);
        if (bondsFree(p)) out.push([{ op: 'recruitFree', index, bonds: true }]);
        if (!commandFree(p) && !bondsFree(p)) {
          // Units that are alike in every way are one choice of whom to send away.
          const alike = new Set<string>();
          p.units.forEach((u, disband) => {
            const sig = `${u.id} ${u.spent} ${u.wounds} ${u.banner ?? ''}`;
            if (u.bonded || alike.has(sig)) return;
            alike.add(sig);
            out.push([{ op: 'recruitFree', index, disband }]);
          });
        }
      });
      return out;
    }
    case 'meditation': {
      const bonus: Op = { op: 'handBonus', n: 2 };
      const places = ['top', 'bottom'] as const;
      if (!effect.choose) {
        return p.discard.length ? places.map((where) => [{ op: 'undiscardRandom', n: 2, where }, bonus]) : [[bonus]];
      }
      // Chosen cards: any two (or the only one there is). Before rules 4 Wounds could not be chosen.
      const cards = [...new Set(p.discard.filter((id) => state.rules >= 4 || id !== WOUND))].sort();
      const count = (id: string) => p.discard.filter((x) => x === id).length;
      const picks: string[][] = [];
      cards.forEach((a, i) => cards.slice(i).forEach((b) => { if (a !== b || count(a) > 1) picks.push([a, b]); }));
      if (!picks.length) cards.forEach((a) => picks.push([a]));
      if (!picks.length) return [[bonus]];
      return picks.flatMap((pick) => places.map((where) => [...pick.map((card) => ({ op: 'undiscard', card, where }) as Op), bonus]));
    }
    // ---------------------------------------------------------------- rules 4
    case 'meltdown': return state.players.length > 1 ? [[{ op: 'meltdown' }]] : [];
    case 'radiance': return BASIC_COLORS.map((color) => [{ op: 'radiance', color } as Op]);
    case 'manaClaim': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      state.source.forEach((d, index) => {
        if (d.takenBy !== null || !isBasic(d.color) || seen.has(d.color)) return;
        seen.add(d.color);
        for (const burst of [true, false]) out.push([{ op: 'manaClaim', index, burst, curse: effect.curse }]);
      });
      return out;
    }
    case 'mindRead': return state.mindRead ? [] : BASIC_COLORS.map((color) => [{ op: 'mindRead', color, steal: effect.steal } as Op]);
    case 'energyFlow': {
      // (Healing has no place in a fight.)
      if (effect.heal && phase) return [];
      // For each other hero: nothing, or one of their ready Units of a low enough level.
      let drains: Op[][] = [[]];
      for (const other of state.players) {
        if (other.id === p.id) continue;
        const seen = new Set<string>();
        const picks: Op[][] = [[]];
        other.units.forEach((u, unit) => {
          if (u.spent || UNIT[u.id].level > effect.maxLevel || seen.has(u.id)) return;
          seen.add(u.id);
          picks.push([{ op: 'spendUnit', player: other.id, unit }]);
        });
        drains = drains.flatMap((sofar) => picks.map((pick) => [...sofar, ...pick]));
      }
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.units.forEach((u, unit) => {
        const sig = `${u.id} ${effect.heal ? u.wounds : ''}`;
        if (!u.spent || seen.has(sig)) return;
        seen.add(sig);
        const mine: Op[] = [{ op: 'readyUnit', unit }, ...Array.from({ length: effect.heal ? u.wounds : 0 }, () => ({ op: 'healUnit', unit }) as Op)];
        for (const drain of drains) out.push([...mine, ...drain]);
      });
      return out;
    }
    case 'banner': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.units.forEach((u, unit) => {
        const sig = `${u.id} ${u.banner ?? ''}`;
        if (seen.has(sig)) return;
        seen.add(sig);
        out.push([{ op: 'banner', unit, card: effect.card }]);
      });
      return out;
    }
    case 'gloryAll': return p.units.length ? [[{ op: 'gloryAll' }]] : [];
    case 'shedWounds': return [[{ op: 'shedWounds' }]];
    case 'readyAll': {
      if (phase) return [];
      const ops = p.units.map((u, unit) => (u.spent ? ({ op: 'readyUnit', unit } as Op) : null)).filter((o): o is Op => o !== null);
      return ops.length ? [ops] : [];
    }
    case 'swordDiscard': {
      if (phase !== 'attack') return [];
      const fame: Op = { op: 'famePerEnemy' };
      // Cards played sideways give the Attack, one by one (Sam, 2026-12-29); before, they were all named and discarded here.
      if (!past.all) return [[{ op: 'swordSide', n: effect.amount }, fame]];
      const cards = p.hand.map((cardId, i) => (cardId === WOUND ? -1 : i)).filter((i) => i >= 0);
      const seen = new Set<string>();
      const out: Op[][] = [[fame]];
      for (const idx of subsets(cards)) {
        const sig = idx.map((i) => p.hand[i]).sort().join();
        if (seen.has(sig)) continue;
        seen.add(sig);
        // Highest first, so that each index still points at its card when its turn comes.
        const discards = [...idx].sort((a, b) => b - a).map((handIndex) => ({ op: 'discard', handIndex }) as Op);
        out.push([...discards, { op: 'attack', n: effect.amount * idx.length, kind: 'melee', element: 'physical' }, fame]);
      }
      return out;
    }
    case 'swordStrong': return phase === 'attack' ? [[{ op: 'justice' }, { op: 'famePerEnemy' }]] : [];
    // ---------------------------------------------------------------- second clauses, whole since rules 3
    case 'tempo': return [[{ op: 'tempo', card: effect.card, where: effect.where }]];
    case 'crystalsReturn': return p.crystalsReturn ? [] : [[{ op: 'crystalsReturn' }]];
    case 'agility': {
      const mark: Op = { op: 'agility', ranged: effect.ranged };
      if (!phase) return [[{ op: 'move', n: effect.amount }, mark]];
      // Played in a fight, its own Move becomes the phase's Attack at once: Attack one for one, Ranged Attack (strong)
      // two for one.
      if (phase === 'attack' || (phase === 'ranged' && effect.ranged)) return [[...agilityOps(phase, effect.ranged || !!p.agility?.ranged, effect.amount), mark]];
      // Otherwise it is Move like any other: for a Cumbersome enemy, or for Wings of Night.
      return resolutions(state, p, { kind: 'move', amount: effect.amount }).map((ops) => [...ops, mark]);
    }
    case 'lakes':
      return phase ? [] : paymentSets(state, p, effect.color).map((pays) => [{ op: 'terrain', set: { lake: effect.cost } } as Op, ...pays.map((payment) => ({ op: 'pay', payment }) as Op)]);
    case 'diplomacy':
      if (!phase) return effect.elements.map((element) => [{ op: 'influence', n: effect.amount }, { op: 'diplomacy', element }]);
      // (Played in the Block phase it holds for the Influence that follows as well: Sam, 2026-12-31.)
      return phase === 'block' ? effect.elements.map((element) => [{ op: 'block', n: effect.amount, element }, ...(past.all ? [] : [{ op: 'diplomacy', element } as Op])]) : [];
    case 'manaStorm': return [[{ op: 'manaStorm' }]];
    case 'learning': return phase ? [[]] : p.learning ? [] : [[{ op: 'learning', cost: effect.cost, to: effect.to }]];
    case 'ambush': return [[{ op: 'ambush', attack: effect.attack, block: effect.block }]];
    case 'readyLevels': {
      if (phase) return [];
      const budget = effect.forest && state.hexes[key(p.q, p.r)].terrain === 'forest' ? effect.forest : effect.levels;
      const spent = p.units.map((u, unit) => ({ unit, id: u.id, level: UNIT[u.id].level })).filter((u) => p.units[u.unit].spent);
      const within = subsets(spent).filter((set) => set.reduce((n, u) => n + u.level, 0) <= budget);
      // Only the fullest choices: readying one Unit more never hurts.
      const fullest = within.filter((set) => !within.some((other) => other.length > set.length && set.every((u) => other.includes(u))));
      const seen = new Set<string>();
      const out: Op[][] = [];
      for (const set of fullest) {
        const sig = set.map((u) => u.id).sort().join();
        if (!seen.has(sig)) seen.add(sig), out.push(set.map((u) => ({ op: 'readyUnit', unit: u.unit }) as Op));
      }
      return out.length ? out : [[]];
    }
    case 'endless': return [[{ op: 'endless', color: effect.color }]];
    case 'horn': {
      if (phase !== 'ranged' && phase !== 'attack') return [];
      const out: Op[][] = [];
      for (let k = 0; k <= effect.extra; k++) {
        out.push([{ op: 'attack', n: effect.amount + k, kind: 'siege', element: 'physical' }, ...(k ? [{ op: 'rollWounds', n: k } as Op] : [])]);
      }
      return out;
    }
    case 'daySight': return [[{ op: 'daySight' }]];
    case 'blackAnytime': return [[{ op: 'blackAnytime' }]];
    case 'attacksBecome': {
      if (!c || phase === 'damage' || phase === 'block') return [];
      return (effect.what === 'coldFire' ? c.allColdFire : c.allSiege) ? [] : [[{ op: 'attacksBecome', what: effect.what }]];
    }
    case 'howl': return [[{ op: 'howl' }]];
    case 'flipSelf': return [[{ op: 'flip', skill: effect.skill }]];
    case 'ignoreReputation': return phase || p.ignoreReputation ? [] : [[{ op: 'flip', skill: effect.skill }, { op: 'ignoreReputation' }]];
    case 'beguile': {
      const site = state.hexes[key(p.q, p.r)].site;
      const n = site === 'glade' ? 4 : site === 'keep' || site === 'mageTower' || site === 'city' ? 2 : 3;
      return resolutions(state, p, { kind: 'influence', amount: n });
    }
    case 'forked': {
      if (!c || (phase !== 'ranged' && phase !== 'attack')) return [];
      // A Ranged Cold Fire Attack 1 on each enemy chosen: it lands where a ranged attack can reach and Cold Fire is not resisted.
      const open = standing(c).filter((i) => {
        const e = c.enemies[i];
        const resisted = enemyResists(e).includes('fire') && enemyResists(e).includes('ice');
        return !resisted && (phase === 'attack' || fortLayers(c, e) === 0) && enemyArmor(e) > 1;
      });
      const size = Math.min(effect.max, open.length);
      return subsets(open).filter((set) => set.length === size).map((set) => set.map((target) => ({ op: 'enemy', target, armor: -1, strike: true }) as Op));
    }
    case 'choice':
      // Every option the rules allow is offered, even one that would do nothing now (G52): a Heal with nothing to heal
      // stays a choice outside combat (Tranquility: heal, or draw), and is simply spent.
      return effect.options.flatMap((o) => {
        const ways = resolutions(state, p, o);
        if (!ways.length && o.kind === 'heal' && !phase) return [[{ op: 'heal', n: o.amount } as Op]];
        return ways;
      });
    case 'all':
      // Later parts are resolved as if the earlier ones had already happened.
      return effect.effects.reduce<Op[][]>(
        (acc, e) => acc.flatMap((prefix) => {
          if (prefix.length === 0) return resolutions(state, p, e);
          const mid = fork(state);
          applyOps(mid, mid.players[p.id], prefix, true);
          return resolutions(mid, mid.players[p.id], e).map((r) => [...prefix, ...r]);
        }),
        [[]],
      );
  }
}

// ---------------------------------------------------------------- applying resolved steps

/** Whether a card is an Action card or a Spell: what Mind Read can take from a hand. */
const actionOrSpell = (id: string): boolean => id !== WOUND && (CARDS[id].type ?? 'basic') !== 'artifact';
/** Whether a card is an Action card, basic or advanced: what Mind Steal can keep. */
const actionCard = (id: string): boolean => id !== WOUND && ['basic', 'advanced'].includes(CARDS[id].type ?? 'basic');

/** The cards a hero could give up to a Mind Read of this colour, one of each kind. */
export function mindReadCards(p: Player, color: BasicColor): string[] {
  return [...new Set(p.hand.filter((id) => actionOrSpell(id) && CARDS[id].color === color))];
}

/** The Action cards a Mind Steal could keep: indices into what was given up, one of each. */
export function mindStealPicks(state: GameState): number[] {
  const m = state.mindRead;
  if (!m?.steal) return [];
  const seen = new Set<string>();
  return m.discarded.flatMap((d, i) => {
    const sig = `${d.player} ${d.card}`;
    if (!actionCard(d.card) || seen.has(sig)) return [];
    seen.add(sig);
    return [i];
  });
}

/** One hero gives up a card to Mind Read. */
export function mindReadYield(state: GameState, victim: Player, card: string): void {
  victim.hand.splice(victim.hand.indexOf(card), 1);
  victim.discard.push(card);
  state.mindRead!.discarded.push({ player: victim.id, card });
}

/** Mind Read is over once everyone has answered and, for Mind Steal, there is nothing left to take. */
export function mindReadSettle(state: GameState): void {
  const m = state.mindRead;
  if (m && !m.queue.length && !mindStealPicks(state).length) state.mindRead = null;
}

/** A Wound for using mana: whose Skill or Spell asks it, and the colour of the mana. */
export interface Toll { by: 'exploit' | 'curse'; owner: number; color: ManaColor }
/**
 * Why heroes took Wounds other than in a fight, for the screen to say: a rival's Mana Exploit or Mana Curse (`Toll`);
 * what was played says so itself, or a die it rolled does; another hero's Mana Radiance, Mana Meltdown or Healing
 * Ritual (`owner`); Forced Withdrawal.
 */
export type WoundCause = Toll | { by: 'effect' | 'die' | 'withdrawal' } | { by: 'radiance'; owner: number; color: BasicColor } | { by: 'meltdown' | 'ritual'; owner: number };
export interface WoundNote { player: number; cause: WoundCause }
/** Where the Wounds of the action being tried are noted (`woundsOf` in engine.ts). Nothing of it is in the game. */
let noting: WoundNote[] | null = null;
export const noteWound = (player: number, cause: WoundCause): void => { noting?.push({ player, cause }); };
export function notingWounds(run: () => void): WoundNote[] {
  const outer = noting;
  const out: WoundNote[] = noting = [];
  try { run(); } finally { noting = outer; }
  return out;
}

/** The colour of the mana itself, whatever it is used as. */
export const manaOf = (state: GameState, pay: Payment): ManaColor =>
  pay.from === 'token' || pay.from === 'crystal' ? pay.color
  : pay.from === 'die' || pay.from === 'stolen' ? state.source[pay.index].color
  : pay.from === 'goldToken' ? 'gold' : 'black';

/**
 * What using mana of this colour now costs a hero in Wounds. Mana Exploit: one for the first use of each colour other
 * than the one its owner named. Mana Curse: one, once a turn, for the cursed colour. `had` are colours used in the same
 * action before it.
 */
export function manaTolls(state: GameState, p: Player, used: ManaColor, had: readonly ManaColor[] = []): Toll[] {
  if (had.includes(used)) return [];
  const out: Toll[] = [];
  const exploit = state.center.exploit;
  if (exploit && exploit.owner !== p.id && used !== exploit.color && !exploit.hit[p.id]?.includes(used)) out.push({ by: 'exploit', owner: exploit.owner, color: used });
  const curse = (state.curses ?? []).find((c) => c.owner !== p.id && c.color === used);
  if (curse && !p.curseHits.includes(curse.color)) out.push({ by: 'curse', owner: curse.owner, color: used });
  return out;
}
/** The same for several payments made one after another. */
export function tollsOf(state: GameState, p: Player, pays: readonly Payment[]): Toll[] {
  const had: ManaColor[] = [];
  return pays.flatMap((pay) => { const used = manaOf(state, pay); const out = manaTolls(state, p, used, had); had.push(used); return out; });
}

function takeWound(state: GameState, p: Player, preview: boolean, cause: WoundCause): void {
  if (!preview) noteWound(p.id, cause);
  p.hand.push(WOUND);
  p.woundsThisTurn++;
  const c = state.combat;
  if (!c) return;
  c.woundsTaken++;
  if (!c.knockedOut && c.woundsTaken >= p.handLimit) {
    c.knockedOut = true;
    dropNonWounds(p);
  }
}

export const dropNonWounds = (p: Player): void => {
  p.discard.push(...p.hand.filter((cardId) => cardId !== WOUND));
  p.hand = p.hand.filter((cardId) => cardId === WOUND);
};

/**
 * Carry out resolved steps. `preview` is used while listing options: random steps are skipped so
 * that looking at what is possible never consumes the game's random numbers.
 */
export function applyOps(state: GameState, p: Player, ops: Op[], preview = false): void {
  const c = state.combat;
  for (const o of ops) {
    switch (o.op) {
      case 'pay': {
        const pay = o.payment;
        // The colour of the mana itself, and the basic colour it is used as (none for black).
        const used = manaOf(state, pay);
        const as: BasicColor | null = 'as' in pay ? pay.as : 'color' in pay ? pay.color : null;
        const owes = as !== null && taxed(state, p);
        spend(state, p, pay);
        // Mana Suppression: the first basic mana of the turn is followed by a second, left on the Skill.
        if (owes) p.taxState = 1;
        else if (as !== null && p.taxState === 1) {
          p.taxState = 2;
          state.center.suppression?.tokens.push(as);
        }
        for (const toll of manaTolls(state, p, used)) {
          if (toll.by === 'exploit') (state.center.exploit!.hit[p.id] ??= []).push(used);
          else p.curseHits.push(used as BasicColor);
          takeWound(state, p, preview, toll);
        }
        break;
      }
      case 'move': p.movePoints += o.n; break;
      case 'influence': p.influencePoints += o.n; break;
      case 'draw': if (!preview) drawFor(state, p, o.n); break;
      case 'reputation': changeReputation(p, o.n); break;
      case 'fame': p.fame += o.n; break;
      case 'token': p.tokens[o.color]++; break;
      case 'specialToken': if (o.color === 'gold') p.goldTokens++; else p.blackTokens++; break;
      case 'crystal':
        // A fourth crystal of a colour becomes a token instead.
        if (p.crystals[o.color] < MAX_CRYSTALS) p.crystals[o.color]++;
        else p.tokens[o.color]++;
        break;
      case 'extraDie': p.extraDice++; break;
      case 'setDie': {
        const die = state.source[o.index];
        die.color = o.color;
        die.takenBy = p.id;
        die.noReroll = true;
        if (o.color === 'black') p.blackTokens += 2;
        else p.tokens[o.color] += 2;
        break;
      }
      case 'dieCrystal': {
        const die = state.source[o.index];
        if (isBasic(die.color)) applyOps(state, p, [{ op: 'crystal', color: die.color }]);
        if (!preview) rollDie(die, new Rng(state));
        break;
      }
      case 'heal': {
        // Healing is one pool, spent on Wounds in hand (1 each) or on Units (their level each) as the hero likes. With no
        // wounded Unit there is nothing to choose, and Wounds in hand are healed at once; with one, every point is
        // kept for the hero to spend (healWound, healUnit).
        let points = o.n;
        const choose = p.units.some((u) => u.wounds > 0);
        while (!choose && points > 0 && p.hand.includes(WOUND)) {
          p.hand.splice(p.hand.indexOf(WOUND), 1);
          points--;
        }
        const healed = o.n - points;
        p.healPoints += points;
        // Golden Grail: Fame for each point spent (now, or later on a Unit); or a card for each Wound healed from hand.
        if (o.fame) {
          p.fame += healed;
          p.healFame += points;
        }
        if (p.healDraw && !preview) drawFor(state, p, healed);
        break;
      }
      case 'healDraw': p.healDraw = true; break;
      case 'tempo': p.tempo.push({ card: o.card, where: o.where }); break;
      case 'crystalsReturn': p.crystalsReturn = true; break;
      case 'agility': p.agility = { ranged: o.ranged || !!p.agility?.ranged }; break;
      case 'moveInCombat': c!.moveLeft += o.n; break;
      case 'diplomacy': p.diplomacy = o.element; break;
      case 'manaStorm':
        // Every die still in the Source is rolled again; three more may be used, gold and black as any colour.
        if (!preview) { const rng = new Rng(state); for (const d of state.source) if (d.takenBy === null) rollDie(d, rng); }
        p.extraDice += 3;
        p.stormDice = true;
        break;
      case 'learning': p.learning = { cost: o.cost, to: o.to }; break;
      case 'ambush': p.ambush = { attack: o.attack, block: o.block }; break;
      case 'endless': if (!p.endless.includes(o.color)) p.endless.push(o.color); break;
      case 'rollWounds': {
        if (preview) break;
        const rng = new Rng(state);
        for (let k = 0; k < o.n; k++) { const roll = rng.pick(DIE_FACES); if (roll === 'black' || roll === 'red') takeWound(state, p, preview, { by: 'die' }); }
        break;
      }
      case 'daySight': p.daySight = true; break;
      case 'blackAnytime': p.blackAnytime = true; break;
      case 'attacksBecome': if (o.what === 'coldFire') c!.allColdFire = true; else c!.allSiege = true; break;
      case 'howl': state.center.howl = p.id; break;
      case 'flip': { const k = p.skills.find((x) => x.id === o.skill); if (k) k.flipped = true; break; }
      case 'unflip': {
        const k = p.skills.find((x) => x.id === o.skill);
        if (k) k.flipped = false;
        // Shamanic Ritual: turning it back is the turn's action.
        if (o.action) { p.actionDone = true; p.movePoints = p.influencePoints = 0; }
        break;
      }
      case 'ignoreReputation': p.ignoreReputation = true; break;
      case 'healUnit': p.units[o.unit].wounds--; break;
      case 'readyUnit': p.units[o.unit].spent = false; break;
      case 'wound': takeWound(state, p, preview, { by: 'effect' }); break;
      case 'rollWound': {
        if (preview) break;
        const roll = new Rng(state).pick(DIE_FACES);
        if (roll === 'black' || roll === 'red') takeWound(state, p, preview, { by: 'die' });
        break;
      }
      case 'rollCrystals': if (!preview) rollCrystals(state, p, o.n, new Rng(state)); break;
      case 'woundDraw':
        p.hand.splice(p.hand.indexOf(WOUND), 1);
        p.discard.push(WOUND);
        if (!preview) drawFor(state, p, 1);
        break;
      case 'discard': {
        const [card] = p.hand.splice(o.handIndex, 1);
        p.discard.push(card);
        // (A Skill's discard counts as the card a hero must play or discard each turn.)
        if (state.rules >= 8) p.cardsUsed++;
        break;
      }
      case 'throwAway': p.hand.splice(o.handIndex, 1); break;
      case 'again': p.again = { card: o.card, strong: o.strong, left: o.left }; break;
      case 'swordSide': p.swordSide = o.n; break;
      case 'playExtra': p.playArea.push(...p.hand.splice(o.handIndex, 1)); break;
      case 'terrain':
        Object.assign(p.terrain.set, o.set ?? {});
        if (o.reduce) p.terrain.reduce.push(o.reduce);
        break;
      case 'unitsResistAll': p.unitsResistAll = true; break;
      case 'goldAnytime': p.goldAnytime = true; break;
      case 'moveBonus': p.moveBonus = { persistent: o.persistent }; break;
      case 'harvest': p.harvest = o.charges; break;
      case 'recruitDiscount': p.recruitDiscount = { amount: o.amount, reputation: o.reputation }; break;
      case 'noRecruit': p.noRecruit = true; break;
      case 'terrainOnce': p.terrain.once = { by: o.by, min: o.min }; break;
      case 'recruitBonus':
        p.recruitFame += o.fame;
        p.recruitReputation += o.reputation;
        break;
      case 'sideways': {
        const { op: _op, ...boost } = o;
        p.sidewaysBoost = boost;
        break;
      }
      case 'courtesy':
        p.courtesyFame++;
        if (o.reputation) p.courtesyReputation++;
        break;
      case 'attack': c!.points[o.kind][o.element] += o.n; break;
      case 'block': c!.points.block[o.element] += o.n; break;
      case 'featureBlock': c!.featureBlock = true; break;
      case 'blockFlag':
        if (o.ignoreSwift) c!.blockIgnoresSwift = true;
        c!.blockFireAttack += o.fireAttack ?? 0;
        // What a resistant enemy would shrug off is weighed when the block lands on one.
        if (o.resisted) {
          if (o.armor || o.destroy) c!.blockExtras.push({ ...(o.armor ? { armor: o.armor } : {}), ...(o.destroy ? { destroy: true } : {}), resisted: o.resisted });
          break;
        }
        if (o.destroy) c!.blockDestroys = true;
        c!.blockArmor += o.armor ?? 0;
        break;
      case 'enemy': {
        const e = c!.enemies[o.target];
        if (o.loseAbility) (e.lostAbilities ??= []).push(o.loseAbility);
        if (o.loseResist) (e.lostResists ??= []).push(o.loseResist);
        if (o.element) e.element = o.element;
        if (o.cumbersome) e.extraAbilities.push('cumbersome');
        if (o.noAttack) e.noAttack = true;
        if (o.loseFort) e.loseFort = true;
        if (o.loseRes) e.loseRes = true;
        if (o.destroy) e.defeated = true;
        e.armorMod += o.armor ?? 0;
        e.attackBonus += o.attack ?? 0;
        break;
      }
      // ---------------------------------------------------------------- rules 2
      case 'using': break;
      case 'playWound':
        p.hand.splice(p.hand.indexOf(WOUND), 1);
        p.playArea.push(WOUND);
        p.cardsUsed++;
        break;
      case 'polarize':
        spend(state, p, o.payment);
        if (o.to === 'gold') p.goldTokens++;
        else if (o.to === 'black') p.blackTokens++;
        else p.tokens[o.to]++;
        break;
      case 'healingRitual':
        for (let k = 0; k < o.n; k++) p.hand.splice(p.hand.indexOf(WOUND), 1);
        if (o.to !== null) {
          state.players[o.to].hand.push(WOUND);
          if (!preview) noteWound(o.to, { by: 'ritual', owner: p.id });
        }
        break;
      case 'manaExploit':
        if (o.color === 'black') p.blackTokens++;
        else p.tokens[o.color]++;
        state.center.exploit = { owner: p.id, color: o.color, hit: {} };
        break;
      case 'unitBoost': p.unitBoost = { block: o.block, attack: o.attack, ranged: o.ranged }; break;
      case 'weather': state.center.weather = p.id; break;
      case 'flight': {
        const { op: _op, ...flight } = o;
        p.flight = flight;
        break;
      }
      case 'sourceFreeze': state.center.freeze = p.id; break;
      case 'shrug': c!.shrugs.push(o.amounts); break;
      case 'shapeshift': p.shapeshift = true; break;
      case 'shifted': p.shapeshift = false; break;
      case 'vengeance': state.center.vengeance = p.id; break;
      case 'puppetKeep': {
        p.defeated.splice(p.defeated.indexOf(o.enemy), 1);
        const pile = state.enemyPiles[ENEMY[o.enemy].group].discard;
        if (pile.includes(o.enemy)) pile.splice(pile.lastIndexOf(o.enemy), 1);
        p.puppets.push(o.enemy);
        break;
      }
      case 'puppetUse':
        p.puppets.splice(p.puppets.indexOf(o.enemy), 1);
        state.enemyPiles[ENEMY[o.enemy].group].discard.push(o.enemy);
        break;
      case 'chaos': {
        const skill = p.skills.find((s) => s.id === CHAOS);
        if (skill) skill.chaos = o.to;
        break;
      }
      case 'manaSuppression': state.center.suppression = { owner: p.id, tokens: [] }; break;
      case 'cardAttackBonus': p.cardAttackBonus = { ranged: o.ranged, melee: o.melee }; break;
      case 'duel': c!.duel = o.target; break;
      case 'unitsBoost':
        c!.unitBonus += o.n;
        c!.unitsNoDamage = true;
        break;
      case 'takeOffer': {
        const id = takeFromOffer(state, o.which, o.index);
        (o.to === 'hand' ? p.hand : p.discard).push(id);
        break;
      }
      case 'spaceBending': p.spaceBending = true; break;
      case 'timeBending': {
        p.timeBending = true;
        // The Spell itself is set aside until the Round ends; cast from the offer, Magic Talent is, in its place (rules 7).
        const lent = state.rules >= 7 && p.playArea[p.playArea.length - 1] === 'magic-talent';
        const at = lent ? p.playArea.length - 1 : p.playArea.lastIndexOf('space-bending');
        if (at >= 0) p.setAside.push(...p.playArea.splice(at, 1));
        break;
      }
      case 'combatMove': c!.moveLeft -= o.n; break;
      case 'recruitFree': {
        const [id] = state.offers.units.splice(o.index, 1);
        if (o.disband !== undefined) removeUnit(p, o.disband);
        p.units.push({ id, spent: false, wounds: 0, damaged: false, ...(o.bonds ? { bonded: true } : {}) });
        break;
      }
      case 'undiscard': {
        const at = p.discard.indexOf(o.card);
        if (at < 0) break;
        p.discard.splice(at, 1);
        if (o.where === 'top') p.deck.push(o.card); else p.deck.unshift(o.card);
        break;
      }
      case 'undiscardRandom': {
        if (preview) break;
        const rng = new Rng(state);
        for (let k = 0; k < o.n && p.discard.length; k++) {
          const [card] = p.discard.splice(rng.int(p.discard.length), 1);
          if (o.where === 'top') p.deck.push(card); else p.deck.unshift(card);
        }
        break;
      }
      case 'handBonus': p.handBonus += o.n; break;
      case 'banner': {
        const u = p.units[o.unit];
        const at = p.playArea.lastIndexOf(o.card);
        if (at >= 0) p.playArea.splice(at, 1);
        if (u.banner) p.discard.push(u.banner);
        u.banner = o.card;
        u.bannerUsed = false;
        break;
      }
      case 'bannerFlip': p.units[o.unit].bannerUsed = true; break;
      case 'gloryAll': p.gloryAll = true; break;
      case 'shedWounds': p.shedWounds = true; break;
      case 'famePerEnemy': p.famePerEnemy++; break;
      case 'justice':
        c!.doublePhysical = true;
        for (const i of standing(c!)) (c!.enemies[i].lostResists ??= []).push('physical');
        break;
      case 'enemies':
        if (o.ignoreSiteFort) c!.ignoreSiteFort = true;
        for (const i of standing(c!)) {
          const e = c!.enemies[i];
          if (o.resisted && enemyResists(e).includes(o.resisted)) continue;
          e.armorMod += (o.fortifiedArmor && fortLayers(c!, e) > 0 ? o.fortifiedArmor : o.armor) ?? 0;
          if (o.loseFort) e.loseFort = true;
          if (o.loseRes) e.loseRes = true;
        }
        break;
      // ---------------------------------------------------------------- rules 4
      case 'wings': c!.wings = 1; break;
      case 'meltdown': {
        if (preview) break;
        const rng = new Rng(state);
        const lost: BasicColor[] = [];
        for (const other of state.players) {
          if (other.id === p.id) continue;
          const held = BASIC_COLORS.flatMap((color) => Array<BasicColor>(other.crystals[color]).fill(color));
          // A hero with no crystal to lose takes a Wound instead.
          if (!held.length) { other.hand.push(WOUND); noteWound(other.id, { by: 'meltdown', owner: p.id }); continue; }
          const color = rng.pick(held);
          other.crystals[color]--;
          lost.push(color);
        }
        // One of the crystals lost may be kept: its colour is a choice when more than one was lost.
        const colors = BASIC_COLORS.filter((color) => lost.includes(color));
        if (colors.length === 1) applyOps(state, p, [{ op: 'crystal', color: colors[0] }]);
        else if (colors.length) {
          p.crystalChoices.push(colors);
          p.pendingCrystals++;
        }
        break;
      }
      case 'radiance':
        for (const other of state.players) {
          for (let k = other.crystals[o.color]; k > 0; k--) {
            const cause: WoundCause = { by: 'radiance', owner: p.id, color: o.color };
            if (other.id === p.id) { takeWound(state, p, preview, cause); continue; }
            other.hand.push(WOUND);
            if (!preview) noteWound(other.id, cause);
          }
        }
        applyOps(state, p, [{ op: 'crystal', color: o.color }, { op: 'crystal', color: o.color }]);
        break;
      case 'manaClaim': {
        const die = state.source[o.index];
        const color = die.color as BasicColor;
        die.takenBy = p.id;
        p.claims.push({ die: o.index, each: !o.burst });
        if (o.burst) p.tokens[color] += 3;
        if (o.curse) state.curses.push({ owner: p.id, color });
        break;
      }
      case 'mindRead': {
        applyOps(state, p, [{ op: 'crystal', color: o.color }]);
        state.mindRead = { by: p.id, color: o.color, steal: o.steal, queue: [], discarded: [] };
        // The others answer in turn order. One with a single card of the colour has no choice to make; one with none shows their hand.
        const order = state.turnOrder.length ? state.turnOrder : state.players.map((x) => x.id);
        const from = order.indexOf(p.id);
        for (let k = 1; k < order.length; k++) {
          const other = state.players[order[(from + k) % order.length]];
          const cards = mindReadCards(other, o.color);
          if (cards.length === 1) mindReadYield(state, other, cards[0]);
          else if (cards.length) state.mindRead.queue.push(other.id);
        }
        mindReadSettle(state);
        break;
      }
      case 'spendUnit': state.players[o.player].units[o.unit].spent = true; break;
    }
  }
}
