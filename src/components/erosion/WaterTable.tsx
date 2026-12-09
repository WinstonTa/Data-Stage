"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Mesh } from "three";
import { heightToY, TERRAIN_SIZE } from "@/core/erosion/space";
import { useErosionStore, type ErosionState } from "@/stores/useErosionStore";
import { WaterResources } from "./resources";
import { exaggerationFor } from "./scene";

/**
 * The relevance water table: a translucent, gently rippling plane at the
 * water level, with a faint coordinate grid every tenth of the map. Files
 * whose height erodes below it read as submerged.
 */
export function WaterTable() {
  const mesh = useRef<Mesh>(null);
  const water = useMemo(() => new WaterResources(), []);

  useEffect(() => () => water.dispose(), [water]);

  useEffect(() => {
    const apply = (s: ErosionState) => {
      if (!mesh.current) return;
      mesh.current.position.y = heightToY(
        s.params.waterLevel,
        exaggerationFor(s),
      );
    };
    apply(useErosionStore.getState());
    return useErosionStore.subscribe(apply);
  }, []);

  useFrame((_, dt) => water.tick(dt));

  return (
    <mesh
      ref={mesh}
      rotation-x={-Math.PI / 2}
      material={water.material}
      renderOrder={1}
    >
      <planeGeometry args={[TERRAIN_SIZE, TERRAIN_SIZE, 1, 1]} />
    </mesh>
  );
}
