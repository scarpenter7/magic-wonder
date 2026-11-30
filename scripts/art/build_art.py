#!/usr/bin/env python3
"""
Builds src/ui/artdata.ts: the painted artwork the game shows, embedded as web-sized images.

The pictures come from The Battle for Wesnoth (https://www.wesnoth.org), whose artwork is free
to reuse under GPL v2+ / CC BY-SA 4.0 (see CREDITS.md). This script picks one image for each hero,
Unit, enemy, card, terrain and site, shrinks and crops it, and writes the lot into one module.

Usage:  python3 scripts/art/build_art.py /path/to/wesnoth/data/core/images [/path/to/extra/terrain]
The terrain folder may be flattened (grass__green.png) or the original tree (terrain/grass/green.png).

Your own pictures take the place of these, one at a time. Put an image in art/custom/ named after
what it shows and run this script again:
    hero-Arythea.png   enemy-prowlers.png     square; a figure from the waist up, head near the top
    card-rage.png      unit-peasants.png      wide (16:9); the whole picture is shown on the card
    terrain-plains.png (or -1, -2 ... for variety)   square, seen from above; it is cut to the space's shape
    site-village.png                                  square; a building or landmark on a plain background
PNG, JPG and WebP all work. docs/art-prompts.md lists every name.
"""
import base64, colorsys, glob, io, os, sys
from PIL import Image

ROOT = sys.argv[1].rstrip('/') + '/'
FLAT = (sys.argv[2].rstrip('/') + '/') if len(sys.argv) > 2 else None
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'ui', 'artdata.ts')
CUSTOM = os.path.join(os.path.dirname(__file__), '..', '..', 'art', 'custom')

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
}
# Artifacts are objects, not people: small painted icons, enlarged. A third value recolours the picture.
OBJECTS = {
    'ruby-ring': ('icons/jewelry_ring_prismatic', 0.0), 'sapphire-ring': ('icons/jewelry_ring_prismatic', 0.6), 'emerald-ring': ('icons/jewelry_ring_prismatic', 0.35),
    'diamond-ring': ('icons/stone_ring', None), 'golden-grail': ('items/ornate1', None), 'endless-bag-of-gold': ('items/gold-coins-large', None),
    'endless-gem-pouch': ('icons/bag', None), 'amulet-of-the-sun': ('icons/jewelry_necklace_amber', None), 'amulet-of-darkness': ('icons/ankh_necklace', None),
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


def find(rel):
    for ext in ('.webp', '.png'):
        p = ROOT + rel + ext
        if os.path.exists(p): return p
    if FLAT and rel.startswith('terrain/'):
        p = FLAT + rel[len('terrain/'):].replace('/', '__') + '.png'
        if os.path.exists(p): return p
    raise FileNotFoundError(rel)


def uri(im, quality=76, lossless=False):
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=quality, lossless=lossless, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


def recolour(im, hue):
    """Turn the strongly coloured parts of a picture to another hue, leaving greys alone."""
    im = im.convert('RGBA')
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if a and s > 0.3 and (h < 0.08 or h > 0.9 or (0.55 < h < 0.95)):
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
flat = []   # pictures with no see-through background: shown whole, not as a cut-out figure
pic = {'hero': {}, 'unit': {}, 'enemy': {}, 'card': {}}


def custom(name):
    """Your own picture for this name, if there is one."""
    for ext in ('png', 'jpg', 'jpeg', 'webp'):
        hits = glob.glob(os.path.join(CUSTOM, f'{name}.{ext}'))
        if hits: return Image.open(hits[0]).convert('RGBA')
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


def own(group, name):
    """Use your own picture for a hero, Unit, enemy or card. Returns its key, or None."""
    im = custom(f'{group}-{name}')
    if im is None: return None
    k = f'own-{group}-{name}'
    if group in ('card', 'unit'):
        art['c-' + k] = (uri(cover(im, 480, 272, 0.25), 80), 480, 272)
    size = 320 if group == 'hero' else 256
    art['p-' + k] = (uri(cover(im, size, size, 0.1)), size, size)
    if opaque(im): flat.append('p-' + k)
    if group in ('hero', 'enemy'):
        side = int(min(im.size) * 0.5)
        x, y = (im.width - side) // 2, int(im.height * 0.06)
        art['f-' + k] = (uri(im.crop((x, y, x + side, y + side)).resize((112, 112), Image.LANCZOS), 80), 112, 112)
    return k
key = lambda rel: rel.replace('/', '-').replace('+', '_').replace('.', '_')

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

used = []
for group, table in (('hero', HEROES), ('unit', UNITS), ('enemy', ENEMIES), ('card', CARDS)):
    for name, rel in table.items():
        mine = own(group, name)
        if mine:
            pic[group][name] = mine
            continue
        pic[group][name] = portrait(rel, 320 if group == 'hero' else 256)
        used.append('portraits/' + rel)
        if group in ('hero', 'enemy'): face(rel)

for name, (rel, hue) in OBJECTS.items():
    im = Image.open(find(rel)).convert('RGBA')
    if hue is not None: im = recolour(im, hue)
    box = im.getchannel('A').getbbox()
    im = im.crop(box) if box else im
    scale = 200 / max(im.size)
    im = im.resize((max(1, round(im.width * scale)), max(1, round(im.height * scale))), Image.LANCZOS)
    art['o-' + name] = (uri(im, 86), im.width, im.height)

tiles = {}
def tile(rel, hue=None):
    k = 't-' + key(rel) + ('' if hue is None else '-h')
    if k not in art:
        im = Image.open(find(rel if rel.startswith(('scenery/', 'items/')) else 'terrain/' + rel if not rel.startswith('terrain/') else rel)).convert('RGBA')
        if hue is not None: im = recolour(im, hue)
        # Twice the size, smoothly: the originals are small and would otherwise show their pixels.
        im = im.resize((im.width * 2, im.height * 2), Image.LANCZOS)
        art[k] = (uri(im, 88), im.width // 2, im.height // 2)
    return k

def own_tiles(name):
    """Your own ground for a terrain: any of terrain-NAME.png, terrain-NAME-1.png, ... cut to the shape of a space."""
    keys = []
    for path in sorted(glob.glob(os.path.join(CUSTOM, f'terrain-{name}*.*'))):
        im = cover(Image.open(path).convert('RGBA'), 144, 144)
        mask = Image.open(find('terrain/grass/green')).convert('RGBA').resize((144, 144), Image.LANCZOS).getchannel('A')
        im.putalpha(mask)
        k = f't-own-{name}-{len(keys)}'
        art[k] = (uri(im, 86), 72, 72)
        keys.append(k)
    return keys

terrain = {name: own_tiles(name) or [tile(r) for r in rels] for name, rels in TERRAIN.items()}
overlay = {name: [tile(r) if r else '' for r in rels] for name, rels in OVERLAY.items()}
sites = {name: tile(*v) if isinstance(v, tuple) else tile(v) for name, v in SITES.items()}
for name in list(sites):
    im = custom(f'site-{name}')
    if im is not None:
        # A picture with its own background becomes a whole space, cut to shape; a cut-out stands on the ground as it is.
        if opaque(im):
            im = cover(im, 144, 144)
            im.putalpha(Image.open(find('terrain/grass/green')).convert('RGBA').resize((144, 144), Image.LANCZOS).getchannel('A'))
        else:
            im.thumbnail((192, 192), Image.LANCZOS)
        art[f't-own-site-{name}'] = (uri(im, 86), im.width // 2, im.height // 2)
        sites[name] = f't-own-site-{name}'
if custom('site-village') is not None: sites['village2'] = sites['village3'] = sites['village']

with open(OUT, 'w') as f:
    f.write('// Generated by scripts/art/build_art.py. Do not edit by hand.\n')
    f.write('// Artwork from The Battle for Wesnoth, GPL v2+ / CC BY-SA 4.0. See CREDITS.md.\n\n')
    f.write('/** Which picture each hero, Unit, enemy and card uses. */\n')
    f.write('export const PIC: Record<string, Record<string, string>> = ' + repr(pic).replace("'", '"') + ';\n\n')
    f.write('export const TERRAIN_PIC: Record<string, string[]> = ' + repr(terrain).replace("'", '"') + ';\n')
    f.write('export const OVERLAY_PIC: Record<string, string[]> = ' + repr(overlay).replace("'", '"') + ';\n')
    f.write('export const SITE_PIC: Record<string, string> = ' + repr(sites).replace("'", '"') + ';\n\n')
    f.write('/** Pictures that fill their frame, with no see-through background. */\n')
    f.write('export const FLAT: string[] = ' + repr(flat).replace("'", '"') + ';\n\n')
    f.write('/** Every picture: [data, width, height]. */\n')
    f.write('export const ART: Record<string, [string, number, number]> = {\n')
    for k in sorted(art):
        d, w, h = art[k]
        f.write(f'  "{k}": ["{d}", {w}, {h}],\n')
    f.write('};\n')
print('\n'.join(sorted(set(used))), file=open('/tmp/art-used.txt', 'w'))
total = sum(len(v[0]) for v in art.values())
print(len(art), 'pictures,', round(total / 1e6, 2), 'MB')
