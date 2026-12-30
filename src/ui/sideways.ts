import { CARDS, SKILL, sidewaysValue, type Action, type GameState } from '../engine';
import { iconSvg } from './art';
import { cardFace } from './cards';
import { kw } from './glossary';
import { cap, esc } from './text';
import { tip } from './tooltip';

/**
 * Cards played sideways, as a replay shows them (Sam, 2026-12-28): lying on their side, with the icon and the amount
 * of what they gave, and under them whatever made them worth more than 1. A turn kept for Replay holds each action and
 * the state it was taken in, so all of this is read from there, and the turns of older games show it too.
 */

export type SidewaysGain = 'move' | 'influence' | 'attack' | 'block';
/** What made a sideways card worth more: a Skill or a card played earlier in the turn, and by how much. */
export interface SidewaysBoost { n: number; from: 'skill' | 'card'; id: string; name: string }
export interface SidewaysPlay { cardId: string; gain: SidewaysGain; total: number; /** Of the total, what the card gave by itself. */ own: number; boosts: SidewaysBoost[] }

interface Played { action: Action; state: GameState; cardId?: string }

const skill = (id: string, n: number): SidewaysBoost => ({ n, from: 'skill', id, name: SKILL[id].name });
const card = (id: string, n: number): SidewaysBoost => ({ n, from: 'card', id, name: CARDS[id].name });

/** The Skill or card used last before step `i` that did `op`. */
function giver(rec: { steps: Played[] }, i: number, op: string, n: number): SidewaysBoost | null {
  for (let k = i - 1; k >= 0; k--) {
    const { action, cardId } = rec.steps[k];
    if (!('ops' in action) || !action.ops.some((o) => o.op === op)) continue;
    if (action.type === 'useSkill') return skill(action.skill, n);
    if (action.type === 'playCard' && cardId) return card(cardId, n);
  }
  return null;
}

/** Step `i` of a turn as a card played sideways: what it gave and what raised it. Null for any other step. */
export function sidewaysPlay(rec: { pid: number; start: GameState; steps: Played[] }, i: number): SidewaysPlay | null {
  const { action, cardId } = rec.steps[i];
  const before = i ? rec.steps[i - 1].state : rec.start;
  const p = before.players[rec.pid];
  if (action.type !== 'playCard' && action.type !== 'useSkill') return null;
  const got = action.ops.find((o): o is Extract<typeof o, { op: SidewaysGain }> => o.op === 'move' || o.op === 'influence' || o.op === 'attack' || o.op === 'block');
  if (!got) return null;
  // Power of Pain: a Wound goes sideways to the table by the Skill itself, for 2 instead of 1.
  if (action.type === 'useSkill') {
    if (!action.ops.some((o) => o.op === 'playWound')) return null;
    return { cardId: 'wound', gain: got.op, total: got.n, own: 1, boosts: [skill(action.skill, got.n - 1)] };
  }
  if (!action.mode.startsWith('sideways') || !cardId) return null;
  const boosts: (SidewaysBoost | null)[] = [];
  if (p.swordSide) boosts.push(giver(rec, i, 'swordSide', p.swordSide - 1));
  else if (p.sidewaysBoost) boosts.push(giver(rec, i, 'sideways', sidewaysValue(p, cardId) - 1));
  if (p.ambush && before.rules >= 7 && (got.op === 'attack' || got.op === 'block')) boosts.push(giver(rec, i, 'ambush', p.ambush[got.op]));
  if (p.cardAttackBonus && got.op === 'attack') boosts.push(giver(rec, i, 'cardAttackBonus', p.cardAttackBonus.melee));
  // Tirelessness adds its 1 as the card is played, beside what the action itself says.
  const tireless = p.moveBonus && got.op === 'move' ? 1 : 0;
  if (tireless) boosts.push(giver(rec, i, 'moveBonus', tireless));
  const known = boosts.filter((b): b is SidewaysBoost => !!b && b.n > 0);
  const total = got.n + tireless;
  return { cardId, gain: got.op, total, own: total - known.reduce((n, b) => n + b.n, 0), boosts: known };
}

/** A boosted card's sum in words, "Attack 3 = 1 + 2 from I Don't Give a Damn"; empty for one worth its plain 1. */
export const sidewaysSum = (s: SidewaysPlay): string =>
  s.boosts.length ? `${cap(s.gain)} ${s.total} = ${s.own}${s.boosts.map((b) => ` + ${b.n} from ${b.name}`).join('')}` : '';

/** A step's words with that sum after them, not saying the total twice where the words already do. */
export function sidewaysWords(text: string, s: SidewaysPlay | null): string {
  const sum = s && sidewaysSum(s);
  if (!sum) return text;
  const total = `${cap(s.gain)} ${s.total}`;
  return `${text} (${text.endsWith(total) ? sum.slice(total.length + 3) : sum})`;
}

/** The card lying on its side in the replay's tray, with what it gave on it and what raised it under it. */
export function sidewaysCard(s: SidewaysPlay, o: { latest?: boolean; text: string }): string {
  const face = cardFace(s.cardId, { cls: 'card dead', attrs: tip(`${cardFace(s.cardId, { cls: 'big', terms: true })}<div class="tipnote">${esc(sidewaysWords(o.text, s))}</div>`) });
  const why = s.boosts.map((b) => `<span class="sideboost" ${tip(b.from === 'skill' ? `<b class="ttitle">${esc(b.name)}</b><div class="tline">${kw(SKILL[b.id].effect)}</div>` : cardFace(b.id, { cls: 'big', terms: true }))}><b class="plus">+${b.n}</b> ${esc(b.name)}</span>`).join('');
  return `<div class="sideplay${o.latest ? ' latest' : ''}" data-gain="${s.gain}" data-n="${s.total}"><div class="sidelay"><div class="sideturn">${face}</div><span class="sidegain" data-kw="${s.gain}">${iconSvg(s.gain, 44)}<b>${cap(s.gain)} ${s.total}</b></span></div>${
    why ? `<div class="sidewhy"><span class="sideown"><b>${s.own}</b> played sideways</span>${why}</div>` : ''}</div>`;
}
