import { describe, expect, it } from "vitest";
import { fileSeries, inspectFile } from "./inspect";
import { DAY_MS, type RepoFileNode } from "./types";

const day = (d: number) => d * DAY_MS;
const LAMBDA = Math.LN2 / 30;

const file: RepoFileNode = {
  id: "src/a.ts",
  name: "a.ts",
  directory: "src",
  x: 0.5,
  z: 0.5,
  totalCommits: 4,
  churnScore: 0.3,
  lastUpdatedAt: day(40),
  commitHistory: [
    { timestamp: day(-5), weight: 1 },
    { timestamp: day(10), weight: 2, isFix: true },
    { timestamp: day(20), weight: 1 },
    { timestamp: day(40), weight: 3 },
  ],
};

describe("inspectFile", () => {
  it("counts only commits up to T", () => {
    const r = inspectFile(file, day(25), LAMBDA, 4, 0.14);
    expect(r.exists).toBe(true);
    expect(r.commitsToDate).toBe(3);
    expect(r.fixesToDate).toBe(1);
    expect(r.lastCommitAt).toBe(day(20));
    expect(r.height).toBeGreaterThan(0.14);
  });

  it("reports a not-yet-created file as non-existent", () => {
    const r = inspectFile(file, day(-10), LAMBDA, 4, 0.14);
    expect(r.exists).toBe(false);
    expect(r.height).toBe(0);
    expect(r.commitsToDate).toBe(0);
  });
});

describe("fileSeries", () => {
  it("buckets in-window commit weight and samples heights end to end", () => {
    const s = fileSeries(file, 0, day(50), LAMBDA, 4, 5, 11);
    expect(s.buckets).toHaveLength(5);
    // day(-5) is before the window and is ignored.
    expect(s.buckets.reduce((a, b) => a + b.weight, 0)).toBe(6);
    expect(s.buckets[1]).toEqual({ weight: 2, fixWeight: 2 });
    expect(s.buckets[4].weight).toBe(3);
    expect(s.heights).toHaveLength(11);
    // Pre-window history still counts towards height at the start.
    expect(s.heights[0]).toBeGreaterThan(0);
  });
});
