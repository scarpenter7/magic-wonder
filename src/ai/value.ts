import {
  CARDS, ENEMY, LEVEL_FAME, RUIN, UNIT, WOUND, exploreSlots, key, levelFor, neighbors, slotHexes, enterCost, terrainCost,
  owesCard, withdrawal, type RewardKind,
  type Action, type EnemyDef, type EnemyGroup, type GameState, type Hex, type Player,
} from '../engine';

/**
 * What a hero's position is worth, in points of final score: what is already banked (Fame, cards, Units, sites),
 * what the cards still in hand may yet bring, and how well the hero stands for the turns to come.
 *
 * Nothing here looks at hidden things: face-down tokens count as the average of their kind.
 */

/** The weights of the judgement. They are plain numbers on purpose: easy to read, easy to tune against test games. */
export const W = {
  /** A card held for a later turn, as a share of what its kind is rated at. */
  keep: 1,
  /** A fresh card drawn in place of one played, as a share of what the deck's cards are worth on average. */
  fresh: 0.9,
  /** A turn that ends with no fight, no dealing and no new land: there are too few turns to spend one so. */
  idle: 1.5,
  /** A Wound: what it costs at the end (2), and each Round still to come that it clogs the hand. */
  woundRound: 0.6,
  woundInHand: 0.3,
  crystal: 1.1,
  reputation: 0.45,
  /** How much of a target's worth standing ready for it counts, and how fast that fades with turns of travel. */
  potential: 0.62,
  travel: 0.68,
  second: 0.3,
  /** Move a hero makes in a whole turn of walking. */
  march: 7,
  explore: 2,
  /** What a rival loses counts for this share of the same thing gained (a race is won by the gap). */
  spite: 0.5,
};

export interface Ctx {
  pid: number;
  /** The share of the game still to play, from 1 (start) to 0 (over). */
  rf: number;
  /** Whole Rounds still to come after this one. */
  roundsLeft: number;
  /** The hero will not hold these cards again before they are reshuffled (or the game ends): nothing kept counts. */
  lastTurn: boolean;
  /** The last turn of the game for this hero. */
  finalTurn: boolean;
  /** What a card drawn from the deck is worth on average; nothing once the deck is empty. */
  fresh: number;
  /** Turns this hero can still expect before the game ends (a rough count). */
  turnsLeft: number;
  /** The share of this Round still to play, by the cards left in the deck. */
  roundShare: number;
  targets: Target[];
}

export function context(state: GameState, pid: number): Ctx {
  const last = state.round >= state.totalRounds;
  const roundsLeft = Math.max(0, state.totalRounds - state.round);
  // A Round is about a third over for each turn the hero has had; the deck tells how far along it is.
  const p = state.players[pid];
  const cards = p.deck.length + p.hand.length + p.discard.length + p.playArea.length;
  const within = cards ? p.deck.length / cards : 0;
  const ending = state.finalTurns !== null;
  const rf = ending ? 0 : Math.min(1, (roundsLeft + within) / state.totalRounds);
  // Once another hero has announced the end of the Round, this turn is the last before the reshuffle.
  const lastTurn = (state.endAnnouncedBy !== null && state.endAnnouncedBy !== pid) || ending;
  const finalTurn = ending || (lastTurn && last);
  const fresh = p.deck.length ? W.fresh * p.deck.reduce((n, id) => n + keepWorth(id), 0) / p.deck.length : 0;
  // A Round is some four turns; what is left of this one shows in the cards still to play.
  const turnsLeft = finalTurn ? 0 : lastTurn ? roundsLeft * 4 : roundsLeft * 4 + Math.min(4, Math.ceil((p.deck.length + p.hand.length) / p.handLimit));
  const ctx: Ctx = { pid, rf, roundsLeft, lastTurn, finalTurn, fresh, turnsLeft, roundShare: lastTurn ? 0 : within, targets: [] };
  ctx.targets = finalTurn ? [] : findTargets(state, pid, ctx);
  return ctx;
}

// ---------------------------------------------------------------- cards, Units and Skills, rated

/** How good a card is to own, 1 to 10: how much it does, and how well a computer hero gets that out of it. */
const CARD_RATING: Record<string, number> = {
  // Advanced Actions
  'fire-bolt': 6, 'ice-bolt': 6, 'swift-bolt': 7, 'crushing-bolt': 6, 'blood-rage': 8, 'intimidate': 8, 'blood-ritual': 3,
  'decompose': 3, 'ice-shield': 6, 'frost-bridge': 5, 'pure-magic': 6, 'steady-tempo': 5, 'crystal-mastery': 4,
  'agility': 6, 'song-of-wind': 5, 'heroic-tale': 5, 'diplomacy': 5, 'mana-storm': 4, 'learning': 4, 'refreshing-walk': 7,
  'path-finding': 6, 'regeneration': 5, 'in-need': 5, 'ambush': 6, 'into-the-heat': 4, 'maximal-effect': 4, 'magic-talent': 3, 'training': 3,
  // Spells
  'fireball': 9, 'snowstorm': 9, 'flame-wall': 8, 'burning-shield': 6, 'demolish': 6, 'mana-bolt': 7, 'chill': 7, 'expose': 7,
  'whirlwind': 8, 'tremor': 7, 'restoration': 6, 'space-bending': 4, 'wings-of-wind': 5, 'call-to-arms': 4, 'underground-travel': 5,
  'meditation': 3, 'mana-meltdown': 3, 'mana-claim': 4, 'mind-read': 4, 'energy-flow': 4,
  // Artifacts
  'ruby-ring': 6, 'sapphire-ring': 6, 'diamond-ring': 6, 'emerald-ring': 6, 'horn-of-wrath': 8, 'golden-grail': 7,
  'endless-bag-of-gold': 7, 'endless-gem-pouch': 6, 'amulet-of-the-sun': 5, 'amulet-of-darkness': 5, 'banner-of-glory': 6,
  'banner-of-fear': 6, 'banner-of-protection': 5, 'banner-of-courage': 5, 'sword-of-justice': 8, 'book-of-wisdom': 4,
};
const UNIT_RATING: Record<string, number> = {
  'peasants': 4, 'herbalists': 3, 'foresters': 4, 'utem-crossbowmen': 6, 'utem-guardsmen': 5, 'utem-swordsmen': 6,
  'guardian-golems': 5, 'illusionists': 5, 'red-cape-monks': 6, 'northern-monks': 6, 'savage-monks': 6, 'fire-golems': 6,
  'ice-golems': 6, 'fire-mages': 7, 'ice-mages': 7, 'amotep-gunners': 8, 'amotep-freezers': 8, 'catapults': 6,
  'altem-mages': 8, 'altem-guardians': 8,
};
/** Skills by the part of their name after the hero's: what a computer hero gets out of them, 1 to 10. */
const SKILL_RATING: Record<string, number> = {
  'motivation': 8, 'dark-paths': 6, 'burning-power': 5, 'hot-swordsmanship': 8, 'dark-negotiation': 5, 'dark-fire-magic': 7,
  'power-of-pain': 5, 'invocation': 4, 'polarization': 4, 'healing-ritual': 5,
  'double-time': 7, 'night-sharpshooting': 6, 'cold-swordsmanship': 8, 'shield-mastery': 8, 'resistance-break': 5,
  'i-feel-no-pain': 5, 'i-don-t-give-a-damn': 6, 'who-needs-magic': 6, 'mana-exploit': 5,
  'forward-march': 5, 'day-sharpshooting': 6, 'inspiration': 5, 'bright-negotiation': 5, 'leaves-in-the-wind': 7,
  'whispers-in-the-treetops': 7, 'leadership': 5, 'bonds-of-loyalty': 6, 'prayer-of-weather': 4,
  'freezing-power': 5, 'potion-making': 6, 'white-crystal-craft': 7, 'green-crystal-craft': 7, 'red-crystal-craft': 7,
  'glittering-fortune': 3, 'flight': 5, 'universal-power': 5, 'source-freeze': 4,
  'elemental-resistance': 6, 'feral-allies': 6, 'thunderstorm': 7, 'lightning-storm': 7, 'beguile': 5, 'forked-lightning': 5,
  'shapeshift': 4, 'secret-ways': 5, 'regenerate': 5, 'nature-s-vengeance': 4,
  'spirit-guides': 6, 'battle-hardened': 6, 'battle-frenzy': 8, 'shamanic-ritual': 5, 'arcane-disguise': 4, 'puppet-master': 3,
  'master-of-chaos': 4, 'curse': 6, 'mana-suppression': 3,
  'refreshing-bath': 6, 'refreshing-breeze': 6, 'hawk-eyes': 6, 'on-her-own': 5, 'deadly-aim': 6, 'know-your-prey': 4,
  'taunt': 5, 'dueling': 6, 'wolf-s-howl': 5,
};

export const cardRating = (id: string): number => CARD_RATING[id] ?? 5;
export const unitRating = (id: string): number => UNIT_RATING[id] ?? 5;
export const skillRating = (id: string): number => SKILL_RATING[id.slice(id.indexOf('-') + 1)] ?? 5;

/** What owning a card adds to the final score, and to the turns before it. */
export function cardWorth(id: string, ctx: Ctx): number {
  if (id === WOUND) return -woundCost(ctx);
  const type = CARDS[id].type ?? 'basic';
  const r = cardRating(id) / 5;
  if (type === 'spell') return 2 + 3.5 * ctx.rf * r;
  if (type === 'advanced') return 1 + 3 * ctx.rf * r;
  if (type === 'artifact') return 2 + 4 * ctx.rf * r;
  return 0;
}

/** A Wound in the deck: 2 points at the end, and a dead card in the hand every Round until then. */
export function woundCost(ctx: Ctx): number {
  return 2 + W.woundRound * ctx.roundsLeft;
}

/** What the basic cards are worth in hand: fighting cards most, then those that move, then the rest. */
const BASIC_KEEP: Record<string, number> = {
  'rage': 0.62, 'determination': 0.6, 'battle-versatility': 0.68, 'cold-toughness': 0.64, 'swiftness': 0.58, 'swift-reflexes': 0.62,
  'march': 0.5, 'stamina': 0.5, 'tirelessness': 0.54, 'savage-harvesting': 0.52, 'one-with-the-land': 0.58, 'druidic-paths': 0.54,
  'promise': 0.4, 'threaten': 0.42, 'noble-manners': 0.46, 'ruthless-coercion': 0.44,
  'crystallize': 0.4, 'mana-draw': 0.46, 'concentration': 0.6, 'will-focus': 0.64, 'improvisation': 0.5, 'tranquility': 0.5,
};

/** What a card held back for a later turn is worth: what it is likely to do then. */
export function keepWorth(id: string): number {
  if (id === WOUND) return 0;
  const type = CARDS[id].type ?? 'basic';
  const r = cardRating(id);
  return W.keep * (type === 'basic' ? BASIC_KEEP[id] ?? 0.5 : type === 'advanced' ? 0.45 + 0.07 * r : type === 'spell' ? 0.35 + 0.08 * r : 0.45 + 0.08 * r);
}

/** What using a card now costs the turns to come: what it would have done later, less the fresh card drawn in its place. */
export function cardCost(id: string, ctx: Ctx): number {
  return ctx.lastTurn ? 0.01 : Math.max(0.03, keepWorth(id) - ctx.fresh);
}

/** A Unit: its level at the end, and a use each Round until then. */
export function unitWorth(u: { id: string; spent: boolean; wounds: number }, ctx: Ctx): number {
  const def = UNIT[u.id];
  const use = [0, 1.1, 1.7, 2.5, 3.4][def.level] * (unitRating(u.id) / 5);
  // A ready Unit still has this Round's use in it: worth more the more of the Round there is to use it in.
  const uses = ctx.roundsLeft + (u.spent || ctx.lastTurn ? 0 : 0.25 + 0.5 * ctx.roundShare);
  return (u.wounds ? Math.floor(def.level / 2) + 0.35 * use * uses : def.level + use * uses);
}

/** Fame, and the levels it buys: each level is worth more the earlier it comes. */
export function fameWorth(fame: number, ctx: Ctx): number {
  const level = levelFor(fame);
  let v = fame;
  for (let l = 2; l <= level; l++) v += levelWorth(l, ctx);
  // Part of the way to the next level is worth part of it, so that Fame short of a level still counts for something.
  if (level < LEVEL_FAME.length) {
    const from = LEVEL_FAME[level - 1];
    const to = LEVEL_FAME[level];
    v += 0.6 * levelWorth(level + 1, ctx) * ((fame - from) / (to - from));
  }
  return v;
}
const levelWorth = (level: number, ctx: Ctx): number => (level % 2 === 0 ? 1.5 + 6 * ctx.rf : 1 + 5 * ctx.rf);

const REWARD_WORTH = { spell: 2, artifact: 2, advancedAction: 1, unit: 2 } as const;
/** A reward still to be paid at the end of the turn. */
const rewardWorth = (r: RewardKind | 'crystal', ctx: Ctx): number =>
  r === 'crystalRoll' || r === 'crystal' ? crystalWorth(ctx) : r === 'crystals4' ? 4 * crystalWorth(ctx) : REWARD_WORTH[r] + 3 * ctx.rf;
/** A crystal: half a point at the end, and mana until then. */
const crystalWorth = (ctx: Ctx): number => (ctx.finalTurn ? 0.5 : W.crystal);

// ---------------------------------------------------------------- the standing of a hero

/**
 * Everything the hero has, as it would stand if the turn ended here. `turnEnds`: count what the space gives at the
 * end of a turn (a mine's crystal, a glade's healing).
 */
export function standing(state: GameState, ctx: Ctx, turnEnds = true): number {
  const p = state.players[ctx.pid];
  let v = fameWorth(p.fame, ctx);
  let wounds = 0;
  for (const pile of [p.deck, p.hand, p.discard, p.playArea, p.tacticStore, p.setAside]) {
    for (const id of pile) { if (id === WOUND) wounds++; else if (CARDS[id].type) v += cardWorth(id, ctx); }
  }
  for (const u of p.units) {
    v += unitWorth(u, ctx);
    if (u.banner) v += cardWorth(u.banner, ctx);
  }
  let handWounds = 0;
  let kept = 0;
  for (const id of p.hand) { if (id === WOUND) handWounds++; else kept += keepWorth(id); }
  if (turnEnds && !state.combat) {
    // Ended on a lake, the turn is followed by a walk back at a Wound a space; and a turn without a card costs one (rules 8).
    const back = withdrawal(state, p);
    wounds += back;
    handWounds += back;
    if (owesCard(state, p)) kept -= Math.min(...p.hand.filter((id) => id !== WOUND).map(keepWorth));
  }
  const here = state.hexes[key(p.q, p.r)];
  // A glade soothes one Wound as the turn ends there: from the hand first.
  let soothed = 0;
  if (turnEnds && here?.site === 'glade' && wounds > 0) {
    wounds--;
    if (handWounds > 0) { handWounds--; soothed = 1; }
  }
  v -= wounds * woundCost(ctx);
  if (!ctx.lastTurn) {
    // The hand the next turn starts with: the cards kept, and a fresh one for every place they (and Wounds) leave free.
    const draws = Math.max(0, Math.min(p.deck.length, p.handLimit - p.hand.length + soothed));
    v += kept + draws * ctx.fresh - handWounds * W.woundInHand;
  }
  let crystals = p.crystals.red + p.crystals.blue + p.crystals.green + p.crystals.white;
  if (turnEnds && here?.site === 'mine' && here.color && p.crystals[here.color] < 3) crystals++;
  v += crystals * (0.5 + (ctx.finalTurn ? 0 : W.crystal - 0.5)) + p.pendingCrystals * W.crystal;
  v += W.reputation * ctx.rf * reputationWorth(p.reputation);
  for (const r of p.rewards) v += rewardWorth(r, ctx);
  for (const c of p.pending) v += c.kind === 'levelUp' ? 0 : rewardWorth(c.kind, ctx) * (c.kind === 'artifact' ? c.keep ?? 1 : 1);
  for (const hex of Object.values(state.hexes)) {
    if (hex.shields?.[ctx.pid]) v += (hex.owner === ctx.pid ? 7 : hex.owner === undefined ? 3 : 4) + 0.5 * hex.shields[ctx.pid];
    if (hex.owner !== ctx.pid || !hex.site) continue;
    if (hex.site === 'keep') v += 2 + 1.5 * ctx.rf;
    else if (hex.site === 'mageTower' || hex.site === 'monastery') v += 2;
    else if (hex.site === 'den' || hex.site === 'dungeon' || hex.site === 'tomb' || hex.site === 'ruins' || hex.site === 'spawningGrounds') v += 2;
  }
  return v;
}

/** Reputation is worth what it adds to (or takes from) every dealing with locals; the far ends count double. */
function reputationWorth(r: number): number {
  return r <= -6 ? r * 2 : r >= 5 ? r * 1.4 : r;
}

// ---------------------------------------------------------------- what there is to do on the map

export interface Target {
  q: number;
  r: number;
  /** Fought or used from the space itself, or from any space beside it. */
  from: 'on' | 'beside';
  kind: 'rampage' | 'assault' | 'enter' | 'locals' | 'explore' | 'rest';
  worth: number;
  /** Move still needed from each space, on foot at this hour's costs (to stand where the target can be acted on). */
  dist: Map<string, number>;
  /** Whether it is still there to do in a later state. */
  open: (state: GameState) => boolean;
}

const GROUP_STATS: Record<EnemyGroup, { armor: number; attack: number; fame: number; hard: number }> = (() => {
  const out = {} as Record<EnemyGroup, { armor: number; attack: number; fame: number; hard: number }>;
  for (const g of ['orc', 'keep', 'mageTower', 'dungeon', 'city', 'draconum'] as const) {
    const all = Object.values(ENEMY).filter((e) => e.group === g).flatMap((e) => Array<EnemyDef>(e.copies).fill(e));
    const mean = (f: (e: EnemyDef) => number) => all.reduce((n, e) => n + f(e), 0) / all.length;
    out[g] = { armor: mean((e) => toughness(e)), attack: mean((e) => threat(e)), fame: mean((e) => e.fame), hard: 0 };
  }
  return out;
})();

/** Attack points it takes to bring an enemy down with plain attacks. */
function toughness(e: EnemyDef): number {
  return e.armor * (e.resistances.includes('physical') ? 1.6 : 1);
}
/** Block points it takes to stop its attack with plain blocks (0 if it has none of its own). */
function threat(e: EnemyDef): number {
  if (!e.attack) return 4;
  return e.attack.value * (e.abilities.includes('swift') ? 2 : 1) * (e.attack.element === 'physical' ? 1 : 1.5);
}
/** Wounds its unblocked attack leaves on a hero of this Armor. */
function bite(e: EnemyDef, armor: number): number {
  if (!e.attack) return 1.5;
  const wounds = Math.ceil((e.attack.value * (e.abilities.includes('brutal') ? 2 : 1)) / armor);
  return wounds * (e.abilities.includes('poison') ? 2 : 1) + (e.abilities.includes('paralyze') ? 2 : 0);
}

/** How much attack (and block) the hero can bring to a fight in a usual turn. */
export function might(p: Player): number {
  let m = 5.5 + 1.1 * (p.level - 1);
  for (const u of p.units) if (!u.wounds) m += [0, 1.5, 2.5, 4, 5][UNIT[u.id].level] * (u.spent ? 0.5 : 1);
  let extra = 0;
  for (const pile of [p.deck, p.hand, p.discard, p.playArea]) for (const id of pile) if (id !== WOUND && CARDS[id].type) extra += cardRating(id) / 10;
  return m + Math.min(6, extra);
}

interface Foe { armor: number; attack: number; fame: number; bite: number; fortified: boolean }

/**
 * What a fight is worth to walk to: the Fame and prize for winning, by the chance the hero can win it, less the
 * Wounds and cards it is likely to cost. A rough count, used only to decide where to head; fights themselves are
 * played out exactly before they are picked.
 */
function fightWorth(foes: Foe[], prize: number, p: Player, ctx: Ctx, opts: { noUnits?: boolean } = {}): number {
  let power = might(p);
  if (opts.noUnits) power = 5.5 + 1.1 * (p.level - 1) + Math.min(6, power - (5.5 + 1.1 * (p.level - 1))) * 0.4;
  let win = 1;
  let wounds = 0;
  let fame = 0;
  let budget = power * 1.9;
  for (const f of foes) {
    const need = f.armor;
    win *= sigmoid((power - need) / 1.3);
    budget -= need;
    // What is left after the kill goes to blocking; a fortified enemy cannot be shot before it strikes.
    const blocked = budget >= f.attack ? 1 : budget > 0 ? budget / f.attack * 0.5 : 0;
    budget -= Math.min(Math.max(budget, 0), f.attack);
    wounds += (1 - blocked) * f.bite * (f.fortified ? 1 : 0.8);
    fame += f.fame;
    power -= need * 0.5;
  }
  const gain = fameWorth(p.fame + fame, ctx) - fameWorth(p.fame, ctx) + prize;
  return win * gain - wounds * woundCost(ctx) * (0.35 + 0.65 * win) - 1.2;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));

const foeOf = (e: EnemyDef, armor: number, fortified: boolean): Foe =>
  ({ armor: toughness(e) + (fortified ? 1.5 : 0), attack: threat(e), fame: e.fame, bite: bite(e, armor), fortified: fortified || e.abilities.includes('fortified') });
const foeOfGroup = (g: EnemyGroup, armor: number, fortified: boolean): Foe => {
  const s = GROUP_STATS[g];
  return { armor: s.armor + (fortified ? 1.5 : 0), attack: s.attack, fame: s.fame, bite: Math.ceil(s.attack * 0.8 / armor) * 1.15, fortified };
};

const cardPrize = (kind: 'spell' | 'artifact' | 'advancedAction' | 'unit' | 'crystals4', ctx: Ctx): number =>
  kind === 'crystals4' ? 4 * W.crystal : REWARD_WORTH[kind] + 3 * ctx.rf;

/** Move it takes to get to stand on (or beside) a space from everywhere, on foot at this hour's costs. */
export function distancesTo(state: GameState, p: Player, goals: [number, number][]): Map<string, number> {
  // Walk backwards from the goals: leaving a space towards the goal costs what entering the next one would.
  const dist = new Map<string, number>();
  const cost = (hex: Hex): number | null => {
    if (hex.enemy) return null;
    return enterCost(state, BARE(p), hex);
  };
  const open: [number, string][] = [];
  for (const [q, r] of goals) {
    const k = key(q, r);
    if (!state.hexes[k] || dist.has(k)) continue;
    dist.set(k, 0);
    open.push([0, k]);
  }
  while (open.length) {
    let at = 0;
    for (let i = 1; i < open.length; i++) if (open[i][0] < open[at][0]) at = i;
    const [d, k] = open.splice(at, 1)[0];
    if (d > dist.get(k)!) continue;
    const hex = state.hexes[k];
    // Stepping onto `hex` from a neighbour costs hex's terrain; a space that cannot be walked is no way through.
    const enter = cost(hex);
    if (enter === null || (d > 0 && closed(hex, p))) continue;
    for (const [nq, nr] of neighbors(hex.q, hex.r)) {
      const nk = key(nq, nr);
      const from = state.hexes[nk];
      if (!from) continue;
      const nd = d + enter;
      if (nd < (dist.get(nk) ?? Infinity)) {
        dist.set(nk, nd);
        open.push([nd, nk]);
      }
    }
  }
  return dist;
}

/** A space the hero cannot pass through on the way somewhere else: walls that would have to be stormed. */
function closed(hex: Hex, p: Player): boolean {
  if (hex.site === 'keep') return hex.owner !== p.id;
  if (hex.site === 'city') return hex.owner === undefined;
  return hex.site === 'mageTower' && hex.owner === undefined;
}

/** The hero as they walk on an ordinary turn: no card's change to the terrain. */
const BARE = (p: Player): Player => (p.terrain.once || p.terrain.reduce.length || Object.keys(p.terrain.set).length ? { ...p, terrain: { set: {}, reduce: [] } } : p);

/** Everything on the map worth heading for, with what each is worth to this hero now. */
function findTargets(state: GameState, pid: number, ctx: Ctx): Target[] {
  const p = state.players[pid];
  const out: Target[] = [];
  const add = (hex: Hex, from: Target['from'], kind: Target['kind'], worth: number, open: Target['open']): void => {
    if (worth <= 0.4) return;
    const goals: [number, number][] = from === 'on' ? [[hex.q, hex.r]] : neighbors(hex.q, hex.r).filter(([q, r]) => {
      const n = state.hexes[key(q, r)];
      return n && !n.enemy && terrainCost(state, BARE(p), n.terrain) !== null && !closed(n, p);
    });
    if (!goals.length) return;
    out.push({ q: hex.q, r: hex.r, from, kind, worth, dist: distancesTo(state, p, goals), open });
  };
  const hurt = [...p.hand, ...p.deck, ...p.discard].filter((id) => id === WOUND).length;
  const room = p.units.filter((u) => !u.bonded).length < 1 + Math.floor((p.level - 1) / 2);
  for (const hex of Object.values(state.hexes)) {
    const k = key(hex.q, hex.r);
    if (hex.enemy) {
      const e = ENEMY[hex.enemy];
      const rep = (e.group === 'draconum' ? 2 : 1) * W.reputation * ctx.rf;
      add(hex, 'beside', 'rampage', fightWorth([foeOf(e, p.armor, false)], rep, p, ctx), (s) => !!s.hexes[k].enemy);
      continue;
    }
    switch (hex.site) {
      case 'keep':
      case 'mageTower': {
        if (hex.owner !== undefined) {
          // A conquered tower sells Spells; your own keep gives recruits and a bigger hand.
          if (hex.site === 'keep' && hex.owner === pid && room) add(hex, 'on', 'locals', 1 + 2.5 * ctx.rf, () => true);
          break;
        }
        const g = hex.garrison ?? [];
        const foes = g.map((x) => (x.revealed ? foeOf(ENEMY[x.enemyId], p.armor, true) : foeOfGroup(hex.site === 'keep' ? 'keep' : 'mageTower', p.armor, true)));
        const prize = hex.site === 'keep' ? 2 + 1.5 * ctx.rf : 2 + cardPrize('spell', ctx);
        add(hex, 'beside', 'assault', fightWorth(foes, prize, p, ctx) - W.reputation * ctx.rf, (s) => s.hexes[k].owner === undefined);
        break;
      }
      case 'city': {
        if (hex.owner !== undefined) break;
        const foes = (hex.garrison ?? []).map((x) => (x.revealed ? foeOf(ENEMY[x.enemyId], p.armor, true) : foeOfGroup('city', p.armor, true)));
        add(hex, 'beside', 'assault', fightWorth(foes, 7 + foes.length, p, ctx), (s) => s.hexes[k].owner === undefined);
        break;
      }
      case 'den':
        if (hex.owner === undefined && hex.garrison?.length) {
          const g = hex.garrison[0];
          const foe = g.revealed ? foeOf(ENEMY[g.enemyId], p.armor, false) : foeOfGroup('dungeon', p.armor, false);
          add(hex, 'on', 'enter', fightWorth([foe], 2 + 2 * W.crystal, p, ctx), (s) => s.hexes[k].owner === undefined);
        }
        break;
      // (A dungeon or tomb already conquered can be gone down again, for the Fame alone.)
      case 'dungeon': {
        const fresh = hex.owner === undefined;
        add(hex, 'on', 'enter', fightWorth([foeOfGroup('dungeon', p.armor, false)], fresh ? 2 + cardPrize('artifact', ctx) : 0, p, ctx, { noUnits: true }), (s) => fresh === (s.hexes[k].owner === undefined));
        break;
      }
      case 'tomb': {
        const fresh = hex.owner === undefined;
        add(hex, 'on', 'enter', fightWorth([foeOfGroup('draconum', p.armor, false)], fresh ? 2 + cardPrize('artifact', ctx) + cardPrize('spell', ctx) : 0, p, ctx, { noUnits: true }), (s) => fresh === (s.hexes[k].owner === undefined));
        break;
      }
      case 'spawningGrounds':
        if (hex.owner === undefined) {
          const foes = hex.garrison?.length ? hex.garrison.map((x) => (x.revealed ? foeOf(ENEMY[x.enemyId], p.armor, false) : foeOfGroup('dungeon', p.armor, false))) : [foeOfGroup('dungeon', p.armor, false), foeOfGroup('dungeon', p.armor, false)];
          add(hex, 'on', 'enter', fightWorth(foes, 2 + cardPrize('artifact', ctx) + 3 * W.crystal, p, ctx), (s) => s.hexes[k].owner === undefined);
        }
        break;
      case 'ruins': {
        if (hex.owner !== undefined || !hex.ruin) break;
        if (!hex.ruin.revealed) { add(hex, 'on', 'enter', 2.5, (s) => !!s.hexes[k].ruin); break; }
        const token = RUIN[hex.ruin.token];
        if (token.kind === 'altar') {
          // Three mana of one colour for 7 Fame: worth heading for with the crystals to pay most of it.
          const have = p.crystals[token.color];
          const gain = fameWorth(p.fame + 7, ctx) - fameWorth(p.fame, ctx) + 2;
          add(hex, 'on', 'enter', have >= 2 ? gain - 3 : have === 1 ? gain * 0.35 : gain * 0.12, (s) => !!s.hexes[k].ruin);
        } else {
          const foes = hex.garrison?.length ? hex.garrison.map((x) => foeOf(ENEMY[x.enemyId], p.armor, false)) : token.enemies.map((g) => foeOfGroup(g, p.armor, false));
          const prize = 2 + token.rewards.reduce((n, r) => n + cardPrize(r, ctx), 0);
          add(hex, 'on', 'enter', fightWorth(foes, prize, p, ctx), (s) => !!s.hexes[k].ruin);
        }
        break;
      }
      case 'village':
      case 'monastery': {
        if (hex.site === 'monastery' && hex.burned) break;
        // Locals: a recruit while there is a Command token free, and healing for the wounded.
        // (A monastery also teaches: an Advanced Action for 6 Influence, while there is one among the Units.)
        const lesson = hex.site === 'monastery' && state.offers.monastery?.length ? 1 + 1.2 * ctx.rf : 0;
        const worth = Math.max(room ? 1 + 3.2 * ctx.rf : 0, lesson) + Math.min(3, hurt) * 0.5 * woundCost(ctx) * 0.5;
        add(hex, 'on', 'locals', worth, () => true);
        break;
      }
      case 'glade':
        if (hurt > 0) add(hex, 'on', 'rest', 0.55 * woundCost(ctx), () => true);
        break;
      case 'mine':
        if (hex.color && p.crystals[hex.color] < 3) add(hex, 'on', 'rest', W.crystal * 0.8, () => true);
        break;
    }
  }
  // Places from which to explore: any walkable space beside where the next tile may go.
  const slots = exploreSlots(state);
  if (slots.length) {
    const edge: [number, number][] = [];
    for (const [i, j] of slots) {
      for (const [q, r] of slotHexes(i, j)) {
        for (const [nq, nr] of neighbors(q, r)) {
          const n = state.hexes[key(nq, nr)];
          if (n && !n.enemy && terrainCost(state, BARE(p), n.terrain) !== null && !closed(n, p)) edge.push([nq, nr]);
        }
      }
    }
    if (edge.length) {
      const placed = Object.keys(state.placedTiles).length;
      // Unknown land is worth more while there is little known land worth the trip.
      const known = out.filter((t) => t.kind !== 'locals' && t.kind !== 'rest').reduce((n, t) => n + Math.max(0, t.worth), 0);
      const worth = W.explore * (0.4 + ctx.rf) * (known < 8 ? 1.25 : known > 25 ? 0.7 : 1);
      out.push({ q: 0, r: 0, from: 'on', kind: 'explore', worth, dist: distancesTo(state, p, edge), open: (s) => Object.keys(s.placedTiles).length === placed });
    }
  }
  return out;
}

/**
 * How well the hero stands for the turns to come: the best thing within reach, faded by the turns it takes to get
 * there, with a little for the next best (a place with two things to do beats a place with one).
 */
export function potential(state: GameState, ctx: Ctx, at?: string): number {
  if (ctx.finalTurn) return 0;
  const p = state.players[ctx.pid];
  const here = at ?? key(p.q, p.r);
  let best = 0;
  let second = 0;
  for (const t of ctx.targets) {
    if (!t.open(state)) continue;
    const d = t.dist.get(here);
    if (d === undefined) continue;
    // Every step nearer counts: a target a turn's march away is worth `travel` of one at hand, and one that cannot
    // be reached and fought before the game ends is worth nothing.
    const turns = Math.max(0, d - 1) / W.march;
    const v = t.worth * Math.pow(W.travel, turns) * Math.max(0, Math.min(1, (ctx.turnsLeft - turns) / 2));
    if (v > best) { second = best; best = v; } else if (v > second) second = v;
  }
  return W.potential * (best + W.second * second);
}

/** The whole judgement of a place to end a turn in. */
export function judge(state: GameState, ctx: Ctx): number {
  return standing(state, ctx) + potential(state, ctx);
}

/**
 * What a play costs the other heroes, as far as anyone at the table can see (their crystals and Units; never their
 * hands): a crystal melted or a Wound in its place, a card given up to a Mind Read, a Unit spent by an Energy Flow.
 * Counted at a share of its worth, towards the caster.
 */
export function spite(state: GameState, pid: number, a: Action, ctx: Ctx): number {
  if (a.type !== 'playCard' && a.type !== 'useUnit' && a.type !== 'useSkill') return 0;
  const rivals = state.players.filter((p) => p.id !== pid);
  let harm = 0;
  for (const o of a.ops) {
    if (o.op === 'meltdown') for (const r of rivals) harm += r.crystals.red + r.crystals.blue + r.crystals.green + r.crystals.white > 0 ? W.crystal : woundCost(ctx);
    else if (o.op === 'radiance') for (const r of rivals) harm += r.crystals[o.color] * woundCost(ctx);
    else if (o.op === 'mindRead') harm += 0.45 * rivals.length;
    else if (o.op === 'manaClaim' && o.curse) harm += 0.5 * rivals.length;
    else if (o.op === 'spendUnit') harm += 0.5 * [0, 1.1, 1.7, 2.5, 3.4][UNIT[state.players[o.player].units[o.unit].id].level];
  }
  return W.spite * harm;
}
