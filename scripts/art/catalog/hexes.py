"""One map space of each terrain, close up, as a build of the game draws it on the board.

    python3 hexes.py <page.html> <out-dir>

Turns every space of a fresh game's map into the eight terrains in turn (so each space has mixed neighbours, as in
play), then for each terrain zooms in on a space near the middle and saves <out-dir>/<terrain>.png. Writes <out-dir>/hexes.json.
"""
import asyncio, json, os, shutil, sys
from playwright.async_api import async_playwright

SEED = "Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })()"
TERRAINS = ['forest', 'hills', 'mountain', 'swamp', 'wasteland', 'desert', 'plains', 'lake']
SET = """([T, night]) => { const k = JSON.parse(localStorage.getItem('mw-save')); const out = {};
  let i = 0; for (const [key, h] of Object.entries(k.state.hexes)) { if (h.site === 'portal') continue; h.terrain = T[i++ % T.length];
    delete h.site; delete h.enemy; delete h.garrison; delete h.ruin; out[key] = h.terrain; }
  k.state.time = night ? 'night' : 'day'; localStorage.setItem('mw-save', JSON.stringify(k)); return out; }"""


async def main(path, outdir):
    os.makedirs(outdir, exist_ok=True)
    done = {}
    async with async_playwright() as p:
        chrome = shutil.which('google-chrome')
        b = await p.chromium.launch(executable_path=chrome, args=['--no-sandbox']) if chrome else await p.chromium.launch(args=['--no-sandbox'])
        page = await b.new_page(viewport={'width': 1400, 'height': 950}, device_scale_factor=2)
        await page.goto('file://' + os.path.abspath(path))
        await page.evaluate("localStorage.clear(); localStorage.setItem('mw-visuals','midjourney'); localStorage.setItem('mw-anim','off')")
        await page.reload(); await page.wait_for_timeout(1500)
        await page.evaluate(SEED)
        await page.click('#start'); await page.wait_for_timeout(2500)
        t = await page.query_selector('.tacticpick')
        if t: await t.click(); await page.wait_for_timeout(2000)
        for night in (False,):
            terr = await page.evaluate(SET, [TERRAINS, night])
            for want in TERRAINS:
                await page.reload(); await page.wait_for_timeout(1300)
                c = await page.query_selector('#continue')
                if c: await c.click(); await page.wait_for_timeout(2200)
                await page.add_style_tag(content='#map [data-key^="hero-"], .mapctl, .tiplayer, .inspect, .coach { display: none !important; } polygon.hex.sel, polygon.hex.go { stroke: none !important; fill: transparent !important; filter: none !important; }')
                # A space of this terrain with every neighbour on the map, as far from the heroes' portal as possible.
                key = await page.evaluate("""([terr, want]) => {
                    const at = (k) => k.split(',').map(Number); const has = (q, r) => terr[`${q},${r}`] !== undefined;
                    const keys = Object.keys(terr); if (!keys[0].includes(',')) return keys.find((k) => terr[k] === want) || null;
                    let best = null, bd = -1;
                    for (const k of keys) { if (terr[k] !== want) continue; const [q, r] = at(k);
                      const n = [[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1]].filter(([a, b]) => has(q + a, r + b)).length;
                      const d = n * 100 + Math.hypot(q, r); if (d > bd) { bd = d; best = k; } }
                    return best; }""", [terr, want])
                if not key: continue
                sel = f'polygon.hex[data-hex="{key}"]'
                wrap = await (await page.query_selector('.mapwrap')).bounding_box()
                cx, cy = wrap['x'] + wrap['width'] / 2, wrap['y'] + wrap['height'] / 2
                for _ in range(2):  # Drag the space to the middle, then zoom in on it.
                    r = await (await page.query_selector(sel)).bounding_box()
                    await page.mouse.move(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); await page.mouse.down()
                    await page.mouse.move(cx, cy, steps=8); await page.mouse.up(); await page.wait_for_timeout(400)
                for _ in range(7): await page.mouse.wheel(0, -200); await page.wait_for_timeout(90)
                await page.wait_for_timeout(400)
                r = await (await page.query_selector(sel)).bounding_box()
                await page.mouse.move(r['x'] + r['width'] / 2, r['y'] + r['height'] / 2); await page.mouse.down()
                await page.mouse.move(cx, cy + r['height'] * 0.15, steps=8); await page.mouse.up()
                await page.mouse.move(wrap['x'] + 3, wrap['y'] + wrap['height'] - 3); await page.wait_for_timeout(1800)
                r = await (await page.query_selector(sel)).bounding_box()
                m = 0.5
                x0 = max(wrap['x'], r['x'] - r['width'] * m); y0 = max(wrap['y'], r['y'] - r['height'] * (m + 0.3))
                x1 = min(wrap['x'] + wrap['width'], r['x'] + r['width'] * (1 + m)); y1 = min(wrap['y'] + wrap['height'], r['y'] + r['height'] * (1 + m))
                fn = f"{want}{'-night' if night else ''}.png"
                await page.screenshot(path=os.path.join(outdir, fn), clip={'x': x0, 'y': y0, 'width': x1 - x0, 'height': y1 - y0})
                done[fn[:-4]] = fn
        await b.close()
    json.dump(done, open(os.path.join(outdir, 'hexes.json'), 'w'), indent=1)
    print(len(done), 'spaces')


asyncio.run(main(sys.argv[1], sys.argv[2]))
