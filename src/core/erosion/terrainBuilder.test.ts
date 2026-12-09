import { describe, expect, it } from "vitest";
import {
  defaultSigma,
  REFERENCE_FILE_COUNT,
  reliefScale,
  TerrainEngine,
  TerrainRasterizer,
  timeAt,
} from "./terrainBuilder";
import { DAY_MS, type FileStates, type RepoSnapshot } from "./types";

const RES = 65;
const states = (
  h: number[],
  v: number[] = h.map(() => 0),
  r = h.map(() => 1),
) =>
  ({
    heights: Float32Array.from(h),
    volatilities: Float32Array.from(v),
    recencies: Float32Array.from(r),
  }) satisfies FileStates;

const at = (grid: Float32Array, x: number, z: number) =>
  grid[Math.round(z * (RES - 1)) * RES + Math.round(x * (RES - 1))];

describe("TerrainRasterizer", () => {
  it("puts a lone file's height at its position and falls off symmetrically", () => {
    const r = new TerrainRasterizer([{ x: 0.5, z: 0.5 }], {
      resolution: RES,
      sigma: 0.05,
    });
    const { heightmap } = r.rasterize(states([0.8]), r.createOutput());
    expect(at(heightmap, 0.5, 0.5)).toBeCloseTo(0.8, 5);
    expect(at(heightmap, 0.5 + 1 / 16, 0.5)).toBeCloseTo(
      at(heightmap, 0.5 - 1 / 16, 0.5),
      6,
    );
    expect(at(heightmap, 0.5 + 1 / 16, 0.5)).toBeLessThan(0.8);
    expect(at(heightmap, 0.05, 0.05)).toBe(0);
    expect(Math.max(...heightmap)).toBeCloseTo(0.8, 5);
  });

  it("joins neighbours into a ridge higher than a plain max", () => {
    const sigma = 0.05;
    const r = new TerrainRasterizer(
      [
        { x: 0.4, z: 0.5 },
        { x: 0.5, z: 0.5 },
      ],
      { resolution: 81, sigma },
    );
    const { heightmap } = r.rasterize(states([1, 1]), r.createOutput());
    const mid = heightmap[40 * 81 + 36]; // x = 0.45
    const single = Math.exp(-(0.05 ** 2) / (2 * sigma * sigma));
    expect(mid).toBeGreaterThan(single);
    expect(mid).toBeLessThanOrEqual(1);
  });

  it("lets the dominant peak set volatility and recency", () => {
    const r = new TerrainRasterizer(
      [
        { x: 0.3, z: 0.5 },
        { x: 0.7, z: 0.5 },
      ],
      { resolution: RES, sigma: 0.05 },
    );
    const { volatilityMap } = r.rasterize(
      states([0.9, 0.9], [0.8, 0.1], [0.25, 1]),
      r.createOutput(),
    );
    const i = (x: number) =>
      (Math.round(0.5 * (RES - 1)) * RES + Math.round(x * (RES - 1))) * 2;
    expect(volatilityMap[i(0.3)]).toBeCloseTo(0.8, 4);
    expect(volatilityMap[i(0.3) + 1]).toBeCloseTo(0.25, 4);
    expect(volatilityMap[i(0.7)]).toBeCloseTo(0.1, 4);
  });

  it("skips files that don't exist yet", () => {
    const r = new TerrainRasterizer([{ x: 0.5, z: 0.5 }], { resolution: RES });
    const { heightmap, volatilityMap } = r.rasterize(
      states([0], [1], [1]),
      r.createOutput(),
    );
    expect(heightmap.every((v) => v === 0)).toBe(true);
    expect(volatilityMap.every((v) => v === 0)).toBe(true);
  });

  it("keeps the splat cost bounded as the file count grows", () => {
    const grid = (n: number) =>
      Array.from({ length: n * n }, (_, k) => ({
        x: ((k % n) + 0.5) / n,
        z: (Math.floor(k / n) + 0.5) / n,
      }));
    const small = new TerrainRasterizer(grid(5)).entryCount;
    const large = new TerrainRasterizer(grid(40)).entryCount;
    // Footprints widen past the reference count, so 64× the files costs
    // ~3× the work, not 64×.
    expect(large / small).toBeLessThan(4);
    // The import cap (3,000 files) stays a few million samples per frame.
    expect(new TerrainRasterizer(grid(55)).entryCount).toBeLessThan(4e6);
  });
});

describe("TerrainEngine", () => {
  const start = Date.UTC(2026, 0, 1);
  const snapshot: RepoSnapshot = {
    id: "t",
    name: "t",
    description: "",
    startAt: start,
    endAt: start + 100 * DAY_MS,
    directories: [],
    files: [
      {
        id: "a.ts",
        name: "a.ts",
        directory: "(root)",
        x: 0.3,
        z: 0.5,
        totalCommits: 1,
        churnScore: 0,
        lastUpdatedAt: start,
        commitHistory: [{ timestamp: start, weight: 1 }],
      },
      {
        id: "b.ts",
        name: "b.ts",
        directory: "(root)",
        x: 0.7,
        z: 0.5,
        totalCommits: 1,
        churnScore: 0,
        lastUpdatedAt: start + 50 * DAY_MS,
        commitHistory: [{ timestamp: start + 50 * DAY_MS, weight: 1 }],
      },
    ],
  };
  const LAMBDA = Math.LN2 / 10;

  it("maps the timeline fraction into the window", () => {
    expect(timeAt(snapshot, 0)).toBe(start);
    expect(timeAt(snapshot, 0.5)).toBe(start + 50 * DAY_MS);
    expect(timeAt(snapshot, 2)).toBe(snapshot.endAt);
  });

  it("erodes old files and raises new ones over time", () => {
    const engine = new TerrainEngine(snapshot, { resolution: RES });
    const early = engine.frame(timeAt(snapshot, 0.1), LAMBDA);
    const aEarly = early.heights[0];
    expect(early.heights[1]).toBe(0);
    const late = engine.frame(timeAt(snapshot, 0.6), LAMBDA);
    expect(late.heights[0]).toBeLessThan(aEarly);
    expect(late.heights[1]).toBeGreaterThan(late.heights[0]);
    expect(late.recencies[1]).toBeGreaterThan(late.recencies[0]);
    expect(late.heightmap.length).toBe(RES * RES);
    expect(late.volatilityMap.length).toBe(RES * RES * 2);
  });
});

describe("defaultSigma / reliefScale", () => {
  it("is unchanged up to the reference count, then shrinks slowly", () => {
    expect(defaultSigma(100)).toBeCloseTo(0.075);
    expect(defaultSigma(REFERENCE_FILE_COUNT)).toBeCloseTo(
      0.75 / Math.sqrt(REFERENCE_FILE_COUNT),
    );
    const big = defaultSigma(3000);
    expect(big).toBeGreaterThan(0.75 / Math.sqrt(3000));
    expect(big).toBeLessThan(defaultSigma(1000));
  });

  it("only lowers relief for footprints narrower than the reference", () => {
    expect(reliefScale(defaultSigma(150))).toBe(1);
    expect(reliefScale(defaultSigma(REFERENCE_FILE_COUNT))).toBeCloseTo(1);
    const r = reliefScale(defaultSigma(1500));
    expect(r).toBeGreaterThan(0.6);
    expect(r).toBeLessThan(0.8);
  });
});
