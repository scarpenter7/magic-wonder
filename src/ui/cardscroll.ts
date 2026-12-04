/**
 * Cards keep one height (G75): effects that do not fit scroll inside the card. This marks the boxes that scroll, so
 * the stylesheet can fade the edge that is cut off, and lets the mouse wheel scroll them: over the card itself, or
 * over whatever a tip showing such a card belongs to.
 */

/** Marks every card's effects box under `root` that holds more than it shows. */
export function markScrolls(root: ParentNode, onScroll?: (face: HTMLElement) => void): void {
  root.querySelectorAll<HTMLElement>('.face:not(.mini) .cfx').forEach((box) => {
    // What the effects need, measured from the effects themselves: the box's painted wash reaches past its edge on
    // purpose and does not count.
    const need = Math.max(0, ...[...box.children].map((c) => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight));
    const scrolls = need > box.clientHeight + 2;
    box.classList.toggle('scrolls', scrolls);
    if (!scrolls) return;
    const atEnd = () => box.classList.toggle('atend', box.scrollTop + box.clientHeight >= need - 2);
    atEnd();
    if (box.dataset.watched) return;
    box.dataset.watched = '1';
    box.addEventListener('scroll', () => { atEnd(); const face = box.closest<HTMLElement>('.face'); if (face && onScroll) onScroll(face); }, { passive: true });
  });
}

/** The effects box that a wheel turn over `target` should scroll, if any. */
function boxFor(target: Element | null): HTMLElement | null {
  const face = target?.closest<HTMLElement>('.face:not(.mini)');
  const own = face?.querySelector<HTMLElement>('.cfx.scrolls');
  if (own) return own;
  // Over something whose tip shows a card that scrolls: the tip's card.
  if (target?.closest('[data-tip], [data-kw], [data-peek]')) {
    const shown = [...document.querySelectorAll<HTMLElement>('.tiplayer')].filter((el) => el.style.display !== 'none' && el.offsetParent !== null);
    for (const layer of shown.reverse()) {
      const box = layer.querySelector<HTMLElement>('.face .cfx.scrolls');
      if (box) return box;
    }
  }
  return null;
}

let wired = false;
/** The wheel scrolls a card's effects, not the page or the map, wherever such a card is under the pointer. */
export function wireCardWheel(): void {
  if (wired || typeof document === 'undefined') return;
  wired = true;
  document.addEventListener('wheel', (e) => {
    const box = boxFor(e.target as Element | null);
    if (!box) return;
    box.scrollTop += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    // At either end the turn of the wheel is the card's all the same, so the page or map behind does not jump.
    e.preventDefault();
    e.stopPropagation();
  }, { passive: false, capture: true });
}
