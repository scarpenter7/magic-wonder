"""Full card faces, one per kind and colour, from one build of the game, for the illustration catalogue.

    python3 templates.py <page.html> <out-dir> '<json: {"cards": [ids], "units": [ids]}>'

Puts the cards into the Advanced Action offer and the Units into the Unit offer of a fresh game, hovers each one
and saves its enlarged face as <out-dir>/<id>.png. Writes <out-dir>/templates.json mapping id to file.
"""
import asyncio, json, os, shutil, sys
from playwright.async_api import async_playwright

SEED = "Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })()"


async def main(path, outdir, want):
    os.makedirs(outdir, exist_ok=True)
    got = {}
    async with async_playwright() as p:
        chrome = shutil.which('google-chrome')
        b = await p.chromium.launch(executable_path=chrome, args=['--no-sandbox']) if chrome else await p.chromium.launch(args=['--no-sandbox'])
        page = await b.new_page(viewport={'width': 1500, 'height': 1000}, device_scale_factor=2)
        await page.goto('file://' + os.path.abspath(path))
        await page.evaluate("localStorage.clear(); localStorage.setItem('mw-visuals','midjourney'); localStorage.setItem('mw-anim','off')")
        await page.reload(); await page.wait_for_timeout(1500)
        await page.evaluate(SEED)
        await page.click('#start'); await page.wait_for_timeout(2500)
        t = await page.query_selector('.tacticpick')
        if t: await t.click(); await page.wait_for_timeout(2000)
        names = await page.evaluate("""(w) => { const k = JSON.parse(localStorage.getItem('mw-save'));
            k.state.offers.advanced = w.cards; k.state.offers.spells = []; k.state.offers.units = w.units;
            localStorage.setItem('mw-save', JSON.stringify(k)); return true; }""", want)
        await page.reload(); await page.wait_for_timeout(1500)
        c = await page.query_selector('#continue')
        if c: await c.click(); await page.wait_for_timeout(2500)
        minis = await page.query_selector_all('.sidescroll .face.mini')
        for i in range(len(minis)):
            minis = await page.query_selector_all('.sidescroll .face.mini')
            m = minis[i]
            try:
                await m.scroll_into_view_if_needed(timeout=1500); await m.hover(timeout=1500); await page.wait_for_timeout(500)
            except Exception:
                continue
            el = await page.query_selector('.face.big')
            if not el: continue
            name = (await el.evaluate("e => (e.querySelector('.cname, .uname, h3, b') || e).textContent")).strip()
            fn = f'face{i:02d}.png'
            await el.screenshot(path=os.path.join(outdir, fn))
            got[name] = fn
            await page.mouse.move(5, 5); await page.wait_for_timeout(200)
        await b.close()
    json.dump(got, open(os.path.join(outdir, 'templates.json'), 'w'), indent=1)
    print(len(got), 'faces:', ', '.join(got))


asyncio.run(main(sys.argv[1], sys.argv[2], json.loads(sys.argv[3])))
