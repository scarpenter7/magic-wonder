# Your own visuals

Each folder here that holds pictures becomes a set of visuals you can pick in the game's Visuals menu,
beside the built-in ones. For example, make `art/midjourney/` and put images in it.

- File names say what each picture is for: `hero-Arythea.png`, `enemy-prowlers.png`, `card-rage.png`,
  `unit-peasants.png`, `terrain-plains.png` (or `-1`, `-2`, … for variety), `site-village.png`.
  PNG, JPG and WebP all work. `docs/art-prompts.md` lists every name with a prompt, and
  `docs/art-prompts.html` is the same list as a page with a Copy button on each one.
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
