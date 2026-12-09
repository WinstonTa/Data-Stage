/**
 * Map ↔ world conventions shared by the terrain shader, the water table and
 * (later) picking. The [0, 1]² map spans a TERRAIN_SIZE square centred on the
 * origin: map x → world +X, map z → world +Z, height → world +Y.
 */

/** World units across the terrain (the spec's 100 × 100 plane). */
export const TERRAIN_SIZE = 100;
/** World height of a normalized height of 1 at 1× exaggeration. */
export const MAX_HEIGHT = 22;
/**
 * Normalized height that sits at world y = 0. Empty sea floor (height 0) is
 * pushed slightly below zero so the water has some depth everywhere.
 */
export const SEA_FLOOR = 0.03;

export function heightToY(h: number, exaggeration: number) {
  return (h - SEA_FLOOR) * MAX_HEIGHT * exaggeration;
}

export function yToHeight(y: number, exaggeration: number) {
  return y / (MAX_HEIGHT * exaggeration) + SEA_FLOOR;
}

export function mapToWorld(x: number, z: number): [number, number] {
  return [(x - 0.5) * TERRAIN_SIZE, (z - 0.5) * TERRAIN_SIZE];
}

export function worldToMap(X: number, Z: number): [number, number] {
  return [X / TERRAIN_SIZE + 0.5, Z / TERRAIN_SIZE + 0.5];
}
