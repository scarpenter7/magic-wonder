import { SETS } from './artdata';

/**
 * The visuals on offer. A theme decides three things: which pictures are shown (a set of painted art, or
 * none for the hand-drawn look), how the map's spaces are laid out, and which stylesheet dresses the screen.
 * The choice can be changed at any moment; the game itself never knows which is showing.
 */
export interface Theme {
  id: string;
  name: string;
  /** The set of painted pictures, or null for the drawn vector art. */
  set: string | null;
  /** Pointy-topped spaces for the drawn map; flat-topped ones for the painted tiles. */
  layout: 'pointy' | 'flat';
  /** Which stylesheet goes with it. */
  css: 'classic' | 'storybook';
}

/** Every set of painted art is a theme; the drawn look comes after the built-in painted one. */
export const THEMES: Theme[] = [
  ...Object.entries(SETS).map(([id, set]): Theme => ({ id, name: set.name, set: id, layout: 'flat', css: 'storybook' })),
];
THEMES.splice(1, 0, { id: 'drawn', name: 'Hand-drawn (original)', set: null, layout: 'pointy', css: 'classic' });

let current: Theme = THEMES[0];
try {
  const saved = localStorage.getItem('mw-visuals');
  current = THEMES.find((t) => t.id === saved) ?? THEMES[0];
} catch { /* storage may be unavailable */ }

export const theme = (): Theme => current;
/** The pictures of the theme in use, or null when it draws everything itself. */
export const artSet = () => (current.set ? SETS[current.set] : null);

export function setTheme(id: string): void {
  current = THEMES.find((t) => t.id === id) ?? THEMES[0];
  try { localStorage.setItem('mw-visuals', current.id); } catch { /* ignore */ }
  applyTheme();
}

/** Switch on the stylesheet that belongs to the theme and mark the page with its name. */
export function applyTheme(): void {
  if (typeof document === 'undefined') return;
  document.querySelectorAll<HTMLStyleElement>('style[data-css]').forEach((el) => { el.disabled = el.dataset.css !== current.css; });
  document.body.dataset.theme = current.id;
  document.body.dataset.css = current.css;
}
