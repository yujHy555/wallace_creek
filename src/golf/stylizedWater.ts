import {
  Color3,
  Effect,
  Mesh,
  MeshBuilder,
  Scene,
  ShaderMaterial,
  StandardMaterial,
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
  // Subtle gentle surface undulation (keeps waterline stable near banks!)
  float wave = sin(wp.x * 0.42 + uTime * 1.45) * 0.025 + cos(wp.z * 0.38 - uTime * 1.15) * 0.025;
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

varying vec3 vWorldPos;
varying vec2 vUv;

// Smooth procedural hash & Voronoi-style stylized caustic pattern (AAA Zelda/Nintendo water feel!)
vec2 hash22(vec2 p) {
  p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
  return fract(sin(p) * 43758.5453);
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
      o = 0.5 + 0.42 * sin(time * 1.25 + 6.2831 * o);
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
  // Drift water smoothly downstream along the alpine creek!
  vec2 flowUv1 = vWorldPos.xz * 0.24 + vec2(uTime * 0.22, uTime * 0.34);
  vec2 flowUv2 = vWorldPos.xz * 0.16 + vec2(-uTime * 0.14, uTime * 0.26);

  float cell1 = voronoiCaustics(flowUv1, uTime);
  float cell2 = voronoiCaustics(flowUv2, uTime * 0.85);

  // Crisp stylized bright caustic ridges & soft secondary underwater glow
  float causticLine = 1.0 - smoothstep(0.02, 0.14, cell1);
  float softRibbon = 1.0 - smoothstep(0.04, 0.24, cell2);

  // Subtle flowing tonal bands across the creek
  float band = 0.5 + 0.5 * sin(vWorldPos.x * 0.12 + vWorldPos.z * 0.16 + uTime * 0.9);
  vec3 baseWater = mix(uDeepColor, uShallowColor, 0.38 + 0.28 * band + 0.22 * softRibbon);

  // View-dependent Fresnel sky reflection + sparkling stylized sun glints
  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  vec3 nrm = normalize(vec3(
    sin(vWorldPos.x * 0.55 + uTime * 1.8) * 0.08 + (cell1 - 0.3) * 0.12,
    1.0,
    cos(vWorldPos.z * 0.52 - uTime * 1.5) * 0.08 + (cell2 - 0.3) * 0.12
  ));
  float fresnel = pow(1.0 - max(dot(viewDir, nrm), 0.0), 3.0);
  vec3 skyTint = vec3(0.68, 0.92, 1.0);
  vec3 col = mix(baseWater, skyTint, fresnel * 0.35);

  // Add stylized bright crisp caustic lines
  col = mix(col, uFoamColor, causticLine * 0.42 + softRibbon * 0.12);

  // Expanding concentric stylized splash ripple rings when golf ball enters the water hazard!
  if (uRippleAge >= 0.0 && uRippleAge < 3.8) {
    float rDist = length(vWorldPos.xz - uRippleOrigin.xz);
    float fade = 1.0 - smoothstep(0.4, 3.8, uRippleAge);
    float ring1 = 1.0 - smoothstep(0.05, 0.24, abs(rDist - (0.35 + uRippleAge * 2.6)));
    float ring2 = 1.0 - smoothstep(0.05, 0.22, abs(rDist - max(0.0, (uRippleAge - 0.28) * 2.3)));
    float ring3 = 1.0 - smoothstep(0.04, 0.20, abs(rDist - max(0.0, (uRippleAge - 0.56) * 2.0)));
    float coreSplash = (1.0 - smoothstep(0.0, 0.85, rDist)) * (1.0 - smoothstep(0.0, 0.65, uRippleAge));
    float rippleFoam = clamp((ring1 + ring2 * 0.8 + ring3 * 0.6) * fade + coreSplash, 0.0, 1.0);
    col = mix(col, vec3(0.96, 1.0, 1.0), rippleFoam * 0.92);
  }

  // Crisp animated sun sparkle highlights
  vec3 sunL = normalize(-uSunDir);
  vec3 halfVec = normalize(sunL + viewDir);
  float spec = pow(max(dot(nrm, halfVec), 0.0), 96.0);
  float sparkle = smoothstep(0.35, 0.72, spec) * 0.75;
  col += vec3(1.0, 0.98, 0.90) * sparkle;

  // Match scene exponential alpine horizon fog cleanly
  float dist = length(uCameraPos - vWorldPos);
  float fogFactor = clamp(exp(-pow(dist * uFogDensity, 2.0)), 0.0, 1.0);
  col = mix(uFogColor, col, fogFactor);

  gl_FragColor = vec4(col, 1.0);
}
`;

export interface StylizedWaterRig {
  mesh: Mesh;
  triggerSplash: (worldPos: Vector3) => void;
  update: (timeSec: number, sunDir: Vector3, cameraPos: Vector3, fogColor?: Color3, fogDensity?: number) => void;
  dispose: () => void;
}

export function createStylizedWater(
  scene: Scene,
  center: Vector3,
  width: number,
  depth: number,
): StylizedWaterRig {
  Effect.ShadersStore['wallaceWaterVertexShader'] = WATER_VERTEX_SHADER;
  Effect.ShadersStore['wallaceWaterFragmentShader'] = WATER_FRAGMENT_SHADER;

  const mesh = MeshBuilder.CreateGround(
    'wallaceStylizedWater',
    { width, height: depth, subdivisions: 48 },
    scene,
  );
  mesh.position.copyFrom(center);
  mesh.isPickable = false;
  mesh.receiveShadows = false;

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
      ],
    },
  );
  mat.backFaceCulling = false;
  mat.setColor3('uShallowColor', Color3.FromHexString('#39ccf5'));
  mat.setColor3('uDeepColor', Color3.FromHexString('#1286c4'));
  mat.setColor3('uFoamColor', Color3.FromHexString('#d6f9ff'));
  mat.setColor3('uFogColor', Color3.FromHexString('#8bd3fa'));
  mat.setFloat('uFogDensity', 0.00095);
  mat.setFloat('uTime', 0);
  mat.setVector3('uSunDir', new Vector3(0, -1, 0));
  mat.setVector3('uCameraPos', Vector3.Zero());
  mat.setVector3('uRippleOrigin', Vector3.Zero());
  mat.setFloat('uRippleAge', -1);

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
      splashDropMat.dispose();
      for (const d of droplets) d.mesh.dispose();
      mat.dispose();
      mesh.dispose();
    },
  };
}
