import { BASIC_COLORS, type Action, type GameState } from '../engine';
import { attackIcon, crystalSvg, iconSvg, placeIcon } from './art';
import { extraOf, pictureSvg } from './painted';

/**
 * The small mark every button of the turn panel and the combat screen carries before its words (G123). A button is
 * marked by what it does: by its action where that says enough (move, explore, rest, end the turn), and otherwise by
 * its words (Attack, Block, a colour of mana, Healing). Where a set has painted the mark (`icon-<name>`) that picture
 * is used; where it has not, the drawn one of the same name (art.ts), so no button is ever left without.
 *
 * Marks with no painted picture yet, for Illustration (G124): endturn, endphase, undo, rest, announce, cancel, show,
 * hide, back, plunder, burn, choose.
 */
export const BUTTON_ICONS_TO_PAINT = ['endturn', 'endphase', 'undo', 'rest', 'announce', 'cancel', 'show', 'hide', 'back', 'plunder', 'burn', 'choose'] as const;

const SIZE = 16;
const wrap = (svg: string): string => (svg ? `<span class="bico" aria-hidden="true">${svg}</span>` : '');
const named = (name: string): string => wrap(iconSvg(name, SIZE));
const gem = (color: string): string => wrap(crystalSvg(color, SIZE));
const place = (site: string, otherwise: string): string => wrap(placeIcon(site, SIZE) || iconSvg(otherwise, SIZE));
/** The back of a deck (a Spell, an Advanced Action, an Artifact, a Unit), or a drawn mark where the set has no backs. */
const back = (deck: string, otherwise: string): string => {
  const key = extraOf(`back-${deck}`);
  return wrap(key ? pictureSvg(key, 11, 16, 'deckmark') : iconSvg(otherwise, SIZE));
};

/** The game the buttons belong to, for marks that depend on where the hero stands. */
let now: GameState | null = null;
export function setIconState(s: GameState | null): void { now = s; }

/** A button's mark from its name alone: "undo", "cancel", "rest". */
export const buttonIcon = (name: string): string => named(name);

const COLORS = [...BASIC_COLORS, 'gold', 'black'];

/** The mark for words alone: what the button gives or asks. Empty when the words say nothing a mark could show. */
function fromWords(text: string): string {
  const t = text.toLowerCase();
  const element = /cold[ -]?fire/.test(t) ? 'coldFire' : /\bfire\b/.test(t) ? 'fire' : /\bice\b/.test(t) ? 'ice' : null;
  if (/\bsiege\b/.test(t)) return named('siege');
  if (/\branged\b/.test(t)) return named('ranged');
  if (/\bblock/.test(t)) return named('block');
  if (/\battack/.test(t)) return wrap(attackIcon(element ?? 'physical', SIZE));
  if (/\bmove\b|\bmoves\b/.test(t)) return named('move');
  if (/\binfluence\b/.test(t)) return named('influence');
  if (/\bheal/.test(t)) return named('heal');
  const color = COLORS.find((c) => new RegExp(`\\b${c}\\b`).test(t));
  if (color && /crystal|token|mana|die|dice|source/.test(t)) return gem(color);
  if (/\bfame\b/.test(t)) return named('fame');
  if (/\breputation\b/.test(t)) return named('reputation');
  if (/\bwound/.test(t)) return named('wound');
  if (/\bdraw/.test(t)) return named('draw');
  if (/\bdiscard|throw away/.test(t)) return named('discardpile');
  if (color) return gem(color);
  if (/crystal|mana|token|\bdie\b|\bdice\b/.test(t)) return named('mana');
  if (element) return wrap(attackIcon(element, SIZE));
  if (/\bunit/.test(t)) return named('unit');
  return '';
}

/** The mark of a button that takes an action (or, for a branch, leads to several of one kind), given its words. */
export function actionIcon(text: string, a?: Action | null): string {
  const said = fromWords(text);
  if (!a) return said || named('special');
  switch (a.type) {
    case 'move': case 'wings': case 'agility': case 'cumber': return said || named('move');
    case 'explore': return named('map');
    case 'rest': case 'slowRecovery': return named('rest');
    case 'endTurn': case 'finishTurn': return named('endturn');
    case 'endPhase': case 'yield': return named('endphase');
    case 'announceEndOfRound': return named('announce');
    case 'enterSite': case 'challenge': {
      const p = now?.players.find((x) => x.id === (now ? now.turnOrder[now.turnIndex] : -1));
      const site = p && now ? now.hexes[`${p.q},${p.r}`]?.site : undefined;
      return a.type === 'enterSite' && site ? place(site, 'swords') : named('swords');
    }
    case 'forfeit': return named('endturn');
    case 'nextAttack': return named('wound');
    case 'rewardFirst': return said || named('choose');
    case 'takeBanner': return named('drawpile');
    case 'keepBanners': return named('unit');
    case 'burnMonastery': return named('burn');
    case 'plunder': return named('plunder');
    case 'parley': return named('influence');
    case 'shortBlock': return said || named('block');
    case 'recruit': return named('unit');
    case 'buy': return a.item === 'spell' ? back('spell', 'deck') : a.item === 'artifact' ? back('artifact', 'deck') : back('advanced', 'deck');
    case 'buyHealing': case 'healWound': case 'healUnit': return named('heal');
    case 'assignDamage': return named(a.to < 0 ? 'wound' : 'unit');
    case 'claim': return said || named(a.index < 0 ? 'cancel' : 'choose');
    case 'chooseTactic': return named(now?.time === 'night' ? 'night' : 'day');
    case 'rightMoment': case 'longNight': case 'sparingPower': return said || named(now?.time === 'night' ? 'night' : 'day');
    case 'chooseCrystal': return said || named('mana');
    case 'stealDie': case 'manaSearch': return said || named(extraOf('icon-die') ? 'die' : 'mana');
    case 'harvest': return said || named('mana');
    case 'prepare': return named('drawpile');
    case 'tidy': case 'meditate': return named('discardpile');
    case 'rethink': case 'mindSteal': return named('hand');
    case 'attack': return named('attack');
    case 'block': return said || named('block');
    case 'useUnit': return said || named('unit');
    default: return said || named('special');
  }
}
