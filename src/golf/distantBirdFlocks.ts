import {
  Color3,
  Matrix,
  Mesh,
  PBRMaterial,
  Quaternion,
  Scene,
  Vector3,
  VertexData,
} from '@babylonjs/core';

export interface DistantBirdFlocksRig {
  update: (dt: number, cameraPos: Vector3) => void;
  dispose: () => void;
}

interface RingStation {
  points: Array<[number, number, number]>;
  colors: Array<[number, number, number, number]>;
}

/**
 * Builds a closed, smooth-shaded 3D lofted mesh with shared vertices, verified outward winding,
 * smooth vertex normals (VertexData.ComputeNormals), and per-vertex colors for standard Babylon PBRMaterial.
 */
function buildSmoothLoftedMesh(
  name: string,
  scene: Scene,
  rings: RingStation[],
  startCap: { pos: [number, number, number]; color: [number, number, number, number] },
  endCap: { pos: [number, number, number]; color: [number, number, number, number] },
): Mesh {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const ringLen = rings[0].points.length;

  // Start cap vertex (index 0)
  positions.push(startCap.pos[0], startCap.pos[1], startCap.pos[2]);
  colors.push(startCap.color[0], startCap.color[1], startCap.color[2], startCap.color[3]);

  // All ring vertices (shared across adjacent quads -> smooth Gouraud/PBR normals!)
  for (const r of rings) {
    for (let j = 0; j < ringLen; j++) {
      const p = r.points[j];
      const c = r.colors[j];
      positions.push(p[0], p[1], p[2]);
      colors.push(c[0], c[1], c[2], c[3]);
    }
  }

  // End cap vertex
  const endCapIdx = positions.length / 3;
  positions.push(endCap.pos[0], endCap.pos[1], endCap.pos[2]);
  colors.push(endCap.color[0], endCap.color[1], endCap.color[2], endCap.color[3]);

  // Compute approximate mesh centroid to auto-verify outward winding
  let cx = 0;
  let cy = 0;
  let cz = 0;
  const vertCount = positions.length / 3;
  for (let i = 0; i < vertCount; i++) {
    cx += positions[i * 3];
    cy += positions[i * 3 + 1];
    cz += positions[i * 3 + 2];
  }
  cx /= vertCount;
  cy /= vertCount;
  cz /= vertCount;

  const pushTri = (i0: number, i1: number, i2: number) => {
    indices.push(i0, i1, i2);
  };

  // Start cap fan
  for (let j = 0; j < ringLen; j++) {
    const jNext = (j + 1) % ringLen;
    pushTri(0, 1 + jNext, 1 + j);
  }

  // Side strips between consecutive rings
  for (let r = 0; r < rings.length - 1; r++) {
    const baseA = 1 + r * ringLen;
    const baseB = 1 + (r + 1) * ringLen;
    for (let j = 0; j < ringLen; j++) {
      const jNext = (j + 1) % ringLen;
      pushTri(baseA + j, baseA + jNext, baseB + jNext);
      pushTri(baseA + j, baseB + jNext, baseB + j);
    }
  }

  // End cap fan
  const lastBase = 1 + (rings.length - 1) * ringLen;
  for (let j = 0; j < ringLen; j++) {
    const jNext = (j + 1) % ringLen;
    pushTri(endCapIdx, lastBase + j, lastBase + jNext);
  }

  // Verify overall signed volume in Babylon's left-handed frame:
  // In left-handed coordinates, ComputeNormals uses (p1-p0) x (p2-p0) or (p2-p0) x (p1-p0);
  // let's compute normals first and check average dot(normal, pos - centroid)!
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  let outwardScore = 0;
  for (let i = 0; i < vertCount; i++) {
    const dx = positions[i * 3] - cx;
    const dy = positions[i * 3 + 1] - cy;
    const dz = positions[i * 3 + 2] - cz;
    outwardScore += dx * normals[i * 3] + dy * normals[i * 3 + 1] + dz * normals[i * 3 + 2];
  }

  // If normals point inward, flip every triangle winding and recompute outward normals
  if (outwardScore < 0) {
    for (let t = 0; t < indices.length; t += 3) {
      const tmp = indices[t + 1];
      indices[t + 1] = indices[t + 2];
      indices[t + 2] = tmp;
    }
    VertexData.ComputeNormals(positions, indices, normals);
  }

  const mesh = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.colors = colors;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  return mesh;
}

interface BirdPalette {
  headWhite: [number, number, number];
  mantle: [number, number, number];
  belly: [number, number, number];
  beak: [number, number, number];
  wingTop: [number, number, number];
  wingBottom: [number, number, number];
  wingTip: [number, number, number];
}

function lerpRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number,
): [number, number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
    1.0,
  ];
}

/**
 * Smooth sculpted 3D seabird fuselage (beak -> head -> neck -> streamlined chest -> tapered tail fan).
 */
function createBirdBodyMesh(name: string, scene: Scene, pal: BirdPalette): Mesh {
  const segs = 8;
  // Stations along +Z (beak) to -Z (tail)
  const specs: Array<{
    z: number;
    yOff: number;
    rx: number;
    ryTop: number;
    ryBot: number;
    topCol: [number, number, number];
    botCol: [number, number, number];
  }> = [
    { z: 0.44, yOff: 0.02, rx: 0.028, ryTop: 0.024, ryBot: 0.02, topCol: pal.beak, botCol: pal.beak },
    { z: 0.34, yOff: 0.04, rx: 0.068, ryTop: 0.068, ryBot: 0.052, topCol: pal.headWhite, botCol: pal.belly },
    { z: 0.22, yOff: 0.02, rx: 0.074, ryTop: 0.064, ryBot: 0.062, topCol: pal.headWhite, botCol: pal.belly },
    { z: 0.05, yOff: 0.01, rx: 0.135, ryTop: 0.105, ryBot: 0.105, topCol: pal.mantle, botCol: pal.belly },
    { z: -0.14, yOff: 0.01, rx: 0.115, ryTop: 0.088, ryBot: 0.084, topCol: pal.mantle, botCol: pal.belly },
    { z: -0.32, yOff: 0.02, rx: 0.064, ryTop: 0.042, ryBot: 0.036, topCol: pal.headWhite, botCol: pal.belly },
    { z: -0.50, yOff: 0.025, rx: 0.155, ryTop: 0.024, ryBot: 0.02, topCol: pal.headWhite, botCol: pal.belly },
  ];

  const rings: RingStation[] = specs.map((s) => {
    const points: Array<[number, number, number]> = [];
    const colors: Array<[number, number, number, number]> = [];
    for (let j = 0; j < segs; j++) {
      const a = (j / segs) * Math.PI * 2;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);
      const ry = sinA >= 0 ? s.ryTop : s.ryBot;
      points.push([cosA * s.rx, s.yOff + sinA * ry, s.z]);
      const dorsalMix = Math.max(0, Math.min(1, sinA * 0.5 + 0.5));
      colors.push(lerpRgb(s.botCol, s.topCol, dorsalMix));
    }
    return { points, colors };
  });

  return buildSmoothLoftedMesh(
    name,
    scene,
    rings,
    { pos: [0, 0.015, 0.54], color: [pal.beak[0], pal.beak[1], pal.beak[2], 1] },
    { pos: [0, 0.025, -0.55], color: [pal.headWhite[0], pal.headWhite[1], pal.headWhite[2], 1] },
  );
}

/**
 * Smooth 3D cambered airfoil wing segment (either shoulder->elbow inner wing or elbow->tip outer wing).
 * Built with its pivot at local (0, 0, 0) so articulated shoulder + wrist hierarchy connects seamlessly!
 */
function createWingSegmentMesh(
  name: string,
  scene: Scene,
  pal: BirdPalette,
  side: 1 | -1,
  isOuter: boolean,
): Mesh {
  // 6 smooth airfoil cross-section profile points (u = normalized chord [-1 tail .. +1 nose], v = height [-1 .. +1])
  const profile: Array<{ u: number; v: number; topMix: number }> = [
    { u: 1.0, v: 0.05, topMix: 0.72 },   // rounded leading edge
    { u: 0.35, v: 1.0, topMix: 1.0 },    // upper camber crest
    { u: -0.45, v: 0.58, topMix: 0.92 }, // upper aft slope
    { u: -1.0, v: -0.05, topMix: 0.55 }, // trailing edge
    { u: -0.40, v: -0.42, topMix: 0.12 },// lower aft
    { u: 0.38, v: -0.58, topMix: 0.0 },  // lower belly camber
  ];

  // Stations from pivot x=0 outward along side * +X
  const stations = isOuter
    ? [
        { x: -0.01, zMid: -0.02, halfChord: 0.185, halfThick: 0.042, yCam: 0.005, tipBlend: 0.08 },
        { x: 0.16, zMid: -0.06, halfChord: 0.165, halfThick: 0.036, yCam: 0.004, tipBlend: 0.25 },
        { x: 0.34, zMid: -0.12, halfChord: 0.132, halfThick: 0.028, yCam: 0.002, tipBlend: 0.72 },
        { x: 0.49, zMid: -0.19, halfChord: 0.082, halfThick: 0.02, yCam: 0.0, tipBlend: 1.0 },
      ]
    : [
        { x: -0.02, zMid: 0.01, halfChord: 0.215, halfThick: 0.054, yCam: 0.01, tipBlend: 0.0 },
        { x: 0.14, zMid: 0.015, halfChord: 0.205, halfThick: 0.048, yCam: 0.012, tipBlend: 0.0 },
        { x: 0.30, zMid: 0.005, halfChord: 0.195, halfThick: 0.044, yCam: 0.009, tipBlend: 0.0 },
        { x: 0.46, zMid: -0.015, halfChord: 0.185, halfThick: 0.042, yCam: 0.005, tipBlend: 0.05 },
      ];

  const rings: RingStation[] = stations.map((st) => {
    const points: Array<[number, number, number]> = [];
    const colors: Array<[number, number, number, number]> = [];
    for (const p of profile) {
      points.push([
        side * st.x,
        st.yCam + p.v * st.halfThick,
        st.zMid + p.u * st.halfChord,
      ]);
      const baseRgb: [number, number, number] = [
        pal.wingBottom[0] + (pal.wingTop[0] - pal.wingBottom[0]) * p.topMix,
        pal.wingBottom[1] + (pal.wingTop[1] - pal.wingBottom[1]) * p.topMix,
        pal.wingBottom[2] + (pal.wingTop[2] - pal.wingBottom[2]) * p.topMix,
      ];
      colors.push(lerpRgb(baseRgb, pal.wingTip, st.tipBlend));
    }
    return { points, colors };
  });

  const startCapPos: [number, number, number] = isOuter
    ? [side * -0.025, 0.004, -0.02]
    : [side * -0.04, 0.008, 0.01];
  const endCapPos: [number, number, number] = isOuter
    ? [side * 0.59, 0.0, -0.25]
    : [side * 0.48, 0.004, -0.018];

  const startCol = lerpRgb(pal.wingTop, pal.wingTip, isOuter ? 0.06 : 0.0);
  const endCol = lerpRgb(pal.wingTop, pal.wingTip, isOuter ? 1.0 : 0.08);

  return buildSmoothLoftedMesh(
    name,
    scene,
    rings,
    { pos: startCapPos, color: startCol },
    { pos: endCapPos, color: endCol },
  );
}

interface BirdAgent {
  backOffset: number;
  sideOffset: number;
  altOffset: number;
  weavePhase: number;
  flapPhase: number;
  glideOffset: number;
  scale: number;
}

interface FlockSpec {
  name: string;
  centerX: number;
  centerZ: number;
  acrossRadius: number;
  alongRadius: number;
  baseAltY: number;
  angularSpeed: number;
  angle: number;
  dirSign: 1 | -1;
  altWaveAmp: number;
  /** Wingbeat angular speed in rad/s (deliberate, realistic coastal rhythm — never frantic!) */
  flapSpeed: number;
  /** Soaring-vs-flapping cycle speed in rad/s */
  glideCycleSpeed: number;
  /** Fraction of cycle spent smoothly gliding vs flapping (-1..1 threshold) */
  glideBias: number;
  palette: BirdPalette;
  roughness: number;
  specular: number;
  birds: BirdAgent[];
}

interface ArticulatedFlockRuntime {
  spec: FlockSpec;
  mat: PBRMaterial;
  bodyMesh: Mesh;
  rInnerMesh: Mesh;
  rOuterMesh: Mesh;
  lInnerMesh: Mesh;
  lOuterMesh: Mesh;
  bodyMats: Float32Array;
  rInnerMats: Float32Array;
  rOuterMats: Float32Array;
  lInnerMats: Float32Array;
  lOuterMats: Float32Array;
  buffersBound: boolean;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Spawns two well-separated flocks of small, smoothly PBR-shaded, 2-joint articulated sea birds
 * looping far out over the open sea (strictly >= 96m from camera, zero-GC update, zero flickering):
 *  1) White coastal gulls gliding gracefully over the left-center sea with slow articulated wingbeats & long glides
 *  2) Smaller sleek black sea birds looping far away over the opposite distant right sea
 */
export function createDistantBirdFlocks(
  scene: Scene,
  teePos: Vector3,
  pinPos: Vector3,
  waterLevelY: number,
  isMobile: boolean,
): DistantBirdFlocksRig {
  // Orthonormal horizontal course frame: fwd points Tee -> Green -> Open Sea; right sweeps Left <-> Right across the bay
  const toPin = new Vector3(pinPos.x - teePos.x, 0, pinPos.z - teePos.z);
  const fwd = toPin.lengthSquared() > 1 ? toPin.normalize() : new Vector3(0, 0, -1);
  const right = Vector3.Cross(Vector3.Up(), fwd).normalize();

  // Wide spatial separation far over the open sea:
  // - White gulls loop gracefully over the left-center sea
  // - Smaller black birds loop far away over the opposite right sea (100m–220m separation!)
  const whiteSeaCenter = pinPos.add(fwd.scale(104)).add(right.scale(-58));
  const blackSeaCenter = pinPos.add(fwd.scale(138)).add(right.scale(92));

  // White coastal gulls: much smaller, realistic seagull proportions, serene V-formation
  const whiteBirds: BirdAgent[] = [];
  const whiteCount = isMobile ? 6 : 9;
  for (let i = 0; i < whiteCount; i++) {
    const rank = Math.ceil(i / 2);
    const side = i === 0 ? 0 : i % 2 === 1 ? 1 : -1;
    whiteBirds.push({
      backOffset: rank * 3.4 + (i % 3) * 0.55,
      sideOffset: side * (rank * 3.1 + (i % 2) * 0.45),
      altOffset: (rank % 2 === 0 ? 0.55 : -0.45) + rank * 0.14,
      weavePhase: i * 1.43,
      flapPhase: i * 1.91,
      glideOffset: i * 0.87,
      scale: 1.18 + (i === 0 ? 0.14 : (i % 3) * 0.08), // Realistic compact seagull scale!
    });
  }

  // Smaller sleek black sea birds: genuinely much smaller & nimble, flying far from the white gulls
  const blackBirds: BirdAgent[] = [];
  const blackCount = isMobile ? 8 : 12;
  for (let i = 0; i < blackCount; i++) {
    const rank = Math.floor(i / 3);
    const lane = (i % 3) - 1;
    blackBirds.push({
      backOffset: rank * 2.2 + ((i * 7) % 5) * 0.35,
      sideOffset: lane * (2.2 + rank * 0.65) + Math.sin(i * 2.1) * 0.85,
      altOffset: ((i % 4) - 1.5) * 0.5,
      weavePhase: i * 1.77 + 2.1,
      flapPhase: i * 2.37 + 1.2,
      glideOffset: i * 0.71 + 2.5,
      scale: 0.74 + (i % 3) * 0.06, // Clearly much smaller than the white gulls!
    });
  }

  const specs: FlockSpec[] = [
    {
      name: 'wallaceWhiteGulls',
      centerX: whiteSeaCenter.x,
      centerZ: whiteSeaCenter.z,
      acrossRadius: 58,
      alongRadius: 34,
      baseAltY: waterLevelY + 13.5,
      angularSpeed: 0.125,
      angle: 0.82,
      dirSign: 1,
      altWaveAmp: 1.8,
      flapSpeed: 4.9,       // ~0.78 beats/sec: calm, deliberate, majestic seagull wingbeats!
      glideCycleSpeed: 0.42,
      glideBias: 0.18,      // Spends ~60% of flight gracefully soaring on curved wings!
      roughness: 0.74,
      specular: 0.22,
      palette: {
        headWhite: [0.97, 0.98, 1.0],
        mantle: [0.76, 0.81, 0.88],
        belly: [0.94, 0.96, 0.99],
        beak: [0.92, 0.68, 0.22],
        wingTop: [0.80, 0.85, 0.91],
        wingBottom: [0.95, 0.97, 1.0],
        wingTip: [0.16, 0.19, 0.25],
      },
      birds: whiteBirds,
    },
    {
      name: 'wallaceBlackSeaBirds',
      centerX: blackSeaCenter.x,
      centerZ: blackSeaCenter.z,
      acrossRadius: 54,
      alongRadius: 36,
      baseAltY: waterLevelY + 21.0,
      angularSpeed: 0.15,
      angle: 2.35,
      dirSign: -1,
      altWaveAmp: 2.0,
      flapSpeed: 6.4,       // ~1.02 beats/sec: smooth, lively articulated beats (never flashing!)
      glideCycleSpeed: 0.56,
      glideBias: -0.05,     // Smooth mix of ~48% soaring glides and fluid rhythmic wingbeats
      roughness: 0.66,
      specular: 0.28,
      palette: {
        headWhite: [0.09, 0.10, 0.14],
        mantle: [0.08, 0.10, 0.14],
        belly: [0.14, 0.16, 0.20],
        beak: [0.24, 0.26, 0.30],
        wingTop: [0.10, 0.12, 0.17],
        wingBottom: [0.06, 0.07, 0.10],
        wingTip: [0.03, 0.035, 0.05],
      },
      birds: blackBirds,
    },
  ];

  const setupMesh = (m: Mesh, mat: PBRMaterial) => {
    m.material = mat;
    m.isPickable = false;
    m.receiveShadows = false;
    m.alwaysSelectAsActiveMesh = true;
    m.doNotSyncBoundingInfo = true;
  };

  const runtimes: ArticulatedFlockRuntime[] = specs.map((spec) => {
    const mat = new PBRMaterial(`${spec.name}PBR`, scene);
    mat.albedoColor = Color3.White(); // Multiplied cleanly by smooth mesh vertex colors
    mat.metallic = 0.0;
    mat.roughness = spec.roughness;
    mat.specularIntensity = spec.specular;
    mat.environmentIntensity = 0.82;
    mat.backFaceCulling = true; // Closed smooth 3D geometry -> zero coplanar backface flicker!

    const bodyMesh = createBirdBodyMesh(`${spec.name}_Body`, scene, spec.palette);
    const rInnerMesh = createWingSegmentMesh(`${spec.name}_RInner`, scene, spec.palette, 1, false);
    const rOuterMesh = createWingSegmentMesh(`${spec.name}_ROuter`, scene, spec.palette, 1, true);
    const lInnerMesh = createWingSegmentMesh(`${spec.name}_LInner`, scene, spec.palette, -1, false);
    const lOuterMesh = createWingSegmentMesh(`${spec.name}_LOuter`, scene, spec.palette, -1, true);

    setupMesh(bodyMesh, mat);
    setupMesh(rInnerMesh, mat);
    setupMesh(rOuterMesh, mat);
    setupMesh(lInnerMesh, mat);
    setupMesh(lOuterMesh, mat);

    const n = spec.birds.length;
    return {
      spec,
      mat,
      bodyMesh,
      rInnerMesh,
      rOuterMesh,
      lInnerMesh,
      lOuterMesh,
      bodyMats: new Float32Array(n * 16),
      rInnerMats: new Float32Array(n * 16),
      rOuterMats: new Float32Array(n * 16),
      lInnerMats: new Float32Array(n * 16),
      lOuterMats: new Float32Array(n * 16),
      buffersBound: false,
    };
  });

  // Zero-GC scratch transforms
  const oneScale = new Vector3(1, 1, 1);
  const scratchScale = new Vector3();
  const scratchPos = new Vector3();
  const scratchRot = new Quaternion();
  const birdWorldMat = new Matrix();
  const jointLocalMat = new Matrix();
  const innerWorldMat = new Matrix();
  const outerWorldMat = new Matrix();
  const rShoulderPos = new Vector3(0.09, 0.025, 0.04);
  const lShoulderPos = new Vector3(-0.09, 0.025, 0.04);
  const rElbowPos = new Vector3(0.45, 0.0, 0.0);
  const lElbowPos = new Vector3(-0.45, 0.0, 0.0);

  let elapsed = 0;

  const update = (dtRaw: number, cameraPos: Vector3) => {
    if (!Number.isFinite(dtRaw) || dtRaw <= 0) return;
    const dt = Math.min(0.1, dtRaw);
    elapsed += dt;

    for (let f = 0; f < runtimes.length; f++) {
      const rt = runtimes[f];
      const fl = rt.spec;

      fl.angle = (fl.angle + fl.angularSpeed * fl.dirSign * dt) % (Math.PI * 2);
      const cosA = Math.cos(fl.angle);
      const sinA = Math.sin(fl.angle);

      // Smooth elliptical loop over each flock's dedicated region of open sea
      const localAcross = cosA * fl.acrossRadius;
      const localAlong = sinA * fl.alongRadius;
      let lx = fl.centerX + right.x * localAcross + fwd.x * localAlong;
      let lz = fl.centerZ + right.z * localAcross + fwd.z * localAlong;
      const ly = fl.baseAltY + Math.sin(fl.angle * 2.0 + f * 1.7) * fl.altWaveAmp;

      // Exact flight tangent in world XZ
      const dAcross = -sinA * fl.acrossRadius * fl.dirSign;
      const dAlong = cosA * fl.alongRadius * fl.dirSign;
      let fx = right.x * dAcross + fwd.x * dAlong;
      let fz = right.z * dAcross + fwd.z * dAlong;
      const fLen = Math.hypot(fx, fz) || 1;
      fx /= fLen;
      fz /= fLen;

      // Hard camera keep-out guard: keep all flocks comfortably far from the camera
      const dCamX = lx - cameraPos.x;
      const dCamZ = lz - cameraPos.z;
      const dCam = Math.hypot(dCamX, dCamZ);
      const minSafeDist = 96;
      if (dCam < minSafeDist) {
        const pushScale = dCam > 0.1 ? minSafeDist / dCam : 1;
        lx = cameraPos.x + (dCam > 0.1 ? dCamX * pushScale : fwd.x * minSafeDist);
        lz = cameraPos.z + (dCam > 0.1 ? dCamZ * pushScale : fwd.z * minSafeDist);
      }

      // Left-handed right vector: Up × Forward = (fz, 0, -fx)
      const rx = fz;
      const rz = -fx;
      const turnBank = fl.dirSign * 0.24;
      const yaw = Math.atan2(fx, fz);

      const birds = fl.birds;
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        const offset16 = i * 16;

        // Smooth independent soaring-vs-flapping blend (0 = serene glide, 1 = full articulated wingbeat)
        const glideWave = Math.sin(elapsed * fl.glideCycleSpeed + b.glideOffset);
        const flapBlend = smoothstep(fl.glideBias - 0.32, fl.glideBias + 0.36, glideWave);

        // Articulated 2-joint anatomical wing cycle (shoulder leads, elbow/wrist follows with 0.62 rad phase lag!)
        const theta = elapsed * fl.flapSpeed + b.flapPhase;
        const s0 = Math.sin(theta);
        const sLag = Math.sin(theta - 0.62);
        const c0 = Math.cos(theta);

        // Classic gull M-arch glide posture: inner wings gently raised (+14°), outer wings smoothly drooped (-18°)
        const glideInnerAngle = 0.24 + Math.sin(elapsed * 0.9 + b.weavePhase) * 0.04;
        const glideOuterAngle = -0.32 + Math.cos(elapsed * 0.8 + b.weavePhase) * 0.03;

        // Active wingbeat angles: smooth sweeping shoulder + fluid delayed wrist follow-through
        const activeInnerAngle = 0.04 + s0 * 0.44;
        const activeOuterAngle = -0.10 + sLag * 0.52;

        const shoulderAngle = glideInnerAngle + (activeInnerAngle - glideInnerAngle) * flapBlend;
        const wristAngle = glideOuterAngle + (activeOuterAngle - glideOuterAngle) * flapBlend;

        // Subtle aerodynamic pronation/supination twist on outer wing + gentle body lift on downstroke
        const innerPitch = -0.05 + c0 * 0.05 * flapBlend;
        const outerPitch = -0.04 + c0 * 0.13 * flapBlend;
        const bodyHeave = -s0 * 0.075 * b.scale * flapBlend;

        // Gentle organic air-current weave & turn banking
        const weaveSide = Math.sin(elapsed * 0.62 + b.weavePhase) * 0.72;
        const weaveY = Math.cos(elapsed * 0.76 + b.weavePhase) * 0.42;

        const bx = lx - fx * b.backOffset + rx * (b.sideOffset + weaveSide);
        const by = ly + b.altOffset + weaveY + bodyHeave;
        const bz = lz - fz * b.backOffset + rz * (b.sideOffset + weaveSide);

        const bodyPitch = Math.sin(elapsed * 0.68 + b.weavePhase) * 0.045 - c0 * 0.035 * flapBlend;
        const bodyRoll = turnBank + Math.sin(elapsed * 0.62 + b.weavePhase) * 0.09;

        // 1) Body world matrix
        scratchScale.set(b.scale, b.scale, b.scale);
        Quaternion.RotationYawPitchRollToRef(yaw, bodyPitch, bodyRoll, scratchRot);
        scratchPos.set(bx, by, bz);
        Matrix.ComposeToRef(scratchScale, scratchRot, scratchPos, birdWorldMat);
        birdWorldMat.copyToArray(rt.bodyMats, offset16);

        // 2) Right articulated wing (shoulder -> elbow)
        Quaternion.RotationYawPitchRollToRef(0, innerPitch, shoulderAngle, scratchRot);
        Matrix.ComposeToRef(oneScale, scratchRot, rShoulderPos, jointLocalMat);
        jointLocalMat.multiplyToRef(birdWorldMat, innerWorldMat);
        innerWorldMat.copyToArray(rt.rInnerMats, offset16);

        Quaternion.RotationYawPitchRollToRef(0, outerPitch, wristAngle, scratchRot);
        Matrix.ComposeToRef(oneScale, scratchRot, rElbowPos, jointLocalMat);
        jointLocalMat.multiplyToRef(innerWorldMat, outerWorldMat);
        outerWorldMat.copyToArray(rt.rOuterMats, offset16);

        // 3) Left articulated wing (mirror roll signs for left-handed +Z axis!)
        Quaternion.RotationYawPitchRollToRef(0, innerPitch, -shoulderAngle, scratchRot);
        Matrix.ComposeToRef(oneScale, scratchRot, lShoulderPos, jointLocalMat);
        jointLocalMat.multiplyToRef(birdWorldMat, innerWorldMat);
        innerWorldMat.copyToArray(rt.lInnerMats, offset16);

        Quaternion.RotationYawPitchRollToRef(0, outerPitch, -wristAngle, scratchRot);
        Matrix.ComposeToRef(oneScale, scratchRot, lElbowPos, jointLocalMat);
        jointLocalMat.multiplyToRef(innerWorldMat, outerWorldMat);
        outerWorldMat.copyToArray(rt.lOuterMats, offset16);
      }

      if (!rt.buffersBound) {
        rt.bodyMesh.thinInstanceSetBuffer('matrix', rt.bodyMats, 16, false);
        rt.rInnerMesh.thinInstanceSetBuffer('matrix', rt.rInnerMats, 16, false);
        rt.rOuterMesh.thinInstanceSetBuffer('matrix', rt.rOuterMats, 16, false);
        rt.lInnerMesh.thinInstanceSetBuffer('matrix', rt.lInnerMats, 16, false);
        rt.lOuterMesh.thinInstanceSetBuffer('matrix', rt.lOuterMats, 16, false);
        rt.buffersBound = true;
      } else {
        rt.bodyMesh.thinInstanceBufferUpdated('matrix');
        rt.rInnerMesh.thinInstanceBufferUpdated('matrix');
        rt.rOuterMesh.thinInstanceBufferUpdated('matrix');
        rt.lInnerMesh.thinInstanceBufferUpdated('matrix');
        rt.lOuterMesh.thinInstanceBufferUpdated('matrix');
      }
    }
  };

  // Seed initial matrices immediately so frame 0 renders cleanly
  update(0.016, teePos);

  return {
    update,
    dispose: () => {
      for (const rt of runtimes) {
        rt.bodyMesh.dispose();
        rt.rInnerMesh.dispose();
        rt.rOuterMesh.dispose();
        rt.lInnerMesh.dispose();
        rt.lOuterMesh.dispose();
        rt.mat.dispose();
      }
    },
  };
}
