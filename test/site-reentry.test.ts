// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type GameState, type Hex, type Site } from '../src/engine';
import { entries, entryBody } from '../src/ui/entries';
import { SITE_INFO } from '../src/ui/glossary';

// "add to the info panels of all monster sites (except dungeon) that they may be entered only once" and "add to
// encyclopedia too" (Sam, 2027-01-01). By the rules a tomb is like a dungeon, and the others close once conquered.

const CLOSES: [Site, string][] = [
  ['den', 'Once it is conquered, no one can enter again.'],
  ['spawningGrounds', 'Once they are conquered, no one can enter again.'],
  ['ruins', 'Once the altar is paid or the enemies are beaten, no one can enter again.'],
];
const STAYS_OPEN: [Site, string][] = (['dungeon', 'tomb'] as Site[]).map((site) =>
  [site, 'It can be entered again and again, but once any hero has conquered it, winning there gives only Fame.']);
const ALL = [...CLOSES, ...STAYS_OPEN];

/** Sam's turn, standing on such a place, as it is before (or after) somebody conquers it. */
function at(site: Site, more: Partial<Hex> = {}): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  const p = s.players[0];
  Object.assign(s.players[1], { q: 0, r: -1 });
  Object.assign(s.hexes[`${p.q},${p.r}`], { site }, more);
  return s;
}
const canEnter = (s: GameState): boolean => legalActions(s).some((a) => a.type === 'enterSite');
const times = (text: string, part: string): number => text.split(part).length - 1;

describe('whether a monster site can be entered again', () => {
  it('is what the rules do', () => {
    const monster = { garrison: [{ enemyId: 'minotaur', revealed: true }] };
    const open: Partial<Record<Site, Partial<Hex>>> = { den: monster, spawningGrounds: monster, ruins: { ruin: { token: 'green-green', revealed: true } } };
    for (const [site] of ALL) expect(canEnter(at(site, open[site])), site).toBe(true);
    for (const [site] of CLOSES) expect(canEnter(at(site, { owner: 1 })), site).toBe(false);
    for (const [site] of STAYS_OPEN) expect(canEnter(at(site, { owner: 1 })), site).toBe(true);
  });

  it('is said once on its page of the Encyclopedia', () => {
    for (const [site, words] of ALL) {
      const box = document.createElement('div');
      box.innerHTML = entryBody(entries().find((e) => e.key === `sites:${site}`)!);
      expect(times(box.textContent!, words), site).toBe(1);
      expect(SITE_INFO[site].text.endsWith(words), site).toBe(true);
    }
  });

  describe('on the map', () => {
    beforeEach(() => {
      document.body.innerHTML = '<div id="app"></div>';
      vi.useFakeTimers();
      vi.resetModules();
      localStorage.clear();
    });
    for (const [site, words] of ALL) {
      it(`is said once in the panel and in the hover help: ${site}`, async () => {
        const s = at(site, site === 'ruins' ? { ruin: { token: 'green-green', revealed: true } } : {});
        localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
        await import('../src/ui/main');
        document.getElementById('ready')?.click();
        const space = document.querySelector<SVGElement>(`#map polygon.hex[data-hex="${s.players[0].q},${s.players[0].r}"]`)!;
        space.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
        // (Each highlighted word has a box of its own beside the tip; those are left out.)
        const help = document.getElementById('tip')!.cloneNode(true) as HTMLElement;
        for (const box of help.querySelectorAll('.term')) box.remove();
        expect(times(help.textContent!, words)).toBe(1);
        space.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
        expect(times(document.querySelector('.inspect')!.textContent!, words)).toBe(1);
      });
    }
  });
});
