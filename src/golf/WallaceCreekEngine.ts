import {
  AbstractMesh,
  AnimationGroup,
  CascadedShadowGenerator,
  Color3,
  Color4,
  DefaultRenderingPipeline,
  DirectionalLight,
  DynamicTexture,
  Engine,
  FreeCamera,
  HDRCubeTexture,
  HemisphericLight,
  ImageProcessingConfiguration,
  LinesMesh,
  Mesh,
  MeshBuilder,
  PBRMaterial,
  Ray,
  Scene,
  SceneLoader,
  StandardMaterial,
  TransformNode,
  Vector3,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { PGA_TOUR_CLUBS, recommendClubIndex, type GolfClub, type ShotShapeMode } from './clubs';
import {
  classifyMaterialToSurface,
  SURFACE_PHYSICS,
  WALLACE_CREEK_COURSE,
  type HoleDefinition,
  type SurfaceType,
} from './courseManifest';
import { golfAudio } from './golfAudio';
import {
  BALL_RADIUS_M,
  CUP_RADIUS_M,
  createIdleBallState,
  launchGolfBall,
  predictShotLanding,
  stepGolfBall,
  type BallSimState,
  type TerrainSample,
} from './golfPhysics';
import { GreenBreakGrid } from './greenGrid';

export type GamePhase =
  | 'loading'
  | 'menu'
  | 'flyover'
  | 'setup_club'
  | 'setup_direction'
  | 'setup_height'
  | 'aiming'
  | 'backswing'
  | 'accuracy'
  | 'downswing'
  | 'flight'
  | 'settling'
  | 'holed';

export type CameraMode = 'address' | 'scout' | 'putting';

export interface LightingSettings {
  sunAzimuthDeg: number;
  sunElevationDeg: number;
  sunIntensity: number;
  hdriIntensity: number;
  exposure: number;
}

export interface MinimapData {
  gridSize: number;
  cells: SurfaceType[];
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  teePos: { x: number; z: number };
  pinPos: { x: number; z: number };
}

export interface ShotResultBanner {
  title: string;
  subtitle: string;
  accent: 'gold' | 'green' | 'cyan' | 'red';
}

export interface GameHudSnapshot {
  phase: GamePhase;
  loadProgress: number;
  loadMessage: string;
  hole: HoleDefinition;
  holeDistanceM: number;
  strokeNumber: number;
  distanceToPinM: number;
  elevationDeltaM: number;
  playsLikeM: number;
  lie: SurfaceType;
  lieLabel: string;
  clubIndex: number;
  club: GolfClub;
  shotShape: ShotShapeMode;
  /** Continuous height arrow offset in degrees (-5..+6) */
  launchHeightDeltaDeg: number;
  windSpeedMs: number;
  windDirDeg: number;
  /** Wind arrow angle relative to current camera/aim direction (degrees, 0 = tailwind straight up) */
  windRelativeDeg: number;
  /** Swing meter state */
  meterPower01: number;
  meterLockedPower01: number | null;
  meterAccuracyPos: number; // -1 .. +1 (0 = dead center sweet spot)
  meterLockedAccuracy: number | null;
  lastShotQuality: string | null;
  lastCarryM: number;
  lastTotalM: number;
  lastApexM: number;
  cameraMode: CameraMode;
  greenGridVisible: boolean;
  muted: boolean;
  lighting: LightingSettings;
  minimap: MinimapData | null;
  ballXZ: { x: number; z: number };
  aimDirXZ: { x: number; z: number };
  predictedLandingXZ: { x: number; z: number };
  predictedCarryM: number;
  banner: ShotResultBanner | null;
  scoreLabel: string | null;
  fps: number;
}

// Mixamo golf swing key timestamps inside the 7.375s animation clip
const MIXAMO_TOTAL_SEC = 7.375;
const MIXAMO_T_ADDRESS = 0.02;
const MIXAMO_T_BACKSWING_MAX = 1.12;
const MIXAMO_T_IMPACT = 1.46;
const MIXAMO_T_FINISH_MAX = 2.96;

interface PickableSurfaceMesh {
  mesh: AbstractMesh;
  surface: SurfaceType;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export class WallaceCreekEngine {
  private canvas: HTMLCanvasElement;
  private engine: Engine;
  private scene: Scene;
  private camera: FreeCamera;
  private onHudUpdate: (snap: GameHudSnapshot) => void;

  // Lighting & post-processing
  private sunLight!: DirectionalLight;
  private hemiLight!: HemisphericLight;
  private shadowGen: CascadedShadowGenerator | null = null;
  private hdrTex: HDRCubeTexture | null = null;
  private hdrReadyPromise: Promise<void> = Promise.resolve();
  private skybox: Mesh | null = null;
  private pipeline: DefaultRenderingPipeline | null = null;
  private lighting: LightingSettings = {
    sunAzimuthDeg: 28,
    sunElevationDeg: 38,
    sunIntensity: 3.1,
    hdriIntensity: 0.95,
    exposure: 1.06,
  };

  // Hole & Course Geometry
  private currentHole: HoleDefinition = WALLACE_CREEK_COURSE[0];
  private pickableSurfaces: PickableSurfaceMesh[] = [];
  private teePos = new Vector3(0, 0, 0);
  private pinPos = new Vector3(-50, -11.4, -117);
  private holeDistanceM = 128;
  private minimapData: MinimapData | null = null;

  // Dynamic Scene Meshes
  private golfBallMesh: Mesh;
  private flagNode: TransformNode | AbstractMesh | null = null;
  private flagBasePos = Vector3.Zero();
  private golferPivot: TransformNode | null = null;
  private mixamoAnim: AnimationGroup | null = null;
  private golferNaturalHitDirXZ = new Vector3(0, 0, -1);
  private aimPreviewLines: LinesMesh | null = null;
  private landingRing: Mesh;
  private directionArrowRoot: TransformNode;
  private directionArrowMat: StandardMaterial;
  private heightArrowRoot: TransformNode;
  private heightArrowPivot: TransformNode;
  private heightArrowMat: StandardMaterial;
  private tracerMesh: Mesh | null = null;
  private tracerMat: StandardMaterial;
  private tracerPoints: Vector3[] = [];
  private greenGrid: GreenBreakGrid;

  // Gameplay State
  private phase: GamePhase = 'loading';
  private loadProgress = 0;
  private loadMessage = 'Initializing Wallace Creek Engine...';
  private strokeNumber = 1;
  private clubIndex = 10; // Pitching Wedge default
  private shotShape: ShotShapeMode = 'standard';
  private launchHeightDeltaDeg = 0; // -5° (Low Punch) .. 0° (Std) .. +6° (High Loft)
  private aimDirXZ = new Vector3(0, 0, -1);
  private ballState: BallSimState = createIdleBallState(Vector3.Zero(), 'tee');
  private lastSafePos = Vector3.Zero();
  private lastSafeLie: SurfaceType = 'tee';
  private windSpeedMs = 3.2;
  private windDirDeg = 135;

  // 3-Click Swing Meter State
  private meterPower01 = 0;
  private meterPowerDir = 1;
  private meterLockedPower01: number | null = null;
  private meterAccuracyPos = 0; // -1..+1
  private meterLockedAccuracy: number | null = null;
  private swingAnimSec = MIXAMO_T_ADDRESS;
  private swingStartSec = MIXAMO_T_BACKSWING_MAX;
  private swingTargetFinishSec = MIXAMO_T_FINISH_MAX;
  private impactTriggered = false;
  private lastShotQuality: string | null = null;
  private settleTimer = 0;
  private banner: ShotResultBanner | null = null;
  private bannerTimer = 0;

  // Predicted shot landing (for minimap + aiming ring)
  private predictedLandingPos = Vector3.Zero();
  private predictedCarryM = 124;

  // Camera state
  private cameraMode: CameraMode = 'address';
  private camPosCurrent = new Vector3(0, 6, 8);
  private camTargetCurrent = new Vector3(0, 0, -40);
  private flyoverTime = 0;
  private flightElapsed = 0;
  private camYawUserOffset = 0;
  private isDragging = false;
  private dragLastX = 0;
  private dragLastY = 0;
  private elapsedTotal = 0;
  private lastHudPushMs = 0;
  private smoothedFps = 60;
  private scratchRay = new Ray(Vector3.Zero(), new Vector3(0, -1, 0), 140);
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snap: GameHudSnapshot) => void) {
    this.canvas = canvas;
    this.onHudUpdate = onHudUpdate;

    this.engine = new Engine(canvas, true, {
      preserveDrawingBuffer: false,
      stencil: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
    // Smart DPR cap keeps crisp visuals while unlocking 100+ FPS on high-refresh displays!
    const dprCap = window.innerWidth > 1600 ? 1.0 : 1.25;
    this.engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, dprCap));

    this.scene = new Scene(this.engine);
    this.scene.clearColor = new Color4(0.45, 0.72, 0.96, 1.0);
    this.scene.ambientColor = new Color3(0.25, 0.28, 0.34);
    this.scene.skipPointerMovePicking = true;
    this.scene.autoClear = false;
    this.scene.autoClearDepthAndStencil = true;

    this.camera = new FreeCamera('mainCam', new Vector3(0, 5, 10), this.scene);
    this.camera.minZ = 0.12;
    this.camera.maxZ = 2200;
    this.camera.fov = 0.78;
    this.scene.activeCamera = this.camera;
    this.updateAdaptiveCameraFov();

    this.setupLightingAndPostFX();

    // Create crisp dimpled-sheen golf ball
    this.golfBallMesh = MeshBuilder.CreateSphere('liveGolfBall', { diameter: BALL_RADIUS_M * 2, segments: 20 }, this.scene);
    const ballMat = new PBRMaterial('golfBallMat', this.scene);
    ballMat.albedoColor = new Color3(0.98, 0.99, 1.0);
    ballMat.metallic = 0.04;
    ballMat.roughness = 0.18;
    ballMat.emissiveColor = new Color3(0.08, 0.08, 0.08);
    this.golfBallMesh.material = ballMat;
    this.golfBallMesh.isPickable = false;

    // Glowing arcade target ring on terrain
    this.landingRing = MeshBuilder.CreateTorus(
      'landingRing',
      { diameter: 2.8, thickness: 0.12, tessellation: 36 },
      this.scene,
    );
    const ringMat = new StandardMaterial('landingRingMat', this.scene);
    ringMat.emissiveColor = new Color3(0.25, 0.95, 1.0);
    ringMat.diffuseColor = Color3.Black();
    ringMat.disableLighting = true;
    ringMat.alpha = 0.85;
    this.landingRing.material = ringMat;
    this.landingRing.isPickable = false;
    this.landingRing.isVisible = false;

    // Stylized Cartoon 3D Direction Arrow (glossy vibrant lime-green sitting cleanly ON TOP of dark-navy outline rim!)
    this.directionArrowRoot = new TransformNode('directionArrowRoot', this.scene);
    this.directionArrowMat = new StandardMaterial('dirArrowMat', this.scene);
    this.directionArrowMat.emissiveColor = new Color3(0.46, 0.98, 0.24);
    this.directionArrowMat.diffuseColor = Color3.Black();
    this.directionArrowMat.disableLighting = true;
    this.directionArrowMat.alpha = 0.98;

    const cartoonOutlineMat = new StandardMaterial('cartoonArrowOutlineMat', this.scene);
    cartoonOutlineMat.emissiveColor = new Color3(0.06, 0.14, 0.3);
    cartoonOutlineMat.diffuseColor = Color3.Black();
    cartoonOutlineMat.disableLighting = true;

    const addCartoonBox = (
      name: string,
      w: number,
      h: number,
      d: number,
      pos: Vector3,
      mat: StandardMaterial,
      parent: TransformNode,
    ) => {
      // Bright colored arrow slab cleanly ABOVE the slightly wider dark-navy outline base!
      const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, this.scene);
      m.position.copyFrom(pos);
      m.material = mat;
      m.isPickable = false;
      m.parent = parent;

      const out = MeshBuilder.CreateBox(
        `${name}_out`,
        { width: w + 0.1, height: h * 0.55, depth: d + 0.1 },
        this.scene,
      );
      out.position.set(pos.x, pos.y - h * 0.65, pos.z);
      out.material = cartoonOutlineMat;
      out.isPickable = false;
      out.parent = parent;
    };

    // Chunky segmented cartoon arrow shaft + bold beveled triangular arrowhead
    addCartoonBox('dirSeg1', 0.26, 0.08, 0.62, new Vector3(0, 0.2, 0.95), this.directionArrowMat, this.directionArrowRoot);
    addCartoonBox('dirSeg2', 0.3, 0.08, 0.85, new Vector3(0, 0.2, 1.82), this.directionArrowMat, this.directionArrowRoot);
    addCartoonBox('dirSeg3', 0.34, 0.08, 0.85, new Vector3(0, 0.2, 2.75), this.directionArrowMat, this.directionArrowRoot);

    const dirHead = MeshBuilder.CreateCylinder(
      'dirArrowHead',
      { height: 1.05, diameterTop: 0, diameterBottom: 0.96, tessellation: 3 },
      this.scene,
    );
    dirHead.rotation.x = Math.PI / 2;
    dirHead.scaling.y = 0.24;
    dirHead.position.set(0, 0.22, 3.68);
    dirHead.material = this.directionArrowMat;
    dirHead.isPickable = false;
    dirHead.parent = this.directionArrowRoot;

    const dirHeadOut = MeshBuilder.CreateCylinder(
      'dirArrowHead_out',
      { height: 1.2, diameterTop: 0, diameterBottom: 1.16, tessellation: 3 },
      this.scene,
    );
    dirHeadOut.rotation.x = Math.PI / 2;
    dirHeadOut.scaling.y = 0.14;
    dirHeadOut.position.set(0, 0.13, 3.69);
    dirHeadOut.material = cartoonOutlineMat;
    dirHeadOut.isPickable = false;
    dirHeadOut.parent = this.directionArrowRoot;
    this.directionArrowRoot.setEnabled(false);

    // Stylized Cartoon 3D Height / Trajectory Arrow (vibrant Blue Low -> Gold Std -> Red-Orange High!)
    this.heightArrowRoot = new TransformNode('heightArrowRoot', this.scene);
    this.heightArrowPivot = new TransformNode('heightArrowPivot', this.scene);
    this.heightArrowPivot.parent = this.heightArrowRoot;
    this.heightArrowPivot.position.set(0, 0.22, 0.45);

    this.heightArrowMat = new StandardMaterial('heightArrowMat', this.scene);
    this.heightArrowMat.emissiveColor = new Color3(1.0, 0.86, 0.18);
    this.heightArrowMat.diffuseColor = Color3.Black();
    this.heightArrowMat.disableLighting = true;
    this.heightArrowMat.alpha = 0.98;

    addCartoonBox('hSeg1', 0.24, 0.11, 0.82, new Vector3(0, 0, 0.55), this.heightArrowMat, this.heightArrowPivot);
    addCartoonBox('hSeg2', 0.28, 0.11, 0.92, new Vector3(0, 0, 1.52), this.heightArrowMat, this.heightArrowPivot);

    const hHead = MeshBuilder.CreateCylinder(
      'heightArrowHead',
      { height: 0.95, diameterTop: 0, diameterBottom: 0.86, tessellation: 4 },
      this.scene,
    );
    hHead.rotation.x = Math.PI / 2;
    hHead.position.set(0, 0.04, 2.45);
    hHead.material = this.heightArrowMat;
    hHead.isPickable = false;
    hHead.parent = this.heightArrowPivot;

    const hHeadOut = MeshBuilder.CreateCylinder(
      'heightArrowHead_out',
      { height: 1.06, diameterTop: 0, diameterBottom: 1.0, tessellation: 4 },
      this.scene,
    );
    hHeadOut.rotation.x = Math.PI / 2;
    hHeadOut.position.set(0, -0.06, 2.45);
    hHeadOut.material = cartoonOutlineMat;
    hHeadOut.isPickable = false;
    hHeadOut.parent = this.heightArrowPivot;
    this.heightArrowRoot.setEnabled(false);

    // Arcade glowing shot tracer material
    this.tracerMat = new StandardMaterial('shotTracerMat', this.scene);
    this.tracerMat.emissiveColor = new Color3(0.2, 0.92, 1.0);
    this.tracerMat.diffuseColor = Color3.Black();
    this.tracerMat.disableLighting = true;
    this.tracerMat.backFaceCulling = false;
    this.tracerMat.alpha = 0.88;

    this.greenGrid = new GreenBreakGrid(this.scene);

    this.bindInputEvents();

    this.engine.runRenderLoop(() => {
      if (this.disposed) return;
      const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000);
      this.tick(dt);
      this.scene.render();
    });

    window.addEventListener('resize', this.handleResize);
    void this.loadHole(WALLACE_CREEK_COURSE[0]);
  }

  private handleResize = () => {
    this.engine.resize();
    this.updateAdaptiveCameraFov();
  };

  /**
   * Adapts vertical FOV smoothly for mobile portrait, tablet, and widescreen monitors so the
   * golfer, valley, creek, and green always frame dramatically without clipping!
   */
  private updateAdaptiveCameraFov(): void {
    const w = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const h = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const aspect = w / h;
    if (aspect < 0.72) {
      // Narrow portrait smartphone
      this.camera.fov = 1.06;
    } else if (aspect < 1.0) {
      // Wide portrait / square tablet
      const t = (aspect - 0.72) / 0.28;
      this.camera.fov = 1.06 - t * 0.18;
    } else if (aspect < 1.35) {
      this.camera.fov = 0.86;
    } else {
      // Desktop & landscape phone
      this.camera.fov = 0.78;
    }
  }

  private setupLightingAndPostFX(): void {
    // Sun-linked directional light + cascaded shadows
    this.sunLight = new DirectionalLight('sunLight', new Vector3(-0.35, -0.68, 0.64).normalize(), this.scene);
    this.sunLight.diffuse = new Color3(1.0, 0.96, 0.88);
    this.sunLight.specular = new Color3(1.0, 0.95, 0.85);
    this.sunLight.intensity = this.lighting.sunIntensity;
    this.sunLight.shadowMinZ = 1;
    this.sunLight.shadowMaxZ = 280;

    this.hemiLight = new HemisphericLight('skyFill', new Vector3(0, 1, 0), this.scene);
    this.hemiLight.diffuse = new Color3(0.75, 0.87, 1.0);
    this.hemiLight.groundColor = new Color3(0.24, 0.34, 0.22);
    this.hemiLight.intensity = 0.42;

    try {
      const csm = new CascadedShadowGenerator(1024, this.sunLight);
      csm.numCascades = 2;
      csm.lambda = 0.7;
      csm.cascadeBlendPercentage = 0.12;
      csm.stabilizeCascades = true;
      csm.bias = 0.0014;
      csm.normalBias = 0.028;
      csm.darkness = 0.22;
      csm.usePercentageCloserFiltering = true;
      this.shadowGen = csm;
    } catch {
      this.shadowGen = null;
    }

    // Load HDRI for IBL reflections & anime-styled crisp sky dome, tracking readiness before reveal!
    try {
      const hdr = new HDRCubeTexture('/assets/hdri/animestyled_hdr.hdr', this.scene, 512, false, true, false, true);
      this.hdrTex = hdr;
      this.hdrReadyPromise = new Promise<void>((resolve) => {
        if (hdr.isReady()) {
          resolve();
          return;
        }
        const timer = window.setTimeout(() => resolve(), 12000);
        hdr.onLoadObservable.addOnce(() => {
          window.clearTimeout(timer);
          resolve();
        });
      });
      this.scene.environmentTexture = hdr;
      this.scene.environmentIntensity = this.lighting.hdriIntensity;
      this.skybox = this.scene.createDefaultSkybox(hdr, true, 1400, 0.02);
      if (this.skybox) {
        this.skybox.isPickable = false;
      }
    } catch {
      this.hdrReadyPromise = Promise.resolve();
    }

    // ACES Filmic Tone Mapping + subtle arcade bloom
    try {
      const pipe = new DefaultRenderingPipeline('wallacePipe', true, this.scene, [this.camera]);
      pipe.fxaaEnabled = true;
      pipe.imageProcessingEnabled = true;
      pipe.imageProcessing.toneMappingEnabled = true;
      pipe.imageProcessing.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
      pipe.imageProcessing.exposure = this.lighting.exposure;
      pipe.imageProcessing.contrast = 1.12;
      pipe.bloomEnabled = true;
      pipe.bloomThreshold = 0.88;
      pipe.bloomWeight = 0.22;
      pipe.bloomKernel = 48;
      pipe.bloomScale = 0.5;
      this.pipeline = pipe;
    } catch {
      this.pipeline = null;
    }

    this.applyLightingSettings();
  }

  public updateLighting(partial: Partial<LightingSettings>): void {
    this.lighting = { ...this.lighting, ...partial };
    this.applyLightingSettings();
    this.pushHudSnapshot(true);
  }

  private applyLightingSettings(): void {
    const azRad = (this.lighting.sunAzimuthDeg * Math.PI) / 180;
    const elRad = (Math.max(8, Math.min(82, this.lighting.sunElevationDeg)) * Math.PI) / 180;
    // Direction vector pointing FROM sun TOWARD scene
    const dirX = -Math.sin(azRad) * Math.cos(elRad);
    const dirY = -Math.sin(elRad);
    const dirZ = -Math.cos(azRad) * Math.cos(elRad);
    this.sunLight.direction.set(dirX, dirY, dirZ).normalize();
    this.sunLight.intensity = this.lighting.sunIntensity;

    // Warm sun hue automatically when elevation drops low!
    const lowSunT = Math.max(0, 1 - (this.lighting.sunElevationDeg - 8) / 28);
    this.sunLight.diffuse.set(1.0, 0.96 - lowSunT * 0.22, 0.88 - lowSunT * 0.44);

    this.scene.environmentIntensity = this.lighting.hdriIntensity;
    if (this.hdrTex) {
      this.hdrTex.rotationY = azRad;
    }
    if (this.skybox) {
      this.skybox.rotation.y = azRad;
    }
    if (this.pipeline?.imageProcessing) {
      this.pipeline.imageProcessing.exposure = this.lighting.exposure;
    }
  }

  private async loadHole(hole: HoleDefinition): Promise<void> {
    this.currentHole = hole;
    this.phase = 'loading';
    this.loadProgress = 12;
    this.loadMessage = `Loading Hole ${hole.number}: ${hole.name}...`;
    this.pushHudSnapshot(true);

    if (!hole.glbUrl) return;

    try {
      const result = await SceneLoader.ImportMeshAsync(
        '',
        '',
        hole.glbUrl,
        this.scene,
        (evt) => {
          if (evt.lengthComputable && evt.total > 0) {
            this.loadProgress = Math.min(92, Math.round(12 + (evt.loaded / evt.total) * 80));
            this.loadMessage = `Loading 3D Course Mesh (${this.loadProgress}%)...`;
            this.pushHudSnapshot(false);
          }
        },
        '.glb',
      );

      this.loadProgress = 95;
      this.loadMessage = 'Calibrating terrain physics & Mixamo golfer...';
      this.pushHudSnapshot(true);

      // Force fresh world matrices on all imported nodes
      for (const m of result.meshes) {
        m.computeWorldMatrix(true);
      }
      for (const t of result.transformNodes) {
        t.computeWorldMatrix(true);
      }

      this.pickableSurfaces = [];
      let teeBallSource: AbstractMesh | null = null;
      let flagMesh: AbstractMesh | null = null;
      let armatureNode: TransformNode | AbstractMesh | null = null;
      let golfClubMesh: AbstractMesh | null = null;

      for (const mesh of result.meshes) {
        const lowerName = mesh.name.toLowerCase();

        // Hide Blender reference mockup planes!
        if (
          lowerName.includes('menu_temp_overlay') ||
          lowerName.includes('golf_game_with_characters') ||
          lowerName.includes('overlay')
        ) {
          mesh.isVisible = false;
          mesh.isPickable = false;
          mesh.setEnabled(false);
          continue;
        }

        // Identify tee ball placeholder
        if (lowerName === 'sphere' || (lowerName.startsWith('sphere.') && !teeBallSource)) {
          teeBallSource = mesh;
          mesh.isVisible = false;
          mesh.isPickable = false;
          mesh.setEnabled(false);
          continue;
        }

        // Identify flagstick / pin
        if (lowerName.includes('gc flag') || lowerName.includes('flag')) {
          flagMesh = mesh;
          mesh.isPickable = false;
          if (this.shadowGen) this.shadowGen.addShadowCaster(mesh, false);
          continue;
        }

        if (lowerName.includes('golfclub') || lowerName.includes('golf_club')) {
          golfClubMesh = mesh;
          mesh.isPickable = false;
          if (this.shadowGen) this.shadowGen.addShadowCaster(mesh, false);
          continue;
        }

        // Golfer body meshes (skinned)
        if (mesh.skeleton || lowerName.includes('man_low') || lowerName.includes('mixamo') || lowerName.includes('beta_')) {
          mesh.isPickable = false;
          mesh.receiveShadows = true;
          if (this.shadowGen) this.shadowGen.addShadowCaster(mesh, false);
          continue;
        }

        // Style the 3D tee sign text cleanly (instead of default unshaded white)
        if (lowerName.startsWith('text')) {
          mesh.isPickable = false;
          const signMat = new PBRMaterial(`teeSignMat_${mesh.name}`, this.scene);
          signMat.albedoColor = new Color3(0.95, 0.78, 0.22);
          signMat.metallic = 0.08;
          signMat.roughness = 0.42;
          mesh.material = signMat;
          if (this.shadowGen) this.shadowGen.addShadowCaster(mesh, false);
          continue;
        }

        // Course terrain, water, bridge, trees
        const matName = mesh.material?.name ?? '';
        const isTreeOrFoliage =
          lowerName.includes('tree') ||
          lowerName.includes('pine') ||
          lowerName.includes('bush') ||
          lowerName.includes('leaf') ||
          lowerName.includes('rock') ||
          lowerName.includes('bark') ||
          lowerName.includes('icosphere') ||
          lowerName.includes('cloud') ||
          lowerName.includes('mountain') ||
          lowerName.includes('birdhouse') ||
          matName.toLowerCase().includes('tree') ||
          matName.toLowerCase().includes('leaf');

        if (mesh.getTotalVertices() > 0) {
          mesh.receiveShadows = true;
          if (isTreeOrFoliage) {
            mesh.isPickable = false;
            mesh.freezeWorldMatrix();
            if (this.shadowGen) this.shadowGen.addShadowCaster(mesh, false);
          } else {
            // Restore exact Blender Toon BSDF colors (glTF omits Toon BSDF) & prevent material artifacts
            this.upgradeProceduralCourseMaterial(mesh, matName);
            const surface = classifyMaterialToSurface(matName, mesh.name);
            if (mesh.material && surface === 'water') {
              const wMat = mesh.material as PBRMaterial;
              wMat.transparencyMode = PBRMaterial.PBRMATERIAL_OPAQUE;
              wMat.backFaceCulling = false;
              wMat.roughness = 0.22;
              wMat.metallic = 0.05;
              wMat.environmentIntensity = 0.85;
            }
            mesh.isPickable = true;
            mesh.freezeWorldMatrix();
            const bb = mesh.getBoundingInfo().boundingBox;
            this.pickableSurfaces.push({
              mesh,
              surface,
              minX: bb.minimumWorld.x - 1,
              maxX: bb.maximumWorld.x + 1,
              minZ: bb.minimumWorld.z - 1,
              maxZ: bb.maximumWorld.z + 1,
            });
            if (surface === 'bridge' && this.shadowGen) {
              this.shadowGen.addShadowCaster(mesh, false);
            }
          }
        }
      }

      // Locate Armature transform node
      for (const tn of result.transformNodes) {
        if (tn.name.toLowerCase().includes('armature')) {
          armatureNode = tn;
          break;
        }
      }
      if (!armatureNode) {
        for (const m of result.meshes) {
          if (m.name.toLowerCase().includes('armature')) {
            armatureNode = m;
            break;
          }
        }
      }

      // Compute exact Tee & Pin World Positions directly from GLB
      if (teeBallSource) {
        teeBallSource.computeWorldMatrix(true);
        const rawTee = teeBallSource.getBoundingInfo().boundingBox.centerWorld.clone();
        const groundTee = this.sampleTerrain(rawTee.x, rawTee.z, rawTee.y + 4);
        this.teePos = new Vector3(
          rawTee.x,
          groundTee.hit ? groundTee.y + BALL_RADIUS_M : rawTee.y,
          rawTee.z,
        );
      }

      if (flagMesh) {
        flagMesh.computeWorldMatrix(true);
        const bb = flagMesh.getBoundingInfo().boundingBox;
        const fx = (bb.minimumWorld.x + bb.maximumWorld.x) * 0.5;
        const fz = (bb.minimumWorld.z + bb.maximumWorld.z) * 0.5;
        const groundPin = this.sampleTerrain(fx, fz, bb.maximumWorld.y + 4);
        this.pinPos = new Vector3(
          fx,
          groundPin.hit ? groundPin.y : bb.minimumWorld.y,
          fz,
        );
        this.flagNode = flagMesh;
        this.flagBasePos = flagMesh.position.clone();
        this.createCupVisualAtPin();
      }

      this.holeDistanceM = Math.round(Math.hypot(this.pinPos.x - this.teePos.x, this.pinPos.z - this.teePos.z));

      // Stop ALL imported AnimationGroups so we directly evaluate Mixamo bone keyframes frame-by-frame!
      for (const g of result.animationGroups) {
        g.stop(true);
      }
      if (result.animationGroups.length > 0) {
        this.mixamoAnim =
          result.animationGroups.find((g) => g.name.toLowerCase().includes('mixamo')) ??
          result.animationGroups[0];
        this.scrubGolferToSeconds(MIXAMO_T_ADDRESS);
      }

      // Compute exact Tee -> Pin aim vector from the Blender file so the golfer's default
      // Blender position & rotation are preserved verbatim on the tee box (0° delta)!
      const teeToPin = new Vector3(this.pinPos.x - this.teePos.x, 0, this.pinPos.z - this.teePos.z);
      if (teeToPin.lengthSquared() > 1e-4) {
        this.golferNaturalHitDirXZ = teeToPin.normalize();
      }

      if (armatureNode) {
        // Keep golfClubMesh ref unused-safe while preserving exact Blender world transform on Armature.001
        void golfClubMesh;
        this.golferPivot = new TransformNode('golferPivot', this.scene);
        this.golferPivot.position.set(this.teePos.x, this.teePos.y - BALL_RADIUS_M, this.teePos.z);
        this.golferPivot.rotation.set(0, 0, 0);
        this.golferPivot.computeWorldMatrix(true);
        armatureNode.setParent(this.golferPivot);
      }

      // Pre-build 3D putting green break grid directly over the real island green mesh
      this.greenGrid.rebuild(this.teePos, this.pinPos, this.sampleTerrain, true);

      // Build crisp 64x64 top-down minimap geometry by raycasting the real Hole 1 mesh
      this.minimapData = this.buildMinimapData();

      // Wait for HDRI skybox, all PBR textures, and GPU shaders to finish 100% so ZERO elements pop in!
      this.loadProgress = 96;
      this.loadMessage = 'Loading HDRI sky & compiling shaders...';
      this.pushHudSnapshot(true);

      await this.hdrReadyPromise;
      this.applyLightingSettings();

      // Position menu camera cleanly BEFORE warmup render so first visible frame is 100% ready
      const mid = Vector3.Lerp(this.teePos, this.pinPos, 0.52);
      const baseOffset = this.teePos.subtract(mid);
      this.camPosCurrent.set(
        mid.x + baseOffset.x * 0.88,
        Math.max(this.teePos.y + 10.5, mid.y + 19.5),
        mid.z + baseOffset.z * 0.88,
      );
      this.camTargetCurrent.copyFrom(Vector3.Lerp(mid, this.pinPos, 0.35).add(new Vector3(0, 1.2, 0)));
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);

      await this.scene.whenReadyAsync(true);
      this.loadProgress = 100;
      this.loadMessage = 'Ready!';
      this.pushHudSnapshot(true);

      // Render 2 full warmup frames behind the loading screen so GPU upload is 100% done before reveal
      this.scene.render();
      this.scene.render();

      // Configure Hole 1 wind & reveal the fully-loaded 3D Main Menu!
      this.windSpeedMs = hole.defaultWindSpeedMs;
      this.windDirDeg = hole.defaultWindDirDeg;
      this.enterMenu();
    } catch (err) {
      this.loadMessage = `Failed to load course GLB: ${err instanceof Error ? err.message : String(err)}`;
      this.pushHudSnapshot(true);
    }
  }

  /**
   * Restores the exact Blender Toon BSDF materials from wallace_hole_09_03.blend that glTF
   * cannot export (banks.001 terracotta earth, green, fringe, rough, tee_box_inner, tee_box_outer),
   * matching Blender's exact linear RGB colors with clean, artifact-free PBR shading!
   */
  private upgradeProceduralCourseMaterial(mesh: AbstractMesh, matNameRaw: string): void {
    const m = matNameRaw.toLowerCase();
    // Exact linear RGB colors extracted directly from Blender's Toon BSDF nodes in wallace_hole_09_03.blend
    const BLENDER_TOON_LINEAR: Record<string, { rgb: [number, number, number]; rough: number; stripes: number }> = {
      'banks.001': { rgb: [0.6704, 0.2644, 0.0961], rough: 0.94, stripes: 0 },
      green: { rgb: [0.2457, 0.2639, 0.0089], rough: 0.86, stripes: 8 },
      fringe: { rgb: [0.3205, 0.4425, 0.0445], rough: 0.88, stripes: 0 },
      rough: { rgb: [0.2639, 0.2639, 0.0093], rough: 0.94, stripes: 0 },
      tee_box_inner: { rgb: [0.4337, 0.3736, 0.0139], rough: 0.86, stripes: 6 },
      tee_box_outer: { rgb: [0.4023, 0.4326, 0.0126], rough: 0.90, stripes: 0 },
    };

    const entry =
      BLENDER_TOON_LINEAR[m] ??
      (m.includes('banks') ? BLENDER_TOON_LINEAR['banks.001'] : undefined);
    if (!entry) return;

    // Convert Blender linear color accurately to sRGB for Babylon PBRMaterial
    const baseSrgb = new Color3(entry.rgb[0], entry.rgb[1], entry.rgb[2]).toGammaSpace();
    const mat = new PBRMaterial(`wallaceBlenderMat_${m}`, this.scene);
    mat.metallic = 0.0;
    mat.roughness = entry.rough;
    mat.environmentIntensity = 0.55;
    mat.backFaceCulling = false;
    mat.twoSidedLighting = true;

    if (entry.stripes > 0) {
      // Subtle 5% mowed turf stripe tint using the exact Blender color (no harsh seams or artifacts)
      const c1 = baseSrgb.toHexString();
      const c2 = baseSrgb.scale(0.93).toHexString();
      const tex = new DynamicTexture(`turfTex_${m}`, 256, this.scene, true);
      const ctx = tex.getContext();
      ctx.fillStyle = c1;
      ctx.fillRect(0, 0, 256, 256);
      const bandW = 256 / entry.stripes;
      ctx.fillStyle = c2;
      for (let i = 0; i < entry.stripes; i += 2) {
        ctx.fillRect(i * bandW, 0, bandW, 256);
      }
      tex.update();
      tex.uScale = 8;
      tex.vScale = 8;
      tex.anisotropicFilteringLevel = 8;
      mat.albedoTexture = tex;
    } else {
      mat.albedoColor = baseSrgb;
    }

    mesh.material = mat;
  }

  private createCupVisualAtPin(): void {
    // Dark cup interior + crisp white cup liner rim flush with the green
    const holeDisc = MeshBuilder.CreateCylinder(
      'golfCupHole',
      { diameter: CUP_RADIUS_M * 2, height: 0.02, tessellation: 24 },
      this.scene,
    );
    holeDisc.position.set(this.pinPos.x, this.pinPos.y + 0.004, this.pinPos.z);
    const holeMat = new StandardMaterial('golfCupHoleMat', this.scene);
    holeMat.diffuseColor = new Color3(0.03, 0.04, 0.03);
    holeMat.specularColor = Color3.Black();
    holeDisc.material = holeMat;
    holeDisc.isPickable = false;

    const rim = MeshBuilder.CreateTorus(
      'golfCupRim',
      { diameter: CUP_RADIUS_M * 2.08, thickness: 0.012, tessellation: 24 },
      this.scene,
    );
    rim.position.set(this.pinPos.x, this.pinPos.y + 0.008, this.pinPos.z);
    const rimMat = new StandardMaterial('golfCupRimMat', this.scene);
    rimMat.emissiveColor = new Color3(0.85, 0.88, 0.85);
    rimMat.diffuseColor = new Color3(0.95, 0.95, 0.95);
    rim.material = rimMat;
    rim.isPickable = false;
  }

  private buildMinimapData(): MinimapData {
    const pad = 26;
    const minX = Math.min(this.teePos.x, this.pinPos.x) - pad;
    const maxX = Math.max(this.teePos.x, this.pinPos.x) + pad;
    const minZ = Math.min(this.teePos.z, this.pinPos.z) - pad;
    const maxZ = Math.max(this.teePos.z, this.pinPos.z) + pad;
    const gridSize = 64;
    const cells: SurfaceType[] = new Array(gridSize * gridSize);

    for (let iz = 0; iz < gridSize; iz++) {
      const vz = iz / (gridSize - 1);
      const z = minZ + vz * (maxZ - minZ);
      for (let ix = 0; ix < gridSize; ix++) {
        const vx = ix / (gridSize - 1);
        const x = minX + vx * (maxX - minX);
        const s = this.sampleTerrain(x, z, 40);
        cells[iz * gridSize + ix] = s.hit ? s.surface : 'rough';
      }
    }

    return {
      gridSize,
      cells,
      minX,
      maxX,
      minZ,
      maxZ,
      teePos: { x: this.teePos.x, z: this.teePos.z },
      pinPos: { x: this.pinPos.x, z: this.pinPos.z },
    };
  }

  public sampleTerrain = (x: number, z: number, refY = 35): TerrainSample => {
    const ray = this.scratchRay;
    ray.origin.set(x, refY, z);
    ray.direction.set(0, -1, 0);
    ray.length = 140;

    let bestDist = Infinity;
    let bestY = 0;
    let bestNormal = Vector3.Up();
    let bestSurface: SurfaceType = 'rough';
    let hitAny = false;

    for (let i = 0; i < this.pickableSurfaces.length; i++) {
      const entry = this.pickableSurfaces[i];
      // Fast O(1) AABB pre-filter skips 90% of meshes before triangle intersection!
      if (x < entry.minX || x > entry.maxX || z < entry.minZ || z > entry.maxZ) continue;
      const info = ray.intersectsMesh(entry.mesh, false);
      if (info.hit && info.pickedPoint && info.distance < bestDist) {
        bestDist = info.distance;
        bestY = info.pickedPoint.y;
        const n = info.getNormal(true, true);
        bestNormal = n && n.y >= 0 ? n : n ? n.scale(-1) : Vector3.Up();
        bestSurface = entry.surface;
        hitAny = true;
      }
    }

    return {
      hit: hitAny,
      y: bestY,
      normal: bestNormal,
      surface: bestSurface,
    };
  };

  public enterMenu(): void {
    this.strokeNumber = 1;
    this.ballState = createIdleBallState(this.teePos, 'tee');
    this.lastSafePos = this.teePos.clone();
    this.lastSafeLie = 'tee';
    this.clearShotTracer();
    this.banner = null;
    this.lastShotQuality = null;
    this.greenGrid.setVisible(false);
    this.directionArrowRoot.setEnabled(false);
    this.heightArrowRoot.setEnabled(false);
    if (this.aimPreviewLines) this.aimPreviewLines.isVisible = false;
    this.landingRing.isVisible = false;

    const toPin = new Vector3(this.pinPos.x - this.teePos.x, 0, this.pinPos.z - this.teePos.z);
    if (toPin.lengthSquared() > 0.05) this.aimDirXZ = toPin.normalize();
    this.golfBallMesh.position.copyFrom(this.teePos);
    this.golfBallMesh.scaling.setAll(1);
    this.alignGolferToBallAndAim();
    this.scrubGolferToSeconds(MIXAMO_T_ADDRESS);

    this.phase = 'menu';
    this.pushHudSnapshot(true);
  }

  public startPlayHole1(): void {
    golfAudio.unlockAndPreload();
    golfAudio.playUiClick(680);
    // Go directly to the tee box shot view (user can press Flythrough button anytime!)
    this.resetHole(false);
  }

  public toggleFlyover(): void {
    golfAudio.unlockAndPreload();
    golfAudio.playUiClick(610);
    if (this.phase === 'flyover') {
      // Pressing Flythrough again cancels and returns straight to shot view!
      this.skipFlyover();
      return;
    }
    if (this.isInSetupPhase()) {
      this.phase = 'flyover';
      this.flyoverTime = 0;
      this.directionArrowRoot.setEnabled(false);
      this.heightArrowRoot.setEnabled(false);
      const startCamPos = this.pinPos.add(this.aimDirXZ.scale(18)).add(new Vector3(12, 16, 0));
      this.camPosCurrent.copyFrom(startCamPos);
      this.camTargetCurrent.copyFrom(this.pinPos);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      this.pushHudSnapshot(true);
    }
  }

  public resetHole(withFlyover = false): void {
    this.strokeNumber = 1;
    this.ballState = createIdleBallState(this.teePos, 'tee');
    this.lastSafePos = this.teePos.clone();
    this.lastSafeLie = 'tee';
    this.clearShotTracer();
    this.banner = null;
    this.lastShotQuality = null;
    this.greenGrid.setVisible(false);
    this.prepareForNextShot(withFlyover);
  }

  public mulligan(): void {
    if (this.phase === 'loading') return;
    golfAudio.playUiClick(480);
    this.ballState = createIdleBallState(this.lastSafePos, this.lastSafeLie);
    this.clearShotTracer();
    this.banner = null;
    this.prepareForNextShot(false);
  }

  private prepareForNextShot(startFlyover: boolean): void {
    this.meterPower01 = 0;
    this.meterLockedPower01 = null;
    this.meterAccuracyPos = 0;
    this.meterLockedAccuracy = null;
    this.impactTriggered = false;
    this.camYawUserOffset = 0;

    // Point directly toward the pin on XZ
    const toPin = new Vector3(
      this.pinPos.x - this.ballState.pos.x,
      0,
      this.pinPos.z - this.ballState.pos.z,
    );
    const distM = toPin.length();
    if (distM > 0.05) {
      this.aimDirXZ = toPin.scale(1 / distM);
    }

    const elevDelta = this.pinPos.y - this.ballState.pos.y;
    this.clubIndex = recommendClubIndex(distM, elevDelta, this.ballState.surface);
    this.shotShape = 'standard';
    this.launchHeightDeltaDeg = 0;

    // Update golf ball & golfer stance
    this.golfBallMesh.position.copyFrom(this.ballState.pos);
    this.golfBallMesh.scaling.setAll(1);
    this.alignGolferToBallAndAim();
    this.scrubGolferToSeconds(MIXAMO_T_ADDRESS);

    // Automatically activate putting camera + 3D Green Break Grid on green!
    const isPutting = this.ballState.surface === 'green' || PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
    this.cameraMode = isPutting ? 'putting' : 'address';
    if (isPutting) {
      this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
      this.greenGrid.setVisible(true);
    } else {
      this.greenGrid.setVisible(false);
    }

    if (startFlyover) {
      this.phase = 'flyover';
      this.flyoverTime = 0;
      const startCamPos = this.pinPos.add(this.aimDirXZ.scale(18)).add(new Vector3(12, 16, 0));
      this.camPosCurrent.copyFrom(startCamPos);
      this.camTargetCurrent.copyFrom(this.pinPos);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
    } else {
      // Begin the guided 4-step shot setup starting with Recommended Club!
      this.phase = 'setup_club';
      const ideal = this.computeIdealCamera();
      this.camPosCurrent.copyFrom(ideal.pos);
      this.camTargetCurrent.copyFrom(ideal.target);
    }

    this.updateShotPreview();
    this.updateSetupArrows();
    this.pushHudSnapshot(true);
  }

  private alignGolferToBallAndAim(): void {
    if (!this.golferPivot) return;
    const ground = this.sampleTerrain(this.ballState.pos.x, this.ballState.pos.z, this.ballState.pos.y + 3);
    const footY = ground.hit ? ground.y : this.ballState.pos.y - BALL_RADIUS_M;
    this.golferPivot.position.set(this.ballState.pos.x, footY, this.ballState.pos.z);

    // Compute exact signed yaw angle in Babylon LH XZ plane from golferNaturalHitDirXZ to aimDirXZ
    const a = this.golferNaturalHitDirXZ;
    const b = this.aimDirXZ;
    const crossY = a.z * b.x - a.x * b.z;
    const dot = a.x * b.x + a.z * b.z;
    const yaw = Math.atan2(crossY, dot);
    this.golferPivot.rotation.y = yaw;
  }

  /**
   * Directly evaluates every bone channel in the Mixamo AnimationGroup at exact seconds `sec`.
   * Immune to paused/speedRatio=0 quirks — guarantees 100 FPS frame-accurate backswing & impact!
   */
  private scrubGolferToSeconds(sec: number): void {
    if (!this.mixamoAnim) return;
    const minSec = 0.041666;
    const clampedSec = Math.max(minSec, Math.min(MIXAMO_TOTAL_SEC, sec));
    const u = (clampedSec - minSec) / (MIXAMO_TOTAL_SEC - minSec);
    const frame = this.mixamoAnim.from + Math.max(0, Math.min(1, u)) * (this.mixamoAnim.to - this.mixamoAnim.from);

    const targeted = this.mixamoAnim.targetedAnimations;
    for (let i = 0; i < targeted.length; i++) {
      const ta = targeted[i];
      const target = ta.target as Record<string, unknown> | null;
      if (!target) continue;
      const prop = ta.animation.targetProperty;
      const val = ta.animation.evaluate(frame);
      if (val !== undefined && val !== null) {
        const current = target[prop] as { copyFrom?: (v: unknown) => void } | undefined;
        if (current && typeof current.copyFrom === 'function') {
          current.copyFrom(val);
        } else {
          target[prop] = val;
        }
      }
    }
  }

  private getWindVecXZ(): Vector3 {
    const rad = (this.windDirDeg * Math.PI) / 180;
    return new Vector3(Math.sin(rad) * this.windSpeedMs, 0, Math.cos(rad) * this.windSpeedMs);
  }

  private updateShotPreview(): void {
    if (this.aimPreviewLines) {
      this.aimPreviewLines.dispose();
      this.aimPreviewLines = null;
    }

    const club = PGA_TOUR_CLUBS[this.clubIndex];
    if (club.category === 'putter') {
      const distToPin = Math.hypot(this.pinPos.x - this.ballState.pos.x, this.pinPos.z - this.ballState.pos.z);
      const guideLen = Math.min(distToPin + 1.5, 14);
      const endX = this.ballState.pos.x + this.aimDirXZ.x * guideLen;
      const endZ = this.ballState.pos.z + this.aimDirXZ.z * guideLen;
      const s = this.sampleTerrain(endX, endZ, this.ballState.pos.y + 4);
      this.predictedLandingPos = new Vector3(endX, s.hit ? s.y : this.ballState.pos.y, endZ);
      this.predictedCarryM = guideLen;
      this.landingRing.isVisible = false;
      this.updateSetupArrows();
      return;
    }

    const pred = predictShotLanding(
      {
        startPos: this.ballState.pos,
        aimDirXZ: this.aimDirXZ,
        club,
        power01: 1.0,
        accuracyOffset: 0,
        shotShape: this.shotShape,
        launchHeightDeltaDeg: this.launchHeightDeltaDeg,
        lie: this.ballState.surface,
        windVecXZ: this.getWindVecXZ(),
      },
      this.sampleTerrain,
    );

    // Keep predicted landing for the circular minimap only (NO pre-hit 3D tracer line!)
    this.predictedLandingPos = pred.landingPos;
    this.predictedCarryM = pred.carryM;
    this.landingRing.isVisible = false;
    this.updateSetupArrows();
  }

  private updateSetupArrows(): void {
    const aimYaw = Math.atan2(this.aimDirXZ.x, this.aimDirXZ.z);
    const ground = this.sampleTerrain(this.ballState.pos.x, this.ballState.pos.z, this.ballState.pos.y + 6);
    const baseY = ground.hit ? ground.y : this.ballState.pos.y - BALL_RADIUS_M;

    // 1. 3D Direction Arrow right in front of the ball (shown during Direction, Height, and ready Aiming)
    const showDirArrow =
      this.phase === 'setup_direction' || this.phase === 'setup_height' || this.phase === 'aiming';
    this.directionArrowRoot.setEnabled(showDirArrow);
    if (showDirArrow) {
      this.directionArrowRoot.position.set(this.ballState.pos.x, baseY, this.ballState.pos.z);
      this.directionArrowRoot.rotation.y = aimYaw;
      this.directionArrowMat.alpha = this.phase === 'setup_direction' ? 0.98 : 0.55;
      this.directionArrowMat.emissiveColor =
        this.phase === 'setup_direction' ? new Color3(0.45, 0.96, 0.2) : new Color3(0.32, 0.78, 0.24);
    }

    // 2. 3D Height / Trajectory Arrow right in front of the ball (shown during Height setup & ready Aiming for non-putters)
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const showHeightArrow =
      club.category !== 'putter' && (this.phase === 'setup_height' || this.phase === 'aiming');
    this.heightArrowRoot.setEnabled(showHeightArrow);
    if (showHeightArrow) {
      this.heightArrowRoot.position.set(this.ballState.pos.x, baseY, this.ballState.pos.z);
      this.heightArrowRoot.rotation.y = aimYaw;
      // Exaggerate visual tilt cleanly so player sees Low Punch -> Standard -> High Loft unmistakably!
      const totalLaunchDeg = Math.max(6, Math.min(58, club.launchDeg + this.launchHeightDeltaDeg * 2.4));
      this.heightArrowPivot.rotation.x = -(totalLaunchDeg * Math.PI) / 180;
      this.heightArrowMat.alpha = this.phase === 'setup_height' ? 0.98 : 0.45;
      if (this.launchHeightDeltaDeg >= 2) {
        this.heightArrowMat.emissiveColor = new Color3(1.0, 0.38, 0.25); // High loft orange-red
      } else if (this.launchHeightDeltaDeg <= -2) {
        this.heightArrowMat.emissiveColor = new Color3(0.25, 0.72, 1.0); // Low punch cool blue
      } else {
        this.heightArrowMat.emissiveColor = new Color3(0.98, 0.88, 0.2); // Standard gold
      }
    }
  }

  // === USER CONTROLS (4-STEP SHOT SETUP -> 3-CLICK SWING) ===

  private isInSetupPhase(): boolean {
    return (
      this.phase === 'setup_club' ||
      this.phase === 'setup_direction' ||
      this.phase === 'setup_height' ||
      this.phase === 'aiming'
    );
  }

  public setSetupStep(step: 'setup_club' | 'setup_direction' | 'setup_height' | 'aiming'): void {
    if (!this.isInSetupPhase()) return;
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    if (step === 'setup_height' && club.category === 'putter') {
      this.phase = 'aiming';
    } else {
      this.phase = step;
    }
    golfAudio.playUiClick(590);
    this.updateSetupArrows();
    this.pushHudSnapshot(true);
  }

  public advanceSetupStep(): void {
    golfAudio.unlockAndPreload();
    if (this.phase === 'flyover') {
      this.skipFlyover();
      return;
    }
    if (this.phase === 'setup_club') {
      this.phase = 'setup_direction';
      golfAudio.playUiClick(620);
      this.updateSetupArrows();
      this.pushHudSnapshot(true);
      return;
    }
    if (this.phase === 'setup_direction') {
      const club = PGA_TOUR_CLUBS[this.clubIndex];
      this.phase = club.category === 'putter' ? 'aiming' : 'setup_height';
      golfAudio.playUiClick(670);
      this.updateSetupArrows();
      this.pushHudSnapshot(true);
      return;
    }
    if (this.phase === 'setup_height') {
      this.phase = 'aiming';
      golfAudio.playUiClick(740);
      this.updateSetupArrows();
      this.pushHudSnapshot(true);
      return;
    }
    // Once in 'aiming' / 'backswing' / 'accuracy', drives the 3-Click Swing Mechanic!
    this.triggerSwingClick();
  }

  public skipFlyover(): void {
    if (this.phase === 'flyover') {
      this.phase = 'setup_club';
      const ideal = this.computeIdealCamera();
      this.camPosCurrent.copyFrom(ideal.pos);
      this.camTargetCurrent.copyFrom(ideal.target);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      this.updateShotPreview();
      this.updateSetupArrows();
      this.pushHudSnapshot(true);
    }
  }

  public triggerSwingClick(): void {
    golfAudio.unlockAndPreload();

    if (this.phase === 'flyover') {
      this.skipFlyover();
      return;
    }

    // Guided setup steps must be confirmed in order: Club -> Direction -> Height -> 3-Click Swing!
    if (this.phase === 'setup_club' || this.phase === 'setup_direction' || this.phase === 'setup_height') {
      this.advanceSetupStep();
      return;
    }

    if (this.phase === 'aiming') {
      // CLICK 1: Start backswing & power gauge sweep!
      this.phase = 'backswing';
      this.directionArrowRoot.setEnabled(false);
      this.heightArrowRoot.setEnabled(false);
      this.meterPower01 = 0.04;
      this.meterPowerDir = 1;
      this.meterLockedPower01 = null;
      this.meterAccuracyPos = 0;
      this.meterLockedAccuracy = null;
      this.lastShotQuality = null;
      this.cameraMode = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter' ? 'putting' : 'address';
      golfAudio.playUiClick(520);
      this.pushHudSnapshot(true);
      return;
    }

    if (this.phase === 'backswing') {
      // CLICK 2: Lock power & begin accuracy return sweep!
      this.meterLockedPower01 = Math.max(0.08, Math.min(1.05, this.meterPower01));
      this.phase = 'accuracy';
      this.meterAccuracyPos = 1.0; // Sweeps from right (+1) through sweet spot (0) toward left (-1)
      golfAudio.playUiClick(690);
      this.pushHudSnapshot(true);
      return;
    }

    if (this.phase === 'accuracy') {
      // CLICK 3: Lock accuracy & whip golfer into impact!
      this.commitDownswing(this.meterAccuracyPos);
    }
  }

  private commitDownswing(accPos: number): void {
    const lockedPower = this.meterLockedPower01 ?? 0.85;
    const clampedAcc = Math.max(-1, Math.min(1, accPos));
    this.meterLockedAccuracy = clampedAcc;
    this.phase = 'downswing';
    this.impactTriggered = false;

    const absAcc = Math.abs(clampedAcc);
    if (absAcc <= 0.1) {
      this.lastShotQuality = 'PERFECT SHOT!';
      this.tracerMat.emissiveColor = new Color3(0.18, 0.96, 1.0);
    } else if (absAcc <= 0.28) {
      this.lastShotQuality = clampedAcc < 0 ? 'NICE DRAW' : 'NICE FADE';
      this.tracerMat.emissiveColor = new Color3(0.45, 1.0, 0.42);
    } else if (absAcc <= 0.58) {
      this.lastShotQuality = clampedAcc < 0 ? 'PULL LEFT' : 'PUSH RIGHT';
      this.tracerMat.emissiveColor = new Color3(1.0, 0.82, 0.22);
    } else {
      this.lastShotQuality = clampedAcc < 0 ? 'HOOK!' : 'SLICE!';
      this.tracerMat.emissiveColor = new Color3(1.0, 0.32, 0.28);
    }

    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const isPutt = club.category === 'putter';
    const peakScale = isPutt ? 0.22 * lockedPower : 0.18 + 0.82 * Math.min(1, lockedPower);
    this.swingStartSec = MIXAMO_T_ADDRESS + (MIXAMO_T_BACKSWING_MAX - MIXAMO_T_ADDRESS) * peakScale;
    this.swingAnimSec = this.swingStartSec;
    this.swingTargetFinishSec =
      MIXAMO_T_IMPACT + (MIXAMO_T_FINISH_MAX - MIXAMO_T_IMPACT) * (isPutt ? 0.22 : 0.3 + 0.7 * Math.min(1, lockedPower));

    // Hide aiming guide once committed
    if (this.aimPreviewLines) this.aimPreviewLines.isVisible = false;
    this.landingRing.isVisible = false;
    this.pushHudSnapshot(true);
  }

  public adjustAimDeg(deltaDeg: number): void {
    if (this.phase !== 'setup_direction' && this.phase !== 'aiming') return;
    const rad = (deltaDeg * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const nx = this.aimDirXZ.x * cos + this.aimDirXZ.z * sin;
    const nz = -this.aimDirXZ.x * sin + this.aimDirXZ.z * cos;
    this.aimDirXZ.set(nx, 0, nz).normalize();
    this.alignGolferToBallAndAim();
    this.updateShotPreview();
    this.pushHudSnapshot(false);
  }

  public adjustLaunchHeightDeg(deltaDeg: number): void {
    if (this.phase !== 'setup_height' && this.phase !== 'aiming') return;
    if (PGA_TOUR_CLUBS[this.clubIndex].category === 'putter') return;
    this.launchHeightDeltaDeg = Math.max(-5, Math.min(6, Math.round((this.launchHeightDeltaDeg + deltaDeg) * 2) / 2));
    this.shotShape = this.launchHeightDeltaDeg >= 2 ? 'high' : this.launchHeightDeltaDeg <= -2 ? 'low' : 'standard';
    golfAudio.playUiClick(560 + this.launchHeightDeltaDeg * 24);
    this.updateShotPreview();
    this.pushHudSnapshot(true);
  }

  public cycleClub(delta: number): void {
    if (!this.isInSetupPhase()) return;
    const next = (this.clubIndex + delta + PGA_TOUR_CLUBS.length) % PGA_TOUR_CLUBS.length;
    this.clubIndex = next;
    golfAudio.playUiClick(610);

    const club = PGA_TOUR_CLUBS[this.clubIndex];
    if (club.category === 'putter') {
      this.cameraMode = 'putting';
      this.launchHeightDeltaDeg = 0;
      this.shotShape = 'standard';
      this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
      this.greenGrid.setVisible(true);
      if (this.phase === 'setup_height') this.phase = 'aiming';
    } else if (this.cameraMode === 'putting') {
      this.cameraMode = 'address';
    }

    this.updateShotPreview();
    this.pushHudSnapshot(true);
  }

  public setShotShape(shape: ShotShapeMode): void {
    if (!this.isInSetupPhase()) return;
    if (PGA_TOUR_CLUBS[this.clubIndex].category === 'putter') return;
    this.shotShape = shape;
    this.launchHeightDeltaDeg = shape === 'high' ? 4.5 : shape === 'low' ? -4.0 : 0;
    golfAudio.playUiClick(shape === 'high' ? 740 : shape === 'low' ? 430 : 580);
    this.updateShotPreview();
    this.pushHudSnapshot(true);
  }

  public toggleCameraScout(): void {
    if (!this.isInSetupPhase()) return;
    golfAudio.playUiClick(520);
    if (this.cameraMode === 'scout') {
      const isPutt = PGA_TOUR_CLUBS[this.clubIndex].category === 'putter';
      this.cameraMode = isPutt ? 'putting' : 'address';
    } else {
      this.cameraMode = 'scout';
    }
    this.pushHudSnapshot(true);
  }

  public toggleGreenGrid(): void {
    golfAudio.playUiClick(660);
    if (!this.greenGrid.isVisible()) {
      this.greenGrid.rebuild(this.ballState.pos, this.pinPos, this.sampleTerrain);
      this.greenGrid.setVisible(true);
    } else {
      this.greenGrid.setVisible(false);
    }
    this.pushHudSnapshot(true);
  }

  public setWind(speedMs: number, dirDeg: number): void {
    this.windSpeedMs = Math.max(0, Math.min(14, speedMs));
    this.windDirDeg = ((dirDeg % 360) + 360) % 360;
    if (this.phase === 'aiming') {
      this.updateShotPreview();
    }
    this.pushHudSnapshot(true);
  }

  public toggleMute(): void {
    golfAudio.muted = !golfAudio.muted;
    this.pushHudSnapshot(true);
  }

  // === MAIN SIMULATION LOOP ===

  private tick(dt: number): void {
    this.elapsedTotal += dt;
    const rawFps = this.engine.getFps();
    if (Number.isFinite(rawFps) && rawFps > 0) {
      this.smoothedFps = this.smoothedFps * 0.88 + rawFps * 0.12;
    }
    this.greenGrid.update(dt);

    // Subtle pulsing on landing ring & flag breeze
    if (this.landingRing.isVisible) {
      const pulse = 1.0 + Math.sin(this.elapsedTotal * 4.5) * 0.08;
      this.landingRing.scaling.set(pulse, 1, pulse);
    }
    if (this.flagNode) {
      // Gently hide/lift flagstick when putting close to the cup
      const distToPin = Math.hypot(this.pinPos.x - this.ballState.pos.x, this.pinPos.z - this.ballState.pos.z);
      const lift = this.cameraMode === 'putting' && distToPin < 3.5 ? 2.2 : 0;
      this.flagNode.position.y = this.flagBasePos.y + lift;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0 && this.phase !== 'holed') {
        this.banner = null;
      }
    }

    switch (this.phase) {
      case 'menu':
        this.tickMenu(dt);
        break;
      case 'flyover':
        this.tickFlyover(dt);
        break;
      case 'setup_club':
      case 'setup_direction':
      case 'setup_height':
      case 'aiming':
        this.tickAiming(dt);
        break;
      case 'backswing':
        this.tickBackswing(dt);
        break;
      case 'accuracy':
        this.tickAccuracy(dt);
        break;
      case 'downswing':
        this.tickDownswing(dt);
        break;
      case 'flight':
        this.tickFlight(dt);
        break;
      case 'settling':
        this.tickSettling(dt);
        break;
      case 'holed':
        this.tickHoled(dt);
        break;
      default:
        break;
    }

    this.pushHudSnapshot(false);
  }

  private tickMenu(dt: number): void {
    // Gentle scenic alpine panorama overlooking Hole 1 valley, creek, bridge & green
    const idleWaggle = MIXAMO_T_ADDRESS + (Math.sin(this.elapsedTotal * 1.4) * 0.5 + 0.5) * 0.025;
    this.scrubGolferToSeconds(idleWaggle);

    const mid = Vector3.Lerp(this.teePos, this.pinPos, 0.52);
    const sway = Math.sin(this.elapsedTotal * 0.22);
    const orbitAngle = sway * 0.38;
    const baseOffset = this.teePos.subtract(mid);
    const cosA = Math.cos(orbitAngle);
    const sinA = Math.sin(orbitAngle);
    const rotX = baseOffset.x * cosA - baseOffset.z * sinA;
    const rotZ = baseOffset.x * sinA + baseOffset.z * cosA;

    const desiredPos = new Vector3(
      mid.x + rotX * 0.88,
      Math.max(this.teePos.y + 10.5, mid.y + 19.5) + Math.sin(this.elapsedTotal * 0.35) * 1.4,
      mid.z + rotZ * 0.88,
    );
    const desiredTarget = Vector3.Lerp(mid, this.pinPos, 0.35).add(new Vector3(0, 1.2, 0));

    const k = Math.min(1, dt * 2.4);
    Vector3.LerpToRef(this.camPosCurrent, desiredPos, k, this.camPosCurrent);
    Vector3.LerpToRef(this.camTargetCurrent, desiredTarget, k, this.camTargetCurrent);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
  }

  private tickFlyover(dt: number): void {
    this.flyoverTime += dt;
    const duration = 3.8;
    const t = Math.min(1, this.flyoverTime / duration);
    // Smooth ease-in-out glide from green back to golfer on tee
    const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    const greenHover = this.pinPos.add(new Vector3(14, 15, 16));
    const midHover = Vector3.Lerp(this.pinPos, this.teePos, 0.5).add(new Vector3(18, 20, 0));
    const idealTee = this.computeIdealCamera();

    // Quadratic Bezier glide
    const a = Vector3.Lerp(greenHover, midHover, ease);
    const b = Vector3.Lerp(midHover, idealTee.pos, ease);
    this.camPosCurrent.copyFrom(Vector3.Lerp(a, b, ease));
    this.camTargetCurrent.copyFrom(Vector3.Lerp(this.pinPos, idealTee.target, ease));

    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);

    if (t >= 1) {
      this.phase = 'setup_club';
      this.updateShotPreview();
      this.updateSetupArrows();
      this.pushHudSnapshot(true);
    }
  }

  private tickAiming(dt: number): void {
    // Subtle golfer idle breathing at address
    const idleWaggle = MIXAMO_T_ADDRESS + (Math.sin(this.elapsedTotal * 1.9) * 0.5 + 0.5) * 0.025;
    this.scrubGolferToSeconds(idleWaggle);
    this.updateCameraSmooth(dt);
  }

  private tickBackswing(dt: number): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const sweepSpeed = club.category === 'putter' ? 0.72 : 0.96;
    this.meterPower01 += this.meterPowerDir * sweepSpeed * dt;

    if (this.meterPower01 >= 1.04) {
      this.meterPower01 = 1.04;
      this.meterPowerDir = -1;
    } else if (this.meterPower01 <= 0.06 && this.meterPowerDir < 0) {
      // Player let meter fall all the way back → cancel cleanly to aiming
      this.phase = 'aiming';
      this.meterPower01 = 0;
      this.pushHudSnapshot(true);
      return;
    }

    // Real-time Mixamo backswing synced proportionally to current power gauge!
    const isPutt = club.category === 'putter';
    const backAmp = isPutt ? 0.22 * this.meterPower01 : 0.16 + 0.84 * Math.min(1, this.meterPower01);
    const targetSec = MIXAMO_T_ADDRESS + (MIXAMO_T_BACKSWING_MAX - MIXAMO_T_ADDRESS) * backAmp;
    this.scrubGolferToSeconds(targetSec);
    this.updateCameraSmooth(dt);
  }

  private tickAccuracy(dt: number): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    // Sweep needle from +1.0 through 0.0 (sweet spot) to -1.0
    const accSpeed = club.category === 'putter' ? 1.35 : 1.78;
    this.meterAccuracyPos -= accSpeed * dt;

    // Slight smooth transition start on golfer arms during accuracy return
    const lockedPower = this.meterLockedPower01 ?? 0.85;
    const isPutt = club.category === 'putter';
    const peakScale = isPutt ? 0.22 * lockedPower : 0.18 + 0.82 * Math.min(1, lockedPower);
    const peakSec = MIXAMO_T_ADDRESS + (MIXAMO_T_BACKSWING_MAX - MIXAMO_T_ADDRESS) * peakScale;
    const progress = Math.max(0, Math.min(1, (1 - this.meterAccuracyPos) * 0.5));
    this.scrubGolferToSeconds(peakSec + progress * 0.12);

    if (this.meterAccuracyPos <= -1.0) {
      // Auto-commit max hook if player misses Click 3
      this.commitDownswing(-0.95);
    }
    this.updateCameraSmooth(dt);
  }

  private tickDownswing(dt: number): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const downswingRate = club.category === 'putter' ? 1.45 : 2.15;
    this.swingAnimSec += downswingRate * dt;
    this.scrubGolferToSeconds(this.swingAnimSec);

    if (!this.impactTriggered && this.swingAnimSec >= MIXAMO_T_IMPACT) {
      this.impactTriggered = true;
      this.launchBallAtImpact();
    }

    this.updateCameraSmooth(dt);
  }

  private launchBallAtImpact(): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const power = this.meterLockedPower01 ?? 0.9;
    const acc = this.meterLockedAccuracy ?? 0;

    this.lastSafePos = this.ballState.pos.clone();
    this.lastSafeLie = this.ballState.surface;

    this.ballState = launchGolfBall({
      startPos: this.ballState.pos,
      aimDirXZ: this.aimDirXZ,
      club,
      power01: power,
      accuracyOffset: acc,
      shotShape: this.shotShape,
      launchHeightDeltaDeg: this.launchHeightDeltaDeg,
      lie: this.ballState.surface,
      windVecXZ: this.getWindVecXZ(),
    });

    golfAudio.playClubStrike(club, power, this.lastSafeLie);

    this.clearShotTracer();
    this.tracerPoints = [this.ballState.pos.clone()];
    this.flightElapsed = 0;
    this.phase = 'flight';
    this.pushHudSnapshot(true);
  }

  private tickFlight(dt: number): void {
    this.flightElapsed += dt;

    // Finish golfer's smooth follow-through while ball takes flight!
    if (this.swingAnimSec < this.swingTargetFinishSec) {
      this.swingAnimSec = Math.min(this.swingTargetFinishSec, this.swingAnimSec + dt * 1.4);
      this.scrubGolferToSeconds(this.swingAnimSec);
    }

    const events = stepGolfBall(
      this.ballState,
      dt,
      this.getWindVecXZ(),
      this.pinPos,
      this.sampleTerrain,
    );

    this.golfBallMesh.position.copyFrom(this.ballState.pos);

    // Slight visual visibility boost at long camera distances so ball stays super readable
    const camDist = Vector3.Distance(this.camera.position, this.ballState.pos);
    const visScale = Math.max(1.0, Math.min(2.6, 1.0 + (camDist - 8) * 0.04));
    this.golfBallMesh.scaling.setAll(visScale);

    // Update silky-smooth in-place 3D Shot Tracer every frame ONLY after the ball is hit!
    if (!this.ballState.rolling || this.tracerPoints.length < 4) {
      const lastPt = this.tracerPoints[this.tracerPoints.length - 1];
      if (!lastPt || Vector3.DistanceSquared(lastPt, this.ballState.pos) > 0.04) {
        this.tracerPoints.push(this.ballState.pos.clone());
      } else {
        lastPt.copyFrom(this.ballState.pos);
      }
      this.rebuildShotTracerMesh();
    }

    if (events.bounced) {
      golfAudio.playBallBounce(events.bounced.surface, events.bounced.speedMs);
    }

    if (events.holed) {
      golfAudio.playHoleDrop();
      this.phase = 'holed';
      const label = this.getScoreCallout(this.strokeNumber, this.currentHole.par);
      this.banner = {
        title: label,
        subtitle: `Holed in ${this.strokeNumber} ${this.strokeNumber === 1 ? 'stroke' : 'strokes'}!`,
        accent: 'gold',
      };
      this.pushHudSnapshot(true);
      return;
    }

    if (events.waterHazard || this.ballState.outOfBounds) {
      this.phase = 'settling';
      this.settleTimer = 1.65;
      this.strokeNumber += 1; // +1 penalty stroke
      this.banner = {
        title: events.waterHazard ? 'WATER HAZARD!' : 'OUT OF BOUNDS!',
        subtitle: '+1 Penalty Stroke — Re-hitting from previous lie',
        accent: 'red',
      };
      this.bannerTimer = 2.6;
      this.pushHudSnapshot(true);
      return;
    }

    if (events.stopped) {
      this.phase = 'settling';
      this.settleTimer = 1.25;
      const distPin = Math.hypot(this.pinPos.x - this.ballState.pos.x, this.pinPos.z - this.ballState.pos.z);
      if (this.ballState.surface === 'green') {
        this.banner = {
          title: distPin < 2.2 ? 'STUFFED IT!' : 'ON THE GREEN!',
          subtitle: `${distPin.toFixed(1)} m to the pin`,
          accent: 'green',
        };
        this.bannerTimer = 2.2;
      } else if (this.ballState.surface === 'bunker') {
        this.banner = {
          title: 'IN THE BUNKER',
          subtitle: `${Math.round(distPin)} m remaining — Sand Wedge ready`,
          accent: 'gold',
        };
        this.bannerTimer = 2.2;
      }
      this.pushHudSnapshot(true);
      return;
    }

    this.updateFlightCamera(dt);
  }

  private tickSettling(dt: number): void {
    this.settleTimer -= dt;
    this.updateFlightCamera(dt);

    if (this.settleTimer <= 0) {
      if (this.ballState.inWater || this.ballState.outOfBounds) {
        this.ballState = createIdleBallState(this.lastSafePos, this.lastSafeLie);
      }
      this.strokeNumber += 1;
      this.prepareForNextShot(false);
    }
  }

  private tickHoled(dt: number): void {
    // Celebratory slow orbit around the cup!
    const angle = this.elapsedTotal * 0.55;
    const targetCamPos = new Vector3(
      this.pinPos.x + Math.cos(angle) * 4.2,
      this.pinPos.y + 2.2,
      this.pinPos.z + Math.sin(angle) * 4.2,
    );
    Vector3.LerpToRef(this.camPosCurrent, targetCamPos, Math.min(1, dt * 3), this.camPosCurrent);
    Vector3.LerpToRef(this.camTargetCurrent, this.pinPos.add(new Vector3(0, 0.25, 0)), Math.min(1, dt * 4), this.camTargetCurrent);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
  }

  // === TRACKING CAMERAS ===

  private computeIdealCamera(): { pos: Vector3; target: Vector3 } {
    const dir = this.aimDirXZ;
    const right = Vector3.Cross(Vector3.Up(), dir).normalize();

    if (this.cameraMode === 'scout') {
      // Unobstructed aerial green-side broadcast view overlooking the entire island green, pin & 3D break grid!
      const toTee = new Vector3(this.teePos.x - this.pinPos.x, 0, this.teePos.z - this.pinPos.z);
      const backDir = toTee.lengthSquared() > 1 ? toTee.normalize() : dir.scale(-1);
      const focus = this.pinPos.add(new Vector3(0, 0.5, 0));
      const pos = this.pinPos.add(backDir.scale(24)).add(new Vector3(0, 18.5, 0));
      return { pos, target: focus };
    }

    if (this.cameraMode === 'putting') {
      const pos = this.ballState.pos.subtract(dir.scale(2.8)).add(new Vector3(0, 1.35, 0));
      const target = this.ballState.pos.add(dir.scale(6.5)).add(new Vector3(0, -0.2, 0));
      return { pos, target };
    }

    // Iconic behind-golfer arcade tee/fairway framing matching Wallace Creek reference!
    const cosO = Math.cos(this.camYawUserOffset);
    const sinO = Math.sin(this.camYawUserOffset);
    const viewDir = new Vector3(dir.x * cosO + right.x * sinO, 0, dir.z * cosO + right.z * sinO).normalize();
    const viewRight = Vector3.Cross(Vector3.Up(), viewDir).normalize();

    const isPortrait = this.canvas.clientHeight > this.canvas.clientWidth;
    const backDist = isPortrait ? 8.6 : 7.6;
    const upDist = isPortrait ? 3.05 : 2.75;
    const pos = this.ballState.pos
      .subtract(viewDir.scale(backDist))
      .add(viewRight.scale(0.35))
      .add(new Vector3(0, upDist, 0));
    const target = this.ballState.pos.add(viewDir.scale(26)).add(new Vector3(0, 0.35, 0));
    return { pos, target };
  }

  private updateCameraSmooth(dt: number): void {
    const ideal = this.computeIdealCamera();
    const k = Math.min(1, dt * 6.5);
    Vector3.LerpToRef(this.camPosCurrent, ideal.pos, k, this.camPosCurrent);
    Vector3.LerpToRef(this.camTargetCurrent, ideal.target, k, this.camTargetCurrent);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
  }

  private updateFlightCamera(dt: number): void {
    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const ball = this.ballState.pos;

    if (club.category === 'putter') {
      // Smooth low green-side tracking on putts
      const toPin = this.pinPos.subtract(ball);
      const horiz = new Vector3(toPin.x, 0, toPin.z);
      const fwd = horiz.lengthSquared() > 0.05 ? horiz.normalize() : this.aimDirXZ;
      const idealPos = ball.subtract(fwd.scale(3.4)).add(new Vector3(0, 1.8, 0));
      const idealTarget = Vector3.Lerp(ball, this.pinPos, 0.35);
      Vector3.LerpToRef(this.camPosCurrent, idealPos, Math.min(1, dt * 4.5), this.camPosCurrent);
      Vector3.LerpToRef(this.camTargetCurrent, idealTarget, Math.min(1, dt * 6.5), this.camTargetCurrent);
      this.camera.position.copyFrom(this.camPosCurrent);
      this.camera.setTarget(this.camTargetCurrent);
      return;
    }

    // Dramatic arcade tee launch hold (0.38s), then sweeping behind-ball chase cam!
    const velHoriz = new Vector3(this.ballState.vel.x, 0, this.ballState.vel.z);
    const travelDir = velHoriz.lengthSquared() > 0.4 ? velHoriz.normalize() : this.aimDirXZ;
    const right = Vector3.Cross(Vector3.Up(), travelDir).normalize();

    let idealPos: Vector3;
    let idealTarget: Vector3;

    if (this.flightElapsed < 0.38) {
      idealPos = this.camPosCurrent.clone();
      idealTarget = ball.clone();
    } else if (!this.ballState.hasBounced) {
      // Mid-air sweeping chase cam!
      idealPos = ball.subtract(travelDir.scale(8.5)).add(right.scale(2.4)).add(new Vector3(0, 3.2, 0));
      idealTarget = ball.add(travelDir.scale(8)).add(new Vector3(0, -1.2, 0));
    } else {
      // Landing & green-roll tracking cam!
      idealPos = ball.subtract(travelDir.scale(7.2)).add(right.scale(2.2)).add(new Vector3(0, 3.6, 0));
      idealTarget = Vector3.Lerp(ball, this.pinPos, 0.22);
    }

    // Keep camera safely above terrain surface (and never drop below pin/tee horizon on OOB!)
    const camGround = this.sampleTerrain(idealPos.x, idealPos.z, Math.max(idealPos.y + 18, 30));
    const minSafeY = camGround.hit ? camGround.y + 1.6 : Math.min(this.teePos.y, this.pinPos.y) + 2.0;
    if (idealPos.y < minSafeY) {
      idealPos.y = minSafeY;
    }
    if (idealTarget.y < Math.min(this.teePos.y, this.pinPos.y) - 6) {
      idealTarget.y = Math.min(this.teePos.y, this.pinPos.y);
    }

    Vector3.LerpToRef(this.camPosCurrent, idealPos, Math.min(1, dt * 4.2), this.camPosCurrent);
    Vector3.LerpToRef(this.camTargetCurrent, idealTarget, Math.min(1, dt * 7.5), this.camTargetCurrent);
    this.camera.position.copyFrom(this.camPosCurrent);
    this.camera.setTarget(this.camTargetCurrent);
  }

  // === ULTRA-SMOOTH ZERO-STUTTER IN-PLACE 3D SHOT TRACER TUBE ===

  private clearShotTracer(): void {
    this.tracerPoints = [];
    if (this.tracerMesh) {
      this.tracerMesh.dispose();
      this.tracerMesh = null;
    }
  }

  /**
   * Resamples raw ball flight points into a fixed 64-point Catmull-Rom smooth curve and
   * updates a single persistent GPU tube mesh in-place (zero allocations, zero stutter!).
   */
  private rebuildShotTracerMesh(): void {
    const rawCount = this.tracerPoints.length;
    if (rawCount < 2) return;

    const SAMPLES = 64;
    const smoothPath: Vector3[] = new Array(SAMPLES);

    for (let i = 0; i < SAMPLES; i++) {
      const u = (i / (SAMPLES - 1)) * (rawCount - 1);
      const idx = Math.min(rawCount - 2, Math.floor(u));
      const t = u - idx;

      const p0 = this.tracerPoints[Math.max(0, idx - 1)];
      const p1 = this.tracerPoints[idx];
      const p2 = this.tracerPoints[Math.min(rawCount - 1, idx + 1)];
      const p3 = this.tracerPoints[Math.min(rawCount - 1, idx + 2)];

      smoothPath[i] = Vector3.CatmullRom(p0, p1, p2, p3, t);
    }

    // Ensure tiny non-zero length so tube normals stay well-defined at frame 1
    if (Vector3.DistanceSquared(smoothPath[0], smoothPath[SAMPLES - 1]) < 0.002) {
      return;
    }

    if (!this.tracerMesh) {
      this.tracerMesh = MeshBuilder.CreateTube(
        'shotTracerTube',
        {
          path: smoothPath,
          tessellation: 10,
          updatable: true,
          radiusFunction: (i) => {
            const t = i / (SAMPLES - 1);
            return 0.045 + 0.16 * Math.pow(t, 0.75);
          },
          cap: Mesh.CAP_END,
        },
        this.scene,
      );
      this.tracerMesh.material = this.tracerMat;
      this.tracerMesh.isPickable = false;
    } else {
      MeshBuilder.CreateTube('shotTracerTube', {
        path: smoothPath,
        instance: this.tracerMesh,
        radiusFunction: (i) => {
          const t = i / (SAMPLES - 1);
          return 0.045 + 0.16 * Math.pow(t, 0.75);
        },
      });
    }
  }

  // === POINTER AIMING ON CANVAS ===

  private bindInputEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  private onPointerDown = (e: PointerEvent) => {
    golfAudio.unlockAndPreload();
    if (this.phase === 'flyover') {
      this.skipFlyover();
      return;
    }
    if (
      e.button === 0 &&
      (this.phase === 'setup_direction' || this.phase === 'setup_height' || this.phase === 'aiming')
    ) {
      this.isDragging = true;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;

    if (this.phase === 'setup_height') {
      if (Math.abs(dy) > 2) {
        this.adjustLaunchHeightDeg(-dy * 0.06);
      }
    } else if (this.phase === 'setup_direction' || this.phase === 'aiming') {
      if (Math.abs(dx) > 0.2) {
        this.adjustAimDeg(dx * 0.14);
      }
    }
  };

  private onPointerUp = () => {
    this.isDragging = false;
  };

  // === HUD SNAPSHOT ===

  private getScoreCallout(strokes: number, par: number): string {
    if (strokes === 1) return 'HOLE IN ONE!!';
    const diff = strokes - par;
    if (diff <= -2) return 'EAGLE!';
    if (diff === -1) return 'BIRDIE!';
    if (diff === 0) return 'PAR';
    if (diff === 1) return 'BOGEY';
    if (diff === 2) return 'DOUBLE BOGEY';
    return `+${diff} OVER PAR`;
  }

  private pushHudSnapshot(force: boolean): void {
    const now = performance.now();
    const highFreq = this.phase === 'backswing' || this.phase === 'accuracy' || this.phase === 'flight';
    const minInterval = highFreq ? 16 : 90;
    if (!force && now - this.lastHudPushMs < minInterval) return;
    this.lastHudPushMs = now;

    const distToPinM = Math.hypot(
      this.pinPos.x - this.ballState.pos.x,
      this.pinPos.z - this.ballState.pos.z,
    );
    const elevDeltaM = this.pinPos.y - this.ballState.pos.y;
    const playsLikeM = Math.max(1, Math.round(distToPinM + (elevDeltaM < 0 ? elevDeltaM * 0.9 : elevDeltaM * 1.05)));

    // Compute wind arrow angle relative to aim direction (0° = straight tailwind up)
    const aimAngleDeg = (Math.atan2(this.aimDirXZ.x, this.aimDirXZ.z) * 180) / Math.PI;
    const windRelativeDeg = ((this.windDirDeg - aimAngleDeg) % 360 + 360) % 360;

    const club = PGA_TOUR_CLUBS[this.clubIndex];
    const lieProfile = SURFACE_PHYSICS[this.ballState.surface] ?? SURFACE_PHYSICS.rough;

    this.onHudUpdate({
      phase: this.phase,
      loadProgress: this.loadProgress,
      loadMessage: this.loadMessage,
      hole: this.currentHole,
      holeDistanceM: this.holeDistanceM,
      strokeNumber: this.strokeNumber,
      distanceToPinM: distToPinM,
      elevationDeltaM: elevDeltaM,
      playsLikeM,
      lie: this.ballState.surface,
      lieLabel: lieProfile.label,
      clubIndex: this.clubIndex,
      club,
      shotShape: this.shotShape,
      launchHeightDeltaDeg: this.launchHeightDeltaDeg,
      windSpeedMs: this.windSpeedMs,
      windDirDeg: this.windDirDeg,
      windRelativeDeg,
      meterPower01: this.meterPower01,
      meterLockedPower01: this.meterLockedPower01,
      meterAccuracyPos: this.meterAccuracyPos,
      meterLockedAccuracy: this.meterLockedAccuracy,
      lastShotQuality: this.lastShotQuality,
      lastCarryM: this.ballState.carryM,
      lastTotalM: this.ballState.totalDistM,
      lastApexM: this.ballState.apexM,
      cameraMode: this.cameraMode,
      greenGridVisible: this.greenGrid.isVisible(),
      muted: golfAudio.muted,
      lighting: { ...this.lighting },
      minimap: this.minimapData,
      ballXZ: { x: this.ballState.pos.x, z: this.ballState.pos.z },
      aimDirXZ: { x: this.aimDirXZ.x, z: this.aimDirXZ.z },
      predictedLandingXZ: { x: this.predictedLandingPos.x, z: this.predictedLandingPos.z },
      predictedCarryM: this.predictedCarryM,
      banner: this.banner,
      scoreLabel: this.phase === 'holed' ? this.getScoreCallout(this.strokeNumber, this.currentHole.par) : null,
      fps: Math.round(this.smoothedFps),
    });
  }

  public dispose(): void {
    this.disposed = true;
    window.removeEventListener('resize', this.handleResize);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.greenGrid.dispose();
    this.clearShotTracer();
    this.scene.dispose();
    this.engine.dispose();
  }
}
