// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, Game, SKILL, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const kept = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent!.trim() === text);

describe('choosing a level-up', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('shows each Skill with what it does, then the Advanced Actions as cards, and can be taken back', async () => {
    const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
    while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic !== 2 && a.tactic !== 3) ?? g.legal()[0]);
    const s = structuredClone(g.state);
    const pid = currentPlayerId(s)!;
    Object.assign(s.players[pid], { fame: 3, cardsUsed: 1 });
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    click(document.getElementById('ready'));
    click(button('End turn'));
    // Two Skills drawn for the hero, each with its whole text and how often it works.
    const picks = [...document.querySelectorAll<HTMLElement>('.skillpick')];
    const drawn = (kept().players[pid].pending[0] as { skills: string[] }).skills;
    expect(picks.length).toBeGreaterThanOrEqual(2);
    for (const id of drawn) {
      const el = picks.find((b) => b.dataset.levelskill === id)!;
      expect(el.querySelector('.skillfx')!.textContent).toBe(SKILL[id].effect);
      expect(el.textContent).toContain('Drawn for you');
    }
    click(picks.find((b) => b.dataset.levelskill === drawn[0]));
    // Then the Advanced Actions on offer, as cards; pointing at one magnifies it.
    const offer = kept().offers.advanced;
    const cards = [...document.querySelectorAll<HTMLElement>('.rewardpick')];
    expect(cards.map((c) => c.querySelector('.cname')!.textContent)).toEqual(offer.map((id) => CARDS[id].name));
    expect(document.querySelector('.lvlup .crumbs')!.textContent).toContain(SKILL[drawn[0]].name);
    click(cards[1]);
    const after = kept();
    expect(after.players[pid].skills.map((k) => k.id)).toEqual([drawn[0]]);
    expect(after.endOfTurn).toMatchObject({ confirm: true });
    // Nothing is final until the turn is ended.
    expect((document.getElementById('undo') as HTMLButtonElement).disabled).toBe(false);
    click(document.getElementById('undo'));
    expect(kept().players[pid].skills).toEqual([]);
    expect(document.querySelectorAll('.rewardpick').length).toBe(offer.length);
    click(document.querySelector('[data-levelback]'));
    expect(document.querySelectorAll('.skillpick').length).toBe(picks.length);
  });
});
