// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RUIN, RUIN_TOKENS, createGame, type GameState, type Hex } from '../src/engine';
import { enterWords, guardWords, rewardWords, ruinWords } from '../src/ui/ruins';
import { actionText } from '../src/ui/text';

const RAW = /crystals4|advancedAction|mageTower|draconum\b|\bdungeon\b|green-green|altar-/;

/** A game whose first non-starting space is made into ruins holding the given token. */
function withRuins(token: string, revealed = true): { s: GameState; h: Hex } {
  const s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bot', hero: 'Goldyx', controller: 'ai' }] });
  const h = Object.values(s.hexes).find((x) => !x.site && x.terrain !== 'lake' && x.terrain !== 'mountain' && !x.enemy && (x.q !== 0 || x.r !== 0))!;
  h.site = 'ruins';
  h.ruin = { token, revealed };
  return { s, h };
}

describe('G40: the ruins read the same on the map and clearly in the info', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
  });

  it('names guards by their token colour and rewards in plain words, never by id', () => {
    expect(guardWords(['orc', 'orc'])).toBe('two orcs (green tokens)');
    expect(guardWords(['keep', 'mageTower'])).toBe('a keep defender (grey token) and a mage tower defender (violet token)');
    expect(rewardWords(['crystals4'])).toBe('4 crystals: one red, one blue, one green, one white');
    expect(rewardWords(['artifact', 'spell'])).toBe('an Artifact and a Spell');
    expect(rewardWords(['artifact', 'artifact'])).toBe('two Artifacts');
    expect(ruinWords(null)).toMatch(/^Face down: unknown until the next Day, or until a hero enters/);
    expect(ruinWords(RUIN['altar-red'])).toBe('Altar: pay 3 red mana for 7 Fame.');
    for (const t of RUIN_TOKENS) {
      expect(ruinWords(t)).not.toMatch(RAW);
      expect(enterWords(t)).toMatch(/^Enter the ruins: /);
      expect(enterWords(t)).not.toMatch(RAW);
    }
    expect(enterWords(RUIN['green-green'])).toBe('Enter the ruins: fight two orcs');
  });

  it('the action that enters the ruins says what it starts', () => {
    const { s, h } = withRuins('grey-purple');
    s.players[0].q = h.q;
    s.players[0].r = h.r;
    expect(actionText({ type: 'enterSite' } as never, s)).toBe('Enter the ruins: fight a keep defender and a mage tower defender');
  });

  for (const set of ['midjourney', 'drawn']) {
    it(`every kind of ruins token has a Ruins rewards box with icons and no raw ids (${set})`, async () => {
      localStorage.setItem('mw-visuals', set);
      const ui = await import('../src/ui/main');
      for (const [token, revealed] of [['brown-red', false] as const, ...RUIN_TOKENS.map((t) => [t.id, true] as const)]) {
        const { h } = withRuins(token, revealed);
        const box = document.createElement('div');
        box.innerHTML = ui.ruinBox(h, false);
        expect(box.querySelector('.ruinsafe')!.textContent).toMatch(/^Moving here is safe\. .* is an action you choose while standing there: Enter the ruins\.$/);
        const panel = box.querySelector('.ruinbox')!;
        expect(panel.querySelector('.rbhead')!.textContent).toBe('Ruins rewards');
        expect(panel.textContent).not.toMatch(RAW);
        const lines = [...panel.querySelectorAll('.rbline')];
        expect(lines.length).toBeGreaterThan(0);
        for (const l of lines) expect(l.querySelector('.rbicons')!.children.length).toBeGreaterThan(0);
        const t = revealed ? RUIN[token] : null;
        if (!t) expect(panel.textContent).toContain('either an altar or guards with a reward');
        else if (t.kind === 'altar') expect(panel.textContent).toContain(`pay 3 ${t.color} mana`);
        else {
          expect(panel.textContent).toContain('drawn face up when a hero enters');
          expect(lines[0].querySelectorAll('.rbicons svg').length).toBe(t.enemies.length);
        }
      }
      // A rampaging enemy beside the ruins is the step's doing, not the ruins'.
      expect(ui.ruinBox(withRuins('altar-blue').h, true)).toContain('The ruins themselves start no fight.');
    });
  }

  // G113 (Sam, 2026-12-05) brought back what G40 took off the map: the token lying on the ruins.
  for (const set of ['midjourney', 'drawn']) {
    it(`G113: a ruins space shows its token: the back, the altar of its colour, or its guards face down (${set})`, async () => {
      localStorage.setItem('mw-visuals', set);
      const ui = await import('../src/ui/main');
      const at = (svg: string, h: { q: number; r: number }) => { const box = document.createElement('div'); box.innerHTML = `<svg>${svg}</svg>`; return box.querySelector(`[data-key="ruin-${h.q},${h.r}"]`); };
      // Unknown: the ruins token's back, whatever is under it.
      const down = withRuins('brown-red', false);
      const back = at(ui.mapSvg(down.s, [], false, null), down.h)!;
      expect(back.getAttribute('data-ruintoken')).toBe('down');
      expect(back.getAttribute('data-state')).toBe('down');
      expect(back.querySelector('[data-guard], [data-altar]')).toBeNull();
      if (set === 'midjourney') expect(back.innerHTML).toContain('ruin-back');
      // The back and the altars lie in the middle of the space (Sam, 2026-12-05).
      expect(back.querySelector('.in > g')!.getAttribute('transform')).toBe('translate(0 0)');
      // An altar: the altar token of its colour; painted, the altar stands inside the steel ring.
      for (const color of ['red', 'blue', 'green', 'white']) {
        const altar = withRuins(`altar-${color}`);
        const el = at(ui.mapSvg(altar.s, [], false, null), altar.h)!;
        expect(el.getAttribute('data-ruintoken')).toBe('altar');
        expect(el.querySelector(`[data-altar="${color}"]`)).not.toBeNull();
        expect(el.querySelector('.in > g')!.getAttribute('transform')).toBe('translate(0 0)');
        if (set === 'midjourney') { expect(el.innerHTML).toContain(`ruin-altar-${color}`); expect(el.innerHTML).toContain('ruin-ring'); }
      }
      // Guards: one face-down token for every guard the token names, each in its own place.
      for (const t of RUIN_TOKENS) {
        if (t.kind !== 'enemies') continue;
        const { s, h } = withRuins(t.id);
        const el = at(ui.mapSvg(s, [], false, null), h)!;
        const guards = [...el.querySelectorAll('[data-guard]')];
        expect(guards.map((g) => g.getAttribute('data-guard'))).toEqual(t.enemies);
        expect(new Set(guards.map((g) => g.getAttribute('transform'))).size).toBe(t.enemies.length);
      }
    });
  }

  it('G113: guards a hero has drawn stand face up in the tokens\' place; a hero on the space has the tokens at its sides', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    const ui = await import('../src/ui/main');
    const { s, h } = withRuins('green-green');
    const place = (svg: string) => { const box = document.createElement('div'); box.innerHTML = `<svg>${svg}</svg>`; return [...box.querySelectorAll(`[data-key="ruin-${h.q},${h.r}"] [data-guard]`)].map((g) => g.getAttribute('transform')!); };
    const free = place(ui.mapSvg(s, [], false, null));
    s.players[0].q = h.q; s.players[0].r = h.r;
    const beside = place(ui.mapSvg(s, [], false, null));
    expect(beside).not.toEqual(free);
    // One to the left of the hero and one to the right.
    const xs = beside.map((t) => Number(/translate\((-?[\d.]+)/.exec(t)![1]));
    expect(Math.min(...xs)).toBeLessThan(-15);
    expect(Math.max(...xs)).toBeGreaterThan(15);
    h.garrison = [{ enemyId: 'prowlers', revealed: true }, { enemyId: 'prowlers', revealed: true }];
    const svg = ui.mapSvg(s, [], false, null);
    expect(svg).not.toContain(`data-key="ruin-${h.q},${h.r}"`);
    expect(svg).toContain(`data-key="tok-${h.q},${h.r}-prowlers-1"`);
  });
});
