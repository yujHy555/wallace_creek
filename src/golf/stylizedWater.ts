import {
  Color3,
  Effect,
  Mesh,
  MeshBuilder,
  RawTexture,
  Scene,
  ShaderMaterial,
  StandardMaterial,
  Texture,
  Vector2,
  Vector3,
} from '@babylonjs/core';

const WATER_VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform float uTime;
uniform vec3 uCameraPos;
uniform vec3 uRippleOrigin;
uniform float uRippleAge;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec4 wp = world * vec4(position, 1.0);
  // Attenuate vertical vertex displacement smoothly in the far ocean so the infinite horizon stays razor-clean!
  float distCam = length(uCameraPos.xz - wp.xz);
  float nearWaveMask = 1.0 - smoothstep(90.0, 260.0, distCam);

  float wave = (
    sin(wp.x * 0.85 + uTime * 1.65) * 0.016 +
    cos(wp.z * 0.78 - uTime * 1.35) * 0.016 +
    sin((wp.x + wp.z) * 1.4 + uTime * 2.1) * 0.008
  ) * nearWaveMask;

  if (uRippleAge >= 0.0 && uRippleAge < 3.6) {
    float distR = length(wp.xz - uRippleOrigin.xz);
    float front = uRippleAge * 2.8;
    float env = exp(-abs(distR - front) * 0.9) * exp(-uRippleAge * 0.85);
    wave += sin((distR - front) * 6.5) * 0.12 * env;
  }
  wp.y += wave;
  vWorldPos = wp.xyz;
  vUv = uv;
  gl_Position = worldViewProjection * vec4(position.x, position.y + wave, position.z, 1.0);
}
`;

const WATER_FRAGMENT_SHADER = `
precision highp float;

uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform vec3 uShallowColor;
uniform vec3 uDeepColor;
uniform vec3 uFoamColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uHorizonColor;
uniform vec3 uRippleOrigin;
uniform float uRippleAge;
uniform sampler2D uShoreTex;
uniform vec2 uShoreMinXZ;
uniform vec2 uShoreSizeXZ;
uniform float uHasShoreMap;

varying vec3 vWorldPos;
varying vec2 vUv;

vec2 hash22(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
}

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float voronoiCaustics(vec2 x, float time) {
  vec2 n = floor(x);
  vec2 f = fract(x);
  float md = 8.0;
  float md2 = 8.0;
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 g = vec2(float(i), float(j));
      vec2 o = hash22(n + g);
      o = 0.5 + 0.42 * sin(time * 1.45 + 6.2831 * o);
      vec2 r = g + o - f;
      float d = dot(r, r);
      if (d < md) {
        md2 = md;
        md = d;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }
  return sqrt(md2) - sqrt(md);
}

void main() {
  float camDist = length(uCameraPos - vWorldPos);
  vec3 viewDir = normalize(uCameraPos - vWorldPos);

  // === NEXT-GEN DISTANCE-ADAPTIVE LOD: Full detailed creek caustics near course, zero-alias serene sea to infinity! ===
  float nearDetailLod = 1.0 - smoothstep(95.0, 250.0, camDist);

  // Check if fragment lies inside the baked playable creek shoreline map
  vec2 shoreRel = (vWorldPos.xz - uShoreMinXZ) / max(vec2(1.0), uShoreSizeXZ);
  bool insideShoreBounds =
    uHasShoreMap > 0.5 &&
    shoreRel.x > 0.005 && shoreRel.x < 0.995 &&
    shoreRel.y > 0.005 && shoreRel.y < 0.995;

  float shoreDist01 = 1.0;
  float depth01 = 0.92;
  if (insideShoreBounds) {
    vec4 shoreSample = texture2D(uShoreTex, shoreRel);
    depth01 = shoreSample.r;
    shoreDist01 = shoreSample.g;
  }

  // Evaluate crisp fine Voronoi caustics ONLY within the near/mid LOD radius (huge mobile & desktop GPU win!)
  float causticLine = 0.0;
  float fineCaustic = 0.0;
  float softRibbon = 0.0;
  float microWave = 0.5;
  if (nearDetailLod > 0.01) {
    vec2 flowUv1 = vWorldPos.xz * 0.58 + vec2(uTime * 0.26, uTime * 0.44);
    vec2 flowUv2 = vWorldPos.xz * 0.96 + vec2(-uTime * 0.22, uTime * 0.34);
    vec2 microUv = vWorldPos.xz * 1.95 + vec2(uTime * 0.32, -uTime * 0.28);

    float cell1 = voronoiCaustics(flowUv1, uTime * 1.05);
    float cell2 = voronoiCaustics(flowUv2, uTime * 0.92);
    microWave = valueNoise(microUv) * 0.6 + valueNoise(microUv * 2.1 - uTime * 0.5) * 0.4;

    causticLine = (1.0 - smoothstep(0.018, 0.115, cell1)) * nearDetailLod;
    fineCaustic = (1.0 - smoothstep(0.015, 0.105, cell2)) * nearDetailLod;
    softRibbon = (1.0 - smoothstep(0.03, 0.22, cell2)) * nearDetailLod;
  }

  // Distant serene alpine ocean wave swells stretching smoothly toward infinity (zero aliasing!)
  float farSwell =
    0.5 +
    0.28 * sin(vWorldPos.x * 0.08 + vWorldPos.z * 0.14 + uTime * 0.85) +
    0.22 * cos(vWorldPos.x * 0.15 - vWorldPos.z * 0.09 + uTime * 0.62);
  float oceanMix = smoothstep(160.0, 460.0, camDist);

  // Near vivid turquoise-sapphire alpine creek -> rich deep cobalt-azure ocean around the island!
  float band = 0.5 + 0.5 * sin(vWorldPos.x * 0.34 + vWorldPos.z * 0.42 + uTime * 1.15);
  float shallowMix = clamp((1.0 - depth01) * 0.72 + (1.0 - shoreDist01) * 0.38, 0.0, 1.0);
  vec3 channelCol = mix(uDeepColor, uShallowColor, 0.26 + 0.18 * band + 0.20 * softRibbon + 0.10 * microWave);
  vec3 edgeTurquoise = vec3(0.24, 0.82, 0.94);
  vec3 creekWater = mix(channelCol, edgeTurquoise, shallowMix * 0.58);

  // Vivid deep sapphire-azure open sea close/mid around the island (stays rich blue until distant mountains!)
  vec3 distantSeaBase = mix(vec3(0.04, 0.34, 0.72), vec3(0.13, 0.50, 0.84), 0.30 + 0.45 * farSwell);
  vec3 baseWater = mix(creekWater, distantSeaBase, oceanMix);

  // Adaptive surface normal (intricate ripples near creek, wide calm sea swells in distance!)
  vec3 nrm = normalize(vec3(
    (sin(vWorldPos.x * 1.35 + uTime * 2.2) * 0.06 + (microWave - 0.5) * 0.14) * nearDetailLod +
      (farSwell - 0.5) * 0.06,
    1.0,
    (cos(vWorldPos.z * 1.28 - uTime * 1.9) * 0.06 + (microWave - 0.5) * 0.14) * nearDetailLod +
      cos(vWorldPos.z * 0.12 + uTime * 0.7) * 0.04
  ));

  float fresnel = pow(1.0 - max(dot(viewDir, nrm), 0.0), 4.0);
  vec3 skyReflectTint = mix(vec3(0.28, 0.70, 0.96), uHorizonColor, 0.18 + 0.58 * smoothstep(380.0, 920.0, camDist));
  vec3 col = mix(baseWater, skyReflectTint, clamp(fresnel * (0.16 + 0.22 * oceanMix), 0.0, 0.38));

  // Fine stylized caustics in the creek (fades cleanly before distant sea!)
  float causticVis = 0.28 + 0.26 * shallowMix;
  col = mix(col, uFoamColor, causticLine * causticVis + fineCaustic * 0.16);

  // === SILKY SMOOTH ANIMATED LAPPING COASTLINE WAVES HUGGING EVERY BANK, ISLAND & SEA ROCK ===
  if (insideShoreBounds && shoreDist01 < 0.96) {
    float foamNoise = valueNoise(vWorldPos.xz * 0.92 + vec2(uTime * 0.18, -uTime * 0.14));
    float foamNoiseMed = valueNoise(vWorldPos.xz * 2.15 - vec2(uTime * 0.28, uTime * 0.22));
    float foamNoiseFine = valueNoise(vWorldPos.xz * 4.6 + vec2(uTime * 0.36, -uTime * 0.31));

    // Gentle organic lapping tide motion so waves breathe & flow smoothly onto the land!
    float lapTide = sin(uTime * 1.18 + foamNoise * 4.8) * 0.026;
    float gentleWobble = (foamNoise - 0.5) * 0.042 + (foamNoiseMed - 0.5) * 0.020 + lapTide;
    float sEdge = max(0.0, shoreDist01 + gentleWobble);

    // Soft translucent shallow-water aqua glow right along the wet bank edge
    float shallowGlow = (1.0 - smoothstep(0.0, 0.48, sEdge)) * 0.34;
    col = mix(col, vec3(0.46, 0.90, 0.98), shallowGlow);

    // 1. Delicate organic lacy waterline kiss right where water meets terrain (NO chunky blocky strip!)
    float laceBreakup = smoothstep(0.18, 0.78, foamNoiseMed * 0.58 + foamNoiseFine * 0.42 + (1.0 - smoothstep(0.0, 0.12, sEdge)) * 0.35);
    float primaryKiss = (1.0 - smoothstep(0.014, 0.068, sEdge)) * (0.55 + 0.45 * laceBreakup);

    // 2. Silky concentric lapping wave ribbons gliding smoothly inward toward the bank & dissolving cleanly!
    float waveEnvelope = smoothstep(0.03, 0.14, sEdge) * (1.0 - smoothstep(0.16, 0.86, sEdge));
    float ringPhase = fract(sEdge * 3.8 + uTime * 0.29 + foamNoise * 0.16);
    // Asymmetric wave profile: razor-smooth glowing crest leading toward shore + soft trailing surf wash
    float crestLead = 1.0 - smoothstep(0.0, 0.11, abs(ringPhase - 0.42));
    float surfTail = smoothstep(0.12, 0.42, ringPhase) * (1.0 - smoothstep(0.42, 0.68, ringPhase)) * 0.38;
    float waveMask = (crestLead * 0.82 + surfTail) * waveEnvelope * (0.56 + 0.44 * foamNoiseMed);

    // 3. Subtle shimmering outer ripple accent further out in the shallows
    float outerPos = 0.62 + sin(uTime * 1.05 + foamNoise * 3.2) * 0.032;
    float outerRipple =
      (1.0 - smoothstep(0.0, 0.065, abs(sEdge - outerPos))) *
      (0.24 + 0.26 * foamNoiseFine) *
      (1.0 - oceanMix * 0.55);

    float totalShoreWhite = clamp(primaryKiss * 0.86 + waveMask * 0.74 + outerRipple * 0.42, 0.0, 0.92);
    // Soft luminous seafoam tint (slightly aqua-tinted in softer wash, pure crisp white only at wave crests!)
    vec3 foamTint = mix(vec3(0.84, 0.97, 1.0), vec3(0.99, 0.998, 1.0), smoothstep(0.35, 0.82, totalShoreWhite));
    col = mix(col, foamTint, totalShoreWhite);
  }

  // === EXPANDING CONCENTRIC BALL-IN-WATER SPLASH RIPPLE RINGS ===
  if (uRippleAge >= 0.0 && uRippleAge < 3.8) {
    float rDist = length(vWorldPos.xz - uRippleOrigin.xz);
    float fade = 1.0 - smoothstep(0.4, 3.8, uRippleAge);
    float ring1 = 1.0 - smoothstep(0.05, 0.24, abs(rDist - (0.35 + uRippleAge * 2.6)));
    float ring2 = 1.0 - smoothstep(0.05, 0.22, abs(rDist - max(0.0, (uRippleAge - 0.28) * 2.3)));
    float ring3 = 1.0 - smoothstep(0.04, 0.20, abs(rDist - max(0.0, (uRippleAge - 0.56) * 2.0)));
    float coreSplash = (1.0 - smoothstep(0.0, 0.85, rDist)) * (1.0 - smoothstep(0.0, 0.65, uRippleAge));
    float rippleFoam = clamp((ring1 + ring2 * 0.8 + ring3 * 0.6) * fade + coreSplash, 0.0, 1.0);
    col = mix(col, vec3(0.97, 1.0, 1.0), rippleFoam * 0.94);
  }

  // Crisp animated sunlit water glints (softer broad shimmer across the infinite sea!)
  vec3 sunL = normalize(-uSunDir);
  vec3 halfVec = normalize(sunL + viewDir);
  float spec = pow(max(dot(nrm, halfVec), 0.0), mix(110.0, 42.0, oceanMix));
  float sparkle = smoothstep(0.32, 0.72, spec) * (0.78 - 0.35 * oceanMix);
  col += vec3(1.0, 0.98, 0.90) * sparkle;

  // === SEAMLESS INFINITE HORIZON ATMOSPHERIC BLEND (Starts fading whiter ONLY out by the distant mountains!) ===
  float horizonFade = smoothstep(420.0, 1280.0, camDist);
  col = mix(col, uHorizonColor, clamp(horizonFade * 0.95, 0.0, 0.98));

  // Optional Dev Zone exponential alpine fog
  if (uFogDensity > 0.0001) {
    float fogFactor = clamp(exp(-pow(camDist * uFogDensity, 2.0)), 0.0, 1.0);
    col = mix(uFogColor, col, fogFactor);
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

export interface WaterShoreMapConfig {
  texture: RawTexture;
  minX: number;
  minZ: number;
  sizeX: number;
  sizeZ: number;
}

export interface StylizedWaterRig {
  mesh: Mesh;
  setShoreMap: (cfg: WaterShoreMapConfig) => void;
  triggerSplash: (worldPos: Vector3) => void;
  update: (
    timeSec: number,
    sunDir: Vector3,
    cameraPos: Vector3,
    fogColor?: Color3,
    fogDensity?: number,
    horizonColor?: Color3,
  ) => void;
  dispose: () => void;
}

/**
 * Computes a fast GPU shore-depth & Euclidean bank-distance map across the playable creek bounds
 * so animated white foam hugs EVERY bank curve, island edge, and river boulder with zero runtime raycasts!
 */
export function bakeWaterShoreMap(
  scene: Scene,
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  waterLevelY: number,
  sampleLandHeightY: (x: number, z: number) => number | null,
  resolution = 128,
): WaterShoreMapConfig {
  const N = resolution;
  const sizeX = Math.max(1, maxX - minX);
  const sizeZ = Math.max(1, maxZ - minZ);
  const stepX = sizeX / (N - 1);
  const stepZ = sizeZ / (N - 1);
  const cellM = (stepX + stepZ) * 0.5;

  const isLand = new Uint8Array(N * N);
  const depthNorm = new Float32Array(N * N);
  const distGrid = new Float32Array(N * N);
  const INF = 1e6;

  for (let iz = 0; iz < N; iz++) {
    const z = minZ + iz * stepZ;
    for (let ix = 0; ix < N; ix++) {
      const x = minX + ix * stepX;
      const idx = iz * N + ix;
      const landY = sampleLandHeightY(x, z);
      if (landY !== null && landY >= waterLevelY - 0.03) {
        isLand[idx] = 1;
        depthNorm[idx] = 0;
        distGrid[idx] = 0;
      } else {
        isLand[idx] = 0;
        const depthM = landY !== null ? Math.max(0, waterLevelY - landY) : 3.2;
        depthNorm[idx] = Math.min(1, depthM / 2.6);
        // Sub-texel continuous shore distance seed for gentle sloped banks (eliminates binary stair-stepping!)
        distGrid[idx] = landY !== null && depthM < 0.85 ? depthM * 1.35 : INF;
      }
    }
  }

  // Fast 2-pass Chamfer distance transform in metres to nearest bank / boulder / island shore!
  const diagM = cellM * 1.4142;
  for (let iz = 0; iz < N; iz++) {
    for (let ix = 0; ix < N; ix++) {
      const idx = iz * N + ix;
      let d = distGrid[idx];
      if (d === 0) continue;
      if (ix > 0) d = Math.min(d, distGrid[idx - 1] + cellM);
      if (iz > 0) d = Math.min(d, distGrid[idx - N] + cellM);
      if (ix > 0 && iz > 0) d = Math.min(d, distGrid[idx - N - 1] + diagM);
      if (ix < N - 1 && iz > 0) d = Math.min(d, distGrid[idx - N + 1] + diagM);
      distGrid[idx] = d;
    }
  }
  for (let iz = N - 1; iz >= 0; iz--) {
    for (let ix = N - 1; ix >= 0; ix--) {
      const idx = iz * N + ix;
      let d = distGrid[idx];
      if (d === 0) continue;
      if (ix < N - 1) d = Math.min(d, distGrid[idx + 1] + cellM);
      if (iz < N - 1) d = Math.min(d, distGrid[idx + N] + cellM);
      if (ix < N - 1 && iz < N - 1) d = Math.min(d, distGrid[idx + N + 1] + diagM);
      if (ix > 0 && iz < N - 1) d = Math.min(d, distGrid[idx + N - 1] + diagM);
      distGrid[idx] = d;
    }
  }

  // 2-pass separable Gaussian blur ([1, 2, 1] / 4) on distance & depth fields right at load time (<1.5ms CPU, 0 runtime cost!)
  // Eliminates 100% of grid stair-stepping so shoreline waves curve silky-smoothly around EVERY bank & rock!
  const maxFoamBandM = 5.2;
  const distNorm = new Float32Array(N * N);
  const tmpBuf = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) {
    distNorm[i] = Math.max(0, Math.min(1, distGrid[i] / maxFoamBandM));
  }
  const smoothField = (field: Float32Array, passes: number) => {
    for (let pass = 0; pass < passes; pass++) {
      // Horizontal pass
      for (let iz = 0; iz < N; iz++) {
        const row = iz * N;
        for (let ix = 0; ix < N; ix++) {
          const l = ix > 0 ? field[row + ix - 1] : field[row + ix];
          const c = field[row + ix];
          const r = ix < N - 1 ? field[row + ix + 1] : field[row + ix];
          tmpBuf[row + ix] = (l + c * 2 + r) * 0.25;
        }
      }
      // Vertical pass
      for (let iz = 0; iz < N; iz++) {
        const row = iz * N;
        const rowU = iz > 0 ? (iz - 1) * N : row;
        const rowD = iz < N - 1 ? (iz + 1) * N : row;
        for (let ix = 0; ix < N; ix++) {
          field[row + ix] = (tmpBuf[rowU + ix] + tmpBuf[row + ix] * 2 + tmpBuf[rowD + ix]) * 0.25;
        }
      }
    }
  };
  smoothField(distNorm, 2);
  smoothField(depthNorm, 2);

  // Pack into silky bilinear RGBA texture: R = depth01, G = shoreDist01 (0 at bank/rock .. 1 at 5.2m offshore!)
  const rgba = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const d01 = Math.max(0, Math.min(1, depthNorm[i]));
    const s01 = Math.max(0, Math.min(1, distNorm[i]));
    const o = i * 4;
    rgba[o] = Math.round(d01 * 255);
    rgba[o + 1] = Math.round(s01 * 255);
    rgba[o + 2] = isLand[i] ? 255 : 0;
    rgba[o + 3] = 255;
  }

  const texture = RawTexture.CreateRGBATexture(
    rgba,
    N,
    N,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  texture.wrapU = Texture.CLAMP_ADDRESSMODE;
  texture.wrapV = Texture.CLAMP_ADDRESSMODE;

  return { texture, minX, minZ, sizeX, sizeZ };
}

export function createStylizedWater(
  scene: Scene,
  center: Vector3,
  width = 2400,
  depth = 2400,
  subdivisions = 40,
): StylizedWaterRig {
  Effect.ShadersStore['wallaceWaterVertexShader'] = WATER_VERTEX_SHADER;
  Effect.ShadersStore['wallaceWaterFragmentShader'] = WATER_FRAGMENT_SHADER;

  const mesh = MeshBuilder.CreateGround(
    'wallaceStylizedWater',
    { width, height: depth, subdivisions },
    scene,
  );
  mesh.position.copyFrom(center);
  mesh.isPickable = false;
  mesh.receiveShadows = false;

  const fallbackTex = RawTexture.CreateRGBATexture(
    new Uint8Array([220, 255, 0, 255]),
    1,
    1,
    scene,
    false,
    false,
    Texture.BILINEAR_SAMPLINGMODE,
  );
  let activeShoreTex: RawTexture | null = null;

  const mat = new ShaderMaterial(
    'wallaceStylizedWaterMat',
    scene,
    { vertex: 'wallaceWater', fragment: 'wallaceWater' },
    {
      attributes: ['position', 'uv'],
      uniforms: [
        'world',
        'worldViewProjection',
        'uTime',
        'uSunDir',
        'uCameraPos',
        'uShallowColor',
        'uDeepColor',
        'uFoamColor',
        'uFogColor',
        'uFogDensity',
        'uHorizonColor',
        'uRippleOrigin',
        'uRippleAge',
        'uShoreMinXZ',
        'uShoreSizeXZ',
        'uHasShoreMap',
      ],
      samplers: ['uShoreTex'],
    },
  );
  mat.backFaceCulling = false;
  mat.setColor3('uShallowColor', Color3.FromHexString('#26b4e8'));
  mat.setColor3('uDeepColor', Color3.FromHexString('#0b62b0'));
  mat.setColor3('uFoamColor', Color3.FromHexString('#e8fcff'));
  mat.setColor3('uFogColor', Color3.FromHexString('#d6e5f0'));
  mat.setColor3('uHorizonColor', Color3.FromHexString('#dce7ef'));
  mat.setFloat('uFogDensity', 0);
  mat.setFloat('uTime', 0);
  mat.setVector3('uSunDir', new Vector3(0, -1, 0));
  mat.setVector3('uCameraPos', Vector3.Zero());
  mat.setVector3('uRippleOrigin', Vector3.Zero());
  mat.setFloat('uRippleAge', -1);
  mat.setTexture('uShoreTex', fallbackTex);
  mat.setVector2('uShoreMinXZ', new Vector2(center.x - 100, center.z - 120));
  mat.setVector2('uShoreSizeXZ', new Vector2(200, 240));
  mat.setFloat('uHasShoreMap', 0);

  mesh.material = mat;

  // 3D stylized splash plume droplets bursting upward at the exact impact spot!
  let splashStartTime = -100;
  let lastTimeSec = 0;
  const splashOrigin = Vector3.Zero();
  const dropletCount = 14;
  const splashDropMat = new StandardMaterial('wallaceSplashDropMat', scene);
  splashDropMat.emissiveColor = Color3.FromHexString('#e8fbff');
  splashDropMat.diffuseColor = Color3.FromHexString('#b5f0ff');
  splashDropMat.disableLighting = true;
  splashDropMat.alpha = 0.92;

  const droplets: Array<{ mesh: Mesh; vel: Vector3 }> = [];
  for (let i = 0; i < dropletCount; i++) {
    const d = MeshBuilder.CreateSphere(`splashDrop_${i}`, { diameter: 0.14 + (i % 3) * 0.06, segments: 6 }, scene);
    d.material = splashDropMat;
    d.isVisible = false;
    d.isPickable = false;
    droplets.push({ mesh: d, vel: Vector3.Zero() });
  }

  return {
    mesh,
    setShoreMap: (cfg: WaterShoreMapConfig) => {
      if (activeShoreTex) activeShoreTex.dispose();
      activeShoreTex = cfg.texture;
      mat.setTexture('uShoreTex', cfg.texture);
      mat.setVector2('uShoreMinXZ', new Vector2(cfg.minX, cfg.minZ));
      mat.setVector2('uShoreSizeXZ', new Vector2(cfg.sizeX, cfg.sizeZ));
      mat.setFloat('uHasShoreMap', 1.0);
    },
    triggerSplash: (worldPos: Vector3) => {
      splashOrigin.set(worldPos.x, center.y + 0.05, worldPos.z);
      splashStartTime = lastTimeSec;
      mat.setVector3('uRippleOrigin', splashOrigin);
      mat.setFloat('uRippleAge', 0);
      for (let i = 0; i < droplets.length; i++) {
        const ang = (i / droplets.length) * Math.PI * 2 + (i % 2) * 0.25;
        const speedR = 0.7 + (i % 4) * 0.45;
        const speedY = 2.8 + (i % 5) * 0.65;
        droplets[i].vel.set(Math.cos(ang) * speedR, speedY, Math.sin(ang) * speedR);
        droplets[i].mesh.position.copyFrom(splashOrigin);
        droplets[i].mesh.scaling.setAll(1);
        droplets[i].mesh.isVisible = true;
      }
    },
    update: (
      timeSec: number,
      sunDir: Vector3,
      cameraPos: Vector3,
      fogColor?: Color3,
      fogDensity?: number,
      horizonColor?: Color3,
    ) => {
      lastTimeSec = timeSec;
      mat.setFloat('uTime', timeSec);
      mat.setVector3('uSunDir', sunDir);
      mat.setVector3('uCameraPos', cameraPos);
      if (fogColor) mat.setColor3('uFogColor', fogColor);
      if (fogDensity !== undefined) mat.setFloat('uFogDensity', fogDensity);
      if (horizonColor) mat.setColor3('uHorizonColor', horizonColor);

      const age = timeSec - splashStartTime;
      if (age >= 0 && age < 3.9) {
        mat.setFloat('uRippleAge', age);
        for (let i = 0; i < droplets.length; i++) {
          const drop = droplets[i];
          if (age < 1.15) {
            const x = splashOrigin.x + drop.vel.x * age;
            const y = splashOrigin.y + drop.vel.y * age - 4.905 * age * age;
            const z = splashOrigin.z + drop.vel.z * age;
            if (y >= center.y - 0.15) {
              drop.mesh.position.set(x, y, z);
              drop.mesh.scaling.setAll(Math.max(0.15, 1 - age * 0.75));
              drop.mesh.isVisible = true;
            } else {
              drop.mesh.isVisible = false;
            }
          } else {
            drop.mesh.isVisible = false;
          }
        }
      } else {
        mat.setFloat('uRippleAge', -1);
      }
    },
    dispose: () => {
      if (activeShoreTex) activeShoreTex.dispose();
      fallbackTex.dispose();
      splashDropMat.dispose();
      for (const d of droplets) d.mesh.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}
