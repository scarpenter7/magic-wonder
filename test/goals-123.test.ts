// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, type Action } from '../src/engine';

/** Buttons that are a mark and nothing else (a close cross), or a tick box whose tick is its mark. */
const BARE = '.closex, .tick';
const unmarked = (): string[] => [...document.querySelectorAll<HTMLElement>('.turnbox button, .combatscreen button, .combatshowbar')]
  .filter((b) => !b.matches(BARE) && !b.querySelector('svg'))
  .map((b) => b.textContent!.trim().slice(0, 40));

describe('G123: every button in the turn panel and the combat screen has an icon', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  for (const look of ['midjourney', 'drawn']) {
    it(`a walk through a game finds a mark on every button it meets (${look})`, async () => {
      localStorage.setItem('mw-visuals', look);
      const g = new Game(createGame({ seed: 11, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 2 }));
      localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: [], ai: { playouts: 20, maxMs: 100 } }));
      await import('../src/ui/main');
      let seed = 5;
      const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
      const seen = new Set<string>();
      for (let step = 0; step < 420 && !document.querySelector('#again'); step++) {
        const ready = document.getElementById('ready');
        if (ready) { ready.click(); continue; }
        expect([step, unmarked()]).toEqual([step, []]);
        for (const b of document.querySelectorAll('.turnbox button, .combatscreen button')) seen.add(b.textContent!.replace(/[\d▸✓]/g, '').trim().split(/[ :]/)[0]);
        const buttons = [...document.querySelectorAll<HTMLElement>('[data-act], [data-move], [data-explore], button.branch[data-pick], [data-siteopt], [data-accept], [data-take-to], .tabcards [data-tabuse]')];
        const cards = [...document.querySelectorAll<HTMLElement>('.hand .zone:not(.none), .hand [data-side], [data-tick]')];
        const targets = [...buttons, ...cards];
        if (targets.length) targets[rand(targets.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        else vi.advanceTimersByTime(400);
      }
      // The walk met the turn panel's usual buttons.
      for (const word of ['Undo', 'Rest', 'End']) expect([...seen]).toContain(word);
      expect(seen.size).toBeGreaterThan(12);
    }, 240000);
  }

  for (const look of ['midjourney', 'drawn']) {
    it(`in a fight and at a village, every button of the combat screen and the site box is marked (${look})`, async () => {
      localStorage.setItem('mw-visuals', look);
      const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
      const { applyAction, legalActions } = await import('../src/engine');
      // The tutorial's fight, from its Block phase on: block or take the blow, share out damage, attack, end it.
      let s = tutorialGame();
      for (const step of TUTORIAL) {
        if (step.title === 'Block') break;
        if (!step.want) continue;
        s = structuredClone(applyAction(s, legalActions(s).find((x) => step.want!(x, s))!).state);
        step.after?.(s);
      }
      s.players[0].units = [{ id: 'peasants', spent: false, wounds: 0, damaged: false }];
      localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
      await import('../src/ui/main');
      document.getElementById('ready')?.click();
      expect(document.querySelector('.combatscreen')).not.toBeNull();
      let seed = 3;
      const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
      const seen = new Set<string>();
      let steps = 0;
      for (; steps < 80 && document.querySelector('.combatscreen'); steps++) {
        expect([steps, unmarked()]).toEqual([steps, []]);
        for (const b of document.querySelectorAll('.combatscreen button')) seen.add(b.textContent!.replace(/[\d▸✓]/g, '').trim().split(/[ :]/)[0]);
        const targets = [...document.querySelectorAll<HTMLElement>('.combatscreen [data-act], .combatscreen button.branch[data-pick], .combatscreen [data-accept], .combatscreen [data-take-to], .hand .zone:not(.none), .hand [data-side]')];
        if (targets.length) targets[rand(targets.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        else vi.advanceTimersByTime(400);
      }
      expect(steps).toBeGreaterThan(2);
      for (const word of ['Hide', 'Undo']) expect([...seen]).toContain(word);
      // Hidden, the bar that brings the fight back is marked too.
      const hide = document.querySelector<HTMLElement>('[data-combathide]');
      if (hide) { hide.click(); expect(document.querySelector('.combatshowbar svg')).not.toBeNull(); expect(unmarked()).toEqual([]); }
    }, 120000);
  }

  it('a button is marked by what it does, and by its words where the action alone does not say', async () => {
    localStorage.setItem('mw-visuals', 'drawn');
    await import('../src/ui/main');
    const { actionIcon, buttonIcon, BUTTON_ICONS_TO_PAINT } = await import('../src/ui/acticons');
    const mark = (html: string) => /href="#i-([a-z]+)"/.exec(html)?.[1] ?? (html.includes('<svg') ? 'drawn' : '');
    const act = (a: object) => a as Action;
    expect(mark(actionIcon('End turn', act({ type: 'endTurn' })))).toBe('endturn');
    expect(mark(actionIcon('Finish actions', act({ type: 'endTurn' })))).toBe('endturn');
    expect(mark(actionIcon('End combat', act({ type: 'endPhase' })))).toBe('endphase');
    expect(mark(actionIcon('Stamina', act({ type: 'rest' })))).toBe('rest');
    expect(mark(actionIcon('Explore to the north', act({ type: 'explore' })))).toBe('map');
    expect(mark(actionIcon('Announce the end of the Round', act({ type: 'announceEndOfRound' })))).toBe('announce');
    expect(mark(actionIcon('Take the damage', act({ type: 'assignDamage', to: -1 })))).toBe('wound');
    expect(mark(actionIcon('Peasants take it', act({ type: 'assignDamage', to: 0 })))).toBe('unit');
    expect(mark(actionIcon('Plunder the village', act({ type: 'plunder' })))).toBe('plunder');
    expect(mark(actionIcon('Recruit Peasants', act({ type: 'recruit', index: 0 })))).toBe('unit');
    expect(mark(actionIcon('Buy a Spell', act({ type: 'buy', item: 'spell' })))).toBe('deck');
    // By its words: what a card, a Unit or a Skill gives.
    expect(mark(actionIcon('Move 2', act({ type: 'playCard' })))).toBe('move');
    expect(mark(actionIcon('Block 3', act({ type: 'useUnit' })))).toBe('block');
    expect(mark(actionIcon('Ranged Attack 2', act({ type: 'useUnit' })))).toBe('ranged');
    expect(mark(actionIcon('Siege Attack 3', act({ type: 'playCard' })))).toBe('siege');
    expect(mark(actionIcon('Attack 4', act({ type: 'attack' })))).toBe('attack');
    expect(mark(actionIcon('Influence 4', act({ type: 'playCard' })))).toBe('influence');
    expect(mark(actionIcon('Heal 1', act({ type: 'useSkill' })))).toBe('heal');
    // An element's own mark for Fire, Ice and Cold Fire Attacks; a crystal of its colour for mana.
    expect(actionIcon('Fire Attack 3', act({ type: 'playCard' }))).not.toBe(actionIcon('Attack 3', act({ type: 'playCard' })));
    expect(actionIcon('Pay a red crystal', act({ type: 'playCard' }))).not.toBe(actionIcon('Pay a blue crystal', act({ type: 'playCard' })));
    expect(mark(actionIcon('Something else entirely', act({ type: 'useSkill' })))).toBe('special');
    expect(mark(actionIcon('Peasants', act({ type: 'useUnit' })))).toBe('unit');
    expect(mark(buttonIcon('undo'))).toBe('undo');
    // Every mark still to be painted has a drawn one meanwhile, in every set.
    const defs = document.body.innerHTML;
    for (const name of BUTTON_ICONS_TO_PAINT) expect([name, defs.includes(`id="i-${name}"`)]).toEqual([name, true]);
    for (const name of ['drawpile', 'discardpile', 'die', 'swords']) expect([name, defs.includes(`id="i-${name}"`)]).toEqual([name, true]);
  });
});
