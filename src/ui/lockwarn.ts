/**
 * A warning before anything that cannot be undone (Sam, 2026-12-30: "provide a warning panel as soon as you click any
 * option that cannot be undone. Allow the player to disable that warning in the future"). It comes before anything has
 * happened, and says what the click would turn up, draw or roll, as far as the game may tell beforehand: never what is
 * still hidden. It is on screen only: the click then does what it always did.
 *
 * Here is what it says and whether it is wanted at all; main.ts says which clicks ask, and what they go on to do.
 */
import { CARDS, ENEMY, currentPlayerId, nextTileKind, type Action, type GameState, type Hex, type Op } from '../engine';
import { LOCK } from './choices';
import { SITE_INFO, kw } from './glossary';
import { iconText } from './phrase';
import { cap, esc } from './text';
import { dieRisk, explained, woundCount, type WoundWarning } from './woundwarn';

const KEEP = 'mw-lockwarn';
let off = false;
/** Whether this player wants to be warned. It is read afresh each time, so that two tabs agree. */
export function lockWarnings(): boolean {
  try { return localStorage.getItem(KEEP) !== 'off'; } catch { return !off; }
}
export function setLockWarnings(on: boolean): void {
  off = !on;
  try { if (on) localStorage.removeItem(KEEP); else localStorage.setItem(KEEP, 'off'); } catch { /* for this visit only */ }
}

/** The padlock where the words beside it say what it means already, so that it needs no help of its own. */
const PLAIN_LOCK = LOCK.replace(' data-kw="noUndo"', '');
/** The switch, at the top of the screen in every kind of game. */
export const lockButton = (): string => {
  const on = lockWarnings();
  return `<button id="lockwarn" aria-pressed="${on}" title="${on ? 'You are warned before anything that cannot be undone. Click to stop the warnings.' : 'Click to be warned again before anything that cannot be undone.'}">${PLAIN_LOCK} Warnings: ${on ? 'on' : 'off'}</button>`;
};

const joined = (words: string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const many = (n: number, one: string, more = `${one}s`): string => (n === 1 ? `${/^[aeiou]/i.test(one) ? 'an' : 'a'} ${one}` : `${n} ${more}`);
const place = (h: Hex): string => (h.site === 'city' && h.color ? `the ${h.color} city` : `the ${SITE_INFO[h.site!].name.toLowerCase()}`);
/** What is there now and was not before, each as often as it was added. */
function added(now: string[], was: string[]): string[] {
  const left = [...was];
  return now.filter((id) => { const i = left.indexOf(id); if (i >= 0) left.splice(i, 1); return i < 0; });
}

const NONE = 'Your draw pile is empty, so no card is drawn';
/** What chance or the other heroes have to say in an effect. */
function opWords(o: Op, s: GameState): string {
  switch (o.op) {
    case 'rollWound': return dieRisk(1);
    case 'rollWounds': return dieRisk(o.n);
    case 'rollCrystals': return `${o.n === 1 ? 'A die is' : `${o.n} dice are`} rolled for crystals`;
    case 'dieCrystal': return `The ${s.source[o.index].color} die in the Source is rolled again`;
    case 'manaStorm': return 'The dice in the Source are rolled again';
    case 'meltdown': return 'Each other hero loses a crystal at random, or takes a Wound for having none';
    case 'mindRead': return `Each other hero gives up a ${o.color} card, or shows a hand without one`;
    case 'undiscardRandom': return `${o.n} cards from your discard pile are picked at random`;
    case 'draw': case 'woundDraw': return s.players[currentPlayerId(s)!].deck.length ? '' : NONE;
    case 'healingRitual': return o.to === null ? '' : `${s.players[o.to].name} gets a Wound`;
    default: return '';
  }
}

/** Entering a place, or attacking it: what waits there is turned up, or drawn now. */
function meets(h: Hex): string {
  if (h.site === 'ruins') return 'The token on the ruins is turned over: an altar, or enemies to fight at once';
  if (h.site === 'dungeon') return 'A brown monster is drawn, and you fight it at once, without your Units';
  if (h.site === 'tomb') return 'A Draconum is drawn, and you fight it at once, without your Units';
  if (!h.garrison) return h.site === 'spawningGrounds' ? 'Two brown monsters are drawn, and you fight them at once' : `An enemy is drawn to defend ${place(h)}, and the fight begins`;
  const hidden = h.garrison.filter((g) => !g.revealed).length;
  return `${h.garrison.length === 1 ? 'The enemy' : hidden < h.garrison.length ? 'The hidden enemies' : 'The enemies'} in ${place(h)} ${h.garrison.length === 1 ? 'is' : 'are'} turned up, and the fight begins`;
}

/**
 * What an action that cannot be undone brings to light, in words. `after` is only read for what the rules make certain
 * beforehand (how many cards are drawn, which places come into sight), never for what the cards, dice or tokens show.
 */
export function comes(before: GameState, a: Action, after: GameState): string[] {
  const pid = currentPlayerId(before)!;
  const p = before.players[pid];
  const q = after.players[pid];
  const out: string[] = [];
  const draws = (n: number): void => { if (n > 0) out.push(`You draw ${many(n, 'card')}`); };
  const next = currentPlayerId(after);
  switch (a.type) {
    case 'explore': out.push(`The next ${nextTileKind(before) === 'core' ? 'Core' : 'Countryside'} tile is turned over`); return out;
    case 'announceEndOfRound': out.push('Your turn ends at once', before.players.length > 1 ? 'Every other hero has one last turn, and then the Round ends' : 'The Round ends'); return out;
    case 'rethink': draws(Math.min(p.deck.length, a.handIndices.length)); out.push('What you put away is shuffled back into your draw pile'); return out;
    case 'meditate': out.push('The cards you put back are shuffled into your draw pile'); draws(a.handIndices.length); return out;
    case 'longNight': out.push('Your discard pile is shuffled, and up to 3 cards of it become your draw pile'); return out;
    case 'manaSearch': out.push(`${a.dice.length === 1 ? 'The die' : `The ${a.dice.length} dice`} you picked ${a.dice.length === 1 ? 'is' : 'are'} rolled again`); return out;
    case 'sparingPower': out.push(a.choice === 'stash' ? 'The top card of your draw pile is set aside' : `You take the ${p.tacticStore.length === 1 ? 'card' : `${p.tacticStore.length} cards`} set aside into your hand`); return out;
    case 'yield': out.push(`Everyone sees ${CARDS[p.hand[a.handIndex]].name}, and it goes to your discard pile`); return out;
    case 'mindSteal': out.push(a.index >= 0 ? 'The card moves into your hand' : 'You keep none of the cards given up'); return out;
    case 'plunder': if (p.deck.length) draws(p.deck.length - q.deck.length); else out.push(NONE); return out;
    case 'enterSite': out.push(meets(before.hexes[`${p.q},${p.r}`])); return out;
    case 'burnMonastery': out.push('A violet enemy is drawn to defend it, and you fight at once, without your Units'); return out;
    case 'buy':
      if (a.item === 'advancedAction' && a.index === -1) out.push('You get the top card of the Advanced Action deck, whatever it is');
      else if (a.item === 'artifact') out.push('You draw your Artifacts to choose from at the end of your turn');
      break;
    case 'move': {
      const h = before.hexes[`${a.q},${a.r}`];
      if (after.combat && !before.combat && h.garrison?.some((g) => !g.revealed)) out.push(meets(h));
      else if (after.combat?.enemies.some((e) => e.fromGarrison) && !h.garrison) out.push(meets(h));
      break;
    }
    case 'playCard': case 'useUnit': case 'useSkill': case 'again': out.push(...a.ops.map((o) => opWords(o, before)).filter(Boolean)); break;
    default:
  }
  // A Round's end deals everything anew: that is said, and not each thing dealt.
  if (after.round !== before.round || after.phase !== before.phase) {
    if (after.phase === 'gameOver') out.push('The game ends');
    else if (after.round !== before.round) out.push('A new Round begins: every deck is shuffled, and new cards and dice are dealt');
    else if (next !== null) out.push(next === pid ? 'The choice of tactics is over, and your first turn begins' : `The choice of tactics is over, and ${after.players[next].name} plays the first turn`);
    if (a.type === 'chooseTactic') draws(p.deck.length - q.deck.length);
    return out;
  }
  // Places that come into sight, or are turned up from afar.
  const here = `${q.q},${q.r}`;
  const seen = Object.entries(after.hexes).filter(([k, h]) => {
    const was = before.hexes[k];
    if (k === here && after.combat && !before.combat) return false;
    return was && ((h.garrison?.some((g) => g.revealed) && was.garrison?.some((g) => !g.revealed)) || (h.ruin?.revealed && was.ruin && !was.ruin.revealed));
  }).map(([, h]) => h);
  const holds = seen.filter((h) => h.site !== 'ruins').map(place);
  if (holds.length) out.push(`You see who defends ${joined([...new Set(holds)])}`);
  if (seen.some((h) => h.site === 'ruins')) out.push('You see what the ruins hold');
  // A Summoner calls a monster as the enemies' attacks begin.
  const calls = (after.combat?.enemies ?? []).filter((e, i) => e.summonedId && !before.combat?.enemies[i]?.summonedId);
  if (calls.length) out.push(`${cap(many(calls.length, 'brown monster'))} ${calls.length === 1 ? 'is' : 'are'} drawn at random to fight for the ${joined([...new Set(calls.map((e) => ENEMY[e.enemyId].name))])}`);
  // What the end of the turn, or of a fight, draws and rolls.
  if (q.crystalRolls?.seq !== p.crystalRolls?.seq && !out.some((x) => /for crystals$/.test(x))) out.push('Dice are rolled for your crystals');
  const skills = p.skillDeck.length - q.skillDeck.length;
  if (skills > 0) out.push(`${skills === 1 ? 'A Skill is' : `${skills} Skills are`} drawn for you to choose from`);
  const artifacts = before.decks.artifacts.length - after.decks.artifacts.length;
  if (artifacts > 0) out.push(`${artifacts === 1 ? 'An Artifact is' : `${artifacts} Artifacts are`} drawn`);
  for (const [which, one] of [['spells', 'Spell'], ['advanced', 'Advanced Action'], ['units', 'Unit']] as const) {
    const fresh = added(after.offers[which], before.offers[which]).length;
    if (fresh) out.push(`${fresh === 1 ? `The next ${one}` : `${fresh} new ${one}s`} in the offer ${fresh === 1 ? 'is' : 'are'} turned up`);
  }
  if (a.type === 'claim' && a.skill && q.skills.at(-1)?.chaos) out.push('A die is rolled for where its marker starts');
  if (q.hand.length > p.hand.length - 1) draws(p.deck.length - q.deck.length);
  if (next !== null && next !== pid) out.push(`It is ${after.players[next].name}'s ${after.phase === 'tactics' ? 'turn to choose a tactic' : 'turn'} then`);
  return out;
}

export interface LockWarning {
  /** What was clicked, in words. */
  what: string;
  /** What it brings to light, where it cannot be undone; null where it can. */
  brings: string[] | null;
  /** The Wounds it costs, where it costs any (woundwarn.ts), and what else would pay for it without. */
  wounds?: WoundWarning | null;
  safer?: string[];
  /** The picture of a Wound. */
  icon?: string;
}

/** The warning. Its last button does what was clicked; the other leaves everything as it was. */
export function lockWarnHtml(w: LockWarning): string {
  if (w.wounds) return woundWarnHtml(w, w.wounds);
  const brings = [...new Set(w.brings ?? [])];
  return `<div class="choices cardpanel lockwarn" data-lockwarn role="alertdialog" aria-modal="true" aria-label="This cannot be undone">
    <div class="phead2"><div><b>${PLAIN_LOCK} This cannot be undone</b><small>${iconText(w.what, true, 16)}</small></div></div>
    <ul class="ptips">${(brings.length ? brings : ['Something new comes to light']).map((x) => `<li>${kw(esc(cap(x)))}</li>`).join('')}</ul>
    <p class="lwnote">Undo will not take it back afterwards, nor the moves it needs.</p>
    <div class="pfoot"><label class="lwoff"><input type="checkbox" data-lockoff${lockWarnings() ? '' : ' checked'}> Don't warn me again<small>Turn it back on with Warnings, at the top of the screen</small></label><button class="primary go" data-lockback title="Nothing has been done (Esc)">Go back</button><button class="go" data-lockgo>Do it anyway</button></div></div>`;
}

/**
 * The warning before a Wound (Sam, 2026-12-30: "a warning on spending mana. This should not come as a surprise to the
 * player"). It cannot be switched off with the other. Where the click cannot be undone either, this one says both.
 */
function woundWarnHtml(w: LockWarning, hurt: WoundWarning): string {
  const title = hurt.n ? `This gives you ${woundCount(hurt.n)}` : 'This may give you a Wound';
  const list = (words: string[]): string => words.map((x) => `<li>${explained(cap(x))}</li>`).join('');
  const brings = w.brings && [...new Set(w.brings)].filter((x) => !hurt.why.includes(x));
  return `<div class="choices cardpanel lockwarn woundwarn" data-woundwarn${w.brings ? ' data-lockwarn' : ''} role="alertdialog" aria-modal="true" aria-label="${title}">
    <div class="phead2"><div><b>${w.icon ?? ''} ${title}</b><small>${iconText(w.what, true, 16)}</small></div></div>
    <ul class="ptips why">${list(hurt.why)}</ul>
    ${hurt.then.length ? `<ul class="ptips">${list(hurt.then)}</ul>` : ''}
    ${w.safer?.length ? `<p class="lwnote safer"><b>Without ${hurt.n > 1 ? 'all of them' : 'the Wound'}:</b> go back and pay with ${esc(w.safer.join(', or '))} instead.</p>` : ''}
    ${brings ? `<p class="lwnote"><b>${PLAIN_LOCK} It cannot be undone either.</b>${brings.length ? ` ${brings.map((x) => kw(esc(cap(x)))).join('. ')}.` : ''}</p>` : ''}
    <div class="pfoot"><button class="primary go" data-lockback title="Nothing has been done (Esc)">Go back</button><button class="go" data-lockgo>${hurt.n ? `Take the Wound${hurt.n > 1 ? 's' : ''}` : 'Do it anyway'}</button></div></div>`;
}
