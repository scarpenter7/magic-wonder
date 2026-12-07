// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const move = (el: Element, x = 10, y = 10) => el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: x, clientY: y }));
const shown = (): boolean => { const t = document.getElementById('tip'); return !!t && t.style.display !== 'none'; };

describe('a tip on the final score goes when the pointer moves away (Sam, 2026-12-06)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetModules();
    document.body.innerHTML = '';
  });

  it('stays while the heading is pointed at, and is gone a moment after the pointer leaves it', async () => {
    const { installTips, tip } = await import('../src/ui/tooltip');
    installTips();
    document.body.innerHTML = `<div class="setup victory"><table><thead><tr><th id="a" ${tip('<b>Knowledge</b>')}>Knowledge</th><th id="b" ${tip('<b>Loot</b>')}>Loot</th></tr></thead></table><p id="away">elsewhere</p></div>`;
    const a = document.getElementById('a')!;
    move(a);
    expect(shown()).toBe(true);
    vi.advanceTimersByTime(2000);
    move(a, 11, 10);
    expect(shown()).toBe(true);
    // Away from the heading and from the tip: gone after the moment of grace, not at once.
    move(document.getElementById('away')!, 300, 300);
    expect(shown()).toBe(true);
    vi.advanceTimersByTime(400);
    expect(shown()).toBe(false);
    // Coming back before the moment is up keeps it; another heading shows its own.
    move(a);
    move(document.getElementById('away')!, 300, 300);
    vi.advanceTimersByTime(100);
    move(a);
    vi.advanceTimersByTime(600);
    expect(shown()).toBe(true);
    move(document.getElementById('b')!, 12, 10);
    vi.advanceTimersByTime(600);
    expect(document.getElementById('tip')!.textContent).toBe('Loot');
    move(document.getElementById('away')!, 300, 300);
    vi.advanceTimersByTime(400);
    expect(shown()).toBe(false);
  });

  it('in the game a tip still stays where it is until something else is pointed at or clicked', async () => {
    const { installTips, tip } = await import('../src/ui/tooltip');
    installTips();
    document.body.innerHTML = `<div class="layout"><span id="a" ${tip('<b>Move</b>')}>Move</span><p id="away">elsewhere</p></div>`;
    move(document.getElementById('a')!);
    expect(shown()).toBe(true);
    move(document.getElementById('away')!, 300, 300);
    vi.advanceTimersByTime(2000);
    expect(shown()).toBe(true);
    document.getElementById('away')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 300, clientY: 300 }));
    expect(shown()).toBe(false);
  });
});
