/**
 * What an answer on the panel of decisions says (Sam, 2026-12-30: "Missing some verbs here, "get" a red crystal etc. Show
 * the icons too where applicable … A right arrow separating what you have to spend and what you get is appropriate for
 * many of these", and "only use the arrow if applicable though").
 *
 * The steps of an action (`decisionPath` in choices.ts) are short labels, "pay red crystal", "blue crystal", and much
 * goes by their exact words: which answer was picked, which die is taken, which card is meant. So they stay as they are,
 * and are put into words here, only where they are shown: what is given up first, then an arrow, then what comes of it,
 * each with a verb and with the game's own icon before it. Where nothing is given up there is no arrow.
 */
import { attackIcon, crystalSvg, dieSvg, iconSvg, manaColor } from './art';
import { cap, effectText, esc } from './text';
import { kw } from './glossary';
import type { Effect } from '../engine';

/** One thing that happens. `cost`: it is given up for the rest. `item`: mana or crystals, which are counted together. */
interface Bit { cost?: true; verb: string; words: string; item?: { color: string; what: 'crystal' | 'mana token'; n: number } }

const COLOR = '(?:red|blue|green|white|gold|black)';
const ATTACK = '(?:Siege |Ranged )?(?:Cold Fire |Fire |Ice )?';
const get = (words: string): Bit => ({ verb: 'get', words });
/** A whole sentence, or a verb with what belongs to it. */
const does = (words: string): Bit => ({ verb: '', words });
const pays = (verb: string, words: string): Bit => ({ cost: true, verb, words });
const andList = (xs: string[]): string => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const plural = (n: number, one: string): string => (n === 1 ? `a ${one}` : `${n} ${one}s`);

/** What is paid, as a thing: "pay red token" is "a red mana token". */
export function manaWords(what: string, article = true): string {
  const the = (kind: 'a' | 'the', words: string): string => (article ? `${kind} ${words}` : words);
  let m = /^(\w+) token(?: as (\w+))?$/.exec(what);
  if (m) return the('a', `${m[1]} mana token${m[2] ? ` (as ${m[2]})` : ''}`);
  m = /^(\w+) crystal$/.exec(what);
  if (m) return the('a', what);
  m = /^(\w+) Source die(?: as (\w+))?$/.exec(what);
  if (m) return the('the', `${m[1]} Source die${m[2] ? ` (as ${m[2]})` : ''}`);
  m = /^Source die as (\w+)$/.exec(what);
  if (m) return the('a', `Source die (as ${m[1]})`);
  m = /^stolen die \((\w+)\)$/.exec(what);
  if (m) return the('the', `stolen die (as ${m[1]})`);
  return what;
}

/** What is done to an enemy, or to all of them: with its name, or (`who` null) with "it", where the name stands above. */
export function enemyWords(who: string | null, parts: string[], all = false): string {
  let named = who === null;
  const of = (): string => { const first = !named; named = true; return first ? `of ${who}` : ''; };
  const its = (thing: string): string => { const o = of(); return o ? `the ${thing} ${o}` : `${all ? 'their' : 'its'} ${thing}`; };
  const it = (): string => { const first = !named; named = true; return first ? who! : all ? 'them' : 'it'; };
  const out: string[] = [];
  // (What is taken away is said at once: "take away its fortification and resistances".)
  const gone = parts.flatMap((x) => { const m = /^(?:loses?|no) (fortification|resistances)$/.exec(x); return m ? [m[1]] : []; });
  for (const part of parts) {
    const by = (n: string, thing: string): void => { out.push(`${n.startsWith('-') ? 'lower' : 'raise'} ${its(thing)} by ${n.replace(/^[+-]/, '')}`); };
    let m: RegExpExecArray | null;
    if (/^(?:does not attack|no attack this combat)$/.test(part)) out.push(`stop ${it()} from attacking`);
    else if ((m = /^attack ([+-]?\d+)$/.exec(part))) by(m[1], 'attack');
    else if ((m = /^Armor ([+-]?\d+)(.*)$/.exec(part))) { by(m[1], 'Armor'); out[out.length - 1] += m[2].replace(/\((-\d+) if fortified/, (_, n: string) => `(by ${n.slice(1)} if fortified`); }
    else if ((m = /^(?:loses?|no) (fortification|resistances)$/.exec(part))) { if (m[1] === gone[0]) out.push(`take away ${its(andList(gone))}`); }
    else if ((m = /^loses (\w+) Resistance$/.exec(part))) out.push(`take away ${its(`${m[1]} Resistance`)}`);
    else if ((m = /^destroyed(.*)$/.exec(part))) out.push(`destroy ${it()}${m[1]}`);
    else if ((m = /^its attack becomes (\w[\w ]*)$/.exec(part))) out.push(`make ${its('attack')} ${m[1]}`);
    else if (/^becomes Cumbersome$/.test(part)) out.push(`make ${it()} Cumbersome`);
    else if ((m = /^is no longer (.+)$/.exec(part))) out.push(`take away ${its(`${m[1]} ability`)}`);
    else if (/^walls ignored$|^ignore the walls/.test(part)) out.push(part.startsWith('walls') ? 'ignore the walls of the site' : part);
    else if ((m = /^Armor -1 per resistance(.*)$/.exec(part))) out.push(`lower ${its('Armor')} by 1 for each resistance${m[1]}`);
    else out.push(part);
  }
  return andList(out);
}
const FOE_PART = '(?:does not attack|no attack this combat|attack [+-]?\\d+|Armor [+-]?\\d+(?: \\([^()]*\\))?|Armor -1 per resistance(?: \\([^()]*\\))?|loses? fortification|no fortification|loses? resistances|no resistances|loses \\w+ Resistance|destroyed(?: \\([^()]*\\))?|its attack becomes [\\w ]+|becomes Cumbersome|is no longer [\\w -]+|ignore the walls of the site this turn)';
const FOE = new RegExp(`^(.+?): (${FOE_PART}(?:, ${FOE_PART})*)$`);
const foeParts = (text: string): string[] => text.match(new RegExp(FOE_PART, 'g'))!;
/** The same done to one of several enemies: "lower the attack of one enemy by 2". Null where it is not the same, or something else. */
export function toOneEnemy(labels: string[]): string | null {
  const what = new Set(labels.map((x) => FOE.exec(x)?.[2] ?? ''));
  return what.size === 1 && !what.has('') ? enemyWords('one enemy', foeParts([...what][0])) : null;
}
/** What is done to an enemy, said without its name, which stands beside it: "attack -1" is "lower its attack by 1". Null: something else. */
export const toEnemy = (text: string): string | null => (new RegExp(`^${FOE_PART}(?:, ${FOE_PART})*$`, 'i').test(text) ? enemyWords(null, foeParts(text.charAt(0).toLowerCase() === 'a' && /^armor/i.test(text) ? cap(text) : /^armor/i.test(text) ? cap(text) : text.charAt(0).toLowerCase() + text.slice(1))) : null);

type Rule = [RegExp, (m: RegExpMatchArray) => Bit[]];
const item = (n: number, color: string, what: 'crystal' | 'mana token'): Bit => ({ verb: 'get', words: '', item: { color, what, n } });
const RULES: Rule[] = [
  // ---- What is given up.
  [/^pay nothing more$/, () => []],
  [/^pay (?!\d)([\w ]+ mana)$/, (m) => [pays('pay', m[1])]],
  [/^pay (?!\d)(.+)$/, (m) => (manaWords(m[1]) === m[1] ? [] : [pays('pay', manaWords(m[1]))])],
  [/^this Unit is wounded$/, () => [pays('', 'this Unit takes a Wound')]],
  [/^take a Wound$/, () => [pays('take', 'a Wound')]],
  [/^throw away (a Wound|\d Wounds)$/, (m) => [does(`throw away ${m[1]}`)]],
  [/^throw away a Wound; it goes to (.+)$/, (m) => [does(`give a Wound from your hand to ${m[1]}`)]],
  [/^throw away (\d) Wounds; one of them goes to (.+)$/, (m) => [does(`throw away ${m[1] === '2' ? 'a Wound' : `${Number(m[1]) - 1} Wounds`} and give another to ${m[2]}`)]],
  [/^discard nothing$/, () => []],
  [/^discard Wound$/, () => [pays('discard', 'a Wound')]],
  [/^discard a Wound, draw a card$/, () => [does('discard a Wound and draw a card')]],
  [/^(discard|throw away) ([^,;:]+)$/, (m) => [pays(m[1], m[2])]],
  [/^with (.+)$/, (m) => [pays('play', `${m[1]} with it`)]],
  [/^a Wound, played sideways$/, () => [pays('play', 'a Wound sideways')]],
  [/^give up the (.+) token$/, (m) => [pays('give up', `the ${m[1]} token`)]],
  [/^spend (\d+) Move left from before the fight$/, (m) => [pays('spend', `${m[1]} Move left from before the fight`)]],
  [new RegExp(`^(${COLOR}) (token|crystal|Source die|stolen die) becomes (\\w+) mana$`), (m) => [pays('spend', manaWords(m[2] === 'stolen die' ? `stolen die (${m[1]})` : `${m[1]} ${m[2]}`).replace(/ \(as .*/, '')), item(1, m[3], 'mana token')]],
  [/^recruit (.+?) for free( under Bonds of Loyalty)?, disbanding (.+)$/, (m) => [pays('disband', m[3]), does(`recruit ${m[1]} for free${m[2] ?? ''}`)]],
  // ---- What comes of it.
  [new RegExp(`^(${COLOR}) crystal$`), (m) => [item(1, m[1], 'crystal')]],
  [new RegExp(`^(?:gain )?(\\d) (${COLOR}) crystals$`), (m) => [item(Number(m[1]), m[2], 'crystal')]],
  [new RegExp(`^(?:\\d\\w\\w mana token: )?(${COLOR})(?: mana token)?$`), (m) => [item(1, m[1], 'mana token')]],
  [new RegExp(`^(\\d) (${COLOR}) mana tokens? now$`), (m) => [get(`${m[1]} ${m[2]} mana tokens now`)]],
  [new RegExp(`^1 (${COLOR}) mana token at the start of each of your later turns$`), (m) => [get(`a ${m[1]} mana token at the start of each of your later turns`)]],
  [new RegExp(`^crystal from the (${COLOR}) die$`), (m) => [item(1, m[1], 'crystal'), does(`re-roll the ${m[1]} Source die`)]],
  [new RegExp(`^set the (${COLOR}) Source die to (${COLOR})$`), (m) => [does(`turn the ${m[1]} Source die to ${m[2]}`)]],
  [new RegExp(`^(?:set|turn) the (${COLOR}) Source die$`), (m) => [does(`turn the ${m[1]} Source die`)]],
  [/^put (?:on top of|under) the deck$/, (m) => [does(m[0].replace('the deck', 'your deck'))]],
  [new RegExp(`^to (${COLOR}), for 2 ${COLOR} mana tokens$`), (m) => [item(2, m[1], 'mana token')]],
  [new RegExp(`^claim the (${COLOR}) die(?: \\((.+)\\))?$`), (m) => [does(`keep the ${m[1]} Source die until the Round ends${m[2] ? `, and until then ${m[2]}` : ''}`)]],
  [new RegExp(`^${ATTACK}Attack \\d+$`), (m) => [get(m[0])]],
  [new RegExp(`^(${ATTACK}Attack \\d+) on (.+)$`), (m) => [get(`${m[1]} against ${m[2]}`)]],
  [/^(?:Fire |Ice |Cold Fire )?Block \d+$/, (m) => [get(m[0])]],
  [/^(?:Move|Influence) \d+$/, (m) => [get(m[0])]],
  [/^Influence (\d) after (\d) for Units$/, (m) => [get(m[1] === '0' ? `no Influence, as all ${m[2]} are spent on Units` : `Influence ${m[1]}, after ${m[2]} spent on Units`)]],
  [/^(Move \d+), kept for this fight$/, (m) => [get(`${m[1]} for this fight`)]],
  [/^Heal (\d+)(, Fame \+1 for each point spent)?( \(nothing to heal\))?$/, (m) => [does(`heal ${m[1]}${m[2] ? ' and get Fame +1 for each point spent' : ''}${m[3] ?? ''}`)]],
  [/^draw (\d+)$/, (m) => [does(`draw ${m[1] === '1' ? 'a card' : `${m[1]} cards`}`)]],
  [/^draw (\d+) more at end of turn$/, (m) => [does(`draw ${m[1]} more card${m[1] === '1' ? '' : 's'} at the end of your turn`)]],
  [/^Reputation -(\d+)$/, (m) => [{ verb: 'lose', words: `${m[1]} Reputation` }]],
  [/^(?:Reputation|Fame) \+\d+$/, (m) => [get(m[0])]],
  [/^one more Source die this turn$/, () => [does('use one more Source die this turn')]],
  [/^(ready|heal) (?!\d)([^,;:]+)$/, (m) => [{ verb: m[1], words: m[2] }]],
  [/^(.+) carries it$/, (m) => [does(`give this Banner to ${m[1]}`)]],
  [/^by its Banner of Courage$/, (m) => [does(m[0])]],
  [/^take (.+) to hand$/, (m) => [does(`take ${m[1]} into your hand`)]],
  [/^take (.+) to the discard pile$/, (m) => [does(`take ${m[1]} into your discard pile`)]],
  [/^cast (.+) from the offer$/, (m) => [does(m[0])]],
  [/^(\d) random cards from the discard pile go (on top of|under) the deck$/, (m) => [does(`put ${m[1]} random cards from your discard pile ${m[2]} your deck`)]],
  [/^(?!put )([^,;:]+) from the offer$/, (m) => [does(`use ${m[1]} from the offer`)]],
  [/^recruit (.+) for free$/, (m) => [does(m[0])]],
  [/^(.+)'s effect (once more|\d more times)$/, (m) => [does(`then use ${m[1]} ${m[2]}`)]],
  [/^spend (.+)'s (?!Units$)(.+)$/, (m) => [does(`turn ${m[1]}'s ${m[2]} from ready to spent`)]],
  [/^spend none of (.+)'s Units$/, (m) => [does(`leave ${m[1]}'s Units as they are`)]],
  [new RegExp(`^target all enemies: (${FOE_PART}(?:, ${FOE_PART})*)(; walls ignored)?$`, 'i'), (m) => [does(`${enemyWords('all enemies', foeParts(m[1]), true)}${m[2] ? ' and ignore the walls of the site' : ''}`)]],
  [/^target (one (?:unfortified )?enemy): (.+)$/i, (m) => [does(enemyWords(m[1], m[2].match(new RegExp(FOE_PART, 'g')) ?? [m[2]]))]],
  [FOE, (m) => [does(enemyWords(m[1], foeParts(m[2])))]],
  [/^duel (.+): (Attack 1) against it in the Attack phase, Fame \+1 if it falls with no Unit's help$/, (m) => [does(`duel ${m[1]}: get ${m[2]} against it in the Attack phase, and Fame +1 if it falls with no Unit's help`)]],
  [new RegExp(`^(${COLOR}): gain a crystal of the colour named; (.+)$`), (m) => [item(1, m[1], 'crystal'), does(m[2].replace('a Spell or Action card of it', `a ${m[1]} Spell or Action card`))]],
  [new RegExp(`^(${COLOR}): (?:Wounds for its crystals \\((.+)\\)|nobody holds a crystal of it); then 2 ${COLOR} crystals$`), (m) => {
    const who = (m[2] ?? '').split(', ').filter(Boolean).map((x) => /^(.*) (\d+)$/.exec(x)!);
    const own = who.find((x) => x[1] === 'you');
    const wounds = (x: RegExpExecArray): string => plural(Number(x[2]), 'Wound');
    return [...(own ? [pays('take', wounds(own))] : []), item(2, m[1], 'crystal'), ...who.filter((x) => x !== own).map((x) => does(`${x[1]} takes ${wounds(x)}`))];
  }],
  [new RegExp(`^(${COLOR}) mana token; (until your next turn .+)$`), (m) => [item(1, m[1], 'mana token'), does(m[2])]],
  [/^\+1 per enemy feature$/, () => [does('add 1 to it for each ability, resistance and attack element of the enemy')]],
  [/^then (Fire Attack \d+)$/, (m) => [does(`get ${m[1]} once the enemy is blocked`)]],
  [/^(ignores Swift|destroys the blocked enemy.*)$/, (m) => [does(m[1].startsWith('ignores') ? 'ignore Swift' : `destroy the enemy you block${m[1].slice('destroys the blocked enemy'.length)}`)]],
  [/^the enemy you block gets Armor -(\d+)(.*)$/, (m) => [does(`lower the Armor of the enemy you block by ${m[1]}${m[2]}`)]],
  [/^blocked enemy Armor -(\d+)(.*)$/, (m) => [does(`lower the Armor of the blocked enemy by ${m[1]}${m[2]}`)]],
  [/^pay (\d) less for (.+) \(not below 0\) this turn$/, (m) => [does(`pay ${m[1]} less Move for ${m[2]} this turn`)]],
  [/^pay \d less Move for .+$/i, (m) => [does(m[0].charAt(0).toLowerCase() + m[0].slice(1))]],
  [/^pay (\d) less for (.+)$/, (m) => [does(`pay ${m[1]} less Move for ${m[2]}`)]],
  [/^(?:cross lakes|pay \d Move)\b.*this turn$/, (m) => [does(m[0])]],
  [/^at end of turn it goes (under|back on top of) the deck$/, (m) => [does(`put this card ${m[1]} your deck at the end of your turn`)]],
  [/^at end of turn: (take back .+)$/, (m) => [does(`at the end of your turn, ${m[1]}`)]],
  [/^in a fight this turn, Move becomes Attack one for one(, or Ranged Attack two for one)?$/, (m) => [does(`in a fight this turn, use Move as Attack, one for one${m[1] ? ', or as Ranged Attack, two for one' : ''}`)]],
  [/^Influence can be used as (.*Block) this turn$/, (m) => [does(`use Influence as ${m[1]} this turn`)]],
  [/^once this turn: an Advanced Action from the offer for (\d+) Influence, to (hand|the discard pile)$/, (m) => [does(`once this turn, you may pay ${m[1]} Influence for an Advanced Action from the offer, into your ${m[2].replace('the ', '')}`)]],
  [/^after (each|one) step, may discard a card for a crystal$/, (m) => [does(`after ${m[1] === 'each' ? 'each space' : 'one space'} you move, you may discard a card for a crystal of its colour`)]],
  [/^\+1 Move from (every other|the next) Move card$/, (m) => [get(`1 more Move from ${m[1]} Move card`)]],
  [/^Fame \+\d(?: and Reputation \+\d)? if you spend Influence at a site this turn$/, (m) => [get(m[0])]],
  [/^(?:Fame \+\d and )?Reputation \+\d for each Unit recruited this turn$/, (m) => [get(m[0])]],
  [/^cards played sideways give (Attack \d) each until the fight ends$/, (m) => [get(`${m[1]} from each card played sideways until the fight ends`)]],
  [/^Fame \+1 for each .+$/, (m) => [get(m[0])]],
  [/^roll for a Wound$/, () => [does('roll a die and take a Wound if it is black or red')]],
  [/^roll (a die|\d dice): a Wound for each black or red$/, (m) => [does(`roll ${m[1]} and take a Wound ${m[1] === 'a die' ? 'if it is black or red' : 'for each black or red one'}`)]],
  [/^roll (\d) dice for crystals$/, (m) => [does(`roll ${m[1]} dice and get a crystal for each`)]],
  [/^Units (get .+|gain .+)$/, (m) => [does(`your Units ${m[1].replace(/^gain/, 'get')}`)]],
  [/^endless (.+)$/, (m) => [get(m[0])]],
  [/^gold mana works at night$/, () => [does('use gold mana at night too')]],
  [/^(garrisons and ruins nearby) are seen as by day$/, (m) => [does(`see ${m[1]} as by day`)]],
  [/^your Reputation is ignored this turn$/, () => [does('ignore your Reputation this turn')]],
  [/^all your attacks this combat are Cold Fire$/, () => [does('make all your attacks this combat Cold Fire')]],
  [/^all your attacks this combat count as Siege too$/, () => [does('count all your attacks this combat as Siege too')]],
  [/^(.+) is turned face down$/, () => [does('this Skill turns face down')]],
  [/^it turns face down (.+)$/, (m) => [does(`this Skill turns face down ${m[1]}`)]],
  [/^keep the (.+) token$/, (m) => [does(m[0])]],
  [/^marker to (.+)$/, (m) => [does(`move the marker to ${m[1]}`)]],
  [/^gives (\d), or (\d) with a (\w+) card$/, (m) => [does(`the card you play sideways gives ${m[1]}, or ${m[2]} if it is ${m[3]}`)]],
  // ---- What answers a question asked of a player at any time.
  [/^Mind (?:Read|Steal): give up (.+)$/, (m) => [does(`give up ${m[1]}`)]],
  [/^Mind Steal: take nothing$/, () => [does('take nothing')]],
  [/^Mind Steal: take (.+?) from (.+)$/, (m) => [does(`take ${m[1]} from ${m[2]} into your hand`)]],
  [new RegExp(`^Take a (${COLOR}) crystal$`), (m) => [item(1, m[1], 'crystal')]],
  // ---- The options printed on a card, a Skill or a Unit, where one is closed for now (text.ts, effectText).
  [/^Heal a Unit$/i, () => [does('heal a Unit')]],
  [/^Fire (Attack|Block) (\d+), \+(\d) per enemy$/, (m) => [get(`Fire ${m[1]} ${m[2]}, and ${m[3]} more for each enemy`)]],
  [/^Block equal to your space's Move cost(.*)$/, (m) => [get(m[0].replace(' cost', ' cost'))]],
];
/** Sentences that say what they do as they stand. */
const WHOLE = /^(?:fly |go underground |this turn |use |get back |re-roll |ignore |your |the next |until your next turn|while this fight |each other hero |all your attacks |hold |make |count |turn |stop |recruit |throw away every |give |physical attacks |ready |take away |no effect$|an? )/i;

const NOTE = /^(.*) \(((?:pay [\w ]+ mana|this Unit is wounded)(?:; this Unit is wounded)?)\)$/;
const known = new Map<string, { bits: Bit[]; sure: boolean }>();
/** A step in its parts. `sure`: every part of it was understood. */
function parse(label: string): { bits: Bit[]; sure: boolean } {
  const had = known.get(label);
  if (had) return had;
  const out = ((): { bits: Bit[]; sure: boolean } => {
    // What a Unit's ability costs stands behind it in brackets: "Attack 6 (this Unit is wounded)".
    const note = NOTE.exec(label);
    if (note) { const first = parse(note[1]); return { bits: [...note[2].split('; ').flatMap((x) => parse(x).bits), ...first.bits], sure: first.sure }; }
    const priced = /^(.*), for (\w+(?: and \w+)*) mana$/.exec(label);
    if (priced) { const first = parse(priced[1]); return { bits: [pays('pay', `${priced[2]} mana`), ...first.bits], sure: first.sure }; }
    for (const [re, bits] of RULES) { const m = re.exec(label); if (m) return { bits: bits(m), sure: true }; }
    // Several steps in one label: "Heal 1, draw 1", "Move 2; pay 1 less Move for forests".
    for (const m of label.matchAll(/, |; /g)) {
      const head = parse(label.slice(0, m.index));
      if (!head.sure) continue;
      const rest = parse(label.slice(m.index! + m[0].length));
      if (rest.sure) return { bits: [...head.bits, ...rest.bits], sure: true };
    }
    if (WHOLE.test(label)) return { bits: [does(label.charAt(0).toLowerCase() + label.slice(1))], sure: true };
    return { bits: [does(label)], sure: false };
  })();
  known.set(label, out);
  return out;
}
/** Whether a step is one that has words here; a test asks it of every step there is. */
export const understood = (label: string): boolean => parse(label).sure;

/** Whether a step gives something up, and whether steps bring nothing but that. */
export const costs = (labels: string[]): boolean => { const bits = labels.flatMap((x) => parse(x).bits); return bits.length > 0 && bits.every((x) => x.cost); };

/** Mana and crystals, counted together: "a red, blue and white crystal", "2 blue crystals". */
function items(bits: Bit[]): string {
  const sum: NonNullable<Bit['item']>[] = [];
  for (const { item: x } of bits) { const same = sum.find((y) => y.color === x!.color && y.what === x!.what); if (same) same.n += x!.n; else sum.push({ ...x! }); }
  if (sum.length > 1 && sum.every((x) => x.n === 1 && x.what === sum[0].what)) return `a ${andList(sum.map((x) => x.color))} ${sum[0].what}`;
  return andList(sum.map((x) => plural(x.n, `${x.color} ${x.what}`)));
}
/** What stands as a sentence of its own, with somebody or something else that does it. */
const SENTENCE = /^(?:until |each other |your |the |this (?:Skill|turn) |all your |nobody |while |after |once |in a fight |at the end )/;
/** Parts one after another as a sentence, those of one verb together. */
function clauses(bits: Bit[]): string {
  const out: string[] = [];
  for (let i = 0; i < bits.length;) {
    let end = i + 1;
    while (end < bits.length && bits[i].verb && bits[end].verb === bits[i].verb) end++;
    const group = bits.slice(i, end);
    const things: string[] = [];
    const mana = group.filter((x) => x.item);
    let told = false;
    for (const x of group) { if (!x.item) things.push(x.words); else if (!told) { told = true; things.push(items(mana)); } }
    const counted = repeated(things);
    out.push(`${bits[i].verb ? `${bits[i].verb} ` : ''}${counted.some((x) => /[,;]| and /.test(x)) && counted.length > 1 ? counted.join(', and ') : andList(counted)}`);
    i = end;
  }
  const said = repeated(out);
  if (said.length < 2) return said.join('');
  return said.some((x) => /[,;:]| and /.test(x) || SENTENCE.test(x)) ? said.join('; ') : andList(said);
}
/** The same thing several times over is said once: "Move 2, three times". */
function repeated(xs: string[]): string[] {
  const n = new Map<string, number>();
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].map(([x, k]) => (k === 1 ? x : `${x}${k === 2 ? ' twice' : ` ${['', '', '', 'three', 'four', 'five', 'six'][k] ?? k} times`}`));
}

/** The same done to one enemy after another is said once, of all of them. */
function joined(bits: Bit[], re: RegExp, words: (m: RegExpExecArray, foes: string[]) => string): void {
  const at = bits.flatMap((x, i) => (re.test(x.words) ? [i] : []));
  if (at.length < 2) return;
  const all = at.map((i) => re.exec(bits[i].words)!);
  bits[at[0]] = { ...bits[at[0]], words: words(all[0], all.map((m) => m[m.length - 1])) };
  for (const i of at.slice(1).reverse()) bits.splice(i, 1);
}

/**
 * These steps in plain words: what they cost, an arrow, what they bring. With no cost, or nothing for it, no arrow.
 */
export function say(labels: string[]): string {
  let steps = labels.filter((x) => x !== 'No more');
  // Two answers that make one thing: the die, and the colour it is turned to; where cards go, and which.
  const die = steps.findIndex((x) => /^set the \w+ Source die$/.test(x));
  const to = steps.findIndex((x) => /^to \w+, for /.test(x));
  if (die >= 0) steps[die] = to >= 0 ? `${steps[die]} to ${/^to (\w+)/.exec(steps[to])![1]}` : steps[die].replace(/^set/, 'turn');
  const put = steps.findIndex((x) => /^put (?:on top of|under) the deck$/.test(x));
  if (put >= 0) { const cards = steps.slice(put + 1); steps = [...steps.slice(0, put), cards.length ? `give ${andList(cards)}` : steps[put]]; if (cards.length) known.set(steps[put], { bits: [does(`put ${andList(cards)} ${labels.find((x) => /^put on top/.test(x)) ? 'on top of' : 'under'} your deck`)], sure: true }); }
  // What a Unit's ability costs is said once: with what pays for it, where that is chosen.
  const chosen = steps.some((x) => /^pay (?!\d)/.test(x) && !/ mana$/.test(x));
  const bits = steps.flatMap((x) => { const { bits: found } = parse(x); return chosen ? found.filter((b) => !(b.cost && b.verb === 'pay' && / mana$/.test(b.words))) : found; });
  joined(bits, /^stop (.+) from attacking$/, (_, foes) => `stop ${andList(foes)} from attacking`);
  joined(bits, /^(.+Attack \d+) against (.+)$/, (m, foes) => `${m[1]} against ${andList(foes)}`);
  for (let i = 1; i < bits.length; i++) if (bits[i - 1].verb === 'ready' && bits[i].verb === 'heal' && bits[i].words === bits[i - 1].words) bits.splice(i - 1, 2, { verb: 'ready and heal', words: bits[i].words });
  const costs = bits.filter((x) => x.cost);
  const gets = bits.filter((x) => !x.cost);
  return [clauses(costs), clauses(gets)].filter(Boolean).join(' → ').replace('(nothing to an enemy with ', '(it does nothing to one with ');
}

/** One of several, the verb they share said once: "get Move 3 or Influence 3". */
export function either(words: string[]): string {
  const got = words.filter((w) => w.startsWith('get ')).map((w) => w.slice(4));
  const cast = words.map((w) => /^cast (.+) from the offer$/.exec(w)?.[1]);
  if (words.length > 1 && cast.every(Boolean)) return `cast ${cast.join(' or ')} from the offer`;
  const list = (xs: string[]): string => (xs.length > 2 ? `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}` : xs.join(' or '));
  const rest = words.filter((w) => !w.startsWith('get '));
  // (Things to get may hold an "or" or a comma of their own.)
  const simple = got.every((x) => !/,| or /.test(x));
  return [...(got.length ? [`get ${simple ? list(got) : got.join(', or ')}`] : []), ...rest].join(got.length > 1 || rest.length > 1 ? ', or ' : ' or ');
}

/** What gives a number of something, which the card prints without a verb: "Move 4", "Siege Attack 3". */
const GIVES = new RegExp(`^(?:${ATTACK}Attack|(?:Fire |Ice |Cold Fire )?Block|Move|Influence) (?:\\d|equal)`);
const TIMES = ['', 'once', 'twice', 'three times'];
/**
 * What a card half does, for the line under its name on the panel: as printed on the card (text.ts), but with an arrow
 * where something is given up for it, and a verb at its head.
 */
export function headline(e: Effect): string {
  const plain = (x: Effect): string => {
    if (x.kind === 'choice' && !x.options.some((o) => o.kind === 'all' && (!o.effects.length || o.effects[0].kind === 'tempo' || o.effects.some((y) => y.kind === 'tempo')))) return either(x.options.map(plain));
    const t = effectText(x, true).replace(/\b(\w+(?:\/\w+)+) mana token/, (_, colors: string) => `${colors.replace(/\/(?=[^/]*$)/, ' or ').replace(/\//g, ', ')} mana token`);
    if (understood(t)) return say([t]);
    const words = t.replace(/\bgain\b/gi, (g) => (g === 'Gain' ? 'Get' : 'get'));
    return GIVES.test(words) ? `get ${words}` : words.charAt(0).toLowerCase() + words.slice(1);
  };
  const swap = (cost: string, brings: string): string => `${cost} → ${brings}`;
  const words = (): string => {
    switch (e.kind) {
      case 'decompose': return swap('throw away an Action card', e.others ? 'get a crystal of each of the other three colours' : 'get 2 crystals of its colour');
      case 'multiply': return swap('throw away an Action card', `use its ${e.strong ? 'strong' : 'basic'} effect ${TIMES[e.times]}${e.strong ? ', for free' : ''}`);
      case 'gainFromOffer': {
        const what = e.which === 'advanced' ? 'an Advanced Action' : 'a Spell';
        return swap(e.cost === 'mana' ? 'pay one mana' : 'throw away an Action card', `take ${what} of ${e.cost === 'mana' ? 'that' : 'its'} colour from the offer into your ${e.to === 'hand' ? 'hand' : 'discard pile'}${e.crystal ? ', and get a crystal of that colour' : ''}`);
      }
      case 'offerSpell': return swap('discard a card', 'cast a Spell of its colour from the offer, which you pay for as usual; it stays in the offer');
      case 'discardFor': return swap('discard a card', `get Move ${e.amount}, Influence ${e.amount}, Attack ${e.amount} or Block ${e.amount}`);
      case 'boost': return swap('play another Action card with it', `get its strong effect for free, with ${e.bonus} more Move, Influence, Attack or Block`);
      case 'crystallize': return e.free ? 'get a crystal of any colour' : swap('pay one mana', 'get a crystal of its colour');
      case 'payFor': return swap('pay one mana', Object.entries(e.options).map(([color, x]) => `${plain(x!).replace(/^get /, '')} for ${color}`).join(', ').replace(/^/, 'get ').replace(/, (?=[^,]*$)/, ' or ') + ' mana');
      case 'all': {
        const [first, ...rest] = e.effects;
        return first?.kind === 'takeWound' && rest.length ? swap('take a Wound', plain({ ...e, effects: rest })) : plain(e);
      }
      case 'choice': {
        const wound = e.options.findIndex((x) => x.kind === 'all' && x.effects[0]?.kind === 'takeWound');
        return wound < 0 ? plain(e) : `${either(e.options.filter((_, i) => i !== wound).map(plain))}, or ${headline(e.options[wound]).replace(/^T/, 't')}`;
      }
      default: return plain(e);
    }
  };
  return cap(words().replace(/a red, blue, green or white mana token(?:,)? or (?:get )?a gold mana token(?:,)? or (?:get )?a black mana token/, 'a mana token of any colour, gold and black too')
    .replace(/, pick a terrain: −(\d) Move \(min (\d)\)/, ' and pay $1 Move less for a terrain you pick (not below $2)'));
}
/** What a Skill does, as its tile says it, with an arrow where it says that something is given up for something else. */
export const skillLine = (text: string): string => text
  .replace(/\bGain\b/g, 'Get').replace(/\bgain\b/g, 'get')
  .replace('Pay one mana of any colour to throw away a Wound', 'Pay one mana of any colour → throw away a Wound')
  .replace('Discard a Wound for a red or black mana token, or a non-Wound card for a white or green one', 'Discard a Wound → get a red or black mana token. Or discard another card → get a white or green mana token')
  .replace('Keep one enemy token defeated this turn, or discard a kept token for Attack', 'Keep one enemy token defeated this turn. Or discard a kept token → get Attack');

/** What a button beside the panels does (`actionText`), with an arrow where it says that something is given up for something else. */
const DEEDS: [RegExp, string][] = [
  [/^Rest \(discard (.+) and all Wounds in hand\)$/, 'Rest: discard $1 and all Wounds in hand'],
  [/^Slow recovery \(discard one Wound\)$/, 'Slow recovery: discard one Wound'],
  [/^(Agility|Diplomacy): spend (\d+ (?:Move|Influence)) as (.+)$/, '$1: spend $2 → get $3'],
  [/^Wings of Night: (.+) does not attack \((\d+) Move\)$/, 'Wings of Night: spend $2 Move → stop $1 from attacking'],
  [/^Slow (.+): its attack drops by (\d+) for the Move spent$/, 'Slow $1: spend your Move → lower its attack by $2'],
  [/^Savage Harvesting: discard (.+) for (a \w+ crystal)$/, 'Savage Harvesting: discard $1 → get $2'],
  [/^Recruit (.+?) \((\d+)\)( under Bonds of Loyalty)?, disbanding (.+)$/, 'Pay $2 Influence and disband $4 → recruit $1$3'],
  [/^Recruit (.+?) \((\d+)\)(.*)$/, 'Pay $2 Influence → recruit $1$3'],
  [/^Buy (.+) \(7 Influence\)$/, 'Pay 7 Influence → get $1'],
  [/^Buy (an Artifact) \(12\)$/, 'Pay 12 Influence → get $1'],
  [/^(?:Buy|Learn) (.+?)( at the monastery)? \(6\)$/, 'Pay 6 Influence → get $1$2'],
  [/^Learning: take (.+) \((\d+) Influence\)$/, 'Learning: pay $2 Influence → get $1'],
  [/^Plunder the village \((draw .+), Reputation -1\)$/, 'Plunder the village: lose 1 Reputation → $1 cards'],
  [/^Burn the monastery \(Reputation -3\)$/, 'Burn the monastery: lose 3 Reputation and fight for an Artifact'],
  [/^Enter the ruins: pay (.+) at the altar for (\d+) Fame(?:: (.+))?$/, 'Enter the ruins: pay $1 at the altar → get $2 Fame|$3'],
  [/^Take (a \w+ crystal)$/, 'Get $1'],
];
export function deed(text: string): string {
  const rule = DEEDS.find(([re]) => re.test(text));
  // (An altar's mana is told by what it is taken from.)
  return rule ? text.replace(...rule).replace(/pay [^→]+? at the altar (→ [^|]+)\|(.+)$/, (_, brings: string, mana: string) => `pay ${mana.split(' + ').map((x) => (/^\d/.test(x) ? x : manaWords(x))).join(', ').replace(/, (?=[^,]*$)/, ' and ')} at the altar ${brings}`).replace(/\|$/, '') : text;
}
/** That as part of a page: with the icons of what it gives up and brings, where it does both. */
export const deedText = (text: string, terms = true): string => { const words = deed(text); return words.includes('→') ? iconText(words, terms, 15) : terms ? kw(words) : esc(words); };

// ---------------------------------------------------------------- the icons

/** Each icon is one character of its own in the text until the text becomes a page, so that nothing else can match it. */
const ICONS: string[] = [];
const mark = (name: string): string => { let i = ICONS.indexOf(name); if (i < 0) i = ICONS.push(name) - 1; return String.fromCharCode(0xe000 + i); };
const MARKS = /[\ue000-\uf8ff]/g;
const picture = (ch: string, size: number): string => {
  const [name, of] = ICONS[ch.charCodeAt(0) - 0xe000].split(':');
  const svg = name === 'crystal' ? crystalSvg(of, size) : name === 'token' ? `<i class="tok" style="background:${manaColor(of)}"></i>` : name === 'die' ? dieSvg(of, false, size) : name === 'attack' ? attackIcon(of, size) : iconSvg(name, size);
  return svg && `<span class="ic" data-ic="${name}" aria-hidden="true">${svg}</span>`;
};
const ELEMENT_OF: Record<string, string> = { 'cold fire': 'coldFire', fire: 'fire', ice: 'ice' };
const ANY_CASE = COLOR.replace(/\b([a-z])/g, (c) => `[${c}${c.toUpperCase()}]`);
const COLORED = new RegExp(`\\b(${ANY_CASE})\\b(?=((?:,? (?:and |or )?(?:an? )?|/)${COLOR}\\b)*(?:,? (?:mana|crystals?|tokens?|Source die|die|dice|one)\\b))`, 'g');

/** Marks the mana, crystals and dice of a text: mana is round, a crystal is cut. */
const withMana = (text: string): string => text.replace(COLORED, (all, color: string, _more, at: number, whole: string) => {
  const noun = new RegExp(`^(?:(?:,? (?:and |or )?(?:an? )?|/)?(?:${ANY_CASE})\\b)*,? (mana|crystal|token|Source die|die|dice|one)`).exec(whole.slice(at))?.[1] ?? 'mana';
  return `${mark(`${noun === 'crystal' ? 'crystal' : /die|dice/.test(noun) || (noun === 'one' && /\broll\b/.test(whole)) ? 'die' : 'token'}:${color.toLowerCase()}`)}${all}`;
});
/** Marks every thing of the game that a text names by the icon it has everywhere else. */
export function withIcons(text: string): string {
  return withMana(text)
    .replace(/\b(?:(Siege|Ranged) )?(?:(Cold Fire|Fire|Ice) )?(Siege )?Attack (?=\d)/g, (all, kind: string | undefined, element: string | undefined, late: string | undefined) => `${kind === 'Siege' || late ? mark('siege') : kind ? mark('ranged') : mark(`attack:${ELEMENT_OF[(element ?? '').toLowerCase()] ?? 'physical'}`)}${all}`)
    .replace(/\b(?:(?:Cold Fire|Fire|Ice) )?Block (?=\d)/g, (all) => `${mark('block')}${all}`)
    .replace(/(?<![−-])\b(?:Move \d|\d (?:more |less )?Move\b)/g, (all) => `${mark('move')}${all}`)
    .replace(/\b(?:Influence \d|\d Influence\b)/g, (all) => `${mark('influence')}${all}`)
    .replace(/\bheal\b(?= )/gi, (all) => `${mark('heal')}${all}`)
    .replace(/(?<!\+)\b(?:Fame \+?\d|\d Fame\b)/g, (all) => `${mark('fame')}${all}`)
    .replace(/\b(?:Reputation [+-]?\d|\d Reputation\b)/g, (all) => `${mark('reputation')}${all}`)
    .replace(/\b(?:an? |one |two |\d )?Wounds?\b/gi, (all) => (/^(?:an?|one|two|\d) /i.test(all) ? all.replace(/ /, ` ${mark('wound')}`) : `${mark('wound')}${all}`))
    .replace(/\bdraws? (?=an? |\d|two )/gi, (all) => `${mark('draw')}${all}`)
    .replace(/(^|[→;,:] |\band |\bor )(discard|throw away)(?= (?!pile|every)(?!an? [\ue000-\uf8ff]Wound))/gi, (_, before: string, verb: string) => `${before}${mark('discardpile')}${verb}`)
    .replace(/(^|[→;,:] |\band )([Rr]eady|[Rr]ecruit|[Dd]isband|[Uu]se|[Gg]ive)(?= (?:one |a |an |your |this Banner to |it to )?(?:[A-Z]|spent))(?! (?:Move|Influence) )/g, (_, before: string, verb: string) => `${before}${mark('unit')}${verb}`);
}

/** A marked text as part of a page: `terms` marks the words that the help explains (kw). */
export function markup(text: string, terms = false, size = 17): string {
  return (terms ? kw(text) : esc(text)).replace(/(^| )→ /g, '$1<b class="to">→</b> ').replace(MARKS, (ch) => picture(ch, size));
}
/** Any text of the panel, with its icons. */
export const iconText = (text: string, terms = false, size = 17): string => markup(withIcons(text), terms, size);
/** A text with the icons of its mana and crystals alone: where a picture already stands for the rest. */
export const manaText = (text: string): string => markup(withMana(text));
/** Words that a small card leaves to its icons and to the card shown large (`.full` in style-shared.css). */
const [FULL, END] = ['\u27EA', '\u27EB'];
const aside = (words: string): string => `${FULL}${words}${END}`;
/**
 * A line of what a Unit can do: only the mana and crystals have their icons, so that a cost and a gain look apart. On a
 * small card there is room for little more than the figures: "Pay ● → Fire Block 4", "Get a ◆ white crystal". The other
 * words stay in the page, unseen.
 */
export function unitLine(text: string, terms = false, size = 12): string {
  const told = withMana(text)
    .replace(/(Pay [\ue000-\uf8ff])(\w+ mana)(?= →)/, (_, pay: string, words: string) => `${pay}${aside(words)}`)
    .replace(/→ get (?=[A-Z])/, `→ ${aside('get ')}`)
    .replace(/^Get (?=[A-Z])/, aside('Get '))
    // (Where both are got, the icons say which colour.)
    .replace(/(?<=a [\ue000-\uf8ff])\w+ (?=mana token and a |crystal$)/g, (color, _at: number, all: string) => (/token and a .*crystal$/.test(all) ? aside(color) : color));
  return markup(told, terms, size).replaceAll(FULL, '<span class="full">').replaceAll(END, '</span>');
}
/** The icon a text has, where it is the only one, larger and by itself, and the text without it. Otherwise the icons stay where they are. */
export function leadIcon(text: string, size: number): { icon: string; html: string } {
  const marked = withIcons(text);
  const all = marked.match(MARKS) ?? [];
  if (all.length !== 1) return { icon: '', html: markup(marked) };
  return { icon: picture(all[0], size), html: markup(marked.replace(MARKS, '')) };
}
