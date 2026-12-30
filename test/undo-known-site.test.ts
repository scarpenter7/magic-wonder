// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ENEMY, Game, applyAction, createGame, currentPlayerId, legalActions, type Action, type GameState, type Hex } from '../src/engine';
import { canon, type Entry, type GameInfo } from '../src/net/protocol';
import { connect } from '../src/net/platform';
import { Session, freshGame, resolve } from '../src/net/session';
import { Hub } from './fakeclaude';

// "I don't understand why I can't undo this. The monster had already been revealed" (Sam, 2026-12-30, of a monster den
// entered a second time): entering any site counted as a reveal. It is one only where something comes to light.
const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const undoButton = () => document.getElementById('undo') as HTMLButtonElement;
const saved = () => JSON.parse(localStorage.getItem('mw-save')!);
const enterButton = () => [...document.querySelectorAll<HTMLElement>('[data-act]')].find((b) => /Enter the den/.test(b.textContent ?? ''));

/** A hero two spaces from the place, with Move to get there. */
function start(place: Partial<Hex>, rules = 9): GameState {
  let s = createGame({ seed: 3, rules, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Bo', hero: 'Tovak', controller: 'human' }] });
  while (s.phase === 'tactics') s = applyAction(s, legalActions(s)[0]).state;
  s = structuredClone(s);
  s.turnIndex = s.turnOrder.indexOf(0);
  s.time = 'day';
  const p = s.players[0];
  Object.assign(p, { hand: ['march', 'rage', 'swiftness', 'stamina'], deck: Array(8).fill('march'), discard: [], crystals: { red: 3, blue: 3, green: 3, white: 3 } });
  const [k] = Object.entries(s.hexes).find(([, h]) => h.q !== p.q && !h.site && !h.enemy && Math.max(Math.abs(h.q - p.q), Math.abs(h.r - p.r), Math.abs(h.q - p.q + h.r - p.r)) === 1)!;
  Object.assign(s.hexes[k], { terrain: 'plains', ...place });
  return s;
}
const den = (revealed: boolean): Partial<Hex> => ({ site: 'den', garrison: [{ enemyId: 'gargoyle', revealed }] });
const place = (s: GameState): Hex => Object.values(s.hexes).find((h) => h.terrain === 'plains' && h.site && (h.garrison || ['dungeon', 'tomb', 'spawningGrounds', 'ruins'].includes(h.site)))!;
/** March, the step to the place, and into it. */
function enter(s: GameState): Game {
  const g = new Game(s);
  const to = place(s);
  g.act(g.legal().find((a) => a.type === 'playCard' && a.mode === 'basic' && g.state.players[0].hand[a.handIndex] === 'march')!);
  g.act(g.legal().find((a) => a.type === 'move' && a.q === to.q && a.r === to.r)!);
  g.act(g.legal().find((a) => a.type === 'enterSite')!);
  return g;
}

describe('Undo after entering a place', () => {
  it('takes back entering a den whose monster was face up, then the move to it', () => {
    const first = start(den(true));
    const g = enter(first);
    expect(g.state.combat?.enemies[0].enemyId).toBe('gargoyle');
    expect(g.undoPlan()).toMatchObject({ ok: true, index: 2 });
    g.undo();
    expect(g.state.combat).toBeNull();
    g.undo();
    g.undo();
    expect(g.state).toBe(first);
  });

  it('also with cards played in the fight, one after the other', () => {
    const g = enter(start(den(true)));
    g.act({ type: 'endPhase' });
    g.act(g.legal().find((a) => a.type === 'playCard')!);
    for (const type of ['playCard', 'endPhase', 'enterSite', 'move', 'playCard']) expect(g.undo().action.type).toBe(type);
    expect(g.canUndo()).toBe(false);
  });

  it('leaves a card drawn in the fight in hand', () => {
    const first = start(den(true));
    first.players[0].hand = ['march', 'tranquility'];
    const g = enter(first);
    g.act(g.legal().find((a) => a.type === 'playCard' && a.mode === 'basic' && a.ops.some((o) => o.op === 'draw'))!);
    // The card drawn stays; the entering goes from under it, as any move does that the draw does not depend on.
    const drawn = g.state.players[0].hand;
    expect(g.undo().action.type).toBe('enterSite');
    expect(g.state.combat).toBeNull();
    expect(g.state.players[0].hand).toEqual(drawn);
  });

  it('is over once the turn has passed', () => {
    const g = enter(start(den(true)));
    while (g.state.combat) g.act(g.legal().find((a) => a.type === 'endPhase') ?? g.legal()[0]);
    g.act({ type: 'endTurn' });
    g.act({ type: 'finishTurn' });
    expect(g.canUndo()).toBe(false);
  });

  it('keeps it where the monster was face down', () => {
    const g = enter(start(den(false)));
    expect(g.undoPlan()).toMatchObject({ ok: false, why: 'needs', index: 1, blocker: 2 });
  });

  const token = (id: string, revealed: boolean): Partial<Hex> => ({ site: 'ruins', ruin: { token: id, revealed } });
  const orc = { enemyId: 'gargoyle', revealed: true };
  it.each<[string, Partial<Hex>, boolean, number?]>([
    ['a dungeon: a fresh monster each visit', { site: 'dungeon' }, false],
    ['a tomb: the same', { site: 'tomb' }, false],
    ['spawning grounds nobody has entered', { site: 'spawningGrounds' }, false],
    ['spawning grounds with the monster left over', { site: 'spawningGrounds', garrison: [orc] }, true],
    ['spawning grounds with one refilled face down (rules before 8)', { site: 'spawningGrounds', garrison: [orc, { ...orc, revealed: false }] }, false, 7],
    ['ruins with the token face down, enemies', token('green-green', false), false],
    ['ruins with the token face down, an altar', token('altar-blue', false), false],
    ['ruins with the token face up, their enemies not drawn yet', token('green-green', true), false],
    ['ruins with enemies left over', { ...token('green-green', true), garrison: [orc] }, true],
    ['an altar face up, paid', token('altar-blue', true), true],
  ])('%s', (_, hex, may, rules) => {
    const first = start(hex, rules);
    const g = enter(first);
    expect(g.undoPlan().ok && g.moves.length === 3 && g.undoPlan().index === 2).toBe(may);
    const [before, after] = [g.moves[2].before, g.moves[2].after];
    const unseen = (s: GameState) => JSON.stringify([s.rngState, s.enemyPiles, s.decks, s.offers, s.tileStack, s.ruinPile, s.players.map((p) => p.deck)]);
    if (may) expect(unseen(after)).toBe(unseen(before));
  });
});

describe('records of online games', () => {
  // Made on the version of 2026-12-30 08:17 UTC (e5b3aac): a hero loses to the monster of a den, comes back the next
  // turn with a card played first, enters, and presses Undo: that took back the card, from under the entering.
  const RECORD = [
    '{"tactic":5,"type":"chooseTactic"}',
    '{"handIndex":3,"mode":"basic","ops":[{"handIndex":2,"op":"discard"},{"n":3,"op":"move"}],"type":"playCard"}',
    '{"handIndex":4,"mode":"basic","ops":[{"color":"red","op":"token"}],"type":"playCard"}',
    '{"handIndex":2,"mode":"basic","ops":[{"n":2,"op":"move"}],"type":"playCard"}',
    '{"handIndex":0,"mode":"basic","ops":[{"n":2,"op":"move"}],"type":"playCard"}',
    '{"handIndex":1,"mode":"basic","ops":[{"n":2,"op":"move"}],"type":"playCard"}',
    '{"q":1,"r":-1,"type":"move"}', '{"q":2,"r":-2,"type":"move"}', '{"type":"enterSite"}',
    '{"type":"endPhase"}', '{"type":"endPhase"}', '{"type":"endPhase"}', '{"type":"endTurn"}',
    '{"card":"swiftness","type":"tidy"}', '{"type":"finishTurn"}',
    '{"handIndex":4,"mode":"sidewaysMove","ops":[{"n":1,"op":"move"}],"type":"playCard"}', '{"type":"enterSite"}',
  ];
  const info = { seed: 3340, rounds: 3, rules: 9, seats: [{ hero: 'Tovak', kind: 'local', who: null, name: 'Tovak' }] } as unknown as Parameters<typeof freshGame>[0];
  const replay = (lines: string[]): Game => {
    const g = freshGame(info);
    for (const l of lines) { const e: Entry | null = resolve(g, l, true); expect(e, l).not.toBeNull(); if (e!.type === 'undo') g.undo(e as { type: 'undo' }); else g.act(e as Action); }
    return g;
  };

  it('an Undo said before keeps its meaning: the card went, and the hero is still in the den', () => {
    for (const said of ['{"type":"undo"}', '{"end":true,"type":"undo"}', '{"end":"dice","type":"undo"}']) {
      const g = replay([...RECORD, said]);
      expect(g.state.combat?.site?.kind).toBe('den');
      expect(g.state.players[0].hand).toHaveLength(5);
      expect(g.moves.at(-1)?.action.type).toBe('enterSite');
      // The game goes on from there as it did.
      g.act({ type: 'endPhase' });
    }
  });

  it('an Undo of the entering is said in a way of its own, and comes out the same on every page', () => {
    const g = replay(RECORD);
    const before = g.moves.at(-1)!.before;
    expect(g.undoEntry()).toEqual({ type: 'undo', end: 'known' });
    const line = canon(g.undoEntry()!);
    expect(resolve(g, line)).toEqual({ type: 'undo', end: 'known' });
    g.undo(g.undoEntry()!);
    expect(g.state).toBe(before);
    expect(canon(replay([...RECORD, line]).state)).toBe(canon(before));
    // The card before it goes next, and the old way says that well enough.
    expect(g.undoEntry()).toEqual({ type: 'undo' });
  });

  it('goes through the shared record: a guest leaves the den again, and every page shows the same', async () => {
    // Krang at the host's page; Tovak at the guest's loses to the monster of a den, and enters again the next turn.
    const played = [
      '{"tactic":1,"type":"chooseTactic"}',
      '{"tactic":2,"type":"chooseTactic"}',
      '{"handIndices":[],"type":"rethink"}',
      '{"handIndex":0,"mode":"sidewaysMove","ops":[{"n":1,"op":"move"}],"type":"playCard"}',
      '{"handIndex":0,"mode":"strong","ops":[{"op":"pay","payment":{"as":"red","from":"die","index":1}},{"handIndex":2,"op":"discard"},{"n":5,"op":"move"}],"type":"playCard"}',
      '{"q":1,"r":-1,"type":"move"}',
      '{"q":2,"r":-2,"type":"move"}',
      '{"type":"enterSite"}',
      '{"type":"endPhase"}',
      '{"type":"endPhase"}',
      '{"type":"endPhase"}',
      '{"type":"endTurn"}',
      '{"handIndex":0,"mode":"sidewaysMove","ops":[{"n":1,"op":"move"}],"type":"playCard"}',
      '{"type":"endTurn"}',
      '{"type":"finishTurn"}',
      '{"type":"enterSite"}',
    ];
    vi.useFakeTimers();
    const hub = new Hub();
    const hooks = (of: () => Session) => ({ load() {}, changed() {}, apply(e: Entry) { const g = of().game!; if (e.type === 'undo') g.undo(e); else if (e.type === 'rewind') g.rewind(e.to); else g.act(e); return 0; } });
    const hostNet = (await connect(hub.viewer({ id: 'u_owner', level: 'admin' })))!;
    let host!: Session;
    host = Session.host(hostNet, hooks(() => host), { seats: ['Krang', 'Tovak'].map((hero, i) => ({ hero, kind: i ? 'remote' as const : 'local' as const, who: null, name: '' })), seed: 3232, rounds: 4 }, 'Kim');
    const net = (await connect(hub.viewer({ id: 'u_friend', guest: true })))!;
    let games: GameInfo[] = [];
    net.watchGames((g) => { games = g; });
    await vi.advanceTimersByTimeAsync(100);
    let guest!: Session;
    guest = Session.join(net, hooks(() => guest), games[0], 'Lou');
    guest.take(1);
    await vi.advanceTimersByTimeAsync(300);
    host.start();
    await vi.advanceTimersByTimeAsync(300);
    for (const l of played) {
      const s = currentPlayerId(host.game!.state) === 0 ? host : guest;
      const e = resolve(s.game!, l) as Action;
      expect(e, l).not.toBeNull();
      s.game!.act(e);
      s.local(e);
      await vi.advanceTimersByTimeAsync(300);
    }
    expect(host.game!.state.combat?.site?.kind).toBe('den');
    const before = canon(host.game!.moves.at(-1)!.before);
    const undo = guest.game!.undoEntry()!;
    guest.game!.undo(undo);
    guest.local(undo);
    await vi.advanceTimersByTimeAsync(600);
    expect(host.log.at(-1)).toBe('{"end":"known","type":"undo"}');
    expect(canon(host.game!.state)).toBe(before);
    expect(canon(guest.game!.state)).toBe(before);

    // A record that says so can be gone back in as well (Rewind): to where the den was still entered, to further back,
    // and forward again, on both pages and for one that reads the record anew.
    const read = () => { const g = freshGame(host.info); for (const l of host.log) { const e = resolve(g, l, true)!; expect(e, l).not.toBeNull(); if (e.type === 'undo') g.undo(e); else if (e.type === 'rewind') g.rewind(e.to); else g.act(e); } return canon(g.state); };
    const back = async (to: number) => { host.game!.rewind(to); host.local({ type: 'rewind', to }); await vi.advanceTimersByTimeAsync(600); expect(canon(guest.game!.state)).toBe(canon(host.game!.state)); expect(read()).toBe(canon(host.game!.state)); };
    const undone = host.log.length;
    await back(6);
    await back(undone);
    expect(canon(guest.game!.state)).toBe(before);
    await back(undone - 1);
    expect(guest.game!.state.combat?.site?.kind).toBe('den');
    // Entering it can be taken back there too, as it could the first time.
    expect(guest.game!.undoEntry()).toEqual(undo);
    guest.game!.undo(undo);
    guest.local(undo);
    await vi.advanceTimersByTimeAsync(600);
    expect(canon(host.game!.state)).toBe(before);
    expect(read()).toBe(before);
    expect(hub.errors).toEqual([]);
    vi.useRealTimers();
  });
});

describe('on the screen', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useRealTimers();
    vi.resetModules();
    localStorage.clear();
    sessionStorage.clear();
  });
  const open = async () => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    await import('../src/ui/main');
    click(document.getElementById('ready') ?? document.body);
  };
  const walk = async (revealed: boolean) => {
    const s = start(den(revealed));
    const to = place(s);
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 60, maxMs: 300 } }));
    await open();
    click(document.querySelector('.hand .card[data-cardid="march"] .zone.basic'));
    click([...document.querySelectorAll('[data-move]')].find((x) => x.getAttribute('data-move') === `${to.q},${to.r}`) ?? document.querySelector(`[data-hex="${to.q},${to.r}"]`));
    expect(saved().state.players[0]).toMatchObject({ q: to.q, r: to.r });
    return to;
  };

  it('no padlock on Enter the den, and Undo leaves it again, a reload in between included', async () => {
    const to = await walk(true);
    expect(enterButton()!.querySelector('.lock')).toBeNull();
    click(enterButton());
    expect(saved().state.combat).not.toBeNull();
    await open();
    expect(undoButton().disabled).toBe(false);
    click(undoButton());
    expect(saved().state.combat).toBeNull();
    expect(saved().state.players[0]).toMatchObject({ q: to.q, r: to.r });
    click(undoButton());
    expect(saved().state.players[0].q === to.q && saved().state.players[0].r === to.r).toBe(false);
  }, 30000);

  it('a monster turned up stays: the padlock says so beforehand, and the reason names it', async () => {
    await walk(false);
    expect(enterButton()!.querySelector('.lock')).not.toBeNull();
    click(enterButton());
    expect(undoButton().disabled).toBe(true);
    expect(document.querySelector('.undowhy')!.textContent).toMatch(new RegExp(`^Cannot take back Move to .*: Enter the den came after it and turned up ${ENEMY.gargoyle.name}\\.$`));
  }, 30000);
});
