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
 */
function findBunkerRightHillDropZone(
  teePos: Vector3,
  pinPos: Vector3,
  bunkerMeshes: AbstractMesh[],
  waterLevelY: number,
  sampleTerrain: (x: number, z: number, startY?: number) => TerrainSample,
  existingTrees: Array<{ x: number; z: number }>,
): { pos: Vector3; aimYaw: number } {
  const fwd = new Vector3(pinPos.x - teePos.x, 0, pinPos.z - teePos.z);
  const holeLen = Math.max(20, fwd.length());
  fwd.scaleInPlace(1 / holeLen);
  // Left-handed Babylon: Up x Forward = Right (positive side = right side of hole looking from tee!)
  const right = Vector3.Cross(Vector3.Up(), fwd).normalize();

  // Compute exact bunker center & right-most edge in (along, side) hole coordinates
  let bAlongSum = 0;
  let bSideMax = -Infinity;
  let bSideMin = Infinity;
  let bAlongMin = Infinity;
  let bAlongMax = -Infinity;
  let bCount = 0;

  for (const bm of bunkerMeshes) {
    bm.computeWorldMatrix(true);
    const bb = bm.getBoundingInfo().boundingBox;
    const corners = bb.vectorsWorld;
    for (let i = 0; i < corners.length; i++) {
      const dx = corners[i].x - teePos.x;
      const dz = corners[i].z - teePos.z;
      const al = dx * fwd.x + dz * fwd.z;
      const sd = dx * right.x + dz * right.z;
      bAlongMin = Math.min(bAlongMin, al);
      bAlongMax = Math.max(bAlongMax, al);
      bSideMin = Math.min(bSideMin, sd);
      bSideMax = Math.max(bSideMax, sd);
    }
    const c = bb.centerWorld;
    bAlongSum += (c.x - teePos.x) * fwd.x + (c.z - teePos.z) * fwd.z;
    bCount++;
  }

  // Fallback reference if bunker metadata wasn't present
  const bunkerAlong = bCount > 0 ? bAlongSum / bCount : holeLen * 0.52;
  const bunkerRightEdge = bCount > 0 && Number.isFinite(bSideMax) ? bSideMax : -8.0;
  const bunkerLeftEdge = bCount > 0 && Number.isFinite(bSideMin) ? bSideMin : -24.0;
  const alongLo = bCount > 0 ? bAlongMin - 10 : holeLen * 0.4;
  const alongHi = bCount > 0 ? bAlongMax + 8 : holeLen * 0.65;

  let bestScore = -Infinity;
  let bestPos: Vector3 | null = null;

  // Scan the green hill immediately to the RIGHT of the bunker (plus slightly forward/back toward bridge/green)
  // First band: right next to bunker right lip (+2.5m .. +16m); wider fallback (+16m .. +28m across creek if needed)
  for (let sideOff = 2.5; sideOff <= 26.0; sideOff += 1.25) {
    const side = bunkerRightEdge + sideOff;
    for (let along = alongLo; along <= alongHi; along += 1.5) {
      const wx = teePos.x + fwd.x * along + right.x * side;
      const wz = teePos.z + fwd.z * along + right.z * side;

      const cSample = sampleTerrain(wx, wz, 34);
      if (!cSample.hit || cSample.surface !== 'rough') continue;
      if (cSample.y < waterLevelY + 1.1) continue;
      if (cSample.normal.y < 0.78) continue;

      // Verify a clean all-rough footprint around the Drop Zone (radius 2.5m) so it never touches sand, water, or steep banks
      let validFootprint = true;
      let minNormY = cSample.normal.y;
      let maxDeltaY = 0;
      const checkR = 2.4;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const px = wx + Math.cos(ang) * checkR;
        const pz = wz + Math.sin(ang) * checkR;
        const s = sampleTerrain(px, pz, cSample.y + 6);
        if (!s.hit || s.surface !== 'rough' || s.y < waterLevelY + 0.75 || s.normal.y < 0.72) {
          validFootprint = false;
          break;
        }
        if (s.normal.y < minNormY) minNormY = s.normal.y;
        const dy = Math.abs(s.y - cSample.y);
        if (dy > maxDeltaY) maxDeltaY = dy;
      }
      if (!validFootprint) continue;

      // Keep cleanly away from any existing GLB trees
      let treeBlocked = false;
      for (let i = 0; i < existingTrees.length; i++) {
        const t = existingTrees[i];
        const dSq = (wx - t.x) * (wx - t.x) + (wz - t.z) * (wz - t.z);
        if (dSq < 3.6 * 3.6) {
          treeBlocked = true;
          break;
        }
      }
      if (treeBlocked) continue;

      // Prefer:
      // 1. Right next to the bunker's right side (ideal offset ~4.5m..8.5m right of the bunker lip)
      // 2. Elevated green hill crest (higher Y!)
      // 3. Smooth, gentle playable slope (high minNormY, low maxDeltaY)
      // 4. Aligned nicely beside the bunker (close to bunkerAlong)
      const idealSideDist = Math.abs(sideOff - 6.2);
      const alongDist = Math.abs(along - bunkerAlong);
      const hillBonus = (cSample.y - waterLevelY) * 1.15;
      const flatBonus = minNormY * 8.0 - maxDeltaY * 3.5;
      // Strongly prefer staying on the green hill right beside the bunker (sideOff <= 14m) over jumping far across the creek
      const nearBunkerBonus = sideOff <= 13.5 ? 12.0 - idealSideDist * 1.15 : -sideOff * 0.45;
      const score = nearBunkerBonus + hillBonus + flatBonus - alongDist * 0.35;

      if (score > bestScore) {
        bestScore = score;
        bestPos = new Vector3(wx, cSample.y, wz);
      }
    }
  }

  // Fallback just in case: safe rough spot right-side of bunker
  if (!bestPos) {
    const fx = teePos.x + fwd.x * bunkerAlong + right.x * (bunkerRightEdge + 6.5);
    const fz = teePos.z + fwd.z * bunkerAlong + right.z * (bunkerRightEdge + 6.5);
    const fs = sampleTerrain(fx, fz, 34);
    bestPos = new Vector3(fx, fs.hit ? fs.y : Math.max(waterLevelY + 2.0, pinPos.y), fz);
  }
  void bunkerLeftEdge;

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

  // 1. Place Animated Dotted Drop Zone on the green hill right next to the bunker's right side
  const dz = findBunkerRightHillDropZone(
    teePos,
    pinPos,
    bunkerMeshes,
    waterLevelY,
    sampleTerrain,
    existingTrees,
  );
  const dropZone = buildAnimatedDottedDropZone(scene, dz.pos, dz.aimYaw, sampleTerrain);

  // 2. Place Stylized Low-Poly Red Wooden Hazard Stakes evenly every 15.0m around all water hazards
  const placements = computeEvenHazardStakePlacements(
    teePos,
    pinPos,
    dz.pos,
    waterLevelY,
    15.0,
    sampleTerrain,
    sampleLandHeightY,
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
