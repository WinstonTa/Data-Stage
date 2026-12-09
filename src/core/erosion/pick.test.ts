import { describe, expect, it } from "vitest";
import {
  dominantFile,
  marchHeightfield,
  nearestFile,
  sampleGrid,
} from "./pick";

describe("sampleGrid", () => {
  // 3×3 grid: value = col + 10·row.
  const grid = [0, 1, 2, 10, 11, 12, 20, 21, 22];

  it("hits samples exactly and interpolates between them", () => {
    expect(sampleGrid(grid, 3, 0, 0)).toBe(0);
    expect(sampleGrid(grid, 3, 1, 1)).toBe(22);
    expect(sampleGrid(grid, 3, 0.5, 0.5)).toBe(11);
    expect(sampleGrid(grid, 3, 0.25, 0.75)).toBeCloseTo(0.5 + 15);
  });

  it("returns the fallback outside the map", () => {
    expect(sampleGrid(grid, 3, -0.1, 0.5, -1)).toBe(-1);
    expect(sampleGrid(grid, 3, 0.5, 1.2)).toBe(0);
  });
});

describe("marchHeightfield", () => {
  const down = Math.SQRT1_2;

  it("lands on a flat floor where geometry says", () => {
    const hit = marchHeightfield([0, 10, 0], [down, -down, 0], () => 2);
    expect(hit).not.toBeNull();
    expect(hit![0]).toBeCloseTo(8, 3);
    expect(hit![1]).toBeCloseTo(2, 3);
  });

  it("stops at the first peak in the way, not the floor behind it", () => {
    const peak = (x: number) => (Math.abs(x - 5) < 1 ? 9 : 0);
    const hit = marchHeightfield([0, 10, 0], [down, -down, 0], peak);
    expect(hit![0]).toBeCloseTo(4, 2);
  });

  it("misses when the ray points at the sky", () => {
    expect(marchHeightfield([0, 10, 0], [0, 1, 0], () => 0)).toBeNull();
  });
});

describe("nearestFile", () => {
  const files = [
    { x: 0.2, z: 0.2 },
    { x: 0.5, z: 0.5 },
    { x: 0.52, z: 0.5 },
  ];

  it("picks the closest existing file within range", () => {
    expect(nearestFile(files, [1, 1, 1], 0.51, 0.5, 0.1)).toBe(2);
    expect(nearestFile(files, [1, 1, 0], 0.51, 0.5, 0.1)).toBe(1);
    expect(nearestFile(files, [1, 1, 1], 0.9, 0.9, 0.1)).toBe(-1);
  });
});

describe("dominantFile", () => {
  const files = [
    { x: 0.5, z: 0.5 }, // tall peak
    { x: 0.52, z: 0.5 }, // low neighbour on its flank
    { x: 0.9, z: 0.9 },
  ];
  it("picks the file that raised the ground, not just the nearest", () => {
    const h = [0.9, 0.1, 0.5];
    expect(nearestFile(files, h, 0.515, 0.5, 0.1)).toBe(1);
    expect(dominantFile(files, h, 0.515, 0.5, 0.02, 0.05)).toBe(0);
    // Right on top of the low file, far enough from the peak: the low file.
    expect(dominantFile(files, h, 0.56, 0.5, 0.01, 0.05)).toBe(1);
  });
  it("skips missing files and respects the range", () => {
    expect(dominantFile(files, [0, 0.1, 0.5], 0.5, 0.5, 0.02, 0.05)).toBe(1);
    expect(dominantFile(files, [1, 1, 1], 0.7, 0.1, 0.02, 0.05)).toBe(-1);
  });
});
