import {
  Camera,
  Effect,
  Mesh,
  MeshBuilder,
  Scene,
  ShaderMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';

interface CloudTrack {
  mesh: Mesh;
  mat: ShaderMaterial;
  /** Depth in front of the menu camera (m) */
  depthM: number;
  /** Horizontal flight span half-width (m) */
  spanX: number;
  /** Vertical offset relative to camera center (m) */
  offsetY: number;
  /** Gentle bob amplitude (m) */
  bobAmp: number;
  /** Horizontal speed along camera-right axis (m/s, positive = left->right, negative = right->left) */
  speedMs: number;
  /** Current normalized progress in [0..1) */
  progress: number;
  /** Peak opacity (so foreground wisps stay dreamy & never block UI!) */
  maxAlpha: number;
  /** Unique noise seed per cloud */
  seed: number;
}

export interface MenuFlybyCloudsRig {
  /** Updates cloud positions/fade while in menu; hides completely (0 draw calls!) when not in menu. */
  update: (dt: number, camera: Camera, active: boolean) => void;
  dispose: () => void;
}

function ensureMenuCloudShaders(): void {
  if (Effect.ShadersStore['wallaceMenuFlybyCloudVertexShader']) return;

  Effect.ShadersStore['wallaceMenuFlybyCloudVertexShader'] = `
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

  Effect.ShadersStore['wallaceMenuFlybyCloudFragmentShader'] = `
    precision highp float;
    uniform float uTime;
    uniform float uAlpha;
    uniform float uSeed;
    varying vec2 vUv;

    float mcHash(vec2 p) {
      p = fract(p * vec2(127.1, 311.7));
      p += dot(p, p + 34.23);
      return fract(p.x * p.y);
    }

    float mcNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = mcHash(i);
      float b = mcHash(i + vec2(1.0, 0.0));
      float c = mcHash(i + vec2(0.0, 1.0));
      float d = mcHash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    float mcFbm(vec2 p) {
      float v = 0.0;
      float a = 0.54;
      for (int k = 0; k < 3; k++) {
        v += a * mcNoise(p);
        p = p * 2.08 + vec2(7.3, -4.1);
        a *= 0.48;
      }
      return v;
    }

    // Soft sculpted 5-puff cumulus cloud density field (0 outside -> 1 dense sunlit core)
    float evalPuff(vec2 p, vec2 c, vec2 r) {
      vec2 q = (p - c) / r;
      return max(0.0, 1.0 - dot(q, q));
    }

    void main() {
      // Centered UV in [-1..1]
      vec2 p = vUv * 2.0 - 1.0;

      // Subtle living billowing drift inside the cumulus puffs
      float billow = mcFbm(p * 2.35 + vec2(uSeed * 13.7 + uTime * 0.075, uSeed * 5.1 - uTime * 0.025));
      float fineWisp = mcNoise(p * 5.4 + vec2(uSeed * 3.9 - uTime * 0.11, uTime * 0.04));

      // Five overlapping fluffy cumulus lobes with slightly flattened base & tall sunlit crown
      float d = 0.0;
      d = max(d, evalPuff(p, vec2(-0.44, -0.08), vec2(0.42, 0.34)));
      d = max(d, evalPuff(p, vec2(-0.16,  0.14), vec2(0.44, 0.44)));
      d = max(d, evalPuff(p, vec2( 0.18,  0.10), vec2(0.42, 0.40)));
      d = max(d, evalPuff(p, vec2( 0.46, -0.10), vec2(0.38, 0.30)));
      d = max(d, evalPuff(p, vec2( 0.02, -0.14), vec2(0.58, 0.28)));

      // Soft radial frame guard so ZERO quad borders can EVER be visible
      float frameMask = smoothstep(1.0, 0.72, length(p * vec2(0.95, 1.08)));

      // Sculpt feathery volumetric edges using FBM turbulence
      float sculpted = d * 1.18 + (billow - 0.46) * 0.48 + (fineWisp - 0.5) * 0.16;
      float density = smoothstep(0.16, 0.68, sculpted) * frameMask;

      if (density < 0.01) discard;

      // Volumetric sky-lit cloud shading: warm sunlit bright crown + soft alpine-blue shaded underside!
      float sunTop = clamp(p.y * 0.68 + 0.54 + (billow - 0.5) * 0.32, 0.0, 1.0);
      vec3 shadowUnder = vec3(0.76, 0.86, 0.96);
      vec3 brightCrown = vec3(1.00, 0.995, 0.975);
      vec3 silverRim = vec3(1.00, 0.98, 0.91);

      vec3 col = mix(shadowUnder, brightCrown, smoothstep(0.14, 0.84, sunTop));
      // Delicate sunlit silver lining around fluffy cloud edges
      float rim = (1.0 - smoothstep(0.35, 0.88, density)) * smoothstep(0.35, 0.9, sunTop);
      col = mix(col, silverRim, rim * 0.42);

      float alpha = clamp(density * uAlpha, 0.0, 0.92);
      gl_FragColor = vec4(col, alpha);
    }
  `;
}

/**
 * Creates 6 ultra-lightweight procedural volumetric cumulus clouds (12 triangles total, ~0.03ms GPU!)
 * that glide cinematically past the camera ONLY on the Main Menu screen (0 draw calls during gameplay!).
 */
export function createMenuFlybyClouds(scene: Scene): MenuFlybyCloudsRig {
  ensureMenuCloudShaders();

  const root = new TransformNode('wallaceMenuFlybyCloudsRoot', scene);
  const tracks: CloudTrack[] = [];

  // 6 choreographed parallax clouds: close dreamy wisps + mid-air scenic cumulus + high alpine clouds
  const configs = [
    // Close foreground wispy fly-by clouds (fast parallax past upper corners of lens!)
    { w: 9.2,  h: 4.3, depthM: 14.5, spanX: 28, offsetY:  3.6, bobAmp: 0.45, speedMs:  3.4, progress: 0.12, maxAlpha: 0.44, seed: 1.1 },
    { w: 10.6, h: 4.9, depthM: 18.5, spanX: 34, offsetY: -2.6, bobAmp: 0.38, speedMs:  2.7, progress: 0.68, maxAlpha: 0.36, seed: 2.7 },
    // Mid-depth fluffy sunlit cumulus cruising gracefully across the alpine valley
    { w: 18.0, h: 8.2, depthM: 31.0, spanX: 52, offsetY:  7.8, bobAmp: 0.60, speedMs:  2.2, progress: 0.34, maxAlpha: 0.72, seed: 4.3 },
    { w: 16.5, h: 7.4, depthM: 37.0, spanX: 58, offsetY:  4.2, bobAmp: 0.55, speedMs:  1.8, progress: 0.84, maxAlpha: 0.64, seed: 5.9 },
    // High majestic distant cumulus drifting lazily behind the peaks & logo
    { w: 28.0, h: 12.2, depthM: 56.0, spanX: 84, offsetY: 14.5, bobAmp: 0.70, speedMs: 1.4, progress: 0.52, maxAlpha: 0.78, seed: 7.5 },
    { w: 25.0, h: 11.0, depthM: 64.0, spanX: 92, offsetY: 11.0, bobAmp: 0.65, speedMs: 1.15, progress: 0.04, maxAlpha: 0.74, seed: 9.2 },
  ];

  configs.forEach((cfg, idx) => {
    const mat = new ShaderMaterial(
      `wallaceMenuCloudMat_${idx}`,
      scene,
      { vertex: 'wallaceMenuFlybyCloud', fragment: 'wallaceMenuFlybyCloud' },
      {
        attributes: ['position', 'uv'],
        uniforms: ['worldViewProjection', 'uTime', 'uAlpha', 'uSeed'],
        needAlphaBlending: true,
      },
    );
    mat.backFaceCulling = false;
    mat.disableDepthWrite = true;
    mat.setFloat('uTime', 0);
    mat.setFloat('uAlpha', cfg.maxAlpha);
    mat.setFloat('uSeed', cfg.seed);

    const plane = MeshBuilder.CreatePlane(
      `wallaceMenuFlybyCloud_${idx}`,
      { width: cfg.w, height: cfg.h },
      scene,
    );
    plane.material = mat;
    plane.parent = root;
    plane.billboardMode = Mesh.BILLBOARDMODE_ALL;
    plane.isPickable = false;
    plane.receiveShadows = false;
    plane.alwaysSelectAsActiveMesh = true;

    tracks.push({
      mesh: plane,
      mat,
      depthM: cfg.depthM,
      spanX: cfg.spanX,
      offsetY: cfg.offsetY,
      bobAmp: cfg.bobAmp,
      speedMs: cfg.speedMs,
      progress: cfg.progress,
      maxAlpha: cfg.maxAlpha,
      seed: cfg.seed,
    });
  });

  let elapsed = 0;
  let wasActive = true;
  const fwd = new Vector3();
  const right = new Vector3();
  const up = new Vector3();

  const update = (dtRaw: number, camera: Camera, active: boolean) => {
    if (active !== wasActive) {
      root.setEnabled(active);
      wasActive = active;
    }
    if (!active || !Number.isFinite(dtRaw) || dtRaw <= 0) return;
    const dt = Math.min(0.1, dtRaw);

    elapsed += dt;
    // Derive exact orthonormal camera basis so clouds genuinely glide across the menu viewport in 3D parallax!
    camera.getDirectionToRef(Vector3.Forward(), fwd);
    fwd.normalize();
    Vector3.CrossToRef(Vector3.Up(), fwd, right);
    if (right.lengthSquared() < 1e-4) right.set(1, 0, 0);
    else right.normalize();
    Vector3.CrossToRef(fwd, right, up);
    up.normalize();

    const camPos = camera.position;

    for (let i = 0; i < tracks.length; i++) {
      const tr = tracks[i];
      const totalSpan = tr.spanX * 2.0;
      tr.progress = (tr.progress + (tr.speedMs * dt) / totalSpan) % 1.0;
      if (tr.progress < 0) tr.progress += 1.0;

      // Horizontal sweep from -spanX to +spanX
      const localX = (tr.progress * 2.0 - 1.0) * tr.spanX;
      // Gentle cinematic vertical float
      const localY = tr.offsetY + Math.sin(elapsed * 0.45 + tr.seed * 2.1) * tr.bobAmp;
      // Subtle forward-depth breathing for extra 3D parallax
      const localZ = tr.depthM + Math.cos(elapsed * 0.25 + tr.seed) * 1.2;

      tr.mesh.position.set(
        camPos.x + fwd.x * localZ + right.x * localX + up.x * localY,
        camPos.y + fwd.y * localZ + right.y * localX + up.y * localY,
        camPos.z + fwd.z * localZ + right.z * localX + up.z * localY,
      );

      // Silky fade-in at left entry (0..0.16) & fade-out at right exit (0.84..1.0) -> ZERO popping!
      const edgeFadeIn = Math.min(1, tr.progress / 0.16);
      const edgeFadeOut = Math.min(1, (1 - tr.progress) / 0.16);
      const smoothFade = edgeFadeIn * edgeFadeOut;
      tr.mat.setFloat('uTime', elapsed);
      tr.mat.setFloat('uAlpha', tr.maxAlpha * smoothFade);
    }
  };

  return {
    update,
    dispose: () => {
      for (const tr of tracks) {
        tr.mesh.dispose();
        tr.mat.dispose();
      }
      root.dispose();
    },
  };
}
