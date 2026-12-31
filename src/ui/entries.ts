import { HERO_HUE, artSet } from './theme';
import {
  ADVANCED_ACTIONS, ARTIFACTS, CARDS, CITY_GARRISON, ENEMIES, HERO_CARDS, HEROES, RUIN_TOKENS, SKILLS, SKILL_EFFECTS, SPELLS, TACTICS,
  TERRAIN_COST, UNITS, UNIT_ABILITIES, type CardDef, type Effect, type EnemyDef, type EnemyGroup, type Site, type Terrain,
} from '../engine';
import { crystalSvg, enemyToken, hexArt, placeIcon, siteArt } from './art';
import { cardArt, unitArt } from './cardart';
import { cardFace, traitRow, unitFace } from './cards';
import { heroPortrait } from './figures';
import { extraOf, growthArt, pictureSvg, skillPicture, tacticPicture, wholeOf, wholeSvg } from './painted';
import { CITY_INFO, GLOSSARY, SITE_INFO, TERRAIN_INFO, kw } from './glossary';
import { cityGuards, cityTrade } from './cityinfo';
import { unitLine } from './phrase';
import { cap, effectText, esc } from './text';
import { rewardWords } from './ruins';

/**
 * Everything the encyclopedia lists, as data: one entry per enemy, site, Unit, card, Skill, tactic and terrain.
 * Each entry carries the words it is searched by, the values it is filtered by, the numbers it is sorted by,
 * and two pieces of HTML made only when they are shown (pictures follow the visuals in use).
 */

export type Cat = 'monsters' | 'sites' | 'units' | 'advanced' | 'spells' | 'artifacts' | 'skills' | 'basic' | 'tactics' | 'terrain';
/** Whether the rules engine plays this yet: fully, in part, or not at all (listed for reference). */
export type Status = 'in' | 'partial' | 'out';

export interface Entry {
  /** `cat:id`, unique across the encyclopedia. */
  key: string;
  cat: Cat;
  id: string;
  name: string;
  /** A second name it goes by (a Spell's night name). */
  aka?: string;
  /** One line under the name. Plain text. */
  sub: string;
  /** A few short labels shown on the tile. Plain text. */
  tags: string[];
  /** Filter key → the values this entry has. */
  facets: Record<string, string[]>;
  /** Sort key → number. */
  nums: Record<string, number>;
  /** All the words of its rules, for searching. */
  text: string;
  status: Status;
  thumb: () => string;
  /** `links` false leaves out the links to other entries, for a place that cannot follow them. */
  detail: (links?: boolean) => string;
}

/** An entry's page under its name: what the encyclopedia shows of it, and the hero view of each Skill. */
export const entryBody = (e: Entry, links = true): string =>
  `<h2>${esc(e.name)}</h2>${e.aka ? `<div class="enc-aka">Strong side: <b>${esc(e.aka)}</b></div>` : ''}<div class="enc-dsub">${esc(e.sub)}</div>
    ${e.detail(links)}`;

export interface FacetDef { key: string; label: string; values: [string, string][] }
export interface SortDef { key: string; label: string; /** Highest first unless set. */ asc?: boolean }
export interface CatDef { id: Cat; label: string; one: string; blurb: string; facets: FacetDef[]; sorts: SortDef[] }

// ---------------------------------------------------------------- shared words

const COLORS: [string, string][] = [['red', 'Red'], ['blue', 'Blue'], ['green', 'Green'], ['white', 'White']];
const COLOR_RANK: Record<string, number> = { red: 0, blue: 1, green: 2, white: 3 };
const ROMAN = ['', 'I', 'II', 'III', 'IV'];
const ELEMENT_NAME = { physical: 'Physical', fire: 'Fire', ice: 'Ice', coldFire: 'Cold Fire' } as const;
const SITE_NAME = (s: Site): string => SITE_INFO[s].name;

export const GROUP_LABEL: Record<EnemyGroup, string> = {
  orc: 'Orc marauders', draconum: 'Draconum', keep: 'Keep defenders', mageTower: 'Mage tower defenders', dungeon: 'Brown monsters', city: 'City defenders',
};
const GROUP_TOKEN: Record<EnemyGroup, string> = { orc: 'green', draconum: 'red', keep: 'grey', mageTower: 'violet', dungeon: 'brown', city: 'white' };
const GROUP_ORDER: EnemyGroup[] = ['orc', 'draconum', 'keep', 'mageTower', 'dungeon', 'city'];

/** Where enemies of each token colour are met. */
const GROUP_SITES: Record<EnemyGroup, Site[]> = {
  orc: ['ruins'], draconum: ['tomb', 'ruins'], keep: ['keep', 'ruins', 'city'], mageTower: ['mageTower', 'ruins', 'city'],
  dungeon: ['den', 'spawningGrounds', 'dungeon', 'ruins', 'city'], city: ['city', 'ruins'],
};
const ROAMS: EnemyGroup[] = ['orc', 'draconum'];
const GARRISON_CODE: Partial<Record<EnemyGroup, string>> = { keep: 'keep', mageTower: 'mageTower', city: 'city', dungeon: 'dungeon' };

/** The cities whose garrison can hold enemies of this colour. */
function citiesWith(group: EnemyGroup): string[] {
  if (!GARRISON_CODE[group]) return [];
  return Object.entries(CITY_GARRISON).filter(([, levels]) => levels.some((l) => l.includes(group))).map(([c]) => c);
}

const link = (key: string, label: string): string => `<button class="enc-link" data-enc-go="${esc(key)}">${label}</button>`;
const section = (title: string, body: string): string => (body ? `<section class="enc-sec"><h3>${esc(title)}</h3>${body}</section>` : '');
const para = (text: string): string => `<p>${kw(text)}</p>`;
const defn = (term: string, text: string): string => `<div class="enc-def"><b>${esc(term)}</b> ${kw(text)}</div>`;
const statBox = (pairs: [string, string][]): string =>
  `<div class="enc-stats">${pairs.map(([label, value]) => `<div><b>${value}</b><span>${esc(label)}</span></div>`).join('')}</div>`;
const STATUS_NOTE: Record<Status, string> = {
  in: '',
  partial: 'Part of this is not in the game yet: the rules engine plays the rest.',
  out: 'Not in the game yet. Listed for reference, so it does not turn up in play.',
};
const statusNote = (s: Status): string => (s === 'in' ? '' : `<p class="enc-status ${s}">${esc(STATUS_NOTE[s])}</p>`);

/** Which effects a card or ability text gives, for filtering by what it is good for. */
const USES: [string, string, RegExp][] = [
  ['attack', 'Attack', /\battack/i], ['ranged', 'Ranged / Siege', /\b(ranged|siege)/i], ['block', 'Block', /\bblock/i],
  ['move', 'Move', /\bmove\b/i], ['influence', 'Influence', /\binfluence/i], ['heal', 'Healing', /\bheal|wounds? (?:from|in) your hand|throw away .*wound/i],
  ['mana', 'Mana & crystals', /\bmana|crystal/i], ['cards', 'Card draw', /\bdraw/i], ['units', 'Units', /\bunits?\b/i],
];
const usesOf = (text: string): string[] => USES.filter(([, , re]) => re.test(text)).map(([k]) => k);
const USE_VALUES: [string, string][] = USES.map(([k, label]) => [k, label]);

function hasUnbuilt(e: Effect | undefined): boolean {
  if (!e || typeof e !== 'object') return false;
  if ((e as { kind: string }).kind === 'unimplemented') return true;
  return Object.values(e).some((v) => (Array.isArray(v) ? v.some((x) => typeof x === 'object' && hasUnbuilt(x as Effect)) : typeof v === 'object' && v !== null && hasUnbuilt(v as Effect)));
}
const cardStatus = (id: string): Status => (!CARDS[id] ? 'out' : hasUnbuilt(CARDS[id].basic) || hasUnbuilt(CARDS[id].strong) ? 'partial' : 'in');

// ---------------------------------------------------------------- pictures

const svgBox = (inner: string, size: number, box: number): string =>
  `<svg class="art" width="${size}" height="${size}" viewBox="${-box / 2} ${-box / 2} ${box} ${box}">${inner}</svg>`;
const wide = (svg: string): string => `<span class="enc-wide">${svg}</span>`;
// Drawn as on the map (G92): round, glowing past its box, with its badges; nothing behind it.
const tokenPic = (id: string, size: number): string => `<svg class="art tokpic" width="${size}" height="${size}" viewBox="-12 -12 24 24">${enemyToken(id, 11, true, true)}</svg>`;
const sitePic = (site: Site, size: number, color?: string): string => svgBox(siteArt(site, color ?? (site === 'mine' ? 'blue' : site === 'city' ? 'white' : undefined)), size, 70);
// With its standing peak, as on the map: a mountain is told by its peak, not its rocky ground (Sam, 2026-12-04).
const terrainPic = (t: Terrain, size: number): string => svgBox(hexArt(t) + growthArt(t, 0, 0), size, 78);

/** A card face for a card that the game cannot play yet, drawn from its reference text in the same style. */
function referenceFace(id: string, name: string, type: 'advanced' | 'spell' | 'artifact', color: string | null, basic: string, strong: string): string {
  const gem = color ? crystalSvg(color, 13) : '';
  const basicCost = type === 'spell' ? `<span class="pay">${gem}</span>` : '';
  const strongCost = type === 'artifact' ? '<span class="pay word">Throw away</span>' : type === 'spell' ? `<span class="pay">${gem}${crystalSvg('black', 13)}</span>` : `<span class="pay">${gem}</span>`;
  const label = { advanced: 'Advanced Action', spell: 'Spell', artifact: 'Artifact' }[type];
  return `<div class="face big k-${color ?? 'none'} t-${type}"><div class="cart">${cardArt(id)}</div><div class="cname">${esc(name)}</div>
    <div class="cfx"><div class="fx">${basicCost}${kw(basic)}</div><div class="rule">${strongCost}</div><div class="fx strong">${kw(strong)}</div></div><div class="ctype">${label}</div></div>`;
}

// ---------------------------------------------------------------- monsters

function beatIt(e: EnemyDef): string {
  const lines: string[] = [];
  const resists = e.resistances;
  let attack = `Defeat it with Attack ${e.armor}.`;
  if (resists.includes('physical')) attack += ` It resists physical attacks, which count half: bring Fire or Ice, or ${e.armor * 2} physical Attack.`;
  if (resists.includes('fire') && resists.includes('ice')) attack += ' Fire and Ice attacks count half too.';
  else if (resists.includes('fire')) attack += ' Fire attacks count half against it.';
  else if (resists.includes('ice')) attack += ' Ice attacks count half against it.';
  lines.push(attack);
  if (e.abilities.includes('fortified')) lines.push('It is Fortified: in the Ranged and Siege phase only Siege Attacks reach it.');
  if (!e.attack) {
    lines.push('It never attacks itself: in the Block phase it summons a random brown monster, which attacks in its place. Defeating it in the Ranged and Siege phase stops the summoning.');
  } else {
    const need = e.attack.value * (e.abilities.includes('swift') ? 2 : 1);
    const how = { physical: 'Any Block works at full value.', fire: 'Ice or Cold Fire Block counts in full; any other Block counts half.', ice: 'Fire or Cold Fire Block counts in full; any other Block counts half.', coldFire: 'Only Cold Fire Block counts in full; any other Block counts half.' }[e.attack.element];
    lines.push(`Block ${need} stops its ${ELEMENT_NAME[e.attack.element].toLowerCase()} attack${e.abilities.includes('swift') ? ' (it is Swift, so twice its attack)' : ''}. ${how}`);
    const dmg = e.attack.value * (e.abilities.includes('brutal') ? 2 : 1);
    lines.push(`Unblocked, it deals ${dmg} damage${e.abilities.includes('brutal') ? ' (Brutal doubles it)' : ''}.${e.abilities.includes('poison') ? ' Poison doubles the Wounds it gives your hero.' : ''}${e.abilities.includes('paralyze') ? ' If it wounds your hero, Paralyze makes you discard every non-Wound card in hand.' : ''}`);
  }
  return lines.map(para).join('');
}

function monsterEntries(): Entry[] {
  return ENEMIES.map((e): Entry => {
    const attack = e.attack ? `${e.attack.element === 'physical' ? '' : `${ELEMENT_NAME[e.attack.element]} `}${e.attack.value}` : 'Summons';
    const tags = [...e.abilities.map((a) => (a === 'summon' ? 'Summons' : cap(a))), ...e.resistances.map((r) => `Resists ${r}`)];
    return {
      key: `monsters:${e.id}`, cat: 'monsters', id: e.id, name: e.name,
      sub: `${GROUP_LABEL[e.group]} · Attack ${attack} · Armor ${e.armor} · Fame ${e.fame}`,
      tags,
      facets: { group: [e.group], ability: [...e.abilities], resist: e.resistances.length ? [...e.resistances] : ['none'], element: [e.attack ? e.attack.element : 'summon'] },
      nums: { armor: e.armor, attack: e.attack?.value ?? 0, fame: e.fame, group: GROUP_ORDER.indexOf(e.group) },
      text: [e.name, GROUP_LABEL[e.group], `${GROUP_TOKEN[e.group]} token`, ...e.abilities, ...e.resistances.map((r) => `resists ${r}`), e.attack ? ELEMENT_NAME[e.attack.element] : 'summoner'].join(' '),
      status: 'in',
      thumb: () => tokenPic(e.id, 54),
      detail: () => {
        const where = [
          ...(ROAMS.includes(e.group) ? [para(`Roams the open land face up and is Rampaging: it blocks its space and attacks heroes who pass by. Defeating one there earns ${e.group === 'orc' ? 1 : 2} Reputation.`)] : []),
          `<p class="enc-links">${GROUP_SITES[e.group].map((s) => link(`sites:${s}`, `${placeIcon(s, 18)}${esc(SITE_NAME(s))}`)).join('')}</p>`,
          ...(citiesWith(e.group).length ? [para(`In the garrison of ${citiesWith(e.group).map((c) => `${c} cities`).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`)] : []),
          ...(e.group === 'dungeon' ? [para('Also called up by summoners, such as Orc Summoners and Illusionists, to attack in their place.')] : []),
        ].join('');
        const abilities = [...e.abilities.map((a) => defn(a === 'summon' ? 'Summons' : cap(a), GLOSSARY[a]?.text ?? '')), ...(e.resistances.length ? [defn(`Resists ${e.resistances.join(', ')}`, GLOSSARY.resistance.text)] : [])].join('');
        const whole = wholeOf(e.id);
        return `<div class="enc-hero${whole ? ' enc-whole' : ''}">${whole ? wholeSvg(whole) : tokenPic(e.id, 132)}</div>
          ${statBox([['Attack', esc(attack)], ['Armor', String(e.armor)], ['Fame', String(e.fame)], ['Tokens', String(e.copies)]])}
          ${artSet() ? traitRow({ attack: e.attack?.element ?? null, abilities: e.abilities, resists: e.resistances }, 24) : ''}
          ${section('Abilities', abilities)}
          ${section('How to beat it', beatIt(e))}
          ${section('Where it is met', where)}
          ${section(`${cap(GROUP_TOKEN[e.group])} enemy tokens`, para(GLOSSARY[`${GROUP_TOKEN[e.group]}Token`]?.text ?? GLOSSARY.brownToken.text))}
          ${e.unsure ? `<p class="enc-status partial">${esc(`To be checked against the token: ${e.unsure}`)}</p>` : ''}`;
      },
    };
  });
}

// ---------------------------------------------------------------- sites

const SITE_KIND: Record<Site, string> = {
  portal: 'start', village: 'settlement', monastery: 'settlement', glade: 'resource', mine: 'resource', keep: 'fortified', mageTower: 'fortified', city: 'fortified',
  den: 'adventure', spawningGrounds: 'adventure', dungeon: 'adventure', tomb: 'adventure', ruins: 'adventure',
};
const SITE_KIND_LABEL: Record<string, string> = { start: 'Starting point', settlement: 'Settlement', resource: 'Resource', fortified: 'Fortified site', adventure: 'Adventure site' };
const SITE_DEFENDERS: Partial<Record<Site, EnemyGroup[]>> = {
  keep: ['keep'], mageTower: ['mageTower'], city: ['city', 'keep', 'mageTower', 'dungeon'], den: ['dungeon'], spawningGrounds: ['dungeon'], dungeon: ['dungeon'], tomb: ['draconum'],
  ruins: ['orc', 'draconum', 'keep', 'mageTower', 'dungeon', 'city'],
};
const SITE_REWARDS: Record<Site, string[]> = {
  portal: [], village: ['units', 'healing', 'cards'], monastery: ['units', 'healing', 'advanced', 'artifact'], glade: ['mana', 'healing'], mine: ['crystals'],
  keep: ['units', 'cards'], mageTower: ['spell', 'units'], city: ['units', 'spell', 'artifact', 'advanced'], den: ['crystals'], spawningGrounds: ['artifact', 'crystals'],
  dungeon: ['spell', 'artifact'], tomb: ['spell', 'artifact'], ruins: ['fame', 'artifact', 'spell', 'advanced', 'units', 'crystals'],
};
const REWARD_LABEL: [string, string][] = [['units', 'Units'], ['healing', 'Healing'], ['spell', 'Spells'], ['artifact', 'Artifacts'], ['advanced', 'Advanced Actions'], ['crystals', 'Crystals'], ['mana', 'Mana'], ['fame', 'Fame'], ['cards', 'Cards']];
const SITE_ORDER: Site[] = ['portal', 'village', 'monastery', 'glade', 'mine', 'keep', 'mageTower', 'city', 'den', 'spawningGrounds', 'dungeon', 'tomb', 'ruins'];

function ruinTokens(): string {
  return RUIN_TOKENS.map((t) => (t.kind === 'altar'
    ? `<li>${crystalSvg(t.color, 13)} ${kw(`Altar: pay 3 ${t.color} mana for 7 Fame.`)}</li>`
    : `<li>${t.enemies.map((g) => link(`monsters?group=${g}`, `${cap(GROUP_TOKEN[g])}`)).join(' + ')} ${kw(`guard it; beating them gives ${rewardWords(t.rewards)}.`)}</li>`)).join('');
}

function siteEntries(): Entry[] {
  return SITE_ORDER.map((site): Entry => {
    const info = SITE_INFO[site];
    const recruits = UNITS.filter((u) => (u.recruitAt as string[]).includes(site));
    return {
      key: `sites:${site}`, cat: 'sites', id: site, name: info.name,
      sub: SITE_KIND_LABEL[SITE_KIND[site]],
      tags: SITE_REWARDS[site].slice(0, 3).map((r) => REWARD_LABEL.find(([k]) => k === r)![1]),
      facets: { kind: [SITE_KIND[site]], reward: SITE_REWARDS[site], defended: [SITE_DEFENDERS[site] ? 'yes' : 'no'] },
      nums: { order: SITE_ORDER.indexOf(site) },
      text: [info.name, info.text, SITE_KIND_LABEL[SITE_KIND[site]], site === 'city' ? Object.values(CITY_INFO).join(' ') : ''].join(' '),
      status: 'in',
      // In lists, the set's place icon, made to read small (G71); the painting heads the entry itself.
      thumb: () => (placeIcon(site, 40) ? `<span class="enc-placeicon">${placeIcon(site, 40)}</span>` : sitePic(site, 56)),
      detail: () => {
        const defenders = SITE_DEFENDERS[site];
        const foes = defenders ? defenders.map((g) => ENEMIES.filter((e) => e.group === g)).flat() : [];
        const cities = site === 'city' ? `<div class="enc-cities">${COLORS.map(([c, label]) => `<div class="enc-city">${sitePic('city', 46, c)}<div><b>${label} city</b>${cityGuards(c, 16)}${para(cap(cityTrade(c)))}</div></div>`).join('')}</div>` : '';
        const mines = site === 'mine' ? `<div class="enc-links">${COLORS.map(([c]) => sitePic('mine', 46, c)).join('')}</div>` : '';
        const scene = extraOf(`scene-${site}`);
        return `<div class="enc-hero">${scene ? pictureSvg(scene, 300, 170, 'scene') : ''}${sitePic(site, 140)}</div>
          ${section('What happens here', para(info.text))}
          ${cities}${mines}
          ${site === 'ruins' ? section('Ruins tokens', `<ul class="enc-list-plain">${ruinTokens()}</ul>`) : ''}
          ${defenders ? section(site === 'ruins' ? 'Who can guard it' : site === 'city' ? 'Who holds it' : 'Who waits here', `${para(defenders.map((g) => `${cap(GROUP_TOKEN[g])} tokens (${GROUP_LABEL[g].toLowerCase()})`).join(', ') + '.')}<div class="enc-chips">${foes.map((e) => `<button class="enc-chip" data-enc-go="monsters:${e.id}">${tokenPic(e.id, 26)}${esc(e.name)}</button>`).join('')}</div>`) : ''}
          ${recruits.length ? section('Units recruited here', `<div class="enc-chips">${recruits.map((u) => `<button class="enc-chip" data-enc-go="units:${u.id}">${esc(u.name)} <small>${u.cost}</small></button>`).join('')}</div>`) : ''}`;
      },
    };
  });
}

// ---------------------------------------------------------------- terrain

const TERRAINS: Terrain[] = ['plains', 'hills', 'forest', 'wasteland', 'desert', 'swamp', 'lake', 'mountain'];

function terrainEntries(): Entry[] {
  return TERRAINS.map((t): Entry => {
    const cost = TERRAIN_COST[t];
    const info = TERRAIN_INFO[t];
    return {
      key: `terrain:${t}`, cat: 'terrain', id: t, name: info.name,
      sub: cost ? (cost[0] === cost[1] ? `${cost[0]} Move, day or night` : `${cost[0]} Move by day, ${cost[1]} at night`) : 'Cannot be entered',
      tags: cost ? [] : ['Impassable'],
      facets: { pass: [cost ? 'yes' : 'no'], night: [!cost ? 'same' : cost[1] < cost[0] ? 'cheaper' : cost[1] > cost[0] ? 'dearer' : 'same'] },
      nums: { day: cost ? cost[0] : 99, nightCost: cost ? cost[1] : 99, order: TERRAINS.indexOf(t) },
      text: `${info.name} ${info.text}`,
      status: 'in',
      thumb: () => terrainPic(t, 56),
      detail: () => `<div class="enc-hero">${terrainPic(t, 140)}</div>
        ${cost ? statBox([['Move by day', String(cost[0])], ['Move at night', String(cost[1])]]) : ''}
        ${section('Rules', para(info.text) + para('Card effects and Skills can lower what a terrain costs to enter, and Units such as Foresters make the rough ground easier.'))}`,
    };
  });
}

// ---------------------------------------------------------------- units

function unitEntries(): Entry[] {
  return UNITS.map((u): Entry => {
    const text = u.abilities.join(' ');
    // (Mana that is only paid is not something the Unit gives.)
    const gives = u.abilities.map((a) => a.replace(/^[^→.]*→ /, '')).join(' ');
    return {
      key: `units:${u.id}`, cat: 'units', id: u.id, name: u.name,
      sub: `${u.elite ? 'Elite' : 'Regular'} · Level ${ROMAN[u.level]} · costs ${u.cost} · Armor ${u.armor}`,
      tags: [...u.resistances.map((r) => `Resists ${r}`), ...u.recruitAt.map((s) => SITE_NAME(s))].slice(0, 4),
      facets: { kind: [u.elite ? 'elite' : 'regular'], level: [String(u.level)], site: [...u.recruitAt], use: usesOf(gives), resist: u.resistances.length ? [...u.resistances] : ['none'] },
      nums: { cost: u.cost, level: u.level, armor: u.armor },
      text: [u.name, text, u.elite ? 'elite' : 'regular', ...u.recruitAt.map(SITE_NAME), ...u.resistances.map((r) => `resists ${r}`)].join(' '),
      status: UNIT_ABILITIES[u.id] ? 'in' : 'out',
      thumb: () => wide(unitArt(u.id)),
      detail: () => `<div class="enc-hero">${unitFace(u.id, { cls: 'big', terms: true })}</div>
        ${statBox([['Cost', String(u.cost)], ['Level', ROMAN[u.level]], ['Armor', String(u.armor)], ['In the deck', String(u.copies)]])}
        ${section('Abilities', `<ol class="enc-list-plain">${u.abilities.map((a) => `<li>${unitLine(a, true, 16)}</li>`).join('')}</ol>${para('Each Round a ready Unit can use one ability, then it is spent until the next Round.')}`)}
        ${u.resistances.length ? section('Resistances', defn(`Resists ${u.resistances.join(' and ')}`, 'Given damage from an attack of that element, it first soaks up its Armor\'s worth without harm, and only then soaks up its Armor\'s worth more and is Wounded.')) : ''}
        ${section('Recruited at', `<p class="enc-links">${u.recruitAt.map((s) => link(`sites:${s}`, `${placeIcon(s, 18)}${esc(SITE_NAME(s))}`)).join('')}</p>${para(GLOSSARY.recruit.text)}`)}`,
    };
  });
}

// ---------------------------------------------------------------- cards

const GET_CARD: Record<'advanced' | 'spell' | 'artifact', { text: string; sites: Site[] }> = {
  advanced: { text: 'Gained at every even level, from the Advanced Actions offer. Each monastery adds one to the Units on offer, sold at any monastery for 6 Influence. A green city sells those of the Advanced Actions offer, or the unseen top card of the deck, for 6 Influence. Some ancient ruins give one.', sites: ['monastery', 'city', 'ruins'] },
  spell: { text: 'Won by conquering a mage tower, and from dungeons, tombs and some ancient ruins. A conquered mage tower or a blue city sells them for 7 Influence plus a mana of the Spell\'s colour.', sites: ['mageTower', 'dungeon', 'tomb', 'ruins', 'city'] },
  artifact: { text: 'Won at spawning grounds, dungeons, tombs and some ancient ruins, or by burning a monastery. A red city sells them for 12 Influence.', sites: ['spawningGrounds', 'dungeon', 'tomb', 'ruins', 'monastery', 'city'] },
};

function howToGet(type: 'advanced' | 'spell' | 'artifact'): string {
  const g = GET_CARD[type];
  return `${para(g.text)}<p class="enc-links">${g.sites.map((s) => link(`sites:${s}`, `${placeIcon(s, 18)}${esc(SITE_NAME(s))}`)).join('')}</p>`;
}

function cardDetail(id: string, type: 'advanced' | 'spell' | 'artifact', color: string | null, name: string, writtenBasic: string, writtenStrong: string, extra = ''): string {
  const status = cardStatus(id);
  // The card text under the card is the card's own words (Sam, 2026-12-06): the two never say different things. A
  // card that is not in the game yet has only its written text.
  const basic = CARDS[id] ? effectText(CARDS[id].basic) : writtenBasic;
  const strong = CARDS[id] ? effectText(CARDS[id].strong) : writtenStrong;
  const face = CARDS[id] ? cardFace(id, { cls: 'big', terms: true }) : referenceFace(id, name, type, color, basic, strong);
  const costs = type === 'spell' ? [`Basic: pay one ${color} mana.`, `Strong: pay ${color} and black mana, so only at night or underground.`]
    : type === 'artifact' ? ['Basic: free, every time it is played.', 'Strong: free, but the Artifact is then thrown away.']
    : [`Basic: free.`, `Strong: pay one ${color} mana.`];
  return `<div class="enc-hero">${face}</div>${statusNote(status)}
    ${section('Card text', `${defn('Basic', `${basic} (${costs[0].replace(/^Basic: /, '').replace(/\.$/, '')})`)}${defn('Strong', `${strong} (${costs[1].replace(/^Strong: /, '').replace(/\.$/, '')})`)}`)}
    ${extra}
    ${section('How to get it', howToGet(type))}
    ${section(`About ${type === 'advanced' ? 'Advanced Actions' : type === 'spell' ? 'Spells' : 'Artifacts'}`, para(GLOSSARY[type].text))}`;
}

function advancedEntries(): Entry[] {
  return ADVANCED_ACTIONS.map((a): Entry => ({
    key: `advanced:${a.id}`, cat: 'advanced', id: a.id, name: a.name,
    sub: `${cap(a.color)} Advanced Action`,
    tags: usesOf(`${a.basic} ${a.strong}`).slice(0, 3).map((k) => USE_VALUES.find(([v]) => v === k)![1]),
    facets: { color: [a.color], use: usesOf(`${a.basic} ${a.strong}`), status: [cardStatus(a.id)] },
    nums: { color: COLOR_RANK[a.color] },
    text: [a.name, a.color, a.basic, a.strong].join(' '),
    status: cardStatus(a.id),
    thumb: () => wide(cardArt(a.id)),
    detail: () => cardDetail(a.id, 'advanced', a.color, a.name, a.basic, a.strong),
  }));
}

function spellEntries(): Entry[] {
  return SPELLS.map((s): Entry => ({
    key: `spells:${s.id}`, cat: 'spells', id: s.id, name: s.name, aka: s.nightName,
    sub: `${cap(s.color)} Spell`,
    tags: usesOf(`${s.basic} ${s.strong}`).slice(0, 3).map((k) => USE_VALUES.find(([v]) => v === k)![1]),
    facets: { color: [s.color], use: usesOf(`${s.basic} ${s.strong}`), status: [cardStatus(s.id)] },
    nums: { color: COLOR_RANK[s.color] },
    text: [s.name, s.nightName, s.color, s.basic, s.strong].join(' '),
    status: cardStatus(s.id),
    thumb: () => wide(cardArt(s.id)),
    detail: () => cardDetail(s.id, 'spell', s.color, s.name, s.basic, s.strong,
      section('Two names', para(`By day it is cast as ${s.name}. Its strong side, ${s.nightName}, needs black mana as well, so it can be cast only at night (or in a dungeon or tomb, where night rules apply).`))),
  }));
}

function artifactEntries(): Entry[] {
  return ARTIFACTS.map((a): Entry => ({
    key: `artifacts:${a.id}`, cat: 'artifacts', id: a.id, name: a.name,
    sub: a.banner ? 'Banner Artifact' : 'Artifact',
    tags: [...(a.banner ? ['Banner'] : []), ...usesOf(`${a.basic} ${a.strong}`).slice(0, 2).map((k) => USE_VALUES.find(([v]) => v === k)![1])],
    facets: { banner: [a.banner ? 'yes' : 'no'], use: usesOf(`${a.basic} ${a.strong}`), status: [cardStatus(a.id)] },
    nums: {},
    text: [a.name, a.banner ? 'banner' : '', a.basic, a.strong].join(' '),
    status: cardStatus(a.id),
    thumb: () => wide(cardArt(a.id)),
    detail: () => cardDetail(a.id, 'artifact', null, a.name, a.basic, a.strong,
      a.banner ? section('Banners', para('A banner is given to one of your Units and stays with it, giving its basic effect for as long as it is there. Its strong effect throws it away.')) : ''),
  }));
}

/** The cards every hero starts with, and each hero's own replacements. */
function basicEntries(): Entry[] {
  const owner: Record<string, { hero: string; replaces: string }> = {};
  for (const [hero, swaps] of Object.entries(HERO_CARDS)) for (const [from, to] of swaps) owner[to] = { hero, replaces: from };
  const basics = Object.values(CARDS).filter((c: CardDef) => (c.type ?? 'basic') === 'basic' && c.id !== 'wound');
  return basics.map((c): Entry => {
    const basic = effectText(c.basic);
    const strong = effectText(c.strong);
    const own = owner[c.id];
    return {
      key: `basic:${c.id}`, cat: 'basic', id: c.id, name: c.name,
      sub: own ? `${own.hero}'s own card · replaces ${CARDS[own.replaces].name}` : `${cap(c.color ?? '')} Basic Action`,
      tags: usesOf(`${basic} ${strong}`).slice(0, 3).map((k) => USE_VALUES.find(([v]) => v === k)![1]),
      facets: { color: c.color ? [c.color] : [], hero: [own ? own.hero : 'everyone'], use: usesOf(`${basic} ${strong}`) },
      nums: { color: COLOR_RANK[c.color ?? 'white'] ?? 9 },
      text: [c.name, c.color ?? '', basic, strong, own ? `${own.hero} hero` : 'starting deck'].join(' '),
      status: cardStatus(c.id),
      thumb: () => wide(cardArt(c.id)),
      detail: () => `<div class="enc-hero">${cardFace(c.id, { cls: 'big', terms: true })}</div>
        ${section('Card text', `${defn('Basic', `${basic} (free)`)}${defn('Strong', `${strong} (pay one ${c.color} mana)`)}`)}
        ${section('Who has it', own
          ? `${para(`Only ${own.hero} starts with it, in place of ${CARDS[own.replaces].name}.`)}<p class="enc-links">${link(`basic:${own.replaces}`, esc(CARDS[own.replaces].name))}${link(`skills?hero=${own.hero}`, `${esc(own.hero)}'s Skills`)}</p>`
          : para('Part of every hero\'s starting deck of sixteen cards, unless the hero has a card of their own in its place.'))}`,
    };
  });
}

// ---------------------------------------------------------------- skills, tactics

/** A hero's own colour, where no seat is known (the Midjourney set's colours). */
export const HERO_TINT: Record<string, string> = HERO_HUE;
export const FREQ_LABEL = { turn: 'Once a turn', round: 'Once a Round', passive: 'Always on' } as const;

function skillEntries(): Entry[] {
  return SKILLS.map((s): Entry => ({
    key: `skills:${s.id}`, cat: 'skills', id: s.id, name: s.name,
    sub: `${s.hero} · ${FREQ_LABEL[s.frequency]}${s.interactive ? ' · affects others' : ''}`,
    tags: usesOf(s.effect).slice(0, 2).map((k) => USE_VALUES.find(([v]) => v === k)![1]),
    facets: { hero: [s.hero], freq: [s.frequency], use: usesOf(s.effect), status: [SKILL_EFFECTS[s.id] ? 'in' : 'out'] },
    nums: { hero: HEROES.indexOf(s.hero) },
    text: [s.name, s.hero, s.effect, FREQ_LABEL[s.frequency]].join(' '),
    status: SKILL_EFFECTS[s.id] ? 'in' : 'out',
    thumb: () => (skillPicture(s.id) ? pictureSvg(skillPicture(s.id)!, 50, 50, 'skillart') : heroPortrait(s.hero, HERO_TINT[s.hero] ?? '#888', 50)),
    detail: (links = true) => `<div class="enc-hero">${skillPicture(s.id) ? pictureSvg(skillPicture(s.id)!, 170, 170, 'skillart') : ''}${heroPortrait(s.hero, HERO_TINT[s.hero] ?? '#888', 110)}</div>${statusNote(SKILL_EFFECTS[s.id] ? 'in' : 'out')}
      ${section('Effect', para(s.effect))}
      ${section('Use', para(`${FREQ_LABEL[s.frequency]}.${s.interactive ? ' It also affects the other players.' : ''} ${GLOSSARY.skill.text}`))}
      ${links ? section('Hero', `<p class="enc-links">${link(`skills?hero=${s.hero}`, `All of ${esc(s.hero)}'s Skills`)}</p>`) : ''}`,
  }));
}

function tacticEntries(): Entry[] {
  return (['day', 'night'] as const).flatMap((time) => TACTICS[time].map((t): Entry => ({
    key: `tactics:${time}-${t.number}`, cat: 'tactics', id: `${time}-${t.number}`, name: t.name,
    sub: `${cap(time)} tactic ${t.number}`,
    tags: [],
    facets: { time: [time] },
    nums: { number: t.number + (time === 'night' ? 10 : 0) },
    text: [t.name, time, t.effect].join(' '),
    status: t.implemented ? 'in' : 'out',
    thumb: () => `<span class="enc-tactic ${time}"><i>${time === 'day' ? '☀' : '☾'}</i>${t.number}</span>`,
    detail: () => `<div class="enc-hero">${tacticPicture(t.name) ? pictureSvg(tacticPicture(t.name)!, 300, 170, 'scene') : ''}<span class="enc-tactic big ${time}"><i>${time === 'day' ? '☀' : '☾'}</i>${t.number}</span></div>
      ${section('Effect', para(t.effect))}
      ${section('Tactics', para(`${GLOSSARY.tactic.text} Number ${t.number} goes ${t.number === 1 ? 'first' : `after anyone with a lower number`}.`))}`,
  })));
}

// ---------------------------------------------------------------- categories

const STATUS_FACET: FacetDef = { key: 'status', label: 'In the game', values: [['in', 'Playable'], ['partial', 'Partly'], ['out', 'Not yet']] };
const USE_FACET: FacetDef = { key: 'use', label: 'Gives', values: USE_VALUES };
const COLOR_FACET: FacetDef = { key: 'color', label: 'Colour', values: COLORS };

export const CATS: CatDef[] = [
  {
    id: 'monsters', label: 'Monsters', one: 'Monster', blurb: 'Every enemy token: orcs, Draconum, garrisons and the creatures underground.',
    facets: [
      { key: 'group', label: 'Token', values: GROUP_ORDER.map((g) => [g, `${cap(GROUP_TOKEN[g])} · ${GROUP_LABEL[g]}`]) },
      { key: 'ability', label: 'Ability', values: [['fortified', 'Fortified'], ['swift', 'Swift'], ['brutal', 'Brutal'], ['poison', 'Poison'], ['paralyze', 'Paralyze'], ['summon', 'Summons']] },
      { key: 'element', label: 'Attack', values: [['physical', 'Physical'], ['fire', 'Fire'], ['ice', 'Ice'], ['coldFire', 'Cold Fire'], ['summon', 'Summons']] },
      { key: 'resist', label: 'Resists', values: [['physical', 'Physical'], ['fire', 'Fire'], ['ice', 'Ice'], ['none', 'Nothing']] },
    ],
    sorts: [{ key: 'group', label: 'Token colour', asc: true }, { key: 'name', label: 'Name', asc: true }, { key: 'armor', label: 'Armor' }, { key: 'attack', label: 'Attack' }, { key: 'fame', label: 'Fame' }],
  },
  {
    id: 'sites', label: 'Sites', one: 'Site', blurb: 'The places on the map: what each one offers and who guards it.',
    facets: [
      { key: 'kind', label: 'Kind', values: Object.entries(SITE_KIND_LABEL) },
      { key: 'reward', label: 'Offers', values: REWARD_LABEL },
      { key: 'defended', label: 'Guarded', values: [['yes', 'By enemies'], ['no', 'Unguarded']] },
    ],
    sorts: [{ key: 'order', label: 'Kind', asc: true }, { key: 'name', label: 'Name', asc: true }],
  },
  {
    id: 'units', label: 'Units', one: 'Unit', blurb: 'Followers to recruit with Influence, from village peasants to Altem Guardians.',
    facets: [
      { key: 'kind', label: 'Kind', values: [['regular', 'Regular'], ['elite', 'Elite']] },
      { key: 'level', label: 'Level', values: [['1', 'I'], ['2', 'II'], ['3', 'III'], ['4', 'IV']] },
      { key: 'site', label: 'Recruited at', values: (['village', 'monastery', 'keep', 'mageTower', 'city'] as Site[]).map((s) => [s, SITE_NAME(s)]) },
      USE_FACET,
      { key: 'resist', label: 'Resists', values: [['physical', 'Physical'], ['fire', 'Fire'], ['ice', 'Ice'], ['none', 'Nothing']] },
    ],
    sorts: [{ key: 'level', label: 'Level', asc: true }, { key: 'name', label: 'Name', asc: true }, { key: 'cost', label: 'Cost' }, { key: 'armor', label: 'Armor' }],
  },
  {
    id: 'advanced', label: 'Advanced Actions', one: 'Advanced Action', blurb: 'The stronger Action cards gained as heroes level up.',
    facets: [COLOR_FACET, USE_FACET, STATUS_FACET],
    sorts: [{ key: 'color', label: 'Colour', asc: true }, { key: 'name', label: 'Name', asc: true }],
  },
  {
    id: 'spells', label: 'Spells', one: 'Spell', blurb: 'Mana-hungry cards with a day name and a night name.',
    facets: [COLOR_FACET, USE_FACET, STATUS_FACET],
    sorts: [{ key: 'color', label: 'Colour', asc: true }, { key: 'name', label: 'Name', asc: true }],
  },
  {
    id: 'artifacts', label: 'Artifacts', one: 'Artifact', blurb: 'Treasures: free to play, and thrown away for their strong effect.',
    facets: [{ key: 'banner', label: 'Kind', values: [['yes', 'Banners'], ['no', 'Other']] }, USE_FACET, STATUS_FACET],
    sorts: [{ key: 'default', label: 'Card order', asc: true }, { key: 'name', label: 'Name', asc: true }],
  },
  {
    id: 'skills', label: 'Skills', one: 'Skill', blurb: 'Each hero\'s own abilities, gained at even levels.',
    facets: [
      { key: 'hero', label: 'Hero', values: HEROES.map((h) => [h, h]) },
      { key: 'freq', label: 'Use', values: [['turn', 'Once a turn'], ['round', 'Once a Round'], ['passive', 'Always on']] },
      USE_FACET,
      { key: 'status', label: 'In the game', values: [['in', 'Playable'], ['out', 'Not yet']] },
    ],
    sorts: [{ key: 'hero', label: 'Hero', asc: true }, { key: 'name', label: 'Name', asc: true }],
  },
  {
    id: 'basic', label: 'Basic Actions', one: 'Basic Action', blurb: 'The starting cards, and each hero\'s own versions of them.',
    facets: [COLOR_FACET, { key: 'hero', label: 'Belongs to', values: [['everyone', 'Every hero'], ...HEROES.map((h): [string, string] => [h, h])] }, USE_FACET],
    sorts: [{ key: 'color', label: 'Colour', asc: true }, { key: 'name', label: 'Name', asc: true }],
  },
  {
    id: 'tactics', label: 'Tactics', one: 'Tactic', blurb: 'Chosen each Round: they set the turn order and give a small edge.',
    facets: [{ key: 'time', label: 'Round', values: [['day', 'Day'], ['night', 'Night']] }],
    sorts: [{ key: 'number', label: 'Number', asc: true }, { key: 'name', label: 'Name', asc: true }],
  },
  {
    id: 'terrain', label: 'Terrain', one: 'Terrain', blurb: 'What each kind of ground costs to cross, by day and by night.',
    facets: [{ key: 'pass', label: 'Can be entered', values: [['yes', 'Yes'], ['no', 'No']] }, { key: 'night', label: 'At night', values: [['cheaper', 'Cheaper'], ['dearer', 'Dearer'], ['same', 'The same']] }],
    sorts: [{ key: 'order', label: 'Kind', asc: true }, { key: 'name', label: 'Name', asc: true }, { key: 'day', label: 'Move by day', asc: true }, { key: 'nightCost', label: 'Move at night', asc: true }],
  },
];

export const CAT: Record<Cat, CatDef> = Object.fromEntries(CATS.map((c) => [c.id, c])) as Record<Cat, CatDef>;

let built: Entry[] | null = null;
/** Every entry, in category order and, within each, in the order of the game's own lists. */
export function entries(): Entry[] {
  built ??= [
    ...monsterEntries(), ...siteEntries(), ...unitEntries(), ...advancedEntries(), ...spellEntries(), ...artifactEntries(),
    ...skillEntries(), ...basicEntries(), ...tacticEntries(), ...terrainEntries(),
  ].map((e, i) => ({ ...e, nums: { ...e.nums, default: i } }));
  return built;
}

/** Entries of other kinds with the very same name (the Ice Golems enemy and the Ice Golems Unit). */
export function namesakes(e: Entry): Entry[] {
  return entries().filter((x) => x.key !== e.key && x.name.toLowerCase() === e.name.toLowerCase());
}

// ---------------------------------------------------------------- searching

const norm = (s: string): string => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Every word of the query must appear somewhere in the entry. */
export function matches(e: Entry, query: string): boolean {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = norm([e.name, e.aka ?? '', e.sub, e.tags.join(' '), e.text, CAT[e.cat].one].join(' '));
  return words.every((w) => hay.includes(w));
}

/** How well the name answers the query: 0 a name that starts with it, 1 a name that holds it, 2 only the text. */
export function rank(e: Entry, query: string): number {
  const q = norm(query.trim());
  if (!q) return 0;
  const names = [norm(e.name), norm(e.aka ?? '')];
  if (names.some((n) => n.startsWith(q))) return 0;
  if (names.some((n) => n.includes(q))) return 1;
  return 2;
}
