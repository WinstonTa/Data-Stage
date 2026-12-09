/**
 * GLSL for the code terrain. Compiled by three's ShaderMaterial under WebGL2
 * (GLSL 3.00 ES), so texelFetch is available. Colours come in as linear
 * THREE.Color uniforms; `colorspace_fragment` converts the output to sRGB.
 */

/** Hash-based value noise, fBm and ridged fBm. */
const NOISE = /* glsl */ `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Smooth value noise in [0, 1].
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

// About [0, 1].
float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return s / 0.9375;
}

// Sharp creased ridges, about [0, 1]: the "crag" signal.
float ridged(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  float w = 1.0;
  for (int i = 0; i < 4; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    n *= n;
    s += a * n * w;
    w = clamp(n * 1.6, 0.0, 1.0);
    p = p * 2.1 + vec2(3.1, 1.3);
    a *= 0.5;
  }
  return s / 0.9375;
}
`;

export const terrainVertexShader = /* glsl */ `
uniform sampler2D uHeightmap;
uniform sampler2D uVolatilityMap;
uniform float uRes;
uniform float uSize;
uniform float uMaxHeight;
uniform float uExaggeration;
uniform float uSeaFloor;

varying vec3 vWorldPos;
varying float vVolatility;
varying float vRecency;

${NOISE}

void main() {
  // The plane has uRes − 1 segments, so every vertex lands on one sample.
  vec2 m = position.xz / uSize + 0.5;
  ivec2 px = ivec2(clamp(floor(m * (uRes - 1.0) + 0.5), 0.0, uRes - 1.0));
  float h = texelFetch(uHeightmap, px, 0).r;
  vec2 vr = texelFetch(uVolatilityMap, px, 0).rg;

  vec2 p = position.xz;
  float land = smoothstep(0.0, 0.12, h);
  // Volatile files tear into crags; everything else gets a light grain.
  // Zero-mean so crags roughen a peak rather than just lifting it; taller
  // volatile peaks tear harder.
  float crag = (ridged(p * 0.2) - 0.32) * pow(vr.x, 1.5) * (0.1 + 0.32 * h);
  float grain = (fbm(p * 0.3) - 0.5) * 0.04 * (0.4 + h);
  float seabed = (fbm(p * 0.2) - 0.5) * 0.012;
  float disp = land * (crag + grain) + (1.0 - land) * seabed;

  float y = (h + disp - uSeaFloor) * uMaxHeight * uExaggeration;
  vec4 world = modelMatrix * vec4(position.x, y, position.z, 1.0);
  vWorldPos = world.xyz;
  vVolatility = vr.x;
  vRecency = vr.y;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const terrainFragmentShader = /* glsl */ `
uniform vec3 uLightDir;
uniform float uWaterLevel;
uniform float uMaxHeight;
uniform float uExaggeration;
uniform float uSeaFloor;
uniform vec3 uSiltDeep;
uniform vec3 uSilt;
uniform vec3 uSand;
uniform vec3 uGranite;
uniform vec3 uSnow;
uniform vec3 uBasalt;
uniform vec3 uAmber;
uniform vec3 uSheen;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;

varying vec3 vWorldPos;
varying float vVolatility;
varying float vRecency;

${NOISE}

void main() {
  // Faceted normal from screen-space derivatives: crisp light on crags.
  vec3 n = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
  if (n.y < 0.0) n = -n;
  float slope = 1.0 - n.y;
  float hy = vWorldPos.y / (uMaxHeight * uExaggeration) + uSeaFloor;
  float w = uWaterLevel;
  float above = smoothstep(w - 0.004, w + 0.02, hy);

  // Silt below the water table, sandstone on the lowlands, granite higher up,
  // snow on smooth high plateaus.
  vec3 col = mix(uSiltDeep, uSilt, smoothstep(0.0, w, hy));
  col = mix(col, uSand, above);
  col = mix(col, uGranite, smoothstep(0.4, 0.66, hy));
  float calm = (1.0 - smoothstep(0.25, 0.5, vVolatility)) *
               (1.0 - smoothstep(0.2, 0.45, slope));
  col = mix(col, uSnow, smoothstep(0.74, 0.92, hy) * calm);
  // Exposed basalt on cliffs and on volatile ground.
  float rock = max(smoothstep(0.3, 0.62, slope),
                   smoothstep(0.35, 0.75, vVolatility)) * above;
  col = mix(col, uBasalt, rock * 0.9);

  float diff = max(dot(n, uLightDir), 0.0);
  float hemi = 0.5 + 0.5 * n.y;
  vec3 lit = col * (0.22 * hemi + 0.85 * diff);

  // Crystalline sheen on recently reinforced, stable high ground.
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 H = normalize(uLightDir + V);
  float spec = pow(max(dot(n, H), 0.0), 40.0) * vRecency *
               smoothstep(0.38, 0.62, hy) * (1.0 - vVolatility);
  lit += uSheen * spec * 0.5;

  // Glowing amber fault veins through volatile land.
  float vein = 1.0 - smoothstep(0.0, 0.045, abs(vnoise(vWorldPos.xz * 0.5) - 0.5));
  lit += uAmber * vein * smoothstep(0.45, 0.8, vVolatility) * above * 1.3;

  float d = length(cameraPosition - vWorldPos);
  lit = mix(lit, uFog, smoothstep(uFogNear, uFogFar, d));

  gl_FragColor = vec4(lit, 1.0);
  #include <colorspace_fragment>
}
`;

export const waterVertexShader = /* glsl */ `
varying vec3 vWorldPos;

void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const waterFragmentShader = /* glsl */ `
uniform float uTime;
uniform vec3 uColor;
uniform vec3 uGlint;
uniform float uOpacity;
uniform vec3 uLightDir;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;

varying vec3 vWorldPos;

// Gradient of one travelling sine wave a·sin(k·(d·p) + ω t).
vec2 wave(vec2 p, vec2 d, float k, float a, float omega) {
  return a * k * d * cos(dot(p, d) * k + uTime * omega);
}

void main() {
  vec2 p = vWorldPos.xz;
  vec2 g = wave(p, vec2(0.8, 0.6), 0.9, 0.06, 1.1)
         + wave(p, vec2(-0.5, 0.85), 1.7, 0.03, 1.6)
         + wave(p, vec2(0.95, -0.3), 3.1, 0.012, 2.3);
  vec3 n = normalize(vec3(-g.x, 1.0, -g.y));

  vec3 V = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 H = normalize(uLightDir + V);
  float spec = pow(max(dot(n, H), 0.0), 120.0);

  vec3 col = uColor * (0.55 + 0.45 * max(dot(n, uLightDir), 0.0)) +
             uGlint * spec * 0.8;
  float alpha = uOpacity + 0.35 * fresnel + spec * 0.5;

  // Coordinate grid every 10 world units (a tenth of the map).
  vec2 q = p / 10.0;
  vec2 gq = abs(fract(q - 0.5) - 0.5) / fwidth(q);
  float line = 1.0 - min(min(gq.x, gq.y), 1.0);
  col = mix(col, uGlint, line * 0.35);
  alpha = max(alpha, line * 0.28);

  float d = length(cameraPosition - vWorldPos);
  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, d));

  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.9));
  #include <colorspace_fragment>
}
`;
