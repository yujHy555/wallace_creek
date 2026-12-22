import {
  AbstractMesh,
  Color3,
  MaterialDefines,
  MaterialPluginBase,
  Matrix,
  Mesh,
  PBRMaterial,
  ShaderLanguage,
  UniformBuffer,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';

export type CourseSeamZoneId =
  | 'green'
  | 'fringe'
  | 'rough'
  | 'bank'
  | 'bunker'
  | 'bunker_fringe'
  | 'tee_outer';

const ZONE_TO_INDEX: Record<CourseSeamZoneId, number> = {
  green: 1,
  fringe: 2,
  rough: 3,
  bank: 4,
  bunker: 5,
  bunker_fringe: 6,
  tee_outer: 7,
};

const ZONE_BLEND_WIDTH_M: Record<CourseSeamZoneId, number> = {
  green: 0.36,
  fringe: 0.48,
  rough: 1.05,
  bank: 2.15,
  bunker: 0.72,
  bunker_fringe: 0.76,
  tee_outer: 0.52,
};

const SEAM_ATTR_A = 'courseSeamA'; // vec4: [wGreen, wFringe, wRough, wBank]
const SEAM_ATTR_B = 'courseSeamB'; // vec4: [wBunker, wBunkerFringe, wTeeOuter, 0]

export interface CourseSeamPaletteHex {
  green: string;
  fringe: string;
  rough: string;
  bank: string;
  bunker: string;
  bunker_fringe: string;
  tee_outer: string;
}

function safeSeamHex(hex: string, fallback: string): Color3 {
  const raw = typeof hex === 'string' ? hex.trim() : '';
  if (/^#[0-9a-fA-F]{6}$/.test(raw)) {
    try {
      return Color3.FromHexString(raw);
    } catch {
      // fall through
    }
  }
  return Color3.FromHexString(fallback);
}

/** Integer spatial hash key (zero string allocations!) */
function packCellKey(ix: number, iz: number): number {
  return (ix + 32768) * 65536 + (iz + 32768);
}

/**
 * Fast, low-GC load-time spatial seam analyzer (flat Float32Arrays + integer spatial hash):
 * Finds every exact boundary where two course materials meet
 * (Bunker <-> Bunker Lip <-> Rough <-> Bank <-> Fringe <-> Green <-> Tee Box),
 * and bakes smooth per-zone proximity weights into `courseSeamA` (vec4) + `courseSeamB` (vec4).
 *
 * Storing orthogonal per-zone weights (instead of an integer zone ID) guarantees linear GPU
 * interpolation across triangles NEVER sweeps through unrelated material IDs (zero contour stripes!).
 */
export function bakeCourseMaterialSeamUV2(
  zoneMeshes: Partial<Record<CourseSeamZoneId, AbstractMesh[]>>,
): void {
  interface MeshWork {
    mesh: AbstractMesh;
    zone: CourseSeamZoneId;
    zoneIdx: number;
    count: number;
    wx: Float32Array;
    wy: Float32Array;
    wz: Float32Array;
    wnx: Float32Array;
    wny: Float32Array;
    wnz: Float32Array;
    hasNormals: boolean;
    invWorld: Matrix;
  }

  const cellSize = 0.45;
  const works: MeshWork[] = [];
  const cellMap = new Map<number, number[]>();
  const allX: number[] = [];
  const allY: number[] = [];
  const allZ: number[] = [];
  const allNx: number[] = [];
  const allNy: number[] = [];
  const allNz: number[] = [];
  const allZone: number[] = [];
  const tmp = Vector3.Zero();
  const tmpN = Vector3.Zero();

  for (const [zoneKey, meshes] of Object.entries(zoneMeshes) as Array<[CourseSeamZoneId, AbstractMesh[]]>) {
    if (!meshes || meshes.length === 0) continue;
    const zoneIdx = ZONE_TO_INDEX[zoneKey];
    for (const mesh of meshes) {
      if (mesh.isDisposed()) continue;
      const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
      if (!pos || pos.length < 9) continue;
      const norm = mesh.getVerticesData(VertexBuffer.NormalKind);
      const hasNormals = Boolean(norm && norm.length === pos.length);
      const wasFrozen = mesh.isWorldMatrixFrozen;
      if (wasFrozen) mesh.unfreezeWorldMatrix();
      mesh.computeWorldMatrix(true);
      const wm = mesh.getWorldMatrix();
      const invWorld = new Matrix();
      if (Math.abs(wm.determinant()) > 1e-8) {
        wm.invertToRef(invWorld);
      } else {
        Matrix.IdentityToRef(invWorld);
      }
      const count = pos.length / 3;
      const wx = new Float32Array(count);
      const wy = new Float32Array(count);
      const wz = new Float32Array(count);
      const wnx = new Float32Array(count);
      const wny = new Float32Array(count);
      const wnz = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        Vector3.TransformCoordinatesFromFloatsToRef(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], wm, tmp);
        wx[i] = tmp.x;
        wy[i] = tmp.y;
        wz[i] = tmp.z;

        if (hasNormals && norm) {
          Vector3.TransformNormalFromFloatsToRef(norm[i * 3], norm[i * 3 + 1], norm[i * 3 + 2], wm, tmpN);
          const nLen = tmpN.length();
          if (nLen > 1e-5) tmpN.scaleInPlace(1 / nLen);
          else tmpN.set(0, 1, 0);
        } else {
          tmpN.set(0, 1, 0);
        }
        wnx[i] = tmpN.x;
        wny[i] = tmpN.y;
        wnz[i] = tmpN.z;

        const gIdx = allX.length;
        allX.push(tmp.x);
        allY.push(tmp.y);
        allZ.push(tmp.z);
        allNx.push(tmpN.x);
        allNy.push(tmpN.y);
        allNz.push(tmpN.z);
        allZone.push(zoneIdx);

        const k = packCellKey(Math.floor(tmp.x / cellSize), Math.floor(tmp.z / cellSize));
        let bucket = cellMap.get(k);
        if (!bucket) {
          bucket = [];
          cellMap.set(k, bucket);
        }
        bucket.push(gIdx);
      }

      if (wasFrozen) mesh.freezeWorldMatrix();
      works.push({ mesh, zone: zoneKey, zoneIdx, count, wx, wy, wz, wnx, wny, wnz, hasNormals, invWorld });
    }
  }

  if (works.length < 2) return;

  // 2. Identify exact cross-material seam boundary vertices (within 0.42m) AND weld split vertex normals
  //    across shared boundary vertices (within 0.16m) so sunlight rolls seamlessly with ZERO shading crease!
  const seamCellSize = 0.75;
  const seamMap = new Map<number, number[]>();
  const seamX: number[] = [];
  const seamY: number[] = [];
  const seamZ: number[] = [];
  const seamOwn: number[] = [];
  const seamNbr: number[] = [];
  const touchDistSq = 0.42 * 0.42;
  const weldDistSq = 0.18 * 0.18;

  for (let wi = 0; wi < works.length; wi++) {
    const work = works[wi];
    const { wx, wy, wz, wnx, wny, wnz, count, zoneIdx, hasNormals, invWorld } = work;
    let weldedNormals: Float32Array | null = null;

    for (let i = 0; i < count; i++) {
      const px = wx[i];
      const py = wy[i];
      const pz = wz[i];
      const cx = Math.floor(px / cellSize);
      const cz = Math.floor(pz / cellSize);
      let bestDistSq = touchDistSq;
      let bestNeighbor = 0;
      let sumNx = wnx[i];
      let sumNy = wny[i];
      let sumNz = wnz[i];
      let weldHits = 0;

      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const bucket = cellMap.get(packCellKey(cx + dx, cz + dz));
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j++) {
            const gIdx = bucket[j];
            if (allZone[gIdx] === zoneIdx) continue;
            const ddx = px - allX[gIdx];
            const ddy = py - allY[gIdx];
            const ddz = pz - allZ[gIdx];
            const dSq = ddx * ddx + ddy * ddy + ddz * ddz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestNeighbor = allZone[gIdx];
            }
            if (hasNormals && dSq < weldDistSq) {
              sumNx += allNx[gIdx];
              sumNy += allNy[gIdx];
              sumNz += allNz[gIdx];
              weldHits++;
            }
          }
        }
      }

      if (hasNormals && weldHits > 0) {
        if (!weldedNormals) {
          const existingN = work.mesh.getVerticesData(VertexBuffer.NormalKind);
          weldedNormals = existingN ? new Float32Array(existingN) : new Float32Array(count * 3);
        }
        const nLen = Math.hypot(sumNx, sumNy, sumNz);
        if (nLen > 1e-5) {
          Vector3.TransformNormalFromFloatsToRef(sumNx / nLen, sumNy / nLen, sumNz / nLen, invWorld, tmpN);
          const lLen = tmpN.length();
          if (lLen > 1e-5) {
            weldedNormals[i * 3] = tmpN.x / lLen;
            weldedNormals[i * 3 + 1] = tmpN.y / lLen;
            weldedNormals[i * 3 + 2] = tmpN.z / lLen;
          }
        }
      }

      if (bestNeighbor > 0) {
        const sIdx = seamX.length;
        seamX.push(px);
        seamY.push(py);
        seamZ.push(pz);
        seamOwn.push(zoneIdx);
        seamNbr.push(bestNeighbor);

        const sk = packCellKey(Math.floor(px / seamCellSize), Math.floor(pz / seamCellSize));
        let sb = seamMap.get(sk);
        if (!sb) {
          sb = [];
          seamMap.set(sk, sb);
        }
        sb.push(sIdx);
      }
    }

    if (weldedNormals) {
      if (work.mesh instanceof Mesh) {
        work.mesh.makeGeometryUnique();
      }
      work.mesh.setVerticesData(VertexBuffer.NormalKind, weldedNormals, false);
    }
  }

  cellMap.clear();

  // 3. Bake smooth orthogonal per-zone weights into `courseSeamA` (vec4) + `courseSeamB` (vec4)
  for (let wi = 0; wi < works.length; wi++) {
    const work = works[wi];
    const blendW = ZONE_BLEND_WIDTH_M[work.zone];
    const maxDistSq = blendW * blendW;
    const cellSearch = Math.ceil(blendW / seamCellSize);
    const { wx, wy, wz, count, zoneIdx } = work;
    const seamA = new Float32Array(count * 4);
    const seamB = new Float32Array(count * 4);

    for (let i = 0; i < count; i++) {
      const px = wx[i];
      const py = wy[i];
      const pz = wz[i];
      const sx = Math.floor(px / seamCellSize);
      const sz = Math.floor(pz / seamCellSize);
      let bestDistSq = maxDistSq;
      let bestNeighbor = 0;

      for (let dz = -cellSearch; dz <= cellSearch; dz++) {
        for (let dx = -cellSearch; dx <= cellSearch; dx++) {
          const sb = seamMap.get(packCellKey(sx + dx, sz + dz));
          if (!sb) continue;
          for (let j = 0; j < sb.length; j++) {
            const sIdx = sb[j];
            if (seamOwn[sIdx] !== zoneIdx) continue;
            const ddx = px - seamX[sIdx];
            const ddy = py - seamY[sIdx];
            const ddz = pz - seamZ[sIdx];
            const dSq = ddx * ddx + ddy * ddy + ddz * ddz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestNeighbor = seamNbr[sIdx];
            }
          }
        }
      }

      if (bestNeighbor > 0) {
        const dist = Math.sqrt(bestDistSq);
        const prox = Math.max(0, Math.min(1, 1.0 - dist / blendW));
        const base = i * 4;
        if (bestNeighbor <= 4) {
          seamA[base + (bestNeighbor - 1)] = prox;
        } else if (bestNeighbor <= 7) {
          seamB[base + (bestNeighbor - 5)] = prox;
        }
      }
    }

    if (work.mesh instanceof Mesh) {
      work.mesh.makeGeometryUnique();
      const engine = work.mesh.getScene().getEngine();
      work.mesh.setVerticesBuffer(new VertexBuffer(engine, seamA, SEAM_ATTR_A, false, false, 4));
      work.mesh.setVerticesBuffer(new VertexBuffer(engine, seamB, SEAM_ATTR_B, false, false, 4));
    } else {
      work.mesh.setVerticesData(SEAM_ATTR_A, seamA, false);
      work.mesh.setVerticesData(SEAM_ATTR_B, seamB, false);
    }
  }
}

/**
 * Reusable GPU PBR MaterialPlugin (priority 212 — runs right AFTER each surface's primary shader!)
 * Creates silky, organic, noise-feathered transitions wherever ANY two course materials meet,
 * using orthogonal per-zone weights so interpolation NEVER creates false contour stripes!
 */
class CourseSeamBlendPlugin extends MaterialPluginBase {
  public colGreen = new Color3(0.18, 0.56, 0.08);
  public colFringe = new Color3(0.11, 0.34, 0.04);
  public colRough = new Color3(0.32, 0.52, 0.10);
  public colBank = new Color3(0.38, 0.16, 0.05);
  public colBunker = new Color3(0.88, 0.78, 0.58);
  public colBunkerFringe = new Color3(0.28, 0.48, 0.09);
  public colTeeOuter = new Color3(0.36, 0.54, 0.08);
  public ownZoneIdx = 0;

  constructor(material: PBRMaterial, ownZone?: CourseSeamZoneId) {
    super(material, 'CourseSeamBlend', 212, { COURSE_SEAM_BLEND: true }, true, true);
    this.ownZoneIdx = ownZone ? ZONE_TO_INDEX[ownZone] : 0;
    this._enable(true);
  }

  public override getClassName(): string {
    return 'CourseSeamBlendPlugin';
  }

  public override isCompatible(shaderLanguage: ShaderLanguage): boolean {
    return shaderLanguage === ShaderLanguage.GLSL;
  }

  public override prepareDefines(defines: MaterialDefines): void {
    defines['COURSE_SEAM_BLEND'] = true;
  }

  public override getAttributes(attributes: string[]): void {
    attributes.push(SEAM_ATTR_A, SEAM_ATTR_B);
  }

  public override getUniforms() {
    return {
      ubo: [
        { name: 'uSeamCol1', size: 3, type: 'vec3' },
        { name: 'uSeamCol2', size: 3, type: 'vec3' },
        { name: 'uSeamCol3', size: 3, type: 'vec3' },
        { name: 'uSeamCol4', size: 3, type: 'vec3' },
        { name: 'uSeamCol5', size: 3, type: 'vec3' },
        { name: 'uSeamCol6', size: 3, type: 'vec3' },
        { name: 'uSeamCol7', size: 3, type: 'vec3' },
        { name: 'uOwnZoneIdx', size: 1, type: 'float' },
      ],
      fragment: `
        #ifdef COURSE_SEAM_BLEND
          uniform vec3 uSeamCol1;
          uniform vec3 uSeamCol2;
          uniform vec3 uSeamCol3;
          uniform vec3 uSeamCol4;
          uniform vec3 uSeamCol5;
          uniform vec3 uSeamCol6;
          uniform vec3 uSeamCol7;
          uniform float uOwnZoneIdx;
        #endif
      `,
    };
  }

  public override bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateColor3('uSeamCol1', this.colGreen);
    uniformBuffer.updateColor3('uSeamCol2', this.colFringe);
    uniformBuffer.updateColor3('uSeamCol3', this.colRough);
    uniformBuffer.updateColor3('uSeamCol4', this.colBank);
    uniformBuffer.updateColor3('uSeamCol5', this.colBunker);
    uniformBuffer.updateColor3('uSeamCol6', this.colBunkerFringe);
    uniformBuffer.updateColor3('uSeamCol7', this.colTeeOuter);
    uniformBuffer.updateFloat('uOwnZoneIdx', this.ownZoneIdx);
  }

  public override getCustomCode(shaderType: string): { [pointName: string]: string } | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
          #ifdef COURSE_SEAM_BLEND
            attribute vec4 courseSeamA;
            attribute vec4 courseSeamB;
            varying vec4 vCourseSeamA;
            varying vec4 vCourseSeamB;
          #endif
        `,
        CUSTOM_VERTEX_MAIN_END: `
          #ifdef COURSE_SEAM_BLEND
            vCourseSeamA = courseSeamA;
            vCourseSeamB = courseSeamB;
          #endif
        `,
      };
    }

    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef COURSE_SEAM_BLEND
          varying vec4 vCourseSeamA;
          varying vec4 vCourseSeamB;

          float sbHash(vec2 p) {
            p = fract(p * vec2(143.7, 371.9));
            p += dot(p, p + 27.13);
            return fract(p.x * p.y);
          }

          float sbNoise(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = sbHash(i);
            float b = sbHash(i + vec2(1.0, 0.0));
            float c = sbHash(i + vec2(0.0, 1.0));
            float d = sbHash(i + vec2(1.0, 1.0));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
          }
        #endif
      `,
      CUSTOM_FRAGMENT_BEFORE_LIGHTS: `
        #ifdef COURSE_SEAM_BLEND
          {
            float totalW =
              vCourseSeamA.x + vCourseSeamA.y + vCourseSeamA.z + vCourseSeamA.w +
              vCourseSeamB.x + vCourseSeamB.y + vCourseSeamB.z;
            if (totalW > 0.008) {
              float sProx = clamp(totalW, 0.0, 1.0);
              vec3 nCol = (
                uSeamCol1 * vCourseSeamA.x +
                uSeamCol2 * vCourseSeamA.y +
                uSeamCol3 * vCourseSeamA.z +
                uSeamCol4 * vCourseSeamA.w +
                uSeamCol5 * vCourseSeamB.x +
                uSeamCol6 * vCourseSeamB.y +
                uSeamCol7 * vCourseSeamB.z
              ) / totalW;

              vec2 wp = vPositionW.xz;
              // Multi-octave organic edge feathering (broad tufted tongues + grass blades & soil grains)
              float nBroad = sbNoise(wp * 1.45 + vec2(-2.3, 4.1));
              float nMacro = sbNoise(wp * 4.2);
              float nFine = sbNoise(wp * 16.5 + vec2(5.2, -3.7));
              float nMicro = sbNoise(wp * 42.0);
              float organicNoise = nBroad * 0.34 + nMacro * 0.32 + nFine * 0.22 + nMicro * 0.12;

              bool isBankMesh = abs(uOwnZoneIdx - 4.0) < 0.5;
              bool isRoughMesh = abs(uOwnZoneIdx - 3.0) < 0.5;
              float roughWeight = vCourseSeamA.z / totalW;
              float bankWeight = vCourseSeamA.w / totalW;

              vec3 texturedNeighbor = nCol * (0.92 + 0.16 * (nFine * 0.62 + nMicro * 0.38));

              if (isBankMesh && roughWeight > 0.35) {
                // SEAMLESS BANK -> ROUGH GRASS OVERHANG:
                // Calibrate rough color to match StylizedRoughGrassPlugin's rendered AO-shaded albedo (~0.75x)
                // and spill broad, soft, wavy grass down the upper bank wall while flattening the rocky normal
                // back to the welded smooth terrain normal so the seam disappears completely!
                vec3 matchedRough = texturedNeighbor * 0.76;
                float edgeLock = smoothstep(0.68, 0.99, sProx);
                float broadWave = clamp(sProx * 1.08 + (organicNoise - 0.5) * 0.68, 0.0, 1.0);
                float organicSpill = smoothstep(0.08, 0.86, broadWave) * smoothstep(0.02, 0.28, sProx);
                float grassCover = max(edgeLock, organicSpill);
                surfaceAlbedo = mix(surfaceAlbedo, matchedRough, clamp(grassCover, 0.0, 1.0));
                #ifdef NORMAL
                  vec3 geoN = length(vNormalW.xyz) > 1e-4 ? normalize(vNormalW.xyz) : normalW;
                  normalW = normalize(mix(normalW, geoN, clamp(grassCover * 0.98, 0.0, 0.98)));
                #endif
              } else if (isRoughMesh && bankWeight > 0.35) {
                // On the Rough side touching Bank, keep lush grass continuous right across the welded edge
                // with just a whisper-soft natural soil softening at the lip (zero brown stripe!)
                float softDapple = smoothstep(0.45, 0.99, clamp(sProx + (organicNoise - 0.5) * 0.52, 0.0, 1.0));
                surfaceAlbedo = mix(surfaceAlbedo, texturedNeighbor * 0.85, softDapple * 0.08);
              } else {
                // Standard silky symmetric noise-feathered blend for Green / Fringe / Bunker / Tee seams
                float warped = clamp(sProx + (organicNoise - 0.5) * 0.52 * sProx, 0.0, 1.0);
                float blendW = smoothstep(0.10, 0.98, warped) * 0.52;
                surfaceAlbedo = mix(surfaceAlbedo, texturedNeighbor, blendW);
              }

              surfaceAlbedo = clamp(surfaceAlbedo, vec3(0.01), vec3(1.0));
            }
          }
        #endif
      `,
    };
  }
}

export interface CourseSeamBlendController {
  attachMaterial: (mat: PBRMaterial | null | undefined, ownZone?: CourseSeamZoneId) => void;
  updatePalette: (palette: CourseSeamPaletteHex) => void;
}

export function createCourseSeamBlendController(
  initialPalette: CourseSeamPaletteHex,
): CourseSeamBlendController {
  const plugins: CourseSeamBlendPlugin[] = [];
  let currentPalette = { ...initialPalette };

  const applyPaletteToPlugin = (p: CourseSeamBlendPlugin, pal: CourseSeamPaletteHex) => {
    safeSeamHex(pal.green, '#74b228').toLinearSpaceToRef(p.colGreen);
    safeSeamHex(pal.fringe, '#6eb826').toLinearSpaceToRef(p.colFringe);
    safeSeamHex(pal.rough, '#95c05c').toLinearSpaceToRef(p.colRough);
    safeSeamHex(pal.bank, '#b8743c').toLinearSpaceToRef(p.colBank);
    safeSeamHex(pal.bunker, '#efe0c2').toLinearSpaceToRef(p.colBunker);
    safeSeamHex(pal.bunker_fringe, '#93be54').toLinearSpaceToRef(p.colBunkerFringe);
    safeSeamHex(pal.tee_outer, '#9bbc4a').toLinearSpaceToRef(p.colTeeOuter);
  };

  return {
    attachMaterial: (mat, ownZone) => {
      if (!mat) return;
      const plugin = new CourseSeamBlendPlugin(mat, ownZone);
      applyPaletteToPlugin(plugin, currentPalette);
      plugins.push(plugin);
    },
    updatePalette: (palette) => {
      currentPalette = { ...palette };
      for (const p of plugins) {
        applyPaletteToPlugin(p, currentPalette);
      }
    },
  };
}
