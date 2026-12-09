import {
  Color,
  DataTexture,
  FloatType,
  NearestFilter,
  PlaneGeometry,
  RedFormat,
  RGFormat,
  ShaderMaterial,
  Vector3,
} from "three";
import { MAX_HEIGHT, SEA_FLOOR, TERRAIN_SIZE } from "@/core/erosion/space";
import { TerrainEngine, timeAt } from "@/core/erosion/terrainBuilder";
import type { ErosionState } from "@/stores/useErosionStore";
import { FOG_FAR, FOG_NEAR, LIGHT_DIR, SCENE_BG } from "./scene";
import {
  terrainFragmentShader,
  terrainVertexShader,
  waterFragmentShader,
  waterVertexShader,
} from "./shaders";

/*
 * three.js objects that are mutated every frame live in these small classes
 * rather than in React state: components create one with useMemo and call
 * its methods from subscriptions / useFrame.
 */

function dataTexture(
  data: Float32Array,
  res: number,
  format: typeof RedFormat | typeof RGFormat,
) {
  const tex = new DataTexture(data, res, res, format, FloatType);
  tex.minFilter = NearestFilter;
  tex.magFilter = NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** GPU side of one TerrainEngine: textures, plane and shader. */
export class TerrainResources {
  readonly geometry: PlaneGeometry;
  readonly material: ShaderMaterial;
  private readonly heightTex: DataTexture;
  private readonly volTex: DataTexture;
  private lastU = Number.NaN;
  private lastDecay = Number.NaN;

  constructor(
    private readonly engine: TerrainEngine,
    initial: Pick<ErosionState, "u" | "params">,
  ) {
    const res = engine.rasterizer.resolution;
    // The textures wrap the engine's frame buffers, which later frames
    // overwrite in place.
    const frame = engine.frame(engine.snapshot.endAt, 1);
    this.heightTex = dataTexture(frame.heightmap, res, RedFormat);
    this.volTex = dataTexture(frame.volatilityMap, res, RGFormat);
    // res − 1 segments → one vertex per heightmap sample.
    this.geometry = new PlaneGeometry(
      TERRAIN_SIZE,
      TERRAIN_SIZE,
      res - 1,
      res - 1,
    ).rotateX(-Math.PI / 2);
    this.material = new ShaderMaterial({
      vertexShader: terrainVertexShader,
      fragmentShader: terrainFragmentShader,
      uniforms: {
        uHeightmap: { value: this.heightTex },
        uVolatilityMap: { value: this.volTex },
        uRes: { value: res },
        uSize: { value: TERRAIN_SIZE },
        uMaxHeight: { value: MAX_HEIGHT },
        uExaggeration: { value: 1 },
        uSeaFloor: { value: SEA_FLOOR },
        uWaterLevel: { value: 0 },
        uLightDir: { value: new Vector3(...LIGHT_DIR) },
        uSiltDeep: { value: new Color("#0f172a") },
        uSilt: { value: new Color("#1e293b") },
        uSand: { value: new Color("#64748b") },
        uGranite: { value: new Color("#94a3b8") },
        uSnow: { value: new Color("#e2e8f0") },
        uBasalt: { value: new Color("#334155") },
        uAmber: { value: new Color("#f59e0b") },
        uSheen: { value: new Color("#bae6fd") },
        uFog: { value: new Color(SCENE_BG) },
        uFogNear: { value: FOG_NEAR },
        uFogFar: { value: FOG_FAR },
      },
    });
    this.apply(initial);
  }

  /** Recomputes the heightmap only when time or λ changed. */
  apply(s: Pick<ErosionState, "u" | "params">) {
    const { decayPerDay, waterLevel, verticalExaggeration } = s.params;
    if (s.u !== this.lastU || decayPerDay !== this.lastDecay) {
      this.lastU = s.u;
      this.lastDecay = decayPerDay;
      this.engine.frame(timeAt(this.engine.snapshot, s.u), decayPerDay);
      this.heightTex.needsUpdate = true;
      this.volTex.needsUpdate = true;
    }
    this.material.uniforms.uWaterLevel.value = waterLevel;
    this.material.uniforms.uExaggeration.value =
      verticalExaggeration * this.engine.relief;
  }

  dispose() {
    this.geometry.dispose();
    this.material.dispose();
    this.heightTex.dispose();
    this.volTex.dispose();
  }
}

export class WaterResources {
  readonly material = new ShaderMaterial({
    vertexShader: waterVertexShader,
    fragmentShader: waterFragmentShader,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new Color("#0284c7") },
      uGlint: { value: new Color("#7dd3fc") },
      uOpacity: { value: 0.35 },
      uLightDir: { value: new Vector3(...LIGHT_DIR) },
      uFog: { value: new Color(SCENE_BG) },
      uFogNear: { value: FOG_NEAR },
      uFogFar: { value: FOG_FAR },
    },
  });

  tick(dt: number) {
    this.material.uniforms.uTime.value += dt;
  }

  dispose() {
    this.material.dispose();
  }
}
