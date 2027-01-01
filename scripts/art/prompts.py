#!/usr/bin/env python3
"""
Writes docs/art-prompts.md and docs/art-prompts.html: what to ask an image generator for, and what to call
each result. The .html is the same list as a page with a Copy button on every prompt (prompts-page.html is its frame).

The list covers every component of the game, in five parts (see PARTS). After writing the doc the
script reads the game's own lists (heroes, cards, Units, enemies, Skills, tactics, terrain, sites)
from src/engine and reports anything there that has no prompt here, so the doc cannot fall behind.
"""
import json, os, re, sys

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
STYLE = 'hand-painted fantasy storybook illustration, rich oil-paint texture, warm dramatic lighting, detailed, cohesive art style'
PLAIN = 'hand-painted fantasy illustration, visible brushwork, rich colour, soft even light'
# Sections that do not take the shared style line. On mist, 'rich oil-paint texture, detailed' came out rough and photographic
# and 'warm dramatic lighting' fought the muted look, so unexplored land asks for smooth, blended fantasy painting instead.
SMOOTH = 'smooth fantasy concept painting, soft blended brushwork, gentle gradients, cohesive art style'
OWN_STYLE = {'Card backs': PLAIN, 'Unexplored land and sea': SMOOTH}
NO_REFERENCE = {'Card backs'}   # sections the page keeps your style reference off

SCENE = '{}, wide scene'
WORLD = 'medieval fantasy world, figures large in the foreground'
BASIC = '{}, ' + WORLD + ', weathered period clothing, grounded and unglamorous, low hazy natural light, muted earthy colours, atmospheric background'
HEROCARD = '{}, ' + WORLD + ', a practised personal knack, grounded and unshowy, low natural light, atmospheric background'
ADVANCED = '{}, ' + WORLD
SPELL = '{}, medieval fantasy world, magic lighting the whole scene'
TACTIC = '{}, ' + WORLD + ', atmospheric light'
# An Artifact is shown in someone's hands, so its size is set by the hand; a lone object on a pedestal comes out monumental.
ARTIFACT = '{}, true to size, close view, medieval fantasy world'
ENEMY = 'portrait of {}, seen from the waist up with both hands in view, head near the top of the frame, simple dark painted backdrop'
EMBLEM = 'round token emblem of {}, embossed, centred, simple dark painted backdrop'

# ------------------------------------------------------------------ part 1: the game shows these today

READY = [
    ('Heroes', 'hero', '1:1', 'portrait of {}, seen from the waist up, head near the top of the frame, facing the viewer, simple dark painted backdrop', {
        'Arythea': 'a crimson-cloaked blade dancer woman with flame-red hair holding twin curved knives',
        'Tovak': 'a stern knight in blue steel plate armour with a greatsword and a tower shield',
        'Goldyx': 'a noble green-scaled dragonfolk mage with golden wings and a glowing staff',
        'Norowas': 'a silver-haired elf lord in white and gold robes holding a staff of light',
        'Wolfhawk': 'a weathered huntress in a grey wolf pelt hood with a spear and a hawk on her arm',
        'Krang': 'a hulking orc shaman with tusks and bone charms holding a skull-topped staff',
        'Braevalar': 'a broad bearded druid crowned with antlers in a moss-green cloak with a gnarled staff',
    }),
    # Enemies are painted to match how hard they are to beat, in five rungs from the game's own numbers
    # (Fame for a win): orcs 2-4, keep 3-4, mage tower and dungeon 4-5, city 7-8, Draconum 7-9.
    # A seventh value on a section is extra Midjourney parameters for its prompts.
    ('Enemies: marauding orcs', 'enemy', '1:1', ENEMY.format('{}, shabby and underfed, crude patched gear, hunched posture, wary uncertain look, muted earthy colours'), {
        'prowlers': 'a scrawny orc scavenger in rags holding up a chipped dagger in plain view',
        'diggers': 'a small grimy goblin tunneller with a worn pick raised over one shoulder and a dim lantern',
        'cursed-hags': 'a frail hunched swamp hag in tattered shawls brandishing a crooked stick',
        'wolf-riders': 'a wiry orc scout on a lean mangy wolf holding a short spear upright',
        'ironclads': 'a stocky orc bruiser in dented scrap-iron plates with a heavy cleaver raised in plain view',
        'orc-summoners': 'a gaunt orc hedge-shaman in a cracked skull mask raising a bone wand that trails a wisp of purple smoke',
    }, 'Green tokens, the bottom rung (Fame 2 to 4): the first enemies a hero meets, and the easiest to beat. They should look like rabble, not champions.',
       '--no glowing eyes, magic aura, ornate armour'),
    ('Enemies: keep garrison', 'enemy', '1:1', ENEMY.format('{}, ordinary and workmanlike, plain well-worn gear, steady watchful look, muted steel and stone colours'), {
        'crossbowmen': 'a keep guard in a padded jack levelling a crossbow in plain view',
        'guardsmen': 'a stout guard in a plain steel cap and mail holding a halberd upright with its blade beside his head',
        'swordsmen': 'a seasoned swordsman in mail with a drawn sword held up and a scarred shield',
        'golems': 'a squat weathered stone golem with faint amber runes and heavy stone fists raised',
    }, 'Grey tokens, the second rung (Fame 3 to 4): competent everyday soldiers, a step above the orcs and nothing special.',
       '--no glowing eyes, magic aura, ornate armour'),
    ('Enemies: mage tower', 'enemy', '1:1', ENEMY.format('{}, skilled and dangerous, power held in check, cold confident presence'), {
        'monks': 'a lean hooded battle monk holding a quarterstaff across his chest', 'illusionists': 'a sly illusionist in violet robes with two faint mirror images and a slender wand raised',
        'ice-mages': 'a white-bearded mage raising a staff with shards of ice circling its tip', 'ice-golems': 'a golem of jagged blue ice with spiked fists raised',
        'fire-mages': 'a red-robed mage raising a staff with flame coiling around its tip', 'fire-golems': 'a golem of cracked black rock with molten veins and burning fists raised',
    }, 'Violet tokens, the middle rung (Fame 4 to 5): trained and clearly dangerous, with real magic but held in check.'),
    ('Enemies: dungeon monsters', 'enemy', '1:1', ENEMY.format('{}, a fearsome lone monster, powerful build, feral snarl, half in shadow'), {
        'minotaur': 'a heavy-set minotaur holding a notched great axe up in plain view', 'gargoyle': 'a crouching winged stone gargoyle with dimly glowing eyes and stone claws raised',
        'medusa': 'a serpent-haired gorgon drawing a bow with the arrow in plain view', 'crypt-worm': 'a giant pale worm with a ring of teeth bursting from the earth',
        'werewolf': 'a snarling werewolf under moonlight with claws bared and raised',
    }, 'Brown tokens, the middle rung beside the mage tower (Fame 4 to 5): frightening single monsters.'),
    ('Enemies: city garrison', 'enemy', '1:1', ENEMY.format('{}, an elite imperial champion, towering and immaculate, ornate and gleaming, radiating power, fearless commanding gaze, brilliant rim light'), {
        'freezers': 'an elite soldier in frost-covered plate holding a great ice lance upright in plain view wreathed in freezing mist',
        'gunners': 'an elite soldier in engraved bronze plate shouldering a massive fire cannon in plain view glowing at the muzzle',
        'altem-guardsmen': 'a towering royal guardian in white and gold plate holding a huge greatsword upright before him',
        'altem-mages': 'an archmage in white and gold robes raising a staff that crackles with violet fire and frost at once',
    }, 'White tokens, the fourth rung (Fame 7 to 8): the finest troops in the land, far beyond anything in a keep.'),
    ('Enemies: Draconum', 'enemy', '1:1', 'portrait of {}, a colossal ancient dragon, immense horned head and jaws filling the frame, overwhelming and terrifying, brilliant light, head near the top of the frame, simple dark painted backdrop', {
        'swamp-dragon': 'a huge moss-green swamp dragon rising from mire and dripping venom',
        'fire-dragon': 'an enormous red dragon breathing a torrent of fire',
        'ice-dragon': 'an enormous pale blue ice dragon breathing a storm of frost',
        'high-dragon': 'a majestic purple and gold elder dragon crowned with horns and wreathed in fire and frost',
    }, 'Red tokens, the top rung (Fame 7 to 9): the deadliest things on the map. Nothing else should look this big.'),
    # Units are painted to match their strength too, one rung for each level printed on the card (I to IV).
    ('Units: village folk', 'unit', '16:9', '{}, two or three figures, humble untrained common folk, patched homespun clothes, makeshift gear, earnest nervous faces, muted earthy colours, wide scene', {
        'peasants': 'nervous village farmers gripping pitchforks and a wood axe',
        'herbalists': 'gentle village healers carrying herb baskets and small flasks',
        'foresters': 'lean woodsmen in worn green cloaks with hunting bows in hand',
    }, 'Level I, the bottom rung (4, 3 and 5 Influence): whoever a village can spare. They should look brave rather than able.',
       '--no plate armour, glowing eyes, magic aura'),
    ('Units: regular troops', 'unit', '16:9', '{}, two or three figures, capable but ordinary, plain practical gear, steady and dependable, wide scene', {
        'utem-crossbowmen': 'town crossbowmen in red-brown tabards aiming crossbows from a wall',
        'utem-guardsmen': 'town guardsmen with spears held upright and plain shields',
        'utem-swordsmen': 'town swordsmen in chain mail with swords drawn',
        'guardian-golems': 'squat stone guardian golems with heavy fists standing at a gate',
        'illusionists': 'illusionists in violet robes conjuring small drifting lights',
        'red-cape-monks': 'warrior monks in red capes with small flames around their raised fists',
        'northern-monks': 'warrior monks in pale blue robes holding staffs rimed with frost',
        'savage-monks': 'fierce monks with heavy maces held ready',
    }, 'Level II, the second rung (5 to 7 Influence): trained soldiers and monks, solid and unremarkable.'),
    ('Units: elite troops', 'unit', '16:9', '{}, two or three figures, elite veterans, imposing and battle-hardened, fine heavy gear, formidable, striking light, wide scene', {
        'fire-golems': 'towering fire golems of molten rock with blazing fists raised',
        'ice-golems': 'towering ice golems of blue crystal with jagged fists raised',
        'fire-mages': 'battle mages in red hurling great fireballs from their staffs',
        'ice-mages': 'battle mages in blue raising their staffs to throw up walls of ice',
        'amotep-gunners': 'bronze-armoured gunners levelling heavy fire cannons',
        'amotep-freezers': 'frost-armoured soldiers with great ice lances lowered to charge',
        'catapults': 'a great wooden siege catapult loaded with a boulder and its crew',
    }, 'Level III, the third rung (8 to 9 Influence): the first Elite Units, clearly a class above the regulars.'),
    ('Units: Altem champions', 'unit', '16:9', '{}, two or three figures, the finest champions of the empire, towering and immaculate, ornate and gleaming, radiating power, brilliant light, wide scene', {
        'altem-mages': 'archmages in white and gold robes raising their staffs to cast one vast spell together',
        'altem-guardians': 'royal guardians in white and gold plate with tower shields locked and greatswords raised',
    }, 'Level IV, the top rung (12 and 11 Influence): found only in cities. Nothing a hero can recruit should look grander.'),
    # Cards climb in spectacle with their power: Basic Actions are everyday effort, a hero's own cards a personal
    # knack, Advanced Actions heroic feats, and Spells the grandest sight in the game.
    ('Basic Action cards', 'card', '16:9', BASIC, {
        'march': 'weary travellers trudging along a muddy country road', 'stamina': 'a weary courier in a worn tunic and boots running up a rough hillside track with a leather satchel',
        'swiftness': 'a cloaked scout on horseback cantering along a country path with a short bow in hand', 'rage': 'an angry foot soldier in a padded jack swinging a plain sword',
        'determination': 'a foot soldier in a kettle helm bracing behind a battered wooden shield', 'tranquility': 'a cloaked wanderer resting under an old oak with pack and walking staff beside him',
        'promise': 'a cloaked wanderer shaking hands with a village elder outside a thatched cottage', 'threaten': 'a mailed soldier slamming his fist on a table before uneasy villagers in a tavern',
        'crystallize': 'a weathered hand in a leather bracer holding a small rough crystal with a faint glow', 'mana-draw': 'a cloaked wanderer cupping a faint trickle of light from an old stone well',
        'concentration': 'a young robed apprentice frowning in concentration over an open book in a stone study', 'improvisation': 'a ragged rogue fighting with a chair leg and a pot lid in a tavern brawl',
        'wound': 'a bloodied linen bandage and a broken sword on a rough wooden table',
    }, 'The bottom rung: the cards every hero starts with. Plain effort by ordinary means, with nothing spectacular in the picture.',
       '--no modern clothing, sportswear, lightning, explosions, magic aura, ornate armour'),
    ('Hero cards', 'card', '16:9', HEROCARD, {
        'battle-versatility': 'a blade dancer switching between knives and a bow in one motion', 'cold-toughness': 'a knight standing unmoved in a blizzard',
        'will-focus': 'a dragonfolk mage gathering a small glow of green energy between clawed hands', 'noble-manners': 'an elf lord bowing gracefully in a royal court',
        'swift-reflexes': 'a huntress dodging an arrow and loosing her own', 'tirelessness': 'a huntress and her wolf running through the night',
        'savage-harvesting': 'an orc shaman prying a small crystal from the earth', 'ruthless-coercion': 'an orc shaman forcing soldiers to kneel',
        'one-with-the-land': 'a druid resting a hand on roots and stone as moss creeps up his arm', 'druidic-paths': 'a hidden forest path opening before a druid',
    }, 'Half a step up: the one or two starting cards that belong to a single hero. A practised knack, still a starting card.'),
    ('Advanced Action cards', 'card', '16:9', ADVANCED, {
        'fire-bolt': "a bolt of fire streaking from a mage's hand", 'blood-rage': 'a berserker roaring in war paint', 'intimidate': 'a knight in black armour looming over cowering foes',
        'blood-ritual': 'an altar with a chalice of red liquid', 'decompose': 'a spellbook crumbling into motes of light', 'ice-bolt': 'a spear of ice flying through the air',
        'ice-shield': 'a shield of ice blocking a blow', 'frost-bridge': 'a bridge of ice forming across a lake', 'pure-magic': 'four streams of red blue green and white magic',
        'steady-tempo': "a soldier marching to a drummer's beat", 'crystal-mastery': 'a mage juggling crystals of many colours', 'swift-bolt': 'an arrow of white light',
        'agility': 'a duelist leaping between enemies', 'song-of-wind': 'a bard playing a harp as wind lifts travellers', 'heroic-tale': 'a storyteller on a village green at dusk with the ghosts of heroes above',
        'diplomacy': 'envoys feasting together under banners', 'mana-storm': 'a storm cloud raining crystals', 'learning': 'a scholar studying tomes in a library',
        'crushing-bolt': 'a boulder wreathed in green magic smashing a wall', 'refreshing-walk': 'a cloaked wanderer on a forest path as green light mends his wounds', 'path-finding': 'a cloaked ranger reading a parchment map at a mountain pass',
        'regeneration': 'wounds closing under green light', 'in-need': 'a healer rushing to a fallen soldier', 'ambush': 'archers hidden in undergrowth above a road',
        'into-the-heat': 'a commander charging into flames with soldiers rallying behind',
        'maximal-effect': 'a mage pouring all his power into one blast',
        'magic-talent': 'an apprentice levitating spell scrolls',
        'training': 'a knight drilling a recruit with wooden swords in a castle courtyard',
    }, 'The third rung: cards a hero earns by levelling up. The prompts are kept lean: the subject carries the picture, and the Basic Actions are held down so these read as stronger.'),
    ('Spell cards', 'card', '16:9', SPELL, {
        'mana-meltdown': 'mana crystals cracking and melting into light',
        'mana-claim': 'a spectral hand seizing a blue crystal from a stone well',
        'mind-read': "a mage drawing thoughts like smoke from a rival's head",
        'energy-flow': 'streams of green energy flowing from one band of warriors to another',
        'fireball': 'a fireball exploding over a battlefield', 'flame-wall': 'a wall of flame rising before charging enemies', 'burning-shield': 'a warrior behind a shield of fire',
        'demolish': 'a castle wall shattering under a spell', 'snowstorm': 'a blizzard summoned by a mage', 'mana-bolt': 'a bolt of blue energy', 'chill': 'a warrior frozen in a block of ice',
        'expose': "a beam of light revealing an enemy's weakness", 'whirlwind': 'a whirlwind lifting a knight', 'tremor': 'the earth splitting under a fortress',
        'restoration': 'a healing light over a wounded army',
        'space-bending': 'a mage stepping through a fold in space between two hills',
        'wings-of-wind': 'a cloaked wanderer soaring over the land on wings of wind',
        'call-to-arms': 'a war banner summoning spectral soldiers to a hero',
        'underground-travel': 'a hero walking through a tunnel opening in the earth',
        'meditation': 'a mage meditating cross-legged as runes orbit around',
    }, 'The top rung. The prompts are kept lean here too: the Spell itself is the spectacle, lit by its own magic.'),
    ('Artifact cards', 'card', '16:9', ARTIFACT, {
        'ruby-ring': 'a hand wearing a gold ring set with a deep red ruby', 'sapphire-ring': 'a hand wearing a silver ring set with a deep blue sapphire', 'diamond-ring': 'a hand wearing a platinum ring set with a diamond',
        'emerald-ring': 'a hand wearing a gold ring set with a green emerald', 'horn-of-wrath': 'a carved war horn glowing red held in two hands', 'golden-grail': 'a golden grail filled with light held up in two hands',
        'endless-bag-of-gold': 'a hand tipping gold coins from a small leather bag onto a wooden table', 'endless-gem-pouch': 'a hand pouring coloured gems from a small velvet pouch into an open palm', 'amulet-of-the-sun': 'a golden sun amulet on a chain lying in an open palm',
        'amulet-of-darkness': 'a black moon amulet with a violet glow on a chain lying in an open palm',
        'banner-of-glory': 'a standard-bearer holding up a gold and white war banner on its pole',
        'banner-of-fear': 'a standard-bearer holding up a tattered black war banner with a skull emblem on its pole',
        'banner-of-protection': 'a standard-bearer holding up a blue and silver war banner with a shield emblem on its pole',
        'banner-of-courage': 'a standard-bearer holding up a red war banner with a lion emblem on its pole',
        'sword-of-justice': 'a silver longsword with a golden hilt shaped like a pair of scales held upright in a gauntleted hand',
        'book-of-wisdom': 'a leather tome with a glowing eye on its cover held in two hands',
    }),
]

# ------------------------------------------------------------------ part 2: the map

# The map is put together from parts (scripts/art/map_preview.py shows how): a ground texture for each terrain
# that repeats without a seam, and sites and terrain features painted alone on white, which cutout.py lifts
# off their backdrop so they can stand on any ground. Parameters before --no are kept as they are.
GROUND = 'seamless ground texture of {}, seen straight down from above, even all over'
ALONE = '{}, a single game map {} seen from above at a three-quarter angle, the whole of it in view with space all round, alone on a plain white backdrop, lit from the upper left'
MAP = [
    ('Terrain', 'terrain', '1:1', GROUND, {
        'plains': 'meadow grass with small wildflowers', 'hills': 'short dry grass and bare earth with pebbles', 'forest': 'forest floor of moss and fallen leaves',
        'wasteland': 'cracked barren earth', 'desert': 'rippled sand', 'swamp': 'murky green water with duckweed and mud',
        'lake': 'blue lake water with ripples', 'mountain': 'bare grey rock and scree with patches of snow',
    }, 'Ground only: the trees, peaks and hillocks are separate pictures (next section) set on top. `--tile` asks Midjourney for a picture whose '
       'edges meet. Save two or three of each as `terrain-plains-1`, `terrain-plains-2` and so on; pictures of one terrain should be close in colour.',
       '--tile --no horizon, sky, shadows, trees, buildings, people'),
    ('Terrain features', 'prop', '1:1', ALONE.format('{}', 'terrain feature'), {
        'forest-1': 'a clump of pine trees', 'forest-2': 'a clump of oak trees', 'forest-3': 'a clump of pines and oaks',
        'mountain-1': 'a snow-capped rocky peak', 'mountain-2': 'a pair of jagged snow-capped peaks',
        'hills-1': 'a grassy hillock with rocky outcrops', 'hills-2': 'two low grassy mounds',
        'swamp-1': 'a clump of reeds and a dead tree', 'wasteland-1': 'a dead tree among bones and rubble', 'desert-1': 'a sand dune with dry shrubs',
    }, 'What grows or rises on the ground: set on forest, mountain, hills, swamp, wasteland and desert spaces. The number lets a terrain have several, mixed across the map.',
       '--no landscape, horizon, sky, scenery, text'),
    ('Sites', 'site', '1:1', ALONE.format('{}', 'landmark'), {
        'portal': 'a ring of standing stones around a glowing magic portal', 'village': 'a cluster of thatched cottages', 'monastery': 'a walled stone monastery with a chapel',
        'glade': 'a ring of glowing mushrooms and flowers around a spring', 'mine': 'a timber-framed mine entrance in a rock outcrop with crystals', 'keep': 'a stone keep with towers and a gate',
        'mageTower': "a tall wizard's tower topped with a crystal", 'den': 'a cave mouth in a rock outcrop littered with bones', 'spawningGrounds': 'a large nest of ordinary pale speckled eggs with plain matte shells among rocks',
        'dungeon': 'a stone stairway descending into the ground through an iron gate', 'tomb': 'a stone tomb with a dragon carved on its door', 'ruins': 'ruins with broken columns overgrown with ivy',
        'city-red': 'a walled city with red roofs and banners', 'city-blue': 'a walled city with blue roofs and banners', 'city-green': 'a walled city with green roofs and banners',
        'city-white': 'a walled city of white marble towers with banners',
        'monastery-burned': 'the burned-out shell of a walled stone monastery with charred beams',
    }, 'Each is painted alone on white and lifted off it, so the same village can stand on plains, swamp or desert. One mine picture serves all four '
       'crystal mines: the game adds a crystal of the mine\'s colour beside it. `site-monastery-burned` is what a monastery turns into once a hero burns it.',
       '--no landscape, horizon, sky, scenery, text'),
]

# Cards in the box the game cannot play yet would go here, in a part of their own. Every card is in play today.
LATER = []

# ------------------------------------------------------------------ part 3: on screen today, drawn by the game itself

SLOTS = [
    ('Tactic cards', 'tactic', '16:9', TACTIC, {
        'early-bird': 'a lone hero setting out at first light as a songbird takes flight',
        'rethink': 'a commander sweeping old battle plans off a table to redraw the map',
        'mana-steal': "a thief's gloved hand lifting a glowing crystal from a stone well of magic",
        'planning': 'a strategist studying a map set with carved figures',
        'great-start': 'a hero bursting through open gates at a sprint in the morning sun',
        'the-right-moment': 'an archer holding a drawn bow as the last sand falls in an hourglass',
        'from-the-dusk': 'a cloaked hero emerging from twilight shadows at the edge of a forest',
        'long-night': 'a weary cloaked wanderer keeping watch under an endless starry sky',
        'mana-search': 'a mage searching by lantern light among glowing crystals in the dark',
        'midnight-meditation': 'a monk meditating beneath a full moon on a mountain ledge',
        'preparation': 'a warrior sharpening a sword and laying out gear by lantern light',
        'sparing-power': 'a mage sealing glowing energy inside a small iron chest',
    }, 'The first six are the Day tactics in order (1 to 6), the last six the Night tactics.'),
    ('Mana', 'mana', '1:1', 'a single {}, game icon, centred, simple dark painted backdrop', {
        'red': 'faceted crystal glowing deep red', 'blue': 'faceted crystal glowing icy blue', 'green': 'faceted crystal glowing leaf green',
        'white': 'faceted crystal glowing pure white', 'gold': 'faceted crystal glowing sunlit gold', 'black': 'faceted crystal of black glass with a faint violet glow',
    }, 'One picture per colour serves the crystals, the mana tokens and the faces of the Source dice.'),
    ('Day and Night', 'time', '1:1', 'a single {}, game icon, centred, simple dark painted backdrop', {
        'day': 'radiant golden sun emblem', 'night': 'silver crescent moon emblem among stars',
    }),
    ('Enemy token backs', 'token', '1:1', EMBLEM, {
        'orc': 'a tusked orc skull on green', 'keep': 'a steel helmet over crossed swords on grey', 'mageTower': 'a wizard tower beneath a star on violet',
        'dungeon': 'three claw marks on brown leather', 'city': 'a crown above a city gate on white marble', 'draconum': 'a horned dragon head on red',
    }, 'Shown while a token is face down: marauding orcs, keep garrison, mage tower, dungeon monsters, city garrison and Draconum.'),
    ('Ruins tokens', 'ruin', '1:1', 'top-down three-quarter view of {}, centred, simple dark painted backdrop', {
        'back': 'a weathered yellow stone token carved with a broken column',
        'altar-red': 'an ancient stone altar glowing with red runes', 'altar-blue': 'an ancient stone altar glowing with blue runes',
        'altar-green': 'an ancient stone altar glowing with green runes', 'altar-white': 'an ancient stone altar glowing with white runes',
        'enemies': 'a treasure chest in ancient ruins watched by lurking monsters',
    }, '`ruin-back` is the face-down token; `ruin-enemies` serves all eight tokens that show enemies guarding a reward.'),
    ('Hero shields', 'shield', '1:1', 'heraldic shield emblem showing {}, embossed, centred, simple dark painted backdrop', {
        'Arythea': 'twin crossed curved knives over a red flame', 'Tovak': 'a greatsword on blue steel', 'Goldyx': 'a golden dragon wing on green scales',
        'Norowas': 'a shining staff among white and gold leaves', 'Wolfhawk': 'a wolf head beneath a hawk in grey', 'Krang': 'a tusked skull hung with bone charms',
        'Braevalar': 'a pair of antlers wreathed in moss-green leaves',
    }, 'The marker a hero leaves on a keep, mage tower, city or other site they hold.'),
    # Card backs sit between three tries: 'ornate ... emblem' with the shared style line came out as gilded filigree;
    # 'plain ... one small mark stamped' at --raw --stylize 25 as bare leather; the layout below 'printed in ink' at --raw
    # --stylize 60 had the right amount of design but looked like a photographed book cover. They keep their own style line.
    ('Card backs', 'back', '5:7', 'painted fantasy card back, {}, the emblem large and faintly glowing inside a round medallion ringed with small runes in the centre, a double-line border with a small flourish in each corner, a faint repeating pattern across the ground, painted in cream and gold, symmetrical, flat, seen straight on, the card fills the whole frame edge to edge', {
        'deed': 'brown leather with a plain sword and compass emblem',
        'advanced': 'dark green leather with a star emblem',
        'spell': 'violet cloth with an open eye emblem',
        'artifact': 'dark red cloth with a chalice emblem',
        'unit-regular': 'grey cloth with a shield emblem',
        'unit-elite': 'dark blue cloth with a crowned shield emblem',
        'tactic-day': 'sky blue cloth with a sun emblem',
        'tactic-night': 'midnight blue cloth with a crescent moon emblem',
    }, 'For decks, offers that are still face down, and the cards other players hold. Each deck is told apart by its colour and its emblem. The design is '
       'kept between bare and gilded: a medallion ringed with runes, a border and a faint pattern, painted rather than sculpted. To turn it up or down, change the '
       'number after `--stylize` (25 was bare leather, 60 with `--raw` looked like a printed book cover) before touching the words. This page leaves your style reference off these.',
       '--stylize 100 --no filigree, gems, jewels, metalwork, sculpted relief, photograph, book cover, table, wood, background, margin'),
    ('Unexplored land and sea', 'tile', '1:1', 'seamless painting of {}, seen straight down from above, even all over', {
        'countryside': 'soft enchanted mist swirling over green countryside faintly visible below in muted colours and low contrast',
        'core': 'soft grey enchanted mist swirling over barren brown rock faintly visible below in muted colours and low contrast',
        'sea': 'open sea with gentle waves',
    }, 'The first two lie over spaces where a countryside or core map tile may still be laid: soft muted fog, with only a hint of what is under it. '
       'The sea lies beyond the coast. Like the terrain, they are asked for with `--tile` so they run on across spaces without a seam; if your '
       'version refuses it, delete it.',
       '--tile --no storm clouds, black clouds, photograph, satellite photo, rough texture, horizon, sun, lightning, buildings, people'),
    ('Site scenes', 'scene', '16:9', SCENE, {
        'portal': 'a hero stepping out of a glowing magic portal among standing stones', 'village': 'villagers greeting a hero in a thatched village square',
        'monastery': 'robed monks in a quiet monastery cloister', 'glade': 'a hero resting in a glowing magical glade at dusk',
        'mine': 'miners prying glowing crystals from a tunnel wall', 'keep': 'soldiers manning the battlements of a stone keep',
        'mageTower': "the cluttered study at the top of a wizard's tower crackling with magic", 'den': 'glowing eyes in the dark mouth of a monster den',
        'spawningGrounds': 'a large nest of ordinary pale speckled eggs with plain matte shells in a rocky hollow in daylight with one egg beginning to crack', 'dungeon': 'a dungeon corridor lit by a shaft of pale light with a shadow looming ahead',
        'tomb': 'a dragon coiled around a sarcophagus in a vast tomb', 'ruins': 'a hero exploring moonlit ancient ruins with a glowing altar',
        'city': 'a hero entering the grand gates of a fantasy city under banners',
        'orc': 'an orc warband blocking a mountain road', 'draconum': 'a dragon circling above a scorched hillside',
    }, 'A picture of what it is like to be there, for the panel that describes a map space and for the moment a hero enters. '
       'The last two are the rampaging orcs and Draconum that roam the map.'),
    ('Screens', 'screen', '16:9', '{}, wide establishing scene', {
        'title': 'a lone hero on a cliff overlooking a vast fantasy realm with a distant walled city and a glowing portal at dawn',
        'map-day': 'top-down view of an aged wooden map table lit by warm daylight with an empty centre',
        'map-night': 'top-down view of an aged wooden map table under cold blue moonlight with an empty centre',
        'combat': 'a dusty battlefield clearing under dramatic clouds with torn banners at the edges and an empty centre',
        'victory': 'a triumphant hero raising a banner on city walls at sunrise as crowds cheer',
    }, 'Backdrops: the setup screen, the table under the map by day and by night, a fight, and the winner\'s screen.'),
    # Sam, 2027-01-01: "a custom victory screen for every individual hero instead of one generic one for everyone".
    ('Victory screens', 'screen', '16:9', '{} in the upper half of the frame', {
        'victory-Arythea': 'fierce blade dancer woman screaming in wild triumph, mouth wide open, eyes blazing, exhilarated face clearly visible and lit by firelight, crimson hood thrown back, long flame-red hair whipping in the wind, twin curved knives thrust up to the sky, crimson cloak flying, burning gates of a conquered city behind her, ribbons of fire, red banners, dynamic low angle, seen from the knees up, face and raised arms',
        'victory-Tovak': 'battle-worn knight with short dark hair bellowing a victory cry, mouth wide open, brow furrowed, veins straining, tears of relief in his eyes, face clearly visible and lit by sunrise, blue steel plate armour with gold trim, greatsword thrust to the sky, tower shield raised in the other arm, soldiers roaring and raising swords around him on castle battlements, blue banners streaming, dynamic low angle, seen from the knees up, face and raised sword',
        'victory-Goldyx': 'green-scaled dragonfolk mage with curling golden horns throwing his head up in a thunderous roar of triumph, jaws wide open showing fangs, golden eyes blazing with greedy joy, face clearly visible and brightly lit, golden wings flung wide, green and gold robes billowing, glowing staff raised in one clawed hand, a fistful of gold coins flying from the other, treasure and floating mana crystals in a vast golden throne hall, green banners, dynamic low angle, seen from the knees up, face and wings',
        'victory-Norowas': 'silver-haired elf lord shouting with overwhelming joy, mouth wide open in a jubilant cry, eyes bright and wet with tears, radiant smiling face clearly visible and lit by golden light, thin golden crown, long hair and white and gold robes streaming in the wind, staff bursting with brilliant white light lifted to the sky, other fist raised, elves, knights and villagers cheering and embracing around him in a shining white city at dawn, white banners and petals in the air, dynamic low angle, seen from the knees up, face and staff',
        'victory-Wolfhawk': 'weathered huntress howling at the sky in savage triumph, head tilted back, mouth wide open, teeth bared, eyes fierce with joy, face clearly visible with streaks of war paint and lit by golden sunset, grey wolf pelt hood pushed back off her face, long dark braids flying, spear thrust high, a screeching hawk taking off from her other arm with wings spread, a pack of wolves howling with her on a mountain crag above a conquered fortress, tattered gold banner, dynamic low angle, seen from the knees up, face, spear and hawk',
        'victory-Krang': 'hulking green-skinned orc shaman roaring with savage laughter in victory, mouth wide open, tusks bared, eyes wild and bulging with glee, face clearly visible and lit by purple lightning, long black hair flying, bone charms swinging, skull-topped staff raised overhead in one hand, other fist pounding his chest, a horde of orcs roaring around him on the shattered wall of a ruined city, storm clouds, ragged purple banners, dynamic low angle, seen from the knees up, face and staff',
        'victory-Braevalar': 'broad druid with a long grey beard and huge antlers booming with joyful, thunderous laughter and triumph, mouth wide open, cheeks lifted, eyes crinkled and shining, face clearly visible and lit by warm morning light, moss-green cloak and beard blowing in the wind, both arms flung wide, gnarled staff in one hand, a great bear roaring beside him, stags and birds all around, giant roots and trees bursting through the walls of a conquered city, glowing orange autumn leaves swirling, dynamic low angle, seen from the knees up, face and antlers',
    }, 'The end of the game when that hero wins, in place of `screen-victory`. The score table covers the foot of the picture, so the face stands high in the frame, and the hero shouts like the one in `screen-victory` (Sam, 2027-01-01). Upscale before saving: at least 2560 wide. Run `python3 scripts/art/victory.py` after adding one. The picture of Braevalar in the game came from a prompt that Sam edited by hand (2027-01-01), not from the one below.', '--hd --no text, letters'),
]

# ------------------------------------------------------------------ part 5: optional (the board game's Skill tokens carry no picture)

SKILL_FRAME = 'close-up of {}, emblem-like, centred, simple dark painted backdrop'
SKILLS = {
    'Arythea': {
        'Dark Paths': 'a red-haired blade dancer slipping along a shadowed forest path at night',
        'Burning Power': 'a red-haired blade dancer hurling a ball of fire at a fortress wall',
        'Hot Swordsmanship': 'twin curved knives wreathed in flame mid-slash',
        'Dark Negotiation': 'a red-haired blade dancer whispering a deal in a shadowy tavern',
        'Dark Fire Magic': 'a red crystal burning with black and crimson flame in an open hand',
        'Power of Pain': 'a bleeding clenched fist glowing with red power',
        'Invocation': 'a red-haired blade dancer kneeling in a ritual circle of blood-red runes',
        'Polarization': 'a crystal split half glowing red and half pale blue',
        'Motivation': 'a red-haired blade dancer raising her knives with a fierce battle cry',
        'Healing Ritual': 'glowing red hands closing a wound above a ritual bowl',
    },
    'Tovak': {
        'Double Time': 'a knight in blue steel armour marching at a run down a sunlit road',
        'Night Sharpshooting': 'a knight in blue steel armour aiming a crossbow under moonlight',
        'Cold Swordsmanship': 'a greatsword coated in frost mid-swing',
        'Shield Mastery': 'a tower shield turning aside fire and ice at once',
        'Resistance Break': 'a greatsword shattering a glowing magical barrier',
        'I Feel No Pain': 'a knight in blue steel armour pulling an arrow from his shoulder with a grim smile',
        "I Don't Give a Damn": 'a knight in blue steel armour hauling a sneering man up by the collar',
        'Who Needs Magic?': 'a spellbook burning on a heap of glowing embers',
        'Motivation': 'a knight in blue steel armour raising his greatsword to rally',
        'Mana Exploit': 'a steel gauntlet draining the light from a cracked glowing crystal',
    },
    'Norowas': {
        'Forward March': 'a silver-haired elf lord leading a column of soldiers forward',
        'Day Sharpshooting': 'a silver-haired elf lord loosing an arrow in bright sunlight',
        'Inspiration': "a silver-haired elf lord laying a glowing hand on a weary soldier's shoulder",
        'Bright Negotiation': 'a silver-haired elf lord clasping hands with a merchant in a sunny square',
        'Leaves in the Wind': 'glowing green leaves swirling on a white wind',
        'Whispers in the Treetops': 'white light drifting through a green forest canopy',
        'Leadership': 'a silver-haired elf lord pointing the way with a staff of light before his troops',
        'Bonds of Loyalty': 'a soldier kneeling to swear an oath to a silver-haired elf lord',
        'Motivation': 'a silver-haired elf lord raising a staff of light to rally',
        'Prayer of Weather': 'a silver-haired elf lord praying as storm clouds part into sunbeams',
    },
    'Goldyx': {
        'Freezing Power': 'a green dragonfolk mage breathing a blast of frost at a fortress wall',
        'Potion Making': 'clawed green hands mixing a bubbling potion',
        'White Crystal Craft': 'clawed green hands shaping a blue crystal lit with white light',
        'Green Crystal Craft': 'clawed green hands shaping a blue crystal lit with green light',
        'Red Crystal Craft': 'clawed green hands shaping a blue crystal lit with red light',
        'Glittering Fortune': "a dragon's hoard of crystals in four colours",
        'Flight': 'a green dragonfolk mage soaring on golden wings above the clouds',
        'Universal Power': 'a clawed green hand holding a sphere of swirling four-coloured magic',
        'Motivation': 'a green dragonfolk mage spreading golden wings with a roar',
        'Source Freeze': 'a stone well of glowing crystals frozen solid in ice',
    },
    'Wolfhawk': {
        'Refreshing Bath': 'a huntress in a wolf pelt bathing her arms in a clear blue mountain pool',
        'Refreshing Breeze': 'a huntress in a wolf pelt with eyes closed in a cool white mountain wind',
        'Hawk Eyes': "a hawk's piercing golden eye reflecting a distant fortress",
        'On Her Own': 'a lone huntress in a wolf pelt walking away from a village at dusk',
        'Deadly Aim': "an arrowhead drawn back beside a huntress's steady eye",
        'Know Your Prey': 'a huntress in a wolf pelt crouched over monster tracks',
        'Taunt': 'a huntress in a wolf pelt beckoning a charging brute with a mocking grin',
        'Dueling': 'a huntress in a wolf pelt circling a single armoured foe with her spear',
        'Motivation': 'a huntress in a wolf pelt raising her spear as her hawk takes wing',
        "Wolf's Howl": 'a grey wolf howling at a full moon',
    },
    'Krang': {
        'Spirit Guides': 'ghostly ancestor spirits leading an orc shaman along a path',
        'Battle Hardened': 'a scarred orc shaman shrugging off a sword blow',
        'Battle Frenzy': 'an orc shaman roaring in a red battle frenzy',
        'Shamanic Ritual': 'an orc shaman drumming inside a ring of painted standing stones',
        'Regenerate': "an orc's wound sealing under red spirit light",
        'Arcane Disguise': 'an orc shaman hidden behind a glowing illusory human mask',
        'Puppet Master': "an orc shaman's hands working glowing strings above a tiny monster",
        'Master of Chaos': "a spinning wheel of six coloured runes between an orc shaman's hands",
        'Curse': 'a skull-topped staff spewing a sickly green curse',
        'Mana Suppression': "an orc shaman's fist smothering a glowing crystal in dark smoke",
    },
    'Braevalar': {
        'Elemental Resistance': 'an antlered druid standing calm as fire and frost break around him',
        'Feral Allies': 'a bear and a wolf flanking an antlered druid',
        'Thunderstorm': 'green and blue storm clouds pouring rain over a forest',
        'Lightning Storm': 'blue and red lightning splitting a dark sky',
        'Beguile': 'an antlered druid charming a crowd with glowing green eyes',
        'Forked Lightning': 'a three-pronged bolt of violet lightning',
        'Shapeshift': 'an antlered druid half transformed into a great bear',
        'Secret Ways': 'a hidden mountain pass revealed behind a waterfall',
        'Regenerate': 'bark and green moss knitting a wound closed',
        "Nature's Vengeance": 'thorned vines erupting from the earth to entangle a soldier',
    },
}
# The game's own id for a Skill: hero and name in lower case, joined by hyphens (see src/engine/skills.ts).
skill_id = lambda hero, name: f'{hero.lower()}-' + re.sub(r'-$', '', re.sub(r'[^a-z]+', '-', name.lower()))
OPTIONAL = [(f"{hero}'s Skills", 'skill', '1:1', SKILL_FRAME, {skill_id(hero, n): d for n, d in skills.items()}) for hero, skills in SKILLS.items()]

# Part 5: the small symbols, painted to match the mana gems and the sun and moon (G3, G4). The game shows each in place
# of its drawn symbol as soon as the build has run; a symbol with no picture keeps the drawn one.
ICON = 'a single {}, game icon, centred, simple dark painted backdrop'
ICONS = [
    ('Symbols', 'icon', '1:1', ICON, {
        'move': 'worn leather travelling boot', 'attack': 'steel longsword held upright', 'ranged': 'wooden longbow drawn back with one arrow nocked, bow upright and arrow pointing right, bold clear silhouette',
        'siege': 'medieval wooden catapult on four wheels seen from the side, long throwing arm raised with a round boulder in its bucket', 'block': 'round wooden shield with an iron rim and boss', 'influence': 'round red wax seal with an embossed lion crest, seen from the front, nothing else',
        'heal': 'small glass flask of glowing red healing draught', 'mana': 'faceted crystal gem shimmering in red, blue, green and white, nothing else', 'wound': 'three red claw slash wounds with dripping blood, bold simple shape',
        'special': 'golden four-pointed star sigil', 'reputation': 'steel armoured gauntlet giving a thumbs up', 'fame': 'golden laurel wreath',
        'level': 'golden royal crown with red and blue gems', 'unit': 'steel knight helmet with a red plume', 'day': 'radiant golden sun',
        'night': 'silver crescent moon with small stars', 'map': 'two hexagonal map tiles of painted countryside stacked one on another',
        'lock': 'simple bright golden padlock, front view, perfectly centred', 'swords': 'two steel longswords crossed in an X, both hilts at the bottom and both blades pointing up, mirror symmetrical, crisp clean edges', 'die': 'crystal die whose faces glow red, blue and green',
    }, 'Small symbols beside numbers: keep each one simple and bold, one object, so it still reads at the size of a letter. Cut each out of its backdrop (a see-through background).'),
    ('Piles of cards', 'icon', '1:1', ICON, {
        'draw': 'single card with a plain dark blue back and a gold edge', 'hand': 'three cards with plain dark blue backs fanned out in a hand',
        'drawpile': 'neat stack of face-down cards with plain dark blue backs', 'discardpile': 'loose heap of face-up cards with painted pictures',
        'deck': 'tall stack of cards with dark red backs tied with a leather strap',
    }, 'The Hand, Draw and Discard counts beside every hero and the pile buttons beside the hand. Made from the game\'s own deck back by scripts/art/icon_tools.py (Sam: use the card backs we have); a picture here replaces it. Cut each out of its backdrop.', '--no letters, numbers, card suits, playing cards'),
]

PARTS = [
    ('Part 1: ready now', READY,
     'The game shows each of these as soon as its file is in your folder and the build has run.'),
    ('Part 2: the map', MAP,
     'The map is put together from parts: ground for each terrain that repeats without a seam and melts into its neighbours, and sites and terrain '
     'features that stand on it as cut-outs. Make several of each terrain and feature and number them (`terrain-plains-1`, `-2`, `-3`): the map mixes them. '
     'The game shows them as soon as the build has run.'),
    ('Part 3: tokens, card backs, scenes and backdrops', SLOTS,
     'The smaller things and the big ones. The game shows each where it belongs as soon as the build has run: tactics as cards to choose from, '
     'gems on the mana dice and beside crystals, the sun or moon by the Round, the back of a face-down enemy token, the tokens on ruins, a hero\'s '
     'Shield on what they hold, card backs by the offers and on cards in flight, fog over land not yet explored and sea beyond the coast, a site\'s '
     'scene at the head of its tip and its panel, and the backdrops behind the first screen, the map, a fight and the end of the game. '
     'Mana, Shields, the sun and moon, ruins tokens and token backs are emblems: cut each out of its backdrop (a see-through background) before it '
     'goes in the folder, a round token to its own circle.'),
    ('Part 4: Skills', OPTIONAL,
     'The board game\'s Skill tokens carry words only, so these are an extra: one small picture for each Skill, ten to a hero. '
     'The game shows each on its Skill: on the chip in the hero\'s panel, in its tip, among the Skills to pick at a level-up, and in the encyclopedia.'),
    ('Part 5: symbols', ICONS,
     'The small symbols for Move, Attack, Block, Fame, Level, Reputation and the rest, and the piles of cards. Painted locally for now; these prompts '
     'make a set that matches the Midjourney gems and the sun and moon. Each replaces the one in the game as soon as the build has run.'),
]

# ------------------------------------------------------------------ the document

out = ['# Art prompts', '',
       'Your own pictures become a new set of visuals in the game, selectable from the Visuals menu beside the built-in looks.',
       'Make a folder under `art/` (for example `art/midjourney/`; its name is what the menu shows), save each picture there under',
       'the file name given here, and run `python3 scripts/art/build_art.py` then `npm run build`.',
       'Pictures you have not made yet are drawn by the game as before, so you can go a few at a time.', '',
       '**Keeping one style.** Every prompt ends with the same style line. For a tighter match, make one picture you love first and',
       'pass it as a style reference on all the others (in Midjourney, `--sref` followed by its link).', '',
       '**Copying.** Every prompt below is written out in full, style line and aspect ratio included, in its own box: on GitHub each box',
       'has a copy button in its corner. `docs/art-prompts.html` is the same list as a page with a Copy button beside every prompt,',
       'a place to add your style reference to all of them at once, and a mark on the ones you have already copied.', '',
       '**Fewer pastes.** Each section starts with batch prompts in curly braces. On Midjourney plans with permutation prompts, one paste',
       'starts a job for every option in the braces, in the order of the single prompts under it (Fast mode only; the Standard plan',
       'allows ten options a paste, which is how they are grouped here, and the Basic plan four). Without that feature, paste the',
       'single prompts one at a time.', '',
       '**Fire.** Midjourney likes to light fantasy scenes with flames. Every prompt ends with `--no fire, flames, embers, torches`',
       'except the ones whose subject is fire (Fireball, the Fire Mages, the Fire Dragon and the like).', '',
       '**Stray lettering or frames.** If a picture comes back with writing, a border or a card frame on it, add',
       '`--no text, letters, frame, border` to the end of that prompt and run it again.', '',
       f'Style line: `{STYLE}`', '',
       '## What is in this list', '',
       'Every component of the game, in five parts. Each changes what you see as soon as its pictures are in the folder and the build has run.', '',
       '| Part | Section | Pictures | Shape | File names |', '| --- | --- | --- | --- | --- |']
count = lambda sections: sum(len(s[4]) for s in sections)
for title, sections, _ in PARTS:
    short = title.split(':')[0]
    if sections is OPTIONAL:
        out.append(f'| {short} | Skills, ten for each of the seven heroes | {count(sections)} | 1:1 | `skill-HERO-NAME` |')
        continue
    for s in sections:
        out.append(f'| {short} | {s[0]} | {len(s[4])} | {s[2]} | `{s[1]}-NAME` |')
out += ['', ', '.join(f'{count(s)} in {t.split(":")[0].lower()}' for t, s, _ in PARTS).capitalize() + f': {sum(count(s) for _, s, _ in PARTS)} pictures in all.', '',
        '**Left as the game draws them, on purpose:** the numbers on tokens and cards and the effects that play when something',
        'happens. The card frames are painted materials (wood, bronze, gold, leather, steel, parchment) made locally, not prompts.', '']

STATUS = ['now', 'now', 'now', 'now', 'now']
# Midjourney lights most fantasy scenes with flames unless told otherwise. Every prompt rules fire out,
# except these, where fire is what the picture is of.
NO_FIRE = ['fire', 'flames', 'embers', 'torches']
FIRE = {('hero', 'Arythea'), ('shield', 'Arythea'), ('screen', 'victory-Arythea'),
        ('enemy', 'fire-mages'), ('enemy', 'fire-golems'), ('enemy', 'fire-dragon'), ('enemy', 'gunners'), ('enemy', 'altem-mages'), ('enemy', 'high-dragon'),
        ('unit', 'red-cape-monks'), ('unit', 'fire-golems'), ('unit', 'fire-mages'), ('unit', 'amotep-gunners'),
        ('card', 'fire-bolt'), ('card', 'into-the-heat'), ('card', 'fireball'), ('card', 'flame-wall'), ('card', 'burning-shield'),
        ('skill', 'arythea-burning-power'), ('skill', 'arythea-hot-swordsmanship'), ('skill', 'arythea-dark-fire-magic'),
        ('skill', 'tovak-shield-mastery'), ('skill', 'braevalar-elemental-resistance')}
# What a single picture must also be told to leave out.
AVOID = {('screen', f'victory-{h}'): w + ['calm expression'] for h, w in {
    'Arythea': ['hidden face', 'shadowed face'], 'Tovak': ['helmet'], 'Goldyx': [], 'Norowas': [], 'Wolfhawk': ['hidden face'], 'Krang': [], 'Braevalar': []}.items()}
page = []
for (title, sections, intro), status in zip(PARTS, STATUS):
    out += [f'## {title}', '', intro, '']
    page.append({'title': title, 'status': status, 'intro': intro.replace('`', ''), 'sections': []})
    for section in sections:
        name, group, ar, frame, items = section[:5]
        note = section[5] if len(section) > 5 else ''
        flags, _, no = (section[6] if len(section) > 6 else '').partition('--no ')
        avoid = no.split(', ') if no else []
        def tail(n):
            no = avoid + ([] if (group, n) in FIRE else NO_FIRE) + AVOID.get((group, n), [])
            return f' --ar {ar}' + (f' {flags.strip()}' if flags.strip() else '') + (f' --no {", ".join(no)}' if no else '')
        style = OWN_STYLE.get(name, STYLE)
        full = lambda subject, n: f'{frame.format(subject)}, {style}{tail(n)}'
        out += [f'### {name}', '', f'Aspect ratio {ar}. Save as `{group}-NAME.png` (JPG and WebP also work).', '']
        if note: out += [note, '']
        names = list(items)
        batches = []
        # One paste shares one set of parameters, so pictures with fire are batched apart from those without.
        for t in dict.fromkeys(tail(n) for n in names):
            same = [n for n in names if tail(n) == t]
            for i in range(0, len(same), 10):
                chunk = same[i:i + 10]
                batches.append({'files': [f'{group}-{n}' for n in chunk], 'prompt': full('{' + ', '.join(items[n].replace(',', '') for n in chunk) + '}', chunk[0])})
        out += [f'Batch prompt{"s" if len(batches) > 1 else ""}:', '']
        for b in batches: out += ['```', b['prompt'], '```', '']
        out += ['Single prompts:', '']
        for n in names: out += [f'`{group}-{n}.png`', '', '```', full(items[n], n), '```', '']
        page[-1]['sections'].append({'name': name, 'group': group, 'ar': ar, 'note': note.replace('`', ''), 'batches': batches, 'suffix': name not in NO_REFERENCE,
                                     'items': [[f'{group}-{n}', full(items[n], n)] for n in names]})

template = open(os.path.join(os.path.dirname(__file__), 'prompts-page.html')).read()
open(os.path.join(ROOT, 'docs', 'art-prompts.html'), 'w').write(template.replace('/*DATA*/', json.dumps({'parts': page}).replace('</', '<\\/')))
open(os.path.join(ROOT, 'docs', 'art-prompts.md'), 'w').write('\n'.join(out))
print(sum(count(s) for _, s, _ in PARTS), 'prompts written:', ', '.join(f'{count(s)} {t.split(": ")[1]}' for t, s, _ in PARTS))

# ------------------------------------------------------------------ nothing left out: compare with the game's own lists

src = lambda f: open(os.path.join(ROOT, 'src', 'engine', f)).read()
slug = lambda name: re.sub(r'[^a-z]+', '-', name.lower())
have = {}
for _, sections, _ in PARTS:
    for s in sections: have.setdefault(s[1], set()).update(s[4])
content, playable, library, skills, types = (src(f) for f in ('content.ts', 'playable.ts', 'library.ts', 'skills.ts', 'types.ts'))
union = lambda name: set(re.findall(r"'(\w+)'", re.search(rf'export type {name} =(.*?);', types, re.S).group(1)))
wanted = {
    'hero': set(re.findall(r"'(\w+)'", re.search(r'HEROES = \[(.*?)\]', content).group(1))),
    'enemy': set(re.findall(r"E\('([a-z-]+)'", src('enemies.ts'))),
    'unit': {slug(n) for n in re.findall(r"\bU\('([^']+)'", library)},
    'card': set(re.findall(r"id: '([a-z-]+)'", content)) | {'wound'}
            | {slug(n) for n in re.findall(r"\b(?:A|S|R|ring)\('([^']+)'", playable)}
            | {slug(n) for n in re.findall(r"\b(?:A|Sp|Ar)\('([^']+)'", library)},
    'terrain': union('Terrain'),
    'site': (union('Site') - {'city'}) | {f'city-{c}' for c in ('red', 'blue', 'green', 'white')},
    'scene': union('Site'),
    'tactic': {slug(n) for n in re.findall(r"number: \d, name: '([^']+)'", content)},
    'skill': {skill_id(h, a or b) for h, a, b in re.findall(r"""\bS\('(\w+)', (?:'([^']+)'|"([^"]+)")""", skills)}
             | {skill_id(h, 'Motivation') for h in re.findall(r"motivation\('(\w+)'", skills)},
    'mana': union('BasicColor') | {'gold', 'black'},
    'token': set(re.findall(r"'(\w+)'", re.search(r'export type EnemyGroup =(.*?);', src('enemies.ts')).group(1))),
    'shield': set(re.findall(r"'(\w+)'", re.search(r'HEROES = \[(.*?)\]', content).group(1))),
}
in_play = set(re.findall(r"id: '([a-z-]+)'", content)) | {'wound'} | {slug(n) for n in re.findall(r"\b(?:A|S|R|ring)\('([^']+)'", playable)}
waiting = sorted(in_play & set().union(*[set(sec[4]) for sec in LATER]))
if waiting:
    print('IN PLAY NOW, BUT STILL LISTED AS NOT YET IN PLAY (move to Part 1):', ', '.join(waiting))
    sys.exit(1)
missing = {g: sorted(w - have.get(g, set())) for g, w in wanted.items() if w - have.get(g, set())}
if missing:
    print('NO PROMPT YET FOR:')
    for g, names in missing.items(): print(f'  {g}: {", ".join(names)}')
    sys.exit(1)
print('Every', ', '.join(wanted), 'in the game has a prompt.')
