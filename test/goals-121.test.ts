// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, scoreGame, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

/** A game about to end, with something to count in every column. */
function finished(heroes = 2): GameState {
  const all = [{ name: 'Sam', hero: 'Goldyx' }, { name: 'Ann', hero: 'Tovak' }, { name: 'Bo', hero: 'Krang' }, { name: 'Cy', hero: 'Arythea' }];
  const g = new Game(createGame({ seed: 3, players: all.slice(0, heroes).map((p) => ({ ...p, controller: 'human' as const })), totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  const unit = (id: string, wounds = 0) => ({ id, spent: false, wounds, damaged: false });
  const [a, b] = s.players;
  Object.assign(a, { fame: 2, units: [unit('utem-guardsmen'), unit('peasants', 1)] });
  a.discard.push('restoration', 'expose', 'swift-bolt', 'wound');
  a.crystals = { red: 2, blue: 1, green: 0, white: 0 };
  Object.assign(b, { fame: 1, units: [unit('guardian-golems')] });
  b.discard.push('ice-bolt', 'wound', 'wound', 'wound');
  b.crystals = { red: 0, blue: 0, green: 1, white: 0 };
  const free = Object.values(s.hexes).filter((h) => !h.site);
  Object.assign(free[0], { site: 'keep', owner: 0 });
  Object.assign(free[1], { site: 'dungeon', owner: 0 });
  Object.assign(free[2], { site: 'mageTower', owner: 1 });
  Object.assign(free[3], { site: 'ruins', owner: 1 });
  Object.assign(free[4], { site: 'city', color: 'white', owner: 1, shields: { 0: 1, 1: 2 }, shieldOrder: [1, 0] });
  return s;
}

async function endTheGame(heroes = 2): Promise<GameState> {
  const s = finished(heroes);
  const pid = currentPlayerId(s)!;
  // The last turn of the game, with a card already used: ending it ends the game.
  s.finalTurns = 1;
  s.players[pid].cardsUsed = 1;
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  for (let i = 0; i < 4 && !document.querySelector('.setup.victory'); i++) {
    const end = [...document.querySelectorAll('button')].find((b) => /^(Finish actions|End (your last )?turn)/.test(b.textContent!.trim()));
    if (!end) throw new Error(`no End turn among: ${[...document.querySelectorAll('button')].map((b) => b.textContent!.trim().slice(0, 22)).join(' | ')}`);
    click(end);
    await vi.advanceTimersByTimeAsync(3000);
  }
  return s;
}

describe('G121: the end-game screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('every column of every hero is taken apart into lines that add up to the engine\'s number', async () => {
    const { scoreLines, TITLES } = await import('../src/ui/scorehelp');
    for (const heroes of [2, 3, 4]) {
      const s = finished(heroes);
      const lines = scoreLines(s);
      for (const x of scoreGame(s)) {
        for (const key of ['fame', 'knowledge', 'loot', 'leader', 'conqueror', 'adventurer', 'beating', 'cities', 'titles', 'total'] as const) {
          expect([heroes, x.playerId, key, lines[x.playerId][key].reduce((n, l) => n + l.points, 0)]).toEqual([heroes, x.playerId, key, x[key] + 0]);
        }
      }
      // The parts are named: the cards, the Units, the places.
      expect(lines[0].knowledge.map((l) => l.text).join(' ')).toMatch(/2 Spells \(Restoration, Expose\).*1 Advanced Action \(Swift Bolt\)/);
      expect(lines[0].leader.map((l) => [l.text, l.points])).toEqual([['Utem Guardsmen, level 2', 2], ['Peasants, level 1, wounded: half', 0]]);
      expect(lines[0].cities).toEqual([{ text: '1 other city with a Shield, 4 each', points: 4 }]);
      expect(lines[1].cities).toEqual([{ text: '1 city led, 7 each', points: 7 }]);
      expect(lines[1].beating).toEqual([{ text: '3 Wounds, minus 2 each', points: -6 }]);
      expect(lines[1].titles.find((l) => l.text.startsWith('Greatest Beating'))!.points).toBe(-3);
      expect(lines[0].titles.find((l) => l.text.startsWith('Greatest Knowledge'))!.points).toBe(3);
      if (heroes === 2) expect(lines[0].titles.find((l) => l.text.startsWith('Greatest Conqueror'))).toEqual({ text: 'Greatest Conqueror, tied with Ann', points: 1 });
    }
    expect(TITLES.map((t) => t.key).sort()).toEqual(['adventurer', 'beating', 'cities', 'conqueror', 'knowledge', 'leader', 'loot']);
  });

  it('shows the winner in the hero frame, a mark and help on every column, and help on every number', async () => {
    const s = await endTheGame();
    const box = document.querySelector('.setup.victory')!;
    expect(box).not.toBeNull();
    const scores = scoreGame({ ...s, phase: 'gameOver' } as GameState).sort((x, y) => y.total - x.total);
    const winner = s.players[scores[0].playerId];
    expect(box.querySelector('h1')!.textContent).toBe(`${winner.name} wins`);
    expect(box.querySelector('.vsub')!.textContent).toMatch(new RegExp(`^\\d+ points, ${scores[0].total - scores[1].total} ahead of `));
    // The regular hero frame, the one of the Heroes panel: an arch in the painted set.
    const port = box.querySelector('.vport svg.portrait')!;
    expect(port.getAttribute('data-herotip')).toBe(winner.hero);
    expect(port.classList.contains('arch')).toBe(true);
    const heads = [...box.querySelectorAll('.scoretable thead th[data-col]')];
    expect(heads.map((h) => h.querySelector('.sname')!.textContent)).toEqual(['Fame', 'Knowledge', 'Loot', 'Leader', 'Conqueror', 'Adventurer', 'Cities', 'Beating', 'Titles', 'Total']);
    for (const h of heads) {
      expect(h.querySelector('.sico svg')).not.toBeNull();
      expect(h.getAttribute('data-tip')).toBeTruthy();
    }
    const rows = [...box.querySelectorAll('.scoretable tbody tr')];
    expect(rows.map((r) => r.getAttribute('data-score-row'))).toEqual(scores.map((x) => String(x.playerId)));
    expect(rows[0].classList.contains('won')).toBe(true);
    for (const r of rows) for (const td of r.querySelectorAll('td')) expect(td.getAttribute('data-tip')).toBeTruthy();
    expect(rows.map((r) => r.querySelector('td.total')!.textContent)).toEqual(scores.map((x) => String(x.total)));
    // Pointing at a number opens its parts; pointing at a heading, what the column counts.
    const over = (el: Element) => { el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 })); vi.advanceTimersByTime(600); return document.getElementById('tip')!.textContent!; };
    const sam = box.querySelector('tr[data-score-row="0"]')!;
    expect(over(sam.querySelector('td[data-col="knowledge"]')!)).toMatch(/Knowledge: 5.*2 Spells \(Restoration, Expose\), 2 each.*4.*1 Advanced Action.*Greatest Knowledge/s);
    expect(over(sam.querySelector('td[data-col="loot"]')!)).toMatch(/3 crystals, 1 for every 2\s*1/);
    expect(over(box.querySelector('tr[data-score-row="1"] td[data-col="beating"]')!)).toMatch(/Beating: −6.*3 Wounds, minus 2 each.*Greatest Beating/s);
    expect(over(box.querySelector('tr[data-score-row="1"] td[data-col="titles"]')!)).toMatch(/Greatest City Conqueror\s*5.*Greatest Beating\s*−3/s);
    expect(over(box.querySelector('thead th[data-col="cities"]')!)).toMatch(/7 for each city you lead, 4 for each other city.*Greatest City Conqueror.*5 more, or 2 each when tied/s);
    expect(over(box.querySelector('tr[data-score-row="1"] td[data-col="total"]')!)).toMatch(/Fame\s*1.*Titles.*Total/s);
    expect(box.querySelector('#again')).not.toBeNull();
    expect(box.querySelector('[data-guide-open]')).not.toBeNull();
  });

  it('is fixed in the window and scaled down to it, so the page has no scroll bar', async () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    const rule = /\.setup\.victory \{([^}]*)\}/.exec(css)![1];
    expect(rule).toMatch(/position: fixed/);
    expect(rule).toMatch(/zoom: calc\(var\(--ts\) \* var\(--vfit, 1\)\)/);
    expect(readFileSync('src/ui/style-storybook.css', 'utf8')).not.toMatch(/\.setup\.victory \{[^}]*margin-top/);
    await endTheGame(2);
    const { fitVictory, VICTORY_EDGE } = await import('../src/ui/resize');
    const box = document.querySelector<HTMLElement>('.setup.victory')!;
    const sized = (w: number, h: number) => { box.getBoundingClientRect = () => ({ width: w, height: h, left: 0, top: 0, right: w, bottom: h, x: 0, y: 0, toJSON: () => '' }); fitVictory(); return Number(box.style.getPropertyValue('--vfit')); };
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 700, configurable: true });
    expect(sized(900, 480)).toBe(1);
    // Too tall (large text, four heroes): scaled until it fits with its edge.
    const tall = sized(1000, 900);
    expect(tall).toBeLessThan(1);
    expect(900 * tall).toBeLessThanOrEqual(700 - 2 * VICTORY_EDGE);
    expect(900 * tall).toBeGreaterThan(700 - 2 * VICTORY_EDGE - 2);
    // Too wide.
    const wide = sized(1500, 480);
    expect(1500 * wide).toBeLessThanOrEqual(1200 - 2 * VICTORY_EDGE);
    // And again when the window changes.
    Object.defineProperty(window, 'innerWidth', { value: 800, configurable: true });
    window.dispatchEvent(new Event('resize'));
    expect(Number(box.style.getPropertyValue('--vfit'))).toBeLessThan(wide);
  });
});
