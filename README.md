# magic-wonder

A personal-use digital implementation of the board game Mage Knight: competitive play against
computer-controlled heroes, plus pass-and-play on one screen.

## Status

Playable: a full competitive game for 2-4 heroes on one screen, any mix of human and AI players.

```
npm install
npm run build     # writes dist/index.html, a single self-contained file: open it in a browser
npm test          # engine, AI and UI tests
npm run typecheck
```

`dist/index.html` is committed, so the game can be opened straight from a checkout.

## Design

- **Pure rules engine** (`src/engine`: `state.ts`, `effects.ts`, `engine.ts`). `applyAction(state, action)` returns a new state; nothing is mutated.
- **One action interface for humans and AI.** `legalActions(state)` lists every legal move, fully resolved.
- **Seeded randomness.** The RNG state lives in the game state, so a seed plus an action list replays a game exactly.
- **Undo.** `Game` keeps a history and allows take-backs until hidden information is revealed.
- **Hidden information.** `viewFor(state, playerId)` hides other hands, deck orders and the tile stack.
- **Content as data.** Cards, Units, Skills, enemies and tiles are data files (`content.ts`, `playable.ts`, `enemies.ts`, `tiles.ts`), separate from the rules.

## What is in the game

- **Core:** setup for 1-4 heroes chosen from all seven (Arythea, Tovak, Goldyx, Norowas, plus Wolfhawk, Krang and Braevalar from the expansions), deed decks with each hero's own starting cards, mana source and crystals, day and night, all twelve tactics, rounds and turn order, undo, per-player hidden-information views
- **Map:** the base-game tiles on a wedge map, movement with terrain costs and card effects that change them, exploring
- **Combat:** ranged and siege, block, damage assignment and attack phases; enemy abilities and resistances; Wounds, knock-out, resting
- **Sites:** rampaging enemies, keeps, mage towers, monster dens, spawning grounds, dungeons, tombs, ancient ruins, monasteries, villages, magical glades, crystal mines and cities
- **Growth:** Fame and levels, Skills, Units (offer, recruiting, abilities, damage, healing), Advanced Actions, Spells and Artifacts with their offers and end-of-turn rewards
- **Ending:** final turns once every city has fallen (or the last Round ends), standard achievement scoring plus city points
- **AI hero** (`src/ai`): plans each turn by playing it out many times on a copy of the game in which everything it cannot see has been reshuffled
- **UI** (`src/ui`): map, hand, combat and offers, with a hand-off cover between human players
- **Artwork:** painted pictures from [The Battle for Wesnoth](https://www.wesnoth.org) (GPL v2+ / CC BY-SA 4.0, see `CREDITS.md`): portraits for every hero, Unit, enemy and card, and painted terrain and buildings on a map of flat-topped spaces. `scripts/art/build_art.py` chooses, crops and embeds them as `src/ui/artdata.ts`; `painted.ts` shows them. The interface around them is styled as a storybook: wood, parchment and gold
- **Visuals are a choice** (`theme.ts`): a menu in the top bar switches the look at any moment, mid-turn included, without touching the game. Each theme names a set of pictures, a map layout and a stylesheet. Today there are two: *Painted (Wesnoth)* and *Hand-drawn (original)*, the earlier vector look with pointy-topped spaces and the darker interface. The choice is remembered
- **Your own art:** every folder under `art/` that holds pictures becomes one more theme (see `art/README.md`). File names say what each picture is, for example `hero-Arythea.png`, `card-rage.png`, `terrain-plains.png`; anything missing keeps its Wesnoth picture. `docs/art-prompts.md` has a prompt and a file name for all 148 pictures, for use with an image generator
- **Drawn fallback** (`figures.ts`, `cardart.ts`): the earlier hand-coded vector figures and card pictures remain and are used for anything without a painting
- **Help on hover** (`tooltip.ts`, `glossary.ts`): point at any map space, token, hero, card, Unit, Skill, die or number to see what it is. Game terms have definitions that appear beside whatever uses them. On a phone, a tap does the same
- **Map view:** wheel or buttons to zoom, drag to pan; a large map follows the hero whose turn it is
- **Motion** (`animate.ts`): every action is animated. The screen is rebuilt after each action; the module compares it with the one before, so pieces walk, tiles and tokens arrive, defeated enemies burst, played cards fly out of the hand, changed numbers jump and show the difference, and ribbons mark combat, turns and rounds. A button in the top bar turns it off, and it respects the system's reduced-motion setting
- **Replay:** each hero's panel has a Replay button that plays their last finished turn again, step by step with the same motion, with pause, single-step, speed and restart. It shows the cards they played but never a hand, and it does not touch the game in progress
- **Tutorial** (`tutorial.ts`): "Play the tutorial" on the start screen is a guided playthrough of two short turns on a prepared position: moving, mana, a village, recruiting a Unit and a whole combat. A coach panel explains each step and lights up what to click; while a step asks for an action, that action is the only one offered

Reference material: `docs/site-rules.md`, and the card text summaries in `library.ts` and `skills.ts`.

## Known gaps and simplifications

Not in the game yet:

- Hero-versus-hero combat. A space another hero occupies cannot be entered, except the portal and conquered cities.
- Cards left out of the decks because their effects are not modelled: 4 Advanced Actions (Into the Heat, Maximal Effect, Magic Talent, Training), 5 Spells (Space Bending, Wings of Wind, Call to Arms, Underground Travel, Meditation), 6 Artifacts (the four Banners, Sword of Justice, Book of Wisdom).
- Skills left out of the Skill decks: the interactive ones and those needing rules above (for example Power of Pain, Polarization, Flight, Universal Power, Leadership, Bonds of Loyalty). Of the expansion heroes' skills, Wolfhawk has 7 of 10 in her deck, Krang 6 and Braevalar 7; the rest (Deadly Aim, Know Your Prey, Dueling, Battle Hardened, Puppet Master, Master of Chaos, Mana Suppression, Elemental Resistance, Shapeshift, Nature's Vengeance) wait for rules the engine lacks.
- Advanced Actions sold at monasteries; adding an elite Unit to the offer at the White city.
- Cooperative city assaults, the rest of the expansions (only their three heroes are in), and scenarios other than Full Conquest.

Simplified:

- Cards marked PARTIAL in `playable.ts` have their main effect only (for example Agility gives Move but cannot turn it into Attack).
- Each attack or block spends the whole pool of points gathered so far.
- After combat only healing Units and ending the turn are possible.
- Healing goes to Wounds in hand first; only what is left can be spent on Units.
- A Standard Rest discards every Wound in hand; a glade heals a Wound from hand before one from the discard pile.
- Villages are plundered at the start of your own turn, not during another player's.
- Turning over a face-down altar uses the turn's action; paying its tribute takes a later visit.
- Tile placement only checks the wedge shape, not the rule that a new tile must border two others.
- End of turn draws straight up to the hand limit, without the option to discard cards first.
- Rampaging enemies provoked by an assault join the fight; choosing to challenge extra ones is not offered.
- Savage Harvesting's crystal is offered right after a step and lapses with the next one; an Artifact cannot be discarded for it.
- Krang's Shamanic Ritual comes back each Round instead of costing an action to flip back.
- Motivation skills can only be used on your own turn. The Right Moment is blocked once the end of the Round is announced.

From recollection or small images, to be checked against the physical game:

- The colour of each Advanced Action and Spell, and which Unit abilities cost mana.
- The reward on each ancient ruins token.
- The Full Conquest city level (4).
- Ruthless Coercion's numbers (basic: Influence 2, one Unit 2 cheaper for Reputation -1; strong: Influence 6, Reputation -1, ready level I-II Units for 2 Influence per level). The other five expansion hero cards come from web sources rather than the cards themselves.

## Next

1. Hero-versus-hero combat
2. The cards and skills listed above
3. A stronger and faster AI: it explores the whole map, fights and levels up, but ends a six-round game on roughly 10-30 Fame and has not yet taken a city. Its strength grows with the number of playouts, so speeding up `legalActions` is the first lever
4. Individual illustrations per card and per enemy (each enemy currently shares its group's token), and a friendlier screen
