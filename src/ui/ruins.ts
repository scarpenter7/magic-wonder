import { type EnemyGroup, type RuinToken } from '../engine';

/**
 * A ruins token in plain words and icons (G40): what lies on the ruins, who guards them, and what beating the
 * guards gives. Shared by the map's tip, the space's info panel, the action that enters the ruins and the
 * encyclopedia, so no raw reward id (crystals4) ever reaches the screen.
 */

const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** The colour of each group's token back, as the rules name them. */
export const GROUP_TOKEN: Record<EnemyGroup, string> = { orc: 'green', draconum: 'red', keep: 'grey', mageTower: 'violet', dungeon: 'brown', city: 'white' };
const GUARD: Record<EnemyGroup, [string, string]> = {
  orc: ['orc', 'orcs'], keep: ['keep defender', 'keep defenders'], mageTower: ['mage tower defender', 'mage tower defenders'],
  dungeon: ['brown monster', 'brown monsters'], city: ['city defender', 'city defenders'], draconum: ['Draconum', 'Draconum'],
};
const NUMBER = ['no', 'one', 'two', 'three', 'four'];
const article = (word: string): string => (/^[aeiou]/i.test(word) ? 'an' : 'a');
const joined = (parts: string[]): string => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? '');
/** The same things counted: ['orc', 'orc'] → [['orc', 2]], in the order first met. */
const counted = <T>(xs: T[]): [T, number][] => {
  const out: [T, number][] = [];
  for (const x of xs) { const at = out.find(([y]) => y === x); if (at) at[1]++; else out.push([x, 1]); }
  return out;
};

/** Who guards a ruins token, counted and named by their token colour: "two orcs (green tokens)". */
export function guardWords(groups: EnemyGroup[]): string {
  return joined(counted(groups).map(([g, n]) => {
    const [one, many] = GUARD[g];
    return n === 1 ? `${article(one)} ${one} (${GROUP_TOKEN[g]} token)` : `${NUMBER[n] ?? n} ${many} (${GROUP_TOKEN[g]} tokens)`;
  }));
}

const REWARD: Record<string, [string, string]> = {
  spell: ['a Spell', 'Spells'], artifact: ['an Artifact', 'Artifacts'], advancedAction: ['an Advanced Action', 'Advanced Actions'],
  unit: ['a Unit', 'Units'], crystals4: ['4 crystals: one red, one blue, one green, one white', ''],
  crystalRoll: ['a mana die rolled for a crystal', 'mana dice rolled for crystals'],
};
/** What beating a ruins token's guards gives, in plain words: "an Artifact and a Spell", "two Artifacts". */
export function rewardWords(rewards: string[]): string {
  return joined(counted(rewards).map(([r, n]) => {
    const [one, many] = REWARD[r] ?? [r, r];
    return n === 1 || !many ? one : `${NUMBER[n] ?? n} ${many}`;
  }));
}

/** A ruins token's full description, one sentence or two. */
export function ruinWords(token: RuinToken | null): string {
  if (!token) return 'Face down: unknown until the next Day, or until a hero enters: either an altar or guards with a reward.';
  if (token.kind === 'altar') return `Altar: pay 3 ${token.color} mana for 7 Fame.`;
  return `Guards: ${guardWords(token.enemies)}, drawn face up when a hero enters. Beating them all gives ${rewardWords(token.rewards)}.`;
}

/** Who guards it, as the start of a sentence. */
export const GuardWords = (groups: EnemyGroup[]): string => cap(guardWords(groups));

/** What entering the ruins starts, for the button that does it. */
export function enterWords(token: RuinToken | null): string {
  if (!token) return 'Enter the ruins: turn the token over';
  if (token.kind === 'altar') return `Enter the ruins: pay 3 ${token.color} mana at the altar for 7 Fame`;
  return `Enter the ruins: fight ${guardWords(token.enemies).replace(/ \([^)]*\)/g, '')}`;
}
