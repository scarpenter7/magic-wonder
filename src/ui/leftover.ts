/**
 * What is left over as the turn ends (Sam, 2026-12-29: "When ending turn, if there are leftover movement or influence,
 * display a warning panel and ask for confirmation"; 2026-12-30: "add to it any leftover heal points that haven't been
 * used. Add anything to that warning that includes things that haven't been spent that will disappear at the end of your
 * turn (like mana too)"). The warning says how much is left and what it could still do from here, as far as the rules
 * engine knows. It is on screen only: the turn ends by the same action as ever.
 *
 * It is asked once, at the step that loses it all (the engine's `clearTurn`): the one that finishes the actions, whatever
 * its button is called ("Finish actions", "Level up", "End turn"), or announcing the end of the Round. The later "End
 * turn" has nothing left to lose. After a rest or the turn's action (a fight, an altar) Move and Influence are of no use
 * any more, but Healing and mana still are.
 *
 * A die of the Source that could still be used is told of whenever the warning is up (Sam, 2026-12-31: it "forgot to
 * mention that I also have another source die available to use"), as many as the Source itself counts. It brings the
 * warning up by itself only where something could use it right now: every turn has one, and most end without it.
 *
 * Move, Influence, Healing and mana count whenever there are any. What a card, Skill or Unit left ready (a flight, a
 * cheaper recruit) counts only while it could still do something: Leadership and Deadly Aim, which are only ever made
 * ready within a fight, never do after it. Left out is what is kept (crystals, a stolen die not used, Mana Claim's die),
 * what pays off by the turn's end itself (Crystal Mastery, Steady Tempo, Banner of Protection, Time Bending), and what
 * simply holds all turn long and is never used up (terrain made cheaper, Space Bending, gold mana at night).
 */
import {
  BASIC_COLORS, CARDS, SKILL, UNIT, altarTribute, currentPlayerId, exploreCost, flightReach, isNight, legalActions, reputationModifier, sidewaysValue, unitAbilitiesOf,
  type Action, type GameState, type ManaColor, type Op, type Payment, type Player,
} from '../engine';
import { LOCK } from './choices';
import { SITE_INFO, kw } from './glossary';
import { reachable } from './reach';
import { sourceLeft } from './sourceleft';
import { esc } from './text';

/** Something a card, Skill or Unit made ready this turn and that has not been used. */
export interface Ready { name: string; text: string }
export interface Left { move: number; influence: number; heal: number; mana: Partial<Record<ManaColor, number>>; dice: number; ready: Ready[] }
/** One of the locals' options where the hero stands (main.ts, `siteOptions`). */
interface Local { key: string; label: string; cost: string; acts: Action[]; why: string }
type Here = { place: string; options: Local[] } | null;

const WOUND = 'wound';
const COLORS: ManaColor[] = [...BASIC_COLORS, 'gold', 'black'];
const opsOf = (a: Action): Op[] => ('ops' in a ? a.ops : []);

/** What this action would lose, or null where it loses nothing. `influence`: as the counter shows it; `here`: the locals' options. */
export function leftover(a: Action, s: GameState, legal: Action[], influence: number, here: () => Here): Left | null {
  const p = s.players[currentPlayerId(s) ?? -1];
  if (!p || s.phase !== 'turns' || s.combat || s.endOfTurn) return null;
  if (a.type === 'announceEndOfRound') {
    // (Before rules 8 it took nothing away. And where it is all the hero can do, there is nothing to ask.)
    if (s.rules < 8 || legal.length === 1) return null;
  } else if (a.type !== 'endTurn') return null;
  const done = p.rested || p.actionDone;
  const mana: Left['mana'] = {};
  for (const c of COLORS) { const n = c === 'gold' ? p.goldTokens : c === 'black' ? p.blackTokens : p.tokens[c]; if (n > 0) mana[c] = n; }
  const left: Left = {
    move: done ? 0 : Math.max(0, p.movePoints),
    // A good Reputation alone is nothing gathered, and a bad one can leave nothing of what was.
    influence: !done && p.influencePoints > 0 ? Math.max(0, influence) : 0,
    heal: Math.max(0, p.healPoints),
    mana,
    dice: freeDice(s).length ? sourceLeft(s, p).left : 0,
    ready: readyStill(s, p, legal, here),
  };
  return left.move || left.influence || left.heal || Object.keys(mana).length || left.ready.length || (left.dice && dieUses(s, legal).some((x) => x.now)) ? left : null;
}

const joined = (words: string[], last = 'and'): string => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`);
const manaCount = (l: Left): number => Object.values(l.mana).reduce((n, x) => n + x, 0);
const amounts = (l: Left): string => joined([
  ...(l.move ? [`Move ${l.move}`] : []), ...(l.influence ? [`Influence ${l.influence}`] : []), ...(l.heal ? [`Healing ${l.heal}`] : []),
  ...(manaCount(l) ? [`${manaCount(l)} mana`] : []), ...(l.dice ? [`${l.dice} Source ${l.dice === 1 ? 'die' : 'dice'}`] : []), ...(l.ready.length ? [`${l.ready.length} unused effect${l.ready.length === 1 ? '' : 's'}`] : []),
]);

/** What could still bring more of it: "a card or a Skill". */
function sources(op: Op['op'], legal: Action[]): string {
  const from = (type: Action['type']): boolean => legal.some((a) => a.type === type && opsOf(a).some((o) => o.op === op));
  return joined([...(from('playCard') ? ['a card'] : []), ...(from('useUnit') ? ['a Unit'] : []), ...(from('useSkill') ? ['a Skill'] : [])], 'or');
}

/** Whether a fight could still start: a challenge, a place to enter, or a space within reach that brings one. */
function fightAhead(s: GameState, p: Player, legal: Action[]): boolean {
  if (p.rested || p.actionDone || p.interacted) return false;
  return legal.some((a) => a.type === 'challenge' || a.type === 'burnMonastery' || (a.type === 'enterSite' && !altarTribute(s, p))) || [...reachable(s).values()].some((r) => r.fight);
}

/** Everything handed over to pay for an action. */
function payments(a: Action, s: GameState, p: Player): Payment[] {
  if (a.type === 'enterSite') return a.pays ?? altarTribute(s, p) ?? [];
  if (a.type === 'buy') return [a.payment, a.tax].filter((x): x is Payment => !!x);
  return opsOf(a).flatMap((o) => (o.op === 'pay' || o.op === 'polarize' ? [o.payment] : []));
}

/** What was made ready this turn, could still do something, and has not been used. */
function readyStill(s: GameState, p: Player, legal: Action[], siteHere: () => Here): Ready[] {
  const out: Ready[] = [];
  const say = (name: string, text: string): void => { out.push({ name, text }); };
  // Mana works after a fight or a rest too.
  const pays = legal.flatMap((a) => payments(a, s, p));
  const endless = p.endless.filter((color) => pays.some((x) => x.from === 'token' && x.color === color));
  const black = p.endless.length > 0 && pays.some((x) => x.from === 'blackToken') && !p.blackTokens;
  if (endless.length || black) say(`Endless ${joined([...endless, ...(black ? ['black'] : [])])} mana`, 'from the Ring you threw away, for this turn only');
  // (Dice that Mana Draw or Mana Storm add are among those of the Source.)
  if (p.rested || p.actionDone) return out;

  const cards = p.hand.filter((id) => id !== WOUND);
  const gains = (op: Op['op']): boolean => sources(op, legal) !== '';
  const walks = !p.interacted;
  const fight = fightAhead(s, p, legal);
  if (p.flight && walks) {
    const spots = flightReach(s, p, p.flight).size;
    const name = p.flight.assault ? 'Underground Attack' : p.flight.avoid?.length ? 'Underground Travel' : p.flight.cost === 'perSpace' ? 'Wings of Wind' : 'Flight';
    if (spots) say(name, `${spots} space${spots === 1 ? '' : 's'} to land on, lit on the map`);
    else if (gains('move')) say(name, 'needs more Move to land anywhere');
  }
  if (walks && p.terrain.once && (gains('move') || legal.some((a) => a.type === 'move' && !a.fly))) say('Druidic Paths', `the next space you enter costs ${p.terrain.once.by} less Move, but at least ${p.terrain.once.min}`);
  // (Tirelessness played strongly adds to every card all turn long: nothing of it is waiting.)
  if (walks && p.moveBonus && !p.moveBonus.persistent && gains('move')) say('Tirelessness', 'the next card that gives Move gives 1 more');
  if (walks && p.harvest > 0 && p.hand.some((id) => CARDS[id].color) && (p.harvestReady || gains('move') || legal.some((a) => a.type === 'move'))) {
    say('Savage Harvesting', p.harvestReady ? 'a card can be traded for a crystal of its color right now' : `after ${p.harvest > 1 ? 'each' : 'your next'} step a card can be traded for a crystal of its color`);
  }

  // The locals: those here, if they can be paid now or a card, Unit or Skill could still bring the Influence.
  const deals = (siteHere()?.options ?? []).filter((o) => o.key !== 'plunder' && o.key !== 'burn');
  const open = (o: Local): boolean => o.acts.length > 0 || (o.why.startsWith('Needs ') && gains('influence'));
  const recruits = deals.some((o) => o.key === 'recruit' && open(o));
  if (p.recruitDiscount && recruits) say('Ruthless Coercion', `the next Unit costs ${p.recruitDiscount.amount} less Influence${p.recruitDiscount.reputation ? `, and Reputation ${signed(p.recruitDiscount.reputation)}` : ''}`);
  if ((p.recruitFame || p.recruitReputation) && recruits) say('Heroic Tale', `each Unit you recruit this turn brings ${joined([...(p.recruitFame ? [`Fame +${p.recruitFame}`] : []), ...(p.recruitReputation ? [`Reputation +${p.recruitReputation}`] : [])])}`);
  if (!p.interacted && deals.some(open)) {
    if (p.courtesyFame || p.courtesyReputation) say('Noble Manners', `dealing with the locals here brings ${joined([...(p.courtesyFame ? [`Fame +${p.courtesyFame}`] : []), ...(p.courtesyReputation ? [`Reputation +${p.courtesyReputation}`] : [])])}`);
    if (p.ignoreReputation && (reputationModifier(p.reputation) ?? -1) < 0) say('Arcane Disguise', 'the locals here overlook your Reputation this turn');
  }
  // (With the Influence for it in hand, it is said there.)
  if (p.learning && s.offers.advanced.length && p.influencePoints < p.learning.cost && gains('influence')) say('Learning', `an Advanced Action for ${p.learning.cost} Influence, wherever you are (you have ${Math.max(0, p.influencePoints)})`);

  if (p.sidewaysBoost && cards.length && (fight || legal.some((a) => a.type === 'playCard' && a.mode.startsWith('sideways')))) {
    say('Sideways card', `the next card played sideways gives ${Math.max(...cards.map((id) => sidewaysValue(p, id)))} in place of 1`);
  }
  if (p.shapeshift && (legal.some((a) => opsOf(a).some((o) => o.op === 'shifted')) || (fight && cards.some((id) => (CARDS[id].type ?? 'basic') === 'basic')))) say('Shapeshift', 'the next Basic Action can give Move, Attack or Block in place of one another');
  if (!fight) return out;
  if (p.ambush && cards.length) say('Ambush', `in a fight, your first Attack card gives ${p.ambush.attack} more, or your first Block card ${p.ambush.block} more`);
  if (p.agility && (cards.length || p.movePoints > 0)) say('Agility', 'in a fight, Move becomes Attack');
  if (p.diplomacy && (cards.length || p.influencePoints > 0)) say('Diplomacy', 'in a fight, Influence can be used as Block');
  if (p.unitsResistAll && p.units.some((u) => !u.wounds)) say('Altem Guardians', 'in a fight, your Units resist every kind of attack');
  if (p.gloryAll && p.units.some((u) => !u.wounds && !u.spent)) say('Banner of Glory', 'in a fight, your Units attack and block for 1 more');
  return out;
}
const signed = (n: number): string => (n > 0 ? `+${n}` : `\u2212${-n}`);

/** What the Healing left could still do. */
export function healUses(s: GameState, legal: Action[]): string[] {
  const p = s.players[currentPlayerId(s)!];
  const out: string[] = [];
  const wounds = legal.some((a) => a.type === 'healWound') ? p.hand.filter((id) => id === WOUND).length : 0;
  if (wounds) out.push(`${wounds === 1 ? '1 Wound' : `${wounds} Wounds`} in your hand can be healed, for 1 Healing${wounds === 1 ? '' : ' each'}`);
  const hurt = p.units.map((u, unit) => ({ name: UNIT[u.id].name, cost: UNIT[u.id].level, wounds: u.wounds, can: legal.some((a) => a.type === 'healUnit' && a.unit === unit) })).filter((u) => u.wounds > 0);
  const can = hurt.filter((u) => u.can), cannot = hurt.filter((u) => !u.can);
  if (can.length) out.push(`${joined(can.map((u) => `${u.name} (${u.cost} Healing)`), 'or')} can be healed`);
  if (cannot.length) {
    const from = sources('heal', legal);
    out.push(`${joined([...new Set(cannot.map((u) => `Healing ${u.name} takes ${u.cost}`))])} (you have ${p.healPoints})${from ? `; ${from} can still add some` : ''}`);
  }
  if (!out.length) out.push('You have no Wounds in hand and no wounded Units');
  else if (wounds || can.length) {
    if (p.healFame) out.push('Each point spent also brings 1 Fame');
    if (p.healDraw && wounds) out.push('Each Wound healed from your hand also draws a card');
  }
  return out;
}

/** What mana of a color could do: `now`, something could use it at this moment. */
export interface Uses { colors: ManaColor[]; text: string; now: boolean }

/** What mana of these colors could still do, one line for each, or for those of which the same is true. `from`: what is paid with it. */
function colorUses(s: GameState, legal: Action[], colors: ManaColor[], from: (x: Payment, color: ManaColor) => boolean, any = false): Uses[] {
  const p = s.players[currentPlayerId(s)!];
  const lines = new Map<string, Uses>();
  const fight = fightAhead(s, p, legal);
  const night = isNight(s);
  for (const color of colors) {
    // (`any`: under a Mana Storm a gold or a black die stands for any basic color, by day and night.)
    const wild = color === 'gold' || (any && color === 'black');
    const off = any ? '' : color === 'gold' && night && !p.goldAnytime ? 'gold mana is of no use at night' : color === 'black' && !night && !p.blackAnytime ? 'black mana is of no use by day' : '';
    const powers = new Set<string>(), keeps = new Set<string>(), turns = new Set<string>();
    for (const a of legal) {
      if (!payments(a, s, p).some((x) => from(x, color))) continue;
      const name = a.type === 'playCard' ? CARDS[p.hand[a.handIndex]].name : a.type === 'useUnit' ? UNIT[p.units[a.unit].id].name : a.type === 'useSkill' ? SKILL[a.skill].name : a.type === 'enterSite' ? 'the altar here' : 'a Spell bought here';
      const rest = opsOf(a).filter((o) => o.op !== 'pay');
      if (rest.some((o) => o.op === 'polarize')) turns.add(name);
      else if (rest.length && rest.every((o) => o.op === 'crystal')) keeps.add(name);
      else powers.add(name);
    }
    // What only a fight would call for, while one can still start: a card's strong effect, or a Unit's.
    const inFight = new Set<string>();
    if (fight && !off) {
      const fits = (c: string | null | undefined): boolean => !!c && c !== 'black' && (c === color || wild);
      for (const id of p.hand) { const type = CARDS[id].type ?? 'basic'; if (id !== WOUND && (type === 'basic' || type === 'advanced') && fits(CARDS[id].color)) inFight.add(CARDS[id].name); }
      for (const u of p.units) if (!u.spent && !u.wounds && unitAbilitiesOf(s, u.id).some((x) => fits(x.mana))) inFight.add(UNIT[u.id].name);
      for (const name of [...powers, ...keeps]) inFight.delete(name);
    }
    const said = [
      ...(powers.size ? [`can power ${some(powers)}`] : []),
      ...(keeps.size ? [`can become a crystal with ${some(keeps)}`] : []),
      ...(turns.size ? [`can change color with ${some(turns)}`] : []),
      ...(inFight.size ? [`in a fight, can power ${some(inFight)}`] : []),
    ];
    const text = said.length ? said.join('; ') : off || 'nothing you have can use it now';
    const line = lines.get(text) ?? { colors: [], text, now: powers.size + keeps.size + turns.size > 0 };
    line.colors.push(color);
    lines.set(text, line);
  }
  return [...lines.values()];
}
/** What the mana tokens left could still do. */
export const manaUses = (s: GameState, legal: Action[], mana: Left['mana']): Uses[] =>
  colorUses(s, legal, COLORS.filter((c) => mana[c]), (x, color) => (color === 'gold' ? x.from === 'goldToken' : color === 'black' ? x.from === 'blackToken' : x.from === 'token' && x.color === color));

/** The dice nobody has taken from the Source. */
const freeDice = (s: GameState): ManaColor[] => s.source.filter((d) => d.takenBy === null).map((d) => d.color);
/** What a die still to be used could do, by the colors that lie free in the Source. */
export function dieUses(s: GameState, legal: Action[]): Uses[] {
  const p = s.players[currentPlayerId(s)!];
  const free = freeDice(s);
  return colorUses(s, legal, COLORS.filter((c) => free.includes(c)), (x, color) => (x.from === 'die' || x.from === 'blackDie') && s.source[x.index].color === color, p.stormDice);
}
/** The first few names of a list that can be long. */
const some = (names: Set<string>): string => { const all = [...names]; return all.length > 4 ? `${all.slice(0, 3).join(', ')} or ${all.length - 3} more` : joined(all, 'or'); };

/** How much more Move the next step or tile takes, where the hero has too little for any. */
function shortOf(s: GameState, p: Player): number | null {
  for (let more = 1; more <= 6; more++) {
    const rich = { ...s, players: s.players.map((x) => (x.id === p.id ? { ...x, movePoints: x.movePoints + more } : x)) };
    if (legalActions(rich).some((a) => a.type === 'move' || a.type === 'explore')) return more;
  }
  return null;
}

/** What the Move left could still do. */
export function moveUses(s: GameState, legal: Action[]): string[] {
  const p = s.players[currentPlayerId(s)!];
  const out: string[] = [];
  const reach = [...reachable(s)];
  const stand = reach.filter(([, r]) => !r.back);
  if (stand.length) {
    const fights = stand.filter(([, r]) => r.fight).length;
    out.push(`${stand.length === 1 ? '1 space is' : `${stand.length} spaces are`} in reach, lit on the map${fights ? `; ${fights === stand.length ? (fights === 1 ? 'going there' : 'each of them') : `${fights} of them`} would start a fight` : ''}`);
    // The places among them are named: they are what a walk is for. (Nothing is to be had at the portal.)
    const places = stand.flatMap(([k, r]) => { const h = s.hexes[k]; return h?.site && h.site !== 'portal' && !h.burned ? [{ name: h.site === 'city' && h.color ? `the ${h.color} city` : `a ${SITE_INFO[h.site].name.toLowerCase()}`.replace(/^a (?=[aeiou])/, 'an ').replace(/^an? (?=\w+s$)/, ''), cost: r.cost }] : []; }).sort((a, b) => a.cost - b.cost);
    if (places.length) out.push(`Among them: ${joined(places.slice(0, 4).map((x) => `${x.name} (${x.cost} Move)`))}`);
  } else if (reach.length) out.push('You can walk on, but not stop where it takes you');
  if (legal.some((a) => a.type === 'explore')) out.push(`Exploring a new tile costs ${exploreCost(s, p)} Move`);
  if (!out.length) {
    const more = shortOf(s, p);
    const from = sources('move', legal);
    out.push(more === null ? 'There is nowhere to go from here' : `Not enough for the next space: ${more} more Move would do${from ? `, and ${from} can still add some` : ''}`);
  }
  return out;
}

/** What the Influence left could still do, given the locals' options here (null where nobody deals). */
export function influenceUses(s: GameState, legal: Action[], here: Here): string[] {
  const p = s.players[currentPlayerId(s)!];
  const out: string[] = [];
  const discount = p.recruitDiscount?.amount ?? 0;
  // (Plundering and burning take no Influence.)
  const deals = here?.options.filter((o) => o.key !== 'plunder' && o.key !== 'burn') ?? [];
  for (const o of deals) {
    if (o.key === 'recruit' && o.acts.length) {
      const seen = new Map<string, { cost: number; full: boolean }>();
      for (const a of o.acts) if (a.type === 'recruit') {
        const id = s.offers.units[a.index];
        const cost = Math.max(0, UNIT[id].cost - discount - (a.bonds ? 5 : 0));
        const was = seen.get(id);
        if (!was || cost < was.cost) seen.set(id, { cost, full: a.disband !== undefined });
      }
      const units = [...seen].sort((a, b) => a[1].cost - b[1].cost);
      out.push(`Recruit ${joined(units.map(([id, x]) => `${UNIT[id].name} (${x.cost})`), 'or')}${units.every(([, x]) => x.full) ? ', in place of a Unit of yours' : ''}`);
    } else if (o.acts.length) out.push(`${o.label}: ${o.cost}`);
  }
  if (legal.some((a) => a.type === 'buy' && a.learn)) out.push(`Learning: an Advanced Action for ${p.learning!.cost} Influence`);
  if (!out.length) {
    // Why not, where there is someone to deal with; the same reason is given once.
    const whys = new Set(deals.map((o) => o.why));
    if (!deals.length) out.push('There is nobody here to deal with');
    else if (whys.size === 1) out.push([...whys][0]);
    else out.push(...deals.map((o) => `${o.label}: ${o.why.charAt(0).toLowerCase()}${o.why.slice(1)}`));
    const from = sources('influence', legal);
    if (from && deals.some((o) => o.why.startsWith('Needs '))) out.push(`${from.charAt(0).toUpperCase()}${from.slice(1)} can still add Influence`);
  }
  return out;
}

/** The warning. `act`: the number of the action it is about; `words`: what its button says; `gem`: so much mana of a color, drawn, and `die`: a die that shows it. */
export function leftoverHtml(l: Left, o: { act: number; words: string; ends: boolean; fixed: boolean; brings: string[]; move: string[]; influence: string[]; heal: string[]; mana: Uses[]; dice: Uses[]; icon: (what: 'move' | 'influence' | 'heal') => string; gem: (color: ManaColor, n: number) => string; die: (color: ManaColor) => string }): string {
  const section = (what: string, icon: string, title: string, lines: string[]): string => `<section class="pstep now" data-left="${what}"><h3>${icon}<span class="ask">${title}</span></h3><ul class="leftuses">${lines.map((x) => `<li>${x}</li>`).join('')}</ul></section>`;
  const part = (what: 'move' | 'influence' | 'heal', name: string, n: number, uses: string[]): string => (n ? section(what, o.icon(what), `${name} ${n}`, uses.map((x) => kw(x))) : '');
  const byColor = (uses: Uses[]): string[] => uses.map((x) => `<b>${esc(cap(joined(x.colors)))}:</b> ${kw(x.text)}`);
  const n = manaCount(l);
  const gems = COLORS.flatMap((c) => (l.mana[c] ? [o.gem(c, l.mana[c]!)] : [])).join('');
  const manaPart = n ? section('mana', '', `${n} mana <span class="leftgems">${gems}</span>`, byColor(o.mana)) : '';
  const dicePart = l.dice ? section('dice', '', `${l.dice} Source ${l.dice === 1 ? 'die' : 'dice'} you can still use <span class="leftgems">${o.dice.flatMap((x) => x.colors).sort((a, b) => COLORS.indexOf(a) - COLORS.indexOf(b)).map(o.die).join('')}</span>`, byColor(o.dice)) : '';
  const readyPart = l.ready.length ? section('ready', '', `Unused effect${l.ready.length === 1 ? '' : 's'}`, l.ready.map((x) => `<b>${esc(x.name)}:</b> ${kw(x.text)}`)) : '';
  return `<div class="choices cardpanel leftover at-side" data-leftover role="alertdialog" aria-label="You still have ${esc(amounts(l))}">
    <div class="phead2"><div><b>You still have ${esc(amounts(l))}</b><small>${o.ends ? 'What you do not use is lost when you finish your actions.' : 'Announcing takes your whole turn, and what you have now is lost.'}${n ? ' Crystals are kept.' : ''}</small></div></div>
    <div class="psteps">${part('move', 'Move', l.move, o.move)}${part('influence', 'Influence', l.influence, o.influence)}${part('heal', 'Healing', l.heal, o.heal)}${manaPart}${dicePart}${readyPart}</div>
    <div class="pfoot"><span class="psum"><small>${o.fixed ? `${LOCK} Cannot be undone${o.brings.length ? `. ${o.brings.map(esc).join('. ')}` : ''}` : 'Undo can still take this back until you end your turn'}</small></span><button class="primary go" data-keepplaying title="Back to your turn: nothing has been done (Esc)">Keep playing</button><button class="go" data-act="${o.act}" data-leaveanyway>${esc(o.words)} anyway${o.fixed ? LOCK : ''}</button></div></div>`;
}
const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
