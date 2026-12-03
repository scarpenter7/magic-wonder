# Credits

## Artwork

The painted pictures in the game — portraits of heroes, Units and enemies, the figures on the cards,
the map's terrain and buildings, and the objects on Artifact cards — come from
**[The Battle for Wesnoth](https://www.wesnoth.org)**, an open-source fantasy strategy game, and are
the work of its many artists. A full list of contributors is at <https://www.wesnoth.org/credits/>
and in the game's own credits.

Wesnoth's artwork is free to reuse: most of it is licensed under the **GNU General Public License,
version 2 or later**, and newer contributions under **Creative Commons Attribution-ShareAlike 4.0**
(see the licence notes in the [Wesnoth repository](https://github.com/wesnoth/wesnoth)). The pictures
used here were taken from `data/core/images` (`portraits`, `terrain`, `scenery`, `items`, `icons`).

What was changed: the pictures were resized and cropped, the map tiles enlarged, and a few were
recoloured (the rings on three Artifact cards and the towers of the blue city).
`scripts/art/build_art.py` lists every picture used and performs these steps; the result is
`src/ui/artdata.ts`. Under the terms above, these adapted pictures remain under the same licences,
and anyone who receives the game may reuse them on the same terms.

Which Wesnoth picture stands for which hero, Unit, enemy or card is this project's own choice and
implies nothing about Wesnoth's world or characters.

## Everything else

Icons, card frames, tokens' rims, effects and the drawn fallback figures are original to this project.

This is an unofficial, personal-use fan project. It is not affiliated with or endorsed by the
Battle for Wesnoth project, nor by the designer or publishers of the Mage Knight board game.

## Midjourney set

The pictures in `art/midjourney/` (everything the "Midjourney" visuals show: heroes, enemies, Units, cards, the map, tokens, card backs, scenes and backdrops) were made for this
game with Midjourney from the prompts in `docs/art-prompts.md`. They are not Wesnoth artwork and are not covered by its licences.

The map ground in that folder, except the mountains (`terrain-*.webp`, `tile-sea.webp`, `tile-beach.webp`), was painted
instead on the project owner's own computer with Stable Diffusion XL (SDXL 1.0 base, CreativeML Open RAIL++-M licence) in
ComfyUI, and enlarged with the 4x-UltraSharp upscaler by Kim2091 (CC BY-NC-SA 4.0).
