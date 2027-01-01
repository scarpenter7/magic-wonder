// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

// Sam, 2027-01-01: "I want a custom victory screen for every individual hero instead of one generic one for everyone."

/** Pictures the page asked for; a test says when each arrives. */
let images: { src: string; onload?: () => void; onerror?: () => void }[] = [];
class FakeImage { src = ''; onload?: () => void; onerror?: () => void; constructor() { images.push(this); } }
const asked = () => images.map((i) => i.src.replace(/^.*\/victory\//, '')).filter(Boolean);
const arrive = (hero: string) => images.filter((i) => i.src.includes(`/${hero}.webp`)).forEach((i) => i.onload?.());
const behind = () => document.body.style.getPropertyValue('--victory-hero');
const marked = () => document.body.classList.contains('herowin');
const ALL = Object.fromEntries(['Arythea', 'Tovak', 'Goldyx', 'Norowas', 'Wolfhawk', 'Krang', 'Braevalar'].map((h) => [h, `victory/${h}.webp?v=1`]));

beforeEach(() => {
  images = [];
  document.body.innerHTML = '<div id="app"></div>';
  document.body.className = '';
  document.body.removeAttribute('style');
  localStorage.clear();
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal('MW_VICTORY', ALL);
});
afterEach(() => vi.unstubAllGlobals());

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
/** Play the last turn of a game, where Goldyx (seat 0) is `lead` Fame ahead of Tovak. */
async function end(lead: number, controllers: ('human' | 'ai')[] = ['human', 'human'], atEnd?: () => void): Promise<void> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: controllers[0] }, { name: 'Ann', hero: 'Tovak', controller: controllers[1] }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s: GameState = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  s.finalTurns = 1;
  s.players[pid].cardsUsed = 1;
  // Too little Fame for a level, which would have to be settled first.
  s.players[0].fame = Math.max(0, lead);
  s.players[1].fame = Math.max(0, -lead);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  atEnd?.();
  for (let i = 0; i < 4 && !document.querySelector('.setup.victory'); i++) {
    const go = [...document.querySelectorAll('button')].find((b) => /^(Finish actions|End (your last )?turn)/.test(b.textContent!.trim()));
    if (!go) throw new Error(`no End turn among: ${[...document.querySelectorAll('button')].map((b) => b.textContent!.trim().slice(0, 30)).join(' | ')}`);
    click(go);
    await vi.advanceTimersByTimeAsync(3000);
  }
  expect(document.querySelector('.setup.victory')).not.toBeNull();
}

describe("Each hero's own victory picture", () => {
  it('is fetched for the heroes in play when the end is near, and stands behind the winner', async () => {
    await end(2, undefined, () => {
      expect(asked()).toEqual(['Goldyx.webp?v=1', 'Tovak.webp?v=1']);
      expect(marked()).toBe(false);
      arrive('Goldyx'); arrive('Tovak');
    });
    expect(marked()).toBe(true);
    expect(behind()).toMatch(/^url\("http.*\/victory\/Goldyx\.webp\?v=1"\)$/);
    // Nothing is asked for twice, and no hero who did not play.
    expect(asked()).toEqual(['Goldyx.webp?v=1', 'Tovak.webp?v=1']);
  });

  it('is the other hero\'s when they win', async () => {
    await end(-2, undefined, () => { arrive('Goldyx'); arrive('Tovak'); });
    expect(behind()).toContain('/Tovak.webp');
  });

  it('takes its place when it arrives late; until then the usual picture is there', async () => {
    await end(2);
    expect(marked()).toBe(false);
    expect(behind()).toBe('');
    arrive('Tovak');
    expect(marked()).toBe(false);
    arrive('Goldyx');
    expect(marked()).toBe(true);
    expect(behind()).toContain('/Goldyx.webp');
  });

  it('is not shown on a tie', async () => {
    await end(0, undefined, () => { arrive('Goldyx'); arrive('Tovak'); });
    const totals = [...document.querySelectorAll('.scoretable td.total')].map((x) => x.textContent);
    expect(totals[0]).toBe(totals[1]);
    expect(marked()).toBe(false);
  });
});

describe('Showing and hiding it', () => {
  it('goes away when no hero of this screen won, and is asked for again after it failed', async () => {
    const { showVictory } = await import('../src/ui/victory');
    const laid = vi.fn();
    showVictory('Krang', laid);
    images[0].onerror!();
    showVictory('Krang', laid);
    expect(images).toHaveLength(2);
    images[1].onload!();
    expect(marked()).toBe(true);
    expect(laid).toHaveBeenCalledTimes(1);
    showVictory(null);
    expect(marked()).toBe(false);
    expect(behind()).toBe('');
  });

  it('asks for nothing when a hero has no picture, or the page carries none', async () => {
    vi.stubGlobal('MW_VICTORY', { Tovak: 'data:image/webp;base64,AAAA' });
    const { showVictory } = await import('../src/ui/victory');
    showVictory('Krang');
    expect(images).toHaveLength(0);
    showVictory('Tovak');
    images[0].onload!();
    expect(behind()).toBe('url("data:image/webp;base64,AAAA")');
    vi.unstubAllGlobals();
    showVictory('Tovak');
    expect(marked()).toBe(false);
  });

  it('leaves the portrait off and the Defeat screen alone', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toMatch(/herowin \.endscene\.won \.esfig \{ display: none; \}/);
    expect(css).toMatch(/herowin \.setup\.victory:not\(\.defeat\) > \.vport \{ display: none; \}/);
    for (const line of css.split('\n').filter((l) => l.startsWith('body.screens.herowin'))) expect(line).toMatch(/\.endscene\.won|\.setup\.victory:not\(\.defeat\)/);
  });
});
