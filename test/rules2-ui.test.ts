// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, NEW_IN_RULES_2, SKILLS, applyAction, createGame, legalActions, type GameState } from '../src/engine';

// The Skills and cards of rules 2 on screen: a game full of them is put back from the browser's store and clicked through.

function crowded(seed: number, heroes: [string, string], combat: boolean): GameState {
  let s = createGame({ seed, players: heroes.map((hero, i) => ({ name: i ? 'Ann' : 'Sam', hero, controller: 'human' as const })), totalRounds: 4 });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s).find((a) => a.type === 'chooseTactic' && a.tactic !== 2 && a.tactic !== 3) ?? legalActions(s)[0]).state;
  const cards = [...NEW_IN_RULES_2].filter((id) => CARDS[id]);
  s.players.forEach((p, i) => {
    const skills = SKILLS.filter((k) => NEW_IN_RULES_2.has(k.id) && (i ? k.hero !== heroes[0] : true)).map((k) => k.id).filter((_, n) => n % 2 === i || i === 0);
    p.skills = skills.map((id) => ({ id, flipped: false, usedThisTurn: false, ...(id === 'krang-master-of-chaos' ? { chaos: 'green' as const, idle: true } : {}) }));
    p.hand = cards.slice(i * 7, i * 7 + 8).concat(['march', 'wound']);
    p.deck.push(...cards);
    p.crystals = { red: 3, blue: 3, green: 3, white: 3 };
    p.blackTokens = 1;
    p.goldTokens = 1;
    p.movePoints = 3;
    p.units = [
      { id: 'peasants', spent: false, wounds: 0, damaged: false, banner: 'banner-of-glory' },
      { id: 'herbalists', spent: true, wounds: 0, damaged: false, banner: 'banner-of-courage' },
      { id: 'foresters', spent: false, wounds: 1, damaged: false, bonded: true },
    ];
    p.puppets = ['fire-mages'];
  });
  const me = s.turnOrder[s.turnIndex];
  s.center = { exploit: { owner: 1 - me, color: 'red', hit: {} }, weather: 1 - me, freeze: null, vengeance: 1 - me, suppression: { owner: 1 - me, tokens: ['green'] }, howl: 1 - me };
  if (combat) {
    s.hexes['1,0'].enemy = 'wolf-riders';
    s.hexes['1,0'].rampaging = 'orc';
    s = applyAction(s, { type: 'challenge', targets: ['1,0'] }).state;
    s.combat!.enemies.push({ ...s.combat!.enemies[0], enemyId: 'fire-dragon', hexKey: null });
  }
  return s;
}

describe('rules 2 on screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    delete (globalThis as { claude?: unknown }).claude;
  });

  for (const [name, heroes, combat] of [['a turn', ['Krang', 'Arythea'], false], ['a fight', ['Norowas', 'Wolfhawk'], true], ['a night turn', ['Goldyx', 'Braevalar'], false]] as const) {
    it(`shows and plays ${name} full of the new Skills and cards without a slip`, async () => {
      const state = crowded(name.length, [...heroes], combat);
      if (name === 'a night turn') state.time = 'night';
      localStorage.setItem('mw-save', JSON.stringify({ v: 1, state, log: [], ai: { playouts: 20, maxMs: 100 } }));
      const errors: unknown[] = [];
      window.addEventListener('error', (e) => errors.push(e.error ?? e.message));
      await import('../src/ui/main');
      // The page takes a kept game up again as it opens; had drawing it failed, the first screen would be here instead.
      expect(document.getElementById('start')).toBeNull();
      let seed = 7;
      const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
      const app = () => document.getElementById('app')!;
      // What lasts is shown: a Banner on its Unit, the token kept, the Skills lying in the centre.
      document.getElementById('ready')?.click();
      // The Units are under their tab beside the hand (G67).
      document.querySelector<HTMLElement>('.handtabs [data-handtab="units"]')!.click();
      expect(app().textContent).toContain('Banner');
      document.querySelector<HTMLElement>('.handtabs [data-handtab="hand"]')!.click();
      expect(app().textContent).toContain('Kept: Fire Mages');
      expect(app().textContent).toMatch(/Mana Exploit: red|Prayer of Weather/);
      let clicks = 0;
      for (let step = 0; step < 260 && !document.querySelector('#again'); step++) {
        const ready = document.getElementById('ready');
        if (ready) { ready.click(); continue; }
        // (Units and Skills are used from their tabs, G118: the walk opens the tabs and uses what is there.)
        const buttons = [...document.querySelectorAll<HTMLElement>('[data-act], [data-move], [data-explore], [data-explore-go]:not([disabled]), button.branch[data-pick], .handtabs [data-handtab], .tabcards [data-tabuse]')];
        const cards = [...document.querySelectorAll<HTMLElement>('.hand .zone:not(.none), .hand [data-side], [data-tick]')];
        const targets = [...buttons, ...cards];
        if (targets.length) {
          targets[rand(targets.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
          clicks++;
        } else vi.advanceTimersByTime(400);
        // Tooltips are built from the same data: point at a few things as we go.
        if (step % 25 === 0) for (const el of [...document.querySelectorAll<HTMLElement>('.chip, .ucard, .hand .card')].slice(0, 40)) el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      }
      expect(clicks).toBeGreaterThan(60);
      expect(errors).toEqual([]);
      expect(app().textContent).not.toMatch(/undefined|NaN|\[object/);
    }, 180000);
  }
});
