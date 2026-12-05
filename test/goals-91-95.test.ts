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
