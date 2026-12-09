/**
 * Click picking on the GPU-displaced terrain. The mesh is flat on the CPU,
 * so picks march the camera ray against the same heightmap the shader reads
 * (without the cosmetic crag noise), then snap to the nearest file.
 */

export type Vec3 = readonly [number, number, number];

/**
 * Bilinear sample of a row-major res × res grid whose samples sit at
 * (col / (res − 1), row / (res − 1)). Outside [0, 1]² → `outside`.
 */
export function sampleGrid(
  grid: ArrayLike<number>,
  res: number,
  x: number,
  z: number,
  outside = 0,
) {
  if (x < 0 || x > 1 || z < 0 || z > 1) return outside;
  const fx = x * (res - 1);
  const fz = z * (res - 1);
  const c0 = Math.min(res - 2, Math.floor(fx));
  const r0 = Math.min(res - 2, Math.floor(fz));
  const tx = fx - c0;
  const tz = fz - r0;
  const i = r0 * res + c0;
  const top = grid[i] * (1 - tx) + grid[i + 1] * tx;
  const bottom = grid[i + res] * (1 - tx) + grid[i + res + 1] * tx;
  return top * (1 - tz) + bottom * tz;
}

/**
 * First point where the ray `origin + t·dir` (dir normalized) drops to or
 * below `surfaceY(x, z)`: fixed steps, then bisection. Null if it never does
 * within `maxDist`.
 */
export function marchHeightfield(
  origin: Vec3,
  dir: Vec3,
  surfaceY: (x: number, z: number) => number,
  { maxDist = 600, step = 0.25, refine = 14 } = {},
): [number, number, number] | null {
  const at = (t: number): [number, number, number] => [
    origin[0] + dir[0] * t,
    origin[1] + dir[1] * t,
    origin[2] + dir[2] * t,
  ];
  const gap = (t: number) => {
    const p = at(t);
    return p[1] - surfaceY(p[0], p[2]);
  };

  let prevT = 0;
  if (gap(0) <= 0) return at(0);
  for (let t = step; t <= maxDist; t += step) {
    if (gap(t) <= 0) {
      let lo = prevT;
      let hi = t;
      for (let k = 0; k < refine; k++) {
        const mid = (lo + hi) / 2;
        if (gap(mid) <= 0) hi = mid;
        else lo = mid;
      }
      return at(hi);
    }
    prevT = t;
  }
  return null;
}

/**
 * Index of the existing file (height > 0) nearest to (x, z) on the map,
 * or −1 if none lies within `maxDist`.
 */
export function nearestFile(
  files: readonly { x: number; z: number }[],
  heights: ArrayLike<number>,
  x: number,
  z: number,
  maxDist: number,
) {
  let best = -1;
  let bestD2 = maxDist * maxDist;
  for (let i = 0; i < files.length; i++) {
    if (!(heights[i] > 0)) continue;
    const dx = files[i].x - x;
    const dz = files[i].z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 <= bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return best;
}

/**
 * Index of the existing file that contributes most to the terrain at (x, z):
 * the largest height × Gaussian falloff (σ = the splat σ), within `maxDist`.
 * In dense repos the nearest file is often a low neighbour on the flank of a
 * peak; this picks the file that raised the ground that was clicked. −1 if
 * none qualifies.
 */
export function dominantFile(
  files: readonly { x: number; z: number }[],
  heights: ArrayLike<number>,
  x: number,
  z: number,
  sigma: number,
  maxDist: number,
) {
  let best = -1;
  let bestScore = 0;
  const max2 = maxDist * maxDist;
  const inv = 1 / (2 * sigma * sigma);
  for (let i = 0; i < files.length; i++) {
    const h = heights[i];
    if (!(h > 0)) continue;
    const dx = files[i].x - x;
    const dz = files[i].z - z;
    const d2 = dx * dx + dz * dz;
    if (d2 > max2) continue;
    const score = h * Math.exp(-d2 * inv);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return best;
}
