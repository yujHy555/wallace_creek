import {
  AbstractMesh,
  Color3,
  MaterialDefines,
  MaterialPluginBase,
  Mesh,
  PBRMaterial,
  Scene,
  ShaderLanguage,
  Texture,
  UniformBuffer,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';

export type GreenMowPattern = 'stripes' | 'checkerboard' | 'diamond' | 'contour';

export interface GreenTurfSettings {
  pattern: GreenMowPattern;
  /** Width of a single mower pass in metres (0.8 .. 4.0) */
  stripeWidthM: number;
  /** World-space rotation angle of the mowing lines in degrees (0 .. 180) */
  mowAngleDeg: number;
  /** Contrast between alternating light/dark mowed passes (0 .. 1) */
  stripeContrast: number;
  /** Secondary perpendicular pass sheen blend (0 .. 1) */
  crossCutBlend: number;
  /** Softness of mower roller transition edge (0.02 .. 0.30) */
  edgeSoftness: number;
  /** Fine-cut bentgrass micro-blade grain density (0 .. 1) */
  bladeGrain: number;
  /** Directional mower-lay PBR normal tilt strength (0 .. 1) */
  sheenNormalStrength: number;
  /** Matte putting green / tee turf roughness (0.75 .. 1.0) */
  roughness: number;
  /** Sunlit bentgrass light stripe color */
  lightHex: string;
  /** Mowed-toward-viewer dark emerald stripe color */
  darkHex: string;
}

export interface FringeTurfSettings {
  /** World metres per PBR texture tile (0.6 .. 3.5) */
  tileMeters: number;
  /** Normal map depth strength (0 .. 2.0) */
  normalStrength: number;
  /** Base roughness multiplier (0.75 .. 1.0) */
  roughness: number;
  /** Ambient occlusion depth from fine grass crevices (0 .. 1.0) */
  aoStrength: number;
  /** Rich collar grass tint color */
  tintHex: string;
}

/** Crisp PGA Tour mowed putting green matching sunlit striped reference (matte, zero shine!) */
export const DEFAULT_GREEN_TURF: GreenTurfSettings = {
  pattern: 'stripes',
  stripeWidthM: 1.15,
  mowAngleDeg: 23,
  stripeContrast: 0.85,
  crossCutBlend: 0.08,
  edgeSoftness: 0.035,
  bladeGrain: 0.65,
  sheenNormalStrength: 0.45,
  roughness: 0.94,
  lightHex: '#92cf34',
  darkHex: '#56941b',
};

/** Manicured golden-chartreuse Inner Tee Box with crisp mowed mower passes (matte, zero shine!) */
export const DEFAULT_TEE_INNER_TURF: GreenTurfSettings = {
  pattern: 'stripes',
  stripeWidthM: 1.05,
  mowAngleDeg: 23,
  stripeContrast: 0.78,
  crossCutBlend: 0.06,
  edgeSoftness: 0.04,
  bladeGrain: 0.55,
  sheenNormalStrength: 0.25,
  roughness: 0.95,
  lightHex: '#d4ca38',
  darkHex: '#a3991e',
};

/** Manicured sunlit lime-meadow Outer Tee Box with wider mower passes (matte, zero shine!) */
export const DEFAULT_TEE_OUTER_TURF: GreenTurfSettings = {
  pattern: 'stripes',
  stripeWidthM: 1.45,
  mowAngleDeg: 23,
  stripeContrast: 0.72,
  crossCutBlend: 0.06,
  edgeSoftness: 0.045,
  bladeGrain: 0.58,
  sheenNormalStrength: 0.25,
  roughness: 0.95,
  lightHex: '#aad02c',
  darkHex: '#7da317',
};

export const DEFAULT_FRINGE_TURF: FringeTurfSettings = {
  tileMeters: 1.05,
  normalStrength: 0.95,
  roughness: 0.96,
  aoStrength: 0.55,
  tintHex: '#6eb826',
};

export interface GreenTurfPreset {
  id: string;
  label: string;
  settings: GreenTurfSettings;
}

export const GREEN_TURF_PRESETS: GreenTurfPreset[] = [
  {
    id: 'pga_augusta',
    label: 'PGA Augusta',
    settings: { ...DEFAULT_GREEN_TURF },
  },
  {
    id: 'tour_checker',
    label: 'Tour Checker',
    settings: {
      pattern: 'checkerboard',
      stripeWidthM: 1.45,
      mowAngleDeg: 23,
      stripeContrast: 0.88,
      crossCutBlend: 0.95,
      edgeSoftness: 0.035,
      bladeGrain: 0.65,
      sheenNormalStrength: 0.48,
      roughness: 0.94,
      lightHex: '#94d436',
      darkHex: '#508e18',
    },
  },
  {
    id: 'links_diamond',
    label: 'Links Diamond',
    settings: {
      pattern: 'diamond',
      stripeWidthM: 1.4,
      mowAngleDeg: 45,
      stripeContrast: 0.85,
      crossCutBlend: 0.9,
      edgeSoftness: 0.04,
      bladeGrain: 0.7,
      sheenNormalStrength: 0.42,
      roughness: 0.95,
      lightHex: '#7ec434',
      darkHex: '#428318',
    },
  },
  {
    id: 'morning_velvet',
    label: 'Morning Velvet',
    settings: {
      pattern: 'stripes',
      stripeWidthM: 1.05,
      mowAngleDeg: 18,
      stripeContrast: 0.9,
      crossCutBlend: 0.12,
      edgeSoftness: 0.03,
      bladeGrain: 0.58,
      sheenNormalStrength: 0.55,
      roughness: 0.88,
      lightHex: '#98dc3c',
      darkHex: '#4b8f19',
    },
  },
];

/**
 * Projects clean standalone World-Space Planar XZ UVs (1 UV unit = 1 metre, centered around
 * mesh centroid) onto glTF meshes for photographic PBR maps like the 1K Fringe grass!
 */
export function applyCleanWorldPlanarUVs(mesh: AbstractMesh, angleDeg: number): void {
  const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (!pos || pos.length < 3) return;

  if (mesh instanceof Mesh) {
    mesh.makeGeometryUnique();
    if (mesh.isVerticesDataPresent(VertexBuffer.TangentKind)) {
      mesh.removeVerticesData(VertexBuffer.TangentKind);
    }
    if (mesh.isVerticesDataPresent(VertexBuffer.UVKind)) {
      mesh.removeVerticesData(VertexBuffer.UVKind);
    }
    if (mesh.isVerticesDataPresent(VertexBuffer.UV2Kind)) {
      mesh.removeVerticesData(VertexBuffer.UV2Kind);
    }
  }

  const wasFrozen = mesh.isWorldMatrixFrozen;
  if (wasFrozen) mesh.unfreezeWorldMatrix();
  mesh.computeWorldMatrix(true);
  const wm = mesh.getWorldMatrix();

  const vertCount = pos.length / 3;
  const worldX = new Float32Array(vertCount);
  const worldZ = new Float32Array(vertCount);
  const tmp = Vector3.Zero();
  let sumX = 0;
  let sumZ = 0;

  for (let i = 0; i < vertCount; i++) {
    Vector3.TransformCoordinatesFromFloatsToRef(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], wm, tmp);
    worldX[i] = tmp.x;
    worldZ[i] = tmp.z;
    sumX += tmp.x;
    sumZ += tmp.z;
  }
  const cx = sumX / vertCount;
  const cz = sumZ / vertCount;

  const rad = (angleDeg * Math.PI) / 180;
  const cosA = Math.cos(rad);
  const sinA = Math.sin(rad);
  const uvs = new Float32Array(vertCount * 2);

  for (let i = 0; i < vertCount; i++) {
    const dx = worldX[i] - cx;
    const dz = worldZ[i] - cz;
    uvs[i * 2] = dx * cosA - dz * sinA;
    uvs[i * 2 + 1] = dx * sinA + dz * cosA;
  }

  if (mesh instanceof Mesh) {
    const engine = mesh.getScene().getEngine();
    const uvBuffer = new VertexBuffer(engine, uvs, VertexBuffer.UVKind, true, false, 2);
    mesh.setVerticesBuffer(uvBuffer);
  } else {
    mesh.setVerticesData(VertexBuffer.UVKind, uvs, true);
  }

  if (wasFrozen) mesh.freezeWorldMatrix();
}

function patternToFloat(p: GreenMowPattern): number {
  if (p === 'checkerboard') return 1.0;
  if (p === 'diamond') return 2.0;
  if (p === 'contour') return 3.0;
  return 0.0;
}

/**
 * True World-Space GPU PBR Material Plugin (`MaterialPluginBase`):
 * Evaluates razor-sharp, anti-aliased PGA Tour mower stripes, checkerboard, diamond, or contour patterns
 * directly from `vPositionW.xz` in the PBR fragment shader with fine bentgrass micro-grain & mower-lay
 * normal sheen — 100% immune to glTF UV quirks, ZERO mipmap blur, and 0.001ms live Dev Zone updates!
 */
class ParametricMownTurfPlugin extends MaterialPluginBase {
  public lightLinear = new Color3(0.3, 0.65, 0.04);
  public darkLinear = new Color3(0.09, 0.3, 0.01);
  public stripeWidthM = 1.15;
  public mowAngleRad = (23 * Math.PI) / 180;
  public stripeContrast = 0.85;
  public crossCutBlend = 0.08;
  public edgeSoftness = 0.035;
  public bladeGrain = 0.65;
  public sheenNormal = 0.45;
  public patternId = 0.0;

  constructor(material: PBRMaterial) {
    super(material, 'ParametricMownTurf', 200, { PARAM_MOWN_TURF: true }, true, true);
    this._enable(true);
  }

  public override getClassName(): string {
    return 'ParametricMownTurfPlugin';
  }

  public override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  public override prepareDefines(defines: MaterialDefines): void {
    defines['PARAM_MOWN_TURF'] = true;
  }

  public override getUniforms() {
    return {
      ubo: [
        { name: 'uTurfLightCol', size: 3, type: 'vec3' },
        { name: 'uTurfDarkCol', size: 3, type: 'vec3' },
        { name: 'uTurfParamsA', size: 4, type: 'vec4' }, // x=invTile, y=cosA, z=sinA, w=contrast
        { name: 'uTurfParamsB', size: 4, type: 'vec4' }, // x=crossCut, y=edgeSoft, z=grain, w=patternId
        { name: 'uTurfSheen', size: 1, type: 'float' },
      ],
      fragment: `
        #ifdef PARAM_MOWN_TURF
          uniform vec3 uTurfLightCol;
          uniform vec3 uTurfDarkCol;
          uniform vec4 uTurfParamsA;
          uniform vec4 uTurfParamsB;
          uniform float uTurfSheen;
        #endif
      `,
    };
  }

  public override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    const invTile = 1.0 / Math.max(0.6, this.stripeWidthM * 2.0);
    uniformBuffer.updateColor3('uTurfLightCol', this.lightLinear);
    uniformBuffer.updateColor3('uTurfDarkCol', this.darkLinear);
    uniformBuffer.updateFloat4(
      'uTurfParamsA',
      invTile,
      Math.cos(this.mowAngleRad),
      Math.sin(this.mowAngleRad),
      this.stripeContrast,
    );
    uniformBuffer.updateFloat4(
      'uTurfParamsB',
      this.crossCutBlend,
      this.edgeSoftness,
      this.bladeGrain,
      this.patternId,
    );
    uniformBuffer.updateFloat('uTurfSheen', this.sheenNormal);
  }

  public override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef PARAM_MOWN_TURF
          float mowHash21(vec2 p) {
            p = fract(p * vec2(234.34, 435.345));
            p += dot(p, p + 34.23);
            return fract(p.x * p.y);
          }

          float mowNoise2(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = mowHash21(i);
            float b = mowHash21(i + vec2(1.0, 0.0));
            float c = mowHash21(i + vec2(0.0, 1.0));
            float d = mowHash21(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }

          // Anti-aliased symmetric periodic square wave [0..1] for razor-neat mower stripes at any distance!
          float mowWaveAA(float coord, float soft) {
            float fw = max(0.002, fwidth(coord) * 1.15);
            float hs = clamp(max(soft * 0.5, fw), 0.004, 0.24);
            float f = fract(coord);
            float r1 = smoothstep(0.0, hs, f);
            float f1 = 1.0 - smoothstep(0.5 - hs, 0.5 + hs, f);
            float r2 = smoothstep(1.0 - hs, 1.0, f);
            return clamp(mix(0.5, 1.0, r1) * f1 + r2 * 0.5, 0.0, 1.0);
          }
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef PARAM_MOWN_TURF
          {
            float mInvTile = uTurfParamsA.x;
            float mCos = uTurfParamsA.y;
            float mSin = uTurfParamsA.z;
            float mContrast = uTurfParamsA.w;

            float mCross = uTurfParamsB.x;
            float mSoft = uTurfParamsB.y;
            float mGrain = uTurfParamsB.z;
            float mPat = uTurfParamsB.w;

            // Exact world-space metres rotated onto the mowing axis (100% straight, zero UV warping!)
            vec2 mRot = vec2(
              vPositionW.x * mCos - vPositionW.z * mSin,
              vPositionW.x * mSin + vPositionW.z * mCos
            );
            float mu = mRot.x * mInvTile;
            float mv = mRot.y * mInvTile;

            float wU = mowWaveAA(mu, mSoft);
            float wV = mowWaveAA(mv, mSoft);

            float passVal = wU;
            float tiltX = (wU - 0.5) * 2.0;
            float tiltY = (wV - 0.5) * 2.0 * mCross * 0.45;

            if (mPat > 2.5) {
              // Contour wave mowing
              float waveOff = sin(mv * 6.2831853) * 0.16;
              float wC = mowWaveAA(mu + waveOff, mSoft);
              passVal = clamp(mix(wC, wV, mCross * 0.25), 0.0, 1.0);
              tiltX = (wC - 0.5) * 2.0;
            } else if (mPat > 1.5) {
              // Diamond cross-cut mowing
              float d1 = mowWaveAA(mu + mv, mSoft);
              float d2 = mowWaveAA(mu - mv, mSoft);
              float xorD = d1 * (1.0 - d2) + (1.0 - d1) * d2;
              passVal = mix(d1, xorD, 0.25 + mCross * 0.75);
              tiltX = (d1 - 0.5) * 2.0;
              tiltY = (d2 - 0.5) * 2.0 * mCross;
            } else if (mPat > 0.5) {
              // Championship Checkerboard
              float xorC = wU * (1.0 - wV) + (1.0 - wU) * wV;
              passVal = mix(wU, xorC, 0.25 + mCross * 0.75);
              tiltY = (wV - 0.5) * 2.0 * mCross;
            } else {
              // Classic PGA Tour Parallel Stripes (matching sunlit mowed reference!)
              passVal = clamp(wU + (wV - 0.5) * mCross * 0.35, 0.0, 1.0);
            }

            // Apply live contrast cleanly around linear midpoint
            vec3 midCol = 0.5 * (uTurfLightCol + uTurfDarkCol);
            float cScale = 0.15 + mContrast * 1.15;
            vec3 cLight = max(vec3(0.01), midCol + (uTurfLightCol - midCol) * cScale);
            vec3 cDark  = max(vec3(0.01), midCol + (uTurfDarkCol  - midCol) * cScale);

            // Multi-scale crisp fine-cut bentgrass micro-blade grain + subtle organic turf variation
            float fineBlade = (mowNoise2(mRot * vec2(26.0, 11.0)) - 0.5) * 0.14 * mGrain;
            float microBlade = (mowNoise2(mRot * vec2(74.0, 42.0)) - 0.5) * 0.11 * mGrain;
            float macroPatch = (mowNoise2(mRot * 0.45) - 0.5) * 0.05 * (0.3 + mGrain * 0.7);
            float grainMod = 1.0 + fineBlade + microBlade + macroPatch;

            surfaceAlbedo = clamp(mix(cDark, cLight, passVal) * grainMod, vec3(0.01), vec3(1.0));

            // Subtle directional mower-lay normal tilt so alternating stripes catch diffuse sunlight authentically!
            vec3 mowT = vec3(mCos, 0.0, -mSin);
            vec3 mowB = vec3(mSin, 0.0,  mCos);
            float bladeJitter = (mowNoise2(mRot * 52.0) - 0.5) * 0.12 * mGrain;
            normalW = normalize(normalW + mowT * (tiltX * 0.14 * uTurfSheen + bladeJitter) + mowB * (tiltY * 0.10 * uTurfSheen));
          }
        #endif
      `,
    };
  }
}

export interface ParametricGreenRig {
  material: PBRMaterial;
  update: (settings: GreenTurfSettings) => void;
  dispose: () => void;
}

/**
 * Builds a live World-Space GPU Parametric Mown Turf PBR material (used on Putting Green,
 * Inner Tee Box, and Outer Tee Box!) with razor-sharp neat stripes and high matte roughness!
 */
export function createParametricGreenMaterial(
  scene: Scene,
  turfMeshes: AbstractMesh[],
  initial: GreenTurfSettings,
  tag = 'green',
): ParametricGreenRig {
  const mat = new PBRMaterial(`wallaceParametricTurfMat_${tag}`, scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.0;
  mat.roughness = Math.max(0.75, initial.roughness);
  mat.specularIntensity = 0.08;
  mat.environmentIntensity = 0.22;
  mat.backFaceCulling = true;
  mat.twoSidedLighting = false;

  const plugin = new ParametricMownTurfPlugin(mat);

  for (const m of turfMeshes) {
    m.material = mat;
  }

  const update = (cfg: GreenTurfSettings) => {
    Color3.FromHexString(cfg.lightHex).toLinearSpaceToRef(plugin.lightLinear);
    Color3.FromHexString(cfg.darkHex).toLinearSpaceToRef(plugin.darkLinear);
    plugin.stripeWidthM = cfg.stripeWidthM;
    plugin.mowAngleRad = (cfg.mowAngleDeg * Math.PI) / 180;
    plugin.stripeContrast = cfg.stripeContrast;
    plugin.crossCutBlend = cfg.crossCutBlend;
    plugin.edgeSoftness = cfg.edgeSoftness;
    plugin.bladeGrain = cfg.bladeGrain;
    plugin.sheenNormal = cfg.sheenNormalStrength;
    plugin.patternId = patternToFloat(cfg.pattern);
    mat.roughness = Math.max(0.75, Math.min(1.0, cfg.roughness));
  };

  update(initial);

  return {
    material: mat,
    update,
    dispose: () => {
      mat.dispose();
    },
  };
}

export interface RealisticFringeRig {
  material: PBRMaterial;
  update: (settings: FringeTurfSettings) => void;
  dispose: () => void;
}

/**
 * Builds a realistic matte fine/short golf fringe PBR material using real CC0 1K photographic
 * short-grass PBR maps (Albedo + OpenGL Normal + Roughness + Ambient Occlusion) mapped via
 * clean distortion-free world-space planar UVs!
 */
export function createRealisticFringeMaterial(
  scene: Scene,
  fringeMeshes: AbstractMesh[],
  initial: FringeTurfSettings,
): RealisticFringeRig {
  for (const m of fringeMeshes) {
    applyCleanWorldPlanarUVs(m, 23);
  }

  const mat = new PBRMaterial('wallaceRealisticFringePbrMat', scene);
  mat.metallic = 0.0;
  mat.roughness = Math.max(0.75, initial.roughness);
  mat.specularIntensity = 0.08;
  mat.environmentIntensity = 0.22;
  mat.backFaceCulling = true;
  mat.twoSidedLighting = false;

  const albedoTex = new Texture('/assets/textures/fringe/fringe_albedo.jpg', scene);
  const normalTex = new Texture('/assets/textures/fringe/fringe_normal.jpg', scene);
  const roughTex = new Texture('/assets/textures/fringe/fringe_roughness.jpg', scene);
  const aoTex = new Texture('/assets/textures/fringe/fringe_ao.jpg', scene);

  const allTex = [albedoTex, normalTex, roughTex, aoTex];
  for (const t of allTex) {
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
    t.coordinatesIndex = 0;
  }

  mat.albedoTexture = albedoTex;
  mat.bumpTexture = normalTex;
  mat.invertNormalMapX = false;
  mat.invertNormalMapY = false;

  mat.metallicTexture = roughTex;
  mat.useRoughnessFromMetallicTextureAlpha = false;
  mat.useRoughnessFromMetallicTextureGreen = true;
  mat.useMetallnessFromMetallicTextureBlue = false;

  mat.ambientTexture = aoTex;
  mat.ambientTextureStrength = initial.aoStrength;

  for (const m of fringeMeshes) {
    m.material = mat;
  }

  const update = (cfg: FringeTurfSettings) => {
    const scale = 1 / Math.max(0.45, cfg.tileMeters);
    for (const t of allTex) {
      t.uScale = scale;
      t.vScale = scale;
    }
    normalTex.level = cfg.normalStrength;
    mat.roughness = Math.max(0.75, Math.min(1.0, cfg.roughness));
    mat.ambientTextureStrength = cfg.aoStrength;
    const baseTint = Color3.FromHexString(cfg.tintHex);
    mat.albedoColor = new Color3(
      Math.min(1.55, baseTint.r * 1.42),
      Math.min(1.65, baseTint.g * 1.46),
      Math.min(1.25, baseTint.b * 1.18),
    );
  };

  update(initial);

  return {
    material: mat,
    update,
    dispose: () => {
      for (const t of allTex) t.dispose();
      mat.dispose();
    },
  };
}
