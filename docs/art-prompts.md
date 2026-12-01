# Art prompts

Your own pictures become a new set of visuals in the game, selectable from the Visuals menu beside the built-in looks.
Make a folder under `art/` (for example `art/midjourney/`; its name is what the menu shows), save each picture there under
the file name given here, and run `python3 scripts/art/build_art.py <wesnoth images folder>` then `npm run build`.
Pictures you have not made yet keep their Wesnoth art in that set, so you can go a few at a time.

**Keeping one style.** Every prompt ends with the same style line. For a tighter match, make one picture you love first and
pass it as a style reference on all the others (in Midjourney, `--sref` followed by its link).

**Fewer pastes.** Each section has grouped prompts in curly braces. On Midjourney plans with permutation prompts, one paste
starts a job for every option in the braces, in the order listed in the table under it. Without that feature, paste the
single prompts from the table.

Style line: `hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style`

## Heroes

Aspect ratio 1:1. Save as `hero-NAME.png` (JPG and WebP also work).

```
portrait of {a crimson-cloaked blade dancer woman with flame-red hair holding twin curved knives, a stern knight in blue steel plate armour with a greatsword and a tower shield, a noble green-scaled dragonfolk mage with golden wings and a glowing staff, a silver-haired elf lord in white and gold robes holding a staff of light, a weathered huntress in a grey wolf pelt hood with a spear and a hawk on her arm, a hulking orc shaman with tusks and bone charms holding a skull-topped staff, a broad bearded druid crowned with antlers in a moss-green cloak with a gnarled staff}, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

| File | Single prompt |
| --- | --- |
| `hero-Arythea.png` | portrait of a crimson-cloaked blade dancer woman with flame-red hair holding twin curved knives, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, [style line] --ar 1:1 |
| `hero-Tovak.png` | portrait of a stern knight in blue steel plate armour with a greatsword and a tower shield, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, [style line] --ar 1:1 |
| `hero-Goldyx.png` | portrait of a noble green-scaled dragonfolk mage with golden wings and a glowing staff, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, [style line] --ar 1:1 |
| `hero-Norowas.png` | portrait of a silver-haired elf lord in white and gold robes holding a staff of light, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, [style line] --ar 1:1 |
| `hero-Wolfhawk.png` | portrait of a weathered huntress in a grey wolf pelt hood with a spear and a hawk on her arm, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, [style line] --ar 1:1 |
| `hero-Krang.png` | portrait of a hulking orc shaman with tusks and bone charms holding a skull-topped staff, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, [style line] --ar 1:1 |
| `hero-Braevalar.png` | portrait of a broad bearded druid crowned with antlers in a moss-green cloak with a gnarled staff, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop, [style line] --ar 1:1 |

## Enemies

Aspect ratio 1:1. Save as `enemy-NAME.png` (JPG and WebP also work).

```
portrait of {a sneaking orc raider with daggers, a goblin sapper with a pick and a lantern, a hunched swamp witch with glowing green eyes, an orc riding a snarling dire wolf, an orc brute in heavy iron armour, an orc warlock in a skull mask conjuring purple fire, a keep guard aiming a heavy crossbow, a stout halberdier in steel armour, a veteran swordsman with sword and shield, a stone golem with glowing amber runes}, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

```
portrait of {a hooded battle monk with a quarterstaff, a sly illusionist in violet robes among mirror images, a white-bearded mage casting shards of ice, a golem of jagged blue ice, a red-robed mage wreathed in flame, a golem of cracked black rock with molten veins, a raging minotaur with a great axe, a winged stone gargoyle with glowing eyes, a serpent-haired gorgon with a bow, a giant pale worm with a ring of teeth bursting from the earth}, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

```
portrait of {a snarling werewolf under moonlight, an elite soldier in frost-covered armour with an ice lance, an elite soldier in bronze armour with a fire cannon, a royal guardian in white and gold plate with a greatsword, an archmage in white and gold robes with crackling violet magic, a moss-green swamp dragon rising from mire, a red dragon breathing fire, a pale blue ice dragon breathing frost, a majestic purple and gold elder dragon}, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

| File | Single prompt |
| --- | --- |
| `enemy-prowlers.png` | portrait of a sneaking orc raider with daggers, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-diggers.png` | portrait of a goblin sapper with a pick and a lantern, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-cursed-hags.png` | portrait of a hunched swamp witch with glowing green eyes, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-wolf-riders.png` | portrait of an orc riding a snarling dire wolf, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-ironclads.png` | portrait of an orc brute in heavy iron armour, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-orc-summoners.png` | portrait of an orc warlock in a skull mask conjuring purple fire, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-crossbowmen.png` | portrait of a keep guard aiming a heavy crossbow, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-guardsmen.png` | portrait of a stout halberdier in steel armour, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-swordsmen.png` | portrait of a veteran swordsman with sword and shield, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-golems.png` | portrait of a stone golem with glowing amber runes, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-monks.png` | portrait of a hooded battle monk with a quarterstaff, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-illusionists.png` | portrait of a sly illusionist in violet robes among mirror images, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-ice-mages.png` | portrait of a white-bearded mage casting shards of ice, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-ice-golems.png` | portrait of a golem of jagged blue ice, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-fire-mages.png` | portrait of a red-robed mage wreathed in flame, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-fire-golems.png` | portrait of a golem of cracked black rock with molten veins, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-minotaur.png` | portrait of a raging minotaur with a great axe, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-gargoyle.png` | portrait of a winged stone gargoyle with glowing eyes, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-medusa.png` | portrait of a serpent-haired gorgon with a bow, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-crypt-worm.png` | portrait of a giant pale worm with a ring of teeth bursting from the earth, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-werewolf.png` | portrait of a snarling werewolf under moonlight, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-freezers.png` | portrait of an elite soldier in frost-covered armour with an ice lance, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-gunners.png` | portrait of an elite soldier in bronze armour with a fire cannon, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-altem-guardsmen.png` | portrait of a royal guardian in white and gold plate with a greatsword, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-altem-mages.png` | portrait of an archmage in white and gold robes with crackling violet magic, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-swamp-dragon.png` | portrait of a moss-green swamp dragon rising from mire, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-fire-dragon.png` | portrait of a red dragon breathing fire, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-ice-dragon.png` | portrait of a pale blue ice dragon breathing frost, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |
| `enemy-high-dragon.png` | portrait of a majestic purple and gold elder dragon, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop, [style line] --ar 1:1 |

## Units

Aspect ratio 16:9. Save as `unit-NAME.png` (JPG and WebP also work).

```
{village militia with pitchforks, woodland rangers with longbows, village healers with herb pouches and flasks, town crossbowmen in red-brown tabards on a wall, town guardsmen with spears and shields, town swordsmen in chain mail, stone guardian golems at a gate, illusionists in violet robes conjuring lights, warrior monks in red capes with flaming fists, warrior monks in pale blue robes with frost on their staffs}, two or three figures, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{fierce monks with heavy maces, fire golems of molten rock, ice golems of blue crystal, fire mages hurling fireballs, ice mages raising walls of ice, bronze-armoured gunners with fire cannons, frost-armoured soldiers with ice lances, a wooden siege catapult with its crew, white and gold archmages casting a great spell, white and gold royal guardians with tower shields}, two or three figures, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

| File | Single prompt |
| --- | --- |
| `unit-peasants.png` | village militia with pitchforks, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-foresters.png` | woodland rangers with longbows, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-herbalists.png` | village healers with herb pouches and flasks, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-utem-crossbowmen.png` | town crossbowmen in red-brown tabards on a wall, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-utem-guardsmen.png` | town guardsmen with spears and shields, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-utem-swordsmen.png` | town swordsmen in chain mail, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-guardian-golems.png` | stone guardian golems at a gate, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-illusionists.png` | illusionists in violet robes conjuring lights, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-red-cape-monks.png` | warrior monks in red capes with flaming fists, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-northern-monks.png` | warrior monks in pale blue robes with frost on their staffs, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-savage-monks.png` | fierce monks with heavy maces, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-fire-golems.png` | fire golems of molten rock, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-ice-golems.png` | ice golems of blue crystal, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-fire-mages.png` | fire mages hurling fireballs, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-ice-mages.png` | ice mages raising walls of ice, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-amotep-gunners.png` | bronze-armoured gunners with fire cannons, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-amotep-freezers.png` | frost-armoured soldiers with ice lances, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-catapults.png` | a wooden siege catapult with its crew, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-altem-mages.png` | white and gold archmages casting a great spell, two or three figures, wide scene, [style line] --ar 16:9 |
| `unit-altem-guardians.png` | white and gold royal guardians with tower shields, two or three figures, wide scene, [style line] --ar 16:9 |

## Basic and hero cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

```
{travellers marching along a mountain road at dawn, a tireless runner crossing rough country, a rider galloping at full speed with a bow, a furious warrior mid-swing with a blazing sword, a soldier bracing behind a battered shield, a healer resting in a sunlit forest glade, a noble sealing an oath over a scroll, an armoured fist slamming a table before frightened villagers, a hand closing around a glowing mana crystal, raw magic streaming from a glowing well into open hands}, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{a mage in deep focus with glowing eyes, a rogue fighting with a chair leg and a pot lid, a blade dancer switching between knives and a bow in one motion, a knight standing unmoved in a blizzard, a dragonfolk mage gathering green energy between clawed hands, an elf lord bowing gracefully in a royal court, a huntress dodging an arrow and loosing her own, a huntress and her wolf running through the night, an orc shaman tearing a crystal from the earth, an orc shaman forcing soldiers to kneel}, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{a druid merging with roots and stone, a hidden forest path opening before a druid, a bloodied bandage and a broken sword}, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

| File | Single prompt |
| --- | --- |
| `card-march.png` | travellers marching along a mountain road at dawn, wide scene, [style line] --ar 16:9 |
| `card-stamina.png` | a tireless runner crossing rough country, wide scene, [style line] --ar 16:9 |
| `card-swiftness.png` | a rider galloping at full speed with a bow, wide scene, [style line] --ar 16:9 |
| `card-rage.png` | a furious warrior mid-swing with a blazing sword, wide scene, [style line] --ar 16:9 |
| `card-determination.png` | a soldier bracing behind a battered shield, wide scene, [style line] --ar 16:9 |
| `card-tranquility.png` | a healer resting in a sunlit forest glade, wide scene, [style line] --ar 16:9 |
| `card-promise.png` | a noble sealing an oath over a scroll, wide scene, [style line] --ar 16:9 |
| `card-threaten.png` | an armoured fist slamming a table before frightened villagers, wide scene, [style line] --ar 16:9 |
| `card-crystallize.png` | a hand closing around a glowing mana crystal, wide scene, [style line] --ar 16:9 |
| `card-mana-draw.png` | raw magic streaming from a glowing well into open hands, wide scene, [style line] --ar 16:9 |
| `card-concentration.png` | a mage in deep focus with glowing eyes, wide scene, [style line] --ar 16:9 |
| `card-improvisation.png` | a rogue fighting with a chair leg and a pot lid, wide scene, [style line] --ar 16:9 |
| `card-battle-versatility.png` | a blade dancer switching between knives and a bow in one motion, wide scene, [style line] --ar 16:9 |
| `card-cold-toughness.png` | a knight standing unmoved in a blizzard, wide scene, [style line] --ar 16:9 |
| `card-will-focus.png` | a dragonfolk mage gathering green energy between clawed hands, wide scene, [style line] --ar 16:9 |
| `card-noble-manners.png` | an elf lord bowing gracefully in a royal court, wide scene, [style line] --ar 16:9 |
| `card-swift-reflexes.png` | a huntress dodging an arrow and loosing her own, wide scene, [style line] --ar 16:9 |
| `card-tirelessness.png` | a huntress and her wolf running through the night, wide scene, [style line] --ar 16:9 |
| `card-savage-harvesting.png` | an orc shaman tearing a crystal from the earth, wide scene, [style line] --ar 16:9 |
| `card-ruthless-coercion.png` | an orc shaman forcing soldiers to kneel, wide scene, [style line] --ar 16:9 |
| `card-one-with-the-land.png` | a druid merging with roots and stone, wide scene, [style line] --ar 16:9 |
| `card-druidic-paths.png` | a hidden forest path opening before a druid, wide scene, [style line] --ar 16:9 |
| `card-wound.png` | a bloodied bandage and a broken sword, wide scene, [style line] --ar 16:9 |

## Advanced Action cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

```
{a bolt of fire streaking from a mage's hand, a berserker roaring in war paint, a dark knight looming over cowering foes, a dark altar with a chalice of glowing red liquid, a spellbook crumbling into glowing motes, a spear of ice flying through frozen air, a shimmering shield of ice blocking a blow, a bridge of ice forming across a lake, four swirling streams of red blue green and white magic, a soldier marching to a drummer's steady beat}, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{a mage juggling floating crystals of many colours, a lightning-fast arrow of white light, an acrobatic duelist leaping between enemies, a bard playing a harp as wind lifts travellers, a storyteller by a campfire with ghostly heroes above, envoys feasting together under banners, a storm cloud raining coloured crystals, a scholar studying glowing tomes in a library, a boulder wreathed in green magic smashing a wall, a traveller on a healing forest trail}, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{a scout reading a map at a mountain pass, wounds closing under green healing light, a healer rushing to a fallen soldier, archers hidden in undergrowth above a road, soldiers charging headlong into a burning battlefield behind their captain, a warrior unleashing one overwhelming strike in a burst of red energy, a young mage drawing a spell out of a floating open spellbook, a veteran drilling recruits with wooden swords in a courtyard}, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

| File | Single prompt |
| --- | --- |
| `card-fire-bolt.png` | a bolt of fire streaking from a mage's hand, wide scene, [style line] --ar 16:9 |
| `card-blood-rage.png` | a berserker roaring in war paint, wide scene, [style line] --ar 16:9 |
| `card-intimidate.png` | a dark knight looming over cowering foes, wide scene, [style line] --ar 16:9 |
| `card-blood-ritual.png` | a dark altar with a chalice of glowing red liquid, wide scene, [style line] --ar 16:9 |
| `card-decompose.png` | a spellbook crumbling into glowing motes, wide scene, [style line] --ar 16:9 |
| `card-ice-bolt.png` | a spear of ice flying through frozen air, wide scene, [style line] --ar 16:9 |
| `card-ice-shield.png` | a shimmering shield of ice blocking a blow, wide scene, [style line] --ar 16:9 |
| `card-frost-bridge.png` | a bridge of ice forming across a lake, wide scene, [style line] --ar 16:9 |
| `card-pure-magic.png` | four swirling streams of red blue green and white magic, wide scene, [style line] --ar 16:9 |
| `card-steady-tempo.png` | a soldier marching to a drummer's steady beat, wide scene, [style line] --ar 16:9 |
| `card-crystal-mastery.png` | a mage juggling floating crystals of many colours, wide scene, [style line] --ar 16:9 |
| `card-swift-bolt.png` | a lightning-fast arrow of white light, wide scene, [style line] --ar 16:9 |
| `card-agility.png` | an acrobatic duelist leaping between enemies, wide scene, [style line] --ar 16:9 |
| `card-song-of-wind.png` | a bard playing a harp as wind lifts travellers, wide scene, [style line] --ar 16:9 |
| `card-heroic-tale.png` | a storyteller by a campfire with ghostly heroes above, wide scene, [style line] --ar 16:9 |
| `card-diplomacy.png` | envoys feasting together under banners, wide scene, [style line] --ar 16:9 |
| `card-mana-storm.png` | a storm cloud raining coloured crystals, wide scene, [style line] --ar 16:9 |
| `card-learning.png` | a scholar studying glowing tomes in a library, wide scene, [style line] --ar 16:9 |
| `card-crushing-bolt.png` | a boulder wreathed in green magic smashing a wall, wide scene, [style line] --ar 16:9 |
| `card-refreshing-walk.png` | a traveller on a healing forest trail, wide scene, [style line] --ar 16:9 |
| `card-path-finding.png` | a scout reading a map at a mountain pass, wide scene, [style line] --ar 16:9 |
| `card-regeneration.png` | wounds closing under green healing light, wide scene, [style line] --ar 16:9 |
| `card-in-need.png` | a healer rushing to a fallen soldier, wide scene, [style line] --ar 16:9 |
| `card-ambush.png` | archers hidden in undergrowth above a road, wide scene, [style line] --ar 16:9 |
| `card-into-the-heat.png` | soldiers charging headlong into a burning battlefield behind their captain, wide scene, [style line] --ar 16:9 |
| `card-maximal-effect.png` | a warrior unleashing one overwhelming strike in a burst of red energy, wide scene, [style line] --ar 16:9 |
| `card-magic-talent.png` | a young mage drawing a spell out of a floating open spellbook, wide scene, [style line] --ar 16:9 |
| `card-training.png` | a veteran drilling recruits with wooden swords in a courtyard, wide scene, [style line] --ar 16:9 |

## Spell cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

```
{a huge fireball exploding over a battlefield, a wall of flame rising before charging enemies, a warrior behind a shield of fire, a castle wall shattering under a spell, a blizzard summoned by a mage, a bolt of pure blue energy, a warrior frozen in a block of ice, a beam of light revealing a hidden enemy's weakness, a whirlwind lifting an armoured knight, the earth splitting under a fortress}, arcane and dramatic, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{a radiant healing light over a wounded army, a mage stepping through a shimmering fold in the air to a distant hillside, a traveller carried over mountains on great wings of wind, a glowing horn call gathering soldiers to a banner, a tunnel of roots and earth opening beneath a traveller, a mage meditating cross-legged as cards of light circle around}, arcane and dramatic, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

| File | Single prompt |
| --- | --- |
| `card-fireball.png` | a huge fireball exploding over a battlefield, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-flame-wall.png` | a wall of flame rising before charging enemies, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-burning-shield.png` | a warrior behind a shield of fire, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-demolish.png` | a castle wall shattering under a spell, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-snowstorm.png` | a blizzard summoned by a mage, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-mana-bolt.png` | a bolt of pure blue energy, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-chill.png` | a warrior frozen in a block of ice, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-expose.png` | a beam of light revealing a hidden enemy's weakness, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-whirlwind.png` | a whirlwind lifting an armoured knight, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-tremor.png` | the earth splitting under a fortress, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-restoration.png` | a radiant healing light over a wounded army, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-space-bending.png` | a mage stepping through a shimmering fold in the air to a distant hillside, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-wings-of-wind.png` | a traveller carried over mountains on great wings of wind, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-call-to-arms.png` | a glowing horn call gathering soldiers to a banner, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-underground-travel.png` | a tunnel of roots and earth opening beneath a traveller, arcane and dramatic, wide scene, [style line] --ar 16:9 |
| `card-meditation.png` | a mage meditating cross-legged as cards of light circle around, arcane and dramatic, wide scene, [style line] --ar 16:9 |

## Artifact cards

Aspect ratio 16:9. Save as `card-NAME.png` (JPG and WebP also work).

```
{a gold ring with a blazing ruby, a silver ring with a deep sapphire, a platinum ring with a brilliant diamond, a gold ring with a bright emerald, an ancient carved war horn glowing red, a golden grail overflowing with light, a leather bag spilling gold coins, a velvet pouch spilling coloured gems, a shining golden sun amulet, a black moon amulet with a violet glow} resting on a stone pedestal in a treasure vault, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

```
{a golden war banner embroidered with a sun, a tattered black war banner bearing a skull, a blue and silver war banner bearing a shield, a crimson war banner bearing a lion, a shining longsword with a winged golden hilt, an ancient leather-bound tome with a glowing eye on its cover} resting on a stone pedestal in a treasure vault, wide scene, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 16:9
```

| File | Single prompt |
| --- | --- |
| `card-ruby-ring.png` | a gold ring with a blazing ruby resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-sapphire-ring.png` | a silver ring with a deep sapphire resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-diamond-ring.png` | a platinum ring with a brilliant diamond resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-emerald-ring.png` | a gold ring with a bright emerald resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-horn-of-wrath.png` | an ancient carved war horn glowing red resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-golden-grail.png` | a golden grail overflowing with light resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-endless-bag-of-gold.png` | a leather bag spilling gold coins resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-endless-gem-pouch.png` | a velvet pouch spilling coloured gems resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-amulet-of-the-sun.png` | a shining golden sun amulet resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-amulet-of-darkness.png` | a black moon amulet with a violet glow resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-banner-of-glory.png` | a golden war banner embroidered with a sun resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-banner-of-fear.png` | a tattered black war banner bearing a skull resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-banner-of-protection.png` | a blue and silver war banner bearing a shield resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-banner-of-courage.png` | a crimson war banner bearing a lion resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-sword-of-justice.png` | a shining longsword with a winged golden hilt resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |
| `card-book-of-wisdom.png` | an ancient leather-bound tome with a glowing eye on its cover resting on a stone pedestal in a treasure vault, wide scene, [style line] --ar 16:9 |

## Terrain

Aspect ratio 1:1. Save as `terrain-NAME.png` (JPG and WebP also work).

```
top-down view of {lush green meadow grass, rolling grassy hills with rocky outcrops, a dense pine and oak forest canopy, cracked barren earth with dead trees and bones, golden sand dunes, murky swamp water with reeds and lily pads, deep clear blue lake water, snow-capped rocky mountain peaks}, game map terrain filling the whole frame, no horizon, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

| File | Single prompt |
| --- | --- |
| `terrain-plains.png` | top-down view of lush green meadow grass, game map terrain filling the whole frame, no horizon, [style line] --ar 1:1 |
| `terrain-hills.png` | top-down view of rolling grassy hills with rocky outcrops, game map terrain filling the whole frame, no horizon, [style line] --ar 1:1 |
| `terrain-forest.png` | top-down view of a dense pine and oak forest canopy, game map terrain filling the whole frame, no horizon, [style line] --ar 1:1 |
| `terrain-wasteland.png` | top-down view of cracked barren earth with dead trees and bones, game map terrain filling the whole frame, no horizon, [style line] --ar 1:1 |
| `terrain-desert.png` | top-down view of golden sand dunes, game map terrain filling the whole frame, no horizon, [style line] --ar 1:1 |
| `terrain-swamp.png` | top-down view of murky swamp water with reeds and lily pads, game map terrain filling the whole frame, no horizon, [style line] --ar 1:1 |
| `terrain-lake.png` | top-down view of deep clear blue lake water, game map terrain filling the whole frame, no horizon, [style line] --ar 1:1 |
| `terrain-mountain.png` | top-down view of snow-capped rocky mountain peaks, game map terrain filling the whole frame, no horizon, [style line] --ar 1:1 |

For variety, save several per terrain as `terrain-plains-1.png`, `terrain-plains-2.png` and so on; the map mixes them.

## Sites

Aspect ratio 1:1. Save as `site-NAME.png` (JPG and WebP also work).

```
top-down three-quarter view of {a glowing magic portal in a ring of standing stones on grass, a small thatched village among fields, a walled stone monastery with a chapel, a magical forest glade with glowing mushrooms and fireflies, a mine entrance in a hillside with glowing crystals, a stone keep with towers and a gate, a tall wizard's tower crackling with magic, a monster den cave mouth littered with bones, a nest of monstrous eggs in a rocky hollow, a stairway descending into a dark dungeon}, centred, game map tile filling the whole frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

```
top-down three-quarter view of {an ancient stone tomb with a dragon carving, overgrown ancient ruins with broken columns, a walled fantasy city with red roofs and banners, a walled fantasy city with blue roofs and banners, a walled fantasy city with green roofs and banners, a walled fantasy city with white marble towers and banners}, centred, game map tile filling the whole frame, hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style --ar 1:1
```

| File | Single prompt |
| --- | --- |
| `site-portal.png` | top-down three-quarter view of a glowing magic portal in a ring of standing stones on grass, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-village.png` | top-down three-quarter view of a small thatched village among fields, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-monastery.png` | top-down three-quarter view of a walled stone monastery with a chapel, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-glade.png` | top-down three-quarter view of a magical forest glade with glowing mushrooms and fireflies, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-mine.png` | top-down three-quarter view of a mine entrance in a hillside with glowing crystals, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-keep.png` | top-down three-quarter view of a stone keep with towers and a gate, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-mageTower.png` | top-down three-quarter view of a tall wizard's tower crackling with magic, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-den.png` | top-down three-quarter view of a monster den cave mouth littered with bones, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-spawningGrounds.png` | top-down three-quarter view of a nest of monstrous eggs in a rocky hollow, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-dungeon.png` | top-down three-quarter view of a stairway descending into a dark dungeon, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-tomb.png` | top-down three-quarter view of an ancient stone tomb with a dragon carving, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-ruins.png` | top-down three-quarter view of overgrown ancient ruins with broken columns, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-city-red.png` | top-down three-quarter view of a walled fantasy city with red roofs and banners, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-city-blue.png` | top-down three-quarter view of a walled fantasy city with blue roofs and banners, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-city-green.png` | top-down three-quarter view of a walled fantasy city with green roofs and banners, centred, game map tile filling the whole frame, [style line] --ar 1:1 |
| `site-city-white.png` | top-down three-quarter view of a walled fantasy city with white marble towers and banners, centred, game map tile filling the whole frame, [style line] --ar 1:1 |

163 pictures in all.
