"""Screenshots of one build of the game for the illustration catalogue: the hand, a cut card's whole text, the opening map,
an enemy's help and a test map with every terrain.

    python3 shots.py <page.html> <out-prefix>

Writes <out-prefix>-hand.png, -cardtext.png, -map.png, -enemy.png and -terrain.png (the second and fourth only where
the build has them). Needs Playwright with Chromium (or Google Chrome).
"""
import asyncio, os, shutil, sys
from playwright.async_api import async_playwright
from PIL import Image

SEED = "Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })()"
EVERY_TERRAIN = """() => { const k = JSON.parse(localStorage.getItem('mw-save')); const T = ['forest','hills','mountain','swamp','wasteland','desert','plains','lake'];
  let i = 0; for (const h of Object.values(k.state.hexes)) { if (h.site === 'portal') continue; h.terrain = T[i++ % T.length]; delete h.site; delete h.enemy; delete h.garrison; delete h.ruin; }
  localStorage.setItem('mw-save', JSON.stringify(k)); }"""
LONG_CARD = """() => { const k = JSON.parse(localStorage.getItem('mw-save')); const p = k.state.players.find((x) => x.hand && x.hand.length);
  if (p) p.hand[0] = 'mind-read'; localStorage.setItem('mw-save', JSON.stringify(k)); }"""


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
        # The starting hand, as it sits at the bottom of the screen.
        page = await start(b, path)
        await page.mouse.move(5, 5); await page.wait_for_timeout(600)
        await (await page.query_selector('.hand')).screenshot(path=out + '-hand.png')
        # The opening map.
        await page.mouse.move(5, 5); await page.wait_for_timeout(1500)
        await page.screenshot(path=out + '-map.png')
        # An enemy's help, from the first face-up enemy on the map (G81), once the Your turn band and any tip are gone.
        await page.evaluate("document.getElementById('yourturn')?.remove()")
        await page.mouse.move(5, 5); await page.wait_for_timeout(900)
        for el in await page.query_selector_all('[data-tokhex]'):
            bb = await el.bounding_box()
            if not bb: continue
            await page.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); await page.wait_for_timeout(500)
            if await page.query_selector('#tip .traitrow'):
                await (await page.query_selector('#tip')).screenshot(path=out + '-enemy.png')
                break
        # A card whose text is cut short, pointed at: its whole text over it (G80). The starting cards fit, so one long
        # Spell is dealt into the hand for the picture.
        await page.evaluate(LONG_CARD)
        await page.reload(); await page.wait_for_timeout(1500)
        c = await page.query_selector('#continue')
        if c: await c.click(); await page.wait_for_timeout(2500)
        r = await page.query_selector('#ready')
        if r: await r.click(); await page.wait_for_timeout(1200)
        cut = await page.query_selector('.hand .card.textcut')
        if cut:
            hand = await (await page.query_selector('.tray')).bounding_box()
            bb = await cut.bounding_box()
            await page.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] - 12); await page.wait_for_timeout(900)
            await page.screenshot(path=out + '-cardtext.png', clip={'x': hand['x'], 'y': max(0, hand['y'] - 220), 'width': min(hand['width'], 900), 'height': hand['height'] + 220})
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
