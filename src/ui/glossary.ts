import { ENEMY, type EnemyGroup, type Site, type Terrain } from '../engine';

/**
 * Plain-language definitions of the game's terms, written for this project. They appear when the
 * pointer rests on a term, and beside any card or token whose text uses them.
 */
export interface Term { name: string; text: string; match: string }

/** How Reputation works with Influence, in plain words (G53), as the rules engine plays it (influenceHere). */
export const REPUTATION_WORDS = 'Once a turn, when you first deal with locals at a village, monastery, keep, mage tower or city (recruiting, healing or buying), your Reputation adds to, or takes from, your Influence, even if you have no Influence from cards. At -7 they refuse to deal with you at all. In a city your Shields there add on top.';

// ---------------------------------------------------------------- places

/** Forced Withdrawal, as the rules engine plays it (rules 8). */
const WITHDRAWAL_WORDS = 'A hero whose turn ends where nobody can stop goes back the way they came to the nearest safe space and takes a Wound for each space.';

export const TERRAIN_INFO: Record<Terrain, { name: string; text: string }> = {
  plains: { name: 'Plains', text: 'Open grassland. Costs 2 Move.' },
  hills: { name: 'Hills', text: 'Rolling high ground. Costs 3 Move.' },
  forest: { name: 'Forest', text: 'Costs 3 Move by day and 5 at night.' },
  wasteland: { name: 'Wasteland', text: 'Broken, barren ground. Costs 4 Move.' },
  desert: { name: 'Desert', text: 'Costs 5 Move by day and 3 at night.' },
  swamp: { name: 'Swamp', text: 'Costs 5 Move.' },
  lake: { name: 'Lake', text: `Cannot be entered, except with a card or Skill that crosses lakes. ${WITHDRAWAL_WORDS}` },
  mountain: { name: 'Mountain', text: `Cannot be entered, except with a Skill that climbs. ${WITHDRAWAL_WORDS}` },
};

export const SITE_INFO: Record<Site, { name: string; text: string }> = {
  portal: { name: 'Magic portal', text: 'Where every hero enters the land. Several heroes may stand here together.' },
  village: { name: 'Village', text: 'Recruit village Units. Buy Healing for 3 Influence a point. At the start of your turn you may plunder it: draw 2 cards and lose 1 Reputation.' },
  monastery: { name: 'Monastery', text: 'Recruit monastery Units. Buy Healing for 2 Influence a point, or an Advanced Action from among the Units on offer for 6 Influence. You may burn it instead: lose 3 Reputation and fight a mage tower defender without Units, to win an Artifact.' },
  glade: { name: 'Magical glade', text: 'Starting your turn here gives a gold mana token by day or a black one at night. Ending your turn here removes one Wound from your hand or discard pile.' },
  mine: { name: 'Crystal mine', text: 'End your turn here to gain a crystal of the mine\'s colour, unless you hold three of it already.' },
  keep: { name: 'Keep', text: 'Held by a grey garrison. Assault it to make it yours: Reputation -1, and the defender is Fortified. A keep you own lets you recruit there and raises your hand limit while you are on or next to it.' },
  mageTower: { name: 'Mage tower', text: 'Held by a violet garrison. Assault it (Reputation -1, defender Fortified) to win a Spell. Once conquered, anyone can recruit there and buy Spells for 7 Influence plus a mana of the Spell\'s colour.' },
  den: { name: 'Monster den', text: 'Enter as your action to fight the brown monster that waits here, face down until you do. The reward, paid at the end of your turn, is two rolls of the mana dice in crystals (each die gives a crystal of its colour; gold lets you choose the colour; black gives 1 Fame instead). Once it is conquered, no one can enter again.' },
  spawningGrounds: { name: 'Spawning grounds', text: 'Enter as your action to fight two brown monsters, drawn at random. If you beat only one, the other waits here for the next visitor. Beat both for an Artifact and three rolls of the mana dice in crystals, paid at the end of your turn (each die gives a crystal of its colour; gold lets you choose the colour; black gives 1 Fame instead). Once they are conquered, no one can enter again.' },
  dungeon: { name: 'Dungeon', text: 'Enter as your action to fight one brown monster, drawn at random, in the dark: night rules apply and Units cannot come. The reward is a Spell or an Artifact. It can be entered again and again, but once any hero has conquered it, winning there gives only Fame.' },
  tomb: { name: 'Tomb', text: 'Enter as your action to fight a Draconum, drawn at random, in the dark: night rules apply and Units cannot come. The reward is a Spell and an Artifact. It can be entered again and again, but once any hero has conquered it, winning there gives only Fame.' },
  ruins: { name: 'Ancient ruins', text: 'Holds a yellow token, face down at night. It shows either an altar, where 3 mana of one colour buys 7 Fame, or enemies guarding a reward. Once the altar is paid or the enemies are beaten, no one can enter again.' },
  city: { name: 'City', text: 'A fortress with a large garrison, all Fortified and strengthened by the city itself. Entering its space always costs 2 Move. Assaulting it costs 1 Reputation. Conquering cities is how the game is won. Afterwards its leader recruits and buys there with bonus Influence.' },
};

// ---------------------------------------------------------------- enemy tokens

/** What a token of one colour can turn out to be, from the enemies themselves. */
function kinds(group: EnemyGroup): string {
  const all = Object.values(ENEMY).filter((e) => e.group === group);
  const range = (ns: number[]): string => { const lo = Math.min(...ns); const hi = Math.max(...ns); return lo === hi ? `${lo}` : `${lo} to ${hi}`; };
  const attacks = all.filter((e) => e.attack).map((e) => e.attack!.value);
  return `There are ${all.length} kinds (${all.map((e) => e.name).join(', ')}): Armor ${range(all.map((e) => e.armor))}, attacks of ${range(attacks)}, worth ${range(all.map((e) => e.fame))} Fame each.`;
}

/**
 * Every colour of enemy token, in words a newcomer can use: who they are, where they turn up, when they are
 * seen, and how dangerous they run. Listed before the general terms so that "grey garrison" is read as one thing.
 */
const TOKENS: Record<string, Term> = {
  ruinsToken: { name: 'Ruins token (yellow)', match: 'yellow tokens?|ruins tokens?', text: 'Lies on ancient ruins and says what is there: either an altar, where 3 mana of one colour buys 7 Fame, or the enemies that guard the ruins and the reward for beating them all. Revealed by day it lies face up; revealed at night it stays face down until the next Day or until a hero walks in.' },
  greyToken: { name: 'Keep defender (grey enemy token)', match: 'grey(?: garrisons?| (?:enemy )?tokens?| defenders?)?|keep defenders?', text: `The soldiers who hold a keep. The token lies face down until a hero stands next to the keep by day, or assaults it. Behind the walls they are Fortified. ${kinds('keep')}` },
  violetToken: { name: 'Mage tower defender (violet enemy token)', match: 'violet(?: garrisons?| (?:enemy )?tokens?| defenders?)?|mage tower defenders?', text: `The mages and their creatures who hold a mage tower. The token lies face down until a hero stands next to the tower by day, or assaults it. Behind the walls they are Fortified, and many use Fire or Ice. ${kinds('mageTower')}` },
  whiteToken: { name: 'City defender (white enemy token)', match: 'white enemy tokens?|city defenders?', text: `The elite troops of a city, the strongest garrison in the land. A city holds several at once, all Fortified, and the city makes them stronger still. They are seen from a neighbouring space, by day or night. ${kinds('city')}` },
  greenToken: { name: 'Orc marauder (green enemy token)', match: 'green enemy tokens?|orc marauders?|orcs?|marauders?', text: `Raiders roaming the open land, placed face up when the tile they are on is revealed, so you always see what they are. They are Rampaging: they block their space and strike at heroes who pass by. Beating one earns 1 Reputation. ${kinds('orc')}` },
  redToken: { name: 'Draconum (red enemy token)', match: 'red enemy tokens?|draconum|dragons?', text: `Dragons, the most dangerous creatures outside the cities. Some roam the open land face up and are Rampaging like the orcs; one sleeps in every tomb. Beating a roaming one earns 2 Reputation. ${kinds('draconum')}` },
  // "Token" alone means different things in this game. Said of an enemy, it is this; a mana token is another term.
  enemyToken: { name: 'Enemy token', match: 'enemy tokens?|(?<=\\b(?:kept|its|on the|space,) )tokens?', text: 'A round counter that stands for one enemy. Its colour says what kind it is and where such enemies are found: green for orc marauders roaming the land, red for Draconum, grey for keep defenders, violet for mage tower defenders, white for city defenders, brown for the monsters of dens and dungeons. Face up it shows the enemy: its attack on the left, its Armor on the right, its abilities around it. Face down it shows only its colour.' },
};

/** Every kind of site, as a term: a text that mentions a dungeon explains what a dungeon is. */
const SITE_MATCH: Record<Site, string> = {
  portal: 'magic portals?|portals?', village: 'villages?', monastery: 'monaster(?:y|ies)', glade: 'magical glades?|glades?', mine: 'crystal mines?|mines?',
  // "keep" is also an everyday verb; it is the site only after words like these.
  keep: '(?<=\\b(?:a|the|own|your|conquered|any|each|every|nearest|into) )keeps?|keeps(?= you own)',
  mageTower: 'mage towers?|towers?', den: 'monster dens?|dens?', spawningGrounds: 'spawning grounds?', dungeon: 'dungeons?', tomb: 'tombs?', ruins: 'ancient ruins|ruins', city: 'cit(?:y|ies)',
};
const SITES: Record<string, Term> = Object.fromEntries((Object.keys(SITE_MATCH) as Site[]).map((site) => [`site_${site}`, { name: SITE_INFO[site].name, match: SITE_MATCH[site], text: SITE_INFO[site].text }]));

/** Ordered from the most specific term to the most common: where two could match the same words, the earlier one does. */
export const GLOSSARY: Record<string, Term> = {
  ...TOKENS,
  ...SITES,
  brownToken: { name: 'Brown monster (brown enemy token)', match: 'brown(?: monsters?| (?:enemy )?tokens?| pile)?|monsters?', text: `A creature of the underground. You do not learn which one until you fight it. At a monster den one waits face down on the map and is turned up when a hero goes in; in a dungeon or spawning grounds they are drawn at random as you enter. ${kinds('dungeon')}` },
  swift: { name: 'Swift', match: 'swift', text: 'Fast attacker. Blocking it takes Block worth twice its attack.' },
  cumbersome: { name: 'Cumbersome', match: 'cumbersome', text: 'Slow to strike. In the Block phase, Move can be spent on it: each point takes 1 off its attack.' },
  brutal: { name: 'Brutal', match: 'brutal', text: 'Hits hard. If it is not blocked, it deals twice its attack as damage.' },
  poison: { name: 'Poison', match: 'poison(?:ed|ous)?', text: 'Each Wound it gives your hero adds a second Wound to your discard pile. A Unit it wounds takes two Wounds.' },
  paralyze: { name: 'Paralyze', match: 'paraly[sz]e[sd]?', text: 'If it wounds your hero, you discard every card in hand that is not a Wound. A Unit it wounds is destroyed.' },
  summon: { name: 'Summon', match: 'summon(?:s|er|ers|ed)?', text: 'Does not attack itself. In the Block phase it calls a random brown monster (the creatures found in dens and dungeons), which attacks in its place and then vanishes. While it is there, whatever you play reaches the monster and never the Summoner, and beating or blocking the monster gives no Fame.' },
  fortified: { name: 'Fortified', match: 'fortified|fortification|walls', text: 'Protected. Ranged Attacks cannot reach it, only Siege Attacks can before the Attack phase. Defenders of keeps, mage towers and cities are fortified by their walls; one that is Fortified behind walls cannot be hit at all until the Attack phase.' },
  resistance: { name: 'Resistance', match: 'resist(?:s|ance|ances|ant)?', text: 'Attacks of an element the enemy resists count for half. Physical resistance halves ordinary attacks; Cold Fire is halved only by an enemy that resists both Fire and Ice.' },
  coldFire: { name: 'Cold Fire', match: 'cold fire', text: 'Fire and Ice at once. As an attack it is halved only by enemies resisting both elements. An enemy Cold Fire attack is blocked at full value only by Cold Fire Block.' },
  fire: { name: 'Fire', match: 'fire', text: 'An element. Fire Attacks are halved by Fire resistance. An enemy Fire attack is blocked at full value by Ice or Cold Fire Block; other Block counts half.' },
  ice: { name: 'Ice', match: 'ice', text: 'An element. Ice Attacks are halved by Ice resistance. An enemy Ice attack is blocked at full value by Fire or Cold Fire Block; other Block counts half.' },
  siege: { name: 'Siege Attack', match: 'siege', text: 'Strikes in the Ranged and Siege phase, before enemies attack, and gets past fortification.' },
  ranged: { name: 'Ranged Attack', match: 'ranged', text: 'Strikes in the Ranged and Siege phase, before enemies attack. It cannot target Fortified enemies.' },
  attack: { name: 'Attack', match: 'attacks?', text: 'Points that defeat enemies. In one attack, your total must reach the combined Armor of the enemies you target. Ordinary Attack is used in the Attack phase, after enemies have struck.' },
  block: { name: 'Block', match: 'block(?:s|ed|ing)?', text: 'Points that stop one enemy attack in the Block phase. A block must cover the whole attack; a partial block does nothing.' },
  armor: { name: 'Armor', match: 'armor', text: 'How tough something is. An enemy falls when your Attack reaches its Armor. When you take damage, you get one Wound for each full or partial multiple of your own Armor.' },
  wound: { name: 'Wound', match: 'wound(?:s|ed)?', text: 'A dead card. Unblocked damage puts Wounds in your hand, where they take up space and do nothing. Healing, resting or a magical glade gets rid of them. Each one still in your deck costs 2 points at the end.' },
  heal: { name: 'Healing', match: 'heal(?:s|ing|ed)?', text: 'Each point removes one Wound from your hand, or heals a wounded Unit for points equal to its level. Not usable during combat.' },
  move: { name: 'Move', match: 'move', text: 'Points spent to enter spaces. Each terrain has its own cost, and some change at night. Points left over at the end of the turn are lost. You may walk through another hero\'s space, but not stop there; the portal and conquered cities are shared.' },
  influence: { name: 'Influence', match: 'influence', text: 'Points spent on locals: recruiting Units, buying healing, Spells and Advanced Actions. Your Reputation adds to or takes from it the first time you use it each turn. It is for the place where you stand: walk on, and Influence from cards is lost.' },
  fame: { name: 'Fame', match: 'fame', text: 'Your experience and your score. Earned mostly by defeating enemies. Enough Fame raises your Level.' },
  reputation: { name: 'Reputation', match: 'reputation|rep', text: `What locals think of you, from -7 to +7. ${REPUTATION_WORDS} Beating marauders raises it; assaults, plundering and burning lower it.` },
  // A Unit's level and a city's level are not the hero's Level.
  unitLevel: { name: 'Unit level', match: 'levels? (?:IV|I{1,3})(?:-(?:IV|I{1,3}))?|(?<=up to )level \\d|(?<=Influence per )level', text: 'Every Unit has a level from I to IV, shown on its card. Higher levels cost more Influence and do more. Healing a wounded Unit takes Healing equal to its level.' },
  cityLevel: { name: 'City level', match: 'city levels?|(?<=\\bIts )level(?= is)', text: 'How strongly a city is held. The higher its level, the more defenders it has and the tougher they are. It is fixed when the game is set up.' },
  level: { name: 'Level', match: 'levels?', text: 'Grows with Fame. Even levels bring a new Skill and an Advanced Action. Odd levels raise your Armor or hand limit and add a Command token.' },
  handLimit: { name: 'Hand limit', match: 'hand limit', text: 'How many cards you draw up to at the end of your turn. Keeps you own nearby and a conquered city raise it.' },
  command: { name: 'Command token', match: 'command tokens?', text: 'Each Command token lets you keep one Unit. You start with one and gain more at odd levels. With every token holding a Unit, recruiting another means disbanding one you have.' },
  unit: { name: 'Unit', match: 'units?', text: 'Followers recruited with Influence. Each can use one of its abilities once a Round, then it is spent until the next Round. A Unit can also take an enemy\'s damage instead of you.' },
  spent: { name: 'Spent', match: 'spent(?! resting)|ready|readied|readies', text: 'A Unit that has used an ability is spent and cannot act again until it is readied, normally at the start of the next Round.' },
  crystal: { name: 'Crystal', match: 'crystals?', text: 'Stored mana. Crystals stay with you between turns, up to three of each colour. At the end of a turn any beyond three are lost. Spend one as mana of its colour.' },
  token: { name: 'Mana token', match: 'mana tokens?|(?<=\\b(?:red|blue|green|white|gold|black|those) )tokens?|tokens?(?= of (?:that|any|its|one|the same) colou?rs?)|(?<=The )tokens?(?= must be spent)', text: 'Loose mana of one colour. It must be used this turn; whatever is left vanishes when the turn ends.' },
  source: { name: 'Source', match: 'source', text: 'The shared mana dice. On your turn you may take one die and use it as mana of its colour. It is rolled again when your turn has ended and the next one begins.' },
  gold: { name: 'Gold mana', match: 'gold', text: 'Wild mana. By day it stands in for red, blue, green or white. It cannot be used at night.' },
  black: { name: 'Black mana', match: 'black', text: 'Night mana. It powers the strong effect of Spells, and only at night (or underground). It cannot be used by day.' },
  mana: { name: 'Mana', match: 'mana', text: 'Powers the strong effect of a card. It must match the card\'s colour and can come from a Source die, a crystal or a mana token.' },
  strong: { name: 'Strong effect', match: 'strong', text: 'The lower, better effect of a card. Playing it costs one mana of the card\'s colour. A Spell\'s strong effect also needs black mana.' },
  sideways: { name: 'Sideways', match: 'sideways', text: 'Any card that is not a Wound can be played sideways, ignoring its text, for Move 1, Influence 1, Attack 1 or Block 1.' },
  advanced: { name: 'Advanced Action', match: 'advanced actions?', text: 'A stronger Action card. You gain one at each even level, and monasteries and a green city sell them. They join your deck for the rest of the game.' },
  spell: { name: 'Spell', match: 'spells?', text: 'A powerful card. Its basic effect costs one mana of its colour. Its strong effect costs that plus black mana, so it only works at night.' },
  artifact: { name: 'Artifact', match: 'artifacts?', text: 'A treasure card. Its basic effect is free every time. Its strong effect is greater, but the Artifact is thrown away for good.' },
  skill: { name: 'Skill', match: 'skills?', text: 'A lasting ability gained at even levels. Each says how often it can be used: once a turn or once a Round.' },
  throwAway: { name: 'Throw away', match: 'throw(?:n|s)? away', text: 'Removed from the game for good, unlike a discard, which comes back when your deck is reshuffled.' },
  discard: { name: 'Discard', match: 'discards?', text: 'Put on your discard pile. It returns to your deck at the start of the next Round.' },
  rampaging: { name: 'Rampaging', match: 'rampag(?:ing|e|es)', text: 'Orc marauders and Draconum roam the open map. You cannot enter their space, and moving from one space next to them to another provokes them. Challenge them from a neighbouring space.' },
  garrison: { name: 'Garrison', match: 'garrisons?|defenders?', text: 'The enemies holding a site. They stay face down until a hero stands next to them by day, or attacks.' },
  assault: { name: 'Assault', match: 'assaults?', text: 'Moving into a keep, mage tower or city starts a fight with its defenders. It costs 1 Reputation and they count as Fortified.' },
  recruit: { name: 'Recruit', match: 'recruit(?:s|ed|ing)?', text: 'Pay a Unit\'s cost in Influence at a site that shows its icon. You need a free Command token, or must disband a Unit you have.' },
  round: { name: 'Round', match: 'rounds?', text: 'One Day or one Night. A hero whose deck was already empty when their turn began may announce its end instead of taking the turn, and everyone else takes one more. As a new Round begins you may take Banners off your Units and shuffle them back into your deck.' },
  tactic: { name: 'Tactic', match: 'tactics?', text: 'Chosen at the start of each Round. Its number sets turn order, lowest first, and most give a small benefit.' },
  day: { name: 'Day', match: 'day', text: 'Gold mana is wild and black mana is useless. Forests cost 3 Move and deserts 5. Garrisons are revealed from a neighbouring space.' },
  night: { name: 'Night', match: 'night', text: 'Black mana can power Spells and gold mana is useless. Forests cost 5 Move and deserts 3. Garrisons stay hidden until attacked.' },
  noUndo: { name: 'Cannot be undone', match: 'cannot be undone|can ?not be taken back', text: 'Most of what you do in a turn can be taken back with Undo. Not so once something new has been learned or left to chance: a card drawn, a die rolled, a tile or token turned up, a fight begun, a turn ended. What does that is marked with a padlock before you choose it, and asks you once more when you do. Warnings, at the top of the screen, turns that question off and on.' },
  explore: { name: 'Explore', match: 'explor(?:e|es|ing)', text: 'From the edge of the map, pay 2 Move to turn over the next tile.' },
};

/** The terms for enemy tokens. Wherever another definition mentions one, it is defined alongside. */
export const TOKEN_TERMS = new Set([...Object.keys(TOKENS), 'brownToken']);

const KEYS = Object.keys(GLOSSARY);
const FINDER = new RegExp(`\\b(?:${KEYS.map((k) => `(${GLOSSARY[k].match})`).join('|')})\\b`, 'gi');

/** Glossary keys used in a piece of plain text, most specific first. */
export function termsIn(text: string, limit = 6): string[] {
  const found = new Set<string>();
  for (const m of text.matchAll(FINDER)) {
    const i = m.findIndex((g, k) => k > 0 && g !== undefined);
    if (i > 0) found.add(KEYS[i - 1]);
  }
  return KEYS.filter((k) => found.has(k)).slice(0, limit);
}

const COMMON = new Set(['attack', 'block', 'armor', 'move', 'influence', 'fame', 'level', 'unit', 'mana', 'crystal', 'token', 'reputation', 'day', 'night', 'round', 'discard']);

/**
 * Which definitions to show beside a panel that marks these terms: every one of them, in the order the text
 * uses them. Only past `limit` are any left out, and then the everyday ones go first.
 */
export function pickTerms(keys: string[], limit = 15): string[] {
  const all = [...new Set(keys)].filter((k) => GLOSSARY[k]);
  if (all.length <= limit) return all;
  const rare = all.filter((k) => !COMMON.has(k));
  const keep = new Set([...rare, ...all.filter((k) => COMMON.has(k))].slice(0, limit));
  return all.filter((k) => keep.has(k));
}

const escText = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);

/** Text made safe for the page, with every glossary term marked so it can be pointed at. `own`: a term left plain (a definition does not point at itself). */
export function kw(text: string, own?: string): string {
  let out = '';
  let last = 0;
  for (const m of text.matchAll(FINDER)) {
    const i = m.findIndex((g, k) => k > 0 && g !== undefined);
    out += escText(text.slice(last, m.index)) + (KEYS[i - 1] === own ? escText(m[0]) : `<span class="kw" data-kw="${KEYS[i - 1]}">${escText(m[0])}</span>`);
    last = m.index! + m[0].length;
  }
  return out + escText(text.slice(last));
}

// ---------------------------------------------------------------- places, continued

export const CITY_INFO: Record<string, string> = {
  white: 'White city: its defenders have 1 more Armor. Any Unit on offer can be recruited here.',
  blue: 'Blue city: its defenders\' Fire and Ice attacks are 2 stronger, Cold Fire attacks 1 stronger. Spells are sold here.',
  red: 'Red city: its defenders\' physical attacks become Brutal. Artifacts are sold here for 12 Influence.',
  green: 'Green city: its defenders\' physical attacks gain Poison. Advanced Actions are sold here for 6 Influence.',
};

/** What to call an enemy of each token colour when it is not known which one it is. */
export const GROUP_NAME: Record<string, string> = { orc: 'orc marauder', draconum: 'Draconum', keep: 'keep defender', mageTower: 'mage tower defender', dungeon: 'brown monster', city: 'city defender' };

export const GROUP_INFO: Record<string, string> = {
  orc: 'Orc marauder (green enemy token). Rampaging: no hero can enter its space, and it strikes at those who pass by. Defeating it earns 1 Reputation.',
  draconum: 'Draconum (red enemy token). Rampaging where it roams the open land; one also sleeps in every tomb. Defeating a roaming one earns 2 Reputation.',
  keep: 'Keep defender (grey enemy token): one of the soldiers who hold a keep.',
  mageTower: 'Mage tower defender (violet enemy token): one of the mages or creatures who hold a mage tower.',
  dungeon: 'Brown monster (brown enemy token): a creature of the underground.',
  city: 'City defender (white enemy token): one of the elite troops who hold a city.',
};
