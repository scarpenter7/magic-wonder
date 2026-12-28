// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyAction, createGame, legalActions, type Action, type FightReport, type GameState, type Hex } from '../src/engine';
import { canon } from '../src/net/protocol';
import { fightLines } from '../src/ui/fightreport';

// The summary that closes a fight (Sam, 2026-12-26): monster by monster, what beating it brought and the Wounds it
// dealt, on a pop-up to confirm, in the turn's replay and in the log. (Online play: online-ui.test.ts.)

/** A turn for Goldyx (player 0), standing on plains with whatever the test puts round them. */
function table(setup: (s: GameState, here: Hex) => void, controllers: ('human' | 'ai')[] = ['human', 'ai']): GameState {
  let s = createGame({ seed: 3, players: controllers.map((controller, i) => ({ name: ['Sam', 'Bot'][i], hero: ['Goldyx', 'Tovak'][i], controller })) });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  s.time = 'day';
  Object.assign(s.players[0], { hand: ['rage', 'rage', 'rage', 'rage', 'rage'], deck: ['march', 'stamina', 'march', 'stamina', 'march'], discard: [], q: 0, r: 0 });
  for (const k of ['1,-1', '1,0']) Object.assign(s.hexes[k], { terrain: 'plains' });
  // (Not beside the other hero: when the portal becomes another place, two heroes could not both stand there.)
  Object.assign(s.players[1], { q: 0, r: -1 });
  setup(s, s.hexes['0,0']);
  return s;
}
const act = (s: GameState, pick: (a: Action) => boolean): GameState => {
  const a = legalActions(s).find(pick);
  if (!a) throw new Error(`not legal: ${pick}\n${legalActions(s).map((x) => JSON.stringify(x)).join('\n')}`);
  return applyAction(s, a).state;
};
const orcs = (...ids: string[]) => (s: GameState): void => { ids.forEach((enemy, i) => Object.assign(s.hexes[['1,-1', '1,0'][i]], { rampaging: 'orc', enemy, site: undefined })); };
const endPhase = (a: Action) => a.type === 'endPhase';
/** Fight on with this much physical Attack in hand from here, as if cards had given it. */
const armed = (s: GameState, n: number): GameState => { const t = structuredClone(s); t.combat!.points.melee.physical = n; return t; };
/** Every blow on the hero. */
const takeAll = (s: GameState): GameState => { let t = act(s, endPhase); while (t.combat?.phase === 'damage') t = act(t, (a) => a.type === 'assignDamage' && a.to < 0); return t; };
const brief = (r: FightReport) => r.enemies.map((e) => [e.enemyId, e.defeated, e.fame, e.reputation, e.hurt?.wounds ?? 0]);

describe('what a fight came to, as the rules pay it out', () => {
  it('tells rewards and Wounds apart by monster, and lets go of them when the turn ends', () => {
    let s = act(table(orcs('prowlers', 'cursed-hags')), (a) => a.type === 'challenge' && a.targets.length === 2);
    s = takeAll(act(s, endPhase));
    s = act(armed(s, 8), (a) => a.type === 'attack' && a.targets.length === 2);
    expect(s.combat).toBeNull();
    // Attack 4 and 3 against Armor 2: two Wounds each, the Hags' doubled by Poison into the discard pile.
    expect(brief(s.fought!)).toEqual([['cursed-hags', true, 3, 1, 2], ['prowlers', true, 2, 1, 2]].sort((a, b) => s.fought!.enemies.findIndex((e) => e.enemyId === a[0]) - s.fought!.enemies.findIndex((e) => e.enemyId === b[0])));
    expect(s.fought!.enemies.find((e) => e.enemyId === 'cursed-hags')!.hurt!.poison).toBe(2);
    expect(s.players[0].discard.filter((id) => id === 'wound').length).toBe(2);
    expect(s.fought).toMatchObject({ playerId: 0, site: null, otherFame: 0, otherWounds: 0, knockedOut: false, fellBack: false });
    expect(s.players[0].fame).toBe(5);
    expect(fightLines(s.fought!).sort()).toEqual(['Cursed Hags defeated: 3 Fame, 1 Reputation; took 2 Wounds in hand, 2 Wounds in the discard pile (Poison)', 'Prowlers defeated: 2 Fame, 1 Reputation; took 2 Wounds in hand']);
    expect(act(s, (a) => a.type === 'endTurn').fought).toBeUndefined();
  });

  it('counts the Wounds of a monster left standing, and no reward for it', () => {
    let s = act(table(orcs('prowlers')), (a) => a.type === 'challenge');
    s = act(takeAll(act(s, endPhase)), endPhase);
    expect(brief(s.fought!)).toEqual([['prowlers', false, 0, 0, 2]]);
    expect(fightLines(s.fought!)).toEqual(['Prowlers left standing; took 2 Wounds in hand']);
  });

  it('puts a Unit\'s Wound with the monster that dealt it, and a Unit destroyed by Paralyze too', () => {
    for (const [enemy, destroyed] of [['prowlers', false], ['medusa', true]] as const) {
      let s = act(table((t) => { orcs(enemy)(t); t.players[0].units = [{ id: 'peasants', spent: false, wounds: 0 } as never]; }), (a) => a.type === 'challenge');
      s = act(act(s, endPhase), endPhase);
      s = act(s, (a) => a.type === 'assignDamage' && a.to === 0);
      if (s.combat?.phase === 'damage') s = act(s, (a) => a.type === 'assignDamage' && a.to < 0);
      s = act(s, endPhase);
      expect(s.fought!.enemies[0].hurt!.units).toEqual([{ id: 'peasants', wounds: 1, destroyed }]);
      expect(s.fought!.enemies[0].hurt!.paralyzed).toBe(destroyed);
      expect(fightLines(s.fought!)[0]).toContain(destroyed ? 'Peasants: destroyed (Paralyze)' : 'Peasants: wounded');
    }
  });

  it('names the monster a Summoner called, and keeps its Wounds with the Summoner', () => {
    let s = act(table(orcs('orc-summoners')), (a) => a.type === 'challenge');
    s = act(s, endPhase);
    const called = s.combat!.enemies[0].summonedId!;
    s = act(takeAll(s), endPhase);
    expect(s.fought!.enemies[0].hurt!.summoned).toBe(called);
    expect(s.fought!.enemies[0].hurt!.wounds).toBeGreaterThan(0);
  });

  it('keeps apart what the place gives, what a card gave, and a Wound no monster dealt', () => {
    let s = act(table((t, here) => { here.site = 'den'; here.garrison = [{ enemyId: 'gargoyle', revealed: true }]; }), (a) => a.type === 'enterSite');
    s = structuredClone(act(s, endPhase));
    // A Banner of Fear's point of Fame, and a Wound a card cost.
    s.players[0].fame += 1;
    s.combat!.woundsTaken += 1;
    s = takeAll(s);
    s = act(armed(s, 20), (a) => a.type === 'attack');
    const r = s.fought!;
    expect(brief(r)).toEqual([['gargoyle', true, 4, 0, 3]]);
    expect([r.otherFame, r.otherWounds]).toEqual([1, 1]);
    const place = r.site!;
    expect([place.kind, place.won, place.rewards]).toEqual(['den', true, ['crystalRoll', 'crystalRoll']]);
    // The dice are rolled at the end of the turn (rules 8), so nothing of them is in the summary yet but that they come.
    expect(place.crystals.length + place.choose + place.fame).toBe(0);
    expect(s.players[0].fame).toBe(5);
    expect(fightLines(r)[1]).toMatch(/^Monster den conquered: two mana dice rolled for crystals, at the end of the turn$/);
  });

  it('says what a mage tower gives, and that a failed assault fell back', () => {
    const tower = (t: GameState) => { Object.assign(t.hexes['1,0'], { site: 'mageTower', garrison: [{ enemyId: 'monks', revealed: true }] }); t.players[0].movePoints = 9; };
    let s = act(table(tower), (a) => a.type === 'move' && a.q === 1 && a.r === 0);
    s = takeAll(act(s, endPhase));
    const lost = act(s, endPhase).fought!;
    expect([lost.site!.won, lost.fellBack, lost.site!.rewards]).toEqual([false, true, []]);
    const won = act(armed(s, 20), (a) => a.type === 'attack').fought!;
    expect([won.site!.won, won.fellBack, won.site!.rewards]).toEqual([true, false, ['spell']]);
    expect(fightLines(won)[1]).toBe('Mage tower conquered: a Spell to pick at the end of the turn');
  });
});

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const pop = () => document.querySelector('.fightpop');
const words = (el: Element | null | undefined) => el?.textContent!.replace(/\s+/g, ' ').trim();
const logged = () => document.querySelector('[data-fold="log"] .log')!.innerHTML.split('<br>').map((l) => { const d = document.createElement('div'); d.innerHTML = l; return d.textContent!; });
const saved = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;
const button = (re: RegExp) => [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => re.test(b.textContent ?? ''));
async function show(s: GameState): Promise<void> {
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, id: 'game1', created: 1, state: s, log: [], ai: { playouts: 20, maxMs: 100 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
async function reload(): Promise<void> {
  document.body.innerHTML = '<div id="app"></div>';
  vi.resetModules();
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
}
/** The Attack phase against two monsters, one of which has dealt two Wounds, with Attack enough for both. */
function brink(): GameState {
  let s = act(table(orcs('prowlers', 'diggers')), (a) => a.type === 'challenge' && a.targets.length === 2);
  s = structuredClone(act(s, endPhase));
  s.combat!.enemies.find((e) => e.enemyId === 'prowlers')!.blocked = true;
  // (A card was played for that Attack, so the turn owes none.)
  s.players[0].cardsUsed = 1;
  return armed(takeAll(s), 6);
}

describe('the summary on screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
    delete (globalThis as { claude?: unknown }).claude;
  });

  it('opens when the fight ends, by monster, waits to be confirmed, and stays read after a reload', async () => {
    await show(brink());
    expect(pop()).toBeNull();
    click(button(/^Defeat .* and /));
    const rows = [...pop()!.querySelectorAll('[data-foe]')].map(words);
    expect(rows.sort()).toEqual(['DiggersDefeated Rewards+2 Fame+1 Reputation Wounds taken2 Wounds in hand', 'ProwlersDefeated Rewards+2 Fame+1 Reputation Wounds takenNone']);
    expect(words(pop()!.querySelector('[data-total]'))).toBe('In all+4 Fame+2 Reputation2 Wounds');
    expect(pop()!.textContent).toContain('Enough Fame for Level 2');
    expect(logged().slice(0, 2).sort()).toEqual(['Sam: Diggers defeated: 2 Fame, 1 Reputation; took 2 Wounds in hand', 'Sam: Prowlers defeated: 2 Fame, 1 Reputation']);
    // Nothing else goes on under it, and a reload brings it back.
    const before = canon(saved());
    click(button(/Finish actions|Level up/));
    expect(canon(saved())).toBe(before);
    expect(pop()).not.toBeNull();
    await reload();
    expect(pop()).not.toBeNull();
    click(document.querySelector('[data-fightok]'));
    expect(pop()).toBeNull();
    await reload();
    expect(pop()).toBeNull();
    click(button(/Finish actions|Level up/));
    expect(canon(saved())).not.toBe(before);
  });

  it('goes with the blow when it is taken back, out of the log too, and comes again with it', async () => {
    await show(brink());
    click(button(/^Defeat .* and /));
    click(document.querySelector('[data-fightok]'));
    click(document.getElementById('undo'));
    expect(pop()).toBeNull();
    expect(document.querySelector('.combatscreen')).not.toBeNull();
    expect(logged().filter((l) => /defeated:/.test(l))).toEqual([]);
    click(button(/^Defeat .* and /));
    expect(pop()).not.toBeNull();
    expect(logged().filter((l) => /defeated:/.test(l)).length).toBe(2);
  });

  it('shows in the replay of the turn, which waits for it, and in the replay\'s own list', async () => {
    await show(brink());
    click(button(/^Defeat .* and /));
    click(document.querySelector('[data-fightok]'));
    click(button(/Finish actions|Level up/));
    // Choose the level-up, then pass the turn.
    for (let i = 0; i < 12 && !document.querySelector('[data-replay="0"]:not([disabled])'); i++) {
      click(document.querySelector('.skillpick, .rewardpick') ?? button(/End turn/));
      vi.advanceTimersByTime(10);
    }
    click(document.querySelector('[data-replay="0"]'));
    for (let i = 0; i < 20 && !pop(); i++) vi.advanceTimersByTime(500);
    expect(document.querySelector('.replaybar')).not.toBeNull();
    expect(pop()!.querySelectorAll('[data-foe]').length).toBe(2);
    expect(words(pop()!.querySelector('[data-fightok]'))).toBe('Go on with the replay');
    expect(logged().filter((l) => /defeated:/.test(l)).length).toBe(2);
    const step = () => words(document.querySelector('.replaybar'))!.match(/Step (\d+) of (\d+)/)!.slice(1).map(Number);
    const at = step()[0];
    vi.advanceTimersByTime(60000);
    expect(step()[0]).toBe(at);
    click(document.querySelector('[data-fightok]'));
    vi.advanceTimersByTime(60000);
    expect(step()[0]).toBe(step()[1]);
    // Back at the step where the fight ended, it can be read again.
    while (step()[0] > at) click(document.querySelector('[data-rp="prev"]'));
    expect(pop()).not.toBeNull();
    click(document.querySelector('[data-fightok]'));
    click(document.querySelector('[data-rp="stop"]'));
    expect(pop()).toBeNull();
  });

  it('is not shown for a computer player\'s fight, whose rewards are in the log', async () => {
    const s = structuredClone(brink());
    s.turnIndex = s.turnOrder.indexOf(1);
    s.combat!.playerId = 1;
    s.combat!.points.melee.physical = 6;
    s.players[1].hand = [];
    await show(s);
    for (let i = 0; i < 40 && !logged().some((l) => /defeated:|left standing/.test(l)); i++) await vi.advanceTimersByTimeAsync(400);
    expect(logged().filter((l) => /^Bot: .*(defeated:|left standing)/.test(l)).length).toBe(2);
    expect(pop()).toBeNull();
  });
});
