// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** What the page would measure, by selector; everything else has no size, as always here. */
let sizes: Record<string, { left?: number; top: number; bottom: number; width?: number }> = {};
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const title = () => document.querySelector('.coach h3')?.textContent;

describe('the tutorial keeps what to do in sight in any window (Sam, 2026-12-28)', () => {
  const width = window.innerWidth;
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
    sizes = {};
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const s = Object.entries(sizes).find(([sel]) => this.matches(sel))?.[1];
      const r = s ? { left: s.left ?? 0, top: s.top, width: s.width ?? 200, height: s.bottom - s.top } : { left: 0, top: 0, width: 0, height: 0 };
      return { ...r, x: r.left, y: r.top, right: r.left + r.width, bottom: r.top + r.height, toJSON: () => r } as DOMRect;
    });
  });
  afterEach(() => { vi.restoreAllMocks(); window.innerWidth = width; });

  async function fightAt(step: string): Promise<void> {
    await import('../src/ui/main');
    click(document.getElementById('tutorial'));
    for (let i = 0; i < 60 && title() !== step; i++) click(document.querySelector('.spot:not(.look)'));
    expect(title()).toBe(step);
  }

  it('moves the coach out of a fight that the hand leaves no room for, and back once there is room', async () => {
    await fightAt('The enemy strikes');
    expect(document.querySelector('.combatscreen > .coach')).not.toBeNull();
    // Large text in a low window: the hand begins above the coach's last line.
    sizes = { '.mapwrap': { top: 150, bottom: 460 }, '.tray': { top: 270, bottom: 700 }, '.coach .bar': { top: 400, bottom: 430 }, '.side': { left: 730, top: 10, bottom: 700, width: 540 } };
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(200);
    const coach = document.querySelector<HTMLElement>('.coach')!;
    expect(coach.parentElement).toBe(document.getElementById('app'));
    expect([coach.style.left, coach.style.width]).toEqual(['730px', '540px']);
    expect(coach.querySelector('.todo')!.textContent).toContain('Click the lower half of Determination');
    expect(document.querySelectorAll('.coach').length).toBe(1);
    sizes = {};
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(200);
    expect(document.querySelector('.combatscreen.withcoach > .coach')).not.toBeNull();
  });

  it('in a narrow window, brings what is lit into view and keeps the line at the top while the coach is scrolled away', async () => {
    window.innerWidth = 800;
    const seen: Element[] = [];
    Element.prototype.scrollIntoView = function (this: Element) { seen.push(this); };
    await fightAt('Ranged phase');
    // The card to click is below the window's foot, and once it is brought up the coach is above its top.
    sizes = { '.hand .zone.strong': { top: 1200, bottom: 1290 }, '.coach .todo': { top: -300, bottom: -260 }, '.mapwrap': { top: -400, bottom: 40 } };
    click(document.querySelector('.spot:not(.look)'));
    expect(title()).toBe('The enemy strikes');
    expect(seen).toEqual([document.querySelector('.spot:not(.look)')]);
    expect(document.querySelector('.todopin')!.textContent).toContain('Click the lower half of Determination');
    // Scrolled back up, the coach itself is enough.
    sizes = {};
    window.dispatchEvent(new Event('scroll'));
    expect(document.querySelector('.todopin')).toBeNull();
  });
});
