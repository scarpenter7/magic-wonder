/**
 * Taking the game back to an earlier turn, other heroes' turns included (Sam, 2026-12-30: "an admin mode that allows
 * undoing of previous players turns"). Online it is the creator's alone; at one screen, whoever plays there. The turns
 * so far are listed, newest first; the one picked goes, with every turn after it, and all that goes is shown before
 * anything is done. The game's history keeps it all (`RewindEntry` in the engine), so it can be taken back in turn.
 */
import { CARDS, ENEMY, Game, SKILL, TACTICS, UNIT, currentPlayerId, type Action, type GameState, type PastLine } from '../engine';
import { SITE_INFO, kw } from './glossary';
import { cap, esc } from './text';

interface Step { action: Action; before: GameState; after: GameState }
/** One hero's turn, tactic choice, or Banners taken back between Rounds, as it stands in the game now. */
export interface PastTurn {
  /** Where in the history it begins: what the game goes back to. */
  to: number;
  pid: number; round: number; time: GameState['time'];
  kind: 'turn' | 'tactic' | 'banners';
  steps: Step[];
  /** The hero's turn is over: false for the one under way. */
  over: boolean;
  /** The newest line of the history that belongs to it. */
  last: number;
}

const kindOf = (s: GameState): PastTurn['kind'] => (s.bannerQueue?.length ? 'banners' : s.phase === 'tactics' ? 'tactic' : 'turn');
/** Whose turn a move belongs to: what the others give up to a Mind Read is part of its caster's. */
const turnOf = (s: GameState): number => s.mindRead?.by ?? currentPlayerId(s) ?? 0;

/** The turns of a game that still stand, oldest first, found by playing it once more; what is played after that is only added. */
export class Turns {
  readonly list: PastTurn[] = [];
  private again: Game;
  private start: GameState;
  /** How many of the standing lines are in, and the last of them. */
  private n = 0;
  private newest: PastLine | null = null;
  constructor(g: Game) { this.start = g.history.start; this.again = new Game(this.start); this.follow(g); }

  /** Take in what has been played since; false if the game no longer goes on from there (it was taken back to an earlier turn). */
  follow(g: Game): boolean {
    if (g.history.start !== this.start) return false;
    const lines = g.standing();
    if (this.n && lines[this.n - 1]?.line !== this.newest) return false;
    for (const { at, line } of lines.slice(this.n)) { this.add(at, line); this.n++; this.newest = line; }
    return true;
  }

  private add(at: number, line: PastLine): void {
    const { again, list: out } = this;
    if (line.entry.type === 'rewind') return;
    if (line.entry.type === 'undo') {
      const { index, replaced } = again.undo(line.entry);
      // (Undo stays within a turn, save for a die of Mana Steal in games of before 2026-12-28.)
      let gone = replaced;
      while (gone > 0 && out.length) {
        const t = out[out.length - 1];
        const cut = Math.min(gone, t.steps.length);
        t.steps.length -= cut;
        gone -= cut;
        if (gone > 0) out.pop();
      }
      const t = out[out.length - 1];
      if (t) { t.steps.push(...again.moves.slice(index)); t.last = at; close(t); }
      return;
    }
    const before = again.state;
    again.act(line.entry, true);
    const pid = turnOf(before);
    const kind = kindOf(before);
    let t = out[out.length - 1];
    if (!t || t.over || t.pid !== pid || t.kind !== kind || t.round !== before.round) out.push(t = { to: at, pid, round: before.round, time: before.time, kind, steps: [], over: false, last: at });
    t.steps.push({ action: line.entry, before, after: again.state });
    t.last = at;
    close(t);
  }
}
function close(t: PastTurn): void {
  const last = t.steps[t.steps.length - 1];
  if (!last) { t.over = false; return; }
  const { before, after } = last;
  const ended = t.steps.some((x) => x.action.type === 'endTurn' || x.action.type === 'finishTurn');
  t.over = !after.endOfTurn && !after.mindRead && (ended || kindOf(after) !== t.kind || currentPlayerId(after) !== t.pid || after.round !== before.round || after.turnIndex !== before.turnIndex);
}
export const pastTurns = (g: Game): PastTurn[] => new Turns(g).list;

/** A turn by its name: "Hedi's turn", "Hedi's tactic". */
export const turnName = (s: GameState, t: Pick<PastTurn, 'pid' | 'kind'>): string =>
  `${s.players[t.pid].name}'s ${t.kind === 'turn' ? 'turn' : t.kind === 'tactic' ? 'tactic' : 'Banners'}`;
/** Where the game goes back to: "before Hedi's turn in Round 2". */
export const turnPlace = (s: GameState, t: PastTurn): string => `before ${turnName(s, t)} in Round ${t.round}`;

const joined = (words: string[]): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const counted = (ids: string[], name: (id: string) => string): string => joined([...new Set(ids)].map((id) => { const n = ids.filter((x) => x === id).length; return n > 1 ? `${n} ${name(id)}` : name(id); }));
export const movesWord = (n: number): string => `${n} move${n === 1 ? '' : 's'}`;

/** What a turn came to, so that it can be told from the others: the fight, what was bought, Fame won. */
export function turnGist(t: PastTurn): string {
  const first = t.steps[0]?.before;
  const last = t.steps[t.steps.length - 1]?.after;
  if (!first || !last) return 'nothing done yet';
  const was = first.players[t.pid];
  const is = last.players[t.pid];
  const out: string[] = [];
  const foes = new Set<string>();
  const beaten: string[] = [];
  const hired: string[] = [];
  const got: string[] = [];
  let tiles = 0;
  let rested = false;
  let walked = 0;
  let cards = 0;
  let ends = false;
  for (const { action, before, after } of t.steps) {
    const c = after.combat;
    if (c) for (const e of c.enemies) foes.add(e.enemyId);
    const f = after.fought;
    if (f && f !== before.fought) beaten.push(...f.enemies.filter((e) => e.defeated).map((e) => e.enemyId));
    if (action.type === 'recruit') hired.push(before.offers.units[action.index]);
    if (action.type === 'explore') tiles++;
    if (action.type === 'move') walked++;
    if (action.type === 'rest') rested = true;
    if (action.type === 'chooseTactic') return TACTICS[before.time].find((x) => x.number === action.tactic)?.name ?? '';
    if (action.type === 'announceEndOfRound') ends = true;
    if (action.type === 'playCard') cards++;
  }
  // Cards and Skills that are the hero's now and were not before.
  const deck = (p: typeof was): string[] => [...p.hand, ...p.deck, ...p.discard, ...p.playArea, ...p.tacticStore];
  const had = deck(was);
  for (const id of deck(is)) { const i = had.indexOf(id); if (i >= 0) had.splice(i, 1); else if (id !== 'wound' && CARDS[id]) got.push(CARDS[id].name); }
  const skills = is.skills.filter((k) => !was.skills.some((x) => x.id === k.id)).map((k) => SKILL[k.id]?.name ?? k.id);
  const taken = Object.entries(last.hexes).filter(([k, h]) => h.owner === t.pid && first.hexes[k]?.owner !== t.pid && h.site).map(([, h]) => SITE_INFO[h.site!].name.toLowerCase());
  if (beaten.length) out.push(`beat ${counted(beaten, (id) => ENEMY[id].name)}`);
  else if (foes.size) out.push(`fought ${counted([...foes], (id) => ENEMY[id].name)}`);
  if (taken.length) out.push(`took ${joined(taken.map((x) => `a ${x}`.replace(/^a (?=[aeiou])/, 'an ')))}`);
  if (hired.length) out.push(`hired ${counted(hired, (id) => UNIT[id].name)}`);
  if (got.length || skills.length) out.push(`gained ${joined([...got, ...skills])}`);
  if (tiles) out.push(tiles === 1 ? 'explored a tile' : `explored ${tiles} tiles`);
  if (rested) out.push('rested');
  if (ends) out.push('announced the end of the Round');
  if (!out.length && walked) out.push('walked');
  if (!out.length && cards) out.push(cards === 1 ? 'played a card' : `played ${cards} cards`);
  const fame = is.fame - was.fame;
  if (fame > 0) out.push(`Fame +${fame}`);
  return cap(out.join(', '));
}

export interface RewindLook {
  s: GameState;
  /** The turn picked, by where it begins; null while the list is shown. */
  picked: number | null;
  computer: (pid: number) => boolean;
  portrait: (pid: number) => string;
  /** The person who plays this hero, where that is somebody else than the hero's name says. */
  player: (pid: number) => string;
  /** A game with other people in it, who will be told. */
  online: boolean;
  /** Who is in it on a page from before games could be rewound, and which players are away, whose page may be one. */
  old: string[]; away: string[];
  /** Why it cannot be done at this very moment ('' if it can). */
  wait: string;
}

/** The list of turns, or what goes if the one picked is gone back to. */
export function rewindHtml(turns: PastTurn[], o: RewindLook): string {
  const { s } = o;
  const at = o.picked === null ? -1 : turns.findIndex((t) => t.to === o.picked);
  const row = (t: PastTurn): string => { const gist = turnGist(t); return `<span class="rwwho">${o.portrait(t.pid)}</span><span class="rwtext"><b>${esc(turnName(s, t))}</b>${o.player(t.pid) ? ` <span class="rwplayer">${esc(o.player(t.pid))}</span>` : ''}${t.over ? '' : ' <i class="rwnow">under way</i>'}<small>${esc([movesWord(t.steps.length), gist].filter(Boolean).join(' · '))}</small></span>`; };
  // By Round, the newest first.
  const rounds = (list: PastTurn[], each: (t: PastTurn) => string): string => {
    const groups: PastTurn[][] = [];
    for (const t of [...list].reverse()) { const g = groups[groups.length - 1]; if (g && g[0].round === t.round) g.push(t); else groups.push([t]); }
    return groups.map((g) => `<section class="pstep"><h3><span class="ask">Round ${g[0].round}</span><small>${g[0].time === 'day' ? 'Day' : 'Night'}</small></h3><div class="rwlist">${g.map(each).join('')}</div></section>`).join('');
  };
  if (at < 0) {
    return `<div class="choices cardpanel rewind" data-rewindpanel role="dialog" aria-modal="true" aria-label="Rewind the game">
    <div class="phead2"><div><b>Rewind the game</b><small>Pick a turn to play again. The game goes back to where that turn began, and every turn after it goes too. You see all that goes before anything is done.</small></div><button data-rewindclose title="Leave the game as it is (Esc)">Close</button></div>
    <div class="psteps">${rounds(turns, (t) => `<button class="opt rwturn" data-rewindto="${t.to}">${row(t)}</button>`)}</div></div>`;
  }
  const goes = turns.slice(at);
  const back = goes[0];
  const moves = goes.reduce((n, t) => n + t.steps.length, 0);
  const whole = goes.length === 1 && !back.over;
  const people = [...new Set(goes.map((t) => t.pid))].filter((pid) => !o.computer(pid));
  const has = (names: string[], one: string, more: string): string => (names.length === 1 ? one : more);
  const warn = o.old.length ? [`${cap(joined(o.old))} ${o.old[0].startsWith('you') && o.old.length === 1 ? 'have' : has(o.old, 'has', 'have')} an older page open, which cannot follow a rewind and may even undo it. ${has(o.old, 'It has', 'They have')} to be reloaded first, with the Reload button.`] : [];
  if (o.away.length) warn.push(`${joined(o.away)} ${has(o.away, 'is', 'are')} not here now. A page left open since before December 30 has to be reloaded before it is played on.`);
  const tips = [
    'The same cards and dice come back if the same moves are made, so nobody can rewind for better luck. What has been seen stays seen.',
    ...(o.computer(back.pid) ? [`${s.players[back.pid].name} is played by the computer, which plays this turn again at once.`] : []),
    o.online ? 'Everyone in the game sees that you did this. You can take it back until someone plays.' : 'You can take it back until someone plays.',
  ];
  return `<div class="choices cardpanel rewind" data-rewindpanel data-rewindask role="alertdialog" aria-modal="true" aria-label="Go back to ${esc(turnPlace(s, back))}?">
    <div class="phead2"><div><b>Go back to ${esc(turnPlace(s, back))}?</b><small>${whole ? `Only what ${esc(s.players[back.pid].name)} has done this turn goes` : `${goes.length === 1 ? 'This turn goes' : `These ${goes.length} turns go`}`}: ${movesWord(moves)}${people.length > 1 ? `, by ${esc(joined(people.map((pid) => s.players[pid].name)))}${goes.some((t) => o.computer(t.pid)) ? ' and the computer' : ''}` : ''}.</small></div><button data-rewindclose title="Leave the game as it is (Esc)">Close</button></div>
    <ul class="ptips">${warn.map((x) => `<li class="old">${esc(x)}</li>`).join('')}${tips.map((x) => `<li>${kw(esc(x))}</li>`).join('')}</ul>
    <div class="psteps">${rounds(goes, (t) => `<div class="rwturn goes">${row(t)}</div>`)}</div>
    <div class="pfoot"><button data-rewindlist title="Pick another turn">◂ Another turn</button><span class="psum">${o.wait ? `<small>${esc(o.wait)}</small>` : ''}</span><button class="go" data-rewindclose>Leave it as it is</button><button class="primary go" data-rewindgo="${back.to}"${o.wait ? ' disabled' : ''}>Rewind ${movesWord(moves)}${o.old.length ? ' anyway' : ''}</button></div></div>`;
}

/**
 * The rewind that everyone is still to be told of: the newest one, as long as no person has made a move since (what the
 * computer played at once does not count). `at`: its line in the history; `back`: it took an earlier rewind back.
 */
export function rewound(g: Game, computer: (pid: number) => boolean): { at: number; to: number; back: boolean } | null {
  const { lines } = g.history;
  for (let i = lines.length - 1; i >= 0; i--) {
    const { entry, actor } = lines[i];
    if (entry.type === 'rewind') return { at: i, to: entry.to, back: lines[entry.to].entry.type === 'rewind' };
    if (actor === null || !computer(actor)) return null;
  }
  return null;
}
