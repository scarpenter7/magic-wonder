#!/usr/bin/env python3
"""Writes docs/art-prompts.md: what to ask an image generator for, and what to call each result."""
import os

STYLE = 'hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style'
SECTIONS = [
    ('Heroes', 'hero', '1:1', 'portrait of {}, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop', {
        'Arythea': 'a crimson-cloaked blade dancer woman with flame-red hair holding twin curved knives',
        'Tovak': 'a stern knight in blue steel plate armour with a greatsword and a tower shield',
        'Goldyx': 'a noble green-scaled dragonfolk mage with golden wings and a glowing staff',
        'Norowas': 'a silver-haired elf lord in white and gold robes holding a staff of light',
        'Wolfhawk': 'a weathered huntress in a grey wolf pelt hood with a spear and a hawk on her arm',
        'Krang': 'a hulking orc shaman with tusks and bone charms holding a skull-topped staff',
        'Braevalar': 'a broad bearded druid crowned with antlers in a moss-green cloak with a gnarled staff',
    }),
    ('Enemies', 'enemy', '1:1', 'portrait of {}, seen from the waist up, head near the top of the frame, menacing, simple dark painted backdrop', {
        'prowlers': 'a sneaking orc raider with daggers', 'diggers': 'a goblin sapper with a pick and a lantern', 'cursed-hags': 'a hunched swamp witch with glowing green eyes',
        'wolf-riders': 'an orc riding a snarling dire wolf', 'ironclads': 'an orc brute in heavy iron armour', 'orc-summoners': 'an orc warlock in a skull mask conjuring purple fire',
        'crossbowmen': 'a keep guard aiming a heavy crossbow', 'guardsmen': 'a stout halberdier in steel armour', 'swordsmen': 'a veteran swordsman with sword and shield',
        'golems': 'a stone golem with glowing amber runes', 'monks': 'a hooded battle monk with a quarterstaff', 'illusionists': 'a sly illusionist in violet robes among mirror images',
        'ice-mages': 'a white-bearded mage casting shards of ice', 'ice-golems': 'a golem of jagged blue ice', 'fire-mages': 'a red-robed mage wreathed in flame',
        'fire-golems': 'a golem of cracked black rock with molten veins', 'minotaur': 'a raging minotaur with a great axe', 'gargoyle': 'a winged stone gargoyle with glowing eyes',
        'medusa': 'a serpent-haired gorgon with a bow', 'crypt-worm': 'a giant pale worm with a ring of teeth bursting from the earth', 'werewolf': 'a snarling werewolf under moonlight',
        'freezers': 'an elite soldier in frost-covered armour with an ice lance', 'gunners': 'an elite soldier in bronze armour with a fire cannon',
        'altem-guardsmen': 'a royal guardian in white and gold plate with a greatsword', 'altem-mages': 'an archmage in white and gold robes with crackling violet magic',
        'swamp-dragon': 'a moss-green swamp dragon rising from mire', 'fire-dragon': 'a red dragon breathing fire', 'ice-dragon': 'a pale blue ice dragon breathing frost',
        'high-dragon': 'a majestic purple and gold elder dragon',
    }),
    ('Units', 'unit', '16:9', '{}, two or three figures, wide scene', {
        'peasants': 'village militia with pitchforks', 'foresters': 'woodland rangers with longbows', 'herbalists': 'village healers with herb pouches and flasks',
        'utem-crossbowmen': 'town crossbowmen in red-brown tabards on a wall', 'utem-guardsmen': 'town guardsmen with spears and shields', 'utem-swordsmen': 'town swordsmen in chain mail',
        'guardian-golems': 'stone guardian golems at a gate', 'illusionists': 'illusionists in violet robes conjuring lights', 'red-cape-monks': 'warrior monks in red capes with flaming fists',
        'northern-monks': 'warrior monks in pale blue robes with frost on their staffs', 'savage-monks': 'fierce monks with heavy maces', 'fire-golems': 'fire golems of molten rock',
        'ice-golems': 'ice golems of blue crystal', 'fire-mages': 'fire mages hurling fireballs', 'ice-mages': 'ice mages raising walls of ice',
        'amotep-gunners': 'bronze-armoured gunners with fire cannons', 'amotep-freezers': 'frost-armoured soldiers with ice lances', 'catapults': 'a wooden siege catapult with its crew',
        'altem-mages': 'white and gold archmages casting a great spell', 'altem-guardians': 'white and gold royal guardians with tower shields',
    }),
    ('Basic and hero cards', 'card', '16:9', '{}, wide scene', {
        'march': 'travellers marching along a mountain road at dawn', 'stamina': 'a tireless runner crossing rough country', 'swiftness': 'a rider galloping at full speed with a bow',
        'rage': 'a furious warrior mid-swing with a blazing sword', 'determination': 'a soldier bracing behind a battered shield', 'tranquility': 'a healer resting in a sunlit forest glade',
        'promise': 'a noble sealing an oath over a scroll', 'threaten': 'an armoured fist slamming a table before frightened villagers', 'crystallize': 'a hand closing around a glowing mana crystal',
        'mana-draw': 'raw magic streaming from a glowing well into open hands', 'concentration': 'a mage in deep focus with glowing eyes', 'improvisation': 'a rogue fighting with a chair leg and a pot lid',
        'battle-versatility': 'a blade dancer switching between knives and a bow in one motion', 'cold-toughness': 'a knight standing unmoved in a blizzard',
        'will-focus': 'a dragonfolk mage gathering green energy between clawed hands', 'noble-manners': 'an elf lord bowing gracefully in a royal court',
        'swift-reflexes': 'a huntress dodging an arrow and loosing her own', 'tirelessness': 'a huntress and her wolf running through the night',
        'savage-harvesting': 'an orc shaman tearing a crystal from the earth', 'ruthless-coercion': 'an orc shaman forcing soldiers to kneel',
        'one-with-the-land': 'a druid merging with roots and stone', 'druidic-paths': 'a hidden forest path opening before a druid', 'wound': 'a bloodied bandage and a broken sword',
    }),
    ('Advanced Action cards', 'card', '16:9', '{}, wide scene', {
        'fire-bolt': "a bolt of fire streaking from a mage's hand", 'blood-rage': 'a berserker roaring in war paint', 'intimidate': 'a dark knight looming over cowering foes',
        'blood-ritual': 'a dark altar with a chalice of glowing red liquid', 'decompose': 'a spellbook crumbling into glowing motes', 'ice-bolt': 'a spear of ice flying through frozen air',
        'ice-shield': 'a shimmering shield of ice blocking a blow', 'frost-bridge': 'a bridge of ice forming across a lake', 'pure-magic': 'four swirling streams of red blue green and white magic',
        'steady-tempo': "a soldier marching to a drummer's steady beat", 'crystal-mastery': 'a mage juggling floating crystals of many colours', 'swift-bolt': 'a lightning-fast arrow of white light',
        'agility': 'an acrobatic duelist leaping between enemies', 'song-of-wind': 'a bard playing a harp as wind lifts travellers', 'heroic-tale': 'a storyteller by a campfire with ghostly heroes above',
        'diplomacy': 'envoys feasting together under banners', 'mana-storm': 'a storm cloud raining coloured crystals', 'learning': 'a scholar studying glowing tomes in a library',
        'crushing-bolt': 'a boulder wreathed in green magic smashing a wall', 'refreshing-walk': 'a traveller on a healing forest trail', 'path-finding': 'a scout reading a map at a mountain pass',
        'regeneration': 'wounds closing under green healing light', 'in-need': 'a healer rushing to a fallen soldier', 'ambush': 'archers hidden in undergrowth above a road',
        'into-the-heat': 'soldiers charging headlong into a burning battlefield behind their captain', 'maximal-effect': 'a warrior unleashing one overwhelming strike in a burst of red energy',
        'magic-talent': 'a young mage drawing a spell out of a floating open spellbook', 'training': 'a veteran drilling recruits with wooden swords in a courtyard',
    }),
    ('Spell cards', 'card', '16:9', '{}, arcane and dramatic, wide scene', {
        'fireball': 'a huge fireball exploding over a battlefield', 'flame-wall': 'a wall of flame rising before charging enemies', 'burning-shield': 'a warrior behind a shield of fire',
        'demolish': 'a castle wall shattering under a spell', 'snowstorm': 'a blizzard summoned by a mage', 'mana-bolt': 'a bolt of pure blue energy', 'chill': 'a warrior frozen in a block of ice',
        'expose': "a beam of light revealing a hidden enemy's weakness", 'whirlwind': 'a whirlwind lifting an armoured knight', 'tremor': 'the earth splitting under a fortress',
        'restoration': 'a radiant healing light over a wounded army',
        'space-bending': 'a mage stepping through a shimmering fold in the air to a distant hillside', 'wings-of-wind': 'a traveller carried over mountains on great wings of wind',
        'call-to-arms': 'a glowing horn call gathering soldiers to a banner', 'underground-travel': 'a tunnel of roots and earth opening beneath a traveller',
        'meditation': 'a mage meditating cross-legged as cards of light circle around',
    }),
    ('Artifact cards', 'card', '16:9', '{} resting on a stone pedestal in a treasure vault, wide scene', {
        'ruby-ring': 'a gold ring with a blazing ruby', 'sapphire-ring': 'a silver ring with a deep sapphire', 'diamond-ring': 'a platinum ring with a brilliant diamond',
        'emerald-ring': 'a gold ring with a bright emerald', 'horn-of-wrath': 'an ancient carved war horn glowing red', 'golden-grail': 'a golden grail overflowing with light',
        'endless-bag-of-gold': 'a leather bag spilling gold coins', 'endless-gem-pouch': 'a velvet pouch spilling coloured gems', 'amulet-of-the-sun': 'a shining golden sun amulet',
        'amulet-of-darkness': 'a black moon amulet with a violet glow',
        'banner-of-glory': 'a golden war banner embroidered with a sun', 'banner-of-fear': 'a tattered black war banner bearing a skull',
        'banner-of-protection': 'a blue and silver war banner bearing a shield', 'banner-of-courage': 'a crimson war banner bearing a lion',
        'sword-of-justice': 'a shining longsword with a winged golden hilt', 'book-of-wisdom': 'an ancient leather-bound tome with a glowing eye on its cover',
    }),
    ('Terrain', 'terrain', '1:1', 'top-down view of {}, game map terrain filling the whole frame, no horizon', {
        'plains': 'lush green meadow grass', 'hills': 'rolling grassy hills with rocky outcrops', 'forest': 'a dense pine and oak forest canopy', 'wasteland': 'cracked barren earth with dead trees and bones',
        'desert': 'golden sand dunes', 'swamp': 'murky swamp water with reeds and lily pads', 'lake': 'deep clear blue lake water', 'mountain': 'snow-capped rocky mountain peaks',
    }),
    ('Sites', 'site', '1:1', 'top-down three-quarter view of {}, centred, game map tile filling the whole frame', {
        'portal': 'a glowing magic portal in a ring of standing stones on grass', 'village': 'a small thatched village among fields', 'monastery': 'a walled stone monastery with a chapel',
        'glade': 'a magical forest glade with glowing mushrooms and fireflies', 'mine': 'a mine entrance in a hillside with glowing crystals', 'keep': 'a stone keep with towers and a gate',
        'mageTower': "a tall wizard's tower crackling with magic", 'den': 'a monster den cave mouth littered with bones', 'spawningGrounds': 'a nest of monstrous eggs in a rocky hollow',
        'dungeon': 'a stairway descending into a dark dungeon', 'tomb': 'an ancient stone tomb with a dragon carving', 'ruins': 'overgrown ancient ruins with broken columns',
        'city-red': 'a walled fantasy city with red roofs and banners', 'city-blue': 'a walled fantasy city with blue roofs and banners', 'city-green': 'a walled fantasy city with green roofs and banners',
        'city-white': 'a walled fantasy city with white marble towers and banners',
    }),
]

out = ['# Art prompts', '',
       'Your own pictures become a new set of visuals in the game, selectable from the Visuals menu beside the built-in looks.',
       'Make a folder under `art/` (for example `art/midjourney/`; its name is what the menu shows), save each picture there under',
       'the file name given here, and run `python3 scripts/art/build_art.py <wesnoth images folder>` then `npm run build`.',
       'Pictures you have not made yet keep their Wesnoth art in that set, so you can go a few at a time.', '',
       '**Keeping one style.** Every prompt ends with the same style line. For a tighter match, make one picture you love first and',
       'pass it as a style reference on all the others (in Midjourney, `--sref` followed by its link).', '',
       '**Fewer pastes.** Each section has grouped prompts in curly braces. On Midjourney plans with permutation prompts, one paste',
       'starts a job for every option in the braces, in the order listed in the table under it. Without that feature, paste the',
       'single prompts from the table.', '',
       f'Style line: `{STYLE}`', '']
total = 0
for title, group, ar, frame, items in SECTIONS:
    out += [f'## {title}', '', f'Aspect ratio {ar}. Save as `{group}-NAME.png` (JPG and WebP also work).', '']
    names = list(items)
    for i in range(0, len(names), 10):
        chunk = names[i:i + 10]
        out += ['```', frame.format('{' + ', '.join(items[n].replace(',', '') for n in chunk) + '}') + f', {STYLE} --ar {ar}', '```', '']
    out += ['| File | Single prompt |', '| --- | --- |']
    for n in names:
        out.append(f'| `{group}-{n}.png` | {frame.format(items[n])}, [style line] --ar {ar} |')
        total += 1
    out.append('')
    if group == 'terrain':
        out += ['For variety, save several per terrain as `terrain-plains-1.png`, `terrain-plains-2.png` and so on; the map mixes them.', '']
out += [f'{total} pictures in all.', '']
path = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'art-prompts.md')
open(path, 'w').write('\n'.join(out))
print(total, 'prompts written')
