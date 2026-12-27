import type { Action, GameState, Op } from '../engine';

/**
 * G135: in a fight, what can help in the phase being played glows. A card, a Unit or a Skill helps when one of the
 * ways the rules allow of playing it now (the legal actions, so mana that cannot be paid never counts) does something
 * for this phase:
 *
 * - Ranged & Siege: a Ranged or Siege Attack, or something done to an enemy (its Armor, its walls, its attack).
 * - Block: Block, or something that takes or lowers an enemy's attack.
 * - Damage: whatever still changes what the damage does (Units made resistant; from rules 8, an attack stopped or lowered).
 * - Attack: any Attack, or something done to an enemy's Armor, walls or resistances.
 *
 * Out of a fight nothing glows for this.
 */
type Phase = NonNullable<GameState['combat']>['phase'];
type Played = Extract<Action, { ops: Op[] }>;

function opHelps(op: Op, phase: Phase): boolean {
  switch (op.op) {
    case 'attack': return phase === 'attack' || (phase === 'ranged' && op.kind !== 'melee');
    case 'block': case 'blockFlag': case 'featureBlock': return phase === 'block';
    case 'enemy': {
      const softens = op.armor !== undefined || !!op.loseFort || !!op.loseRes || !!op.destroy;
      const tames = !!op.noAttack || op.attack !== undefined;
      if (phase === 'ranged') return softens || tames || (!softens && !tames);
      if (phase === 'block') return tames || !!op.destroy;
      if (phase === 'damage') return tames;
      if (phase === 'attack') return softens || (!softens && !tames);
      return false;
    }
    case 'enemies': return phase === 'ranged' || phase === 'attack' || phase === 'block';
    case 'cardAttackBonus': case 'attacksBecome': return phase === 'attack' || phase === 'ranged';
    case 'unitBoost': case 'unitsBoost': return phase === 'attack' || phase === 'ranged' || phase === 'block';
    case 'unitsResistAll': case 'shrug': return phase === 'block' || phase === 'damage';
    case 'duel': return phase === 'block' || phase === 'attack';
    default: return false;
  }
}

/** Whether taking this action would do something for the phase of the fight going on. */
export function helpsPhase(a: Action, s: GameState): boolean {
  const c = s.combat;
  if (!c || !('ops' in a) || !Array.isArray((a as Played).ops)) return false;
  return (a as Played).ops.some((op) => opHelps(op, c.phase));
}

/** Of a card's legal plays, which parts help in this phase: its halves, and its Sideways tab. */
export function cardHelp(acts: Extract<Action, { type: 'playCard' }>[], s: GameState): { basic: boolean; strong: boolean; side: boolean } {
  const by = (mode: string) => acts.some((a) => (mode === 'sideways' ? a.mode.startsWith('sideways') : a.mode === mode) && helpsPhase(a, s));
  return { basic: by('basic'), strong: by('strong'), side: by('sideways') };
}
