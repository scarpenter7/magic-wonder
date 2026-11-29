# magic-wonder

A personal-use digital implementation of the board game Mage Knight: competitive play against
computer-controlled heroes, plus pass-and-play on one screen.

## Status

Milestone 1 of 5 is in place: a rules engine core with no UI.

```
npm install
npm test          # engine tests, including full random-play games
npm run typecheck
```

## Design

- **Pure rules engine** (`src/engine`). `applyAction(state, action)` returns a new state; nothing is mutated.
- **One action interface for humans and AI.** `legalActions(state)` lists every legal move, fully resolved.
- **Seeded randomness.** The RNG state lives in the game state, so a seed plus an action list replays a game exactly.
- **Undo.** `Game` keeps a history and allows take-backs until hidden information is revealed.
- **Hidden information.** `viewFor(state, playerId)` hides other hands, deck orders and the tile stack.
- **Content as data.** Cards, terrain costs and tiles live in `content.ts`, separate from the rules.

## What milestone 1 covers

- Setup for 1-4 heroes, 16-card deed decks, hands and hand limit
- Mana source dice (re-rolled so half are basic), one die per turn, gold by day, crystals and tokens
- Card play: basic, powered and sideways, for the cards that work outside combat
- Movement with day and night terrain costs; exploring new tiles on a wedge map
- Base-game tile set: start tile A, 11 countryside and 8 core tiles, with Full Conquest tile counts
- Tactics selection and turn order; Great Start and Planning effects
- Rounds: end-of-round announcement, final turns, day/night flip, reshuffle

## Known gaps and simplifications

- **Map tiles** (`tiles.ts`) are the base-game set, transcribed from thumbnail images. Terrain is reliable; sites marked `?` need checking against the physical tiles.
- Sites and rampaging enemies are recorded on the map but have no rules yet. A city space is walkable for now.
- The tile lattice direction (which way neighbouring tiles interlock) is a best guess.
- No combat yet, so attack, block and heal effects are only playable sideways.
- Concentration's powered effect and most tactic effects are not wired up.
- Heroes all use the shared basic deck; hero-specific cards come later.
- A space occupied by another hero (other than the portal) cannot be entered.
- The game ends after a fixed number of rounds; there is no scoring.
- Tile placement only checks the wedge shape, not the rule that a new tile must border two others.
- End of turn draws straight up to the hand limit, without the option to discard cards first.
- Resting discards one card; discarding Wounds alongside it comes with combat.

Rules were checked against the publisher's Ultimate Edition rulebook.

## Roadmap

1. Engine core (done)
2. Combat and progression: enemies, block and attack phases, wounds, units, sites, rewards, level-ups, real tiles
3. UI and pass-and-play
4. AI hero v1, cities and end-game scoring
5. Full base card set, hero-versus-hero combat, stronger AI
