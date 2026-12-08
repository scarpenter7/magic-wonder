import { dieSvg, manaColor } from './art';
import { centre, onScreen, run, spawn, sparks } from './fx';

/** How long a Source die takes to roll, from leaving the Source to settling back in it (Sam, 2026-12-07). */
export const ROLL_MS = 3000;

/** The six faces of a mana die. */
const FACES = ['red', 'blue', 'green', 'white', 'gold', 'black'];
/** Where each face of the cube sits; the first is the front, which ends facing the player. */
const SIDES = ['', 'rotateY(180deg)', 'rotateY(90deg)', 'rotateY(-90deg)', 'rotateX(90deg)', 'rotateX(-90deg)'];
const SIZE = 44;

/**
 * A Source die rolled: it jumps out of the Source as a cube with a mana colour on every face, is thrown across the
 * table, tumbling, bounces three times lower each time with a puff of dust, slows and settles with its new colour
 * facing up in a glow of that colour, then drops back into its place in the Source. The die in the Source stays
 * hidden until the cube lands back in it. `n` staggers several dice rolled together; all of them finish within
 * ROLL_MS. Returns how long it lasts, or 0 when the die is not on screen.
 */
export function rollDie(el: HTMLElement, colour: string, n = 0): number {
  const r = el.getBoundingClientRect();
  if (!onScreen(r) || !r.width) return 0;
  const delay = Math.min(n, 7) * 90;
  const T = ROLL_MS - delay;
  const [x, y] = centre(r);
  const small = Math.max(0.4, r.width / SIZE);
  // Thrown toward the middle of the screen, the further the more room there is.
  const dir = x > window.innerWidth / 2 ? -1 : 1;
  const room = dir < 0 ? x - SIZE : window.innerWidth - x - SIZE;
  // Dice rolled together land apart: each is thrown a different distance.
  const D = dir * Math.max(40, Math.min(110 + (n % 4) * 55, room * 0.85));
  const up = 'cubic-bezier(.2,.7,.4,1)', down = 'cubic-bezier(.6,0,.8,.4)';
  const at = (dx: number, dy: number, sx = 1, sy = sx) => `translate(calc(-50% + ${dx.toFixed(1)}px), calc(-50% + ${dy.toFixed(1)}px)) scale(${sx}, ${sy})`;
  // The path: tossed up, three bounces lower each time, a short roll to rest, a moment shown, back into the Source.
  const hits = [[0.22, 0.35], [0.47, 0.72], [0.64, 0.9]] as const;
  const path: Keyframe[] = [
    { offset: 0, transform: at(0, 0, small), easing: up },
    { offset: 0.09, transform: at(D * 0.12, -78, 1.15), easing: down },
    { offset: 0.215, transform: at(D * 0.34, 0, 1.05), easing: 'linear' },
    { offset: 0.225, transform: at(D * 0.35, 4, 1.16, 0.82), easing: 'linear' },
    { offset: 0.245, transform: at(D * 0.37, 0, 1), easing: up },
    { offset: 0.36, transform: at(D * 0.55, -40, 1), easing: down },
    { offset: 0.465, transform: at(D * 0.71, 0, 1), easing: 'linear' },
    { offset: 0.475, transform: at(D * 0.72, 3, 1.1, 0.88), easing: 'linear' },
    { offset: 0.49, transform: at(D * 0.74, 0, 1), easing: up },
    { offset: 0.565, transform: at(D * 0.83, -16, 1), easing: down },
    { offset: 0.64, transform: at(D * 0.9, 0, 1), easing: 'ease-out' },
    { offset: 0.76, transform: at(D, 0, 1), easing: 'ease-in-out' },
    { offset: 0.8, transform: at(D, -6, 1.14), easing: 'ease-in-out' },
    { offset: 0.88, transform: at(D, 0, 1.08), easing: 'cubic-bezier(.5,0,.6,1)' },
    { offset: 1, transform: at(0, 0, small) },
  ];
  const sides = [colour, ...FACES.filter((c) => c !== colour)];
  const html = `<div class="dcube">${sides.map((c, i) => `<div class="dside" style="transform:${SIDES[i]} translateZ(${SIZE / 2}px)">${dieSvg(c, false, SIZE)}</div>`).join('')}</div>`;
  const die = spawn(html, 'droll', x, y, path, T, delay, 'linear');
  // Tumbling fast at first, slowing, and settling with the new colour facing up; each die starts turned its own way.
  const k = (n * 47) % 360;
  run(die.querySelector('.dcube')!, [
    { transform: `rotateX(${k}deg) rotateY(${-k / 2}deg) rotateZ(${k / 3}deg)`, easing: 'cubic-bezier(.12,.6,.3,1.03)' },
    { transform: 'rotateX(1440deg) rotateY(1080deg) rotateZ(360deg)', offset: 0.76 },
    { transform: 'rotateX(1440deg) rotateY(1080deg) rotateZ(360deg)' },
  ], T, delay, 'linear');
  // Its shadow on the table, small while the die is high.
  const ground = y + SIZE * 0.45;
  const shade = (dx: number, s: number, o: number) => ({ transform: `translate(calc(-50% + ${dx.toFixed(1)}px), -50%) scale(${s})`, opacity: o });
  spawn('', 'dshadow', x, ground, [
    { offset: 0, ...shade(0, 0.6, 0) },
    { offset: 0.09, ...shade(D * 0.12, 0.45, 0.25) },
    { offset: 0.22, ...shade(D * 0.35, 1, 0.55) },
    { offset: 0.36, ...shade(D * 0.55, 0.65, 0.35) },
    { offset: 0.47, ...shade(D * 0.72, 1, 0.55) },
    { offset: 0.565, ...shade(D * 0.83, 0.85, 0.45) },
    { offset: 0.76, ...shade(D, 1, 0.55) },
    { offset: 0.9, ...shade(D, 1, 0.5) },
    { offset: 1, ...shade(0, 0.6, 0) },
  ], T, delay, 'linear').style.setProperty('--s', `${SIZE}px`);
  // A puff of dust at each bounce, and the new colour glowing as it settles.
  for (const [t, f] of hits) sparks(x + D * f, ground, '#cdbb98', delay + t * T, 6, 22);
  const glow = manaColor(colour);
  spawn('', 'boom firework', x + D, y, [{ transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(.5)', opacity: 0.9, offset: 0.1 }, { transform: 'translate(-50%, -50%) scale(2.2)', opacity: 0 }], 0.24 * T, delay + 0.74 * T, 'ease-out').style.setProperty('--c', glow);
  sparks(x + D, y, glow, delay + 0.77 * T, 12, 46);
  // The die in the Source waits, unseen, for the cube to come back.
  run(el, [{ opacity: 0 }, { opacity: 0, offset: 0.97 }, { opacity: 1 }], T, delay, 'linear');
  return ROLL_MS;
}
