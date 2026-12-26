// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/ui/style-shared.css', 'utf8');

describe('G95: smooth panel backgrounds in the painted set', () => {
  it('drops the noise texture and keeps a clean gradient', () => {
    const rule = css.slice(css.indexOf('body[data-theme="midjourney"] {'));
    expect(rule).toMatch(/--grain: none;/);
    expect(rule).toMatch(/--panel: radial-gradient\([^;]*linear-gradient\(#35291d, #231a12\);/);
  });
});

describe('G92: tokens off the map look like their map tokens', () => {
  it('every token picture lets its glow spill past its box, and the encyclopedia\'s carry their badges', () => {
    expect(css).toContain('svg.tokpic { overflow: visible; }');
    for (const f of ['src/ui/entries.ts', 'src/ui/main.ts', 'src/ui/cards.ts', 'src/ui/animate.ts', 'src/ui/defeat.ts']) {
      const src = readFileSync(f, 'utf8');
      const svgs = src.match(/<svg[^>]*>\$\{enemyToken\(/g) ?? [];
      expect(svgs.length, f).toBeGreaterThan(0);
      for (const s of svgs) expect(s, f).toContain('tokpic');
    }
    expect(readFileSync('src/ui/entries.ts', 'utf8')).toContain('enemyToken(id, 11, true, true)');
  });
});

describe('G94: heroes in the hero frame, never a circle', () => {
  it('draws every hero portrait of the painted set as the arch, simplified when small', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const { heroPortrait } = await import('../src/ui/figures');
    for (const size of [16, 26, 44]) {
      const svg = heroPortrait('Tovak', '#3b86d4', size);
      expect(svg, String(size)).toContain('portrait arch');
      expect(svg, String(size)).not.toContain('<circle');
      expect(svg, String(size)).toContain('#a-e-midjourney-hero-Tovak');
    }
    expect(heroPortrait('Tovak', '#3b86d4', 44)).toContain('#a-x-midjourney-hero-frame');
    expect(heroPortrait('Tovak', '#3b86d4', 16)).not.toContain('hero-frame');
  });
});

describe('G91: the desktop app shows the MK icon', () => {
  it('sets the icon when the desktop namespace is there, and offers to install where it can', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    localStorage.clear();
    const icons: string[] = [];
    let asked = 0;
    const desktop = { app: { dock: { setIcon: async (u: string) => { icons.push(u); } } }, install: { state: async () => 'available', request: async () => { asked++; } } };
    (globalThis as { claude?: unknown }).claude = { use: async (n: string) => (n === 'desktop' ? desktop : null) };
    await import('../src/ui/main');
    await vi.advanceTimersByTimeAsync(50);
    expect(icons.length).toBe(1);
    expect(icons[0]).toMatch(/^data:image\/png;base64,iVBOR/);
    const b = document.getElementById('installapp')!;
    expect(b.textContent).toBe('Install as app');
    b.click();
    await vi.advanceTimersByTimeAsync(10);
    expect(asked).toBe(1);
    delete (globalThis as { claude?: unknown }).claude;
    vi.useRealTimers();
  });

  it('changes nothing in a browser', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    await import('../src/ui/main');
    expect(document.getElementById('installapp')).toBeNull();
  });
});

describe('G93: Skills say when they can help right now', () => {
  const skill = (id: string) => ({ id, flipped: false, usedThisTurn: false });

  /** The tutorial's fight, walked to the step whose title is given, with the hero's Skills set. */
  async function fightAt(title: string, skills: string[]) {
    const { applyAction, legalActions } = await import('../src/engine');
    const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
    let s = tutorialGame();
    for (const step of TUTORIAL) {
      if (step.title === title) break;
      if (!step.want) continue;
      const a = legalActions(s).find((x) => step.want!(x, s))!;
      s = structuredClone(applyAction(s, a).state);
      step.after?.(s);
    }
    s.players[0].skills = skills.map(skill) as never;
    return s;
  }

  it('names Skills by what would help: Attack in the Attack phase, Block in the Block phase, Move on the map', async () => {
    const { legalActions } = await import('../src/engine');
    const { readySkills } = await import('../src/ui/readyskills');
    const all = ['arythea-hot-swordsmanship', 'tovak-shield-mastery', 'tovak-double-time'];
    const names = (s: Awaited<ReturnType<typeof fightAt>>) => readySkills(s, s.players[0], legalActions(s)).map((r) => r.name);
    expect(names(await fightAt('Attack', all))).toEqual(['Hot Swordsmanship']);
    expect(names(await fightAt('Block', all))).toEqual(['Shield Mastery']);
    expect(names(await fightAt('Move', all))).toContain('Double Time');
    expect(names(await fightAt('Move', all))).not.toContain('Hot Swordsmanship');
  });

  it('in a fight, offers Hot Swordsmanship in the Attack phase without opening the Skills, and the end button notes it', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="app"></div>';
    localStorage.clear();
    const s = await fightAt('Attack', ['arythea-hot-swordsmanship']);
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    // On the combat screen the Skills that can help stand above the first enemy (Sam, 2026-12-08).
    // (The lesson's fight has two enemies: with one of them passed over, the other's button is the one that ends the phase.)
    document.querySelector<HTMLElement>('[data-skip]')!.click();
    const chip = document.querySelector<HTMLElement>('.combatscreen .cstopleft .skillready')!;
    expect(chip.textContent).toMatch(/Hot Swordsmanship: Attack 2 or Fire Attack 2.*Use now/);
    expect(document.querySelector('.handtabs [data-handtab="skills"] .usedot.ready')).not.toBeNull();
    expect([...document.querySelectorAll('[data-act] .skillnote')].map((n) => n.textContent)).toContain('Hot Swordsmanship not used this phase');
    // Two ways to use it: the chip opens them in the Skills.
    chip.click();
    expect(document.querySelector('.handtabs [data-handtab="skills"]')!.classList.contains('on')).toBe(true);
    expect(document.querySelector('.tray .choices')).not.toBeNull();
    // "Not now" quiets the chips and the note for the rest of the phase.
    document.querySelector<HTMLElement>('[data-readyquiet]')?.click();
    document.querySelector<HTMLElement>('.handtabs [data-handtab="hand"]')!.click();
    expect(document.querySelector('.skillready')).toBeNull();
    expect(document.querySelector('[data-act] .skillnote')).toBeNull();
    vi.useRealTimers();
  });
});

describe('G97: a selected space glows at its edges', () => {
  it('in the painted set: a thin bright core with a soft gold light, pulsing unless motion is reduced', () => {
    const rule = css.slice(css.indexOf('body[data-theme="midjourney"] polygon.hex.sel {'));
    expect(rule).toMatch(/^body\[data-theme="midjourney"\] polygon\.hex\.sel \{ stroke: #fff2c4; stroke-width: 1\.6;/);
    expect(rule).toMatch(/drop-shadow\(0 0 5px #ffc84a\)/);
    expect(css).toContain('@media (prefers-reduced-motion: reduce) { body[data-theme="midjourney"] polygon.hex.sel { animation: none; } }');
  });
});

describe('G96: every icon in the Ruins rewards box explains itself on pointing', () => {
  it('gives the guards\' token backs, the rewards and the altar their help, and highlights the words', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const { ruinBox } = await import('../src/ui/main');
    const guarded = ruinBox({ q: 0, r: 0, terrain: 'plains', site: 'ruins', ruin: { token: 'grey-white', revealed: true } } as never, false);
    const tips = guarded.match(/class="rbicon" data-tip="/g) ?? [];
    expect(tips.length).toBe(4);
    expect(guarded).toMatch(/data-kw="greyToken"/);
    expect(guarded).toMatch(/data-kw="artifact"/);
    expect(guarded).toMatch(/data-kw="spell"/);
    const altar = ruinBox({ q: 0, r: 0, terrain: 'plains', site: 'ruins', ruin: { token: 'altar-blue', revealed: true } } as never, false);
    expect((altar.match(/class="rbicon" data-tip="/g) ?? []).length).toBe(2);
    const down = ruinBox({ q: 0, r: 0, terrain: 'plains', site: 'ruins', ruin: { token: 'altar-blue', revealed: false } } as never, false);
    expect((down.match(/class="rbicon" data-tip="/g) ?? []).length).toBe(1);
  });

  it('every hero portrait explains itself where nothing round it does', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    const { heroPortrait } = await import('../src/ui/figures');
    expect(heroPortrait('Goldyx', '#2f9f4a', 30)).toContain('data-herotip="Goldyx"');
    expect(readFileSync('src/ui/tooltip.ts', 'utf8')).toContain("target?.closest(ANCHOR) ?? target?.closest('[data-herotip]')");
  });
});
