// Choosing among many actions without reading every combination. An action that takes several decisions (how to
// play the card, what to pay with, what to discard, what to gain) is offered one decision at a time, as a path
// through a tree: every button is the answer to one question, never to two at once.

import { CARDS, ENEMY, SKILL, UNIT, applyAction, currentPlayerId, unitAbilitiesOf, type Action, type Effect, type GameState, type Op, type Player } from '../engine';
import { skillEffectOf } from '../engine/state';
import { deedText } from './phrase';
import { MODE, actionText, afterOp, cap, esc, opText, payText } from './text';
import { kw } from './glossary';
import { actionIcon } from './acticons';
import { closedWords, optionLists, type OptionList } from './options';

export interface Leaf { a: Action; index: number; text: string; path: string[]; /** Taking it cannot be undone. */ fixed?: boolean; /** The lists on its way that hold an option closed now (options.ts). */ lists?: OptionList[] }

/**
 * The mark for something that cannot be taken back: a dark padlock on a bright yellow plate with a dark edge, so that it
 * stands out on dark and on golden buttons alike, in every look (Sam, 2026-12-30: "brighter so it's more noticeable").
 * Pointing at it says what it means.
 */
export const LOCK = '<span class="lock" data-kw="noUndo"><svg viewBox="0 0 18 18" width="18" height="18" aria-label="Cannot be undone"><rect class="plate" x="1" y="1" width="16" height="16" rx="4.5"/><path d="M6.4 8.4V6.6a2.6 2.6 0 0 1 5.2 0v1.8" fill="none" stroke-width="1.8"/><rect class="body" x="4.7" y="8" width="8.6" height="6.4" rx="1.4"/></svg></span>';

/** A payment, not a cheaper way ("pay 1 less for forests this turn": Druidic Paths). */
export const isPay = (label: string): boolean => /^pay (?!\d)/.test(label);

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const tokenStep = (k: number, colour: string): string => `${ORDINAL[k] ?? `${k + 1}th`} mana token: ${colour}`;
const TOKEN_STEP = /^\d\w\w mana token: (\w+)$/;

/**
 * The steps of an effect in words. Several mana tokens gained one after another are numbered, so that "red, then
 * red again" reads as two decisions and not as the same one twice.
 */
function steps(ops: Op[], s: GameState, p: Player): string[] {
  const out: string[] = [];
  for (let i = 0; i < ops.length; i++) {
    const gains = (o: Op | undefined): o is Extract<Op, { op: 'token' | 'specialToken' }> => o?.op === 'token' || o?.op === 'specialToken';
    let end = i;
    while (gains(ops[end])) end++;
    if (end - i >= 2) { for (let k = i; k < end; k++) out.push(tokenStep(k - i, (ops[k] as { color: string }).color)); i = end - 1; continue; }
    // Setting a die is two decisions: which die, and what to.
    const o = ops[i];
    if (o.op === 'setDie' && s.source[o.index]) { out.push(`set the ${s.source[o.index].color} Source die`, `to ${o.color}, for 2 ${o.color} mana tokens`); continue; }
    // Mana Claim is two decisions too: which die, and how its mana comes (Sam, 2026-12-08: no long sentence repeated).
    if (o.op === 'manaClaim' && s.source[o.index]) {
      const colour = s.source[o.index].color;
      out.push(`claim the ${colour} die${o.curse ? ` (the others take a Wound, once a turn, for using ${colour} mana)` : ''}`, o.burst ? `3 ${colour} mana tokens now` : `1 ${colour} mana token at the start of each of your later turns`);
      continue;
    }
    // Mind Read: the colour is the answer, what naming it does is said once above the answers.
    if (o.op === 'mindRead') { out.push(`${o.color}: gain a crystal of the colour named; each other hero discards a Spell or Action card of it from hand, or shows a hand with none${o.steal ? '; you may keep one Action card discarded' : ''}`); continue; }
    const text = opText(o, s, p);
    if (text) out.push(text);
    p = afterOp(o, p);
  }
  return out;
}

/**
 * A Unit or a Skill is asked what it should do before it is asked what that is paid with: Catapults offer "Siege
 * Attack 3", "Siege Fire Attack 5" and "Siege Ice Attack 5", and only then the ways to pay for the one chosen.
 */
function ability(ops: Op[], s: GameState, p: Player, note = ''): string[] {
  let paid = 0;
  while (ops[paid]?.op === 'pay') paid++;
  const tag = (words: string[]): string[] => (note && words.length ? [`${words[0]} (${note})`, ...words.slice(1)] : words);
  if (!paid) return tag(steps(ops, s, p));
  return [`${steps(ops.slice(paid), s, p).join(', ') || 'no effect'}${note ? ` (${note})` : ''}`, ...steps(ops.slice(0, paid), s, p)];
}

/** Whether an effect holds "by paying a blue mana, lakes can be crossed too". */
const hasLakes = (e: Effect): boolean => JSON.stringify(e).includes('"kind":"lakes"');
/** The answer that pays nothing more, where a further mana could be added for more. */
export const PAY_NOTHING = 'pay nothing more';
/** The further mana, or none, before what comes of it. */
function lakesPath(ops: Op[], s: GameState, p: Player): string[] {
  const at = ops.findIndex((o, i) => o.op === 'terrain' && o.set?.lake !== undefined && ops[i + 1]?.op === 'pay');
  let own = 0;
  while (ops[own]?.op === 'pay') own++;
  if (at < 0) return [...steps(ops.slice(0, own), s, p), PAY_NOTHING, ...steps(ops.slice(own), s, p)];
  let end = at + 1;
  while (ops[end]?.op === 'pay') end++;
  return [...steps(ops.slice(0, own), s, p), ...steps(ops.slice(at + 1, end), s, p), ...steps([...ops.slice(own, at), ops[at], ...ops.slice(end)], s, p)];
}

/** The words that mark an ability that wounds its own Unit; buttons carrying them are marked (G116). */
export const SELF_WOUND = 'this Unit is wounded';

/**
 * G116: what using a Unit's ability costs beyond spending the Unit, said on the button itself: the mana it asks
 * for, and that the Unit is wounded by it. '' when it costs nothing more.
 */
export function unitAbilityNote(s: GameState, unitId: string, index: number): string {
  const def = unitAbilitiesOf(s, unitId)[index];
  if (!def) return '';
  return [def.mana ? `pay ${def.mana} mana` : '', def.black ? 'pay black mana' : '', def.woundsSelf ? SELF_WOUND : ''].filter(Boolean).join('; ');
}

/** The decisions that make up an action, from the first to the last. A simple action is a path of one. */
export function decisionPath(a: Action, s: GameState): string[] {
  const whole = (): string[] => { try { return [actionText(a, s)]; } catch { return [a.type]; } };
  try {
    const p = s.players[currentPlayerId(s)!];
    switch (a.type) {
      case 'playCard': {
        const rest = { ...p, hand: p.hand.filter((_, i) => i !== a.handIndex) };
        // "Pay mana of a colour for the effect of that colour": what one wants is decided first, then how to pay for it.
        const card = CARDS[p.hand[a.handIndex]];
        let effect = a.mode === 'basic' ? card.basic : a.mode === 'strong' ? card.strong : null;
        // A Unit borrowed from the offer (Call to Arms): what it should do is asked before what that is paid with.
        const borrowed = a.ops.findIndex((o) => o.op === 'using' && o.kind === 'unit');
        if (borrowed >= 0) return [MODE[a.mode], ...steps(a.ops.slice(0, borrowed + 1), s, rest), ...ability(a.ops.slice(borrowed + 1), s, rest)];
        // A Spell cast from the offer (Magic Talent) is read by its own effect from there on.
        const cast = a.ops.find((o): o is Extract<Op, { op: 'using' }> => o.op === 'using' && o.kind === 'spell');
        if (cast) {
          effect = cast.strong ? CARDS[cast.id].strong : CARDS[cast.id].basic;
        }
        // Several cards given up in one play (Sword of Justice, in games of before 2026-12-29): one answer names them all.
        if (effect?.kind === 'swordDiscard' && a.ops.some((o) => o.op === 'discard')) {
          const given = a.ops.filter((o): o is Extract<Op, { op: 'discard' }> => o.op === 'discard').map((o) => CARDS[rest.hand[o.handIndex]]?.name ?? 'a card').reverse();
          const after = steps(a.ops.filter((o) => o.op !== 'discard'), s, rest);
          return [MODE[a.mode], given.length ? `discard ${given.join(' and ')}` : 'discard nothing', ...after];
        }
        // The same for Crystallize. The mana comes first, as it decides the rest (Sam, 2026-12-30: "not only should you
        // pick the mana first, but the panel should tell you before you pick which mana to pay the benefits").
        const bought = effect?.kind === 'payFor' || (effect?.kind === 'crystallize' && !effect.free);
        const price = bought ? a.ops.map((o) => o.op).lastIndexOf('pay') : -1;
        if (price >= 0) return [MODE[a.mode], ...steps(a.ops.slice(0, price + 1), s, rest), steps(a.ops.slice(price + 1), s, rest).join(', ') || 'no effect'];
        // Song of Wind: a blue mana more, or none, for crossing lakes.
        if (effect && hasLakes(effect)) return [MODE[a.mode], ...lakesPath(a.ops, s, rest)];
        // A Spell taken from the offer for mana of its colour (Magic Talent): which Spell first, then what it is paid with.
        const taken = effect?.kind === 'gainFromOffer' && effect.cost === 'mana' ? a.ops.findIndex((o) => o.op === 'takeOffer') : -1;
        // The mana for Magic Talent's own strong side comes first: it is asked on the card, before the Spell (Sam, 2026-12-08).
        if (taken >= 0) {
          const own = a.mode === 'strong' && a.ops[0]?.op === 'pay' && taken !== 0 ? 1 : 0;
          return [MODE[a.mode], ...steps(a.ops.slice(0, own), s, rest), ...steps([a.ops[taken]], s, rest), ...steps(a.ops.filter((_, i) => i !== taken && i >= own), s, rest)];
        }
        // Energy Flow: each other hero in turn is an answer of its own, "none of theirs" among them.
        if (effect?.kind === 'energyFlow') {
          const { maxLevel } = effect;
          const drained = (id: number) => a.ops.find((o): o is Extract<Op, { op: 'spendUnit' }> => o.op === 'spendUnit' && o.player === id);
          const others = s.players.filter((x) => x.id !== p.id && x.units.some((u) => !u.spent && UNIT[u.id].level <= maxLevel));
          return [MODE[a.mode], ...steps(a.ops.filter((o) => o.op !== 'spendUnit'), s, rest), ...others.map((x) => { const o = drained(x.id); return o ? opText(o, s, rest) : `spend none of ${x.name}'s Units`; })];
        }
        // Meditation, strong: where the cards go is asked first, then each card; a second copy of a card says so.
        const placed = a.ops.filter((o): o is Extract<Op, { op: 'undiscard' }> => o.op === 'undiscard');
        if (effect?.kind === 'meditation' && placed.length) {
          const names = placed.map((o, i) => `${placed.slice(0, i).some((x) => x.card === o.card) ? 'a second ' : ''}${CARDS[o.card].name}`);
          return [MODE[a.mode], ...steps(a.ops.filter((o) => o.op !== 'undiscard'), s, rest), `put ${placed[0].where === 'top' ? 'on top of' : 'under'} the deck`, ...names];
        }
        const ops = steps(a.ops, s, rest);
        return [MODE[a.mode], ...(ops.length ? ops : ['no effect'])];
      }
      case 'useUnit': {
        // G116: the button says what the ability costs. Mana the effect itself asks for (Altem Mages' 7 and 9) is
        // read off what is paid.
        let note = unitAbilityNote(s, p.units[a.unit].id, a.ability);
        if (!note.includes('pay ')) {
          const paid = a.ops.filter((o): o is Extract<Op, { op: 'pay' }> => o.op === 'pay').map((o) => ('as' in o.payment ? o.payment.as : 'color' in o.payment ? o.payment.color : 'black'));
          if (paid.length) note = [`pay ${[...new Set(paid)].join(' and ')} mana`, note].filter(Boolean).join('; ');
        }
        return [UNIT[p.units[a.unit].id].name, ...ability(a.ops, s, p, note)];
      }
      case 'useSkill': {
        const e = skillEffectOf(s, a.skill);
        const name = SKILL[a.skill].name;
        // The mana first, where it decides what the Skill does (Regenerate, Universal Power, Secret Ways).
        if (e.kind === 'payFor') {
          const paid = a.ops.findIndex((o) => o.op !== 'pay');
          const at = paid < 0 ? a.ops.length : paid;
          return [name, ...steps(a.ops.slice(0, at), s, p), steps(a.ops.slice(at), s, p).join(', ') || 'no effect'];
        }
        if (hasLakes(e)) return [name, ...lakesPath(a.ops, s, p)];
        // (Arcane Disguise: what it does before what it costs, that it is turned face down.)
        return [name, ...ability([...a.ops.filter((o) => o.op !== 'flip'), ...a.ops.filter((o) => o.op === 'flip')], s, p)];
      }
      // Maximal Effect: what the card thrown away does this time.
      case 'again': { const ops = steps(a.ops, s, p); return [CARDS[p.again!.card].name, ...(ops.length ? ops : ['no effect'])]; }
      case 'recruit': return a.disband === undefined ? whole() : [`Recruit ${UNIT[s.offers.units[a.index]].name} (${UNIT[s.offers.units[a.index]].cost})`, `disbanding ${UNIT[p.units[a.disband].id].name}`];
      case 'buy': return a.item === 'spell' ? [`Buy ${CARDS[s.offers.spells[a.index!]].name} (7 Influence)`, `pay ${payText(a.payment!, s)}`] : whole();
      case 'claim': {
        const head = p.pending[0];
        if (head.kind === 'levelUp' && a.skill) return [`Skill: ${SKILL[a.skill].name}`, a.index >= 0 ? `with ${CARDS[s.offers.advanced[a.index]].name}` : 'with no Advanced Action'];
        if (head.kind === 'unit' && a.index >= 0 && a.disband !== undefined) return [`Take ${UNIT[s.offers.units[a.index]].name}`, `disbanding ${UNIT[p.units[a.disband].id].name}`];
        return whole();
      }
      // Resting is one decision, then which card to give up for it.
      case 'rest': return ['Rest', `discard ${CARDS[p.hand[a.handIndex]].name}`];
      // Any card of the deck: sorted by colour first, so that sixteen names are never shown at once.
      case 'prepare': { const colour = CARDS[a.card].color ?? 'other'; return ['Preparation: take a card', `${colour.charAt(0).toUpperCase()}${colour.slice(1)} cards`, CARDS[a.card].name]; }
      default: return whole();
    }
  } catch { return whole(); }
}

/** Dice of the Source that decisions taken so far have already spoken for, while the rest of the action is still open. */
export interface HeldDice { /** Which dice, by their place in the Source. */ dice: number[]; /** How many of them count against the dice the turn allows. */ used: number; /** Further dice the decisions allow. */ extra: number; /** The die kept with Mana Steal, which counts against nothing. */ stolen?: true }

/**
 * The Source dice settled by the decisions of `trail`, for an action that begins with them (Sam, 2026-12-28: a die that
 * pays for Magic Talent's strong effect is used up as soon as that is chosen, not only once the Spell is chosen too).
 * Each step of the action that takes a die is looked for by its own words among the decisions, each as often as it was
 * taken: a payment still to be chosen is not among them.
 */
export function heldDice(a: Action, trail: string[], s: GameState): HeldDice {
  const out: HeldDice = { dice: [], used: 0, extra: 0 };
  if (!('ops' in a)) return out;
  const p = s.players[currentPlayerId(s)!];
  const left = [...trail];
  const said = (words: string, whole = true): boolean => {
    const at = left.findIndex((label) => (whole ? label === words : label.includes(words)));
    if (at >= 0 && whole) left.splice(at, 1);
    return at >= 0;
  };
  for (const o of a.ops) {
    if ((o.op === 'pay' || o.op === 'polarize') && (o.payment.from === 'die' || o.payment.from === 'blackDie')) {
      if (said(opText(o, s, p))) { out.dice.push(o.payment.index); out.used++; }
    } else if ((o.op === 'pay' || o.op === 'polarize') && o.payment.from === 'stolen') {
      if (said(opText(o, s, p))) out.stolen = true;
    // Mana Draw and Mana Claim take a die beside the one the turn allows.
    } else if (o.op === 'setDie' || o.op === 'manaClaim') {
      if (said(steps([o], s, p)[0])) out.dice.push(o.index);
    } else if (o.op === 'extraDie' && said(opText(o, s, p), false)) out.extra++;
  }
  return out;
}

/**
 * The same choice is offered once. Two actions that are made of the same steps in another order and leave the
 * game in exactly the same state (a blue crystal for the card and the blue die for its effect, or the other way
 * round) are one choice to the player; the first of them stands for both. Not so where there is something else to
 * decide between the two payments (`apart`): Magic Talent paid with the blue die and its blue Spell with the crystal is
 * reached through the die alone, and would be missing among the Spells there.
 */
export function distinct(leaves: Leaf[], s: GameState): Leaf[] {
  const after = new Map<Leaf, string>();
  const state = (l: Leaf): string => { if (!after.has(l)) { let out = `? ${l.index}`; try { out = JSON.stringify(applyAction(s, l.a, true).state); } catch { /* not an action for now */ } after.set(l, out); } return after.get(l)!; };
  const apart = (l: Leaf, other: Leaf): boolean => {
    const from = l.path.findIndex((label, i) => label !== other.path[i]);
    if (from < 0 || !isPay(l.path[from]) || !isPay(other.path[from] ?? '')) return false;
    const next = l.path[from + 1];
    // (Pure Magic: the second mana decides what the first one is for, so either may come first.)
    return !!next && leaves.some((x) => x.path[from + 1] !== next && l.path.slice(0, from + 1).every((label, i) => x.path[i] === label));
  };
  const seen = new Map<string, Leaf[]>();
  return leaves.filter((l) => {
    // Choices made by ticking things (cards to swap, dice to re-roll, enemies) are told apart by what is ticked, never
    // by how they turn out: a re-roll tried with the coming roll can look like another, and one die would vanish.
    if (itemsOf(l.a)) return true;
    const key = [...l.path].sort().join('\u0001');
    const alike = seen.get(key) ?? [];
    if (alike.some((other) => !apart(l, other) && state(other) === state(l))) return false;
    seen.set(key, [...alike, l]);
    return true;
  });
}

const WORDS = ['pay', 'discard', 'throw away', 'with', 'disbanding', 'set the', 'to', 'claim the'];
const ASK: Record<string, string> = { pay: 'What do you pay with?', discard: 'Which card do you discard?', 'throw away': 'Which card do you throw away?', with: 'With which card?', disbanding: 'Which Unit do you disband?', 'set the': 'Set', to: 'Set it to', 'claim the': 'Keep a Source die until the Round ends' };

/**
 * What a set of answers has in common, to be asked once above them: "discard Stamina" and "discard Promise" become
 * the question "Discard" with the answers "Stamina" and "Promise"; "2nd mana token: red" and "2nd mana token:
 * blue" become "2nd mana token" with "Red" and "Blue".
 */
export function question(labels: string[]): { ask: string; short: (label: string) => string } {
  const up = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  if (labels.length > 1) {
    const word = WORDS.find((w) => labels.every((label) => (w === 'pay' ? isPay(label) : label.startsWith(`${w} `))));
    if (word) return { ask: ASK[word], short: (label) => up(label.slice(word.length + 1)) };
    const cut = labels[0].indexOf(': ');
    const head = cut > 0 && cut <= 24 ? labels[0].slice(0, cut + 2) : '';
    if (head && labels.every((label) => label.startsWith(head) && label.length > head.length)) return { ask: up(head.slice(0, -2)), short: (label) => up(label.slice(head.length)) };
    // The same words after each short answer ("red: …", "blue: …"): they are said once, above the answers.
    const tail = cut > 0 && cut <= 24 ? labels[0].slice(cut) : '';
    if (tail.length > 2 && labels.every((label) => { const k = label.indexOf(': '); return k > 0 && k <= 24 && label.slice(k) === tail; })) return { ask: up(tail.slice(2)), short: (label) => up(label.slice(0, label.indexOf(': '))) };
  }
  return { ask: '', short: up };
}

const choose = (n: number, k: number): number => { let out = 1; for (let i = 1; i <= k; i++) out = (out * (n - k + i)) / i; return Math.round(out); };

function orderings(items: string[]): string[][] {
  if (items.length < 2) return [items];
  const out: string[][] = [];
  [...new Set(items)].forEach((first) => { const rest = [...items]; rest.splice(rest.indexOf(first), 1); for (const tail of orderings(rest)) out.push([first, ...tail]); });
  return out;
}

/**
 * "Any three mana tokens" reaches the screen as one action for each mix of colours, listed in a fixed colour
 * order: red before blue before green before white. Taken as steps, that would let a red token be followed by
 * any colour and a white one only by white. So each such action is also offered under every order its tokens can
 * be picked in: whatever the first pick, every colour is still there for the next.
 */
export function anyOrder(leaves: Leaf[]): Leaf[] {
  const run = (l: Leaf): [number, number] | null => {
    const from = l.path.findIndex((label) => TOKEN_STEP.test(label));
    if (from < 0) return null;
    let to = from;
    while (to < l.path.length && TOKEN_STEP.test(l.path[to])) to++;
    return [from, to];
  };
  const colours = (l: Leaf, [from, to]: [number, number]) => l.path.slice(from, to).map((label) => label.match(TOKEN_STEP)![1]);
  // Leaves that agree on everything before their tokens choose among the same mixes.
  const families = new Map<string, Leaf[]>();
  for (const l of leaves) { const at = run(l); if (at) { const key = `${l.path.slice(0, at[0]).join('\u0001')}\u0002${at[1] - at[0]}`; if (!families.has(key)) families.set(key, []); families.get(key)!.push(l); } }
  const free = new Set<Leaf>();
  for (const family of families.values()) {
    const at = run(family[0])!;
    const size = at[1] - at[0];
    const mixes = new Set(family.map((l) => [...colours(l, run(l)!)].sort().join(' ')));
    const palette = new Set(family.flatMap((l) => colours(l, run(l)!)));
    // Every mix of these colours is on offer: a free choice, token by token. (A fixed token followed by a chosen one is not.)
    if (mixes.size > 1 && mixes.size === choose(palette.size + size - 1, size)) family.forEach((l) => free.add(l));
  }
  if (!free.size) return leaves;
  return leaves.flatMap((l) => {
    if (!free.has(l)) return [l];
    const at = run(l)!;
    return orderings(colours(l, at)).map((order) => ({ ...l, path: [...l.path.slice(0, at[0]), ...order.map((colour, k) => tokenStep(k, colour)), ...l.path.slice(at[1])] }));
  });
}

export interface TreeView {
  html: string;
  /** What each branch button leads to, by the number in its `data-pick`. */
  targets: string[][];
  /** How many decisions are behind this view: taken by the player, or with a single answer. */
  depth: number;
  /** The actions offered as buttons in this view, each with the decisions that make it up. */
  acts: { index: number; path: string[] }[];
  /** The decisions behind this view, in words, those with a single answer among them. */
  trail: string[];
  /** One of the actions they can still lead to. */
  on: Action;
  /** Where one step back leads, which Undo takes (Sam, 2026-12-30: no arrow for it); null where no step was taken. */
  back: string[] | null;
}

/**
 * The decisions that take themselves when a card half, a Skill or a Unit is clicked: those with a single answer, up to
 * the first list with an option that is closed now. That list is always opened, whatever it still offers. Null: there is
 * nothing to ask, and the click plays the one action there is.
 */
/** A step that gives up a card, or plays one along: never taken unseen, even where there is only one card for it. */
export const spends = (label: string): boolean => /^(?:discard|throw away|with) (?!a Wound|every )/.test(label);

export function openingPath(acts: Action[], s: GameState): string[] | null {
  const lists = acts.map((a) => optionLists(a, s));
  const all = acts.map((a) => decisionPath(a, s));
  // (Mana a Skill takes is never spent unseen: the panel says what other mana would have brought.)
  if (acts.length === 1 && !lists[0].length) return all[0].some(spends) || (acts[0].type === 'useSkill' && all[0].some(isPay)) ? all[0].slice(0, 1) : null;
  const first = Math.min(...lists.flat().map((x) => x.depth));
  let shared = 0;
  while (shared < first && all.every((path) => path.length > shared + 1 && path[shared] === all[0][shared])) shared++;
  return all[0].slice(0, shared);
}

/**
 * The buttons for a set of actions, given the decisions taken so far. `first` is the number the first branch
 * button gets, so that several trees can share one screen. `foldable`: going back from the first step leads
 * somewhere (the list folds up again), so there is a step back even there.
 */
export function treeView(given: Leaf[], picks: string[], heading: string, first = 0, foldable = false): TreeView {
  const all = anyOrder(given);
  const targets: string[][] = [];
  // Decisions that no longer lead anywhere are forgotten.
  let taken = picks.filter((_, i) => all.some((l) => picks.slice(0, i + 1).every((label, k) => l.path[k] === label)));
  if (taken.length !== picks.length) taken = [];
  let leaves = all.filter((l) => taken.every((label, k) => l.path[k] === label));
  let depth = taken.length;
  const trail = [...taken];
  /** The options closed at the step now asked; and whether an answer leads on to a list of its own that has some. */
  const listAt = (l: Leaf, at: number) => l.lists?.find((x) => x.depth === at);
  const leadsOn = (l: Leaf) => !!l.lists?.some((x) => !x.after && x.depth > depth);
  // A decision with only one answer is taken for the player and shown as part of the way so far. (Not where the other
  // answers are only closed for now: they are shown, each with why.)
  while (leaves.length > 1 && !listAt(leaves[0], depth) && leaves.every((l) => l.path.length > depth + 1 && l.path[depth] === leaves[0].path[depth])) trail.push(leaves[0].path[depth++]);
  const longest = Math.max(...leaves.map((l) => l.path.length));
  // Every button carries the mark of what it does before its words (G123).
  // A button that defeats an enemy glows (Sam, 2026-12-07): it is offered only when the Attack gathered is enough.
  const button = (l: Leaf, text: string) => `<button data-act="${l.index}" data-terms${l.a.type === 'endTurn' || l.a.type === 'finishTurn' ? ' class="primary"' : l.a.type === 'attack' ? ' class="defeat"' : text.includes(SELF_WOUND) ? ' class="selfwound"' : ''}>${actionIcon(text, l.a)}${deedText(text)}${l.fixed ? LOCK : ''}</button>`;
  // An answer that leaves nothing more to decide, with what it brings: "Green token → green crystal" under a
  // question, "take a Wound, Attack 9" where the answer is the first part of one effect.
  // A payment that follows with no choice in it is put in brackets: "Blue crystal (pay blue Source die)".
  const settled = (answer: string, l: Leaf, at: number, asked: boolean): string => {
    const rest = l.path.slice(at + 1);
    if (!rest.length) return cap(answer);
    if (asked) return `${cap(answer)} → ${rest.join(', ')}`;
    const pays = rest.filter(isPay);
    const others = rest.filter((label) => !isPay(label));
    return `${cap([answer, ...others].join(', '))}${pays.length ? ` (${pays.join(', ')})` : ''}`;
  };
  let buttons = '';
  let ask = '';
  const groups = new Map<string, Leaf[]>();
  for (const l of leaves) { const label = l.path[depth] ?? l.text; if (!groups.has(label)) groups.set(label, []); groups.get(label)!.push(l); }
  // Two decisions are never run together on one button, however few the buttons would be: which card to discard
  // is asked, and then what for. Only an answer that settles everything is a button at once, and then it says
  // what follows from it.
  const stepwise = [...groups.values()].some((g) => g.length > 1 || leadsOn(g[0]));
  const acts: TreeView['acts'] = [];
  const leafButton = (l: Leaf, text: string) => { acts.push({ index: l.index, path: l.path }); return button(l, text); };
  if (depth >= longest || !stepwise) {
    const next = (l: Leaf) => l.path[Math.min(depth, l.path.length - 1)];
    const q = depth === 0 ? null : question(leaves.map(next));
    if (q) ask = q.ask;
    // Where every answer brings the same thing, it is said once after them and not on each button.
    const brings = leaves.map((l) => l.path.slice(depth + 1).join(', '));
    const same = depth > 0 && leaves.length > 1 && brings[0] !== '' && brings.every((b) => b === brings[0]);
    buttons = leaves.map((l) => leafButton(l, q ? (same ? cap(q.ask ? q.short(next(l)) : next(l)) : settled(q.ask ? q.short(next(l)) : next(l), l, depth, !!q.ask)) : l.text)).join('');
    if (same) buttons += `<span class="then" data-terms>→ ${kw(brings[0])}</span>`;
  } else {
    // "discard Stamina", "discard Promise": the common word becomes the question.
    const q = question([...groups.keys()]);
    ask = q.ask;
    const short = q.short;
    for (const [label, group] of groups) {
      if (group.length === 1 && !leadsOn(group[0])) {
        buttons += leafButton(group[0], depth === 0 ? group[0].text : settled(short(label), group[0], depth, !!ask));
      } else {
        targets.push([...trail, label]);
        buttons += `<button class="branch${group.every((l) => l.a.type === 'attack') ? ' defeat' : ''}${label.includes(SELF_WOUND) ? ' selfwound' : ''}" data-pick="${first + targets.length - 1}" data-terms${group.length > 1 ? ` title="${group.length} ways"` : ''}>${actionIcon(short(label), group[0].a)}${deedText(short(label))}${group.every((l) => l.fixed) ? LOCK : ''} <span class="more">▸</span></button>`;
      }
    }
  }
  // What the card, Skill or Unit says it can do besides, and why not now. Where the options come after a card to give up
  // and each such card is a button that says all it does, they stand beside those buttons.
  const beside = stepwise || depth === 0 ? undefined : leaves[0].lists?.find((x) => x.after && x.depth > depth);
  const closed = (listAt(leaves[0], depth) ?? (beside && leaves.every((l) => JSON.stringify(l.lists) === JSON.stringify(leaves[0].lists)) ? beside : undefined))?.closed ?? [];
  buttons += closed.map((x) => `<button class="closedopt" disabled>${actionIcon(x.text)}<span>${esc(closedWords(x))}<small>${esc(x.why)}</small></span></button>`).join('');
  let crumbs = '';
  let back: string[] | null = null;
  if (trail.length) {
    // Going back undoes the last decision the player took themself: the last step at which there was more than
    // one answer. Where every step so far had only one, there is nothing to go back to.
    let last = -1;
    taken.forEach((_, i) => { if (new Set(all.filter((l) => taken.slice(0, i).every((label, k) => l.path[k] === label)).map((l) => l.path[i])).size > 1) last = i; });
    back = last >= 0 ? taken.slice(0, last) : foldable && taken.length ? [] : null;
    crumbs = `<span class="crumbs">${trail.map((label) => `<span>${esc(label)}</span>`).join('<i>›</i>')}</span>`;
  }
  return { html: `${heading}${crumbs}${ask ? `<span class="ask">${ask}</span>` : ''}${buttons}`, targets, depth, acts, trail, on: leaves[0].a, back };
}

// ---------------------------------------------------------------- choosing several things at once

export const FAMILIES = ['rethink', 'meditate', 'manaSearch', 'attack', 'challenge'] as const;
export type Family = typeof FAMILIES[number];

/** The things an action of one of these kinds picks out: cards to swap, dice to re-roll, enemies to strike or challenge. */
export function itemsOf(a: Action): (string | number)[] | null {
  return a.type === 'rethink' || a.type === 'meditate' ? a.handIndices : a.type === 'manaSearch' ? a.dice : a.type === 'attack' || a.type === 'challenge' ? a.targets : null;
}

const same = (a: (string | number)[], b: (string | number)[]): boolean => a.length === b.length && a.every((x) => b.includes(x));

/**
 * Why Mana Search cannot re-roll the dice ticked: it takes two at most, and gold ones, no use at night, come before
 * any others. (With two gold dice or more only they can be ticked, so the second reason is always about a single one.)
 */
const searchRefusal = (dice: number): string => (dice > 2 ? 'Two dice at most' : 'Pick the gold die first');

/**
 * Tick boxes in place of a button for every combination: the player ticks what they mean, and one button does it
 * if that combination is allowed.
 */
export function setView(family: Family, leaves: Leaf[], chosen: (string | number)[], s: GameState): string {
  const p = s.players[currentPlayerId(s)!];
  const items = [...new Set(leaves.flatMap((l) => itemsOf(l.a)!))];
  const name = (item: string | number): string => {
    switch (family) {
      case 'rethink': case 'meditate': return CARDS[p.hand[item as number]].name;
      case 'manaSearch': return `${s.source[item as number].color} die`;
      case 'attack': return ENEMY[s.combat!.enemies[item as number].enemyId].name;
      case 'challenge': return ENEMY[s.hexes[item as string].enemy!].name;
    }
  };
  const picked = chosen.filter((c) => items.includes(c));
  const match = leaves.find((l) => same(itemsOf(l.a)!, picked));
  const title = { rethink: 'Rethink: tick the cards to swap', meditate: 'Meditation: tick the cards to swap', manaSearch: 'Mana Search: tick the dice to re-roll', attack: 'Attack: tick the enemies to strike together', challenge: 'Challenge: tick the enemies to fight' }[family];
  const none = !picked.length ? { rethink: 'Tick the cards to swap', meditate: 'Tick the cards to swap', manaSearch: 'Tick the dice to re-roll', attack: 'Tick at least one enemy', challenge: 'Tick at least one enemy' }[family]
    : { rethink: 'That many cannot be swapped', meditate: 'That many cannot be swapped', manaSearch: searchRefusal(picked.length), attack: 'Not enough Attack for these together', challenge: 'These cannot be fought together' }[family];
  return `<div class="pickset" data-family="${family}"><span class="ask">${title}</span>${items.map((item) => `<button class="tick${picked.includes(item) ? ' on' : ''}" data-tick="${esc(String(item))}">${picked.includes(item) ? '☑' : '☐'} ${esc(name(item))}</button>`).join('')}
    ${match ? `<button class="primary${match.a.type === 'attack' ? ' defeat' : ''}" data-act="${match.index}" data-terms>${actionIcon(match.text, match.a)}${deedText(match.text)}${match.fixed ? LOCK : ''}</button>` : `<button disabled>${actionIcon(none, leaves[0]?.a)}${none}</button>`}</div>`;
}
