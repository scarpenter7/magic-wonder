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

const KEEP = 'mw-layout';
const SIDE_DEFAULT = 420;
const SIDE_MIN = 340;
const MAP_MIN_W = 460;
const MAP_MIN_H = 300;
const HAND_MAX_SHARE = 0.5;

interface Sizes { side: number; hand: number }
const sizes: Sizes = { side: SIDE_DEFAULT, hand: 1 };
try {
  const kept = JSON.parse(localStorage.getItem(KEEP) ?? 'null');
  if (kept && typeof kept.side === 'number') sizes.side = kept.side;
  if (kept && typeof kept.hand === 'number') sizes.hand = kept.hand;
} catch { /* nothing kept */ }
const save = (): void => { try { localStorage.setItem(KEEP, JSON.stringify(sizes)); } catch { /* not kept */ } };

export const handScale = (): number => sizes.hand;
export const sideWidth = (): number => sizes.side;

const sideMax = (): number => Math.max(SIDE_MIN, Math.min(760, window.innerWidth - MAP_MIN_W - 24));

/** The two borders, drawn as part of the layout. */
export const grips = (): string =>
  '<div class="grip grip-v" data-grip="side" role="separator" aria-orientation="vertical" aria-label="Resize the side column" title="Drag to resize the side column; double-click to reset" tabindex="0"></div>'
  + '<div class="grip grip-h" data-grip="hand" role="separator" aria-orientation="horizontal" aria-label="Resize the hand" title="Drag to make the hand and its cards larger or smaller; double-click to reset" tabindex="0"></div>';

/** Put the sizes on the page, keeping them within their limits for the window as it is now. */
export function applySizes(): void {
  if (typeof document === 'undefined') return;
  sizes.side = Math.round(Math.min(sideMax(), Math.max(SIDE_MIN, sizes.side)));
  document.body.style.setProperty('--side-w', `${sizes.side}px`);
  document.body.style.setProperty('--hand-scale', String(sizes.hand));
  fitHand();
}

/** The largest the cards may be: the hand within half the screen, and the map no shorter than its least. */
function fitHand(): void {
  const tray = document.querySelector<HTMLElement>('.tray');
  const hand = document.querySelector<HTMLElement>('.tray .hand');
  const map = document.querySelector<HTMLElement>('.mapwrap');
  if (!tray || !hand || !map || window.innerWidth <= 900) return;
  for (let k = 0; k < 8 && sizes.hand > 1; k++) {
    const over = Math.max(tray.offsetHeight - window.innerHeight * HAND_MAX_SHARE, MAP_MIN_H - map.offsetHeight);
    if (over <= 1) break;
    // How tall the hand is for each step of scale (its box on screen already counts the scale).
    const per = hand.getBoundingClientRect().height / sizes.hand;
    sizes.hand = Math.max(1, Math.round((sizes.hand - over / Math.max(per, 1) - 0.005) * 100) / 100);
    document.body.style.setProperty('--hand-scale', String(sizes.hand));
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
    const hand = document.querySelector<HTMLElement>('.tray .hand');
    drag = { kind: grip.dataset.grip!, x: e.clientX, y: e.clientY, side: sizes.side, hand: sizes.hand, per: hand ? hand.getBoundingClientRect().height / sizes.hand : 200, moved: false };
    grip.setPointerCapture?.(e.pointerId);
    document.body.classList.add('resizing', `resizing-${drag.kind}`);
  });
  document.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.moved && Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y) < 3) return;
    drag.moved = true;
    if (drag.kind === 'side') sizes.side = drag.side + (drag.x - e.clientX);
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
