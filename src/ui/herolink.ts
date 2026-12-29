/**
 * A hero's piece on the map and their row in the Heroes list belong together (Sam, 2026-12-29): with the mouse over
 * either, both light up, in the same pale line as the space under the mouse (hexover.ts). It is a still line that takes
 * no room, so nothing moves when it comes or goes.
 *
 * With the list folded to one line, the hero's name in that line stands for the row. A hero who is outside the part of
 * the map on show gets a small sign at the map's edge, with their portrait and an arrow towards them.
 */

/** The hero the mouse is over, by number, on the map or in the list, and where the mouse is. */
let over: string | null = null;
let at: { x: number; y: number } | null = null;

const heroAt = (target: EventTarget | null): string | null => {
  if (!(target instanceof Element)) return null;
  const on = target.closest<HTMLElement>('#map [data-key^="hero-"], .player[data-key^="player-"], .sum [data-who]');
  return on ? on.dataset.who ?? on.dataset.key!.replace(/^\w+-/, '') : null;
};

/** Where the sign at the edge goes for a hero at `to`, in a panel `w` by `h`: null while the hero is in it. `turn`: the arrow's, in degrees from pointing right. */
export function edgeSpot(to: { x: number; y: number }, w: number, h: number, inset = 44): { x: number; y: number; turn: number } | null {
  if (to.x >= 0 && to.y >= 0 && to.x <= w && to.y <= h) return null;
  const [dx, dy] = [to.x - w / 2, to.y - h / 2];
  // Along the line from the middle of the panel to the hero, as far as the panel goes.
  const k = Math.min(dx ? Math.max(0, w / 2 - inset) / Math.abs(dx) : Infinity, dy ? Math.max(0, h / 2 - inset) / Math.abs(dy) : Infinity);
  return { x: w / 2 + dx * k, y: h / 2 + dy * k, turn: (Math.atan2(dy, dx) * 180) / Math.PI };
}

function drawSign(): void {
  document.querySelector('.mapwrap > .herooff')?.remove();
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  if (over === null || !wrap || wrap.classList.contains('moving')) return;
  const piece = wrap.querySelector(`#map [data-key="hero-${over}"]`);
  const row = document.querySelector<HTMLElement>(`.player[data-key="player-${over}"]`);
  if (!piece || !row) return;
  const [p, r] = [wrap.getBoundingClientRect(), piece.getBoundingClientRect()];
  const spot = edgeSpot({ x: r.left + r.width / 2 - p.left, y: r.top + r.height / 2 - p.top }, p.width, p.height);
  if (!spot) return;
  const sign = document.createElement('div');
  sign.className = 'herooff';
  sign.style.cssText = `left:${spot.x.toFixed(1)}px;top:${spot.y.toFixed(1)}px;--turn:${spot.turn.toFixed(1)}deg;--hero:${row.style.getPropertyValue('--hero')}`;
  const face = row.querySelector('.pport > svg')?.cloneNode(true);
  if (face) sign.append(face);
  wrap.append(sign);
}

/** Light up the hero the mouse is over, on the map and in the list, and nobody else. */
export function drawHeroLink(): void {
  const mine = over === null ? [] : [...document.querySelectorAll(`#map [data-key="hero-${over}"], .player[data-key="player-${over}"], .sum [data-who="${over}"]`)];
  for (const el of document.querySelectorAll('.linked')) if (!mine.includes(el)) el.classList.remove('linked');
  for (const el of mine) el.classList.add('linked');
  drawSign();
}

/** The map has come to rest: another hero may be under the mouse, or have come into sight. */
export function restHeroLink(): void {
  if (at && typeof document.elementFromPoint === 'function') over = heroAt(document.elementFromPoint(at.x, at.y));
  drawHeroLink();
}

if (typeof document !== 'undefined') {
  const point = (to: string | null) => { if (to !== over) { over = to; drawHeroLink(); } };
  document.addEventListener('pointerover', (e) => {
    // As for the space under the mouse: a finger points at nothing.
    if (e.pointerType === 'touch') { at = null; point(null); return; }
    at = { x: e.clientX, y: e.clientY };
    if (!document.querySelector('.mapwrap.moving')) point(heroAt(e.target));
  });
  document.addEventListener('pointermove', (e) => { if (at && e.pointerType !== 'touch') at = { x: e.clientX, y: e.clientY }; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { at = null; point(null); });
}
