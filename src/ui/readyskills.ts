/**
 * G93: Skills say when they can help right now. Of the Skills the rules let the player use now (the useSkill legal
 * actions), those that would do something at this moment: an Attack Skill in the Attack phase (or a Ranged or Siege one
 * in the Ranged phase), a Block Skill in the Block phase, a Move Skill on the map before the turn's action, an Influence
 * Skill where there is something to spend it on, a healing Skill with a Wound in hand, and Skills for mana, crystals or
 * cards on the map. Those that would do nothing now stay quiet.
 */
import { SKILL, type Action, type GameState, type Player } from '../engine';

type SkillAct = Extract<Action, { type: 'useSkill' }>;
export interface ReadySkill { id: string; name: string; effect: string; acts: SkillAct[] }

const SPENDS_INFLUENCE = new Set(['recruit', 'buy', 'buyHealing']);
const MOVES = new Set(['move', 'moveBonus', 'terrain', 'terrainOnce', 'flight', 'spaceBending']);
const INFLUENCES = new Set(['influence', 'recruitBonus', 'recruitDiscount', 'recruitFree']);
const HEALS = new Set(['heal', 'healDraw', 'shedWounds', 'healingRitual']);

/** Whether one effect of a Skill would help now: true, false, or null where it can help at any time out of a fight. */
function helps(op: SkillAct['ops'][number], s: GameState, p: Player, legal: Action[]): boolean | null {
  const c = s.combat;
  if (op.op === 'attack') return !!c && (c.phase === 'attack' || (c.phase === 'ranged' && op.kind !== 'melee'));
  if (op.op === 'block') return !!c && c.phase === 'block';
  if (MOVES.has(op.op)) return !c && !p.actionDone && !p.interacted;
  if (INFLUENCES.has(op.op)) return !c && legal.some((a) => SPENDS_INFLUENCE.has(a.type));
  if (HEALS.has(op.op)) return !c && p.hand.includes('wound');
  if (op.op === 'healUnit') return p.units.some((u) => u.wounds > 0);
  if (op.op === 'readyUnit') return p.units.some((u) => u.spent);
  return null;
}

/** Whether a way of using a Skill would do something now. */
export function usefulNow(a: SkillAct, s: GameState, p: Player, legal: Action[]): boolean {
  const said = a.ops.map((op) => helps(op, s, p, legal));
  if (said.some((x) => x === true)) return true;
  if (said.some((x) => x === false)) return false;
  // Mana, crystals, cards and the like: worth a word on the map, not in the middle of a fight.
  return !s.combat;
}

/** The player's Skills that can be used now and would do something, each with its ways of being used. */
export function readySkills(s: GameState, p: Player, legal: Action[]): ReadySkill[] {
  const by = new Map<string, SkillAct[]>();
  for (const a of legal) {
    if (a.type !== 'useSkill' || a.ops.some((o) => o.op === 'unflip') || !usefulNow(a, s, p, legal)) continue;
    by.set(a.skill, [...(by.get(a.skill) ?? []), a]);
  }
  return [...by].filter(([id]) => SKILL[id]).map(([id, acts]) => ({ id, name: SKILL[id].name, effect: SKILL[id].effect, acts }));
}

/** Where the reminder about unused ready Skills belongs: the phase or the turn as it stands. */
export const readyKey = (s: GameState, p: Player): string => `${s.round}|${s.turnIndex}|${p.id}|${s.combat ? s.combat.phase : 'map'}`;
