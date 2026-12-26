import { attackIcon, iconSvg } from './art';
import { CITY_INFO, kw } from './glossary';
import { extraOf, pictureSvg } from './painted';

/**
 * What a city gives its defenders (Sam, 2026-12-06): set out as a section of its own wherever a city is described,
 * one line for each bonus with its icon, apart from what the city sells once it is conquered. The bonuses are the
 * engine's (`cityDefender`): White 1 more Armor; Blue Fire and Ice attacks 2 stronger and Cold Fire 1; Red physical
 * attacks Brutal; Green physical attacks Poison.
 */
export const CITY_GUARDS: Record<string, { icons: string[]; gain: string; who: string }[]> = {
  white: [{ icons: ['armor'], gain: '+1 Armor', who: 'every defender' }],
  blue: [
    { icons: ['fire', 'ice'], gain: '+2 Attack', who: 'defenders that attack with Fire or Ice' },
    { icons: ['coldFire'], gain: '+1 Attack', who: 'defenders that attack with Cold Fire' },
  ],
  red: [{ icons: ['brutal'], gain: 'Brutal', who: 'defenders with a physical attack, and monsters they summon that have one: unblocked, it deals double damage' }],
  green: [{ icons: ['poison'], gain: 'Poison', who: 'defenders with a physical attack: each Wound it gives brings a second' }],
};

/** What the city offers its conquerors: the rest of its line, after the defenders' bonus. */
export const cityTrade = (color: string): string => (CITY_INFO[color] ?? '').split('. ').slice(1).join('. ');

const icon = (name: string, size: number): string => {
  if (name === 'fire' || name === 'ice' || name === 'coldFire') return attackIcon(name, size);
  if (name === 'armor') return iconSvg('armor', size);
  const painted = extraOf(`icon-${name}`);
  return painted ? pictureSvg(painted, size, size, 'picon') : '';
};

/** The section: a heading, and each bonus with its icons, what it adds and to whom. */
export function cityGuards(color: string | undefined, size = 18): string {
  const rows = color ? CITY_GUARDS[color] : undefined;
  if (!rows) return '';
  const fort = extraOf('icon-fortified') ? pictureSvg(extraOf('icon-fortified')!, size, size, 'picon') : '';
  return `<div class="cityguards" data-cityguards="${color}"><div class="cghead">Its defenders' bonus</div>${rows.map((r) => `<div class="cgrow"><span class="cgico">${r.icons.map((n) => icon(n, size)).join('')}</span><b>${kw(r.gain)}</b><span class="cgwho">${kw(r.who)}</span></div>`).join('')}<div class="cgrow cgall"><span class="cgico">${fort}</span><b>${kw('Fortified')}</b><span class="cgwho">every defender, as in every city</span></div></div>`;
}
