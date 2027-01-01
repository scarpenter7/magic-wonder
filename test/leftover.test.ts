// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type Action, type GameState, type Player } from '../src/engine';
import { dieUses, healUses, influenceUses, leftover, manaUses, moveUses, type Left } from '../src/ui/leftover';

// "When ending turn, if there are leftover movement or influence, display a warning panel and ask for confirmation."
// (Sam, 2026-12-29). And of panels: "try to think about what would be useful for the user to know before making
// decisions" (2026-12-30): it says what is left, and what that could still do from here. Then (2026-12-30): "add to it any
// leftover heal points that haven't been used. Add anything to that warning that includes things that haven't been spent
// that will disappear at the end of your turn (like mana too)".

/** Sam's turn, a card played and the turn's Source die used. */
function turn(tweak: (p: Player, s: GameState) => void = () => undefined, time: 'day' | 'night' = 'day'): GameState {
  let s = createGame({ seed: 7, players: [{ name: 'Sam', hero: 'Tovak', controller: 'human' }, { name: 'Bo', hero: 'Goldyx', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.time = time;
  s.turnIndex = s.turnOrder.indexOf(0);
  Object.assign(s.players[0], { hand: ['march', 'stamina', 'rage'], deck: ['march', 'stamina', 'promise', 'march', 'stamina', 'rage'], discard: [], units: [], skills: [], cardsUsed: 1, actionsTaken: 1, diceUsed: 1, movePoints: 0, influencePoints: 0 });
  Object.assign(s.players[1], { q: 0, r: -1 });
  tweak(s.players[0], s);
  return s;
}
/** The hero at a village, with these Units for hire. */
const village = (more: (p: Player, s: GameState) => void) => turn((p, s) => {
  Object.assign(s.hexes[`${p.q},${p.r}`], { site: 'village' });
  s.offers.units = ['peasants', 'foresters'];
  more(p, s);
});
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
const click = (el: Element | null | undefined, more: MouseEventInit = {}) => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...more })); };
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const mine = () => saved().players[0];
const end = () => [...document.querySelectorAll('.turnbox [data-act]')].find((b) => /Finish actions|End turn|End your last turn|Level up|Announce/.test(b.textContent!));
const warning = () => document.querySelector<HTMLElement>('[data-leftover]');
const title = () => warning()!.querySelector('.phead2 b')!.textContent;
const uses = (what: 'move' | 'influence' | 'heal' | 'mana' | 'dice' | 'ready') => [...warning()!.querySelectorAll(`[data-left="${what}"] li`)].map((x) => x.textContent!);
const anyway = () => warning()!.querySelector('[data-leaveanyway]');
const keep = () => warning()!.querySelector('[data-keepplaying]');

beforeEach(() => {
  document.body.innerHTML = '<div id="app"></div>';
  vi.useFakeTimers();
  vi.resetModules();
  localStorage.clear();
});

describe('Move or Influence left over as the turn ends', () => {
  it('is asked about before the actions are finished; Keep playing changes nothing', async () => {
    await show(turn((p) => { p.movePoints = 3; p.influencePoints = 2; }));
    expect(warning()).toBeNull();
    click(end());
    expect(title()).toBe('You still have Move 3 and Influence 2');
    expect(saved().endOfTurn).toBeNull();
    // The spaces in reach stay lit beside it.
    expect(warning()!.parentElement!.matches('.side')).toBe(true);
    expect(document.querySelectorAll('#map [data-move], #map [data-walk]').length).toBeGreaterThan(0);
    click(keep());
    expect(warning()).toBeNull();
    expect(mine()).toMatchObject({ movePoints: 3, influencePoints: 2 });
    expect(saved().endOfTurn).toBeNull();
  });

  it('ends the turn at the second word, is not asked again at End turn, and Undo still takes it back', async () => {
    await show(turn((p) => { p.movePoints = 3; }));
    click(end());
    expect(anyway()!.textContent).toContain('Finish actions anyway');
    // It is the very action the turn box offers, and its padlock says the same.
    expect(anyway()!.getAttribute('data-act')).toBe(end()!.getAttribute('data-act'));
    expect(!!anyway()!.querySelector('.lock')).toBe(!!end()!.querySelector('.lock'));
    expect(warning()!.querySelector('.psum')!.textContent).toBe('Undo can still take this back until you end your turn');
    click(anyway());
    expect(saved().endOfTurn).not.toBeNull();
    expect(mine().movePoints).toBe(0);
    expect(warning()).toBeNull();
    click(document.getElementById('undo'));
    expect(mine().movePoints).toBe(3);
    expect(warning()).toBeNull();
    // Asked afresh the next time, and then the last End turn goes through at once.
    click(end());
    click(anyway());
    click(end());
    expect(warning()).toBeNull();
    expect(saved().turnOrder[saved().turnIndex]).toBe(1);
  });

  it('makes the same move as ever: nothing about the warning is in the game', async () => {
    const s = turn((p) => { p.movePoints = 3; });
    await show(s);
    click(end());
    click(anyway());
    expect(saved()).toEqual(JSON.parse(JSON.stringify(applyAction(s, { type: 'endTurn' }).state)));
  });

  it('says nothing where nothing is left', async () => {
    await show(turn());
    click(end());
    expect(warning()).toBeNull();
    expect(saved().endOfTurn).not.toBeNull();
  });

  it('Esc keeps playing; Enter does not end the turn', async () => {
    await show(turn((p) => { p.movePoints = 3; }));
    click(end());
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(warning()).not.toBeNull();
    expect(saved().endOfTurn).toBeNull();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(warning()).toBeNull();
    expect(mine().movePoints).toBe(3);
  });

  it('the second click of a double click answers nothing', async () => {
    await show(turn((p) => { p.movePoints = 3; }));
    const spot = { detail: 1, clientX: 500, clientY: 500 };
    click(end(), spot);
    click(anyway(), { ...spot, detail: 2 });
    expect(warning()).not.toBeNull();
    expect(saved().endOfTurn).toBeNull();
    click(keep(), { ...spot, detail: 2 });
    expect(warning()).not.toBeNull();
    vi.advanceTimersByTime(600);
    click(anyway(), spot);
    expect(saved().endOfTurn).not.toBeNull();
  });

  it('goes away when a card is taken up instead', async () => {
    await show(turn((p) => { p.movePoints = 3; p.hand = ['improvisation', 'march', 'rage']; }));
    click(end());
    click(document.querySelector('.hand .card[data-cardid="improvisation"] .zone.basic'));
    expect(warning()).toBeNull();
    expect(document.querySelector('.cardpanel')).not.toBeNull();
  });

  it('is not asked in a replay or of a computer player', async () => {
    const s = turn((p) => { p.movePoints = 3; p.controller = 'ai'; });
    await show(s);
    vi.advanceTimersByTime(4000);
    expect(warning()).toBeNull();
  });
});

describe('what it says can still be done', () => {
  const sayMove = (s: GameState) => moveUses(s, legalActions(s));

  it('names the places in reach and what exploring costs', () => {
    const s = turn((p) => { p.movePoints = 9; });
    const said = sayMove(s).join('. ');
    expect(said).toMatch(/spaces are in reach, lit on the map/);
    expect(said).toMatch(/Among them: .*\(\d+ Move\)/);
  });

  it('with too little for any step, says how much more would do and where it could come from', () => {
    const s = turn((p) => { p.movePoints = 1; });
    expect(legalActions(s).some((a) => a.type === 'move')).toBe(false);
    expect(sayMove(s)).toEqual([expect.stringMatching(/^Not enough for the next space: \d more Move would do, and a card can still add some$/)]);
    const bare = turn((p) => { p.movePoints = 1; p.hand = []; });
    expect(sayMove(bare)).toEqual([expect.stringMatching(/^Not enough for the next space: \d more Move would do$/)]);
  });

  it('names the Units that can be paid for, and healing for a Wound', async () => {
    await show(village((p) => { p.influencePoints = 5; p.hand.push('wound'); }));
    click(end());
    expect(uses('influence')).toEqual(['Recruit Peasants (4) or Foresters (5)', 'Buy healing: 3 Influence a point · 1 Wound to heal']);
  });

  it('says why nothing can be bought, and that a card could still help', async () => {
    await show(village((p) => { p.influencePoints = 2; }));
    click(end());
    expect(uses('influence')).toEqual(['Recruit: needs 4 Influence (you have 2)', 'Buy healing: no Wounds to heal', 'A card can still add Influence']);
  });

  it('away from everybody, says that there is nobody to deal with', () => {
    const s = turn((p) => { p.influencePoints = 4; });
    expect(influenceUses(s, legalActions(s), null)).toEqual(['There is nobody here to deal with']);
  });

  it('counts Influence as the counter shows it: Reputation in, and nothing below 1', async () => {
    await show(village((p) => { p.influencePoints = 3; p.reputation = 3; }));
    click(end());
    expect(title()).toBe('You still have Influence 4');
  });
  it('does not ask where a bad Reputation leaves nothing, nor for a good one alone', async () => {
    await show(village((p) => { p.influencePoints = 1; p.reputation = -5; }));
    click(end());
    expect(warning()).toBeNull();
    vi.resetModules();
    document.body.innerHTML = '<div id="app"></div>';
    await show(village((p) => { p.reputation = 5; }));
    click(end());
    expect(warning()).toBeNull();
  });
});

describe('when it is asked', () => {
  const asks = (s: GameState, a: Action) => leftover(a, s, legalActions(s), s.players[0].influencePoints, () => null);
  const END: Action = { type: 'endTurn' };
  const ANNOUNCE: Action = { type: 'announceEndOfRound' };

  it('announcing the end of the Round also ends the turn, and loses what a Skill had brought', async () => {
    const s = turn((p) => { p.deck = []; p.cardsUsed = p.actionsTaken = 0; p.movePoints = 2; });
    expect(asks(s, ANNOUNCE)).toMatchObject({ move: 2, influence: 0 });
    await show(s);
    click(end());
    expect(anyway()!.textContent).toContain('Announce anyway');
    expect(anyway()!.querySelector('.lock')).not.toBeNull();
    expect(saved().endAnnouncedBy).toBeNull();
    click(anyway());
    expect(saved().endAnnouncedBy).toBe(0);
  });

  it('but not where announcing is all that is left to do', () => {
    const s = turn((p) => { p.deck = []; p.hand = []; p.cardsUsed = p.actionsTaken = 0; p.movePoints = 2; });
    expect(legalActions(s)).toEqual([ANNOUNCE]);
    expect(asks(s, ANNOUNCE)).toBeNull();
  });

  it('not after a rest or the turn\'s action, when the points are of no more use', () => {
    expect(asks(turn((p) => { p.movePoints = 2; p.rested = true; }), END)).toBeNull();
    expect(asks(turn((p) => { p.movePoints = 2; p.actionDone = true; }), END)).toBeNull();
    expect(asks(turn((p) => { p.movePoints = 2; }), END)).toMatchObject({ move: 2, influence: 0 });
    // Dealing with the locals leaves Influence that can still be spent.
    expect(asks(turn((p) => { p.influencePoints = 2; p.interacted = true; }), END)).toMatchObject({ move: 0, influence: 2 });
  });

  it('never for anything but the end of the turn', () => {
    const s = turn((p) => { p.movePoints = 9; p.influencePoints = 9; });
    for (const a of legalActions(s)) if (a.type !== 'endTurn') expect(asks(s, a), a.type).toBeNull();
  });
});

describe('Healing, mana and what was made ready', () => {
  const END: Action = { type: 'endTurn' };
  const noDeal = () => null;
  const asked = (s: GameState): Left | null => leftover(END, s, legalActions(s), s.players[0].influencePoints, noDeal);
  const ready = (s: GameState): Record<string, string> => Object.fromEntries((asked(s)?.ready ?? []).map((x) => [x.name, x.text]));
  const unit = (id: string, more: Partial<Player['units'][number]> = {}) => ({ id, spent: false, wounds: 0, damaged: false, ...more });
  const manaSaid = (s: GameState): string[] => manaUses(s, legalActions(s), asked(s)!.mana).map((x) => `${x.colors.join('+')}: ${x.text}`);
  /** A rampaging orc next to the hero, to challenge. */
  const orc = (p: Player, s: GameState): void => { const h = s.hexes[`${p.q + 1},${p.r}`]; Object.assign(h, { terrain: 'plains', rampaging: 'orc', enemy: 'prowlers' }); delete h.site; };

  it('all of it stands in one warning, each with what it could still do, and one word ends the turn', async () => {
    await show(turn((p) => { Object.assign(p, { movePoints: 2, healPoints: 2, units: [unit('peasants', { wounds: 1 })] }); p.hand.push('wound'); p.tokens.red = 1; p.tokens.green = 2; }));
    click(end());
    expect(title()).toBe('You still have Move 2, Healing 2 and 3 mana');
    expect(warning()!.querySelector('.phead2 small')!.textContent).toBe('What you do not use is lost when you finish your actions. Crystals are kept.');
    expect(uses('heal')).toEqual(['1 Wound in your hand can be healed, for 1 Healing', 'Peasants (1 Healing) can be healed']);
    expect(uses('mana')).toEqual(['Red: nothing you have can use it now', 'Green: can power March']);
    expect(warning()!.querySelectorAll('[data-left="mana"] .leftgems .mana').length).toBe(2);
    expect(document.querySelectorAll('[data-leaveanyway]').length).toBe(1);
    click(anyway());
    expect(saved().endOfTurn).not.toBeNull();
    expect(mine()).toMatchObject({ movePoints: 0, healPoints: 0, tokens: { red: 0, green: 0 } });
    // Undo brings all of it back.
    click(document.getElementById('undo'));
    expect(mine()).toMatchObject({ movePoints: 2, healPoints: 2, tokens: { red: 1, green: 2 } });
  });

  it('Healing and mana are asked about after a fight or a rest too, when Move and Influence are not', async () => {
    for (const how of ['actionDone', 'rested'] as const) {
      const s = turn((p) => { Object.assign(p, { movePoints: 2, influencePoints: 2, healPoints: 1, [how]: true }); p.tokens.white = 1; });
      expect(asked(s)).toEqual({ move: 0, influence: 0, heal: 1, mana: { white: 1 }, dice: 0, ready: [] });
    }
    await show(turn((p) => { Object.assign(p, { healPoints: 1, actionDone: true }); p.hand.push('wound'); }));
    click(end());
    expect(title()).toBe('You still have Healing 1');
    expect(uses('heal')).toEqual(['1 Wound in your hand can be healed, for 1 Healing']);
  });

  it('crystals are kept, and so is a stolen die: neither is asked about', () => {
    expect(asked(turn((p, s) => { p.crystals.red = 2; p.stolenDie = 0; s.source[0].takenBy = p.id; }))).toBeNull();
  });

  it('says so where Healing has no use, and how much a Unit would need', () => {
    const heal = (s: GameState) => healUses(s, legalActions(s));
    expect(heal(turn((p) => { p.healPoints = 1; }))).toEqual(['You have no Wounds in hand and no wounded Units']);
    expect(heal(turn((p) => { p.healPoints = 1; p.units = [unit('utem-guardsmen', { wounds: 1 })]; }))).toEqual(['Healing Utem Guardsmen takes 2 (you have 1)']);
    expect(heal(turn((p) => { p.healPoints = 1; p.units = [unit('utem-guardsmen', { wounds: 1 })]; p.hand.push('tranquility'); }))).toEqual(['Healing Utem Guardsmen takes 2 (you have 1); a card can still add some']);
    // Golden Grail pays for each point spent.
    expect(heal(turn((p) => { p.healPoints = 2; p.healFame = 2; p.hand.push('wound', 'wound'); }))).toEqual(['2 Wounds in your hand can be healed, for 1 Healing each', 'Each point spent also brings 1 Fame']);
  });

  it('says what each color of mana could power, and that Crystallize would keep it', () => {
    expect(manaSaid(turn((p) => { p.tokens.blue = 1; p.tokens.red = 1; p.hand = ['stamina', 'crystallize']; }))).toEqual(['red: can become a crystal with Crystallize', 'blue: can power Stamina; can become a crystal with Crystallize']);
    expect(manaSaid(turn((p) => { p.tokens.red = 1; p.tokens.white = 1; p.hand = []; }))).toEqual(['red+white: nothing you have can use it now']);
  });

  it('gold at night and black by day are of no use, and gold by day stands for any color', () => {
    expect(manaSaid(turn((p) => { p.goldTokens = 1; }, 'night'))).toEqual(['gold: gold mana is of no use at night']);
    expect(manaSaid(turn((p) => { p.blackTokens = 1; }))).toEqual(['black: black mana is of no use by day']);
    expect(manaSaid(turn((p) => { p.goldTokens = 1; p.hand = ['march', 'stamina']; }))).toEqual(['gold: can power March or Stamina']);
  });

  it('while a fight can still start, says what the mana could power in it', () => {
    const hand = ['rage'];
    expect(manaSaid(turn((p) => { p.tokens.red = 1; p.hand = [...hand]; }))).toEqual(['red: nothing you have can use it now']);
    expect(manaSaid(turn((p, s) => { p.tokens.red = 1; p.hand = [...hand]; orc(p, s); }))).toEqual(['red: in a fight, can power Rage']);
    expect(manaSaid(turn((p, s) => { p.tokens.red = 1; p.hand = [...hand]; p.actionDone = true; orc(p, s); }))).toEqual(['red: nothing you have can use it now']);
  });

  it('a flight not made is named, with how many spaces it can land on, until the hero cannot move', () => {
    const flight: Player['flight'] = { max: 2, cost: 'skill' };
    expect(ready(turn((p) => { p.flight = flight; }))).toEqual({ Flight: expect.stringMatching(/^\d+ spaces to land on, lit on the map$/) });
    expect(asked(turn((p) => { p.flight = flight; p.interacted = true; }))).toBeNull();
    expect(asked(turn((p) => { p.flight = flight; p.actionDone = true; }))).toBeNull();
  });

  it('what only a fight can use is named while one can start, and not otherwise', () => {
    const set = (p: Player): void => { Object.assign(p, { ambush: { attack: 1, block: 2 }, agility: { ranged: false }, diplomacy: 'physical', unitsResistAll: true, gloryAll: true, units: [unit('peasants')] }); };
    expect(asked(turn(set))).toBeNull();
    expect(Object.keys(ready(turn((p, s) => { set(p); orc(p, s); })))).toEqual(['Ambush', 'Agility', 'Diplomacy', 'Altem Guardians', 'Banner of Glory']);
    expect(asked(turn((p, s) => { set(p); orc(p, s); p.actionDone = true; }))).toBeNull();
    // Leadership and Deadly Aim are made ready within a fight only, so nothing is left for them after it.
    expect(asked(turn((p) => { p.unitBoost = { block: 3, attack: 2, ranged: 1 }; p.cardAttackBonus = { ranged: 1, melee: 2 }; p.actionDone = true; }))).toBeNull();
  });

  it('a cheaper recruit is named where a Unit can be had, and not elsewhere', async () => {
    const cheap = (p: Player): void => { p.recruitDiscount = { amount: 2, reputation: -1 }; p.courtesyFame = 1; p.recruitReputation = 1; };
    expect(asked(turn(cheap))).toBeNull();
    await show(village((p) => { cheap(p); p.influencePoints = 2; }));
    click(end());
    expect(title()).toBe('You still have Influence 2 and 3 unused effects');
    expect(uses('ready')).toEqual(['Ruthless Coercion: the next Unit costs 2 less Influence, and Reputation \u22121', 'Heroic Tale: each Unit you recruit this turn brings Reputation +1', 'Noble Manners: dealing with the locals here brings Fame +1']);
  });

  it('what waits for the next step or card is named while there is one', () => {
    const next = (p: Player): void => { p.terrain.once = { by: 1, min: 2 }; p.moveBonus = { persistent: false }; p.harvest = 1; };
    expect(Object.keys(ready(turn(next)))).toEqual(['Druidic Paths', 'Tirelessness', 'Savage Harvesting']);
    expect(asked(turn((p) => { next(p); p.hand = []; }))).toBeNull();
    expect(ready(turn((p) => { p.sidewaysBoost = { value: 2, advancedValue: 3 }; }))).toEqual({ 'Sideways card': 'the next card played sideways gives 2 in place of 1' });
    expect(ready(turn((p) => { p.learning = { cost: 6, to: 'discard' }; }))).toEqual({ Learning: 'an Advanced Action for 6 Influence, wherever you are (you have 0)' });
    expect(Object.keys(ready(turn((p) => { p.shapeshift = true; })))).toEqual(['Shapeshift']);
  });

  it('endless mana is named where something can use it, after a rest too', () => {
    const more = (p: Player, s: GameState): void => { p.endless = ['green']; s.source.forEach((d) => { d.color = 'green'; }); };
    expect(ready(turn((p, s) => { more(p, s); }))).toEqual({ 'Endless green mana': expect.any(String) });
    expect(asked(turn((p, s) => { more(p, s); p.hand = []; }))).toBeNull();
    expect(Object.keys(ready(turn((p, s) => { more(p, s); p.rested = true; p.hand = ['tranquility', 'wound']; })))).toEqual(['Endless green mana']);
  });

  // Sam, 2026-12-31: "The end game warning forgot to mention that I also have another source die available to use".
  const source = (s: GameState, ...colors: string[]): void => { s.players[0].diceUsed = 0; s.source = colors.map((color) => ({ color, takenBy: null, noReroll: false })) as GameState['source']; };
  const dieSaid = (s: GameState): string[] => dieUses(s, legalActions(s)).map((x) => `${x.colors.join('+')}: ${x.text}`);

  it('names the Source die still to be used, as Sam met it: a black mana, the die left, blue and white lying free', async () => {
    await show(turn((p, s) => { p.blackTokens = 1; p.hand = ['stamina', 'rage']; source(s, 'blue', 'green', 'blue', 'white', 'white'); s.source[1].takenBy = 1; }, 'night'));
    click(end());
    expect(title()).toBe('You still have 1 mana and 1 Source die');
    expect(warning()!.querySelector('[data-left="dice"] .ask')!.textContent).toMatch(/^1 Source die you can still use/);
    expect(uses('dice')).toEqual(['Blue: can power Stamina', 'White: nothing you have can use it now']);
    expect(uses('mana')).toEqual(['Black: nothing you have can use it now']);
    // The same number as the Source itself shows.
    expect(document.querySelector('.srcbox')!.textContent).toContain('1 left');
  });

  it('a die alone brings the warning up only where something could use it now', () => {
    expect(asked(turn((p, s) => { p.hand = ['stamina']; source(s, 'white', 'red'); }))).toBeNull();
    expect(asked(turn((p, s) => { p.hand = ['rage']; source(s, 'red'); orc(p, s); }))).toBeNull();
    expect(asked(turn((p, s) => { p.hand = ['stamina']; source(s, 'white', 'blue'); }))).toMatchObject({ move: 0, mana: {}, dice: 1, ready: [] });
    // After a rest or a fight as well: a card that heals can still take it.
    expect(asked(turn((p, s) => { p.hand = ['tranquility', 'wound']; p.actionDone = true; source(s, 'green'); }))).toMatchObject({ dice: 1 });
    expect(asked(turn((p, s) => { p.hand = ['stamina']; p.actionDone = true; source(s, 'blue'); }))).toBeNull();
  });

  it('counts the dice as the Source does: used, more by Mana Draw, held back, or ruled out', () => {
    const at = (more: (p: Player, s: GameState) => void) => asked(turn((p, s) => { p.hand = ['stamina']; p.movePoints = 1; source(s, 'blue', 'blue', 'blue', 'blue'); more(p, s); }))!;
    expect(at(() => undefined).dice).toBe(1);
    expect(at((p) => { p.diceUsed = 1; }).dice).toBe(0);
    expect(at((p) => { p.extraDice = 1; })).toMatchObject({ dice: 2, ready: [] });
    expect(at((_p, s) => { s.center.freeze = 1; }).dice).toBe(0);
    expect(at((p, s) => { s.center.freeze = 1; p.extraDice = 1; }).dice).toBe(1);
    expect(at((p) => { p.diceLocked = true; }).dice).toBe(0);
    expect(at((_p, s) => { s.source.forEach((d) => { d.takenBy = 1; }); }).dice).toBe(0);
  });

  it('gold and black dice: gold by day only, black by night only, and both for any color under a Mana Storm', () => {
    const with2 = (more: (p: Player) => void = () => undefined) => (p: Player, s: GameState): void => { p.hand = ['stamina', 'march']; source(s, 'gold', 'black'); more(p); };
    expect(dieSaid(turn(with2()))).toEqual(['gold: can power Stamina or March', 'black: black mana is of no use by day']);
    expect(dieSaid(turn(with2(), 'night'))).toEqual(['gold: gold mana is of no use at night', 'black: nothing you have can use it now']);
    expect(dieSaid(turn(with2((p) => { p.stormDice = true; p.extraDice = 3; }), 'night'))).toEqual(['gold+black: can power Stamina or March']);
  });

  it('what pays off by the end of the turn itself is not asked about', () => {
    expect(asked(turn((p) => { Object.assign(p, { crystalsReturn: true, shedWounds: true, timeBending: true, tempo: [{ card: 'march', where: 'top' }], spaceBending: true, goldAnytime: true }); }))).toBeNull();
  });
});
