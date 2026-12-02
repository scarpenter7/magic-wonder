import { ART, SETS } from './artdata';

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

/** The hand-drawn look comes first and is what a new player sees; every set of painted art is one more theme. */
export const THEMES: Theme[] = [
  { id: 'drawn', name: 'Hand-drawn (original)', set: null, layout: 'pointy', css: 'classic' },
  ...Object.entries(SETS).map(([id, set]): Theme => ({ id, name: set.name, set: id, layout: 'flat', css: 'storybook' })),
];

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
  // The set's backdrops and its card back are handed to the stylesheet, which shows them where it sees fit.
  const extra = artSet()?.extra ?? {};
  for (const name of BACKDROPS) {
    const data = ART[extra[name]]?.[0];
    if (data) document.body.style.setProperty(`--${name}`, `url("${data}")`); else document.body.style.removeProperty(`--${name}`);
  }
  document.body.classList.toggle('screens', BACKDROPS.some((name) => name.startsWith('screen-') && extra[name]));
  document.body.classList.toggle('backs', !!extra['back-deed']);
}
const BACKDROPS = ['screen-title', 'screen-map-day', 'screen-map-night', 'screen-combat', 'screen-victory', 'back-deed'];

/** Seat colours, by player number: the hand-drawn and Wesnoth sets colour a hero by where they sit. */
export const SEAT_COLOR = ['#d9432f', '#3b86d4', '#2f9f4a', '#9a5cd0'];
/**
 * In the Midjourney set each hero owns a colour, the same in every game: the board game's for the four base
 * heroes, and three more that are easy to tell from those and from each other.
 */
export const HERO_HUE: Record<string, string> = {
  Arythea: '#d9432f', Tovak: '#3b86d4', Goldyx: '#2f9f4a', Norowas: '#e9e4d4', Wolfhawk: '#e8b923', Krang: '#9a5cd0', Braevalar: '#ec7a1c',
};
/** The colour a hero is shown in: their own in the Midjourney set, their seat's in the others. */
export function heroColor(hero: string, seat: number): string {
  return current.id === 'midjourney' ? HERO_HUE[hero] ?? SEAT_COLOR[seat % SEAT_COLOR.length] : SEAT_COLOR[seat % SEAT_COLOR.length];
}
/** Every player's colour, by player number. */
export const heroColors = (players: { hero: string }[]): string[] => players.map((p, i) => heroColor(p.hero, i));
