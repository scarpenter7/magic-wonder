import { BASIC_DECK, CARDS, HERO_CARDS, HEROES, SKILLS } from '../engine';
import { cutCards, wireCutCards } from './cardcut';
import { cardFace } from './cards';
import { encyclopediaOpen } from './encyclopedia';
import { entries, entryBody, FREQ_LABEL, HERO_TINT, type Entry } from './entries';
import { heroPortrait, heroStanding } from './figures';
import { coverSvg, wholeOf } from './painted';
import { esc } from './text';
import { hideTips, keepTip, showTip } from './tooltip';

/**
 * Who a hero is (Sam, 2026-12-28): their own starting cards, each beside the basic card it replaces, and all their
 * Skills. Pointing at a Skill (or reaching it with the keyboard, or tapping it) shows its whole encyclopedia page. It
 * opens over the first screen, from a hero's portrait or the ⓘ in a player's row, as a layer of its own: nothing
 * under it moves, and it chooses nothing. The names along its top lead to the other heroes.
 *
 * Anything on the page with `data-hero-open="Tovak"` opens it when clicked.
 */

const root = (): HTMLElement | null => document.getElementById('heroview');
/** What opened it, to give the keyboard back to when it closes. */
let from: HTMLElement | null = null;

/** The hero's own cards, each with the basic card it stands in for and how many of that card a deck usually has. */
function cards(hero: string): string {
  return (HERO_CARDS[hero] ?? []).map(([was, own]) => {
    const copies = BASIC_DECK.filter((c) => c === was).length;
    return `<div class="hv-swap">${cardFace(own, { terms: true })}<span class="hv-for">replaces${copies > 1 ? ` one of ${copies === 2 ? 'two' : copies}` : ''}</span><div class="hv-was">${cardFace(was, { terms: true })}</div></div>`;
  }).join('');
}

function skills(hero: string, pages: Map<string, Entry>): string {
  return SKILLS.filter((s) => s.hero === hero).map((s) => {
    const e = pages.get(s.id)!;
    return `<button type="button" class="enc-tile hv-skill" ${keepTip(`skill-${s.id}`, `<div class="enc-dbody encpage">${entryBody(e, false)}</div>`)}><span class="enc-thumb">${e.thumb()}</span><span class="enc-tbody"><b>${esc(s.name)}</b><small>${FREQ_LABEL[s.frequency]}</small></span></button>`;
  }).join('');
}

function page(hero: string): string {
  const pages = new Map(entries().filter((e) => e.cat === 'skills').map((e) => [e.id, e]));
  const whole = wholeOf(hero, 'hero');
  return `<div class="hv-panel" tabindex="-1" style="--hc:${HERO_TINT[hero]}">
    <header class="hv-head"><nav class="hv-tabs" aria-label="Heroes">${HEROES.map((h) => `<button type="button" class="hv-tab${h === hero ? ' on' : ''}" data-hv-hero="${h}"${h === hero ? ' aria-current="true"' : ''}>${heroPortrait(h, HERO_TINT[h], 26)}<span>${esc(h)}</span></button>`).join('')}</nav><button type="button" class="hv-close" data-hv-close title="Close (Esc)" aria-label="Close">✕</button></header>
    <div class="hv-body"><div class="hv-pic">${whole ? coverSvg(whole) : heroStanding(hero, HERO_TINT[hero], 220)}</div>
      <section class="hv-cards"><h2>${esc(hero)}</h2><p class="hv-dim">Starts with the usual sixteen cards, except for:</p>${cards(hero)}</section>
      <section class="hv-skills" data-tipclear><h3>Skills</h3><p class="hv-dim">Gained at even levels. Point at one to read all about it.</p><div class="hv-grid">${skills(hero, pages)}</div></section></div></div>`;
}

function draw(hero: string): void {
  const el = root()!;
  hideTips();
  el.setAttribute('aria-label', `About ${hero}`);
  el.innerHTML = page(hero);
  cutCards(el);
  wireCutCards(el);
}

function onKey(ev: KeyboardEvent): void {
  // The encyclopedia (E) opens over this, and takes the keys while it is there.
  if (!root() || ev.key !== 'Escape' || encyclopediaOpen()) return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  closeHero();
}

export function openHero(hero: string): void {
  if (!HEROES.includes(hero)) return;
  let el = root();
  if (!el) {
    from = document.activeElement as HTMLElement | null;
    el = document.createElement('div');
    el.id = 'heroview';
    el.className = 'heroview';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
    el.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement;
      if (t === root() || t.closest('[data-hv-close]')) return closeHero();
      const other = t.closest<HTMLElement>('[data-hv-hero]')?.dataset.hvHero;
      if (!other) return;
      draw(other);
      root()?.querySelector<HTMLElement>('.hv-tab.on')?.focus();
    });
    // The keyboard reaches a Skill's page as the pointer does.
    el.addEventListener('focusin', (ev) => {
      const skill = (ev.target as HTMLElement).closest('.hv-skill');
      if (skill) showTip(skill); else hideTips();
    });
    window.addEventListener('keydown', onKey, true);
  }
  draw(hero);
  el.querySelector<HTMLElement>('.hv-panel')!.focus();
}

export function closeHero(): void {
  const el = root();
  if (!el) return;
  window.removeEventListener('keydown', onKey, true);
  hideTips();
  el.remove();
  if (from?.isConnected) from.focus();
  from = null;
}

if (typeof document !== 'undefined') {
  document.addEventListener('click', (ev) => {
    const host = (ev.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-hero-open]');
    if (!host) return;
    ev.preventDefault();
    host.focus();
    openHero(host.dataset.heroOpen!);
  });
}
