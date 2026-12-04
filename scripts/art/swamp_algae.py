"""A few sickly green splotches of algae on the swamp ground (Sam, 2026-12-03). Run once on the swamp pictures:

    python3 scripts/art/swamp_algae.py art/midjourney/terrain-swamp-1.webp art/midjourney/terrain-swamp-2.webp

The splotches come from filtered noise that wraps around, so the ground still repeats without a seam.
"""
import sys
import numpy as np
from PIL import Image


def fbm(n, beta, seed):
    w = np.random.default_rng(seed).standard_normal((n, n))
    ky, kx = np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None, :]
    k = np.sqrt(kx ** 2 + ky ** 2); k[0, 0] = 1
    a = np.real(np.fft.ifft2(np.fft.fft2(w) / k ** (beta / 2)))
    return (a - a.mean()) / a.std()


def algae(im, seed):
    a = np.asarray(im.convert('RGB'), float) / 255; n = a.shape[0]
    blob = fbm(n, 4.2, seed) + fbm(n, 2.0, seed + 7) * 0.25
    m = np.clip((blob - 1.25) / 0.5, 0, 1); m = m * m * (3 - 2 * m)
    core = np.clip((blob - 1.6) / 0.6, 0, 1)  # murkier water in the middle of a splotch
    lum = a.mean(-1, keepdims=True)
    green = np.clip(lum * np.array([0.95, 1.22, 0.42]) + np.array([0.09, 0.11, 0.0]), 0, 1) * (1 - 0.25 * core[..., None])
    out = a * (1 - 0.78 * m[..., None]) + green * (0.78 * m[..., None])
    return Image.fromarray((out * 255).astype('uint8'))


for i, path in enumerate(sys.argv[1:]):
    algae(Image.open(path), 40 + i).save(path, 'WEBP', quality=90)
