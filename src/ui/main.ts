import { AiHero } from '../ai/ai';
import { HEX, artDefs, crystalSvg, dieSvg, effectIcon, enemyToken, heroToken, hexArt, iconSvg, inlineSvg, manaColor, siteArt } from './art';
import {
  CARDS, ENEMY, Game, HEROES, SKILL, SKILL_EFFECTS, TACTICS, UNIT, UNITS, UNIT_ABILITIES, commandTokens, createGame, currentPlayerId, enemyAbilities,
  RUIN, enemyArmor, enemyAttack, enemyResists, scoreGame, slotHexes,
  type Action, type Effect, type GameState, type Op, type Payment, type Player, type PlayerSetup,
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
const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- describing things in words

const ELEMENT = { physical: '', fire: 'Fire ', ice: 'Ice ', coldFire: 'Cold Fire ' } as const;

function payText(pay: Payment): string {
  switch (pay.from) {
    case 'token': return `${pay.color} token`;
    case 'crystal': return `${pay.color} crystal`;
    case 'die': return `Source die as ${pay.as}`;
    case 'stolen': return `stolen die (${pay.as})`;
    case 'goldToken': return `gold token as ${pay.as}`;
    case 'blackToken': return 'black token';
    case 'blackDie': return 'black Source die';
  }
}

function opText(o: Op, s: GameState, p: Player): string {
  switch (o.op) {
    case 'pay': return `pay ${payText(o.payment)}`;
    case 'move': return `Move ${o.n}`;
    case 'influence': return `Influence ${o.n}`;
    case 'attack': return `${o.kind === 'melee' ? '' : cap(o.kind) + ' '}${ELEMENT[o.element]}Attack ${o.n}`;
    case 'block': return `${ELEMENT[o.element]}Block ${o.n}`;
    case 'draw': return `draw ${o.n}`;
    case 'heal': return `Heal ${o.n}`;
    case 'reputation': return `Reputation ${o.n > 0 ? '+' : ''}${o.n}`;
    case 'fame': return `Fame +${o.n}`;
    case 'token': return `${o.color} mana token`;
    case 'specialToken': return `${o.color} mana token`;
    case 'crystal': return `${o.color} crystal`;
    case 'extraDie': return 'one more Source die this turn';
    case 'setDie': return `set a Source die to ${o.color} for 2 ${o.color} tokens`;
    case 'dieCrystal': return `crystal from the ${s.source[o.index].color} die`;
    case 'discard': return `discard ${CARDS[p.hand[o.handIndex]]?.name ?? 'a card'}`;
    case 'throwAway': return `throw away ${CARDS[p.hand[o.handIndex]]?.name ?? 'a card'}`;
    case 'playExtra': return `with ${CARDS[p.hand[o.handIndex]]?.name ?? 'another card'}`;
    case 'wound': return 'take a Wound';
    case 'rollWound': return 'roll for a Wound';
    case 'rollCrystals': return `roll ${o.n} dice for crystals`;
    case 'woundDraw': return 'discard a Wound, draw a card';
    case 'readyUnit': return `ready ${UNIT[p.units[o.unit].id].name}`;
    case 'healUnit': return `heal ${UNIT[p.units[o.unit].id].name}`;
    case 'terrain': return o.reduce && o.reduce.terrains.length === 1 ? `${o.reduce.terrains[0]} costs ${o.reduce.by} less this turn` : 'easier terrain this turn';
    case 'featureBlock': return '+1 per enemy feature';
    case 'blockFlag': return [o.ignoreSwift && 'ignores Swift', o.armor && `blocked enemy Armor ${o.armor}`, o.destroy && 'destroys the blocked enemy', o.fireAttack && `then Fire Attack ${o.fireAttack}`].filter(Boolean).join(', ');
    case 'enemy': {
      const name = s.combat ? ENEMY[s.combat.enemies[o.target].enemyId].name : 'enemy';
      return `${name}: ${[o.noAttack && 'does not attack', o.attack && `attack ${o.attack > 0 ? '+' : ''}${o.attack}`, o.armor && `Armor ${o.armor}`, o.loseFort && 'loses fortification', o.loseRes && 'loses resistances', o.destroy && 'destroyed'].filter(Boolean).join(', ')}`;
    }
    case 'enemies': return `all enemies: ${[o.armor && `Armor ${o.armor}`, o.loseFort && 'lose fortification', o.loseRes && 'lose resistances', o.ignoreSiteFort && 'walls ignored'].filter(Boolean).join(', ')}`;
    case 'unitsResistAll': return 'Units gain all resistances';
    case 'recruitBonus': return 'bonus for each Unit recruited';
    case 'courtesy': return 'Fame if you deal with locals';
    case 'goldAnytime': return 'gold mana works at night';
    case 'moveBonus': return o.persistent ? '+1 Move from every other Move card' : '+1 Move from the next Move card';
    case 'harvest': return o.charges > 1 ? 'after each step, may discard a card for a crystal' : 'after one step, may discard a card for a crystal';
    case 'recruitDiscount': return `next Unit costs ${o.amount} less (Reputation ${o.reputation} if used)`;
    case 'terrainOnce': return `next space costs ${o.by} less`;
    case 'noRecruit': return 'no recruiting this turn';
    case 'sideways': return 'next sideways card is worth more';
  }
}

/** A card effect in a few words, for the card faces. */
function effectText(e: Effect): string {
  switch (e.kind) {
    case 'move': return `Move ${e.amount}`;
    case 'influence': return `Influence ${e.amount}`;
    case 'attack': return `${e.siege ? 'Siege ' : e.ranged ? 'Ranged ' : ''}${ELEMENT[e.element ?? 'physical']}Attack ${e.amount}`;
    case 'block': return `${ELEMENT[e.element ?? 'physical']}Block ${e.amount}`;
    case 'heal': return `Heal ${e.amount}${e.forest ? ` (${e.forest} in forest)` : ''}`;
    case 'draw': return `draw ${e.amount}`;
    case 'reputation': return `Reputation ${e.amount}`;
    case 'fame': return `Fame +${e.amount}`;
    case 'gainToken': return `${e.colors.join('/')} token`;
    case 'gainCrystal': return `${e.color} crystal`;
    case 'specialToken': return `${e.color} token`;
    case 'tokens': return `${e.count} tokens of any colours`;
    case 'crystallize': return e.free ? 'crystal of any colour' : 'pay mana for a crystal of its colour';
    case 'crystalOwned': return 'crystal of a colour you own';
    case 'extraDie': return 'use one more Source die';
    case 'setDieForTokens': return 'set a die: 2 tokens of that colour';
    case 'discardFor': return `discard a card: Move, Influence, Attack or Block ${e.amount}`;
    case 'boost': return `another Action's strong effect free, +${e.bonus}`;
    case 'featureBlock': return `Ice Block ${e.amount}, +1 per enemy feature`;
    case 'courtesy': return `Fame +1${e.reputation ? ', Reputation +1' : ''} if you interact`;
    case 'byTime': return `${effectText(e.day)} by day, ${effectText(e.night)} at night`;
    case 'takeWound': return 'take a Wound';
    case 'terrain': return 'cheaper terrain';
    case 'payFor': return `pay mana: ${Object.entries(e.options).map(([c, x]) => `${c} ${effectText(x!)}`).join('; ')}`;
    case 'readyUnit': return `ready a Unit up to level ${e.maxLevel}`;
    case 'healUnit': return 'heal a Unit';
    case 'enemy': return `one enemy: ${[e.noAttack && 'no attack', e.attack && `attack ${e.attack > 0 ? '+' : ''}${e.attack}`, e.armor && `Armor ${e.armor}`, e.armorPerResistance && 'Armor -1 per resistance', e.loseFort && 'no fortification', e.loseRes && 'no resistances', e.destroy && 'destroyed'].filter(Boolean).join(', ')}`;
    case 'enemies': return `all enemies: ${[e.armor && `Armor ${e.armor}`, e.loseFort && 'no fortification', e.loseRes && 'no resistances', e.ignoreSiteFort && 'ignore walls'].filter(Boolean).join(', ')}`;
    case 'influencePerWound': return `Influence ${e.base}, +${e.per} per Wound`;
    case 'perEnemy': return `${effectText(e.effect)}, +${e.bonus} per enemy`;
    case 'rollWound': return 'roll: Wound on red or black';
    case 'rollCrystals': return `roll ${e.rolls} dice for crystals`;
    case 'decompose': return e.others ? 'throw away an Action: a crystal of each other colour' : 'throw away an Action: 2 crystals of its colour';
    case 'dieCrystal': return 'crystal from a Source die';
    case 'blockFlag': return [e.ignoreSwift && 'ignores Swift', e.armor && `blocked enemy Armor ${e.armor}`, e.destroy && 'destroys the blocked enemy', e.fireAttack && `then Fire Attack ${e.fireAttack}`].filter(Boolean).join(', ');
    case 'unitsResistAll': return 'Units resist everything';
    case 'recruitBonus': return `${e.fame ? 'Fame and ' : ''}Reputation per recruit`;
    case 'moveByUnits': return `Move 1 per ready Unit (max ${e.max})`;
    case 'influencePerCrystalColor': return 'Influence 1 per crystal colour';
    case 'woundDraw': return 'discard a Wound, draw';
    case 'ifLeastFame': return `if last in Fame: ${effectText(e.effect)}`;
    case 'goldAnytime': return 'gold works at night';
    case 'moveBonus': return e.persistent ? 'every other Move card gives +1' : 'the next Move card gives +1';
    case 'harvest': return e.charges > 1 ? 'after each space moved, may discard a card for a crystal of its colour' : 'once, after moving a space, may discard a card for a crystal of its colour';
    case 'coercion': return 'Influence 6, Reputation -1; may ready level I-II Units for 2 Influence per level';
    case 'recruitDiscount': return `next Unit costs ${e.amount} less (Reputation ${e.reputation} if used)`;
    case 'landBlock': return "Block equal to your space's Move cost (Fire by day, Ice at night)";
    case 'terrainOnce': return `the next space costs ${e.by} less (min ${e.min})`;
    case 'terrainChoice': return `one terrain type costs ${e.by} less (min ${e.min})`;
    case 'noRecruit': return 'no recruiting this turn';
    case 'sideways': return 'next sideways card is worth more';
    case 'choice': return e.options.map(effectText).join(' or ');
    case 'all': return e.effects.map(effectText).join(', ');
    case 'unimplemented': return 'not in the game yet';
  }
}

const opsText = (ops: Op[], s: GameState, p: Player): string => ops.map((o) => opText(o, s, p)).filter(Boolean).join(', ') || 'no effect';

const MODE = { basic: 'Basic', strong: 'Strong', sidewaysMove: 'Sideways', sidewaysInfluence: 'Sideways', sidewaysAttack: 'Sideways', sidewaysBlock: 'Sideways' } as const;

function actionText(a: Action, s: GameState): string {
  const p = s.players[currentPlayerId(s)!];
  const c = s.combat;
  const enemyName = (i: number) => ENEMY[c!.enemies[i].enemyId].name;
  switch (a.type) {
    case 'chooseTactic': { const t = TACTICS[s.time].find((x) => x.number === a.tactic)!; return `Tactic ${t.number}: ${t.name} — ${t.effect}`; }
    case 'playCard': return `${MODE[a.mode]}: ${opsText(a.ops, s, { ...p, hand: p.hand.filter((_, i) => i !== a.handIndex) })}`;
    case 'rest': return `Rest (discard ${CARDS[p.hand[a.handIndex]].name} and all Wounds in hand)`;
    case 'slowRecovery': return 'Slow recovery (discard one Wound)';
    case 'move': return `Move to ${a.q},${a.r}`;
    case 'explore': return 'Explore a new tile';
    case 'challenge': return `Challenge ${a.targets.map((k) => ENEMY[s.hexes[k].enemy!].name).join(' and ')}`;
    case 'attack': return `Attack ${a.targets.map(enemyName).join(' and ')}`;
    case 'block': return `Block ${enemyName(a.target)}`;
    case 'assignDamage': return a.to < 0 ? `Hero takes the damage (${c!.damage!.remaining})` : `${UNIT[p.units[a.to].id].name} takes damage`;
    case 'endPhase': return c!.phase === 'attack' ? 'End combat' : `End ${c!.phase} phase`;
    case 'enterSite': return `Enter the ${s.hexes[`${p.q},${p.r}`].site}`;
    case 'burnMonastery': return 'Burn the monastery (Reputation -3)';
    case 'buyHealing': return 'Buy 1 Healing';
    case 'plunder': return 'Plunder the village (draw 2, Reputation -1)';
    case 'chooseCrystal': return `Take a ${a.color} crystal`;
    case 'useUnit': return `${UNIT[p.units[a.unit].id].name}: ${opsText(a.ops, s, p)}`;
    case 'useSkill': return `${SKILL[a.skill].name}: ${opsText(a.ops, s, p)}`;
    case 'healUnit': return `Heal ${UNIT[p.units[a.unit].id].name}`;
    case 'harvest': return `Savage Harvesting: discard ${CARDS[p.hand[a.handIndex]].name} for a ${CARDS[p.hand[a.handIndex]].color} crystal`;
    case 'recruit': return `Recruit ${UNIT[s.offers.units[a.index]].name} (${UNIT[s.offers.units[a.index]].cost})${a.disband !== undefined ? `, disbanding ${UNIT[p.units[a.disband].id].name}` : ''}`;
    case 'buy': return a.item === 'artifact' ? 'Buy an Artifact (12)' : a.item === 'spell' ? `Buy ${CARDS[s.offers.spells[a.index!]].name} (7 + ${payText(a.payment!)})` : `Buy ${CARDS[s.offers.advanced[a.index!]].name} (6)`;
    case 'claim': {
      const head = p.pending[0];
      if (a.index < 0 && !a.skill) return 'Take nothing';
      if (head.kind === 'artifact') return `Keep ${CARDS[head.options![a.index]].name}`;
      if (head.kind === 'spell') return `Take ${CARDS[s.offers.spells[a.index]].name}`;
      if (head.kind === 'advancedAction') return `Take ${CARDS[s.offers.advanced[a.index]].name}`;
      if (head.kind === 'unit') return `Take ${UNIT[s.offers.units[a.index]].name}${a.disband !== undefined ? `, disbanding ${UNIT[p.units[a.disband].id].name}` : ''}`;
      return `Level up: ${a.skill ? SKILL[a.skill].name : 'no Skill'}${a.index >= 0 ? ` + ${CARDS[s.offers.advanced[a.index]].name}` : ''}`;
    }
    case 'rethink': return a.handIndices.length ? `Rethink: swap ${a.handIndices.map((i) => CARDS[p.hand[i]].name).join(', ')}` : 'Rethink: keep this hand';
    case 'stealDie': return `Steal the ${s.source[a.index].color} die`;
    case 'prepare': return `Preparation: take ${CARDS[a.card].name}`;
    case 'rightMoment': return 'The Right Moment: take another turn after this one';
    case 'longNight': return 'Long Night: 3 random discards become the deck';
    case 'manaSearch': return `Mana Search: re-roll ${a.dice.map((i) => s.source[i].color).join(' and ')}`;
    case 'meditate': return `Meditation: swap ${a.handIndices.map((i) => CARDS[p.hand[i]].name).join(', ')}`;
    case 'sparingPower': return a.choice === 'stash' ? 'Sparing Power: store the top card' : 'Sparing Power: take the stored cards';
    case 'announceEndOfRound': return 'Announce the end of the Round';
    case 'endTurn': return 'End turn';
  }
}

// ---------------------------------------------------------------- map

const SIZE = HEX;
const HERO_COLOR = ['#c9432f', '#3b78c4', '#2f8f4a', '#8a5cc0'];
const px = (q: number, r: number): [number, number] => [SIZE * Math.sqrt(3) * (q + r / 2), SIZE * 1.5 * r];
const corners = (x: number, y: number): string =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 30); return `${(x + SIZE * Math.cos(a)).toFixed(1)},${(y + SIZE * Math.sin(a)).toFixed(1)}`; }).join(' ');
const tokenLabel = (id: string): string => `${ENEMY[id].attack?.value ?? 'S'}·${ENEMY[id].armor}`;

function mapSvg(s: GameState, legal: Action[], interactive: boolean): string {
  const hexes = Object.values(s.hexes);
  const moves = new Map(legal.filter((a) => a.type === 'move').map((a: any) => [`${a.q},${a.r}`, a]));
  const explores = legal.filter((a) => a.type === 'explore') as Extract<Action, { type: 'explore' }>[];
  const pts = [...hexes.map((h) => px(h.q, h.r)), ...explores.flatMap((e) => slotHexes(e.i, e.j).map(([q, r]) => px(q, r)))];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const box = [Math.min(...xs) - SIZE - 4, Math.min(...ys) - SIZE - 4, Math.max(...xs) - Math.min(...xs) + 2 * SIZE + 8, Math.max(...ys) - Math.min(...ys) + 2 * SIZE + 8];
  let out = `<svg viewBox="${box.map((n) => n.toFixed(0)).join(' ')}" preserveAspectRatio="xMidYMid meet">`;
  if (interactive) {
    explores.forEach((e, k) => {
      for (const [q, r] of slotHexes(e.i, e.j)) { const [x, y] = px(q, r); out += `<polygon class="ghost" data-explore="${k}" points="${corners(x, y)}"><title>Explore here</title></polygon>`; }
    });
  }
  // Terrain first, then everything standing on it, so that pieces are never hidden by a neighbouring space.
  for (const h of hexes) {
    const [x, y] = px(h.q, h.r);
    out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">${hexArt(h.terrain)}</g>`;
  }
  for (const h of hexes) {
    const [x, y] = px(h.q, h.r);
    const k = `${h.q},${h.r}`;
    const go = interactive && moves.has(k);
    const owner = h.owner !== undefined ? ` — held by ${s.players[h.owner].name}` : '';
    const title = `${cap(h.terrain)}${h.site ? `, ${h.site}${h.color ? ` (${h.color})` : ''}` : ''}${owner}`;
    out += `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">`;
    if (h.site) out += siteArt(h.site, h.color, !!h.burned);
    if (h.owner !== undefined) out += `<g transform="translate(-19 -17)">${heroToken('', HERO_COLOR[h.owner], 5)}</g>`;
    const tokens = [...(h.enemy ? [{ enemyId: h.enemy, revealed: true }] : []), ...(h.garrison ?? [])];
    tokens.forEach((g, i) => {
      const def = ENEMY[g.enemyId];
      const tx = -(tokens.length - 1) * 9 + i * 18;
      const tip = g.revealed ? `${def.name}: attack ${def.attack?.value ?? 'summons'}, armor ${def.armor}, Fame ${def.fame}${def.abilities.length ? ` — ${def.abilities.join(', ')}` : ''}` : 'Face-down defender';
      out += `<g transform="translate(${tx} ${h.site ? 16 : 4})">${enemyToken(def.group, h.site ? 10 : 13, g.revealed ? tokenLabel(g.enemyId) : '?', g.revealed)}<title>${esc(tip)}</title></g>`;
    });
    if (h.ruin) {
      const token = h.ruin.revealed ? RUIN[h.ruin.token] : null;
      const label = !token ? '?' : token.kind === 'altar' ? `altar` : token.enemies.length + ' foes';
      out += `<g transform="translate(0 18)"><rect x="-17" y="-7" width="34" height="12" rx="6" fill="${token?.kind === 'altar' ? manaColor(token.color) : '#f1d36a'}" stroke="#0007"/><text y="2.5" style="font-size:8px;font-weight:700;fill:${token?.kind === 'altar' && token.color !== 'white' ? '#fff' : '#222'}">${label}</text><title>${esc(token ? (token.kind === 'altar' ? `Altar: pay 3 ${token.color} mana for 7 Fame` : `Guarded by ${token.enemies.join(' and ')}; reward ${token.rewards.join(' and ')}`) : 'Face-down ruins token')}</title></g>`;
    }
    out += `</g><polygon class="hex${go ? ' go' : ''}" ${go ? `data-move="${k}"` : ''} points="${corners(x, y)}"><title>${esc(title)}</title></polygon>`;
  }
  s.players.forEach((p) => {
    const [x, y] = px(p.q, p.r);
    const here = s.players.filter((o) => o.q === p.q && o.r === p.r);
    const dx = (here.indexOf(p) - (here.length - 1) / 2) * 17;
    out += `<g transform="translate(${(x + dx).toFixed(1)} ${(y - 2).toFixed(1)})" style="pointer-events:none">${heroToken(p.hero, HERO_COLOR[p.id], 11)}</g>`;
  });
  return out + '</svg>';
}

// ---------------------------------------------------------------- panels

const dice = (s: GameState): string => s.source.map((d) => `<span title="${d.color}${d.takenBy !== null ? ' (taken)' : ''}">${dieSvg(d.color, d.takenBy !== null)}</span>`).join('');
const mana = (rec: Record<string, number>): string => Object.entries(rec).filter(([, n]) => n > 0).map(([c, n]) => `<span title="${c}">${crystalSvg(c)}×${n}</span>`).join(' ') || '—';
const unitChip = (id: string, extra = ''): string =>
  `<span class="chip unit" title="${esc(UNITS.find((x) => x.id === id)!.abilities.join(' | '))} — recruited at ${UNIT[id].recruitAt.join(', ')}">${iconSvg(effectIcon(UNIT_ABILITIES[id][0].effect), 13)} ${esc(UNIT[id].name)}${extra}</span>`;

function playerBox(s: GameState, p: Player, current: boolean): string {
  const units = p.units.map((u) => unitChip(u.id, `${u.wounds ? ' ✚' : ''}${u.spent ? ' ·spent' : ''}`)).join(' ');
  const skills = p.skills.map((k) => `<span class="chip" title="${esc(SKILL[k.id].effect)}">${iconSvg(effectIcon(SKILL_EFFECTS[k.id]), 13)} ${esc(SKILL[k.id].name)}${k.flipped ? ' ·used' : ''}</span>`).join(' ');
  const wounds = [...p.deck, ...p.hand, ...p.discard].filter((id) => id === 'wound').length;
  return `<div class="player${current ? ' cur' : ''}">${inlineSvg(heroToken(p.hero, HERO_COLOR[p.id], 9), 26, 28)} <b>${esc(p.name)}</b> ${esc(p.hero)}${p.controller === 'ai' ? ' (AI)' : ''}
    <div class="bar"><span class="chip">Fame ${p.fame}</span><span class="chip">Level ${p.level}</span><span class="chip">Rep ${p.reputation}</span><span class="chip">Armor ${p.armor}</span><span class="chip">Hand ${p.hand.length}/${p.handLimit}</span><span class="chip">Deck ${p.deck.length}</span><span class="chip">Wounds ${wounds}</span><span class="chip">Units ${p.units.length}/${commandTokens(p)}</span></div>
    <div class="bar">Crystals ${mana(p.crystals)}</div>${units ? `<div class="bar">${units}</div>` : ''}${skills ? `<div class="bar">${skills}</div>` : ''}</div>`;
}

function combatBox(s: GameState): string {
  const c = s.combat!;
  const rows = c.enemies.map((e) => {
    const def = ENEMY[e.enemyId];
    const attack = enemyAttack(e);
    const state = e.defeated ? 'defeated' : e.blocked ? 'blocked' : e.noAttack ? 'not attacking' : e.dealt ? 'damage dealt' : '';
    return `<tr><td>${inlineSvg(enemyToken(def.group, 10, ''), 24)} ${esc(def.name)}${e.summonedId ? ` → ${esc(ENEMY[e.summonedId].name)}` : ''}</td><td>${enemyArmor(e)}</td><td>${attack ? `${ELEMENT[attack.element]}${attack.value}` : '—'}</td><td>${[...enemyAbilities(e), ...(e.siteFortified ? ['walls'] : [])].join(', ')}</td><td>${enemyResists(e).join(', ')}</td><td>${def.fame}</td><td>${state}</td></tr>`;
  }).join('');
  const pool = (name: string, rec: Record<string, number>) => { const t = Object.entries(rec).filter(([, n]) => n).map(([el, n]) => `${n}${el === 'physical' ? '' : ' ' + el}`).join(' + '); return t ? `<span class="chip">${name} ${t}</span>` : ''; };
  return `<div class="box"><h2>Combat — ${c.phase} phase${c.nightRules ? ' (night rules)' : ''}</h2><table><tr><th>Enemy</th><th>Armor</th><th>Attack</th><th>Abilities</th><th>Resists</th><th>Fame</th><th></th></tr>${rows}</table>
    <div class="bar" style="margin-top:6px">${pool('Ranged', c.points.ranged)}${pool('Siege', c.points.siege)}${pool('Attack', c.points.melee)}${pool('Block', c.points.block)}${c.damage ? `<span class="chip">Damage to assign ${c.damage.remaining}</span>` : ''}</div></div>`;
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
  if (!game) return renderSetup();
  const s = game.state;
  if (s.phase === 'gameOver') return renderGameOver(s);
  const pid = currentPlayerId(s)!;
  const p = s.players[pid];
  const human = p.controller === 'human';
  const humans = s.players.filter((x) => x.controller === 'human').length;
  if (human && humans > 1 && viewer !== pid) {
    app().innerHTML = `<div class="cover"><h1>Pass the screen to ${esc(p.name)}</h1><button class="primary" id="ready">I'm ${esc(p.name)} — show my turn</button></div>`;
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
    const def = CARDS[id];
    const usable = human && cardActs(i).length > 0;
    const tip = id === 'wound' ? 'Wound' : `${def.type ?? 'basic'} — Basic: ${effectText(def.basic)} — Strong: ${effectText(def.strong)}`;
    return `<div class="card k-${id === 'wound' ? 'wound' : def.color ?? 'none'} t-${def.type ?? 'basic'}${selectedCard === i ? ' sel' : ''}${usable ? '' : ' dead'}" data-card="${i}" title="${esc(tip)}"><span class="pic">${iconSvg(id === 'wound' ? 'wound' : effectIcon(def.basic), 26)}</span><b>${esc(def.name)}</b><small>${id === 'wound' ? 'clogs your hand' : esc(effectText(def.basic))}</small></div>`;
  }).join('') : '';
  const selected = human && selectedCard !== null && selectedCard < p.hand.length ? cardActs(selectedCard) : [];
  const others = legal.filter((a) => !['playCard', 'rest', 'move', 'explore'].includes(a.type));
  const button = (a: Action) => `<button data-act="${legal.indexOf(a)}"${a.type === 'endTurn' ? ' class="primary"' : ''}>${esc(describeFor(a, s))}</button>`;

  const offers = `<div class="bar"><b>Units</b> ${s.offers.units.map((id) => unitChip(id, ` ${UNIT[id].cost}`)).join(' ') || '—'}</div>
    <div class="bar"><b>Actions</b> ${s.offers.advanced.map((id) => `<span class="chip k-${CARDS[id].color}" title="${esc(`Basic: ${effectText(CARDS[id].basic)} — Strong: ${effectText(CARDS[id].strong)}`)}">${iconSvg(effectIcon(CARDS[id].basic), 13)} ${esc(CARDS[id].name)}</span>`).join(' ')}</div>
    <div class="bar"><b>Spells</b> ${s.offers.spells.map((id) => `<span class="chip k-${CARDS[id].color}" title="${esc(`Basic: ${effectText(CARDS[id].basic)} — Strong: ${effectText(CARDS[id].strong)}`)}">${iconSvg(effectIcon(CARDS[id].basic), 13)} ${esc(CARDS[id].name)}</span>`).join(' ')}</div>`;
  const tactic = p.tactic ? TACTICS[s.time].find((t) => t.number === p.tactic)!.name : '';
  const prompt = !human ? `${esc(p.name)} (AI) is thinking…`
    : s.endOfTurn ? `End of turn: choose your ${p.pending[0].kind === 'levelUp' ? 'level-up' : p.pending[0].kind}`
    : s.phase === 'tactics' ? 'Choose a tactic' : `${esc(p.name)}'s turn${tactic ? ` — ${tactic}` : ''}`;

  app().innerHTML = `<div class="layout"><div class="mapwrap">${mapSvg(s, legal, human)}</div><div class="side">
    <div class="box"><div class="bar"><b>Round ${s.round}/${s.totalRounds}</b><span class="chip">${s.time === 'day' ? '☀ Day' : '☾ Night'}</span><span>Source ${dice(s)}</span><span class="chip">Tiles left ${s.tileStack.length}</span>${s.endAnnouncedBy !== null ? '<span class="chip">Round ending</span>' : ''}${s.finalTurns !== null ? '<span class="chip">Final turns</span>' : ''}</div>${offers}</div>
    ${s.combat ? combatBox(s) : ''}
    <div class="box"><h2>${prompt}</h2>
      ${human ? `<div class="bar"><span class="chip">Move ${p.movePoints}</span><span class="chip">Influence ${p.influencePoints}</span>${p.healPoints ? `<span class="chip">Healing ${p.healPoints}</span>` : ''}<span>Mana ${mana({ ...p.tokens, gold: p.goldTokens, black: p.blackTokens })}</span></div>` : ''}
      ${shown ? `<h2>${esc(shown.name)}'s hand</h2><div class="hand">${hand || '—'}</div>` : ''}
      ${selected.length ? `<h2>${esc(CARDS[p.hand[selectedCard!]].name)}</h2><div class="actions">${selected.map(button).join('')}</div>` : ''}
      ${others.length ? `<h2>Actions</h2><div class="actions">${others.map(button).join('')}</div>` : ''}
      ${human ? `<div class="bar" style="margin-top:8px"><button id="undo" ${game.canUndo() ? '' : 'disabled'}>Undo</button><small>Click a highlighted space to move, a dashed outline to explore.</small></div>` : ''}
    </div>
    <div class="box"><h2>Heroes</h2>${s.players.map((x) => playerBox(s, x, x.id === pid)).join('')}</div>
    <div class="box"><h2>Log</h2><div class="log">${log.slice(-40).reverse().map(esc).join('<br>')}</div></div>
  </div></div>`;

  const act = (a: Action) => { perform(a); };
  app().querySelectorAll<HTMLElement>('[data-act]').forEach((el) => (el.onclick = () => act(legal[Number(el.dataset.act)])));
  app().querySelectorAll<HTMLElement>('[data-card]').forEach((el) => (el.onclick = () => { selectedCard = selectedCard === Number(el.dataset.card) ? null : Number(el.dataset.card); render(); }));
  app().querySelectorAll<SVGElement>('[data-move]').forEach((el) => (el.onclick = () => act(legal.find((a) => a.type === 'move' && `${a.q},${a.r}` === el.dataset.move)!)));
  const explores = legal.filter((a) => a.type === 'explore');
  app().querySelectorAll<SVGElement>('[data-explore]').forEach((el) => (el.onclick = () => act(explores[Number(el.dataset.explore)])));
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
  const rows = scores.map((x) => `<tr><td>${esc(s.players[x.playerId].name)}</td><td>${x.fame}</td><td>${x.knowledge}</td><td>${x.loot}</td><td>${x.leader}</td><td>${x.conqueror}</td><td>${x.adventurer}</td><td>${x.beating}</td><td>${x.cities}</td><td>${x.titles}</td><td><b>${x.total}</b></td></tr>`).join('');
  app().innerHTML = `<div class="setup"><h1>${esc(s.players[scores[0].playerId].name)} wins</h1><table><tr><th>Hero</th><th>Fame</th><th>Knowledge</th><th>Loot</th><th>Leader</th><th>Conqueror</th><th>Adventurer</th><th>Beating</th><th>Cities</th><th>Titles</th><th>Total</th></tr>${rows}</table><p><button class="primary" id="again">New game</button></p></div>`;
  document.getElementById('again')!.onclick = () => { game = null; render(); };
}

function renderSetup(): void {
  const row = (i: number) => `<div class="row" data-row="${i}"><input value="${i === 0 ? 'Player 1' : `Rival ${i}`}" size="12"><select class="hero">${HEROES.map((h, k) => `<option${k === i ? ' selected' : ''}>${h}</option>`).join('')}</select><select class="ctl"><option value="human"${i === 0 ? ' selected' : ''}>Human</option><option value="ai"${i > 0 ? ' selected' : ''}>AI</option></select></div>`;
  app().innerHTML = `<div class="setup"><h1>Magic Wonder</h1><p>A personal-use digital take on Mage Knight: competitive conquest against AI heroes, or pass-and-play on one screen.</p>
    <div class="row">Heroes <select id="count"><option>2</option><option>3</option><option>4</option></select> Rounds <select id="rounds"><option>6</option><option>4</option><option>2</option></select> Seed <input id="seed" size="8" value="${Math.floor(Math.random() * 1e6)}"></div>
    <div class="row">AI <select id="strength"><option value="120">Quick (weaker)</option><option value="320" selected>Thoughtful (a few seconds a turn)</option></select></div>
    <div id="rows">${row(0)}${row(1)}</div><p><button class="primary" id="start">Start game</button></p></div>`;
  const count = document.getElementById('count') as HTMLSelectElement;
  count.onchange = () => { document.getElementById('rows')!.innerHTML = Array.from({ length: Number(count.value) }, (_, i) => row(i)).join(''); };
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
  selectedCard = null;
  log = [];
  render();
}

render();
