"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { Raycaster, Vector2, type Group, type Mesh } from "three";
import {
  dominantFile,
  marchHeightfield,
  sampleGrid,
} from "@/core/erosion/pick";
import { heightToY, mapToWorld, worldToMap } from "@/core/erosion/space";
import { useErosionStore } from "@/stores/useErosionStore";
import { exaggerationFor, terrainEngineFor } from "./scene";

/** A press that moves less than this (px) is a click, not an orbit drag. */
const CLICK_SLOP = 5;
const BEAM_HEIGHT = 14;
const BEACON_COLOR = "#22d3ee";

/** Height of the visible surface (heightmap, no crag noise) at a map point. */
function surfaceY(snapshotId: string, x: number, z: number) {
  const { params } = useErosionStore.getState();
  const frame = terrainEngineFor(snapshotId).lastFrame;
  const h = frame ? sampleGrid(frame.heightmap, frame.resolution, x, z) : 0;
  return heightToY(h, exaggerationFor({ snapshotId, params }));
}

/**
 * Click → ray → march against the heightmap → nearest file within a few
 * kernel widths. Empty sea or sky deselects. Listens on the canvas directly
 * so orbit drags never select.
 */
export function TerrainPicker() {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const el = gl.domElement;
    const raycaster = new Raycaster();
    let down: { x: number; y: number } | null = null;

    const onDown = (e: PointerEvent) => {
      down = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved > CLICK_SLOP) return;

      const rect = el.getBoundingClientRect();
      const ndc = new Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      raycaster.setFromCamera(ndc, camera);
      const { origin, direction } = raycaster.ray;
      const { snapshotId, select } = useErosionStore.getState();
      const hit = marchHeightfield(
        [origin.x, origin.y, origin.z],
        [direction.x, direction.y, direction.z],
        (X, Z) => {
          const [x, z] = worldToMap(X, Z);
          return surfaceY(snapshotId, x, z);
        },
      );
      const engine = terrainEngineFor(snapshotId);
      const frame = engine.lastFrame;
      if (!hit || !frame) {
        select(null);
        return;
      }
      const [x, z] = worldToMap(hit[0], hit[2]);
      const i = dominantFile(
        engine.snapshot.files,
        frame.heights,
        x,
        z,
        engine.rasterizer.sigma,
        engine.rasterizer.sigma * 2.5,
      );
      select(i >= 0 ? engine.snapshot.files[i].id : null);
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
    };
  }, [gl, camera]);

  return null;
}

/**
 * Glowing pin over the selected file: a beam, a head and a pulsing ground
 * ring. Re-reads the surface height every frame so it rides the terrain
 * while scrubbing.
 */
export function SelectionBeacon() {
  const snapshotId = useErosionStore((s) => s.snapshotId);
  const selectedId = useErosionStore((s) => s.selectedFileId);
  const group = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const file = useMemo(
    () =>
      selectedId
        ? terrainEngineFor(snapshotId).snapshot.files.find(
            (f) => f.id === selectedId,
          )
        : undefined,
    [snapshotId, selectedId],
  );

  useFrame(({ clock }) => {
    if (!file || !group.current) return;
    const [X, Z] = mapToWorld(file.x, file.z);
    group.current.position.set(X, surfaceY(snapshotId, file.x, file.z), Z);
    if (ring.current) {
      const k = (clock.elapsedTime % 1.6) / 1.6;
      ring.current.scale.setScalar(1 + k * 2.5);
      const mat = ring.current.material as { opacity: number };
      mat.opacity = 0.8 * (1 - k);
    }
  });

  if (!file) return null;
  return (
    <group ref={group} renderOrder={2}>
      <mesh position-y={BEAM_HEIGHT / 2}>
        <cylinderGeometry args={[0.12, 0.12, BEAM_HEIGHT, 8]} />
        <meshBasicMaterial
          color={BEACON_COLOR}
          transparent
          opacity={0.65}
          toneMapped={false}
        />
      </mesh>
      <mesh position-y={BEAM_HEIGHT}>
        <sphereGeometry args={[0.7, 16, 12]} />
        <meshBasicMaterial color={BEACON_COLOR} toneMapped={false} />
      </mesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position-y={0.3}>
        <ringGeometry args={[0.9, 1.2, 32]} />
        <meshBasicMaterial
          color={BEACON_COLOR}
          transparent
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
