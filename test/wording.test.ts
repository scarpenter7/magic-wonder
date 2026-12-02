// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { CARDS, SKILLS, TACTICS, UNIT_ABILITIES, UNITS } from '../src/engine';
import { cardFace, unitFace } from '../src/ui/cards';
import { effectText, terrainText } from '../src/ui/text';

/** Phrases that do not say what they do. Each was once on a card: none may come back. */
const VAGUE = [/cheaper terrain/i, /easier terrain/i, /per enemy feature/i, /set a die:/i, /resist everything/i, /per recruit\b/i, /strong effect free,/i, /if you interact/i, /dice for crystals/i, /pay mana: \w+ pay mana/i];

const plain = (html: string): string => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('card wording', () => {
  const texts: [string, string][] = [
    ...Object.values(CARDS).flatMap((c): [string, string][] => [[`${c.id} basic`, effectText(c.basic)], [`${c.id} strong`, effectText(c.strong)], [`${c.id} face`, plain(cardFace(c.id, { cls: 'big' }))]]),
    ...UNITS.flatMap((u): [string, string][] => [[`${u.id} face`, plain(unitFace(u.id, { cls: 'big' }))], ...((UNIT_ABILITIES[u.id] ?? []) as { effect: Parameters<typeof effectText>[0] }[]).map((a, i): [string, string] => [`${u.id} ability ${i}`, effectText(a.effect ?? (a as never))])]),
    ...SKILLS.map((k): [string, string] => [k.id, k.effect]),
    ...(['day', 'night'] as const).flatMap((t) => TACTICS[t].map((x): [string, string] => [`${t} ${x.name}`, x.effect])),
  ];

  it('no card, Unit, Skill or tactic uses a phrase that does not say what it does', () => {
    const bad = texts.filter(([, t]) => VAGUE.some((re) => re.test(t)));
    expect(bad).toEqual([]);
  });

  it('a card in hand says it in short, still naming the terrains and costs; the card pointed at says it in full', () => {
    expect(effectText(CARDS['path-finding'].basic, true)).toBe('Move 2, all terrain −1 Move (min 2)');
    expect(effectText(CARDS['frost-bridge'].strong, true)).toBe('Move 4; swamps, lakes: 1 Move (lakes crossable)');
    const small = plain(cardFace('path-finding', { cls: 'card' }));
    const big = plain(cardFace('path-finding', { cls: 'big' }));
    expect(small).toContain('all terrain −1 Move (min 2)');
    expect(big).toContain('all terrain costs 1 less (not below 2) this turn');
  });

  it('every terrain effect names its terrains and what they cost', () => {
    expect(effectText(CARDS['path-finding'].basic)).toBe('Move 2, all terrain costs 1 less (not below 2) this turn');
    expect(effectText(CARDS['path-finding'].strong)).toBe('Move 4, all terrain costs 2 Move this turn');
    expect(effectText(CARDS['song-of-wind'].basic)).toBe('Move 2; plains, deserts and wastelands cost 1 less this turn');
    expect(effectText(CARDS['frost-bridge'].strong)).toBe('Move 4; lakes can be crossed, and swamps and lakes cost 1 Move this turn');
    expect(terrainText({ reduce: { terrains: ['forest', 'hills', 'swamp'], by: 1, min: 0 } })).toBe('forests, hills and swamps cost 1 less this turn');
    expect(terrainText({ set: { lake: 0 } })).toBe('lakes can be crossed for 0 Move this turn');
  });
});
