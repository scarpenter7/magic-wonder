// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, UNIT, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const kept = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const unit = (id: string) => ({ id, spent: false, wounds: 0, damaged: false });

async function reward(units: string[], level: number): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic !== 2 && a.tactic !== 3) ?? g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  // The level follows from Fame: 8 Fame is level 3, with its second command token.
  Object.assign(s.players[pid], { level, fame: level >= 3 ? 8 : 0, cardsUsed: 1, diceUsed: 1, rewards: ['unit'], units: units.map(unit) });
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  click([...document.querySelectorAll('button')].find((b) => /^Claim your reward/.test(b.textContent!.trim())));
  return pid;
}

describe('a Unit as a reward is chosen in two steps (Sam, 2026-12-06)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('with every command token in use: first the Unit to gain, each shown once, then the Unit to disband', async () => {
    const pid = await reward(['peasants', 'herbalists'], 3);
    const offer = kept().offers.units;
    // Step one: each Unit on offer once, however many Units could make room for it; none is taken by this click.
    const first = [...document.querySelectorAll<HTMLElement>('.rewardpop .rewardpick')];
    expect(first.map((c) => c.querySelector('.cname')!.textContent)).toEqual(offer.map((id) => UNIT[id].name));
    expect(first.every((c) => c.hasAttribute('data-rewardunit') && !c.hasAttribute('data-act'))).toBe(true);
    expect(document.querySelector('.rewardpop')!.textContent).not.toMatch(/disbanding/);
    expect(document.querySelector('.rewardpop .ask')!.textContent).toBe('Pick a Unit to join you');
    click(first[1]);
    // Step two: the Unit joining, and the hero's own Units to choose from.
    expect(document.querySelector('.rewardpop .crumbs')!.textContent).toContain(`Unit: ${UNIT[offer[1]].name}`);
    expect(document.querySelector('.rewardgain .cname')!.textContent).toBe(UNIT[offer[1]].name);
    expect(document.querySelector('.rewardlose .ask')!.textContent).toBe('Pick the Unit to disband for it');
    const lose = () => [...document.querySelectorAll<HTMLElement>('.rewardlose .rewardpick[data-act]')];
    expect(lose().map((c) => c.querySelector('.cname')!.textContent)).toEqual(['Peasants', 'Herbalists']);
    expect(lose().map((c) => c.querySelector('small')!.textContent)).toEqual(['disband Peasants', 'disband Herbalists']);
    // Taking nothing stays possible at either step, and the Unit joining is not itself a button.
    expect([...document.querySelectorAll('.rewardpop button')].some((b) => b.textContent!.trim().startsWith('Take nothing'))).toBe(true);
    expect(document.querySelector('.rewardgain .rewardpick')!.hasAttribute('data-act')).toBe(false);
    // Back, and another Unit.
    click(document.querySelector('[data-rewardunitback]'));
    expect(document.querySelectorAll('.rewardpop .rewardpick[data-rewardunit]').length).toBe(offer.length);
    click(document.querySelectorAll('.rewardpop .rewardpick[data-rewardunit]')[0]);
    expect(document.querySelector('.rewardgain .cname')!.textContent).toBe(UNIT[offer[0]].name);
    click(lose()[1]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(kept().players[pid].units.map((u) => u.id).sort()).toEqual(['peasants', offer[0]].sort());
  });

  it('with a command token free, taking the Unit is the whole choice', async () => {
    const pid = await reward(['peasants'], 3);
    const offer = kept().offers.units;
    const cards = [...document.querySelectorAll<HTMLElement>('.rewardpop .rewardpick')];
    expect(cards.length).toBe(offer.length);
    expect(cards.every((c) => c.hasAttribute('data-act') && !c.hasAttribute('data-rewardunit'))).toBe(true);
    click(document.querySelectorAll<HTMLElement>('.rewardpop .rewardpick')[0]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(kept().players[pid].units.map((u) => u.id).sort()).toEqual(['peasants', offer[0]].sort());
  });
});

describe('a Unit as a reward with Bonds of Loyalty', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('asks where the Unit goes when both a command token and the Bonds are free', async () => {
    const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Norowas', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
    while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic !== 2 && a.tactic !== 3) ?? g.legal()[0]);
    const s = structuredClone(g.state);
    const pid = currentPlayerId(s)!;
    Object.assign(s.players[pid], { cardsUsed: 1, diceUsed: 1, rewards: ['unit'], units: [], skills: [{ id: 'norowas-bonds-of-loyalty', flipped: false, usedThisTurn: false }] });
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    click(document.getElementById('ready'));
    click([...document.querySelectorAll('button')].find((b) => /^Claim your reward/.test(b.textContent!.trim())));
    const offer = kept().offers.units;
    const first = [...document.querySelectorAll<HTMLElement>('.rewardpop .rewardpick')];
    expect(first.length).toBe(offer.length);
    expect(first[0].querySelector('small')!.textContent).toBe('then choose where it goes');
    click(first[0]);
    expect(document.querySelector('.rewardlose .ask')!.textContent).toBe('Pick where it goes');
    const ways = [...document.querySelectorAll<HTMLElement>('.rewardlose button[data-act]')];
    expect(ways.map((b) => b.textContent!.trim())).toEqual(['Under a command token', 'Under Bonds of Loyalty']);
    click(ways[1]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(kept().players[pid].units).toMatchObject([{ id: offer[0], bonded: true }]);
  });
});
