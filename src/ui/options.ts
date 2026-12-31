/**
 * The options of a card half, a Skill or a Unit that cannot be used now (Sam, 2026-12-29: Tranquility in a fight drew a
 * card at once, and that cannot be undone; "there should be a confirm button when playing tranquility to bring up the
 * list of options and if that option is disabled (for healing) it should be a disabled button with a reason").
 *
 * The rules offer only what can be done, so a card that says "Heal 1 or draw a card" has a single action in a fight. Here
 * its other options are found, each with why it cannot be used. Where there are any, the list is always opened first,
 * and they stand in it as disabled buttons. Nothing here changes what the rules allow.
 */
import { CARDS, UNIT, currentPlayerId, movedOut, stillBrings, tooLate, unitAbilitiesOf, unitBonus, type Action, type BasicColor, type Effect, type GameState, type Op, type Player } from '../engine';
import { applyOps, blackPayments, resolutions } from '../engine/effects';
import { cardOf, fork, skillEffectOf } from '../engine/state';
import { cap, effectText, opText } from './text';

export interface Closed { text: string; why: string }
/**
 * Where on the way through an action (its `decisionPath`) its options are told apart, and those that are closed.
 * `after`: the options come after a card has been picked to give up and are the same whichever it is (Improvisation),
 * so they need no step of their own.
 */
export interface OptionList { depth: number; closed: Closed[]; after?: true }

/** One option as printed: what it does, what the rules are asked to see if it can be done, and the mana it takes. */
interface Printed { does: Effect; probe: Effect; mana: (BasicColor | 'black')[]; note?: string; /** Always there out of a fight, even with nothing to heal (G52). */ choice?: true }

/** The options printed in an effect, one within another laid side by side; null where it is one effect. */
function printed(e: Effect, s: GameState, p: Player, mana: Printed['mana'] = [], wrap: (e: Effect) => Effect = (x) => x): Printed[] | null {
  if (e.kind === 'choice') return e.options.flatMap((o) => printed(o, s, p, mana, wrap) ?? [{ does: o, probe: wrap(o), mana, choice: true as const }]);
  if (e.kind === 'payFor') return (Object.keys(e.options) as BasicColor[]).flatMap((color) => {
    const within = (x: Effect): Effect => wrap({ kind: 'payFor', options: { [color]: x } });
    const option = e.options[color]!;
    return printed(option, s, p, [...mana, color], within) ?? [{ does: option, probe: within(option), mana: [...mana, color] }];
  });
  if (e.kind === 'byTime') return printed(s.time === 'night' ? e.night : e.day, s, p, mana, wrap);
  // (An option of a larger effect is named alone: "Attack 3 or Influence 4, and Reputation -1".)
  if (e.kind === 'all' && e.effects.length) return printed(e.effects[0], s, p, mana, wrap);
  return null;
}

/** An effect with its Attacks and Blocks (and Move and Influence, `also`) worth `n` more, for its words alone. */
function worth(e: Effect, n: number, also = false): Effect {
  if (!n) return e;
  if (e.kind === 'attack' || e.kind === 'block' || (also && (e.kind === 'move' || e.kind === 'influence'))) return { ...e, amount: Math.max(0, e.amount + n) };
  if (e.kind === 'all') return { ...e, effects: e.effects.map((x) => worth(x, n, also)) };
  return e;
}

const NOT_IN_FIGHT = 'Not during a fight';
const ONLY_IN_FIGHT = 'Only in a fight';

/** Said of Move, in all its forms, once the hero has dealt with the locals, fought or rested (Sam, 2026-12-30). */
export const NO_MORE_MOVE = "You can't move any more this turn";
const WALKS = new Set<Effect['kind']>(['move', 'moveByUnits', 'moveBonus', 'terrain', 'terrainOnce', 'terrainChoice', 'lakes', 'harvest', 'flight', 'spaceBending', 'agility']);

/** Whether an effect cannot be used now for want of a walk to use it on: it gives Move, and nothing else that counts now. */
export function noMoreMove(e: Effect, s: GameState, p: Player): boolean {
  if (!movedOut(s, p)) return false;
  const walks = (x: Effect): boolean => {
    if (WALKS.has(x.kind)) return true;
    // What comes with the Move can still count: Refreshing Walk heals.
    if (x.kind === 'all') return x.effects.some(walks) && (p.actionDone || p.rested ? !can(x, s, p) : x.effects.every((y) => walks(y) || idle(y)));
    if (x.kind === 'choice') return x.options.some(walks) && x.options.every((y) => walks(y) || idle(y));
    if (x.kind === 'payFor') return Object.values(x.options).every(walks);
    return x.kind === 'byTime' && walks(s.time === 'night' ? x.night : x.day);
  };
  // What brings nothing now either: what is for a fight, and Healing with nothing to heal.
  const idle = (x: Effect): boolean => x.kind === 'ambush' || (x.kind === 'all' && !x.effects.length) || (x.kind === 'heal' && !!x.optional && !can(x, s, p)) || (x.kind === 'tempo' && x.where === 'bottom' && !p.deck.length) || whyNot(x, s, p) === ONLY_IN_FIGHT;
  return walks(e);
}

/**
 * Said of a card half that can be played, but gives only a part of what it says because the hero's moving, or the turn's
 * action, is over: what it gives now, where that is one thing, and why the rest is gone. null where nothing is.
 */
export function partOnly(e: Effect, s: GameState, p: Player, acts: Extract<Action, { ops: Op[] }>[]): { gives: string; why: string; /** For the card itself, on one line. */ brief: string } | null {
  if (!movedOut(s, p) || !acts.length) return null;
  let gone: Op[] = [];
  try { gone = resolutions(s, p, e).flatMap((ops) => { const left = stillBrings(p, ops); return left && left !== ops ? ops.filter((o) => !left.includes(o)) : []; }); } catch { return null; }
  const why = gone.some((o) => o.op === 'move') ? NO_MORE_MOVE : gone.some((o) => o.op === 'influence') ? `Influence is of no use ${p.rested ? 'after resting' : "after this turn's action"}` : '';
  if (!why) return null;
  const gives = new Set(acts.map((a) => a.ops.filter((o) => o.op !== 'pay').map((o) => opText(o, s, p)).join(', ')));
  const only = gives.size === 1 ? `Now only: ${[...gives][0]}` : '';
  return { gives: only, why, brief: only && only.length <= 24 ? only : `Not for ${why === NO_MORE_MOVE ? 'Move' : 'Influence'} any more` };
}

/** Why an effect cannot be used now, whatever mana there is; '' where only mana can be what is missing. */
function whyNot(e: Effect, s: GameState, p: Player): string {
  const phase = s.combat?.phase;
  if (noMoreMove(e, s, p)) return NO_MORE_MOVE;
  if (e.kind === 'influence' && !phase && (p.actionDone || p.rested)) return p.rested ? 'Not after resting' : "Not after this turn's action";
  switch (e.kind) {
    case 'move': case 'influence': case 'lakes': case 'terrain': case 'moveByUnits': return phase ? NOT_IN_FIGHT : '';
    case 'heal': return phase ? NOT_IN_FIGHT : 'No Wounds to heal';
    case 'healUnit': return phase ? NOT_IN_FIGHT : 'No wounded Unit';
    case 'readyUnit': return `No spent Unit of level ${e.maxLevel} or lower`;
    case 'ignoreReputation': return phase ? NOT_IN_FIGHT : 'Already ignored this turn';
    case 'attack':
      if (!phase) return ONLY_IN_FIGHT;
      if (phase === 'attack' || (phase === 'ranged' && (e.ranged || e.siege))) return '';
      return e.ranged || e.siege ? 'Only in the Ranged & Siege or Attack phase' : 'Only in the Attack phase';
    case 'block': case 'landBlock': case 'featureBlock': case 'blockFlag': return !phase ? ONLY_IN_FIGHT : phase === 'block' ? '' : 'Only in the Block phase';
    case 'perEnemy': return whyNot(e.effect, s, p);
    case 'enemy':
      if (!phase) return ONLY_IN_FIGHT;
      if (e.destroy && phase !== 'attack') return 'Only in the Attack phase';
      if ((e.noAttack || e.attack) && phase === 'attack' && !(e.noAttack && (e.armor || e.loseResist))) return 'Not in the Attack phase';
      return 'No enemy it can be used on';
    case 'enemies': return phase ? '' : ONLY_IN_FIGHT;
    case 'attacksBecome': return !phase ? ONLY_IN_FIGHT : phase === 'ranged' || phase === 'attack' ? 'Already in effect' : 'Only in the Ranged & Siege or Attack phase';
    case 'all': return e.effects.map((x) => (can(x, s, p) ? '' : whyNot(x, s, p))).find(Boolean) ?? '';
    default: return '';
  }
}

/** Whether the rules allow it now, and it does something. */
const can = (e: Effect, s: GameState, p: Player): boolean => { try { return resolutions(s, p, e).some((ops) => ops.some((o) => o.op !== 'pay') && !tooLate(s, p, ops)); } catch { return true; } };

/**
 * Why a half of a card cannot be used in the phase of the fight going on ("Only in the Block phase"); '' where the
 * phase is not what stands in the way.
 */
export function phaseWhy(e: Effect, s: GameState, p: Player): string {
  if (!s.combat) return '';
  const why = whyNot(e, s, p);
  return /^(Only in|Not (in|during)) /.test(why) ? why : '';
}

const orList = (words: string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`);

/** Those of the options that cannot be used now, each once, with why. */
function closedOf(options: Printed[], s: GameState, p: Player, words: (o: Printed) => string, name: (text: string, same: Printed[]) => string = (text) => text): Closed[] {
  const open = new Set<string>();
  const shut = new Map<string, Printed[]>();
  for (const o of options) {
    const text = words(o);
    const black = o.mana.includes('black') && !blackPayments(s, p).length;
    // (An option to do no more than the rest of the card does is always there: Song of Wind without its lakes.)
    if (!text || (o.choice && o.does.kind === 'heal' && !s.combat) || (!black && can(o.probe, s, p))) open.add(text);
    else shut.set(text, [...(shut.get(text) ?? []), o]);
  }
  return [...shut].filter(([text]) => !open.has(text)).map(([plain, same]) => {
    const [first] = same;
    const text = name(plain, same);
    const why = can(first.does, s, p) ? '' : whyNot(first.does, s, p);
    if (why) return { text, why };
    if (first.mana.includes('black')) return { text, why: s.time === 'night' || p.blackAnytime ? 'No black mana' : 'Black mana works only at night' };
    if (first.mana.length > 1) return { text, why: `Needs ${first.mana.join(' and ')} mana` };
    const colours = [...new Set(same.flatMap((o) => (o.mana.length ? o.mana : o.does.kind === 'lakes' ? [o.does.color] : [])))];
    return { text, why: colours.length ? `No ${orList(colours)} mana` : 'Not possible right now' };
  });
}

const said = (o: Printed): string => effectText(o.does, true);

/** The game as it stands once these first steps of an action are taken. */
function after(s: GameState, p: Player, ops: Op[]): { s: GameState; p: Player } {
  const next = fork(s);
  applyOps(next, next.players[p.id], ops, true);
  return { s: next, p: next.players[p.id] };
}

/** The four things a card discarded, or a Wound played sideways, can be had for. */
const FOUR = (amount: number): Effect => ({ kind: 'choice', options: [{ kind: 'move', amount }, { kind: 'influence', amount }, { kind: 'attack', amount }, { kind: 'block', amount }] });

const unitOptions = (s: GameState, p: Player, id: string, bonus: number): Closed[] => closedOf(unitAbilitiesOf(s, id).flatMap((ability): Printed[] => {
  const mana: Printed['mana'] = ability.mana ? [ability.mana] : ability.black ? ['black'] : [];
  const wrap = (x: Effect): Effect => (ability.mana ? { kind: 'payFor', options: { [ability.mana]: x } } : x);
  const wounds = ability.woundsSelf ? 'this Unit is wounded' : '';
  return (printed(ability.effect, s, p, mana, wrap) ?? [{ does: ability.effect, probe: wrap(ability.effect), mana }]).map((o) => ({ ...o, choice: undefined, note: wounds }));
}), s, p, (o) => effectText(worth(o.does, bonus), true), (text, same) => {
  // (The same for one mana or for another is one option: "Cold Fire Attack 7 (pay blue or red mana)".)
  const notes = [same[0].mana.length ? `pay ${orList(same.map((o) => o.mana.join(' and ')))} mana` : '', same[0].note ?? ''].filter(Boolean).join('; ');
  return `${text}${notes ? ` (${notes})` : ''}`;
});

/** The options of an effect played with these steps, `depth` decisions into the action. */
function optionsIn(e: Effect, s: GameState, p: Player, ops: Op[], depth: number, bonus = 0): OptionList[] {
  const inner = (gone: number, card: Effect, more = 0): OptionList[] => { const n = after(s, p, ops.slice(0, gone)); return optionsIn(card, n.s, n.p, ops.slice(gone), depth + gone, more); };
  const first = ops[0];
  switch (e.kind) {
    // A card played by way of another has its own options.
    case 'boost': case 'multiply': {
      if (first?.op !== 'playExtra' && first?.op !== 'throwAway') return [];
      const card = cardOf(s, p.hand[first.handIndex]);
      return e.kind === 'boost' ? inner(1, card.strong, e.bonus) : inner(1, e.strong ? card.strong : card.basic);
    }
    case 'offerSpell': {
      const cast = ops[1];
      if (cast?.op !== 'using') return [];
      const spell = cardOf(s, cast.id);
      const effect = cast.strong ? spell.strong : spell.basic;
      return inner(2 + paidFirst(ops.slice(2), effect), effect);
    }
    case 'offerUnitAbility': return first?.op === 'using' ? [{ depth: depth + 1, closed: unitOptions(s, p, first.id, 0) }] : [];
    case 'discardFor': case 'woundSideways': {
      const n = after(s, p, ops.slice(0, 1));
      return [{ depth: depth + 1, closed: closedOf(printed(FOUR(e.kind === 'discardFor' ? e.amount : e.value), n.s, n.p)!, n.s, n.p, said), after: true }];
    }
    default: {
      const options = printed(e, s, p);
      return options && options.length > 1 ? [{ depth, closed: closedOf(options, s, p, (o) => {
        const text = effectText(worth(o.does, bonus, true), true);
        return e.kind === 'payFor' ? `${text}, for ${o.mana.join(' and ')} mana` : text;
      }) }] : [];
    }
  }
}

/** How many of an action's steps pay for the card itself: where the effect asks for mana too, all but the last payment. */
function paidFirst(ops: Op[], e: Effect): number {
  let n = 0;
  while (ops[n]?.op === 'pay') n++;
  return e.kind === 'payFor' && n ? n - 1 : n;
}

const kept = new WeakMap<GameState, Map<string, OptionList[]>>();

/** Where the options of this action are told apart, for those lists that hold an option closed now. */
export function optionLists(a: Action, s: GameState): OptionList[] {
  if (a.type !== 'playCard' && a.type !== 'useUnit' && a.type !== 'useSkill' && a.type !== 'again') return [];
  if (!kept.has(s)) kept.set(s, new Map());
  const known = kept.get(s)!;
  const key = JSON.stringify(a);
  if (!known.has(key)) { let out: OptionList[] = []; try { out = find(a, s).filter((x) => x.closed.length); } catch { /* the actions themselves are still offered */ } known.set(key, out); }
  return known.get(key)!;
}

function find(a: Extract<Action, { ops: Op[] }>, s: GameState): OptionList[] {
  const p = s.players[currentPlayerId(s)!];
  if (a.type === 'useUnit') {
    const u = p.units[a.unit];
    // (A Banner of Courage makes ready a Unit that is spent: it can do nothing else.)
    return u.spent || !UNIT[u.id] ? [] : [{ depth: 1, closed: unitOptions(s, p, u.id, unitBonus(s, p, u)) }];
  }
  if (a.type === 'useSkill') {
    // (Turning a Skill face up again is another matter; and mana of any colour for the same thing is a payment, not an option.)
    const e = skillEffectOf(s, a.skill);
    return e.kind === 'payFor' || a.ops.some((o) => o.op === 'unflip') ? [] : optionsIn(e, s, p, a.ops, 1);
  }
  if (a.type === 'again') { const card = cardOf(s, p.again!.card); return optionsIn(p.again!.strong ? card.strong : card.basic, s, p, a.ops, 1); }
  if (a.type !== 'playCard' || (a.mode !== 'basic' && a.mode !== 'strong')) return [];
  const id = p.hand[a.handIndex];
  if (!CARDS[id]) return [];
  const e = cardOf(s, id)[a.mode];
  // The rules look at the game once the card has left the hand and is paid for.
  const left = fork(s);
  left.players[p.id].hand.splice(a.handIndex, 1);
  const own = paidFirst(a.ops, e);
  const n = after(left, left.players[p.id], a.ops.slice(0, own));
  return optionsIn(e, n.s, n.p, a.ops.slice(own), 1 + own);
}

/** How far into an action the first of its lists stands, which is always opened: the decisions before it take themselves. */
export const firstList = (a: Action, s: GameState): number => Math.min(...optionLists(a, s).map((x) => x.depth));

/** A closed option as its button says it. */
export const closedWords = (x: Closed): string => cap(x.text);
