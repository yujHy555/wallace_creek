import {
  Color3,
  DynamicTexture,
  Mesh,
  PBRMaterial,
  Scene,
  ShadowGenerator,
  Texture,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';

export interface CapSkinOverrides {
  underBrimColor?: Color3;
  seamColor?: Color3;
  innerColor?: Color3;
  logoTintColor?: Color3;
}

export interface ParametricGolfCapRig {
  updateAppearance: (
    crownColor: Color3,
    brimColor: Color3,
    roughness: number,
    envLift: number,
    capFill: number,
    overrides?: CapSkinOverrides,
  ) => void;
  dispose: () => void;
}

const CAP_Z_CENTER = 0.0;
const CAP_BASE_Y = -0.004;
const CAP_APEX_Y = 0.145;
const CAP_BASE_RX = 0.126;
const CAP_BASE_RZ = 0.145;
const CUTOUT_HALF_ANGLE = 0.58; // ~33.2 deg each side of back center (-Z)
const CUTOUT_ARCH_HEIGHT = 0.044;
const LOGO_NATURAL_ASPECT = 729 / 422; // public/assets/ui/wallace-logo.png

function wrapPi(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Guaranteed outward triangle winding for Babylon.js Left-Handed ComputeNormals:
 * ComputeNormals computes faceNormal = (v1 - v2) x (v3 - v2).
 */
function pushOrientedTri(
  positions: number[],
  indices: number[],
  i0: number,
  i1: number,
  i2: number,
  desiredNx: number,
  desiredNy: number,
  desiredNz: number,
): void {
  const ax = positions[i0 * 3];
  const ay = positions[i0 * 3 + 1];
  const az = positions[i0 * 3 + 2];
  const bx = positions[i1 * 3];
  const by = positions[i1 * 3 + 1];
  const bz = positions[i1 * 3 + 2];
  const cx = positions[i2 * 3];
  const cy = positions[i2 * 3 + 1];
  const cz = positions[i2 * 3 + 2];

  const p1p2x = ax - bx;
  const p1p2y = ay - by;
  const p1p2z = az - bz;
  const p3p2x = cx - bx;
  const p3p2y = cy - by;
  const p3p2z = cz - bz;

  const nx = p1p2y * p3p2z - p1p2z * p3p2y;
  const ny = p1p2z * p3p2x - p1p2x * p3p2z;
  const nz = p1p2x * p3p2y - p1p2y * p3p2x;

  if (nx * desiredNx + ny * desiredNy + nz * desiredNz >= 0) {
    indices.push(i0, i1, i2);
  } else {
    indices.push(i0, i2, i1);
  }
}

/**
 * Evaluates the base lower hem height around the cap circumference,
 * including the semicircular snapback arch cutout at the rear (-Z, theta = PI).
 */
function evalCrownBaseY(theta: number): number {
  const distFromBack = Math.abs(wrapPi(theta - Math.PI));
  const earDip = -0.0022 * Math.sin(theta) * Math.sin(theta);
  if (distFromBack < CUTOUT_HALF_ANGLE) {
    const t = distFromBack / CUTOUT_HALF_ANGLE;
    const arch = Math.sqrt(Math.max(0, 1 - t * t));
    return CAP_BASE_Y + earDip * (1 - arch) + CUTOUT_ARCH_HEIGHT * arch;
  }
  return CAP_BASE_Y + earDip;
}

/**
 * Evaluates a point on the structured 6-panel athletic golf cap crown surface.
 * - theta = 0: Front center (+Z, between the 2 structured forehead panels)
 * - theta = +/-PI: Back center (-Z, above semicircular snapback cutout)
 * - v in [0, 1]: 0 = lower rim (or cutout arch edge), 1 = crown apex
 */
function evalCrownPoint(theta: number, v: number, radialInset = 0): Vector3 {
  const baseY = evalCrownBaseY(theta);
  const y = baseY + (CAP_APEX_Y - baseY) * v;
  const u = Math.min(1, Math.max(0, (y - CAP_BASE_Y) / (CAP_APEX_Y - CAP_BASE_Y)));

  const front = Math.max(0, Math.cos(theta));
  const frontStruct = Math.pow(front, 1.35);

  // Fitted rear/side dome vs. prouder structured athletic forehead panels (zero clipping over stylized hair!)
  const rSide = Math.pow(Math.max(0, 1 - Math.pow(u, 2.35)), 0.43);
  const rFront = Math.pow(Math.max(0, 1 - Math.pow(u, 3.05)), 0.36);
  const rMult = rSide * (1 - frontStruct) + rFront * frontStruct;

  const rx = Math.max(0, (CAP_BASE_RX - radialInset) * rMult);
  const rz = Math.max(0, (CAP_BASE_RZ - radialInset) * rMult);
  const zProud = 0.011 * Math.sin(u * Math.PI) * frontStruct * (1 - radialInset * 4);
  const zApexShift = 0.004 * u;

  const x = rx * Math.sin(theta);
  const z = CAP_Z_CENTER + zApexShift + rz * Math.cos(theta) + zProud;
  return new Vector3(x, y, z);
}

/**
 * Computes outward unit surface normal on the parametric crown via finite differences.
 */
function evalCrownNormal(theta: number, v: number): Vector3 {
  if (v >= 0.995) return new Vector3(0, 1, 0);
  const epsT = 0.015;
  const epsV = 0.015;
  const vLo = Math.max(0, v - epsV);
  const vHi = Math.min(0.998, v + epsV);

  const pT0 = evalCrownPoint(theta - epsT, v);
  const pT1 = evalCrownPoint(theta + epsT, v);
  const pV0 = evalCrownPoint(theta, vLo);
  const pV1 = evalCrownPoint(theta, vHi);

  const dT = pT1.subtract(pT0);
  const dV = pV1.subtract(pV0);
  // Ensure normal points outward away from cap interior center (0, 0.032, CAP_Z_CENTER)
  const p = evalCrownPoint(theta, v);
  const radialOut = new Vector3(p.x, p.y - 0.025, p.z - CAP_Z_CENTER);
  const n = Vector3.Cross(dT, dV);
  if (n.lengthSquared() < 1e-10) {
    return radialOut.normalize();
  }
  n.normalize();
  if (Vector3.Dot(n, radialOut) < 0) {
    n.scaleInPlace(-1);
  }
  return n;
}

/**
 * Evaluates a point on the pre-curved horseshoe 3D athletic golf visor.
 * - s in [-1, 1]: lateral position (-1 = golfer left / viewer right, +1 = golfer right / viewer left)
 * - t in [0, 1]: 0 = tucked brow edge, 1 = outer rounded tip
 * - layer: +1 = top surface, -1 = bottom under-brim surface, 0 = mid-plane
 */
function evalVisorPoint(s: number, t: number, layer: -1 | 0 | 1): Vector3 {
  const maxBrowAngle = 1.15; // ~66 deg each side (just past front-side panel seams at +/-60 deg)
  const theta = s * maxBrowAngle;

  // Inner attachment curve tucked 3 mm inside the crown brow for a seamless join
  const rxInner = CAP_BASE_RX - 0.003;
  const rzInner = CAP_BASE_RZ - 0.003;
  const x0 = rxInner * Math.sin(theta);
  const z0 = CAP_Z_CENTER + rzInner * Math.cos(theta);
  const y0 = CAP_BASE_Y + 0.002 - 0.002 * Math.sin(theta) * Math.sin(theta);

  // Athletic rounded shovel contour: wide full shoulders, sleek rounded front nose
  const absS = Math.min(1, Math.abs(s));
  const shoulderProfile = Math.pow(Math.max(0, 1 - Math.pow(absS, 2.55)), 0.52);
  const length = 0.004 + 0.100 * shoulderProfile;

  // Forward projection with controlled lateral splay
  const dirX = Math.sin(theta) * 0.23;
  const dirZ = Math.sqrt(Math.max(0.01, 1 - dirX * dirX));

  const x = x0 + dirX * length * t;
  const z = z0 + dirZ * length * t;

  // Gentle downward brow pitch (~14.5 deg) + pronounced horseshoe lateral arch
  const pitchDrop = -0.0205 * t - 0.0045 * t * t;
  const archOffset = Math.pow(t, 0.85) * (0.0085 - 0.0285 * s * s);
  const yMid = y0 + pitchDrop + archOffset;

  if (layer === 0) {
    return new Vector3(x, yMid, z);
  }

  // Solid beveled visor thickness (~5.8 mm at brow tapering subtly to ~4.2 mm at tip)
  const halfThick = 0.0029 * (1 - 0.28 * t);
  // Slight side normal tilt following the horseshoe arch so edge thickness stays crisp
  const archSlope = -2 * 0.0285 * s * Math.pow(t, 0.85);
  const normal = new Vector3(-archSlope * 0.65, 1.0, 0.22).normalize();
  return new Vector3(
    x + normal.x * halfThick * layer,
    yMid + normal.y * halfThick * layer,
    z + normal.z * halfThick * layer,
  );
}

/**
 * Generates a white-centered procedural visor topstitching texture (5 concentric dashed arcs)
 * so albedoColor cleanly tints the visor to Bright Orange (or any custom Dev Zone color).
 */
function createVisorStitchTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('wallaceCapVisorStitchTex', { width: 512, height: 512 }, scene, true);
  const ctx = tex.getContext();

  // Soft warm-white radial base shading (slightly brighter along center ridge, subtly deeper near rim)
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#eae4dc'); // brow shadow fold
  grad.addColorStop(0.18, '#ffffff'); // bright upper visor crown
  grad.addColorStop(0.78, '#f7f4f0'); // mid visor
  grad.addColorStop(1.0, '#d9d2ca'); // subtle front lip edge shading
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle low-poly lateral shading bands matching faceted styling
  const sideGrad = ctx.createLinearGradient(0, 0, 512, 0);
  sideGrad.addColorStop(0.0, 'rgba(60, 35, 15, 0.16)');
  sideGrad.addColorStop(0.22, 'rgba(60, 35, 15, 0.04)');
  sideGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.06)');
  sideGrad.addColorStop(0.78, 'rgba(60, 35, 15, 0.04)');
  sideGrad.addColorStop(1.0, 'rgba(60, 35, 15, 0.16)');
  ctx.fillStyle = sideGrad;
  ctx.fillRect(0, 0, 512, 512);

  // 5 concentric dashed visor topstitching lines (in parametric t-space!)
  // Because U maps to s in [-1..1] and V maps to t in [0..1] (with invertY=true, canvas y = (1-t)*512)
  const stitchTs = [0.22, 0.37, 0.52, 0.67, 0.82];
  ctx.lineWidth = 2.6;
  ctx.setLineDash([7, 6]);
  for (const st of stitchTs) {
    const py = (1 - st) * 512;
    // Soft shadow pass
    ctx.strokeStyle = 'rgba(42, 24, 10, 0.28)';
    ctx.beginPath();
    ctx.moveTo(8, py + 1.4);
    ctx.lineTo(504, py + 1.4);
    ctx.stroke();

    // Crisp light stitch highlight pass
    ctx.strokeStyle = 'rgba(255, 248, 236, 0.34)';
    ctx.beginPath();
    ctx.moveTo(8, py - 0.5);
    ctx.lineTo(504, py - 0.5);
    ctx.stroke();
  }

  // Subtle dark outer binding stitch near the outer edge
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(45, 22, 8, 0.22)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 5);
  ctx.lineTo(512, 5);
  ctx.stroke();

  tex.update(true);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  tex.anisotropicFilteringLevel = 4;
  return tex;
}

/**
 * Generates the small white woven rear golf-tee tag texture (Back View of model sheet).
 */
function createBackTeeTagTexture(scene: Scene): DynamicTexture {
  const tex = new DynamicTexture('wallaceCapBackTagTex', { width: 128, height: 192 }, scene, true);
  const ctx = tex.getContext();

  // Off-white woven label fabric
  ctx.fillStyle = '#eef2f6';
  ctx.fillRect(0, 0, 128, 192);

  // Subtle woven fabric border & top/bottom stitch
  ctx.strokeStyle = '#c0cbd6';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 116, 180);

  ctx.strokeStyle = '#9aa7b6';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.strokeRect(13, 13, 102, 166);
  ctx.setLineDash([]);

  // Crisp minimalist golf tee silhouette centered on the woven tag
  ctx.fillStyle = '#4c5b6e';
  ctx.beginPath();
  // Cupped top of golf tee
  ctx.moveTo(38, 42);
  ctx.quadraticCurveTo(64, 52, 90, 42);
  ctx.lineTo(88, 55);
  ctx.quadraticCurveTo(73, 62, 70, 74);
  // Tapered tee stem down to sharp point
  ctx.lineTo(68, 146);
  ctx.lineTo(64, 158);
  ctx.lineTo(60, 146);
  ctx.lineTo(58, 74);
  ctx.quadraticCurveTo(55, 62, 40, 55);
  ctx.closePath();
  ctx.fill();

  tex.update(true);
  tex.wrapU = Texture.CLAMP_ADDRESSMODE;
  tex.wrapV = Texture.CLAMP_ADDRESSMODE;
  return tex;
}

/**
 * Builds the low-poly faceted 6-panel outer crown mesh with exact semicircular rear snapback cutout
 * and subtle per-facet tonal vertex colors (light azure crown top -> rich royal lower panels).
 */
function buildCrownOuterMesh(scene: Scene): Mesh {
  // Exact azimuthal stops: 6 panel seams (0, +/-60, +/-120, 180) + exact rear cutout boundaries
  const deg = (d: number) => (d * Math.PI) / 180;
  const cutoutDeg = (CUTOUT_HALF_ANGLE * 180) / Math.PI; // ~33.23 deg
  const backCutR = 180 - cutoutDeg; // ~146.77 deg
  const backCutL = -180 + cutoutDeg; // ~-146.77 deg

  const thetas: number[] = [
    deg(0), // Front center seam
    deg(20),
    deg(40),
    deg(60), // Front-right seam
    deg(80),
    deg(100),
    deg(120), // Rear-right seam
    deg(133.5),
    deg(backCutR), // Right edge of semicircular snapback cutout
    deg(backCutR + (180 - backCutR) * 0.333),
    deg(backCutR + (180 - backCutR) * 0.667),
    deg(180), // Back center seam (top of cutout arch)
    deg(backCutL - (180 + backCutL) * 0.667),
    deg(backCutL - (180 + backCutL) * 0.333),
    deg(backCutL), // Left edge of semicircular snapback cutout
    deg(-133.5),
    deg(-120), // Rear-left seam
    deg(-100),
    deg(-80),
    deg(-60), // Front-left seam
    deg(-40),
    deg(-20),
  ];

  // Crisp low-poly vertical ring distribution matching model sheet triangulation
  const vRings = [0.0, 0.26, 0.52, 0.74, 0.90, 1.0];
  const nCols = thetas.length;
  const nRows = vRings.length;

  const positions: number[] = [];
  const indices: number[] = [];

  // Build ring vertices (0..nRows-2) + single apex vertex
  for (let r = 0; r < nRows - 1; r++) {
    const v = vRings[r];
    for (let c = 0; c < nCols; c++) {
      const p = evalCrownPoint(thetas[c], v, 0);
      positions.push(p.x, p.y, p.z);
    }
  }
  const apexIdx = positions.length / 3;
  const apexPt = evalCrownPoint(0, 1.0, 0);
  positions.push(apexPt.x, apexPt.y, apexPt.z);

  const ringIdx = (r: number, c: number) => r * nCols + ((c + nCols) % nCols);

  // Quad strips between rings with alternating low-poly diamond diagonals
  for (let r = 0; r < nRows - 2; r++) {
    for (let c = 0; c < nCols; c++) {
      const cNext = (c + 1) % nCols;
      const i00 = ringIdx(r, c);
      const i10 = ringIdx(r, cNext);
      const i01 = ringIdx(r + 1, c);
      const i11 = ringIdx(r + 1, cNext);

      const midTheta = wrapPi(thetas[c] + wrapPi(thetas[cNext] - thetas[c]) * 0.5);
      const midV = (vRings[r] + vRings[r + 1]) * 0.5;
      const outN = evalCrownNormal(midTheta, midV);

      if ((r + c) % 2 === 0) {
        pushOrientedTri(positions, indices, i00, i10, i11, outN.x, outN.y, outN.z);
        pushOrientedTri(positions, indices, i00, i11, i01, outN.x, outN.y, outN.z);
      } else {
        pushOrientedTri(positions, indices, i00, i10, i01, outN.x, outN.y, outN.z);
        pushOrientedTri(positions, indices, i10, i11, i01, outN.x, outN.y, outN.z);
      }
    }
  }

  // Top cap fan converging cleanly to apex
  const topRing = nRows - 2;
  for (let c = 0; c < nCols; c++) {
    const cNext = (c + 1) % nCols;
    const i0 = ringIdx(topRing, c);
    const i1 = ringIdx(topRing, cNext);
    pushOrientedTri(positions, indices, i0, i1, apexIdx, 0, 1, 0);
  }

  // Subtle rolled lower hem lip (2.6 mm inward wall around entire base & arch so edge looks thick and solid!)
  const innerRimStart = positions.length / 3;
  for (let c = 0; c < nCols; c++) {
    const pIn = evalCrownPoint(thetas[c], 0.0, 0.0032);
    positions.push(pIn.x, pIn.y + 0.0005, pIn.z);
  }
  for (let c = 0; c < nCols; c++) {
    const cNext = (c + 1) % nCols;
    const o0 = ringIdx(0, c);
    const o1 = ringIdx(0, cNext);
    const n0 = innerRimStart + c;
    const n1 = innerRimStart + cNext;
    // Lower rim faces downward (-Y)
    pushOrientedTri(positions, indices, o0, o1, n1, 0, -1, 0);
    pushOrientedTri(positions, indices, o0, n1, n0, 0, -1, 0);
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);

  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;

  const mesh = new Mesh('playerCapCrownOuter', scene);
  vd.applyToMesh(mesh, false);

  // Convert to crisp flat-shaded low-poly facets!
  mesh.convertToFlatShadedMesh();

  // Bake subtle neutral-centered low-poly facet gradient (brighter sky-tinted crown top -> richer base)
  // Multiplies cleanly with albedoColor so default blue matches the model sheet AND Dev Zone recolors naturally!
  const flatPos = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (flatPos) {
    const vertCount = flatPos.length / 3;
    const colors = new Float32Array(vertCount * 4);
    for (let t = 0; t < vertCount; t += 3) {
      const cy = (flatPos[t * 3 + 1] + flatPos[(t + 1) * 3 + 1] + flatPos[(t + 2) * 3 + 1]) / 3;
      const cx = (flatPos[t * 3] + flatPos[(t + 1) * 3] + flatPos[(t + 2) * 3]) / 3;
      const cz = (flatPos[t * 3 + 2] + flatPos[(t + 1) * 3 + 2] + flatPos[(t + 2) * 3 + 2]) / 3;
      const u = Math.min(1, Math.max(0, (cy - CAP_BASE_Y) / (CAP_APEX_Y - CAP_BASE_Y)));

      // Deterministic crisp low-poly facet sparkle (+/- 4.5%)
      const hash = Math.sin(cx * 317.3 + cy * 541.7 + cz * 263.9) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const jitter = (frac - 0.5) * 0.085;

      // Top panels slightly brighter/cooler sky-blue; lower skirt deeper cobalt
      const shadeR = Math.min(1.16, Math.max(0.76, 0.84 + u * 0.28 + jitter));
      const shadeG = Math.min(1.20, Math.max(0.80, 0.88 + u * 0.28 + jitter));
      const shadeB = Math.min(1.22, Math.max(0.86, 0.94 + u * 0.22 + jitter * 0.7));

      for (let k = 0; k < 3; k++) {
        const base = (t + k) * 4;
        colors[base] = shadeR;
        colors[base + 1] = shadeG;
        colors[base + 2] = shadeB;
        colors[base + 3] = 1.0;
      }
    }
    mesh.setVerticesData(VertexBuffer.ColorKind, colors, false);
  }

  return mesh;
}

/**
 * Builds the dark interior crown lining shell (facing inward so the open rear snapback arch
 * never looks hollow) merged with the 6 recessed dark ventilation eyelet centers.
 */
function buildCrownInnerAndEyeletHoles(scene: Scene): Mesh {
  const deg = (d: number) => (d * Math.PI) / 180;
  const cutoutDeg = (CUTOUT_HALF_ANGLE * 180) / Math.PI;
  const backCutR = 180 - cutoutDeg;
  const backCutL = -180 + cutoutDeg;

  const thetas: number[] = [
    deg(0),
    deg(30),
    deg(60),
    deg(90),
    deg(120),
    deg(backCutR),
    deg(backCutR + (180 - backCutR) * 0.5),
    deg(180),
    deg(backCutL - (180 + backCutL) * 0.5),
    deg(backCutL),
    deg(-120),
    deg(-90),
    deg(-60),
    deg(-30),
  ];
  const vRings = [0.0, 0.35, 0.72, 1.0];
  const nCols = thetas.length;
  const nRows = vRings.length;

  const positions: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < nRows - 1; r++) {
    for (let c = 0; c < nCols; c++) {
      const p = evalCrownPoint(thetas[c], vRings[r], 0.0032);
      positions.push(p.x, p.y, p.z);
    }
  }
  const apexIdx = positions.length / 3;
  const apexPt = evalCrownPoint(0, 1.0, 0.0032);
  positions.push(apexPt.x, apexPt.y - 0.003, apexPt.z);

  const ringIdx = (r: number, c: number) => r * nCols + ((c + nCols) % nCols);
  for (let r = 0; r < nRows - 2; r++) {
    for (let c = 0; c < nCols; c++) {
      const cNext = (c + 1) % nCols;
      const i00 = ringIdx(r, c);
      const i10 = ringIdx(r, cNext);
      const i01 = ringIdx(r + 1, c);
      const i11 = ringIdx(r + 1, cNext);
      const midTheta = wrapPi(thetas[c] + wrapPi(thetas[cNext] - thetas[c]) * 0.5);
      const inN = evalCrownNormal(midTheta, (vRings[r] + vRings[r + 1]) * 0.5).scale(-1);
      pushOrientedTri(positions, indices, i00, i10, i11, inN.x, inN.y, inN.z);
      pushOrientedTri(positions, indices, i00, i11, i01, inN.x, inN.y, inN.z);
    }
  }
  const topRing = nRows - 2;
  for (let c = 0; c < nCols; c++) {
    const cNext = (c + 1) % nCols;
    pushOrientedTri(positions, indices, ringIdx(topRing, c), ringIdx(topRing, cNext), apexIdx, 0, -1, 0);
  }

  // Add 6 dark recessed ventilation eyelet center discs (1 per panel at +/-30, +/-90, +/-150 deg)
  const panelMidDegs = [30, 90, 150, -150, -90, -30];
  const eyeletSides = 8;
  const holeRadius = 0.0031;
  for (const d of panelMidDegs) {
    const th = deg(d);
    const vPos = Math.abs(d) > 120 ? 0.63 : 0.67;
    const center = evalCrownPoint(th, vPos, 0);
    const n = evalCrownNormal(th, vPos);
    const upRef = Math.abs(n.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const t1 = Vector3.Cross(upRef, n).normalize();
    const t2 = Vector3.Cross(n, t1).normalize();

    const cIdx = positions.length / 3;
    const cOff = center.add(n.scale(0.0011));
    positions.push(cOff.x, cOff.y, cOff.z);

    const ringStart = positions.length / 3;
    for (let s = 0; s < eyeletSides; s++) {
      const ang = (s / eyeletSides) * Math.PI * 2;
      const pt = cOff.add(t1.scale(Math.cos(ang) * holeRadius)).add(t2.scale(Math.sin(ang) * holeRadius));
      positions.push(pt.x, pt.y, pt.z);
    }
    for (let s = 0; s < eyeletSides; s++) {
      const sNext = (s + 1) % eyeletSides;
      pushOrientedTri(positions, indices, cIdx, ringStart + s, ringStart + sNext, n.x, n.y, n.z);
    }
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;

  const mesh = new Mesh('playerCapInnerLining', scene);
  vd.applyToMesh(mesh, false);
  return mesh;
}

/**
 * Helper to append a raised 3D seam strip along a polyline of surface points + normals.
 */
function appendRaisedRibbon(
  positions: number[],
  indices: number[],
  pts: Vector3[],
  norms: Vector3[],
  halfWidth: number,
  lift: number,
  closed = false,
): void {
  const count = pts.length;
  if (count < 2) return;

  const leftStart = positions.length / 3;
  const rightStart = leftStart + count;

  for (let i = 0; i < count; i++) {
    const prev = pts[i === 0 ? (closed ? count - 1 : 0) : i - 1];
    const next = pts[i === count - 1 ? (closed ? 0 : count - 1) : i + 1];
    const tangent = next.subtract(prev);
    if (tangent.lengthSquared() < 1e-10) tangent.set(1, 0, 0);
    else tangent.normalize();

    const n = norms[i];
    const side = Vector3.Cross(n, tangent);
    if (side.lengthSquared() < 1e-10) side.set(1, 0, 0);
    else side.normalize();

    const pL = pts[i].add(n.scale(lift)).add(side.scale(-halfWidth));
    positions.push(pL.x, pL.y, pL.z);
  }
  for (let i = 0; i < count; i++) {
    const prev = pts[i === 0 ? (closed ? count - 1 : 0) : i - 1];
    const next = pts[i === count - 1 ? (closed ? 0 : count - 1) : i + 1];
    const tangent = next.subtract(prev);
    if (tangent.lengthSquared() < 1e-10) tangent.set(1, 0, 0);
    else tangent.normalize();

    const n = norms[i];
    const side = Vector3.Cross(n, tangent);
    if (side.lengthSquared() < 1e-10) side.set(1, 0, 0);
    else side.normalize();

    const pR = pts[i].add(n.scale(lift)).add(side.scale(halfWidth));
    positions.push(pR.x, pR.y, pR.z);
  }

  const segs = closed ? count : count - 1;
  for (let i = 0; i < segs; i++) {
    const iNext = (i + 1) % count;
    const l0 = leftStart + i;
    const l1 = leftStart + iNext;
    const r0 = rightStart + i;
    const r1 = rightStart + iNext;
    const nAvg = norms[i].add(norms[iNext]).normalize();
    pushOrientedTri(positions, indices, l0, r0, r1, nAvg.x, nAvg.y, nAvg.z);
    pushOrientedTri(positions, indices, l0, r1, l1, nAvg.x, nAvg.y, nAvg.z);
  }
}

/**
 * Builds the 6 raised meridian panel seams, lower hem/snapback arch piping,
 * and 6 stitched circular ventilation eyelet rings in one draw call.
 */
function buildSeamAndEyeletRingsMesh(scene: Scene): Mesh {
  const deg = (d: number) => (d * Math.PI) / 180;
  const positions: number[] = [];
  const indices: number[] = [];

  // 1. Six meridian panel seams (0, +/-60, +/-120, 180 deg) converging at apex
  const seamDegs = [0, 60, 120, 180, -120, -60];
  const vSteps = [0.0, 0.2, 0.4, 0.6, 0.78, 0.92, 0.975];
  for (const d of seamDegs) {
    const th = deg(d);
    const pts: Vector3[] = [];
    const norms: Vector3[] = [];
    for (const v of vSteps) {
      pts.push(evalCrownPoint(th, v, 0));
      norms.push(evalCrownNormal(th, v));
    }
    appendRaisedRibbon(positions, indices, pts, norms, 0.0017, 0.0012, false);
  }

  // 2. Lower hem & semicircular rear snapback arch binding piping
  const rimPts: Vector3[] = [];
  const rimNorms: Vector3[] = [];
  const rimSamples = 40;
  for (let i = 0; i < rimSamples; i++) {
    const th = -Math.PI + (i / rimSamples) * Math.PI * 2;
    rimPts.push(evalCrownPoint(th, 0.015, 0));
    rimNorms.push(evalCrownNormal(th, 0.015));
  }
  appendRaisedRibbon(positions, indices, rimPts, rimNorms, 0.0024, 0.0012, true);

  // 3. Six stitched octagonal ventilation eyelet outer rings (1 centered in each of the 6 panels)
  const panelMidDegs = [30, 90, 150, -150, -90, -30];
  const sides = 8;
  const rInner = 0.0029;
  const rOuter = 0.0058;
  for (const d of panelMidDegs) {
    const th = deg(d);
    const vPos = Math.abs(d) > 120 ? 0.63 : 0.67;
    const center = evalCrownPoint(th, vPos, 0);
    const n = evalCrownNormal(th, vPos);
    const upRef = Math.abs(n.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
    const t1 = Vector3.Cross(upRef, n).normalize();
    const t2 = Vector3.Cross(n, t1).normalize();

    const baseLift = center.add(n.scale(0.0015));
    const innerStart = positions.length / 3;
    const outerStart = innerStart + sides;
    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const pI = baseLift.add(t1.scale(Math.cos(ang) * rInner)).add(t2.scale(Math.sin(ang) * rInner));
      positions.push(pI.x, pI.y, pI.z);
    }
    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const pO = center
        .add(n.scale(0.0009))
        .add(t1.scale(Math.cos(ang) * rOuter))
        .add(t2.scale(Math.sin(ang) * rOuter));
      positions.push(pO.x, pO.y, pO.z);
    }
    for (let s = 0; s < sides; s++) {
      const sNext = (s + 1) % sides;
      pushOrientedTri(positions, indices, innerStart + s, outerStart + s, outerStart + sNext, n.x, n.y, n.z);
      pushOrientedTri(positions, indices, innerStart + s, outerStart + sNext, innerStart + sNext, n.x, n.y, n.z);
    }
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;

  const mesh = new Mesh('playerCapSeamDetails', scene);
  vd.applyToMesh(mesh, false);
  return mesh;
}

/**
 * Builds the pre-curved horseshoe 3D golf visor split into:
 * - topMesh (Bright Orange with parametric UV-mapped concentric visor topstitching)
 * - underMesh (Warm Amber underside + crisp solid beveled outer edge)
 */
function buildPreCurvedVisorMeshes(scene: Scene): { topMesh: Mesh; underMesh: Mesh } {
  const sSteps = 16;
  const tSteps = 6;

  // --- Top surface mesh ---
  const topPos: number[] = [];
  const topUvs: number[] = [];
  const topIdx: number[] = [];

  for (let j = 0; j <= tSteps; j++) {
    const t = j / tSteps;
    for (let i = 0; i <= sSteps; i++) {
      const s = -1 + (2 * i) / sSteps;
      const p = evalVisorPoint(s, t, 1);
      topPos.push(p.x, p.y, p.z);
      topUvs.push((s + 1) * 0.5, t);
    }
  }

  const rowLen = sSteps + 1;
  for (let j = 0; j < tSteps; j++) {
    for (let i = 0; i < sSteps; i++) {
      const i00 = j * rowLen + i;
      const i10 = i00 + 1;
      const i01 = i00 + rowLen;
      const i11 = i01 + 1;
      pushOrientedTri(topPos, topIdx, i00, i10, i11, 0, 1, 0.2);
      pushOrientedTri(topPos, topIdx, i00, i11, i01, 0, 1, 0.2);
    }
  }

  const topNorms: number[] = [];
  VertexData.ComputeNormals(topPos, topIdx, topNorms);
  const topVd = new VertexData();
  topVd.positions = topPos;
  topVd.indices = topIdx;
  topVd.normals = topNorms;
  topVd.uvs = topUvs;

  const topMesh = new Mesh('playerCapVisorTop', scene);
  topVd.applyToMesh(topMesh, false);

  // --- Underside + solid beveled outer perimeter edge + closed inner seam ---
  const botPos: number[] = [];
  const botIdx: number[] = [];

  // Bottom surface grid
  for (let j = 0; j <= tSteps; j++) {
    const t = j / tSteps;
    for (let i = 0; i <= sSteps; i++) {
      const s = -1 + (2 * i) / sSteps;
      const p = evalVisorPoint(s, t, -1);
      botPos.push(p.x, p.y, p.z);
    }
  }
  for (let j = 0; j < tSteps; j++) {
    for (let i = 0; i < sSteps; i++) {
      const i00 = j * rowLen + i;
      const i10 = i00 + 1;
      const i01 = i00 + rowLen;
      const i11 = i01 + 1;
      pushOrientedTri(botPos, botIdx, i00, i10, i11, 0, -1, -0.2);
      pushOrientedTri(botPos, botIdx, i00, i11, i01, 0, -1, -0.2);
    }
  }

  // Outer perimeter beveled edge wall (connects top outer edge to bottom outer edge at t = 1)
  const outerTopStart = botPos.length / 3;
  const outerBotStart = outerTopStart + rowLen;
  for (let i = 0; i <= sSteps; i++) {
    const s = -1 + (2 * i) / sSteps;
    const pT = evalVisorPoint(s, 1, 1);
    botPos.push(pT.x, pT.y, pT.z);
  }
  for (let i = 0; i <= sSteps; i++) {
    const s = -1 + (2 * i) / sSteps;
    const pB = evalVisorPoint(s, 1, -1);
    botPos.push(pB.x, pB.y, pB.z);
  }
  for (let i = 0; i < sSteps; i++) {
    const sMid = -1 + (2 * (i + 0.5)) / sSteps;
    const outDir = new Vector3(sMid * 0.75, -0.05, 1.0).normalize();
    pushOrientedTri(botPos, botIdx, outerTopStart + i, outerTopStart + i + 1, outerBotStart + i + 1, outDir.x, outDir.y, outDir.z);
    pushOrientedTri(botPos, botIdx, outerTopStart + i, outerBotStart + i + 1, outerBotStart + i, outDir.x, outDir.y, outDir.z);
  }

  // Left & right temple side walls (s = -1 and s = +1)
  for (const sSide of [-1, 1] as const) {
    const sideTopStart = botPos.length / 3;
    const sideBotStart = sideTopStart + (tSteps + 1);
    for (let j = 0; j <= tSteps; j++) {
      const pT = evalVisorPoint(sSide, j / tSteps, 1);
      botPos.push(pT.x, pT.y, pT.z);
    }
    for (let j = 0; j <= tSteps; j++) {
      const pB = evalVisorPoint(sSide, j / tSteps, -1);
      botPos.push(pB.x, pB.y, pB.z);
    }
    for (let j = 0; j < tSteps; j++) {
      pushOrientedTri(botPos, botIdx, sideTopStart + j, sideTopStart + j + 1, sideBotStart + j + 1, sSide, 0, 0.2);
      pushOrientedTri(botPos, botIdx, sideTopStart + j, sideBotStart + j + 1, sideBotStart + j, sSide, 0, 0.2);
    }
  }

  const botNorms: number[] = [];
  VertexData.ComputeNormals(botPos, botIdx, botNorms);
  const botVd = new VertexData();
  botVd.positions = botPos;
  botVd.indices = botIdx;
  botVd.normals = botNorms;

  const underMesh = new Mesh('playerCapVisorUnder', scene);
  botVd.applyToMesh(underMesh, false);

  return { topMesh, underMesh };
}

/**
 * Helper to append a faceted box-like curved band segment or small cylinder stud into shared arrays.
 */
function appendStud(
  positions: number[],
  indices: number[],
  center: Vector3,
  normal: Vector3,
  radius: number,
  height: number,
  sides = 8,
): void {
  const upRef = Math.abs(normal.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0);
  const t1 = Vector3.Cross(upRef, normal).normalize();
  const t2 = Vector3.Cross(normal, t1).normalize();

  const botStart = positions.length / 3;
  const topStart = botStart + sides;
  const topCenter = topStart + sides;

  for (let s = 0; s < sides; s++) {
    const a = (s / sides) * Math.PI * 2;
    const pB = center.add(t1.scale(Math.cos(a) * radius)).add(t2.scale(Math.sin(a) * radius));
    positions.push(pB.x, pB.y, pB.z);
  }
  const topR = radius * 0.84;
  for (let s = 0; s < sides; s++) {
    const a = (s / sides) * Math.PI * 2;
    const pT = center
      .add(normal.scale(height))
      .add(t1.scale(Math.cos(a) * topR))
      .add(t2.scale(Math.sin(a) * topR));
    positions.push(pT.x, pT.y, pT.z);
  }
  const cTop = center.add(normal.scale(height * 1.15));
  positions.push(cTop.x, cTop.y, cTop.z);

  for (let s = 0; s < sides; s++) {
    const sNext = (s + 1) % sides;
    const aMid = ((s + 0.5) / sides) * Math.PI * 2;
    const sideOut = t1.scale(Math.cos(aMid)).add(t2.scale(Math.sin(aMid)));
    pushOrientedTri(positions, indices, botStart + s, botStart + sNext, topStart + sNext, sideOut.x, sideOut.y, sideOut.z);
    pushOrientedTri(positions, indices, botStart + s, topStart + sNext, topStart + s, sideOut.x, sideOut.y, sideOut.z);
    pushOrientedTri(positions, indices, topStart + s, topStart + sNext, topCenter, normal.x, normal.y, normal.z);
  }
}

/**
 * Helper to append a solid curved 3D strap arc spanning theta in [t0, t1], y in [y0, y1].
 */
function appendCurvedArcBox(
  positions: number[],
  indices: number[],
  thetaStart: number,
  thetaEnd: number,
  yBot: number,
  yTop: number,
  rOuterX: number,
  rOuterZ: number,
  thickness: number,
  segs: number,
): void {
  const n = segs + 1;
  const oBot = positions.length / 3;
  const oTop = oBot + n;
  const iBot = oTop + n;
  const iTop = iBot + n;

  for (let k = 0; k <= segs; k++) {
    const th = thetaStart + ((thetaEnd - thetaStart) * k) / segs;
    const s = Math.sin(th);
    const c = Math.cos(th);
    positions.push(rOuterX * s, yBot, CAP_Z_CENTER + rOuterZ * c);
  }
  for (let k = 0; k <= segs; k++) {
    const th = thetaStart + ((thetaEnd - thetaStart) * k) / segs;
    const s = Math.sin(th);
    const c = Math.cos(th);
    positions.push(rOuterX * s, yTop, CAP_Z_CENTER + rOuterZ * c);
  }
  for (let k = 0; k <= segs; k++) {
    const th = thetaStart + ((thetaEnd - thetaStart) * k) / segs;
    const s = Math.sin(th);
    const c = Math.cos(th);
    positions.push((rOuterX - thickness) * s, yBot, CAP_Z_CENTER + (rOuterZ - thickness) * c);
  }
  for (let k = 0; k <= segs; k++) {
    const th = thetaStart + ((thetaEnd - thetaStart) * k) / segs;
    const s = Math.sin(th);
    const c = Math.cos(th);
    positions.push((rOuterX - thickness) * s, yTop, CAP_Z_CENTER + (rOuterZ - thickness) * c);
  }

  for (let k = 0; k < segs; k++) {
    const thMid = thetaStart + ((thetaEnd - thetaStart) * (k + 0.5)) / segs;
    const ox = Math.sin(thMid);
    const oz = Math.cos(thMid);

    // Outer face
    pushOrientedTri(positions, indices, oBot + k, oBot + k + 1, oTop + k + 1, ox, 0, oz);
    pushOrientedTri(positions, indices, oBot + k, oTop + k + 1, oTop + k, ox, 0, oz);
    // Inner face
    pushOrientedTri(positions, indices, iBot + k, iBot + k + 1, iTop + k + 1, -ox, 0, -oz);
    pushOrientedTri(positions, indices, iBot + k, iTop + k + 1, iTop + k, -ox, 0, -oz);
    // Top face
    pushOrientedTri(positions, indices, oTop + k, oTop + k + 1, iTop + k + 1, 0, 1, 0);
    pushOrientedTri(positions, indices, oTop + k, iTop + k + 1, iTop + k, 0, 1, 0);
    // Bottom face
    pushOrientedTri(positions, indices, oBot + k, oBot + k + 1, iBot + k + 1, 0, -1, 0);
    pushOrientedTri(positions, indices, oBot + k, iBot + k + 1, iBot + k, 0, -1, 0);
  }

  // End caps
  const s0 = Math.sin(thetaStart);
  const c0 = Math.cos(thetaStart);
  pushOrientedTri(positions, indices, oBot, iBot, iTop, -c0, 0, s0);
  pushOrientedTri(positions, indices, oBot, iTop, oTop, -c0, 0, s0);

  const s1 = Math.sin(thetaEnd);
  const c1 = Math.cos(thetaEnd);
  pushOrientedTri(positions, indices, oBot + segs, iBot + segs, iTop + segs, c1, 0, -s1);
  pushOrientedTri(positions, indices, oBot + segs, iTop + segs, oTop + segs, c1, 0, -s1);
}

/**
 * Builds all Bright Orange accent hardware in one merged low-poly faceted mesh:
 * - Domed top squatchee button at the crown apex
 * - Curved rear snapback strap spanning the semicircular arch cutout
 * - Overlapping clasp buckle tab
 * - 7 raised circular snap adjustment pins
 */
function buildAccentHardwareMesh(scene: Scene): Mesh {
  const positions: number[] = [];
  const indices: number[] = [];

  // 1. Top Button (Squatchee) at apex where all 6 seams meet
  const apexPt = evalCrownPoint(0, 1.0, 0);
  appendStud(
    positions,
    indices,
    new Vector3(apexPt.x, apexPt.y - 0.001, apexPt.z),
    new Vector3(0, 1, 0),
    0.0118,
    0.0068,
    10,
  );

  // 2. Rear Snapback Strap spanning cleanly across the semicircular cutout (-Z)
  const strapSpan = CUTOUT_HALF_ANGLE + 0.06; // tucks cleanly inside left & right arch edges
  const strapRx = CAP_BASE_RX + 0.0006;
  const strapRz = CAP_BASE_RZ + 0.0006;
  const strapYBot = CAP_BASE_Y + 0.003;
  const strapYTop = CAP_BASE_Y + 0.0205;
  appendCurvedArcBox(
    positions,
    indices,
    Math.PI - strapSpan,
    Math.PI + strapSpan,
    strapYBot,
    strapYTop,
    strapRx,
    strapRz,
    0.0044,
    10,
  );

  // 3. Subtle overlapping snapback clasp tab on the left half of the rear strap
  appendCurvedArcBox(
    positions,
    indices,
    Math.PI - 0.06,
    Math.PI + strapSpan * 0.65,
    strapYBot - 0.001,
    strapYTop + 0.001,
    strapRx + 0.0018,
    strapRz + 0.0018,
    0.0024,
    6,
  );

  // 4. Seven raised circular adjustment snap pins across the strap (exact Back View detail!)
  const pinMidY = (strapYBot + strapYTop) * 0.5;
  for (let k = -3; k <= 3; k++) {
    const th = Math.PI + k * 0.095;
    const isOverTab = th >= Math.PI - 0.06;
    const prx = strapRx + (isOverTab ? 0.0017 : 0.0);
    const prz = strapRz + (isOverTab ? 0.0017 : 0.0);
    const pt = new Vector3(prx * Math.sin(th), pinMidY, CAP_Z_CENTER + prz * Math.cos(th));
    const norm = new Vector3(Math.sin(th), 0, Math.cos(th)).normalize();
    appendStud(positions, indices, pt, norm, 0.0023, 0.0022, 6);
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;

  const mesh = new Mesh('playerCapAccents', scene);
  vd.applyToMesh(mesh, false);
  mesh.convertToFlatShadedMesh();
  return mesh;
}

/**
 * Builds the small curved white woven golf-tee tag right beside the right edge of the back arch cutout
 * (+X side in Babylon LH coords = viewer's RIGHT in Back View, matching the model sheet).
 */
function buildBackWovenTagMesh(scene: Scene): Mesh {
  const thStart = Math.PI - CUTOUT_HALF_ANGLE - 0.175; // outer right edge
  const thEnd = Math.PI - CUTOUT_HALF_ANGLE - 0.045; // inner edge next to arch
  const vMin = 0.02;
  const vMax = 0.195;

  const uSteps = 3;
  const vSteps = 3;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= vSteps; j++) {
    const vFrac = j / vSteps;
    const v = vMin + (vMax - vMin) * vFrac;
    for (let i = 0; i <= uSteps; i++) {
      const uFrac = i / uSteps;
      // From Back View (-Z looking toward +Z), theta decreasing moves toward viewer's right (+X)
      const th = thEnd + (thStart - thEnd) * uFrac;
      const p = evalCrownPoint(th, v, 0);
      const n = evalCrownNormal(th, v);
      const pOut = p.add(n.scale(0.0024));
      positions.push(pOut.x, pOut.y, pOut.z);
      uvs.push(uFrac, vFrac);
    }
  }

  const rowLen = uSteps + 1;
  for (let j = 0; j < vSteps; j++) {
    for (let i = 0; i < uSteps; i++) {
      const i00 = j * rowLen + i;
      const i10 = i00 + 1;
      const i01 = i00 + rowLen;
      const i11 = i01 + 1;
      const thMid = (thStart + thEnd) * 0.5;
      const n = evalCrownNormal(thMid, (vMin + vMax) * 0.5);
      pushOrientedTri(positions, indices, i00, i10, i11, n.x, n.y, n.z);
      pushOrientedTri(positions, indices, i00, i11, i01, n.x, n.y, n.z);
    }
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;

  const mesh = new Mesh('playerCapBackTag', scene);
  vd.applyToMesh(mesh, false);
  return mesh;
}

/**
 * Builds the curved front-center WALLACE CREEK logo emblem conforming flush (+2.2 mm)
 * onto the 2 structured forehead panels with exact natural aspect ratio and non-mirrored UVs.
 */
function buildCurvedFrontLogoMesh(scene: Scene): Mesh {
  const halfTheta = 0.565; // ~32.4 deg each side across front 2 panels
  const vMin = 0.115;

  // Measure real curved arc width at mid-logo height so vertical span matches 729x422 aspect ratio!
  const midVGuess = 0.36;
  let arcWidth = 0;
  const widthSamples = 16;
  let prevP = evalCrownPoint(-halfTheta, midVGuess, 0);
  for (let i = 1; i <= widthSamples; i++) {
    const th = -halfTheta + (2 * halfTheta * i) / widthSamples;
    const p = evalCrownPoint(th, midVGuess, 0);
    arcWidth += Vector3.Distance(prevP, p);
    prevP = p;
  }
  const desiredHeight = arcWidth / LOGO_NATURAL_ASPECT;

  // Walk up along front center (theta = 0) from vMin until we reach exact desiredHeight
  let vMax = vMin;
  let accumH = 0;
  let prevH = evalCrownPoint(0, vMin, 0);
  const stepV = 0.005;
  while (accumH < desiredHeight && vMax < 0.82) {
    vMax += stepV;
    const p = evalCrownPoint(0, vMax, 0);
    accumH += Vector3.Distance(prevH, p);
    prevH = p;
  }

  const uSteps = 12;
  const vSteps = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let j = 0; j <= vSteps; j++) {
    const vFrac = j / vSteps;
    const v = vMin + (vMax - vMin) * vFrac;
    for (let i = 0; i <= uSteps; i++) {
      const uFrac = i / uSteps;
      // In Babylon LH looking from front (+Z toward -Z): +X is viewer LEFT (u=0), -X is viewer RIGHT (u=1)!
      const th = halfTheta - 2 * halfTheta * uFrac;
      const p = evalCrownPoint(th, v, 0);
      const n = evalCrownNormal(th, v);
      const pOut = p.add(n.scale(0.0022));
      positions.push(pOut.x, pOut.y, pOut.z);
      uvs.push(uFrac, vFrac);
    }
  }

  const rowLen = uSteps + 1;
  for (let j = 0; j < vSteps; j++) {
    for (let i = 0; i < uSteps; i++) {
      const i00 = j * rowLen + i;
      const i10 = i00 + 1;
      const i01 = i00 + rowLen;
      const i11 = i01 + 1;
      const uMid = (i + 0.5) / uSteps;
      const thMid = halfTheta - 2 * halfTheta * uMid;
      const vMid = vMin + (vMax - vMin) * ((j + 0.5) / vSteps);
      const n = evalCrownNormal(thMid, vMid);
      pushOrientedTri(positions, indices, i00, i10, i11, n.x, n.y, n.z);
      pushOrientedTri(positions, indices, i00, i11, i01, n.x, n.y, n.z);
    }
  }

  const normals: number[] = [];
  VertexData.ComputeNormals(positions, indices, normals);
  const vd = new VertexData();
  vd.positions = positions;
  vd.indices = indices;
  vd.normals = normals;
  vd.uvs = uvs;

  const mesh = new Mesh('playerCapLogoPatch', scene);
  vd.applyToMesh(mesh, false);
  return mesh;
}

/**
 * Creates the full structured 6-panel low-poly parametric Wallace Creek golf cap:
 * - Faceted 6-panel structured crown with rear snapback semicircular cutout
 * - Dark interior lining & 6 recessed ventilation eyelet holes
 * - 6 meridian panel seam ribs, lower hem/arch piping & 6 stitched eyelet rings
 * - True pre-curved horseshoe 3D athletic visor with concentric stitched top & warm amber under-brim
 * - Contrast top squatchee button, rear snapback strap, clasp & 7 raised snap pins
 * - White woven rear golf-tee side tag
 * - Curved front-center WALLACE CREEK logo emblem
 */
export function createParametricGolfCap(
  scene: Scene,
  capRoot: TransformNode,
  shadowGen: ShadowGenerator | null,
  initialRoughness: number,
): ParametricGolfCapRig {
  // Materials
  const crownMat = new PBRMaterial('wallacePlayerCapCrownMat', scene);
  crownMat.metallic = 0.0;
  crownMat.roughness = initialRoughness;
  crownMat.specularIntensity = 0.22;
  crownMat.environmentIntensity = 0.78;

  const seamMat = new PBRMaterial('wallacePlayerCapSeamMat', scene);
  seamMat.metallic = 0.0;
  seamMat.roughness = Math.min(0.95, initialRoughness + 0.12);
  seamMat.specularIntensity = 0.14;
  seamMat.environmentIntensity = 0.65;

  const innerMat = new PBRMaterial('wallacePlayerCapInnerMat', scene);
  innerMat.metallic = 0.0;
  innerMat.roughness = 0.92;
  innerMat.specularIntensity = 0.08;
  innerMat.albedoColor = Color3.FromHexString('#122440');
  innerMat.environmentIntensity = 0.35;

  const visorStitchTex = createVisorStitchTexture(scene);
  const brimTopMat = new PBRMaterial('wallacePlayerCapBrimTopMat', scene);
  brimTopMat.metallic = 0.0;
  brimTopMat.roughness = initialRoughness;
  brimTopMat.specularIntensity = 0.24;
  brimTopMat.environmentIntensity = 0.78;
  brimTopMat.albedoTexture = visorStitchTex;

  const underBrimMat = new PBRMaterial('wallacePlayerCapUnderBrimMat', scene);
  underBrimMat.metallic = 0.0;
  underBrimMat.roughness = Math.min(0.94, initialRoughness + 0.1);
  underBrimMat.specularIntensity = 0.16;
  underBrimMat.environmentIntensity = 0.68;

  const brimAccentMat = new PBRMaterial('wallacePlayerCapAccentMat', scene);
  brimAccentMat.metallic = 0.0;
  brimAccentMat.roughness = Math.max(0.45, initialRoughness - 0.12);
  brimAccentMat.specularIntensity = 0.32;
  brimAccentMat.environmentIntensity = 0.82;

  const backTagTex = createBackTeeTagTexture(scene);
  const backTagMat = new PBRMaterial('wallacePlayerCapBackTagMat', scene);
  backTagMat.metallic = 0.0;
  backTagMat.roughness = 0.86;
  backTagMat.specularIntensity = 0.12;
  backTagMat.albedoColor = Color3.White();
  backTagMat.albedoTexture = backTagTex;
  backTagMat.environmentIntensity = 0.75;

  const logoTex = new Texture(
    '/assets/ui/wallace-logo.png',
    scene,
    false,
    true,
    Texture.TRILINEAR_SAMPLINGMODE,
  );
  logoTex.hasAlpha = true;
  logoTex.wrapU = Texture.CLAMP_ADDRESSMODE;
  logoTex.wrapV = Texture.CLAMP_ADDRESSMODE;
  logoTex.anisotropicFilteringLevel = 4;

  const logoMat = new PBRMaterial('wallacePlayerCapLogoMat', scene);
  logoMat.metallic = 0.0;
  logoMat.roughness = 0.56;
  logoMat.specularIntensity = 0.22;
  logoMat.albedoColor = Color3.White();
  logoMat.albedoTexture = logoTex;
  logoMat.useAlphaFromAlbedoTexture = true;
  logoMat.transparencyMode = PBRMaterial.MATERIAL_ALPHATEST;
  logoMat.alphaCutOff = 0.24;
  logoMat.emissiveTexture = logoTex;
  logoMat.emissiveColor = new Color3(0.22, 0.22, 0.22);
  logoMat.environmentIntensity = 0.82;
  logoMat.zOffset = -1;

  // Build parametric meshes
  const crownOuter = buildCrownOuterMesh(scene);
  const innerLining = buildCrownInnerAndEyeletHoles(scene);
  const seamDetails = buildSeamAndEyeletRingsMesh(scene);
  const { topMesh: visorTop, underMesh: visorUnder } = buildPreCurvedVisorMeshes(scene);
  const accents = buildAccentHardwareMesh(scene);
  const backTag = buildBackWovenTagMesh(scene);
  const logoPatch = buildCurvedFrontLogoMesh(scene);

  const allMeshes: Mesh[] = [];
  const register = (m: Mesh, mat: PBRMaterial, castShadow: boolean) => {
    m.material = mat;
    m.isPickable = false;
    m.receiveShadows = true;
    m.parent = capRoot;
    if (castShadow && shadowGen) {
      shadowGen.addShadowCaster(m, false);
    }
    allMeshes.push(m);
  };

  register(crownOuter, crownMat, true);
  register(innerLining, innerMat, false);
  register(seamDetails, seamMat, false);
  register(visorTop, brimTopMat, true);
  register(visorUnder, underBrimMat, true);
  register(accents, brimAccentMat, true);
  register(backTag, backTagMat, false);
  register(logoPatch, logoMat, false);

  const updateAppearance = (
    crownCol: Color3,
    brimCol: Color3,
    roughness: number,
    envLift: number,
    capFill: number,
    overrides?: CapSkinOverrides,
  ) => {
    // Main crown fabric
    crownMat.albedoColor = crownCol;
    crownMat.roughness = roughness;
    crownMat.environmentIntensity = envLift;
    crownMat.emissiveColor = crownCol.scale(capFill);

    // Deeper contrast shade for the 6 meridian seams, arch piping & stitched eyelet rings
    const seamCol =
      overrides?.seamColor ?? new Color3(crownCol.r * 0.62, crownCol.g * 0.66, crownCol.b * 0.76);
    seamMat.albedoColor = seamCol;
    seamMat.roughness = Math.min(0.96, roughness + 0.12);
    seamMat.environmentIntensity = envLift * 0.85;
    seamMat.emissiveColor = seamCol.scale(capFill * 0.8);

    // Inner lining subtly harmonized with crown hue
    innerMat.albedoColor =
      overrides?.innerColor ??
      new Color3(
        0.04 + crownCol.r * 0.16,
        0.05 + crownCol.g * 0.18,
        0.08 + crownCol.b * 0.24,
      );

    // Visor top (bright orange / khaki / custom brim color + stitched DynamicTexture)
    brimTopMat.albedoColor = brimCol;
    brimTopMat.roughness = roughness;
    brimTopMat.environmentIntensity = envLift;
    brimTopMat.emissiveColor = brimCol.scale(capFill);

    // Under-brim & outer beveled rim (warm amber / caramel-tan contrast)
    const underCol =
      overrides?.underBrimColor ??
      new Color3(
        Math.min(1, brimCol.r * 0.86),
        Math.min(1, brimCol.g * 0.80),
        Math.min(1, brimCol.b * 0.68),
      );
    underBrimMat.albedoColor = underCol;
    underBrimMat.roughness = Math.min(0.95, roughness + 0.1);
    underBrimMat.environmentIntensity = envLift * 0.88;
    underBrimMat.emissiveColor = underCol.scale(capFill * 0.85);

    // Accent hardware (top squatchee button, snapback strap, clasp & 7 snap pins)
    brimAccentMat.albedoColor = brimCol;
    brimAccentMat.roughness = Math.max(0.45, roughness - 0.12);
    brimAccentMat.environmentIntensity = envLift * 1.04;
    brimAccentMat.emissiveColor = brimCol.scale(capFill * 1.05);

    // Keep white woven tag & front WALLACE CREEK emblem crisp and bright
    backTagMat.environmentIntensity = envLift * 0.92;
    backTagMat.emissiveColor = new Color3(capFill * 0.65, capFill * 0.65, capFill * 0.65);
    const logoTint = overrides?.logoTintColor ?? Color3.White();
    logoMat.albedoColor = logoTint;
    logoMat.environmentIntensity = envLift * 0.95;
    const logoGlow = Math.min(0.32, 0.16 + capFill * 0.9);
    logoMat.emissiveColor = new Color3(
      logoGlow * logoTint.r,
      logoGlow * logoTint.g,
      logoGlow * logoTint.b,
    );
  };

  return {
    updateAppearance,
    dispose: () => {
      for (const m of allMeshes) {
        if (!m.isDisposed()) m.dispose();
      }
      crownMat.dispose();
      seamMat.dispose();
      innerMat.dispose();
      brimTopMat.dispose();
      underBrimMat.dispose();
      brimAccentMat.dispose();
      backTagMat.dispose();
      logoMat.dispose();
      visorStitchTex.dispose();
      backTagTex.dispose();
      logoTex.dispose();
    },
  };
}
