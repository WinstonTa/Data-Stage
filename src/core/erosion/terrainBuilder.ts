import {
  computeFileStates,
  createFileStates,
  peakRawElevation,
} from "./elevation";
import type { FileStates, RepoSnapshot, TerrainFrameData } from "./types";

export const DEFAULT_RESOLUTION = 256;
/** Kernel is cut off at this many σ. */
const KERNEL_CUTOFF = 2.5;

/** File count the look was tuned at (the bundled samples have ~200). */
export const REFERENCE_FILE_COUNT = 200;

/**
 * Gaussian σ (map units) for n files on a [0, 1]² map: about three
 * quarters of the average spacing, so neighbours overlap into ridges without
 * blurring clusters together. Past the reference count it shrinks more
 * slowly than the spacing, so large real repos (where most files sit under
 * water) still form ridges instead of a field of needles.
 */
export function defaultSigma(fileCount: number) {
  const n = Math.max(1, fileCount);
  if (n <= REFERENCE_FILE_COUNT) return 0.75 / Math.sqrt(n);
  return (
    (0.75 / Math.sqrt(REFERENCE_FILE_COUNT)) * (REFERENCE_FILE_COUNT / n) ** 0.3
  );
}

/**
 * Height multiplier that keeps peaks in proportion to their footprint when σ
 * is below the reference (≤ 1; 1 for the samples). Apply it with the user's
 * vertical exaggeration.
 */
export function reliefScale(sigma: number) {
  const ref = defaultSigma(REFERENCE_FILE_COUNT);
  return Math.min(1, Math.sqrt(sigma / ref));
}

/**
 * Splats per-file values onto a res × res grid. File positions are fixed, so
 * each file's footprint (sample indices + kernel weights) is precomputed once;
 * a frame is then a tight loop over ~(5σ · res)² entries per file, which is
 * about the same total whatever the file count.
 *
 * Heights combine as a p-norm (p = 4): a lone peak keeps its own height, and
 * the saddle between two neighbours stays higher than a plain max would
 * leave it, so a directory reads as one ridge. Volatility and recency are
 * averaged with the same p-norm weights, so the dominant peak sets them.
 */
export class TerrainRasterizer {
  readonly resolution: number;
  readonly sigma: number;
  readonly fileCount: number;
  private readonly offsets: Uint32Array;
  private readonly indices: Uint32Array;
  private readonly kernel: Float32Array;
  private readonly acc: Float64Array;
  private readonly volAcc: Float64Array;
  private readonly recAcc: Float64Array;

  constructor(
    positions: readonly { x: number; z: number }[],
    opts: { resolution?: number; sigma?: number } = {},
  ) {
    const res = (this.resolution = opts.resolution ?? DEFAULT_RESOLUTION);
    if (res < 2) throw new Error("resolution must be ≥ 2");
    const sigma = (this.sigma = opts.sigma ?? defaultSigma(positions.length));
    this.fileCount = positions.length;

    const step = 1 / (res - 1);
    const reach = Math.ceil((KERNEL_CUTOFF * sigma) / step);
    const inv2s2 = 1 / (2 * sigma * sigma);
    const cut2 = (KERNEL_CUTOFF * sigma) ** 2;

    const idx: number[] = [];
    const ker: number[] = [];
    this.offsets = new Uint32Array(positions.length + 1);
    positions.forEach((p, f) => {
      this.offsets[f] = idx.length;
      const cc = Math.round(p.x * (res - 1));
      const rc = Math.round(p.z * (res - 1));
      for (
        let r = Math.max(0, rc - reach);
        r <= Math.min(res - 1, rc + reach);
        r++
      ) {
        const dz = r * step - p.z;
        for (
          let c = Math.max(0, cc - reach);
          c <= Math.min(res - 1, cc + reach);
          c++
        ) {
          const dx = c * step - p.x;
          const d2 = dx * dx + dz * dz;
          if (d2 > cut2) continue;
          idx.push(r * res + c);
          ker.push(Math.exp(-d2 * inv2s2));
        }
      }
    });
    this.offsets[positions.length] = idx.length;
    this.indices = Uint32Array.from(idx);
    this.kernel = Float32Array.from(ker);

    const n = res * res;
    this.acc = new Float64Array(n);
    this.volAcc = new Float64Array(n);
    this.recAcc = new Float64Array(n);
  }

  /** Footprint size, for tests and perf checks. */
  get entryCount() {
    return this.indices.length;
  }

  createOutput() {
    const n = this.resolution * this.resolution;
    return {
      heightmap: new Float32Array(n),
      volatilityMap: new Float32Array(n * 2),
    };
  }

  rasterize(
    states: FileStates,
    out: { heightmap: Float32Array; volatilityMap: Float32Array },
  ) {
    const { acc, volAcc, recAcc, offsets, indices, kernel } = this;
    acc.fill(0);
    volAcc.fill(0);
    recAcc.fill(0);

    for (let f = 0; f < this.fileCount; f++) {
      const h = states.heights[f];
      if (h <= 0) continue;
      const v = states.volatilities[f];
      const rc = states.recencies[f];
      for (let e = offsets[f]; e < offsets[f + 1]; e++) {
        const hk = h * kernel[e];
        const hk2 = hk * hk;
        const w = hk2 * hk2;
        const i = indices[e];
        acc[i] += w;
        volAcc[i] += w * v;
        recAcc[i] += w * rc;
      }
    }

    const { heightmap, volatilityMap } = out;
    for (let i = 0; i < acc.length; i++) {
      const w = acc[i];
      if (w > 0) {
        heightmap[i] = Math.min(1, Math.sqrt(Math.sqrt(w)));
        volatilityMap[2 * i] = volAcc[i] / w;
        volatilityMap[2 * i + 1] = recAcc[i] / w;
      } else {
        heightmap[i] = 0;
        volatilityMap[2 * i] = 0;
        volatilityMap[2 * i + 1] = 0;
      }
    }
    return out;
  }
}

/** Timeline fraction u ∈ [0, 1] → Unix ms inside the snapshot window. */
export function timeAt(snapshot: RepoSnapshot, u: number) {
  const k = Math.min(1, Math.max(0, u));
  return snapshot.startAt + k * (snapshot.endAt - snapshot.startAt);
}

/**
 * Snapshot + decay rate → terrain frames. Reuses its buffers: each call to
 * `frame` overwrites the previous frame's arrays, so copy them if you need
 * to keep one.
 */
export class TerrainEngine {
  readonly snapshot: RepoSnapshot;
  readonly rasterizer: TerrainRasterizer;
  private decay = Number.NaN;
  private peak = 0;
  private readonly states: FileStates;
  private readonly grids: {
    heightmap: Float32Array;
    volatilityMap: Float32Array;
  };
  private last: TerrainFrameData | null = null;
  /** See `reliefScale`. */
  readonly relief: number;

  constructor(
    snapshot: RepoSnapshot,
    opts: { resolution?: number; sigma?: number } = {},
  ) {
    this.snapshot = snapshot;
    this.rasterizer = new TerrainRasterizer(snapshot.files, opts);
    this.states = createFileStates(snapshot.files.length);
    this.grids = this.rasterizer.createOutput();
    this.relief = reliefScale(this.rasterizer.sigma);
  }

  /** Normalisation peak; recomputed only when λ changes. */
  peakFor(decayPerDay: number) {
    if (decayPerDay !== this.decay) {
      this.decay = decayPerDay;
      this.peak = peakRawElevation(
        this.snapshot.files,
        decayPerDay,
        this.snapshot.peakQuantile,
      );
    }
    return this.peak;
  }

  /** Per-file states only (no grid), e.g. for the inspector. */
  fileStates(T: number, decayPerDay: number): FileStates {
    return computeFileStates(
      this.snapshot.files,
      T,
      decayPerDay,
      this.peakFor(decayPerDay),
      this.states,
    );
  }

  frame(T: number, decayPerDay: number): TerrainFrameData {
    const states = this.fileStates(T, decayPerDay);
    this.rasterizer.rasterize(states, this.grids);
    this.last = {
      timestamp: T,
      resolution: this.rasterizer.resolution,
      ...this.grids,
      ...states,
    };
    return this.last;
  }

  /**
   * The most recent `frame` result (what is on screen), e.g. for picking.
   * Its per-file arrays are shared with `fileStates`, which overwrites them.
   */
  get lastFrame(): TerrainFrameData | null {
    return this.last;
  }
}
