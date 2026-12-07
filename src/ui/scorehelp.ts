import { BASIC_COLORS, CARDS, UNIT, WOUND, scoreGame, type GameState, type Score } from '../engine';
import { SCORE_PARTS } from './guide';
import { esc } from './text';

/**
 * The final score taken apart (G121): for every hero and every column, the lines its number is the sum of, counted
 * from the game the way `scoreGame` counts them. `test/goals-121.test.ts` holds each column's lines to the
 * engine's number, so a change of the scoring rules that this file does not follow fails there.
 */
export interface ScoreLine { text: string; points: number }
export type ScoreKey = Exclude<keyof Score, 'playerId'>;
export type ScoreLines = Record<ScoreKey, ScoreLine[]>;

const ADVENTURE = ['den', 'spawningGrounds', 'dungeon', 'tomb', 'ruins'];
const HELD = ['keep', 'mageTower', 'monastery'];
const PLACE: Record<string, [string, string]> = {
  keep: ['keep', 'keeps'], mageTower: ['mage tower', 'mage towers'], monastery: ['monastery', 'monasteries'],
  den: ['monster den', 'monster dens'], spawningGrounds: ['spawning grounds', 'spawning grounds'], dungeon: ['dungeon', 'dungeons'], tomb: ['tomb', 'tombs'], ruins: ['ruin', 'ruins'],
};
/** The title for being the best in a column, and what it is worth alone and tied. */
export const TITLES: { key: ScoreKey; name: string; alone: number; tied: number }[] = [
  { key: 'knowledge', name: 'Greatest Knowledge', alone: 3, tied: 1 },
  { key: 'loot', name: 'Greatest Loot', alone: 3, tied: 1 },
  { key: 'leader', name: 'Greatest Leader', alone: 3, tied: 1 },
  { key: 'conqueror', name: 'Greatest Conqueror', alone: 3, tied: 1 },
  { key: 'adventurer', name: 'Greatest Adventurer', alone: 3, tied: 1 },
  { key: 'cities', name: 'Greatest City Conqueror', alone: 5, tied: 2 },
  { key: 'beating', name: 'Greatest Beating', alone: -3, tied: -1 },
];

const many = (n: number, one: string, more: string): string => `${n} ${n === 1 ? one : more}`;
const named = (ids: string[], name: (id: string) => string): string => {
  const count = new Map<string, number>();
  for (const id of ids) count.set(name(id), (count.get(name(id)) ?? 0) + 1);
  return [...count].map(([n, c]) => (c > 1 ? `${n} ×${c}` : n)).join(', ');
};

/** Every hero's score, column by column, as the lines that add up to it. */
export function scoreLines(s: GameState): Record<number, ScoreLines> {
  const scores = scoreGame(s);
  const hexes = Object.values(s.hexes);
  const out: Record<number, ScoreLines> = {};
  for (const p of s.players) {
    const banners = p.units.map((u) => u.banner).filter((id): id is string => !!id);
    const cards = [...p.deck, ...p.hand, ...p.discard, ...p.playArea, ...p.tacticStore, ...(p.setAside ?? []), ...banners];
    const of = (type: string): string[] => cards.filter((id) => (type === 'wound' ? id === WOUND : CARDS[id]?.type === type));
    const cardName = (id: string): string => CARDS[id]?.name ?? id;
    const spells = of('spell'), advanced = of('advanced'), artifacts = of('artifact'), wounds = of('wound');
    const crystals = BASIC_COLORS.reduce((n, c) => n + p.crystals[c], 0);
    const own = hexes.filter((h) => h.owner === p.id && h.site);
    const places = (sites: string[]): ScoreLine[] => sites
      .map((site) => [site, own.filter((h) => h.site === site).length] as const)
      .filter(([, n]) => n > 0)
      .map(([site, n]) => ({ text: many(n, ...PLACE[site]), points: 2 * n }));
    const cities = hexes.filter((h) => h.site === 'city' && h.owner !== undefined);
    const led = cities.filter((h) => h.owner === p.id).length;
    const helped = cities.filter((h) => h.owner !== p.id && h.shields?.[p.id]).length;
    const me = scores.find((x) => x.playerId === p.id)!;
    const titles: ScoreLine[] = [];
    for (const t of TITLES) {
      const worst = t.key === 'beating';
      const top = worst ? Math.min(...scores.map((x) => x[t.key])) : Math.max(...scores.map((x) => x[t.key]));
      if (worst ? top >= 0 : top <= 0) continue;
      if (me[t.key] !== top) continue;
      const others = scores.filter((x) => x[t.key] === top && x.playerId !== p.id).map((x) => s.players[x.playerId].name);
      titles.push({ text: others.length ? `${t.name}, tied with ${others.length > 1 ? `${others.slice(0, -1).join(', ')} and ${others[others.length - 1]}` : others[0]}` : t.name, points: others.length ? t.tied : t.alone });
    }
    const lines: ScoreLines = {
      fame: [{ text: 'Fame earned in the game', points: p.fame }],
      knowledge: [
        ...(spells.length ? [{ text: `${many(spells.length, 'Spell', 'Spells')} (${named(spells, cardName)}), 2 each`, points: 2 * spells.length }] : []),
        ...(advanced.length ? [{ text: `${many(advanced.length, 'Advanced Action', 'Advanced Actions')} (${named(advanced, cardName)}), 1 each`, points: advanced.length }] : []),
      ],
      loot: [
        ...(artifacts.length ? [{ text: `${many(artifacts.length, 'Artifact', 'Artifacts')} (${named(artifacts, cardName)}), 2 each`, points: 2 * artifacts.length }] : []),
        ...(crystals ? [{ text: `${many(crystals, 'crystal', 'crystals')}, 1 for every 2`, points: Math.floor(crystals / 2) }] : []),
      ],
      leader: p.units.map((u) => {
        const level = UNIT[u.id].level;
        return u.wounds ? { text: `${UNIT[u.id].name}, level ${level}, wounded: half`, points: Math.floor(level / 2) } : { text: `${UNIT[u.id].name}, level ${level}`, points: level };
      }),
      conqueror: places(HELD),
      adventurer: places(ADVENTURE),
      beating: wounds.length ? [{ text: `${many(wounds.length, 'Wound', 'Wounds')}, minus 2 each`, points: -2 * wounds.length }] : [],
      cities: [
        ...(led ? [{ text: `${many(led, 'city', 'cities')} led, 7 each`, points: 7 * led }] : []),
        ...(helped ? [{ text: `${many(helped, 'other city', 'other cities')} with a Shield, 4 each`, points: 4 * helped }] : []),
      ],
      titles,
      total: [],
    };
    lines.total = [...SCORE_PARTS.map((c) => ({ text: c.name, points: me[c.key] as number }))];
    out[p.id] = lines;
  }
  return out;
}

const signed = (n: number): string => (n < 0 ? `−${-n}` : String(n));

/** What the title of a column is worth, in words. */
function titleRule(key: ScoreKey): string {
  const t = TITLES.find((x) => x.key === key);
  if (!t) return '';
  return t.key === 'beating'
    ? `<b>${t.name}:</b> the hero with the most Wounds loses ${-t.alone} more, or ${-t.tied} each when tied. Counted under Titles.`
    : `<b>${t.name}:</b> the best hero here gets ${t.alone} more, or ${t.tied} each when tied. Counted under Titles.`;
}

const WHAT: Partial<Record<ScoreKey, string>> = { total: 'Fame and every other column added up. The highest total wins.' };

/** The help panel of a column's heading: what it counts and what its title is worth. */
export function columnHelp(key: ScoreKey, name: string, icon: string): string {
  const col = SCORE_PARTS.find((c) => c.key === key);
  const rule = titleRule(key);
  return `<div class="scorehelp"><h4>${icon}${esc(name)}</h4><p>${esc(WHAT[key] ?? col?.what ?? '')}</p>${rule ? `<p class="dim">${rule}</p>` : ''}${col?.how ? `<p class="dim"><b>More of it:</b> ${esc(col.how)}</p>` : ''}</div>`;
}

/** The help panel of one hero's number: the same, and the lines the number is the sum of. */
export function cellHelp(key: ScoreKey, name: string, icon: string, who: string, value: number, lines: ScoreLine[]): string {
  const col = SCORE_PARTS.find((c) => c.key === key);
  const nothing: Partial<Record<ScoreKey, string>> = {
    knowledge: 'No Spells or Advanced Actions.', loot: 'No Artifacts and fewer than 2 crystals.', leader: 'No Units.', conqueror: 'No keep, mage tower or monastery held.',
    adventurer: 'No den, spawning grounds, dungeon, tomb or ruin cleared.', beating: 'No Wounds in the deck.', cities: 'No Shield on a conquered city.', titles: 'No title won or lost.',
  };
  const rows = lines.length
    ? `<table class="scorelines">${lines.map((l) => `<tr><td>${esc(l.text)}</td><td>${signed(l.points)}</td></tr>`).join('')}${lines.length > 1 ? `<tr class="sum"><td>${key === 'total' ? 'Total' : esc(name)}</td><td>${signed(value)}</td></tr>` : ''}</table>`
    : `<p>${nothing[key] ?? ''}</p>`;
  const rule = titleRule(key);
  return `<div class="scorehelp"><h4>${icon}${esc(name)}: ${signed(value)} <small>${esc(who)}</small></h4><p class="dim">${esc(WHAT[key] ?? col?.what ?? '')}</p>${rows}${rule ? `<p class="dim">${rule}</p>` : ''}</div>`;
}
