"""Painted icons made from pictures the set already has, and tidy-ups of painted icons.

    python3 scripts/art/icon_tools.py

- Day and night: the round day/night tokens (time-day, time-night).
- Deck, draw pile, draw a card, hand, discard pile: the game's own deck back (back-deed), stacked, fanned or tossed.
- Move: the boot without the patch of ground under it. Units: the helmet centred.
Every icon is written as a square, transparent, centred picture (art/midjourney/icon-*.webp).
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art', 'midjourney')
SIZE = 256


def load(name):
    return Image.open(os.path.join(ART, name + '.webp')).convert('RGBA')


def square(im, pad=0.06):
    """Trim to what is drawn, then centre it on a square transparent canvas."""
    box = im.getchannel('A').point(lambda a: 255 if a > 12 else 0).getbbox()
    im = im.crop(box)
    inner = round(SIZE * (1 - 2 * pad))
    im.thumbnail((inner, inner), Image.LANCZOS)
    out = Image.new('RGBA', (SIZE, SIZE), (0, 0, 0, 0))
    out.alpha_composite(im, ((SIZE - im.width) // 2, (SIZE - im.height) // 2))
    return out


def save(im, name):
    im.save(os.path.join(ART, f'icon-{name}.webp'), 'WEBP', quality=92)


def card(w=150):
    """The deck back as a small card with rounded corners and a thin dark edge."""
    back = Image.open(os.path.join(ART, 'back-deed.webp')).convert('RGBA')
    h = round(w * back.height / back.width)
    back = back.resize((w, h), Image.LANCZOS)
    mask = Image.new('L', (w, h), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, w - 1, h - 1), radius=round(w * 0.07), fill=255)
    back.putalpha(mask)
    edge = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(edge).rounded_rectangle((0, 0, w - 1, h - 1), radius=round(w * 0.07), outline=(30, 20, 10, 220), width=3)
    back.alpha_composite(edge)
    return back


def shadowed(layers, size=(420, 420)):
    """Lay card pictures (image, x, y, angle) on a canvas, each with a soft shadow."""
    canvas = Image.new('RGBA', size, (0, 0, 0, 0))
    for im, x, y, ang in layers:
        r = im.rotate(ang, expand=True, resample=Image.BICUBIC)
        sh = Image.new('RGBA', r.size, (0, 0, 0, 0)); sh.putalpha(r.getchannel('A').point(lambda a: a * 0.45))
        sh = sh.filter(ImageFilter.GaussianBlur(5))
        canvas.alpha_composite(sh, (x + 4, y + 6)); canvas.alpha_composite(r, (x, y))
    return canvas


def main():
    # Day and night: the tokens.
    save(square(load('time-day'), 0.03), 'day')
    save(square(load('time-night'), 0.03), 'night')
    c = card()
    # Deck and draw pile: a neat stack of backs. Draw a card: the top card lifted off the stack.
    stack = [(c, 130, 140 - i * 6, 0) for i in range(6)]
    save(square(shadowed(stack)), 'deck')
    save(square(shadowed(stack[:4])), 'drawpile')
    save(square(shadowed(stack[:3] + [(c, 175, 70, -14)])), 'draw')
    # Hand: three backs fanned out.
    save(square(shadowed([(c, 60, 130, 22), (c, 132, 96, 0), (c, 196, 130, -22)])), 'hand')
    # Discard pile: backs tossed untidily.
    save(square(shadowed([(c, 120, 130, 24), (c, 150, 120, -9), (c, 130, 105, 7)])), 'discardpile')
    # Move: the boot without the patch of ground it stood on.
    boot = np.asarray(load('icon-move')).copy()
    rgb = boot[..., :3].astype(int); h = boot.shape[0]
    rows = np.arange(h)[:, None] > h * 0.72
    ground = rows & (rgb[..., 0] > 150) & (rgb[..., 1] > 125) & (rgb[..., 2] > 80) & (rgb.max(-1) - rgb.min(-1) < 110)
    from scipy import ndimage
    ground = ndimage.binary_dilation(ground, iterations=2) & rows
    soft = ndimage.gaussian_filter(ground.astype(float), 1.2)
    boot[..., 3] = (boot[..., 3] * (1 - soft)).astype('uint8')
    save(square(Image.fromarray(boot)), 'move')
    # Units: the helmet centred.
    save(square(load('icon-unit')), 'unit')


if __name__ == '__main__':
    main()
