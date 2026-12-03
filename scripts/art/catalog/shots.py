"""Screenshots of one build of the game for the illustration catalogue: cards, the opening map and a test map with every terrain.

    python3 shots.py <page.html> <out-prefix>

Writes <out-prefix>-cards.png, -map.png and -terrain.png. Needs Playwright with Chromium (or Google Chrome).
"""
import asyncio, os, shutil, sys
from playwright.async_api import async_playwright
from PIL import Image

SEED = "Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })()"
EVERY_TERRAIN = """() => { const k = JSON.parse(localStorage.getItem('mw-save')); const T = ['forest','hills','mountain','swamp','wasteland','desert','plains','lake'];
  let i = 0; for (const h of Object.values(k.state.hexes)) { if (h.site === 'portal') continue; h.terrain = T[i++ % T.length]; delete h.site; delete h.enemy; delete h.garrison; delete h.ruin; }
  localStorage.setItem('mw-save', JSON.stringify(k)); }"""


async def start(b, path):
    page = await b.new_page(viewport={'width': 1500, 'height': 950}, device_scale_factor=2)
    await page.goto('file://' + os.path.abspath(path))
    await page.evaluate("localStorage.clear(); localStorage.setItem('mw-visuals','midjourney'); localStorage.setItem('mw-anim','off')")
    await page.reload(); await page.wait_for_timeout(1500)
    await page.evaluate(SEED)
    await page.click('#start'); await page.wait_for_timeout(2500)
    t = await page.query_selector('.tacticpick')
    if t: await t.click(); await page.wait_for_timeout(2000)
    return page


async def main(path, out):
    async with async_playwright() as p:
        chrome = shutil.which('google-chrome')
        b = await p.chromium.launch(executable_path=chrome, args=['--no-sandbox']) if chrome else await p.chromium.launch(args=['--no-sandbox'])
        # Cards: the hand, then three cards of the offer, hovered.
        page = await start(b, path)
        await page.mouse.move(5, 5)
        shots = [await (await page.query_selector('.hand')).screenshot()]
        minis = await page.query_selector_all('.sidescroll .face.mini')
        for idx in [1, 4, 7]:
            if idx >= len(minis): break
            await minis[idx].scroll_into_view_if_needed(); await minis[idx].hover(); await page.wait_for_timeout(600)
            el = await page.query_selector('.face.big')
            if el: shots.append(await el.screenshot())
        import io
        ims = [Image.open(io.BytesIO(s)) for s in shots]
        hand, bigs = ims[0], ims[1:]
        W = max(hand.width, sum(i.width + 20 for i in bigs)); H = hand.height + (max(i.height for i in bigs) + 30 if bigs else 0)
        o = Image.new('RGB', (W, H), (24, 18, 12)); o.paste(hand, (0, 0)); x = 0
        for i in bigs: o.paste(i, (x, hand.height + 20)); x += i.width + 20
        o.save(out + '-cards.png')
        # The opening map.
        await page.mouse.move(5, 5); await page.wait_for_timeout(1500)
        await page.screenshot(path=out + '-map.png')
        await page.close()
        # A test map with every terrain.
        page = await start(b, path)
        await page.evaluate(EVERY_TERRAIN)
        await page.reload(); await page.wait_for_timeout(1500)
        c = await page.query_selector('#continue')
        if c: await c.click(); await page.wait_for_timeout(2500)
        box = await (await page.query_selector('.mapwrap')).bounding_box()
        await page.mouse.move(5, 5); await page.wait_for_timeout(2500)
        await page.screenshot(path=out + '-terrain.png', clip=box)
        await b.close()


asyncio.run(main(sys.argv[1], sys.argv[2]))
