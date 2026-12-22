import {
  AbstractMesh,
  Matrix,
  Mesh,
  Quaternion,
  Scene,
  ShadowGenerator,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import type { TerrainSample } from './golfPhysics';

export interface ScatteredPineBase {
  x: number;
  z: number;
  refY: number;
  radius: number;
}

export interface ExtraIslandPineSpec {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  targetCount: number;
  /** Keep a playable landing fairway lane clear along this segment (optional) */
  corridorStart?: Vector3;
  corridorEnd?: Vector3;
  corridorHalfWidthM?: number;
  /** Fraction (0..1) to gently tilt the upward-pointing pine toward the local terrain slope normal */
  slopeAlignBlend?: number;
  /** Extra trunk burial depth below lowest downhill trunk-edge terrain probe (meters) */
  trunkSinkM?: number;
  /** Minimum world-Y required (e.g. waterLevelY + 1.2) so pines never spawn underwater */
  minGroundY?: number;
  /** Optional: only place pines behind corridorEnd (dot(pos - corridorEnd, fwd) >= minPastEndM) — ideal for framing behind a green! */
  minPastEndM?: number;
  /** Optional: keep pines strictly before corridorEnd by at least this signed offset (e.g. -42 keeps 42m in front of green 100% clear!) */
  maxPastEndM?: number;
  /** Optional: keep the middle oval of the island open (0..0.9 fraction of island half-extents) so pines hug the outer perimeter! */
  innerCenterKeepoutFrac?: number;
  /** Optional: restrict placement strictly to one side of the corridor axis ('left' = side < 0, 'right' = side > 0) */
  sideFilter?: 'left' | 'right';
  /** Optional: minimum distance from the corridor axis (meters) — keeps middle lane completely tree-free */
  minSideFromAxisM?: number;
  /** Optional: center origin used for sideFilter/minSideFromAxisM (defaults to corridorStart) */
  axisOrigin?: Vector3;
  /** Optional custom apron probe radius in meters (default 1.05m; smaller allows snug backdrop groves on narrow green-island rough rims) */
  probeRadiusM?: number;
  /** Optional custom pine height range [minM, maxM] */
  heightRangeM?: [number, number];
}

export interface PineForestScatterRig {
  meshes: Mesh[];
  treeBases: ScatteredPineBase[];
  treeCount: number;
  chunkCount: number;
  dispose: () => void;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Extracts a clean world-baked, base-centered, STRICTLY UPRIGHT (+Y) template VertexData
 * from a source GLB pine primitive (removes any artist lean baked into the source GLB tree!).
 */
function buildCenteredPineTemplate(
  srcMesh: AbstractMesh,
  pivotX: number,
  pivotY: number,
  pivotZ: number,
  invScaleY: number,
  uprightMat: Matrix,
): VertexData | null {
  const pos = srcMesh.getVerticesData(VertexBuffer.PositionKind);
  const norm = srcMesh.getVerticesData(VertexBuffer.NormalKind);
  const indices = srcMesh.getIndices();
  if (!pos || !indices || pos.length < 9) return null;

  srcMesh.computeWorldMatrix(true);
  const wm = srcMesh.getWorldMatrix();
  // Exact inverse-transpose matrix for normals under negative-determinant glTF __root__ scaling (guarded against singular matrices!)
  const det = wm.determinant();
  const normMat = Math.abs(det) > 1e-8 ? wm.clone().invert().transpose() : Matrix.Identity();
  const vertCount = pos.length / 3;
  const outPos = new Float32Array(pos.length);
  const outNorm = new Float32Array(pos.length);

  for (let i = 0; i < vertCount; i++) {
    const wp = Vector3.TransformCoordinates(new Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]), wm);
    const rel = new Vector3((wp.x - pivotX) * invScaleY, (wp.y - pivotY) * invScaleY, (wp.z - pivotZ) * invScaleY);
    const upPos = Vector3.TransformCoordinates(rel, uprightMat);
    outPos[i * 3] = upPos.x;
    outPos[i * 3 + 1] = upPos.y;
    outPos[i * 3 + 2] = upPos.z;

    if (norm && norm.length === pos.length) {
      const wn = Vector3.TransformNormal(new Vector3(norm[i * 3], norm[i * 3 + 1], norm[i * 3 + 2]), normMat);
      if (wn.lengthSquared() > 1e-8) wn.normalize();
      else wn.set(0, 1, 0);
      const upN = Vector3.TransformNormal(wn, uprightMat);
      if (upN.lengthSquared() > 1e-8) upN.normalize();
      else upN.set(0, 1, 0);
      outNorm[i * 3] = upN.x;
      outNorm[i * 3 + 1] = upN.y;
      outNorm[i * 3 + 2] = upN.z;
    } else {
      outNorm[i * 3] = 0;
      outNorm[i * 3 + 1] = 1;
      outNorm[i * 3 + 2] = 0;
    }
  }

  // Self-verifying front-face winding check: match Babylon's CW front-face convention to exact outward normals!
  let alignedCount = 0;
  const sampleTris = Math.min(Math.floor(indices.length / 3), 24);
  for (let t = 0; t < sampleTris; t++) {
    const a = indices[t * 3];
    const b = indices[t * 3 + 1];
    const c = indices[t * 3 + 2];
    const p0 = new Vector3(outPos[a * 3], outPos[a * 3 + 1], outPos[a * 3 + 2]);
    const p1 = new Vector3(outPos[b * 3], outPos[b * 3 + 1], outPos[b * 3 + 2]);
    const p2 = new Vector3(outPos[c * 3], outPos[c * 3 + 1], outPos[c * 3 + 2]);
    // In Left-Handed Babylon, front-face CW triangle (p0, p1, p2) has outward normal along cross(p1 - p0, p2 - p0)
    const geoN = Vector3.Cross(p1.subtract(p0), p2.subtract(p0));
    const vN = new Vector3(outNorm[a * 3], outNorm[a * 3 + 1], outNorm[a * 3 + 2]);
    if (Vector3.Dot(geoN, vN) >= 0) alignedCount++;
    else alignedCount--;
  }

  // In Left-Handed Babylon WebGL front-face culling, outward-facing front triangles have dot(Cross(p1-p0, p2-p0), outwardNormal) < 0!
  const needSwap = alignedCount > 0;

  const outIdx = new Uint32Array(indices.length);
  if (needSwap) {
    for (let t = 0; t < indices.length; t += 3) {
      outIdx[t] = indices[t];
      outIdx[t + 1] = indices[t + 2];
      outIdx[t + 2] = indices[t + 1];
    }
  } else {
    for (let t = 0; t < indices.length; t++) {
      outIdx[t] = indices[t];
    }
  }

  const vd = new VertexData();
  vd.positions = outPos;
  vd.normals = outNorm;
  vd.indices = outIdx;
  const uv = srcMesh.getVerticesData(VertexBuffer.UVKind);
  if (uv && uv.length === vertCount * 2) {
    vd.uvs = new Float32Array(uv);
  }
  return vd;
}

/**
 * Scatters a lush, dense alpine pine forest across the open right-side rough hillside
 * using spatially-chunked GPU ThinInstances (~24m x 24m frustum-culled cells) so:
 *  - ~95+ varied pine trees cost ONLY a handful of draw calls
 *  - Any forest chunk outside the camera frustum is 100% CULLED (0 vertices & 0 pixels processed!)
 *  - Shares the exact GLB pine materials (`Material.014` & `Material.013`) so lighting & Dev Zone edits match 1:1!
 */
export function createChunkedPineForestScatter(
  scene: Scene,
  sourceMeshes: AbstractMesh[],
  teePos: Vector3,
  pinPos: Vector3,
  sampleTerrain: (x: number, z: number, refY?: number) => TerrainSample,
  shadowGen: ShadowGenerator | null,
  isMobile: boolean,
  excludeZones: Array<{ x: number; z: number; radius: number }> = [],
  extraIslands: ExtraIslandPineSpec[] = [],
): PineForestScatterRig {
  const empty: PineForestScatterRig = {
    meshes: [],
    treeBases: [],
    treeCount: 0,
    chunkCount: 0,
    dispose: () => {},
  };

  // 1. Locate a canonical GLB pine parent node containing BOTH foliage (Material.014) and trunk (Material.013)
  let foliageSrc: AbstractMesh | null = null;
  let trunkSrc: AbstractMesh | null = null;
  const existingTreeCenters: Array<{ x: number; z: number }> = [];

  const byParent = new Map<TransformNode, { foliage: AbstractMesh | null; trunk: AbstractMesh | null }>();
  for (const m of sourceMeshes) {
    if (!m.isVisible || !m.isEnabled() || m.getTotalVertices() < 6) continue;
    const matLower = (m.material?.name ?? '').toLowerCase();
    const isPineFoliage = matLower.includes('material.014');
    const isPineTrunk = matLower.includes('material.013');
    const isAnyTreeTrunk =
      isPineTrunk ||
      matLower.includes('material tree 2') ||
      matLower.includes('material.016') ||
      matLower.includes('material.003');

    if (isAnyTreeTrunk) {
      m.computeWorldMatrix(true);
      const bb = m.getBoundingInfo().boundingBox;
      existingTreeCenters.push({ x: bb.centerWorld.x, z: bb.centerWorld.z });
    }

    if ((isPineFoliage || isPineTrunk) && m.parent instanceof TransformNode) {
      let entry = byParent.get(m.parent);
      if (!entry) {
        entry = { foliage: null, trunk: null };
        byParent.set(m.parent, entry);
      }
      if (isPineFoliage) entry.foliage = m;
      if (isPineTrunk) entry.trunk = m;
    }
  }

  for (const entry of byParent.values()) {
    if (entry.foliage && entry.trunk) {
      foliageSrc = entry.foliage;
      trunkSrc = entry.trunk;
      break;
    }
  }

  if (!foliageSrc || !trunkSrc) return empty;

  foliageSrc.computeWorldMatrix(true);
  trunkSrc.computeWorldMatrix(true);
  const fBB = foliageSrc.getBoundingInfo().boundingBox;
  const tBB = trunkSrc.getBoundingInfo().boundingBox;
  // Compute exact world-space trunk-base-to-foliage-apex vector so we de-tilt ANY artist lean
  // baked into the source GLB pine and align our template axis 100% strictly vertical (+Y)!
  let pivotX = tBB.centerWorld.x;
  let pivotZ = tBB.centerWorld.z;
  const pivotY = Math.min(tBB.minimumWorld.y, fBB.minimumWorld.y);

  // Measure lowest trunk centroid & highest foliage apex in world space
  const tPos = trunkSrc.getVerticesData(VertexBuffer.PositionKind);
  const fPos = foliageSrc.getVerticesData(VertexBuffer.PositionKind);
  const tWm = trunkSrc.getWorldMatrix();
  const fWm = foliageSrc.getWorldMatrix();
  let baseSumX = 0;
  let baseSumZ = 0;
  let baseCount = 0;
  if (tPos) {
    const baseThreshY = tBB.minimumWorld.y + (tBB.maximumWorld.y - tBB.minimumWorld.y) * 0.25;
    for (let i = 0; i < tPos.length; i += 3) {
      const wp = Vector3.TransformCoordinates(new Vector3(tPos[i], tPos[i + 1], tPos[i + 2]), tWm);
      if (wp.y <= baseThreshY) {
        baseSumX += wp.x;
        baseSumZ += wp.z;
        baseCount++;
      }
    }
  }
  if (baseCount > 0) {
    pivotX = baseSumX / baseCount;
    pivotZ = baseSumZ / baseCount;
  }

  let apexX = fBB.centerWorld.x;
  let apexY = fBB.maximumWorld.y;
  let apexZ = fBB.centerWorld.z;
  if (fPos) {
    let bestY = -Infinity;
    for (let i = 0; i < fPos.length; i += 3) {
      const wp = Vector3.TransformCoordinates(new Vector3(fPos[i], fPos[i + 1], fPos[i + 2]), fWm);
      if (wp.y > bestY) {
        bestY = wp.y;
        apexX = wp.x;
        apexY = wp.y;
        apexZ = wp.z;
      }
    }
  }

  const srcAxis = new Vector3(apexX - pivotX, apexY - pivotY, apexZ - pivotZ);
  const rawHeight = Math.max(2.0, srcAxis.length());
  srcAxis.normalize();

  // Build exact minimal rotation matrix taking srcAxis -> (0, 1, 0) so template pine points dead straight UP!
  let uprightMat = Matrix.Identity();
  const dotUp = Math.max(-1, Math.min(1, Vector3.Dot(srcAxis, Vector3.Up())));
  if (dotUp < 0.99999) {
    const rotAxis = Vector3.Cross(srcAxis, Vector3.Up());
    if (rotAxis.lengthSquared() > 1e-6) {
      rotAxis.normalize();
      const angle = Math.acos(dotUp);
      const q = Quaternion.RotationAxis(rotAxis, angle);
      Matrix.FromQuaternionToRef(q, uprightMat);
    }
  }

  // Normalize template height to 1.0m unit pine so instance scale directly equals real height in metres!
  const invScaleY = 1.0 / rawHeight;

  const foliageVd = buildCenteredPineTemplate(foliageSrc, pivotX, pivotY, pivotZ, invScaleY, uprightMat);
  const trunkVd = buildCenteredPineTemplate(trunkSrc, pivotX, pivotY, pivotZ, invScaleY, uprightMat);
  if (!foliageVd || !trunkVd) return empty;

  // 2. Scatter lush multi-scale alpine pine groves across BOTH the open RIGHT-SIDE rough hillside
  //    AND the open LEFT-SIDE rough hillside (behind/left of the bunker out to the left coastal rocks!)
  //    using exact coordinate-invariant (teePos -> pinPos) forward & right basis vectors!
  const rand = mulberry32(482917);
  const rightTarget = isMobile ? 74 : 132;
  const leftTarget = isMobile ? 38 : 68;
  const minSpacingM = isMobile ? 4.2 : 3.35;
  const minSpacingSq = minSpacingM * minSpacingM;

  const fwd = new Vector3(pinPos.x - teePos.x, 0, pinPos.z - teePos.z);
  const rawHoleLen = fwd.length();
  const holeLen = Math.max(20, rawHoleLen);
  if (rawHoleLen > 1e-4) fwd.scaleInPlace(1 / rawHoleLen);
  else fwd.set(0, 0, -1);
  // Left-Handed Babylon: Up × Forward = Right (positive sideM = right hillside, negative sideM = left hillside!)
  const right = Vector3.Cross(Vector3.Up(), fwd).normalize();

  interface PlacedPine {
    x: number;
    y: number;
    z: number;
    heightM: number;
    widthMult: number;
    yaw: number;
    leanX: number;
    leanZ: number;
    slopeNormal?: Vector3;
    slopeAlignBlend?: number;
    sinkM: number;
    forceShadow?: boolean;
    chunkKey: string;
  }

  const placed: PlacedPine[] = [];
  // 34m chunks keep draw calls & VBOs minimal (~8-12 chunks total) while preserving crisp frustum culling!
  const chunkSizeM = 34;

  const tryScatterRegion = (
    regionTarget: number,
    zones: Array<{ minAlong: number; maxAlong: number; minSide: number; maxSide: number; weight: number }>,
    apronRadiusM: number,
    sightlineHalfWidthM: number,
  ) => {
    let regionPlaced = 0;
    // O(1) Poisson check runs BEFORE raycasting so full forest density completes rapidly!
    const maxAttempts = regionTarget * 28;
    for (let attempt = 0; attempt < maxAttempts && regionPlaced < regionTarget; attempt++) {
      let r = rand();
      let zPick = zones[zones.length - 1];
      for (let zi = 0; zi < zones.length; zi++) {
        if (r <= zones[zi].weight) {
          zPick = zones[zi];
          break;
        }
        r -= zones[zi].weight;
      }

      const alongM = zPick.minAlong + rand() * (zPick.maxAlong - zPick.minAlong);
      const sideM = zPick.minSide + rand() * (zPick.maxSide - zPick.minSide);
      const x = teePos.x + fwd.x * alongM + right.x * sideM;
      const z = teePos.z + fwd.z * alongM + right.z * sideM;

      // Keep clear of tee box, pin island, drop zone, and main Hole 1 shot sightline!
      if ((x - teePos.x) * (x - teePos.x) + (z - teePos.z) * (z - teePos.z) < 16 * 16) continue;
      if ((x - pinPos.x) * (x - pinPos.x) + (z - pinPos.z) * (z - pinPos.z) < 20 * 20) continue;
      if (alongM > 10 && alongM < holeLen + 8 && Math.abs(sideM) < sightlineHalfWidthM) continue;
      let inExcluded = false;
      for (let ei = 0; ei < excludeZones.length; ei++) {
        const ez = excludeZones[ei];
        if ((x - ez.x) * (x - ez.x) + (z - ez.z) * (z - ez.z) < ez.radius * ez.radius) {
          inExcluded = true;
          break;
        }
      }
      if (inExcluded) continue;

      // Enforce cheap O(1) Poisson-disc spacing FIRST so we skip raycasting on 80% of overlapping candidates!
      let tooClose = false;
      for (let i = 0; i < existingTreeCenters.length; i++) {
        const ex = existingTreeCenters[i];
        const dx = x - ex.x;
        const dz = z - ex.z;
        if (dx * dx + dz * dz < 3.8 * 3.8) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      for (let i = 0; i < placed.length; i++) {
        const pl = placed[i];
        const dx = x - pl.x;
        const dz = z - pl.z;
        if (dx * dx + dz * dz < minSpacingSq) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      // Sample exact terrain surface: must be strictly 'rough' at center & 4 apron/slope probes (5 raycasts max)
      const centerSample = sampleTerrain(x, z, 32);
      if (!centerSample.hit || centerSample.surface !== 'rough') continue;

      let safeGround = true;
      let lowestTrunkY = centerSample.y;
      const slopeProbeR = Math.max(0.9, apronRadiusM * 0.72);
      for (const [ox, oz] of [
        [slopeProbeR, 0],
        [-slopeProbeR, 0],
        [0, slopeProbeR],
        [0, -slopeProbeR],
      ] as const) {
        const s = sampleTerrain(x + ox, z + oz, centerSample.y + 8);
        if (!s.hit || s.surface !== 'rough') {
          safeGround = false;
          break;
        }
        // Estimate downhill drop at trunk radius (~0.7m) cleanly from the apron slope
        const estTrunkY = centerSample.y + (s.y - centerSample.y) * Math.min(1, 0.75 / slopeProbeR);
        if (estTrunkY < lowestTrunkY) lowestTrunkY = estTrunkY;
      }
      if (!safeGround) continue;

      // Natural varied pine heights (5.8m saplings up to 11.8m hero pines!) matching original chunky GLB silhouettes
      const sizeRoll = rand();
      const heightM = 5.8 + Math.pow(sizeRoll, 1.1) * 6.0;
      const widthMult = 0.96 + rand() * 0.24;
      const yaw = rand() * Math.PI * 2;
      // Stand clearly upright with subtle natural ±2.8° organic tilt variation!
      const leanX = (rand() - 0.5) * 0.095;
      const leanZ = (rand() - 0.5) * 0.095;

      const cx = Math.floor(x / chunkSizeM);
      const cz = Math.floor(z / chunkSizeM);
      placed.push({
        x,
        // Sink 0.52m below the lowest downhill trunk-edge terrain probe so EVERY pine trunk intersects the terrain solidly!
        y: lowestTrunkY - 0.52,
        z,
        heightM,
        widthMult,
        yaw,
        leanX,
        leanZ,
        sinkM: 0.52,
        chunkKey: `${cx}_${cz}`,
      });
      regionPlaced++;
    }
  };

  // Region A: Open RIGHT-SIDE rough hillside (foreground-right, mid-right & far-right slope)
  tryScatterRegion(
    rightTarget,
    [
      { minAlong: 18, maxAlong: holeLen + 26, minSide: 12, maxSide: 96, weight: 0.88 },
      { minAlong: holeLen - 12, maxAlong: holeLen + 45, minSide: -8, maxSide: 72, weight: 0.12 },
    ],
    2.3,
    12.0,
  );

  // Region B: Open LEFT-SIDE rough hillside (behind/left of the sand bunker & between left boulders and horizon trees!)
  tryScatterRegion(
    leftTarget,
    [
      { minAlong: 22, maxAlong: holeLen + 14, minSide: -86, maxSide: -16, weight: 0.82 },
      { minAlong: 8, maxAlong: 48, minSide: -78, maxSide: -22, weight: 0.18 },
    ],
    2.9,
    15.0,
  );

  // Extra Island Regions (e.g., Hole 2 Island 1): pines pointing mainly upwards, gently aligned to terrain slopes,
  // with trunks sunk deeply & solidly into the rough grass so ZERO trunks ever float on curved island hills!
  for (const isl of extraIslands) {
    const target = isMobile ? Math.round(isl.targetCount * 0.58) : isl.targetCount;
    const alignBlend = isl.slopeAlignBlend ?? 0.22;
    const sinkM = isl.trunkSinkM ?? 0.85;
    const minY = isl.minGroundY ?? -Infinity;
    const spanX = Math.max(1, isl.maxX - isl.minX);
    const spanZ = Math.max(1, isl.maxZ - isl.minZ);

    let corrFwdX = 0;
    let corrFwdZ = 0;
    let corrLen = 0;
    const corrHalfW = isl.corridorHalfWidthM ?? 0;
    if (isl.corridorStart && isl.corridorEnd && corrHalfW > 0) {
      const dx = isl.corridorEnd.x - isl.corridorStart.x;
      const dz = isl.corridorEnd.z - isl.corridorStart.z;
      corrLen = Math.hypot(dx, dz);
      if (corrLen > 1) {
        corrFwdX = dx / corrLen;
        corrFwdZ = dz / corrLen;
      }
    }

    let islPlaced = 0;
    const maxAttempts = target * 70;
    const probeR = isl.probeRadiusM ?? 1.05;
    const [hMin, hMax] = isl.heightRangeM ?? [6.2, 12.2];
    const islMidX = (isl.minX + isl.maxX) * 0.5;
    const islMidZ = (isl.minZ + isl.maxZ) * 0.5;
    const islHalfX = Math.max(1, spanX * 0.5);
    const islHalfZ = Math.max(1, spanZ * 0.5);
    const keepoutFracSq = isl.innerCenterKeepoutFrac ? isl.innerCenterKeepoutFrac * isl.innerCenterKeepoutFrac : 0;
    for (let attempt = 0; attempt < maxAttempts && islPlaced < target; attempt++) {
      const x = isl.minX + rand() * spanX;
      const z = isl.minZ + rand() * spanZ;

      // Keep the middle plateau of the island open so pines frame the scenic outer perimeter edges!
      if (keepoutFracSq > 0) {
        const nx = (x - islMidX) / islHalfX;
        const nz = (z - islMidZ) / islHalfZ;
        if (nx * nx + nz * nz < keepoutFracSq) continue;
      }

      // Optional: restrict placement strictly behind the pin (back of green) or well short of the green front!
      if ((isl.minPastEndM !== undefined || isl.maxPastEndM !== undefined) && corrLen > 1 && isl.corridorEnd) {
        const px = x - isl.corridorEnd.x;
        const pz = z - isl.corridorEnd.z;
        const pastEnd = px * corrFwdX + pz * corrFwdZ;
        if (isl.minPastEndM !== undefined && pastEnd < isl.minPastEndM) continue;
        if (isl.maxPastEndM !== undefined && pastEnd > isl.maxPastEndM) continue;
      }

      // Keep playable landing corridor open down the middle of the island + optional left/right perimeter split
      if (corrLen > 1 && isl.corridorStart) {
        const origin = isl.axisOrigin ?? isl.corridorStart;
        const rx = x - origin.x;
        const rz = z - origin.z;
        const along = rx * corrFwdX + rz * corrFwdZ;
        // Left-handed Babylon: Up x Fwd = Right => rightX = corrFwdZ, rightZ = -corrFwdX
        const signedSide = rx * corrFwdZ - rz * corrFwdX;
        if (isl.sideFilter === 'left' && signedSide > -(isl.minSideFromAxisM ?? 0)) continue;
        if (isl.sideFilter === 'right' && signedSide < (isl.minSideFromAxisM ?? 0)) continue;
        if (corrHalfW > 0 && along > -200 && along < corrLen + 50 && Math.abs(signedSide) < corrHalfW) continue;
      }

      let inExcluded = false;
      for (let ei = 0; ei < excludeZones.length; ei++) {
        const ez = excludeZones[ei];
        if ((x - ez.x) * (x - ez.x) + (z - ez.z) * (z - ez.z) < ez.radius * ez.radius) {
          inExcluded = true;
          break;
        }
      }
      if (inExcluded) continue;

      let tooClose = false;
      for (let i = 0; i < existingTreeCenters.length; i++) {
        const ex = existingTreeCenters[i];
        const dx = x - ex.x;
        const dz = z - ex.z;
        if (dx * dx + dz * dz < 4.0 * 4.0) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      for (let i = 0; i < placed.length; i++) {
        const pl = placed[i];
        const dx = x - pl.x;
        const dz = z - pl.z;
        if (dx * dx + dz * dz < minSpacingSq * 1.25) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;

      const centerSample = sampleTerrain(x, z, 36);
      if (!centerSample.hit || centerSample.surface !== 'rough') continue;
      if (centerSample.y < minY) continue;
      // Reject extreme vertical cliffs so trunks sit cleanly inside grassy island slopes
      if (centerSample.normal.y < 0.56) continue;

      let safeGround = true;
      let lowestTrunkY = centerSample.y;
      for (const [ox, oz] of [
        [probeR, 0],
        [-probeR, 0],
        [0, probeR],
        [0, -probeR],
      ] as const) {
        const s = sampleTerrain(x + ox, z + oz, centerSample.y + 8);
        if (!s.hit || s.surface !== 'rough' || s.y < minY - 0.5) {
          safeGround = false;
          break;
        }
        if (Math.abs(s.y - centerSample.y) > 1.85) {
          safeGround = false;
          break;
        }
        if (s.y < lowestTrunkY) lowestTrunkY = s.y;
      }
      if (!safeGround) continue;

      const sizeRoll = rand();
      const heightM = hMin + Math.pow(sizeRoll, 1.08) * Math.max(0.5, hMax - hMin);
      const widthMult = 0.96 + rand() * 0.24;
      const yaw = rand() * Math.PI * 2;
      const leanX = (rand() - 0.5) * 0.06;
      const leanZ = (rand() - 0.5) * 0.06;
      const cx = Math.floor(x / chunkSizeM);
      const cz = Math.floor(z / chunkSizeM);

      placed.push({
        x,
        y: lowestTrunkY - sinkM,
        z,
        heightM,
        widthMult,
        yaw,
        leanX,
        leanZ,
        slopeNormal: centerSample.normal.clone().normalize(),
        slopeAlignBlend: alignBlend,
        sinkM,
        forceShadow: false,
        chunkKey: `isl_${cx}_${cz}`,
      });
      islPlaced++;
    }
  }

  if (placed.length === 0) return empty;

  // 3. Build spatially-chunked ThinInstance meshes for true per-chunk camera frustum culling!
  const chunks = new Map<string, PlacedPine[]>();
  for (const p of placed) {
    let arr = chunks.get(p.chunkKey);
    if (!arr) {
      arr = [];
      chunks.set(p.chunkKey, arr);
    }
    arr.push(p);
  }

  const root = new TransformNode('wallaceScatteredPineForestRoot', scene);
  const createdMeshes: Mesh[] = [];
  const treeBases: ScatteredPineBase[] = [];

  const midCourseX = (teePos.x + pinPos.x) * 0.5;
  const midCourseZ = (teePos.z + pinPos.z) * 0.5;

  let chunkIdx = 0;
  for (const [key, group] of chunks) {
    const matrices = new Float32Array(group.length * 16);
    let sumX = 0;
    let sumZ = 0;
    let chunkForceShadow = false;
    for (let i = 0; i < group.length; i++) {
      const p = group[i];
      sumX += p.x;
      sumZ += p.z;
      if (p.forceShadow) chunkForceShadow = true;
      const scale = new Vector3(p.heightM * p.widthMult, p.heightM, p.heightM * p.widthMult);
      let rot: Quaternion;
      if (p.slopeNormal && p.slopeAlignBlend && p.slopeAlignBlend > 0) {
        // Point mainly upwards (+Y) with gentle alignment to the local island slope normal + organic yaw/jitter!
        const targetUp = Vector3.Lerp(Vector3.Up(), p.slopeNormal, p.slopeAlignBlend).normalize();
        const tiltQ = new Quaternion();
        Quaternion.FromUnitVectorsToRef(Vector3.Up(), targetUp, tiltQ);
        const jitterYawQ = Quaternion.FromEulerAngles(p.leanX, p.yaw, p.leanZ);
        rot = tiltQ.multiply(jitterYawQ);
      } else {
        rot = Quaternion.FromEulerAngles(p.leanX, p.yaw, p.leanZ);
      }
      const pos = new Vector3(p.x, p.y, p.z);
      const mat = Matrix.Compose(scale, rot, pos);
      mat.copyToArray(matrices, i * 16);

      treeBases.push({
        x: p.x,
        z: p.z,
        refY: p.y + p.sinkM,
        radius: Math.max(1.2, Math.min(3.4, p.heightM * 0.25)),
      });
    }
    const avgX = sumX / group.length;
    const avgZ = sumZ / group.length;
    // Only cast CSM dynamic shadows for near/mid chunks within 95m of the playable corridor (or explicit island chunks!)
    const nearCorridor = chunkForceShadow || Math.hypot(avgX - midCourseX, avgZ - midCourseZ) <= 95;

    // Each chunk MUST have its own Geometry because Babylon ThinInstances attach world-matrix buffers onto Geometry!
    const setupChunk = (name: string, vd: VertexData, material: AbstractMesh['material'], castShadow: boolean) => {
      const m = new Mesh(name, scene);
      vd.applyToMesh(m, false);
      m.material = material;
      m.parent = root;
      m.isPickable = false;
      m.receiveShadows = true;
      // Strict per-chunk hardware frustum culling: off-screen chunks process ZERO vertices & ZERO fragments!
      m.alwaysSelectAsActiveMesh = false;
      m.cullingStrategy = AbstractMesh.CULLINGSTRATEGY_BOUNDINGSPHERE_ONLY;
      m.thinInstanceSetBuffer('matrix', matrices, 16, true);
      m.thinInstanceRefreshBoundingInfo(true, true);
      m.computeWorldMatrix(true);
      m.freezeWorldMatrix();
      m.doNotSyncBoundingInfo = true;
      if (shadowGen && castShadow) {
        shadowGen.addShadowCaster(m, false);
      }
      createdMeshes.push(m);
    };

    // Cast shadows on near/mid desktop chunks only (far chunks & mobile use baked 1-draw-call ContactShadowSystem!)
    setupChunk(`pineForestFoliageChunk_${chunkIdx}_${key}`, foliageVd, foliageSrc.material, !isMobile && nearCorridor);
    setupChunk(`pineForestTrunkChunk_${chunkIdx}_${key}`, trunkVd, trunkSrc.material, !isMobile && nearCorridor);
    chunkIdx++;
  }

  return {
    meshes: createdMeshes,
    treeBases,
    treeCount: placed.length,
    chunkCount: chunks.size,
    dispose: () => {
      for (const m of createdMeshes) m.dispose();
      root.dispose();
    },
  };
}
