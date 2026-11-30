import { CARDS, MAX_CRYSTALS, WOUND, moveCost } from './content';
import type { Element, EnemyAbility, EnemyDef } from './enemies';
import { key } from './hex';
import { Rng } from './rng';
import {
  ELEMENTS, ENEMY, UNIT, changeReputation, clone, drawCards, isBasic, isNight, rollDie,
} from './state';
import {
  BASIC_COLORS, DIE_FACES,
  type BasicColor, type Combat, type CombatEnemy, type Effect, type GameState, type Op, type Payment, type Player, type Pool,
} from './types';

// ---------------------------------------------------------------- enemies as they stand in a fight

export const baseDef = (e: CombatEnemy): EnemyDef => ENEMY[e.enemyId];
/** The token an enemy fights with in the block and damage phases: itself, or what it summoned. */
export const attackerDef = (e: CombatEnemy): EnemyDef => ENEMY[e.summonedId ?? e.enemyId];
export const enemyArmor = (e: CombatEnemy): number => Math.max(1, baseDef(e).armor + e.armorMod);
export const enemyResists = (e: CombatEnemy): EnemyDef['resistances'] => (e.loseRes ? [] : baseDef(e).resistances);
export const enemyAbilities = (e: CombatEnemy): EnemyAbility[] => [...attackerDef(e).abilities, ...e.extraAbilities];
export function enemyAttack(e: CombatEnemy): { value: number; element: Element } | null {
  const a = attackerDef(e).attack;
  return a ? { value: Math.max(0, a.value + e.attackBonus), element: a.element } : null;
}
/** Walls and a fortified enemy each count as one layer of fortification. */
export function fortLayers(c: Combat, e: CombatEnemy): number {
  if (e.loseFort) return 0;
  return (e.siteFortified && !c.ignoreSiteFort ? 1 : 0) + (baseDef(e).abilities.includes('fortified') ? 1 : 0);
}
export const standing = (c: Combat): number[] => c.enemies.map((e, i) => (e.defeated ? -1 : i)).filter((i) => i >= 0);

/** Efficient points count in full; inefficient ones are pooled, halved and rounded down. */
function effective(pools: Pool[], inefficient: (el: Element) => boolean): number {
  let full = 0;
  let halved = 0;
  for (const pool of pools) for (const el of ELEMENTS) if (inefficient(el)) halved += pool[el]; else full += pool[el];
  return full + Math.floor(halved / 2);
}

export function canDefeat(c: Combat, targets: number[]): boolean {
  const es = targets.map((i) => c.enemies[i]);
  // One layer of fortification needs siege before the attack phase; two cannot be hit until then.
  const layers = es.map((e) => fortLayers(c, e));
  if (c.phase !== 'attack' && layers.some((n) => n >= 2)) return false;
  const pools =
    c.phase === 'attack' ? [c.points.melee, c.points.ranged, c.points.siege]
    : layers.some((n) => n >= 1) ? [c.points.siege]
    : [c.points.ranged, c.points.siege];
  const resisted = (el: Element) =>
    el === 'coldFire'
      ? es.some((e) => enemyResists(e).includes('fire') && enemyResists(e).includes('ice'))
      : es.some((e) => enemyResists(e).includes(el));
  return effective(pools, resisted) >= es.reduce((s, e) => s + enemyArmor(e), 0);
}

export function canBlock(c: Combat, target: number): boolean {
  const e = c.enemies[target];
  const attack = enemyAttack(e);
  if (!attack || e.noAttack || e.blocked) return false;
  const el = attack.element;
  const inefficient = (b: Element) =>
    el === 'physical' ? false
    : el === 'fire' ? !(b === 'ice' || b === 'coldFire')
    : el === 'ice' ? !(b === 'fire' || b === 'coldFire')
    : b !== 'coldFire';
  // Swift enemies need twice the block.
  const swift = enemyAbilities(e).includes('swift') && !c.blockIgnoresSwift;
  const needed = attack.value * (swift ? 2 : 1);
  // Cold Toughness: one extra Ice Block per ability, resistance and attack element of this enemy.
  const def = attackerDef(e);
  const features = def.abilities.length + def.resistances.length + (el === 'coldFire' ? 2 : el === 'physical' ? 0 : 1);
  const pool = c.featureBlock ? { ...c.points.block, ice: c.points.block.ice + features } : c.points.block;
  return effective([pool], inefficient) >= needed;
}

// ---------------------------------------------------------------- mana

export function paymentOptions(state: GameState, p: Player, color: BasicColor): Payment[] {
  const out: Payment[] = [];
  const goldWorks = p.goldAnytime || !isNight(state);
  if (p.tokens[color] > 0) out.push({ from: 'token', color });
  if (p.goldTokens > 0 && goldWorks) out.push({ from: 'goldToken', as: color });
  if (p.crystals[color] > 0) out.push({ from: 'crystal', color });
  if (p.stolenDie !== null && !p.stolenUsed && state.source[p.stolenDie].color === color) {
    out.push({ from: 'stolen', index: p.stolenDie, as: color });
  }
  if (!p.diceLocked && p.diceUsed < 1 + p.extraDice) {
    const seen = new Set<string>();
    state.source.forEach((d, index) => {
      if (d.takenBy !== null || seen.has(d.color)) return;
      // Gold stands in for any basic colour by day and is depleted at night.
      if (d.color === color || (d.color === 'gold' && goldWorks)) {
        seen.add(d.color);
        out.push({ from: 'die', index, as: color });
      }
    });
  }
  return out;
}

/** Black mana powers the strong effect of Spells, and only under night rules. */
export function blackPayments(state: GameState, p: Player): Payment[] {
  if (!isNight(state)) return [];
  const out: Payment[] = [];
  if (p.blackTokens > 0) out.push({ from: 'blackToken' });
  if (!p.diceLocked && p.diceUsed < 1 + p.extraDice) {
    const index = state.source.findIndex((d) => d.takenBy === null && d.color === 'black');
    if (index >= 0) out.push({ from: 'blackDie', index });
  }
  return out;
}

/** Reward rolls of a mana die: a basic colour is a crystal, gold a free choice, black 1 Fame. */
export function rollCrystals(state: GameState, p: Player, rolls: number, rng: Rng): void {
  for (let k = 0; k < rolls; k++) {
    const roll = rng.pick(DIE_FACES);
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

/** Every concrete way to resolve an effect right now. An empty list means it cannot be played. */
export function resolutions(state: GameState, p: Player, effect: Effect): Op[][] {
  const c = state.combat;
  const phase = c?.phase ?? null;
  switch (effect.kind) {
    // Move and Influence do nothing once a fight has started.
    case 'move': return phase ? [] : [[{ op: 'move', n: effect.amount }]];
    case 'influence': return phase ? [] : [[{ op: 'influence', n: effect.amount }]];
    case 'draw': return [[{ op: 'draw', n: effect.amount }]];
    case 'reputation': return [[{ op: 'reputation', n: effect.amount }]];
    case 'extraDie': return [[{ op: 'extraDie' }]];
    case 'heal': {
      // No healing during combat.
      if (phase) return [];
      const useful = p.hand.includes(WOUND) || p.units.some((u) => u.wounds > 0);
      if (!useful) return effect.optional ? [[]] : [];
      const inForest = state.hexes[key(p.q, p.r)].terrain === 'forest';
      return [[{ op: 'heal', n: effect.forest && inForest ? effect.forest : effect.amount }]];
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
      const { kind: _k, ...flags } = effect;
      return phase === 'block' ? [[{ op: 'blockFlag', ...flags }]] : [];
    }
    case 'courtesy': return [[{ op: 'courtesy', reputation: effect.reputation }]];
    case 'gainCrystal': return [[{ op: 'crystal', color: effect.color }]];
    case 'gainToken': return effect.colors.map((color) => [{ op: 'token', color } as Op]);
    case 'specialToken': return [[{ op: 'specialToken', color: effect.color }]];
    case 'tokens': return multisets(BASIC_COLORS, effect.count).map((colors) => colors.map((color) => ({ op: 'token', color }) as Op));
    case 'crystalOwned': return BASIC_COLORS.filter((color) => p.crystals[color] > 0).map((color) => [{ op: 'crystal', color } as Op]);
    case 'byTime': return resolutions(state, p, isNight(state) ? effect.night : effect.day);
    case 'takeWound': return [[{ op: 'wound' }]];
    case 'fame': return [[{ op: 'fame', n: effect.amount }]];
    case 'rollWound': return [[{ op: 'rollWound' }]];
    case 'rollCrystals': return [[{ op: 'rollCrystals', n: effect.rolls }]];
    case 'unitsResistAll': return [[{ op: 'unitsResistAll' }]];
    case 'goldAnytime': return [[{ op: 'goldAnytime' }]];
    case 'moveBonus': return phase ? [] : [[{ op: 'moveBonus', persistent: effect.persistent }]];
    case 'harvest': return phase ? [] : [[{ op: 'harvest', charges: effect.charges }]];
    case 'recruitDiscount': return [[{ op: 'recruitDiscount', amount: effect.amount, reputation: effect.reputation }]];
    case 'noRecruit': return [[{ op: 'noRecruit' }]];
    case 'terrainOnce': return phase ? [] : [[{ op: 'terrainOnce', by: effect.by, min: effect.min }]];
    case 'terrainChoice':
      return phase ? [] : (['plains', 'hills', 'forest', 'wasteland', 'desert', 'swamp'] as const).map((t) => [{ op: 'terrain', reduce: { terrains: [t], by: effect.by, min: effect.min } } as Op]);
    case 'landBlock': {
      if (phase !== 'block') return [];
      const terrain = state.hexes[key(p.q, p.r)].terrain;
      const n = terrain === 'mountain' ? 5 : terrain === 'lake' ? 2 : moveCost(terrain, state.time)!;
      return [[{ op: 'block', n, element: state.time === 'day' ? 'fire' : 'ice' }]];
    }
    case 'coercion': {
      if (phase) return [];
      // Ready any set of spent level I and II Units that 6 Influence covers, at 2 per level.
      const spent = p.units.map((u, i) => ({ i, level: UNIT[u.id].level, spent: u.spent })).filter((u) => u.spent && u.level <= 2);
      const out: Op[][] = [];
      for (let mask = 0; mask < 1 << spent.length; mask++) {
        const chosen = spent.filter((_, k) => mask & (1 << k));
        const cost = chosen.reduce((n, u) => n + 2 * u.level, 0);
        if (cost > 6) continue;
        out.push([{ op: 'influence', n: 6 - cost }, { op: 'reputation', n: -1 }, ...chosen.map((u) => ({ op: 'readyUnit', unit: u.i }) as Op)]);
      }
      return out;
    }
    case 'recruitBonus': return [[{ op: 'recruitBonus', fame: effect.fame, reputation: effect.reputation }]];
    case 'terrain': return phase ? [] : [[{ op: 'terrain', ...(effect.set ? { set: effect.set } : {}), ...(effect.reduce ? { reduce: effect.reduce } : {}) }]];
    case 'sideways': {
      const { kind: _k, ...boost } = effect;
      return p.sidewaysBoost ? [] : [[{ op: 'sideways', ...boost }]];
    }
    case 'woundDraw': return !phase && p.hand.includes(WOUND) ? [[{ op: 'woundDraw' }]] : [];
    case 'ifLeastFame': {
      const least = state.players.length > 1 && state.players.every((o) => o.id === p.id || o.fame > p.fame);
      return least ? resolutions(state, p, effect.effect) : [[]];
    }
    case 'influencePerWound': {
      if (phase) return [];
      const wounds = p.hand.filter((x) => x === WOUND).length + p.units.reduce((n, u) => n + u.wounds, 0);
      return [[{ op: 'influence', n: effect.base + effect.per * wounds }]];
    }
    case 'influencePerCrystalColor': {
      const n = BASIC_COLORS.filter((color) => p.crystals[color] > 0).length;
      return phase || n === 0 ? [] : [[{ op: 'influence', n }]];
    }
    case 'moveByUnits': {
      const n = Math.min(effect.max, p.units.filter((u) => !u.spent && u.wounds === 0).length);
      return phase || n === 0 ? [] : [[{ op: 'move', n }]];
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
      if (!c || phase === 'damage') return [];
      if (effect.destroy && phase !== 'attack') return [];
      if ((effect.noAttack || effect.attack) && phase === 'attack') return [];
      const out: Op[][] = [];
      for (const target of standing(c)) {
        const e = c.enemies[target];
        const fortified = fortLayers(c, e) > 0;
        if (effect.unfortifiedOnly && fortified) continue;
        if ((effect.noAttack || effect.attack) && (!enemyAttack(e) || e.noAttack || e.blocked)) continue;
        const armor = effect.armorPerResistance ? -enemyResists(e).length : fortified && effect.fortifiedArmor ? effect.fortifiedArmor : effect.armor;
        if (effect.armorPerResistance && !armor) continue;
        out.push([{
          op: 'enemy', target,
          ...(effect.noAttack ? { noAttack: true } : {}), ...(effect.attack ? { attack: effect.attack } : {}), ...(armor ? { armor } : {}),
          ...(effect.loseFort ? { loseFort: true } : {}), ...(effect.loseRes ? { loseRes: true } : {}),
          ...(effect.destroy ? { destroy: true } : {}),
        }]);
      }
      return out;
    }
    case 'enemies': {
      if (!c || phase === 'damage') return [];
      const { kind: _k, ...rest } = effect;
      return [[{ op: 'enemies', ...rest }]];
    }
    case 'payFor': {
      const out: Op[][] = [];
      for (const color of BASIC_COLORS) {
        const option = effect.options[color];
        if (!option) continue;
        for (const payment of paymentOptions(state, p, color)) {
          const paid = clone(state);
          applyOps(paid, paid.players[p.id], [{ op: 'pay', payment }]);
          for (const ops of resolutions(paid, paid.players[p.id], option)) out.push([{ op: 'pay', payment }, ...ops]);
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
        paymentOptions(state, p, color)
          .filter((pay) => pay.from !== 'crystal')
          .map((payment) => [{ op: 'pay', payment }, { op: 'crystal', color }] as Op[]),
      );
    case 'setDieForTokens': {
      const seen = new Set<string>();
      const out: Op[][] = [];
      state.source.forEach((d, index) => {
        if (d.takenBy !== null || seen.has(d.color)) return;
        seen.add(d.color);
        for (const color of BASIC_COLORS) out.push([{ op: 'setDie', index, color }]);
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
        const after = clone(state);
        const ap = after.players[p.id];
        ap.hand.splice(handIndex, 1);
        for (const ops of resolutions(after, ap, def.strong)) {
          const at = ops.findIndex((o) => o.op === 'move' || o.op === 'influence' || o.op === 'attack' || o.op === 'block');
          const boosted = ops.map((o, i) => (i === at ? { ...o, n: (o as { n: number }).n + effect.bonus } : o)) as Op[];
          out.push([{ op: 'playExtra', handIndex }, ...boosted]);
        }
      });
      return out;
    }
    case 'unimplemented': return [];
    case 'choice': return effect.options.flatMap((o) => resolutions(state, p, o));
    case 'all':
      // Later parts are resolved as if the earlier ones had already happened.
      return effect.effects.reduce<Op[][]>(
        (acc, e) => acc.flatMap((prefix) => {
          if (prefix.length === 0) return resolutions(state, p, e);
          const mid = clone(state);
          applyOps(mid, mid.players[p.id], prefix, true);
          return resolutions(mid, mid.players[p.id], e).map((r) => [...prefix, ...r]);
        }),
        [[]],
      );
  }
}

// ---------------------------------------------------------------- applying resolved steps

function takeWound(state: GameState, p: Player): void {
  p.hand.push(WOUND);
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
        if (pay.from === 'token') p.tokens[pay.color]--;
        else if (pay.from === 'crystal') p.crystals[pay.color]--;
        else if (pay.from === 'stolen') p.stolenUsed = true;
        else if (pay.from === 'goldToken') p.goldTokens--;
        else if (pay.from === 'blackToken') p.blackTokens--;
        else {
          state.source[pay.index].takenBy = p.id;
          p.diceUsed++;
        }
        break;
      }
      case 'move': p.movePoints += o.n; break;
      case 'influence': p.influencePoints += o.n; break;
      case 'draw': if (!preview) drawCards(p, o.n); break;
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
        p.tokens[o.color] += 2;
        break;
      }
      case 'dieCrystal': {
        const die = state.source[o.index];
        if (isBasic(die.color)) applyOps(state, p, [{ op: 'crystal', color: die.color }]);
        if (!preview) rollDie(die, new Rng(state));
        break;
      }
      case 'heal': {
        // Wounds in hand are healed first; what is left can be spent on Units this turn.
        let points = o.n;
        while (points > 0 && p.hand.includes(WOUND)) {
          p.hand.splice(p.hand.indexOf(WOUND), 1);
          points--;
        }
        p.healPoints += points;
        break;
      }
      case 'healUnit': p.units[o.unit].wounds--; break;
      case 'readyUnit': p.units[o.unit].spent = false; break;
      case 'wound': takeWound(state, p); break;
      case 'rollWound': {
        if (preview) break;
        const roll = new Rng(state).pick(DIE_FACES);
        if (roll === 'black' || roll === 'red') takeWound(state, p);
        break;
      }
      case 'rollCrystals': if (!preview) rollCrystals(state, p, o.n, new Rng(state)); break;
      case 'woundDraw':
        p.hand.splice(p.hand.indexOf(WOUND), 1);
        p.discard.push(WOUND);
        if (!preview) drawCards(p, 1);
        break;
      case 'discard': p.discard.push(...p.hand.splice(o.handIndex, 1)); break;
      case 'throwAway': p.hand.splice(o.handIndex, 1); break;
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
        if (o.destroy) c!.blockDestroys = true;
        c!.blockArmor += o.armor ?? 0;
        c!.blockFireAttack += o.fireAttack ?? 0;
        break;
      case 'enemy': {
        const e = c!.enemies[o.target];
        if (o.noAttack) e.noAttack = true;
        if (o.loseFort) e.loseFort = true;
        if (o.loseRes) e.loseRes = true;
        if (o.destroy) e.defeated = true;
        e.armorMod += o.armor ?? 0;
        e.attackBonus += o.attack ?? 0;
        break;
      }
      case 'enemies':
        if (o.ignoreSiteFort) c!.ignoreSiteFort = true;
        for (const i of standing(c!)) {
          const e = c!.enemies[i];
          e.armorMod += (o.fortifiedArmor && fortLayers(c!, e) > 0 ? o.fortifiedArmor : o.armor) ?? 0;
          if (o.loseFort) e.loseFort = true;
          if (o.loseRes) e.loseRes = true;
        }
        break;
    }
  }
}
