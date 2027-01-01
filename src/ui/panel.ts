/**
 * The panel that guides a player through a card, Skill or Unit that asks something (Sam, 2026-12-29: "Instead of showing
 * a thin banner that shows discard options, show a full pop up panel that is more noticeable to guide you through the
 * intermediate decisions"). Every decision stands on it, one under the other, each answered by a click that another click
 * can change; nothing is done until the last button, which says what it does. What cannot be chosen stays, with why.
 *
 * Here the decisions are worked out and written; main.ts says where the panel stands and what its buttons do.
 */
import { CARDS, ENEMY, SKILL, UNIT, currentPlayerId, terrainCost, tollsOf, type Action, type BasicColor, type GameState, type Player, type Terrain } from '../engine';
import { LOCK, PAY_NOTHING, anyOrder, isPay, question, spends, type Leaf } from './choices';
import { FLIPS_BACK, against, enemyAfter, hints } from './hints';
import { type Closed } from './options';
import { actionIcon } from './acticons';
import { cap, esc, opText } from './text';
import { costs as gives, either, iconText, leadIcon, manaText, manaWords, markup, say, toEnemy, toOneEnemy } from './phrase';
import { kw } from './glossary';
import { disguiseNote, disguises } from './reputation';
import { explained, manaRules, paymentsOf, tollNote, woundCount, woundWarning, type WoundWarning } from './woundwarn';

export interface PanelOption {
  label: string;
  /** What it is called, and what follows from it by itself, in the short words of its label. */
  text: string;
  then: string;
  /** The same as they are shown, with verbs, and an arrow from what is given up to what it brings (phrase.ts). */
  words: string;
  gets: string;
  /** What it uses up, beside what it brings: "you have 2", "lost when your turn ends". */
  cost: string;
  /** It brings all that the others bring, and more. */
  best?: true;
  /** The Wounds that every way on from it costs for the mana it pays. */
  wound?: string;
  /** Every way on from it cannot be taken back. */
  fixed: boolean;
  /** All decisions taken once it is chosen; those made after it stay where they still can be. */
  path: string[];
  on: boolean;
  /** The one action it leads to, where nothing is left to choose. */
  only: Leaf | null;
  /** A card of the hand or an offer it names, or an enemy of the fight, by its place. */
  card?: string;
  enemy?: number;
  ground?: Terrain;
}
export interface PanelStep { ask: string; note: string; options: PanelOption[]; closed: Closed[]; answered: boolean; /** Shown ahead: it is asked once the step before it is answered. */ ahead?: true }
export interface PanelView {
  steps: PanelStep[];
  /** The action all the answers add up to, once there is nothing left to choose. */
  done: Leaf | null;
  /** The decisions taken, in words, those with a single answer among them. */
  trail: string[];
  /** One of the actions they can still lead to. */
  on: Action;
  /** What to know before the first choice (hints.ts). */
  tips: string[];
  /** What comes with it whatever is chosen, and is no choice itself: "take a Wound", "pay green crystal". */
  sure: string[];
  /** All that `trail` comes to, in words: what is given up, an arrow, what it brings. */
  sum: string;
  /** The Wounds that the action all the answers add up to costs, or may. */
  wounds: WoundWarning | null;
  /** Rivals' Skills and Spells that make some of the mana on offer cost a Wound, until `wounds` says so. */
  rules: string[];
  /** Whatever is chosen, it cannot be taken back. */
  locked: boolean;
}

/** What is played, by name. */
const NAME = (a: Action, s: GameState): string => {
  const p = s.players[currentPlayerId(s)!];
  return a.type === 'useSkill' ? SKILL[a.skill].name : a.type === 'playCard' ? CARDS[p.hand[a.handIndex]].name : '';
};

/** An answer that leaves the rest undone: "no more enemies", where another could be added. */
const NO_MORE = 'No more';

const CARD_BY_NAME = new Map(Object.entries(CARDS).map(([id, c]) => [c.name, id]));
/** The card an answer names, for its picture: "discard Stamina", "take Fireball to hand", "a second March". */
function cardIn(label: string): string | undefined {
  const name = label.replace(/^(?:discard|throw away|with|take|a second|Mind Read: give up|Mind Steal: give up|Mind Steal: take) /, '').replace(/ (?:to hand|to the discard pile|from .*)$/, '');
  return CARD_BY_NAME.get(name);
}

/** The enemy that every way on from an answer is aimed at, if it is one. */
function enemyIn(leaves: Leaf[]): number | undefined {
  const hit = new Set<number>();
  for (const { a } of leaves) {
    if (!('ops' in a)) return undefined;
    const aims = a.ops.flatMap((o) => (o.op === 'enemy' || o.op === 'duel' ? [o.target] : []));
    if (new Set(aims).size !== 1) return undefined;
    hit.add(aims[0]);
  }
  return hit.size === 1 ? [...hit][0] : undefined;
}

/** The enemy an answer names, whatever is asked after it. */
function enemyNamed(label: string, s: GameState): number | undefined {
  const names = s.combat?.enemies.map((e) => ENEMY[e.enemyId].name) ?? [];
  const at = names.findIndex((name, i) => label.includes(names.filter((x) => x === name).length > 1 ? `${name} (${order(names.slice(0, i + 1).filter((x) => x === name).length)})` : name));
  return at < 0 ? undefined : at;
}
const order = (n: number): string => ['1st', '2nd', '3rd'][n - 1] ?? `${n}th`;

/** Two enemies of one name are told apart by their order in the fight: "Wolf Riders (2nd): attack -1". */
function numbered(l: Leaf, s: GameState): Leaf {
  const foes = s.combat?.enemies.map((e) => ENEMY[e.enemyId].name) ?? [];
  if (!('ops' in l.a) || new Set(foes).size === foes.length) return l;
  const aims = l.a.ops.flatMap((o) => (o.op === 'enemy' || o.op === 'duel' ? [o.target] : []));
  const path = l.path.map((label) => {
    const at = aims.findIndex((i) => label.includes(foes[i]));
    if (at < 0) return label;
    const [i] = aims.splice(at, 1);
    const nth = foes.slice(0, i + 1).filter((x) => x === foes[i]).length;
    return foes.filter((x) => x === foes[i]).length > 1 ? label.replace(foes[i], `${foes[i]} (${order(nth)})`) : label;
  });
  return { ...l, path };
}

/** What is asked, in a whole question, given the words its answers share. */
function asked(shared: string, labels: string[], options: PanelOption[], a: Action): { ask: string; note: string } {
  const every = (re: RegExp): boolean => labels.every((l) => re.test(l));
  if (a.type === 'chooseCrystal') return { ask: 'Which crystal do you want?', note: '' };
  if (a.type === 'yield') return { ask: 'Which card do you give up?', note: '' };
  if (a.type === 'mindSteal') return { ask: 'Do you keep one of the cards given up?', note: '' };
  if (labels.includes(PAY_NOTHING)) return { ask: 'Do you pay one mana more?', note: '' };
  if (labels.every(isPay)) return { ask: 'What do you pay with?', note: '' };
  if (every(/^throw away (?:a|\d) Wounds?;/)) return { ask: 'How many Wounds do you throw away?', note: '' };
  if (every(/ becomes \w+ mana$/)) return { ask: 'Which mana do you change?', note: '' };
  if (every(/^discard /)) return { ask: 'Which card do you discard?', note: 'It goes to your discard pile. Pick it here, or click it in your hand' };
  if (every(/^throw away /)) return { ask: 'Which card do you throw away?', note: 'It leaves the game for good. Pick it here, or click it in your hand' };
  if (every(/^with /)) return { ask: 'Which card do you play with it?', note: 'Pick it here, or click it in your hand' };
  if (every(/^set the /)) return { ask: 'Which die do you turn?', note: '' };
  if (every(/^\w+: (?:gain a crystal of the colour named|Wounds for its crystals|nobody holds)/)) return { ask: 'Which colour do you name?', note: /^Gain a crystal of the colour named/.test(shared) ? shared.replace('Gain a crystal of the colour named', 'You get a crystal of it') : '' };
  if (every(/^to \w+, for /)) return { ask: 'Turn it to which colour?', note: '' };
  if (every(/^claim the /)) return { ask: 'Which die do you keep until the Round ends?', note: '' };
  if (every(/^take .* (?:to hand|to the discard pile)$/)) return { ask: 'Which card do you take?', note: every(/ to hand$/) ? 'It goes into your hand' : every(/ to the discard pile$/) ? 'It goes into your discard pile' : '' };
  if (options.length > 1 && options.every((o) => o.ground)) return { ask: 'Which terrain costs less this turn?', note: 'Point at one to see it on the map' };
  if (/^\d\w\w mana token$/.test(shared)) return { ask: `${shared}: which colour?`, note: '' };
  if (every(/mana token/)) return { ask: 'Which mana do you want?', note: '' };
  if (every(/^\w+ crystal(?:, .*)?$/)) return { ask: 'Which crystal do you want?', note: '' };
  if (options.length > 1 && shared && options.every((o) => o.enemy !== undefined && o.enemy === options[0].enemy)) return { ask: `What should it do to ${shared}?`, note: '' };
  // (Two things to do to an enemy are two questions in one: "Prowlers: attack -1", "Prowlers: Armor -1".)
  if (options.length > 1 && options.every((o) => o.enemy !== undefined) && new Set(options.map((o) => o.enemy)).size < options.length && !shared) return { ask: 'What should it do, and to which enemy?', note: '' };
  if (options.length > 1 && options.every((o) => o.enemy !== undefined || o.label === NO_MORE)) return { ask: options.some((o) => o.label === NO_MORE) ? 'Which enemy, if any?' : 'Which enemy?', note: shared && toEnemyNote(shared) };
  if (every(/^ready |carries it$|^heal (?!\d)/i)) return { ask: 'Which Unit?', note: '' };
  if (every(/^(?:spend|spend none) .*'s /)) return { ask: 'Which of their Units is spent?', note: '' };
  if (every(/^cast .+ from the offer$/)) return { ask: 'Which Spell do you cast?', note: '' };
  if (every(/ from the offer$/)) return { ask: 'Which Unit from the offer?', note: '' };
  if (every(/^put (?:on top of|under) the deck$/)) return { ask: 'Where do the cards go?', note: '' };
  if (options.length > 1 && options.every((o) => o.card)) return { ask: 'Which card?', note: '' };
  // (What the answers share is said in full in each of them.)
  return { ask: 'What should it do?', note: '' };
}

/** What is done to the enemy still to be picked: "Pay blue mana → stop it from attacking and lower its Armor by 3". */
function toEnemyNote(shared: string): string {
  const [, what, pay] = /^(.*?)(?: \((pay [\w ]+)\))?$/.exec(shared)!;
  const words = toEnemy(what);
  return cap(words ? `${pay ? `${pay} → ` : ''}${words}` : /^Attack \d/.test(shared) ? `get ${shared}` : shared);
}

/** What an answer does to the enemy whose own row in the fight stands for it: "Stop it from attacking". */
export const rowWords = (label: string, called: string): string => (label.startsWith(called) && label.includes(': ') ? toEnemyNote(label.slice(label.indexOf(': ') + 2)) : cap(say([label])));

/** An answer as its button says it, given the question above it: a thing where that asks for one, and otherwise all it does. */
function answerWords(k: string, o: PanelOption, ask: string): string {
  let m: RegExpExecArray | null;
  if (k === NO_MORE || k === PAY_NOTHING || o.ground) return o.text;
  // (With its verb: under the Illusionists' "Get a white crystal" a bare "White crystal" to pay with reads like the same thing.)
  if (isPay(k)) return o.text.startsWith('Yes, ') ? `Yes, ${say([k])}` : cap(say([k]));
  if ((m = /^(\w+) (token|crystal|Source die|stolen die) becomes (\w+) mana$/.exec(k))) return `${cap(manaWords(`${m[1]} ${m[2]}`, false))} → ${m[3]} mana`;
  if ((m = /^to (\w+), for (2 \w+ mana tokens)$/.exec(k))) return `${cap(m[1])}: get ${m[2]}`;
  if ((m = /^(?:set|claim) the (\w+) (?:Source )?die/.exec(k))) return `${cap(m[1])} Source die`;
  if ((m = /^put (on top of|under) the deck$/.exec(k))) return `${cap(m[1])} your deck`;
  if ((m = /^(\w+): (?:Wounds for|nobody holds)/.exec(k))) return `${cap(m[1])}: ${say([k])}`;
  if (/^What should it do to /.test(ask)) return cap(toEnemy(o.text) ?? say([k]));
  if (/^Which enemy/.test(ask) && o.text.includes(': ')) return cap(say([k]));
  if (/^Which (?:enemy|card|colour)/.test(ask) || / which colour\?$/.test(ask) || ask === 'How many Wounds do you throw away?') return o.text;
  if (/^Which (?:crystal|mana) do you want/.test(ask) && /^\w+ (?:crystal|mana token)$/i.test(o.text)) return o.text;
  if ((m = /^spend (.+)$/.exec(k))) return /^spend none of /.test(k) ? cap(say([k])) : m[1];
  if ((m = /^(.+) carries it$/.exec(k))) return `Give it to ${m[1]}`;
  if ((m = /^cast (.+) from the offer$/.exec(k)) && /^Which Spell/.test(ask)) return m[1];
  if (ask === 'Which Unit from the offer?') return o.text.replace(/ from the offer$/, '');
  return cap(say([k]));
}

/** What is asked next, where the answers there differ from one answer here to another: "get Move 3 or Influence 3". */
function comesNext(next: string[], label: string): string {
  const colors = next.map((x) => /^(?:\d\w\w mana token: )?(\w+)(?: mana token)?$/.exec(x)?.[1] ?? '');
  if (next.every((x) => /mana token/.test(x)) && colors.every(Boolean)) return `get ${colors.join(' or ')} mana`;
  if (next.every((x) => /^set the /.test(x))) return 'then turn a Source die to a colour you pick';
  if (next.every((x) => CARD_BY_NAME.has(x.replace(/^a second /, '')))) return `then ${next.length > 2 ? `${next.slice(0, -1).join(', ')} or ${next[next.length - 1]}` : next.join(' or ')}`;
  // (Which of the others' Units: asked next in any case, and long to tell.)
  if (next.every((x) => /^spend /.test(x))) return '';
  const one = toOneEnemy(next);
  if (one && toOneEnemy([label])) return 'then the same to another enemy, if you like';
  return one ?? either(next.map((x) => say([x])));
}

/** Ruthless Coercion spends a part of its Influence at once on making Units ready: how much, said with what is left. */
function spoken(labels: string[], a: Action, p: Player): string[] {
  if (a.type !== 'playCard' || !a.ops.some((o) => o.op === 'influence')) return labels;
  const spent = a.ops.reduce((n, o) => n + (o.op === 'readyUnit' ? 2 * UNIT[p.units[o.unit].id].level : 0), 0);
  return spent ? labels.map((x) => (/^Influence \d+$/.test(x) ? `${x} after ${spent} for Units` : x)) : labels;
}

/** The decisions of these actions, given the answers taken so far (`picks`, from the first; see `decisionPath`). */
export function panelView(given: Leaf[], picks: string[], s: GameState): PanelView {
  const all = anyOrder(given.map((l) => numbered(l, s)));
  const at = (path: string[]): Leaf[] => all.filter((l) => path.every((label, k) => (l.path[k] ?? NO_MORE) === label));
  const p = s.players[currentPlayerId(s)!];
  const label = (l: Leaf, d: number): string => l.path[d] ?? NO_MORE;
  const groups = (leaves: Leaf[], d: number): Map<string, Leaf[]> => { const out = new Map<string, Leaf[]>(); for (const l of leaves) { const k = label(l, d); out.set(k, [...(out.get(k) ?? []), l]); } return out; };
  const finished = (leaves: Leaf[], d: number): boolean => leaves.every((l) => l.path.length <= d);
  const steps: PanelStep[] = [];
  const trail: string[] = [];
  const sure: string[] = [];
  let leaves = all;
  let live = true;
  let asks = true;
  /** What is settled once an answer is taken: all that every way on from it brings, and what is asked next where that is short. */
  const known = (group: Leaf[], d: number): string[] => {
    const shared = group[0].path.slice(d).filter((x) => !isPay(x) && !/^\d\w\w mana token/.test(x) && group.every((l) => l.path.slice(d).includes(x)));
    if (group.length === 1) return group[0].path.slice(d).filter((x) => x !== NO_MORE).map(plain);
    return shared.map(plain);
  };
  const plain = (x: string): string => { const m = /^(.*) is turned face down$/.exec(x); const id = m && Object.keys(FLIPS_BACK).find((k) => SKILL[k].name === m[1]); if (id) return FLIPS_BACK[id]; const side = /^the next card played sideways gives (\d), or (\d) if it is (\w+)$/.exec(x); return side ? `gives ${side[1]}, or ${side[2]} with a ${side[3]} card` : x; };
  /** What an answer uses up, or what else is worth knowing of it. */
  const rules = given.some((l) => paymentsOf(l.a).length) ? manaRules(s, p).filter((r) => r.left.length) : [];
  /** The Wounds for mana that no way on from these avoids. */
  const toll = (group: Leaf[]): string => {
    if (!rules.length) return '';
    const each = group.map((l) => tollsOf(s, p, paymentsOf(l.a)));
    // (Whose Skill or Spell it is stands above the question.)
    return tollNote(each.reduce((x, y) => (y.length < x.length ? y : x))).replace(/ \(.*/, '');
  };
  const costs = (k: string, a: Action, then: string): string => {
    const had = /^pay (\w+) (crystal|token)$/.exec(k);
    if (had) return had[2] === 'crystal' ? `You have ${p.crystals[had[1] as BasicColor]}` : 'Lost anyway when your turn ends';
    if (!('ops' in a)) return '';
    if (a.type === 'useSkill' && disguises(a)) return disguiseNote(a, s, p);
    const out: string[] = [];
    const words = `${k}, ${then}`.toLowerCase();
    for (const o of a.ops) {
      if ((o.op === 'attack' || o.op === 'block') && words.includes(opText(o, s, p).toLowerCase())) { const half = against(o, s); if (half) out.push(half); }
      if (o.op === 'heal' && k.startsWith('Heal ')) { const n = p.hand.filter((x) => x === 'wound').length; out.push(n ? `You have ${n} Wound${n > 1 ? 's' : ''} in hand` : 'You have no Wounds in hand'); }
      if (o.op === 'banner' && k.endsWith('carries it') && p.units[o.unit]?.banner) out.push(`Its ${CARDS[p.units[o.unit].banner!].name} is taken off`);
    }
    return [...new Set(out)].join('. ');
  };
  const step = (now: Leaf[], d: number, chosen: string | null, closed: Closed[]): PanelStep => {
    // (Mana tokens first, as they are lost when the turn ends, then the Source, and crystals last.)
    const dear = (x: string): number => (!isPay(x) ? 0 : /token/.test(x) ? 1 : /crystal/.test(x) ? 3 : 2);
    const by = new Map([...groups(now, d)].sort((x, y) => dear(x[0]) - dear(y[0])));
    const labels = [...by.keys()];
    const named = labels.filter((x) => x !== NO_MORE);
    const q = question(named);
    const brings = new Map<string, string[]>();
    const nextOf = new Map<string, string[]>();
    const options = [...by].map(([k, group]): PanelOption => {
      // Answers given further on are kept where they are still possible.
      const path = [...trail.slice(0, d), k];
      for (const later of picks.slice(d + 1)) { if (at([...path, later]).length) path.push(later); else break; }
      const only = group.length === 1 && !group[0].lists?.some((x) => !x.after && x.depth > d) ? group[0] : null;
      const ground = group[0].a.type === 'playCard' ? group[0].a.ops.find((o) => o.op === 'terrain') : undefined;
      const one = ground?.op === 'terrain' && ground.reduce?.terrains.length === 1 && /^pay \d less for/.test(k) ? ground.reduce : undefined;
      let text = k === NO_MORE ? NO_MORE : q.ask && named.length > 1 ? q.short(k) : isPay(k) ? cap(k.slice(4)) : cap(k);
      brings.set(k, known(group, d + 1));
      let then = brings.get(k)!.join(', ');
      if (one) {
        const before = terrainCost(s, p, one.terrains[0]);
        const after = terrainCost(s, { ...p, terrain: { ...p.terrain, reduce: [...p.terrain.reduce, one] } }, one.terrains[0]);
        text = cap(one.terrains[0]);
        then = before === null || after === null ? '' : after < before ? `${before} Move now, ${after} this turn` : `Stays at ${before} Move`;
      }
      const enemy = !s.combat || k === NO_MORE ? undefined : (/\bon \S/.test(k) ? undefined : enemyNamed(k, s)) ?? enemyIn(group);
      const cost = [enemy !== undefined && only ? enemyAfter(only.a, enemy, s) : '', costs(k, group[0].a, then)].filter(Boolean).join('. ');
      return { label: k, text, then, words: '', gets: '', cost, fixed: group.every((l) => l.fixed), ...(toll(group) ? { wound: toll(group) } : {}), path, on: chosen === k, only, card: a0(group[0]) ? cardIn(k) : undefined, ...(enemy !== undefined ? { enemy } : {}), ...(one ? { ground: one.terrains[0] } : {}) };
    });
    if (named.includes(PAY_NOTHING)) for (const o of options) o.text = o.label === PAY_NOTHING ? 'No, nothing more' : `Yes, ${o.label.slice(4)}`;
    // Where what is asked next differs from one answer to the other, it is told now ("Attack 3 or Ice Attack 4").
    if (options.length > 1) {
      const nexts = [...by.values()].map((g) => [...new Set(g.map((l) => l.path[d + 1]).filter((x) => x && !isPay(x)))]);
      if (new Set(nexts.map((x) => [...x].sort().join())).size > 1) options.forEach((o, i) => { if (!o.then && nexts[i].length > 1 && nexts[i].length < 5) nextOf.set(o.label, nexts[i]), o.then = question(nexts[i]).ask || nexts[i].every((x) => /mana token$/.test(x)) ? `${nexts[i].map((x) => x.replace(/ mana token$/, '')).join(' or ')} mana` : nexts[i].join(' or '); });
    }
    // Where they bring different things, one that brings the least says that it is all.
    if (now[0].a.type === 'useSkill' && options.every((o) => isPay(o.label))) {
      const best = options.find((o) => options.some((x) => x.then && x.then !== o.then && o.then.startsWith(`${x.then}, `)))?.then;
      if (best) for (const o of options) { if (o.then === best) o.best = true; else if (o.then && best.startsWith(`${o.then}, `)) o.then += ' only'; }
      // What brings more stands first.
      if (best) options.sort((x, y) => Number(!!y.best) - Number(!!x.best));
    }
    // The same words at the end of every answer ("red mana token; until your next turn …") are said once.
    let tail = '';
    if (named.length > 1 && !q.ask) { const cut = named[0].indexOf('; '); if (cut > 0 && named.every((x) => x.endsWith(named[0].slice(cut)))) { tail = named[0].slice(cut + 2); for (const o of options) if (o.label !== NO_MORE) o.text = cap(o.label.slice(0, o.label.length - tail.length - 2)); } }
    // What every answer brings alike is said once.
    const same = options.length > 1 && options[0].then && options.every((o) => o.then === options[0].then) ? options[0].then : '';
    const sameWords = same && say(spoken(brings.get(options[0].label)!, by.get(options[0].label)![0].a, p));
    if (same) for (const o of options) o.then = '';
    const { ask, note } = asked(q.ask && named.length > 1 ? q.ask : '', named, options, now[0].a);
    // (One answer beside others that are only closed for now: what is asked is what it should do.)
    const what = named.length === 1 && closed.length && /^Which (?:crystal|mana|Unit)/.test(ask);
    for (const o of options) {
      const next = nextOf.get(o.label);
      const a = by.get(o.label)![0].a;
      const then = spoken(brings.get(o.label)!, a, p);
      const only = o.then.endsWith(' only') ? ' only' : '';
      const q = what ? 'What should it do?' : ask;
      // What an answer comes to is said in one, where that is what is asked: "Take a Wound → get Attack 9".
      const whole = /^(?:What should it do|Which Unit)\?$/.test(q) && !next && !!o.then && !only;
      o.words = whole ? cap(say([...spoken([o.label], a, p), ...then])) : answerWords(spoken([o.label], a, p)[0], o, q);
      const gets = !o.then || whole ? '' : o.ground ? o.then : next ? comesNext(next, o.label) : then.every((x) => CARD_BY_NAME.has(x)) ? `and ${then.join(' and ')}` : say(then) + only;
      // An answer that gives something up points to what that brings.
      o.gets = gets && gives([o.label]) && !gives(then) && !/^then |→/.test(gets) ? `→ ${gets}` : gets;
    }
    if (what) return { ask: 'What should it do?', note: sameWords && cap(sameWords), options, closed, answered: chosen !== null };
    return { ask, note: [note, tail && cap(tail), same && `Whichever you pick: ${sameWords}`].filter(Boolean).join('. '), options, closed, answered: chosen !== null };
  };
  /** A Wound among them has no picture to choose by, and a cast Spell is no card of the hand; every other card has one. */
  const a0 = (l: Leaf): boolean => 'ops' in l.a || l.a.type === 'yield' || l.a.type === 'mindSteal';
  for (let d = 0; live; d++) {
    if (finished(leaves, d)) break;
    const by = groups(leaves, d);
    const closed = leaves[0].lists?.find((x) => x.depth === d)?.closed ?? [];
    // A decision with one answer, and nothing beside it that is only closed for now, is no question.
    // (But a card given up is always shown.)
    if (by.size === 1 && !closed.length && !spends([...by.keys()][0]) && !(isPay([...by.keys()][0]) && leaves[0].a.type === 'useSkill')) {
      const [k] = by.keys();
      // (The first is the half, the Skill or the Unit itself; what follows the last choice is said with it.)
      if (d > 0 && k !== NO_MORE && !steps.length && !finished(leaves, d + 1)) { if (!isPay(k)) sure.push(k); }
      trail.push(k);
      continue;
    }
    // With all but one closed, the one is taken, and shown among them: the last button is the player's word on it.
    const pick = by.size === 1 ? [...by.keys()][0] : picks[d] !== undefined && by.has(picks[d]) && picks.slice(0, d).every((x, i) => x === trail[i]) ? picks[d] : null;
    steps.push(step(leaves, d, pick, closed));
    if (pick === null) {
      live = asks = false;
      // The step after it, where it asks the same whatever is answered here.
      // (Steps in between that have one answer, the same for all, are passed over.)
      let e = d + 1;
      let next: string[] = [];
      let list: { closed: Closed[]; after?: true } | undefined;
      for (; ; e++) {
        next = [...by.values()].map((g) => [...groups(g, e).keys()].sort().join('\u0001'));
        list = leaves[0].lists?.find((x) => x.depth === e);
        if (list || next[0] === NO_MORE || next[0].includes('\u0001') || next.some((x) => x !== next[0])) break;
      }
      if (by.size > 1 && next.every((x) => x === next[0]) && (next[0].includes('\u0001') || (list?.after && next[0] !== NO_MORE)) && !next[0].includes(NO_MORE)) {
        const [first] = [...by.values()];
        const ahead = step(first, e, null, list?.closed ?? []);
        steps.push({ ...ahead, note: '', options: ahead.options.map((x) => ({ ...x, then: '' })), ahead: true });
      }
      break;
    }
    trail.push(pick);
    leaves = by.get(pick)!;
  }
  // Mana that is paid whatever is chosen, and so is not asked, is said from the start.
  const asked1 = new Set(steps.flatMap((st) => st.options.map((o) => o.label)));
  const [any] = all;
  sure.unshift(...any.path.slice(1).filter((x) => isPay(x) && x !== PAY_NOTHING && !asked1.has(x) && all.every((l) => l.path.includes(x))));
  const done = asks ? leaves[0] : null;
  const said = done && !['yield', 'mindSteal', 'chooseCrystal'].includes(done.a.type) ? trail.slice(1) : trail;
  return { steps, done, sum: done ? cap(say(spoken(said, done.a, p))) : '', wounds: done && woundWarning(s, [done.a], NAME(done.a, s)), rules: done && toll([done]) ? [] : rules.map((r) => `${r.name}: ${r.short.charAt(0).toLowerCase()}${r.short.slice(1)}`), trail, on: leaves[0].a, tips: hints(given.map((l) => l.a), s), sure, locked: given.every((l) => l.fixed) };
}

/** What main.ts draws with: the pictures it knows how to make, and how a path becomes a button's number. */
export interface PanelParts {
  key: string;
  title: string;
  sub?: string;
  /** Where it stands: over the map, or over the side column where the map or the enemies are part of the decision. */
  place: 'map' | 'side';
  /** The words on the button that does it: "Play Improvisation". */
  go: string;
  cancel: boolean;
  undo: boolean;
  hidden: boolean;
  pick: (path: string[]) => number;
  card: (id: string) => string;
  enemy: (i: number) => string;
  /** The picture of a Wound. */
  wound: string;
  /** The die or crystal a payment names. */
  mana: (label: string) => string;
}

export function panelHtml(v: PanelView, o: PanelParts): string {
  const cancel = o.cancel ? '<button data-closechoices title="Put it all back (Esc)">Cancel</button>' : o.undo ? '<button data-panelundo title="Take back the last thing done">Undo</button>' : '';
  if (o.hidden) {
    return `<div class="panelbar" data-panelbar role="status"><b>${esc(o.title)}</b><span>is waiting for you</span><button class="primary" data-panelshow>Show ▴</button>${cancel}</div>`;
  }
  // (Its words are plain: the help of a term would open over the button that does it, just as the pointer stands on it.)
  /** The words of an answer after the icon of what it does; where it does several things each has its own before it. */
  const answer = (words: string, label: string, picture = ''): string => {
    const lead = leadIcon(words, 22);
    // (An answer of one word, "Red", has the icon of what it stands for.)
    const icon = picture || lead.icon || (/class="ic"/.test(lead.html) ? '' : leadIcon(say([label]), 22).icon || actionIcon(label, v.on));
    // (Beside an enemy's picture the mana to pay is shown as well.)
    return `${icon}<span>${!picture ? lead.html : words.includes('→') ? manaText(words) : markup(words)}`;
  };
  const opt = (x: PanelOption, ahead: boolean): string => {
    const lock = x.fixed && !v.locked ? LOCK : '';
    const then = `${x.then ? `<small class="gets">${iconText(x.gets.startsWith('→') ? x.gets : cap(x.gets), false, 16)}</small>` : ''}${x.wound ? `<small class="costswound">${esc(x.wound)}</small>` : ''}${[[x.cost, lock && 'Cannot be undone'].filter(Boolean).join('. ')].filter(Boolean).map((w) => `<small>${esc(w)}</small>`).join('')}`;
    const attrs = `data-answer="${esc(x.text)}" ` + (ahead ? 'disabled' : `data-pick="${o.pick(x.path)}" aria-pressed="${x.on}"`);
    if (x.card && !ahead) return `<button class="opt cardopt${x.on ? ' on' : ''}" ${attrs} aria-label="${esc(x.text)}" data-optcard="${esc(x.card)}" data-terms>${o.card(x.card)}${lock || then ? `<span class="optcap" data-name="${esc(x.text)}">${lock}${then}</span>` : ''}</button>`;
    // (What is paid is shown as itself, also where it is all for one enemy.)
    const picture = x.enemy !== undefined && !isPay(x.label) ? `<span class="optpic">${o.enemy(x.enemy)}</span>` : '';
    return `<button class="opt${x.on ? ' on' : ''}${ahead ? ' ahead' : ''}${x.best ? ' best' : ''}" ${attrs}${x.enemy !== undefined ? ` data-optenemy="${x.enemy}"` : ''}${x.ground ? ` data-optground="${x.ground}"` : ''} data-terms>${answer(x.words, x.label, picture || (isPay(x.label) ? o.mana(x.label) : ''))}${lock}${then}</span></button>`;
  };
  const steps = v.steps.map((st, i) => `<section class="pstep${st.answered ? ' answered' : st.ahead ? ' later' : ' now'}${st.options.some((x) => x.card) ? ' cards' : ''}"><h3>${v.steps.length > 1 ? `<i>${i + 1}</i>` : ''}<span class="ask">${esc(st.ask)}</span>${st.note ? `<small>${iconText(st.note, true, 16)}</small>` : ''}</h3><div class="popts">${st.options.map((x) => opt(x, !!st.ahead)).join('')}${st.closed.map((x) => `<button class="closedopt" data-answer="${esc(cap(x.text))}" disabled>${answer(cap(say([x.text])), x.text)}<small>${esc(x.why)}</small></span></button>`).join('')}</div></section>`).join('');
  const open = v.steps.find((st) => !st.answered);
  const tips = [...v.tips, ...(v.sure.length ? [`With any choice: ${say(v.sure)}`] : []), ...(v.locked ? ['It cannot be undone once played'] : [])].map((x) => `<li>${iconText(x, true)}</li>`).join('');
  const sum = v.done ? v.sum : open?.ask ?? '';
  return `<div class="choices cardpanel at-${o.place}" data-panel="${esc(o.key)}" role="dialog" aria-label="${esc(o.title)}">
    <div class="phead2"><div><b>${esc(o.title)}</b>${o.sub ? `<small>${iconText(o.sub, true, 16)}</small>` : ''}</div><button data-panelhide title="Put the panel away to see what is behind it. What you have chosen is kept.">Hide ▾</button></div>
    ${v.rules.length ? `<ul class="ptips tolls" data-tolls>${v.rules.map((x) => `<li>${explained(x)}</li>`).join('')}</ul>` : ''}${tips ? `<ul class="ptips">${tips}</ul>` : ''}<div class="psteps n${v.steps.length}">${steps}</div>${v.wounds ? `<div class="pwound" data-pwound role="alert">${o.wound}<div><b>${v.wounds.n ? `This gives you ${woundCount(v.wounds.n)}` : 'This may give you a Wound'}</b>${[...v.wounds.why, ...v.wounds.then].map((x) => `<p>${explained(x)}</p>`).join('')}</div></div>` : ''}
    <div class="pfoot"><span class="psum" role="status">${v.done ? iconText(sum, true) : esc(sum)}${v.done?.fixed ? `<small>${LOCK} Cannot be undone</small>` : ''}</span>${cancel}${v.done ? `<button class="primary go" data-act="${v.done.index}" data-panelgo>${esc(o.go)}${v.done.fixed ? LOCK : ''}</button>` : `<button class="primary go" disabled>${esc(o.go)}</button>`}</div></div>`;
}
