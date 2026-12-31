// Every card (both halves), Skill and Unit in every phase of play by day and by night, with something in hand, on offer,
// in play and at the rivals' for each of them to work on: what their panels of decisions say (src/ui/panel.ts).
import { CARDS, ENEMY, SKILL, SKILL_EFFECTS, UNIT, applyAction, createGame, legalActions, type Action, type GameState, type Player } from '../src/engine';
import { decisionPath, distinct, openingPath, type Leaf } from '../src/ui/choices';
import { optionLists } from '../src/ui/options';
import { panelView, type PanelView } from '../src/ui/panel';

export type Phase = 'ranged' | 'block' | 'attack' | null;
export const PHASES: Phase[] = [null, 'ranged', 'block', 'attack'];
const unit = (id: string, more: object = {}): never => ({ id, spent: false, wounds: 0, damaged: false, ...more }) as never;

export function scene(phase: Phase, time: 'day' | 'night', tweak: (p: Player, s: GameState) => void): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.time = time;
  s.turnIndex = s.turnOrder.indexOf(0);
  const [p, o] = s.players;
  Object.assign(p, { hand: ['march'], deck: ['stamina', 'promise', 'march', 'stamina'], discard: ['march', 'rage', 'promise', 'march'], units: [], skills: [], crystals: { red: 1, blue: 1, green: 1, white: 1 }, tokens: { red: 1, blue: 0, green: 0, white: 0 }, goldTokens: 0, blackTokens: 1, movePoints: 4 });
  Object.assign(o, { units: [unit('peasants'), unit('herbalists')], crystals: { red: 1, blue: 1, green: 0, white: 0 }, hand: ['rage', 'march', 'fireball'] });
  s.source.forEach((d, i) => { d.takenBy = null; d.color = (['gold', 'red', 'green', 'black', 'blue'] as const)[i % 5]; });
  s.offers.spells = ['fireball', 'snowstorm', 'whirlwind'];
  s.offers.advanced = ['fire-bolt', 'ice-bolt', 'swift-bolt', 'crushing-bolt'];
  s.offers.units = ['peasants', 'utem-guardsmen', 'catapults'];
  tweak(p, s);
  if (!phase) return s;
  Object.assign(s.hexes['1,0'], { enemy: 'prowlers', rampaging: 'orc' });
  s = structuredClone(applyAction(s, { type: 'challenge', targets: ['1,0'] }).state);
  for (const enemyId of ['fire-mages', Object.values(ENEMY).find((e) => e.abilities.includes('fortified') && e.attack)!.id, 'prowlers']) s.combat!.enemies.push({ ...structuredClone(s.combat!.enemies[0]), enemyId, hexKey: null });
  s.combat!.phase = phase;
  return s;
}

const HAND = ['stamina', 'rage', 'promise', 'tranquility', 'swift-reflexes', 'wound'];
const TROOPS = () => [unit('peasants', { spent: true }), unit('utem-guardsmen', { spent: true, wounds: 1 }), unit('herbalists')];
/** Each thing that can ask something, by name, with how it comes into the hero's hands. */
export const THINGS: { name: string; id: string; kind: string; put: (p: Player, s: GameState) => void }[] = [
  ...Object.values(CARDS).filter((c) => c.id !== 'wound').map((c) => ({ name: c.name, id: c.id, kind: 'card', put: (p: Player) => { p.hand = [c.id, ...HAND]; p.units = TROOPS(); } })),
  ...Object.keys(SKILL_EFFECTS).map((id) => ({ name: SKILL[id]?.name ?? id, id, kind: 'skill', put: (p: Player) => { p.hand = [...HAND]; p.units = TROOPS(); p.skills = [{ id, flipped: false } as never]; Object.assign(p, { puppets: ['prowlers'], defeated: ['prowlers'] }); } })),
  ...Object.keys(UNIT).map((id) => ({ name: UNIT[id].name, id, kind: 'unit', put: (p: Player) => { p.hand = [...HAND]; p.units = [unit(id), unit('peasants', { spent: true }), unit('utem-guardsmen', { wounds: 1 })]; } })),
];

export const leavesOf = (acts: Action[], s: GameState): Leaf[] => distinct(acts.map((a, index) => ({ a, index, text: '', path: decisionPath(a, s), lists: optionLists(a, s) })), s);

export interface Seen { what: string; id: string; mode: string; where: string; picks: string[]; s: GameState; view: PanelView; acts: Action[] }
/** Every panel that opens, at every step of the way through it (`each` is told of all of them). */
export function everyPanel(each: (x: Seen) => void, things = THINGS): void {
  for (const phase of PHASES) for (const time of ['day', 'night'] as const) for (const t of things) {
    const s = scene(phase, time, t.put);
    const groups = new Map<string, Action[]>();
    for (const a of legalActions(s)) {
      const k = a.type === 'playCard' && t.kind === 'card' && a.handIndex === 0 && !a.mode.startsWith('sideways') ? a.mode : (a.type === 'useSkill' && t.kind === 'skill') || (a.type === 'useUnit' && t.kind === 'unit' && a.unit === 0) ? '' : null;
      if (k !== null) groups.set(k, [...(groups.get(k) ?? []), a]);
    }
    for (const [mode, acts] of groups) {
      const opening = openingPath(acts, s);
      if (!opening) continue;
      const leaves = leavesOf(acts, s);
      const met = new Set<string>();
      const walk = (picks: string[], depth: number): void => {
        const view = panelView(leaves, picks, s);
        each({ what: t.name, id: t.id, mode: mode || t.kind, where: `${phase ?? 'map'} ${time}`, picks, s, view, acts });
        if (depth > 6) return;
        // (Of answers that lead on alike, as each colour of a third token does, a few are enough.)
        const next = view.steps.find((st) => !st.answered);
        for (const o of (next?.options ?? []).slice(0, depth > 1 ? 3 : 99)) { const k = o.path.join('|'); if (!met.has(k)) { met.add(k); walk(o.path, depth + 1); } }
      };
      walk(opening, 0);
    }
  }
}
