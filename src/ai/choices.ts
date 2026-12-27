import { BASIC_COLORS, CARDS, WOUND, type Action, type BasicColor, type GameState, type Player } from '../engine';
import { cardRating, keepWorth, skillRating, unitRating, unitWorth, type Ctx } from './value';

/**
 * The choices a hero makes outside the turn's own planning: a tactic for the Round, what to take as a reward or
 * at a level-up, which crystal, what to give up. Each is a plain rule of thumb.
 */

const count = (cards: string[], id: string): number => cards.filter((x) => x === id).length;

/** How many of the hero's cards are of each colour: the mana worth having. */
function colours(p: Player): Record<BasicColor, number> {
  const out: Record<BasicColor, number> = { red: 0, blue: 0, green: 0, white: 0 };
  for (const id of [...p.hand, ...p.deck, ...p.discard, ...p.playArea]) {
    const color = CARDS[id]?.color;
    if (color) out[color] += CARDS[id].type === 'spell' ? 1.5 : 1;
  }
  return out;
}

/** Which tactic to take. Extra cards and extra mana first; the ones that need care to use well come last. */
export function tactic(state: GameState, p: Player, legal: Action[]): Action {
  const wounds = count(p.hand, WOUND);
  const day: Record<number, number> = { 5: 9, 4: 8, 3: 7, 6: 5, 2: 4 + (wounds >= 2 ? 5 : wounds), 1: 3 };
  const night: Record<number, number> = { 2: 9, 5: 8, 3: 6, 4: 5 + (wounds >= 2 ? 4 : wounds), 6: 4, 1: 3 };
  const rate = state.time === 'day' ? day : night;
  const options = legal.filter((a): a is Extract<Action, { type: 'chooseTactic' }> => a.type === 'chooseTactic');
  return options.reduce((x, y) => (rate[y.tactic] > rate[x.tactic] ? y : x));
}

/** The choice a tactic asks for as it is taken. */
export function tacticChoice(state: GameState, p: Player, legal: Action[]): Action {
  const first = legal[0];
  if (first.type === 'rethink') {
    // Swap Wounds for fresh cards, and nothing else.
    const options = legal.filter((a): a is Extract<Action, { type: 'rethink' }> => a.type === 'rethink');
    const score = (a: Extract<Action, { type: 'rethink' }>) => a.handIndices.reduce((n, i) => n + (p.hand[i] === WOUND ? 1 : -2), 0);
    return options.reduce((x, y) => (score(y) > score(x) ? y : x));
  }
  if (first.type === 'stealDie') {
    const want = colours(p);
    const options = legal.filter((a): a is Extract<Action, { type: 'stealDie' }> => a.type === 'stealDie');
    return options.reduce((x, y) => (want[state.source[y.index].color as BasicColor] > want[state.source[x.index].color as BasicColor] ? y : x));
  }
  if (first.type === 'prepare') {
    const options = legal.filter((a): a is Extract<Action, { type: 'prepare' }> => a.type === 'prepare');
    const score = (id: string) => (id === WOUND ? -9 : keepWorth(id) + (CARDS[id].type ? cardRating(id) / 5 : 0));
    return options.reduce((x, y) => (score(y.card) > score(x.card) ? y : x));
  }
  return first;
}

/** End-of-turn picks: the best card or Unit on offer; at a level-up, the best pair of Skill and card. */
export function claim(state: GameState, p: Player, legal: Action[], ctx: Ctx): Action {
  // The deck ran out in the draw: Long Night's three cards are always worth having.
  const refill = legal.find((a) => a.type === 'longNight');
  if (refill) return refill;
  const finish = legal.find((a) => a.type === 'finishTurn');
  if (finish) return finish;
  // A turn in which no card was used ends with a discard: the card that will be missed least (rules 8).
  const tidy = legal.filter((a): a is Extract<Action, { type: 'tidy' }> => a.type === 'tidy');
  if (tidy.length) return tidy.reduce((x, y) => (keepWorth(y.card) < keepWorth(x.card) ? y : x));
  const head = p.pending[0];
  const options = legal.filter((a): a is Extract<Action, { type: 'claim' }> => a.type === 'claim');
  if (!head || !options.length) return legal[0];
  const score = (a: Extract<Action, { type: 'claim' }>): number => {
    switch (head.kind) {
      case 'spell': return a.index < 0 ? 0 : cardRating(state.offers.spells[a.index]);
      case 'advancedAction': return a.index < 0 ? 0 : cardRating(state.offers.advanced[a.index]);
      case 'artifact': return cardRating(head.options![a.index]);
      case 'unit': {
        if (a.index < 0) return 0.5;
        const id = state.offers.units[a.index];
        const worth = unitWorth({ id, spent: false, wounds: 0 }, ctx) + unitRating(id) / 10;
        // A Unit that has to make way is a loss to set against the newcomer.
        return a.disband === undefined ? worth : worth - unitWorth(p.units[a.disband], ctx) - 1.5;
      }
      case 'crystal': return colours(p)[BASIC_COLORS[a.index]] - p.crystals[BASIC_COLORS[a.index]];
      case 'levelUp':
        return (a.skill ? skillRating(a.skill) : 0) + (a.index >= 0 ? 0.8 * cardRating(state.offers.advanced[a.index]) : 0);
    }
  };
  return options.reduce((x, y) => (score(y) > score(x) ? y : x));
}

/** A crystal of the colour the hero's cards use most, among those there is still room for. */
export function crystal(p: Player, legal: Action[]): Action {
  const want = colours(p);
  const options = legal.filter((a): a is Extract<Action, { type: 'chooseCrystal' }> => a.type === 'chooseCrystal');
  const score = (c: BasicColor) => (p.crystals[c] >= 3 ? -10 : want[c] - p.crystals[c]);
  return options.reduce((x, y) => (score(y.color) > score(x.color) ? y : x));
}

/** Mind Read: give up the card that will be missed least; Mind Steal: take the best of what was given up. */
export function mindRead(state: GameState, p: Player, legal: Action[]): Action {
  const yields = legal.filter((a): a is Extract<Action, { type: 'yield' }> => a.type === 'yield');
  if (yields.length) return yields.reduce((x, y) => (keepWorth(p.hand[y.handIndex]) < keepWorth(p.hand[x.handIndex]) ? y : x));
  const steals = legal.filter((a): a is Extract<Action, { type: 'mindSteal' }> => a.type === 'mindSteal' && a.index >= 0);
  if (!steals.length) return legal[0];
  const card = (a: Extract<Action, { type: 'mindSteal' }>) => state.mindRead!.discarded[a.index].card;
  return steals.reduce((x, y) => (cardRating(card(y)) > cardRating(card(x)) ? y : x));
}

/**
 * Things worth doing before the turn is planned, because they show the hero more cards: a Skill that draws, a
 * Wound traded for a card, the night tactics that bring cards back. Null when there is nothing of the kind.
 */
export function opening(state: GameState, p: Player, legal: Action[]): Action | null {
  const sparing = legal.filter((a): a is Extract<Action, { type: 'sparingPower' }> => a.type === 'sparingPower');
  if (sparing.length) {
    // Put two cards by, then take them back together.
    const stash = sparing.find((a) => a.choice === 'stash');
    return stash && p.tacticStore.length < 2 && p.deck.length > 2 ? stash : sparing.find((a) => a.choice === 'take')!;
  }
  // (From rules 8 a hand of nothing but Wounds still has Skills, Units, Healing and the night's tactics to turn to first.)
  if (state.rules < 8 && p.actionsTaken === 0 && legal.some((a) => a.type === 'slowRecovery')) return legal.find((a) => a.type === 'announceEndOfRound') ?? legal.find((a) => a.type === 'slowRecovery')!;
  const longNight = legal.find((a) => a.type === 'longNight');
  if (longNight) return longNight;
  if (state.combat || p.actionDone || p.rested || p.interacted) return null;
  for (const a of legal) {
    if (a.type !== 'useSkill') continue;
    // Motivation; I Feel No Pain. (Skills that draw only after a payment are left to the turn's plan.)
    if (a.ops.every((o) => o.op === 'draw' || o.op === 'token' || o.op === 'fame' || o.op === 'woundDraw') && a.ops.some((o) => o.op === 'draw' || o.op === 'woundDraw')) return a;
  }
  if (p.actionsTaken === 0) {
    const wounds = count(p.hand, WOUND);
    if (wounds >= 2) {
      // Midnight Meditation: the Wounds go back into the deck for fresh cards.
      const options = legal.filter((a): a is Extract<Action, { type: 'meditate' }> => a.type === 'meditate');
      const all = options.find((a) => a.handIndices.length === Math.min(5, wounds) && a.handIndices.every((i) => p.hand[i] === WOUND));
      if (all) return all;
    }
    // The Right Moment: a second turn straight after a turn that starts with a good hand.
    const moment = legal.find((a) => a.type === 'rightMoment');
    if (moment && wounds === 0 && p.hand.length >= 5 && p.deck.length >= 4) return moment;
  }
  return null;
}

/** When nothing better is known: end what can be ended, in the order that does least harm. */
export function fallback(legal: Action[]): Action {
  for (const type of ['keepBanners', 'finishTurn', 'endTurn', 'endPhase', 'forfeit', 'announceEndOfRound', 'slowRecovery'] as const) {
    const a = legal.find((x) => x.type === type);
    if (a) return a;
  }
  const hero = legal.find((a) => a.type === 'assignDamage' && a.to < 0);
  if (hero) return hero;
  const pass = legal.find((a) => (a.type === 'claim' && a.index < 0) || (a.type === 'mindSteal' && a.index < 0));
  return pass ?? legal.find((a) => a.type === 'playCard' && a.mode.startsWith('sideways')) ?? legal[0];
}
