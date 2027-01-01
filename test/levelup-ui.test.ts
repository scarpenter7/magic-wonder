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
    Object.assign(s.players[pid], { fame: 3, cardsUsed: 1, diceUsed: 1 });
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    click(document.getElementById('ready'));
    // A Level is due: the button that finishes the actions says so, and End turn comes only after the choice.
    expect([...document.querySelectorAll('button')].some((b) => b.textContent!.trim() === 'End turn')).toBe(false);
    click(button('Level up'));
    // The choice opens in a large pop-up over the game. It can be put away, which does not make the choice,
    // and brought back from the one button in the turn box (G103: no second, floating one). Esc puts it away too.
    expect(document.querySelector('.rewardpop .skillpick')).not.toBeNull();
    click(document.querySelector('[data-rewardhide]'));
    expect(document.querySelector('.rewardpop')).toBeNull();
    expect(document.querySelector('.rewardfab')).toBeNull();
    expect([...document.querySelectorAll('[data-rewardshow]')].map((b) => b.textContent!.trim())).toEqual(['Choose your level-up']);
    expect(document.querySelector('.turnbox .rewardnote')!.textContent).toContain('cannot go on');
    expect(kept().players[pid].pending.length).toBe(1);
    expect([...document.querySelectorAll('button')].some((b) => b.textContent!.trim() === 'End turn')).toBe(false);
    click(document.querySelector('.turnbox [data-rewardshow]'));
    expect(document.querySelector('.rewardpop')).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('.rewardpop')).toBeNull();
    click(document.querySelector('.turnbox [data-rewardshow]'));
    expect(document.querySelector('.rewardpop')).not.toBeNull();
    // Two Skills drawn for the hero, each with its whole text and how often it works.
    const picks = [...document.querySelectorAll<HTMLElement>('.skillpick')];
    const drawn = (kept().players[pid].pending[0] as { skills: string[] }).skills;
    expect(picks.length).toBeGreaterThanOrEqual(2);
    for (const id of drawn) {
      const el = picks.find((b) => b.dataset.levelskill === id)!;
      expect(el.querySelector('.skillfx')!.textContent).toBe(SKILL[id].effect);
      // G108: in the section of the hero's own drawn Skills, which says what taking one means.
      expect(el.closest('.skillsec')!.querySelector('h3')!.textContent).toBe(`Drawn for ${kept().players[pid].hero}`);
    }
    const sections = [...document.querySelectorAll('.skillsec h3')].map((h) => h.textContent);
    expect(sections).toEqual([`Drawn for ${kept().players[pid].hero}`, 'Common offer']);
    expect(document.querySelectorAll('.skillsec')[1].textContent).toContain('No skills in the common offer yet');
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
