import { LEVEL_FAME, levelStats, scoreGame, type GameState, type Score } from '../engine';
import { esc } from './text';
import { hideTips } from './tooltip';

/**
 * How to win: what the score is made of, when the game ends, and the handful of habits that win it. With a game
 * in progress it opens on the score so far, every number of it explained, so that "what should I be doing?" always
 * has an answer on screen. It is a layer of its own over the page, like the encyclopedia: it changes nothing in
 * the game, and the game redrawing itself underneath does not disturb it.
 *
 * Anything on the page with `data-guide-open` opens it when clicked.
 */

/** What the guide may know of the game on screen: its state, and how to draw a hero's portrait. */
export interface GuideSource {
  state: GameState | null;
  portrait: (playerId: number, size: number) => string;
}

let source: () => GuideSource = () => ({ state: null, portrait: () => '' });
/** The page tells the guide where to find the game, once. */
export function guideSource(get: () => GuideSource): void { source = get; }

const root = (): HTMLElement | null => document.getElementById('guide');
export const guideOpen = (): boolean => !!root();

// ---------------------------------------------------------------- the score, column by column

interface Column { key: keyof Score; name: string; what: string; how: string }

/** Every part of the final score: what is counted, and what to do to have more of it. */
export const SCORE_PARTS: Column[] = [
  { key: 'fame', name: 'Fame', what: 'The Fame you earned during the game.', how: 'Beat enemies. Every enemy token is worth Fame, and stronger enemies are worth more.' },
  { key: 'knowledge', name: 'Knowledge', what: '2 for each Spell and 1 for each Advanced Action in your deck.', how: 'Level up for Advanced Actions; conquer mage towers and raid dungeons and tombs for Spells; buy both where they are sold.' },
  { key: 'loot', name: 'Loot', what: '2 for each Artifact, and 1 for every 2 crystals you hold.', how: 'Raid dungeons, tombs, dens and ruins for Artifacts. End turns on mines, or use cards that make crystals.' },
  { key: 'leader', name: 'Leader', what: 'The level of each of your Units; a wounded Unit counts for half.', how: 'Recruit Units, replace weak ones with strong ones as you grow, and heal them before the end.' },
  { key: 'conqueror', name: 'Conqueror', what: '2 for each keep, mage tower and monastery that carries your Shield.', how: 'Assault keeps and mage towers. A monastery is yours only if you burn it, which costs Reputation.' },
  { key: 'adventurer', name: 'Adventurer', what: '2 for each monster den, spawning grounds, dungeon, tomb and ruin you cleared.', how: 'Walk in and beat what lives there. These fights are also where Artifacts and Spells come from.' },
  { key: 'cities', name: 'Cities', what: '7 for each city you lead, 4 for each other city you helped to take.', how: 'Cities are the hardest fights and the richest prize. The hero who beat the most defenders leads the city.' },
  { key: 'beating', name: 'Beating', what: 'Minus 2 for each Wound in your deck.', how: 'Block attacks whole, or kill before the enemy strikes. Heal Wounds before the game ends.' },
  { key: 'titles', name: 'Titles', what: 'Plus 3 for being the best in Knowledge, Loot, Leader, Conqueror or Adventurer (1 each if tied); 5 for the most city points (2 if tied); minus 3 for the most Wounds (minus 1 if tied).', how: 'Being clearly ahead in a category is worth more than being a little ahead in all of them.' },
];

function scoreTable(s: GameState, portrait: GuideSource['portrait']): string {
  const scores = scoreGame(s).sort((a, b) => b.total - a.total);
  const best = (key: keyof Score): number => Math.max(...scores.map((x) => x[key] as number));
  const cell = (x: Score, c: Column): string => {
    const v = x[c.key] as number;
    const lead = scores.length > 1 && c.key !== 'beating' && c.key !== 'titles' && v > 0 && v === best(c.key);
    return `<td class="${lead ? 'lead' : ''}${v < 0 ? ' neg' : ''}">${v}</td>`;
  };
  const rows = scores.map((x, i) => {
    const p = s.players[x.playerId];
    return `<tr data-score-row="${p.id}"><th scope="row">${portrait(p.id, 24)} ${esc(p.name)}${i === 0 && scores.length > 1 && scores[1].total < x.total ? ' <span class="guide-first">ahead</span>' : ''}</th>${SCORE_PARTS.map((c) => cell(x, c)).join('')}<td class="total"><b>${x.total}</b></td></tr>`;
  }).join('');
  return `<div class="guide-scroll"><table class="guide-score"><thead><tr><th></th>${SCORE_PARTS.map((c) => `<th scope="col" title="${esc(c.what)}">${c.name}</th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

/** Where the game on screen stands: how long is left, and how far each hero is from the next Level. */
function standing(s: GameState): string {
  const left = s.totalRounds - s.round;
  const clock = s.finalTurns !== null ? `The last city has fallen: these are the final turns.`
    : `Round ${s.round} of ${s.totalRounds}, ${s.time === 'day' ? 'a Day' : 'a Night'}. ${left === 0 ? 'This is the last Round.' : `${left} more Round${left === 1 ? '' : 's'} after this one.`}${s.endAnnouncedBy !== null ? ' The end of this Round has been announced.' : ''}`;
  const levels = s.players.map((p) => {
    const next = LEVEL_FAME[p.level];
    return `<li>${esc(p.name)}: Level ${p.level}${next === undefined ? ', the highest' : `, ${Math.max(0, next - p.fame)} Fame from Level ${p.level + 1}`}</li>`;
  }).join('');
  return `<p class="guide-clock">${esc(clock)}</p><ul class="guide-levels">${levels}</ul>`;
}

// ---------------------------------------------------------------- the pages

const LEVELS = (): string => LEVEL_FAME.slice(1).map((fame, i) => {
  const level = i + 2;
  const [was, now] = [levelStats(level - 1), levelStats(level)];
  const gain = level % 2 === 0 ? 'a Skill and an Advanced Action'
    : [now.armor > was.armor ? `Armor ${now.armor}` : '', now.handLimit > was.handLimit ? `hand of ${now.handLimit}` : '', 'one more Unit'].filter(Boolean).join(', ');
  return `<tr><td>${level}</td><td>${fame}</td><td>${gain}</td></tr>`;
}).join('');

/** The habits that win, each with the reason behind it. Kept short: this is read between turns. */
export const WINNING: { title: string; text: string }[] = [
  { title: 'Fight almost every turn', text: 'Fame comes from beating enemies, and a turn has room for one fight or one deal with locals. A turn of only walking scores nothing. Plan the walk so that it ends in a fight you can win.' },
  { title: 'Level up early', text: 'The first Levels come fast: 3 Fame, then 8. Every even Level adds a Skill and an Advanced Action; every odd one adds Armor, hand size or room for another Unit. Fame earned early pays again every turn after.' },
  { title: 'Spend mana every turn', text: 'One die from the Source is free each turn. The strong half of a card is often twice the basic half, so a turn without mana is a turn at half strength. Crystals save mana for the turn that needs two.' },
  { title: 'Recruit Units', text: 'A Unit acts once every Round without costing a card, and can take a blow meant for you. Recruit one in your first Round if you can. Their levels also count in the final score.' },
  { title: 'Do not take Wounds you can avoid', text: 'A Wound is a dead card in your hand now and minus 2 at the end. Kill with Ranged or Siege Attack before the enemy strikes, or Block the whole attack. If you must take damage, let a Unit take it. Heal in villages, monasteries and magical glades.' },
  { title: 'Take what gives more than Fame', text: 'A keep gives a bigger hand when you end a turn beside it, and a place to recruit. A mage tower gives a Spell. Dungeons, tombs, dens and ruins give Artifacts, Spells and crystals. Each of these also scores again at the end.' },
  { title: 'Explore, then go for a city', text: 'Standing at the edge of the map, 2 Move turns over a new tile. Further out the enemies are stronger and the places richer. A city is worth 7 to its leader, more than anything else on the map, but needs a strong deck and Units.' },
  { title: 'Watch the clock', text: 'A Round ends soon after a hero runs out of cards and announces it; everyone else gets one more turn. The game is a fixed number of Rounds. Cards still in your deck when the Round ends did nothing, so do not hoard them.' },
  { title: 'Use Day and Night', text: 'By day gold mana stands in for any colour, and standing next to a keep or mage tower shows its defenders before you attack. At night black mana powers the strongest half of Spells, forests are slow and deserts are easy.' },
];

function page(): string {
  const { state: s, portrait } = source();
  const live = s && s.phase !== 'gameOver';
  return `<div class="guide-panel">
    <header class="guide-head"><b class="guide-title">How to win</b><button class="guide-close" data-guide-close title="Close (Esc)">✕</button></header>
    <div class="guide-body">
      <section class="guide-goal">
        <h2>The goal</h2>
        <p><b>The hero with the highest score when the game ends wins.</b> The score is your Fame plus points for what you built along the way: the cards and treasure you won, the Units that follow you, the places you hold. Wounds left in your deck count against you.</p>
        <p>The game ends after its last Round. It ends sooner if the last city on the map is conquered: then every hero gets one final turn.</p>
      </section>
      ${live ? `<section class="guide-now"><h2>The score so far</h2>${standing(s!)}${scoreTable(s!, portrait)}<p class="guide-dim">This is what the final score would be if the game ended now. The best in a column is marked; point at a heading to see what it counts.</p></section>` : ''}
      <section>
        <h2>Where the points come from</h2>
        <table class="guide-parts"><thead><tr><th>Score</th><th>What is counted</th><th>How to get more</th></tr></thead><tbody>
          ${SCORE_PARTS.map((c) => `<tr><th scope="row">${c.name}</th><td>${esc(c.what)}</td><td>${esc(c.how)}</td></tr>`).join('')}
        </tbody></table>
      </section>
      <section>
        <h2>What wins games</h2>
        <ol class="guide-tips">${WINNING.map((t) => `<li><b>${esc(t.title)}.</b> ${esc(t.text)}</li>`).join('')}</ol>
      </section>
      <section>
        <h2>Levels</h2>
        <table class="guide-lv"><thead><tr><th>Level</th><th>Fame</th><th>Brings</th></tr></thead><tbody>${LEVELS()}</tbody></table>
      </section>
    </div></div>`;
}

// ---------------------------------------------------------------- opening and closing

function onKey(ev: KeyboardEvent): void {
  if (!root() || ev.key !== 'Escape') return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  closeGuide();
}

export function openGuide(): void {
  if (typeof document === 'undefined') return;
  hideTips();
  let el = root();
  if (!el) {
    el = document.createElement('div');
    el.id = 'guide';
    el.className = 'guide';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', 'How to win');
    document.body.appendChild(el);
    el.addEventListener('click', (ev) => { if (ev.target === el || (ev.target as HTMLElement).closest('[data-guide-close]')) closeGuide(); });
    window.addEventListener('keydown', onKey, true);
  }
  el.innerHTML = page();
}

export function closeGuide(): void {
  const el = root();
  if (!el) return;
  window.removeEventListener('keydown', onKey, true);
  el.remove();
}

// Anything marked `data-guide-open`, wherever it is on the page, opens the guide.
if (typeof document !== 'undefined') {
  document.addEventListener('click', (ev) => {
    if ((ev.target as HTMLElement | null)?.closest?.('[data-guide-open]')) { ev.preventDefault(); openGuide(); }
  });
}
