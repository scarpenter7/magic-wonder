// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMY, applyAction, blockMeasure, defeatMeasure, enemyArmor, legalActions, type Combat, type GameState } from '../src/engine';
import { barShares, enemyBar, settleBars } from '../src/ui/combatbars';

/** The tutorial's fight, in the phase asked for. */
async function tutorialFight(phase: Combat['phase']): Promise<GameState> {
  const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
  let s = tutorialGame();
  for (const step of TUTORIAL) {
    if (step.title === 'Block') break;
    if (!step.want) continue;
    s = structuredClone(applyAction(s, legalActions(s).find((x) => step.want!(x, s))!).state);
    step.after?.(s);
  }
  s.combat!.phase = phase;
  return s;
}
/** The same fight against the enemies named, with nothing gathered yet. */
async function fight(phase: Combat['phase'], ...ids: string[]): Promise<{ s: GameState; c: Combat }> {
  const s = await tutorialFight(phase);
  const c = s.combat!;
  const model = c.enemies[0];
  if (ids.length) c.enemies = ids.map((enemyId) => ({ ...structuredClone(model), enemyId, defeated: false, blocked: false, noAttack: false, armorMod: 0, attackBonus: 0, siteFortified: false }));
  for (const pool of Object.values(c.points)) Object.assign(pool, { physical: 0, fire: 0, ice: 0, coldFire: 0 });
  return { s, c };
}
const find = (ok: (e: (typeof ENEMY)[string]) => boolean): string => Object.values(ENEMY).find(ok)!.id;
const FIRE_PROOF = find((e) => e.resistances.includes('fire') && !e.resistances.includes('ice') && !e.resistances.includes('physical') && !e.abilities.includes('fortified') && e.armor >= 4);
const PLAIN = find((e) => !e.resistances.length && !e.abilities.includes('fortified') && !e.abilities.includes('swift') && e.attack?.element === 'physical' && e.armor >= 3);
const WALLED = find((e) => e.abilities.includes('fortified') && !e.resistances.length);
const ICY = find((e) => e.attack?.element === 'ice' && !e.abilities.includes('swift') && (e.attack?.value ?? 0) >= 2);
const SWIFT = find((e) => e.abilities.includes('swift') && e.attack?.element === 'physical');

describe('the combat bars count as the rules count (Sam, 2026-12-07)', () => {
  it('Attack: an element the enemy resists counts for half, and the threshold is its Armor', async () => {
    const { c } = await fight('attack', FIRE_PROOF);
    const armor = ENEMY[FIRE_PROOF].armor;
    Object.assign(c.points.melee, { physical: 2, fire: 5 });
    const b = enemyBar(c, 0)!;
    expect(b).toMatchObject({ kind: 'attack', label: 'Attack', have: 4, need: armor, base: armor, halfWorth: 2, barred: false, enough: 4 >= armor });
    expect(b.parts).toEqual([{ el: 'physical', n: 2, half: false }, { el: 'fire', n: 5, half: true }]);
    expect(b.notes).toEqual(['Fire Attack 5 counts as 2: resisted']);
    expect(b.help.join(' ')).toMatch(/It takes \d+: its Armor\..*comes to 4: Attack 2 and Fire Attack 5 \(halved\)\..*It resists Fire/);
    expect(barShares(b).ghost).toBeNull();
    // Ranged and Siege Attack count in the Attack phase as well.
    c.points.ranged.ice = 3;
    expect(enemyBar(c, 0)!.have).toBe(7);
  });

  it('the threshold moves when the Armor is lowered, and the fill when a resistance is lost', async () => {
    const { c } = await fight('attack', FIRE_PROOF);
    const armor = ENEMY[FIRE_PROOF].armor;
    Object.assign(c.points.melee, { fire: 4 });
    const before = barShares(enemyBar(c, 0)!);
    c.enemies[0].armorMod = -2;
    const lowered = enemyBar(c, 0)!;
    expect(lowered).toMatchObject({ need: armor - 2, base: armor, have: 2 });
    expect(lowered.notes[0]).toBe(`Armor lowered from ${armor} to ${armor - 2}`);
    const after = barShares(lowered);
    // The bar keeps its length, so the threshold is seen to move; a faint mark stays where it stood.
    expect(lowered.scale).toBe(enemyBar({ ...c, enemies: [{ ...c.enemies[0], armorMod: 0 }] } as Combat, 0)!.scale);
    expect(after.mark).toBeLessThan(before.mark);
    expect(after.ghost).toBeCloseTo(before.mark, 5);
    // Never below 1, as the rules have it.
    c.enemies[0].armorMod = -99;
    expect(enemyBar(c, 0)!.need).toBe(1);
    // Its resistances taken away (Resistance Break, Expose): the same Fire now counts in full.
    c.enemies[0].armorMod = 0;
    c.enemies[0].loseRes = true;
    expect(enemyBar(c, 0)!).toMatchObject({ have: 4, halfWorth: 0, notes: [] });
  });

  it('Ranged & Siege: a fortified enemy takes Siege only; fortified twice over, nothing reaches it', async () => {
    const { c } = await fight('ranged', PLAIN, WALLED);
    Object.assign(c.points.ranged, { physical: 3 });
    Object.assign(c.points.siege, { fire: 2 });
    Object.assign(c.points.melee, { physical: 9 });
    expect(enemyBar(c, 0)!).toMatchObject({ kind: 'ranged', label: 'Ranged & Siege', have: 5, notes: [] });
    const walled = enemyBar(c, 1)!;
    expect(walled).toMatchObject({ kind: 'siege', label: 'Siege', have: 2, barred: false });
    expect(walled.notes).toEqual(['Fortified: only Siege Attack counts in this phase']);
    c.enemies[1].siteFortified = true;
    const twice = enemyBar(c, 1)!;
    expect(twice).toMatchObject({ barred: true, have: 0, enough: false, parts: [] });
    expect(twice.notes[0]).toBe('Doubly fortified: no attack reaches it before the Attack phase');
    // In the Attack phase the walls no longer matter.
    c.phase = 'attack';
    expect(enemyBar(c, 1)!).toMatchObject({ kind: 'attack', barred: false, have: 14 });
  });

  it('Block: against an Ice attack only Fire and Cold Fire Block count in full; a Swift enemy takes double', async () => {
    const { c } = await fight('block', ICY, SWIFT);
    Object.assign(c.points.block, { physical: 3, fire: 2, ice: 1 });
    const icy = enemyBar(c, 0)!;
    expect(icy).toMatchObject({ kind: 'block', label: 'Block', have: 4, need: ENEMY[ICY].attack!.value, halfWorth: 2 });
    expect(icy.parts).toEqual([{ el: 'fire', n: 2, half: false }, { el: 'physical', n: 3, half: true }, { el: 'ice', n: 1, half: true }]);
    expect(icy.notes).toEqual(['Physical Block 3 and Ice Block 1 count as 2 together: its attack is Ice']);
    const swift = enemyBar(c, 1)!;
    const value = ENEMY[SWIFT].attack!.value;
    expect(swift).toMatchObject({ have: 6, need: value * 2, base: value * 2, notes: [] });
    expect(swift.help[0]).toMatch(/doubled because it is Swift/);
    // Something that makes it slow halves the need: the threshold moves down.
    c.blockIgnoresSwift = true;
    expect(enemyBar(c, 1)!).toMatchObject({ need: value, base: value * 2 });
    expect(enemyBar(c, 1)!.notes[0]).toBe(`Block needed lowered from ${value * 2} to ${value}`);
    // A rival's Nature's Vengeance raises it.
    c.blockIgnoresSwift = false;
    c.blockPenalty = 1;
    expect(enemyBar(c, 1)!).toMatchObject({ need: (value + 1) * 2 });
    expect(enemyBar(c, 1)!.notes[0]).toMatch(/^Block needed raised from/);
  });

  it('no bar where there is nothing to measure', async () => {
    const { c } = await fight('block', PLAIN, PLAIN);
    c.enemies[0].blocked = true;
    expect(enemyBar(c, 0)).toBeNull();
    expect(enemyBar(c, 1)).not.toBeNull();
    c.enemies[1].noAttack = true;
    expect(enemyBar(c, 1)).toBeNull();
    c.phase = 'damage';
    c.enemies[1].noAttack = false;
    expect(enemyBar(c, 1)).toBeNull();
    c.phase = 'attack';
    c.enemies[1].defeated = true;
    expect(enemyBar(c, 1)).toBeNull();
    // A blocked enemy is still there to defeat.
    expect(enemyBar(c, 0)).not.toBeNull();
  });

  it('a full bar and the Defeat or Block button always come together', async () => {
    let seed = 7;
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    for (const phase of ['ranged', 'block', 'attack'] as const) {
      for (let round = 0; round < 40; round++) {
        const { s, c } = await fight(phase, [FIRE_PROOF, PLAIN, WALLED, ICY, SWIFT][rnd(5)], [FIRE_PROOF, PLAIN, WALLED, ICY, SWIFT][rnd(5)]);
        for (const pool of Object.values(c.points)) for (const el of ['physical', 'fire', 'ice', 'coldFire'] as const) pool[el] = rnd(4) === 0 ? rnd(6) : 0;
        if (rnd(3) === 0) c.enemies[0].armorMod = -rnd(3);
        if (rnd(4) === 0) c.enemies[1].siteFortified = true;
        const legal = legalActions(s);
        c.enemies.forEach((_, i) => {
          const bar = enemyBar(c, i);
          const offered = phase === 'block' ? legal.some((a) => a.type === 'block' && a.target === i) : legal.some((a) => a.type === 'attack' && a.targets.length === 1 && a.targets[0] === i);
          expect(!!bar?.enough, `${phase} ${c.enemies[i].enemyId} ${JSON.stringify(c.points)}`).toBe(offered);
          if (bar && phase !== 'block') expect(bar.need).toBe(enemyArmor(c.enemies[i]));
        });
      }
    }
  });

  it('the sums are the rules\' own', async () => {
    const { c } = await fight('attack', FIRE_PROOF);
    Object.assign(c.points.melee, { physical: 1, fire: 3 });
    expect(defeatMeasure(c, [0])).toMatchObject({ have: 2, need: ENEMY[FIRE_PROOF].armor, barred: false, siegeOnly: false, full: { physical: 1, fire: 0 }, halved: { fire: 3 } });
    const b = (await fight('block', PLAIN)).c;
    b.points.block.physical = 2;
    expect(blockMeasure(b, 0)).toMatchObject({ have: 2, need: ENEMY[PLAIN].attack!.value, swift: false, penalty: 0 });
    b.enemies[0].blocked = true;
    expect(blockMeasure(b, 0)).toBeNull();
  });
});

describe('the combat bars on the screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  async function show(phase: Combat['phase'], look: string, set: (c: Combat) => void): Promise<void> {
    localStorage.setItem('mw-visuals', look);
    const { s, c } = await fight(phase, ICY, FIRE_PROOF);
    set(c);
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
  }

  for (const look of ['midjourney', 'drawn']) {
    it(`${look}: each enemy carries its bar for the phase, with the count, the threshold and what changed it`, async () => {
      await show('block', look, (c) => Object.assign(c.points.block, { physical: 3, fire: 2 }));
      const bars = [...document.querySelectorAll<HTMLElement>('.cenemy .cbar')];
      expect(bars.map((b) => b.dataset.bar)).toEqual(['0-block', '1-block']);
      const icy = bars[0];
      expect(icy.querySelector('.cblabel')!.textContent).toBe('Block');
      expect(icy.querySelector('.cbnum')!.textContent!.replace(/\s/g, '')).toMatch(/^3\/\d+✓?$/);
      expect(icy.getAttribute('aria-label')).toMatch(/Block against .*: 3 of \d+$/);
      expect(icy.getAttribute('aria-description')).toMatch(/^It takes \d+: its Ice Attack/);
      // Fire Block in full, then the physical Block that counts for half, hatched.
      expect([...icy.querySelectorAll('.cbfill > .cbseg')].map((x) => x.getAttribute('data-element'))).toEqual(['fire']);
      expect([...icy.querySelectorAll('.cbfill > .cbhalf > .cbseg')].map((x) => x.getAttribute('data-element'))).toEqual(['physical']);
      expect(icy.querySelector('.cbnote')!.textContent).toBe('Physical Block 3 counts as 1: its attack is Ice');
      expect(icy.querySelector<HTMLElement>('.cbmark')!.style.left).toMatch(/%$/);
      // Pointing at it opens no panel: the combat screen shows everything.
      expect(icy.hasAttribute('data-tip')).toBe(false);
      // The bar stands in the enemy's own row, to the right of its figures and traits (Sam, 2026-12-08).
      expect(icy.closest('.cegauge')!.previousElementSibling!.querySelector('.cestats')).not.toBeNull();
    });
  }

  it('Attack phase: the bar is full exactly when the Defeat button is there', async () => {
    await show('attack', 'midjourney', (c) => { c.enemies[0].blocked = true; c.enemies[1].blocked = true; Object.assign(c.points.melee, { physical: ENEMY[ICY].armor }); });
    const bars = [...document.querySelectorAll<HTMLElement>('.cenemy .cbar')];
    expect(bars.map((b) => b.dataset.bar)).toEqual(['0-attack', '1-attack']);
    for (const b of bars) expect(b.classList.contains('enough')).toBe(Number(b.dataset.have) >= Number(b.dataset.need));
    expect(bars[0].querySelector('.cbok')).not.toBeNull();
  });

  it('the choice is one button under the bar: Defeat X where the bar is full, and it glows; none elsewhere', async () => {
    await show('attack', 'midjourney', (c) => { c.enemies[0].blocked = true; c.enemies[1].blocked = true; Object.assign(c.points.melee, { physical: ENEMY[ICY].armor }); });
    const row = (i: number) => document.querySelector(`.cerow[data-key="ce-${i}"]`)!;
    const acts = (i: number) => [...row(i).querySelectorAll<HTMLButtonElement>('.ceacts > button')];
    const icy = row(0).querySelector<HTMLElement>('.cbar')!;
    expect(icy.getAttribute('role')).toBe('meter');
    expect(icy.classList.contains('go') && icy.classList.contains('defeat')).toBe(true);
    expect(acts(0).map((b) => b.textContent!.trim())).toEqual([`Defeat ${ENEMY[ICY].name}`]);
    expect(acts(0)[0].hasAttribute('data-act')).toBe(true);
    // The other enemy's bar is short of its mark: no glow, and its one choice is to let it live.
    const other = row(1).querySelector<HTMLElement>('.cbar')!;
    if (!other.classList.contains('enough')) {
      expect(other.classList.contains('go')).toBe(false);
      expect(acts(1).map((b) => b.textContent!.trim())).toEqual([`Let ${ENEMY[FIRE_PROOF].name} live`]);
    }
    // No Defeat for one enemy above the enemies.
    expect([...document.querySelectorAll('.cstop button')].map((b) => b.textContent!.trim()).filter((x) => /^Defeat /.test(x))).toEqual([]);
    acts(0)[0].click();
    vi.advanceTimersByTime(2500);
    const after = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    expect(after.combat ? after.combat.enemies[0].defeated : true).toBe(true);
  });

  it('striking several enemies together is a button above the enemies', async () => {
    await show('attack', 'midjourney', (c) => { c.enemies[0].blocked = true; c.enemies[1].blocked = true; Object.assign(c.points.melee, { coldFire: 40 }); });
    const both = [...document.querySelectorAll('.cstopleft button[data-act]')].map((b) => b.textContent!.trim()).filter((x) => /^Defeat /.test(x));
    expect(both).toEqual([`Defeat ${ENEMY[ICY].name} and ${ENEMY[FIRE_PROOF].name}`]);
    expect(document.querySelectorAll('.cerow .cbar.go.defeat').length).toBe(2);
  });

  it('with no one to choose (another hero\'s fight), the bars only show', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    const { s, c } = await fight('attack', ICY);
    Object.assign(c.points.melee, { physical: 30 });
    s.players[c.playerId].controller = 'ai';
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    const bar = document.querySelector<HTMLElement>('.cerow .cbar');
    if (bar) {
      expect(bar.getAttribute('role')).toBe('meter');
      expect(document.querySelector('.cerow .ceacts')).toBeNull();
    }
  });

  it('Damage phase: no bars', async () => {
    await show('damage', 'midjourney', () => {});
    expect(document.querySelector('.cbar')).toBeNull();
  });

  it('a bar moves from where it stood: the fill grows and the threshold slides', () => {
    const draw = (fill: string, mark: string): HTMLElement => {
      document.body.innerHTML = `<div class="cbar" data-bar="0-attack"><span class="cbtrack"><span class="cbfill" style="width:${fill}"></span><i class="cbmark" style="left:${mark}"></i></span></div>`;
      settleBars(document.body);
      return document.querySelector<HTMLElement>('.cbar')!;
    };
    const first = draw('20.00%', '80.00%');
    expect(first.querySelector('.cbmark')!.classList.contains('moved')).toBe(false);
    // More Attack: the fill ends where it now stands, and the threshold did not move.
    const more = draw('60.00%', '80.00%');
    expect(parseFloat(more.querySelector<HTMLElement>('.cbfill')!.style.width)).toBe(60);
    expect(more.querySelector<HTMLElement>('.cbfill')!.style.transition).toBe('');
    expect(more.querySelector('.cbmark')!.classList.contains('moved')).toBe(false);
    // Armor lowered: the threshold ends lower, and is marked as having moved.
    const lowered = draw('60.00%', '48.00%');
    expect(parseFloat(lowered.querySelector<HTMLElement>('.cbmark')!.style.left)).toBe(48);
    expect(lowered.querySelector('.cbmark')!.classList.contains('moved')).toBe(true);
    // The fight over, a new one starts fresh.
    document.body.innerHTML = '';
    settleBars(document.body);
    expect(draw('10.00%', '80.00%').querySelector('.cbmark')!.classList.contains('moved')).toBe(false);
  });

  it('the movement is the stylesheet\'s, and stops with animations off', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/\.cbar \.cbfill \{[^}]*transition: width/);
    expect(css).toMatch(/\.cbar \.cbmark \{[^}]*transition: left/);
    expect(css).toMatch(/body\.still \.cbar \.cbfill, body\.still \.cbar \.cbmark \{ transition: none; \}/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ \.cbar \.cbfill, \.cbar \.cbmark \{ transition: none;/);
  });
});
