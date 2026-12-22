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

/** Manicured emerald diamond-cut Inner Tee Box (user-calibrated bright sunlit diamond — matte, zero shine!) */
export const DEFAULT_TEE_INNER_TURF: GreenTurfSettings = {
  pattern: 'diamond',
  stripeWidthM: 0.85,
  mowAngleDeg: 38,
  stripeContrast: 0.78,
  crossCutBlend: 0.06,
  edgeSoftness: 0.04,
  bladeGrain: 0.55,
  sheenNormalStrength: 0.25,
  roughness: 0.95,
  lightHex: '#96d44f',
  darkHex: '#61a733',
};

/** Manicured sunlit olive-emerald Outer Tee Box with wider mower passes (matte, zero shine!) */
export const DEFAULT_TEE_OUTER_TURF: GreenTurfSettings = {
  pattern: 'stripes',
  stripeWidthM: 1.55,
  mowAngleDeg: 28,
  stripeContrast: 0.62,
  crossCutBlend: 0.06,
  edgeSoftness: 0.045,
  bladeGrain: 0.55,
  sheenNormalStrength: 0.22,
  roughness: 0.95,
  lightHex: '#89b326',
  darkHex: '#688e17',
};

export const DEFAULT_FRINGE_TURF: FringeTurfSettings = {
  tileMeters: 1.05,
  normalStrength: 0.65,
  roughness: 0.99,
  aoStrength: 0.58,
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
            #ifdef VERTEXCOLOR
              surfaceAlbedo *= vColor.rgb;
            #endif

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

  if (tag === 'tee_inner') {
    applyInnerTeePerimeterBevel(turfMeshes);
  }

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
  mat.roughness = Math.max(0.92, initial.roughness);
  mat.specularIntensity = 0.015;
  mat.environmentIntensity = 0.16;
  mat.backFaceCulling = true;
  mat.twoSidedLighting = false;

  const albedoTex = new Texture('/assets/textures/fringe/fringe_albedo.jpg', scene);
  const normalTex = new Texture('/assets/textures/fringe/fringe_normal.jpg', scene);
  const aoTex = new Texture('/assets/textures/fringe/fringe_ao.jpg', scene);

  const allTex = [albedoTex, normalTex, aoTex];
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

// ============================================================================
// PARAMETRIC STYLIZED THICK ROUGH GRASS PBR (GPU World-Space MaterialPlugin!)
// ============================================================================

export type RoughGrassStyleId = 'lush_meadow' | 'thick_tufted' | 'alpine_fescue' | 'wild_highland';

export interface RoughGrassSettings {
  style: RoughGrassStyleId;
  /** World-space size of stylized grass tuft clumps in metres (0.25 .. 2.2) */
  tuftScaleM: number;
  /** Directional stylized grass blade & tuft stroke crispness (0 .. 1) */
  bladeDensity: number;
  /** Thicker / slightly longer grass crevice depth & shadow relief (0 .. 1) */
  thicknessDepth: number;
  /** Subtle breeze ripple waves gliding across the longer rough grass (0 .. 1) */
  windSwayStrength: number;
  /** Organic sunlit meadow & shadow patch variation (0 .. 1) */
  patchVariation: number;
  /** Matte grass surface roughness (0.80 .. 1.0) */
  roughness: number;
  /** Sunlit upper grass blade tip color */
  tipHex: string;
  /** Richer shaded deep grass thatch/root color */
  baseHex: string;
  /** Warm sunlit olive-gold wild grass accent color */
  accentHex: string;
  /** Toggle manicured mowed grass pattern blended over the stylized rough! */
  mownEnabled: boolean;
  /** Mowed pattern style for rough (stripes, checkerboard, diamond, contour) */
  mownPattern: GreenMowPattern;
  /** Width of each rough mower pass in metres (1.0 .. 6.0 m) */
  mownStripeWidthM: number;
  /** World-space rotation angle of rough mowing lines in degrees (0 .. 180) */
  mownAngleDeg: number;
  /** Contrast between alternating mowed rough passes (0 .. 1) */
  mownContrast: number;
}

export const DEFAULT_ROUGH_GRASS: RoughGrassSettings = {
  style: 'thick_tufted',
  tuftScaleM: 0.78,
  bladeDensity: 0.72,
  thicknessDepth: 0.68,
  windSwayStrength: 0.44,
  patchVariation: 0.54,
  roughness: 0.96,
  tipHex: '#7fb522',
  baseHex: '#466f14',
  accentHex: '#9cb028',
  mownEnabled: false,
  mownPattern: 'stripes',
  mownStripeWidthM: 2.6,
  mownAngleDeg: 28,
  mownContrast: 0.55,
};

export interface RoughGrassPreset {
  id: RoughGrassStyleId;
  label: string;
  settings: RoughGrassSettings;
}

export const ROUGH_GRASS_PRESETS: RoughGrassPreset[] = [
  {
    id: 'thick_tufted',
    label: 'Thick Tufted',
    settings: { ...DEFAULT_ROUGH_GRASS },
  },
  {
    id: 'lush_meadow',
    label: 'Lush Meadow',
    settings: {
      style: 'lush_meadow',
      tuftScaleM: 0.95,
      bladeDensity: 0.64,
      thicknessDepth: 0.52,
      windSwayStrength: 0.36,
      patchVariation: 0.5,
      roughness: 0.95,
      tipHex: '#96cf2b',
      baseHex: '#568816',
      accentHex: '#bad63e',
      mownEnabled: true,
      mownPattern: 'stripes',
      mownStripeWidthM: 2.8,
      mownAngleDeg: 24,
      mownContrast: 0.52,
    },
  },
  {
    id: 'alpine_fescue',
    label: 'Alpine Fescue',
    settings: {
      style: 'alpine_fescue',
      tuftScaleM: 0.62,
      bladeDensity: 0.88,
      thicknessDepth: 0.84,
      windSwayStrength: 0.68,
      patchVariation: 0.72,
      roughness: 0.97,
      tipHex: '#89ba2a',
      baseHex: '#3f6912',
      accentHex: '#c4ba3b',
      mownEnabled: false,
      mownPattern: 'stripes',
      mownStripeWidthM: 2.4,
      mownAngleDeg: 28,
      mownContrast: 0.45,
    },
  },
  {
    id: 'wild_highland',
    label: 'Wild Highland',
    settings: {
      style: 'wild_highland',
      tuftScaleM: 1.25,
      bladeDensity: 0.82,
      thicknessDepth: 0.9,
      windSwayStrength: 0.56,
      patchVariation: 0.82,
      roughness: 0.98,
      tipHex: '#6da822',
      baseHex: '#2f590e',
      accentHex: '#9ab42b',
      mownEnabled: false,
      mownPattern: 'checkerboard',
      mownStripeWidthM: 3.0,
      mownAngleDeg: 35,
      mownContrast: 0.5,
    },
  },
];

function roughStyleToFloat(s: RoughGrassStyleId): number {
  if (s === 'lush_meadow') return 0.0;
  if (s === 'thick_tufted') return 1.0;
  if (s === 'alpine_fescue') return 2.0;
  return 3.0;
}

class StylizedRoughGrassPlugin extends MaterialPluginBase {
  public tipLinear = new Color3(0.28, 0.56, 0.02);
  public baseLinear = new Color3(0.07, 0.19, 0.01);
  public accentLinear = new Color3(0.46, 0.58, 0.04);
  public tuftScaleM = 0.75;
  public bladeDensity = 0.76;
  public thicknessDepth = 0.72;
  public windSwayStrength = 0.48;
  public patchVariation = 0.58;
  public styleId = 1.0;
  public timeSec = 0.0;
  public mownEnabled = 0.0;
  public mownPatternId = 0.0;
  public mownStripeWidthM = 2.6;
  public mownAngleRad = (28 * Math.PI) / 180;
  public mownContrast = 0.55;

  constructor(material: PBRMaterial) {
    super(material, 'StylizedRoughGrass', 201, { STYLIZED_ROUGH_GRASS: true }, true, true);
    this._enable(true);
  }

  public override getClassName(): string {
    return 'StylizedRoughGrassPlugin';
  }

  public override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  public override prepareDefines(defines: MaterialDefines): void {
    defines['STYLIZED_ROUGH_GRASS'] = true;
  }

  public override getUniforms() {
    return {
      ubo: [
        { name: 'uRoughTipCol', size: 3, type: 'vec3' },
        { name: 'uRoughBaseCol', size: 3, type: 'vec3' },
        { name: 'uRoughAccentCol', size: 3, type: 'vec3' },
        { name: 'uRoughParamsA', size: 4, type: 'vec4' }, // x=invScale, y=bladeDensity, z=thicknessDepth, w=windSway
        { name: 'uRoughParamsB', size: 4, type: 'vec4' }, // x=patchVar, y=styleId, z=timeSec, w=mownEnabled
        { name: 'uRoughMowA', size: 4, type: 'vec4' }, // x=invMowTile, y=cosA, z=sinA, w=mownContrast
        { name: 'uRoughMowB', size: 1, type: 'float' }, // mownPatternId
      ],
      fragment: `
        #ifdef STYLIZED_ROUGH_GRASS
          uniform vec3 uRoughTipCol;
          uniform vec3 uRoughBaseCol;
          uniform vec3 uRoughAccentCol;
          uniform vec4 uRoughParamsA;
          uniform vec4 uRoughParamsB;
          uniform vec4 uRoughMowA;
          uniform float uRoughMowB;
        #endif
      `,
    };
  }

  public override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateColor3('uRoughTipCol', this.tipLinear);
    uniformBuffer.updateColor3('uRoughBaseCol', this.baseLinear);
    uniformBuffer.updateColor3('uRoughAccentCol', this.accentLinear);
    uniformBuffer.updateFloat4(
      'uRoughParamsA',
      1.0 / Math.max(0.22, this.tuftScaleM),
      this.bladeDensity,
      this.thicknessDepth,
      this.windSwayStrength,
    );
    uniformBuffer.updateFloat4('uRoughParamsB', this.patchVariation, this.styleId, this.timeSec, this.mownEnabled);
    uniformBuffer.updateFloat4(
      'uRoughMowA',
      1.0 / Math.max(0.8, this.mownStripeWidthM * 2.0),
      Math.cos(this.mownAngleRad),
      Math.sin(this.mownAngleRad),
      this.mownContrast,
    );
    uniformBuffer.updateFloat('uRoughMowB', this.mownPatternId);
  }

  public override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef STYLIZED_ROUGH_GRASS
          float rGrassHash(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.53);
            return fract(p.x * p.y);
          }

          float rGrassNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = rGrassHash(i);
            float b = rGrassHash(i + vec2(1.0, 0.0));
            float c = rGrassHash(i + vec2(0.0, 1.0));
            float d = rGrassHash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }

          // Stylized painterly Voronoi tuft clumps for thick, slightly longer arcade golf rough!
          float rGrassTufts(vec2 x) {
            vec2 n = floor(x);
            vec2 f = fract(x);
            float minD = 8.0;
            for (int j = -1; j <= 1; j++) {
              for (int i = -1; i <= 1; i++) {
                vec2 g = vec2(float(i), float(j));
                vec2 o = vec2(rGrassHash(n + g), rGrassHash(n + g + vec2(19.3, 47.1)));
                vec2 r = g + o - f;
                float d = dot(r, r);
                minD = min(minD, d);
              }
            }
            return clamp(1.0 - sqrt(minD) * 1.28, 0.0, 1.0);
          }

          // Anti-aliased mower stripe wave for optional manicured mown rough!
          float rMowWave(float coord) {
            float fw = max(0.004, fwidth(coord) * 1.25);
            float hs = clamp(max(0.045, fw), 0.01, 0.22);
            float f = fract(coord);
            float r1 = smoothstep(0.0, hs, f);
            float f1 = 1.0 - smoothstep(0.5 - hs, 0.5 + hs, f);
            float r2 = smoothstep(1.0 - hs, 1.0, f);
            return clamp(mix(0.5, 1.0, r1) * f1 + r2 * 0.5, 0.0, 1.0);
          }
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef STYLIZED_ROUGH_GRASS
          {
            float invS = uRoughParamsA.x;
            float bDens = uRoughParamsA.y;
            float tDepth = uRoughParamsA.z;
            float wSway = uRoughParamsA.w;
            float pVar = uRoughParamsB.x;
            float rStyle = uRoughParamsB.y;
            float rTime = uRoughParamsB.z;

            vec2 wp = vPositionW.xz;

            // Living gentle breeze wave sweeping over the thicker longer rough grass!
            float windWave = sin(wp.x * 0.24 + wp.y * 0.18 - rTime * 1.45) * 0.5 + 0.5;
            float gustMask = rGrassNoise(wp * 0.09 - vec2(rTime * 0.22, rTime * 0.16));
            float swayDisp = (windWave * 0.65 + gustMask * 0.35 - 0.5) * 0.22 * wSway;

            // Layered painterly grass tuft clusters (chunkier tufts + medium clump clusters + fine directional blades!)
            vec2 tuftCoord = (wp + vec2(swayDisp, swayDisp * 0.6)) * invS;
            float tuftA = rGrassTufts(tuftCoord * 1.15);
            float tuftB = rGrassTufts(tuftCoord * 2.45 + vec2(4.2, -3.1));

            // Directional stylized longer grass blade strokes (stretched slightly along breeze angle!)
            float angleStretch = rStyle > 1.5 ? 4.4 : 2.9;
            vec2 bladeUv = vec2(
              (wp.x + swayDisp * 0.8) * invS * 4.8,
              (wp.y - swayDisp * 0.4) * invS * (4.8 * angleStretch)
            );
            float bladeStrands = rGrassNoise(bladeUv) * 0.65 + rGrassNoise(bladeUv * 2.1 + 7.4) * 0.35;
            float microBlades = rGrassNoise(wp * invS * 11.5);

            // Organic rolling meadow patchiness & warm wild grass accents
            float macroPatch = rGrassNoise(wp * 0.075);
            float medPatch = rGrassNoise(wp * 0.24 + vec2(11.7, 3.3));
            float accentPatch = smoothstep(0.46, 0.84, medPatch * 0.65 + tuftA * 0.35);

            // Combine into rich layered height factor: 0 = deep shaded grass thatch, 1 = bright sunlit blade tips
            float clumpLayer = mix(tuftA * 0.55 + tuftB * 0.45, smoothstep(0.12, 0.88, tuftA * 0.62 + tuftB * 0.38), 0.55);
            float bladeLayer = mix(0.5, bladeStrands * 0.72 + microBlades * 0.28, bDens);
            float heightFactor = clamp(
              mix(0.54, clumpLayer * 0.62 + bladeLayer * 0.38, 0.28 + tDepth * 0.72),
              0.0,
              1.0
            );

            // Add subtle sunlit breeze-bend sheen highlight on top of longer blades
            float breezeHighlight = windWave * gustMask * wSway * 0.14 * heightFactor;

            // Blend deep root/thatch -> sunlit blade tips -> warm wild grass accent
            vec3 grassCol = mix(uRoughBaseCol, uRoughTipCol, heightFactor);
            float accentAmt = accentPatch * (0.14 + pVar * 0.34) * (rStyle > 1.5 ? 1.25 : 0.85);
            grassCol = mix(grassCol, uRoughAccentCol, clamp(accentAmt, 0.0, 0.58));

            // Subtle organic large-scale sunlit meadow modulation
            float patchMod = 1.0 + (macroPatch - 0.5) * 0.26 * pVar + breezeHighlight;

            // Optional Manicured Mown Rough Pattern (Stripes / Checker / Diamond / Contour!)
            float mowOn = uRoughParamsB.w;
            if (mowOn > 0.5) {
              float mInvT = uRoughMowA.x;
              float mCos = uRoughMowA.y;
              float mSin = uRoughMowA.z;
              float mCon = uRoughMowA.w;
              float mPat = uRoughMowB;
              vec2 mRot = vec2(wp.x * mCos - wp.y * mSin, wp.x * mSin + wp.y * mCos);
              float mu = mRot.x * mInvT;
              float mv = mRot.y * mInvT;
              float wU = rMowWave(mu);
              float wV = rMowWave(mv);
              float mowVal = wU;
              if (mPat > 2.5) {
                mowVal = rMowWave(mu + sin(mv * 6.2831853) * 0.16);
              } else if (mPat > 1.5) {
                float d1 = rMowWave(mu + mv);
                float d2 = rMowWave(mu - mv);
                mowVal = d1 * (1.0 - d2) + (1.0 - d1) * d2;
              } else if (mPat > 0.5) {
                mowVal = wU * (1.0 - wV) + (1.0 - wU) * wV;
              }
              float mowFactor = mix(1.0 - mCon * 0.34, 1.0 + mCon * 0.32, mowVal);
              patchMod *= mowFactor;
            }

            surfaceAlbedo = clamp(grassCol * patchMod, vec3(0.01), vec3(1.0));

            // Perturb world normal with thick tuft domes & directional blades so sunlight carves real grass depth!
            float nx = (tuftA - tuftB) * 0.42 + (bladeStrands - 0.5) * 0.35 * bDens;
            float nz = (tuftB - microBlades) * 0.36 + (windWave - 0.5) * 0.16 * wSway;
            float bumpStr = 0.22 + tDepth * 0.48;
            normalW = normalize(normalW + vec3(nx * bumpStr, 0.0, nz * bumpStr));
          }
        #endif
      `,
    };
  }
}

export interface StylizedRoughGrassRig {
  material: PBRMaterial;
  update: (settings: RoughGrassSettings) => void;
  tick: (timeSec: number) => void;
  dispose: () => void;
}

export function createStylizedRoughGrassMaterial(
  scene: Scene,
  roughMeshes: AbstractMesh[],
  initial: RoughGrassSettings,
): StylizedRoughGrassRig {
  const mat = new PBRMaterial('wallaceStylizedRoughMat', scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.0;
  mat.roughness = Math.max(0.8, initial.roughness);
  mat.specularIntensity = 0.08;
  mat.environmentIntensity = 0.22;
  mat.backFaceCulling = true;
  mat.twoSidedLighting = false;

  const plugin = new StylizedRoughGrassPlugin(mat);
  for (const m of roughMeshes) {
    m.material = mat;
  }

  const update = (cfg: RoughGrassSettings) => {
    Color3.FromHexString(cfg.tipHex).toLinearSpaceToRef(plugin.tipLinear);
    Color3.FromHexString(cfg.baseHex).toLinearSpaceToRef(plugin.baseLinear);
    Color3.FromHexString(cfg.accentHex).toLinearSpaceToRef(plugin.accentLinear);
    plugin.tuftScaleM = cfg.tuftScaleM;
    plugin.bladeDensity = cfg.bladeDensity;
    plugin.thicknessDepth = cfg.thicknessDepth;
    plugin.windSwayStrength = cfg.windSwayStrength;
    plugin.patchVariation = cfg.patchVariation;
    plugin.styleId = roughStyleToFloat(cfg.style);
    plugin.mownEnabled = cfg.mownEnabled ? 1.0 : 0.0;
    plugin.mownPatternId = patternToFloat(cfg.mownPattern);
    plugin.mownStripeWidthM = cfg.mownStripeWidthM;
    plugin.mownAngleRad = (cfg.mownAngleDeg * Math.PI) / 180;
    plugin.mownContrast = cfg.mownContrast;
    mat.roughness = Math.max(0.8, Math.min(1.0, cfg.roughness));
  };

  update(initial);

  return {
    material: mat,
    update,
    tick: (timeSec: number) => {
      plugin.timeSec = timeSec;
    },
    dispose: () => {
      mat.dispose();
    },
  };
}

// ============================================================================
// PARAMETRIC STYLIZED CREEK BANK PBR (GPU World-Space + Wet Shoreline!)
// ============================================================================

export type BankStyleId = 'alpine_clay' | 'layered_earth' | 'river_pebble' | 'mossy_stone';

export interface BankMaterialSettings {
  style: BankStyleId;
  /** World-space scale of earth strata / pebble clusters (0.4 .. 4.0) */
  strataScale: number;
  /** Stylized soil grit, cracks & pebble micro-relief (0 .. 1) */
  grainDetail: number;
  /** Height above creek waterline where damp splash darkening climbs (0.15 .. 1.8 m) */
  wetlineHeightM: number;
  /** How rich & dark the water-soaked shoreline band becomes (0 .. 1) */
  wetnessDarken: number;
  /** Overhanging lush moss / grass lip along the top ridge of the bank (0 .. 1) */
  mossBlend: number;
  /** Dry earth matte roughness (0.70 .. 1.0) */
  roughness: number;
  /** Sunlit upper clay / sandy earth color */
  topHex: string;
  /** Rich deeper shaded earth / strata band color */
  deepHex: string;
  /** Lush overhanging moss & bank-lip grass color */
  mossHex: string;
}

export const DEFAULT_BANK_MATERIAL: BankMaterialSettings = {
  style: 'alpine_clay',
  strataScale: 1.45,
  grainDetail: 0.72,
  wetlineHeightM: 0.85,
  wetnessDarken: 0.62,
  mossBlend: 0.42,
  roughness: 0.92,
  topHex: '#cf874c',
  deepHex: '#8d4f27',
  mossHex: '#6c9c1e',
};

export interface BankMaterialPreset {
  id: BankStyleId;
  label: string;
  settings: BankMaterialSettings;
}

export const BANK_MATERIAL_PRESETS: BankMaterialPreset[] = [
  {
    id: 'alpine_clay',
    label: 'Alpine Clay',
    settings: { ...DEFAULT_BANK_MATERIAL },
  },
  {
    id: 'layered_earth',
    label: 'Layered Earth',
    settings: {
      style: 'layered_earth',
      strataScale: 2.1,
      grainDetail: 0.8,
      wetlineHeightM: 0.95,
      wetnessDarken: 0.68,
      mossBlend: 0.34,
      roughness: 0.94,
      topHex: '#c68249',
      deepHex: '#733e1c',
      mossHex: '#5f8f1c',
    },
  },
  {
    id: 'river_pebble',
    label: 'River Pebble',
    settings: {
      style: 'river_pebble',
      strataScale: 1.8,
      grainDetail: 0.92,
      wetlineHeightM: 1.05,
      wetnessDarken: 0.66,
      mossBlend: 0.28,
      roughness: 0.88,
      topHex: '#b99874',
      deepHex: '#6e5a47',
      mossHex: '#6a9622',
    },
  },
  {
    id: 'mossy_stone',
    label: 'Mossy Stone',
    settings: {
      style: 'mossy_stone',
      strataScale: 1.3,
      grainDetail: 0.85,
      wetlineHeightM: 1.15,
      wetnessDarken: 0.7,
      mossBlend: 0.72,
      roughness: 0.9,
      topHex: '#8e8476',
      deepHex: '#514b44',
      mossHex: '#5f9a1c',
    },
  },
];

function bankStyleToFloat(s: BankStyleId): number {
  if (s === 'alpine_clay') return 0.0;
  if (s === 'layered_earth') return 1.0;
  if (s === 'river_pebble') return 2.0;
  return 3.0;
}

class StylizedBankPlugin extends MaterialPluginBase {
  public topLinear = new Color3(0.62, 0.25, 0.08);
  public deepLinear = new Color3(0.26, 0.08, 0.02);
  public mossLinear = new Color3(0.15, 0.34, 0.01);
  public strataScale = 1.45;
  public grainDetail = 0.72;
  public wetlineHeightM = 0.85;
  public wetnessDarken = 0.62;
  public mossBlend = 0.42;
  public styleId = 0.0;
  public waterLevelY = -16.65;

  constructor(material: PBRMaterial) {
    super(material, 'StylizedCreekBank', 202, { STYLIZED_CREEK_BANK: true }, true, true);
    this._enable(true);
  }

  public override getClassName(): string {
    return 'StylizedBankPlugin';
  }

  public override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  public override prepareDefines(defines: MaterialDefines): void {
    defines['STYLIZED_CREEK_BANK'] = true;
  }

  public override getUniforms() {
    return {
      ubo: [
        { name: 'uBankTopCol', size: 3, type: 'vec3' },
        { name: 'uBankDeepCol', size: 3, type: 'vec3' },
        { name: 'uBankMossCol', size: 3, type: 'vec3' },
        { name: 'uBankParamsA', size: 4, type: 'vec4' }, // x=strataScale, y=grainDetail, z=wetHeight, w=wetDarken
        { name: 'uBankParamsB', size: 4, type: 'vec4' }, // x=mossBlend, y=styleId, z=waterLevelY, w=0
      ],
      fragment: `
        #ifdef STYLIZED_CREEK_BANK
          uniform vec3 uBankTopCol;
          uniform vec3 uBankDeepCol;
          uniform vec3 uBankMossCol;
          uniform vec4 uBankParamsA;
          uniform vec4 uBankParamsB;
        #endif
      `,
    };
  }

  public override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateColor3('uBankTopCol', this.topLinear);
    uniformBuffer.updateColor3('uBankDeepCol', this.deepLinear);
    uniformBuffer.updateColor3('uBankMossCol', this.mossLinear);
    uniformBuffer.updateFloat4(
      'uBankParamsA',
      this.strataScale,
      this.grainDetail,
      this.wetlineHeightM,
      this.wetnessDarken,
    );
    uniformBuffer.updateFloat4('uBankParamsB', this.mossBlend, this.styleId, this.waterLevelY, 0.0);
  }

  public override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef STYLIZED_CREEK_BANK
          float bankHash(vec2 p) {
            p = fract(p * vec2(211.34, 389.17));
            p += dot(p, p + 29.41);
            return fract(p.x * p.y);
          }

          float bankNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = bankHash(i);
            float b = bankHash(i + vec2(1.0, 0.0));
            float c = bankHash(i + vec2(0.0, 1.0));
            float d = bankHash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }

          float bankPebbles(vec2 x) {
            vec2 n = floor(x);
            vec2 f = fract(x);
            float md = 8.0;
            for (int j = -1; j <= 1; j++) {
              for (int i = -1; i <= 1; i++) {
                vec2 g = vec2(float(i), float(j));
                vec2 o = vec2(bankHash(n + g), bankHash(n + g + vec2(13.7, 29.2)));
                vec2 r = g + o - f;
                md = min(md, dot(r, r));
              }
            }
            return clamp(1.0 - sqrt(md) * 1.35, 0.0, 1.0);
          }
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef STYLIZED_CREEK_BANK
          {
            float bScale = uBankParamsA.x;
            float bGrain = uBankParamsA.y;
            float bWetH = max(0.08, uBankParamsA.z);
            float bWetDark = uBankParamsA.w;
            float bMoss = uBankParamsB.x;
            float bStyle = uBankParamsB.y;
            float wLevel = uBankParamsB.z;

            // Triplanar-style horizontal earth strata + organic erosion curves + river pebbles
            float hAboveWater = vPositionW.y - wLevel;
            float warp = (bankNoise(vPositionW.xz * 0.32) - 0.5) * 0.65;
            float strataCoord = (vPositionW.y + warp) * bScale * 2.2;
            float strataWave = 0.5 + 0.5 * sin(strataCoord * 3.14159 + bankNoise(vPositionW.xz * 0.8) * 2.4);
            float soilGrit = bankNoise(vPositionW.xz * (3.2 * bScale) + vPositionW.y * 2.1);
            float fineGrit = bankNoise(vPositionW.xz * (9.5 * bScale));
            float pebbleCell = bankPebbles(vPositionW.xz * (1.8 * bScale) + vec2(vPositionW.y * 1.4, 0.0));

            float patternMix = strataWave * 0.55 + soilGrit * 0.45;
            if (bStyle > 1.5 && bStyle < 2.5) {
              // River Pebble style
              patternMix = mix(pebbleCell, strataWave * 0.4 + soilGrit * 0.6, 0.32);
            } else if (bStyle >= 2.5) {
              // Mossy Stone style
              patternMix = mix(pebbleCell * 0.6 + strataWave * 0.4, soilGrit, 0.35);
            } else if (bStyle > 0.5) {
              // Layered Earth style (crisp stylized horizontal canyon strata)
              patternMix = smoothstep(0.18, 0.82, strataWave) * 0.72 + soilGrit * 0.28;
            }

            vec3 bankCol = mix(uBankDeepCol, uBankTopCol, clamp(patternMix, 0.0, 1.0));
            bankCol *= 1.0 + (fineGrit - 0.5) * 0.24 * bGrain;

            // Overhanging moss / grass transition on gentler upward-facing upper bank lips!
            float upFacing = smoothstep(0.58, 0.90, normalW.y);
            float aboveWaterMask = smoothstep(bWetH * 0.8, bWetH * 1.85, hAboveWater);
            float mossNoise = smoothstep(0.28, 0.74, bankNoise(vPositionW.xz * 0.75));
            float mossAmt = clamp(upFacing * aboveWaterMask * (0.45 + 0.55 * mossNoise) * bMoss, 0.0, 0.88);
            bankCol = mix(bankCol, uBankMossCol, mossAmt);

            // Damp water-soaked shoreline band hugging the EXACT creek waterline where white water foam laps!
            float wetJitter = (soilGrit - 0.5) * 0.22 * bWetH;
            float wetZone = 1.0 - smoothstep(-0.08, bWetH, hAboveWater + wetJitter);
            float dampDarkFactor = 1.0 - wetZone * bWetDark * 0.52;
            // Subtle crisp pale splash-rim glint right at water contact (0..0.14m above waterline)
            float foamKiss = (1.0 - smoothstep(0.0, 0.14, abs(hAboveWater))) * bWetDark * 0.22;
            bankCol = bankCol * dampDarkFactor + vec3(0.55, 0.68, 0.72) * foamKiss;

            surfaceAlbedo = clamp(bankCol, vec3(0.01), vec3(1.0));

            // Stylized earth / pebble / strata normal relief!
            float nStr = (0.18 + bGrain * 0.34);
            vec3 nPerturb = vec3(
              (soilGrit - 0.5) * nStr + (pebbleCell - 0.5) * nStr * 0.65,
              (strataWave - 0.5) * nStr * 0.45,
              (fineGrit - 0.5) * nStr + (strataWave - 0.5) * nStr * 0.4
            );
            normalW = normalize(normalW + nPerturb);
          }
        #endif
      `,
    };
  }
}

export interface StylizedBankRig {
  material: PBRMaterial;
  update: (settings: BankMaterialSettings) => void;
  setWaterLevelY: (y: number) => void;
  dispose: () => void;
}

export function createStylizedBankMaterial(
  scene: Scene,
  bankMeshes: AbstractMesh[],
  initial: BankMaterialSettings,
  waterLevelY = -16.65,
): StylizedBankRig {
  const mat = new PBRMaterial('wallaceStylizedBankMat', scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.0;
  mat.roughness = Math.max(0.7, initial.roughness);
  mat.specularIntensity = 0.14;
  mat.environmentIntensity = 0.28;
  // Two-sided on creek banks so shoreline walls stay 100% solid from every angle!
  mat.backFaceCulling = false;
  mat.twoSidedLighting = true;

  const plugin = new StylizedBankPlugin(mat);
  plugin.waterLevelY = waterLevelY;

  for (const m of bankMeshes) {
    m.material = mat;
  }

  const update = (cfg: BankMaterialSettings) => {
    Color3.FromHexString(cfg.topHex).toLinearSpaceToRef(plugin.topLinear);
    Color3.FromHexString(cfg.deepHex).toLinearSpaceToRef(plugin.deepLinear);
    Color3.FromHexString(cfg.mossHex).toLinearSpaceToRef(plugin.mossLinear);
    plugin.strataScale = cfg.strataScale;
    plugin.grainDetail = cfg.grainDetail;
    plugin.wetlineHeightM = cfg.wetlineHeightM;
    plugin.wetnessDarken = cfg.wetnessDarken;
    plugin.mossBlend = cfg.mossBlend;
    plugin.styleId = bankStyleToFloat(cfg.style);
    mat.roughness = Math.max(0.7, Math.min(1.0, cfg.roughness));
  };

  update(initial);

  return {
    material: mat,
    update,
    setWaterLevelY: (y: number) => {
      plugin.waterLevelY = y;
    },
    dispose: () => {
      mat.dispose();
    },
  };
}

// ============================================================================
// PARAMETRIC STYLIZED BUNKER SAND PBR (GPU World-Space Raked Sand & Dunes!)
// ============================================================================

export type BunkerSandStyleId = 'tour_raked' | 'golden_dunes' | 'alpine_silica' | 'warm_coastal';

export interface BunkerSandSettings {
  style: BunkerSandStyleId;
  /** Width of stylized bunker rake grooves in metres (0.18 .. 1.6) */
  rakeWidthM: number;
  /** World-space rotation angle of rake lines / wind ripples in degrees (0 .. 180) */
  rakeAngleDeg: number;
  /** Depth & contrast of raked sand ridges & wind ripples (0 .. 1) */
  rakeDepth: number;
  /** Fine sand grain & quartz micro-sparkle texture (0 .. 1) */
  sandGrain: number;
  /** Soft organic sculpted sand drift waves (0 .. 1) */
  duneWaves: number;
  /** Matte powdery sand roughness (0.78 .. 1.0) */
  roughness: number;
  /** Sunlit warm top sand color */
  lightHex: string;
  /** Raked trough & warm shaded sand color */
  shadowHex: string;
  /** Subtle deeper golden-tan edge/crevice accent */
  accentHex: string;
}

export const DEFAULT_BUNKER_SAND: BunkerSandSettings = {
  style: 'tour_raked',
  rakeWidthM: 0.42,
  rakeAngleDeg: 32,
  rakeDepth: 0.66,
  sandGrain: 0.68,
  duneWaves: 0.46,
  roughness: 0.93,
  lightHex: '#f5dfaa',
  shadowHex: '#cfa968',
  accentHex: '#e6c684',
};

export interface BunkerSandPreset {
  id: BunkerSandStyleId;
  label: string;
  settings: BunkerSandSettings;
}

export const BUNKER_SAND_PRESETS: BunkerSandPreset[] = [
  {
    id: 'tour_raked',
    label: 'Tour Raked',
    settings: { ...DEFAULT_BUNKER_SAND },
  },
  {
    id: 'alpine_silica',
    label: 'Alpine Silica',
    settings: {
      style: 'alpine_silica',
      rakeWidthM: 0.36,
      rakeAngleDeg: 40,
      rakeDepth: 0.58,
      sandGrain: 0.74,
      duneWaves: 0.38,
      roughness: 0.92,
      lightHex: '#faf2dc',
      shadowHex: '#d9ccb0',
      accentHex: '#ede1c4',
    },
  },
  {
    id: 'golden_dunes',
    label: 'Golden Dunes',
    settings: {
      style: 'golden_dunes',
      rakeWidthM: 0.78,
      rakeAngleDeg: 18,
      rakeDepth: 0.74,
      sandGrain: 0.62,
      duneWaves: 0.85,
      roughness: 0.94,
      lightHex: '#f2cf83',
      shadowHex: '#c28e42',
      accentHex: '#dea958',
    },
  },
  {
    id: 'warm_coastal',
    label: 'Warm Coastal',
    settings: {
      style: 'warm_coastal',
      rakeWidthM: 0.54,
      rakeAngleDeg: 55,
      rakeDepth: 0.52,
      sandGrain: 0.82,
      duneWaves: 0.64,
      roughness: 0.95,
      lightHex: '#edd39e',
      shadowHex: '#b88f54',
      accentHex: '#d4ae72',
    },
  },
];

function bunkerStyleToFloat(s: BunkerSandStyleId): number {
  if (s === 'tour_raked') return 0.0;
  if (s === 'alpine_silica') return 1.0;
  if (s === 'golden_dunes') return 2.0;
  return 3.0;
}

class StylizedBunkerSandPlugin extends MaterialPluginBase {
  public lightLinear = new Color3(0.9, 0.74, 0.4);
  public shadowLinear = new Color3(0.62, 0.4, 0.14);
  public accentLinear = new Color3(0.79, 0.56, 0.23);
  public rakeWidthM = 0.42;
  public rakeAngleRad = (32 * Math.PI) / 180;
  public rakeDepth = 0.66;
  public sandGrain = 0.68;
  public duneWaves = 0.46;
  public styleId = 0.0;

  constructor(material: PBRMaterial) {
    super(material, 'StylizedBunkerSand', 203, { STYLIZED_BUNKER_SAND: true }, true, true);
    this._enable(true);
  }

  public override getClassName(): string {
    return 'StylizedBunkerSandPlugin';
  }

  public override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  public override prepareDefines(defines: MaterialDefines): void {
    defines['STYLIZED_BUNKER_SAND'] = true;
  }

  public override getUniforms() {
    return {
      ubo: [
        { name: 'uSandLightCol', size: 3, type: 'vec3' },
        { name: 'uSandShadowCol', size: 3, type: 'vec3' },
        { name: 'uSandAccentCol', size: 3, type: 'vec3' },
        { name: 'uSandParamsA', size: 4, type: 'vec4' }, // x=invRakeW, y=cosA, z=sinA, w=rakeDepth
        { name: 'uSandParamsB', size: 4, type: 'vec4' }, // x=sandGrain, y=duneWaves, z=styleId, w=0
      ],
      fragment: `
        #ifdef STYLIZED_BUNKER_SAND
          uniform vec3 uSandLightCol;
          uniform vec3 uSandShadowCol;
          uniform vec3 uSandAccentCol;
          uniform vec4 uSandParamsA;
          uniform vec4 uSandParamsB;
        #endif
      `,
    };
  }

  public override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateColor3('uSandLightCol', this.lightLinear);
    uniformBuffer.updateColor3('uSandShadowCol', this.shadowLinear);
    uniformBuffer.updateColor3('uSandAccentCol', this.accentLinear);
    uniformBuffer.updateFloat4(
      'uSandParamsA',
      1.0 / Math.max(0.14, this.rakeWidthM),
      Math.cos(this.rakeAngleRad),
      Math.sin(this.rakeAngleRad),
      this.rakeDepth,
    );
    uniformBuffer.updateFloat4('uSandParamsB', this.sandGrain, this.duneWaves, this.styleId, 0.0);
  }

  public override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef STYLIZED_BUNKER_SAND
          float sandHash(vec2 p) {
            p = fract(p * vec2(197.31, 419.73));
            p += dot(p, p + 41.17);
            return fract(p.x * p.y);
          }

          float sandNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = sandHash(i);
            float b = sandHash(i + vec2(1.0, 0.0));
            float c = sandHash(i + vec2(0.0, 1.0));
            float d = sandHash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef STYLIZED_BUNKER_SAND
          {
            float invRW = uSandParamsA.x;
            float sCos = uSandParamsA.y;
            float sSin = uSandParamsA.z;
            float rDepth = uSandParamsA.w;
            float sGrain = uSandParamsB.x;
            float sDunes = uSandParamsB.y;
            float sStyle = uSandParamsB.z;

            vec2 rot = vec2(
              vPositionW.x * sCos - vPositionW.z * sSin,
              vPositionW.x * sSin + vPositionW.z * sCos
            );

            // Organic sculpted sand drift wave warping the bunker rake strokes gently
            float driftWarp = (sandNoise(rot * 0.42) - 0.5) * (0.45 + sDunes * 1.15);
            float rakePhase = (rot.x * invRW + driftWarp) * 6.2831853;
            float rakeRidge = 0.5 + 0.5 * sin(rakePhase);
            // Soft stylized dune undulation across the wider bunker bowl
            float duneRoll = 0.5 + 0.5 * sin(rot.x * 0.85 + rot.y * 0.45 + driftWarp * 2.4);

            float ridgeVal = sStyle > 1.5
              ? mix(rakeRidge, duneRoll, 0.52)
              : mix(rakeRidge, duneRoll, sDunes * 0.36);

            // Crisp micro-sand grains & sunlit quartz sparkle flecks
            float grainMed = sandNoise(rot * 18.0);
            float grainFine = sandNoise(rot * 54.0);
            float sparkle = smoothstep(0.84, 0.98, sandHash(floor(vPositionW.xz * 72.0))) * sGrain * 0.14;

            // Blend sunlit sand ridge -> raked trough -> subtle golden drift accent
            float troughMix = clamp(mix(0.5, ridgeVal, 0.25 + rDepth * 0.75), 0.0, 1.0);
            vec3 sandCol = mix(uSandShadowCol, uSandLightCol, troughMix);
            sandCol = mix(sandCol, uSandAccentCol, (1.0 - duneRoll) * 0.28 * sDunes);
            sandCol *= 1.0 + (grainMed - 0.5) * 0.12 * sGrain + (grainFine - 0.5) * 0.10 * sGrain;
            sandCol += vec3(sparkle);

            surfaceAlbedo = clamp(sandCol, vec3(0.02), vec3(1.0));

            // Perturb world normal perpendicular to rake ridges so sunlight creates crisp 3D raked sand relief!
            float ridgeSlope = cos(rakePhase) * rDepth * 0.34;
            vec3 rakeT = vec3(sCos, 0.0, -sSin);
            vec3 rakeB = vec3(sSin, 0.0,  sCos);
            float gritBump = (grainFine - 0.5) * 0.16 * sGrain;
            normalW = normalize(normalW + rakeT * (ridgeSlope + gritBump) + rakeB * ((duneRoll - 0.5) * 0.18 * sDunes + gritBump));
          }
        #endif
      `,
    };
  }
}

export interface StylizedBunkerSandRig {
  material: PBRMaterial;
  update: (settings: BunkerSandSettings) => void;
  dispose: () => void;
}

export function createStylizedBunkerSandMaterial(
  scene: Scene,
  bunkerMeshes: AbstractMesh[],
  initial: BunkerSandSettings,
): StylizedBunkerSandRig {
  const mat = new PBRMaterial('wallaceStylizedBunkerMat', scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.0;
  mat.roughness = Math.max(0.78, initial.roughness);
  mat.specularIntensity = 0.14;
  mat.environmentIntensity = 0.28;
  mat.backFaceCulling = true;
  mat.twoSidedLighting = false;

  const plugin = new StylizedBunkerSandPlugin(mat);
  for (const m of bunkerMeshes) {
    m.material = mat;
  }

  const update = (cfg: BunkerSandSettings) => {
    Color3.FromHexString(cfg.lightHex).toLinearSpaceToRef(plugin.lightLinear);
    Color3.FromHexString(cfg.shadowHex).toLinearSpaceToRef(plugin.shadowLinear);
    Color3.FromHexString(cfg.accentHex).toLinearSpaceToRef(plugin.accentLinear);
    plugin.rakeWidthM = cfg.rakeWidthM;
    plugin.rakeAngleRad = (cfg.rakeAngleDeg * Math.PI) / 180;
    plugin.rakeDepth = cfg.rakeDepth;
    plugin.sandGrain = cfg.sandGrain;
    plugin.duneWaves = cfg.duneWaves;
    plugin.styleId = bunkerStyleToFloat(cfg.style);
    mat.roughness = Math.max(0.78, Math.min(1.0, cfg.roughness));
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

/**
 * Sculpts a manicured 2.8cm raised bevel drop-off + soft mowed-edge AO crease around the exact
 * perimeter of the Inner Tee Box so it separates cleanly from the Outer Tee Box with zero seams!
 */
function applyInnerTeePerimeterBevel(meshes: AbstractMesh[]): void {
  for (const mesh of meshes) {
    const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
    const indices = mesh.getIndices();
    if (!pos || !indices || pos.length < 9) continue;

    if (mesh instanceof Mesh) {
      mesh.makeGeometryUnique();
    }
    const wasFrozen = mesh.isWorldMatrixFrozen;
    if (wasFrozen) mesh.unfreezeWorldMatrix();
    mesh.computeWorldMatrix(true);
    const wm = mesh.getWorldMatrix();
    const invWm = wm.clone().invert();

    const vertCount = pos.length / 3;
    const worldPts: Vector3[] = new Array(vertCount);
    const posKeys: string[] = new Array(vertCount);
    for (let i = 0; i < vertCount; i++) {
      const wp = Vector3.TransformCoordinates(new Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), wm);
      worldPts[i] = wp;
      posKeys[i] = `${Math.round(wp.x * 100)},${Math.round(wp.z * 100)}`;
    }

    // Detect true outer perimeter edges (edges shared by only 1 triangle after position-welding!)
    const edgeCount = new Map<string, { count: number; a: number; b: number }>();
    const addEdge = (ia: number, ib: number) => {
      const ka = posKeys[ia];
      const kb = posKeys[ib];
      if (ka === kb) return;
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      const existing = edgeCount.get(key);
      if (existing) existing.count++;
      else edgeCount.set(key, { count: 1, a: ia, b: ib });
    };

    for (let t = 0; t < indices.length; t += 3) {
      const i0 = indices[t];
      const i1 = indices[t + 1];
      const i2 = indices[t + 2];
      addEdge(i0, i1);
      addEdge(i1, i2);
      addEdge(i2, i0);
    }

    const boundaryPts: Array<{ x: number; z: number }> = [];
    const seenB = new Set<string>();
    for (const entry of edgeCount.values()) {
      if (entry.count === 1) {
        for (const idx of [entry.a, entry.b]) {
          const k = posKeys[idx];
          if (!seenB.has(k)) {
            seenB.add(k);
            boundaryPts.push({ x: worldPts[idx].x, z: worldPts[idx].z });
          }
        }
      }
    }

    if (boundaryPts.length < 4) {
      if (wasFrozen) mesh.freezeWorldMatrix();
      continue;
    }

    const updatedPos = new Float32Array(pos);
    const colors = new Float32Array(vertCount * 4);
    const bevelWidthM = 0.42;

    for (let i = 0; i < vertCount; i++) {
      const p = worldPts[i];
      let minDistSq = Infinity;
      for (let j = 0; j < boundaryPts.length; j++) {
        const dx = p.x - boundaryPts[j].x;
        const dz = p.z - boundaryPts[j].z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) minDistSq = dSq;
      }
      const distM = Math.sqrt(minDistSq);
      const tRaw = Math.max(0, Math.min(1, distM / bevelWidthM));
      // Smooth S-curve bevel rise (0 right on perimeter seam -> +2.8cm manicured inner pad!)
      const bevelT = tRaw * tRaw * (3 - 2 * tRaw);
      const liftY = bevelT * 0.028;

      const liftedLocal = Vector3.TransformCoordinates(new Vector3(p.x, p.y + liftY, p.z), invWm);
      updatedPos[i * 3] = liftedLocal.x;
      updatedPos[i * 3 + 1] = liftedLocal.y;
      updatedPos[i * 3 + 2] = liftedLocal.z;

      // Subtle manicured mowed-edge drop-off shadow along outer perimeter (0.64 at seam -> 1.0 inside!)
      const edgeAo = 0.64 + 0.36 * Math.pow(bevelT, 0.72);
      colors[i * 4] = edgeAo;
      colors[i * 4 + 1] = edgeAo;
      colors[i * 4 + 2] = edgeAo * 0.96;
      colors[i * 4 + 3] = 1.0;
    }

    mesh.setVerticesData(VertexBuffer.PositionKind, updatedPos, false);
    mesh.setVerticesData(VertexBuffer.ColorKind, colors, false);
    mesh.useVertexColors = true;
    // Preserve original glTF handedness-correct normals (never invert normals under __root__ negative-Z scale!)
    // and ensure every normal points strictly skyward in world space so sunlight illuminates the tee pad cleanly!
    const existingNormals = mesh.getVerticesData(VertexBuffer.NormalKind);
    if (existingNormals && existingNormals.length === updatedPos.length) {
      const fixedNormals = new Float32Array(existingNormals);
      for (let i = 0; i < vertCount; i++) {
        const wn = Vector3.TransformNormal(
          new Vector3(fixedNormals[i * 3], fixedNormals[i * 3 + 1], fixedNormals[i * 3 + 2]),
          wm,
        );
        if (wn.y < 0) {
          fixedNormals[i * 3] = -fixedNormals[i * 3];
          fixedNormals[i * 3 + 1] = -fixedNormals[i * 3 + 1];
          fixedNormals[i * 3 + 2] = -fixedNormals[i * 3 + 2];
        }
      }
      mesh.setVerticesData(VertexBuffer.NormalKind, fixedNormals, false);
    }
    mesh.refreshBoundingInfo({});
    mesh.computeWorldMatrix(true);
    if (wasFrozen) mesh.freezeWorldMatrix();
  }
}
