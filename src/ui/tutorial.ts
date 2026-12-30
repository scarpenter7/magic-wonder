import { CARDS, applyAction, createGame, legalActions, type Action, type GameState } from '../engine';

/**
 * The guided playthrough. It is the real game on a small prepared position, taken one step at a time:
 * each step either explains something (read it and press Next) or asks for one particular action. The
 * screen offers all that the game does at that point, and the coach lights what the step asks for (Sam, 2026-12-28:
 * "highlight the option to select and not hide the choices"); only that is played, and a click on anything else is
 * answered by the coach, who points back at it. Three fights come one after another, each with one new
 * thing to learn (Sam, 2026-12-28: the first fight was against two monsters at once, which is too much for a first).
 * The first is against one monster and walks through every phase, with a block. The second is against two at once: one
 * is shot before it can strike, the other's blow is taken, with the Wounds it leaves and a card that heals one (Sam,
 * 2026-12-26). No fight passes over a shot that would beat an enemy: where the lesson ends the ranged phase, the hand
 * holds none (Sam, 2026-12-28). The third is about
 * resistances: a monster that halves the Attacks it resists, and a Unit that resists the damage given to it (Sam,
 * 2026-12-27; Ultimate Edition rulebook, pages 8 to 10). Then the lesson closes on what the score is made of and what
 * wins the game.
 */
export interface TutorialStep {
  title: string;
  /** What the coach says. `[[icon]]` stands for the Fame icon, as the set in use draws it. */
  text: string;
  /** What to do now, in one line that stands out: every step that asks for something has it. */
  todo?: string;
  /** What to do once the first click has opened something to choose in, where the words on the button do not say it all. */
  opened?: string;
  /** What the card is paid with, in words: the line shown while the game asks how to pay. */
  pay?: string;
  /** What to light up: a CSS selector. */
  spot?: string;
  /** A button to light up, found by the words on it. */
  button?: string;
  /** The tab of the hand panel this step works in: it is opened as the step begins (G118). */
  tab?: 'hand' | 'units' | 'skills';
  /** The step points at places far apart: the map is shown whole. */
  wholeMap?: true;
  /** The card in hand this step is about. */
  card?: string;
  /** This step is passed by confirming the fight's summary on screen. */
  confirm?: true;
  /** The one action this step asks for. A step without it is read and passed with Next. */
  want?: (a: Action, s: GameState) => boolean;
  /**
   * An attack is let through in this step: the enemy's row shows every choice it has in any game (Sam, 2026-12-28), and
   * this one is the lesson's: into the hero's hand, or a Unit by its id.
   */
  blow?: string;
  /** The second action that the same click brings: an attack is taken, then given to whoever was chosen. */
  then?: (a: Action, s: GameState) => boolean;
  /** Arrange the game after the step, to keep the lesson on its rails. After a step that is read, there is no Back. */
  after?: (s: GameState) => void;
}

const HERO = 'Goldyx';
const VILLAGE = '1,0';
const ORCS = '2,-1';
/** Where one more band comes up for the second fight: on the map any sooner, it would be in the way of the first. */
const SECOND = '1,-1';
/** The monster den of the third turn, and the monster face down in it. */
const DEN = '0,-1';
// Places on the prepared map that the last chapter points at.
const KEEP = '2,-4';
const MINE = '1,-2';
const GLADE = '2,-2';
const MONASTERY = '4,-3';

/** Playing a given card from the hand in a given way. */
const plays = (card: string, mode: 'basic' | 'strong') => (a: Action, s: GameState): boolean =>
  a.type === 'playCard' && a.mode === mode && s.players[0].hand[a.handIndex] === card;

const LEVEL_CARDS = ['frost-bridge', 'heroic-tale', 'refreshing-walk'];

/** The prepared opening: one hero on the portal, a village next door, and orcs beyond it. */
export function tutorialGame(): GameState {
  let s = createGame({ seed: 5, players: [{ name: HERO, hero: HERO, controller: 'human' }] });
  // The lesson starts in the first turn; Tactics are explained at the end.
  s = structuredClone(applyAction(s, legalActions(s).find((a) => a.type === 'chooseTactic' && a.tactic === 1)!).state);
  const p = s.players[0];
  p.hand = ['march', 'promise', 'stamina', 'rage', 'tranquility'];
  p.crystals.blue = 1;
  // One Fame from an earlier deed: the fight of this lesson then brings the second Level within reach.
  p.fame = 1;
  s.source = (['white', 'red', 'green'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
  s.offers.units = ['peasants', 'foresters', 'utem-guardsmen'];
  // The Advanced Actions of the first Level up: none of them fights, so that whichever is picked, the next fight stays
  // the lesson it is, with no better card left lying in the hand.
  const pool = [...s.offers.advanced, ...s.decks.advanced].filter((id) => !LEVEL_CARDS.includes(id));
  s.offers.advanced = [...LEVEL_CARDS];
  s.decks.advanced = pool;
  Object.assign(s.hexes[VILLAGE], { terrain: 'plains', site: 'village' });
  s.hexes[ORCS] = { q: 2, r: -1, tileId: s.hexes[ORCS].tileId, terrain: 'plains', rampaging: 'orc', enemy: 'prowlers' };
  Object.assign(s.hexes[DEN], { site: 'den', garrison: [{ enemyId: 'gargoyle', revealed: false }] });
  return s;
}

/** The hero's whole deck, wherever its cards are, with `hand` drawn from it and the rest left to draw. */
function deal(s: GameState, hand: string[]): void {
  const p = s.players[0];
  const cards = [...p.hand, ...p.deck, ...p.discard, ...p.playArea];
  p.hand = hand.filter((id) => { const at = cards.indexOf(id); if (at >= 0) cards.splice(at, 1); return at >= 0; });
  p.deck = cards;
  p.discard = [];
  p.playArea = [];
}

/**
 * The second fight, on the turn after the first: two bands beside the village, and in hand what the lesson needs. Swiftness
 * shoots the Prowlers and not the Wolf Riders (Armor 4). To block those, who are Swift, would take six of the seven
 * points there are in hand and Unit; to beat them takes Rage and the Peasants exactly.
 */
function twoBands(s: GameState): void {
  const p = s.players[0];
  // The Advanced Action just won stays in hand, where the lesson says it is.
  deal(s, ['swiftness', 'rage', 'stamina', 'tranquility', ...p.hand.filter((id) => CARDS[id].type === 'advanced')]);
  // One way to pay for Swiftness: the white die, the one die of the turn.
  p.crystals = { red: 0, blue: 0, green: 0, white: 0 };
  s.source = (['green', 'red', 'white'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
  Object.assign(s.hexes[SECOND], { rampaging: 'orc', enemy: 'prowlers' });
  Object.assign(s.hexes[ORCS], { rampaging: 'orc', enemy: 'wolf-riders' });
}

/**
 * On to a later turn, for the fight about resistances: the hero healed and at the den, Guardian Golems in the Peasants'
 * place, and an Ice Bolt won along the way. The Golems have the Peasants' Armor, so that only the resistance differs; the
 * Gargoyle's Armor is Rage's Attack exactly, so that the halving alone keeps it standing.
 */
function skipAhead(s: GameState): void {
  // The turn of the second fight is brought to its end first.
  let over = applyAction(s, { type: 'endTurn' }).state;
  if (over.endOfTurn) over = applyAction(over, { type: 'finishTurn' }).state;
  Object.assign(s, structuredClone(over));
  const p = s.players[0];
  [p.q, p.r] = DEN.split(',').map(Number);
  p.units = [{ id: 'guardian-golems', spent: false, wounds: 0, damaged: false }];
  const cards = [...p.hand, ...p.deck, ...p.discard, ...p.playArea].filter((id) => id !== 'wound' && id !== 'ice-bolt');
  p.hand = ['rage', 'ice-bolt'];
  for (const id of ['rage', 'march', 'promise', 'stamina']) {
    const at = cards.indexOf(id);
    if (at >= 0) cards.splice(at, 1);
    if (id !== 'rage') p.hand.push(id);
  }
  p.deck = cards.slice(0, 5);
  p.discard = cards.slice(5);
  p.playArea = [];
  // One way to pay for each of the two cards: the red die for Rage, the blue crystal for Ice Bolt.
  p.crystals = { red: 0, blue: 1, green: 0, white: 0 };
  s.source = (['white', 'red', 'green'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
}

export const TUTORIAL: TutorialStep[] = [
  {
    title: 'Welcome',
    text: 'You are a Mage Knight, sent to explore this land and bend it to your will. In a full game you race rival heroes over several Rounds, and the highest score at the end wins. This lesson is a few short turns with three small fights, then what wins the game. You will see all the choices a real game gives you. What to click next is lit, and nothing can go wrong: if you click something else, this guide just points you back.',
  },
  {
    title: 'How you win', spot: '.player [data-watch="p0-fame"]',
    text: 'Your score is mostly Fame, counted beside the Fame icon [[icon]] next to your portrait. You earn Fame by beating enemies. Fame also raises your Level, which makes you stronger, so that you can beat bigger enemies for more Fame. Everything else in the game serves that loop: moving gets you to a fight, mana and Units win it.',
  },
  {
    title: 'The map', spot: '.mapwrap',
    text: 'This is the land, made of spaces. Your hero stands on the magic portal, on the pulsing white ring. Point at any space, token or figure to see what it is; that works for everything on the screen. Zoom with the wheel or the buttons, and drag to move the map.',
  },
  {
    title: 'Your hand', spot: '.tray',
    text: 'These five cards are your turn. Every card has two effects. The upper one is free. The lower, stronger one costs one mana of the card\'s colour. Point at a card: it lifts, and a note beside it gives the half you point at in full, with its terms explained. Above the cards: your Move and Influence for this turn, your mana and crystals, and the Source.',
  },
  {
    title: 'Move', card: 'march', want: plays('march', 'basic'),
    todo: 'Click the upper half of March.',
    text: 'To go anywhere you need Move points. The upper half of March is its basic effect, Move 2, and it is free.',
  },
  {
    title: 'Walk', spot: `polygon.hex[data-move="${VILLAGE}"]`, want: (a) => a.type === 'move' && `${a.q},${a.r}` === VILLAGE,
    todo: 'Click the lit space with the village.',
    text: 'Spaces you can reach glow; the note on each says what it costs. Plains cost 2 Move, just what you have.',
  },
  {
    title: 'A village', spot: '.offers .unitoffer',
    text: 'You are in a village. Locals deal with you for Influence. Here you can recruit Units, followers who fight beside you, and buy Healing: the choices are at the bottom right, and need Influence, which you do not have yet. The Units for hire are listed in the side panel; point at one to read it.',
  },
  {
    title: 'Mana', card: 'promise', spot: '.res .dice', want: plays('promise', 'strong'),
    todo: 'Click the lower half of Promise.', pay: 'the white die',
    text: 'Peasants cost 4 Influence. Promise gives 2, or 4 with its strong effect, which needs white mana. The Source, the dice just above your hand, has a white die, and you may take one die each turn. The lower half of Promise asks how to pay for its strong effect, and the white die does.',
  },
  {
    title: 'Recruit', button: 'Recruit', opened: 'Click Recruit for 4 Influence, under the Peasants.', want: (a, s) => a.type === 'recruit' && s.offers.units[a.index] === 'peasants',
    todo: 'Click Recruit, at the bottom right.',
    text: 'What the villagers offer is listed at the bottom right. Recruit shows the Units for hire here. You have 4 Influence, and that is what the Peasants cost.',
  },
  {
    title: 'Your Unit', spot: '.handtabs [data-handtab="units"], .player [data-herotab="units"]',
    text: 'The Peasants now follow you. Their card is behind the Units button above your hand, which says New until you open it: click it to see them, then Hand to come back. The Shields on your hero count your Units. A Unit can use one of its abilities each Round, and can take a blow meant for you. You may keep one Unit for each Command token: one for now, more as you grow. Recruiting was this turn\'s action. Each turn allows one: a fight, or dealing with locals.',
  },
  {
    title: 'End the turn', button: 'Finish actions', spot: '.tablecards', want: (a) => a.type === 'endTurn',
    todo: 'Click Finish actions, at the bottom right.',
    text: 'When a turn ends, the cards you played, gathered In play at the corner of the map, are discarded and you draw back up to your hand limit of 5. Move and Influence you did not spend are lost. You have nothing more to do this turn.',
  },
  {
    title: 'Fresh cards', button: 'Discard Tranquility', spot: '.tray', want: (a) => a.type === 'tidy' && a.card === 'tranquility',
    todo: 'Click Discard Tranquility, at the bottom right.',
    text: 'Before you draw, you may discard any cards left in your hand that you do not want, as many as you like: each one discarded is a fresh card drawn in its place. Tranquility is for healing Wounds, and you have none, so let it go.',
  },
  {
    title: 'Draw', button: 'End turn', want: (a) => a.type === 'finishTurn',
    todo: 'Click End turn, at the bottom right.',
    text: 'Wounds can never be discarded this way: they stay in your hand until healed, or put away by a turn spent resting. Keep the rest of your cards: ending the turn draws you back up to 5.',
    after: (s) => {
      // Rage and Stamina were kept; the other three are drawn. None of them shoots.
      deal(s, ['rage', 'stamina', 'determination', 'march', 'promise']);
      // Red mana for Rage's strong effect, which the fight needs: the other two dice show what cannot stand in for it.
      s.source = (['green', 'red', 'white'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
    },
  },
  {
    title: 'Marauders', spot: '.mapwrap [data-enemy="prowlers"]',
    text: 'A new turn, with a hand the lesson has dealt you, and time for a first fight. A band of orcs, the Prowlers, roams beside the village. The token shows its attack on the left, 4, and its Armor on the right, 3. Rampaging enemies bar their space, and you can challenge them from the space next door. Beating them earns Fame and the thanks of the locals.',
  },
  {
    title: 'Challenge', button: 'Challenge Prowlers', want: (a) => a.type === 'challenge' && a.targets.length === 1,
    todo: 'Click Challenge Prowlers, at the bottom right.',
    text: 'You stand next to the Prowlers, so you can start the fight from here. It is your action for this turn.',
  },
  {
    title: 'Combat', spot: '.combatscreen .phases, .combatscreen .cerow',
    text: 'A fight opens on the combat screen, over the map. Its four phases are listed across the top, and the one being played is lit: Ranged and Siege, Block, Damage, Attack. The Prowlers have a row: their picture, what they do, and a bar of what you have gathered against them, with a mark where it is enough. This panel takes you through every phase.',
  },
  {
    title: 'Ranged phase', button: 'End ranged phase', want: (a) => a.type === 'endPhase',
    todo: 'Click End ranged phase, under the bar.',
    text: 'First you may shoot. An enemy beaten now, with Ranged or Siege Attacks, never gets to strike. That takes a card with a Ranged or Siege Attack on it, and there is none in your hand this time: two of your cards are for blocking and for striking back. So there is nothing to do in this phase.',
  },
  {
    title: 'The enemy strikes', card: 'determination', want: plays('determination', 'strong'),
    todo: 'Click the lower half of Determination.', pay: 'the blue crystal',
    text: 'Now the Prowlers strike, for 4. Block it or be hurt. A block must cover the whole attack at once; a partial block does nothing. Determination\'s strong effect is Block 5 and costs blue mana. You hold a blue crystal: stored mana that stays with you between turns. (The buttons under the bar are the other way: to let the blow through. That comes in the next fight.)',
  },
  {
    title: 'Defend', button: 'Defend', want: (a) => a.type === 'block',
    // As in any game, the phase ends by itself once no attack is left to settle.
    then: (a) => a.type === 'endPhase',
    todo: 'Click Defend, under the bar.',
    text: 'You have Block 5 against an attack of 4: the bar has passed its mark and glows. The one point left over is lost. An attack that is blocked does nothing to you, so there will be no damage to deal with, and the fight goes straight on to your own Attack.',
  },
  {
    title: 'Strike back', card: 'rage', want: plays('rage', 'strong'),
    todo: 'Click the lower half of Rage.', pay: 'the red die',
    text: 'The Attack phase: your turn to strike. To beat an enemy, your Attack must reach its Armor, 3 here. Rage\'s strong effect is Attack 4 for one red mana, and the Source has a red die. (Any card can also be played sideways, ignoring its text, for 1 point of what the phase needs.)',
  },
  {
    title: 'Beat them', button: 'Defeat Prowlers', want: (a) => a.type === 'attack',
    todo: 'Click Defeat Prowlers, under the bar.',
    text: 'Attack 4 against Armor 3: the bar has passed its mark, and that is enough.',
  },
  {
    title: 'What the fight brought', spot: '.fightpop [data-fightok]', confirm: true,
    todo: 'Click Confirm.',
    text: 'A fight ends the moment no enemy is left standing, and this summary closes it: what each monster earned you, and the Wounds it dealt you. None this time, for you blocked the blow. Replays show the summary too, and the log keeps the rewards.',
  },
  {
    title: 'Fame', spot: '.player [data-watch="p0-fame"]',
    text: 'The Prowlers were worth 2 Fame. With the 1 you came with, that makes 3, just what Level 2 takes. Point at the Fame icon [[icon]] beside your portrait, lit up now, to see what every Level takes and what it brings. Beating marauders also raised your Reputation, and a good Reputation adds to your Influence whenever you deal with locals.',
  },
  {
    title: 'Claim the Level', button: 'Level up', want: (a) => a.type === 'endTurn',
    todo: 'Click Level up, at the bottom right.',
    text: 'A new Level is claimed at the end of the turn, before you pass it on. The button that finishes your actions says so.',
  },
  {
    title: 'Level up', spot: '.lvlup', want: (a) => a.type === 'claim',
    todo: 'Pick one Skill, then one card.',
    text: 'Level 2 brings a Skill, a power that stays with you for the rest of the game, and an Advanced Action, a card stronger than the ones you began with. Read them, then pick the ones you like best. This choice is yours.',
  },
  {
    title: 'Keep them', button: 'End turn', want: (a) => a.type === 'finishTurn',
    todo: 'Click End turn, at the bottom right.',
    text: 'What you choose at the end of a turn can be taken back with Undo until the turn is ended, and you may discard cards before drawing, as before. Ending the turn keeps your new Skill and card.',
    after: twoBands,
  },
  {
    title: 'A stronger deck', spot: '.pilebtn[data-pile="deck"], .handtabs [data-handtab="skills"]',
    text: 'Your new card went on top of your deck, so it is in your hand already. Your new Skill is behind the Skills button above your hand, marked New until you open it, and used from there. Your deck is everything you can do, and every card won makes each later Round stronger. The Deck button beside your hand shows all of it. That is the game in small: fight, gain Fame, grow, and come back for a bigger fight.',
  },
  {
    title: 'Two at once', spot: '.mapwrap [data-enemy="prowlers"], .mapwrap [data-enemy="wolf-riders"]',
    text: 'And here is a bigger fight. Two bands have come up beside the village: more Prowlers, and Wolf Riders with an attack of 3 and Armor 4. With several enemies, each one strikes that is still standing when the Block phase comes. So the first thing to ask is which of them you can beat before that. (The lesson has dealt you the cards for it.)',
  },
  {
    title: 'Challenge both', button: 'Challenge Prowlers and Wolf Riders', want: (a) => a.type === 'challenge' && a.targets.length === 2,
    todo: 'Click Challenge Prowlers and Wolf Riders, at the bottom right.',
    text: 'In a game of your own you could pick one band and leave the other. Both together take only one turn\'s action and bring the Fame of both.',
  },
  {
    title: 'A row for each', card: 'swiftness', spot: '.combatscreen .cerow', want: plays('swiftness', 'strong'),
    todo: 'Click the lower half of Swiftness.', pay: 'the white die',
    text: 'Every enemy has a row and a bar of its own. This time you hold a card that shoots: Swiftness gives Ranged Attack 3 for white mana. That beats the Prowlers, with Armor 3, before they can strike. The Wolf Riders have Armor 4, one too many.',
  },
  {
    title: 'Shoot first', button: 'Defeat Prowlers', want: (a, s) => a.type === 'attack' && a.targets.length === 1 && s.combat!.enemies[a.targets[0]].enemyId === 'prowlers',
    todo: 'Click Defeat Prowlers, in their row.',
    text: 'The Prowlers\' bar has passed its mark; the bar of the Wolf Riders stops one short. Beat the Prowlers now, and their attack of 4 never comes.',
  },
  {
    title: 'No shot left', button: 'End ranged phase', want: (a) => a.type === 'endPhase',
    todo: 'Click End ranged phase, under the bar.',
    text: 'One enemy down, and not a scratch. The points are spent, and no other card in your hand shoots, so go on to the Block phase.',
  },
  {
    title: 'A blow you take', blow: 'hero', spot: '.combatscreen .cerow[data-state="open"] .cegauge',
    text: 'The Wolf Riders strike, for 3. They are Swift, so a block against them must be twice as large: 6. That would use up nearly all you have, with nothing left to strike back, so let the blow through. Damage turns into Wounds by your Armor: one Wound for each 2 points here, your Armor being 2, and any part left over counts as a whole one. So 3 damage is two Wounds.',
  },
  {
    title: 'Who takes it?', blow: 'hero', want: (a) => a.type === 'endPhase', then: (a) => a.type === 'assignDamage' && a.to < 0,
    todo: 'Click Take 3 damage, in the Wolf Riders\' row.',
    text: 'The choice is under the bar: take the damage yourself, or give it to a Unit. Your Peasants, with Armor 3, would stop all of it, but be Wounded, and a Wounded Unit can do nothing until it is healed. Often that is the better choice. Here you want their Attack: without it, beating the Wolf Riders would take three of your cards instead of one. So take the blow yourself.',
  },
  {
    title: 'Wounds', spot: '.hand .card[data-cardid="wound"]',
    text: 'Two Wounds are now in your hand. A Wound is a dead card: it cannot be played, not even sideways, and it stays in your hand from turn to turn, so you draw fewer new cards. Take as many Wounds in one fight as your hand limit, 5 for now, and you are knocked out: every other card in your hand is discarded. Two are bearable. Next you strike back.',
  },
  {
    title: 'Strike the last one', card: 'rage', opened: 'Now choose what it does: click Attack 2.', want: (a, s) => plays('rage', 'basic')(a, s),
    todo: 'Click the upper half of Rage.',
    text: 'The Wolf Riders have Armor 4. You may take one die from the Source each turn, and yours went on the shot. So play the upper half of Rage, which is free: Attack 2. Its other effect, Block 2, is greyed, with the reason: you are past the Block phase.',
  },
  {
    title: 'Units fight too', tab: 'units', spot: '.tabcards.units .unitslot.usable', opened: 'Now choose what they do: click Attack 2.', want: (a) => a.type === 'useUnit' && a.ops.some((o) => o.op === 'attack'),
    todo: 'Click the Peasants, below.',
    text: 'Two more points are needed, and your Peasants can add Attack 2, since they did not take the blow. Units are used from the Units tab beside your hand, which is open now.',
  },
  {
    title: 'Strike', button: 'Defeat Wolf Riders', want: (a) => a.type === 'attack',
    todo: 'Click Defeat Wolf Riders, under the bar.',
    text: 'Attack 4 against Armor 4: just enough. (Had both bands still been standing, one Attack could have beaten them together, if it reached their Armor added up.)',
  },
  {
    title: 'The price of two', tab: 'hand', spot: '.fightpop [data-fightok]', confirm: true,
    todo: 'Click Confirm.',
    text: 'With several monsters, the summary lists each on its own. The Prowlers never got to strike; the Wolf Riders dealt the two Wounds in your hand.',
  },
  {
    title: 'Heal', card: 'tranquility', opened: 'Now choose what it does: click Heal 1.', want: (a, s) => plays('tranquility', 'basic')(a, s) && a.type === 'playCard' && a.ops.some((o) => o.op === 'heal'),
    todo: 'Click the upper half of Tranquility.',
    text: 'Healing removes Wounds. It cannot be used during a fight, but it can afterwards. Tranquility has Heal 1: one Wound leaves your hand for good. The other stays for now. Villages and monasteries sell Healing too, on a turn when you deal with the locals and do not fight.',
  },
  {
    title: 'One or several?', spot: '.player [data-watch="p0-fame"]',
    text: 'One action brought 5 Fame, at the price of two Wounds. Before you challenge several at once, count whom you can shoot, how much you can block, and how many Wounds you can bear. You have 8 Fame now, just what Level 3 takes. It is claimed as this turn ends, and brings Armor 3 and a second Command token, for one more Unit. One more lesson about fighting is left.',
    after: skipAhead,
  },
  {
    title: 'Some turns later', spot: `polygon.hex[data-hex="${DEN}"]`,
    text: 'Let us skip ahead, to a fight that takes more thought. Your Wounds are healed. Guardian Golems follow you now, in the Peasants\' place, and you have won another Advanced Action, Ice Bolt. You stand on a monster den, the space lit on the map. The monster in it stays face down until you fight it.',
  },
  {
    title: 'The den', button: 'Enter the den', want: (a) => a.type === 'enterSite',
    todo: 'Click Enter the den, at the bottom right.',
    text: 'Fighting the monster of a den is your action for the turn, and pays two crystals at the end of it, on top of the Fame.',
  },
  {
    title: 'Resistances', button: 'End ranged phase', spot: '.cerow .traitlist', want: (a) => a.type === 'endPhase',
    todo: 'Click End ranged phase, under the bar.',
    text: 'A Gargoyle, and its row says Resists Physical. Attacks an enemy resists count for half, added up and rounded down. Physical means any Attack with no element in its name, so Fire, Ice and Cold Fire Attacks count in full here. Other enemies resist Fire or Ice instead. Your Ice Bolt could shoot now, but its 3 alone falls short of Armor 4. So keep it.',
  },
  {
    title: 'A heavy blow', blow: 'guardian-golems', spot: '.combatscreen .cerow[data-state="open"] .cegauge',
    text: 'The Gargoyle strikes for 5. You could scrape a block together, but it would use up cards you need to strike back, so let it strike. The choice is under its bar again. Taken yourself, it would be two Wounds. The other button names your Unit at once, for Guardian Golems are made for this: they resist physical damage, and the Gargoyle\'s attack is physical.',
  },
  {
    title: 'A Unit that resists', blow: 'guardian-golems', want: (a) => a.type === 'endPhase', then: (a) => a.type === 'assignDamage' && a.to === 0,
    todo: 'Click Guardian Golems takes it.',
    text: 'For a Unit, resisting works in its own way. The Golems have Armor 3, and they stop twice: first 3 unharmed, then, Wounded, 3 more. The blow of 5 ends there, and none of it reaches you. The Peasants have the same Armor but resist nothing: they would stop only 3, and 2 would reach you. (A blow of 3 or less would not even Wound the Golems.)',
  },
  {
    title: 'Half an Attack', tab: 'hand', card: 'rage', want: plays('rage', 'strong'),
    todo: 'Click the lower half of Rage.', pay: 'the red die',
    text: 'Not one Wound reached your hand. The Golems took one, and cannot act until it is healed. Now strike back: the Gargoyle has Armor 4, and Rage\'s strong effect is Attack 4. Against most enemies that would do. Watch the Attack bar as you play it.',
  },
  {
    title: 'Another element', card: 'ice-bolt', want: plays('ice-bolt', 'strong'),
    todo: 'Click the lower half of Ice Bolt.', pay: 'the blue crystal',
    text: 'Rage is physical, so its 4 counts as 2: the bar stops half way and says why. Ice Bolt is an Ice Attack of 3, which the Gargoyle does not resist, so all of it counts. It is a Ranged Attack, and those may be used now too.',
  },
  {
    title: 'Enough', button: 'Defeat Gargoyle', want: (a) => a.type === 'attack',
    todo: 'Click Defeat Gargoyle, under the bar.',
    text: '2 from Rage and 3 from Ice Bolt make 5, against Armor 4.',
  },
  {
    title: 'What it cost', spot: '.fightpop [data-fightok]', confirm: true,
    todo: 'Click Confirm.',
    text: 'The summary shows the Fame, the den\'s crystals, and the one Wound, on your Golems. (The crystals are rolled for as the turn ends; this lesson stops short of that.) Remember two things for a fight: look at what an enemy resists before you choose your Attack, and give a blow to a Unit that resists it. The Units tab and the offers show what each Unit resists.',
  },
  {
    title: 'The score', spot: '.topbar .scorebtn',
    text: 'When the game ends, points are added to your Fame for what you have built: Spells and Advanced Actions, Artifacts and crystals, your Units, and the places that carry your Shield. Every Wound still in your deck costs 2. The Score button in the top bar shows where every hero stands at any moment and what each number counts. Open it whenever you wonder what to do next.',
  },
  {
    title: 'The clock', spot: '.topbar .round',
    text: 'A game is a set number of Rounds, by turns Day and Night; the top bar counts them. A Round ends soon after a hero runs out of cards to draw and announces it: everyone else then gets one more turn. Time is short, and a turn has room for one fight or one deal with locals. A turn spent only walking scores nothing, so plan each walk to end in a fight you can win.',
  },
  {
    title: 'Where Fame is', wholeMap: true, spot: `.mapwrap [data-enemy="orc-summoners"], polygon.hex[data-hex="${KEEP}"]`,
    text: 'Every enemy is worth Fame, and stronger ones are worth more. Marauders such as the Orc Summoners, lit on the map, roam in the open. The keep, lit too, is defended: take it and it carries your Shield, gives you a larger hand whenever you end a turn beside it, and scores 2 at the end. Mage towers give a Spell; dungeons, tombs and monster dens hold Artifacts, Spells and crystals. Point at any place to see what holds it and what it gives.',
  },
  {
    title: 'Mana every turn', wholeMap: true, spot: `.res .dice, polygon.hex[data-hex="${MINE}"]`,
    text: 'One die from the Source is yours every turn, for nothing. The strong half of a card is often twice the basic half, so a turn without mana is a turn at half strength. Crystals keep mana for the turn that needs two: end a turn on a mine, like the one lit on the map, and you gain one. By day gold mana stands in for any colour.',
  },
  {
    title: 'Units and Wounds', wholeMap: true, spot: `.handtabs [data-handtab="units"], polygon.hex[data-hex="${GLADE}"], polygon.hex[data-hex="${MONASTERY}"]`,
    text: 'Units win fights without costing you a card: each acts once a Round and is ready again when the next Round begins, and a Unit can take a blow meant for you. Recruit early. Every Wound you keep takes up room in your hand, and takes 2 off your score if it is still in your deck at the end. Block the whole attack, or kill at range before the enemy strikes. Villages and monasteries sell Healing, and a magical glade removes a Wound when you end your turn there.',
  },
  {
    title: 'The wider game',
    text: 'Each Round begins with choosing a Tactic, which sets the order of play and gives a small gift. To explore, walk to the edge of the map and pay 2 Move to turn over a new tile: the dashed outlines show where tiles can go. Further out the enemies are stronger and the places richer, and furthest of all are the cities, worth more than anything else to the hero who leads their conquest.',
  },
  {
    title: 'Handy things', spot: '[data-replay], .encbtn',
    text: 'Replay, beside a hero, plays that hero\'s last turn again, which helps after a rival has moved. Undo takes back your last step, here and in any game, until something is revealed or rolled. The Encyclopedia has every monster, card and place. A space in red marked FIGHT starts a fight if you walk there. The arrow beside a hero folds it to one line, the Text menu makes everything larger, and the turning arrows over the map turn it. That is all: press Finish, then start a game of your own, and keep an eye on the Score.',
  },
];
