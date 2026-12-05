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
