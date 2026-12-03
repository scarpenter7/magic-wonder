/**
 * The size of the text (G23): a setting in steps, remembered in this browser. Everything outside the map grows
 * with it, boxes and buttons included (the stylesheet zooms them by `--ts`), and so do the labels on the map; the
 * map's pictures do not.
 */
export const TEXT_STEPS = [0.9, 1, 1.15, 1.3, 1.5] as const;
const KEEP = 'mw-text';

let scale = 1;
try {
  const kept = Number(localStorage.getItem(KEEP));
  if ((TEXT_STEPS as readonly number[]).includes(kept)) scale = kept;
} catch { /* storage may be unavailable */ }

export const textScale = (): number => scale;

export function setTextScale(v: number): void {
  if (!(TEXT_STEPS as readonly number[]).includes(v)) return;
  scale = v;
  try { localStorage.setItem(KEEP, String(v)); } catch { /* not kept */ }
  applyTextScale();
}

/** Hand the size to the stylesheet. */
export function applyTextScale(): void {
  if (typeof document === 'undefined') return;
  document.body.style.setProperty('--ts', String(scale));
  document.body.dataset.text = String(Math.round(scale * 100));
}

/** The menu that sets it. */
export const textMenu = (): string =>
  `<select class="textsize" title="Make the text larger or smaller" aria-label="Text size">${TEXT_STEPS.map((v) => `<option value="${v}"${v === scale ? ' selected' : ''}>Text: ${Math.round(v * 100)}%</option>`).join('')}</select>`;
