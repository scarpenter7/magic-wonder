/**
 * What is useful to know before the first choice on a panel (Sam, 2026-12-30: "the panel should tell you before you pick
 * which mana to pay the benefits of it's green. In general try to think about what would be useful for the user to know
 * before making decisions"). Said at the top of the panel, whether or not it can be had right now.
 */
import { ENEMY, SKILL, currentPlayerId, enemyArmor, enemyAttack, enemyResists, applyAction, type Action, type Effect, type Element, type GameState, type Op, type Payment, type Player } from '../engine';
import { cardOf, skillEffectOf } from '../engine/state';
import { cap } from './text';
import { disguises, reputationNow } from './reputation';

const paysAs = (pay: Payment): string => ('as' in pay ? pay.as : 'color' in pay ? pay.color : 'black');
const someOp = (acts: Action[], test: (o: Op) => boolean): boolean => acts.some((a) => 'ops' in a && a.ops.some(test));

function effectOf(a: Action, s: GameState, p: Player): Effect | null {
  if (a.type === 'useSkill') return skillEffectOf(s, a.skill);
  if (a.type === 'playCard' && (a.mode === 'basic' || a.mode === 'strong')) return cardOf(s, p.hand[a.handIndex])[a.mode];
  return null;
}

/** Skills that turn face down, and what turns them up again. */
export const FLIPS_BACK: Record<string, string> = {
  'krang-battle-frenzy': 'it turns face down until after a turn spent resting',
  'krang-arcane-disguise': 'it turns face down until you pay a green mana for it',
};

export function hints(acts: Action[], s: GameState): string[] {
  const p = s.players[currentPlayerId(s)!];
  const a = acts[0];
  const out: string[] = [];
  const e = effectOf(a, s, p);
  const pays = (color: string): boolean => someOp(acts, (o) => o.op === 'pay' && paysAs(o.payment) === color);
  if (a.type === 'useSkill') {
    if (a.skill.endsWith('-regenerate')) {
      const color = a.skill.startsWith('krang') ? 'red' : 'green';
      // Whether another colour draws too is read off what the rules offer.
      const any = acts.some((x) => x.type === 'useSkill' && x.ops.some((o) => o.op === 'draw') && !x.ops.some((o) => o.op === 'pay' && paysAs(o.payment) === color));
      if (any) out.push(`${s.players.length > 1 ? 'You have the lowest Fame' : 'You are playing alone'}, so any colour of mana also draws a card`);
      else out.push(`${cap(color)} mana also draws a card${pays(color) ? '' : `, but you have no ${color} mana to pay with`}. Any other colour only heals, unless you have the lowest Fame`);
    }
    if (a.skill === 'goldyx-universal-power') out.push('Mana of the same colour as the card you will play sideways gives 4. Any other colour gives 3. Without this Skill it would give 1');
    if (a.skill === 'arythea-invocation') out.push('A Wound gives red or black mana. Any other card gives white or green');
    if (a.skill === 'krang-shamanic-ritual') out.push("It turns face down. Turning it up again takes a turn's action");
    if (a.skill === 'arythea-healing-ritual') out.push('One Wound goes to the nearest hero instead of leaving the game');
    if (disguises(a)) out.push(reputationNow(p));
    if (SKILL[a.skill].frequency === 'round') out.push('Once a Round: after this it waits for the next Round');
  }
  if (e?.kind === 'payFor' && a.type === 'playCard') out.push('The colour of the mana decides what you get');
  if (e?.kind === 'crystallize' && !e.free) out.push('The crystal has the colour of the mana you pay');
  if (someOp(acts, (o) => o.op === 'token' || o.op === 'specialToken')) out.push('Mana tokens are lost when your turn ends' + (someOp(acts, (o) => o.op === 'crystal') ? '. A crystal is kept' : ''));
  return out;
}

const MIXED: Record<Element, (r: string[]) => boolean> = {
  physical: (r) => r.includes('physical'), fire: (r) => r.includes('fire'), ice: (r) => r.includes('ice'), coldFire: (r) => r.includes('fire') && r.includes('ice'),
};
/** Whether a Block of one element counts in full against an attack of another. */
const stops = (attack: Element, b: Element): boolean =>
  attack === 'physical' || b === 'coldFire' || (attack === 'fire' && b === 'ice') || (attack === 'ice' && b === 'fire');

/** What an Attack or Block of this element is worth against the enemies in the fight. '' where it counts in full. */
export function against(o: Op, s: GameState): string {
  const c = s.combat;
  if (!c || (o.op !== 'attack' && o.op !== 'block')) return '';
  const here = c.enemies.filter((e) => !e.defeated && (o.op === 'attack' || (!e.blocked && !e.noAttack && (enemyAttack(e)?.value ?? 0) > 0)));
  const halved = here.filter((e) => (o.op === 'attack' ? MIXED[o.element](enemyResists(e) as string[]) : !stops(enemyAttack(e)!.element, o.element)));
  const names = [...new Set(halved.map((e) => ENEMY[e.enemyId].name))];
  return names.length ? `Counts for half against ${names.join(' and ')}` : '';
}

/** What an enemy comes to by this action: "Attack 4 becomes 3". */
export function enemyAfter(a: Action, i: number, s: GameState): string {
  const e = s.combat?.enemies[i];
  if (!e) return '';
  try {
    const n = applyAction(s, a, true).state.combat?.enemies[i];
    if (!n || n.defeated !== e.defeated) return '';
    const was = enemyAttack(e)?.value ?? 0, is = enemyAttack(n)?.value ?? 0;
    return [was !== is ? `Attack ${was} becomes ${is}` : '', enemyArmor(e) !== enemyArmor(n) ? `Armor ${enemyArmor(e)} becomes ${enemyArmor(n)}` : ''].filter(Boolean).join(', ');
  } catch { return ''; }
}
