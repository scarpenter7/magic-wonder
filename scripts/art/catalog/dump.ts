// Prints the game's components as JSON for the illustration catalogue (build_catalog.py).
import { CARDS, BASIC_DECK, HERO_CARDS, TACTICS } from '../../../src/engine/content';
import { UNITS, ADVANCED_ACTIONS, SPELLS, ARTIFACTS } from '../../../src/engine/library';
import { ENEMIES } from '../../../src/engine/enemies';
import { SKILLS } from '../../../src/engine/skills';

const any = (x: unknown) => x as any;
console.log(JSON.stringify({
  cards: Object.fromEntries(Object.entries(CARDS).map(([k, c]) => [k, { name: any(c).name, color: any(c).color }])),
  basic: BASIC_DECK,
  hero: HERO_CARDS,
  tactics: TACTICS,
  skills: SKILLS.map((s) => ({ name: any(s).name, hero: any(s).hero })),
  units: UNITS.map((u) => ({ id: u.id, name: u.name, elite: any(u).elite, level: any(u).level })),
  adv: ADVANCED_ACTIONS.map((c) => c.id),
  spells: SPELLS.map((c) => c.id),
  arts: ARTIFACTS.map((c) => c.id),
  enemies: ENEMIES.map((e) => ({ id: e.id, name: e.name, group: e.group })),
}));
