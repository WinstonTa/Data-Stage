"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Mesh } from "three";
import { heightToY, TERRAIN_SIZE } from "@/core/erosion/space";
import { useErosionStore, type ErosionState } from "@/stores/useErosionStore";
import { TerrainResources } from "./resources";
import { exaggerationFor, terrainEngineFor } from "./scene";

const BASE_DEPTH = 6;

/**
 * The terrain: a flat plane displaced on the GPU from the heightmap and
 * volatility textures, sitting on a dark base slab. Store changes (time, λ,
 * water, scale) arrive through a subscription, so React never re-renders
 * per frame.
 */
export function ErosionTerrain() {
  const snapshotId = useErosionStore((s) => s.snapshotId);
  const resources = useMemo(
    () =>
      new TerrainResources(
        terrainEngineFor(snapshotId),
        useErosionStore.getState(),
      ),
    [snapshotId],
  );
  const base = useRef<Mesh>(null);

  useEffect(() => () => resources.dispose(), [resources]);

  useEffect(() => {
    const apply = (s: ErosionState) => {
      resources.apply(s);
      if (base.current) {
        // Slab top sits just under the sea floor's noise.
        const top = heightToY(0, exaggerationFor(s)) - 0.4;
        base.current.position.y = top - BASE_DEPTH / 2;
      }
    };
    apply(useErosionStore.getState());
    return useErosionStore.subscribe(apply);
  }, [resources]);

  return (
    <group>
      <mesh
        geometry={resources.geometry}
        material={resources.material}
        // Displacement happens on the GPU; the flat bounds would cull peaks.
        frustumCulled={false}
      />
      <mesh ref={base}>
        <boxGeometry args={[TERRAIN_SIZE, BASE_DEPTH, TERRAIN_SIZE]} />
        <meshStandardMaterial color="#0b1222" roughness={0.95} />
      </mesh>
    </group>
  );
}
