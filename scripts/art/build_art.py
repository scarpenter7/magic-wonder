#!/usr/bin/env python3
"""
Builds src/ui/artdata.ts: the painted artwork the game shows, embedded as web-sized images.

Every folder under art/ that holds pictures (art/midjourney/, say; its name, or the words in its name.txt,
appear in the game's Visuals menu) makes one set of visuals, beside the hand-drawn look the game draws itself.
Put images in it named after what they show, and run:

        python3 scripts/art/build_art.py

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
    screen-victory-Tovak.png                         wide (16:9): the end when that hero wins; made by victory.py instead, as files of their own
  Sites and props stand on the ground as cut-outs. Give them a see-through background, or paint them alone on plain
  white and the build lifts them off it (cutout.py; that needs numpy and scipy, and rembg if it is installed).
PNG, JPG and WebP all work. docs/art-prompts.md lists every name. A picture a set lacks is reported, and the game
draws its own in its place.
A hero's or enemy's round token shows the top middle of its picture. Where the face is elsewhere, name the spot in a
faces.json in the folder: {"enemy-minotaur": [0.66, 0.42, 0.48]} is the centre across, the centre down, and the size,
each as a part of the picture. An enemy's whole picture is kept too, for its help panel.

(The set painted from The Battle for Wesnoth's artwork was retired on 2026-12-02; its pictures are no longer built.)
"""

import base64, glob, io, json, math, os, random, sys
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'src', 'ui', 'artdata.ts')
ARTDIR = os.path.join(os.path.dirname(__file__), '..', '..', 'art')

# The pictures a set can have, by name: each is looked for as <group>-<name> in the set's folder.
HEROES = ['Arythea', 'Tovak', 'Goldyx', 'Norowas', 'Wolfhawk', 'Krang', 'Braevalar']
UNITS = ['peasants', 'foresters', 'herbalists', 'utem-crossbowmen', 'utem-guardsmen', 'utem-swordsmen', 'guardian-golems', 'illusionists', 'red-cape-monks', 'northern-monks', 'savage-monks', 'fire-golems', 'ice-golems', 'fire-mages', 'ice-mages', 'amotep-gunners', 'amotep-freezers', 'catapults', 'altem-mages', 'altem-guardians']
ENEMIES = ['prowlers', 'diggers', 'cursed-hags', 'wolf-riders', 'ironclads', 'orc-summoners', 'crossbowmen', 'guardsmen', 'swordsmen', 'golems', 'monks', 'illusionists', 'ice-mages', 'ice-golems', 'fire-mages', 'fire-golems', 'minotaur', 'gargoyle', 'medusa', 'crypt-worm', 'werewolf', 'freezers', 'gunners', 'altem-guardsmen', 'altem-mages', 'swamp-dragon', 'fire-dragon', 'ice-dragon', 'high-dragon']
# Cards, and the Artifacts (objects) among them.
CARDS = ['march', 'stamina', 'swiftness', 'rage', 'determination', 'tranquility', 'promise', 'threaten', 'crystallize', 'mana-draw', 'concentration', 'improvisation', 'battle-versatility', 'cold-toughness', 'will-focus', 'noble-manners', 'swift-reflexes', 'tirelessness', 'savage-harvesting', 'ruthless-coercion', 'one-with-the-land', 'druidic-paths', 'wound', 'fire-bolt', 'blood-rage', 'intimidate', 'blood-ritual', 'decompose', 'ice-bolt', 'ice-shield', 'frost-bridge', 'pure-magic', 'steady-tempo', 'crystal-mastery', 'swift-bolt', 'agility', 'song-of-wind', 'heroic-tale', 'diplomacy', 'mana-storm', 'learning', 'crushing-bolt', 'refreshing-walk', 'path-finding', 'regeneration', 'in-need', 'ambush', 'fireball', 'flame-wall', 'burning-shield', 'demolish', 'snowstorm', 'mana-bolt', 'chill', 'expose', 'whirlwind', 'tremor', 'restoration', 'horn-of-wrath', 'into-the-heat', 'maximal-effect', 'magic-talent', 'training', 'space-bending', 'wings-of-wind', 'call-to-arms', 'underground-travel', 'meditation', 'mana-meltdown', 'mana-claim', 'mind-read', 'energy-flow', 'ruby-ring', 'sapphire-ring', 'emerald-ring', 'diamond-ring', 'golden-grail', 'endless-bag-of-gold', 'endless-gem-pouch', 'amulet-of-the-sun', 'amulet-of-darkness', 'banner-of-glory', 'banner-of-fear', 'banner-of-protection', 'banner-of-courage', 'sword-of-justice', 'book-of-wisdom']
TERRAINS = ['plains', 'hills', 'forest', 'wasteland', 'desert', 'swamp', 'lake', 'mountain']
SITES = ['portal', 'village', 'monastery', 'monastery-burned', 'glade', 'mine', 'keep', 'mageTower', 'den', 'spawningGrounds', 'dungeon', 'tomb', 'ruins', 'city-red', 'city-green', 'city-white', 'city-blue']
# Sites that may be painted more than once: site-keep2, site-keep3 and so on. The map gives each space one of them, by
# where it is (never by what is hidden there), so two keeps side by side look different (Sam, 2026-12-04).
SITE_VERSIONS = {'village': 3, 'keep': 4, 'mageTower': 4, 'dungeon': 4, 'tomb': 4, 'ruins': 4}
VERSIONS = [f'{s}{n}' for s, k in SITE_VERSIONS.items() for n in range(2, k + 1)]

# Your own map pictures. A ground picture covers GROUND_SPAN map units each way before it repeats (a space is 72 across),
# kept GROUND_PX pixels square. Sites and props are sized by their width in map units, none rising more than TALLEST,
# and kept MAP_PX pixels to a unit: the map zooms in to about four spaces across, where a unit is some 8 screen pixels
# on a sharp display, so nothing there is stretched. Map pictures are AVIF, which keeps that sharpness for half the size.
GROUND_SPAN = 216
# Some grounds repeat over a shorter span, so their features (tree crowns, stones, dunes) are drawn at the size the board
# game's tiles show them: several to a space (Sam, 2026-12-03).
GROUND_SPANS = {'forest': 132, 'swamp': 160, 'wasteland': 150, 'desert': 110, 'hills': 150}
# A map space is a regular flat-topped hexagon, 72 units across corner to corner and this tall (G24).
SPACE_H = 36 * math.sqrt(3)
GROUND_PX = 1280
STANDING_PEAKS = True
MAP_PX = 8
# A site takes about half its space, so the terrain it stands on shows around it.
SITE_WIDTH = {'city-red': 62, 'city-blue': 62, 'city-green': 62, 'city-white': 62, 'keep': 50, 'monastery': 49, 'monastery-burned': 49, 'village': 48,
              'portal': 45, 'glade': 43, 'ruins': 42, 'mine': 40, 'den': 40, 'dungeon': 40, 'tomb': 39, 'spawningGrounds': 39, 'mageTower': 29}
PROP_WIDTH = {'forest': 32, 'mountain': 66, 'hills': 42, 'swamp': 30, 'wasteland': 34, 'desert': 40}
TALLEST = 64
SITE_HEIGHT = {'mageTower': 56}   # a thin tower is sized by its height, or it would cover the space behind it


# The smaller things, one picture each: how every kind is cut and how big it is kept.
#   emblem: a cut-out, fitted inside a square of this many pixels     wide / upright: cropped to fill this size
#   fog: square and repeating, a pattern on the map                   screen: a backdrop for the page, never drawn on the map
EXTRA = {'mana': ('emblem', 88), 'shield': ('emblem', 120), 'time': ('emblem', 88), 'ruin': ('emblem', 120), 'token': ('emblem', 128),
         'tactic': ('wide', (480, 272)), 'scene': ('wide', (480, 272)), 'back': ('upright', (240, 340)),
         'tile': ('fog', 512), 'screen': ('screen', (1280, 718)), 'skill': ('square', (192, 192)),
         'icon': ('emblem', 96), 'badge': ('emblem', 96), 'mat': ('texture', 384), 'hero': ('emblem', 360)}
# Repeating pictures kept as sharp as the ground, and how many map units each repeats over: the paper map around the
# land (G14) repeats over a wider span, so its drawings are not seen to repeat.
CRISP_FOG = {'tile-sea': (GROUND_PX, GROUND_SPAN), 'tile-beach': (GROUND_PX, GROUND_SPAN), 'tile-ocean': (GROUND_PX, GROUND_SPAN), 'tile-paper': (2560, 540)}
# Kinds drawn at the size above but stored with more pixels, for help panels and the encyclopedia on a 2x screen (G1).
# How wide a backdrop for the whole window is kept (G34).
SCREEN_PX = 2560
SHARP = {'tactic': (840, 476), 'scene': (840, 476), 'skill': (384, 384)}


art = {}
IMAGES = ('png', 'jpg', 'jpeg', 'webp')
# Every picture used to be AVIF (about 40% smaller than WebP at the same look). The artifact host only lets a page
# be shared outside the organization when its pictures are JPEG, PNG, GIF or WebP, so they are WebP now (see avif).
OWN_AVIF = True

def uri(im, quality=76, lossless=False):
    if OWN_AVIF and not lossless: return avif(im, quality - 16)
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=quality, lossless=lossless, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


def avif(im, quality=60):
    """A picture for the page. Once AVIF; now WebP at quality 80, which looks like the AVIF qualities used here (50 to
    66), because the artifact host's sharing review accepts only JPEG, PNG, GIF and WebP. `quality` is the AVIF
    quality the callers were tuned for and is kept for them; scripts/art/to_webp.py converts an older artdata.ts."""
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=80, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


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
            # how far the outline of a regular flat-topped space, 36 units from centre to corner and SPACE_H/2 to its top and
            # bottom sides, lies in this direction (G24)
            hh = SPACE_H / 2
            edge = min(hh / max(abs(math.sin(a)), 1e-6), 36 / max(abs(math.cos(a)) + abs(math.sin(a)) * 18 / hh, 1e-6))
            reach = edge + 1 + sum(h * (0.5 + 0.5 * math.sin(f * a + ph)) for h, ph, f in bumps) / 60
            pts.append((half + math.cos(a) * reach * 4, half + math.sin(a) * reach * 4))
        ImageDraw.Draw(m).polygon(pts, fill=255)
        m = m.filter(ImageFilter.GaussianBlur(2.5))
        buf = io.BytesIO(); m.save(buf, 'PNG', optimize=True)
        art[f'm-soft-{n}'] = ('data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode(), 96, 96)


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



def make_set(folder):
    """One set of visuals, from the pictures in a folder under art/. What it lacks is reported, and left to the game."""
    flat = []   # pictures with no see-through background: shown whole, not as a cut-out figure
    missing = []
    spots_file = os.path.join(ARTDIR, folder, 'faces.json')
    spots = json.load(open(spots_file)) if os.path.exists(spots_file) else {}
    pic = {'hero': {}, 'unit': {}, 'enemy': {}, 'card': {}}
    for group, table in (('hero', HEROES), ('unit', UNITS), ('enemy', ENEMIES), ('card', CARDS)):
        for name in table:
            im = custom(folder, f'{group}-{name}')
            if im is None:
                missing.append(f'{group}-{name}')
                continue
            k = f'{folder}-{group}-{name}'
            # A card's picture is drawn 480 by 272 but stored at 840 by 476: sharp on a 2x screen with the hand at its largest (G1).
            if group in ('card', 'unit'): art['c-' + k] = (avif(cover(im.convert('RGB'), 840, 476, 0.25), 50), 480, 272)
            # The square picture is what stands on the map, and only a hero does; cards and Units show the wide one, enemies their token.
            if group == 'hero':
                art['p-' + k] = (uri(cover(im, 320, 320, 0.1)), 320, 320)
                if opaque(im): flat.append('p-' + k)
            if group in ('enemy', 'hero'):
                # The whole picture, uncropped, for the help panel of an enemy (G21) or a hero (G27): sharp across a panel 320 pixels wide on a 2x screen.
                whole = im.convert('RGB'); whole = whole.resize((800, round(whole.height * 800 / whole.width)), Image.LANCZOS)
                art['e-' + k] = (avif(whole, 50), 640, round(whole.height * 640 / 800))
            if group in ('hero', 'enemy'):
                # The round token shows the face: by default the top middle of the picture, or the spot faces.json names.
                if f'{group}-{name}' in spots:
                    cx, cy, part = spots[f'{group}-{name}']
                    side = int(min(im.size) * part)
                    x, y = int(cx * im.width - side / 2), int(cy * im.height - side / 2)
                else:
                    side = int(min(im.size) * 0.5)
                    x, y = (im.width - side) // 2, int(im.height * 0.06)
                # Drawn 112 across, stored at 256: sharp on a 2x screen at the map's closest zoom (G1).
                art['f-' + k] = (avif(im.crop((x, y, x + side, y + side)).resize((256, 256), Image.LANCZOS), 60), 112, 112)
            pic[group][name] = k

    own = lambda pattern: sorted(p for ext in IMAGES for p in glob.glob(os.path.join(ARTDIR, folder, f'{pattern}.{ext}')))
    overlay, ground, stand = {}, {}, []
    for name in TERRAINS:
        mine = own(f'terrain-{name}*')
        if not mine:
            missing.append(f'terrain-{name}')
            continue
        # Ground repeats without a seam and runs on across spaces; several pictures of one terrain are mixed.
        ground[name] = []
        for path in mine:
            k = f'g-{folder}-{name}-{len(ground[name])}'
            span = GROUND_SPANS.get(name, GROUND_SPAN)
            art[k] = (avif(Image.open(path).convert('RGB').resize((round(GROUND_PX * span / GROUND_SPAN),) * 2, Image.LANCZOS), 52), span, span)
            ground[name].append(k)
        # Nothing is pasted on the ground of other terrains: each is one painting with its trees, rocks or mud in it.
        # A mountain keeps its one towering peak standing on its rock ground, as Sam asked (2026-12-03).
        for path in (own(f'prop-{name}*') if name == 'mountain' and STANDING_PEAKS else []):
            im = fitted(lift(Image.open(path).convert('RGBA'), os.path.basename(path)), PROP_WIDTH.get(name, 48))
            k = f't-{folder}-prop-{name}-{len(overlay.get(name, []))}'
            art[k] = (avif(im, 62), im.width / MAP_PX, im.height / MAP_PX)
            overlay.setdefault(name, []).append(k); stand.append(k)

    sites = {}
    for name in SITES + VERSIONS:
        im = custom(folder, f'site-{name}')
        if im is None:
            if name not in VERSIONS: missing.append(f'site-{name}')
            continue
        # A site stands on the ground as a cut-out, so the same village serves plains, swamp and desert alike.
        kind = name.rstrip('0123456789')
        im = fitted(lift(im, f'site-{name}'), SITE_WIDTH.get(kind, 60), SITE_HEIGHT.get(kind, TALLEST))
        art[f't-{folder}-site-{name}'] = (avif(im, 66), im.width / MAP_PX, im.height / MAP_PX)
        sites[name] = f't-{folder}-site-{name}'
        stand.append(sites[name])
    extra = {}
    for kind, (how, dims) in EXTRA.items():
        for path in own(f'{kind}-*'):
            name = os.path.splitext(os.path.basename(path))[0]
            # A hero's own victory painting is a file beside the page, not part of this one (victory.py).
            if name.startswith('screen-victory-'): continue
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
                # Fog is soft by nature and stays small; the sea, beach, ocean and paper are kept as sharp as the ground.
                px, span = CRISP_FOG.get(name, (dims, GROUND_SPAN))
                art[k] = (avif(im.convert('RGB').resize((px, px), Image.LANCZOS), (44 if name == 'tile-paper' else 52) if name in CRISP_FOG else 50), span, span)
            elif how == 'texture':
                # A material for the stylesheet (the cards' parchment and frames, G2): repeating, never drawn on the map.
                k = f'b-{folder}-{name}'
                im = im.convert('RGBA' if 'A' in im.getbands() else 'RGB'); im.thumbnail((dims, dims), Image.LANCZOS)
                art[k] = (avif(im, 62), im.width, im.height)
            else:
                k = f'{"b" if how == "screen" else "x"}-{folder}-{name}'
                if how == 'screen':
                    # Backdrops fill the whole window (and the map day and night lie unblurred behind the hand, G15): upscaled
                    # sources are kept SCREEN_PX wide, sharp on a 2560-wide window (G34).
                    w = min(im.width, SCREEN_PX)
                    art[k] = (avif(im.convert('RGB').resize((w, round(im.height * w / im.width)), Image.LANCZOS), 50), w, round(im.height * w / im.width))
                elif kind in SHARP:
                    # Shown large in help panels and the encyclopedia: stored with more pixels than the size it is drawn at (G1).
                    w, h = SHARP[kind]
                    art[k] = (avif(cover(im.convert('RGB'), w, h, 0.5), 50), *dims)
                else:
                    art[k] = (uri(cover(im.convert('RGB'), *dims, 0.5), 72 if how == 'screen' else 78), *dims)
            extra[name] = k
    if missing: print(f'{folder}: no picture for', ', '.join(missing), '(the game draws its own there)')
    return {'pic': pic, 'terrain': {}, 'overlay': overlay, 'sites': sites, 'flat': flat, 'ground': ground, 'stand': stand, 'extra': extra}


# One set for each folder under art/ that holds pictures.
soft_edges()
sets = {}
for folder in sorted(os.listdir(ARTDIR)) if os.path.isdir(ARTDIR) else []:
    full = os.path.join(ARTDIR, folder)
    if not os.path.isdir(full) or not any(f.lower().endswith(IMAGES) for f in os.listdir(full)): continue
    label = os.path.join(full, 'name.txt')
    sets[folder] = dict(make_set(folder), name=open(label).read().strip() if os.path.exists(label) else folder.replace('-', ' ').title())

js = lambda v: repr(v).replace("'", '"')
with open(OUT, 'w') as f:
    f.write('// Generated by scripts/art/build_art.py. Do not edit by hand.\n')
    f.write('// Pictures made for this game (see CREDITS.md).\n\n')
    f.write('/** One set of visuals: which picture shows each thing. */\n')
    f.write('export interface ArtSet {\n  name: string;\n  /** The picture for each hero, Unit, enemy and card: a key whose c-, p-, f- and e- pictures are its card, portrait, token face and whole picture. */\n  pic: Record<string, Record<string, string>>;\n')
    f.write('  /** Plain terrain tiles (no longer built: every set paints its ground). */\n  terrain: Record<string, string[]>;\n  overlay: Record<string, string[]>;\n  sites: Record<string, string>;\n')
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
