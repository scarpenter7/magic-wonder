# magic-wonder

A personal-use digital implementation of the board game Mage Knight: competitive play against
computer-controlled heroes, plus pass-and-play on one screen.

## Status

Milestone 1 is in place and milestone 2 (combat and progression) is under way. There is no UI yet.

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

## Milestone 2 so far

- Base-game map tiles and enemy tokens as checked data (`tiles.ts`, `enemies.ts`)
- Rampaging enemies: placed when a tile is revealed, block their space, can be challenged, and are provoked by skirting them
- Combat phases: ranged and siege, block, damage, attack; resistances, fortified, swift, brutal, poison, paralyze, summon
- Wounds, knock-out, Standard Rest and Slow Recovery
- Fame and Reputation from defeated enemies; level, armor and hand limit rise with Fame
- All twelve tactic cards, day and night
- Sites: keeps and mage towers (hidden garrisons, fortified assaults, withdrawal, ownership, keep hand-limit bonus),
  monster dens, dungeons (night rules), monasteries (healing, burning), villages (healing, plundering), glades and mines
- Spell and Artifact rewards are banked on the player (`rewards`) until those cards exist
- Reference data not yet used by the rules: hero skills (`skills.ts`: all seven heroes; the three expansion heroes are stored for later), city garrisons by level, Reputation modifiers

## Known gaps and simplifications

- Not built yet: cities (their spaces cannot be entered), ancient ruins, tombs and spawning grounds (plain spaces for now).
- No recruiting or buying cards at sites, since Units, Spells, Advanced Actions and Artifacts are not in the game.
- Villages are plundered at the start of your own turn, not during another player's.
- A glade heals a Wound from hand before one from the discard pile, without asking.
- Rampaging enemies provoked by an assault join the fight; choosing to challenge extra ones during an assault is not offered.
- No units, so all combat damage goes to the hero automatically.
- No skills, advanced actions, spells or artifacts; levelling up only raises armor and hand limit.
- Each attack or block spends the whole pool of points gathered so far.
- After combat the turn can only be ended (no healing or other effects afterwards).
- A Standard Rest discards every Wound in hand, without choosing how many.
- Concentration's powered effect is not wired up.
- Heroes all use the shared basic deck; hero-specific cards come later.
- A space occupied by another hero (other than the portal) cannot be entered.
- Tile placement only checks the wedge shape, not the rule that a new tile must border two others.
- End of turn draws straight up to the hand limit, without the option to discard cards first.
- The game ends after a fixed number of rounds; there is no scoring.

Rules were checked against the publisher's Ultimate Edition rulebook.

## Roadmap

1. Engine core (done)
2. Combat and progression: combat, wounds and levels are done; sites, units, rewards and level-up choices remain
3. UI and pass-and-play
4. AI hero v1, cities and end-game scoring
5. Full base card set, hero-versus-hero combat, stronger AI
