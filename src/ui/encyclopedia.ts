import { artDefs, iconSvg, placeIcon } from './art';
import { SITE_INFO, kw } from './glossary';
import { extraOf } from './painted';
import { CAT, CATS, entries, matches, namesakes, rank, type Cat, type Entry } from './entries';
import { bookMark } from './painted';
import { esc } from './text';
import { theme } from './theme';
import { hideTips } from './tooltip';
import { cutCards, wireCutCards } from './cardcut';

/**
 * The encyclopedia: every monster, site, Unit, card, Skill, tactic and terrain in one place, to search, filter,
 * sort and read. It opens over whatever is on screen (the first screen or a game in progress) as a layer of its
 * own on the page, so the game redrawing itself underneath never disturbs it, and it changes nothing in the game.
 *
 * Anything on the page with `data-enc-open` opens it when clicked. The value says where:
 *   ""                  as it was left
 *   "units"             a section
 *   "monsters:medusa"   one entry
 *   "monsters?group=keep"  a section with a filter set
 */

type View = Cat | 'all';

interface UiState {
  cat: View;
  query: string;
  filters: Record<string, Set<string>>;
  /** Per section: the sort key, and whether it runs the other way from its usual direction. */
  sort: Partial<Record<Cat, { key: string; flip: boolean }>>;
  sel: string | null;
  /** Entries visited through links, to go back to. */
  back: string[];
}

const KEEP = 'mw-encyclopedia';
const st: UiState = { cat: 'all', query: '', filters: {}, sort: {}, sel: null, back: [] };
try {
  const kept = JSON.parse(localStorage.getItem(KEEP) ?? 'null');
  if (kept && (kept.cat === 'all' || CAT[kept.cat as Cat])) st.cat = kept.cat;
  if (kept && typeof kept.sort === 'object') st.sort = kept.sort;
} catch { /* nothing kept */ }
const save = (): void => { try { localStorage.setItem(KEEP, JSON.stringify({ cat: st.cat, sort: st.sort })); } catch { /* not kept */ } };

const byKey = (): Map<string, Entry> => new Map(entries().map((e) => [e.key, e]));
let index: Map<string, Entry> | null = null;
const find = (key: string): Entry | undefined => (index ??= byKey()).get(key);

const root = (): HTMLElement | null => document.getElementById('encyclopedia');
export const encyclopediaOpen = (): boolean => !!root();

// ---------------------------------------------------------------- what is shown

function sortOf(cat: Cat): { key: string; asc: boolean; flip: boolean } {
  const def = CAT[cat];
  const chosen = st.sort[cat];
  const s = def.sorts.find((x) => x.key === chosen?.key) ?? def.sorts[0];
  const asc = !!s.asc !== !!(chosen?.key === s.key && chosen.flip);
  return { key: s.key, asc, flip: chosen?.key === s.key ? chosen.flip : false };
}

function passes(e: Entry, skip?: string): boolean {
  for (const [facet, values] of Object.entries(st.filters)) {
    if (facet === skip || !values.size) continue;
    if (!(e.facets[facet] ?? []).some((v) => values.has(v))) return false;
  }
  return true;
}

/** The entries on show, in order. In the overview every section is listed, each in its own order. */
function results(): Entry[] {
  const q = st.query.trim();
  const pool = entries().filter((e) => (st.cat === 'all' || e.cat === st.cat) && matches(e, q) && (st.cat === 'all' || passes(e)));
  const order = (cat: Cat) => {
    const s = sortOf(cat);
    return (a: Entry, b: Entry): number => {
      const r = rank(a, q) - rank(b, q);
      if (r) return r;
      const d = s.key === 'name' ? a.name.localeCompare(b.name) : (a.nums[s.key] ?? 0) - (b.nums[s.key] ?? 0);
      return (s.asc ? d : -d) || a.nums.default - b.nums.default;
    };
  };
  return CATS.flatMap((c) => pool.filter((e) => e.cat === c.id).sort(order(c.id)));
}

/** A name with the words searched for picked out. */
function marked(text: string, query: string): string {
  const words = query.toLowerCase().split(/\s+/).filter((w) => w.length > 0);
  if (!words.length) return esc(text);
  const lower = text.toLowerCase();
  const hit = new Array<boolean>(text.length).fill(false);
  for (const w of words) {
    let i = lower.indexOf(w);
    while (i >= 0) { for (let k = i; k < i + w.length; k++) hit[k] = true; i = lower.indexOf(w, i + w.length); }
  }
  let out = '';
  for (let i = 0; i < text.length;) {
    let j = i;
    while (j < text.length && hit[j] === hit[i]) j++;
    out += hit[i] ? `<mark>${esc(text.slice(i, j))}</mark>` : esc(text.slice(i, j));
    i = j;
  }
  return out;
}

const FLAG: Record<string, string> = { partial: 'Partly in', out: 'Not in game' };

/** Tile pictures, kept for as long as the visuals stay the same. */
const thumbs = new Map<string, string>();
let thumbsFor = '';
function thumb(e: Entry): string {
  if (thumbsFor !== theme().id) { thumbs.clear(); thumbsFor = theme().id; }
  let html = thumbs.get(e.key);
  if (html === undefined) { html = e.thumb(); thumbs.set(e.key, html); }
  return html;
}

function tile(e: Entry): string {
  return `<button class="enc-tile s-${e.status}${st.sel === e.key ? ' on' : ''}" data-key="${e.key}" aria-pressed="${st.sel === e.key}">
    <span class="enc-thumb">${thumb(e)}</span>
    <span class="enc-tbody"><b>${marked(e.name, st.query)}${e.aka ? ` <i>/ ${marked(e.aka, st.query)}</i>` : ''}</b><small>${esc(e.sub)}</small>
    ${e.tags.length ? `<span class="enc-tags">${e.tags.map((t) => `<span${tagTerm(t)}>${tagIcon(t)}${esc(t)}</span>`).join('')}</span>` : ''}</span>
    ${FLAG[e.status] ? `<em class="enc-flag">${FLAG[e.status]}</em>` : ''}</button>`;
}

function nav(all: Entry[]): string {
  const q = st.query.trim();
  const count = (cat: View) => all.filter((e) => (cat === 'all' || e.cat === cat) && matches(e, q)).length;
  const item = (id: View, label: string) => {
    const n = count(id);
    return `<button class="enc-cat${st.cat === id ? ' on' : ''}${n ? '' : ' none'}" data-cat="${id}"><span>${esc(label)}</span><i>${n}</i></button>`;
  };
  return item('all', 'Everything') + CATS.map((c) => item(c.id, c.label)).join('');
}

function tools(shown: Entry[]): string {
  const q = st.query.trim();
  if (st.cat === 'all') {
    return `<div class="enc-summary">${shown.length} ${shown.length === 1 ? 'entry' : 'entries'}${q ? ` for “${esc(q)}”` : ''}. <span class="dim">Pick a section on the left to filter and sort it.</span></div>`;
  }
  const def = CAT[st.cat];
  const base = entries().filter((e) => e.cat === st.cat && matches(e, q));
  const facets = def.facets.map((f) => {
    const chips = f.values.map(([v, label]) => {
      const on = st.filters[f.key]?.has(v) ?? false;
      const n = base.filter((e) => passes(e, f.key) && (e.facets[f.key] ?? []).includes(v)).length;
      if (!n && !on && !base.some((e) => (e.facets[f.key] ?? []).includes(v))) return '';
      return `<button class="enc-fchip${on ? ' on' : ''}${n || on ? '' : ' none'}" data-facet="${f.key}" data-value="${esc(v)}" aria-pressed="${on}">${esc(label)} <i>${n}</i></button>`;
    }).join('');
    return chips ? `<div class="enc-facet"><span class="enc-flabel">${esc(f.label)}</span>${chips}</div>` : '';
  }).join('');
  const s = sortOf(st.cat);
  const any = Object.values(st.filters).some((v) => v.size);
  return `${facets}<div class="enc-sortrow"><span class="enc-summary">${shown.length} of ${base.length}${q ? ` matching “${esc(q)}”` : ''}</span>
    ${any ? '<button class="enc-clear" data-clear>Clear filters</button>' : ''}
    <label class="enc-sort">Sort by <select data-sort>${def.sorts.map((x) => `<option value="${x.key}"${x.key === s.key ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
    <button class="enc-dir" data-dir title="Reverse the order">${s.key === 'name' ? (s.asc ? '↑ A to Z' : '↓ Z to A') : s.asc ? '↑ low to high' : '↓ high to low'}</button></div>`;
}

function grid(shown: Entry[]): string {
  if (!shown.length) {
    return `<div class="enc-empty"><b>Nothing found.</b><br>${st.query.trim() ? 'Try fewer or shorter words' : 'Try fewer filters'}${st.cat !== 'all' ? ', or search <button class="enc-link" data-cat="all">everything</button>' : ''}.</div>`;
  }
  if (st.cat !== 'all') return `<div class="enc-grid">${shown.map(tile).join('')}</div>`;
  return CATS.map((c) => {
    const list = shown.filter((e) => e.cat === c.id);
    return list.length ? `<h3 class="enc-group"><button class="enc-link" data-cat="${c.id}">${esc(c.label)}</button><i>${list.length}</i></h3><div class="enc-grid">${list.map(tile).join('')}</div>` : '';
  }).join('');
}

function detail(shown: Entry[]): string {
  const e = st.sel ? find(st.sel) : undefined;
  if (!e) {
    const intro = st.cat === 'all'
      ? `<h2>Encyclopedia</h2><p>Everything in the game, ${entries().length} entries in all. Click any of them to read all about it.</p>
        <div class="enc-overview">${CATS.map((c) => `<button class="enc-ov" data-cat="${c.id}"><b>${esc(c.label)}</b><i>${entries().filter((x) => x.cat === c.id).length}</i><small>${esc(c.blurb)}</small></button>`).join('')}</div>`
      : `<h2>${esc(CAT[st.cat].label)}</h2><p>${esc(CAT[st.cat].blurb)}</p><p class="dim">Narrow them down with the filters above the list, or click one to read all about it.</p>`;
    return `<div class="enc-dbody enc-intro">${intro}<p class="enc-keys"><kbd>/</kbd> search · <kbd>↑</kbd><kbd>↓</kbd> step through the list · <kbd>Esc</kbd> close</p></div>`;
  }
  const at = shown.findIndex((x) => x.key === e.key);
  const prev = at > 0 ? shown[at - 1] : null;
  const next = at >= 0 && at < shown.length - 1 ? shown[at + 1] : null;
  const back = st.back.length ? find(st.back[st.back.length - 1]) : undefined;
  const twins = namesakes(e);
  return `<div class="enc-dhead">${back ? `<button class="enc-back" data-back>← ${esc(back.name)}</button>` : ''}<span class="enc-crumb">${esc(CAT[e.cat].one)}</span><button class="enc-dclose" data-unselect title="Back to the list">✕</button></div>
    <div class="enc-dbody"><h2>${esc(e.name)}</h2>${e.aka ? `<div class="enc-aka">Strong side: <b>${esc(e.aka)}</b></div>` : ''}<div class="enc-dsub">${esc(e.sub)}</div>
    ${e.detail()}
    ${twins.length ? `<section class="enc-sec"><h3>Same name</h3><p class="enc-links">${twins.map((t) => `<button class="enc-link" data-enc-go="${t.key}">${esc(t.name)} (${esc(CAT[t.cat].one)})</button>`).join('')}</p></section>` : ''}
    </div>
    ${at >= 0 ? `<div class="enc-step">${prev ? `<button data-key="${prev.key}">‹ ${esc(prev.name)}</button>` : '<span></span>'}<span class="dim">${at + 1} / ${shown.length}</span>${next ? `<button data-key="${next.key}">${esc(next.name)} ›</button>` : '<span></span>'}</div>` : ''}`;
}

// ---------------------------------------------------------------- drawing

function draw(part: 'all' | 'list' | 'detail' = 'all'): void {
  const el = root();
  if (!el) return;
  const shown = results();
  if (part !== 'detail') {
    el.querySelector('.enc-cats')!.innerHTML = nav(entries());
    el.querySelector('.enc-tools')!.innerHTML = tools(shown);
    el.querySelector('.enc-results')!.innerHTML = grid(shown);
  } else {
    el.querySelectorAll<HTMLElement>('.enc-tile').forEach((t) => { const on = t.dataset.key === st.sel; t.classList.toggle('on', on); t.setAttribute('aria-pressed', String(on)); });
  }
  const pane = el.querySelector<HTMLElement>('.enc-detail')!;
  const keep = pane.dataset.sel === (st.sel ?? '') ? pane.scrollTop : 0;
  pane.innerHTML = detail(shown);
  // A card shown large keeps its text inside its box like any other (G80, G86): here it grows to hold it (G89).
  cutCards(pane);
  wireCutCards(pane);
  pane.dataset.sel = st.sel ?? '';
  pane.scrollTop = keep;
  el.classList.toggle('has-sel', !!st.sel);
  el.querySelector('.enc-tile.on')?.scrollIntoView?.({ block: 'nearest' });
}

function select(key: string | null, viaLink = false): void {
  if (viaLink && st.sel && key !== st.sel) st.back.push(st.sel);
  if (!viaLink) st.back = [];
  st.sel = key;
  draw('detail');
}

/** Follow a link inside the encyclopedia: to an entry, or to a section with a filter. */
function go(target: string): void {
  const [path, filter] = target.split('?');
  if (!path.includes(':')) {
    if (path === 'all' || CAT[path as Cat]) {
      st.cat = path as View;
      st.filters = {};
      if (filter) {
        st.query = '';
        for (const pair of filter.split('&')) { const [k, v] = pair.split('='); if (k && v) st.filters[k] = new Set([v]); }
        const input = root()?.querySelector<HTMLInputElement>('.enc-search');
        if (input) input.value = '';
        st.sel = null;
        st.back = [];
      }
      save();
      draw();
    }
    return;
  }
  if (find(path)) select(path, true);
}

function shell(): string {
  return `<div class="enc-panel">
    <header class="enc-head"><b class="enc-title">${bookMark(22)} Encyclopedia</b>
      <input class="enc-search" type="search" placeholder="Search monsters, sites, Units, cards, Skills…" aria-label="Search the encyclopedia" autocomplete="off" spellcheck="false" value="${esc(st.query)}">
      <button class="enc-close" data-close title="Close (Esc)">✕</button></header>
    <div class="enc-main"><nav class="enc-cats" aria-label="Sections"></nav>
      <section class="enc-list"><div class="enc-tools"></div><div class="enc-results"></div></section>
      <aside class="enc-detail" aria-live="polite"></aside></div></div>`;
}

function wire(el: HTMLElement): void {
  const input = el.querySelector<HTMLInputElement>('.enc-search')!;
  input.addEventListener('input', () => { st.query = input.value; draw('list'); });
  // A click on the dark surround closes it, as does the cross.
  el.addEventListener('click', (ev) => {
    const t = ev.target as HTMLElement;
    if (t === el) return close();
    const b = t.closest<HTMLElement>('button, [data-key]');
    if (!b) return;
    if (b.hasAttribute('data-close')) return close();
    if (b.dataset.encGo) return go(b.dataset.encGo);
    if (b.dataset.key) return select(b.dataset.key);
    if (b.dataset.cat) { st.cat = b.dataset.cat as View; st.filters = {}; save(); return draw(); }
    if (b.dataset.facet) {
      const set = (st.filters[b.dataset.facet] ??= new Set());
      const v = b.dataset.value!;
      if (set.has(v)) set.delete(v); else set.add(v);
      return draw('list');
    }
    if (b.hasAttribute('data-clear')) { st.filters = {}; return draw('list'); }
    if (b.hasAttribute('data-dir') && st.cat !== 'all') {
      const s = sortOf(st.cat);
      st.sort[st.cat] = { key: s.key, flip: !s.flip };
      save();
      return draw('list');
    }
    if (b.hasAttribute('data-back')) { const k = st.back.pop(); st.sel = k ?? null; return draw('detail'); }
    if (b.hasAttribute('data-unselect')) { st.sel = null; st.back = []; return draw('detail'); }
  });
  el.addEventListener('change', (ev) => {
    const t = ev.target as HTMLSelectElement;
    if (t.matches('[data-sort]') && st.cat !== 'all') { st.sort[st.cat] = { key: t.value, flip: false }; save(); draw('list'); }
  });
}

function onKey(ev: KeyboardEvent): void {
  const el = root();
  if (!el) return;
  const input = el.querySelector<HTMLInputElement>('.enc-search')!;
  const typing = document.activeElement === input;
  if (ev.key === 'Escape') {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (typing && input.value) { input.value = ''; st.query = ''; draw('list'); return; }
    if (st.sel && window.matchMedia?.('(max-width: 860px)').matches) { st.sel = null; st.back = []; draw('detail'); return; }
    close();
    return;
  }
  ev.stopPropagation();
  const inField = (ev.target as HTMLElement)?.closest?.('input, select, textarea') && !typing;
  if (ev.key === '/' && !typing && !inField) { ev.preventDefault(); input.focus(); input.select(); return; }
  if ((ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Enter') && !inField) {
    const shown = results();
    if (!shown.length) return;
    ev.preventDefault();
    const at = shown.findIndex((x) => x.key === st.sel);
    const to = ev.key === 'Enter' ? (at < 0 ? 0 : at) : ev.key === 'ArrowDown' ? Math.min(shown.length - 1, at + 1) : Math.max(0, at < 0 ? 0 : at - 1);
    select(shown[to].key);
  }
}

// ---------------------------------------------------------------- opening and closing

export function openEncyclopedia(target = ''): void {
  if (typeof document === 'undefined') return;
  if (!document.getElementById('artdefs')) {
    const holder = document.createElement('div');
    holder.id = 'artdefs';
    holder.innerHTML = artDefs();
    document.body.prepend(holder);
  }
  let el = root();
  if (!el) {
    index = null;
    el = document.createElement('div');
    el.id = 'encyclopedia';
    el.className = 'enc';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'Encyclopedia');
    el.innerHTML = shell();
    document.body.appendChild(el);
    document.body.classList.add('enc-open');
    wire(el);
    window.addEventListener('keydown', onKey, true);
    draw();
  }
  if (target) {
    const [path] = target.split('?');
    if (path.includes(':')) {
      const e = find(path);
      if (e && st.cat !== 'all' && st.cat !== e.cat) { st.cat = e.cat; st.filters = {}; save(); draw(); }
      st.back = [];
      if (e) select(e.key);
    } else go(target);
  }
  const input = el.querySelector<HTMLInputElement>('.enc-search');
  if (input && !target.includes(':')) { input.focus(); input.select(); }
}

export function closeEncyclopedia(): void { close(); }

function close(): void {
  const el = root();
  if (!el) return;
  window.removeEventListener('keydown', onKey, true);
  el.remove();
  document.body.classList.remove('enc-open');
  hideTips();
}

// Anything marked `data-enc-open`, wherever it is on the page, opens the encyclopedia.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (ev) => {
    const host = (ev.target as HTMLElement | null)?.closest?.('[data-enc-open]');
    if (!host || host.closest('#encyclopedia')) return;
    ev.preventDefault();
    ev.stopPropagation();
    openEncyclopedia(host.getAttribute('data-enc-open') ?? '');
  }, true);
  // E opens it from anywhere outside a text field.
  document.addEventListener('keydown', (ev) => {
    if (encyclopediaOpen() || ev.ctrlKey || ev.metaKey || ev.altKey || (ev.key !== 'e' && ev.key !== 'E')) return;
    if ((ev.target as HTMLElement | null)?.closest?.('input, select, textarea, [contenteditable]')) return;
    ev.preventDefault();
    openEncyclopedia();
  });
}

/** A list entry's tag with the set's icon for it, where it has one: a trait (G81) or a kind of place (G71). */
/** A tag that is a help word explains itself on pointing, icon and all (G96). */
function tagTerm(tag: string): string {
  const key = /data-kw="([^"]+)"/.exec(kw(tag))?.[1];
  return key ? ` data-kw="${key}"` : '';
}
function tagIcon(tag: string): string {
  const low = tag.toLowerCase();
  const trait = low === 'summons' ? 'summon' : low.startsWith('resists ') ? `resist-${low.slice(8)}` : low;
  if (extraOf(`icon-${trait}`)) return iconSvg(trait, 14);
  const site = Object.entries(SITE_INFO).find(([, v]) => v.name.toLowerCase() === low)?.[0];
  return site ? placeIcon(site, 14) : '';
}
