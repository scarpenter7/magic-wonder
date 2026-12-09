// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMY, Game, createGame, currentPlayerId, type GameState } from '../src/engine';
import { reachable } from '../src/ui/reach';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const hover = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));

/**
 * A turn, found by playing at random, in which one step would provoke a rampaging enemy and another would not;
 * and one in which a step would be an assault on a defended place.
 */
function turns(): { provoke: GameState; assault: GameState } {
  let provoke: GameState | null = null;
  let assault: GameState | null = null;
  let seed = 11;
  const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  for (let start = 1; start < 30 && !(provoke && assault); start++) {
    const g = new Game(createGame({ seed: start, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
    for (let n = 0; n < 700 && g.state.phase !== 'gameOver' && !(provoke && assault); n++) {
      const s = g.state;
      const all = g.legal();
      if (s.phase === 'turns' && !s.combat && all.some((a) => a.type === 'move')) {
        const near = [...reachable(s)].filter(([k]) => all.some((a) => a.type === 'move' && `${a.q},${a.r}` === k));
        if (!provoke && near.some(([, at]) => at.provokes.length && !at.assault) && near.some(([, at]) => !at.fight)) provoke = structuredClone(s);
        if (!assault && near.some(([, at]) => at.assault)) assault = structuredClone(s);
      }
      const rest = all.filter((a) => a.type !== 'endTurn');
      const pool = rest.length && rnd(6) ? rest : all;
      g.act(pool[rnd(pool.length)] ?? all[0]);
    }
  }
  return { provoke: provoke!, assault: assault! };
}

async function open(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
}

describe('a move that starts a fight', () => {
  const found = turns();
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('is marked on the space itself when it would provoke a rampaging enemy, and says which', async () => {
    const s = found.provoke;
    expect(s).not.toBeNull();
    const pid = currentPlayerId(s)!;
    const reach = reachable(s);
    await open(s);
    const steps = [...document.querySelectorAll<SVGElement>('#map polygon.hex.go[data-move]')];
    const risky = steps.filter((el) => reach.get(el.dataset.move!)!.fight);
    const safe = steps.filter((el) => !reach.get(el.dataset.move!)!.fight);
    expect(risky.length).toBeGreaterThan(0);
    expect(safe.length).toBeGreaterThan(0);
    // Every step that starts a fight is red and labelled; no other step is.
    for (const el of risky) expect(el.classList.contains('fight'), el.dataset.move).toBe(true);
    for (const el of safe) { expect(el.classList.contains('fight'), el.dataset.move).toBe(false); expect(el.hasAttribute('data-fight')).toBe(false); }
    expect(document.querySelectorAll('#map .mfight').length).toBe(document.querySelectorAll('#map polygon.hex.fight').length);
    expect(document.querySelector('#map .mfight text')!.textContent).toBe('FIGHT');
    expect(document.querySelectorAll('#map .mcost.fight').length).toBe(document.querySelectorAll('#map polygon.hex.fight').length);
    // Pointing at it says what will happen and with whom, before anything else about the space.
    const step = risky.find((el) => reach.get(el.dataset.move!)!.provokes.length && !reach.get(el.dataset.move!)!.assault)!;
    const at = reach.get(step.dataset.move!)!;
    const foe = ENEMY[s.hexes[at.provokes[0]].enemy!].name;
    hover(step);
    const tip = document.getElementById('tip')!;
    expect(tip.querySelector('.twarn b')!.textContent).toContain(`Moving here starts a fight with ${foe}`);
    expect(tip.querySelector('.twarn')!.textContent).toMatch(/provokes (it|them): your movement ends here and the fight begins at once/);
    expect(tip.querySelector('.twarn')!.compareDocumentPosition(tip.querySelector('.ttitle')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    hover(safe[0]);
    expect(document.querySelector('#tip .twarn')).toBeNull();
    // ...and picks out the enemy that would be provoked.
    expect(step.dataset.fight).toBe(at.provokes.join(' '));
    const token = document.querySelector(`#map [data-tokhex="${at.provokes[0]}"]`)!;
    expect(token.classList.contains('threat')).toBe(false);
    // An arrow runs from every such space to each enemy it would provoke, and the enemy is ringed, once.
    const pairs = [...reach].filter(([k, r]) => r.fight && document.querySelector(`#map polygon.hex.fight[data-hex="${k}"]`)).flatMap(([k, r]) => r.provokes.map((foe) => `${k}>${foe}`));
    expect([...document.querySelectorAll<SVGElement>('#map .aim')].map((a) => `${a.dataset.aim}>${a.dataset.foe}`).sort()).toEqual([...pairs].sort());
    expect(document.querySelectorAll(`#map .aimring[data-aimring="${at.provokes[0]}"]`).length).toBe(1);
    for (const el of safe) expect(document.querySelector(`#map .aim[data-aim="${el.dataset.move}"]`)).toBeNull();
    const arrow = document.querySelector(`#map .aim[data-aim="${step.dataset.move}"][data-foe="${at.provokes[0]}"]`)!;
    const ring = document.querySelector(`#map .aimring[data-aimring="${at.provokes[0]}"]`)!;
    expect(arrow.querySelector('polygon')).not.toBeNull();
    // Pointing at the space makes its own arrow, the ring and the enemy stand out.
    step.dispatchEvent(new MouseEvent('pointerenter'));
    expect(token.classList.contains('threat')).toBe(true);
    expect(arrow.classList.contains('on')).toBe(true);
    expect(ring.classList.contains('on')).toBe(true);
    step.dispatchEvent(new MouseEvent('pointerleave'));
    expect(token.classList.contains('threat')).toBe(false);
    expect(arrow.classList.contains('on')).toBe(false);
    expect(ring.classList.contains('on')).toBe(false);
    // The panel for the space says it too, and its button does not read like an ordinary move.
    step.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    expect(document.querySelector('.inspect .twarn b')!.textContent).toContain(`Moving here starts a fight with ${foe}`);
    const go = document.querySelector('.inspect [data-movehere]')!;
    expect(go.textContent).toContain('Move here and fight');
    expect(go.classList.contains('danger')).toBe(true);
    // Taking the step does start that fight.
    click(document.querySelector(`#map polygon.hex[data-move="${step.dataset.move}"]`));
    vi.advanceTimersByTime(3000);
    const kept: GameState = JSON.parse(localStorage.getItem('mw-save')!).state;
    expect(kept.combat).not.toBeNull();
    expect(kept.combat!.enemies.map((e) => e.hexKey)).toContain(at.provokes[0]);
    expect(`${kept.players[pid].q},${kept.players[pid].r}`).toBe(step.dataset.move);
    expect(document.querySelector('.combatscreen .cerow')).not.toBeNull();
  });

  it('is marked as an assault where the step walks into a defended place', async () => {
    const s = found.assault;
    expect(s).not.toBeNull();
    const reach = reachable(s);
    await open(s);
    const step = [...document.querySelectorAll<SVGElement>('#map polygon.hex.go[data-move]')].find((el) => reach.get(el.dataset.move!)!.assault)!;
    expect(step.classList.contains('fight')).toBe(true);
    hover(step);
    const warn = document.querySelector('#tip .twarn')!;
    expect(warn.querySelector('b')!.textContent).toMatch(/Moving here starts a fight: an assault on the (keep|mage tower|city)/);
    expect(warn.textContent).toContain('it costs 1 Reputation');
    // Face-down defenders are counted, never named.
    const hidden = (s.hexes[step.dataset.move!].garrison ?? []).filter((g) => !g.revealed).map((g) => ENEMY[g.enemyId].name);
    for (const name of hidden) expect(warn.textContent).not.toContain(name);
  });
});
