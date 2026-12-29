import { CARDS, type Action, type GameState, type Payment, type PlayMode, type Player } from '../engine';
import { iconSvg, manaColor } from './art';
import { cardFace } from './cards';
import { BACK, centre, countTo, later, layer, onScreen, run, spawn, sparks, tableSpot } from './fx';

/**
 * Cards on the move. A hero's cards live in five places: the draw pile, the hand, the table (played this
 * turn), the discard pile, and nowhere (healed or thrown away). Comparing the two states says how many of
 * each card went where; comparing the hand on screen before and after says which card in the hand it was.
 * Each card then travels the way it went: dealt off the draw pile face down and turned up in its place,
 * swept off the table or out of the hand onto the discard pile, gathered and shuffled at the end of a Round,
 * healed away in a glow, or carried in from an offer when it is won.
 */

export interface HandShot {
  /** Whose hand was on screen. */
  pid: number;
  cards: { id: string; rect: DOMRect }[];
}

export interface CardStep {
  prev: GameState;
  next: GameState;
  action: Action;
  actor: number;
  /** The card the action played from the hand, if any. */
  cardId?: string;
  /** The hand as it was on screen, the piles' buttons, and every keyed element (for the offers). */
  hand: HandShot | null;
  piles: Map<string, DOMRect>;
  keys: Map<string, { rect: DOMRect; state?: string }>;
  /** The numbers shown on the pile buttons before, so they can count as cards arrive and leave. */
  pileCounts?: Map<string, number>;
  /** Mana counters as they were on screen, by their watch key. */
  numRects: Map<string, DOMRect>;
  /** When a blow lands, so a Wound arrives with it. */
  landed: number;
  undo?: boolean;
  replay?: boolean;
}

export interface CardResult {
  ms: number;
  /** True when the hand's own motion has been dealt with, so the generic arrival of new hand cards is not wanted. */
  hand: boolean;
  /** Where the played card left the hand from, for the flourish of a card played to the table. Null: already shown. */
  playedFrom: DOMRect | null | undefined;
}

type Counts = Map<string, number>;
const tally = (ids: string[]): Counts => { const m: Counts = new Map(); for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1); return m; };
/** How many more of each card `b` holds than `a`. */
function delta(a: string[], b: string[]): Counts {
  const m = tally(b);
  for (const [id, n] of tally(a)) m.set(id, (m.get(id) ?? 0) - n);
  return m;
}
/** Use up one card of a change: `+1` one that arrived there, `-1` one that left. */
function take(m: Counts, id: string, sign: 1 | -1): boolean {
  const n = m.get(id) ?? 0;
  if (n * sign <= 0) return false;
  m.set(id, n - sign);
  return true;
}
const each = (m: Counts, sign: 1 | -1): string[] => [...m].flatMap(([id, n]) => (n * sign > 0 ? Array<string>(Math.abs(n)).fill(id) : []));

const owned = (p: Player): string[] => [...p.hand, ...p.deck, ...p.tacticStore, ...p.playArea, ...p.discard];

// ---------------------------------------------------------------- pictures that travel

const FLY = 520;

function pileRect(kind: string, fallback: Map<string, DOMRect>): DOMRect | undefined {
  const now = document.querySelector(`.pilebtn[data-pile="${kind}"]`)?.getBoundingClientRect();
  return onScreen(now) ? now : fallback.get(kind);
}

/** A card's face (or back) flying from one point to another, arcing up a little on the way. */
function fly(html: string, cls: string, from: [number, number], to: [number, number], o: { s0: number; s1: number; r0?: number; r1?: number; o1?: number; delay?: number; ms?: number; lift?: number; flipOut?: boolean; hold?: number }): HTMLElement {
  const ms = o.ms ?? FLY;
  const lift = o.lift ?? 40;
  const mx = (from[0] + to[0]) / 2;
  const my = Math.min(from[1], to[1]) - lift;
  const at = (x: number, y: number, s: number, r: number, extra = '') => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${s.toFixed(3)}) rotate(${r.toFixed(1)}deg)${extra}`;
  const r0 = o.r0 ?? 0;
  const r1 = o.r1 ?? 0;
  const frames: Keyframe[] = [
    { transform: at(from[0], from[1], o.s0, r0, ' rotateY(0deg)'), opacity: 1 },
    { transform: at(mx, my, (o.s0 + o.s1) / 2 * 1.06, (r0 + r1) / 2, ' rotateY(0deg)'), opacity: 1, offset: 0.48 },
  ];
  if (o.flipOut) {
    frames.push({ transform: at(to[0], to[1], o.s1, r1, ' rotateY(0deg)'), opacity: 1, offset: 0.84 });
    frames.push({ transform: at(to[0], to[1], o.s1, r1, ' rotateY(90deg)'), opacity: 1 });
  } else {
    frames.push({ transform: at(to[0], to[1], o.s1, r1, ' rotateY(0deg)'), opacity: o.o1 ?? 0 });
  }
  return spawn(html, `flycard ${cls}`, 0, 0, frames, ms, o.delay ?? 0, 'cubic-bezier(.3,.7,.35,1)');
}

const back = (w: number, h: number): string => `<div class="cardback" style="width:${w.toFixed(0)}px;height:${h.toFixed(0)}px"><i></i></div>`;

/** When cards land on each pile and leave the draw pile in this step, so the counts on the buttons can follow them. */
let landings: Record<string, number[]> = {};
let dealings: number[] = [];

/** The pile's button gives a little jump as a card lands on it. */
function thump(kind: string, at: number): void {
  (landings[kind] ??= []).push(at);
  const btn = document.querySelector(`.pilebtn[data-pile="${kind}"]`);
  if (btn) run(btn, [{ transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' }, { transform: 'scale(1.16)', boxShadow: '0 0 0 3px #ffe08a99', offset: 0.35 }, { transform: 'scale(1)', boxShadow: '0 0 0 0 transparent' }], 320, at);
}

/** A card in the hand turns face up once the card dealt to it lands. Hidden, edge on, until then. */
function turnUp(el: Element, at: number): void {
  run(el, [{ transform: 'perspective(800px) rotateY(-90deg)', filter: 'brightness(1.5)' }, { transform: 'perspective(800px) rotateY(0deg)', filter: 'brightness(1)' }], 260, at, 'ease-out');
}

/** A card hidden in the hand until the one flying to it arrives, then settling with a jolt. */
function arrive(el: Element, at: number, shake: boolean): void {
  run(el, [{ opacity: 0 }, { opacity: 1 }], 80, at, 'linear');
  if (shake) run(el, [0, -7, 6, -4, 2, 0].map((d) => ({ transform: `translateX(${d}px) rotate(${d * 0.4}deg)` })), 420, at + 40, 'linear');
  else run(el, [{ transform: 'translateY(-10px) scale(1.04)' }, { transform: 'translateY(0) scale(1)' }], 260, at, 'ease-out');
}

/** A card that leaves the game from where it lay: a Wound healed in a green glow, anything else burnt away. */
function vanish(id: string, r: DOMRect, healed: boolean, delay: number): number {
  const [x, y] = centre(r);
  const el = spawn(cardFace(id, { cls: 'card' }), `flycard ${healed ? 'healed' : 'burnt'}`, 0, 0, [
    { transform: `translate(${x}px, ${y}px) translate(-50%, -50%) scale(1)`, opacity: 1, filter: 'brightness(1)' },
    { transform: `translate(${x}px, ${y - 14}px) translate(-50%, -50%) scale(1.06)`, opacity: 1, filter: healed ? 'brightness(1.8) saturate(.4)' : 'brightness(1.4) sepia(1) saturate(3)', offset: 0.35 },
    { transform: `translate(${x}px, ${y - 46}px) translate(-50%, -50%) scale(.82)`, opacity: 0, filter: healed ? 'brightness(2.4) saturate(0)' : 'brightness(.4) sepia(1)' },
  ], 820, delay);
  el.style.setProperty('--glow', healed ? '#7fe08a' : '#ff9a3a');
  sparks(x, y - 20, healed ? '#9dffb0' : '#ffb04a', delay + 260, 10, Math.min(60, r.width * 0.45));
  return delay + 820;
}

/** The number on a pile's button, stepping from what it showed before to what it shows now at the given moments. */
function tick(kind: string, was: number | undefined, at: number[]): void {
  const b = document.querySelector(`.pilebtn[data-pile="${kind}"] b`);
  const now = Number(b?.textContent);
  if (!b || was === undefined || Number.isNaN(now) || was === now || !at.length) return;
  const steps = Math.abs(now - was);
  if (at.length !== steps) { countTo(b, was, now, at[0], Math.max(30, (at[at.length - 1] - at[0]) / steps)); return; }
  b.textContent = String(was);
  const dir = now > was ? 1 : -1;
  at.forEach((t, i) => later(() => { b.textContent = String(was + dir * (i + 1)); }, t));
  later(() => { b.textContent = String(now); }, at[at.length - 1] + 30, true);
}

/** The cards that lay on the table on the old screen, taken one at a time by the card they show. */
function tableSlots(keys: Map<string, { rect: DOMRect; state?: string }>): (id: string) => { rect: DOMRect; side: boolean } | null {
  const slots = [...keys].filter(([k]) => k.startsWith('table-')).map(([, v]) => ({ id: (v.state ?? '').replace(/:side$/, ''), side: (v.state ?? '').endsWith(':side'), rect: v.rect, used: false }));
  return (id) => {
    const slot = [...slots].reverse().find((x) => !x.used && x.id === id && onScreen(x.rect));
    if (!slot) return null;
    slot.used = true;
    return slot;
  };
}

// ---------------------------------------------------------------- the hand on screen

/**
 * Animate the cards of the hero whose hand is on screen. Returns how long it lasts, whether the hand has been
 * dealt with, and where the played card came from.
 */
export function cardMotion(step: CardStep): CardResult {
  const none: CardResult = { ms: 0, hand: false, playedFrom: undefined };
  const handEl = document.querySelector<HTMLElement>('.hand[data-handof]');
  const pid = handEl ? Number(handEl.dataset.handof) : null;
  const shot = step.hand;
  // Only the same hero's hand before and after can be compared; anyone else is shown at their portrait.
  if (step.replay || !handEl || pid === null || !shot || shot.pid !== pid) {
    return { ...none, ms: portraitMotion(step, pid) };
  }
  const a = step.prev.players[pid];
  const b = step.next.players[pid];
  const els = [...handEl.querySelectorAll<HTMLElement>(':scope > [data-card]')];
  if (!a || !b || els.length !== b.hand.length || shot.cards.length !== a.hand.length || shot.cards.some((c, i) => c.id !== a.hand[i])) return none;
  const others = pid === step.actor ? 0 : portraitMotion(step, pid);

  const round = step.next.round !== step.prev.round;
  // Which card of the old hand each card of the new one is. Cards leave from anywhere and arrive at the end, so the
  // survivors keep their order and are found from left to right.
  const match: number[] = b.hand.map(() => -1);
  if (!round) {
    let from = 0;
    b.hand.forEach((id, i) => {
      for (let k = from; k < shot.cards.length; k++) if (shot.cards[k].id === id) { match[i] = k; from = k + 1; break; }
    });
  }
  const kept = new Set(match.filter((k) => k >= 0));
  const left = shot.cards.map((c, k) => ({ ...c, k })).filter((c) => !kept.has(c.k));
  const dDiscard = delta(a.discard, b.discard);
  const dDeck = delta([...a.deck, ...a.tacticStore], [...b.deck, ...b.tacticStore]);
  const dTable = delta(a.playArea, b.playArea);
  const gained = each(delta(owned(a), owned(b)), 1);
  for (const id of gained) take(dDeck, id, 1) || take(dDiscard, id, 1);

  const table = tableSpot();
  const drawAt = pileRect('draw', step.piles);
  const discardAt = pileRect('discard', step.piles);
  const hero = document.querySelector(`#map [data-key="hero-${pid}"]`)?.getBoundingClientRect();
  landings = {};
  dealings = [];
  let total = 0;
  const lasts = (ms: number) => { total = Math.max(total, ms); };

  // The card played: the table's flourish shows it, unless it went straight to the discard pile.
  let playedFrom: DOMRect | null | undefined;
  if (step.cardId && 'handIndex' in step.action) {
    const hi = step.action.handIndex;
    const at = left.findIndex((c) => c.k === hi && c.id === step.cardId);
    const i = at >= 0 ? at : left.findIndex((c) => c.id === step.cardId);
    if (i >= 0) {
      const card = left[i];
      if (step.action.type === 'playCard') {
        take(dTable, card.id, 1);
        left.splice(i, 1);
        playedFrom = card.rect;
      } else playedFrom = null;
    }
  }

  // Cards leaving the hand.
  let out = 0;
  for (const card of left) {
    const [x, y] = centre(card.rect);
    const delay = out++ * 70;
    const to = round || take(dDeck, card.id, 1) ? 'draw' : take(dDiscard, card.id, 1) ? 'discard' : take(dTable, card.id, 1) ? 'table' : card.id === 'wound' ? 'healed' : 'burnt';
    if (to === 'healed' || to === 'burnt') { lasts(vanish(card.id, card.rect, to === 'healed', delay)); continue; }
    const target = to === 'table' ? table : to === 'draw' ? (drawAt ? centre(drawAt) : null) : discardAt ? centre(discardAt) : null;
    if (!target) continue;
    fly(cardFace(card.id, { cls: 'card' }), to === 'table' ? 'tabled' : 'tossed', [x, y], target, { s0: 1, s1: to === 'table' ? 0.7 : 0.16, r1: to === 'discard' ? 14 : to === 'draw' ? -10 : 0, o1: to === 'table' ? 0 : 0.4, delay, ms: to === 'table' ? 900 : FLY });
    if (to !== 'table') thump(to, delay + FLY - 40);
    lasts(delay + FLY);
  }

  // The table is cleared at the end of a turn: what was played gathers on the discard pile (or the draw pile, at the end of a Round).
  const sweptTo: { id: string; to: 'discard' | 'draw' }[] = [];
  for (const id of each(dTable, -1)) {
    if (!round && take(dDiscard, id, 1)) sweptTo.push({ id, to: 'discard' });
    else if (round || take(dDeck, id, 1)) sweptTo.push({ id, to: 'draw' });
    else continue;
    take(dTable, id, -1);
  }
  const fromTable = sweptTo;
  const onTable = tableSlots(step.keys);
  if (table && fromTable.length) {
    fromTable.forEach((c, n) => {
      const fan = (n - (fromTable.length - 1) / 2);
      const dest = c.to === 'discard' ? discardAt : drawAt;
      if (!dest) return;
      const lay = onTable(c.id);
      const delay = 80 + n * 90;
      if (lay) {
        // Swept up from where it lay on the table, in an arc, one after another.
        const [lx, ly] = centre(lay.rect);
        fly(cardFace(c.id, { cls: 'card' }), 'tossed', [lx, ly], centre(dest), { s0: (lay.side ? lay.rect.height : lay.rect.width) / 138, r0: lay.side ? 90 : 0, s1: 0.16, r1: 14, o1: 0.4, delay, ms: FLY + 80, lift: 90 });
        thump(c.to, delay + FLY + 40);
        lasts(delay + FLY + 80);
        return;
      }
      const from: [number, number] = [table[0] + fan * 34, table[1] + Math.abs(fan) * 6];
      // Shown briefly where it was played, fanned with the others, then swept away.
      spawn(cardFace(c.id, { cls: 'card' }), 'flycard tabled', 0, 0, [
        { transform: `translate(${table[0]}px, ${table[1] + 30}px) translate(-50%, -50%) scale(.35)`, opacity: 0 },
        { transform: `translate(${from[0]}px, ${from[1]}px) translate(-50%, -50%) scale(.62) rotate(${fan * 6}deg)`, opacity: 1 },
      ], 260, delay - 60 > 0 ? delay - 60 : 0);
      fly(cardFace(c.id, { cls: 'card' }), 'tossed', from, centre(dest), { s0: 0.62, s1: 0.16, r0: fan * 6, r1: 12, o1: 0.4, delay: delay + 200, ms: FLY });
      thump(c.to, delay + 200 + FLY - 40);
      lasts(delay + 200 + FLY);
    });
  }

  // The end of a Round: the discard pile is gathered into the draw pile, which is shuffled.
  let dealFrom = 0;
  if (round && drawAt) {
    const gathered = Math.min(6, a.discard.length);
    const [dx, dy] = centre(drawAt);
    if (discardAt) for (let n = 0; n < gathered; n++) fly(back(40, 56), 'tossed', centre(discardAt), [dx, dy], { s0: 0.8, s1: 0.6, r1: (n % 2 ? 8 : -8), o1: 0.5, delay: 150 + n * 60, ms: 420, lift: 24 });
    const shuffleAt = Math.max(total, 150 + gathered * 60 + 420) + 40;
    // Three cards riffle over the button: left, right, left.
    for (let n = 0; n < 6; n++) {
      const side = n % 2 ? 1 : -1;
      spawn(back(40, 56), 'flycard riffle', 0, 0, [
        { transform: `translate(${dx}px, ${dy}px) translate(-50%, -50%) rotate(0deg)`, opacity: 1 },
        { transform: `translate(${dx + side * 30}px, ${dy - 14}px) translate(-50%, -50%) rotate(${side * 18}deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px) translate(-50%, -50%) rotate(0deg)`, opacity: 0.9 },
      ], 300, shuffleAt + n * 90, 'ease-in-out');
    }
    const btn = document.querySelector('.pilebtn[data-pile="draw"]');
    if (btn) run(btn, [0, -6, 6, -5, 5, -2, 0].map((d) => ({ transform: `rotate(${d}deg)` })), 640, shuffleAt, 'ease-in-out');
    dealFrom = shuffleAt + 640;
    lasts(dealFrom);
  } else {
    dealFrom = out ? 260 : fromTable.length ? 160 + fromTable.length * 75 + 200 : 60;
  }

  // Cards arriving in the hand. The rest of the hand closes up, or makes room.
  let dealt = 0;
  b.hand.forEach((id, i) => {
    const el = els[i];
    if (match[i] >= 0) {
      const old = shot.cards[match[i]].rect;
      const now = el.getBoundingClientRect();
      const dx = old.left - now.left;
      const dy = old.top - now.top;
      if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
        run(el, [{ transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` }, { transform: 'translate(0px, 0px)' }], 360, out ? 90 : 0);
        lasts(450);
      }
      return;
    }
    const now = el.getBoundingClientRect();
    if (!onScreen(now)) return;
    const slot = centre(now);
    const from = round || take(dDeck, id, -1) ? 'draw' : take(dDiscard, id, -1) ? 'discard' : take(dTable, id, -1) ? 'table' : id === 'wound' ? 'hurt' : 'draw';
    if (from === 'hurt') {
      // A Wound comes from the hero, as the blow lands.
      const start: [number, number] = onScreen(hero) ? centre(hero) : [slot[0], slot[1] - 160];
      const at = Math.max(step.landed, 120) + dealt * 110;
      const f = fly(cardFace('wound', { cls: 'card' }), 'wounding', start, slot, { s0: 0.22, s1: 1, r0: -25, o1: 1, delay: at, ms: 560, lift: 70 });
      f.style.setProperty('--glow', '#ff4a3a');
      arrive(el, at + 540, true);
      // It lands with a red flash, and the whole hand shudders.
      if (dealt === 0) {
        run(handEl, [0, -5, 5, -4, 3, -1, 0].map((d) => ({ transform: `translateX(${d}px)` })), 420, at + 560, 'linear');
        const hr = handEl.getBoundingClientRect();
        if (onScreen(hr)) {
          const flash = spawn('', 'handflash', hr.left, hr.top, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], 600, at + 540, 'ease-out');
          flash.style.width = `${hr.width}px`;
          flash.style.height = `${hr.height}px`;
        }
      }
      lasts(at + 980);
    } else if (from === 'table') {
      // Taken back (Undo plays the card backwards): it lifts off the table where it lay and returns to its place.
      const lay = onTable(id);
      const start = lay ? centre(lay.rect) : table;
      if (!start) return;
      const at = (lay ? 120 : dealFrom) + dealt * 90;
      fly(cardFace(id, { cls: 'card' }), 'tossed', start, slot, { s0: lay ? (lay.side ? lay.rect.height : lay.rect.width) / 138 : 0.6, r0: lay?.side ? 90 : 0, s1: 1, o1: 1, delay: at, ms: 520, lift: 50 });
      arrive(el, at + 500, false);
      lasts(at + 760);
    } else {
      // Dealt from a pile face down, turned up where it lands.
      const pileAt = from === 'draw' ? drawAt : discardAt;
      if (!pileAt) return;
      const at = dealFrom + dealt * 110;
      fly(back(now.width, now.height), 'dealt', centre(pileAt), slot, { s0: 0.2, s1: 1, r0: -18, r1: 0, delay: at, ms: 560, lift: 60, flipOut: true });
      turnUp(el, at + 540);
      if (from === 'draw') dealings.push(at);
      if (dealt === 0) run(document.querySelector(`.pilebtn[data-pile="${from}"]`) ?? el, [{ transform: 'translateY(0)' }, { transform: 'translateY(-4px)', offset: 0.3 }, { transform: 'translateY(0)' }], 240, at);
      lasts(at + 820);
    }
    dealt++;
  });

  // Cards that reach a pile without passing through the hand: a new card won, a poisoned Wound, one shuffled back.
  const extra = each(dDiscard, 1);
  const heroAt = onScreen(hero) ? centre(hero) : null;
  extra.filter((id) => id === 'wound').forEach((_, n) => {
    if (!heroAt || !discardAt) return;
    const at = Math.max(step.landed, 120) + 200 + n * 120;
    fly(cardFace('wound', { cls: 'card' }), 'wounding', heroAt, centre(discardAt), { s0: 0.22, s1: 0.18, r1: 14, o1: 0.4, delay: at, ms: 620, lift: 70 });
    thump('discard', at + 580);
    lasts(at + 620);
  });
  for (const id of each(dDiscard, -1)) {
    // Gone from the discard pile without a trace: a Wound healed by a glade.
    if (!discardAt || id !== 'wound') continue;
    const [x, y] = centre(discardAt);
    sparks(x, y, '#9dffb0', 100, 8, 24);
    thump('discard', 100);
  }
  gained.forEach((id, n) => lasts(prize(id, step, drawAt, n)));
  // The numbers on the pile buttons follow the cards: the discard pile counts up as each lands on it, the draw pile
  // down as each is dealt.
  if (step.pileCounts) {
    tick('discard', step.pileCounts.get('discard'), landings.discard ?? []);
    if (!round) tick('draw', step.pileCounts.get('draw'), dealings);
  }
  return { ms: Math.max(total, others), hand: true, playedFrom };
}

/**
 * A card won (an Advanced Action, Spell or Artifact): it rises from the offer it was taken from, or from the
 * middle of the table if it came from a face-down deck, is held up in a golden light, and goes to the hero's
 * draw pile or, when their hand is not on screen, to their portrait.
 */
function prize(id: string, step: CardStep, to: DOMRect | undefined, n: number): number {
  const table = tableSpot();
  if (!table) return 0;
  const offer = step.keys.get(`offer-${id}`)?.rect;
  const start: [number, number] = onScreen(offer) ? centre(offer) : [table[0], table[1] + 60];
  const hold: [number, number] = [table[0] + n * 40, table[1] - 40];
  const delay = 150 + n * 260;
  const dest = to ?? document.querySelector(`[data-key="portrait-${step.actor}"]`)?.getBoundingClientRect();
  const end: [number, number] = onScreen(dest) ? centre(dest) : [hold[0], hold[1] - 120];
  const s0 = onScreen(offer) ? offer.width / 138 : 0.3;
  const at = (p: [number, number], s: number, r = 0) => `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px) translate(-50%, -50%) scale(${s}) rotate(${r}deg)`;
  const el = spawn(cardFace(id, { cls: 'card' }), 'flycard prize', 0, 0, [
    { transform: at(start, s0), opacity: 0.9 },
    { transform: at(hold, 1.15), opacity: 1, offset: 0.28 },
    { transform: at(hold, 1.1), opacity: 1, offset: 0.7 },
    { transform: at(end, 0.15, 10), opacity: 0.3 },
  ], 1650, delay, 'cubic-bezier(.35,.6,.35,1)');
  el.style.setProperty('--glow', CARDS[id]?.type === 'spell' ? '#b79cff' : '#ffd76a');
  spawn('', 'rays', hold[0], hold[1], [
    { transform: 'translate(-50%, -50%) scale(.3) rotate(0deg)', opacity: 0 },
    { transform: 'translate(-50%, -50%) scale(1) rotate(40deg)', opacity: 0.9, offset: 0.35 },
    { transform: 'translate(-50%, -50%) scale(1.15) rotate(90deg)', opacity: 0 },
  ], 1300, delay + 250, 'ease-out');
  sparks(hold[0], hold[1], '#ffe08a', delay + 420, 12, 90);
  if (to) thump('draw', delay + 1600);
  return delay + 1650;
}

/**
 * A hero whose hand is not on screen: small card backs leave or join their portrait as they draw and discard,
 * and a card they win flies there.
 */
function portraitMotion(step: CardStep, shown: number | null): number {
  if (step.actor === shown) return 0;
  const a = step.prev.players[step.actor];
  const b = step.next.players[step.actor];
  const portrait = document.querySelector(`[data-key="portrait-${step.actor}"]`)?.getBoundingClientRect();
  if (!a || !b || !onScreen(portrait)) return 0;
  const [px, py] = centre(portrait);
  const drew = Math.min(6, Math.max(0, a.deck.length + a.tacticStore.length - b.deck.length - b.tacticStore.length));
  const tossed = Math.min(6, Math.max(0, b.discard.length - a.discard.length));
  let total = 0;
  for (let n = 0; n < tossed; n++) {
    const angle = -0.9 + n * 0.35;
    fly(back(22, 31), 'tossed mini', [px, py], [px + Math.cos(angle) * 70, py + Math.sin(angle) * 40], { s0: 0.5, s1: 1, r1: 20 + n * 8, o1: 0, delay: n * 60, ms: 520, lift: 12 });
    total = Math.max(total, n * 60 + 520);
  }
  for (let n = 0; n < drew; n++) {
    const angle = Math.PI + 0.6 - n * 0.3;
    fly(back(22, 31), 'dealt mini', [px + Math.cos(angle) * 70, py + Math.sin(angle) * 40 - 20], [px, py], { s0: 1, s1: 0.4, r0: -20, o1: 0, delay: 200 + n * 80, ms: 480, lift: 16 });
    total = Math.max(total, 200 + n * 80 + 480);
  }
  if (drew || tossed) {
    const pic = document.querySelector(`[data-key="portrait-${step.actor}"]`);
    if (pic) run(pic, [{ transform: 'scale(1)' }, { transform: 'scale(1.1)', offset: 0.4 }, { transform: 'scale(1)' }], 360, Math.max(0, total - 300));
  }
  for (const [i, id] of each(delta(owned(a), owned(b)), 1).entries()) total = Math.max(total, prize(id, step, undefined, i));
  return total;
}

// ---------------------------------------------------------------- mana

/** The payments an action makes, in order. */
export function paymentsOf(action: Action): Payment[] {
  if ('ops' in action) return action.ops.flatMap((o) => (o.op === 'pay' ? [o.payment] : []));
  if (action.type === 'buy' && action.payment) return [action.payment];
  return [];
}

/**
 * Mana spent flies as a glowing drop from where it was (a Source die, a token, a crystal) to what it pays for:
 * the card on the table, the Unit or the Skill.
 */
export function manaMotion(step: CardStep, dice: { color: string }[], reverse = false): number {
  const pays = paymentsOf(step.action);
  if (!pays.length) return 0;
  const id = step.actor;
  const a = step.action;
  let target: DOMRect | undefined;
  if (a.type === 'useUnit') target = [...document.querySelectorAll<HTMLElement>(`[data-key^="unit-${id}-${a.unit}-"]`)][0]?.getBoundingClientRect();
  if (a.type === 'useSkill') target = document.querySelector(`[data-key="skill-${id}-${a.skill}"]`)?.getBoundingClientRect();
  // Taken back, the card being paid for lay on the table: the mana leaves it from there.
  if (reverse && a.type === 'playCard') target = [...step.keys].filter(([k]) => k.startsWith('table-')).pop()?.[1].rect;
  const table = tableSpot();
  const to: [number, number] | null = onScreen(target) ? centre(target) : table ? [table[0], table[1] - 30] : null;
  if (!to) return 0;
  // Where each payment came from: on the old screen going forward, on the new one when it is given back.
  const rectOf = (key: string, watch: boolean): DOMRect | undefined => reverse
    ? document.querySelector(watch ? `[data-watch="${key}"]` : `[data-key="${key}"]`)?.getBoundingClientRect()
    : watch ? step.numRects.get(key) : step.keys.get(key)?.rect;
  let total = 0;
  pays.forEach((pay, n) => {
    let from: DOMRect | undefined;
    let colour: string;
    switch (pay.from) {
      case 'die': case 'stolen': case 'blackDie':
        // A stolen die leaves from where it is shown: beside the hero's mana, or else beside their name.
        from = pay.from === 'stolen' ? [`stolen-${id}`, `pstolen-${id}`].map((key) => rectOf(key, false)).find(onScreen) : undefined;
        from ??= rectOf(`die-${pay.index}`, false);
        colour = pay.from === 'blackDie' ? 'black' : dice[pay.index]?.color === 'gold' || dice[pay.index]?.color === 'black' ? dice[pay.index].color : pay.as;
        break;
      case 'crystal': from = rectOf(`tc${id}-${pay.color}`, true) ?? rectOf(`c${id}-${pay.color}`, true); colour = pay.color; break;
      case 'token': from = rectOf(`t${id}-${pay.color}`, true); colour = pay.color; break;
      case 'goldToken': from = rectOf(`t${id}-gold`, true); colour = 'gold'; break;
      default: from = rectOf(`t${id}-black`, true); colour = 'black';
    }
    if (!onScreen(from)) return;
    const source = centre(from);
    const delay = n * 110;
    const c = manaColor(colour);
    const [start, end] = reverse ? [to, source] : [source, to];
    const orb = fly('<i></i>', 'orb', start, end, { s0: 0.6, s1: 1.1, o1: 1, delay, ms: 460, lift: 50 });
    orb.style.setProperty('--mana', c);
    sparks(end[0], end[1], c === '#2a2730' ? '#a58cff' : c, delay + 440, 7, 26);
    total = Math.max(total, delay + 520);
  });
  return total;
}

// ---------------------------------------------------------------- a card played (G41)

/**
 * The cards played this turn, lying on the table at the foot of the map until the turn ends; a card played sideways
 * lies sideways. Each card is laid out at the size it is shown (the stylesheet zooms it, so it is drawn small rather
 * than drawn large and shrunk), and a sideways one is turned once, on whole pixels, inside a holder with room for it
 * lying down (G49). Each is keyed by its place, with the card (and whether it is sideways) as its state, so a card can
 * fly to its own spot when played, and from it when the table is swept or a play is taken back.
 */
export function tableCards(ids: string[], sideways: boolean[], attrs: (id: string) => string): string {
  if (!ids.length) return '';
  return `<div class="tablecards" role="group" aria-label="Cards played this turn"><span class="tlabel">In play</span>${ids.map((id, i) =>
    `<div class="tcard${sideways[i] ? ' side' : ''}" data-key="table-${i}" data-state="${id}${sideways[i] ? ':side' : ''}"><div class="tpos">${cardFace(id, { cls: 'card', attrs: attrs(id) })}</div></div>`).join('')}</div>`;
}

/** What a play does, for its flourish: the first effect it has, or the sideways one. */
export function effectOf(action: Action): string {
  if (action.type !== 'playCard' && action.type !== 'useUnit') return '';
  const mode = action.type === 'playCard' ? action.mode : 'basic';
  if (mode.startsWith('sideways')) return mode.slice(8).toLowerCase();
  const op = action.ops.find((o) => ['move', 'influence', 'attack', 'block', 'heal'].includes(o.op)) as { op: string; kind?: string } | undefined;
  return op ? (op.op === 'attack' && op.kind === 'ranged' ? 'ranged' : op.op === 'attack' && op.kind === 'siege' ? 'siege' : op.op) : 'special';
}

const KCOLOUR: Record<string, string> = { red: '#ff6a4a', blue: '#5aa8ff', green: '#6fd36a', white: '#f4efe0', none: '#ffd76a' };

/**
 * A card played to the table. It lifts out of the hand, turns to face the player at a size that can be read, the
 * half used glows in the card's colour (a sideways card turns sideways), its effect gives a small flourish, and it
 * settles in its place among the cards in play. Spells play over a ring of runes, Artifacts in a golden light, and
 * an Artifact thrown away burns up instead of settling. Under a second in all.
 */
export function playToTable(step: { action: Action; next: GameState; actor: number; cardId: string }, from: DOMRect): number {
  const { action, next, actor, cardId } = step;
  const hold = tableSpot();
  if (!hold || action.type !== 'playCard') return 0;
  const def = CARDS[cardId];
  const mode: PlayMode = action.mode;
  const side = mode.startsWith('sideways');
  const p = next.players[actor];
  const burnt = def?.type === 'artifact' && mode === 'strong';
  const index = p.playArea.lastIndexOf(cardId);
  const slot = index >= 0 ? document.querySelector<HTMLElement>(`.tablecards [data-key="table-${index}"]`) : null;
  const slotRect = slot?.getBoundingClientRect();
  // The card, drawn large, on the effects layer; its size is measured before it moves.
  const el = document.createElement('div');
  el.className = `fxi flycard played${burnt ? ' burnt' : ''}`;
  el.style.left = '0px';
  el.style.top = '0px';
  el.innerHTML = cardFace(cardId, { cls: 'big' });
  layer().appendChild(el);
  const face = el.firstElementChild as HTMLElement | null;
  const width = face?.offsetWidth || 240;
  const colour = KCOLOUR[def?.color ?? 'none'] ?? KCOLOUR.none;
  el.style.setProperty('--kc', colour);
  el.style.setProperty('--glow', burnt ? '#ff9a3a' : colour);
  // The half used glows.
  if (!side) face?.querySelector(mode === 'strong' ? '.fx.strong' : '.fx:not(.strong)')?.classList.add('lit');
  const [fx, fy] = centre(from);
  const [hx, hy] = [hold[0], hold[1] - 30];
  const s0 = Math.max(0.2, from.width / width);
  const sHold = Math.min(0.9, 200 / width);
  const turn = side ? 90 : 0;
  const ms = 920;
  const at = (x: number, y: number, s: number, r: number) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%) scale(${s.toFixed(3)}) rotate(${r}deg)`;
  const frames: Keyframe[] = [
    { transform: at(fx, fy, s0, 0), opacity: 1 },
    // Lifted out of the hand.
    { transform: at(fx, fy - 26, s0 * 1.08, -3), opacity: 1, offset: 0.12 },
    // Turned to face the player, at a size that reads.
    { transform: at(hx, hy, sHold * 1.04, turn), opacity: 1, offset: 0.34 },
    { transform: at(hx, hy, sHold, turn), opacity: 1, offset: 0.66 },
  ];
  if (burnt) {
    frames.push({ transform: at(hx, hy - 30, sHold * 0.85, 4), opacity: 0, filter: 'sepia(1) brightness(.5)' });
  } else if (slot && slotRect && onScreen(slotRect)) {
    const [sx, sy] = centre(slotRect);
    const sEnd = (side ? slotRect.height : slotRect.width) / width;
    frames.push({ transform: at(sx, sy - 6, sEnd * 1.05, turn), opacity: 1, offset: 0.92 });
    frames.push({ transform: at(sx, sy, sEnd, turn), opacity: 1 });
    // The card in its place appears as this one lands there, with a little settle.
    run(slot, [{ opacity: 0 }, { opacity: 1 }], 40, ms - 30, 'linear');
    run(slot, [{ transform: 'translateY(-4px)' }, { transform: 'translateY(0)' }], 180, ms, BACK);
  } else {
    frames.push({ transform: at(hx, hy - 40, sHold * 0.7, turn), opacity: 0 });
  }
  const a = run(el, frames, ms, 0, 'cubic-bezier(.3,.6,.3,1)');
  if (a) a.onfinish = () => el.remove(); else el.remove();
  // Behind it, a Spell's runes or an Artifact's light; on it, the flourish of what it does.
  if (def?.type === 'spell') {
    spawn('', 'runes', hx, hy, [
      { transform: 'translate(-50%, -50%) scale(.4) rotate(0deg)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(90deg)', opacity: 0.95, offset: 0.4 },
      { transform: 'translate(-50%, -50%) scale(1.1) rotate(200deg)', opacity: 0 },
    ], 760, 260, 'ease-out');
  } else if (def?.type === 'artifact') {
    spawn('', 'rays', hx, hy, [
      { transform: 'translate(-50%, -50%) scale(.3) rotate(0deg)', opacity: 0 },
      { transform: 'translate(-50%, -50%) scale(.9) rotate(40deg)', opacity: 0.9, offset: 0.4 },
      { transform: 'translate(-50%, -50%) scale(1) rotate(80deg)', opacity: 0 },
    ], 760, 260, 'ease-out');
  }
  flourish(effectOf(action), hx, hy, width * sHold, 330, actor, colour);
  if (burnt) sparks(hx, hy - 20, '#ffb04a', ms * 0.7, 14, 90);
  return ms;
}

/**
 * The sign of what a play does, made where the card is held: Move leaves footprints toward the hero, Attack a
 * slash, Block a shimmer over a shield, Influence a sparkle, Healing a soft green glow.
 */
export function flourish(kind: string, x: number, y: number, w: number, delay: number, actor: number, colour: string): void {
  switch (kind) {
    case 'move': {
      const hero = document.querySelector(`#map [data-key="hero-${actor}"]`)?.getBoundingClientRect();
      const [tx, ty] = onScreen(hero) ? centre(hero) : [x + 120, y - 80];
      const n = 7;
      const angle = Math.atan2(ty - y, tx - x) * 180 / Math.PI + 90;
      for (let i = 0; i < n; i++) {
        const t = 0.12 + i * (0.8 / n);
        const side = i % 2 ? 1 : -1;
        const len = Math.hypot(tx - x, ty - y) || 1;
        const px = x + (tx - x) * t - (ty - y) / len * 6 * side;
        const py = y + (ty - y) * t + (tx - x) / len * 6 * side;
        spawn('', 'print', px, py, [
          { transform: `translate(-50%, -50%) rotate(${angle}deg) scale(.4)`, opacity: 0 },
          { transform: `translate(-50%, -50%) rotate(${angle}deg) scale(1)`, opacity: 0.9, offset: 0.2 },
          { transform: `translate(-50%, -50%) rotate(${angle}deg) scale(1)`, opacity: 0 },
        ], 700, delay + i * 70, 'ease-out');
      }
      break;
    }
    case 'attack': case 'ranged': case 'siege': {
      const art = kind === 'attack'
        ? '<svg width="150" height="150" viewBox="-42 -42 84 84"><path d="M-34 22Q-6-40 34-22Q0-22-34 22Z" fill="#ffb04a" stroke="#fff" stroke-width="1.5"/><path d="M-26 30Q4-18 36-8" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".85"/></svg>'
        : '<svg width="160" height="40" viewBox="0 0 160 40"><path d="M4 20H140" stroke="#fff" stroke-width="3" stroke-linecap="round"/><path d="M140 10 158 20 140 30Z" fill="#ffd76a" stroke="#fff"/><path d="M4 20 18 10M4 20 18 30" stroke="#ffb04a" stroke-width="3"/></svg>';
      spawn(art, 'hitfx', x, y, kind === 'attack' ? [
        { transform: 'translate(-50%, -50%) scale(.3) rotate(-40deg)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.05) rotate(0deg)', opacity: 1, offset: 0.35 },
        { transform: 'translate(-50%, -50%) scale(1.3) rotate(10deg)', opacity: 0 },
      ] : [
        { transform: 'translate(-120%, -50%) rotate(-12deg) scaleX(.4)', opacity: 0 },
        { transform: 'translate(-50%, -50%) rotate(-12deg) scaleX(1)', opacity: 1, offset: 0.4 },
        { transform: 'translate(40%, -50%) rotate(-12deg) scaleX(1)', opacity: 0 },
      ], 420, delay);
      break;
    }
    case 'block': {
      spawn(iconSvg('block', 64), 'shieldfx', x, y, [
        { transform: 'translate(-50%, -50%) scale(.4)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.1)', opacity: 1, offset: 0.3 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1, offset: 0.7 },
        { transform: 'translate(-50%, -50%) scale(1.2)', opacity: 0 },
      ], 560, delay, BACK);
      const band = spawn('', 'shimmer', x, y, [
        { transform: `translate(-50%, -50%) translateX(${-w * 0.6}px) skewX(-20deg)`, opacity: 0 },
        { transform: 'translate(-50%, -50%) translateX(0) skewX(-20deg)', opacity: 0.9, offset: 0.5 },
        { transform: `translate(-50%, -50%) translateX(${w * 0.6}px) skewX(-20deg)`, opacity: 0 },
      ], 520, delay + 120, 'ease-in-out');
      band.style.height = `${(w * 1.4).toFixed(0)}px`;
      break;
    }
    case 'influence':
      sparks(x, y, '#ffe08a', delay, 12, w * 0.55);
      sparks(x, y - 10, '#fff3c4', delay + 160, 8, w * 0.35);
      for (let i = 0; i < 3; i++) {
        spawn(iconSvg('influence', 18), 'emblem', x + (i - 1) * 26, y, [
          { transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 },
          { transform: 'translate(-50%, -110%) scale(1.1)', opacity: 1, offset: 0.4 },
          { transform: 'translate(-50%, -220%) scale(.9)', opacity: 0 },
        ], 700, delay + i * 90, BACK);
      }
      break;
    case 'heal':
      spawn('', 'healglow', x, y, [
        { transform: 'translate(-50%, -50%) scale(.4)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 0.9, offset: 0.4 },
        { transform: 'translate(-50%, -50%) scale(1.2)', opacity: 0 },
      ], 760, delay, 'ease-out').style.setProperty('--w', `${(w * 1.3).toFixed(0)}px`);
      for (let i = 0; i < 8; i++) {
        spawn('', 'spark', x + (i - 3.5) * w * 0.1, y + 20, [
          { transform: 'translate(-50%, -50%) scale(.5)', opacity: 0 },
          { transform: 'translate(-50%, -50%) translateY(-30px) scale(1)', opacity: 1, offset: 0.4 },
          { transform: 'translate(-50%, -50%) translateY(-70px) scale(.4)', opacity: 0 },
        ], 760, delay + i * 50, 'ease-out').style.setProperty('--spark', '#9dffb0');
      }
      break;
    default:
      sparks(x, y, colour, delay, 10, w * 0.5);
  }
}
