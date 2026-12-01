import {
  CARDS, ENEMY, SKILL, TACTICS, UNIT, currentPlayerId,
  type Action, type Effect, type GameState, type Op, type Payment, type Player,
} from '../engine';

/** Everything the screen says in words: payments, effects, and what each action does. */

export const esc = (s: string): string => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- describing things in words

export const ELEMENT = { physical: '', fire: 'Fire ', ice: 'Ice ', coldFire: 'Cold Fire ' } as const;

/**
 * What is paid, in words. Given the game, a Source die is named by the colour it shows: a gold die standing in
 * for blue is a different payment from the blue die, and the two must not read the same.
 */
export function payText(pay: Payment, s?: GameState): string {
  switch (pay.from) {
    case 'token': return `${pay.color} token`;
    case 'crystal': return `${pay.color} crystal`;
    case 'die': {
      const shown = s?.source[pay.index]?.color;
      return !shown ? `Source die as ${pay.as}` : shown === pay.as ? `${shown} Source die` : `${shown} Source die as ${pay.as}`;
    }
    case 'stolen': return `stolen die (${pay.as})`;
    case 'goldToken': return `gold token as ${pay.as}`;
    case 'blackToken': return 'black token';
    case 'blackDie': return 'black Source die';
  }
}

export function opText(o: Op, s: GameState, p: Player): string {
  switch (o.op) {
    case 'pay': return `pay ${payText(o.payment, s)}`;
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
    case 'setDie': { const shown = s.source[o.index]?.color; return `set ${shown ? `the ${shown}` : 'a'} Source die to ${o.color} for 2 ${o.color} tokens`; }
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
export function effectText(e: Effect): string {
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

export const opsText = (ops: Op[], s: GameState, p: Player): string => ops.map((o) => opText(o, s, p)).filter(Boolean).join(', ') || 'no effect';

export const MODE = { basic: 'Basic', strong: 'Strong', sidewaysMove: 'Sideways', sidewaysInfluence: 'Sideways', sidewaysAttack: 'Sideways', sidewaysBlock: 'Sideways' } as const;

export function actionText(a: Action, s: GameState): string {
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
    case 'finishTurn': return 'End turn';
  }
}

