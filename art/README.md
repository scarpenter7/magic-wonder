# Your own visuals

Each folder here that holds pictures becomes a set of visuals you can pick in the game's Visuals menu,
beside the built-in ones. For example, make `art/midjourney/` and put images in it.

- File names say what each picture is for: `hero-Arythea.png`, `enemy-prowlers.png`, `card-rage.png`,
  `unit-peasants.png`, `terrain-plains.png` (or `-1`, `-2`, … for variety), `site-village.png`.
  PNG, JPG and WebP all work. `docs/art-prompts.md` lists every name with a prompt, and
  `docs/art-prompts.html` is the same list as a page with a Copy button on each one.
- Whatever the folder lacks keeps its Wesnoth picture, so a set can be built up a few pictures at a time.
- The menu shows the folder's name. To show something else, put the name in a `name.txt` file in the folder.

Then rebuild:

    python3 scripts/art/build_art.py /path/to/wesnoth/data/core/images
    npm run build
