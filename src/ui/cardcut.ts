/**
 * Cards keep one size (G75); effects that do not fit end in "…" on the card, and pointing at such a card opens its
 * whole text over it, growing upward from the text box over the picture (G80): basic effect, divider and emblems,
 * strong effect, on the card's own parchment and washes, with no picture. In hand, either part of that text plays
 * its half, as the card's own halves do.
 */

/** Cuts the effects of every card under `root` that holds more than it shows, line by line, each ending in "…". */
export function cutCards(root: ParentNode): void {
  root.querySelectorAll<HTMLElement>('.face:not(.mini) .cfx').forEach((box) => {
    const face = box.closest<HTMLElement>('.face')!;
    const fx = [...box.querySelectorAll<HTMLElement>(':scope > .fx')];
    fx.forEach((el) => { el.classList.remove('cut', 'pin'); el.style.removeProperty('-webkit-line-clamp'); });
    face.classList.remove('textcut', 'tight');
    // A card in a tip or shown large that has grown to hold its text (G89) is measured as it now stands.
    if (!fx.length || !box.clientHeight) return;
    washes(box, fx);
    const reach = (): number => Math.max(0, ...[...box.children].map((c) => (c as HTMLElement).offsetTop + (c as HTMLElement).offsetHeight));
    let need = reach();
    if (need <= box.clientHeight + 2) return;
    // A Unit's three abilities are set closer before any of them is cut.
    if (face.classList.contains('ucard') && !face.classList.contains('big')) { face.classList.add('tight'); need = reach(); if (need <= box.clientHeight + 2) return; }
    // Lines each effect needs, and lines there is room for once the dividers and emblems have theirs.
    const lh = (el: HTMLElement) => parseFloat(getComputedStyle(el).lineHeight) || 1.25 * (parseFloat(getComputedStyle(el).fontSize) || 12);
    const lines = fx.map((el) => Math.max(1, Math.round(el.offsetHeight / lh(el))));
    const over = need - box.clientHeight;
    let spare = fx.map((el, i) => lines[i] * lh(el)).reduce((a, b) => a + b, 0) - over;
    const keep = [...lines];
    // Take a line from the longest effect until all fit, never leaving one with less than a line.
    for (let guard = 0; guard < 200; guard++) {
      const used = fx.reduce((sum, el, i) => sum + keep[i] * lh(el), 0);
      if (used <= spare + 1) break;
      let at = -1;
      keep.forEach((n, i) => { if (n > 1 && (at < 0 || n > keep[at])) at = i; });
      if (at < 0) break;
      keep[at]--;
    }
    spare = 0;
    fx.forEach((el, i) => { if (keep[i] < lines[i]) { el.classList.add('cut'); el.style.setProperty('-webkit-line-clamp', String(keep[i])); } });
    face.classList.add('textcut');
    pinBoosts(fx);
    washes(box, fx);
  });
}

/**
 * On a Unit's card, what is added to an Attack or Block now ("+2", Into the Heat) follows its value in the line. Where
 * the line has been cut and the mark went with what was cut, it is pinned to the end of the line's first row: the
 * words give way to it, and the whole line is there on pointing at the card.
 */
function pinBoosts(fx: HTMLElement[]): void {
  for (const el of fx) {
    const mark = el.querySelector<HTMLElement>(':scope > .boost');
    if (!mark || !el.classList.contains('cut')) continue;
    const line = el.getBoundingClientRect();
    const at = mark.getBoundingClientRect();
    if (at.height && (at.bottom > line.bottom + 1 || at.top >= line.bottom - 1 || at.right > line.right + 1)) el.classList.add('pin');
  }
}

/**
 * Where the top wash of a card's text box reaches (G88): from the frame at the top of the box down to the divider,
 * however much room the box gives above its first line. Measured, as the room varies with the card and its text.
 */
function washes(box: HTMLElement, fx: HTMLElement[]): void {
  const basic = fx[0];
  if (!basic.classList.contains('basic')) return;
  const rule = basic.nextElementSibling as HTMLElement | null;
  basic.style.setProperty('--above', `${basic.offsetTop}px`);
  if (rule?.classList.contains('rule')) basic.style.setProperty('--below', `${rule.offsetTop + rule.offsetHeight / 2 - basic.offsetTop}px`);
  // A cut line hides what overflows it, and the wash hangs from the line: it would be cut to a strip behind the words
  // (Sam, 2026-12-06, on the Spells of a pick screen). So where the basic line is cut, the wash is laid by the box
  // itself, over the same reach: from the frame at the top down to the divider.
  box.querySelector(':scope > .washtop')?.remove();
  if (basic.classList.contains('cut') && rule?.classList.contains('rule')) {
    const wash = document.createElement('i');
    wash.className = 'washtop';
    wash.style.setProperty('--wash-h', `${rule.offsetTop + rule.offsetHeight / 2}px`);
    box.appendChild(wash);
  }
}

/**
 * The whole text of a cut card, over it: its effects box again, uncut. A card in a tip holds it itself; anywhere else
 * it is laid over the page at the card's place and scale, so that a scrolling row of cards does not clip it.
 */
function fullText(face: HTMLElement, inside: boolean): HTMLElement | null {
  const box = face.querySelector<HTMLElement>(':scope .cfx');
  if (!box) return null;
  const copy = box.cloneNode(true) as HTMLElement;
  // The whole text is not cut, so its wash hangs from its own first line again.
  copy.querySelector(':scope > .washtop')?.remove();
  copy.querySelectorAll<HTMLElement>('.fx').forEach((el) => { el.classList.remove('cut'); el.style.removeProperty('-webkit-line-clamp'); });
  copy.classList.add('cfxfull');
  let holder: HTMLElement;
  if (inside) {
    holder = document.createElement('div');
    holder.className = 'fulltext';
    holder.style.bottom = `${face.clientHeight - (box.offsetTop + box.offsetHeight)}px`;
  } else {
    // A bare copy of the card's own element keeps its kind, colour and texture; the stylesheet strips its frame.
    holder = face.cloneNode(false) as HTMLElement;
    for (const name of [...holder.getAttributeNames()]) if (name !== 'class') holder.removeAttribute(name);
    holder.classList.remove('showfull', 'textcut', 'tight', 'sel', 'menu', 'latest', 'dead');
    holder.classList.add('fullface');
    const card = face.getBoundingClientRect();
    const at = box.getBoundingClientRect();
    const z = card.width / (face.offsetWidth || card.width) || 1;
    holder.style.zoom = String(z);
    holder.style.width = `${face.offsetWidth}px`;
    holder.style.left = `${card.left / z}px`;
    holder.style.top = `${at.bottom / z}px`;
  }
  holder.setAttribute('aria-hidden', 'true');
  holder.appendChild(copy);
  // In hand, each part plays its half: a click on it is the half's click.
  const halves = face.matches('.hand .card.halves') ? [...face.querySelectorAll<HTMLElement>(':scope > .zone')] : [];
  if (halves.length) {
    const rule = copy.querySelector<HTMLElement>('.rule:not(.top)');
    const part = (zone: HTMLElement) => {
      const el = document.createElement('div');
      el.className = `fullhalf ${zone.classList.contains('strong') ? 'strong' : 'basic'}${zone.classList.contains('none') ? ' none' : ''}`;
      el.addEventListener('click', (e) => { e.stopPropagation(); zone.click(); });
      return el;
    };
    holder.classList.add('playable');
    holder.append(...halves.map(part));
    // Why a half cannot be played, or that it cannot be taken back, shows over the text, never on it.
    const notes = [...face.querySelectorAll<HTMLElement>(':scope > .zinfo')].map((el) => el.cloneNode(true) as HTMLElement);
    holder.append(...notes);
    // The Sideways tab stays at hand over the whole text (G90): a click on it is a click on the card's own.
    const side = face.querySelector<HTMLElement>(':scope > .sidetab');
    if (side) {
      const tab = side.cloneNode(true) as HTMLElement;
      tab.removeAttribute('data-side');
      tab.addEventListener('click', (e) => { e.stopPropagation(); side.click(); });
      holder.appendChild(tab);
    }
    // The halves meet at the divider, wherever it lies in the whole text.
    requestAnimationFrame(() => {
      const at = rule ? rule.offsetTop + rule.offsetHeight / 2 + copy.offsetTop : holder.clientHeight / 2;
      holder.style.setProperty('--split', `${at}px`);
      placeNotes(face, box, holder);
    });
  }
  // A Unit in the hand panel's Units (G86): clicking its whole abilities is clicking the card, which offers them.
  const use = face.closest<HTMLElement>('[data-tabuse]');
  if (!halves.length && use) {
    holder.classList.add('playable');
    holder.addEventListener('click', (e) => { e.stopPropagation(); use.click(); });
  }
  return holder;
}

/** Where the note of a half stands on a card in hand, from the card's top: on its picture, under the Sideways tab. */
const NOTE_TOP = 44;
/**
 * Where the Sideways tab and the note of a half go while the whole text is open (Sam, 2026-12-28: they covered the
 * words). Each keeps its place on the card's picture; where the text, or for the note the card's name, reaches that
 * far, it moves up until it is clear, the note above the tab. Counted from the card's top, as `place` is.
 */
export function clearOf(text: number, name: number, tab: number, note: number): { tab: number; note: number } {
  const tabTop = tab ? Math.min(TAB_TOP, text - tab) : TAB_TOP;
  let noteTop = Math.min(NOTE_TOP, Math.min(text, name) - note - 2);
  if (tab && noteTop < tabTop + tab) noteTop = tabTop - note - 2;
  return { tab: tabTop, note: noteTop };
}
const TAB_TOP = 4;
function placeNotes(face: HTMLElement, box: HTMLElement, holder: HTMLElement): void {
  const text = box.offsetTop + box.offsetHeight - holder.offsetHeight;
  const name = face.querySelector<HTMLElement>(':scope > .cname')?.offsetTop ?? text;
  // A note not pointed at is not drawn, so its height is that of its one line of small type.
  const at = clearOf(text, name, holder.querySelector<HTMLElement>(':scope > .sidetab')?.offsetHeight ?? 0, NOTE_HEIGHT);
  holder.style.setProperty('--tabtop', `${at.tab - text}px`);
  holder.style.setProperty('--notetop', `${at.note - text}px`);
}
const NOTE_HEIGHT = 18;

/** The whole text laid over the page for a card, if open. */
const opened = new WeakMap<HTMLElement, HTMLElement>();

/** Opens the whole text over a cut card while it is pointed at, and keeps it open across a redraw if still pointed at. */
export function wireCutCards(root: ParentNode): void {
  // Texts left over the page by cards that a redraw has replaced go.
  document.querySelectorAll<HTMLElement>('body > .fullface').forEach((el) => { if (!el.dataset.owner || !document.querySelector(`[data-cutid="${el.dataset.owner}"]`)) el.remove(); });
  root.querySelectorAll<HTMLElement>('.face.textcut:not(.mini)').forEach((face) => {
    // (A card lying on its side in a replay has its help alone: the whole text would open where it does not lie.)
    if (face.dataset.cutwired || face.closest('.sidelay')) return;
    face.dataset.cutwired = '1';
    const inside = !!face.closest('.tiplayer, #tip, .enc-detail, .heroview');
    // A card in a tip (or shown large in the encyclopedia) cannot be pointed at: it shows its whole text at once. The
    // card as shown there decides (G89): it keeps its picture and grows to hold the text, unless that would make it
    // far taller than such a card is; only then the text takes the picture's place. The tip is placed around it.
    if (inside) {
      face.querySelectorAll<HTMLElement>('.fx.cut').forEach((el) => { el.classList.remove('cut'); el.style.removeProperty('-webkit-line-clamp'); });
      const usual = face.offsetHeight;
      face.classList.add('tipgrow');
      // G117 (Sam, 2026-12-06): the encyclopedia has the room, so a card there is always shown whole, its picture and
      // all its text, however tall that makes it; the text-only face is for the small tips alone.
      const roomy = !!face.closest('.enc-detail, .heroview');
      if (!roomy && usual && face.offsetHeight > usual * GROW_MAX) { face.classList.remove('tipgrow'); face.classList.add('tipfull'); }
      const box = face.querySelector<HTMLElement>('.cfx');
      if (box) washes(box, [...box.querySelectorAll<HTMLElement>(':scope > .fx')]);
      return;
    }
    const id = face.dataset.cutid ?? (face.dataset.cutid = String(++seq));
    const close = () => { opened.get(face)?.remove(); opened.delete(face); face.querySelector(':scope > .fulltext')?.remove(); face.classList.remove('showfull'); };
    const open = () => {
      // A card with its menu open (how to pay, or what to play it sideways for) keeps the menu in sight: the whole text
      // would lie over it and take its clicks.
      if (opened.has(face) || face.querySelector(':scope > .fulltext') || face.classList.contains('menu')) return;
      const full = fullText(face, inside);
      if (!full) return;
      face.classList.add('showfull');
      if (inside) { face.appendChild(full); return; }
      full.dataset.owner = id;
      document.body.appendChild(full);
      opened.set(face, full);
      const on = face.querySelector<HTMLElement>(':scope > .zone:hover');
      if (on) full.dataset.at = on.classList.contains('strong') ? 'strong' : 'basic';
      const copy = full.querySelector<HTMLElement>('.cfx');
      if (copy) washes(copy, [...copy.querySelectorAll<HTMLElement>(':scope > .fx')]);
      full.addEventListener('pointerleave', (e) => { if (!face.contains(e.relatedTarget as Node | null)) close(); });
    };
    face.addEventListener('pointerenter', open);
    face.addEventListener('pointerleave', (e) => { const full = opened.get(face); if (!full || !full.contains(e.relatedTarget as Node | null)) close(); });
    // Pointing at what still shows of the card itself (its picture) brings up the note of that half too.
    face.querySelectorAll<HTMLElement>(':scope > .zone').forEach((zone) => {
      zone.addEventListener('pointerenter', () => { const full = opened.get(face); if (full) full.dataset.at = zone.classList.contains('strong') ? 'strong' : 'basic'; });
      zone.addEventListener('pointerleave', () => { const full = opened.get(face); if (full) delete full.dataset.at; });
    });
    if (face.matches(':hover')) open();
  });
}
let seq = 0;
/** How much taller than usual a card in a tip may grow to keep its picture with its whole text (G89). */
const GROW_MAX = 1.3;
