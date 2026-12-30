// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GLOSSARY } from '../src/ui/glossary';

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
      const buttons = [...document.querySelectorAll<HTMLElement>('[data-act], [data-move], [data-explore], [data-explore-go]:not([disabled]), [data-accept]')];
      // With little else to do: half a card, its Sideways tab, or a step of a choice that is under way.
      const cards = [...document.querySelectorAll<HTMLElement>('.hand .zone:not(.none), .hand [data-side], button.branch[data-pick]')];
      const targets = [...buttons, ...(buttons.length < 3 ? cards : [])];
      if (targets.length) {
        targets[rand(targets.length)].dispatchEvent(new MouseEvent('click', { bubbles: true }));
        clicks++;
      } else vi.advanceTimersByTime(400);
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

  it('explains whatever the pointer rests on', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([
      { name: 'Sam', hero: 'Krang', controller: 'human' },
      { name: 'Bot', hero: 'Wolfhawk', controller: 'ai' },
    ], 9, 2);
    // Get past the tactics so that it is Sam's turn with cards in hand.
    for (let i = 0; i < 40 && !document.querySelector('.hand .card:not(.dead)'); i++) {
      const tactic = [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => b.textContent!.startsWith('Tactic'));
      if (tactic) tactic.click();
      else vi.advanceTimersByTime(400);
    }
    const point = (el: Element) => el.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    const tipText = () => document.getElementById('tip')!.textContent!;
    // A map space says what terrain it is and what entering costs.
    // The start tile and the two tiles revealed beside it: 21 spaces, each with something to say.
    const hexes = [...document.querySelectorAll('polygon.hex')];
    expect(hexes.length).toBe(21);
    expect(hexes.every((h) => h.hasAttribute('data-tip'))).toBe(true);
    const said = hexes.map((h) => { point(h); return tipText(); });
    expect(document.getElementById('tip')!.style.display).toBe('flex');
    expect(said.every((t) => /Entering costs \d Move|Cannot be entered/.test(t))).toBe(true);
    expect(said.filter((t) => t.startsWith('Magic portal')).length).toBe(1);
    expect(said.filter((t) => /^(Plains|Forest|Hills|Lake|Swamp|Wasteland|Desert|Mountain)/.test(t)).length).toBeGreaterThan(8);
    // A hero's piece names the player; a status chip defines its term.
    point(document.querySelector('.mapwrap .turnring')!);
    expect(tipText()).toContain('Sam');
    // The Reputation chip explains itself with the hero's own place on the track (G53).
    point(document.querySelector('.player .chip.repchip')!);
    expect(tipText()).toContain('Reputation');
    expect(tipText()).toContain('locals');
    expect(document.querySelector('#tip .reptrack .here')).not.toBeNull();
    // A card in hand is never shown again larger (G22): it lifts, and each half explains itself in full, with the
    // whole sentence that the small card shortens.
    const { CARDS } = await import('../src/engine');
    const { effectText } = await import('../src/ui/text');
    for (const card of [...document.querySelectorAll<HTMLElement>('.hand .card')]) {
      expect(card.hasAttribute('data-peek')).toBe(false);
      const id = card.dataset.cardid!;
      for (const half of ['basic', 'strong'] as const) {
        const zone = card.querySelector(`.zone.${half}`);
        if (!zone) continue;
        point(zone);
        expect(document.querySelector('#tippeek .face, #tip .face')).toBeNull();
        expect(tipText()).toContain(document.createRange().createContextualFragment(effectText(CARDS[id][half], false)).textContent!);
      }
    }
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }));
    // A tip's terms are defined only when pointed at, each in a tip of its own.
    point(document.querySelector('.chip[data-kw="armor"]')!);
    expect(document.querySelectorAll('#tip .tipbox.term').length).toBe(1);
    const term = document.querySelector('#tip .kw')!;
    point(term);
    expect(document.getElementById('tip')!.classList.contains('held')).toBe(true);
    expect(document.getElementById('tip1')!.style.display).toBe('flex');
    expect(document.querySelector('#tip1 .tipbox.term b')!.textContent).toBe(GLOSSARY[term.getAttribute('data-kw')!].name);
    expect(term.classList.contains('tip-src')).toBe(true);
    // Both stay up whatever the pointer passes over next, and a click elsewhere puts them away.
    point(document.querySelector('.offers .ucard')!);
    point(document.querySelector('.hand .card')!);
    expect(document.querySelector('#tippeek .face.big')).toBeNull();
    point(document.body);
    expect(document.getElementById('tip')!.style.display).toBe('flex');
    expect(document.getElementById('tip1')!.style.display).toBe('flex');
    const press = (el: Element) => el.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }));
    press(document.body);
    expect(document.getElementById('tip')!.style.display).toBe('none');
    expect(document.getElementById('tip1')!.style.display).toBe('none');
    // With nothing up, pointing shows at once: an offered Unit shows its abilities.
    point(document.querySelector('.offers .ucard')!);
    expect(tipText()).toContain('Recruited at');
    press(document.body);
    expect(document.getElementById('tip')!.style.display).toBe('none');
    expect(document.getElementById('tip1')!.style.display).toBe('none');
    // With nothing up, pointing shows at once: an offered Unit shows its abilities.
    point(document.querySelector('.offers .ucard')!);
    expect(tipText()).toContain('Recruited at');
    press(document.body);
    expect(document.getElementById('tip')!.style.display).toBe('none');
  });

  it('keeps the turns to replay with the saved game, so Replay still works after a reload', async () => {
    let ui = await import('../src/ui/main');
    ui.startGame([
      { name: 'Ann', hero: 'Tovak', controller: 'ai' },
      { name: 'Bot', hero: 'Arythea', controller: 'ai' },
    ], 4, 2, 20);
    const replayOf = (id: number) => document.querySelector<HTMLButtonElement>(`[data-replay="${id}"]`);
    for (let i = 0; i < 400 && (!replayOf(0) || replayOf(0)!.disabled || replayOf(1)!.disabled); i++) vi.advanceTimersByTime(400);
    expect(replayOf(0)!.disabled).toBe(false);
    expect(replayOf(1)!.disabled).toBe(false);
    const kept = JSON.parse(localStorage.getItem('mw-save')!);
    expect(kept.turns.length).toBeGreaterThanOrEqual(2);
    // A reload: the page starts again and puts the kept game back.
    vi.clearAllTimers();
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    ui = await import('../src/ui/main');
    document.getElementById('continue')?.click();
    expect(replayOf(0)!.disabled).toBe(false);
    expect(replayOf(1)!.disabled).toBe(false);
    replayOf(1)!.click();
    const total = Number(document.querySelector('.replaybar')!.textContent!.match(/of (\d+)/)![1]);
    expect(total).toBe(kept.turns.find((t: { pid: number; open?: boolean }) => t.pid === 1 && !t.open).steps.length);
    vi.advanceTimersByTime(total * 1200 + 2000);
    expect(document.querySelector('.replaybar')!.textContent).toContain(`Step ${total} of ${total}`);
    void ui;
  });

  it('replays a hero\'s last turn step by step and then returns to the game', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([
      { name: 'Sam', hero: 'Tovak', controller: 'human' },
      { name: 'Bot', hero: 'Arythea', controller: 'ai' },
    ], 4, 2);
    const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('[data-act]')];
    const replayOf = (id: number) => document.querySelector<HTMLButtonElement>(`[data-replay="${id}"]`)!;
    // Nothing to replay until somebody has finished a turn.
    for (let i = 0; i < 40 && !document.querySelector('.hand .card:not(.dead)'); i++) {
      const tactic = buttons().find((b) => b.textContent!.startsWith('Tactic'));
      if (tactic) tactic.click();
      else vi.advanceTimersByTime(400);
    }
    // Take turns until both heroes have one behind them.
    for (let i = 0; i < 400 && (!replayOf(0) || replayOf(0).disabled || replayOf(1).disabled); i++) {
      const mine = buttons();
      const card = document.querySelector<HTMLElement>('.hand .card:not(.dead)');
      const end = mine.find((b) => b.textContent!.startsWith('End turn')) ?? mine.find((b) => !b.closest('.choices'));
      // A turn can only end once a card has been played, so play one if there is no other way on.
      if (end) end.click();
      else if (mine.length) mine[0].click();
      else if (card) { card.querySelector<HTMLElement>('.sidetab')!.click(); document.querySelector<HTMLElement>('.sidemenu button')?.click(); }
      else vi.advanceTimersByTime(400);
    }
    expect(replayOf(0).disabled).toBe(false);
    expect(replayOf(1).disabled).toBe(false);
    const liveLog = document.querySelector('.log')!.textContent;

    replayOf(1).click();
    expect(document.querySelector('.replaybar')!.textContent).toContain('Bot');
    expect(document.querySelector('.replaybar')!.textContent).toMatch(/Step 0 of \d+/);
    // While a replay runs there is nothing to play and nothing else to replay.
    expect(buttons().length).toBe(0);
    expect(document.querySelector('.hand .card:not(.dead)')).toBeNull();
    expect(replayOf(0).disabled).toBe(true);
    const total = Number(document.querySelector('.replaybar')!.textContent!.match(/of (\d+)/)![1]);
    expect(total).toBeGreaterThan(0);
    // It runs by itself to the end and stays on the last step.
    vi.advanceTimersByTime(total * 1200 + 2000);
    expect(document.querySelector('.replaybar')!.textContent).toContain(`Step ${total} of ${total}`);
    expect(document.querySelector('.caption')!.textContent).toContain('Bot');
    // It can be run again one step at a time.
    document.querySelector<HTMLElement>('[data-rp="again"]')!.click();
    document.querySelector<HTMLElement>('[data-rp="next"]')!.click();
    expect(document.querySelector('.replaybar')!.textContent).toContain(`Step 1 of ${total}`);
    vi.advanceTimersByTime(5000);
    expect(document.querySelector('.replaybar')!.textContent).toContain(`Step 1 of ${total}`);
    // Leaving the replay shows the game exactly as it was.
    document.querySelector<HTMLElement>('[data-rp="stop"]')!.click();
    expect(document.querySelector('.replaybar')).toBeNull();
    expect(document.querySelector('.log')!.textContent).toBe(liveLog);
    expect(replayOf(1).disabled).toBe(false);
  });

  it('animates a card played, the In play strip and a walk in both sets (G46)', async () => {
    const asked: Keyframe[][] = [];
    (Element.prototype as any).animate = function (frames: Keyframe[]) { asked.push(frames); return {}; };
    const realRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = () => ({ left: 10, top: 10, right: 110, bottom: 50, width: 100, height: 40, x: 10, y: 10, toJSON: () => ({}) });
    try {
      const ui = await import('../src/ui/main');
      const { setTheme } = await import('../src/ui/theme');
      for (const set of ['drawn', 'midjourney'] as const) {
        setTheme(set);
        ui.startGame([
          { name: 'Sam', hero: 'Tovak', controller: 'human' },
          { name: 'Bot', hero: 'Arythea', controller: 'ai' },
        ], 4, 2);
        // The Midjourney set offers the tactics as pictures.
        for (let i = 0; i < 40 && !document.querySelector('.hand .card:not(.dead) .sidetab'); i++) {
          const tactic = document.querySelector<HTMLElement>('.tacticpick')
            ?? [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => b.textContent!.startsWith('Tactic'));
          if (tactic) tactic.click();
          else vi.advanceTimersByTime(400);
        }
        expect(document.body.dataset.theme, set).toBe(set);
        asked.length = 0;
        document.getElementById('fx')?.replaceChildren();
        // A card played sideways flies out of the hand, held up, and lies sideways in the In play strip.
        for (let i = 0; i < 3; i++) {
          document.querySelector<HTMLElement>('.hand .card:not(.dead) .sidetab')!.click();
          [...document.querySelectorAll<HTMLElement>('.sidemenu button')].find((b) => b.textContent!.includes('Move'))!.click();
        }
        expect(document.querySelector('#fx .flycard.played .face'), set).not.toBeNull();
        expect(document.querySelectorAll('.tablecards .tcard.side').length, set).toBe(3);
        expect(document.querySelector('.tcard .tpos .face'), set).not.toBeNull();
        // The hero bounds to the next space.
        asked.length = 0;
        document.querySelector<SVGElement>('[data-move]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(asked.some((f) => f.length === 8 && String(f[f.length - 1].transform).startsWith('translate(0.0px, 0.0px)')), set).toBe(true);
        expect(document.querySelector('#fx .grain'), set).not.toBeNull();
      }
    } finally {
      delete (Element.prototype as any).animate;
      Element.prototype.getBoundingClientRect = realRect;
      (await import('../src/ui/theme')).setTheme('drawn');
    }
  });

  it('starts with animations off when the computer asks for reduced motion, says so, and lets the player turn them on (G46)', async () => {
    const asked: Keyframe[][] = [];
    (Element.prototype as any).animate = function (frames: Keyframe[]) { asked.push(frames); return {}; };
    const realMatch = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} })) as any;
    localStorage.removeItem('mw-animations');
    try {
      const anim = await import('../src/ui/animate');
      expect(anim.animationsOn()).toBe(false);
      expect(anim.animationsOffBySystem()).toBe(true);
      const ui = await import('../src/ui/main');
      ui.startGame([
        { name: 'Sam', hero: 'Tovak', controller: 'human' },
        { name: 'Bot', hero: 'Arythea', controller: 'ai' },
      ], 4, 2);
      const button = () => document.getElementById('anim')!;
      expect(button().textContent).toBe('Animations: off (system)');
      expect(button().title).toContain('reduce motion');
      expect(document.body.classList.contains('still')).toBe(true);
      // The player's choice wins over the computer's.
      button().click();
      expect(button().textContent).toBe('Animations: on');
      expect(anim.canAnimate()).toBe(true);
      expect(document.body.classList.contains('still')).toBe(false);
      button().click();
      expect(button().textContent).toBe('Animations: off');
    } finally {
      window.matchMedia = realMatch;
      localStorage.removeItem('mw-animations');
      delete (Element.prototype as any).animate;
    }
  });

  it('animates the step from one screen to the next', async () => {
    // jsdom has no animation engine; a stand-in lets the motion code run and shows what it asked for.
    const asked: Keyframe[][] = [];
    (Element.prototype as any).animate = function (frames: Keyframe[]) { asked.push(frames); return {}; };
    // Nor does it lay anything out, so every element is given a place on screen.
    const realRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = () => ({ left: 10, top: 10, right: 110, bottom: 50, width: 100, height: 40, x: 10, y: 10, toJSON: () => ({}) });
    try {
      // The drawn look, whose figure walks on legs (no longer the default, G63).
      const ui = await import('../src/ui/main');
      (await import('../src/ui/theme')).setTheme('drawn');
      ui.startGame([
        { name: 'Sam', hero: 'Tovak', controller: 'human' },
        { name: 'Bot', hero: 'Arythea', controller: 'ai' },
      ], 4, 2);
      for (let i = 0; i < 40 && !document.querySelector('.hand .card:not(.dead)'); i++) {
        const tactic = [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => b.textContent!.startsWith('Tactic') || b.classList.contains('tacticpick'));
        if (tactic) tactic.click();
        else vi.advanceTimersByTime(400);
      }
      asked.length = 0;
      document.getElementById('fx')?.replaceChildren();
      // Playing a card for Move: the card flies out of the hand and the Move counter jumps.
      const move = () => document.querySelector<HTMLElement>('[data-watch$="-move"]')!;
      const before = Number(move().dataset.v);
      document.querySelector<HTMLElement>('.hand .card:not(.dead) .sidetab')!.click();
      [...document.querySelectorAll<HTMLElement>('.sidemenu button')].find((b) => b.textContent!.includes('Move'))!.click();
      expect(Number(move().dataset.v)).toBe(before + 1);
      expect(document.querySelector('#fx .flycard .face')).not.toBeNull();
      expect(document.querySelector('#fx .floater')!.textContent).toBe('+1');
      expect(asked.length).toBeGreaterThan(2);
      // Walking: the piece bounds from where it stood and ends in place (G42).
      for (let i = 0; i < 2; i++) {
        document.querySelector<HTMLElement>('.hand .card:not(.dead) .sidetab')!.click();
        [...document.querySelectorAll<HTMLElement>('.sidemenu button')].find((b) => b.textContent!.includes('Move'))!.click();
      }
      asked.length = 0;
      document.querySelector<SVGElement>('polygon[data-move]')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const walk = asked.find((f) => f.length === 8 && String(f[f.length - 1].transform).startsWith('translate(0.0px, 0.0px)'));
      expect(walk).toBeDefined();
      expect(String(walk![0].transform).startsWith('translate(0.0px, 0.0px)')).toBe(false);
      // The drawn figure's legs swing as it goes, and the ground it pushes off from answers (G42).
      expect(asked.filter((f) => f.length === 5 && String(f[1].transform).startsWith('rotate(')).length).toBeGreaterThanOrEqual(2);
      expect(document.querySelector('#fx .grain')).not.toBeNull();
      // Switched off, nothing moves.
      document.getElementById('anim')!.click();
      expect(document.getElementById('anim')!.textContent).toContain('off');
      asked.length = 0;
      const next = document.querySelector<SVGElement>('polygon[data-move]');
      if (next) next.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(asked.length).toBe(0);
      document.getElementById('anim')!.click();
    } finally {
      delete (Element.prototype as any).animate;
      Element.prototype.getBoundingClientRect = realRect;
    }
  });

  it('changes its visuals at any moment without touching the game', async () => {
    const ui = await import('../src/ui/main');
    const { THEMES, theme, setTheme } = await import('../src/ui/theme');
    // Two looks: the drawn one and the Midjourney set built from the pictures in art/midjourney (the Wesnoth
    // paintings were retired, G13).
    expect(THEMES.map((t) => [t.id, t.layout, t.css])).toEqual([['midjourney', 'flat', 'storybook'], ['drawn', 'pointy', 'classic']]);
    // A choice of the hand-drawn look sticks.
    setTheme('drawn');
    expect(theme().id).toBe('drawn');
    expect(localStorage.getItem('mw-visuals')).toBe('drawn');
    // A player who had chosen the retired Wesnoth set is shown the Midjourney one, without an error.
    setTheme('wesnoth');
    expect(theme().id).toBe('midjourney');
    ui.startGame([
      { name: 'Sam', hero: 'Goldyx', controller: 'human' },
      { name: 'Bot', hero: 'Norowas', controller: 'ai' },
    ], 9, 2);
    for (let i = 0; i < 40 && !document.querySelector('.hand .card:not(.dead)'); i++) {
      // The Midjourney set offers its tactics as pictures.
      const tactic = [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => b.textContent!.startsWith('Tactic') || b.classList.contains('tacticpick'));
      if (tactic) tactic.click();
      else vi.advanceTimersByTime(400);
    }
    // Part-way through a turn: a card has been played.
    document.querySelector<HTMLElement>('.hand .card:not(.dead) .sidetab')!.click();
    [...document.querySelectorAll<HTMLElement>('.sidemenu button')].find((b) => b.textContent!.includes('Move'))!.click();
    const menu = () => document.querySelector<HTMLSelectElement>('select.visuals')!;
    const painted = (sel: string) => document.querySelectorAll(`#app ${sel} use[href^="#a-"]`).length;
    const snapshot = () => ({
      hand: [...document.querySelectorAll('.hand .card .cname')].map((e) => e.textContent),
      move: document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v,
      actions: [...document.querySelectorAll('[data-act]')].map((e) => e.textContent),
      spaces: document.querySelectorAll('polygon.hex').length,
      log: document.querySelector('.log')!.textContent,
    });
    const choose = (id: string) => { menu().value = id; menu().dispatchEvent(new Event('change')); };

    expect(menu().value).toBe('midjourney');
    expect([...menu().options].map((o) => o.textContent)).toEqual(['Visuals: Midjourney (default)', 'Visuals: Hand-drawn (original)']);
    // Sites and mountain peaks are pictures; every other terrain is told by its painted ground.
    expect(painted('.mapwrap')).toBeGreaterThanOrEqual(8);
    expect(document.querySelectorAll('#app .mapwrap [fill^="url(#gp-"]').length).toBeGreaterThanOrEqual(7);
    expect(painted('.hand')).toBeGreaterThan(0);
    expect(document.body.dataset.css).toBe('storybook');
    const game = snapshot();
    const flatSpace = document.querySelector('polygon.hex')!.getAttribute('points');

    choose('drawn');
    expect(theme().id).toBe('drawn');
    expect(menu().value).toBe('drawn');
    expect(document.body.dataset.css).toBe('classic');
    // Nothing painted is left on screen; the drawn terrain and figures are back, on pointy-topped spaces.
    expect(painted('')).toBe(0);
    expect(document.querySelectorAll('.mapwrap use[href^="#t-"]').length).toBe(21);
    expect(document.querySelector('polygon.hex')!.getAttribute('points')).not.toBe(flatSpace);
    expect(document.querySelector('.credits')!.textContent).not.toContain('Wesnoth');
    expect(snapshot()).toEqual(game);

    // Play on in this look, then switch back: the game carries straight on.
    const step = document.querySelector<SVGElement>('polygon[data-move]');
    document.querySelector<HTMLElement>('.hand .card:not(.dead) .sidetab')!.click();
    [...document.querySelectorAll<HTMLElement>('.sidemenu button')].find((b) => b.textContent!.includes('Move'))!.click();
    expect(step).toBeNull();
    const later = snapshot();
    expect(later.move).toBe('2');
    choose('drawn');
    expect(localStorage.getItem('mw-visuals')).toBe('drawn');

    // The Midjourney look lays its own ground across the map: one soft-edged patch for every space, each filled
    // from a picture that repeats in map coordinates, lowest terrain first, and no space cut out on its own.
    choose('midjourney');
    const patches = [...document.querySelectorAll<SVGElement>('#map [data-key^="hex-"] rect[fill^="url(#gp-g-midjourney-"]')];
    expect(patches.length).toBe(later.spaces);
    expect(patches.every((r) => r.parentElement!.getAttribute('mask')!.startsWith('url(#m-soft-'))).toBe(true);
    const terrainOf = (r: SVGElement) => r.getAttribute('fill')!.split('-')[3];
    const order = ['lake', 'swamp', 'plains', 'desert', 'wasteland', 'hills', 'forest', 'mountain'];
    const laid = patches.map((r) => order.indexOf(terrainOf(r)));
    expect(laid).toEqual([...laid].sort((a, b) => a - b));
    // Its sites, and a towering peak on each mountain, are cut-outs standing on that ground; nothing else is pasted on.
    expect(document.querySelectorAll('#map use[href^="#a-t-midjourney-site-"]').length).toBeGreaterThan(0);
    expect([...document.querySelectorAll('#map use[href^="#a-t-midjourney-prop-"]')].every((u) => u.getAttribute('href')!.includes('prop-mountain'))).toBe(true);
    // Beyond the land it paints the sea past the coast, and fog on every space a tile can still be laid.
    expect(document.querySelectorAll('#map rect[fill="url(#gp-g-midjourney-tile-sea)"]').length).toBeGreaterThan(0);
    const fogged = document.querySelectorAll('#map polygon.fog').length * 7;
    expect(fogged).toBeGreaterThan(0);
    expect(document.querySelectorAll('#map rect[fill^="url(#gp-g-midjourney-tile-co"]').length).toBeGreaterThanOrEqual(fogged);
    // Its smaller pictures are in their places: gems on the dice, the sun or moon by the Round, a card back by each offer.
    expect(document.querySelectorAll('.dice use[href^="#a-x-midjourney-mana-"]').length).toBe(document.querySelectorAll('.dice [data-key^="die-"]').length);
    expect(document.querySelector('.topbar .chip.painted use[href^="#a-x-midjourney-time-"]')).not.toBeNull();
    expect(document.querySelectorAll('.offers use[href^="#a-x-midjourney-back-"]').length).toBe(4);
    // And its backdrops and card back are handed to the stylesheet.
    expect(document.body.classList.contains('screens') && document.body.classList.contains('backs')).toBe(true);
    for (const name of ['screen-title', 'screen-map-day', 'screen-map-night', 'screen-combat', 'screen-victory', 'back-deed']) expect(document.body.style.getPropertyValue(`--${name}`)).toMatch(/^url\("data:image/);
    expect(document.querySelector('.credits')!.textContent).toContain('Midjourney');
    expect(document.querySelector('.credits')!.textContent).not.toContain('Wesnoth');
    expect(snapshot()).toEqual(later);
    expect(localStorage.getItem('mw-visuals')).toBe('midjourney');
    choose('drawn');
    expect(document.body.classList.contains('screens')).toBe(false);
    expect(document.body.style.getPropertyValue('--screen-title')).toBe('');
  });

  it('has a tutorial whose every step can be taken, in the rules and on the screen', async () => {
    const { applyAction, legalActions } = await import('../src/engine');
    const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
    // By the rules: each step that asks for an action finds exactly that action legal.
    let s = tutorialGame();
    let first = s;
    for (const step of TUTORIAL) {
      if (!step.want) {
        // Before the lesson skips ahead to its last fight, the first two fights are looked at below.
        if (step.after) { first = s; s = structuredClone(s); step.after(s); }
        continue;
      }
      const action = legalActions(s).find((a) => step.want!(a, s));
      expect(action, step.title).toBeDefined();
      s = structuredClone(applyAction(s, action!).state);
      if (step.then) {
        const second = legalActions(s).find((a) => step.then!(a, s));
        expect(second, step.title).toBeDefined();
        s = structuredClone(applyAction(s, second!).state);
      }
      step.after?.(s);
    }
    const last = s;
    s = first;
    expect([s.players[0].fame, s.players[0].units.map((u) => u.id), s.hexes['2,-1'].enemy, s.hexes['1,-1'].enemy]).toEqual([8, ['peasants'], undefined, undefined]);
    expect(s.players[0].reputation).toBe(3);
    // One Wound was healed after the fight; the other is still there.
    expect([...s.players[0].hand, ...s.players[0].deck, ...s.players[0].discard].filter((id) => id === 'wound').length).toBe(1);
    // The first fight brought the second Level: a Skill, and an Advanced Action that is in hand for the next turn.
    const hero = s.players[0];
    expect([hero.level, hero.skills.length]).toEqual([2, 1]);
    const { CARDS } = await import('../src/engine');
    expect(hero.hand.filter((id) => CARDS[id].type === 'advanced').length).toBe(1);
    // The last turn: 5 physical damage left the hero unhurt and Wounded the Golems once; the den gives two rolls for crystals as the turn ends (rules 8).
    expect(last.fought!.enemies).toEqual([{ enemyId: 'gargoyle', defeated: true, fame: 4, reputation: 0, shield: false, hurt: { wounds: 0, poison: 0, paralyzed: false, units: [{ id: 'guardian-golems', wounds: 1, destroyed: false }] } }]);
    expect([last.fought!.site!.won, last.fought!.site!.rewards]).toEqual([true, ['crystalRoll', 'crystalRoll']]);
    expect(last.players[0].hand).not.toContain('wound');
    // What the last chapter points at is on the prepared map.
    expect([s.hexes['2,-4'].site, s.hexes['1,-2'].site, s.hexes['2,-2'].site, s.hexes['4,-3'].site, s.hexes['4,-2'].enemy]).toEqual(['keep', 'mine', 'glade', 'monastery', 'orc-summoners']);

    // The fights come one new thing at a time (Sam, 2026-12-28): one enemy, then two at once, then one that resists.
    const fights: string[][] = [];
    let walk = tutorialGame();
    for (const step of TUTORIAL) {
      if (step.want) {
        const a = legalActions(walk).find((x) => step.want!(x, walk))!;
        const inFight = !!walk.combat;
        walk = structuredClone(applyAction(walk, a).state);
        if (step.then) walk = structuredClone(applyAction(walk, legalActions(walk).find((x) => step.then!(x, walk))!).state);
        if (walk.combat && !inFight) fights.push(walk.combat.enemies.map((e) => e.enemyId));
      }
      step.after?.(walk);
      // Every step that asks for something says so in one line; what pays for a card is in the line shown at that moment.
      expect(!!step.todo, step.title).toBe(!!step.want || !!step.confirm);
      expect(!!step.pay, step.title).toBe(!!step.card && step.todo!.includes('lower half'));
      if (step.want && step.card) expect(step.todo, step.title).toMatch(/half of /);
    }
    expect(fights).toEqual([['prowlers'], ['prowlers', 'wolf-riders'], ['gargoyle']]);

    // On the screen: follow the coach from the first step to the last, doing only what is lit up.
    document.getElementById('app')!.innerHTML = '';
    const ui = await import('../src/ui/main');
    ui.startTutorial();
    const coach = () => document.querySelector('.coach');
    const click = (el: Element | null | undefined) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true })); };
    // What to click now pulses; what is only talked about has a quiet ring.
    const pulsing = () => [...document.querySelectorAll<HTMLElement>('.spot:not(.look)')];
    const todo = () => coach()!.querySelector('.todo b')?.textContent ?? '';
    const seen: string[] = [];
    const strayed: string[] = [];
    for (let i = 0; i < 200 && coach(); i++) {
      const title = coach()!.querySelector('h3')!.textContent!;
      if (seen[seen.length - 1] !== title) seen.push(title);
      const n = Number(coach()!.querySelector('.n')!.textContent!.match(/(\d+) of/)![1]);
      const step = TUTORIAL[n - 1];
      expect(step.title, title).toBe(title);
      const reads = !step.want && !step.confirm;

      // In a fight the coach is a part of the combat screen, where the learner is looking, never over the side column
      // (Sam, 2026-12-28). Elsewhere it stands on the map, or over a pop-up; never under one of them.
      expect(document.querySelectorAll('.coach').length, title).toBe(1);
      const home = document.querySelector('.combatscreen') ?? (document.querySelector('.rewardpop') ? document.getElementById('app') : document.querySelector('.mapwrap'));
      expect(coach()!.parentElement, title).toBe(home);

      // Straying in the fight: whatever is put out of sight, the line and the light show the way back to the step.
      if (document.querySelector('.combatscreen')) {
        strayed.push(title);
        click(document.querySelector('[data-combathide]'));
        expect(document.querySelector('.combatscreen'), title).toBeNull();
        expect(todo(), title).toContain('Click Combat: show');
        expect(pulsing(), title).toEqual([document.querySelector('.combatshowbar')]);
        click(document.querySelector('[data-combatshow]'));
        const need = step.card ? 'hand' : step.tab === 'units' && !step.button ? 'units' : null;
        if (need) {
          click(document.querySelector(`.handtabs [data-handtab="${need === 'hand' ? 'skills' : 'hand'}"]`));
          expect(todo(), title).toContain(need === 'hand' ? 'Click Hand' : 'Click Units');
          expect(pulsing(), title).toEqual([document.querySelector(`.handtabs [data-handtab="${need}"]`)]);
          click(pulsing()[0]);
        }
      }

      // Every step says what to do now, and lights it up: its own line, or the Next button.
      const lit = pulsing();
      const next = document.querySelector<HTMLElement>('[data-tut="next"]');
      expect(!!next, title).toBe(reads);
      expect(todo(), title).toBe(reads ? '' : step.todo);
      expect(lit.length, title).toBeGreaterThan(0);
      // Whatever a step points at is there to be lit: every part of it.
      for (const part of (step.spot ?? '').split(', ').filter(Boolean)) expect(document.querySelector(part)?.classList.contains('spot'), `${title}: ${part}`).toBe(true);
      // The enemies' rows show every choice they have in any game (Sam, 2026-12-28); pressing another than the lesson's
      // changes nothing, and the coach says so. (All the choices of every step: tutorial-choices.test.ts.)
      const rows = [...document.querySelectorAll<HTMLElement>('.combatscreen .cerow')];
      const phase = document.querySelector('.combatscreen .phase.on')?.textContent;
      for (const row of rows) {
        const choices = [...row.querySelectorAll<HTMLButtonElement>('.ceacts button')];
        const words = choices.map((b) => b.textContent!.trim());
        const open = phase === 'Block' ? row.dataset.state === 'open' : row.dataset.state !== 'defeated';
        if (!open) expect(words, title).toEqual([]);
        else if (phase === 'Block' && !words.some((w) => w.startsWith('Defend'))) {
          expect(words.some((w) => /^Take \d damage/.test(w)), `${title}: ${words}`).toBe(true);
          expect(words.some((w) => /^Give it to a Unit|takes it/.test(w)), `${title}: ${words}`).toBe(true);
        } else expect(words.length, `${title}: ${words}`).toBe(1);
        for (const b of choices) if (!lit.includes(b) && !b.matches('[data-accept]:not([data-tohand])')) {
          b.click();
          expect(coach()!.querySelector('.stray'), `${title}: ${b.textContent}`).not.toBeNull();
          expect(coach()!.querySelector('.n')!.textContent, title).toContain(`${n} of`);
          expect(b.isConnected, title).toBe(true);
        }
      }
      // How a Unit would take the blow can be looked at, with the way back lit.
      const share = document.querySelector<HTMLElement>('.cerow [data-accept]:not([data-tohand])');
      if (title === 'Who takes it?') expect(share).not.toBeNull();
      if (share && title === 'Who takes it?') {
        share.click();
        expect([...document.querySelectorAll('.takechoice .tk b')].map((b) => b.textContent)).toEqual(['Your hero', 'Peasants · Armor 3']);
        expect(todo()).toContain('Click Your hero');
        expect(pulsing()).toEqual([document.querySelector('.takechoice [data-take-to=""]')]);
        document.querySelector<HTMLElement>('.takechoice [data-take-to="peasants"]')!.click();
        expect(coach()!.querySelector('.stray'), title).not.toBeNull();
        document.querySelector<HTMLElement>('[data-take-cancel]')!.click();
        expect(pulsing().map((b) => b.textContent)).toEqual([lit[0].textContent]);
        lit.splice(0, 1, pulsing()[0]);
      }
      // The words match the screen: the Source sits above the hand now, not in the top bar.
      expect(coach()!.textContent, title).not.toMatch(/top bar, has|see it large/);
      const choosing = document.querySelector('.lvlup');
      const summary = document.querySelector('.fightpop');
      expect(!!summary, title).toBe(!!step.confirm);
      // What the lesson says about halving is what the bar says: Rage's 4 comes to 2, then Ice Bolt's 3 counts in full.
      if (title === 'Another element') expect(document.querySelector('.cegauge')!.textContent, title).toMatch(/counts as 2: resisted/);
      if (title === 'Enough') expect(document.querySelector('.cegauge')!.textContent, title).toContain('5');

      if (summary) {
        // The fight's summary is confirmed on its own button; the coach offers no other way on.
        expect(lit, title).toEqual([summary.querySelector('[data-fightok]')]);
        const told = [...summary.querySelectorAll('[data-foe]')].map((r) => r.textContent!.replace(/\s+/g, ' ').trim());
        expect(told, title).toEqual({
          'What the fight brought': ['ProwlersDefeated Rewards+2 Fame+1 Reputation Wounds takenNone'],
          'The price of two': ['ProwlersDefeated Rewards+2 Fame+1 Reputation Wounds takenNone', 'Wolf RidersDefeated Rewards+3 Fame+1 Reputation Wounds taken2 Wounds in hand'],
          'What it cost': ['GargoyleDefeated Rewards+4 Fame Wounds takenGuardian Golems: wounded'],
        }[title]);
        expect(document.querySelectorAll('.hand .card[data-cardid="wound"]').length, title).toBe(title === 'The price of two' ? 2 : 0);
        click(lit[0]);
      } else if (choosing) {
        // Levelling up is the one free choice of the lesson: any Skill, then any card.
        expect(lit, title).toEqual([choosing]);
        expect(document.querySelectorAll('.skillpick, .rewardpick').length, title).toBeGreaterThan(1);
        click(document.querySelector('.skillpick, .rewardpick'));
      } else if (next) {
        expect(lit, title).toEqual([next]);
        click(next);
      } else if (step.blow) {
        // A blow let through: one click on the row's own button, and it lands at once, as in any game.
        expect(lit.map((b) => b.textContent!.replace(/\s+/g, ' ').trim()), title).toEqual([expect.stringMatching(step.blow === 'hero' ? /^Take 3 damage → 2 Wounds into your hand/ : /^Guardian Golems takes it/)]);
        click(lit[0]);
        expect(coach()!.querySelector('.n')!.textContent, title).toContain(`${n + 1} of`);
        expect(document.querySelector('.combatscreen .phase.on')!.textContent, title).toBe('Attack');
      } else if (step.card) {
        // Of a card, the half to click is lit.
        expect(lit.length, title).toBe(1);
        expect(lit[0].closest('.card')!.getAttribute('data-cardid'), title).toBe(step.card);
        expect(lit[0].classList.contains(step.pay ? 'strong' : 'basic'), title).toBe(true);
        click(lit[0]);
        // A strong half asks how to pay (G61): there is one way, which is named and lit.
        const pay = [...document.querySelectorAll('.paypop button')];
        expect(pay.length, title).toBe(step.pay ? 1 : 0);
        if (step.pay) {
          expect(todo(), title).toContain(step.pay);
          expect(pay[0].textContent!.toLowerCase(), title).toContain(step.pay.replace('the ', ''));
          expect(pulsing(), title).toEqual(pay);
          click(pay[0]);
        }
        // A half with two effects asks which.
        if (step.opened) { expect(todo(), title).toBe(step.opened); expect(step.opened, title).toContain(pulsing()[0].textContent!.trim()); click(pulsing()[0]); }
      } else if (!step.button) {
        // The one usable Unit (G118: its tab is open, and the turn panel does not list it), or a space on the map.
        expect(lit.length, title).toBe(1);
        expect(lit[0].matches('.tabcards [data-tabuse], polygon[data-move]'), title).toBe(true);
        click(lit[0]);
        // What else the Unit could do is closed in this phase, so it asks (Sam, 2026-12-29).
        if (step.opened) { expect(todo(), title).toBe(step.opened); expect(step.opened, title).toContain(pulsing()[0].textContent!.trim()); click(pulsing()[0]); }
      } else {
        // A button, with the words the coach gives it.
        expect(lit.length, title).toBe(1);
        expect(lit[0].textContent, title).toContain(step.button);
        expect(step.todo, title).toContain(`Click ${step.button}`);
        click(lit[0]);
        // The Units for hire open in a screen of their own, as in any game, and the coach goes on in there.
        if (step.opened) { expect(document.querySelector('.recruitview'), title).not.toBeNull(); expect(todo(), title).toBe(step.opened); expect(pulsing().map((b) => b.textContent), title).toEqual(['Recruit for 4 Influence']); click(pulsing()[0]); }
      }
    }
    // Straying was tried at every step of the three fights.
    expect(strayed).toEqual(['Combat', 'Ranged phase', 'The enemy strikes', 'Defend', 'Strike back', 'Beat them',
      'A row for each', 'Shoot first', 'No shot left', 'A blow you take', 'Who takes it?', 'Wounds', 'Strike the last one', 'Units fight too', 'Strike',
      'Resistances', 'A heavy blow', 'A Unit that resists', 'Half an Attack', 'Another element', 'Enough']);
    expect(seen.length).toBe(new Set(TUTORIAL.map((t) => t.title)).size);
    expect(seen[0]).toBe('Welcome');
    expect(seen[seen.length - 1]).toBe('Handy things');
    // Finishing returns to the start screen, where the tutorial can be begun again.
    expect(coach()).toBeNull();
    expect(document.getElementById('tutorial')).not.toBeNull();
  });

  it('has a tutorial that never passes over a shot in hand that would beat an enemy (Sam, 2026-12-28)', async () => {
    const { applyAction, legalActions } = await import('../src/engine');
    const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
    type S = ReturnType<typeof tutorialGame>;
    /** Whether an enemy could be beaten from here, by any run of cards, Units and Skills, before the phase is ended. */
    const couldBeat = (from: S): string | null => {
      const seen = new Set<string>();
      const queue: { s: S; how: string[] }[] = [{ s: from, how: [] }];
      while (queue.length) {
        const { s, how } = queue.pop()!;
        for (const a of legalActions(s)) {
          if (a.type === 'attack') return how.join(', ');
          if (a.type === 'endPhase') continue;
          const next = applyAction(s, a).state;
          const p = next.players[0];
          const key = JSON.stringify([p.hand, p.units, p.crystals, p.tokens, p.skills, next.source, next.combat]);
          if (!seen.has(key)) { seen.add(key); queue.push({ s: next, how: [...how, a.type === 'playCard' ? `${s.players[0].hand[a.handIndex]} ${a.mode}` : a.type] }); }
        }
      }
      return null;
    };
    let ended = 0, shots = 0;
    // Whatever Skill and Advanced Action the learner picks at the first Level up.
    const picks = new Set<number>([0]);
    for (const pick of picks) {
      let s = tutorialGame();
      for (const step of TUTORIAL) {
        if (step.want) {
          const ways = legalActions(s).filter((a) => step.want!(a, s));
          if (ways[0].type === 'claim') ways.forEach((_, i) => picks.add(i));
          const a = ways[0].type === 'claim' ? ways[pick] : ways[0];
          if (a.type === 'attack' && s.combat!.phase === 'ranged') shots++;
          if (a.type === 'endPhase' && s.combat!.phase === 'ranged') { ended++; expect(couldBeat(s), `${step.title}, pick ${pick}`).toBeNull(); }
          s = structuredClone(applyAction(s, a).state);
          if (step.then) s = structuredClone(applyAction(s, legalActions(s).find((x) => step.then!(x, s))!).state);
        }
        step.after?.(s);
      }
    }
    expect(picks.size).toBe(6);
    expect([ended, shots]).toEqual([18, 6]);
  });

  it('has a picture and a definition for everything in the game', async () => {
    const { CARDS, ENEMIES, UNITS, HEROES } = await import('../src/engine');
    const { hasCardArt, unitArt, cardArt } = await import('../src/ui/cardart');
    const { HERO_LOOK, UNIT_LOOK, hasEnemyLook } = await import('../src/ui/figures');
    const { GLOSSARY, SITE_INFO, TERRAIN_INFO, kw, pickTerms, termsIn } = await import('../src/ui/glossary');
    for (const id of Object.keys(CARDS)) { expect(hasCardArt(id), id).toBe(true); expect(cardArt(id)).toContain('<svg'); }
    for (const u of UNITS) { expect(u.id === 'catapults' || u.id in UNIT_LOOK, u.id).toBe(true); expect(unitArt(u.id)).toContain('<svg'); }
    for (const e of ENEMIES) {
      expect(hasEnemyLook(e.id), e.id).toBe(true);
      for (const ability of e.abilities) expect(termsIn(ability), ability).toHaveLength(1);
    }
    for (const hero of HEROES) expect(hero in HERO_LOOK, hero).toBe(true);
    // The painted artwork covers everything too: a picture for every card and Unit, a face and a whole picture for
    // every enemy, and a portrait and a face for every hero.
    (await import('../src/ui/theme')).setTheme('midjourney');
    const { faceOf, portraitOf, wholeOf, groundArt, sitePicture } = await import('../src/ui/painted');
    const { ART, SETS } = await import('../src/ui/artdata');
    const pic = SETS.midjourney.pic;
    for (const id of Object.keys(CARDS)) expect(ART[`c-${pic.card[id]}`], id).toBeDefined();
    for (const u of UNITS) expect(ART[`c-${pic.unit[u.id]}`], u.id).toBeDefined();
    for (const e of ENEMIES) { expect(wholeOf(e.id), e.id).not.toBeNull(); expect(faceOf('enemy', e.id), e.id).not.toBeNull(); }
    for (const hero of HEROES) { expect(portraitOf('hero', hero), hero).not.toBeNull(); expect(faceOf('hero', hero), hero).not.toBeNull(); }
    for (const terrain of Object.keys(TERRAIN_INFO)) expect(groundArt(terrain, 1, -2), terrain).toContain('url(#gp-g-midjourney-');
    for (const site of Object.keys(SITE_INFO)) expect(sitePicture(site, site === 'city' ? 'blue' : undefined, false, 0, 0), site).toContain('href="#a-t-');
    expect(Object.keys(SITE_INFO).length).toBe(13);
    expect(Object.keys(TERRAIN_INFO).length).toBe(8);
    expect(termsIn('Ranged Cold Fire Attack 4 against a Fortified enemy')).toEqual(['fortified', 'coldFire', 'ranged', 'attack']);
    expect(kw('Block 3 <now>')).toBe('<span class="kw" data-kw="block">Block</span> 3 &lt;now&gt;');
    // Unusual terms are offered before everyday ones.
    // Every term a tip uses is defined beside it, in the order the text uses them; only past the limit are everyday ones dropped.
    expect(pickTerms(['move', 'attack', 'swift', 'armor', 'poison', 'swift'])).toEqual(['move', 'attack', 'swift', 'armor', 'poison']);
    expect(pickTerms(['move', 'attack', 'swift', 'armor', 'poison'], 3)).toEqual(['move', 'swift', 'poison']);
    expect(Object.values(GLOSSARY).every((t) => t.text.length > 20)).toBe(true);
  });
  it('lists everything on a map space in a panel when the space is clicked', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([
      { name: 'Sam', hero: 'Goldyx', controller: 'human' },
      { name: 'Ann', hero: 'Tovak', controller: 'human' },
    ], 7, 2);
    const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    // Both players choose a tactic, so that a hero's turn is under way.
    for (let i = 0; i < 12; i++) {
      // Some tactics ask for a decision at once; the first choice on offer will do.
      const next = document.getElementById('ready') ?? (/tactic/i.test(document.querySelector('.turn')?.textContent ?? '') ? document.querySelector('[data-act]') : null);
      if (!next) break;
      click(next);
    }
    expect(document.querySelector('.hand .card')).not.toBeNull();
    expect(document.querySelector('.inspect')).toBeNull();
    // Both heroes stand on the portal. Clicking either of them, or the space, opens the list of what is there.
    click(document.querySelector('[data-key="hero-0"]'));
    const panel = () => document.querySelector('.inspect');
    expect(panel()).not.toBeNull();
    expect(panel()!.querySelector('.ihead')!.textContent).toContain('portal');
    const rows = () => [...panel()!.querySelectorAll('.irow')].map((r) => r.textContent!);
    expect(rows().some((t) => t.includes('Sam') && t.includes('Hero'))).toBe(true);
    expect(rows().some((t) => t.includes('Ann') && t.includes('Hero'))).toBe(true);
    expect(rows().some((t) => t.includes('Terrain') || t.includes('Cannot be entered'))).toBe(true);
    expect(document.querySelector('polygon.hex.sel')).not.toBeNull();
    // Every line explains itself when pointed at, as the thing on the map does.
    const heroRow = [...panel()!.querySelectorAll('.irow')].find((r) => r.textContent!.includes('Ann'))!;
    heroRow.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')!.textContent).toContain('hand limit');
    // The rules of the space are written out in the panel, and each highlighted word there has its own definition.
    const word = panel()!.querySelector('.itext .kw');
    if (word) {
      word.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
      expect(document.querySelectorAll('#tip .tipbox.term').length).toBeGreaterThanOrEqual(1);
    }
    // Esc, the cross, or a second click on the space puts it away.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panel()).toBeNull();

    // Play cards for Move until there is somewhere to walk to.
    for (let i = 0; i < 12 && !document.querySelector('polygon.hex[data-move]'); i++) {
      const cards = [...document.querySelectorAll('.hand .card:not(.dead)')];
      for (const card of cards) {
        click(card.querySelector('.sidetab'));
        const forMove = [...document.querySelectorAll('.sidemenu [data-act]')].find((x) => /Move \d/.test(x.textContent!));
        if (forMove) { click(forMove); break; }
        click(card.querySelector('.sidetab'));
      }
    }
    // A space the hero can move to still moves on a plain click; the right button lists it instead.
    const target = document.querySelector<SVGElement>('polygon.hex[data-move]')!;
    const where = target.dataset.move!;
    target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    expect(panel()).not.toBeNull();
    expect(panel()!.getAttribute('data-inspect')).toBe(where);
    const mover = document.querySelector('.turnring')!.closest('[data-key]')!.getAttribute('data-key')!;
    const name = mover === 'hero-0' ? 'Sam' : 'Ann';
    const spot = () => document.querySelector(`[data-key="${mover}"]`)!.getAttribute('data-state');
    const before = spot();
    // The panel offers the move itself.
    click(panel()!.querySelector('[data-movehere]'));
    expect(spot()).not.toBe(before);
    // The panel stays on that space and now lists the hero who walked there.
    expect(panel()!.getAttribute('data-inspect')).toBe(where);
    expect(rows().some((t) => t.includes(name) && t.includes('Hero'))).toBe(true);
    click(panel()!.querySelector('[data-inspect-close]'));
    expect(panel()).toBeNull();
    const next = document.querySelector<SVGElement>('polygon.hex[data-move]');
    if (next) {
      const at = spot();
      click(next);
      expect(spot()).not.toBe(at);
      expect(panel()).toBeNull();
    }
  });
  it('shows blows landing: the hero lunges at an enemy, and an enemy at the hero', async () => {
    const asked: Keyframe[][] = [];
    (Element.prototype as any).animate = function (frames: Keyframe[]) { asked.push(frames); return {}; };
    const realRect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = () => ({ left: 10, top: 10, right: 110, bottom: 50, width: 100, height: 40, x: 10, y: 10, toJSON: () => ({}) });
    try {
      const ui = await import('../src/ui/main');
      (await import('../src/ui/theme')).setTheme('drawn');
      ui.startTutorial();
      const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const seen = { shield: false, hit: false, swing: false };
      // Walk the tutorial's fight: challenge, block, attack.
      for (let i = 0; i < 80; i++) {
        const next = document.querySelector('[data-tut="next"]');
        if (next) { if (next.textContent === 'Finish') break; click(next); continue; }
        const act = document.querySelector('.skillpick, .rewardpick') ?? document.querySelector('.spot:not(.look)');
        if (!act) break;
        const label = act.textContent ?? '';
        asked.length = 0;
        document.getElementById('fx')?.replaceChildren();
        click(act);
        // The enemy's bar on the combat screen is the control (Sam, 2026-12-07): "Block Prowlers", "Defeat Prowlers".
        if (label.includes('Block Prowlers') || label.startsWith('Defend')) seen.shield = !!document.querySelector('#fx .shieldfx');
        if (label.includes('Defeat ')) {
          seen.hit = !!document.querySelector('#fx .hitfx');
          // Five frames turning one way and then far the other: whatever the hero holds, swung.
          seen.swing = asked.some((f) => f.length === 5 && /^rotate\(-?38deg\)$/.test(String(f[1].transform)));
        }
        vi.advanceTimersByTime(1800);
      }
      expect(seen).toEqual({ shield: true, hit: true, swing: true });
    } finally {
      delete (Element.prototype as any).animate;
      Element.prototype.getBoundingClientRect = realRect;
    }
  });
  it('shows how far the Move in hand reaches, and walks there step by step', async () => {
    const { reachable } = await import('../src/ui/reach');
    const engine = await import('../src/engine');
    // By the rules alone: every space within reach, with a path of legal moves that costs what it says.
    const g = new engine.Game(engine.createGame({ seed: 7, players: [{ name: 'A', hero: 'Tovak', controller: 'human' }, { name: 'B', hero: 'Goldyx', controller: 'human' }], totalRounds: 2 }));
    while (g.state.phase === 'tactics') g.act(g.legal()[0]);
    const state = structuredClone(g.state);
    const pid = engine.currentPlayerId(state)!;
    state.players[pid].movePoints = 5;
    const reach = reachable(state);
    const near = engine.legalActions(state).filter((a) => a.type === 'move');
    expect(near.length).toBeGreaterThan(0);
    for (const a of near) if (a.type === 'move') expect(reach.get(`${a.q},${a.r}`)!.path).toHaveLength(1);
    expect([...reach.values()].some((r) => r.path.length > 1)).toBe(true);
    for (const [k, r] of reach) {
      let s = state;
      for (const a of r.path) s = engine.applyAction(s, a).state;
      expect(`${s.players[pid].q},${s.players[pid].r}`).toBe(k);
      expect(5 - s.players[pid].movePoints).toBe(r.cost);
      expect(r.cost).toBeLessThanOrEqual(5);
    }

    // On screen: spaces more than a step away are marked with what the whole walk costs, and a click walks there.
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Ann', hero: 'Goldyx', controller: 'human' }], 7, 2);
    const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    for (let i = 0; i < 12; i++) {
      const next = document.getElementById('ready') ?? (/tactic/i.test(document.querySelector('.turn')?.textContent ?? '') ? document.querySelector('[data-act]') : null);
      if (!next) break;
      click(next);
    }
    const move = () => Number(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v);
    for (let i = 0; i < 8 && move() < 4; i++) {
      for (const card of [...document.querySelectorAll('.hand .card:not(.dead)')]) {
        click(card.querySelector('.sidetab'));
        const forMove = [...document.querySelectorAll('.sidemenu [data-act]')].find((x) => /Move \d/.test(x.textContent!));
        if (forMove) { click(forMove); break; }
        click(card.querySelector('.sidetab'));
      }
    }
    expect(move()).toBeGreaterThanOrEqual(4);
    const far = document.querySelector<SVGElement>('polygon.hex.far[data-walk]')!;
    expect(far).not.toBeNull();
    expect(far.hasAttribute('data-move')).toBe(false);
    const had = move();
    const hero = document.querySelector('.turnring')!.closest('[data-key]')!.getAttribute('data-key')!;
    const where = far.dataset.walk!;
    const cost = Number([...document.querySelectorAll('.mcost.far text')][[...document.querySelectorAll('polygon.hex.far[data-walk]')].indexOf(far)]?.textContent ?? NaN);
    click(far);
    vi.advanceTimersByTime(4000);
    expect(document.querySelector(`[data-key="${hero}"]`)!.getAttribute('data-hex')).toBe(where);
    expect(document.querySelector('.log')!.textContent!.match(/Move to/g)!.length).toBeGreaterThanOrEqual(2);
    if (!Number.isNaN(cost)) expect(had - move()).toBe(cost);
  });

  it('draws where map tiles may still be laid and the coast beyond which none can', async () => {
    const ui = await import('../src/ui/main');
    ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Arythea', controller: 'ai' }], 7, 2);
    // Three tiles lie at the start: the portal and the two beyond it. Three more places touch them inside the wedge.
    expect(document.querySelectorAll('#map polygon.maybe, #map polygon.ghost').length).toBe(3);
    expect(document.querySelector('#map path.tileline')!.getAttribute('d')!.length).toBeGreaterThan(100);
    const coast = document.querySelector('#map path.coast:not(.under)')!;
    expect(coast.getAttribute('d')!.split('M').length - 1).toBeGreaterThan(10);
    coast.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')!.textContent).toContain('No map tile can ever be laid beyond this line');
    document.querySelector('#map polygon.maybe')!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')!.textContent).toContain('Room for a map tile');
  });
  it('offers a card with many ways to play it one decision at a time', async () => {
    const ui = await import('../src/ui/main');
    const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    // Deal hands until Improvisation, which has more ways to be played than any other basic card, is in one.
    let card: Element | null = null;
    for (let seed = 1; seed < 40 && !card; seed++) {
      ui.startGame([{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Ann', hero: 'Goldyx', controller: 'human' }], seed, 2);
      for (let i = 0; i < 12; i++) {
        const next = document.getElementById('ready') ?? (/tactic/i.test(document.querySelector('.turn')?.textContent ?? '') ? document.querySelector('[data-act]') : null);
        if (!next) break;
        click(next);
      }
      card = document.querySelector('.hand .card[data-cardid="improvisation"]:not(.dead)');
    }
    expect(card).not.toBeNull();
    // The upper half: the basic effect, and nothing of the rest of the card.
    click(card!.querySelector('.zone.basic'));
    const buttons = () => [...document.querySelectorAll('.choices button:not(.closex)')].map((b) => b.textContent!.trim());
    expect(buttons().length).toBeLessThanOrEqual(6);
    expect(document.querySelector('.choices .crumbs')!.textContent).toContain('Basic');
    expect(document.querySelector('.choices .ask')!.textContent).toBe('Discard');
    // Which card to discard is one decision and what to gain for it another: no button answers both.
    expect(document.querySelector('.choices button[data-act]')).toBeNull();
    const discards = document.querySelectorAll('.choices button.branch').length;
    expect(discards).toBeGreaterThanOrEqual(2);
    click(document.querySelector('.choices button.branch'));
    // The last step holds the actions themselves; taking one plays the card.
    const last = [...document.querySelectorAll('.choices button[data-act]')];
    expect(last.map((b) => b.textContent)).toEqual(['Move 3', 'Influence 3']);
    click(document.querySelector('.choices .back'));
    expect(document.querySelectorAll('.choices button.branch').length).toBe(discards);
    click(document.querySelector('.choices button.branch'));
    const hand = document.querySelectorAll('.hand .card').length;
    click(document.querySelector('.choices button[data-act]'));
    expect(document.querySelectorAll('.hand .card').length).toBe(hand - 2);
    expect(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v).toBe('3');
    expect(document.querySelector('.choices')).toBeNull();
  });
});
