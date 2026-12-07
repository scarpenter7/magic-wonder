import { ENEMY, type Effect, type EnemyGroup, type Site, type Terrain } from '../engine';
import { cardArtDefs } from './cardart';
import { PROP_DEFS, extraOf, faceOf, fitted, groundArt, picture, pictureDefs, pictureSvg, sitePicture } from './painted';
import { artSet, theme } from './theme';
import { enemyBust } from './figures';

/**
 * All of the game's artwork, drawn as SVG. Everything here is original: stylised terrain, site and
 * enemy tokens and card symbols. Characters are in figures.ts and card pictures in cardart.ts.
 * Nothing is copied from the board game's art.
 */

/** The size of a drawn, pointy-topped map space: centre to corner. Painted spaces are regular and flat-topped, 72 wide and 62.4 tall. */
const POINTY = 34;
const pointyPoints = (r: number): string =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return `${(r * Math.cos(a)).toFixed(1)},${(r * Math.sin(a)).toFixed(1)}`; }).join(' ');
/** The outline of a map space in the layout of the theme in use, centred on (0,0). */
export const spaceOutline = (): string => (theme().layout === 'flat' ? hexPoints(36) : pointyPoints(POINTY));
const MANA = { red: '#c9432f', blue: '#3b78c4', green: '#3f9a4d', white: '#f5f1e4', gold: '#e2b33a', black: '#2a2730' } as const;
export const manaColor = (c: string): string => MANA[c as keyof typeof MANA] ?? '#888';

/** The outline of a regular flat-topped space, r from centre to corner. */
export const hexPoints = (r: number): string => {
  const h = (r * Math.sqrt(3)) / 2;
  return [[r, 0], [r / 2, h], [-r / 2, h], [-r, 0], [-r / 2, -h], [r / 2, -h]].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
};

const tree = (x: number, y: number, s = 1): string =>
  `<g transform="translate(${x} ${y}) scale(${s})"><rect x="-1" y="6" width="2" height="4" fill="#5a3d24"/><path d="M0-9 6 0H-6Z" fill="#2f6a38"/><path d="M0-4 7 6H-7Z" fill="#2a5e33"/><path d="M0-9 2-5H-2Z" fill="#6fb574" opacity=".7"/></g>`;
const bush = (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r="5" fill="#3d7a45"/><circle cx="${x + 4}" cy="${y + 2}" r="4" fill="#356f3c"/><circle cx="${x - 1.5}" cy="${y - 1.5}" r="1.6" fill="#6fb574" opacity=".7"/>`;
const tuft = (x: number, y: number): string => `<path d="M${x} ${y}l-2-5M${x} ${y}l0-7M${x} ${y}l2-5" stroke="#6f9d43" stroke-width="1.2" stroke-linecap="round" fill="none"/>`;
const peak = (x: number, y: number, s: number): string =>
  `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-16 14 10H-14Z" fill="#70737d"/><path d="M0-16 14 10H2Z" fill="#5a5d67"/><path d="M0-16 5-7 2-9 0-5-3-9-5-7Z" fill="#f4f6f9"/></g>`;
const reed = (x: number, y: number): string => `<path d="M${x} ${y}v-9M${x + 3} ${y}v-7" stroke="#3d4a2c" stroke-width="1.2" stroke-linecap="round"/><ellipse cx="${x}" cy="${y - 10}" rx="1.2" ry="2.4" fill="#5a3d24"/>`;

const TERRAIN_ART: Record<Terrain, { base: string; art: string }> = {
  plains: { base: 'url(#g-plains)', art: '<ellipse cx="-12" cy="10" rx="13" ry="6" fill="#b9d985" opacity=".7"/><ellipse cx="14" cy="-8" rx="12" ry="5" fill="#d3e7a0" opacity=".6"/><path d="M-30 22Q-8 10 4 16T32 6" stroke="#cdb98a" stroke-width="2.4" fill="none" opacity=".55" stroke-linecap="round"/>' + [[-16, 2], [10, -12], [14, 14], [-6, 20], [-20, -16], [0, -22]].map(([x, y]) => tuft(x, y)).join('') + '<circle cx="6" cy="2" r="1.2" fill="#f7e27a"/><circle cx="-12" cy="-6" r="1.2" fill="#f4f1ea"/><circle cx="18" cy="-2" r="1.2" fill="#e99"/>' },
  hills: { base: 'url(#g-hills)', art: '<path d="M-34 14Q-18-14-2 14Z" fill="#c2a565" stroke="#9c8247" stroke-width="1"/><path d="M-6 20Q12-12 34 20Z" fill="#b89a58" stroke="#93793f" stroke-width="1"/><path d="M-20-8Q-8-26 6-8Z" fill="#cdb273" stroke="#a48a4e" stroke-width="1"/><path d="M-22 8q4-6 9-7M8 12q5-8 11-8M-12-12q3-5 7-6" stroke="#f0dfa8" stroke-width="1.2" fill="none" stroke-linecap="round"/><path d="M-30 20Q-20 8-8 20ZM10 26Q20 14 30 24Z" fill="#b08f4e" opacity=".6"/>' + tuft(-24, -14) + tuft(22, -14) + tuft(2, 24) },
  forest: { base: 'url(#g-forest)', art: '<ellipse cx="-4" cy="14" rx="20" ry="8" fill="#2a5a30" opacity=".6"/>' + bush(-26, -2) + bush(24, 10) + bush(8, -26) + tree(-16, -12, 1.1) + tree(4, -18, 1) + tree(18, -6, 1.15) + tree(-20, 10, 1) + tree(-2, 2, 1.3) + tree(14, 16, 1.05) + tree(-8, 22, 0.9) },
  wasteland: { base: 'url(#g-waste)', art: '<path d="M-26-10l10 6 6-8 9 10 12-4M-22 14l12-6 8 8 14-10 8 6M-4-24l4 10-6 8" stroke="#6b4f38" stroke-width="1.2" fill="none" stroke-linejoin="round"/><ellipse cx="-12" cy="4" rx="5" ry="3" fill="#7d6149"/><ellipse cx="14" cy="-12" rx="4" ry="2.5" fill="#7d6149"/><ellipse cx="8" cy="18" rx="3.5" ry="2" fill="#86694f"/><path d="M18 12V0M18 4l-5-5M18 2l5-4M18 7l4-2" stroke="#4a3626" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M-20-16l3-3 4 2 1 4-5 2Z" fill="#9a7d62" stroke="#6b4f38" stroke-width=".7"/>' },
  desert: { base: 'url(#g-desert)', art: '<path d="M-34-12q12-10 24 0t24 0t24 0M-34 4q12-10 24 0t24 0t24 0M-34 20q12-10 24 0t24 0t24 0" stroke="#d2b860" stroke-width="1.6" fill="none"/><path d="M-34-4q12-8 24 0t24 0t24 0M-34 12q12-8 24 0t24 0t24 0" stroke="#f7ecb8" stroke-width="1" fill="none"/><path d="M12 6v-12M12-1h-4v-4M12-3h4v-3" stroke="#5f8a4a" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="-14" cy="14" rx="5" ry="2.4" fill="#cdb46a"/><ellipse cx="-13" cy="13.2" rx="3.4" ry="1.6" fill="#e9d79a"/>' },
  swamp: { base: 'url(#g-swamp)', art: '<ellipse cx="-10" cy="-10" rx="12" ry="6" fill="#4f7780" opacity=".75"/><ellipse cx="12" cy="10" rx="14" ry="7" fill="#4f7780" opacity=".75"/><ellipse cx="-16" cy="16" rx="8" ry="4" fill="#4f7780" opacity=".6"/><path d="M-16-11h10M6 9h12" stroke="#a9c9c9" stroke-width=".8" opacity=".7"/><ellipse cx="16" cy="12" rx="3.4" ry="1.8" fill="#6fa05a"/><ellipse cx="-6" cy="-9" rx="2.8" ry="1.5" fill="#6fa05a"/><path d="M-22-18v-9M-22-23l-4-3M-22-21l4-3" stroke="#3a3324" stroke-width="1.5" fill="none" stroke-linecap="round"/>' + reed(8, -8) + reed(-20, 4) + reed(22, 22) + reed(-2, 24) },
  lake: { base: 'url(#g-lake)', art: '<ellipse cx="0" cy="0" rx="24" ry="20" fill="#3f84c4" opacity=".45"/><ellipse cx="-6" cy="-6" rx="12" ry="7" fill="#a9d8f5" opacity=".35"/><path d="M-22-12q5-4 10 0t10 0M-4 2q5-4 10 0t10 0M-24 14q5-4 10 0t10 0M4-22q4-3 8 0t8 0M2 22q4-3 8 0t8 0" stroke="#e8f4fb" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".75"/>' },
  mountain: { base: 'url(#g-mount)', art: '<path d="M-34 24Q-20 10-6 22T34 18V34H-34Z" fill="#676a74"/>' + peak(-14, 2, 1.05) + peak(13, 4, 0.95) + peak(0, 8, 1.6) },
};

// ---------------------------------------------------------------- sites

const SITE_ART: Record<Site, string> = {
  portal: '<ellipse cx="0" cy="0" rx="13" ry="13" fill="url(#g-portal)"/><circle r="12" fill="none" stroke="#6b6f7a" stroke-width="5" stroke-dasharray="5.3 2.2"/><circle r="12" fill="none" stroke="#c9ccd6" stroke-width="1.5" stroke-dasharray="5.3 2.2" stroke-dashoffset="1"/>',
  village: '<path d="M-14 6v-9l7-6 7 6v9Z" fill="#efe1c2" stroke="#6d5335"/><path d="M-16-2l9-8 9 8" fill="none" stroke="#a8452f" stroke-width="3" stroke-linejoin="round"/><path d="M1 8v-7l6-5 6 5v7Z" fill="#f4e9cf" stroke="#6d5335"/><path d="M-1 2l8-7 8 7" fill="none" stroke="#b9553a" stroke-width="2.6" stroke-linejoin="round"/><rect x="-9" y="0" width="4" height="6" fill="#6d5335"/><rect x="5" y="3" width="3" height="5" fill="#6d5335"/>',
  monastery: '<path d="M-13 8v-11h18v11Z" fill="#efe6d2" stroke="#6d5335"/><path d="M-15-3l11-7 11 7Z" fill="#a8452f" stroke="#6d5335"/><rect x="5" y="-12" width="8" height="20" fill="#f5eedd" stroke="#6d5335"/><path d="M4-12l5-8 5 8Z" fill="#8d3826" stroke="#6d5335"/><path d="M-7 8v-5a3 3 0 0 1 6 0v5Z" fill="#6d5335"/><rect x="7.5" y="-7" width="3" height="5" rx="1.5" fill="#6d5335"/>',
  glade: '<circle r="13" fill="url(#g-glade)"/>' + Array.from({ length: 8 }, (_, i) => { const a = (i * Math.PI) / 4; return `<ellipse cx="${(11 * Math.cos(a)).toFixed(1)}" cy="${(11 * Math.sin(a)).toFixed(1)}" rx="2.2" ry="2.8" fill="#e9e6f2" stroke="#7b7690" stroke-width=".8"/>`; }).join('') + '<path d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" fill="#fff"/>',
  mine: '<path d="M-15 9Q-14-10 0-11T15 9Z" fill="#8a7458" stroke="#4d3d2a"/><path d="M-7 9v-7a7 7 0 0 1 14 0v7Z" fill="#231a12"/><path d="M-9 9v-8M9 9v-8M-10 1h20" stroke="#b08a52" stroke-width="2"/><path d="M11-13l5 6-5 8-5-8Z" fill="var(--c,#bbb)" stroke="#fff" stroke-width="1"/><path d="M6-7h10" stroke="#fff" stroke-width=".8" opacity=".8"/>',
  keep: '<path d="M-10 10V-2h20v12Z" fill="#b9bcc4" stroke="#4a4d57"/><path d="M-16 10V-9h3v2h2v-2h3v19ZM8 10V-9h3v2h2v-2h3v19Z" fill="#cfd2d9" stroke="#4a4d57"/><path d="M-10-2v-3h3v2h3v-2h3v2h3v-2h3v2h2v3" fill="#b9bcc4" stroke="#4a4d57"/><path d="M-3 10V4a3 3 0 0 1 6 0v6Z" fill="#4a3320"/><path d="M-12-9v-6l5 2-5 2" fill="#c9432f" stroke="#4a4d57" stroke-width=".8"/>',
  mageTower: '<path d="M-5 10 -4-8h8l1 18Z" fill="#cfc8dc" stroke="#463a5c"/><path d="M-7-8 0-22 7-8Z" fill="#7d55b3" stroke="#463a5c"/><path d="M-8-3h16v-3h-16Z" fill="#b9b1c9" stroke="#463a5c"/><rect x="-1.5" y="-2" width="3" height="5" rx="1.5" fill="#463a5c"/><path d="M-2 10V6a2 2 0 0 1 4 0v4Z" fill="#463a5c"/><path d="M9-18l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1Z" fill="#ffe680"/>',
  den: '<path d="M-16 9Q-15-9-2-11T16 9Z" fill="#9a8a6a" stroke="#4d432e"/><path d="M-8 9Q-9-3 0-4T8 9Z" fill="#17120c"/><circle cx="-2.5" cy="3" r="1.1" fill="#f3d34a"/><circle cx="2.5" cy="3" r="1.1" fill="#f3d34a"/>',
  spawningGrounds: '<path d="M-17 9Q-16-7-6-9T4 9Z" fill="#9a8a6a" stroke="#4d432e"/><path d="M-2 9Q-1-11 8-12T17 9Z" fill="#a8977a" stroke="#4d432e"/><path d="M-12 9Q-12 0-7-1T-2 9ZM4 9Q4-3 9-4T14 9Z" fill="#17120c"/><ellipse cx="-13" cy="10" rx="2" ry="2.6" fill="#f1ead8" stroke="#4d432e" stroke-width=".7"/><ellipse cx="0" cy="11" rx="2" ry="2.6" fill="#f1ead8" stroke="#4d432e" stroke-width=".7"/>',
  dungeon: '<path d="M-11 10V-8h22v18Z" fill="#8f929b" stroke="#3d4049"/><path d="M-7 10V-4h14v14Z" fill="#15131a"/><path d="M-7 10h14M-5 6h10M-3 2h6" stroke="#6d7079" stroke-width="2"/><path d="M-13-8h26l-3-4h-20Z" fill="#a9acb5" stroke="#3d4049"/>',
  tomb: '<path d="M-14 10-10-10-6 10ZM6 10 10-10 14 10Z" fill="#d9d2bd" stroke="#5a5340"/><path d="M-9-2h18v-4h-18Z" fill="#c8c0a8" stroke="#5a5340"/><path d="M-4 10V2h8v8Z" fill="#221d14"/><path d="M-10-10l0 0M10-10" stroke="#5a5340"/><circle cx="0" cy="-10" r="2.2" fill="#e2b33a" stroke="#5a5340" stroke-width=".8"/>',
  ruins: '<path d="M-16 10h32v-3h-32Z" fill="#cfc9b6" stroke="#5a5340"/><path d="M-13 7v-15h5v15ZM-2 7v-9l5-2v11ZM9 7v-5h4v5Z" fill="#e3ddca" stroke="#5a5340"/><path d="M-14-8h7v-3h-7Z" fill="#cfc9b6" stroke="#5a5340"/><path d="M5-9l6-3 2 3-5 3Z" fill="#d6d0bd" stroke="#5a5340"/>',
  city: '<path d="M-18 11V0h36v11Z" fill="#c9ccd3" stroke="#43464f"/><path d="M-18 0v-3h4v2h4v-2h4v2h4v-2h4v2h4v-2h4v2h4v-2h4v3" fill="#c9ccd3" stroke="#43464f"/><path d="M-13-1v-8h7v8ZM6-1v-8h7v8Z" fill="#e5e2d8" stroke="#43464f"/><path d="M-14-9l4.5-6 4.5 6ZM5-9l4.5-6 4.5 6Z" fill="var(--c,#999)" stroke="#43464f"/><path d="M-4-1v-13h8v13Z" fill="#f1eee4" stroke="#43464f"/><path d="M-5-14 0-22 5-14Z" fill="var(--c,#999)" stroke="#43464f"/><path d="M-3 11V5a3 3 0 0 1 6 0v6Z" fill="#43301e"/>',
};

// ---------------------------------------------------------------- enemies, heroes, symbols

const ENEMY_ART: Record<EnemyGroup, string> = {
  // tusked brute
  orc: '<path d="M-6-5Q0-10 6-5L7 3Q0 9-7 3Z"/><path d="M-5 3l-1-5 3 3ZM5 3l1-5-3 3Z" fill="#fff"/>',
  // helmet
  keep: '<path d="M-7 5V-1a7 7 0 0 1 14 0v6h-4V0h-6v5Z"/><path d="M-1-9h2v4h-2Z"/>',
  // pointed hat with star
  mageTower: '<path d="M0-9 5 4H-5Z"/><path d="M-8 4h16l-2 3h-12Z"/>',
  // claw marks
  dungeon: '<path d="M-6-7q1 8-2 13M0-8q1 9-1 15M6-7q1 8-1 13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>',
  // crown
  city: '<path d="M-8 5V-5l4 4 4-6 4 6 4-4V5Z"/>',
  // horned drake head, from above
  draconum: '<path d="M0 8Q-7 3-5-4L-8-9-2-6Q0-8 2-6L8-9 5-4Q7 3 0 8Z"/><circle cx="-2.4" cy="-1" r="1" fill="#fff"/><circle cx="2.4" cy="-1" r="1" fill="#fff"/>',
};

const ICONS: Record<string, string> = {
  // The marks of buttons that have no painted icon yet (G123): each is replaced by the set's `icon-<name>` when it
  // is painted (G124), since `iconSvg` looks for that first.
  drawpile: '<rect x="5" y="3" width="13" height="17" rx="2" opacity=".5"/><rect x="7" y="5" width="13" height="17" rx="2"/>',
  discardpile: '<rect x="4" y="6" width="12" height="15" rx="2" opacity=".5" transform="rotate(-12 10 14)"/><rect x="9" y="4" width="12" height="15" rx="2" transform="rotate(9 15 11)"/>',
  die: '<path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm3 3.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm8 8a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm-4-4a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" fill-rule="evenodd"/>',
  endturn: '<path d="M6 2h12v2.6L13.6 12 18 19.4V22H6v-2.6L10.4 12 6 4.6ZM8.5 4l3.5 5.4L15.5 4Zm3.5 10.6L8.5 20h7Z" fill-rule="evenodd"/>',
  endphase: '<path d="M3 5l8 7-8 7ZM12 5l8 7-8 7Z"/>',
  undo: '<path d="M9 4 2.5 10.5 9 17v-4.2h5a3.4 3.4 0 0 1 0 6.8h-3V22h3a5.8 5.8 0 0 0 0-11.6H9Z"/>',
  rest: '<path d="M12 2 1.5 21h21ZM12 9.5 15.6 19H8.4Z" fill-rule="evenodd"/>',
  announce: '<path d="M12 1.8a1.9 1.9 0 0 0-1.9 1.9v.8A6.2 6.2 0 0 0 5.8 10.4v4.8L3.6 18.4v1.2h16.8v-1.2l-2.2-3.2v-4.8a6.2 6.2 0 0 0-4.3-5.9v-.8A1.9 1.9 0 0 0 12 1.8ZM9.6 20.6a2.4 2.4 0 0 0 4.8 0Z"/>',
  cancel: '<path d="M5.6 4 12 10.4 18.4 4 20 5.6 13.6 12 20 18.4 18.4 20 12 13.6 5.6 20 4 18.4 10.4 12 4 5.6Z"/>',
  show: '<path d="M12 5C5.5 5 2 12 2 12s3.5 7 10 7 10-7 10-7-3.5-7-10-7Zm0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0 2.2a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6Z" fill-rule="evenodd"/>',
  hide: '<path d="M12 5C5.5 5 2 12 2 12s3.5 7 10 7 10-7 10-7-3.5-7-10-7Zm0 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z" fill-rule="evenodd"/><path d="M4.4 2.6 21.4 19.6 19.9 21.1 2.9 4.1Z"/>',
  back: '<path d="M15.2 3.5 6.7 12l8.5 8.5 1.9-1.9L10.5 12l6.6-6.6Z"/>',
  plunder: '<path d="M8.6 2h6.8l-1.6 3.6h-3.6ZM8 6.8h8c3.2 3 5.2 6.8 5.2 9.8 0 3.2-2.2 5.4-5.4 5.4H8.2C5 22 2.8 19.8 2.8 16.6c0-3 2-6.8 5.2-9.8Z"/>',
  burn: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9Zm0 11c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1.5 1-2 1.5-3 .5 1 1 1.3 1.5 1.3Z" fill-rule="evenodd"/>',
  choose: '<path d="M9.5 16.2 5 11.7 3.3 13.400l6.200 6.200L21 8.100 19.300 6.400Z"/>',
  swords: '<path d="M4 3h2.6l7.900 7.900-1.900 1.900L4.700 4.900ZM20 3h-2.6l-3.300 3.300 1.900 1.900L19.300 4.900ZM3.2 16.6l3-3 4.200 4.200-3 3ZM20.8 16.6l-3-3-4.200 4.200 3 3Z"/>',
  move: '<path d="M8 3v11q0 3-3 3H4q-1 3 2 3h12q3 0 3-2.5T16 14l-2-1V3Z"/>',
  attack: '<path d="M19 3 9.5 12.5 11.5 14.5 21 5 21 3ZM7.5 11l5.5 5.5-1.5 1.5-2-2-4 4-2-2 4-4-2-2Z"/>',
  ranged: '<path d="M5 3q12 2 14 16l-2 .4Q15 7 4.6 5ZM4 20 15 9l-1-3 5 1 1 5-3-1L6 22Z"/>',
  siege: '<circle cx="12" cy="13" r="7"/><path d="M15 6l2-3 2 2-2 2ZM19 2l2 1-1 2Z"/>',
  block: '<path d="M12 2 20 5v6q0 7-8 11Q4 18 4 11V5Z"/>',
  influence: '<path d="M3 4h18v12H11l-5 5v-5H3Z"/>',
  heal: '<path d="M12 21C3 14 2 9 5 6q4-3 7 1 3-4 7-1 3 3-7 15Z"/>',
  mana: '<path d="M12 2 19 9 12 22 5 9Z"/><path d="M5 9h14" stroke="#fff" stroke-width="1" opacity=".6" fill="none"/>',
  draw: '<rect x="4" y="6" width="11" height="15" rx="2"/><path d="M8 3h9q2 0 2 2v12h-2V6q0-1-1-1H8Z"/>',
  wound: '<path d="M12 2Q20 13 12 22 4 13 12 2Z"/>',
  special: '<path d="M12 2 14.5 9 22 9.5 16 14 18 21.5 12 17 6 21.5 8 14 2 9.5 9.5 9Z"/>',
  reputation: '<path d="M4 14V8l5-5 2 2-1 4h8q2 0 2 2l-2 8q0 2-2 2H9Z"/><path d="M2 9h3v11H2Z"/>',
  fame: '<path d="M12 2 14.6 8.6 22 9.2 16.4 14 18.2 21.2 12 17.4 5.8 21.2 7.6 14 2 9.2 9.4 8.6Z"/>',
  level: '<path d="M12 3 21 12h-5v9H8v-9H3Z"/>',
  hand: '<rect x="3" y="7" width="9" height="13" rx="1.6" transform="rotate(-12 7 14)"/><rect x="9" y="5" width="9" height="13" rx="1.6"/><rect x="14" y="7" width="9" height="13" rx="1.6" transform="rotate(12 18 14)" opacity=".8"/>',
  deck: '<rect x="5" y="3" width="13" height="17" rx="2" opacity=".5"/><rect x="7" y="5" width="13" height="17" rx="2"/>',
  unit: '<circle cx="12" cy="7" r="4"/><path d="M4 21q0-9 8-9t8 9Z"/>',
  day: '<circle cx="12" cy="12" r="5"/><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4.2 4.2 7 7M17 17l2.8 2.8M4.2 19.8 7 17M17 7l2.8-2.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  night: '<path d="M15 2A10 10 0 1 0 22 16 8 8 0 1 1 15 2Z"/>',
  map: '<path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
};

/** Which symbol best stands for a card or ability effect. */
export function effectIcon(e: Effect): string {
  switch (e.kind) {
    case 'move': case 'terrain': case 'moveByUnits': return 'move';
    case 'attack': return e.siege ? 'siege' : e.ranged ? 'ranged' : 'attack';
    case 'block': case 'featureBlock': case 'blockFlag': return 'block';
    case 'influence': case 'influencePerWound': case 'influencePerCrystalColor': case 'courtesy': case 'recruitBonus': return 'influence';
    case 'heal': case 'healUnit': case 'woundDraw': return 'heal';
    case 'gainToken': case 'gainCrystal': case 'specialToken': case 'tokens': case 'crystallize': case 'crystalOwned': case 'extraDie': case 'setDieForTokens': case 'dieCrystal': case 'rollCrystals': case 'decompose': case 'payFor': return 'mana';
    case 'draw': return 'draw';
    case 'takeWound': case 'rollWound': return 'wound';
    case 'reputation': return 'reputation';
    case 'fame': return 'fame';
    case 'choice': return effectIcon(e.options[0]);
    case 'all': return effectIcon(e.effects.find((x) => x.kind !== 'takeWound') ?? e.effects[0]);
    case 'byTime': return effectIcon(e.day);
    case 'perEnemy': case 'ifLeastFame': return effectIcon(e.effect);
    case 'enemy': case 'enemies': return 'attack';
    default: return 'special';
  }
}

// ---------------------------------------------------------------- pieces for the page

const grad = (id: string, a: string, b: string): string => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
const radial = (id: string, stops: [number, string, number][]): string => `<radialGradient id="${id}">${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${op}"/>`).join('')}</radialGradient>`;

/** Shared definitions, placed once on the page; every drawing refers to them. */
export function artDefs(): string {
  const symbols =
    (Object.keys(TERRAIN_ART) as Terrain[]).map((t) => `<symbol id="t-${t}" viewBox="-34 -34 68 68" overflow="visible">${TERRAIN_ART[t].art}</symbol>`).join('') +
    (Object.keys(SITE_ART) as Site[]).map((s) => `<symbol id="s-${s}" viewBox="-24 -24 48 48" overflow="visible"><g stroke-width="1.1" stroke-linejoin="round">${SITE_ART[s]}</g></symbol>`).join('') +
    (Object.keys(ENEMY_ART) as EnemyGroup[]).map((g) => `<symbol id="e-${g}" viewBox="-10 -10 20 20">${ENEMY_ART[g]}</symbol>`).join('') +
    Object.entries(ICONS).map(([k, d]) => `<symbol id="i-${k}" viewBox="0 0 24 24">${d}</symbol>`).join('');
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
    <clipPath id="hexclip"><polygon points="${pointyPoints(POINTY)}"/></clipPath><clipPath id="tokclip"><circle r="9.3"/></clipPath><clipPath id="tokclipw"><circle r="10"/></clipPath>
    ${PROP_DEFS}
    <radialGradient id="g-vig"><stop offset=".6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></radialGradient>
    <radialGradient id="g-tokbg"><stop offset="0" stop-color="#4a4038"/><stop offset="1" stop-color="#17120e"/></radialGradient>
    <linearGradient id="g-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient>
    <filter id="paint" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
    <filter id="glow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="2.4"/></filter>
    ${cardArtDefs()}${pictureDefs()}
    ${grad('g-plains', '#c9e094', '#a6c96f')}${grad('g-hills', '#dcc88e', '#c4aa6a')}${grad('g-forest', '#4f9255', '#356f3c')}
    ${grad('g-waste', '#a98868', '#8b6c50')}${grad('g-desert', '#f3e3a2', '#e3cc7a')}${grad('g-swamp', '#7c8c5c', '#5f6f47')}
    ${grad('g-lake', '#84bfea', '#4f93cf')}${grad('g-mount', '#9a9da6', '#7a7d87')}
    ${radial('g-portal', [[0, '#f3e9ff', 1], [0.55, '#a274e0', 0.9], [1, '#5a2ea0', 0.2]])}
    ${radial('g-glade', [[0, '#ffffff', 1], [0.5, '#d9c2ff', 0.8], [1, '#b48cf0', 0]])}
    ${radial('g-token', [[0, '#ffffff', 0.55], [1, '#ffffff', 0]])}
    <radialGradient id="g-bead" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
    <linearGradient id="g-steel" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".55" stop-color="#000" stop-opacity=".05"/><stop offset="1" stop-color="#2a3442" stop-opacity=".55"/></linearGradient>
    <linearGradient id="g-cloth" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".3" stop-color="#fff" stop-opacity=".25"/><stop offset=".6" stop-color="#000" stop-opacity=".1"/><stop offset="1" stop-color="#fff" stop-opacity=".15"/></linearGradient>
    <radialGradient id="g-medal" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#5a4426"/><stop offset=".6" stop-color="#2a1d0f"/><stop offset="1" stop-color="#140c05"/></radialGradient>
    <linearGradient id="g-ribbon" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2493a"/><stop offset=".5" stop-color="#b3241a"/><stop offset="1" stop-color="#6e120c"/></linearGradient>
    <radialGradient id="dieface" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="#8d7a5c"/><stop offset=".6" stop-color="#5e4e38"/><stop offset="1" stop-color="#3c3123"/></radialGradient>
    <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="1" stdDeviation="1" flood-opacity=".45"/></filter>
    ${symbols}</defs></svg>`;
}

/** One map space: textured terrain clipped to the hex. */
/** The painted ground of a space, with a little shading towards its edge. */
export function hexArt(terrain: Terrain, q = 0, r = 0): string {
  if (!artSet()) return `<polygon points="${pointyPoints(POINTY)}" fill="${TERRAIN_ART[terrain].base}"/><g clip-path="url(#hexclip)"><use href="#t-${terrain}" x="-34" y="-34" width="68" height="68"/></g><polygon points="${pointyPoints(POINTY)}" fill="url(#g-vig)"/>`;
  return `${groundArt(terrain, q, r)}<polygon points="${hexPoints(36)}" fill="url(#g-vig)"/>`;
}

/** The set's small painted icon for a kind of place (G71), made to read at 16 to 24 pixels; '' where it has none. */
export function placeIcon(site: string, size = 18): string {
  const key = extraOf(`icon-site-${site}`);
  return key ? pictureSvg(key, size, size, 'picon siteicon') : '';
}

/** The painted building or landmark of a site. Mines carry a crystal of their colour and cities a banner. */
export function siteArt(site: Site, color?: string, faded = false, q = 0, r = 0): string {
  if (!artSet()) {
    const big = site === 'city' ? 46 : 38;
    return `<use href="#s-${site}" x="${-big / 2}" y="${-big / 2 - 7}" width="${big}" height="${big}" filter="url(#soft)" ${faded ? 'opacity=".35"' : ''} style="--c:${color ? manaColor(color) : '#bbb'}"/>`;
  }
  const mark = !color ? ''
    : site === 'mine' && extraOf(`mana-${color}`) ? `<g transform="translate(15 -14)" filter="url(#soft)">${fitted(extraOf(`mana-${color}`)!, 0, 0, 17)}</g>`
    : site === 'mine' ? `<g transform="translate(15 -14)" filter="url(#soft)"><path d="M0-8 5-2 0 8-5-2Z" fill="${manaColor(color)}" stroke="#1b1410" stroke-width=".8"/><path d="M0-8-2-2 0 8 2-2Z" fill="#fff" opacity=".35"/></g>`
    : site === 'city' ? `<g transform="translate(0 -31)" filter="url(#soft)"><path d="M0 0V-13" stroke="#3a2a16" stroke-width="1.2"/><path d="M0-13h11l-3 3.5 3 3.5H0Z" fill="${manaColor(color)}" stroke="#1b1410" stroke-width=".7"/><path d="M0-13h11l-3 3.5 3 3.5H0Z" fill="url(#g-cloth)"/><circle cy="-13.4" r="1" fill="#e8c46a" stroke="#3a2a16" stroke-width=".3"/></g>`
    : '';
  return `<g filter="url(#soft)">${sitePicture(site, color, faded, q, r)}</g>${mark}`;
}

export const GROUP_COLOR: Record<EnemyGroup, [string, string]> = {
  orc: ['#8cc653', '#2f4a17'], keep: ['#aeb2bb', '#33363d'], mageTower: ['#a57fd0', '#35234d'],
  dungeon: ['#c09a66', '#46321a'], city: ['#f4f4f0', '#3a3a3a'], draconum: ['#d9523c', '#4d140c'],
};

/**
 * The light a painted enemy token glows with, by its group (G83, Sam's colours): orcs green, mage tower defenders
 * purple, keep defenders grey-white, city defenders yellow, the creatures underground brown, Draconum red.
 */
export const GLOW_COLOR: Record<EnemyGroup, string> = {
  orc: '#8fd34f', mageTower: '#b07ce8', keep: '#e4e7ee', city: '#f5cf3f', dungeon: '#c08a4a', draconum: '#f0482c',
};
/** A token's glow: a thin dark edge that keeps it clear on any ground, then a soft light of its group's colour. */
const tokenGlow = (c: string): string => `style="filter: drop-shadow(0 0 .35px #000) drop-shadow(0 0 .35px #000) drop-shadow(0 0 1.1px ${c}) drop-shadow(0 0 2.2px ${c}) drop-shadow(0 0 3.4px ${c})"`;

/**
 * G113: a ruins token of radius r centred on (0,0), as it lies on its space. Face down (null): the yellow ruins
 * token's back. An altar: a round token ringed and lit in the colour of the mana it asks for, the altar on it.
 * Painted where the set has the pictures (ruin-back, and ruin-altar-<colour> inside ruin-ring), drawn otherwise.
 * A guarded ruin has no token of its own here: its guards' face-down tokens are laid instead (enemyToken).
 */
export function ruinToken(altar: string | null, r: number): string {
  if (!altar) {
    const back = extraOf('ruin-back');
    if (back) return `<g transform="scale(${r / 10})" filter="url(#soft)">${fitted(back, 0, 0, 20)}</g>`;
    return `<g transform="scale(${r / 10})" filter="url(#soft)"><circle r="10" fill="#f1d36a" stroke="#6b5417" stroke-width="1"/><circle r="7.4" fill="none" stroke="#a8842a" stroke-width=".8"/><text y="3.4" style="font:800 10px system-ui;fill:#4a3a10">?</text></g>`;
  }
  const c = manaColor(altar);
  const pic = extraOf(`ruin-altar-${altar}`);
  // The altar stone, drawn: a slab on a waisted block, the mana's colour burning on top.
  const drawn = `<path d="M-5.6-2.6h11.2v2.2h-11.2Z" fill="#cfc6b4" stroke="#2a2118" stroke-width=".6"/><path d="M-4.2-.4h8.4l-1.3 3.2 1.9 2.6h-9.6l1.9-2.6Z" fill="#9c9484" stroke="#2a2118" stroke-width=".6"/><path d="M0-7.4c1.6 1.6 2.2 2.6 2.2 3.5a2.2 2.2 0 0 1-4.4 0c0-.9.6-1.9 2.2-3.5Z" fill="${c}" stroke="#2a2118" stroke-width=".5"/>`;
  // Sam (2026-12-05): the painted altar stands inside his steel ring (ruin-ring), on the ring's own dark centre; the
  // altar pictures are used as they are. The token glows in the altar's colour, as face-up tokens glow in theirs.
  const ring = pic ? extraOf('ruin-ring') : null;
  if (ring) return `<g transform="scale(${r / 10})"><g class="tokglow" data-altar="${altar}" ${tokenGlow(c)}>${fitted(ring, 0, 0, 20)}</g>${fitted(pic!, 0, .2, 12.4)}</g>`;
  return `<g transform="scale(${r / 10})"><g class="tokglow" data-altar="${altar}" ${tokenGlow(c)}><circle r="10" fill="url(#g-tokbg)"/><circle r="9.2" fill="none" stroke="${c}" stroke-width="1.6"/></g><g filter="url(#soft)">${pic ? fitted(pic, 0, .3, 14.5) : drawn}</g></g>`;
}

const ATTACK_COLOR = { physical: ['#efe8d6', '#221c14'], fire: ['#d9432f', '#fff'], ice: ['#3b86d4', '#fff'], coldFire: ['#8a54c8', '#fff'] } as const;

/**
 * A round enemy token of radius r centred on (0,0): the creature's portrait ringed in its group's
 * colour, with its attack (left) and Armor (right) on the rim. Face-down tokens show only the colour.
 */
export function enemyToken(id: string, r: number, revealed = true, stats = true): string {
  const def = ENEMY[id];
  const [fill, ink] = GROUP_COLOR[def.group];
  if (!revealed) {
    // Face down, a token shows the painted back of its kind where the set has one.
    const back = extraOf(`token-${def.group}`);
    // No ring and no glow (G83; Sam, 2026-12-04: face-down tokens need no glow): the painted back alone, with its soft shadow.
    if (back) return `<g transform="scale(${r / 10})" filter="url(#soft)">${fitted(back, 0, 0, 20)}</g>`;
    return `<g transform="scale(${r / 10})" filter="url(#soft)"><circle r="10" fill="#3d3f47" stroke="${ink}" stroke-width="1"/><circle r="6.6" fill="none" stroke="${fill}" stroke-width="2.2"/><text y="2.6" style="font:700 7.5px system-ui;fill:${fill}">?</text></g>`;
  }
  const [bg, fg] = ATTACK_COLOR[def.attack?.element ?? 'physical'];
  const painted = paintedBadges(def);
  const badges = painted !== null ? (stats ? painted : '') : stats
    ? `<circle cx="-6.6" cy="6.4" r="3.7" fill="${bg}" stroke="${ink}" stroke-width=".7"/>${artSet() ? '<circle cx="-6.6" cy="6.4" r="3.7" fill="url(#g-bead)"/><circle cx="-6.6" cy="6.4" r="3.25" fill="none" stroke="#e6c46a" stroke-width=".35"/>' : ''}<text x="-6.6" y="8.1" style="font:700 4.8px system-ui;fill:${fg}">${def.attack?.value ?? '?'}</text>` +
      `<path d="M3.2 3h6.8v3.6q0 3-3.4 4.4-3.4-1.4-3.4-4.4Z" fill="#dfe6ee" stroke="${ink}" stroke-width=".7"/>${artSet() ? '<path d="M3.2 3h6.8v3.6q0 3-3.4 4.4-3.4-1.4-3.4-4.4Z" fill="url(#g-steel)"/>' : ''}<text x="6.6" y="8.3" style="font:700 4.8px system-ui;fill:#1b1410">${def.armor}</text>`
    : '';
  const face = faceOf('enemy', id);
  // The drawn look: a drawn bust on a token of the group's colour.
  if (!face) return `<g transform="scale(${r / 10})" filter="url(#soft)"><circle r="10" fill="${fill}"/><circle r="10" fill="url(#g-token)"/><g clip-path="url(#tokclip)"><g transform="translate(0 ${stats ? 36.6 : 39}) scale(.96)">${enemyBust(id)}</g></g><circle r="9.3" fill="none" stroke="${fill}" stroke-width="1.4"/><circle r="10" fill="none" stroke="${ink}" stroke-width="1"/>${badges}</g>`;
  // A painted face in a metal ring of the group's colour; the drawn bust stands in where there is no painting.
  const inside = face
    ? `<circle r="10" fill="url(#g-tokbg)"/><g clip-path="url(#tokclipw)">${picture(face, -10.3, stats ? -11.3 : -10.3, 20.6, 20.6)}</g>`
    : `<circle r="10" fill="${fill}"/><circle r="10" fill="url(#g-token)"/><g clip-path="url(#tokclip)"><g transform="translate(0 ${stats ? 36.6 : 39}) scale(.96)">${enemyBust(id)}</g></g>`;
  // The painted face with no ring (G83): the round picture itself glows in its group's colour, as a held site's
  // Shield glows in its hero's (G69). The badges sit on it, outside the glow.
  return `<g transform="scale(${r / 10})"><g class="tokglow" data-group="${def.group}" ${tokenGlow(GLOW_COLOR[def.group])}>${inside}</g><g filter="url(#soft)">${badges}</g></g>`;
}

/**
 * G84: the painted set's Attack and Armor on a token: Attack as its painted icon (the element's: fire, ice or cold
 * fire; a fist for physical once painted, a blade till then; the summoning circle and "?" for a summoner, whose attack is the monster it calls) with its number
 * beside it, and Armor as the painted heater shield (icon-armor; Block keeps the round one) with its number on it. Numbers are white on a dark outline, clear
 * at map size. Null where the set lacks the icons: the drawn badges stay.
 */
function paintedBadges(def: (typeof ENEMY)[string]): string | null {
  const shield = extraOf('icon-armor') ?? extraOf('icon-block');
  const el = def.attack?.element ?? 'physical';
  const icon = !def.attack ? extraOf('icon-summon') : el === 'physical' ? extraOf('icon-fist') ?? extraOf('icon-attack') : extraOf(`icon-${el === 'coldFire' ? 'coldfire' : el}`);
  if (!shield || !icon) return null;
  const num = (x: number, y: number, v: string | number, size = 5.2) => `<text x="${x}" y="${y}" style="font:800 ${size}px system-ui;fill:#fff;stroke:#140d06;stroke-width:1.15px;paint-order:stroke;stroke-linejoin:round">${v}</text>`;
  // G114: an elemental Attack is Illustration's painted ring of its element (G84), its number in the dark centre.
  const ring = def.attack && el !== 'physical' ? extraOf(`badge-attack-${el === 'coldFire' ? 'coldfire' : el}`) : null;
  // Otherwise the icon on a dark medallion so it reads on any painting, its number on it.
  const atk = ring
    ? `<g class="tokatk" data-element="${el}">${fitted(ring, -6.6, 5.6, 9.4)}${num(-6.6, 7.55, def.attack!.value, 5.4)}</g>`
    // (Sam, 2026-12-06: the number goes inside the fist's medallion, as it does inside an element's ring, not beside it.)
    : `<g class="tokatk"><circle cx="-6.6" cy="5.6" r="4.55" fill="#1b1410" stroke="#d8b35a" stroke-width=".45"/>${fitted(icon, -6.6, 5.6, 8.2)}${num(-6.6, 7.55, def.attack ? def.attack.value : '?', 5.4)}</g>`;
  const arm = `<g class="tokarm">${fitted(shield, 6.4, 6.2, 8.6)}${num(6.4, 8.1, def.armor)}</g>`;
  return `<g style="filter: drop-shadow(0 0 .5px #000) drop-shadow(0 .4px .6px #000c)">${atk}${arm}</g>`;
}

/** A small Shield marker showing who holds a site. */
export function shieldMark(color: string, r = 5, hero = ''): string {
  // The hero's own painted Shield on its own, glowing in the player's colour so that two players with one hero are
  // told apart (G69): no disc behind it, a soft light around its outline, and a dark edge that keeps it clear of any
  // picture beneath, by day and night.
  const own = extraOf(`shield-${hero}`);
  if (own) return `<g transform="scale(${r / 10})" class="glowshield" style="filter: drop-shadow(0 0 .6px #000) drop-shadow(0 0 1.6px ${color}) drop-shadow(0 0 3.2px ${color}) drop-shadow(0 0 5px ${color})">${fitted(own, 0, 0, 26)}</g>`;
  return `<g transform="scale(${r / 10})" filter="url(#soft)"><path d="M-9-10H9V1Q9 9 0 13Q-9 9-9 1Z" fill="${color}" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><path d="M-9-10H9V-5H-9Z" fill="#fff" opacity=".25"/></g>`;
}

/** A small standalone SVG, for use in the HTML panels. */
export const inlineSvg = (inner: string, size: number, box = 24): string =>
  `<svg class="art" width="${size}" height="${size}" viewBox="${-box / 2} ${-box / 2} ${box} ${box}">${inner}</svg>`;

/** A symbol: the set's own painted icon where it has one (G3, G4), or the drawn one in the colour given. */
export const iconSvg = (name: string, size: number, color = 'currentColor'): string => {
  const painted = extraOf(`icon-${name}`);
  if (painted) return pictureSvg(painted, size, size, 'picon');
  // Armor has no drawn symbol of its own: without the painted heater shield it falls back to Block's.
  return `<svg class="art" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${color}"><use href="#i-${name === 'armor' ? 'block' : name}"/></svg>`;
};

/** Drawn element marks for sets without painted ones (G114): a flame, a snowflake, and the two halved. */
const ELEMENT_DRAWN: Record<string, string> = {
  fire: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-4-1-6 1-9Z" fill="#e2542f" stroke="#7a1d0c" stroke-width="1.2"/><path d="M12 13c1 2 3 3 3 5a3 3 0 0 1-6 0c0-1.5 1-2 1.5-3 .5 1 1 1.3 1.5 1.3Z" fill="#ffc451"/>',
  ice: '<g stroke="#5fb2ee" stroke-width="2.2" stroke-linecap="round"><path d="M12 2v20M3.4 7l17.2 10M3.4 17 20.6 7"/><path d="M9 4l3 3 3-3M9 20l3-3 3 3" fill="none" stroke-width="1.6"/></g>',
};
ELEMENT_DRAWN.coldfire = `<clipPath id="cfl"><rect width="12" height="24"/></clipPath><clipPath id="cfr"><rect x="12" width="12" height="24"/></clipPath><g clip-path="url(#cfl)">${ELEMENT_DRAWN.fire}</g><g clip-path="url(#cfr)">${ELEMENT_DRAWN.ice}</g>`;

/**
 * The icon for an enemy's Attack (G114): the fist (the set's Attack icon) only for physical; for Fire, Ice and Cold
 * Fire the element's own icon, painted where the set has it, drawn otherwise; the summoning circle for a summoner.
 */
export function attackIcon(element: string | null | undefined, size: number): string {
  if (!element) return extraOf('icon-summon') ? pictureSvg(extraOf('icon-summon')!, size, size, 'picon') : iconSvg('special', size);
  if (element === 'physical') return iconSvg('attack', size);
  const name = element === 'coldFire' ? 'coldfire' : element;
  const painted = extraOf(`icon-${name}`);
  if (painted) return pictureSvg(painted, size, size, 'picon');
  return `<svg class="art" width="${size}" height="${size}" viewBox="0 0 24 24">${ELEMENT_DRAWN[name] ?? ''}</svg>`;
}

/** A mana crystal or a Source die face. */
export const crystalSvg = (color: string, size = 16): string => {
  const gem = extraOf(`mana-${color}`);
  return gem ? pictureSvg(gem, size, size, 'gem') : crystalDrawn(color, size);
};
const crystalDrawn = (color: string, size: number): string =>
  `<svg class="art" width="${size}" height="${size}" viewBox="0 0 24 24"><path d="M12 1 20 9 12 23 4 9Z" fill="${manaColor(color)}" stroke="#0007" stroke-width="1.2"/><path d="M4 9h16M12 1 9 9l3 14 3-14Z" fill="none" stroke="#fff" stroke-width="1" opacity=".55"/></svg>`;
export const dieSvg = (color: string, taken: boolean, size = 20): string => {
  const gem = extraOf(`mana-${color}`);
  // A Source die is its top face only (G47): a flat square of carved stone with a gold rim and the gem of its colour in
  // the middle, nothing else, so the colour reads at a glance. The painted 3D die (icon-die) is a general icon only,
  // never a die's colour. The stone is a warm mid-tone, so black and gold gems stand out as clearly as the others,
  // by day and by night.
  return gem
    ? `<svg class="art dieface" width="${size}" height="${size}" viewBox="0 0 24 24" opacity="${taken ? 0.3 : 1}" data-die="${color}">`
      + `<rect x="1" y="1" width="22" height="22" rx="4.2" fill="url(#dieface)" stroke="#d6ad5c" stroke-width="1.1"/>`
      + `<rect x="2.6" y="2.6" width="18.8" height="18.8" rx="3" fill="none" stroke="#fff3" stroke-width=".7"/>`
      + `<rect x="2.6" y="2.6" width="18.8" height="18.8" rx="3" fill="none" stroke="#0005" stroke-width=".7" transform="translate(.5 .6)"/>`
      + `${fitted(gem, 12, 12, 17.5)}</svg>`
    : dieDrawn(color, taken, size);
};
const dieDrawn = (color: string, taken: boolean, size: number): string =>
  `<svg class="art" width="${size}" height="${size}" viewBox="0 0 24 24" opacity="${taken ? 0.3 : 1}"><rect x="2" y="2" width="20" height="20" rx="5" fill="#f6f1e6" stroke="#0008" stroke-width="1.2"/><circle cx="12" cy="12" r="6.5" fill="${manaColor(color)}" stroke="#0006"/><circle cx="10" cy="10" r="2" fill="#fff" opacity=".45"/></svg>`;
