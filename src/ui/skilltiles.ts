/**
 * Skill tiles in the hand panel (Sam, 2026-12-06). A tile is as tall as a card. Its picture is not cut at the top, and
 * a text too long for it ends in "…", as on a card. Pointing at a tile opens the whole of it over the tile: the whole
 * picture and all the words, as a tall card opens its whole text (G80).
 */
const WHOLE = new Map<string, string>();
let shown: HTMLElement | null = null;

/** Keep the whole tile's markup for the tile carrying the attribute this returns. */
export function wholeTile(key: string, html: string): string {
  WHOLE.set(key, html);
  return `data-wholetile="${key}"`;
}

/** Before a redraw: the tiles are made anew, and nothing stays open. */
export function resetTiles(): void {
  WHOLE.clear();
  closeTile();
}

function closeTile(): void {
  shown?.remove();
  shown = null;
}

/** Cut each tile's text to the lines that fit it. */
export function fitSkillTiles(root: ParentNode = document): void {
  for (const tile of root.querySelectorAll<HTMLElement>('.tabcards.skills .skilltile')) {
    const lines = [...tile.querySelectorAll<HTMLElement>(':scope > .tline')];
    for (const el of lines) { el.classList.remove('cut', 'off'); el.style.removeProperty('-webkit-line-clamp'); }
    tile.classList.remove('textcut');
    if (!lines.length || tile.scrollHeight <= tile.clientHeight + 1) continue;
    tile.classList.add('textcut');
    // A note under the text (the Chaos marker's place) gives way first; it is in the whole tile.
    for (const el of lines.slice(1)) el.classList.add('off');
    const text = lines[0];
    const over = tile.scrollHeight - tile.clientHeight;
    if (over <= 1) continue;
    const line = parseFloat(getComputedStyle(text).lineHeight) || 16;
    text.classList.add('cut');
    text.style.setProperty('-webkit-line-clamp', String(Math.max(1, Math.floor((text.offsetHeight - over) / line + 0.05))));
  }
}

/** Pointing at a tile (or reaching it with the keyboard) opens the whole of it over the tile; leaving closes it. */
export function wireSkillTiles(root: ParentNode = document): void {
  for (const tile of root.querySelectorAll<HTMLElement>('[data-wholetile]')) {
    const open = () => {
      const html = WHOLE.get(tile.dataset.wholetile!);
      const at = tile.getBoundingClientRect();
      if (!html || !at.width) return;
      closeTile();
      const holder = document.createElement('div');
      holder.className = 'tabcards skills tilewhole';
      holder.setAttribute('aria-hidden', 'true');
      holder.innerHTML = `<div class="${tile.className} whole">${html}</div>`;
      // The same size as the tile on the screen, whatever the panel is scaled by; it stands on the tile's foot and
      // grows upwards, over the map.
      const scale = tile.offsetWidth ? at.width / tile.offsetWidth : 1;
      holder.style.zoom = String(scale);
      holder.style.left = `${at.left / scale}px`;
      holder.style.bottom = `${(window.innerHeight - at.bottom) / scale}px`;
      holder.style.width = `${tile.offsetWidth}px`;
      holder.style.maxHeight = `${(at.bottom - 8) / scale}px`;
      document.body.appendChild(holder);
      shown = holder;
    };
    tile.addEventListener('mouseenter', open);
    tile.addEventListener('focus', open);
    tile.addEventListener('mouseleave', closeTile);
    tile.addEventListener('blur', closeTile);
  }
}
