// Choosing among many actions without reading every combination. An action that takes several decisions (how to
// play the card, what to pay with, what to discard, what to gain) is offered one decision at a time, as a path
// through a tree; a short list is still shown whole.

import { CARDS, ENEMY, SKILL, UNIT, currentPlayerId, type Action, type GameState } from '../engine';
import { MODE, actionText, esc, opText, payText } from './text';

export interface Leaf { a: Action; index: number; text: string; path: string[]; /** Taking it cannot be undone. */ fixed?: boolean }

/** The mark for something that cannot be taken back. Pointing at it says what that means. */
export const LOCK = '<span class="lock" data-kw="noUndo"><svg viewBox="0 0 12 14" width="9" height="11" aria-label="Cannot be undone"><path d="M3.2 6.2V4.3a2.8 2.8 0 0 1 5.6 0v1.9" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="1.4" y="6" width="9.2" height="7" rx="1.6" fill="currentColor"/></svg></span>';

/** At most this many buttons are shown at once before a list is split into steps. */
const SHOWN = 6;

/** The decisions that make up an action, from the first to the last. A simple action is a path of one. */
export function decisionPath(a: Action, s: GameState): string[] {
  const whole = (): string[] => { try { return [actionText(a, s)]; } catch { return [a.type]; } };
  try {
    const p = s.players[currentPlayerId(s)!];
    switch (a.type) {
      case 'playCard': {
        const rest = { ...p, hand: p.hand.filter((_, i) => i !== a.handIndex) };
        const ops = a.ops.map((o) => opText(o, s, rest)).filter(Boolean);
        return [MODE[a.mode], ...(ops.length ? ops : ['no effect'])];
      }
      case 'useUnit': return [UNIT[p.units[a.unit].id].name, ...a.ops.map((o) => opText(o, s, p)).filter(Boolean)];
      case 'useSkill': return [SKILL[a.skill].name, ...a.ops.map((o) => opText(o, s, p)).filter(Boolean)];
      case 'recruit': return a.disband === undefined ? whole() : [`Recruit ${UNIT[s.offers.units[a.index]].name} (${UNIT[s.offers.units[a.index]].cost})`, `disbanding ${UNIT[p.units[a.disband].id].name}`];
      case 'buy': return a.item === 'spell' ? [`Buy ${CARDS[s.offers.spells[a.index!]].name} (7 Influence)`, `pay ${payText(a.payment!)}`] : whole();
      case 'claim': {
        const head = p.pending[0];
        if (head.kind === 'levelUp' && a.skill) return [`Skill: ${SKILL[a.skill].name}`, a.index >= 0 ? `with ${CARDS[s.offers.advanced[a.index]].name}` : 'with no Advanced Action'];
        if (head.kind === 'unit' && a.index >= 0 && a.disband !== undefined) return [`Take ${UNIT[s.offers.units[a.index]].name}`, `disbanding ${UNIT[p.units[a.disband].id].name}`];
        return whole();
      }
      // Any card of the deck: sorted by colour first, so that sixteen names are never shown at once.
      case 'prepare': { const colour = CARDS[a.card].color ?? 'other'; return ['Preparation: take a card', `${colour.charAt(0).toUpperCase()}${colour.slice(1)} cards`, CARDS[a.card].name]; }
      default: return whole();
    }
  } catch { return whole(); }
}

const WORDS = ['pay', 'discard', 'throw away', 'with', 'disbanding'];
const ASK: Record<string, string> = { pay: 'Pay with', discard: 'Discard', 'throw away': 'Throw away', with: 'With', disbanding: 'Disband' };

export interface TreeView {
  html: string;
  /** What each branch button leads to, by the number in its `data-pick`. */
  targets: string[][];
}

/**
 * The buttons for a set of actions, given the decisions taken so far. `first` is the number the first branch
 * button gets, so that several trees can share one screen.
 */
export function treeView(all: Leaf[], picks: string[], heading: string, first = 0): TreeView {
  const targets: string[][] = [];
  // Decisions that no longer lead anywhere are forgotten.
  let taken = picks.filter((_, i) => all.some((l) => picks.slice(0, i + 1).every((label, k) => l.path[k] === label)));
  if (taken.length !== picks.length) taken = [];
  let leaves = all.filter((l) => taken.every((label, k) => l.path[k] === label));
  let depth = taken.length;
  const trail = [...taken];
  // A decision with only one answer is taken for the player and shown as part of the way so far.
  while (leaves.length > 1 && leaves.every((l) => l.path.length > depth + 1 && l.path[depth] === leaves[0].path[depth])) trail.push(leaves[0].path[depth++]);
  const longest = Math.max(...leaves.map((l) => l.path.length));
  const leafButton = (l: Leaf, text: string) => `<button data-act="${l.index}" data-terms${l.a.type === 'endTurn' ? ' class="primary"' : ''}>${esc(text)}${l.fixed ? LOCK : ''}</button>`;
  const remainder = (l: Leaf, from: number) => l.path.slice(from).join(', ') || l.path[l.path.length - 1];
  let buttons = '';
  let ask = '';
  if (leaves.length <= SHOWN || depth >= longest) {
    buttons = leaves.map((l) => leafButton(l, depth === 0 ? l.text : remainder(l, depth))).join('');
  } else {
    const groups = new Map<string, Leaf[]>();
    for (const l of leaves) { const label = l.path[depth] ?? l.text; if (!groups.has(label)) groups.set(label, []); groups.get(label)!.push(l); }
    // Small groups are laid open while there is room; the rest become a further step each.
    const open = new Set<number>();
    let count = groups.size;
    for (const size of [...new Set([...groups.values()].map((g) => g.length))].sort((x, y) => x - y)) {
      const more = [...groups.values()].filter((g) => g.length === size).length * (size - 1);
      if (size > 1 && count + more > SHOWN) break;
      open.add(size);
      count += more;
    }
    // "discard Stamina", "discard Promise": the common word becomes the question.
    const labels = [...groups.keys()];
    const word = WORDS.find((w) => labels.every((label) => label.startsWith(`${w} `)));
    if (word) ask = ASK[word];
    const short = (label: string) => { const text = word ? label.slice(word.length + 1) : label; return text.charAt(0).toUpperCase() + text.slice(1); };
    for (const [label, group] of groups) {
      if (open.has(group.length)) {
        buttons += group.map((l) => leafButton(l, depth === 0 ? l.text : `${short(label)}${l.path.length > depth + 1 ? `: ${remainder(l, depth + 1)}` : ''}`)).join('');
      } else {
        targets.push([...trail, label]);
        buttons += `<button class="branch" data-pick="${first + targets.length - 1}" data-terms title="${group.length} ways">${esc(short(label))}${group.every((l) => l.fixed) ? LOCK : ''} <span class="more">▸</span></button>`;
      }
    }
  }
  let crumbs = '';
  if (trail.length) {
    // Going back undoes the last decision the player took themself.
    targets.push(taken.slice(0, -1));
    crumbs = `<span class="crumbs">${taken.length ? `<button class="back" data-pick="${first + targets.length - 1}" title="Back one step">◂</button>` : ''}${trail.map((label) => `<span>${esc(label)}</span>`).join('<i>›</i>')}</span>`;
  }
  return { html: `${heading}${crumbs}${ask ? `<span class="ask">${ask}</span>` : ''}${buttons}`, targets };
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
    : { rethink: 'That many cannot be swapped', meditate: 'That many cannot be swapped', manaSearch: 'Those cannot be re-rolled together', attack: 'Not enough Attack for these together', challenge: 'These cannot be fought together' }[family];
  return `<div class="pickset" data-family="${family}"><span class="ask">${title}</span>${items.map((item) => `<button class="tick${picked.includes(item) ? ' on' : ''}" data-tick="${esc(String(item))}">${picked.includes(item) ? '☑' : '☐'} ${esc(name(item))}</button>`).join('')}
    ${match ? `<button class="primary" data-act="${match.index}" data-terms>${esc(match.text)}${match.fixed ? LOCK : ''}</button>` : `<button disabled>${none}</button>`}</div>`;
}
