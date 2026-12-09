import { create } from "zustand";
import {
  DEFAULT_SIM_PARAMS,
  type SimulationParams,
} from "@/core/erosion/types";
import type { RepoSnapshot } from "@/core/erosion/types";
import {
  DEFAULT_EROSION_SNAPSHOT_ID,
  registerErosionSnapshot,
  type ErosionSnapshotInfo,
} from "@/data/erosionSnapshots";

export type CameraPresetId = "overview" | "top" | "low";
export type PlaybackSpeed = 1 | 2 | 4;

/**
 * Code terrain (/erosion) state. Session-only like City 3D: bundled snapshots
 * are generated in code and imported git logs are kept for this tab only.
 */
export interface ErosionState {
  snapshotId: string;
  /** Repositories imported from git logs this session, oldest first. */
  imported: ErosionSnapshotInfo[];
  /** Timeline position, 0 = window start, 1 = window end. */
  u: number;
  playing: boolean;
  speed: PlaybackSpeed;
  params: SimulationParams;
  selectedFileId: string | null;
  camera: { preset: CameraPresetId; nonce: number };

  setSnapshot: (id: string) => void;
  /** Register an imported snapshot and switch to it. */
  addImported: (snapshot: RepoSnapshot) => void;
  setTime: (u: number) => void;
  setPlaying: (playing: boolean) => void;
  /** Play/pause; playing from the end restarts at the beginning. */
  togglePlay: () => void;
  setSpeed: (speed: PlaybackSpeed) => void;
  setParams: (patch: Partial<SimulationParams>) => void;
  select: (id: string | null) => void;
  setCameraPreset: (preset: CameraPresetId) => void;
}

export const useErosionStore = create<ErosionState>()((set) => ({
  snapshotId: DEFAULT_EROSION_SNAPSHOT_ID,
  imported: [],
  u: 1,
  playing: false,
  speed: 1,
  params: DEFAULT_SIM_PARAMS,
  selectedFileId: null,
  camera: { preset: "overview", nonce: 0 },

  setSnapshot: (snapshotId) =>
    set({ snapshotId, selectedFileId: null, u: 1, playing: false }),
  addImported: (snapshot) => {
    registerErosionSnapshot(snapshot);
    const { id, name, description } = snapshot;
    set((s) => ({
      imported: [...s.imported, { id, name, description, imported: true }],
      snapshotId: id,
      selectedFileId: null,
      u: 1,
      playing: false,
    }));
  },
  setTime: (u) => set({ u: Math.min(1, Math.max(0, u)) }),
  setPlaying: (playing) => set({ playing }),
  togglePlay: () =>
    set((s) =>
      s.playing ? { playing: false } : { playing: true, u: s.u >= 1 ? 0 : s.u },
    ),
  setSpeed: (speed) => set({ speed }),
  setParams: (patch) => set((s) => ({ params: { ...s.params, ...patch } })),
  select: (selectedFileId) => set({ selectedFileId }),
  setCameraPreset: (preset) =>
    set((s) => ({ camera: { preset, nonce: s.camera.nonce + 1 } })),
}));
