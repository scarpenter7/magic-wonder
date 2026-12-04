"""Re-encode every AVIF picture in src/ui/artdata.ts as WebP, in place.

The artifact host reviews a page before it can be shared with people outside the organization, and accepts only
JPEG, PNG, GIF and WebP pictures. AVIF fails that review, so the build now makes WebP (see avif() in build_art.py);
this script converts an artdata.ts built before that change without needing the source pictures.

Usage: python3 scripts/art/to_webp.py [quality]
"""
import base64
import io
import re
import sys

from PIL import Image

PATH = 'src/ui/artdata.ts'
QUALITY = int(sys.argv[1]) if len(sys.argv) > 1 else 80


def webp(match: re.Match) -> str:
    im = Image.open(io.BytesIO(base64.b64decode(match.group(1))))
    im.load()
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=QUALITY, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


text = open(PATH, encoding='utf-8').read()
text, n = re.subn(r'data:image/avif;base64,([A-Za-z0-9+/=]+)', webp, text)
tmp = PATH + '.tmp'
open(tmp, 'w', encoding='utf-8').write(text)
import os
os.replace(tmp, PATH)
print(f'{n} pictures re-encoded as WebP (quality {QUALITY})')
