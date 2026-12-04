"""The colour washes behind the strong effect on Midjourney card faces: soft, low-contrast watercolour mottles with
no pattern, one per card colour (art/midjourney/mat-wash-<colour>.webp). Tileable, from filtered noise.

    python3 scripts/art/card_washes.py
"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
N = 512
WASHES = {  # light, dark, seed, contrast
    'green': ((214, 226, 186), (150, 176, 112), 1, 0.18),
    'red': ((240, 206, 178), (196, 118, 82), 21, 0.18),
    'blue': ((214, 228, 240), (138, 168, 204), 31, 0.18),
    'white': ((244, 243, 238), (182, 188, 196), 5, 0.26),
    'black': ((226, 212, 240), (150, 112, 196), 51, 0.2),  # black mana, a spell's strong half: soft violet
    'epic': ((252, 238, 196), (214, 160, 64), 61, 0.24),  # an artifact's strong half: warm gold
}


def fbm(beta, seed):
    w = np.random.default_rng(seed).standard_normal((N, N))
    ky, kx = np.fft.fftfreq(N)[:, None], np.fft.fftfreq(N)[None, :]
    k = np.sqrt(kx ** 2 + ky ** 2); k[0, 0] = 1
    a = np.real(np.fft.ifft2(np.fft.fft2(w) / k ** (beta / 2)))
    return (a - a.mean()) / a.std()


def wash(light, dark, seed, contrast):
    t = np.clip(0.5 + contrast * (fbm(2.7, seed) * 0.75 + fbm(1.7, seed + 1) * 0.25) + fbm(1.0, seed + 2) * 0.04, 0, 1)
    t = t * t * (3 - 2 * t)
    rgb = np.array(light, float) * (1 - t[..., None]) + np.array(dark, float) * t[..., None]
    pool = np.clip(fbm(3.2, seed + 3), 0.8, 3) - 0.8  # a little pigment pooling
    return Image.fromarray(np.clip(rgb * (1 - 0.05 * pool[..., None]), 0, 255).astype('uint8'))


for name, spec in WASHES.items():
    wash(*spec).save(os.path.join(ROOT, 'art', 'midjourney', f'mat-wash-{name}.webp'), 'WEBP', quality=90)
