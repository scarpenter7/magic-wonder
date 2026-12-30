/**
 * No Wound comes as a surprise (Sam, 2026-12-30, after a rival's Mana Exploit had given one for the green mana of
 * Refreshing Walk: "Add to the UI a clear explanation of taking wounds and a warning on spending mana. Find other
 * spells, cards, and skills that have this effect. This should not come as a surprise to the player").
 *
 * What is in force against a hero is shown while it is; what would cost a Wound says so where it is chosen, and is asked
 * about before it is done; and whoever has taken one is told why. Here are the words; main.ts says where they stand.
 * Fights are told by their own screen and summary, and Forced Withdrawal by the button that ends the turn.
 */
import { applyAction, currentPlayerId, manaTolls, tollsOf, woundsOf, type Action, type GameState, type ManaColor, type Payment, type Player, type Toll, type WoundCause, type WoundNote } from '../engine';
import { kw } from './glossary';
import { esc, payText } from './text';

const COLORS: ManaColor[] = ['red', 'blue', 'green', 'white', 'gold', 'black'];
const joined = (words: string[], and = 'and'): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${and} ${words.at(-1)}`);
const count = (n: number): string => (n === 1 ? 'a Wound' : `${n} Wounds`);
const cap = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);
const nameOf = (t: Pick<Toll, 'by'>): string => (t.by === 'exploit' ? 'Mana Exploit' : 'Mana Curse');

/** These sentences as HTML, their terms explained; the "Mana" of a name such as Mana Exploit is no term. */
export const explained = (words: string): string => kw(esc(words)).replace(/<span[^>]*>Mana<\/span>(?= (?:Exploit|Curse|Radiance|Meltdown)\b)/g, 'Mana');

/** A rival's Skill or Spell that gives this hero a Wound for using mana. */
export interface ManaRule {
  /** Tells one casting of it from another. */
  key: string;
  /** "Tovak's Mana Exploit". */
  name: string;
  /** What it asks, in short: "Any mana but red gives you a Wound". */
  short: string;
  /** All of it, with what has been paid already. */
  about: string;
  /** The colours that still cost a Wound now. */
  left: ManaColor[];
}
export function manaRules(s: GameState, p: Player, you = true): ManaRule[] {
  const out: ManaRule[] = [];
  const who = you ? 'you' : p.name;
  const costs = COLORS.filter((c) => manaTolls(s, p, c).length > 0);
  const e = s.center?.exploit;
  if (e && e.owner !== p.id) {
    const had = COLORS.filter((c) => e.hit[p.id]?.includes(c));
    out.push({
      key: `exploit ${e.owner} ${e.color}`,
      name: `${s.players[e.owner].name}'s Mana Exploit`,
      short: `Any mana but ${e.color}${had.length ? ` or ${joined(had, 'or')}` : ''} gives ${who} a Wound`,
      about: `Until ${s.players[e.owner].name}'s next turn, using mana of any colour but ${e.color} gives ${who} a Wound, once for each colour. Gold and black mana count as colours of their own.${had.length ? ` ${cap(who)} ${you ? 'have' : 'has'} taken the Wound for ${joined(had)} already, so using more ${joined(had, 'or')} mana is safe.` : ''}`,
      left: costs.filter((c) => c !== e.color && !had.includes(c)),
    });
  }
  const seen = new Set<string>();
  for (const c of s.curses ?? []) {
    if (c.owner === p.id || seen.has(c.color)) continue;
    seen.add(c.color);
    const had = (p.curseHits ?? []).includes(c.color);
    out.push({
      key: `curse ${c.owner} ${c.color}`,
      name: `${s.players[c.owner].name}'s Mana Curse`,
      short: had ? `${cap(c.color)} mana is safe again until ${you ? 'your' : `${p.name}'s`} turn ends` : `${cap(c.color)} mana gives ${who} a Wound`,
      about: `Until the Round ends, using ${c.color} mana gives ${who} a Wound, once a turn.${had ? ` ${cap(who)} ${you ? 'have' : 'has'} taken it this turn, so using more ${c.color} mana is safe until the turn ends.` : ''}`,
      left: had ? [] : [c.color],
    });
  }
  return out;
}

/** Whether using mana can cost this hero a Wound now. */
export const tolled = (s: GameState, p: Player): boolean => manaRules(s, p).some((r) => r.left.length > 0);

/** Every payment inside an action, in the order it is made. */
export function paymentsOf(a: Action): Payment[] {
  if ('ops' in a) return a.ops.flatMap((o) => (o.op === 'pay' ? [o.payment] : []));
  if ('pays' in a && a.pays) return a.pays;
  return a.type === 'buy' ? [a.payment, a.tax].filter((x): x is Payment => !!x) : [];
}
/** The Wounds that these payments cost, in words: "Tovak's Mana Exploit gives you a Wound for using green mana". */
export function tollWords(tolls: Toll[], s: GameState): string[] {
  const by = new Map<string, Toll[]>();
  for (const t of tolls) { const k = `${t.by} ${t.owner}`; by.set(k, [...(by.get(k) ?? []), t]); }
  return [...by.values()].map((ts) => `${s.players[ts[0].owner].name}'s ${nameOf(ts[0])} gives you ${count(ts.length)} for using ${joined(ts.map((t) => t.color))} mana`);
}
/** The same on a button that pays: "Gives you a Wound (Mana Exploit)". */
export const tollNote = (tolls: Toll[]): string => (tolls.length ? `Gives you ${count(tolls.length)} (${joined([...new Set(tolls.map(nameOf))])})` : '');
/** How many Wounds each of these ways of paying costs the hero whose turn it is. */
export function tollCount(s: GameState): ((pays: Payment[]) => number) | undefined {
  const pid = currentPlayerId(s);
  const p = pid === null ? undefined : s.players[pid];
  return p && tolled(s, p) ? (pays) => tollsOf(s, p, pays).length : undefined;
}

export interface WoundWarning {
  /** How many Wounds are certain. None: a die decides. */
  n: number;
  /** Why, each in a sentence. */
  why: string[];
  /** What the hero's hand comes to, or what the fight does. */
  then: string[];
}
const RISKS = new Set(['rollWound', 'rollWounds']);
/** What a rolled die would do, before it is rolled. The words are those of the warning before what cannot be undone. */
export const dieRisk = (n: number): string => (n === 1 ? 'A die is rolled: red or black gives you a Wound' : `${n} dice are rolled: each red or black gives you a Wound`);
const woundsIn = (p: Player): number => p.hand.filter((x) => x === 'wound').length;

/**
 * What these actions, one after another, cost the hero who takes them in Wounds, or may; null where they cost none.
 * `name`: what is played, in words. Never says how a die will fall.
 */
export function woundWarning(s: GameState, acts: Action[], name: string): WoundWarning | null {
  const pid = currentPlayerId(s);
  if (pid === null) return null;
  const notes: { cause: WoundCause }[] = [];
  let risk = 0;
  let t = s;
  let sure = true;
  try {
    for (const a of acts) {
      if (a.type === 'endTurn' || a.type === 'finishTurn') return null;
      if ('ops' in a) for (const o of a.ops) if (RISKS.has(o.op)) risk += o.op === 'rollWounds' ? o.n : 1;
      notes.push(...woundsOf(t, a).filter((w) => w.player === pid && w.cause.by !== 'die' && w.cause.by !== 'withdrawal'));
      const r = applyAction(t, a, true);
      if (r.irreversible) sure = false;
      t = r.state;
    }
  } catch { return null; }
  if (!notes.length && !risk) return null;
  const was = s.players[pid];
  const is = t.players[pid];
  const why = tollWords(notes.flatMap((x) => (x.cause.by === 'exploit' || x.cause.by === 'curse' ? [x.cause] : [])), s);
  const own = notes.filter((x) => x.cause.by === 'effect').length;
  if (own) why.push(`${name || 'What you play'} itself gives you ${count(own)}`);
  const lit = notes.flatMap((x) => (x.cause.by === 'radiance' ? [x.cause] : []));
  if (lit.length) why.push(`Mana Radiance gives you a Wound for each ${lit[0].color} crystal you hold: you have ${was.crystals[lit[0].color]}`);
  if (risk) why.push(dieRisk(risk));
  const then: string[] = [];
  // (What is drawn or rolled is not told beforehand.)
  if (sure && notes.length) {
    const [a, b] = [woundsIn(was), woundsIn(is)];
    const gone = a + notes.length - b;
    if (gone > 0) then.push(b ? `Its Healing takes ${gone} away again, which leaves ${b} in your hand` : 'Its Healing takes every Wound out of your hand again');
    const wait = is.healPoints - was.healPoints;
    if (wait > 0) then.push(`Healing ${wait} then waits for you to spend, on Wounds in your hand or on a wounded Unit`);
  }
  if (t.combat?.knockedOut && s.combat && !s.combat.knockedOut) then.push(`That is as many Wounds as you can take in one fight: you are knocked out, and lose every other card in your hand`);
  return { n: notes.length, why, then };
}

/** Other ways to pay for the very same thing that cost fewer Wounds, in words; `offered` are the actions on offer. */
export function safer(a: Action, offered: Action[], s: GameState): string[] {
  const pid = currentPlayerId(s);
  const cost = tollCount(s);
  if (pid === null || !cost) return [];
  const pays = paymentsOf(a);
  const now = cost(pays);
  if (!now) return [];
  const rest = (x: Action): string => JSON.stringify(x, (k, v) => (k === 'payment' || k === 'tax' || k === 'pays' ? '$' : v));
  const same = rest(a);
  return [...new Set(offered.filter((x) => x.type === a.type && rest(x) === same && cost(paymentsOf(x)) < now).map((x) => paymentsOf(x).filter((pay, i) => JSON.stringify(pay) !== JSON.stringify(pays[i])).map((pay) => payText(pay, s)).join(' and ')))].filter(Boolean).slice(0, 3);
}

/** What a Wound came from, once it is taken, after "took a Wound: ". `you`: told to the hero themselves. */
function reason(cause: WoundCause, n: number, name: string, s: GameState, pid: number, you: boolean): string {
  const whose = (owner: number): string => (owner === pid ? (you ? 'your own' : 'their own') : `${s.players[owner].name}'s`);
  const [they, had] = you ? ['you', 'you had'] : ['they', 'they had'];
  switch (cause.by) {
    case 'exploit': case 'curse': return `${whose(cause.owner)} ${nameOf(cause)}, for using ${cause.color} mana`;
    case 'effect': return `from ${name || 'what was played'} itself`;
    case 'die': return `${name || 'the effect'} rolled ${n === 1 ? 'red or black' : `red or black ${n} times`}`;
    case 'withdrawal': return `back to safe ground, one for each space`;
    case 'radiance': return `${whose(cause.owner)} Mana Radiance, one for each ${cause.color} crystal ${they} held`;
    case 'meltdown': return `${whose(cause.owner)} Mana Meltdown, as ${had} no crystal to lose`;
    case 'ritual': return `${whose(cause.owner)} Healing Ritual passed it on`;
  }
}

/** One hero's new Wounds, and why, in a few words each. */
export interface WoundNews { pid: number; n: number; why: string[]; /** Another hero did this to them. */ foreign: boolean }
/** Every hero who took a Wound by this action (fights and Forced Withdrawal aside, which are told in their own words). */
export function woundNews(before: GameState, a: Action, after: GameState, name: string, you: boolean): WoundNews[] {
  const worse = after.players.some((p, i) => p.woundsThisTurn > before.players[i].woundsThisTurn || woundsIn(p) > woundsIn(before.players[i]));
  if (!worse || a.type === 'endTurn' || a.type === 'finishTurn') return [];
  let notes: WoundNote[] = [];
  try { notes = woundsOf(before, a); } catch { return []; }
  const by = currentPlayerId(before);
  return before.players.flatMap((p) => {
    const mine = notes.filter((w) => w.player === p.id && w.cause.by !== 'withdrawal');
    if (!mine.length) return [];
    const kinds = new Map<string, WoundNote[]>();
    for (const w of mine) { const k = JSON.stringify(w.cause); kinds.set(k, [...(kinds.get(k) ?? []), w]); }
    return [{ pid: p.id, n: mine.length, why: [...kinds.values()].map((ws) => reason(ws[0].cause, ws.length, name, before, p.id, you)), foreign: p.id !== by }];
  });
}
/** Their line in the log, after the hero's name. */
export const newsLine = (w: WoundNews): string => `takes ${count(w.n)}: ${w.why.join('; ')}`;

/** A rival's Mana Exploit or Mana Curse that this action brought into force. */
export function newRules(before: GameState, after: GameState, p: Player): ManaRule[] {
  const known = new Set(manaRules(before, before.players[p.id]).map((r) => r.key));
  return manaRules(after, p).filter((r) => r.left.length && !known.has(r.key));
}
export const woundCount = count;
