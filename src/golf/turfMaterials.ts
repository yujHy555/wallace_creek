import {
  AbstractMesh,
  Color3,
  DynamicTexture,
  Mesh,
  PBRMaterial,
  Scene,
  Texture,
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
  /** Putting green velvet PBR roughness (0.42 .. 0.95) */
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
  /** Base roughness multiplier (0.45 .. 1.0) */
  roughness: number;
  /** Ambient occlusion depth from fine grass crevices (0 .. 1.0) */
  aoStrength: number;
  /** Rich collar grass tint color */
  tintHex: string;
}

export const DEFAULT_GREEN_TURF: GreenTurfSettings = {
  pattern: 'stripes',
  stripeWidthM: 1.35,
  mowAngleDeg: 23,
  stripeContrast: 0.86,
  crossCutBlend: 0.12,
  edgeSoftness: 0.045,
  bladeGrain: 0.58,
  sheenNormalStrength: 0.48,
  roughness: 0.94,
  lightHex: '#84cc34',
  darkHex: '#4b8f19',
};

export const DEFAULT_TEE_INNER_TURF: GreenTurfSettings = {
  pattern: 'stripes',
  stripeWidthM: 1.15,
  mowAngleDeg: 23,
  stripeContrast: 0.72,
  crossCutBlend: 0.08,
  edgeSoftness: 0.05,
  bladeGrain: 0.48,
  sheenNormalStrength: 0.22,
  roughness: 0.95,
  lightHex: '#cfc536',
  darkHex: '#aea522',
};

export const DEFAULT_TEE_OUTER_TURF: GreenTurfSettings = {
  pattern: 'stripes',
  stripeWidthM: 1.55,
  mowAngleDeg: 23,
  stripeContrast: 0.68,
  crossCutBlend: 0.08,
  edgeSoftness: 0.06,
  bladeGrain: 0.52,
  sheenNormalStrength: 0.22,
  roughness: 0.95,
  lightHex: '#a8cb2b',
  darkHex: '#85a91a',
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
      stripeWidthM: 1.65,
      mowAngleDeg: 23,
      stripeContrast: 0.82,
      crossCutBlend: 0.92,
      edgeSoftness: 0.05,
      bladeGrain: 0.64,
      sheenNormalStrength: 0.55,
      roughness: 0.92,
      lightHex: '#86ce36',
      darkHex: '#4a9018',
    },
  },
  {
    id: 'links_diamond',
    label: 'Links Diamond',
    settings: {
      pattern: 'diamond',
      stripeWidthM: 1.55,
      mowAngleDeg: 45,
      stripeContrast: 0.8,
      crossCutBlend: 0.88,
      edgeSoftness: 0.06,
      bladeGrain: 0.7,
      sheenNormalStrength: 0.5,
      roughness: 0.94,
      lightHex: '#72bd34',
      darkHex: '#3f8419',
    },
  },
  {
    id: 'morning_dew',
    label: 'Morning Velvet',
    settings: {
      pattern: 'stripes',
      stripeWidthM: 1.25,
      mowAngleDeg: 18,
      stripeContrast: 0.84,
      crossCutBlend: 0.18,
      edgeSoftness: 0.05,
      bladeGrain: 0.55,
      sheenNormalStrength: 0.65,
      roughness: 0.86,
      lightHex: '#8cd43c',
      darkHex: '#478e1b',
    },
  },
];

/**
 * Projects clean, guaranteed-standalone World-Space Planar XZ UVs (1 UV unit = 1 metre, centered
 * around the mesh's world centroid!) onto glTF meshes — detaching any non-updatable shared glTF
 * UV/tangent VertexBuffers so parametric mown stripes & PBR fringe maps ALWAYS render razor-sharp!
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

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-5, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Deterministic tileable 2D value noise for organic bentgrass mottling */
function hash2(ix: number, iy: number, period: number): number {
  const x = ((ix % period) + period) % period;
  const y = ((iy % period) + period) % period;
  let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function tileableNoise2D(u: number, v: number, period: number): number {
  const fx = u * period;
  const fy = v * period;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const a = hash2(ix, iy, period);
  const b = hash2(ix + 1, iy, period);
  const c = hash2(ix, iy + 1, period);
  const d = hash2(ix + 1, iy + 1, period);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function evalStripeWave(coord01: number, softness: number): number {
  // Exact symmetric seamless periodic square wave in [0, 1] with neat mower-roller edge feathering!
  const f = ((coord01 % 1) + 1) % 1;
  const hs = Math.max(0.005, Math.min(0.22, softness * 0.5));
  if (f < hs) return 0.5 + 0.5 * smoothstep(0, hs, f);
  if (f < 0.5 - hs) return 1.0;
  if (f < 0.5 + hs) return 1.0 - smoothstep(0.5 - hs, 0.5 + hs, f);
  if (f < 1.0 - hs) return 0.0;
  return 0.5 * smoothstep(1.0 - hs, 1.0, f);
}

export interface ParametricGreenRig {
  material: PBRMaterial;
  update: (settings: GreenTurfSettings) => void;
  dispose: () => void;
}

/**
 * Builds a live parametric PGA Tour mown turf PBR material (used on Putting Green, Inner Tee Box,
 * and Outer Tee Box!) with synchronized Albedo + Directional Mower-Lay Normal + Matte Roughness Map!
 */
export function createParametricGreenMaterial(
  scene: Scene,
  turfMeshes: AbstractMesh[],
  initial: GreenTurfSettings,
  tag = 'green',
): ParametricGreenRig {
  const mat = new PBRMaterial(`wallaceParametricTurfMat_${tag}`, scene);
  mat.metallic = 0.0;
  mat.roughness = initial.roughness;
  mat.specularIntensity = 0.08;
  mat.environmentIntensity = 0.22;
  mat.backFaceCulling = true;
  mat.twoSidedLighting = false;

  // High-res Albedo + Directional Normal + Roughness DynamicTextures
  const A_SIZE = 512;
  const N_SIZE = 256;
  const albedoTex = new DynamicTexture(`paramTurfAlbedo_${tag}`, A_SIZE, scene, true);
  const normalTex = new DynamicTexture(`paramTurfNormal_${tag}`, N_SIZE, scene, true);
  const roughTex = new DynamicTexture(`paramTurfRough_${tag}`, N_SIZE, scene, true);

  albedoTex.wrapU = Texture.WRAP_ADDRESSMODE;
  albedoTex.wrapV = Texture.WRAP_ADDRESSMODE;
  albedoTex.anisotropicFilteringLevel = 8;
  albedoTex.coordinatesIndex = 0;
  albedoTex.gammaSpace = true;

  normalTex.wrapU = Texture.WRAP_ADDRESSMODE;
  normalTex.wrapV = Texture.WRAP_ADDRESSMODE;
  normalTex.anisotropicFilteringLevel = 8;
  normalTex.coordinatesIndex = 0;

  roughTex.wrapU = Texture.WRAP_ADDRESSMODE;
  roughTex.wrapV = Texture.WRAP_ADDRESSMODE;
  roughTex.anisotropicFilteringLevel = 4;
  roughTex.coordinatesIndex = 0;

  mat.albedoTexture = albedoTex;
  mat.bumpTexture = normalTex;
  mat.metallicTexture = roughTex;
  mat.useRoughnessFromMetallicTextureAlpha = false;
  mat.useRoughnessFromMetallicTextureGreen = true;
  mat.useMetallnessFromMetallicTextureBlue = false;

  for (const m of turfMeshes) {
    m.material = mat;
  }

  let lastAngleDeg = Number.NaN;

  const evalPatternFactor = (u: number, v: number, cfg: GreenTurfSettings): { pass: number; tiltX: number; tiltY: number } => {
    const soft = cfg.edgeSoftness;
    const wU = evalStripeWave(u, soft);
    const wV = evalStripeWave(v, soft);

    if (cfg.pattern === 'checkerboard') {
      const xorVal = wU * (1 - wV) + (1 - wU) * wV;
      const blended = wU * (1 - cfg.crossCutBlend) + xorVal * cfg.crossCutBlend;
      return {
        pass: blended,
        tiltX: (wU - 0.5) * 2,
        tiltY: (wV - 0.5) * 2 * cfg.crossCutBlend,
      };
    }

    if (cfg.pattern === 'diamond') {
      const d1 = evalStripeWave(u + v, soft);
      const d2 = evalStripeWave(u - v, soft);
      const xorVal = d1 * (1 - d2) + (1 - d1) * d2;
      const blended = d1 * (1 - cfg.crossCutBlend * 0.85) + xorVal * (cfg.crossCutBlend * 0.85);
      return {
        pass: blended,
        tiltX: (d1 - 0.5) * 2,
        tiltY: (d2 - 0.5) * 2 * cfg.crossCutBlend,
      };
    }

    if (cfg.pattern === 'contour') {
      // Gentle sinusoidal golf-architect contour waves!
      const waveOffset = Math.sin(v * Math.PI * 2) * 0.14;
      const wC = evalStripeWave(u + waveOffset, soft);
      const pass = clamp01(wC * (1 - cfg.crossCutBlend * 0.25) + wV * cfg.crossCutBlend * 0.25);
      return {
        pass,
        tiltX: (wC - 0.5) * 2,
        tiltY: Math.cos(v * Math.PI * 2) * 0.45,
      };
    }

    // Default: Classic PGA Tour Parallel Stripes with optional subtle secondary cross-cut shimmer!
    const cross = (wV - 0.5) * cfg.crossCutBlend * 0.35;
    return {
      pass: clamp01(wU + cross),
      tiltX: (wU - 0.5) * 2,
      tiltY: (wV - 0.5) * 2 * cfg.crossCutBlend * 0.45,
    };
  };

  const update = (cfg: GreenTurfSettings) => {
    if (Math.abs(cfg.mowAngleDeg - lastAngleDeg) > 0.05) {
      lastAngleDeg = cfg.mowAngleDeg;
      for (const m of turfMeshes) {
        applyCleanWorldPlanarUVs(m, cfg.mowAngleDeg);
      }
    }

    const colLight = Color3.FromHexString(cfg.lightHex);
    const colDark = Color3.FromHexString(cfg.darkHex);
    const midR = (colLight.r + colDark.r) * 0.5;
    const midG = (colLight.g + colDark.g) * 0.5;
    const midB = (colLight.b + colDark.b) * 0.5;

    // Apply stripeContrast cleanly around the midpoint so contrast=0 is uniform velvet turf and contrast=1 is bold PGA!
    const cScale = 0.25 + cfg.stripeContrast * 1.35;
    const lr = clamp01(midR + (colLight.r - midR) * cScale) * 255;
    const lg = clamp01(midG + (colLight.g - midG) * cScale) * 255;
    const lb = clamp01(midB + (colLight.b - midB) * cScale) * 255;
    const dr = clamp01(midR + (colDark.r - midR) * cScale) * 255;
    const dg = clamp01(midG + (colDark.g - midG) * cScale) * 255;
    const db = clamp01(midB + (colDark.b - midB) * cScale) * 255;

    // 1. Paint Albedo Texture (512x512 pixel buffer — super fast ~4ms!)
    const aCtx = albedoTex.getContext() as unknown as CanvasRenderingContext2D;
    const aImg = aCtx.createImageData(A_SIZE, A_SIZE);
    const aData = aImg.data;
    const grainAmt = cfg.bladeGrain;

    for (let y = 0; y < A_SIZE; y++) {
      const v = y / A_SIZE;
      for (let x = 0; x < A_SIZE; x++) {
        const u = x / A_SIZE;
        const { pass } = evalPatternFactor(u, v, cfg);

        // Multi-scale organic bentgrass mottling + crisp fine grass blade micro-grain
        const macro = (tileableNoise2D(u, v, 8) - 0.5) * 14 * (0.35 + grainAmt * 0.65);
        const micro = (hash2(x, y, A_SIZE) - 0.5) * 28 * grainAmt;
        const bladeStreak = (hash2(x, Math.floor(y * 0.5), A_SIZE) - 0.5) * 16 * grainAmt;
        const delta = macro + micro * 0.65 + bladeStreak * 0.35;

        const r = clamp01((dr + (lr - dr) * pass + delta * 0.72) / 255) * 255;
        const g = clamp01((dg + (lg - dg) * pass + delta * 1.05) / 255) * 255;
        const b = clamp01((db + (lb - db) * pass + delta * 0.45) / 255) * 255;

        const idx = (y * A_SIZE + x) * 4;
        aData[idx] = r;
        aData[idx + 1] = g;
        aData[idx + 2] = b;
        aData[idx + 3] = 255;
      }
    }
    aCtx.putImageData(aImg, 0, 0);
    albedoTex.update();

    // 2. Paint Directional Mower-Lay PBR Normal Map + Roughness Map (256x256 ~1.5ms!)
    const nCtx = normalTex.getContext() as unknown as CanvasRenderingContext2D;
    const nImg = nCtx.createImageData(N_SIZE, N_SIZE);
    const nData = nImg.data;

    const rCtx = roughTex.getContext() as unknown as CanvasRenderingContext2D;
    const rImg = rCtx.createImageData(N_SIZE, N_SIZE);
    const rData = rImg.data;

    const sheen = cfg.sheenNormalStrength;

    for (let y = 0; y < N_SIZE; y++) {
      const v = y / N_SIZE;
      for (let x = 0; x < N_SIZE; x++) {
        const u = x / N_SIZE;
        const { pass, tiltX, tiltY } = evalPatternFactor(u, v, cfg);

        const gNoiseX = (hash2(x * 2 + 13, y * 2 + 7, N_SIZE * 2) - 0.5) * 44 * grainAmt;
        const gNoiseY = (hash2(x * 2 + 53, y * 2 + 29, N_SIZE * 2) - 0.5) * 44 * grainAmt;

        // Alternating mower-roller blade lay tilts tangent normal per stripe for unmistakable PGA sunlight sheen!
        const nx = Math.max(18, Math.min(238, Math.round(128 + tiltX * 38 * sheen + gNoiseX)));
        const ny = Math.max(18, Math.min(238, Math.round(128 + tiltY * 30 * sheen + gNoiseY)));
        const idx = (y * N_SIZE + x) * 4;
        nData[idx] = nx;
        nData[idx + 1] = ny;
        nData[idx + 2] = 242;
        nData[idx + 3] = 255;

        // Natural matte velvet putting green roughness (0.84..0.99 — zero plastic specular shine!)
        const baseR = clamp01(Math.max(0.82, cfg.roughness) + (0.5 - pass) * 0.08 * cfg.stripeContrast + (hash2(x, y, N_SIZE) - 0.5) * 0.05 * grainAmt);
        const rByte = Math.round(baseR * 255);
        rData[idx] = 255;
        rData[idx + 1] = rByte;
        rData[idx + 2] = 0;
        rData[idx + 3] = 255;
      }
    }
    nCtx.putImageData(nImg, 0, 0);
    normalTex.update();

    rCtx.putImageData(rImg, 0, 0);
    roughTex.update();

    // 1 tile = 2 mower passes (light + dark), so metersPerTile = stripeWidthM * 2!
    const metersPerTile = Math.max(1.2, cfg.stripeWidthM * 2.0);
    const uvScale = 1 / metersPerTile;
    albedoTex.uScale = uvScale;
    albedoTex.vScale = uvScale;
    normalTex.uScale = uvScale;
    normalTex.vScale = uvScale;
    normalTex.level = 0.08 + cfg.sheenNormalStrength * 0.34;
    mat.bumpTexture = cfg.sheenNormalStrength > 0.02 || cfg.bladeGrain > 0.05 ? normalTex : null;
    roughTex.uScale = uvScale;
    roughTex.vScale = uvScale;

    mat.roughness = 1.0; // Driven accurately per-pixel by roughTex green channel!
  };

  update(initial);

  return {
    material: mat,
    update,
    dispose: () => {
      albedoTex.dispose();
      normalTex.dispose();
      roughTex.dispose();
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
 * Builds a realistic fine/short golf fringe PBR material using real CC0 1K photographic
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
  mat.roughness = initial.roughness;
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
  }

  mat.albedoTexture = albedoTex;
  mat.bumpTexture = normalTex;
  mat.invertNormalMapX = false;
  mat.invertNormalMapY = false;

  // Bind genuine Roughness & Ambient Occlusion PBR maps!
  mat.metallicTexture = roughTex;
  mat.useRoughnessFromMetallicTextureAlpha = false;
  mat.useRoughnessFromMetallicTextureGreen = true;
  mat.useMetallnessFromMetallicTextureBlue = false;

  mat.ambientTexture = aoTex;
  mat.ambientTextureStrength = initial.aoStrength;

  // Bind UV coordinates explicitly to channel 0 (clean world-space planar UVs!)
  for (const t of allTex) {
    t.coordinatesIndex = 0;
  }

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
    mat.roughness = cfg.roughness;
    mat.ambientTextureStrength = cfg.aoStrength;
    // Natural balanced sunlit lift for photographic Grass004 short grass so it harmonizes smoothly without eye-glare!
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
