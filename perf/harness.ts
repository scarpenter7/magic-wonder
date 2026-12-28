// Temporary: moves the map by itself and times every frame.
const P = (globalThis as any).__perf;
const q = new URLSearchParams(location.search);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frames = (n: number) => new Promise<void>((r) => { const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); });
const out = document.createElement('pre');
out.id = 'out'; out.setAttribute('role', 'status');
out.style.cssText = 'position:fixed;left:8px;top:60px;z-index:9999;background:#fff;color:#000;font:13px/1.4 monospace;padding:10px;margin:0;white-space:pre;max-height:90vh;overflow:auto';
const say = (t: string) => { out.textContent += t + '\n'; };
const seenAt = performance.now(); const po = setInterval(() => { if (document.querySelector('.mapwrap.pictured')) { clearInterval(po); say(`land pictured after ${((performance.now() - seenAt) / 1000).toFixed(1)}s, long frames till then: ${long.map(([a, w]) => `${(a / 1000).toFixed(1)}s:${w.toFixed(0)}`).slice(-12).join(' ')}`); } }, 50);
const big: any[] = [];
const long: [number, number][] = [];
try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { long.push([e.startTime, e.duration]); if (e.duration > 150) big.push(e); })).observe({ type: 'long-animation-frame', buffered: false } as any); } catch { /* not here */ }
function sum(d: number[], began = 0): string {
  const s = [...d].sort((a, b) => a - b), total = d.reduce((a, b) => a + b, 0);
  const at = (p: number) => s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(0).padStart(4);
  let t = 0; const stalls: string[] = [];
  for (const x of d) { if (x > 80) { const main = long.filter(([a, w]) => a < began + t + x && a + w > began + t).reduce((n, [, w]) => n + w, 0); stalls.push(`${(t / 1000).toFixed(1)}s:${x.toFixed(0)}(${main.toFixed(0)})`); } t += x; }
  return `${(1000 * d.length / total).toFixed(0).padStart(3)} fps | mid ${at(.5)} | slow5% ${at(.95)} | worst ${at(1)} | over 34ms: ${String(Math.round(100 * d.filter((x) => x > 34).length / d.length)).padStart(3)}% | ${stalls.slice(0, 7).join(' ')}`;
}
/** Times frames for `ms` while `step(t)` runs in each. */
const timed = (ms: number, step: (t: number, i: number) => void) => new Promise<string>((done) => {
  const d: number[] = []; let last = 0, began = 0, i = 0;
  const f = () => { const now = performance.now(); if (!began) began = now; else d.push(now - last); last = now; if (now - began > ms) { setTimeout(() => done(sum(d, began)), 60); return; } step((now - began) / ms, i++); requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
const ev = (type: string, x: number, y: number, o: any = {}) => new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: type === 'pointerdown' ? 0 : -1, buttons: type === 'pointerup' ? 0 : 1, pointerId: 1, pointerType: 'mouse', isPrimary: true, ...o });
const wrap = () => document.querySelector<HTMLElement>('.mapwrap')!;
async function drag(ms: number): Promise<string> {
  const w = wrap(), r = w.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  w.dispatchEvent(ev('pointerdown', x, y));
  const res = await timed(ms, (t) => w.dispatchEvent(ev('pointermove', x + Math.sin(t * 12) * r.width * .45, y + Math.sin(t * 17) * r.height * .45)));
  w.dispatchEvent(ev('pointerup', x, y));
  return res;
}
/** Many short drags, as a player looks around: the frame each sets off with, those on the way, and those as it comes to rest. */
async function shorts(): Promise<string> {
  const w = wrap(), r = w.getBoundingClientRect(), off: number[] = [], way: number[] = [], rest: number[] = [];
  for (let n = 0; n < 8; n++) {
    let x = r.left + r.width / 2, y = r.top + r.height / 2; const a = n * 2.4;
    w.dispatchEvent(ev('pointerdown', x, y));
    let last = performance.now(); let i = 0;
    await new Promise<void>((done) => { const f = () => { const now = performance.now(); (i > 0 && i <= 3 ? off : way).push(now - last); last = now; if (i++ > 24) return done(); x += Math.cos(a) * 9; y += Math.sin(a) * 7; w.dispatchEvent(ev('pointermove', x, y)); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    w.dispatchEvent(ev('pointerup', x, y));
    const t0 = performance.now(); last = t0;
    await new Promise<void>((done) => { const f = () => { const now = performance.now(); rest.push(now - last); last = now; if (now - t0 > 650) done(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
  }
  const m = (d: number[]) => { const s = [...d].sort((p, q) => p - q); return `mid ${s[s.length >> 1].toFixed(0)} slow10% ${s[Math.floor(s.length * .9)].toFixed(0)} worst ${s[s.length - 1].toFixed(0)}`; };
  return `set off: ${m(off)} | on the way: ${m(way)} | coming to rest: ${m(rest)}, over 34ms ${rest.filter((v) => v > 34).length}`;
}
async function wheel(ms: number): Promise<string> {
  const w = wrap(), r = w.getBoundingClientRect();
  return timed(ms, (_t, i) => { if (i % 3 === 0) w.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: Math.floor(i / 24) % 2 ? 100 : -100, clientX: r.left + r.width * .6, clientY: r.top + r.height * .4 })); });
}
const VARIANTS: Record<string, string> = {
  noland: '#map > .land,.landpic{display:none!important}', bareland: '.landpic{display:none!important} #map [filter*="soft"], #map .prop{display:none} #map *{filter:none!important}', nosoft: '#map [filter*="soft"]{filter:none!important}', nopeaks: '#map .prop{filter:none!important}', nosites: '#map [filter*="soft"], #map .prop{display:none}',
  opacity: '.mapwrap > #map{will-change:opacity!important}',
  back: '.mapwrap > #map{will-change:auto!important;backface-visibility:hidden}',
  onmove: '.mapwrap > #map{will-change:auto!important} .mapwrap.moving > #map{will-change:transform!important}',
  even: '.mapwrap{margin-top:.625px}',
  nowill: '.mapwrap > #map{will-change:auto!important}', whole: '.mapwrap > #map{will-change:auto!important;transform:none!important}',
  keepanim: '.mapwrap.moving > #map *{animation-play-state:running!important}', nobreathe: '#map [data-key^="tok-"] > .in{animation:none!important}', willtok: '#map [data-key^="tok-"] > .in{will-change:transform}',
  same: '#map .nothing{color:red}', iso: '#map .land{will-change:transform}', beachf: '#map .beach, #map .beach *{filter:none!important}', softf: '#map [filter="url(#soft)"]{filter:none!important}',
  glowf: '#map .tokglow, #map .glowshield, #map [style*="filter"]{filter:none!important}', tintf: '#map .prop{filter:none!important}', isobeach: '#map .land{will-change:transform} #map .beach, #map .beach *{filter:none!important}',
  nomask: '#map [mask]{mask:none!important}', nofilter: '#map *{filter:none!important}', noanim: '#map *{animation:none!important}', noground: '#map [mask], #map .paper, #map .ocean, #map .beach{display:none}',
  bare: '#map [mask], #map .paper, #map .ocean, #map .beach{display:none} #map *{filter:none!important;animation:none!important}',
};
/** Old, new and hand-drawn in turns on one page, so that a busy moment of the machine falls on all three alike. */
async function compare(): Promise<void> {
  const kinds = (q.get('kinds') || 'old,new,drawn').replace(/ /g, '+').split(',');
  const s = structuredClone((window as any).__state); s.time = q.get('time') || 'day';
  localStorage.setItem('mw-visuals', 'midjourney'); P.theme?.('midjourney'); P.start(s); document.getElementById('ready')?.click();
  await wait(4000);
  for (let i = 0; i < 80 && !document.querySelector('.mapwrap.pictured'); i++) await wait(300);
  for (let i = 0, n = -1; i < 40 && document.querySelectorAll('#stills image').length !== n; i++) { n = document.querySelectorAll('#stills image').length; await wait(1200); }
  say(`${document.querySelector('.mapwrap.pictured') ? 'land ready' : 'LAND NOT READY'}, ${document.querySelectorAll('#stills image').length} stills made, ${document.querySelectorAll('#map .stillpic').length} shown; still lit: ${[...document.querySelectorAll('#map [filter], #map [style*="drop-shadow"]')].filter((x) => !x.closest('.land')).length}, after ${(performance.now() / 1000).toFixed(0)}s`); await wait(800);
  const all: Record<string, Record<string, number[]>> = {}; document.getElementById('app')!.style.contentVisibility = 'visible';
  for (let round = 0; round < Number(q.get('rounds') || 3); round++) for (const kind of kinds) {
    for (const st of document.querySelectorAll('style[data-v]')) st.remove();
    const css = kind.split('+').slice(1).map((n) => VARIANTS[n] ?? '').join(' '); if (css) { const st = document.createElement('style'); st.dataset.v = ''; st.textContent = css; document.head.append(st); }
    (window as any).__old = kind.startsWith('old');
    P.theme(kind === 'drawn' ? 'drawn' : 'midjourney'); await wait(900);
    if (kind.startsWith('old') && wrap().classList.contains('pictured')) say('old with a picture!');
    if (kind.startsWith('new') && !wrap().classList.contains('pictured')) say('new without its picture!');
    await wait(500);
    const got = all[kind] ??= { off: [], way: [], rest: [], still: [], wheel: [] };
    const w = wrap(), r = w.getBoundingClientRect();
    const loop = (into: (i: number) => number[] | null, go: (i: number) => boolean) => new Promise<void>((done) => { let last = performance.now(), i = 0; const f = () => { const now = performance.now(); into(i)?.push(now - last); last = now; if (!go(i++)) return done(); requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await loop((i) => i ? got.still : null, (i) => i < 40);
    for (let n = 0; n < 4; n++) {
      let x = r.left + r.width / 2, y = r.top + r.height / 2; const a = (n + round) * 2.4;
      w.dispatchEvent(ev('pointerdown', x, y));
      await loop((i) => i === 0 ? null : i <= 3 ? got.off : got.way, (i) => { if (i > 26) return false; x += Math.cos(a) * 9; y += Math.sin(a) * 7; w.dispatchEvent(ev('pointermove', x, y)); return true; });
      w.dispatchEvent(ev('pointerup', x, y));
      const t0 = performance.now(); await loop(() => got.rest, () => performance.now() - t0 < 600);
    }
    await loop((i) => i ? got.wheel : null, (i) => { if (i % 4 === 0) w.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: Math.floor(i / 16) % 2 ? 100 : -100, clientX: r.left + r.width * .6, clientY: r.top + r.height * .4 })); return i < 48; });
    await wait(500);
  }
  const v = (d: number[], p: number) => { const t = [...d].sort((a, b) => a - b); return t[Math.min(t.length - 1, Math.floor(t.length * p))].toFixed(0).padStart(4); };
  for (const part of ['off', 'way', 'rest', 'still', 'wheel']) for (const kind of kinds) { const d = all[kind][part]; say(`${part.padEnd(6)}${kind.padEnd(16)} mid ${v(d, .5)}  slowest tenth ${v(d, .9)}  slowest twentieth ${v(d, .95)}  worst ${v(d, 1)}  over 34ms ${(100 * d.filter((x) => x > 34).length / d.length).toFixed(0).padStart(3)}%  (${d.length})`); }
  say('DONE');
}
if (q.has('old')) (window as any).__old = true;
(async () => {
  if (q.has('cmp')) { document.body.append(out); say(`${innerWidth}x${innerHeight} @${devicePixelRatio}`); return compare(); }
  document.getElementById('app')!.setAttribute('aria-hidden', 'true'); (document.getElementById('app') as any).inert = !q.has('look');
  document.body.append(out);
  say(`${document.title} ${q.get('set') || 'midjourney'} | ${innerWidth}x${innerHeight} @${devicePixelRatio} | ${navigator.userAgent.replace(/^.*?\) /, '')}`);
  const ms = Number(q.get('ms') || 2000);
  for (const v of (q.get('v') || '').split(',').filter(Boolean)) { const st = document.createElement('style'); st.textContent = VARIANTS[v] ?? ''; document.head.append(st); say(`with ${v}`); }
  for (const time of (q.get('time') || 'day').split(',')) {
    const s = structuredClone((window as any).__state); s.time = time;
    P.start(s);
    document.getElementById('ready')?.click();
    await wait(Number(q.get('wait') || 11000)); await frames(3);
    if (document.title === 'after' && !q.has('old') && (q.get('set') || 'midjourney') === 'midjourney') for (let i = 0; i < 60 && !document.querySelector('.mapwrap.pictured'); i++) await wait(500);
    await wait(1500);
    if (q.has('look')) {
      if (!q.has('old')) for (let i = 0, n = -1; i < 30 && document.querySelectorAll('#stills image').length !== n; i++) { n = document.querySelectorAll('#stills image').length; await wait(1200); }
      out.remove();
      const st = document.createElement('style'); st.textContent = '*{animation:none!important;transition:none!important}'; document.head.append(st);
      for (const step of q.get('look')!.split(',').filter(Boolean)) {
        if (step === 'drag') { const w = wrap(); w.dispatchEvent(ev('pointerdown', 500, 250)); for (let i = 1; i <= 10; i++) { w.dispatchEvent(ev('pointermove', 500 - i * 15, 250 + i * 6)); await frames(1); } w.dispatchEvent(ev('pointerup', 350, 310)); }
        else if (step === 'wheel') wrap().dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: -100, clientX: 600, clientY: 250 }));
        else document.querySelector<HTMLElement>(`[data-zoom="${step}"]`)!.click();
        await wait(700);
      }
      if (q.has('facts')) {
        const m = document.getElementById('map')! as any, r = wrap().getBoundingClientRect(), b = m.getBoundingClientRect(), c = m.getScreenCTM();
        out.textContent = `wrap ${[r.left, r.top, r.width, r.height, wrap().clientLeft, wrap().clientTop].join(' ')}\nmap  ${[b.left, b.top, b.width, b.height].join(' ')}\n${m.style.transform} | ${m.style.width} ${m.style.height} | ${m.getAttribute('viewBox')} | ctm ${c.a} ${c.e} ${c.f} | dpr ${devicePixelRatio} vv ${visualViewport!.scale}`;
        out.style.top = '455px'; document.body.append(out);
      }
      document.title += ' READY';
      return;
    }
    say(`${time} still       ${await timed(1500, () => undefined)} ${wrap().className} ${[...wrap().querySelectorAll('canvas.landpic')].map((c: any) => c.width + 'x' + c.height).join(' ')}`);
    say(`${time} short drags ${await shorts()}`);
    if (q.has('warm')) { wrap().classList.add('moving'); await wait(Number(q.get('warm'))); }
    say(`${time} drag        ${await drag(ms)}`); await wait(500);
    say(`${time} drag again  ${await drag(ms)}`); await wait(500);
    for (const n of [1, 2]) document.querySelector<HTMLElement>('[data-zoom="in"]')!.click(); await wait(1500);
    say(`${time} drag, close ${await drag(ms)}`); await wait(500);
    say(`${time} wheel       ${await wheel(ms)}`); await wait(500);
    say(`${time} still       ${await timed(1200, () => undefined)}`);
  }
  for (const e of q.has('big') ? big.slice(-14) : []) say(`long ${(e.startTime / 1000).toFixed(1)}s ${e.duration.toFixed(0)}: script+ ${e.renderStart ? (e.renderStart - e.startTime).toFixed(0) : '-'} raf ${e.styleAndLayoutStart ? (e.styleAndLayoutStart - e.renderStart).toFixed(0) : '-'} style.. ${e.styleAndLayoutStart ? (e.startTime + e.duration - e.styleAndLayoutStart).toFixed(0) : '-'} | ${e.scripts.map((x: any) => `${x.invokerType}:${x.invoker?.slice(0, 40)} ${x.duration.toFixed(0)}/${x.forcedStyleAndLayoutDuration.toFixed(0)}`).join('; ')}`);
  say('DONE');
})();
