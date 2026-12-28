import { CARDS, applyAction, createGame, legalActions, type Action, type GameState } from '../engine';

/**
 * The guided playthrough. It is the real game on a small prepared position, taken one step at a time:
 * each step either explains something (read it and press Next) or asks for one particular action, and
 * while it does, that action is the only one the screen offers. Three fights come one after another, each with one new
 * thing to learn (Sam, 2026-12-28: the first fight was against two monsters at once, which is too much for a first).
 * The first is against one monster and walks through every phase. The second is against two at once: one is blocked, the
 * other's blow is taken, with the Wounds it leaves and a card that heals one (Sam, 2026-12-26). The third is about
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
  /** Arrange the game after the step, to keep the lesson on its rails. After a step that is read, there is no Back. */
  after?: (s: GameState) => void;
}

const HERO = 'Goldyx';
const VILLAGE = '1,0';
const ORCS = '2,-1';
/** Where the Diggers come up for the second fight: on the map any sooner, they would be in the way of the first. */
const DIGGERS = '1,-1';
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

/** The prepared opening: one hero on the portal, a village next door, and orcs beyond it. */
export function tutorialGame(): GameState {
  let s = createGame({ seed: 5, players: [{ name: HERO, hero: HERO, controller: 'human' }] });
  // The lesson starts in the first turn; Tactics are explained at the end.
  s = structuredClone(applyAction(s, legalActions(s).find((a) => a.type === 'chooseTactic' && a.tactic === 1)!).state);
  const p = s.players[0];
  p.hand = ['march', 'promise', 'stamina', 'tranquility', 'swiftness'];
  p.crystals.blue = 1;
  // One Fame from an earlier deed: the fight of this lesson then brings the second Level within reach.
  p.fame = 1;
  s.source = (['white', 'red', 'green'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
  s.offers.units = ['peasants', 'foresters', 'utem-guardsmen'];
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

/** The second fight, on the turn after the first: two bands beside the village, and in hand what the lesson needs. */
function twoBands(s: GameState): void {
  const p = s.players[0];
  // The Advanced Action just won stays in hand, where the lesson says it is.
  deal(s, ['determination', 'rage', 'swiftness', 'tranquility', ...p.hand.filter((id) => CARDS[id].type === 'advanced')]);
  // One way to pay for each of the two cards: the blue crystal for Determination, the red die for Rage.
  p.crystals = { red: 0, blue: 1, green: 0, white: 0 };
  s.source = (['green', 'red', 'white'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
  Object.assign(s.hexes[ORCS], { rampaging: 'orc', enemy: 'prowlers' });
  Object.assign(s.hexes[DIGGERS], { rampaging: 'orc', enemy: 'diggers' });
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
    text: 'You are a Mage Knight, sent to explore this land and bend it to your will. In a full game you race rival heroes over several Rounds, and the highest score at the end wins. This lesson is a few short turns with three small fights, then what wins the game. Nothing can go wrong: while a step asks for something, that is the only thing the game will let you do.',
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
    todo: 'Click the glowing space with the village.',
    text: 'Spaces you can reach glow, with what they cost shown at the top. Plains cost 2 Move, just what you have.',
  },
  {
    title: 'A village', spot: '.offers .unitoffer',
    text: 'You are in a village. Locals deal with you for Influence. Here you can recruit Units, followers who fight beside you, and buy Healing. The Units for hire are listed in the side panel; point at one to read it.',
  },
  {
    title: 'Mana', card: 'promise', spot: '.res .dice', want: plays('promise', 'strong'),
    todo: 'Click the lower half of Promise.', pay: 'the white die',
    text: 'Peasants cost 4 Influence. Promise gives 2, or 4 with its strong effect, which needs white mana. The Source, the dice just above your hand, has a white die, and you may take one die each turn. The lower half of Promise asks how to pay for its strong effect, and the white die does.',
  },
  {
    title: 'Recruit', button: 'Recruit Peasants', want: (a, s) => a.type === 'recruit' && s.offers.units[a.index] === 'peasants',
    todo: 'Click Recruit Peasants, at the bottom right.',
    text: 'You have 4 Influence, and that is what the Peasants cost.',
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
    text: 'Before you draw, you may discard any cards left in your hand that you do not want, as many as you like: each one discarded is a fresh card drawn in its place. Tranquility heals Wounds, and you have none, so it can go.',
  },
  {
    title: 'Draw', button: 'End turn', want: (a) => a.type === 'finishTurn',
    todo: 'Click End turn, at the bottom right.',
    text: 'Wounds can never be discarded this way: they stay in your hand until healed. Keep the rest of your cards: ending the turn draws you back up to 5.',
    after: (s) => {
      s.players[0].hand = ['determination', 'rage', 'swiftness', 'stamina', 'tranquility'];
      // Red mana for Rage's strong effect, which the fight needs: the other two dice show what cannot stand in for it.
      s.source = (['green', 'red', 'white'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
    },
  },
  {
    title: 'Marauders', spot: '.mapwrap [data-enemy="prowlers"]',
    text: 'A new turn, and time for a first fight. A band of orcs, the Prowlers, roams beside the village. The token shows its attack on the left, 4, and its Armor on the right, 3. Rampaging enemies bar their space, and you can challenge them from the space next door. Beating them earns Fame and the thanks of the locals.',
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
    todo: 'Click End ranged phase.',
    text: 'First you may shoot. An enemy beaten now, with Ranged or Siege Attacks, never gets to strike. Swiftness could give Ranged Attack 3 for white mana, and that would do; but this time we hold our cards, to see the rest of a fight.',
  },
  {
    title: 'The enemy strikes', card: 'determination', want: plays('determination', 'strong'),
    todo: 'Click the lower half of Determination.', pay: 'the blue crystal',
    text: 'Now the Prowlers strike, for 4. Block it or be hurt. A block must cover the whole attack at once; a partial block does nothing. Determination\'s strong effect is Block 5 and costs blue mana. You hold a blue crystal: stored mana that stays with you between turns.',
  },
  {
    title: 'Defend', button: 'Defend', want: (a) => a.type === 'block',
    todo: 'Click Defend, under the bar.',
    text: 'You have Block 5 against an attack of 4: the bar has passed its mark and glows. The one point left over is lost. An attack that is blocked does nothing to you, so there will be no damage to deal with, and the fight goes straight on to your own Attack.',
    // As in any game, the phase ends by itself once no attack is left to settle.
    after: (s) => { Object.assign(s, structuredClone(applyAction(s, { type: 'endPhase' }).state)); },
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
    text: 'In a game of your own, what you choose at the end of a turn can be taken back until the turn is ended, and you may discard cards before drawing, as before. Ending the turn keeps your new Skill and card.',
    after: twoBands,
  },
  {
    title: 'A stronger deck', spot: '.pilebtn[data-pile="deck"], .handtabs [data-handtab="skills"]',
    text: 'Your new card went on top of your deck, so it is in your hand already. Your new Skill is behind the Skills button above your hand, marked New until you open it, and used from there. Your deck is everything you can do, and every card won makes each later Round stronger. The Deck button beside your hand shows all of it. That is the game in small: fight, gain Fame, grow, and come back for a bigger fight.',
  },
  {
    title: 'Two at once', spot: '.mapwrap [data-enemy="prowlers"], .mapwrap [data-enemy="diggers"]',
    text: 'And here is a bigger fight. Two bands have come up beside the village: more Prowlers, and Diggers with an attack of 3 and Armor 3. You know how to beat one enemy. With several, each of them strikes, and you decide which to block and whose blow to take. (The lesson has dealt you the cards and the blue crystal you need.)',
  },
  {
    title: 'Challenge both', button: 'Challenge Diggers', want: (a) => a.type === 'challenge' && a.targets.length === 2,
    todo: 'Click Challenge Diggers and Prowlers, at the bottom right.',
    text: 'In a game of your own you could pick one band and leave the other. Both together take only one turn\'s action and bring twice the Fame.',
  },
  {
    title: 'A row for each', button: 'End ranged phase', spot: '.combatscreen .phases', want: (a) => a.type === 'endPhase',
    todo: 'Click End ranged phase.',
    text: 'The phases are the same as before. Now every enemy has a row and a bar of its own. Again we do not shoot: the Diggers are Fortified, out of reach of Ranged Attacks, and this lesson is about blocks and Wounds.',
  },
  {
    title: 'Block', card: 'determination', want: plays('determination', 'strong'),
    todo: 'Click the lower half of Determination.', pay: 'the blue crystal',
    text: 'Both bands strike, and each attack needs a block of its own. You have one good Block card, so stop the harder blow: the 4 of the Prowlers. Determination gives Block 5 for blue mana, as it did before.',
  },
  {
    title: 'Block the Prowlers', button: 'Defend', want: (a, s) => a.type === 'block' && s.combat!.enemies[a.target].enemyId === 'prowlers',
    todo: 'Click Defend, in the Prowlers\' row.',
    text: 'Block 5 would stop either of them, but only one. The point left over against the Prowlers does not help against the Diggers.',
  },
  {
    title: 'A blow you take', button: 'Take 3 damage', want: (a) => a.type === 'endPhase',
    todo: 'Click Take 3 damage, in the Diggers\' row.',
    text: 'The Diggers still strike, for 3. Rage and the Peasants could stop them, but you need both for your own Attack, so let this one through. Damage turns into Wounds by your Armor: one Wound for each 2 points here, your Armor being 2, and any part left over counts as a whole one. So 3 damage is two Wounds if you take it all, and next you say who does.',
  },
  {
    title: 'Who takes it?', button: 'Hero takes the damage', want: (a) => a.type === 'assignDamage' && a.to < 0,
    todo: 'Click Hero takes the damage.',
    text: 'You decide who takes the blow. Your Peasants could stand in for you, but a wounded Unit cannot fight until it is healed, and you need their Attack in a moment. So take it yourself.',
  },
  {
    title: 'Wounds', spot: '.hand .card[data-cardid="wound"]',
    text: 'Two Wounds are now in your hand. A Wound is a dead card: it cannot be played, not even sideways, and it stays in your hand from turn to turn, so you draw fewer new cards. Take as many Wounds in one fight as your hand limit, 5 for now, and you are knocked out: every other card in your hand is discarded. Two are bearable. Next you strike back.',
  },
  {
    title: 'Attack', card: 'rage', want: plays('rage', 'strong'),
    todo: 'Click the lower half of Rage.', pay: 'the red die',
    text: 'To beat both bands with one blow, your Attack must reach their Armor added up: 3 and 3, so 6. Start with Rage: Attack 4 for the red die.',
  },
  {
    title: 'Units fight too', tab: 'units', spot: '.tabcards.units .unitslot.usable', want: (a) => a.type === 'useUnit' && a.ops.some((o) => o.op === 'attack'),
    todo: 'Click the Peasants, below.',
    text: 'Attack 4 is enough for either band alone, and each bar says so. For both together two more points are needed. Your Peasants can add Attack 2, since they did not take the blow. Units are used from the Units tab beside your hand, which is open now.',
  },
  {
    title: 'Strike', button: 'Defeat Diggers and Prowlers', want: (a) => a.type === 'attack' && a.targets.length === 2,
    todo: 'Click Defeat Diggers and Prowlers, above the enemies.',
    text: 'Attack 6 against Armor 6: enough for both. A blow against several enemies at once has its button above their rows.',
  },
  {
    title: 'The price of two', tab: 'hand', spot: '.fightpop [data-fightok]', confirm: true,
    todo: 'Click Confirm.',
    text: 'With several monsters, the summary lists each on its own. You blocked the Prowlers; the Diggers dealt the two Wounds in your hand.',
  },
  {
    title: 'Heal', card: 'tranquility', want: (a, s) => plays('tranquility', 'basic')(a, s) && a.type === 'playCard' && a.ops.some((o) => o.op === 'heal'),
    todo: 'Click the upper half of Tranquility.',
    text: 'Healing removes Wounds. It cannot be used during a fight, but it can afterwards. Tranquility has Heal 1: one Wound leaves your hand for good. The other stays for now. Villages and monasteries sell Healing too, on a turn when you deal with the locals and do not fight.',
  },
  {
    title: 'One or several?', spot: '.player [data-watch="p0-fame"]',
    text: 'One action brought 4 Fame, at the price of two Wounds. Two separate fights would have taken two turns. That trade is yours to judge each time: count how much you can block, and how many Wounds you can bear, before you challenge several at once. One more lesson about fighting is left.',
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
    todo: 'Click End ranged phase.',
    text: 'A Gargoyle, and its row says Resists Physical. Attacks an enemy resists count for half, added up and rounded down. Physical means any Attack with no element in its name, so Fire, Ice and Cold Fire Attacks count in full here. Other enemies resist Fire or Ice instead. Your Ice Bolt could shoot now, but its 3 alone falls short of Armor 4. So keep it.',
  },
  {
    title: 'A heavy blow', button: 'Take 5 damage', want: (a) => a.type === 'endPhase',
    todo: 'Click Take 5 damage, under the bar.',
    text: 'The Gargoyle strikes for 5. To block that would take most of your hand, so let it strike. The button under its bar counts the Wounds if you took it all yourself: three. But a Unit of yours is made for this. Next you give the damage to it.',
  },
  {
    title: 'A Unit that resists', tab: 'units', button: 'Guardian Golems', want: (a) => a.type === 'assignDamage' && a.to === 0,
    todo: 'Click Guardian Golems take the damage.',
    text: 'For a Unit, resisting works in its own way. The Guardian Golems have Armor 3 and resist physical damage, so they stop twice: first 3 unharmed, then, Wounded, 3 more. The blow of 5 ends there, and none of it reaches you. The Peasants have the same Armor but resist nothing: they would stop only 3, and 2 would reach you. (A blow of 3 or less would not even Wound the Golems.)',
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
    text: 'The summary shows the Fame, the den\'s crystals, and the one Wound, on your Golems. (Crystals are rolled for, and a new Level is claimed, as a turn ends; this lesson stops short of that.) Remember two things for a fight: look at what an enemy resists before you choose your Attack, and give a blow to a Unit that resists it. The Units tab and the offers show what each Unit resists.',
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
    text: 'Replay, beside a hero, plays that hero\'s last turn again, which helps after a rival has moved. In a game of your own, Undo takes back your last step, until something is revealed or rolled. The Encyclopedia has every monster, card and place. A space in red marked FIGHT starts a fight if you walk there. The arrow beside a hero folds it to one line, the Text menu makes everything larger, and the turning arrows over the map turn it. That is all: press Finish, then start a game of your own, and keep an eye on the Score.',
  },
];
