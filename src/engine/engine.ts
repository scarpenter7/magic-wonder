import { CARDS, EXPLORE_COST, HEALING_COST, WOUND, levelFor, levelStats, reputationModifier } from './content';
import type { EnemyGroup } from './enemies';
import {
  applyOps, attackerDef, baseDef, blackPayments, canBlock, canDefeat, dropNonWounds, enemyAbilities, enemyAttack,
  paymentOptions, resolutions, rollCrystals, standing,
} from './effects';
import { adjacent, key, neighbors, slotHexes, slotInWedge } from './hex';
import { SKILL_EFFECTS, UNIT_ABILITIES } from './playable';
import { Rng } from './rng';
import { ALTAR_COST, ALTAR_FAME } from './ruins';
import {
  ENEMY, GROUPS, RUIN, SKILL, UNIT, changeReputation, clone, commandTokens, createGame, currentPlayerId, dealUnitOffer,
  drawCards, drawEnemy, gainCard, isBasic, placeTile, rollDie, rollSource, takeFromOffer, terrainCost, zeroColors, zeroPool,
} from './state';
import {
  BASIC_COLORS,
  type Action, type BasicColor, type Combat, type CombatEnemy, type GameState, type Hex, type Op, type Payment,
  type PendingChoice, type Player,
} from './types';

export { createGame, currentPlayerId };

const SPELL_COST = 7;
const ADVANCED_ACTION_COST = 6;
const ARTIFACT_COST = 12;

// ---------------------------------------------------------------- small queries

/** Hex keys of rampaging enemies next to a space. */
function adjacentEnemies(state: GameState, q: number, r: number): string[] {
  return neighbors(q, r).map(([nq, nr]) => key(nq, nr)).filter((k) => state.hexes[k]?.enemy).sort();
}

function subsets<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let mask = 1; mask < 1 << items.length; mask++) out.push(items.filter((_, i) => mask & (1 << i)));
  return out;
}

/** Index sets picking between min and max hand cards, one per distinct combination of cards. */
function cardSubsets(hand: string[], min: number, max: number): number[][] {
  const seen = new Set<string>();
  const out: number[][] = min === 0 ? [[]] : [];
  for (const idx of subsets(hand.map((_, i) => i))) {
    if (idx.length < min || idx.length > max) continue;
    const sig = idx.map((i) => hand[i]).sort().join();
    if (!seen.has(sig)) seen.add(sig), out.push(idx);
  }
  return out;
}

const cityConquered = (hex: Hex): boolean => hex.site === 'city' && hex.owner !== undefined;

/** Where several heroes may stand together. */
const sharedSpace = (hex: Hex): boolean => hex.site === 'portal' || cityConquered(hex);

/** Moving onto another's keep, an unconquered keep or mage tower, or a defended city is an assault. */
function isAssault(hex: Hex, p: Player): boolean {
  if (hex.site === 'keep') return hex.owner !== p.id;
  if (hex.site === 'city') return !cityConquered(hex);
  return hex.site === 'mageTower' && hex.owner === undefined;
}

/** A hero next to a fortified site sees its garrison: by day for keeps and towers, always for cities. */
function revealNearby(state: GameState, p: Player): void {
  for (const [q, r] of neighbors(p.q, p.r)) {
    const hex = state.hexes[key(q, r)];
    if (!hex?.garrison) continue;
    if (hex.site === 'city' || (state.time === 'day' && (hex.site === 'keep' || hex.site === 'mageTower'))) {
      hex.garrison.forEach((g) => (g.revealed = true));
    }
  }
}

function exploreTargets(state: GameState, p: Player): [number, number][] {
  if (state.tileStack.length === 0 || p.movePoints < EXPLORE_COST) return [];
  const out: [number, number][] = [];
  const candidates = new Set<string>();
  for (const slot of Object.keys(state.placedTiles)) {
    const [i, j] = slot.split(',').map(Number);
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) candidates.add(key(i + di, j + dj));
  }
  for (const slot of candidates) {
    if (state.placedTiles[slot]) continue;
    const [i, j] = slot.split(',').map(Number);
    if (!slotInWedge(i, j)) continue;
    if (slotHexes(i, j).some(([q, r]) => adjacent(p.q, p.r, q, r))) out.push([i, j]);
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** How to pay an altar's tribute: tokens first, then a Source die, then crystals. Null if it cannot be met. */
function altarPayment(state: GameState, p: Player, color: BasicColor): Payment[] | null {
  const pays: Payment[] = [];
  const add = (n: number, pay: Payment) => { for (let k = 0; k < n && pays.length < ALTAR_COST; k++) pays.push(pay); };
  add(p.tokens[color], { from: 'token', color });
  if (state.time === 'day') add(p.goldTokens, { from: 'goldToken', as: color });
  const die = paymentOptions(state, p, color).find((x) => x.from === 'die' || x.from === 'stolen');
  if (die) add(1, die);
  add(p.crystals[color], { from: 'crystal', color });
  return pays.length === ALTAR_COST ? pays : null;
}

function canEnterSite(state: GameState, p: Player, hex: Hex): boolean {
  switch (hex.site) {
    case 'dungeon':
    case 'tomb': return true;
    case 'den': return hex.owner === undefined && !!hex.garrison?.length;
    case 'spawningGrounds': return hex.owner === undefined;
    case 'ruins': {
      if (!hex.ruin) return false;
      const token = RUIN[hex.ruin.token];
      // A face-down token can always be turned over; a visible altar needs its tribute in hand.
      return !hex.ruin.revealed || token.kind === 'enemies' || altarPayment(state, p, token.color) !== null;
    }
    default: return false;
  }
}

// ---------------------------------------------------------------- interaction with locals

/** Which Unit recruitment icon the site under the hero offers, if any. 'any' is the White city. */
function recruitSite(hex: Hex, p: Player): string | null {
  switch (hex.site) {
    case 'village': return 'village';
    case 'monastery': return hex.burned ? null : 'monastery';
    case 'keep': return hex.owner === p.id ? 'keep' : null;
    case 'mageTower': return hex.owner !== undefined ? 'mageTower' : null;
    case 'city': return cityConquered(hex) ? (hex.color === 'white' ? 'any' : 'city') : null;
    default: return null;
  }
}

/** Influence available here, counting the one-off Reputation modifier and city Shields. Null: locals refuse to deal. */
function influenceHere(p: Player, hex: Hex): number | null {
  if (p.interacted) return p.influencePoints;
  const modifier = reputationModifier(p.reputation);
  if (modifier === null) return null;
  return p.influencePoints + modifier + (hex.site === 'city' ? hex.shields?.[p.id] ?? 0 : 0);
}

function interact(p: Player, hex: Hex, cost: number): void {
  p.influencePoints = influenceHere(p, hex)! - cost;
  p.interacted = true;
  p.movePoints = 0;
  p.actionsTaken++;
}

function interactionActions(state: GameState, p: Player, hex: Hex): Action[] {
  const influence = influenceHere(p, hex);
  if (influence === null) return [];
  const actions: Action[] = [];
  const healing = hex.site === 'village' ? HEALING_COST.village : hex.site === 'monastery' && !hex.burned ? HEALING_COST.monastery : null;
  const hurt = p.hand.includes(WOUND) || p.units.some((u) => u.wounds > 0);
  if (healing !== null && hurt && influence >= healing) actions.push({ type: 'buyHealing' });

  const icon = p.noRecruit ? null : recruitSite(hex, p);
  const discount = p.recruitDiscount?.amount ?? 0;
  if (icon) {
    const seen = new Set<string>();
    state.offers.units.forEach((id, index) => {
      const unit = UNIT[id];
      if (seen.has(id) || Math.max(0, unit.cost - discount) > influence) return;
      if (icon !== 'any' && !unit.recruitAt.includes(icon as never)) return;
      seen.add(id);
      if (p.units.length < commandTokens(p)) actions.push({ type: 'recruit', index });
      else p.units.forEach((_, disband) => actions.push({ type: 'recruit', index, disband }));
    });
  }

  const conquered = cityConquered(hex);
  if ((hex.site === 'mageTower' && hex.owner !== undefined) || (conquered && hex.color === 'blue')) {
    if (influence >= SPELL_COST) {
      state.offers.spells.forEach((id, index) => {
        const payment = paymentOptions(state, p, CARDS[id].color!)[0];
        if (payment) actions.push({ type: 'buy', item: 'spell', index, payment });
      });
    }
  }
  if (conquered && hex.color === 'green' && influence >= ADVANCED_ACTION_COST) {
    state.offers.advanced.forEach((_, index) => actions.push({ type: 'buy', item: 'advancedAction', index }));
  }
  if (conquered && hex.color === 'red' && influence >= ARTIFACT_COST && state.decks.artifacts.length > 0) {
    actions.push({ type: 'buy', item: 'artifact' });
  }
  return actions;
}

// ---------------------------------------------------------------- cards, units and skills

function sidewaysValue(p: Player, cardId: string): number {
  const b = p.sidewaysBoost;
  if (!b) return 1;
  const type = CARDS[cardId].type ?? 'basic';
  if (b.advancedValue && type !== 'basic') return b.advancedValue;
  if (b.noDiceValue && p.diceUsed === 0) return b.noDiceValue;
  return b.value;
}

/** Ways to pay for an effect, each with the options that follow once it is paid. */
function paidResolutions(state: GameState, p: Player, payments: Payment[][], resolve: (s: GameState, sp: Player) => Op[][]): Op[][] {
  const out: Op[][] = [];
  for (const pays of payments) {
    const paid = clone(state);
    const pp = paid.players[p.id];
    const ops = pays.map((payment) => ({ op: 'pay', payment }) as Op);
    applyOps(paid, pp, ops);
    for (const rest of resolve(paid, pp)) out.push([...ops, ...rest]);
  }
  return out;
}

function cardActions(state: GameState, p: Player): Action[] {
  const actions: Action[] = [];
  const phase = state.combat?.phase ?? null;
  const seen = new Set<string>();
  p.hand.forEach((cardId, handIndex) => {
    if (cardId === WOUND || seen.has(cardId)) return;
    seen.add(cardId);
    const card = CARDS[cardId];
    const type = card.type ?? 'basic';
    const n = sidewaysValue(p, cardId);
    if (phase === null) {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysMove', ops: [{ op: 'move', n }] });
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysInfluence', ops: [{ op: 'influence', n }] });
    } else if (phase === 'attack') {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysAttack', ops: [{ op: 'attack', n, kind: 'melee', element: 'physical' }] });
    } else if (phase === 'block') {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysBlock', ops: [{ op: 'block', n, element: 'physical' }] });
    }

    // Resolve against the state as it will be once the card has left the hand.
    const after = clone(state);
    const ap = after.players[p.id];
    ap.hand.splice(handIndex, 1);
    const colour = card.color ? paymentOptions(after, ap, card.color).map((x) => [x]) : [];
    // Action cards and Artifacts are free to play; Spells always cost mana of their colour.
    const basicPayments = type === 'spell' ? colour : [[]];
    for (const ops of paidResolutions(after, ap, basicPayments, (s, sp) => resolutions(s, sp, card.basic))) {
      actions.push({ type: 'playCard', handIndex, mode: 'basic', ops });
    }
    // The strong effect: mana of the card's colour; a Spell also needs black mana (night only); an Artifact is thrown away.
    const strongPayments =
      type === 'artifact' ? [[]]
      : type === 'spell' ? colour.flatMap((c) => {
          const paid = clone(after);
          applyOps(paid, paid.players[p.id], [{ op: 'pay', payment: c[0] }]);
          return blackPayments(paid, paid.players[p.id]).map((b) => [c[0], b]);
        })
      : colour;
    for (const ops of paidResolutions(after, ap, strongPayments, (s, sp) => resolutions(s, sp, card.strong))) {
      actions.push({ type: 'playCard', handIndex, mode: 'strong', ops });
    }
    if (phase === null && p.actionsTaken === 0) actions.push({ type: 'rest', handIndex });
  });
  return actions;
}

function unitActions(state: GameState, p: Player): Action[] {
  if (state.combat?.noUnits) return [];
  const actions: Action[] = [];
  const seen = new Set<string>();
  p.units.forEach((u, unit) => {
    if (u.spent || u.wounds > 0 || seen.has(u.id)) return;
    seen.add(u.id);
    UNIT_ABILITIES[u.id].forEach((ability, index) => {
      const payments = ability.mana ? paymentOptions(state, p, ability.mana).map((x) => [x]) : [[]];
      for (const ops of paidResolutions(state, p, payments, (s, sp) => resolutions(s, sp, ability.effect))) {
        if (ops.some((o) => o.op !== 'pay')) actions.push({ type: 'useUnit', unit, ability: index, ops });
      }
    });
  });
  return actions;
}

function skillActions(state: GameState, p: Player): Action[] {
  const actions: Action[] = [];
  for (const s of p.skills) {
    if (s.flipped || s.usedThisTurn) continue;
    for (const ops of resolutions(state, p, SKILL_EFFECTS[s.id])) {
      if (ops.length) actions.push({ type: 'useSkill', skill: s.id, ops });
    }
  }
  return actions;
}

function healUnitActions(p: Player): Action[] {
  const actions: Action[] = [];
  p.units.forEach((u, unit) => {
    if (u.wounds > 0 && p.healPoints >= UNIT[u.id].level) actions.push({ type: 'healUnit', unit });
  });
  return actions;
}

// ---------------------------------------------------------------- pending choices

function pendingTacticActions(state: GameState, p: Player): Action[] {
  switch (state.pendingTactic!.kind) {
    case 'rethink': return cardSubsets(p.hand, 0, 3).map((handIndices) => ({ type: 'rethink', handIndices }));
    case 'manaSteal': {
      const seen = new Set<string>();
      const out: Action[] = [];
      state.source.forEach((d, index) => {
        if (d.takenBy !== null || !isBasic(d.color) || seen.has(d.color)) return;
        seen.add(d.color);
        out.push({ type: 'stealDie', index });
      });
      return out;
    }
    case 'preparation': return [...new Set(p.deck)].sort().map((cardId) => ({ type: 'prepare', card: cardId }));
  }
}

/** Options for the end-of-turn choice at the head of the queue. */
function claimActions(state: GameState, p: Player): Action[] {
  const head = p.pending[0];
  switch (head.kind) {
    case 'spell': return state.offers.spells.map((_, index) => ({ type: 'claim', index }));
    case 'advancedAction': return state.offers.advanced.map((_, index) => ({ type: 'claim', index }));
    case 'artifact': return head.options!.map((_, index) => ({ type: 'claim', index }));
    case 'unit': {
      const out: Action[] = [{ type: 'claim', index: -1 }];
      state.offers.units.forEach((_, index) => {
        if (p.units.length < commandTokens(p)) out.push({ type: 'claim', index });
        else p.units.forEach((_u, disband) => out.push({ type: 'claim', index, disband }));
      });
      return out;
    }
    case 'levelUp': {
      const out: Action[] = [];
      const actions = state.offers.advanced.map((_, index) => index);
      // Take one of your two revealed Skills with any Advanced Action, or a common Skill with the lowest one.
      for (const skill of head.skills!) for (const index of actions.length ? actions : [-1]) out.push({ type: 'claim', index, skill });
      for (const skill of state.commonSkills) out.push({ type: 'claim', index: actions.length ? 0 : -1, skill });
      if (out.length === 0) for (const index of actions) out.push({ type: 'claim', index });
      return out.length ? out : [{ type: 'claim', index: -1 }];
    }
  }
}

// ---------------------------------------------------------------- legal actions

export function legalActions(state: GameState): Action[] {
  const pid = currentPlayerId(state);
  if (pid === null) return [];
  const p = state.players[pid];
  if (state.endOfTurn) return state.endOfTurn.confirm ? [{ type: 'finishTurn' }] : claimActions(state, p);
  if (state.pendingTactic) return pendingTacticActions(state, p);
  if (state.phase === 'tactics') return state.availableTactics.map((tactic) => ({ type: 'chooseTactic', tactic }));

  const c = state.combat;
  if (c) {
    if (c.phase === 'damage') {
      // The hero can always take what is left; an unwounded Unit can absorb its Armor's worth first.
      const actions: Action[] = [];
      const seen = new Set<string>();
      p.units.forEach((u, to) => {
        if (u.wounds > 0 || u.damaged || seen.has(u.id)) return;
        seen.add(u.id);
        actions.push({ type: 'assignDamage', to });
      });
      actions.push({ type: 'assignDamage', to: -1 });
      return actions;
    }
    const actions = [...cardActions(state, p), ...unitActions(state, p), ...skillActions(state, p)];
    if (c.phase === 'block') {
      for (const i of standing(c)) if (canBlock(c, i)) actions.push({ type: 'block', target: i });
    } else {
      for (const targets of subsets(standing(c))) if (canDefeat(c, targets)) actions.push({ type: 'attack', targets });
    }
    actions.push({ type: 'endPhase' });
    return actions;
  }

  if (p.pendingCrystals > 0) return BASIC_COLORS.map((color) => ({ type: 'chooseCrystal', color }));
  const night = state.time === 'night';
  const unused = !p.tacticFlipped;
  // The Right Moment (day 6): once a day, book another turn straight after this one.
  const rightMoment: Action[] =
    !night && p.tactic === 6 && unused && state.endAnnouncedBy === null ? [{ type: 'rightMoment' }] : [];
  if (p.rested || p.actionDone) return [...rightMoment, ...healUnitActions(p), { type: 'endTurn' }];

  // Sparing Power (night 6): a choice owed before each turn begins.
  if (night && p.tactic === 6 && unused && !p.sparingDone && p.actionsTaken === 0) {
    const options: Action[] = [{ type: 'sparingPower', choice: 'take' }];
    if (p.deck.length > 0) options.unshift({ type: 'sparingPower', choice: 'stash' });
    return options;
  }
  // Long Night (night 2): once a night, an empty deck gets 3 random cards back from the discard pile.
  const longNight: Action[] =
    night && p.tactic === 2 && unused && p.deck.length === 0 && p.discard.length > 0 ? [{ type: 'longNight' }] : [];

  const hasCards = p.hand.length > 0;
  const playable = p.hand.some((cardId) => cardId !== WOUND);
  const freshTurn = p.actionsTaken === 0;
  const canAnnounce = freshTurn && p.deck.length === 0 && state.endAnnouncedBy === null;
  // With nothing left to draw or hold, ending the round is the only option.
  if (canAnnounce && !hasCards) return [{ type: 'announceEndOfRound' }, ...longNight];
  const actions: Action[] = [...(canAnnounce ? [{ type: 'announceEndOfRound' } as Action] : []), ...longNight, ...rightMoment];
  // A hand of nothing but Wounds can only be slowly recovered.
  if (hasCards && !playable && freshTurn) return [...actions, { type: 'slowRecovery' }];

  actions.push(...cardActions(state, p), ...unitActions(state, p), ...skillActions(state, p), ...healUnitActions(p));

  const here = state.hexes[key(p.q, p.r)];
  actions.push(...interactionActions(state, p, here));
  // A turn must use at least one card while the hero still holds a playable one.
  const mayEnd = p.cardsUsed > 0 || !playable;
  if (p.interacted) {
    if (mayEnd) actions.push({ type: 'endTurn' });
    return actions;
  }
  if (here.site === 'village' && freshTurn && !p.plundered) actions.push({ type: 'plunder' });
  if (here.site === 'monastery' && !here.burned) actions.push({ type: 'burnMonastery' });
  if (canEnterSite(state, p, here)) actions.push({ type: 'enterSite' });

  // Midnight Meditation (night 4): once a night, before a turn, swap up to 5 hand cards for fresh ones.
  if (night && p.tactic === 4 && unused && freshTurn) {
    for (const handIndices of cardSubsets(p.hand, 1, 5)) actions.push({ type: 'meditate', handIndices });
  }
  // Mana Search (night 3): once a turn, before taking Source mana, re-roll up to 2 dice, depleted gold first.
  if (night && p.tactic === 3 && !p.manaSearchUsed && p.diceUsed === 0) {
    const free = state.source.map((d, i) => (d.takenBy === null ? i : -1)).filter((i) => i >= 0);
    const gold = free.filter((i) => state.source[i].color === 'gold').length;
    const seen = new Set<string>();
    for (const dice of subsets(free)) {
      if (dice.length > 2) continue;
      if (dice.filter((i) => state.source[i].color === 'gold').length !== Math.min(dice.length, gold)) continue;
      const sig = dice.map((i) => state.source[i].color).sort().join();
      if (!seen.has(sig)) seen.add(sig), actions.push({ type: 'manaSearch', dice });
    }
  }

  for (const [q, r] of neighbors(p.q, p.r)) {
    const hex = state.hexes[key(q, r)];
    if (!hex || hex.enemy) continue;
    const cost = terrainCost(state, p, hex.terrain);
    if (cost === null || cost > p.movePoints) continue;
    // Simplification until hero-versus-hero combat exists: an occupied space is closed unless heroes may share it.
    const occupied = state.players.some((o) => o.id !== pid && o.q === q && o.r === r);
    if (occupied && !sharedSpace(hex)) continue;
    actions.push({ type: 'move', q, r });
  }
  for (const [i, j] of exploreTargets(state, p)) actions.push({ type: 'explore', i, j });
  // Savage Harvesting: straight after a step, a coloured card may be traded for a crystal.
  if (p.harvest > 0 && p.harvestReady) {
    const seen = new Set<string>();
    p.hand.forEach((cardId, handIndex) => {
      if (!CARDS[cardId].color || seen.has(cardId)) return;
      seen.add(cardId);
      actions.push({ type: 'harvest', handIndex });
    });
  }
  for (const targets of subsets(adjacentEnemies(state, p.q, p.r))) actions.push({ type: 'challenge', targets });

  if (mayEnd) actions.push({ type: 'endTurn' });
  return actions;
}

// ---------------------------------------------------------------- combat flow

const combatant = (enemyId: string, extra: Partial<CombatEnemy> = {}): CombatEnemy => ({
  enemyId, hexKey: null, defeated: false, blocked: false, summonedId: null,
  fromGarrison: false, siteFortified: false, temp: false, halfFame: false,
  noAttack: false, armorMod: 0, attackBonus: 0, extraAbilities: [], loseFort: false, loseRes: false, dealt: false,
  ...extra,
});

/** A city defender, with the bonus its city gives: White armor, Blue elemental attack, Red brutal, Green poison. */
function cityDefender(enemyId: string, color: BasicColor): CombatEnemy {
  const e = combatant(enemyId, { fromGarrison: true, siteFortified: true });
  const element = ENEMY[enemyId].attack?.element;
  if (color === 'white') e.armorMod = 1;
  if (color === 'blue' && element && element !== 'physical') e.attackBonus = element === 'coldFire' ? 1 : 2;
  if (color === 'red' && element === 'physical') e.extraAbilities = ['brutal'];
  if (color === 'green' && element === 'physical') e.extraAbilities = ['poison'];
  return e;
}

function startCombat(
  state: GameState, p: Player, enemies: CombatEnemy[],
  opts: Partial<Pick<Combat, 'site' | 'from' | 'nightRules' | 'noUnits'>> = {},
): void {
  // Combat is the turn's action: unspent Move and Influence are lost.
  p.movePoints = p.influencePoints = 0;
  for (const u of p.units) u.damaged = false;
  state.combat = {
    playerId: p.id,
    phase: 'ranged',
    enemies,
    points: { melee: zeroPool(), ranged: zeroPool(), siege: zeroPool(), block: zeroPool() },
    woundsTaken: 0,
    knockedOut: false,
    featureBlock: false, blockIgnoresSwift: false, blockArmor: 0, blockDestroys: false, blockFireAttack: 0,
    ignoreSiteFort: false, noUnits: false, damage: null,
    site: null, from: null, nightRules: false, ...opts,
  };
}

const rampagers = (state: GameState, hexKeys: string[]): CombatEnemy[] =>
  hexKeys.map((hexKey) => combatant(state.hexes[hexKey].enemy!, { hexKey }));

function clearBlock(c: Combat): void {
  c.points.block = zeroPool();
  c.featureBlock = c.blockIgnoresSwift = c.blockDestroys = false;
  c.blockArmor = c.blockFireAttack = 0;
}

/** Damage an unblocked enemy deals: its Attack, doubled if Brutal. */
function damageOf(e: CombatEnemy): number {
  return enemyAttack(e)!.value * (enemyAbilities(e).includes('brutal') ? 2 : 1);
}

function heroTakes(p: Player, c: Combat, e: CombatEnemy, damage: number): void {
  const abilities = enemyAbilities(e);
  // One Wound per Armor's worth of damage, rounded up.
  const wounds = Math.ceil(damage / p.armor);
  for (let k = 0; k < wounds; k++) {
    p.hand.push(WOUND);
    if (abilities.includes('poison')) p.discard.push(WOUND);
  }
  c.woundsTaken += wounds;
  if (abilities.includes('paralyze')) dropNonWounds(p);
  if (!c.knockedOut && c.woundsTaken >= p.handLimit) {
    c.knockedOut = true;
    dropNonWounds(p);
  }
}

/** A Unit soaks up its Armor's worth; a Unit resistant to the attack does so once before it is Wounded. */
function unitTakes(p: Player, e: CombatEnemy, unitIndex: number, damage: number): number {
  const u = p.units[unitIndex];
  const def = UNIT[u.id];
  const el = enemyAttack(e)!.element;
  const has = (r: 'physical' | 'fire' | 'ice') => p.unitsResistAll || def.resistances.includes(r);
  const resists = el === 'coldFire' ? has('fire') && has('ice') : has(el);
  u.damaged = true;
  let left = damage;
  if (resists) left -= def.armor;
  if (left > 0) {
    const abilities = enemyAbilities(e);
    left -= def.armor;
    u.wounds = abilities.includes('poison') ? 2 : 1;
    // A paralyzed Unit is destroyed outright.
    if (abilities.includes('paralyze')) p.units.splice(unitIndex, 1);
  }
  return Math.max(0, left);
}

/** Line up the next unblocked attack for assignment, or move on to the attack phase when none are left. */
function nextDamage(state: GameState, p: Player, c: Combat): void {
  const canAbsorb = () => !c.noUnits && p.units.some((u) => u.wounds === 0 && !u.damaged);
  for (;;) {
    const i = c.enemies.findIndex((e) => !e.defeated && !e.blocked && !e.noAttack && !e.dealt && enemyAttack(e));
    if (i < 0) break;
    const e = c.enemies[i];
    const remaining = c.damage?.enemy === i ? c.damage.remaining : damageOf(e);
    if (remaining > 0 && canAbsorb()) {
      c.phase = 'damage';
      c.damage = { enemy: i, remaining };
      return;
    }
    if (remaining > 0) heroTakes(p, c, e, remaining);
    e.dealt = true;
    c.damage = null;
  }
  // Summoned monsters leave once their attack is dealt with; they give no Fame.
  for (const e of c.enemies) {
    if (e.summonedId) state.enemyPiles.dungeon.discard.push(e.summonedId);
    e.summonedId = null;
  }
  c.damage = null;
  c.phase = 'attack';
}

function finishCombat(state: GameState, p: Player, c: Combat, rng: Rng): void {
  for (const e of c.enemies) {
    if (e.summonedId) state.enemyPiles.dungeon.discard.push(e.summonedId);
    const def = baseDef(e);
    if (!e.defeated) {
      if (e.temp) state.enemyPiles[def.group].discard.push(e.enemyId);
      continue;
    }
    // Retaking another player's keep is worth half Fame, rounded up.
    p.fame += e.halfFame ? Math.ceil(def.fame / 2) : def.fame;
    state.enemyPiles[def.group].discard.push(e.enemyId);
    if (e.hexKey) {
      // Clearing a rampaging enemy earns Reputation and leaves an ordinary empty space.
      changeReputation(p, def.group === 'draconum' ? 2 : 1);
      delete state.hexes[e.hexKey].enemy;
      delete state.hexes[e.hexKey].rampaging;
    }
  }
  for (const u of p.units) u.damaged = false;
  if (c.site) {
    const hex = state.hexes[c.site.hexKey];
    const defenders = c.enemies.filter((e) => e.fromGarrison);
    const won = defenders.every((e) => e.defeated);
    // Survivors that live at the site stay there, face up.
    const staying = defenders.filter((e) => !e.defeated && !e.temp).map((e) => ({ enemyId: e.enemyId, revealed: true }));
    if (c.site.kind === 'spawningGrounds' && !won) {
      // Fallen monsters are replaced by fresh face-down ones for the next visitor.
      for (const e of defenders.filter((d) => d.defeated)) {
        const id = drawEnemy(state, 'dungeon', rng);
        if (id) staying.push({ enemyId: id, revealed: false });
      }
    }
    if (staying.length) hex.garrison = staying; else delete hex.garrison;
    if (c.site.kind === 'city') {
      // One Shield on the city for every defender this hero brought down.
      const felled = defenders.filter((e) => e.defeated).length;
      if (felled) {
        hex.shields![p.id] = (hex.shields![p.id] ?? 0) + felled;
        if (!hex.shieldOrder!.includes(p.id)) hex.shieldOrder!.push(p.id);
      }
    }
    const first = hex.owner === undefined;
    if (won) {
      switch (c.site.kind) {
        case 'keep': hex.owner = p.id; break;
        case 'mageTower':
          hex.owner = p.id;
          p.rewards.push('spell');
          break;
        case 'den':
          hex.owner = p.id;
          rollCrystals(state, p, 2, rng);
          break;
        case 'spawningGrounds':
          hex.owner = p.id;
          p.rewards.push('artifact');
          rollCrystals(state, p, 3, rng);
          break;
        case 'dungeon':
          // A conquered dungeon can be fought again for Fame only.
          if (first) {
            hex.owner = p.id;
            const roll = rng.pick(['red', 'blue', 'green', 'white', 'gold', 'black']);
            p.rewards.push(roll === 'gold' || roll === 'black' ? 'spell' : 'artifact');
          }
          break;
        case 'tomb':
          if (first) {
            hex.owner = p.id;
            p.rewards.push('spell', 'artifact');
          }
          break;
        case 'monastery':
          hex.owner = p.id;
          hex.burned = true;
          p.rewards.push('artifact');
          break;
        case 'ruins': {
          const token = RUIN[hex.ruin!.token];
          hex.owner = p.id;
          delete hex.ruin;
          if (token.kind !== 'enemies') break;
          for (const reward of token.rewards) {
            if (reward === 'crystals4') applyOps(state, p, BASIC_COLORS.map((color) => ({ op: 'crystal', color })));
            else p.rewards.push(reward);
          }
          break;
        }
        case 'city': {
          // The city falls to whoever holds the most Shields; ties go to the first to place one.
          const shields = hex.shields!;
          hex.owner = [...hex.shieldOrder!].sort((a, b) => shields[b] - shields[a])[0];
          const fallen = Object.values(state.hexes).filter(cityConquered).length;
          // Once every city has fallen, each player (the conqueror included) gets one last turn.
          if (fallen >= state.cityCount && state.finalTurns === null) state.finalTurns = state.players.length + 1;
          break;
        }
      }
    } else if (c.from) {
      // A failed assault falls back to where it came from.
      p.q = c.from.q;
      p.r = c.from.r;
    }
  }
  p.actionDone = true;
  state.combat = null;
}

// ---------------------------------------------------------------- turn and round flow

/** Start-of-turn effects for the player about to act: a magical glade grants gold mana by day, black at night. */
function beginTurn(state: GameState): void {
  const p = state.players[state.turnOrder[state.turnIndex]];
  if (state.hexes[key(p.q, p.r)].site !== 'glade') return;
  if (state.time === 'day') p.goldTokens++;
  else p.blackTokens++;
}

function beginTurnsIfReady(state: GameState): void {
  if (state.tacticsQueue.length > 0 || state.pendingTactic) return;
  state.turnOrder = state.players.map((x) => x.id).sort((a, b) => state.players[a].tactic! - state.players[b].tactic!);
  state.turnIndex = 0;
  state.phase = 'turns';
  beginTurn(state);
}

/** First half of ending a turn: clear the table, take the space's benefit, queue rewards and level-ups. */
function beginEndOfTurn(state: GameState, p: Player, rng: Rng): void {
  const again = p.extraTurn;
  p.extraTurn = false;
  p.discard.push(...p.playArea);
  p.playArea = [];
  state.source.forEach((d, index) => {
    if (d.takenBy !== p.id) return;
    // A stolen die stays set aside until its mana has been used.
    if (index === p.stolenDie && !p.stolenUsed) return;
    if (index === p.stolenDie) p.stolenDie = null;
    if (!d.noReroll) rollDie(d, rng);
    d.takenBy = null;
    d.noReroll = false;
  });
  p.stolenUsed = p.manaSearchUsed = p.sparingDone = false;
  p.tokens = zeroColors();
  p.goldTokens = p.blackTokens = 0;
  // Noble Manners pays off only if the hero dealt with locals this turn.
  if (p.interacted) {
    p.fame += p.courtesyFame;
    changeReputation(p, p.courtesyReputation);
  }
  p.courtesyFame = p.courtesyReputation = 0;
  p.movePoints = p.influencePoints = p.healPoints = 0;
  p.diceUsed = p.extraDice = p.cardsUsed = p.actionsTaken = 0;
  p.rested = p.actionDone = p.interacted = p.plundered = false;
  p.terrain = { set: {}, reduce: [] };
  p.moveBonus = p.recruitDiscount = null;
  p.harvest = 0;
  p.harvestReady = p.noRecruit = false;
  p.unitsResistAll = p.diceLocked = p.goldAnytime = false;
  p.recruitFame = p.recruitReputation = 0;
  p.sidewaysBoost = null;
  for (const s of p.skills) s.usedThisTurn = false;
  // End-of-turn benefit of the space: a glade soothes one Wound, a mine yields a crystal.
  const here = state.hexes[key(p.q, p.r)];
  if (here.site === 'glade') {
    const pile = p.hand.includes(WOUND) ? p.hand : p.discard;
    if (pile.includes(WOUND)) pile.splice(pile.indexOf(WOUND), 1);
  }
  if (here.site === 'mine' && here.color) applyOps(state, p, [{ op: 'crystal', color: here.color }]);

  // Rewards won this turn are claimed now, then level-ups: every even level brings a Skill and an Advanced Action.
  p.pending = p.rewards.map((kind) => ({ kind }) as PendingChoice);
  p.rewards = [];
  const newLevel = levelFor(p.fame);
  for (let level = p.level + 1; level <= newLevel; level++) if (level % 2 === 0) p.pending.push({ kind: 'levelUp' });
  // Everything the choices will need is drawn now, while ending the turn, so the choices themselves turn nothing
  // up and stay open to take back until the turn is finished.
  for (const c of p.pending) {
    if (c.kind === 'artifact') c.options ??= [state.decks.artifacts.pop(), state.decks.artifacts.pop()].filter((id): id is string => !!id);
    if (c.kind === 'levelUp') c.skills ??= [p.skillDeck.pop(), p.skillDeck.pop()].filter((id): id is string => !!id);
  }
  p.level = newLevel;
  ({ armor: p.armor, handLimit: p.handLimit } = levelStats(p.level));
  state.endOfTurn = { playerId: p.id, again };
  continueEndOfTurn(state, rng);
}

/**
 * Work through the end-of-turn queue until a choice is needed. When it is empty, draw and pass the turn, unless
 * a choice was just made (`chosen`): then the turn waits for `finishTurn`, so the choices can be taken back.
 */
function continueEndOfTurn(state: GameState, rng: Rng, chosen = false): void {
  const { playerId, again } = state.endOfTurn!;
  const p = state.players[playerId];
  while (p.pending.length) {
    const head = p.pending[0];
    if (head.kind === 'artifact') {
      // Draw two Artifacts and keep one; the other goes under the deck.
      head.options ??= [state.decks.artifacts.pop(), state.decks.artifacts.pop()].filter((id): id is string => !!id);
      if (head.options.length > 1) return;
      if (head.options.length === 1) gainCard(p, head.options[0]);
    } else if (head.kind === 'levelUp') {
      head.skills ??= [p.skillDeck.pop(), p.skillDeck.pop()].filter((id): id is string => !!id);
      if (head.skills.length || state.commonSkills.length || state.offers.advanced.length) return;
    } else {
      const offer = head.kind === 'spell' ? state.offers.spells : head.kind === 'advancedAction' ? state.offers.advanced : state.offers.units;
      if (offer.length) return;
    }
    p.pending.shift();
  }
  if (chosen) {
    state.endOfTurn!.confirm = true;
    return;
  }
  finishEndOfTurn(state, rng);
}

/** The end of the end of turn: top up the offers cards were taken from, draw up to the hand limit, and pass. */
function finishEndOfTurn(state: GameState, rng: Rng): void {
  const { playerId, again, refill = [] } = state.endOfTurn!;
  const p = state.players[playerId];
  for (const which of refill) {
    const next = state.decks[which].pop();
    if (next) state.offers[which].push(next);
  }
  state.endOfTurn = null;

  // Planning (day tactic 4): one extra card when the hand still holds two or more.
  const planning = state.time === 'day' && p.tactic === 4 && p.hand.length >= 2 ? 1 : 0;
  // On or beside a keep you own: +1 per keep owned. On or beside a city: +2 for its leader, +1 with a Shield there.
  const near = [state.hexes[key(p.q, p.r)], ...neighbors(p.q, p.r).map(([q, r]) => state.hexes[key(q, r)])].filter(Boolean);
  const ownKeep = (h: Hex) => h.site === 'keep' && h.owner === p.id;
  const keeps = near.some(ownKeep) ? Object.values(state.hexes).filter(ownKeep).length : 0;
  const city = Math.max(0, ...near.filter(cityConquered).map((h) => (h.owner === p.id ? 2 : h.shields?.[p.id] ? 1 : 0)));
  drawCards(p, Math.max(0, p.handLimit + planning + Math.max(keeps, city) - p.hand.length));

  if (state.finalTurns !== null && --state.finalTurns <= 0) {
    state.phase = 'gameOver';
    return;
  }
  if (again) return beginTurn(state);
  if (state.endAnnouncedBy !== null) {
    state.finalTurnsLeft--;
    if (state.finalTurnsLeft <= 0) return endRound(state, rng);
  }
  state.turnIndex = (state.turnIndex + 1) % state.turnOrder.length;
  beginTurn(state);
}

function endRound(state: GameState, rng: Rng): void {
  const previousOrder = state.turnOrder;
  state.round++;
  state.endAnnouncedBy = null;
  state.finalTurnsLeft = 0;
  // The game ends with the last Round, or at once if a Round ends during the final turns.
  if (state.round > state.totalRounds || state.finalTurns !== null) {
    state.phase = 'gameOver';
    return;
  }
  state.time = state.time === 'day' ? 'night' : 'day';
  // Daylight shows what lies in every ruin.
  if (state.time === 'day') for (const hex of Object.values(state.hexes)) if (hex.ruin) hex.ruin.revealed = true;
  for (const p of state.players) {
    p.deck = rng.shuffle([...p.deck, ...p.hand, ...p.discard, ...p.playArea, ...p.tacticStore]);
    p.tacticStore = [];
    p.tacticFlipped = p.stolenUsed = p.extraTurn = p.manaSearchUsed = p.sparingDone = false;
    p.stolenDie = null;
    p.hand = [];
    p.discard = [];
    p.playArea = [];
    p.tactic = null;
    // Units ready themselves (Wounds stay) and once-a-Round Skills come back.
    for (const u of p.units) u.spent = false;
    for (const s of p.skills) s.flipped = false;
    drawCards(p, p.handLimit);
  }
  rollSource(state, rng);
  dealUnitOffer(state);
  // Each card offer loses its lowest card and gains a new one on top.
  for (const which of ['advanced', 'spells'] as const) {
    if (state.offers[which].length) state.decks[which].unshift(state.offers[which][0]);
    if (state.offers[which].length) takeFromOffer(state, which, 0);
  }
  state.phase = 'tactics';
  state.availableTactics = [1, 2, 3, 4, 5, 6];
  // Lowest Fame picks first; ties go to whoever acted later last round.
  state.tacticsQueue = state.players
    .map((p) => p.id)
    .sort((a, b) => state.players[a].fame - state.players[b].fame || previousOrder.indexOf(b) - previousOrder.indexOf(a));
}

// ---------------------------------------------------------------- applying actions

export interface ApplyResult {
  state: GameState;
  /** True when the action revealed hidden information or passed play, so it cannot be undone. */
  irreversible: boolean;
}

const RANDOM_OPS = new Set(['draw', 'rollWound', 'rollCrystals', 'dieCrystal', 'woundDraw']);

export function applyAction(prev: GameState, action: Action): ApplyResult {
  const wanted = JSON.stringify(action);
  if (!legalActions(prev).some((a) => JSON.stringify(a) === wanted)) throw new Error(`Illegal action: ${wanted}`);
  const state = clone(prev);
  const rng = new Rng(state);
  const p = state.players[currentPlayerId(state)!];
  const c = state.combat;
  let irreversible = false;

  switch (action.type) {
    case 'chooseTactic': {
      p.tactic = action.tactic;
      state.availableTactics = state.availableTactics.filter((t) => t !== action.tactic);
      state.tacticsQueue.shift();
      // Great Start (day tactic 5): draw two cards straight away.
      if (state.time === 'day' && action.tactic === 5) drawCards(p, 2);
      // Rethink, Mana Steal and Preparation each need a choice before play moves on.
      const kind =
        state.time === 'day' ? (action.tactic === 2 ? 'rethink' : action.tactic === 3 ? 'manaSteal' : null)
        : action.tactic === 5 && p.deck.length > 0 ? 'preparation' : null;
      if (kind) state.pendingTactic = { playerId: p.id, kind };
      else beginTurnsIfReady(state);
      irreversible = true;
      break;
    }
    case 'rethink': {
      const chosen = new Set(action.handIndices);
      p.discard.push(...p.hand.filter((_, i) => chosen.has(i)));
      p.hand = p.hand.filter((_, i) => !chosen.has(i));
      drawCards(p, chosen.size);
      p.deck = rng.shuffle([...p.deck, ...p.discard]);
      p.discard = [];
      state.pendingTactic = null;
      beginTurnsIfReady(state);
      irreversible = true;
      break;
    }
    case 'stealDie':
      state.source[action.index].takenBy = p.id;
      p.stolenDie = action.index;
      state.pendingTactic = null;
      beginTurnsIfReady(state);
      break;
    case 'prepare':
      p.deck.splice(p.deck.indexOf(action.card), 1);
      p.hand.push(action.card);
      rng.shuffle(p.deck);
      state.pendingTactic = null;
      beginTurnsIfReady(state);
      irreversible = true;
      break;
    case 'rightMoment':
      p.tacticFlipped = true;
      p.extraTurn = true;
      break;
    case 'longNight':
      rng.shuffle(p.discard);
      p.deck = p.discard.splice(0, 3);
      p.tacticFlipped = true;
      irreversible = true;
      break;
    case 'manaSearch':
      for (const i of action.dice) rollDie(state.source[i], rng);
      p.manaSearchUsed = true;
      irreversible = true;
      break;
    case 'meditate': {
      const chosen = new Set(action.handIndices);
      p.deck.push(...p.hand.filter((_, i) => chosen.has(i)));
      p.hand = p.hand.filter((_, i) => !chosen.has(i));
      rng.shuffle(p.deck);
      drawCards(p, chosen.size);
      p.tacticFlipped = true;
      irreversible = true;
      break;
    }
    case 'sparingPower':
      if (action.choice === 'stash') p.tacticStore.push(p.deck.pop()!);
      else {
        p.hand.push(...p.tacticStore);
        p.tacticStore = [];
        p.tacticFlipped = true;
      }
      p.sparingDone = true;
      irreversible = true;
      break;
    case 'playCard': {
      const [cardId] = p.hand.splice(action.handIndex, 1);
      const sideways = action.mode.startsWith('sideways');
      // An Artifact used for its strong effect is thrown away for good.
      if (!(CARDS[cardId].type === 'artifact' && action.mode === 'strong')) p.playArea.push(cardId);
      if (sideways && p.sidewaysBoost) {
        // Who Needs Magic? at full value rules out Source dice for the rest of the turn.
        if (p.sidewaysBoost.noDiceValue && p.diceUsed === 0) p.diceLocked = true;
        p.sidewaysBoost = null;
      }
      // Tirelessness: a later card that gives Move gives 1 more.
      if (p.moveBonus && action.ops.some((o) => o.op === 'move')) {
        p.movePoints++;
        if (!p.moveBonus.persistent) p.moveBonus = null;
      }
      applyOps(state, p, action.ops);
      p.cardsUsed++;
      p.actionsTaken++;
      irreversible = action.ops.some((o) => RANDOM_OPS.has(o.op));
      break;
    }
    case 'harvest': {
      const [cardId] = p.hand.splice(action.handIndex, 1);
      p.discard.push(cardId);
      applyOps(state, p, [{ op: 'crystal', color: CARDS[cardId].color! }]);
      p.harvest--;
      p.harvestReady = false;
      break;
    }
    case 'useUnit': {
      const u = p.units[action.unit];
      u.spent = true;
      applyOps(state, p, action.ops);
      if (UNIT_ABILITIES[u.id][action.ability].woundsSelf) u.wounds = 1;
      p.actionsTaken++;
      irreversible = action.ops.some((o) => RANDOM_OPS.has(o.op));
      break;
    }
    case 'useSkill': {
      const s = p.skills.find((x) => x.id === action.skill)!;
      if (SKILL[s.id].frequency !== 'turn') s.flipped = true;
      s.usedThisTurn = true;
      applyOps(state, p, action.ops);
      irreversible = action.ops.some((o) => RANDOM_OPS.has(o.op));
      break;
    }
    case 'healUnit':
      p.healPoints -= UNIT[p.units[action.unit].id].level;
      p.units[action.unit].wounds--;
      break;
    case 'rest':
      // Standard Rest: one non-Wound card goes, and the Wounds in hand with it.
      p.discard.push(...p.hand.splice(action.handIndex, 1));
      p.discard.push(...p.hand.filter((cardId) => cardId === WOUND));
      p.hand = p.hand.filter((cardId) => cardId !== WOUND);
      p.rested = true;
      p.cardsUsed++;
      p.actionsTaken++;
      break;
    case 'slowRecovery':
      p.hand.splice(p.hand.indexOf(WOUND), 1);
      p.discard.push(WOUND);
      p.rested = true;
      p.cardsUsed++;
      p.actionsTaken++;
      break;
    case 'move': {
      const before = adjacentEnemies(state, p.q, p.r);
      const [fromQ, fromR] = [p.q, p.r];
      p.movePoints -= terrainCost(state, p, state.hexes[key(action.q, action.r)].terrain)!;
      p.terrain.once = null;
      p.harvestReady = p.harvest > 0;
      p.q = action.q;
      p.r = action.r;
      p.actionsTaken++;
      // Skirting a rampaging enemy (adjacent before and after the step) provokes it and ends movement.
      const provoked = rampagers(state, adjacentEnemies(state, p.q, p.r).filter((k) => before.includes(k)));
      const dest = state.hexes[key(p.q, p.r)];
      if (isAssault(dest, p)) {
        // Every assault costs Reputation. Provoked rampaging enemies join in, outside the walls.
        changeReputation(p, -1);
        let garrison =
          dest.site === 'city' ? (dest.garrison ?? []).map((g) => cityDefender(g.enemyId, dest.color!))
          : (dest.garrison ?? []).map((g) => combatant(g.enemyId, { fromGarrison: true, siteFortified: true }));
        if (dest.site === 'keep' && dest.owner !== undefined) {
          // An absent owner's keep is held by a random garrison, worth half Fame.
          const id = drawEnemy(state, 'keep', rng);
          garrison = id ? [combatant(id, { fromGarrison: true, siteFortified: true, temp: true, halfFame: true })] : [];
          irreversible = true;
        }
        if (dest.garrison?.some((g) => !g.revealed)) irreversible = true;
        startCombat(state, p, [...garrison, ...provoked], {
          site: { hexKey: key(p.q, p.r), kind: dest.site! }, from: { q: fromQ, r: fromR },
        });
      } else if (provoked.length) startCombat(state, p, provoked);
      break;
    }
    case 'explore':
      p.movePoints -= EXPLORE_COST;
      placeTile(state, state.tileStack.pop()!, action.i, action.j, rng);
      p.actionsTaken++;
      irreversible = true;
      break;
    case 'challenge':
      startCombat(state, p, rampagers(state, action.targets));
      p.actionsTaken++;
      break;
    case 'enterSite': {
      const hex = state.hexes[key(p.q, p.r)];
      p.actionsTaken++;
      irreversible = true;
      const site = { hexKey: key(p.q, p.r), kind: hex.site! };
      const drawn = (groups: EnemyGroup[]) =>
        groups.map((g) => drawEnemy(state, g, rng)).filter((id): id is string => id !== null);
      if (hex.site === 'dungeon' || hex.site === 'tomb') {
        // A fresh monster each visit, fought alone in the dark: brown in a dungeon, a Draconum in a tomb.
        const ids = drawn([hex.site === 'tomb' ? 'draconum' : 'dungeon']);
        startCombat(state, p, ids.map((id) => combatant(id, { fromGarrison: true, temp: true })), { site, nightRules: true, noUnits: true });
        break;
      }
      if (hex.site === 'ruins') {
        const wasHidden = !hex.ruin!.revealed;
        hex.ruin!.revealed = true;
        const token = RUIN[hex.ruin!.token];
        if (token.kind === 'altar') {
          // Turning over a hidden altar uses the action; a visible one takes its tribute for Fame.
          if (!wasHidden) {
            applyOps(state, p, altarPayment(state, p, token.color)!.map((payment) => ({ op: 'pay', payment })));
            p.fame += ALTAR_FAME;
            hex.owner = p.id;
            delete hex.ruin;
          }
          p.movePoints = p.influencePoints = 0;
          p.actionDone = true;
          break;
        }
        hex.garrison ??= drawn(token.enemies).map((enemyId) => ({ enemyId, revealed: true }));
      }
      // Spawning grounds hold two monsters; those already waiting are fought first.
      if (hex.site === 'spawningGrounds') hex.garrison ??= drawn(['dungeon', 'dungeon']).map((enemyId) => ({ enemyId, revealed: true }));
      startCombat(state, p, (hex.garrison ?? []).map((g) => combatant(g.enemyId, { fromGarrison: true })), { site });
      break;
    }
    case 'burnMonastery': {
      changeReputation(p, -3);
      const id = drawEnemy(state, 'mageTower', rng);
      startCombat(state, p, id ? [combatant(id, { fromGarrison: true, temp: true })] : [], {
        site: { hexKey: key(p.q, p.r), kind: 'monastery' }, noUnits: true,
      });
      p.actionsTaken++;
      irreversible = true;
      break;
    }
    case 'buyHealing': {
      const hex = state.hexes[key(p.q, p.r)];
      interact(p, hex, hex.site === 'village' ? HEALING_COST.village : HEALING_COST.monastery);
      applyOps(state, p, [{ op: 'heal', n: 1 }]);
      break;
    }
    case 'recruit': {
      const hex = state.hexes[key(p.q, p.r)];
      const [id] = state.offers.units.splice(action.index, 1);
      // Ruthless Coercion: the first recruit is cheaper, at a cost in Reputation.
      interact(p, hex, Math.max(0, UNIT[id].cost - (p.recruitDiscount?.amount ?? 0)));
      if (p.recruitDiscount) changeReputation(p, p.recruitDiscount.reputation);
      p.recruitDiscount = null;
      if (action.disband !== undefined) p.units.splice(action.disband, 1);
      p.units.push({ id, spent: false, wounds: 0, damaged: false });
      // Heroic Tale: Fame and Reputation for each Unit recruited this turn.
      p.fame += p.recruitFame;
      changeReputation(p, p.recruitReputation);
      break;
    }
    case 'buy': {
      const hex = state.hexes[key(p.q, p.r)];
      if (action.item === 'spell') {
        interact(p, hex, SPELL_COST);
        applyOps(state, p, [{ op: 'pay', payment: action.payment! }]);
        gainCard(p, takeFromOffer(state, 'spells', action.index!));
      } else if (action.item === 'advancedAction') {
        interact(p, hex, ADVANCED_ACTION_COST);
        gainCard(p, takeFromOffer(state, 'advanced', action.index!));
      } else {
        // A bought Artifact is drawn at end of turn, like one won in combat.
        interact(p, hex, ARTIFACT_COST);
        p.rewards.push('artifact');
      }
      irreversible = true;
      break;
    }
    case 'plunder':
      drawCards(p, 2);
      changeReputation(p, -1);
      p.plundered = true;
      irreversible = true;
      break;
    case 'chooseCrystal':
      applyOps(state, p, [{ op: 'crystal', color: action.color }]);
      p.pendingCrystals--;
      break;
    case 'attack':
      for (const i of action.targets) c!.enemies[i].defeated = true;
      // An attack's leftover points are wasted.
      c!.points.ranged = zeroPool();
      c!.points.siege = zeroPool();
      if (c!.phase === 'attack') c!.points.melee = zeroPool();
      break;
    case 'block': {
      const e = c!.enemies[action.target];
      e.blocked = true;
      // Extras riding on this block: Ice Shield weakens the enemy, Burning Shield strikes back or destroys it.
      e.armorMod += c!.blockArmor;
      if (c!.blockDestroys) e.defeated = true;
      c!.points.melee.fire += c!.blockFireAttack;
      clearBlock(c!);
      break;
    }
    case 'assignDamage': {
      const d = c!.damage!;
      const e = c!.enemies[d.enemy];
      if (action.to < 0) {
        heroTakes(p, c!, e, d.remaining);
        d.remaining = 0;
      } else d.remaining = unitTakes(p, e, action.to, d.remaining);
      nextDamage(state, p, c!);
      break;
    }
    case 'endPhase': {
      irreversible = true;
      if (c!.phase === 'attack' || standing(c!).length === 0) {
        finishCombat(state, p, c!, rng);
        break;
      }
      if (c!.phase === 'ranged') {
        c!.points.ranged = zeroPool();
        c!.points.siege = zeroPool();
        // Summoners call a dungeon monster to attack in their place.
        for (const i of standing(c!)) {
          const e = c!.enemies[i];
          if (attackerDef(e).abilities.includes('summon')) e.summonedId = drawEnemy(state, 'dungeon', rng);
        }
        c!.phase = 'block';
        break;
      }
      clearBlock(c!);
      nextDamage(state, p, c!);
      break;
    }
    case 'announceEndOfRound':
      state.endAnnouncedBy = p.id;
      state.finalTurnsLeft = state.players.length - 1;
      if (state.finalTurnsLeft === 0) endRound(state, rng);
      else {
        state.turnIndex = (state.turnIndex + 1) % state.turnOrder.length;
        beginTurn(state);
      }
      irreversible = true;
      break;
    case 'endTurn':
      beginEndOfTurn(state, p, rng);
      irreversible = true;
      break;
    case 'claim': {
      // A choice made at the end of the turn can be taken back until the turn is finished, as long as it turns
      // nothing new face up. So an offer is topped up only when the turn is finished, unless a later choice this
      // turn takes from the same offer; and drawing the next choice's Skills or Artifacts cannot be undone.
      const head = p.pending.shift()!;
      const offerDecks = () => state.decks.advanced.length + state.decks.spells.length;
      const before = offerDecks();
      const take = (which: 'advanced' | 'spells', index: number): string => {
        const later = p.pending.some((c) => (which === 'spells' ? c.kind === 'spell' : c.kind === 'advancedAction' || c.kind === 'levelUp'));
        if (later) return takeFromOffer(state, which, index);
        const [id] = state.offers[which].splice(index, 1);
        (state.endOfTurn!.refill ??= []).push(which);
        return id;
      };
      if (head.kind === 'spell' && action.index >= 0) gainCard(p, take('spells', action.index));
      if (head.kind === 'advancedAction' && action.index >= 0) gainCard(p, take('advanced', action.index));
      if (head.kind === 'artifact') {
        gainCard(p, head.options![action.index]);
        state.decks.artifacts.unshift(...head.options!.filter((_, i) => i !== action.index));
      }
      if (head.kind === 'unit' && action.index >= 0) {
        const [id] = state.offers.units.splice(action.index, 1);
        if (action.disband !== undefined) p.units.splice(action.disband, 1);
        p.units.push({ id, spent: false, wounds: 0, damaged: false });
      }
      if (head.kind === 'levelUp') {
        const revealed = head.skills ?? [];
        if (action.skill) {
          // The Skill you take stays with you; any others just revealed join the common offer.
          state.commonSkills = state.commonSkills.filter((id) => id !== action.skill);
          state.commonSkills.push(...revealed.filter((id) => id !== action.skill));
          p.skills.push({ id: action.skill, flipped: false, usedThisTurn: false });
        }
        if (action.index >= 0) gainCard(p, take('advanced', action.index));
      }
      const drawn = () => state.decks.artifacts.length + p.skillDeck.length;
      const pile = drawn();
      continueEndOfTurn(state, rng, true);
      irreversible = offerDecks() !== before || drawn() !== pile;
      break;
    }
    case 'finishTurn': {
      irreversible = true;
      finishEndOfTurn(state, rng);
      break;
    }
  }
  // Garrisons next to the hero who just acted are turned face up.
  if (state.phase === 'turns') {
    const hidden = () => JSON.stringify(Object.values(state.hexes).map((h) => h.garrison));
    const beforeReveal = hidden();
    revealNearby(state, state.players[p.id]);
    if (hidden() !== beforeReveal) irreversible = true;
  }
  return { state, irreversible };
}

// ---------------------------------------------------------------- scoring

export interface Score {
  playerId: number;
  fame: number;
  knowledge: number;
  loot: number;
  leader: number;
  conqueror: number;
  adventurer: number;
  beating: number;
  cities: number;
  titles: number;
  total: number;
}

const ADVENTURE_SITES = new Set(['den', 'spawningGrounds', 'dungeon', 'tomb', 'ruins']);

/** Final scores: Fame, the standard achievements with their titles, and Full Conquest city points. */
export function scoreGame(state: GameState): Score[] {
  const hexes = Object.values(state.hexes);
  const scores = state.players.map((p): Score => {
    const cards = [...p.deck, ...p.hand, ...p.discard, ...p.playArea, ...p.tacticStore];
    const count = (type: string) => cards.filter((id) => CARDS[id].type === type).length;
    const crystals = BASIC_COLORS.reduce((n, color) => n + p.crystals[color], 0);
    const owned = (sites: (s: string) => boolean) => hexes.filter((h) => h.owner === p.id && h.site && sites(h.site)).length;
    const led = hexes.filter((h) => cityConquered(h) && h.owner === p.id).length;
    const shielded = hexes.filter((h) => cityConquered(h) && h.owner !== p.id && h.shields?.[p.id]).length;
    return {
      playerId: p.id,
      fame: p.fame,
      knowledge: 2 * count('spell') + count('advanced'),
      loot: 2 * count('artifact') + Math.floor(crystals / 2),
      // Wounded Units count for half their level, rounded down.
      leader: p.units.reduce((n, u) => n + (u.wounds ? Math.floor(UNIT[u.id].level / 2) : UNIT[u.id].level), 0),
      conqueror: 2 * owned((s) => s === 'keep' || s === 'mageTower' || s === 'monastery'),
      adventurer: 2 * owned((s) => ADVENTURE_SITES.has(s)),
      beating: -2 * count('wound'),
      // 7 Fame for each city led, 4 for each other city with one of your Shields.
      cities: 7 * led + 4 * shielded,
      titles: 0,
      total: 0,
    };
  });
  // Title for the best in each category: +3 alone, +1 each when tied (nothing if the best is zero).
  const title = (field: 'knowledge' | 'loot' | 'leader' | 'conqueror' | 'adventurer' | 'cities', alone = 3, tied = 1) => {
    const best = Math.max(...scores.map((s) => s[field]));
    if (best <= 0) return;
    const winners = scores.filter((s) => s[field] === best);
    for (const s of winners) s.titles += winners.length === 1 ? alone : tied;
  };
  (['knowledge', 'loot', 'leader', 'conqueror', 'adventurer'] as const).forEach((f) => title(f));
  title('cities', 5, 2);
  // Greatest Beating: the hero with the most Wounds loses 3 more, or 1 each when tied.
  const worst = Math.min(...scores.map((s) => s.beating));
  if (worst < 0) {
    const losers = scores.filter((s) => s.beating === worst);
    for (const s of losers) s.titles -= losers.length === 1 ? 3 : 1;
  }
  for (const s of scores) s.total = s.fame + s.knowledge + s.loot + s.leader + s.conqueror + s.adventurer + s.beating + s.cities + s.titles;
  return scores;
}

// ---------------------------------------------------------------- hidden information

/** The state as one player may see it: other hands, deck orders, face-down tokens and unseen piles are hidden. */
export function viewFor(state: GameState, playerId: number) {
  const { rngState: _r, seed: _s, tileStack, players, enemyPiles, hexes, ruinPile, decks, ...rest } = clone(state);
  for (const hex of Object.values(hexes)) {
    hex.garrison = hex.garrison?.map((g) => (g.revealed ? g : { enemyId: 'hidden', revealed: false }));
    if (!hex.garrison) delete hex.garrison;
    if (hex.ruin && !hex.ruin.revealed) hex.ruin.token = 'hidden';
  }
  return {
    ...rest,
    hexes,
    tilesRemaining: tileStack.length,
    nextTileKind: tileStack.length ? tileStack[tileStack.length - 1].kind : null,
    enemyPileCounts: Object.fromEntries(GROUPS.map((g) => [g, enemyPiles[g].draw.length])),
    deckCounts: Object.fromEntries(Object.entries(decks).map(([k, v]) => [k, v.length])),
    ruinsRemaining: ruinPile.length,
    players: players.map(({ deck, hand, tacticStore, skillDeck, ...p }) => ({
      ...p,
      tacticStoreCount: tacticStore.length,
      deckCount: deck.length,
      handCount: hand.length,
      hand: p.id === playerId ? hand : null,
    })),
  };
}

// ---------------------------------------------------------------- session with undo

/** Wraps the pure engine with take-backs: a turn can be unwound until something hidden is revealed. */
export class Game {
  private history: GameState[] = [];
  constructor(public state: GameState) {}

  legal(): Action[] {
    return legalActions(this.state);
  }

  act(action: Action): void {
    const result = applyAction(this.state, action);
    if (result.irreversible) this.history = [];
    else this.history.push(this.state);
    this.state = result.state;
  }

  canUndo(): boolean {
    return this.history.length > 0;
  }

  undo(): void {
    const prev = this.history.pop();
    if (!prev) throw new Error('Nothing to undo');
    this.state = prev;
  }
}
