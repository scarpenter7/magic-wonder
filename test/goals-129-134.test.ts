// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));

async function open(arrange: (s: GameState, pid: number) => void = () => undefined, second: 'human' | 'ai' = 'human'): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: second }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  arrange(s, pid);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 5, maxMs: 30 } }));
  await import('../src/ui/main');
  document.getElementById('ready')?.click();
  return pid;
}

describe('G129 to G134', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('G130: the bar above the hand shows Move, Influence, Mana and Crystals while a rival plays too', async () => {
    // The AI's turn, the only human hero waiting with two red crystals and a green token.
    await open((s) => {
      const ai = s.players.findIndex((x) => x.controller === 'ai');
      s.turnOrder = [ai, 1 - ai];
      s.turnIndex = 0;
      const me = s.players[1 - ai];
      me.crystals.red = 2;
      me.tokens.green = 1;
    }, 'ai');
    const bar = document.querySelector('.tray .res')!;
    const words = bar.textContent!.replace(/\s+/g, ' ');
    expect(words).toMatch(/Move 0/);
    expect(words).toMatch(/Influence 0/);
    expect(bar.querySelector('[data-pool="mana"]')).not.toBeNull();
    expect(bar.querySelector('[data-pool="crystals"]')!.textContent).toMatch(/2/);
    expect(bar.querySelector('.srcbox')).not.toBeNull();
    // And the hand on screen is that hero's.
    expect(document.querySelector('.tray .hand')!.getAttribute('data-handof')).toBe(String(JSON.parse(localStorage.getItem('mw-save')!).state.players.findIndex((x: { controller: string }) => x.controller === 'human')));
  });

  it('G134: during a replay the replayed hero says "Replaying", nothing says "Playing now", and the live hero keeps a quiet word', async () => {
    const g = new Game(createGame({ seed: 5, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'ai' }], totalRounds: 4 }));
    localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: g.state, log: [], ai: { playouts: 5, maxMs: 30 } }));
    await import('../src/ui/main');
    const replays = () => [...document.querySelectorAll<HTMLButtonElement>('[data-replay]')].filter((b) => !b.disabled);
    // Play until both heroes have a finished turn to replay and it is Sam's turn again.
    for (let i = 0; i < 600; i++) {
      await vi.advanceTimersByTimeAsync(400);
      const ready = document.getElementById('ready');
      if (ready) { click(ready); continue; }
      if (replays().length >= 2 && document.querySelector('.player.cur [data-now="playing"]') && document.querySelector('.player.cur')!.getAttribute('data-key') === 'player-0') break;
      const b = [...document.querySelectorAll<HTMLElement>('[data-act]')];
      const pick = b.find((x) => /^Tactic/.test(x.textContent ?? '') || x.classList.contains('tacticpick')) ?? b.find((x) => /^Move/.test((x.textContent ?? '').trim())) ?? b.find((x) => /End turn|Finish actions|Level up|Claim your/.test(x.textContent ?? ''));
      if (pick) { click(pick); continue; }
      if (document.querySelector('.choices') && b[0]) { click(b[0]); continue; }
      const z = document.querySelector('.hand .zone.basic:not(.none)');
      if (z) { click(z); continue; }
      const any = b[0] ?? document.querySelector<HTMLElement>('button.branch');
      if (any) click(any);
    }
    expect(document.querySelector('.player.cur .nowtag')!.textContent).toBe('Playing now');
    // Ann's last turn, replayed while it is Sam's turn.
    click(document.querySelector('[data-replay="1"]'));
    expect(document.querySelector('.replaybar')).not.toBeNull();
    const ann = document.querySelector('[data-key="player-1"]')!;
    const sam = document.querySelector('[data-key="player-0"]')!;
    expect(ann.classList.contains('replaying')).toBe(true);
    expect(ann.querySelector('.nowtag')!.textContent).toBe('↺ Replaying');
    expect(sam.classList.contains('cur')).toBe(false);
    expect(sam.querySelector('.nowtag.quiet')!.textContent).toBe('Their turn');
    expect(document.getElementById('app')!.textContent).not.toContain('Playing now');
    expect(document.querySelector('.topbar .turn')!.textContent).toContain("Replay: Ann's last turn");
    // Sam's own last turn, replayed: Replaying, and no second tag on him.
    click(document.querySelector('[data-rp="stop"]'));
    expect(document.querySelector('[data-key="player-0"] .nowtag')!.textContent).toBe('Playing now');
    expect(document.querySelector('.nowtag.replay, .nowtag.quiet')).toBeNull();
    click(document.querySelector('[data-replay="0"]'));
    expect([...document.querySelectorAll('[data-key="player-0"] .nowtag')].map((x) => x.textContent)).toEqual(['↺ Replaying']);
    expect(document.querySelector('[data-key="player-1"] .nowtag')).toBeNull();
    click(document.querySelector('[data-rp="stop"]'));
    expect(document.querySelector('[data-key="player-0"] .nowtag')!.textContent).toBe('Playing now');
  }, 120000);

  it('G133: a rampaging enemy beside the hero is challenged by clicking it on the map, after one confirm', async () => {
    const beside = (s: GameState, pid: number) => {
      const p = s.players[pid];
      for (const h of Object.values(s.hexes)) { delete h.rampaging; if (h.enemy && !h.site) delete h.enemy; }
      const at = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]].map(([dq, dr]) => s.hexes[`${p.q + dq},${p.r + dr}`]).find((h) => h && !h.site && !h.enemy && ['plains', 'hills', 'forest'].includes(h.terrain))!;
      Object.assign(at, { enemy: 'prowlers', rampaging: 'orc' });
    };
    await open(beside);
    const hex = document.querySelector('#map polygon.hex.dare[data-challenge]')!;
    expect(hex).not.toBeNull();
    const token = document.querySelector('#map [data-key^="tok-"][data-challenge]')!;
    expect(token.getAttribute('data-enemy')).toBe('prowlers');
    expect(document.querySelector('#map .mdare')).not.toBeNull();
    // Pointing at it says so.
    token.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
    expect(document.getElementById('tip')!.textContent).toMatch(/Click to challenge.*your action for the turn.*Prowlers/s);
    // One confirm, naming the enemy; Cancel and Esc put it away with nothing done.
    click(token);
    const ask = () => document.querySelector('.mapwrap > .dareask');
    expect(ask()!.textContent).toMatch(/Challenge the Prowlers\?This is your action for the turn\./);
    expect(document.querySelector('.combatscreen')).toBeNull();
    click(ask()!.querySelector('[data-dare-no]'));
    expect(ask()).toBeNull();
    click(document.querySelector('#map polygon.hex.dare'));
    expect(ask()).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(ask()).toBeNull();
    click(document.querySelector('#map [data-key^="tok-"][data-challenge]'));
    click(ask()!.querySelector('[data-dare-go]'));
    await vi.advanceTimersByTimeAsync(3000);
    expect(document.querySelector('.combatscreen .cename')!.textContent).toBe('Prowlers');
    expect(ask()).toBeNull();
    // In the fight nothing on the map is offered for a challenge.
    expect(document.querySelector('#map [data-challenge]')).toBeNull();
  });

  it('G133: not beside one, a rampaging enemy only shows its help', async () => {
    await open((s, pid) => {
      const p = s.players[pid];
      for (const h of Object.values(s.hexes)) { delete h.rampaging; if (h.enemy && !h.site) delete h.enemy; }
      const far = Object.values(s.hexes).find((h) => !h.site && ['plains', 'hills', 'forest'].includes(h.terrain) && Math.max(Math.abs(h.q - p.q), Math.abs(h.r - p.r), Math.abs(h.q + h.r - p.q - p.r)) >= 2)!;
      Object.assign(far, { enemy: 'prowlers', rampaging: 'orc' });
    });
    expect(document.querySelector('#map [data-enemy="prowlers"]')).not.toBeNull();
    expect(document.querySelector('#map [data-challenge]')).toBeNull();
    expect(document.querySelector('#map .mdare')).toBeNull();
  });

  it('G129: what is offered pays with a mana token before a crystal, and asks only where a choice is left', async () => {
    const { preferTokens, payRank } = await import('../src/ui/payorder');
    const play = (...pays: object[]) => ({ type: 'playCard', handIndex: 0, mode: 'strong', ops: [...pays.map((payment) => ({ op: 'pay', payment })), { op: 'move', n: 4 }] }) as never;
    const token = { from: 'token', color: 'green' }, crystal = { from: 'crystal', color: 'green' }, die = { from: 'die', index: 2, as: 'green' }, gold = { from: 'goldToken', as: 'green' };
    // A token and a crystal: only the token, so nothing is asked.
    expect(preferTokens([play(crystal), play(token)])).toEqual([play(token)]);
    // Only a crystal: offered as before.
    expect(preferTokens([play(crystal)])).toEqual([play(crystal)]);
    // A die could pay too: a choice is left, and all three are offered, token first, then the die, then the crystal.
    expect(preferTokens([play(die), play(crystal), play(token)])).toEqual([play(token), play(die), play(crystal)]);
    // A gold token saves the crystal as well.
    expect(preferTokens([play(crystal), play(gold)])).toEqual([play(gold)]);
    // Two mana: tokens for as many as they cover.
    const red = { from: 'token', color: 'red' }, redC = { from: 'crystal', color: 'red' };
    expect(preferTokens([play(crystal, redC), play(token, redC), play(crystal, red), play(token, red)])).toEqual([play(token, red)]);
    expect(preferTokens([play(crystal, redC), play(token, redC)])).toEqual([play(token, redC)]);
    // Different things are never merged, and what is not paid for is left where it was.
    const other = { type: 'playCard', handIndex: 1, mode: 'strong', ops: [{ op: 'pay', payment: crystal }, { op: 'move', n: 4 }] } as never;
    const end = { type: 'endTurn' } as never;
    expect(preferTokens([end, play(crystal), other, play(token)])).toEqual([end, other, play(token)]);
    expect(payRank([token as never])).toBeLessThan(payRank([die as never]));
    expect(payRank([die as never])).toBeLessThan(payRank([crystal as never]));
    expect(payRank([token as never, crystal as never])).toBe(payRank([crystal as never]));
  });

  it('G129: with a green token and a green crystal, March\'s strong effect is paid with the token at once and the crystal stays', async () => {
    const pid = await open((s, p) => {
      const me = s.players[p];
      me.hand = ['march', ...me.hand.filter((c) => c !== 'march').slice(0, 3)];
      me.crystals = { red: 0, blue: 0, green: 1, white: 0 };
      me.tokens.green = 1;
      // No die of the colour (nor gold) in the Source: the token and the crystal are the only ways.
      for (const d of s.source) d.color = 'red';
    });
    const zone = () => document.querySelector('.hand .card[data-cardid="march"] .zone.strong')!;
    expect(zone().hasAttribute('data-asks')).toBe(false);
    click(zone());
    await vi.advanceTimersByTimeAsync(2000);
    const kept = JSON.parse(localStorage.getItem('mw-save')!).state as GameState;
    expect(kept.players[pid].movePoints).toBe(4);
    expect(kept.players[pid].tokens.green).toBe(0);
    expect(kept.players[pid].crystals.green).toBe(1);
  });

  it('G129: only a crystal is offered as before; with a die as well the token comes first, marked, and the crystal last', async () => {
    await open((s, p) => {
      const me = s.players[p];
      me.hand = ['march', 'march'];
      me.crystals = { red: 0, blue: 0, green: 1, white: 0 };
      for (const d of s.source) d.color = 'red';
    });
    const zone = () => document.querySelector('.hand .card[data-cardid="march"] .zone.strong')!;
    expect(zone().hasAttribute('data-asks')).toBe(true);
    click(zone());
    expect([...document.querySelectorAll('.hand .paymenu button')].map((b) => b.textContent)).toEqual(['Green crystal (you have 1)']);
    // The same hand with a token and a green die in the Source.
    document.body.innerHTML = '<div id="app"></div>';
    vi.resetModules();
    localStorage.clear();
    await open((s, p) => {
      const me = s.players[p];
      me.hand = ['march', 'march'];
      me.crystals = { red: 0, blue: 0, green: 1, white: 0 };
      me.tokens.green = 1;
      s.source.forEach((d, i) => { d.color = i === 0 ? 'green' : 'red'; d.takenBy = null; });
    });
    click(document.querySelector('.hand .card[data-cardid="march"] .zone.strong'));
    const ways = [...document.querySelectorAll('.hand .paymenu button')];
    expect(ways.map((b) => b.textContent)).toEqual(['Green mana token (lost at end of turn)', 'Green die from the Source', 'Green crystal (you have 1)']);
    expect(ways.map((b) => b.hasAttribute('data-paydefault'))).toEqual([true, false, false]);
  });
});
