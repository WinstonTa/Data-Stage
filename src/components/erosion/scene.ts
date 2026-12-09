import { TerrainEngine } from "@/core/erosion/terrainBuilder";
import { getErosionSnapshot } from "@/data/erosionSnapshots";
import type { CameraPresetId } from "@/stores/useErosionStore";

/** Shared look of the /erosion scene. */
export const SCENE_BG = "#020617"; // slate-950
export const FOG_NEAR = 170;
export const FOG_FAR = 340;
/** Unit vector towards the sun (world space). */
export const LIGHT_DIR: [number, number, number] = (() => {
  const v = [0.55, 0.7, 0.35];
  const len = Math.hypot(...v);
  return v.map((c) => c / len) as [number, number, number];
})();

export const TERRAIN_RESOLUTION = 256;

export const CAMERA_PRESETS: Record<
  CameraPresetId,
  {
    label: string;
    position: [number, number, number];
    target: [number, number, number];
  }
> = {
  overview: { label: "Overview", position: [72, 78, 96], target: [0, 4, 0] },
  top: { label: "Top-down", position: [0, 150, 0.01], target: [0, 0, 0] },
  low: { label: "Low angle", position: [8, 16, 86], target: [0, 7, 0] },
};

const engines = new Map<string, TerrainEngine>();

/**
 * World-space height scale: the user's exaggeration × the snapshot's relief
 * (below 1 for large repos with narrow footprints). Everything that turns a
 * height into y (terrain, water, slab, picking, beacon) must use this.
 */
export function exaggerationFor(s: {
  snapshotId: string;
  params: { verticalExaggeration: number };
}) {
  return s.params.verticalExaggeration * terrainEngineFor(s.snapshotId).relief;
}

/**
 * One engine per snapshot, shared by the terrain and (later) the inspector.
 * Its frame buffers are reused, so read them right after computing.
 */
export function terrainEngineFor(snapshotId: string) {
  let engine = engines.get(snapshotId);
  if (!engine) {
    engine = new TerrainEngine(getErosionSnapshot(snapshotId), {
      resolution: TERRAIN_RESOLUTION,
    });
    engines.set(snapshotId, engine);
  }
  return engine;
}
