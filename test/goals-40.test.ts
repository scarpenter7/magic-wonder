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
        expect(box.querySelector('.ruinsafe')!.textContent).toMatch(/^Moving here is safe\. .* is an action you choose once here: Enter the ruins\.$/);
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

  it('in the Midjourney set every ruins space looks the same: nothing is laid over the ruins', async () => {
    localStorage.setItem('mw-visuals', 'midjourney');
    const ui = await import('../src/ui/main');
    for (const [token, revealed] of [['brown-red', false] as const, ['altar-white', true] as const, ['green-green', true] as const]) {
      const { s, h } = withRuins(token, revealed);
      const svg = ui.mapSvg(s, [], false, null);
      expect(svg).not.toContain(`data-key="ruin-${h.q},${h.r}"`);
      // No token picture (its back, an altar, a chest) anywhere on the map.
      expect(svg).not.toMatch(/ruin-(back|altar|enemies)/);
    }
  });

  it('the drawn set keeps its small label on the ruins', async () => {
    localStorage.setItem('mw-visuals', 'drawn');
    const ui = await import('../src/ui/main');
    const { s, h } = withRuins('altar-white');
    expect(ui.mapSvg(s, [], false, null)).toContain(`data-key="ruin-${h.q},${h.r}"`);
  });
});
