import { clamp } from "../timeline/lerp";
import {
  DAY_MS,
  type CommitImpulse,
  type FileStates,
  type GeologicalClass,
  type RepoFileNode,
} from "./types";

/**
 * Height a file keeps once it exists, however eroded. Sits below the default
 * water table so fully eroded files read as submerged sediment, not as
 * nothing.
 */
export const SEDIMENT_HEIGHT = 0.05;
/** < 1 lifts mid-range files so the terrain isn't one spike and a plain. */
export const HEIGHT_GAMMA = 0.6;

export interface RawElevation {
  /** E(T) = Σ_{t_k ≤ T} w_k · e^(−λ (T − t_k)), λ per day. */
  total: number;
  /** The same sum over fix commits only. */
  fix: number;
  /** Commits at or before T. */
  commits: number;
  fixes: number;
  /** Timestamp of the last commit at or before T, or null. */
  lastAt: number | null;
}

/** Decayed uplift of one file at time T. `history` must be sorted. */
export function rawElevationAt(
  history: readonly CommitImpulse[],
  T: number,
  decayPerDay: number,
): RawElevation {
  let total = 0;
  let fix = 0;
  let commits = 0;
  let fixes = 0;
  let lastAt: number | null = null;
  for (const c of history) {
    if (c.timestamp > T) break;
    const w = c.weight * Math.exp((-decayPerDay * (T - c.timestamp)) / DAY_MS);
    total += w;
    commits++;
    if (c.isFix) {
      fix += w;
      fixes++;
    }
    lastAt = c.timestamp;
  }
  return { total, fix, commits, fixes, lastAt };
}

/**
 * Highest raw elevation any file reaches at any time. Between commits E only
 * decays, so the maximum is always at a commit: walk each history once with
 * E(t_k) = E(t_{k−1}) · e^(−λ Δt) + w_k.
 *
 * With `quantile` < 1, returns that quantile of the files' own all-time peaks
 * instead, so a few outliers (a package.json every release touches) don't
 * flatten everything else; files above it are capped at full height.
 */
export function peakRawElevation(
  files: readonly Pick<RepoFileNode, "commitHistory">[],
  decayPerDay: number,
  quantile = 1,
): number {
  const peaks: number[] = [];
  let peak = 0;
  for (const f of files) {
    let e = 0;
    let prev = 0;
    let own = 0;
    for (const c of f.commitHistory) {
      e =
        e * Math.exp((-decayPerDay * (c.timestamp - prev)) / DAY_MS) + c.weight;
      prev = c.timestamp;
      if (e > own) own = e;
    }
    if (own > peak) peak = own;
    if (own > 0) peaks.push(own);
  }
  if (quantile >= 1 || !peaks.length) return peak;
  peaks.sort((a, b) => a - b);
  const q = clamp(quantile, 0, 1) * (peaks.length - 1);
  const lo = Math.floor(q);
  const hi = Math.min(peaks.length - 1, lo + 1);
  return peaks[lo] + (peaks[hi] - peaks[lo]) * (q - lo);
}

/** Raw elevation → display height [0, 1]; 0 if the file doesn't exist yet. */
export function displayHeight(raw: number, peak: number, exists: boolean) {
  if (!exists) return 0;
  const e = peak > 0 ? clamp(raw / peak, 0, 1) : 0;
  return SEDIMENT_HEIGHT + (1 - SEDIMENT_HEIGHT) * Math.pow(e, HEIGHT_GAMMA);
}

/** [0, 1] freshness: 1 at a commit, halves every half-life after it. */
export function recencyAt(
  lastAt: number | null,
  T: number,
  decayPerDay: number,
) {
  if (lastAt === null) return 0;
  return Math.exp((-decayPerDay * (T - lastAt)) / DAY_MS);
}

/**
 * Current roughness: half the file's lifetime churn, half the share of its
 * current uplift that came from fixes (a fresh bug-fix burst is jagged; it
 * smooths out as the fixes erode).
 */
export function volatilityAt(churnScore: number, raw: RawElevation) {
  const fixShare = raw.total > 0 ? raw.fix / raw.total : 0;
  return clamp(0.5 * churnScore + 0.5 * fixShare, 0, 1);
}

/**
 * Lifetime volatility in [0, 1]: 70 % share of fix weight, 30 % burstiness
 * (coefficient of variation of the gaps between commits: ≈ 1 for steady
 * random commits, much higher for bursts).
 */
export function computeChurnScore(history: readonly CommitImpulse[]) {
  if (!history.length) return 0;
  let total = 0;
  let fix = 0;
  for (const c of history) {
    total += c.weight;
    if (c.isFix) fix += c.weight;
  }
  const fixRatio = total > 0 ? fix / total : 0;

  let burstiness = 0;
  if (history.length >= 3) {
    const gaps: number[] = [];
    for (let i = 1; i < history.length; i++) {
      gaps.push(history[i].timestamp - history[i - 1].timestamp);
    }
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    if (mean > 0) {
      const variance =
        gaps.reduce((a, g) => a + (g - mean) ** 2, 0) / gaps.length;
      const cv = Math.sqrt(variance) / mean;
      burstiness = clamp((cv - 1) / 2, 0, 1);
    }
  }
  return clamp(0.7 * fixRatio + 0.3 * burstiness, 0, 1);
}

export function createFileStates(count: number): FileStates {
  return {
    heights: new Float32Array(count),
    volatilities: new Float32Array(count),
    recencies: new Float32Array(count),
  };
}

/** True once the file has a commit at or before T, until it is deleted. */
export function existsAt(file: RepoFileNode, T: number, commitsToDate: number) {
  return (
    commitsToDate > 0 && (file.deletedAt === undefined || T < file.deletedAt)
  );
}

/** Fill `out` with every file's state at T. Allocation-free. */
export function computeFileStates(
  files: readonly RepoFileNode[],
  T: number,
  decayPerDay: number,
  peak: number,
  out: FileStates,
): FileStates {
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    const raw = rawElevationAt(f.commitHistory, T, decayPerDay);
    const exists = existsAt(f, T, raw.commits);
    out.heights[i] = displayHeight(raw.total, peak, exists);
    out.volatilities[i] = exists ? volatilityAt(f.churnScore, raw) : 0;
    out.recencies[i] = recencyAt(raw.lastAt, T, decayPerDay);
  }
  return out;
}

export const VOLATILE_THRESHOLD = 0.55;
/** Untouched for more than two half-lives. */
export const ERODING_RECENCY = 0.25;
export const PEAK_HEIGHT = 0.5;

export function classify(
  height: number,
  volatility: number,
  recency: number,
  waterLevel: number,
): GeologicalClass {
  if (height < waterLevel) return "submerged-relic";
  if (volatility >= VOLATILE_THRESHOLD) return "volatile-crag";
  if (recency < ERODING_RECENCY) return "eroding-slope";
  if (height >= PEAK_HEIGHT) return "evergreen-peak";
  return "sandstone-ridge";
}

export const GEOLOGICAL_LABELS: Record<GeologicalClass, string> = {
  "evergreen-peak": "Evergreen Peak",
  "volatile-crag": "Volatile Crag",
  "sandstone-ridge": "Sandstone Ridge",
  "eroding-slope": "Eroding Slope",
  "submerged-relic": "Submerged Relic",
};
