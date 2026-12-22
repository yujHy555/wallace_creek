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
uniform vec3 uRippleOrigin;
uniform float uRippleAge;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec4 wp = world * vec4(position, 1.0);
  // Fine delicate surface undulation so water interacts smoothly along banks without vertical clipping!
  float wave =
    sin(wp.x * 0.85 + uTime * 1.65) * 0.016 +
    cos(wp.z * 0.78 - uTime * 1.35) * 0.016 +
    sin((wp.x + wp.z) * 1.4 + uTime * 2.1) * 0.008;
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
uniform vec3 uRippleOrigin;
uniform float uRippleAge;
uniform sampler2D uShoreTex;
uniform vec2 uShoreMinXZ;
uniform vec2 uShoreSizeXZ;
uniform float uHasShoreMap;

varying vec3 vWorldPos;
varying vec2 vUv;

// Smooth procedural hash & crisp multi-scale stylized Voronoi water caustics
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
  // === 1. FINE, INTRICATE MULTI-SCALE STYLIZED CREEK TEXTURE (2.6x finer & richer detail!) ===
  vec2 flowUv1 = vWorldPos.xz * 0.58 + vec2(uTime * 0.26, uTime * 0.44);
  vec2 flowUv2 = vWorldPos.xz * 0.96 + vec2(-uTime * 0.22, uTime * 0.34);
  vec2 microUv = vWorldPos.xz * 1.95 + vec2(uTime * 0.32, -uTime * 0.28);

  float cell1 = voronoiCaustics(flowUv1, uTime * 1.05);
  float cell2 = voronoiCaustics(flowUv2, uTime * 0.92);
  float microWave = valueNoise(microUv) * 0.6 + valueNoise(microUv * 2.1 - uTime * 0.5) * 0.4;

  // Fine bright stylized web caustics + delicate secondary aquatic mesh + micro-shimmer
  float causticLine = 1.0 - smoothstep(0.018, 0.115, cell1);
  float fineCaustic = 1.0 - smoothstep(0.015, 0.105, cell2);
  float softRibbon = 1.0 - smoothstep(0.03, 0.22, cell2);

  // === 2. SHORELINE & BANK INTERACTION (Depth gradient + animated lapping white edge foam!) ===
  float shoreDist01 = 1.0; // 0 = touching bank/rock, 1 = open deep water
  float depth01 = 0.85;    // 0 = shallow bank edge, 1 = deep channel
  if (uHasShoreMap > 0.5) {
    vec2 sUv = clamp((vWorldPos.xz - uShoreMinXZ) / max(vec2(1.0), uShoreSizeXZ), vec2(0.002), vec2(0.998));
    vec4 shoreSample = texture2D(uShoreTex, sUv);
    depth01 = shoreSample.r;
    shoreDist01 = shoreSample.g;
  }

  // Flowing turquoise shallows near creek banks transitioning smoothly into rich alpine sapphire center!
  float band = 0.5 + 0.5 * sin(vWorldPos.x * 0.34 + vWorldPos.z * 0.42 + uTime * 1.15);
  float shallowMix = clamp((1.0 - depth01) * 0.72 + (1.0 - shoreDist01) * 0.38, 0.0, 1.0);
  vec3 channelCol = mix(uDeepColor, uShallowColor, 0.32 + 0.22 * band + 0.22 * softRibbon + 0.14 * microWave);
  vec3 edgeTurquoise = vec3(0.36, 0.89, 0.96);
  vec3 baseWater = mix(channelCol, edgeTurquoise, shallowMix * 0.68);

  // View-dependent Fresnel sky reflection + crisp animated micro-normals
  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  vec3 nrm = normalize(vec3(
    sin(vWorldPos.x * 1.35 + uTime * 2.2) * 0.065 + (cell1 - 0.28) * 0.11 + (microWave - 0.5) * 0.12,
    1.0,
    cos(vWorldPos.z * 1.28 - uTime * 1.9) * 0.065 + (cell2 - 0.28) * 0.11 + (microWave - 0.5) * 0.12
  ));
  float fresnel = pow(1.0 - max(dot(viewDir, nrm), 0.0), 3.2);
  vec3 skyTint = vec3(0.72, 0.94, 1.0);
  vec3 col = mix(baseWater, skyTint, fresnel * 0.32);

  // Layer fine crisp caustics (brighter in shallow water near banks, subtle in deep creek!)
  float causticVis = 0.30 + 0.26 * shallowMix;
  col = mix(col, uFoamColor, causticLine * causticVis + fineCaustic * 0.18 + microWave * 0.06);

  // === 3. CRISP ANIMATED WHITE SHORELINE FOAM LAPPING AGAINST EVERY BANK & BOULDER ===
  if (uHasShoreMap > 0.5) {
    float foamNoise = valueNoise(vWorldPos.xz * 1.45 + vec2(uTime * 0.35, -uTime * 0.25));
    float foamNoiseFine = valueNoise(vWorldPos.xz * 3.6 - vec2(uTime * 0.55, uTime * 0.42));
    float organicEdge = (foamNoise - 0.5) * 0.12 + (foamNoiseFine - 0.5) * 0.06;

    // 3a. Solid bright white contact foam hugging the exact bank / island / boulder waterline!
    float contactBand = 1.0 - smoothstep(0.03, 0.21, shoreDist01 + organicEdge);
    // 3b. Animated rhythmic lapping white foam wave surging gently toward the bank!
    float lapPhase = fract(shoreDist01 * 2.6 + uTime * 0.38 + foamNoise * 0.35);
    float lapRibbon = (1.0 - smoothstep(0.0, 0.14, abs(lapPhase - 0.45))) * (1.0 - smoothstep(0.14, 0.56, shoreDist01));
    // 3c. Crisp frothy bubble breakup along the trailing foam line
    float frothMask = smoothstep(0.32, 0.68, foamNoiseFine + (1.0 - shoreDist01) * 0.55);
    float totalShoreFoam = clamp(contactBand * 0.96 + lapRibbon * frothMask * 0.78, 0.0, 1.0);

    vec3 pureShoreWhite = vec3(0.95, 0.99, 1.0);
    col = mix(col, pureShoreWhite, totalShoreFoam * 0.92);
  }

  // === 4. EXPANDING CONCENTRIC BALL-IN-WATER SPLASH RIPPLE RINGS ===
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

  // Crisp animated sun micro-sparkle highlights
  vec3 sunL = normalize(-uSunDir);
  vec3 halfVec = normalize(sunL + viewDir);
  float spec = pow(max(dot(nrm, halfVec), 0.0), 110.0);
  float sparkle = smoothstep(0.32, 0.70, spec) * 0.82;
  col += vec3(1.0, 0.99, 0.92) * sparkle;

  // Match scene exponential alpine horizon fog cleanly
  float dist = length(uCameraPos - vWorldPos);
  float fogFactor = clamp(exp(-pow(dist * uFogDensity, 2.0)), 0.0, 1.0);
  col = mix(uFogColor, col, fogFactor);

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
  update: (timeSec: number, sunDir: Vector3, cameraPos: Vector3, fogColor?: Color3, fogDensity?: number) => void;
  dispose: () => void;
}

/**
 * Computes a fast GPU shore-depth & Euclidean bank-distance map across the creek bounds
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
      if (landY !== null && landY >= waterLevelY - 0.06) {
        isLand[idx] = 1;
        depthNorm[idx] = 0;
        distGrid[idx] = 0;
      } else {
        isLand[idx] = 0;
        const depthM = landY !== null ? Math.max(0, waterLevelY - landY) : 3.0;
        depthNorm[idx] = Math.min(1, depthM / 2.6);
        distGrid[idx] = INF;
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

  // Pack into smooth bilinear RGBA texture: R = depth01, G = shoreDist01 (0 at bank .. 1 at 3.8m offshore)
  const maxFoamBandM = 3.8;
  const rgba = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const d01 = Math.max(0, Math.min(1, depthNorm[i]));
    const s01 = Math.max(0, Math.min(1, distGrid[i] / maxFoamBandM));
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
  width: number,
  depth: number,
  subdivisions = 44,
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

  // Safe 1x1 fallback shore texture until baked shore map is attached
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
  mat.setColor3('uShallowColor', Color3.FromHexString('#34c6f2'));
  mat.setColor3('uDeepColor', Color3.FromHexString('#0d76b8'));
  mat.setColor3('uFoamColor', Color3.FromHexString('#e4fcff'));
  mat.setColor3('uFogColor', Color3.FromHexString('#8bd3fa'));
  mat.setFloat('uFogDensity', 0.00095);
  mat.setFloat('uTime', 0);
  mat.setVector3('uSunDir', new Vector3(0, -1, 0));
  mat.setVector3('uCameraPos', Vector3.Zero());
  mat.setVector3('uRippleOrigin', Vector3.Zero());
  mat.setFloat('uRippleAge', -1);
  mat.setTexture('uShoreTex', fallbackTex);
  mat.setVector2('uShoreMinXZ', new Vector2(center.x - width * 0.5, center.z - depth * 0.5));
  mat.setVector2('uShoreSizeXZ', new Vector2(width, depth));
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
    update: (timeSec: number, sunDir: Vector3, cameraPos: Vector3, fogColor?: Color3, fogDensity?: number) => {
      lastTimeSec = timeSec;
      mat.setFloat('uTime', timeSec);
      mat.setVector3('uSunDir', sunDir);
      mat.setVector3('uCameraPos', cameraPos);
      if (fogColor) mat.setColor3('uFogColor', fogColor);
      if (fogDensity !== undefined) mat.setFloat('uFogDensity', fogDensity);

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
