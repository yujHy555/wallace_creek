import {
  Color3,
  DynamicTexture,
  Effect,
  Engine,
  Matrix,
  Mesh,
  MeshBuilder,
  Quaternion,
  Scene,
  ShaderMaterial,
  StandardMaterial,
  Vector3,
} from '@babylonjs/core';
import type { GolfClub } from './clubs';
import type { SurfaceType } from './courseManifest';

const DIVOT_VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec3 normal;
attribute vec2 uv;

uniform mat4 world;
uniform mat4 worldViewProjection;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vWorldTangent;
varying vec3 vWorldBitangent;

void main() {
  vUv = uv;
  vec4 wp = world * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize((world * vec4(normal, 0.0)).xyz);
  // Local +X maps to U (across divot width), local +Z maps to V (along swing path)
  vWorldTangent = normalize((world * vec4(1.0, 0.0, 0.0, 0.0)).xyz);
  vWorldBitangent = normalize((world * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  gl_Position = worldViewProjection * vec4(position, 1.0);
}
`;

const DIVOT_FRAGMENT_SHADER = `
precision highp float;

uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform vec3 uRimColor;
uniform vec3 uSoilColor;
uniform vec3 uRootColor;
uniform float uSeed;
uniform float uMode; // 0.0 = turf divot, 1.0 = bunker sand blast trench, 2.0 = green pitch mark
uniform float uReveal; // 0..1 fast carve reveal
uniform float uFade; // 1..0 smooth fade-out (used for 5s green pitch mark)

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec3 vWorldTangent;
varying vec3 vWorldBitangent;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345) + uSeed * 17.31);
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = p * 2.13 + vec2(13.7, 7.3);
    a *= 0.5;
  }
  return v;
}

// Evaluates organic golf divot signed cavity depth [0 = surface, 1 = deepest soil trough]
float divotDepth(vec2 uv) {
  // Center coordinates: x in [-1, 1] width, y in [-1, 1] along swing direction (-1 = entry heel, +1 = exit toe)
  vec2 p = uv * 2.0 - 1.0;

  // Authentic PGA Tour beaver-pelt dollar-bill profile OR circular green ball pitch mark!
  float d;
  float sweepMask = 1.0;
  float scoop = 1.0;
  if (uMode > 1.5) {
    // === GREEN BALL PITCH MARK ===
    // Compact slightly-elongated ball crater shifted slightly backward with raised forward turf lip!
    vec2 q = vec2(p.x * 1.15, (p.y + 0.08) * 1.05);
    float edgeNoise = (fbm(uv * vec2(12.0, 12.0)) - 0.5) * 0.28;
    d = length(q) + edgeNoise;
    scoop = 0.82 + 0.18 * clamp(-p.y, -1.0, 1.0);
  } else {
    // Club sweep reveal progressively opens from heel (-1) to toe (+1)
    float revealEdge = mix(-1.15, 1.15, uReveal);
    sweepMask = 1.0 - smoothstep(revealEdge - 0.25, revealEdge, p.y);
    float widthProfile = 0.52 + 0.14 * sin((p.y + 1.0) * 1.57) - 0.10 * max(0.0, p.y);
    vec2 q = vec2(p.x / max(0.22, widthProfile), p.y * 1.18);
    float edgeNoise = (fbm(uv * vec2(10.0, 14.0)) - 0.5) * 0.42;
    float fineTear = (noise2(uv * vec2(26.0, 36.0)) - 0.5) * 0.14;
    float capY = clamp(q.y, -0.46, 0.48);
    d = length(vec2(q.x, q.y - capY)) + edgeNoise + fineTear;
    scoop = 0.72 + 0.28 * sin(clamp((p.y + 0.85) * 1.8, 0.0, 3.14159));
  }

  // Sharp inner cavity wall with realistic turf thickness lip
  float cavity = (1.0 - smoothstep(0.32, 0.72, d)) * sweepMask;
  return clamp(cavity * scoop, 0.0, 1.0);
}

void main() {
  vec3 toCam = uCameraPos - vWorldPos;
  vec3 V = length(toCam) > 1e-4 ? normalize(toCam) : vec3(0.0, 1.0, 0.0);
  vec3 T = length(vWorldTangent) > 1e-4 ? normalize(vWorldTangent) : vec3(1.0, 0.0, 0.0);
  vec3 B = length(vWorldBitangent) > 1e-4 ? normalize(vWorldBitangent) : vec3(0.0, 0.0, 1.0);
  vec3 N = length(vWorldNormal) > 1e-4 ? normalize(vWorldNormal) : vec3(0.0, 1.0, 0.0);

  // Fast 2-step Parallax Occlusion Cavity Depth (cuts fragment ALU >2x -> zero GPU TDR on close-ups!)
  vec3 viewTS = vec3(dot(V, T), dot(V, B), max(0.26, abs(dot(V, N))));
  float parallaxScale = uMode > 0.5 ? 0.085 : 0.075;
  vec2 pStep = (viewTS.xy / viewTS.z) * (parallaxScale * 0.5);

  vec2 pUv = vUv;
  float h0 = divotDepth(pUv);
  pUv -= pStep * h0 * 0.65;
  float h1 = divotDepth(pUv);
  pUv -= pStep * h1 * 0.65;
  float finalDepth = divotDepth(pUv);

  // Outer frayed rim mask (subtle displaced grass collar around the cavity)
  float outerMask = smoothstep(0.03, 0.16, finalDepth);
  if (outerMask < 0.01) discard;

  // Estimate inner cavity wall normal via 2-tap forward differences for crisp directional sun lighting!
  float eps = 0.025;
  float dX = (divotDepth(pUv + vec2(eps, 0.0)) - finalDepth) * 2.0;
  float dY = (divotDepth(pUv + vec2(0.0, eps)) - finalDepth) * 2.0;
  float wallSlope = uMode > 0.5 ? 2.4 : 3.1;
  vec3 cavCand = N - T * (dX * wallSlope) - B * (dY * wallSlope);
  vec3 cavNormal = length(cavCand) > 1e-4 ? normalize(cavCand) : N;

  vec3 sunL = length(uSunDir) > 1e-4 ? normalize(-uSunDir) : vec3(0.0, 1.0, 0.0);
  float ndl = clamp(dot(cavNormal, sunL), 0.0, 1.0);
  // Cavity ambient occlusion: deeper center & undercut near-rim are naturally darker
  float cavAO = mix(1.0, 0.42, smoothstep(0.12, 0.82, finalDepth));

  float grain = fbm(pUv * vec2(22.0, 30.0));
  float micro = noise2(pUv * vec2(58.0, 68.0));

  vec3 col;
  if (uMode > 1.5) {
    // === GREEN BALL PITCH MARK ===
    // Bruised bentgrass rim & raised forward turf lip with recessed dark-soil ball indentation!
    float bruiseRim = smoothstep(0.08, 0.35, finalDepth) * (1.0 - smoothstep(0.40, 0.72, finalDepth));
    float soilCore = smoothstep(0.32, 0.72, finalDepth);
    vec3 bruisedGrass = uRimColor * (0.68 + 0.25 * grain);
    vec3 richSoil = mix(uSoilColor * 0.75, uSoilColor * 1.15, grain) + (micro - 0.5) * 0.05;
    col = mix(bruisedGrass, uRootColor * 0.85, bruiseRim * 0.48);
    col = mix(col, richSoil, soilCore);
    float light = (0.46 + 0.70 * ndl) * cavAO;
    col *= light;
  } else if (uMode > 0.5) {
    // === BUNKER SAND BLAST TRENCH ===
    // Bright heaped sand lip transitioning into deeper shadowed golden-tan scoop trench
    vec3 sandBright = uRimColor * (0.95 + 0.14 * grain);
    vec3 sandDeep = uSoilColor * (0.82 + 0.22 * grain + 0.08 * micro);
    col = mix(sandBright, sandDeep, smoothstep(0.14, 0.68, finalDepth));
    float light = (0.48 + 0.68 * ndl) * mix(1.0, 0.62, finalDepth * 0.7);
    col *= light;
  } else {
    // === NEXT-GEN PGA TOUR TURF DIVOT ===
    // Torn grass rim -> pale tan exposed grass roots -> rich moist dark topsoil floor!
    float rootBand = smoothstep(0.10, 0.34, finalDepth) * (1.0 - smoothstep(0.42, 0.72, finalDepth));
    float soilCore = smoothstep(0.28, 0.68, finalDepth);

    // Fine torn grass fibers overhanging the rim
    float fibers = smoothstep(0.42, 0.78, noise2(pUv * vec2(34.0, 52.0)));
    vec3 tornRim = mix(uRimColor * 0.76, uRootColor * 1.15, fibers * 0.55);
    vec3 richSoil = mix(uSoilColor * 0.72, uSoilColor * 1.18, grain) + (micro - 0.5) * 0.06;
    // Scattered fine pale roots inside the soil bed
    float rootSpecks = smoothstep(0.72, 0.88, noise2(pUv * vec2(44.0, 44.0)));
    richSoil = mix(richSoil, uRootColor, rootSpecks * 0.38);

    col = mix(tornRim, uRootColor * 0.92, rootBand * 0.55);
    col = mix(col, richSoil, soilCore);

    // Directional sun + cavity wall rim shading + moist topsoil micro-sheen
    float light = (0.44 + 0.74 * ndl) * cavAO;
    col *= light;
  }

  // Smooth feathered edge blend onto existing terrain mesh + smooth fade-out for pitch marks
  float alpha = smoothstep(0.03, 0.22, finalDepth) * 0.96 * uFade;
  gl_FragColor = vec4(col, alpha);
}
`;

interface CarvedDivotEntry {
  mesh: Mesh;
  mat: ShaderMaterial;
  age: number;
  /** Optional auto-expire duration in seconds (e.g. 5.0s for green pitch marks) */
  maxAgeSec: number | null;
}

interface BurstParticle {
  mesh: Mesh;
  vel: Vector3;
  rotVel: Vector3;
  age: number;
  maxAge: number;
  gravity: number;
  drag: number;
  baseScale: Vector3;
  isMist: boolean;
  active: boolean;
}

const MAX_CARVED_DIVOTS = 18;

export class TurfImpactFxSystem {
  private scene: Scene;
  private divots: CarvedDivotEntry[] = [];
  private particles: BurstParticle[] = [];

  // Shared pooled materials (zero per-shot shader compilation!)
  private turfBladeMat: StandardMaterial;
  private soilClumpMat: StandardMaterial;
  private sodPeltMat: StandardMaterial;
  private sandGrainMat: StandardMaterial;
  private sandBrightMat: StandardMaterial;
  private sandMistMat: StandardMaterial;
  private mistTex: DynamicTexture;

  constructor(scene: Scene) {
    this.scene = scene;

    if (!Effect.ShadersStore['wallaceDivotVertexShader']) {
      Effect.ShadersStore['wallaceDivotVertexShader'] = DIVOT_VERTEX_SHADER;
      Effect.ShadersStore['wallaceDivotFragmentShader'] = DIVOT_FRAGMENT_SHADER;
    }

    // Shared crisp stylized-PBR materials for flying turf/dirt/sand chunks
    this.turfBladeMat = new StandardMaterial('fxTurfBladeMat', scene);
    this.turfBladeMat.diffuseColor = Color3.FromHexString('#74bd24');
    this.turfBladeMat.specularColor = new Color3(0.08, 0.1, 0.04);

    this.soilClumpMat = new StandardMaterial('fxSoilClumpMat', scene);
    this.soilClumpMat.diffuseColor = Color3.FromHexString('#4a321b');
    this.soilClumpMat.specularColor = new Color3(0.06, 0.04, 0.02);

    this.sodPeltMat = new StandardMaterial('fxSodPeltMat', scene);
    this.sodPeltMat.diffuseColor = Color3.FromHexString('#5a4b21');
    this.sodPeltMat.specularColor = new Color3(0.05, 0.05, 0.03);

    this.sandGrainMat = new StandardMaterial('fxSandGrainMat', scene);
    this.sandGrainMat.diffuseColor = Color3.FromHexString('#e8d198');
    this.sandGrainMat.emissiveColor = Color3.FromHexString('#4a3e20');
    this.sandGrainMat.specularColor = new Color3(0.18, 0.16, 0.1);

    this.sandBrightMat = new StandardMaterial('fxSandBrightMat', scene);
    this.sandBrightMat.diffuseColor = Color3.FromHexString('#f7e8bd');
    this.sandBrightMat.emissiveColor = Color3.FromHexString('#594c2c');
    this.sandBrightMat.specularColor = new Color3(0.22, 0.2, 0.14);

    // Soft radial sand dust puff texture
    const mistTex = new DynamicTexture('fxSandMistTex', 128, scene, true);
    const mCtx = mistTex.getContext() as unknown as CanvasRenderingContext2D;
    const g = mCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
    g.addColorStop(0, 'rgba(246,228,176,0.72)');
    g.addColorStop(0.45, 'rgba(232,206,148,0.36)');
    g.addColorStop(1, 'rgba(218,190,130,0)');
    mCtx.fillStyle = g;
    mCtx.fillRect(0, 0, 128, 128);
    mistTex.hasAlpha = true;
    mistTex.update();
    this.mistTex = mistTex;

    this.sandMistMat = new StandardMaterial('fxSandMistMat', scene);
    this.sandMistMat.diffuseTexture = mistTex;
    this.sandMistMat.opacityTexture = mistTex;
    this.sandMistMat.emissiveColor = Color3.FromHexString('#bda56c');
    this.sandMistMat.specularColor = Color3.Black();
    this.sandMistMat.disableDepthWrite = true;
    this.sandMistMat.backFaceCulling = false;
    this.sandMistMat.alphaMode = Engine.ALPHA_COMBINE;

    // Pre-allocate pooled particles so impact shots NEVER stutter!
    // 1) Main tumbling 3D sod beaver-pelt slab (index 0)
    const sodMesh = MeshBuilder.CreateBox('fxSodPelt', { width: 0.11, height: 0.024, depth: 0.22 }, scene);
    sodMesh.material = this.sodPeltMat;
    sodMesh.isVisible = false;
    sodMesh.isPickable = false;
    this.particles.push(this.makeParticle(sodMesh, new Vector3(1, 1, 1), false));

    // 2) 18 grass blades & soil clumps (indices 1..18)
    for (let i = 0; i < 18; i++) {
      const isBlade = i % 2 === 0;
      const m = isBlade
        ? MeshBuilder.CreateBox(`fxGrassBlade_${i}`, { width: 0.022, height: 0.012, depth: 0.068 }, scene)
        : MeshBuilder.CreateSphere(`fxSoilCrumble_${i}`, { diameter: 0.036 + (i % 3) * 0.014, segments: 5 }, scene);
      m.material = isBlade ? this.turfBladeMat : this.soilClumpMat;
      m.isVisible = false;
      m.isPickable = false;
      this.particles.push(this.makeParticle(m, new Vector3(1, 1, 1), false));
    }

    // 3) 40 fine bunker sand grain particles (smaller than water droplets!)
    for (let i = 0; i < 40; i++) {
      const diam = 0.02 + (i % 4) * 0.008; // 2.0cm .. 4.4cm crisp fine sand particles!
      const m = MeshBuilder.CreateSphere(`fxSandGrain_${i}`, { diameter: diam, segments: 4 }, scene);
      m.material = i % 3 === 0 ? this.sandBrightMat : this.sandGrainMat;
      m.isVisible = false;
      m.isPickable = false;
      this.particles.push(this.makeParticle(m, new Vector3(1, 1, 1), false));
    }

    // 4) 10 soft expanding golden sand-dust mist billboards
    for (let i = 0; i < 10; i++) {
      const m = MeshBuilder.CreatePlane(`fxSandMist_${i}`, { size: 0.34 }, scene);
      m.billboardMode = Mesh.BILLBOARDMODE_ALL;
      m.material = this.sandMistMat;
      m.isVisible = false;
      m.isPickable = false;
      this.particles.push(this.makeParticle(m, new Vector3(1, 1, 1), true));
    }
  }

  private makeParticle(mesh: Mesh, baseScale: Vector3, isMist: boolean): BurstParticle {
    return {
      mesh,
      vel: Vector3.Zero(),
      rotVel: Vector3.Zero(),
      age: 0,
      maxAge: 1,
      gravity: 9.81,
      drag: 0.8,
      baseScale,
      isMist,
      active: false,
    };
  }

  /**
   * Triggers either a Next-Gen Parallax Shader Divot + Flying Sod/Grass Burst (on tee, fairway, fringe, rough)
   * OR a Bunker Sand Explosion + Sand Crater (in bunkers). Never scars the putting green or putter shots!
   */
  public triggerShotImpact(
    groundPos: Vector3,
    groundNormal: Vector3,
    aimDirXZ: Vector3,
    surface: SurfaceType,
    club: GolfClub,
    power01: number,
    sunDir: Vector3,
    cameraPos: Vector3,
  ): void {
    // Putting green & putter shots NEVER carve divots or sand blasts!
    if (surface === 'green' || club.category === 'putter' || surface === 'water' || surface === 'bridge' || surface === 'rock') {
      return;
    }

    const fwd = new Vector3(aimDirXZ.x, 0, aimDirXZ.z);
    if (fwd.lengthSquared() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();

    if (surface === 'bunker') {
      this.spawnCarvedMark(groundPos, groundNormal, fwd, surface, club, power01, sunDir, cameraPos, true);
      this.spawnBunkerSandExplosion(groundPos, fwd, power01, 1.0);
      return;
    }

    // All turf shots (tee, fairway, fringe, rough): carve realistic next-gen parallax divot + fly sod & grass!
    this.spawnCarvedMark(groundPos, groundNormal, fwd, surface, club, power01, sunDir, cameraPos, false);
    this.spawnTurfDivotBurst(groundPos, fwd, surface, club, power01);
  }

  /**
   * Spawns a realistic Next-Gen Parallax Green Pitch Mark (ball mark) when a ball lands on the
   * putting green from >= 50m out — automatically fades out and disappears after 5 seconds!
   */
  public triggerGreenPitchMark(
    groundPos: Vector3,
    groundNormal: Vector3,
    incomingDirXZ: Vector3,
    sunDir: Vector3,
    cameraPos: Vector3,
  ): void {
    const fwd = new Vector3(incomingDirXZ.x, 0, incomingDirXZ.z);
    if (fwd.lengthSquared() < 1e-4) fwd.set(0, 0, -1);
    fwd.normalize();

    const size = 0.16; // Realistic ~16cm total decal containing ~8-9cm golf ball indentation + bruised lip
    const mesh = MeshBuilder.CreateGround(
      `wallacePitchMark_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      { width: size, height: size * 1.25, subdivisions: 2 },
      this.scene,
    );
    mesh.isPickable = false;
    mesh.receiveShadows = false;

    const up = groundNormal.lengthSquared() > 0.01 ? groundNormal.clone().normalize() : Vector3.Up();
    const right = Vector3.Cross(up, fwd);
    if (right.lengthSquared() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    const alignedFwd = Vector3.Cross(right, up).normalize();

    const rotMat = Matrix.Identity();
    rotMat.setRowFromFloats(0, right.x, right.y, right.z, 0);
    rotMat.setRowFromFloats(1, up.x, up.y, up.z, 0);
    rotMat.setRowFromFloats(2, alignedFwd.x, alignedFwd.y, alignedFwd.z, 0);
    mesh.rotationQuaternion = Quaternion.FromRotationMatrix(rotMat);

    mesh.position.set(
      groundPos.x + up.x * 0.012,
      groundPos.y + up.y * 0.012,
      groundPos.z + up.z * 0.012,
    );

    const mat = new ShaderMaterial(
      `wallacePitchMarkMat_${Date.now()}`,
      this.scene,
      { vertex: 'wallaceDivot', fragment: 'wallaceDivot' },
      {
        attributes: ['position', 'normal', 'uv'],
        uniforms: [
          'world',
          'worldViewProjection',
          'uSunDir',
          'uCameraPos',
          'uRimColor',
          'uSoilColor',
          'uRootColor',
          'uSeed',
          'uMode',
          'uReveal',
          'uFade',
        ],
        needAlphaBlending: true,
      },
    );
    mat.backFaceCulling = false;
    mat.zOffset = -2.5;
    mat.alphaMode = Engine.ALPHA_COMBINE;
    mat.setVector3('uSunDir', sunDir);
    mat.setVector3('uCameraPos', cameraPos);
    mat.setColor3('uRimColor', Color3.FromHexString('#5da31e'));
    mat.setColor3('uSoilColor', Color3.FromHexString('#362211'));
    mat.setColor3('uRootColor', Color3.FromHexString('#877142'));
    mat.setFloat('uSeed', Math.random() * 100);
    mat.setFloat('uMode', 2.0);
    mat.setFloat('uReveal', 1.0);
    mat.setFloat('uFade', 1.0);
    mesh.material = mat;

    // Auto-disappears smoothly at 5.0 seconds, capped strictly at MAX_CARVED_DIVOTS!
    this.divots.push({ mesh, mat, age: 0, maxAgeSec: 5.0 });
    while (this.divots.length > MAX_CARVED_DIVOTS) {
      const old = this.divots.shift();
      old?.mesh.dispose();
      old?.mat.dispose();
    }

    // Subtle 6-fleck micro green grass pop right at pitch-mark impact!
    this.turfBladeMat.diffuseColor = Color3.FromHexString('#6eb826');
    for (let i = 1; i <= 6; i++) {
      const p = this.particles[i];
      if (!p) continue;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.48 + Math.random() * 0.25;
      p.gravity = 9.81;
      p.drag = 2.0;
      p.mesh.isVisible = true;
      p.mesh.position.set(groundPos.x, groundPos.y + 0.03, groundPos.z);
      p.baseScale.set(0.55, 0.55, 0.55);
      p.mesh.scaling.copyFrom(p.baseScale);
      const ang = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
      p.vel.set(Math.cos(ang) * (0.9 + Math.random() * 0.8), 1.4 + Math.random() * 1.1, Math.sin(ang) * (0.9 + Math.random() * 0.8));
      p.rotVel.set(8, 10, 6);
    }
  }

  /**
   * Smaller golden sand splash puff when a flying golf ball lands inside a bunker!
   */
  public triggerBunkerLandingPuff(worldPos: Vector3, speedMs: number): void {
    const safeSpd = Number.isFinite(speedMs) ? speedMs : 8;
    const scale = Math.max(0.35, Math.min(0.85, safeSpd / 24));
    const ang = Math.random() * Math.PI * 2;
    const randDir = new Vector3(Math.cos(ang), 0, Math.sin(ang));
    this.spawnBunkerSandExplosion(worldPos, randDir, scale, 0.55);
  }

  private spawnCarvedMark(
    groundPos: Vector3,
    groundNormal: Vector3,
    fwdXZ: Vector3,
    surface: SurfaceType,
    club: GolfClub,
    power01: number,
    sunDir: Vector3,
    cameraPos: Vector3,
    isBunker: boolean,
  ): void {
    // Size scales realistically by club: wedges & short irons take deep crisp dollar-bill divots; driver takes subtle scuff!
    const safePower = Number.isFinite(power01) ? Math.max(0.1, Math.min(1.1, power01)) : 0.8;
    const pScale = 0.72 + Math.min(1, safePower) * 0.36;
    let width = 0.18;
    let length = 0.44;
    if (isBunker) {
      width = 0.34 * pScale;
      length = 0.62 * pScale;
    } else if (club.category === 'wedge') {
      width = 0.21 * pScale;
      length = 0.54 * pScale;
    } else if (club.category === 'iron') {
      width = 0.19 * pScale;
      length = 0.48 * pScale;
    } else if (club.category === 'wood') {
      width = 0.16 * pScale;
      length = 0.34 * pScale;
    } else {
      // Driver: subtle clean turf brush scuff
      width = 0.14 * pScale;
      length = 0.24 * pScale;
    }

    const mesh = MeshBuilder.CreateGround(
      `wallaceDivot_${Date.now()}_${Math.floor(Math.random() * 999)}`,
      { width, height: length, subdivisions: 2 },
      this.scene,
    );
    mesh.isPickable = false;
    mesh.receiveShadows = false;

    // Align cleanly to exact terrain slope normal & forward swing path!
    const up = groundNormal.lengthSquared() > 0.01 ? groundNormal.clone().normalize() : Vector3.Up();
    const right = Vector3.Cross(up, fwdXZ);
    if (right.lengthSquared() < 1e-4) right.set(1, 0, 0);
    right.normalize();
    const alignedFwd = Vector3.Cross(right, up).normalize();

    const rotMat = Matrix.Identity();
    rotMat.setRowFromFloats(0, right.x, right.y, right.z, 0);
    rotMat.setRowFromFloats(1, up.x, up.y, up.z, 0);
    rotMat.setRowFromFloats(2, alignedFwd.x, alignedFwd.y, alignedFwd.z, 0);
    mesh.rotationQuaternion = Quaternion.FromRotationMatrix(rotMat);

    // Position divot starting right at the ball and carving forward along the club sweep!
    const forwardShift = length * 0.34;
    mesh.position.set(
      groundPos.x + alignedFwd.x * forwardShift + up.x * 0.015,
      groundPos.y + alignedFwd.y * forwardShift + up.y * 0.015,
      groundPos.z + alignedFwd.z * forwardShift + up.z * 0.015,
    );

    const mat = new ShaderMaterial(
      `wallaceDivotMat_${this.divots.length}_${Date.now()}`,
      this.scene,
      { vertex: 'wallaceDivot', fragment: 'wallaceDivot' },
      {
        attributes: ['position', 'normal', 'uv'],
        uniforms: [
          'world',
          'worldViewProjection',
          'uSunDir',
          'uCameraPos',
          'uRimColor',
          'uSoilColor',
          'uRootColor',
          'uSeed',
          'uMode',
          'uReveal',
          'uFade',
        ],
        needAlphaBlending: true,
      },
    );
    mat.backFaceCulling = false;
    mat.zOffset = -2.5; // Eliminates any z-fighting with terrain triangles!
    mat.alphaMode = Engine.ALPHA_COMBINE;

    // Match rim color to the exact surface lie so torn grass blends seamlessly into the turf!
    const rimHex = isBunker
      ? '#f3e1b2'
      : surface === 'tee'
        ? '#cbc42b'
        : surface === 'fringe'
          ? '#65b324'
          : surface === 'rough'
            ? '#74a619'
            : '#7ec426';
    const soilHex = isBunker ? '#c29f61' : '#3d2714';
    const rootHex = isBunker ? '#e8d094' : '#967c46';

    mat.setVector3('uSunDir', sunDir);
    mat.setVector3('uCameraPos', cameraPos);
    mat.setColor3('uRimColor', Color3.FromHexString(rimHex));
    mat.setColor3('uSoilColor', Color3.FromHexString(soilHex));
    mat.setColor3('uRootColor', Color3.FromHexString(rootHex));
    mat.setFloat('uSeed', Math.random() * 100);
    mat.setFloat('uMode', isBunker ? 1.0 : 0.0);
    mat.setFloat('uReveal', 0.08);
    mat.setFloat('uFade', 1.0);
    mesh.material = mat;

    // Auto-fade cleanly after 5.0 seconds (matching green pitch marks!)
    this.divots.push({ mesh, mat, age: 0, maxAgeSec: 5.0 });
    while (this.divots.length > MAX_CARVED_DIVOTS) {
      const old = this.divots.shift();
      old?.mesh.dispose();
      old?.mat.dispose();
    }
  }

  private spawnTurfDivotBurst(
    origin: Vector3,
    fwdXZ: Vector3,
    surface: SurfaceType,
    club: GolfClub,
    power01: number,
  ): void {
    const right = Vector3.Cross(Vector3.Up(), fwdXZ).normalize();
    const pMult = 0.65 + Math.min(1, power01) * 0.6;
    const isWood = club.category === 'wood' || club.category === 'driver';

    // Update turf blade tint to match tee / rough / fringe seamlessly
    const bladeTint =
      surface === 'tee' ? '#c8c42a' : surface === 'fringe' ? '#64b822' : '#7cb51d';
    this.turfBladeMat.diffuseColor = Color3.FromHexString(bladeTint);
    this.sodPeltMat.diffuseColor = Color3.Lerp(
      Color3.FromHexString(bladeTint),
      Color3.FromHexString('#422c17'),
      0.55,
    );

    // 1) Main flying 3D Sod Beaver-Pelt chunk (for irons, wedges, hybrids!)
    const sod = this.particles[0];
    if (!isWood && sod) {
      sod.active = true;
      sod.age = 0;
      sod.maxAge = 1.45;
      sod.gravity = 9.81;
      sod.drag = 0.55;
      sod.mesh.isVisible = true;
      sod.mesh.position.set(origin.x + fwdXZ.x * 0.12, origin.y + 0.06, origin.z + fwdXZ.z * 0.12);
      const sodScale = club.category === 'wedge' ? 1.1 : 0.92;
      sod.baseScale.set(sodScale, sodScale, sodScale * (0.85 + Math.random() * 0.3));
      sod.mesh.scaling.copyFrom(sod.baseScale);
      sod.mesh.rotation.set(0.2, Math.atan2(fwdXZ.x, fwdXZ.z), 0);
      const speedF = (4.2 + Math.random() * 2.2) * pMult;
      const speedU = (3.4 + Math.random() * 1.4) * pMult;
      const side = (Math.random() - 0.5) * 1.1;
      sod.vel.set(
        fwdXZ.x * speedF + right.x * side,
        speedU,
        fwdXZ.z * speedF + right.z * side,
      );
      sod.rotVel.set(8 + Math.random() * 6, (Math.random() - 0.5) * 5, (Math.random() - 0.5) * 7);
    }

    // 2) 18 crisp flying grass blades & moist soil crumbles (indices 1..18)
    const count = isWood ? 10 : 18;
    for (let i = 1; i <= count; i++) {
      const p = this.particles[i];
      if (!p) continue;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.85 + Math.random() * 0.65;
      p.gravity = 9.81;
      p.drag = i % 2 === 0 ? 1.8 : 0.7; // Grass blades catch slightly more air than dirt crumbs!
      p.mesh.isVisible = true;
      const spreadX = (Math.random() - 0.5) * 0.22;
      const spreadF = Math.random() * 0.28;
      p.mesh.position.set(
        origin.x + fwdXZ.x * spreadF + right.x * spreadX,
        origin.y + 0.04 + Math.random() * 0.05,
        origin.z + fwdXZ.z * spreadF + right.z * spreadX,
      );
      const sc = 0.75 + Math.random() * 0.75;
      p.baseScale.set(sc, sc, sc);
      p.mesh.scaling.copyFrom(p.baseScale);
      const spF = (2.8 + Math.random() * 4.8) * pMult;
      const spU = (2.2 + Math.random() * 3.4) * pMult;
      const spSide = (Math.random() - 0.5) * 2.6 * pMult;
      p.vel.set(
        fwdXZ.x * spF + right.x * spSide,
        spU,
        fwdXZ.z * spF + right.z * spSide,
      );
      p.rotVel.set(
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
        (Math.random() - 0.5) * 14,
      );
    }
  }

  private spawnBunkerSandExplosion(
    origin: Vector3,
    fwdXZ: Vector3,
    power01: number,
    intensity: number,
  ): void {
    const right = Vector3.Cross(Vector3.Up(), fwdXZ).normalize();
    const pMult = (0.58 + Math.min(1, power01) * 0.68) * intensity;

    // 40 fine golden sand particles (indices 19..58)
    const grainCount = Math.round(40 * Math.min(1, 0.55 + intensity * 0.45));
    for (let k = 0; k < grainCount; k++) {
      const p = this.particles[19 + k];
      if (!p) continue;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.9 + Math.random() * 0.75;
      p.gravity = 9.4;
      p.drag = 1.25 + Math.random() * 0.85;
      p.mesh.isVisible = true;
      const spreadSide = (Math.random() - 0.5) * 0.34;
      const spreadFwd = (Math.random() - 0.2) * 0.26;
      p.mesh.position.set(
        origin.x + fwdXZ.x * spreadFwd + right.x * spreadSide,
        origin.y + 0.04 + Math.random() * 0.06,
        origin.z + fwdXZ.z * spreadFwd + right.z * spreadSide,
      );
      const sc = (0.6 + Math.random() * 0.85) * (0.7 + intensity * 0.3);
      p.baseScale.set(sc, sc, sc);
      p.mesh.scaling.copyFrom(p.baseScale);

      // Sweeping upward fan spray like a real PGA bunker blast!
      const fanAngle = (Math.random() - 0.5) * 1.15;
      const spF = (2.2 + Math.random() * 5.6) * pMult;
      const spU = (2.6 + Math.random() * 4.4) * pMult;
      const vx = (fwdXZ.x * Math.cos(fanAngle) + right.x * Math.sin(fanAngle)) * spF;
      const vz = (fwdXZ.z * Math.cos(fanAngle) + right.z * Math.sin(fanAngle)) * spF;
      p.vel.set(vx, spU, vz);
      p.rotVel.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
    }

    // 10 soft expanding golden sand-dust mist puffs (indices 59..68)
    const mistCount = Math.round(10 * Math.min(1, 0.5 + intensity * 0.5));
    for (let k = 0; k < mistCount; k++) {
      const p = this.particles[59 + k];
      if (!p) continue;
      p.active = true;
      p.age = 0;
      p.maxAge = 0.85 + Math.random() * 0.55;
      p.gravity = 1.3;
      p.drag = 2.8;
      p.mesh.isVisible = true;
      p.mesh.visibility = 0.72 * intensity;
      const spreadSide = (Math.random() - 0.5) * 0.4;
      p.mesh.position.set(
        origin.x + fwdXZ.x * (0.1 + k * 0.04) + right.x * spreadSide,
        origin.y + 0.12 + Math.random() * 0.14,
        origin.z + fwdXZ.z * (0.1 + k * 0.04) + right.z * spreadSide,
      );
      const sc = (0.55 + Math.random() * 0.65) * intensity;
      p.baseScale.set(sc, sc, sc);
      p.mesh.scaling.copyFrom(p.baseScale);
      const spF = (1.6 + Math.random() * 3.0) * pMult;
      const spU = (1.2 + Math.random() * 2.1) * pMult;
      const spSide = (Math.random() - 0.5) * 1.8 * pMult;
      p.vel.set(fwdXZ.x * spF + right.x * spSide, spU, fwdXZ.z * spF + right.z * spSide);
    }
  }

  public update(dtRaw: number, sunDir: Vector3, cameraPos: Vector3, windVecXZ: Vector3): void {
    if (!Number.isFinite(dtRaw) || dtRaw <= 0) return;
    const dt = Math.min(0.1, dtRaw);
    // 1) Animate carved parallax divots & auto-fading 5s green pitch marks!
    for (let i = this.divots.length - 1; i >= 0; i--) {
      const d = this.divots[i];
      d.age += dt;
      if (d.maxAgeSec !== null && d.age >= d.maxAgeSec) {
        d.mesh.dispose();
        d.mat.dispose();
        this.divots.splice(i, 1);
        continue;
      }
      d.mat.setVector3('uSunDir', sunDir);
      d.mat.setVector3('uCameraPos', cameraPos);
      if (d.age < 0.16) {
        d.mat.setFloat('uReveal', Math.min(1.0, d.age / 0.095));
      } else if (d.age < 0.25) {
        d.mat.setFloat('uReveal', 1.0);
      }
      if (d.maxAgeSec !== null) {
        // Hold crisp until last 1.0s, then fade out smoothly to 0 at 5.0s!
        const remaining = d.maxAgeSec - d.age;
        const fade = remaining < 1.0 ? Math.max(0, remaining) : 1.0;
        d.mat.setFloat('uFade', fade);
      }
    }

    // 2) Step active turf / sod / bunker sand particles at zero-GC 100 FPS
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.isVisible = false;
        continue;
      }

      const lifeT = p.age / p.maxAge;
      const damp = Math.exp(-p.drag * dt);
      p.vel.x = p.vel.x * damp + windVecXZ.x * (p.isMist ? 0.85 : 0.22) * dt;
      p.vel.z = p.vel.z * damp + windVecXZ.z * (p.isMist ? 0.85 : 0.22) * dt;
      p.vel.y = p.vel.y * damp - p.gravity * dt;

      p.mesh.position.x += p.vel.x * dt;
      p.mesh.position.y += p.vel.y * dt;
      p.mesh.position.z += p.vel.z * dt;

      if (p.isMist) {
        const expand = 1.0 + lifeT * 2.6;
        p.mesh.scaling.set(
          p.baseScale.x * expand,
          p.baseScale.y * expand,
          p.baseScale.z * expand,
        );
        p.mesh.visibility = Math.max(0, (1 - lifeT) * (1 - lifeT) * 0.72);
      } else {
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
        const shrink = lifeT > 0.72 ? Math.max(0.05, 1 - (lifeT - 0.72) / 0.28) : 1.0;
        p.mesh.scaling.set(
          p.baseScale.x * shrink,
          p.baseScale.y * shrink,
          p.baseScale.z * shrink,
        );
      }
    }
  }

  public clearDivots(): void {
    for (const d of this.divots) {
      d.mesh.dispose();
      d.mat.dispose();
    }
    this.divots = [];
    for (const p of this.particles) {
      p.active = false;
      p.mesh.isVisible = false;
    }
  }

  public dispose(): void {
    this.clearDivots();
    for (const p of this.particles) {
      p.mesh.dispose();
    }
    this.particles = [];
    this.turfBladeMat.dispose();
    this.soilClumpMat.dispose();
    this.sodPeltMat.dispose();
    this.sandGrainMat.dispose();
    this.sandBrightMat.dispose();
    this.sandMistMat.dispose();
    this.mistTex.dispose();
  }
}
