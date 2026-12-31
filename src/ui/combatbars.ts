// The combat screen's bars (Sam, 2026-12-07): on each enemy, how the points gathered stand against what it takes in
// the phase being played. Ranged & Siege and Attack: Attack against its Armor. Block: Block against its attack. The
// bar grows with the points, counted as the rules count them (an element the enemy resists, or a Block of the wrong
// element, counts for half), and is exactly full when they are enough (Sam, 2026-12-30). What is gathered beyond that
// is a number of its own, the overflow, with a line on what becomes of it. The bar's length is the need, so it is drawn
// afresh when that changes (Armor lowered by a Spell or a Skill, a Swift enemy made slow, a rival's Nature's Vengeance). The sums are the rules' own: defeatMeasure and blockMeasure, the
// same that decide whether the Defeat and Block buttons are offered.
import { ENEMY, attackerDef, baseDef, blockMeasure, defeatMeasure, enemyAttack, enemyResists, type Combat, type Element, type Measure } from '../engine';

export type BarKind = 'ranged' | 'siege' | 'attack' | 'block';

export interface BarPart {
  el: Element;
  /** The points of this element. */
  n: number;
  /** They count for half. */
  half: boolean;
}

export interface EnemyBar {
  kind: BarKind;
  label: string;
  /** What the points come to against this enemy, and what it takes. */
  have: number;
  need: number;
  /** What it takes with nothing changed: the Armor or attack printed on the token. */
  base: number;
  /** The points beyond the need, counted as the bar counts them. */
  over: number;
  /** What becomes of them, or '' when there are none. */
  overNote: string;
  /** Said of a Fortified enemy while Ranged Attack is gathered: defeating it uses that up as well. It is one of `notes`; '' otherwise. */
  lostNote: string;
  /** The points behind `have`: those in full first, then those halved. */
  parts: BarPart[];
  /** What the halved points come to together. */
  halfWorth: number;
  /** No attack can reach it in this phase. */
  barred: boolean;
  enough: boolean;
  /** Short lines under the bar: only what changes the count or the need. */
  notes: string[];
  /** The whole sum in words, for whoever points at the bar. */
  title: string;
  help: string[];
}

const ELEMENTS: Element[] = ['physical', 'fire', 'ice', 'coldFire'];
const EL: Record<Element, string> = { physical: '', fire: 'Fire ', ice: 'Ice ', coldFire: 'Cold Fire ' };
const and = (list: string[]): string => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`);
/** In a list of what counts for half, a physical point is called so: beside "Ice Block", plain "Block" would read as all of it. */
const named = (p: BarPart, what: string): string => `${p.el === 'physical' ? 'Physical ' : EL[p.el]}${what} ${p.n}`;
const sum = (parts: BarPart[]): number => parts.reduce((n, p) => n + p.n, 0);

function partsOf(m: Measure): BarPart[] {
  const of = (pool: Measure['full'], half: boolean): BarPart[] => ELEMENTS.filter((el) => pool[el] > 0).map((el) => ({ el, n: pool[el], half }));
  return [...of(m.full, false), ...of(m.halved, true)];
}

/**
 * What becomes of the Attack beyond an enemy's Armor. Defeating it uses up everything gathered, in the Ranged & Siege
 * phase as in the Attack phase, so what is over is lost; only striking several enemies at once puts it to use, which is
 * said while some of it counts against this enemy and another together (Ranged Attack does not beside a Fortified one).
 */
function overAttack(c: Combat, i: number, name: string, need: number): string {
  const others = c.enemies.some((x, j) => {
    if (j === i || x.defeated) return false;
    const both = defeatMeasure(c, [i, j]);
    return !both.barred && both.have > need;
  });
  return others ? `Overflow is wasted if you defeat ${name} alone. It can still count toward defeating several together.` : `Overflow is wasted when you defeat ${name}.`;
}

/** The bar for one enemy in the phase being played, or null when there is nothing to measure. */
export function enemyBar(c: Combat, i: number): EnemyBar | null {
  const e = c.enemies[i];
  if (!e || e.defeated) return null;
  const name = ENEMY[e.enemyId].name;
  if (c.phase === 'ranged' || c.phase === 'attack') {
    const m = defeatMeasure(c, [i]);
    const kind: BarKind = c.phase === 'attack' ? 'attack' : m.siegeOnly ? 'siege' : 'ranged';
    const label = kind === 'attack' ? 'Attack' : kind === 'siege' ? 'Siege' : 'Ranged & Siege';
    const word = kind === 'attack' ? 'Attack' : kind === 'siege' ? 'Siege Attack' : 'Ranged and Siege Attack';
    const base = baseDef(e).armor;
    const parts = partsOf(m);
    const halved = parts.filter((p) => p.half);
    const halfWorth = Math.floor(sum(halved) / 2);
    const enough = !m.barred && m.have >= m.need;
    const over = enough ? m.have - m.need : 0;
    const overNote = over ? overAttack(c, i, name, m.need) : '';
    // Defeating a Fortified enemy with Siege Attack takes the Ranged Attack gathered along with it, though it never counted.
    const ranged = m.siegeOnly && !m.barred ? ELEMENTS.reduce((n, el) => n + c.points.ranged[el], 0) : 0;
    const lostNote = ranged ? `Your ${ranged} Ranged ${ranged === 1 ? 'point is' : 'points are'} lost too if you defeat ${name} with Siege.` : '';
    const notes: string[] = [];
    const help: string[] = [];
    if (m.barred) notes.push('Doubly fortified: no attack reaches it before the Attack phase');
    else if (m.siegeOnly) notes.push('Fortified: only Siege Attack counts in this phase');
    if (lostNote) notes.push(lostNote);
    if (m.need !== base) notes.push(`Armor ${m.need < base ? 'lowered' : 'raised'} from ${base} to ${m.need}`);
    if (halved.length) notes.push(`${and(halved.map((p) => named(p, 'Attack')))} ${halved.length > 1 ? `count as ${halfWorth} together` : `counts as ${halfWorth}`}: resisted`);
    help.push(`It takes ${m.need}: its Armor${m.need !== base ? `, ${m.need < base ? 'lowered' : 'raised'} from ${base}` : ''}.`);
    if (m.barred) help.push('It is fortified twice over (its own walls and the site\'s): no attack reaches it in the Ranged & Siege phase.');
    else {
      if (m.siegeOnly) help.push('It is fortified: only Siege Attack counts against it before the Attack phase.');
      if (lostNote) help.push(lostNote);
      help.push(`Your ${word} comes to ${m.have}${parts.length > 1 || halved.length ? `: ${and(parts.map((p) => `${EL[p.el]}Attack ${p.n}${p.half ? ' (halved)' : ''}`))}` : ''}.`);
      if (halved.length) {
        const res = enemyResists(e);
        help.push(`It resists ${and(res.map((r) => (r === 'physical' ? 'Physical' : r === 'fire' ? 'Fire' : 'Ice')))}: Attack of an element it resists is added up, halved and rounded down${halved.some((p) => p.el === 'coldFire') ? ' (Cold Fire only against one that resists both Fire and Ice)' : ''}.`);
      }
      if (c.doublePhysical && c.phase === 'attack') help.push('Physical Attack counts double in this Attack phase.');
      if (c.allColdFire) help.push('Every Attack counts as Cold Fire.');
      help.push(enough ? `Enough to defeat it${over ? `, with ${over} over. ${overNote}` : '.'}` : `${m.need - m.have} more to defeat it.`);
      if (c.enemies.filter((x) => !x.defeated).length > 1) help.push('The same Attack counts toward every enemy: to defeat several together it must reach their Armor added up.');
    }
    return { kind, label, have: m.barred ? 0 : m.have, need: m.need, base, over, overNote, lostNote, parts: m.barred ? [] : parts, halfWorth: m.barred ? 0 : halfWorth, barred: m.barred, enough, notes, title: `${label} against ${name}`, help };
  }
  if (c.phase === 'block') {
    const m = blockMeasure(c, i);
    const attack = enemyAttack(e);
    if (!m || !attack || attack.value <= 0) return null;
    const printed = attackerDef(e);
    const base = (printed.attack?.value ?? 0) * (printed.abilities.includes('swift') ? 2 : 1);
    const parts = partsOf(m);
    const halved = parts.filter((p) => p.half);
    const halfWorth = Math.floor(sum(halved) / 2);
    const enough = m.have >= m.need;
    const over = enough ? m.have - m.need : 0;
    // (A Block stops one enemy's attack and is used up by it, whatever it comes to.)
    const overNote = over ? 'Overflow is wasted: a Block stops one enemy only.' : '';
    const element = attack.element === 'physical' ? '' : attack.element === 'fire' ? 'Fire' : attack.element === 'ice' ? 'Ice' : 'Cold Fire';
    const full = attack.element === 'fire' ? 'Ice and Cold Fire Block' : attack.element === 'ice' ? 'Fire and Cold Fire Block' : 'Cold Fire Block';
    const notes: string[] = [];
    if (m.need !== base) notes.push(`Block needed ${m.need < base ? 'lowered' : 'raised'} from ${base} to ${m.need}`);
    if (halved.length) notes.push(`${and(halved.map((p) => named(p, 'Block')))} ${halved.length > 1 ? `count as ${halfWorth} together` : `counts as ${halfWorth}`}: its attack is ${element}`);
    const help = [
      `It takes ${m.need}: its ${element ? `${element} ` : ''}Attack ${attack.value}${m.penalty ? `, ${m.penalty} more for a rival's Nature's Vengeance` : ''}${m.swift ? ', doubled because it is Swift' : ''}.`,
      `Your Block comes to ${m.have}${parts.length > 1 || halved.length ? `: ${and(parts.map((p) => `${EL[p.el]}Block ${p.n}${p.half ? ' (halved)' : ''}`))}` : ''}.`,
    ];
    if (halved.length) help.push(`Against ${attack.element === 'ice' ? 'an' : 'a'} ${element} attack only ${full} ${attack.element === 'coldFire' ? 'counts' : 'count'} in full: other Block is added up, halved and rounded down.`);
    if (c.featureBlock) help.push('Cold Toughness adds Ice Block for each of this enemy\'s abilities, resistances and attack elements.');
    help.push(enough ? `Enough to block it${over ? `, with ${over} over. ${overNote}` : '.'}` : `${m.need - m.have} more to block it.`);
    return { kind: 'block', label: 'Block', have: m.have, need: m.need, base, over, overNote, lostNote: '', parts, halfWorth, barred: false, enough, notes, title: `Block against ${name}`, help };
  }
  return null;
}

/** How much of the bar is filled: all of it exactly when the points are enough. */
export const barFill = (b: EnemyBar): number => (b.need > 0 ? Math.min(1, b.have / b.need) : 1);

// ---------------------------------------------------------------- movement between redraws

/** Where each bar stood when it was last drawn, by its key, so that the next drawing moves from there. */
const stood = new Map<string, { fill: string; need: string }>();

/**
 * After a redraw: each bar starts from where it last stood and moves to where it stands now (the stylesheet's
 * transition carries it; with animations off there is none and it simply stands there). One whose need changed flashes
 * its frame. Bars of a fight that is over are forgotten.
 */
export function settleBars(root: ParentNode): void {
  const seen = new Set<string>();
  for (const bar of root.querySelectorAll<HTMLElement>('.cbar[data-bar]')) {
    const key = bar.dataset.bar!;
    seen.add(key);
    const fill = bar.querySelector<HTMLElement>('.cbfill');
    if (!fill) continue;
    const now = { fill: fill.style.width, need: bar.dataset.need ?? '' };
    const was = stood.get(key);
    stood.set(key, now);
    if (!was) continue;
    if (was.need !== now.need) bar.classList.add('moved');
    if (was.fill === now.fill) continue;
    fill.style.transition = 'none';
    fill.style.width = was.fill;
    // Read a measure so that the starting place is taken, then let go.
    void fill.offsetWidth;
    fill.style.transition = '';
    fill.style.width = now.fill;
  }
  for (const key of [...stood.keys()]) if (!seen.has(key)) stood.delete(key);
}
