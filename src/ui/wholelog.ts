/**
 * The whole log (Sam, 2026-12-30: "expand it to a much bigger panel and scroll all the way to down to the very first
 * moves of the game ... so that each line break differentiates player's turns"). The small log stays where it is; its
 * button opens this panel over the game: every move since the game began, newest first as in the small one, each
 * turn a block of its own under its hero's name, the blocks by Round. What the lines say is worked out from the
 * game's history, only while the panel is open, in the words of the small log (`main.ts` gives them).
 *
 * A game begun before histories were kept (2026-12-30) has only the lines its log still had. Those are told as they
 * are, turn by turn as far as the names in them show it, and the end of the panel says that the first moves are gone.
 */
import type { GameState } from '../engine';
import { encyclopediaOpen } from './encyclopedia';
import { esc } from './text';
import { hideTips } from './tooltip';

/** One block of the log: a hero's turn, the tactics chosen for a Round, or a word on the game itself. Lines are oldest first. */
export interface LogBlock {
  /** Its own name, by which it is found again when the log grows. */
  key: string;
  kind: 'turn' | 'tactics' | 'banners' | 'game';
  /** Null for the tactics, which everyone chooses, and for what no hero did. */
  pid: number | null;
  /** Null where it is not known (lines kept by an older page). */
  round: number | null;
  time: GameState['time'] | null;
  lines: string[];
  under?: boolean;
}

/** Turns told in words, for a saved game whose history does not go back to them. */
export interface Early { turns: Omit<LogBlock, 'key' | 'under'>[]; /** There were moves before these. */ cut: boolean }
export const noEarly = (): Early => ({ turns: [], cut: false });
/** The most of them a save carries, in characters: about two long games' worth. */
const EARLY_ROOM = 40_000;

/** Turns let go from the history, added to those already told. The oldest go once it is too much to keep. */
export function moreEarly(was: Early, turns: Early['turns']): Early {
  const all = [...was.turns, ...turns.filter((t) => t.lines.length)];
  let { cut } = was;
  let size = all.reduce((n, t) => n + JSON.stringify(t).length, 0);
  while (size > EARLY_ROOM && all.length) { size -= JSON.stringify(all.shift()).length; cut = true; }
  return { turns: all, cut };
}

/** As it was kept with a game, checked; null if it is not that. */
export function readEarly(x: unknown, heroes: number): Early | null {
  const e = x as Early | null | undefined;
  if (!e || !Array.isArray(e.turns)) return null;
  const num = (v: unknown): number | null => (Number.isInteger(v) ? (v as number) : null);
  return {
    cut: !!e.cut,
    turns: e.turns.filter((t) => t && Array.isArray(t.lines) && t.lines.length).map((t) => {
      const pid = num(t.pid);
      return {
        kind: (['turn', 'tactics', 'banners', 'game'] as const).find((k) => k === t.kind) ?? 'game',
        pid: pid !== null && pid >= 0 && pid < heroes ? pid : null, round: num(t.round), time: t.time === 'day' || t.time === 'night' ? t.time : null, lines: t.lines.map(String),
      };
    }),
  };
}

const REWOUND = /rewound the game to |took the rewind back/;
/**
 * The lines of a log that are older than what the history tells (`told`, oldest first): the log ends as the history
 * does. `cut`: the log itself had lost its first lines (it was kept with a game as its last 60), or never had them.
 */
export function olderLines(log: readonly string[], told: readonly string[]): { lines: string[]; cut: boolean } {
  const own = log.filter((l) => !REWOUND.test(l));
  const cut = log.length >= 60 || own.length < log.length || !log.length;
  let same = 0;
  while (same < own.length && same < told.length && own[own.length - 1 - same] === told[told.length - 1 - same]) same++;
  if (same === told.length) return { lines: own.slice(0, own.length - same), cut };
  // The history reaches back further than the log, or some line is worded otherwise: only what is surely older is told.
  if (same === own.length) return { lines: [], cut: true };
  const first = own.indexOf(told[0]);
  return { lines: own.slice(0, first >= 0 ? first : Math.max(0, own.length - told.length)), cut: cut || first < 0 };
}

const TACTIC = /^Tactic \d+: /;
/** Loose lines of a log as turns: a turn ends where another hero's lines begin, or with its End turn. */
export function linesAsTurns(lines: readonly string[], names: readonly string[]): Early['turns'] {
  const out: Early['turns'] = [];
  let ended = false;
  for (const line of lines) {
    const pid = names.map((n, i) => ({ n, i })).filter(({ n }) => line.startsWith(`${n}: `)).sort((a, b) => b.n.length - a.n.length)[0]?.i ?? null;
    const said = pid === null ? line : line.slice(names[pid].length + 2);
    const kind: LogBlock['kind'] = pid === null ? 'game' : TACTIC.test(said) ? 'tactics' : 'turn';
    const last = out[out.length - 1];
    const same = last?.kind === kind && (kind !== 'turn' || (last.pid === pid && !ended));
    if (same) last.lines.push(line); else out.push({ kind, pid: kind === 'tactics' ? null : pid, round: null, time: null, lines: [line] });
    ended = /^End (?:your last )?turn/.test(said);
  }
  return out;
}

export interface LogLook {
  s: GameState;
  /** Oldest first. */
  blocks: LogBlock[];
  /** Where it all begins: what the end of the panel says. */
  begins: string;
  /** One line as the small log draws it, without the hero's name where the heading has it. */
  line: (said: string) => string;
  color: (pid: number) => string;
  portrait: (pid: number) => string;
  /** The person who plays this hero, where that is somebody else than the hero's name says. */
  player: (pid: number) => string;
}
export interface LogSource {
  /** What there is to show; null if the game is not on screen now, and the panel closes. */
  look: () => LogLook | null;
  /** Something that changes with every move, undo and rewind, and with nothing else. */
  mark: () => string;
  /** A space named in a line was clicked: the panel makes way for the map. */
  place: (k: string) => void;
  closed: () => void;
}

let from: LogSource | null = null;
let shownMark = '';
/** Only this hero's turns are shown; null for everyone's. */
let only: number | null = null;
/** Where the panel stood when it made way for the map, to go on reading from there. */
let left: { from: string; only: number | null; end: number } | null = null;
let focused: HTMLElement | null = null;

const root = (): HTMLElement | null => document.getElementById('wholelog');
const scroller = (): HTMLElement | null => root()?.querySelector<HTMLElement>('.wl-body') ?? null;
export const wholeLogOpen = (): boolean => typeof document !== 'undefined' && !!root();

const word = (t: GameState['time'] | null): string => (t === 'day' ? 'Day' : t === 'night' ? 'Night' : '');
const roundName = (b: Pick<LogBlock, 'round'>): string => (b.round === null ? 'Earlier' : `Round ${b.round}`);

function blockHtml(b: LogBlock, o: LogLook): string {
  const lines = only !== null && b.kind === 'tactics' ? b.lines.filter((l) => l.startsWith(`${o.s.players[only!].name}: `)) : b.lines;
  if (!lines.length) return '';
  const who = b.pid === null ? null : o.s.players[b.pid];
  const own = who ? `${who.name}: ` : '';
  const title = who ? `${who.name}'s ${b.kind === 'banners' ? 'Banners' : 'turn'}` : b.kind === 'tactics' ? 'Tactics chosen' : '';
  const player = who ? o.player(b.pid!) : '';
  const when = b.round === null ? '' : `Round ${b.round}${b.time ? ` · ${word(b.time)}` : ''}`;
  const head = title ? `<h4>${who ? o.portrait(b.pid!) : ''}<b>${esc(title)}</b>${player ? `<span class="wl-player">${esc(player)}</span>` : ''}${b.under ? '<i>under way</i>' : ''}${when ? `<small>${when}</small>` : ''}</h4>` : '';
  return `${head}${[...lines].reverse().map((l) => `<p>${o.line(own && l.startsWith(own) ? l.slice(own.length) : l)}</p>`).join('')}`;
}

/** Bring the children of `el` to `parts`, in their order, touching only those that changed. */
function patch(el: HTMLElement, parts: { key: string; cls: string; html?: string; style?: string; fill?: (into: HTMLElement) => void }[]): void {
  const was = new Map([...el.children].map((c) => [(c as HTMLElement).dataset.k ?? '', c as HTMLElement & { said?: string }]));
  let next: Element | null = el.firstElementChild;
  for (const p of parts) {
    let node = was.get(p.key);
    if (!node) { node = document.createElement('section'); node.dataset.k = p.key; }
    was.delete(p.key);
    if (node.className !== p.cls) node.className = p.cls;
    if (p.style !== undefined && node.getAttribute('style') !== p.style) node.setAttribute('style', p.style);
    if (p.html !== undefined && node.said !== p.html) { node.innerHTML = p.html; node.said = p.html; }
    p.fill?.(node);
    if (node === next) next = next.nextElementSibling; else el.insertBefore(node, next);
  }
  for (const gone of was.values()) gone.remove();
}

function draw(o: LogLook): void {
  const el = root()!;
  if (only !== null && !o.s.players[only]) only = null;
  // The Rounds, newest first, each with its blocks, newest first.
  const rounds: { key: string; round: number | null; time: LogBlock['time']; blocks: { b: LogBlock; html: string }[] }[] = [];
  for (const b of [...o.blocks].reverse()) {
    if (only !== null && b.pid !== null && b.pid !== only) continue;
    const html = blockHtml(b, o);
    if (!html) continue;
    let r = rounds[rounds.length - 1];
    if (!r || r.round !== b.round) rounds.push(r = { key: `r${b.round ?? 'x'}`, round: b.round, time: b.time, blocks: [] });
    r.blocks.push({ b, html });
  }
  const go = (to: string, text: string, title: string): string => `<button data-wl-go="${to}" title="${title}">${text}</button>`;
  const heroes = o.s.players.length > 1 ? `<div class="wl-row" role="group" aria-label="Whose turns to show"><span>Show</span><button data-wl-only="" aria-pressed="${only === null}">Everyone</button>${o.s.players.map((p) => `<button data-wl-only="${p.id}" aria-pressed="${only === p.id}" style="--hero:${o.color(p.id)}">${o.portrait(p.id)}<b>${esc(p.name)}</b></button>`).join('')}</div>` : '';
  const bar = `<div class="wl-row" role="group" aria-label="Go to"><span>Go to</span>${go('top', 'Newest', 'The latest move')}${rounds.map((r) => go(r.key, roundName(r), r.round === null ? 'The turns before the Rounds were kept' : `Round ${r.round}, ${word(r.time).toLowerCase()}`)).join('')}${go('end', 'First moves', 'The very beginning')}</div>${heroes}`;
  const barAt = el.querySelector<HTMLElement & { said?: string }>('.wl-bar')!;
  if (barAt.said !== bar) {
    const on = document.activeElement?.closest?.<HTMLElement>('.wl-bar button');
    const back = on && (on.dataset.wlGo !== undefined ? `[data-wl-go="${on.dataset.wlGo}"]` : `[data-wl-only="${on.dataset.wlOnly}"]`);
    barAt.innerHTML = bar;
    barAt.said = bar;
    if (back) barAt.querySelector<HTMLElement>(back)?.focus();
  }
  patch(scroller()!, [
    ...rounds.map((r) => ({
      key: r.key, cls: 'wl-round',
      fill: (into: HTMLElement) => patch(into, [
        { key: 'head', cls: 'wl-rhead', html: `<h3>${roundName(r)}</h3><small>${r.round === null ? 'The Round was not kept' : word(r.time)}</small>` },
        ...r.blocks.map(({ b, html }) => ({ key: b.key, cls: `wl-turn wl-${b.kind}${b.under ? ' wl-now' : ''}`, html, style: b.pid === null ? '' : `--hero:${o.color(b.pid)}` })),
      ]),
    })),
    { key: 'begins', cls: 'wl-begins', html: esc(rounds.length ? o.begins : 'Nothing has been played yet.') },
  ]);
}

/** After the screen was drawn: what has been played since is added, and the reader stays where they are. */
export function followWholeLog(): void {
  if (!from || !wholeLogOpen()) return;
  const mark = from.mark();
  if (mark === shownMark) return;
  const look = from.look();
  if (!look) return closeWholeLog();
  const body = scroller()!;
  // New moves come in at the top: someone reading further down is kept by their distance from the end.
  const fromEnd = body.scrollTop > 4 ? body.scrollHeight - body.scrollTop : null;
  draw(look);
  shownMark = mark;
  if (fromEnd !== null) body.scrollTop = body.scrollHeight - fromEnd;
}

export function openWholeLog(source: LogSource, game: string): void {
  if (wholeLogOpen()) return;
  const look = source.look();
  if (!look) return;
  from = source;
  const again = left?.from === game ? left : null;
  left = null;
  only = again?.only ?? null;
  focused = document.activeElement as HTMLElement | null;
  const el = document.createElement('div');
  el.id = 'wholelog';
  el.className = 'wholelog';
  el.dataset.game = game;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'The whole log');
  el.innerHTML = '<div class="wl-panel" tabindex="-1"><div class="wl-head"><div><h2>The whole log</h2><small>Newest first. Each block is one player\'s turn.</small></div><button data-wl-close title="Back to the game (Esc)">Close</button></div><div class="wl-bar"></div><div class="wl-body log" tabindex="0" role="log" aria-live="off" aria-label="Every move, newest first"></div></div>';
  document.body.appendChild(el);
  el.addEventListener('click', onClick);
  window.addEventListener('keydown', onKey, true);
  draw(look);
  shownMark = source.mark();
  const body = scroller()!;
  if (again) body.scrollTop = body.scrollHeight - again.end;
  body.focus({ preventScroll: true });
}

export function closeWholeLog(): void {
  const el = root();
  if (!el) return;
  window.removeEventListener('keydown', onKey, true);
  hideTips();
  el.remove();
  if (focused?.isConnected) focused.focus({ preventScroll: true });
  else document.querySelector<HTMLElement>('[data-logopen]')?.focus({ preventScroll: true });
  focused = null;
  from?.closed();
  from = null;
}

function toPlace(k: string): void {
  const body = scroller()!;
  const source = from!;
  left = { from: root()!.dataset.game!, only, end: body.scrollHeight - body.scrollTop };
  closeWholeLog();
  source.place(k);
}

function onClick(ev: MouseEvent): void {
  const t = ev.target as HTMLElement;
  if (t === root() || t.closest('[data-wl-close]')) return closeWholeLog();
  const at = t.closest<HTMLElement>('[data-place]')?.dataset.place;
  if (at) return toPlace(at);
  const body = scroller()!;
  const to = t.closest<HTMLElement>('[data-wl-go]')?.dataset.wlGo;
  if (to === 'top') body.scrollTop = 0;
  else if (to === 'end') body.scrollTop = body.scrollHeight;
  else if (to) [...body.children].find((c) => (c as HTMLElement).dataset.k === to)?.scrollIntoView?.({ block: 'start' });
  const who = t.closest<HTMLElement>('[data-wl-only]')?.dataset.wlOnly;
  if (who === undefined) return;
  only = who === '' ? null : Number(who);
  const look = from?.look();
  if (!look) return closeWholeLog();
  draw(look);
  body.scrollTop = 0;
}

function onKey(ev: KeyboardEvent): void {
  if (!root() || encyclopediaOpen()) return;
  const on = ev.target as HTMLElement | null;
  if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); closeWholeLog(); return; }
  if (ev.key === 'Enter' || ev.key === ' ') {
    const at = on?.closest?.<HTMLElement>('#wholelog [data-place]')?.dataset.place;
    if (at) { ev.preventDefault(); ev.stopImmediatePropagation(); toPlace(at); return; }
  }
  // Tab goes round within the panel, and no key plays the game behind it.
  if (ev.key === 'Tab') {
    const all = [...root()!.querySelectorAll<HTMLElement>('button, [tabindex="0"]')];
    const i = all.indexOf(document.activeElement as HTMLElement);
    const to = ev.shiftKey ? (i <= 0 ? all.length - 1 : -1) : i < 0 || i === all.length - 1 ? 0 : -1;
    if (to >= 0) { ev.preventDefault(); all[to]?.focus(); }
    return;
  }
  if (!on?.closest?.('#wholelog')) { ev.stopImmediatePropagation(); if (ev.key === 'Enter' || ev.key === ' ') ev.preventDefault(); }
}
