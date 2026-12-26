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

  it('every card says its effects in full, whatever its size: the card in hand as the card pointed at (Sam, 2026-12-06)', () => {
    const small = plain(cardFace('path-finding', { cls: 'card' }));
    const big = plain(cardFace('path-finding', { cls: 'big' }));
    expect(small).toContain('pay 1 less for all terrain (not below 2) this turn');
    expect(big).toContain('pay 1 less for all terrain (not below 2) this turn');
    for (const c of Object.values(CARDS)) {
      if (c.id === 'wound') continue;
      for (const size of ['card', 'big']) {
        const face = plain(cardFace(c.id, { cls: size }));
        expect([c.id, size, face.includes(plain(effectText(c.basic)).trim())]).toEqual([c.id, size, true]);
        expect([c.id, size, face.includes(plain(effectText(c.strong)).trim())]).toEqual([c.id, size, true]);
      }
    }
  });

  it('the card says what its short form left out: the least Armor, a fortified enemy, the Attack phase, Wounds on Units', () => {
    expect(effectText(CARDS['tremor'].basic)).toBe('Target one enemy: Armor -3 (not below 1) or target all enemies: Armor -2 (not below 1)');
    expect(effectText(CARDS['tremor'].strong)).toBe('Target one enemy: Armor -3 (-6 if fortified; not below 1) or target all enemies: Armor -2 (-4 if fortified; not below 1)');
    expect(effectText(CARDS['whirlwind'].strong)).toBe('Target one enemy: destroyed (Attack phase only)');
    expect(effectText(CARDS['whirlwind'].basic)).toBe('Target one enemy: no attack this combat');
    expect(effectText(CARDS['chill'].strong)).toMatch(/no attack this combat, Armor -4 \(not below 1\)/);
    expect(effectText(CARDS['ice-shield'].strong)).toBe('Ice Block 3; the enemy you block gets Armor -3 (not below 1), even if the Block is too low');
    expect(effectText(CARDS['in-need'].basic)).toBe('Influence 3, +1 per Wound in your hand or on your Units');
    expect(effectText(CARDS['demolish'].basic)).toMatch(/Armor -1 \(not below 1\), ignore the walls of the site this turn/);
    expect(effectText(CARDS['song-of-wind'].basic)).toBe('Move 2; pay 1 less for plains, deserts and wastelands (not below 0) this turn');
    expect(effectText(CARDS['underground-travel'].strong)).toMatch(/an assault that ignores its walls, after which you withdraw to where you started$/);
  });

  it('every effect starts with what you do (G58), and no text says "an Action" where it means a card', () => {
    expect(effectText(CARDS['decompose'].basic)).toBe("Throw away an Action card from your hand: gain 2 crystals of that card's colour");
    expect(effectText(CARDS['decompose'].strong)).toBe("Throw away an Action card from your hand: gain a crystal of each of the three colours other than that card's");
    expect(effectText(CARDS['mana-storm'].basic)).toBe('Gain a crystal of the colour of one basic-colour Source die, then re-roll that die');
    expect(effectText(CARDS['training'].basic)).toMatch(/^Throw away an Action card from your hand: take an Advanced Action of that card's colour/);
    expect(effectText(CARDS['book-of-wisdom'].basic)).toMatch(/^Throw away an Action card from your hand:/);
    const NOT_A_VERB = /^(one|all|a|an|the|this|that|crystal|crystals|red|blue|green|white|gold|black|two|up|at|outside|with|every|each|endless|physical|garrisons|until|next|first|if|another|\d)\b/i;
    const starts: string[] = [];
    for (const c of Object.values(CARDS)) for (const half of ['basic', 'strong'] as const) {
      const e = (c as unknown as Record<string, Parameters<typeof effectText>[0] | undefined>)[half];
      if (!e || c.id === 'wound') continue;
      for (const brief of [false, true]) { const t = effectText(e, brief); if (!/^[A-Z]/.test(t) || NOT_A_VERB.test(t)) starts.push(`${c.id} ${half}${brief ? ' (short)' : ''}: ${t}`); }
    }
    expect(starts).toEqual([]);
    expect(texts.filter(([, t]) => /\ban Action\b(?! card)/.test(t))).toEqual([]);
  });

  it('every terrain effect names its terrains and what they cost', () => {
    expect(effectText(CARDS['path-finding'].basic)).toBe('Move 2, pay 1 less for all terrain (not below 2) this turn');
    expect(effectText(CARDS['path-finding'].strong)).toBe('Move 4, pay 2 Move for all terrain this turn');
    expect(effectText(CARDS['song-of-wind'].basic)).toBe('Move 2; pay 1 less for plains, deserts and wastelands (not below 0) this turn');
    expect(effectText(CARDS['frost-bridge'].strong)).toBe('Move 4; cross lakes, and pay 1 Move for swamps and lakes this turn');
    expect(terrainText({ reduce: { terrains: ['forest', 'hills', 'swamp'], by: 1, min: 0 } })).toBe('pay 1 less for forests, hills and swamps (not below 0) this turn');
    expect(terrainText({ set: { lake: 0 } })).toBe('cross lakes for 0 Move this turn');
  });
});
