/**
 * What a Block brings besides stopping an attack, and what waits for the Attack phase, in words on the combat screen
 * (Sam, 2026-12-31: Burning Shield seemed to have no use in the Attack phase, as its Fire Attack 4 joined the points
 * gathered after the block with nothing said). Each line is short and says where the points come from.
 */
import { CARDS, ENEMY, SKILL, enemyResists, type GameState } from '../engine';
import { ELEMENT } from './text';

const from = (id: string): string => CARDS[id]?.name ?? SKILL[id]?.name ?? id;

export function carriedNotes(s: GameState): string[] {
  const c = s.combat;
  if (!c) return [];
  const out: string[] = [];
  const later = c.phase !== 'attack';
  // Riding on the Block gathered now.
  if (c.blockFireAttack) out.push(`Burning Shield: block an enemy with this Block and you also get Fire Attack ${c.blockFireAttack} in the Attack phase.`);
  if (c.blockDestroys || c.blockExtras.some((x) => x.destroy)) {
    const safe = c.enemies.some((e) => !e.defeated && enemyResists(e).includes('fire'));
    out.push(`Exploding Shield: the enemy you block with this Block is destroyed${safe ? ', unless it has Fire Resistance' : ''}.`);
  }
  // Earned already.
  for (const x of c.carried ?? []) {
    const attack = `${ELEMENT[x.element]}Attack ${x.n}`;
    out.push(later ? `${from(x.from)} gives you ${attack} in the Attack phase.` : `${attack} comes from ${x.from === 'burning-shield' ? 'your Burning Shield block' : from(x.from)}.`);
  }
  if (later && c.duel !== null && !c.enemies[c.duel].defeated) out.push(`Dueling gives you Attack 1 in the Attack phase, for ${ENEMY[c.enemies[c.duel].enemyId].name}.`);
  return out;
}
