#!/usr/bin/env python3
"""
Makes each hero's own victory painting for the web: art/<set>/screen-victory-HERO.(png|jpg|webp) becomes
site/victory/HERO.webp, 16:9 and as sharp as the other backdrops (SCREEN_PX wide, build_art.py).

        python3 scripts/art/victory.py                 # the Midjourney set

They are not part of src/ui/artdata.ts like the other pictures: the game fetches the winner's only when a game is about
to end (src/ui/victory.ts). Needs Pillow alone.
"""
import glob, os, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
HEROES = ['Arythea', 'Tovak', 'Goldyx', 'Norowas', 'Wolfhawk', 'Krang', 'Braevalar']
SCREEN_PX = 2560


def build(folder='midjourney'):
    out = os.path.join(ROOT, 'site', 'victory')
    os.makedirs(out, exist_ok=True)
    for hero in HEROES:
        found = [p for ext in ('png', 'jpg', 'jpeg', 'webp') for p in glob.glob(os.path.join(ROOT, 'art', folder, f'screen-victory-{hero}.{ext}'))]
        if not found:
            print(f'{hero}: no picture yet; the game shows screen-victory for this hero')
            continue
        im = Image.open(found[0]).convert('RGB')
        was = im.size
        # To 16:9, keeping the middle across and, as the hero's head is near the top, most of the height above.
        w, h = min(im.width, round(im.height * 16 / 9)), min(im.height, round(im.width * 9 / 16))
        x, y = (im.width - w) // 2, round((im.height - h) * 0.25)
        im = im.crop((x, y, x + w, y + h))
        if im.width > SCREEN_PX: im = im.resize((SCREEN_PX, round(SCREEN_PX * 9 / 16)), Image.LANCZOS)
        path = os.path.join(out, f'{hero}.webp')
        im.save(path, 'WEBP', quality=80, method=6)
        small = '' if was[0] >= SCREEN_PX else f'  ONLY {was[0]} WIDE: softer than the other backdrops'
        print(f'{hero}: {was[0]}x{was[1]} -> {im.width}x{im.height}, {os.path.getsize(path) // 1024} KB{small}')


if __name__ == '__main__': build(*sys.argv[1:2])
