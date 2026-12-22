import {
  AbstractMesh,
  Color3,
  Effect,
  Matrix,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Quaternion,
  Scene,
  ShaderMaterial,
  ShadowGenerator,
  TransformNode,
  Vector3,
  VertexBuffer,
} from '@babylonjs/core';
import type { TerrainSample } from './golfPhysics';

export interface HazardStakesAndDropZoneRig {
  dropZonePos: Vector3;
  dropZoneAimYaw: number;
  dropZoneRadiusM: number;
  stakeCount: number;
  stakePositions: Array<{ x: number; y: number; z: number }>;
  triggerDropHighlight: () => void;
  update: (timeSec: number) => void;
  dispose: () => void;
}

function hash2D(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Builds a single stylized low-poly 6-sided chamfered RED WOODEN HAZARD STAKE template
 * (weathered timber soil collar + bright hazard-red faceted wooden shaft + angled beveled red cap)
 * matching Wallace Creek's clean faceted arcade art style — rendered via hardware ThinInstances (1 draw call!).
 */
function buildStylizedRedStakeTemplate(scene: Scene): { mesh: Mesh; material: PBRMaterial } {
  const parts: Mesh[] = [];

  // 1. Buried/soil-line weathered timber base collar (-0.24m .. +0.13m) so stake NEVER floats on slopes
  const woodBase = MeshBuilder.CreateCylinder(
    'hazardStakeWoodBase',
    {
      height: 0.37,
      diameterTop: 0.108,
      diameterBottom: 0.122,
      tessellation: 6,
    },
    scene,
  );
  woodBase.position.y = -0.055;
  parts.push(woodBase);

  // 2. Main painted hazard-red hexagonal wooden shaft (+0.13m .. +0.76m)
  const redShaft = MeshBuilder.CreateCylinder(
    'hazardStakeRedShaft',
    {
      height: 0.63,
      diameterTop: 0.096,
      diameterBottom: 0.108,
      tessellation: 6,
    },
    scene,
  );
  redShaft.position.y = 0.445;
  parts.push(redShaft);

  // 3. Crisp chamfered faceted pyramid top cap (+0.76m .. +0.86m)
  const redCap = MeshBuilder.CreateCylinder(
    'hazardStakeRedCap',
    {
      height: 0.1,
      diameterTop: 0.036,
      diameterBottom: 0.096,
      tessellation: 6,
    },
    scene,
  );
  redCap.position.y = 0.81;
  parts.push(redCap);

  // Bake warm stylized vertex colors per part (weathered oak timber base -> championship crimson red -> sunlit cap)
  const partColors: Array<[number, number, number]> = [
    [0.42, 0.25, 0.13], // Warm weathered timber collar near soil
    [0.86, 0.11, 0.11], // Vibrant championship red wooden post
    [0.98, 0.22, 0.18], // Sunlit chamfered red wooden cap
  ];

  for (let p = 0; p < parts.length; p++) {
    const m = parts[p];
    m.bakeCurrentTransformIntoVertices();
    const pos = m.getVerticesData(VertexBuffer.PositionKind);
    if (!pos) continue;
    const vCount = pos.length / 3;
    const cols = new Float32Array(vCount * 4);
    const [r, g, b] = partColors[p];
    for (let i = 0; i < vCount; i++) {
      const vy = pos[i * 3 + 1];
      // Subtle vertical wood shading so stakes feel richly grounded & stylized
      const shade = p === 1 ? 0.88 + Math.max(0, Math.min(1, (vy - 0.12) / 0.64)) * 0.18 : 1.0;
      cols[i * 4] = Math.min(1, r * shade);
      cols[i * 4 + 1] = Math.min(1, g * shade);
      cols[i * 4 + 2] = Math.min(1, b * shade);
      cols[i * 4 + 3] = 1.0;
    }
    m.setVerticesData(VertexBuffer.ColorKind, cols, false);
  }

  const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, false);
  if (!merged) {
    throw new Error('Failed to merge stylized red wooden hazard stake template');
  }
  merged.name = 'wallaceRedHazardStakes';
  merged.convertToFlatShadedMesh();
  merged.isPickable = false;
  merged.receiveShadows = true;

  const mat = new PBRMaterial('wallaceRedHazardStakeMat', scene);
  mat.albedoColor = Color3.White();
  mat.metallic = 0.02;
  mat.roughness = 0.64;
  mat.specularIntensity = 0.24;
  mat.environmentIntensity = 0.42;
  mat.backFaceCulling = true;
  merged.material = mat;

  return { mesh: merged, material: mat };
}

/**
 * Finds the best playable green grassy hilltop immediately on the RIGHT side of the sand bunker
 * (looking from Tee Box toward Island Putting Green) for the official Dropping Zone.
 * Guarantees the entire 5.4m × 3.8m drop-zone pad AND an outer safety margin sit strictly on dry elevated turf — NEVER in water!
 */
function findBunkerRightHillDropZone(
  teePos: Vector3,
  pinPos: Vector3,
  bunkerMeshes: AbstractMesh[],
  waterLevelY: number,
  sampleTerrain: (x: number, z: number, startY?: number) => TerrainSample,
  sampleLandHeightY: (x: number, z: number) => number | null,
  fastTurfCell: (x: number, z: number) => { dryPlayable: boolean; y: number; normY: number },
  fastLandY: (x: number, z: number) => number | null,
  existingTrees: Array<{ x: number; z: number }>,
): { pos: Vector3; aimYaw: number } {
  const fwd = new Vector3(pinPos.x - teePos.x, 0, pinPos.z - teePos.z);
  const holeLen = Math.max(20, fwd.length());
  fwd.scaleInPlace(1 / holeLen);
  // Left-handed Babylon: Up x Forward = Right (positive side = right side of hole looking from tee!)
  const right = Vector3.Cross(Vector3.Up(), fwd).normalize();

  // Sample true bunker mesh vertices in world space (avoids diagonal AABB inflation pushing past the green peninsula!)
  let bAlongSum = 0;
  let bSideSum = 0;
  let bAlongMin = Infinity;
  let bAlongMax = -Infinity;
  let bSideMin = Infinity;
  let bSideMax = -Infinity;
  let bVertSamples = 0;
  const bunkerPtsXZ: Array<{ x: number; z: number }> = [];

  for (const bm of bunkerMeshes) {
    bm.computeWorldMatrix(true);
    const wm = bm.getWorldMatrix();
    const posData = bm.getVerticesData(VertexBuffer.PositionKind);
    if (posData && posData.length >= 3) {
      const vCount = posData.length / 3;
      const stride = Math.max(1, Math.floor(vCount / 160));
      const tmp = Vector3.Zero();
      for (let i = 0; i < vCount; i += stride) {
        tmp.set(posData[i * 3], posData[i * 3 + 1], posData[i * 3 + 2]);
        const wp = Vector3.TransformCoordinates(tmp, wm);
        const dx = wp.x - teePos.x;
        const dz = wp.z - teePos.z;
        const al = dx * fwd.x + dz * fwd.z;
        const sd = dx * right.x + dz * right.z;
        bAlongMin = Math.min(bAlongMin, al);
        bAlongMax = Math.max(bAlongMax, al);
        bSideMin = Math.min(bSideMin, sd);
        bSideMax = Math.max(bSideMax, sd);
        bAlongSum += al;
        bSideSum += sd;
        bVertSamples++;
        bunkerPtsXZ.push({ x: wp.x, z: wp.z });
      }
    } else {
      const bb = bm.getBoundingInfo().boundingBox;
      for (const c of bb.vectorsWorld) {
        const dx = c.x - teePos.x;
        const dz = c.z - teePos.z;
        const al = dx * fwd.x + dz * fwd.z;
        const sd = dx * right.x + dz * right.z;
        bAlongMin = Math.min(bAlongMin, al);
        bAlongMax = Math.max(bAlongMax, al);
        bSideMin = Math.min(bSideMin, sd);
        bSideMax = Math.max(bSideMax, sd);
      }
      const center = bb.centerWorld;
      bAlongSum += (center.x - teePos.x) * fwd.x + (center.z - teePos.z) * fwd.z;
      bSideSum += (center.x - teePos.x) * right.x + (center.z - teePos.z) * right.z;
      bVertSamples++;
      bunkerPtsXZ.push({ x: center.x, z: center.z });
    }
  }

  const hasBunker = bVertSamples > 0 && Number.isFinite(bAlongMin) && Number.isFinite(bSideMin);
  const bunkerAlong = hasBunker ? bAlongSum / bVertSamples : holeLen * 0.52;
  const bunkerSide = hasBunker ? bSideSum / bVertSamples : -14.0;
  const alongLo = hasBunker ? Math.max(18, bAlongMin - 18) : holeLen * 0.35;
  const alongHi = hasBunker ? Math.min(holeLen - 16, bAlongMax + 12) : holeLen * 0.72;
  const sideLo = hasBunker ? bSideMin - 8 : -32;
  const sideHi = hasBunker ? bSideMax + 26 : 32;

  const isDryPlayableTurf = (s: TerrainSample, wx: number, wz: number, minClearAboveWater: number, minNormalY: number): boolean => {
    if (!s.hit) return false;
    if (s.surface !== 'rough' && s.surface !== 'fairway') return false;
    if (s.y < waterLevelY + minClearAboveWater) return false;
    if (s.normal.y < minNormalY) return false;
    const ly = sampleLandHeightY(wx, wz);
    if (ly === null || ly < waterLevelY + minClearAboveWater) return false;
    return true;
  };

  const evaluateCandidate = (
    wx: number,
    wz: number,
    along: number,
    side: number,
    padRadius: number,
    waterBufferRadius: number,
    minCenterAboveWater: number,
    minRingAboveWater: number,
    minCenterNormY: number,
    minRingNormY: number,
    treeClearance: number,
  ): { y: number; score: number } | null => {
    const cSample = sampleTerrain(wx, wz, 34);
    if (!isDryPlayableTurf(cSample, wx, wz, minCenterAboveWater, minCenterNormY)) return null;

    let minNormY = cSample.normal.y;
    let maxDeltaY = 0;

    // Inner ring (1.8m) + Full pad ring (padRadius, >= 3.3m half-diagonal of 5.4m x 3.8m pad)
    for (const [ringR, samples] of [
      [Math.min(1.8, padRadius * 0.55), 8],
      [padRadius, 12],
    ] as const) {
      for (let a = 0; a < samples; a++) {
        const ang = (a / samples) * Math.PI * 2;
        const px = wx + Math.cos(ang) * ringR;
        const pz = wz + Math.sin(ang) * ringR;
        const s = sampleTerrain(px, pz, cSample.y + 6);
        if (!isDryPlayableTurf(s, px, pz, minRingAboveWater, minRingNormY)) {
          return null;
        }
        if (s.normal.y < minNormY) minNormY = s.normal.y;
        const dy = Math.abs(s.y - cSample.y);
        if (dy > maxDeltaY) maxDeltaY = dy;
      }
    }

    // Outer water-exclusion ring: ensure NO water sits right up against the drop-zone rim!
    for (let a = 0; a < 12; a++) {
      const ang = (a / 12) * Math.PI * 2;
      const px = wx + Math.cos(ang) * waterBufferRadius;
      const pz = wz + Math.sin(ang) * waterBufferRadius;
      const s = sampleTerrain(px, pz, cSample.y + 6);
      const ly = sampleLandHeightY(px, pz);
      if (!s.hit || s.surface === 'water' || s.y <= waterLevelY + 0.35 || ly === null || ly <= waterLevelY + 0.35) {
        return null;
      }
    }

    // Keep cleanly away from any existing GLB trees
    const treeClearSq = treeClearance * treeClearance;
    for (let i = 0; i < existingTrees.length; i++) {
      const t = existingTrees[i];
      const dSq = (wx - t.x) * (wx - t.x) + (wz - t.z) * (wz - t.z);
      if (dSq < treeClearSq) return null;
    }

    // Distance to nearest bunker vertex (for crisp placement right beside the bunker lip!)
    let minBunkerDist = 8.0;
    if (bunkerPtsXZ.length > 0) {
      let minSq = Infinity;
      for (let i = 0; i < bunkerPtsXZ.length; i++) {
        const bp = bunkerPtsXZ[i];
        const dSq = (wx - bp.x) * (wx - bp.x) + (wz - bp.z) * (wz - bp.z);
        if (dSq < minSq) minSq = dSq;
      }
      minBunkerDist = Math.sqrt(minSq);
    }

    // Scoring:
    // 1. Strongly prefer the lush green peninsula immediately to the RIGHT of the bunker (between bunker & creek/bridge!)
    // 2. Ideal separation ~4.5m..8.5m outside the sand bunker lip
    // 3. Elevated hill crest, smooth & flat playable lie (high minNormY, low maxDeltaY)
    // 4. Clean sightline toward the pin, slightly short/beside bunker (never nearer the hole across the creek if peninsula works!)
    const rightOfBunker = side > bunkerSide ? 14.0 : -8.0;
    const peninsulaBonus = hasBunker && side >= bunkerSide && side <= bSideMax + 6.0 ? 10.0 : 0.0;
    const bunkerProximity = Math.max(-10.0, 10.0 - Math.abs(minBunkerDist - 6.0) * 1.1);
    const alongPref = -Math.abs(along - (bunkerAlong - 4.0)) * 0.32;
    const hillBonus = (cSample.y - waterLevelY) * 1.15;
    const flatBonus = minNormY * 9.0 - maxDeltaY * 4.0;
    const score = rightOfBunker + peninsulaBonus + bunkerProximity + alongPref + hillBonus + flatBonus;

    return { y: cSample.y, score };
  };

  // Fast O(1) grid pre-screen: eliminates 99.5% of candidates with ZERO raycasts, then exact-raycast verifies ONLY top candidates!
  const quickScreen = (
    wx: number,
    wz: number,
    along: number,
    side: number,
    padRadius: number,
    waterBufferRadius: number,
    minCenterAboveWater: number,
    minRingAboveWater: number,
    minCenterNormY: number,
    treeClearance: number,
  ): number | null => {
    const c = fastTurfCell(wx, wz);
    if (!c.dryPlayable || c.y < waterLevelY + minCenterAboveWater || c.normY < minCenterNormY) return null;

    const treeClearSq = treeClearance * treeClearance;
    for (let i = 0; i < existingTrees.length; i++) {
      const t = existingTrees[i];
      if ((wx - t.x) * (wx - t.x) + (wz - t.z) * (wz - t.z) < treeClearSq) return null;
    }

    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      const rCell = fastTurfCell(wx + ca * padRadius, wz + sa * padRadius);
      if (!rCell.dryPlayable || rCell.y < waterLevelY + minRingAboveWater) return null;
      const wY = fastLandY(wx + ca * waterBufferRadius, wz + sa * waterBufferRadius);
      if (wY === null || wY <= waterLevelY + 0.35) return null;
    }

    let minBunkerDist = 8.0;
    if (bunkerPtsXZ.length > 0) {
      let minSq = Infinity;
      for (let i = 0; i < bunkerPtsXZ.length; i++) {
        const bp = bunkerPtsXZ[i];
        const dSq = (wx - bp.x) * (wx - bp.x) + (wz - bp.z) * (wz - bp.z);
        if (dSq < minSq) minSq = dSq;
      }
      minBunkerDist = Math.sqrt(minSq);
    }

    const rightOfBunker = side > bunkerSide ? 14.0 : -8.0;
    const peninsulaBonus = hasBunker && side >= bunkerSide && side <= bSideMax + 6.0 ? 10.0 : 0.0;
    const bunkerProximity = Math.max(-10.0, 10.0 - Math.abs(minBunkerDist - 6.0) * 1.1);
    const alongPref = -Math.abs(along - (bunkerAlong - 4.0)) * 0.32;
    const hillBonus = (c.y - waterLevelY) * 1.15;
    return rightOfBunker + peninsulaBonus + bunkerProximity + alongPref + hillBonus + c.normY * 9.0;
  };

  let bestScore = -Infinity;
  let bestPos: Vector3 | null = null;

  const searchPass = (
    sLo: number,
    sHi: number,
    aLo: number,
    aHi: number,
    stepM: number,
    padRadius: number,
    waterBufferRadius: number,
    minCenterAboveWater: number,
    minRingAboveWater: number,
    minCenterNormY: number,
    minRingNormY: number,
    treeClearance: number,
  ) => {
    const shortlist: Array<{ wx: number; wz: number; along: number; side: number; approxScore: number }> = [];
    for (let side = sLo; side <= sHi; side += stepM) {
      for (let along = aLo; along <= aHi; along += stepM) {
        const wx = teePos.x + fwd.x * along + right.x * side;
        const wz = teePos.z + fwd.z * along + right.z * side;
        const approx = quickScreen(
          wx,
          wz,
          along,
          side,
          padRadius,
          waterBufferRadius,
          minCenterAboveWater,
          minRingAboveWater,
          minCenterNormY,
          treeClearance,
        );
        if (approx !== null) {
          shortlist.push({ wx, wz, along, side, approxScore: approx });
        }
      }
    }
    shortlist.sort((a, b) => b.approxScore - a.approxScore);
    const limit = Math.min(shortlist.length, 16);
    for (let i = 0; i < limit; i++) {
      const c = shortlist[i];
      const res = evaluateCandidate(
        c.wx,
        c.wz,
        c.along,
        c.side,
        padRadius,
        waterBufferRadius,
        minCenterAboveWater,
        minRingAboveWater,
        minCenterNormY,
        minRingNormY,
        treeClearance,
      );
      if (res && res.score > bestScore) {
        bestScore = res.score;
        bestPos = new Vector3(c.wx, res.y, c.wz);
      }
    }
  };

  // Pass 1 (Strict ideal): Full 3.5m dry-turf pad + 4.6m water-free buffer around the bunker peninsula & corridor
  searchPass(sideLo, sideHi, alongLo, alongHi, 1.5, 3.5, 4.6, 1.15, 0.85, 0.78, 0.72, 3.8);

  // Pass 2 (Relaxed dry-land fallback across the entire playable corridor — STILL strictly dry turf, NEVER water!)
  if (!bestPos) {
    searchPass(-36, 36, 16, holeLen - 16, 2.0, 2.7, 3.5, 0.8, 0.6, 0.65, 0.58, 2.8);
  }

  // Pass 3 (Absolute last-resort dry-land guarantee — never place in water!)
  if (!bestPos) {
    const teeSample = sampleTerrain(teePos.x, teePos.z, teePos.y + 6);
    bestPos = new Vector3(teePos.x, teeSample.hit ? teeSample.y : teePos.y, teePos.z);
  }

  const toPinX = pinPos.x - bestPos.x;
  const toPinZ = pinPos.z - bestPos.z;
  const aimYaw = Math.atan2(toPinX, toPinZ);

  return { pos: bestPos, aimYaw };
}

/**
 * Extracts ordered shoreline contours around ALL in-play water hazards (winding creek + island green pond)
 * via Marching Squares and places stakes evenly every `spacingM` (15m) along solid dry land right on the hazard rim.
 */
function computeEvenHazardStakePlacements(
  teePos: Vector3,
  pinPos: Vector3,
  dropZonePos: Vector3,
  waterLevelY: number,
  spacingM: number,
  sampleTerrain: (x: number, z: number, startY?: number) => TerrainSample,
  sampleLandHeightY: (x: number, z: number) => number | null,
  existingTrees: Array<{ x: number; z: number }>,
  coastalRocks: Array<{ x: number; z: number; radius: number }>,
): Array<{ x: number; y: number; z: number; yaw: number; tiltX: number; tiltZ: number }> {
  // Playable corridor bounding box covering creek valley, bridge, bunker bank & island putting green
  const fwd = new Vector3(pinPos.x - teePos.x, 0, pinPos.z - teePos.z);
  const holeLen = Math.max(20, fwd.length());
  fwd.scaleInPlace(1 / holeLen);
  const right = Vector3.Cross(Vector3.Up(), fwd).normalize();

  const minX = Math.min(teePos.x, pinPos.x) - 46;
  const maxX = Math.max(teePos.x, pinPos.x) + 46;
  const minZ = Math.min(teePos.z, pinPos.z) - 46;
  const maxZ = Math.max(teePos.z, pinPos.z) + 46;

  const step = 2.0;
  const nx = Math.max(8, Math.ceil((maxX - minX) / step));
  const nz = Math.max(8, Math.ceil((maxZ - minZ) / step));

  // 1 = dry land above waterLevelY, 0 = water
  const isLand = new Uint8Array((nx + 1) * (nz + 1));
  const inPlayCorridor = (wx: number, wz: number): boolean => {
    const dx = wx - teePos.x;
    const dz = wz - teePos.z;
    const al = dx * fwd.x + dz * fwd.z;
    const sd = dx * right.x + dz * right.z;
    // Keep strictly to the playable hole creek & island green water hazard (excludes outer ocean coastline behind cliffs!)
    return al >= -12 && al <= holeLen + 26 && Math.abs(sd) <= 44;
  };

  for (let iz = 0; iz <= nz; iz++) {
    const wz = minZ + iz * step;
    for (let ix = 0; ix <= nx; ix++) {
      const wx = minX + ix * step;
      if (!inPlayCorridor(wx, wz)) {
        isLand[iz * (nx + 1) + ix] = 0;
        continue;
      }
      const ly = sampleLandHeightY(wx, wz);
      isLand[iz * (nx + 1) + ix] = ly !== null && ly > waterLevelY + 0.1 ? 1 : 0;
    }
  }

  // Extract boundary segments with Marching Squares on the 2m grid
  interface Seg {
    ax: number;
    az: number;
    bx: number;
    bz: number;
    used: boolean;
  }
  const segs: Seg[] = [];

  const getLand = (ix: number, iz: number) => isLand[iz * (nx + 1) + ix];

  for (let iz = 0; iz < nz; iz++) {
    const z0 = minZ + iz * step;
    const z1 = z0 + step;
    const zm = z0 + step * 0.5;
    for (let ix = 0; ix < nx; ix++) {
      const x0 = minX + ix * step;
      const x1 = x0 + step;
      const xm = x0 + step * 0.5;

      const c0 = getLand(ix, iz); // bottom-left
      const c1 = getLand(ix + 1, iz); // bottom-right
      const c2 = getLand(ix + 1, iz + 1); // top-right
      const c3 = getLand(ix, iz + 1); // top-left
      const mask = c0 | (c1 << 1) | (c2 << 2) | (c3 << 3);
      if (mask === 0 || mask === 15) continue;

      // Edge midpoints: 0=bottom, 1=right, 2=top, 3=left
      const edgePt = (e: number): [number, number] => {
        if (e === 0) return [xm, z0];
        if (e === 1) return [x1, zm];
        if (e === 2) return [xm, z1];
        return [x0, zm];
      };
      const addEdgePair = (eA: number, eB: number) => {
        const [ax, az] = edgePt(eA);
        const [bx, bz] = edgePt(eB);
        segs.push({ ax, az, bx, bz, used: false });
      };

      switch (mask) {
        case 1:
        case 14:
          addEdgePair(3, 0);
          break;
        case 2:
        case 13:
          addEdgePair(0, 1);
          break;
        case 3:
        case 12:
          addEdgePair(3, 1);
          break;
        case 4:
        case 11:
          addEdgePair(1, 2);
          break;
        case 5:
          addEdgePair(3, 2);
          addEdgePair(0, 1);
          break;
        case 6:
        case 9:
          addEdgePair(0, 2);
          break;
        case 7:
        case 8:
          addEdgePair(3, 2);
          break;
        case 10:
          addEdgePair(3, 0);
          addEdgePair(1, 2);
          break;
      }
    }
  }

  // Stitch connected segments into ordered polylines / closed loops
  const keyOf = (x: number, z: number) => `${Math.round(x * 10)}_${Math.round(z * 10)}`;
  const adj = new Map<string, number[]>();
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const ka = keyOf(s.ax, s.az);
    const kb = keyOf(s.bx, s.bz);
    let la = adj.get(ka);
    if (!la) {
      la = [];
      adj.set(ka, la);
    }
    la.push(i);
    let lb = adj.get(kb);
    if (!lb) {
      lb = [];
      adj.set(kb, lb);
    }
    lb.push(i);
  }

  const polylines: Array<Array<{ x: number; z: number }>> = [];
  for (let i = 0; i < segs.length; i++) {
    if (segs[i].used) continue;
    segs[i].used = true;
    const pts: Array<{ x: number; z: number }> = [
      { x: segs[i].ax, z: segs[i].az },
      { x: segs[i].bx, z: segs[i].bz },
    ];

    // Extend forward from tail
    let extending = true;
    while (extending) {
      extending = false;
      const tail = pts[pts.length - 1];
      const candidates = adj.get(keyOf(tail.x, tail.z));
      if (!candidates) break;
      for (const idx of candidates) {
        if (segs[idx].used) continue;
        segs[idx].used = true;
        const s = segs[idx];
        const dA = (s.ax - tail.x) * (s.ax - tail.x) + (s.az - tail.z) * (s.az - tail.z);
        pts.push(dA < 0.01 ? { x: s.bx, z: s.bz } : { x: s.ax, z: s.az });
        extending = true;
        break;
      }
    }

    // Extend backward from head
    extending = true;
    while (extending) {
      extending = false;
      const head = pts[0];
      const candidates = adj.get(keyOf(head.x, head.z));
      if (!candidates) break;
      for (const idx of candidates) {
        if (segs[idx].used) continue;
        segs[idx].used = true;
        const s = segs[idx];
        const dA = (s.ax - head.x) * (s.ax - head.x) + (s.az - head.z) * (s.az - head.z);
        pts.unshift(dA < 0.01 ? { x: s.bx, z: s.bz } : { x: s.ax, z: s.az });
        extending = true;
        break;
      }
    }

    if (pts.length >= 6) {
      // Smooth jagged 2m grid stair-steps so arc-length measurement is accurate
      for (let pass = 0; pass < 2; pass++) {
        const closed =
          Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].z - pts[pts.length - 1].z) < 2.2;
        const next = pts.map((p) => ({ ...p }));
        for (let k = 0; k < pts.length; k++) {
          if (!closed && (k === 0 || k === pts.length - 1)) continue;
          const prev = pts[(k - 1 + pts.length) % pts.length];
          const curr = pts[k];
          const nxt = pts[(k + 1) % pts.length];
          next[k].x = prev.x * 0.25 + curr.x * 0.5 + nxt.x * 0.25;
          next[k].z = prev.z * 0.25 + curr.z * 0.5 + nxt.z * 0.25;
        }
        for (let k = 0; k < pts.length; k++) {
          pts[k].x = next[k].x;
          pts[k].z = next[k].z;
        }
      }
      polylines.push(pts);
    }
  }

  // Helper to compute outward inland direction at a shoreline point
  const getInlandDir = (wx: number, wz: number): { nx: number; nz: number } => {
    let gx = 0;
    let gz = 0;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const cx = Math.cos(ang);
      const cz = Math.sin(ang);
      const h = sampleLandHeightY(wx + cx * 2.2, wz + cz * 2.2);
      const dry = h !== null && h > waterLevelY + 0.15 ? 1 : -1;
      gx += cx * dry;
      gz += cz * dry;
    }
    const len = Math.hypot(gx, gz);
    if (len < 1e-3) return { nx: 0, nz: 1 };
    return { nx: gx / len, nz: gz / len };
  };

  // Walk every contour polyline and place red wooden stakes evenly every `spacingM` (15m)
  const placed: Array<{ x: number; y: number; z: number; yaw: number; tiltX: number; tiltZ: number }> = [];
  const minSepSq = (spacingM * 0.84) * (spacingM * 0.84);

  const tryPlaceAt = (sx: number, sz: number) => {
    // Reject outer corridor clipping artifacts (only stake true water-hazard margins!)
    const dxT = sx - teePos.x;
    const dzT = sz - teePos.z;
    const al = dxT * fwd.x + dzT * fwd.z;
    const sd = dxT * right.x + dzT * right.z;
    if (al < -6 || al > holeLen + 20 || Math.abs(sd) > 38) return;

    // Confirm real water exists right next to this shoreline point (not just corridor clip boundary!)
    let touchesWater = false;
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      const ly = sampleLandHeightY(sx + Math.cos(ang) * 2.6, sz + Math.sin(ang) * 2.6);
      if (ly === null || ly <= waterLevelY + 0.08) {
        touchesWater = true;
        break;
      }
    }
    if (!touchesWater) return;

    const { nx: inX, nz: inZ } = getInlandDir(sx, sz);

    // Step gently inland (0.9m .. 3.4m) onto crisp dry turf right at the top rim of the hazard bank
    let validSpot: TerrainSample | null = null;
    let finalX = sx;
    let finalZ = sz;

    for (const dIn of [1.0, 1.6, 2.2, 2.9, 3.6]) {
      const cx = sx + inX * dIn;
      const cz = sz + inZ * dIn;
      const s = sampleTerrain(cx, cz, 32);
      if (!s.hit) continue;
      if (s.y < waterLevelY + 0.32) continue;
      if (s.surface !== 'rough' && s.surface !== 'banks') continue;
      if (s.normal.y < 0.62) continue;
      // Verify not right on top of the bridge, bunker, green, or tee box
      let nearForbidden = false;
      for (const [ox, oz] of [
        [1.1, 0],
        [-1.1, 0],
        [0, 1.1],
        [0, -1.1],
      ] as const) {
        const nb = sampleTerrain(cx + ox, cz + oz, s.y + 4);
        if (
          nb.hit &&
          (nb.surface === 'bridge' ||
            nb.surface === 'green' ||
            nb.surface === 'fringe' ||
            nb.surface === 'bunker' ||
            nb.surface === 'tee')
        ) {
          nearForbidden = true;
          break;
        }
      }
      if (nearForbidden) continue;
      validSpot = s;
      finalX = cx;
      finalZ = cz;
      break;
    }
    if (!validSpot) return;

    // Keep clear of Drop Zone, tee box, pin, trees, and coastal rocks
    if (Math.hypot(finalX - dropZonePos.x, finalZ - dropZonePos.z) < 4.2) return;
    if (Math.hypot(finalX - teePos.x, finalZ - teePos.z) < 11.0) return;
    if (Math.hypot(finalX - pinPos.x, finalZ - pinPos.z) < 6.5) return;

    for (let i = 0; i < existingTrees.length; i++) {
      const t = existingTrees[i];
      if ((finalX - t.x) * (finalX - t.x) + (finalZ - t.z) * (finalZ - t.z) < 1.8 * 1.8) return;
    }
    for (let i = 0; i < coastalRocks.length; i++) {
      const r = coastalRocks[i];
      const rr = r.radius + 1.0;
      if ((finalX - r.x) * (finalX - r.x) + (finalZ - r.z) * (finalZ - r.z) < rr * rr) return;
    }

    // Enforce clean even ~15m separation across all loops
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      if ((finalX - p.x) * (finalX - p.x) + (finalZ - p.z) * (finalZ - p.z) < minSepSq) return;
    }

    const r1 = hash2D(Math.round(finalX * 3), Math.round(finalZ * 3));
    const r2 = hash2D(Math.round(finalX * 7 + 11), Math.round(finalZ * 5 - 3));
    placed.push({
      x: finalX,
      y: validSpot.y,
      z: finalZ,
      yaw: r1 * Math.PI * 2,
      tiltX: (r1 - 0.5) * 0.085,
      tiltZ: (r2 - 0.5) * 0.085,
    });
  };

  for (const pts of polylines) {
    // Walk exact cumulative arc length in metres and sample every `spacingM` (15m)
    let accum = spacingM * 0.5;
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1];
      const b = pts[k];
      const segLen = Math.hypot(b.x - a.x, b.z - a.z);
      if (segLen < 1e-4) continue;
      let cursor = 0;
      while (accum + (segLen - cursor) >= spacingM) {
        const need = spacingM - accum;
        cursor += need;
        const t = cursor / segLen;
        tryPlaceAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
        accum = 0;
      }
      accum += segLen - cursor;
    }
  }

  return placed;
}

/**
 * Builds the terrain-conforming animated dotted Drop Zone on the green hill next to the bunker's right side.
 * Every vertex is draped directly onto the hill's exact terrain surface so it NEVER clips or penetrates turf!
 */
function buildAnimatedDottedDropZone(
  scene: Scene,
  centerPos: Vector3,
  aimYaw: number,
  sampleTerrain: (x: number, z: number, startY?: number) => TerrainSample,
): { mesh: Mesh; shaderMat: ShaderMaterial; root: TransformNode } {
  const root = new TransformNode('wallaceDropZoneRoot', scene);
  root.position.copyFrom(centerPos);

  if (!Effect.ShadersStore['wallaceDropZoneVertexShader']) {
    Effect.ShadersStore['wallaceDropZoneVertexShader'] = `
      precision highp float;
      attribute vec3 position;
      attribute vec2 uv;
      uniform mat4 worldViewProjection;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = worldViewProjection * vec4(position, 1.0);
      }
    `;
    Effect.ShadersStore['wallaceDropZoneFragmentShader'] = `
      precision highp float;
      uniform float uTime;
      uniform float uHighlight;
      varying vec2 vUv;

      // Signed distance to a sleek stadium / rounded-rectangle drop zone centered at (0,0)
      float sdRoundedBox(vec2 p, vec2 b, float r) {
        vec2 q = abs(p) - b + vec2(r);
        return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
      }

      void main() {
        // Map UV [0..1] to aspect-corrected [-1..1] drop zone space (wider 5.4m x 3.8m pad)
        vec2 p = (vUv - 0.5) * vec2(2.0, 2.0 * (3.8 / 5.4));
        vec2 halfBox = vec2(0.84, 0.56);
        float cornerR = 0.24;
        float d = sdRoundedBox(p, halfBox, cornerR);

        // Soft glowing drop-zone perimeter & crisp animated marching dots!
        float borderBand = 1.0 - smoothstep(0.018, 0.046, abs(d));
        float outerGlow = 1.0 - smoothstep(0.0, 0.10, abs(d));

        // Continuous perimeter angle for evenly spaced animated marching dots around the rounded box
        float ang = atan(p.y / 0.68, p.x);
        float dotPhase = ang * 4.46 - uTime * 1.55; // ~28 crisp animated dots marching smoothly clockwise!
        float dotWave = sin(dotPhase);
        float dotMask = smoothstep(-0.08, 0.26, dotWave);

        // Crisp secondary inner faint guide ring
        float innerRing = (1.0 - smoothstep(0.008, 0.022, abs(d + 0.095))) * 0.28;

        // Soft breathable translucent fill inside the dotted zone so lush 1K grass shines right through
        float insideMask = 1.0 - smoothstep(-0.015, 0.015, d);
        float breath = 0.86 + 0.14 * sin(uTime * 2.6);
        float centerPulse = (1.0 - smoothstep(0.0, 0.18, length(p))) * (0.28 + 0.35 * uHighlight);
        float centerRing = (1.0 - smoothstep(0.008, 0.024, abs(length(p) - 0.14))) * (0.42 + 0.35 * uHighlight);

        // Golf-white + warm sunlit gold accents (flashes bright golden-white when ball drops here!)
        vec3 dotColor = mix(vec3(1.0, 0.99, 0.90), vec3(1.0, 0.90, 0.38), 0.26 + 0.55 * uHighlight);
        vec3 fillColor = mix(vec3(0.86, 1.0, 0.72), vec3(1.0, 0.93, 0.45), 0.32 + 0.55 * uHighlight);

        float dotsAlpha = borderBand * dotMask * (0.94 + 0.06 * uHighlight);
        float glowAlpha = outerGlow * (0.24 + 0.22 * uHighlight) * (0.55 + 0.45 * dotMask);
        float fillAlpha = insideMask * (0.11 + 0.18 * uHighlight) * breath;
        float totalAlpha = clamp(dotsAlpha + glowAlpha + fillAlpha + innerRing + centerRing + centerPulse, 0.0, 0.96);

        if (totalAlpha < 0.01) discard;
        vec3 col = mix(fillColor, dotColor, clamp(dotsAlpha + glowAlpha * 0.75 + centerRing, 0.0, 1.0));
        gl_FragColor = vec4(col, totalAlpha);
      }
    `;
  }

  const shaderMat = new ShaderMaterial(
    'wallaceDropZoneShaderMat',
    scene,
    { vertex: 'wallaceDropZone', fragment: 'wallaceDropZone' },
    {
      attributes: ['position', 'uv'],
      uniforms: ['worldViewProjection', 'uTime', 'uHighlight'],
      needAlphaBlending: true,
    },
  );
  shaderMat.backFaceCulling = false;
  shaderMat.disableDepthWrite = true;
  shaderMat.zOffset = -3.0;
  shaderMat.setFloat('uTime', 0);
  shaderMat.setFloat('uHighlight', 0);

  // Subdivided 10x10 terrain-draped pad (5.4m wide x 3.8m deep) facing the Island Putting Green!
  const mesh = MeshBuilder.CreateGround(
    'wallaceAnimatedDropZoneMesh',
    { width: 5.4, height: 3.8, subdivisions: 10, updatable: true },
    scene,
  );
  mesh.parent = root;
  mesh.material = shaderMat;
  mesh.isPickable = false;
  mesh.receiveShadows = false;

  const pos = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (pos) {
    const cosY = Math.cos(aimYaw);
    const sinY = Math.sin(aimYaw);
    const vCount = pos.length / 3;
    const draped = new Float32Array(pos.length);

    for (let i = 0; i < vCount; i++) {
      const bx = pos[i * 3];
      const bz = pos[i * 3 + 2];
      // Rotate local quad cleanly to face the pin
      const rx = bx * cosY + bz * sinY;
      const rz = -bx * sinY + bz * cosY;
      const wx = centerPos.x + rx;
      const wz = centerPos.z + rz;

      const s = sampleTerrain(wx, wz, centerPos.y + 5.0);
      // Sample 4 tiny nearby offsets for convex-ridge clearance so triangles NEVER clip rounded hilltops!
      let maxH = s.hit ? s.y : centerPos.y;
      for (const [ox, oz] of [
        [0.24, 0],
        [-0.24, 0],
        [0, 0.24],
        [0, -0.24],
      ] as const) {
        const sn = sampleTerrain(wx + ox, wz + oz, maxH + 3.0);
        if (sn.hit && sn.y > maxH) maxH = Math.min(maxH + 0.08, (maxH + sn.y) * 0.5);
      }

      draped[i * 3] = rx;
      draped[i * 3 + 1] = maxH - centerPos.y + 0.032;
      draped[i * 3 + 2] = rz;
    }
    mesh.updateVerticesData(VertexBuffer.PositionKind, draped, false, false);
    mesh.refreshBoundingInfo({});
  }

  return { mesh, shaderMat, root };
}

/**
 * Builds both:
 *  1) Stylized Low-Poly Red Wooden Hazard Stakes evenly spaced every 15m around the water hazards
 *  2) Terrain-Conforming Animated Dotted Drop Zone on the green hill right next to the bunker's right side
 */
export function createHazardStakesAndDropZone(
  scene: Scene,
  allMeshes: AbstractMesh[],
  bunkerMeshes: AbstractMesh[],
  teePos: Vector3,
  pinPos: Vector3,
  waterLevelY: number,
  sampleTerrain: (x: number, z: number, startY?: number) => TerrainSample,
  sampleLandHeightY: (x: number, z: number) => number | null,
  coastalRocks: Array<{ x: number; z: number; radius: number }>,
  shadowGen: ShadowGenerator | null,
): HazardStakesAndDropZoneRig {
  // Collect existing tree trunk centers so stakes & drop zone never intersect trees
  const existingTrees: Array<{ x: number; z: number }> = [];
  for (const m of allMeshes) {
    if (m.isDisposed() || !m.isEnabled() || m.getTotalVertices() <= 0) continue;
    const n = m.name.toLowerCase();
    const mat = (m.material?.name ?? '').toLowerCase();
    if (n.includes('tree') || n.includes('pine') || mat.includes('bark') || mat.includes('trunk')) {
      m.computeWorldMatrix(true);
      const c = m.getBoundingInfo().boundingBox.centerWorld;
      existingTrees.push({ x: c.x, z: c.z });
    }
  }

  // 1. Pre-sample ONE fast 2.0m terrain height & surface grid across the playable corridor (~1,800 raycasts total
  //    instead of 50,000-100,000+ redundant candidate raycasts!) and reuse it for BOTH Drop Zone search & Hazard Stakes!
  const fwd = new Vector3(pinPos.x - teePos.x, 0, pinPos.z - teePos.z);
  const holeLen = Math.max(20, fwd.length());
  fwd.scaleInPlace(1 / holeLen);
  const right = Vector3.Cross(Vector3.Up(), fwd).normalize();

  const gMinX = Math.min(teePos.x, pinPos.x) - 46;
  const gMaxX = Math.max(teePos.x, pinPos.x) + 46;
  const gMinZ = Math.min(teePos.z, pinPos.z) - 46;
  const gMaxZ = Math.max(teePos.z, pinPos.z) + 46;
  const gStep = 2.0;
  const gNx = Math.max(8, Math.ceil((gMaxX - gMinX) / gStep));
  const gNz = Math.max(8, Math.ceil((gMaxZ - gMinZ) / gStep));
  const gStride = gNx + 1;
  const gridLandY = new Float32Array(gStride * (gNz + 1));
  const gridSurf = new Uint8Array(gStride * (gNz + 1)); // 0=none/water, 1=rough/fairway, 2=other dry
  const gridNormY = new Float32Array(gStride * (gNz + 1));
  gridLandY.fill(Number.NaN);

  for (let iz = 0; iz <= gNz; iz++) {
    const wz = gMinZ + iz * gStep;
    for (let ix = 0; ix <= gNx; ix++) {
      const wx = gMinX + ix * gStep;
      const dx = wx - teePos.x;
      const dz = wz - teePos.z;
      const al = dx * fwd.x + dz * fwd.z;
      const sd = dx * right.x + dz * right.z;
      if (al < -12 || al > holeLen + 26 || Math.abs(sd) > 44) continue;
      const idx = iz * gStride + ix;
      const s = sampleTerrain(wx, wz, 34);
      if (s.hit && s.surface !== 'water' && s.y > waterLevelY + 0.08) {
        gridLandY[idx] = s.y;
        gridNormY[idx] = s.normal.y;
        gridSurf[idx] = s.surface === 'rough' || s.surface === 'fairway' ? 1 : 2;
      } else {
        const ly = sampleLandHeightY(wx, wz);
        if (ly !== null && ly > waterLevelY + 0.08) {
          gridLandY[idx] = ly;
          gridNormY[idx] = 0.85;
          gridSurf[idx] = 2;
        }
      }
    }
  }

  const fastLandY = (wx: number, wz: number): number | null => {
    const ix = Math.round((wx - gMinX) / gStep);
    const iz = Math.round((wz - gMinZ) / gStep);
    if (ix < 0 || ix > gNx || iz < 0 || iz > gNz) return sampleLandHeightY(wx, wz);
    const v = gridLandY[iz * gStride + ix];
    return Number.isFinite(v) ? v : null;
  };

  const fastTurfCell = (wx: number, wz: number): { dryPlayable: boolean; y: number; normY: number } => {
    const ix = Math.round((wx - gMinX) / gStep);
    const iz = Math.round((wz - gMinZ) / gStep);
    if (ix < 0 || ix > gNx || iz < 0 || iz > gNz) return { dryPlayable: false, y: -999, normY: 0 };
    const idx = iz * gStride + ix;
    const y = gridLandY[idx];
    if (!Number.isFinite(y) || gridSurf[idx] !== 1) return { dryPlayable: false, y: -999, normY: 0 };
    return { dryPlayable: true, y, normY: gridNormY[idx] };
  };

  // 2. Place Animated Dotted Drop Zone on the green hill right next to the bunker's right side
  const dz = findBunkerRightHillDropZone(
    teePos,
    pinPos,
    bunkerMeshes,
    waterLevelY,
    sampleTerrain,
    sampleLandHeightY,
    fastTurfCell,
    fastLandY,
    existingTrees,
  );
  const dropZone = buildAnimatedDottedDropZone(scene, dz.pos, dz.aimYaw, sampleTerrain);

  // 3. Place Stylized Low-Poly Red Wooden Hazard Stakes evenly every 15.0m around all water hazards
  const placements = computeEvenHazardStakePlacements(
    teePos,
    pinPos,
    dz.pos,
    waterLevelY,
    15.0,
    sampleTerrain,
    fastLandY,
    existingTrees,
    coastalRocks,
  );

  const { mesh: stakeMesh, material: stakeMat } = buildStylizedRedStakeTemplate(scene);
  if (placements.length > 0) {
    const matrices = new Float32Array(placements.length * 16);
    const tmpScale = Vector3.One();
    const tmpPos = Vector3.Zero();
    const tmpMat = new Matrix();

    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      const q = Quaternion.RotationYawPitchRoll(p.yaw, p.tiltX, p.tiltZ);
      tmpPos.set(p.x, p.y, p.z);
      Matrix.ComposeToRef(tmpScale, q, tmpPos, tmpMat);
      tmpMat.copyToArray(matrices, i * 16);
    }
    stakeMesh.thinInstanceSetBuffer('matrix', matrices, 16, true);
    stakeMesh.thinInstanceRefreshBoundingInfo(true);
    stakeMesh.alwaysSelectAsActiveMesh = false;
    stakeMesh.isVisible = true;
    if (shadowGen) {
      shadowGen.addShadowCaster(stakeMesh, false);
    }
  } else {
    stakeMesh.isVisible = false;
  }

  let highlightBoost = 0;
  let lastTime = 0;

  return {
    dropZonePos: dz.pos.clone(),
    dropZoneAimYaw: dz.aimYaw,
    dropZoneRadiusM: 2.3,
    stakeCount: placements.length,
    stakePositions: placements.map((p) => ({ x: p.x, y: p.y, z: p.z })),
    triggerDropHighlight: () => {
      highlightBoost = 1.0;
      dropZone.shaderMat.setFloat('uHighlight', 1.0);
    },
    update: (timeSec: number) => {
      const dt = Math.max(0, Math.min(0.1, timeSec - lastTime));
      lastTime = timeSec;
      dropZone.shaderMat.setFloat('uTime', timeSec);
      if (highlightBoost > 0.001) {
        highlightBoost = Math.max(0, highlightBoost - dt * 0.42);
        dropZone.shaderMat.setFloat('uHighlight', highlightBoost);
      }
    },
    dispose: () => {
      stakeMesh.dispose();
      stakeMat.dispose();
      dropZone.mesh.dispose();
      dropZone.shaderMat.dispose();
      dropZone.root.dispose();
    },
  };
}
