import {
  Matrix,
  Mesh,
  Quaternion,
  Scene,
  ShaderMaterial,
  Effect,
  Vector3,
  VertexData,
} from '@babylonjs/core';

export interface DistantBirdFlocksRig {
  update: (dt: number, cameraPos: Vector3) => void;
  dispose: () => void;
}

function ensureBirdFlockShaders(): void {
  if (Effect.ShadersStore['wallaceDistantBirdVertexShader']) return;

  Effect.ShadersStore['wallaceDistantBirdVertexShader'] = `
    precision highp float;
    attribute vec3 position;
    attribute vec2 uv;
    attribute vec4 world0;
    attribute vec4 world1;
    attribute vec4 world2;
    attribute vec4 world3;
    uniform mat4 viewProjection;
    uniform float uTime;
    varying vec2 vUv;
    varying float vFlapLight;

    void main() {
      mat4 instWorld = mat4(world0, world1, world2, world3);
      vec3 instPos = instWorld[3].xyz;
      float phase = fract(sin(dot(instPos.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.28318;
      // Smooth alternating coastal gull cadence: 4 graceful wingbeats -> brief serene soar glide!
      float glideCycle = sin(uTime * 0.55 + phase * 1.7);
      float flapStrength = smoothstep(-0.35, 0.45, glideCycle);
      float beat = sin(uTime * 7.2 + phase);

      // uv.x = normalized wing span from spine (0.0) to wingtip (1.0)
      float span = uv.x;
      vec3 p = position;
      // Natural gull dihedral + hinged outer-wing flexion on upstroke/downstroke
      float dihedral = 0.08 * span;
      float flapY = (beat * 0.42 * span * span + dihedral) * (0.28 + 0.72 * flapStrength);
      float flapIn = -abs(beat) * 0.08 * span * flapStrength;
      p.y += flapY;
      p.x *= (1.0 + flapIn);

      vUv = uv;
      vFlapLight = clamp(0.55 + 0.45 * beat * span, 0.25, 1.0);
      vec4 worldPos = instWorld * vec4(p, 1.0);
      gl_Position = viewProjection * worldPos;
    }
  `;

  Effect.ShadersStore['wallaceDistantBirdFragmentShader'] = `
    precision highp float;
    varying vec2 vUv;
    varying float vFlapLight;

    void main() {
      // Crisp sunlit white coastal gull plumage with subtle slate-charcoal wingtips (reads cleanly on BOTH blue sky & clouds!)
      vec3 bodyCol = vec3(0.95, 0.97, 1.00);
      vec3 wingTipCol = vec3(0.24, 0.30, 0.38);
      float tipMask = smoothstep(0.68, 0.96, vUv.x);
      vec3 col = mix(bodyCol, wingTipCol, tipMask * 0.78);
      // Slight sunlit upper/lower contrast so distant silhouettes pop delicately
      col *= (0.82 + 0.22 * vFlapLight);
      gl_FragColor = vec4(col, 0.94);
    }
  `;
}

/**
 * Builds a sleek 10-triangle stylized coastal gull silhouette (local +Z = forward beak, ±X = swept wings, +Y = up).
 * uv.x stores 0..1 distance from spine to wingtip so the GPU vertex shader flaps wings effortlessly!
 */
function createStylizedGullMesh(scene: Scene): Mesh {
  // Vertices (scale ~1.0m wingspan unit — scaled ~1.65x..2.15x at 140-240m distance for crisp sky readability)
  const positions = [
    // Center fuselage spine (beak -> chest -> tail)
    0.0,  0.02,  0.42, // 0: beak
    0.0,  0.04,  0.10, // 1: chest/shoulder center
    0.0,  0.01, -0.34, // 2: tail tip
    // Right wing (inner elbow -> outer wingtip -> trailing edge)
    0.34, 0.05,  0.06, // 3: R elbow
    0.86, 0.02, -0.14, // 4: R wingtip
    0.30, 0.02, -0.14, // 5: R trailing inner
    // Left wing (mirror)
   -0.34, 0.05,  0.06, // 6: L elbow
   -0.86, 0.02, -0.14, // 7: L wingtip
   -0.30, 0.02, -0.14, // 8: L trailing inner
    // Slight tail fan
    0.11, 0.01, -0.38, // 9: R tail corner
   -0.11, 0.01, -0.38, // 10: L tail corner
  ];

  // uv.x = span factor (0 at spine, 0.45 at elbow, 1.0 at wingtip)
  const uvs = [
    0.0, 1.0,
    0.0, 0.5,
    0.0, 0.0,
    0.45, 0.6,
    1.0, 0.3,
    0.42, 0.2,
    0.45, 0.6,
    1.0, 0.3,
    0.42, 0.2,
    0.15, 0.0,
    0.15, 0.0,
  ];

  const indices = [
    // Right inner wing
    0, 1, 3,
    1, 5, 3,
    1, 2, 5,
    // Right outer wing
    3, 5, 4,
    // Left inner wing
    0, 6, 1,
    1, 6, 8,
    1, 8, 2,
    // Left outer wing
    6, 7, 8,
    // Tail fan
    2, 9, 5,
    2, 8, 10,
  ];

  const mesh = new Mesh('wallaceDistantBirdFlocks', scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.uvs = uvs;
  vd.indices = indices;
  vd.applyToMesh(mesh);
  return mesh;
}

interface BirdSlot {
  flockIdx: number;
  /** Offset behind flock leader (m) */
  backOffset: number;
  /** Offset sideways from flock leader (m) */
  sideOffset: number;
  /** Vertical offset (m) */
  altOffset: number;
  /** Slight personal weave phase */
  weavePhase: number;
  /** Individual wingspan scale */
  scale: number;
}

interface FlockPath {
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  baseAltY: number;
  angularSpeed: number;
  angle: number;
  dirSign: 1 | -1;
  altWaveAmp: number;
}

/**
 * Spawns 2 serene distant V-formation seabird flocks (16 gulls total in ONE single GPU ThinInstance draw call!)
 * orbiting high over the distant sea & mountain bay — strictly keeping >= 95m away from the camera at ALL times!
 */
export function createDistantBirdFlocks(
  scene: Scene,
  teePos: Vector3,
  pinPos: Vector3,
  waterLevelY: number,
  isMobile: boolean,
): DistantBirdFlocksRig {
  ensureBirdFlockShaders();

  const mat = new ShaderMaterial(
    'wallaceDistantBirdFlockMat',
    scene,
    { vertex: 'wallaceDistantBird', fragment: 'wallaceDistantBird' },
    {
      attributes: ['position', 'uv', 'world0', 'world1', 'world2', 'world3'],
      uniforms: ['viewProjection', 'uTime'],
      needAlphaBlending: true,
    },
  );
  mat.backFaceCulling = false;
  mat.setFloat('uTime', 0);

  const mesh = createStylizedGullMesh(scene);
  mesh.material = mat;
  mesh.isPickable = false;
  mesh.receiveShadows = false;
  mesh.alwaysSelectAsActiveMesh = true;
  mesh.doNotSyncBoundingInfo = true;

  // Center the distant flocks out past the island green over the open sea bay & distant peaks
  const toPin = new Vector3(pinPos.x - teePos.x, 0, pinPos.z - teePos.z);
  const fwd = toPin.lengthSquared() > 1 ? toPin.normalize() : new Vector3(0, 0, -1);
  const bayCenter = pinPos.add(fwd.scale(48));

  const flocks: FlockPath[] = [
    // Flock 1: Scenic 9-bird V-formation gliding gracefully across the upper sky behind the island green!
    {
      centerX: bayCenter.x,
      centerZ: bayCenter.z,
      radiusX: 150,
      radiusZ: 118,
      baseAltY: Math.max(teePos.y, waterLevelY + 34) + 26,
      angularSpeed: 0.068,
      angle: 0.35,
      dirSign: 1,
      altWaveAmp: 4.5,
    },
    // Flock 2: Secondary distant 7-bird V-echelon soaring higher near the snow-capped sea mountains!
    {
      centerX: bayCenter.x + fwd.x * 42,
      centerZ: bayCenter.z + fwd.z * 42,
      radiusX: 215,
      radiusZ: 162,
      baseAltY: Math.max(teePos.y, waterLevelY + 46) + 38,
      angularSpeed: 0.052,
      angle: 3.45,
      dirSign: -1,
      altWaveAmp: 6.0,
    },
  ];

  // Build crisp asymmetric natural V-formations (leader at apex, trailing arms swept gracefully behind!)
  const birds: BirdSlot[] = [];
  const f1Count = isMobile ? 7 : 9;
  for (let i = 0; i < f1Count; i++) {
    const rank = Math.ceil(i / 2);
    const side = i === 0 ? 0 : i % 2 === 1 ? 1 : -1;
    birds.push({
      flockIdx: 0,
      backOffset: rank * 3.8 + (i % 3) * 0.45,
      sideOffset: side * (rank * 3.4 + (i % 2) * 0.4),
      altOffset: (rank % 2 === 0 ? 0.65 : -0.55) + rank * 0.22,
      weavePhase: i * 1.37,
      scale: 1.75 + (i === 0 ? 0.25 : (i % 3) * 0.14),
    });
  }
  const f2Count = isMobile ? 5 : 7;
  for (let i = 0; i < f2Count; i++) {
    const rank = Math.ceil(i / 2);
    const side = i === 0 ? 0 : i % 2 === 1 ? 1 : -1;
    birds.push({
      flockIdx: 1,
      backOffset: rank * 4.4 + (i % 3) * 0.55,
      sideOffset: side * (rank * 3.9 + 0.3),
      altOffset: (rank % 2 === 0 ? 0.8 : -0.7),
      weavePhase: i * 1.91 + 2.4,
      scale: 2.05 + (i % 3) * 0.16,
    });
  }

  const totalBirds = birds.length;
  const matrices = new Float32Array(totalBirds * 16);
  const scratchScale = new Vector3();
  const scratchPos = new Vector3();
  const scratchRot = new Quaternion();
  const scratchMat = new Matrix();

  let elapsed = 0;
  let bufferBound = false;

  const update = (dtRaw: number, cameraPos: Vector3) => {
    if (!Number.isFinite(dtRaw) || dtRaw <= 0) return;
    const dt = Math.min(0.1, dtRaw);
    elapsed += dt;
    mat.setFloat('uTime', elapsed);

    // Advance each flock leader along its wide distant sea-bay ellipse with strict >= 95m camera keep-out!
    const leaderPositions: Array<{ x: number; y: number; z: number; fx: number; fz: number; rx: number; rz: number; bank: number }> = [];
    for (let f = 0; f < flocks.length; f++) {
      const fl = flocks[f];
      fl.angle = (fl.angle + fl.angularSpeed * fl.dirSign * dt) % (Math.PI * 2);

      const cosA = Math.cos(fl.angle);
      const sinA = Math.sin(fl.angle);
      let lx = fl.centerX + cosA * fl.radiusX;
      let lz = fl.centerZ + sinA * fl.radiusZ;
      const ly = fl.baseAltY + Math.sin(fl.angle * 2.0 + f * 1.7) * fl.altWaveAmp;

      // Tangent heading along the ellipse
      let fx = -sinA * fl.radiusX * fl.dirSign;
      let fz = cosA * fl.radiusZ * fl.dirSign;
      const fLen = Math.hypot(fx, fz) || 1;
      fx /= fLen;
      fz /= fLen;

      // Hard camera keep-out guard: NEVER allow any flock within 95m horizontally of the camera!
      const dCamX = lx - cameraPos.x;
      const dCamZ = lz - cameraPos.z;
      const dCam = Math.hypot(dCamX, dCamZ);
      const minSafeDist = 98;
      if (dCam < minSafeDist) {
        const pushScale = dCam > 0.1 ? minSafeDist / dCam : 1;
        lx = cameraPos.x + (dCam > 0.1 ? dCamX * pushScale : minSafeDist);
        lz = cameraPos.z + (dCam > 0.1 ? dCamZ * pushScale : 0);
      }

      // Left-handed right vector: Up × Forward = (fz, 0, -fx)
      const rx = fz;
      const rz = -fx;
      const bank = fl.dirSign * 0.24; // Subtle graceful banking into the wide turn
      leaderPositions.push({ x: lx, y: ly, z: lz, fx, fz, rx, rz, bank });
    }

    for (let i = 0; i < totalBirds; i++) {
      const b = birds[i];
      const lp = leaderPositions[b.flockIdx];
      const weaveSide = Math.sin(elapsed * 0.75 + b.weavePhase) * 0.85;
      const weaveY = Math.cos(elapsed * 0.95 + b.weavePhase) * 0.55;

      const bx = lp.x - lp.fx * b.backOffset + lp.rx * (b.sideOffset + weaveSide);
      const by = lp.y + b.altOffset + weaveY;
      const bz = lp.z - lp.fz * b.backOffset + lp.rz * (b.sideOffset + weaveSide);

      const yaw = Math.atan2(lp.fx, lp.fz);
      const pitch = Math.sin(elapsed * 0.8 + b.weavePhase) * 0.06;
      const roll = lp.bank + Math.sin(elapsed * 0.75 + b.weavePhase) * 0.08;

      scratchScale.set(b.scale, b.scale, b.scale);
      Quaternion.RotationYawPitchRollToRef(yaw, pitch, roll, scratchRot);
      scratchPos.set(bx, by, bz);
      Matrix.ComposeToRef(scratchScale, scratchRot, scratchPos, scratchMat);
      scratchMat.copyToArray(matrices, i * 16);
    }

    if (!bufferBound) {
      // Allocate the GPU matrix VertexBuffer ONCE — never destroy/recreate buffers per frame!
      mesh.thinInstanceSetBuffer('matrix', matrices, 16, false);
      bufferBound = true;
    } else {
      // In-place GPU buffer sub-data update (zero gl.deleteBuffer/gl.createBuffer/VAO churn!)
      mesh.thinInstanceBufferUpdated('matrix');
    }
  };

  // Seed initial matrices immediately so frame 0 renders cleanly
  update(0.016, teePos);

  return {
    update,
    dispose: () => {
      mesh.dispose();
      mat.dispose();
    },
  };
}
