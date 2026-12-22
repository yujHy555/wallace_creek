import {
  AbstractEngine,
  AbstractMesh,
  BaseTexture,
  Color3,
  Material,
  MaterialDefines,
  MaterialPluginBase,
  Mesh,
  PBRMaterial,
  Scene,
  ShaderLanguage,
  SubMesh,
  Texture,
  UniformBuffer,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';

/**
 * Replaces the material on `targetMeshes` and safely disposes any orphaned GLB materials
 * that are no longer referenced by any other mesh in the scene (prevents VRAM & shader leaks!).
 */
function assignMaterialAndDisposeOrphans(scene: Scene, targetMeshes: AbstractMesh[], newMat: Material): void {
  const replaced = new Set<Material>();
  for (const m of targetMeshes) {
    if (m.material && m.material !== newMat) {
      replaced.add(m.material);
    }
    m.material = newMat;
  }
  if (replaced.size === 0) return;
  for (const sm of scene.meshes) {
    if (sm.material && replaced.has(sm.material)) {
      replaced.delete(sm.material);
      if (replaced.size === 0) return;
    }
  }
  for (const orphan of replaced) {
    try {
      orphan.dispose(false, true);
    } catch {
      // ignore if already disposed
    }
  }
}

function getSafeAnisoLevel(scene: Scene): number {
  const maxAniso = scene.getEngine().getCaps().maxAnisotropy || 4;
  return Math.max(1, Math.min(4, maxAniso));
}

function safeHexToColor3(hex: string, fallbackHex: string): Color3 {
  const raw = typeof hex === 'string' ? hex.trim() : '';
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
    try {
      return Color3.FromHexString(raw);
    } catch {
      // fall through
    }
  }
  return Color3.FromHexString(fallbackHex);
}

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
  lightHex: '#a7c755',
  darkHex: '#8fb03f',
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
            #if defined(GL_OES_standard_derivatives) || __VERSION__ >= 300
              float fw = max(0.002, fwidth(coord) * 1.15);
            #else
              float fw = 0.015;
            #endif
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
            vec3 nCand = normalW + mowT * (tiltX * 0.14 * uTurfSheen + bladeJitter) + mowB * (tiltY * 0.10 * uTurfSheen);
            normalW = length(nCand) > 1e-4 ? normalize(nCand) : normalW;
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

  assignMaterialAndDisposeOrphans(scene, turfMeshes, mat);

  const update = (cfg: GreenTurfSettings) => {
    safeHexToColor3(cfg.lightHex, DEFAULT_GREEN_TURF.lightHex).toLinearSpaceToRef(plugin.lightLinear);
    safeHexToColor3(cfg.darkHex, DEFAULT_GREEN_TURF.darkHex).toLinearSpaceToRef(plugin.darkLinear);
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

  const safeAniso = getSafeAnisoLevel(scene);
  const allTex = [albedoTex, normalTex, aoTex];
  for (const t of allTex) {
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = safeAniso;
    t.coordinatesIndex = 0;
  }

  mat.albedoTexture = albedoTex;
  mat.bumpTexture = normalTex;
  mat.invertNormalMapX = false;
  mat.invertNormalMapY = false;

  mat.ambientTexture = aoTex;
  mat.ambientTextureStrength = initial.aoStrength;

  assignMaterialAndDisposeOrphans(scene, fringeMeshes, mat);

  const update = (cfg: FringeTurfSettings) => {
    const scale = 1 / Math.max(0.45, cfg.tileMeters);
    for (const t of allTex) {
      t.uScale = scale;
      t.vScale = scale;
    }
    normalTex.level = cfg.normalStrength;
    mat.roughness = Math.max(0.75, Math.min(1.0, cfg.roughness));
    mat.ambientTextureStrength = cfg.aoStrength;
    const baseTint = safeHexToColor3(cfg.tintHex, DEFAULT_FRINGE_TURF.tintHex);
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
  style: 'lush_meadow',
  tuftScaleM: 0.95,
  bladeDensity: 0.82,
  thicknessDepth: 0.72,
  windSwayStrength: 0,
  patchVariation: 0.58,
  roughness: 0.96,
  tipHex: '#a0d151',
  baseHex: '#8bb067',
  accentHex: '#bed07e',
  mownEnabled: true,
  mownPattern: 'stripes',
  mownStripeWidthM: 2.2,
  mownAngleDeg: 23,
  mownContrast: 0.34,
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
    settings: {
      style: 'thick_tufted',
      tuftScaleM: 0.78,
      bladeDensity: 0.72,
      thicknessDepth: 0.68,
      windSwayStrength: 0,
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
    },
  },
  {
    id: 'lush_meadow',
    label: 'Lush Meadow',
    settings: { ...DEFAULT_ROUGH_GRASS },
  },
  {
    id: 'alpine_fescue',
    label: 'Alpine Fescue',
    settings: {
      style: 'alpine_fescue',
      tuftScaleM: 0.62,
      bladeDensity: 0.88,
      thicknessDepth: 0.84,
      windSwayStrength: 0,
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
      windSwayStrength: 0,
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
  public tuftScaleM = 0.95;
  public bladeDensity = 0.82;
  public thicknessDepth = 0.72;
  public windSwayStrength = 0.0;
  public patchVariation = 0.58;
  public styleId = 0.0;
  public timeSec = 0.0;
  public mownEnabled = 1.0;
  public mownPatternId = 0.0;
  public mownStripeWidthM = 2.2;
  public mownAngleRad = (23 * Math.PI) / 180;
  public mownContrast = 0.34;
  public albedoTex: Texture;
  public normalTex: Texture;
  public aoTex: Texture;

  constructor(material: PBRMaterial, albedoTex: Texture, normalTex: Texture, aoTex: Texture) {
    super(material, 'StylizedRoughGrass', 201, { STYLIZED_ROUGH_GRASS: true }, true, true);
    this.albedoTex = albedoTex;
    this.normalTex = normalTex;
    this.aoTex = aoTex;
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

  public override getSamplers(samplers: string[]): void {
    samplers.push('uRoughAlbedoTex', 'uRoughNormalTex', 'uRoughAoTex');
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

  public override isReadyForSubMesh(): boolean {
    return this.albedoTex.isReady() && this.normalTex.isReady() && this.aoTex.isReady();
  }

  public override getActiveTextures(activeTextures: BaseTexture[]): void {
    activeTextures.push(this.albedoTex, this.normalTex, this.aoTex);
  }

  public override hasTexture(texture: BaseTexture): boolean {
    return texture === this.albedoTex || texture === this.normalTex || texture === this.aoTex;
  }

  public override bindForSubMesh(
    uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    uniformBuffer.updateColor3('uRoughTipCol', this.tipLinear);
    uniformBuffer.updateColor3('uRoughBaseCol', this.baseLinear);
    uniformBuffer.updateColor3('uRoughAccentCol', this.accentLinear);
    uniformBuffer.updateFloat4(
      'uRoughParamsA',
      1.0 / Math.max(0.28, this.tuftScaleM),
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
    const eff = subMesh.effect;
    if (eff) {
      eff.setTexture('uRoughAlbedoTex', this.albedoTex);
      eff.setTexture('uRoughNormalTex', this.normalTex);
      eff.setTexture('uRoughAoTex', this.aoTex);
    }
  }

  public override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef STYLIZED_ROUGH_GRASS
          uniform sampler2D uRoughAlbedoTex;
          uniform sampler2D uRoughNormalTex;
          uniform sampler2D uRoughAoTex;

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

          // Anti-aliased mower stripe wave with softer organic edges for thick rough grass
          float rMowWave(float coord) {
            #if defined(GL_OES_standard_derivatives) || __VERSION__ >= 300
              float fw = max(0.004, fwidth(coord) * 1.2);
            #else
              float fw = 0.02;
            #endif
            float hs = clamp(max(0.048, fw), 0.015, 0.22);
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
            float pVar = uRoughParamsB.x;
            float rStyle = uRoughParamsB.y;

            vec3 wp3 = vPositionW;
            vec2 wp = wp3.xz;

            // Smooth 3-axis Triplanar blending eliminates ALL texture stretching & seam snaps on steep island cliffs and slopes!
            vec3 absN = abs(normalW);
            vec3 triW = pow(max(absN, vec3(0.0001)), vec3(4.0));
            triW /= max(0.0001, triW.x + triW.y + triW.z);
            vec3 nSign = sign(normalW + vec3(1e-5));

            float camDist = length(wp3 - vEyePosition.xyz);
            float nearFade = 1.0 - smoothstep(10.0, 44.0, camDist);
            float ultraClose = 1.0 - smoothstep(2.5, 16.0, camDist);

            // Strictly static world-space coordinates (ZERO UV swimming/ripple animation!)
            // Rotated secondary world coordinates (~37 deg + offset) on all 3 planes eliminate repeating tile seams on tops AND cliffs!
            float freqNear = clamp(0.76 * invS, 0.34, 1.35);
            float freqFar = freqNear * 0.41;

            vec2 uvYNear = wp3.xz * freqNear;
            vec2 uvXNear = wp3.zy * freqNear;
            vec2 uvZNear = wp3.xy * freqNear;

            vec2 uvYFar = vec2(wp3.x * 0.7986 - wp3.z * 0.6018 + 7.31, wp3.x * 0.6018 + wp3.z * 0.7986 - 5.49) * freqFar;
            vec2 uvXFar = vec2(wp3.z * 0.7986 - wp3.y * 0.6018 + 3.17, wp3.z * 0.6018 + wp3.y * 0.7986 - 2.83) * freqFar;
            vec2 uvZFar = vec2(wp3.x * 0.7986 - wp3.y * 0.6018 - 4.19, wp3.x * 0.6018 + wp3.y * 0.7986 + 6.11) * freqFar;

            // True 3-axis Triplanar Albedo (near + far anti-tile -> ZERO vertical stretching on island sides at any distance!)
            vec3 rawAlbNear =
              texture2D(uRoughAlbedoTex, uvYNear).rgb * triW.y +
              texture2D(uRoughAlbedoTex, uvXNear).rgb * triW.x +
              texture2D(uRoughAlbedoTex, uvZNear).rgb * triW.z;
            vec3 rawAlbFar =
              texture2D(uRoughAlbedoTex, uvYFar).rgb * triW.y +
              texture2D(uRoughAlbedoTex, uvXFar).rgb * triW.x +
              texture2D(uRoughAlbedoTex, uvZFar).rgb * triW.z;

            vec3 linAlbNear = pow(max(rawAlbNear, vec3(0.001)), vec3(2.2));
            vec3 linAlbFar = pow(max(rawAlbFar, vec3(0.001)), vec3(2.2));

            float lumNear = dot(linAlbNear, vec3(0.299, 0.587, 0.114));
            float lumFar = dot(linAlbFar, vec3(0.299, 0.587, 0.114));
            float bladeNearH = clamp((lumNear - 0.055) / 0.26, 0.0, 1.0);
            float bladeFarH = clamp((lumFar - 0.055) / 0.26, 0.0, 1.0);

            float nearWeight = mix(0.38, 0.76, nearFade);
            float bladeH = mix(bladeFarH, bladeNearH, nearWeight);
            float crispDelta = clamp((bladeNearH - bladeFarH) * (0.42 * nearFade + 0.32 * ultraClose) * (0.45 + 0.55 * bDens), -0.26, 0.28);
            float heightFactor = clamp(bladeH + crispDelta, 0.0, 1.0);

            // True 3-axis Triplanar AO (only fetch close-range AO within 44m — skips 3 GPU fetches/px on distant terrain for mobile & 100+ FPS!)
            float aoNear = 0.78;
            if (nearFade > 0.02) {
              aoNear =
                texture2D(uRoughAoTex, uvYNear).r * triW.y +
                texture2D(uRoughAoTex, uvXNear).r * triW.x +
                texture2D(uRoughAoTex, uvZNear).r * triW.z;
            }
            float aoTexVal = mix(0.65 + bladeFarH * 0.35, aoNear, nearFade > 0.02 ? nearWeight : 0.0);
            float aoMod = mix(1.0, clamp(aoTexVal * 1.12, 0.22, 1.0), 0.36 + tDepth * 0.46 + ultraClose * 0.12);

            // Triplanar-projected organic meadow patchiness (ZERO vertical noise streaking on island cliffs!)
            vec2 triPatchCoord = wp3.xz * triW.y + wp3.zy * triW.x + wp3.xy * triW.z;
            float macroPatch = rGrassNoise(triPatchCoord * 0.075);
            float medPatch = rGrassNoise(triPatchCoord * 0.23 + vec2(11.7, 3.3));
            float accentPatch = smoothstep(0.44, 0.84, medPatch * 0.62 + bladeH * 0.38);

            vec3 photoHueVar = clamp(linAlbNear / max(0.04, lumNear), vec3(0.76), vec3(1.26));
            vec3 grassCol = mix(uRoughBaseCol, uRoughTipCol, smoothstep(0.06, 0.94, heightFactor));
            grassCol *= mix(vec3(1.0), photoHueVar, 0.30 + 0.18 * nearFade);

            float accentAmt = accentPatch * (0.14 + pVar * 0.30) * (rStyle > 1.5 ? 1.22 : 0.82);
            grassCol = mix(grassCol, uRoughAccentCol, clamp(accentAmt, 0.0, 0.52));

            float patchMod = (1.0 + (macroPatch - 0.5) * 0.22 * pVar) * aoMod;

            // Optional Manicured Mown Rough Pattern — fades cleanly to 0% on steep island cliffs so stripes NEVER stretch vertically!
            float mowOn = uRoughParamsB.w;
            vec3 mowTiltN = vec3(0.0);
            if (mowOn > 0.5) {
              float slopeSoft = smoothstep(0.58, 0.88, normalW.y);
              float effCon = uRoughMowA.w * slopeSoft;
              if (effCon > 0.005) {
                float mInvT = uRoughMowA.x;
                float mCos = uRoughMowA.y;
                float mSin = uRoughMowA.z;
                float mPat = uRoughMowB;
                vec2 mRot = vec2(wp.x * mCos - wp.y * mSin, wp.x * mSin + wp.y * mCos);
                float bladeEdge = (bladeH - 0.5) * (0.045 + 0.035 * nearFade);
                float mu = mRot.x * mInvT + bladeEdge;
                float mv = mRot.y * mInvT - bladeEdge;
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
                float mowFactor = mix(1.0 - effCon * 0.24, 1.0 + effCon * 0.22, mowVal);
                patchMod *= mowFactor;
                vec3 mowDirW = vec3(mCos, 0.0, -mSin);
                mowTiltN = mowDirW * ((mowVal - 0.5) * 0.14 * effCon);
              }
            }

            surfaceAlbedo = clamp(grassCol * patchMod, vec3(0.01), vec3(1.0));

            // Smooth 3-axis Triplanar Normal map (skip distant >44m micro-normal fetches to keep mobile GPU silky smooth!)
            vec3 triNorm = vec3(0.0);
            if (nearFade > 0.02) {
              vec3 nY = texture2D(uRoughNormalTex, uvYNear).rgb * 2.0 - 1.0;
              vec3 nX = texture2D(uRoughNormalTex, uvXNear).rgb * 2.0 - 1.0;
              vec3 nZ = texture2D(uRoughNormalTex, uvZNear).rgb * 2.0 - 1.0;
              vec3 worldNY = vec3(nY.x, 0.0, nY.y * nSign.y);
              vec3 worldNX = vec3(0.0, nX.y, nX.x * nSign.x);
              vec3 worldNZ = vec3(nZ.x * nSign.z, nZ.y, 0.0);
              float nStr = (0.38 + bDens * 0.34 + tDepth * 0.26 + ultraClose * 0.18) * (0.55 + 0.45 * nearFade);
              triNorm = (worldNY * triW.y + worldNX * triW.x + worldNZ * triW.z) * nStr;
            }
            vec3 nCand = normalW + triNorm + mowTiltN;
            normalW = length(nCand) > 1e-4 ? normalize(nCand) : normalW;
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
  const albedoTex = new Texture('/assets/textures/fringe/fringe_albedo.jpg', scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  const normalTex = new Texture('/assets/textures/fringe/fringe_normal.jpg', scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  const aoTex = new Texture('/assets/textures/fringe/fringe_ao.jpg', scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);

  const safeAniso = getSafeAnisoLevel(scene);
  const allTex = [albedoTex, normalTex, aoTex];
  for (const t of allTex) {
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = safeAniso;
  }

  const mat = new PBRMaterial('wallaceStylizedRoughMat', scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.0;
  mat.roughness = Math.max(0.84, initial.roughness);
  mat.specularIntensity = 0.04;
  mat.environmentIntensity = 0.2;
  mat.backFaceCulling = true;
  mat.twoSidedLighting = false;

  const plugin = new StylizedRoughGrassPlugin(mat, albedoTex, normalTex, aoTex);
  assignMaterialAndDisposeOrphans(scene, roughMeshes, mat);

  const update = (cfg: RoughGrassSettings) => {
    safeHexToColor3(cfg.tipHex, DEFAULT_ROUGH_GRASS.tipHex).toLinearSpaceToRef(plugin.tipLinear);
    safeHexToColor3(cfg.baseHex, DEFAULT_ROUGH_GRASS.baseHex).toLinearSpaceToRef(plugin.baseLinear);
    safeHexToColor3(cfg.accentHex, DEFAULT_ROUGH_GRASS.accentHex).toLinearSpaceToRef(plugin.accentLinear);
    plugin.tuftScaleM = cfg.tuftScaleM;
    plugin.bladeDensity = cfg.bladeDensity;
    plugin.thicknessDepth = cfg.thicknessDepth;
    plugin.windSwayStrength = 0.0;
    plugin.patchVariation = cfg.patchVariation;
    plugin.styleId = roughStyleToFloat(cfg.style);
    plugin.mownEnabled = cfg.mownEnabled ? 1.0 : 0.0;
    plugin.mownPatternId = patternToFloat(cfg.mownPattern);
    plugin.mownStripeWidthM = cfg.mownStripeWidthM;
    plugin.mownAngleRad = (cfg.mownAngleDeg * Math.PI) / 180;
    plugin.mownContrast = cfg.mownContrast;
    mat.roughness = Math.max(0.84, Math.min(1.0, cfg.roughness));
  };

  update(initial);

  return {
    material: mat,
    update,
    tick: (_timeSec: number) => {
      // Rough grass is strictly static (zero time-based UV animation)
    },
    dispose: () => {
      for (const t of allTex) t.dispose();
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
  strataScale: 1.55,
  grainDetail: 0.78,
  wetlineHeightM: 0.9,
  wetnessDarken: 0.68,
  mossBlend: 0.48,
  roughness: 0.9,
  topHex: '#d49052',
  deepHex: '#7d441f',
  mossHex: '#8fb85a',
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
      strataScale: 2.05,
      grainDetail: 0.84,
      wetlineHeightM: 0.95,
      wetnessDarken: 0.72,
      mossBlend: 0.36,
      roughness: 0.92,
      topHex: '#d9985a',
      deepHex: '#6b3617',
      mossHex: '#63961a',
    },
  },
  {
    id: 'river_pebble',
    label: 'River Pebble',
    settings: {
      style: 'river_pebble',
      strataScale: 1.75,
      grainDetail: 0.92,
      wetlineHeightM: 1.1,
      wetnessDarken: 0.74,
      mossBlend: 0.3,
      roughness: 0.85,
      topHex: '#c6ad8e',
      deepHex: '#5e4e3f',
      mossHex: '#6a9b20',
    },
  },
  {
    id: 'mossy_stone',
    label: 'Mossy Stone',
    settings: {
      style: 'mossy_stone',
      strataScale: 1.35,
      grainDetail: 0.88,
      wetlineHeightM: 1.15,
      wetnessDarken: 0.75,
      mossBlend: 0.74,
      roughness: 0.88,
      topHex: '#9a9389',
      deepHex: '#484542',
      mossHex: '#5da11c',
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
  public topLinear = new Color3(0.66, 0.28, 0.09);
  public deepLinear = new Color3(0.21, 0.06, 0.015);
  public mossLinear = new Color3(0.16, 0.37, 0.014);
  public strataScale = 1.55;
  public grainDetail = 0.78;
  public wetlineHeightM = 0.9;
  public wetnessDarken = 0.68;
  public mossBlend = 0.48;
  public styleId = 0.0;
  public waterLevelY = -16.65;
  public detailTex: Texture;
  public normalTex: Texture;

  constructor(material: PBRMaterial, detailTex: Texture, normalTex: Texture) {
    super(material, 'StylizedCreekBank', 202, { STYLIZED_CREEK_BANK: true }, true, true);
    this.detailTex = detailTex;
    this.normalTex = normalTex;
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

  public override getSamplers(samplers: string[]): void {
    samplers.push('uBankDetailTex', 'uBankNormalTex');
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

  public override isReadyForSubMesh(): boolean {
    return this.detailTex.isReady() && this.normalTex.isReady();
  }

  public override getActiveTextures(activeTextures: BaseTexture[]): void {
    activeTextures.push(this.detailTex, this.normalTex);
  }

  public override hasTexture(texture: BaseTexture): boolean {
    return texture === this.detailTex || texture === this.normalTex;
  }

  public override bindForSubMesh(
    uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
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
    const eff = subMesh.effect;
    if (eff) {
      eff.setTexture('uBankDetailTex', this.detailTex);
      eff.setTexture('uBankNormalTex', this.normalTex);
    }
  }

  public override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef STYLIZED_CREEK_BANK
          uniform sampler2D uBankDetailTex;
          uniform sampler2D uBankNormalTex;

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

          float bankFbm(vec2 p) {
            float v = 0.0;
            float a = 0.52;
            for (int k = 0; k < 3; k++) {
              v += a * bankNoise(p);
              p = p * 2.07 + vec2(17.3, -11.9);
              a *= 0.48;
            }
            return v;
          }

          // True 3D Triplanar 1024x1024 Sculpted Detail Map Sampling (R=strata, G=cobbles, B=edgeWear, A=cavityAO)
          vec4 bankSampleTriDetail(vec3 wp, vec3 tw, float freq) {
            vec4 dx = texture2D(uBankDetailTex, wp.zy * freq);
            vec4 dy = texture2D(uBankDetailTex, wp.xz * freq);
            vec4 dz = texture2D(uBankDetailTex, wp.xy * freq);
            return dx * tw.x + dy * tw.y + dz * tw.z;
          }

          // True 3D Triplanar 1024x1024 Tangent-Space Normal Map Sampling blended cleanly into world space!
          vec3 bankSampleTriNormalOffset(vec3 wp, vec3 tw, vec3 nSign, float freq) {
            vec3 nx = texture2D(uBankNormalTex, wp.zy * freq).rgb * 2.0 - 1.0;
            vec3 ny = texture2D(uBankNormalTex, wp.xz * freq).rgb * 2.0 - 1.0;
            vec3 nz = texture2D(uBankNormalTex, wp.xy * freq).rgb * 2.0 - 1.0;
            vec3 wx = vec3(0.0, nx.y, nx.x * nSign.x);
            vec3 wy = vec3(ny.x, 0.0, ny.y * nSign.y);
            vec3 wz = vec3(nz.x * nSign.z, nz.y, 0.0);
            return wx * tw.x + wy * tw.y + wz * tw.z;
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

            vec3 wp = vPositionW;
            vec3 tw = pow(abs(normalW), vec3(4.5));
            tw /= max(0.0001, tw.x + tw.y + tw.z);
            vec3 nSign = sign(normalW + vec3(1e-5));

            float camDist = length(wp - vEyePosition.xyz);
            float nearFade = 1.0 - smoothstep(14.0, 58.0, camDist);

            // Sample our 1024x1024 sculpted AAA riverbank detail map (single triplanar pass -> 3 fetches instead of 6!)
            float baseFreq = 0.21 * bScale;
            vec4 detA = bankSampleTriDetail(wp, tw, baseFreq);

            float strataH = detA.r;
            float cobbleH = detA.g;
            float edgeWear = clamp(detA.b, 0.0, 1.0);
            float cavityAO = clamp(detA.a, 0.18, 1.0);

            // Subtle macro geological tint variation + overhanging root tendrils
            float macroHue = bankFbm(wp.xz * 0.22 + vec2(wp.y * 0.35, 0.0));
            float fineSoil = bankNoise(wp.xz * (14.0 * bScale) + wp.y * 8.0);
            float hAboveWater = wp.y - wLevel;

            // Painterly sunlit chamfered edge highlight (signature Zelda/Sea-of-Thieves AAA stylized look!)
            float edgeHighlight = smoothstep(0.54, 0.88, edgeWear);
            // Rich carved shadow in ledges, rock joints & cobble crevices
            float carvedAO = mix(1.0, cavityAO, 0.55 + 0.42 * bGrain);

            vec3 bankCol = uBankDeepCol;

            if (bStyle < 0.5) {
              // 0. ALPINE CLAY: Sculpted warm terraced clay cliffs + embedded river stones + chamfered sunlit ledges!
              float clayT = clamp(strataH * 0.72 + macroHue * 0.28, 0.0, 1.0);
              bankCol = mix(uBankDeepCol, uBankTopCol, clayT);
              // Embedded smooth river stones peeking through sculpted clay wall
              float stonePeek = smoothstep(0.56, 0.82, cobbleH) * (0.42 + 0.45 * bGrain);
              vec3 stoneTintCol = mix(uBankDeepCol * 0.95, uBankTopCol * 1.12, 0.45 + (macroHue - 0.5) * 0.4);
              bankCol = mix(bankCol, stoneTintCol, stonePeek * 0.52);
              bankCol *= carvedAO;
              // Warm hand-painted sunlit rim highlight on chamfered clay ledges!
              bankCol += uBankTopCol * (edgeHighlight * 0.34 * (0.5 + 0.5 * bGrain));
            } else if (bStyle < 1.5) {
              // 1. LAYERED EARTH: Dramatic terraced sandstone/canyon cliff bands + deep shadow ledges + bright beveled edges!
              float bandStep = smoothstep(0.22, 0.78, strataH);
              vec3 ochreBand = mix(uBankDeepCol, uBankTopCol * 1.12, bandStep);
              bankCol = mix(uBankDeepCol * 0.88, ochreBand, clamp(0.35 + bandStep * 0.65, 0.0, 1.0));
              bankCol *= mix(0.62, 1.08, cavityAO);
              bankCol += uBankTopCol * (edgeHighlight * 0.42);
            } else if (bStyle < 2.5) {
              // 2. RIVER PEBBLE: Hand-sculpted multi-tone river cobbles + recessed dark mortar + sunlit stone crowns!
              float stoneFace = smoothstep(0.24, 0.78, cobbleH);
              vec3 warmCobble = mix(uBankDeepCol * 0.95, uBankTopCol * 1.18, clamp(0.35 + cobbleH * 0.65, 0.0, 1.0));
              // Natural per-area river stone hue variety (warm sandstone / cool river granite!)
              warmCobble *= vec3(1.0 + (macroHue - 0.5) * 0.28, 1.0 + (macroHue - 0.5) * 0.06, 1.0 - (macroHue - 0.5) * 0.30);
              vec3 deepMortar = uBankDeepCol * 0.44;
              bankCol = mix(deepMortar, warmCobble, stoneFace);
              bankCol *= mix(0.68, 1.06, cavityAO);
              bankCol += uBankTopCol * (edgeHighlight * 0.36 * stoneFace);
            } else {
              // 3. MOSSY STONE: Sculpted alpine granite cliff blocks + crisp sunlit bevels + emerald moss spilling through cracks!
              float blockH = clamp(strataH * 0.55 + cobbleH * 0.45, 0.0, 1.0);
              vec3 granite = mix(uBankDeepCol * 0.9, uBankTopCol * 1.10, blockH);
              granite *= mix(0.55, 1.08, cavityAO);
              granite += uBankTopCol * (edgeHighlight * 0.40);
              // Emerald moss creeping naturally inside sculpted rock seams & cracks!
              float crackMoss = (1.0 - smoothstep(0.32, 0.72, cavityAO)) * smoothstep(0.24, 0.76, macroHue) * bMoss;
              bankCol = mix(granite, uBankMossCol * (0.82 + 0.34 * fineSoil), clamp(crackMoss * 1.15, 0.0, 0.85));
            }

            // Crisp micro-soil & mineral texture grain up close!
            bankCol *= 1.0 + (fineSoil - 0.5) * (0.16 + 0.14 * nearFade) * bGrain;

            // Lush painterly grass & moss overhang spilling organically down the upper riverbank rim!
            float upFacing = smoothstep(0.38, 0.84, normalW.y);
            float aboveWaterMask = smoothstep(bWetH * 0.5, bWetH * 1.45, hAboveWater);
            float mossEdge = smoothstep(0.24, 0.74, bankFbm(wp.xz * 0.85) + (strataH - 0.5) * 0.32);
            float mossAmt = clamp(upFacing * aboveWaterMask * (0.45 + 0.55 * mossEdge) * bMoss * 1.25, 0.0, 0.94);
            // Deep soft under-moss shadow right below overhanging grass lip (kept very subtle to avoid dark seam lines!)
            float underLipShadow = (1.0 - mossAmt) * smoothstep(0.18, 0.45, normalW.y) * aboveWaterMask * bMoss * 0.06;
            bankCol *= 1.0 - underLipShadow;
            vec3 painterlyMoss = uBankMossCol * (0.84 + 0.32 * edgeWear + (fineSoil - 0.5) * 0.18);
            bankCol = mix(bankCol, painterlyMoss, mossAmt);

            // Real physical water-soaked shoreline band hugging the creek waterline!
            float wetJitter = (strataH - 0.5) * 0.28 * bWetH;
            float wetZone = 1.0 - smoothstep(-0.08, bWetH, hAboveWater + wetJitter);
            float dampDark = 1.0 - wetZone * bWetDark * 0.58;
            // Glossy wet-stone sky-specular sheen where shoreline waves splash up the bank!
            vec3 toCamB = vEyePosition.xyz - wp;
            vec3 viewDirW = length(toCamB) > 1e-4 ? normalize(toCamB) : vec3(0.0, 1.0, 0.0);
            float wetFresnel = pow(clamp(1.0 - max(0.0, dot(normalW, viewDirW)), 0.0001, 1.0), 2.4);
            float wetSpecular = wetZone * (0.16 + 0.48 * wetFresnel) * smoothstep(0.35, 0.85, cobbleH * 0.6 + edgeWear * 0.4) * bWetDark;
            float foamKiss = (1.0 - smoothstep(0.0, 0.15, abs(hAboveWater))) * bWetDark * 0.26;
            bankCol = bankCol * dampDark + vec3(0.62, 0.82, 0.92) * (wetSpecular * 0.45 + foamKiss);

            surfaceAlbedo = clamp(bankCol, vec3(0.01), vec3(1.0));

            // Single-pass Triplanar Normal Map perturbation (cuts bank fetches in half + safe normalize guard!)
            float nStr = 0.45 + bGrain * 0.52;
            vec3 nOffA = bankSampleTriNormalOffset(wp, tw, nSign, baseFreq);
            vec3 nCandBank = normalW + nOffA * nStr;
            normalW = length(nCandBank) > 1e-4 ? normalize(nCandBank) : normalW;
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
  const safeAniso = getSafeAnisoLevel(scene);
  const detailTex = new Texture('/assets/textures/bank_aaa_detail.webp', scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  detailTex.wrapU = Texture.WRAP_ADDRESSMODE;
  detailTex.wrapV = Texture.WRAP_ADDRESSMODE;
  detailTex.anisotropicFilteringLevel = safeAniso;

  const normalTex = new Texture('/assets/textures/bank_aaa_normal.webp', scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  normalTex.wrapU = Texture.WRAP_ADDRESSMODE;
  normalTex.wrapV = Texture.WRAP_ADDRESSMODE;
  normalTex.anisotropicFilteringLevel = safeAniso;

  const mat = new PBRMaterial('wallaceStylizedBankMat', scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.0;
  mat.roughness = Math.max(0.76, initial.roughness);
  mat.specularIntensity = 0.11;
  mat.environmentIntensity = 0.22;
  // Two-sided on creek banks so shoreline walls stay 100% solid from every angle!
  mat.backFaceCulling = false;
  mat.twoSidedLighting = true;

  const plugin = new StylizedBankPlugin(mat, detailTex, normalTex);
  plugin.waterLevelY = waterLevelY;

  assignMaterialAndDisposeOrphans(scene, bankMeshes, mat);

  const update = (cfg: BankMaterialSettings) => {
    safeHexToColor3(cfg.topHex, DEFAULT_BANK_MATERIAL.topHex).toLinearSpaceToRef(plugin.topLinear);
    safeHexToColor3(cfg.deepHex, DEFAULT_BANK_MATERIAL.deepHex).toLinearSpaceToRef(plugin.deepLinear);
    safeHexToColor3(cfg.mossHex, DEFAULT_BANK_MATERIAL.mossHex).toLinearSpaceToRef(plugin.mossLinear);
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
      detailTex.dispose();
      normalTex.dispose();
      mat.dispose();
    },
  };
}

// ============================================================================
// PARAMETRIC STYLIZED BUNKER SAND PBR (AAA Sculpted Raked Sand, Dunes & Quartz!)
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
  style: 'golden_dunes',
  rakeWidthM: 0.44,
  rakeAngleDeg: 98,
  rakeDepth: 0.86,
  sandGrain: 0.32,
  duneWaves: 1.0,
  roughness: 0.96,
  lightHex: '#ffeec7',
  shadowHex: '#ded3bf',
  accentHex: '#eee1d0',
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
    settings: {
      style: 'tour_raked',
      rakeWidthM: 0.44,
      rakeAngleDeg: 32,
      rakeDepth: 0.72,
      sandGrain: 0.76,
      duneWaves: 0.48,
      roughness: 0.92,
      lightHex: '#f8e6bb',
      shadowHex: '#cba462',
      accentHex: '#e5c481',
    },
  },
  {
    id: 'alpine_silica',
    label: 'Alpine Silica',
    settings: {
      style: 'alpine_silica',
      rakeWidthM: 0.34,
      rakeAngleDeg: 40,
      rakeDepth: 0.64,
      sandGrain: 0.84,
      duneWaves: 0.36,
      roughness: 0.9,
      lightHex: '#fcf6e6',
      shadowHex: '#d5c7ab',
      accentHex: '#ede1c4',
    },
  },
  {
    id: 'golden_dunes',
    label: 'Golden Dunes',
    settings: { ...DEFAULT_BUNKER_SAND },
  },
  {
    id: 'warm_coastal',
    label: 'Warm Coastal',
    settings: {
      style: 'warm_coastal',
      rakeWidthM: 0.52,
      rakeAngleDeg: 55,
      rakeDepth: 0.58,
      sandGrain: 0.88,
      duneWaves: 0.66,
      roughness: 0.94,
      lightHex: '#f0d8a5',
      shadowHex: '#b3884d',
      accentHex: '#d4ac6f',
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
  public lightLinear = new Color3(0.93, 0.79, 0.49);
  public shadowLinear = new Color3(0.59, 0.37, 0.12);
  public accentLinear = new Color3(0.78, 0.55, 0.22);
  public rakeWidthM = 0.44;
  public rakeAngleRad = (32 * Math.PI) / 180;
  public rakeDepth = 0.72;
  public sandGrain = 0.76;
  public duneWaves = 0.48;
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

          float sandFbm(vec2 p) {
            return sandNoise(p) * 0.58 + sandNoise(p * 2.13 + vec2(9.1, -5.7)) * 0.28 + sandNoise(p * 4.37 + vec2(-3.4, 8.2)) * 0.14;
          }

          // Analytical sculpted heightfield for PGA Tour bunker raking & wind-carved sand dunes!
          float evalBunkerHeight(vec2 rot, float gentleCurve, float invRW, float sDunes, float sStyle) {
            float phase = (rot.x * invRW + gentleCurve) * 6.2831853;
            float baseWave = max(0.001, 0.5 + 0.5 * sin(phase));
            float crispRake = pow(baseWave, 1.35);
            float fineTines = (0.5 + 0.5 * sin(phase * 3.0 + 0.5)) * 0.18;
            float windDrift = 0.5 + 0.5 * sin(rot.x * 0.72 + rot.y * 0.38 + gentleCurve * 2.6);
            float crossRipple = 0.5 + 0.5 * sin(rot.y * (invRW * 0.62) + gentleCurve * 1.8);
            if (sStyle > 1.5 && sStyle < 2.5) {
              return mix(crispRake, windDrift * 0.7 + crossRipple * 0.3, 0.52);
            } else if (sStyle >= 2.5) {
              return mix(crispRake * 0.75 + fineTines, windDrift * 0.65 + crossRipple * 0.35, 0.44);
            }
            return mix(crispRake * 0.84 + fineTines, windDrift, sDunes * 0.28);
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

            // Distance-faded razor-sharp close-up quartz micro-grain & crystalline sunlight sparkle!
            float camDist = length(vPositionW - vEyePosition.xyz);
            float nearFade = 1.0 - smoothstep(10.0, 44.0, camDist);
            float ultraClose = 1.0 - smoothstep(3.5, 20.0, camDist);

            // Precompute FBM curve ONCE instead of 3x inside finite-difference taps (3x less ALU!)
            float eps = 0.035;
            float gentleCurve = (sandFbm(rot * 0.26) - 0.5) * (0.48 + sDunes * 1.15);
            float hC = evalBunkerHeight(rot, gentleCurve, invRW, sDunes, sStyle);
            float hX = evalBunkerHeight(rot + vec2(eps, 0.0), gentleCurve, invRW, sDunes, sStyle);
            float hY = evalBunkerHeight(rot + vec2(0.0, eps), gentleCurve, invRW, sDunes, sStyle);
            float dHdX = clamp((hX - hC) / eps, -4.0, 4.0);
            float dHdY = clamp((hY - hC) / eps, -4.0, 4.0);

            // Multi-scale sand grains + tiny natural warm shell flecks + sunlit quartz mica glints!
            float macroDrift = sandFbm(rot * 0.35);
            float grainMed = sandNoise(rot * 16.0);
            float grainFine = sandNoise(rot * 52.0);
            float grainMicro = sandNoise(rot * 118.0);
            float shellSpeck = smoothstep(0.86, 0.96, sandNoise(rot * 34.0)) * sGrain * nearFade;
            float sparkleCell = sandHash(floor(vPositionW.xz * 82.0));
            float sparkle = smoothstep(0.90, 0.995, sparkleCell) * sGrain * (0.16 * nearFade + 0.22 * ultraClose);

            // Natural PGA bunker wall lip shading (steeper bunker lips get subtly warmer deeper shadow!)
            float lipSlope = 1.0 - smoothstep(0.68, 0.96, normalW.y);

            // Blend sunlit raked ridge -> warm shadow trough -> golden drift accent
            float troughMix = clamp(mix(0.5, hC, 0.24 + rDepth * 0.76), 0.0, 1.0);
            vec3 sandCol = mix(uSandShadowCol, uSandLightCol, troughMix);
            sandCol = mix(sandCol, uSandAccentCol, clamp((1.0 - macroDrift) * 0.32 * sDunes + lipSlope * 0.45, 0.0, 0.65));
            // Subtle warm pebble/shell flecks & crisp close-up mineral grain
            sandCol = mix(sandCol, uSandShadowCol * 0.88, shellSpeck * 0.28);
            sandCol *= 1.0 + (grainMed - 0.5) * 0.11 * sGrain + ((grainFine - 0.5) * 0.14 + (grainMicro - 0.5) * 0.12 * ultraClose) * sGrain * nearFade;
            sandCol *= 1.0 - lipSlope * 0.14;
            sandCol += vec3(sparkle * 1.05, sparkle * 1.0, sparkle * 0.90);

            surfaceAlbedo = clamp(sandCol, vec3(0.02), vec3(1.0));

            // Perturb world normal directly from sculpted rake heightfield gradient + crisp micro-grain!
            vec3 rakeT = vec3(sCos, 0.0, -sSin);
            vec3 rakeB = vec3(sSin, 0.0,  sCos);
            float slopeScale = rDepth * 0.11;
            float gritBump = ((grainFine - 0.5) * 0.20 + (grainMicro - 0.5) * 0.16 * ultraClose) * sGrain * nearFade;
            vec3 nCandSand = normalW - rakeT * (dHdX * slopeScale - gritBump) - rakeB * (dHdY * slopeScale - gritBump);
            normalW = length(nCandSand) > 1e-4 ? normalize(nCandSand) : normalW;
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
  assignMaterialAndDisposeOrphans(scene, bunkerMeshes, mat);

  const update = (cfg: BunkerSandSettings) => {
    safeHexToColor3(cfg.lightHex, DEFAULT_BUNKER_SAND.lightHex).toLinearSpaceToRef(plugin.lightLinear);
    safeHexToColor3(cfg.shadowHex, DEFAULT_BUNKER_SAND.shadowHex).toLinearSpaceToRef(plugin.shadowLinear);
    safeHexToColor3(cfg.accentHex, DEFAULT_BUNKER_SAND.accentHex).toLinearSpaceToRef(plugin.accentLinear);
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

// ============================================================================
// PARAMETRIC STYLIZED BUNKER FRINGE / LIP GRASS PBR (Overhanging Collar Turf!)
// ============================================================================

export type BunkerFringeStyleId = 'tour_lip' | 'links_fescue' | 'emerald_collar' | 'sandy_rim';

export interface BunkerFringeSettings {
  style: BunkerFringeStyleId;
  /** World-space scale of tufted grass clumps along bunker collar (0.25 .. 1.6 m) */
  tuftScaleM: number;
  /** Fine overhanging grass blade crispness & fiber detail (0 .. 1) */
  bladeDetail: number;
  /** Warm sandy root dust dusting the lower/steeper lip edge meeting sand (0 .. 1) */
  sandDustBlend: number;
  /** Recessed overhang shadow depth along bunker lip bevel (0 .. 1) */
  lipShadowDepth: number;
  /** Velvety matte turf roughness (0.82 .. 1.0) */
  roughness: number;
  /** Sunlit overhanging grass tip color */
  tipHex: string;
  /** Rich deeper shaded collar thatch color */
  baseHex: string;
  /** Warm sandy dust / dry links grass accent color */
  sandEdgeHex: string;
}

export const DEFAULT_BUNKER_FRINGE: BunkerFringeSettings = {
  style: 'tour_lip',
  tuftScaleM: 0.68,
  bladeDetail: 0.84,
  sandDustBlend: 0.34,
  lipShadowDepth: 0.46,
  roughness: 0.96,
  tipHex: '#a0d151',
  baseHex: '#7fa65a',
  sandEdgeHex: '#f2e2c2',
};

export interface BunkerFringePreset {
  id: BunkerFringeStyleId;
  label: string;
  settings: BunkerFringeSettings;
}

export const BUNKER_FRINGE_PRESETS: BunkerFringePreset[] = [
  {
    id: 'tour_lip',
    label: 'Tour Lip',
    settings: { ...DEFAULT_BUNKER_FRINGE },
  },
  {
    id: 'links_fescue',
    label: 'Links Fescue',
    settings: {
      style: 'links_fescue',
      tuftScaleM: 0.56,
      bladeDetail: 0.92,
      sandDustBlend: 0.54,
      lipShadowDepth: 0.58,
      roughness: 0.97,
      tipHex: '#9ec44a',
      baseHex: '#6c8d42',
      sandEdgeHex: '#ebd6a6',
    },
  },
  {
    id: 'emerald_collar',
    label: 'Emerald Collar',
    settings: {
      style: 'emerald_collar',
      tuftScaleM: 0.78,
      bladeDetail: 0.78,
      sandDustBlend: 0.16,
      lipShadowDepth: 0.38,
      roughness: 0.95,
      tipHex: '#89c93c',
      baseHex: '#598f2c',
      sandEdgeHex: '#d5cf8e',
    },
  },
  {
    id: 'sandy_rim',
    label: 'Sandy Coastal',
    settings: {
      style: 'sandy_rim',
      tuftScaleM: 0.64,
      bladeDetail: 0.86,
      sandDustBlend: 0.76,
      lipShadowDepth: 0.52,
      roughness: 0.95,
      tipHex: '#a4cc56',
      baseHex: '#7e9956',
      sandEdgeHex: '#faebc8',
    },
  },
];

function bunkerFringeStyleToFloat(s: BunkerFringeStyleId): number {
  if (s === 'tour_lip') return 0.0;
  if (s === 'links_fescue') return 1.0;
  if (s === 'emerald_collar') return 2.0;
  return 3.0;
}

/**
 * Upgraded 1K Triplanar Photographic PBR Bunker Lip / Collar MaterialPlugin:
 * Uses the crisp 1K short-grass Albedo, Normal & AO maps via branchless 2-plane triplanar projection
 * so BOTH horizontal collar rims and steep vertical bunker-lip walls stay razor-sharp with ZERO blotchiness!
 * Every Dev Zone slider, color swatch & preset drives visible, physically coherent GPU updates.
 */
class StylizedBunkerFringePlugin extends MaterialPluginBase {
  public tipLinear = new Color3(0.35, 0.64, 0.08);
  public baseLinear = new Color3(0.21, 0.38, 0.10);
  public sandEdgeLinear = new Color3(0.88, 0.76, 0.54);
  public tuftScaleM = 0.68;
  public bladeDetail = 0.84;
  public sandDustBlend = 0.34;
  public lipShadowDepth = 0.46;
  public styleId = 0.0;
  public albedoTex: Texture;
  public normalTex: Texture;
  public aoTex: Texture;

  constructor(material: PBRMaterial, albedoTex: Texture, normalTex: Texture, aoTex: Texture) {
    super(material, 'StylizedBunkerFringe', 204, { STYLIZED_BUNKER_FRINGE: true }, true, true);
    this.albedoTex = albedoTex;
    this.normalTex = normalTex;
    this.aoTex = aoTex;
    this._enable(true);
  }

  public override getClassName(): string {
    return 'StylizedBunkerFringePlugin';
  }

  public override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  public override prepareDefines(defines: MaterialDefines): void {
    defines['STYLIZED_BUNKER_FRINGE'] = true;
  }

  public override getSamplers(samplers: string[]): void {
    samplers.push('uBFringeAlbedoTex', 'uBFringeNormalTex', 'uBFringeAoTex');
  }

  public override getUniforms() {
    return {
      ubo: [
        { name: 'uBFringeTipCol', size: 3, type: 'vec3' },
        { name: 'uBFringeBaseCol', size: 3, type: 'vec3' },
        { name: 'uBFringeSandCol', size: 3, type: 'vec3' },
        { name: 'uBFringeParamsA', size: 4, type: 'vec4' }, // x=invScale, y=bladeDetail, z=sandDust, w=lipShadow
        { name: 'uBFringeParamsB', size: 4, type: 'vec4' }, // x=styleId, y=0, z=0, w=0
      ],
      fragment: `
        #ifdef STYLIZED_BUNKER_FRINGE
          uniform vec3 uBFringeTipCol;
          uniform vec3 uBFringeBaseCol;
          uniform vec3 uBFringeSandCol;
          uniform vec4 uBFringeParamsA;
          uniform vec4 uBFringeParamsB;
        #endif
      `,
    };
  }

  public override isReadyForSubMesh(): boolean {
    return this.albedoTex.isReady() && this.normalTex.isReady() && this.aoTex.isReady();
  }

  public override getActiveTextures(activeTextures: BaseTexture[]): void {
    activeTextures.push(this.albedoTex, this.normalTex, this.aoTex);
  }

  public override hasTexture(texture: BaseTexture): boolean {
    return texture === this.albedoTex || texture === this.normalTex || texture === this.aoTex;
  }

  public override bindForSubMesh(
    uniformBuffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ): void {
    uniformBuffer.updateColor3('uBFringeTipCol', this.tipLinear);
    uniformBuffer.updateColor3('uBFringeBaseCol', this.baseLinear);
    uniformBuffer.updateColor3('uBFringeSandCol', this.sandEdgeLinear);
    uniformBuffer.updateFloat4(
      'uBFringeParamsA',
      1.0 / Math.max(0.22, this.tuftScaleM),
      this.bladeDetail,
      this.sandDustBlend,
      this.lipShadowDepth,
    );
    uniformBuffer.updateFloat4('uBFringeParamsB', this.styleId, 0.0, 0.0, 0.0);
    const eff = subMesh.effect;
    if (eff) {
      eff.setTexture('uBFringeAlbedoTex', this.albedoTex);
      eff.setTexture('uBFringeNormalTex', this.normalTex);
      eff.setTexture('uBFringeAoTex', this.aoTex);
    }
  }

  public override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef STYLIZED_BUNKER_FRINGE
          uniform sampler2D uBFringeAlbedoTex;
          uniform sampler2D uBFringeNormalTex;
          uniform sampler2D uBFringeAoTex;

          float bfHash(vec2 p) {
            p = fract(p * vec2(157.3, 349.7));
            p += dot(p, p + 31.71);
            return fract(p.x * p.y);
          }

          float bfNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = bfHash(i);
            float b = bfHash(i + vec2(1.0, 0.0));
            float c = bfHash(i + vec2(0.0, 1.0));
            float d = bfHash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef STYLIZED_BUNKER_FRINGE
          {
            float invS = uBFringeParamsA.x;
            float bDet = uBFringeParamsA.y;
            float sDust = uBFringeParamsA.z;
            float lipSh = uBFringeParamsA.w;
            float fStyle = uBFringeParamsB.x;

            vec3 wp = vPositionW;
            // Crisp branchless 2-plane triplanar UV (top + dominant wall axis -> ZERO stretching on vertical bunker lips!)
            vec3 absN = abs(normalW);
            float topWeight = clamp(smoothstep(0.30, 0.76, absN.y), 0.0, 1.0);
            float sideWeight = 1.0 - topWeight;
            float useXSide = step(absN.z, absN.x);
            vec3 nSign = sign(normalW + vec3(1e-5));

            float camDist = length(wp - vEyePosition.xyz);
            float nearFade = 1.0 - smoothstep(10.0, 44.0, camDist);
            float ultraClose = 1.0 - smoothstep(2.5, 16.0, camDist);

            // Anti-tiled rotated secondary coordinate so collar never shows repeating texture seams
            vec2 wpRotXZ = vec2(
              wp.x * 0.7986 - wp.z * 0.6018 + 6.13,
              wp.x * 0.6018 + wp.z * 0.7986 - 4.27
            );

            // Style-tuned blade frequency (Links Fescue is finer/wilder; Emerald Collar is plush & even!)
            float styleScale = (fStyle > 0.5 && fStyle < 1.5) ? 1.22 : (fStyle > 1.5 && fStyle < 2.5) ? 0.88 : 1.0;
            float freqNear = clamp(0.78 * invS * styleScale, 0.36, 1.95);
            float freqFar = freqNear * 0.44;

            vec2 uvTopNear = wp.xz * freqNear;
            vec2 uvTopFar = wpRotXZ * freqFar;
            vec2 uvSideNear = mix(wp.xy, wp.zy, useXSide) * freqNear;

            // Sample crisp 1K photographic grass Albedo + AO (zero blotchy procedural Voronoi!)
            vec3 albTopNear = texture2D(uBFringeAlbedoTex, uvTopNear).rgb;
            vec3 albSideNear = texture2D(uBFringeAlbedoTex, uvSideNear).rgb;
            vec3 rawAlbNear = mix(albSideNear, albTopNear, topWeight);
            vec3 rawAlbFar = texture2D(uBFringeAlbedoTex, uvTopFar).rgb;

            vec3 linAlbNear = pow(max(rawAlbNear, vec3(0.001)), vec3(2.2));
            vec3 linAlbFar = pow(max(rawAlbFar, vec3(0.001)), vec3(2.2));

            float lumNear = dot(linAlbNear, vec3(0.299, 0.587, 0.114));
            float lumFar = dot(linAlbFar, vec3(0.299, 0.587, 0.114));
            float bladeNearH = clamp((lumNear - 0.055) / 0.26, 0.0, 1.0);
            float bladeFarH = clamp((lumFar - 0.055) / 0.26, 0.0, 1.0);

            float nearWeight = mix(0.42, 0.80, nearFade);
            float bladeH = mix(bladeFarH, bladeNearH, nearWeight);
            float crispDelta = clamp((bladeNearH - bladeFarH) * (0.45 * nearFade + 0.34 * ultraClose) * (0.35 + 0.65 * bDet), -0.28, 0.30);
            float heightF = clamp(bladeH + crispDelta, 0.0, 1.0);

            // 1K grass crevice Ambient Occlusion modulated cleanly by Lip Overhang Shadow & Blade Detail
            float aoNear = texture2D(uBFringeAoTex, mix(uvSideNear, uvTopNear, topWeight)).r;
            float aoTexVal = mix(0.68 + bladeFarH * 0.32, aoNear, nearWeight);
            float aoMod = mix(1.0, clamp(aoTexVal * 1.10, 0.24, 1.0), 0.28 + bDet * 0.36 + lipSh * 0.28);

            // Subtle natural organic meadow variation (fine-grained, never blotchy!)
            float medVar = bfNoise(wp.xz * (0.95 * invS) + vec2(3.1, -2.7));
            vec3 photoHueVar = clamp(linAlbNear / max(0.04, lumNear), vec3(0.80), vec3(1.22));
            vec3 turfCol = mix(uBFringeBaseCol, uBFringeTipCol, smoothstep(0.06, 0.94, heightF));
            turfCol *= mix(vec3(1.0), photoHueVar, 0.28 + 0.18 * nearFade);
            turfCol *= (0.92 + 0.16 * medVar);

            // Steepness along the overhanging bunker lip wall (0 = flat top grass, 1 = steep wall dipping into bunker sand!)
            float steepLip = 1.0 - smoothstep(0.38, 0.92, normalW.y);
            // Crisp fine-grained sand dusting & dry fescue edge feathering along the sand-meeting rim!
            float sandGrain = bfNoise(wp.xz * 18.0 + vec2(wp.y * 14.0, 0.0));
            float dustPatch = bfNoise(wp.xz * 2.8 + vec2(wp.y * 2.4, -1.9));
            float sandMask;
            if (fStyle > 0.5 && fStyle < 1.5) {
              // Links Fescue: wispy golden fescue streaks across both top collar & lip face
              sandMask = clamp((steepLip * 0.65 + smoothstep(0.32, 0.82, dustPatch * 0.65 + heightF * 0.35) * 0.55) * sDust, 0.0, 0.86);
            } else if (fStyle > 2.5) {
              // Sandy Coastal: generous windblown creamy sand climbing up the lower lip
              sandMask = clamp((steepLip * 0.88 + (1.0 - heightF) * 0.35 + dustPatch * 0.28) * sDust, 0.0, 0.92);
            } else {
              // Tour Lip / Emerald Collar: clean organic sand dusting hugging steep lip crevices & roots
              sandMask = clamp((steepLip * 0.78 + (1.0 - heightF) * 0.24) * (0.42 + 0.58 * dustPatch) * sDust, 0.0, 0.84);
            }
            vec3 dustySandCol = uBFringeSandCol * (0.90 + 0.20 * sandGrain);
            turfCol = mix(turfCol, dustySandCol, sandMask);

            // Tactile bunker overhang shadow depth along steep lip rim (responsive to Lip Overhang Shadow slider!)
            float lipAO = 1.0 - steepLip * lipSh * 0.44;
            surfaceAlbedo = clamp(turfCol * aoMod * lipAO, vec3(0.01), vec3(1.0));

            // Crisp 1K triplanar Normal Map perturbation matching Rough & Fringe grass fidelity!
            vec3 nTop = texture2D(uBFringeNormalTex, uvTopNear).rgb * 2.0 - 1.0;
            vec3 nSide = texture2D(uBFringeNormalTex, uvSideNear).rgb * 2.0 - 1.0;
            vec3 worldNTop = vec3(nTop.x, 0.0, nTop.y * nSign.y);
            vec3 worldNSide = mix(
              vec3(nSide.x * nSign.z, nSide.y, 0.0),
              vec3(0.0, nSide.y, nSide.x * nSign.x),
              useXSide
            );
            float nStr = (0.34 + bDet * 0.56 + ultraClose * 0.16) * (0.55 + 0.45 * nearFade);
            vec3 triNorm = (worldNTop * topWeight + worldNSide * sideWeight) * nStr;
            vec3 nCandBF = normalW + triNorm;
            normalW = length(nCandBF) > 1e-4 ? normalize(nCandBF) : normalW;
          }
        #endif
      `,
    };
  }
}

export interface StylizedBunkerFringeRig {
  material: PBRMaterial;
  update: (settings: BunkerFringeSettings) => void;
  dispose: () => void;
}

export function createStylizedBunkerFringeMaterial(
  scene: Scene,
  bunkerFringeMeshes: AbstractMesh[],
  initial: BunkerFringeSettings,
): StylizedBunkerFringeRig {
  const albedoTex = new Texture('/assets/textures/fringe/fringe_albedo.jpg', scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  const normalTex = new Texture('/assets/textures/fringe/fringe_normal.jpg', scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);
  const aoTex = new Texture('/assets/textures/fringe/fringe_ao.jpg', scene, false, true, Texture.TRILINEAR_SAMPLINGMODE);

  const safeAniso = getSafeAnisoLevel(scene);
  const allTex = [albedoTex, normalTex, aoTex];
  for (const t of allTex) {
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = safeAniso;
  }

  const mat = new PBRMaterial('wallaceStylizedBunkerFringeMat', scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.0;
  mat.roughness = Math.max(0.82, initial.roughness);
  mat.specularIntensity = 0.04;
  mat.environmentIntensity = 0.2;
  mat.backFaceCulling = false;
  mat.twoSidedLighting = true;

  const plugin = new StylizedBunkerFringePlugin(mat, albedoTex, normalTex, aoTex);
  assignMaterialAndDisposeOrphans(scene, bunkerFringeMeshes, mat);

  const update = (cfg: BunkerFringeSettings) => {
    safeHexToColor3(cfg.tipHex, DEFAULT_BUNKER_FRINGE.tipHex).toLinearSpaceToRef(plugin.tipLinear);
    safeHexToColor3(cfg.baseHex, DEFAULT_BUNKER_FRINGE.baseHex).toLinearSpaceToRef(plugin.baseLinear);
    safeHexToColor3(cfg.sandEdgeHex, DEFAULT_BUNKER_FRINGE.sandEdgeHex).toLinearSpaceToRef(plugin.sandEdgeLinear);
    plugin.tuftScaleM = cfg.tuftScaleM;
    plugin.bladeDetail = cfg.bladeDetail;
    plugin.sandDustBlend = cfg.sandDustBlend;
    plugin.lipShadowDepth = cfg.lipShadowDepth;
    plugin.styleId = bunkerFringeStyleToFloat(cfg.style);
    mat.roughness = Math.max(0.82, Math.min(1.0, cfg.roughness));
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
    if (Math.abs(wm.determinant()) <= 1e-8) {
      if (wasFrozen) mesh.freezeWorldMatrix();
      continue;
    }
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
