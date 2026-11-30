import { AiHero } from '../ai/ai';
import { animationsOn, announce, canAnimate, capture, play, setAnimations } from './animate';
import { artDefs, crystalSvg, dieSvg, effectIcon, enemyToken, hexArt, iconSvg, manaColor, shieldMark, siteArt } from './art';
import { cardFace, enemyCard, skillTip, unitFace, unitNotes } from './cards';
import { heroPiece, heroPortrait, heroStanding } from './figures';
import { CITY_INFO, GROUP_INFO, SITE_INFO, TERRAIN_INFO, kw } from './glossary';
import { growthArt, siteFillsSpace } from './painted';
import { THEMES, applyTheme, setTheme, theme } from './theme';
import { TUTORIAL, tutorialGame } from './tutorial';
import { ELEMENT, actionText, cap, esc } from './text';
import { installTips, refreshTip, resetTips, tip } from './tooltip';
import {
  BASIC_DECK, CARDS, ENEMY, Game, HEROES, RUIN, SKILL, SKILL_EFFECTS, TACTICS, commandTokens, createGame, currentPlayerId, deckFor, enemyAbilities,
  enemyArmor, enemyAttack, enemyResists, scoreGame, slotHexes, terrainCost,
  type Action, type CombatEnemy, type GameState, type Hex, type Player, type PlayerSetup,
} from '../engine';

// ---------------------------------------------------------------- session state

let game: Game | null = null;
let ais: Record<number, AiHero> = {};
let selectedCard: number | null = null;
/** The human player currently allowed to see the screen; a different human gets a hand-off cover first. */
let viewer: number | null = null;
let log: string[] = [];
let aiTimer: ReturnType<typeof setTimeout> | null = null;

const app = (): HTMLElement => document.getElementById('app')!;

/** The part of the map on screen. `auto` follows the game; once the player zooms or drags, it stays where they put it. */
let view: { auto: boolean; cx: number; cy: number; w: number } = { auto: true, cx: 0, cy: 0, w: 400 };
let mapBox = { x: 0, y: 0, w: 1, h: 1 };
let focus: [number, number] = [0, 0];
let dragged = false;
/** The window currently showing, kept so the camera can glide to its next place instead of jumping. */
let shownBox: number[] | null = null;
let camRun = 0;

/** One step of a turn, kept so the turn can be watched again. */
interface TurnStep { action: Action; state: GameState; text: string; cardId?: string }
interface TurnRecord { pid: number; round: number; start: GameState; steps: TurnStep[]; ended: boolean }
let recording: TurnRecord | null = null;
let lastTurn: Record<number, TurnRecord> = {};
let replay: { rec: TurnRecord; k: number; paused: boolean; speed: number; saved: typeof view } | null = null;
let replayTimer: ReturnType<typeof setTimeout> | null = null;
/** The latest action by someone other than the person at the screen, shown under the map. */
let caption: { pid: number; text: string } | null = null;
/** Whose hand is on screen, so a played card can fly out of it. */
let handOf: number | null = null;
/** The guided playthrough, when it is running: which step it has reached. */
let tutorial: { i: number } | null = null;

// ---------------------------------------------------------------- map

const HERO_COLOR = ['#d9432f', '#3b86d4', '#2f9f4a', '#9a5cd0'];

/**
 * How the map is laid out on screen. The rules use pointy-topped axial coordinates. The drawn look shows
 * them as they are. The painted look turns the map a quarter so that spaces are flat-topped, 72 wide and
 * 72 tall with columns 54 apart, the shape the painted tiles were made for; its land opens to the right.
 */
interface Layout {
  px: (q: number, r: number) => [number, number];
  /** The corners of a space, as offsets from its centre. */
  shape: [number, number][];
  /** Spare room around the map: left, top, right, bottom. */
  margin: [number, number, number, number];
  /** The distance between neighbouring columns, and how tall the close-up view is. */
  column: number; closeUp: number;
  /** Where things sit on a space: the hero's feet, the gap between heroes sharing it, the ring under the active hero, the owner's shield, the move cost. */
  heroY: number; heroGap: number; ring: [number, number, number]; shield: [number, number]; costY: number;
}
const R3 = Math.sqrt(3);
const LAYOUTS: Record<'pointy' | 'flat', Layout> = {
  pointy: {
    px: (q, r) => [34 * R3 * (q + r / 2), 51 * r],
    shape: Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return [34 * Math.cos(a), 34 * Math.sin(a)] as [number, number]; }),
    margin: [38, 44, 38, 38], column: 34 * R3, closeUp: 7.5 * 51,
    heroY: 11, heroGap: 17, ring: [1, 13, 5.6], shield: [-19, -17], costY: -23,
  },
  flat: {
    px: (q, r) => [-54 * r, 72 * (q + r / 2)],
    shape: [[36, 0], [18, 36], [-18, 36], [-36, 0], [-18, -36], [18, -36]],
    margin: [42, 66, 42, 46], column: 54, closeUp: 6.2 * 72,
    heroY: 15, heroGap: 24, ring: [1.5, 15, 6.6], shield: [-21, -21], costY: -25,
  },
};
const geo = (): Layout => LAYOUTS[theme().layout];
const px = (q: number, r: number): [number, number] => geo().px(q, r);
const corners = (x: number, y: number): string => geo().shape.map(([dx, dy]) => `${(x + dx).toFixed(1)},${(y + dy).toFixed(1)}`).join(' ');
const line = (html: string, cls = ''): string => `<div class="tline ${cls}">${html}</div>`;
const tokenPic = (id: string, size = 28, revealed = true): string => `<svg class="art" width="${size}" height="${size}" viewBox="-11 -11 22 22">${enemyToken(id, 10, revealed, false)}</svg>`;

function enemyRow(id: string): string {
  const def = ENEMY[id];
  return `<div class="trow">${tokenPic(id)}<span><b>${esc(def.name)}</b><br>${def.attack ? `Attack ${ELEMENT[def.attack.element]}${def.attack.value}` : 'Summons'} · Armor ${def.armor} · Fame ${def.fame}</span></div>`;
}

const hiddenTip = (id: string): string =>
  `<b class="ttitle">Face-down defender</b>${line(kw(GROUP_INFO[ENEMY[id].group]))}${line(kw('Turned face up when a hero stands next to it by day, or when it is attacked.'))}`;

function ruinText(h: Hex): string {
  const token = h.ruin!.revealed ? RUIN[h.ruin!.token] : null;
  if (!token) return 'A face-down ruins token: turned over at the next Day, or when a hero enters.';
  return token.kind === 'altar'
    ? `Altar: pay 3 ${token.color} mana here for 7 Fame.`
    : `Guarded by ${token.enemies.map((g) => ({ orc: 'an orc', keep: 'a keep defender', mageTower: 'a mage', dungeon: 'a monster', city: 'a city defender', draconum: 'a Draconum' })[g]).join(' and ')}. Reward: ${token.rewards.join(' and ')}.`;
}

/** Everything known about one map space. */
function hexTip(s: GameState, h: Hex): string {
  const land = TERRAIN_INFO[h.terrain];
  const pid = currentPlayerId(s);
  const cost = pid === null ? null : terrainCost(s, s.players[pid], h.terrain);
  let title = land.name;
  let out = '';
  if (h.site) {
    title = h.site === 'mine' && h.color ? `${cap(h.color)} crystal mine` : h.site === 'city' && h.color ? `${cap(h.color)} city` : SITE_INFO[h.site].name;
    out += `<div class="tsub">On ${land.name.toLowerCase()}</div>${line(kw(SITE_INFO[h.site].text))}`;
    if (h.site === 'city' && h.color) out += line(kw(`${CITY_INFO[h.color]} Its level is ${s.cityLevel}.`));
    if (h.burned) out += line('<i>Burned to the ground. Nothing more can be done here.</i>');
  } else out += line(kw(land.text));
  if (h.ruin) out += line(kw(ruinText(h)));
  if (h.owner !== undefined) out += line(`Held by <b>${esc(s.players[h.owner].name)}</b>.`);
  const shields = Object.entries(h.shields ?? {}).filter(([, n]) => n > 0);
  if (shields.length) out += line(`Shields: ${shields.map(([id, n]) => `${esc(s.players[Number(id)].name)} ${n}`).join(', ')}`);
  if (h.enemy) out += enemyRow(h.enemy);
  for (const g of h.garrison ?? []) out += g.revealed ? enemyRow(g.enemyId) : `<div class="trow">${tokenPic(g.enemyId, 28, false)}<span>Face-down defender</span></div>`;
  const here = s.players.filter((p) => p.q === h.q && p.r === h.r);
  if (here.length) out += line(`Here: ${here.map((p) => `<b>${esc(p.name)}</b>`).join(', ')}`);
  out += line(cost === null ? 'Cannot be entered.' : kw(`Entering costs ${cost} Move right now.`), 'dim');
  return `<b class="ttitle">${esc(title)}</b>${out}`;
}

function heroTip(s: GameState, p: Player): string {
  const own = deckFor(p.hero).filter((c) => !BASIC_DECK.includes(c)).map((c) => CARDS[c].name);
  return `<div class="trow top">${heroStanding(p.hero, HERO_COLOR[p.id], 104)}<div><b class="ttitle">${esc(p.name)}</b><div class="tsub">${esc(p.hero)}${p.controller === 'ai' ? ' · computer player' : ''}</div>
    ${line(kw(`Level ${p.level} · Fame ${p.fame} · Reputation ${p.reputation}`))}${line(kw(`Armor ${p.armor} · hand limit ${p.handLimit} · ${p.units.length} of ${commandTokens(p)} Units`))}
    ${own.length ? line(`Own cards: ${own.map(esc).join(', ')}`, 'dim') : ''}</div></div>`;
}


/** Point the map's window at the right part of the land, and wire up zooming and dragging. */
function applyView(smooth = false): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  const svg = document.getElementById('map');
  if (!wrap || !svg) return;
  const aspect = wrap.clientWidth > 0 && wrap.clientHeight > 0 ? wrap.clientWidth / wrap.clientHeight : 1.5;
  const fitW = Math.max(mapBox.w, mapBox.h * aspect);
  if (view.auto) {
    // A small map is shown whole; a large one is shown around the hero whose turn it is.
    const near = Math.max(11 * geo().column, geo().closeUp * aspect);
    if (fitW <= near * 1.25) view = { auto: true, cx: mapBox.x + mapBox.w / 2, cy: mapBox.y + mapBox.h / 2, w: fitW };
    else view = { auto: true, cx: focus[0], cy: focus[1], w: near };
  }
  view.w = Math.max(4 * geo().column, Math.min(fitW * 1.1, view.w));
  const h = view.w / aspect;
  const within = (c: number, lo: number, size: number, span: number) => (span >= size ? lo + size / 2 : Math.max(lo + span / 2, Math.min(lo + size - span / 2, c)));
  view.cx = within(view.cx, mapBox.x, mapBox.w, view.w);
  view.cy = within(view.cy, mapBox.y, mapBox.h, h);
  const target = [view.cx - view.w / 2, view.cy - h / 2, view.w, h];
  const show = (el: Element, b: number[]) => { el.setAttribute('viewBox', b.map((n) => n.toFixed(1)).join(' ')); shownBox = b; };
  const run = ++camRun;
  const from = shownBox;
  if (!smooth || !from || !canAnimate() || typeof requestAnimationFrame !== 'function' || from.every((v, i) => Math.abs(v - target[i]) < 0.5)) return show(svg, target);
  // Glide from the window that was showing to the new one.
  show(svg, from);
  const began = performance.now();
  const frame = (t: number) => {
    const el = document.getElementById('map');
    if (run !== camRun || !el) return;
    const k = Math.min(1, (t - began) / 340);
    const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    show(el, from.map((v, i) => v + (target[i] - v) * e));
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

function zoom(factor: number, at?: { x: number; y: number }): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  if (!wrap) return;
  const rect = wrap.getBoundingClientRect();
  const h = view.w * (rect.height / Math.max(1, rect.width));
  // Keep the point under the pointer where it is while the scale changes.
  const fx = at ? (at.x - rect.left) / rect.width - 0.5 : 0;
  const fy = at ? (at.y - rect.top) / rect.height - 0.5 : 0;
  const before = view.w;
  view.auto = false;
  view.w *= factor;
  applyView();
  const ratio = 1 - view.w / before;
  view.cx += fx * before * ratio;
  view.cy += fy * h * ratio;
  applyView();
}

function wireMap(): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  if (!wrap) return;
  applyView(true);
  wrap.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, { x: e.clientX, y: e.clientY }); }, { passive: false });
  let start: { x: number; y: number; cx: number; cy: number } | null = null;
  wrap.addEventListener('pointerdown', (e) => { if (!(e.target as Element).closest('.mapctl')) { start = { x: e.clientX, y: e.clientY, cx: view.cx, cy: view.cy }; dragged = false; } });
  wrap.addEventListener('pointermove', (e) => {
    if (!start || !(e.buttons & 1) && e.pointerType === 'mouse') { start = null; return; }
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!dragged && Math.hypot(dx, dy) < 6) return;
    dragged = true;
    const scale = view.w / Math.max(1, wrap.clientWidth);
    view.auto = false;
    view.cx = start.cx - dx * scale;
    view.cy = start.cy - dy * scale;
    applyView();
  });
  const end = () => { start = null; };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  wrap.querySelectorAll<HTMLElement>('[data-zoom]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.zoom!;
    if (k === 'in') zoom(1 / 1.3);
    else if (k === 'out') zoom(1.3);
    else if (k === 'fit') { view = { auto: false, cx: mapBox.x + mapBox.w / 2, cy: mapBox.y + mapBox.h / 2, w: 1e9 }; applyView(); }
    else { view.auto = true; applyView(); }
  }));
}

function mapSvg(s: GameState, legal: Action[], interactive: boolean, lead: number | null): string {
  const hexes = Object.values(s.hexes);
  const moves = new Map(legal.filter((a) => a.type === 'move').map((a: any) => [`${a.q},${a.r}`, a]));
  const explores = legal.filter((a) => a.type === 'explore') as Extract<Action, { type: 'explore' }>[];
  const pts = [...hexes.map((h) => px(h.q, h.r)), ...explores.flatMap((e) => slotHexes(e.i, e.j).map(([q, r]) => px(q, r)))];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const g = geo();
  const box = [Math.min(...xs) - g.margin[0], Math.min(...ys) - g.margin[1], Math.max(...xs) - Math.min(...xs) + g.margin[0] + g.margin[2], Math.max(...ys) - Math.min(...ys) + g.margin[1] + g.margin[3]];
  const pid = currentPlayerId(s);
  const night = s.time === 'night';
  mapBox = { x: box[0], y: box[1], w: box[2], h: box[3] };
  const centre = s.players[lead ?? pid ?? viewer ?? 0];
  focus = px(centre.q, centre.r);
  let out = `<svg id="map" viewBox="${box.map((n) => n.toFixed(0)).join(' ')}" preserveAspectRatio="xMidYMid meet">`;
  if (interactive) {
    const unknown = tip(`<b class="ttitle">Unexplored land</b>${line(kw('Click to explore: pay 2 Move and the next map tile is laid here.'))}`);
    explores.forEach((e, k) => {
      for (const [q, r] of slotHexes(e.i, e.j)) { const [x, y] = px(q, r); out += `<polygon class="ghost" data-explore="${k}" ${unknown} points="${corners(x, y)}"/>`; }
    });
  }
  // Terrain first, then outlines, then everything standing on the land, so nothing is hidden by a neighbouring space.
  for (const h of hexes) {
    const [x, y] = px(h.q, h.r);
    out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g class="in" data-key="hex-${h.q},${h.r}">${h.site && siteFillsSpace(h.site) ? '' : hexArt(h.terrain, h.q, h.r)}${night ? `<polygon points="${corners(0, 0)}" fill="#0a1440" opacity=".34"/>` : ''}</g></g>`;
  }
  const about = new Map<string, string>();
  for (const h of hexes) {
    const [x, y] = px(h.q, h.r);
    const k = `${h.q},${h.r}`;
    const go = interactive && moves.has(k);
    about.set(k, `${tip(hexTip(s, h))}${go ? ` data-move="${k}"` : ''}`);
    out += `<polygon class="hex${go ? ' go' : ''}" ${about.get(k)} points="${corners(x, y)}"/>`;
  }
  // From the back of the map to the front, so that trees and towers overlap the spaces behind them.
  for (const h of [...hexes].sort((a, b) => px(a.q, a.r)[1] - px(b.q, b.r)[1])) {
    const [x, y] = px(h.q, h.r);
    const k = `${h.q},${h.r}`;
    const move = interactive && moves.has(k) ? ` data-move="${k}"` : '';
    out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">`;
    if (h.site) out += `<g ${about.get(k)}>${siteArt(h.site, h.color, !!h.burned, h.q, h.r)}</g>`;
    else if (theme().set) out += `<g pointer-events="none">${growthArt(h.terrain, h.q, h.r)}</g>`;
    if (h.owner !== undefined) out += `<g transform="translate(${g.shield[0]} ${g.shield[1]})" data-key="own-${k}-${h.owner}" ${tip(`Held by <b>${esc(s.players[h.owner].name)}</b>`)}><g class="in">${shieldMark(HERO_COLOR[h.owner], 5)}</g></g>`;
    const tokens = [...(h.enemy ? [{ enemyId: h.enemy, revealed: true }] : []), ...(h.garrison ?? [])];
    tokens.forEach((g, i) => {
      const r = h.site ? 10 : 13;
      const tx = -(tokens.length - 1) * (r - 1) + i * (2 * r - 2);
      // Keyed by which copy of the enemy it is, so a token keeps its identity when a neighbour falls.
      const nth = tokens.slice(0, i).filter((o) => o.enemyId === g.enemyId).length;
      out += `<g transform="translate(${tx} ${h.site ? 16 : 3})" data-key="tok-${k}-${g.enemyId}-${nth}" data-enemy="${g.enemyId}" data-state="${g.revealed ? 'up' : 'down'}" ${tip(g.revealed ? enemyCard(g.enemyId) : hiddenTip(g.enemyId))}${move}><g class="in">${enemyToken(g.enemyId, r, g.revealed)}</g></g>`;
    });
    if (h.ruin) {
      const token = h.ruin.revealed ? RUIN[h.ruin.token] : null;
      const label = !token ? '?' : token.kind === 'altar' ? 'altar' : `${token.enemies.length} foes`;
      out += `<g transform="translate(0 18)" data-key="ruin-${k}" data-state="${h.ruin.revealed ? 'up' : 'down'}" ${tip(`<b class="ttitle">Ruins token</b>${line(kw(ruinText(h)))}`)}${move}><rect x="-17" y="-7" width="34" height="12" rx="6" fill="${token?.kind === 'altar' ? manaColor(token.color) : '#f1d36a'}" stroke="#0007"/><text y="2.5" style="font-size:8px;font-weight:700;fill:${token?.kind === 'altar' && token.color !== 'white' ? '#fff' : '#222'}">${label}</text></g>`;
    }
    if (move) {
      const cost = terrainCost(s, s.players[pid!], h.terrain);
      out += `<g class="mcost" transform="translate(0 ${g.costY})"><circle r="6"/><text y="2.9">${cost}</text></g>`;
    }
    out += '</g>';
  }
  s.players.forEach((p) => {
    const [x, y] = px(p.q, p.r);
    const here = s.players.filter((o) => o.q === p.q && o.r === p.r);
    const dx = (here.indexOf(p) - (here.length - 1) / 2) * g.heroGap;
    const k = `${p.q},${p.r}`;
    const move = interactive && moves.has(k) ? ` data-move="${k}"` : '';
    out += `<g transform="translate(${(x + dx).toFixed(1)} ${(y + g.heroY).toFixed(1)})" data-key="hero-${p.id}" data-state="${(x + dx).toFixed(1)},${(y + g.heroY).toFixed(1)}" ${tip(heroTip(s, p))}${move}><g class="in">${p.id === (lead ?? pid) ? `<ellipse class="turnring" cy="${g.ring[0]}" rx="${g.ring[1]}" ry="${g.ring[2]}"/>` : ''}${heroPiece(p.hero, HERO_COLOR[p.id])}</g></g>`;
  });
  return out + '</svg>';
}

// ---------------------------------------------------------------- panels

const chip = (icon: string, text: string, term = '', cls = '', attrs = ''): string =>
  `<span class="chip ${cls}"${term ? ` data-kw="${term}"` : ''}${attrs}>${icon ? iconSvg(icon, 13) : ''}${text}</span>`;
/** Marks a number so that a change in it is animated. `bad` means a rise is bad news; `pop` means it may appear from nothing. */
const watch = (key: string, value: number, flag = ''): string => ` data-watch="${key}" data-v="${value}"${flag ? ` data-${flag}="1"` : ''}`;
/** Keys for a list that may hold the same thing twice: the name plus which copy it is. */
const copies = (ids: string[]): string[] => ids.map((id, i) => `${id}-${ids.slice(0, i).filter((o) => o === id).length}`);
const dice = (s: GameState): string =>
  s.source.map((d, i) => `<span data-key="die-${i}" data-state="${d.color}-${d.takenBy !== null}" ${tip(`<b class="ttitle">${cap(d.color)} die</b>${line(kw(`One of the mana dice in the Source. ${d.takenBy !== null ? 'Already taken this turn.' : `Free to use as ${d.color} mana.`}`))}`)}>${dieSvg(d.color, d.takenBy !== null, 22)}</span>`).join('');
const mana = (rec: Record<string, number>, term: string, key: string): string =>
  Object.entries(rec).filter(([, n]) => n > 0).map(([c, n]) => `<span class="mana" data-kw="${c === 'gold' || c === 'black' ? c : term}"${watch(`${key}-${c}`, n, 'pop')}>${crystalSvg(c)}×${n}</span>`).join(' ') || '<span class="dim">none</span>';

const unitMini = (id: string, key: string, unit?: Player['units'][number]): string =>
  unitFace(id, { cls: 'mini', unit, attrs: `data-key="${key}"${unit ? ` data-state="${unit.spent}-${unit.wounds}"` : ''} ${tip(unitFace(id, { cls: 'big', terms: true, unit }) + unitNotes(id, unit))}` });
const cardMini = (id: string, key: string, note: string): string =>
  cardFace(id, { cls: 'mini', attrs: `data-key="${key}" ${tip(cardFace(id, { cls: 'big', terms: true }) + `<div class="tipnote">${kw(note)}</div>`)}` });

function playerBox(s: GameState, p: Player, current: boolean): string {
  const units = p.units.map((u, i) => unitMini(u.id, `unit-${p.id}-${i}-${u.id}`, u)).join('');
  const w = (name: string, value: number, flag = '') => watch(`p${p.id}-${name}`, value, flag);
  const record = lastTurn[p.id];
  const skills = p.skills.map((k) => `<span class="chip skill${k.flipped ? ' used' : ''}" data-key="skill-${p.id}-${k.id}" data-state="${k.flipped}" ${tip(skillTip(k.id, k.flipped))}>${iconSvg(effectIcon(SKILL_EFFECTS[k.id]), 13)}${esc(SKILL[k.id].name)}</span>`).join('');
  const wounds = [...p.deck, ...p.hand, ...p.discard].filter((id) => id === 'wound').length;
  const tactic = p.tactic ? TACTICS[s.time].find((t) => t.number === p.tactic) : null;
  return `<div class="player${current ? ' cur' : ''}"><div class="phead"><span data-key="portrait-${p.id}" ${tip(heroTip(s, p))}>${heroPortrait(p.hero, HERO_COLOR[p.id], 46)}</span>
    <div class="pname"><b>${esc(p.name)}</b> <span class="dim">${esc(p.hero)}${p.controller === 'ai' ? ' · AI' : ''}</span>${tactic ? `<span class="chip tac" ${tip(`<b class="ttitle">Tactic ${tactic.number}: ${esc(tactic.name)}</b>${line(kw(tactic.effect))}`)}>${tactic.number} ${esc(tactic.name)}</span>` : ''}
    <div class="bar">${chip('fame', `${p.fame}`, 'fame', '', w('fame', p.fame))}${chip('level', `Lv ${p.level}`, 'level', '', w('level', p.level))}${chip('reputation', `${p.reputation > 0 ? '+' : ''}${p.reputation}`, 'reputation', '', w('rep', p.reputation))}${chip('block', `${p.armor}`, 'armor', '', w('armor', p.armor))}${chip('hand', `${p.hand.length}/${p.handLimit}`, 'handLimit', '', w('hand', p.hand.length))}${chip('deck', `${p.deck.length}`, 'discard', '', w('deck', p.deck.length))}${wounds ? chip('wound', `${wounds}`, 'wound', 'bad', w('wounds', wounds, 'bad')) : ''}${chip('unit', `${p.units.length}/${commandTokens(p)}`, 'command', '', w('units', p.units.length))}</div></div>
    <button class="rp" data-replay="${p.id}" ${record && !replay ? '' : 'disabled'} title="${record ? `Watch ${esc(p.name)}'s last turn again` : 'No finished turn to replay yet'}">▶ Replay</button></div>
    ${Object.values(p.crystals).some((n) => n > 0) ? `<div class="bar"><span class="lbl" style="margin-left:0" data-kw="crystal">Crystals</span> ${mana(p.crystals, 'crystal', `c${p.id}`)}</div>` : ''}${skills ? `<div class="bar">${skills}</div>` : ''}${units ? `<div class="minis">${units}</div>` : ''}</div>`;
}

const PHASES = [['ranged', 'Ranged & Siege'], ['block', 'Block'], ['damage', 'Damage'], ['attack', 'Attack']] as const;

function combatBox(s: GameState): string {
  const c = s.combat!;
  const rows = c.enemies.map((e: CombatEnemy) => {
    const def = ENEMY[e.enemyId];
    const attack = enemyAttack(e);
    const abilities = [...enemyAbilities(e), ...(e.siteFortified ? ['walls'] : [])];
    const state = e.defeated ? 'defeated' : e.blocked ? 'blocked' : e.noAttack ? 'not attacking' : e.dealt ? 'damage dealt' : '';
    const live = { armor: enemyArmor(e), attack, abilities, resists: enemyResists(e) as string[] };
    return `<tr class="${e.defeated ? 'gone' : ''}" data-key="cmb-${c.enemies.indexOf(e)}" data-state="${state}" ${tip(enemyCard(e.enemyId, live))}><td>${tokenPic(e.enemyId, 34)} <b>${esc(def.name)}</b>${e.summonedId ? `<br><span class="dim">calls ${esc(ENEMY[e.summonedId].name)}</span>` : ''}${state ? `<br><span class="state">${state}</span>` : ''}</td><td>${attack ? `${ELEMENT[attack.element]}${attack.value}` : '—'}</td><td>${live.armor}</td><td>${[...abilities, ...live.resists.map((r) => `resists ${r}`)].map((a) => kw(a)).join(', ') || '—'}</td><td>${def.fame}</td></tr>`;
  }).join('');
  const pool = (name: string, term: string, rec: Record<string, number>) => { const t = Object.entries(rec).filter(([, n]) => n).map(([el, n]) => `${n}${el === 'physical' ? '' : ' ' + el}`).join(' + '); return t ? chip(term === 'block' ? 'block' : term === 'attack' ? 'attack' : term, `${name} ${t}`, term, 'pool', watch(`pool-${term}`, Object.values(rec).reduce((a, b) => a + b, 0), 'pop')) : ''; };
  const phases = PHASES.map(([k, name]) => `<span class="phase${c.phase === k ? ' on' : ''}"${c.phase === k ? ` data-key="phase-${k}"` : ''}>${name}</span>`).join('<i>›</i>');
  return `<div class="box combat" data-key="combat-box"><h2>Combat${c.nightRules ? ' · night rules' : ''}</h2><div class="phases">${phases}</div><table><tr><th>Enemy</th><th data-kw="attack">Attack</th><th data-kw="armor">Armor</th><th>Traits</th><th data-kw="fame">Fame</th></tr>${rows}</table>
    <div class="bar" style="margin-top:6px">${pool('Ranged', 'ranged', c.points.ranged)}${pool('Siege', 'siege', c.points.siege)}${pool('Attack', 'attack', c.points.melee)}${pool('Block', 'block', c.points.block)}${c.damage ? chip('wound', `Damage to assign ${c.damage.remaining}`, 'wound', 'bad') : ''}</div></div>`;
}

function describeFor(a: Action, s: GameState): string {
  try { return actionText(a, s); } catch { return a.type; }
}

// ---------------------------------------------------------------- rendering

/** Rebuild the screen. Afterwards an AI hero, if it is its turn, acts once `aiDelay` has passed (null: the caller arranges that). */
function render(aiDelay: number | null = 350): void {
  if (aiTimer) clearTimeout(aiTimer);
  if (!document.getElementById('artdefs')) {
    const holder = document.createElement('div');
    holder.id = 'artdefs';
    holder.innerHTML = artDefs();
    document.body.prepend(holder);
  }
  installTips();
  resetTips();
  applyTheme();
  draw();
  refreshTip();
  if (aiDelay !== null) scheduleAi(aiDelay);
}

function scheduleAi(delay: number): void {
  if (aiTimer) clearTimeout(aiTimer);
  if (!game || replay || game.state.phase === 'gameOver') return;
  const pid = currentPlayerId(game.state);
  if (pid !== null && game.state.players[pid].controller === 'ai') aiTimer = setTimeout(aiStep, delay);
}

function draw(): void {
  if (!game) return renderSetup();
  // A replay shows the turn as it was; otherwise the screen shows the game as it stands.
  const s = replay ? (replay.k === 0 ? replay.rec.start : replay.rec.steps[replay.k - 1].state) : game.state;
  if (!replay && s.phase === 'gameOver') return renderGameOver(s);
  const pid = replay ? replay.rec.pid : currentPlayerId(s)!;
  const p = s.players[pid];
  const human = !replay && p.controller === 'human';
  const humans = s.players.filter((x) => x.controller === 'human').length;
  if (human && humans > 1 && viewer !== pid) {
    app().innerHTML = `<div class="cover">${heroStanding(p.hero, HERO_COLOR[p.id], 150)}<h1>Pass the screen to ${esc(p.name)}</h1><button class="primary" id="ready">I'm ${esc(p.name)} — show my turn</button></div>`;
    document.getElementById('ready')!.onclick = () => { viewer = pid; render(); };
    return;
  }
  if (human) viewer = pid;
  // In the tutorial a step that asks for an action offers only that action; a step that explains offers none.
  const step = tutorial && !replay ? TUTORIAL[tutorial.i] : null;
  const legal = human ? game.legal().filter((a) => !step || (step.want ? step.want(a, s) : false)) : [];
  // Whose hand is on screen: the acting human, or the last human to look while an AI moves. Nobody's during a replay.
  const shown = replay ? null : human ? p : viewer !== null ? s.players[viewer] : null;
  handOf = shown?.id ?? null;

  const firstIndex = new Map<string, number>();
  shown?.hand.forEach((id, i) => { if (!firstIndex.has(id)) firstIndex.set(id, i); });
  const cardActs = (i: number) => (human ? legal.filter((a) => (a.type === 'playCard' || a.type === 'rest') && a.handIndex === firstIndex.get(p.hand[i])) : []);
  const hand = shown ? shown.hand.map((id, i) => {
    const usable = human && cardActs(i).length > 0;
    const note = !human ? '' : usable ? 'Click the card to choose how to play it.' : id === 'wound' ? '' : 'Nothing to do with this card right now.';
    return cardFace(id, { cls: `card${selectedCard === i ? ' sel' : ''}${usable ? '' : ' dead'}`, attrs: `data-card="${i}" data-cardid="${id}" data-key="card-${i}" ${tip(cardFace(id, { cls: 'big', terms: true }) + (note ? `<div class="tipnote">${note}</div>` : ''))}` });
  }).join('') : '';
  const selected = human && selectedCard !== null && selectedCard < p.hand.length ? cardActs(selectedCard) : [];
  const others = legal.filter((a) => !['playCard', 'rest', 'move', 'explore'].includes(a.type));
  const button = (a: Action) => `<button data-act="${legal.indexOf(a)}" data-terms${a.type === 'endTurn' ? ' class="primary"' : ''}>${esc(describeFor(a, s))}</button>`;

  const unitKeys = copies(s.offers.units);
  const offers = `<h2 data-kw="unit">Units for hire</h2><div class="minis">${s.offers.units.map((id, i) => unitMini(id, `offer-${unitKeys[i]}`)).join('') || '<span class="dim">none</span>'}</div>
    <h2 data-kw="advanced">Advanced Actions</h2><div class="minis">${s.offers.advanced.map((id) => cardMini(id, `offer-${id}`, 'On offer. Taken when you reach an even Level, or bought in a conquered green city for 6 Influence.')).join('')}</div>
    <h2 data-kw="spell">Spells</h2><div class="minis">${s.offers.spells.map((id) => cardMini(id, `offer-${id}`, 'On offer. Won by conquering a mage tower, or bought at a conquered tower or blue city for 7 Influence and one mana of its colour.')).join('')}</div>`;
  const tactic = p.tactic ? TACTICS[s.time].find((t) => t.number === p.tactic)!.name : '';
  const prompt = replay ? `Replay: ${esc(p.name)}'s last turn`
    : !human ? `${esc(p.name)} is thinking…`
    : s.endOfTurn ? `End of turn: choose your ${p.pending[0].kind === 'levelUp' ? 'level-up' : p.pending[0].kind}`
    : s.phase === 'tactics' ? 'Choose a tactic' : `${esc(p.name)}'s turn${tactic ? ` — ${tactic}` : ''}`;
  const tokens = { ...p.tokens, gold: p.goldTokens, black: p.blackTokens };
  const res = (name: string, value: number, flag = '') => watch(`res-${p.id}-${name}`, value, flag);

  // During a replay the tray holds the controls and the cards played so far, in place of anyone's hand.
  let tray: string;
  if (replay) {
    const { rec, k } = replay;
    const played = rec.steps.slice(0, k).filter((x) => x.cardId).map((x, i, all) => cardFace(x.cardId!, { cls: `card dead${i === all.length - 1 && rec.steps[k - 1]?.cardId ? ' latest' : ''}`, attrs: tip(cardFace(x.cardId!, { cls: 'big', terms: true }) + `<div class="tipnote">${esc(x.text)}</div>`) })).join('');
    const done = k >= rec.steps.length;
    tray = `<div class="res replaybar"><b>Replay</b><span class="chip big">${heroPortrait(p.hero, HERO_COLOR[p.id], 22)} ${esc(p.name)} · Round ${rec.round}</span><span class="chip big">Step ${Math.min(k, rec.steps.length)} of ${rec.steps.length}</span>
      <button data-rp="pause"${done ? ' disabled' : ''}>${replay.paused ? '▶ Resume' : '❚❚ Pause'}</button><button data-rp="next"${done ? ' disabled' : ''}>Next step ▸</button><button data-rp="speed">Speed ${replay.speed}×</button><button data-rp="again">↺ From the start</button><button data-rp="stop" class="primary">Back to the game</button></div>
      <div class="hand played">${played || '<span class="dim">Cards played this turn will gather here.</span>'}</div>`;
  } else {
    tray = `${human ? `<div class="res">${chip('move', `Move ${p.movePoints}`, 'move', 'big', res('move', p.movePoints))}${chip('influence', `Influence ${p.influencePoints}`, 'influence', 'big', res('influence', p.influencePoints))}${p.healPoints ? chip('heal', `Healing ${p.healPoints}`, 'heal', 'big', res('heal', p.healPoints, 'pop')) : ''}<span class="lbl" data-kw="token">Mana</span> ${mana(tokens, 'token', `t${p.id}`)}<span class="lbl" data-kw="crystal">Crystals</span> ${mana(p.crystals, 'crystal', `tc${p.id}`)}</div>` : ''}
      ${selected.length ? `<div class="choices"><b>${esc(CARDS[p.hand[selectedCard!]].name)}</b>${selected.map(button).join('')}</div>` : ''}
      ${shown ? `<div class="hand">${hand || '<span class="dim">No cards in hand.</span>'}</div>` : ''}`;
  }
  const said = caption && (replay || !human) ? `<div class="caption">${heroPortrait(s.players[caption.pid].hero, HERO_COLOR[caption.pid], 24)}<b>${esc(s.players[caption.pid].name)}</b> ${esc(caption.text)}</div>` : '';
  const steps = replay ? replay.rec.steps.slice(0, replay.k).map((x) => x.text).reverse() : log.slice(-40).reverse();

  app().innerHTML = `<div class="layout${replay ? ' replaying' : ''}">
    <div class="topbar"><b class="round" data-kw="round">Round ${s.round} of ${s.totalRounds}</b>${chip(s.time, s.time === 'day' ? 'Day' : 'Night', s.time, s.time)}<span class="source" data-kw="source">Source</span><span class="dice">${dice(s)}</span>${chip('map', `${s.tileStack.length} tiles left`, 'explore', '', watch('tiles', s.tileStack.length))}${s.endAnnouncedBy !== null ? chip('', 'Round ending', 'round', 'bad') : ''}${s.finalTurns !== null ? chip('', 'Final turns', '', 'bad') : ''}<span class="turn">${heroPortrait(p.hero, HERO_COLOR[p.id], 26)} ${prompt}</span>${visualsMenu()}<button id="anim" title="Turn the animations on or off">Animations: ${animationsOn() ? 'on' : 'off'}</button></div>
    <div class="mapwrap${s.time === 'night' ? ' night' : ''}">${mapSvg(s, legal, human, replay ? pid : null)}<div class="mapctl"><button data-zoom="in" title="Zoom in">+</button><button data-zoom="out" title="Zoom out">−</button><button data-zoom="fit" title="Show the whole map">Whole map</button><button data-zoom="hero" title="Follow the hero whose turn it is">Follow hero</button></div>${said}${step ? coach() : ''}</div>
    <div class="tray">${tray}</div>
    <div class="side">
      <div class="box turnbox"><h2>${prompt}</h2>
        ${others.length ? `<div class="actions">${others.map(button).join('')}</div>` : ''}
        ${human && !tutorial ? `<div class="bar" style="margin-top:8px"><button id="undo" ${game.canUndo() ? '' : 'disabled'}>Undo</button><small class="dim">Click a glowing space to move, a dashed outline to explore. Point at anything to see what it is.</small></div>` : ''}
        ${replay ? '<small class="dim">The turn plays back step by step. The game itself has not changed.</small>' : ''}
      </div>
      ${s.combat ? combatBox(s) : ''}
      <div class="box"><h2>Heroes</h2>${s.players.map((x) => playerBox(s, x, x.id === pid)).join('')}</div>
      <div class="box offers">${offers}</div>
      <div class="box"><h2>${replay ? 'This turn so far' : 'Log'}</h2><div class="log">${steps.map(esc).join('<br>')}</div></div>
      ${credit()}
    </div></div>`;

  const act = (a: Action) => { perform(a); };
  app().querySelectorAll<HTMLElement>('[data-act]').forEach((el) => (el.onclick = () => act(legal[Number(el.dataset.act)])));
  app().querySelectorAll<HTMLElement>('[data-card]').forEach((el) => (el.onclick = () => { selectedCard = selectedCard === Number(el.dataset.card) ? null : Number(el.dataset.card); render(); }));
  // A click that ends a drag of the map is not a move.
  app().querySelectorAll<SVGElement>('[data-move]').forEach((el) => (el.onclick = () => { if (!dragged) act(legal.find((a) => a.type === 'move' && `${a.q},${a.r}` === el.dataset.move)!); }));
  const explores = legal.filter((a) => a.type === 'explore');
  app().querySelectorAll<SVGElement>('[data-explore]').forEach((el) => (el.onclick = () => { if (!dragged) act(explores[Number(el.dataset.explore)]); }));
  app().querySelectorAll<HTMLElement>('[data-replay]').forEach((el) => (el.onclick = () => startReplay(Number(el.dataset.replay))));
  app().querySelectorAll<HTMLElement>('[data-rp]').forEach((el) => (el.onclick = () => replayControl(el.dataset.rp!)));
  document.getElementById('anim')!.onclick = () => { setAnimations(!animationsOn()); render(replay ? null : 350); };
  wireVisuals();
  wireMap();
  if (step) wireCoach();
  const undo = document.getElementById('undo');
  if (undo) undo.onclick = () => {
    game!.undo();
    // The step that was taken back is no longer part of the turn.
    if (recording?.steps.length) recording.steps.pop();
    selectedCard = null;
    render();
  };
}

function perform(a: Action): void {
  if (!game || replay) return;
  const before = game.state;
  const pid = currentPlayerId(before)!;
  const text = describeFor(a, before);
  const cardId = 'handIndex' in a ? before.players[pid].hand[a.handIndex] : undefined;
  const fromHand = handOf === pid;
  const snap = capture();
  log.push(`${before.players[pid].name}: ${text}`);
  game.act(a);
  const after = game.state;
  // Undo history is empty exactly when the action just taken was irreversible.
  ais[pid]?.observe(!game.canUndo());
  remember(before, a, after, pid, text, cardId);
  if (tutorial) {
    // The step is done. Some steps then arrange the game for the next one.
    const done = TUTORIAL[tutorial.i];
    if (done.after) {
      const arranged = structuredClone(game.state);
      done.after(arranged);
      game = new Game(arranged);
    }
    tutorial.i = Math.min(tutorial.i + 1, TUTORIAL.length - 1);
  }
  caption = { pid, text };
  selectedCard = null;
  render(null);
  const ms = play(snap, { prev: before, next: game.state, action: a, actor: pid, cardId, fromHand, colors: HERO_COLOR });
  // The next hero waits for the motion to finish; planning a turn would otherwise freeze it half way.
  scheduleAi(Math.max(350, ms));
}

/** Keep the step as part of the acting player's turn, and file the turn once it is over. */
function remember(before: GameState, action: Action, after: GameState, pid: number, text: string, cardId?: string): void {
  if (before.phase !== 'turns') return;
  if (!recording || recording.pid !== pid) recording = { pid, round: before.round, start: before, steps: [], ended: false };
  recording.steps.push({ action, state: after, text, cardId });
  if (action.type === 'endTurn') recording.ended = true;
  const over = !after.endOfTurn && (recording.ended || after.phase !== 'turns' || currentPlayerId(after) !== pid);
  if (over) {
    lastTurn[pid] = recording;
    recording = null;
  }
}

function aiStep(): void {
  if (!game || replay || game.state.phase === 'gameOver') return;
  const pid = currentPlayerId(game.state)!;
  if (game.state.players[pid].controller !== 'ai') return;
  perform(ais[pid].choose(game.state));
}

// ---------------------------------------------------------------- the tutorial

/** The coach's panel: what this step teaches, and either a Next button or the thing to do. */
function coach(): string {
  const i = tutorial!.i;
  const step = TUTORIAL[i];
  const last = i === TUTORIAL.length - 1;
  return `<div class="coach"><span class="n">Tutorial · ${i + 1} of ${TUTORIAL.length}</span><h3>${esc(step.title)}</h3><p>${kw(step.text)}</p>
    <div class="bar">${step.want ? '<span class="do">Do it to go on.</span>' : `<button class="primary" data-tut="next">${last ? 'Finish' : 'Next'}</button>`}${i > 0 && !step.want ? '<button data-tut="back">Back</button>' : ''}<button data-tut="exit">Leave the tutorial</button></div></div>`;
}

/** Light up whatever the step is about, and wire the coach's buttons. */
function wireCoach(): void {
  const step = TUTORIAL[tutorial!.i];
  const lit: Element[] = [];
  if (step.spot) lit.push(...document.querySelectorAll(step.spot));
  if (step.button) lit.push(...[...document.querySelectorAll('[data-act]')].filter((b) => b.textContent!.includes(step.button!)));
  if (step.card) {
    const card = document.querySelector(`.hand .card[data-cardid="${step.card}"]`);
    // Once the card is picked up, the choice of how to play it is what matters.
    const choices = document.querySelector('.choices');
    if (choices) lit.push(choices);
    else if (card) lit.push(card);
  }
  lit.forEach((el) => el.classList.add('spot'));
  app().querySelectorAll<HTMLElement>('[data-tut]').forEach((el) => (el.onclick = () => {
    const what = el.dataset.tut;
    if (what === 'exit' || (what === 'next' && tutorial!.i === TUTORIAL.length - 1)) {
      tutorial = null;
      game = null;
      return render();
    }
    // Back only steps over explanations; an action already taken stays taken.
    if (what === 'back') { if (!TUTORIAL[tutorial!.i - 1].want) tutorial!.i--; }
    else tutorial!.i++;
    selectedCard = null;
    render();
  }));
}

/** Begin the guided playthrough: one hero, a prepared position, and the coach at step one. */
export function startTutorial(): void {
  startGame([{ name: 'Goldyx', hero: 'Goldyx', controller: 'human' }], 5);
  game = new Game(tutorialGame());
  tutorial = { i: 0 };
  viewer = 0;
  render();
}

// ---------------------------------------------------------------- replaying a turn

function startReplay(pid: number): void {
  const rec = lastTurn[pid];
  if (!game || !rec || replay) return;
  if (aiTimer) clearTimeout(aiTimer);
  replay = { rec, k: 0, paused: false, speed: 1, saved: { ...view } };
  view.auto = true;
  caption = null;
  selectedCard = null;
  render(null);
  const p = rec.start.players[pid];
  const ms = announce(`${heroPortrait(p.hero, HERO_COLOR[pid], 34)} Replay: ${esc(p.name)}'s last turn`, 700);
  replayTimer = setTimeout(replayStep, Math.max(700, ms));
}

/** Show the next step of the turn being replayed, then wait for its motion before the one after. */
function replayStep(): void {
  if (replayTimer) clearTimeout(replayTimer);
  if (!replay) return;
  const { rec } = replay;
  if (replay.k >= rec.steps.length) return;
  const prev = replay.k === 0 ? rec.start : rec.steps[replay.k - 1].state;
  const step = rec.steps[replay.k];
  const snap = capture();
  replay.k++;
  caption = { pid: rec.pid, text: step.text };
  render(null);
  const ms = play(snap, { prev, next: step.state, action: step.action, actor: rec.pid, cardId: step.cardId, fromHand: false, colors: HERO_COLOR, replay: true });
  if (!replay.paused && replay.k < rec.steps.length) replayTimer = setTimeout(replayStep, Math.max(800, ms + 200) / replay.speed);
}

function replayControl(what: string): void {
  if (!replay) return;
  if (replayTimer) clearTimeout(replayTimer);
  if (what === 'stop') {
    view = replay.saved;
    replay = null;
    caption = null;
    return render();
  }
  if (what === 'next') { replay.paused = true; return replayStep(); }
  if (what === 'again') { replay.k = 0; replay.paused = false; caption = null; }
  if (what === 'pause') replay.paused = !replay.paused;
  if (what === 'speed') replay.speed = replay.speed === 1 ? 2 : replay.speed === 2 ? 0.5 : 1;
  render(null);
  if (!replay.paused) replayTimer = setTimeout(replayStep, what === 'again' ? 600 : 300);
}

function renderGameOver(s: GameState): void {
  const scores = scoreGame(s).sort((a, b) => b.total - a.total);
  const rows = scores.map((x) => { const p = s.players[x.playerId]; return `<tr><td>${heroPortrait(p.hero, HERO_COLOR[p.id], 30)} ${esc(p.name)}</td><td>${x.fame}</td><td>${x.knowledge}</td><td>${x.loot}</td><td>${x.leader}</td><td>${x.conqueror}</td><td>${x.adventurer}</td><td>${x.beating}</td><td>${x.cities}</td><td>${x.titles}</td><td><b>${x.total}</b></td></tr>`; }).join('');
  const winner = s.players[scores[0].playerId];
  app().innerHTML = `<div class="setup wide">${heroStanding(winner.hero, HERO_COLOR[winner.id], 150)}<h1>${esc(winner.name)} wins</h1><table><tr><th>Hero</th><th>Fame</th><th>Knowledge</th><th>Loot</th><th>Leader</th><th>Conqueror</th><th>Adventurer</th><th>Beating</th><th>Cities</th><th>Titles</th><th>Total</th></tr>${rows}</table><p><button class="primary" id="again">New game</button></p></div>`;
  document.getElementById('again')!.onclick = () => { game = null; render(); };
}

function heroBlurb(hero: string): string {
  const own = deckFor(hero).filter((c) => !BASIC_DECK.includes(c));
  return `<b class="ttitle">${esc(hero)}</b>${line(`Starts with the usual sixteen cards, except for ${own.length === 1 ? 'one' : 'two'} of their own:`)}${own.map((c) => line(`<b>${esc(CARDS[c].name)}</b>`)).join('')}`;
}

/** Where the painted pictures come from; shown wherever they are. */
const credit = (): string => (theme().set
  ? '<p class="credits">Painted artwork from <a href="https://www.wesnoth.org" target="_blank" rel="noopener">The Battle for Wesnoth</a> by its contributors, under GPL v2+ / CC BY-SA 4.0. An unofficial fan project.</p>'
  : '<p class="credits">An unofficial fan project.</p>');

/** The menu that changes the visuals. It can be used at any moment; nothing about the game changes. */
const visualsMenu = (): string =>
  `<select class="visuals" title="Change how the game looks">${THEMES.map((t) => `<option value="${t.id}"${t.id === theme().id ? ' selected' : ''}>Visuals: ${esc(t.name)}</option>`).join('')}</select>`;

function wireVisuals(): void {
  document.querySelectorAll<HTMLSelectElement>('select.visuals').forEach((el) => (el.onchange = () => {
    setTheme(el.value);
    // The map is laid out differently in each look, so the view starts afresh.
    view.auto = true;
    shownBox = null;
    render(replay ? null : 350);
  }));
}

function renderSetup(): void {
  const row = (i: number, hero = HEROES[i]) => `<div class="row" data-row="${i}"><span class="fig" ${tip(heroBlurb(hero))}>${heroStanding(hero, HERO_COLOR[i], 78)}</span><input value="${i === 0 ? 'Player 1' : `Rival ${i}`}" size="12"><select class="hero">${HEROES.map((h) => `<option${h === hero ? ' selected' : ''}>${h}</option>`).join('')}</select><select class="ctl"><option value="human"${i === 0 ? ' selected' : ''}>Human</option><option value="ai"${i > 0 ? ' selected' : ''}>AI</option></select></div>`;
  app().innerHTML = `<div class="setup"><h1>Magic Wonder</h1><p class="dim">A personal-use digital take on Mage Knight: competitive conquest against AI heroes, or pass-and-play on one screen.</p>
    <div class="row">Heroes <select id="count"><option>2</option><option>3</option><option>4</option></select> Rounds <select id="rounds"><option>6</option><option>4</option><option>2</option></select> Seed <input id="seed" size="8" value="${Math.floor(Math.random() * 1e6)}"></div>
    <div class="row">AI <select id="strength"><option value="120">Quick (weaker)</option><option value="320" selected>Thoughtful (a few seconds a turn)</option></select></div>
    <div id="rows">${row(0)}${row(1)}</div><p><button class="primary" id="start">Start game</button> <button id="tutorial">Play the tutorial</button> ${visualsMenu()}</p>${credit()}</div>`;
  wireVisuals();
  document.getElementById('tutorial')!.onclick = startTutorial;
  const count = document.getElementById('count') as HTMLSelectElement;
  const rows = document.getElementById('rows')!;
  count.onchange = () => { rows.innerHTML = Array.from({ length: Number(count.value) }, (_, i) => row(i)).join(''); };
  // Choosing a different hero swaps the figure standing beside the row.
  rows.addEventListener('change', (e) => {
    const sel = e.target as HTMLSelectElement;
    if (!sel.classList.contains('hero')) return;
    const el = sel.closest<HTMLElement>('[data-row]')!;
    el.querySelector('.fig')!.outerHTML = `<span class="fig" ${tip(heroBlurb(sel.value))}>${heroStanding(sel.value, HERO_COLOR[Number(el.dataset.row)], 78)}</span>`;
  });
  document.getElementById('start')!.onclick = () => {
    const players: PlayerSetup[] = [...document.querySelectorAll<HTMLElement>('[data-row]')].map((el) => ({
      name: el.querySelector('input')!.value || 'Hero',
      hero: (el.querySelector('.hero') as HTMLSelectElement).value,
      controller: (el.querySelector('.ctl') as HTMLSelectElement).value as 'human' | 'ai',
    }));
    startGame(players, Number((document.getElementById('seed') as HTMLInputElement).value) || 1, Number((document.getElementById('rounds') as HTMLSelectElement).value), Number((document.getElementById('strength') as HTMLSelectElement).value));
  };
}

export function startGame(players: PlayerSetup[], seed: number, totalRounds = 6, playouts = 120): void {
  game = new Game(createGame({ seed, players, totalRounds }));
  // More playouts make a stronger rival; the time cap keeps a single plan from freezing the page for long.
  const options = { playouts, maxMs: playouts > 200 ? 3000 : 800 };
  ais = Object.fromEntries(players.map((p, i) => [i, p.controller === 'ai' ? new AiHero(options) : null]).filter(([, v]) => v)) as Record<number, AiHero>;
  viewer = null;
  tutorial = null;
  view.auto = true;
  shownBox = null;
  recording = null;
  lastTurn = {};
  replay = null;
  caption = null;
  selectedCard = null;
  log = [];
  render();
}

render();
