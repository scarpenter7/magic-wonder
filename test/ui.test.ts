// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('UI', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
  });

  it('plays a short game against an AI hero through the screen without errors', async () => {
    const ui = await import('../src/ui/main');
    expect(document.querySelector('#start')).not.toBeNull();
    ui.startGame([
      { name: 'Sam', hero: 'Tovak', controller: 'human' },
      { name: 'Bot', hero: 'Arythea', controller: 'ai' },
    ], 21, 2);
    let seed = 1;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    let clicks = 0;
    for (let step = 0; step < 3000 && !document.querySelector('#again'); step++) {
      const buttons = [...document.querySelectorAll<HTMLElement>('[data-act], [data-move], [data-explore]')];
      const cards = [...document.querySelectorAll<HTMLElement>('.card:not(.dead)')];
      const targets = [...buttons, ...(buttons.length < 3 ? cards : [])];
      if (targets.length) {
        targets[rand(targets.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        clicks++;
      } else if (cards.length) cards[rand(cards.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      else vi.advanceTimersByTime(400);
    }
    expect(clicks).toBeGreaterThan(20);
    expect(document.querySelector('#again')).not.toBeNull();
    expect(document.querySelector('table')!.textContent).toContain('Sam');
  }, 120000);

  it('covers the screen between two human players', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([
      { name: 'Ann', hero: 'Goldyx', controller: 'human' },
      { name: 'Ben', hero: 'Norowas', controller: 'human' },
    ], 5, 2);
    expect(document.querySelector('.cover')).not.toBeNull();
    expect(document.querySelector('.hand')).toBeNull();
    document.getElementById('ready')!.click();
    expect(document.querySelector('.cover')).toBeNull();
    expect(document.querySelectorAll('[data-act]').length).toBe(6); // the six tactics
  });
});
