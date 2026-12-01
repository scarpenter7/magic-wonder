import { GLOSSARY, TOKEN_TERMS, pickTerms, termsIn } from './glossary';

/**
 * Hover help. Anything on the page can carry a tip:
 *   data-tip="id"   a prepared panel (see `tip`), with definitions of the terms it uses beside it
 *   data-kw="key"   one glossary term
 *   data-terms      no panel of its own, just definitions of the terms in the element's text
 * A mouse shows the tip while it rests on the element; a finger shows it on touch.
 */

const registry = new Map<string, string>();
let counter = 0;
let last: { x: number; y: number; touch: boolean } | null = null;
let hideTimer: ReturnType<typeof setTimeout> | null = null;

/** Forget the tips of the previous screen. Call before building a new one. */
export function resetTips(): void {
  registry.clear();
  counter = 0;
}

/** Register a tip panel and return the attribute that attaches it to an element. */
export function tip(html: string): string {
  const id = `t${counter++}`;
  registry.set(id, html);
  return `data-tip="${id}"`;
}

const termBox = (key: string): string => `<div class="tipbox term"><b>${GLOSSARY[key].name}</b>${GLOSSARY[key].text}</div>`;

/**
 * The definitions to show beside a tip that uses these terms. A tip is not given the definition of the thing it
 * is itself about. And where a definition speaks of a kind of enemy token ("one brown monster"), that kind is
 * defined too: a newcomer cannot be expected to know the colours.
 */
function withTokens(keys: string[], title = ''): string[] {
  const about = title.trim().toLowerCase();
  const own = (k: string): boolean => !!about && GLOSSARY[k].name.toLowerCase().replace(/ \(.*$/, '') === about;
  const out = pickTerms(keys).filter((k) => !own(k));
  const texts = [...out.map((k) => GLOSSARY[k].text), ...keys.filter(own).map((k) => GLOSSARY[k].text)];
  for (const text of texts) for (const k of termsIn(text, 40)) if (TOKEN_TERMS.has(k) && !out.includes(k) && !own(k) && out.length < 15) out.push(k);
  return out;
}
/** The definitions beside a tip, side by side in as many columns as it takes to keep them on the screen. */
const termBoxes = (terms: string[]): string =>
  (terms.length ? `<div class="tipterms c${terms.length <= 4 ? 1 : terms.length <= 10 ? 2 : 3}">${terms.map(termBox).join('')}</div>` : '');

function contentFor(el: Element): string | null {
  const host = el.closest('[data-kw], [data-tip], [data-terms]');
  if (!host) return null;
  const key = host.getAttribute('data-kw');
  // A single term pointed at: its definition, and that of any kind of enemy token it speaks of.
  if (key && GLOSSARY[key]) return [key, ...withTokens([key]).filter((k) => k !== key)].map(termBox).join('');
  const id = host.getAttribute('data-tip');
  if (id !== null) {
    const html = registry.get(id);
    if (!html) return null;
    // Definitions are offered for the terms the panel itself has marked.
    const terms = withTokens([...html.matchAll(/data-kw="(\w+)"/g)].map((m) => m[1]), html.match(/class="ttitle">([^<]*)</)?.[1]);
    return `<div class="tipmain${html.includes('class="face') ? ' bare' : ''}">${html}</div>${termBoxes(terms)}`;
  }
  const terms = withTokens(termsIn(host.textContent ?? '', 12));
  return terms.length ? termBoxes(terms) : null;
}

function box(): HTMLElement {
  let el = document.getElementById('tip');
  if (!el) {
    el = document.createElement('div');
    el.id = 'tip';
    document.body.appendChild(el);
  }
  return el;
}

function hide(): void {
  const el = document.getElementById('tip');
  if (el) el.style.display = 'none';
}

function show(target: Element | null, x: number, y: number): void {
  const html = target ? contentFor(target) : null;
  if (!html) return hide();
  const el = box();
  if (el.dataset.html !== html) {
    el.innerHTML = html;
    el.dataset.html = html;
  }
  el.style.display = 'flex';
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clamp = (v: number, size: number, max: number) => Math.max(6, Math.min(max - size - 6, v));
  // Sit beside the thing being pointed at, on whichever side has room, so the thing itself stays visible.
  const host = target!.closest('[data-kw], [data-tip], [data-terms]')!.getBoundingClientRect();
  const gap = 10;
  let left = 0;
  let top = 0;
  let flip = false;
  const anchor = target!.closest('[data-kw], [data-tip], [data-terms]')!;
  const above = () => { left = clamp(host.left + host.width / 2 - w / 2, w, vw); top = host.top - gap - h >= 6 ? host.top - gap - h : clamp(host.bottom + gap, h, vh); };
  if (anchor.closest('.choices, .topbar, .res')) above();
  else if (host.width > vw * 0.5 || host.height > vh * 0.5) {
    left = clamp(x + 18, w, vw);
    top = clamp(y + 18, h, vh);
  } else if (host.right + gap + w <= vw - 6) {
    left = host.right + gap;
    top = clamp(host.top, h, vh);
  } else if (host.left - gap - w >= 6) {
    left = host.left - gap - w;
    top = clamp(host.top, h, vh);
    flip = true;
  } else above();
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  el.classList.toggle('flip', flip);
}

/** After the screen is rebuilt, show the tip for whatever now lies under the pointer. */
export function refreshTip(): void {
  if (!last || last.touch || typeof document.elementFromPoint !== 'function') return;
  show(document.elementFromPoint(last.x, last.y), last.x, last.y);
}

let installed = false;
export function installTips(): void {
  if (installed) return;
  installed = true;
  document.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    last = { x: e.clientX, y: e.clientY, touch: false };
    show(e.target as Element, e.clientX, e.clientY);
  });
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    last = { x: e.clientX, y: e.clientY, touch: true };
    // A finger gets tips for things, not for the words on buttons it is about to press.
    const target = e.target as Element;
    // Nor for a map space: a tap there opens the panel that lists what is on it.
    const pressed = target.closest('[data-kw], [data-tip], [data-terms]')?.hasAttribute('data-terms') || !!target.closest('#map [data-hex]');
    show(pressed ? null : target, e.clientX, e.clientY);
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 5000);
  });
  document.documentElement.addEventListener('mouseleave', hide);
  document.addEventListener('scroll', hide, true);
}
