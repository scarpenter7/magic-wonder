/**
 * Characters, drawn from parts. One paper-doll builder makes every hero, Unit and humanoid enemy from
 * a short description (skin, clothes, headgear, what they hold), so the whole cast shares one style.
 * The designs are our own fantasy archetypes; none is copied from the board game's illustrations.
 */

import { extraOf, faceOf, isFlat, picture, portraitOf, size, wholeOf } from './painted';

export type Held = 'sword' | 'greatsword' | 'dagger' | 'staff' | 'skullstaff' | 'spear' | 'pitchfork' | 'bow' | 'crossbow' | 'shield' | 'axe' | 'mace' | 'flask' | 'orb';

export interface Look {
  golem?: boolean;
  skin?: string; body?: string; trim?: string; legs?: string; cloak?: string;
  hair?: string; hairStyle?: 'long' | 'short' | 'snakes';
  head?: 'helm' | 'greathelm' | 'hood' | 'hat' | 'kettle' | 'pelt' | 'skullmask';
  headColor?: string; plume?: string;
  horns?: 'orc' | 'bull' | 'crest' | 'antlers'; hornColor?: string;
  ears?: boolean; tusks?: boolean; snout?: boolean; beard?: string; circlet?: string;
  robe?: boolean; broad?: boolean;
  wings?: string; tail?: boolean;
  right?: Held; left?: Held; orb?: string; shieldColor?: string;
  /** Glowing eyes of this colour. */
  eyes?: string;
  glow?: string;
}

const INK = '#1b1410';
const STEEL = '#dfe6ee';
const IRON = '#9aa3ad';
const WOOD = '#7a4a22';
const GOLD = '#e2b33a';
const BONE = '#efe8d6';

/** A darker (f < 1) or lighter (f > 1) version of a #rrggbb colour. */
export function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join('');
}

/** Something carried in the right hand; the left hand mirrors it. */
function held(kind: Held, L: Look): string {
  switch (kind) {
    case 'sword': return `<path d="M9-21V-39l.8-2.6.8 2.6V-21Z" fill="${STEEL}"/><path d="M6.8-21.4h6v1.5h-6Z" fill="${GOLD}"/><path d="M9.1-19.9h1.4v3.2H9.1Z" fill="${WOOD}"/>`;
    case 'greatsword': return `<path d="M8.6-21V-47l1.2-3 1.2 3V-21Z" fill="${STEEL}"/><path d="M9.8-47V-22" stroke-width=".4" opacity=".5"/><path d="M5.6-21.6h8.4v1.8H5.6Z" fill="${GOLD}"/><path d="M9-19.8h1.6v4H9Z" fill="${WOOD}"/>`;
    case 'dagger': return `<g transform="rotate(26 9.8 -19)"><path d="M9-20.6V-34l.8-2.6.8 2.6v13.4Z" fill="${STEEL}"/><path d="M7.2-21h5.2v1.5H7.2Z" fill="${GOLD}"/></g>`;
    case 'staff': return `<path d="M9.2 0V-46h1.3V0Z" fill="${WOOD}"/><circle cx="9.85" cy="-48.6" r="4.6" fill="${L.orb ?? '#9fd4f2'}" opacity=".3" stroke="none"/><circle cx="9.85" cy="-48.6" r="3" fill="${L.orb ?? '#9fd4f2'}"/><circle cx="8.9" cy="-49.5" r="1" fill="#fff" stroke="none" opacity=".85"/>`;
    case 'skullstaff': return `<path d="M9.2 0V-44h1.3V0Z" fill="${WOOD}"/><path d="M6.6-47.4q0-3.6 3.2-3.6t3.2 3.6q0 2-1.2 2.6v1.6H7.8v-1.6q-1.2-.6-1.2-2.6Z" fill="${BONE}"/><circle cx="8.6" cy="-47.4" r=".8" fill="#221" stroke="none"/><circle cx="11" cy="-47.4" r=".8" fill="#221" stroke="none"/><path d="M12.4-43.4l3.4 3.6-1.6-4.6ZM7.2-43.4l-3 3.2 1.2-4.2Z" fill="#c9432f"/>`;
    case 'spear': return `<path d="M9.2 0V-49h1.2V0Z" fill="${WOOD}"/><path d="M8-48.6 9.8-55l1.8 6.4Z" fill="${STEEL}"/>`;
    case 'pitchfork': return `<path d="M9.2 0V-44h1.2V0Z" fill="${WOOD}"/><path d="M7-50.5v6.5h5.6v-6.5M9.8-51.5V-44" fill="none" stroke="${IRON}" stroke-width="1.3"/>`;
    case 'bow': return `<path d="M11-37Q20-22 11-7" fill="none" stroke="${WOOD}" stroke-width="1.7"/><path d="M11-37V-7" stroke="#eee" stroke-width=".4"/>`;
    case 'crossbow': return `<path d="M7-20.6h11v1.8H7Z" fill="${WOOD}"/><path d="M16.4-26.4Q20.6-19.7 16.4-13" fill="none" stroke="${IRON}" stroke-width="1.5"/><path d="M11.5-20.2H20" stroke="#eee" stroke-width=".5"/>`;
    case 'shield': return `<path d="M5.2-29.8h9.6v7.6q0 5.2-4.8 7.8-4.8-2.6-4.8-7.8Z" fill="${L.shieldColor ?? '#3b78c4'}"/><path d="M10-29.8v15.2M5.2-24.4h9.6" stroke="#fff" stroke-width="1" opacity=".75"/>`;
    case 'axe': return `<path d="M9.2-8V-42h1.3V-8Z" fill="${WOOD}"/><path d="M10.5-41.4q6.8 0 6.8 6.4-3.6-2.2-6.8-1Z" fill="${STEEL}"/>`;
    case 'mace': return `<path d="M9.2-10V-38h1.3V-10Z" fill="${WOOD}"/><circle cx="9.85" cy="-40.6" r="3.3" fill="${IRON}"/><path d="M9.85-44.4v-2M6-40.6H4M13.7-40.6h2" stroke-width="1.3"/>`;
    case 'flask': return `<path d="M8.8-25h2v2.4q2.6 1 2.6 3.8 0 2.8-3.6 2.8t-3.6-2.8q0-2.8 2.6-3.8Z" fill="#7fd08a"/><path d="M8.4-25.4h2.8" stroke-width="1"/>`;
    case 'orb': return `<circle cx="9.8" cy="-23.4" r="5.4" fill="${L.orb ?? '#f2a0e0'}" opacity=".35" stroke="none"/><circle cx="9.8" cy="-23.4" r="2.9" fill="${L.orb ?? '#f2a0e0'}"/><circle cx="9" cy="-24.2" r=".9" fill="#fff" stroke="none"/>`;
  }
}

function golem(L: Look): string {
  const body = L.body ?? '#8f929b';
  const glow = L.eyes ?? '#f6c63a';
  return (L.glow ? `<ellipse cy="-24" rx="19" ry="26" fill="${L.glow}" opacity=".3" stroke="none"/>` : '') +
    `<path d="M-7-17h6v15h-7ZM1-17h6l1 15H1Z" fill="${shade(body, 0.8)}"/><path d="M-9-3.4h8.4V0H-10ZM.6-3.4H9L10 0H.6Z" fill="${shade(body, 0.6)}"/>` +
    `<path d="M-11.5-32.5h23l-3.2 16.5h-16.6Z" fill="${body}"/>` +
    `<path d="M-17-32h5.6v16H-17ZM11.4-32H17v16h-5.6Z" fill="${shade(body, 0.88)}"/><path d="M-18-16.4h7.6v5.6H-18ZM10.4-16.4H18v5.6h-7.6Z" fill="${shade(body, 0.72)}"/>` +
    `<path d="M-5.2-43h10.4v10H-5.2Z" fill="${shade(body, 1.12)}"/>` +
    `<path d="M-3.6-39.4h2.6v1.8h-2.6ZM1-39.4h2.6v1.8H1Z" fill="${glow}" stroke="none"/><path d="M0-29.4l3.2 4.2-3.2 4.2-3.2-4.2Z" fill="${glow}"/>` +
    `<path d="M-8.4-30.6l3 5-2.2 4.4M7.6-29l-3 4.2 2 5M-3-42.6l1.6 2.4" fill="none" stroke-width=".5"/>`;
}

function person(L: Look): string {
  const skin = L.skin ?? '#e8c4a0';
  const body = L.body ?? '#8a6a48';
  const trim = L.trim ?? shade(body, 0.62);
  const legs = L.legs ?? shade(body, 0.55);
  const w = L.broad ? 1.22 : 1;
  const hair = L.hair ?? '#5a3a20';
  let o = '';
  if (L.glow) o += `<ellipse cy="-24" rx="17" ry="26" fill="${L.glow}" opacity=".3" stroke="none"/>`;
  if (L.wings) {
    const wing = `<path d="M-5-30Q-21-47-28-25Q-23-28-20-22Q-16-26-13-19Q-10-23-6-18Z" fill="${L.wings}"/><path d="M-6-29Q-18-38-27-26M-7-27Q-15-31-19.5-22.6" fill="none" stroke-width=".5"/>`;
    o += `<g class="wing">${wing}</g><g transform="scale(-1 1)"><g class="wing">${wing}</g></g>`;
  }
  if (L.tail) o += `<path d="M3-9Q15-5 17 2Q12 0 4-3Z" fill="${skin}"/>`;
  if (L.cloak) o += `<path d="M-7.8-31Q-14-16-12.4-1.6Q-6-3.6 0-3.6Q6-3.6 12.4-1.6Q14-16 7.8-31Q0-34-7.8-31Z" fill="${L.cloak}"/>`;
  if (L.hair && L.hairStyle === 'long') o += `<path d="M-5.8-38Q-7.4-28-8.8-22.6Q-4-25 0-25Q4-25 8.8-22.6Q7.4-28 5.8-38Q4-45 0-45Q-4-45-5.8-38Z" fill="${hair}"/>`;

  o += `<g transform="scale(${w} 1)">`;
  if (L.robe) o += `<path d="M-6.6-18h13.2L9 0H-9Z" fill="${body}"/><path d="M-8.7-2.2H8.7" stroke="${trim}" stroke-width="1.4"/><path d="M0-18V0" stroke-width=".4" opacity=".5"/>`;
  else o += `<g class="leg"><path d="M-5.7-17.4h4.8L-1.3-2h-4.6Z" fill="${legs}"/><path d="M-6.4-3.2h5.4V0h-6.6q0-2.2 1.2-3.2Z" fill="#3a2a1c"/></g><g class="leg"><path d="M.9-17.4h4.8L5.9-2H1.3Z" fill="${legs}"/><path d="M1-3.2h5.4Q7.6-2.2 7.6 0H1Z" fill="#3a2a1c"/></g>`;
  o += `<path d="M-7.3-30.6Q0-33.8 7.3-30.6L6.3-16.4H-6.3Z" fill="${body}"/><path d="M-6.4-18.8h12.8v2.4H-6.4Z" fill="${trim}"/><circle cy="-17.6" r="1.1" fill="${GOLD}" stroke-width=".4"/>`;
  o += `<path d="M6.7-30.4q4.1 1.7 4.5 10.4l-2.7.6-2.6-6.5Z" fill="${shade(body, 0.86)}"/><path d="M-6.7-30.4q-4.1 1.7-4.5 10.4l2.7.6 2.6-6.5Z" fill="${shade(body, 0.86)}"/>`;
  o += `<circle cx="9.8" cy="-19.2" r="1.8" fill="${skin}"/><circle cx="-9.8" cy="-19.2" r="1.8" fill="${skin}"/></g>`;

  o += `<path d="M-1.7-33.8h3.4v3.2h-3.4Z" fill="${shade(skin, 0.85)}" stroke="none"/>`;
  if (L.ears) o += `<path d="M-4.8-38.6l-3.8-3 2.8 5ZM4.8-38.6l3.8-3-2.8 5Z" fill="${skin}"/>`;
  o += `<circle cy="-37.5" r="5.3" fill="${skin}"/>`;
  if (L.snout) o += `<path d="M-2.9-37.2h5.8l-1 4.6h-3.8Z" fill="${shade(skin, 0.82)}"/><circle cx="-.9" cy="-34.2" r=".4" fill="${INK}" stroke="none"/><circle cx=".9" cy="-34.2" r=".4" fill="${INK}" stroke="none"/>`;
  const faceHidden = L.head === 'greathelm' || L.head === 'skullmask';
  if (!faceHidden) {
    o += L.eyes
      ? `<circle cx="-1.9" cy="-37.6" r="1" fill="${L.eyes}" stroke="none"/><circle cx="1.9" cy="-37.6" r="1" fill="${L.eyes}" stroke="none"/>`
      : `<circle cx="-1.9" cy="-37.4" r=".75" fill="${INK}" stroke="none"/><circle cx="1.9" cy="-37.4" r=".75" fill="${INK}" stroke="none"/>`;
  }
  if (L.tusks) o += `<path d="M-2.7-34.2l.5-2.6 1.1 2.2ZM2.7-34.2l-.5-2.6-1.1 2.2Z" fill="#fff" stroke-width=".4"/>`;
  if (L.beard) o += `<path d="M-4.9-36.4Q0-27.6 4.9-36.4Q2.4-33.6 0-33.6Q-2.4-33.6-4.9-36.4Z" fill="${L.beard}"/>`;
  if (L.hair && L.hairStyle === 'long') o += `<path d="M-5.4-38.4Q-4.6-44.4 0-43.9Q4.6-44.4 5.4-38.4Q2.5-41.5 0-40.8Q-2.5-41.5-5.4-38.4Z" fill="${hair}"/>`;
  if (L.hair && L.hairStyle === 'short') o += `<path d="M-5.5-37.4Q-6-43.9 0-43.9Q6-43.9 5.5-37.4Q3-41.2 0-41Q-3-41.2-5.5-37.4Z" fill="${hair}"/>`;
  if (L.hair && L.hairStyle === 'snakes') o += `<path d="M-4-41q-4-3-7-.6M-2.4-43q-2-5-6-5M2.4-43q2-5 6-5M4-41q4-3 7-.6M0-43.4v-5.2" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/><path d="M-4-41q-4-3-7-.6M-2.4-43q-2-5-6-5M2.4-43q2-5 6-5M4-41q4-3 7-.6M0-43.4v-5.2" fill="none" stroke="${hair}" stroke-width="1.6" stroke-linecap="round"/>`;

  const hc = L.headColor ?? IRON;
  switch (L.head) {
    case 'helm': o += `<path d="M-5.9-36Q-6.1-44 0-44Q6.1-44 5.9-36V-33H2.4V-37H-2.4V-33H-5.9Z" fill="${hc}"/><path d="M0-44v7" stroke-width=".5"/>`; break;
    case 'greathelm': o += `<path d="M-5.9-32.6Q-6.2-44.2 0-44.2Q6.2-44.2 5.9-32.6Z" fill="${hc}"/><path d="M-3.9-38.8h7.8v1.5h-7.8Z" fill="${INK}" stroke="none"/><path d="M0-37.3v4.7" stroke-width=".5"/>`; break;
    case 'hood': o += `<path d="M-6.8-32.6Q-7.6-45.4 0-46.8Q7.6-45.4 6.8-32.6Q4.7-33.8 4.5-37.2Q4.1-41.6 0-41.6Q-4.1-41.6-4.5-37.2Q-4.7-33.8-6.8-32.6Z" fill="${hc}"/>`; break;
    case 'hat': o += `<path d="M-4.7-41Q-1-47 3.6-53Q2.8-46 4.7-41Q0-42.6-4.7-41Z" fill="${hc}"/><path d="M-8.6-40.4Q0-43.6 8.6-40.4L7.4-39Q0-41.2-7.4-39Z" fill="${shade(hc, 0.8)}"/>`; break;
    case 'kettle': o += `<path d="M-5-40.4Q-5-45.2 0-45.2Q5-45.2 5-40.4Z" fill="${hc}"/><path d="M-7.8-39.6Q0-42.2 7.8-39.6L6.8-38.4Q0-40.6-6.8-38.4Z" fill="${shade(hc, 0.85)}"/>`; break;
    case 'pelt': o += `<path d="M-5.6-43l-1.8-5 4.4 2.6ZM5.6-43l1.8-5-4.4 2.6Z" fill="${shade(hc, 0.8)}"/><path d="M-6.8-32.6Q-7.6-45.4 0-46.2Q7.6-45.4 6.8-32.6Q4.7-33.8 4.5-37.2Q4.1-41.4 0-41.4Q-4.1-41.4-4.5-37.2Q-4.7-33.8-6.8-32.6Z" fill="${hc}"/><path d="M-1-43.6h2l-1 1.6Z" fill="${INK}" stroke="none"/>`; break;
    case 'skullmask': o += `<path d="M-4.6-39.8Q0-43 4.6-39.8V-35.4L2.2-33.2H-2.2L-4.6-35.4Z" fill="${BONE}"/><circle cx="-1.9" cy="-37.6" r="1.15" fill="${L.eyes ?? INK}" stroke="none"/><circle cx="1.9" cy="-37.6" r="1.15" fill="${L.eyes ?? INK}" stroke="none"/><path d="M-1.2-34.4v1M0-34.4v1M1.2-34.4v1" stroke-width=".4"/>`; break;
    default: break;
  }
  if (L.plume) o += `<path d="M0-44Q.6-50.4 6.6-49.4Q3-47.2 2.8-43.2Z" fill="${L.plume}"/>`;
  const horn = L.hornColor ?? BONE;
  switch (L.horns) {
    case 'orc': o += `<path d="M-4.7-40.6Q-9.6-42-9.8-47.4Q-6.6-44.8-3.2-43.2ZM4.7-40.6Q9.6-42 9.8-47.4Q6.6-44.8 3.2-43.2Z" fill="${horn}"/>`; break;
    case 'bull': o += `<path d="M-4.8-40Q-12-39-11.4-47Q-8.6-43-3.6-42.6ZM4.8-40Q12-39 11.4-47Q8.6-43 3.6-42.6Z" fill="${horn}"/>`; break;
    case 'crest': o += `<path d="M-3.7-42Q-6.4-47.4-3-50.6Q-3.6-46.2-1.4-43.4ZM3.7-42Q6.4-47.4 3-50.6Q3.6-46.2 1.4-43.4Z" fill="${horn}"/>`; break;
    case 'antlers': o += `<path d="M-3-42.4Q-5-46-8.8-47.6M-5.4-45.4-5-49.8M-7-46.9l-3.2.6M3-42.4Q5-46 8.8-47.6M5.4-45.4 5-49.8M7-46.9l3.2.6" fill="none" stroke="${INK}" stroke-width="2.3" stroke-linecap="round"/><path d="M-3-42.4Q-5-46-8.8-47.6M-5.4-45.4-5-49.8M-7-46.9l-3.2.6M3-42.4Q5-46 8.8-47.6M5.4-45.4 5-49.8M7-46.9l3.2.6" fill="none" stroke="${horn}" stroke-width="1.3" stroke-linecap="round"/>`; break;
    default: break;
  }
  if (L.circlet) o += `<path d="M-5.2-39.8Q0-42 5.2-39.8" fill="none" stroke="${GOLD}" stroke-width="1.2"/><circle cy="-41" r="1.1" fill="${L.circlet}" stroke-width=".4"/>`;

  const off = (w - 1) * 9.8;
  // Each thing held sits in a group of its own, so that it can be swung.
  if (L.right) o += `<g transform="translate(${off.toFixed(1)} 0)"><g class="held">${held(L.right, L)}</g></g>`;
  if (L.left) o += `<g transform="scale(-1 1) translate(${off.toFixed(1)} 0)"><g class="held off">${held(L.left, L)}</g></g>`;
  return o;
}

/** A standing figure about 46 units tall, feet at the origin. */
export const figure = (L: Look): string =>
  `<g stroke="${INK}" stroke-width=".7" stroke-linejoin="round">${L.golem ? golem(L) : person(L)}</g>`;

// ---------------------------------------------------------------- heroes

export const HERO_LOOK: Record<string, Look> = {
  // A crimson blade-dancer with twin knives.
  Arythea: { skin: '#ecc9a6', hair: '#d2381c', hairStyle: 'long', body: '#7a1826', trim: '#e2b33a', legs: '#33121a', cloak: '#4a0e18', right: 'dagger', left: 'dagger', circlet: '#ff7a4a' },
  // A knight in blue steel.
  Tovak: { broad: true, head: 'greathelm', headColor: '#b4bfcc', plume: '#3b78c4', body: '#4f73a6', trim: '#c9d2dc', legs: '#2c3f5c', cloak: '#27467a', right: 'greatsword', left: 'shield', shieldColor: '#2f5f9e' },
  // A winged dragon-mage in gold.
  Goldyx: { skin: '#62b04c', snout: true, horns: 'crest', hornColor: '#e2b33a', wings: '#d9a82c', tail: true, body: '#c99a2a', trim: '#7a5412', legs: '#4c8a3a', eyes: '#ffe36a', right: 'staff', orb: '#7dffa0' },
  // A silver-haired elf lord in white.
  Norowas: { skin: '#f2dcc2', ears: true, hair: '#f1ecdc', hairStyle: 'long', circlet: '#4fbf6a', robe: true, body: '#f3efe2', trim: '#5fae5a', cloak: '#cfc8b0', right: 'staff', orb: '#ffffff' },
  // A huntress under a wolf pelt.
  Wolfhawk: { skin: '#d9a87c', head: 'pelt', headColor: '#8a8f98', hair: '#3a2a1c', body: '#8a5f38', trim: '#4a3220', legs: '#5a4630', cloak: '#6f747e', right: 'spear', left: 'bow' },
  // An orc shaman with a skull staff.
  Krang: { broad: true, skin: '#76a04c', horns: 'orc', tusks: true, body: '#5c3a28', trim: '#b0301e', legs: '#3c2a1e', cloak: '#463424', right: 'skullstaff', eyes: '#ffd24a' },
  // An antlered druid in green.
  Braevalar: { broad: true, skin: '#dcb890', horns: 'antlers', hornColor: '#d9c7a0', hair: '#6a4526', hairStyle: 'long', beard: '#6a4526', robe: true, body: '#2f6236', trim: '#c9a23a', cloak: '#4a8040', right: 'staff', orb: '#ffb84a' },
};
const STRANGER: Look = { head: 'hood', headColor: '#555b66', body: '#555b66', cloak: '#3a3f48' };

export const heroLook = (hero: string): Look => HERO_LOOK[hero] ?? STRANGER;

/** The arched window of the hero frame (G68), in the frame's own units. */
const WINDOW = 'M-8.1-3.6V-27.5Q-8.1-36.4 0.1-38.6Q8.4-36.4 8.4-27.5V-3.6Z';
/** The outside of that frame, as the painting has it. */
const FRAME = 'M-13.4 .9V-1.9H-12.6V-27.5Q-12.4-32.6-9.8-35.9Q-5.5-40.3 0-43.1Q5.5-40.3 9.8-35.9Q12.4-32.6 12.6-27.5V-1.9H13.4V.9Z';

/**
 * A hero in the set's gothic frame (G68): their whole painting filling the arched window, the frame over it, the band of
 * their colour on the sill, and (on the map) a glow of their colour round the outside. In the frame's units: 27 wide,
 * from y -43.1 to 1. With `simple`, for very small marks, the window alone with an edge of their colour (G94). Null
 * where the set has no frame or the hero no painting.
 */
export function heroArch(hero: string, color: string, glowing: boolean, simple = false): string | null {
  const frame = extraOf('hero-frame');
  const p = portraitOf('hero', hero);
  if (!frame || !p) return null;
  const win = WINDOW;
  // A painting fills the whole window, top to sill (Sam, 2026-12-04): the hero's whole picture, as tall as the window,
  // cut at the sides about the middle, where every hero stands; the face, at the top of the painting, falls in its upper third.
  const whole = isFlat(p) ? wholeOf(hero, 'hero') ?? p : null;
  let who: string;
  if (whole) {
    const [ww, wh] = size(whole);
    const h = 35.4, w = (h * ww) / wh;
    who = picture(whole, 0.15 - w / 2, -38.8, w, h);
  } else who = picture(p, -17, -38.5, 34, 34);
  const inner = `<clipPath id="hw-${hero}"><path d="${win}"/></clipPath><path d="${win}" fill="${shade(color, 0.45)}"/><path d="${win}" fill="url(#g-tokbg)" opacity=".35"/><g clip-path="url(#hw-${hero})">${who}</g>`;
  if (simple) return `<g class="heroarch simple">${inner}<path d="${win}" fill="none" stroke="#1b1410" stroke-width="2.6"/><path d="${win}" fill="none" stroke="${color}" stroke-width="1.6"/></g>`;
  // The glow is a copy of the frame laid underneath: the painting covers its spill into the window, so the hero's
  // colour shines round the outside of the frame and never washes over the painting.
  const glow = glowing ? picture(frame, -13.5, -43.1, 27, 44.1, `style="filter: drop-shadow(0 0 1.4px ${color}) drop-shadow(0 0 2.6px ${color})"`) : '';
  // The line round the piece while the mouse is on this hero (herolink.ts), out of sight until then. It lies over the
  // glow, which would blur it, and under the painting, which it must not cover.
  const line = glowing ? `<g class="heroline"><path class="edge" d="${FRAME}"/><path d="${FRAME}"/></g>` : '';
  return `<g class="${glowing ? 'heroframe' : 'heroarch'}">${glow}${line}${inner}<path d="${win}" fill="none" stroke="${color}" stroke-width="1.1" opacity=".9"/>${picture(frame, -13.5, -43.1, 27, 44.1, 'style="filter: drop-shadow(0 0 .35px #000)"')}<rect x="-9" y="-2.9" width="18" height="2.2" rx="1" fill="${color}" stroke="#1b1410" stroke-width=".4"/></g>`;
}

/** A hero's playing piece: a painted standee on a base in the player's colour (or the drawn figure, without a painting). */
/** Whether a colour is pale enough that white drawn round it would not show. */
export const light = (hex: string): boolean => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 200;
};

export function heroPiece(hero: string, color: string, scale = 0.6): string {
  const p = portraitOf('hero', hero);
  // A light hero colour (Norowas's white) would melt into a white rim on the pale plains, so it gets a dark one (G18).
  if (!p) return `<g filter="url(#soft)"><ellipse cy="1" rx="10.5" ry="4.2" fill="${color}" stroke="${light(color) ? '#2b2418' : '#fff'}" stroke-width="1.3"/><ellipse cy="1" rx="6.5" ry="2.2" fill="#000" opacity=".25"/><g transform="scale(${scale})">${figure(heroLook(hero))}</g></g>`;
  const f = faceOf('hero', hero);
  // The set's gothic frame (G68): the hero stands in its arched window on an enamel ground of their colour, and the
  // frame glows in that colour, so it reads as a hero's piece, not a round enemy token, at any zoom.
  const framed = heroArch(hero, color, true);
  if (framed) return framed;
  // A picture with a painted background cannot stand as a cut-out, so it becomes a medallion on a stem.
  if (isFlat(p) && f) return `<g filter="url(#soft)"><ellipse cy="1.5" rx="10" ry="4" fill="${color}" stroke="#fff" stroke-width="1"/><path d="M-1.6 1V-9h3.2V1Z" fill="${shade(color, 0.6)}"/><clipPath id="hm-${hero}"><circle cy="-22" r="13"/></clipPath><circle cy="-22" r="14.5" fill="${color}" stroke="#1b1410" stroke-width=".8"/><g clip-path="url(#hm-${hero})">${picture(f, -13, -35, 26, 26)}</g><circle cy="-22" r="13.6" fill="none" stroke="url(#g-rim)" stroke-width="1.8"/></g>`;
  return `<g filter="url(#soft)"><ellipse cy="1.5" rx="12.5" ry="5" fill="${shade(color, 0.55)}" stroke="#000" stroke-width=".5"/>${picture(p, -20, -38, 40, 40)}<path d="M-12.5 1.5A12.5 5 0 0 0 12.5 1.5Z" fill="${color}" stroke="#fff" stroke-width="1.1" stroke-linejoin="round"/></g>`;
}

/** The hero's face in a round frame, as an inline picture for the panels. */
export function heroPortrait(hero: string, color: string, size = 40): string {
  // In the painted set a hero is never a circle (G94): the hero frame, as tall as the round portrait was, and narrower;
  // at very small sizes a plain arch with an edge of their colour.
  const arch = heroArch(hero, color, false, size < 24);
  if (arch) {
    const box = size < 24 ? '-9.6 -40 19.4 37.8' : '-13.5 -43.1 27 44.1';
    const [, , bw, bh] = box.split(' ').map(Number);
    // Where it stands in for a large circle, the arch is taller than the circle was, so the painting reads as well.
    const tall = size >= 30 ? Math.round(size * 1.35) : size;
    return `<svg class="art portrait arch" data-herotip="${hero}" width="${Math.round((tall * bw) / bh)}" height="${tall}" viewBox="${box}">${arch}</svg>`;
  }
  const f = faceOf('hero', hero);
  if (!f) return `<svg class="art portrait" data-herotip="${hero}" width="${size}" height="${size}" viewBox="-12 -51 24 24"><circle cy="-39" r="11.2" fill="${shade(color, 0.55)}"/><clipPath id="pc-${hero}"><circle cy="-39" r="11.2"/></clipPath><g clip-path="url(#pc-${hero})">${figure(heroLook(hero))}</g><circle cy="-39" r="11.2" fill="none" stroke="${color}" stroke-width="1.6"/></svg>`;
  return `<svg class="art portrait" data-herotip="${hero}" width="${size}" height="${size}" viewBox="0 0 112 112"><circle cx="56" cy="56" r="53" fill="url(#g-tokbg)"/><clipPath id="pc-${hero}"><circle cx="56" cy="56" r="50"/></clipPath><g clip-path="url(#pc-${hero})">${picture(f, 0, 0, 112, 112)}</g><circle cx="56" cy="56" r="50" fill="none" stroke="${color}" stroke-width="8"/><circle cx="56" cy="56" r="50" fill="none" stroke="url(#g-rim)" stroke-width="8"/><circle cx="56" cy="56" r="54.5" fill="none" stroke="#1b1410" stroke-width="2"/></svg>`;
}

/** The whole figure as an inline picture. */
export function heroStanding(hero: string, color: string, height = 96): string {
  const p = portraitOf('hero', hero);
  if (!p) return `<svg class="art" width="${(height * 0.8).toFixed(0)}" height="${height}" viewBox="-24 -58 48 62"><ellipse cy="0" rx="16" ry="4" fill="${color}" opacity=".85"/>${figure(heroLook(hero))}</svg>`;
  return `<svg class="art" width="${height}" height="${height}" viewBox="0 0 320 320"><ellipse cx="160" cy="304" rx="130" ry="14" fill="${color}" opacity=".75"/>${picture(p, 0, 0, 320, 320)}</svg>`;
}

// ---------------------------------------------------------------- units

const UTEM = '#8a3a2c';
export const UNIT_LOOK: Record<string, Look[]> = {
  'peasants': [{ head: 'kettle', headColor: '#d9b860', body: '#b08a52', right: 'pitchfork' }, { hair: '#6a4526', hairStyle: 'short', body: '#8f9a5a', right: 'mace' }],
  'herbalists': [{ head: 'hood', headColor: '#5f8a4a', robe: true, body: '#6f9a55', trim: '#e7dcae', right: 'flask' }, { hair: '#c9a060', hairStyle: 'long', robe: true, body: '#87a86a', right: 'flask' }],
  'foresters': [{ head: 'hood', headColor: '#2f5a34', body: '#3f6a3a', cloak: '#2a4a2c', left: 'bow' }, { head: 'hood', headColor: '#4a6a34', body: '#5a7a3a', left: 'bow' }],
  'utem-crossbowmen': [{ head: 'kettle', body: UTEM, trim: '#d9c7a0', right: 'crossbow' }, { head: 'kettle', body: shade(UTEM, 0.85), right: 'crossbow' }],
  'utem-guardsmen': [{ head: 'helm', body: '#7f8794', trim: UTEM, right: 'spear', left: 'shield', shieldColor: UTEM }, { head: 'helm', body: '#6f7784', right: 'spear', left: 'shield', shieldColor: UTEM }],
  'utem-swordsmen': [{ head: 'helm', plume: '#c9432f', body: '#8f97a4', trim: UTEM, right: 'sword', left: 'shield', shieldColor: UTEM }, { head: 'helm', body: '#7f8794', right: 'sword' }],
  'guardian-golems': [{ golem: true, body: '#9a9388', eyes: '#f6c63a' }, { golem: true, body: '#8a8378', eyes: '#f6c63a' }],
  'illusionists': [{ head: 'hat', headColor: '#7d55b3', robe: true, body: '#6a4aa0', trim: '#f2a0e0', right: 'orb', orb: '#f2a0e0' }, { head: 'hat', headColor: '#5d3f8f', robe: true, body: '#55397f', right: 'orb', orb: '#b9a0f2' }],
  'red-cape-monks': [{ hair: '#3a2a1c', hairStyle: 'short', robe: true, body: '#7a5a3a', cloak: '#b0301e', right: 'orb', orb: '#ff8a3a' }, { head: 'hood', headColor: '#b0301e', robe: true, body: '#6a4a2e', cloak: '#b0301e' }],
  'northern-monks': [{ hair: '#d9dde4', hairStyle: 'short', beard: '#d9dde4', robe: true, body: '#6f8296', cloak: '#bfdcf0', right: 'orb', orb: '#9fe0ff' }, { head: 'hood', headColor: '#bfdcf0', robe: true, body: '#5f7286', cloak: '#bfdcf0' }],
  'savage-monks': [{ broad: true, robe: true, body: '#4a4038', trim: '#c9a23a', right: 'mace' }, { head: 'hood', headColor: '#3a322c', robe: true, body: '#3f3630', right: 'mace' }],
  'fire-golems': [{ golem: true, body: '#5a4038', eyes: '#ff8a2a', glow: '#ff6a1a' }, { golem: true, body: '#4a342e', eyes: '#ff8a2a' }],
  'ice-golems': [{ golem: true, body: '#a9cfe6', eyes: '#eaffff', glow: '#7fd4ff' }, { golem: true, body: '#93bdd6', eyes: '#eaffff' }],
  'fire-mages': [{ head: 'hat', headColor: '#b0301e', beard: '#5a3a20', robe: true, body: '#a02a1c', trim: '#f6c63a', right: 'staff', orb: '#ff8a2a', glow: '#ff6a1a' }, { head: 'hat', headColor: '#8a2416', robe: true, body: '#7a2014', right: 'staff', orb: '#ff8a2a' }],
  'ice-mages': [{ head: 'hat', headColor: '#2f6aa8', beard: '#e9eef4', robe: true, body: '#2f6aa8', trim: '#cfeaf8', right: 'staff', orb: '#9fe8ff', glow: '#7fd4ff' }, { head: 'hat', headColor: '#25558a', robe: true, body: '#25558a', right: 'staff', orb: '#9fe8ff' }],
  'amotep-gunners': [{ broad: true, head: 'greathelm', headColor: '#b98a4a', plume: '#c9432f', body: '#8a6a3a', trim: '#e2b33a', right: 'crossbow', glow: '#ff7a2a' }, { head: 'greathelm', headColor: '#a47a40', body: '#7a5c32', right: 'crossbow' }],
  'amotep-freezers': [{ broad: true, head: 'greathelm', headColor: '#cfe2ee', plume: '#7fd4ff', body: '#8fb4cc', trim: '#eaf7ff', right: 'sword', left: 'shield', shieldColor: '#5fa4cc', glow: '#7fd4ff' }, { head: 'greathelm', headColor: '#b9d0de', body: '#7fa2ba', right: 'sword' }],
  'altem-mages': [{ head: 'hood', headColor: '#f3efe2', robe: true, body: '#f3efe2', trim: '#e2b33a', cloak: '#d9c890', right: 'staff', orb: '#c58cff', eyes: '#c58cff', glow: '#b07cff' }, { head: 'hood', headColor: '#e2dccb', robe: true, body: '#e2dccb', trim: '#e2b33a', right: 'staff', orb: '#ff8a5a' }],
  'altem-guardians': [{ broad: true, head: 'greathelm', headColor: '#e9d9a0', plume: '#ffffff', body: '#e9e4d2', trim: '#e2b33a', cloak: '#c9b060', right: 'greatsword', left: 'shield', shieldColor: '#d9b84a' }, { broad: true, head: 'greathelm', headColor: '#d9c990', body: '#d9d4c2', trim: '#e2b33a', right: 'spear', left: 'shield', shieldColor: '#d9b84a' }],
};

// ---------------------------------------------------------------- enemies

const ORC = '#76a04c';
const ENEMY_LOOK: Record<string, Look> = {
  'prowlers': { skin: ORC, tusks: true, hair: '#2a2218', hairStyle: 'short', body: '#5a4630' },
  'diggers': { skin: ORC, tusks: true, head: 'kettle', headColor: '#8a6a3a', body: '#6a5236' },
  'cursed-hags': { skin: '#a9c48a', hair: '#cfd2c4', hairStyle: 'long', head: 'hood', headColor: '#3c3344', body: '#3c3344', eyes: '#d6ff5a' },
  'wolf-riders': { skin: ORC, tusks: true, head: 'pelt', headColor: '#7a7468', body: '#5a4630' },
  'ironclads': { skin: ORC, head: 'greathelm', headColor: '#6f7680', horns: 'orc', hornColor: '#4a4f58', body: '#565c66', broad: true },
  'orc-summoners': { skin: ORC, head: 'skullmask', horns: 'orc', body: '#4a2a3a', eyes: '#c58cff', broad: true },
  'crossbowmen': { head: 'kettle', body: '#7a6a52' },
  'guardsmen': { head: 'helm', body: '#7f8794', broad: true },
  'swordsmen': { head: 'helm', plume: '#c9432f', body: '#8f97a4' },
  'golems': { golem: true, body: '#9a9388', eyes: '#f6c63a' },
  'monks': { head: 'hood', headColor: '#6a4a2e', body: '#6a4a2e' },
  'illusionists': { head: 'hat', headColor: '#7d55b3', body: '#6a4aa0', eyes: '#f2a0e0' },
  'ice-mages': { head: 'hat', headColor: '#2f6aa8', beard: '#e9eef4', body: '#2f6aa8' },
  'ice-golems': { golem: true, body: '#a9cfe6', eyes: '#eaffff' },
  'fire-mages': { head: 'hat', headColor: '#b0301e', beard: '#5a3a20', body: '#a02a1c' },
  'fire-golems': { golem: true, body: '#5a4038', eyes: '#ff8a2a' },
  'minotaur': { skin: '#8a5a3a', snout: true, horns: 'bull', body: '#5a3a28', broad: true, eyes: '#ff5a3a' },
  'gargoyle': { skin: '#8f929b', horns: 'orc', hornColor: '#6f727b', ears: true, wings: '#6f727b', body: '#7f828b', eyes: '#ffe36a' },
  'medusa': { skin: '#9ac48a', hair: '#3f8a4a', hairStyle: 'snakes', body: '#4a6a5a', eyes: '#ffe36a' },
  'werewolf': { skin: '#7a6450', snout: true, head: 'pelt', headColor: '#5a4a3a', body: '#4a3c30', eyes: '#ffd24a', broad: true },
  'freezers': { head: 'greathelm', headColor: '#cfe2ee', plume: '#7fd4ff', body: '#8fb4cc', broad: true },
  'gunners': { head: 'greathelm', headColor: '#b98a4a', plume: '#c9432f', body: '#8a6a3a', broad: true },
  'altem-guardsmen': { head: 'greathelm', headColor: '#e9d9a0', plume: '#ffffff', body: '#e9e4d2', broad: true },
  'altem-mages': { head: 'hood', headColor: '#f3efe2', body: '#f3efe2', eyes: '#c58cff' },
};
const DRAGON: Record<string, [string, string]> = {
  'swamp-dragon': ['#6f8a3a', '#d6ff5a'], 'fire-dragon': ['#c9432f', '#ffe36a'], 'ice-dragon': ['#8fc8e6', '#ffffff'], 'high-dragon': ['#7a4ab0', '#ffb84a'],
};

function dragonHead(color: string, eye: string): string {
  return `<g transform="translate(0 -38.6) scale(1.12)" stroke="${INK}" stroke-width=".6" stroke-linejoin="round"><path d="M0 8Q-7 3-5-4L-8.4-9.4-2-6Q0-8 2-6L8.4-9.4 5-4Q7 3 0 8Z" fill="${color}"/><path d="M-2.4 2.2Q0 .4 2.4 2.2L1.6 6.2Q0 7.6-1.6 6.2Z" fill="${shade(color, 1.3)}"/><path d="M-4.2-2.2-1.2-.6-4 .2ZM4.2-2.2 1.2-.6 4 .2Z" fill="${eye}"/><path d="M0-6v3.4M-1.6-4.6l1.6 1 1.6-1" fill="none" stroke-width=".5"/><circle cx="-.8" cy="5.2" r=".35" fill="${INK}" stroke="none"/><circle cx=".8" cy="5.2" r=".35" fill="${INK}" stroke="none"/></g>`;
}

function wormMaw(): string {
  const teeth = Array.from({ length: 9 }, (_, i) => {
    const a = (i * 2 * Math.PI) / 9;
    const p = (r: number, d: number) => `${(r * Math.cos(a + d)).toFixed(1)} ${(r * Math.sin(a + d)).toFixed(1)}`;
    return `M${p(5.8, -0.22)}L${p(2.6, 0)}L${p(5.8, 0.22)}Z`;
  }).join('');
  return `<g transform="translate(0 -39)" stroke="${INK}" stroke-width=".6"><circle r="8.8" fill="#b9889a"/><circle r="8.8" fill="none" stroke="#8a5a6c" stroke-width="1.6" stroke-dasharray="2.4 2"/><circle r="5.8" fill="#3a1420"/><path d="${teeth}" fill="${BONE}" stroke-width=".3"/></g>`;
}

/** Whether an enemy has a portrait of its own. */
export const hasEnemyLook = (id: string): boolean => id in DRAGON || id === 'crypt-worm' || id in ENEMY_LOOK;

/** Head-and-shoulders of an enemy, drawn in the box x -10..10, y -49.5..-29.5. */
export function enemyBust(id: string): string {
  if (DRAGON[id]) return dragonHead(...DRAGON[id]);
  if (id === 'crypt-worm') return wormMaw();
  const look = ENEMY_LOOK[id];
  return look ? figure(look) : figure(STRANGER);
}
