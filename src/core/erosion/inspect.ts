import {
  classify,
  displayHeight,
  existsAt,
  rawElevationAt,
  recencyAt,
  volatilityAt,
} from "./elevation";
import type { GeologicalClass, RepoFileNode } from "./types";

export interface FileInspection {
  /** False before the file's first commit and after its deletion. */
  exists: boolean;
  /** Deleted at or before T. */
  deleted: boolean;
  /** Normalized display height [0, 1]. */
  height: number;
  volatility: number;
  recency: number;
  geoClass: GeologicalClass;
  /** Commits at or before T. */
  commitsToDate: number;
  fixesToDate: number;
  lastCommitAt: number | null;
}

/** Everything the inspector shows about one file at time T. */
export function inspectFile(
  file: RepoFileNode,
  T: number,
  decayPerDay: number,
  peak: number,
  waterLevel: number,
): FileInspection {
  const raw = rawElevationAt(file.commitHistory, T, decayPerDay);
  const exists = existsAt(file, T, raw.commits);
  const height = displayHeight(raw.total, peak, exists);
  const volatility = exists ? volatilityAt(file.churnScore, raw) : 0;
  const recency = recencyAt(raw.lastAt, T, decayPerDay);
  return {
    exists,
    deleted: file.deletedAt !== undefined && T >= file.deletedAt,
    height,
    volatility,
    recency,
    geoClass: classify(height, volatility, recency, waterLevel),
    commitsToDate: raw.commits,
    fixesToDate: raw.fixes,
    lastCommitAt: raw.lastAt,
  };
}

export interface FileSeries {
  /** Commit weight per equal time bucket across the window. */
  buckets: { weight: number; fixWeight: number }[];
  /** Display height at `samples` evenly spaced times, start → end. */
  heights: number[];
}

/** Data for the inspector's sparkline. Commits outside the window are ignored. */
export function fileSeries(
  file: RepoFileNode,
  startAt: number,
  endAt: number,
  decayPerDay: number,
  peak: number,
  bucketCount = 52,
  samples = 96,
): FileSeries {
  const span = Math.max(1, endAt - startAt);
  const buckets = Array.from({ length: bucketCount }, () => ({
    weight: 0,
    fixWeight: 0,
  }));
  for (const c of file.commitHistory) {
    if (c.timestamp < startAt || c.timestamp > endAt) continue;
    const i = Math.min(
      bucketCount - 1,
      Math.floor(((c.timestamp - startAt) / span) * bucketCount),
    );
    buckets[i].weight += c.weight;
    if (c.isFix) buckets[i].fixWeight += c.weight;
  }
  const heights = Array.from({ length: samples }, (_, k) => {
    const T = startAt + (span * k) / (samples - 1);
    const raw = rawElevationAt(file.commitHistory, T, decayPerDay);
    return displayHeight(raw.total, peak, existsAt(file, T, raw.commits));
  });
  return { buckets, heights };
}
