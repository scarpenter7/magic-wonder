import { CARDS, UNIT } from '../engine';
import { UNIT_LOOK, figure } from './figures';
import { objectOf, picture, portraitOf, sceneOf, size } from './painted';

/**
 * Card illustrations. Each picture is a painted backdrop for the card's colour or kind, with one or
 * more objects in front that say what the card does. All drawn here; nothing is taken from the
 * board game's artwork.
 */

const RED = '#c9432f';
const BLUE = '#3b78c4';
const GREEN = '#3f9a4d';
const WHITE = '#f5f1e4';
const GOLDC = '#e2b33a';

// ---------------------------------------------------------------- objects, drawn around (0,0) in a box of about -18..18

const sword = `<path d="M-1.7 6V-14L0-18.5 1.7-14V6Z" fill="#e4ebf2"/><path d="M0-14V5" stroke-width=".4" opacity=".5"/><path d="M-6 6h12v2.4h-12Z" fill="${GOLDC}"/><path d="M-1.2 8.4h2.4v6h-2.4Z" fill="#6a4020"/><circle cy="15.8" r="1.9" fill="${GOLDC}"/>`;
const flame = `<path d="M0-17Q9-7 6 0Q10-2 10-6Q15 6 0 16Q-15 6-9-5Q-8 0-5 1Q-8-8 0-17Z" fill="#f2792a"/><path d="M0-4Q5 2 0 12Q-6 6-2 0Q-1 2 0-4Z" fill="#ffe08a" stroke="none"/>`;
const crystal = (c: string) => `<path d="M0-17 10-6 0 17-10-6Z" fill="${c}"/><path d="M-10-6H10M0-17-4-6 0 17 4-6Z" fill="none" stroke="#fff" stroke-width=".8" opacity=".7"/>`;
const at = (inner: string, x: number, y: number, s: number, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${inner}</g>`;

const OBJ: Record<string, (c: string) => string> = {
  boot: () => `<path d="M-5-15h9v15q8 1 10 6v4h-21v-9q2-2 2-6Z" fill="#8a5a30"/><path d="M-7 8h21v2.6h-21Z" fill="#4a2f18"/><path d="M-5-15h9v4h-9Z" fill="#c9a060"/><path d="M-2-6h4M-2-2h4" stroke-width=".7"/>`,
  wing: () => `<path d="M-16 7Q-12-14 15-15Q6-10 8-6Q2-6 3-1Q-3-2-2 3Q-9 1-16 7Z" fill="#fdfaf0"/><path d="M-11 2Q-4-8 9-12M-7 3Q-1-3 5-5" fill="none" stroke-width=".7"/>`,
  sword: () => sword,
  swords: () => at(sword, 0, 0, 1, 38) + at(sword, 0, 0, 1, -38),
  shield: (c) => `<path d="M-11-13H11V0Q11 10 0 15Q-11 10-11 0Z" fill="${c}"/><path d="M0-13V15M-11-3H11" stroke="#fff" stroke-width="2" opacity=".8" fill="none"/>`,
  arrow: () => `<path d="M-15 12 9-12" stroke="#1b1410" stroke-width="3.4" fill="none"/><path d="M-15 12 9-12" stroke="#8a5a30" stroke-width="2" fill="none"/><path d="M14.5-17.5 12-7 4-15Z" fill="#e4ebf2"/><path d="M-15 12l-1-6.5 4.5 3.5 3-1-2 4.5 3 3.5Z" fill="${RED}"/>`,
  bow: () => `<path d="M-6-16Q14 0-6 16" fill="none" stroke="#1b1410" stroke-width="3.8"/><path d="M-6-16Q14 0-6 16" fill="none" stroke="#8a5a30" stroke-width="2.4"/><path d="M-6-16V16" stroke="#eee" stroke-width=".7" fill="none"/><path d="M-12 0H10" stroke="#6a4020" stroke-width="1.5"/><path d="M15 0 8-3.2V3.2Z" fill="#e4ebf2"/>`,
  flame: () => flame,
  ice: () => `<path d="M-13-6-8 2-10 12-14 4ZM13-6 8 2 10 12 14 4Z" fill="#9fd4f2"/><path d="M0-18 6-4 3 16-3 16-6-4Z" fill="#cdeeff"/><path d="M0-18V16M-6-4H6" stroke="#fff" stroke-width=".8" fill="none"/>`,
  snowflake: () => {
    const d = 'M0-16V16M-14-8 14 8M-14 8 14-8M0-10l-3-3M0-10l3-3M0 10l-3 3M0 10l3 3M-9-5h-4M-9-5l-1-4M9 5h4M9 5l1 4M-9 5h-4M-9 5l-1 4M9-5h4M9-5l1-4';
    return `<path d="${d}" stroke="#1b1410" stroke-width="3.6" fill="none" stroke-linecap="round"/><path d="${d}" stroke="#eaf7ff" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  },
  crystal,
  crystals: (c) => at(crystal(c), -9, 4, 0.7, -14) + at(crystal(c), 9, 4, 0.7, 14) + at(crystal(c), 0, -2, 1),
  die: (c) => `<rect x="-11" y="-11" width="22" height="22" rx="5" fill="#f6f1e6" transform="rotate(12)"/><circle r="6" fill="${c}"/><circle cx="-2" cy="-2" r="1.6" fill="#fff" stroke="none" opacity=".6"/>`,
  eye: (c) => `<path d="M-16 0Q0-14 16 0Q0 14-16 0Z" fill="#fdfaf0"/><circle r="6" fill="${c}"/><circle r="2.6" fill="#111" stroke="none"/><circle cx="-2" cy="-2" r="1.2" fill="#fff" stroke="none"/>`,
  skull: () => `<path d="M-10-4Q-10-15 0-15Q10-15 10-4Q10 2 6 4V9H-6V4Q-10 2-10-4Z" fill="#efe8d6"/><circle cx="-4" cy="-4" r="2.8" fill="#221" stroke="none"/><circle cx="4" cy="-4" r="2.8" fill="#221" stroke="none"/><path d="M0 0l-1.6 3h3.2Z" fill="#221" stroke="none"/><path d="M-3 6v3M0 6v3M3 6v3" stroke-width=".8"/>`,
  heart: (c) => `<path d="M0 15C-18 2-14-12-6-12Q-2-12 0-7Q2-12 6-12C14-12 18 2 0 15Z" fill="${c}"/><path d="M-9-6Q-8-9-5-9" stroke="#fff" stroke-width="1.4" fill="none" opacity=".7"/>`,
  leaf: () => `<path d="M-12 12Q-14-10 12-14Q14 10-12 12Z" fill="#5fae4a"/><path d="M-12 12Q0 0 8-10M-4 4l-1-7M0 0l6 1" fill="none" stroke-width=".8"/>`,
  tree: () => `<path d="M-2 16V4h4v12Z" fill="#6a4020"/><path d="M0-18 11-2H5L13 8H-13L-5-2H-11Z" fill="#2f7a3c"/><path d="M0-18 3-12-2-10Z" fill="#7fc98a" stroke="none"/>`,
  crown: () => `<path d="M-13 8V-8l6.5 7L0-12 6.5-1 13-8V8Z" fill="${GOLDC}"/><path d="M-13 8h26v4h-26Z" fill="#c9952a"/><circle cy="-12" r="1.9" fill="${RED}"/><circle cx="-13" cy="-8" r="1.6" fill="${BLUE}"/><circle cx="13" cy="-8" r="1.6" fill="${GREEN}"/>`,
  scroll: () => `<path d="M-11-12h20q3 0 3 3v19q0 3-3 3h-20q3-1 3-4v-17q0-3-3-4Z" fill="#f4e7c0"/><path d="M-11-12q-4 0-4 4h7M-4-5h10M-4 0h10M-4 5h6" fill="none" stroke-width=".9"/><circle cx="6" cy="9" r="2.8" fill="${RED}"/>`,
  book: () => `<path d="M-15-9Q-7-13 0-9Q7-13 15-9V11Q7 7 0 11Q-7 7-15 11Z" fill="#f4e7c0"/><path d="M0-9V11M-11-5q4-2 8 0M-11 0q4-2 8 0M3-5q4-2 8 0M3 0q4-2 8 0" fill="none" stroke-width=".8"/>`,
  chalice: (c) => `<path d="M-9-13H9Q9 0 2 2V9h5v3H-7V9h5V2Q-9 0-9-13Z" fill="${GOLDC}"/><path d="M-7-11H7Q7-7 0-7Q-7-7-7-11Z" fill="${c}" stroke="none"/>`,
  hourglass: () => `<path d="M-9-15H9V-12Q9-4 2 0Q9 4 9 12V15H-9V12Q-9 4-2 0Q-9-4-9-12Z" fill="#cfe8f5"/><path d="M-5 12Q0 4 5 12ZM-4-8H4L0-3Z" fill="${GOLDC}" stroke="none"/><path d="M-11-16.6h22v2.8h-22ZM-11 13.8h22v2.8h-22Z" fill="#7a4a20"/>`,
  compass: () => `<circle r="14" fill="#f4e7c0"/><circle r="11" fill="none" stroke-width=".7"/><path d="M0-11 3 0H-3Z" fill="${RED}"/><path d="M0 11 3 0H-3Z" fill="#445"/><circle r="1.2" fill="${GOLDC}"/>`,
  bridge: () => `<path d="M-17 8Q0-16 17 8H13Q0-9-13 8Z" fill="#cdeeff"/><path d="M-17 8h34v3.4h-34Z" fill="#9fd4f2"/><path d="M-9 0v8M0-4V8M9 0V8" stroke-width=".9"/>`,
  boulder: () => `<path d="M-13 4Q-15-8-4-13Q8-16 13-5Q16 6 6 12Q-8 15-13 4Z" fill="#8a8f84"/><path d="M-6-8l3 6-5 5M5-9l-1 7 6 3" fill="none" stroke-width=".9"/><path d="M-9-6Q-4-11 3-11" stroke="#fff" stroke-width="1.2" fill="none" opacity=".4"/>`,
  bolt: (c) => `<path d="M4-18-10 2H-1L-5 18 11-4H2Z" fill="${c}"/>`,
  tornado: () => `<path d="M-15-14H15Q10-9-8-9ZM-10-6H11Q6-2-6-2ZM-6 1H7Q3 5-3 5ZM-3 8H4L0 17Z" fill="#eef4f8"/>`,
  crack: () => `<path d="M-17 10-8 6-4-4 2 0 6-12 10-2 17-6V16H-17Z" fill="#5a4530"/><path d="M-4-4 0 6-3 12M6-12l2 10 5 6" fill="none" stroke="#f2792a" stroke-width="1.6"/>`,
  tower: () => `<path d="M-6 16V-8h12V16Z" fill="#b9bcc4"/><path d="M-8-8v-5h3.2v2.5h3.2V-13h3.2v2.5h3.2V-13H8v5Z" fill="#cfd2d9"/><path d="M-2 16V9a2 2 0 0 1 4 0v7Z" fill="#332" stroke="none"/><path d="M-6-2l5 4-3 6" fill="none" stroke-width=".9"/>`,
  ring: (c) => `<circle cy="4" r="10" fill="none" stroke="#1b1410" stroke-width="5"/><circle cy="4" r="10" fill="none" stroke="${GOLDC}" stroke-width="3.2"/><path d="M0-16 6.5-8.5 0-1-6.5-8.5Z" fill="${c}"/><path d="M-6.5-8.5h13" stroke="#fff" stroke-width=".7" opacity=".7"/>`,
  horn: () => `<path d="M-15 8Q-13-4 0-8Q10-11 14-17Q16-7 6 0Q-2 5-9 12Z" fill="#e6d2a6"/><path d="M-3-6 2 2M5-10l5 6" fill="none" stroke="#c9952a" stroke-width="1.8"/><path d="M-15 8-9 12" stroke="#c9952a" stroke-width="3"/>`,
  bag: (c) => `<path d="M-7-9Q-15 2-12 11Q-10 16 0 16Q10 16 12 11Q15 2 7-9Z" fill="#a8743a"/><path d="M-7-9Q0-6 7-9L5-14Q0-11-5-14Z" fill="#8a5a28"/><circle cy="4" r="4.8" fill="${c}"/>`,
  sun: () => `<path d="M0-17v5M0 12v5M-17 0h5M12 0h5M-12-12l3.5 3.5M8.5 8.5 12 12M-12 12l3.5-3.5M8.5-8.5 12-12" stroke="#1b1410" stroke-width="4.2" stroke-linecap="round"/><path d="M0-17v5M0 12v5M-17 0h5M12 0h5M-12-12l3.5 3.5M8.5 8.5 12 12M-12 12l3.5-3.5M8.5-8.5 12-12" stroke="#f6c63a" stroke-width="2.6" stroke-linecap="round"/><circle r="7.5" fill="#f6c63a"/><circle cx="-2" cy="-2" r="2.4" fill="#fff" stroke="none" opacity=".5"/>`,
  moon: () => `<path d="M5-15A15 15 0 1 0 5 15A11.5 11.5 0 1 1 5-15Z" fill="#dfe4f5"/>`,
  axe: () => `<path d="M-1.4-16h2.8V17h-2.8Z" fill="#6a4020"/><path d="M1.4-14Q13-14 13-3Q7-7 1.4-5Z" fill="#dfe6ee"/><path d="M-1.4-14Q-9-13-10-6Q-5-8-1.4-7Z" fill="#b9c2cc"/>`,
  drop: (c) => `<path d="M0-16Q12 2 0 15Q-12 2 0-16Z" fill="${c}"/><path d="M-4 3Q-4-3 0-8" stroke="#fff" stroke-width="1.2" fill="none" opacity=".5"/>`,
  feet: () => `<path d="M-9 9q-4-6 0-12q4 2 3 8q-1 4-3 4ZM6-1q-4-6 0-12q4 2 3 8q-1 4-3 4Z" fill="#fdfaf0"/>`,
  sickle: () => `<path d="M-2 16 1 2" stroke="#1b1410" stroke-width="4.4"/><path d="M-2 16 1 2" stroke="#8a5a30" stroke-width="3"/><path d="M1 2Q-12-4-4-16Q12-14 8 0Q6-9-2-9Q-5-4 1 2Z" fill="#dfe6ee"/>`,
  star: (c) => `<path d="M0-17 4-4 17 0 4 4 0 17-4 4-17 0-4-4Z" fill="${c}"/>`,
  cloud: () => `<path d="M-13 4Q-18 4-17-2Q-16-7-10-6Q-8-13 0-12Q7-13 9-6Q16-7 17-1Q17 4 12 4Z" fill="#dfe4ee"/>`,
  hand: () => `<path d="M-6 15V2L-11-4q-1-3 2-3l4 4V-12q0-2.4 2-2.4t2 2.4v-3q0-2.4 2-2.4t2 2.4v2q0-2.2 2-2.2t2 2.2V4q0 8-5 11Z" fill="#e8c4a0"/><path d="M-1-12v8M3-13v9" stroke-width=".7"/>`,
  wind: () => `<path d="M-16-6H4q6 0 6-5t-5-5M-16 1H10q6 0 6 5t-5 5M-16 8H-2" fill="none" stroke="#1b1410" stroke-width="4" stroke-linecap="round"/><path d="M-16-6H4q6 0 6-5t-5-5M-16 1H10q6 0 6 5t-5 5M-16 8H-2" fill="none" stroke="#eef4f8" stroke-width="2.4" stroke-linecap="round"/>`,
  fist: () => `<path d="M-6 8h10v8h-10Z" fill="#8a5a30"/><path d="M-9-6q0-4 4-4h10q5 0 5 5v7q0 6-6 6H-3q-6 0-6-6Z" fill="#e8c4a0"/><path d="M-4-10v8M1-10v8M6-9v7M-9-1H6" fill="none" stroke-width=".9"/>`,
  coin: () => `<circle r="8" fill="${GOLDC}"/><circle r="5" fill="none" stroke-width=".8"/>`,
  gem: (c) => `<path d="M-8-6h16l5 6L0 14-13 0Z" fill="${c}"/><path d="M-13 0h26M-8-6-4 0 0 14 4 0 8-6" fill="none" stroke="#fff" stroke-width=".7" opacity=".7"/>`,
  lotus: () => `<path d="M-14-2Q-4-2 0 8Q-12 8-14-2ZM14-2Q4-2 0 8Q12 8 14-2Z" fill="#f2b8d2"/><path d="M0-13Q7-4 0 8Q-7-4 0-13Z" fill="#f7d6e6"/><path d="M-12 10Q0 16 12 10" fill="none" stroke="#1b1410" stroke-width="3.4"/><path d="M-12 10Q0 16 12 10" fill="none" stroke="#5fae4a" stroke-width="2"/>`,
  catapult: () => `<path d="M-16 12h30l-3-6h-24Z" fill="#7a4a22"/><circle cx="-10" cy="13" r="4.4" fill="#5a3a1c"/><circle cx="9" cy="13" r="4.4" fill="#5a3a1c"/><path d="M-4 6 2-9l3 1-3 14Z" fill="#8a5a30"/><path d="M12-16-9 3l2 2.4 21-19Z" fill="#9a6a38"/><circle cx="-9.5" cy="2" r="4" fill="#8a8f84"/><path d="M14-18.4h4v4h-4Z" fill="#5a3a1c"/>`,
};

// ---------------------------------------------------------------- backdrops, drawn on a 120 by 68 canvas

const dots = (pts: [number, number, number][], fill: string, op = 0.8) => pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${op}"/>`).join('');
const rays = (cx: number, cy: number, fill: string) =>
  Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (1.05 + i * 0.1125); const b = a + 0.05; const p = (t: number) => `${(cx + 150 * Math.cos(t)).toFixed(0)} ${(cy + 150 * Math.sin(t)).toFixed(0)}`; return `<path d="M${cx} ${cy}L${p(a)}L${p(b)}Z" fill="${fill}" opacity=".13"/>`; }).join('');

const BACK: Record<string, (accent: string) => string> = {
  red: () => `<rect width="120" height="68" fill="url(#bd-red)"/><circle cx="88" cy="44" r="13" fill="#ffd68a" opacity=".75"/><path d="M0 50 14 38 24 46 38 32 52 45 66 37 80 48 96 35 108 44 120 37V68H0Z" fill="#2a0d10"/><path d="M0 58 20 50 44 56 70 48 96 57 120 50V68H0Z" fill="#170608"/>${dots([[14, 20, 1], [30, 12, 0.8], [52, 22, 1.1], [70, 10, 0.8], [104, 18, 1], [40, 30, 0.7]], '#ffb35a')}`,
  blue: () => `<rect width="120" height="68" fill="url(#bd-blue)"/><path d="M0 54 16 28 28 47 44 24 60 50 78 30 92 47 106 32 120 46V68H0Z" fill="#dff1fb"/><path d="M16 28 28 47 20 50ZM44 24 60 50 48 52ZM78 30 92 47 82 50ZM106 32 120 46 110 50Z" fill="#8fbfe2"/><path d="M0 60Q30 52 60 60T120 58V68H0Z" fill="#f4fbff"/>${dots([[10, 12, 1], [26, 20, 0.8], [58, 10, 1], [74, 18, 0.7], [98, 12, 1], [112, 24, 0.8], [40, 8, 0.7]], '#fff')}`,
  green: () => `<rect width="120" height="68" fill="url(#bd-green)"/>${rays(96, -6, '#fff8c0')}<path d="M8 68V30h4v38ZM28 68V22h5v46ZM92 68V26h5v42ZM110 68V34h4v34Z" fill="#17301c"/><path d="M-6 34Q10 8 26 30ZM14 26Q31 -4 48 26ZM78 30Q95 0 112 28ZM98 38Q112 14 128 38Z" fill="#1f4a28"/><path d="M0 60Q30 52 60 59T120 56V68H0Z" fill="#234f2a"/>${dots([[46, 40, 1], [60, 30, 0.8], [72, 44, 1], [54, 50, 0.7]], '#e9ffb0', 0.7)}`,
  white: () => `<rect width="120" height="68" fill="url(#bd-white)"/>${rays(60, 74, '#fff')}<ellipse cx="22" cy="20" rx="18" ry="5" fill="#fff" opacity=".65"/><ellipse cx="34" cy="16" rx="12" ry="4.4" fill="#fff" opacity=".65"/><ellipse cx="96" cy="26" rx="20" ry="5" fill="#fff" opacity=".55"/><ellipse cx="86" cy="22" rx="10" ry="4" fill="#fff" opacity=".55"/><path d="M0 60Q30 54 60 60T120 57V68H0Z" fill="#b9ad8e"/>`,
  spell: (c) => `<rect width="120" height="68" fill="url(#bd-spell)"/>${dots([[8, 10, 0.8], [22, 30, 0.6], [36, 8, 0.9], [84, 12, 0.7], [100, 28, 0.9], [112, 8, 0.6], [14, 52, 0.7], [106, 54, 0.8], [60, 6, 0.6]], '#fff')}<g fill="none" stroke="${c}" opacity=".85"><circle cx="60" cy="34" r="27" stroke-width="1.2"/><circle cx="60" cy="34" r="23" stroke-width=".6" stroke-dasharray="3 2.4"/><path d="M60 7 83.4 47.5H36.6ZM60 61 36.6 20.5H83.4Z" stroke-width=".7"/></g><circle cx="60" cy="34" r="22" fill="${c}" opacity=".22"/>`,
  artifact: () => `<rect width="120" height="68" fill="url(#bd-art)"/><circle cx="60" cy="32" r="34" fill="url(#g-gold)"/>${rays(60, 34, '#ffe9a0')}<path d="M34 68l7-9h38l7 9Z" fill="#4a3a26"/><path d="M41 59h38l-2-3H43Z" fill="#6a5636"/>`,
  wound: () => `<rect width="120" height="68" fill="url(#bd-wound)"/><path d="M22 10 50 58M40 6 70 62M62 8 88 56" stroke="#2a0508" stroke-width="5" stroke-linecap="round"/><path d="M22 10 50 58M40 6 70 62M62 8 88 56" stroke="#e23a3a" stroke-width="1.6" stroke-linecap="round"/>`,
  village: () => `<rect width="120" height="68" fill="url(#bd-village)"/><path d="M0 46Q30 34 60 44T120 40V68H0Z" fill="#8fb866"/><path d="M0 56Q40 46 80 54T120 52V68H0Z" fill="#6f9a4c"/><path d="M8 44v-9l7-6 7 6v9Z" fill="#efe1c2" stroke="#5a4028" stroke-width=".8"/><path d="M6 36l9-8 9 8" fill="none" stroke="#a8452f" stroke-width="2.4"/><path d="M96 42v-7l6-5 6 5v7Z" fill="#f4e9cf" stroke="#5a4028" stroke-width=".8"/><path d="M94 36l8-7 8 7" fill="none" stroke="#b9553a" stroke-width="2.2"/>`,
  keep: () => `<rect width="120" height="68" fill="url(#bd-keep)"/><path d="M0 68V26h8v-5h7v5h8v-5h7v5h8v-5h7v5h8v-5h7v5h8v-5h7v5h8v-5h7v5h8v-5h7v5h7V68Z" fill="#8a8f99"/><path d="M0 40h120M0 54h120M18 26v14M48 26v14M78 26v14M108 26v14M33 40v14M63 40v14M93 40v14" stroke="#6a6f79" stroke-width=".8"/><path d="M0 62h120v6H0Z" fill="#5a5f69"/>`,
  monastery: () => `<rect width="120" height="68" fill="url(#bd-monastery)"/><path d="M0 68V18h120v50h-14V40a11 11 0 0 0-22 0v28H71V40a11 11 0 0 0-22 0v28H36V40a11 11 0 0 0-22 0v28Z" fill="#c9b48a"/><path d="M0 18h120v4H0Z" fill="#a8452f"/><path d="M0 62h120v6H0Z" fill="#9a8662"/>`,
  mageTower: () => `<rect width="120" height="68" fill="url(#bd-spell)"/>${dots([[10, 10, 0.8], [30, 22, 0.6], [50, 8, 0.9], [76, 16, 0.7], [112, 10, 0.8], [20, 40, 0.6]], '#fff')}<path d="M92 68 94 26h12l2 42Z" fill="#3a2d5c"/><path d="M90 26 100 6 110 26Z" fill="#5a3f8f"/><rect x="98" y="34" width="4" height="7" rx="2" fill="#ffe680"/><circle cx="100" cy="6" r="2" fill="#ffe680"/><path d="M0 58Q30 50 60 58T120 55V68H0Z" fill="#231a3c"/>`,
  city: () => `<rect width="120" height="68" fill="url(#bd-city)"/>${rays(60, 76, '#fff')}<path d="M0 68V34h10v-4h5v4h10V20h4l4-9 4 9h4v14h12v-4h5v4h10V16h4l5-10 5 10h4v18h10v-4h5v4h10V68Z" fill="#efe9d6"/><path d="M29 20l4-9 4 9ZM79 16l5-10 5 10Z" fill="#c9a23a"/><path d="M0 46h120M0 58h120" stroke="#cfc6a8" stroke-width=".8"/><path d="M52 68V54a8 8 0 0 1 16 0v14Z" fill="#6a5636"/>`,
};

/** Washes of colour behind the painted figures: top, bottom, a light and a dark. */
const WASH: Record<string, [string, string, string, string]> = {
  red: ['#2a0d10', '#8a2a1c', '#f08a4a', '#1a0508'], blue: ['#0d1f3d', '#2c5f9e', '#a9d8f8', '#081428'], green: ['#0f2a18', '#3a7a40', '#c9e89a', '#07180c'],
  white: ['#4a4a52', '#b9ad90', '#fff6dc', '#3a3a48'], spell: ['#120c2a', '#3a2a6a', '#b9a0ff', '#080418'], artifact: ['#2a1c0c', '#7a5a24', '#ffe9a0', '#140c04'],
  wound: ['#1a0406', '#6a1414', '#d9433a', '#0a0102'], village: ['#5a7a8a', '#8aa86a', '#f3f0c0', '#2a4a2a'], keep: ['#3a404c', '#8a8f99', '#d9dde4', '#1c2028'],
  monastery: ['#5a4028', '#c9a870', '#fff0c0', '#2a1c10'], mageTower: ['#1c1438', '#5a3f8f', '#c9a0ff', '#0c0820'], city: ['#6a6450', '#e0d4a8', '#ffffff', '#3a3628'],
};

/** A soft, painted-looking backdrop: a gradient with a few blurred patches of light and shade, placed by the card's name. */
function wash(theme: string, seed: string): string {
  const [, , light, dark] = WASH[theme] ?? WASH.white;
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const n = (k: number, lo: number, hi: number) => lo + ((h >>> (k * 5)) % 100) / 100 * (hi - lo);
  return `<rect width="120" height="68" fill="url(#bw-${WASH[theme] ? theme : 'white'})"/><g filter="url(#paint)">` +
    `<ellipse cx="${n(0, 20, 100).toFixed(0)}" cy="${n(1, 8, 30).toFixed(0)}" rx="34" ry="16" fill="${light}" opacity=".5"/>` +
    `<ellipse cx="${n(2, 10, 110).toFixed(0)}" cy="${n(3, 30, 60).toFixed(0)}" rx="26" ry="14" fill="${light}" opacity=".28"/>` +
    `<ellipse cx="${n(4, 0, 40).toFixed(0)}" cy="${n(5, 40, 70).toFixed(0)}" rx="30" ry="18" fill="${dark}" opacity=".6"/>` +
    `<ellipse cx="${n(1, 80, 120).toFixed(0)}" cy="${n(3, 45, 72).toFixed(0)}" rx="32" ry="18" fill="${dark}" opacity=".55"/></g>` +
    `<ellipse cx="60" cy="30" rx="34" ry="30" fill="url(#g-halo)" opacity=".5"/>`;
}

/** Shared gradients for the backdrops, added once to the page's definitions. */
export function cardArtDefs(): string {
  const v = (id: string, stops: [number, string][]) => `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  return Object.entries(WASH).map(([k, [top, bottom]]) => v(`bw-${k}`, [[0, top], [1, bottom]])).join('') + v('bd-red', [[0, '#2a0a14'], [0.55, '#a02a22'], [0.8, '#f0a050']]) + v('bd-blue', [[0, '#0b1f3f'], [0.6, '#2f6fb8'], [1, '#cfeaf8']]) +
    v('bd-green', [[0, '#0e2a18'], [0.6, '#2f7a40'], [1, '#bfe08a']]) + v('bd-white', [[0, '#4a5a80'], [0.55, '#c9b9a0'], [0.9, '#fff3d0']]) +
    v('bd-spell', [[0, '#0c0820'], [1, '#33226a']]) + v('bd-art', [[0, '#1c1208'], [1, '#6a4a1c']]) + v('bd-wound', [[0, '#3a0a0e'], [1, '#8a1c1c']]) +
    v('bd-village', [[0, '#7fb6e6'], [0.7, '#e9f2d0']]) + v('bd-keep', [[0, '#5a6a80'], [1, '#b9c2cc']]) + v('bd-monastery', [[0, '#e9c98a'], [1, '#f6e9c0']]) +
    v('bd-city', [[0, '#8fb0d6'], [0.6, '#f3e6b0'], [1, '#fff6d6']]) +
    `<radialGradient id="g-gold"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".85"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="g-cardvig" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>` +
    `<radialGradient id="g-halo"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".6" stop-color="#fff" stop-opacity=".18"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`;
}

// ---------------------------------------------------------------- which picture goes on which card

/** [object, colour, scale, x, y, rotation] */
type Part = [string, string?, number?, number?, number?, number?];
const SCENES: Record<string, Part[]> = {
  'march': [['boot']],
  'stamina': [['boot', '', 0.9, -8, 2], ['heart', RED, 0.5, 13, -8]],
  'swiftness': [['wing', '', 1.1, -2, -2], ['arrow', '', 0.6, 10, 8]],
  'rage': [['swords'], ['flame', '', 0.45, 0, 10]],
  'determination': [['shield', BLUE], ['sword', '', 0.85, 0, -1]],
  'tranquility': [['lotus']],
  'promise': [['scroll']],
  'threaten': [['fist', '', 1.1]],
  'crystallize': [['crystals', BLUE]],
  'mana-draw': [['die', GOLDC], ['star', '#fff', 0.35, 14, -12]],
  'concentration': [['eye', GREEN]],
  'improvisation': [['hand'], ['star', '#f6c63a', 0.4, 9, -13]],
  'battle-versatility': [['bow', '', 0.95, -8, 0], ['sword', '', 0.9, 10, 0, 18]],
  'cold-toughness': [['shield', '#7cc4ee'], ['snowflake', '', 0.45]],
  'will-focus': [['eye', GREEN, 0.85, 0, 5], ['crystal', GREEN, 0.42, 0, -13]],
  'noble-manners': [['crown']],
  'swift-reflexes': [['arrow', '', 1, 2, 2], ['wing', '', 0.6, -9, -8]],
  'tirelessness': [['feet', '', 1, -6, 2], ['boot', '', 0.6, 11, 6]],
  'savage-harvesting': [['sickle', '', 1, -6, 0], ['crystal', GREEN, 0.55, 10, 4]],
  'ruthless-coercion': [['fist', '', 1, -4, 0], ['coin', '', 0.6, 12, 9], ['coin', '', 0.5, 15, -2]],
  'one-with-the-land': [['tree'], ['heart', '#8fd08a', 0.4, 13, 8]],
  'druidic-paths': [['compass', '', 0.85, 6, 2], ['leaf', '', 0.6, -11, -6]],
  'wound': [['drop', '#b0101a', 0.9, 0, 2]],
  'fire-bolt': [['bolt', '#ff8a3a'], ['flame', '', 0.5, -11, 7]],
  'blood-rage': [['axe'], ['drop', '#b0101a', 0.4, 11, 9]],
  'intimidate': [['skull', '', 1.1]],
  'blood-ritual': [['chalice', '#b0101a', 1, 0, 3], ['drop', '#b0101a', 0.36, 0, -15]],
  'decompose': [['scroll', '', 0.9, -4, 0, -12], ['crystal', RED, 0.5, 12, 6]],
  'ice-bolt': [['ice']],
  'ice-shield': [['shield', '#7cc4ee'], ['ice', '', 0.5]],
  'frost-bridge': [['bridge', '', 1.1, 0, 2], ['snowflake', '', 0.34, 0, -13]],
  'pure-magic': [['crystal', RED, 0.55, -15, 0], ['crystal', BLUE, 0.55, -5, 0], ['crystal', GREEN, 0.55, 5, 0], ['crystal', WHITE, 0.55, 15, 0]],
  'steady-tempo': [['hourglass']],
  'crystal-mastery': [['crystal', BLUE, 1.05], ['star', '#fff', 0.34, 10, -12]],
  'swift-bolt': [['bolt', '#fff6c0'], ['wing', '', 0.5, -11, -7]],
  'agility': [['wing', '', 1, -3, -2], ['sword', '', 0.6, 10, 5, 30]],
  'song-of-wind': [['horn', '', 0.85, -5, 3], ['wind', '', 0.55, 10, -7]],
  'heroic-tale': [['book', '', 1.1]],
  'diplomacy': [['scroll', '', 0.85, -6, 1], ['crown', '', 0.5, 11, -7]],
  'mana-storm': [['cloud', '', 1.1, 0, -7], ['crystal', RED, 0.34, -9, 9], ['crystal', BLUE, 0.34, 0, 11], ['crystal', GREEN, 0.34, 9, 9]],
  'learning': [['book', '', 0.95, 0, 4], ['star', '#f6c63a', 0.42, 0, -12]],
  'crushing-bolt': [['boulder', '', 1.05, -2, 2], ['bolt', '#d6ff9a', 0.5, 12, -9]],
  'refreshing-walk': [['boot', '', 0.95, -5, 0], ['leaf', '', 0.55, 12, -8]],
  'path-finding': [['compass', '', 1.05]],
  'regeneration': [['heart', '#5fae4a'], ['leaf', '', 0.45, 12, -10]],
  'in-need': [['hand'], ['heart', RED, 0.4, 0, 3]],
  'ambush': [['tree', '', 0.95, -9, 0], ['arrow', '', 0.75, 8, 2]],
  'fireball': [['flame', '', 1.2]],
  'flame-wall': [['flame', '', 0.75, -14, 3], ['flame', '', 0.75, 14, 3], ['flame', '', 0.95, 0, 0]],
  'burning-shield': [['shield', RED], ['flame', '', 0.55]],
  'demolish': [['tower', '', 1, 0, -2, -12], ['crack', '', 0.7, 0, 9]],
  'snowstorm': [['snowflake', '', 1.05], ['wind', '', 0.45, 12, 10]],
  'mana-bolt': [['bolt', '#8fd0ff'], ['crystal', BLUE, 0.4, -11, 8]],
  'chill': [['snowflake', '', 0.8, -5, -2], ['drop', '#bfe6ff', 0.45, 11, 8]],
  'expose': [['eye', GOLDC, 1, 0, 3], ['star', '#fff', 0.34, 0, -14]],
  'whirlwind': [['tornado', '', 1.1]],
  'tremor': [['crack', '', 1.15]],
  'restoration': [['heart', '#e86a8a'], ['star', '#fff', 0.34, 11, -10]],
  'ruby-ring': [['ring', RED]],
  'sapphire-ring': [['ring', BLUE]],
  'diamond-ring': [['ring', '#f4f8ff']],
  'emerald-ring': [['ring', GREEN]],
  'horn-of-wrath': [['horn'], ['flame', '', 0.4, 13, -10]],
  'golden-grail': [['chalice', '#fdf2b0', 1.1]],
  'endless-bag-of-gold': [['bag', GOLDC], ['coin', '', 0.5, -13, 11], ['coin', '', 0.5, 13, 12]],
  'endless-gem-pouch': [['bag', BLUE], ['gem', RED, 0.4, -13, 10], ['gem', GREEN, 0.4, 13, 11]],
  'amulet-of-the-sun': [['sun']],
  'amulet-of-darkness': [['moon'], ['star', '#fff', 0.3, 5, -2]],
  // The cards of rules 2.
  'into-the-heat': [['swords'], ['flame', '', 0.5, 0, 11]],
  'maximal-effect': [['star', '#f6c63a', 1.1], ['star', '#fff', 0.38, 13, -10], ['star', '#fff', 0.38, -13, 9]],
  'magic-talent': [['hand', '', 1, -3, 2], ['scroll', '', 0.5, 11, -9]],
  'training': [['sword', '', 0.9, -7, 0, -20], ['book', '', 0.6, 10, 6]],
  'space-bending': [['compass', '', 0.9, -3, 1], ['wind', '', 0.5, 12, -9]],
  'wings-of-wind': [['wing', '', 1.1, -2, 0], ['wind', '', 0.5, 11, 9]],
  'call-to-arms': [['horn', '', 0.9, -5, 2], ['swords', '', 0.5, 12, -8]],
  'underground-travel': [['crack', '', 1, 0, 3], ['boot', '', 0.55, 10, -9]],
  'meditation': [['lotus', '', 1.1]],
  // The Spells of rules 4.
  'mana-meltdown': [['crystals', RED, 1, -2, 1], ['flame', '', 0.5, 12, -9]],
  'mana-claim': [['die', BLUE, 1, -3, 1], ['hand', '', 0.5, 12, 8]],
  'mind-read': [['eye', '#b9a4e8', 1, 0, 2], ['scroll', '', 0.42, 13, -11]],
  'energy-flow': [['bolt', GREEN, 1, -4, 0], ['heart', '#e86a8a', 0.42, 12, 8]],
  'banner-of-glory': [['shield', GOLDC], ['star', '#fff', 0.5]],
  'banner-of-fear': [['shield', '#5a4a6a'], ['skull', '', 0.55]],
  'banner-of-protection': [['shield', BLUE], ['shield', '#f4f8ff', 0.45]],
  'banner-of-courage': [['shield', RED], ['heart', '#fff', 0.5]],
  'sword-of-justice': [['sword', '#f4f8ff', 1.2], ['star', '#f6c63a', 0.34, 10, -12]],
  'book-of-wisdom': [['book', '', 1.1, 0, 3], ['eye', GOLDC, 0.4, 0, -14]],
};

/** Whether a card has a picture of its own, not the fallback star. */
export const hasCardArt = (id: string): boolean => !!portraitOf('card', id) || !!objectOf(id) || id in SCENES;

const frame = (inner: string, cls = ''): string => `<svg class="pic ${cls}" viewBox="0 0 120 68" preserveAspectRatio="xMidYMid slice">${inner}</svg>`;
/** A darkening towards the edges, as on a painted card. */
const VIGNETTE = '<rect width="120" height="68" fill="url(#g-cardvig)"/>';

function parts(list: Part[]): string {
  return `<g transform="translate(60 35) scale(1.32)" stroke="#1b1410" stroke-width="1.1" stroke-linejoin="round" filter="url(#soft)">${list.map(([name, c, s, x, y, rot]) => at((OBJ[name] ?? OBJ.star)(c || '#fff'), x ?? 0, y ?? 0, s ?? 1, rot ?? 0)).join('')}</g>`;
}

/** The illustration for an Action, Spell, Artifact or Wound card. */
export function cardArt(id: string): string {
  const def = CARDS[id];
  const accent = { red: RED, blue: '#5fa0ff', green: '#6fd07a', white: '#fff6d6' }[def?.color as string] ?? GOLDC;
  const back = id === 'wound' ? 'wound' : def?.type === 'spell' ? 'spell' : def?.type === 'artifact' ? 'artifact' : (def?.color ?? 'white');
  const painted = portraitOf('card', id);
  const object = objectOf(id);
  const scene = sceneOf('card', id);
  if (scene) return frame(`${picture(scene, 0, 0, 120, 68)}${VIGNETTE}`);
  // A Spell keeps its circle of runes behind the figure, in the Spell's colour.
  const runes = def?.type === 'spell' ? `<g fill="none" stroke="${accent}" opacity=".7"><circle cx="60" cy="34" r="30" stroke-width="1"/><circle cx="60" cy="34" r="26" stroke-width=".5" stroke-dasharray="3 2.4"/></g><circle cx="60" cy="34" r="26" fill="${accent}" opacity=".16"/>` : '';
  if (painted) return frame(`${wash(back, id)}${runes}${picture(painted, 11, -4, 98, 98)}${VIGNETTE}`);
  if (object) {
    const [w, h] = size(object);
    const k = Math.min(60 / h, 84 / w);
    return frame(`${wash(back, id)}<circle cx="60" cy="34" r="30" fill="url(#g-gold)"/>${picture(object, 60 - (w * k) / 2, 35 - (h * k) / 2, w * k, h * k, 'filter="url(#soft)"')}${VIGNETTE}`);
  }
  return frame(`${BACK[back](accent)}<circle cx="60" cy="35" r="30" fill="url(#g-halo)"/>${parts(SCENES[id] ?? [['star', accent]])}`);
}

/** The illustration for a Unit card: the painted Unit against the colours of where it is recruited. */
export function unitArt(id: string): string {
  const def = UNIT[id];
  const painted = portraitOf('unit', id);
  const scene = sceneOf('unit', id);
  if (scene) return frame(`${picture(scene, 0, 0, 120, 68)}${VIGNETTE}`);
  if (painted) return frame(`${wash(def.recruitAt[0], id)}${picture(painted, 11, -4, 98, 98)}${VIGNETTE}`);
  const back = BACK[def.recruitAt[0]]('');
  if (id === 'catapults') {
    return frame(`${back}<g transform="translate(50 44) scale(1.7)" stroke="#1b1410" stroke-width=".8" stroke-linejoin="round" filter="url(#soft)">${OBJ.catapult('')}</g><g transform="translate(96 66) scale(1.05)">${figure({ head: 'kettle', body: '#7a6a52', right: 'mace' })}</g>`);
  }
  const [front, behind] = UNIT_LOOK[id] ?? [{}, {}];
  return frame(`${back}<g transform="translate(44 65) scale(1.08)" opacity=".92">${figure(behind ?? front)}</g><g transform="translate(70 67) scale(1.28)" filter="url(#soft)">${figure(front)}</g>`);
}
