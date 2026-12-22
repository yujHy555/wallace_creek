import {
  Color3,
  DynamicTexture,
  Effect,
  MeshBuilder,
  PBRMaterial,
  Scene,
  ShaderMaterial,
  ShadowGenerator,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import { CUP_RADIUS_M } from './golfPhysics';

const FLAG_CLOTH_VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform float uTime;
uniform float uWindSpeed;

varying vec2 vUv;
varying float vWaveCrease;

void main() {
  vec3 pos = position;
  // uv.x = 0 at flagpole sleeve (100% pinned!), uv.x = 1 at outer flag edge!
  float pinFactor = pow(clamp(uv.x, 0.0, 1.0), 1.5);
  float spd = max(0.4, uWindSpeed);
  // Realistic heavyweight tournament nylon wave speed & restrained amplitude (never exaggerated!)
  float freq = 1.9 + spd * 0.58;
  float amp = (0.014 + min(0.052, spd * 0.0082)) * pinFactor;

  float w1 = sin(uv.x * 4.2 - uTime * freq + uv.y * 0.75);
  float w2 = sin(uv.x * 8.0 - uTime * (freq * 1.38) - uv.y * 1.15) * 0.22;
  float wave = (w1 + w2) * amp;

  // Natural gentle gravity hang when wind is calm, straightening taut in a brisk breeze!
  float calmDroop = (1.0 - smoothstep(0.5, 4.2, uWindSpeed)) * 0.048 * pinFactor;
  pos.z += wave;
  pos.x -= abs(wave) * 0.14;
  pos.y -= calmDroop + abs(wave) * 0.08;

  vUv = uv;
  vWaveCrease = (w1 * 0.78 + w2 * 0.22) * pinFactor;
  gl_Position = worldViewProjection * vec4(pos, 1.0);
}
`;

const FLAG_CLOTH_FRAGMENT_SHADER = `
precision highp float;
uniform sampler2D uFlagTex;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uCameraPos;

varying vec2 vUv;
varying float vWaveCrease;

void main() {
  vec4 texCol = texture2D(uFlagTex, vUv);
  if (texCol.a < 0.15) discard;

  // Subtle realistic nylon cloth fold highlights & shadow creases synced to the gentle breeze ripples!
  float clothShade = clamp(0.95 + vWaveCrease * 0.14, 0.80, 1.10);
  vec3 col = texCol.rgb * clothShade;

  gl_FragColor = vec4(col, 1.0);
}
`;

export interface AnimatedFlagstickRig {
  root: TransformNode;
  setLift: (liftM: number) => void;
  update: (timeSec: number, windSpeedMs: number, windDirDeg: number, cameraPos?: Vector3) => void;
  dispose: () => void;
}

/**
 * Builds a brand-new, tournament-grade USGA/R&A Animated Flagstick, Live Wind-Waving Cloth Flag,
 * and Realistic Recessed Golf Cup with Matte-White Liner Sleeve!
 */
export function createAnimatedFlagstick(
  scene: Scene,
  pinPos: Vector3,
  holeNumber: number,
  shadowGen: ShadowGenerator | null,
): AnimatedFlagstickRig {
  const root = new TransformNode('wallaceAnimatedPinRoot', scene);
  root.position.copyFrom(pinPos);

  // === 1. REALISTIC RECESSED GOLF CUP (108mm USGA Standard!) ===
  const cupOuter = MeshBuilder.CreateCylinder(
    'wallaceCupLinerOuter',
    { diameter: CUP_RADIUS_M * 2.18, height: 0.014, tessellation: 28 },
    scene,
  );
  cupOuter.position.set(0, 0.005, 0);
  const linerMat = new PBRMaterial('wallaceCupLinerMat', scene);
  linerMat.albedoColor = Color3.FromHexString('#f2f5f0');
  linerMat.metallic = 0.0;
  linerMat.roughness = 0.55;
  cupOuter.material = linerMat;
  cupOuter.isPickable = false;
  cupOuter.parent = root;

  const cupHole = MeshBuilder.CreateCylinder(
    'wallaceCupHoleDeep',
    { diameter: CUP_RADIUS_M * 1.96, height: 0.018, tessellation: 28 },
    scene,
  );
  cupHole.position.set(0, 0.0065, 0);
  const darkCupMat = new StandardMaterial('wallaceCupInteriorMat', scene);
  darkCupMat.diffuseColor = new Color3(0.02, 0.03, 0.02);
  darkCupMat.emissiveColor = new Color3(0.01, 0.015, 0.01);
  darkCupMat.specularColor = Color3.Black();
  cupHole.material = darkCupMat;
  cupHole.isPickable = false;
  cupHole.parent = root;

  // === 2. TOURNAMENT STRIPED FIBERGLASS FLAGSTICK (2.28m real-world height, lifts smoothly on close putts!) ===
  const stickPivot = new TransformNode('wallaceFlagstickLiftPivot', scene);
  stickPivot.parent = root;

  const poleHeight = 2.28;
  const poleTex = new DynamicTexture('wallaceFlagPoleStripeTex', { width: 32, height: 256 }, scene, true);
  const pCtx = poleTex.getContext();
  // Crisp white tour fiberglass with classic gold & black tour bands!
  pCtx.fillStyle = '#f6f8fa';
  pCtx.fillRect(0, 0, 32, 256);
  pCtx.fillStyle = '#192942';
  for (let y = 24; y < 236; y += 52) {
    pCtx.fillRect(0, y, 32, 16);
  }
  pCtx.fillStyle = '#f0b92b';
  pCtx.fillRect(0, 238, 32, 18);
  poleTex.update();

  const poleMat = new PBRMaterial('wallaceFlagPoleMat', scene);
  poleMat.albedoTexture = poleTex;
  poleMat.metallic = 0.15;
  poleMat.roughness = 0.28;
  poleMat.clearCoat.isEnabled = true;
  poleMat.clearCoat.intensity = 0.65;

  const pole = MeshBuilder.CreateCylinder(
    'wallaceFlagPole',
    { height: poleHeight, diameterTop: 0.02, diameterBottom: 0.028, tessellation: 12 },
    scene,
  );
  pole.position.set(0, poleHeight * 0.5, 0);
  pole.material = poleMat;
  pole.isPickable = false;
  pole.parent = stickPivot;

  // Gleaming brass-gold top finial cap
  const finialMat = new PBRMaterial('wallaceFlagFinialMat', scene);
  finialMat.albedoColor = Color3.FromHexString('#ffd454');
  finialMat.metallic = 0.85;
  finialMat.roughness = 0.18;

  const finial = MeshBuilder.CreateSphere('wallaceFlagFinial', { diameter: 0.062, segments: 12 }, scene);
  finial.position.set(0, poleHeight + 0.024, 0);
  finial.material = finialMat;
  finial.isPickable = false;
  finial.parent = stickPivot;

  // === 3. LIVE WIND-WAVING TOUR CLOTH FLAG (Rotates into exact live wind direction!) ===
  const flagPivot = new TransformNode('wallaceFlagWindPivot', scene);
  flagPivot.position.set(0, poleHeight - 0.24, 0);
  flagPivot.parent = stickPivot;

  // High-resolution crisp tournament flag graphic (rich crimson + golden border + crisp Hole Number!)
  const flagTex = new DynamicTexture('wallaceTourFlagTex', { width: 512, height: 320 }, scene, true);
  const fCtx = flagTex.getContext() as unknown as CanvasRenderingContext2D;
  fCtx.clearRect(0, 0, 512, 320);

  // Sleek tapered championship golf flag shape with crisp golden trim
  const grad = fCtx.createLinearGradient(0, 0, 512, 320);
  grad.addColorStop(0, '#e32b2b');
  grad.addColorStop(0.55, '#c91b22');
  grad.addColorStop(1, '#a6141b');

  fCtx.beginPath();
  fCtx.moveTo(0, 12);
  fCtx.lineTo(498, 44);
  fCtx.lineTo(468, 160);
  fCtx.lineTo(498, 276);
  fCtx.lineTo(0, 308);
  fCtx.closePath();
  fCtx.fillStyle = grad;
  fCtx.fill();

  // Crisp gold tournament outline border
  fCtx.lineWidth = 14;
  fCtx.strokeStyle = '#ffd954';
  fCtx.stroke();

  // White sleeve reinforcement bar along the flagpole edge
  fCtx.fillStyle = '#fff5dc';
  fCtx.fillRect(0, 14, 24, 292);

  // Crisp white-and-gold circular emblem with Hole Number!
  fCtx.beginPath();
  fCtx.arc(215, 160, 82, 0, Math.PI * 2);
  fCtx.fillStyle = 'rgba(255, 248, 224, 0.96)';
  fCtx.fill();
  fCtx.lineWidth = 8;
  fCtx.strokeStyle = '#ffd954';
  fCtx.stroke();

  fCtx.fillStyle = '#182b52';
  fCtx.font = '900 112px sans-serif';
  fCtx.textAlign = 'center';
  fCtx.textBaseline = 'middle';
  fCtx.fillText(String(holeNumber), 215, 166);

  flagTex.hasAlpha = true;
  flagTex.update();

  if (!Effect.ShadersStore['wallaceFlagClothVertexShader']) {
    Effect.ShadersStore['wallaceFlagClothVertexShader'] = FLAG_CLOTH_VERTEX_SHADER;
    Effect.ShadersStore['wallaceFlagClothFragmentShader'] = FLAG_CLOTH_FRAGMENT_SHADER;
  }

  const flagMat = new ShaderMaterial(
    'wallaceAnimatedFlagClothMat',
    scene,
    { vertex: 'wallaceFlagCloth', fragment: 'wallaceFlagCloth' },
    {
      attributes: ['position', 'uv'],
      uniforms: ['world', 'worldViewProjection', 'uTime', 'uWindSpeed'],
      samplers: ['uFlagTex'],
      needAlphaBlending: false,
    },
  );
  flagMat.setTexture('uFlagTex', flagTex);
  flagMat.setFloat('uTime', 0);
  flagMat.setFloat('uWindSpeed', 2.5);
  flagMat.backFaceCulling = false;

  // Subdivided vertical flag cloth (0.64m long x 0.42m tall) pinned cleanly at x = 0 along the flagpole!
  const flagWidth = 0.68;
  const flagHeight = 0.42;
  const flagCloth = MeshBuilder.CreateGround(
    'wallaceAnimatedFlagCloth',
    { width: flagWidth, height: flagHeight, subdivisionsX: 18, subdivisionsY: 6 },
    scene,
  );
  // Stand ground plane vertically so local +X is outward from pole (uv.x 0->1) and local +Y is up!
  flagCloth.rotation.x = -Math.PI / 2;
  flagCloth.position.set(flagWidth * 0.5 + 0.012, 0, 0);
  flagCloth.material = flagMat;
  flagCloth.isPickable = false;
  flagCloth.parent = flagPivot;
  void shadowGen;

  let currentLift = 0;
  let targetLift = 0;

  return {
    root,
    setLift: (liftM: number) => {
      targetLift = liftM;
    },
    update: (timeSec: number, windSpeedMs: number, windDirDeg: number, cameraPos?: Vector3) => {
      if (!Number.isFinite(timeSec)) return;
      const safeWind = Number.isFinite(windSpeedMs) ? Math.max(0, Math.min(25, windSpeedMs)) : 2.0;
      flagMat.setFloat('uTime', timeSec);
      flagMat.setFloat('uWindSpeed', safeWind);
      const gentleWander = Math.sin(timeSec * 0.85) * 0.055;
      if (cameraPos) {
        // Always orient the flag cloth's full front face (-Z) squarely toward the camera
        // so the full crimson pennant & hole number stay 100% readable from every angle!
        const dx = cameraPos.x - root.position.x;
        const dz = cameraPos.z - root.position.z;
        if (dx * dx + dz * dz > 1e-4) {
          flagPivot.rotation.y = Math.atan2(-dx, -dz) + gentleWander;
        }
      } else {
        const wRad = (windDirDeg * Math.PI) / 180;
        const wx = Math.sin(wRad);
        const wz = Math.cos(wRad);
        flagPivot.rotation.y = Math.atan2(-wz, wx) + gentleWander;
      }

      // Snappy pull-out when a putt heads into the cup, smooth calm re-insertion right back into the hole!
      const liftLerp = targetLift > currentLift ? 0.24 : 0.14;
      currentLift += (targetLift - currentLift) * liftLerp;
      stickPivot.position.y = currentLift;
    },
    dispose: () => {
      flagCloth.dispose();
      flagMat.dispose();
      flagTex.dispose();
      finial.dispose();
      finialMat.dispose();
      pole.dispose();
      poleMat.dispose();
      poleTex.dispose();
      cupHole.dispose();
      darkCupMat.dispose();
      cupOuter.dispose();
      linerMat.dispose();
      flagPivot.dispose();
      stickPivot.dispose();
      root.dispose();
    },
  };
}
