/**
 * Axial hex coordinates for pointy-top hexes, r growing downwards. DIRS runs E, NE, NW, W, SW, SE.
 * Tiles are 7-hex flowers laid on a lattice of "slots".
 */
export const DIRS: readonly [number, number][] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

export const key = (q: number, r: number): string => `${q},${r}`;

export function neighbors(q: number, r: number): [number, number][] {
  return DIRS.map(([dq, dr]) => [q + dq, r + dr]);
}

/** Steps between two spaces. */
export function distance(q1: number, r1: number, q2: number, r2: number): number {
  const dq = q1 - q2;
  const dr = r1 - r2;
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
}

export function adjacent(q1: number, r1: number, q2: number, r2: number): boolean {
  return DIRS.some(([dq, dr]) => q1 + dq === q2 && r1 + dr === r2);
}

/**
 * Centre hex of tile slot (i, j). Basis vectors (1,-3) and (3,-2) tile the plane with flowers and
 * point up and up-right, the directions in which the start tile has land. This matches the corner
 * symbols printed on the tiles, which sit where three tiles meet.
 */
export function slotCenter(i: number, j: number): [number, number] {
  return [i + 3 * j, -3 * i - 2 * j];
}

/** The 7 hexes of a slot: centre first, then DIRS order. */
export function slotHexes(i: number, j: number): [number, number][] {
  const [cq, cr] = slotCenter(i, j);
  return [[cq, cr], ...neighbors(cq, cr)];
}

/** Wedge map: a 60-degree fan opening from the start tile at slot (0,0). */
export function slotInWedge(i: number, j: number): boolean {
  return i >= 0 && j >= 0;
}

/** On the wedge's coastline: a place along either edge of the fan, where a Core tile may not go. */
export function slotOnCoast(i: number, j: number): boolean {
  return slotInWedge(i, j) && (i === 0 || j === 0);
}

/** The six tile places around a tile place. */
export const TILE_SIDES: readonly [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, -1], [-1, 1]];
