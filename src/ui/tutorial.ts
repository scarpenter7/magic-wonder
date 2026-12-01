import { applyAction, createGame, legalActions, type Action, type GameState } from '../engine';

/**
 * The guided playthrough. It is the real game on a small prepared position, taken one step at a time:
 * each step either explains something (read it and press Next) or asks for one particular action, and
 * while it does, that action is the only one the screen offers. Two short turns teach moving, mana,
 * dealing with locals, recruiting a Unit, and a whole combat.
 */
export interface TutorialStep {
  title: string;
  text: string;
  /** What to light up: a CSS selector. */
  spot?: string;
  /** A button to light up, found by the words on it. */
  button?: string;
  /** The card in hand this step is about. */
  card?: string;
  /** The one action this step asks for. A step without it is read and passed with Next. */
  want?: (a: Action, s: GameState) => boolean;
  /** Arrange the game after the step, to keep the lesson on its rails. */
  after?: (s: GameState) => void;
}

const HERO = 'Goldyx';
const VILLAGE = '1,0';
const ORCS = '2,-1';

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
  s.source = (['white', 'red', 'green'] as const).map((color) => ({ color, takenBy: null, noReroll: false }));
  s.offers.units = ['peasants', 'foresters', 'utem-guardsmen'];
  Object.assign(s.hexes[VILLAGE], { terrain: 'plains', site: 'village' });
  s.hexes[ORCS] = { q: 2, r: -1, tileId: s.hexes[ORCS].tileId, terrain: 'plains', rampaging: 'orc', enemy: 'prowlers' };
  return s;
}

export const TUTORIAL: TutorialStep[] = [
  {
    title: 'Welcome',
    text: 'You are a Mage Knight, sent to explore this land and bend it to your will. In a full game you race rival heroes for Fame over several Rounds. This lesson is two short turns. Nothing can go wrong: while a step asks for something, that is the only thing the game will let you do.',
  },
  {
    title: 'The map', spot: '.mapwrap',
    text: 'This is the land, made of spaces. Your hero stands on the magic portal, on the pulsing white ring. Point at any space, token or figure to see what it is; that works for everything on the screen. Zoom with the wheel or the buttons, and drag to move the map.',
  },
  {
    title: 'Your hand', spot: '.tray',
    text: 'These five cards are your turn. Every card has two effects. The upper one is free. The lower, stronger one costs one mana of the card\'s colour. Point at a card to see it large, with its terms explained beside it.',
  },
  {
    title: 'Move', card: 'march', want: plays('march', 'basic'),
    text: 'To go anywhere you need Move points. Click the upper half of March: that plays its basic effect, Move 2.',
  },
  {
    title: 'Walk', spot: `polygon.hex[data-move="${VILLAGE}"]`, want: (a) => a.type === 'move' && `${a.q},${a.r}` === VILLAGE,
    text: 'Spaces you can reach glow, with what they cost shown at the top. Plains cost 2 Move. Click the glowing space with the village.',
  },
  {
    title: 'A village', spot: '.offers .minis',
    text: 'You are in a village. Locals deal with you for Influence. Here you can recruit Units, followers who fight beside you, and buy Healing. The Units for hire are listed in the side panel; point at one to read it.',
  },
  {
    title: 'Mana', card: 'promise', spot: '.topbar .dice', want: plays('promise', 'strong'),
    text: 'Peasants cost 4 Influence. Promise gives 2, or 4 with its strong effect, which needs white mana. The Source, the dice in the top bar, has a white die, and you may take one die each turn. Click the lower half of Promise: that plays its strong effect, and takes the white die to pay for it.',
  },
  {
    title: 'Recruit', button: 'Recruit Peasants', want: (a, s) => a.type === 'recruit' && s.offers.units[a.index] === 'peasants',
    text: 'You have 4 Influence. Recruit the Peasants.',
  },
  {
    title: 'Your Unit', spot: '.player .ucard',
    text: 'The Peasants now follow you. A Unit can use one of its abilities each Round, and can take a blow meant for you. You may keep one Unit for each Command token: one for now, more as you grow. Recruiting was this turn\'s action. Each turn allows one: a fight, or dealing with locals.',
  },
  {
    title: 'End the turn', button: 'End turn', want: (a) => a.type === 'endTurn',
    text: 'When a turn ends, the cards you played are discarded and you draw back up to your hand limit of 5. Move and Influence you did not spend are lost. End your turn.',
    after: (s) => { s.players[0].hand = ['determination', 'rage', 'swiftness', 'stamina', 'tranquility']; },
  },
  {
    title: 'Marauders', spot: '.mapwrap [data-enemy="prowlers"]',
    text: 'A band of orc Prowlers roams beside the village. Its token shows its attack on the left, 4, and its Armor on the right, 3. Rampaging enemies bar their space, and you can challenge them from the space next door. Beating them earns Fame and the thanks of the locals.',
  },
  {
    title: 'Challenge', button: 'Challenge Prowlers', want: (a) => a.type === 'challenge',
    text: 'New turn, new hand. Challenge the Prowlers.',
  },
  {
    title: 'Combat', spot: '.combat',
    text: 'A fight has four phases, listed at the top of the Combat box. First you may shoot with Ranged or Siege Attacks. Then the enemy strikes, and you Block it or take the damage as Wounds. Last, you strike back with Attack.',
  },
  {
    title: 'Ranged phase', button: 'End ranged phase', want: (a) => a.type === 'endPhase',
    text: 'A Ranged Attack of 3 would finish the Prowlers before they could strike. This time we hold our cards to see the rest of a fight. End the ranged phase.',
  },
  {
    title: 'Block', card: 'determination', want: plays('determination', 'strong'),
    text: 'The Prowlers attack for 4. A block must cover the whole attack at once; a partial block does nothing. Determination\'s strong effect is Block 5 and costs blue mana. You hold a blue crystal: stored mana that stays with you between turns. Click the lower half of Determination for its strong effect; the crystal pays for it.',
  },
  {
    title: 'Block', button: 'Block Prowlers', want: (a) => a.type === 'block',
    text: 'You have Block 5 against an attack of 4. Block the Prowlers.',
  },
  {
    title: 'No Wounds', button: 'End block phase', want: (a) => a.type === 'endPhase',
    text: 'Blocked. Had you not, an attack of 4 against your Armor of 2 would have put two Wounds in your hand: dead cards that take up room until they are healed. End the block phase.',
  },
  {
    title: 'Attack', card: 'rage', want: plays('rage', 'basic'),
    text: 'Now you strike. Your Attack must reach the enemy\'s Armor, which is 3. Click the upper half of Rage: in this phase its basic effect is Attack 2.',
  },
  {
    title: 'Units fight too', button: 'Peasants: Attack 2', want: (a) => a.type === 'useUnit' && a.ops.some((o) => o.op === 'attack'),
    text: 'One more point is needed. Your Peasants can add Attack 2. (Any card can also be played sideways, ignoring its text, for 1 point.) Click "Peasants: Attack 2".',
  },
  {
    title: 'Strike', button: 'Attack Prowlers', want: (a) => a.type === 'attack',
    text: 'Attack 4 against Armor 3. Attack the Prowlers.',
  },
  {
    title: 'Victory', button: 'End combat', want: (a) => a.type === 'endPhase',
    text: 'The Prowlers are beaten. End the combat to take what you have won.',
  },
  {
    title: 'Fame and Reputation', spot: '.player .phead',
    text: 'You gained Fame, shown by the star beside your portrait. Fame is your score, and enough of it raises your Level, which brings Skills, stronger cards, more Armor and more Units. Beating marauders also raises your Reputation, and a good Reputation adds to your Influence whenever you deal with locals.',
  },
  {
    title: 'The wider game',
    text: 'A game lasts several Rounds, by turns Day and Night. Each Round begins with choosing a Tactic, which sets the order of play, and ends when somebody\'s deck runs out. To explore, walk to the edge of the map and pay 2 Move to turn over a new tile. Out there are keeps and mage towers to conquer, dungeons and monster dens to raid, and cities. The hero with the most Fame at the end wins.',
  },
  {
    title: 'Handy things', spot: '[data-replay], select.visuals, #undo',
    text: 'Replay, beside a hero, plays that hero\'s last turn again, which helps after a rival has moved. Undo takes back your last step, until something is revealed or rolled. The Visuals menu changes how the game looks. That is all: press Finish, then start a game of your own.',
  },
];
