/**
 * The space under the mouse, or the whole tile where the land is not explored yet (Sam, 2026-12-29).
 *
 * The space under the mouse (Sam, 2026-12-28): a clear, solid border round it, on every terrain and in every set of
 * visuals. It is a plain line with a dark edge, still and without light, so that it is never taken for the selected
 * space, which glows; a selected space keeps its own look under the mouse too.
 *
 * It is one outline on the map, put round whichever space the mouse is over, so that only the two spaces it leaves and
 * reaches are drawn again. While the map moves it stays as it is: the space under the mouse moves along with it.
 *
 * With the outline goes a small mark, above everything that stands on the space: how much Move it takes to get there
 * (Sam, 2026-12-30; ways.ts), where the map does not say it already.
 */

/** The outline, on the map above every space's own border and beneath all that stands on the land. */
export const hexOver = (): string => '<g class="hexover" pointer-events="none"><polygon class="edge"/><polygon class="line"/></g>';

/** The place of that mark, over all that stands on the map. */
export const hexCost = (): string => '<g class="hexcost" pointer-events="none"></g>';
/** The mark for a space "q,r" or a tile place "tile i,j", as drawn on the map; empty where there is nothing to add. */
let costOf: (space: string) => string = () => '';
export function setHexCost(fn: (space: string) => string): void { costOf = fn; }

/** What the mouse is over, a space by "q,r" or a tile place by "tile i,j", and where the mouse is. */
let over: string | null = null;
let at: { x: number; y: number } | null = null;

const spaceAt = (target: EventTarget | Element | null): string | null => {
  if (!(target instanceof Element) || !target.closest('#map')) return null;
  const on = target.closest<SVGElement>('[data-hex], [data-tokhex], [data-tile]');
  if (on?.dataset.tile !== undefined) return `tile ${on.dataset.tile}`;
  return on ? on.dataset.hex ?? on.dataset.tokhex ?? null : null;
};

/** Put the outline round the space the mouse is over, or put it away. */
export function drawHexOver(): void {
  const mark = document.querySelector('#map > .hexover');
  if (!mark) return;
  const space = over === null ? null : document.querySelector(over.startsWith('tile ') ? `#map polygon[data-tile="${over.slice(5)}"]` : `#map polygon.hex[data-hex="${over}"]`);
  const points = space && !space.classList.contains('sel') ? space.getAttribute('points')! : '';
  for (const p of mark.children) if ((p.getAttribute('points') ?? '') !== points) p.setAttribute('points', points);
  const cost = document.querySelector<SVGElement>('#map > .hexcost');
  if (!cost) return;
  const says = over !== null && points ? costOf(over) : '';
  if ((cost.dataset.says ?? '') === says) return;
  cost.dataset.says = says;
  cost.innerHTML = says;
}

/** The map has come to rest: the mouse may be over another space than when it set off. */
export function restHexOver(): void {
  if (at && typeof document.elementFromPoint === 'function') over = spaceAt(document.elementFromPoint(at.x, at.y));
  drawHexOver();
}

if (typeof document !== 'undefined') {
  document.addEventListener('pointerover', (e) => {
    // A finger points at nothing until it touches, and leaves nothing under it when it is lifted.
    if (e.pointerType === 'touch') { at = null; if (over !== null) { over = null; drawHexOver(); } return; }
    at = { x: e.clientX, y: e.clientY };
    if (document.querySelector('.mapwrap.moving')) return;
    const now = spaceAt(e.target);
    if (now === over) return;
    over = now;
    drawHexOver();
  });
  document.addEventListener('pointermove', (e) => { if (at && e.pointerType !== 'touch') at = { x: e.clientX, y: e.clientY }; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { at = null; if (over !== null) { over = null; drawHexOver(); } });
}
