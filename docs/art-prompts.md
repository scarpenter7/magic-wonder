# Art prompts

Your own pictures become a new set of visuals in the game, selectable from the Visuals menu beside the built-in looks.
Make a folder under `art/` (for example `art/midjourney/`; its name is what the menu shows), save each picture there under
the file name given here, and run `python3 scripts/art/build_art.py` then `npm run build`.
Pictures you have not made yet are drawn by the game as before, so you can go a few at a time.

**Keeping one style.** Every prompt ends with the same style line. For a tighter match, make one picture you love first and
pass it as a style reference on all the others (in Midjourney, `--sref` followed by its link).

**Copying.** Every prompt below is written out in full, style line and aspect ratio included, in its own box: on GitHub each box
has a copy button in its corner. `docs/art-prompts.html` is the same list as a page with a Copy button beside every prompt,
a place to add your style reference to all of them at once, and a mark on the ones you have already copied.

**Fewer pastes.** Each section starts with batch prompts in curly braces. On Midjourney plans with permutation prompts, one paste
starts a job for every option in the braces, in the order of the single prompts under it (Fast mode only; the Standard plan
allows ten options a paste, which is how they are grouped here, and the Basic plan four). Without that feature, paste the
single prompts one at a time.

**Fire.** Midjourney likes to light fantasy scenes with flames. Every prompt ends with `--no fire, flames, embers, torches`
except the ones whose subject is fire (Fireball, the Fire Mages, the Fire Dragon and the like).

**Stray lettering or frames.** If a picture comes back with writing, a border or a card frame on it, add
`--no text, letters, frame, border` to the end of that prompt and run it again.

Style line: `hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style`

## What is in this list

Every component of the game, in five parts. Each changes what you see as soon as its pictures are in the folder and the build has run.

| Part | Section | Pictures | Shape | File names |
| --- | --- | --- | --- | --- |
| Part 1 | Heroes | 7 | 1:1 | `hero-NAME` |
| Part 1 | Enemies: marauding orcs | 6 | 1:1 | `enemy-NAME` |
| Part 1 | Enemies: keep garrison | 4 | 1:1 | `enemy-NAME` |
| Part 1 | Enemies: mage tower | 6 | 1:1 | `enemy-NAME` |
| Part 1 | Enemies: dungeon monsters | 5 | 1:1 | `enemy-NAME` |
| Part 1 | Enemies: city garrison | 4 | 1:1 | `enemy-NAME` |
| Part 1 | Enemies: Draconum | 4 | 1:1 | `enemy-NAME` |
| Part 1 | Units: village folk | 3 | 16:9 | `unit-NAME` |
| Part 1 | Units: regular troops | 8 | 16:9 | `unit-NAME` |
| Part 1 | Units: elite troops | 7 | 16:9 | `unit-NAME` |
| Part 1 | Units: Altem champions | 2 | 16:9 | `unit-NAME` |
| Part 1 | Basic Action cards | 13 | 16:9 | `card-NAME` |
| Part 1 | Hero cards | 10 | 16:9 | `card-NAME` |
| Part 1 | Advanced Action cards | 28 | 16:9 | `card-NAME` |
| Part 1 | Spell cards | 20 | 16:9 | `card-NAME` |
| Part 1 | Artifact cards | 16 | 16:9 | `card-NAME` |
| Part 2 | Terrain | 8 | 1:1 | `terrain-NAME` |
| Part 2 | Terrain features | 10 | 1:1 | `prop-NAME` |
| Part 2 | Sites | 17 | 1:1 | `site-NAME` |
| Part 3 | Tactic cards | 12 | 16:9 | `tactic-NAME` |
| Part 3 | Mana | 6 | 1:1 | `mana-NAME` |
| Part 3 | Day and Night | 2 | 1:1 | `time-NAME` |
| Part 3 | Enemy token backs | 6 | 1:1 | `token-NAME` |
| Part 3 | Ruins tokens | 6 | 1:1 | `ruin-NAME` |
| Part 3 | Hero shields | 7 | 1:1 | `shield-NAME` |
| Part 3 | Card backs | 8 | 5:7 | `back-NAME` |
| Part 3 | Unexplored land and sea | 3 | 1:1 | `tile-NAME` |
| Part 3 | Site scenes | 15 | 16:9 | `scene-NAME` |
| Part 3 | Screens | 5 | 16:9 | `screen-NAME` |
| Part 3 | Victory screens | 7 | 16:9 | `screen-NAME` |
| Part 4 | Skills, ten for each of the seven heroes | 70 | 1:1 | `skill-HERO-NAME` |
| Part 5 | Symbols | 20 | 1:1 | `icon-NAME` |
| Part 5 | Piles of cards | 5 | 1:1 | `icon-NAME` |

143 in part 1, 35 in part 2, 77 in part 3, 70 in part 4, 25 in part 5: 350 pictures in all.

**Left as the game draws them, on purpose:** the numbers on tokens and cards and the effects that play when something
happens. The card frames are painted materials (wood, bronze, gold, leather, steel, parchment) made locally, not prompts.

## Part 1: ready now

The game shows each of these as soon as its file is in your folder and the build has run.

### Heroes

Aspect ratio 1:1. Save as `hero-NAME.png` (JPG and WebP also work).

Batch prompts:

```
portrait of {a crimson-cloaked blade dancer woman with flame-red hair holding twin curved knives}, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

```
portrait of {a stern knight in blue steel plate armour with a greatsword and a tower shield, a noble green-scaled dragonfolk mage with golden wings and a glowing staff, a silver-haired elf lord in white and gold robes holding a staff of light, a weathered huntress in a grey wolf pelt hood with a spear and a hawk on her arm, a hulking orc shaman with tusks and bone charms holding a skull-topped staff, a broad bearded druid crowned with antlers in a moss-green cloak with a gnarled staff}, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`hero-Arythea.png`

```
portrait of a crimson-cloaked blade dancer woman with flame-red hair holding twin curved knives, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`hero-Tovak.png`

```
portrait of a stern knight in blue steel plate armour with a greatsword and a tower shield, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`hero-Goldyx.png`

```
portrait of a noble green-scaled dragonfolk mage with golden wings and a glowing staff, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`hero-Norowas.png`

```
portrait of a silver-haired elf lord in white and gold robes holding a staff of light, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`hero-Wolfhawk.png`

```
portrait of a weathered huntress in a grey wolf pelt hood with a spear and a hawk on her arm, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`hero-Krang.png`

```
portrait of a hulking orc shaman with tusks and bone charms holding a skull-topped staff, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`hero-Braevalar.png`

```
portrait of a broad bearded druid crowned with antlers in a moss-green cloak with a gnarled staff, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Enemies: marauding orcs

Aspect ratio 1:1. Save as `enemy-NAME.png` (JPG and WebP also work).

Green tokens, the bottom rung (Fame 2 to 4): the first enemies a hero meets, and the easiest to beat. They should look like rabble, not champions.

Batch prompt:

```
portrait of {a scrawny orc scavenger in rags holding up a chipped dagger in plain view, a small grimy goblin tunneller with a worn pick raised over one shoulder and a dim lantern, a frail hunched swamp hag in tattered shawls brandishing a crooked stick, a wiry orc scout on a lean mangy wolf holding a short spear upright, a stocky orc bruiser in dented scrap-iron plates with a heavy cleaver raised in plain view, a gaunt orc hedge-shaman in a cracked skull mask raising a bone wand that trails a wisp of purple smoke}, shabby and underfed, crude patched gear, hunched posture, wary uncertain look, muted earthy colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

Single prompts:

`enemy-prowlers.png`

```
portrait of a scrawny orc scavenger in rags holding up a chipped dagger in plain view, shabby and underfed, crude patched gear, hunched posture, wary uncertain look, muted earthy colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

`enemy-diggers.png`

```
portrait of a small grimy goblin tunneller with a worn pick raised over one shoulder and a dim lantern, shabby and underfed, crude patched gear, hunched posture, wary uncertain look, muted earthy colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

`enemy-cursed-hags.png`

```
portrait of a frail hunched swamp hag in tattered shawls brandishing a crooked stick, shabby and underfed, crude patched gear, hunched posture, wary uncertain look, muted earthy colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

`enemy-wolf-riders.png`

```
portrait of a wiry orc scout on a lean mangy wolf holding a short spear upright, shabby and underfed, crude patched gear, hunched posture, wary uncertain look, muted earthy colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

`enemy-ironclads.png`

```
portrait of a stocky orc bruiser in dented scrap-iron plates with a heavy cleaver raised in plain view, shabby and underfed, crude patched gear, hunched posture, wary uncertain look, muted earthy colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

`enemy-orc-summoners.png`

```
portrait of a gaunt orc hedge-shaman in a cracked skull mask raising a bone wand that trails a wisp of purple smoke, shabby and underfed, crude patched gear, hunched posture, wary uncertain look, muted earthy colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

### Enemies: keep garrison

Aspect ratio 1:1. Save as `enemy-NAME.png` (JPG and WebP also work).

Grey tokens, the second rung (Fame 3 to 4): competent everyday soldiers, a step above the orcs and nothing special.

Batch prompt:

```
portrait of {a keep guard in a padded jack levelling a crossbow in plain view, a stout guard in a plain steel cap and mail holding a halberd upright with its blade beside his head, a seasoned swordsman in mail with a drawn sword held up and a scarred shield, a squat weathered stone golem with faint amber runes and heavy stone fists raised}, ordinary and workmanlike, plain well-worn gear, steady watchful look, muted steel and stone colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

Single prompts:

`enemy-crossbowmen.png`

```
portrait of a keep guard in a padded jack levelling a crossbow in plain view, ordinary and workmanlike, plain well-worn gear, steady watchful look, muted steel and stone colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

`enemy-guardsmen.png`

```
portrait of a stout guard in a plain steel cap and mail holding a halberd upright with its blade beside his head, ordinary and workmanlike, plain well-worn gear, steady watchful look, muted steel and stone colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

`enemy-swordsmen.png`

```
portrait of a seasoned swordsman in mail with a drawn sword held up and a scarred shield, ordinary and workmanlike, plain well-worn gear, steady watchful look, muted steel and stone colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

`enemy-golems.png`

```
portrait of a squat weathered stone golem with faint amber runes and heavy stone fists raised, ordinary and workmanlike, plain well-worn gear, steady watchful look, muted steel and stone colours, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no glowing eyes, magic aura, ornate armour, fire, flames, embers, torches
```

### Enemies: mage tower

Aspect ratio 1:1. Save as `enemy-NAME.png` (JPG and WebP also work).

Violet tokens, the middle rung (Fame 4 to 5): trained and clearly dangerous, with real magic but held in check.

Batch prompts:

```
portrait of {a lean hooded battle monk holding a quarterstaff across his chest, a sly illusionist in violet robes with two faint mirror images and a slender wand raised, a white-bearded mage raising a staff with shards of ice circling its tip, a golem of jagged blue ice with spiked fists raised}, skilled and dangerous, power held in check, cold confident presence, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

```
portrait of {a red-robed mage raising a staff with flame coiling around its tip, a golem of cracked black rock with molten veins and burning fists raised}, skilled and dangerous, power held in check, cold confident presence, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

Single prompts:

`enemy-monks.png`

```
portrait of a lean hooded battle monk holding a quarterstaff across his chest, skilled and dangerous, power held in check, cold confident presence, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-illusionists.png`

```
portrait of a sly illusionist in violet robes with two faint mirror images and a slender wand raised, skilled and dangerous, power held in check, cold confident presence, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-ice-mages.png`

```
portrait of a white-bearded mage raising a staff with shards of ice circling its tip, skilled and dangerous, power held in check, cold confident presence, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-ice-golems.png`

```
portrait of a golem of jagged blue ice with spiked fists raised, skilled and dangerous, power held in check, cold confident presence, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-fire-mages.png`

```
portrait of a red-robed mage raising a staff with flame coiling around its tip, skilled and dangerous, power held in check, cold confident presence, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`enemy-fire-golems.png`

```
portrait of a golem of cracked black rock with molten veins and burning fists raised, skilled and dangerous, power held in check, cold confident presence, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

### Enemies: dungeon monsters

Aspect ratio 1:1. Save as `enemy-NAME.png` (JPG and WebP also work).

Brown tokens, the middle rung beside the mage tower (Fame 4 to 5): frightening single monsters.

Batch prompt:

```
portrait of {a heavy-set minotaur holding a notched great axe up in plain view, a crouching winged stone gargoyle with dimly glowing eyes and stone claws raised, a serpent-haired gorgon drawing a bow with the arrow in plain view, a giant pale worm with a ring of teeth bursting from the earth, a snarling werewolf under moonlight with claws bared and raised}, a fearsome lone monster, powerful build, feral snarl, half in shadow, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`enemy-minotaur.png`

```
portrait of a heavy-set minotaur holding a notched great axe up in plain view, a fearsome lone monster, powerful build, feral snarl, half in shadow, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-gargoyle.png`

```
portrait of a crouching winged stone gargoyle with dimly glowing eyes and stone claws raised, a fearsome lone monster, powerful build, feral snarl, half in shadow, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-medusa.png`

```
portrait of a serpent-haired gorgon drawing a bow with the arrow in plain view, a fearsome lone monster, powerful build, feral snarl, half in shadow, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-crypt-worm.png`

```
portrait of a giant pale worm with a ring of teeth bursting from the earth, a fearsome lone monster, powerful build, feral snarl, half in shadow, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-werewolf.png`

```
portrait of a snarling werewolf under moonlight with claws bared and raised, a fearsome lone monster, powerful build, feral snarl, half in shadow, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Enemies: city garrison

Aspect ratio 1:1. Save as `enemy-NAME.png` (JPG and WebP also work).

White tokens, the fourth rung (Fame 7 to 8): the finest troops in the land, far beyond anything in a keep.

Batch prompts:

```
portrait of {an elite soldier in frost-covered plate holding a great ice lance upright in plain view wreathed in freezing mist, a towering royal guardian in white and gold plate holding a huge greatsword upright before him}, an elite imperial champion, towering and immaculate, ornate and gleaming, radiating power, fearless commanding gaze, brilliant rim light, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

```
portrait of {an elite soldier in engraved bronze plate shouldering a massive fire cannon in plain view glowing at the muzzle, an archmage in white and gold robes raising a staff that crackles with violet fire and frost at once}, an elite imperial champion, towering and immaculate, ornate and gleaming, radiating power, fearless commanding gaze, brilliant rim light, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

Single prompts:

`enemy-freezers.png`

```
portrait of an elite soldier in frost-covered plate holding a great ice lance upright in plain view wreathed in freezing mist, an elite imperial champion, towering and immaculate, ornate and gleaming, radiating power, fearless commanding gaze, brilliant rim light, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-gunners.png`

```
portrait of an elite soldier in engraved bronze plate shouldering a massive fire cannon in plain view glowing at the muzzle, an elite imperial champion, towering and immaculate, ornate and gleaming, radiating power, fearless commanding gaze, brilliant rim light, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`enemy-altem-guardsmen.png`

```
portrait of a towering royal guardian in white and gold plate holding a huge greatsword upright before him, an elite imperial champion, towering and immaculate, ornate and gleaming, radiating power, fearless commanding gaze, brilliant rim light, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-altem-mages.png`

```
portrait of an archmage in white and gold robes raising a staff that crackles with violet fire and frost at once, an elite imperial champion, towering and immaculate, ornate and gleaming, radiating power, fearless commanding gaze, brilliant rim light, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

### Enemies: Draconum

Aspect ratio 1:1. Save as `enemy-NAME.png` (JPG and WebP also work).

Red tokens, the top rung (Fame 7 to 9): the deadliest things on the map. Nothing else should look this big.

Batch prompts:

```
portrait of {a huge moss-green swamp dragon rising from mire and dripping venom, an enormous pale blue ice dragon breathing a storm of frost}, a colossal ancient dragon, immense horned head and jaws filling the frame, overwhelming and terrifying, brilliant light, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

```
portrait of {an enormous red dragon breathing a torrent of fire, a majestic purple and gold elder dragon crowned with horns and wreathed in fire and frost}, a colossal ancient dragon, immense horned head and jaws filling the frame, overwhelming and terrifying, brilliant light, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

Single prompts:

`enemy-swamp-dragon.png`

```
portrait of a huge moss-green swamp dragon rising from mire and dripping venom, a colossal ancient dragon, immense horned head and jaws filling the frame, overwhelming and terrifying, brilliant light, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-fire-dragon.png`

```
portrait of an enormous red dragon breathing a torrent of fire, a colossal ancient dragon, immense horned head and jaws filling the frame, overwhelming and terrifying, brilliant light, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`enemy-ice-dragon.png`

```
portrait of an enormous pale blue ice dragon breathing a storm of frost, a colossal ancient dragon, immense horned head and jaws filling the frame, overwhelming and terrifying, brilliant light, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`enemy-high-dragon.png`

```
portrait of a majestic purple and gold elder dragon crowned with horns and wreathed in fire and frost, a colossal ancient dragon, immense horned head and jaws filling the frame, overwhelming and terrifying, brilliant light, head near the top of the frame, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

### Units: village folk

Aspect ratio 16:9. Save as `unit-NAME.png` (JPG and WebP also work).

Level I, the bottom rung (4, 3 and 5 Influence): whoever a village can spare. They should look brave rather than able.

Batch prompt:

```
{nervous village farmers gripping pitchforks and a wood axe, gentle village healers carrying herb baskets and small flasks, lean woodsmen in worn green cloaks with hunting bows in hand}, two or three figures, humble untrained common folk, patched homespun clothes, makeshift gear, earnest nervous faces, muted earthy colours, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no plate armour, glowing eyes, magic aura, fire, flames, embers, torches
```

Single prompts:

`unit-peasants.png`

```
nervous village farmers gripping pitchforks and a wood axe, two or three figures, humble untrained common folk, patched homespun clothes, makeshift gear, earnest nervous faces, muted earthy colours, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no plate armour, glowing eyes, magic aura, fire, flames, embers, torches
```

`unit-herbalists.png`

```
gentle village healers carrying herb baskets and small flasks, two or three figures, humble untrained common folk, patched homespun clothes, makeshift gear, earnest nervous faces, muted earthy colours, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no plate armour, glowing eyes, magic aura, fire, flames, embers, torches
```

`unit-foresters.png`

```
lean woodsmen in worn green cloaks with hunting bows in hand, two or three figures, humble untrained common folk, patched homespun clothes, makeshift gear, earnest nervous faces, muted earthy colours, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no plate armour, glowing eyes, magic aura, fire, flames, embers, torches
```

### Units: regular troops

Aspect ratio 16:9. Save as `unit-NAME.png` (JPG and WebP also work).

Level II, the second rung (5 to 7 Influence): trained soldiers and monks, solid and unremarkable.

Batch prompts:

```
{town crossbowmen in red-brown tabards aiming crossbows from a wall, town guardsmen with spears held upright and plain shields, town swordsmen in chain mail with swords drawn, squat stone guardian golems with heavy fists standing at a gate, illusionists in violet robes conjuring small drifting lights, warrior monks in pale blue robes holding staffs rimed with frost, fierce monks with heavy maces held ready}, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

```
{warrior monks in red capes with small flames around their raised fists}, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

Single prompts:

`unit-utem-crossbowmen.png`

```
town crossbowmen in red-brown tabards aiming crossbows from a wall, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-utem-guardsmen.png`

```
town guardsmen with spears held upright and plain shields, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-utem-swordsmen.png`

```
town swordsmen in chain mail with swords drawn, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-guardian-golems.png`

```
squat stone guardian golems with heavy fists standing at a gate, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-illusionists.png`

```
illusionists in violet robes conjuring small drifting lights, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-red-cape-monks.png`

```
warrior monks in red capes with small flames around their raised fists, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`unit-northern-monks.png`

```
warrior monks in pale blue robes holding staffs rimed with frost, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-savage-monks.png`

```
fierce monks with heavy maces held ready, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Units: elite troops

Aspect ratio 16:9. Save as `unit-NAME.png` (JPG and WebP also work).

Level III, the third rung (8 to 9 Influence): the first Elite Units, clearly a class above the regulars.

Batch prompts:

```
{towering fire golems of molten rock with blazing fists raised, battle mages in red hurling great fireballs from their staffs, bronze-armoured gunners levelling heavy fire cannons}, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{towering ice golems of blue crystal with jagged fists raised, battle mages in blue raising their staffs to throw up walls of ice, frost-armoured soldiers with great ice lances lowered to charge, a great wooden siege catapult loaded with a boulder and its crew}, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

Single prompts:

`unit-fire-golems.png`

```
towering fire golems of molten rock with blazing fists raised, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`unit-ice-golems.png`

```
towering ice golems of blue crystal with jagged fists raised, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-fire-mages.png`

```
battle mages in red hurling great fireballs from their staffs, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`unit-ice-mages.png`

```
battle mages in blue raising their staffs to throw up walls of ice, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-amotep-gunners.png`

```
bronze-armoured gunners levelling heavy fire cannons, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`unit-amotep-freezers.png`

```
frost-armoured soldiers with great ice lances lowered to charge, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-catapults.png`

```
a great wooden siege catapult loaded with a boulder and its crew, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Units: Altem champions

Aspect ratio 16:9. Save as `unit-NAME.png` (JPG and WebP also work).

Level IV, the top rung (12 and 11 Influence): found only in cities. Nothing a hero can recruit should look grander.

Batch prompt:

```
{archmages in white and gold robes raising their staffs to cast one vast spell together, royal guardians in white and gold plate with tower shields locked and greatswords raised}, two or three figures, the finest champions of the empire, towering and immaculate, ornate and gleaming, radiating power, brilliant light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

Single prompts:

`unit-altem-mages.png`

```
archmages in white and gold robes raising their staffs to cast one vast spell together, two or three figures, the finest champions of the empire, towering and immaculate, ornate and gleaming, radiating power, brilliant light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`unit-altem-guardians.png`

```
royal guardians in white and gold plate with tower shields locked and greatswords raised, two or three figures, the finest champions of the empire, towering and immaculate, ornate and gleaming, radiating power, brilliant light, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Basic Action cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

The bottom rung: the cards every hero starts with. Plain effort by ordinary means, with nothing spectacular in the picture.

Batch prompts:

```
{weary travellers trudging along a muddy country road, a weary courier in a worn tunic and boots running up a rough hillside track with a leather satchel, a cloaked scout on horseback cantering along a country path with a short bow in hand, an angry foot soldier in a padded jack swinging a plain sword, a foot soldier in a kettle helm bracing behind a battered wooden shield, a cloaked wanderer resting under an old oak with pack and walking staff beside him, a cloaked wanderer shaking hands with a village elder outside a thatched cottage, a mailed soldier slamming his fist on a table before uneasy villagers in a tavern, a weathered hand in a leather bracer holding a small rough crystal with a faint glow, a cloaked wanderer cupping a faint trickle of light from an old stone well}, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

```
{a young robed apprentice frowning in concentration over an open book in a stone study, a ragged rogue fighting with a chair leg and a pot lid in a tavern brawl, a bloodied linen bandage and a broken sword on a rough wooden table}, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

Single prompts:

`card-march.png`

```
weary travellers trudging along a muddy country road, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-stamina.png`

```
a weary courier in a worn tunic and boots running up a rough hillside track with a leather satchel, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-swiftness.png`

```
a cloaked scout on horseback cantering along a country path with a short bow in hand, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-rage.png`

```
an angry foot soldier in a padded jack swinging a plain sword, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-determination.png`

```
a foot soldier in a kettle helm bracing behind a battered wooden shield, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-tranquility.png`

```
a cloaked wanderer resting under an old oak with pack and walking staff beside him, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-promise.png`

```
a cloaked wanderer shaking hands with a village elder outside a thatched cottage, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-threaten.png`

```
a mailed soldier slamming his fist on a table before uneasy villagers in a tavern, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-crystallize.png`

```
a weathered hand in a leather bracer holding a small rough crystal with a faint glow, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-mana-draw.png`

```
a cloaked wanderer cupping a faint trickle of light from an old stone well, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-concentration.png`

```
a young robed apprentice frowning in concentration over an open book in a stone study, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-improvisation.png`

```
a ragged rogue fighting with a chair leg and a pot lid in a tavern brawl, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

`card-wound.png`

```
a bloodied linen bandage and a broken sword on a rough wooden table, medieval fantasy world, figures large in the foreground, weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour, fire, flames, embers, torches
```

### Hero cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

Half a step up: the one or two starting cards that belong to a single hero. A practised knack, still a starting card.

Batch prompt:

```
{a blade dancer switching between knives and a bow in one motion, a knight standing unmoved in a blizzard, a dragonfolk mage gathering a small glow of green energy between clawed hands, an elf lord bowing gracefully in a royal court, a huntress dodging an arrow and loosing her own, a huntress and her wolf running through the night, an orc shaman prying a small crystal from the earth, an orc shaman forcing soldiers to kneel, a druid resting a hand on roots and stone as moss creeps up his arm, a hidden forest path opening before a druid}, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

Single prompts:

`card-battle-versatility.png`

```
a blade dancer switching between knives and a bow in one motion, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-cold-toughness.png`

```
a knight standing unmoved in a blizzard, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-will-focus.png`

```
a dragonfolk mage gathering a small glow of green energy between clawed hands, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-noble-manners.png`

```
an elf lord bowing gracefully in a royal court, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-swift-reflexes.png`

```
a huntress dodging an arrow and loosing her own, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-tirelessness.png`

```
a huntress and her wolf running through the night, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-savage-harvesting.png`

```
an orc shaman prying a small crystal from the earth, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-ruthless-coercion.png`

```
an orc shaman forcing soldiers to kneel, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-one-with-the-land.png`

```
a druid resting a hand on roots and stone as moss creeps up his arm, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-druidic-paths.png`

```
a hidden forest path opening before a druid, medieval fantasy world, figures large in the foreground, a practised personal knack, grounded and unshowy, low natural light, atmospheric background, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Advanced Action cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

The third rung: cards a hero earns by levelling up. The prompts are kept lean: the subject carries the picture, and the Basic Actions are held down so these read as stronger.

Batch prompts:

```
{a bolt of fire streaking from a mage's hand, a commander charging into flames with soldiers rallying behind}, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{a berserker roaring in war paint, a knight in black armour looming over cowering foes, an altar with a chalice of red liquid, a spellbook crumbling into motes of light, a spear of ice flying through the air, a shield of ice blocking a blow, a bridge of ice forming across a lake, four streams of red blue green and white magic, a soldier marching to a drummer's beat, a mage juggling crystals of many colours}, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

```
{an arrow of white light, a duelist leaping between enemies, a bard playing a harp as wind lifts travellers, a storyteller on a village green at dusk with the ghosts of heroes above, envoys feasting together under banners, a storm cloud raining crystals, a scholar studying tomes in a library, a boulder wreathed in green magic smashing a wall, a cloaked wanderer on a forest path as green light mends his wounds, a cloaked ranger reading a parchment map at a mountain pass}, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

```
{wounds closing under green light, a healer rushing to a fallen soldier, archers hidden in undergrowth above a road, a mage pouring all his power into one blast, an apprentice levitating spell scrolls, a knight drilling a recruit with wooden swords in a castle courtyard}, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

Single prompts:

`card-fire-bolt.png`

```
a bolt of fire streaking from a mage's hand, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`card-blood-rage.png`

```
a berserker roaring in war paint, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-intimidate.png`

```
a knight in black armour looming over cowering foes, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-blood-ritual.png`

```
an altar with a chalice of red liquid, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-decompose.png`

```
a spellbook crumbling into motes of light, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-ice-bolt.png`

```
a spear of ice flying through the air, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-ice-shield.png`

```
a shield of ice blocking a blow, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-frost-bridge.png`

```
a bridge of ice forming across a lake, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-pure-magic.png`

```
four streams of red blue green and white magic, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-steady-tempo.png`

```
a soldier marching to a drummer's beat, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-crystal-mastery.png`

```
a mage juggling crystals of many colours, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-swift-bolt.png`

```
an arrow of white light, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-agility.png`

```
a duelist leaping between enemies, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-song-of-wind.png`

```
a bard playing a harp as wind lifts travellers, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-heroic-tale.png`

```
a storyteller on a village green at dusk with the ghosts of heroes above, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-diplomacy.png`

```
envoys feasting together under banners, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-mana-storm.png`

```
a storm cloud raining crystals, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-learning.png`

```
a scholar studying tomes in a library, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-crushing-bolt.png`

```
a boulder wreathed in green magic smashing a wall, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-refreshing-walk.png`

```
a cloaked wanderer on a forest path as green light mends his wounds, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-path-finding.png`

```
a cloaked ranger reading a parchment map at a mountain pass, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-regeneration.png`

```
wounds closing under green light, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-in-need.png`

```
a healer rushing to a fallen soldier, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-ambush.png`

```
archers hidden in undergrowth above a road, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-into-the-heat.png`

```
a commander charging into flames with soldiers rallying behind, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`card-maximal-effect.png`

```
a mage pouring all his power into one blast, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-magic-talent.png`

```
an apprentice levitating spell scrolls, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-training.png`

```
a knight drilling a recruit with wooden swords in a castle courtyard, medieval fantasy world, figures large in the foreground, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Spell cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

The top rung. The prompts are kept lean here too: the Spell itself is the spectacle, lit by its own magic.

Batch prompts:

```
{mana crystals cracking and melting into light, a spectral hand seizing a blue crystal from a stone well, a mage drawing thoughts like smoke from a rival's head, streams of green energy flowing from one band of warriors to another, a castle wall shattering under a spell, a blizzard summoned by a mage, a bolt of blue energy, a warrior frozen in a block of ice, a beam of light revealing an enemy's weakness, a whirlwind lifting a knight}, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

```
{the earth splitting under a fortress, a healing light over a wounded army, a mage stepping through a fold in space between two hills, a cloaked wanderer soaring over the land on wings of wind, a war banner summoning spectral soldiers to a hero, a hero walking through a tunnel opening in the earth, a mage meditating cross-legged as runes orbit around}, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

```
{a fireball exploding over a battlefield, a wall of flame rising before charging enemies, a warrior behind a shield of fire}, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

Single prompts:

`card-mana-meltdown.png`

```
mana crystals cracking and melting into light, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-mana-claim.png`

```
a spectral hand seizing a blue crystal from a stone well, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-mind-read.png`

```
a mage drawing thoughts like smoke from a rival's head, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-energy-flow.png`

```
streams of green energy flowing from one band of warriors to another, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-fireball.png`

```
a fireball exploding over a battlefield, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`card-flame-wall.png`

```
a wall of flame rising before charging enemies, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`card-burning-shield.png`

```
a warrior behind a shield of fire, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

`card-demolish.png`

```
a castle wall shattering under a spell, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-snowstorm.png`

```
a blizzard summoned by a mage, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-mana-bolt.png`

```
a bolt of blue energy, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-chill.png`

```
a warrior frozen in a block of ice, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-expose.png`

```
a beam of light revealing an enemy's weakness, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-whirlwind.png`

```
a whirlwind lifting a knight, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-tremor.png`

```
the earth splitting under a fortress, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-restoration.png`

```
a healing light over a wounded army, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-space-bending.png`

```
a mage stepping through a fold in space between two hills, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-wings-of-wind.png`

```
a cloaked wanderer soaring over the land on wings of wind, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-call-to-arms.png`

```
a war banner summoning spectral soldiers to a hero, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-underground-travel.png`

```
a hero walking through a tunnel opening in the earth, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-meditation.png`

```
a mage meditating cross-legged as runes orbit around, medieval fantasy world, magic lighting the whole scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Artifact cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

Batch prompts:

```
{a hand wearing a gold ring set with a deep red ruby, a hand wearing a silver ring set with a deep blue sapphire, a hand wearing a platinum ring set with a diamond, a hand wearing a gold ring set with a green emerald, a carved war horn glowing red held in two hands, a golden grail filled with light held up in two hands, a hand tipping gold coins from a small leather bag onto a wooden table, a hand pouring coloured gems from a small velvet pouch into an open palm, a golden sun amulet on a chain lying in an open palm, a black moon amulet with a violet glow on a chain lying in an open palm}, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

```
{a standard-bearer holding up a gold and white war banner on its pole, a standard-bearer holding up a tattered black war banner with a skull emblem on its pole, a standard-bearer holding up a blue and silver war banner with a shield emblem on its pole, a standard-bearer holding up a red war banner with a lion emblem on its pole, a silver longsword with a golden hilt shaped like a pair of scales held upright in a gauntleted hand, a leather tome with a glowing eye on its cover held in two hands}, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

Single prompts:

`card-ruby-ring.png`

```
a hand wearing a gold ring set with a deep red ruby, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-sapphire-ring.png`

```
a hand wearing a silver ring set with a deep blue sapphire, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-diamond-ring.png`

```
a hand wearing a platinum ring set with a diamond, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-emerald-ring.png`

```
a hand wearing a gold ring set with a green emerald, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-horn-of-wrath.png`

```
a carved war horn glowing red held in two hands, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-golden-grail.png`

```
a golden grail filled with light held up in two hands, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-endless-bag-of-gold.png`

```
a hand tipping gold coins from a small leather bag onto a wooden table, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-endless-gem-pouch.png`

```
a hand pouring coloured gems from a small velvet pouch into an open palm, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-amulet-of-the-sun.png`

```
a golden sun amulet on a chain lying in an open palm, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-amulet-of-darkness.png`

```
a black moon amulet with a violet glow on a chain lying in an open palm, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-banner-of-glory.png`

```
a standard-bearer holding up a gold and white war banner on its pole, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-banner-of-fear.png`

```
a standard-bearer holding up a tattered black war banner with a skull emblem on its pole, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-banner-of-protection.png`

```
a standard-bearer holding up a blue and silver war banner with a shield emblem on its pole, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-banner-of-courage.png`

```
a standard-bearer holding up a red war banner with a lion emblem on its pole, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-sword-of-justice.png`

```
a silver longsword with a golden hilt shaped like a pair of scales held upright in a gauntleted hand, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`card-book-of-wisdom.png`

```
a leather tome with a glowing eye on its cover held in two hands, true to size, close view, medieval fantasy world, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

## Part 2: the map

The map is put together from parts: ground for each terrain that repeats without a seam and melts into its neighbours, and sites and terrain features that stand on it as cut-outs. Make several of each terrain and feature and number them (`terrain-plains-1`, `-2`, `-3`): the map mixes them. The game shows them as soon as the build has run.

### Terrain

Aspect ratio 1:1. Save as `terrain-NAME.png` (JPG and WebP also work).

Ground only: the trees, peaks and hillocks are separate pictures (next section) set on top. `--tile` asks Midjourney for a picture whose edges meet. Save two or three of each as `terrain-plains-1`, `terrain-plains-2` and so on; pictures of one terrain should be close in colour.

Batch prompt:

```
seamless ground texture of {meadow grass with small wildflowers, short dry grass and bare earth with pebbles, forest floor of moss and fallen leaves, cracked barren earth, rippled sand, murky green water with duckweed and mud, blue lake water with ripples, bare grey rock and scree with patches of snow}, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

Single prompts:

`terrain-plains.png`

```
seamless ground texture of meadow grass with small wildflowers, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

`terrain-hills.png`

```
seamless ground texture of short dry grass and bare earth with pebbles, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

`terrain-forest.png`

```
seamless ground texture of forest floor of moss and fallen leaves, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

`terrain-wasteland.png`

```
seamless ground texture of cracked barren earth, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

`terrain-desert.png`

```
seamless ground texture of rippled sand, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

`terrain-swamp.png`

```
seamless ground texture of murky green water with duckweed and mud, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

`terrain-lake.png`

```
seamless ground texture of blue lake water with ripples, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

`terrain-mountain.png`

```
seamless ground texture of bare grey rock and scree with patches of snow, seen straight down from above, even all over, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --tile --no horizon, sky, shadows, trees, buildings, people, fire, flames, embers, torches
```

### Terrain features

Aspect ratio 1:1. Save as `prop-NAME.png` (JPG and WebP also work).

What grows or rises on the ground: set on forest, mountain, hills, swamp, wasteland and desert spaces. The number lets a terrain have several, mixed across the map.

Batch prompt:

```
{a clump of pine trees, a clump of oak trees, a clump of pines and oaks, a snow-capped rocky peak, a pair of jagged snow-capped peaks, a grassy hillock with rocky outcrops, two low grassy mounds, a clump of reeds and a dead tree, a dead tree among bones and rubble, a sand dune with dry shrubs}, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

Single prompts:

`prop-forest-1.png`

```
a clump of pine trees, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-forest-2.png`

```
a clump of oak trees, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-forest-3.png`

```
a clump of pines and oaks, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-mountain-1.png`

```
a snow-capped rocky peak, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-mountain-2.png`

```
a pair of jagged snow-capped peaks, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-hills-1.png`

```
a grassy hillock with rocky outcrops, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-hills-2.png`

```
two low grassy mounds, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-swamp-1.png`

```
a clump of reeds and a dead tree, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-wasteland-1.png`

```
a dead tree among bones and rubble, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`prop-desert-1.png`

```
a sand dune with dry shrubs, a single game map terrain feature seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

### Sites

Aspect ratio 1:1. Save as `site-NAME.png` (JPG and WebP also work).

Each is painted alone on white and lifted off it, so the same village can stand on plains, swamp or desert. One mine picture serves all four crystal mines: the game adds a crystal of the mine's colour beside it. `site-monastery-burned` is what a monastery turns into once a hero burns it.

Batch prompts:

```
{a ring of standing stones around a glowing magic portal, a cluster of thatched cottages, a walled stone monastery with a chapel, a ring of glowing mushrooms and flowers around a spring, a timber-framed mine entrance in a rock outcrop with crystals, a stone keep with towers and a gate, a tall wizard's tower topped with a crystal, a cave mouth in a rock outcrop littered with bones, a large nest of ordinary pale speckled eggs with plain matte shells among rocks, a stone stairway descending into the ground through an iron gate}, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

```
{a stone tomb with a dragon carved on its door, ruins with broken columns overgrown with ivy, a walled city with red roofs and banners, a walled city with blue roofs and banners, a walled city with green roofs and banners, a walled city of white marble towers with banners, the burned-out shell of a walled stone monastery with charred beams}, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

Single prompts:

`site-portal.png`

```
a ring of standing stones around a glowing magic portal, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-village.png`

```
a cluster of thatched cottages, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-monastery.png`

```
a walled stone monastery with a chapel, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-glade.png`

```
a ring of glowing mushrooms and flowers around a spring, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-mine.png`

```
a timber-framed mine entrance in a rock outcrop with crystals, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-keep.png`

```
a stone keep with towers and a gate, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-mageTower.png`

```
a tall wizard's tower topped with a crystal, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-den.png`

```
a cave mouth in a rock outcrop littered with bones, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-spawningGrounds.png`

```
a large nest of ordinary pale speckled eggs with plain matte shells among rocks, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-dungeon.png`

```
a stone stairway descending into the ground through an iron gate, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-tomb.png`

```
a stone tomb with a dragon carved on its door, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-ruins.png`

```
ruins with broken columns overgrown with ivy, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-city-red.png`

```
a walled city with red roofs and banners, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-city-blue.png`

```
a walled city with blue roofs and banners, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-city-green.png`

```
a walled city with green roofs and banners, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-city-white.png`

```
a walled city of white marble towers with banners, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

`site-monastery-burned.png`

```
the burned-out shell of a walled stone monastery with charred beams, a single game map landmark seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no landscape, horizon, sky, scenery, text, fire, flames, embers, torches
```

## Part 3: tokens, card backs, scenes and backdrops

The smaller things and the big ones. The game shows each where it belongs as soon as the build has run: tactics as cards to choose from, gems on the mana dice and beside crystals, the sun or moon by the Round, the back of a face-down enemy token, the tokens on ruins, a hero's Shield on what they hold, card backs by the offers and on cards in flight, fog over land not yet explored and sea beyond the coast, a site's scene at the head of its tip and its panel, and the backdrops behind the first screen, the map, a fight and the end of the game. Mana, Shields, the sun and moon, ruins tokens and token backs are emblems: cut each out of its backdrop (a see-through background) before it goes in the folder, a round token to its own circle.

### Tactic cards

Aspect ratio 16:9. Save as `tactic-NAME.png` (JPG and WebP also work).

The first six are the Day tactics in order (1 to 6), the last six the Night tactics.

Batch prompts:

```
{a lone hero setting out at first light as a songbird takes flight, a commander sweeping old battle plans off a table to redraw the map, a thief's gloved hand lifting a glowing crystal from a stone well of magic, a strategist studying a map set with carved figures, a hero bursting through open gates at a sprint in the morning sun, an archer holding a drawn bow as the last sand falls in an hourglass, a cloaked hero emerging from twilight shadows at the edge of a forest, a weary cloaked wanderer keeping watch under an endless starry sky, a mage searching by lantern light among glowing crystals in the dark, a monk meditating beneath a full moon on a mountain ledge}, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

```
{a warrior sharpening a sword and laying out gear by lantern light, a mage sealing glowing energy inside a small iron chest}, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

Single prompts:

`tactic-early-bird.png`

```
a lone hero setting out at first light as a songbird takes flight, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-rethink.png`

```
a commander sweeping old battle plans off a table to redraw the map, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-mana-steal.png`

```
a thief's gloved hand lifting a glowing crystal from a stone well of magic, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-planning.png`

```
a strategist studying a map set with carved figures, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-great-start.png`

```
a hero bursting through open gates at a sprint in the morning sun, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-the-right-moment.png`

```
an archer holding a drawn bow as the last sand falls in an hourglass, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-from-the-dusk.png`

```
a cloaked hero emerging from twilight shadows at the edge of a forest, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-long-night.png`

```
a weary cloaked wanderer keeping watch under an endless starry sky, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-mana-search.png`

```
a mage searching by lantern light among glowing crystals in the dark, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-midnight-meditation.png`

```
a monk meditating beneath a full moon on a mountain ledge, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-preparation.png`

```
a warrior sharpening a sword and laying out gear by lantern light, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`tactic-sparing-power.png`

```
a mage sealing glowing energy inside a small iron chest, medieval fantasy world, figures large in the foreground, atmospheric light, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Mana

Aspect ratio 1:1. Save as `mana-NAME.png` (JPG and WebP also work).

One picture per colour serves the crystals, the mana tokens and the faces of the Source dice.

Batch prompt:

```
a single {faceted crystal glowing deep red, faceted crystal glowing icy blue, faceted crystal glowing leaf green, faceted crystal glowing pure white, faceted crystal glowing sunlit gold, faceted crystal of black glass with a faint violet glow}, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`mana-red.png`

```
a single faceted crystal glowing deep red, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`mana-blue.png`

```
a single faceted crystal glowing icy blue, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`mana-green.png`

```
a single faceted crystal glowing leaf green, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`mana-white.png`

```
a single faceted crystal glowing pure white, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`mana-gold.png`

```
a single faceted crystal glowing sunlit gold, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`mana-black.png`

```
a single faceted crystal of black glass with a faint violet glow, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Day and Night

Aspect ratio 1:1. Save as `time-NAME.png` (JPG and WebP also work).

Batch prompt:

```
a single {radiant golden sun emblem, silver crescent moon emblem among stars}, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`time-day.png`

```
a single radiant golden sun emblem, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`time-night.png`

```
a single silver crescent moon emblem among stars, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Enemy token backs

Aspect ratio 1:1. Save as `token-NAME.png` (JPG and WebP also work).

Shown while a token is face down: marauding orcs, keep garrison, mage tower, dungeon monsters, city garrison and Draconum.

Batch prompt:

```
round token emblem of {a tusked orc skull on green, a steel helmet over crossed swords on grey, a wizard tower beneath a star on violet, three claw marks on brown leather, a crown above a city gate on white marble, a horned dragon head on red}, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`token-orc.png`

```
round token emblem of a tusked orc skull on green, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`token-keep.png`

```
round token emblem of a steel helmet over crossed swords on grey, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`token-mageTower.png`

```
round token emblem of a wizard tower beneath a star on violet, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`token-dungeon.png`

```
round token emblem of three claw marks on brown leather, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`token-city.png`

```
round token emblem of a crown above a city gate on white marble, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`token-draconum.png`

```
round token emblem of a horned dragon head on red, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Ruins tokens

Aspect ratio 1:1. Save as `ruin-NAME.png` (JPG and WebP also work).

`ruin-back` is the face-down token; `ruin-enemies` serves all eight tokens that show enemies guarding a reward.

Batch prompt:

```
top-down three-quarter view of {a weathered yellow stone token carved with a broken column, an ancient stone altar glowing with red runes, an ancient stone altar glowing with blue runes, an ancient stone altar glowing with green runes, an ancient stone altar glowing with white runes, a treasure chest in ancient ruins watched by lurking monsters}, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`ruin-back.png`

```
top-down three-quarter view of a weathered yellow stone token carved with a broken column, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`ruin-altar-red.png`

```
top-down three-quarter view of an ancient stone altar glowing with red runes, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`ruin-altar-blue.png`

```
top-down three-quarter view of an ancient stone altar glowing with blue runes, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`ruin-altar-green.png`

```
top-down three-quarter view of an ancient stone altar glowing with green runes, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`ruin-altar-white.png`

```
top-down three-quarter view of an ancient stone altar glowing with white runes, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`ruin-enemies.png`

```
top-down three-quarter view of a treasure chest in ancient ruins watched by lurking monsters, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Hero shields

Aspect ratio 1:1. Save as `shield-NAME.png` (JPG and WebP also work).

The marker a hero leaves on a keep, mage tower, city or other site they hold.

Batch prompts:

```
heraldic shield emblem showing {twin crossed curved knives over a red flame}, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

```
heraldic shield emblem showing {a greatsword on blue steel, a golden dragon wing on green scales, a shining staff among white and gold leaves, a wolf head beneath a hawk in grey, a tusked skull hung with bone charms, a pair of antlers wreathed in moss-green leaves}, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`shield-Arythea.png`

```
heraldic shield emblem showing twin crossed curved knives over a red flame, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`shield-Tovak.png`

```
heraldic shield emblem showing a greatsword on blue steel, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`shield-Goldyx.png`

```
heraldic shield emblem showing a golden dragon wing on green scales, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`shield-Norowas.png`

```
heraldic shield emblem showing a shining staff among white and gold leaves, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`shield-Wolfhawk.png`

```
heraldic shield emblem showing a wolf head beneath a hawk in grey, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`shield-Krang.png`

```
heraldic shield emblem showing a tusked skull hung with bone charms, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`shield-Braevalar.png`

```
heraldic shield emblem showing a pair of antlers wreathed in moss-green leaves, embossed, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Card backs

Aspect ratio 5:7. Save as `back-NAME.png` (JPG and WebP also work).

For decks, offers that are still face down, and the cards other players hold. Each deck is told apart by its colour and its emblem. The design is kept between bare and gilded: a medallion ringed with runes, a border and a faint pattern, painted rather than sculpted. To turn it up or down, change the number after `--stylize` (25 was bare leather, 60 with `--raw` looked like a printed book cover) before touching the words. This page leaves your style reference off these.

Batch prompt:

```
painted fantasy card back, {brown leather with a plain sword and compass emblem, dark green leather with a star emblem, violet cloth with an open eye emblem, dark red cloth with a chalice emblem, grey cloth with a shield emblem, dark blue cloth with a crowned shield emblem, sky blue cloth with a sun emblem, midnight blue cloth with a crescent moon emblem}, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

Single prompts:

`back-deed.png`

```
painted fantasy card back, brown leather with a plain sword and compass emblem, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

`back-advanced.png`

```
painted fantasy card back, dark green leather with a star emblem, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

`back-spell.png`

```
painted fantasy card back, violet cloth with an open eye emblem, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

`back-artifact.png`

```
painted fantasy card back, dark red cloth with a chalice emblem, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

`back-unit-regular.png`

```
painted fantasy card back, grey cloth with a shield emblem, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

`back-unit-elite.png`

```
painted fantasy card back, dark blue cloth with a crowned shield emblem, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

`back-tactic-day.png`

```
painted fantasy card back, sky blue cloth with a sun emblem, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

`back-tactic-night.png`

```
painted fantasy card back, midnight blue cloth with a crescent moon emblem, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge, hand-painted fantasy illustration, visible brushwork, rich colour, soft even light --ar 5:7 --stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin, fire, flames, embers, torches
```

### Unexplored land and sea

Aspect ratio 1:1. Save as `tile-NAME.png` (JPG and WebP also work).

The first two lie over spaces where a countryside or core map tile may still be laid: soft muted fog, with only a hint of what is under it. The sea lies beyond the coast. Like the terrain, they are asked for with `--tile` so they run on across spaces without a seam; if your version refuses it, delete it.

Batch prompt:

```
seamless painting of {soft enchanted mist swirling over green countryside faintly visible below in muted colours and low contrast, soft grey enchanted mist swirling over barren brown rock faintly visible below in muted colours and low contrast, open sea with gentle waves}, seen straight down from above, even all over, smooth fantasy concept painting, soft blended brushwork, gentle gradients, cohesive art style --ar 1:1 --tile --no storm clouds, black clouds, photograph, satellite photo, rough texture, horizon, sun, lightning, buildings, people, fire, flames, embers, torches
```

Single prompts:

`tile-countryside.png`

```
seamless painting of soft enchanted mist swirling over green countryside faintly visible below in muted colours and low contrast, seen straight down from above, even all over, smooth fantasy concept painting, soft blended brushwork, gentle gradients, cohesive art style --ar 1:1 --tile --no storm clouds, black clouds, photograph, satellite photo, rough texture, horizon, sun, lightning, buildings, people, fire, flames, embers, torches
```

`tile-core.png`

```
seamless painting of soft grey enchanted mist swirling over barren brown rock faintly visible below in muted colours and low contrast, seen straight down from above, even all over, smooth fantasy concept painting, soft blended brushwork, gentle gradients, cohesive art style --ar 1:1 --tile --no storm clouds, black clouds, photograph, satellite photo, rough texture, horizon, sun, lightning, buildings, people, fire, flames, embers, torches
```

`tile-sea.png`

```
seamless painting of open sea with gentle waves, seen straight down from above, even all over, smooth fantasy concept painting, soft blended brushwork, gentle gradients, cohesive art style --ar 1:1 --tile --no storm clouds, black clouds, photograph, satellite photo, rough texture, horizon, sun, lightning, buildings, people, fire, flames, embers, torches
```

### Site scenes

Aspect ratio 16:9. Save as `scene-NAME.png` (JPG and WebP also work).

A picture of what it is like to be there, for the panel that describes a map space and for the moment a hero enters. The last two are the rampaging orcs and Draconum that roam the map.

Batch prompts:

```
{a hero stepping out of a glowing magic portal among standing stones, villagers greeting a hero in a thatched village square, robed monks in a quiet monastery cloister, a hero resting in a glowing magical glade at dusk, miners prying glowing crystals from a tunnel wall, soldiers manning the battlements of a stone keep, the cluttered study at the top of a wizard's tower crackling with magic, glowing eyes in the dark mouth of a monster den, a large nest of ordinary pale speckled eggs with plain matte shells in a rocky hollow in daylight with one egg beginning to crack, a dungeon corridor lit by a shaft of pale light with a shadow looming ahead}, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

```
{a dragon coiled around a sarcophagus in a vast tomb, a hero exploring moonlit ancient ruins with a glowing altar, a hero entering the grand gates of a fantasy city under banners, an orc warband blocking a mountain road, a dragon circling above a scorched hillside}, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

Single prompts:

`scene-portal.png`

```
a hero stepping out of a glowing magic portal among standing stones, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-village.png`

```
villagers greeting a hero in a thatched village square, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-monastery.png`

```
robed monks in a quiet monastery cloister, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-glade.png`

```
a hero resting in a glowing magical glade at dusk, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-mine.png`

```
miners prying glowing crystals from a tunnel wall, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-keep.png`

```
soldiers manning the battlements of a stone keep, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-mageTower.png`

```
the cluttered study at the top of a wizard's tower crackling with magic, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-den.png`

```
glowing eyes in the dark mouth of a monster den, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-spawningGrounds.png`

```
a large nest of ordinary pale speckled eggs with plain matte shells in a rocky hollow in daylight with one egg beginning to crack, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-dungeon.png`

```
a dungeon corridor lit by a shaft of pale light with a shadow looming ahead, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-tomb.png`

```
a dragon coiled around a sarcophagus in a vast tomb, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-ruins.png`

```
a hero exploring moonlit ancient ruins with a glowing altar, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-city.png`

```
a hero entering the grand gates of a fantasy city under banners, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-orc.png`

```
an orc warband blocking a mountain road, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`scene-draconum.png`

```
a dragon circling above a scorched hillside, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Screens

Aspect ratio 16:9. Save as `screen-NAME.png` (JPG and WebP also work).

Backdrops: the setup screen, the table under the map by day and by night, a fight, and the winner's screen.

Batch prompt:

```
{a lone hero on a cliff overlooking a vast fantasy realm with a distant walled city and a glowing portal at dawn, top-down view of an aged wooden map table lit by warm daylight with an empty centre, top-down view of an aged wooden map table under cold blue moonlight with an empty centre, a dusty battlefield clearing under dramatic clouds with torn banners at the edges and an empty centre, a triumphant hero raising a banner on city walls at sunrise as crowds cheer}, wide establishing scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

Single prompts:

`screen-title.png`

```
a lone hero on a cliff overlooking a vast fantasy realm with a distant walled city and a glowing portal at dawn, wide establishing scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`screen-map-day.png`

```
top-down view of an aged wooden map table lit by warm daylight with an empty centre, wide establishing scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`screen-map-night.png`

```
top-down view of an aged wooden map table under cold blue moonlight with an empty centre, wide establishing scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`screen-combat.png`

```
a dusty battlefield clearing under dramatic clouds with torn banners at the edges and an empty centre, wide establishing scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

`screen-victory.png`

```
a triumphant hero raising a banner on city walls at sunrise as crowds cheer, wide establishing scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --no fire, flames, embers, torches
```

### Victory screens

Aspect ratio 16:9. Save as `screen-NAME.png` (JPG and WebP also work).

The end of the game when that hero wins, in place of `screen-victory`. The score table covers the foot of the picture, so the face stands high in the frame, and the hero shouts like the one in `screen-victory` (Sam, 2027-01-01). Upscale before saving: at least 2560 wide. Run `python3 scripts/art/victory.py` after adding one. The picture of Braevalar in the game came from a prompt that Sam edited by hand (2027-01-01), not from the one below.

Batch prompts:

```
{fierce blade dancer woman screaming in wild triumph mouth wide open eyes blazing exhilarated face clearly visible and lit by firelight crimson hood thrown back long flame-red hair whipping in the wind twin curved knives thrust up to the sky crimson cloak flying burning gates of a conquered city behind her ribbons of fire red banners dynamic low angle seen from the knees up face and raised arms} in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, hidden face, shadowed face, calm expression
```

```
{battle-worn knight with short dark hair bellowing a victory cry mouth wide open brow furrowed veins straining tears of relief in his eyes face clearly visible and lit by sunrise blue steel plate armour with gold trim greatsword thrust to the sky tower shield raised in the other arm soldiers roaring and raising swords around him on castle battlements blue banners streaming dynamic low angle seen from the knees up face and raised sword} in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, helmet, calm expression
```

```
{green-scaled dragonfolk mage with curling golden horns throwing his head up in a thunderous roar of triumph jaws wide open showing fangs golden eyes blazing with greedy joy face clearly visible and brightly lit golden wings flung wide green and gold robes billowing glowing staff raised in one clawed hand a fistful of gold coins flying from the other treasure and floating mana crystals in a vast golden throne hall green banners dynamic low angle seen from the knees up face and wings, silver-haired elf lord shouting with overwhelming joy mouth wide open in a jubilant cry eyes bright and wet with tears radiant smiling face clearly visible and lit by golden light thin golden crown long hair and white and gold robes streaming in the wind staff bursting with brilliant white light lifted to the sky other fist raised elves knights and villagers cheering and embracing around him in a shining white city at dawn white banners and petals in the air dynamic low angle seen from the knees up face and staff, hulking green-skinned orc shaman roaring with savage laughter in victory mouth wide open tusks bared eyes wild and bulging with glee face clearly visible and lit by purple lightning long black hair flying bone charms swinging skull-topped staff raised overhead in one hand other fist pounding his chest a horde of orcs roaring around him on the shattered wall of a ruined city storm clouds ragged purple banners dynamic low angle seen from the knees up face and staff, broad druid with a long grey beard and huge antlers booming with joyful thunderous laughter and triumph mouth wide open cheeks lifted eyes crinkled and shining face clearly visible and lit by warm morning light moss-green cloak and beard blowing in the wind both arms flung wide gnarled staff in one hand a great bear roaring beside him stags and birds all around giant roots and trees bursting through the walls of a conquered city glowing orange autumn leaves swirling dynamic low angle seen from the knees up face and antlers} in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, calm expression
```

```
{weathered huntress howling at the sky in savage triumph head tilted back mouth wide open teeth bared eyes fierce with joy face clearly visible with streaks of war paint and lit by golden sunset grey wolf pelt hood pushed back off her face long dark braids flying spear thrust high a screeching hawk taking off from her other arm with wings spread a pack of wolves howling with her on a mountain crag above a conquered fortress tattered gold banner dynamic low angle seen from the knees up face spear and hawk} in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, hidden face, calm expression
```

Single prompts:

`screen-victory-Arythea.png`

```
fierce blade dancer woman screaming in wild triumph, mouth wide open, eyes blazing, exhilarated face clearly visible and lit by firelight, crimson hood thrown back, long flame-red hair whipping in the wind, twin curved knives thrust up to the sky, crimson cloak flying, burning gates of a conquered city behind her, ribbons of fire, red banners, dynamic low angle, seen from the knees up, face and raised arms in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, hidden face, shadowed face, calm expression
```

`screen-victory-Tovak.png`

```
battle-worn knight with short dark hair bellowing a victory cry, mouth wide open, brow furrowed, veins straining, tears of relief in his eyes, face clearly visible and lit by sunrise, blue steel plate armour with gold trim, greatsword thrust to the sky, tower shield raised in the other arm, soldiers roaring and raising swords around him on castle battlements, blue banners streaming, dynamic low angle, seen from the knees up, face and raised sword in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, helmet, calm expression
```

`screen-victory-Goldyx.png`

```
green-scaled dragonfolk mage with curling golden horns throwing his head up in a thunderous roar of triumph, jaws wide open showing fangs, golden eyes blazing with greedy joy, face clearly visible and brightly lit, golden wings flung wide, green and gold robes billowing, glowing staff raised in one clawed hand, a fistful of gold coins flying from the other, treasure and floating mana crystals in a vast golden throne hall, green banners, dynamic low angle, seen from the knees up, face and wings in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, calm expression
```

`screen-victory-Norowas.png`

```
silver-haired elf lord shouting with overwhelming joy, mouth wide open in a jubilant cry, eyes bright and wet with tears, radiant smiling face clearly visible and lit by golden light, thin golden crown, long hair and white and gold robes streaming in the wind, staff bursting with brilliant white light lifted to the sky, other fist raised, elves, knights and villagers cheering and embracing around him in a shining white city at dawn, white banners and petals in the air, dynamic low angle, seen from the knees up, face and staff in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, calm expression
```

`screen-victory-Wolfhawk.png`

```
weathered huntress howling at the sky in savage triumph, head tilted back, mouth wide open, teeth bared, eyes fierce with joy, face clearly visible with streaks of war paint and lit by golden sunset, grey wolf pelt hood pushed back off her face, long dark braids flying, spear thrust high, a screeching hawk taking off from her other arm with wings spread, a pack of wolves howling with her on a mountain crag above a conquered fortress, tattered gold banner, dynamic low angle, seen from the knees up, face, spear and hawk in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, hidden face, calm expression
```

`screen-victory-Krang.png`

```
hulking green-skinned orc shaman roaring with savage laughter in victory, mouth wide open, tusks bared, eyes wild and bulging with glee, face clearly visible and lit by purple lightning, long black hair flying, bone charms swinging, skull-topped staff raised overhead in one hand, other fist pounding his chest, a horde of orcs roaring around him on the shattered wall of a ruined city, storm clouds, ragged purple banners, dynamic low angle, seen from the knees up, face and staff in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, calm expression
```

`screen-victory-Braevalar.png`

```
broad druid with a long grey beard and huge antlers booming with joyful, thunderous laughter and triumph, mouth wide open, cheeks lifted, eyes crinkled and shining, face clearly visible and lit by warm morning light, moss-green cloak and beard blowing in the wind, both arms flung wide, gnarled staff in one hand, a great bear roaring beside him, stags and birds all around, giant roots and trees bursting through the walls of a conquered city, glowing orange autumn leaves swirling, dynamic low angle, seen from the knees up, face and antlers in the upper half of the frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9 --hd --no text, letters, fire, flames, embers, torches, calm expression
```

## Part 4: Skills

The board game's Skill tokens carry words only, so these are an extra: one small picture for each Skill, ten to a hero. The game shows each on its Skill: on the chip in the hero's panel, in its tip, among the Skills to pick at a level-up, and in the encyclopedia.

### Arythea's Skills

Aspect ratio 1:1. Save as `skill-NAME.png` (JPG and WebP also work).

Batch prompts:

```
close-up of {a red-haired blade dancer slipping along a shadowed forest path at night, a red-haired blade dancer whispering a deal in a shadowy tavern, a bleeding clenched fist glowing with red power, a red-haired blade dancer kneeling in a ritual circle of blood-red runes, a crystal split half glowing red and half pale blue, a red-haired blade dancer raising her knives with a fierce battle cry, glowing red hands closing a wound above a ritual bowl}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

```
close-up of {a red-haired blade dancer hurling a ball of fire at a fortress wall, twin curved knives wreathed in flame mid-slash, a red crystal burning with black and crimson flame in an open hand}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

Single prompts:

`skill-arythea-dark-paths.png`

```
close-up of a red-haired blade dancer slipping along a shadowed forest path at night, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-arythea-burning-power.png`

```
close-up of a red-haired blade dancer hurling a ball of fire at a fortress wall, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`skill-arythea-hot-swordsmanship.png`

```
close-up of twin curved knives wreathed in flame mid-slash, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`skill-arythea-dark-negotiation.png`

```
close-up of a red-haired blade dancer whispering a deal in a shadowy tavern, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-arythea-dark-fire-magic.png`

```
close-up of a red crystal burning with black and crimson flame in an open hand, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`skill-arythea-power-of-pain.png`

```
close-up of a bleeding clenched fist glowing with red power, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-arythea-invocation.png`

```
close-up of a red-haired blade dancer kneeling in a ritual circle of blood-red runes, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-arythea-polarization.png`

```
close-up of a crystal split half glowing red and half pale blue, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-arythea-motivation.png`

```
close-up of a red-haired blade dancer raising her knives with a fierce battle cry, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-arythea-healing-ritual.png`

```
close-up of glowing red hands closing a wound above a ritual bowl, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Tovak's Skills

Aspect ratio 1:1. Save as `skill-NAME.png` (JPG and WebP also work).

Batch prompts:

```
close-up of {a knight in blue steel armour marching at a run down a sunlit road, a knight in blue steel armour aiming a crossbow under moonlight, a greatsword coated in frost mid-swing, a greatsword shattering a glowing magical barrier, a knight in blue steel armour pulling an arrow from his shoulder with a grim smile, a knight in blue steel armour hauling a sneering man up by the collar, a spellbook burning on a heap of glowing embers, a knight in blue steel armour raising his greatsword to rally, a steel gauntlet draining the light from a cracked glowing crystal}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

```
close-up of {a tower shield turning aside fire and ice at once}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

Single prompts:

`skill-tovak-double-time.png`

```
close-up of a knight in blue steel armour marching at a run down a sunlit road, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-tovak-night-sharpshooting.png`

```
close-up of a knight in blue steel armour aiming a crossbow under moonlight, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-tovak-cold-swordsmanship.png`

```
close-up of a greatsword coated in frost mid-swing, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-tovak-shield-mastery.png`

```
close-up of a tower shield turning aside fire and ice at once, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`skill-tovak-resistance-break.png`

```
close-up of a greatsword shattering a glowing magical barrier, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-tovak-i-feel-no-pain.png`

```
close-up of a knight in blue steel armour pulling an arrow from his shoulder with a grim smile, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-tovak-i-don-t-give-a-damn.png`

```
close-up of a knight in blue steel armour hauling a sneering man up by the collar, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-tovak-who-needs-magic.png`

```
close-up of a spellbook burning on a heap of glowing embers, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-tovak-motivation.png`

```
close-up of a knight in blue steel armour raising his greatsword to rally, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-tovak-mana-exploit.png`

```
close-up of a steel gauntlet draining the light from a cracked glowing crystal, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Norowas's Skills

Aspect ratio 1:1. Save as `skill-NAME.png` (JPG and WebP also work).

Batch prompt:

```
close-up of {a silver-haired elf lord leading a column of soldiers forward, a silver-haired elf lord loosing an arrow in bright sunlight, a silver-haired elf lord laying a glowing hand on a weary soldier's shoulder, a silver-haired elf lord clasping hands with a merchant in a sunny square, glowing green leaves swirling on a white wind, white light drifting through a green forest canopy, a silver-haired elf lord pointing the way with a staff of light before his troops, a soldier kneeling to swear an oath to a silver-haired elf lord, a silver-haired elf lord raising a staff of light to rally, a silver-haired elf lord praying as storm clouds part into sunbeams}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`skill-norowas-forward-march.png`

```
close-up of a silver-haired elf lord leading a column of soldiers forward, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-day-sharpshooting.png`

```
close-up of a silver-haired elf lord loosing an arrow in bright sunlight, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-inspiration.png`

```
close-up of a silver-haired elf lord laying a glowing hand on a weary soldier's shoulder, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-bright-negotiation.png`

```
close-up of a silver-haired elf lord clasping hands with a merchant in a sunny square, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-leaves-in-the-wind.png`

```
close-up of glowing green leaves swirling on a white wind, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-whispers-in-the-treetops.png`

```
close-up of white light drifting through a green forest canopy, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-leadership.png`

```
close-up of a silver-haired elf lord pointing the way with a staff of light before his troops, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-bonds-of-loyalty.png`

```
close-up of a soldier kneeling to swear an oath to a silver-haired elf lord, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-motivation.png`

```
close-up of a silver-haired elf lord raising a staff of light to rally, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-norowas-prayer-of-weather.png`

```
close-up of a silver-haired elf lord praying as storm clouds part into sunbeams, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Goldyx's Skills

Aspect ratio 1:1. Save as `skill-NAME.png` (JPG and WebP also work).

Batch prompt:

```
close-up of {a green dragonfolk mage breathing a blast of frost at a fortress wall, clawed green hands mixing a bubbling potion, clawed green hands shaping a blue crystal lit with white light, clawed green hands shaping a blue crystal lit with green light, clawed green hands shaping a blue crystal lit with red light, a dragon's hoard of crystals in four colours, a green dragonfolk mage soaring on golden wings above the clouds, a clawed green hand holding a sphere of swirling four-coloured magic, a green dragonfolk mage spreading golden wings with a roar, a stone well of glowing crystals frozen solid in ice}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`skill-goldyx-freezing-power.png`

```
close-up of a green dragonfolk mage breathing a blast of frost at a fortress wall, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-potion-making.png`

```
close-up of clawed green hands mixing a bubbling potion, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-white-crystal-craft.png`

```
close-up of clawed green hands shaping a blue crystal lit with white light, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-green-crystal-craft.png`

```
close-up of clawed green hands shaping a blue crystal lit with green light, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-red-crystal-craft.png`

```
close-up of clawed green hands shaping a blue crystal lit with red light, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-glittering-fortune.png`

```
close-up of a dragon's hoard of crystals in four colours, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-flight.png`

```
close-up of a green dragonfolk mage soaring on golden wings above the clouds, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-universal-power.png`

```
close-up of a clawed green hand holding a sphere of swirling four-coloured magic, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-motivation.png`

```
close-up of a green dragonfolk mage spreading golden wings with a roar, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-goldyx-source-freeze.png`

```
close-up of a stone well of glowing crystals frozen solid in ice, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Wolfhawk's Skills

Aspect ratio 1:1. Save as `skill-NAME.png` (JPG and WebP also work).

Batch prompt:

```
close-up of {a huntress in a wolf pelt bathing her arms in a clear blue mountain pool, a huntress in a wolf pelt with eyes closed in a cool white mountain wind, a hawk's piercing golden eye reflecting a distant fortress, a lone huntress in a wolf pelt walking away from a village at dusk, an arrowhead drawn back beside a huntress's steady eye, a huntress in a wolf pelt crouched over monster tracks, a huntress in a wolf pelt beckoning a charging brute with a mocking grin, a huntress in a wolf pelt circling a single armoured foe with her spear, a huntress in a wolf pelt raising her spear as her hawk takes wing, a grey wolf howling at a full moon}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`skill-wolfhawk-refreshing-bath.png`

```
close-up of a huntress in a wolf pelt bathing her arms in a clear blue mountain pool, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-refreshing-breeze.png`

```
close-up of a huntress in a wolf pelt with eyes closed in a cool white mountain wind, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-hawk-eyes.png`

```
close-up of a hawk's piercing golden eye reflecting a distant fortress, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-on-her-own.png`

```
close-up of a lone huntress in a wolf pelt walking away from a village at dusk, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-deadly-aim.png`

```
close-up of an arrowhead drawn back beside a huntress's steady eye, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-know-your-prey.png`

```
close-up of a huntress in a wolf pelt crouched over monster tracks, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-taunt.png`

```
close-up of a huntress in a wolf pelt beckoning a charging brute with a mocking grin, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-dueling.png`

```
close-up of a huntress in a wolf pelt circling a single armoured foe with her spear, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-motivation.png`

```
close-up of a huntress in a wolf pelt raising her spear as her hawk takes wing, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-wolfhawk-wolf-s-howl.png`

```
close-up of a grey wolf howling at a full moon, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Krang's Skills

Aspect ratio 1:1. Save as `skill-NAME.png` (JPG and WebP also work).

Batch prompt:

```
close-up of {ghostly ancestor spirits leading an orc shaman along a path, a scarred orc shaman shrugging off a sword blow, an orc shaman roaring in a red battle frenzy, an orc shaman drumming inside a ring of painted standing stones, an orc's wound sealing under red spirit light, an orc shaman hidden behind a glowing illusory human mask, an orc shaman's hands working glowing strings above a tiny monster, a spinning wheel of six coloured runes between an orc shaman's hands, a skull-topped staff spewing a sickly green curse, an orc shaman's fist smothering a glowing crystal in dark smoke}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`skill-krang-spirit-guides.png`

```
close-up of ghostly ancestor spirits leading an orc shaman along a path, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-battle-hardened.png`

```
close-up of a scarred orc shaman shrugging off a sword blow, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-battle-frenzy.png`

```
close-up of an orc shaman roaring in a red battle frenzy, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-shamanic-ritual.png`

```
close-up of an orc shaman drumming inside a ring of painted standing stones, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-regenerate.png`

```
close-up of an orc's wound sealing under red spirit light, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-arcane-disguise.png`

```
close-up of an orc shaman hidden behind a glowing illusory human mask, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-puppet-master.png`

```
close-up of an orc shaman's hands working glowing strings above a tiny monster, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-master-of-chaos.png`

```
close-up of a spinning wheel of six coloured runes between an orc shaman's hands, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-curse.png`

```
close-up of a skull-topped staff spewing a sickly green curse, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-krang-mana-suppression.png`

```
close-up of an orc shaman's fist smothering a glowing crystal in dark smoke, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Braevalar's Skills

Aspect ratio 1:1. Save as `skill-NAME.png` (JPG and WebP also work).

Batch prompts:

```
close-up of {an antlered druid standing calm as fire and frost break around him}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

```
close-up of {a bear and a wolf flanking an antlered druid, green and blue storm clouds pouring rain over a forest, blue and red lightning splitting a dark sky, an antlered druid charming a crowd with glowing green eyes, a three-pronged bolt of violet lightning, an antlered druid half transformed into a great bear, a hidden mountain pass revealed behind a waterfall, bark and green moss knitting a wound closed, thorned vines erupting from the earth to entangle a soldier}, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`skill-braevalar-elemental-resistance.png`

```
close-up of an antlered druid standing calm as fire and frost break around him, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

`skill-braevalar-feral-allies.png`

```
close-up of a bear and a wolf flanking an antlered druid, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-braevalar-thunderstorm.png`

```
close-up of green and blue storm clouds pouring rain over a forest, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-braevalar-lightning-storm.png`

```
close-up of blue and red lightning splitting a dark sky, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-braevalar-beguile.png`

```
close-up of an antlered druid charming a crowd with glowing green eyes, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-braevalar-forked-lightning.png`

```
close-up of a three-pronged bolt of violet lightning, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-braevalar-shapeshift.png`

```
close-up of an antlered druid half transformed into a great bear, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-braevalar-secret-ways.png`

```
close-up of a hidden mountain pass revealed behind a waterfall, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-braevalar-regenerate.png`

```
close-up of bark and green moss knitting a wound closed, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`skill-braevalar-nature-s-vengeance.png`

```
close-up of thorned vines erupting from the earth to entangle a soldier, emblem-like, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

## Part 5: symbols

The small symbols for Move, Attack, Block, Fame, Level, Reputation and the rest, and the piles of cards. Painted locally for now; these prompts make a set that matches the Midjourney gems and the sun and moon. Each replaces the one in the game as soon as the build has run.

### Symbols

Aspect ratio 1:1. Save as `icon-NAME.png` (JPG and WebP also work).

Small symbols beside numbers: keep each one simple and bold, one object, so it still reads at the size of a letter. Cut each out of its backdrop (a see-through background).

Batch prompts:

```
a single {worn leather travelling boot, steel longsword held upright, wooden longbow drawn back with one arrow nocked bow upright and arrow pointing right bold clear silhouette, medieval wooden catapult on four wheels seen from the side long throwing arm raised with a round boulder in its bucket, round wooden shield with an iron rim and boss, round red wax seal with an embossed lion crest seen from the front nothing else, small glass flask of glowing red healing draught, faceted crystal gem shimmering in red blue green and white nothing else, three red claw slash wounds with dripping blood bold simple shape, golden four-pointed star sigil}, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

```
a single {steel armoured gauntlet giving a thumbs up, golden laurel wreath, golden royal crown with red and blue gems, steel knight helmet with a red plume, radiant golden sun, silver crescent moon with small stars, two hexagonal map tiles of painted countryside stacked one on another, simple bright golden padlock front view perfectly centred, two steel longswords crossed in an X both hilts at the bottom and both blades pointing up mirror symmetrical crisp clean edges, crystal die whose faces glow red blue and green}, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

Single prompts:

`icon-move.png`

```
a single worn leather travelling boot, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-attack.png`

```
a single steel longsword held upright, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-ranged.png`

```
a single wooden longbow drawn back with one arrow nocked, bow upright and arrow pointing right, bold clear silhouette, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-siege.png`

```
a single medieval wooden catapult on four wheels seen from the side, long throwing arm raised with a round boulder in its bucket, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-block.png`

```
a single round wooden shield with an iron rim and boss, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-influence.png`

```
a single round red wax seal with an embossed lion crest, seen from the front, nothing else, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-heal.png`

```
a single small glass flask of glowing red healing draught, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-mana.png`

```
a single faceted crystal gem shimmering in red, blue, green and white, nothing else, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-wound.png`

```
a single three red claw slash wounds with dripping blood, bold simple shape, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-special.png`

```
a single golden four-pointed star sigil, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-reputation.png`

```
a single steel armoured gauntlet giving a thumbs up, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-fame.png`

```
a single golden laurel wreath, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-level.png`

```
a single golden royal crown with red and blue gems, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-unit.png`

```
a single steel knight helmet with a red plume, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-day.png`

```
a single radiant golden sun, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-night.png`

```
a single silver crescent moon with small stars, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-map.png`

```
a single two hexagonal map tiles of painted countryside stacked one on another, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-lock.png`

```
a single simple bright golden padlock, front view, perfectly centred, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-swords.png`

```
a single two steel longswords crossed in an X, both hilts at the bottom and both blades pointing up, mirror symmetrical, crisp clean edges, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

`icon-die.png`

```
a single crystal die whose faces glow red, blue and green, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no fire, flames, embers, torches
```

### Piles of cards

Aspect ratio 1:1. Save as `icon-NAME.png` (JPG and WebP also work).

The Hand, Draw and Discard counts beside every hero and the pile buttons beside the hand. Made from the game's own deck back by scripts/art/icon_tools.py (Sam: use the card backs we have); a picture here replaces it. Cut each out of its backdrop.

Batch prompt:

```
a single {single card with a plain dark blue back and a gold edge, three cards with plain dark blue backs fanned out in a hand, neat stack of face-down cards with plain dark blue backs, loose heap of face-up cards with painted pictures, tall stack of cards with dark red backs tied with a leather strap}, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no letters, numbers, card suits, playing cards, fire, flames, embers, torches
```

Single prompts:

`icon-draw.png`

```
a single single card with a plain dark blue back and a gold edge, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no letters, numbers, card suits, playing cards, fire, flames, embers, torches
```

`icon-hand.png`

```
a single three cards with plain dark blue backs fanned out in a hand, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no letters, numbers, card suits, playing cards, fire, flames, embers, torches
```

`icon-drawpile.png`

```
a single neat stack of face-down cards with plain dark blue backs, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no letters, numbers, card suits, playing cards, fire, flames, embers, torches
```

`icon-discardpile.png`

```
a single loose heap of face-up cards with painted pictures, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no letters, numbers, card suits, playing cards, fire, flames, embers, torches
```

`icon-deck.png`

```
a single tall stack of cards with dark red backs tied with a leather strap, game icon, centred, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1 --no letters, numbers, card suits, playing cards, fire, flames, embers, torches
```
