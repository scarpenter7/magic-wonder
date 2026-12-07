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

/** The look a new player sees (G63): the Midjourney set, when the build carries it. */
export const DEFAULT_THEME = 'midjourney';
/** The default comes first and is what a new player sees; the hand-drawn look and every other set of painted art follow. */
export const THEMES: Theme[] = [
  ...Object.entries(SETS).map(([id, set]): Theme => ({ id, name: set.name, set: id, layout: 'flat', css: 'storybook' })),
  { id: 'drawn', name: 'Hand-drawn (original)', set: null, layout: 'pointy', css: 'classic' } as Theme,
].sort((a, b) => Number(b.id === DEFAULT_THEME) - Number(a.id === DEFAULT_THEME));

/**
 * Sets that were retired, and the one a player who chose them now sees: the paintings from The Battle for Wesnoth
 * gave way to the Midjourney set on 2026-12-02 (G13).
 */
const RETIRED: Record<string, string> = { wesnoth: 'midjourney' };
const find = (id: string | null): Theme => THEMES.find((t) => t.id === (id && RETIRED[id] && THEMES.some((u) => u.id === RETIRED[id]) ? RETIRED[id] : id)) ?? THEMES[0];

let current: Theme = THEMES[0];
try {
  current = find(localStorage.getItem('mw-visuals'));
} catch { /* storage may be unavailable */ }

export const theme = (): Theme => current;
/** The pictures of the theme in use, or null when it draws everything itself. */
export const artSet = () => (current.set ? SETS[current.set] : null);

export function setTheme(id: string): void {
  current = find(id);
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
  // A paper map around the land (G14) takes the place of the blurred table behind the map.
  document.body.classList.toggle('paper', !!extra['tile-paper']);
  // Painted materials for the cards' frames and parchment (G2).
  document.body.classList.toggle('cardtex', CARD_TEXTURES.every((name) => extra[name]));
  // A painted padlock for the words that say a choice cannot be undone (G3).
  document.body.classList.toggle('plock', !!extra['icon-lock']);
}
/** The materials a set may paint for its cards: parchment for the text, and a frame for each kind of card (G2). */
const CARD_TEXTURES = ['mat-parch', 'mat-wood', 'mat-metal', 'mat-gold', 'mat-arcane', 'mat-leather', 'mat-steel',
  'mat-wash-green', 'mat-wash-red', 'mat-wash-blue', 'mat-wash-white', 'mat-wash-black', 'mat-wash-epic', 'mat-cart-copper', 'mat-cart-brass', 'mat-cart-gold', 'mat-cart-silver', 'mat-cart-night'];
const BACKDROPS = ['screen-title', 'screen-map-day', 'screen-map-night', 'screen-combat', 'screen-victory', 'screen-defeat', 'back-deed', 'icon-lock', ...CARD_TEXTURES];

/** Seat colours, by player number: only for a hero with no colour of its own. */
export const SEAT_COLOR = ['#d9432f', '#3b86d4', '#2f9f4a', '#1fb5a6'];
/**
 * Each hero owns a colour, the same in every game and in every set: the board game's for the four base heroes,
 * and three more that are easy to tell from those and from each other. No hero is purple, so that none is mistaken
 * for the purple glow of mage tower defenders' tokens (Sam, 2026-12-04). Krang is orange and Braevalar teal: the two
 * were the other way round until Sam had them switched (2026-12-06).
 */
export const HERO_HUE: Record<string, string> = {
  Arythea: '#d9432f', Tovak: '#3b86d4', Goldyx: '#2f9f4a', Norowas: '#e9e4d4', Wolfhawk: '#e8b923', Krang: '#ec7a1c', Braevalar: '#1fb5a6',
};
/**
 * The colour a hero is shown in: their own, the same in every game and every set (G5, G18). A hero the table
 * does not know falls back to the seat colour.
 */
export function heroColor(hero: string, seat: number): string {
  return HERO_HUE[hero] ?? SEAT_COLOR[seat % SEAT_COLOR.length];
}
/** Every player's colour, by player number. */
export const heroColors = (players: { hero: string }[]): string[] => players.map((p, i) => heroColor(p.hero, i));
