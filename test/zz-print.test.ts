// @vitest-environment jsdom
import { it } from 'vitest';
import { CARDS, UNIT_ABILITIES } from '../src/engine';
import { effectText } from '../src/ui/text';
it('print', () => {
  const ids = ['path-finding', 'song-of-wind', 'frost-bridge', 'druidic-paths', 'mana-draw', 'concentration', 'will-focus', 'cold-toughness', 'noble-manners', 'heroic-tale', 'crystal-mastery', 'mana-storm', 'horn-of-wrath', 'endless-gem-pouch'];
  for (const id of ids) {
    const c = CARDS[id];
    if (!c) { console.log('MISSING', id); continue; }
    console.log(`\n## ${c.name}\n basic: ${effectText(c.basic)}\n   [${effectText(c.basic, true)}]\n strong: ${effectText(c.strong)}\n   [${effectText(c.strong, true)}]\n B=${JSON.stringify(c.basic)}\n S=${JSON.stringify(c.strong)}`);
  }
  for (const id of ['foresters', 'altem-guardians', 'altem-mages']) {
    for (const a of (UNIT_ABILITIES as any)[id]) console.log(`\n## ${id}: ${effectText(a.effect)} [${effectText(a.effect, true)}] mana=${a.mana ?? ''}\n E=${JSON.stringify(a)}`);
  }
});
