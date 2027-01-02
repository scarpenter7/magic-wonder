import type { Effect } from '../engine/types';
import { CARDS, ENEMY, SKILL, UNIT, UNITS, UNIT_ABILITIES, type PlayerUnit } from '../engine';
import { attackIcon, crystalSvg, effectIcon, enemyToken, iconSvg, inlineSvg, shieldMark } from './art';
import { cardArt, unitArt } from './cardart';
import { bandSvg, extraOf, pictureSvg, skillPicture, wholeOf, wholeSvg } from './painted';
import { GLOSSARY, GROUP_INFO, kw } from './glossary';
import { tip } from './tooltip';
import { artSet } from './theme';
import { unitLine } from './phrase';
import { bannerText, cap, effectText, esc } from './text';

/** The faces of cards and tokens: what a card looks like in the hand, in an offer and in a tooltip. */

const TYPE_NAME: Record<string, string> = { basic: 'Basic Action', advanced: 'Advanced Action', spell: 'Spell', artifact: 'Artifact', wound: 'Wound' };
const ROMAN = ['', 'I', 'II', 'III', 'IV'];
const ELEMENT_NAME = { physical: '', fire: 'Fire ', ice: 'Ice ', coldFire: 'Cold Fire ' } as const;

export interface FaceOptions {
  /** Extra classes: `mini` for offers, `big` for tooltips. */
  cls?: string;
  /** Extra attributes, already formatted. */
  attrs?: string;
  /** Mark the game's terms in the text so each can be pointed at (tooltips only). */
  terms?: boolean;
  /** More to put inside the face, over the card: the hand's click areas. */
  extra?: string;
  /** A price or other note shown in a corner badge. */
  badge?: string;
}

/** An Action, Spell, Artifact or Wound card. */
export function cardFace(id: string, o: FaceOptions = {}): string {
  const def = CARDS[id];
  const say = o.terms ? kw : esc;
  const type = def.type ?? 'basic';
  // The symbol of what the card does, in the corner of its painting as on the board game's cards (shown where the set dresses its cards).
  const mark = id === 'wound' ? '' : `<span class="cicon">${cornerMarks(def.basic).join('')}</span>`;
  const head = `<div class="cart">${cardArt(id)}${mark}${o.badge ? `<span class="badge cost">${esc(o.badge)}</span>` : ''}</div><div class="cname">${esc(def.name)}</div>`;
  if (id === 'wound') {
    return `<div class="face k-wound t-wound ${o.cls ?? ''}" ${o.attrs ?? ''}>${head}<div class="cfx"><div class="fx"><span class="pay">${iconSvg('wound', 16)}</span>${say('Does nothing. It fills a place in your hand until it is healed or rested away.')}</div></div><div class="ctype">Wound</div>${o.extra ?? ''}</div>`;
  }
  // Every card says each effect in full, whatever its size (Sam, 2026-12-06: "the card text should say everything on
  // the card itself"). Where the words do not fit a small card they end in "…" and pointing at the card opens the
  // whole text over it (cardcut.ts); a large card grows to hold them. The short forms of G9 are no longer shown.
  const brief = false;
  const gem = def.color ? crystalSvg(def.color, 13) : '';
  // A spell needs a crystal of its colour for its basic effect too: an emblem above it (Sam).
  const basicCost = '';
  // Drawn as one of the strong effect's emblems, so it is the same size and its crystal sits inside the rim (G74).
  const topRule = type === 'spell' ? `<div class="rule top"><span class="emb"><span class="pay">${gem}</span></span></div>` : '';
  // A spell's strong effect needs its colour and black mana: two emblems, the black one in dark purple.
  const strongCost = type === 'artifact' ? '<span class="pay word">Throw away</span>' : type === 'spell'
    ? `<span class="emb"><span class="pay">${gem}</span></span><span class="emb night"><span class="pay">${crystalSvg('black', 13)}</span></span>` : `<span class="pay">${gem}</span>`;
  return `<div class="face k-${def.color ?? 'none'} t-${type} ${o.cls ?? ''}" ${o.attrs ?? ''}>${head}
    <div class="cfx">${topRule}<div class="fx basic">${basicCost}${say(effectText(def.basic, brief))}</div><div class="rule${type === 'spell' ? ' two' : type === 'artifact' ? ' word' : ''}">${strongCost}</div><div class="fx strong">${say(effectText(def.strong, brief))}</div></div>
    <div class="ctype">${TYPE_NAME[type]}</div>${o.extra ?? ''}</div>`;
}

const SITE_NAME: Record<string, string> = { village: 'Village', monastery: 'Monastery', keep: 'Keep', mageTower: 'Mage tower', city: 'City' };

/** What is added to a Unit's Attacks and Blocks as things stand, and where it comes from. */
export interface UnitBoost { n: number; why: string }
/** Where the added value goes in an ability's line, until the line's terms have been marked. */
const BOOST_HERE = '\u27E6+\u27E7';
/** A Unit card: picture with cost, level and Armor, then one line per ability. */
/**
 * A Unit's card. A spent Unit of a hero whose set paints that hero's Shield carries the Shield over the middle of its
 * card, standing for the command token (G66), in place of the "Spent" flag.
 */
export function unitFace(id: string, o: FaceOptions & { unit?: PlayerUnit; owner?: { hero: string; color: string }; boost?: UnitBoost } = {}): string {
  const def = UNIT[id];
  const text = UNITS.find((u) => u.id === id)!.abilities;
  // What is added to its Attacks and Blocks now (Into the Heat; Sam, 2026-12-07) is written after their value:
  // "Attack 2 +2". The first value of the line carries it; a line with no Attack or Block is left as it is.
  const boost = o.boost?.n ? o.boost : null;
  const plus = boost ? `<b class="boost${boost.n < 0 ? ' less' : ''}" ${tip(`<b class="ttitle">${boost.n > 0 ? '+' : '−'}${Math.abs(boost.n)} to its Attacks and Blocks</b><div class="tline">${kw(boost.why)}</div>`)}>${boost.n > 0 ? '+' : '−'}${Math.abs(boost.n)}</b>` : '';
  const abilities = text.map((line, i) => {
    const ability = UNIT_ABILITIES[id]?.length === text.length ? UNIT_ABILITIES[id][i] : undefined;
    const mana = ability?.mana ?? (ability?.black ? 'black' as const : undefined);
    const marked = boost ? line.replace(/((?:Attack|Block) \d+)/, `$1 ${BOOST_HERE}`) : line;
    const html = unitLine(marked, o.terms, o.cls?.includes('big') ? 16 : 12);
    return `<div class="fx${mana ? ` paid w-${mana}` : ''}${html.includes(BOOST_HERE) ? ' boosted' : ''}">${html.replace(BOOST_HERE, plus)}</div>`;
  }).join('');
  // Where it is recruited: the set's painted place icons (G71), else the drawn site marks.
  const sites = def.recruitAt.map((s) => extraOf(`icon-site-${s}`) ? pictureSvg(extraOf(`icon-site-${s}`)!, 18, 18, 'picon siteicon')
    : `<svg class="art" width="15" height="15" viewBox="-24 -24 48 48"><use href="#s-${s}" x="-24" y="-24" width="48" height="48"/></svg>`).join('');
  const u = o.unit;
  // A spent Unit carries its hero's Shield; a wounded one the set's painted Wound mark, once for each Wound (G66):
  // no words on the card, the help on pointing says what each means. Both together when it is spent and wounded.
  const spentMark = u?.spent && o.owner && extraOf(`shield-${o.owner.hero}`) ? `<span class="spentshield" data-kw="command">${inlineSvg(shieldMark(o.owner.color, 10, o.owner.hero), 64, 28)}</span>` : '';
  const woundMark = u?.wounds && extraOf('icon-wound') ? `<span class="woundmark" data-kw="wound">${iconSvg('wound', 40).repeat(Math.min(2, u.wounds))}</span>` : '';
  const shield = spentMark || woundMark ? `<span class="unitmarks">${spentMark}${woundMark}</span>` : '';
  const state = u ? `${u.wounds && !woundMark ? `<span class="flag hurt">Wounded${u.wounds > 1 ? ' ×2' : ''}</span>` : ''}${u.spent && !spentMark ? '<span class="flag">Spent</span>' : ''}${u.banner ? '<span class="flag">⚑ Banner</span>' : ''}${u.bonded ? '<span class="flag">Bonds</span>' : ''}` : '';
  const resist = def.resistances.length ? ` · resists ${def.resistances.join(', ')}` : '';
  // The painted set says Armor with a plain shield and its number, and each resistance with its own mark, each
  // explained on pointing (G70); the cost, level and where it is recruited are explained too.
  const plain = !!artSet();
  const where = def.recruitAt.map((s) => SITE_NAME[s].toLowerCase());
  const whereText = where.length > 1 ? `${where.slice(0, -1).join(', ')} or ${where[where.length - 1]}` : where[0];
  const costTip = tip(`<b class="ttitle">Cost ${def.cost}</b><div class="tline">${kw(`Recruiting costs ${def.cost} Influence.`)}</div>`);
  const lvlTip = tip(`<b class="ttitle">Level ${ROMAN[def.level]}</b><div class="tline">${kw(`A level ${ROMAN[def.level]} Unit. Some effects, and the Unit offer after the first Rounds, go by level.`)}</div>`);
  const sitesTip = tip(`<b class="ttitle">Where to recruit</b><div class="tline">${kw(`Recruited at a ${whereText}.`)}</div>`);
  // (Parity, 2026-12-06: the hand-drawn card explains its Armor and shows what the Unit resists too, as the painted one does.)
  const armorTip = tip(`<b class="ttitle">Armor ${def.armor}</b><div class="tline">${kw(`Damage it can take before it is wounded: a blow of ${def.armor} or more wounds it, and a wounded Unit that takes another is destroyed.`)}</div>`);
  const armor = plain
    ? `<span class="badge uarm" ${armorTip}>${extraOf('icon-armor') ? pictureSvg(extraOf('icon-armor')!, 30, 30, 'picon') : '<svg viewBox="-11 -12 22 26" aria-hidden="true"><defs><linearGradient id="uarm-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7b2bf"/><stop offset="1" stop-color="#3f4954"/></linearGradient></defs><path d="M-9.5-10.5H9.5V1Q9.5 9.5 0 13.5Q-9.5 9.5-9.5 1Z" fill="url(#uarm-g)" stroke="#1b1410" stroke-width="1.5" stroke-linejoin="round"/></svg>'}<i>${def.armor}</i></span>`
    : `<span class="badge arm" ${armorTip}>${iconSvg('armor', 22, '#dfe6ee')}<i>${def.armor}</i></span>`;
  const resMarks = def.resistances.length ? `<span class="resrow">${def.resistances.map((r) => `<span class="resmark r-${r}" ${tip(`<b class="ttitle">Resists ${cap(r)}</b><div class="tline">${kw(r === 'physical' ? 'Ordinary (physical) attacks against it count for half.' : `${cap(r)} attacks against it count for half.`)}</div>`)}>${resistMark(r)}</span>`).join('')}</span>` : '';
  return `<div class="face ucard ${def.elite ? 'elite' : 'regular'}${u?.spent ? ' spent' : ''}${spentMark ? ' shielded' : ''}${woundMark ? ' woundmarked' : ''}${u?.wounds ? ' hurt' : ''} ${o.cls ?? ''}" ${o.attrs ?? ''}>
    <div class="cart">${unitArt(id)}${unitCost(def.cost, costTip)}${unitLevel(ROMAN[def.level], lvlTip)}${plain ? '' : `${armor}${resMarks}`}<span class="sites" ${sitesTip}>${sites}</span>${state}</div>${plain ? `<div class="ustatline"><span class="ustats">${resMarks}${armor}</span></div>` : ''}${shield}
    <div class="cname">${esc(def.name)}</div><div class="cfx">${abilities}</div>
    <div class="ctype">${def.elite ? 'Elite' : 'Regular'} Unit${o.cls?.includes('big') ? esc(resist) : ''}</div></div>`;
}

/** A resistance's mark: the set's painted icon where it has one (G62), else a small drawn one. */
function resistMark(r: string): string {
  const painted = artSet()?.extra?.[`icon-resist-${r}`];
  if (painted) return iconSvg(`resist-${r}`, 16);
  if (r === 'fire') return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 2c1.2 4.2 6.5 6.3 6.5 12.2a6.5 6.5 0 0 1-13 0c0-3.2 2-5.3 3.2-7.4.2 3 1.3 4.3 3.1 4.3.1-3.2-1.1-6 .2-9.1z" fill="#ff8a2a" stroke="#4a1a00" stroke-width="1"/></svg>';
  if (r === 'ice') return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" stroke="#bfeaff" stroke-width="2.2" stroke-linecap="round"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2.5L15 4M9 20l3-2.5 3 2.5"/></svg>';
  return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" stroke-linecap="round"><path d="M5 19 17.5 6.5" stroke="#e3e8ee" stroke-width="2.6"/><path d="M14.5 3.5l6 6M3.5 15.5l5 5" stroke="#b9a27a" stroke-width="2.4"/></svg>';
}

/** What a Unit tooltip adds below the card. */
export function unitNotes(id: string, unit?: PlayerUnit): string {
  const def = UNIT[id];
  const lines = [
    `Level ${ROMAN[def.level]} · costs ${def.cost} Influence · Armor ${def.armor}`,
    `Recruited at: ${def.recruitAt.map((s) => SITE_NAME[s]).join(', ')}`,
    ...(def.resistances.length ? [`Resists ${def.resistances.join(' and ')} attacks`] : []),
    ...(/\bpay\b[^.;]* mana/i.test(def.abilities.join('. ')) ? ['Mana it asks for is paid with a Source die, a mana token or a crystal.'] : []),
    ...(unit ? [unit.spent ? 'Spent until the next Round.' : 'Ready: can use one ability this Round.', ...(unit.wounds ? ['Wounded: cannot act until healed.'] : [])] : []),
    ...(unit?.banner ? [`Carries the ${CARDS[unit.banner].name}: ${bannerText(unit.banner)}.${unit.bannerUsed ? ' Used this Round.' : ''}`] : []),
    ...(unit?.bonded ? ['Bound by Bonds of Loyalty: it cannot be disbanded, and follows the hero where Units normally cannot go.'] : []),
  ];
  return `<div class="tipnote">${lines.map((t) => kw(t)).join('<br>')}</div>`;
}

/** The painted icon for each trait an enemy can have (G62, G81): abilities, resistances and attack kinds. */
const TRAIT_ICON: Record<string, string> = {
  fortified: 'fortified', walls: 'fortified', swift: 'swift', brutal: 'brutal', poison: 'poison', paralyze: 'paralyze', summon: 'summon', cumbersome: 'cumbersome',
  'resist-physical': 'resist-physical', 'resist-fire': 'resist-fire', 'resist-ice': 'resist-ice',
  'attack-physical': 'attack', 'attack-fire': 'fire', 'attack-ice': 'ice', 'attack-coldFire': 'coldfire',
};
const TRAIT_TERM: Record<string, string> = { walls: 'fortified', 'resist-physical': 'resistance', 'resist-fire': 'resistance', 'resist-ice': 'resistance', 'attack-physical': 'attack', 'attack-fire': 'fire', 'attack-ice': 'ice', 'attack-coldFire': 'coldFire' };

/**
 * An enemy's traits as a row of icons, each with its name and its help on pointing (G81): its attack's kind, its
 * abilities and its resistances. Where the set paints no icon for a trait, the trait is its word alone.
 */
/** An enemy's traits, each with its help word and its icon and name as a little picture with words. */
type Traits = { attack?: string | null; abilities: string[]; resists: string[]; site?: string };
/** The words for a site's fortification (G105): by which place, and whether it doubles the enemy's own. */
const SITE_WORD: Record<string, string> = { keep: 'keep', mageTower: 'mage tower', city: 'city' };
function traitItems(o: Traits, size: number): { term: string; html: string; painted: boolean; rule?: string }[] {
  // Defending a fortified site is fortified by its walls; fortified itself too, it is doubly fortified (G105).
  const walls = o.abilities.includes('walls');
  const twice = walls && o.abilities.includes('fortified');
  const keys = [
    ...(o.attack ? [`attack-${o.attack}`] : []),
    ...o.abilities.filter((a) => !(twice && a === 'walls')),
    ...o.resists.map((r) => `resist-${r}`),
  ];
  const label = (k: string) => k.startsWith('resist-') ? `Resists ${cap(k.slice(7))}` : k.startsWith('attack-') ? (k === 'attack-physical' ? 'Physical attack' : `${ELEMENT_NAME[k.slice(7) as keyof typeof ELEMENT_NAME].trim()} attack`) : k === 'walls' ? `Fortified (by the ${SITE_WORD[o.site ?? ''] ?? 'site'})` : k === 'fortified' && twice ? 'Doubly fortified' : k === 'summon' ? 'Summons' : cap(k);
  return keys.map((k) => {
    const name = TRAIT_ICON[k];
    const painted = name && extraOf(`icon-${name}`);
    const rule = k === 'walls' ? 'Only Siege attacks hit it in the Ranged & Siege phase.' : k === 'fortified' && twice ? `Fortified itself and behind the ${SITE_WORD[o.site ?? ''] ?? 'site'}'s walls: it cannot be attacked in the Ranged & Siege phase at all.` : undefined;
    return { term: TRAIT_TERM[k] ?? k, html: `${painted ? iconSvg(name, size) : ''}<span>${esc(label(k))}</span>`, painted: !!painted, rule };
  });
}
export function traitRow(o: Traits, size = 20): string {
  const items = traitItems(o, size).map((x) => `<span class="trait${x.painted ? '' : ' plain'}" data-kw="${x.term}">${x.html}</span>`).join('');
  return items ? `<div class="traitrow">${items}</div>` : '';
}

/**
 * An enemy's traits, one a line, each with its icon, its name and its rule spelled out (G101: readable at a glance on
 * the combat screen, with no pointing needed).
 */
export function traitList(o: Traits, size = 22): string {
  const items = traitItems(o, size).map((x) => `<div class="traititem" data-kw="${x.term}"><span class="traitname">${x.html}</span>${x.rule ? `<small>${kw(x.rule)}</small>` : GLOSSARY[x.term] ? `<small>${kw(GLOSSARY[x.term].text)}</small>` : ''}</div>`);
  return items.length ? `<div class="traitlist">${items.join('')}</div>` : '';
}

/** Everything about one enemy token, for tooltips. A live combat enemy shows its current numbers. */
/** An enemy's help. `site`: the fortified place it defends (G105), whose walls fortify it. */
export function enemyCard(id: string, live?: { armor: number; attack: { value: number; element: keyof typeof ELEMENT_NAME } | null; abilities: string[]; resists: string[] }, site?: string): string {
  const def = ENEMY[id];
  const attack = live ? live.attack : def.attack;
  const own = live ? live.abilities : def.abilities;
  const abilities = site && SITE_WORD[site] && !own.includes('walls') ? [...own, 'walls'] : own;
  const resists = live ? live.resists : def.resistances;
  // Where the set paints no trait icons (the hand-drawn set) there is no row of traits under the figures, so the
  // figures' own words are the help words (G128): Ice, Attack, Armor, Fame and each thing resisted open their help
  // when pointed at, like every other highlighted word. A painted set keeps its figures plain and its trait row.
  const drawn = !artSet();
  const word = (term: string, text: string): string => (drawn ? `<span class="kw" data-kw="${term}">${text}</span>` : text);
  const stat = (icon: string, label: string, value: string, pic = iconSvg(icon, 15)) => `<span class="stat">${pic}<b>${value}</b> ${word(icon, label)}</span>`;
  const element = attack && attack.element !== 'physical' ? word(attack.element, ELEMENT_NAME[attack.element].trim()) : '';
  const attackValue = attack ? `${element ? `${element} ` : ''}${attack.value}` : word('summon', 'Summons');
  const resisted = (r: string): string => (r === 'physical' ? word('resistance', 'Physical') : word(r, ELEMENT_NAME[r as keyof typeof ELEMENT_NAME]?.trim() || cap(r)));
  // A set with the enemy's whole picture shows it across the head of the panel, and the token is not needed.
  const whole = wholeOf(id);
  return `<div class="ecard">${whole ? wholeSvg(whole, 'enemyscene') : ''}<div class="ehead">${whole ? '' : `<svg class="art tokpic" width="54" height="54" viewBox="-11 -11 22 22">${enemyToken(id, 10, true, true)}</svg>`}<div><b class="ttitle">${esc(def.name)}</b><div class="tsub">${kw(GROUP_INFO[def.group])}</div></div></div>
    <div class="stats">${stat('attack', 'Attack', attackValue, attackIcon(attack?.element ?? null, 15))}${stat('armor', 'Armor', String(live ? live.armor : def.armor))}${stat('fame', 'Fame', String(def.fame))}</div>
    ${artSet() ? traitRow({ attack: attack?.element ?? null, abilities, resists, site }) : `${abilities.length ? `<div class="tline">Abilities: ${abilities.map((a) => (a === 'walls' ? kw(`Fortified by the ${SITE_WORD[site ?? ''] ?? 'site'}`) : kw(cap(a)))).join(', ')}</div>` : ''}
    ${resists.length ? `<div class="tline">${kw('Resists')}: ${resists.map(resisted).join(', ')}</div>` : ''}`}</div>`;
}

export function skillTip(id: string, flipped = false, note = '', band = 1.8, focus = 0.42): string {
  const def = SKILL[id];
  const when = id === 'norowas-bonds-of-loyalty' ? 'Always in effect' : def.frequency === 'turn' ? 'Once a turn' : def.frequency === 'round' ? 'Once a Round' : 'Flip to use';
  const painted = skillPicture(id);
  return `${painted ? bandSvg(painted, band, focus, 'skillscene') : ''}<b class="ttitle">${esc(def.name)}</b><div class="tsub">${esc(def.hero)}'s Skill · ${kw(when)}${flipped ? ' · used this Round' : ''}</div><div class="tline">${kw(def.effect)}</div>${note ? `<div class="tline">${kw(note)}</div>` : ''}`;
}


/** The marks in a card's corner: one for each kind of thing its basic effect can do (Determination: attack and block),
 * a gained crystal shown as that crystal's own gem. */
function cornerMarks(e: Effect): string[] {
  const options = e.kind === 'choice' ? e.options : [e];
  const marks = options.map((o) => (o.kind === 'gainCrystal' ? crystalSvg(o.color, 16) : iconSvg(effectIcon(o), 16)));
  return [...new Set(marks)].slice(0, 2);
}

/** A Unit's price in Influence: on the painted wax seal of Influence where the set has it, else a gold coin. */
const unitCost = (cost: number, tipAttr = ''): string => {
  const seal = extraOf('icon-influence');
  return seal ? `<span class="badge cost seal" ${tipAttr}>${pictureSvg(seal, 26, 26)}<i>${cost}</i></span>` : `<span class="badge cost" ${tipAttr}>${cost}</span>`;
};
/** A Unit's level, I to IV: on a painted pennant where the set has one, else a small plaque. */
const unitLevel = (roman: string, tipAttr = ''): string => {
  const pennant = extraOf('icon-rank');
  return pennant ? `<span class="badge lvl pennant" ${tipAttr}>${pictureSvg(pennant, 28, 44)}<i>${roman}</i></span>` : `<span class="badge lvl" ${tipAttr}>${roman}</span>`;
};
