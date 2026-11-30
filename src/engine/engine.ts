import {
  BASE_HAND_LIMIT, BASIC_DECK, CARDS, EXPLORE_COST, MAX_CRYSTALS, MAX_REPUTATION, WOUND,
  levelFor, levelStats, moveCost,
} from './content';
import { ENEMIES, type Element, type EnemyDef, type EnemyGroup } from './enemies';
import { adjacent, key, neighbors, slotHexes, slotInWedge } from './hex';
import { Rng } from './rng';
import { CORE_TILES, COUNTRYSIDE_TILES, START_TILE_A } from './tiles';
import {
  BASIC_COLORS, DIE_FACES,
  type Action, type BasicColor, type Combat, type Die, type Effect, type GameState, type Op, type Payment,
  type Player, type Pool, type SetupOptions, type TileDef,
} from './types';

const clone = <T>(x: T): T => structuredClone(x);
const isBasic = (c: string): c is BasicColor => (BASIC_COLORS as string[]).includes(c);
const zeroColors = (): Record<BasicColor, number> => ({ red: 0, blue: 0, green: 0, white: 0 });
const zeroPool = (): Pool => ({ physical: 0, fire: 0, ice: 0, coldFire: 0 });
const ELEMENTS: Element[] = ['physical', 'fire', 'ice', 'coldFire'];
const ENEMY: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));
const GROUPS: EnemyGroup[] = ['orc', 'keep', 'mageTower', 'dungeon', 'city', 'draconum'];

// ---------------------------------------------------------------- setup

export function createGame(options: SetupOptions): GameState {
  if (options.players.length < 1 || options.players.length > 4) throw new Error('1-4 players');
  const state: GameState = {
    seed: options.seed,
    rngState: options.seed | 0,
    phase: 'tactics',
    round: 1,
    totalRounds: options.totalRounds ?? 6,
    time: 'day',
    players: [],
    tacticsQueue: [],
    availableTactics: [1, 2, 3, 4, 5, 6],
    turnOrder: [],
    turnIndex: 0,
    endAnnouncedBy: null,
    finalTurnsLeft: 0,
    source: [],
    hexes: {},
    placedTiles: {},
    tileStack: [],
    combat: null,
    pendingTactic: null,
    enemyPiles: Object.fromEntries(GROUPS.map((g) => [g, { draw: [], discard: [] }])) as unknown as GameState['enemyPiles'],
  };
  const rng = new Rng(state);

  options.players.forEach((p, id) => {
    const player: Player = {
      id, name: p.name, hero: p.hero, controller: p.controller,
      q: 0, r: 0, fame: 0, reputation: 0, level: 1, armor: levelStats(1).armor, handLimit: BASE_HAND_LIMIT,
      deck: rng.shuffle([...BASIC_DECK]), hand: [], discard: [], playArea: [],
      crystals: zeroColors(), tactic: null, tacticFlipped: false, tacticStore: [],
      stolenDie: null, stolenUsed: false, extraTurn: false, manaSearchUsed: false, sparingDone: false,
      tokens: zeroColors(), movePoints: 0, influencePoints: 0,
      diceUsed: 0, extraDice: 0, cardsUsed: 0, actionsTaken: 0, rested: false, actionDone: false,
    };
    drawCards(player, player.handLimit);
    state.players.push(player);
  });

  state.source = Array.from({ length: options.players.length + 2 }, () => ({
    color: 'red' as const, takenBy: null, noReroll: false,
  }));
  rollSource(state, rng);

  for (const g of GROUPS) {
    state.enemyPiles[g].draw = rng.shuffle(ENEMIES.filter((e) => e.group === g).flatMap((e) => Array(e.copies).fill(e.id)));
  }

  placeTile(state, START_TILE_A, 0, 0, rng);
  // Full Conquest counts: 8/9/11 countryside for 2/3/4 heroes, one city per hero, one fewer plain core tile.
  const n = options.players.length;
  const countryside = options.countrysideTiles ?? (n >= 4 ? 11 : n === 3 ? 9 : 8);
  const cities = options.cityTiles ?? n;
  const nonCities = options.nonCityTiles ?? n - 1;
  const core = rng.shuffle([
    ...rng.shuffle(CORE_TILES.filter((t) => t.city)).slice(0, cities),
    ...rng.shuffle(CORE_TILES.filter((t) => !t.city)).slice(0, nonCities),
  ]);
  // Top of the stack is the end of the array: countryside comes off first, then core.
  state.tileStack = clone([...core, ...rng.shuffle([...COUNTRYSIDE_TILES]).slice(0, countryside).reverse()]);

  state.tacticsQueue = rng.shuffle(state.players.map((p) => p.id));
  return state;
}

function drawCards(player: Player, n: number): void {
  for (let k = 0; k < n && player.deck.length > 0; k++) player.hand.push(player.deck.pop()!);
}

function rollDie(die: Die, rng: Rng): void {
  die.color = rng.pick(DIE_FACES);
}

/** Roll every die, then re-roll gold and black ones until at least half show a basic colour. */
function rollSource(state: GameState, rng: Rng): void {
  for (const d of state.source) {
    d.takenBy = null;
    d.noReroll = false;
    rollDie(d, rng);
  }
  const enough = () => state.source.filter((d) => isBasic(d.color)).length * 2 >= state.source.length;
  while (!enough()) for (const d of state.source) if (!isBasic(d.color)) rollDie(d, rng);
}

/** Draw an enemy token, reshuffling the discards when the pile runs out. Null if every token is in play. */
function drawEnemy(state: GameState, group: EnemyGroup, rng: Rng): string | null {
  const pile = state.enemyPiles[group];
  if (pile.draw.length === 0) {
    pile.draw = rng.shuffle(pile.discard);
    pile.discard = [];
  }
  return pile.draw.pop() ?? null;
}

function placeTile(state: GameState, tile: TileDef, i: number, j: number, rng: Rng): void {
  slotHexes(i, j).forEach(([q, r], idx) => {
    const { unsure: _unsure, ...h } = tile.hexes[idx];
    const hex = { q, r, tileId: tile.id, ...h };
    // Rampaging enemies are revealed face up as soon as their tile appears.
    const enemy = h.rampaging ? drawEnemy(state, h.rampaging, rng) : null;
    state.hexes[key(q, r)] = enemy ? { ...hex, enemy } : hex;
  });
  state.placedTiles[key(i, j)] = tile.id;
}

// ---------------------------------------------------------------- queries

export function currentPlayerId(state: GameState): number | null {
  if (state.pendingTactic) return state.pendingTactic.playerId;
  if (state.phase === 'tactics') return state.tacticsQueue[0] ?? null;
  if (state.phase === 'turns') return state.turnOrder[state.turnIndex];
  return null;
}

function paymentOptions(state: GameState, p: Player, color: BasicColor): Payment[] {
  const out: Payment[] = [];
  if (p.tokens[color] > 0) out.push({ from: 'token', color });
  if (p.crystals[color] > 0) out.push({ from: 'crystal', color });
  if (p.stolenDie !== null && !p.stolenUsed && state.source[p.stolenDie].color === color) {
    out.push({ from: 'stolen', index: p.stolenDie, as: color });
  }
  if (p.diceUsed < 1 + p.extraDice) {
    const seen = new Set<string>();
    state.source.forEach((d, index) => {
      if (d.takenBy !== null || seen.has(d.color)) return;
      // Gold stands in for any basic colour by day and is depleted at night.
      if (d.color === color || (d.color === 'gold' && state.time === 'day')) {
        seen.add(d.color);
        out.push({ from: 'die', index, as: color });
      }
    });
  }
  return out;
}

/** Every concrete way to resolve an effect right now. An empty list means it cannot be played. */
function resolutions(state: GameState, p: Player, effect: Effect): Op[][] {
  const phase = state.combat?.phase ?? null;
  switch (effect.kind) {
    // Move and Influence do nothing once a fight has started.
    case 'move': return phase ? [] : [[{ op: 'move', n: effect.amount }]];
    case 'influence': return phase ? [] : [[{ op: 'influence', n: effect.amount }]];
    case 'draw': return [[{ op: 'draw', n: effect.amount }]];
    case 'reputation': return [[{ op: 'reputation', n: effect.amount }]];
    case 'extraDie': return [[{ op: 'extraDie' }]];
    // No healing during combat.
    case 'heal': return !phase && p.hand.includes(WOUND) ? [[{ op: 'heal', n: effect.amount }]] : [];
    case 'attack':
      if (effect.ranged) {
        return phase === 'ranged' || phase === 'attack'
          ? [[{ op: 'attack', n: effect.amount, kind: 'ranged', element: 'physical' }]] : [];
      }
      return phase === 'attack' ? [[{ op: 'attack', n: effect.amount, kind: 'melee', element: 'physical' }]] : [];
    case 'block': return phase === 'block' ? [[{ op: 'block', n: effect.amount, element: 'physical' }]] : [];
    case 'unimplemented': return [];
    case 'gainToken': return effect.colors.map((color) => [{ op: 'token', color } as Op]);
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
      p.hand.forEach((card, handIndex) => {
        if (card === WOUND || seen.has(card)) return;
        seen.add(card);
        for (const gain of gains) out.push([{ op: 'discard', handIndex }, gain]);
      });
      return out;
    }
    case 'choice': return effect.options.flatMap((o) => resolutions(state, p, o));
    case 'all':
      return effect.effects.reduce<Op[][]>(
        (acc, e) => acc.flatMap((prefix) => resolutions(state, p, e).map((r) => [...prefix, ...r])),
        [[]],
      );
  }
}

function exploreTargets(state: GameState, p: Player): [number, number][] {
  if (state.tileStack.length === 0 || p.movePoints < EXPLORE_COST) return [];
  const out: [number, number][] = [];
  // Any empty slot the hero can touch lies next to an occupied one.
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
    case 'preparation': return [...new Set(p.deck)].sort().map((card) => ({ type: 'prepare', card }));
  }
}

function cardActions(state: GameState, p: Player): Action[] {
  const actions: Action[] = [];
  const phase = state.combat?.phase ?? null;
  const seen = new Set<string>();
  p.hand.forEach((cardId, handIndex) => {
    if (cardId === WOUND || seen.has(cardId)) return;
    seen.add(cardId);
    const card = CARDS[cardId];
    if (phase === null) {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysMove', ops: [{ op: 'move', n: 1 }] });
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysInfluence', ops: [{ op: 'influence', n: 1 }] });
    } else if (phase === 'attack') {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysAttack', ops: [{ op: 'attack', n: 1, kind: 'melee', element: 'physical' }] });
    } else if (phase === 'block') {
      actions.push({ type: 'playCard', handIndex, mode: 'sidewaysBlock', ops: [{ op: 'block', n: 1, element: 'physical' }] });
    }

    // Resolve against the state as it will be once the card has left the hand.
    const after = clone(state);
    const ap = after.players[p.id];
    ap.hand.splice(handIndex, 1);
    for (const ops of resolutions(after, ap, card.basic)) actions.push({ type: 'playCard', handIndex, mode: 'basic', ops });
    for (const payment of paymentOptions(after, ap, card.color!)) {
      const paid = clone(after);
      applyOps(paid, paid.players[p.id], [{ op: 'pay', payment }]);
      for (const ops of resolutions(paid, paid.players[p.id], card.strong)) {
        actions.push({ type: 'playCard', handIndex, mode: 'strong', ops: [{ op: 'pay', payment }, ...ops] });
      }
    }
    if (phase === null && p.actionsTaken === 0) actions.push({ type: 'rest', handIndex });
  });
  return actions;
}

// ---------------------------------------------------------------- combat maths

/** The token an enemy fights with in the block and damage phases: itself, or what it summoned. */
function attacker(e: Combat['enemies'][number]): EnemyDef {
  return ENEMY[e.summonedId ?? e.enemyId];
}

/** Efficient points count in full; inefficient ones are pooled, halved and rounded down. */
function effective(pools: Pool[], inefficient: (el: Element) => boolean): number {
  let full = 0;
  let halved = 0;
  for (const pool of pools) for (const el of ELEMENTS) if (inefficient(el)) halved += pool[el]; else full += pool[el];
  return full + Math.floor(halved / 2);
}

function canDefeat(c: Combat, targets: number[]): boolean {
  const defs = targets.map((i) => ENEMY[c.enemies[i].enemyId]);
  // Before the block phase only ranged and siege attacks count, and fortified enemies need siege.
  const pools =
    c.phase === 'attack' ? [c.points.melee, c.points.ranged, c.points.siege]
    : defs.some((d) => d.abilities.includes('fortified')) ? [c.points.siege]
    : [c.points.ranged, c.points.siege];
  const resisted = (el: Element) =>
    el === 'coldFire'
      ? defs.some((d) => d.resistances.includes('fire') && d.resistances.includes('ice'))
      : defs.some((d) => d.resistances.includes(el));
  const armor = defs.reduce((s, d) => s + d.armor, 0);
  return effective(pools, resisted) >= armor;
}

function canBlock(c: Combat, target: number): boolean {
  const def = attacker(c.enemies[target]);
  if (!def.attack) return false;
  const el = def.attack.element;
  const inefficient = (b: Element) =>
    el === 'physical' ? false
    : el === 'fire' ? !(b === 'ice' || b === 'coldFire')
    : el === 'ice' ? !(b === 'fire' || b === 'coldFire')
    : b !== 'coldFire';
  // Swift enemies need twice the block.
  const needed = def.attack.value * (def.abilities.includes('swift') ? 2 : 1);
  return effective([c.points.block], inefficient) >= needed;
}

// ---------------------------------------------------------------- legal actions

export function legalActions(state: GameState): Action[] {
  const pid = currentPlayerId(state);
  if (pid === null) return [];
  const p = state.players[pid];
  if (state.pendingTactic) return pendingTacticActions(state, p);
  if (state.phase === 'tactics') return state.availableTactics.map((tactic) => ({ type: 'chooseTactic', tactic }));

  const c = state.combat;
  if (c) {
    const actions = cardActions(state, p);
    const standing = c.enemies.map((e, i) => (e.defeated ? -1 : i)).filter((i) => i >= 0);
    if (c.phase === 'block') {
      for (const i of standing) if (!c.enemies[i].blocked && canBlock(c, i)) actions.push({ type: 'block', target: i });
    } else {
      for (const targets of subsets(standing)) if (canDefeat(c, targets)) actions.push({ type: 'attack', targets });
    }
    actions.push({ type: 'endPhase' });
    return actions;
  }

  const night = state.time === 'night';
  const unused = !p.tacticFlipped;
  // The Right Moment (day 6): once a day, book another turn straight after this one.
  const rightMoment: Action[] =
    !night && p.tactic === 6 && unused && state.endAnnouncedBy === null ? [{ type: 'rightMoment' }] : [];
  if (p.rested || p.actionDone) return [...rightMoment, { type: 'endTurn' }];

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
  const playable = p.hand.some((card) => card !== WOUND);
  const freshTurn = p.actionsTaken === 0;
  const canAnnounce = freshTurn && p.deck.length === 0 && state.endAnnouncedBy === null;
  // With nothing left to draw or hold, ending the round is the only option.
  if (canAnnounce && !hasCards) return [{ type: 'announceEndOfRound' }, ...longNight];
  const actions: Action[] = [...(canAnnounce ? [{ type: 'announceEndOfRound' } as Action] : []), ...longNight, ...rightMoment];
  // A hand of nothing but Wounds can only be slowly recovered.
  if (hasCards && !playable && freshTurn) return [...actions, { type: 'slowRecovery' }];

  actions.push(...cardActions(state, p));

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
    const cost = moveCost(hex.terrain, state.time);
    if (cost === null || cost > p.movePoints) continue;
    // Simplification until hero-versus-hero combat exists: occupied spaces other than the portal are closed.
    const occupied = state.players.some((o) => o.id !== pid && o.q === q && o.r === r);
    if (occupied && hex.site !== 'portal') continue;
    actions.push({ type: 'move', q, r });
  }
  for (const [i, j] of exploreTargets(state, p)) actions.push({ type: 'explore', i, j });
  for (const targets of subsets(adjacentEnemies(state, p.q, p.r))) actions.push({ type: 'challenge', targets });

  // A turn must use at least one card while the hero still holds a playable one.
  if (p.cardsUsed > 0 || !playable) actions.push({ type: 'endTurn' });
  return actions;
}

// ---------------------------------------------------------------- applying actions

function applyOps(state: GameState, p: Player, ops: Op[]): void {
  for (const o of ops) {
    switch (o.op) {
      case 'pay': {
        const pay = o.payment;
        if (pay.from === 'token') p.tokens[pay.color]--;
        else if (pay.from === 'crystal') p.crystals[pay.color]--;
        else if (pay.from === 'stolen') p.stolenUsed = true;
        else {
          state.source[pay.index].takenBy = p.id;
          p.diceUsed++;
        }
        break;
      }
      case 'move': p.movePoints += o.n; break;
      case 'influence': p.influencePoints += o.n; break;
      case 'draw': drawCards(p, o.n); break;
      case 'reputation': p.reputation = Math.max(-MAX_REPUTATION, Math.min(MAX_REPUTATION, p.reputation + o.n)); break;
      case 'token': p.tokens[o.color]++; break;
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
      case 'heal':
        for (let k = 0; k < o.n; k++) {
          const idx = p.hand.indexOf(WOUND);
          if (idx >= 0) p.hand.splice(idx, 1);
        }
        break;
      case 'discard': p.discard.push(...p.hand.splice(o.handIndex, 1)); break;
      case 'attack': state.combat!.points[o.kind][o.element] += o.n; break;
      case 'block': state.combat!.points.block[o.element] += o.n; break;
    }
  }
}

function startCombat(state: GameState, p: Player, hexKeys: string[]): void {
  // Combat is the turn's action: unspent Move and Influence are lost.
  p.movePoints = p.influencePoints = 0;
  state.combat = {
    playerId: p.id,
    phase: 'ranged',
    enemies: hexKeys.map((hexKey) => ({
      enemyId: state.hexes[hexKey].enemy!, hexKey, defeated: false, blocked: false, summonedId: null,
    })),
    points: { melee: zeroPool(), ranged: zeroPool(), siege: zeroPool(), block: zeroPool() },
    woundsTaken: 0,
    knockedOut: false,
  };
}

const dropNonWounds = (p: Player): void => {
  p.discard.push(...p.hand.filter((card) => card !== WOUND));
  p.hand = p.hand.filter((card) => card === WOUND);
};

/** Unblocked enemies wound the hero. Automatic while heroes have no units to share damage with. */
function assignDamage(p: Player, c: Combat): void {
  for (const e of c.enemies) {
    const def = attacker(e);
    if (e.defeated || e.blocked || !def.attack) continue;
    const damage = def.attack.value * (def.abilities.includes('brutal') ? 2 : 1);
    // One Wound per Armor's worth of damage, rounded up.
    const wounds = Math.ceil(damage / p.armor);
    for (let k = 0; k < wounds; k++) {
      p.hand.push(WOUND);
      if (def.abilities.includes('poison')) p.discard.push(WOUND);
    }
    c.woundsTaken += wounds;
    if (def.abilities.includes('paralyze')) dropNonWounds(p);
    if (!c.knockedOut && c.woundsTaken >= p.handLimit) {
      c.knockedOut = true;
      dropNonWounds(p);
    }
  }
}

function finishCombat(state: GameState, p: Player, c: Combat): void {
  for (const e of c.enemies) {
    if (e.summonedId) state.enemyPiles.dungeon.discard.push(e.summonedId);
    if (!e.defeated) continue;
    const def = ENEMY[e.enemyId];
    p.fame += def.fame;
    state.enemyPiles[def.group].discard.push(e.enemyId);
    if (e.hexKey) {
      // Clearing a rampaging enemy earns Reputation and leaves an ordinary empty space.
      const gain = def.group === 'draconum' ? 2 : 1;
      p.reputation = Math.min(MAX_REPUTATION, p.reputation + gain);
      delete state.hexes[e.hexKey].enemy;
      delete state.hexes[e.hexKey].rampaging;
    }
  }
  p.actionDone = true;
  state.combat = null;
}

function endTurnCleanup(state: GameState, p: Player, rng: Rng): void {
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
  p.movePoints = p.influencePoints = 0;
  p.diceUsed = p.extraDice = p.cardsUsed = p.actionsTaken = 0;
  p.rested = p.actionDone = false;
  // Level-ups resolve at end of turn, before drawing.
  p.level = levelFor(p.fame);
  ({ armor: p.armor, handLimit: p.handLimit } = levelStats(p.level));
  // Planning (day tactic 4): one extra card when the hand still holds two or more.
  const bonus = state.time === 'day' && p.tactic === 4 && p.hand.length >= 2 ? 1 : 0;
  drawCards(p, Math.max(0, p.handLimit + bonus - p.hand.length));
}

function endRound(state: GameState, rng: Rng): void {
  const previousOrder = state.turnOrder;
  state.round++;
  state.endAnnouncedBy = null;
  state.finalTurnsLeft = 0;
  if (state.round > state.totalRounds) {
    state.phase = 'gameOver';
    return;
  }
  state.time = state.time === 'day' ? 'night' : 'day';
  for (const p of state.players) {
    p.deck = rng.shuffle([...p.deck, ...p.hand, ...p.discard, ...p.playArea, ...p.tacticStore]);
    p.tacticStore = [];
    p.tacticFlipped = p.stolenUsed = p.extraTurn = p.manaSearchUsed = p.sparingDone = false;
    p.stolenDie = null;
    p.hand = [];
    p.discard = [];
    p.playArea = [];
    p.tactic = null;
    drawCards(p, p.handLimit);
  }
  rollSource(state, rng);
  state.phase = 'tactics';
  state.availableTactics = [1, 2, 3, 4, 5, 6];
  // Lowest Fame picks first; ties go to whoever acted later last round.
  state.tacticsQueue = state.players
    .map((p) => p.id)
    .sort((a, b) => state.players[a].fame - state.players[b].fame || previousOrder.indexOf(b) - previousOrder.indexOf(a));
}

function advanceTurn(state: GameState, rng: Rng): void {
  if (state.endAnnouncedBy !== null) {
    state.finalTurnsLeft--;
    if (state.finalTurnsLeft <= 0) return endRound(state, rng);
  }
  state.turnIndex = (state.turnIndex + 1) % state.turnOrder.length;
}

function beginTurnsIfReady(state: GameState): void {
  if (state.tacticsQueue.length > 0 || state.pendingTactic) return;
  state.turnOrder = state.players.map((x) => x.id).sort((a, b) => state.players[a].tactic! - state.players[b].tactic!);
  state.turnIndex = 0;
  state.phase = 'turns';
}

export interface ApplyResult {
  state: GameState;
  /** True when the action revealed hidden information or passed play, so it cannot be undone. */
  irreversible: boolean;
}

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
      p.playArea.push(...p.hand.splice(action.handIndex, 1));
      applyOps(state, p, action.ops);
      p.cardsUsed++;
      p.actionsTaken++;
      irreversible = action.ops.some((o) => o.op === 'draw');
      break;
    }
    case 'rest':
      // Standard Rest: one non-Wound card goes, and the Wounds in hand with it.
      p.discard.push(...p.hand.splice(action.handIndex, 1));
      p.discard.push(...p.hand.filter((card) => card === WOUND));
      p.hand = p.hand.filter((card) => card !== WOUND);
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
      p.movePoints -= moveCost(state.hexes[key(action.q, action.r)].terrain, state.time)!;
      p.q = action.q;
      p.r = action.r;
      p.actionsTaken++;
      // Skirting a rampaging enemy (adjacent before and after the step) provokes it and ends movement.
      const provoked = adjacentEnemies(state, p.q, p.r).filter((k) => before.includes(k));
      if (provoked.length) startCombat(state, p, provoked);
      break;
    }
    case 'explore':
      p.movePoints -= EXPLORE_COST;
      placeTile(state, state.tileStack.pop()!, action.i, action.j, rng);
      p.actionsTaken++;
      irreversible = true;
      break;
    case 'challenge':
      startCombat(state, p, action.targets);
      p.actionsTaken++;
      break;
    case 'attack':
      for (const i of action.targets) c!.enemies[i].defeated = true;
      // An attack's leftover points are wasted.
      c!.points.ranged = zeroPool();
      c!.points.siege = zeroPool();
      if (c!.phase === 'attack') c!.points.melee = zeroPool();
      break;
    case 'block':
      c!.enemies[action.target].blocked = true;
      c!.points.block = zeroPool();
      break;
    case 'endPhase': {
      irreversible = true;
      const standing = c!.enemies.filter((e) => !e.defeated);
      if (c!.phase === 'attack' || standing.length === 0) {
        finishCombat(state, p, c!);
        break;
      }
      if (c!.phase === 'ranged') {
        c!.points.ranged = zeroPool();
        c!.points.siege = zeroPool();
        // Summoners call a dungeon monster to attack in their place.
        for (const e of standing) {
          if (ENEMY[e.enemyId].abilities.includes('summon')) e.summonedId = drawEnemy(state, 'dungeon', rng);
        }
        c!.phase = 'block';
        break;
      }
      c!.points.block = zeroPool();
      assignDamage(p, c!);
      // Summoned monsters leave once their attack is dealt with; they give no Fame.
      for (const e of c!.enemies) {
        if (e.summonedId) state.enemyPiles.dungeon.discard.push(e.summonedId);
        e.summonedId = null;
      }
      c!.phase = 'attack';
      break;
    }
    case 'announceEndOfRound':
      state.endAnnouncedBy = p.id;
      state.finalTurnsLeft = state.players.length - 1;
      if (state.finalTurnsLeft === 0) endRound(state, rng);
      else state.turnIndex = (state.turnIndex + 1) % state.turnOrder.length;
      irreversible = true;
      break;
    case 'endTurn': {
      const again = p.extraTurn;
      p.extraTurn = false;
      endTurnCleanup(state, p, rng);
      if (!again) advanceTurn(state, rng);
      irreversible = true;
      break;
    }
  }
  return { state, irreversible };
}

// ---------------------------------------------------------------- hidden information

/** The state as one player may see it: other hands, all deck orders, the tile stack and enemy piles are hidden. */
export function viewFor(state: GameState, playerId: number) {
  const { rngState: _r, seed: _s, tileStack, players, enemyPiles, ...rest } = clone(state);
  return {
    ...rest,
    tilesRemaining: tileStack.length,
    nextTileKind: tileStack.length ? tileStack[tileStack.length - 1].kind : null,
    enemyPileCounts: Object.fromEntries(GROUPS.map((g) => [g, enemyPiles[g].draw.length])),
    players: players.map(({ deck, hand, tacticStore, ...p }) => ({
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
