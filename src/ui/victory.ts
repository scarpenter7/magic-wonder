/**
 * Each hero's own painting for the end of the game (Sam, 2027-01-01: "a custom victory screen for every individual hero
 * instead of one generic one for everyone"): behind the Victory scene and behind the scores, when that hero wins.
 *
 * The paintings are as sharp as the other backdrops (2560 wide, scripts/art/victory.py), so seven of them would make the
 * game's one script about an eighth larger for everybody. The game's sites therefore keep them as files of their own
 * beside the page, and only those of the heroes in play are fetched, in the last Round. The one-file page
 * (dist/index.html) carries them inside. scripts/build.mjs says which there are and where (`MW_VICTORY`).
 *
 * While a hero has no painting, or it has not arrived, the end shows the set's own victory picture with the hero's
 * portrait over it, as before: everything that differs hangs on the page's `herowin` mark (style-shared.css).
 */
declare const MW_VICTORY: Record<string, string> | undefined;

const pictures = (): Record<string, string> => (typeof MW_VICTORY === 'undefined' || !MW_VICTORY ? {} : MW_VICTORY);

/** The paintings asked for, kept so that the browser does not let go of them before the end. */
const asked = new Map<string, { img: HTMLImageElement; ready: boolean }>();
/** The hero whose painting the end screen wants now. */
let wanted: string | null = null;
let arrived: (() => void) | null = null;

/** Where a hero's painting is: a whole address, because one in a stylesheet's variable is read from the stylesheet's place. */
const addressOf = (hero: string): string | null => {
  const at = pictures()[hero];
  return !at ? null : at.startsWith('data:') ? at : new URL(at, document.baseURI).href;
};

/** Fetch the paintings of these heroes, so that whoever wins has theirs ready. Asking again costs nothing. */
export function fetchVictory(heroes: string[]): void {
  for (const hero of heroes) {
    const at = addressOf(hero);
    if (!at || asked.has(hero)) continue;
    const img = new Image();
    const entry = { img, ready: false };
    asked.set(hero, entry);
    img.onload = () => {
      entry.ready = true;
      if (wanted === hero) { put(hero); arrived?.(); }
    };
    // A painting that did not come is asked for again the next time it is wanted.
    img.onerror = () => { if (asked.get(hero) === entry) asked.delete(hero); };
    img.src = at;
  }
}

function put(hero: string): void {
  document.body.style.setProperty('--victory-hero', `url("${addressOf(hero)}")`);
  document.body.classList.add('herowin');
}

/**
 * The end of a game: put the winner's painting behind it, or none (`null`: a Defeat, a tie, a look with no backdrops).
 * If it is still on its way it takes its place when it comes, and `then` is called, as the page is laid out a little
 * differently with it.
 */
export function showVictory(hero: string | null, then?: () => void): void {
  wanted = hero;
  arrived = then ?? null;
  document.body.classList.remove('herowin');
  document.body.style.removeProperty('--victory-hero');
  if (!hero) return;
  fetchVictory([hero]);
  if (asked.get(hero)?.ready && addressOf(hero)) put(hero);
}
