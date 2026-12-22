import {
  AbstractMesh,
  Color3,
  MaterialDefines,
  MaterialPluginBase,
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
  fringe: 0.44,
  rough: 0.78,
  bank: 0.78,
  bunker: 0.62,
  bunker_fringe: 0.58,
  tee_outer: 0.52,
};

export interface CourseSeamPaletteHex {
  green: string;
  fringe: string;
  rough: string;
  bank: string;
  bunker: string;
  bunker_fringe: string;
  tee_outer: string;
}

/**
 * Load-time spatial seam analyzer (runs once in ~10ms, 0.00ms runtime CPU cost!):
 * Finds every exact boundary where two course materials meet (Bunker <-> Bunker Lip <-> Rough <-> Bank <-> Fringe <-> Green <-> Outer Tee),
 * computes smooth world-space proximity + neighbor zone ID per vertex, and bakes it into VertexBuffer.UV2Kind!
 */
export function bakeCourseMaterialSeamUV2(
  zoneMeshes: Partial<Record<CourseSeamZoneId, AbstractMesh[]>>,
): void {
  interface VertEntry {
    x: number;
    y: number;
    z: number;
    zoneIdx: number;
  }

  interface MeshWork {
    mesh: AbstractMesh;
    zone: CourseSeamZoneId;
    zoneIdx: number;
    wPts: Vector3[];
  }

  const cellSize = 0.35;
  const grid = new Map<string, VertEntry[]>();
  const keyOf = (ix: number, iz: number) => `${ix},${iz}`;
  const works: MeshWork[] = [];

  // 1. Gather all world-space vertices across the 7 course zones into a fast 2D spatial hash
  for (const [zoneKey, meshes] of Object.entries(zoneMeshes) as Array<[CourseSeamZoneId, AbstractMesh[]]>) {
    if (!meshes || meshes.length === 0) continue;
    const zoneIdx = ZONE_TO_INDEX[zoneKey];
    for (const mesh of meshes) {
      const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
      if (!pos || pos.length < 9) continue;
      const wasFrozen = mesh.isWorldMatrixFrozen;
      if (wasFrozen) mesh.unfreezeWorldMatrix();
      mesh.computeWorldMatrix(true);
      const wm = mesh.getWorldMatrix();
      const count = pos.length / 3;
      const wPts: Vector3[] = new Array(count);
      for (let i = 0; i < count; i++) {
        const wp = Vector3.TransformCoordinates(new Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), wm);
        wPts[i] = wp;
        const ix = Math.floor(wp.x / cellSize);
        const iz = Math.floor(wp.z / cellSize);
        const k = keyOf(ix, iz);
        let bucket = grid.get(k);
        if (!bucket) {
          bucket = [];
          grid.set(k, bucket);
        }
        bucket.push({ x: wp.x, y: wp.y, z: wp.z, zoneIdx });
      }
      if (wasFrozen) mesh.freezeWorldMatrix();
      works.push({ mesh, zone: zoneKey, zoneIdx, wPts });
    }
  }

  if (works.length < 2) return;

  // 2. Identify exact cross-material seam boundary vertices (touching a DIFFERENT material within 0.24m!)
  interface SeamPoint {
    x: number;
    y: number;
    z: number;
    ownZone: number;
    neighborZone: number;
  }

  const seamCellSize = 0.65;
  const seamGrid = new Map<string, SeamPoint[]>();
  const touchDistSq = 0.24 * 0.24;

  for (const work of works) {
    for (let i = 0; i < work.wPts.length; i++) {
      const p = work.wPts[i];
      const cx = Math.floor(p.x / cellSize);
      const cz = Math.floor(p.z / cellSize);
      let bestDistSq = touchDistSq;
      let bestNeighbor = 0;

      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const bucket = grid.get(keyOf(cx + dx, cz + dz));
          if (!bucket) continue;
          for (let j = 0; j < bucket.length; j++) {
            const other = bucket[j];
            if (other.zoneIdx === work.zoneIdx) continue;
            const ddx = p.x - other.x;
            const ddy = p.y - other.y;
            const ddz = p.z - other.z;
            const dSq = ddx * ddx + ddy * ddy + ddz * ddz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestNeighbor = other.zoneIdx;
            }
          }
        }
      }

      if (bestNeighbor > 0) {
        const sx = Math.floor(p.x / seamCellSize);
        const sz = Math.floor(p.z / seamCellSize);
        const sk = keyOf(sx, sz);
        let sb = seamGrid.get(sk);
        if (!sb) {
          sb = [];
          seamGrid.set(sk, sb);
        }
        sb.push({ x: p.x, y: p.y, z: p.z, ownZone: work.zoneIdx, neighborZone: bestNeighbor });
      }
    }
  }

  // 3. Bake smooth seam proximity [0..1] + neighborZoneId [1..7] into UV2 for every course vertex!
  for (const work of works) {
    const blendW = ZONE_BLEND_WIDTH_M[work.zone];
    const maxDistSq = blendW * blendW;
    const cellSearch = Math.ceil(blendW / seamCellSize);
    const uv2 = new Float32Array(work.wPts.length * 2);

    for (let i = 0; i < work.wPts.length; i++) {
      const p = work.wPts[i];
      const sx = Math.floor(p.x / seamCellSize);
      const sz = Math.floor(p.z / seamCellSize);
      let bestDistSq = maxDistSq;
      let bestNeighbor = 0;

      for (let dz = -cellSearch; dz <= cellSearch; dz++) {
        for (let dx = -cellSearch; dx <= cellSearch; dx++) {
          const sb = seamGrid.get(keyOf(sx + dx, sz + dz));
          if (!sb) continue;
          for (let j = 0; j < sb.length; j++) {
            const sp = sb[j];
            // Only query seam points that belong to this zone (so neighborZone is the exact adjacent surface!)
            if (sp.ownZone !== work.zoneIdx) continue;
            const ddx = p.x - sp.x;
            const ddy = p.y - sp.y;
            const ddz = p.z - sp.z;
            const dSq = ddx * ddx + ddy * ddy + ddz * ddz;
            if (dSq < bestDistSq) {
              bestDistSq = dSq;
              bestNeighbor = sp.neighborZone;
            }
          }
        }
      }

      if (bestNeighbor > 0) {
        const dist = Math.sqrt(bestDistSq);
        const prox = Math.max(0, Math.min(1, 1.0 - dist / blendW));
        uv2[i * 2] = prox;
        uv2[i * 2 + 1] = bestNeighbor;
      } else {
        uv2[i * 2] = 0;
        uv2[i * 2 + 1] = 0;
      }
    }

    if (work.mesh instanceof Mesh) {
      work.mesh.makeGeometryUnique();
    }
    work.mesh.setVerticesData(VertexBuffer.UV2Kind, uv2, false);
  }
}

/**
 * Reusable GPU PBR MaterialPlugin (priority 212 — runs right AFTER each surface's primary shader!)
 * Creates silky, organic, noise-feathered transitions wherever ANY two course materials meet!
 * Both sides blend symmetrically toward their exact midpoint right at the shared seam -> ZERO harsh polygon lines!
 */
class CourseSeamBlendPlugin extends MaterialPluginBase {
  public colGreen = new Color3(0.18, 0.56, 0.08);
  public colFringe = new Color3(0.11, 0.34, 0.04);
  public colRough = new Color3(0.22, 0.44, 0.02);
  public colBank = new Color3(0.38, 0.16, 0.05);
  public colBunker = new Color3(0.84, 0.68, 0.44);
  public colBunkerFringe = new Color3(0.16, 0.36, 0.02);
  public colTeeOuter = new Color3(0.16, 0.52, 0.08);

  constructor(material: PBRMaterial) {
    super(material, 'CourseSeamBlend', 212, { COURSE_SEAM_BLEND: true }, true, true);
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
  }

  public override getCustomCode(shaderType: string): { [pointName: string]: string } | null {
    if (shaderType === 'vertex') {
      return {
        CUSTOM_VERTEX_DEFINITIONS: `
          #ifdef COURSE_SEAM_BLEND
            varying vec2 vCourseSeam;
          #endif
        `,
        CUSTOM_VERTEX_MAIN_END: `
          #ifdef COURSE_SEAM_BLEND
            vCourseSeam = uv2Updated;
          #endif
        `,
      };
    }

    if (shaderType !== 'fragment') return null;
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: `
        #ifdef COURSE_SEAM_BLEND
          varying vec2 vCourseSeam;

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
            float sProx = vCourseSeam.x;
            float nId = vCourseSeam.y;
            if (sProx > 0.008 && nId > 0.5) {
              vec2 wp = vPositionW.xz;
              // Crisp multi-octave organic edge feathering (grass blades, sand grains & soil clods — NEVER a straight CG line!)
              float nMacro = sbNoise(wp * 4.8);
              float nFine = sbNoise(wp * 18.5 + vec2(5.2, -3.7));
              float nMicro = sbNoise(wp * 46.0);
              float organicNoise = nMacro * 0.45 + nFine * 0.37 + nMicro * 0.18;

              // Shape symmetric fade so right at sProx=1.0 both materials meet seamlessly at their exact 50/50 midpoint!
              float warped = clamp(sProx + (organicNoise - 0.5) * 0.52 * sProx, 0.0, 1.0);
              float blendW = smoothstep(0.10, 1.0, warped) * 0.52;

              // Pick live linear color of the exact neighboring material!
              vec3 nCol = uSeamCol3;
              if (nId < 1.5) nCol = uSeamCol1;
              else if (nId < 2.5) nCol = uSeamCol2;
              else if (nId < 3.5) nCol = uSeamCol3;
              else if (nId < 4.5) nCol = uSeamCol4;
              else if (nId < 5.5) nCol = uSeamCol5;
              else if (nId < 6.5) nCol = uSeamCol6;
              else nCol = uSeamCol7;

              // Give the feathered neighbor fringe subtle crisp grain so it looks genuinely textured!
              vec3 texturedNeighbor = nCol * (0.86 + 0.28 * (nFine * 0.65 + nMicro * 0.35));
              surfaceAlbedo = mix(surfaceAlbedo, texturedNeighbor, blendW);

              // Subtle grounded turf/earth contact AO kiss along the transition crest
              float crestAO = 1.0 - smoothstep(0.35, 0.95, sProx) * (1.0 - nFine) * 0.08;
              surfaceAlbedo = clamp(surfaceAlbedo * crestAO, vec3(0.01), vec3(1.0));
            }
          }
        #endif
      `,
    };
  }
}

export interface CourseSeamBlendController {
  attachMaterial: (mat: PBRMaterial | null | undefined) => void;
  updatePalette: (palette: CourseSeamPaletteHex) => void;
}

export function createCourseSeamBlendController(
  initialPalette: CourseSeamPaletteHex,
): CourseSeamBlendController {
  const plugins: CourseSeamBlendPlugin[] = [];
  let currentPalette = { ...initialPalette };

  const applyPaletteToPlugin = (p: CourseSeamBlendPlugin, pal: CourseSeamPaletteHex) => {
    Color3.FromHexString(pal.green).toLinearSpaceToRef(p.colGreen);
    Color3.FromHexString(pal.fringe).toLinearSpaceToRef(p.colFringe);
    Color3.FromHexString(pal.rough).toLinearSpaceToRef(p.colRough);
    Color3.FromHexString(pal.bank).toLinearSpaceToRef(p.colBank);
    Color3.FromHexString(pal.bunker).toLinearSpaceToRef(p.colBunker);
    Color3.FromHexString(pal.bunker_fringe).toLinearSpaceToRef(p.colBunkerFringe);
    Color3.FromHexString(pal.tee_outer).toLinearSpaceToRef(p.colTeeOuter);
  };

  return {
    attachMaterial: (mat) => {
      if (!mat) return;
      const plugin = new CourseSeamBlendPlugin(mat);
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
