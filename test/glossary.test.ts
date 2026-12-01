import { describe, expect, it } from 'vitest';
import { ENEMY } from '../src/engine';
import { GLOSSARY, GROUP_INFO, SITE_INFO, kw, termsIn } from '../src/ui/glossary';

/** The terms a text is read as using, with the words each was found in. */
const read = (text: string): [string, string][] => [...kw(text).matchAll(/data-kw="(\w+)">([^<]*)</g)].map((m) => [m[1], m[2]]);
const keys = (text: string): string[] => read(text).map(([k]) => k);

describe('the glossary', () => {
  it('explains every colour of enemy token, in words a newcomer can use', () => {
    // A dungeon speaks of "one brown monster": that is a term, and its definition says what such a monster is.
    expect(keys(SITE_INFO.dungeon.text)).toContain('brownToken');
    expect(keys(SITE_INFO.den.text)).toContain('brownToken');
    expect(keys(SITE_INFO.spawningGrounds.text)).toContain('brownToken');
    expect(keys(SITE_INFO.keep.text)).toContain('greyToken');
    expect(keys(SITE_INFO.mageTower.text)).toContain('violetToken');
    expect(keys(SITE_INFO.tomb.text)).toContain('redToken');
    expect(keys(SITE_INFO.monastery.text)).toContain('violetToken');
    const brown = GLOSSARY.brownToken.text;
    for (const e of Object.values(ENEMY).filter((x) => x.group === 'dungeon')) expect(brown).toContain(e.name);
    expect(brown).toMatch(/monster den .* dungeon or spawning grounds/);
    // Each group of enemies is introduced by a line that leads to its own definition, never to mana.
    const term: Record<string, string> = { orc: 'greenToken', draconum: 'redToken', keep: 'greyToken', mageTower: 'violetToken', dungeon: 'brownToken', city: 'whiteToken' };
    for (const [group, line] of Object.entries(GROUP_INFO)) {
      expect(keys(line)).toContain(term[group]);
      expect(keys(line)).not.toContain('token');
    }
    // Every enemy in the game belongs to a group that has such a definition, listing it by name.
    for (const e of Object.values(ENEMY)) expect(GLOSSARY[term[e.group]].text).toContain(e.name);
  });

  it('explains every kind of site wherever one is mentioned', () => {
    expect(keys('Out there are keeps and mage towers to conquer, dungeons and monster dens to raid, and cities.')).toEqual(['site_mageTower', 'site_dungeon', 'site_den', 'site_city']);
    expect(keys('Moving into a keep, mage tower or city starts a fight.')).toEqual(['site_keep', 'site_mageTower', 'site_city']);
    expect(keys('a village, a monastery, a magical glade, a crystal mine, a tomb, ancient ruins, spawning grounds, the magic portal'))
      .toEqual(['site_village', 'site_monastery', 'site_glade', 'site_mine', 'site_tomb', 'site_ruins', 'site_spawningGrounds', 'site_portal']);
    for (const site of Object.keys(SITE_INFO)) expect(GLOSSARY[`site_${site}`].text).toBe(SITE_INFO[site as keyof typeof SITE_INFO].text);
  });

  it('reads each word in the sense it is used in', () => {
    // A token is an enemy's, a ruin's or a hero's command, or it is mana: never the wrong one.
    expect(read('Monster (brown token), found in dens')).toEqual([['brownToken', 'Monster'], ['brownToken', 'brown token'], ['site_den', 'dens']]);
    expect(read('Keep one enemy token defeated this turn, or discard a kept token for Attack')).toEqual([['enemyToken', 'enemy token'], ['discard', 'discard'], ['enemyToken', 'token'], ['attack', 'Attack']]);
    expect(keys('Its token shows its attack on the left')).toEqual(['enemyToken', 'attack']);
    expect(keys('Holds a yellow token, face down')).toEqual(['ruinsToken']);
    expect(keys('as an extra Command token')).toEqual(['command']);
    expect(read('blue/white/red token or green crystal')).toEqual([['token', 'token'], ['crystal', 'crystal']]);
    expect(keys('gives a gold mana token by day')).toEqual(['gold', 'token', 'day']);
    expect(keys('set a die: 2 tokens of that colour')).toEqual(['token']);
    expect(keys('Point at any space, token or figure')).toEqual(['enemyToken']);
    // A red or green or white token on a card is mana; said of enemies it is spelled out.
    expect(keys('red token, red crystal')).toEqual(['token', 'crystal']);
    expect(keys('Draconum (red enemy token)')).toEqual(['redToken', 'redToken']);
    // "Keep" the site, and "keep" the everyday word.
    expect(keys('A keep you own lets you recruit there')).toEqual(['site_keep', 'recruit']);
    expect(keys('Rethink: keep this hand')).toEqual([]);
    expect(keys('Keep Banner of Glory')).toEqual([]);
    // A hero's Level, a Unit's level, a city's level.
    expect(keys('raises your Level')).toEqual(['level']);
    expect(keys('may ready level I-II Units for 2 Influence per level')).toEqual(['spent', 'unitLevel', 'unit', 'influence', 'unitLevel']);
    expect(keys('ready a Unit up to level 3')).toEqual(['spent', 'unit', 'unitLevel']);
    expect(keys('Its level is 4.')).toEqual(['cityLevel']);
    // Time spent is not a spent Unit; a Mage Knight is not a mage tower's defender.
    expect(keys('it flips back after a turn spent resting')).toEqual([]);
    expect(keys('You are a Mage Knight')).toEqual([]);
    expect(keys('Guarded by a mage tower defender and a brown monster')).toEqual(['violetToken', 'brownToken']);
    expect(termsIn('Attack Orc Summoners')).toContain('greenToken');
  });
});
