import { ENEMY, Rng, type GameState } from '../engine';
import { clone } from '../engine/state';

/**
 * Reshuffle everything hidden from `pid`, so planning cannot use information the hero does not have. The order
 * hidden things really lie in is forgotten first (each pile is sorted, then shuffled from `seed`): the game that
 * comes out depends only on what the hero can see.
 */
export function determinize(state: GameState, pid: number, seed: number): GameState {
  const s = clone(state);
  s.rngState = seed | 0;
  const rng = new Rng(s);
  const deal = <T>(items: T[], name: (x: T) => string = String): T[] =>
    rng.shuffle(items.sort((a, b) => (name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : 0)));
  deal(s.players[pid].deck);
  deal(s.players[pid].skillDeck);
  for (const deck of Object.values(s.decks)) deal(deck);
  for (const kind of ['core', 'countryside'] as const) {
    const slots = s.tileStack.map((t, i) => (t.kind === kind ? i : -1)).filter((i) => i >= 0);
    const tiles = deal(slots.map((i) => s.tileStack[i]), (t) => t.id);
    slots.forEach((slot, k) => (s.tileStack[slot] = tiles[k]));
  }
  // (The tiles left in the box are drawn at random; which is which in the box is not known either.)
  deal(s.spareTiles.countryside, (t) => t.id);
  deal(s.spareTiles.core, (t) => t.id);
  // A face-down token could be anything still unseen in its pile: all of them go back, the pile is shuffled, and
  // each place draws another.
  const hexes = Object.values(s.hexes);
  for (const hex of hexes) {
    for (const g of hex.garrison ?? []) if (!g.revealed) s.enemyPiles[ENEMY[g.enemyId].group].draw.push(g.enemyId);
    if (hex.ruin && !hex.ruin.revealed) s.ruinPile.push(hex.ruin.token);
  }
  for (const pile of Object.values(s.enemyPiles)) deal(pile.draw);
  deal(s.ruinPile);
  for (const hex of hexes) {
    for (const g of hex.garrison ?? []) if (!g.revealed) g.enemyId = s.enemyPiles[ENEMY[g.enemyId].group].draw.pop()!;
    if (hex.ruin && !hex.ruin.revealed) hex.ruin.token = s.ruinPile.pop()!;
  }
  return s;
}
