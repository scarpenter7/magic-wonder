# Your own visuals

Each folder here that holds pictures becomes a set of visuals you can pick in the game's Visuals menu,
beside the built-in ones. For example, make `art/midjourney/` and put images in it.

- File names say what each picture is for: `hero-Arythea.png`, `enemy-prowlers.png`, `card-rage.png`, `unit-peasants.png`.
  PNG, JPG and WebP all work. `docs/art-prompts.md` lists every name with a prompt, and
  `docs/art-prompts.html` is the same list as a page with a Copy button on each one.
- The map is made of three kinds of picture:
  - `terrain-plains-1.webp`, `-2`, `-3`: ground seen from above whose edges meet when it repeats. It is laid across
    the map, not cut to each space, so it runs on from space to space and melts softly into other terrain.
    Several pictures of one terrain are mixed; keep them close in colour.
  - `prop-forest-1.webp`, `-2` …: what grows or rises on a terrain (trees, peaks, hillocks, reeds, dead trees, dunes).
  - `site-village.webp` (also `site-village2`, `site-village3`), `site-city-red.webp` and the rest: buildings and landmarks.
  Props and sites stand on the ground as cut-outs, so they need a see-through background. One painted alone on plain
  white is lifted off it by the build (`scripts/art/cutout.py`; needs numpy and scipy, and uses rembg if installed).
  `python3 scripts/art/map_preview.py art/midjourney` draws a test patch of map from a folder.
  Map pictures need detail, because the map zooms in to about four spaces across: the build keeps sites and props at
  8 pixels to a map unit (a city is 86 units wide, so about 700 pixels) and each ground picture at 1280 pixels for its
  216-unit repeat, all as AVIF. Give it sources at least that big. The ground should read as land seen from very far
  above, like the board game's tiles: painted, soft, with no blade-of-grass detail. Except the mountains (Midjourney),
  it was painted locally with SDXL in ComfyUI at 1024 pixels, made to repeat with `tileable()` in `map_preview.py`,
  then enlarged 4x with the 4x-UltraSharp model (padded with its own wrapped edges first, so it still repeats without a
  seam), and is kept here at 1536. `tile-beach.webp` is the sand drawn along the coast where land meets the sea.
  `tile-ocean.webp` is the deep water a few spaces out from the coast (G6), made from `tile-sea` darkened, so the two
  share their brushwork. `tile-paper.webp` is the old cartographer's map that fills everything beyond (G14), painted
  locally with SDXL, made to repeat and enlarged 4x; it repeats over 540 map units, so its drawings are not seen to repeat.
- `icon-move.webp` and the rest (`icon-attack`, `-block`, `-fame`, `-level`, `-reputation`, `-hand`, `-drawpile`,
  `-discardpile`, `-deck`, `-lock`, `-swords`, ...): the small symbols beside numbers (G3, G4), cut out. Each replaces the
  game's drawn symbol of that name. Painted locally with SDXL for now; Part 5 of the prompts doc makes a Midjourney set.
  `icon-hand`, `-draw`, `-drawpile`, `-discardpile` and `-map` were put together from other pictures (see CREDITS.md).
- `mat-parch.webp`, `mat-wood`, `mat-metal`, `mat-gold`, `mat-arcane`, `mat-leather`, `mat-steel`: repeating materials for
  the cards (G2): parchment for the text, oak for Basic Actions, bronze for Advanced Actions and Spells, gold for
  Artifacts and elite Units, night sky behind Spell text, leather for Wounds, steel for Units. All seven are needed.
- The smaller things, and the big ones behind everything:
  - `mana-red.webp`, `shield-Tovak.webp`, `time-day.webp`, `ruin-back.webp`, `ruin-altar-red.webp`, `ruin-enemies.webp`:
    emblems with a see-through background. Gems sit on the mana dice and beside crystals, a Shield marks what its hero
    holds, the sun or moon stands by the Round, and the ruins tokens lie on ruins (G113): `ruin-back` face down, and
    each `ruin-altar-<colour>` inside `ruin-ring.webp`, a round steel ring cut to its own circle. `ruin-enemies` is not
    used: a guarded ruin shows its guards' own face-down tokens.
  - `token-orc.webp` and the other five: the round back of a face-down enemy token, cut to its own circle.
  - `tactic-early-bird.webp`: wide. Tactics are then chosen from cards.
  - `scene-village.webp`: wide. What a site looks like close up, at the head of its tip, its panel and its encyclopedia page.
    `scene-orc` and `scene-draconum` are for the bands that roam the land.
  - `back-deed.webp`, `back-unit-regular`, `back-unit-elite`, `back-advanced`, `back-spell`, `back-artifact`,
    `back-tactic-day`, `back-tactic-night`: upright card backs, shown by each offer and on cards in flight.
  - `tile-countryside.webp`, `tile-core.webp`, `tile-sea.webp`: square and repeating. Fog over the land a tile can still be
    laid on (of the kind of tile that is next) and sea beyond the coast.
  - `screen-title.webp`, `screen-map-day`, `screen-map-night`, `screen-combat`, `screen-victory`: wide backdrops for the first
    screen, the table the map lies on, a fight and the end of the game.
  - `screen-victory-Tovak.webp` and the other six heroes: wide, at least 2560 across. The end of the game when that hero
    wins. After adding one run `python3 scripts/art/victory.py` (not `build_art.py`): it goes to `site/victory/`, and the
    game fetches it only when a game is about to end. A hero without one gets `screen-victory`.
  - `skill-tovak-motivation.webp`: square, one per Skill, named by its id (the hero, then the Skill's name). Shown on the
    Skill's chip in the hero's panel, in its tip, among the Skills to pick at a level-up, and in the encyclopedia.
- Whatever the folder lacks is drawn by the game as before (the build lists it), so a set can be built up a few pictures at a time.
- A hero's or enemy's round token on the map shows the top middle of its picture. Where the face is somewhere else,
  name the spot in a `faces.json` in the folder: `{"enemy-minotaur": [0.66, 0.42, 0.48]}` gives the centre across,
  the centre down and the size, each as a part of the picture.
- The menu shows the folder's name. To show something else, put the name in a `name.txt` file in the folder.

Then rebuild:

    python3 scripts/art/build_art.py
    npm run build

Every folder is made again each time. (The set painted from The Battle for Wesnoth's artwork was retired on 2026-12-02
and is no longer built.)
