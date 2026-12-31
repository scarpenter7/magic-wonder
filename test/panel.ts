// The panel that guides a player through the decisions of a card, Skill or Unit (src/ui/panel.ts), as tests read and
// click it: each question with its answers, what is closed and why, and the last button that does it.
import { expect } from 'vitest';

const press = (el: Element | null | undefined, more: MouseEventInit = {}): void => { expect(el).toBeTruthy(); el!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...more })); };
/** Which answer it is, without the small lines under it. */
export const label = (b: Element): string => {
  // (By its short name, "Red crystal", whatever its button says around that: `shown` reads the button itself.)
  if (b.hasAttribute('data-answer')) return b.getAttribute('data-answer')!;
  const copy = b.cloneNode(true) as Element;
  copy.querySelectorAll('small, svg, .lock').forEach((x) => x.remove());
  return copy.textContent!.replace(/\s+/g, ' ').trim();
};
/** What is written on an answer, and in the small lines under it. */
export const shown = (b: Element): string => { const copy = b.cloneNode(true) as Element; copy.querySelectorAll('small, svg, .lock, .ic').forEach((x) => x.remove()); return copy.textContent!.replace(/\s+/g, ' ').trim(); };
export const panel = (): HTMLElement | null => document.querySelector('.cardpanel');
export const questions = (): string[] => [...panel()!.querySelectorAll('.pstep .ask')].map((x) => x.textContent!);
/** The question to answer next, or the last one where all are answered. */
const now = (): Element => panel()!.querySelector('.pstep.now') ?? [...panel()!.querySelectorAll('.pstep')].at(-1)!;
const step = (ask?: RegExp): Element => (ask ? [...panel()!.querySelectorAll('.pstep')].find((x) => ask.test(x.querySelector('.ask')!.textContent!))! : now());
export const answers = (ask?: RegExp): string[] => [...step(ask).querySelectorAll('.opt')].map(label);
export const closed = (ask?: RegExp): [string, string][] => [...step(ask).querySelectorAll('.closedopt')].map((b) => [label(b), b.querySelector('small')!.textContent!]);
export const option = (what: string | RegExp): HTMLElement => {
  const all = [...panel()!.querySelectorAll<HTMLElement>('.opt:not(.ahead)')];
  const hit = all.find((b) => (typeof what === 'string' ? label(b) === what : what.test(label(b)))) ?? all.find((b) => typeof what === 'string' && label(b).includes(what));
  if (!hit) throw new Error(`no "${what}" among ${all.map(label).join(' | ')}`);
  return hit;
};
export const pick = (...what: (string | RegExp)[]): void => what.forEach((x) => press(option(x)));
/** The button that does it; null while something is still to be answered. */
export const goButton = (): HTMLElement | null => panel()?.querySelector<HTMLElement>('[data-panelgo]') ?? null;
export const go = (more: MouseEventInit = {}): void => press(goButton(), more);
export const cancel = (): void => press(document.querySelector('[data-closechoices]'));
/** What is said at the top, before the first question. */
export const tips = (): string[] => [...panel()!.querySelectorAll('.ptips li')].map((x) => x.textContent!);
/** Where Move or Influence is left, the end of the turn is asked about first (src/ui/leftover.ts): the answer is to end it. */
export const endAnyway = (): void => press(document.querySelector('[data-leftover] [data-leaveanyway]'));
