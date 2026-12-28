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

import { fitSkillTiles } from './skilltiles';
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

/**
 * The end-of-game box at a size the window holds whole (G121): it is laid out at the text size, measured, and scaled
 * down by as much as it is too wide or too tall, so that the page never needs a scroll bar, whatever the text size and
 * however many heroes are in the table.
 */
export function fitVictory(): void {
  if (typeof document === 'undefined') return;
  const box = document.querySelector<HTMLElement>('.setup.victory');
  if (!box) return;
  box.style.setProperty('--vfit', '1');
  const r = box.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const fit = Math.min(1, (window.innerWidth - 2 * VICTORY_EDGE) / r.width, (window.innerHeight - 2 * VICTORY_EDGE) / r.height);
  box.style.setProperty('--vfit', String(Math.max(0.3, Math.floor(fit * 1000) / 1000)));
}
/** The room left between the end-of-game box and the window's edge, in pixels. */
export const VICTORY_EDGE = 14;

/** Put the sizes on the page, keeping them within their limits for the window as it is now. */
export function applySizes(): void {
  if (typeof document === 'undefined') return;
  sizes.side = Math.round(Math.min(sideMax(), Math.max(SIDE_MIN, sizes.side)));
  document.body.style.setProperty('--side-w', `${Math.round(sizes.side * textScale())}px`);
  sizes.hand = Math.min(HAND_MAX, Math.max(1, sizes.hand));
  document.body.style.setProperty('--hand-scale', String(sizes.hand));
  fitHand();
  fitVictory();
}

/** A fight of the tutorial has the coach beside the enemies: it asks for more height, and the cards may shrink for it. */
const LESSON_MIN_H = 330;
const LESSON_CARDS = 0.7;
const lessonFight = (): boolean => !!document.querySelector('.combatscreen.withcoach');
/**
 * How far the hand is too tall: past half the screen, or leaving the map less than its least height. The map's room is
 * measured up to where the hand begins, since the map keeps a least height of its own and would run under the hand.
 */
const overBy = (tray: HTMLElement, map: HTMLElement): number => {
  const t = tray.getBoundingClientRect(), m = map.getBoundingClientRect();
  return Math.max(t.height - window.innerHeight * HAND_MAX_SHARE, (lessonFight() ? LESSON_MIN_H : MAP_MIN_H) - (t.top - 8 - m.top));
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

/**
 * G110 (reopened 2026-12-06): each hero's chips flow in lines at their own width, so none is ever narrower than its
 * words (Sam). A line's spare room is then shared among its chips, so that every line ends at the panel's right edge
 * and no strip is left empty; a line with so few chips that they would grow by more than half keeps their own width.
 * The header's Replay button keeps its word only where the line has room for it.
 */
function fitChips(): void {
  for (const head of document.querySelectorAll<HTMLElement>('.player:not(.pclosed) .phead')) {
    const name = head.querySelector<HTMLElement>(':scope > .pname');
    head.classList.remove('tight');
    if (name && [name, ...name.querySelectorAll<HTMLElement>('.dim, .chip.tac')].some((el) => el.scrollWidth > el.clientWidth + 1)) head.classList.add('tight');
    const box = head.querySelector<HTMLElement>(':scope > .pchips');
    if (!box) continue;
    const chips = [...box.querySelectorAll<HTMLElement>(':scope > .bar > *')];
    for (const c of chips) c.style.width = '';
    const edge = box.getBoundingClientRect();
    if (!chips.length || !edge.width || !box.offsetWidth) continue;
    const scale = edge.width / box.offsetWidth;
    const at = chips.map((c) => c.getBoundingClientRect());
    const gap = parseFloat(getComputedStyle(chips[0]).marginRight) || 0;
    // The chips of one line stand at one height.
    const lines: number[][] = [];
    chips.forEach((_, i) => { const line = lines.find((l) => Math.abs(at[l[0]].top - at[i].top) < 2); if (line) line.push(i); else lines.push([i]); });
    for (const line of lines) {
      const used = line.reduce((sum, i) => sum + at[i].width, 0) / scale + gap * line.length;
      const room = (edge.right - at[line[0]].left) / scale;
      const spare = room - used - 0.5;
      if (spare <= 0 || spare > used * 0.5) continue;
      for (const i of line) chips[i].style.width = `${(at[i].width / scale + spare / line.length).toFixed(2)}px`;
    }
  }
}

function fitHand(): void {
  fitSkillTiles();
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
  const least = lessonFight() ? LESSON_CARDS : 1;
  document.body.style.setProperty('--hand-fit', '1');
  for (let k = 0; k < 8 && sizes.hand <= 1 && textScale() * fit > least; k++) {
    const over = overBy(tray, map);
    if (over <= 1) break;
    const zoom = textScale() * fit;
    const per = hand.getBoundingClientRect().height / zoom;
    fit = Math.max(least, zoom - over / Math.max(per, 1) - 0.005) / textScale();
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
