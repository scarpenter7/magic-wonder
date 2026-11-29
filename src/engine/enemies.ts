export type Element = 'physical' | 'fire' | 'ice' | 'coldFire';
export type EnemyGroup = 'orc' | 'keep' | 'mageTower' | 'dungeon' | 'city' | 'draconum';
export type EnemyAbility = 'fortified' | 'swift' | 'brutal' | 'poison' | 'paralyze' | 'summon';

export interface EnemyDef {
  id: string;
  name: string;
  group: EnemyGroup;
  copies: number;
  armor: number;
  /** null for enemies that summon instead of attacking. */
  attack: { value: number; element: Element } | null;
  abilities: EnemyAbility[];
  resistances: ('physical' | 'fire' | 'ice')[];
  fame: number;
  /** A value that could not be read reliably from the reference sheet and needs checking. */
  unsure?: string;
}

/**
 * Base-game enemy tokens. Names, copies, armor, attack and ability icons were transcribed from a
 * reference sheet; Fame values were too small to read there and come from recollection, so every
 * Fame value should be checked against the physical tokens. Expansion enemies are left out.
 */
const E = (
  id: string, name: string, group: EnemyGroup, copies: number, armor: number,
  attack: [number, Element] | null, fame: number,
  abilities: EnemyAbility[] = [], resistances: EnemyDef['resistances'] = [], unsure?: string,
): EnemyDef => ({
  id, name, group, copies, armor,
  attack: attack ? { value: attack[0], element: attack[1] } : null,
  abilities, resistances, fame, ...(unsure ? { unsure } : {}),
});

export const ENEMIES: EnemyDef[] = [
  // Marauding orcs (green)
  E('prowlers', 'Prowlers', 'orc', 2, 3, [4, 'physical'], 2),
  E('diggers', 'Diggers', 'orc', 2, 3, [3, 'physical'], 2, ['fortified']),
  E('cursed-hags', 'Cursed Hags', 'orc', 2, 5, [3, 'physical'], 3, ['poison']),
  E('wolf-riders', 'Wolf Riders', 'orc', 2, 4, [3, 'physical'], 3, ['swift']),
  E('ironclads', 'Ironclads', 'orc', 2, 3, [4, 'physical'], 4, ['brutal'], ['physical']),
  E('orc-summoners', 'Orc Summoners', 'orc', 2, 4, null, 4, ['summon']),
  // Keep garrison (grey)
  E('crossbowmen', 'Crossbowmen', 'keep', 3, 4, [4, 'physical'], 3, ['swift']),
  E('guardsmen', 'Guardsmen', 'keep', 3, 7, [3, 'physical'], 3, ['fortified']),
  E('swordsmen', 'Swordsmen', 'keep', 2, 5, [6, 'physical'], 4),
  E('golems', 'Golems', 'keep', 2, 5, [2, 'physical'], 4, [], ['physical']),
  // Mage tower (violet)
  E('monks', 'Monks', 'mageTower', 2, 5, [5, 'physical'], 4, ['poison']),
  E('illusionists', 'Illusionists', 'mageTower', 2, 3, null, 4, ['summon'], ['physical']),
  E('ice-mages', 'Ice Mages', 'mageTower', 2, 6, [5, 'ice'], 5, [], ['ice']),
  E('ice-golems', 'Ice Golems', 'mageTower', 1, 4, [2, 'ice'], 5, ['paralyze'], ['physical', 'ice']),
  E('fire-mages', 'Fire Mages', 'mageTower', 2, 5, [6, 'fire'], 5, [], ['fire']),
  E('fire-golems', 'Fire Golems', 'mageTower', 1, 4, [3, 'fire'], 5, ['brutal'], ['physical', 'fire']),
  // Dungeon monsters (brown)
  E('minotaur', 'Minotaur', 'dungeon', 2, 5, [5, 'physical'], 4, ['brutal']),
  E('gargoyle', 'Gargoyle', 'dungeon', 2, 4, [5, 'physical'], 4, [], ['physical']),
  E('medusa', 'Medusa', 'dungeon', 2, 4, [6, 'physical'], 5, ['paralyze']),
  E('crypt-worm', 'Crypt Worm', 'dungeon', 2, 6, [6, 'physical'], 5, ['fortified']),
  E('werewolf', 'Werewolf', 'dungeon', 2, 5, [7, 'physical'], 5, ['swift']),
  // City garrison (white)
  E('freezers', 'Freezers', 'city', 3, 7, [3, 'ice'], 7, ['swift', 'paralyze'], ['fire']),
  E('gunners', 'Gunners', 'city', 3, 6, [6, 'fire'], 7, ['brutal'], ['ice']),
  E('altem-guardsmen', 'Altem Guardsmen', 'city', 2, 7, [6, 'physical'], 8, ['fortified'], ['physical', 'fire', 'ice'],
    'attack: sheet looks like 5, recollection says 6'),
  E('altem-mages', 'Altem Mages', 'city', 2, 8, [4, 'coldFire'], 8, ['brutal', 'poison'], ['physical']),
  // Draconum (red)
  E('swamp-dragon', 'Swamp Dragon', 'draconum', 2, 9, [5, 'physical'], 7, ['swift', 'poison']),
  E('fire-dragon', 'Fire Dragon', 'draconum', 2, 7, [9, 'fire'], 8, [], ['physical', 'fire']),
  E('ice-dragon', 'Ice Dragon', 'draconum', 2, 7, [6, 'ice'], 8, ['paralyze'], ['physical', 'ice']),
  E('high-dragon', 'High Dragon', 'draconum', 2, 9, [6, 'coldFire'], 9, ['brutal'], ['fire', 'ice']),
];
