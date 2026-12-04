"""The metal pieces of the Midjourney card faces, drawn plainly: the cartouche that holds the colour gem
(art/midjourney/mat-cart-<metal>.webp) and the text box's frame with square riveted corners (the --frame-<metal>
nine-slice images in src/ui/style-storybook.css).

    python3 scripts/art/card_metal.py
"""
import io, os, re, urllib.parse
import cairosvg
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
METALS = {  # highlight, body, shadow
    'brass': ('#f2f4a8', '#a8b048', '#3c3c0e'),
    'copper': ('#f6c09a', '#b8693e', '#4a200c'),
    'gold': ('#fbe9a8', '#c99a3e', '#4e3208'),
    'silver': ('#ffffff', '#b4b4ac', '#42423f'),
    'night': ('#cfa8f2', '#5a2d8c', '#1c0a30'),  # the dark purple emblem for black mana on spells
}


def cartouche(hi, mid, lo):
    """A plain oval plate with a bevelled rim and a short pointed bar to each side."""
    return f"""<svg xmlns='http://www.w3.org/2000/svg' width='400' height='218' viewBox='0 0 400 218'>
<defs>
 <linearGradient id='v' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='{hi}'/><stop offset='.5' stop-color='{mid}'/><stop offset='1' stop-color='{lo}'/></linearGradient>
 <linearGradient id='w' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='{lo}'/><stop offset='.55' stop-color='{mid}'/><stop offset='1' stop-color='{hi}'/></linearGradient>
 <radialGradient id='p' cx='.42' cy='.35' r='.75'><stop offset='0' stop-color='{hi}'/><stop offset='.6' stop-color='{mid}'/><stop offset='1' stop-color='{lo}'/></radialGradient>
</defs>
<g stroke='{lo}' stroke-width='4' stroke-linejoin='round'>
 <path d='M14 109 L108 95 L108 123 Z' fill='url(#v)'/>
 <path d='M386 109 L292 95 L292 123 Z' fill='url(#v)'/>
</g>
<ellipse cx='200' cy='109' rx='104' ry='64' fill='url(#v)' stroke='{lo}' stroke-width='5'/>
<ellipse cx='200' cy='109' rx='88' ry='50' fill='url(#w)' stroke='{lo}' stroke-width='2.5'/>
<ellipse cx='200' cy='109' rx='80' ry='43' fill='url(#p)' stroke='{lo}' stroke-width='1.5' stroke-opacity='.6'/>
<path d='M118 92 A 102 62 0 0 1 282 92' fill='none' stroke='{hi}' stroke-width='2' stroke-opacity='.7' stroke-linecap='round'/>
</svg>"""


def frame(hi, mid, lo):
    """Nine-slice frame for the text box: straight bars, a small square plate with a rivet at each corner."""
    bar = 'M14 20 L14 100 M106 20 L106 100 M20 14 L100 14 M20 106 L100 106'
    corner = (f"<g id='c'><rect x='7' y='7' width='14' height='14' rx='1.5' fill='url(#m)' stroke='{lo}' stroke-width='1.6'/>"
              f"<rect x='9' y='9' width='10' height='10' rx='1' fill='none' stroke='{hi}' stroke-width='.6' opacity='.7'/>"
              f"<circle cx='14' cy='14' r='2.4' fill='{lo}'/><circle cx='13.4' cy='13.4' r='1.4' fill='{hi}'/></g>")
    return (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 120'><defs><linearGradient id='m' x1='0' y1='0' x2='1' y2='1'>"
            f"<stop offset='0' stop-color='{hi}'/><stop offset='.5' stop-color='{mid}'/><stop offset='1' stop-color='{lo}'/></linearGradient>{corner}</defs>"
            f"<g fill='none' stroke-linecap='round'><path d='{bar}' stroke='{lo}' stroke-width='4.2'/><path d='{bar}' stroke='{mid}' stroke-width='2.6'/>"
            f"<path d='{bar}' stroke='{hi}' stroke-width='.7' opacity='.7'/></g>"
            "<use href='#c'/><use href='#c' transform='translate(92 0)'/><use href='#c' transform='translate(0 92)'/><use href='#c' transform='translate(92 92)'/></svg>")


def main():
    for name, (hi, mid, lo) in METALS.items():
        png = cairosvg.svg2png(bytestring=cartouche(hi, mid, lo).encode())
        Image.open(io.BytesIO(png)).save(os.path.join(ROOT, 'art', 'midjourney', f'mat-cart-{name}.webp'), 'WEBP', quality=92)
    css_path = os.path.join(ROOT, 'src', 'ui', 'style-storybook.css')
    css = open(css_path).read()
    for name, colours in METALS.items():
        if name == 'night': continue  # no text-box frame in night metal
        url = 'data:image/svg+xml,' + urllib.parse.quote(frame(*colours), safe="=:/' ,.()-")
        css, n = re.subn(rf'(--frame-{name}: url\(")[^"]*("\))', lambda m: m.group(1) + url + m.group(2), css)
        assert n == 1, name
    open(css_path, 'w').write(css)


main()
