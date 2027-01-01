// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState, type Player } from '../src/engine';
import { decisionPath, distinct, openingPath } from '../src/ui/choices';
import { optionLists } from '../src/ui/options';
import { panelView, type PanelView } from '../src/ui/panel';
import { closed, go, option, panel, pick, tips } from './panel';

// Arcane Disguise: "This should show what my reputation is so I can more easily make the decision that's better"
// (Sam, 2027-01-01). The Reputation and what it does now stand above the question; each answer says what it comes to.

const SKILL_ID = 'krang-arcane-disguise';
const INFLUENCE = 'Influence 2';
const IGNORE = /Reputation is ignored/;

/** `who` stands in a village (or where `tweak` puts them) with Arcane Disguise face up. */
function at(tweak: (p: Player, s: GameState) => void, who = 0): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(who);
  Object.assign(s.players[who], { hand: ['march'], units: [], skills: [{ id: SKILL_ID, flipped: false }], q: 1, r: 0 });
  Object.assign(s.hexes['1,0'], { site: 'village', enemy: undefined, rampaging: undefined });
  s.offers.units = ['peasants'];
  tweak(s.players[who], s);
  return s;
}
const uses = (s: GameState): Extract<Action, { type: 'useSkill' }>[] => legalActions(s).filter((a): a is Extract<Action, { type: 'useSkill' }> => a.type === 'useSkill' && a.skill === SKILL_ID);
function view(s: GameState): PanelView {
  const acts = uses(s);
  return panelView(distinct(acts.map((a, index) => ({ a, index, text: '', path: decisionPath(a, s), lists: optionLists(a, s) })), s), openingPath(acts, s)!, s);
}
/** The line at the top on Reputation, and the line under each of the two answers. */
const read = (s: GameState): string[] => { const v = view(s); return [v.tips.find((t) => t.includes('Reputation'))!, ...v.steps[0].options.map((o) => o.cost)]; };
/** The Influence an answer says there would be. */
const total = (line: string): number => Number(/would have (-?\d+) Influence/.exec(line)![1]);

describe('what Arcane Disguise says of the Reputation', () => {
  it('a bad one: what it takes, and what each answer comes to', () => {
    expect(read(at((p) => { p.reputation = -5; p.influencePoints = 3; }))).toEqual([
      'Your Reputation -5 takes 3 Influence when you first deal with locals this turn',
      'With locals here you would have 2 Influence so far (3 + 2 - 3 for Reputation)',
      'With locals here you would have 3 Influence so far',
    ]);
  });

  it('a good one: ignoring it loses what it adds', () => {
    expect(read(at((p) => { p.reputation = 4; p.influencePoints = 3; }))).toEqual([
      'Your Reputation +4 adds 2 Influence when you first deal with locals this turn. If it is ignored, it adds nothing',
      'With locals here you would have 7 Influence so far (3 + 2 + 2 for Reputation)',
      'With locals here you would have 3 Influence so far',
    ]);
  });

  it('none to speak of', () => {
    const [tip, take] = read(at((p) => { p.reputation = 0; }));
    expect(tip).toBe('Your Reputation 0 neither adds nor takes any Influence. Ignoring it changes nothing');
    expect(take).toBe('With locals here you would have 2 Influence so far');
  });

  it('at -7 Influence does not help: they refuse', () => {
    expect(read(at((p) => { p.reputation = -7; p.influencePoints = 3; }))).toEqual([
      'Your Reputation -7 makes locals refuse to deal with you, unless it is ignored',
      'Locals would still refuse to deal with you',
      'With locals here you would have 3 Influence so far',
    ]);
  });

  it('a hero who has dealt with locals this turn: it has counted already', () => {
    expect(read(at((p) => { p.reputation = -5; p.influencePoints = 3; p.interacted = true; }))).toEqual([
      'Your Reputation -5 has already counted this turn. Ignoring it now changes nothing',
      'You would have 5 Influence left to spend here',
      'Your Influence stays at 3',
    ]);
  });

  it("after the turn's action it no longer counts", () => {
    const s = at((p) => { p.reputation = -5; p.actionDone = true; });
    expect(read(s)).toEqual(["Your Reputation -5 no longer counts this turn: you can't deal with locals any more", 'Changes nothing any more this turn']);
    expect(view(s).steps[0].closed.map((x) => x.text)).toEqual([INFLUENCE]);
  });

  it('with no locals here: the Influence is lost by walking on, the Reputation stays ignored', () => {
    const s = at((p, g) => { p.reputation = -5; delete g.hexes['1,0'].site; });
    expect(read(s).slice(1)).toEqual(['No locals to deal with here, and this Influence is lost if you walk on', 'Still counts after you walk on, wherever you deal with locals this turn']);
  });

  it("in a city one's Shields there count too, whatever the Reputation", () => {
    const s = at((p, g) => { p.reputation = -4; p.influencePoints = 3; Object.assign(g.hexes['1,0'], { site: 'city', color: 'blue', owner: 0, garrison: [], shields: { 0: 2 } }); });
    expect(read(s).slice(1)).toEqual(['With locals here you would have 5 Influence so far (3 + 2 - 2 for Reputation + 2 for your Shields)', 'With locals here you would have 5 Influence so far (3 + 2 for your Shields)']);
  });

  it('is that of the hero whose turn it is', () => {
    const s = at((p, g) => { p.reputation = 4; g.players[0].reputation = -7; }, 1);
    expect(currentPlayerId(s)).toBe(1);
    expect(read(s)[0]).toContain('Your Reputation +4 adds 2 Influence');
  });

  it('is what the rules then give, at every place on the track', () => {
    for (let reputation = -7; reputation <= 7; reputation++) {
      const s = at((p) => { p.reputation = reputation; p.influencePoints = 9; });
      for (const a of uses(s)) {
        const line = view(s).steps[0].options.find((o) => o.only!.a === a || JSON.stringify(o.only!.a) === JSON.stringify(a))!.cost;
        const next = applyAction(s, a).state;
        const hire = legalActions(next).find((x) => x.type === 'recruit');
        if (!hire) { expect(line, `${reputation}`).toBe('Locals would still refuse to deal with you'); continue; }
        const after = applyAction(next, hire).state.players[0];
        // (Peasants cost 4.)
        expect(after.influencePoints + 4, `${reputation}`).toBe(total(line));
      }
    }
  });
});

describe('on the screen', () => {
  beforeEach(() => { document.body.innerHTML = '<div id="app"></div>'; vi.useFakeTimers(); vi.resetModules(); localStorage.clear(); });
  const click = (el: Element | null | undefined): void => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); };
  const small = (what: string | RegExp): string => [...option(what).querySelectorAll('small')].map((x) => x.textContent).join(' / ');
  const open = async (s: GameState): Promise<void> => {
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
    await import('../src/ui/main');
    document.getElementById('ready')?.click();
    click(document.querySelector('.handtabs [data-handtab="skills"]'));
    click(document.querySelector('.tabcards [data-tabuse]'));
  };

  it('the panel shows it, with its icon, and both answers stay open', async () => {
    await open(at((p) => { p.reputation = -5; p.influencePoints = 3; }));
    expect(tips()[0]).toBe('Your Reputation -5 takes 3 Influence when you first deal with locals this turn');
    expect(panel()!.querySelectorAll('.ptips li:first-child svg, .ptips li:first-child img, .ptips li:first-child .ic').length).toBeGreaterThan(1);
    expect(small(INFLUENCE)).toContain('2 Influence so far (3 + 2 - 3 for Reputation)');
    expect(small(IGNORE)).toContain('3 Influence so far');
    expect(closed()).toEqual([]);
    pick(IGNORE);
    go();
    const me = (JSON.parse(localStorage.getItem('mw-save')!).state as GameState).players[0];
    expect([me.ignoreReputation, me.skills[0].flipped, me.influencePoints]).toEqual([true, true, 3]);
  });
});
