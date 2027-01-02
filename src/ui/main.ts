import { AiHero } from '../ai/ai';
import { animationsOffBySystem, animationsOn, announce, canAnimate, capture, celebrate, play, setAnimations } from './animate';
import { tableCards } from './cardmotion';
import { artDefs, attackIcon, crystalSvg, dieSvg, effectIcon, enemyToken, hexArt, iconSvg, inlineSvg, manaColor, placeIcon, ruinToken, shieldMark, siteArt } from './art';
import { cardFace, enemyCard, skillTip, traitList, traitRow, unitFace, unitNotes, type UnitBoost } from './cards';
import { enemyBust, heroPiece, heroPortrait, heroStanding } from './figures';
import { GROUP_INFO, GROUP_NAME, REPUTATION_WORDS, SITE_INFO, TERRAIN_INFO, kw } from './glossary';
import { resetTiles, wholeTile, wireSkillTiles } from './skilltiles';
import { GuardWords, guardWords, rewardWords, ruinWords } from './ruins';
import { bandSvg, bookMark, coverSvg, wholeOf, wholeSvg, extraOf, fitted, fogPatch, groundRank, growthArt, pictureSvg, seamless, siteFillsSpace, skillPicture, softGround, tacticPicture } from './painted';
import { DEFAULT_THEME, THEMES, applyTheme, artSet, heroColor, heroColors, setTheme, theme } from './theme';
import { TUTORIAL, tutorialGame, type TutorialStep } from './tutorial';
import { SCORE_PARTS, guideSource } from './guide';
import { ELEMENT, REWARD_NAME, actionText, cap, effectText, endTurnWords, esc, logParts, logText, logWords, opText, payText } from './text';
import { hideTips, installTips, keepTip, refreshTip, reputationTrack, resetTips, setHeroHelp, showTip, tip } from './tooltip';
import './encyclopedia';
import { openHero } from './heroview';
import { applySizes, fitVictory, grips, onResize } from './resize';
import { actionIcon, buttonIcon, setIconState } from './acticons';
import { cityGuards, cityTrade } from './cityinfo';
import { payRank, preferTokens } from './payorder';
import { carriedNotes } from './carried';
import { NO_MORE_MOVE, noMoreMove, optionLists, partOnly, phaseWhy } from './options';
import { cardHelp, helpsPhase } from './phasehelp';
import { TITLES, cellHelp, columnHelp, scoreLines, type ScoreKey } from './scorehelp';
import { noRoom, noRoomHelp, noRoomNote } from './noroom';
import { TILE_NAMES, coreRules, tilesHelp, tilesLeft, type TileKind, type TileRules } from './tilesleft';
import { askSpot, ringOf, tileOffer } from './tileask';
import { barFill, enemyBar, settleBars, type EnemyBar } from './combatbars';
import { fightEnded, fightLines, fightView } from './fightreport';
import { APP_ICON } from './appicon';
import { fetchVictory, showVictory } from './victory';
import { sidewaysCard, sidewaysPlay, sidewaysWords } from './sideways';
import { readyKey, readySkills, type ReadySkill } from './readyskills';
import { applyTextScale, setTextScale, textMenu, textScale } from './textsize';
import { HERO_TINT } from './entries';
import { landHolds, layLand, pictureLand, readyLand, setLand, slideLand } from './landpic';
import { drawHexOver, hexCost, hexOver, restHexOver, setHexCost } from './hexover';
import { drawHeroLink, restHeroLink } from './herolink';
import { rectOf, stillMap } from './stills';
import { reachable, type Reach } from './reach';
import { tileWords, wayMark, wayWords, waysFor, type WayWords, type Ways } from './ways';
import { FAMILIES, LOCK, decisionPath, distinct, heldDice, openingPath, setView, treeView, type Family, type HeldDice, type Leaf } from './choices';
import { panelHtml, panelView, rowWords, type PanelView } from './panel';
import { dealsHere } from './reputation';
import { deed, headline, iconText, say as sayAll, skillLine } from './phrase';
import { sourceLeft } from './sourceleft';
import { dieUses, healUses, influenceUses, leftover, leftoverHtml, manaUses, moveUses } from './leftover';
import { Turns, pastTurns, rewindHtml, rewound, turnPlace, type PastTurn } from './rewind';
import { followWholeLog, linesAsTurns, moreEarly, noEarly, olderLines, openWholeLog, readEarly, type Early, type LogBlock, type LogLook } from './wholelog';
import { comes, lockButton, lockWarnHtml, lockWarnings, setLockWarnings, type LockWarning } from './lockwarn';
import { explained, manaRules, newRules, newsLine, safer, tollCount, tollNote, woundCount, woundNews, woundWarning } from './woundwarn';
import { flightWhy, flightWords, isFlight, isFreeRecruit } from './flight';
import { connect } from '../net/platform';
import { showCode, type Account } from '../net/account';
import { Saves, newSaveId, type SaveMeta } from './saves';
import { standingAt } from './standing';
import { actionHelp, type Help } from './actionhelp';
import { cutCards, wireCutCards } from './cardcut';
import { diff, patch, type Delta } from './delta';
import { skillEffectOf } from '../engine/state';
import { canon, type Entry, type GameInfo, type Net, type Seat } from '../net/protocol';
import { Session, type Hooks } from '../net/session';
import {
  BASIC_DECK, CARDS, SPELLS, CHAOS_WHEEL, ENEMY, Game, HEROES, bondsFree, commandFree, LEVEL_FAME, RUIN, SKILL, SKILL_EFFECTS, TACTICS, UNIT, commandTokens, createGame, currentPlayerId, deckFor, isNight, enemyAbilities, upgrade, takeUp,
  AUTO_SKILLS, BASIC_COLORS, unitAbilitiesOf, owesCard, passingThrough, summonerOf, withdrawal, applyAction, damagePreview, moveCost, diceAllowed, exploreCost, exploreSlots, tilesBeside, nextTileKind, legalActions, reputationModifier, levelStats, type EnemyGroup, enemyArmor, enemyAttack, enemyResists, unitResists, unitBonus, neighbors, scoreGame, shownDice, slotHexes, slotInWedge, enterCost,
  type PastLine, type Action, type Combat, type CombatEnemy, type GameState, type Hex, type Op, type TurnEntry, type Payment, type Player, type PlayerSetup, tollsOf,
} from '../engine';

// ---------------------------------------------------------------- session state

let game: Game | null = null;
let ais: Record<number, AiHero> = {};
let selectedCard: number | null = null;
/** Which half of the selected card is being decided; null for every way to play it. */
let selectedPart: 'basic' | 'strong' | null = null;
/** Which of the hero's piles of cards is laid open to look through. */
type Pile = 'draw' | 'discard' | 'deck' | 'unplayed';
let pile: Pile | null = null;
/** The pile that was open when the screen was last drawn, so that a newly opened one can be dealt out. */
let pileOpen: Pile | null = null;
/** The finished game whose ending has been celebrated, so a redraw does not celebrate it again. */
let celebrated: GameState | null = null;
/** The space whose panel was open when the screen was last drawn. */
let inspectOpen: string | null = null;
/** The card in hand whose Sideways menu is open. */
let sideMenu: number | null = null;
/** The card whose "how to pay" prompt is open (G61): clicking its Strong half asks which mana to spend. */
let payMenu: number | null = null;
/** Which half of the card the pay pop-up is for. */
let payMode: 'basic' | 'strong' = 'strong';
/**
 * The hand panel's tab (G67): the cards in hand, or a hero's Skills or Units, large. `tabHero` is whose Skills or Units
 * are shown (null: the hero whose hand is on screen); another hero's are to look at only.
 */
let handTab: 'hand' | 'skills' | 'units' = 'hand';
let tabHero: number | null = null;
/** When this changes (a turn begins, a choice of cards comes up), the panel goes back to the hand by itself. */
let tabNeed = '';
/** The tutorial step whose tab was last opened for it, so that it is opened once and the learner may leave it. */
let tutTab = -1;
/**
 * What each player has already seen in their own Skills and Units tabs (G82): Skills by id, Units as how many of each
 * kind (a hero may have two of one kind). While anything is not in here, its tab carries a New badge (Sam, 2026-12-04).
 */
interface Seen { skills: string[]; units: Record<string, number> }
let seen = new Map<number, Seen>();
/** The player's own tab that is open: what is in it counts as seen once they leave it. */
let looking: { pid: number; kind: 'skills' | 'units' } | null = null;
/** How many new were on each badge at the last drawing, so a badge that grows glows once. */
let badgeWas = new Map<string, number>();
/** G93: the Skills that would help right now, at this drawing, and the phase whose reminder the player waved away. */
let ready: ReadySkill[] = [];
let readyQuiet = '';
/** What is new for the hero whose hand is on screen, at this drawing. */
let fresh: { pid: number; skills: Set<string>; units: Set<number> } | null = null;
const unitCounts = (who: Player): Record<string, number> => { const n: Record<string, number> = {}; for (const u of who.units) n[u.id] = (n[u.id] ?? 0) + 1; return n; };
/** What is new for this player: Skill ids, and the places of their Units in `who.units`. The first sight of a hero sees all. */
function freshFor(who: Player): { skills: Set<string>; units: Set<number> } {
  let was = seen.get(who.id);
  if (!was) { was = { skills: who.skills.map((k) => k.id), units: unitCounts(who) }; seen.set(who.id, was); }
  const skills = new Set(who.skills.filter((k) => !was!.skills.includes(k.id)).map((k) => k.id));
  // Units lost since are forgotten, so a later one of that kind is new again; of several of a kind, the latest are new.
  const now = unitCounts(who);
  for (const id of Object.keys(was.units)) was.units[id] = Math.min(was.units[id], now[id] ?? 0);
  const units = new Set<number>();
  const left = { ...now };
  for (let i = who.units.length - 1; i >= 0; i--) { const id = who.units[i].id; if (left[id]-- > (was.units[id] ?? 0)) units.add(i); }
  return { skills, units };
}
/** The player has looked at this tab: what is in it now is no longer new. */
function sawTab(who: Player, kind: 'skills' | 'units'): void {
  const was = seen.get(who.id) ?? { skills: [], units: {} };
  if (kind === 'skills') was.skills = [...new Set([...was.skills, ...who.skills.map((k) => k.id)])];
  else was.units = unitCounts(who);
  seen.set(who.id, was);
  // Kept with the game at once, so a reload does not bring the badge back.
  keptState = null;
  keepGame();
}
/** Whose piles the pile pop-up shows: null for the hero whose hand is on screen. */
let pileHero: number | null = null;
/** The human player currently allowed to see the screen; a different human gets a hand-off cover first. */
let viewer: number | null = null;
let log: string[] = [];
/** What the whole log tells of turns that the game's history does not reach back to. */
let early: Early = noEarly();
let aiTimer: ReturnType<typeof setTimeout> | null = null;

const app = (): HTMLElement => document.getElementById('app')!;

/**
 * The part of the map on screen. `auto` follows the game; once the player zooms or drags, it stays where they put it.
 * `at`: the space a link in the log went to, which may stand in the middle even at the very edge of the land.
 */
let view: { auto: boolean; cx: number; cy: number; w: number; at?: string } = { auto: true, cx: 0, cy: 0, w: 400 };
let mapBox = { x: 0, y: 0, w: 1, h: 1 };
let focus: [number, number] = [0, 0];
let dragged = false;
/** The window currently showing, kept so the camera can glide to its next place instead of jumping. */
let shownBox: number[] | null = null;
let camRun = 0;
/** What the map's picture holds now: the stretch of land drawn, its scale, the size of the panel it was drawn for, and whether it has land to spare for moving. */
let drawnMap: { el: Element; win: number[]; scale: number; pw: number; ph: number; roomy: boolean } | null = null;
let restTimer: ReturnType<typeof setTimeout> | null = null;
let restRun = 0;

/** One step of a turn, kept so the turn can be watched again. */
interface TurnStep { action: Action; state: GameState; text: string; cardId?: string }
interface TurnRecord { pid: number; round: number; start: GameState; steps: TurnStep[]; ended: boolean }
let recording: TurnRecord | null = null;
let lastTurn: Record<number, TurnRecord> = {};
/** `read`: the step whose fight summary has been read, so that it does not stand in the way again. */
let replay: { rec: TurnRecord; k: number; paused: boolean; speed: number; saved: typeof view; read?: number } | null = null;
let replayTimer: ReturnType<typeof setTimeout> | null = null;
/** The latest action by someone other than the person at the screen, shown under the map. */
let caption: { pid: number; text: string } | null = null;
/** Decisions taken so far in a long list of choices: which list, and the way through it. */
let picks: { scope: string; path: string[] } | null = null;
/** The panel of decisions the player has put away to look at what is behind it, until it is brought back (Sam, 2026-12-29). */
let panelHidden = '';
/** The panel on screen: which one it is, so that a new one opens in sight. */
let panelKey = '';
/** A flight picked from a card or Skill and not begun yet: the spaces it reaches are lit, and it is played with the landing. */
let aiming: Action | null = null;
/** How the map stood before the flight's spaces were brought into view. */
let aimView: typeof view | null = null;
/** Call to Glory: its ways to recruit for free, shown as the Units for hire are; `index`: the Unit picked, while who leaves for it is asked. */
let glory: { acts: Action[]; index: number | null } | null = null;
/** The list of turns to go back to is open; `to`: the one picked, while the player is asked about it (rewind.ts). */
let rewinding: { to: number | null } | null = null;
/** The rewind whose banner this player has put away. */
let rewindRead = '';
/** The end of the turn that would lose something not used yet (Move, Healing, mana), while the player is asked about it (leftover.ts), and the state it was asked in. */
let leaving: { a: Action; at: GameState } | null = null;
/**
 * A click that cannot be taken back, while the player is warned of it (lockwarn.ts): what it says, the state it was made
 * in, and what it goes on to do. Everything under the warning stays as it was, so going back is back to the same choice.
 */
let warned: (LockWarning & { at: GameState; go: () => void }) | null = null;
/**
 * What this screen's heroes are told about Wounds (woundwarn.ts): one they took and why, or a rival's Mana Exploit or
 * Mana Curse that has just begun. It stands over the map until it is closed, or its hero has acted since.
 */
let woundNotes: { pid: number; title: string; lines: string[] }[] = [];
/** Put away whatever a card, Skill or Unit was asking: nothing has been played. */
function dropChoice(): void {
  leaving = null;
  selectedCard = null;
  tabOpen = null;
  picks = null;
  glory = null;
  panelHidden = '';
  if (aiming && aimView) view = aimView;
  aiming = aimView = null;
}
/** At a level-up: the Skill picked so far, before the Advanced Action to go with it. */
let levelSkill: string | null = null;
/** The Unit picked to gain as a reward, by its place in the offer, while the Unit to disband for it is chosen. */
let rewardUnit: number | null = null;
/**
 * The reward pop-up, put away to look at the game: which choice it was put away for. A new choice due opens it
 * again by itself, and so does reloading the page.
 */
let rewardHidden: string | null = null;
/** What each step button on screen leads to. */
let pickTargets: { scope: string; path: string[] }[] = [];
/**
 * The list of choices that stands open in the turn panel or the fight's strip as drawn (today only Rest is one), as what
 * the picks become one step back. Undo goes there first: nothing in the list has been done yet, so the game and its
 * record know nothing of it.
 */
let openList: { picks: { scope: string; path: string[] } | null } | null = null;
/** The panels beside the map that the player has folded away, remembered from one visit to the next. */
const folded = new Set<string>((() => { try { const kept = JSON.parse(localStorage.getItem('mw-folded') ?? '[]'); return Array.isArray(kept) ? kept.filter((x) => typeof x === 'string') : []; } catch { return []; } })());
/** A panel that folds away at a click on its heading. Folded, the heading can carry a line of what is inside. */
/** The mark on the score buttons: the painted laurel of Fame where the set has it, else a star. */
const scoreMark = (): string => (extraOf('icon-fame') ? `${iconSvg('fame', 16)} ` : '★ ');

function fold(id: string, title: string, body: string, o: { box?: boolean; sum?: string; term?: string; /** A button in the heading. */ button?: string } = {}): string {
  return `<div class="${o.box ? 'box ' : ''}fold${folds().has(id) ? ' closed' : ''}" data-fold="${id}"><h2 class="foldhead" title="Click to fold away or open"><span class="arrow"></span><span${o.term ? ` data-kw="${o.term}"` : ''}>${title}</span>${o.sum ? `<small class="sum">${o.sum}</small>` : ''}${o.button ?? ''}</h2><div class="foldbody">${body}</div></div>`;
}

/** What is folded away in the lesson: its own, all open as it begins, and not kept, so that a game of the player's own stays as they left it. */
const lessonFolds = new Set<string>();
const folds = (): Set<string> => (tutorial ? lessonFolds : folded);
const keepFolds = (): void => { try { localStorage.setItem('mw-folded', JSON.stringify([...folded])); } catch { /* not remembered */ } };

/**
 * The hand panel folds away too (Sam, 2026-12-28): the cards, Skills or Units go, and the bar above them with the tabs
 * stays, so there is always a way back. It stays as the player left it, but opens by itself for as long as the game
 * needs the hand (a fight, a card to be given up: `handCalled`), unless it is folded again meanwhile (`handDown`).
 */
let handCalled = '';
let handDown = false;
/** What needs the hand in sight now, or nothing: a fight of the player's, or cards of the hand to choose between. */
function handNeed(s: GameState, legal: Action[]): string {
  if (!legal.length) return '';
  if (s.combat) return `fight ${fightId(s)}`;
  const from = legal.find((a) => a.type === 'yield' || a.type === 'rethink' || a.type === 'meditate')?.type
    ?? (s.endOfTurn?.owes && legal.some((a) => a.type === 'tidy') ? 'owes' : picks?.scope === 'rest' && legal.some((a) => a.type === 'rest') ? 'rest' : '');
  return from && `${from} ${s.round}.${s.turnIndex}`;
}
/** Whether the hand panel is folded as the screen is drawn. */
let handShut = false;
/** Fold the hand panel, or open it. */
function foldHand(shut: boolean): void {
  if (shut) {
    folds().add('hand');
    handDown = true;
    // Another hero's Skills or Units were only being looked at: folding is done with them.
    if (tabHero !== null) { handTab = 'hand'; tabHero = null; }
  } else folds().delete('hand');
  handMoved = Date.now();
  keepFolds();
}
/**
 * Folding or opening moves the cards and the map under a pointer that has not moved, so the second click of a double
 * click would play a card, or walk the hero. That one click is let go by. (Clicks from the keyboard have no `detail`.)
 * So is the second click of a double click that ended a phase of a fight (`phaseMoved`): the next phase puts its own
 * choice where the last one's was, and "End ranged phase" clicked twice would take the attack and end the block phase.
 * (Only on an enemy's own choices: Undo can be clicked as fast as one likes.)
 */
let handMoved = 0;
let phaseMoved = 0;
let lastClick = { x: 0, y: 0 };
document.addEventListener('click', (e) => {
  const row = (e.target as Element | null)?.closest?.('.ceacts');
  if (e.detail > 0 && Date.now() - Math.max(handMoved, row ? phaseMoved : 0) < 500 && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 10) {
    e.stopPropagation();
    e.preventDefault();
    return;
  }
  lastClick = { x: e.clientX, y: e.clientY };
}, true);

/**
 * A click that opened a list of options was one click (Sam, 2026-12-29): the second of a double click, landing on the
 * list that has just come up under the pointer, does not choose from it. Nor does it take what cannot be undone after a
 * step within a list; what can be undone may be clicked as fast as one likes.
 */
let listOpened = 0;
let stepTaken = 0;
let listClick = { x: 0, y: 0 };
document.addEventListener('click', (e) => {
  const option = (e.target as Element | null)?.closest?.('.choices [data-act], .choices [data-pick], .choices [data-keepplaying], .choices [data-rewindgo], .choices [data-rewindlist], .lockpop');
  const since = Math.max(listOpened, option?.querySelector('.lock') ? stepTaken : 0);
  // (The warning of what cannot be undone waits longer for what the browser itself calls a second click: a slow double
  // click may be set to nearly a second.)
  if (option && e.detail > 0 && Date.now() - since < (option.matches('.lockpop') && e.detail > 1 ? 1000 : 500) && Math.hypot(e.clientX - listClick.x, e.clientY - listClick.y) < 10) {
    e.stopPropagation();
    e.preventDefault();
    return;
  }
  listClick = { x: e.clientX, y: e.clientY };
}, true);

/** Whether an action on offer can be undone once taken. Set afresh each time the screen is drawn. */
let fixedOf: (a: Action) => boolean = () => false;
/** What each click area on the cards in hand stands for: the card, and the actions that area can lead to. */
let zones: { card: number; acts: Action[]; mode: 'basic' | 'strong' }[] = [];
/** Things ticked where an action picks out several: cards to swap, enemies to strike. */
let ticks: { family: Family; chosen: (string | number)[] } | null = null;
/** The map space whose contents are listed in a panel, as "q,r"; chosen by clicking the space. */
let inspect: string | null = null;
/** Whose hand is on screen, so a played card can fly out of it. */
let handOf: number | null = null;
/** The guided playthrough, when it is running: which step it has reached. */
let tutorial: { i: number } | null = null;

/** Online play. `net` is the connection to the others who have the page open, once it is known whether there is one. */
let net: Net | null = null;
let netChecked = false;
let online: Session | null = null;
/** The games on record in the shared store. */
let games: GameInfo[] = [];
let listShown = '';
/** The online game to go back into after a reload, until it has been found. */
let rejoin: { id: string; role: 'host' | 'guest' } | null = (() => {
  try {
    const was = JSON.parse(localStorage.getItem('mw-online') ?? 'null') as { id?: unknown; role?: unknown } | null;
    return was && typeof was.id === 'string' && /^[a-z0-9]{6,24}$/.test(was.id) && (was.role === 'host' || was.role === 'guest') ? { id: was.id, role: was.role } : null;
  } catch { return null; }
})();
let aiOptions = { playouts: 120, maxMs: 800 };
const kept = (key: string): string => { try { return localStorage.getItem(key) ?? ''; } catch { return ''; } };
let nick = kept('mw-nick');
/**
 * On the game's own site (not the Claude artifact) online play is by invite code: `site/setup.ts` puts the visitor's
 * account here before this file runs. On the artifact, and when the game is opened as a file, there is none.
 */
const account: Account | null = (globalThis as { mwOnline?: Account }).mwOnline ?? null;
/** Who else can come into an online game from here, in a few words. */
const others = (): string => (account ? 'Anyone else with an invite code' : 'Anyone else who can open this page');

// ---------------------------------------------------------------- the summary that closes a fight (Sam, 2026-12-26)

/**
 * When a fight ends, a pop-up says what each monster beaten brought and the Wounds each dealt, until it is confirmed.
 * Only the screen of the hero who fought shows it; the others find the same in the log and in that turn's replay. The
 * game itself holds the figures until the turn ends (`fought`), so a reload brings the pop-up back; which one has been
 * read is kept in the browser.
 */
const READ = 'mw-fight-read';
let fightRead = ((): string => { try { return localStorage.getItem(READ) ?? ''; } catch { return ''; } })();
/** The pop-up waits here while the end of the fight is still moving on screen. */
let fightHold: ReturnType<typeof setTimeout> | null = null;
const fightMark = (s: GameState): string => `${online ? online.info.id : tutorial ? 'tutorial' : slot?.id ?? ''}|${s.round}|${s.turnIndex}|${s.fought!.playerId}`;
function readFight(mark: string): void {
  fightRead = mark;
  try { if (mark) localStorage.setItem(READ, mark); else localStorage.removeItem(READ); } catch { /* it is asked again after a reload */ }
}
/** Whether a fight of this screen's own hero has ended and its summary has not been confirmed yet. */
const fightDue = (): boolean => !!game?.state.fought && control(game.state.fought.playerId) === 'local' && fightRead !== fightMark(game.state);
/** Let the end of the fight play out for this long, then open its summary. */
function fightAfter(ms: number): void {
  if (fightHold) clearTimeout(fightHold);
  fightHold = setTimeout(() => { fightHold = null; if (game && !replay && fightDue()) { hideTips(); render(); } }, ms);
}
function noHold(): void { if (fightHold) clearTimeout(fightHold); fightHold = null; }
/** In a replay: the fight that ended with the step shown, until its summary is read. */
function replayFight() {
  if (!replay || replay.k === 0 || replay.read === replay.k) return null;
  const { rec, k } = replay;
  return fightEnded(k === 1 ? rec.start : rec.steps[k - 2].state, rec.steps[k - 1].state);
}
/** The log's lines for a fight, as they stand in it. */
const fightLog = (s: GameState): string[] => (s.fought ? fightLines(s.fought).map((l) => `${s.players[s.fought!.playerId].name}: ${l}`) : []);
/**
 * All that the log says of one move: the move itself, then what came of it. `turn` is the turn it belongs to, up to
 * the move before it.
 */
function movesLines(before: GameState, a: Action, after: GameState, turn: Pick<TurnRecord, 'start' | 'steps'> | null): string[] {
  const pid = currentPlayerId(before)!;
  const who = after.players[pid].name;
  const out = [`${who}: ${lineFor(a, before, turn)}`];
  // G104: a reward that rolled for crystals says what each die showed and what it gave.
  const rolled = after.players[pid].crystalRolls;
  if (rolled && rolled.seq !== before.players[pid].crystalRolls?.seq) out.push(`${who}: crystal rolls: ${rollWords(rolled.rolls)}`);
  // What the end of the turn did besides (rules 8): a Forced Withdrawal, and the crystals of a ruins token.
  if (a.type === 'endTurn') {
    const back = withdrawal(before, before.players[pid]);
    if (back) out.push(`${who}: ${withdrawalWords(back)}`);
    if (before.rules >= 8 && before.players[pid].rewards.includes('crystals4')) out.push(`${who}: a crystal of each colour from the ruins`);
  }
  // A fight that ended says what it brought. (A turn that ends lets go of its fight, and the log keeps what was said.)
  const fought = fightLog(after);
  if (fought.join('\n') !== fightLog(before).join('\n')) out.push(...fought);
  // A Wound taken in any other way says why (Sam, 2026-12-30).
  for (const w of woundNews(before, a, after, playName(a, before), false)) out.push(`${after.players[w.pid].name}: ${newsLine(w)}`);
  const searched = searchWords(a, before, after);
  if (searched) out.push(`${who}: Mana Search rolled ${searched}`);
  return out;
}
const withdrawalWords = (wounds: number): string => `Forced Withdrawal: back to safe ground, ${wounds} Wound${wounds > 1 ? 's' : ''} taken`;

/** What this page's log says of each move, by the state the move was made from, so that Undo can take it off again. */
const saidOf = new WeakMap<GameState, string[]>();
function say(before: GameState, a: Action, after: GameState): void {
  const lines = movesLines(before, a, after, recording?.pid === currentPlayerId(before) ? recording : null);
  saidOf.set(before, lines);
  log.push(...lines);
}
type Move = { action: Action; before: GameState; after: GameState };
/**
 * After Undo: the lines of the moves taken back leave the log (Sam, 2026-12-28: a play undone and made again stood
 * there twice). `gone` are the moves from the one taken back on, and `again` those of them that still stand, played
 * anew without it: they are said again, as they went this time.
 */
function unsay(gone: readonly Move[], again: readonly Move[]): void {
  let to = log.length;
  for (const m of [...gone].reverse()) {
    for (const l of [...(saidOf.get(m.before) ?? [])].reverse()) {
      const at = to > 0 ? log.lastIndexOf(l, to - 1) : -1;
      if (at >= 0) { log.splice(at, 1); to = at; }
    }
  }
  // (A move made before this page was opened has no lines here, in an online game, and gets none.)
  const told = gone.slice(gone.length - again.length);
  again.forEach((m, i) => {
    if (!saidOf.has(told[i].before)) return;
    const upTo = recording && { start: recording.start, steps: recording.steps.slice(0, recording.steps.length - again.length + i) };
    const lines = movesLines(m.before, m.action, m.after, upTo);
    saidOf.set(m.before, lines);
    log.push(...lines);
  });
}
/** The summary has been read: on with the game, the lesson or the replay. */
function confirmFight(): void {
  hideTips();
  if (replay) {
    replay.read = replay.k;
    render(null);
    if (!replay.paused && replay.k < replay.rec.steps.length) replayTimer = setTimeout(replayStep, 300);
    return;
  }
  if (!game?.state.fought) return;
  readFight(fightMark(game.state));
  if (tutorial && TUTORIAL[tutorial.i].confirm) tutorial.i++;
  render();
}

// ---------------------------------------------------------------- carrying a game across a reload

/**
 * A game played at this screen is kept in the browser as it goes, so that reloading the page, or the page being
 * moved to a newer version, finds it where it was. An online game needs none of this: its record is the host's.
 */
const SAVE = 'mw-save';
/** Set while a kept game is being put back on screen. Still set at the next load, it means doing so failed. */
const RESTORING = 'mw-restoring';
/** Which online game this screen was in, so that a reload goes back to it. */
const ONLINE = 'mw-online';
interface Kept { v: 1; id?: string; created?: number; state: GameState; log: string[]; ai: typeof aiOptions; turns?: KeptTurn[]; /** What Undo can go back over, where the turn under way (`turns`) does not say it. */ undo?: KeptMoves; /** The turns the game can be taken back to. */ past?: KeptPast; /** Turns before those, in words, for the whole log. */ early?: Early; /** Heroes whose last turn could not be kept with the save (G64). */ turnsLost?: number[]; /** What each player has seen in their Skills and Units tabs (G82). */ seen?: Record<string, Seen> }
/**
 * A turn kept with the game, so Replay still works after a reload: where it began and what was done, without the
 * states in between, which are worked out again from the actions.
 */
interface KeptTurn { pid: number; round: number; start?: GameState; /** The start, as what differs from the kept game (G64): far smaller. */ from?: Delta; steps: { action: Action; text: string; cardId?: string }[]; ended: boolean; open?: boolean }
const keepTurn = (r: TurnRecord, open = false): KeptTurn => ({ pid: r.pid, round: r.round, start: r.start, steps: r.steps.map((x) => ({ action: x.action, text: x.text, cardId: x.cardId })), ended: r.ended, ...(open ? { open } : {}) });
/** A kept turn played out again, step by step; null if it no longer plays (a game kept by an older page). */
function turnBack(k: KeptTurn): TurnRecord | null {
  try {
    if (!k.start) return null;
    let s = upgrade(k.start);
    const start = s;
    // (The words are made anew: those kept by an older page may give a space by its coordinates.)
    const steps = k.steps.map((x) => { const text = describeFor(x.action, s); s = applyAction(s, x.action, true).state; return { action: x.action, state: s, text, cardId: x.cardId }; });
    return { pid: k.pid, round: k.round, start, steps, ended: !!k.ended };
  } catch { return null; }
}
/** Moves kept for Undo: the game before the first of them (as what differs from the kept game), and the moves. */
interface KeptMoves { start?: GameState; from?: Delta; moves: Action[] }
/**
 * The moves Undo can go back over are those of the hero to act (`Game.undoPlan`). They are nearly always the last ones
 * of the turn kept for Replay, and then nothing more is kept; otherwise (a tactic just chosen, say) they are kept too.
 */
function keepMoves(g: Game): KeptMoves | undefined {
  const now = currentPlayerId(g.state);
  let first = g.moves.length;
  while (first > 0 && g.moves[first - 1].actor === now) first--;
  const own = g.moves.slice(first);
  if (!own.length) return undefined;
  const at = recording ? recording.steps.length - own.length : -1;
  if (recording && at >= 0 && (at ? recording.steps[at - 1].state : recording.start) === own[0].before && own.every((m, i) => recording!.steps[at + i].state === m.after)) return undefined;
  return { from: diff(g.state, own[0].before), moves: own.map((m) => m.action) };
}
/**
 * Moves made again from where they began, by the rules, so that Undo knows them, and what each of them revealed, as if
 * the page had never been left. Null if they no longer lead to the game as it was kept: it is then opened without Undo.
 */
function playedAgain(start: GameState | undefined, moves: readonly Action[], end: GameState): { game: Game; start: GameState; states: GameState[] } | null {
  try {
    if (!start || !moves.length) return null;
    const from = upgrade(start);
    const g = new Game(from);
    const states = moves.map((a) => { g.act(a); return g.state; });
    if (canon(g.state) !== canon(end)) return null;
    // (What Undo would do is worked out here already: should that fail, it must not be while the game is being drawn.)
    g.undoPlan();
    return { game: g, start: from, states };
  } catch { return null; }
}
/** What the log says of the moves that Undo can go back over, found again after a reload (see `say`). */
function sayAgain(g: Game): void {
  const before = (recording?.steps.length ?? 0) - g.moves.length;
  g.moves.forEach((m, i) => {
    const mine = recording && before + i >= 0 && recording.pid === currentPlayerId(m.before);
    saidOf.set(m.before, movesLines(m.before, m.action, m.after, mine ? { start: recording!.start, steps: recording!.steps.slice(0, before + i) } : null));
  });
}
/** A game's history (`Game.history`): where it begins, as what differs from the kept game, and its lines. */
interface KeptPast { from?: Delta; start?: GameState; lines: PastLine[] }
/** The most of it that is kept with a game, well inside what a saved game may take up. */
const PAST_ROOM = 90_000;
function keepPast(g: Game): KeptPast | undefined {
  try {
    if (!g.history.lines.length) return undefined;
    const past = (): KeptPast => ({ from: diff(g.state, g.history.start), lines: [...g.history.lines] });
    const all = past();
    if (JSON.stringify(all).length <= PAST_ROOM) return all;
    // A very long game lets go of the older half of its turns: the game cannot be taken back that far any more.
    // (The whole log still tells them, in words.)
    const turns = pastTurns(g);
    const half = turns.length >> 1;
    const to = turns[half].to;
    const told = moreEarly(early, [...openingBlock(g), ...blocksOf(g, turns.slice(0, half))].map(({ kind, pid, round, time, lines }) => ({ kind, pid, round, time, lines })));
    g.recall(Game.retold(g.stoodAt(to).state, g.standing().filter((x) => x.at >= to).map((x) => x.line)));
    early = told;
    return past();
  } catch { return undefined; }
}
/** The history kept with a game, if it still leads to the game as it was kept; without it (false), the turns so far cannot be gone back to. */
function recallPast(g: Game, kept: KeptPast | undefined): boolean {
  try {
    if (!kept?.start || !Array.isArray(kept.lines) || !kept.lines.length) return false;
    const then = Game.retold(takeUp(upgrade(kept.start)), kept.lines);
    if (canon(then.state) !== canon(g.state)) return false;
    g.recall(then);
    return true;
  } catch { return false; /* the game opens without it */ }
}
/**
 * What the whole log has to tell from before the history begins: what was kept for it, or, for a game begun before the
 * history was kept (2026-12-30), the lines that its log still had.
 */
function earlyOf(g: Game, kept: Early | null, whole: boolean): Early {
  if (atStart(g.history.start)) return noEarly();
  if (kept && whole) return kept;
  const old = olderLines(log, pastTurns(g).flatMap(toldTurn));
  const more = moreEarly(kept ?? noEarly(), linesAsTurns(old.lines, g.state.players.map((p) => p.name)));
  return { ...more, cut: more.cut || old.cut };
}
let keptState: GameState | null = null;
/** Heroes whose last turn came back from a save without what it takes to replay it: their Replay button says so. */
let turnsLost = new Set<number>();
const forget = (key: string): void => { try { localStorage.removeItem(key); } catch { /* nothing kept */ } };

/**
 * Every game played at this screen has a slot of its own among the saved games (`saves.ts`), kept in the shared
 * page's store for this player and in the browser. `mw-save` above is only the game that was last on screen, so that
 * a reload opens straight into it.
 */
let slot: { id: string; created: number } | null = null;
const saves = new Saves(() => { if (!game && !online) drawSaveList(); });
/** Saved games that would not open in this version of the game. */
const broken = new Set<string>();
/** Something to tell the player about saving, shown above the list. */
let saveNote = '';
let savesShown = '';

function metaOf(kept: Kept & { id: string; created: number }): SaveMeta {
  const s = kept.state;
  return { id: kept.id, created: kept.created, updated: Date.now(), players: s.players.map((p) => ({ name: p.name, hero: p.hero, ai: p.controller === 'ai' })), round: s.round, totalRounds: s.totalRounds };
}

/**
 * The lesson under way is kept for this browser tab alone, so that a reload goes on with it (Sam, 2026-12-28). It takes
 * no saved game's place, and is gone when the tutorial is left or the tab is closed.
 */
const LESSON = 'mw-lesson';
function keepLesson(): void {
  try {
    if (game && tutorial && !online) sessionStorage.setItem(LESSON, JSON.stringify({ step: tutorial.i, title: TUTORIAL[tutorial.i].title, steps: TUTORIAL.length, state: game.state, log: log.slice(-400), ...(game.moves.length ? { undo: { start: game.moves[0].before, moves: game.moves.map((m) => m.action), at: game.moves.map((m) => lessonAt.get(m.before) ?? null) } } : {}) }));
    else sessionStorage.removeItem(LESSON);
  } catch { /* no storage: a reload then ends the lesson */ }
}

/** Go on with the lesson that was on screen before a reload; false if there is none, or if the lesson has changed since. */
function resumeLesson(): boolean {
  try {
    const kept = JSON.parse(sessionStorage.getItem(LESSON) ?? 'null') as { step: number; title: string; steps: number; state: GameState; log: string[]; undo?: KeptMoves & { at?: (number | null)[] } } | null;
    sessionStorage.removeItem(LESSON);
    if (!kept || kept.steps !== TUTORIAL.length || TUTORIAL[kept.step]?.title !== kept.title || !kept.state?.players?.length) return false;
    const again = kept.undo && Array.isArray(kept.undo.moves) ? playedAgain(kept.undo.start, kept.undo.moves, kept.state) : null;
    // (Undo goes back to the step each move was made in.)
    again?.game.moves.forEach((m, i) => { const at = kept.undo!.at?.[i]; if (typeof at === 'number') lessonAt.set(m.before, at); });
    openLesson(kept.step, again?.game ?? new Game(kept.state), Array.isArray(kept.log) ? kept.log : []);
    return true;
  } catch { tutorial = null; game = null; return false; }
}

function keepGame(): void {
  // The tutorial does not push a real game out of its place: it is kept apart.
  keepLesson();
  if (!game || online || tutorial || game.state === keptState) return;
  keptState = game.state;
  slot ??= { id: newSaveId(), created: Date.now() };
  // A finished game is not kept: there is nothing left to play.
  if (game.state.phase === 'gameOver') { forget(SAVE); void saves.remove(slot.id); return; }
  // Each turn's start is kept as what differs from the game as it stands (G64), so the turns cost little beside it.
  const base = game.state;
  const turns = [...Object.values(lastTurn).map((r) => keepTurn(r)), ...(recording ? [keepTurn(recording, true)] : [])]
    .map(({ start, ...k }): KeptTurn => ({ ...k, from: diff(base, start) }));
  const undo = keepMoves(game);
  const past = keepPast(game);
  const kept: Kept & { id: string; created: number } = { v: 1 as const, id: slot.id, created: slot.created, state: base, log: log.slice(-60), ai: aiOptions, turns, ...(undo ? { undo } : {}), ...(past ? { past } : {}), ...(early.turns.length || early.cut ? { early } : {}), seen: Object.fromEntries(seen) };
  try { localStorage.setItem(SAVE, JSON.stringify(kept)); } catch {
    // Too much to keep: the game first, without the turns to replay, which the Replay buttons then say.
    try { localStorage.setItem(SAVE, JSON.stringify({ ...kept, past: undefined, turns: [], turnsLost: turns.map((k) => k.pid) })); } catch { /* storage full or unavailable: the slot below still has it */ }
  }
  saves.put({ meta: metaOf(kept), kept: kept as unknown as Record<string, unknown> });
}

/** A kept game as read from anywhere (the browser, the store, a file), checked; null if it is not one this page can go on with. */
function readKept(x: unknown): Kept | null {
  try {
    const kept = x as Kept | null;
    const s = kept?.state;
    if (!kept || kept.v !== 1 || !s || !Array.isArray(s.players) || !s.players.length || typeof s.hexes !== 'object' || !['tactics', 'turns'].includes(s.phase)) return null;
    // Turns kept as differences are made whole against the game exactly as it was saved, before anything is upgraded.
    if (Array.isArray(kept.turns)) kept.turns = kept.turns.map((k) => (k && !k.start && k.from !== undefined ? { ...k, start: patch(s, k.from), from: undefined } : k));
    // (What is kept for Undo, too. If that cannot be read, the game opens without it.)
    try {
      const u = kept.undo;
      const start = u?.start ?? (u?.from !== undefined ? patch(s, u.from) : undefined);
      kept.undo = u && start && Array.isArray(u.moves) ? { start: takeUp(start), moves: u.moves } : undefined;
    } catch { kept.undo = undefined; }
    try { if (kept.past) kept.past = { start: kept.past.start ?? patch(s, kept.past.from!), lines: kept.past.lines }; } catch { kept.past = undefined; }
    // A game kept by an older page goes on with the cards and Skills it began with; one of rules 8 lets heroes pass.
    kept.state = takeUp(upgrade(s));
    if (Array.isArray(kept.turns)) kept.turns = kept.turns.map((k) => (k?.start ? { ...k, start: takeUp(k.start) } : k));
    if (typeof kept.id !== 'string' || !/^[A-Za-z0-9_-]{1,60}$/.test(kept.id)) delete kept.id;
    if (typeof kept.created !== 'number' || !Number.isFinite(kept.created)) delete kept.created;
    return kept;
  } catch { return null; }
}

function keptGame(): Kept | null {
  try { return readKept(JSON.parse(localStorage.getItem(SAVE) ?? 'null')); } catch { return null; }
}

/**
 * Lines of a log kept by an older page said only what a card did, "Basic: Heal 1". Where the turn is still kept for
 * Replay, the card is known, and the line names it as one written today does. The newest turn comes first, each from
 * its last line back, so that lines that read the same go to the right turn.
 */
function nameOldCards(turns: BackTurn[]): void {
  for (const { kept, rec } of [...turns].sort((a, b) => Number(!!b.kept.open) - Number(!!a.kept.open))) {
    const who = rec.start.players[rec.pid].name;
    let to = log.length;
    for (let i = rec.steps.length - 1; i >= 0 && to > 0; i--) {
      if (!rec.steps[i].cardId) continue;
      const at = log.lastIndexOf(`${who}: ${kept.steps[i].text}`, to - 1);
      if (at < 0) continue;
      log[at] = `${who}: ${sayFor(rec.steps[i].action, i ? rec.steps[i - 1].state : rec.start)}`;
      to = at;
    }
  }
}

interface BackTurn { kept: KeptTurn; rec: TurnRecord }
/**
 * A line only a move within a turn can have written: a card played, a step on the map, or the end of the actions (with
 * another move right after it, that one was taken back).
 */
const TURN_LINE = /^Finish actions$|^(?:Basic|Strong|Sideways): |^(?:Move|Fly) to |^[A-Z][^:({]* \((?:basic|strong|sideways)\): /;
/**
 * Until 2026-12-28 a move taken back with Undo stayed in the log, so a play undone and made again stood there twice.
 * Where a turn is still kept for Replay, what was really done in it is known: its part of the log is written anew
 * from that, in today's words, and whatever else this hero is said to have done meanwhile was taken back. Two real
 * plays that read the same are two moves of the turn, and both stay. Returned are the turns not found in the log.
 */
function tidyLog(turns: BackTurn[]): BackTurn[] {
  const left: BackTurn[] = [];
  const ends = new Map<number, number>();
  for (const turn of [...turns].sort((a, b) => Number(!!b.kept.open) - Number(!!a.kept.open))) {
    const { kept, rec } = turn;
    const { pid, start, steps } = rec;
    const mine = `${start.players[pid].name}: `;
    if (!steps.length) {
      // Everything done in this turn was taken back.
      while (log.length && log[log.length - 1].startsWith(mine) && TURN_LINE.test(log[log.length - 1].slice(mine.length))) log.pop();
      continue;
    }
    const lines = steps.map((x, i) => movesLines(i ? steps[i - 1].state : start, x.action, x.state, { start, steps: steps.slice(0, i) }));
    // Each move's own line, from the last back, as written today or as the page that kept it wrote it.
    const at: number[] = [];
    let to = ends.get(pid) ?? log.length;
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = i ? steps[i - 1].state : start;
      const old = `${s.players[currentPlayerId(s)!].name}: ${kept.steps[i].text}`;
      const k = to > 0 ? Math.max(log.lastIndexOf(lines[i][0], to - 1), log.lastIndexOf(old, to - 1)) : -1;
      if (k < 0) break;
      at[i] = to = k;
    }
    const first = steps.findIndex((_, i) => at[i] !== undefined);
    if (first < 0) { left.push(turn); continue; }
    let from = at[first];
    // Before the turn's first move: only moves that belong to a turn, and only where the record begins with the turn.
    const p = start.players[pid];
    if (first === 0 && !p.playArea.length && !p.cardsUsed && !p.actionDone && !p.movePoints) {
      const over = steps.findIndex((x) => x.action.type === 'endTurn' || x.action.type === 'finishTurn');
      const own = new Set((over < 0 ? steps : steps.slice(0, over)).flatMap((_, i) => [lines[i][0], mine + kept.steps[i].text]));
      while (from > 0 && log[from - 1].startsWith(mine) && (own.has(log[from - 1]) || TURN_LINE.test(log[from - 1].slice(mine.length)))) from--;
    }
    // Once a turn is over nothing more is taken back, and what its last move brought stands as it was said.
    const last = steps.length - 1;
    const end = kept.open ? log.length : at[last] + 1;
    // (The turn's first lines may be gone from the log, or be worded otherwise: those moves have no place in it.)
    const step = new Map<number, number>();
    at.forEach((k, i) => step.set(k, i));
    const anew: string[] = [];
    for (let k = from; k < end; k++) {
      const i = step.get(k);
      if (i !== undefined) anew.push(...(i === last && !kept.open ? lines[i].slice(0, 1) : lines[i]));
      else if (!log[k].startsWith(mine)) anew.push(log[k]);
    }
    log.splice(from, end - from, ...anew);
    // (What stands after this turn moves with it; a hero's own earlier turn lies before it.)
    for (const [k, n] of ends) if (n >= end) ends.set(k, n - (end - from) + anew.length);
    ends.set(pid, from);
  }
  return left;
}

/** Words an older page wrote in the log that are now said better. */
const saidBetter = (lines: unknown[]): string[] => lines.map((l) => String(l).replace('Enter the spawningGrounds', 'Enter the spawning grounds'));

/** Put a kept game back on screen. */
function continueGame(kept: Kept): void {
  if (online) leaveOnline(false, false);
  show(new Game(kept.state));
  slot = { id: kept.id ?? newSaveId(), created: kept.created ?? Date.now() };
  log = Array.isArray(kept.log) ? saidBetter(kept.log) : [];
  if (kept.ai && Number.isFinite(kept.ai.playouts) && Number.isFinite(kept.ai.maxMs)) aiOptions = { playouts: kept.ai.playouts, maxMs: kept.ai.maxMs };
  // The turns that can be replayed, and the one under way, come back with the game.
  turnsLost = new Set(Array.isArray(kept.turnsLost) ? kept.turnsLost.filter(Number.isInteger) : []);
  const back: BackTurn[] = [];
  for (const k of Array.isArray(kept.turns) ? kept.turns : []) {
    const r = turnBack(k);
    if (!r) { if (!k.open && Number.isInteger(k.pid)) turnsLost.add(k.pid); continue; }
    if (k.open) recording = r;
    else lastTurn[r.pid] = r;
    back.push({ kept: k, rec: r });
  }
  // Undo goes back over the moves of the turn under way, as before the page was left (Sam, 2026-12-28).
  const undo = kept.undo && playedAgain(kept.undo.start, kept.undo.moves, kept.state);
  if (undo) game = undo.game;
  else if (recording) {
    const again = playedAgain(recording.start, recording.steps.map((x) => x.action), kept.state);
    if (again) {
      game = again.game;
      // One and the same turn for Undo and for Replay.
      recording.start = again.start;
      recording.steps.forEach((x, i) => { x.state = again.states[i]; });
    }
  }
  const whole = recallPast(game!, kept.past);
  // The log is put right if it can be, and never at the cost of the game.
  const told = [...log];
  try { nameOldCards(tidyLog(back)); } catch { log = told; }
  try { early = earlyOf(game!, readEarly(kept.early, kept.state.players.length), whole); } catch { early = { turns: [], cut: true }; }
  try { sayAgain(game!); } catch { /* Undo then leaves the lines in the log */ }
  // What each player had already seen in their tabs (G82); a hero not in it sees all at first sight.
  seen = new Map();
  for (const [id, x] of Object.entries(kept.seen && typeof kept.seen === 'object' ? kept.seen : {})) {
    if (x && Array.isArray(x.skills) && x.units && typeof x.units === 'object') seen.set(Number(id), { skills: x.skills.map(String), units: Object.fromEntries(Object.entries(x.units).filter(([, n]) => Number.isInteger(n)).map(([k, n]) => [k, Number(n)])) });
  }
  // Kept again at once, in its slot, as the game last played.
  keptState = null;
  render();
}

/** Reload the page. The game is found again afterwards: from the browser if it is played here, from the shared store if online. */
async function reloadPage(): Promise<void> {
  keepGame();
  await Promise.race([saves.flush(), new Promise((done) => setTimeout(done, 3000))]);
  if (online?.role === 'host') { await online.settled(); online.release(); }
  try { location.reload(); } catch { announce('This page cannot reload itself here. Reload it from your browser: the game will still be here.', 4000); }
}

/** Who decides for this hero from where this screen sits: this screen, an AI run here, or someone elsewhere. */
const control = (pid: number): 'local' | 'ai' | 'remote' =>
  (online ? online.control(pid) : game!.state.players[pid].controller === 'ai' ? 'ai' : 'local');

// ---------------------------------------------------------------- map


/**
 * How the map is laid out on screen. The rules use pointy-topped axial coordinates. The drawn look shows
 * them as they are. The painted look turns the map a quarter so that spaces are flat-topped regular hexagons, 72 wide
 * and 62.4 tall with columns 54 apart (G24); its land opens to the right.
 */
interface Layout {
  px: (q: number, r: number) => [number, number];
  /** The corners of a space, as offsets from its centre. */
  shape: [number, number][];
  /** Spare room around the map: left, top, right, bottom. */
  margin: [number, number, number, number];
  /** The distance between neighbouring columns, and how tall the close-up view is. */
  column: number; closeUp: number;
  /** Where things sit on a space: the hero's feet, the gap between heroes sharing it, the ring under the active hero, the owner's shield, the move cost. */
  heroY: number; heroGap: number; ring: [number, number, number]; shield: [number, number]; costY: number;
}
const R3 = Math.sqrt(3);
const LAYOUTS: Record<'pointy' | 'flat', Layout> = {
  pointy: {
    px: (q, r) => [34 * R3 * (q + r / 2), 51 * r],
    shape: Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return [34 * Math.cos(a), 34 * Math.sin(a)] as [number, number]; }),
    margin: [38, 44, 38, 38], column: 34 * R3, closeUp: 7.5 * 51,
    heroY: 11, heroGap: 17, ring: [1, 13, 5.6], shield: [-19, -17], costY: -23,
  },
  // Regular flat-topped hexagons, 72 across corner to corner and 36√3 (62.4) tall (G24).
  flat: {
    px: (q, r) => [-54 * r, 36 * R3 * (q + r / 2)],
    shape: [[36, 0], [18, 18 * R3], [-18, 18 * R3], [-36, 0], [-18, -18 * R3], [18, -18 * R3]],
    margin: [42, 60, 42, 42], column: 54, closeUp: 6.2 * 36 * R3,
    heroY: 13, heroGap: 24, ring: [1.3, 15, 6], shield: [-21, -18], costY: -22,
  },
};
const geo = (): Layout => LAYOUTS[theme().layout];
/**
 * How far the map is turned, in sixths of a full turn (G16), remembered in this browser. Only where each space lies
 * turns: a space turned by 60 degrees is the same shape, and everything standing on it is drawn upright as ever.
 */
const TURN_KEY = 'mw-map-turn';
let mapTurn = 0;
try { mapTurn = ((Number(localStorage.getItem(TURN_KEY)) || 0) % 6 + 6) % 6; } catch { /* not kept */ }
/** A space's place on the turned map: its axial coordinates turned by one hex side `n` times. */
const turned = (q: number, r: number, n = mapTurn): [number, number] => { for (let i = 0; i < n; i++) [q, r] = [-r, q + r]; return [q, r]; };
const px = (q: number, r: number): [number, number] => geo().px(...turned(q, r));
/** Where a space lies on the map, by its key. */
const spaceAt = (k: string): [number, number] => { const [q, r] = k.split(',').map(Number); return px(q, r); };
/** Turn the map by one hex side to the left (counter-clockwise, -1) or right (+1), or back to the usual view (0). */
function turnMap(way: -1 | 0 | 1): void {
  // Which way one step of `turned` goes on screen depends on the layout, so measure it.
  const [ax, ay] = geo().px(1, 0); const [bx, by] = geo().px(...turned(1, 0, 1));
  const clockwise = ax * by - ay * bx > 0;
  const step = way === 0 ? (6 - mapTurn) % 6 : (way > 0) === clockwise ? 1 : 5;
  if (!step) return;
  // Keep the same land in the middle of the view: its centre turns with the spaces. The painted layout's spaces are not
  // regular hexagons, so this is done in the map's own coordinates rather than as a turn on the screen.
  const [ux, uy] = geo().px(1, 0); const [vx, vy] = geo().px(0, 1);
  const det = ux * vy - vx * uy;
  const q = (view.cx * vy - vx * view.cy) / det, r = (ux * view.cy - view.cx * uy) / det;
  const [tq, tr] = turned(q, r, step);
  [view.cx, view.cy] = [ux * tq + vx * tr, uy * tq + vy * tr];
  mapTurn = (mapTurn + step) % 6;
  try { localStorage.setItem(TURN_KEY, String(mapTurn)); } catch { /* not kept */ }
  draw();
}
const corners = (x: number, y: number): string => geo().shape.map(([dx, dy]) => `${(x + dx).toFixed(1)},${(y + dy).toFixed(1)}`).join(' ');
const line = (html: string, cls = ''): string => `<div class="tline ${cls}">${html}</div>`;
/** An enemy token in a panel or list, as it is on the map (G92): round, glowing past its box, with its badges. */
const tokenPic = (id: string, size = 28, revealed = true): string => `<svg class="art tokpic" width="${size}" height="${size}" viewBox="-11 -11 22 22">${enemyToken(id, 10, revealed, revealed)}</svg>`;

/** What one half of a card in hand does, in full, with what it costs (G22: in place of an enlarged copy of the card). */
function halfTip(id: string, mode: 'basic' | 'strong', can = true, why = 'Cannot be played this way right now', part: ReturnType<typeof partOnly> = null): string {
  const def = CARDS[id];
  const type = def.type ?? 'basic';
  const colour = def.color ?? '';
  const cost = type === 'spell'
    ? (mode === 'basic' ? `Costs 1 ${colour} mana.` : `Costs 1 ${colour} and 1 black mana; black mana can be used only at night.`)
    : mode === 'strong' ? (type === 'artifact' ? 'The card is thrown away once it is used.' : colour ? `Costs 1 ${colour} mana.` : '') : '';
  return `<b class="ttitle">${esc(def.name)}: ${mode === 'basic' ? 'basic' : 'strong'} effect</b>${line(kw(effectText(def[mode], false)))}${cost ? line(kw(cost), 'dim') : ''}${part ? `<div class="tipnote" data-part>${part.gives ? `${kw(part.gives)}. ` : ''}${part.why}.</div>` : ''}<div class="tipnote">${can ? 'Click to play the card this way.' : `${why}.`}</div>`;
}
/** Both halves of a card in hand that cannot be played now, in full. */
function wholeTip(id: string, note: string): string {
  const def = CARDS[id];
  if (id === 'wound') return `<b class="ttitle">Wound</b>${line(kw('Does nothing. It fills a place in your hand until it is healed or rested away.'))}`;
  return `<b class="ttitle">${esc(def.name)}</b>${line(`<b>Basic:</b> ${kw(effectText(def.basic, false))}`)}${line(`<b>Strong:</b> ${kw(effectText(def.strong, false))}`)}${note ? `<div class="tipnote">${note}</div>` : ''}`;
}

/** A Wound in hand that Healing waiting to be spent can heal: what the click costs, brings, and closes for the Units. */
function woundTip(p: Player, fixed: boolean): string {
  const left = p.healPoints - 1;
  const lost = p.units.filter((u) => u.wounds > 0 && UNIT[u.id].level <= p.healPoints && UNIT[u.id].level > left);
  const brings = [p.healFame > 0 ? 'brings 1 Fame' : '', p.healDraw ? 'draws a card' : ''].filter(Boolean).join(' and ');
  return `<b class="ttitle">Wound</b>${line(kw(`Click to heal it for 1 Healing: it leaves your hand${brings ? `, and ${brings}` : ''}. You have ${p.healPoints} Healing${left ? `, so ${left} would be left` : ''}.`))}${
    [...new Set(lost.map((u) => u.id))].map((id) => line(kw(`That would be too little for ${UNIT[id].name}, which takes ${UNIT[id].level}.`))).join('')}${fixed ? line('Cannot be undone.', 'dim') : ''}`;
}

function enemyRow(id: string): string {
  const def = ENEMY[id];
  return `<div class="trow">${tokenPic(id)}<span><b>${esc(def.name)}</b><br>${def.attack ? `Attack ${ELEMENT[def.attack.element]}${def.attack.value}` : 'Summons'} · Armor ${def.armor} · Fame ${def.fame}</span></div>`;
}

/** The fortified places, whose defenders their walls fortify (G105). */
const FORT_WORD: Record<string, string> = { keep: 'keep', mageTower: 'mage tower', city: 'city' };
/** A face-down token's help: its back drawn large above the words, as a monster's picture heads its own (G65). */
const hiddenTip = (id: string, site?: string): string =>
  `<div class="tokback" data-group="${ENEMY[id].group}">${tokenPic(id, 88, false)}</div><b class="ttitle">Face-down ${esc(GROUP_NAME[ENEMY[id].group])}</b>${line(kw(GROUP_INFO[ENEMY[id].group]))}${site && FORT_WORD[site] ? line(`${iconSvg('fortified', 16)} ${kw(`Fortified by the ${FORT_WORD[site]}: only Siege attacks hit it in the Ranged & Siege phase.`)}`) : ''}${line(kw(`Which one it is stays hidden. ${ENEMY[id].group === 'dungeon' ? 'It is turned face up when a hero enters to fight it.' : ENEMY[id].group === 'city' ? 'It is turned face up when a hero stands next to the city.' : 'It is turned face up when a hero stands next to it by day, or assaults it.'}`))}`;

/** What lies on a ruins space, in plain words (G40). */
const ruinText = (h: Hex): string => ruinWords(h.ruin!.revealed ? RUIN[h.ruin!.token] : null);

/** Everything known about one map space. */
/**
 * What moving to a space would start, in words: which rampaging enemies the step provokes, and whether it walks
 * into a defended place. Hidden defenders are counted, not named.
 */
function fightWarning(s: GameState, k: string, at: Reach): { head: string; text: string } {
  const names = at.provokes.map((e) => ENEMY[s.hexes[e]?.enemy ?? '']?.name).filter(Boolean);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'a rampaging enemy';
  const far = at.path.length > 1;
  const h = s.hexes[k];
  const place = h?.site ? SITE_INFO[h.site].name.toLowerCase() : 'place';
  const guards = (h?.garrison ?? []).length;
  if (at.assault) {
    return {
      head: `Moving here starts a fight: an assault on the ${place}`,
      text: `${far ? 'The last step of the walk' : 'This step'} is an assault: you fight ${guards ? `its ${guards === 1 ? 'defender' : `${guards} defenders`}` : 'whoever holds it'} at once, and it costs 1 Reputation.${names.length ? ` ${list}, rampaging next to it, ${names.length > 1 ? 'join' : 'joins'} the fight.` : ''}`,
    };
  }
  return {
    head: `Moving here starts a fight with ${list}`,
    text: `${far ? 'The last step of the walk' : 'This step'} goes from one space beside ${list} to another. That provokes ${names.length > 1 ? 'them' : 'it'}: your movement ends here and the fight begins at once. A space that is not beside ${names.length > 1 ? 'them' : 'it'} is safe.`,
  };
}

const wounds = (n: number): string => `${n} Wound${n === 1 ? '' : 's'}`;
/** The other heroes on a space that heroes do not share (nobody, on the portal and in a conquered city). */
const heroesIn = (s: GameState, h: Hex, but: number | null): string =>
  h.site === 'portal' || (h.site === 'city' && h.owner !== undefined) ? '' : s.players.filter((o) => o.id !== but && o.q === h.q && o.r === h.r).map((o) => o.name).join(' and ');
/** What it means that nobody can stop on a space the hero can walk to: another hero is there (rules 9), or it is a lake. */
function passWarning(s: GameState, k: string, at: Reach): { head: string; text: string } {
  const who = heroesIn(s, s.hexes[k], currentPlayerId(s));
  return {
    head: who ? `Pass through only: ${who} is here` : 'Pass through only: nobody can stop here',
    text: `${who ? 'Nothing can be done here but walk on or explore. ' : ''}If your turn ends here, you go back to the nearest safe space and take ${wounds(at.back)}, one for each space.`,
  };
}
/** Why another hero's space is closed to a step from beside it (rules 9): a fight would begin there. Nothing where it is not. */
function closedBy(s: GameState, h: Hex): string {
  const pid = currentPlayerId(s);
  if (s.rules < 9 || pid === null) return '';
  const p = s.players[pid];
  const who = heroesIn(s, h, pid);
  if (!who || (!s.combat && reachable(s).has(`${h.q},${h.r}`))) return '';
  if (h.site === 'keep' && h.owner !== pid) return `${who} is at home in this keep, so nobody else can enter it.`;
  const roaming = (q: number, r: number): string[] => neighbors(q, r).map(([a, b]) => `${a},${b}`).filter((k) => s.hexes[k]?.enemy);
  const foe = !p.spaceBending && neighbors(p.q, p.r).some(([a, b]) => a === h.q && b === h.r) ? roaming(p.q, p.r).find((k) => roaming(h.q, h.r).includes(k)) : undefined;
  return foe ? `${who} is here, and a step from where you stand would provoke the ${ENEMY[s.hexes[foe].enemy!].name}. No fight may start on another hero's space, so this step is closed.` : '';
}

/** The picture of what a space holds, seen close up, for the head of its tip and its panel: the site, or the band that roams there. */
function sceneOf(h: Hex): string {
  const key = extraOf(`scene-${h.site ?? (h.enemy ? ENEMY[h.enemy].group : '')}`);
  return key ? bandSvg(key, 480 / 272, 0.5, h.burned ? 'burned' : '') : '';
}
/** A small card back for a reward that is a card, painted where the set has one. */
function cardMark(name: string, color: string): string {
  const key = extraOf(`back-${name}`);
  return key ? pictureSvg(key, 15, 21, 'deckmark')
    : `<svg class="art deckmark" width="13" height="18" viewBox="0 0 13 18"><rect x=".5" y=".5" width="12" height="17" rx="2" fill="${color}" stroke="#0008"/><path d="M3 5h7M3 9h7M3 13h5" stroke="#fff8" stroke-width="1.2"/></svg>`;
}
/** Each reward's icon, with help on pointing (G96): what the reward is, and how it is chosen when the guards are beaten. */
const REWARD_HELP: Record<string, [string, string]> = {
  spell: ['Spell reward', 'A Spell: a powerful card for your deck. When you win you take one of the Spells in the offer.'],
  artifact: ['Artifact reward', 'An Artifact: a treasure card for your deck. When you win, two are drawn from the Artifact deck and you keep one.'],
  advancedAction: ['Advanced Action reward', 'An Advanced Action: a stronger Action card for your deck. When you win you take one of the Advanced Actions in the offer.'],
  unit: ['Unit reward', 'A Unit: when you win you take one of the Units for hire, for free, if you have a Command token for it.'],
  crystals4: ['Four crystals', 'Four crystals, one of each colour: red, blue, green and white, added to your crystals.'],
};
const withHelp = (icon: string, title: string, text: string): string => `<span class="rbicon" ${tip(`<b class="ttitle">${esc(title)}</b>${line(kw(text))}`)}>${icon}</span>`;
const REWARD_ICON: Record<string, () => string> = {
  spell: () => cardMark('spell', '#3b4f9a'), artifact: () => cardMark('artifact', '#a8812c'), advancedAction: () => cardMark('advanced', '#7a4a2c'),
  unit: () => cardMark('unit-regular', '#556b3a'), crystals4: () => ['red', 'blue', 'green', 'white'].map((c) => crystalSvg(c, 14)).join(''),
};
const rewardIcon = (r: string): string => (REWARD_ICON[r] ? withHelp(REWARD_ICON[r](), ...(REWARD_HELP[r] ?? [r, r])) : '');
/** The face-down token of a group, as a small picture, with the face-down token's help on pointing (G96). */
const groupBack = (g: EnemyGroup): string => {
  const id = Object.keys(ENEMY).find((e) => ENEMY[e].group === g)!;
  const all = Object.values(ENEMY).filter((e) => e.group === g);
  const span = (xs: number[]) => (Math.min(...xs) === Math.max(...xs) ? `${xs[0]}` : `${Math.min(...xs)} to ${Math.max(...xs)}`);
  const attacks = all.map((e) => e.attack?.value ?? 0).filter((v) => v > 0);
  const range = `Such enemies have Attack ${attacks.length ? span(attacks) : '(they summon)'} and Armor ${span(all.map((e) => e.armor))}.`;
  return `<span class="rbicon" ${tip(`<div class="tokback" data-group="${g}">${tokenPic(id, 88, false)}</div><b class="ttitle">Face-down ${esc(GROUP_NAME[g])}</b>${line(kw(GROUP_INFO[g]))}${line(kw(range))}${line(kw('Which one guards the ruins stays hidden: it is drawn face up when a hero enters.'), 'dim')}`)}><svg class="art tokpic" width="24" height="24" viewBox="-11 -11 22 22">${enemyToken(id, 10, false, false)}</svg></span>`;
};

/**
 * The Ruins rewards box of a space's info panel: one line saying that standing on the ruins is safe and that
 * entering them is a choice, then what lies there with icons. `fight` is true when the step there provokes a
 * rampaging enemy, which is the step's doing and not the ruins'.
 */
export function ruinBox(h: Hex, fight: boolean): string {
  const token = h.ruin!.revealed ? RUIN[h.ruin!.token] : null;
  const what = !token ? 'Turning the token over (and fighting any guards, or using an altar)' : token.kind === 'altar' ? 'Using the altar' : 'Fighting the guards';
  const safe = `${fight ? 'The ruins themselves start no fight.' : 'Moving here is safe.'} ${what} is an action you choose while standing there: Enter the ruins.`;
  let body: string;
  if (!token) {
    const back = extraOf('ruin-back') ? `<span class="tokback">${pictureSvg(extraOf('ruin-back')!, 64, 64)}</span>` : (placeIcon('ruins', 28) || '<span class="ipic ruin">?</span>');
    body = `<div class="rbline"><span class="rbicons">${withHelp(back, 'Ruins token, face down', 'A yellow ruins token. It shows either an altar, where mana buys Fame, or guards who keep a reward. It is turned face up at the next Day, or when a hero enters the ruins.')}</span><span>${kw('Face down. Unknown until the next Day, or until a hero enters: either an altar or guards with a reward.')}</span></div>`;
  } else if (token.kind === 'altar') {
    body = `<div class="rbline"><span class="rbicons">${withHelp(crystalSvg(token.color, 14).repeat(3), `3 ${token.color} mana`, `The altar asks for 3 ${token.color} mana, paid from your mana tokens, crystals or the Source, all at once.`)}</span><span>${kw(`Altar: pay 3 ${token.color} mana here…`)}</span></div>`
      + `<div class="rbline"><span class="rbicons">${withHelp(iconSvg('fame', 16), '7 Fame', 'Fame is your score, and it raises your Level.')}</span><span>${kw('…and gain 7 Fame.')}</span></div>`;
  } else {
    body = `<div class="rbline"><span class="rbicons">${token.enemies.map(groupBack).join('')}</span><span>${kw(`${GuardWords(token.enemies)}. They are drawn face up when a hero enters.`)}</span></div>`
      + `<div class="rbline"><span class="rbicons">${token.rewards.map(rewardIcon).join('')}</span><span>${kw(`Reward: ${rewardWords(token.rewards)}.`)}</span></div>`;
  }
  return `<div class="ruinsafe">${safe}</div><div class="ruinbox" data-ruin="${!token ? 'down' : token.kind}"><b class="rbhead">Ruins rewards</b>${body}</div>`;
}

/**
 * A city's Shields as a table (Sam, 2026-12-06): each hero with a Shield there, by picture and name, the Shields
 * themselves, and the Fame the city will bring that hero when the game is scored: 7 to its leader (the most Shields;
 * on a tie, whoever laid one first) and 4 to every other hero with a Shield there.
 */
export function cityShields(s: GameState, h: Hex): string {
  const held = Object.entries(h.shields ?? {}).map(([id, n]) => ({ p: s.players[Number(id)], n })).filter((x) => x.p && x.n > 0);
  if (!held.length) return '';
  const order = h.shieldOrder ?? [];
  const first = (id: number) => (order.includes(id) ? order.indexOf(id) : 99);
  held.sort((a, b) => b.n - a.n || first(a.p.id) - first(b.p.id));
  const conquered = h.owner !== undefined;
  const leader = h.owner ?? held[0].p.id;
  held.sort((a, b) => Number(b.p.id === leader) - Number(a.p.id === leader));
  const rows = held.map(({ p, n }) => {
    const color = heroColor(p.hero, p.id);
    const mark = inlineSvg(shieldMark(color, 10, p.hero), 15, 24);
    const fame = p.id === leader ? 7 : 4;
    return `<tr class="${p.id === leader ? 'lead' : ''}" data-hero="${p.id}"><td class="who">${heroPortrait(p.hero, color, 22)}<span><b style="color:${color}">${esc(p.name)}</b>${p.id === leader ? `<small>${conquered ? 'Leader' : 'Leading'}</small>` : p.name !== p.hero ? `<small>${esc(p.hero)}</small>` : ''}</span></td><td class="marks" title="${n} Shield${n > 1 ? 's' : ''}">${Array.from({ length: Math.min(n, 6) }, () => mark).join('')}<b>${n}</b></td><td class="fame">${iconSvg('fame', 14)}<b>+${fame}</b></td></tr>`;
  }).join('');
  const about = `<b class="ttitle">Shields on the city</b>${line(kw('A hero lays a Shield for each defender they defeat. When the last defender falls the city is conquered, and the hero with the most Shields is its leader; on a tie, whoever laid a Shield first.'))}${line(kw('When the game is scored, the leader gains 7 Fame for the city and every other hero with a Shield there gains 4. The hero with the most Fame from cities gains 5 more (2 each on a tie).'))}${line(kw('In a conquered city each of your Shields there also counts as 1 Influence.'))}`;
  return `<table class="citytable" data-city="${conquered ? 'conquered' : 'assault'}" ${tip(about)}><tr><th>Hero</th><th>Shields</th><th>Fame at the end</th></tr>${rows}</table>${conquered ? '' : '<small class="citynote dim">Not conquered yet: the Fame is scored only if every defender has fallen by the end of the game.</small>'}`;
}

/** G113: the help of the token(s) lying on a ruins space: what the token is, then the same Ruins rewards box. */
function ruinTokenTip(h: Hex, fight: boolean): string {
  const token = h.ruin!.revealed ? RUIN[h.ruin!.token] : null;
  const title = !token ? 'Ruins token, face down' : token.kind === 'altar' ? `Ruins token: ${token.color} altar` : `Ruins token: ${guardWords(token.enemies).replace(/ \([^)]*\)/g, '')}`;
  return `<b class="ttitle">${esc(title)}</b><div class="ruintip">${ruinBox(h, fight)}</div>`;
}

/** The starting tile's lakes that open onto the sea (G48), by "q,r": filled by coastLakes() as the map is drawn. */
let lakeCoast = new Set<string>();
const SIDES: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
/**
 * G48: the starting tile is the same in every game, so its lakes along the sea are painted into it. Over each such lake the
 * shallows are laid again, clear on the lake's landward side and full where it meets the sea, so lake, shallows and ocean
 * read as one body of water with no hexagon edge between them. Other lakes on the coast keep their own look.
 */
function coastLakes(hexes: Hex[], sea: [number, number][], dusk: string): string {
  lakeCoast = new Set();
  if (!extraOf('tile-sea')) return '';
  const wet = new Set(sea.map(([q, r]) => `${q},${r}`));
  let out = '';
  for (const h of hexes) {
    if (h.terrain !== 'lake' || !h.tileId.startsWith('start')) continue;
    const toward = SIDES.filter(([dq, dr]) => wet.has(`${h.q + dq},${h.r + dr}`)).map(([dq, dr]) => px(h.q + dq, h.r + dr));
    if (!toward.length) continue;
    const k = `${h.q},${h.r}`;
    lakeCoast.add(k);
    const [x, y] = px(h.q, h.r);
    let dx = toward.reduce((a, p) => a + p[0], 0) / toward.length - x;
    let dy = toward.reduce((a, p) => a + p[1], 0) / toward.length - y;
    const n = Math.hypot(dx, dy) || 1; dx /= n; dy /= n;
    const id = `cl-${h.q}_${h.r}`.replace(/-/g, 'm');
    out += `<defs><linearGradient id="g${id}" gradientUnits="userSpaceOnUse" x1="${(x - dx * 26).toFixed(1)}" y1="${(y - dy * 26).toFixed(1)}" x2="${(x + dx * 34).toFixed(1)}" y2="${(y + dy * 34).toFixed(1)}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity=".95"/></linearGradient>`
      + `<mask id="m${id}" maskUnits="userSpaceOnUse" x="${(x - 60).toFixed(1)}" y="${(y - 60).toFixed(1)}" width="120" height="120"><rect x="${(x - 60).toFixed(1)}" y="${(y - 60).toFixed(1)}" width="120" height="120" fill="url(#g${id})"/></mask></defs>`
      + `<g pointer-events="none" mask="url(#m${id})" opacity="${extraOf('tile-ocean') ? '.8' : '.9'}">${fogPatch('tile-sea', h.q, h.r, x, y, dusk)}</g>`;
  }
  return out;
}

/** A small card back beside a heading, for the deck the cards under it come from. */
/** A card seen from its back, as large as a card in a row of cards to buy, with a line saying what it is. */
const cardBack = (deck: string, says: string): string => {
  const key = extraOf(`back-${deck}`);
  return `<div class="face card cardback" title="${esc(says)}">${key ? pictureSvg(key, 120, 168, 'backart') : ''}<span class="cname">${esc(says)}</span></div>`;
};
const deckMark = (...names: string[]): string => names.map((n) => extraOf(`back-${n}`)).filter(Boolean).map((k) => pictureSvg(k!, 15, 21, 'deckmark')).join('');

/**
 * The hero whose walks the map tells of (Sam, 2026-12-30; ways.ts): the one whose hand is on screen, on another's turn
 * as well. Nobody's in a replay, to someone who only watches, or while a flight looks for its landing.
 */
let walker: number | null = null;
const walksOf = (s: GameState): Ways | null => (walker === null || s.phase === 'gameOver' ? null : waysFor(s, walker));
/** What it takes to get to a space or a tile place: the first thing its tip and its panel say, and the last a token there says. */
const wayBox = (w: WayWords | null): string => (w ? `<div class="tway ${w.tone}" data-way="${w.tone}"><b>${iconSvg('move', 15)} ${esc(w.head)}</b>${w.lines.map((l) => `<span>${kw(l)}</span>`).join('')}</div>` : '');
/** `told`: a warning over the tip says already what arriving there starts. */
const wayOf = (s: GameState, k: string, told = false): string => { const w = walksOf(s); return w ? wayBox(wayWords(s, w, k, told)) : ''; };

function hexTip(s: GameState, h: Hex, told = false): string {
  const land = TERRAIN_INFO[h.terrain];
  const pid = walker ?? currentPlayerId(s);
  const cost = pid === null ? null : enterCost(s, s.players[pid], h);
  let title = land.name;
  let out = '';
  if (h.site) {
    title = h.site === 'mine' && h.color ? `${cap(h.color)} crystal mine` : h.site === 'city' && h.color ? `${cap(h.color)} city` : SITE_INFO[h.site].name;
    out += `<div class="tsub">On ${land.name.toLowerCase()}</div>${line(kw(SITE_INFO[h.site].text))}`;
    // A city's bonus to its defenders is a section of its own, while there are defenders (cityinfo.ts).
    if (h.site === 'city' && h.color) out += `${h.owner === undefined ? cityGuards(h.color) : ''}${line(kw(`${cityTrade(h.color)} Its level is ${s.cityLevel}.`))}`;
    if (h.burned) out += line('<i>Burned to the ground. Nothing more can be done here.</i>');
  } else out += line(kw(land.text));
  if (h.ruin) out += `${line(kw(ruinText(h)))}${line(kw('Moving here starts no fight; entering the ruins is a choice you make while standing there.'), 'dim')}`;
  if (h.owner !== undefined) out += line(`Held by <b>${esc(s.players[h.owner].name)}</b>.`);
  const shields = Object.entries(h.shields ?? {}).filter(([, n]) => n > 0);
  if (shields.length) out += line(`Shields: ${shields.map(([id, n]) => `${esc(s.players[Number(id)].name)} ${n}`).join(', ')}`);
  if (h.enemy) out += enemyRow(h.enemy);
  for (const g of h.garrison ?? []) out += g.revealed ? enemyRow(g.enemyId) : `<div class="trow">${tokenPic(g.enemyId, 28, false)}<span>${kw(`Face-down ${GROUP_NAME[ENEMY[g.enemyId].group]}`)}</span></div>`;
  const here = s.players.filter((p) => p.q === h.q && p.r === h.r);
  if (here.length) out += line(`Here: ${here.map((p) => `<b>${esc(p.name)}</b>`).join(', ')}`);
  const closed = closedBy(s, h);
  if (closed) out += line(kw(closed), 'bad');
  if (cost !== null) out += line(kw(`Entering costs ${cost} Move right now.`), 'dim');
  else if (walker === null) out += line('Cannot be entered.', 'dim');
  return `${sceneOf(h)}<b class="ttitle">${esc(title)}</b>${wayOf(s, `${h.q},${h.r}`, told)}${out}`;
}

/**
 * The panel for one map space: everything on it as a list, one row per thing, so that nothing is hidden behind
 * whatever stands in front. Each row explains itself when pointed at, like the thing on the map would.
 */
function hexPanel(s: GameState, legal: Action[]): string {
  const h = inspect ? s.hexes[inspect] : undefined;
  if (!h) { inspectOpen = null; return ''; }
  const k = `${h.q},${h.r}`;
  const land = TERRAIN_INFO[h.terrain];
  const pid = currentPlayerId(s);
  const cost = pid === null ? null : enterCost(s, s.players[walker ?? pid], h);
  const pic = (inner: string): string => `<svg class="art" width="40" height="40" viewBox="-38 -38 76 76">${inner}</svg>`;
  // Under a row, its rules in full. Each highlighted word there can be pointed at for its own meaning.
  const row = (picture: string, name: string, detail: string, about: string, text = '', look = '', under = ''): string =>
    `<div class="irow" ${tip(about)}>${picture}<span><b>${name}</b>${detail ? `<br><small>${detail}</small>` : ''}</span>${look ? `<button class="enclook" data-enc-open="${look}" title="Look it up in the encyclopedia">${bookMark(16)}</button>` : ''}</div>${under}${text ? `<div class="itext">${kw(text)}</div>` : ''}`;
  const rows: string[] = [];
  let siteRow = -1;
  let title = land.name;
  if (h.site) {
    title = h.site === 'mine' && h.color ? `${cap(h.color)} crystal mine` : h.site === 'city' && h.color ? `${cap(h.color)} city` : SITE_INFO[h.site].name;
    // A city's Shields are set out in a table under its row (cityShields), not strung into this line.
    const notes = [h.burned ? 'Burned down' : '', h.owner !== undefined ? `${h.site === 'city' ? 'Conquered · led' : 'Held'} by ${esc(s.players[h.owner].name)}` : '',
      ...(h.site === 'city' ? [] : Object.entries(h.shields ?? {}).filter(([, n]) => n > 0).map(([id, n]) => `${esc(s.players[Number(id)].name)}: ${n} shield${n > 1 ? 's' : ''}`))].filter(Boolean).join(' · ');
    const guards = h.site === 'city' && h.owner === undefined ? cityGuards(h.color) : '';
    const more = `${line(kw(SITE_INFO[h.site].text))}${h.site === 'city' && h.color ? `${guards}${line(kw(`${cityTrade(h.color)} Its level is ${s.cityLevel}.`))}` : ''}${h.burned ? line('<i>Burned to the ground. Nothing more can be done here.</i>') : ''}`;
    siteRow = rows.length;
    rows.push(row(pic(`${siteFillsSpace(h.site) ? '' : hexArt(h.terrain, h.q, h.r)}${siteArt(h.site, h.color, !!h.burned, h.q, h.r)}`), `${placeIcon(h.site, 16)}${esc(title)}`, notes || 'Site', `<b class="ttitle">${placeIcon(h.site, 20)}${esc(title)}</b>${more}`,
      `${SITE_INFO[h.site].text}${h.site === 'city' && h.color ? ` ${cityTrade(h.color)} Its level is ${s.cityLevel}.` : ''}`, `sites:${h.site}`, h.site === 'city' ? `${guards}${cityShields(s, h)}` : ''));
  }
  rows.push(row(pic(hexArt(h.terrain, h.q, h.r) + growthArt(h.terrain, h.q, h.r)), esc(land.name), cost === null ? 'Cannot be entered' : `Terrain · ${cost} Move to enter`,
    `<b class="ttitle">${esc(land.name)}</b>${line(kw(land.text))}${line(cost === null ? 'Cannot be entered.' : kw(`Entering costs ${cost} Move right now.`), 'dim')}`, h.site ? '' : land.text, `terrain:${h.terrain}`));
  for (const g of [...(h.enemy ? [{ enemyId: h.enemy, revealed: true }] : []), ...(h.garrison ?? [])]) {
    const def = ENEMY[g.enemyId];
    rows.push(g.revealed
      ? row(tokenPic(g.enemyId, 40), esc(def.name), `${h.enemy === g.enemyId && !h.site ? 'Rampaging · ' : ''}${def.attack ? `Attack ${ELEMENT[def.attack.element]}${def.attack.value}` : 'Summons'} · Armor ${def.armor} · Fame ${def.fame}`, enemyCard(g.enemyId, undefined, h.garrison?.includes(g as never) ? h.site : undefined), '', `monsters:${g.enemyId}`)
      : row(tokenPic(g.enemyId, 40, false), `Face-down ${GROUP_NAME[ENEMY[g.enemyId].group]}`, 'Which one stays hidden until it is revealed', hiddenTip(g.enemyId, h.garrison?.includes(g as never) ? h.site : undefined), GROUP_INFO[ENEMY[g.enemyId].group], `monsters?group=${ENEMY[g.enemyId].group}`));
  }
  for (const p of s.players.filter((x) => x.q === h.q && x.r === h.r)) {
    rows.push(row(heroPortrait(p.hero, heroColor(p.hero, p.id), 40), esc(p.name), `Hero · Level ${p.level} · Fame ${p.fame}${p.id === pid ? ' · their turn' : ''}`, heroTip(s, p), '', `skills?hero=${p.hero}`));
  }
  const move = legal.find((a) => a.type === 'move' && `${a.q},${a.r}` === k);
  const walkTo = !move && !replay && legal.some((a) => a.type === 'move') ? reachable(s).get(k) : undefined;
  // Going there starts a fight: the panel says so above the button, and the button itself says it too.
  const there = move && !replay ? reachable(s).get(k) : walkTo;
  const fight = there?.fight ? fightWarning(s, k, there) : null;
  const pass = there?.back ? passWarning(s, k, there) : null;
  const closed = closedBy(s, h);
  // Ruins: what lies there, in a box under the site, and that standing there is safe (G40).
  if (h.ruin) rows.splice(siteRow + 1, 0, ruinBox(h, !!fight));
  const opening = k !== inspectOpen && canAnimate();
  inspectOpen = k;
  return `<div class="inspect${tutorial ? ' low' : ''}${opening ? ' opening' : ''}" data-inspect="${k}"><div class="ihead"><b>${esc(title)}</b><button data-inspect-close title="Close (Esc)">✕</button></div>
    ${wayOf(s, k, !!fight || !!pass)}${sceneOf(h)}<div class="irows">${rows.join('')}</div>${rows.length === 1 ? '<small class="dim">Nothing else is here.</small>' : ''}
    ${fight ? `<div class="twarn"><b>${swords(13)} ${esc(fight.head)}</b>${kw(fight.text)}</div>` : ''}
    ${pass ? `<div class="twarn pass"><b>${esc(pass.head)}</b>${kw(pass.text)}</div>` : closed ? `<div class="twarn pass">${kw(closed)}</div>` : ''}
    ${move ? `<button class="primary${fight ? ' danger' : ''}" data-movehere>${fight ? `${swords(12)} Move here and fight` : 'Move here'}${cost !== null ? ` · ${cost} Move` : ''}</button>` : walkTo ? `<button class="primary${fight ? ' danger' : ''}" data-movehere>${fight ? `${swords(12)} Walk here and fight` : 'Walk here'} · ${walkTo.cost} Move in ${walkTo.path.length} steps</button>` : ''}
    <small class="dim">Point at a line for details, or at a highlighted word for what it means.</small></div>`;
}

/** What reaching a level brings, in a few words. Even levels bring new cards and abilities; odd ones make the hero sturdier. Level 1 is what every hero starts with. */
function levelGain(level: number): string {
  if (level === 1) return `at the start: Armor ${levelStats(1).armor}, hand limit ${levelStats(1).handLimit}, a Command token (1 Unit)`;
  if (level % 2 === 0) return 'a Skill of your choice and an Advanced Action';
  const now = levelStats(level);
  const was = levelStats(level - 1);
  return [now.armor !== was.armor ? `Armor ${now.armor}` : '', now.handLimit !== was.handLimit ? `hand limit ${now.handLimit}` : '', `a Command token (${1 + Math.floor((level - 1) / 2)} Units)`].filter(Boolean).join(', ');
}

/** The Fame the next level takes, or null at the top. */
const nextLevelAt = (p: Player): number | null => LEVEL_FAME[p.level] ?? null;

/** How far a hero is from the next level and what it will bring, with the whole ladder below: the level the hero is on is lit. */
function levelTip(p: Player): string {
  const next = nextLevelAt(p);
  const ladder = LEVEL_FAME.map((fame, i) => ({ level: i + 1, fame }))
    .map((x) => `<div class="lv${x.level < p.level ? ' done' : x.level === p.level ? ' on' : ''}"><b>${x.level}</b><span>${x.fame} Fame</span><span>${esc(levelGain(x.level))}</span></div>`).join('');
  return `<b class="ttitle">${esc(p.name)}: Level ${p.level}, ${p.fame} Fame</b>
    ${next === null ? line('The highest level.') : `${line(kw(`Level ${p.level + 1} comes at ${next} Fame: ${Math.max(0, next - p.fame)} more.`))}${line(kw(`It brings ${levelGain(p.level + 1)}.`))}`}
    ${line(kw('A new level is taken at the end of the turn in which your Fame reaches it.'), 'dim')}
    <div class="lvls"><div class="lv head"><b>Level</b><span>At</span><span>Brings</span></div>${ladder}</div>`;
}

/** `warn`: what walking onto their space would mean. It comes first, and the hero then stands small beside the words, so that it is seen. */
function heroTip(s: GameState, p: Player, warn = ''): string {
  const own = deckFor(p.hero).filter((c) => !BASIC_DECK.includes(c)).map((c) => CARDS[c].name);
  // In a set with the hero's whole painting, it heads the panel full width (G27); otherwise the hero stands beside the words.
  const whole = wholeOf(p.hero, 'hero');
  if (whole && !warn) return `${wholeSvg(whole, 'heroscene')}<div><b class="ttitle">${esc(p.name)}</b><div class="tsub">${esc(p.hero)}${p.controller === 'ai' ? ' · computer player' : ''}</div>
    ${heroFacts(s, p, own)}</div>`;
  return `${warn}<div class="trow top">${heroStanding(p.hero, heroColor(p.hero, p.id), warn ? 76 : 104)}<div><b class="ttitle">${esc(p.name)}</b><div class="tsub">${esc(p.hero)}${p.controller === 'ai' ? ' · computer player' : ''}</div>
    ${heroFacts(s, p, own)}</div></div>`;
}
/** A hero's Reputation: what it is, what it is worth to them now, and the whole track with their place marked (G53). */
function reputationTip(p: Player): string {
  const m = reputationModifier(p.reputation);
  const worth = m === null ? 'At -7 locals refuse to deal with you.' : m === 0 ? 'Where you stand now it adds nothing.' : `Where you stand now it ${m > 0 ? 'adds' : 'takes'} ${Math.abs(m)} Influence ${m > 0 ? 'to' : 'from'} your first dealing each turn.`;
  return `<b class="ttitle">Reputation ${p.reputation > 0 ? '+' : ''}${p.reputation}</b>${line(kw(REPUTATION_WORDS))}${reputationTrack(p.reputation)}${line(kw(worth))}${p.ignoreReputation ? line(kw('Arcane Disguise: your Reputation is ignored this turn, neither adding nor taking away.')) : ''}${line(kw('Beating marauders raises it; assaults, plundering and burning lower it.'), 'dim')}`;
}
/**
 * The Influence counter. At a place where the hero can deal with locals, before their first dealing this turn, it
 * shows what they will have there and where it comes from: "Influence 4 (3 from cards, +1 Reputation)" (G53).
 */
function influenceChip(s: GameState, p: Player, attrs: string): string {
  const plain = chip('influence', `Influence ${p.influencePoints}`, 'influence', 'big', attrs);
  if (s.phase !== 'turns' || s.combat || p.interacted || !dealsHere(s, p)) return plain;
  const h = s.hexes[`${p.q},${p.r}`];
  const shields = h.site === 'city' ? h.shields?.[p.id] ?? 0 : 0;
  const m = p.ignoreReputation ? 0 : reputationModifier(p.reputation);
  if (m === null) return chip('influence', `Influence ${p.influencePoints} <small>(they refuse to deal: Reputation -7)</small>`, '', 'big', `${attrs} ${tip(reputationTip(p))}`);
  const parts = [`${p.influencePoints} from cards`, ...(p.ignoreReputation ? ['Reputation ignored'] : m ? [`${m > 0 ? '+' : ''}${m} Reputation`] : []), ...(shields ? [`+${shields} Shield${shields > 1 ? 's' : ''}`] : [])];
  if (parts.length === 1) return plain;
  const total = p.influencePoints + m + shields;
  return chip('influence', `Influence ${total} <small>(${parts.join(', ')})</small>`, '', 'big withrep', `${attrs} ${tip(`${reputationTip(p)}${line(kw(`Here: ${total} Influence to recruit, heal or buy with.`))}`)}`);
}
/** A hero's Level, Fame, Reputation, Armor, hand limit, Units and own cards, line by line. */
function heroFacts(s: GameState, p: Player, own: string[]): string {
  return `${line(kw(`Level ${p.level} · Fame ${p.fame}${nextLevelAt(p) === null ? '' : ` of the ${nextLevelAt(p)} that Level ${p.level + 1} takes`} · Reputation ${p.reputation}`))}${nextLevelAt(p) === null ? '' : line(kw(`Level ${p.level + 1} brings ${levelGain(p.level + 1)}.`), 'dim')}${line(kw(`Armor ${p.armor} · hand limit ${p.handLimit} · ${p.units.length} of ${commandTokens(p)} Units`))}
    ${own.length ? line(`Own cards: ${own.map(esc).join(', ')}`, 'dim') : ''}`;
}



// ---------------------------------------------------------------- G33: the block phase, enemy by enemy

/**
 * Which attacks the player has chosen to take in this block phase, and how: for each, the Units that take it first,
 * in order (by kind, as the rules engine tells Units apart), the hero taking whatever is left. A choice on screen only,
 * until the phase ends; then the damage phase is played out as planned.
 */
type Plan = string[];
let accepted: { key: string; set: Map<number, Plan> } = { key: '', set: new Map() };
/** An attack whose acceptance waits for a second click: it costs the hand. */
let confirming: number | null = null;
/**
 * A card being played that asks which enemy (Chill, Tremor, Whirlwind, Expose…): each enemy that can be picked has its
 * row lit, and the row's one button picks it (Sam, 2026-12-08). Built with the screen; empty when nothing is asked.
 */
let rowPicks = new Map<number, string>();
/** The attack whose damage is being shared out right now, and the Units chosen for it so far. */
let sharing: { enemy: number; steps: Plan } | null = null;
const fightKey = (s: GameState): string => (s.combat ? `${s.round}.${s.turnIndex}.${s.combat.playerId}.${s.combat.enemies.map((e) => e.enemyId).join(',')}.${s.combat.phase}` : '');
function acceptedIn(s: GameState): Map<number, Plan> {
  const key = fightKey(s);
  if (accepted.key !== key) { accepted = { key, set: new Map() }; confirming = null; sharing = null; }
  return accepted.set;
}
/** The phases of a fight, in the order they are played. */
const FIGHT_PHASES: Combat['phase'][] = ['ranged', 'block', 'damage', 'attack'];
/** The phase of the fight that was last on screen; empty outside a fight. */
let phaseShown = '';
/**
 * Choices made on screen (attacks taken, enemies passed over) belong to one visit to one phase. The key they are kept
 * under is the same when Undo goes back to an earlier phase and forward again, and when the same enemies are fought
 * again in the Round; the block phase then found every attack "taken" already and ended by itself, unasked (Sam,
 * 2026-12-29). So once the game stands before the phase they were made in, or outside any fight, they are gone. Every
 * change to the game is drawn, and this comes first when it is (`render`). Returns whether another phase is up now.
 */
function forgetChoices(): boolean {
  const phase = game?.state.combat?.phase;
  const at = phase ? FIGHT_PHASES.indexOf(phase) : -1;
  if (at < FIGHT_PHASES.indexOf('block')) { accepted = { key: '', set: new Map() }; confirming = null; sharing = null; }
  if (at < FIGHT_PHASES.indexOf(skipped.phase)) skipped = { key: '', phase: 'ranged', set: new Set() };
  const moved = phaseShown !== (phase ?? '');
  phaseShown = phase ?? '';
  return moved;
}
/** How the rules engine tells Units apart when damage is assigned: identical Units are one choice. */
const unitKind = (u: Player['units'][number]): string => (u.banner || u.bonded ? `${u.id} ${u.banner ?? ''} ${u.bonded ? 'b' : ''}` : u.id);
/** The damage-phase action that gives the damage to a Unit of this kind, or to the hero when there is none. */
function assignTo(s: GameState, kind: string | undefined): Action {
  const p = s.players[s.combat!.playerId];
  const legal = legalActions(s).filter((a): a is Extract<Action, { type: 'assignDamage' }> => a.type === 'assignDamage');
  return (kind !== undefined && legal.find((a) => a.to >= 0 && unitKind(p.units[a.to]) === kind)) || legal.find((a) => a.to < 0)!;
}

/**
 * The attacks dealt up to and including this one, in the order they land: from rules 8 the order in which the player
 * took them (rulebook, p. 9: the hero picks it), before that the order the enemies stand in.
 */
function damageOrder(s: GameState, plans: Map<number, Plan>, enemy: number): number[] {
  const live = attackers(s.combat!);
  if (s.rules < 8) return live.filter((j) => j === enemy || (j < enemy && plans.has(j)));
  const taken = [...plans.keys()].filter((j) => live.includes(j));
  return plans.has(enemy) ? taken.slice(0, taken.indexOf(enemy) + 1) : [...taken, enemy];
}
/** In the damage phase: the step that brings the attack due next to the front, when another is lined up. */
function nextInOrder(s: GameState, order: Iterable<number>): Action | undefined {
  const c = s.combat;
  if (c?.phase !== 'damage' || !c.damage) return undefined;
  const due = [...order].find((j) => !c.enemies[j].dealt && !c.enemies[j].blocked && !c.enemies[j].noAttack);
  if (due === undefined || due === c.damage.enemy) return undefined;
  return legalActions(s).find((a) => a.type === 'nextAttack' && a.target === due);
}
/** Whether the order attacks land in can change what they do: a Unit can take a blow, or a Skill waits to soften the first. */
const orderMatters = (s: GameState): boolean => s.rules >= 8 && attackers(s.combat!).length > 1 && (unitsCanTake(s) || s.combat!.shrugs.length > 0);

/** What one share of an attack does, as the rules engine plays it. */
interface Share { kind: string | null; before: number; after: number; fate: 'unhurt' | 'wounded' | 'poisoned' | 'destroyed' | null; wounds: number; knockout: boolean }
/**
 * Plays an attack's damage out on a copy of the game, the way the rules engine will once the block phase ends: the
 * attacks before it as planned, then this one's Units in order and, when `finish`, the hero for the rest. Attacks
 * after it, and attacks not yet decided, are left out. (From rules 8 attacks are dealt in the order they were taken.) Returns each share, and the damage still to place when the
 * Units run out of the plan before the damage does (0 when the attack is fully dealt with).
 */
function shareOut(s: GameState, plans: Map<number, Plan>, enemy: number, steps: Plan, finish: boolean): { shares: Share[]; left: number } | null {
  const c0 = s.combat;
  if (!c0 || c0.phase !== 'block') return null;
  let t = structuredClone(s) as GameState;
  const tc = t.combat!;
  const order = damageOrder(s, plans, enemy);
  for (const j of attackers(c0)) if (!order.includes(j)) tc.enemies[j].blocked = true;
  // A stand-in that can always take damage keeps the engine asking, so each share can be seen on its own. It is
  // never chosen.
  const tp = t.players[tc.playerId];
  if (tp.units.length) tp.units.push({ ...tp.units[0], wounds: 0, damaged: false, banner: 'stand-in', bonded: true });
  const end = legalActions(t).find((a) => a.type === 'endPhase');
  if (!end) return null;
  t = applyAction(t, end, true).state;
  const used = new Map<number, number>();
  const shares: Share[] = [];
  for (let guard = 0; guard < 40 && t.combat?.phase === 'damage' && t.combat.damage; guard++) {
    const first = nextInOrder(t, order);
    if (first) t = applyAction(t, first, true).state;
    const d = t.combat!.damage!;
    const plan = d.enemy === enemy ? steps : plans.get(d.enemy) ?? [];
    const n = used.get(d.enemy) ?? 0;
    used.set(d.enemy, n + 1);
    const kind = plan[n];
    if (d.enemy === enemy && kind === undefined && !finish) return { shares, left: d.remaining };
    const a = assignTo(t, kind);
    const p0 = t.players[t.combat!.playerId];
    const hurt = (q: Player, k: string) => q.units.filter((u) => unitKind(u) === k);
    const was = a.type === 'assignDamage' && a.to >= 0 ? hurt(p0, kind!) : [];
    const before = { remaining: d.remaining, wounds: t.combat!.woundsTaken, ko: t.combat!.knockedOut };
    const next = applyAction(t, a, true).state;
    if (d.enemy === enemy) {
      const nc = next.combat;
      const after = nc?.damage?.enemy === enemy ? nc.damage.remaining : 0;
      let fate: Share['fate'] = null;
      if (a.type === 'assignDamage' && a.to >= 0) {
        const now = hurt(next.players[next.combat?.playerId ?? p0.id], kind!);
        const woundsOf = (us: typeof now) => us.reduce((x, u) => x + u.wounds, 0);
        fate = now.length < was.length ? 'destroyed' : woundsOf(now) - woundsOf(was) >= 2 ? 'poisoned' : woundsOf(now) > woundsOf(was) ? 'wounded' : 'unhurt';
      }
      shares.push({ kind: a.type === 'assignDamage' && a.to >= 0 ? kind! : null, before: before.remaining, after, fate,
        wounds: (nc?.woundsTaken ?? before.wounds) - before.wounds, knockout: !!nc?.knockedOut && !before.ko });
    }
    t = next;
  }
  return { shares, left: 0 };
}
/** The Units that could still take part of this attack: unwounded, not already in another plan, of each kind once. */
function freeUnits(s: GameState, plans: Map<number, Plan>, enemy: number, steps: Plan): { kind: string; name: string; armor: number; spare: number }[] {
  const c = s.combat!;
  const p = s.players[c.playerId];
  if (c.unitsNoDamage) return [];
  const booked = [...plans.entries()].filter(([j]) => j !== enemy).flatMap(([, plan]) => plan).concat(steps);
  const out: { kind: string; name: string; armor: number; spare: number }[] = [];
  for (const u of p.units) {
    if (u.wounds > 0 || u.damaged || (c.noUnits && !u.bonded)) continue;
    const kind = unitKind(u);
    const seen = out.find((x) => x.kind === kind);
    if (seen) { seen.spare++; continue; }
    out.push({ kind, name: UNIT[u.id].name, armor: UNIT[u.id].armor, spare: 1 });
  }
  for (const k of booked) { const x = out.find((y) => y.kind === k); if (x) x.spare--; }
  return out.filter((x) => x.spare > 0);
}
/** One share in words: who takes it and what it costs them. */
function shareWords(c: Combat, enemy: number, sh: Share, name: (kind: string) => string): string {
  const paralyze = enemyAbilities(c.enemies[enemy]).includes('paralyze');
  if (sh.kind) {
    const soaked = sh.before - sh.after;
    const what = sh.fate === 'destroyed' ? 'is destroyed (Paralyze destroys a Unit instead of wounding it)'
      : sh.fate === 'poisoned' ? 'takes two Wounds (Poison)' : sh.fate === 'unhurt' ? 'is unhurt (it resists)' : 'is wounded';
    return `${name(sh.kind)} takes ${soaked} and ${what}`;
  }
  return `your hero takes ${sh.before}: ${sh.wounds} Wound${sh.wounds === 1 ? '' : 's'} into your hand${sh.wounds > 0 && paralyze ? ', and Paralyze discards the rest of your hand' : ''}${sh.knockout ? ', a knockout: every other card in your hand is discarded' : ''}`;
}
/** The enemies that will still strike: not defeated, not blocked, with an attack. */
const attackers = (c: Combat): number[] =>
  c.enemies.map((_, i) => i).filter((i) => { const e = c.enemies[i]; return !e.defeated && !e.blocked && !e.noAttack && (enemyAttack(e)?.value ?? 0) > 0; });
/** How much more Block it takes to block an enemy, counted the way the rules count it. */
function blockShort(c: Combat, i: number): number {
  const e = c.enemies[i];
  const attack = enemyAttack(e)!;
  const el = attack.element;
  const halved = (b: string) => (el === 'physical' ? false : el === 'fire' ? !(b === 'ice' || b === 'coldFire') : el === 'ice' ? !(b === 'fire' || b === 'coldFire') : b !== 'coldFire');
  const swift = enemyAbilities(e).includes('swift') && !c.blockIgnoresSwift;
  const needed = (attack.value + (attack.value > 0 ? c.blockPenalty ?? 0 : 0)) * (swift ? 2 : 1);
  let full = 0, half = 0;
  for (const [b, n] of Object.entries(c.points.block)) if (halved(b)) half += n; else full += n;
  return Math.max(1, needed - full - Math.floor(half / 2));
}
/**
 * What an enemy's attack does if it is not blocked, as the rules engine works it out (damagePreview, from Game
 * Rules): its damage (Brutal doubled) and the Wounds at the hero's Armor, after any damage the hero shrugs off.
 */
function hurtOf(s: GameState, i: number): { damage: number; wounds: number } {
  const a = damagePreview(s)?.attacks.find((x) => x.enemy === i);
  return a ? { damage: a.damage, wounds: a.wounds } : { damage: 0, wounds: 0 };
}
/** Whether a Unit could take some of the damage instead of the hero. */
const unitsCanTake = (s: GameState): boolean => !!damagePreview(s)?.unitsCanTake;
/** Whether, with this attack and those already accepted, the Wounds this fight reach the hand limit. */
function knocksOut(s: GameState, i: number, taken: Map<number, Plan>): boolean {
  const left = damagePreview(s)?.woundsToKnockout ?? Infinity;
  const others = [...taken.keys()].filter((j) => j !== i && attackers(s.combat!).includes(j)).reduce((n, j) => n + hurtOf(s, j).wounds, 0);
  return others + hurtOf(s, i).wounds >= left;
}
/** A warning line: its trait in bold, then what it does, with the game's terms explained. */
const said = (trait: string, text: string): string => `<b>${kw(trait)}</b>: ${kw(text)}`;
/** The traits worth a warning when an enemy is not blocked, in plain words, worst first. */
function dangers(p: Player, c: Combat, i: number, ko: boolean, damage: number): { loud: boolean; lines: string[] } {
  const e = c.enemies[i];
  const traits = enemyAbilities(e);
  const lines: string[] = [];
  let loud = false;
  if (e.summonedId) lines.push(`The ${esc(ENEMY[e.summonedId].name)} it summoned attacks in its place.`);
  if (traits.includes('paralyze')) { loud = true; lines.push(said('Paralyze', 'one Wound and your whole hand is discarded, leaving nothing to attack with. A Unit given this damage is destroyed, not wounded.')); }
  if (ko) { loud = true; lines.push(said('Knockout', `the Wounds this fight would reach your hand limit of ${p.handLimit}, and every other card in your hand is discarded.`)); }
  if (traits.includes('poison')) lines.push(said('Poison', 'each Wound also puts a Wound in your discard pile; a Unit it wounds takes two.'));
  if (traits.includes('brutal')) lines.push(said('Brutal', `its damage is doubled, to ${damage}.`));
  if (traits.includes('cumbersome') && p.movePoints > 0) lines.push(said('Cumbersome', `your ${p.movePoints} Move can still weaken its attack, 1 for each Move, before this phase ends; Move is lost after blocking.`));
  return { loud, lines };
}
/**
 * The Take button's words (G98): the whole cost, as the rules engine plays it. Wounds into the hand; with Poison as many
 * again into the discard pile; with Paralyze the rest of the hand is discarded too; with Brutal the damage shows doubled.
 * Where a Unit could take some of it, the hero's share is the most it can be.
 */
function takeLabel(damage: number, wounds: number, traits: string[], units: boolean, ko: boolean): string {
  const n = (k: number) => `${k} Wound${k === 1 ? '' : 's'}`;
  const upto = units ? 'up to ' : '';
  let cost = `${upto}${n(wounds)} in hand`;
  if (traits.includes('poison') && wounds) cost += ` + ${upto}${wounds} in discard (Poison)`;
  if (traits.includes('paralyze') && wounds) cost += ', and the rest of your hand is discarded (Paralyze)';
  const more = [ko ? 'knockout' : '', units ? 'less if a Unit takes it' : ''].filter(Boolean).join('; ');
  return `Take ${damage} damage${traits.includes('brutal') ? ' (doubled: Brutal)' : ''} → ${cost}${more ? ` (${more})` : ''}`;
}
/**
 * What a Unit's Attacks and Blocks gain as things stand, for its card (Sam, 2026-12-07): the rules' own figure, and
 * in words where it comes from. Into the Heat is this combat's; the rest is a Banner of Glory or a rival's Wolf's Howl.
 */
function boostOf(s: GameState, p: Player, u: Player['units'][number]): UnitBoost {
  // Into the Heat is the fighting hero's: another hero's Units, looked at during that fight, gain nothing from it.
  const mine = s.combat?.playerId === p.id;
  const heat = mine ? s.combat!.unitBonus : 0;
  const n = unitBonus(s, p, u) - (mine ? 0 : s.combat?.unitBonus ?? 0);
  const other = n - heat;
  const parts = [heat ? `Into the Heat: +${heat} this combat` : '', other > 0 ? `a Banner of Glory: +${other}` : other < 0 ? `a rival's Wolf's Howl: −${-other}` : ''].filter(Boolean);
  return { n, why: `${parts.join('; ')}. Every Attack and Block this Unit gives counts that much ${n < 0 ? 'less' : 'more'}.` };
}
/**
 * How one attacking enemy stands in the block phase: the Block action if there is Block enough, what taking its attack
 * costs, and the warnings that go with it. The enemy's bar is the control (Sam, 2026-12-07); the fight's table keeps
 * the warnings and, after Take, the choice of who takes the damage.
 */
function defendState(s: GameState, p: Player, c: Combat, i: number, legal: Action[]) {
  const taken = acceptedIn(s);
  const block = legal.find((a) => a.type === 'block' && a.target === i);
  const { damage, wounds } = hurtOf(s, i);
  const units = unitsCanTake(s);
  const ko = knocksOut(s, i, taken);
  const warn = dangers(p, c, i, ko, damage);
  const name = (kind: string) => UNIT[kind.split(' ')[0]]?.name ?? kind;
  const planned = taken.get(i);
  const result = planned ? shareOut(s, taken, i, planned, true) : null;
  // With no Unit to share it, the hero takes it all and there are no shares to list: the Wounds are named all the same.
  // With several attacks taken, each says when it lands, where that can matter (rules 8).
  const order = orderMatters(s) ? [...taken.keys()].filter((j) => attackers(c).includes(j)) : [];
  const lands = order.length > 1 && order.includes(i) ? ` · lands ${['first', 'second', 'third', 'fourth', 'fifth', 'sixth'][order.indexOf(i)] ?? 'last'}` : '';
  const label = planned && result
    ? `Taken: ${result.shares.length ? result.shares.map((sh) => (sh.kind ? `${name(sh.kind)} ${sh.fate === 'destroyed' ? 'destroyed' : sh.fate === 'unhurt' ? 'unhurt' : 'wounded'}` : `${sh.wounds} Wound${sh.wounds === 1 ? '' : 's'}`)).join(', ') : `${wounds} Wound${wounds === 1 ? '' : 's'}`}${lands}`
    : takeLabel(damage, wounds, enemyAbilities(c.enemies[i]), units, ko);
  return { block, damage, wounds, ko, units, warn, name, planned, label, isTaken: taken.has(i), asking: sharing?.enemy === i };
}
/**
 * The hero's Units that resist an enemy's attack and are free to take it (Sam, 2026-12-07): offered under the enemy's
 * bar as soon as the block phase shows it, each saying what comes of it, so that nobody has to accept the attack first
 * to find out a Unit could shrug it off. One click gives the attack to that Unit. `unhurt`: it takes the whole attack
 * and comes out of it unhurt, its resistance soaking it up; such a Unit is the first choice offered (Sam, 2026-12-08).
 */
function resistUnits(s: GameState, c: Combat, i: number): { kind: string; unhurt: boolean; html: string }[] {
  const p = s.players[c.playerId];
  const attack = enemyAttack(c.enemies[i]);
  if (!attack) return [];
  const taken = acceptedIn(s);
  const name = (kind: string) => UNIT[kind.split(' ')[0]]?.name ?? kind;
  return freeUnits(s, taken, i, []).flatMap((u) => {
    const unit = p.units.find((x) => unitKind(x) === u.kind && x.wounds === 0 && !x.damaged);
    if (!unit || !unitResists(p, unit, attack.element)) return [];
    const plan = [u.kind];
    // When no other Unit could take what this one leaves, the hero takes it at once: the button says so.
    const last = !freeUnits(s, taken, i, plan).length;
    const r = shareOut(s, taken, i, plan, last);
    if (!r || !r.shares.length) return [];
    const said = r.shares.map((sh, n) => (n === 0 ? cap(shareWords(c, i, sh, name)) : `then ${shareWords(c, i, sh, name)}`)).join('; ');
    const rest = r.left > 0 ? `; ${r.left} left to place` : '';
    const costly = r.shares.some((sh) => sh.knockout || sh.fate === 'destroyed');
    const unhurt = r.left === 0 && r.shares.every((sh) => (sh.kind ? sh.fate === 'unhurt' : sh.wounds === 0));
    return [{ kind: u.kind, unhurt, html: `<button class="cerowbtn unit${unhurt ? ' unhurt' : ''}${costly ? ' danger' : ''}" data-take-unit="${i}" data-kind="${esc(u.kind)}">${buttonIcon('unit')}<span class="rbt"><b>${esc(u.name)}${u.spare > 1 ? ` (one of ${u.spare})` : ''} takes it</b><small>${kw(`${said}${rest}.`)}</small></span></button>` }];
  });
}
/**
 * After Take, where Units could share the damage: who takes it, one share at a time, each choice saying what it will
 * cost as the rules engine works it out. The hero takes whatever is left.
 */
function takeChooser(s: GameState, c: Combat, i: number, name: (kind: string) => string): string {
  const taken = acceptedIn(s);
  const steps = sharing!.steps;
  const now = shareOut(s, taken, i, steps, false);
  const left = now?.left ?? 0;
  const enemyName = esc(ENEMY[c.enemies[i].summonedId ?? c.enemies[i].enemyId].name);
  const done = now?.shares.map((sh) => `<div class="tkdone">✓ ${kw(`${cap(shareWords(c, i, sh, name))}.`)}</div>`).join('') ?? '';
  const option = (kind: string | null, title: string): string => {
    const plan = kind === null ? steps : [...steps, kind];
    // When no other Unit could take what this one leaves, the hero takes it at once: the button says so.
    const last = kind === null || !freeUnits(s, taken, i, plan).length;
    const r = shareOut(s, taken, i, plan, last);
    const mine = r?.shares.slice(steps.length) ?? [];
    if (!r || !mine.length) return '';
    const said = mine.map((sh, n) => (n === 0 ? cap(shareWords(c, i, sh, name)) : `then ${shareWords(c, i, sh, name)}`)).join('; ');
    const rest = r.left > 0 ? `; ${r.left} left to place` : '';
    const paralyze = enemyAbilities(c.enemies[i]).includes('paralyze');
    const costly = mine.some((sh) => sh.knockout || sh.fate === 'destroyed' || (!sh.kind && sh.wounds > 0 && paralyze));
    return `<button class="tk${costly ? ' danger' : ''}" data-take-to="${kind === null ? '' : esc(kind)}"><b>${buttonIcon(kind === null ? 'wound' : 'unit')}${title}</b><span>${kw(`${said}${rest}.`)}</span></button>`;
  };
  const units = freeUnits(s, taken, i, steps);
  const heroLine = option(null, 'Your hero');
  const unitLines = units.map((u) => option(u.kind, `${esc(u.name)}${u.spare > 1 ? ` (one of ${u.spare})` : ''} · Armor ${u.armor}`)).join('');
  const head = steps.length ? `${left} damage from ${enemyName} left: who takes it?` : `${left || hurtOf(s, i).damage} damage from ${enemyName}: who takes it?`;
  return `<div class="takechoice"><b class="tkhead">${head}</b>${done}${heroLine}${unitLines}
    <div class="tkfoot"><small class="dim">A Unit takes a Wound and its Armor's worth of the damage; a Unit that resists the attack takes its Armor off first and is only wounded if damage is left. Each Unit takes damage once in a fight.${orderMatters(s) ? ' Attacks land in the order you take them.' : ''}</small><button class="tkcancel" data-take-cancel>${buttonIcon('cancel')}Cancel</button></div></div>`;
}
/** In the damage phase, the same warnings beside the choice of who takes the attack: the hero or a Unit. */
function damageWarning(p: Player, c: Combat): string {
  if (c.phase !== 'damage' || !c.damage) return '';
  const warn = dangers(p, c, c.damage.enemy, false, c.damage.remaining);
  return warn.lines.length ? `<div class="dangers${warn.loud ? ' loud' : ''}">${warn.lines.map((l) => `<div>${l}</div>`).join('')}</div>` : '';
}
/** Once every attacking enemy is defended or accepted, the block phase ends by itself (not in the tutorial). */
function settleBlock(): void {
  const s = game?.state;
  const c = s?.combat;
  if (!s || !c || c.phase !== 'block' || tutorial) return;
  const taken = acceptedIn(s);
  if (sharing || attackers(c).some((i) => !taken.has(i))) return;
  const plans = new Map(taken);
  const end = legalActions(s).find((a) => a.type === 'endPhase');
  if (!end) return;
  perform(end);
  // The damage phase as planned: each attack's Units in order, then the hero for the rest.
  const used = new Map<number, number>();
  for (let guard = 0; guard < 40; guard++) {
    const first = game && nextInOrder(game.state, plans.keys());
    if (first) perform(first);
    const t = game?.state;
    const d = t?.combat?.phase === 'damage' ? t.combat.damage : null;
    if (!t || !d || !plans.has(d.enemy)) break;
    const n = used.get(d.enemy) ?? 0;
    used.set(d.enemy, n + 1);
    perform(assignTo(t, plans.get(d.enemy)![n]));
  }
}

/**
 * The enemies passed over in this Ranged & Siege or Attack phase (Sam, 2026-12-08): "Skip X", "Let X live". A choice on
 * screen only, as the attacks taken in the block phase are; it is undone by clicking it again.
 */
let skipped: { key: string; phase: Combat['phase']; set: Set<number> } = { key: '', phase: 'ranged', set: new Set() };
function skippedIn(s: GameState): Set<number> {
  const key = fightKey(s);
  if (skipped.key !== key) skipped = { key, phase: s.combat?.phase ?? 'ranged', set: new Set() };
  return skipped.set;
}
/** The enemies still to be dealt with in the phase being played: each has its own choice on the combat screen. */
function unsettledIn(s: GameState): number[] {
  const c = s.combat;
  if (!c) return [];
  if (c.phase === 'block') { const taken = acceptedIn(s); return attackers(c).filter((i) => !taken.has(i)); }
  if (c.phase === 'ranged' || c.phase === 'attack') { const passed = skippedIn(s); return c.enemies.map((_, i) => i).filter((i) => !c.enemies[i].defeated && !passed.has(i)); }
  return [];
}
/**
 * Once every enemy of the phase is dealt with (defeated or passed over; blocked or its attack taken), the phase ends by
 * itself, and a block phase left with no attack in it ends as well (Sam, 2026-12-08). Not in the tutorial, whose steps
 * end each phase.
 */
function settleFight(): void {
  for (let guard = 0; guard < 4; guard++) {
    const s = game?.state;
    const c = s?.combat;
    if (tutorial) return lessonRest();
    if (!s || !c) return;
    const phase = c.phase;
    if (phase === 'block') settleBlock();
    else if (phase === 'ranged' || phase === 'attack') {
      if (unsettledIn(s).length) return;
      const end = legalActions(s).find((a) => a.type === 'endPhase');
      if (!end) return;
      perform(end);
    } else return;
    if (game?.state.combat?.phase === phase) return;
  }
}

/** How far past the land the view may be dragged, at most: about three spaces (G26). */
const mapSlack = (): number => 3 * geo().column;

/**
 * The stretch of land to draw for a view: the view itself and up to a panel's width and height more on every side, as
 * far as it can be dragged. A large panel, or one zoomed far in, gets less, since a browser keeps only so much ready.
 */
function drawWindow(b: number[], scale: number): number[] {
  const widest = Math.max(mapBox.w, mapBox.h * (b[2] / b[3])) * 1.1;
  const [mx, my] = [mapBox.x + mapBox.w / 2, mapBox.y + mapBox.h / 2];
  const rx = Math.max(mapBox.w, widest) / 2 + mapSlack();
  const ry = Math.max(mapBox.h, widest * (b[3] / b[2])) / 2 + mapSlack();
  const room = 2.6 * Math.max(1, window.innerWidth * window.innerHeight);
  for (let pad = 1; ; pad -= 0.25) {
    const x0 = Math.min(b[0], Math.max(b[0] - b[2] * pad, mx - rx)), x1 = Math.max(b[0] + b[2], Math.min(b[0] + b[2] * (1 + pad), mx + rx));
    const y0 = Math.min(b[1], Math.max(b[1] - b[3] * pad, my - ry)), y1 = Math.max(b[1] + b[3], Math.min(b[1] + b[3] * (1 + pad), my + ry));
    if (pad <= 0 || (x1 - x0) * (y1 - y0) * scale * scale <= room) return [x0, y0, x1 - x0, y1 - y0];
  }
}

const holds = (win: number[], b: number[]): boolean => b[0] >= win[0] - 0.5 && b[1] >= win[1] - 0.5 && b[0] + b[2] <= win[0] + win[2] + 0.5 && b[1] + b[3] <= win[1] + win[3] + 0.5;

/** Draw the stretch of land `win` at a scale (screen pixels per map unit). This is the costly step: every picture in it is painted anew. */
function drawMap(el: HTMLElement, win: number[], scale: number, pw: number, ph: number, roomy: boolean): void {
  el.setAttribute('viewBox', win.map((n) => n.toFixed(3)).join(' '));
  el.style.width = `${(win[2] * scale).toFixed(3)}px`;
  el.style.height = `${(win[3] * scale).toFixed(3)}px`;
  drawnMap = { el, win, scale, pw, ph, roomy };
}

/**
 * Show the part `b` of the land in the map's panel. The painted map is costly to draw, so moving it does not draw it
 * again: when it sets off, more land than the panel shows is drawn once, and the finished picture is slid behind the
 * panel, which the graphics card does by itself. A change of scale stretches that picture too. Once it rests, just what
 * the panel shows is drawn, at its true size, so a still map is sharp and its small animations cost no more than they must.
 */
function showView(el: HTMLElement, wrap: HTMLElement, b: number[], moving = false): void {
  shownBox = b;
  const [pw, ph] = [wrap.clientWidth, wrap.clientHeight];
  // With no panel to measure there is nothing to slide: the picture is simply pointed at the view.
  if (!(pw > 0 && ph > 0)) { el.setAttribute('viewBox', b.map((n) => n.toFixed(1)).join(' ')); return; }
  const scale = Math.min(pw / b[2], ph / b[3]);
  // What the whole panel shows, when its shape is not quite the view's.
  const seen = [b[0] + (b[2] - pw / scale) / 2, b[1] + (b[3] - ph / scale) / 2, pw / scale, ph / scale];
  placeAsk(wrap, seen, scale);
  // Corners are put on a whole pixel of the screen, wherever the panel itself begins: half a pixel off, all would be blurred.
  const dpr = window.devicePixelRatio || 1;
  const panel = wrap.getBoundingClientRect();
  const snap = (v: number, across: boolean) => { const from = across ? panel.left + wrap.clientLeft : panel.top + wrap.clientTop; return +(Math.round((from + v) * dpr) / dpr - from).toFixed(4); };
  if (!moving) {
    drawMap(el, seen, scale, pw, ph, false);
    el.style.transform = 'none';
    if (!landHolds(seen, scale)) layLand(wrap, drawWindow(seen, scale), scale);
    slideLand(seen[0], seen[1], scale, snap);
    // In a quiet moment land is laid on every side again, so that the next movement can set off at once.
    readyLand(wrap, () => (shownBox === b && !wrap.classList.contains('moving') ? [drawWindow(seen, scale), scale] : null), () => slideLand(seen[0], seen[1], scale, snap));
    return;
  }
  let d = drawnMap;
  if (!d || d.el !== el || !d.roomy || !holds(d.win, seen)) { drawMap(el, drawWindow(seen, scale), scale, pw, ph, true); d = drawnMap!; }
  if (!landHolds(seen)) layLand(wrap, drawWindow(seen, scale), scale);
  const k = scale / d.scale;
  const [tx, ty] = [snap((d.win[0] - seen[0]) * scale, true), snap((d.win[1] - seen[1]) * scale, false)];
  el.style.transform = `translate(${tx}px, ${ty}px)${Math.abs(k - 1) < 1e-4 ? '' : ` scale(${k.toFixed(5)})`}`;
  slideLand(seen[0], seen[1], scale, snap);
  wrap.classList.add('moving');
  restMap();
}

/**
 * A moment after the last movement the map rests: it is drawn as it is seen, and its small steady animations, held while
 * it moved, go on. The moment is counted from when the movement was on the screen: on a slow computer the first step
 * takes a while to draw, and a rest in the middle of a drag or a turn of the wheel would have it all drawn again.
 */
function restMap(): void {
  const run = ++restRun;
  if (restTimer) clearTimeout(restTimer);
  restTimer = null;
  const wait = () => {
    if (run === restRun) restTimer = setTimeout(() => {
      restTimer = null;
      const wrap = document.querySelector<HTMLElement>('.mapwrap');
      const el = document.getElementById('map');
      wrap?.classList.remove('moving');
      if (wrap && el && shownBox) showView(el, wrap, shownBox);
      restHexOver();
      restHeroLink();
    }, 250);
  };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(wait));
  else wait();
}

/**
 * Point the map's window at the right part of the land, and wire up zooming and dragging. `smooth` glides there;
 * `moving` is one step of a drag or of the wheel, with more to come.
 */
function applyView(smooth = false, moving = false): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  const svg = document.getElementById('map');
  if (!wrap || !svg) return;
  const aspect = wrap.clientWidth > 0 && wrap.clientHeight > 0 ? wrap.clientWidth / wrap.clientHeight : 1.5;
  const fitW = Math.max(mapBox.w, mapBox.h * aspect);
  if (view.auto) {
    // A small map is shown whole; a large one is shown around the hero whose turn it is.
    const near = Math.max(11 * geo().column, geo().closeUp * aspect);
    // The lesson's last chapter points at places all over the land.
    const all = !!tutorial && !replay && !!TUTORIAL[tutorial.i].wholeMap;
    if (all || fitW <= near * 1.25) view = { auto: true, cx: mapBox.x + mapBox.w / 2, cy: mapBox.y + mapBox.h / 2, w: fitW };
    else view = { auto: true, cx: focus[0], cy: focus[1], w: near };
  }
  view.w = Math.max(4 * geo().column, Math.min(fitW * 1.1, view.w));
  const h = view.w / aspect;
  // The view may be dragged a little past each edge of the map (G26): by a third of the view, at most about three
  // spaces, so the edge and some of what lies beyond it can be seen, and most of the view always shows the map.
  // A space shown from the log may always stand in the middle.
  const [atX, atY] = view.at ? spaceAt(view.at) : [view.cx, view.cy];
  const within = (c: number, lo: number, size: number, span: number, at: number) => {
    const slack = Math.min(span / 3, mapSlack());
    const [min, max] = span >= size ? [lo + size / 2, lo + size / 2] : [lo + span / 2, lo + size - span / 2];
    return Math.max(Math.min(min - slack, view.at ? at : Infinity), Math.min(Math.max(max + slack, view.at ? at : -Infinity), c));
  };
  view.cx = within(view.cx, mapBox.x, mapBox.w, view.w, atX);
  view.cy = within(view.cy, mapBox.y, mapBox.h, h, atY);
  const target = [view.cx - view.w / 2, view.cy - h / 2, view.w, h];
  const run = ++camRun;
  const from = shownBox;
  if (!smooth || !from || !canAnimate() || typeof requestAnimationFrame !== 'function' || from.every((v, i) => Math.abs(v - target[i]) < 0.5)) return showView(svg, wrap, target, moving);
  // Glide from the window that was showing to the new one. All the land passed on the way is drawn first, at the scale
  // the glide ends at, so that nothing is drawn anew while it runs.
  const scale = Math.min(wrap.clientWidth / target[2], wrap.clientHeight / target[3]);
  if (scale > 0) {
    const a = drawWindow(target, scale);
    const [x, y] = [Math.min(a[0], from[0]), Math.min(a[1], from[1])];
    const way = [x, y, Math.max(a[0] + a[2], from[0] + from[2]) - x, Math.max(a[1] + a[3], from[1] + from[3]) - y];
    if (way[2] * way[3] * scale * scale <= 4 * window.innerWidth * window.innerHeight) drawMap(svg, way, scale, wrap.clientWidth, wrap.clientHeight, true);
  }
  showView(svg, wrap, from, true);
  const began = performance.now();
  const frame = (t: number) => {
    const el = document.getElementById('map');
    if (run !== camRun || !el) return;
    // A frame can carry a time from before the glide began (a page that was not being drawn): counted as its start, or
    // the window would fly off the map.
    const k = Math.max(0, Math.min(1, (t - began) / 340));
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    showView(el, wrap, from.map((v, i) => v + (target[i] - v) * e), true);
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  // Where frames come late or not at all, the glide still ends where it was going.
  setTimeout(() => { const el = document.getElementById('map'); if (run === camRun && el && shownBox !== target) { camRun++; showView(el, wrap, target, true); } }, 420);
}

/**
 * A space named in the log was clicked (Sam, 2026-12-28): the map goes there, at the scale it has, and the space is
 * selected, as by a click on it. What stands over the map makes way: the combat screen is put away as its Hide button
 * does (Combat: show brings it back), and a card pile or an offer closes. A replay stops there until it is played on.
 * `s` is the game as it is on screen.
 */
function showPlace(k: string, s: GameState): void {
  if (!s.hexes[k]) return;
  if (s.combat) combatHidden = fightId(s);
  pile = null; pileHero = null;
  recruiting = null; buying = null; learningOpen = false; preparing = false; daring = null; asking = null;
  if (replay && replay.k < replay.rec.steps.length) {
    if (replayTimer) clearTimeout(replayTimer);
    replay.paused = true;
  }
  inspect = k;
  const [cx, cy] = spaceAt(k);
  view = { ...view, auto: false, cx, cy, at: k };
  render(replay ? null : 350);
  // Where the page itself scrolls (a narrow window has the log far below the map), the map comes into sight.
  document.querySelector<HTMLElement>('.mapwrap')?.scrollIntoView?.({ block: 'nearest' });
}

function zoom(factor: number, at?: { x: number; y: number }, moving = false): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  const h = view.w * (rect.height / Math.max(1, rect.width));
  // Keep the point under the pointer where it is while the scale changes.
  const fx = at ? (at.x - rect.left) / rect.width - 0.5 : 0;
  const fy = at ? (at.y - rect.top) / rect.height - 0.5 : 0;
  const before = view.w;
  view.auto = false;
  view.w *= factor;
  applyView(false, moving);
  const ratio = 1 - view.w / before;
  view.cx += fx * before * ratio;
  view.cy += fy * h * ratio;
  applyView(false, moving);
}

function wireMap(): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  if (!wrap) return;
  // The land's own picture has just come under the map: it is laid as the map lies.
  wrap.addEventListener('landready', () => { const el = document.getElementById('map'); if (el && wrap.contains(el) && shownBox && drawnMap?.el === el) showView(el, wrap, shownBox); });
  pictureLand(wrap);
  if (artSet()) stillMap();
  drawHexOver();
  applyView(true);
  drawHeroLink();
  // The panel changes size (the window, or a border dragged): the same land is drawn to fit it.
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => {
    const el = document.getElementById('map');
    if (!el || !wrap.contains(el) || !shownBox || (drawnMap?.el === el && drawnMap.pw === wrap.clientWidth && drawnMap.ph === wrap.clientHeight)) return;
    drawnMap = null;
    showView(el, wrap, shownBox);
  }).observe(wrap);
  // G115: the wheel zooms the map only over the map itself. Over anything shown on top of it (the combat screen,
  // the cards in play, a band, a pop-up) it scrolls that, and never reaches the map.
  wrap.addEventListener('wheel', (e) => { const t = e.target as Element; if (t !== wrap && !t.closest('#map')) return; if (t.closest('.inspect, .pileview')) return; e.preventDefault(); zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, { x: e.clientX, y: e.clientY }, true); }, { passive: false });
  let start: { x: number; y: number; cx: number; cy: number; id: number } | null = null;
  // Pressing on the map is the map's (G45): the browser neither starts its own drag of selected text nor starts or
  // extends a selection, so the drag always pans and any selected text stays as it was. Once the pointer has moved
  // far enough to be a drag, the map takes it, so the pan goes on even off the map; a mere click keeps its target.
  wrap.addEventListener('pointerdown', (e) => {
    if ((e.target as Element).closest('.mapctl, .inspect, .tileask, .coach, .pileview, .combatscreen, input, select, textarea')) return;
    if (e.button !== 0) return;
    e.preventDefault();
    start = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy, id: e.pointerId };
    dragged = false;
  });
  wrap.addEventListener('dragstart', (e) => { if (!(e.target as Element).closest('.inspect, .coach, .pileview')) e.preventDefault(); });
  wrap.addEventListener('pointermove', (e) => {
    if (!start || !(e.buttons & 1) && e.pointerType === 'mouse') { start = null; return; }
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    if (!dragged) { try { wrap.setPointerCapture(start.id); } catch { /* the pointer is already gone */ } }
    dragged = true;
    const scale = view.w / Math.max(1, wrap.clientWidth);
    view.auto = false;
    view.cx = start.cx - dx * scale;
    view.cy = start.cy - dy * scale;
    applyView(false, true);
  });
  const end = () => { if (start && wrap.hasPointerCapture?.(start.id)) wrap.releasePointerCapture(start.id); start = null; };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  wrap.querySelectorAll<HTMLElement>('[data-turn]').forEach((b) => {
    b.onclick = (e) => { if (e.detail < 2) turnMap(Number(b.dataset.turn) as -1 | 0 | 1); };
    b.ondblclick = () => turnMap(0);
  });
  // The numbers of tiles left do nothing but explain themselves, to the keyboard as to the pointer.
  wrap.querySelectorAll<HTMLElement>('[data-tilesleft]').forEach((b) => {
    // (Only where the keyboard brought the focus: a click or a tap has its own ways with tips, and must not put away the next one.)
    b.onfocus = () => { if (!b.matches(':focus-visible')) return; showTip(b); b.onblur = () => { b.onblur = null; hideTips(); }; };
  });
  wrap.querySelectorAll<HTMLElement>('[data-zoom]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.zoom!;
    if (k === 'in') zoom(1 / 1.3);
    else if (k === 'out') zoom(1.3);
    else if (k === 'fit') { view = { auto: false, cx: mapBox.x + mapBox.w / 2, cy: mapBox.y + mapBox.h / 2, w: 1e9 }; applyView(); }
    else { view.auto = true; applyView(); }
  }));
}

/** The side two neighbouring spaces share: the two corners of the first that lie nearest the second. */
function sharedSide(a: [number, number], b: [number, number]): string {
  const [p, q] = geo().shape.map(([dx, dy]) => [a[0] + dx, a[1] + dy]).sort((u, v) => Math.hypot(u[0] - b[0], u[1] - b[1]) - Math.hypot(v[0] - b[0], v[1] - b[1]));
  return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
}

/**
 * The paper map around the known world (G14): an old cartographer's sketch that fills everything beyond the ocean.
 * It lies in map coordinates, so it pans, zooms and turns with the land, and reaches far enough that dragging past the
 * edge (G26) never finds its end. By night it is lit as if by a lamp: dimmer and cooler, not lost.
 */
function paperArt(box: number[], night: boolean): string {
  const paper = extraOf('tile-paper');
  if (!paper) return '';
  const far = Math.max(box[2], box[3]) * 2 + 400;
  const area = `x="${(box[0] - far).toFixed(0)}" y="${(box[1] - far).toFixed(0)}" width="${(box[2] + far * 2).toFixed(0)}" height="${(box[3] + far * 2).toFixed(0)}"`;
  return `<g class="paper" pointer-events="none"><rect ${area} fill="url(#gp-${paper})"/>${night ? `<rect ${area} fill="#141a3c" opacity=".46"/>` : ''}</g>`;
}

/**
 * The dark ocean (G6): a soft-edged patch of deep water on every ocean space, like the ground's own patches, so its
 * outer edge melts into the paper map; and round that edge, a thin wavering ink line, as a cartographer marks where
 * the known sea ends. No filters: the soft edge comes from the same painted masks the ground uses, so panning and
 * zooming stay quick.
 */
function oceanArt(spaces: [number, number][], land: Set<string>, dusk: string): string {
  if (!extraOf('tile-ocean') || !spaces.length) return '';
  const all = new Set(spaces.map(([q, r]) => `${q},${r}`));
  // Only the spaces on the outer edge need a soft patch; the rest are plain spaces of deep water, which are cheap to draw.
  const deep = `url(#gp-${extraOf('tile-ocean')})`;
  const inner = (q: number, r: number) => neighbors(q, r).every(([nq, nr]) => all.has(`${nq},${nr}`));
  const big = (x: number, y: number) => geo().shape.map(([dx, dy]) => `${(x + dx * 1.04).toFixed(1)},${(y + dy * 1.04).toFixed(1)}`).join(' ');
  const open = spaces.filter(([q, r]) => !land.has(`${q},${r}`));
  const plain = open.filter(([q, r]) => inner(q, r)).map(([q, r]) => `<polygon points="${big(...px(q, r))}"/>`).join('');
  const patches = `<g fill="${deep}">${plain}</g>${dusk ? `<g ${dusk}>${plain}</g>` : ''}` + open.filter(([q, r]) => !inner(q, r)).map(([q, r]) => fogPatch('tile-ocean', q, r, ...px(q, r), dusk)).join('');
  const edge: [number, number, number, number][] = [];
  for (const [q, r] of spaces) for (const [nq, nr] of neighbors(q, r)) if (!all.has(`${nq},${nr}`)) edge.push([...px(q, r), ...px(nq, nr)]);
  return `<g class="ocean" pointer-events="none">${patches}<path d="${wavySides(edge, 9, 3)}" fill="none" stroke="#3b2a17" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" opacity=".42"/></g>`;
}

/** A gentle wander that depends only on where it is, so neighbouring sides agree where they meet. */
const wander = (x: number, y: number) => Math.sin(x * 0.19 + y * 0.11) + 0.55 * Math.sin(x * 0.43 - y * 0.37 + 1.7) + 0.3 * Math.sin(x * 0.91 + y * 0.83 + 4.1);
/** Each side between two spaces (given by their centres, inside first), slid `k` units outward and wandering by about `amp`. */
const wavySides = (sides: [number, number, number, number][], k: number, amp: number): string => sides.map(([ax, ay, bx, by]) => {
  const d = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / d, uy = (by - ay) / d;
  const [p, q] = geo().shape.map(([dx, dy]) => [ax + dx, ay + dy]).sort((u, v) => Math.hypot(u[0] - bx, u[1] - by) - Math.hypot(v[0] - bx, v[1] - by));
  const pts: string[] = [];
  for (let i = 0; i <= 10; i++) {
    const x = p[0] + (q[0] - p[0]) * i / 10, y = p[1] + (q[1] - p[1]) * i / 10, o = k + amp * wander(x, y) / 1.85;
    pts.push(`${(x + ux * o).toFixed(1)} ${(y + uy * o).toFixed(1)}`);
  }
  return `M${pts.join('L')}`;
}).join('');

/**
 * Sand along the coast, where the set paints a beach: a band straddling each side where explored land meets the sea,
 * reaching a little onto the land and further into the shallows, with a soft edge and a faint line of surf offshore.
 * `sides` holds, for each such side, the centres of the land space and the sea space.
 */
function beachArt(sides: [number, number, number, number][], dusk: string, water: 'sea' | 'lake' = 'sea'): string {
  const sand = extraOf('tile-beach');
  if (!sand || !sides.length) return '';
  // A gentle wander that depends only on where it is, so neighbouring sides agree where they meet.
  const wander = (x: number, y: number) => Math.sin(x * 0.19 + y * 0.11) + 0.55 * Math.sin(x * 0.43 - y * 0.37 + 1.7) + 0.3 * Math.sin(x * 0.91 + y * 0.83 + 4.1);
  // The side itself, slid `k` units out to sea, wandering by up to about `amp` either way so the shore does not follow the hex sides.
  const line = (k: number, amp = 0) => sides.map(([ax, ay, bx, by]) => {
    const d = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / d, uy = (by - ay) / d;
    const [p, q] = geo().shape.map(([dx, dy]) => [ax + dx, ay + dy]).sort((u, v) => Math.hypot(u[0] - bx, u[1] - by) - Math.hypot(v[0] - bx, v[1] - by));
    const pts: string[] = [];
    for (let i = 0; i <= 10; i++) {
      const x = p[0] + (q[0] - p[0]) * i / 10, y = p[1] + (q[1] - p[1]) * i / 10, o = k + amp * wander(x, y) / 1.85;
      pts.push(`${(x + ux * o).toFixed(1)} ${(y + uy * o).toFixed(1)}`);
    }
    return `M${pts.join('L')}`;
  }).join('');
  const stroke = (k: number, amp: number, w: number, extra = '') => `<path d="${line(k, amp)}" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${w}" ${extra}/>`;
  // The sand is a wide stroke painted with the beach picture; at night a darker stroke of the same shape lies over it.
  const shade = dusk.replace('fill=', 'stroke=');
  // A lake's shore (G25) is the same sand on a smaller scale: a narrower strip lying on the water, and a faint ripple
  // instead of surf. It is drawn over the ground, since a lake is ground too.
  if (water === 'lake') {
    return `<defs><filter id="shoresoft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.1"/></filter>`
      + `<filter id="ripplesoft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation=".5"/></filter></defs>`
      + `<g class="beach lake" pointer-events="none" filter="url(#shoresoft)">${stroke(2.6, 1.6, 6, `stroke="url(#gp-${sand})"`)}${dusk ? stroke(2.6, 1.6, 6, shade) : ''}</g>`
      + `<g class="beach lake" pointer-events="none" filter="url(#ripplesoft)">${stroke(6.6, 1.8, 1, 'stroke="#eef8ff" opacity=".38" stroke-dasharray="6 4 10 3 5 5"')}</g>`;
  }
  return `<g class="beach" pointer-events="none"><defs><filter id="beachsoft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="1.4"/></filter>`
    + `<filter id="surfsoft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation=".7"/></filter></defs>`
    + `<g filter="url(#beachsoft)">${stroke(2, 2.5, 9, `stroke="url(#gp-${sand})"`)}${dusk ? stroke(2, 2.5, 9, shade) : ''}</g>`
    + `<g filter="url(#surfsoft)">${stroke(7.4, 3, 2.2, 'stroke="#f4fbff" opacity=".6" stroke-dasharray="9 3 14 2 6 4 11 3"')}`
    + `${stroke(10.4, 3.5, 1.3, 'stroke="#eaf7ff" opacity=".32" stroke-dasharray="5 6 12 4 8 7"')}</g></g>`;
}

/**
 * The shape the land can still take: the places where a map tile may yet be laid, and the coast on either side
 * of the wedge, past which none ever can be.
 */
/** How many spaces the ocean reaches out from the land before the paper map takes over (G6, G14). */
const OCEAN_REACH = 3;

export function frontier(s: GameState): { open: [number, number][]; outlines: string; coast: string; sea: [number, number][]; ocean: [number, number][]; beach: [number, number, number, number][]; shore: [number, number, number, number][]; sides: { beach: string[][]; shore: string[][] } } {
  const placed = Object.keys(s.placedTiles).map((k) => k.split(',').map(Number) as [number, number]);
  // The places the next tile may legally go (the rulebook's placement rules: exploreSlots in the engine).
  const open = new Map<string, [number, number]>(exploreSlots(s).map((slot) => [`${slot[0]},${slot[1]}`, slot]));
  // Once the tile deck is empty there is no more land to discover (Sam, 2026-12-06): the sea closes round what has
  // been explored, and everything beside it is coast. (A hole in the land that a tile from the box may still fill
  // stays open: exploreSlots lists those.)
  const closed = s.tileStack.length === 0;
  const laid = new Set(Object.keys(s.placedTiles));
  const inland = (i: number, j: number): boolean => slotInWedge(i, j) && (!closed || laid.has(`${i},${j}`) || open.has(`${i},${j}`));
  // Which tile place each space belongs to, a little way beyond anything laid or open.
  const land = [...placed, ...open.values()];
  const top = Math.max(...land.map(([i, j]) => Math.max(i, j))) + 2;
  const slotOf = new Map<string, [number, number]>();
  for (let i = -2; i <= top; i++) for (let j = -2; j <= top; j++) for (const [q, r] of slotHexes(i, j)) slotOf.set(`${q},${r}`, [i, j]);
  let outlines = '';
  let coast = '';
  // The spaces just beyond the coast: open water, where no tile is ever laid.
  const sea = new Map<string, [number, number]>();
  // Where explored land meets that water, a beach: each as the centres of the land space and the sea space beside it.
  const beach: [number, number, number, number][] = [];
  // The same sides by the spaces on either side, land first (for the tests).
  const sides = { beach: [] as string[][], shore: [] as string[][] };
  for (const [i, j] of land) {
    const isOpen = open.has(`${i},${j}`);
    for (const [q, r] of slotHexes(i, j)) {
      for (const [nq, nr] of neighbors(q, r)) {
        const other = slotOf.get(`${nq},${nr}`);
        if (!other || (other[0] === i && other[1] === j)) continue;
        if (!inland(other[0], other[1])) {
          coast += sharedSide(px(q, r), px(nq, nr)); sea.set(`${nq},${nr}`, [nq, nr]);
          // Sand only where land meets the sea: a lake on the coast is water meeting water (G25). Land still to be
          // explored has its shore too, under the fog (G30).
          if (s.hexes[`${q},${r}`]?.terrain !== 'lake') { beach.push([...px(q, r), ...px(nq, nr)]); sides.beach.push([`${q},${r}`, `${nq},${nr}`]); }
        }
        else if (isOpen) outlines += sharedSide(px(q, r), px(nq, nr));
      }
    }
  }
  // And along every lake inside the land: each side where a land space meets a lake space (G25).
  const shore: [number, number, number, number][] = [];
  for (const h of Object.values(s.hexes)) {
    if (h.terrain !== 'lake') continue;
    for (const [nq, nr] of neighbors(h.q, h.r)) {
      const other = s.hexes[`${nq},${nr}`];
      if (other && other.terrain !== 'lake') { shore.push([...px(nq, nr), ...px(h.q, h.r)]); sides.shore.push([`${nq},${nr}`, `${h.q},${h.r}`]); }
    }
  }
  // The ocean (G6): every space a few steps out from the land and the places still open, but none of the wedge's
  // land not reached yet, which is left to the paper map around it (G14). The land itself is included, so the
  // ocean runs on unbroken under the coast and only its outer edge shows.
  const known = new Set(land.flatMap(([i, j]) => slotHexes(i, j).map(([q, r]) => `${q},${r}`)));
  const ocean = new Map<string, [number, number]>();
  let ring = [...known].map((k) => k.split(',').map(Number) as [number, number]);
  ring.forEach(([q, r]) => ocean.set(`${q},${r}`, [q, r]));
  for (let step = 0; step < OCEAN_REACH; step++) {
    const next: [number, number][] = [];
    for (const [q, r] of ring) for (const [nq, nr] of neighbors(q, r)) {
      const k = `${nq},${nr}`;
      const slot = slotOf.get(k);
      if (ocean.has(k) || (slot && inland(slot[0], slot[1]))) continue;
      ocean.set(k, [nq, nr]); next.push([nq, nr]);
    }
    ring = next;
  }
  return { open: [...open.values()], outlines, coast, sea: [...sea.values()], ocean: [...ocean.values()], beach, shore, sides };
}

/** Rules of placement as a tip lists them (tilesleft.ts). */
const rulesList = (r: TileRules): string => (r.rules.length ? `${line(kw(r.intro))}<ul class="tilerules">${r.rules.map((x) => `<li>${kw(x)}</li>`).join('')}</ul>` : '');
/** A whole tile as a small picture: seven spaces, in the paint its kind lies under on the map while unexplored, or in a colour of its own. */
function tileMark(kind: TileKind): string {
  const cells = slotHexes(0, 0).map(([q, r]) => geo().px(q, r));
  const [cx, cy] = cells[0];
  const paint = extraOf(`tile-${kind}`);
  const spaces = cells.map(([x, y]) => `<polygon points="${geo().shape.map(([dx, dy]) => `${(x - cx + dx).toFixed(1)},${(y - cy + dy).toFixed(1)}`).join(' ')}"${paint ? ` style="fill:url(#gp-${paint})"` : ''}/>`).join('');
  return `<svg class="tilemark" viewBox="-104 -104 208 208" aria-hidden="true">${spaces}</svg>`;
}
/** How many tiles of each kind are left, under the map's own buttons (Sam, 2026-12-30). */
function tilesBox(s: GameState): string {
  return `<div class="tilesleft" role="group" aria-label="Map tiles left">${(['countryside', 'core'] as const).map((kind) => {
    const n = tilesLeft(s, kind);
    const help = tilesHelp(s, kind);
    return `<button class="tilecount ${kind}${n ? '' : ' none'}" data-tilesleft="${kind}" aria-label="${help.title}" ${tip(`<b class="ttitle">${help.title}</b>${help.lines.map((l) => line(kw(l))).join('')}${rulesList(help)}`)}>${tileMark(kind)}<span>${TILE_NAMES[kind]}</span><b${watch(`tiles-${kind}`, n)}>${n}</b></button>`;
  }).join('')}</div>`;
}

/** The outline of a whole tile place, as a polygon's points. */
const tileRing = (i: number, j: number): string =>
  ringOf(slotHexes(i, j).map(([q, r]) => { const [x, y] = px(q, r); return geo().shape.map(([dx, dy]) => [x + dx, y + dy] as [number, number]); }))
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

export function mapSvg(s: GameState, legal: Action[], interactive: boolean, lead: number | null): string {
  const hexes = Object.values(s.hexes);
  const moves = new Map(legal.filter((a) => a.type === 'move').map((a: any) => [`${a.q},${a.r}`, a]));
  // Beyond the next space: everywhere the Move in hand reaches.
  // (While a flight looks for its landing, only where it can land.)
  const far = interactive && moves.size && !aiming ? reachable(s) : new Map<string, Reach>();
  const walk = (k: string): Reach | undefined => (moves.has(k) ? undefined : far.get(k));
  // Spaces where arriving starts a fight: an assault, or a rampaging enemy provoked by passing it.
  const fights = interactive && moves.size ? reachable(s) : new Map<string, Reach>();
  const fight = (k: string): Reach | undefined => { const at = moves.has(k) || walk(k) ? fights.get(k) : undefined; return at?.fight ? at : undefined; };
  // Spaces nobody can stop on: another hero's, or a lake. They are walked through.
  const passes = (k: string): Reach | undefined => { const at = moves.has(k) || walk(k) ? fights.get(k) : undefined; return at?.back ? at : undefined; };
  const alarm = (k: string): string => { const by = passes(k); if (by) { const w = passWarning(s, k, by); return `<div class="twarn pass"><b>${esc(w.head)}</b>${kw(w.text)}</div>`; } const at = fight(k); if (!at) return ''; const w = fightWarning(s, k, at); return `<div class="twarn"><b>${swords(13)} ${esc(w.head)}</b>${kw(w.text)}</div>`; };
  const explores = legal.filter((a) => a.type === 'explore') as Extract<Action, { type: 'explore' }>[];
  // Rampaging enemies beside the hero that may be challenged now (G133): each can be clicked on the map.
  const dares = new Set(interactive ? legal.flatMap((a) => (a.type === 'challenge' && a.targets.length === 1 ? a.targets : [])) : []);
  const dareTip = (k: string): string => (dares.has(k) ? `<div class="twarn dare"><b>${swords(13)} Click to challenge</b>${kw(`Fight the ${ENEMY[s.hexes[k].enemy!].name} from where you stand. It is your action for the turn.`)}</div>` : '');
  const edge = frontier(s);
  // The tile places beside the land where the next tile may not go: each carries a note saying why, so they are in view.
  const shut = noRoom(s);
  const pts = [...hexes.map((h) => px(h.q, h.r)), ...[...edge.open, ...shut.map((n) => n.slot)].flatMap(([i, j]) => slotHexes(i, j).map(([q, r]) => px(q, r)))];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const g = geo();
  const box = [Math.min(...xs) - g.margin[0], Math.min(...ys) - g.margin[1], Math.max(...xs) - Math.min(...xs) + g.margin[0] + g.margin[2], Math.max(...ys) - Math.min(...ys) + g.margin[1] + g.margin[3]];
  const pid = currentPlayerId(s);
  const night = s.time === 'night';
  mapBox = { x: box[0], y: box[1], w: box[2], h: box[3] };
  const centre = s.players[lead ?? pid ?? viewer ?? 0];
  focus = px(centre.q, centre.r);
  let out = `<svg id="map" viewBox="${box.map((n) => n.toFixed(0)).join(' ')}" preserveAspectRatio="xMidYMid meet">`;
  // Where the land may still grow, drawn under everything else: each place a tile can yet be laid, in outline.
  const roads = walksOf(s);
  const canExplore = new Set(interactive ? explores.map((e) => `${e.i},${e.j}`) : []);
  const next = nextTileKind(s);
  const nextName = TILE_NAMES[next ?? 'countryside'];
  // Where a Core tile comes next, every place for it gives the stricter rules it is laid by.
  const core = next === 'core' ? rulesList(coreRules(s)) : '';
  const maybe = (at: string): string => tip(`<b class="ttitle">Room for a map tile</b>${roads ? wayBox(tileWords(s, roads, at)) : ''}${line(kw(`The next ${nextName} tile can be laid here. To explore, stand on a space next to this outline and pay 2 Move.${s.tileStack.length ? '' : ' The tile deck is empty: a tile left out at the start fills this hole.'}`))}${core}`);
  // Where the set paints it, sea lies beyond the coast and fog over the land still to come: the fog of the kind of tile that is next.
  const dusk = night ? 'fill="#0a1440" opacity=".34"' : '';
  const fog = `tile-${next ?? 'countryside'}`;
  const foggy = extraOf(fog) ? ' fog' : '';
  // Beyond everything, a paper map (G14), then the dark ocean (G6) fading into it, then the shallow sea along the coast.
  // The land itself is gathered apart from what stands on it, since it is also painted as one picture (landpic.ts).
  let ground = '';
  let over = '';
  ground += oceanArt(edge.ocean, new Set(hexes.map((h) => `${h.q},${h.r}`)), dusk);
  if (extraOf('tile-sea')) ground += `<g pointer-events="none" opacity="${extraOf('tile-ocean') ? '.72' : '.9'}">${edge.sea.map(([q, r]) => fogPatch('tile-sea', q, r, ...px(q, r), dusk)).join('')}</g>`;
  ground += beachArt(edge.beach, dusk);
  if (foggy) ground += `<g pointer-events="none">${edge.open.flatMap(([i, j]) => slotHexes(i, j)).map(([q, r]) => fogPatch(fog, q, r, ...px(q, r), dusk)).join('')}</g>`;
  for (const n of shut) {
    const help = noRoomHelp(n);
    const why = tip(`<b class="ttitle">${esc(help.title)}</b>${help.lines.map((l) => line(kw(l))).join('')}`);
    const cells = slotHexes(n.slot[0], n.slot[1]);
    for (const [q, r] of cells) { const [x, y] = px(q, r); over += `<polygon class="noroom" data-noroom="${n.slot[0]},${n.slot[1]}" ${why} points="${corners(x, y)}"/>`; }
    const [cx, cy] = px(cells[0][0], cells[0][1]);
    const note = noRoomNote(n);
    over += `<text class="noroomnote" data-noroom-note="${n.slot[0]},${n.slot[1]}" x="${cx.toFixed(1)}" y="${(cy - (note.length - 1) * 8.5 + 4.5).toFixed(1)}">${note.map((l, k) => `<tspan x="${cx.toFixed(1)}"${k ? ' dy="17"' : ''}>${esc(l)}</tspan>`).join('')}</text>`;
  }
  if (edge.outlines) ground += `<path class="tileline" d="${edge.outlines}"/>`;
  const coastTip = tip(`<b class="ttitle">The coast</b>${line(s.tileStack.length ? 'The land is a wedge that widens from the portal. No map tile can ever be laid beyond this line.' : 'The tile deck is empty: there is no more land to discover, and the sea lies all round what has been explored.')}`);
  // Where the set paints a beach, the beach is the coast: no line is drawn, and pointing at the shore explains it (G30).
  if (edge.coast && extraOf('tile-beach')) over += `<path class="coasthit" d="${edge.coast}" fill="none" stroke="transparent" stroke-width="12" pointer-events="stroke" ${coastTip}/>`;
  else if (edge.coast) over += `<path class="coast under" d="${edge.coast}"/><path class="coast" d="${edge.coast}" ${coastTip}/>`;
  // Each place is one shape, the whole tile (Sam, 2026-12-29): it lights up as one and is clicked as one.
  const unknown = (): string => tip(`<b class="ttitle">Unexplored land</b>${line(kw(`Click to explore: pay ${exploreCost(s, s.players[pid!])} Move and the next ${nextName} tile is laid here.`))}${core}${line(`${LOCK} ${kw('Turning over a tile cannot be undone.')}`)}`);
  const near = new Set(interactive && pid !== null && s.phase === 'turns' ? tilesBeside(s, s.players[pid]).map(String) : []);
  for (const [i, j] of edge.open) {
    const at = `${i},${j}`;
    const now = canExplore.has(at);
    over += `<polygon class="${now ? 'ghost' : 'maybe'}${foggy}${interactive && asking === at ? ' asked' : ''}" data-tile="${at}"${now ? ` data-explore="${explores.findIndex((e) => `${e.i},${e.j}` === at)}"` : ''}${near.has(at) ? ' data-beside' : ''} ${now ? unknown() : maybe(at)} points="${tileRing(i, j)}"/>`;
  }
  // The painted ground reaches softly past its spaces, onto the fog; the drawn ground keeps to them, over the outlines.
  const painted = !!theme().set;
  if (!painted) { ground += over; over = ''; }
  // Terrain first, then outlines, then everything standing on the land, so nothing is hidden by a neighbouring space.
  // Seamless ground is laid lowest terrain first, each patch reaching softly past its space and carrying its own share of the night.
  for (const h of [...hexes].sort((a, b) => groundRank(a.terrain, a.q, a.r) - groundRank(b.terrain, b.q, b.r))) {
    const [x, y] = px(h.q, h.r);
    if (seamless(h.terrain)) {
      ground += `<g class="in" data-key="hex-${h.q},${h.r}">${softGround(h.terrain, h.q, h.r, x, y, dusk)}</g>`;
      continue;
    }
    ground += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="in" data-key="hex-${h.q},${h.r}">${h.site && siteFillsSpace(h.site) ? '' : hexArt(h.terrain, h.q, h.r)}${night ? `<polygon points="${corners(0, 0)}" fill="#0a1440" opacity=".34"/>` : ''}</g></g>`;
  }
  ground += beachArt(edge.shore, dusk, 'lake');
  ground += coastLakes(hexes, edge.sea, dusk);
  if (painted) {
    const all = [...hexes.map((h) => px(h.q, h.r)), ...edge.ocean.map(([q, r]) => px(q, r)), ...edge.sea.map(([q, r]) => px(q, r)), ...edge.open.flatMap(([i, j]) => slotHexes(i, j)).map(([q, r]) => px(q, r))];
    const [ax, ay] = [Math.floor(Math.min(...all.map((c) => c[0]))) - 70, Math.floor(Math.min(...all.map((c) => c[1]))) - 70];
    setLand({ art: ground, night, box: [ax, ay, Math.ceil(Math.max(...all.map((c) => c[0]))) + 70 - ax, Math.ceil(Math.max(...all.map((c) => c[1]))) + 70 - ay] });
    out += `<g class="land">${paperArt(box, night)}${ground}</g>${over}`;
  } else { setLand(null); out += ground; }
  const about = new Map<string, string>();
  // The spaces' outlines: plain ones first, then the glowing ones (reach, fights, the selected space last), so no
  // neighbour's border line is drawn across a glow (G111).
  const lit: [number, string][] = [];
  for (const h of hexes) {
    const [x, y] = px(h.q, h.r);
    const k = `${h.q},${h.r}`;
    const go = interactive && moves.has(k);
    const dare = dares.has(k);
    about.set(k, `${tip(alarm(k) + dareTip(k) + hexTip(s, h, !!fight(k) || !!passes(k)))} data-hex="${k}"${go ? ` data-move="${k}"` : walk(k) ? ` data-walk="${k}"` : ''}${dare ? ` data-challenge="${k}"` : ''}${fight(k) ? ` data-fight="${fight(k)!.provokes.join(' ')}"` : ''}${passes(k) ? ` data-pass="${passes(k)!.back}"` : ''}`);
    const poly = `<polygon data-ground="${h.terrain}" class="hex${lakeCoast.has(k) ? ' coastlake' : ''}${go ? ' go' : walk(k) ? ' go far' : ''}${fight(k) ? ' fight' : ''}${passes(k) ? ' pass' : ''}${dare ? ' dare' : ''}${inspect === k ? ' sel' : ''}" ${about.get(k)} points="${corners(x, y)}"/>`;
    const rank = inspect === k ? 3 : fight(k) || dare ? 2 : go || walk(k) ? 1 : 0;
    if (rank) lit.push([rank, poly]);
    else out += poly;
  }
  out += lit.sort((a, b) => a[0] - b[0]).map(([, poly]) => poly).join('') + hexOver();
  // What is said about a space where another hero stands, drawn after the heroes.
  let onHeroes = '';
  // From the back of the map to the front, so that trees and towers overlap the spaces behind them.
  for (const h of [...hexes].sort((a, b) => px(a.q, a.r)[1] - px(b.q, b.r)[1])) {
    const [x, y] = px(h.q, h.r);
    const k = `${h.q},${h.r}`;
    const move = ` data-hex="${k}"${interactive && moves.has(k) ? ` data-move="${k}"` : walk(k) ? ` data-walk="${k}"` : ''}${dares.has(k) ? ` data-challenge="${k}"` : ''}`;
    const go = interactive && moves.has(k);
    out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">`;
    if (h.site) out += `<g ${about.get(k)}>${siteArt(h.site, h.color, !!h.burned, h.q, h.r)}</g>`;
    else if (theme().set) out += `<g pointer-events="none">${growthArt(h.terrain, h.q, h.r, night)}</g>`;
    if (h.owner !== undefined) out += `<g transform="translate(${g.shield[0]} ${g.shield[1]})" data-key="own-${k}-${h.owner}" data-hex="${k}" ${tip(`Held by <b>${esc(s.players[h.owner].name)}</b>`)}><g class="in">${shieldMark(heroColor(s.players[h.owner].hero, h.owner), 5, s.players[h.owner].hero)}</g></g>`;
    const tokens = standingAt(s, h);
    tokens.forEach((g, i) => {
      // A site's guards are tokens as large as a roaming monster's, standing side by side at the top of the space,
      // above the building (G38); up to four fit, overlapping a little. Three overlap a little as well (Sam,
      // 2026-12-06): spread to the width four take, they stood apart with a gap between them.
      const r = 13;
      const step = tokens.length <= 2 ? 2 * r - 2 : Math.max(17, Math.min(2 * r - 4, 62 / (tokens.length - 1)));
      const tx = -((tokens.length - 1) * step) / 2 + i * step;
      out += `<g transform="translate(${tx.toFixed(1)} ${h.site ? (theme().layout === 'flat' ? -17 : -22) : 3})" data-key="${g.key}" data-tokhex="${k}" data-enemy="${g.enemyId}" data-state="${g.revealed ? 'up' : 'down'}" ${tip(g.revealed ? (h.enemy === g.enemyId ? dareTip(k) : '') + enemyCard(g.enemyId, undefined, g.guard ? h.site : undefined) + wayOf(s, k) : hiddenTip(g.enemyId, g.guard ? h.site : undefined) + wayOf(s, k))}${move}><g class="in">${enemyToken(g.enemyId, r, g.revealed)}</g></g>`;
    });
    // G113 (Sam, 2026-12-05; this brings back what G40 took off the map): a ruins space shows what its token is,
    // at the top of the space where a site's guards stand, clear of the hero and the ruins themselves. Unknown: the
    // ruins token's back. An altar: the altar token of its colour. Guards: the face-down token of each guard the
    // token names, fanned so that they overlap and every one shows. Once a hero has entered, the guards drawn are
    // the garrison above, face up, and stand in their place; beaten, they go with the token.
    if (h.ruin && !h.garrison?.length) {
      const token = h.ruin.revealed ? RUIN[h.ruin.token] : null;
      const flat = theme().layout === 'flat';
      // The ruins token's back and an altar lie in the middle of the space (Sam, 2026-12-05), under the cost of moving
      // there; the guards fan out across the top. A hero standing here fills the middle: the tokens then stand to
      // its sides.
      const hero = s.players.some((p) => p.q === h.q && p.r === h.r);
      const r = hero ? 11 : 12.5;
      const side: [number, number] = [19.5, flat ? -6 : -8];
      const one: [number, number] = hero ? side : [0, 0];
      let lying: string;
      if (!token || token.kind === 'altar') lying = `<g transform="translate(${one[0]} ${one[1]})">${ruinToken(token ? token.color : null, r)}</g>`;
      else {
        const n = token.enemies.length;
        const step = n <= 2 ? 15 : Math.max(11, 34 / (n - 1));
        lying = token.enemies.map((grp, i) => {
          const id = Object.keys(ENEMY).find((e) => ENEMY[e].group === grp)!;
          const turn = n > 1 ? -9 + (18 * i) / (n - 1) : 0;
          const at = hero ? `translate(${i % 2 ? side[0] : -side[0]} ${side[1] + Math.floor(i / 2) * 15})`
            : `translate(${(-((n - 1) * step) / 2 + i * step).toFixed(1)} ${((flat ? -17 : -22) + Math.abs(turn) / 9).toFixed(1)}) rotate(${turn.toFixed(1)})`;
          return `<g transform="${at}" data-guard="${grp}">${enemyToken(id, r - 1, false)}</g>`;
        }).join('');
      }
      out += `<g data-key="ruin-${k}" data-ruintoken="${!token ? 'down' : token.kind}" data-state="${!token ? 'down' : h.ruin.token}" ${tip(ruinTokenTip(h, !!fight(k)) + wayOf(s, k))}${move}><g class="in">${lying}</g></g>`;
    }
    // A padlock beside the cost where going there cannot be taken back: something would be revealed, or a fight begun.
    const padlock = '<g class="mlock" transform="translate(7 -6)"><circle r="5"/><path d="M-1.7-.6v-1.1a1.7 1.7 0 0 1 3.4 0v1.1" fill="none"/><rect x="-2.7" y="-.7" width="5.4" height="3.9" rx=".8"/></g>';
    // Another hero stands in the middle of the space: the cost and what follows are drawn over them, at the side and at their feet.
    const crowd = (go || walk(k)) && !!heroesIn(s, h, pid);
    const costAt = crowd ? `${20 * Math.min(1.15, textScale())} ${g.costY + 18}` : `0 ${g.costY}`;
    let marks = '';
    if (go) {
      // What going there spends: the terrain's cost on foot, the flight's own charge through the air.
      const cost = moveCost(s, moves.get(k)!);
      marks += `<g class="mcost${fight(k) ? ' fight' : ''}" transform="translate(${costAt}) scale(${textScale()})"><circle r="6"/><text y="2.9">${cost}</text>${fixedOf(moves.get(k)!) ? padlock : ''}</g>`;
    } else if (walk(k)) {
      // Further off: what the whole walk there costs.
      marks += `<g class="mcost far${fight(k) ? ' fight' : ''}" transform="translate(${costAt}) scale(${textScale()})"><circle r="6"/><text y="2.9">${walk(k)!.cost}</text>${walk(k)!.fixed ? padlock : ''}</g>`;
    }
    // Nobody can stop here: said on the space itself, in amber.
    if (passes(k)) marks += `<g class="mpass" transform="translate(0 ${crowd ? g.heroY + 9 : g.costY + 13 * textScale()}) scale(${textScale()})"><rect x="-24" y="-5.8" width="48" height="11.6" rx="5.8"/><text y="2.5">PASS ONLY</text></g>`;
    if (crowd) onHeroes += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${marks}</g>`;
    else out += marks;
    // Arriving here starts a fight: said on the space itself, in red, with crossed swords.
    if (dares.has(k)) out += `<g class="mdare" pointer-events="none" transform="translate(${theme().layout === 'flat' ? 17 : 15} -15) scale(${textScale()})"><circle r="9.5"/><g transform="translate(-7 -7)">${swords(14)}</g></g>`;
    if (fight(k)) out += `<g class="mfight" transform="translate(0 ${g.costY + 13 * textScale()}) scale(${textScale()})"><rect x="-20" y="-5.8" width="40" height="11.6" rx="5.8"/>${extraOf('icon-swords') ? `<g transform="translate(-13 0)">${fitted(extraOf('icon-swords')!, 0, 0, 10)}</g>` : '<g transform="translate(-13 0)"><path d="M-2.8 2.8 2.8-2.8M2.8 2.8-2.8-2.8"/><path class="hilt" d="M-3.4 1.3-1.3 3.4M3.4 1.3 1.3 3.4"/></g>'}<text x="4.5" y="2.5">FIGHT</text></g>`;
    out += '</g>';
  }
  // From every space where arriving provokes an enemy, an arrow to that enemy, and a ring around it: who it is
  // that would be fought is pointed at, not only named.
  const marked = new Set<string>();
  for (const h of hexes) {
    const k = `${h.q},${h.r}`;
    const at = fight(k);
    if (!at) continue;
    const [x, y] = px(h.q, h.r);
    for (const foe of at.provokes) {
      const [fq, fr] = foe.split(',').map(Number);
      const [ex, ey] = px(fq, fr);
      // The token stands a little below the middle of its space; the arrow stops at the ring around it.
      const [tx, ty] = [ex, ey + 3];
      const len = Math.hypot(tx - x, ty - y) || 1;
      const [ux, uy] = [(tx - x) / len, (ty - y) / len];
      // It starts clear of the FIGHT label, which sits above the middle of the space.
      const [ax, ay] = [x + ux * 21, y + uy * 21];
      const [bx, by] = [tx - ux * 19.5, ty - uy * 19.5];
      const head = `${(bx + ux * 5.5).toFixed(1)},${(by + uy * 5.5).toFixed(1)} ${(bx - uy * 4.2).toFixed(1)},${(by + ux * 4.2).toFixed(1)} ${(bx + uy * 4.2).toFixed(1)},${(by - ux * 4.2).toFixed(1)}`;
      const line = `M${ax.toFixed(1)} ${ay.toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`;
      out += `<g class="aim" data-aim="${k}" data-foe="${foe}"><path class="under" d="${line}"/><path d="${line}"/><polygon points="${head}"/></g>`;
      if (!marked.has(foe)) { marked.add(foe); out += `<circle class="aimring" data-aimring="${foe}" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="16.5"/>`; }
    }
  }
  s.players.forEach((p) => {
    const [x, y] = px(p.q, p.r);
    const here = s.players.filter((o) => o.q === p.q && o.r === p.r);
    const dx = (here.indexOf(p) - (here.length - 1) / 2) * g.heroGap;
    const piece = heroPiece(p.hero, heroColor(p.hero, p.id));
    const k = `${p.q},${p.r}`;
    const move = ` data-hex="${k}"${interactive && moves.has(k) ? ` data-move="${k}"` : walk(k) ? ` data-walk="${k}"` : ''}`;
    out += `<g transform="translate(${(x + dx).toFixed(1)} ${(y + g.heroY).toFixed(1)})" data-key="hero-${p.id}" data-state="${(x + dx).toFixed(1)},${(y + g.heroY).toFixed(1)}" ${tip(heroTip(s, p, passes(k) ? alarm(k) : ''))}${move}><g class="in${piece.includes('class="heroline"') ? '' : ' outlined'}">${p.id === (lead ?? pid) ? `<ellipse class="turnring" cy="${g.ring[0]}" rx="${g.ring[1]}" ry="${g.ring[2]}"/>` : ''}${piece}</g></g>`;
  });
  // The space being looked at keeps its mark; the one under the mouse gets its own (hexover.ts).
  wayMarkOf = (over: string): string => {
    const mark = roads && wayMark(s, roads, over);
    if (!mark || (!over.startsWith('tile ') && (moves.has(over) || walk(over)))) return '';
    const cell = over.startsWith('tile ') ? slotHexes(...(over.slice(5).split(',').map(Number) as [number, number]))[0] : over.split(',').map(Number);
    const [x, y] = px(cell[0], cell[1]);
    // Where a hero stands in the middle of the space it goes to their side, as the costs in reach do.
    const [dx, dy] = over.startsWith('tile ') ? [0, 0] : s.players.some((p) => `${p.q},${p.r}` === over) ? [20 * Math.min(1.15, textScale()), g.costY + 18] : [0, g.costY];
    const wide = 5 + mark.note.length * 4.6;
    return `<g class="mcost way${mark.fight ? ' fight' : ''}${mark.text === '✕' ? ' none' : ''}" transform="translate(${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)}) scale(${(textScale() * 1.3).toFixed(2)})"><circle r="6.6"/><text y="2.9">${mark.text}</text>${mark.note ? `<g transform="translate(0 13)"><rect x="${(-wide / 2).toFixed(1)}" y="-5.4" width="${wide.toFixed(1)}" height="10.8" rx="5.4"/><text class="note" y="2.3">${mark.note}</text></g>` : ''}</g>`;
  };
  return `${out}${onHeroes}<g class="lookcost" pointer-events="none">${inspect !== null ? wayMarkOf(inspect) : ''}</g>${hexCost()}</svg>`;
}
/** The mark that says what Move a space or tile place takes, drawn on the map; empty where the map marks it already. */
let wayMarkOf: (over: string) => string = () => '';
setHexCost((over) => wayMarkOf(over));

// ---------------------------------------------------------------- panels

// ---------------------------------------------------------------- the hero's piles of cards

const TYPE_RANK: Record<string, number> = { basic: 0, advanced: 1, spell: 2, artifact: 3 };
const COLOUR_RANK: Record<string, number> = { red: 0, blue: 1, green: 2, white: 3 };
/** Cards in a fixed order that says nothing of the order they lie in: by kind, colour and name, Wounds last. */
const sorted = (ids: string[]): string[] => [...ids].sort((a, b) => {
  const rank = (id: string) => (id === 'wound' ? 9 : TYPE_RANK[CARDS[id].type ?? 'basic'] ?? 4);
  return rank(a) - rank(b) || (COLOUR_RANK[CARDS[a].color ?? ''] ?? 5) - (COLOUR_RANK[CARDS[b].color ?? ''] ?? 5) || CARDS[a].name.localeCompare(CARDS[b].name);
});
/** The cards still to be drawn. Those set aside face down with Sparing Power came off the top unseen, so they are counted with them. */
const unseen = (p: Player): string[] => [...p.deck, ...p.tacticStore];
const owned = (p: Player): string[] => [...p.hand, ...p.deck, ...p.tacticStore, ...p.playArea, ...p.discard];
const PILE_NAME: Record<Pile, string> = { draw: 'Draw pile', discard: 'Discard pile', deck: 'Whole deck', unplayed: 'Hand and draw pile' };
/** The set's painted pile, where it has one (G4): a neat face-down stack to draw from, a loose heap of discards, the whole deck. */
const PILE_ICON: Record<Pile, string> = { draw: 'icon-drawpile', discard: 'icon-discardpile', deck: 'icon-deck', unplayed: 'icon-drawpile' };
const pileIcon = (kind: Pile): string => (extraOf(PILE_ICON[kind]) ? pictureSvg(extraOf(PILE_ICON[kind])!, 14, 14, 'pileicon picon') : drawnPile(kind));
const drawnPile = (kind: Pile): string => `<svg class="pileicon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">${
  kind === 'deck' ? '<rect x="1.5" y="4.5" width="7" height="10" rx="1.4" transform="rotate(-12 5 9.5)"/><rect x="4.5" y="3" width="7" height="10" rx="1.4"/><rect x="7.5" y="4.5" width="7" height="10" rx="1.4" transform="rotate(12 11 9.5)"/>'
  : kind === 'draw' ? '<rect x="3" y="4.5" width="8" height="10.5" rx="1.4"/><rect x="5" y="2.5" width="8" height="10.5" rx="1.4"/><path d="M9 5.5v4.5M7 8l2 2 2-2" fill="none"/>'
  : '<rect x="3" y="4.5" width="8" height="10.5" rx="1.4"/><rect x="5" y="2.5" width="8" height="10.5" rx="1.4"/><path d="M9 10V5.5M7 7.5l2-2 2 2" fill="none"/>'}</svg>`;

/** Three buttons beside the hand: what is left to draw, what has been discarded, and everything the hero owns. */
/**
 * The Animations button. When they are off only because the computer asks for reduced motion (on Windows, Animation
 * effects turned off), it says so, and a click turns them on for this game anyway (G46).
 */
function animButton(): string {
  const title = animationsOffBySystem()
    ? 'Animations are off because this computer asks apps to reduce motion (on Windows: Settings, Accessibility, Visual effects, Animation effects). Click to turn them on for this game anyway.'
    : 'Turn the animations on or off';
  return `<button id="anim" title="${title}">Animations: ${animationsOn() ? 'on' : animationsOffBySystem() ? 'off (system)' : 'off'}</button>`;
}

/**
 * The cards the hero whose turn it is has played this turn, lying on the table at the foot of the map until the turn
 * ends (G41). Which of them went sideways is known from the turn being recorded.
 */
function inPlay(p: Player): string {
  const side = recording?.pid === p.id
    ? recording.steps.filter((x) => x.action.type === 'playCard' && x.action.mode.startsWith('sideways') && x.cardId).map((x) => x.cardId!)
    : [];
  const sideways = p.playArea.map((id) => { const i = side.indexOf(id); if (i < 0) return false; side.splice(i, 1); return true; });
  return tableCards(p.playArea, sideways, (id) => tip(cardFace(id, { cls: 'big', terms: true })));
}

function pileBar(p: Player): string {
  const note: Record<Pile, string> = {
    unplayed: '',
    draw: 'The cards you have yet to draw this Round. They are shown sorted, not in the order they will come.',
    discard: 'The cards you have discarded this Round. They are shuffled back into your deck when the Round ends.',
    deck: 'Every card you own: in hand, still to draw, played this turn and discarded.',
  };
  const count: Record<Pile, number> = { draw: unseen(p).length, discard: p.discard.length, deck: owned(p).length, unplayed: 0 };
  return `<span class="piles">${(['draw', 'discard', 'deck'] as Pile[]).map((kind) => `<button class="pilebtn${pile === kind ? ' on' : ''}" data-pile="${kind}" ${tip(`<b class="ttitle">${PILE_NAME[kind]}</b>${line(kw(note[kind]))}${line('Click to look through it.', 'dim')}`)}>${pileIcon(kind)}${kind === 'deck' ? 'Deck' : kind === 'draw' ? 'Draw' : 'Discard'} <b>${count[kind]}</b></button>`).join('')}</span>`;
}

/** The pile that was asked for, laid open over the map: every card face up, each to be pointed at for its full text. */
function pileView(p: Player, own = true): string {
  // A pile just opened is laid out card by card; one already open is simply redrawn.
  const opening = pile !== pileOpen && canAnimate();
  pileOpen = pile;
  if (!pile) return '';
  let dealt = 0;
  const cards = (ids: string[]): string => ids.length
    ? `<div class="pilecards">${ids.map((id) => cardFace(id, { cls: 'card', terms: true, attrs: `${opening ? `style="--i:${Math.min(dealt++, 30)}" ` : ''}data-peek ${tip(cardFace(id, { cls: 'big', terms: true }))}` })).join('')}</div>`
    : '<div class="pilenone">No cards here.</div>';
  const part = (name: string, ids: string[], note = ''): string => `<h3>${name} <span>${ids.length}</span>${note ? `<small>${note}</small>` : ''}</h3>${cards(ids)}`;
  const set = p.tacticStore.length ? ` ${p.tacticStore.length} of them ${p.tacticStore.length === 1 ? 'is' : 'are'} set aside under Sparing Power.` : '';
  const order = `Sorted by kind and colour: the order they will be drawn in is not shown.${set}`;
  // Another hero's cards not yet played: hand and draw pile together, sorted, never saying which are in hand (G67).
  const unplayed = [...p.hand, ...unseen(p)];
  const body = pile === 'unplayed' ? `<p class="pilenote">${kw(`The cards ${p.name} has not played yet this Round, in hand and still to draw, together and sorted by kind and colour: which are in hand, and the order of the rest, are not shown.`)}</p>${cards(sorted(unplayed))}`
    : pile === 'draw' ? `<p class="pilenote">${order}</p>${cards(sorted(unseen(p)))}`
    : pile === 'discard' ? `<p class="pilenote">${kw('Shuffled back into your deck at the end of the Round.')}</p>${cards(sorted(p.discard))}`
    : `${part('In hand', sorted(p.hand))}${part('Draw pile', sorted(unseen(p)), 'in no particular order')}${p.playArea.length ? part('Played this turn', sorted(p.playArea)) : ''}${part('Discard pile', sorted(p.discard))}`;
  const ids = pile === 'unplayed' ? unplayed : pile === 'draw' ? unseen(p) : pile === 'discard' ? p.discard : owned(p);
  const total = ids.length;
  const wounds = ids.filter((id) => id === 'wound').length;
  const kinds: Pile[] = own ? ['draw', 'discard', 'deck'] : ['unplayed', 'discard'];
  return `<div class="pileview${opening ? ' opening' : ''}" data-pileview="${pile}"><div class="pilehead">${heroPortrait(p.hero, heroColor(p.hero, p.id), 24)}<b>${esc(p.name)}: ${PILE_NAME[pile].toLowerCase()}</b><span class="chip">${total} card${total === 1 ? '' : 's'}</span>${wounds ? `<span class="chip bad" data-kw="wound">${wounds} Wound${wounds === 1 ? '' : 's'}</span>` : ''}
    <span class="piletabs">${kinds.map((kind) => `<button class="${pile === kind ? 'on' : ''}" data-pile="${kind}"${pileHero !== null ? ` data-pilehero="${pileHero}"` : ''}>${PILE_NAME[kind]}</button>`).join('')}</span><button data-pile-close title="Close (Esc)">✕</button></div>
    <div class="pilebody">${body}</div></div>`;
}

/** Whether Preparation's card picker is open (G56), and the choice it last opened for by itself. */
let preparing = false;
let prepSeen = '';
/**
 * Preparation's choice (G56): every different card in the draw pile, face up and readable, sorted by kind and colour,
 * with how many copies there are. A click on a card takes it. It closes to look at the map, and opens again from the
 * Preparation choice in the Turn box.
 */
function prepView(p: Player, acts: Extract<Action, { type: 'prepare' }>[], legal: Action[]): string {
  const counts = new Map<string, number>();
  for (const id of p.deck) counts.set(id, (counts.get(id) ?? 0) + 1);
  const byCard = new Map(acts.map((a) => [a.card, a]));
  const ids = sorted([...counts.keys()].filter((id) => byCard.has(id)));
  const lock = acts.every(fixedOf) ? ` ${LOCK}` : '';
  const cards = ids.map((id) => {
    const a = byCard.get(id)!;
    const n = counts.get(id)!;
    return `<div class="rewardpick prepick" data-act="${legal.indexOf(a)}" role="button" tabindex="0" title="Take ${esc(CARDS[id].name)}">${cardFace(id, { cls: 'card', terms: true, attrs: `data-peek ${tip(cardFace(id, { cls: 'big', terms: true }))}` })}${n > 1 ? `<span class="copies">×${n}</span>` : ''}</div>`;
  }).join('');
  return `<div class="pileview prepview" data-pileview="prepare"><div class="pilehead">${heroPortrait(p.hero, heroColor(p.hero, p.id), 24)}<b>${esc(p.name)}: Preparation</b><span class="chip">${p.deck.length} card${p.deck.length === 1 ? '' : 's'} in the draw pile</span><span class="piletabs"></span><button data-prep-close title="Close to look at the map (Esc). Open it again from the Turn box.">✕</button></div>
    <div class="pilebody"><p class="pilenote">${kw(`Take any card from your draw pile into your hand; the draw pile is then shuffled.${lock ? ' This cannot be undone.' : ''}`)}</p><div class="pilecards rewardcards">${cards}</div></div></div>`;
}

/** Crossed swords: the mark of a move that starts a fight. */
const swords = (size: number): string => (extraOf('icon-swords') ? pictureSvg(extraOf('icon-swords')!, size, size, 'swords picon') : drawnSwords(size));
const drawnSwords = (size: number): string => `<svg class="swords" viewBox="-5 -5 10 10" width="${size}" height="${size}" aria-hidden="true"><path d="M-3.4 3.4 3.4-3.4M3.4 3.4-3.4-3.4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M-4.2 1.6-1.6 4.2M4.2 1.6 1.6 4.2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>`;

const chip = (icon: string, text: string, term = '', cls = '', attrs = ''): string =>
  `<span class="chip ${cls}"${term ? ` data-kw="${term}"` : ''}${attrs}>${icon ? iconSvg(icon, 13) : ''}${text}</span>`;
/** Marks a number so that a change in it is animated. `bad` means a rise is bad news; `pop` means it may appear from nothing. */
const watch = (key: string, value: number, flag = ''): string => ` data-watch="${key}" data-v="${value}"${flag ? ` data-${flag}="1"` : ''}`;
/** Keys for a list that may hold the same thing twice: the name plus which copy it is. */
const copies = (ids: string[]): string[] => ids.map((id, i) => `${id}-${ids.slice(0, i).filter((o) => o === id).length}`);
/**
 * Why gold or black mana cannot be used now by day/night rules, or '' (Sam, 2026-12-05): gold not at night or
 * underground unless something lets it; black not by day unless something lets it. A Mana Storm frees the dice.
 */
export function manaOff(s: GameState, p: Player | undefined, color: string, die = false): string {
  if (!p || (die && p.stormDice)) return '';
  const night = isNight(s), under = !!s.combat?.nightRules && s.time !== 'night';
  if (color === 'gold' && night && !p.goldAnytime) return under ? 'Gold mana cannot be used here: night rules apply underground.' : 'Gold mana cannot be used at night.';
  if (color === 'black' && !night && !p.blackAnytime) return 'Black mana cannot be used by day.';
  return '';
}
/** A red cross over mana that cannot be used now, with the reason. */
const crossed = (pic: string, why: string): string => (why ? `<span class="manaoff">${pic}</span>` : pic);
/** Dice already chosen for a card, Skill or Unit whose other choices are still open on this screen, and its name. */
let held: (HeldDice & { name: string }) | null = null;
/** The hero as the Source sees them: with the dice chosen so far for what is still being played counted as used. */
const withHeld = (p: Player): Player => (held ? { ...p, diceUsed: p.diceUsed + held.used, extraDice: p.extraDice + held.extra } : p);
/** The count beside the Source: how many dice the hero whose turn it is may still use, with why on pointing. */
function sourceCount(s: GameState): string {
  const p = s.players[currentPlayerId(s) ?? -1];
  if (!p || s.phase === 'tactics') return '';
  const n = sourceLeft(s, withHeld(p));
  const who = p.controller === 'human' && s.players.filter((x) => x.controller === 'human').length === 1 ? 'You' : p.name;
  const may = who === 'You' ? 'You may' : `${p.name} may`;
  const why = [
    `${may} still use ${n.left === 0 ? 'no' : n.left} ${n.left === 1 ? 'die' : 'dice'} from the Source this turn.`,
    n.locked ? 'Who Needs Magic? was used at its full value, which rules out Source dice for the rest of the turn.'
      : `This turn allows ${n.of} in all${n.used ? `, and ${n.used} ${n.used === 1 ? 'has' : 'have'} been used` : ''}: ${n.frozen ? "a rival's Source Freeze holds back the usual one" : 'one every turn'}${p.extraDice ? `, and ${p.extraDice} more from cards or Skills played this turn` : ''}.`,
    ...(held?.used ? [`${held.used === 1 ? 'One of them is' : `${held.used} of them are`} in use for ${held.name}, whose choices are still open. Closing them puts ${held.used === 1 ? 'the die' : 'the dice'} back.`] : []),
    'Cards and Skills such as Mana Draw allow more. A die is used up as soon as it is chosen to pay; mana tokens and crystals do not count.',
  ];
  return `<span class="srcleft${n.left ? '' : ' none'}" data-srcleft="${n.left}" ${tip(`<b class="ttitle">Source dice left: ${n.left}</b>${why.map((x) => line(kw(x))).join('')}`)}${watch(`srcleft-${p.id}`, n.left, 'pop')}><b>${n.left}</b> left</span>`;
}
const dice = (s: GameState): string => {
  const p = s.players[currentPlayerId(s) ?? -1];
  const none = !!p && s.phase !== 'tactics' && sourceLeft(s, withHeld(p)).left === 0;
  return shownDice(s).map((d, i) => {
    // A die chosen for something still being played looks taken, but keeps its state: nothing has been rolled or spent.
    const mine = d.takenBy === null && !!held?.dice.includes(i);
    const taken = d.takenBy !== null || mine;
    const why = !taken ? manaOff(s, p, d.color, true) : '';
    // A die kept with Mana Steal is shown with its hero (stolenDie), so its place here says where it went.
    const thief = s.players.find((x) => stolenOf(s, x)?.index === i);
    return `<span data-key="die-${i}" data-state="${d.color}-${d.takenBy !== null}"${why ? ' data-off="1"' : ''}${mine ? ' data-held="1"' : none && !taken ? ' data-noleft="1"' : ''} ${tip(`<b class="ttitle">${cap(d.color)} die</b>${line(kw(`One of the mana dice in the Source. ${mine ? `In use for ${held!.name}, whose choices are still open. Closing them puts it back.` : taken ? (thief ? `${thief.name} took it with Mana Steal. ${stolenOf(s, thief)!.used ? 'It has been used, and comes back here, rolled again, when this turn ends.' : `It stays with ${thief.name} until used.`}` : 'Already taken this turn.') : why ? why : none ? `Free, but ${p.name} has no Source dice left to use this turn.` : `Free to use as ${d.color} mana.`}`))}`)}>${crossed(dieSvg(d.color, taken, 30), why)}</span>`;
  }).join('');
};
/**
 * Which die a hero took with Mana Steal, and whether it was used. Once the actions are finished the game lets go of a
 * used one, but it lies there as used until play passes (`shownDice`), and so it still shows with the hero till then.
 */
function stolenOf(s: GameState, p: Player): { index: number; color: string; used: boolean } | null {
  if (p.stolenDie !== null) return s.source[p.stolenDie] ? { index: p.stolenDie, color: s.source[p.stolenDie].color, used: p.stolenUsed } : null;
  if (s.endOfTurn?.playerId !== p.id || !s.endOfTurn.dice) return null;
  const was = [...(game?.moves ?? [])].reverse().find((m) => m.action.type === 'endTurn' && m.actor === p.id)?.before.players[p.id];
  const die = was?.stolenUsed ? s.endOfTurn.dice.find((d) => d.index === was.stolenDie) : undefined;
  return die ? { ...die, used: true } : null;
}
/**
 * The die a hero holds with the Mana Steal tactic (Sam, 2026-12-28: "it should clearly show somewhere, perhaps in the
 * mana section that you have stolen a mana die"), or '' without one: beside their mana tokens above the hand (`pool`),
 * and beside their name among the Heroes. It is theirs until used, on top of the Source dice a turn allows, so it is
 * never one of the dice counted beside the Source. Once used it is shown as used until it goes back.
 */
function stolenDie(s: GameState, p: Player, pool: boolean): string {
  const die = stolenOf(s, p);
  if (!die) return '';
  const { color, used } = die;
  const mine = !used && !!held?.stolen && currentPlayerId(s) === p.id;
  const spent = used || mine;
  const word = used ? 'Used' : mine ? 'In use' : 'Stolen';
  const about = mine ? `In use for ${held!.name}, whose choices are still open. Closing them puts it back.`
    : used ? 'Used this turn. When the turn ends it is rolled again and goes back to the Source.'
    : `${p.name} took this die from the Source with Mana Steal. It gives one ${color} mana, on one turn of ${p.name}'s this Round, on top of the die a turn allows from the Source. Then it is rolled again and goes back.`;
  return `<span class="${pool ? 'stolendie' : 'chip stolenchip'}${spent ? ' spent' : ''}" data-key="${pool ? '' : 'p'}stolen-${p.id}" data-state="${color}-${used}" data-stolen="${used ? 'used' : mine ? 'held' : 'ready'}" aria-label="${word === 'Stolen' ? `Stolen ${color} die` : `Stolen ${color} die, ${word.toLowerCase()}`}" ${tip(`<b class="ttitle">Stolen ${color} die</b>${line(kw(about))}`)}>${dieSvg(color, spent, pool ? 30 : 17)}<b>${word}</b></span>`;
}
const mana = (rec: Record<string, number>, term: string, key: string, size = 16, off: (color: string) => string = () => ''): string =>
  Object.entries(rec).filter(([, n]) => n > 0).map(([c, n]) => `<span class="mana${off(c) ? ' off' : ''}" data-kw="${c === 'gold' || c === 'black' ? c : term}"${off(c) ? ` title="${esc(off(c))}"` : ''}${watch(`${key}-${c}`, n, 'pop')}>${crossed(crystalSvg(c, size), off(c))}${size > 16 ? `<b>${n}</b>` : `×${n}`}</span>`).join(' ') || '<span class="dim">none</span>';

/**
 * The hero's command tokens. Where the set paints the hero's Shield, each is a small Shield (G66): lit for each Unit
 * held, dim for each one still free, so how many Units the hero can still take can be counted at a glance.
 */
/** A hero's Skills, as a button that shows them large in the hand panel (G67). */
const skillsButton = (p: Player): string => {
  const ready = p.skills.filter((k) => !k.flipped).length;
  const first = p.skills[0] ? skillPicture(p.skills[0].id) : null;
  const icon = first ? pictureSvg(first, 16, 16, 'skillthumb') : iconSvg('level', 13);
  return `<button class="chip more herotab${handTab === 'skills' && tabFor === p.id ? ' on' : ''}" data-kw="skill" data-herotab="skills" data-hero="${p.id}" title="${esc(p.name)}'s Skills${p.skills.length ? `: ${ready} of ${p.skills.length} ready` : ''}. Click to see them.">${icon}Skills ${p.skills.length}</button>`;
};

/**
 * The hand panel's Skills or Units tab (G67): the hero's Skills, or Units as cards, large. The player's own are used
 * from here: a click opens that Skill's or Unit's choices. Another hero's are to look at only.
 */
function tabView(s: GameState, who: Player, own: boolean, legal: Action[]): string {
  if (handTab === 'skills') {
    const chaosNote = (k: Player['skills'][number]) => (k.chaos ? `The marker is on ${k.chaos}; the next step takes it to ${CHAOS_WHEEL[(CHAOS_WHEEL.indexOf(k.chaos) + 1) % CHAOS_WHEEL.length]}.${k.idle ? ' Unused last turn: it may be turned one step for nothing.' : ''}` : '');
    const tiles = who.skills.map((k) => {
      const acts = own ? legal.filter((a) => a.type === 'useSkill' && a.skill === k.id) : [];
      // Why a Skill of one's own cannot be used now, in one line (G106, with G93).
      const why = own && !acts.length ? skillWhyNot(s, who, k) : '';
      const marks = `${acts.length ? `<span class="usetag">Use${acts.every(fixedOf) ? LOCK : ''}</span>` : k.flipped ? `<span class="usetag used">${extraOf('icon-spent') ? pictureSvg(extraOf('icon-spent')!, 14, 14, 'picon spentmark') : ''}Used</span>` : ''}${why && !k.flipped ? `<span class="whynot">${esc(why)}</span>` : ''}`;
      // The tile shows the picture from its top edge and as much text as fits; pointing at it opens the whole of it:
      // the whole picture and all the words (skilltiles.ts).
      return `<div class="skilltile${k.flipped ? ' used' : ''}${acts.length ? ' usable' : ''}${s.combat && acts.some((a) => helpsPhase(a, s)) ? ' helps' : ''}${tabOpen === `skill-${k.id}` ? ' sel' : ''}" data-key="skill-${who.id}-${k.id}" data-state="${k.flipped}"${acts.length ? ` data-tabuse="skill-${k.id}" role="button" tabindex="0"` : ''} ${wholeTile(`${who.id}-${k.id}`, `${skillTip(k.id, k.flipped, chaosNote(k), 1, 0.5)}${marks}`)}>${skillTip(k.id, k.flipped, chaosNote(k), 1.5, 0)}${marks}</div>`;
    }).join('');
    return `<div class="tabcards skills">${tiles || `<span class="dim">${esc(who.name)} has no Skills yet: the first comes at Level 2.</span>`}</div>`;
  }
  const color = heroColor(who.hero, who.id);
  // Units that cannot fight here (a dungeon, a tomb, a monastery being burned) carry the place's mark, ready or not.
  const barred = s.combat?.noUnits && who.id === currentPlayerId(s) ? s.combat.site?.kind ?? 'dungeon' : '';
  const barWhy = barred ? `Units cannot be used ${barred === 'monastery' ? 'while burning a monastery' : `in a ${barred}`}.` : '';
  const cards = who.units.map((u, i) => {
    const acts = own ? legal.filter((a) => a.type === 'useUnit' && a.unit === i) : [];
    // A wounded Unit says what healing it costs: Healing equal to its level. A button when it can be paid now.
    const lvl = UNIT[u.id].level;
    const healAct = own ? legal.find((a) => a.type === 'healUnit' && a.unit === i) : undefined;
    const healWhy = `Healing one Wound of a Unit costs Healing equal to its level: ${lvl} for ${UNIT[u.id].name}.${own && !healAct ? (s.combat ? ' Healing cannot be used during a fight.' : ` ${who.name} has ${who.healPoints} Healing.`) : ''}`;
    const heal = u.wounds <= 0 ? '' : healAct
      ? `<button class="healtag" data-act="${legal.indexOf(healAct)}" data-unitheal ${tip(`<b class="ttitle">Heal ${esc(UNIT[u.id].name)}</b>${line(kw(healWhy))}`)}>Heal · ${lvl} Healing</button>`
      : `<span class="healtag" ${tip(`<b class="ttitle">Wounded</b>${line(kw(healWhy))}`)}>Needs ${lvl} Healing${own && who.healPoints > 0 && !s.combat ? ` · you have ${who.healPoints}` : ''}</span>`;
    const bar = barred && !u.bonded ? `<span class="unitbar" ${tip(`<b class="ttitle">Cannot be used here</b>${line(kw(barWhy))}`)}>${placeIcon(barred, 44) || iconSvg('dungeon', 44)}</span>` : '';
    const key = `unit-${who.id}-${i}-${u.id}`;
    // A ready Unit that could only give Move says why it cannot be used.
    const stuck = own && !acts.length && !u.spent && !u.wounds && noMoreMove({ kind: 'choice', options: unitAbilitiesOf(s, u.id).map((x) => x.effect) }, s, who) ? `<div class="tipnote">${NO_MORE_MOVE}.</div>` : '';
    return `<div class="unitslot${acts.length ? ' usable' : ''}${s.combat && acts.some((a) => helpsPhase(a, s)) ? ' helps' : ''}${bar ? ' barred' : ''}${tabOpen === `unit-${i}` ? ' sel' : ''}"${acts.length ? ` data-tabuse="unit-${i}" role="button" tabindex="0"` : ''}>${unitFace(u.id, { cls: 'card', unit: u, owner: { hero: who.hero, color }, terms: true, boost: boostOf(s, who, u), attrs: `data-key="${key}" data-state="${u.spent}-${u.wounds}-${boostOf(s, who, u).n}" ${tip(unitFace(u.id, { cls: 'big', terms: true, unit: u, owner: { hero: who.hero, color }, boost: boostOf(s, who, u) }) + unitNotes(u.id, u) + stuck)}` })}${acts.length ? `<span class="usetag">Use${acts.every(fixedOf) ? LOCK : ''}</span>` : ''}${bar}${heal}</div>`;
  }).join('');
  return `<div class="tabcards units">${cards || `<span class="dim">${esc(who.name)} has no Units. Recruit them at villages, keeps, mage towers, monasteries and cities.</span>`}</div>`;
}
/** Why a player's Skill cannot be used now (G106): used, always on, not in a fight, nothing to heal, not their turn. */
function skillWhyNot(s: GameState, who: Player, k: Player['skills'][number]): string {
  const def = SKILL[k.id];
  if (!def) return '';
  if (def.frequency === 'passive') return 'Always in effect';
  if (k.flipped) return def.frequency === 'round' ? 'Used this round' : 'Used this turn';
  // (Rules 6: the Skills that only give Move or Influence are used as the turn begins, without a click.)
  if (k.usedThisTurn) return s.rules >= 6 && AUTO_SKILLS.has(k.id) && currentPlayerId(s) === who.id ? 'Used by itself as your turn began' : 'Used this turn';
  if (currentPlayerId(s) !== who.id && !def.interactive) return 'Only on your turn';
  if (currentPlayerId(s) === who.id && noMoreMove(skillEffectOf(s, k.id), s, who)) return NO_MORE_MOVE;
  if (s.combat && /outside combat/i.test(def.effect)) return 'Not during combat';
  if (!s.combat && /^(?:in the )?(?:block|attack|ranged)/i.test(def.effect)) return 'Only in a fight';
  if (/\bheal\b/i.test(def.effect) && !who.hand.includes('wound') && !who.units.some((u) => u.wounds > 0)) return 'No Wounds to heal';
  if (who.actionDone) return 'Not after this turn\'s action';
  return 'Not usable right now';
}
/** What a play is called: the card (a Spell by the name of the half cast), the Skill or the Unit. */
function playName(a: Action, s: GameState): string {
  const p = s.players[currentPlayerId(s)!];
  if (a.type === 'useSkill') return SKILL[a.skill].name;
  if (a.type === 'useUnit') return UNIT[p.units[a.unit].id].name;
  if (a.type !== 'playCard') return '';
  const id = p.hand[a.handIndex];
  return (a.mode === 'strong' && SPELLS.find((x) => x.id === id)?.nightName) || CARDS[id].name;
}

/** The number a button carries to lead to these decisions. */
const toPick = (scope: string, path: string[]): number => pickTargets.push({ scope, path }) - 1;

/** The panel for these actions, where it stands and what its last button says. */
function decisions(s: GameState, p: Player, acts: Action[], scope: string, leaves: Leaf[]): { view: PanelView; key: string; scope: string; title: string; at: 'map' | 'side'; hidden: boolean; html: string } {
  const a = acts[0];
  const v = panelView(distinct(leaves, s), picks?.scope === scope ? picks.path : [], s);
  const again = a.type === 'again' ? p.again! : null;
  const title = again ? `Maximal Effect: ${CARDS[again.card].name}` : a.type === 'chooseCrystal' ? 'Choose a crystal' : a.type === 'yield' ? (s.mindRead!.steal ? 'Mind Steal' : 'Mind Read') : a.type === 'mindSteal' ? 'Mind Steal' : playName(a, s);
  const times = again?.strong ? 2 : 3;
  const sub = again ? `Time ${times - again.left + 1} of ${times}. You see what each brings before you choose the next.`
    : a.type === 'chooseCrystal' ? (p.crystalRolls?.rolls.includes('gold') && !p.crystalChoices.length ? 'The die came up gold: the colour is yours to choose.' : 'More than one colour was lost, and you may keep one of them.')
    : a.type === 'yield' ? `${s.players[s.mindRead!.by].name} named ${s.mindRead!.color}: one card of that colour goes to your discard pile.`
    : a.type === 'playCard' && (a.mode === 'basic' || a.mode === 'strong') ? `${headline(CARDS[p.hand[a.handIndex]][a.mode])}${((part) => (part ? `. ${part.gives ? `${part.gives}. ` : ''}${part.why}.` : ''))(leaves.some((x) => x.lists?.length) ? null : partOnly(CARDS[p.hand[a.handIndex]][a.mode], s, p, acts.filter((x) => x.type === 'playCard')))}`
    : a.type === 'useSkill' ? skillLine(SKILL[a.skill].effect) : '';
  const go = again || a.type === 'mindSteal' ? 'Do this' : a.type === 'chooseCrystal' ? 'Take it' : a.type === 'yield' ? 'Give it up' : `${a.type === 'playCard' ? 'Play' : 'Use'} ${title}`;
  // The map or the enemies stay in sight where they are part of the decision. (In a lesson whose coach has had to take
  // the side column, the panel leaves it that.)
  const seen = !!s.combat || acts.some((x) => 'ops' in x && x.ops.some((o) => o.op === 'terrain'));
  const at = seen && !(tutorial && s.combat && lowFight === fightId(s)) ? 'side' : 'map';
  const key = `${scope}|${s.round}.${s.turnIndex}|${again?.left ?? p.pendingCrystals}`;
  if (key !== panelKey) panelHidden = '';
  const hidden = panelHidden === key;
  const forced = again || a.type === 'chooseCrystal' || a.type === 'yield' || a.type === 'mindSteal';
  const html = panelHtml(v, {
    key: scope, title, sub, place: at, go, hidden, cancel: !forced, undo: !!forced && !!game?.canUndo(), pick: (path) => toPick(scope, path),
    card: (id) => cardFace(id, { cls: 'card', attrs: tip(cardFace(id, { cls: 'big', terms: true })) }),
    enemy: (i) => enemyPicture(s.combat!.enemies[i].enemyId),
    wound: iconSvg('wound', 30),
    mana: (label) => {
      const [, color, what] = /^pay (\w+)(?: Source)? (die|crystal|mana token)/i.exec(label) ?? [];
      return what === 'die' ? dieSvg(color, false, 24) : what === 'crystal' ? crystalSvg(color as 'red', 24) : what ? `<span class="tok" style="background:${manaColor(color as 'red')}"></span>` : '';
    },
  });
  return { view: v, key, scope, title, at, hidden, html };
}

/** A flight, or Units for free, picked from a card or Skill: what it asks is answered on the map, or as Units are hired. */
function openOnMap(acts: Action[]): void {
  dropChoice();
  sideMenu = null;
  inspect = null; asking = null; recruiting = null; buying = null; pile = null;
  if (isFreeRecruit(acts)) glory = { acts, index: null };
  else { aiming = acts[0]; aimView = { ...view }; }
  hideTips();
  if (aiming) showLandings();
  render(null);
}

/** Bring every space the flight can end on into view, with the hero. */
function showLandings(): void {
  const s = game!.state;
  const p = s.players[currentPlayerId(s)!];
  const spots = [[p.q, p.r], ...legalActions(applyAction(s, aiming!, true).state).flatMap((a) => (a.type === 'move' && a.fly ? [[a.q, a.r]] : []))].map(([q, r]) => spaceAt(`${q},${r}`));
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  const aspect = wrap && wrap.clientWidth > 0 && wrap.clientHeight > 0 ? wrap.clientWidth / wrap.clientHeight : 1.5;
  const [xs, ys] = [spots.map((c) => c[0]), spots.map((c) => c[1])];
  const pad = 2.6 * geo().column;
  const w = Math.max(Math.max(...xs) - Math.min(...xs) + pad, (Math.max(...ys) - Math.min(...ys) + pad * 1.9) * aspect, 8 * geo().column);
  // (The banner takes the top of the map: the spaces stand a little lower than the middle.)
  view = { auto: false, cx: (Math.max(...xs) + Math.min(...xs)) / 2, cy: (Math.max(...ys) + Math.min(...ys)) / 2 - (w / aspect) * 0.13, w };
}

/** The landing is picked: the card or Skill is played, and the hero flies there. */
function flyTo(k: string, sure = false): void {
  const a = aiming;
  if (!game || !a) return;
  const before = game.state;
  if (!sure) {
    const land = legalActions(applyAction(before, a, true).state).find((x) => x.type === 'move' && x.fly && `${x.q},${x.r}` === k);
    if (land && warnFirst([a, land], () => flyTo(k, true))) return;
  }
  const ms = perform(a);
  const ready = game.state;
  if (ready === before) return;
  setTimeout(() => {
    if (!game || game.state !== ready || replay) return;
    const go = legalActions(ready).find((x) => x.type === 'move' && x.fly && `${x.q},${x.r}` === k);
    if (go) perform(go);
  }, Math.max(240, Math.round(ms * 0.6)));
}

/** Which ability of the map is in use, in large letters over it, and what to click (Sam, 2026-12-29). */
function mapBanner(s: GameState, p: Player): string {
  if (s.combat) return '';
  const say = (name: string, words: string, cancel = false): string => `<div class="mapbanner" role="status" data-mapbanner><b>Using ${esc(name)} map ability</b><div><span>${kw(words)}</span>${cancel ? '<button data-closechoices title="Put the card back: nothing has been played (Esc)">Cancel</button>' : ''}</div></div>`;
  if (aiming && 'ops' in aiming) {
    const f = aiming.ops.find((o): o is Extract<Op, { op: 'flight' }> => o.op === 'flight')!;
    return say(playName(aiming, s), flightWords(f, p), true);
  }
  /** What brought it: the latest play of the turn that did. */
  const by = (op: Op['op'], other: string): string => { const m = [...game!.moves].reverse().find((x) => 'ops' in x.action && x.action.ops.some((o) => o.op === op)); return m ? playName(m.action, m.before) : other; };
  if (p.flight) return say(by('flight', 'a flight'), `${flightWords(p.flight, p)} Undo takes it back.`);
  if (p.spaceBending) return say('Space Bending', 'Until your turn ends, spaces two away count as next to you, and nobody is provoked.');
  return '';
}

/** Call to Glory: the Units for hire as at any place that recruits, each of them free (Sam, 2026-12-29). */
function gloryView(s: GameState, p: Player, legal: Action[]): string {
  if (!glory) return '';
  const color = heroColor(p.hero, p.id);
  const ways = glory.acts.flatMap((a) => { const o = 'ops' in a ? a.ops.find((x): x is Extract<Op, { op: 'recruitFree' }> => x.op === 'recruitFree') : undefined; return o ? [{ n: legal.findIndex((x) => JSON.stringify(x) === JSON.stringify(a)), o }] : []; });
  const name = playName(glory.acts[0], s);
  const { index } = glory;
  if (index !== null) {
    // (Units alike in every way are one choice: the first stands for them.)
    const choices = p.units.map((u, i) => {
      const w = ways.find(({ o }) => o.index === index && o.disband === i);
      const twin = !w && !u.bonded;
      return twin ? '' : `<div class="recruitcard${w ? ' ok' : ' off'}">${unitFace(u.id, { cls: 'card', unit: u, owner: { hero: p.hero, color }, terms: true })}${w ? `<button class="primary" data-act="${w.n}">${buttonIcon('unit')}Disband ${esc(UNIT[u.id].name)}${fixedOf(legal[w.n]) ? LOCK : ''}</button>` : '<span class="sitewhy">Bound by Bonds of Loyalty</span>'}</div>`;
    }).join('');
    return `<div class="pileview recruitview" data-gloryview><div class="pilehead"><b>Disband which Unit to make room for ${esc(UNIT[s.offers.units[index]].name)}?</b><button data-gloryback>\u25c2 Back</button><button data-gloryclose title="Close (Esc)">\u2715</button></div><div class="pilebody"><p class="pilenote">${kw('Every command token holds a Unit. The one you disband leaves for good.')}</p><div class="pilecards">${choices}</div></div></div>`;
  }
  const cards = s.offers.units.map((id, i) => {
    const mine = ways.filter(({ o }) => o.index === i);
    const plain = mine.find(({ o }) => o.disband === undefined && !o.bonds);
    const bonds = mine.find(({ o }) => o.bonds);
    const buttons = [
      plain ? `<button class="primary" data-act="${plain.n}">${buttonIcon('unit')}Recruit for free${fixedOf(legal[plain.n]) ? LOCK : ''}</button>` : '',
      mine.some(({ o }) => o.disband !== undefined) ? `<button class="primary" data-glorypick="${i}">${buttonIcon('unit')}Recruit for free, disbanding one of yours</button>` : '',
      bonds ? `<button data-act="${bonds.n}">${buttonIcon('unit')}Recruit for free under Bonds of Loyalty${fixedOf(legal[bonds.n]) ? LOCK : ''}</button>` : '',
    ].join('');
    return `<div class="recruitcard${mine.length ? ' ok' : ' off'}">${unitFace(id, { cls: 'card', terms: true, attrs: tip(unitFace(id, { cls: 'big', terms: true }) + unitNotes(id)) })}${buttons || `<span class="sitewhy">${s.offers.units.indexOf(id) < i ? 'The same Unit is offered twice: recruit the first' : 'No free command token'}</span>`}</div>`;
  }).join('');
  return `<div class="pileview recruitview" data-gloryview><div class="pilehead"><b>${esc(name)}: recruit one Unit for free</b><span class="chip">Command tokens free: ${Math.max(0, commandTokens(p) - p.units.length)}</span><button data-gloryclose title="Close without playing the card (Esc)">\u2715</button></div><div class="pilebody"><p class="pilenote">${kw('Any Unit on offer, wherever it is usually recruited, for no Influence.')}</p><div class="pilecards">${cards}</div></div></div>`;
}

/** The panel's buttons, and the cards in hand and the spaces of the map that answer it. */
function wirePanel(v: PanelView | null): void {
  const all = (at: string): HTMLElement[] => [...app().querySelectorAll<HTMLElement>(at)];
  const open = !!v && panelHidden !== panelKey;
  // In a narrow window it is a sheet at the foot of the screen, clear of the map's own frame.
  if (window.innerWidth <= 900) all('.cardpanel, .panelbar').forEach((el) => { if (!el.closest('.lockpop, .rewindpop')) app().append(el); });
  document.body.classList.toggle('panelopen', open);
  all('[data-panelhide]').forEach((el) => (el.onclick = () => { panelHidden = panelKey; hideTips(); render(null); }));
  all('[data-panelshow]').forEach((el) => (el.onclick = () => { panelHidden = ''; render(null); }));
  all('[data-panelundo]').forEach((el) => (el.onclick = () => document.getElementById('undo')?.click()));
  all('[data-glorypick]').forEach((el) => (el.onclick = () => { if (glory) glory.index = Number(el.dataset.glorypick); hideTips(); render(null); }));
  all('[data-gloryback]').forEach((el) => (el.onclick = () => { if (glory) glory.index = null; render(null); }));
  all('[data-gloryclose]').forEach((el) => (el.onclick = () => { dropChoice(); render(null); }));
  if (!v) return;
  // A card to give up, or to play along, may be clicked in the hand itself.
  const inHand = new Map<string, HTMLElement>();
  if (open) for (const el of all('.cardpanel .pstep:not(.later) [data-optcard]')) inHand.set(el.dataset.optcard!, el);
  if (v.steps.some((st) => !st.ahead && st.options.some((x) => x.card && /^(?:discard|throw away|with) |: give up /.test(x.label)))) all('.hand .card[data-cardid]').forEach((el) => {
    const to = inHand.get(el.dataset.cardid!);
    if (!to || Number(el.dataset.card) === selectedCard) return;
    el.classList.add('pickable');
    if (to.classList.contains('on')) el.classList.add('picked');
    el.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); to.click(); }, true);
  });
  // Pointing at a terrain shows every space of it.
  all('.cardpanel [data-optground]').forEach((el) => {
    const spaces = () => app().querySelectorAll(`#map polygon.hex[data-ground="${el.dataset.optground}"]`);
    const chosen = el.classList.contains('on');
    if (chosen) spaces().forEach((x) => x.classList.add('groundlit'));
    el.onpointerenter = () => { app().querySelectorAll('#map .groundlit').forEach((x) => x.classList.remove('groundlit')); spaces().forEach((x) => x.classList.add('groundlit')); };
    el.onpointerleave = () => { app().querySelectorAll('#map .groundlit').forEach((x) => x.classList.remove('groundlit')); const on = app().querySelector<HTMLElement>('.cardpanel .opt.on[data-optground]')?.dataset.optground; if (on) app().querySelectorAll(`#map polygon.hex[data-ground="${on}"]`).forEach((x) => x.classList.add('groundlit')); };
  });
}
/** The Skill or Unit whose choices are open in the tab (G67). */
let tabOpen: string | null = null;
/** What a Skill or Unit in the tab can do now: `skill-<id>` or `unit-<index>`. */
function tabActs(key: string): Action[] {
  if (!game) return [];
  const legal = preferTokens(game.legal(), tollCount(game.state));
  return legal.filter((a) => (a.type === 'useSkill' && `skill-${a.skill}` === key) || (a.type === 'useUnit' && `unit-${a.unit}` === key));
}

/** Whose Skills or Units the hand panel's tab shows now, for marking the button that opened it. */
let tabFor: number | null = null;
/** A hero's command tokens: how many, how many hold a Unit, and their marks (the hero's Shields where they are painted), one lit for each Unit. */
export function commandMarks(p: Player): { tokens: number; used: number; free: number; marks: string } {
  const tokens = commandTokens(p) + (p.skills.some((k) => k.id === 'norowas-bonds-of-loyalty') ? 1 : 0);
  const used = p.units.length;
  const marks = extraOf(`shield-${p.hero}`)
    ? Array.from({ length: Math.max(tokens, used) }, (_, i) => `<span class="cmd${i < used ? ' held' : ''}">${inlineSvg(shieldMark(heroColor(p.hero, p.id), 10, p.hero), 17, 28)}</span>`).join('')
    : iconSvg('unit', 13);
  return { tokens, used, free: Math.max(0, tokens - used), marks };
}
const commandChip = (p: Player, attrs: string): string => {
  const { tokens, used, free, marks } = commandMarks(p);
  const open = ` data-herotab="units" data-hero="${p.id}" title="${esc(p.name)}'s Units: ${used} of ${tokens} command token${tokens === 1 ? '' : 's'} used. Click to see them."`;
  if (!extraOf(`shield-${p.hero}`)) return `<button class="chip more herotab${handTab === 'units' && tabFor === p.id ? ' on' : ''}" data-kw="command"${attrs}${open}>${marks}Units ${used}/${tokens}</button>`;
  return `<button class="chip more cmdchip herotab${handTab === 'units' && tabFor === p.id ? ' on' : ''}" data-kw="command"${attrs}${open} aria-label="${used} Units, ${free} free command token${free === 1 ? '' : 's'}">${marks}<b>${used}/${tokens}</b></button>`;
};
const unitMini = (id: string, key: string, unit?: Player['units'][number], owner?: Player): string => {
  const who = owner ? { hero: owner.hero, color: heroColor(owner.hero, owner.id) } : undefined;
  return unitFace(id, { cls: 'mini', unit, owner: who, attrs: `data-key="${key}"${unit ? ` data-state="${unit.spent}-${unit.wounds}"` : ''} ${tip(unitFace(id, { cls: 'big', terms: true, unit, owner: who }) + unitNotes(id, unit))}` });
};
/**
 * An Advanced Action or Spell offer. At the end of each Round its oldest card (the first) leaves and a new one is
 * turned up at the end of the row, so the leaving card is marked, and a line under the row says so. Not in the
 * last Round, which ends the game.
 */
function cardOffer(s: GameState, ids: string[], note: string): string {
  const turns = s.round < s.totalRounds && ids.length > 0;
  const cards = ids.map((id, i) => {
    const leaving = turns && i === 0;
    const mini = cardMini(id, `offer-${id}`, leaving ? `${note} Leaves the offer at the end of this Round.` : note);
    return leaving ? `<span class="oslot leaving">${mini}<span class="obadge" title="At the end of this Round this card leaves the offer and a new one is turned up">⌛ Leaves</span></span>` : mini;
  }).join('');
  return `<div class="minis">${cards || '<span class="dim">none</span>'}</div>${turns ? `<div class="offernote">${kw('At the end of each Round the card marked ⌛ leaves and a new one is turned up on the right.')}</div>` : ''}`;
}
const cardMini = (id: string, key: string, note: string): string =>
  cardFace(id, { cls: 'mini', attrs: `data-key="${key}" ${tip(cardFace(id, { cls: 'big', terms: true }) + `<div class="tipnote">${kw(note)}</div>`)}` });

/** Under a hero's name: who is playing them. */
function whoPlays(p: Player): string {
  if (!online) return `${esc(p.hero)}${p.controller === 'ai' ? ' · AI' : ''}`;
  const seat = online.info.seats[p.id];
  if (seat.kind === 'ai') return 'AI';
  if (seat.kind === 'local') return `${esc(seat.name)} · host`;
  if (seat.who === null) return 'open seat';
  return `${esc(seat.name)}${online.present().has(seat.who) ? '' : ' · away'}`;
}

/**
 * A hero the game waits for, with who plays them: "Tovak (Hedi)" (Sam, 2026-12-29). Only the hero where no one else is
 * to be named: a game on one screen, an AI hero, an open seat, or a player who goes by the hero's own name.
 */
function withPlayer(p: Player): string {
  const seat = online?.info.seats[p.id];
  const name = seat && seat.kind !== 'ai' && seat.who !== null ? seat.name.trim() : '';
  return !name || [p.name, p.hero].some((x) => x.toLowerCase() === name.toLowerCase()) ? p.name : `${p.name} (${name})`;
}

/** Three counts for a hero: cards in hand, still to draw, and discarded. The hero whose hand is on screen can open the piles from them. */
function pileChips(p: Player, own: boolean, w: (name: string, value: number, flag?: string) => string): string {
  const set = p.tacticStore.length ? ` ${p.tacticStore.length} of them ${p.tacticStore.length === 1 ? 'is' : 'are'} set aside under Sparing Power.` : '';
  const counts: { key: string; label: string; n: number; icon: string; title: string; text: string; pile?: Pile }[] = [
    { key: 'hand', label: 'Hand', n: p.hand.length, icon: iconSvg('hand', 13), title: `${p.hand.length} card${p.hand.length === 1 ? '' : 's'} in hand`,
      text: `Hand limit ${p.handLimit}: at the end of each turn, cards are drawn back up to ${p.handLimit}. Keeps owned nearby and a conquered city raise the hand limit.` },
    { key: 'draw', label: 'Draw', n: unseen(p).length, icon: pileIcon('draw'), title: `Draw pile: ${unseen(p).length} card${unseen(p).length === 1 ? '' : 's'}`,
      text: `The cards still to be drawn this Round.${set}`, pile: 'draw' },
    { key: 'discard', label: 'Discard', n: p.discard.length, icon: pileIcon('discard'), title: `Discard pile: ${p.discard.length} card${p.discard.length === 1 ? '' : 's'}`,
      text: 'The cards played or discarded this Round. They are shuffled back into the deck when the Round ends.', pile: 'discard' },
  ];
  return counts.map((c) => {
    const about = tip(`<b class="ttitle">${c.title}</b>${line(kw(c.text))}${own && c.pile ? line('Click to look through it.', 'dim') : ''}`);
    const body = `${c.icon}<span class="clabel">${c.label}</span> ${c.n}`;
    if (own && c.pile) return `<button class="chip count${pile === c.pile && pileHero === null ? ' on' : ''}" data-count="${c.key}" data-pile="${c.pile}"${w(c.key, c.n)} ${about}>${body}</button>`;
    if (own) return `<span class="chip count" data-count="${c.key}"${w(c.key, c.n)} ${about}>${body}</span>`;
    // Another hero's piles open too (G67): hand and draw pile together, never saying which is which; the discards.
    const kind: Pile = c.key === 'discard' ? 'discard' : 'unplayed';
    const look = tip(`<b class="ttitle">${c.title}</b>${line(kw(c.text))}${line(kind === 'unplayed' ? `Click to see the cards ${p.name} has not played yet, in hand and to draw, together.` : 'Click to look through it.', 'dim')}`);
    return `<button class="chip count${pile === kind && pileHero === p.id ? ' on' : ''}" data-count="${c.key}" data-pile="${kind}" data-pilehero="${p.id}"${w(c.key, c.n)} ${look}>${body}</button>`;
  }).join('');
}

/** Escaped text with each hero's name marked, so it can be shown in the hero's colour. */
function namesIn(s: GameState, html: string): string {
  const names = s.players.map((p) => ({ name: esc(p.name), color: heroColor(p.hero, p.id) })).filter((x) => x.name).sort((a, b) => b.name.length - a.name.length);
  if (!names.length) return html;
  const re = new RegExp(`(^|[^\\w])(${names.map((x) => x.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w])`, 'g');
  return html.replace(re, (_, pre: string, name: string) => `${pre}<span class="hname" style="--hero:${names.find((x) => x.name === name)!.color}">${name}</span>`);
}

/**
 * The log: heroes in their colours, each space it names as a link that shows it on the map, and each card and Unit with
 * the card itself on pointing at its name, as in the offers (Sam, 2026-12-28).
 */
function logLines(s: GameState, lines: string[]): string {
  const shown = new Map<string, string>();
  const faceTip = (key: string, face: () => string): string => { if (!shown.has(key)) shown.set(key, tip(face())); return shown.get(key)!; };
  return lines.map((said) => logLine(s, said, faceTip)).join('<br>');
}
/** One line of it. `faceTip` attaches a card or a Unit, by a key of its own, to its name. */
function logLine(s: GameState, said: string, faceTip: (key: string, face: () => string) => string): string {
  return logParts(said, s).map(({ text, at, card, unit }) => {
    if (at) return `<span class="placelink" role="button" tabindex="0" data-place="${at}" title="Show it on the map">${esc(text)}</span>`;
    if (card) return `<span class="cardname" ${faceTip(card, () => cardFace(card, { cls: 'big', terms: true }))}>${esc(text)}</span>`;
    if (unit) return `<span class="cardname" ${faceTip(`unit ${unit}`, () => unitFace(unit, { cls: 'big', terms: true }) + unitNotes(unit))}>${esc(text)}</span>`;
    return namesIn(s, esc(text));
  }).join('');
}

const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

/**
 * The heroes in the order they play this Round, each with a word on their place in it. While tactics are being
 * chosen, those who have chosen come first, in the order their tactics give them, then those still to choose,
 * in the order they choose.
 */
export function heroOrder(s: GameState): { id: number; place: string; about: string }[] {
  if (s.phase === 'tactics') {
    const chosen = s.players.filter((p) => p.tactic !== null && !s.tacticsQueue.includes(p.id)).sort((a, b) => a.tactic! - b.tactic!);
    const waiting = s.tacticsQueue.filter((id) => s.players[id]);
    return [
      ...chosen.map((p, i) => ({ id: p.id, place: ORDINAL[i], about: `Has chosen tactic ${p.tactic}: plays ${ORDINAL[i]} of those who have chosen so far. Lower tactics play first.` })),
      ...waiting.map((id, i) => ({ id, place: i === 0 ? 'choosing' : `chooses ${ORDINAL[i]}`, about: i === 0 ? 'Choosing a tactic now. The hero with the least Fame chooses first.' : `Still to choose a tactic: chooses ${ORDINAL[i]} of those left. The hero with the least Fame chooses first.` })),
    ];
  }
  const order = s.turnOrder.length === s.players.length ? s.turnOrder : s.players.map((p) => p.id);
  return order.map((id, i) => ({ id, place: ORDINAL[i], about: `Plays ${ORDINAL[i]} this Round, set by the tactics: the lowest tactic number goes first.` }));
}

/**
 * One hero in the Heroes panel. `own`: the hero whose hand is on screen, whose piles can be opened from here.
 * `place`: where the hero plays this Round.
 */
function playerBox(s: GameState, p: Player, current: boolean, own = false, place?: { place: string; about: string }): string {
  const w = (name: string, value: number, flag = '') => watch(`p${p.id}-${name}`, value, flag);
  const record = lastTurn[p.id];
  // Master of Chaos shows where its marker stands and where it goes next.
  const chaosNote = (k: Player['skills'][number]) => (k.chaos ? `The marker is on ${k.chaos}; the next step takes it to ${CHAOS_WHEEL[(CHAOS_WHEEL.indexOf(k.chaos) + 1) % CHAOS_WHEEL.length]}.${k.idle ? ' Unused last turn: it may be turned one step for nothing.' : ''}` : '');
  const skills = p.skills.map((k) => `<span class="chip skill${k.flipped ? ' used' : ''}" data-key="skill-${p.id}-${k.id}" data-state="${k.flipped}" ${tip(skillTip(k.id, k.flipped, chaosNote(k)))}>${skillPicture(k.id) ? pictureSvg(skillPicture(k.id)!, 20, 20, 'skillthumb') : iconSvg(effectIcon(SKILL_EFFECTS[k.id]), 13)}${esc(SKILL[k.id].name)}${k.chaos ? ` · ${k.chaos}` : ''}${k.flipped && extraOf('icon-spent') ? pictureSvg(extraOf('icon-spent')!, 14, 14, 'picon spentmark') : ''}</span>`).join('');
  // What lasts beyond the action that made it: Skills lying in the centre of the table, tokens kept, things made ready.
  const note = (text: string, about: string) => `<span class="chip" ${tip(`<b class="ttitle">${esc(text)}</b>${line(kw(about))}`)}>${esc(text)}</span>`;
  const ce = s.center;
  const lasting = [
    ...(replay || s.phase !== 'turns' ? [] : manaRules(s, p, false)).filter((r) => r.left.length).map((r) => `<span class="chip bad tollchip" data-toll ${tip(`<b class="ttitle">${esc(r.name)}</b>${line(explained(r.about))}`)}>${iconSvg('wound', 14)}${esc(`${r.name.replace(/^.*'s (?=Mana )/, '')}: ${r.left.length > 3 ? `any mana but ${(['red', 'blue', 'green', 'white', 'gold', 'black'] as const).filter((c) => !r.left.includes(c)).join(' or ')}` : r.left.join(', ')}`)}</span>`),
    ce.exploit?.owner === p.id ? note(`Mana Exploit: ${ce.exploit.color}`, `Until ${p.name}'s next turn, the others take a Wound for using mana of any colour but ${ce.exploit.color}, once for each colour.`) : '',
    ce.weather === p.id ? note('Prayer of Weather', `Until ${p.name}'s next turn, terrain costs ${p.name} 2 less Move and everyone else 1 more.`) : '',
    ce.freeze === p.id ? note('Source Freeze', `Until ${p.name}'s next turn, the others cannot take their Source die. Then ${p.name} gains a crystal of a colour in the Source.`) : '',
    ce.howl === p.id ? note("Wolf's Howl", `Until ${p.name}'s next turn, the others' Units attack and block for 1 less.`) : '',
    ...(p.endless ?? []).map((color) => note(`Endless ${color} and black mana`, `A Ring thrown away: ${color} and black mana without end this turn, and Fame +1 for each ${color} Spell cast.`)),
    p.learning ? note('Learning ready', `Once this turn, ${p.learning.cost} Influence buys an Advanced Action from the offer.`) : '',
    p.ambush ? note('Ambush ready', `Your first Attack card this turn gets +${p.ambush.attack}, or your first Block card +${p.ambush.block}, whichever you play first. The bonus is of that card's own kind: a Siege Attack stays Siege, a Fire Block stays Fire. ${s.rules >= 7 ? 'A card played sideways as Attack or Block counts; Units and Skills neither get it nor use it up.' : 'Cards played sideways, Units and Skills neither get it nor use it up.'}`) : '',
    p.agility ? note('Agility', p.agility.ranged ? 'In a fight this turn, Move played becomes Attack one for one in the Attack phase, or Ranged Attack two for one in the Ranged & Siege phase.' : 'In a fight this turn, Move played becomes Attack one for one (kept until the Attack phase).') : '',
    p.diplomacy ? note('Diplomacy', 'In a fight this turn, Influence can be used as Block.') : '',
    p.crystalsReturn ? note('Crystal Mastery', 'Crystals spent this turn come back at its end.') : '',
    p.ignoreReputation ? note('Arcane Disguise', 'Reputation is ignored this turn.') : '',
    ce.vengeance === p.id ? note("Nature's Vengeance", `Until ${p.name}'s next turn, every attack is 1 harder for the others to block.`) : '',
    ce.suppression?.owner === p.id ? note(`Mana Suppression${ce.suppression.tokens.length ? `: ${ce.suppression.tokens.join(', ')}` : ''}`, `Until ${p.name}'s next turn, the first basic mana each of the others uses in a turn costs one more of its colour, left on this Skill. Then ${p.name} gains a crystal of one of those colours.`) : '',
    ...(p.claims ?? []).map((claim) => { const color = s.source[claim.die]?.color ?? 'a'; return note(`Mana Claim: ${color} die`, `${p.name} holds the ${color} die until the Round ends${claim.each ? `, and gains a ${color} mana token at the start of each turn` : ''}.`); }),
    ...(s.curses ?? []).filter((curse) => curse.owner === p.id).map((curse) => note(`Mana Curse: ${curse.color}`, `Until the Round ends, each other hero takes a Wound, once a turn, for using ${curse.color} mana.`)),
    ...(p.puppets ?? []).map((id) => note(`Kept: ${ENEMY[id].name}`, 'An enemy token kept by Puppet Master. In a fight it can be given up for Attack of half its attack, or Block of half its Armor.')),
    p.unitBoost ? note('Leadership ready', 'The next Unit used gets Block +3, Attack +2 or Ranged Attack +1.') : '',
    p.shapeshift ? note('Shapeshift ready', 'The next Basic Action may give Move, Attack or Block in place of one another.') : '',
    p.cardAttackBonus ? note('Deadly Aim ready', 'The next card that attacks gives more.') : '',
    // Underground Travel goes under the land, not over it, and Underground Attack comes up inside a fortified site.
    p.flight ? (p.flight.assault ? note('Underground Attack ready', 'Choose the fortified site on the map to come up inside.')
      : p.flight.avoid?.length ? note('Underground Travel ready', 'Choose on the map where to come up.')
      : note('Flight ready', 'A flight is waiting: choose where to land on the map.')) : '',
    p.spaceBending ? note('Space Bending', 'This turn spaces two away count as next to the hero, and nobody is provoked.') : '',
    p.timeBending ? note('Time Bending', 'At the end of this turn the cards played return to hand and another turn follows.') : '',
    p.setAside?.length ? note(`Set aside: ${p.setAside.length}`, 'Cards set aside until the end of the Round.') : '',
  ].join('');
  const wounds = [...p.deck, ...p.hand, ...p.discard].filter((id) => id === 'wound').length;
  const tactic = p.tactic ? TACTICS[s.time].find((t) => t.number === p.tactic) : null;
  // The hero whose turn it is (or who is choosing a tactic) stands out in their own colour, with a word on why.
  // During a replay (G134) the hero whose turn is played back says "Replaying", in a look of its own, and the hero
  // whose turn it really is keeps a quiet word that it still is: nobody takes the replay for the live game.
  const replaying = !!replay && current;
  const liveId = replay && game && game.state.phase !== 'gameOver' ? currentPlayerId(game.state) : null;
  const live = replay !== null && liveId === p.id;
  const now = replaying ? 'Replaying' : current ? (s.phase === 'tactics' ? 'Choosing a tactic' : 'Playing now') : '';
  const nowTag = replaying
    ? `<span class="nowtag replay" data-now="replaying" ${tip(`<b class="ttitle">Replaying</b>${line(kw(`${p.name}'s last turn is being played back. The game itself has not changed${live ? `, and it is still ${p.name}'s turn` : ''}.`))}`)}>↺ Replaying</span>`
    : live ? `<span class="nowtag quiet" data-now="live" ${tip(`<b class="ttitle">Their turn</b>${line(kw(`It is still ${p.name}'s turn in the game; what is on screen is a replay.`))}`)}>Their turn</span>`
    : now ? `<span class="nowtag" data-now="${s.phase === 'tactics' ? 'tactic' : 'playing'}">${now}</span>` : '';
  // Once the end of the Round is announced, each hero says whether their last turn is still to come (G79).
  const ending = lastTurns(s);
  const lastTag = !ending ? '' : ending.by === p.id
    ? `<span class="lasttag done" ${tip(`<b class="ttitle">Announced the end of the Round</b>${line(kw(`${p.name} announced that the Round ends: every other hero has one last turn.`))}`)}>⌛ Announced the end</span>`
    : ending.left.includes(p.id)
      ? `<span class="lasttag" ${tip(`<b class="ttitle">Last turn to come</b>${line(kw(`${p.name} has one last turn before the Round ends.`))}`)}>⌛ Last turn${current ? ' (now)' : ''}</span>`
      : `<span class="lasttag done">Last turn done</span>`;
  // Each hero folds on its own to one line (G39), remembered per seat.
  const shut = folds().has(`hero-${p.id}`);
  // G110 (reopened 2026-12-06): the box uses its whole width. The portrait stands at the left with the header line
  // beside it, Replay at that line's right end (its word gives way to the mark alone where the line is tight), and
  // the chips flow in lines under the header: beside the portrait at first, then under it, to the right edge.
  const rp = `<button class="rp" data-replay="${p.id}" ${record && !replay ? '' : 'disabled'} aria-label="Replay ${esc(p.name)}'s last turn" title="${record ? `Watch ${esc(p.name)}'s last turn again` : turnsLost.has(p.id) ? `${esc(p.name)}'s last turn was too large to keep with the saved game, so it cannot be replayed. Their next turn can.` : 'No finished turn to replay yet'}">▶<span class="rpword"> Replay</span>${!record && turnsLost.has(p.id) ? '<span class="rplost"> · not kept</span>' : ''}</button>`;
  return `<div class="player${current ? ' cur' : ''}${replaying ? ' replaying' : ''}${live && !replaying ? ' live' : ''}${shut ? ' pclosed' : ''}" data-key="player-${p.id}" style="--hero:${heroColor(p.hero, p.id)}">${nowTag}${lastTag}<div class="phead"><span class="pport" data-key="portrait-${p.id}" ${tip(heroTip(s, p))}>${heroPortrait(p.hero, heroColor(p.hero, p.id), 46)}</span>
    ${rp}
    <div class="pname"><button class="pfold" data-pfold="${p.id}" aria-expanded="${!shut}" title="${shut ? 'Open' : 'Fold'} ${esc(p.name)}">${shut ? '▸' : '▾'}</button>${place ? `<span class="chip order" data-key="order-${p.id}" data-state="${esc(place.place)}" ${tip(`<b class="ttitle">${esc(cap(place.place))}</b>${line(kw(place.about))}`)}>${esc(place.place)}</span> ` : ''}<b class="hname" style="--hero:${heroColor(p.hero, p.id)}">${esc(p.name)}</b> <span class="dim">${whoPlays(p)}</span>${tactic ? `<span class="chip tac" data-key="tac-${p.id}" data-state="${tactic.number}" ${tip(`${tacticPicture(tactic.name) ? bandSvg(tacticPicture(tactic.name)!, 480 / 272, 0.5) : ''}<b class="ttitle">Tactic ${tactic.number}: ${esc(tactic.name)}</b>${line(kw(tactic.effect))}`)}>${tactic.number} ${esc(tactic.name)}</span>` : ''}${stolenDie(s, p, false)}</div>
    <div class="pchips"><div class="bar">${chip('fame', `${p.fame}${nextLevelAt(p) === null ? '' : `/${nextLevelAt(p)}`}`, '', '', `${w('fame', p.fame)} ${tip(levelTip(p))}`)}${chip('level', `Lv ${p.level}`, '', '', `${w('level', p.level)} ${tip(levelTip(p))}`)}${chip('reputation', `${p.reputation > 0 ? '+' : ''}${p.reputation}`, '', 'more repchip', `${w('rep', p.reputation)} ${tip(reputationTip(p))}`)}${chip('armor', `${p.armor}`, 'armor', 'more', w('armor', p.armor))}${wounds ? chip('wound', `${wounds}`, 'wound', 'bad more', w('wounds', wounds, 'bad')) : ''}</div><div class="bar heroicons">${skillsButton(p)}${commandChip(p, w('units', p.units.length))}${pileChips(p, own, w)}</div>${Object.values(p.crystals).some((n) => n > 0) ? `<div class="bar pcrystals"><span class="chip" data-kw="crystal">${mana(p.crystals, 'crystal', `c${p.id}`)}</span></div>` : ''}</div></div>
    ${lasting ? `<div class="bar">${lasting}</div>` : ''}</div>`;
}

// ---------------------------------------------------------------- dealing with the locals (G72)

/** Which Units a site recruits: by kind of place, or any in a conquered white city. Null: none here. */
function recruitsAt(h: Hex, p: Player): string | null {
  switch (h.site) {
    case 'village': return 'village';
    case 'monastery': return h.burned ? null : 'monastery';
    case 'keep': return h.owner === p.id ? 'keep' : null;
    case 'mageTower': return h.owner !== undefined ? 'mageTower' : null;
    case 'city': return cityTaken(h) ? (h.color === 'white' ? 'any' : 'city') : null;
    default: return null;
  }
}
const cityTaken = (h: Hex): boolean => h.site === 'city' && h.owner !== undefined;

/** Influence to spend here: the Reputation modifier and a city's Shields count once, at the first dealing. Null: they refuse. */
function influenceAt(p: Player, h: Hex): number | null {
  if (p.interacted) return p.influencePoints;
  const m = p.ignoreReputation ? 0 : reputationModifier(p.reputation);
  if (m === null) return null;
  return p.influencePoints + m + (h.site === 'city' ? h.shields?.[p.id] ?? 0 : 0);
}

/** The Influence the counter shows (influenceChip): what there is to spend here, or what was gathered where nobody deals. */
const influenceShown = (s: GameState, p: Player): number => (dealsHere(s, p) ? influenceAt(p, s.hexes[`${p.q},${p.r}`]) ?? p.influencePoints : p.influencePoints);

interface SiteOption { key: string; label: string; cost: string; acts: Action[]; why: string; term?: string; about: string }

/** Everything a hero may do with the locals where they stand, each with its cost, and why it cannot be done when it cannot. */
function siteOptions(s: GameState, p: Player, legal: Action[]): { place: string; options: SiteOption[] } | null {
  const h = s.hexes[`${p.q},${p.r}`];
  if (!h?.site || s.phase !== 'turns' || s.combat || s.endOfTurn || s.bannerQueue?.length) return null;
  const site = h.site;
  const dealsHere = ['village', 'monastery', 'keep', 'mageTower', 'city'].includes(site);
  // On another hero's space nobody can be dealt with (rules 9): the turn panel says so instead (passBox).
  if (!dealsHere || passingThrough(s, p)) return null;
  if ((site === 'keep' || site === 'mageTower' || site === 'city') && recruitsAt(h, p) === null && !(site === 'city' && cityTaken(h))) return null;
  const place = site === 'city' && h.color ? `the ${h.color} city` : `the ${SITE_INFO[site].name.toLowerCase()}`;
  const inf = influenceAt(p, h);
  const have = inf ?? p.influencePoints;
  const needs = (n: number) => `Needs ${n} Influence (you have ${Math.max(0, have)})`;
  const done = p.rested ? 'You rested this turn' : p.actionDone ? 'Your action this turn is taken' : '';
  const refuse = inf === null ? `The locals refuse to deal with you (Reputation ${p.reputation})` : '';
  const block = done || refuse;
  const options: SiteOption[] = [];
  // Recruit: one option, opening the Units this place recruits.
  const at = recruitsAt(h, p);
  if (at) {
    const acts = legal.filter((a) => a.type === 'recruit');
    const offered = s.offers.units.filter((id) => at === 'any' || UNIT[id].recruitAt.includes(at as never));
    const discount = p.recruitDiscount?.amount ?? 0;
    const cheapest = offered.length ? Math.min(...offered.map((id) => Math.max(0, UNIT[id].cost - discount))) : 0;
    const room = commandFree(p) || p.units.some((u) => !u.bonded) || bondsFree(p);
    const why = acts.length ? '' : block || (p.noRecruit ? 'No recruiting this turn' : !offered.length ? `No Units on offer that ${place} recruits` : !room ? 'No free command token' : needs(cheapest));
    options.push({ key: 'recruit', label: 'Recruit', cost: offered.length ? `from ${cheapest} Influence` : '', acts, why, term: 'unit', about: `Hire a Unit from the offer that ${place} recruits, paying its cost in Influence. With no command token free, one of your Units is disbanded to make room.` });
  }
  // Healing at a village or monastery.
  if (site === 'village' || (site === 'monastery' && !h.burned)) {
    const cost = site === 'village' ? 3 : 2;
    const acts = legal.filter((a) => a.type === 'buyHealing');
    const hurt = p.hand.includes('wound') || p.units.some((u) => u.wounds > 0);
    const toHeal = p.hand.filter((c) => c === 'wound').length + p.units.reduce((n, u) => n + (u.wounds > 0 ? 1 : 0), 0);
    options.push({ key: 'heal', label: 'Buy healing', cost: `${cost} Influence a point${toHeal ? ` · ${toHeal} Wound${toHeal === 1 ? '' : 's'} to heal` : ''}`, acts, why: acts.length ? '' : block || (!hurt ? 'No Wounds to heal' : needs(cost)), term: 'heal', about: `One point of Healing for ${cost} Influence: it heals a Wound in your hand, or a wounded Unit's Wound.` });
  }
  // Advanced Actions among the Units at a monastery (rules 8).
  if (site === 'monastery' && !h.burned && s.offers.monastery) {
    const acts = legal.filter((a) => a.type === 'buy' && !!a.monastery);
    options.push({ key: 'advanced', label: 'Buy an Advanced Action', cost: '6 Influence', acts, why: acts.length ? '' : block || (s.offers.monastery.length ? needs(6) : 'None on offer until the next Round'), term: 'advanced', about: 'An Advanced Action from among the Units on offer, for 6 Influence. It goes on top of your draw pile.' });
  }
  // Spells at a conquered mage tower or blue city; Advanced Actions in a green city; an Artifact in a red city.
  if ((site === 'mageTower' && h.owner !== undefined) || (cityTaken(h) && h.color === 'blue')) {
    const acts = legal.filter((a) => a.type === 'buy' && a.item === 'spell');
    options.push({ key: 'spell', label: 'Buy a Spell', cost: '7 Influence and a mana of its colour', acts, why: acts.length ? '' : block || (have < 7 ? needs(7) : 'No mana of a colour on offer'), term: 'spell', about: 'A Spell from the offer, for 7 Influence and one mana of the Spell\'s colour. It goes on top of your draw pile.' });
  }
  if (cityTaken(h) && h.color === 'green') {
    const acts = legal.filter((a) => a.type === 'buy' && a.item === 'advancedAction' && !a.learn);
    options.push({ key: 'advanced', label: 'Buy an Advanced Action', cost: '6 Influence', acts, why: acts.length ? '' : block || needs(6), term: 'advanced', about: 'An Advanced Action from the offer, or the unseen top card of the deck, for 6 Influence. It goes on top of your draw pile.' });
  }
  if (cityTaken(h) && h.color === 'red') {
    const acts = legal.filter((a) => a.type === 'buy' && a.item === 'artifact');
    options.push({ key: 'artifact', label: 'Buy an Artifact', cost: '12 Influence', acts, why: acts.length ? '' : block || (s.decks.artifacts.length ? needs(12) : 'No Artifacts left'), term: 'artifact', about: 'For 12 Influence. At the end of your turn you draw two Artifacts and keep one, which goes on top of your draw pile.' });
  }
  if (site === 'village') {
    const acts = legal.filter((a) => a.type === 'plunder');
    options.push({ key: 'plunder', label: 'Plunder', cost: `Lose 1 Reputation → ${plunderDraw(p)}`, acts, why: acts.length ? '' : p.plundered ? 'Already plundered this turn' : p.interacted ? 'Not after dealing with the locals' : done || 'Only at the start of your turn', term: 'reputation', about: 'Burn the village\'s goods: draw 2 cards now. Costs 1 Reputation. Only at the start of a turn, before anything else.' });
  }
  if (site === 'monastery' && !h.burned) {
    const acts = legal.filter((a) => a.type === 'burnMonastery');
    options.push({ key: 'burn', label: 'Burn the monastery', cost: 'Lose 3 Reputation and fight → win an Artifact', acts, why: acts.length ? '' : p.interacted ? 'Not after dealing with the locals' : done || 'Not possible right now', term: 'reputation', about: 'Fight a violet enemy here. Beaten, the monastery is burned and you gain an Artifact; nobody can recruit or buy here again. Costs 3 Reputation; your action for this turn.' });
  }
  return options.length ? { place, options } : null;
}

/** What plundering would draw now (G99): two cards, or fewer when the draw pile holds fewer. */
export function plunderDraw(p: Player): string {
  const n = Math.min(2, p.deck.length);
  return n === 2 ? 'draw 2 cards' : n === 1 ? 'draw 1 card (only 1 left in your draw pile)' : 'draw nothing (your draw pile is empty)';
}
/** The mark of one of the locals' options (G123). */
const siteOptIcon = (key: string): string => {
  switch (key) {
    case 'recruit': return actionIcon('', { type: 'recruit', index: 0 } as Action);
    case 'heal': return buttonIcon('heal');
    case 'spell': return actionIcon('', { type: 'buy', item: 'spell' } as Action);
    case 'advanced': return actionIcon('', { type: 'buy', item: 'advancedAction' } as Action);
    case 'artifact': return actionIcon('', { type: 'buy', item: 'artifact' } as Action);
    case 'plunder': return buttonIcon('plunder');
    case 'burn': return buttonIcon('burn');
    default: return buttonIcon('special');
  }
};
/** Standing on another hero's space (rules 9): what can still be done, and what ending the turn here would cost. */
function passBox(s: GameState, p: Player): string {
  if (s.phase !== 'turns' || s.combat || s.endOfTurn || !passingThrough(s, p)) return '';
  return `<div class="twarn pass" data-passbox><b>You are on ${esc(heroesIn(s, s.hexes[`${p.q},${p.r}`], p.id))}'s space</b>${kw(`Walk on, or explore from here. If your turn ends here, you go back to the nearest safe space and take ${wounds(withdrawal(s, p))}, one for each space.`)}</div>`;
}
/** The box listing the locals' options where the hero stands (G72). */
function siteBox(s: GameState, p: Player, legal: Action[], tree: (acts: Action[], scope: string, heading?: string) => string): string {
  const site = siteOptions(s, p, legal);
  if (!site) return '';
  const h = s.hexes[`${p.q},${p.r}`];
  const inf = influenceAt(p, h);
  const rows = site.options.map((o) => {
    // Recruit, and buying an Advanced Action or a Spell, open the offer in a pop-up of cards (Sam, 2026-12-08).
    const popup = POPUP_OPTIONS.includes(o.key);
    const one = o.acts.length === 1 && !popup;
    const attrs = one ? `data-act="${legal.indexOf(o.acts[0])}"` : o.acts.length ? `data-siteopt="${o.key}"` : 'disabled';
    const lock = o.acts.length && o.acts.every(fixedOf) ? LOCK : '';
    const help = tip(`<b class="ttitle">${esc(o.label)}</b>${line(kw(o.about))}${o.why ? line(esc(o.why), 'bad') : ''}`);
    return `<div class="siteopt${o.acts.length ? '' : ' off'}${siteOpen === o.key ? ' open' : ''}"><button ${attrs} ${help}>${siteOptIcon(o.key)}${esc(o.label)}${lock}${o.acts.length > 1 && !popup ? ' <span class="more">\u25b8</span>' : ''}</button><span class="sitecost">${iconText(o.cost, false, 15)}</span>${o.why ? `<span class="sitewhy">${esc(o.why)}</span>` : ''}</div>`
      + (siteOpen === o.key && !popup && o.acts.length > 1 ? `<div class="choices">${tree(o.acts, `site-${o.key}`, `<b>${esc(o.label)}</b>`)}<button class="closex" data-siteclose title="Close">\u2715</button></div>` : '');
  }).join('');
  return `<div class="sitebox" data-key="sitebox"><h3>${placeIcon(h.site!, 20)}At ${esc(site.place)}<span class="siteinf">${inf === null ? 'They will not deal with you' : `Influence to spend: ${inf}`}</span></h3>${rows}</div>`;
}

/** Which of the locals' options is open, and the recruiting pop-up's step (G72). */
let siteOpen: string | null = null;
/** The locals' options that open a pop-up of cards: the Units to recruit, the Advanced Actions or Spells to buy. */
const POPUP_OPTIONS = ['recruit', 'advanced', 'spell'];
/** Which offer the buying pop-up shows (Sam, 2026-12-08: buying an Advanced Action works as recruiting does). */
let buying: 'advanced' | 'spell' | null = null;
/** Learning's pop-up of the Advanced Actions on offer is open (Sam, 2026-12-08: like buying one at a site). */
let learningOpen = false;

/** What Learning lets the hero take this turn, wherever they stand: the offer with card faces, as at a Monastery. */
function learningView(s: GameState, p: Player, legal: Action[]): string {
  if (!learningOpen || !p.learning) return '';
  const { cost, to } = p.learning;
  const inf = p.influencePoints;
  const cards = s.offers.advanced.map((id, index) => {
    const a = legal.find((x): x is Extract<Action, { type: 'buy' }> => x.type === 'buy' && x.item === 'advancedAction' && x.index === index && !!x.learn);
    const button = a
      ? `<button class="primary" data-act="${legal.indexOf(a)}">${siteOptIcon('advanced')}Take for ${cost} Influence${fixedOf(a) ? LOCK : ''}</button>`
      : `<span class="sitewhy">${inf < cost ? `Needs ${cost} Influence (you have ${Math.max(0, inf)})` : 'Not possible right now'}</span>`;
    return `<div class="recruitcard${a ? ' ok' : ' off'}">${cardFace(id, { cls: 'card', terms: true, attrs: `data-peek ${tip(cardFace(id, { cls: 'big', terms: true }))}` })}${button}</div>`;
  }).join('');
  const note = `Learning: once this turn, one Advanced Action from the offer for ${cost} Influence, ${to === 'hand' ? 'into your hand' : 'to your discard pile'}. Play cards for Influence first if you need more.`;
  return `<div class="pileview recruitview buyview" data-learnview><div class="pilehead"><b>Learning: take an Advanced Action</b><span class="chip">Influence to spend: ${inf}</span><button data-learn-close title="Close (Esc)">\u2715</button></div><div class="pilebody"><p class="pilenote">${kw(note)}</p><div class="pilecards">${cards || '<div class="pilenone">No Advanced Actions on offer.</div>'}</div></div></div>`;
}
let recruiting: { step: 'pick' } | { step: 'disband'; index: number } | null = null;

/** What pays, in a word or two beside its picture. */
function manaWord(pay: Payment, s: GameState): string {
  switch (pay.from) {
    case 'token': return 'Token';
    case 'goldToken': return 'Gold token';
    case 'crystal': return 'Crystal';
    case 'stolen': return 'Stolen die';
    case 'die': { const shown = s.source[pay.index]?.color; return shown && shown !== pay.as ? `${cap(shown)} die` : 'Die'; }
    default: return cap(payText(pay, s));
  }
}
/** What pays, drawn small: the Source die as it lies, the crystal, or the mana token. */
function manaMark(pay: Payment, s: GameState): string {
  switch (pay.from) {
    case 'die': case 'stolen': return dieSvg(s.source[pay.index]?.color ?? pay.as, false, 15);
    case 'blackDie': return dieSvg('black', false, 15);
    case 'crystal': return crystalSvg(pay.color, 15);
    default: return `<span class="tok" style="background:${manaColor(pay.from === 'token' ? pay.color : pay.from === 'goldToken' ? 'gold' : 'black')}"></span>`;
  }
}

/**
 * The Advanced Actions (at a monastery or a green city) or Spells (at a mage tower or blue city) on offer, each card
 * with its price and a button to buy it, or why it cannot be bought now: laid out as the Units to recruit are (Sam,
 * 2026-12-08 and 2026-12-27). A Spell that several kinds of mana could pay for has a button for each (rules 8).
 */
function buyView(s: GameState, p: Player, legal: Action[]): string {
  if (!buying) return '';
  const site = siteOptions(s, p, legal);
  const opt = site?.options.find((o) => o.key === buying);
  if (!site || !opt) return '';
  const h = s.hexes[`${p.q},${p.r}`];
  const spell = buying === 'spell';
  const monastery = h.site === 'monastery';
  const ids = spell ? s.offers.spells : monastery ? s.offers.monastery ?? [] : s.offers.advanced;
  const cost = spell ? 7 : 6;
  const inf = influenceAt(p, h) ?? p.influencePoints;
  type Buy = Extract<Action, { type: 'buy' }>;
  const card = (index: number, face: string, color: string | null): string => {
    const ways = legal.filter((x): x is Buy => x.type === 'buy' && x.item === (spell ? 'spell' : 'advancedAction') && x.index === index && !x.learn && !!x.monastery === monastery);
    const why = ways.length ? '' : opt.why || (inf < cost ? `Needs ${cost} Influence (you have ${Math.max(0, inf)})` : color ? `No ${color} mana to pay with` : 'Not possible right now');
    const mana = (a: Buy): string => (a.payment ? ` and a ${payText(a.payment, s)}${a.tax ? ` and a ${payText(a.tax, s)}` : ''}` : '');
    const marks = (a: Buy): string => [a.payment, a.tax].flatMap((x) => (x ? [manaMark(x, s)] : [])).join('');
    const buttons = ways.length > 1
      ? `<small class="buyways">${kw(`Buy for ${cost} Influence and:`)}</small><div class="buypays">${ways.map((a) => { const full = `Buy for ${cost} Influence${mana(a)}`; return `<button class="primary" data-act="${legal.indexOf(a)}" title="${esc(full)}" aria-label="${esc(full)}">${marks(a)}${esc([a.payment, a.tax].flatMap((x) => (x ? [manaWord(x, s)] : [])).join(' + '))}${fixedOf(a) ? LOCK : ''}</button>`; }).join('')}</div>`
      : ways.map((a) => `<button class="primary" data-act="${legal.indexOf(a)}">${siteOptIcon(buying!)}Buy for ${cost} Influence${esc(mana(a))}${fixedOf(a) ? LOCK : ''}</button>`).join('');
    return `<div class="recruitcard${ways.length ? ' ok' : ' off'}">${face}${buttons || `<span class="sitewhy">${esc(why)}</span>`}</div>`;
  };
  const cards = ids.map((id, index) => card(index, cardFace(id, { cls: 'card', terms: true, attrs: `data-peek ${tip(cardFace(id, { cls: 'big', terms: true }))}` }), spell ? CARDS[id].color : null));
  // At a green city the top card of the deck is for sale too, unseen (rules 8).
  if (!spell && !monastery && s.rules >= 8 && s.decks.advanced.length) cards.push(card(-1, cardBack('advanced', 'Top card of the deck, unseen until you buy it'), null));
  const what = spell ? 'Spells' : 'Advanced Actions';
  const once = p.interacted ? '' : ', with your Reputation counted once';
  const note = spell ? `The Spells on offer. Each costs 7 Influence${once}, and a mana of its colour. It goes on top of your draw pile.`
    : monastery ? `The Advanced Actions that monasteries sell. Each costs 6 Influence${once}. It goes on top of your draw pile.`
    : `The Advanced Actions on offer. Each costs 6 Influence${once}. It goes on top of your draw pile.`;
  return `<div class="pileview recruitview buyview" data-buyview="${buying}"><div class="pilehead"><b>Buy ${spell ? 'a Spell' : 'an Advanced Action'} at ${esc(site.place)}</b><span class="chip">Influence to spend: ${inf}</span><button data-buy-close title="Close (Esc)">\u2715</button></div><div class="pilebody"><p class="pilenote">${kw(note)}</p><div class="pilecards">${cards.join('') || `<div class="pilenone">No ${what} on offer${monastery ? ' until the next Round' : ''}.</div>`}</div></div></div>`;
}

/** The Units this place recruits, each with its cost and whether it can be recruited now, and why not (G72). */
function recruitView(s: GameState, p: Player, legal: Action[]): string {
  if (!recruiting) return '';
  const h = s.hexes[`${p.q},${p.r}`];
  const at = recruitsAt(h, p);
  if (!at) return '';
  const inf = influenceAt(p, h) ?? p.influencePoints;
  const discount = p.recruitDiscount?.amount ?? 0;
  const color = heroColor(p.hero, p.id);
  if (recruiting.step === 'disband') {
    const index = recruiting.index;
    const name = UNIT[s.offers.units[index]].name;
    const choices = p.units.map((u, i) => {
      const a = legal.find((x) => x.type === 'recruit' && x.index === index && x.disband === i);
      return `<div class="recruitcard${a ? ' ok' : ' off'}">${unitFace(u.id, { cls: 'card', unit: u, owner: { hero: p.hero, color }, terms: true })}${a ? `<button class="primary" data-act="${legal.indexOf(a)}">${buttonIcon('unit')}Disband ${esc(UNIT[u.id].name)}${fixedOf(a) ? LOCK : ''}</button>` : `<span class="sitewhy">${u.bonded ? 'Bound by Bonds of Loyalty' : 'Cannot be disbanded'}</span>`}</div>`;
    }).join('');
    return `<div class="pileview recruitview" data-recruitview><div class="pilehead"><b>Disband which Unit to make room for ${esc(name)}?</b><button data-recruitback>\u25c2 Back</button><button data-recruit-close title="Close (Esc)">\u2715</button></div><div class="pilebody"><p class="pilenote">${kw('Every command token holds a Unit. The one you disband leaves for good.')}</p><div class="pilecards">${choices}</div></div></div>`;
  }
  const seen = new Set<string>();
  const cards = s.offers.units.map((id, index) => {
    const def = UNIT[id];
    if (at !== 'any' && !def.recruitAt.includes(at as never)) return '';
    const cost = Math.max(0, def.cost - discount);
    const acts = legal.filter((a) => a.type === 'recruit' && a.index === index);
    const twice = seen.has(id);
    seen.add(id);
    const plain = acts.find((a) => a.type === 'recruit' && a.disband === undefined && !a.bonds);
    const bonds = acts.find((a) => a.type === 'recruit' && a.bonds);
    const disband = acts.some((a) => a.type === 'recruit' && a.disband !== undefined);
    const why = acts.length ? '' : p.rested || p.actionDone ? 'Your action this turn is taken' : influenceAt(p, h) === null ? `The locals refuse (Reputation ${p.reputation})` : twice ? 'The same Unit is offered twice: recruit the first' : cost > inf ? `Needs ${cost} Influence (you have ${Math.max(0, inf)})` : 'No free command token';
    const buttons = [
      plain ? `<button class="primary" data-act="${legal.indexOf(plain)}">${buttonIcon('unit')}Recruit for ${cost} Influence${fixedOf(plain) ? LOCK : ''}</button>` : '',
      disband ? `<button class="primary" data-recruitpick="${index}">${buttonIcon('unit')}Recruit for ${cost}, disbanding one of yours</button>` : '',
      bonds ? `<button data-act="${legal.indexOf(bonds)}">${buttonIcon('unit')}Recruit under Bonds of Loyalty (${Math.max(0, cost - 5)})${fixedOf(bonds) ? LOCK : ''}</button>` : '',
    ].join('');
    return `<div class="recruitcard${acts.length ? ' ok' : ' off'}">${unitFace(id, { cls: 'card', terms: true, attrs: tip(unitFace(id, { cls: 'big', terms: true }) + unitNotes(id)) })}${buttons || `<span class="sitewhy">${esc(why)}</span>`}</div>`;
  }).join('');
  const place = h.site === 'city' && h.color ? `the ${h.color} city` : `the ${SITE_INFO[h.site!].name.toLowerCase()}`;
  return `<div class="pileview recruitview" data-recruitview><div class="pilehead"><b>Recruit at ${esc(place)}</b><span class="chip">Influence to spend: ${inf}</span><span class="chip">Command tokens free: ${Math.max(0, commandTokens(p) - p.units.length)}</span><button data-recruit-close title="Close (Esc)">\u2715</button></div><div class="pilebody"><p class="pilenote">${kw(`The Units on offer that ${place} recruits. Each costs its Influence${p.interacted ? '' : ', with your Reputation counted once'}.`)}</p><div class="pilecards">${cards || '<div class="pilenone">No Units on offer here.</div>'}</div></div></div>`;
}

const PHASES = [['ranged', 'Ranged & Siege'], ['block', 'Block'], ['damage', 'Damage'], ['attack', 'Attack']] as const;

/** The fight whose screen the player has hidden (G101): the screen stays hidden until they show it, or the fight ends. */
let combatHidden = '';
const fightId = (s: GameState): string => (s.combat ? `${s.round}.${s.turnIndex}.${s.combat.playerId}.${s.combat.enemies.map((e) => e.enemyId).join(',')}` : '');

/**
 * An enemy's bar for the phase being played (Sam, 2026-12-07): the points gathered against it, each element in its
 * own colour and what counts for half hatched, in a bar that is full when they are enough; what is over is a number
 * beside the count, with a line on what becomes of it (Sam, 2026-12-30). It opens no panel when pointed at (the combat
 * screen shows everything; Sam, 2026-12-06): what changes the count or the need is written under it, and the whole sum
 * is its description for a screen reader. `go`: the enemy can be defeated or
 * blocked now, and the bar glows (Sam, 2026-12-08).
 */
function enemyBarHtml(c: Combat, i: number, b: EnemyBar, go: boolean): string {
  const full = b.parts.filter((p) => !p.half);
  const half = b.parts.filter((p) => p.half);
  const seg = (p: { el: string; n: number }): string => `<i class="cbseg" data-element="${p.el}" style="flex-grow:${p.n}"></i>`;
  const fill = `${full.map(seg).join('')}${b.halfWorth ? `<i class="cbhalf" style="flex-grow:${b.halfWorth}">${half.map(seg).join('')}</i>` : ''}`;
  const icon = b.kind === 'attack' ? attackIcon('physical', 18) : iconSvg(b.kind === 'siege' ? 'siege' : b.kind === 'ranged' ? 'ranged' : 'block', 18);
  const notes = [...(b.over ? [`<span class="cbwaste">${kw(esc(b.overNote))}</span>`] : []), ...b.notes.map((n) => `<span${n === b.lostNote ? ' class="cbwaste cblost"' : ''}>${kw(esc(n))}</span>`)];
  return `<div class="cbar ${b.kind}${b.enough ? ' enough' : ''}${b.barred ? ' barred' : ''}${go ? ` go ${b.kind === 'block' ? 'blockit' : 'defeat'}` : ''}" data-bar="${i}-${c.phase}" data-have="${b.have}" data-need="${b.need}" data-over="${b.over}" role="meter" aria-valuemin="0" aria-valuenow="${Math.min(b.have, b.need)}" aria-valuemax="${b.need}" aria-label="${esc(b.title)}: ${b.have} of ${b.need}" aria-description="${esc(b.help.join(' '))}">
    <span class="cblabel">${icon}${esc(b.label)}</span>
    <span class="cbcount"><b class="cbnum">${b.barred ? '—' : `${b.have}<i>/</i>${b.need}`}${b.enough ? '<span class="cbok" aria-hidden="true">✓</span>' : ''}</b>${b.over ? `<b class="cbover">+${b.over} overflow</b>` : ''}</span>
    <span class="cbtrack" style="--n:${b.need}"><span class="cbfill" style="width:${(barFill(b) * 100).toFixed(2)}%">${fill}</span></span>
    ${notes.length ? `<small class="cbnote">${notes.join('')}</small>` : ''}
  </div>`;
}

const CHECK = '<svg class="bicon check" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M2.8 8.6l3.4 3.4L13.4 4.6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * The choice under an enemy's bar (Sam, 2026-12-08), one button where there is one thing to do. Its bar full:
 * "Defeat X", or "Defend ✓" in the block phase, and the bar glows. Not met: in the Ranged & Siege phase "Skip X", or
 * "End ranged phase" for the last enemy left; in the Attack phase "Let X live"; in the block phase the attack is taken,
 * into the hand, or by a Unit (a Unit that resists it and comes out unhurt offered first, others that resist it after
 * the hand; any other Unit from the question that follows). A choice already made can be taken back by clicking it.
 */
function rowChoice(s: GameState, c: Combat, i: number, b: EnemyBar | null, legal: Action[]): { go: boolean; html: string } {
  const none = { go: false, html: '' };
  if (!legal.length) return none;
  const picking = rowPicks.get(i);
  if (picking) return { go: false, html: picking };
  const e = c.enemies[i];
  const name = esc(ENEMY[e.enemyId].name);
  const btn = (cls: string, attrs: string, icon: string, text: string, fixed = false): string => `<button class="cerowbtn ${cls}" ${attrs}>${icon}<span class="rbt">${text}</span>${fixed ? LOCK : ''}</button>`;
  if (c.phase === 'ranged' || c.phase === 'attack') {
    if (e.defeated) return none;
    const ranged = c.phase === 'ranged';
    const a = legal.find((x) => x.type === 'attack' && x.targets.length === 1 && x.targets[0] === i);
    if (a) return { go: true, html: btn('rowgo defeat', `data-act="${legal.indexOf(a)}" data-rowact`, buttonIcon('swords'), `Defeat ${name}`, fixedOf(a) || (skippedIn(s).size > 0 && !!noWayBack(s, [a], true))) };
    if (skippedIn(s).has(i)) return { go: false, html: btn('passed', `data-skip="${i}" title="Take it back: deal with it in this phase after all"`, '', `✓ ${ranged ? 'Skipped in this phase' : 'Left alive'} <i class="undoit">✕</i>`) };
    const end = legal.find((x) => x.type === 'endPhase');
    if (!unsettledIn(s).some((j) => j !== i)) {
      // The last enemy left: passing it over ends the phase (in the Attack phase, the fight).
      return end ? { go: false, html: btn('pass', `data-act="${legal.indexOf(end)}" data-rowact`, buttonIcon(ranged ? 'endphase' : 'endturn'), ranged ? 'End ranged phase' : `Let ${name} live`, fixedOf(end)) } : none;
    }
    return { go: false, html: btn('pass', `data-skip="${i}"`, buttonIcon('endphase'), ranged ? `Skip ${name}` : `Let ${name} live`) };
  }
  const p = s.players[c.playerId];
  if (c.phase === 'damage') {
    const first = legal.find((x) => x.type === 'nextAttack' && x.target === i);
    if (first) return { go: false, html: btn('pass', `data-act="${legal.indexOf(first)}"`, buttonIcon('wound'), `Take ${name}'s damage first`) };
    if (c.damage?.enemy !== i) return none;
    const acts = legal.filter((x): x is Extract<Action, { type: 'assignDamage' }> => x.type === 'assignDamage');
    const buttons = acts.map((a) => btn(a.to < 0 ? 'take' : 'unit', `data-act="${legal.indexOf(a)}"`, buttonIcon(a.to < 0 ? 'wound' : 'unit'), esc(describeFor(a, s)), fixedOf(a))).join('');
    return { go: false, html: `<small class="cedamage">${c.damage.remaining} damage to assign</small>${buttons}${damageWarning(p, c)}` };
  }
  if (c.phase !== 'block' || !attackers(c).includes(i)) return none;
  const d = defendState(s, p, c, i, legal);
  const warn = (lines: string[]): string => (lines.length ? `<div class="dangers${d.warn.loud ? ' loud' : ''}">${lines.map((l) => `<div>${l}</div>`).join('')}</div>` : '');
  if (d.asking) return { go: false, html: takeChooser(s, c, i, d.name) + warn(d.warn.lines) };
  if (d.isTaken) return { go: false, html: btn('taken', `data-accept="${i}" title="Take it back, until the last enemy is settled"`, buttonIcon('wound'), `✓ ${esc(d.label)} <i class="undoit">✕</i>`) };
  if (d.block) return { go: true, html: btn('rowgo defend', `data-act="${legal.indexOf(d.block)}" data-defend="${i}"`, '', `Defend${CHECK}`, fixedOf(d.block)) };
  const units = resistUnits(s, c, i);
  const ask = `Take ${d.damage} damage and lose your hand? Click again`;
  const hand = btn(`take${d.warn.loud ? ' danger' : ''}${confirming === i ? ' confirm' : ''}`, `data-accept="${i}" data-tohand`, buttonIcon('wound'), esc(confirming === i ? ask : takeLabel(d.damage, d.wounds, enemyAbilities(e), false, d.ko).replace(/ in hand/, ' into your hand')));
  const more = freeUnits(s, acceptedIn(s), i, []).filter((u) => !units.some((x) => x.kind === u.kind));
  const share = more.length ? btn('share', `data-accept="${i}"`, buttonIcon('unit'), `Give it to ${units.length ? 'another' : 'a'} Unit…`) : '';
  return { go: false, html: [...units.filter((u) => u.unhurt).map((u) => u.html), hand, ...units.filter((u) => !u.unhurt).map((u) => u.html), share].join('') + warn(d.warn.lines) };
}

/**
 * The hero's points gathered for the fight, each kind and element with its own icon (Sam, 2026-12-06): the fist stands
 * for a physical Attack only; Fire, Ice and Cold Fire show their own, beside the bow of a Ranged Attack, the catapult of
 * a Siege Attack or the shield of a Block. On the combat screen, a line above the first enemy.
 */
function fightPoints(s: GameState): string {
  const c = s.combat!;
  const pool = (name: string, term: 'ranged' | 'siege' | 'attack' | 'block', rec: Record<string, number>) => {
    const parts = Object.entries(rec).filter(([, n]) => n).map(([el, n]) => {
      const kind = term === 'attack' ? (el === 'physical' ? attackIcon('physical', 14) : '') : iconSvg(term, 13);
      const element = el === 'physical' ? '' : attackIcon(el, 14);
      const words = term === 'attack' || term === 'block' ? `${ELEMENT[el as keyof typeof ELEMENT]}${name} ${n}` : `${name} ${ELEMENT[el as keyof typeof ELEMENT]}${n}`;
      return `<span class="poolpart" data-element="${el}">${kind}${element}${words}</span>`;
    });
    return parts.length ? `<span class="chip pool" data-kw="${term}"${watch(`pool-${term}`, Object.values(rec).reduce((a, b) => a + b, 0), 'pop')}>${parts.join('<i class="plus">+</i>')}</span>` : '';
  };
  const chips = `${pool('Ranged', 'ranged', c.points.ranged)}${pool('Siege', 'siege', c.points.siege)}${pool('Attack', 'attack', c.points.melee)}${pool('Block', 'block', c.points.block)}`;
  const notes = carriedNotes(s).map((x) => `<div class="csnote">${kw(x)}</div>`).join('');
  return `${chips ? `<div class="cspoints"><span class="dim">Gathered</span>${chips}</div>` : ''}${notes ? `<div class="csnotes">${notes}</div>` : ''}`;
}

/** An enemy's whole picture: the set's painting where it has one, else the drawn figure, with no token round it. */
function enemyPicture(id: string): string {
  const whole = wholeOf(id);
  if (whole) return wholeSvg(whole, 'cepic');
  return `<svg class="art cepic drawn" viewBox="-11 -12 22 22" aria-hidden="true"><g transform="translate(0 36.6) scale(.96)">${enemyBust(id)}</g></svg>`;
}

/**
 * One enemy of the fight, in a row of its own (Sam, 2026-12-08): on the left its whole picture, its name and its kind;
 * in the middle its figures and every trait with its rule; on the right a bar as wide as the row allows, and under it
 * the choice to make.
 */
function combatRow(s: GameState, c: Combat, i: number, legal: Action[]): string {
  const e = c.enemies[i];
  const def = ENEMY[e.enemyId];
  const attack = enemyAttack(e);
  const abilities = [...enemyAbilities(e), ...(e.siteFortified ? ['walls'] : [])];
  // (While what it summoned stands in its place, the Summoner's own Armor and resistances are what the Attack phase will meet.)
  const resists = enemyResists(summonerOf(e)) as string[];
  const state = e.defeated ? ['defeated', 'Defeated'] : e.blocked ? ['blocked', 'Blocked'] : e.noAttack ? ['quiet', 'Not attacking'] : e.dealt ? ['dealt', 'Damage dealt'] : ['open', c.phase === 'attack' || c.phase === 'ranged' ? 'Still standing' : 'Still to deal with'];
  const num = (icon: string, value: string, label: string, term: string, pic = iconSvg(icon, 20)) => `<span class="cestat" data-kw="${term}">${pic}<b>${value}</b><small>${label}</small></span>`;
  const atk = attack ? `${ELEMENT[attack.element]}${attack.value}` : 'Summons';
  const b = enemyBar(c, i);
  const choice = rowChoice(s, c, i, b, legal);
  const gauge = b ? enemyBarHtml(c, i, b, choice.go) : `<div class="cbnone">${state[1]}</div>`;
  const lit = rowPicks.size ? (rowPicks.has(i) ? ' picking' : ' unpicked') : '';
  return `<div class="cenemy cerow ${state[0]}${lit}" data-key="ce-${i}" data-state="${state[0]}">
    <div class="ceprofile">${enemyPicture(e.enemyId)}<b class="cename">${esc(def.name)}</b><small class="cetype">${kw(cap(GROUP_NAME[def.group]))}${e.summonedId ? ` · calls ${esc(ENEMY[e.summonedId].name)}` : ''}</small><span class="cestate">${state[1]}</span></div>
    <div class="ceinfo"><div class="cestats">${num('attack', atk, 'Attack', 'attack', attackIcon(attack?.element ?? null, 20))}${num('armor', String(enemyArmor(summonerOf(e))), 'Armor', 'armor')}${num('fame', String(def.fame), 'Fame', 'fame')}</div>${traitList({ attack: attack?.element ?? null, abilities, resists, site: c.site?.kind })}</div>
    <div class="cegauge">${gauge}${choice.html ? `<div class="ceacts">${choice.html}</div>` : ''}</div>
  </div>`;
}

/**
 * The combat screen (G101), one row per enemy (Sam, 2026-12-08). Across the top, the phases with the current one lit,
 * and a button to hide it. Above the first enemy, on the left the Skills that can help in this phase and any choice that
 * is not one enemy's (striking several at once, Agility, Diplomacy), on the right Undo. Then the enemies, each with its
 * choice under its bar. The hand stays below, to play cards into the fight. In the tutorial the coach stands beside the
 * rows (`lesson`), under the phases.
 */
function combatScreen(s: GameState, legal: Action[], top: { left: string; right: string }, lesson = ''): string {
  const c = s.combat!;
  if (combatHidden && combatHidden === fightId(s)) return `<button class="combatshowbar" data-combatshow title="Bring the combat screen back: nothing in the fight has changed">${iconSvg('swords', 18)} Combat: show</button>`;
  const phases = PHASES.map(([k, name]) => `<span class="phase${c.phase === k ? ' on' : ''}">${name}</span>`).join('<i>›</i>');
  return `<div class="combatscreen${lesson ? ' lesson withcoach' : ''}" data-key="combat-screen" role="dialog" aria-label="Combat">
    <div class="cshead"><h2>${iconSvg('swords', 22)} Combat${c.nightRules ? ' · night rules' : ''}</h2><div class="phases">${phases}</div><button class="cshide" data-combathide title="Hide the combat screen to see the map; it comes back from the Combat: show button, with nothing changed">${buttonIcon('hide')}Hide ▾</button></div>${lesson}
    <div class="cstop"><div class="cstopleft">${top.left}</div><div class="cstopright">${top.right}</div></div>
    <div class="csrows">${c.enemies.map((_, i) => combatRow(s, c, i, legal)).join('')}</div>
  </div>`;
}

/** The turn panel's place in the side column while a fight is on (G101): only a line, and a way back to the fight. */
function combatAside(s: GameState): string {
  return `<div class="box combataside"><h2>${iconSvg('swords', 18)} Combat is on</h2><p class="dim">${combatHidden === fightId(s) ? 'The combat screen is hidden: Combat: show, over the map, brings it back.' : 'The fight is played on the combat screen over the map, and with your hand.'}${tutorial ? ' The lesson goes on there.' : ''}</p></div>`;
}

/**
 * What a Unit did, as its panel told it: what was paid, an arrow, what it brought (Sam, 2026-12-31: a bare "white
 * crystal" reads like the cost of the Illusionists' other ability). For the log, Units are marked as `logText` marks them.
 */
function unitDeed(a: Extract<Action, { type: 'useUnit' }>, s: GameState, marked = false): string {
  const units = s.players[currentPlayerId(s)!].units;
  const name = (i: number): string => { const def = UNIT[units[i].id]; return marked ? `{unit ${def.id}|${def.name}}` : def.name; };
  let words = sayAll(decisionPath(a, s).slice(1));
  for (const o of a.ops) if (o.op === 'readyUnit' || o.op === 'healUnit') words = words.replace(UNIT[units[o.unit].id].name, name(o.unit));
  return `${name(a.unit)}: ${words}`;
}
function describeFor(a: Action, s: GameState): string {
  try { return a.type === 'useUnit' ? unitDeed(a, s) : actionText(a, s); } catch { return a.type; }
}
/** The same for the log, which names the card played and marks spaces and Units (`logText`). */
function sayFor(a: Action, s: GameState): string {
  try { return a.type === 'useUnit' ? unitDeed(a, s, true) : logText(a, s); } catch { return a.type; }
}

/** The log's line for an action about to be taken; a sideways card worth more than 1 says what raised it, as a replay does. */
function lineFor(a: Action, s: GameState, turn: Pick<TurnRecord, 'start' | 'steps'> | null): string {
  const said = sayFor(a, s);
  const pid = currentPlayerId(s)!;
  const { start, steps } = turn ?? { start: s, steps: [] };
  const cardId = 'handIndex' in a ? s.players[pid].hand[a.handIndex] : undefined;
  try { return sidewaysWords(said, sidewaysPlay({ pid, start, steps: [...steps, { action: a, state: s, cardId }] }, steps.length)); } catch { return said; }
}

/** A move of the turn in a few words, the card first when a card was played. */
function moveName(e: TurnEntry): string {
  const a = e.action;
  const pid = currentPlayerId(e.before);
  const card = a.type === 'playCard' && pid !== null && pid !== undefined ? CARDS[e.before.players[pid].hand[a.handIndex]]?.name : undefined;
  const text = describeFor(a, e.before);
  return card ? `${card} (${text})` : text;
}

/** The card, Unit or Skill that a move used, by name alone. */
function playedName(e: TurnEntry): string {
  const a = e.action;
  const p = e.before.players[currentPlayerId(e.before) ?? 0];
  if (a.type === 'playCard') return CARDS[p.hand[a.handIndex]].name;
  if (a.type === 'useUnit') return UNIT[p.units[a.unit].id].name;
  if (a.type === 'useSkill') return SKILL[a.skill].name;
  return `"${moveName(e)}"`;
}

/** What a move that stays brought to light: the enemies met in the place entered, by name. */
function shownBy(e: Game['moves'][number]): string {
  const met = e.action.type === 'enterSite' ? e.after.combat?.enemies.map((x) => ENEMY[x.enemyId].name) ?? [] : [];
  return met.length ? `turned up ${met.join(' and ')}` : 'revealed something';
}

/**
 * What Undo would take back, or why it cannot (Sam, 2026-12-10: a move that revealed something stays, the moves
 * before it can still go; when none can, say why). `why` is null when nothing has been done this turn.
 */
function undoWords(g: Game): { what: string | null; why: string | null } {
  const plan = g.undoPlan();
  const m = g.moves;
  if (plan.ok) return { what: moveName(m[plan.index]), why: null };
  if (plan.why === 'empty') return { what: null, why: null };
  if (plan.why === 'fixed') return { what: null, why: `Nothing to take back: ${moveName(m[plan.blocker!])} ${shownBy(m[plan.blocker!])}, and what was done before it this turn cannot go either.` };
  const x = moveName(m[plan.index!]);
  // (Sam, 2026-12-30: Refreshing Walk's Healing came back while its Move could not. A card goes whole or not at all.)
  if (plan.why === 'tied') {
    const from = playedName(m[plan.source!]);
    const because = plan.blocker === null ? 'has to stay' : plan.blocker === plan.source ? shownBy(m[plan.blocker]) : `has to stay because of "${moveName(m[plan.blocker])}"`;
    return { what: null, why: `Cannot take back "${x}" by itself: it came from ${from}, which ${because}.` };
  }
  if (plan.why === 'lost') return { what: null, why: `Cannot take back ${x}: the Healing of what was played after it would be lost.` };
  const too = plan.tied ? ` "${moveName(m[plan.tied.index])}" came from ${playedName(m[plan.tied.source])}, which stays, so it stays too.` : '';
  const y = moveName(m[plan.blocker!]);
  // (Sam, 2026-12-30: a den entered stays only for the monster it turned up, so the reason names it.)
  if (plan.why === 'needs' && m[plan.blocker!].action.type === 'enterSite' && m[plan.blocker!].fixed && !m[plan.blocker!].known) return { what: null, why: `Cannot take back ${x}: ${y} came after it and ${shownBy(m[plan.blocker!])}.${too}` };
  return { what: null, why: (plan.why === 'needs' ? `Cannot take back ${x}: ${y} needs it.` : `Cannot take back ${x}: without it, ${y} would turn up something different.`) + too };
}

/**
 * The Undo button, with the reason beside it when it cannot be used. While a list stands open it goes back from the
 * list first, whatever was done before (Sam, 2026-12-30: with Rest open after Mana Search it was grey, and the turn
 * seemed stuck there). Drawn after the lists, which say whether one is open.
 */
function undoButton(g: Game): string {
  if (openList) return `<button id="undo">${buttonIcon('undo')}Undo</button><small class="undowhy listopen">Nothing is done until you pick. Undo goes back.</small>`;
  const { what, why } = undoWords(g);
  return `<button id="undo" ${what ? '' : 'disabled'}>${buttonIcon('undo')}Undo</button>${why ? `<small class="undowhy">${esc(why)}</small>` : ''}`;
}

/**
 * After Undo: the turn's record for Replay loses the move taken back, and the moves played again after it are
 * written anew (their places in hand may have changed).
 */
function retrace(g: Game, undone: { index: number; replaced: number }): void {
  if (!recording || recording.steps.length < undone.replaced) { if (recording?.steps.length) { recording.steps.pop(); reopened(recording); } return; }
  const again = g.moves.slice(undone.index).map((e) => {
    const pid = currentPlayerId(e.before)!;
    return { action: e.action, state: e.after, text: describeFor(e.action, e.before), cardId: 'handIndex' in e.action ? e.before.players[pid].hand[e.action.handIndex] : undefined };
  });
  recording.steps.splice(recording.steps.length - undone.replaced, undone.replaced, ...again);
  reopened(recording);
}
/** With the end of its actions taken back, the turn goes on. */
function reopened(r: TurnRecord): void { r.ended = r.steps.some((x) => x.action.type === 'endTurn' || x.action.type === 'finishTurn'); }

// ---------------------------------------------------------------- rendering

/** Rebuild the screen. Afterwards an AI hero, if it is its turn, acts once `aiDelay` has passed (null: the caller arranges that). */
/**
 * G119: a redraw puts the whole screen in anew, so every scrolled part would jump back to its start: a hand wider
 * than the screen lost its place when a card's menu opened. What was scrolled is noted before the redraw, by where it
 * stands in the page, and put back after it. A part that has become shorter stops at its new end by itself.
 */
const SCROLLERS = 'div, aside, section, nav, ul, ol';
function scrollKey(el: HTMLElement): string {
  const path: string[] = [];
  for (let e: HTMLElement | null = el; e && e !== app(); e = e.parentElement) path.push(e.classList[0] ?? e.tagName);
  return path.join('<');
}
function keptScroll(): Map<string, [number, number]> {
  const kept = new Map<string, [number, number]>();
  for (const el of app().querySelectorAll<HTMLElement>(SCROLLERS)) if (el.scrollLeft || el.scrollTop) kept.set(scrollKey(el), [el.scrollLeft, el.scrollTop]);
  return kept;
}
function restoreScroll(kept: Map<string, [number, number]>): void {
  if (kept.size) for (const el of app().querySelectorAll<HTMLElement>(SCROLLERS)) {
    const at = kept.get(scrollKey(el));
    if (at) { el.scrollLeft = at[0]; el.scrollTop = at[1]; }
  }
  // A card with a menu open on it (how to pay, what to play it sideways for) is brought wholly into the hand's view,
  // by as little as it takes.
  const hand = app().querySelector<HTMLElement>('.tray .hand');
  const open = hand?.querySelector<HTMLElement>('.card.menu');
  if (!hand || !open) return;
  const view = hand.getBoundingClientRect();
  if (!view.width) return;
  const scale = hand.offsetWidth ? view.width / hand.offsetWidth : 1;
  let left = open.getBoundingClientRect().left, right = open.getBoundingClientRect().right;
  for (const m of open.querySelectorAll<HTMLElement>('.sidemenu')) { const r = m.getBoundingClientRect(); if (r.width) { left = Math.min(left, r.left); right = Math.max(right, r.right); } }
  const room = 8;
  if (right > view.right - room) hand.scrollLeft += (right - view.right + room) / (scale || 1);
  else if (left < view.left + room) hand.scrollLeft -= (view.left + room - left) / (scale || 1);
}

function render(aiDelay: number | null = 350): void {
  if (aiTimer) clearTimeout(aiTimer);
  if (!document.getElementById('artdefs')) {
    const holder = document.createElement('div');
    holder.id = 'artdefs';
    holder.innerHTML = artDefs();
    document.body.prepend(holder);
  }
  installTips();
  resetTips();
  resetTiles();
  applyTheme();
  applyTextScale();
  const asked = coachAsked;
  const moved = forgetChoices();
  draw();
  // The lesson moved on: what was pointed at for the step before no longer stands over what the next one is about.
  if (tutorial && coachAsked !== asked) hideTips(); else refreshTip();
  // (Timed once it is drawn: the second click of a double click waits for that.)
  if (moved) phaseMoved = Date.now();
  followWholeLog();
  if (aiDelay !== null) scheduleAi(aiDelay);
}

function scheduleAi(delay: number): void {
  if (aiTimer) clearTimeout(aiTimer);
  if (!game || replay || game.state.phase === 'gameOver') return;
  const pid = currentPlayerId(game.state);
  // In an online game only the page keeping the game runs the AI heroes; everyone else hears what they did.
  if (online && (online.role !== 'host' || !online.mayAct())) return;
  if (pid !== null && control(pid) === 'ai') aiTimer = setTimeout(aiStep, delay);
}

// ---------------------------------------------------------------- end-of-turn choices, shown as what they are

const FREQ = { turn: 'Once a turn', round: 'Once a Round', passive: 'Always on' } as const;

/** One Skill as a card to pick: who it belongs to, how often it works, and what it does in full. */
function skillCard(id: string, from: string, attrs: string): string {
  const def = SKILL[id];
  const later = SKILL_EFFECTS[id] ? '' : '<div class="skillsoon">Not in the rules engine yet: it does nothing in play for now.</div>';
  // A painted Skill shows its picture, with its hero's face in the corner to say whose it is.
  const painted = skillPicture(id);
  const face = painted ? `<span class="skillface">${pictureSvg(painted, 72, 72, 'skillart')}${heroPortrait(def.hero, HERO_TINT[def.hero] ?? '#888', 26)}</span>` : heroPortrait(def.hero, HERO_TINT[def.hero] ?? '#888', 38);
  return `<button class="skillpick" ${attrs}>${face}<span class="skillbody"><span class="skillhead"><b>${esc(def.name)}</b><span class="chip">${FREQ[def.frequency]}</span></span>
    <span class="skillfx">${kw(def.effect)}</span>${from || def.interactive ? `<small class="dim">${esc(from)}${def.interactive ? `${from ? ' · ' : ''}also affects the other players` : ''}</small>` : ''}${later}</span></button>`;
}

/** The small mark of a kind of reward. */
const rewardMark = (kind: Player['pending'][number]['kind']): string =>
  kind === 'crystal' ? buttonIcon('mana') : kind === 'unit' ? buttonIcon('unit') : kind === 'levelUp' ? buttonIcon('level')
    : actionIcon('', { type: 'buy', item: kind === 'advancedAction' ? 'advancedAction' : kind } as Action);

/**
 * The end-of-turn choices drawn as the things being chosen, not as their names: a level-up asks for the Skill
 * first (each with its full text) and then the Advanced Action (as cards); a reward Spell, Advanced Action,
 * Artifact or Unit is picked from the cards themselves. Pointing at a card magnifies it.
 */
function rewardView(s: GameState, p: Player, claims: Action[], legal: Action[]): string {
  const head = p.pending[0];
  const lock = (a: Action) => (fixedOf(a) ? LOCK : '');
  const pickCard = (a: Action, face: string) => `<div class="rewardpick" data-act="${legal.indexOf(a)}" role="button" tabindex="0">${face}${lock(a)}</div>`;
  const cardOf = (id: string, a: Action) => pickCard(a, cardFace(id, { cls: 'card', terms: true, attrs: `data-peek ${tip(cardFace(id, { cls: 'big', terms: true }))}` }));
  const none = claims.filter((a) => a.type === 'claim' && a.index < 0 && !a.skill).map((a) => `<button data-act="${legal.indexOf(a)}">Take nothing${lock(a)}</button>`).join('');
  if (head.kind === 'levelUp') {
    const skills = [...new Set(claims.map((a) => (a.type === 'claim' ? a.skill : undefined)).filter((x): x is string => !!x))];
    if (levelSkill && !skills.includes(levelSkill)) levelSkill = null;
    if (!levelSkill || !skills.length) {
      const drawn = head.skills ?? [];
      // G108: the hero's own two drawn Skills and the common offer, each in a section of its own that says what taking
      // from it means.
      const mine = skills.filter((id) => drawn.includes(id));
      const common = skills.filter((id) => !drawn.includes(id));
      const section = (title: string, note: string, ids: string[], empty: string) => `<section class="skillsec"><h3>${esc(title)}</h3><p class="dim">${kw(note)}</p><div class="skillgrid">${ids.length ? ids.map((id) => skillCard(id, '', `data-levelskill="${id}"`)).join('') : `<span class="dim">${esc(empty)}</span>`}</div></section>`;
      return `<div class="lvlup skillsections"><span class="ask">Pick a new Skill</span>${skills.length ? section(`Drawn for ${p.hero}`, 'Drawn from your skill stack. Take one, and you may take any Advanced Action on offer with it. Whichever you do not take goes to the common offer, where the other heroes can take it.', mine, 'No Skills drawn for you this time.')
        + section('Common offer', 'Skills other heroes left behind. Taking one gives you the first (lowest) Advanced Action on offer, and both of your drawn Skills go to the common offer.', common, 'No skills in the common offer yet') : ''}
        ${skills.length ? '' : claims.filter((a) => a.type === 'claim' && a.index >= 0).map((a) => a.type === 'claim' ? cardOf(s.offers.advanced[a.index], a) : '').join('')}${none}</div>`;
    }
    const withIt = claims.filter((a) => a.type === 'claim' && a.skill === levelSkill);
    return `<div class="lvlup"><span class="crumbs"><button class="back" data-levelback title="Pick another Skill">◂</button><span>Skill: ${esc(SKILL[levelSkill].name)}</span></span>
      <span class="ask">Pick the Advanced Action that comes with it</span><div class="rewardcards">${withIt.map((a) => (a.type === 'claim' && a.index >= 0 ? cardOf(s.offers.advanced[a.index], a) : `<button data-act="${legal.indexOf(a)}">No Advanced Action${lock(a)}</button>`)).join('')}</div></div>`;
  }
  // The other rewards due, any of which may be claimed before this one (rules 8).
  const others = legal.filter((a): a is Extract<Action, { type: 'rewardFirst' }> => a.type === 'rewardFirst');
  const order = others.length ? `<div class="rewardorder"><small class="dim">You choose the order. Claim first instead:</small>${others.map((a) => `<button data-act="${legal.indexOf(a)}">${rewardMark(p.pending[a.at].kind)}${esc(cap(REWARD_NAME[p.pending[a.at].kind]))}</button>`).join('')}</div>` : '';
  if (head.kind === 'crystal') {
    const colors = claims.map((a) => (a.type === 'claim' ? `<button class="crystalpick" data-act="${legal.indexOf(a)}">${crystalSvg(BASIC_COLORS[a.index], 34)}<span>${cap(BASIC_COLORS[a.index])}</span><small class="dim">you have ${p.crystals[BASIC_COLORS[a.index]]}</small></button>` : '')).join('');
    return `<div class="lvlup"><span class="ask">Gold rolled: pick the colour of your crystal</span><div class="rewardcards">${colors}</div>${order}</div>`;
  }
  const keep = head.kind === 'artifact' ? head.keep ?? 1 : 1;
  const ask = { spell: 'Pick a Spell', advancedAction: 'Pick an Advanced Action', artifact: keep > 1 ? `Pick an Artifact to keep: ${keep} of these ${head.kind === 'artifact' ? head.options!.length : ''} are yours, and the last goes back under the deck` : 'Pick the Artifact to keep (the other goes back under the deck)', unit: 'Pick a Unit to join you' }[head.kind];
  if (head.kind === 'unit') {
    // A Unit as a reward is chosen in two steps where every command token is in use (Sam, 2026-12-06): first the
    // Unit to gain, each shown once, then which of the hero's Units it takes the place of. Before, every pair of the
    // two was a card of its own.
    const unitCard = (id: string, unit?: Player['units'][number]) => unitFace(id, { cls: 'card', terms: true, unit, owner: unit ? { hero: p.hero, color: heroColor(p.hero, p.id) } : undefined, attrs: `data-peek ${tip(unitFace(id, { cls: 'big', terms: true, unit }) + unitNotes(id, unit))}` });
    const gains = claims.filter((a): a is Extract<Action, { type: 'claim' }> => a.type === 'claim' && a.index >= 0);
    const offered = [...new Set(gains.map((a) => a.index))];
    if (rewardUnit !== null && !offered.includes(rewardUnit)) rewardUnit = null;
    if (rewardUnit === null) {
      const cards = offered.map((index) => {
        const ways = gains.filter((a) => a.index === index);
        const id = s.offers.units[index];
        // Room for it already (a free command token, or Bonds of Loyalty): taking the Unit is the whole choice.
        if (ways.length === 1 && ways[0].disband === undefined) return pickCard(ways[0], `${unitCard(id)}${ways[0].bonds ? '<small class="dim">under Bonds of Loyalty</small>' : ''}`);
        const next = ways.some((a) => a.disband !== undefined) ? 'then choose a Unit to disband' : 'then choose where it goes';
        return `<div class="rewardpick step" data-rewardunit="${index}" role="button" tabindex="0">${unitCard(id)}<small class="dim">${next}</small></div>`;
      }).join('');
      return `<div class="lvlup"><span class="ask">Pick a Unit to join you</span><div class="rewardcards">${cards}</div>${none}${order}</div>`;
    }
    const gained = s.offers.units[rewardUnit];
    const ways = gains.filter((a) => a.index === rewardUnit);
    const swaps = ways.some((a) => a.disband !== undefined);
    const cards = ways.map((a) => (a.disband === undefined
      ? `<button data-act="${legal.indexOf(a)}">${buttonIcon('unit')}${a.bonds ? 'Under Bonds of Loyalty' : 'Under a command token'}${lock(a)}</button>`
      : pickCard(a, `${unitCard(p.units[a.disband].id, p.units[a.disband])}<small class="dim">disband ${esc(UNIT[p.units[a.disband].id].name)}</small>`))).join('');
    return `<div class="lvlup"><span class="crumbs"><button class="back" data-rewardunitback title="Pick another Unit" aria-label="Pick another Unit">◂</button><span>Unit: ${esc(UNIT[gained].name)}</span></span>
      <div class="rewardsplit"><div class="rewardgain"><span class="ask">Joining you</span><div class="rewardpick shown">${unitCard(gained)}</div></div><div class="rewardlose"><span class="ask">${swaps ? 'Pick the Unit to disband for it' : 'Pick where it goes'}</span><div class="rewardcards">${cards}</div></div></div>${none}</div>`;
  }
  const faces = claims.map((a) => {
    if (a.type !== 'claim' || a.index < 0) return '';
    if (head.kind === 'spell') return cardOf(s.offers.spells[a.index], a);
    if (head.kind === 'advancedAction') return cardOf(s.offers.advanced[a.index], a);
    return head.kind === 'artifact' ? cardOf(head.options![a.index], a) : '';
  }).join('');
  return `<div class="lvlup"><span class="ask">${ask}</span><div class="rewardcards">${faces}</div>${none}${order}</div>`;
}

// ---------------------------------------------------------------- the end of the Round announced (G79)

/**
 * After a hero announces the end of the Round, each other hero has one last turn, in turn order after them. Returns
 * who announced it, whose last turns are still to come (the hero playing now included until they end it), and whose
 * are done; null when nothing is announced.
 */
export function lastTurns(s: GameState): { by: number; left: number[]; done: number[] } | null {
  if (s.endAnnouncedBy === null || s.endAnnouncedBy === undefined || s.phase !== 'turns') return null;
  const order = s.turnOrder.length === s.players.length ? s.turnOrder : s.players.map((p) => p.id);
  const at = order.indexOf(s.endAnnouncedBy);
  const after = [...order.slice(at + 1), ...order.slice(0, at)];
  const n = Math.max(0, Math.min(after.length, s.finalTurnsLeft ?? 0));
  return { by: s.endAnnouncedBy, left: after.slice(after.length - n), done: after.slice(0, after.length - n) };
}

/** The band at the top of the map while the Round is ending (G79): it stays until the Round is over. */
/** The hex of the rampaging enemy the player clicked to challenge, while the confirm is up (G133). */
let daring: string | null = null;
/** The one confirm before a challenge started from the map: it names the enemy and says what it costs. */
function dareAsk(s: GameState, legal: Action[]): string {
  if (daring === null) return '';
  const a = legal.find((x) => x.type === 'challenge' && x.targets.length === 1 && x.targets[0] === daring);
  const id = s.hexes[daring]?.enemy;
  // No longer possible (the action is taken, the hero moved away): the question goes.
  if (!a || !id) { daring = null; return ''; }
  return `<div class="dareask" role="dialog" aria-label="Challenge" data-key="dareask"><span class="daretok">${tokenPic(id, 40)}</span><span class="daretext"><b>Challenge the ${esc(ENEMY[id].name)}?</b><small>${kw(`This is your action for the turn.${fixedOf(a) ? ` It cannot be undone. ${noWayBack(s, [a])?.join('. ') ?? ''}` : ''}`)}</small></span><button class="primary" data-dare-go>${buttonIcon('swords')}Challenge${fixedOf(a) ? LOCK : ''}</button><button data-dare-no>${buttonIcon('cancel')}Cancel</button></div>`;
}
/** The unexplored tile the player clicked, by its place "i,j", while its pop-up is open (Sam, 2026-12-29). */
let asking: string | null = null;
/** The pop-up of an unexplored tile next to the hero: exploring it, or what is still wanting for that. */
function tileAsk(s: GameState, legal: Action[], human: boolean): string {
  const pid = currentPlayerId(s);
  const offer = asking !== null && human && !replay && !s.combat && s.phase === 'turns' && pid !== null ? tileOffer(s, pid, asking, legal) : null;
  // Not next to the hero, or not now: there is nothing to offer.
  if (!offer) { asking = null; return ''; }
  const { go, cost, have, acted } = offer;
  const kind = nextTileKind(s) === 'core' ? 'Core' : 'Countryside';
  return `<div class="tileask" role="dialog" aria-label="Explore" data-tileask="${asking}"><div class="askbox"><div class="ihead"><b>Unexplored land</b><button data-explore-no title="Close (Esc)">✕</button></div>
    <small>${kw(go ? `Lay the next ${kind} tile here. Turning over a tile cannot be undone.` : acted ? 'You have already acted or rested this turn, and exploring comes before that. You can explore here next turn.' : `Exploring takes ${cost} Move, and you have ${have}. Play cards for ${cost - have} more.`)}</small>
    <button class="primary" data-explore-go${go ? '' : ' disabled'}>${buttonIcon('map')}Explore · ${cost} Move${go ? LOCK : ''}</button></div></div>`;
}
/** Stand that pop-up by its tile, wherever the map now has it. `b` and `scale`: the land the panel shows, and pixels to a unit of it. */
function placeAsk(wrap: HTMLElement, b: number[], scale: number): void {
  const box = wrap.querySelector<HTMLElement>(':scope > .tileask');
  if (!box) return;
  const at = box.dataset.tileask!.split(',').map(Number);
  const pts = slotHexes(at[0], at[1]).flatMap(([q, r]) => { const [x, y] = px(q, r); return geo().shape.map(([dx, dy]) => [(x + dx - b[0]) * scale, (y + dy - b[1]) * scale]); });
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const [x, y] = askSpot({ left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }, { w: box.offsetWidth, h: box.offsetHeight }, { w: wrap.clientWidth, h: wrap.clientHeight });
  box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}
function roundBand(s: GameState): string {
  const ending = lastTurns(s);
  if (!ending) return '';
  const by = s.players[ending.by];
  const names = ending.left.map((id) => `<span class="hname" style="--hero:${heroColor(s.players[id].hero, id)}">${esc(s.players[id].name)}</span>`);
  const left = names.length ? `Last turns to come: ${names.join(', ')}` : 'No turns left';
  return `<div class="roundband" role="status" data-key="roundband" ${tip(`<b class="ttitle">The Round is ending</b>${line(kw(`${by.name} announced the end of the Round. Every other hero has one last turn, in turn order; then the Round ends.`))}`)}><b>⌛ Round ${s.round} ends: one last turn each</b><span>announced by <span class="hname" style="--hero:${heroColor(by.hero, by.id)}">${esc(by.name)}</span> · ${left}</span></div>`;
}

// ---------------------------------------------------------------- "Your turn" (G19)

/** The turn last announced, so each turn and each tactic choice is announced once. */
let announced = '';

/**
 * When a turn or a tactic choice begins for a hero this screen plays, a banner across the map says so: "Your
 * turn", or the hero's name when several people share the screen. It never takes a click, goes by itself after a
 * moment or at any click, and stands still when animations are off. Never for AI heroes, rivals online, replays
 * or the tutorial.
 */
function yourTurn(s: GameState, p: Player, shared: boolean): void {
  const choosing = s.phase === 'tactics';
  if (!choosing && (s.phase !== 'turns' || s.endOfTurn || s.bannerQueue?.length)) return;
  const key = `${s.round}.${s.phase}.${s.turnIndex}.${p.id}`;
  if (key === announced) return;
  announced = key;
  document.getElementById('yourturn')?.remove();
  const who = shared ? `<span class="hname" style="--hero:${heroColor(p.hero, p.id)}">${esc(p.name)}</span>` : '';
  const last = !choosing && lastTurns(s)?.left.includes(p.id);
  const words = choosing ? (shared ? `${who}, choose your tactic` : 'Choose your tactic')
    : last ? (shared ? `${who}'s last turn this Round` : 'Your last turn this Round') : (shared ? `${who}'s turn` : 'Your turn');
  const el = document.createElement('div');
  el.id = 'yourturn';
  el.className = `yourturn${animationsOn() ? '' : ' still'}`;
  el.setAttribute('role', 'status');
  el.style.pointerEvents = 'none';
  el.style.setProperty('--hero', heroColor(p.hero, p.id));
  el.innerHTML = `${heroPortrait(p.hero, heroColor(p.hero, p.id), 40)}<span>${words}</span>`;
  const map = document.querySelector('.mapwrap')?.getBoundingClientRect();
  if (map && map.width) { el.style.left = `${map.left + map.width / 2}px`; el.style.top = `${map.top + Math.min(120, map.height * 0.22)}px`; }
  document.body.appendChild(el);
  const gone = (): void => {
    el.classList.add('out');
    setTimeout(() => el.remove(), animationsOn() ? 260 : 0);
    document.removeEventListener('pointerdown', gone, true);
  };
  document.addEventListener('pointerdown', gone, true);
  setTimeout(gone, 1800);
}

function draw(): void {
  if (!game) return online ? renderLobby() : renderSetup();
  if (!replay) keepGame();
  // A replay shows the turn as it was; otherwise the screen shows the game as it stands.
  const s = replay ? (replay.k === 0 ? replay.rec.start : replay.rec.steps[replay.k - 1].state) : game.state;
  setIconState(s);
  if (!replay && s.phase === 'gameOver') return renderGameOver(s);
  // The game is nearly over: whoever wins has their own painting ready (victory.ts).
  if (theme().set && (s.round >= s.totalRounds || s.finalTurns !== null || (s.endAnnouncedBy ?? null) !== null)) fetchVictory(s.players.map((x) => x.hero));
  // A new fight: the last one's summary is over and done with, and this one's will be asked for afresh.
  if (!replay && s.combat && fightRead) readFight('');
  const fight = replay ? replayFight() : !fightHold && fightDue() ? s.fought! : null;
  const pid = replay ? replay.rec.pid : currentPlayerId(s)!;
  const p = s.players[pid];
  // Mine: a hero played at this screen. Human: mine, and free to act right now.
  const mine = !replay && control(pid) === 'local';
  const human = mine && (!online || online.mayAct());
  const humans = s.players.filter((x) => control(x.id) === 'local').length;
  if (mine && humans > 1 && viewer !== pid) {
    app().innerHTML = `<div class="cover">${heroStanding(p.hero, heroColor(p.hero, p.id), 150)}<h1>Pass the screen to ${esc(p.name)}</h1><button class="primary" id="ready">I'm ${esc(p.name)} — show my turn</button></div>`;
    document.getElementById('ready')!.onclick = () => { viewer = pid; render(); };
    return;
  }
  if (mine) viewer = pid;
  if (!replay && human && !tutorial) yourTurn(s, p, humans > 1);
  const step = tutorial && !replay ? TUTORIAL[tutorial.i] : null;
  // What is offered: the legal actions, with mana tokens paying before crystals (G129).
  // The tutorial offers all of them too (Sam, 2026-12-28: "highlight the option to select and not hide the choices that
  // are available in the real game"): the coach lights its own (lessonAim), and only that one is played (perform).
  const legal = human ? preferTokens(game.legal(), tollCount(s)) : [];
  offered = legal;
  // Whose hand is on screen: the acting human, or the last human to look while an AI moves. Nobody's during a replay.
  // (G130: where only one hero is played at this screen, it is theirs from the start, before their first turn too.)
  const locals = s.players.filter((x) => control(x.id) === 'local');
  const shown = replay ? null : mine ? p : viewer !== null ? s.players[viewer] : locals.length === 1 ? locals[0] : null;
  // The panel goes back to the hand by itself when the player must act from it (G67): a turn of theirs begins, a tactic
  // or a reward is to be chosen, cards are to be given up. Damage in a fight is the exception: it may be given to Units.
  const need = `${pid}|${s.round}|${s.phase}|${!!s.endOfTurn}|${!!s.mindRead}|${s.endOfTurn ? p.pending.length : ''}`;
  if (need !== tabNeed) {
    tabNeed = need;
    if (human && handTab !== 'hand') { handTab = 'hand'; tabHero = null; tabOpen = null; }
  }
  // A tutorial step that works in the Units or Skills tab opens it as the step begins (G118).
  if (tutorial && step?.tab && tutTab !== tutorial.i) { tutTab = tutorial.i; handTab = step.tab; tabHero = null; tabOpen = null; }
  if (!tutorial) tutTab = -1;
  const handCall = human ? handNeed(s, legal) : '';
  if (handCall !== handCalled) {
    handCalled = handCall;
    handDown = false;
    if (handCall && handShut) { handTab = 'hand'; tabHero = null; tabOpen = null; }
  }
  handShut = folds().has('hand') && !replay && !!shown && (!handCall || handDown);
  // Folded, the panel has no card, Skill or Unit half chosen.
  if (handShut) { selectedCard = null; sideMenu = null; payMenu = null; tabOpen = null; }
  handOf = shown?.id ?? null;
  ready = human && !replay && mine ? readySkills(s, p, legal) : [];
  const readyOn = ready.length > 0 && readyQuiet !== readyKey(s, p);

  const firstIndex = new Map<string, number>();
  shown?.hand.forEach((id, i) => { if (!firstIndex.has(id)) firstIndex.set(id, i); });
  const cardActs = (i: number) => (human ? legal.filter((a): a is Extract<Action, { type: 'playCard' }> => a.type === 'playCard' && a.handIndex === firstIndex.get(p.hand[i])) : []);
  // Which actions cannot be taken back, found by trying each on the rules. They are marked with a padlock.
  let aimed: GameState | null = null;
  let landings: Action[] = [];
  const tried = new Map<Action, boolean>();
  fixedOf = (a: Action): boolean => {
    // (A flight's landings are looked at from where the card or Skill for it has been played.)
    if (!tried.has(a)) { let fixed = false; try { const r = applyAction(aimed && landings.includes(a) ? aimed : s, a, true); fixed = r.irreversible && !r.known; } catch { /* not an action for now */ } tried.set(a, fixed); }
    return tried.get(a)!;
  };
  // A card is played by where it is clicked: the upper half for its basic effect, the lower half for its strong
  // one, and the tab in its corner to turn it sideways. Each area knows the actions it stands for.
  zones = [];
  /** The pay pop-up of the card half clicked, drawn above the hand. */
  let payPop = '';
  // What there is to say of a half while it is pointed at (Sam, 2026-12-28): why it cannot be played now, or that it
  // cannot be taken back. It stands on the card's picture, never on its words; the lit half needs no name.
  const halfNote = (mode: 'basic' | 'strong', words: string, cls: string): string => (words ? `<span class="zinfo for-${mode} ${cls}">${words}</span>` : '');
  /** The mana an action is paid with: its leading payments, and the words for them in its path. */
  // Only what the card itself costs (Sam, 2026-12-08): a Spell's mana of its colour, and black for its strong side; an
  // Action's mana for its strong side. Mana an effect asks for besides (the Spell Magic Talent takes, Mana Bolt's
  // colour) is asked with the effect's other steps.
  const ownCost = (a: Action): number => {
    if (a.type !== 'playCard') return 0;
    const card = CARDS[p.hand[a.handIndex]];
    if (!card) return 0;
    return card.type === 'spell' ? (a.mode === 'strong' ? 2 : a.mode === 'basic' ? 1 : 0) : a.mode === 'strong' && card.type !== 'artifact' ? 1 : 0;
  };
  const paid = (a: Action): Payment[] => { const out: Payment[] = []; if (a.type === 'playCard') for (const o of a.ops) { if (o.op !== 'pay' || out.length >= ownCost(a)) break; out.push(o.payment); } return out; };
  const payIcon = (pay: Payment): string => {
    switch (pay.from) {
      case 'die': case 'stolen': return `${dieSvg(s.source[pay.index]?.color ?? pay.as, false, 15)}<i>${pay.from === 'die' ? 'die' : 'stolen'}</i>`;
      case 'crystal': return `${crystalSvg(pay.color, 15)}<i>×${p.crystals[pay.color]}</i>`;
      case 'token': return `<span class="tok" style="background:${manaColor(pay.color)}"></span><i>×${p.tokens[pay.color]}</i>`;
      case 'goldToken': return `<span class="tok" style="background:${manaColor('gold')}"></span><i>×${p.goldTokens}</i>`;
      case 'blackToken': return `<span class="tok" style="background:${manaColor('black')}"></span><i>×${p.blackTokens}</i>`;
      default: return `${dieSvg('black', false, 15)}<i>die</i>`;
    }
  };
  /** One way to pay, in plain words for the prompt (G61): "Green crystal (you have 1)", "Gold die (as green, by day)". */
  const payLabel = (pay: Payment): string => {
    switch (pay.from) {
      case 'crystal': return `${cap(pay.color)} crystal (you have ${p.crystals[pay.color]})`;
      case 'token': return `${cap(pay.color)} mana token (lost at end of turn)`;
      case 'die': { const shown = s.source[pay.index]?.color ?? pay.as; return shown === pay.as ? `${cap(shown)} die from the Source` : `${cap(shown)} die (as ${pay.as}${shown === 'gold' ? ', by day' : ''})`; }
      case 'stolen': return `Stolen die (as ${pay.as})`;
      case 'goldToken': return `Gold mana token (as ${pay.as}; lost at end of turn)`;
      case 'blackToken': return 'Black mana token (lost at end of turn)';
      default: return 'Black die from the Source';
    }
  };
  const tolls = tollCount(s);
  const zone = (i: number, id: string, mode: 'basic' | 'strong'): string => {
    const acts = cardActs(i).filter((a) => a.mode === mode);
    const n = zones.push({ card: i, acts, mode }) - 1;
    // Each way of paying, when the effect is paid for.
    const ways = new Map<string, Action[]>();
    for (const a of acts) { const key = paid(a).map((pay) => payText(pay, s)).join(' + '); if (!ways.has(key)) ways.set(key, [] as Action[]); ways.get(key)!.push(a); }
    // Mana tokens first (they are lost when the turn ends, G129), then the Source, and your own crystals last.
    const rank = (list: Action[]): number => (tolls?.(paid(list[0])) ?? 0) * 100 + payRank(paid(list[0]));
    const effect = CARDS[id][mode];
    // Where the mana paid decides the effect (Pure Magic, Crystallize), the effect's own steps ask; otherwise a half
    // that is paid for asks how to pay when clicked (G61), with one button for each way, and nothing crowds the card
    // while it is only pointed at.
    // A mana token that is the only way left to pay (G129) is spent without asking: it would be lost with the turn.
    const tokenOnly = ways.size === 1 && paid([...ways.values()][0][0]).length > 0 && paid([...ways.values()][0][0]).every((pay) => pay.from === 'token' || pay.from === 'goldToken' || pay.from === 'blackToken');
    // Where more than that is asked, the panel asks this too, as its first question.
    const deeper = acts.length > 0 && !isFlight(acts) && !isFreeRecruit(acts) && (new Set(acts.map((a) => JSON.stringify(a.ops.slice(paid(a).length)))).size > 1 || acts.some((a) => optionLists(a, s).length));
    const asks = acts.length > 0 && !(ways.size === 1 && ways.has('')) && !tokenOnly && !deeper;
    const colour = CARDS[id].color;
    // One short line when the half cannot be played (G61): missing mana when that is what stands in the way.
    const day = s.time === 'day';
    const hasMana = (c: keyof Player['crystals']): boolean => p.crystals[c] > 0 || p.tokens[c] > 0 || (day && p.goldTokens > 0)
      || (diceAllowed(s, p) && s.source.some((d) => d.takenBy === null && (d.color === c || (day && d.color === 'gold'))));
    const why = acts.length ? '' : noMoreMove(CARDS[id][mode], s, p) ? NO_MORE_MOVE : mode === 'strong' && colour && !hasMana(colour) ? `No ${colour} mana` : flightWhy(CARDS[id][mode], s, p) || 'Not possible right now';
    const lock = acts.length && acts.every(fixedOf) ? LOCK : '';
    // Playable for a part of it: what that is, and why the rest is gone (Refreshing Walk after a fight).
    const part = partOnly(effect, s, p, acts);
    const menu = '';
    if (asks && payMenu === i && payMode === mode) {
      const buttons = [...ways].sort((x, y) => rank(x[1]) - rank(y[1])).map(([, list], n) => {
        const k = zones.push({ card: i, acts: list, mode }) - 1;
        const pays = paid(list[0]);
        // The first way, where it is a mana token, is the one to take unless there is a reason not to.
        const costs = tolls ? tollNote(tollsOf(s, p, pays)) : '';
        const first = n === 0 && !costs && pays.every((pay) => pay.from === 'token' || pay.from === 'goldToken' || pay.from === 'blackToken');
        // Two payments (a Spell's colour and black) name each briefly; one says more.
        const words = pays.length > 1 ? pays.map(payLabel).map((w) => w.replace(/ \((?:lost at end of turn|you have \d+)\)$/, '').replace(/; lost at end of turn\)$/, ')')) : pays.map(payLabel);
        return `<button data-zone="${k}"${first ? ' class="paydefault" data-paydefault' : ''}>${pays.map((pay) => payIcon(pay).replace(/<i>.*?<\/i>/g, '')).join('')}<span>${esc(words.join(' + '))}${costs ? `<small class="costswound">${esc(costs)}</small>` : ''}</span>${list.every(fixedOf) ? LOCK : ''}</button>`;
      }).join('');
      // G61, Sam 2026-12-08: a pop-up just above the card, wider than the card and outside the hand so nothing clips it.
      const named = mode === 'strong' && CARDS[id].type === 'spell' ? SPELLS.find((x) => x.id === id)?.nightName ?? CARDS[id].name : CARDS[id].name;
      // What the payment brings, under the ways to pay, in the words of the panels (Sam, 2026-12-31). A half that plays only in part says so on the card.
      const gets = headline(effect);
      const brings = part ? '' : `<span class="paygets">${iconText(`${gets.includes('→') ? 'and' : '→'} ${gets.charAt(0).toLowerCase()}${gets.slice(1)}`, true, 15)}</span>`;
      payPop = `<div class="paypop" data-paypop="${i}" role="menu"><span class="ask">Pay for ${esc(named)}${CARDS[id].type === 'spell' ? '' : `'s ${mode} effect`} with</span>${buttons}${brings}</div>`;
    }
    return `<div class="zone ${mode}${asks && payMenu === i && payMode === mode ? ' paying' : ''}${acts.length ? '' : ' none'}${s.combat && acts.some((a) => helpsPhase(a, s)) ? ' helps' : ''}" data-zone="${n}"${asks ? ` data-asks="${i}"` : ''} ${tip(halfTip(id, mode, acts.length > 0, why === NO_MORE_MOVE ? why : (!acts.length && phaseWhy(effect, s, p)) || undefined, part))}></div>${halfNote(mode, why || (part ? `<span>${esc(part.brief)}</span>${lock}` : lock), why ? 'bad' : part ? 'part' : 'fixed')}${menu}`;
  };
  // Turning a card sideways: one click when there is a single use for it, a short menu on the card otherwise.
  const sideTab = (i: number): string => {
    const acts = cardActs(i).filter((a) => a.mode.startsWith('sideways'));
    if (!acts.length) return '';
    const what = (a: Action) => (a.type === 'playCard' ? a.ops.map((o) => opText(o, s, p)).join(', ') : '');
    const item = (a: Action) => `data-act="${legal.indexOf(a)}"`;
    const sideHelps = !!s.combat && acts.some((a) => helpsPhase(a, s)) ? ' helps' : '';
    if (acts.length === 1) return `<button class="sidetab${sideHelps}" ${item(acts[0])} data-kw="sideways">Sideways: ${esc(what(acts[0]))}${fixedOf(acts[0]) ? LOCK : ''}</button>`;
    const menu = sideMenu === i ? `<div class="sidemenu" data-sidemenu><span class="ask" data-kw="sideways">Sideways <b class="to">→</b> get</span>${acts.map((a) => `<button ${item(a)} data-terms>${iconText(what(a), true, 14)}${fixedOf(a) ? LOCK : ''}</button>`).join('')}</div>` : '';
    return `<button class="sidetab${sideHelps}${sideMenu === i ? ' open' : ''}" data-side="${i}" data-kw="sideways" aria-expanded="${sideMenu === i}">Sideways ${sideMenu === i ? '▴' : '▾'}</button>${menu}`;
  };
  // Healing that waits to be spent is spent on a Wound by clicking it (Sam, 2027-01-01), as on the button in the Turn box.
  const healHand = human && !replay ? legal.find((a) => a.type === 'healWound') : undefined;
  let glowing = 0;
  const hand = shown ? shown.hand.map((id, i) => {
    const usable = human && cardActs(i).length > 0;
    const stuck = !human || usable || id === 'wound' ? 0 : (['basic', 'strong'] as const).filter((mode) => noMoreMove(CARDS[id][mode], s, p)).length;
    const note = !human || usable || id === 'wound' ? '' : stuck ? `${NO_MORE_MOVE}${stuck < 2 ? ', and the rest of this card is of no use right now' : ''}.` : 'Nothing to do with this card right now.';
    const heals = id === 'wound' ? healHand : undefined;
    const healArea = heals ? `<button class="woundheal" data-handheal data-act="${legal.indexOf(heals)}" ${tip(woundTip(p, fixedOf(heals)))}><span class="healtag">Heal · 1 Healing${fixedOf(heals) ? LOCK : ''}</span></button>` : '';
    const areas = usable && id !== 'wound' ? `${zone(i, id, 'basic')}${zone(i, id, 'strong')}${sideTab(i)}` : '';
    // G135: in a fight, a card one of whose halves can do something for the phase being played glows round its edge;
    // one that could only be turned sideways for it shows that on its Sideways tab. Wounds never glow.
    const help = usable && id !== 'wound' && s.combat ? cardHelp(cardActs(i), s) : null;
    const glows = !!help && (help.basic || help.strong);
    if (glows) glowing++;
    // G22: pointing at a card in hand lifts the card itself; there is no enlarged copy. Each half explains itself in
    // full (the card in hand says it briefly); a card that cannot be played explains both halves at once.
    return cardFace(id, { extra: areas || healArea, cls: `card${areas ? ' halves' : ''}${heals ? ' healable' : ''}${selectedCard === i ? ' sel' : ''}${sideMenu === i || payMenu === i ? ' menu' : ''}${usable || heals ? '' : ' dead'}${glows ? ' helps' : ''}`, attrs: `data-card="${i}" data-cardid="${id}" data-key="card-${i}"${glows ? ` data-helps="${help!.basic && help!.strong ? 'both' : help!.basic ? 'basic' : 'strong'}"` : ''}${areas || heals ? '' : ` ${tip(wholeTip(id, note))}`}` });
  }).join('') : '';
  // Half a card was clicked: only that half's choices are offered, not every way to play the card.
  const selected = human && selectedCard !== null && selectedCard < p.hand.length ? cardActs(selectedCard).filter((a) => !selectedPart || a.mode === selectedPart) : [];
  // In the block phase each attacking enemy is settled in its own row of the Combat box (G33); "End block phase" shows
  // only when no enemy attacks.
  const blockRows = human && !replay && s.combat?.phase === 'block' && attackers(s.combat).length > 0;
  const unsettled = blockRows ? attackers(s.combat!).filter((i) => !acceptedIn(s).has(i)).length : 0;
  // On the combat screen each enemy has its own choice (Sam, 2026-12-07/08): defeating one, defending against it,
  // taking its attack, passing it over, giving damage out. What is not one enemy's stands above the first enemy.
  const onBars = human && !replay && !!s.combat;
  const unsettledNow = onBars ? unsettledIn(s) : [];
  // Where the hero can deal with the locals, their options are listed together, with why one cannot be taken (G72).
  const atSite = human && !replay && !!siteOptions(s, p, legal);
  if (!atSite) { siteOpen = null; recruiting = null; buying = null; }
  const siteKinds = (a: Action) => atSite && (a.type === 'recruit' || a.type === 'buyHealing' || (a.type === 'buy' && !a.learn) || a.type === 'plunder' || a.type === 'burnMonastery');
  // G118 (Sam, 2026-12-06): Unit abilities and Skills are used from the Units and Skills tabs, where each usable one
  // is marked and opens its choices; the turn panel does not list them a second time. It keeps the steps that live
  // nowhere else, and one line pointing at the tabs when something there can be used.
  const tabUses: Action[] = human && !replay ? legal.filter((a) => a.type === 'useUnit' || a.type === 'useSkill') : [];
  // What must be answered before anything else is asked in the panel of decisions, like a card's own.
  const mustAnswer: Action[] = human && !replay ? legal.filter((a) => a.type === 'again' || a.type === 'chooseCrystal' || a.type === 'yield' || a.type === 'mindSteal') : [];
  const learnHere = human && !replay && !!p.learning;
  if (!learnHere) learningOpen = false;
  const others = legal.filter((a) => !['playCard', 'rest', 'move', 'explore'].includes(a.type) && !siteKinds(a) && !tabUses.includes(a) && !mustAnswer.includes(a) && !(learnHere && a.type === 'buy' && a.learn))
    .filter((a) => !(blockRows && (a.type === 'block' || (a.type === 'endPhase' && unsettled > 0))))
    // Defeating one enemy is its bar on the combat screen (Sam, 2026-12-07); what stays here is striking several
    // together. (Where that is a set to tick, more than three ways, the set stays whole.)
    .filter((a) => !(onBars && ((a.type === 'attack' && a.targets.length === 1) || a.type === 'block' || a.type === 'assignDamage' || a.type === 'nextAttack' || (a.type === 'endPhase' && unsettledNow.length > 0))));
  const tabLink = (kind: 'units' | 'skills') => `<button class="tablink" data-handtab="${kind}">${buttonIcon(kind === 'units' ? 'unit' : 'special')}${kind === 'units' ? 'Units' : 'Skills'}</button>`;
  const tabKinds = [tabUses.some((a) => a.type === 'useUnit') ? tabLink('units') : '', tabUses.some((a) => a.type === 'useSkill') ? tabLink('skills') : ''].filter(Boolean);
  // G135: what the glow in the hand means, said once in the fight's panel.
  const glowHint = s.combat && human && !replay && glowing ? `<small class="glowhint dim" data-glowhint><i class="glowdot"></i>${glowing === 1 ? 'The glowing card' : 'Glowing cards'} can help in ${({ ranged: 'the Ranged & Siege phase', block: 'the Block phase', damage: 'this phase', attack: 'the Attack phase' } as Record<string, string>)[s.combat.phase] ?? 'this phase'}.${handShut ? ` <button class="tablink" data-handtab="hand">Open your hand</button> to play ${glowing === 1 ? 'it' : 'them'}.` : ''}</small>` : '';
  const tabHint = tabKinds.length ? `<small class="tabhint dim" data-tabhint>Use ${tabKinds.join(' and ')} from ${tabKinds.length > 1 ? 'their tabs' : 'the tab'} below.</small>` : '';
  const rests = human ? legal.filter((a) => a.type === 'rest') : [];
  // A long list of choices is offered a decision at a time; a list of combinations as things to tick.
  const leaf = (a: Action): Leaf => ({ a, index: legal.indexOf(a), text: describeFor(a, s), path: decisionPath(a, s), fixed: fixedOf(a), lists: optionLists(a, s) });
  pickTargets = [];
  openList = null;
  held = null;
  const tree = (acts: Action[], scope: string, heading = '', foldable = false): string => {
    const view = treeView(distinct(acts.map(leaf), s), picks?.scope === scope ? picks.path : [], heading, pickTargets.length, foldable);
    view.targets.forEach((path) => pickTargets.push({ scope, path }));
    if (view.back) openList = { picks: view.back.length ? { scope, path: view.back } : null };
    const dice = heldDice(view.on, view.trail, s);
    if (dice.dice.length || dice.extra || dice.stolen) held = { ...dice, name: heading.replace(/<[^>]*>/g, '') };
    return view.html;
  };
  // The panel of decisions (panel.ts): what the card half, Skill or Unit clicked asks, or what has to be answered now.
  const tabbed = human && !replay && tabOpen && (tabHero === null || tabHero === shown?.id) ? tabUses.filter((a) => (a.type === 'useSkill' ? `skill-${a.skill}` : a.type === 'useUnit' ? `unit-${a.unit}` : '') === tabOpen) : [];
  const asking2 = mustAnswer.length ? mustAnswer : selected.length ? selected : tabbed;
  const panel = asking2.length && !aiming && !glory ? decisions(s, p, asking2, mustAnswer.length ? asking2[0].type : selected.length ? `card-${selectedCard}` : tabOpen!, asking2.map(leaf)) : null;
  if (panel) {
    const dice = heldDice(panel.view.on, panel.view.trail, s);
    if (dice.dice.length || dice.extra || dice.stolen) held = { ...dice, name: panel.title };
  }
  panelKey = panel?.key ?? '';
  // What is left over as the turn ends is asked about, until something else is taken up or the game has moved on.
  if (leaving && (leaving.at !== s || !human || replay || panel || aiming || glory)) leaving = null;
  if (warned && (warned.at !== s || !human || replay)) warned = null;
  const leave = leaving && legal.find((a) => a.type === leaving!.a.type);
  const left = leave && leftover(leave, s, legal, influenceShown(s, p), () => siteOptions(s, p, legal));
  const leaveHtml = left ? leftoverHtml(left, {
    act: legal.indexOf(leave), words: leave.type === 'endTurn' ? endTurnWords(s) : 'Announce', ends: leave.type === 'endTurn', fixed: fixedOf(leave), brings: noWayBack(s, [leave]) ?? [],
    move: left.move ? moveUses(s, legal) : [], influence: left.influence ? influenceUses(s, legal, siteOptions(s, p, legal)) : [],
    heal: left.heal ? healUses(s, legal) : [], mana: manaUses(s, legal, left.mana), dice: left.dice ? dieUses(s, legal) : [], icon: (what) => iconSvg(what, 22),
    gem: (color, n) => mana({ [color]: n }, 'token', 'left', 22, (c) => manaOff(s, p, c)),
    die: (color) => crossed(dieSvg(color, false, 26), manaOff(s, p, color, true)),
  }) : '';
  // A flight about to begin: the map is shown as it will be with the card played, where it can land.
  aiming = aiming && legal.find((a) => JSON.stringify(a) === JSON.stringify(aiming)) || null;
  aimed = aiming ? applyAction(s, aiming, true).state : null;
  landings = aimed ? legalActions(aimed).filter((a) => a.type === 'move' && a.fly) : [];
  if (glory && !glory.acts.every((g) => legal.some((a) => JSON.stringify(a) === JSON.stringify(g)))) glory = null;
  // Resting is a way to spend the turn, not a way to play one card: one button, then which card to give up.
  const restRow = (): string => {
    if (!rests.length) return '';
    if (picks?.scope === 'rest') return tree(rests, 'rest', '', true);
    pickTargets.push({ scope: 'rest', path: ['Rest'] });
    return `<button class="branch" data-pick="${pickTargets.length - 1}" data-kw="rest" title="${rests.length} card${rests.length === 1 ? '' : 's'} to choose from">${buttonIcon('rest')}Rest${rests.every(fixedOf) ? LOCK : ''} <span class="more">▸</span></button>`;
  };
  const combos = FAMILIES.map((family) => ({ family, acts: others.filter((a) => a.type === family) })).filter((c) => c.acts.length > 3);
  const plain = others.filter((a) => !combos.some((c) => c.family === a.type));
  // Tactics are chosen from their cards, where the set has painted them.
  const tacticActs = human && !replay ? plain.filter((a) => a.type === 'chooseTactic') : [];
  const tacticOf = (a: Action) => TACTICS[s.time].find((x) => x.number === (a as { tactic: number }).tactic)!;
  const tacticCards = tacticActs.length && tacticActs.every((a) => tacticPicture(tacticOf(a).name))
    ? tacticActs.map((a) => { const t = tacticOf(a); return `<div class="tacticpick" data-act="${legal.indexOf(a)}" role="button" tabindex="0">${pictureSvg(tacticPicture(t.name)!, 120, 68)}${fixedOf(a) ? LOCK : ''}<b><i>${t.number}</i>${esc(t.name)}</b><small>${kw(t.effect)}</small></div>`; })
    : [];
  // Preparation's card is picked from the whole draw pile, laid out face up (G56).
  const prepActs = human && !replay ? plain.filter((a): a is Extract<Action, { type: 'prepare' }> => a.type === 'prepare') : [];
  if (!prepActs.length) preparing = false;
  // It opens by itself the first time the choice comes up; after that, from its button in the Turn box.
  else if (prepSeen !== `${s.round}.${p.id}`) { prepSeen = `${s.round}.${p.id}`; preparing = true; }
  // End-of-turn choices are made from the things themselves.
  const choosing = human && !replay && !!s.endOfTurn && !s.endOfTurn.confirm && !!p.pending.length && plain.length > 0 && plain.every((a) => a.type === 'claim' || a.type === 'rewardFirst');
  // Which choice is due: the pop-up put away for one choice opens again for the next.
  const choiceKey = choosing ? `${s.round}.${p.id}.${p.pending.length}.${p.pending[0].kind}${p.pending[0].kind === 'artifact' ? p.pending[0].options?.length ?? '' : ''}.${levelSkill ?? ''}.${rewardUnit ?? ''}` : '';
  if (rewardHidden !== null && rewardHidden.split('.').slice(0, 4).join('.') !== choiceKey.split('.').slice(0, 4).join('.')) rewardHidden = null;
  const popHidden = choosing && rewardHidden !== null;
  const choiceName = choosing ? ({ levelUp: 'your level-up', spell: 'your Spell', advancedAction: 'your Advanced Action', artifact: 'your Artifact', unit: 'your Unit', crystal: 'your crystal' } as Record<string, string>)[p.pending[0].kind] ?? 'your reward' : '';
  // The Skill picked stays picked through a take-back, so Undo steps back one choice, not two.
  if (!s.endOfTurn || replay) { levelSkill = null; rewardUnit = null; }

  const unitKeys = copies(s.offers.units);
  const offers = fold('units', `${deckMark('unit-regular', 'unit-elite')}Units for hire`, `<div class="minis unitoffer">${s.offers.units.map((id, i) => unitMini(id, `offer-${unitKeys[i]}`)).join('') || '<span class="dim">none</span>'}</div>${s.offers.monastery?.length ? `<div class="offernote">${kw('Sold at monasteries for 6 Influence:')}</div><div class="minis monasteryoffer">${s.offers.monastery.map((id) => cardMini(id, `offer-${id}`, 'On offer at any monastery that still stands, for 6 Influence.')).join('')}</div>` : ''}${s.round < s.totalRounds && s.offers.units.length ? `<div class="offernote">${kw('At the end of the Round all of them go, and new Units are dealt.')}</div>` : ''}`, { term: 'unit', sum: `${s.offers.units.length}` })
    + fold('advanced', `${deckMark('advanced')}Advanced Actions`, cardOffer(s, s.offers.advanced, 'On offer. Taken when you reach an even Level, or bought in a conquered green city for 6 Influence.'), { term: 'advanced', sum: `${s.offers.advanced.length}` })
    + fold('spells', `${deckMark('spell')}Spells`, cardOffer(s, s.offers.spells, 'On offer. Won by conquering a mage tower, or bought at a conquered tower or blue city for 7 Influence and one mana of its colour.'), { term: 'spell', sum: `${s.offers.spells.length}` });
  const tactic = p.tactic ? TACTICS[s.time].find((t) => t.number === p.tactic)!.name : '';
  const prompt = replay ? `Replay: ${esc(p.name)}'s last turn`
    : mine && !human ? esc(online!.status())
    : !human ? (control(pid) === 'ai' || !online ? `${esc(p.name)} is thinking…` : online.info.seats[pid].kind === 'remote' && online.info.seats[pid].who === null ? `${esc(p.name)}'s seat is open — waiting for a player` : `Waiting for ${esc(withPlayer(p))}`)
    : s.mindRead ? (s.mindRead.queue.length ? `${esc(s.players[s.mindRead.by].name)} cast ${s.mindRead.steal ? 'Mind Steal' : 'Mind Read'}: give up a ${s.mindRead.color} card` : 'Mind Steal: keep one of the cards given up?')
    : s.endOfTurn?.owed ? `Your deck ran out with ${s.endOfTurn.owed} more to draw: use Long Night and go on drawing, or end the turn`
    : s.bannerQueue?.length ? 'A new Round begins: take a Banner back into your deck, or leave them with your Units'
    : legal.some((a) => a.type === 'forfeit') ? 'The Round is ending and you have no cards left: pass'
    : s.endOfTurn?.owes && plain.some((a) => a.type === 'tidy') ? 'End of turn: you used no card this turn, so discard one'
    : s.endOfTurn ? (s.endOfTurn.confirm || !p.pending.length ? (plain.some((a) => a.type === 'tidy') ? 'End of turn: before you draw, discard any cards you do not want, or end the turn to keep them' : 'End of turn: all chosen. Undo to change your mind, or end the turn') : `End of turn: choose your ${p.pending[0].kind === 'advancedAction' ? 'Advanced Action' : p.pending[0].kind === 'levelUp' ? 'level-up' : p.pending[0].kind}`)
    : s.phase === 'tactics' ? 'Choose a tactic'
    : p.pendingCrystals > 0 && legal.some((a) => a.type === 'chooseCrystal') ? (p.crystalRolls?.rolls.includes('gold') ? 'Gold rolled: choose the colour of your crystal' : 'Choose the colour of your crystal')
    : `${esc(p.name)}'s turn${tactic ? ` — ${tactic}` : ''}`;
  const tokens = { ...p.tokens, gold: p.goldTokens, black: p.blackTokens };
  const res = (name: string, value: number, flag = '') => watch(`res-${p.id}-${name}`, value, flag);

  // During a replay the tray holds the controls and the cards played so far, in place of anyone's hand.
  let tray: string;
  if (replay) {
    const { rec, k } = replay;
// A card played sideways lies on its side, with what it gave and what made it worth more (Sam, 2026-12-28).
    const played = rec.steps.slice(0, k).map((x, i) => {
      const latest = i === k - 1;
      const side = sidewaysPlay(rec, i);
      if (side) return sidewaysCard(side, { latest, text: x.text });
      return x.cardId ? cardFace(x.cardId, { cls: `card dead${latest ? ' latest' : ''}`, attrs: tip(cardFace(x.cardId, { cls: 'big', terms: true }) + `<div class="tipnote">${esc(x.text)}</div>`) }) : '';
    }).join('');
    // The hero's Move and Influence as they stood after this step, as the acting player sees them (Sam, 2026-12-28).
    const pool = `<span class="replaypool">${chip('move', `Move ${p.movePoints}`, 'move', 'big', res('move', p.movePoints))}${influenceChip(s, p, res('influence', p.influencePoints))}</span>`;
    const done = k >= rec.steps.length;
    tray = `<div class="res replaybar"><b>Replay</b><span class="chip big">${heroPortrait(p.hero, heroColor(p.hero, p.id), 22)} ${esc(p.name)} · Round ${rec.round}</span><span class="chip big">Step ${Math.min(k, rec.steps.length)} of ${rec.steps.length}</span>
      <button data-rp="pause"${done ? ' disabled' : ''}>${replay.paused ? '▶ Resume' : '❚❚ Pause'}</button><button data-rp="prev"${k <= 1 ? ' disabled' : ''} title="Back one step (←)">◂ Previous step</button><button data-rp="next"${done ? ' disabled' : ''} title="On one step (→)">Next step ▸</button><button data-rp="speed">Speed ${replay.speed}×</button><button data-rp="again">↺ From the start</button><button data-rp="stop" class="primary">Back to the game</button>${pool}</div>
      <div class="hand played">${played || '<span class="dim">Cards played this turn will gather here.</span>'}</div>`;
  } else {
    // The bar always shows Move, Influence, Mana and Crystals (G130): the acting hero's on their turn, and otherwise
    // those of the hero whose hand is on screen, who waits for a rival, an AI or the other side of an online game.
    // Before, the four went away whenever this screen could not act, and the crystals could be read only in the
    // Heroes panel.
    const own = human ? p : shown;
    const ownTokens = own ? { ...own.tokens, gold: own.goldTokens, black: own.blackTokens } : tokens;
    const ownRes = (name: string, value: number, flag = '') => watch(`res-${own!.id}-${name}`, value, flag);
    // The die kept with Mana Steal stands among the hero's mana, there to be used (drawn, as the Source is, after the
    // choices under it, which may have spoken for it).
    const counters = (): string => (own ? `${chip('move', `Move ${own.movePoints}`, 'move', 'big', ownRes('move', own.movePoints))}${influenceChip(s, own, ownRes('influence', own.influencePoints))}${own.healPoints ? chip('heal', `Healing ${own.healPoints}`, 'heal', 'big', ownRes('heal', own.healPoints, 'pop')) : ''}<span class="poolbox" data-pool="mana"><span class="lbl" data-kw="token">Mana</span>${stolenOf(s, own) && !Object.values(ownTokens!).some((n) => n > 0) ? '' : mana(ownTokens!, 'token', `t${own.id}`, 30, (c) => manaOff(s, own, c))}${stolenDie(s, own, true)}</span><span class="poolbox" data-pool="crystals"><span class="lbl" data-kw="crystal">Crystals</span>${mana(own.crystals, 'crystal', `tc${own.id}`, 30)}</span>${s.phase === 'turns' ? manaRules(s, own).filter((r) => r.left.length).map((r) => `<span class="chip big tollchip" data-owntoll ${tip(`<b class="ttitle">${esc(r.name)}</b>${line(explained(r.about))}`)}>${iconSvg('wound', 18)}${esc(r.short)}</span>`).join('') : ''}` : '');
    // The Source is shared, so its dice show above the hand whoever's turn it is, beside the Mana and Crystals (G29).
    // (Drawn after the choices under it, which may have spoken for a die: `held`.)
    const source = (): string => `<span class="srcbox poolbox"><span class="lbl" data-kw="source">${extraOf('icon-die') ? iconSvg('die', 16) : ''}Source</span>${sourceCount(s)}<span class="dice">${dice(s)}</span></span>`;
    // The hand panel's tabs (G67): the hand, and the Skills and Units of the hero shown, or of the hero picked.
    const tabWho = tabHero !== null && s.players[tabHero] ? s.players[tabHero] : shown;
    if (!tabWho) handTab = 'hand';
    tabFor = handTab === 'hand' || handShut ? null : tabWho?.id ?? null;
    const away = !!tabWho && tabWho.id !== shown?.id;
    // New Skills and Units (G82): the player's own tab that was open, and is no longer, has been seen.
    const nowLooking = handTab !== 'hand' && !handShut && tabWho && !away && shown ? { pid: tabWho.id, kind: handTab } : null;
    if (looking && (looking.pid !== nowLooking?.pid || looking.kind !== nowLooking?.kind) && s.players[looking.pid]) sawTab(s.players[looking.pid], looking.kind);
    looking = nowLooking;
    fresh = shown ? { pid: shown.id, ...freshFor(shown) } : null;
    /** The tab whose contents are in sight: none while the panel is folded. */
    const tabOn = handShut ? null : handTab;
    const badge = (kind: 'skills' | 'units'): string => {
      if (!shown || away) return '';
      const n = tabOn === kind ? 0 : kind === 'skills' ? fresh!.skills.size : fresh!.units.size;
      const at = `${shown.id}-${kind}`;
      const grew = n > (badgeWas.get(at) ?? 0);
      badgeWas.set(at, n);
      if (n) return `<span class="newbadge${grew ? ' glow' : ''}" style="--hero:${heroColor(shown.hero, shown.id)}" title="${kind === 'skills' ? 'A new Skill' : 'A new Unit'} since you last looked: click to see">New</span>`;
      // A quieter dot when something in the tab can be used now.
      const usable = tabOn !== kind && legal.some((a) => a.type === (kind === 'skills' ? 'useSkill' : 'useUnit'));
      const lit = kind === 'skills' && tabOn !== kind && ready.length > 0;
      return lit ? `<span class="usedot ready" title="${esc(ready.map((r) => r.name).join(', '))} can help right now" aria-label="a Skill can help now"></span>`
        : usable ? `<span class="usedot" title="Something here can be used now" aria-label="can be used now"></span>` : '';
    };
    // The Units tab carries the hero's command tokens as the Heroes panel shows them (G126): the marks, one lit for
    // each Unit, and "used/available", with the same help.
    const cmd = tabWho ? commandMarks(tabWho) : null;
    const tabCount = (kind: typeof handTab, n?: number): string => (kind === 'units' && cmd
      ? ` <span class="tabcmd" data-kw="command" data-tabcmd aria-label="${cmd.used} of ${cmd.tokens} command token${cmd.tokens === 1 ? '' : 's'} used"><span class="cmdmarks">${cmd.marks}</span><b>${cmd.used}/${cmd.tokens}</b></span>`
      : n === undefined ? '' : ` <b>${n}</b>`);
    // Folded, the Hand tab carries the same quiet dot as the others when there is a card to play.
    const handDot = handShut && legal.some((a) => a.type === 'playCard') ? '<span class="usedot" title="You have cards to play" aria-label="you have cards to play"></span>' : '';
    const foldBtn = !shown ? '' : `<button class="handfold" data-handfold aria-expanded="${!handShut}" title="${handShut ? 'Open the hand panel' : 'Fold the hand panel away, for a larger map'}"><span aria-hidden="true">${handShut ? '▸' : '▾'}</span> ${handShut ? 'Open' : 'Fold'}</button>`;
    const tabBtn = (kind: typeof handTab, label: string, n?: number) => `<button role="tab" class="htab${tabOn === kind ? ' on' : ''}" aria-selected="${tabOn === kind}" data-handtab="${kind}"${away && kind !== 'hand' ? ` data-hero="${tabWho!.id}"` : ''}>${label}${tabCount(kind, n)}${kind === 'hand' ? handDot : badge(kind)}</button>`;
    const cmdNote = tabOn === 'units' && cmd
      ? `<span class="cmdnote dim" data-kw="command" data-cmdnote>${cmd.used} of ${cmd.tokens} command token${cmd.tokens === 1 ? '' : 's'} used${cmd.used > cmd.tokens ? `, ${cmd.used - cmd.tokens} over` : cmd.free ? `, ${cmd.free} free for a new Unit` : ': a new Unit takes the place of one of these'}</span>` : '';
    const tabs = tabWho ? `<div class="handtabs" role="tablist">${foldBtn}${away
      ? `<span class="tabwho" style="--hero:${heroColor(tabWho.hero, tabWho.id)}">${heroPortrait(tabWho.hero, heroColor(tabWho.hero, tabWho.id), 20)}<b>${esc(tabWho.name)}'s ${handTab === 'skills' ? 'Skills' : 'Units'}</b><small class="dim">to look at</small></span>${tabBtn('skills', 'Skills', tabWho.skills.length)}${tabBtn('units', 'Units', tabWho.units.length)}${cmdNote}${shown ? '<button class="htab home" data-tabhome>◂ My hand</button>' : ''}`
      : `${shown ? tabBtn('hand', 'Hand', shown.hand.length) : ''}${tabBtn('skills', 'Skills', tabWho.skills.length)}${tabBtn('units', 'Units', tabWho.units.length)}${cmdNote}`}</div>` : '';
    const body = handTab !== 'hand' && tabWho
      ? tabView(s, tabWho, !away && human, legal)
      : `${shown ? `<div class="hand" data-handof="${shown.id}">${hand || '<span class="dim">No cards in hand.</span>'}</div>` : ''}${payPop}`;
    tray = `<div class="res">${counters()}${source()}${shown ? pileBar(shown) : ''}</div>${tabs}${body}`;
  }
  const said = caption && (replay || !human) ? `<div class="caption">${heroPortrait(s.players[caption.pid].hero, heroColor(s.players[caption.pid].hero, caption.pid), 24)}<b>${esc(s.players[caption.pid].name)}</b> ${esc(caption.text)}</div>` : '';
  const steps = replay ? replay.rec.steps.slice(0, replay.k).flatMap((x, i, all) => { const over = fightEnded(i ? all[i - 1].state : replay!.rec.start, x.state); return [sidewaysWords(sayFor(x.action, i ? all[i - 1].state : replay!.rec.start), sidewaysPlay(replay!.rec, i)), ...(over ? fightLines(over) : [])]; }).reverse() : log.slice(-40).reverse();

  // The turn panel. During a fight it stands in the combat screen, over the map (G101).
  // The Skills that can help now: in the turn panel, or above the first enemy on the combat screen.
  const readyHtml = readyOn ? `<div class="readyskills" aria-label="Skills that can help now">${ready.map((r) => `<button class="skillready" data-readyskill="${esc(r.id)}" title="Use ${esc(r.name)} now">${extraOf(`skill-${r.id}`) ? pictureSvg(extraOf(`skill-${r.id}`)!, 22, 22, 'skillready-pic') : buttonIcon('special')}<span><b>${esc(r.name)}</b>: ${kw(esc(r.effect))}</span><span class="now">Use now</span></button>`).join('')}<button class="readyquiet" data-readyquiet title="Hide these until the next phase or turn">${buttonIcon('cancel')}Not now</button></div>` : '';
  // The combat screen's strip above the first enemy (Sam, 2026-12-08): the Skills that can help in this phase, and any
  // choice that is not one enemy's, on the left; Undo on the right.
  // Which enemy, asked on the enemies' own rows (Sam, 2026-12-08): where every answer to the card's next question is
  // one enemy of its own, that enemy's row is lit and its button answers.
  rowPicks = new Map();
  if (s.combat && panel) {
    // (Of several such questions, the one asked now, or the last one answered.)
    const st = [...panel.view.steps].reverse().find((x) => !x.ahead && x.options.some((o) => o.enemy !== undefined));
    const aims = st?.options.filter((o) => o.enemy !== undefined) ?? [];
    if (aims.length && new Set(aims.map((o) => o.enemy)).size === aims.length) for (const o of aims) {
      const called = ENEMY[s.combat.enemies[o.enemy!].enemyId].name;
      rowPicks.set(o.enemy!, `<button class="cerowbtn rowgo target${o.on ? ' on' : ''}" data-pick="${toPick(panel.scope, o.path)}" aria-pressed="${o.on}" data-rowtarget="${o.enemy}">${o.on ? '<b aria-hidden="true">✓</b>' : buttonIcon('choose')}<span class="rbt">${esc(panel.title)}: ${esc(called)}<small>${iconText(rowWords(o.label, called), true, 15)}</small></span>${o.only?.fixed ? LOCK : ''}</button>`);
    }
  }
  const fightTop = s.combat ? {
    left: `${fightPoints(s)}${readyHtml}${combos.map((c) => setView(c.family, c.acts.map(leaf), ticks?.family === c.family ? ticks.chosen : [], s)).join('')}${plain.length ? `<div class="actions">${tree(plain, 'side')}</div>` : ''}${glowHint || tabHint ? `<div class="cshints">${glowHint}${tabHint}</div>` : ''}`,
    right: human && !replay ? undoButton(game) : '',
  } : { left: '', right: '' };
  const turnbox = `<div class="box turnbox"><h2>${prompt}</h2>
        ${readyHtml}
        ${!replay && s.phase === 'tactics' && s.players.length > 1 ? `<div class="order" ${tip(`<b class="ttitle">Who chooses a tactic first</b>${line(kw('In the first Round the order is drawn by lot when the game is set up. In every later Round the hero with the least Fame chooses first; on a tie, whoever played later in the Round before.'))}${line(kw('The tactic chosen then sets the order of turns: lowest number first.'), 'dim')}`)}>${s.round === 1 ? 'Order drawn by lot' : 'Least Fame chooses first'}: ${[...s.players.filter((x) => x.tactic !== null && !s.tacticsQueue.includes(x.id)).map((x) => `<s>${esc(x.name)}</s>`), ...s.tacticsQueue.map((id, i) => (i === 0 ? `<b>${esc(s.players[id].name)}</b>` : esc(s.players[id].name)))].join(' → ')}</div>` : ''}
        ${combos.map((c) => setView(c.family, c.acts.map(leaf), ticks?.family === c.family ? ticks.chosen : [], s)).join('')}
        ${choosing ? `<div class="rewardnote"><span>${popHidden ? 'The choice is put away. Bring it back to choose; the turn cannot go on until you do.' : 'Make your choice in the window over the game.'}</span>${popHidden ? `<button class="primary" data-rewardshow>${iconSvg('level', 16)} Choose ${esc(choiceName)}</button>` : ''}</div>` : tacticCards.length ? `<div class="tacticshead">${deckMark(`tactic-${s.time}`)}${s.time === 'day' ? 'Day' : 'Night'} tactics: the lowest number plays first</div><div class="tactics">${tacticCards.join('')}</div>${plain.length > tacticCards.length ? `<div class="actions">${tree(plain.filter((a) => a.type !== 'chooseTactic'), 'side')}</div>` : ''}` : plain.length ? `<div class="actions">${prepActs.length ? `<button class="branch" data-prepview title="Every card in your draw pile, to take one">${buttonIcon('drawpile')}Preparation: take a card from your draw pile${prepActs.every(fixedOf) ? LOCK : ''} <span class="more">▸</span></button>` : ''}${plain.length > prepActs.length ? tree(plain.filter((a) => a.type !== 'prepare'), 'side') : ''}</div>` : ''}
        ${learnHere ? `<div class="actions"><button class="branch" data-learnopen title="The Advanced Actions on offer, to take one">${siteOptIcon('advanced')}Learning: take an Advanced Action for ${p.learning!.cost} Influence${legal.some((a) => a.type === 'buy' && a.learn) ? '' : ` <small class="dim">(you have ${Math.max(0, p.influencePoints)})</small>`} <span class="more">▸</span></button></div>` : ''}
        ${human && !replay ? passBox(s, p) : ''}${atSite ? siteBox(s, p, legal, tree) : ''}
        ${rests.length ? `<div class="actions rest">${restRow()}</div>` : ''}
        ${glowHint}${tabHint}
        ${human && !replay ? `<div class="bar" style="margin-top:8px">${undoButton(game)}<small class="dim">Click a card's upper half for its basic effect, its lower half for its strong one, or its Sideways tab for 1 point. Click a glowing space to move; the dashed ones are further off and are walked to step by step. Click an unexplored tile next to your hero to explore it. Point at anything to see what it is. ${LOCK} marks what cannot be undone.</small></div>` : ''}
        ${replay ? '<small class="dim">The turn plays back step by step. The game itself has not changed.</small>' : ''}
      </div>`;
  // The lesson's words stand over a pop-up; in a fight, inside the combat screen, beside the enemies they are about (Sam,
  // 2026-12-28: over the side column they were taken for a part of it); otherwise in a corner of the map.
  const coachAt: CoachPlace = (choosing && !popHidden) || !!fight || !!warned ? 'popup' : s.combat && combatHidden !== fightId(s) ? 'fight' : 'map';
  const scrolledTo = keptScroll();
  // (Before the map is drawn, which marks the tile asked about.)
  const askHtml = tileAsk(s, legal, human);
  walker = aimed ? null : shown?.id ?? null;
  app().innerHTML = `<div class="layout${replay ? ' replaying' : ''}">
    <div class="topbar"><b class="round" data-kw="round">Round ${s.round} of ${s.totalRounds}</b>${extraOf(`time-${s.time}`) ? `<span class="chip ${s.time} painted" data-kw="${s.time}">${pictureSvg(extraOf(`time-${s.time}`)!, 20)}${s.time === 'day' ? 'Day' : 'Night'}</span>` : chip(s.time, s.time === 'day' ? 'Day' : 'Night', s.time, s.time)}${s.endAnnouncedBy !== null ? chip('', 'Round ending', 'round', 'bad') : ''}${s.finalTurns !== null ? chip('', 'Final turns', '', 'bad') : ''}${online && !replay ? onlineNotice(mine && !human) : ''}<span class="turn"><span class="turnpic" ${tip(heroTip(s, p))}>${heroPortrait(p.hero, heroColor(p.hero, p.id), 26)}</span> ${prompt}</span><button class="scorebtn" data-guide-open title="How to win: the score so far, what every point comes from, and what wins games">${scoreMark()}Score</button><button class="encbtn" data-enc-open="" title="Encyclopedia: every monster, site, Unit, card and Skill, to search and read (E)">${bookMark()} Encyclopedia</button>${visualsMenu()}${textMenu()}${animButton()}${lockButton()}${rewindButton()}<button id="reload" title="Reload the page, for instance to get a newer version. The game carries on from where it is.">⟳ Reload</button>${online ? (replay ? '' : onlineButtons()) : `<button id="menu" title="${tutorial ? 'Leave the tutorial for the first screen.' : 'Back to the first screen. This game is kept, and can be continued from there.'}">Menu</button>`}</div>
    <div class="mapwrap${s.time === 'night' ? ' night' : ''}${aimed ? ' aiming' : ''}">${aimed ? mapSvg(aimed, landings, human, null) : mapSvg(s, legal, human, replay ? pid : null)}${human && !replay ? mapBanner(s, p) : ''}${roundBand(s)}${rewindBand()}${woundNotesHtml(shown)}${dareAsk(s, legal)}${askHtml}${s.combat ? combatScreen(s, human && !replay ? legal : [], fightTop, step && coachAt === 'fight' ? coach('fight') : '') : ''}${replay || s.phase !== 'turns' ? '' : inPlay(p)}<div class="mapctl"><button data-turn="-1" title="Turn the map left by one side (double-click: back to the usual view)" aria-label="Turn the map left">⟲</button><button data-turn="1" title="Turn the map right by one side (double-click: back to the usual view)" aria-label="Turn the map right">⟳</button>${mapTurn ? `<button data-turn="0" class="turnback" title="Turn the map back to the usual view">${mapTurn <= 3 ? mapTurn * 60 : (mapTurn - 6) * 60}° ✕</button>` : ''}<button data-zoom="in" title="Zoom in">+</button><button data-zoom="out" title="Zoom out">−</button><button data-zoom="fit" title="Show the whole map">Whole map</button><button data-zoom="hero" title="Follow the hero whose turn it is">Follow hero</button>${tilesBox(s)}</div>${said}${hexPanel(s, aimed ? legal.filter((a) => a.type !== 'move') : legal)}${step && coachAt === 'map' ? coach('map') : ''}${atSite && recruiting ? recruitView(s, p, legal) : ''}${glory ? gloryView(s, p, legal) : ''}${panel && (panel.at === 'map' || panel.hidden) ? panel.html : ''}${atSite && buying ? buyView(s, p, legal) : ''}${learnHere && learningOpen ? learningView(s, p, legal) : ''}${!replay && pileHero !== null && s.players[pileHero] && pileHero !== shown?.id ? pileView(s.players[pileHero], false) : shown && !replay ? pileView(shown) : (pileOpen = null, '')}${preparing && prepActs.length ? prepView(p, prepActs, legal) : ''}</div>
    <div class="tray${s.time === 'night' ? ' night' : ''}${handShut ? ' shut' : ''}">${tray}</div>${grips()}
    <div class="side">${panel && panel.at === 'side' && !panel.hidden ? panel.html : leaveHtml}
      <div class="sidescroll">
      ${fold('log', replay ? 'This turn so far' : 'Log', `<div class="log">${logLines(s, steps)}</div>`, { box: true, sum: steps.length ? esc(logWords(steps[0], s)) : '', button: replay ? '' : '<button class="logopen" data-logopen title="Every move since the game began, in a large panel, turn by turn">Whole log</button>' })}
      ${fold('heroes', 'Heroes', heroOrder(s).map((o) => playerBox(s, s.players[o.id], o.id === pid, o.id === shown?.id, o)).join(''), { box: true, sum: heroOrder(s).map((o) => (o.id === pid ? `<b class="sumnow" data-who="${o.id}" style="--hero:${heroColor(s.players[o.id].hero, o.id)}">▶ ${esc(s.players[o.id].name)} ${s.players[o.id].fame}</b>` : `<span data-who="${o.id}">${esc(s.players[o.id].name)} ${s.players[o.id].fame}</span>`)).join(' · ') })}
      <div class="box offers">${offers}</div>
      ${credit()}
      </div>
      <div class="sidefoot">
      ${s.combat ? combatAside(s) : turnbox}
      </div>
    </div></div>${choosing && !popHidden ? `<div class="rewardpop${tutorial ? ' withcoach' : ''}" data-key="reward-pop" role="dialog" aria-modal="true" aria-label="Choose ${esc(choiceName)}">
      <div class="rewardpanel"><div class="rewardhead"><h2>${esc(cap(prompt.replace(/^End of turn: /, '')))}</h2><button data-rewardhide title="Put it away to look at the map or your hand (Esc). It comes back from the button in the bottom right corner.">Hide ▾</button></div>
      ${rewardView(s, p, plain.filter((a) => a.type === 'claim'), legal)}
      <div class="rewardfoot">${game.canUndo() ? '<button data-rewardundo>Undo</button>' : ''}<small class="dim">Point at a card to see it whole. ${LOCK} marks a choice that cannot be undone.</small></div></div></div>` : ''}${fight ? `<div class="rewardpop fightpop${step ? ' withcoach' : ''}" data-key="fight-pop" role="dialog" aria-modal="true" aria-label="What the fight brought">
      <div class="rewardpanel">${fightView(fight, s.players[fight.playerId], { picture: enemyPicture, mark: (site) => `<span class="frmark">${siteMark(site, 58)}</span>`, confirm: replay ? (replay.k < replay.rec.steps.length ? 'Go on with the replay' : 'Close') : 'Confirm', whose: replay || humans > 1 ? `<span class="chip big">${heroPortrait(p.hero, heroColor(p.hero, p.id), 22)} ${esc(s.players[fight.playerId].name)}</span>` : '' })}</div></div>` : ''}${warned ? `<div class="lockpop${step ? ' withcoach' : ''}" data-key="lock-pop">${lockWarnHtml(warned)}</div>` : ''}${step && coachAt === 'popup' ? coach('popup') : ''}${rewindPop(s)}`;
  // One way back to a choice put away (G103): the button in the turn panel. No second, floating one.

  // The sizes the borders were dragged to (resize.ts), kept within their limits for this window.
  applySizes();
  // `then`: what an enemy's row goes on to. `asked`: the click has been asked about already, in words that say this too.
  // `told`: the panel it was clicked on says what Wounds it costs.
  const act = (a: Action, then?: () => void, asked = false, told = false) => {
    // (What the lesson does not ask for is not played there anyway.)
    if (leftover(a, s, legal, influenceShown(s, p), () => siteOptions(s, p, legal)) && !(tutorial && !lessonWants(a)) && !fightDue()) {
      dropChoice();
      leaving = { a, at: s };
      listOpened = Date.now();
      hideTips();
      return render(null);
    }
    const go = (): void => { perform(a); then?.(); };
    if (asked || !warnFirst([a], go, !!then, told)) go();
  };
  app().querySelectorAll<HTMLElement>('[data-act]').forEach((el) => (el.onclick = () => act(legal[Number(el.dataset.act)], undefined, false, el.matches('[data-panelgo]') && !!panel?.view.wounds)));
  // Every button of the Turn box and the choice menus says on pointing what it does, costs and ends (G73).
  const helpOn = (el: HTMLElement, h: Help | null) => {
    if (!h || el.hasAttribute('data-tip')) return;
    el.setAttribute('data-tip', tip(`<b class="ttitle">${esc(h.title)}</b>${h.lines.map((x) => line(kw(x))).join('')}`).slice(10, -1));
    el.removeAttribute('data-kw');
  };
  app().querySelectorAll<HTMLElement>('.turnbox [data-act], .choices [data-act]').forEach((el) => { const a = legal[Number(el.dataset.act)]; if (a) helpOn(el, actionHelp(a, s, p)); });
  // On a hero's last turn of the Round, End turn says so (G79).
  if (lastTurns(s)?.left.includes(p.id)) app().querySelectorAll<HTMLElement>('.turnbox [data-act]').forEach((el) => {
    const a = legal[Number(el.dataset.act)];
    // (The step that finishes the actions is named by what it begins, and says so in its own way.)
    if (!a || (a.type !== 'endTurn' && a.type !== 'finishTurn')) return;
    const words = [...el.childNodes].filter((n) => n.nodeType === 3 && !!n.textContent?.trim());
    const end = words.find((n) => /End turn/.test(n.textContent!));
    if (end) end.textContent = end.textContent!.replace('End turn', 'End your last turn');
    else if (a.type === 'endTurn' && words.length) words[words.length - 1].textContent = `${words[words.length - 1].textContent!.trimEnd()} (your last turn)`;
  });
  app().querySelectorAll<HTMLElement>('.turnbox [data-pick], .choices [data-pick]').forEach((el) => {
    const to = pickTargets[Number(el.dataset.pick)];
    const a = to && legal.find((x) => { const path = decisionPath(x, s); return to.path.every((label, k) => path[k] === label); });
    if (a) helpOn(el, actionHelp(a, s, p));
  });
  const undoBtn = document.getElementById('undo');
  if (undoBtn) {
    const help = actionHelp({ type: 'undo' }, s, p)!;
    const { what } = undoWords(game);
    helpOn(undoBtn, openList ? { ...help, lines: ['Goes back from the open list. Nothing in it has been done yet.', ...help.lines] } : what ? { ...help, lines: [`Takes back: ${what}.`, ...help.lines] } : help);
  }
  // G33: defending an enemy, or accepting its attack, may settle the last one, which ends the block phase.
  app().querySelectorAll<HTMLElement>('[data-defend]').forEach((el) => (el.onclick = () => { act(legal[Number(el.dataset.act)], settleFight); }));
  // An enemy's choice on the combat screen (Sam, 2026-12-08): a defeat, or passing the last one over; then the phase
  // ends by itself if nothing is left to deal with.
  app().querySelectorAll<HTMLElement>('[data-rowact]').forEach((el) => (el.onclick = () => { act(legal[Number(el.dataset.act)], settleFight); }));
  // Passing an enemy over in this phase, or taking that back.
  app().querySelectorAll<HTMLElement>('[data-skip]').forEach((el) => (el.onclick = () => {
    if (!game) return;
    if (tutorial) return strayed();
    const passed = skippedIn(game.state);
    const i = Number(el.dataset.skip);
    if (passed.has(i)) passed.delete(i); else passed.add(i);
    render();
    settleFight();
  }));
  app().querySelectorAll<HTMLElement>('[data-accept]').forEach((el) => (el.onclick = () => {
    const i = Number(el.dataset.accept);
    const taken = acceptedIn(game!.state);
    const c = game!.state.combat!;
    const p = game!.state.players[c.playerId];
    if (taken.has(i)) taken.delete(i);
    // "Into your hand" gives it all to the hero; otherwise, where Units could take some of it, who takes it is asked.
    else if (el.dataset.tohand === undefined && freeUnits(game!.state, taken, i, []).length) {
      // Units could take some of it: ask who takes the damage (the hero, or Units first).
      sharing = { enemy: i, steps: [] };
      confirming = null;
      render();
      return;
    } else if (tutorial) { lessonBlow(null); return;
    } else {
      // Losing the hand to Paralyze or a knockout asks once more.
      const ko = knocksOut(game!.state, i, taken);
      const costly = enemyAbilities(c.enemies[i]).includes('paralyze') || ko;
      if (costly && confirming !== i) { confirming = i; render(); return; }
      taken.set(i, []);
    }
    confirming = null;
    render();
    settleFight();
  }));
  // Who takes an accepted attack: a Unit (then perhaps more), or the hero for whatever is left.
  const takeTo = (kind: string | null): void => {
    if (!sharing || !game) return;
    if (tutorial) { lessonBlow(kind); return; }
    const s = game.state;
    const taken = acceptedIn(s);
    const steps = kind ? [...sharing.steps, kind] : sharing.steps;
    const r = kind ? shareOut(s, taken, sharing.enemy, steps, false) : null;
    if (kind && r && r.left > 0 && freeUnits(s, taken, sharing.enemy, steps).length) { sharing = { enemy: sharing.enemy, steps }; render(); return; }
    taken.set(sharing.enemy, steps);
    sharing = null;
    render();
    settleFight();
  };
  app().querySelectorAll<HTMLElement>('[data-take-to]').forEach((el) => (el.onclick = () => takeTo(el.dataset.takeTo || null)));
  // A Unit that resists the attack, offered on the enemy itself (Sam, 2026-12-07): the same as taking the attack and
  // naming that Unit, in one click. If damage is left and another Unit could take it, the choice goes on from there.
  app().querySelectorAll<HTMLElement>('[data-take-unit]').forEach((el) => (el.onclick = () => {
    sharing = { enemy: Number(el.dataset.takeUnit), steps: [] };
    confirming = null;
    takeTo(el.dataset.kind!);
  }));
  app().querySelectorAll<HTMLElement>('[data-take-cancel]').forEach((el) => (el.onclick = () => { sharing = null; render(); }));
  // Buttons that sit on a card act for themselves; the click is not also a click on the card.
  app().querySelectorAll<HTMLElement>('.hand [data-act]').forEach((el) => (el.onclick = (e) => {
    e.stopPropagation();
    // (The cards close up over a healed Wound: the second click of a double click would spend the next point, or play the
    // card that slid under the pointer.)
    if (el.matches('[data-handheal]')) handMoved = Date.now();
    act(legal[Number(el.dataset.act)]);
  }));
  app().querySelectorAll<HTMLElement>('.hand [data-sidemenu]').forEach((el) => (el.onclick = (e) => { if (!(e.target as HTMLElement).closest('button')) e.stopPropagation(); }));
  app().querySelectorAll<HTMLElement>('[data-levelskill]').forEach((el) => (el.onclick = () => { levelSkill = el.dataset.levelskill!; render(null); }));
  app().querySelectorAll<HTMLElement>('[data-levelback]').forEach((el) => (el.onclick = () => { levelSkill = null; render(null); }));
  app().querySelectorAll<HTMLElement>('[data-rewardunit]').forEach((el) => (el.onclick = () => { rewardUnit = Number(el.dataset.rewardunit); hideTips(); render(null); }));
  app().querySelectorAll<HTMLElement>('[data-rewardunitback]').forEach((el) => (el.onclick = () => { rewardUnit = null; render(null); }));
  app().querySelectorAll<HTMLElement>('[data-rewardhide]').forEach((el) => (el.onclick = () => { rewardHidden = choiceKey; render(null); }));
  app().querySelectorAll<HTMLElement>('[data-rewardshow]').forEach((el) => (el.onclick = () => { rewardHidden = null; render(null); }));
  app().querySelectorAll<HTMLElement>('[data-rewardundo]').forEach((el) => (el.onclick = () => document.getElementById('undo')?.click()));
  const fightOk = app().querySelector<HTMLElement>('[data-fightok]');
  if (fightOk) { fightOk.onclick = confirmFight; fightOk.focus?.({ preventScroll: true }); }
  document.body.classList.toggle('rewardopen', (choosing && !popHidden) || !!fight);
  document.body.classList.toggle('still', !animationsOn());
  app().querySelectorAll<HTMLElement>('[data-prepview]').forEach((el) => (el.onclick = () => { preparing = true; render(null); }));
  app().querySelectorAll<HTMLElement>('[data-prep-close]').forEach((el) => (el.onclick = () => { preparing = false; render(null); }));
  app().querySelectorAll<HTMLElement>('[data-leaveanyway]').forEach((el) => (el.onclick = () => { if (leaving) perform(leaving.a); }));
  app().querySelectorAll<HTMLElement>('[data-keepplaying]').forEach((el) => (el.onclick = () => { leaving = null; hideTips(); render(null); }));
  app().querySelectorAll<HTMLElement>('[data-woundnoteok]').forEach((el) => (el.onclick = () => { woundNotes = woundNotes.filter((x) => x.pid !== shown?.id); hideTips(); render(null); }));
  app().querySelectorAll<HTMLElement>('[data-lockgo]').forEach((el) => (el.onclick = () => { const w = warned; warned = null; hideTips(); if (w && game?.state === w.at) w.go(); else render(null); }));
  app().querySelectorAll<HTMLElement>('[data-lockback]').forEach((el) => { el.onclick = () => { warned = null; hideTips(); render(null); }; el.focus?.({ preventScroll: true }); });
  app().querySelectorAll<HTMLInputElement>('[data-lockoff]').forEach((el) => (el.onchange = () => setLockWarnings(!el.checked)));
  const lockSwitch = document.getElementById('lockwarn');
  if (lockSwitch) lockSwitch.onclick = () => { setLockWarnings(!lockWarnings()); hideTips(); render(replay ? null : 350); document.getElementById('lockwarn')?.focus({ preventScroll: true }); };
  app().querySelectorAll<HTMLElement>('[data-closechoices]').forEach((el) => (el.onclick = () => { dropChoice(); render(null); }));
  wireRewind();
  wirePanel(panel?.view ?? null);
  // Panels fold away and open at a click on their heading; nothing else on screen changes.
  // One hero in the Heroes panel folds or opens by itself (G39).
  app().querySelectorAll<HTMLElement>('[data-pfold]').forEach((el) => (el.onclick = (e) => {
    e.stopPropagation();
    const id = `hero-${el.dataset.pfold}`;
    if (folds().has(id)) folds().delete(id); else folds().add(id);
    keepFolds();
    render();
  }));
  app().querySelectorAll<HTMLElement>('.foldhead').forEach((el) => (el.onclick = () => {
    const panel = el.parentElement!;
    const id = panel.dataset.fold!;
    if (folds().has(id)) folds().delete(id); else folds().add(id);
    panel.classList.toggle('closed', folds().has(id));
    keepFolds();
  }));
  // A click on half a card: play it if that settles everything, or carry on with what is left to decide.
  app().querySelectorAll<HTMLElement>('.hand [data-zone], .paypop [data-zone]').forEach((el) => (el.onclick = (e) => {
    e.stopPropagation();
    const z = zones[Number(el.dataset.zone)];
    // A half that cannot be played now says so where it is pointed at; clicking it does nothing.
    if (!z || !z.acts.length) return;
    // A half that is paid for asks how to pay first (G61): a Strong half, and a Spell's either half.
    if (el.dataset.asks !== undefined) {
      const i = Number(el.dataset.asks);
      payMenu = payMenu === i && payMode === z.mode ? null : i;
      payMode = z.mode;
      sideMenu = null;
      selectedCard = null;
      picks = null;
      return render();
    }
    if (isFlight(z.acts) || isFreeRecruit(z.acts)) { payMenu = null; return openOnMap(z.acts); }
    // Played at once only where there is nothing to choose: a card with other options, closed for now, shows them.
    const path = openingPath(z.acts, s);
    if (!path) return act(z.acts[0]);
    payMenu = null;
    dropChoice();
    selectedCard = z.card;
    selectedPart = z.mode;
    sideMenu = null;
    picks = path.length ? { scope: `card-${z.card}`, path } : null;
    listOpened = Date.now();
    render();
  }));
  // The pay pop-up stands just above its card, centred on it where the tray allows.
  const pop = app().querySelector<HTMLElement>('.tray .paypop');
  const popCard = pop ? app().querySelector<HTMLElement>(`.tray .hand .card[data-card="${pop.dataset.paypop}"]`) : null;
  if (pop && popCard) {
    const tray = pop.offsetParent as HTMLElement | null ?? pop.parentElement!;
    const tr = tray.getBoundingClientRect();
    const cr = popCard.getBoundingClientRect();
    const w = pop.offsetWidth;
    pop.style.left = `${Math.max(6, Math.min(tr.width - w - 6, cr.left - tr.left + cr.width / 2 - w / 2))}px`;
    pop.style.bottom = `${Math.max(6, tr.bottom - cr.top + 8)}px`;
    pop.style.setProperty('--arrow', `${Math.max(14, Math.min(w - 14, cr.left + cr.width / 2 - (tr.left + parseFloat(pop.style.left))))}px`);
  }
  // The Sideways tab opens a short menu on the card: what to turn it for, and nothing else.
  app().querySelectorAll<HTMLElement>('.hand [data-side]').forEach((el) => (el.onclick = (e) => { e.stopPropagation(); const i = Number(el.dataset.side); sideMenu = sideMenu === i ? null : i; payMenu = null; selectedCard = null; picks = null; render(); }));
  // A card's words that would run past their box are set a little tighter, so none is cut short (G58).
  app().querySelectorAll<HTMLElement>('.hand .card .fx').forEach((fx) => { if (fx.scrollHeight > fx.clientHeight + 1) fx.classList.add('snug'); });
  // What each card of a panel brings is never below its edge: where the map is low, it stands beside the card.
  app().querySelectorAll<HTMLElement>('.cardpanel.at-map .psteps').forEach((el) => { if (el.querySelector('.optcap') && el.scrollHeight > el.clientHeight + 1) el.classList.add('tight'); });
  // The halves meet at the line drawn across the card between its two effects (G50): measured from the card itself,
  // through every box the line sits in (the effects' parchment box, since G2), in the card's own pixels, so the hand's
  // size, the text size and the lift on pointing change nothing.
  app().querySelectorAll<HTMLElement>('.hand .card.halves').forEach((card) => {
    const at = splitAt(card);
    if (at !== null) card.style.setProperty('--split', `${at}px`);
  });
  // Cards keep one size; effects that do not fit end in "…", and the whole text opens over the card on pointing (G80).
  cutCards(app());
  settleBars(app());
  wireCutCards(app());
  app().querySelectorAll<HTMLElement>('.hand .card.halves.textcut').forEach((card) => {
    const at = splitAt(card);
    if (at !== null) card.style.setProperty('--split', `${at}px`);
  });
  wireSkillTiles(app());
  // G119: every scrolled part goes back to where it was before this redraw.
  restoreScroll(scrolledTo);
  app().querySelectorAll<HTMLElement>('[data-pick]').forEach((el) => (el.onclick = () => {
    const to = pickTargets[Number(el.dataset.pick)];
    picks = to && to.path.length ? to : null;
    stepTaken = Date.now();
    render();
  }));
  app().querySelectorAll<HTMLElement>('[data-tick]').forEach((el) => (el.onclick = () => {
    const family = el.closest<HTMLElement>('.pickset')!.dataset.family as Family;
    const item = family === 'challenge' ? el.dataset.tick! : Number(el.dataset.tick);
    if (ticks && ticks.family !== family) ticks = null;
    const chosen = ticks?.family === family ? ticks.chosen : [];
    ticks = { family, chosen: chosen.includes(item) ? chosen.filter((x) => x !== item) : [...chosen, item] };
    render();
  }));
  // A click on a space lists what is on it. Where a click means "move here", the right button (or the panel's own
  // Move button) does the listing instead. A click that ends a drag of the map is neither.
  const look = (k: string | null) => { inspect = k; asking = null; render(replay ? null : 350); };
  app().querySelectorAll<SVGElement>('#map [data-hex]').forEach((el) => {
    el.onclick = () => { if (!dragged) look(inspect === el.dataset.hex ? null : el.dataset.hex!); };
    el.oncontextmenu = (e) => { e.preventDefault(); look(el.dataset.hex!); };
  });
  // (The heading it stands in folds the small log away on a click.)
  app().querySelectorAll<HTMLElement>('[data-logopen]').forEach((el) => (el.onclick = (e) => { e.stopPropagation(); hideTips(); openWholeLog(wholeLog, logOf()); }));
  // A space named in the log: shown on the map, by a click or from the keyboard, which stays on that link.
  app().querySelectorAll<HTMLElement>('.log [data-place]').forEach((el, i) => {
    const go = () => { showPlace(el.dataset.place!, s); app().querySelectorAll<HTMLElement>('.log [data-place]')[i]?.focus({ preventScroll: true }); };
    el.onclick = go;
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
  // The piles of cards: a button opens one over the map, the same button or the cross puts it away.
  app().querySelectorAll<HTMLElement>('[data-pile]').forEach((el) => (el.onclick = () => {
    const kind = el.dataset.pile as Pile;
    const who = el.dataset.pilehero === undefined ? null : Number(el.dataset.pilehero);
    pile = pile === kind && pileHero === who && !el.closest('.piletabs') ? null : kind;
    pileHero = pile ? who : null;
    render(replay ? null : 350);
  }));
  app().querySelectorAll<HTMLElement>('[data-pile-close]').forEach((el) => (el.onclick = () => { pile = null; pileHero = null; render(replay ? null : 350); }));
  // The hand panel's tabs, and the hero buttons that open another hero's Skills or Units there (G67).
  app().querySelectorAll<HTMLElement>('[data-handfold]').forEach((el) => (el.onclick = () => {
    foldHand(!handShut);
    hideTips();
    render(350);
    // From the keyboard, the same button stays in hand.
    app().querySelector<HTMLElement>('[data-handfold]')?.focus({ preventScroll: true });
  }));
  app().querySelectorAll<HTMLElement>('[data-handtab]').forEach((el) => (el.onclick = () => {
    if (handShut) foldHand(false);
    handTab = el.dataset.handtab as typeof handTab;
    if (handTab === 'hand') tabHero = null;
    else if (el.dataset.hero !== undefined) tabHero = Number(el.dataset.hero);
    tabOpen = null;
    render(replay ? null : 350);
  }));
  app().querySelectorAll<HTMLElement>('[data-herotab]').forEach((el) => (el.onclick = (e) => {
    e.stopPropagation();
    const who = Number(el.dataset.hero);
    const kind = el.dataset.herotab as 'skills' | 'units';
    const mine = document.querySelector<HTMLElement>('.hand[data-handof]')?.dataset.handof;
    // A second click on the button that opened it goes back to the hand.
    if (handShut) foldHand(false);
    if (handTab === kind && tabFor === who) { handTab = 'hand'; tabHero = null; } else { handTab = kind; tabHero = mine !== undefined && Number(mine) === who ? null : who; }
    tabOpen = null;
    render(replay ? null : 350);
  }));
  app().querySelectorAll<HTMLElement>('[data-tabhome]').forEach((el) => (el.onclick = () => { handTab = 'hand'; tabHero = null; tabOpen = null; render(replay ? null : 350); }));
  app().querySelectorAll<HTMLElement>('[data-unitheal]').forEach((el) => (el.onclick = (e) => { e.stopPropagation(); act(legal[Number(el.dataset.act)]); }));
  app().querySelectorAll<HTMLElement>('[data-tabuse]').forEach((el) => (el.onclick = () => {
    const key = el.dataset.tabuse!;
    const again = tabOpen === key;
    dropChoice();
    tabOpen = again ? null : key;
    // A Skill or Unit with a single use is used at once; one whose other uses are closed for now shows them.
    const acts = tabActs(key);
    if (tabOpen && acts.length) {
      if (isFlight(acts)) return openOnMap(acts);
      const path = openingPath(acts, game!.state);
      if (!path) { tabOpen = null; return act(acts[0]); }
      if (path.length) picks = { scope: key, path };
      listOpened = Date.now();
    }
    render();
  }));
  // G93: a ready Skill's chip uses it, or opens its choices in the Skills; "Not now" quiets them until the next phase.
  app().querySelectorAll<HTMLElement>('[data-readyskill]').forEach((el) => (el.onclick = () => {
    const r = ready.find((x) => x.id === el.dataset.readyskill);
    if (!r) return;
    if (isFlight(r.acts)) return openOnMap(r.acts);
    const path = openingPath(r.acts, game!.state);
    if (!path) return act(r.acts[0]);
    dropChoice();
    if (handShut) foldHand(false);
    handTab = 'skills';
    tabHero = null;
    tabOpen = `skill-${r.id}`;
    picks = path.length ? { scope: tabOpen, path } : null;
    listOpened = Date.now();
    render();
  }));
  // G101: the combat screen can be hidden to see the map, and brought back with nothing in the fight changed.
  app().querySelectorAll<HTMLElement>('[data-combathide]').forEach((el) => (el.onclick = () => { if (game) { combatHidden = fightId(game.state); render(replay ? null : 350); } }));
  app().querySelectorAll<HTMLElement>('[data-combatshow]').forEach((el) => (el.onclick = () => { combatHidden = ''; render(replay ? null : 350); }));
  app().querySelectorAll<HTMLElement>('[data-readyquiet]').forEach((el) => (el.onclick = () => { if (game) { readyQuiet = readyKey(game.state, game.state.players[currentPlayerId(game.state)!]); render(); } }));
  // ... and the buttons that end the phase or the turn say which ready Skills would go unused, without stopping them.
  if (readyOn) {
    const names = ready.map((r) => r.name).join(', ');
    app().querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      const a = legal[Number(el.dataset.act)];
      if (a && (a.type === 'endPhase' || a.type === 'endTurn')) el.insertAdjacentHTML('beforeend', `<small class="skillnote">${esc(names)} not used ${s.combat ? 'this phase' : 'this turn'}</small>`);
    });
  }
  // Ending the turn says what else it would bring: the way back from a lake, or a card to give up (rules 8).
  if (human && !replay) {
    const back = withdrawal(s, p);
    const owed = owesCard(s, p);
    if (back || owed) app().querySelectorAll<HTMLElement>('[data-act]').forEach((el) => {
      if (legal[Number(el.dataset.act)]?.type !== 'endTurn') return;
      if (back) el.insertAdjacentHTML('beforeend', `<small class="skillnote" data-withdraw>${passingThrough(s, p) ? 'You cannot stay here' : 'Nobody can stop here'}: back to safe ground, ${wounds(back)}</small>`);
      if (owed) el.insertAdjacentHTML('beforeend', '<small class="skillnote" data-owes>No card used this turn: you will discard one</small>');
    });
  }
  // The locals' options (G72): Recruit opens the Units this place recruits; others with several choices open them.
  app().querySelectorAll<HTMLElement>('[data-siteopt]').forEach((el) => (el.onclick = () => {
    const key = el.dataset.siteopt!;
    picks = null;
    if (key === 'recruit') { recruiting = recruiting ? null : { step: 'pick' }; buying = null; siteOpen = null; }
    else if (key === 'advanced' || key === 'spell') { buying = buying === key ? null : key; recruiting = null; siteOpen = null; }
    else siteOpen = siteOpen === key ? null : key;
    render(replay ? null : 350);
    // The choices open under the option, in a panel that may scroll: bring them into view.
    document.querySelector<HTMLElement>('.sitebox > .choices')?.scrollIntoView?.({ block: 'nearest' });
  }));
  app().querySelectorAll<HTMLElement>('[data-siteclose]').forEach((el) => (el.onclick = () => { siteOpen = null; picks = null; render(); }));
  app().querySelectorAll<HTMLElement>('[data-recruitpick]').forEach((el) => (el.onclick = () => { recruiting = { step: 'disband', index: Number(el.dataset.recruitpick) }; render(replay ? null : 350); }));
  app().querySelectorAll<HTMLElement>('[data-recruitback]').forEach((el) => (el.onclick = () => { recruiting = { step: 'pick' }; render(replay ? null : 350); }));
  app().querySelectorAll<HTMLElement>('[data-recruit-close]').forEach((el) => (el.onclick = () => { recruiting = null; render(replay ? null : 350); }));
  app().querySelectorAll<HTMLElement>('[data-buy-close]').forEach((el) => (el.onclick = () => { buying = null; render(replay ? null : 350); }));
  app().querySelectorAll<HTMLElement>('[data-learnopen]').forEach((el) => (el.onclick = () => { learningOpen = !learningOpen; buying = null; recruiting = null; render(replay ? null : 350); }));
  app().querySelectorAll<HTMLElement>('[data-learn-close]').forEach((el) => (el.onclick = () => { learningOpen = false; render(replay ? null : 350); }));
  const closer = app().querySelector<HTMLElement>('[data-inspect-close]');
  if (closer) closer.onclick = () => look(null);
  const mover = app().querySelector<HTMLElement>('[data-movehere]');
  if (mover) mover.onclick = () => { const near = legal.find((a) => a.type === 'move' && `${a.q},${a.r}` === inspect); if (near) act(near); else if (inspect) walkTo(inspect); };
  app().querySelectorAll<SVGElement>('[data-move]').forEach((el) => (el.onclick = () => { if (dragged) return; if (aiming) flyTo(el.dataset.move!); else act(legal.find((a) => a.type === 'move' && `${a.q},${a.r}` === el.dataset.move)!); }));
  app().querySelectorAll<SVGElement>('[data-walk]').forEach((el) => (el.onclick = () => { if (!dragged) walkTo(el.dataset.walk!); }));
  // G133: a rampaging enemy beside the hero is challenged by clicking it; one confirm, as the choice cannot be a slip.
  app().querySelectorAll<SVGElement>('#map [data-challenge]').forEach((el) => (el.onclick = () => { if (dragged) return; daring = el.dataset.challenge!; hideTips(); render(null); }));
  app().querySelectorAll<HTMLElement>('[data-dare-go]').forEach((el) => (el.onclick = () => { const a = legal.find((x) => x.type === 'challenge' && x.targets.length === 1 && x.targets[0] === daring); if (a && tutorial && !lessonWants(a)) return strayed(); daring = null; if (a) act(a, undefined, true); else render(null); }));
  app().querySelectorAll<HTMLElement>('[data-dare-no]').forEach((el) => (el.onclick = () => { daring = null; render(null); }));
  // Pointing at a space where a fight would start picks out the enemies that would be provoked.
  app().querySelectorAll<SVGElement>('#map [data-fight]').forEach((el) => {
    // ...and the arrows from this space to them stand out from the rest.
    const foes = () => [
      ...(el.dataset.fight ?? '').split(' ').filter(Boolean).flatMap((k) => [...app().querySelectorAll(`#map [data-tokhex="${k}"], #map [data-aimring="${k}"]`)]),
      ...app().querySelectorAll(`#map .aim[data-aim="${el.dataset.hex}"]`),
    ];
    el.onpointerenter = () => foes().forEach((f) => f.classList.add(f.matches('.aim, .aimring') ? 'on' : 'threat'));
    el.onpointerleave = () => foes().forEach((f) => f.classList.remove('threat', 'on'));
  });
  // An unexplored tile next to the hero, clicked: its pop-up opens (or closes, clicked again). Any other only closes it.
  if (human && !replay) app().querySelectorAll<SVGElement>('#map [data-tile]').forEach((el) => (el.onclick = () => {
    if (dragged) return;
    const to = el.dataset.beside !== undefined && asking !== el.dataset.tile ? el.dataset.tile! : null;
    if (to === null && asking === null) return;
    asking = to;
    hideTips();
    render(null);
  }));
  app().querySelectorAll<HTMLElement>('[data-explore-go]').forEach((el) => (el.onclick = () => { const a = legal.find((x) => x.type === 'explore' && `${x.i},${x.j}` === asking); if (a) act(a, undefined, true); }));
  app().querySelectorAll<HTMLElement>('[data-explore-no]').forEach((el) => (el.onclick = () => { asking = null; render(null); }));
  app().querySelectorAll<HTMLElement>('[data-replay]').forEach((el) => (el.onclick = () => startReplay(Number(el.dataset.replay))));
  app().querySelectorAll<HTMLElement>('[data-rp]').forEach((el) => (el.onclick = () => replayControl(el.dataset.rp!)));
  document.getElementById('anim')!.onclick = () => { setAnimations(!animationsOn()); render(replay ? null : 350); };
  document.getElementById('reload')!.onclick = () => { void reloadPage(); };
  const menu = document.getElementById('menu');
  if (menu) menu.onclick = () => { keepGame(); void saves.flush(); if (aiTimer) clearTimeout(aiTimer); if (replayTimer) clearTimeout(replayTimer); replay = null; tutorial = null; game = null; keepLesson(); render(); };
  wireVisuals();
  wireMap();
  if (step) wireCoach();
  const undo = document.getElementById('undo');
  if (online) wireOnline();
  const gameButton = document.getElementById('gamemenu');
  if (gameButton) gameButton.onclick = () => { gameMenu = gameMenu === online!.info.id ? null : online!.info.id; hideTips(); render(null); };
  placeGameMenu();
  if (undo) undo.onclick = () => {
    // A list only opened is not a move: it closes a step on this screen alone, and nothing goes into the record.
    if (openList) {
      picks = openList.picks;
      return render();
    }
    const before = game!.state;
    const actor = currentPlayerId(before);
    const snap = capture();
    // In the lesson a move is taken back with all that came after it, or its steps would be out of order.
    const plan = game!.undoPlan();
    const from = tutorial && plan.ok && plan.index < game!.moves.length - 1 ? game!.moves[plan.index].before : null;
    const moves = [...game!.moves];
    // (In the lesson nothing that came after the move taken back is played again.)
    const lessonUnsaid = (): void => {
      const k = moves.findIndex((m) => m.before === game!.state);
      if (k < 0) return;
      unsay(moves.slice(k), []);
      const at = recording ? (recording.start === game!.state ? 0 : recording.steps.findIndex((x) => x.state === game!.state) + 1) : 0;
      if (recording && (at || recording.start === game!.state)) { recording.steps.length = at; reopened(recording); }
      // (A move made before a reload: the turn's record began after it.)
      else recording = null;
    };
    if (from) {
      game = new Game(from);
      lessonBack();
      lessonUnsaid();
      noHold();
      selectedCard = null;
      return render();
    }
    const entry = game!.undoEntry();
    if (!entry) return;
    const taken = game!.undo();
    if (tutorial) lessonBack();
    online?.local(entry);
    // The step that was taken back is no longer part of the turn; it is played backwards.
    if (tutorial) lessonUnsaid();
    else { retrace(game!, taken); unsay(moves.slice(taken.index), game!.moves.slice(taken.index)); }
    woundNotes = woundNotes.filter((x) => x.pid !== actor);
    noHold();
    const undone = taken.action;
    selectedCard = null;
    render();
    // Things go back where they came from: a card to the hand, the hero to the space they left.
    if (actor !== null) play(snap, { prev: before, next: game!.state, action: undone ?? { type: 'endPhase' }, actor, colors: heroColors(game!.state.players), undo: true });
  };
}

/**
 * Walk to a space more than one step away: each step is a move of its own, taken as the last one's stride ends.
 * The walk stops if anything else happens to the game in between.
 */
function walkTo(k: string): void {
  if (!game || replay) return;
  const steps = [...(reachable(game.state).get(k)?.path ?? [])];
  if (tutorial && steps.length > 1) return strayed();
  if (!steps.length) return;
  const stride = (): void => {
    const next = steps.shift();
    if (!next || !game || replay) return;
    const ms = perform(next);
    const reached = game.state;
    if (steps.length) setTimeout(() => { if (game?.state === reached && !replay) stride(); }, Math.max(240, Math.round(ms * 0.82)));
  };
  if (!warnFirst(steps, stride)) stride();
}

/**
 * What these actions, one after another, would do that cannot be taken back: null where there is nothing of the kind, or
 * only the end of the turn, which every turn has. `row`: made in an enemy's row of a fight, where the phase ends by
 * itself once nothing is left to deal with (settleFight).
 */
function noWayBack(s: GameState, acts: Action[], row = false): string[] | null {
  const brings: string[] = [];
  let fixed = false;
  let t = s;
  const pid = currentPlayerId(s);
  const take = (a: Action): void => {
    const r = applyAction(t, a, true);
    const ends = a.type === 'finishTurn' || a.type === 'forfeit' || (a.type === 'endTurn' && (!r.state.endOfTurn || !!r.state.endOfTurn.owed || currentPlayerId(r.state) !== pid));
    if (r.irreversible && !r.known && !ends) { fixed = true; brings.push(...comes(t, a, r.state)); }
    t = r.state;
  };
  try {
    acts.forEach(take);
    const c = t.combat;
    if (row && !tutorial && c && (c.phase === 'ranged' || c.phase === 'attack') && fightKey(t) === fightKey(s) && !unsettledIn(t).length) {
      const end = legalActions(t).find((a) => a.type === 'endPhase');
      if (end) take(end);
    }
  } catch { return null; }
  return fixed ? brings : null;
}
/** What a click would do, said as the panel says it. */
function clicked(a: Action, s: GameState, name: string): string {
  return 'ops' in a ? `${name || cap(decisionPath(a, s)[0])}: ${sayAll(decisionPath(a, s).slice(1))}` : deed(describeFor(a, s));
}
/**
 * Warn before these actions, if one of them cannot be taken back and the player wants to be told, or if they cost the
 * hero a Wound; `go` is what the click was for. `told`: the Wound has been said where it was clicked.
 */
function warnFirst(acts: Action[], go: () => void, row = false, told = false): boolean {
  if (!game || replay || fightDue()) return false;
  // (What the lesson does not ask for is not played there anyway.)
  if (tutorial && !lessonWants(acts[0])) return false;
  const s = game.state;
  const brings = lockWarnings() ? noWayBack(s, acts, row) : null;
  const last = acts[acts.length - 1];
  const name = playName(acts[0], s);
  // A Wound it would cost is said too, whatever the player wants to be told of Undo (Sam, 2026-12-30).
  const hurt = woundWarning(s, acts, name);
  if (!brings && (!hurt || told)) return false;
  warned = { at: s, what: clicked(acts.length > 1 && last.type === 'move' ? last : acts[0], s, name), brings, go, wounds: hurt, safer: hurt ? safer(acts[0], game.legal(), s) : [], icon: iconSvg('wound', 34) };
  listOpened = Date.now();
  hideTips();
  render(null);
  return true;
}

/** What each crystal roll gave, in words (G104): "Gold (choose a crystal colour), Black (+1 Fame instead of a crystal)". */
export function rollWords(rolls: string[]): string {
  return rolls.map((r) => (r === 'gold' ? 'Gold (choose a crystal colour)' : r === 'black' ? 'Black (+1 Fame instead of a crystal)' : `${cap(r)} (a ${r} crystal)`)).join(', ');
}

/** Mana Search: what each die re-rolled showed before and shows now, for the log and the screen. */
function searchWords(a: Action, before: GameState, after: GameState): string | null {
  if (a.type !== 'manaSearch') return null;
  return a.dice.map((i) => `${before.source[i].color} → ${after.source[i].color}`).join(', ');
}

/** Take an action in the game and show it. `heard` marks one that came from another player's page. Returns how long its motion lasts. */
function perform(a: Action, heard = false): number {
  if (!game || replay) return 0;
  const before = game.state;
  const pid = currentPlayerId(before)!;
  if (online && !heard && (control(pid) === 'remote' || !online.mayAct())) return 0;
  // A fight's summary is read before anything else is done.
  if (!heard && fightDue()) { noHold(); render(); return 0; }
  // In the tutorial any other choice is a real one, to be seen and read; the lesson goes on with its own.
  if (tutorial) {
    if (!lessonWants(a)) { strayed(); return 0; }
    lessonAt.set(before, tutorial.i);
    sharing = null;
  }
  const text = describeFor(a, before);
  const cardId = 'handIndex' in a ? before.players[pid].hand[a.handIndex] : undefined;
  const fromHand = handOf === pid;
  const snap = capture();
  game.act(a);
  // (A card played for the Move that was wanting leaves an unexplored tile's pop-up open.)
  if (!('ops' in a)) asking = null;
  dropChoice();
  ticks = null;
  sideMenu = null;
  payMenu = null;
  recruiting = null;
  buying = null;
  learningOpen = false;
  siteOpen = null;
  if (!heard) online?.local(a);
  const after = game.state;
  say(before, a, after);
  tellWounds(before, a, after);
  // G104: a reward that rolled for crystals says what each die showed and what it gave, in the log and on screen.
  const rolled = after.players[pid].crystalRolls;
  if (rolled && rolled.seq !== before.players[pid].crystalRolls?.seq) {
    if (!fightDue()) announce(`Crystal rolls: ${rollWords(rolled.rolls)}`, 5200);
  }
  const back = a.type === 'endTurn' ? withdrawal(before, before.players[pid]) : 0;
  if (back && control(pid) === 'local') announce(withdrawalWords(back), 5200);
  // Its pop-up opens once the last blow has been seen to land.
  const over = !!fightEnded(before, after) && fightDue();
  if (over && canAnimate()) fightAfter(8000);
  // Mana Search says what each re-rolled die became, so a die that lands on its old colour is not taken for untouched.
  const searched = searchWords(a, before, after);
  if (searched) announce(`Mana Search rolled ${searched}`, 5200);
  // Whether the move just made revealed something (or passed play).
  ais[pid]?.observe(game.lastFixed || a.type === 'endTurn');
  remember(before, a, after, pid, text, cardId);
  if (tutorial) {
    // The step is done. Some steps then arrange the game for the next one.
    // (Where one click brings two actions, the second follows at once: lessonRest.)
    const more = TUTORIAL[tutorial.i].then;
    if (!more || more(a, before)) {
      arrangeLesson();
      tutorial.i = Math.min(tutorial.i + 1, TUTORIAL.length - 1);
    }
  }
  caption = { pid, text };
  selectedCard = null;
  render(null);
  const ms = play(snap, { prev: before, next: game.state, action: a, actor: pid, cardId, fromHand, colors: heroColors(game!.state.players), ownTurn: (b: number) => control(b) === 'local' && !tutorial, fast: control(pid) === 'ai' });
  if (over && fightHold) fightAfter(ms);
  // The next hero waits for the motion to finish; planning a turn would otherwise freeze it half way.
  scheduleAi(Math.max(350, ms));
  return ms;
}

/** Tell this screen's heroes of the Wounds an action gave them, and of a rival's Skill or Spell that will give more. */
function tellWounds(before: GameState, a: Action, after: GameState): void {
  const by = currentPlayerId(before);
  woundNotes = woundNotes.filter((x) => x.pid !== by && after.round === before.round);
  const local = (pid: number): boolean => control(pid) === 'local';
  for (const w of woundNews(before, a, after, playName(a, before), true)) if (local(w.pid)) woundNotes.push({ pid: w.pid, title: `You took ${woundCount(w.n)}`, lines: w.why });
  // (Healing that waits to be spent, as a Unit is wounded too, is easily taken for none.)
  if (by !== null && local(by) && 'ops' in a && a.ops.some((o) => o.op === 'heal')) {
    const p = after.players[by];
    if (p.healPoints > before.players[by].healPoints && p.hand.includes('wound')) {
      const least = p.units.filter((u) => u.wounds > 0).map((u) => UNIT[u.id]).sort((x, y) => x.level - y.level)[0];
      const unit = !least ? '' : least.level <= p.healPoints ? ', or Heal on the Unit, in the Units tab' : `, or gather more Healing for ${least.name}, which takes ${least.level}`;
      woundNotes.push({ pid: by, title: `Healing ${p.healPoints} is waiting for you`, lines: [`No Wound has been healed yet, because you also have a wounded Unit, and the choice is yours: click a Wound in your hand to heal it${unit}`, 'What is left is lost when your turn ends'] });
    }
  }
  for (const p of after.players) if (p.id !== by && local(p.id)) for (const r of newRules(before, after, p)) woundNotes.push({ pid: p.id, title: `${r.name} is in force`, lines: [r.about] });
}
/** Those of the hero whose hand is on screen, over the map. */
function woundNotesHtml(who: Player | null): string {
  const mine = woundNotes.filter((x) => x.pid === who?.id);
  if (!mine.length || replay) return '';
  return `<div class="woundnotes" role="status" data-key="woundnotes">${mine.map((x) => `<div class="woundnote" data-woundnote>${iconSvg(x.title.startsWith('Healing') ? 'heal' : 'wound', 30)}<div><b>${esc(x.title)}</b>${x.lines.map((l) => `<p>${explained(cap(l))}</p>`).join('')}</div></div>`).join('')}<button data-woundnoteok>OK</button></div>`;
}

/** Whether an action is the one the lesson asks for now, or the second that the same click brings. */
function lessonWants(a: Action): boolean {
  const { want, then } = TUTORIAL[tutorial!.i];
  const s = game!.state;
  return !!want?.(a, s) || (!!then?.(a, s) && lessonAt.get(game!.moves.at(-1)?.before as GameState) === tutorial!.i);
}

/** An attack is let through in the tutorial, onto the hero (null) or a Unit: where that is the lesson's choice, it lands. */
function lessonBlow(onto: string | null): void {
  const step = TUTORIAL[tutorial!.i];
  const a = step.want && step.blow && (onto ? onto.startsWith(step.blow) : step.blow === 'hero') && game!.legal().find((x) => step.want!(x, game!.state));
  // (Where who takes it was being asked, it still is.)
  if (!a && !document.querySelector('.takechoice')) sharing = null;
  if (!a) return strayed();
  sharing = null;
  perform(a);
  lessonRest();
}

/** The second action that a step's one click brings, as in any game (settleFight): a blow lands, a phase ends. */
function lessonRest(): void {
  const { want, then } = TUTORIAL[tutorial!.i];
  if (!then || !game || lessonAt.get(game.moves.at(-1)?.before as GameState) !== tutorial!.i) return;
  const a = game.legal().find((x) => then(x, game!.state) && !want!(x, game!.state));
  if (a) perform(a);
}

/** The step that each move of the lesson was made in, by the state it was made from: Undo goes back to it. */
const lessonAt = new WeakMap<GameState, number>();
/** After Undo in the tutorial: back to the step of the move taken back, with the whole of what its click did undone. */
function lessonBack(): void {
  const at = (): number | undefined => lessonAt.get(game!.moves.at(-1)?.before as GameState);
  const i = lessonAt.get(game!.state);
  if (i === undefined) return;
  while (at() === i && game!.canUndo()) game!.undo();
  tutorial!.i = i;
  sharing = null;
}

/** A choice that is real but not the lesson's was clicked: nothing is played, and the coach points back at its own. */
function strayed(): void {
  const panel = document.querySelector('.coach:not(.todopin)');
  const go = panel?.querySelector<HTMLElement>('.todo') ?? panel?.querySelector<HTMLElement>('[data-tut="next"]');
  if (!panel || !go) return;
  const asks = go.classList.contains('todo');
  if (!panel.querySelector('.stray')) {
    const say = document.createElement('small');
    say.className = 'stray';
    say.setAttribute('role', 'status');
    say.textContent = asks ? 'You could do that in a game of your own. This lesson goes on with:' : 'You can do that in a game of your own. Read on here with Next.';
    if (asks) go.querySelector('b')!.prepend(say); else go.parentElement!.before(say);
  }
  for (const el of [go, ...document.querySelectorAll<HTMLElement>('.todopin .todo')]) { el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); }
}

/** What the lesson's step just done sets up for the next one. */
function arrangeLesson(): void {
  const done = TUTORIAL[tutorial!.i];
  if (!done.after || !game) return;
  const arranged = structuredClone(game.state);
  done.after(arranged);
  game = new Game(arranged);
}

/** Keep the step as part of the acting player's turn, and file the turn once it is over. */
function remember(before: GameState, action: Action, after: GameState, pid: number, text: string, cardId?: string): void {
  // (Banners taken back between two Rounds are no part of a turn.)
  if (before.phase !== 'turns' || before.bannerQueue?.length) return;
  // What the others give up to a Mind Read is part of its caster's turn.
  if (before.mindRead) pid = before.mindRead.by;
  if (!recording || recording.pid !== pid) recording = { pid, round: before.round, start: before, steps: [], ended: false };
  recording.steps.push({ action, state: after, text, cardId });
  if (action.type === 'endTurn' || action.type === 'finishTurn') recording.ended = true;
  const over = !after.endOfTurn && !after.mindRead && (recording.ended || !!after.bannerQueue?.length || after.phase !== 'turns' || currentPlayerId(after) !== pid);
  if (over) {
    lastTurn[pid] = recording;
    recording = null;
  }
}

function aiStep(): void {
  if (!game || replay || game.state.phase === 'gameOver') return;
  const pid = currentPlayerId(game.state)!;
  if (control(pid) !== 'ai') return;
  perform((ais[pid] ??= new AiHero(aiOptions)).choose(game.state));
}

// ---------------------------------------------------------------- the tutorial

/** The coach's panel: what this step teaches, and either a Next button or the thing to do. */
/** Back only steps over explanations: what has been done, or set up for a step, stays. */
const canGoBack = (to: TutorialStep | undefined): boolean => !!to && !to.want && !to.confirm && !to.after;

/**
 * What the learner has to do right now, and where, when it is not the step's own click: the way to pay for the card just
 * played, or the way back to what the step needs after putting it out of sight. Null while the step itself says it.
 */
function detour(step: TutorialStep, s: GameState): { todo: string; at: string } | null {
  if (step.confirm && fightHold) return { todo: 'Watch the last blow land.', at: '.combatscreen:not(*)' };
  if (rewardHidden !== null && s.endOfTurn && step.want) return { todo: 'The choice is put away. Click the button at the bottom right to bring it back.', at: '[data-rewardshow]' };
  if (s.combat && combatHidden && combatHidden === fightId(s)) return { todo: 'The combat screen is put away. Click Combat: show, over the map, to go on.', at: '.combatshowbar' };
  if (!step.want) return null;
  if ((step.card || step.tab) && handShut) return { todo: 'Your hand is folded away. Click Open, below, to go on.', at: '[data-handfold]' };
  if (step.blow && sharing) return step.blow === 'hero'
    ? { todo: 'Click Your hero, in the box that opened.', at: '.takechoice [data-take-to=""]' }
    : { todo: `Now name the Unit: click ${UNIT[step.blow].name}.`, at: `.takechoice [data-take-to^="${step.blow}"]` };
  if (step.card && handTab !== 'hand') return { todo: 'Your cards are out of sight. Click Hand, above them, to go on.', at: '.handtabs [data-handtab="hand"]' };
  if (step.tab && step.tab !== 'hand' && !step.button && handTab !== step.tab) return { todo: `Click ${cap(step.tab)}, above your hand, to go on.`, at: `.handtabs [data-handtab="${step.tab}"]` };
  return null;
}

/**
 * What to click now for the step's own action, and the words for it where they are not the step's: of all that the
 * screen offers, whatever does the action, or opens the way to it. What has been opened on the way (how to pay, which
 * effect, the Units for hire) comes before what opened it.
 */
function lessonAim(step: TutorialStep, s: GameState): { at: Element[]; todo?: string } {
  const all = (at: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(at)];
  // (The warning stands over everything else.)
  if (warned) return { at: all('[data-lockgo]'), todo: 'It cannot be undone, so you are asked first. Click Do it anyway.' };
  const away = detour(step, s);
  if (away) return { at: all(away.at), todo: away.todo };
  if (step.confirm) return { at: all(step.spot!) };
  if (!step.want) return { at: all('[data-tut="next"]') };
  if (step.blow) return { at: all(step.blow === 'hero' ? '.cerow [data-tohand]' : `.cerow [data-take-unit][data-kind^="${step.blow}"]`) };
  const mine = (a: Action | undefined): boolean => !!a && step.want!(a, s);
  const zone = (el: HTMLElement): boolean => !!zones[Number(el.dataset.zone)]?.acts.some(mine);
  const does = (el: HTMLElement): boolean => mine(offered[Number(el.dataset.act)]);
  const leads = (el: HTMLElement): boolean => {
    const to = pickTargets[Number(el.dataset.pick)];
    const last = el.classList.contains('opt') ? 1 : 0;
    return !el.classList.contains('on') && !!to?.path.length && offered.some((a) => mine(a) && decisionPath(a, s).length + last > to.path.length && to.path.every((label, k) => decisionPath(a, s)[k] === label));
  };
  // A Level brings a free choice: all of it is lit.
  const level = all('.lvlup');
  if (level.length && offered.some((a) => a.type === 'claim' && mine(a))) return { at: level };
  const named = (el: Element): string => el.textContent!.replace(/[▸\s]+/g, ' ').trim();
  const pays = all('.paypop [data-zone]').filter(zone);
  if (pays.length) return { at: pays, todo: `Now pay for it: click ${step.pay ?? 'one of the ways'} in the box that opened above the card.` };
  for (const open of ['.choices', '.recruitview', '.dareask']) {
    const found = all(`${open} [data-act]`).filter(does);
    if (!found.length) found.push(...all(`${open} [data-pick]`).filter(leads));
    if (!found.length && open === '.dareask' && offered.some((a) => mine(a) && a.type === 'challenge' && a.targets.length === 1 && a.targets[0] === daring)) found.push(...all('[data-dare-go]'));
    if (found.length) return { at: found, todo: found[0].matches('.cardpanel .opt') || !found[0].closest('.cardpanel') ? step.opened ?? `Now click ${named(found[0])}.` : `Now click ${named(found[0])}.` };
  }
  const halves = all('.hand .zone[data-zone]').filter(zone);
  if (halves.length) return { at: halves };
  const buttons = all('[data-act]').filter(does);
  if (!buttons.length) buttons.push(...all('[data-pick]').filter(leads));
  if (!buttons.length) buttons.push(...all('[data-siteopt="recruit"]').filter(() => offered.some((a) => a.type === 'recruit' && mine(a))));
  if (!buttons.length) buttons.push(...all('[data-tabuse]').filter((el) => tabActs(el.dataset.tabuse!).some(mine)));
  if (!buttons.length) buttons.push(...all('#map polygon.hex[data-move]').filter((el) => offered.some((a) => a.type === 'move' && mine(a) && `${a.q},${a.r}` === el.dataset.move)));
  return { at: buttons };
}

/** Where the coach stands: in a corner of the map, inside the combat screen beside the enemies, or above a pop-up. */
type CoachPlace = 'map' | 'fight' | 'popup';

function coach(place: CoachPlace): string {
  const i = tutorial!.i;
  const step = TUTORIAL[i];
  const last = i === TUTORIAL.length - 1;
  const asks = !!step.want || !!step.confirm;
  // (On the way to it, lessonAim says what comes first.)
  const todo = detour(step, game!.state)?.todo ?? step.todo;
  return `<div class="coach${place === 'map' ? '' : ` ${place === 'fight' ? 'infight' : 'out'}`}"${place === 'fight' ? ' data-key="coach-fight"' : ''}><span class="n">Tutorial · ${i + 1} of ${TUTORIAL.length}</span><h3>${esc(step.title)}</h3><p>${kw(step.text).replace('[[icon]]', `<span class="coachicon" aria-hidden="true">${iconSvg('fame', 17)}</span>`)}</p>
    ${todo ? `<div class="todo" role="status"><i aria-hidden="true">▶</i><b>${esc(todo)}</b></div>` : ''}
    <div class="bar">${asks ? '' : `<button class="primary" data-tut="next">${last ? 'Finish' : 'Next'}</button>`}${!asks && canGoBack(TUTORIAL[i - 1]) ? '<button data-tut="back">Back</button>' : ''}<button class="quit" data-tut="exit">Leave the tutorial</button></div></div>`;
}

/** The actions on offer as the screen was last drawn: what each `data-act` stands for. */
let offered: Action[] = [];
/** What the coach last asked for and lit up: a new thing is brought into view, once, and what was pointed at is done with. */
let coachAsked = '';
/** The fight whose screen was found too low for the coach beside the enemies (fightId); looked at anew when the window changes. */
let lowFight = '';
/** Whether the whole of something can be seen: inside the window, and in the map's place not run under by the hand. */
function inSight(el: Element): boolean {
  const r = el.getBoundingClientRect();
  if (!r.height) return true;
  const map = el.closest('.mapwrap')?.getBoundingClientRect();
  const hand = map && window.innerWidth > 900 ? document.querySelector('.tray')!.getBoundingClientRect().top : Infinity;
  return r.top >= -1 && r.bottom <= Math.min(window.innerHeight, map?.bottom ?? Infinity, hand) + 1;
}

/**
 * The words to follow are always in sight, whatever the window (Sam, 2026-12-28). A fight too low for the coach beside
 * the enemies has it over the side column instead; a page that scrolls (a narrow window) is moved to what is lit, and
 * the line saying what to do stays at the top of the window while the coach is scrolled away.
 */
function keepCoachInSight(aim: Element | undefined): void {
  const panel = document.querySelector<HTMLElement>('.coach');
  if (!panel) return;
  const words = panel.querySelector('.todo') ?? panel.querySelector('[data-tut="next"]')!;
  if (window.innerWidth > 900) {
    const text = panel.querySelector('p')!;
    // The Units for hire fill the map: the coach leaves them the whole of it.
    // (So does a panel of decisions.)
    if (document.querySelector('.recruitview, .cardpanel.at-map')) return coachAside(panel);
    if (!panel.classList.contains('infight')) return;
    // Once it has had to give way, it keeps its new place for the rest of the fight.
    const fits = [...panel.children].every(inSight) && text.clientHeight >= text.scrollHeight - 3;
    if (fits && lowFight !== fightId(game!.state)) return;
    lowFight = fightId(game!.state);
    document.querySelector('.combatscreen.withcoach')?.classList.replace('withcoach', 'low');
    coachAside(panel);
    // The rows have the whole width now, and other heights.
    const rows = document.querySelector<HTMLElement>('.combatscreen .csrows');
    if (rows && aim && rows.contains(aim)) showInRows(rows, aim);
    return;
  }
  const asked = `${tutorial!.i}|${words.textContent}`;
  if (aim && asked !== coachAsked && !inSight(aim)) aim.scrollIntoView?.({ block: 'nearest' });
  pinTodo();
}

/** The coach stands over the side column, where what it talks about needs the whole of the map's place. */
function coachAside(panel: HTMLElement): void {
  const side = document.querySelector('.side')!.getBoundingClientRect();
  panel.classList.remove('infight', 'bl', 'tr', 'br');
  panel.classList.add('out');
  app().append(panel);
  const zoom = textScale();
  Object.assign(panel.style, { left: `${side.left / zoom}px`, top: `${side.top / zoom}px`, width: `${side.width / zoom}px` });
}

/** In a narrow window, the line saying what to do, at the top of it while the coach's own is out of sight. */
function pinTodo(): void {
  const shown = document.querySelector('.todopin');
  const own = tutorial && window.innerWidth <= 900 ? document.querySelector('.coach:not(.todopin) .todo') : null;
  if (!own || inSight(own)) { shown?.remove(); return; }
  if (shown) return;
  const line = document.createElement('div');
  line.className = 'coach todopin';
  line.append(own.cloneNode(true));
  app().append(line);
}

/** A pop-up makes room for the coach above it. */
function placeCoach(): void {
  const panel = document.querySelector<HTMLElement>('.coach.out');
  const pop = document.querySelector<HTMLElement>('.lockpop.withcoach') ?? document.querySelector<HTMLElement>('.rewardpop.withcoach');
  const foot = pop && panel ? panel.getBoundingClientRect().bottom : 0;
  if (pop && foot > 0) pop.style.paddingTop = `${Math.ceil(foot) + 12}px`;
}

/** Scroll the enemies' rows as little as shows `aim` with the row it stands in; the button itself comes first. */
function showInRows(rows: HTMLElement, aim: Element): void {
  const view = rows.getBoundingClientRect();
  if (!view.height) return;
  const row = (aim.closest('.cerow') ?? aim).getBoundingClientRect();
  const at = aim.getBoundingClientRect();
  const room = 6;
  let by = row.bottom > view.bottom ? row.bottom - view.bottom + room : 0;
  if (row.top - by < view.top) by = row.top - view.top;
  if (at.bottom - by > view.bottom - room) by = at.bottom - view.bottom + room;
  if (at.top - by < view.top) by = at.top - view.top - room;
  rows.scrollTop += by / (rows.offsetWidth ? view.width / rows.offsetWidth : 1);
}

/** Light up whatever the step is about, and wire the coach's buttons. */
function wireCoach(): void {
  const step = TUTORIAL[tutorial!.i];
  // `click`: what to press now, which pulses. `look`: what the words are about, with a quiet ring of its own.
  const aim = lessonAim(step, game!.state);
  // (Where the player has folded its panel away, that is opened first.)
  const shut = aim.at.length ? aim.at[0].closest('.fold.closed') : null;
  if (shut) { aim.todo = 'That panel is folded away. Click its heading to open it.'; aim.at = [shut.querySelector('.foldhead')!]; }
  const click = aim.at;
  const asked = document.querySelector('.coach .todo b');
  if (asked && aim.todo) asked.textContent = aim.todo;
  click.forEach((el) => el.closest('.hand .card')?.classList.add('spotcard'));
  const look = step.spot && !detour(step, game!.state) ? [...document.querySelectorAll(step.spot)].filter((el) => !click.includes(el)) : [];
  click.forEach((el) => el.classList.add('spot'));
  look.forEach((el) => el.classList.add('spot', 'look'));
  const lit = [...click, ...look];
  // The coach stands in a corner of the map. Where it would hide a place it is talking about, it takes another corner.
  const panel = document.querySelector<HTMLElement>('.mapwrap > .coach');
  const places = lit.filter((el) => el.closest('#map, .combatshowbar, .tablecards'));
  if (panel && places.length) {
    const hides = (): boolean => {
      const c = panel.getBoundingClientRect();
      return places.some((el) => { const r = rectOf(el); return r.width > 0 && r.left < c.right && r.right > c.left && r.top < c.bottom && r.bottom > c.top; });
    };
    const corners = ['', 'bl', 'tr', 'br'];
    const free = corners.find((corner) => { panel.classList.remove('bl', 'tr', 'br'); if (corner) panel.classList.add(corner); return !hides(); });
    if (free === undefined) panel.classList.remove('bl', 'tr', 'br');
  }
  placeCoach();
  // In a fight, the button the step is about is brought into view with its enemy's row.
  const rows = document.querySelector<HTMLElement>('.combatscreen .csrows');
  // (What is only talked about moves the rows where there are several; a single enemy stays with its figures on top.)
  const inRow = rows && (click.find((el) => rows.contains(el)) ?? (rows.children.length > 1 ? look.find((el) => rows.contains(el)) : undefined));
  if (rows && inRow) showInRows(rows, inRow);
  // So is anything in a list that scrolls: the Units for hire, the side column. Once for each thing asked for.
  const now = `${tutorial!.i}|${(document.querySelector('.coach .todo') ?? document.querySelector('[data-tut="next"]'))?.textContent}`;
  const inList = (el: Element): boolean => window.innerWidth > 900 && !!el.closest('.recruitview, .side') && !el.closest('.fold.closed');
  if (now !== coachAsked) (click.find(inList) ?? look.find(inList))?.scrollIntoView?.({ block: 'nearest' });
  keepCoachInSight(click[0]);
  coachAsked = now;
  app().querySelectorAll<HTMLElement>('[data-tut]').forEach((el) => (el.onclick = () => {
    const what = el.dataset.tut;
    if (what === 'exit' || (what === 'next' && tutorial!.i === TUTORIAL.length - 1)) {
      tutorial = null;
      game = null;
      keepLesson();
      return render();
    }
    if (what === 'back') { if (canGoBack(TUTORIAL[tutorial!.i - 1])) tutorial!.i--; }
    else { arrangeLesson(); tutorial!.i++; }
    // Whatever was opened to look at on the way is closed.
    selectedCard = null; payMenu = null; sideMenu = null; picks = null; tabOpen = null;
    sharing = null; recruiting = null; siteOpen = null; daring = null; asking = null;
    render();
  }));
}

// The guide to winning reads the game on screen, whatever it is at the moment it is opened.
onResize(() => { if (game) render(null); });
if (typeof window !== 'undefined') window.addEventListener('scroll', pinTodo, { passive: true });
let refit: ReturnType<typeof setTimeout> | undefined;
if (typeof window !== 'undefined') window.addEventListener('resize', () => { if (tutorial && game && !replay) { clearTimeout(refit); refit = setTimeout(() => { if (tutorial && game && !replay) { coachAsked = ''; lowFight = ''; render(null); } }, 120); } });
guideSource(() => ({ state: game?.state ?? null, portrait: (id, size) => (game ? heroPortrait(game.state.players[id].hero, heroColor(game.state.players[id].hero, id), size) : '') }));

/** Begin the guided playthrough: one hero, a prepared position, and the coach at step one (or where a reload left it). */
export function startTutorial(): void { openLesson(0, new Game(tutorialGame()), []); }
function openLesson(step: number, g: Game, said: string[]): void {
  if (online) leaveOnline(false, false);
  show(g);
  tutorial = { i: step };
  lessonFolds.clear();
  sharing = null;
  log = saidBetter(said);
  sayAgain(g);
  viewer = 0;
  render();
}

// ---------------------------------------------------------------- replaying a turn

function startReplay(pid: number): void {
  const rec = lastTurn[pid];
  if (!game || !rec || replay) return;
  if (aiTimer) clearTimeout(aiTimer);
  replay = { rec, k: 0, paused: false, speed: 1, saved: { ...view } };
  view.auto = true;
  caption = null;
  selectedCard = null;
  render(null);
  const p = rec.start.players[pid];
  const ms = announce(`${heroPortrait(p.hero, heroColor(p.hero, pid), 34)} Replay: ${esc(p.name)}'s last turn`, 700);
  replayTimer = setTimeout(replayStep, Math.max(700, ms));
}

/** A step in words; for a sideways card that something made worth more, with the sum: what it gave and from where. */
function stepText(rec: TurnRecord, i: number): string {
  return sidewaysWords(rec.steps[i].text, sidewaysPlay(rec, i));
}

/** Show the next step of the turn being replayed, then wait for its motion before the one after. */
function replayStep(): void {
  if (replayTimer) clearTimeout(replayTimer);
  if (!replay) return;
  const { rec } = replay;
  if (replay.k >= rec.steps.length) return;
  const prev = replay.k === 0 ? rec.start : rec.steps[replay.k - 1].state;
  const step = rec.steps[replay.k];
  // After a look at a space named in the log, the map follows the turn again.
  if (view.at) view.auto = true;
  const snap = capture();
  replay.k++;
  caption = { pid: rec.pid, text: stepText(rec, replay.k - 1) };
  render(null);
  const ms = play(snap, { prev, next: step.state, action: step.action, actor: rec.pid, cardId: step.cardId, fromHand: false, colors: heroColors(game!.state.players), replay: true });
  // A fight that ended here shows its summary, and the replay waits until it has been read.
  if (replayFight()) return;
  if (!replay.paused && replay.k < rec.steps.length) replayTimer = setTimeout(replayStep, Math.max(800, ms + 200) / replay.speed);
}

function replayControl(what: string): void {
  if (!replay) return;
  if (replayTimer) clearTimeout(replayTimer);
  if (what === 'stop') {
    view = replay.saved;
    replay = null;
    caption = null;
    return render();
  }
  if (what === 'next') { replay.paused = true; return replayStep(); }
  // Back one step (G57): paused, the screen as it stood after the step before, with no motion played backwards.
  if (what === 'prev') {
    replay.paused = true;
    if (view.at) view.auto = true;
    if (replay.k <= 1) return render(null);
    replay.k--;
    replay.read = undefined;
    caption = { pid: replay.rec.pid, text: stepText(replay.rec, replay.k - 1) };
    return render(null);
  }
  if (what === 'again') { replay.read = undefined; replay.k = 0; replay.paused = false; caption = null; }
  if (what === 'pause') replay.paused = !replay.paused;
  if (what === 'speed') replay.speed = replay.speed === 1 ? 2 : replay.speed === 2 ? 0.5 : 1;
  render(null);
  if (!replay.paused && !replayFight()) replayTimer = setTimeout(replayStep, what === 'again' ? 600 : 300);
}

/** A site's small mark: the painted one, or the drawn landmark where the set has none. */
const siteMark = (site: string, size: number): string =>
  placeIcon(site, size) || `<svg class="art picon" width="${size}" height="${size}" viewBox="-19 -21 38 38"><use href="#s-${site}" x="-24" y="-24" width="48" height="48" style="--c:#bbb"/></svg>`;

/** The mark of a score column (G121). */
export function scoreIcon(key: ScoreKey, size = 20): string {
  switch (key) {
    case 'fame': return iconSvg('fame', size);
    case 'knowledge': return extraOf('icon-book') ? pictureSvg(extraOf('icon-book')!, size, size, 'picon') : iconSvg('deck', size);
    case 'loot': return crystalSvg('gold', size);
    case 'leader': return iconSvg('unit', size);
    case 'conqueror': return siteMark('keep', size);
    case 'adventurer': return siteMark('dungeon', size);
    case 'beating': return iconSvg('wound', size);
    case 'cities': return siteMark('city', size);
    case 'titles': return extraOf('icon-rank') ? pictureSvg(extraOf('icon-rank')!, size, size, 'picon') : iconSvg('reputation', size);
    default: return iconSvg('level', size);
  }
}

/**
 * The end of the game (G121): the winner in the hero frame beside the title, and the score, every column with its mark.
 * Pointing at a heading says what the column counts; pointing at a number lists what that hero's number is made of.
 * The box is sized to the window (`fitVictory`), so the page never needs a scroll bar.
 */
function renderGameOver(s: GameState): void {
  const scores = scoreGame(s).sort((a, b) => b.total - a.total);
  const lines = scoreLines(s);
  const cols: { key: ScoreKey; name: string }[] = [...SCORE_PARTS.map((c) => ({ key: c.key as ScoreKey, name: c.name })), { key: 'total', name: 'Total' }];
  const best = (key: ScoreKey): number => (key === 'beating' ? Math.min : Math.max)(...scores.map((x) => x[key]));
  const head = cols.map((c) => `<th scope="col" data-col="${c.key}" ${tip(columnHelp(c.key, c.name, scoreIcon(c.key, 18)))}><span class="sico">${scoreIcon(c.key, 22)}</span><span class="sname">${c.name}</span></th>`).join('');
  const rows = scores.map((x, i) => {
    const p = s.players[x.playerId];
    const cells = cols.map((c) => {
      const v = x[c.key];
      const titled = TITLES.some((t) => t.key === c.key) && scores.length > 1 && v === best(c.key) && (c.key === 'beating' ? v < 0 : v > 0);
      return `<td data-col="${c.key}" class="${c.key === 'total' ? 'total' : ''}${titled ? (c.key === 'beating' ? ' worst' : ' lead') : ''}${v < 0 ? ' neg' : ''}" ${tip(cellHelp(c.key, c.name, scoreIcon(c.key, 18), p.name, v, lines[p.id][c.key]))}>${v < 0 ? `−${-v}` : v}</td>`;
    }).join('');
    return `<tr data-score-row="${p.id}"${i === 0 ? ' class="won"' : ''}><th scope="row"><span class="swho">${heroPortrait(p.hero, heroColor(p.hero, p.id), 30)}<span class="sname">${esc(p.name)}</span></span></th>${cells}</tr>`;
  }).join('');
  const winner = s.players[scores[0].playerId];
  const ahead = scores.length > 1 ? scores[0].total - scores[1].total : 0;
  const sub = `${scores[0].total} points${ahead > 0 ? `, ${ahead} ahead of ${esc(s.players[scores[1].playerId].name)}` : ''}`;
  // Seen from a screen whose own heroes all lost, the end shows the defeat backdrop instead of the victory one (Sam, 2026-12-04).
  const mine = s.players.filter((p) => control(p.id) === 'local');
  const lost = mine.length > 0 && !mine.some((p) => p.id === winner.id);
  // The winner stands in the regular hero frame until the victory frame (G122) is painted.
  app().innerHTML = `<div class="setup wide victory${lost ? ' defeat' : ''}" data-victory><span class="standing vport">${heroPortrait(winner.hero, heroColor(winner.hero, winner.id), 104)}</span><h1>${esc(winner.name)} wins</h1><p class="vsub">${sub}</p><table class="scoretable"><thead><tr><th class="shero">Hero</th>${head}</tr></thead><tbody>${rows}</tbody></table><p class="vbtns"><button class="primary" id="again">New game</button> <button class="scorebtn" data-guide-open>${scoreMark()}What the score counts</button> ${rewindButton()}</p></div>${rewindPop(s)}`;
  // Behind it all, the winning hero's own painting (Sam, 2027-01-01). The set's one victory picture stays for a tie.
  showVictory(theme().set && !lost && (scores.length < 2 || ahead > 0) ? winner.hero : null, fitVictory);
  fitVictory();
  wireRewind();
  if (!online) forget(SAVE);
  // Victory or Defeat first, for this screen's own heroes (Sam, 2026-12-06): on a Defeat, the best placed of them.
  const shown = lost ? s.players[scores.find((x) => control(x.playerId) === 'local')!.playerId] : winner;
  const points = scores[0].total;
  if (celebrated !== s) {
    celebrated = s;
    celebrate({ won: !lost, figure: heroStanding(shown.hero, heroColor(shown.hero, shown.id), 260), colour: heroColor(shown.hero, shown.id), line: `${esc(winner.name)} wins with ${points} point${points === 1 ? '' : 's'}` });
  }
  document.getElementById('again')!.onclick = () => { if (online) return leaveOnline(online.isCreator()); game = null; render(); };
}

/** Whether the first screen opens Play online by itself: when the player was in an online game, or opened it last time (G76). */
function onlineWanted(): boolean {
  try { return !!localStorage.getItem(ONLINE) || localStorage.getItem('mw-onlineopen') === '1'; } catch { return false; }
}

// A hero's portrait anywhere explains itself (G96).
setHeroHelp((hero) => (HEROES.includes(hero) ? heroBlurb(hero) : null));
function heroBlurb(hero: string): string {
  const own = deckFor(hero).filter((c) => !BASIC_DECK.includes(c));
  const whole = wholeOf(hero, 'hero');
  return `${whole ? wholeSvg(whole, 'heroscene') : ''}<b class="ttitle">${esc(hero)}</b>${line(`Starts with the usual sixteen cards, except for ${own.length === 1 ? 'one' : 'two'} of their own:`)}${own.map((c) => line(`<b>${esc(CARDS[c].name)}</b>`)).join('')}`;
}

/** Where the painted pictures come from; shown wherever they are. */
const credit = (): string => (theme().set
  ? `<p class="credits">${esc(theme().name)} pictures made for this game; the map ground painted with Stable Diffusion XL. An unofficial fan project: Mage Knight is a trademark of WizKids.</p>`
  : '<p class="credits">An unofficial fan project: Mage Knight is a trademark of WizKids.</p>');

/** The menu that changes the visuals. It can be used at any moment; nothing about the game changes. */
const visualsMenu = (): string =>
  `<select class="visuals" title="Change how the game looks">${THEMES.map((t) => `<option value="${t.id}"${t.id === theme().id ? ' selected' : ''}>Visuals: ${esc(t.name)}${t.id === DEFAULT_THEME ? ' (default)' : ''}</option>`).join('')}</select>`;

function wireVisuals(): void {
  document.querySelectorAll<HTMLSelectElement>('select.visuals').forEach((el) => (el.onchange = () => {
    setTheme(el.value);
    // The map is laid out differently in each look, so the view starts afresh.
    view.auto = true;
    shownBox = null;
    render(replay ? null : 350);
  }));
  // The text size (G23): the side column widens with it, so the sizes are set again before the redraw.
  document.querySelectorAll<HTMLSelectElement>('select.textsize').forEach((el) => (el.onchange = () => {
    setTextScale(Number(el.value));
    applySizes();
    if (document.querySelector('.layout')) render(replay ? null : 350); else renderSetup();
  }));
}

function renderSetup(): void {
  applyTextScale();
  const row = (i: number, hero = HEROES[i]) => `<div class="row" data-row="${i}"><span class="fig">${setupFigure(hero, i)}</span><input value="${i === 0 ? 'Player 1' : `Rival ${i}`}" size="12"><select class="hero">${HEROES.map((h) => `<option${h === hero ? ' selected' : ''}>${h}</option>`).join('')}<option value="${RANDOM_HERO}"${hero === RANDOM_HERO ? ' selected' : ''}>Random</option></select><button class="heroinfo" data-heroinfo="${i}" title="About this hero" aria-label="About this hero" aria-expanded="false">ⓘ</button><select class="ctl"><option value="human"${i === 0 ? ' selected' : ''}>Human</option><option value="ai"${i > 0 ? ' selected' : ''}>AI</option>${net?.mayHost() ? '<option value="remote">Online player</option>' : ''}</select></div>`;
  const strip = heroStrip();
  app().innerHTML = `<div class="setup title${strip ? ' withstrip' : ''}">${strip}<div class="setupmain"><h1>Mage Knight</h1><p class="dim">A personal-use digital version of the board game: competitive conquest against AI heroes, or pass-and-play on one screen.</p>
    <div id="savelist" class="savelist"></div>
    <div class="row">Heroes <select id="count"><option>2</option><option>3</option><option>4</option></select> Rounds <select id="rounds"><option>6</option><option>4</option><option>2</option></select> Seed <input id="seed" size="8" value="${Math.floor(Math.random() * 1e6)}"></div>
    <div class="row">AI <select id="strength"><option value="120">Easy</option><option value="320" selected>Medium</option><option value="1000">Hard</option></select></div>
    <div id="rows">${row(0)}${row(1)}</div><p class="setupbtns"><button class="primary" id="start">Start game</button> <button id="tutorial">Play the tutorial</button> <button class="scorebtn" data-guide-open title="What the score is made of, when the game ends, and what wins games">${scoreMark()}How to win</button> <button class="encbtn" data-enc-open="" title="Every monster, site, Unit, Advanced Action, Spell and more, to search and read (E)">${bookMark()} Encyclopedia</button>${installApp ? ' <button id="installapp" title="Install Mage Knight as an app on this computer, with its own window and icon">Install as app</button>' : ''}</p><p class="setupmenus"><span class="dim">Look</span>${visualsMenu()}${textMenu()}</p>
    <details class="onlinebox"${rejoin || onlineWanted() ? ' open' : ''}><summary><h2>Play online</h2></summary>${!netChecked ? `<p class="dim">${rejoin ? 'Going back into your online game…' : 'Looking for the other players…'}</p>` : !net ? (account ? '<div id="account"></div>' : '<p class="dim">Online play needs the shared page this game is hosted on. Opened on its own like this, the game is for one screen.</p>')
      : `${account ? '<div id="account"></div>' : ''}<p class="dim" id="hosthint">${hostHint()}</p>
        <div class="row">Your name <input id="nick" size="14" maxlength="20" placeholder="shown to the others" value="${esc(nick)}"></div><p class="warn" id="onlinefull"></p><div id="gamelist"></div>`}</details>
    ${credit()}</div></div>`;
  wireVisuals();
  // Play online stays as the player left it, open or folded (G76).
  document.querySelector('details.onlinebox')?.addEventListener('toggle', (e) => { try { localStorage.setItem('mw-onlineopen', (e.target as HTMLDetailsElement).open ? '1' : '0'); } catch { /* not kept */ } });
  savesShown = '';
  drawSaveList();
  const install = document.getElementById('installapp');
  if (install && installApp) install.onclick = () => { void installApp?.().catch(() => undefined); };
  listShown = '';
  drawGameList();
  accountShown = '';
  drawAccount();
  const name = document.getElementById('nick') as HTMLInputElement | null;
  if (name) name.oninput = () => { nick = name.value; try { localStorage.setItem('mw-nick', nick); } catch { /* not kept */ } };
  document.getElementById('tutorial')!.onclick = startTutorial;
  const count = document.getElementById('count') as HTMLSelectElement;
  const rows = document.getElementById('rows')!;
  // More heroes add rows at the bottom and fewer take them from the bottom; the rows that stay are left as they are
  // (G36). A new row takes a hero nobody has chosen yet.
  count.onchange = () => {
    const want = Number(count.value);
    const have = [...rows.querySelectorAll<HTMLElement>('[data-row]')];
    for (const el of have.slice(want)) el.remove();
    for (let i = have.length; i < want; i++) {
      const taken = new Set([...rows.querySelectorAll<HTMLSelectElement>('select.hero')].map((sel) => sel.value));
      rows.insertAdjacentHTML('beforeend', row(i, HEROES.find((h) => !taken.has(h)) ?? HEROES[i % HEROES.length]));
    }
  };
  // Choosing a different hero swaps the figure standing beside the row.
  const figure = (el: HTMLElement, hero: string) => {
    el.querySelector('.fig')!.outerHTML = `<span class="fig">${setupFigure(hero, Number(el.dataset.row))}</span>`;
    // What a random hero is, opened under the row, goes when the row takes a hero.
    const about = el.nextElementSibling;
    if (about?.classList.contains('heroabout') && hero !== RANDOM_HERO) { about.remove(); el.querySelector('[data-heroinfo]')!.setAttribute('aria-expanded', 'false'); }
  };
  // Who a hero is opens on a click of the ⓘ beside the row's hero, never on pointing (G78): the same view as a click on
  // their portrait opens (heroview.ts). For a random hero it says under the row how one is drawn.
  rows.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-heroinfo]');
    if (!btn) return;
    const el = btn.closest<HTMLElement>('.row')!;
    const hero = el.querySelector<HTMLSelectElement>('select.hero')!.value;
    if (hero !== RANDOM_HERO) { btn.focus(); openHero(hero); return; }
    const open = el.nextElementSibling?.classList.contains('heroabout') ? el.nextElementSibling : null;
    if (open) { open.remove(); btn.setAttribute('aria-expanded', 'false'); return; }
    el.insertAdjacentHTML('afterend', `<div class="heroabout">${RANDOM_BLURB}</div>`);
    btn.setAttribute('aria-expanded', 'true');
  });
  rows.addEventListener('change', (e) => {
    const sel = e.target as HTMLSelectElement;
    if (sel.classList.contains('hero')) figure(sel.closest<HTMLElement>('[data-row]')!, sel.value);
    markStrip();
  });
  rows.addEventListener('input', markStrip);
  count.addEventListener('change', markStrip);
  markStrip();
  document.getElementById('start')!.onclick = () => {
    const rows = [...document.querySelectorAll<HTMLElement>('[data-row]')];
    const kinds = rows.map((el) => (el.querySelector('.ctl') as HTMLSelectElement).value);
    // Random heroes are drawn now: never a hero somebody chose, never the same one twice.
    const heroes = drawHeroes(rows.map((el) => (el.querySelector('.hero') as HTMLSelectElement).value));
    const players: PlayerSetup[] = rows.map((el, i) => ({
      name: el.querySelector('input')!.value || 'Hero',
      hero: heroes[i],
      controller: kinds[i] === 'ai' ? 'ai' : 'human',
    }));
    const seed = Number((document.getElementById('seed') as HTMLInputElement).value) || 1;
    const playouts = Number((document.getElementById('strength') as HTMLSelectElement).value);
    if (net && kinds.includes('remote')) {
      // With a seat for someone elsewhere, the game is online and begins in a lobby; there is room for only so many.
      if (openGames() >= MAX_ONLINE) {
        const full = document.getElementById('onlinefull');
        if (full) full.textContent = `There are already ${MAX_ONLINE} online games on this page that are not finished. Finish one, or delete one of yours, before starting another.`;
        return;
      }
      aiOptions = { playouts, maxMs: playouts > 200 ? 3000 : 800 };
      const seats: Seat[] = players.map((p, i) => ({ hero: p.hero, kind: kinds[i] === 'remote' ? 'remote' : kinds[i] === 'ai' ? 'ai' : 'local', who: null, name: '' }));
      return enterOnline(Session.host(net, hooks, { seats, seed, rounds: Number((document.getElementById('rounds') as HTMLSelectElement).value), ai: playouts }, nick));
    }
    startGame(players, Number((document.getElementById('seed') as HTMLInputElement).value) || 1, Number((document.getElementById('rounds') as HTMLSelectElement).value), Number((document.getElementById('strength') as HTMLSelectElement).value));
  };
}

/**
 * The heroes in tall panels across the first screen of a painted set, each its whole picture with its name in
 * Cinzel, as in the illustration catalogue. A click on one shows who they are (heroview.ts); a hero is chosen in each
 * player's row, never here (Sam, 2026-12-28). Empty in a set without whole hero pictures.
 */
function heroStrip(): string {
  if (HEROES.some((h) => !wholeOf(h, 'hero'))) return '';
  return `<div class="herostrip" role="group" aria-label="The heroes">${HEROES.map((h) =>
    `<button type="button" class="hcell" data-hero-open="${h}" aria-haspopup="dialog" style="--hc:${heroColor(h, 0)}" title="${h}: starting cards and Skills">${coverSvg(wholeOf(h, 'hero')!)}<span class="hwho"></span><span class="hname">${h}</span></button>`).join('')}</div>`;
}
/** Marks each hero in the strip with the player who has chosen it. */
/** The setup's choice for a hero drawn at random when the game starts (Sam, 2026-12-06). */
export const RANDOM_HERO = 'random';
/**
 * The heroes of a game from the setup's choices: each "random" becomes a hero nobody chose and no other random pick
 * got. There are more heroes than seats, so there is always one left to draw.
 */
export function drawHeroes(choices: string[], rand: () => number = Math.random): string[] {
  const free = HEROES.filter((h) => !choices.includes(h));
  return choices.map((c) => {
    if (c !== RANDOM_HERO) return c;
    const i = Math.min(free.length - 1, Math.floor(rand() * free.length));
    return free.splice(i, 1)[0] ?? HEROES[0];
  });
}
/** The figure beside a setup row: the hero's, or a question mark for a hero still to be drawn. */
const setupFigure = (hero: string, seat: number): string => (hero === RANDOM_HERO
  ? '<span class="figrandom" title="A hero drawn at random when the game starts" aria-label="Random hero">?</span>'
  : heroStanding(hero, heroColor(hero, seat), 58));
/** What a setup row's ⓘ says of a random hero. */
const RANDOM_BLURB = '<b class="ttitle">Random hero</b><div class="tline">Drawn when the game starts, from the heroes nobody has chosen. Two random picks never get the same hero.</div>';
function markStrip(): void {
  const who = new Map<string, string>();
  document.querySelectorAll<HTMLElement>('#rows [data-row]').forEach((el) => {
    who.set(el.querySelector<HTMLSelectElement>('select.hero')!.value, el.querySelector('input')!.value || 'Hero');
  });
  document.querySelectorAll<HTMLElement>('.herostrip [data-hero-open]').forEach((el) => {
    const name = who.get(el.dataset.heroOpen!);
    el.classList.toggle('chosen', !!name);
    el.querySelector('.hwho')!.textContent = name ?? '';
  });
}

/** Where a card's halves meet: the middle of the line between its effects, from the top of the card; null if none. */
export function splitAt(card: HTMLElement): number | null {
  const rule = card.querySelector<HTMLElement>('.rule');
  if (!rule || !rule.offsetHeight || !card.offsetHeight) return null;
  // Measured on screen, then turned back into the card's own pixels: the lift, zoom and hand size scale both alike.
  const c = card.getBoundingClientRect();
  const r = rule.getBoundingClientRect();
  const scale = c.height / card.offsetHeight || 1;
  const top = (r.top + r.height / 2 - c.top) / scale - card.clientTop;
  return top > 0 ? top : null;
}

export function startGame(players: PlayerSetup[], seed: number, totalRounds = 6, playouts = 120): void {
  // Easy and Medium rivals try turns out at random (120 tries, 320 tries); Hard (1000) plans. The time cap keeps a single plan from freezing the page for long.
  aiOptions = { playouts, maxMs: playouts > 200 ? 3000 : 800 };
  if (online) leaveOnline(false, false);
  show(new Game(createGame({ seed, players, totalRounds })));
  // A new game takes a new slot: the games saved before it stay as they are.
  slot = { id: newSaveId(), created: Date.now() };
  if (players.length > 1) log.push(`Drawn by lot, the order to choose tactics: ${game!.state.tacticsQueue.map((id) => game!.state.players[id].name).join(', then ')}`);
  render();
}

/** Put a game on screen from scratch: nothing of an earlier one is left over. */
function show(g: Game): void {
  slot = null;
  if (aiTimer) clearTimeout(aiTimer);
  if (replayTimer) clearTimeout(replayTimer);
  noHold();
  woundNotes = [];
  game = g;
  inspect = null;
  asking = null;
  picks = null;
  ticks = null;
  sideMenu = null;
  payMenu = null;
  handTab = 'hand';
  tabHero = null;
  tabOpen = null;
  pileHero = null;
  seen = new Map();
  looking = null;
  badgeWas = new Map();
  ais = {};
  viewer = null;
  tutorial = null;
  view.auto = true;
  shownBox = null;
  recording = null;
  lastTurn = {};
  replay = null;
  caption = null;
  selectedCard = null;
  rewinding = null;
  log = [];
  early = noEarly();
}

// ---------------------------------------------------------------- playing online

/** The hero whose cards this screen shows in an online game: this player's own, if they play only one hero here. */
function seatViewer(): void {
  if (!online || !game) return;
  const here = online.mySeats();
  if (here.length === 1) viewer = here[0];
  else if (viewer !== null && !here.includes(viewer)) viewer = null;
}

/**
 * A game comes back from its history, the lines played since it began: the turns to replay are found again by playing
 * those lines once more from the start (G64), so Replay works after a reload, a rejoin or a resume, and after the game
 * was taken back to an earlier turn. `tell`: the log is written anew as well.
 */
function relive(g: Game, tell = false): void {
  try {
    const again = new Game(g.history.start);
    for (const { line: { entry } } of g.standing()) {
      if (entry.type === 'rewind') continue;
      if (entry.type === 'undo') {
        const moves = [...again.moves];
        const taken = again.undo(entry);
        retrace(again, taken);
        if (tell) unsay(moves.slice(taken.index), again.moves.slice(taken.index));
        continue;
      }
      const before = again.state;
      const pid = currentPlayerId(before);
      again.act(entry, true);
      if (pid === null || pid === undefined) continue;
      if (tell) say(before, entry, again.state);
      remember(before, entry, again.state, pid, describeFor(entry, before), 'handIndex' in entry ? before.players[pid].hand[entry.handIndex] : undefined);
    }
    // Only what led to the game as it stands is kept.
    if (canon(again.state) !== canon(g.state)) { recording = null; lastTurn = {}; }
  } catch { recording = null; lastTurn = {}; }
}

/** Whether a game stands at its very beginning. */
const atStart = (st: GameState): boolean => st.round === 1 && st.phase === 'tactics' && st.players.every((x) => x.tactic === null);
/** The log's first line, where the game begins with the choice of tactics. */
const firstWords = (st: GameState): string[] => (atStart(st) && st.players.length > 1 ? [`Drawn by lot, the order to choose tactics: ${st.tacticsQueue.map((id) => st.players[id].name).join(', then ')}`] : []);
function firstLine(st: GameState): void { log.push(...firstWords(st)); }

// ---------------------------------------------------------------- the whole log, turn by turn (wholelog.ts)

/** What the log says of a turn, in the very words of the small log. Worked out once for as long as nothing is added to it. */
const turnTold = new WeakMap<PastTurn, { last: number; lines: string[] }>();
function toldTurn(t: PastTurn): string[] {
  const was = turnTold.get(t);
  if (was?.last === t.last) return was.lines;
  const steps: TurnStep[] = [];
  const lines: string[] = [];
  for (const { action, before, after } of t.steps) {
    const pid = currentPlayerId(before)!;
    lines.push(...movesLines(before, action, after, t.kind === 'turn' && pid === t.pid ? { start: t.steps[0].before, steps } : null));
    steps.push({ action, state: after, text: '', cardId: 'handIndex' in action ? before.players[pid].hand[action.handIndex] : undefined });
  }
  turnTold.set(t, { last: t.last, lines });
  return lines;
}
/** These turns as blocks of the whole log: the tactics of a Round are one, and a rewind is told where the game went on from it. */
function blocksOf(g: Game, turns: PastTurn[], end = false): LogBlock[] {
  const out: LogBlock[] = [];
  const back = g.history.lines.flatMap(({ entry }, at) => (entry.type === 'rewind' ? [{ at, again: g.history.lines[entry.to].entry.type === 'rewind' }] : []));
  const told = (after: number, before: number, round: number, time: GameState['time']): void => {
    const r = back.filter((x) => x.at > after && x.at < before).pop();
    const who = online ? creatorName() : 'The players';
    if (r) out.push({ key: `n${r.at}`, kind: 'game', pid: null, round, time, lines: [r.again ? `${who} took the rewind back: the game goes on where it was` : `${who} rewound the game to here`] });
  };
  let last = turns.length && !end ? turns[0].to : -1;
  for (const t of turns) {
    if (!t.steps.length) continue;
    told(last, t.to, t.round, t.time);
    last = t.last;
    const lines = toldTurn(t);
    const was = out[out.length - 1];
    if (t.kind === 'tactic' && was?.kind === 'tactics' && was.round === t.round) was.lines = [...was.lines, ...lines];
    else out.push({ key: `t${t.to}`, kind: t.kind === 'tactic' ? 'tactics' : t.kind, pid: t.kind === 'tactic' ? null : t.pid, round: t.round, time: t.time, lines, under: t.kind === 'turn' && !t.over });
  }
  if (end) told(last, Infinity, g.state.round, g.state.time);
  return out;
}
const openingBlock = (g: Game): LogBlock[] => { const lines = firstWords(g.history.start); return lines.length ? [{ key: 'start', kind: 'game', pid: null, round: 1, time: g.history.start.time, lines }] : []; };
/** Which game's log it is, as long as it is on screen. */
const logOf = (): string => online?.info.id ?? slot?.id ?? (tutorial ? 'lesson' : '');
/** The log is on screen: not on the hand-over between players, in a replay or at the final score. */
const logShown = (): boolean => !!game && !replay && !!app().querySelector('[data-logopen]');
const wholeLog = {
  mark: (): string => (logShown() ? [logOf(), game!.history.lines.length, log.length, early.turns.length, tutorial?.i ?? ''].join('|') : ''),
  look(): LogLook | null {
    if (!logShown()) return null;
    const g = game!;
    const s = g.state;
    const turns = turnsSoFar();
    // (A lesson sets its positions up as it goes, and what was done before the last of them is known from its log alone.)
    const before = tutorial ? { turns: linesAsTurns(olderLines(log, turns.flatMap(toldTurn)).lines, s.players.map((p) => p.name)), cut: false } : early;
    const seat = (pid: number) => online?.info.seats[pid];
    const faces = new Map<string, string>();
    return {
      s,
      blocks: [...before.turns.map((t, i) => ({ ...t, key: `e${i}` })), ...openingBlock(g), ...blocksOf(g, turns, true)],
      begins: tutorial ? 'The lesson began here.' : before.cut ? "The game's first moves were not kept, so the log begins here." : 'The game began here.',
      line: (said) => logLine(s, said, (key, face) => { if (!faces.has(key)) faces.set(key, keepTip(`log-${key}`, face())); return faces.get(key)!; }),
      color: (pid) => heroColor(s.players[pid].hero, pid),
      portrait: (pid) => heroPortrait(s.players[pid].hero, heroColor(s.players[pid].hero, pid), 23),
      player: (pid) => { const x = seat(pid); return x && x.kind !== 'ai' && x.who !== null && x.name !== s.players[pid].name ? x.name : ''; },
    };
  },
  place: (k: string): void => { if (game) showPlace(k, game.state); },
  // (The states of every move are not kept in memory for a panel that is gone.)
  closed: (): void => { if (!rewinding) turnsSeen = null; },
};

// ---------------------------------------------------------------- taking the game back to an earlier turn (rewind.ts)

const isComputer = (pid: number): boolean => (online ? online.info.seats[pid]?.kind === 'ai' : game!.state.players[pid].controller === 'ai');
/** Who may go back: at one screen whoever plays there; online the game's creator alone. */
const mayAskRewind = (): boolean => !!game && !tutorial && !replay && (!online || online.isCreator());
/** Why they cannot just now ('' if they can). Online, the creator's page has to be the one keeping the game: that page alone writes its record. */
function rewindWait(): string {
  if (online && !(online.inCharge() && online.mayAct())) return online.info.status === 'over' && !online.inCharge() ? 'This game is over and closed: it can be taken back only until its creator leaves it' : 'In a moment: your page is just taking the game up';
  return '';
}
/** Why there is no turn to pick now. (A rewind to the very start leaves none, and can still be taken back.) */
function rewindWhy(): string {
  return rewindWait() || (game!.standing().length ? '' : 'Nothing has been played yet');
}
/** The turns so far, each worked out once. */
let turnsSeen: { g: Game; turns: Turns } | null = null;
function turnsSoFar(): PastTurn[] {
  if (turnsSeen?.g !== game || !turnsSeen!.turns.follow(game!)) turnsSeen = { g: game!, turns: new Turns(game!) };
  return turnsSeen!.turns.list;
}
const rewindMark = '<svg class="bicon" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 3v10L1.8 8zM14.4 3v10L8.2 8z" fill="currentColor"/></svg>';
const rewindButton = (): string => { if (!mayAskRewind()) return ''; const why = rewindWhy(); return `<button id="rewind"${why ? ' disabled' : ''} title="${why || `Take the game back to an earlier turn, other heroes' turns included.${online ? ' Only you can: you created this game.' : ''}`}">${rewindMark} Rewind</button>`; };
function wireRewind(): void {
  const on = (what: string, fn: (el: HTMLElement) => void): void => app().querySelectorAll<HTMLElement>(what).forEach((el) => (el.onclick = () => { hideTips(); fn(el); }));
  on('#rewind', () => { rewinding = { to: null }; render(null); });
  on('[data-rewindclose]', () => { rewinding = null; render(null); scheduleAi(350); });
  on('[data-rewindlist]', () => { rewinding = { to: null }; render(null); });
  on('[data-rewindto]', (el) => { rewinding = { to: Number(el.dataset.rewindto) }; listOpened = Date.now(); render(null); });
  on('[data-rewindgo]', (el) => goBack(Number(el.dataset.rewindgo)));
  on('[data-rewindagain]', () => { forget(REWOUND); rewinding = { to: null }; render(null); });
  on('[data-rewindread]', () => { if (rewindLost()) forget(REWOUND); const r = rewound(game!, isComputer); if (r) rewindRead = rewindId(r.at); render(null); });
  on('[data-rewindback]', () => { const r = rewound(game!, isComputer); if (r && !r.back) goBack(r.at); });
}
function rewindPop(s: GameState): string {
  if (rewinding && !mayAskRewind()) rewinding = null;
  if (!rewinding) return '';
  return `<div class="rewindpop" data-key="rewind-pop">${rewindHtml(turnsSoFar(), {
    s, picked: rewinding.to, computer: isComputer, online: !!online, old: online?.olderPages() ?? [], away: awayNow(), wait: rewindWhy(),
    portrait: (pid) => heroPortrait(s.players[pid].hero, heroColor(s.players[pid].hero, pid), 34),
    player: (pid) => { const seat = online?.info.seats[pid]; return seat && seat.kind !== 'ai' && seat.who !== null ? seat.name : ''; },
  })}</div>`;
}
/** The players who are not here now, while a page of theirs may still be open from before games could be rewound. */
const OLD_PAGES_UNTIL = Date.UTC(2027, 0, 14);
function awayNow(): string[] {
  if (!online || Date.now() > OLD_PAGES_UNTIL) return [];
  const here = online.present();
  return [...new Set(online.info.seats.filter((x) => x.kind === 'remote' && x.who !== null && !here.has(x.who)).map((x) => x.name))];
}
/**
 * The creator's newest rewind, kept in their browser: a page left open from before games could be rewound cannot read
 * it, and once alone in the game goes on without it. The game is then what that page made of it, for everyone alike;
 * the creator, back in charge, is told so.
 */
const REWOUND = 'mw-rewound';
function rewindLost(): boolean {
  if (!online?.inCharge() || !online.mayAct() || !game) return false;
  try {
    const mine = JSON.parse(localStorage.getItem(REWOUND) ?? 'null') as { id: string; at: number; to: number } | null;
    if (mine?.id !== online.info.id) return false;
    const there = game.history.lines[mine.at]?.entry;
    return !(there?.type === 'rewind' && there.to === mine.to);
  } catch { return false; }
}
/** Who created the online game, as the others know them. */
function creatorName(): string {
  const seat = online!.info.seats.find((x) => x.kind !== 'ai' && x.who === online!.info.host);
  return seat?.name || "The game's creator";
}
const rewindId = (at: number): string => `${online?.info.id ?? slot?.id ?? ''}:${at}`;
/** What a rewind went back to, in words. Worked out once for each. */
let backWords = { id: '', words: '' };
function rewindTo(g: Game, r: { at: number; to: number; back: boolean }): string {
  const id = rewindId(r.at);
  if (backWords.id !== id) {
    const then = g.stoodAt(r.at + 1).state;
    const t = { to: r.to, pid: then.mindRead?.by ?? currentPlayerId(then) ?? 0, round: then.round, time: then.time, kind: then.bannerQueue?.length ? 'banners' : then.phase === 'tactics' ? 'tactic' : 'turn', steps: [], over: false, last: r.to } as PastTurn;
    backWords = { id, words: turnPlace(then, t) };
  }
  return backWords.words;
}
/** Everyone is told of a rewind, by a banner that stays until somebody plays or it is put away. */
function rewindBand(): string {
  if (!replay && !tutorial && rewindLost()) return `<div class="rewindband" role="alert" data-key="rewindband" data-rewindlost><b>Your rewind is gone</b><span>Somebody played on from a page that had not been reloaded, and it went on without the rewind. The game stands as you see it.</span><div><button data-rewindagain>Rewind again</button><button data-rewindread>OK</button></div></div>`;
  const r = game && !replay && !tutorial ? rewound(game, isComputer) : null;
  if (!r || rewindRead === rewindId(r.at)) return '';
  const who = !online ? '' : online.isCreator() ? 'You' : esc(creatorName());
  const what = r.back ? (who ? `${who} took the rewind back` : 'The rewind was taken back') : who ? `${who} rewound the game` : 'The game was rewound';
  const undo = !r.back && mayAskRewind() && !rewindWait() ? '<button data-rewindback title="Everything that was taken back is there again, as if nothing had happened">Take the rewind back</button>' : '';
  return `<div class="rewindband" role="status" data-key="rewindband"><b>${what}</b><span>${r.back ? 'The game goes on where it was before' : `Back to ${esc(rewindTo(game!, r))}`}</span><div>${undo}<button data-rewindread>OK</button></div></div>`;
}
/** Take the game back to where it stood after so many lines of its history. */
function goBack(to: number): void {
  if (!game || !mayAskRewind() || rewindWait() || !game.mayRewind(to)) return;
  if (online) { try { localStorage.setItem(REWOUND, JSON.stringify({ id: online.info.id, at: game.history.lines.length, to })); } catch { /* not kept */ } }
  game.rewind(to);
  online?.local({ type: 'rewind', to });
  afterRewind();
}
/** The game on screen has been taken back: everything the screen kept of the moves that went is forgotten. */
function afterRewind(): void {
  const g = game!;
  const was = { slot, viewer, map: { ...view }, early };
  show(g);
  slot = was.slot;
  early = was.early;
  viewer = was.viewer;
  view = was.map;
  // (What was settled, passed over, hidden or read in a fight belongs to that fight, which may now be fought again.)
  accepted = { key: '', set: new Map() };
  skipped = { key: '', phase: 'ranged', set: new Set() };
  confirming = null;
  sharing = null;
  combatHidden = '';
  phaseShown = '';
  readFight('');
  rewardHidden = null;
  levelSkill = null;
  rewardUnit = null;
  preparing = false;
  prepSeen = '';
  announced = '';
  tabNeed = '';
  dropChoice();
  turnsLost = new Set();
  firstLine(g.history.start);
  relive(g, true);
  const r = rewound(g, isComputer);
  if (r) log.push(`${online ? creatorName() : 'The players'} ${r.back ? 'took the rewind back: the game goes on where it was' : `rewound the game to ${rewindTo(g, r)}`}`);
  seatViewer();
  hideTips();
  render();
}

/** What the session asks of the screen. */
const hooks: Hooks = {
  load(g: Game) {
    show(g);
    if (online) relive(g);
    firstLine(g.state);
    seatViewer();
    render();
  },
  apply(entry: Entry): number {
    if (entry.type === 'undo') {
      const moves = [...game!.moves];
      const taken = game!.undo(entry);
      retrace(game!, taken);
      unsay(moves.slice(taken.index), game!.moves.slice(taken.index));
      selectedCard = null;
      if (!replay) render();
      return 0;
    }
    if (entry.type === 'rewind') {
      // (A replay being watched may be of a turn that is gone: it ends.)
      game!.rewind(entry.to);
      afterRewind();
      return 0;
    }
    if (!replay) return perform(entry, true);
    // While a replay is being watched the game goes on behind it, to be found as it stands when the replay ends.
    const before = game!.state;
    const pid = currentPlayerId(before)!;
    const text = describeFor(entry, before);
    game!.act(entry);
    say(before, entry, game!.state);
    remember(before, entry, game!.state, pid, text, 'handIndex' in entry ? before.players[pid].hand[entry.handIndex] : undefined);
    return 0;
  },
  changed() {
    if (!online) return drawGameList();
    seatViewer();
    if (!replay) render();
  },
};

/** Go into an online game: its lobby, or the game itself if it has begun. */
function enterOnline(session: Session): void {
  online = session;
  // The AI heroes play as strong as the game's creator chose, whichever page runs them.
  if (session.info.ai) aiOptions = { playouts: session.info.ai, maxMs: session.info.ai > 200 ? 3000 : 800 };
  game = null;
  rejoin = null;
  try { localStorage.setItem(ONLINE, JSON.stringify({ id: session.info.id, role: session.role })); } catch { /* a reload will not find its way back by itself */ }
  if (session.game) hooks.load(session.game);
  else render();
}

/** Leave the online game for the setup screen; it goes on without this player. Its creator may also delete it for everyone. */
function leaveOnline(remove = false, redraw = true): void {
  const was = online;
  online = null;
  game = null;
  forget(ONLINE);
  if (aiTimer) clearTimeout(aiTimer);
  if (was) { if (remove) void was.end(); else was.leave(); }
  if (redraw) render();
}

/** Every game this page knows of: those on record, and those whose host is here now and says so. */
function listed(): GameInfo[] {
  const all = new Map(games.map((g) => [g.id, g]));
  for (const p of net?.peers() ?? []) {
    const info = p.beacon?.host !== undefined ? p.beacon.info : undefined;
    if (info && info.host === p.key && (all.get(info.id)?.rev ?? -1) < info.rev) all.set(info.id, info);
  }
  // Every game not finished (there are only so many), and the newest finished ones.
  const sorted = [...all.values()].sort((a, b) => b.created - a.created);
  return [...sorted.filter((g) => g.status !== 'over'), ...sorted.filter((g) => g.status === 'over').slice(0, 4)];
}

const hostName = (g: GameInfo): string => g.seats.find((s) => s.kind === 'local')?.name ?? 'Someone';

/** At most this many online games on the page that are not finished. */
const MAX_ONLINE = 6;
const openGames = (): number => games.filter((g) => g.status !== 'over').length;

const hostHint = (): string => `${net!.mayHost() ? `To start an online game, set one or more heroes above to <b>Online player</b> and start. ${others()} can then take those seats. A game goes on whoever comes and goes: anyone with a seat can come back to it at any time, and only you can delete it.${openGames() >= MAX_ONLINE ? ` There is room for ${MAX_ONLINE} unfinished online games, and there are that many now.` : ''}` : 'When someone starts an online game on this page, it appears here for you to join.'}${net!.live ? '' : ' This page cannot reach the other players right now, so games can only be watched.'}`;

/** The games that can be joined, on the setup screen. Redrawn only when the list itself changes. */
function drawGameList(): void {
  const el = document.getElementById('gamelist');
  if (!el || !net) return;
  // Whether this viewer may host can become known a moment after the screen is first drawn.
  const may = net.mayHost();
  document.querySelectorAll<HTMLSelectElement>('#rows select.ctl').forEach((sel) => {
    const option = sel.querySelector('option[value="remote"]');
    if (may && !option) sel.insertAdjacentHTML('beforeend', '<option value="remote">Online player</option>');
    else if (!may && option) { if (sel.value === 'remote') sel.value = 'human'; option.remove(); }
  });
  const hint = document.getElementById('hosthint');
  if (hint && hint.innerHTML !== hostHint()) hint.innerHTML = hostHint();
  // Who is in each game now (this tab aside).
  const there = new Map<string, Set<string>>();
  for (const p of net.peers()) if (p.beacon && !(p.me && p.sameTab)) { if (!there.has(p.beacon.g)) there.set(p.beacon.g, new Set()); there.get(p.beacon.g)!.add(p.key); }
  const full = document.getElementById('onlinefull');
  if (full && openGames() < MAX_ONLINE) full.textContent = '';
  const rows = listed().map((g) => {
    const own = g.host === net!.key;
    const seat = g.seats.findIndex((s) => s.kind !== 'ai' && s.who === net!.key);
    const open = g.seats.map((s, i) => (s.kind === 'remote' && s.who === null ? i : -1)).filter((i) => i >= 0);
    const state = g.status === 'lobby' ? 'gathering players' : g.status === 'playing' ? 'in play' : 'finished';
    const n = there.get(g.id)?.size ?? 0;
    const who = n ? ` · ${n} there now` : g.status === 'over' ? '' : ' · nobody there right now';
    const go = own || seat >= 0
      ? `<button class="primary" data-game="${g.id}" data-do="join">${g.status === 'lobby' ? 'Back to the lobby' : g.status === 'over' ? 'Look at it' : seat >= 0 ? `Continue as ${esc(g.seats[seat].hero)}` : 'Open'}</button>`
      : `${g.status !== 'over' && net!.live ? open.map((i) => `<button class="primary" data-game="${g.id}" data-do="join" data-seat="${i}">Join as ${esc(g.seats[i].hero)}</button>`).join('') : ''}<button data-game="${g.id}" data-do="join">Watch</button>`;
    const buttons = `${go}${own ? `<button data-game="${g.id}" data-do="remove" title="Delete this game for everyone">Delete</button>` : ''}`;
    return `<div class="gamerow"><div><b>${own ? 'Your game' : `${esc(hostName(g))}'s game`}</b> <span class="dim">· ${state}${who}</span><br><span class="dim">${g.seats.map((s) => `${esc(s.hero)} (${s.kind === 'ai' ? 'AI' : s.kind === 'remote' && s.who === null ? 'open' : esc(s.name)})`).join(', ')}</span></div><div class="bar">${buttons}</div></div>`;
  }).join('') || '<p class="dim">No online games at the moment.</p>';
  if (rows === listShown) return;
  listShown = rows;
  el.innerHTML = rows;
  el.querySelectorAll<HTMLElement>('[data-game]').forEach((b) => {
    const go = () => {
    const g = listed().find((x) => x.id === b.dataset.game);
    if (!g || !net) return;
    if (b.dataset.do === 'remove') { void net.removeGame(g.id).catch(() => {}); return; }
    const session = Session.join(net, hooks, g, nick);
    if (b.dataset.seat !== undefined) session.take(Number(b.dataset.seat), nick);
    enterOnline(session);
    };
    if (b.dataset.do === 'remove') twice(b, go);
    else b.onclick = go;
  });
}

// ---------------------------------------------------------------- the visitor's invite code (the game's own site)

let accountShown = '';
/** Whether the visitor's own code is on screen: it is as good as a password, so it is shown only when asked for. */
let codeShown = false;
/** The code just made for someone, to be handed to them. */
let madeCode: { name: string; code: string } | null = null;

/** Who the visitor is on the game's own site: where to enter an invite code, and for the owner, who has one. */
function drawAccount(): void {
  const el = document.getElementById('account');
  const a = account;
  if (!el || !a) return;
  const note = a.note ? `<p class="warn">${esc(a.note)}</p>` : '';
  let html = '';
  if (a.state === 'offline') {
    html = '<p class="dim">Online play cannot be reached right now. Check your connection, then reload the page.</p>';
  } else if (a.state === 'setup') {
    html = `<p class="dim">Nobody has set this site up for online play yet. Whoever does becomes its owner, the one who hands out invite codes.</p>
      <div class="row">Your name <input id="ownername" size="14" maxlength="30" value="${esc(nick)}"> <button class="primary" id="claimsite">Set up online play</button></div>${note}`;
  } else if (a.state === 'out') {
    html = `<p class="dim">Online play here is by invitation. Enter the invite code you were given: once on each device you play on.</p>
      <div class="row">Invite code <input id="invitecode" size="14" maxlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCDE-FGH23"> <button class="primary" id="entercode">Enter</button></div>${note}`;
  } else if (a.state === 'in' && a.me) {
    const mine = codeShown ? `Your invite code is <b class="code">${esc(showCode(a.me.code))}</b>. Enter it on another device to play there as the same player. Anyone who has it can play as you. <button id="hidecode">Hide</button>`
      : '<button id="showcode" title="Your code lets you play on another device as the same player">Show my invite code</button>';
    const made = madeCode ? `<p class="made">The code for <b>${esc(madeCode.name)}</b> is <b class="code">${esc(showCode(madeCode.code))}</b> <button data-copycode="${esc(showCode(madeCode.code))}">Copy</button><br><span class="dim">Send it to them with the address of this page. They enter it under Play online.</span></p>` : '';
    const list = a.me.admin ? `<details class="players"${document.querySelector('details.players')?.hasAttribute('open') || madeCode ? ' open' : ''}><summary>Players and invite codes (${a.players.length})</summary>
        ${a.players.map((p) => `<div class="gamerow"><div><b>${esc(p.name)}</b>${p.admin ? ' <span class="dim">· owner</span>' : ''}<br><span class="code dim">${esc(showCode(p.code))}</span></div><div class="bar"><button data-copycode="${esc(showCode(p.code))}">Copy code</button>${p.code === a.me!.code ? '' : `<button data-dropcode="${esc(p.code)}" title="This code stops working at once">Remove</button>`}</div></div>`).join('')}
        <div class="row">Invite someone <input id="newplayer" size="14" maxlength="30" placeholder="their name"> <button id="addplayer">Make a code</button></div>${made}</details>` : '';
    html = `<p class="dim">You are here as <b>${esc(a.me.name)}</b>. ${mine} <button id="forgetcode" title="Stop being this player in this browser. Your code still works, here and elsewhere">Sign out on this device</button></p>${list}${note}`;
  }
  if (html === accountShown) return;
  accountShown = html;
  // What the visitor is in the middle of typing stays as it is.
  const at = document.activeElement instanceof HTMLInputElement && el.contains(document.activeElement) ? document.activeElement : null;
  const typed = at ? { id: at.id, value: at.value } : null;
  el.innerHTML = html;
  if (typed) { const back = document.getElementById(typed.id) as HTMLInputElement | null; if (back) { back.value = typed.value; back.focus(); } }
  const on = (id: string, fn: () => void): void => { const b = document.getElementById(id); if (b) b.onclick = fn; };
  const field = (id: string): string => (document.getElementById(id) as HTMLInputElement | null)?.value ?? '';
  const enterOn = (id: string, button: string): void => { const f = document.getElementById(id); if (f) f.onkeydown = (e) => { if (e.key === 'Enter') document.getElementById(button)?.click(); }; };
  on('claimsite', () => { const name = field('ownername'); if (name && !nick) { nick = name.slice(0, 20); try { localStorage.setItem('mw-nick', nick); } catch { /* not kept */ } } void a.claimOwner(name); });
  on('entercode', () => { void a.enter(field('invitecode')); });
  on('showcode', () => { codeShown = true; drawAccount(); });
  on('hidecode', () => { codeShown = false; drawAccount(); });
  on('forgetcode', () => { codeShown = false; madeCode = null; void a.forget(); });
  on('addplayer', () => {
    const name = field('newplayer').trim();
    if (!name) return;
    void a.addPlayer(name).then((code) => {
      madeCode = code ? { name, code } : null;
      if (!code) a.note = 'The code could not be made just now. Try again in a moment.';
      const f = document.getElementById('newplayer') as HTMLInputElement | null;
      if (f) { f.value = ''; f.blur(); }
      drawAccount();
    });
  });
  enterOn('invitecode', 'entercode');
  enterOn('ownername', 'claimsite');
  enterOn('newplayer', 'addplayer');
  el.querySelectorAll<HTMLButtonElement>('[data-copycode]').forEach((b) => {
    b.onclick = () => { void Promise.resolve().then(() => navigator.clipboard.writeText(b.dataset.copycode!)).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = 'Select the code and copy it'; }); };
  });
  el.querySelectorAll<HTMLButtonElement>('[data-dropcode]').forEach((b) => twice(b, () => { if (madeCode?.code === b.dataset.dropcode) madeCode = null; void a.removePlayer(b.dataset.dropcode!); }));
}

// ---------------------------------------------------------------- the list of saved games

/** How long ago, in words. */
function ago(t: number): string {
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  if (h < 48) return 'yesterday';
  return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}

/** The saved games on the first screen, each with Continue and Delete. Drawn again as the store answers. */
function drawSaveList(): void {
  const el = document.getElementById('savelist');
  if (!el) return;
  const entries = saves.list();
  const who = (m: SaveMeta): string => m.players.map((p) => (p.ai ? `${esc(p.hero)} <span class="dim">(AI)</span>` : `${esc(p.name)} <span class="dim">(${esc(p.hero)})</span>`)).join(', ');
  const all = entries.map(({ meta: m, remote }) => {
    const here = saves.online && saves.state === 'ready' && !remote ? ' · <span title="Not yet saved online: it will be the next time this page can reach the store">in this browser only</span>' : '';
    const bad = broken.has(m.id) ? '<br><span class="warn">This game was saved by an older version of this game and cannot be continued.</span>' : '';
    return `<div class="gamerow keptgame" data-slot="${esc(m.id)}"><div><b>${who(m)}</b><br><span class="dim">Round ${m.round} of ${m.totalRounds} · last played ${ago(m.updated)}${here}</span>${bad}</div>`
      + `<div class="bar"><button class="primary" data-save="${esc(m.id)}" data-do="continue"${broken.has(m.id) ? ' disabled' : ''}>Continue</button><button data-save="${esc(m.id)}" data-do="delete">Delete</button></div></div>`;
  });
  // The newest game is ready to continue; the others fold under one line, so the first screen fits (G76).
  const rows = all.length > 1 ? `${all[0]}<details class="moresaves"><summary>${all.length - 1} more saved game${all.length === 2 ? '' : 's'}</summary>${all.slice(1).join('')}</details>` : all.join('');
  const where = saves.state === 'loading' ? '<p class="dim">Looking for the games you saved on other devices…</p>'
    : saves.state === 'slow' || saves.state === 'failed' ? '<p class="dim">The games you saved on other devices cannot be reached right now. These are the ones kept in this browser.</p>'
    : !saves.online && entries.length ? '<p class="dim">Saved in this browser only.</p>' : '';
  const note = saveNote || saves.trouble;
  const html = entries.length || note || saves.state === 'loading' ? `<h2>Your saved games</h2>${note ? `<p class="warn">${esc(note)}</p>` : ''}${rows}${where}` : '';
  if (html === savesShown) return;
  savesShown = html;
  el.innerHTML = html;
  el.querySelectorAll<HTMLButtonElement>('[data-save]').forEach((b) => {
    const id = b.dataset.save!;
    if (b.dataset.do === 'delete') {
      twice(b, () => {
        void saves.remove(id);
        if (keptGame()?.id === id) { forget(SAVE); keptState = null; }
      });
    } else {
      b.onclick = () => { b.disabled = true; void openSave(id); };
    }
  });
}

/** Continue a saved game from the list. */
async function openSave(id: string): Promise<void> {
  const file = await saves.load(id);
  if (game || online) return;
  const kept = file ? readKept(file.kept) : null;
  if (kept && file) {
    try { continueGame({ ...kept, id, created: kept.created ?? file.meta.created }); saveNote = ''; return; } catch { game = null; }
  }
  broken.add(id);
  render();
}

/** A saved game, as a file to keep or to carry to another computer. No button calls this now: every game saves itself
 * (Sam, 2026-12-28: "Keep the backend code, just remove the buttons"). */
export async function exportSave(id: string): Promise<void> {
  const file = await saves.load(id);
  if (!file) { saveNote = 'That game could not be read, so it was not exported.'; savesShown = ''; drawSaveList(); return; }
  const data = JSON.stringify({ format: 'magic-wonder-save', v: 1, exported: new Date().toISOString(), meta: file.meta, kept: file.kept });
  const stamp = new Date(file.meta.updated).toISOString().slice(0, 10);
  const filename = `Mage Knight - ${file.meta.players.map((p) => p.hero).join(' vs ')} - round ${file.meta.round} - ${stamp}.json`.replace(/[^A-Za-z0-9 ._-]/g, '');
  const claude = (globalThis as { claude?: { use?: (n: string) => unknown } }).claude;
  const downloads = typeof claude?.use === 'function' ? await Promise.resolve().then(() => claude.use!('downloads')).catch(() => null) as { save(r: { filename: string; data: string }): Promise<unknown> } | null : null;
  if (downloads) {
    try { await downloads.save({ filename, data }); } catch (e) {
      const code = (e as { code?: string } | null)?.code;
      if (code !== 'declined') { saveNote = 'The file could not be saved from here. Try again in a moment, or from a browser on a computer.'; savesShown = ''; drawSaveList(); }
    }
    return;
  }
  // The game opened on its own, outside the shared page: the browser saves the file.
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** Open a game from a file made by `exportSave`. It goes on in a slot of its own, beside the game it came from. No
 * button calls this now either. */
export async function importSave(f: File): Promise<void> {
  let x: unknown = null;
  try { x = JSON.parse(await f.text()); } catch { /* not JSON */ }
  const raw = (x as { format?: unknown; kept?: unknown } | null)?.format === 'magic-wonder-save' ? (x as { kept: unknown }).kept : x;
  const kept = readKept(raw);
  if (game || online) return;
  if (kept) {
    try { continueGame({ ...kept, id: newSaveId(), created: Date.now() }); saveNote = ''; return; } catch { game = null; }
  }
  saveNote = `${f.name} is not a Mage Knight saved game, or it was saved by an older version of the game that cannot continue it.`;
  render();
}

/** Before an online game begins: who has which seat. */
function renderLobby(): void {
  const s = online!;
  // The lobby is the creator's: they seat the players and start the game.
  const host = s.role === 'host' && s.isCreator();
  const here = s.present();
  const mySeat = s.mySeat();
  // Each online seat says plainly whether someone has taken it, and whether they are here now.
  const state = (seat: Seat): string => {
    if (seat.kind !== 'remote') return '';
    if (seat.who === null) return '<span class="chip seatstate open" title="Nobody has taken this seat yet">Open — waiting for a player</span>';
    if (seat.who === net!.key) return '<span class="chip seatstate joined">Taken by you</span>';
    return here.has(seat.who) ? '<span class="chip seatstate joined" title="This player is in the lobby now">✓ Taken · here</span>' : '<span class="chip seatstate away" title="This player took the seat but has left the lobby for now">Taken · away</span>';
  };
  const rows = s.info.seats.map((seat, i) => {
    const who = seat.kind === 'ai' ? '<span class="dim">AI</span>' : seat.kind === 'local' ? `<b>${esc(seat.name)}</b> <span class="dim">· host</span>`
      : seat.who === null ? '' : `<b>${esc(seat.name)}</b>`;
    const label = seat.kind === 'remote' && seat.who !== null ? `Online: ${esc(seat.name)}` : 'Online player';
    const act = host ? `<select data-seat="${i}"><option value="remote"${seat.kind === 'remote' ? ' selected' : ''}>${label}</option><option value="ai"${seat.kind === 'ai' ? ' selected' : ''}>AI</option><option value="local"${seat.kind === 'local' ? ' selected' : ''}>This screen</option></select>`
      : seat.kind === 'remote' && seat.who === null && net!.live ? `<button class="primary" data-take="${i}">Take this seat</button>` : i === mySeat ? '<button data-take="-1">Give it up</button>' : '';
    return `<div class="row${seat.kind === 'remote' ? (seat.who === null ? ' seatopen' : ' seattaken') : ''}"><span class="fig">${heroStanding(seat.hero, heroColor(seat.hero, i), 78)}</span><span class="seatname"><b>${esc(seat.hero)}</b><br>${who}${who && state(seat) ? ' ' : ''}${state(seat)}</span>${act}</div>`;
  }).join('');
  // Before the start: how many online seats are filled, and what becomes of the rest.
  const remote = s.info.seats.filter((x) => x.kind === 'remote');
  const open = remote.filter((x) => x.who === null).length;
  const tally = !remote.length ? '' : open === 0
    ? `<p class="seattally ready">✓ ${remote.length === 1 ? 'The online seat is taken' : `All ${remote.length} online seats are taken`}.${remote.some((x) => x.who !== null && x.who !== net!.key && !here.has(x.who)) ? ' Someone is away from the lobby right now.' : ''}</p>`
    : `<p class="seattally">${remote.length - open} of ${remote.length} online seat${remote.length === 1 ? '' : 's'} taken. ${host ? `${open === 1 ? 'The open seat goes' : `The ${open} open seats go`} to the AI if you start now.` : `${open === 1 ? 'The open seat goes' : `The ${open} open seats go`} to the AI if the game starts before someone takes ${open === 1 ? 'it' : 'them'}.`}</p>`;
  const trouble = host && s.saveTrouble ? '<p class="warn">This game cannot be saved to the shared page, so nobody else can see it. Only the page\'s owner, or someone they have let edit it, can start an online game. Ask them to start one, and join it.</p>' : '';
  app().innerHTML = `<div class="setup lobby"><h1>Online game</h1><p class="dim">${host ? `${others()} will find this game under <b>Play online</b> and can take an open seat. Seats nobody has taken when you start are played by the AI.` : s.gone ? 'The game\'s creator has deleted this game.' : mySeat >= 0 ? 'You have a seat. The game begins when its creator starts it.' : 'Take an open seat to play, or stay to watch.'}</p>
    ${trouble}${s.note ? `<p class="warn">${esc(s.note)}</p>` : ''}<div id="rows">${rows}</div>${tally}
    <p>${host ? `<button class="primary" id="go"${trouble ? ' disabled' : ''}>Start the game</button> <button id="quit" title="Come back to the lobby later from Play online">Leave for now</button> <button id="cancel">Cancel the game</button>` : '<button id="quit">Leave</button>'} <span class="dim">${esc(s.status())} · ${here.size} here</span></p></div>`;
  app().querySelectorAll<HTMLSelectElement>('select[data-seat]').forEach((el) => (el.onchange = () => s.setSeat(Number(el.dataset.seat), el.value as Seat['kind'])));
  app().querySelectorAll<HTMLElement>('[data-take]').forEach((el) => (el.onclick = () => s.take(Number(el.dataset.take), nick)));
  const on = (id: string, fn: () => void) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('go', () => s.start());
  on('cancel', () => leaveOnline(true));
  on('quit', () => leaveOnline());
}

/** For a button that cannot be taken back: the first click asks, the second within a few seconds does it. */
function twice(el: HTMLElement, fn: () => void): void {
  el.onclick = () => {
    if (el.dataset.sure) return fn();
    const was = el.textContent;
    el.dataset.sure = '1';
    el.textContent = 'Click again to confirm';
    setTimeout(() => { if (el.isConnected) { delete el.dataset.sure; el.textContent = was; } }, 4000);
  };
}

// An online game has no panel of its own beside the map (Sam, 2026-12-30: "remove the online panel on the side, I don't
// see a reason for it"). Leave stands in the top bar where Menu does in other games, with what else only this game can
// do under Game; who plays each hero, and who is away, is in the Heroes panel, and who is waited for in the turn line.

/** The online game whose Game menu is open, or none. */
let gameMenu: string | null = null;

/** What the Game menu holds: who plays each hero, and deleting the game, both the creator's alone. Nothing for anyone else. */
function onlineMenu(): string {
  const s = online!;
  if (!s.isCreator()) return '';
  // The creator has the say over the seats once their page keeps the game (a few seconds after they come back).
  const seats = s.role === 'host' ? s.info.seats.map((seat, i) => `<div class="bar seatrow"><span>${esc(game!.state.players[i].name)}</span><select data-seat="${i}" title="Who plays this hero"><option value="remote"${seat.kind === 'remote' ? ' selected' : ''}>${seat.kind === 'remote' && seat.who ? esc(seat.name) : 'Open seat'}</option><option value="ai"${seat.kind === 'ai' ? ' selected' : ''}>AI</option><option value="local"${seat.kind === 'local' ? ' selected' : ''}>This screen</option></select></div>`).join('') : '';
  return `${seats}<div class="bar"><button id="endgame" title="Delete the game for everyone. Only you can: you created it.">Delete it for everyone</button></div>`;
}

/** The Game menu opens under its button, wherever that stands in the bar, and is moved to the left where it would run out of the window. */
function placeGameMenu(): void {
  const pop = document.querySelector<HTMLElement>('.gamepop');
  const over = pop ? pop.getBoundingClientRect().right - (document.documentElement.clientWidth - 12) : 0;
  if (pop && over > 0) pop.style.left = `${-over / textScale()}px`;
}

/** The online game's buttons in the top bar. */
function onlineButtons(): string {
  const menu = onlineMenu();
  const open = !!menu && gameMenu === online!.info.id;
  return `${menu ? `<span class="gamewrap"><button id="gamemenu" aria-expanded="${open}" title="More about this online game">Game ▾</button>${open ? `<div class="gamepop" role="group" aria-label="This online game">${menu}</div>` : ''}</span>` : ''}<button id="quit" title="The game goes on without you; come back to it at any time from Play online">Leave</button>`;
}

/**
 * A short line in the top bar, only while there is something to say: the connection is in trouble, or the game has a
 * note for the player (a move that did not arrive). `told`: the turn line beside it says how the connection stands.
 */
function onlineNotice(told: boolean): string {
  const s = online!;
  const trouble = !told && !s.healthy() && (s.gone || s.info.status !== 'over') ? s.status() : '';
  const words = [trouble, s.note].filter(Boolean).map(esc).join('. ');
  return words ? `<span class="chip bad onlinenote" role="status">${words}</span>` : '';
}

function wireOnline(): void {
  const s = online!;
  app().querySelectorAll<HTMLSelectElement>('select[data-seat]').forEach((el) => (el.onchange = () => s.setSeat(Number(el.dataset.seat), el.value as Seat['kind'])));
  const on = (id: string, fn: () => void) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('quit', () => leaveOnline());
  const end = document.getElementById('endgame');
  if (end) twice(end, () => leaveOnline(true));
}

// Esc puts the space panel away.
if (typeof document !== 'undefined') {
  // The warning of what cannot be undone: Esc goes back, and Enter only presses the button it stands on.
  document.addEventListener('keydown', (e) => {
    const back = document.querySelector<HTMLElement>('.lockpop [data-lockback]');
    if (!back || document.getElementById('encyclopedia')) return;
    if (e.key === 'Escape') { e.stopImmediatePropagation(); back.click(); }
    else if (e.key === 'Enter' && !(e.target as Element | null)?.closest?.('.lockpop')) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true);
  // Esc puts the reward pop-up away too; it comes back from its button.
  document.addEventListener('keydown', (e) => {
    const pop = document.querySelector<HTMLElement>('.rewardpop [data-rewardhide], .fightpop [data-fightok]');
    if (e.key === 'Escape' && pop && !document.getElementById('encyclopedia')) { e.stopImmediatePropagation(); pop.click(); }
  }, true);
  document.addEventListener('keydown', (e) => {
    const close = e.key === 'Escape' && !document.getElementById('encyclopedia') ? document.querySelector<HTMLElement>('.rewindpop [data-rewindclose]') : null;
    if (close) { e.stopImmediatePropagation(); close.click(); }
  }, true);
  // The online game's menu in the top bar.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && gameMenu !== null && document.querySelector('.gamepop') && !document.getElementById('encyclopedia')) { e.stopImmediatePropagation(); gameMenu = null; render(null); }
  }, true);
  // While a replay is open, the arrow keys step back and on (G57).
  document.addEventListener('keydown', (e) => {
    if (!replay || e.altKey || e.ctrlKey || e.metaKey || (e.target as Element | null)?.closest?.('input, select, textarea')) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); replayControl('prev'); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); replayControl('next'); }
  });
  // The panel of decisions: Esc puts it all back, Enter does what the last button says (a button in hand acts for itself).
  document.addEventListener('keydown', (e) => {
    if (!game || replay || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') {
      if (glory && glory.index !== null) { glory.index = null; render(null); return; }
      const close = document.querySelector<HTMLElement>('.cardpanel [data-closechoices], .panelbar [data-closechoices], .mapbanner [data-closechoices], [data-gloryclose], [data-keepplaying]');
      if (close) { e.stopImmediatePropagation(); hideTips(); close.click(); }
    } else if (e.key === 'Enter' && (e.target === document.body || (e.target as Element | null)?.closest?.('.cardpanel .opt'))) {
      const go = document.querySelector<HTMLElement>('.cardpanel [data-panelgo]');
      if (go) { e.preventDefault(); go.click(); }
    }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && game && preparing) { preparing = false; render(null); return; } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && game && daring !== null) { daring = null; render(null); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && game && asking !== null) { asking = null; render(null); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && game && (inspect || sideMenu !== null || payMenu !== null || pile || recruiting || buying || learningOpen)) { if (recruiting) recruiting = null; else if (buying) buying = null; else if (learningOpen) learningOpen = false; else if (pile) pile = null; else { inspect = null; sideMenu = null; payMenu = null; } render(replay ? null : 350); } });
  // A click anywhere else puts the Sideways menu away, and the online game's. Whatever was clicked acts first; the menu is redrawn away
  // only if that did not already redraw the screen.
  let shut = false;
  document.addEventListener('click', (e) => {
    const on = (e.target as HTMLElement | null)?.closest?.('.sidetab, .sidemenu, .paypop, [data-asks]');
    if (sideMenu !== null && !on) { sideMenu = null; shut = true; }
    if (payMenu !== null && !on) { payMenu = null; shut = true; }
    if (gameMenu !== null && !(e.target as Element | null)?.closest?.('.gamewrap')) { gameMenu = null; shut = true; }
  }, true);
  document.addEventListener('click', () => { if (shut && game && document.querySelector('.sidemenu, .paypop, .gamepop')) render(replay ? null : 350); shut = false; });
}

// The player's saved games, from the shared page's store if there is one; and whatever is waiting is sent before the page goes.
void saves.attach((globalThis as { claude?: unknown }).claude);
{
  const away = (): void => { keepGame(); void saves.flush(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') away(); });
  window.addEventListener('pagehide', () => { away(); online?.release(); });
}

// The desktop app (G91): installed from the Claude desktop app, the game shows its MK icon; where it can be installed,
// the first screen offers to. In a browser nothing changes: the namespace is absent and nothing is shown.
let installApp: (() => Promise<unknown>) | null = null;
void (async () => {
  try {
    const claude = (globalThis as { claude?: { use?: (n: string) => Promise<unknown> } }).claude;
    if (typeof claude?.use !== 'function') return;
    const desktop = await claude.use('desktop') as {
      app?: { dock?: { setIcon?: (url: string) => Promise<unknown> | unknown } };
      install?: { state(): Promise<string>; request(): Promise<unknown> };
    } | null;
    if (!desktop) return;
    try { await desktop.app?.dock?.setIcon?.(APP_ICON); } catch { /* the icon is a nicety */ }
    if (desktop.install && (await desktop.install.state()) === 'available') {
      installApp = () => desktop.install!.request();
      // Added to the first screen as it stands, so nothing the player has chosen there is redrawn away.
      const row = document.querySelector('.setupbtns');
      if (row && !row.querySelector('#installapp')) {
        const b = document.createElement('button');
        b.id = 'installapp';
        b.title = 'Install Mage Knight as an app on this computer, with its own window and icon';
        b.textContent = 'Install as app';
        b.onclick = () => { void installApp?.().catch(() => undefined); };
        row.append(' ', b);
      }
    }
  } catch { /* no desktop app here */ }
})();

// Find out whether there is anyone to play with. Until the answer comes, and if it is no, the game is as it always was.
let netStops: Array<() => void> = [];
/** Take up the connection to the other players, or its absence. On the game's own site it comes and goes with the visitor's invite code. */
function useNet(found: Net | null): void {
  if (netChecked && found === net) return;
  netStops.forEach((stop) => stop());
  netStops = [];
  // Whoever this page was playing as is no longer here.
  if (online && netChecked) leaveOnline(false, false);
  net = found;
  netChecked = true;
  games = [];
  listShown = '';
  if (net) {
    netStops.push(net.watchGames((list) => { games = list; if (!online) { rejoinOnline(); drawGameList(); } }));
    netStops.push(net.onPeers(() => { if (!online) { rejoinOnline(); drawGameList(); } }));
    // An online game that cannot be found again within a little while is given up on.
    if (rejoin) setTimeout(() => { if (rejoin) { rejoin = null; forget(ONLINE); if (!game && !online) render(); } }, 15000);
  } else if (rejoin) {
    rejoin = null;
    forget(ONLINE);
  }
  if (!game && !online) render();
}
if (account) {
  const heard = (): void => {
    if (account.state === 'loading') return;
    if (!netChecked || account.net !== net) useNet(account.net);
    else if (!game && !online) drawAccount();
  };
  account.onChange(heard);
  heard();
} else {
  void connect((globalThis as { claude?: unknown }).claude).then(useNet);
}

/** After a reload in the middle of an online game: go back into it as soon as it is seen again. */
function rejoinOnline(): void {
  if (!rejoin || !net || online || game) return;
  const g = listed().find((x) => x.id === rejoin!.id);
  if (!g) return;
  const role = rejoin.role;
  rejoin = null;
  void role;
  enterOnline(Session.join(net, hooks, g, nick));
}

// A game that was on screen when the page was last open is put back. Should that ever fail, it is not tried twice.
{
  let failed = false;
  try { failed = localStorage.getItem(RESTORING) !== null; } catch { /* no storage */ }
  if (failed) { forget(SAVE); forget(RESTORING); }
  const saved = failed || rejoin ? null : keptGame();
  // (An online game under way clears the lesson, so the two never both wait.)
  if (!failed && resumeLesson()) {
    // The lesson is back on screen; a saved game waits on the first screen as before.
  } else if (saved) {
    try { localStorage.setItem(RESTORING, '1'); } catch { /* no storage */ }
    try { continueGame(saved); forget(RESTORING); } catch { game = null; forget(SAVE); forget(RESTORING); render(); }
  } else {
    render();
  }
}
