/**
 * Semantic Erosion: a repository rendered as 3D terrain. Files sit on a
 * normalized [0, 1] × [0, 1] map (x → east, z → south); commits push them up,
 * time without commits erodes them back down towards a relevance water table.
 *
 * Pure types: no three.js, React or DOM, so the same modules can later run in
 * a worker.
 */

export const DAY_MS = 86_400_000;

/** One commit touching one file. */
export interface CommitImpulse {
  /** Unix ms. */
  timestamp: number;
  /** Uplift impulse (≈ size of the change). Positive. */
  weight: number;
  /** Bug-fix commit: raises local roughness. */
  isFix?: boolean;
}

/** Ground-truth lifecycle of a generated file. Absent for real repositories. */
export type FileLifecycle =
  "evergreen" | "standard" | "volcanic" | "eroding" | "emerging" | "dormant";

export interface RepoFileNode {
  /** Full path, e.g. "src/engine/shader.ts". */
  id: string;
  /** File name, e.g. "shader.ts". */
  name: string;
  /** Cluster the file belongs to: its parent path cut to two levels. */
  directory: string;
  /** Normalized [0, 1] map position. */
  x: number;
  z: number;
  /** Commits over the whole history. */
  totalCommits: number;
  /** [0, 1] volatility: bug-fix share + burstiness of the whole history. */
  churnScore: number;
  /** Unix ms of the last commit in the whole history. */
  lastUpdatedAt: number;
  /** Sorted by timestamp, ascending. May start before the snapshot window. */
  commitHistory: CommitImpulse[];
  /** Unix ms the file was deleted (and not re-added); gone from then on. */
  deletedAt?: number;
  lifecycle?: FileLifecycle;
}

/** A directory's rectangle on the map, for labels and debugging. */
export interface DirectoryRegion {
  path: string;
  /** 1 = top-level folder. */
  depth: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  fileCount: number;
}

export interface RepoSnapshot {
  id: string;
  name: string;
  description: string;
  /** Start of the scrubbable window, Unix ms. History may begin earlier. */
  startAt: number;
  /** End of the scrubbable window, Unix ms. */
  endAt: number;
  files: RepoFileNode[];
  directories: DirectoryRegion[];
  /**
   * Heights are scaled so this quantile of the files' all-time peaks reaches
   * full height (default 1: the single highest file). Real repositories are
   * heavy-tailed, so imports use less.
   */
  peakQuantile?: number;
}

export interface SimulationParams {
  /** Erosion decay rate λ, per day. Half-life = ln 2 / λ. */
  decayPerDay: number;
  /** Relevance water table, in normalized height [0, 1]. */
  waterLevel: number;
  /** Scale applied to normalized height when rendering. */
  verticalExaggeration: number;
}

export const DEFAULT_SIM_PARAMS: SimulationParams = {
  decayPerDay: Math.LN2 / 30,
  waterLevel: 0.14,
  verticalExaggeration: 1,
};

export type GeologicalClass =
  | "evergreen-peak"
  | "volatile-crag"
  | "sandstone-ridge"
  | "eroding-slope"
  | "submerged-relic";

/**
 * Per-file state at one moment. Every array is indexed like
 * `snapshot.files`.
 */
export interface FileStates {
  /** Normalized display height [0, 1]; 0 before the file's first commit. */
  heights: Float32Array;
  /** [0, 1] roughness. */
  volatilities: Float32Array;
  /** [0, 1] freshness: 1 = just committed, decays with λ. */
  recencies: Float32Array;
}

/**
 * The terrain at one moment. Grids are row-major (`index = row * res + col`),
 * column ↔ x, row ↔ z. Sample (col, row) sits at
 * `(col / (res − 1), row / (res − 1))`, so the outer samples lie exactly on
 * the map edges (one sample per vertex of a `res − 1` segment plane).
 */
export interface TerrainFrameData extends FileStates {
  timestamp: number;
  resolution: number;
  /** res² normalized heights [0, 1]. */
  heightmap: Float32Array;
  /** res² × 2 interleaved: [volatility, recency] per sample. */
  volatilityMap: Float32Array;
}
