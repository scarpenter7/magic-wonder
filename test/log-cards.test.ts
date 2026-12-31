// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, ENEMY, Game, SKILL, SPELLS, TACTICS, UNIT, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState } from '../src/engine';
import { actionText, logParts, logText, logWords } from '../src/ui/text';
import { orcFight } from './orcfight';

// "The logs should show every single card played by the player", and pointing at a card's name there brings up the card,
// as in the offers (Sam, 2026-12-28).
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const logged = () => $('.log')!.innerHTML.split('<br>').map((l) => { const d = document.createElement('div'); d.innerHTML = l; return d.textContent!; });

function position(arrange: (s: GameState) => void = () => undefined): GameState {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  arrange(s);
  return s;
}
async function show(state: GameState, log: string[] = [], more: object = {}): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state, log, ai: { playouts: 120, maxMs: 800 }, ...more }));
  await import('../src/ui/main');
}

describe('the log names every card played, and shows it on pointing', () => {
  const hero = (hand: string[], more: Partial<GameState['players'][number]> = {}) => position((s) => { Object.assign(s.players[0], { hand, crystals: { red: 3, blue: 3, green: 3, white: 3 }, ...more }); });
  const plays = (s: GameState, id: string) => legalActions(s).filter((a): a is Extract<Action, { type: 'playCard' }> => a.type === 'playCard' && s.players[0].hand[a.handIndex] === id);
  const said = (s: GameState, id: string, mode: string) => logWords(logText(plays(s, id).find((a) => a.mode === mode)!, s), s);

  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
  });

  // (First, while no page of an earlier test listens for the pointer too.)
  it('shows the same card as the offers do on pointing at the name', async () => {
    const s = hero(['march', 'rage']);
    await show(s, ['Sam: March (basic): Move 2', 'Sam: Peasants: get Attack 2']);
    const [unit, card] = [...document.querySelectorAll<HTMLElement>('.log .cardname')];
    expect([unit.textContent, card.textContent]).toEqual(['Peasants', 'March']);
    const point = (el: Element) => el.dispatchEvent(Object.assign(new MouseEvent('pointermove', { bubbles: true, clientX: 5, clientY: 5 }), { pointerType: 'mouse' }));
    point(card);
    vi.advanceTimersByTime(400);
    expect($('#tip .face.big .cname')!.textContent).toBe('March');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    point(unit);
    vi.advanceTimersByTime(400);
    expect($('#tip .face.ucard.big')!.textContent).toContain('Peasants');
  });

  it('for its basic effect, its strong one and sideways, by night\'s name for a Spell cast strong', () => {
    const s = hero(['tranquility', 'march', 'rage']);
    expect(said(s, 'tranquility', 'basic')).toMatch(/^Tranquility \(basic\): /);
    expect(said(s, 'march', 'strong')).toMatch(/^March \(strong\): pay .*Move 4$/);
    expect(said(s, 'rage', 'sidewaysMove')).toBe('Rage (sideways): Move 1');
    const spell = SPELLS.find((x) => x.nightName === 'Mass Expose')!;
    const night = structuredClone(orcFight());
    night.combat!.phase = 'ranged'; night.combat!.nightRules = true; night.time = 'night';
    night.players[0].hand = [spell.id]; night.players[0].blackTokens = 2 as never;
    const cast = { type: 'playCard', handIndex: 0, mode: 'strong', ops: [] } as unknown as Action;
    expect(logText(cast, night)).toBe('Mass Expose (strong): no effect');
    expect(logParts(logText(cast, night), night)[0]).toEqual({ text: 'Mass Expose', card: spell.id });
  });

  it('names the card it is played with or for, in and out of a fight, for every play there is', () => {
    let seen = 0;
    const check = (s: GameState) => {
      for (const a of legalActions(s)) {
        if (a.type !== 'playCard') continue;
        const hand = s.players[currentPlayerId(s)!].hand;
        const id = hand[a.handIndex];
        const parts = logParts(logText(a, s), s);
        expect(parts[0].card, logText(a, s)).toBe(id);
        expect(parts[1].text).toMatch(/^ \((basic|strong|sideways)\): /);
        const rest = hand.filter((_, i) => i !== a.handIndex);
        for (const o of a.ops) if ((o.op === 'discard' || o.op === 'playExtra' || o.op === 'throwAway') && CARDS[rest[o.handIndex]] && rest[o.handIndex] !== 'wound') { seen++; expect(parts.slice(1).some((x) => x.card), logText(a, s)).toBe(true); }
        expect(logWords(logText(a, s), s)).not.toMatch(/[{}|]/);
      }
    };
    check(hero(['improvisation', 'concentration', 'rage', 'march', 'threaten']));
    check(hero(['decompose', 'maximal-effect', 'determination', 'wound'].filter((id) => CARDS[id])));
    check(orcFight());
    check(orcFight('Attack'));
    expect(seen).toBeGreaterThan(5);
  });

  it('takes nothing else for a card: no Skill, Tactic or monster, and no hero named like one', () => {
    const s = position();
    for (const x of [...Object.values(SKILL), ...TACTICS.day, ...TACTICS.night, ...Object.values(ENEMY)]) expect(logParts(`Sam: ${x.name}: something`, s), x.name).toEqual([{ text: `Sam: ${x.name}: something` }]);
    const named = structuredClone(s);
    named.players[0].name = 'Rage';
    expect(logParts('Rage: March (basic): Move 2', named)).toEqual([{ text: 'Rage: ' }, { text: 'March', card: 'march' }, { text: ' (basic): Move 2' }]);
    // A Unit that shares its name with a monster is known by its mark.
    const twin = Object.values(UNIT).find((u) => Object.values(ENEMY).some((e) => e.name === u.name))!;
    const own = structuredClone(s);
    own.players[0].units = [{ id: twin.id, spent: false, wounds: 1 } as never];
    expect(logParts(logText({ type: 'healUnit', unit: 0 } as Action, own), own)).toEqual([{ text: 'Heal ' }, { text: twin.name, unit: twin.id }]);
    expect(actionText({ type: 'healUnit', unit: 0 } as Action, own)).toBe(`Heal ${twin.name}`);
  });

  it('writes the name as cards are played, and into lines an older page kept without it', async () => {
    const start = hero(['march', 'stamina', 'rage'], { deck: [] });
    const a = plays(start, 'march').find((x) => x.mode === 'basic')!;
    const mid = applyAction(start, a).state;
    const b = plays(mid, 'stamina').find((x) => x.mode === 'basic')!;
    const now = applyAction(mid, b).state;
    const old = (x: Action, s: GameState) => actionText(x, s);
    const steps = [{ action: a, text: old(a, start), cardId: 'march' }, { action: b, text: old(b, mid), cardId: 'stamina' }];
    expect(steps.map((x) => x.text)).toEqual(['Basic: Move 2', 'Basic: Move 2']);
    await show(now, ['Sam: Basic: Move 2', 'Sam: End turn', 'Sam: Basic: Move 2', 'Sam: Basic: Move 2'], { turns: [{ pid: 0, round: 1, start, steps, open: true }] });
    expect(logged()).toEqual(['Sam: Stamina (basic): Move 2', 'Sam: March (basic): Move 2', 'Sam: End turn', 'Sam: Basic: Move 2']);
    click($('.hand .card .sidetab'));
    click($('.sidemenu button'));
    vi.advanceTimersByTime(2000);
    expect(logged()[0]).toMatch(/^Sam: Rage \(sideways\): (Move|Influence) 1$/);
  });
});
