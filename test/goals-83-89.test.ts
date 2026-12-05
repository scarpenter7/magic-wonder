// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const css = readFileSync('src/ui/style-shared.css', 'utf8');

describe('G87: the hand panel can be resized on its Skills and Units too', () => {
  it('scales the Skills and Units with the panel, as the hand, and gives them the hand\'s height', () => {
    expect(css).toContain('.tray .hand, .tray .tabcards { zoom: calc(var(--hand-scale, 1) * var(--ts) * var(--hand-fit, 1)); }');
    expect(css).toContain('.tray .hand, .tray .tabcards { zoom: var(--hand-scale, 1); }');
    expect(css).toContain('.tray .tabcards { height: var(--hand-h, auto); }');
    // Not zoomed twice by the text size rule.
    expect(css).toContain('.tray > :not(.hand):not(.tabcards)');
    const resize = readFileSync('src/ui/resize.ts', 'utf8');
    expect(resize.match(/'\.tray \.hand, \.tray \.tabcards'/g)?.length).toBe(2);
    expect(resize).toContain("setProperty('--hand-h'");
  });
});
