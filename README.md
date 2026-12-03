# magic-wonder

A personal-use digital implementation of the board game Mage Knight: competitive play against
computer-controlled heroes, plus pass-and-play on one screen.

## Status

Playable: a full competitive game for 2-4 heroes, any mix of human and AI players, on one screen or
online between people who can open the hosted page.

```
npm install
npm run build     # writes dist/index.html, a single self-contained file: open it in a browser
npm test          # engine, AI, online and UI tests
npm run typecheck
```

`dist/index.html` is committed, so the game can be opened straight from a checkout.

## Design

- **Pure rules engine** (`src/engine`: `state.ts`, `effects.ts`, `engine.ts`). `applyAction(state, action)` returns a new state; nothing is mutated.
- **One action interface for humans and AI.** `legalActions(state)` lists every legal move, fully resolved.
- **Seeded randomness.** The RNG state lives in the game state, so a seed plus an action list replays a game exactly.
- **Undo.** `Game` keeps a history and allows take-backs until hidden information is revealed.
- **Hidden information.** `viewFor(state, playerId)` hides other hands, deck orders and the tile stack.
- **Online play is a record, not a server** (`src/net`). One page hosts: it keeps the seed, the seats and the list of every action taken. Every other page rebuilds the same game from that list, which the deterministic engine makes exact. See "Playing online" below.
- **Content as data.** Cards, Units, Skills, enemies and tiles are data files (`content.ts`, `playable.ts`, `enemies.ts`, `tiles.ts`), separate from the rules.

## What is in the game

- **Core:** setup for 1-4 heroes chosen from all seven (Arythea, Tovak, Goldyx, Norowas, plus Wolfhawk, Krang and Braevalar from the expansions), deed decks with each hero's own starting cards, mana source and crystals, day and night, all twelve tactics, rounds and turn order, undo, per-player hidden-information views
- **Map:** the base-game tiles on a wedge map, movement with terrain costs and card effects that change them, exploring
- **Combat:** ranged and siege, block, damage assignment and attack phases; enemy abilities and resistances; Wounds, knock-out, resting
- **Sites:** rampaging enemies, keeps, mage towers, monster dens, spawning grounds, dungeons, tombs, ancient ruins, monasteries, villages, magical glades, crystal mines and cities
- **Growth:** Fame and levels, Units (offer, recruiting, abilities, damage, healing), and every card and Skill there is: all 70 Skills of the seven heroes, the interactive ones included, and all 28 Advanced Actions, 20 Spells and 16 Artifacts, with their offers and end-of-turn rewards
- **Skills that reach other players** lie in the centre of the table until their owner's next turn and show on the owner's panel while they do: Mana Exploit, Prayer of Weather, Source Freeze, Mana Suppression, Nature's Vengeance, and Healing Ritual's Wound for the nearest hero
- **Spells that reach other players** (Mana Meltdown, Mana Claim, Mind Read, Energy Flow, and their night sides Mana Radiance, Mana Curse, Mind Steal, Energy Steal) are dealt when two or more heroes play. A die held by Mana Claim and a Mana Curse show on their owner's panel until the Round ends. Mind Read stops the turn while each hero with a choice picks the card to give up, at their own screen, then goes on
- **Banners** are carried by Units (a flag on the Unit says so), tokens kept by Puppet Master and the marker of Master of Chaos are shown beside the hero's Skills, and flights (Flight, Wings of Wind, Underground Travel) and Space Bending are taken on the map like any other move
- **Rules versions** (`RULES` in `types.ts`): a game is played to its end with the cards and Skills it was set up with, as they were then. Rules 1 is the game before every card and Skill was in; rules 2 has them all, some with their main effect only; rules 3 has every card, Unit and Skill whole; rules 4, for every new game, adds the four Spells that reach other heroes and brings the other Spells in line with their cards (Trance may pick Wounds, Wings of Night is paid for as the fight goes, and what a red or blue card does besides attacking is lost on an enemy with Fire or Ice Resistance); rules 5, for every new game, makes Druidic Paths' basic effect wait for a space it makes cheaper and lets Mana Draw turn a die black. Older games, kept in the browser or replayed from an online record, run exactly as they did (`cardOf`, `skillEffectOf` and `unitAbilitiesOf` in `state.ts` hand them the effects of their day)
- **Ending:** final turns once every city has fallen (or the last Round ends), standard achievement scoring plus city points
- **AI hero** (`src/ai`): plans each turn by playing it out many times on a copy of the game in which everything it cannot see has been reshuffled
- **UI** (`src/ui`): map, hand, combat and offers, with a hand-off cover between human players
- **Online play** (`src/net`): host a game from the setup screen, others join from theirs; any mix of people at the host's screen, people elsewhere and AI heroes; watching; take-backs; coming back after closing the page
- **Artwork:** the Midjourney set, made for this game (see `CREDITS.md`): pictures for every hero, Unit, enemy and card, and painted ground, buildings and trees on a map of flat-topped spaces. `scripts/art/build_art.py` crops and embeds them as `src/ui/artdata.ts`; `painted.ts` shows them. (An earlier set painted from The Battle for Wesnoth's artwork was retired on 2026-12-02; a player who had chosen it now sees the Midjourney set.) The interface around them is styled as a storybook: wood, parchment and gold
- **Visuals are a choice** (`theme.ts`): a menu in the top bar switches the look at any moment, mid-turn included, without touching the game. Each theme names a set of pictures, a map layout and a stylesheet. Today there are two: *Hand-drawn (original)*, the vector look with pointy-topped spaces and the darker interface, which is what a new player sees, and *Midjourney*. The choice is remembered
- **Text size** (`textsize.ts`): a menu beside the visuals sets the text to 90%, 100%, 115%, 130% or 150%, remembered in the browser. Everything outside the map grows with it, boxes and buttons included, and so do the labels on the map; the map's pictures do not. The side column widens with it; where the screen is too short, cards in hand give back some of their growth, never below their usual size
- **Your own art:** every folder under `art/` that holds pictures becomes one more theme (see `art/README.md`). File names say what each picture is, for example `hero-Arythea.png`, `card-rage.png`, `terrain-plains.png`; anything missing is drawn by the game as before. `docs/art-prompts.md` has a prompt and a file name for all 163 pictures, for use with an image generator
- **Drawn fallback** (`figures.ts`, `cardart.ts`): the earlier hand-coded vector figures and card pictures remain and are used for anything without a painting
- **Help on hover, in layers** (`tooltip.ts`, `glossary.ts`), in the manner of Age of Wonders 4: point at any map space, token, hero, card, Unit, Skill, die or number to see what it is, and only that. The game's terms in a tip are highlighted, and a definition appears only when its term is pointed at (or clicked): it opens in a tip of its own, while the word it explains stays lit. While the map is on screen every tip is shown in the bottom right corner of the map panel, wherever the thing pointed at is; another corner is used only when the thing itself lies under that one. A definition followed from a tip stacks above the tip it came from, and starts a new column beside it when the stack reaches the top of the map; tips already up never move. Without the map (the first screen, the encyclopedia) a tip sits beside its thing. A card in hand lifts a little when pointed at, with no larger copy; each of its halves explains in full what it does and costs. A card in a pile being looked through is magnified only while it is pointed at, and the big card goes the moment the pointer leaves it. Other tips stay up until a click lands somewhere else, or Esc. A tip lets the pointer pass through to the map until the pointer rests on it for a quarter of a second; from then on it is held (its border lights up) and nothing the pointer passes over takes it away. While the pointer is heading for a tip, what it crosses on the way is shown only if it rests there, so sweeping over the map stays quick. Terms on buttons are marked with a dotted underline and explained the same way. Words with two meanings are read by their context (an enemy token is not a mana token, a Unit's level is not the hero's Level, "keep this hand" is not a keep), and `test/glossary.test.ts` holds them to it. On a phone, a tap shows a tip, a tap on a term in it opens the next, and a tap elsewhere puts them away
- **End-of-turn choices from the things themselves, in a pop-up:** a level-up shows each Skill on offer as a card with its full text, how often it works, where it comes from and whether the rules engine plays it yet; after picking one, the Advanced Actions on offer are shown as cards. A reward Spell, Advanced Action, Artifact or Unit is picked the same way. The choice opens in a large pop-up over the game, by itself when it is due; Hide (or Esc) puts it away to look at the map or hand, the turn waits, and a button in the bottom right corner brings it back. Every such choice can be undone until the turn is ended
- **Resizable layout** (`resize.ts`): drag the border above the hand to make the hand panel and its cards larger (never smaller than usual, at most half the screen, the map keeps 300 px), and the border beside the side column to widen or narrow it (340 to 760 px). Remembered in the browser; double-click a border to reset; arrow keys move a focused border. Not on narrow screens, where the panels stack
- **Heroes panel:** the heroes in this Round's turn order, each marked 1st, 2nd and so on (while tactics are chosen: those who have chosen by their tactics, then those still to choose), with Hand, Draw and Discard counts for every hero; the hero on screen opens their piles from them
- **Card wording:** every effect says what it does; terrain effects name the terrains and their costs. A card in hand uses a short form ("all terrain −1 Move (min 2)"); the card pointed at gives the full sentence. `test/wording.test.ts` fails if vague shorthand such as "cheaper terrain" comes back
- **Hero colours:** in the Midjourney set each hero owns a colour in every game (Arythea red, Tovak blue, Goldyx green, Norowas white, Wolfhawk gold, Krang purple, Braevalar orange), on the portrait ring, map figure, Shields, names in the panel and log, the score table and online seats; the other sets colour by seat
- **What you can do now, at the foot of the right-hand column:** the box with the turn's actions (End turn, Unit abilities, Undo) stays in view at the bottom, with the fight above it during combat; the log is at the top and the rest scrolls between them. On a narrow screen the box comes straight after the hand
- **Cards are played by where you click them:** the upper half of a card in hand is its basic effect, the lower half its strong one. Pointing at the lower half shows each way to pay for it as a small button (a Source die, a mana token, one of your crystals) and how many crystals of that colour you hold. A click that settles everything plays the card at once; one that leaves a choice (which card to discard, Attack or Block) carries on with the steps, and only with that half's: nothing of the other half, of sideways or of resting. The Sideways tab in the card's corner drops a short menu on the card of what to turn it for (Move 1 or Influence 1; in a fight, where there is one use only, the tab plays it at once). Resting is not a way to play one card, so it is a button of its own in the turn box, which then asks which card to give up
- **A padlock on what cannot be undone:** every button, card half, payment and map move that cannot be taken back (it draws a card, rolls a die, turns something face up, starts a fight, ends the turn) carries a small padlock, found by trying the action on the rules
- **Who chooses a tactic first:** drawn by lot when the game is set up (from the seed, so every hero is first as often as any other), and by least Fame in later Rounds. The order is shown above the tactics while they are being chosen, and noted in the log
- **Fame and levels:** a hero's Fame is shown against what the next level takes ("5/8"); pointing at it gives how much more is needed, what the level brings, and the whole ladder
- **Panels fold away:** the log, the heroes and each of the offers fold at a click on their heading and stay that way between visits; folded, the heading keeps a line of what is inside. The actions, the map and the hand do not fold
- **Reload without losing the game:** a game played at this screen is kept in the browser as it goes. Reloading the page (there is a Reload button in the top bar), or the page moving to a newer version, opens straight back into it; Menu leaves for the first screen, where the game waits under Continue. An online game is found again from its host's record: after a reload the host resumes hosting and a guest rejoins by themselves. The kept game lives in that browser only, and the tutorial is not kept
- **A move that starts a fight says so on the map:** a space where arriving provokes a rampaging enemy (the step goes from one space beside it to another) or assaults a defended place is drawn in pulsing red with a FIGHT label and crossed swords, never in the gold of an ordinary step. A red arrow runs from the space to each enemy it would provoke, and that enemy is ringed, so who would be fought is pointed at and not only named. Pointing at the space names the enemy and says why, and makes its own arrow, the ring and the enemy stand out; the space panel carries the same warning and its button reads "Move here and fight". Face-down defenders are counted, never named (`src/ui/reach.ts`)
- **Your piles of cards:** three buttons beside the hand, Draw, Discard and Deck, each with its count, lay that pile open over the map. The draw pile is shown sorted, never in the order the cards will come; the whole deck is grouped by where each card is (in hand, still to draw, played this turn, discarded). Point at a card for its full text; the same button, the cross or Esc puts the view away
- **Choices a decision at a time:** a card with many ways to play it (Improvisation, Concentration, Mana Draw, Crystallize, Will Focus…) no longer lists every combination. Every button answers one question and never two: how to play it, what to pay with, what to discard, what for, each its own step however few the answers, with the way so far shown and a back button. An answer that leaves nothing more to decide plays at once and says what it brings; where every answer brings the same thing ("→ Move 4") that is said once after them. The same goes for Unit abilities, Skills, level-ups and purchases. Where an action picks several things at once (cards to swap for Rethink or Meditation, dice for Mana Search, enemies to attack or challenge together) they are ticked, and one button does it (`src/ui/choices.ts`). The steps are held to a few rules, checked for every card of the game in every kind of turn: no two choices read the same, no button repeats a step already taken, and the back button appears only where there is a decision to go back to. So a Source die is named by the colour it shows (a gold die standing in for blue is "gold Source die as blue", not a second "blue"); several mana tokens are picked one by one, any colour at each pick; setting a die asks which die and then what to; where the mana paid decides the effect (Pure Magic, Mana Bolt, Crystallize) the effect is chosen first and the payment after; a Unit or Skill is asked what it should do before how that is paid for (Catapults: Siege Attack 3, Siege Fire Attack 5 or Siege Ice Attack 5, then the mana); ways of paying shown side by side always pay for the same thing; and two actions made of the same steps with the same outcome are offered once
- **How far you can walk:** with Move in hand, every space it reaches is marked with what the whole walk costs: the next spaces glow, the ones further off are dashed. Click a far one and the hero walks there step by step (`src/ui/reach.ts` works it out by trying the moves on the rules themselves)
- **The shape of the land:** dashed outlines show every place a map tile may still be laid, and a red line marks the coast on either side of the wedge, past which none ever can be
- **What is on a space:** click a map space (or anything standing on it) and a panel lists everything there, one line each: the site, the terrain, tokens, enemies and heroes, so nothing is hidden behind a piece. Each line explains itself when pointed at, and so does each highlighted word in the rules written under it. Where a click means "move here", the right mouse button opens the panel instead, and the panel has the Move button
- **Map view:** wheel or buttons to zoom, drag to pan; a large map follows the hero whose turn it is
- **Motion** (`animate.ts`): every action is animated. The screen is rebuilt after each action; the module compares it with the one before, so heroes walk with a stride (the drawn figures swing their legs and beat their wings) and raise dust, lunge at an enemy and swing what they hold when they attack, or loose a bolt in the ranged phase; enemies lunge back, glancing off a shield when blocked; tiles and tokens arrive, defeated enemies burst, played cards fly out of the hand, changed numbers jump and show the difference, and ribbons mark combat, turns and rounds. A button in the top bar turns it off, and it respects the system's reduced-motion setting
- **Cards on the move** (`cardmotion.ts`): the two states say how many of each card went where (draw pile, hand, table, discard pile, or out of the game), and the hand on screen says which one. New cards are dealt face down off the Draw pile and turn face up in their place; at the end of a turn the cards played are fanned on the table and swept onto the Discard pile; a card discarded or rested away flies there from the hand, and the rest of the hand closes up. A Wound flies from the hero into the hand as the blow lands and shakes there; one healed away rises in a green glow, and a card thrown away burns. At the end of a Round the hand and the discard pile are gathered into the Draw pile, which is riffled before the new hand is dealt. A card won leaves its offer, is held up in a golden light and goes to the Draw pile. Undo sends a card back from the table to its place. A hero whose hand is not on screen deals and discards small card backs at their portrait
- **More motion:** mana paid flies as a glowing drop from the Source die, token or crystal to the card, Unit or Skill it pays for; a recruited Unit travels from the offer to its hero, and the offers close up and deal a new card in from the side; a Unit hit shudders red, one healed glows green, one used tips over and one readied lifts; a Skill used turns over; every Source die is rolled at the start of a Round; a chosen tactic stamps into place; the hero whose turn begins gives a hop; a pile of cards opened is dealt out card by card and a space's panel slides in; and the end of the game drops the winner in, brings the scores in row by row, and lets off sparks
- **Replay:** each hero's panel has a Replay button that plays their last finished turn again, step by step with the same motion, with pause, single-step, speed and restart. It shows the cards they played but never a hand, and it does not touch the game in progress
- **Encyclopedia** (`encyclopedia.ts`, `entries.ts`): every monster, site, Unit, Advanced Action, Spell, Artifact, Skill, Basic Action, tactic and terrain, 234 entries, opened from the first screen, the top bar, the 📖 beside each line of a map space's panel, or the E key. One search box looks through names and rules text across everything at once, with counts per section; inside a section, filters (an enemy's token colour, abilities, attack and resistances; a Unit's level, where it is recruited and what it gives; a card's colour and use) and a sort. Each entry has its own page: the card or token, its rules with every term explained, how to beat an enemy, where it is met, who recruits a Unit, how to get a card, and links between them all (an enemy to its sites, a site to its defenders and Units) with a way back. Everything listed is in the game; a card or Skill that is ever data only would be marked so. It sits over the game in a layer of its own and changes nothing in it
- **How to win** (`guide.ts`): the ★ Score button in the top bar (★ How to win on the first screen) opens a guide over the page. It states the goal and when the game ends, shows the score so far for every hero as the rules would count it if the game ended now, with how long is left and how far each hero is from the next Level, then lists what every part of the score counts and how to get more of it, the habits that win games, and the Levels. It changes nothing in the game. A test keeps its list of score parts in step with the engine's
- **Tutorial** (`tutorial.ts`): "Play the tutorial" on the start screen is a guided playthrough of two short turns on a prepared position: moving, mana, a village, recruiting a Unit and a whole combat. It opens on how the game is won, the fight brings the second Level (a Skill and an Advanced Action, freely chosen), and it closes on what wins the game, pointing at the things themselves: the score, the clock, a keep, marauders, a mine, a glade and a monastery on the prepared map. The coach moves to another corner of the map when it would cover a place it is pointing at. A coach panel explains each step and lights up what to click; while a step asks for an action, that action is the only one offered

## Playing online

Where the game is hosted as a Claude artifact, people who can open the page can play each other. On the
setup screen the host sets one or more heroes to **Online player** and starts; the game then appears under
**Play online** for everyone else, who take the open seats (or watch). Seats nobody takes go to the AI.
During the game the host can hand any seat to the AI, to their own screen, or reopen it.

How it works:

- **The host's page is the game.** It checks every action a guest sends against the rules (is it this
  player's hero, is it a legal action now) before adding it to the record, and it runs the AI heroes. While
  the host's page is closed the others wait; the host comes back to the game from the setup screen
  ("Resume hosting"), and it is rebuilt from the saved record. Browsers slow a page in a background tab, so
  the host should keep theirs in view.
- **What travels** (`protocol.ts`, `session.ts`). Each page keeps a small note about itself that the others
  see (the platform's "presence"): a guest's holds the seat it wants and the actions it has taken that the
  host has not yet recorded; the host's holds the length of the record, a running checksum and its newest
  lines. A guest plays its own actions at once and squares up when the host confirms them. A page whose copy
  of the record differs from the host's anywhere drops it and takes the host's again.
- **What is kept** (`platform.ts`). The host saves the game's description and the record, in parts of 100
  lines, to the artifact's shared store. Late arrivals and returning players read it there; a page that
  cannot reads it from the host directly, a slice at a time.
- **Who can do what.** Hosting needs permission to write the artifact's shared data: the owner, or people the
  owner has given edit (or, inside an organization, contributor) rights. Invited guests cannot write shared
  data at all, which is why their moves travel through their presence note instead.
- **Trust.** This is for friends. Every page holds the whole game, hidden hands included; the screen simply
  does not show them. A guest the platform does not vouch for is known by a key their own browser made up,
  which a determined guest could copy.

`test/fakeclaude.ts` is a stand-in for the platform's store and room, as strict about sizes and permissions
as the real ones; `test/net.test.ts` plays whole games across it, including late arrivals, a lossy room, a
host who leaves and returns, and guests who send what they should not.

Reference material: `docs/site-rules.md`, and the card text summaries in `library.ts` and `skills.ts`. `test/rules2.test.ts` and `test/rules3.test.ts` have a test for each Skill and card that came with those rules, play whole games at random with all of them in hand, and replay games recorded under rules 1 and 2 move for move.

## Known gaps and simplifications

Not in the game yet:

- Hero-versus-hero combat. A space another hero occupies cannot be entered, except the portal and conquered cities.
- Advanced Actions sold at monasteries; adding an elite Unit to the offer at the White city.
- Cooperative city assaults, the rest of the expansions (only their three heroes are in), and scenarios other than Full Conquest.

Simplified:

- No card, Unit or Skill is partly in any more: the encyclopedia marks none. Where the rules engine takes a shortcut with one, it is listed here. Steady Tempo's return to the deck is chosen when the card is played. Agility's Move and Diplomacy's Influence are spent on a fight all at once. Forked Lightning's Attack 1 on each enemy is taken off that enemy's Armor. Rebirth readies as many Units as its levels allow. Golden Grail's cards are drawn as each Wound is healed. Hawk Eyes sees garrisons two spaces away as the hero moves.
- Skills: Invocation's mana need not be spent at once. Polarization turns one mana into a token of the other colour, to spend as any token. Nature's Vengeance makes rivals' enemies harder to block, not harder-hitting. Dueling's Attack 1 joins the hero's other attack points, and its Fame needs a fight in which no Unit was used or hit. Puppet Master keeps a token once the fight is over. Master of Chaos, left unused, may be turned a free step at the start of its owner's next turn. A crystal owed by Source Freeze or Mana Suppression is lost if the Round ends first.
- Cards: Magic Talent casts the Spell from the offer at once, as part of playing the card, and Maximal Effect cannot repeat that. Where Maximal Effect repeats a card with a great many ways to play it, only the first few dozen are followed up. Wings of Night takes Move left from before the fight as well as Move cards played in it. A Unit borrowed by Call to Arms gets no bonuses. A Banner's strong effect can only be used from hand. Sword of Justice is played in the Attack phase. Underground Attack cannot target another hero. Mana Meltdown always keeps a crystal when one was lost. Mind Read takes the card from a hero who holds only one of the colour without asking, and a hand with none is not shown to the table. Mana Curse counts mana by its own colour: gold mana used as the cursed colour is safe. Energy Steal, which heals, cannot be cast in a fight. The four Spells that reach other heroes are left out when a hero plays alone, as the board game leaves them out of games without rivals.
- Cumbersome (given by Nature's Vengeance): Move from card effects, or a card played sideways, can be gathered in the Block phase and spent on the enemy, all of it at once.
- Druidic Paths' basic effect goes on the first space entered that costs more than 2, rather than a space the player names: the saving is 1 Move wherever it is used, so this is never worse. Mana Draw offers black only where black mana can be used (at night, in a dungeon or tomb, or with a Skill that allows it).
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
- Krang's flipped Skills (Battle Frenzy, Shamanic Ritual, Arcane Disguise) also turn face up at the start of each Round, as his rules say; turned back in the same turn, one cannot be used again until the next.
- Motivation skills can only be used on your own turn. The Right Moment is blocked once the end of the Round is announced.

From recollection or small images, to be checked against the physical game:

- The colour of each Advanced Action and Spell, and which Unit abilities cost mana.
- The reward on each ancient ruins token.
- The Full Conquest city level (4).
- Banner of Fear's strong effect (up to three enemies do not attack) and Magic Talent's basic effect (the Spell must match the colour of the card discarded): these follow the cards as remembered, where the wiki summary said otherwise. (Wings of Night follows the card as reprinted with The Lost Legion.)
- The order of colours on Master of Chaos (blue, green, black, white, red, gold), Puppet Master's Cold Fire Block from a token with both resistances, and Mana Exploit counting gold and black mana by their own colour.
- Ruthless Coercion's numbers (basic: Influence 2, one Unit 2 cheaper for Reputation -1; strong: Influence 6, Reputation -1, ready level I-II Units for 2 Influence per level). The other five expansion hero cards come from web sources rather than the cards themselves.

## Next

1. Hero-versus-hero combat
2. Motivation on other players' turns, and the other shortcuts listed under Simplified
3. A stronger and faster AI: it explores the whole map, fights and levels up, but ends a six-round game on roughly 10-30 Fame and has not yet taken a city. Its strength grows with the number of playouts, so speeding up `legalActions` is the first lever
4. Individual illustrations per card and per enemy (each enemy currently shares its group's token), and a friendlier screen
