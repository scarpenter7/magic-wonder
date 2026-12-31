// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { CARDS, SKILL, UNIT } from '../src/engine';
import { costs, deed, headline, iconText, say, understood } from '../src/ui/phrase';
import { everyPanel, type Seen } from './panel-sweep';

// "Missing some verbs here, "get" a red crystal etc. Show the icons too where applicable. Do a full sweep of the
// intermediate decision panels to make sure they contain the right icons and their phrasing uses clear phrasing. A right
// arrow separating what you have to spend and what you get is appropriate for many of these." (Sam, 2026-12-31), and
// "only use the arrow if applicable though".

const plain = (html: string): string => { const d = document.createElement('div'); d.innerHTML = html; return d.textContent!; };
const icons = (html: string): number => (html.match(/class="ic"/g) ?? []).length;

describe('the words of a panel', () => {
  it('say what is given up, an arrow, and what it brings', () => {
    expect(say(['pay red crystal', 'throw away March', 'red crystal', 'blue crystal', 'white crystal'])).toBe('pay a red crystal and throw away March → get a red, blue and white crystal');
    expect(headline(CARDS.decompose.strong)).toBe('Throw away an Action card → get a crystal of each of the other three colours');
  });
  it('have no arrow where nothing is given up, or nothing is got', () => {
    expect(say(['red crystal'])).toBe('get a red crystal');
    expect(say(['Attack 2'])).toBe('get Attack 2');
    expect(say(['pay red crystal'])).not.toContain('→');
    expect(costs(['pay red crystal'])).toBe(true);
    expect(costs(['red crystal'])).toBe(false);
  });
  it('have the icon of each thing they name, and no word is lost for it', () => {
    const words = 'Pay a red crystal → get Move 2, 2 blue mana tokens and Fame +1';
    const html = iconText(words);
    expect(icons(html)).toBe(4);
    expect(plain(html)).toBe(words);
  });
  it('are the same for what a button beside the panels gives up and brings', () => {
    expect(deed('Recruit Herbalists (3)')).toBe('Pay 3 Influence → recruit Herbalists');
    expect(deed('Recruit Herbalists (3), disbanding Peasants')).toBe('Pay 3 Influence and disband Peasants → recruit Herbalists');
    expect(deed('Enter the ruins: pay 3 white mana at the altar for 7 Fame: white token + white Source die + white crystal')).toBe('Enter the ruins: pay a white mana token, the white Source die and a white crystal at the altar → get 7 Fame');
    expect(deed('Block Diggers')).toBe('Block Diggers');
  });
});

describe('every card, Skill and Unit', () => {
  const names = new Set([...Object.values(CARDS), ...Object.values(SKILL), ...Object.values(UNIT)].map((x) => x.name));
  it('asks and answers in whole words: each step has a verb of its own, and the arrow stands only between a cost and a gain', () => {
    const wrong = new Set<string>();
    const seen = new Set<string>();
    const check = (x: Seen, what: string, ok: boolean): void => { if (!ok) wrong.add(`${x.what} (${x.mode}, ${x.where}): ${what}`); };
    everyPanel((x) => {
      for (const t of x.view.trail.slice(1)) if (!seen.has(t)) { seen.add(t); check(x, `not understood: ${t}`, understood(t) || t === 'No more' || names.has(t.replace(/^a second /, ''))); }
      for (const st of x.view.steps) {
        check(x, `no question: ${st.ask}`, /\?$/.test(st.ask));
        // (What several answers have in common is told once, so two that read alike would be one choice shown twice.)
        const told = st.options.map((o) => `${o.words}|${o.gets}|${o.enemy ?? ''}`);
        check(x, `two answers alike: ${told.join(' / ')}`, new Set(told).size === told.length);
        for (const o of st.options) {
          check(x, `empty answer to ${st.ask}`, !!o.words);
          check(x, `an arrow with nothing before it: ${o.words}`, !/^→|→\s*$|→.*→/.test(`${o.words}`));
        }
      }
      if (x.view.done) {
        const { sum } = x.view;
        const said = x.view.trail.slice(1);
        // (A step may hold both: "spend a red crystal → get a blue mana token".)
        const both = said.some((t) => say([t]).includes('→')) || said.some((t) => costs([t])) && said.some((t) => understood(t) && !costs([t]));
        check(x, `an arrow with no cost or no gain: ${sum}`, !sum.includes('→') || both);
        check(x, `starts with no capital: ${sum}`, !sum || sum[0] === sum[0].toUpperCase());
        check(x, `a thing with no verb: ${sum}`, !/^(?:\w+ (?:crystal|mana token)|Attack|Block|Move|Influence)\b/.test(sum));
      }
    });
    expect([...wrong].slice(0, 20)).toEqual([]);
  }, 60000);
});

describe('an answer that turns one mana into another', () => {
  it('has the icon of each, in the order they are named', () => {
    const html = iconText('Red mana token → blue mana');
    expect(icons(html)).toBe(2);
    expect(html.indexOf('blue')).toBeGreaterThan(html.indexOf('Red'));
    expect(iconText('Red crystal')).toContain('data-ic="crystal"');
    // (A die rolled is a die, not a token.)
    expect(iconText('roll 2 dice and take a Wound for each black or red one')).not.toContain('data-ic="token"');
    expect(say(['cast Snowstorm from the offer'])).toBe('cast Snowstorm from the offer');
  });
});
