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
- Whatever the folder lacks keeps its Wesnoth picture, so a set can be built up a few pictures at a time.
- A hero's or enemy's round token on the map shows the top middle of its picture. Where the face is somewhere else,
  name the spot in a `faces.json` in the folder: `{"enemy-minotaur": [0.66, 0.42, 0.48]}` gives the centre across,
  the centre down and the size, each as a part of the picture.
- The menu shows the folder's name. To show something else, put the name in a `name.txt` file in the folder.

Then rebuild:

    python3 scripts/art/build_art.py
    npm run build

Run like that, the build keeps the Wesnoth pictures it already has and only makes your sets again. To rebuild the
Wesnoth pictures too, give it the folder: `python3 scripts/art/build_art.py /path/to/wesnoth/data/core/images`.
