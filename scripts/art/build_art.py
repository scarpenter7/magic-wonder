#!/usr/bin/env python3
"""
Builds src/ui/artdata.ts: the painted artwork the game shows, embedded as web-sized images.

The pictures come from The Battle for Wesnoth (https://www.wesnoth.org), whose artwork is free
to reuse under GPL v2+ / CC BY-SA 4.0 (see CREDITS.md). This script picks one image for each hero,
Unit, enemy, card, terrain and site, shrinks and crops it, and writes the lot into one module.

Usage:  python3 scripts/art/build_art.py /path/to/wesnoth/data/core/images [/path/to/extra/terrain]
The terrain folder may be flattened (grass__green.png) or the original tree (terrain/grass/green.png).

        python3 scripts/art/build_art.py
With no Wesnoth folder, the Wesnoth pictures already in src/ui/artdata.ts are kept exactly as they are and
only the sets made from your own pictures are rebuilt. Use this after adding to a folder under art/.

Your own pictures make further sets of visuals, selectable in the game beside this one. Make a folder
under art/ (art/midjourney/, say; its name appears in the game's Visuals menu), put images in it named
after what they show, and run this script again. Anything the folder lacks keeps its picture from here:
    hero-Arythea.png   enemy-prowlers.png     square; a figure from the waist up, head near the top
    card-rage.png      unit-peasants.png      wide (16:9); the whole picture is shown on the card
    terrain-plains-1.png (-2, -3 ... for variety)    square ground seen from above, whose edges meet when it repeats;
                                                     it runs on across neighbouring spaces and melts into other terrain
    prop-forest-1.png (-2, -3 ...)                   what grows or rises on that terrain: trees, peaks, hillocks, reeds
    site-village.png                                 a building or landmark
    mana-red.png   shield-Tovak.png   time-day.png   ruin-back.png   ruin-altar-red.png   ruin-enemies.png
                                                     small emblems with a see-through background: a mana gem, a hero's
                                                     Shield, the sun and moon, the ruins tokens
    token-orc.png                                    the round back of a face-down enemy token, cut to its circle
    tactic-early-bird.png   scene-village.png        wide (16:9): a tactic card; what a site looks like close up
    back-deed.png                                    upright (5:7): a card back
    tile-countryside.png  tile-core.png  tile-sea.png   square, repeating: the fog over unexplored land, and the sea beyond the coast
    skill-tovak-motivation.png                       square: a hero's Skill, named by its id (hero, then the Skill's name)
    screen-title.png  screen-map-day.png ...         wide (16:9): the backdrops behind the first screen, the map, a fight and the end
  Sites and props stand on the ground as cut-outs. Give them a see-through background, or paint them alone on plain
  white and the build lifts them off it (cutout.py; that needs numpy and scipy, and rembg if it is installed).
PNG, JPG and WebP all work. docs/art-prompts.md lists every name.
A hero's or enemy's round token shows the top middle of its picture. Where the face is elsewhere, name the spot in a
faces.json in the folder: {"enemy-minotaur": [0.66, 0.42, 0.48]} is the centre across, the centre down, and the size,
each as a part of the picture.
"""
import base64, colorsys, glob, io, json, math, os, random, re, sys
from PIL import Image, ImageDraw, ImageFilter

ROOT = (sys.argv[1].rstrip('/') + '/') if len(sys.argv) > 1 else None
FLAT = (sys.argv[2].rstrip('/') + '/') if len(sys.argv) > 2 else None
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'ui', 'artdata.ts')
ARTDIR = os.path.join(os.path.dirname(__file__), '..', '..', 'art')

HEROES = {
    'Arythea': 'humans/dark-adept+female', 'Tovak': 'humans/royal-guard', 'Goldyx': 'drakes/glider', 'Norowas': 'elves/high-lord',
    'Wolfhawk': 'elves/ranger+female', 'Krang': 'orcs/ruler', 'Braevalar': 'elves/lord',
}
UNITS = {
    'peasants': 'humans/peasant', 'foresters': 'humans/woodsman', 'herbalists': 'dunefolk/herbalist', 'utem-crossbowmen': 'humans/longbowman',
    'utem-guardsmen': 'humans/spearman', 'utem-swordsmen': 'humans/swordsman', 'guardian-golems': 'trolls/troll', 'illusionists': 'humans/dark-adept',
    'red-cape-monks': 'humans/mage-red', 'northern-monks': 'humans/mage-white', 'savage-monks': 'humans/outlaw', 'fire-golems': 'monsters/fire_guardian',
    'ice-golems': 'monsters/yeti', 'fire-mages': 'humans/mage-red+female', 'ice-mages': 'humans/mage-silver+female', 'amotep-gunners': 'dwarves/dragonguard',
    'amotep-freezers': 'merfolk/triton', 'catapults': 'dwarves/sentinel', 'altem-mages': 'humans/mage-arch+female', 'altem-guardians': 'humans/royal-warrior',
}
ENEMIES = {
    'prowlers': 'orcs/grunt', 'diggers': 'goblins/spearman', 'cursed-hags': 'humans/necromancer+female', 'wolf-riders': 'goblins/wolf-rider',
    'ironclads': 'orcs/warlord', 'orc-summoners': 'orcs/sovereign', 'crossbowmen': 'humans/bowman', 'guardsmen': 'humans/halberdier',
    'swordsmen': 'humans/swordsman-2', 'golems': 'trolls/whelp', 'monks': 'humans/mage', 'illusionists': 'humans/necromancer',
    'ice-mages': 'humans/mage-silver', 'ice-golems': 'monsters/yeti', 'fire-mages': 'humans/mage-red', 'fire-golems': 'monsters/fire_wraith_A',
    'minotaur': 'monsters/ogre', 'gargoyle': 'monsters/bat-dread', 'medusa': 'nagas/naga-ophidian', 'crypt-worm': 'monsters/deep-tentacle',
    'werewolf': 'wolves/wolf-dark', 'freezers': 'merfolk/hoplite', 'gunners': 'dwarves/thunderer', 'altem-guardsmen': 'humans/general',
    'altem-mages': 'humans/mage-arch', 'swamp-dragon': 'monsters/wyvern', 'fire-dragon': 'monsters/fire-dragon', 'ice-dragon': 'monsters/sea-serpent',
    'high-dragon': 'drakes/inferno',
}
CARDS = {
    'march': 'humans/javelineer', 'stamina': 'humans/footpad', 'swiftness': 'elves/scout', 'rage': 'dwarves/ulfserker', 'determination': 'humans/heavy-infantry',
    'tranquility': 'elves/druid', 'promise': 'elves/lady', 'threaten': 'humans/thug', 'crystallize': 'dwarves/runemaster', 'mana-draw': 'humans/mage-light',
    'concentration': 'humans/mage-light+female', 'improvisation': 'humans/thief', 'battle-versatility': 'humans/assassin+female', 'cold-toughness': 'humans/iron-mauler',
    'will-focus': 'drakes/hurricane', 'noble-manners': 'elves/captain', 'swift-reflexes': 'elves/marksman+female', 'tirelessness': 'humans/huntsman',
    'savage-harvesting': 'goblins/pillager', 'ruthless-coercion': 'orcs/grunt-5', 'one-with-the-land': 'woses/wose', 'druidic-paths': 'elves/shaman',
    'wound': 'undead/walking-corpse',
    'fire-bolt': 'drakes/burner', 'blood-rage': 'trolls/troll-warrior', 'intimidate': 'undead/death-knight', 'blood-ritual': 'undead/ancient-lich', 'decompose': 'undead/ghoul',
    'ice-bolt': 'merfolk/enchantress', 'ice-shield': 'merfolk/fighter', 'frost-bridge': 'merfolk/priestess', 'pure-magic': 'elves/sylph', 'steady-tempo': 'humans/sergeant',
    'crystal-mastery': 'dwarves/lord', 'swift-bolt': 'elves/archer', 'agility': 'humans/duelist', 'song-of-wind': 'dunefolk/falconer', 'heroic-tale': 'humans/marshal',
    'diplomacy': 'humans/master-at-arms', 'mana-storm': 'monsters/jinn', 'learning': 'humans/mage+female', 'crushing-bolt': 'trolls/troll-rocklobber',
    'refreshing-walk': 'elves/ranger', 'path-finding': 'dwarves/explorer', 'regeneration': 'trolls/troll-hero', 'in-need': 'humans/mage-white+female', 'ambush': 'humans/assassin',
    'fireball': 'drakes/flameheart', 'flame-wall': 'monsters/fire_guardian', 'burning-shield': 'drakes/clasher', 'demolish': 'dwarves/fighter-2', 'snowstorm': 'monsters/small-icemonax',
    'mana-bolt': 'elves/sorceress', 'chill': 'undead/ghost', 'expose': 'elves/marksman', 'whirlwind': 'monsters/gryphon', 'tremor': 'monsters/mudcrawler', 'restoration': 'elves/shyde',
    'horn-of-wrath': 'goblins/rouser-2',
    'into-the-heat': 'humans/cavalier', 'maximal-effect': 'humans/lancer', 'magic-talent': 'undead/lich', 'training': 'humans/lieutenant',
    'space-bending': 'undead/shadow', 'wings-of-wind': 'monsters/roc', 'call-to-arms': 'humans/marshal-2', 'underground-travel': 'dwarves/scout',
    'meditation': 'saurians/augur',
    'mana-meltdown': 'drakes/enforcer', 'mana-claim': 'merfolk/initiate', 'mind-read': 'undead/spectre', 'energy-flow': 'woses/ancient-wose',
}
# Artifacts are objects, not people: small painted icons, enlarged. A third value recolours the picture.
OBJECTS = {
    'ruby-ring': ('icons/jewelry_ring_prismatic', 0.0), 'sapphire-ring': ('icons/jewelry_ring_prismatic', 0.6), 'emerald-ring': ('icons/jewelry_ring_prismatic', 0.35),
    'diamond-ring': ('icons/stone_ring', None), 'golden-grail': ('items/ornate1', None), 'endless-bag-of-gold': ('items/gold-coins-large', None),
    'endless-gem-pouch': ('icons/bag', None), 'amulet-of-the-sun': ('icons/jewelry_necklace_amber', None), 'amulet-of-darkness': ('icons/ankh_necklace', None),
    'banner-of-glory': ('flags/loyalist-flag-1', 0.12), 'banner-of-fear': ('flags/undead-flag-1', 0.76), 'banner-of-protection': ('flags/knalgan-flag-1', 0.6),
    'banner-of-courage': ('flags/long-flag-1', 0.0), 'sword-of-justice': ('items/sword-holy', None), 'book-of-wisdom': ('items/book2', None),
}
# Where the face is, for portraits the automatic guess gets wrong: (centre x, centre y, size) as fractions of the picture.
FACES = {
    'drakes/glider': (0.72, 0.50, 0.42), 'orcs/ruler': (0.38, 0.38, 0.40), 'orcs/sovereign': (0.48, 0.52, 0.46), 'humans/halberdier': (0.38, 0.38, 0.38),
    'dwarves/thunderer': (0.62, 0.32, 0.44), 'humans/mage-arch': (0.36, 0.34, 0.44), 'drakes/inferno': (0.42, 0.52, 0.48), 'humans/royal-guard': (0.52, 0.22, 0.42),
}
WHOLE = ('monsters/', 'wolves/', 'woses/')

TERRAIN = {
    'plains': ['grass/green', 'grass/green2', 'grass/green3', 'grass/green4', 'grass/green5', 'grass/green6'],
    'hills': ['hills/regular', 'hills/regular2', 'hills/regular3'],
    'forest': ['grass/green', 'grass/green3'],
    'wasteland': ['flat/dirt-dark', 'flat/dirt-dark2', 'flat/dirt-dark3', 'flat/dirt-dark4'],
    'desert': ['sand/desert', 'sand/desert2', 'sand/desert3', 'sand/desert4', 'sand/desert5'],
    'swamp': ['swamp/water-tile'],
    'lake': ['water/coast-tile'],
    'mountain': ['mountains/basic-tile'],
}
# Pictures laid over a space: trees, rocks and the like for terrain, and one for each kind of site.
OVERLAY = {
    'forest': ['forest/pine', 'forest/pine2', 'forest/mixed-summer', 'forest/pine3', 'forest/mixed-summer2', 'forest/deciduous-summer'],
    'wasteland': ['misc/rubble', 'embellishments/plants/desert-bones', 'misc/rubble2', 'embellishments/rocks'],
    'desert': ['embellishments/plants/desert-plant', '', 'embellishments/plants/desert-plant2', ''],
    'swamp': ['embellishments/water-lilies', 'embellishments/water-lilies-flower', ''],
    'plains': ['', '', 'embellishments/flowers-mixed', ''],
}
SITES = {
    'portal': 'scenery/summoning-center', 'village': 'terrain/village/human', 'village2': 'terrain/village/human2', 'village3': 'terrain/village/human3',
    'monastery': 'scenery/temple1', 'monastery-burned': 'scenery/village-human-burned2', 'glade': 'terrain/forest/mushrooms', 'mine': 'scenery/mine-abandoned',
    'keep': 'terrain/castle/castle-tile', 'mageTower': 'scenery/lighthouse', 'den': 'terrain/village/cave', 'spawningGrounds': 'scenery/nest-full',
    'dungeon': 'scenery/dwarven-doors-closed', 'tomb': 'scenery/mausoleum01', 'ruins': 'scenery/temple-cracked3',
    'city-red': 'terrain/castle/keep-tile', 'city-green': 'terrain/castle/elven/keep-tile', 'city-white': 'terrain/castle/snowy/keep-tile', 'city-blue': ('terrain/castle/keep-tile', 0.6),
}

# Cards the game cannot play yet. They have no Wesnoth picture; one of your own is taken in now, so it shows the day the card arrives.

# Your own map pictures. A ground picture covers GROUND_SPAN map units each way before it repeats (a space is 72 across),
# kept GROUND_PX pixels square. Sites and props are sized by their width in map units, none rising more than TALLEST,
# and kept MAP_PX pixels to a unit: the map zooms in to about four spaces across, where a unit is some 8 screen pixels
# on a sharp display, so nothing there is stretched. Map pictures are AVIF, which keeps that sharpness for half the size.
GROUND_SPAN = 216
GROUND_PX = 1280
MAP_PX = 8
# A site takes about half its space, so the terrain it stands on shows around it.
SITE_WIDTH = {'city-red': 62, 'city-blue': 62, 'city-green': 62, 'city-white': 62, 'keep': 50, 'monastery': 49, 'monastery-burned': 49, 'village': 48, 'village2': 48, 'village3': 48,
              'portal': 45, 'glade': 43, 'ruins': 42, 'mine': 40, 'den': 40, 'dungeon': 40, 'tomb': 39, 'spawningGrounds': 39, 'mageTower': 29}
PROP_WIDTH = {'forest': 32, 'mountain': 66, 'hills': 42, 'swamp': 30, 'wasteland': 34, 'desert': 40}
TALLEST = 64
SITE_HEIGHT = {'mageTower': 56}   # a thin tower is sized by its height, or it would cover the space behind it


# The smaller things, one picture each: how every kind is cut and how big it is kept.
#   emblem: a cut-out, fitted inside a square of this many pixels     wide / upright: cropped to fill this size
#   fog: square and repeating, a pattern on the map                   screen: a backdrop for the page, never drawn on the map
EXTRA = {'mana': ('emblem', 88), 'shield': ('emblem', 120), 'time': ('emblem', 88), 'ruin': ('emblem', 120), 'token': ('emblem', 128),
         'tactic': ('wide', (480, 272)), 'scene': ('wide', (480, 272)), 'back': ('upright', (240, 340)),
         'tile': ('fog', 512), 'screen': ('screen', (1280, 718)), 'skill': ('square', (192, 192))}


def lift(im, name):
    """A site or prop painted on a plain backdrop, lifted off it. One that already has a see-through background is left alone."""
    if not opaque(im): return im
    try:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from cutout import cutout
    except ImportError as e:
        sys.exit(f'{name} has no see-through background, and lifting it off its backdrop needs numpy and scipy ({e}).')
    return cutout(im)


def fitted(im, width, tallest=TALLEST):
    """Scale a cut-out to a width in map units (kept at MAP_PX pixels to the unit), no taller than `tallest`."""
    box = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
    if box: im = im.crop(box)
    k = min(width * MAP_PX / im.width, tallest * MAP_PX / im.height)
    return im.resize((max(2, round(im.width * k)), max(2, round(im.height * k))), Image.LANCZOS)


def soft_edges(count=4):
    """
    Masks that give a space's ground a clean edge at the hex line: white over the whole space, reaching a unit past it
    and fading over about a unit more, so neighbouring terrains meet at the line without a jagged step or a gap.
    """
    rng = random.Random(7)
    for n in range(count):
        size, half = 384, 192                                  # four pixels to a map unit
        m = Image.new('L', (size, size), 0)
        bumps = [(rng.uniform(1.5, 5.5), rng.uniform(0, math.tau), f) for f in (2, 3, 5, 7, 11)]
        pts = []
        for i in range(360):
            a = math.tau * i / 360
            # how far the outline of a flat-topped space, 36 units from centre to corner and to its flat sides, lies in this direction
            edge = min(36 / max(abs(math.sin(a)), 1e-6), 36 / max(abs(math.cos(a)) + abs(math.sin(a)) / 2, 1e-6))
            reach = edge + 1 + sum(h * (0.5 + 0.5 * math.sin(f * a + ph)) for h, ph, f in bumps) / 60
            pts.append((half + math.cos(a) * reach * 4, half + math.sin(a) * reach * 4))
        ImageDraw.Draw(m).polygon(pts, fill=255)
        m = m.filter(ImageFilter.GaussianBlur(2.5))
        buf = io.BytesIO(); m.save(buf, 'PNG', optimize=True)
        art[f'm-soft-{n}'] = ('data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode(), 96, 96)


def find(rel):
    if ROOT is None: raise FileNotFoundError(f'{rel}: not among the pictures already built; run again with the Wesnoth images folder')
    for ext in ('.webp', '.png'):
        p = ROOT + rel + ext
        if os.path.exists(p): return p
    if FLAT and rel.startswith('terrain/'):
        p = FLAT + rel[len('terrain/'):].replace('/', '__') + '.png'
        if os.path.exists(p): return p
    raise FileNotFoundError(rel)


# Your own sets are encoded as AVIF throughout (see avif below); the Wesnoth set's small pixel-art pictures stay WebP.
OWN_AVIF = False


def uri(im, quality=76, lossless=False):
    if OWN_AVIF and not lossless: return avif(im, quality - 16)
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=quality, lossless=lossless, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


def avif(im, quality=60):
    """A map picture as AVIF: about 40% smaller than WebP at the same look, which is what lets the map stay sharp close up."""
    buf = io.BytesIO()
    im.save(buf, 'AVIF', quality=quality, speed=4)
    return 'data:image/avif;base64,' + base64.b64encode(buf.getvalue()).decode()


def recolour(im, hue, green=False):
    """Turn the strongly coloured parts of a picture to another hue, leaving greys alone. `green`: flags, whose cloth is green."""
    im = im.convert('RGBA')
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if a and s > 0.3 and (h < 0.08 or h > 0.9 or (0.55 < h < 0.95) or (green and 0.2 < h < 0.45)):
                r, g, b = colorsys.hsv_to_rgb(hue, min(1, s * 1.1), v)
                px[x, y] = (int(r * 255), int(g * 255), int(b * 255), a)
    return im


def face_box(rel, im):
    w, h = im.size
    if rel in FACES:
        cx, cy, s = FACES[rel]
        side = s * w
        return (cx * w - side / 2, cy * h - side / 2, cx * w + side / 2, cy * h + side / 2)
    box = im.getchannel('A').getbbox() or (0, 0, w, h)
    x0, y0, x1, y1 = box
    if rel.startswith(WHOLE):
        side = max(x1 - x0, y1 - y0)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        return (cx - side / 2, cy - side / 2, cx + side / 2, cy + side / 2)
    # The head is near the top: centre on the weight of the upper rows.
    band = im.getchannel('A').crop((x0, y0, x1, y0 + int((y1 - y0) * 0.26)))
    cols = [sum(band.getpixel((x, y)) for y in range(0, band.height, 3)) for x in range(band.width)]
    total = sum(cols) or 1
    cx = x0 + sum(i * c for i, c in enumerate(cols)) / total
    side = max(130, (y1 - y0) * 0.5)
    top = y0 - side * 0.04
    return (cx - side / 2, top, cx + side / 2, top + side)


art = {}
if ROOT is None:
    # Keep every picture already built, except those of your own sets, which are made again below.
    mine = tuple(f'{kind}-{d}-' for d in (os.listdir(ARTDIR) if os.path.isdir(ARTDIR) else []) if os.path.isdir(os.path.join(ARTDIR, d)) for kind in 'cpftgxb')
    for k, d, w, h in re.findall(r'^  "([^"]+)": \["([^"]+)", (\d+), (\d+)\],$', open(OUT).read(), re.M):
        if not k.startswith(mine): art[k] = (d, int(w), int(h))
key = lambda rel: rel.replace('/', '-').replace('+', '_').replace('.', '_')
IMAGES = ('png', 'jpg', 'jpeg', 'webp')


def custom(folder, name):
    """A picture of your own for this name in the given folder, if there is one."""
    if not folder: return None
    for ext in IMAGES:
        path = os.path.join(ARTDIR, folder, f'{name}.{ext}')
        if os.path.exists(path): return Image.open(path).convert('RGBA')
    return None


def cover(im, w, h, top=0.5):
    """Scale and crop a picture to fill w by h, keeping `top` of the spare height above."""
    k = max(w / im.width, h / im.height)
    im = im.resize((max(w, round(im.width * k)), max(h, round(im.height * k))), Image.LANCZOS)
    x = (im.width - w) // 2
    y = int((im.height - h) * top)
    return im.crop((x, y, x + w, y + h))


def opaque(im):
    return im.getchannel('A').getextrema()[0] > 200


def space_shape(size=144):
    src = io.BytesIO(base64.b64decode(art['t-grass-green'][0].split(',', 1)[1])) if ROOT is None else find('terrain/grass/green')
    return Image.open(src).convert('RGBA').resize((size, size), Image.LANCZOS).getchannel('A')


def portrait(rel, size=256):
    k = 'p-' + key(rel)
    if k not in art:
        im = Image.open(find('portraits/' + rel)).convert('RGBA')
        art[k] = (uri(im.resize((size, size), Image.LANCZOS)), size, size)
    return key(rel)


def face(rel):
    k = 'f-' + key(rel)
    if k not in art:
        im = Image.open(find('portraits/' + rel)).convert('RGBA')
        x0, y0, x1, y1 = (int(v) for v in face_box(rel, im))
        # The box may reach past the picture's edge; pad with nothing rather than stretch.
        pad = Image.new('RGBA', (x1 - x0, y1 - y0), (0, 0, 0, 0))
        pad.paste(im.crop((max(0, x0), max(0, y0), min(im.width, x1), min(im.height, y1))), (max(0, -x0), max(0, -y0)))
        art[k] = (uri(pad.resize((112, 112), Image.LANCZOS), 80), 112, 112)


def tile(rel, hue=None):
    k = 't-' + key(rel) + ('' if hue is None else '-h')
    if k not in art:
        im = Image.open(find(rel if rel.startswith(('scenery/', 'items/')) else 'terrain/' + rel if not rel.startswith('terrain/') else rel)).convert('RGBA')
        if hue is not None: im = recolour(im, hue)
        # Twice the size, smoothly: the originals are small and would otherwise show their pixels.
        im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
        art[k] = (uri(im, 88), im.width // 2, im.height // 2)
    return k


for name, (rel, hue) in OBJECTS.items():
    if 'o-' + name in art: continue
    im = Image.open(find(rel)).convert('RGBA')
    if hue is not None: im = recolour(im, hue, rel.startswith('flags/'))
    box = im.getchannel('A').getbbox()
    im = im.crop(box) if box else im
    scale = 200 / max(im.size)
    im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    art['o-' + name] = (uri(im, 86), im.width, im.height)


def make_set(folder):
    """One set of visuals: the Wesnoth pictures, with those from a folder of your own (if given) in their place."""
    flat = []   # pictures with no see-through background: shown whole, not as a cut-out figure
    spots_file = os.path.join(ARTDIR, folder, 'faces.json') if folder else ''
    spots = json.load(open(spots_file)) if os.path.exists(spots_file) else {}
    pic = {'hero': {}, 'unit': {}, 'enemy': {}, 'card': {}}
    for group, table in (('hero', HEROES), ('unit', UNITS), ('enemy', ENEMIES), ('card', CARDS), ('card', {k: None for k in OBJECTS})):
        for name, rel in table.items():
            im = custom(folder, f'{group}-{name}')
            if im is not None:
                k = f'{folder}-{group}-{name}'
                if group in ('card', 'unit'): art['c-' + k] = (uri(cover(im, 480, 272, 0.25), 80), 480, 272)
                # The square picture is what stands on the map, and only a hero does; cards and Units show the wide one, enemies their token.
                if group == 'hero':
                    art['p-' + k] = (uri(cover(im, 320, 320, 0.1)), 320, 320)
                    if opaque(im): flat.append('p-' + k)
                if group in ('hero', 'enemy'):
                    # The round token shows the face: by default the top middle of the picture, or the spot faces.json names.
                    if f'{group}-{name}' in spots:
                        cx, cy, part = spots[f'{group}-{name}']
                        side = int(min(im.size) * part)
                        x, y = int(cx * im.width - side / 2), int(cy * im.height - side / 2)
                    else:
                        side = int(min(im.size) * 0.5)
                        x, y = (im.width - side) // 2, int(im.height * 0.06)
                    art['f-' + k] = (uri(im.crop((x, y, x + side, y + side)).resize((112, 112), Image.LANCZOS), 80), 112, 112)
                pic[group][name] = k
            elif rel:
                pic[group][name] = portrait(rel, 320 if group == 'hero' else 256)
                if group in ('hero', 'enemy'): face(rel)

    own = lambda pattern: sorted(p for ext in IMAGES for p in glob.glob(os.path.join(ARTDIR, folder, f'{pattern}.{ext}'))) if folder else []
    terrain, overlay, ground, stand = {}, {}, {}, []
    for name, rels in TERRAIN.items():
        terrain[name] = [tile(r) for r in rels]
        if name in OVERLAY: overlay[name] = [tile(r) if r else '' for r in OVERLAY[name]]
        mine = own(f'terrain-{name}*')
        if not mine: continue
        # Your own ground repeats without a seam and runs on across spaces; several pictures of one terrain are mixed.
        ground[name] = []
        for path in mine:
            k = f'g-{folder}-{name}-{len(ground[name])}'
            art[k] = (avif(Image.open(path).convert('RGB').resize((GROUND_PX, GROUND_PX), Image.LANCZOS), 52), GROUND_SPAN, GROUND_SPAN)
            ground[name].append(k)
        # What grows on your ground is yours too: the props you made for this terrain, or nothing.
        overlay.pop(name, None)
        for path in own(f'prop-{name}*'):
            im = fitted(lift(Image.open(path).convert('RGBA'), os.path.basename(path)), PROP_WIDTH.get(name, 48))
            k = f't-{folder}-prop-{name}-{len(overlay.get(name, []))}'
            art[k] = (avif(im, 62), im.width / MAP_PX, im.height / MAP_PX)
            overlay.setdefault(name, []).append(k); stand.append(k)

    sites = {name: tile(*v) if isinstance(v, tuple) else tile(v) for name, v in SITES.items()}
    mine = set()
    for name in list(sites):
        im = custom(folder, f'site-{name}')
        if im is None: continue
        # A site stands on the ground as a cut-out, so the same village serves plains, swamp and desert alike.
        im = fitted(lift(im, f'site-{name}'), SITE_WIDTH.get(name, 60), SITE_HEIGHT.get(name, TALLEST))
        art[f't-{folder}-site-{name}'] = (avif(im, 66), im.width / MAP_PX, im.height / MAP_PX)
        sites[name] = f't-{folder}-site-{name}'
        stand.append(sites[name]); mine.add(name)
    for extra in ('village2', 'village3'):
        if 'village' in mine and extra not in mine: sites[extra] = sites['village']
    extra = {}
    for kind, (how, dims) in EXTRA.items():
        for path in own(f'{kind}-*'):
            name = os.path.splitext(os.path.basename(path))[0]
            im = Image.open(path)
            if how == 'emblem':
                im = im.convert('RGBA')
                box = im.getchannel('A').point(lambda v: 255 if v > 24 else 0).getbbox()
                if box: im = im.crop(box)
                im.thumbnail((dims, dims), Image.LANCZOS)
                k = f'x-{folder}-{name}'
                art[k] = (uri(im, 88), im.width, im.height)
            elif how == 'fog':
                k = f'g-{folder}-{name}'
                # Fog is soft by nature and stays small; the sea is crisp water like a lake, so it is kept as sharp as the ground.
                sharp = name in ('tile-sea', 'tile-beach')    # the beach is crisp sand along the coast, like the ground
                px = GROUND_PX if sharp else dims
                art[k] = (avif(im.convert('RGB').resize((px, px), Image.LANCZOS), 52 if sharp else 50), GROUND_SPAN, GROUND_SPAN)
            else:
                k = f'{"b" if how == "screen" else "x"}-{folder}-{name}'
                art[k] = (uri(cover(im.convert('RGB'), *dims, 0.5), 72 if how == 'screen' else 78), *dims)
            extra[name] = k
    if ground or any(k.startswith('tile-') for k in extra): soft_edges()
    return {'pic': pic, 'terrain': terrain, 'overlay': overlay, 'sites': sites, 'flat': flat, 'ground': ground, 'stand': stand, 'extra': extra}


# The Wesnoth set always; then one more for each folder under art/ that holds pictures.
sets = {'wesnoth': dict(make_set(None), name='Painted (Wesnoth)')}
for folder in sorted(os.listdir(ARTDIR)) if os.path.isdir(ARTDIR) else []:
    full = os.path.join(ARTDIR, folder)
    if not os.path.isdir(full) or not any(f.lower().endswith(IMAGES) for f in os.listdir(full)): continue
    label = os.path.join(full, 'name.txt')
    OWN_AVIF = True
    sets[folder] = dict(make_set(folder), name=open(label).read().strip() if os.path.exists(label) else folder.replace('-', ' ').title())

js = lambda v: repr(v).replace("'", '"')
with open(OUT, 'w') as f:
    f.write('// Generated by scripts/art/build_art.py. Do not edit by hand.\n')
    f.write('// Artwork from The Battle for Wesnoth, GPL v2+ / CC BY-SA 4.0. See CREDITS.md.\n\n')
    f.write('/** One set of visuals: which picture shows each thing. */\n')
    f.write('export interface ArtSet {\n  name: string;\n  /** The picture for each hero, Unit, enemy and card. */\n  pic: Record<string, Record<string, string>>;\n')
    f.write('  terrain: Record<string, string[]>;\n  overlay: Record<string, string[]>;\n  sites: Record<string, string>;\n')
    f.write('  /** Pictures that fill their frame, with no see-through background. */\n  flat: string[];\n')
    f.write('  /** Terrains painted as one ground that repeats without a seam and runs on across spaces: its pictures. */\n  ground: Record<string, string[]>;\n')
    f.write('  /** Cut-out sites and props, which stand on the ground from their base. */\n  stand: string[];\n')
    f.write('  /** The smaller things by name, where the set has a picture: mana-red, shield-Tovak, token-orc, ruin-back, time-day, tactic-early-bird, back-deed, tile-sea, scene-village, screen-title, skill-tovak-motivation. */\n  extra: Record<string, string>;\n}\n\n')
    f.write('export const SETS: Record<string, ArtSet> = {\n')
    for name, data in sets.items():
        f.write(f'  "{name}": {{ name: {js(data["name"])}, pic: {js(data["pic"])},\n    terrain: {js(data["terrain"])},\n    overlay: {js(data["overlay"])},\n    sites: {js(data["sites"])},\n    flat: {js(data["flat"])},\n    ground: {js(data["ground"])},\n    stand: {js(data["stand"])},\n    extra: {js(data["extra"])} }},\n')
    f.write('};\n\n')
    f.write('/** Every picture: [data, width, height]. */\n')
    f.write('export const ART: Record<string, [string, number, number]> = {\n')
    for k in sorted(art):
        d, w, h = art[k]
        f.write(f'  "{k}": ["{d}", {w}, {h}],\n')
    f.write('};\n')
total = sum(len(v[0]) for v in art.values())
print(len(art), 'pictures,', round(total / 1e6, 2), 'MB; sets:', ', '.join(sets))
