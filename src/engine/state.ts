import {
  BASE_HAND_LIMIT, CARDS, CITY_GARRISON, MAX_REPUTATION, deckFor, levelStats, moveCost,
} from './content';
import { ENEMIES, type Element, type EnemyDef, type EnemyGroup } from './enemies';
import { TILE_SIDES, key, slotHexes, slotInWedge, slotOnCoast } from './hex';
import { UNITS, type UnitDef } from './library';
import {
  ADVANCED_CARDS, ARTIFACT_CARDS, LEGACY_CARDS, LEGACY_SKILL_EFFECTS, LEGACY_UNIT_ABILITIES, NEW_IN_RULES_2, NEW_IN_RULES_4, SKILL_EFFECTS, SPELL_CARDS, UNIT_ABILITIES,
  type UnitAbility,
} from './playable';
import { Rng } from './rng';
import { RUIN_TOKENS, type RuinToken } from './ruins';
import { SKILLS, type SkillDef } from './skills';
import { CORE_TILES, COUNTRYSIDE_TILES, START_TILE_A } from './tiles';
import {
  BASIC_COLORS, DIE_FACES, RULES,
  type BasicColor, type CardDef, type Center, type Combat, type Die, type Effect, type GameState, type Hex, type Player, type Pool, type SetupOptions, type Terrain, type TileDef,
} from './types';

/**
 * A deep copy of game data. The game state is plain data (objects, arrays, strings, numbers, booleans, null), so it
 * is copied by hand: several times faster than structuredClone, which is most of what trying an action out costs,
 * for the screen and above all for the AI heroes, who try thousands of them a turn.
 */
function copy(x: unknown): unknown {
  if (x === null || typeof x !== 'object') return x;
  if (Array.isArray(x)) {
    const n = x.length;
    const out = new Array(n);
    for (let i = 0; i < n; i++) {
      const v = x[i];
      out[i] = v !== null && typeof v === 'object' ? copy(v) : v;
    }
    return out;
  }
  const out: Record<string, unknown> = {};
  for (const k in x) {
    const v = (x as Record<string, unknown>)[k];
    out[k] = v !== null && typeof v === 'object' ? copy(v) : v;
  }
  return out;
}

export const clone = <T>(x: T): T => copy(x) as T;

/**
 * A copy of the game for trying an effect out on. The map is shared, not copied: nothing that is tried out this
 * way touches it, and it is most of the weight.
 */
export function fork(state: GameState): GameState {
  // (Nor the tiles left in the box: only exploring takes one.)
  const { hexes, tileStack, placedTiles, spareTiles, ...rest } = state;
  return { ...clone(rest), hexes, tileStack, placedTiles, spareTiles };
}
export const isBasic = (c: string): c is BasicColor => (BASIC_COLORS as string[]).includes(c);
export const zeroColors = (): Record<BasicColor, number> => ({ red: 0, blue: 0, green: 0, white: 0 });
export const zeroPool = (): Pool => ({ physical: 0, fire: 0, ice: 0, coldFire: 0 });
export const ELEMENTS: Element[] = ['physical', 'fire', 'ice', 'coldFire'];
export const ENEMY: Record<string, EnemyDef> = Object.fromEntries(ENEMIES.map((e) => [e.id, e]));
export const RUIN: Record<string, RuinToken> = Object.fromEntries(RUIN_TOKENS.map((t) => [t.id, t]));
export const UNIT: Record<string, UnitDef> = Object.fromEntries(UNITS.map((u) => [u.id, u]));
export const SKILL: Record<string, SkillDef> = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const GROUPS: EnemyGroup[] = ['orc', 'keep', 'mageTower', 'dungeon', 'city', 'draconum'];
const GARRISON_GROUP: Partial<Record<NonNullable<Hex['site']>, EnemyGroup>> = { keep: 'keep', mageTower: 'mageTower', den: 'dungeon' };

export const changeReputation = (p: Player, by: number): void => {
  p.reputation = Math.max(-MAX_REPUTATION, Math.min(MAX_REPUTATION, p.reputation + by));
};

/** One Command token to start with, and one more at each odd level. */
export const commandTokens = (p: Player): number => 1 + Math.floor((p.level - 1) / 2);

export const BONDS = 'norowas-bonds-of-loyalty';
export const SECRET_WAYS = 'braevalar-secret-ways';

/** A card, a Skill and a Unit's abilities as the game's rules set has them: games begun before rules 3 keep the earlier, shorter effects. */
export const cardOf = (state: GameState, id: string): CardDef => (state.rules < 3 && LEGACY_CARDS[id]) || CARDS[id];
export const skillEffectOf = (state: GameState, id: string): Effect => (state.rules < 3 && LEGACY_SKILL_EFFECTS[id]) || SKILL_EFFECTS[id];
export const unitAbilitiesOf = (state: GameState, id: string): UnitAbility[] => (state.rules < 3 && LEGACY_UNIT_ABILITIES[id]) || UNIT_ABILITIES[id];
export const hasSkill = (p: Player, id: string): boolean => p.skills.some((s) => s.id === id);
/** Bonds of Loyalty holds one Unit of its own, beside those under Command tokens. */
export const bondsFree = (p: Player): boolean => hasSkill(p, BONDS) && !p.units.some((u) => u.bonded);
export const commandFree = (p: Player): boolean => p.units.filter((u) => !u.bonded).length < commandTokens(p);

/** A Unit leaves the hero: the Banner it carried goes to the discard pile. */
export function removeUnit(p: Player, index: number): void {
  const [u] = p.units.splice(index, 1);
  if (u?.banner) p.discard.push(u.banner);
}

export const emptyCenter = (): Center => ({ exploit: null, weather: null, freeze: null, vengeance: null, suppression: null, howl: null });

/** What a player and a fight carry since rules 2, at rest. Also fills in a game kept by an older page. */
const PLAYER_DEFAULTS = (): Partial<Player> => ({
  woundsThisTurn: 0, unitBoost: null, flight: null, shapeshift: false, cardAttackBonus: null, puppets: [], defeated: [],
  gloryAll: false, shedWounds: false, famePerEnemy: 0, spaceBending: false, timeBending: false, setAside: [], handBonus: 0,
  taxState: 0, crystalChoices: [],
  tempo: [], crystalsReturn: false, spentCrystals: zeroColors(), agility: null, diplomacy: null, stormDice: false, learning: null, ambush: null,
  endless: [], healFame: 0, healDraw: false, daySight: false, blackAnytime: false, ignoreReputation: false,
  claims: [], curseHits: [],
});
export const COMBAT_DEFAULTS = (): Pick<Combat, 'unitBonus' | 'unitsNoDamage' | 'shrugs' | 'duel' | 'unitsInvolved' | 'doublePhysical' | 'moveLeft' | 'blockPenalty' | 'influenceLeft' | 'allColdFire' | 'allSiege' | 'wings' | 'blockExtras'> => ({
  unitBonus: 0, unitsNoDamage: false, shrugs: [], duel: null, unitsInvolved: false, doublePhysical: false, moveLeft: 0, blockPenalty: 0,
  influenceLeft: 0, allColdFire: false, allSiege: false, wings: 0, blockExtras: [],
});

/** Bring a game kept by an older version of the page up to date: it goes on with the cards and Skills it began with. */
export function upgrade(state: GameState): GameState {
  if (state.rules && state.center?.howl !== undefined && state.curses && state.spareTiles && state.players.every((p) => p.endless !== undefined && p.claims !== undefined)) return state;
  const s = clone(state);
  s.rules ??= 1;
  s.center = { ...emptyCenter(), ...s.center };
  s.curses ??= [];
  s.mindRead ??= null;
  // (A game saved before the box was kept has nothing to fill holes with.)
  s.spareTiles ??= { countryside: [], core: [] };
  s.players = s.players.map((p) => ({ ...PLAYER_DEFAULTS(), ...p }) as Player);
  if (s.combat) s.combat = { ...COMBAT_DEFAULTS(), ...s.combat };
  return s;
}

/**
 * A game played at one screen and kept under rules 8 goes on under rules 9 (Sam, 2026-12-28: heroes may walk through
 * each other in games already saved too). Rules 9 only open steps that were closed, so whatever was done before comes
 * out the same. Older games stay as they are: they know no Forced Withdrawal for a hero whose turn ends on another's
 * space. Never for an online game, whose record is played again from its first line.
 */
export const takeUp = (state: GameState): GameState => (state.rules === 8 ? { ...state, rules: 9 } : state);

/** Night rules: at night, or anywhere fought in the dark. */
export const isNight = (state: GameState): boolean => state.time === 'night' || !!state.combat?.nightRules;

/** Move cost of a terrain for this player right now, after this turn's card effects. Null is impassable. */
export function terrainCost(state: GameState, p: Player, terrain: Terrain): number | null {
  // Secret Ways: its owner can climb mountains, for 5 Move.
  const climbs = terrain === 'mountain' && state.rules >= 3 && p.skills.some((k) => k.id === SECRET_WAYS);
  let cost = p.terrain.set[terrain] ?? (climbs ? 5 : moveCost(terrain, state.time));
  if (cost === null) return null;
  if (state.rules >= 8) return cheapest(state, p, terrain, cost);
  for (const r of p.terrain.reduce) if (r.terrains.includes(terrain)) cost = Math.min(cost, Math.max(r.min, cost - r.by));
  // Druidic Paths: one space entered is cheaper (before rules 5, the next one, even where that saved nothing).
  const once = p.terrain.once;
  if (once) cost = Math.min(cost, Math.max(once.min, cost - once.by));
  // Prayer of Weather: 2 less for the one who prayed (never below 1), 1 more for everyone else (never above 5).
  const weather = state.center.weather;
  if (weather === p.id) cost = Math.min(cost, Math.max(1, cost - 2));
  else if (weather !== null) cost = Math.max(cost, Math.min(5, cost + 1));
  return cost;
}

/**
 * From rules 8 effects that change what a terrain costs apply in the order that suits the hero (rulebook, p. 7): what
 * makes it dearer first, then what makes it cheaper, the effect with the highest floor before the others.
 */
function cheapest(state: GameState, p: Player, terrain: Terrain, cost: number): number {
  const weather = state.center.weather;
  if (weather !== null && weather !== p.id) cost = Math.max(cost, Math.min(5, cost + 1));
  const less = p.terrain.reduce.filter((r) => r.terrains.includes(terrain)).map(({ by, min }) => ({ by, min }));
  if (p.terrain.once) less.push(p.terrain.once);
  if (weather === p.id) less.push({ by: 2, min: 1 });
  for (const r of less.sort((a, b) => b.min - a.min)) cost = Math.min(cost, Math.max(r.min, cost - r.by));
  return cost;
}

/** Ground no hero can stop on: a lake or a mountain, whatever this turn's cards make of it (but Secret Ways climbs mountains). */
export const closedGround = (p: Player, terrain: Terrain): boolean =>
  terrain === 'lake' || (terrain === 'mountain' && !p.skills.some((k) => k.id === SECRET_WAYS));

/** Move cost of entering a space for this player right now: its terrain's, but a city always costs 2 (rules 7). */
export const enterCost = (state: GameState, p: Player, hex: Hex): number | null =>
  state.rules >= 7 && hex.site === 'city' ? 2 : terrainCost(state, p, hex.terrain);

export function currentPlayerId(state: GameState): number | null {
  if (state.phase === 'gameOver') return null;
  // Mind Read: the heroes asked for a card answer first, then its caster picks what to keep.
  if (state.mindRead) return state.mindRead.queue[0] ?? state.mindRead.by;
  if (state.endOfTurn) return state.endOfTurn.playerId;
  // Between two Rounds: whoever may take Banners back.
  if (state.bannerQueue?.length) return state.bannerQueue[0];
  if (state.pendingTactic) return state.pendingTactic.playerId;
  if (state.phase === 'tactics') return state.tacticsQueue[0] ?? null;
  return state.turnOrder[state.turnIndex];
}

export function drawCards(player: Player, n: number): void {
  for (let k = 0; k < n && player.deck.length > 0; k++) player.hand.push(player.deck.pop()!);
}

/** Long Night (night tactic 2) can be used now: not used yet this night, the deck empty, and something to bring back. */
export const longNightReady = (state: GameState, p: Player): boolean =>
  state.time === 'night' && p.tactic === 2 && !p.tacticFlipped && p.deck.length === 0 && p.discard.length > 0;

/** Draw for an effect. Where the deck runs out and Long Night can refill it, the rest is owed (rules 7). */
export function drawFor(state: GameState, p: Player, n: number): void {
  const held = p.hand.length;
  drawCards(p, n);
  const short = n - (p.hand.length - held);
  if (state.rules >= 7 && short > 0 && longNightReady(state, p)) p.drawOwed = (p.drawOwed ?? 0) + short;
}

export function rollDie(die: Die, rng: Rng): void {
  die.color = rng.pick(DIE_FACES);
}

/** Roll every die, then re-roll gold and black ones until at least half show a basic colour. */
export function rollSource(state: GameState, rng: Rng): void {
  for (const d of state.source) {
    d.takenBy = null;
    d.noReroll = false;
    rollDie(d, rng);
  }
  const enough = () => state.source.filter((d) => isBasic(d.color)).length * 2 >= state.source.length;
  while (!enough()) for (const d of state.source) if (!isBasic(d.color)) rollDie(d, rng);
}

/** Draw an enemy token, reshuffling the discards when the pile runs out. Null if every token is in play. */
export function drawEnemy(state: GameState, group: EnemyGroup, rng: Rng): string | null {
  const pile = state.enemyPiles[group];
  if (pile.draw.length === 0) {
    pile.draw = rng.shuffle(pile.discard);
    pile.discard = [];
  }
  return pile.draw.pop() ?? null;
}

/** The kind of tile the next exploration lays: the top of the deck, or once it is empty one from the box. */
export function nextTileKind(state: GameState): 'countryside' | 'core' | null {
  const top = state.tileStack[state.tileStack.length - 1];
  if (top) return top.kind === 'core' ? 'core' : 'countryside';
  if (state.spareTiles?.countryside.length) return 'countryside';
  if (state.spareTiles?.core.length) return 'core';
  return null;
}

/**
 * Where the next tile may be laid, by the rulebook's placement rules (wedge map):
 * - in the wedge, never behind the coastline, on an empty place beside the land;
 * - a Countryside tile beside at least two tiles, or beside a tile that itself borders at least two (no chains of
 *   single tiles);
 * - a Core tile beside at least two tiles, and not on the coastline;
 * - once the deck is empty, a tile from the box only into a hole: beside at least three tiles.
 */
export function exploreSlots(state: GameState): [number, number][] {
  const kind = nextTileKind(state);
  if (!kind) return [];
  const placed = (i: number, j: number): boolean => !!state.placedTiles[key(i, j)];
  const around = (i: number, j: number): [number, number][] => TILE_SIDES.map(([di, dj]) => [i + di, j + dj] as [number, number]).filter(([a, b]) => placed(a, b));
  const fromBox = state.tileStack.length === 0;
  const out = new Map<string, [number, number]>();
  for (const k of Object.keys(state.placedTiles)) {
    const [pi, pj] = k.split(',').map(Number);
    for (const [di, dj] of TILE_SIDES) {
      const [i, j] = [pi + di, pj + dj];
      if (!slotInWedge(i, j) || placed(i, j) || out.has(key(i, j))) continue;
      const sides = around(i, j);
      // (On a map that is still the start tile alone, which setup never leaves, nothing could border two: the tiles
      // beside it are free to explore.)
      const ok = Object.keys(state.placedTiles).length === 1 ? true
        : fromBox ? sides.length >= 3 && (kind === 'countryside' || !slotOnCoast(i, j))
        : kind === 'core' ? sides.length >= 2 && !slotOnCoast(i, j)
          : sides.length >= 2 || sides.some(([a, b]) => around(a, b).length >= 2);
      if (ok) out.set(key(i, j), [i, j]);
    }
  }
  return [...out.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

/** Take the tile the next exploration lays. */
export function takeTile(state: GameState, rng: Rng): TileDef {
  const top = state.tileStack.pop();
  if (top) return top;
  const pile = state.spareTiles.countryside.length ? state.spareTiles.countryside : state.spareTiles.core;
  return pile.splice(rng.int(pile.length), 1)[0];
}

export function placeTile(state: GameState, tile: TileDef, i: number, j: number, rng: Rng): void {
  if (tile.kind === 'core') state.coreRevealed = true;
  slotHexes(i, j).forEach(([q, r], idx) => {
    const { unsure: _unsure, ...h } = tile.hexes[idx];
    const hex: Hex = { q, r, tileId: tile.id, ...h };
    // Rampaging enemies are revealed face up as soon as their tile appears.
    const enemy = h.rampaging ? drawEnemy(state, h.rampaging, rng) : null;
    if (enemy) hex.enemy = enemy;
    // Keeps, mage towers and monster dens get one face-down defender; a city gets its whole garrison.
    const groups = h.site === 'city' ? CITY_GARRISON[h.color!][state.cityLevel - 1] : h.site && GARRISON_GROUP[h.site] ? [GARRISON_GROUP[h.site]!] : [];
    const garrison = groups.map((g) => drawEnemy(state, g, rng)).filter((id): id is string => id !== null);
    if (garrison.length) hex.garrison = garrison.map((enemyId) => ({ enemyId, revealed: false }));
    if (h.site === 'city') {
      hex.shields = {};
      hex.shieldOrder = [];
    }
    // Ruins tokens lie face up by day and face down at night.
    const ruinToken = h.site === 'ruins' ? state.ruinPile.pop() : undefined;
    if (ruinToken) hex.ruin = { token: ruinToken, revealed: state.time === 'day' };
    state.hexes[key(q, r)] = hex;
    // A monastery brings an Advanced Action to the Unit offer (rules 8).
    if (h.site === 'monastery' && state.offers.monastery) offerMonastery(state);
  });
  state.placedTiles[key(i, j)] = tile.id;
}

/** One more Advanced Action among the Units, for monasteries to sell. */
function offerMonastery(state: GameState): void {
  const id = state.decks.advanced.pop();
  if (id) state.offers.monastery!.push(id);
}

/** Deal a fresh Unit offer: players + 2 cards, alternating elite and regular once a core tile has been seen. */
export function dealUnitOffer(state: GameState): void {
  for (const id of state.offers.units) (UNIT[id].elite ? state.decks.elite : state.decks.regular).unshift(id);
  state.offers.units = [];
  for (let k = 0; k < state.players.length + 2; k++) {
    const elite = state.coreRevealed && k % 2 === 0;
    const id = (elite ? state.decks.elite : state.decks.regular).pop() ?? (elite ? state.decks.regular : state.decks.elite).pop();
    if (id) state.offers.units.push(id);
  }
  // From rules 8 the offer also holds an Advanced Action for each monastery on the map that still stands.
  if (!state.offers.monastery) return;
  state.decks.advanced.unshift(...state.offers.monastery);
  state.offers.monastery = [];
  for (const hex of Object.values(state.hexes)) if (hex.site === 'monastery' && !hex.burned) offerMonastery(state);
}

/** Take a card out of an offer; the rest shift down and a new card enters the top slot. */
export function takeFromOffer(state: GameState, which: 'advanced' | 'spells', index: number): string {
  const [id] = state.offers[which].splice(index, 1);
  const next = state.decks[which].pop();
  if (next) state.offers[which].push(next);
  return id;
}

/** New cards go on top of the Deed deck. */
export const gainCard = (p: Player, id: string): void => {
  p.deck.push(id);
};

export function createGame(options: SetupOptions): GameState {
  if (options.players.length < 1 || options.players.length > 4) throw new Error('1-4 players');
  const n = options.players.length;
  const rules = options.rules ?? RULES;
  // A game is played to the end with the cards and Skills it was set up with.
  // (The four Spells that reach other heroes are left in the box when a hero plays alone, as in the board game.)
  const inRules = (id: string): boolean => (rules >= 2 || !NEW_IN_RULES_2.has(id)) && (!NEW_IN_RULES_4.has(id) || (rules >= 4 && n >= 2));
  const state: GameState = {
    rules,
    center: emptyCenter(),
    curses: [],
    mindRead: null,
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
    spareTiles: { countryside: [], core: [] },
    combat: null,
    pendingTactic: null,
    ruinPile: [],
    decks: { advanced: [], spells: [], artifacts: [], regular: [], elite: [] },
    offers: { advanced: [], spells: [], units: [], ...(rules >= 8 ? { monastery: [] } : {}) },
    commonSkills: [],
    endOfTurn: null,
    coreRevealed: false,
    cityLevel: options.cityLevel ?? 4,
    cityCount: 0,
    finalTurns: null,
    enemyPiles: Object.fromEntries(GROUPS.map((g) => [g, { draw: [], discard: [] }])) as unknown as GameState['enemyPiles'],
  };
  const rng = new Rng(state);

  options.players.forEach((p, id) => {
    const player: Player = {
      ...(PLAYER_DEFAULTS() as Player),
      id, name: p.name, hero: p.hero, controller: p.controller,
      q: 0, r: 0, fame: 0, reputation: 0, level: 1, armor: levelStats(1).armor, handLimit: BASE_HAND_LIMIT,
      deck: rng.shuffle(deckFor(p.hero)), hand: [], discard: [], playArea: [],
      crystals: zeroColors(), tactic: null, tacticFlipped: false, tacticStore: [],
      stolenDie: null, stolenUsed: false, extraTurn: false, manaSearchUsed: false, sparingDone: false,
      tokens: zeroColors(), movePoints: 0, influencePoints: 0,
      diceUsed: 0, extraDice: 0, cardsUsed: 0, actionsTaken: 0, rested: false, actionDone: false,
      interacted: false, plundered: false, pendingCrystals: 0, rewards: [],
      goldTokens: 0, blackTokens: 0, courtesyFame: 0, courtesyReputation: 0,
      units: [], healPoints: 0, terrain: { set: {}, reduce: [] }, unitsResistAll: false,
      moveBonus: null, harvest: 0, harvestReady: false, recruitDiscount: null, noRecruit: false,
      recruitFame: 0, recruitReputation: 0, sidewaysBoost: null, diceLocked: false, goldAnytime: false,
      skills: [],
      skillDeck: rng.shuffle(SKILLS.filter((s) => s.hero === p.hero && SKILL_EFFECTS[s.id] && inRules(s.id)).map((s) => s.id)),
      pending: [],
    };
    drawCards(player, player.handLimit);
    state.players.push(player);
  });

  state.source = Array.from({ length: n + 2 }, () => ({ color: 'red' as const, takenBy: null, noReroll: false }));
  rollSource(state, rng);

  for (const g of GROUPS) {
    state.enemyPiles[g].draw = rng.shuffle(ENEMIES.filter((e) => e.group === g).flatMap((e) => Array(e.copies).fill(e.id)));
  }
  state.ruinPile = rng.shuffle(RUIN_TOKENS.map((t) => t.id));

  state.decks.advanced = rng.shuffle(ADVANCED_CARDS.map((c) => c.id).filter(inRules));
  state.decks.spells = rng.shuffle(SPELL_CARDS.map((c) => c.id).filter(inRules));
  state.decks.artifacts = rng.shuffle(ARTIFACT_CARDS.map((c) => c.id).filter(inRules));
  const unitDeck = (elite: boolean) => rng.shuffle(UNITS.filter((u) => u.elite === elite).flatMap((u) => Array(u.copies).fill(u.id)));
  state.decks.regular = unitDeck(false);
  state.decks.elite = unitDeck(true);
  for (let k = 0; k < 3; k++) {
    state.offers.advanced.push(state.decks.advanced.pop()!);
    state.offers.spells.push(state.decks.spells.pop()!);
  }
  dealUnitOffer(state);

  placeTile(state, START_TILE_A, 0, 0, rng);
  // Full Conquest counts: 8/9/11 countryside for 2/3/4 heroes, one city per hero, one fewer plain core tile.
  const countryside = options.countrysideTiles ?? (n >= 4 ? 11 : n === 3 ? 9 : 8);
  const cities = options.cityTiles ?? n;
  const nonCities = options.nonCityTiles ?? n - 1;
  const cityTiles = rng.shuffle(CORE_TILES.filter((t) => t.city)).slice(0, cities);
  state.cityCount = cityTiles.length;
  const plain = rng.shuffle(CORE_TILES.filter((t) => !t.city));
  const core = rng.shuffle([...cityTiles, ...plain.slice(0, nonCities)]);
  const green = rng.shuffle([...COUNTRYSIDE_TILES]);
  // Top of the stack is the end of the array: countryside comes off first, then core.
  state.tileStack = clone([...core, ...green.slice(0, countryside).reverse()]);
  // What stays in the box fills holes once the deck runs out.
  state.spareTiles = clone({ countryside: green.slice(countryside), core: plain.slice(nonCities) });

  // The game opens with the two tiles on top of the stack already face up beside the start tile.
  for (const [i, j] of [[1, 0], [0, 1]].slice(0, options.revealedTiles ?? 2)) {
    if (state.tileStack.length) placeTile(state, state.tileStack.pop()!, i, j, rng);
  }

  state.tacticsQueue = rng.shuffle(state.players.map((p) => p.id));
  return state;
}
