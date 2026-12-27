// Temporary: moves the map by itself and times every frame.
const P = (globalThis as any).__perf;
const q = new URLSearchParams(location.search);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frames = (n: number) => new Promise<void>((r) => { const f = () => (n-- ? requestAnimationFrame(f) : r()); f(); });
const out = document.createElement('pre');
out.id = 'out'; out.setAttribute('role', 'status');
out.style.cssText = 'position:fixed;left:8px;top:60px;z-index:9999;background:#fff;color:#000;font:13px/1.4 monospace;padding:10px;margin:0;white-space:pre;max-height:90vh;overflow:auto';
const say = (t: string) => { out.textContent += t + '\n'; };
function sum(d: number[]): string {
  const s = [...d].sort((a, b) => a - b), total = d.reduce((a, b) => a + b, 0);
  const at = (p: number) => s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(0).padStart(4);
  const stalls = d.filter((x) => x > 100).map((x) => x.toFixed(0)).join(' ');
  return `${(1000 * d.length / total).toFixed(0).padStart(3)} fps | mid ${at(.5)} ms | slow5% ${at(.95)} ms | worst ${at(1)} ms | over 34ms: ${String(Math.round(100 * d.filter((x) => x > 34).length / d.length)).padStart(3)}% | stalls ${stalls}`;
}
/** Times frames for `ms` while `step(t)` runs in each. */
const timed = (ms: number, step: (t: number, i: number) => void) => new Promise<string>((done) => {
  const d: number[] = []; let last = 0, began = 0, i = 0;
  const f = () => { const now = performance.now(); if (!began) began = now; else d.push(now - last); last = now; if (now - began > ms) return done(sum(d)); step((now - began) / ms, i++); requestAnimationFrame(f); };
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
async function wheel(ms: number): Promise<string> {
  const w = wrap(), r = w.getBoundingClientRect();
  return timed(ms, (_t, i) => { if (i % 3 === 0) w.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: Math.floor(i / 24) % 2 ? 100 : -100, clientX: r.left + r.width * .6, clientY: r.top + r.height * .4 })); });
}
const VARIANTS: Record<string, string> = {
  same: '#map .nothing{color:red}', iso: '#map .land{will-change:transform}', beachf: '#map .beach, #map .beach *{filter:none!important}', softf: '#map [filter="url(#soft)"]{filter:none!important}',
  glowf: '#map .tokglow, #map .glowshield, #map [style*="filter"]{filter:none!important}', tintf: '#map .prop{filter:none!important}', isobeach: '#map .land{will-change:transform} #map .beach, #map .beach *{filter:none!important}',
  nomask: '#map [mask]{mask:none!important}', nofilter: '#map *{filter:none!important}', noanim: '#map *{animation:none!important}', noground: '#map [mask], #map .paper, #map .ocean, #map .beach{display:none}',
  bare: '#map [mask], #map .paper, #map .ocean, #map .beach{display:none} #map *{filter:none!important;animation:none!important}',
};
(async () => {
  document.body.append(out);
  say(`${document.title} ${q.get('set') || 'midjourney'} | ${innerWidth}x${innerHeight} @${devicePixelRatio} | ${navigator.userAgent.replace(/^.*?\) /, '')}`);
  const ms = Number(q.get('ms') || 2500);
  for (const time of (q.get('time') || 'day,night').split(',')) {
    const s = structuredClone((window as any).__state); s.time = time;
    P.start(s);
    document.getElementById('ready')?.click();
    await wait(4000); await frames(3);
    if (q.has('look')) { out.remove(); return; }
    say(`${time} still       ${await timed(1200, () => undefined)}`);
    say(`${time} drag        ${await drag(ms)}`); await wait(500);
    document.querySelector<HTMLElement>('[data-zoom="in"]')!.click(); document.querySelector<HTMLElement>('[data-zoom="in"]')!.click(); await wait(700);
    say(`${time} drag, close ${await drag(ms)}`); await wait(500);
    say(`${time} wheel       ${await wheel(ms)}`); await wait(500);
    for (const v of (q.get('v') || '').split(',').filter(Boolean)) {
      P.view().auto = true; P.applyView(); const st = document.createElement('style'); st.textContent = VARIANTS[v]; document.head.append(st); await wait(2500); const idle = await timed(800, () => undefined); say(`${time} ${v.padEnd(11)} ${idle} (still)`);
      say(`${time} ${v.padEnd(11)} ${await drag(ms)}`); st.remove(); await wait(400);
    }
  }
  say('DONE');
})();
