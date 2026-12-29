// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CARDS, Game, createGame, currentPlayerId, type GameState } from '../src/engine';

const click = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const hover = (el: Element | null | undefined) => el!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 10, clientY: 10 }));
const card = (id: string) => document.querySelector(`.hand .card[data-cardid="${id}"]`)!;
const kept = (): GameState => JSON.parse(localStorage.getItem('mw-save')!).state;

/** A game opened on a turn arranged for the test: a known hand, two green crystals, and a green, a red and a white die. */
async function open(arrange?: (s: GameState, pid: number) => void): Promise<number> {
  const g = new Game(createGame({ seed: 3, players: [{ name: 'Sam', hero: 'Goldyx', controller: 'human' }, { name: 'Ann', hero: 'Tovak', controller: 'human' }], totalRounds: 4 }));
  while (g.state.phase === 'tactics') g.act(g.legal().find((a) => a.type === 'chooseTactic' && a.tactic !== 2 && a.tactic !== 3) ?? g.legal()[0]);
  const s = structuredClone(g.state);
  const pid = currentPlayerId(s)!;
  s.players[pid].hand = ['march', 'improvisation', 'rage', 'stamina', 'promise'];
  s.players[pid].crystals.green = 2;
  s.time = 'day';
  s.source.forEach((d, i) => { d.color = (['green', 'red', 'white'] as const)[i % 3]; d.takenBy = null; });
  arrange?.(s, pid);
  localStorage.setItem('mw-save', JSON.stringify({ v: 1, state: s, log: [], ai: { playouts: 120, maxMs: 800 } }));
  await import('../src/ui/main');
  click(document.getElementById('ready'));
  return pid;
}

describe('the cards in hand', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('light up, in the table of Levels, the level the hero is on: in the middle, before a reached one is taken, and at the top', async () => {
    const lit = async (level: number, fame: number) => {
      document.body.innerHTML = '<div id="app"></div>';
      vi.resetModules();
      const pid = await open((s, p) => { Object.assign(s.players[p], { level, fame }); });
      hover(document.querySelector(`.player [data-watch="p${pid}-level"]`));
      const at = (cls: string) => [...document.querySelectorAll(`#tip .lv.${cls} b`)].map((b) => Number(b.textContent));
      return { on: at('on'), done: at('done'), text: document.getElementById('tip')!.textContent! };
    };
    const middle = await lit(5, 30);
    expect([middle.on, middle.done]).toEqual([[5], [1, 2, 3, 4]]);
    expect(middle.text).toContain('Level 6 comes at 35 Fame: 5 more.');
    // Enough Fame for Level 3, but the turn is not over: the hero is still on Level 2.
    const reached = await lit(2, 9);
    expect([reached.on, reached.done]).toEqual([[2], [1]]);
    expect(reached.text).toContain('Level 3 comes at 8 Fame: 0 more.');
    const top = await lit(10, 120);
    expect([top.on, top.done]).toEqual([[10], [1, 2, 3, 4, 5, 6, 7, 8, 9]]);
    expect(top.text).toContain('The highest level.');
  });

  it('are played by the half that is clicked: the upper for the basic effect, the lower for the strong one', async () => {
    const pid = await open();
    // Pointing at a half lights it and nothing else (G61; Sam, 2026-12-28: it needs no name either).
    const strong = card('march').querySelector('.zone.strong')!;
    expect(strong.textContent).toBe('');
    expect(card('march').querySelector('.zinfo')).toBeNull();
    expect(document.querySelector('.hand .paychip')).toBeNull();
    expect(card('march').querySelector('.zone.basic')!.textContent).toBe('');
    // Clicking the lower half asks how to pay, one button for each way, in plain words; nothing is played yet.
    click(strong);
    const pays = () => [...document.querySelectorAll('.paypop button')];
    expect(document.querySelector('.paypop .ask')!.textContent).toBe("Pay for March's strong effect with");
    expect(pays().map((b) => b.textContent)).toEqual(['Green die from the Source', 'Green crystal (you have 2)']);
    expect(pays().every((b) => b.querySelector('svg'))).toBe(true);
    expect(kept().players[pid].crystals.green).toBe(2);
    // Clicking elsewhere puts it away; the half opens it again.
    click(document.querySelector('.topbar'));
    expect(document.querySelector('.paypop')).toBeNull();
    click(card('march').querySelector('.zone.strong'));
    // Paying with the crystal plays the strong effect at once.
    click(pays()[1]);
    expect(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v).toBe('4');
    expect(kept().players[pid].crystals.green).toBe(1);
    expect(kept().source.every((d) => d.takenBy === null)).toBe(true);
    expect(document.querySelector('.hand .card[data-cardid="march"]')).toBeNull();
    // The upper half of Stamina is its basic effect, which needs no further choice.
    click(card('stamina').querySelector('.zone.basic'));
    expect(document.querySelector<HTMLElement>('[data-watch$="-move"]')!.dataset.v).toBe('6');
    expect(document.querySelector('.choices')).toBeNull();
    // Promise is white; its lower half asks too, even with one way to pay.
    click(card('promise').querySelector('.zone.strong'));
    expect([...document.querySelectorAll('.paypop button')].map((b) => b.textContent)).toEqual(['White die from the Source']);
    click(document.querySelector('.topbar'));
    // A half that leaves something to decide carries on with the steps once paid for, already past what was settled.
    click(card('improvisation').querySelector('.zone.strong'));
    click(document.querySelector('.paypop button'));
    expect(document.querySelector('.choices .crumbs')!.textContent).toContain('Strong');
    expect(document.querySelector('.choices .ask')!.textContent).toBe('Discard');
    // One decision to a button: first the card to discard, then what to gain for it.
    expect([...document.querySelectorAll('.choices button:not(.back):not(.closex)')].map((b) => b.textContent!.replace('▸', '').trim())).toEqual(['Rage', 'Promise']);
    expect(document.querySelector('.choices button[data-act]')).toBeNull();
    click([...document.querySelectorAll('.choices button.branch')].find((b) => b.textContent!.startsWith('Rage')));
    expect([...document.querySelectorAll('.choices button[data-act]')].map((b) => b.textContent)).toEqual(['Move 5', 'Influence 5']);
    expect(document.querySelector('.choices .crumbs')!.textContent).toContain('discard Rage');
    // Only that half's choices are on offer: nothing of the basic effect, of playing it sideways, or of resting.
    expect(document.querySelector('.choices')!.textContent).not.toMatch(/Basic|Sideways|Rest/);
    click(card('improvisation').querySelector('.zone.basic'));
    // The half itself is a step already taken, with nothing before it to go back to.
    expect(document.querySelector('.choices .crumbs')!.textContent).toBe('Basic');
    expect(document.querySelector('.choices .back')).toBeNull();
    expect(document.querySelector('.choices')!.textContent).not.toMatch(/Strong|Sideways|Rest/);
    // Rage attacks or blocks, and there is no fight: that half does nothing when clicked.
    click(document.querySelector('.choices .closex'));
    click(card('rage').querySelector('.zone.basic'));
    expect(document.querySelector('.choices')).toBeNull();
    click(card('improvisation').querySelector('.zone.basic'));
    click(document.querySelector('.choices .closex'));
    expect(document.querySelector('.choices')).toBeNull();
    // The tab on the card drops a menu of what to turn it sideways for, and nothing else of the card.
    expect(document.querySelector('.sidemenu')).toBeNull();
    click(card('promise').querySelector('.sidetab'));
    expect([...card('promise').querySelectorAll('.sidemenu button')].map((b) => b.textContent!.trim())).toEqual(['Move 1', 'Influence 1']);
    expect(document.querySelector('.choices')).toBeNull();
    expect(document.querySelectorAll('.sidemenu').length).toBe(1);
    // A click elsewhere puts the menu away; the tab opens and shuts it too.
    click(document.querySelector('.topbar'));
    expect(document.querySelector('.sidemenu')).toBeNull();
    click(card('promise').querySelector('.sidetab'));
    click(card('promise').querySelector('.sidetab'));
    expect(document.querySelector('.sidemenu')).toBeNull();
    // Taking a line of the menu plays the card sideways at once.
    click(card('rage').querySelector('.sidetab'));
    click([...card('rage').querySelectorAll('.sidemenu button')].find((b) => b.textContent!.trim() === 'Influence 1'));
    expect(kept().players[pid].influencePoints).toBe(1);
    expect(document.querySelector('.hand .card[data-cardid="rage"]')).toBeNull();
    expect(document.querySelector('.sidemenu')).toBeNull();
    expect(document.querySelector('.choices')).toBeNull();
    // Taking the die for Promise's strong effect: Influence 4, and the white die is gone from the Source.
    click(card('promise').querySelector('.zone.strong'));
    click(document.querySelector('.paypop button'));
    expect(kept().players[pid].influencePoints).toBe(5);
    expect(kept().source.filter((d) => d.takenBy !== null).map((d) => d.color)).toEqual(['white']);
    // With the turn's die used, a strong effect that cannot be paid for says so.
    expect(card('improvisation').querySelector('.zone.strong')!.classList.contains('none')).toBe(true);
    expect(card('improvisation').querySelector('.zinfo.for-strong')!.textContent).toBe('No red mana');
  });

  it('tells a gold die from the die of the colour, and never offers the same choice twice', async () => {
    // By day a gold die stands in for any colour: with a blue die also in the Source, blue mana can come from either.
    const pid = await open((s, me) => {
      s.players[me].hand = ['crystallize', 'stamina', 'march', 'rage', 'promise'];
      s.players[me].crystals.green = 0;
      s.source.forEach((d, i) => { d.color = (['blue', 'gold', 'red'] as const)[i % 3]; });
    });
    const buttons = () => [...document.querySelectorAll('.choices button:not(.back):not(.closex)')].map((b) => b.textContent!.replace('▸', '').trim());
    const crumbs = () => [...document.querySelectorAll('.choices .crumbs > span')].map((x) => x.textContent);
    // Two dice, two buttons, each saying which die it is.
    click(card('stamina').querySelector('.zone.strong'));
    expect([...document.querySelectorAll('.paypop button')].map((b) => b.textContent)).toEqual(['Blue die from the Source', 'Gold die (as blue, by day)']);
    click(document.querySelector('.topbar'));
    // Crystallize, strong: a crystal of any colour. The lower half asks first what to pay with.
    click(card('crystallize').querySelector('.zone.strong'));
    expect([...document.querySelectorAll('.paypop button')].map((b) => b.textContent)).toEqual(['Blue die from the Source', 'Gold die (as blue, by day)']);
    click(document.querySelector('.paypop button'));
    // Then the colour of the crystal: each colour once, and none of them already among the steps taken.
    expect(crumbs()).toEqual(['Strong', 'pay blue Source die']);
    expect(buttons()).toEqual(['Red crystal', 'Blue crystal', 'Green crystal', 'White crystal']);
    click([...document.querySelectorAll('.choices button[data-act]')].find((b) => b.textContent === 'Green crystal'));
    expect(document.querySelector('.choices')).toBeNull();
    expect(kept().players[pid].crystals.green).toBe(1);
    expect(kept().source.filter((d) => d.takenBy !== null).map((d) => d.color)).toEqual(['blue']);
  });

  it('keeps resting apart from the cards: one button in the turn box, then which card to give up', async () => {
    const pid = await open();
    const turn = () => document.querySelector('.turnbox')!;
    const rest = () => [...turn().querySelectorAll('button')].find((b) => b.textContent!.replace('▸', '').trim() === 'Rest');
    expect(rest()).toBeDefined();
    expect(turn().textContent).not.toContain('all Wounds in hand');
    click(rest());
    expect(turn().querySelector('.actions.rest .ask')!.textContent).toBe('Discard');
    expect([...turn().querySelectorAll('.actions.rest button[data-act]')].map((b) => b.textContent!.trim())).toEqual(['March', 'Improvisation', 'Rage', 'Stamina', 'Promise']);
    // Back out of it, and it is one button again.
    click(turn().querySelector('.actions.rest .back'));
    expect(rest()).toBeDefined();
    expect(turn().querySelector('.actions.rest [data-act]')).toBeNull();
    click(rest());
    click([...turn().querySelectorAll('.actions.rest button[data-act]')].find((b) => b.textContent!.trim() === 'Rage'));
    expect(kept().players[pid].hand).not.toContain('rage');
    expect(kept().players[pid].rested).toBe(true);
  });

  it('marks what cannot be undone, says what the next level takes and brings, and folds panels away', async () => {
    await open();
    // A card played for Move can be taken back, and so can the end of the actions, until End turn draws the cards.
    click(card('stamina').querySelector('.zone.basic'));
    const end = [...document.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'Finish actions')!;
    expect(end.querySelector('.lock')).toBeNull();
    hover(document.querySelector('.turnbox small .lock'));
    expect(document.getElementById('tip')!.textContent).toContain('Cannot be undone');
    click(card('march').querySelector('.sidetab'));
    const sideways = [...document.querySelectorAll('.sidemenu button')].find((b) => b.textContent!.startsWith('Move'))!;
    expect(sideways.querySelector('.lock')).toBeNull();
    expect(document.querySelector('.turnbox small')!.textContent).toContain('marks what cannot be undone');

    // Fame is shown against what the next level takes, and pointing at it lays the whole ladder out.
    const fame = document.querySelector('.player [data-watch$="-fame"]')!;
    expect(fame.textContent).toBe('0/3');
    hover(fame);
    const tip = document.getElementById('tip')!.textContent!;
    expect(tip).toContain('Level 2 comes at 3 Fame: 3 more.');
    expect(tip).toContain('It brings a Skill of your choice and an Advanced Action.');
    expect(tip).toContain('8 Fame');
    expect(tip).toContain('Armor 3, a Command token (2 Units)');
    expect(tip).toContain('99 Fame');
    // The level the hero is on is the one lit, from the first, which says what every hero starts with.
    const rows = [...document.querySelectorAll('#tip .lv:not(.head)')];
    expect(rows.length).toBe(10);
    expect(rows.filter((r) => r.classList.contains('on')).map((r) => r.textContent)).toEqual(['10 Fameat the start: Armor 2, hand limit 5, a Command token (1 Unit)']);
    expect(document.querySelectorAll('#tip .lv.done').length).toBe(0);

    // Folding a panel hides it and is remembered; the actions, map and hand have no such heading.
    const heroes = document.querySelector('[data-fold="heroes"]')!;
    expect(heroes.classList.contains('closed')).toBe(false);
    click(heroes.querySelector('.foldhead'));
    expect(heroes.classList.contains('closed')).toBe(true);
    expect(JSON.parse(localStorage.getItem('mw-folded')!)).toEqual(['heroes']);
    click(card('rage'));
    expect(document.querySelector('[data-fold="heroes"]')!.classList.contains('closed')).toBe(true);
    expect(document.querySelector('[data-fold="heroes"] .sum')!.textContent).toContain('Sam 0');
    expect([...document.querySelectorAll('[data-fold]')].map((el) => el.getAttribute('data-fold')).sort()).toEqual(['advanced', 'heroes', 'log', 'spells', 'units']);
    expect(document.querySelector('.turnbox .foldhead, .tray .foldhead, .mapwrap .foldhead')).toBeNull();
    click(document.querySelector('[data-fold="heroes"] .foldhead'));
    expect(JSON.parse(localStorage.getItem('mw-folded')!)).toEqual([]);
  });
});

describe('the piles of cards', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>';
    vi.useFakeTimers();
    vi.resetModules();
    localStorage.clear();
  });

  it('can be looked through: what is left to draw, what is discarded, and the whole deck', async () => {
    let deck: string[] = [];
    const pid = await open((s, me) => {
      s.players[me].discard = ['swiftness', 'wound'];
      s.players[me].deck = ['tranquility', 'determination', 'threaten', 'crystallize', 'mana-draw', 'concentration', 'rage', 'march'];
      deck = [...s.players[me].deck];
    });
    const button = (kind: string) => document.querySelector(`.tray .pilebtn[data-pile="${kind}"]`)!;
    const names = (within = '.pileview') => [...document.querySelectorAll(`${within} .pilecards .cname`)].map((x) => x.textContent!);
    // Three buttons beside the hand, each with its count.
    expect(button('draw').textContent).toMatch(/Draw\s*8$/);
    expect(button('discard').textContent).toMatch(/Discard\s*2$/);
    expect(button('deck').textContent).toMatch(/Deck\s*15$/);
    expect(document.querySelector('.pileview')).toBeNull();
    // The draw pile: every card that is left, but sorted, so the order they will come in stays unknown.
    click(button('draw'));
    const view = () => document.querySelector('.pileview')!;
    expect(view().querySelector('.pilehead b')!.textContent).toMatch(/^(Sam|Ann): draw pile$/);
    expect(view().querySelector('.pilehead .chip')!.textContent).toBe('8 cards');
    expect(view().textContent).toContain('the order they will be drawn in is not shown');
    const shown = names();
    expect([...shown].sort()).toEqual(deck.map((id) => CARDS[id].name).sort());
    expect(shown).not.toEqual(deck.map((id) => CARDS[id].name));
    // Pointing at a card there shows it in full, as in the hand.
    hover(view().querySelector('.pilecards .card'));
    expect(document.querySelector('#tippeek .face.big')).not.toBeNull();
    // The discard pile, by its tab in the view; Wounds are counted.
    click([...view().querySelectorAll('.piletabs button')].find((b) => b.textContent === 'Discard pile'));
    expect(view().querySelector('.pilehead b')!.textContent).toMatch(/^(Sam|Ann): discard pile$/);
    expect(names()).toEqual(['Swiftness', 'Wound']);
    expect(view().querySelector('.pilehead .chip.bad')!.textContent).toBe('1 Wound');
    // The whole deck: where every card is.
    click(button('deck'));
    expect(view().querySelector('.pilehead .chip')!.textContent).toBe('15 cards');
    expect([...view().querySelectorAll('.pilebody h3')].map((h) => h.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['In hand 5', 'Draw pile 8in no particular order', 'Discard pile 2']);
    // A card played this turn is neither in hand nor discarded yet: it has a heading of its own.
    click(card('stamina').querySelector('.zone.basic'));
    expect([...view().querySelectorAll('.pilebody h3')].map((h) => h.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['In hand 4', 'Draw pile 8in no particular order', 'Played this turn 1', 'Discard pile 2']);
    expect(view().querySelector('.pilehead .chip')!.textContent).toBe('15 cards');
    // The same button, the cross and Esc all put it away; nothing in the game has changed by looking.
    click(button('deck'));
    expect(document.querySelector('.pileview')).toBeNull();
    click(button('draw'));
    click(view().querySelector('[data-pile-close]'));
    expect(document.querySelector('.pileview')).toBeNull();
    click(button('discard'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.pileview')).toBeNull();
    expect(kept().players[pid].deck).toEqual(deck);
  });
});
