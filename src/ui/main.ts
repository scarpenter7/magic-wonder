import { AiHero } from '../ai/ai';
import { HEX, artDefs, crystalSvg, dieSvg, effectIcon, enemyToken, hexArt, iconSvg, manaColor, shieldMark, siteArt } from './art';
import { cardFace, enemyCard, skillTip, unitFace, unitNotes } from './cards';
import { heroPiece, heroPortrait, heroStanding } from './figures';
import { CITY_INFO, GROUP_INFO, SITE_INFO, TERRAIN_INFO, kw } from './glossary';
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

// ---------------------------------------------------------------- map

const SIZE = HEX;
const HERO_COLOR = ['#d9432f', '#3b86d4', '#2f9f4a', '#9a5cd0'];
const px = (q: number, r: number): [number, number] => [SIZE * Math.sqrt(3) * (q + r / 2), SIZE * 1.5 * r];
const corners = (x: number, y: number): string =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return `${(x + SIZE * Math.cos(a)).toFixed(1)},${(y + SIZE * Math.sin(a)).toFixed(1)}`; }).join(' ');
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

const HEX_W = SIZE * Math.sqrt(3);

/** Point the map's window at the right part of the land, and wire up zooming and dragging. */
function applyView(): void {
  const wrap = document.querySelector<HTMLElement>('.mapwrap');
  const svg = document.getElementById('map');
  if (!wrap || !svg) return;
  const aspect = wrap.clientWidth > 0 && wrap.clientHeight > 0 ? wrap.clientWidth / wrap.clientHeight : 1.5;
  const fitW = Math.max(mapBox.w, mapBox.h * aspect);
  if (view.auto) {
    // A small map is shown whole; a large one is shown around the hero whose turn it is.
    const near = Math.max(11 * HEX_W, (7.5 * SIZE * 1.5) * aspect);
    if (fitW <= near * 1.25) view = { auto: true, cx: mapBox.x + mapBox.w / 2, cy: mapBox.y + mapBox.h / 2, w: fitW };
    else view = { auto: true, cx: focus[0], cy: focus[1], w: near };
  }
  view.w = Math.max(4 * HEX_W, Math.min(fitW * 1.1, view.w));
  const h = view.w / aspect;
  const within = (c: number, lo: number, size: number, span: number) => (span >= size ? lo + size / 2 : Math.max(lo + span / 2, Math.min(lo + size - span / 2, c)));
  view.cx = within(view.cx, mapBox.x, mapBox.w, view.w);
  view.cy = within(view.cy, mapBox.y, mapBox.h, h);
  svg.setAttribute('viewBox', `${(view.cx - view.w / 2).toFixed(1)} ${(view.cy - h / 2).toFixed(1)} ${view.w.toFixed(1)} ${h.toFixed(1)}`);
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
  applyView();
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

function mapSvg(s: GameState, legal: Action[], interactive: boolean): string {
  const hexes = Object.values(s.hexes);
  const moves = new Map(legal.filter((a) => a.type === 'move').map((a: any) => [`${a.q},${a.r}`, a]));
  const explores = legal.filter((a) => a.type === 'explore') as Extract<Action, { type: 'explore' }>[];
  const pts = [...hexes.map((h) => px(h.q, h.r)), ...explores.flatMap((e) => slotHexes(e.i, e.j).map(([q, r]) => px(q, r)))];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const box = [Math.min(...xs) - SIZE - 4, Math.min(...ys) - SIZE - 10, Math.max(...xs) - Math.min(...xs) + 2 * SIZE + 8, Math.max(...ys) - Math.min(...ys) + 2 * SIZE + 14];
  const pid = currentPlayerId(s);
  const night = s.time === 'night';
  mapBox = { x: box[0], y: box[1], w: box[2], h: box[3] };
  const lead = s.players[pid ?? viewer ?? 0];
  focus = px(lead.q, lead.r);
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
    out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${hexArt(h.terrain)}${night ? `<polygon points="${corners(0, 0)}" fill="#0a1440" opacity=".34"/>` : ''}</g>`;
  }
  const about = new Map<string, string>();
  for (const h of hexes) {
    const [x, y] = px(h.q, h.r);
    const k = `${h.q},${h.r}`;
    const go = interactive && moves.has(k);
    about.set(k, `${tip(hexTip(s, h))}${go ? ` data-move="${k}"` : ''}`);
    out += `<polygon class="hex${go ? ' go' : ''}" ${about.get(k)} points="${corners(x, y)}"/>`;
  }
  for (const h of hexes) {
    const [x, y] = px(h.q, h.r);
    const k = `${h.q},${h.r}`;
    const move = interactive && moves.has(k) ? ` data-move="${k}"` : '';
    out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">`;
    if (h.site) out += `<g ${about.get(k)}>${siteArt(h.site, h.color, !!h.burned)}</g>`;
    if (h.owner !== undefined) out += `<g transform="translate(-19 -17)" ${tip(`Held by <b>${esc(s.players[h.owner].name)}</b>`)}>${shieldMark(HERO_COLOR[h.owner], 5)}</g>`;
    const tokens = [...(h.enemy ? [{ enemyId: h.enemy, revealed: true }] : []), ...(h.garrison ?? [])];
    tokens.forEach((g, i) => {
      const r = h.site ? 10 : 13;
      const tx = -(tokens.length - 1) * (r - 1) + i * (2 * r - 2);
      out += `<g transform="translate(${tx} ${h.site ? 16 : 3})" ${tip(g.revealed ? enemyCard(g.enemyId) : hiddenTip(g.enemyId))}${move}>${enemyToken(g.enemyId, r, g.revealed)}</g>`;
    });
    if (h.ruin) {
      const token = h.ruin.revealed ? RUIN[h.ruin.token] : null;
      const label = !token ? '?' : token.kind === 'altar' ? 'altar' : `${token.enemies.length} foes`;
      out += `<g transform="translate(0 18)" ${tip(`<b class="ttitle">Ruins token</b>${line(kw(ruinText(h)))}`)}${move}><rect x="-17" y="-7" width="34" height="12" rx="6" fill="${token?.kind === 'altar' ? manaColor(token.color) : '#f1d36a'}" stroke="#0007"/><text y="2.5" style="font-size:8px;font-weight:700;fill:${token?.kind === 'altar' && token.color !== 'white' ? '#fff' : '#222'}">${label}</text></g>`;
    }
    if (move) {
      const cost = terrainCost(s, s.players[pid!], h.terrain);
      out += `<g class="mcost" transform="translate(0 ${-SIZE + 11})"><circle r="6"/><text y="2.9">${cost}</text></g>`;
    }
    out += '</g>';
  }
  s.players.forEach((p) => {
    const [x, y] = px(p.q, p.r);
    const here = s.players.filter((o) => o.q === p.q && o.r === p.r);
    const dx = (here.indexOf(p) - (here.length - 1) / 2) * 17;
    const k = `${p.q},${p.r}`;
    const move = interactive && moves.has(k) ? ` data-move="${k}"` : '';
    out += `<g transform="translate(${(x + dx).toFixed(1)} ${(y + 11).toFixed(1)})" ${tip(heroTip(s, p))}${move}>${p.id === pid ? '<ellipse class="turnring" cy="1" rx="13" ry="5.6"/>' : ''}${heroPiece(p.hero, HERO_COLOR[p.id])}</g>`;
  });
  return out + '</svg>';
}

// ---------------------------------------------------------------- panels

const chip = (icon: string, text: string, term = '', cls = ''): string =>
  `<span class="chip ${cls}"${term ? ` data-kw="${term}"` : ''}>${icon ? iconSvg(icon, 13) : ''}${text}</span>`;
const dice = (s: GameState): string =>
  s.source.map((d) => `<span ${tip(`<b class="ttitle">${cap(d.color)} die</b>${line(kw(`One of the mana dice in the Source. ${d.takenBy !== null ? 'Already taken this turn.' : `Free to use as ${d.color} mana.`}`))}`)}>${dieSvg(d.color, d.takenBy !== null, 22)}</span>`).join('');
const mana = (rec: Record<string, number>, term: string): string =>
  Object.entries(rec).filter(([, n]) => n > 0).map(([c, n]) => `<span class="mana" data-kw="${c === 'gold' || c === 'black' ? c : term}">${crystalSvg(c)}×${n}</span>`).join(' ') || '<span class="dim">none</span>';

const unitMini = (id: string, unit?: Player['units'][number]): string =>
  unitFace(id, { cls: 'mini', unit, attrs: tip(unitFace(id, { cls: 'big', terms: true, unit }) + unitNotes(id, unit)) });
const cardMini = (id: string, note: string): string =>
  cardFace(id, { cls: 'mini', attrs: tip(cardFace(id, { cls: 'big', terms: true }) + `<div class="tipnote">${kw(note)}</div>`) });

function playerBox(s: GameState, p: Player, current: boolean): string {
  const units = p.units.map((u) => unitMini(u.id, u)).join('');
  const skills = p.skills.map((k) => `<span class="chip skill${k.flipped ? ' used' : ''}" ${tip(skillTip(k.id, k.flipped))}>${iconSvg(effectIcon(SKILL_EFFECTS[k.id]), 13)}${esc(SKILL[k.id].name)}</span>`).join('');
  const wounds = [...p.deck, ...p.hand, ...p.discard].filter((id) => id === 'wound').length;
  const tactic = p.tactic ? TACTICS[s.time].find((t) => t.number === p.tactic) : null;
  return `<div class="player${current ? ' cur' : ''}"><div class="phead"><span ${tip(heroTip(s, p))}>${heroPortrait(p.hero, HERO_COLOR[p.id], 46)}</span>
    <div class="pname"><b>${esc(p.name)}</b> <span class="dim">${esc(p.hero)}${p.controller === 'ai' ? ' · AI' : ''}</span>${tactic ? `<span class="chip tac" ${tip(`<b class="ttitle">Tactic ${tactic.number}: ${esc(tactic.name)}</b>${line(kw(tactic.effect))}`)}>${tactic.number} ${esc(tactic.name)}</span>` : ''}
    <div class="bar">${chip('fame', `${p.fame}`, 'fame')}${chip('level', `Lv ${p.level}`, 'level')}${chip('reputation', `${p.reputation > 0 ? '+' : ''}${p.reputation}`, 'reputation')}${chip('block', `${p.armor}`, 'armor')}${chip('hand', `${p.hand.length}/${p.handLimit}`, 'handLimit')}${chip('deck', `${p.deck.length}`, 'discard')}${wounds ? chip('wound', `${wounds}`, 'wound', 'bad') : ''}${chip('unit', `${p.units.length}/${commandTokens(p)}`, 'command')}</div></div></div>
    ${Object.values(p.crystals).some((n) => n > 0) ? `<div class="bar"><span class="lbl" style="margin-left:0" data-kw="crystal">Crystals</span> ${mana(p.crystals, 'crystal')}</div>` : ''}${skills ? `<div class="bar">${skills}</div>` : ''}${units ? `<div class="minis">${units}</div>` : ''}</div>`;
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
    return `<tr class="${e.defeated ? 'gone' : ''}" ${tip(enemyCard(e.enemyId, live))}><td>${tokenPic(e.enemyId, 34)} <b>${esc(def.name)}</b>${e.summonedId ? `<br><span class="dim">calls ${esc(ENEMY[e.summonedId].name)}</span>` : ''}${state ? `<br><span class="state">${state}</span>` : ''}</td><td>${attack ? `${ELEMENT[attack.element]}${attack.value}` : '—'}</td><td>${live.armor}</td><td>${[...abilities, ...live.resists.map((r) => `resists ${r}`)].map((a) => kw(a)).join(', ') || '—'}</td><td>${def.fame}</td></tr>`;
  }).join('');
  const pool = (name: string, term: string, rec: Record<string, number>) => { const t = Object.entries(rec).filter(([, n]) => n).map(([el, n]) => `${n}${el === 'physical' ? '' : ' ' + el}`).join(' + '); return t ? chip(term === 'block' ? 'block' : term === 'attack' ? 'attack' : term, `${name} ${t}`, term, 'pool') : ''; };
  const phases = PHASES.map(([k, name]) => `<span class="phase${c.phase === k ? ' on' : ''}">${name}</span>`).join('<i>›</i>');
  return `<div class="box combat"><h2>Combat${c.nightRules ? ' · night rules' : ''}</h2><div class="phases">${phases}</div><table><tr><th>Enemy</th><th data-kw="attack">Attack</th><th data-kw="armor">Armor</th><th>Traits</th><th data-kw="fame">Fame</th></tr>${rows}</table>
    <div class="bar" style="margin-top:6px">${pool('Ranged', 'ranged', c.points.ranged)}${pool('Siege', 'siege', c.points.siege)}${pool('Attack', 'attack', c.points.melee)}${pool('Block', 'block', c.points.block)}${c.damage ? chip('wound', `Damage to assign ${c.damage.remaining}`, 'wound', 'bad') : ''}</div></div>`;
}

function describeFor(a: Action, s: GameState): string {
  try { return actionText(a, s); } catch { return a.type; }
}

// ---------------------------------------------------------------- rendering

function render(): void {
  if (aiTimer) clearTimeout(aiTimer);
  if (!document.getElementById('artdefs')) {
    const holder = document.createElement('div');
    holder.id = 'artdefs';
    holder.innerHTML = artDefs();
    document.body.prepend(holder);
  }
  installTips();
  resetTips();
  draw();
  refreshTip();
}

function draw(): void {
  if (!game) return renderSetup();
  const s = game.state;
  if (s.phase === 'gameOver') return renderGameOver(s);
  const pid = currentPlayerId(s)!;
  const p = s.players[pid];
  const human = p.controller === 'human';
  const humans = s.players.filter((x) => x.controller === 'human').length;
  if (human && humans > 1 && viewer !== pid) {
    app().innerHTML = `<div class="cover">${heroStanding(p.hero, HERO_COLOR[p.id], 150)}<h1>Pass the screen to ${esc(p.name)}</h1><button class="primary" id="ready">I'm ${esc(p.name)} — show my turn</button></div>`;
    document.getElementById('ready')!.onclick = () => { viewer = pid; render(); };
    return;
  }
  if (human) viewer = pid;
  const legal = human ? game.legal() : [];
  // Whose hand is on screen: the acting human, or the last human to look while an AI moves.
  const shown = human ? p : viewer !== null ? s.players[viewer] : null;

  const firstIndex = new Map<string, number>();
  shown?.hand.forEach((id, i) => { if (!firstIndex.has(id)) firstIndex.set(id, i); });
  const cardActs = (i: number) => (human ? legal.filter((a) => (a.type === 'playCard' || a.type === 'rest') && a.handIndex === firstIndex.get(p.hand[i])) : []);
  const hand = shown ? shown.hand.map((id, i) => {
    const usable = human && cardActs(i).length > 0;
    const note = !human ? '' : usable ? 'Click the card to choose how to play it.' : id === 'wound' ? '' : 'Nothing to do with this card right now.';
    return cardFace(id, { cls: `card${selectedCard === i ? ' sel' : ''}${usable ? '' : ' dead'}`, attrs: `data-card="${i}" ${tip(cardFace(id, { cls: 'big', terms: true }) + (note ? `<div class="tipnote">${note}</div>` : ''))}` });
  }).join('') : '';
  const selected = human && selectedCard !== null && selectedCard < p.hand.length ? cardActs(selectedCard) : [];
  const others = legal.filter((a) => !['playCard', 'rest', 'move', 'explore'].includes(a.type));
  const button = (a: Action) => `<button data-act="${legal.indexOf(a)}" data-terms${a.type === 'endTurn' ? ' class="primary"' : ''}>${esc(describeFor(a, s))}</button>`;

  const offers = `<h2 data-kw="unit">Units for hire</h2><div class="minis">${s.offers.units.map((id) => unitMini(id)).join('') || '<span class="dim">none</span>'}</div>
    <h2 data-kw="advanced">Advanced Actions</h2><div class="minis">${s.offers.advanced.map((id) => cardMini(id, 'On offer. Taken when you reach an even Level, or bought in a conquered green city for 6 Influence.')).join('')}</div>
    <h2 data-kw="spell">Spells</h2><div class="minis">${s.offers.spells.map((id) => cardMini(id, 'On offer. Won by conquering a mage tower, or bought at a conquered tower or blue city for 7 Influence and one mana of its colour.')).join('')}</div>`;
  const tactic = p.tactic ? TACTICS[s.time].find((t) => t.number === p.tactic)!.name : '';
  const prompt = !human ? `${esc(p.name)} is thinking…`
    : s.endOfTurn ? `End of turn: choose your ${p.pending[0].kind === 'levelUp' ? 'level-up' : p.pending[0].kind}`
    : s.phase === 'tactics' ? 'Choose a tactic' : `${esc(p.name)}'s turn${tactic ? ` — ${tactic}` : ''}`;
  const tokens = { ...p.tokens, gold: p.goldTokens, black: p.blackTokens };

  app().innerHTML = `<div class="layout">
    <div class="topbar"><b class="round" data-kw="round">Round ${s.round} of ${s.totalRounds}</b>${chip(s.time, s.time === 'day' ? 'Day' : 'Night', s.time, s.time)}<span class="source" data-kw="source">Source</span><span class="dice">${dice(s)}</span>${chip('map', `${s.tileStack.length} tiles left`, 'explore')}${s.endAnnouncedBy !== null ? chip('', 'Round ending', 'round', 'bad') : ''}${s.finalTurns !== null ? chip('', 'Final turns', '', 'bad') : ''}<span class="turn">${heroPortrait(p.hero, HERO_COLOR[p.id], 26)} ${prompt}</span></div>
    <div class="mapwrap${s.time === 'night' ? ' night' : ''}">${mapSvg(s, legal, human)}<div class="mapctl"><button data-zoom="in" title="Zoom in">+</button><button data-zoom="out" title="Zoom out">−</button><button data-zoom="fit" title="Show the whole map">Whole map</button><button data-zoom="hero" title="Follow the hero whose turn it is">Follow hero</button></div></div>
    <div class="tray">${human ? `<div class="res">${chip('move', `Move ${p.movePoints}`, 'move', 'big')}${chip('influence', `Influence ${p.influencePoints}`, 'influence', 'big')}${p.healPoints ? chip('heal', `Healing ${p.healPoints}`, 'heal', 'big') : ''}<span class="lbl" data-kw="token">Mana</span> ${mana(tokens, 'token')}<span class="lbl" data-kw="crystal">Crystals</span> ${mana(p.crystals, 'crystal')}</div>` : ''}
      ${selected.length ? `<div class="choices"><b>${esc(CARDS[p.hand[selectedCard!]].name)}</b>${selected.map(button).join('')}</div>` : ''}
      ${shown ? `<div class="hand">${hand || '<span class="dim">No cards in hand.</span>'}</div>` : ''}</div>
    <div class="side">
      <div class="box turnbox"><h2>${prompt}</h2>
        ${others.length ? `<div class="actions">${others.map(button).join('')}</div>` : ''}
        ${human ? `<div class="bar" style="margin-top:8px"><button id="undo" ${game.canUndo() ? '' : 'disabled'}>Undo</button><small class="dim">Click a glowing space to move, a dashed outline to explore. Point at anything to see what it is.</small></div>` : ''}
      </div>
      ${s.combat ? combatBox(s) : ''}
      <div class="box"><h2>Heroes</h2>${s.players.map((x) => playerBox(s, x, x.id === pid)).join('')}</div>
      <div class="box offers">${offers}</div>
      <div class="box"><h2>Log</h2><div class="log">${log.slice(-40).reverse().map(esc).join('<br>')}</div></div>
    </div></div>`;

  const act = (a: Action) => { perform(a); };
  app().querySelectorAll<HTMLElement>('[data-act]').forEach((el) => (el.onclick = () => act(legal[Number(el.dataset.act)])));
  app().querySelectorAll<HTMLElement>('[data-card]').forEach((el) => (el.onclick = () => { selectedCard = selectedCard === Number(el.dataset.card) ? null : Number(el.dataset.card); render(); }));
  // A click that ends a drag of the map is not a move.
  app().querySelectorAll<SVGElement>('[data-move]').forEach((el) => (el.onclick = () => { if (!dragged) act(legal.find((a) => a.type === 'move' && `${a.q},${a.r}` === el.dataset.move)!); }));
  const explores = legal.filter((a) => a.type === 'explore');
  app().querySelectorAll<SVGElement>('[data-explore]').forEach((el) => (el.onclick = () => { if (!dragged) act(explores[Number(el.dataset.explore)]); }));
  wireMap();
  const undo = document.getElementById('undo');
  if (undo) undo.onclick = () => { game!.undo(); selectedCard = null; render(); };

  if (!human) aiTimer = setTimeout(aiStep, 350);
}

function perform(a: Action): void {
  if (!game) return;
  const s = game.state;
  const pid = currentPlayerId(s)!;
  log.push(`${s.players[pid].name}: ${describeFor(a, s)}`);
  game.act(a);
  // Undo history is empty exactly when the action just taken was irreversible.
  ais[pid]?.observe(!game.canUndo());
  selectedCard = null;
  render();
}

function aiStep(): void {
  if (!game || game.state.phase === 'gameOver') return;
  const pid = currentPlayerId(game.state)!;
  if (game.state.players[pid].controller !== 'ai') return;
  perform(ais[pid].choose(game.state));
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

function renderSetup(): void {
  const row = (i: number, hero = HEROES[i]) => `<div class="row" data-row="${i}"><span class="fig" ${tip(heroBlurb(hero))}>${heroStanding(hero, HERO_COLOR[i], 78)}</span><input value="${i === 0 ? 'Player 1' : `Rival ${i}`}" size="12"><select class="hero">${HEROES.map((h) => `<option${h === hero ? ' selected' : ''}>${h}</option>`).join('')}</select><select class="ctl"><option value="human"${i === 0 ? ' selected' : ''}>Human</option><option value="ai"${i > 0 ? ' selected' : ''}>AI</option></select></div>`;
  app().innerHTML = `<div class="setup"><h1>Magic Wonder</h1><p class="dim">A personal-use digital take on Mage Knight: competitive conquest against AI heroes, or pass-and-play on one screen.</p>
    <div class="row">Heroes <select id="count"><option>2</option><option>3</option><option>4</option></select> Rounds <select id="rounds"><option>6</option><option>4</option><option>2</option></select> Seed <input id="seed" size="8" value="${Math.floor(Math.random() * 1e6)}"></div>
    <div class="row">AI <select id="strength"><option value="120">Quick (weaker)</option><option value="320" selected>Thoughtful (a few seconds a turn)</option></select></div>
    <div id="rows">${row(0)}${row(1)}</div><p><button class="primary" id="start">Start game</button></p></div>`;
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
  view.auto = true;
  selectedCard = null;
  log = [];
  render();
}

render();
