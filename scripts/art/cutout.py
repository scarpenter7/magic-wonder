#!/usr/bin/env python3
"""
Cuts a painted object out of the plain backdrop it was painted on, so it can stand on the map's ground.

Image generators do not make see-through pictures, so sites and terrain features are asked for on a plain
white backdrop and the backdrop is removed here. Only what is joined to the picture's edge and close to the
backdrop's colour is removed; a soft shadow under the object survives as a see-through shadow rather than a
grey patch. With `rembg` installed (pip install rembg onnxruntime) a neural model also marks the object, which
keeps white walls or snow at its edge from being taken for backdrop.

Usage:  python3 scripts/art/cutout.py picture.png [out.png]     (also importable: cutout(image) -> RGBA image)
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage


def subject(im):
    """Where a neural model sees the object (0-1), or None if `rembg` is not installed. It guards the object's light parts."""
    try:
        from rembg import remove, new_session
    except ImportError:
        return None
    global _session
    try: _session
    except NameError: _session = new_session('isnet-general-use')
    return np.asarray(remove(im.convert('RGB'), session=_session, only_mask=True)).astype(np.float32) / 255


def cutout(im, reach=96, grain=14, guard=True, trim=True):
    """
    `reach`: how far from the backdrop's colour (0-255) a pixel may be and still count as backdrop or shadow.
    `grain`: how much unevenness in the backdrop (vignette, paper grain) to ignore.
    `guard`: also ask the neural model where the object is, so that white walls or snow at its edge are kept.
    """
    rgb = np.asarray(im.convert('RGB')).astype(np.float32)
    edge = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    back = np.percentile(edge, 75, axis=0)                           # the backdrop's colour
    spread = float(np.abs(edge - back).max(axis=1).mean())           # how plain the backdrop really is

    # The backdrop is everything near its colour that is joined to the picture's edge.
    labels, _ = ndimage.label(np.abs(rgb - back).max(axis=2) < reach)
    touching = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    outside = np.isin(labels, touching[touching > 0])

    # Inside it, a pixel is as solid as it is darker than the backdrop: plain backdrop vanishes, and a grey shadow
    # under the object stays as a thin dark veil that will fall on whatever ground the object is set on.
    darker = (back - rgb).max(axis=2)
    veil = ((darker - grain) / (back.min() - grain)).clip(0, 1)
    alpha = np.where(outside, veil, 1.0)
    seen = subject(im) if guard else None
    if seen is not None:
        alpha = np.where(ndimage.binary_erosion(seen > 0.5, iterations=2), 1.0, alpha)
    # Backdrop shut in by the object (between branches, through an arch) is not joined to the edge. Such a patch is
    # cleared when the neural model calls it backdrop or, without the model, when it is perfectly flat; snow and
    # white stone, which are part of the object, are shaded and are kept.
    away = np.abs(rgb - back).max(axis=2)
    pockets, count = ndimage.label((away < grain + 6) & ~outside)
    if count:
        ids = np.arange(1, count + 1)
        area = ndimage.sum(np.ones_like(away), pockets, ids)
        empty = (ndimage.mean(seen, pockets, ids) < 0.5) if seen is not None else (ndimage.standard_deviation(away, pockets, ids) < 2.5)
        clear = np.isin(pockets, ids[(area >= 30) & empty])
        clear = ndimage.binary_dilation(clear, iterations=2) & (away < reach) & (alpha >= 1 if seen is None else True)
        alpha = np.where(clear, np.minimum(alpha, veil), alpha)
    thin = (alpha > 0) & (alpha < 1)
    colour = np.where(thin[..., None], back + (rgb - back) / alpha.clip(0.02, None)[..., None], rgb).clip(0, 255)

    out = Image.fromarray(np.dstack([colour, alpha * 255]).astype(np.uint8), 'RGBA')
    if trim:
        box = out.getchannel('A').point(lambda v: 255 if v > 40 else 0).getbbox()
        if box: out = out.crop(box)
    out.info.update(backdrop=tuple(int(v) for v in back), backdrop_spread=round(spread, 1), kept=round(float((alpha > 0.5).mean()), 3), guarded=seen is not None)
    return out


if __name__ == '__main__':
    src = sys.argv[1]
    res = cutout(Image.open(src))
    dst = sys.argv[2] if len(sys.argv) > 2 else src.rsplit('.', 1)[0] + '-cutout.png'
    res.save(dst)
    print(f"{dst}: backdrop {res.info['backdrop']}, unevenness {res.info['backdrop_spread']}, object fills {res.info['kept']:.0%} of the picture"
          + ('' if res.info['guarded'] else ' (rembg not installed: light edges are not guarded)'))
    if res.info['backdrop_spread'] > 18: print('  The backdrop is not plain; expect ragged edges. Ask again for a plain white backdrop.')
