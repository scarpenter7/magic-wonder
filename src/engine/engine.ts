import {
  BASE_HAND_LIMIT, BASIC_DECK, CARDS, EXPLORE_COST, MAX_CRYSTALS, WOUND, moveCost,
} from './content';
import { CORE_TILES, COUNTRYSIDE_TILES, START_TILE_A } from './tiles';
import { adjacent, key, neighbors, slotHexes, slotInWedge } from './hex';
import { Rng } from './rng';
import {
  BASIC_COLORS, DIE_FACES,
  type Action, type BasicColor, type Die, type Effect, type GameState, type Op, type Payment,
  type Player, type SetupOptions, type TileDef,
} from './types';

const clone = <T>(x: T): T => structuredClone(x);
const isBasic = (c: string): c is BasicColor => (BASIC_COLORS as string[]).includes(c);
const zeroColors = (): Record<BasicColor, number> => ({ red: 0, blue: 0, green: 0, white: 0 });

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
  };
  const rng = new Rng(state);

  options.players.forEach((p, id) => {
    const player: Player = {
      id, name: p.name, hero: p.hero, controller: p.controller,
      q: 0, r: 0, fame: 0, reputation: 0, handLimit: BASE_HAND_LIMIT,
      deck: rng.shuffle([...BASIC_DECK]), hand: [], discard: [], playArea: [],
      crystals: zeroColors(), tactic: null,
      tokens: zeroColors(), movePoints: 0, influencePoints: 0,
      diceUsed: 0, extraDice: 0, cardsUsed: 0, actionsTaken: 0, rested: false,
    };
    drawCards(player, player.handLimit);
    state.players.push(player);
  });

  state.source = Array.from({ length: options.players.length + 2 }, () => ({
    color: 'red' as const, takenBy: null, noReroll: false,
  }));
  rollSource(state, rng);

  placeTile(state, START_TILE_A, 0, 0);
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

function placeTile(state: GameState, tile: TileDef, i: number, j: number): void {
  slotHexes(i, j).forEach(([q, r], idx) => {
    const { unsure: _unsure, ...h } = tile.hexes[idx];
    state.hexes[key(q, r)] = { q, r, tileId: tile.id, ...h };
  });
  state.placedTiles[key(i, j)] = tile.id;
}

// ---------------------------------------------------------------- queries

export function currentPlayerId(state: GameState): number | null {
  if (state.phase === 'tactics') return state.tacticsQueue[0] ?? null;
  if (state.phase === 'turns') return state.turnOrder[state.turnIndex];
  return null;
}

function paymentOptions(state: GameState, p: Player, color: BasicColor): Payment[] {
  const out: Payment[] = [];
  if (p.tokens[color] > 0) out.push({ from: 'token', color });
  if (p.crystals[color] > 0) out.push({ from: 'crystal', color });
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
  switch (effect.kind) {
    case 'move': return [[{ op: 'move', n: effect.amount }]];
    case 'influence': return [[{ op: 'influence', n: effect.amount }]];
    case 'draw': return [[{ op: 'draw', n: effect.amount }]];
    case 'reputation': return [[{ op: 'reputation', n: effect.amount }]];
    case 'extraDie': return [[{ op: 'extraDie' }]];
    case 'heal': return p.hand.includes(WOUND) ? [[{ op: 'heal', n: effect.amount }]] : [];
    // Combat arrives in milestone 2; until then these can only be played sideways.
    case 'attack':
    case 'block':
    case 'unimplemented':
      return [];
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
      const seen = new Set<string>();
      const out: Op[][] = [];
      p.hand.forEach((card, handIndex) => {
        if (card === WOUND || seen.has(card)) return;
        seen.add(card);
        out.push([{ op: 'discard', handIndex }, { op: 'move', n: effect.amount }]);
        out.push([{ op: 'discard', handIndex }, { op: 'influence', n: effect.amount }]);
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
  // Any empty slot the hero can touch lies within two slots of an occupied one.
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

export function legalActions(state: GameState): Action[] {
  const pid = currentPlayerId(state);
  if (pid === null) return [];
  const p = state.players[pid];
  if (state.phase === 'tactics') return state.availableTactics.map((tactic) => ({ type: 'chooseTactic', tactic }));

  const actions: Action[] = [];
  const playable = p.hand.some((c) => c !== WOUND);
  const freshTurn = p.actionsTaken === 0;
  const canAnnounce = freshTurn && p.deck.length === 0 && state.endAnnouncedBy === null;
  // With nothing left to draw or play, ending the round is the only option.
  if (canAnnounce && !playable) return [{ type: 'announceEndOfRound' }];
  if (p.rested) return [{ type: 'endTurn' }];
  if (canAnnounce) actions.push({ type: 'announceEndOfRound' });

  const seen = new Set<string>();
  p.hand.forEach((cardId, handIndex) => {
    if (cardId === WOUND || seen.has(cardId)) return;
    seen.add(cardId);
    const card = CARDS[cardId];
    actions.push({ type: 'playCard', handIndex, mode: 'sidewaysMove', ops: [{ op: 'move', n: 1 }] });
    actions.push({ type: 'playCard', handIndex, mode: 'sidewaysInfluence', ops: [{ op: 'influence', n: 1 }] });

    // Resolve against the state as it will be once the card has left the hand.
    const after = clone(state);
    const ap = after.players[pid];
    ap.hand.splice(handIndex, 1);
    for (const ops of resolutions(after, ap, card.basic)) actions.push({ type: 'playCard', handIndex, mode: 'basic', ops });
    for (const payment of paymentOptions(after, ap, card.color!)) {
      const paid = clone(after);
      applyOps(paid, paid.players[pid], [{ op: 'pay', payment }]);
      for (const ops of resolutions(paid, paid.players[pid], card.strong)) {
        actions.push({ type: 'playCard', handIndex, mode: 'strong', ops: [{ op: 'pay', payment }, ...ops] });
      }
    }
    if (freshTurn) actions.push({ type: 'rest', handIndex });
  });

  for (const [q, r] of neighbors(p.q, p.r)) {
    const hex = state.hexes[key(q, r)];
    if (!hex) continue;
    const cost = moveCost(hex.terrain, state.time);
    if (cost === null || cost > p.movePoints) continue;
    // Simplification until hero-versus-hero combat exists: occupied spaces other than the portal are closed.
    const occupied = state.players.some((o) => o.id !== pid && o.q === q && o.r === r);
    if (occupied && hex.site !== 'portal') continue;
    actions.push({ type: 'move', q, r });
  }
  for (const [i, j] of exploreTargets(state, p)) actions.push({ type: 'explore', i, j });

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
        else {
          state.source[pay.index].takenBy = p.id;
          p.diceUsed++;
        }
        break;
      }
      case 'move': p.movePoints += o.n; break;
      case 'influence': p.influencePoints += o.n; break;
      case 'draw': drawCards(p, o.n); break;
      case 'reputation': p.reputation += o.n; break;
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
    }
  }
}

function endTurnCleanup(state: GameState, p: Player, rng: Rng): void {
  p.discard.push(...p.playArea);
  p.playArea = [];
  for (const d of state.source) {
    if (d.takenBy !== p.id) continue;
    if (!d.noReroll) rollDie(d, rng);
    d.takenBy = null;
    d.noReroll = false;
  }
  p.tokens = zeroColors();
  p.movePoints = p.influencePoints = 0;
  p.diceUsed = p.extraDice = p.cardsUsed = p.actionsTaken = 0;
  p.rested = false;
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
    p.deck = rng.shuffle([...p.deck, ...p.hand, ...p.discard, ...p.playArea]);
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
  let irreversible = false;

  switch (action.type) {
    case 'chooseTactic': {
      p.tactic = action.tactic;
      state.availableTactics = state.availableTactics.filter((t) => t !== action.tactic);
      state.tacticsQueue.shift();
      // Great Start (day tactic 5): draw two cards straight away.
      if (state.time === 'day' && action.tactic === 5) drawCards(p, 2);
      if (state.tacticsQueue.length === 0) {
        state.turnOrder = state.players.map((x) => x.id).sort((a, b) => state.players[a].tactic! - state.players[b].tactic!);
        state.turnIndex = 0;
        state.phase = 'turns';
      }
      irreversible = true;
      break;
    }
    case 'playCard': {
      p.playArea.push(...p.hand.splice(action.handIndex, 1));
      applyOps(state, p, action.ops);
      p.cardsUsed++;
      p.actionsTaken++;
      irreversible = action.ops.some((o) => o.op === 'draw');
      break;
    }
    case 'rest':
      p.discard.push(...p.hand.splice(action.handIndex, 1));
      p.rested = true;
      p.cardsUsed++;
      p.actionsTaken++;
      break;
    case 'move': {
      p.movePoints -= moveCost(state.hexes[key(action.q, action.r)].terrain, state.time)!;
      p.q = action.q;
      p.r = action.r;
      p.actionsTaken++;
      break;
    }
    case 'explore':
      p.movePoints -= EXPLORE_COST;
      placeTile(state, state.tileStack.pop()!, action.i, action.j);
      p.actionsTaken++;
      irreversible = true;
      break;
    case 'announceEndOfRound':
      state.endAnnouncedBy = p.id;
      state.finalTurnsLeft = state.players.length - 1;
      if (state.finalTurnsLeft === 0) endRound(state, rng);
      else state.turnIndex = (state.turnIndex + 1) % state.turnOrder.length;
      irreversible = true;
      break;
    case 'endTurn':
      endTurnCleanup(state, p, rng);
      advanceTurn(state, rng);
      irreversible = true;
      break;
  }
  return { state, irreversible };
}

// ---------------------------------------------------------------- hidden information

/** The state as one player may see it: other hands, all deck orders and the tile stack are hidden. */
export function viewFor(state: GameState, playerId: number) {
  const { rngState: _r, seed: _s, tileStack, players, ...rest } = clone(state);
  return {
    ...rest,
    tilesRemaining: tileStack.length,
    nextTileKind: tileStack.length ? tileStack[tileStack.length - 1].kind : null,
    players: players.map(({ deck, hand, ...p }) => ({
      ...p,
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
