// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

async function open(arrange: (s: GameState, pid: number) => void = () => undefined): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  arrange(s, pid);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('G117-G119 and G110 reopened', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G119: a redraw keeps the hand, and every other scrolled part, where it was', async () => {
    await open((s, pid) => { s.players[pid].hand = [...s.players[pid].hand, 'march', 'stamina', 'swiftness']; s.players[pid].crystals.green = 1; });
    const hand = () => document.querySelector<HTMLElement>('.tray .hand')!;
    const side = () => document.querySelector<HTMLElement>('.sidescroll')!;
    hand().scrollLeft = 420;
    side().scrollTop = 130;
    const before = hand();
    // Open a card's payment choice: the screen is drawn anew.
    click(document.querySelector('.hand .card .zone.strong[data-asks]'));
    expect(hand()).not.toBe(before);
    expect(document.querySelector('.hand .card.menu .paymenu')).not.toBeNull();
    expect(hand().scrollLeft).toBe(420);
    expect(side().scrollTop).toBe(130);
    // Paying, and taking it back, keep it too.
    click(document.querySelector('.hand .card.menu .paymenu button'));
    expect(hand().scrollLeft).toBe(420);
    const undo = document.getElementById('undo') as HTMLButtonElement;
    if (!undo.disabled) { click(undo); expect(hand().scrollLeft).toBe(420); }
  });

  it('G118: the turn panel lists no Unit or Skill use; they are used from their tabs, which one line points at', async () => {
    const pid = await open((s, id) => {
      const p = s.players[id];
      p.units = [{ id: 'peasants', spent: false, wounds: 0 } as never, { id: 'utem-swordsmen', spent: false, wounds: 0 } as never];
      p.skills = [{ id: 'goldyx-green-crystal-craft', flipped: false } as never];
    });
    const engine = await import('../src/engine');
    const state = () => JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    const uses = engine.legalActions(state()).filter((a) => a.type === 'useUnit' || a.type === 'useSkill');
    expect(uses.some((a) => a.type === 'useUnit')).toBe(true);
    expect(uses.some((a) => a.type === 'useSkill')).toBe(true);
    // Nothing in the turn panel uses a Unit or a Skill.
    const { actionText } = await import('../src/ui/text');
    const words = uses.map((a) => actionText(a, state()));
    const panel = document.querySelector('.turnbox')!;
    for (const b of panel.querySelectorAll('[data-act], button.branch')) expect(words.some((w) => b.textContent!.includes(w.split(':')[0]))).toBe(false);
    expect(panel.querySelector('.tabhint')!.textContent).toBe('Use Units and Skills from their tabs below.');
    // The hint's words open the tabs; there every usable Unit is marked, and using one works.
    click(panel.querySelector('.tabhint [data-handtab="units"]'));
    const usable = [...document.querySelectorAll<HTMLElement>('.tabcards.units [data-tabuse]')];
    expect(usable.length).toBe(1);
    click(usable[0]);
    // Peasants have several uses out of a fight: their choices open under the tab, with every one of them.
    const offered = [...document.querySelectorAll('.tray .choices [data-act], .tray .choices button.branch')];
    expect(offered.length).toBeGreaterThan(1);
    click(document.querySelector('.tray .choices [data-act]'));
    expect(state().players[pid].units[0].spent).toBe(true);
    // And a Skill from its tab.
    click(document.querySelector('.handtabs [data-handtab="skills"]'));
    click(document.querySelector('.tabcards.skills [data-tabuse]'));
    expect(state().players[pid].skills[0].flipped).toBe(true);
  });

  it('A sideways card in play is not enlarged a second time by the text size', () => {
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    // The side panel's rule `.side > *` would also catch the holder inside `.tcard.side`.
    expect(css).toMatch(/\.side > \*[^{]*\{ zoom: var\(--ts\); \}/);
    expect(css).toContain('.tcard.side > .tpos { zoom: 1; }');
  });

  it('The hero\'s points in a fight show each element with its own icon: the fist only for a physical Attack', async () => {
    const { applyAction, legalActions } = await import('../src/engine');
    const { TUTORIAL, tutorialGame } = await import('../src/ui/tutorial');
    let s = tutorialGame();
    for (const step of TUTORIAL) {
      if (step.title === 'Block') break;
      if (!step.want) continue;
      s = structuredClone(applyAction(s, legalActions(s).find((x) => step.want!(x, s))!).state);
      step.after?.(s);
    }
    Object.assign(s.combat!.points.melee, { physical: 2, ice: 4 });
    Object.assign(s.combat!.points.ranged, { fire: 3 });
    Object.assign(s.combat!.points.siege, { coldFire: 1 });
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    const { attackIcon, iconSvg } = await import('../src/ui/art');
    const part = (kind: string, el: string) => document.querySelector(`.chip.pool[data-kw="${kind}"] .poolpart[data-element="${el}"]`)!;
    const html = (svg: string) => { const d = document.createElement('div'); d.innerHTML = svg; return d.innerHTML; };
    const fist = html(attackIcon('physical', 14));
    expect(part('attack', 'physical').textContent).toBe('Attack 2');
    expect(part('attack', 'physical').innerHTML).toContain(fist);
    expect(part('attack', 'ice').textContent).toBe('Ice Attack 4');
    expect(part('attack', 'ice').innerHTML).not.toContain(fist);
    expect(part('attack', 'ice').innerHTML).toContain(html(attackIcon('ice', 14)));
    // Ranged and Siege keep the bow and the catapult, with the element beside them.
    expect(part('ranged', 'fire').textContent).toBe('Ranged Fire 3');
    expect(part('ranged', 'fire').innerHTML).toContain(html(iconSvg('ranged', 13)));
    expect(part('ranged', 'fire').innerHTML).toContain(html(attackIcon('fire', 14)));
    expect(part('siege', 'coldFire').innerHTML).toContain(html(iconSvg('siege', 13)));
    expect(part('siege', 'coldFire').innerHTML).toContain(html(attackIcon('coldFire', 14)));
  });

  it('A city\'s Shields are a table: each hero\'s picture, Shields, and the Fame the city brings them at the end', async () => {
    await open();
    const { cityShields } = await import('../src/ui/main');
    const s = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    const h = Object.values(s.hexes)[0];
    Object.assign(h, { site: 'city', color: 'white', owner: 1, shields: { 0: 1, 1: 2 }, shieldOrder: [0, 1] });
    const box = document.createElement('div');
    box.innerHTML = cityShields(s, h);
    const rows = [...box.querySelectorAll('.citytable tr[data-hero]')];
    // The leader first with 7 Fame, every other hero with a Shield 4: as the game is scored.
    expect(rows.map((r) => [r.getAttribute('data-hero'), r.querySelector('.marks b')!.textContent, r.querySelector('.fame')!.textContent])).toEqual([['1', '2', '+7'], ['0', '1', '+4']]);
    expect(rows[0].classList.contains('lead')).toBe(true);
    expect(rows[0].querySelector('.who svg')).not.toBeNull();
    const engine = await import('../src/engine');
    const scores = engine.scoreGame(s);
    expect([scores[1].cities, scores[0].cities]).toEqual([7, 4]);
    // During an assault nobody leads yet: the most Shields, and on a tie whoever laid one first.
    delete h.owner;
    h.shields = { 0: 1, 1: 1 };
    h.shieldOrder = [1, 0];
    box.innerHTML = cityShields(s, h);
    expect(box.querySelector('.citytable')!.getAttribute('data-city')).toBe('assault');
    expect(box.querySelector('tr.lead')!.getAttribute('data-hero')).toBe('1');
    expect(box.querySelector('.citynote')).not.toBeNull();
    // No Shields, no table.
    h.shields = {};
    expect(cityShields(s, h)).toBe('');
  });

  it('G117: in the encyclopedia a card with long text keeps its picture and grows; only a small tip falls back to the text alone', async () => {
    const { wireCutCards } = await import('../src/ui/cardcut');
    const card = '<div class="face big textcut"><div class="cart"></div><div class="cfx"><div class="fx basic cut">Long</div><div class="rule"></div><div class="fx strong cut">Longer</div></div></div>';
    document.body.innerHTML = `<div class="enc-detail">${card}</div><div class="tiplayer">${card}</div>`;
    // A card that would be far taller than usual once it holds all its text.
    const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return this.classList.contains('tipgrow') ? 900 : 350; } });
    try {
      wireCutCards(document);
    } finally {
      if (height) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', height); else delete (HTMLElement.prototype as { offsetHeight?: number }).offsetHeight;
    }
    const inBook = document.querySelector('.enc-detail .face')!, inTip = document.querySelector('.tiplayer .face')!;
    expect([inBook.classList.contains('tipgrow'), inBook.classList.contains('tipfull')]).toEqual([true, false]);
    expect([inTip.classList.contains('tipgrow'), inTip.classList.contains('tipfull')]).toEqual([false, true]);
    // Neither is cut short.
    expect(document.querySelectorAll('.fx.cut').length).toBe(0);
  });

  it('G110 reopened: a hero\'s box runs its chips under the header to the right edge, and Replay can do without its word', async () => {
    await open((s) => { for (const p of s.players) p.crystals = { red: 1, blue: 0, green: 0, white: 1 } as never; });
    const head = document.querySelector('.player .phead')!;
    const kids = [...head.children].map((c) => c.classList[0]);
    // The portrait, Replay (it floats to the header line's end), the header line, then the chips as the box's own lines.
    expect(kids).toEqual(['pport', 'rp', 'pname', 'pchips']);
    expect(head.querySelector('.pname .pchips')).toBeNull();
    const replay = head.querySelector<HTMLButtonElement>('.rp')!;
    expect(replay.getAttribute('aria-label')).toMatch(/^Replay /);
    expect(replay.querySelector('.rpword')!.textContent).toBe(' Replay');
    expect(replay.title.length).toBeGreaterThan(10);
    const css = readFileSync('src/ui/style-shared.css', 'utf8');
    expect(css).toContain('.player .phead.tight > .rp .rpword { display: none; }');
    // Chips flow at their own width: never a fixed column narrower than their words.
    expect(css).not.toMatch(/\.player \.pchips \{[^}]*grid-template-columns/);
    expect(css).toContain('.player .pchips .chip, .player .pchips button.chip { display: inline-flex;');
    expect(css).not.toMatch(/\.player \.pchips \.chip[^{]*\{[^}]*overflow: hidden/);
    // Folded, a hero is one line: name, Fame and Level.
    expect(css).toContain('.player.pclosed .pchips > .heroicons, .player.pclosed .pchips > .pcrystals { display: none; }');
  });

  it('G120: a city is drawn a little smaller than painted on the map, the whole picture, standing where it stood', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    const { sitePicture, CITY_SCALE } = await import('../src/ui/painted');
    expect(CITY_SCALE).toBeGreaterThan(0.75);
    expect(CITY_SCALE).toBeLessThan(0.95);
    const dims = (svg: string) => { const m = /x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/.exec(svg)!; return m.slice(1).map(Number); };
    for (const color of ['white', 'red', 'green', 'blue']) {
      const city = sitePicture('city', color, false, 0, 0);
      expect(city).toContain(`city-${color}`);
      expect(city).not.toMatch(/mask=|clip-path=/);
      const [x, y, w, h] = dims(city);
      // Centred on the space, and its foot where a full-size standing picture has its foot.
      expect(Math.abs(x + w / 2)).toBeLessThan(0.11);
      const keep = dims(sitePicture('keep', undefined, false, 0, 0));
      if (Math.abs(keep[0] + keep[2] / 2) < 0.11 && keep[3] > 60) expect(Math.abs(y + h - (keep[1] + keep[3]))).toBeLessThan(0.11);
    }
  });
});
