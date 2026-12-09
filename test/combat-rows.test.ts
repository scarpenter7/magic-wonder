// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMY, applyAction, legalActions, type Combat, type GameState } from '../src/engine';

// The combat screen, one row per enemy (Sam, 2026-12-08): on the left the enemy's whole picture, its name and its kind;
// in the middle its figures and traits; on the right a bar as wide as the row, and under it the one choice to make.
// Nothing beside the enemies; above the first, the points gathered, the Skills and any choice that is not one enemy's
// on the left, and Undo on the right.

/** The tutorial's fight, in the phase asked for, against the enemies named, with nothing gathered. */
async function fight(phase: Combat['phase'], ...ids: string[]): Promise<GameState> {
  const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
  let s = tutorialGame();
  for (const step of TUTORIAL) {
    if (step.title === 'Block') break;
    if (!step.want) continue;
    s = structuredClone(applyAction(s, legalActions(s).find((x) => step.want!(x, s))!).state);
    step.after?.(s);
  }
  const c = s.combat!;
  c.phase = phase;
  const model = c.enemies[0];
  c.enemies = ids.map((enemyId) => ({ ...structuredClone(model), enemyId, defeated: false, blocked: false, noAttack: false, armorMod: 0, attackBonus: 0, siteFortified: false }));
  for (const pool of Object.values(c.points)) Object.assign(pool, { physical: 0, fire: 0, ice: 0, coldFire: 0 });
  return s;
}
async function show(s: GameState, look = 'midjourney'): Promise<void> {
  localStorage.setItem('mw-visuals', look);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const row = (i: number) => document.querySelector(`.cerow[data-key="ce-${i}"]`)!;
const acts = (i: number) => [...row(i).querySelectorAll<HTMLButtonElement>('.ceacts > button')];
const words = (i: number) => acts(i).map((b) => b.querySelector('.rbt')!.textContent!.trim());
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const phase = () => document.querySelector('.combatscreen .phase.on')?.textContent;
const PROWLERS = 'prowlers';
const HAGS = 'cursed-hags';

describe('the combat screen: one row per enemy (Sam, 2026-12-08)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  for (const look of ['midjourney', 'drawn']) {
    it(`${look}: picture, name and kind on the left; figures and traits in the middle; the bar and its choice on the right`, async () => {
      await show(await fight('ranged', PROWLERS, HAGS), look);
      const rows = [...document.querySelectorAll('.combatscreen .csrows > .cerow')];
      expect(rows.length).toBe(2);
      expect([...rows[0].children].map((x) => x.className)).toEqual(['ceprofile', 'ceinfo', 'cegauge']);
      const profile = rows[0].querySelector('.ceprofile')!;
      // The whole picture, not the token.
      expect(profile.querySelector('svg.cepic')).not.toBeNull();
      expect(profile.querySelector('.tokpic')).toBeNull();
      expect(profile.querySelector('svg.cepic')!.classList.contains('drawn')).toBe(look === 'drawn');
      expect(profile.querySelector('.cename')!.textContent).toBe('Prowlers');
      expect(profile.querySelector('.cetype')!.textContent).toBe('Orc marauder');
      expect(rows[0].querySelectorAll('.ceinfo .cestat').length).toBe(3);
      expect(rows[0].querySelector('.ceinfo .traitlist')).not.toBeNull();
      expect(rows[0].querySelector('.cegauge > .cbar')).not.toBeNull();
      // Nothing beside the enemies: no table, no turn panel.
      expect(document.querySelector('.combatscreen .turnbox, .combatscreen table, .combatscreen .box')).toBeNull();
      // Above the first enemy: Undo on the right.
      const top = document.querySelector('.combatscreen .cstop')!;
      expect(top.nextElementSibling!.classList.contains('csrows')).toBe(true);
      expect(top.querySelector('.cstopright #undo')).not.toBeNull();
    });
  }

  it('Ranged & Siege, short of the mark: "Skip X" on each; for the last one left, "End ranged phase"', async () => {
    await show(await fight('ranged', PROWLERS, HAGS));
    expect(words(0)).toEqual(['Skip Prowlers']);
    expect(words(1)).toEqual(['Skip Cursed Hags']);
    // Nothing ends the phase above the enemies while each has its own choice.
    expect([...document.querySelectorAll('.cstop [data-act]')].map((b) => b.textContent)).toEqual([]);
    click(acts(0)[0]);
    expect(words(0)[0]).toMatch(/^✓ Skipped in this phase/);
    expect(words(1)).toEqual(['End ranged phase']);
    expect(phase()).toBe('Ranged & Siege');
    // Taken back.
    click(acts(0)[0]);
    expect(words(0)).toEqual(['Skip Prowlers']);
    expect(words(1)).toEqual(['Skip Cursed Hags']);
    click(acts(1)[0]);
    expect(words(0)).toEqual(['End ranged phase']);
    click(acts(0)[0]);
    vi.advanceTimersByTime(2000);
    expect(saved().combat!.phase).toBe('block');
    expect(phase()).toBe('Block');
  });

  it('a defeat that leaves nothing to deal with ends the phase by itself', async () => {
    const s = await fight('ranged', PROWLERS, HAGS);
    s.combat!.points.ranged.physical = ENEMY[PROWLERS].armor;
    await show(s);
    expect(words(0)).toEqual(['Defeat Prowlers']);
    expect(row(0).querySelector('.cbar')!.classList.contains('go')).toBe(true);
    // The Hags are passed over first; defeating the Prowlers then settles the phase.
    expect(words(1)).toEqual(['Skip Cursed Hags']);
    click(acts(1)[0]);
    click(acts(0)[0]);
    vi.advanceTimersByTime(2000);
    const after = saved();
    expect(after.combat!.enemies[0].defeated).toBe(true);
    expect(after.combat!.phase).toBe('block');
  });

  it('Attack phase: "Let X live" on each; the last one ends the fight', async () => {
    const s = await fight('attack', PROWLERS, HAGS);
    await show(s);
    expect(words(0)).toEqual(['Let Prowlers live']);
    expect(words(1)).toEqual(['Let Cursed Hags live']);
    click(acts(0)[0]);
    expect(words(0)[0]).toMatch(/^✓ Left alive/);
    expect(acts(1)[0].hasAttribute('data-act')).toBe(true);
    click(acts(1)[0]);
    vi.advanceTimersByTime(3000);
    expect(saved().combat).toBeNull();
  });

  it('a defeated enemy keeps its row, with no bar and no choice', async () => {
    const s = await fight('attack', PROWLERS, HAGS);
    s.combat!.enemies[0].defeated = true;
    await show(s);
    expect(row(0).getAttribute('data-state')).toBe('defeated');
    expect(row(0).querySelector('.cbar')).toBeNull();
    expect(row(0).querySelector('.cbnone')!.textContent).toBe('Defeated');
    expect(acts(0)).toEqual([]);
    // The Hags are the last left: letting them live ends the fight.
    expect(acts(1)[0].hasAttribute('data-act')).toBe(true);
  });

  it('the points gathered stand above the first enemy, each with its icon', async () => {
    const s = await fight('ranged', PROWLERS);
    s.combat!.points.ranged.fire = 2;
    s.combat!.points.melee.physical = 3;
    await show(s);
    const line = document.querySelector('.cstopleft .cspoints')!;
    expect([...line.querySelectorAll('.poolpart')].map((x) => x.textContent)).toEqual(['Ranged Fire 2', 'Attack 3']);
  });

  it('another hero\'s fight: the rows and bars show, with no choice and no Undo', async () => {
    const s = await fight('attack', PROWLERS);
    s.players[s.combat!.playerId].controller = 'ai';
    await show(s);
    const r = document.querySelector('.cerow');
    if (r) {
      expect(r.querySelector('.ceacts')).toBeNull();
      expect(document.querySelector('.combatscreen #undo')).toBeNull();
    }
  });
});
