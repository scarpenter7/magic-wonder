# Credits

## Artwork

The pictures in `art/midjourney/` — everything the "Midjourney" visuals show: heroes, enemies, Units, cards, Skills,
tactics, the map's buildings and trees, tokens, card backs, scenes and backdrops — were made for this game
with Midjourney from the prompts in `docs/art-prompts.md`. `scripts/art/build_art.py` resizes, crops and embeds
them as `src/ui/artdata.ts`.

Until 2026-12-02 the game also offered a "Painted (Wesnoth)" set, adapted from the artwork of
[The Battle for Wesnoth](https://www.wesnoth.org) by its contributors (GPL v2+ / CC BY-SA 4.0). That set has been
retired: none of its pictures are built into the game any more.

## Everything else

Icons, card frames, tokens' rims, effects and the hand-drawn figures are original to this project.

This is an unofficial, personal-use fan project. It is not affiliated with or endorsed by the designer or publishers
of the Mage Knight board game.

## Map ground

The map ground in `art/midjourney/`, except the mountains (`terrain-*.webp`, `tile-sea.webp`, `tile-beach.webp`), was painted
instead on the project owner's own computer with Stable Diffusion XL (SDXL 1.0 base, CreativeML Open RAIL++-M licence) in
ComfyUI, and enlarged with the 4x-UltraSharp upscaler by Kim2091 (CC BY-NC-SA 4.0).

The ocean, the paper map, some of the symbols (`icon-*.webp`) and the parchment and spare card materials (`mat-parch`,
`mat-wood`, `mat-metal`, `mat-gold`, `mat-arcane`, `mat-leather`, `mat-steel`) in that folder were made the same way, on
the project owner's computer with SDXL in ComfyUI (the paper map enlarged with 4x-UltraSharp). The deep ocean is
`tile-sea.webp` darkened. The siege, ranged, crossed-swords, reputation, lock, wound and Source die symbols are the
project owner's own Midjourney pictures. So is the steel ring the altar tokens stand in (`ruin-ring.webp`), cut to its
circle. The day and night symbols are the day and night tokens; the deck, draw-pile,
draw, hand and discard-pile symbols are the deck back (scripts/art/icon_tools.py). The card washes and metal pieces
(`mat-wash-*`, `mat-cart-*`, and the text-box frames) are drawn by scripts/art/card_washes.py and card_metal.py.

## Typefaces

The Midjourney set's first screen uses Cinzel (Natanael Gama, The Cinzel Project Authors) and Alegreya Sans (Juan Pablo del Peral, Huerta Tipográfica), both under the SIL Open Font License 1.1, taken from the @fontsource packages and carried inside the page.
