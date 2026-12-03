"""Finds every drawn symbol a build of the game shows: icons, marks and button glyphs that are not a painting.

    python3 harvest.py <page.html> <out-dir>

Plays the Midjourney set through the screens a player sees (title, the board after the first tactic, the
encyclopedia, the score guide, a site's info, the offers) and records each distinct symbol: an <svg> holding no
painting, or a single symbol character in a button or label. Writes <out-dir>/symbols.json and one PNG per symbol.
"""
import asyncio, json, os, re, shutil, sys
from playwright.async_api import async_playwright

SEED = "Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })()"
# Characters that act as symbols (arrows, shapes, dingbats, pictographs) and the plain ones used as buttons.
GLYPHS = '[\\u2190-\\u2BFF\\u2600-\\u27BF\\u{1F000}-\\u{1FAFF}]'

COLLECT = r"""(GLYPHS) => {
  const out = [];
  const re = new RegExp(GLYPHS, 'gu');
  const ctx = (el) => {
    let e = el, title = '';
    for (let i = 0; e && i < 6; i++, e = e.parentElement) {
      title = e.getAttribute && (e.getAttribute('title') || e.getAttribute('aria-label') || e.getAttribute('data-kw') || '');
      if (title) break;
    }
    const host = el.closest('button, .chip, .flag, .stat, .irow, .tline, .enc-row, .card, .face, .player, .hand, .sidescroll, header, nav, .lvlup, .ecard, .enc-head');
    const text = host ? host.textContent.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
    const where = host ? host.className && typeof host.className === 'string' ? host.tagName.toLowerCase() + '.' + host.className.split(' ')[0] : host.tagName.toLowerCase() : '';
    return { title: (title || '').slice(0, 140), text, where };
  };
  const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
  // Drawn pictures: small SVGs with no painting inside.
  document.querySelectorAll('svg').forEach((s) => {
    if (s.id === 'map' || s.closest('#map') && !s.closest('foreignObject')) return;
    const r = s.getBoundingClientRect();
    if (r.width > 72 || r.height > 72 || !visible(s)) return;
    if (s.querySelector('use[href^="#a-"], image')) { out.push({ kind: 'painted', key: s.querySelector('use')?.getAttribute('href') || 'image', id: 'p' + out.length, ...ctx(s) }); return; }
    if (!s.innerHTML.trim()) return;
    const key = s.innerHTML.replace(/\s+/g, ' ').replace(/(width|height|x|y)="[^"]*"/g, '').slice(0, 600);
    out.push({ kind: 'svg', key, id: 'h' + out.length, ...ctx(s) });
    s.setAttribute('data-harvest', 'h' + (out.length - 1));
  });
  // Symbol characters in text: one entry per character and place.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = walker.nextNode())) {
    const t = n.textContent; const m = t.match(re); if (!m) continue;
    const el = n.parentElement; if (!el || !visible(el) || el.closest('script,style')) continue;
    for (const g of new Set(m)) {
      out.push({ kind: 'glyph', glyph: g, key: g + '|' + (el.closest('button')?.getAttribute('title') || el.className || el.tagName), id: 'h' + out.length, ...ctx(el) });
      el.setAttribute('data-harvest-g' + g.codePointAt(0), 'h' + (out.length - 1));
    }
  }
  // Characters drawn by CSS (::before / ::after content).
  document.querySelectorAll('*').forEach((el) => {
    for (const p of ['::before', '::after']) {
      const c = getComputedStyle(el, p).content;
      if (!c || c === 'none' || c === 'normal') continue;
      const m = c.match(re); if (!m || !visible(el)) continue;
      for (const g of new Set(m)) out.push({ kind: 'glyph', glyph: g, key: g + '|css|' + el.className, id: 'h' + out.length, css: true, ...ctx(el) });
    }
  });
  return out;
}"""


async def main(path, outdir):
    os.makedirs(outdir, exist_ok=True)
    found, order = {}, []
    async with async_playwright() as p:
        chrome = shutil.which('google-chrome')
        b = await p.chromium.launch(executable_path=chrome, args=['--no-sandbox']) if chrome else await p.chromium.launch(args=['--no-sandbox'])
        page = await b.new_page(viewport={'width': 1500, 'height': 950}, device_scale_factor=2)
        await page.goto('file://' + os.path.abspath(path))
        await page.evaluate("localStorage.clear(); localStorage.setItem('mw-visuals','midjourney'); localStorage.setItem('mw-anim','off')")
        await page.reload(); await page.wait_for_timeout(1500)
        await page.evaluate(SEED)

        async def grab(screen):
            items = await page.evaluate(COLLECT, GLYPHS)
            for it in items:
                k = it['kind'] + '|' + it['key'] + ('' if it['kind'] == 'svg' else '|' + it['title'])
                if k in found: found[k]['screens'].add(screen); continue
                fn = f'sym{len(found):03d}.png'
                if it['kind'] == 'painted':
                    it['png'] = ''; it['screens'] = {screen}; found[k] = it; order.append(k); continue
                try:
                    if it['kind'] == 'svg':
                        el = await page.query_selector(f'svg[data-harvest="{it["id"]}"]')
                    elif not it.get('css'):
                        el = await page.query_selector(f'[data-harvest-g{ord(it["glyph"])}="{it["id"]}"]')
                    else:
                        el = None
                    if el: await el.screenshot(path=os.path.join(outdir, fn), timeout=3000)
                    else: fn = ''
                except Exception:
                    fn = ''
                it['png'] = fn; it['screens'] = {screen}
                found[k] = it; order.append(k)

        async def click(sel, wait=900):
            el = await page.query_selector(sel)
            if el:
                try: await el.click(timeout=2000); await page.wait_for_timeout(wait); return True
                except Exception: return False
            return False

        await grab('Title screen')
        await click('#start', 2500)
        await grab('Tactic choice')
        await click('.tacticpick', 2000)
        await page.mouse.move(5, 5)
        await grab('Board')
        # Card menus, the offers and a site's info.
        await click('.hand .card:not(.dead) .sidetab', 700); await grab('Card menu')
        await page.keyboard.press('Escape')
        for sel in ['.sidescroll .face.mini']:
            minis = await page.query_selector_all(sel)
            for m in minis[:12]:
                try: await m.hover(timeout=1500); await page.wait_for_timeout(250); await grab('Offer cards')
                except Exception: pass
        hexes = await page.query_selector_all('polygon.hex')
        for h in hexes[:10]:
            try: await h.click(timeout=1500); await page.wait_for_timeout(400); await grab('Space info')
            except Exception: pass
        await page.keyboard.press('Escape')
        # The score guide.
        if await click('[data-guide-open]', 1200):
            await grab('How to win'); await page.keyboard.press('Escape'); await page.wait_for_timeout(400)
        # The encyclopedia, every category and a few entries in each.
        if await click('[data-enc-open]', 1500):
            await grab('Encyclopedia')
            cats = await page.query_selector_all('#encyclopedia [data-cat], #encyclopedia .enc-tab, #encyclopedia nav button')
            for i in range(len(cats)):
                cats = await page.query_selector_all('#encyclopedia [data-cat], #encyclopedia .enc-tab, #encyclopedia nav button')
                if i >= len(cats): break
                try: await cats[i].click(timeout=1500); await page.wait_for_timeout(500)
                except Exception: continue
                await grab('Encyclopedia')
                rows = await page.query_selector_all('#encyclopedia [data-select], #encyclopedia .enc-row')
                for r in rows[:2]:
                    try: await r.click(timeout=1500); await page.wait_for_timeout(400); await grab('Encyclopedia entry')
                    except Exception: pass
                back = await page.query_selector('#encyclopedia [data-unselect]')
                if back:
                    try: await back.click(timeout=1500)
                    except Exception: pass
        await b.close()
    out = []
    for k in order:
        it = found[k]; it['screens'] = sorted(it['screens'])
        for x in ('id', 'css'): it.pop(x, None)
        out.append(it)
    json.dump(out, open(os.path.join(outdir, 'symbols.json'), 'w'), indent=1)
    print(len(out), 'symbols', sum(1 for i in out if i['kind'] == 'svg'), 'drawn pictures')


asyncio.run(main(sys.argv[1], sys.argv[2]))
