import { describe, expect, it } from "vitest";
import {
  classify,
  computeChurnScore,
  displayHeight,
  peakRawElevation,
  rawElevationAt,
  recencyAt,
  SEDIMENT_HEIGHT,
  volatilityAt,
} from "./elevation";
import { DAY_MS, type CommitImpulse } from "./types";

const HALF_LIFE = 30;
const LAMBDA = Math.LN2 / HALF_LIFE;
const day = (d: number) => d * DAY_MS;

describe("rawElevationAt", () => {
  it("halves a commit's uplift every half-life", () => {
    const h: CommitImpulse[] = [{ timestamp: 0, weight: 4 }];
    expect(rawElevationAt(h, 0, LAMBDA).total).toBeCloseTo(4);
    expect(rawElevationAt(h, day(30), LAMBDA).total).toBeCloseTo(2);
    expect(rawElevationAt(h, day(60), LAMBDA).total).toBeCloseTo(1);
  });

  it("ignores commits after T and counts fixes separately", () => {
    const h: CommitImpulse[] = [
      { timestamp: 0, weight: 1 },
      { timestamp: day(1), weight: 1, isFix: true },
      { timestamp: day(10), weight: 5 },
    ];
    const r = rawElevationAt(h, day(1), 0);
    expect(r.total).toBe(2);
    expect(r.fix).toBe(1);
    expect(r.commits).toBe(2);
    expect(r.fixes).toBe(1);
    expect(r.lastAt).toBe(day(1));
  });

  it("is empty before the first commit", () => {
    const r = rawElevationAt([{ timestamp: day(5), weight: 1 }], 0, LAMBDA);
    expect(r).toEqual({ total: 0, fix: 0, commits: 0, fixes: 0, lastAt: null });
  });
});

describe("peakRawElevation", () => {
  it("matches a brute-force scan over time", () => {
    const files = [
      {
        commitHistory: [0, 2, 3, 4, 20, 21].map((d) => ({
          timestamp: day(d),
          weight: 1 + (d % 3),
        })),
      },
      { commitHistory: [{ timestamp: day(50), weight: 3.5 }] },
    ];
    let brute = 0;
    for (let t = 0; t <= day(60); t += DAY_MS / 4) {
      for (const f of files) {
        brute = Math.max(
          brute,
          rawElevationAt(f.commitHistory, t, LAMBDA).total,
        );
      }
    }
    expect(peakRawElevation(files, LAMBDA)).toBeCloseTo(brute, 6);
  });
});

describe("peakRawElevation quantile", () => {
  const flat = (w: number) => ({
    commitHistory: [{ timestamp: 0, weight: w }],
  });
  const files = [1, 2, 3, 4, 100].map(flat);
  it("returns the max at 1 and interpolates files' own peaks below it", () => {
    expect(peakRawElevation(files, LAMBDA)).toBe(100);
    expect(peakRawElevation(files, LAMBDA, 1)).toBe(100);
    expect(peakRawElevation(files, LAMBDA, 0.5)).toBe(3);
    expect(peakRawElevation(files, LAMBDA, 0.625)).toBeCloseTo(3.5);
    expect(peakRawElevation([], LAMBDA, 0.5)).toBe(0);
  });
});

describe("displayHeight", () => {
  it("is 0 before a file exists and sediment once it has eroded away", () => {
    expect(displayHeight(5, 10, false)).toBe(0);
    expect(displayHeight(0, 10, true)).toBeCloseTo(SEDIMENT_HEIGHT);
    expect(displayHeight(10, 10, true)).toBeCloseTo(1);
  });

  it("is monotonic in elevation", () => {
    let prev = -1;
    for (let r = 0; r <= 10; r++) {
      const h = displayHeight(r, 10, true);
      expect(h).toBeGreaterThan(prev);
      prev = h;
    }
  });
});

describe("recency and volatility", () => {
  it("recency is 1 at a commit and 0.5 one half-life later", () => {
    expect(recencyAt(day(3), day(3), LAMBDA)).toBeCloseTo(1);
    expect(recencyAt(0, day(30), LAMBDA)).toBeCloseTo(0.5);
    expect(recencyAt(null, day(30), LAMBDA)).toBe(0);
  });

  it("volatility mixes lifetime churn with the current fix share", () => {
    const raw = { total: 4, fix: 2, commits: 3, fixes: 1, lastAt: 0 };
    expect(volatilityAt(0.2, raw)).toBeCloseTo(0.5 * 0.2 + 0.5 * 0.5);
    expect(volatilityAt(1, { ...raw, total: 0, fix: 0 })).toBeCloseTo(0.5);
  });
});

describe("computeChurnScore", () => {
  const steady = (fix: boolean) =>
    Array.from({ length: 20 }, (_, i) => ({
      timestamp: day(i * 7),
      weight: 1,
      isFix: fix,
    }));

  it("rises with the share of fix commits", () => {
    expect(computeChurnScore(steady(false))).toBe(0);
    expect(computeChurnScore(steady(true))).toBeCloseTo(0.7);
  });

  it("scores a burst higher than the same commits spread evenly", () => {
    const burst = [
      ...Array.from({ length: 18 }, (_, i) => ({
        timestamp: day(100 + i * 0.2),
        weight: 1,
      })),
      { timestamp: 0, weight: 1 },
      { timestamp: day(300), weight: 1 },
    ].sort((a, b) => a.timestamp - b.timestamp);
    expect(computeChurnScore(burst)).toBeGreaterThan(
      computeChurnScore(steady(false)),
    );
  });

  it("is 0 with no history", () => {
    expect(computeChurnScore([])).toBe(0);
  });
});

describe("classify", () => {
  const WATER = 0.14;
  it("puts anything under the water table first", () => {
    expect(classify(0.1, 0.9, 1, WATER)).toBe("submerged-relic");
  });
  it("flags volatile crags before age or height", () => {
    expect(classify(0.8, 0.6, 0.01, WATER)).toBe("volatile-crag");
  });
  it("flags long-untouched land as eroding", () => {
    expect(classify(0.8, 0.1, 0.1, WATER)).toBe("eroding-slope");
  });
  it("splits active land by height", () => {
    expect(classify(0.7, 0.1, 0.9, WATER)).toBe("evergreen-peak");
    expect(classify(0.3, 0.1, 0.9, WATER)).toBe("sandstone-ridge");
  });
});
