/**
 * The map, the hand and the side column can be resized, within limits, by dragging the borders between them.
 *
 * - The border above the hand: up makes the hand panel taller and its cards larger, the map shorter.
 *   The cards never get smaller than their usual size, and the hand never takes more than half the screen;
 *   the map keeps at least 300 px of height.
 * - The border beside the side column: left widens the column, right narrows it. It never gets so narrow that
 *   its panels break, nor so wide that the map is cramped.
 *
 * Both are remembered in this browser; a double-click on a border puts it back to its usual size. Narrow
 * screens, where the panels stack, have no borders to drag.
 */

import { textScale } from './textsize';

const KEEP = 'mw-layout';
const SIDE_DEFAULT = 420;
const SIDE_MIN = 340;
const MAP_MIN_W = 460;
const MAP_MIN_H = 300;
const HAND_MAX_SHARE = 0.5;
/** The cards never grow past this many times their usual size, whatever was kept or dragged (Sam, 2026-12-05). */
const HAND_MAX = 2.5;

interface Sizes { side: number; hand: number }
const sizes: Sizes = { side: SIDE_DEFAULT, hand: 1 };
try {
  const kept = JSON.parse(localStorage.getItem(KEEP) ?? 'null');
  if (kept && typeof kept.side === 'number') sizes.side = kept.side;
  if (kept && typeof kept.hand === 'number' && Number.isFinite(kept.hand)) sizes.hand = Math.min(HAND_MAX, Math.max(1, kept.hand));
} catch { /* nothing kept */ }
const save = (): void => { try { localStorage.setItem(KEEP, JSON.stringify(sizes)); } catch { /* not kept */ } };

export const handScale = (): number => sizes.hand;
export const sideWidth = (): number => sizes.side;

// The side column is kept in units of the usual text size, so a larger text size widens it with its panels (G23).
const sideMax = (): number => Math.max(SIDE_MIN, Math.min(760, (window.innerWidth - MAP_MIN_W - 24) / textScale()));

/** The two borders, drawn as part of the layout. */
export const grips = (): string =>
  '<div class="grip grip-v" data-grip="side" role="separator" aria-orientation="vertical" aria-label="Resize the side column" title="Drag to resize the side column; double-click to reset" tabindex="0"></div>'
  + '<div class="grip grip-h" data-grip="hand" role="separator" aria-orientation="horizontal" aria-label="Resize the hand" title="Drag to make the hand and its cards larger or smaller; double-click to reset" tabindex="0"></div>';

/** Put the sizes on the page, keeping them within their limits for the window as it is now. */
export function applySizes(): void {
  if (typeof document === 'undefined') return;
  sizes.side = Math.round(Math.min(sideMax(), Math.max(SIDE_MIN, sizes.side)));
  document.body.style.setProperty('--side-w', `${Math.round(sizes.side * textScale())}px`);
  sizes.hand = Math.min(HAND_MAX, Math.max(1, sizes.hand));
  document.body.style.setProperty('--hand-scale', String(sizes.hand));
  fitHand();
}

/**
 * How far the hand is too tall: past half the screen, or leaving the map less than its least height. The map's room is
 * measured up to where the hand begins, since the map keeps a least height of its own and would run under the hand.
 */
const overBy = (tray: HTMLElement, map: HTMLElement): number => {
  const t = tray.getBoundingClientRect(), m = map.getBoundingClientRect();
  return Math.max(t.height - window.innerHeight * HAND_MAX_SHARE, MAP_MIN_H - (t.top - 8 - m.top));
};
/** The largest the cards may be: the hand within half the screen, and the map no shorter than its least. */
/** G109: the hand panel's Skills or Units shrink evenly together when they do not all fit across it, never scrolling. */
function fitTabs(): void {
  const row = document.querySelector<HTMLElement>('.tray .tabcards');
  if (!row) return;
  row.style.setProperty('--tab-fit', '1');
  const over = row.scrollWidth / Math.max(1, row.clientWidth);
  if (over > 1.001) row.style.setProperty('--tab-fit', (1 / over).toFixed(3));
}

/** A Skill tile's words are made smaller, step by step, until the whole text fits the tile (Sam, 2026-12-06). */
function fitSkills(): void {
  for (const tile of document.querySelectorAll<HTMLElement>('.tabcards.skills .skilltile')) {
    tile.style.removeProperty('--tfs');
    for (let size = 12; size >= 9 && tile.scrollHeight > tile.clientHeight + 1; size -= 0.5) tile.style.setProperty('--tfs', `${size}px`);
  }
}

/**
 * G110: each hero's chips sit in even columns, the same for every hero. No chip is narrower than its words and the
 * room round them (Sam, 2026-12-06): the chips are measured, and the most columns are used in which at most one
 * ordinary chip of a hero needs two columns (the crystals may take more). A chip that does not fit the rest of its
 * row starts the next, and the chip before it stretches to the row's end; so does the last chip. No chip stands
 * alone with an empty strip beside it, and nothing is cut off.
 */
function fitChips(): void {
  const grids = [...document.querySelectorAll<HTMLElement>('.player:not(.pclosed) .pchips')];
  const chipsOf = (grid: HTMLElement) => [...grid.querySelectorAll<HTMLElement>(':scope > .bar > *')];
  const natural = new Map<HTMLElement, number>();
  for (const grid of grids) {
    grid.style.gridTemplateColumns = '';
    for (const c of chipsOf(grid)) {
      c.style.gridColumn = '';
      c.style.width = 'max-content';
      natural.set(c, c.offsetWidth);
      c.style.width = '';
    }
  }
  const width = Math.min(...grids.map((g) => g.clientWidth));
  if (!grids.length || !width) return;
  const gap = parseFloat(getComputedStyle(grids[0]).columnGap) || 4;
  const colWidth = (cols: number) => (width - gap * (cols - 1)) / cols;
  const need = (c: HTMLElement, cols: number) => Math.min(cols, Math.max(1, Math.ceil((natural.get(c)! + gap) / (colWidth(cols) + gap) - 0.001)));
  let cols = Math.max(1, Math.floor((width + gap) / (62 + gap)));
  while (cols > 1 && !grids.every((g) => chipsOf(g).filter((c) => !c.closest('.pcrystals') && need(c, cols) > 1).length <= 1)) cols--;
  for (const grid of grids) {
    grid.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    let used = 0;
    let last: { el: HTMLElement; span: number } | null = null;
    const fill = () => { if (last && used > 0 && used < cols) last.el.style.gridColumn = `span ${last.span + cols - used}`; };
    for (const c of chipsOf(grid)) {
      const span = need(c, cols);
      if (used + span > cols) { fill(); used = 0; }
      if (span > 1) c.style.gridColumn = `span ${span}`;
      used += span;
      last = { el: c, span };
      if (used === cols) { used = 0; last = null; }
    }
    fill();
  }
}

function fitHand(): void {
  fitSkills();
  fitTabs();
  fitChips();
  // The panel keeps one height whichever it shows (G87): the Skills and Units take the height the hand has.
  const cards = document.querySelector<HTMLElement>('.tray .hand');
  if (cards?.offsetHeight) document.body.style.setProperty('--hand-h', `${cards.offsetHeight}px`);
  const tray = document.querySelector<HTMLElement>('.tray');
  const hand = document.querySelector<HTMLElement>('.tray .hand, .tray .tabcards');
  const map = document.querySelector<HTMLElement>('.mapwrap');
  if (!tray || !hand || !map || window.innerWidth <= 900) return;
  for (let k = 0; k < 8 && sizes.hand > 1; k++) {
    const over = overBy(tray, map);
    if (over <= 1) break;
    // How tall the hand is for each step of scale (its box on screen already counts the scale).
    const per = hand.getBoundingClientRect().height / sizes.hand;
    sizes.hand = Math.max(1, Math.round((sizes.hand - over / Math.max(per, 1) - 0.005) * 100) / 100);
    document.body.style.setProperty('--hand-scale', String(sizes.hand));
  }
  // With a large text size the cards grow with their text (G23); where the screen is too short for that, they give
  // back some of it, never below their usual size, so the map keeps its least height. This is not remembered.
  let fit = 1;
  document.body.style.setProperty('--hand-fit', '1');
  for (let k = 0; k < 8 && sizes.hand <= 1 && textScale() * fit > 1; k++) {
    const over = overBy(tray, map);
    if (over <= 1) break;
    const zoom = textScale() * fit;
    const per = hand.getBoundingClientRect().height / zoom;
    fit = Math.max(1, zoom - over / Math.max(per, 1) - 0.005) / textScale();
    document.body.style.setProperty('--hand-fit', fit.toFixed(3));
  }
}

let onChange: () => void = () => undefined;
/** What to do once a border has been moved: the game redraws the map to fit. */
export function onResize(fn: () => void): void { onChange = fn; }

if (typeof document !== 'undefined') {
  let drag: { kind: string; x: number; y: number; side: number; hand: number; per: number; moved: boolean } | null = null;
  document.addEventListener('pointerdown', (e) => {
    const grip = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-grip]');
    if (!grip) return;
    e.preventDefault();
    const hand = document.querySelector<HTMLElement>('.tray .hand, .tray .tabcards');
    drag = { kind: grip.dataset.grip!, x: e.clientX, y: e.clientY, side: sizes.side, hand: sizes.hand, per: Math.max(120, hand ? hand.getBoundingClientRect().height / sizes.hand : 200), moved: false };
    grip.setPointerCapture?.(e.pointerId);
    document.body.classList.add('resizing', `resizing-${drag.kind}`);
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 3) return;
    drag.moved = true;
    if (drag.kind === 'side') sizes.side = drag.side + (drag.x - e.clientX) / textScale();
    else sizes.hand = Math.max(1, Math.round((drag.hand + (drag.y - e.clientY) / Math.max(drag.per, 1)) * 100) / 100);
    applySizes();
  });
  const end = (): void => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    document.body.classList.remove('resizing', 'resizing-side', 'resizing-hand');
    // A click with no drag changes nothing, and leaves the border in place for a double-click.
    if (!moved) return;
    save();
    onChange();
  };
  document.addEventListener('pointerup', end);
  document.addEventListener('pointercancel', end);
  document.addEventListener('dblclick', (e) => {
    const grip = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-grip]');
    if (!grip) return;
    if (grip.dataset.grip === 'side') sizes.side = SIDE_DEFAULT; else sizes.hand = 1;
    applySizes();
    save();
    onChange();
  });
  // From the keyboard: arrow keys move a focused border.
  document.addEventListener('keydown', (e) => {
    const grip = (e.target as HTMLElement | null)?.closest?.<HTMLElement>('[data-grip]');
    if (!grip || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    if (grip.dataset.grip === 'side') sizes.side += e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0;
    else sizes.hand = Math.max(1, Math.round((sizes.hand + (e.key === 'ArrowUp' ? 0.1 : e.key === 'ArrowDown' ? -0.1 : 0)) * 100) / 100);
    applySizes();
    save();
    onChange();
  });
  window.addEventListener('resize', () => applySizes());
}
