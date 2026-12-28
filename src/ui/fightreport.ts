import { BASIC_COLORS, ENEMY, UNIT, levelFor, type FightReport, type FoughtEnemy, type GameState, type Hurt, type Player } from '../engine';
import { crystalSvg, iconSvg } from './art';
import { SITE_INFO, kw } from './glossary';
import { rewardWords } from './ruins';
import { cap, esc } from './text';

/**
 * What a fight came to (Sam, 2026-12-26), for the pop-up that closes it, the same pop-up in a turn's replay, and the
 * log: monster by monster, what beating it brought and the Wounds it dealt, then what the place gave and what belongs
 * to no one monster. The rules engine keeps the figures as it pays them out (`FightReport`); here they become words.
 */

const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;
const joined = (parts: string[]): string => (parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0] ?? '');

/** The fight that ended with this step, if one did: the game holds its report from then until the turn is ended. */
export const fightEnded = (before: GameState, after: GameState): FightReport | null => (after.fought && !before.fought ? after.fought : null);

export const allBeaten = (r: FightReport): boolean => r.enemies.every((e) => e.defeated) && r.site?.won !== false;

/** What beating one monster brought. */
function gains(e: FoughtEnemy): string[] {
  return [
    e.fame ? `${e.fame} Fame` : '',
    e.reputation ? `${e.reputation} Reputation` : '',
    e.shield ? 'a Shield on the city' : '',
  ].filter(Boolean);
}

/** What one monster's attack did, a line for each kind of harm. */
export function harm(h: Hurt | null): string[] {
  if (!h) return [];
  const units = h.units.map((u) => `${UNIT[u.id]?.name ?? u.id}: ${u.destroyed ? 'destroyed (Paralyze)' : u.wounds > 1 ? `${u.wounds} Wounds (Poison)` : 'wounded'}`);
  return [
    h.wounds ? `${many(h.wounds, 'Wound')} in hand` : '',
    h.poison ? `${many(h.poison, 'Wound')} in the discard pile (Poison)` : '',
    h.paralyzed ? 'the rest of the hand discarded (Paralyze)' : '',
    ...units,
  ].filter(Boolean);
}

type Place = NonNullable<FightReport['site']>;
/** What the place gives to pick (cards, a Unit), and what is simply paid (crystals): both at the end of the turn. */
const picks = (r: Place): Place['rewards'] => r.rewards.filter((x) => x !== 'crystalRoll' && x !== 'crystals4');
const paid = (r: Place): Place['rewards'] => r.rewards.filter((x) => x === 'crystalRoll' || x === 'crystals4');

/** What taking the place gave at once and what still comes. Crystals that were rolled are told as such. */
function placeGains(r: Place): string[] {
  const crystals = BASIC_COLORS.map((c) => [c, r.crystals.filter((x) => x === c).length] as const).filter(([, n]) => n > 0).map(([c, n]) => (n > 1 ? `${n} ${c} crystals` : `a ${c} crystal`));
  return [
    picks(r).length ? `${rewardWords(picks(r))} to pick at the end of the turn` : '',
    paid(r).length ? `${rewardWords(paid(r))}, at the end of the turn` : '',
    crystals.length ? joined(crystals) : '',
    r.choose ? `${r.choose > 1 ? `${r.choose} crystals` : 'a crystal'} of a colour to choose (gold rolled)` : '',
    r.fame ? `${r.fame} Fame (black rolled)` : '',
  ].filter(Boolean);
}

/** The fight in lines for the log, oldest first. */
export function fightLines(r: FightReport): string[] {
  const lines = r.enemies.map((e) => {
    const name = ENEMY[e.enemyId].name;
    const hurt = harm(e.hurt);
    const through = e.hurt?.summoned ? ` (from the ${ENEMY[e.hurt.summoned].name} it summoned)` : '';
    return `${name} ${e.defeated ? `defeated: ${gains(e).join(', ') || 'no reward'}` : 'left standing'}${hurt.length ? `; took ${hurt.join(', ')}${through}` : ''}`;
  });
  if (r.site?.won) lines.push([`${SITE_INFO[r.site.kind].name} conquered`, placeGains(r.site).join(', ')].filter(Boolean).join(': '));
  if (r.otherFame > 0) lines.push(`${r.otherFame} Fame more from cards, Units and Skills in the fight`);
  if (r.otherWounds > 0) lines.push(`${many(r.otherWounds, 'Wound')} more in the fight, not from a monster`);
  if (r.knockedOut) lines.push('knocked out in the fight');
  return lines;
}

const gainChip = (icon: string, text: string): string => `<span class="frgain">${icon}<span>${kw(text)}</span></span>`;
const harmChip = (text: string): string => `<span class="frharm">${iconSvg('wound', 17)}<span>${kw(cap(text))}</span></span>`;

/** One monster's row: its picture and name, what beating it brought, and what it did. */
function foeRow(e: FoughtEnemy, i: number, picture: (id: string) => string): string {
  const def = ENEMY[e.enemyId];
  const got = e.defeated
    ? [e.fame ? gainChip(iconSvg('fame', 17), `+${e.fame} Fame`) : '', e.reputation ? gainChip(iconSvg('reputation', 17), `+${e.reputation} Reputation`) : '', e.shield ? gainChip(iconSvg('block', 17), 'A Shield on the city') : ''].filter(Boolean)
    : [];
  const hurt = harm(e.hurt);
  const from = e.hurt?.summoned ? `<small class="dim">${kw(`Dealt by the ${ENEMY[e.hurt.summoned].name} it summoned.`)}</small>` : '';
  return `<div class="frrow${e.defeated ? ' beaten' : ' standing'}" data-foe="${i}">
    <div class="frwho">${picture(e.enemyId)}<span><b>${esc(def.name)}</b><small class="frstate">${e.defeated ? 'Defeated' : 'Still standing'}</small></span></div>
    <div class="frcol" data-gains><small class="frlabel">Rewards</small>${got.join('') || `<span class="dim">${e.defeated ? 'None' : 'None: it was not defeated'}</span>`}</div>
    <div class="frcol" data-harm><small class="frlabel">Wounds taken</small>${hurt.map(harmChip).join('') || '<span class="dim">None</span>'}${from}</div>
  </div>`;
}

/** The place's own row: whether it was taken, and what that gave. */
function placeRow(r: Place, fellBack: boolean, mark: string): string {
  const crystals = r.crystals.map((c) => crystalSvg(c, 17)).join('');
  const got = !r.won ? [] : [
    picks(r).length ? gainChip(iconSvg('level', 17), `${cap(rewardWords(picks(r)))} to pick at the end of the turn`) : '',
    paid(r).length ? gainChip(crystalSvg('gold', 17), `${cap(rewardWords(paid(r)))}, at the end of the turn`) : '',
    r.crystals.length ? gainChip(crystals, cap(placeGains({ ...r, rewards: [], choose: 0, fame: 0 })[0])) : '',
    r.choose ? gainChip(crystalSvg('gold', 17), `Gold rolled: ${r.choose > 1 ? `${r.choose} crystals` : 'a crystal'} of a colour to choose next`) : '',
    r.fame ? gainChip(iconSvg('fame', 17), `Black rolled: +${r.fame} Fame`) : '',
  ].filter(Boolean);
  const none = !r.won ? (fellBack ? 'Not taken: the hero fell back to the space the assault came from.' : 'Not taken: its defenders still hold it.') : r.kind === 'keep' || r.kind === 'city' ? 'It carries your Shield now.' : 'Nothing more: it had been cleared before.';
  return `<div class="frrow place${r.won ? ' beaten' : ' standing'}" data-place>
    <div class="frwho">${mark}<span><b>${esc(SITE_INFO[r.kind].name)}</b><small class="frstate">${r.won ? 'Conquered' : 'Not taken'}</small></span></div>
    <div class="frcol wide" data-gains><small class="frlabel">Rewards for the place</small>${got.join('') || `<span class="dim">${kw(none)}</span>`}</div>
  </div>`;
}

/** The fight in one line: everything it brought and cost, added up. */
function totals(r: FightReport): string {
  const fame = r.enemies.reduce((n, e) => n + e.fame, 0) + (r.site?.fame ?? 0) + r.otherFame;
  const reputation = r.enemies.reduce((n, e) => n + e.reputation, 0);
  const wounds = r.enemies.reduce((n, e) => n + (e.hurt?.wounds ?? 0) + (e.hurt?.poison ?? 0), 0) + r.otherWounds;
  return `<div class="frtotal" data-total><b>In all</b>${gainChip(iconSvg('fame', 17), `+${fame} Fame`)}${reputation ? gainChip(iconSvg('reputation', 17), `+${reputation} Reputation`) : ''}${wounds ? harmChip(many(wounds, 'Wound')) : `<span class="dim">${r.enemies.some((e) => e.hurt?.units.length) ? 'No Wounds to the hero' : 'No Wounds'}</span>`}</div>`;
}

/**
 * The pop-up's contents. `picture` draws a monster and `mark` a place in the set in use; `confirm` is the word on the
 * button (the replay goes on with it, so it says so).
 */
export function fightView(r: FightReport, p: Player, o: { picture: (id: string) => string; mark: (site: string) => string; confirm: string; whose: string }): string {
  const notes = [
    r.otherFame > 0 ? `+${r.otherFame} Fame more from cards, Units and Skills used in the fight.` : '',
    r.otherWounds > 0 ? `${many(r.otherWounds, 'Wound')} more taken in the fight, not from a monster.` : '',
    r.knockedOut ? 'Knocked out: the Wounds reached the hand limit, and every other card in hand was discarded.' : '',
    levelFor(p.fame) > p.level ? `Enough Fame for Level ${levelFor(p.fame)}: it is claimed at the end of the turn.` : '',
  ].filter(Boolean);
  const title = allBeaten(r) ? 'Victory' : r.enemies.some((e) => e.defeated) ? 'The fight is over' : 'No enemy defeated';
  return `<div class="rewardhead"><h2>${iconSvg('swords', 24)} ${title}</h2>${o.whose}</div>
    <div class="frrows">${r.enemies.map((e, i) => foeRow(e, i, o.picture)).join('')}${r.site ? placeRow(r.site, r.fellBack, o.mark(r.site.kind)) : ''}</div>
    ${notes.length ? `<div class="frnotes">${notes.map((n) => `<div>${kw(n)}</div>`).join('')}</div>` : ''}
    <div class="frfoot">${r.enemies.length + (r.site ? 1 : 0) > 1 || r.otherFame > 0 ? totals(r) : ''}<button class="primary frconfirm" data-fightok>${esc(o.confirm)}</button></div>`;
}
