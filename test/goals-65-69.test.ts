// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const hover = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));

async function open(visuals: string, arrange?: (s: GameState, pid: number) => void): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  arrange?.(s, pid);
  localStorage.setItem('mw-visuals', visuals);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('G65, G66, G69', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  for (const visuals of ['midjourney', 'drawn']) {
    it(`G65 (${visuals}): a face-down token's help opens with its back drawn large`, async () => {
      await open(visuals);
      // Point at each token on the map until a face-down one answers.
      let found = false;
      for (const el of document.querySelectorAll('[data-tokhex]')) {
        hover(el);
        if (/^Face-down/.test(document.getElementById('tip')?.querySelector('.ttitle')?.textContent ?? '')) { found = true; break; }
      }
      expect(found).toBe(true);
      const tip = document.getElementById('tip')!;
      expect(tip.querySelector('.tokback svg')).not.toBeNull();
      expect(tip.querySelector('.tokback')!.nextElementSibling!.textContent).toMatch(/^Face-down /);
    });
  }

  it('G69: a held site shows the hero\'s Shield on its own, glowing in the hero\'s colour', async () => {
    await open('midjourney', (s, pid) => {
      const k = Object.keys(s.hexes).find((key) => s.hexes[key].site === 'village' || s.hexes[key].site === 'keep' || s.hexes[key].site === 'monastery')!;
      s.hexes[k].owner = pid;
    });
    const own = document.querySelector('[data-key^="own-"]')!;
    expect(own.querySelector('.glowshield')).not.toBeNull();
    expect(own.querySelector('circle')).toBeNull();
    expect(own.querySelector('.glowshield')!.getAttribute('style')).toMatch(/drop-shadow/);
  });

  it('G68 (Sam, 2026-12-04): the hero\'s whole painting fills the window, and the glow stays outside it', async () => {
    await open('midjourney');
    const frame = document.querySelector('.heroframe')!;
    const shown = frame.querySelector('g[clip-path] use')!;
    expect(shown.getAttribute('href')).toMatch(/^#a-e-midjourney-hero-/);
    // As tall as the window, from above its arch to below its sill.
    expect(Number(shown.getAttribute('y'))).toBeLessThanOrEqual(-38.6);
    expect(Number(shown.getAttribute('y')) + Number(shown.getAttribute('height'))).toBeGreaterThanOrEqual(-3.6);
    // The glowing copy of the frame is drawn first, under the painting; the frame on top carries no colour glow.
    const uses = [...frame.querySelectorAll(':scope > use')];
    expect(uses[0].getAttribute('style')).toMatch(/drop-shadow\(0 0 2.6px/);
    expect(frame.firstElementChild).toBe(uses[0]);
    expect(uses[uses.length - 1].getAttribute('style')).not.toMatch(/2.6px/);
  });

  it('G66: a spent Unit carries the hero\'s Shield, and command tokens are counted as Shields', async () => {
    await open('midjourney', (s, pid) => {
      s.players[pid].units = [{ id: 'peasants', spent: true, wounds: 0 } as never];
    });
    click(document.querySelector('.handtabs [data-handtab="units"]'));
    const unit = document.querySelector('.face.ucard.spent')!;
    expect(unit.classList.contains('shielded')).toBe(true);
    expect(unit.querySelector('.spentshield .glowshield')).not.toBeNull();
    expect(unit.textContent).not.toContain('Spent');
    // One Shield for each command token: lit for the Unit held, dim for each still free.
    const chips = [...document.querySelectorAll('.chip.cmdchip')];
    const held = chips.find((c) => c.textContent === '1/1')!;
    expect(held.querySelectorAll('.cmd').length).toBe(1);
    expect(held.querySelectorAll('.cmd.held').length).toBe(1);
    const free = chips.find((c) => c.textContent === '0/1')!;
    expect(free.querySelectorAll('.cmd:not(.held)').length).toBe(1);
  });

  it('G66: a wounded Unit shows the painted Wound mark, and a spent and wounded one both marks; no words on the card', async () => {
    await open('midjourney', (s, pid) => {
      s.players[pid].units = [{ id: 'peasants', spent: false, wounds: 1 } as never, { id: 'herbalists', spent: true, wounds: 1 } as never];
    });
    click(document.querySelector('.handtabs [data-handtab="units"]'));
    const [hurt, both] = [...document.querySelectorAll('.tabcards .face.ucard')];
    expect(hurt.querySelector('.woundmark svg')).not.toBeNull();
    expect(hurt.querySelector('.spentshield')).toBeNull();
    expect(both.querySelector('.woundmark svg')).not.toBeNull();
    expect(both.querySelector('.spentshield')).not.toBeNull();
    for (const card of [hurt, both]) expect(card.textContent).not.toMatch(/Spent|Wounded/);
    hover(both);
    expect(document.getElementById('tip')!.textContent).toMatch(/Spent until the next Round[\s\S]*Wounded: cannot act until healed/);
  });

  it('G66: the drawn look keeps the Spent flag', async () => {
    await open('drawn', (s, pid) => { s.players[pid].units = [{ id: 'peasants', spent: true, wounds: 0 } as never]; });
    click(document.querySelector('.handtabs [data-handtab="units"]'));
    const unit = document.querySelector('.face.ucard.spent')!;
    expect(unit.textContent).toContain('Spent');
    expect(document.querySelector('.chip.cmdchip')).toBeNull();
  });
});
