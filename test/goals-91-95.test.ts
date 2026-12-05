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
