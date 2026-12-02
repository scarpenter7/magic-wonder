// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, scoreGame, type GameState } from '../src/engine';
import { SCORE_PARTS, WINNING } from '../src/ui/guide';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

describe('how to win', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('explains every part of the score', () => {
    const g = createGame({ seed: 4, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 });
    const parts = Object.keys(scoreGame(g)[0]).filter((k) => k !== 'playerId' && k !== 'total').sort();
    // A part of the score that is added to the rules must be explained here too.
    expect(SCORE_PARTS.map((c) => c.key).sort()).toEqual(parts);
    for (const c of SCORE_PARTS) { expect(c.what.length, c.name).toBeGreaterThan(20); expect(c.how.length, c.name).toBeGreaterThan(20); }
    expect(WINNING.length).toBeGreaterThanOrEqual(7);
  });

  it('can be read from the first screen, before any game', async () => {
    await import('../src/ui/main');
    expect(document.getElementById('guide')).toBeNull();
    click([...document.querySelectorAll('button')].find((b) => b.textContent!.includes('How to win')));
    const guide = document.getElementById('guide')!;
    expect(guide.querySelector('.guide-goal')!.textContent).toContain('The hero with the highest score when the game ends wins');
    expect([...guide.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['The goal', 'Where the points come from', 'What wins games', 'Levels']);
    expect(guide.querySelectorAll('.guide-parts tbody tr').length).toBe(SCORE_PARTS.length);
    expect(guide.querySelectorAll('.guide-tips li').length).toBe(WINNING.length);
    // The Levels: what each takes and brings, as the game has them.
    expect([...guide.querySelectorAll('.guide-lv tbody tr')].slice(0, 2).map((r) => r.textContent)).toEqual(['23a Skill and an Advanced Action', '38Armor 3, one more Unit']);
    // No game, no score so far.
    expect(guide.querySelector('.guide-score')).toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.getElementById('guide')).toBeNull();
  });

  it('shows the score so far during a game, with what each number counts', async () => {
    const g = new Game(createGame({ seed: 4, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
    while (g.state.phase === 'tactics') g.act(g.legal()[0]);
    const s: GameState = structuredClone(g.state);
    const pid = currentPlayerId(s)!;
    const other = 1 - pid;
    Object.assign(s.players[pid], { fame: 9, level: 3 });
    s.players[pid].deck.push('fireball', 'wound');
    s.players[pid].crystals.red = 2;
    s.players[pid].units = [{ id: 'peasants', spent: false, wounds: 0, damaged: false }];
    s.players[other].fame = 4;
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    click(document.getElementById('ready'));
    click(document.querySelector('.topbar .scorebtn'));
    const guide = document.getElementById('guide')!;
    expect([...guide.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['The goal', 'The score so far', 'Where the points come from', 'What wins games', 'Levels']);
    // One row for each hero, highest total first, every number as the rules would count it now.
    const scores = scoreGame(s).sort((a, b) => b.total - a.total);
    const rows = [...guide.querySelectorAll<HTMLElement>('.guide-score tbody tr')];
    expect(rows.map((r) => Number(r.dataset.scoreRow))).toEqual(scores.map((x) => x.playerId));
    rows.forEach((r, i) => expect([...r.querySelectorAll('td')].map((td) => td.textContent)).toEqual([...SCORE_PARTS.map((c) => String(scores[i][c.key])), String(scores[i].total)]));
    const mine = scores.find((x) => x.playerId === pid)!;
    expect([mine.fame, mine.knowledge, mine.loot, mine.leader, mine.beating]).toEqual([9, 2, 1, 1, -2]);
    expect(rows[0].querySelector('th')!.textContent).toContain('ahead');
    // The best in a column stands out; a loss is marked as one.
    const cells = [...rows[0].querySelectorAll('td')];
    expect(cells[0].classList.contains('lead')).toBe(true);
    expect(cells[SCORE_PARTS.findIndex((c) => c.key === 'beating')].classList.contains('neg')).toBe(true);
    // How long is left, and how far each hero is from the next Level.
    expect(guide.querySelector('.guide-clock')!.textContent).toMatch(/^Round 1 of 4, a Day\. 3 more Rounds after this one\./);
    expect(guide.querySelector('.guide-levels')!.textContent).toContain(`${s.players[pid].name}: Level 3, 6 Fame from Level 4`);
    expect(guide.querySelector('.guide-levels')!.textContent).toContain(`${s.players[other].name}: Level 1`);
    // Looking changes nothing, and the cross puts it away.
    click(guide.querySelector('[data-guide-close]'));
    expect(document.getElementById('guide')).toBeNull();
    expect(JSON.parse(localStorage.getItem('mw-save')!).state.players[pid].fame).toBe(9);
  });
});
