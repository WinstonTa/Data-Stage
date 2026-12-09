import { describe, expect, it } from "vitest";
import { TerrainEngine, timeAt } from "@/core/erosion/terrainBuilder";
import { DEFAULT_SIM_PARAMS, type FileLifecycle } from "@/core/erosion/types";
import {
  buildErosionSnapshot,
  EROSION_SNAPSHOTS,
  getErosionSnapshot,
} from "./erosionSnapshots";

const { decayPerDay, waterLevel } = DEFAULT_SIM_PARAMS;

describe.each(EROSION_SNAPSHOTS.map((s) => s.id))("snapshot %s", (id) => {
  const snap = getErosionSnapshot(id);

  it("has ~150–300 well-formed files in 6–12 clusters", () => {
    expect(snap.files.length).toBeGreaterThanOrEqual(150);
    expect(snap.files.length).toBeLessThanOrEqual(300);
    const clusters = new Set(snap.files.map((f) => f.directory));
    expect(clusters.size).toBeGreaterThanOrEqual(6);
    expect(clusters.size).toBeLessThanOrEqual(12);
    expect(new Set(snap.files.map((f) => f.id)).size).toBe(snap.files.length);

    for (const f of snap.files) {
      expect(f.x).toBeGreaterThan(0);
      expect(f.x).toBeLessThan(1);
      expect(f.z).toBeGreaterThan(0);
      expect(f.z).toBeLessThan(1);
      expect(f.churnScore).toBeGreaterThanOrEqual(0);
      expect(f.churnScore).toBeLessThanOrEqual(1);
      expect(f.totalCommits).toBe(f.commitHistory.length);
      expect(f.lastUpdatedAt).toBe(f.commitHistory.at(-1)!.timestamp);
      for (let i = 1; i < f.commitHistory.length; i++) {
        expect(f.commitHistory[i].timestamp).toBeGreaterThanOrEqual(
          f.commitHistory[i - 1].timestamp,
        );
      }
    }
  });

  it("is deterministic", () => {
    expect(buildErosionSnapshot(id)).toEqual(snap);
    expect(getErosionSnapshot(id)).toBe(snap);
  });
});

describe("lifecycles drive the terrain", () => {
  const snap = getErosionSnapshot("default-monorepo");
  const engine = new TerrainEngine(snap);
  const start = engine.fileStates(timeAt(snap, 0), decayPerDay);
  const startHeights = Float32Array.from(start.heights);
  const end = engine.fileStates(timeAt(snap, 1), decayPerDay);
  const idx = (kind: FileLifecycle) =>
    snap.files.flatMap((f, i) => (f.lifecycle === kind ? [i] : []));
  const share = (ids: number[], ok: (i: number) => boolean) =>
    ids.filter(ok).length / ids.length;

  it("eroding legacy starts above the water table and ends below it", () => {
    const ids = idx("eroding");
    expect(ids.length).toBeGreaterThan(10);
    expect(share(ids, (i) => startHeights[i] > waterLevel)).toBeGreaterThan(
      0.8,
    );
    expect(share(ids, (i) => end.heights[i] < waterLevel)).toBeGreaterThan(0.9);
  });

  it("evergreen bedrock stays above the water table and towers over the eroded", () => {
    const ids = idx("evergreen");
    expect(share(ids, (i) => end.heights[i] > waterLevel)).toBe(1);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(ids.map((i) => end.heights[i]))).toBeGreaterThan(
      mean(idx("eroding").map((i) => end.heights[i])) + 0.25,
    );
  });

  it("volcanic files are the most churned", () => {
    const churn = (kind: FileLifecycle) => {
      const ids = idx(kind);
      return ids.reduce((a, i) => a + snap.files[i].churnScore, 0) / ids.length;
    };
    expect(churn("volcanic")).toBeGreaterThan(churn("evergreen"));
    expect(churn("volcanic")).toBeGreaterThan(churn("standard"));
  });

  it("emerging files don't exist at the start and rise by the end", () => {
    const ids = idx("emerging");
    expect(ids.every((i) => startHeights[i] === 0)).toBe(true);
    expect(share(ids, (i) => end.heights[i] > waterLevel)).toBeGreaterThan(0.9);
  });
});
