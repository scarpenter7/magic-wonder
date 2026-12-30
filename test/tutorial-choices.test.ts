// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState } from '../src/engine';
import { answers, go, option } from './panel';

const all = (at: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(at)];
const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
const words = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

/** Everything on the screen that a player can click to play: each button, card half, Sideways tab, Unit, Skill and space. */
function choices(): string[] {
  const off = (el: HTMLElement) => ((el as HTMLButtonElement).disabled ? ' (off)' : '');
  return [
    ...all('.turnbox button:not(#undo), .combatscreen .cstop button:not(#undo), .rewardpop button:not([data-rewardundo]), .choices button, .paypop button').map((b) => `button: ${words(b)}${off(b)}`),
    ...all('.combatscreen .cerow').flatMap((row) => [...row.querySelectorAll<HTMLElement>('button')].map((b) => `row ${row.dataset.key ?? ''}: ${words(b)}${off(b)}`)),
    ...all('.hand .card').flatMap((c, i) => [...c.querySelectorAll('.zone:not(.none), .sidetab')].map((z) => `card ${i} ${c.dataset.cardid}: ${z.className.replace(/ ?(spot|look|helps)/g, '')} ${z.classList.contains('sidetab') ? words(z) : ''}`)),
    ...all('.tabcards [data-tabuse], .tabcards [data-act]').map((u) => `tab: ${words(u)}`),
    ...all('.handtabs button').map((b) => `tabs: ${words(b).replace(/New$/, '')}`),
    ...all('#map [data-move], #map [data-walk], #map [data-explore], #map [data-challenge]').map((h) => `map: ${h.tagName} ${h.dataset.hex} ${['move', 'walk', 'explore', 'challenge'].filter((k) => h.dataset[k] !== undefined).join(' ')}`),
    ...all('#undo').map(() => 'undo'),
  ].sort();
}

describe('the tutorial shows what the real game shows (Sam, 2026-12-28)', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    localStorage.clear();
    // (The lesson warns of what cannot be undone, as any game does, and the coach points at the answer.)
    localStorage.removeItem('mw-lockwarn');
    sessionStorage.clear();
  });

  it('offers at every step each choice an ordinary game offers there, lights the lesson\'s, and answers the others without playing them', async () => {
    const { TUTORIAL } = await import('../src/ui/tutorial');
    vi.resetModules();
    const lesson = await import('../src/ui/main');
    lesson.startTutorial();
    const warned: string[] = [];
    const steps: { title: string; state: GameState; tab: string; summary: boolean; shown: string[] }[] = [];
    const at = () => Number(document.querySelector('.coach .n')!.textContent!.match(/(\d+) of/)![1]) - 1;
    const lit = () => all('.spot:not(.look)');
    for (let guard = 0; guard < 160 && document.querySelector('.coach'); guard++) {
      const i = at();
      const step = TUTORIAL[i];
      const state = JSON.parse(sessionStorage.getItem('mw-lesson')!).state as GameState;
      if (steps.length === i) {
        steps.push({ title: step.title, state, tab: document.querySelector<HTMLElement>('.handtabs .htab.on')!.dataset.handtab!, summary: !!document.querySelector('.fightpop'), shown: choices() });
        // Any other choice can be clicked: the coach says it is one, nothing is played, and the lesson stays where it is.
        const other = all('.turnbox [data-act], .combatscreen [data-act], .combatscreen [data-skip], #map [data-challenge], #map [data-explore], .hand button.sidetab[data-act]')
          .filter((b) => !lit().includes(b) && !(b.closest('.lvlup')) && !lit().some((x) => (x as HTMLElement).dataset.act === b.dataset.act && b.dataset.act !== undefined));
        for (const b of other) {
          if (!b.isConnected) continue;
          b.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          // (A monster on the map asks first, as in any game.)
          const ask = document.querySelector<HTMLElement>('[data-dare-go]');
          if (ask && !lit().includes(ask)) ask.click();
          document.querySelector<HTMLElement>('[data-dare-no]')?.click();
          // (So does an unexplored tile: its pop-up offers Explore, which here is one of the other choices.)
          const lay = document.querySelector<HTMLElement>('[data-explore-go]:not([disabled])');
          if (lay && !lit().includes(lay)) { lay.click(); expect(document.querySelector('.coach .stray'), step.title).not.toBeNull(); }
          document.querySelector<HTMLElement>('[data-explore-no]')?.click();
          expect(at(), `${step.title}: ${words(b)}`).toBe(i);
          expect(JSON.parse(sessionStorage.getItem('mw-lesson')!).state, `${step.title}: ${words(b)}`).toEqual(state);
          if (b.isConnected) expect(document.querySelector('.coach .stray'), `${step.title}: ${words(b)}`).not.toBeNull();
        }
        // What the coach says to click is what is written there.
        const said = document.querySelector('.coach .todo b')?.textContent ?? '';
        const name = /half of|lit space/.test(said) ? undefined : said.replace(/^You could.*?with:/, '').match(/^Click (?:the )?([^,.]+)/)?.[1];
        if (name) expect(words(lit()[0]), step.title).toContain(name);
      }
      const go = lit()[0];
      if (document.querySelector('[data-lockwarn]')) { warned.push(step.title); expect(go).toBe(document.querySelector('[data-lockgo]')); }
      click(go?.matches('.lvlup') ? document.querySelector('.skillpick, .rewardpick') : go);
    }
    expect(steps.length).toBe(TUTORIAL.length);
    expect(warned).toEqual(['Claim the Level', 'The den']);

    // The same states, each opened as a game of the player's own.
    const wrong: Record<string, unknown> = {};
    for (const { title, state, tab, summary, shown } of steps) {
      vi.resetModules();
      document.body.innerHTML = '<div id="app"></div>';
      sessionStorage.clear();
      localStorage.setItem('mw-save', JSON.stringify({ v: 1, state, log: [], ai: { playouts: 20, maxMs: 100 } }));
      await import('../src/ui/main');
      expect(document.querySelector('.turnbox, .combatscreen'), title).not.toBeNull();
      expect(document.querySelector('.coach'), title).toBeNull();
      // (As the learner has it: the fight's summary read, the same tab open.)
      if (!summary && document.querySelector('.fightpop')) click(document.querySelector('[data-fightok]'));
      if (tab !== 'hand') click(document.querySelector(`.handtabs [data-handtab="${tab}"]`));
      const real = choices();
      if (JSON.stringify(real) !== JSON.stringify(shown)) wrong[title] = { hidden: real.filter((x) => !shown.includes(x)), added: shown.filter((x) => !real.includes(x)), n: [real.length, shown.length] };
      expect(real.length, title).toBeGreaterThan(0);
    }
    expect(wrong).toEqual({});
  }, 240000);

  it('takes a step back with Undo, and keeps what is folded away in the lesson out of the player\'s own games', async () => {
    vi.resetModules();
    const lesson = await import('../src/ui/main');
    lesson.startTutorial();
    const title = () => document.querySelector('.coach h3')!.textContent;
    const todo = () => document.querySelector('.coach .todo b')?.textContent;
    const next = () => click(document.querySelector('.spot:not(.look)'));
    const until = (name: string) => { for (let i = 0; i < 90 && title() !== name; i++) { const go = document.querySelector('.spot:not(.look)'); click(go?.matches('.lvlup') ? document.querySelector('.skillpick, .rewardpick') : go); } expect(title()).toBe(name); };
    until('Move');
    // The hand folds away as in any game, and the coach shows the way back.
    click(document.querySelector('[data-handfold]'));
    expect(document.querySelector('.tray.shut')).not.toBeNull();
    expect(todo()).toMatch(/Click Open/);
    expect(document.querySelector('.spot:not(.look)')!.textContent).toContain('Open');
    expect(localStorage.getItem('mw-folded') ?? '[]').toBe('[]');
    next();
    expect(todo()).toBe('Click the upper half of March.');
    until('Mana');
    // The way to pay for another card can be looked at; the light stays on the lesson's own.
    click(document.querySelector('.hand .card[data-cardid="stamina"] .zone.strong'));
    expect(document.querySelector('.paypop')).not.toBeNull();
    expect(todo()).toBe('Click the lower half of Promise.');
    // Undo takes back the walk, out of the log too, and the lesson goes back to it.
    const log = () => document.querySelector('.log')!.innerHTML.split('<br>');
    const walked = log();
    click(document.getElementById('undo'));
    expect(title()).toBe('Walk');
    expect(log().length).toBeLessThan(walked.length);
    until('Mana');
    expect(log()).toEqual(walked);
    // The end of the actions goes first, then the step before it.
    until('Fresh cards');
    click(document.getElementById('undo'));
    expect(title()).toBe('End the turn');
    click(document.getElementById('undo'));
    expect(title()).toBe('Recruit');
    // Whoever takes the blow was being asked: blocking it instead puts the question away.
    until('The enemy strikes');
    click(document.querySelector('.cerow [data-accept]:not([data-tohand])'));
    expect(document.querySelector('.takechoice')).not.toBeNull();
    until('Defend');
    expect(document.querySelector('.takechoice')).toBeNull();
    next();
    expect(title()).toBe('Strike back');
    // One click defended and ended the phase; one Undo takes both back, and both their lines.
    const defended = log();
    click(document.getElementById('undo'));
    expect(title()).toBe('Defend');
    expect(log()).toEqual(defended.slice(2));
    next();
    expect(log()).toEqual(defended);
    click(document.getElementById('undo'));
    expect(document.querySelector('.combatscreen .phase.on')!.textContent).toBe('Block');
    until('Who takes it?');
    next();
    expect(title()).toBe('Wounds');
    click(document.getElementById('undo'));
    expect(title()).toBe('Who takes it?');
    expect(document.querySelectorAll('.hand .card[data-cardid="wound"]').length).toBe(0);
    until('Heal');
    next();
    expect(todo()).toBe('Now choose what it does: click Heal 1.');
    expect(answers()).toEqual(['Heal 1', 'Draw 1']);
    click(option('Draw 1'));
    go();
    expect(title()).toBe('Heal');
    expect(document.querySelector('.coach .stray')).not.toBeNull();
    until('Handy things');
  }, 120000);
});
