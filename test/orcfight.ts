import { applyAction, legalActions, type Action, type GameState } from '../src/engine';
import { TUTORIAL, tutorialGame } from '../src/ui/tutorial';

const after = (s: GameState, want: (a: Action) => boolean): GameState => {
  const a = legalActions(s).find(want);
  if (!a) throw new Error('the fight to test on cannot be set up');
  return structuredClone(applyAction(s, a).state);
};

/** The tutorial's game as it stands when the step with this title begins. */
export function lessonAt(title: string): GameState {
  let s = tutorialGame();
  for (const step of TUTORIAL) {
    if (step.title === title) return s;
    if (step.want) s = after(s, (a) => step.want!(a, s));
    if (step.then) s = after(s, (a) => step.then!(a, s));
    step.after?.(s);
  }
  throw new Error(`no step ${title}`);
}

/**
 * A fight to test the combat screen on: Goldyx, with Peasants, against Diggers (Fortified, 3 and 3) and Prowlers (4 and 3)
 * beside the village, Rage and Determination in hand and the mana for both. In the Block phase, or in the Attack phase
 * once the Prowlers are blocked and the Diggers' blow is taken. (It was the tutorial's own fight until 2026-12-28.)
 */
export function orcFight(at: 'Block' | 'Attack' = 'Block'): GameState {
  let s = lessonAt('Challenge both');
  const p = s.players[0];
  p.hand = ['determination', 'rage', 'swiftness', 'tranquility', 'swift-bolt'];
  p.crystals = { red: 0, blue: 1, green: 0, white: 0 };
  Object.assign(s.hexes['1,-1'], { rampaging: 'orc', enemy: 'diggers' });
  Object.assign(s.hexes['2,-1'], { rampaging: 'orc', enemy: 'prowlers' });
  s = after(s, (a) => a.type === 'challenge' && a.targets.length === 2);
  s = after(s, (a) => a.type === 'endPhase');
  if (at === 'Block') return s;
  s = after(s, (a) => a.type === 'playCard' && a.mode === 'strong' && s.players[0].hand[a.handIndex] === 'determination');
  s = after(s, (a) => a.type === 'block' && s.combat!.enemies[a.target].enemyId === 'prowlers');
  s = after(s, (a) => a.type === 'endPhase');
  return after(s, (a) => a.type === 'assignDamage' && a.to < 0);
}
