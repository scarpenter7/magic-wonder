import { TACTICS, UNIT, owesCard, passingThrough, withdrawal, type Action, type GameState, type Player } from '../engine';
import { unitAbilityNote } from './choices';
import { endTurnWords } from './text';

/** A tactic's button says what the tactic says. */
const tactic = (s: GameState, name: string): Help | null => {
  const t = [...TACTICS.day, ...TACTICS.night].find((x) => x.name === name);
  return t ? { title: `Tactic ${t.number}: ${t.name}`, lines: [t.effect] } : null;
};

/**
 * What a button in the Turn box or a choice menu does, for its tip (G73): what it is, what it costs, and what it
 * ends. Plain words, a title and a few lines; `null` where the button's own words already say all there is.
 */
export interface Help { title: string; lines: string[] }

export function actionHelp(a: Action | { type: 'undo' }, s: GameState, p: Player): Help | null {
  switch (a.type) {
    case 'rest':
    case 'slowRecovery':
      return {
        title: 'Rest',
        lines: [
          'Resting is your action for this turn: you do not move, fight or deal with the locals before it or after it.',
          'Healing and special effects are fine, before the rest or after it. Heal first: a Wound healed is gone for good.',
          'A standard rest: discard one card that is not a Wound, together with any number of Wounds from your hand.',
          'When your hand holds only Wounds, a slow recovery: discard just one Wound.',
          'The cards go to your discard pile. Wounds discarded are not healed away: they come back into your deck when the Round ends.',
          'Good for: clearing Wounds and weak cards out of your hand, so that you draw better next turn.',
        ],
      };
    case 'tidy':
      return {
        title: 'Discard before drawing',
        lines: [
          'At the end of your turn, before you draw, you may discard any cards you do not want from your hand, as many as you like. Wounds cannot be discarded this way.',
          'You then draw back up to your hand limit, so every card discarded is a fresh card drawn in its place.',
          'Good for: cards that will not help next turn, such as Block cards when you mean to explore. Each discard can be taken back until you end the turn.',
        ],
      };
    case 'endTurn': {
      // What this turn would end with that a hero may not expect (rules 8).
      const back = withdrawal(s, p);
      const extra = [
        ...(back ? [`${passingThrough(s, p) ? 'You cannot stay on another hero\'s space.' : 'Nobody can stop here.'} Your turn ends with a Forced Withdrawal: you go back the way you came to the nearest safe space and take ${back} Wound${back > 1 ? 's' : ''}, one for each space.`] : []),
        ...(owesCard(s, p) ? ['You used no card this turn. A turn needs at least one, so you will discard a card before you draw.'] : []),
      ];
      // Named by what it begins; "End turn" is only the last click (Sam, 2026-12-06).
      const title = endTurnWords(s);
      if (title === 'End turn') return { title, lines: [...extra, 'Ends your turn and passes play to the next hero. Cards played go to your discard pile, Move, Influence and mana tokens left over are lost, and you draw back up to your hand limit.', 'It cannot be taken back.'] };
      return {
        title,
        lines: [
          ...extra,
          'You are done acting this turn. Cards played go to your discard pile; Move, Influence and mana tokens left over are lost.',
          'Then come the things that happen at the end of a turn: a reward to choose, a crystal from a mine you stand on, a Level reached. Before you draw, you may discard any cards you do not want from your hand.',
          'End turn is the last button: it draws your cards and passes play. Until then this step can be taken back with Undo, unless it rolls or draws something: then it is marked with a padlock.',
        ],
      };
    }
    case 'finishTurn':
      return {
        title: 'End turn',
        lines: [
          'Draws you back up to your hand limit and passes play to the next hero. What you chose at the end of this turn is kept.',
          'It cannot be taken back once the next hero has begun.',
        ],
      };
    case 'forfeit':
      return {
        title: 'Pass',
        lines: [
          'The end of the Round has been announced and you have no card left, in hand or in your draw pile. The rules ask you to give up this turn.',
          'You get nothing from the space you stand on. The new Round deals you a full hand.',
        ],
      };
    case 'nextAttack':
      return { title: 'Order of damage', lines: ['You choose the order in which unblocked enemies deal their damage. This one goes first.', 'It matters when a Unit can take a blow for you, or when a Skill lessens the next damage you take.'] };
    case 'rewardFirst':
      return { title: 'Order of rewards', lines: ['Claim your rewards in the order you like: this one now, the others after it.'] };
    case 'takeBanner':
      return { title: 'Take a Banner back', lines: ['A new Round begins, so you may take this Banner off its Unit. It is shuffled into your deck and you can draw it again.'] };
    case 'keepBanners':
      return { title: 'Leave the Banners', lines: ['Your Units keep the Banners they carry, ready for use in the new Round.'] };
    case 'announceEndOfRound':
      return {
        title: 'Announce the end of the Round',
        lines: [
          'Your draw pile is empty, so instead of a turn you may announce that the Round ends.',
          'Every other hero then has one last turn, and the Round is over.',
          s.rules >= 8 ? 'Takes your whole turn: points and mana you have now are lost.' : 'Takes your whole turn.',
        ],
      };
    case 'challenge':
      return {
        title: 'Challenge',
        lines: [
          'Attack the rampaging enemies next to you that you choose, without moving onto their space.',
          'Starts a fight at once: it is your action for this turn, and you cannot move after it.',
          'Beaten enemies give Fame; enemies that hit you give Wounds.',
        ],
      };
    case 'enterSite':
      return {
        title: 'Enter',
        lines: [
          'Go into the place where you stand: a dungeon, tomb, monster den, spawning grounds or ruins.',
          'Its defenders are revealed and the fight starts at once. It is your action for this turn.',
          'Beaten, the place gives its reward at the end of your turn.',
        ],
      };
    case 'explore':
      return { title: 'Explore', lines: ['Pay 2 Move to turn over a new tile at the edge of the map, next to where you stand.', 'You may go on moving afterwards.'] };
    case 'recruit':
      return { title: 'Recruit', lines: ['Hire a Unit from the offer that this kind of place recruits, paying its cost in Influence.', 'Each Unit takes a command token. With none free, one of your Units is disbanded to make room.', 'Dealing with the locals is your action for this turn.'] };
    case 'buyHealing':
      return { title: 'Buy healing', lines: [`Pay ${s.hexes[`${p.q},${p.r}`]?.site === 'monastery' ? 2 : 3} Influence for one point of Healing: it heals one Wound in your hand, or one wounded Unit's Wound.`, 'Dealing with the locals is your action for this turn.'] };
    case 'buy':
      return { title: a.item === 'spell' ? 'Buy a Spell' : a.item === 'artifact' ? 'Buy an Artifact' : 'Buy an Advanced Action', lines: [a.item === 'spell' ? 'Pay 7 Influence and one mana of the Spell\'s colour; the Spell goes on top of your draw pile, so you draw it next.' : a.item === 'artifact' ? 'Pay 12 Influence. At the end of your turn you draw two Artifacts and keep one, which goes on top of your draw pile.' : 'Pay 6 Influence; the card goes on top of your draw pile, so you draw it next.', 'Dealing with the locals is your action for this turn.'] };
    case 'plunder':
      return { title: 'Plunder', lines: [`Burn the village's goods and take what you can carry: ${p.deck.length >= 2 ? 'draw 2 cards now' : p.deck.length === 1 ? 'draw 1 card now, the only one left in your draw pile' : 'nothing to draw, as your draw pile is empty'}.`, 'Costs 1 Reputation. Only at the start of a turn, before anything else, and once a turn.'] };
    case 'burnMonastery':
      return { title: 'Burn the monastery', lines: ['Fight a violet enemy here. Beaten, the monastery is burned and you gain an Artifact.', 'Costs 3 Reputation, and nobody can recruit or buy here again.', 'Starts a fight: your action for this turn.'] };
    case 'endPhase':
      return s.combat ? { title: 'End this phase', lines: [({ ranged: 'Ends the Ranged and Siege phase: next, enemies still standing attack and you block.', block: 'Ends the Block phase: attacks not blocked hit you or your Units.', damage: 'Ends the Damage phase: next, you attack the enemies still standing.', attack: 'Ends the fight. Enemies still standing stay where they are.' } as Record<string, string>)[s.combat.phase] ?? 'Goes on to the next phase of the fight.', 'Attack or Block not spent is lost.'] } : null;
    case 'useUnit': {
      // G116: the Unit's whole ability text, each with what it costs, then the general rule.
      const u = p.units[a.unit];
      const def = u ? UNIT[u.id] : undefined;
      const all = def ? def.abilities.map((text, i) => { const note = unitAbilityNote(s, u.id, i); return note && !/pay|Wounded/i.test(text) ? `${text} (${note})` : text; }) : [];
      return { title: def ? def.name : 'Use a Unit', lines: [...all.map((x) => `• ${x}`), 'Using one ability spends the Unit until the next Round. Wounded Units cannot act.'] };
    }
    case 'useSkill':
      return { title: 'Use a Skill', lines: ['Uses this Skill. Most Skills can be used once a turn or once a Round, and are turned over until then.'] };
    case 'rethink': return tactic(s, 'Rethink');
    case 'manaSearch': return tactic(s, 'Mana Search');
    case 'meditate': return tactic(s, 'Midnight Meditation');
    case 'sparingPower': return tactic(s, 'Sparing Power');
    case 'rightMoment': return tactic(s, 'The Right Moment');
    case 'longNight': return tactic(s, 'Long Night');
    case 'stealDie': return tactic(s, 'Mana Steal');
    case 'cumber':
      return { title: 'Cumbersome', lines: ['Spend the Move gathered in this Block phase on a Cumbersome enemy: its attack drops by as much.'] };
    case 'agility':
      return { title: 'Agility', lines: [a.to === 'melee' ? 'Spend the Move kept for this fight as Attack, one for one.' : 'Spend the Move kept for this fight as Ranged Attack, two for one.'] };
    case 'shortBlock':
      return { title: 'Ice Shield', lines: ['The Block gathered is too low to stop this attack, but the enemy still loses the Armor.', 'Spends the Block gathered so far, and the attack still comes.'] };
    case 'parley':
      return { title: 'Diplomacy', lines: ['Spend the Influence kept for this fight as Block.'] };
    case 'wings':
      return { title: 'Wings of Night', lines: ['Stop one more enemy from attacking, for 1 Move more than the last one.'] };
    case 'healWound':
      return { title: 'Heal a Wound', lines: ['Spend 1 Healing to throw away a Wound from your hand.', 'Healing is one pool: each point heals a Wound in your hand, or goes toward a wounded Unit, which costs Healing equal to its level. Unspent Healing is lost when a fight starts and at the end of the turn.'] };
    case 'healUnit':
      return { title: 'Heal a Unit', lines: ['Spend Healing on this Unit: healing one of its Wounds costs Healing equal to the Unit\'s level.'] };
    case 'harvest':
      return { title: 'Harvest', lines: ['Discard this card for a crystal of the mine\'s colour.'] };
    case 'undo':
      return { title: 'Undo', lines: ['Takes back your latest step it can. A step that revealed something (a card drawn, a die rolled, a tile or a token turned over) stays: it is marked with a padlock. The steps before it can still be taken back, as if it had come first, unless it needed them or would then turn up something different; then the reason shows beside the button.'] };
    default:
      return null;
  }
}
