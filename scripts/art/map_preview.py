#!/usr/bin/env python3
"""
A test of how the painted map should be put together, before the game itself is changed.

It draws one small patch of map twice, as a web page: on the left the way the game lays out your own pictures
today (every space cut separately from its terrain picture; a site picture covering its whole space), and on
the right the way proposed:

  1. each terrain is one ground texture that repeats without a seam and runs on across neighbouring spaces;
  2. each terrain is one layer with a soft, slightly wandering edge, laid in a fixed order (water lowest,
     mountains on top), so different terrains melt into each other;
  3. sites and terrain features are cut-outs standing on that ground, each with a shadow.

Usage:  python3 scripts/art/map_preview.py [folder of your pictures] [out.html]

From the folder it takes terrain-NAME.* (ground textures), site-NAME.* and prop-NAME.* (painted on a plain
white backdrop; cutout.py removes it). Whatever is missing is a stand-in: ground made by this script, and the
Midjourney set's cut-outs already in the game. The page is drawn with the same SVG the game uses, so what works here
will work there.
"""
import base64, glob, io, json, os, re, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
sys.path.insert(0, HERE)
from cutout import cutout

# ------------------------------------------------------------------ ground

def seam(im):
    """How badly a picture's opposite edges disagree, against how neighbouring rows and columns inside it do. About 1 is seamless."""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    wrap = (np.abs(a[0] - a[-1]).mean() + np.abs(a[:, 0] - a[:, -1]).mean()) / 2
    inside = (np.abs(np.diff(a, axis=0)).mean() + np.abs(np.diff(a, axis=1)).mean()) / 2
    return round(float(wrap / max(inside, 1e-6)), 1)


def tileable(im):
    """Make any texture repeat without a seam: towards each pair of edges it turns into itself shifted by half, which has no edge there.
    Done one direction at a time, so the shifted copy's own seam (down its middle) always falls where it has no weight."""
    a = np.asarray(im.convert('RGB')).astype(np.float32)
    for axis in (1, 0):
        n = a.shape[axis]
        far = np.abs(np.arange(n) / (n - 1) - 0.5) * 2                                   # 0 in the middle, 1 at the edge
        t = ((far - 0.45) / 0.5).clip(0, 1); t = t * t * (3 - 2 * t)
        t = t[None, :, None] if axis == 1 else t[:, None, None]
        a = a * (1 - t) + np.roll(a, n // 2, axis=axis) * t
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))


def stand_in(low, mid, high, seed, rough=1.0, size=256):
    """A made-up painted ground in three colours that repeats without a seam. A stand-in for a real picture."""
    rng = np.random.default_rng(seed)
    f = np.hypot(*np.meshgrid(np.fft.fftfreq(size), np.fft.fftfreq(size))); f[0, 0] = 1
    def cloud(beta):
        n = np.fft.ifft2(np.fft.fft2(rng.normal(size=(size, size))) / f ** beta).real
        return (n - n.min()) / (n.max() - n.min())
    v = (0.62 * cloud(1.9) + 0.38 * cloud(1.1 * rough)); v = (v - v.min()) / (v.max() - v.min())
    v = np.round(v * 9) / 9 * 0.7 + v * 0.3                                              # dabs of the brush
    low, mid, high = (np.array(c, np.float32) for c in (low, mid, high))
    v = v[..., None]
    col = np.where(v < 0.5, low + (mid - low) * v * 2, mid + (high - mid) * (v - 0.5) * 2)
    return Image.fromarray((col + rng.normal(0, 3, col.shape)).clip(0, 255).astype(np.uint8))

# Lowest first: each terrain's soft edge falls on those before it.
ORDER = ['lake', 'swamp', 'plains', 'desert', 'wasteland', 'hills', 'forest', 'mountain']
STAND_INS = {
    'lake': ((38, 92, 140), (64, 128, 178), (120, 178, 214), 1), 'swamp': ((52, 70, 52), (84, 104, 72), (112, 132, 92), 2),
    'plains': ((96, 138, 62), (128, 170, 82), (170, 198, 110), 3), 'desert': ((196, 166, 104), (222, 196, 132), (240, 222, 164), 4),
    'wasteland': ((98, 78, 60), (132, 106, 80), (160, 134, 104), 5), 'hills': ((132, 136, 78), (160, 158, 96), (192, 184, 124), 6),
    'forest': ((48, 86, 48), (66, 108, 58), (92, 132, 72), 7), 'mountain': ((112, 112, 118), (144, 144, 150), (206, 208, 214), 8),
}
LETTER = {'P': 'plains', 'F': 'forest', 'D': 'desert', 'L': 'lake', 'H': 'hills', 'M': 'mountain', 'S': 'swamp', 'W': 'wasteland'}
PATCH = ['PPFFHM', 'PLLFHH', 'DPLSWM', 'DDPSWW']                                         # rows of the test patch
SITES = {(1, 0): 'village', (0, 3): 'village', (4, 1): 'monastery', (4, 3): 'mageTower', (2, 3): 'tomb'}

# ------------------------------------------------------------------ pictures

def uri(im, fmt='WEBP', **kw):
    buf = io.BytesIO(); im.save(buf, fmt, **kw)
    return f'data:image/{fmt.lower()};base64,' + base64.b64encode(buf.getvalue()).decode()


def own(folder, name):
    for ext in ('png', 'jpg', 'jpeg', 'webp'):
        hits = sorted(glob.glob(os.path.join(folder, f'{name}*.{ext}'))) if folder else []
        if hits: return Image.open(hits[0])
    return None


def in_game():
    """The cut-outs already in the game, from the Midjourney set: name -> (data, width, height), and its sites."""
    text = open(os.path.join(ROOT, 'src', 'ui', 'artdata.ts')).read()
    art = {k: (d, float(w), float(h)) for k, d, w, h in re.findall(r'^  "(t-[^"]+)": \["([^"]+)", ([0-9.]+), ([0-9.]+)\]', text, re.M)}
    sites = json.loads(re.search(r'"midjourney": \{.*?sites: (\{.*?\}),', text, re.S).group(1))
    return art, sites

# ------------------------------------------------------------------ the page

R = 36                                                                                   # a space is 72 across and 72 tall, columns 54 apart
centre = lambda c, r: (54 * c, 72 * r + (36 if c % 2 else 0))
hexagon = lambda x, y, k=1.0: ' '.join(f'{x + dx * k:.1f},{y + dy * k:.1f}' for dx, dy in ((R, 0), (R / 2, R), (-R / 2, R), (-R, 0), (-R / 2, -R), (R / 2, -R)))


def build(folder):
    art, wes_sites = in_game()
    notes, ground = [], {}
    for t in ORDER:
        mine = own(folder, f'terrain-{t}')
        if mine is None: ground[t] = stand_in(*STAND_INS[t][:3], seed=STAND_INS[t][3]); continue
        im = mine.convert('RGB'); im.thumbnail((512, 512), Image.LANCZOS)
        s = seam(im)
        if s > 2.5: im = tileable(im); notes.append(f'terrain-{t}: edges did not meet (seam {s}); made to repeat here (now {seam(im)})')
        else: notes.append(f'terrain-{t}: repeats cleanly (seam {s})')
        ground[t] = im
    spaces = [(c, r, LETTER[ch]) for r, row in enumerate(PATCH) for c, ch in enumerate(row)]
    w, h = 54 * (len(PATCH[0]) - 1) + 72 + 24, 72 * len(PATCH) + 36 + 24
    box = f'viewBox="{-R - 12} {-R - 12} {w} {h}" width="{w * 2}" height="{h * 2}"'
    defs = ''.join(f'<pattern id="g-{t}" patternUnits="userSpaceOnUse" width="180" height="180"><image href="{uri(ground[t], quality=86)}" width="180" height="180" preserveAspectRatio="none"/></pattern>' for t in ORDER)

    def standing(key_or_im, x, y):
        """A cut-out on a space, with its shadow. Pictures already in the game keep their own size; yours are fitted to the space."""
        if isinstance(key_or_im, str):
            d, pw, ph = art[key_or_im]; top = y - 60 if (pw, ph) == (72, 96) else y - ph / 2
            return f'<ellipse cx="{x}" cy="{y + 20}" rx="24" ry="7" fill="#000" opacity=".3" filter="url(#shade)"/><image href="{d}" x="{x - pw / 2}" y="{top}" width="{pw}" height="{ph}"/>'
        im = key_or_im; pw = 66; ph = pw * im.height / im.width
        return f'<image href="{uri(im, "PNG")}" x="{x - pw / 2}" y="{y + 26 - ph:.1f}" width="{pw}" height="{ph:.1f}"/>'       # its own shadow came through the cut-out

    site_pic = {}
    for name in set(SITES.values()):
        mine = own(folder, f'site-{name}')
        if mine is None: site_pic[name] = wes_sites[name]; continue
        cut = cutout(mine); site_pic[name] = cut
        notes.append(f"site-{name}: backdrop unevenness {cut.info['backdrop_spread']}, object fills {cut.info['kept']:.0%} of the picture" + ('' if cut.info['guarded'] else ' (no neural guard)'))
    woods = [k for k in ('t-forest-pine', 't-forest-mixed-summer', 't-forest-pine2', 't-forest-deciduous-summer') if k in art]
    own_woods = [cutout(Image.open(p)) for p in sorted(glob.glob(os.path.join(folder, 'prop-forest*')))] if folder else []

    # Left: today. Every space is the same crop of its terrain picture with a hard edge, and a site picture brings its own ground.
    today = ''
    for c, r, t in spaces:
        x, y = centre(c, r)
        today += f'<clipPath id="c{c}-{r}"><polygon points="{hexagon(x, y)}"/></clipPath><image href="{uri(ground[t], quality=86)}" x="{x - R}" y="{y - R}" width="72" height="72" clip-path="url(#c{c}-{r})" preserveAspectRatio="xMidYMid slice"/>'
    for (c, r), name in SITES.items():
        x, y = centre(c, r); pic = site_pic[name]
        today += f'<g clip-path="url(#c{c}-{r})"><rect x="{x - R}" y="{y - R}" width="72" height="72" fill="url(#g-plains)"/>{standing(pic, x, y)}</g>'

    # Right: proposed.
    area = f'x="{-R - 12}" y="{-R - 12}" width="{w}" height="{h}"'
    masks = ''.join(f'<mask id="m-{t}" maskUnits="userSpaceOnUse" {area}><g filter="url(#edge)" fill="#fff" stroke="#fff" stroke-width="10" stroke-linejoin="round">'
                    + ''.join(f'<polygon points="{hexagon(*centre(c, r))}"/>' for c, r, tt in spaces if tt == t) + '</g></mask>' for t in ORDER)
    new = ''.join(f'<rect {area} fill="url(#g-{t})" mask="url(#m-{t})"/>' for t in ORDER if any(tt == t for _, _, tt in spaces))
    new += '<g fill="none" stroke="#000" stroke-opacity=".16" stroke-width=".8">' + ''.join(f'<polygon points="{hexagon(*centre(c, r))}"/>' for c, r, _ in spaces) + '</g>'
    things = []
    for i, (c, r, t) in enumerate(spaces):
        x, y = centre(c, r)
        if (c, r) in SITES: things.append((y, standing(site_pic[SITES[(c, r)]], x, y)))
        elif t == 'forest': things.append((y, standing(own_woods[i % len(own_woods)], x, y) if own_woods else standing(woods[i % len(woods)], x, y)))
    new += ''.join(s for _, s in sorted(things, key=lambda p: p[0]))

    filters = ('<filter id="edge" filterUnits="userSpaceOnUse" ' + area + '><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="4" result="n"/>'
               '<feDisplacementMap in="SourceGraphic" in2="n" scale="14" xChannelSelector="R" yChannelSelector="G"/><feGaussianBlur stdDeviation="3.2"/></filter>'
               '<filter id="shade" x="-50%" y="-100%" width="200%" height="300%"><feGaussianBlur stdDeviation="2.4"/></filter>')
    real = sorted(n.split(':')[0] for n in notes)
    used = f'Your pictures: {", ".join(real)}. Everything else is a stand-in.' if real else 'All stand-ins: the ground is made by the script, and the buildings and trees are the Midjourney cut-outs already in the game.'
    svg = lambda inner: f'<svg {box} xmlns="http://www.w3.org/2000/svg"><defs>{defs}{filters}{masks}</defs><rect {area} fill="#211c16"/>{inner}</svg>'
    page = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Map test</title><style>
body{{margin:0;padding:24px;background:#15120e;color:#e9e2d2;font:15px/1.45 system-ui,sans-serif}} h1{{font-size:20px;margin:0 0 4px}} p{{margin:0 0 16px;color:#b9b09c;max-width:980px}}
.pair{{display:flex;gap:24px;flex-wrap:wrap}} figure{{margin:0}} figcaption{{margin-top:8px;max-width:{w * 2}px}} figcaption b{{color:#fff}} svg{{display:block;border-radius:6px;max-width:100%;height:auto}}
</style></head><body><h1>Map test: one patch of map, drawn two ways</h1><p>{used}</p><div class="pair">
<figure>{svg(today)}<figcaption><b>Today.</b> Each space is cut on its own from the terrain picture, so the same crop repeats and every border is a hard line. A site picture covers its whole space and brings its own ground, grass even in the desert.</figcaption></figure>
<figure>{svg(new)}<figcaption><b>Proposed.</b> One ground per terrain running on across spaces, soft borders in a fixed order, and sites and trees as cut-outs standing on whatever ground is there.</figcaption></figure>
</div></body></html>'''
    return page, notes


if __name__ == '__main__':
    folder = sys.argv[1] if len(sys.argv) > 1 and os.path.isdir(sys.argv[1]) else None
    out = next((a for a in sys.argv[1:] if a.endswith('.html')), 'map-test.html')
    page, notes = build(folder)
    open(out, 'w').write(page)
    print(out, 'written,', round(len(page) / 1e6, 2), 'MB')
    for n in notes: print(' ', n)
