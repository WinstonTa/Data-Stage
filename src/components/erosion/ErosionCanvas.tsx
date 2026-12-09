"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef, type ComponentRef } from "react";
import { Vector3 } from "three";
import { useErosionStore } from "@/stores/useErosionStore";
import { ErosionTerrain } from "./ErosionTerrain";
import { SelectionBeacon, TerrainPicker } from "./TerrainPicker";
import { CAMERA_PRESETS, LIGHT_DIR, SCENE_BG } from "./scene";
import { WaterTable } from "./WaterTable";

const FLY_SECONDS = 0.9;

/** Orbit controls plus eased flights to the store's camera presets. */
function CameraRig() {
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const camera = useThree((s) => s.camera);
  const flight = useRef<{
    fromPos: Vector3;
    fromTarget: Vector3;
    toPos: Vector3;
    toTarget: Vector3;
    t: number;
  } | null>(null);

  useEffect(() => {
    let nonce = useErosionStore.getState().camera.nonce;
    return useErosionStore.subscribe((s) => {
      if (s.camera.nonce === nonce || !controls.current) return;
      nonce = s.camera.nonce;
      const preset = CAMERA_PRESETS[s.camera.preset];
      flight.current = {
        fromPos: camera.position.clone(),
        fromTarget: controls.current.target.clone(),
        toPos: new Vector3(...preset.position),
        toTarget: new Vector3(...preset.target),
        t: 0,
      };
    });
  }, [camera]);

  useFrame((_, dt) => {
    const f = flight.current;
    if (!f || !controls.current) return;
    f.t = Math.min(1, f.t + dt / FLY_SECONDS);
    const k = 1 - (1 - f.t) ** 3; // ease-out cubic
    camera.position.lerpVectors(f.fromPos, f.toPos, k);
    controls.current.target.lerpVectors(f.fromTarget, f.toTarget, k);
    controls.current.update();
    if (f.t >= 1) flight.current = null;
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      target={CAMERA_PRESETS.overview.target}
      enableDamping
      dampingFactor={0.08}
      minDistance={20}
      maxDistance={260}
      maxPolarAngle={Math.PI / 2 - 0.06}
      onStart={() => {
        flight.current = null;
      }}
    />
  );
}

/** Dev-only console handle: `__erosion.store.getState()`, `__erosion.gl`. */
function DevHandle() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const w = window as unknown as { __erosion?: unknown };
    w.__erosion = { store: useErosionStore, gl, scene, camera };
    return () => {
      delete w.__erosion;
    };
  }, [gl, scene, camera]);
  return null;
}

/** The full-bleed 3D scene. Must be loaded with `ssr: false`. */
export function ErosionCanvas() {
  const sun = LIGHT_DIR.map((c) => c * 120) as [number, number, number];
  return (
    <Canvas
      flat
      dpr={[1, 2]}
      gl={{ antialias: true, preserveDrawingBuffer: true }}
      camera={{
        position: CAMERA_PRESETS.overview.position,
        fov: 40,
        near: 0.5,
        far: 1000,
      }}
    >
      <color attach="background" args={[SCENE_BG]} />
      <ambientLight intensity={0.5} />
      <directionalLight position={sun} intensity={1.4} />
      <ErosionTerrain />
      <WaterTable />
      <SelectionBeacon />
      <TerrainPicker />
      <CameraRig />
      <DevHandle />
    </Canvas>
  );
}
